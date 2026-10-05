import React,{ useState, useEffect, useRef, createContext, useContext } from "react"
import{motion,AnimatePresence}from"framer-motion"
import{coachSay,piPresence,piSilence}from"../CoachOverlay"
import{stopSpeaking,CoachRead}from"../Coach"
import Coach from"../Coach"
import ChapterVoice from "../ChapterVoice"
import AskBlock from "../AskBlock"
import{CoachGuide}from"../CoachCompanion"

// Palette: deep ink, violet proof-blue, emerald teal, warm gold
const P=(dark)=>({
  ink:  dark?"#eceae4":"#0e0f12",
  ink2: dark?"#8a8880":"#52535a",
  bg2:  dark?"#12141a":"#f4f2ee",
  bdr:  dark?"#1e2028":"#d8d5ce",
  card: dark?"#181a22":"#ffffff",
  blue: dark?"#7a6ef0":"#4433cc",  // proof violet
  blue2:dark?"#5a50d0":"#2a1fa0",
  gold: dark?"#d4a820":"#b88c10",  // insight gold
  red:  dark?"#d44040":"#b82020",  // wrong / contradiction
  teal: dark?"#38c098":"#1a8060",  // accent / QED
  pur:  dark?"#9a80f8":"#6644ee",  // soft purple
})

// ── playSound ─────────────────────────────────────────────────────────────────
// A new AudioContext per call is never closed, and browsers cap live
// contexts per document (WebKit at four to six). A single Learn pass fires
// this dozens of times, every decision in every DecisionProof, every MCQ
// pick, every hint reveal, so past the cap the constructor throws, the bare
// catch swallows it, and every sound in the module dies silently for the
// rest of the session with nothing in the console. One context, created on
// first use and reused, has none of that.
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

// ── Anti-repeat picker for coach reaction lines ────────────────────────
// A call site passes its own ref (useRef(-1)) so the exact same line never
// fires twice in a row at that one spot. Same helper as QuadraticModule.jsx.
function randomVariant(arr,ref){
  if(!arr||arr.length===0)return""
  if(arr.length===1)return arr[0]
  let idx=Math.floor(Math.random()*arr.length)
  if(idx===ref.current)idx=(idx+1)%arr.length
  ref.current=idx
  return arr[idx]
}
// Warm, varied lines for the coach reaction, rendered inside a question's
// own feedback box. Every discrete question and challenge in this module
// pulls from these two pools, so the coach reacts to every answer, right or
// wrong, in the one spot on screen guaranteed visible the instant a pick
// lands. The pools fire from many different proof steps, so they stay
// content-agnostic, and they react to what a proof step demands (airtight
// logic, not intuition) rather than praising in the abstract.
// (airtight logic, not intuition) rather than praising in the abstract.
const CORRECT_LINES=[
  "Yes. Every line there falls out of the one above it, and that is the whole definition.",
  "Nothing waved at in that step. It holds because the logic leaves it nowhere else to go.",
  "That one you can check instead of trusting. That is the entire point of the exercise.",
  "Right, and 'probably' would not have survived there. You didn't reach for it.",
  "One airtight link. A proof is a lot of those in a row and nothing else.",
  "Yes, and that step would still stand with somebody arguing at you across a table.",
]
const WRONG_LINES=[
  "Not that link. Check what it is actually standing on first.",
  "Close, and close is the one thing a proof will not take.",
  "No, and that gap is exactly what this is built to catch. Go find what is missing.",
  "Not this one. Costs you nothing. Re-read what has actually been established.",
  "That is a leap, and spotting leaps is the whole skill. Try the link before it.",
  "No. Ask what you are allowed to assume here, and what you are not allowed yet.",
]

// ── The challenge system ─────────────────────────────────────────────────────
// A challenge declares what KIND of moment it is, a quick check, a trap, a
// prediction, the last one on this idea, so two challenges in a row never
// look identical. `bridge` carries a line written for THAT question, handing
// over from what the slide has just taught. There is no pool and no
// fallback behind either: a challenge either has something worth saying or
// says nothing at all.
const CHALLENGE_FLAVOURS={
  work:    { icon:"🛠",  label:"Put it to work",          rule:"solid"  },
  quick:   { icon:"⚡",  label:"Quick one",               rule:"dotted" },
  trap:    { icon:"🪤",  label:"Mind the trap",           rule:"dashed" },
  predict: { icon:"🔮",  label:"Call it before you look", rule:"solid"  },
  listen:  { icon:"👂",  label:"Were you listening?",     rule:"dotted" },
  prove:   { icon:"🧾",  label:"Prove it",                rule:"double" },
  last:    { icon:"🏁",  label:"Last one on this",        rule:"solid"  },
}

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
            letterSpacing:"0.06em",textTransform:"uppercase",color:dark?"#0e0f12":"#fff",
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

// The coach hands over from the lesson to the test ABOVE the question,
// because it is about what has just been read rather than about a question
// not yet reached.
function CoachBridge({dark,bridge,answered,onDone}){
  if(answered||!bridge)return null
  return(
    <div style={{position:"relative",display:"flex",alignItems:"center",gap:"0.5rem",marginBottom:"0.75rem"}}>
      <Coach mood="challenge" message={bridge} size={58} showBubble autoSpeak speakOnVisible
        onSpeechEnd={onDone} dark={dark}/>
    </div>
  )
}


// Per-slide narration that never blocks: the coach has one short line about
// the slide's topic, but never speaks on mount and never gates the content
// below it. It waits for the first interaction on the slide (a pointerdown
// or a scroll), speaks once, then gets out of the way.
function SlideIntro({dark,beats}){
  const[open,setOpen]=useState(false)
  const anchorRef=useRef(null)
  // Every visited slide stays MOUNTED, hidden with display:none, so Previous
  // preserves the answers on it, while this intro arms its listener on
  // `window`, which does not care which slide is on screen. Clicking Next is
  // itself a pointerdown, so a slide being left would open ITS intro while
  // hidden and speak with priority, interrupting whatever else is talking:
  // two guides then advance against each other and the visible box dies mid
  // sentence and comes back.
  // A slide hidden with display:none has no offsetParent; one merely scrolled
  // past still has one. That is the distinction this guard needs.
  const onScreen=()=>{const el=anchorRef.current;return !!el&&el.offsetParent!==null}
  useEffect(()=>{
    let fired=false
    function trigger(){
      if(fired||!onScreen())return   // wrong slide: stay armed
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

function Badge({dark,label}){const pal=P(dark);return(
  <div style={{background:dark?"rgba(68,51,204,0.15)":"rgba(68,51,204,0.07)",border:`1.5px solid ${pal.blue}`,borderRadius:12,padding:"0.6rem 1rem",marginBottom:"0.8rem",fontFamily:"'DM Mono',monospace",fontSize:"1rem",color:pal.blue,fontWeight:700,textAlign:"center",letterSpacing:"0.04em"}}>{label}</div>
)}

function Next({dark,onClick,label}){const pal=P(dark);return(
  <motion.button whileHover={{y:-2,boxShadow:`0 8px 24px ${pal.blue}44`}} whileTap={{scale:0.97}} onClick={onClick}
    style={{width:"100%",padding:"0.9rem",background:pal.blue,border:"none",borderRadius:12,color:"#fff",fontSize:"1.05rem",fontWeight:700,cursor:"pointer",fontFamily:"'DM Mono',monospace",boxShadow:`0 6px 20px ${pal.blue}44`,letterSpacing:"0.04em"}}>
    {label||"Continue →"}
  </motion.button>
)}

// Four hues that identify the option slots in a challenge, so A, B and C are
// told apart by colour and not only by a letter. They deliberately avoid
// this module's two verdict colours: the proof-violet `pal.blue` marks a
// correct pick and #c83820 marks a wrong one, and an option must not look
// like it is already telling you the answer before you have picked it.
const OPT_HUES=(dark)=>dark
  ? ["#d09a48","#5fb0c0","#c072b0","#8fae5e"]
  : ["#a8762a","#2f7f8f","#8a3f7a","#5f7a3a"]

// ── EXPLANATION KIT ───────────────────────────────────────────────────
// Explanations in this module run long, several of them contrasting three
// candidate proofs inside one block of prose. These four pieces are the
// vocabulary an explanation is built from instead, and a call site picks the
// one or two that fit ITS idea. See _EXPLANATION_STANDARD.md.
//
//   ExFacts    a row of 2-4 parallel things being contrasted
//   ExSteps    an argument that has to be walked in order
//   ExFormula  the one expression the whole thing reduces to
//   ExNote     the aside, the trap, the "watch out"
export function ExFacts({dark,items=[],accent}){
  const pal=P(dark)
  const col=accent||pal.blue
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
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.35rem",fontWeight:800,
              color:c,lineHeight:1.15,marginBottom:"0.3rem"}}>
              {it.term}
            </div>
            <div style={{fontSize:"1.22rem",color:pal.ink,fontWeight:700,lineHeight:1.35,
              fontFamily:"'Fraunces',serif"}}>
              {it.does}
            </div>
            {it.note&&(
              <div style={{fontSize:"1.1rem",color:pal.ink2,lineHeight:1.5,marginTop:"0.25rem",
                fontFamily:"'Fraunces',serif"}}>
                {it.note}
              </div>
            )}
          </motion.div>
        )
      })}
    </div>
  )
}

export function ExSteps({dark,steps=[],accent}){
  const pal=P(dark)
  const col=accent||pal.blue
  return(
    // No step numbers: the order of the lines already carries the sequence,
    // and a numbered box makes every argument look like an assembly manual.
    // The steps hang off one accent rail, each arriving under the one before
    // it, and the final line, where the answer lands, carries the weight.
    <div style={{display:"flex",flexDirection:"column",gap:"0.15rem",marginTop:"0.2rem"}}>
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
              fontWeight:last?700:400,paddingBottom:last?0:"0.75rem",
              fontFamily:"'Fraunces',serif"}}>
              {st}
            </div>
          </motion.div>
        )
      })}
    </div>
  )
}

export function ExFormula({dark,formula,caption,accent}){
  const pal=P(dark)
  const col=accent||pal.blue
  return(
    <motion.div initial={{opacity:0,scale:0.96}} animate={{opacity:1,scale:1}}
      transition={{delay:0.18,type:"spring",stiffness:280,damping:22}}
      style={{marginTop:"0.75rem",borderRadius:14,overflow:"hidden",
        border:`1.5px solid ${col}59`}}>
      <div style={{background:dark?`${col}20`:`${col}12`,padding:"0.85rem 1rem",textAlign:"center"}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.7rem",fontWeight:800,
          color:col,lineHeight:1.25,letterSpacing:"0.01em"}}>
          {formula}
        </div>
      </div>
      {caption&&(
        <div style={{padding:"0.7rem 1rem",fontSize:"1.18rem",color:pal.ink2,lineHeight:1.6,
          fontFamily:"'Fraunces',serif",
          background:dark?"rgba(0,0,0,0.18)":"rgba(255,255,255,0.55)"}}>
          {caption}
        </div>
      )}
    </motion.div>
  )
}

export function ExNote({dark,children,accent,label="Watch out"}){
  const pal=P(dark)
  const col=accent||pal.gold
  return(
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.22}}
      style={{marginTop:"0.85rem",display:"flex",gap:"0.7rem",alignItems:"flex-start",
        borderRadius:12,padding:"0.8rem 1rem",borderLeft:`5px solid ${col}`,
        background:dark?`${col}16`:`${col}0c`}}>
      <span style={{fontSize:"1.2rem",lineHeight:1.4,flexShrink:0}}>⚠️</span>
      <div style={{minWidth:0}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.84rem",fontWeight:800,
          letterSpacing:"0.12em",textTransform:"uppercase",color:col,marginBottom:"0.25rem"}}>
          {label}
        </div>
        <div style={{fontSize:"1.22rem",color:pal.ink,lineHeight:1.62,
          fontFamily:"'Fraunces',serif"}}>{children}</div>
      </div>
    </motion.div>
  )
}

function Hint({hint,dark,accent}){const pal=P(dark);const[s,set]=useState(false);if(!hint)return null;const col=accent||pal.gold;return(
  <div style={{marginBottom:"1rem"}}>
    {!s?<motion.button whileHover={{scale:1.05,y:-2}} whileTap={{scale:0.96}} onClick={()=>{set(true);playSound("correct")}}
      animate={{boxShadow:[`0 0 0 0 ${col}00`,`0 0 0 7px ${col}22`,`0 0 0 0 ${col}00`]}}
      transition={{boxShadow:{duration:2.4,repeat:Infinity,ease:"easeInOut"}}}
      style={{display:"flex",alignItems:"center",gap:"0.55rem",background:dark?`${col}14`:`${col}0a`,cursor:"pointer",border:`1.5px solid ${col}`,borderRadius:12,padding:"0.65rem 1.25rem",fontFamily:"'DM Mono',monospace",fontSize:"1.02rem",color:col,fontWeight:800,letterSpacing:"0.04em"}}>
      <motion.span animate={{rotate:[0,-14,12,-8,0]}} transition={{duration:1.6,repeat:Infinity,repeatDelay:1.6}}
        style={{fontSize:"1.2rem",display:"inline-block"}}>💡</motion.span>
      <span>Need a hint?</span>
    </motion.button>
    :<motion.div initial={{opacity:0,y:-8,scale:0.94}} animate={{opacity:1,y:0,scale:1}}
      transition={{type:"spring",stiffness:300,damping:20}}>
      <div style={{borderRadius:14,overflow:"hidden",boxShadow:dark?`0 8px 24px ${col}30`:`0 8px 20px ${col}25`}}>
        <div style={{background:`linear-gradient(120deg, ${col}, ${col}bb)`,padding:"0.7rem 1.2rem",display:"flex",alignItems:"center",gap:"0.6rem"}}>
          <motion.span initial={{scale:0,rotate:-30}} animate={{scale:1,rotate:0}}
            transition={{type:"spring",stiffness:420,damping:14,delay:0.08}}
            style={{fontSize:"1.15rem",display:"inline-block"}}>💡</motion.span>
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.86rem",color:"#fff",fontWeight:800,textTransform:"uppercase",letterSpacing:"0.11em"}}>Hint</span>
        </div>
        {/* The coach hands the hint over himself, and a multi-sentence hint
            is split into beats, so two sentences read as two moves to make
            rather than one grey lump. He is silent here on purpose: the text
            beside him IS the delivery, and a second voice reading it over the
            challenge coach would be two coaches at once. */}
        <div className="hint-body" style={{background:dark?`${col}1c`:`${col}0d`,padding:"1.1rem 1.25rem",border:`1.5px solid ${col}`,borderTop:"none"}}>
          <style>{`.hint-body strong { font-family:'DM Mono',monospace; font-weight:800; padding:0 0.06em 0.06em; border-bottom:2.5px solid color-mix(in srgb, currentColor 38%, transparent); }`}</style>
          {/* The beats are marked by a hairline rail with a dot on each one,
              not by numerals: a small digit in a filled disc is too small to
              read and too heavy to ignore, and it carries no information that
              sentences read top to bottom do not already carry. A soft ring
              on the last dot makes the payoff line the landing point.
              Each marker sits in a cell exactly one line-height tall and
              centres inside it, so it lands on the first line at any type
              size instead of relying on a hand-tuned margin that drifts. */}
          {(()=>{
            const parts=(typeof hint==="string"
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
    </motion.div>}
  </div>
)}
// `flavour` and `bridge` are real props in the signature, not read off some
// ambient object: a `flavour={flavour}` in the JSX below with no `flavour`
// here is a ReferenceError that takes the whole slide down with it.
// ── The slide verdict ────────────────────────────────────────────────────────
// Every question on a slide reports how it went, first try or not, hint
// opened or not, and the coach reads that back at the foot of the slide, so
// a slide does not end the same way whether it was walked straight through
// or fought for twenty minutes.
//
// It is deliberately NOT a score. The slide that had to be revisited gets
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
// Reads its own slide's tally and says one true thing about it. Every branch
// is a fact about what just happened; none is praise for its own sake.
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
function MCQInner({onHintOpen, q,options,correct,explanation,takeaway,hint,dark,onAnswer,topic="Check the idea",accent,flavour,bridge,coachTip,correctMsgRef:sharedCorrectRef,wrongMsgRef:sharedWrongRef}){
  const pal=P(dark)
  const col=accent||pal.gold
  const[wrong,setWrong]=useState(new Set())
  const[solved,setSolved]=useState(false)
  const[reaction,setReaction]=useState("")
  // The anti-repeat ref must not be created fresh inside every instance, or
  // it only ever stops ONE question repeating itself, never two siblings on
  // the same slide independently landing on the same line. A slide that
  // mounts several answerable things in sequence passes down ONE shared ref
  // pair; a lone question omits the props and keeps its own private ref.
  const localCorrectRef=useRef(-1)
  const localWrongRef=useRef(-1)
  const correctMsgRef=sharedCorrectRef||localCorrectRef
  const wrongMsgRef=sharedWrongRef||localWrongRef
  // A call site hands the coach a real `coachTip`: the rule that applies
  // here, the trap, what to look at first. No pooled fallback sits behind it,
  // so a question with nothing worth saying says nothing. The tip is read,
  // not spoken, so there is nothing for it to collide with.
  const[shuffled]=useState(()=>{const idx=options.map((_,i)=>i);for(let i=idx.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[idx[i],idx[j]]=[idx[j],idx[i]]};return idx})
  const nc=shuffled.indexOf(correct)
  function pick(i){
    if(solved||wrong.has(i))return
    if(i===nc){setSolved(true);playSound("correct");setReaction(randomVariant(CORRECT_LINES,correctMsgRef));onAnswer?.(true)}
    else{setWrong(prev=>new Set([...prev,i]));playSound("wrong");setReaction(randomVariant(WRONG_LINES,wrongMsgRef));onAnswer?.(false)}
  }
  return(
    // A self-contained arena rather than a flat card over a vertical stack of
    // full-width buttons, which reads as more page: a bordered panel tinted
    // in the slide's colour with a soft glow in one corner, the claim in a
    // card of its own under a THE QUESTION eyebrow, and the options in a
    // responsive grid where each letter carries its own hue and deals itself
    // in one at a time. AskBlock sizes the claim with a clamp, so it tracks
    // the viewport rather than sitting at one fixed size.
    <div style={{position:"relative",overflow:"hidden",borderRadius:20,marginTop:"1.2rem",
      border:`2px solid ${col}4d`,padding:"1.25rem 1.35rem 1.35rem",
      background:dark
        ? `linear-gradient(150deg, ${col}16, rgba(0,0,0,0.18) 62%)`
        : `linear-gradient(150deg, ${col}0f, rgba(255,255,255,0.7) 62%)`,
      boxShadow:dark?`0 10px 34px ${col}22`:`0 10px 30px ${col}1a`}}>
      <div aria-hidden="true" style={{position:"absolute",top:-70,right:-60,width:200,height:200,
        borderRadius:"50%",background:col,opacity:dark?0.14:0.09,filter:"blur(60px)",
        pointerEvents:"none"}}/>

      {/* The head says what KIND of moment this is rather than the identical
          word above every question in the module, and the hand-over from the
          lesson sits above it. The per-question label is a filled pill beside
          the head instead of a tiny grey line carrying the whole weight. */}
      <CoachBridge dark={dark} bridge={bridge} answered={solved||wrong.size>0}/>
      <ChallengeHead dark={dark} accent={col} topic={topic} flavour={flavour}/>

      {/* The question, in a card of its own, so it is never mistaken for one
          more paragraph of the lesson. */}
      <div style={{position:"relative",borderRadius:15,padding:"0.95rem 1.1rem",
        border:`1.5px solid ${col}45`,background:dark?"rgba(0,0,0,0.22)":"rgba(255,255,255,0.72)",
        marginBottom:"1rem"}}>
        <AskBlock node={q} col={col} dark={dark}/>
        {/* The coach sits INSIDE the ask, in a block of its own, as one quiet
            written line: part of the question rather than a second portrait
            commenting on a question the reader has not reached yet. */}
        {/* This render is what makes `coachTip` visible. Destructured without
            it, every one of these reads is written and never seen. */}
        <CoachRead tip={coachTip} dark={dark} col={col} id="proof-mcq"/>
      </div>

      <div style={{position:"relative"}}>
        {hint&&<Hint hint={hint} dark={dark} accent={col}/>}
      </div>

      <div style={{position:"relative",display:"flex",alignItems:"center",gap:"0.5rem",marginBottom:"0.55rem"}}>
        <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.74rem",fontWeight:800,
          letterSpacing:"0.14em",textTransform:"uppercase",color:pal.ink2}}>
          {solved?"Solved":wrong.size>0?"Try another":`Pick one of ${options.length}`}
        </span>
        <span style={{flex:1,height:1,background:pal.bdr}}/>
      </div>

      <div style={{position:"relative",display:"grid",gap:"0.65rem",
        gridTemplateColumns:"repeat(auto-fit,minmax(255px,1fr))"}}>
        {shuffled.map((orig,i)=>{
          const hue=OPT_HUES(dark)[i%4]
          const isW=wrong.has(i),isC=i===nc
          const isCorrectPick=solved&&isC
          const dimmed=(!solved&&wrong.size>0&&!isW)||(solved&&!isC)
          let bg=dark?"rgba(255,255,255,0.03)":"#fff",brd=`${hue}55`,txt=pal.ink,fw=600,sh="none"
          if(isCorrectPick){bg=dark?"rgba(68,51,204,0.2)":"rgba(68,51,204,0.09)";brd=pal.blue;txt=pal.blue;fw=800;sh=`0 6px 20px ${pal.blue}38`}
          if(isW){bg=dark?"rgba(200,56,32,0.2)":"rgba(200,56,32,0.09)";brd="#c83820";txt="#c83820";sh="0 6px 20px rgba(200,56,32,0.22)"}
          return(
            <motion.button key={i}
              initial={{opacity:0,y:14,scale:0.97}}
              animate={isW
                ? {opacity:0.75,y:0,scale:1,x:[0,-7,7,-5,5,0]}
                : {opacity:dimmed?0.55:1,y:0,scale:1,x:0}}
              transition={isW
                ? {x:{duration:0.42}}
                : {delay:0.06+i*0.07,type:"spring",stiffness:290,damping:22}}
              whileHover={solved||isW?{}:{y:-3,scale:1.02,boxShadow:`0 10px 24px ${hue}3d`}}
              whileTap={solved||isW?{}:{scale:0.975}}
              onClick={()=>pick(i)}
              style={{textAlign:"left",padding:"0.95rem 1.05rem",borderRadius:15,
                border:`2px solid ${brd}`,background:bg,boxShadow:sh,
                color:txt,fontSize:"1.18rem",lineHeight:1.4,fontWeight:fw,
                cursor:solved||isW?"default":"pointer",
                display:"flex",alignItems:"center",gap:"0.8rem",width:"100%",
                fontFamily:"'Fraunces',serif"}}>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",width:36,height:36,flexShrink:0,
                fontWeight:800,display:"flex",alignItems:"center",justifyContent:"center",borderRadius:12,
                background:isCorrectPick?pal.blue:isW?"#c83820":`${hue}1f`,
                border:`1.5px solid ${isCorrectPick?pal.blue:isW?"#c83820":`${hue}80`}`,
                color:(isCorrectPick||isW)?"#fff":hue}}>
                {isCorrectPick?"✓":isW?"✗":String.fromCharCode(65+i)}
              </span>
              <span style={{minWidth:0}}>{options[orig]}</span>
            </motion.button>
          )
        })}
      </div>
      {(solved||wrong.size>0)&&<motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
        style={{position:"relative",marginTop:"1rem",padding:"1.05rem 1.2rem",borderRadius:14,
          background:solved?(dark?"rgba(68,51,204,0.12)":"rgba(68,51,204,0.07)"):(dark?"rgba(200,56,32,0.13)":"rgba(200,56,32,0.07)"),
          border:`2px solid ${solved?pal.blue:"#c83820"}`,
          boxShadow:solved?`0 6px 22px ${pal.blue}22`:"0 6px 22px rgba(200,56,32,0.15)"}}>
        <div style={{marginBottom:"0.7rem"}}>
          <Coach mood={solved?"correct":"wrong"} message={reaction||(solved?"That one holds.":"Not that link.")} size={50} showBubble={true} autoSpeak dark={dark}/>
        </div>
        {/* A labeled reasoning header separates this block from the reaction
            above it, and the scoped `.mcq-explain` rule gives every <strong>
            a monospace face and a coloured rule underneath, in ITS OWN inline
            colour. */}
        {/* The takeaway leads, at heading size, directly under the reaction,
            because the one generalisable sentence is the part worth carrying
            to the next proof and it is wasted at the bottom under the
            working. The working follows under a header reading "How it
            follows", because the point is already stated above it. A
            highlighted value keeps its monospace and gains a coloured rule,
            staying inside the sentence that gives it meaning, instead of a
            grey pill that cuts the sentence into pieces and says only "this
            is a number". The retry gate is deliberate: this card lets you
            pick again, so nothing is revealed until the pick is right. */}
        {solved?(
          <>
            {takeaway&&(
              <motion.div initial={{opacity:0,y:-5}} animate={{opacity:1,y:0}}
                style={{padding:"0.95rem 1.15rem 1.05rem",borderRadius:14,
                  border:`2px solid ${pal.gold}`,
                  background:dark?`${pal.gold}1e`:`${pal.gold}12`}}>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.84rem",fontWeight:800,
                  letterSpacing:"0.13em",textTransform:"uppercase",color:pal.gold,marginBottom:"0.4rem"}}>
                  The point
                </div>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.26rem,4.6vw,1.46rem)",
                  fontWeight:700,color:pal.ink,lineHeight:1.5}}>
                  {takeaway}
                </div>
              </motion.div>
            )}
            <div className="mcq-explain" style={{marginTop:takeaway?"1rem":0}}>
              <style>{`.mcq-explain strong { font-family:'DM Mono',monospace; font-weight:800; padding:0 0.06em 0.06em; border-bottom:2.5px solid color-mix(in srgb, currentColor 38%, transparent); }`}</style>
              <div style={{display:"flex",alignItems:"center",gap:"0.4rem",marginBottom:"0.55rem"}}>
                <span style={{fontSize:"1.05rem"}}>📐</span>
                <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.86rem",fontWeight:800,
                  letterSpacing:"0.12em",textTransform:"uppercase",color:pal.teal}}>How it follows</span>
              </div>
              <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75,fontFamily:"'Fraunces',serif"}}>
                {explanation}
              </div>
            </div>
          </>
        ):(
          <div style={{fontSize:"1.1rem",color:pal.ink,lineHeight:1.75,fontFamily:"'Fraunces',serif"}}>
            Card is still open. Go again.
          </div>
        )}
      </motion.div>}
    </div>
  )
}

// Anatomy-of-a-proof phase colours, matching the Claim/Setup/Argument/
// Conclusion coding used on the language slide.
function phaseColor(pal,phase){
  return phase==="Setup"?pal.gold:phase==="Argument"?pal.pur:phase==="Conclusion"?pal.teal:null
}

// Proof step component: shows steps one at a time, building the chain
function ProofStep({step,label,children,dark,col,phase}){
  const pal=P(dark)
  const c=col||pal.blue
  const pc=phaseColor(pal,phase)
  return(
    <motion.div initial={{opacity:0,x:-8}} animate={{opacity:1,x:0}}
      style={{display:"flex",gap:"0.85rem",alignItems:"flex-start",
        padding:"0.65rem 0.9rem",borderRadius:10,
        background:dark?`${c}0e`:`${c}08`,
        border:`1.5px solid ${c}35`,marginBottom:"0.4rem"}}>
      <div style={{flexShrink:0,width:112,display:"flex",flexDirection:"column",gap:"0.3rem"}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.05rem",fontWeight:800,
          color:c,lineHeight:1.25,wordBreak:"break-word",overflowWrap:"anywhere"}}>{label||`Step ${step}`}</div>
        {pc&&<div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",fontWeight:700,
          color:pc,textTransform:"uppercase",letterSpacing:"0.06em"}}>{phase}</div>}
      </div>
      {/* A locked-in proof line is the substance of this module, so it is set
          at body size and never below it. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.18rem",
        color:pal.ink,lineHeight:1.72}}>{children}</div>
    </motion.div>
  )
}

// QED stamp
function QED({dark}){
  const pal=P(dark)
  return(
    <motion.div initial={{opacity:0,scale:0.9}} animate={{opacity:1,scale:1}} transition={{delay:0.2}}
      style={{display:"flex",justifyContent:"flex-end",marginTop:"0.5rem"}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",fontWeight:700,
        color:pal.teal,border:`2px solid ${pal.teal}`,borderRadius:6,
        padding:"0.2rem 0.7rem",letterSpacing:"0.1em"}}>
        Q.E.D.
      </div>
    </motion.div>
  )
}

// Reusable interactive proof builder. Each step is a decision the learner
// makes BEFORE its line of reasoning is revealed: pick the move that
// actually advances the argument, get it wrong and retry, get it right and
// the step locks in and the next decision appears. A proof the learner
// performs, one committed move at a time, rather than prose to read.
// `steps`: [{label,phase,prompt,options,correct,text,note}]
// This wizard is the module's biggest challenge moment, six to nine
// committed decisions, so it announces itself: `flavour`, `topic` and
// `bridge` are real props in the signature, and `coachTip` is accepted for
// the same interface as MCQ even where a call site has nothing to say.
function DecisionProof({dark,pal,steps,accent,onAllDone,flavour,topic,bridge,coachTip,correctMsgRef:sharedCorrectRef,wrongMsgRef:sharedWrongRef}){
  const tally = useSlideTallies()
  const[idx,setIdx]=useState(0)
  const[wrong,setWrong]=useState(new Set())
  const[reaction,setReaction]=useState("")
  // Optional shared anti-repeat refs, same reasoning as MCQ's: a slide that
  // runs this wizard and then asks a question right after it must not land
  // on the identical coach line twice in a row.
  const localCorrectRef=useRef(-1)
  const localWrongRef=useRef(-1)
  const correctMsgRef=sharedCorrectRef||localCorrectRef
  const wrongMsgRef=sharedWrongRef||localWrongRef
  const done=idx>=steps.length
  function pick(oi){
    const step=steps[idx]
    tally.mark("step"+idx, oi===step.correct)
    if(oi===step.correct){playSound("correct");setReaction(randomVariant(CORRECT_LINES,correctMsgRef));setIdx(i=>i+1);setWrong(new Set())}
    else{playSound("wrong");setReaction(randomVariant(WRONG_LINES,wrongMsgRef));setWrong(w=>new Set([...w,oi]))}
  }
  return(
    <div style={{display:"flex",flexDirection:"column",gap:"0.5rem"}}>
      {/* The hand-over, then what kind of moment this is. The bridge retires
          the instant the first move is committed: it is about the lesson
          behind you, and you are now inside the proof. */}
      <CoachBridge dark={dark} bridge={bridge} answered={idx>0}/>
      {(flavour||topic)&&<ChallengeHead dark={dark} accent={accent} topic={topic} flavour={flavour}/>}
      {steps.slice(0,idx).map((s,i)=>(
        <div key={i}>
          <ProofStep step={i+1} label={s.label} phase={s.phase} dark={dark} col={accent}>
            {s.text}
            {/* A step's `note` is its justification, which is proof substance
                and not commentary, so it is set at body size like the step
                line it belongs to. */}
            {s.note&&<div style={{marginTop:"0.4rem",fontFamily:"'Fraunces',serif",
              fontSize:"1.15rem",color:pal.ink2,fontStyle:"italic",lineHeight:1.65}}>{s.note}</div>}
          </ProofStep>
          {i===idx-1&&reaction&&<div style={{marginTop:"-0.15rem",paddingLeft:"0.15rem"}}>
            <Coach mood="correct" message={reaction} size={50} showBubble={true} autoSpeak dark={dark}/>
          </div>}
        </div>
      ))}
      {!done&&(()=>{
        const step=steps[idx]
        return(
          <motion.div initial={{opacity:0,y:-6}} animate={{opacity:1,y:0}}
            style={{borderRadius:11,overflow:"hidden",border:`1.5px solid ${accent}50`}}>
            <div style={{padding:"0.55rem 0.9rem",background:dark?`${accent}14`:`${accent}09`,
              borderBottom:`1px solid ${accent}28`,display:"flex",alignItems:"center",gap:"0.6rem"}}>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:800,color:accent}}>
                {`Step ${idx+1} of ${steps.length}`}
              </span>
              {step.phase&&<span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",fontWeight:700,
                color:phaseColor(pal,step.phase),border:`1px solid ${phaseColor(pal,step.phase)}55`,
                borderRadius:5,padding:"0.12rem 0.4rem",textTransform:"uppercase",letterSpacing:"0.06em"}}>
                {step.phase}
              </span>}
            </div>
            <div style={{padding:"0.8rem 0.9rem",background:dark?"rgba(0,0,0,0.12)":"#fff",
              display:"flex",flexDirection:"column",gap:"0.55rem"}}>
              {/* The decision the learner has to make is the loudest thing in
                  this card, not a caption above the buttons. */}
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.25rem",fontWeight:600,
                color:pal.ink,lineHeight:1.65}}>
                {step.prompt}
              </div>
              {/* No AskBlock in this arena: the step card IS the ask, so the
                  written read sits under the prompt it is about, and retires
                  with the first committed move like the bridge above. */}
              {/* This render is what makes `coachTip` visible. Destructured
                  without it, every one of these reads is written and never
                  seen. */}
              <CoachRead tip={coachTip} dark={dark} col={accent} id="proof-decision"/>
              <div style={{display:"flex",flexDirection:"column",gap:"0.4rem"}}>
                {step.options.map((opt,oi)=>{
                  const isWrong=wrong.has(oi)
                  return(
                    <motion.button key={oi} disabled={isWrong}
                      whileHover={isWrong?{}:{x:4,borderColor:accent,boxShadow:`0 3px 12px ${accent}22`}}
                      whileTap={isWrong?{}:{scale:0.98}}
                      onClick={()=>pick(oi)}
                      style={{textAlign:"left",padding:"0.75rem 0.9rem",borderRadius:9,
                        border:`1.5px solid ${isWrong?"#c8382060":pal.bdr}`,
                        background:isWrong?(dark?"rgba(200,56,32,0.1)":"rgba(200,56,32,0.06)"):"transparent",
                        color:isWrong?pal.ink2:pal.ink,
                        fontFamily:"'Fraunces',serif",fontSize:"1.15rem",lineHeight:1.55,
                        cursor:isWrong?"default":"pointer",opacity:isWrong?0.65:1}}>
                      {isWrong&&<span style={{color:"#c83820",fontWeight:700}}>✗ </span>}
                      {opt}
                    </motion.button>
                  )
                })}
              </div>
              {wrong.size>0&&<div>
                <Coach mood="wrong" message={reaction||"Not that one. Look at the step before it."} size={50} showBubble={true} autoSpeak dark={dark}/>
              </div>}
            </div>
          </motion.div>
        )
      })()}
      {done&&<>
        <QED dark={dark}/>
        {onAllDone}
      </>}
    </div>
  )
}

// Interactive induction widget, literal dominoes. Two gates (base case,
// inductive step) control whether pushing the first domino propagates. Skip
// a gate and the chain visibly fails partway, so the necessity of each piece
// is discovered by watching it break rather than asserted in prose.
function DominoRow({dark,pal,onProven,onInteract}){
  const N=8
  const[baseOK,setBaseOK]=useState(false)
  const[stepOK,setStepOK]=useState(false)
  const[fallenTo,setFallenTo]=useState(-1)
  const[outcome,setOutcome]=useState(null) // null | "none" | "stuck" | "all"
  const provenRef=useRef(false)

  function reset(){setFallenTo(-1);setOutcome(null)}
  function push(){
    onInteract?.() // tracked on first try, never gated on being right
    if(!baseOK){setFallenTo(-1);setOutcome("none");return}
    if(!stepOK){setFallenTo(0);setOutcome("stuck");return}
    setFallenTo(N-1)
    setOutcome("all")
    if(!provenRef.current){provenRef.current=true;onProven?.()}
  }

  // Until a gate has been touched, both gates pulse softly: the affordance
  // lives on the control instead of in a sentence above it, and it stops the
  // moment the user engages.
  const untouched=!baseOK&&!stepOK&&outcome===null
  const pulse=c=>untouched?{boxShadow:[`0 0 0 0 ${c}00`,`0 0 0 8px ${c}26`,`0 0 0 0 ${c}00`]}:{}
  const pulseT={boxShadow:{duration:2.2,repeat:Infinity,ease:"easeInOut"}}

  return(
    <div style={{display:"flex",flexDirection:"column",gap:"0.65rem"}}>
      <div style={{display:"flex",gap:"0.5rem",flexWrap:"wrap"}}>
        <motion.button whileHover={{scale:1.02,y:-1}} whileTap={{scale:0.97}}
          animate={pulse(pal.teal)} transition={pulseT}
          onClick={()=>{setBaseOK(v=>!v);reset()}}
          style={{flex:1,minWidth:190,padding:"0.7rem 0.8rem",borderRadius:9,cursor:"pointer",
            border:`2px solid ${pal.teal}`,
            background:baseOK?(dark?`${pal.teal}22`:`${pal.teal}14`):"none",
            color:pal.teal,fontFamily:"'DM Mono',monospace",fontWeight:700,fontSize:"1rem"}}>
          {baseOK?"✓ ":""}Base case proven (n=1 holds)
        </motion.button>
        <motion.button whileHover={{scale:1.02,y:-1}} whileTap={{scale:0.97}}
          animate={pulse(pal.blue)} transition={pulseT}
          onClick={()=>{setStepOK(v=>!v);reset()}}
          style={{flex:1,minWidth:190,padding:"0.7rem 0.8rem",borderRadius:9,cursor:"pointer",
            border:`2px solid ${pal.blue}`,
            background:stepOK?(dark?`${pal.blue}22`:`${pal.blue}14`):"none",
            color:pal.blue,fontFamily:"'DM Mono',monospace",fontWeight:700,fontSize:"1rem"}}>
          {stepOK?"✓ ":""}Inductive step proven (k ⟹ k+1)
        </motion.button>
      </div>

      <div style={{display:"flex",gap:"6px",justifyContent:"center",alignItems:"flex-end",
        padding:"1.5rem 1rem 0.7rem",borderRadius:10,
        background:dark?"rgba(0,0,0,0.2)":"rgba(0,0,0,0.03)",border:`1px solid ${pal.bdr}`,
        overflowX:"auto"}}>
        {Array.from({length:N},(_,i)=>{
          const fallen=i<=fallenTo
          const col=fallen?pal.gold:(i===0?pal.teal:pal.blue)
          return(
            <motion.div key={i} initial={{rotate:0}}
              animate={{rotate:fallen?68:0}}
              transition={{delay:fallen?i*0.11:0,duration:0.3,ease:"easeIn"}}
              style={{width:16,height:52,borderRadius:3,transformOrigin:"bottom center",
                background:col,border:`1.5px solid ${col}`,flexShrink:0}}/>
          )
        })}
      </div>

      <div style={{display:"flex",gap:"0.6rem",alignItems:"center",flexWrap:"wrap"}}>
        <motion.button whileHover={{scale:1.03,y:-1}} whileTap={{scale:0.96}}
          onClick={push}
          style={{padding:"0.55rem 1.1rem",borderRadius:9,border:"none",cursor:"pointer",
            background:pal.gold,color:"#fff",fontFamily:"'DM Mono',monospace",
            fontWeight:700,fontSize:"1rem",flexShrink:0}}>
          {/* The widget's primary action, set at the same size as the two
              gate buttons it depends on so it does not read as secondary. */}
          Push the first domino →
        </motion.button>
        {outcome&&<motion.div initial={{opacity:0}} animate={{opacity:1}}
          style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,
            lineHeight:1.6,flex:1,minWidth:220}}>
          {outcome==="none"&&"Nothing happens: with no proven base case there is nothing to knock over in the first place."}
          {outcome==="stuck"&&"Domino 1 falls, which is all the base case buys you. You never proved a falling domino knocks over the next one, so the chain stops cold at n=1, forever."}
          {outcome==="all"&&"Both pieces are in place, and the chain never stops. Every domino, all the way out, because each one is guaranteed to knock over the next."}
        </motion.div>}
      </div>
    </div>
  )
}
// Intro slide
function PR_Intro({next,dark}){
  const pal=P(dark)
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])

  // The module intro is a detective's case board rather than the shared
  // 3-cards / 1-big-card / 3-cards template used by the other module intros,
  // because this module is already about argument and evidence: three solved
  // cases pinned up with string running to a central verdict card, and the
  // upcoming work laid out as a fanned stack of open case files instead of a
  // third row of cards.
  // The pins sit at 18%, 50% and 82% of the board and each card is capped at
  // min(118px, 33%) of the board's width. The board clips, so pins further
  // out with a fixed card width put the outer two cards half off the edge on
  // a phone, which is the first thing the module shows.
  const EVIDENCE=[
    {icon:"🔷",label:"√2 is irrational",x:18,y:14,rot:-4},
    {icon:"♾️",label:"No largest prime exists",x:50,y:9,rot:2},
    {icon:"🔢",label:"Even + even is always even",x:82,y:14,rot:5},
  ]
  const CASES=[
    {icon:"🔗",text:"Build a proof yourself, one logical step at a time",col:pal.blue},
    {icon:"🕵️",text:"Spot the exact flaw in a broken argument",col:pal.red},
    {icon:"🎯",text:"Choose the right technique for a claim you've never seen",col:pal.teal},
  ]
  const centerX=50, centerY=58

  return<>
    {/* One sentence, no preamble, and no promise about later slides. */}
    <SlideIntro dark={dark} beats={[
      {mood:"idle",eyebrow:"Coach Pi",
       text:"Every proof in here, you build yourself."},
    ]}/>

    <motion.div initial={{opacity:0,y:12}} animate={{opacity:1,y:0}}>
      <div style={{display:"flex",alignItems:"center",gap:"0.55rem",marginBottom:"1rem"}}>
        <div style={{width:"20px",height:"3px",borderRadius:"2px",background:pal.blue,flexShrink:0}}/>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",fontWeight:700,
          color:pal.blue,textTransform:"uppercase",letterSpacing:"0.15em"}}>
          Mathematical Proofs
        </div>
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.4rem",fontWeight:800,
        color:pal.ink,lineHeight:1.2,letterSpacing:"-0.02em",marginBottom:"1rem"}}>
        Mathematics is the only subject<br/>
        <span style={{color:pal.blue}}>where certainty is possible.</span>
      </div>

      {/* Four separate beats (physics is provisional, mathematics is
          permanent, what a proof actually is, and the case-board framing),
          one per card, so the contrast that matters, guess against proof,
          is readable at a glance instead of reconstructed from a run-on
          paragraph. Nothing on this slide is set under 1.15rem. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,
        color:pal.ink,lineHeight:1.5,marginBottom:"0.85rem"}}>
        Physics has its best guesses. Mathematics has proof.
      </div>
      <div style={{display:"flex",gap:"0.5rem",flexWrap:"wrap",marginBottom:"0.9rem"}}>
        {[
          {tag:"Physics",col:pal.red,icon:"🔬",
           t:"Even the best theory is a successful guess. One new experiment can overturn it."},
          {tag:"Mathematics",col:pal.teal,icon:"🔒",
           t:"Once something is proven, it is proven forever, true across every universe that could possibly exist."},
        ].map(({tag,col,icon,t})=>(
          <div key={tag} style={{flex:1,minWidth:200,borderRadius:12,overflow:"hidden",
            border:`2px solid ${col}45`}}>
            <div style={{padding:"0.45rem 0.9rem",background:dark?`${col}16`:`${col}0a`,
              borderBottom:`1px solid ${col}28`,display:"flex",alignItems:"center",gap:"0.45rem",
              fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:800,
              letterSpacing:"0.06em",textTransform:"uppercase",color:col}}>
              <span style={{fontSize:"1.05rem"}}>{icon}</span>{tag}
            </div>
            <div style={{padding:"0.7rem 0.9rem",background:dark?"rgba(0,0,0,0.15)":"#fff",
              fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.7}}>
              {t}
            </div>
          </div>
        ))}
      </div>
      <div style={{padding:"0.75rem 1rem",borderRadius:12,marginBottom:"1rem",
        background:dark?`${pal.blue}0e`:`${pal.blue}07`,borderLeft:`3px solid ${pal.blue}`,
        fontFamily:"'Fraunces',serif",fontSize:"1.18rem",color:pal.ink,lineHeight:1.7}}>
        That permanence comes from one thing: <strong style={{color:pal.blue}}>a proof</strong>,
        a chain of logical steps so tight the conclusion has no choice but to be true.
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.18rem",color:pal.ink,
        lineHeight:1.7,marginBottom:"1rem"}}>
        It is detective work. Every claim on the board below is already a closed case,
        and the string shows you exactly how it was closed.
      </div>
    </motion.div>

    {/* ── The case board: three solved cases, strung to one verdict ──────────── */}
    <div style={{position:"relative",width:"100%",height:280,marginBottom:"1rem",
      borderRadius:16,overflow:"hidden",
      background:dark
        ?"radial-gradient(circle at 30% 20%, #3a2f1e 0%, #2a2114 55%, #201808 100%)"
        :"radial-gradient(circle at 30% 20%, #d9c39a 0%, #c9ac78 55%, #b89860 100%)",
      border:`1px solid ${dark?"#4a3d28":"#a8895a"}`,
      boxShadow:"inset 0 0 40px rgba(0,0,0,0.35)"}}>

      {/* Cork grain */}
      <div style={{position:"absolute",inset:0,opacity:dark?0.25:0.18,
        backgroundImage:"radial-gradient(rgba(0,0,0,0.5) 1px, transparent 1px)",
        backgroundSize:"9px 9px"}}/>

      {/* String: quadratic sag from each evidence pin to the verdict */}
      <svg viewBox="0 0 100 100" preserveAspectRatio="none"
        style={{position:"absolute",inset:0,width:"100%",height:"100%"}}>
        {EVIDENCE.map((e,i)=>(
          <motion.path key={i}
            d={`M ${e.x} ${e.y+6} Q ${(e.x+centerX)/2} ${(e.y+centerY)/2+10} ${centerX} ${centerY-8}`}
            fill="none" stroke={pal.red} strokeWidth={0.5} opacity={0.75}
            initial={{pathLength:0,opacity:0}} animate={{pathLength:1,opacity:0.75}}
            transition={{duration:0.7,delay:0.3+i*0.15,ease:"easeOut"}}/>
        ))}
      </svg>

      {/* Evidence cards */}
      {EVIDENCE.map((e,i)=>(
        <motion.div key={e.label}
          initial={{opacity:0,y:-14,rotate:0}} animate={{opacity:1,y:0,rotate:e.rot}}
          transition={{delay:0.15+i*0.12,type:"spring",stiffness:260}}
          style={{position:"absolute",left:`${e.x}%`,top:`${e.y}%`,transform:"translate(-50%,-50%)",
            width:"min(118px, 33%)",padding:"0.6rem 0.55rem",borderRadius:4,textAlign:"center",
            background:dark?"#1c1a16":"#fffdf5",
            boxShadow:"0 6px 14px rgba(0,0,0,0.4)"}}>
          <div style={{position:"absolute",left:"50%",top:-7,transform:"translateX(-50%)",
            width:12,height:12,borderRadius:"50%",background:pal.red,
            boxShadow:"0 2px 4px rgba(0,0,0,0.5)"}}/>
          <div style={{fontSize:"1.5rem",marginBottom:"0.15rem"}}>{e.icon}</div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.92rem",fontWeight:700,
            color:"#1a1814",lineHeight:1.35}}>{e.label}</div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.78rem",fontWeight:700,
            color:pal.teal,marginTop:"0.25rem",letterSpacing:"0.06em"}}>CLOSED ✓</div>
        </motion.div>
      ))}

      {/* Verdict card, pinned at the convergence point */}
      <motion.div initial={{opacity:0,scale:0.8}} animate={{opacity:1,scale:1}}
        transition={{delay:0.75,type:"spring",stiffness:240}}
        style={{position:"absolute",left:`${centerX}%`,top:`${centerY}%`,transform:"translate(-50%,-50%) rotate(-1.5deg)",
          width:172,padding:"0.9rem 1rem",borderRadius:6,textAlign:"center",
          background:dark?"#181622":"#fffdf8",
          border:`2px solid ${pal.blue}`,
          boxShadow:"0 10px 26px rgba(0,0,0,0.45)"}}>
        <div style={{position:"absolute",left:"50%",top:-7,transform:"translateX(-50%)",
          width:13,height:13,borderRadius:"50%",background:pal.gold,
          boxShadow:"0 2px 4px rgba(0,0,0,0.5)"}}/>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.8rem",fontWeight:700,
          color:pal.blue,letterSpacing:"0.12em",marginBottom:"0.3rem"}}>THE VERDICT</div>
        {/* The one mathematical object on this slide, at hero size. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.1rem",color:"#1a1814",fontWeight:800,lineHeight:1.15}}>
          <span style={{color:pal.blue}}>P</span> ⟹ <span style={{color:pal.teal}}>Q</span>
        </div>
        {/* This line is what P ⟹ Q MEANS, the one concept on the intro's
            verdict card, so it is not set at caption size under the symbol
            above it. */}
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",fontWeight:600,color:"#4a4540",
          marginTop:"0.4rem",letterSpacing:"0.01em",lineHeight:1.45}}>
          hypothesis holds → conclusion has no choice
        </div>
      </motion.div>
    </div>

    <motion.div initial={{opacity:0}} animate={{opacity:1}} transition={{delay:1.1}}
      style={{textAlign:"center",fontSize:"1.18rem",color:pal.ink2,lineHeight:1.65,marginBottom:"1.2rem"}}>
      Three closed cases, one shared verdict: <strong style={{color:pal.blue}}>proven, forever</strong>.
      You'll build all three yourself.
    </motion.div>

    {/* ── Open case files, a fanned stack rather than a card row ──────────────── */}
    <motion.div initial={{opacity:0,y:10}} animate={{opacity:1,y:0}} transition={{delay:1.2}}
      style={{marginBottom:"1rem"}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:800,
        color:pal.ink2,textTransform:"uppercase",letterSpacing:"0.1em",marginBottom:"0.7rem",textAlign:"center"}}>
        Your open case files
      </div>
      <div style={{display:"flex",justifyContent:"center",flexWrap:"wrap",gap:"0 0.3rem",paddingBottom:"0.4rem"}}>
        {CASES.map((c,i)=>(
          <motion.div key={i}
            initial={{opacity:0,y:16,rotate:(i-1)*6}} animate={{opacity:1,y:0,rotate:(i-1)*4}}
            whileHover={{y:-8,rotate:0,zIndex:10}}
            transition={{delay:1.3+i*0.1,type:"spring",stiffness:260}}
            style={{width:150,minHeight:150,marginLeft:i>0?-18:0,position:"relative",zIndex:i,
              background:dark?"#20180f":"#f3e2b8",borderRadius:"3px 10px 6px 6px",
              boxShadow:"0 8px 18px rgba(0,0,0,0.3)",padding:"1.6rem 0.85rem 0.85rem"}}>
            <div style={{position:"absolute",top:0,left:"12%",width:"45%",height:10,
              background:dark?"#20180f":"#f3e2b8",borderRadius:"3px 3px 0 0"}}/>
            <div style={{fontSize:"1.4rem",marginBottom:"0.35rem"}}>{c.icon}</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:dark?pal.ink:"#2a2010",
              lineHeight:1.45,fontWeight:600}}>{c.text}</div>
            <div style={{position:"absolute",bottom:8,right:10,width:8,height:8,borderRadius:"50%",
              background:c.col,opacity:0.85}}/>
          </motion.div>
        ))}
      </div>
    </motion.div>

    <SlideVerdict dark={dark}/>
    <Next dark={dark} onClick={next} label="Begin: what is a proof? →"/>
  </>
}


// The broken-proof exhibit used by the first slide. Finding the illegal step
// is a question like any other in this module, so `flavour` and `bridge` are
// real props in the signature (a `flavour={flavour}` below with no `flavour`
// here would be a ReferenceError) and it announces itself the same way every
// other challenge does.
function BrokenProof({dark,onDone,flavour,topic,bridge,coachTip,correctMsgRef:sharedCorrectRef,wrongMsgRef:sharedWrongRef}){
  const pal=P(dark)
  const[guessed,setGuessed]=useState(null)
  const[showSolution,setShowSolution]=useState(false)
  const[reaction,setReaction]=useState("")
  // Optional shared anti-repeat refs, as in MCQ.
  const localCorrectRef=useRef(-1)
  const localWrongRef=useRef(-1)
  const correctMsgRef=sharedCorrectRef||localCorrectRef
  const wrongMsgRef=sharedWrongRef||localWrongRef

  const steps=[
    {label:"Step 1",op:"Given",
     text:"Let a = b.",
     explain:"Two names, one number. Nothing has happened yet and nothing can be wrong yet.",
     bad:false},
    {label:"Step 2",op:"Multiply both sides by a",
     text:"a · a = a · b  →  a² = ab.",
     explain:"Both sides hit with the same a. Two equal things stay equal when you multiply them both by the same number, so this line is as safe as the one above it.",
     bad:false},
    {label:"Step 3",op:"Subtract b² from both sides",
     text:"a² − b² = ab − b².",
     explain:"The same b² taken off both sides, which holds for the same reason the multiplication did. Still nothing to object to.",
     bad:false},
    {label:"Step 4",op:"Factor both sides",
     text:"(a − b)(a + b) = b(a − b).",
     explain:"Difference of squares on the left, a b pulled out on the right, and nothing changed value. Before reading on, look hard at the factor now sitting on both sides.",
     bad:false},
    {label:"Step 5",op:"Divide both sides by (a − b)",
     text:"a + b = b.",
     explain:"Cancel (a − b) from both sides. Except step 1 said a = b, so a − b is zero, and this line quietly divides by zero. There is no number system in which that means anything. One move, and every line under it is scrap.",
     bad:true},
    {label:"Step 6",op:"Substitute a = b",
     text:"b + b = b  →  2b = b  →  2 = 1.",
     explain:"With a = b this reads 2b = b, so 2 = 1. Absurd, and yet it follows perfectly from step 5. That is the thing worth taking away: the ridiculous line is almost never where the crime happened.",
     bad:false},
  ]

  return(
    <>
    {/* The hand-over sits above the exhibit, because it is about the
        airtight chain the reader has just built, not about the rigged one
        below. The flavour rule then says, before a word of algebra is read,
        that this one is a trap on purpose. */}
    <CoachBridge dark={dark} bridge={bridge} answered={guessed!==null}/>
    <ChallengeHead dark={dark} accent={pal.red} topic={topic} flavour={flavour}/>
    <div style={{borderRadius:13,overflow:"hidden",marginBottom:"0.85rem",
      border:`2px solid ${pal.red}50`}}>
      <div style={{padding:"0.75rem 1rem",
        background:dark?"rgba(180,30,20,0.12)":"rgba(180,30,20,0.07)",
        borderBottom:`1.5px solid rgba(180,30,20,0.28)`,
        fontFamily:"'DM Mono',monospace",fontSize:"1rem",fontWeight:700,color:pal.red}}>
        A "proof" that 1 = 2
      </div>
      <div style={{padding:"0.9rem 1rem",background:dark?"rgba(0,0,0,0.15)":"#fff",
        display:"flex",flexDirection:"column",gap:"0.0rem"}}>

        {/* The absurd conclusion is the hero, since it is what makes the
            exercise worth doing; the setup is one line and the reading
            instructions are a pill. The six steps and their justifications
            below are the substance of the exercise. */}
        <div style={{textAlign:"center",marginBottom:"0.8rem"}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.4rem",fontWeight:800,
            color:pal.red,lineHeight:1.2,letterSpacing:"-0.02em"}}>
            2 = 1
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:600,
            color:pal.ink,lineHeight:1.6,marginTop:"0.4rem"}}>
            Six steps below get here. Exactly one of them is not legal.
          </div>
          <div style={{display:"inline-flex",alignItems:"center",gap:"0.5rem",marginTop:"0.65rem",
            fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:800,
            letterSpacing:"0.08em",textTransform:"uppercase",color:pal.red,
            background:dark?`${pal.red}22`:`${pal.red}12`,border:`1.5px solid ${pal.red}`,
            borderRadius:20,padding:"0.42rem 1rem"}}>
            <motion.span animate={{scale:[1,1.18,1]}} transition={{duration:1.6,repeat:Infinity,ease:"easeInOut"}}
              style={{display:"inline-block"}}>🔍</motion.span>
            Find the illegal step
          </div>
        </div>

        {/* All steps */}
        <div style={{display:"flex",flexDirection:"column",gap:"0.5rem",marginBottom:"0.5rem"}}>
          {steps.map((s,i)=>{
            const highlight=showSolution&&s.bad
            return(
              <div key={i} style={{borderRadius:10,overflow:"hidden",
                border:`1.5px solid ${highlight?pal.red+"60":pal.bdr+"80"}`}}>
                {/* Header: step + operation */}
                <div style={{display:"flex",alignItems:"center",gap:"0.6rem",
                  padding:"0.5rem 0.9rem",
                  background:highlight
                    ?(dark?"rgba(180,30,20,0.16)":"rgba(180,30,20,0.08)")
                    :(dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.03)"),
                  borderBottom:`1px solid ${highlight?pal.red+"40":pal.bdr+"50"}`}}>
                  <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.82rem",
                    fontWeight:700,color:highlight?pal.red:pal.blue,flexShrink:0}}>{s.label}</span>
                  <span style={{width:1,height:12,background:highlight?pal.red+"50":pal.bdr,flexShrink:0}}/>
                  <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.05rem",
                    color:highlight?pal.red:pal.ink2,fontStyle:"italic",flex:1}}>{s.op}</span>
                  {/* This marker is the answer to the whole exercise, the
                      one verdict the reader has been hunting for, so it is
                      not the smallest text on the slide. */}
                  {highlight&&<span style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",
                    fontWeight:800,color:pal.red,letterSpacing:"0.03em"}}>⚠ illegal</span>}
                </div>
                {/* Expression: large, prominent */}
                <div style={{padding:"0.65rem 0.9rem",
                  background:dark?"rgba(0,0,0,0.18)":"rgba(0,0,0,0.025)",
                  borderBottom:`1px solid ${highlight?pal.red+"30":pal.bdr+"40"}`}}>
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.35rem",fontWeight:700,
                    color:highlight?pal.red:pal.ink,letterSpacing:"0.01em"}}>{s.text}</div>
                </div>
                {/* A justification renders only after the guess. Step 5's
                    says in so many words that it divides by zero and destroys
                    the chain, and step 6's says the disaster happened one
                    step earlier, so rendering them with the exhibit would end
                    the hunt before it started. The six operations and their
                    algebra are what the reader hunts through; the
                    justifications are the reward for committing, and they
                    give the full-explanation button something real to do. */}
                {showSolution&&(
                  <motion.div initial={{opacity:0,height:0}} animate={{opacity:1,height:"auto"}}
                    transition={{delay:0.06*i,duration:0.28}}
                    style={{overflow:"hidden",background:dark?"#0e0c18":"#fafaff"}}>
                    <div style={{padding:"0.6rem 0.9rem",fontFamily:"'Fraunces',serif",
                      fontSize:"1.15rem",color:highlight?pal.red:pal.ink2,lineHeight:1.72}}>
                      {s.explain}
                    </div>
                  </motion.div>
                )}
              </div>
            )
          })}
        </div>

        {/* Challenge */}
        {/* `!guessed` is true when guessed is 0, so it would leave the six
            buttons on screen beside the verdict after Step 1 was picked and
            let the reader silently re-guess. The test compares against
            null. */}
        {guessed===null&&!showSolution&&(
          <div style={{display:"flex",flexDirection:"column",gap:"0.35rem",
            marginTop:"0.7rem",padding:"0.75rem 0.85rem",borderRadius:10,
            background:dark?`${pal.gold}0e`:`${pal.gold}08`,
            border:`1.5px solid ${pal.gold}40`}}>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.25rem",fontWeight:700,
              color:pal.ink,lineHeight:1.6,marginBottom:"0.3rem"}}>
              Which step is the illegal one?
            </div>
            {/* The gold prompt card is this arena's ask, so Pi's written read
                belongs inside it rather than below the whole exhibit. */}
            {/* This render is what makes `coachTip` visible. Destructured
                without it, every one of these reads is written and never
                seen. */}
            <CoachRead tip={coachTip} dark={dark} col={pal.gold} id="proof-broken"/>
            <div style={{display:"flex",gap:"0.35rem",flexWrap:"wrap"}}>
              {steps.map((s,i)=>(
                <motion.button key={i} whileHover={{scale:1.05,y:-1,background:dark?"rgba(212,168,32,0.12)":"rgba(212,168,32,0.08)"}} whileTap={{scale:0.94}}
                  onClick={()=>{setGuessed(i);setReaction(i===4?randomVariant(CORRECT_LINES,correctMsgRef):randomVariant(WRONG_LINES,wrongMsgRef))}}
                  style={{padding:"0.5rem 0.9rem",borderRadius:8,border:`1.5px solid ${pal.gold}50`,
                    background:"none",cursor:"pointer",fontFamily:"'DM Mono',monospace",
                    fontSize:"1.05rem",fontWeight:700,color:pal.gold}}>
                  {s.label}
                </motion.button>
              ))}
            </div>
          </div>
        )}

        {/* After guess */}
        {guessed!==null&&!showSolution&&(
          <motion.div initial={{opacity:0,y:4}} animate={{opacity:1,y:0}}
            style={{marginTop:"0.7rem",display:"flex",flexDirection:"column",gap:"0.4rem"}}>
            <div style={{padding:"0.65rem 0.9rem",borderRadius:10,
              background:guessed===4
                ?(dark?`${pal.teal}12`:`${pal.teal}08`)
                :(dark?`${pal.red}0e`:`${pal.red}08`),
              border:`1.5px solid ${guessed===4?pal.teal:pal.red}40`}}>
              <div style={{marginBottom:"0.6rem"}}>
                <Coach mood={guessed===4?"correct":"wrong"} message={reaction||(guessed===4?"That is the one.":"No, and that is a reasonable place to look.")} size={50} showBubble={true} autoSpeak dark={dark}/>
              </div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
                color:pal.ink,lineHeight:1.75}}>
                {guessed===4
                  ?"Step 5 is the illegal move. See the full annotation below."
                  :<>Step {guessed+1} is valid algebra: {steps[guessed].explain} The illegal move is Step 5, and here is why.</>}
              </div>
            </div>
            <motion.button whileHover={{scale:1.02,y:-1}} whileTap={{scale:0.97}}
              onClick={()=>setShowSolution(true)}
              style={{width:"100%",padding:"0.7rem",borderRadius:10,border:"none",
                cursor:"pointer",background:pal.red,color:"#fff",
                fontFamily:"'Fraunces',serif",fontSize:"1rem",fontWeight:700}}>
              Show the full explanation →
            </motion.button>
          </motion.div>
        )}

        {/* Solution revealed: already shown inline by the highlight, so this
            only adds the conclusion and the continue button. */}
        {showSolution&&(
          <motion.div initial={{opacity:0,y:4}} animate={{opacity:1,y:0}}
            style={{marginTop:"0.7rem",display:"flex",flexDirection:"column",gap:"0.4rem"}}>
            <div style={{padding:"0.65rem 0.9rem",borderRadius:10,
              background:dark?`${pal.red}0d`:`${pal.red}08`,borderLeft:`3px solid ${pal.red}`}}>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.75}}>
                Every step before Step 5 is perfectly valid algebra.
                Step 5 divides by <strong style={{color:pal.red}}>(a − b) = 0</strong>.
                Division by zero is undefined, so it can produce any equation you want.
                <strong style={{color:pal.red}}> One illegal step poisons the entire chain.</strong>{" "}
                This is why every operation in a proof must be explicitly justified,
                and why "it looks right" is never sufficient.
              </div>
            </div>
            {onDone&&<motion.button whileHover={{scale:1.02,y:-1}} whileTap={{scale:0.97}}
              onClick={onDone}
              style={{width:"100%",padding:"0.75rem",borderRadius:10,border:"none",
                cursor:"pointer",background:pal.blue,color:"#fff",
                fontFamily:"'Fraunces',serif",fontSize:"1rem",fontWeight:700,
                boxShadow:`0 4px 14px ${pal.blue}44`}}>
              Continue →
            </motion.button>}
          </motion.div>
        )}

      </div>
    </div>
    </>
  )
}


// Slide 1: what is a proof?
function PR_S1({next,dark}){
  const pal=P(dark)
  // ONE anti-repeat ref pair shared by every answerable thing on this slide,
  // so two questions answered back to back can never land on the identical
  // coach reaction line.
  const sharedCorrectRef=useRef(-1)
  const sharedWrongRef=useRef(-1)
  const[step,setStep]=useState(0)
  const[ans,setAns]=useState(null)
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",9000)},[])

  const evenSumSteps=[
    {label:"Define",phase:"Setup",
     prompt:"a and b are 'any two even numbers.' By definition, a number is even if it equals 2 times some integer. How should you write a and b so the argument works for every even pair at once, not just one example?",
     options:["a = 2m and b = 2n, where m and n are integers.",
              "a = 2 and b = 2, since both must be even.",
              "a = m and b = n, for any two numbers m and n."],
     correct:0,
     // The encoding leads and the definition of even follows it: the encoding
     // is the whole move, and what makes it a move is that m is not a number.
     text:<>Write <strong>a = 2m</strong> and <strong>b = 2n</strong>, with m and n integers. That is the entire trick and it happens in one line: m is not some number, it is any of them, so those two expressions have already caught every even pair there will ever be.</>},
    {label:"Compute",phase:"Argument",
     prompt:"Add them: a + b = 2m + 2n. What's the useful next move, to get this into the shape 'even number' actually means?",
     options:["Factor out the 2: a + b = 2(m + n).",
              "Divide both sides by 2 to simplify.",
              "Substitute m = n, since they're both just integers."],
     correct:0,
     text:<>Add them: a + b = 2m + 2n, then pull the 2 out front: <strong>a + b = 2(m + n)</strong>. You are not tidying up here, you are steering it into the shape the word even is written in.</>},
    {label:"Conclude",phase:"Conclusion",
     prompt:"m and n are integers, so m + n is too. What does that let you conclude about a + b?",
     options:["a + b equals 2 times an integer, exactly the definition of even.",
              "a + b is odd, since 2(m+n) always has a leftover +n term.",
              "Nothing yet; this would still need to be checked for specific m and n."],
     correct:0,
     text:"m + n is an integer, because integers added to integers are. So a + b is 2 times an integer, which is what even means, and it is done. Every even pair there is, and you never checked a single one of them."},
  ]

  return<>
    <SlideIntro dark={dark} beats={[
      {mood:"idle",eyebrow:"Coach Pi",
       text:"Ten confirmations lose to one counterexample. Watch which."},
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}}>
      <div style={{display:"flex",alignItems:"center",gap:"0.55rem",marginBottom:"0.7rem"}}>
        <div style={{width:"20px",height:"3px",borderRadius:"2px",background:pal.blue,flexShrink:0}}/>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",fontWeight:700,
          color:pal.blue,textTransform:"uppercase",letterSpacing:"0.15em"}}>
          What is a proof?
        </div>
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.3rem",fontWeight:800,
        color:pal.ink,lineHeight:1.2,letterSpacing:"-0.02em",marginBottom:"1rem"}}>
        One example proves nothing.<br/>
        <span style={{color:pal.blue}}>One counterexample destroys everything.</span>
      </div>

      {/* The claim is the hero object and the evidence is DRAWN: four
          confirmations in teal, then 9 arriving in red with its own
          factorisation underneath. The asymmetry the slide is about, that ten
          ticks lose to one cross, is visible without reading a word. */}
      <div style={{textAlign:"center",padding:"1rem 0.9rem 0.9rem",borderRadius:14,
        marginBottom:"0.9rem",border:`2px solid ${pal.blue}45`,
        background:dark?`${pal.blue}0c`:`${pal.blue}06`}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",fontWeight:800,
          letterSpacing:"0.12em",textTransform:"uppercase",color:pal.blue,marginBottom:"0.5rem"}}>
          The claim
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.2rem",fontWeight:700,
          color:pal.ink,lineHeight:1.25,letterSpacing:"-0.015em",marginBottom:"0.9rem"}}>
          All odd numbers are prime
        </div>
        <div style={{display:"flex",justifyContent:"center",alignItems:"flex-start",
          gap:"0.5rem",flexWrap:"wrap"}}>
          {[
            {n:3,ok:true},{n:5,ok:true},{n:7,ok:true},{n:11,ok:true},
            {n:9,ok:false,why:"3 × 3"},
          ].map(({n,ok,why},i)=>(
            <motion.div key={n}
              initial={{opacity:0,scale:0.6,y:ok?0:-14}} animate={{opacity:1,scale:1,y:0}}
              transition={{delay:ok?0.15+i*0.13:1.05,type:"spring",stiffness:ok?300:420,damping:ok?20:13}}
              style={{minWidth:64,padding:"0.5rem 0.35rem",borderRadius:12,
                border:`2.5px solid ${ok?pal.teal:pal.red}`,
                background:ok?(dark?`${pal.teal}16`:`${pal.teal}0b`):(dark?`${pal.red}22`:`${pal.red}12`),
                boxShadow:ok?"none":`0 6px 20px ${pal.red}40`}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.8rem",fontWeight:800,
                color:ok?pal.teal:pal.red,lineHeight:1.1}}>{n}</div>
              <div style={{fontSize:"1.05rem",color:ok?pal.teal:pal.red,fontWeight:800}}>
                {ok?"✓":"✗"}
              </div>
              {/* This factorisation is the entire evidence that kills the
                  claim, so it is not set as a caption. */}
              {why&&<div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.15rem",
                fontWeight:800,color:pal.red,marginTop:"0.15rem"}}>{why}</div>}
            </motion.div>
          ))}
        </div>
        <motion.div initial={{opacity:0}} animate={{opacity:1}} transition={{delay:1.5}}
          style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:700,
            color:pal.red,marginTop:"0.8rem",lineHeight:1.5}}>
          Four confirmations, then one 9. The claim is dead, forever.
        </motion.div>
      </div>

      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
        lineHeight:1.75,marginBottom:"1rem",padding:"0.75rem 1rem",borderRadius:12,
        background:dark?`${pal.blue}0e`:`${pal.blue}07`,borderLeft:`3px solid ${pal.blue}`}}>
        The first rule of mathematical thinking:
        <strong style={{color:pal.blue}}> no number of confirming examples proves a universal
        claim.</strong> A single counterexample disproves one instantly. Check ten more odd
        primes if you like: it changes nothing either way.
      </div>

      {/* The asymmetry has one cause: which quantifier the claim carries.
          Naming it turns the asymmetry from a rule of etiquette into a
          consequence, and it tells the reader, for any claim they are handed,
          whether one example is worthless or whether one example is the
          entire proof. The 2x2 is standard predicate logic, and the
          quantifiers themselves are taught properly on the next slide. */}
      <div style={{borderRadius:14,overflow:"hidden",marginBottom:"1rem",
        border:`2px solid ${pal.gold}50`}}>
        <div style={{padding:"0.7rem 1rem",background:dark?`${pal.gold}14`:`${pal.gold}09`,
          borderBottom:`1.5px solid ${pal.gold}30`,fontFamily:"'DM Mono',monospace",
          fontSize:"1rem",fontWeight:800,letterSpacing:"0.06em",color:pal.gold}}>
          Why the asymmetry exists at all
        </div>
        <div style={{padding:"1rem",background:dark?"rgba(0,0,0,0.15)":"#fff"}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:700,
            color:pal.ink,lineHeight:1.45,marginBottom:"0.85rem"}}>
            It is not about examples. It is about{" "}
            <span style={{color:pal.gold}}>which word the claim starts with</span>.
          </div>
          <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(230px,1fr))",gap:"0.55rem"}}>
            {[
              {q:"every",sym:"∀",col:pal.blue,
               head:"Every x has the property",
               prove:<>needs an <b style={{color:pal.blue}}>argument</b> covering all x</>,
               kill:<>one example <b style={{color:pal.blue}}>kills</b> it</>},
              {q:"some",sym:"∃",col:pal.teal,
               head:"Some x has the property",
               prove:<>one example <b style={{color:pal.teal}}>proves</b> it outright</>,
               kill:<>needs an <b style={{color:pal.teal}}>argument</b> to kill it</>},
            ].map(({q,sym,col,head,prove,kill})=>(
              <div key={q} style={{borderRadius:13,overflow:"hidden",
                border:`2px solid ${col}50`,background:dark?`${col}0e`:`${col}07`}}>
                <div style={{padding:"0.6rem 0.9rem",display:"flex",alignItems:"center",gap:"0.6rem",
                  background:dark?`${col}18`:`${col}0c`,borderBottom:`1px solid ${col}30`}}>
                  <span style={{fontFamily:"'DM Mono',monospace",fontSize:"2rem",fontWeight:800,
                    color:col,lineHeight:1}}>{sym}</span>
                  <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.18rem",fontWeight:700,
                    color:pal.ink,lineHeight:1.35}}>{head}</span>
                </div>
                <div style={{padding:"0.7rem 0.9rem",display:"flex",flexDirection:"column",gap:"0.4rem"}}>
                  <div style={{display:"flex",gap:"0.5rem",alignItems:"flex-start"}}>
                    <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",fontWeight:800,
                      color:col,flexShrink:0,width:56,letterSpacing:"0.05em"}}>PROVE</span>
                    <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,
                      lineHeight:1.55}}>{prove}</span>
                  </div>
                  <div style={{display:"flex",gap:"0.5rem",alignItems:"flex-start"}}>
                    <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",fontWeight:800,
                      color:col,flexShrink:0,width:56,letterSpacing:"0.05em"}}>DISPROVE</span>
                    <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,
                      lineHeight:1.55}}>{kill}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
          <div style={{marginTop:"0.85rem",fontFamily:"'Fraunces',serif",fontSize:"1.18rem",
            color:pal.ink,lineHeight:1.72}}>
            The two rows are mirror images, because <b style={{color:pal.gold}}>disproving an
            "every" claim is proving a "some" claim</b>: 9 is exactly the witness that some
            odd number is not prime. The example did not become worthless, it changed jobs.
          </div>
          <div style={{marginTop:"0.5rem",fontFamily:"'Fraunces',serif",fontSize:"1.16rem",
            color:pal.ink2,lineHeight:1.7}}>
            So before you decide whether to hunt for examples, read the first word of the claim.
            It tells you whether an example would be a proof or only a rumour.
          </div>
        </div>
      </div>
    </motion.div>

    {/* Step 0: evidence vs proof */}
    <div style={{borderRadius:13,overflow:"hidden",marginBottom:"0.6rem",
      border:`2px solid ${pal.blue}${step>=1?"70":"40"}`}}>
      <div style={{padding:"0.75rem 1rem",
        background:dark?"linear-gradient(135deg,#0a0818,#12102a)":"linear-gradient(135deg,#f0eeff,#dcd8ff)",
        borderBottom:`1.5px solid ${pal.blue}28`,
        fontFamily:"'DM Mono',monospace",fontSize:"1rem",fontWeight:700,color:pal.blue}}>
        What a proof actually is
      </div>
      <div style={{padding:"0.9rem 1rem",background:dark?"#0e0c18":"#fafaff",
        display:"flex",flexDirection:"column",gap:"0.55rem"}}>
        {/* The module's own definition of its subject, so the definition is
            the hero and the three clauses that actually bite (nothing on
            faith, nothing on intuition, every step challengeable) are chips
            rather than an afterthought at the end of five uniform lines. The
            word `axiom` keeps the blue it wears everywhere else here. */}
        <div style={{textAlign:"center",padding:"0.3rem 0 0.2rem"}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",fontWeight:800,
            letterSpacing:"0.12em",textTransform:"uppercase",color:pal.blue,marginBottom:"0.5rem"}}>
            Definition
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",fontWeight:700,
            color:pal.ink,lineHeight:1.4,letterSpacing:"-0.01em"}}>
            A finite chain of statements where each one is{" "}
            <span style={{color:pal.blue,fontWeight:800}}>forced</span> by the ones before it,
            starting from <span style={{color:pal.blue,fontWeight:800}}>axioms</span>.
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.16rem",color:pal.ink2,
            lineHeight:1.65,marginTop:"0.45rem"}}>
            Axioms are the statements a field agrees to accept without proof. Everything
            else has to be earned from them.
          </div>
        </div>
        <div style={{display:"flex",gap:"0.4rem",flexWrap:"wrap"}}>
          {[
            {icon:"🚫",t:<>Nothing is taken on <b style={{color:pal.blue}}>faith</b></>},
            {icon:"🧊",t:<>Nothing rests on <b style={{color:pal.blue}}>intuition</b></>},
            {icon:"⚖️",t:<>Every step can be <b style={{color:pal.blue}}>challenged</b></>},
          ].map(({icon,t},i)=>(
            <motion.div key={i} initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
              transition={{delay:0.12+i*0.09,type:"spring",stiffness:280}}
              style={{flex:1,minWidth:150,display:"flex",alignItems:"center",gap:"0.5rem",
                padding:"0.55rem 0.8rem",borderRadius:999,
                border:`1.5px solid ${pal.blue}40`,background:dark?`${pal.blue}0e`:`${pal.blue}07`}}>
              <span style={{fontSize:"1.15rem",flexShrink:0}}>{icon}</span>
              <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.12rem",color:pal.ink,
                lineHeight:1.45}}>{t}</span>
            </motion.div>
          ))}
        </div>
        <div style={{display:"flex",gap:"0.4rem",flexWrap:"wrap"}}>
          {[
            {label:"Evidence",col:pal.red,
             items:["Many examples all work","It seems obviously true","Everyone believes it","A famous person said so"]},
            {label:"Proof",col:pal.teal,
             items:["Every case is covered by logic","No exceptions are possible","Valid for infinite cases","True forever, not just so far"]},
          ].map(({label,col,items})=>(
            <div key={label} style={{flex:1,minWidth:140,borderRadius:11,overflow:"hidden",
              border:`1.5px solid ${col}45`}}>
              <div style={{padding:"0.45rem 0.85rem",background:dark?`${col}14`:`${col}09`,
                borderBottom:`1px solid ${col}28`,fontFamily:"'DM Mono',monospace",
                fontSize:"1.05rem",fontWeight:800,letterSpacing:"0.05em",color:col}}>{label}</div>
              <div style={{padding:"0.6rem 0.85rem",background:dark?"rgba(0,0,0,0.15)":"#fff",
                display:"flex",flexDirection:"column",gap:"0.3rem"}}>
                {items.map((item,i)=>(
                  <div key={i} style={{display:"flex",gap:"0.5rem",alignItems:"center"}}>
                    <span style={{color:col,fontWeight:700,flexShrink:0}}>
                      {col===pal.red?"✗":"✓"}
                    </span>
                    <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
                      color:pal.ink,lineHeight:1.6}}>{item}</span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
        {step===0&&<motion.button whileHover={{scale:1.02,y:-1}} whileTap={{scale:0.97}}
          onClick={()=>setStep(1)}
          style={{width:"100%",padding:"0.75rem",borderRadius:10,border:"none",cursor:"pointer",
            background:pal.blue,color:"#fff",fontFamily:"'Fraunces',serif",
            fontSize:"1rem",fontWeight:700,boxShadow:`0 4px 14px ${pal.blue}44`}}>
          Show me what a proof looks like →
        </motion.button>}
      </div>
    </div>

    {/* Step 1: first real proof, even + even = even */}
    {step>=1&&<motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}>
    <div style={{borderRadius:13,overflow:"hidden",marginBottom:"0.6rem",
      border:`2px solid ${pal.teal}${step>=2?"70":"40"}`}}>
      <div style={{padding:"0.75rem 1rem",
        background:dark?`${pal.teal}12`:`${pal.teal}08`,
        borderBottom:`1.5px solid ${pal.teal}28`,
        fontFamily:"'DM Mono',monospace",fontSize:"1rem",fontWeight:700,color:pal.teal}}>
        Your first proof, built step by step
      </div>
      <div style={{padding:"0.9rem 1rem",background:dark?"rgba(0,0,0,0.12)":"#fff",
        display:"flex",flexDirection:"column",gap:"0.45rem"}}>
        {/* The claim is the object this block is about, so it is the hero;
            the doubt it has to answer is one line; and the stage direction is
            a pill on the control itself. */}
        <div style={{textAlign:"center",marginBottom:"0.4rem"}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",fontWeight:800,
            letterSpacing:"0.12em",textTransform:"uppercase",color:pal.teal,marginBottom:"0.4rem"}}>
            Claim
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.2rem",fontWeight:700,
            color:pal.ink,lineHeight:1.25,letterSpacing:"-0.015em"}}>
            even + even = <span style={{color:pal.teal,fontWeight:800}}>even</span>
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:600,
            color:pal.ink,lineHeight:1.6,marginTop:"0.5rem"}}>
            You have seen it a thousand times. But how do you know it holds for
            <em> every</em> pair, including two numbers with billions of digits?
          </div>
          <div style={{display:"inline-flex",alignItems:"center",gap:"0.5rem",marginTop:"0.7rem",
            fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:800,
            letterSpacing:"0.08em",textTransform:"uppercase",color:pal.teal,
            background:dark?`${pal.teal}22`:`${pal.teal}12`,border:`1.5px solid ${pal.teal}`,
            borderRadius:20,padding:"0.42rem 1rem"}}>
            <motion.span animate={{x:[0,4,0]}} transition={{duration:1.5,repeat:Infinity,ease:"easeInOut"}}
              style={{display:"inline-block"}}>▸</motion.span>
            Pick each move
          </div>
        </div>
        {/* The slide has just shown that four confirmations lose to one 9;
            the hand-over says so and points the reader at the one thing
            examples cannot do. */}
        <DecisionProof dark={dark} pal={pal} steps={evenSumSteps} accent={pal.teal}
          flavour="work" topic="Your first proof"
          bridge="You have just watched four confirmations lose to a single 9, so examples are off the table from here. Same kind of claim, and this time you make the moves that cover every pair at once."
          correctMsgRef={sharedCorrectRef} wrongMsgRef={sharedWrongRef}
          onAllDone={<>
            {/* The paragraph that states what the proof the reader just built
                actually bought them sits on the slide's body floor, not below
                it. */}
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.18rem",color:pal.ink,
              lineHeight:1.75,padding:"0.7rem 0.9rem",borderRadius:9,marginTop:"0.2rem",
              background:dark?`${pal.blue}0e`:`${pal.blue}07`,borderLeft:`3px solid ${pal.blue}`}}>
              Notice what just happened. We did not check any specific pair.
              We wrote "any two even numbers", represented them with letters,
              and showed the conclusion holds no matter what those letters are.
              That is the power of algebra as a proof tool: one argument covers infinitely many cases.
            </div>
            {step===1&&<motion.button whileHover={{scale:1.02,y:-1}} whileTap={{scale:0.97}}
              onClick={()=>setStep(2)}
              style={{width:"100%",padding:"0.75rem",borderRadius:10,border:"none",cursor:"pointer",
                background:pal.teal,color:"#fff",fontFamily:"'Fraunces',serif",
                fontSize:"1rem",fontWeight:700,marginTop:"0.3rem"}}>
              {/* A button label has to say what pressing it DOES. A step
              button that asks a question leaves the reader to infer that the
              answer is behind it. */}
          See a proof break down →
            </motion.button>}
          </>}/>
      </div>
    </div>
    </motion.div>}

    {/* Step 2: a broken proof, interactive reveal plus challenge */}
    {step>=2&&<motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}>
    {/* `trap` is literal here: the exhibit is rigged, and saying so up front
        turns reading six steps into hunting through them. */}
    <BrokenProof dark={dark} onDone={()=>setStep(3)}
      flavour="trap" topic="The illegal step"
      bridge="Every line you just committed to was forced by the one above it, which is why that argument holds. Six lines below, and exactly one of them is not forced at all."
      correctMsgRef={sharedCorrectRef} wrongMsgRef={sharedWrongRef}/>
    </motion.div>}

    {/* The closing question of the slide, so the flavour is `last`: the
        broken proof directly above is itself a trap, and two challenges in a
        row must not wear the same badge. `q` has to be passed or the prompt
        card renders an empty AskBlock and the reader is handed three options
        with nothing asked of them. The tip names the kind of decision rather
        than naming an option and pronouncing it unfinished, which is the
        explanation's job and would leave only two options standing. */}
    {step>=3&&<MCQ dark={dark} correctMsgRef={sharedCorrectRef} wrongMsgRef={sharedWrongRef}
      topic="Evidence vs proof"
      flavour="last"
      bridge="That is what a broken link looks like from the inside, and the five steps around it were perfectly legal. Below, the question is what an argument must touch before it may say every."
      coachTip="All three of those statements happen to be true. What separates them is whether the reason offered closes the claim or just moves it somewhere else."
      q="Which of these three is a proof that every multiple of 6 is even?"
      options={[
        'Let n be any integer. Then 6n = 2·(3n). Since 3n is an integer, 6n is divisible by 2, so it is even. This covers every multiple of 6.',
        'I checked: 6, 12, 18, 24, 30, 36, 42, 48, 54, 60. All even. The pattern is clear.',
        'Multiples of 6 end in 2, 4, 6, 8, or 0, and numbers ending in those digits are always even.',
      ]}
      correct={0}
      explanation={<>
        <ExFormula dark={dark} accent={pal.gold} formula="6n = 2·(3n)"
          caption={<>3n is an integer, so the whole thing is 2 times an integer, which is the
            definition of even. One line, and it has already covered every multiple of 6.</>}/>
        <ExFacts dark={dark} accent={pal.gold} items={[
          { term:"Ten numbers", does:"Evidence, not proof", note:"an every-claim is never closed by a list" },
          { term:"Last digits", does:"Correct but unfinished", note:"why multiples of 6 end in 2, 4, 6, 8, 0 is as much work as the original question" },
        ]}/>
      </>}
      takeaway={<>A letter standing for "any one of them" is what turns a check into a proof, because the argument never touches a specific value and so cannot run out of them.</>}
      hint="Two of these test numbers. One tests a letter. Only the letter can stand for every multiple of 6 at once."
      onAnswer={v=>{if(v){setAns(true);}}}
    />}

    {step>=3&&ans&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(68,51,204,0.1)":"rgba(68,51,204,0.06)",
        border:`1.5px solid ${pal.blue}`,fontFamily:"'Fraunces',serif",
        fontSize:"1.2rem",color:pal.ink,lineHeight:1.72}}>
        {/* The load-bearing fragment of the closing recap carries the
            slide's accent and real weight, so a reader skimming gets the
            point from the highlights alone. */}
        A proof is a chain where each link is <strong style={{color:pal.blue}}>forced</strong> by
        the last. No examples, no intuition, no authority, just logic.{" "}
        <span style={{fontWeight:700}}>One broken link destroys the whole chain.</span>{" "}
        One valid chain proves the claim for <strong style={{color:pal.blue}}>every case that
        will ever exist</strong>.
      </div>
      <Badge dark={dark} label="proof · axiom · counterexample · logical necessity · universal claim"/>
      <SlideVerdict dark={dark}/>
      <Next dark={dark} onClick={next}/>
    </motion.div>}
  </>
}
// The drawn referent for the quantifier-order question on the language
// slide. "Each x gets its own y" and "one y serves every x" are the same six
// words rearranged, which is why reading them does not stick; three arrows
// fanning out beside three arrows converging does. No SVG ids, so nothing
// here can be stolen by another slide that stays mounted.
function QuantPic({kind,dark,pal}){
  const ys=[16,48,80]
  const own=[pal.teal,pal.blue,pal.gold]
  return(
    <svg viewBox="0 0 132 96" width="100%" height="84" style={{display:"block"}}>
      {ys.map((y,i)=>(
        <motion.line key={`l${i}`} x1={22} y1={y} x2={106} y2={kind==="one"?48:y}
          stroke={kind==="one"?pal.pur:own[i]} strokeWidth={2.6} strokeLinecap="round"
          initial={{pathLength:0,opacity:0}} animate={{pathLength:1,opacity:0.85}}
          transition={{duration:0.5,delay:0.15+i*0.13,ease:"easeOut"}}/>
      ))}
      {ys.map((y,i)=>(
        <circle key={`x${i}`} cx={16} cy={y} r={7}
          fill={dark?"#2a2a33":"#ffffff"} stroke={pal.ink2} strokeWidth={2.4}/>
      ))}
      {kind==="one"
        ? <motion.circle cx={112} cy={48} r={11} fill={pal.pur} stroke={pal.pur} strokeWidth={2.4}
            initial={{scale:0,opacity:0}} animate={{scale:1,opacity:1}}
            transition={{type:"spring",stiffness:340,damping:16,delay:0.55}}
            style={{transformOrigin:"112px 48px"}}/>
        : ys.map((y,i)=>(
            <motion.circle key={`y${i}`} cx={112} cy={y} r={7.5} fill={own[i]} stroke={own[i]} strokeWidth={2.4}
              initial={{scale:0,opacity:0}} animate={{scale:1,opacity:1}}
              transition={{type:"spring",stiffness:340,damping:16,delay:0.4+i*0.13}}
              style={{transformOrigin:`112px ${y}px`}}/>
          ))}
    </svg>
  )
}

// Slide 2: the language of proof
function PR_S2({next,dark}){
  const pal=P(dark)
  const[step,setStep]=useState(0)
  const[ans,setAns]=useState(null)
  const[orderPick,setOrderPick]=useState(null)
  // The negation rules and the contrapositive are both RULES WITH A SHAPE,
  // and a shape is something a reader can be asked to fill in before it is
  // shown to them. They are one gate here: fill the two negation cells,
  // answer a second and separate question about the arrow, then commit, and
  // only then do the readings, the examples and the chain open as the
  // verdict. No prose above the tables states either rule, because that
  // gives the answer away.
  const[negPick,setNegPick]=useState([null,null])   // per row: "∃" | "∀"
  const[cpPick,setCpPick]=useState(null)            // the equivalent rewrite
  const[negDone,setNegDone]=useState(false)         // the commit
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",9000)},[])

  // A card carries the one line that says what the symbol MEANS, the worked
  // example, and, only where there is something a definition cannot tell
  // you, a single clause on what the symbol costs or buys inside a proof. A
  // `why` that restates the `meaning` in other words is not kept.
  const quantifiers=[
    {sym:"∀x",read:"for all x",
     meaning:"Every object in the set satisfies this. No exceptions allowed.",
     ex:'∀n ∈ ℤ: n² ≥ 0   (every integer, squared, is non-negative)',
     use:"The most common opener of a theorem."},
    {sym:"∃x",read:"there exists an x",
     meaning:"At least one object satisfies it, and you never have to say which.",
     ex:'∃x ∈ ℝ: x² = 2   (namely √2)'},
    {sym:"∧",read:"and",
     meaning:"Both conditions hold at once.",
     ex:'x > 0 ∧ x < 1   (x strictly between 0 and 1, both bounds binding)'},
    {sym:"∨",read:"or",
     meaning:"At least one holds, possibly both. Mathematical or is inclusive.",
     ex:'n is even ∨ n is odd   (every integer satisfies at least one)'},
    {sym:"P ⟹ Q",read:"P implies Q",
     meaning:"Whenever P is true, Q must be too. P is the hypothesis, Q the conclusion.",
     ex:'x divisible by 4 ⟹ x even   (a factor of 4 forces a factor of 2)',
     use:"The backbone of every proof: you are given P and have to earn Q."},
    {sym:"P ⟺ Q",read:"P if and only if Q",
     meaning:"Each one forces the other, in both directions.",
     ex:'n even ⟺ n² even   (either fact hands you the other)',
     use:"Costs two proofs, one per direction. Never assume the second is free."},
    {sym:"¬P",read:"not P",
     meaning:"P is false.",
     ex:'¬(n is prime)   (n is composite, or 1)'},
    {sym:"∴",read:"therefore",
     meaning:"What follows is forced by what came before.",
     ex:'a = 2m, b = 2n  ∴  a+b = 2(m+n), which is even',
     use:"Marks the moment the proof lands. Nothing new may enter after it."},
  ]

  // The two negation equivalences, each with its cell left open. `ans` is
  // the quantifier the negation leaves behind; the reader supplies it.
  const negRows=[
    {from:"¬(∀x: P(x))",cell:"∃",col:pal.blue,
     read:"To deny that every x works, you only have to produce one x that fails.",
     eg:<>"all odd numbers are prime" is denied by the single number <b style={{color:pal.blue}}>9</b>.</>},
    {from:"¬(∃x: P(x))",cell:"∀",col:pal.teal,
     read:"To deny that some x works, you have to rule out every single x.",
     eg:<>"√2 is irrational" says <b style={{color:pal.teal}}>no</b> fraction works, so denying it hands you a fraction that does.</>},
  ]
  // The contrapositive question. Index 1 is the only rewrite that is the same
  // claim; the converse and the inverse are each a different statement. The
  // inverse is on the board because reaching for it instead of the
  // contrapositive is the exact slip this question exists to catch.
  const cpRows=[
    {t:"If n is even, then n is divisible by 4.",sym:"Q ⟹ P",tag:"Converse",col:pal.red,ok:false,
     verdict:"A different claim, and a false one: n = 6 is even and not divisible by 4."},
    {t:"If n is not even, then n is not divisible by 4.",sym:"¬Q ⟹ ¬P",tag:"Contrapositive",col:pal.teal,ok:true,
     verdict:"The same statement wearing different clothes. Prove either one and you have proved both."},
    {t:"If n is not divisible by 4, then n is not even.",sym:"¬P ⟹ ¬Q",tag:"Inverse",col:pal.red,ok:false,
     verdict:"The converse in disguise, and false for the same n = 6. Negating both sides is not the flip."},
  ]
  const negReady=negPick[0]!==null&&negPick[1]!==null&&cpPick!==null
  const negAllRight=negPick[0]==="∃"&&negPick[1]==="∀"&&cpPick===1

  return<>
    <SlideIntro dark={dark} beats={[
      {mood:"idle",eyebrow:"Coach Pi",
       // No promise about later slides: the line names the thing this slide
       // is about to show instead.
       text:"Ordinary words hide questions nobody answered. These eight symbols cannot."},
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}}>
      <div style={{display:"flex",alignItems:"center",gap:"0.55rem",marginBottom:"0.7rem"}}>
        <div style={{width:"20px",height:"3px",borderRadius:"2px",background:pal.blue,flexShrink:0}}/>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",fontWeight:700,
          color:pal.blue,textTransform:"uppercase",letterSpacing:"0.15em"}}>
          The language of proof
        </div>
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.3rem",fontWeight:800,
        color:pal.ink,lineHeight:1.2,letterSpacing:"-0.02em",marginBottom:"1rem"}}>
        Mathematics has its own language<br/>
        <span style={{color:pal.blue}}>built for one purpose: precision.</span>
      </div>

      {/* The two languages sit side by side so the reader can compare them
          directly: the same kind of claim, once vague and once exact, with
          what goes wrong written under each. The evidence ("how large?",
          "how many is most?") is the point, so it is not buried
          mid-sentence. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,
        color:pal.ink,lineHeight:1.5,marginBottom:"0.8rem"}}>
        A proof cannot survive a word that means two things.
      </div>
      <div style={{display:"flex",gap:"0.5rem",flexWrap:"wrap",marginBottom:"0.9rem"}}>
        {[
          {tag:"Ordinary words",col:pal.red,ok:false,
           lines:[["Some numbers are large.","how large?"],["Most primes are odd.","how many is most?"]],
           foot:'"some", "most", "usually", "often": each one hides a question nobody answered.'},
          {tag:"Mathematical language",col:pal.teal,ok:true,
           lines:[["∀n ∈ ℤ: n² ≥ 0","every integer, no exception"],["∃x ∈ ℝ: x² = 2","at least one such x"]],
           foot:"Each symbol carries exactly one meaning, and there are surprisingly few of them."},
        ].map(({tag,col,ok,lines,foot})=>(
          <div key={tag} style={{flex:1,minWidth:230,borderRadius:12,overflow:"hidden",
            border:`2px solid ${col}45`}}>
            <div style={{padding:"0.45rem 0.9rem",background:dark?`${col}16`:`${col}0a`,
              borderBottom:`1px solid ${col}28`,fontFamily:"'DM Mono',monospace",
              fontSize:"1rem",fontWeight:800,letterSpacing:"0.05em",color:col}}>
              {ok?"✓ ":"✗ "}{tag}
            </div>
            <div style={{padding:"0.7rem 0.9rem",background:dark?"rgba(0,0,0,0.15)":"#fff",
              display:"flex",flexDirection:"column",gap:"0.55rem"}}>
              {lines.map(([claim,verdict],i)=>(
                <div key={i}>
                  <div style={{fontFamily:ok?"'DM Mono',monospace":"'Fraunces',serif",
                    fontSize:ok?"1.2rem":"1.18rem",fontWeight:ok?700:600,
                    color:pal.ink,lineHeight:1.45,fontStyle:ok?"normal":"italic"}}>{claim}</div>
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",
                    color:col,fontWeight:700,marginTop:"0.12rem"}}>→ {verdict}</div>
                </div>
              ))}
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.08rem",color:pal.ink2,
                lineHeight:1.6,borderTop:`1px solid ${pal.bdr}`,paddingTop:"0.5rem"}}>{foot}</div>
            </div>
          </div>
        ))}
      </div>
      {/* No paragraph here asserting that symbols are precise and precision
          matters: the two cards directly above demonstrate it, and
          demonstrated beats asserted. */}
      <div style={{height:"0.5rem"}}/>
    </motion.div>

    {/* The core symbols */}
    <div style={{borderRadius:13,overflow:"hidden",marginBottom:"0.6rem",
      border:`2px solid ${pal.blue}${step>=1?"70":"40"}`}}>
      <div style={{padding:"0.75rem 1rem",
        background:dark?"linear-gradient(135deg,#0a0818,#12102a)":"linear-gradient(135deg,#f0eeff,#dcd8ff)",
        borderBottom:`1.5px solid ${pal.blue}28`,
        fontFamily:"'DM Mono',monospace",fontSize:"1rem",fontWeight:700,color:pal.blue}}>
        The symbols every proof is written with
      </div>
      <div style={{padding:"0.9rem 1rem",background:dark?"#0e0c18":"#fafaff",
        display:"flex",flexDirection:"column",gap:"0.45rem"}}>
        {quantifiers.map(({sym,read,meaning,ex,use})=>(
          <motion.div key={sym} whileHover={{y:-2,boxShadow:`0 6px 18px ${pal.blue}22`}} style={{borderRadius:11,overflow:"hidden",
            border:`1.5px solid ${pal.blue}30`,transition:"box-shadow 0.2s"}}>
            <div style={{display:"flex",alignItems:"center",gap:"0.85rem",
              padding:"0.55rem 0.9rem",
              background:dark?`${pal.blue}10`:`${pal.blue}07`,
              borderBottom:`1px solid ${pal.blue}20`}}>
              {/* The symbol IS the object of this card, so it leads at hero
                  size instead of matching the sentence beside it. */}
              <div style={{fontFamily:"'DM Mono',monospace",fontWeight:800,
                color:pal.blue,flexShrink:0,whiteSpace:"nowrap",lineHeight:1.1,
                fontSize:sym.length>3?"1.7rem":"2.3rem"}}>{sym}</div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.15rem",fontWeight:600,
                color:pal.ink,fontStyle:"italic"}}>{read}</div>
            </div>
            <div style={{padding:"0.75rem 0.9rem",background:dark?"rgba(0,0,0,0.12)":"#fff",
              display:"flex",flexDirection:"column",gap:"0.4rem"}}>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.18rem",
                color:pal.ink,lineHeight:1.65}}>{meaning}</div>
              {/* The worked example is how a reader checks they have actually
                  understood the symbol, not a footnote. */}
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.15rem",
                color:pal.blue,lineHeight:1.6}}>{ex}</div>
              {use&&<div style={{fontFamily:"'Fraunces',serif",fontSize:"1.12rem",
                color:pal.ink2,lineHeight:1.62,paddingLeft:"0.6rem",
                borderLeft:`3px solid ${pal.blue}55`}}>{use}</div>}
            </div>
          </motion.div>
        ))}
        {/* The one translation card kept, because it is the only place where
            ∀, ∧ and ⟹ appear composed into one claim. It sits here, where
            the symbols it composes are still on screen. */}
        <div style={{marginTop:"0.35rem",borderRadius:11,overflow:"hidden",
          border:`1.5px solid ${pal.blue}38`}}>
          <div style={{padding:"0.5rem 0.85rem",background:dark?"rgba(255,255,255,0.03)":"rgba(0,0,0,0.025)",
            borderBottom:`1px solid ${pal.blue}22`,fontFamily:"'Fraunces',serif",
            fontSize:"1.18rem",color:pal.ink,fontStyle:"italic",lineHeight:1.55}}>
            Every prime greater than 2 is odd.
          </div>
          <div style={{padding:"0.6rem 0.85rem",background:dark?"rgba(0,0,0,0.12)":"#fff"}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.4rem",fontWeight:800,
              color:pal.blue,marginBottom:"0.3rem",lineHeight:1.3}}>
              ∀p: (p is prime ∧ p &gt; 2) ⟹ p is odd
            </div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.12rem",
              color:pal.ink2,lineHeight:1.6}}>
              Three of them in one line: ∀ sets the range, ∧ builds the hypothesis out of two
              conditions, ⟹ carries it to the conclusion. This is what the symbols are for.
            </div>
          </div>
        </div>
        {step===0&&<motion.button whileHover={{scale:1.02,y:-1}} whileTap={{scale:0.97}}
          onClick={()=>setStep(1)}
          style={{width:"100%",padding:"0.75rem",borderRadius:10,border:"none",cursor:"pointer",
            background:pal.blue,color:"#fff",fontFamily:"'Fraunces',serif",
            fontSize:"1rem",fontWeight:700,boxShadow:`0 4px 14px ${pal.blue}44`,marginTop:"0.3rem"}}>
          Now put them to work →
        </motion.button>}
      </div>
    </div>

    {/* Step 1: translation exercise */}
    {step>=1&&<motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}>
    <div style={{borderRadius:13,overflow:"hidden",marginBottom:"0.6rem",
      border:`2px solid ${pal.gold}50`}}>
      <div style={{padding:"0.75rem 1rem",
        background:dark?`${pal.gold}12`:`${pal.gold}08`,
        borderBottom:`1.5px solid ${pal.gold}30`,
        fontFamily:"'DM Mono',monospace",fontSize:"1rem",fontWeight:700,color:pal.gold}}>
        Reading claims precisely
      </div>
      <div style={{padding:"0.9rem 1rem",background:dark?"rgba(0,0,0,0.12)":"#fff",
        display:"flex",flexDirection:"column",gap:"0.5rem"}}>
        {/* The difference between the two orders is shown as two coloured
            cards rather than claimed in a paragraph, which would ask the
            reader to hold both English sentences in their head at once. */}
        {/* The whole point of the quantifier swap is that the two orders look
            identical until the reader is made to separate them, so separating
            them first in two labelled cards gives it away. It asks first, and
            only then opens both readings with a picture of the difference:
            three arrows fanning out, three arrows converging. The same two
            readings and glosses are in the reveal. */}
        <div style={{borderRadius:13,overflow:"hidden",marginBottom:"0.45rem",
          border:`2px solid ${pal.pur}50`,background:dark?`${pal.pur}0b`:`${pal.pur}06`}}>
          <div style={{padding:"0.85rem 1rem"}}>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink2,
              lineHeight:1.65}}>
              Both lines use the same pieces, ∀ and ∃ over a friendship between x and y.
              They differ only in which quantifier is written first.
            </div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.32rem",fontWeight:700,
              color:pal.ink,lineHeight:1.55,marginTop:"0.35rem"}}>
              Only one of them claims{" "}
              <span style={{color:pal.pur}}>a single person is everybody's best friend</span>.
              Which one?
            </div>
          </div>
          <div style={{display:"flex",gap:"0.5rem",flexWrap:"wrap",padding:"0 1rem 0.9rem"}}>
            {[
              {sym:"∀x, ∃y",kind:"each",col:pal.teal,
               says:"For every person, there exists a best friend.",
               gloss:"Each x picks its own y, and y is allowed to depend on x."},
              {sym:"∃y, ∀x",kind:"one",col:pal.pur,
               says:"There exists one person who is everyone's best friend.",
               gloss:"One y is fixed before x is even mentioned, so it must serve all of them."},
            ].map(({sym,kind,col,says,gloss},i)=>{
              const picked=orderPick===i, right=i===1
              const decided=orderPick!==null
              return(
                <motion.button key={sym} disabled={decided}
                  onClick={()=>{if(orderPick===null){setOrderPick(i);playSound(i===1?"correct":"wrong")}}}
                  animate={picked&&!right?{x:[0,-7,7,-5,5,0]}:{x:0}}
                  transition={{x:{duration:0.42}}}
                  whileHover={decided?{}:{y:-3,boxShadow:`0 8px 22px ${col}3d`}}
                  whileTap={decided?{}:{scale:0.98}}
                  style={{flex:1,minWidth:210,textAlign:"left",cursor:decided?"default":"pointer",
                    borderRadius:12,padding:"0.75rem 0.9rem",
                    border:`2px solid ${decided?(right?col:pal.bdr):col+"55"}`,
                    opacity:decided&&!right&&!picked?0.6:1,
                    background:decided
                      ?(right?(dark?`${col}18`:`${col}0d`):(dark?"rgba(0,0,0,0.2)":"#fff"))
                      :(dark?`${col}0e`:`${col}07`)}}>
                  <div style={{display:"flex",alignItems:"center",gap:"0.5rem"}}>
                    <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.7rem",fontWeight:800,
                      color:decided?(right?col:pal.ink2):col,lineHeight:1.15}}>{sym}</span>
                    {decided&&<span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.92rem",
                      fontWeight:800,letterSpacing:"0.06em",textTransform:"uppercase",
                      color:right?col:pal.ink2}}>
                      {right?"this one":"not this one"}
                    </span>}
                  </div>
                  {decided&&<motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
                    transition={{delay:0.12+i*0.08}}>
                    <div style={{margin:"0.55rem 0 0.35rem"}}>
                      <QuantPic kind={kind} dark={dark} pal={pal}/>
                    </div>
                    <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.18rem",color:pal.ink,
                      lineHeight:1.55,fontStyle:"italic"}}>{says}</div>
                    <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.12rem",fontWeight:600,
                      color:col,marginTop:"0.2rem",lineHeight:1.55}}>{gloss}</div>
                  </motion.div>}
                </motion.button>
              )
            })}
          </div>
        </div>
        {orderPick!==null&&<motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
          transition={{delay:0.3}}
          style={{fontFamily:"'Fraunces',serif",fontSize:"1.18rem",color:pal.ink,
            lineHeight:1.7,marginBottom:"0.2rem",padding:"0.7rem 0.95rem",borderRadius:11,
            background:dark?`${pal.gold}0e`:`${pal.gold}08`,borderLeft:`4px solid ${pal.gold}`}}>
          Whatever is written first is fixed first. Put ∃y first and that y is chosen before x
          exists, so it has to work for all of them;{" "}
          <b style={{color:pal.gold}}>the order is not word order, it is dependency</b>.
          That is the difference between a claim everybody believes and a claim that is
          almost certainly false.
        </motion.div>}
        {step===1&&orderPick!==null&&<motion.button whileHover={{scale:1.02,y:-1}} whileTap={{scale:0.97}}
          initial={{opacity:0,y:6}} animate={{opacity:1,y:0}} transition={{delay:0.5}}
          onClick={()=>setStep(2)}
          style={{width:"100%",padding:"0.75rem",borderRadius:10,border:"none",cursor:"pointer",
            background:pal.gold,color:"#fff",fontFamily:"'Fraunces',serif",
            fontSize:"1rem",fontWeight:700,marginTop:"0.5rem"}}>
          {/* Names the act, not the topic behind it. */}
          Open the negation rule →
        </motion.button>}
      </div>
    </div>
    </motion.div>}

    {/* Both of these are rules with a SHAPE, and the shape is the only part
        worth discovering: the quantifier survives, P gets the negation, and
        the only open question is which quantifier comes out. So the
        equivalences arrive with that one cell blank and the reader fills it,
        the arrow question is asked separately because it is a different move
        on a different object, and the commit turns both into a verdict. No
        heading above them states the rule. This matters beyond the slide: the
        contradiction slide asks the reader to assume √2 IS rational, and this
        slide's closing work asks them to turn "there is no largest prime"
        into "suppose there are finitely many". Neither is answerable without
        exactly this rule. */}
    {step>=2&&<motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}>
    <div style={{borderRadius:14,overflow:"hidden",marginBottom:"0.6rem",
      border:`2px solid ${pal.pur}${negDone?"70":"50"}`}}>
      <div style={{padding:"0.7rem 1rem",background:dark?`${pal.pur}14`:`${pal.pur}09`,
        borderBottom:`1.5px solid ${pal.pur}30`,fontFamily:"'DM Mono',monospace",
        fontSize:"1rem",fontWeight:800,letterSpacing:"0.06em",color:pal.pur}}>
        Negation: the move that makes contradiction possible
      </div>
      <div style={{padding:"1rem",background:dark?"rgba(0,0,0,0.15)":"#fff"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.42rem",fontWeight:700,
          color:pal.ink,lineHeight:1.45,marginBottom:"0.4rem"}}>
          Every proof by contradiction starts by negating the thing you want.
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.16rem",color:pal.ink2,
          lineHeight:1.68,marginBottom:"0.9rem"}}>
          Get it wrong and you spend the rest of the proof attacking a claim nobody made. Both
          equivalences below are missing the same piece.{" "}
          <b style={{color:pal.pur}}>Fill it in</b>, then answer the question underneath.
        </div>

        <div style={{display:"flex",flexDirection:"column",gap:"0.5rem"}}>
          {negRows.map(({from,cell,col,read,eg},ri)=>{
            const chosen=negPick[ri]
            const right=chosen===cell
            return(
              <div key={from} style={{borderRadius:12,overflow:"hidden",
                border:`2px solid ${negDone?(right?col:pal.red)+"70":(chosen?col+"66":pal.bdr)}`,
                background:dark?`${col}0a`:`${col}05`,transition:"border-color 0.25s"}}>
                <div style={{display:"flex",alignItems:"center",justifyContent:"center",
                  gap:"0.5rem",flexWrap:"wrap",padding:"0.75rem 0.7rem",
                  background:dark?`${col}12`:`${col}08`,borderBottom:`1px solid ${col}26`}}>
                  <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.24rem",
                    fontWeight:800,color:pal.ink2,lineHeight:1.15}}>{from}</span>
                  <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",
                    fontWeight:800,color:col}}>⟺</span>
                  {/* The chosen cell is a tinted fill with the glyph left in
                      the accent, not white on a solid accent: pal.teal in
                      dark mode is #38c098 and a white ∀ on it is unreadable
                      at 40px. Border plus ring carries the selection instead,
                      and it reads the same in both themes. */}
                  <span style={{display:"inline-flex",gap:"0.28rem"}}>
                    {["∃","∀"].map(o=>(
                      <motion.button key={o} disabled={negDone}
                        onClick={()=>{if(!negDone)setNegPick(p=>{const n=[...p];n[ri]=o;return n})}}
                        whileTap={negDone?{}:{scale:0.93}}
                        style={{width:40,height:40,borderRadius:9,padding:0,
                          cursor:negDone?"default":"pointer",
                          fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",fontWeight:800,
                          border:`2px solid ${chosen===o?col:pal.bdr}`,
                          background:chosen===o?(dark?`${col}2e`:`${col}18`)
                            :(dark?"rgba(0,0,0,0.25)":"#fff"),
                          color:chosen===o?col:pal.ink2,
                          boxShadow:chosen===o?`0 0 0 3px ${col}22`:"none",
                          opacity:negDone&&chosen!==o?0.3:1,
                          transition:"background 0.18s, border-color 0.18s, color 0.18s"}}>
                        {o}
                      </motion.button>
                    ))}
                  </span>
                  <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.24rem",
                    fontWeight:800,color:col,lineHeight:1.15}}>x: ¬P(x)</span>
                </div>
                {negDone&&<motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
                  transition={{delay:0.1+ri*0.12}} style={{padding:"0.7rem 0.95rem"}}>
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.92rem",fontWeight:800,
                    letterSpacing:"0.06em",textTransform:"uppercase",
                    color:right?col:pal.red,marginBottom:"0.3rem"}}>
                    {right?"✓ that is the one":`✗ ¬ leaves ${cell}, not ${chosen}`}
                  </div>
                  <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.18rem",color:pal.ink,
                    lineHeight:1.65}}>{read}</div>
                  <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.12rem",color:pal.ink2,
                    lineHeight:1.6,marginTop:"0.25rem"}}>{eg}</div>
                </motion.div>}
              </div>
            )
          })}
        </div>

        {/* The second, separate question: the same flip, applied to an arrow
            instead of a quantifier. Standard and exactly true: P⟹Q and ¬Q⟹¬P
            are logically equivalent, while the converse Q⟹P and the inverse
            ¬P⟹¬Q are each a different statement. */}
        <div style={{marginTop:"0.9rem",paddingTop:"0.9rem",borderTop:`1px solid ${pal.bdr}`}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.26rem",fontWeight:700,
            color:pal.ink,lineHeight:1.5,marginBottom:"0.15rem"}}>
            Now the same flip on an arrow. Take{" "}
            <span style={{color:pal.blue,fontFamily:"'DM Mono',monospace"}}>P ⟹ Q</span>:
          </div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.24rem",fontWeight:700,
            color:pal.ink,lineHeight:1.5,marginBottom:"0.45rem"}}>
            If n is divisible by 4, then n is even.
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:700,
            color:pal.ink,lineHeight:1.55,marginBottom:"0.5rem"}}>
            Which rewrite is the <span style={{color:pal.pur}}>same claim</span>, not a new one?
          </div>
          <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(215px,1fr))",gap:"0.5rem"}}>
            {cpRows.map(({t,sym,tag,col,ok,verdict},i)=>{
              const picked=cpPick===i
              return(
                <motion.button key={i} disabled={negDone}
                  onClick={()=>{if(!negDone)setCpPick(i)}}
                  whileTap={negDone?{}:{scale:0.98}}
                  whileHover={negDone?{}:{y:-3,boxShadow:`0 8px 20px ${pal.pur}30`}}
                  style={{textAlign:"left",borderRadius:12,padding:"0.75rem 0.9rem",
                    cursor:negDone?"default":"pointer",
                    border:`2px solid ${negDone?(ok?col:pal.bdr):(picked?pal.pur:pal.bdr)}`,
                    opacity:negDone&&!ok&&!picked?0.55:1,
                    background:negDone
                      ?(ok?(dark?`${col}14`:`${col}09`):(dark?"rgba(0,0,0,0.2)":"#fff"))
                      :(picked?(dark?`${pal.pur}18`:`${pal.pur}0d`):(dark?"rgba(0,0,0,0.18)":"#fff")),
                    transition:"border-color 0.2s, background 0.2s"}}>
                  <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,
                    lineHeight:1.6}}>{t}</div>
                  {negDone&&<motion.div initial={{opacity:0,y:5}} animate={{opacity:1,y:0}}
                    transition={{delay:0.14+i*0.08}} style={{marginTop:"0.45rem"}}>
                    <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.4rem",fontWeight:800,
                      color:col,lineHeight:1.2}}>{sym}</div>
                    <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.86rem",fontWeight:800,
                      letterSpacing:"0.05em",textTransform:"uppercase",color:col,
                      margin:"0.15rem 0 0.25rem"}}>
                      {tag}{picked?" · your pick":""}
                    </div>
                    <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.1rem",color:pal.ink2,
                      lineHeight:1.55}}>{verdict}</div>
                  </motion.div>}
                </motion.button>
              )
            })}
          </div>
        </div>

        {!negDone&&<motion.button
          disabled={!negReady}
          whileHover={negReady?{scale:1.02,y:-1}:{}} whileTap={negReady?{scale:0.97}:{}}
          onClick={()=>{if(negReady){setNegDone(true);playSound(negAllRight?"correct":"wrong")}}}
          style={{width:"100%",marginTop:"0.9rem",padding:"0.8rem",borderRadius:11,border:"none",
            cursor:negReady?"pointer":"default",
            background:negReady?pal.pur:(dark?"rgba(255,255,255,0.07)":"rgba(0,0,0,0.06)"),
            color:negReady?"#fff":pal.ink2,fontFamily:"'Fraunces',serif",
            fontSize:"1.08rem",fontWeight:700,
            boxShadow:negReady?`0 5px 16px ${pal.pur}44`:"none",transition:"all 0.2s"}}>
          {negReady?"Commit to it":"Both cells and the arrow first"}
        </motion.button>}

        {negDone&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}
          transition={{delay:0.4}} style={{marginTop:"0.9rem",padding:"0.85rem 1rem",
          borderRadius:11,background:dark?`${pal.gold}10`:`${pal.gold}08`,
          borderLeft:`4px solid ${pal.gold}`}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
            lineHeight:1.72}}>
            ¬ walks through the quantifier and flips it, so{" "}
            <b style={{color:pal.gold}}>a claim that something does not exist becomes a claim
            that something does</b>. That is the whole reason contradiction works: "no fraction
            squares to 2" gives you nothing to hold, while its negation hands you the fraction
            itself, ready to be taken apart. You do exactly that two slides from now.
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.16rem",color:pal.ink2,
            lineHeight:1.7,marginTop:"0.5rem"}}>
            The arrow version earns its keep the same way: when the hypothesis you are handed is
            awkward and its negation is clean, prove the contrapositive and keep the result.
          </div>
        </motion.div>}

        {step===2&&negDone&&<motion.button whileHover={{scale:1.02,y:-1}} whileTap={{scale:0.97}}
          initial={{opacity:0,y:6}} animate={{opacity:1,y:0}} transition={{delay:0.6}}
          onClick={()=>setStep(3)}
          style={{width:"100%",padding:"0.75rem",borderRadius:10,border:"none",cursor:"pointer",
            background:pal.teal,color:"#fff",fontFamily:"'Fraunces',serif",
            fontSize:"1rem",fontWeight:700,marginTop:"0.6rem"}}>
          {/* Names the act, not the topic behind it. */}
          Show the six parts of a proof →
        </motion.button>}
      </div>
    </div>
    </motion.div>}

    {/* Step 3: anatomy of a proof */}
    {step>=3&&<motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}>
    <div style={{borderRadius:13,overflow:"hidden",marginBottom:"0.85rem",
      border:`2px solid ${pal.teal}50`}}>
      <div style={{padding:"0.75rem 1rem",
        background:dark?`${pal.teal}10`:`${pal.teal}07`,
        borderBottom:`1.5px solid ${pal.teal}28`,
        fontFamily:"'DM Mono',monospace",fontSize:"1rem",fontWeight:700,color:pal.teal}}>
        Anatomy of a proof, the standard structure
      </div>
      <div style={{padding:"0.9rem 1rem",background:dark?"rgba(0,0,0,0.12)":"#fff",
        display:"flex",flexDirection:"column",gap:"0.45rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.25rem",fontWeight:700,color:pal.ink,
          lineHeight:1.55,marginBottom:"0.3rem"}}>
          Six parts, always in this order. You will see this skeleton in every proof you ever read.
        </div>
        {[
          {part:"Claim",col:pal.blue,
           text:"Say exactly what you are about to prove. Any wobble here poisons every line under it.",
           ex:"Theorem: for all integers n, n² + n is even."},
          {part:"Proof",col:pal.teal,
           text:"Write 'Proof.' One word, and the reader knows what follows is an argument and not a chat about one.",
           ex:"Proof."},
          {part:"Setup",col:pal.gold,
           text:"Bring out the objects you are going to reason about. Name them. Say what you are assuming.",
           ex:"Let n be any integer."},
          {part:"Argument",col:pal.pur,
           text:"The chain itself. Every link forced by the one above it, by a rule of logic or something already known.",
           ex:"n² + n = n(n+1). One of n, n+1 must be even (consecutive integers). So their product is even."},
          {part:"Conclusion",col:pal.teal,
           text:"Say what you have shown, and say it in the words of the claim you started with.",
           ex:"Therefore n² + n is even for any integer n."},
          {part:"QED / ∎",col:pal.teal,
           text:"Mark the end. Quod Erat Demonstrandum, what was to be demonstrated. The chain is closed.",
           ex:"∎"},
        ].map(({part,col,text,ex})=>(
          <div key={part} style={{display:"flex",gap:"0.85rem",alignItems:"flex-start",
            padding:"0.6rem 0.85rem",borderRadius:10,
            background:dark?`${col}0d`:`${col}08`,border:`1.5px solid ${col}35`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.05rem",fontWeight:800,
              color:col,flexShrink:0,width:86}}>{part}</div>
            <div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
                color:pal.ink,lineHeight:1.65,marginBottom:"0.25rem"}}>{text}</div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.05rem",fontWeight:600,
                color:col,fontStyle:"italic"}}>{ex}</div>
            </div>
          </div>
        ))}
      </div>
    </div>
    </motion.div>}

    {/* `listen` because the slide has already put the two languages side by
        side and named what "some" and "most" hide; this question only asks
        whether that landed. The bridge, the recap and the badge all say
        eight, which is how many symbols the slide teaches and how many the
        reader can count on screen. The tip names the kind of failure at
        stake rather than quoting an option or handing over the
        counterexample, which is the explanation's job. */}
    {/* MCQ option balance. All three options end in a short
        self-description, which is the right shape, but the correct one must
        not end on the question's own word, 'precise', or it matches the
        prompt on vocabulary before any logic is read. Its trailer says what
        the claim covers, which is true of it and gives nothing away. */}
    {step>=3&&<MCQ dark={dark}
      topic="Precision in a claim"
      flavour="listen"
      bridge="Eight symbols and a six-part skeleton, all bought to make a claim readable exactly one way. Now it runs backwards: read the wording and ask what each claim still needs before a proof can open."
      coachTip="There is more than one way for a claim to be unprovable, and only one of them is about being false. Both kinds are sitting in front of you."
      q='Which statement is precisely formed and could begin a valid proof?'
      options={[
        '∀n ∈ ℤ: n(n+1) is even; a statement about every integer without exception.',
        'Most large numbers have lots of prime factors, a clear mathematical observation.',
        'If you square a number it gets bigger, obviously true and worth proving.',
      ]}
      correct={0}
      explanation={<>
        The ∀n ∈ ℤ statement names its quantifier and its universe. <strong>∀n ∈ ℤ</strong> fixes exactly which
        objects are being talked about, and "n(n+1) is even" is either true or false for each one,
        so a proof has something it can close. The claim about large numbers rests on <strong>most</strong> and{" "}
        <strong>lots</strong>, neither of which is a quantity, so there is nothing there to prove or
        to disprove.
        <ExNote dark={dark} accent={pal.gold} label="The squaring claim fails for a second reason">
          It is false. At <strong>x = 0.5</strong>, squaring makes the number smaller, so the claim
          fails before informality is even the problem.
        </ExNote>
      </>}
      takeaway={<>A claim is provable only once you can say which objects it ranges over and what would count as a single failure. If you cannot name a counterexample's shape, the claim is not yet mathematics.</>}
      hint="A provable claim names its universe and leaves exactly one way to fail. So try building a counterexample to each of these. Where you cannot even say what one would look like, there is nothing there to prove."
      onAnswer={v=>{if(v){setAns(true);}}}
    />}

    {ans&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(68,51,204,0.1)":"rgba(68,51,204,0.06)",
        border:`1.5px solid ${pal.blue}`,fontFamily:"'Fraunces',serif",
        fontSize:"1.2rem",color:pal.ink,lineHeight:1.72}}>
        ∀, ∃, ∧, ∨, ⟹, ⟺, ¬, ∴: eight symbols that eliminate ambiguity entirely, and the
        rule you filled in yourself,{" "}
        <strong style={{color:pal.pur}}>¬ crossing a quantifier</strong>, is the one every
        contradiction proof opens with. Every proof follows the same structure: claim, setup,
        argument, conclusion, QED.{" "}
        <span style={{fontWeight:700}}>Precision is not pedantry, it is the only way to be
        certain.</span>
      </div>
      <Badge dark={dark} label="∀ ∃ ∧ ∨ ⟹ ⟺ ¬ ∴ · quantifier · implication · proof structure"/>
      <SlideVerdict dark={dark}/>
      <Next dark={dark} onClick={next}/>
    </motion.div>}
  </>
}

// Slide 3: direct proof
function PR_S3({next,dark}){
  const pal=P(dark)
  // ONE anti-repeat ref pair shared by every answerable thing on this slide,
  // so two questions answered back to back can never land on the identical
  // coach reaction line.
  const sharedCorrectRef=useRef(-1)
  const sharedWrongRef=useRef(-1)
  const[step,setStep]=useState(0)
  const[ans,setAns]=useState(null)
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",9000)},[])

  const buildSteps=[
    {label:"The claim",phase:"Setup",
     prompt:"Before writing a single line: what will a direct proof of 'if n is odd, then n² is odd' actually require you to do?",
     options:["Assume n is odd, then derive that n² must be odd as a consequence.",
              "Try several odd values of n and confirm n² comes out odd each time.",
              "Assume n² is odd and work backwards to show n was odd."],
     correct:0,
     text:"Theorem: if n is odd, then n² is odd. Take the hypothesis as given, walk forward one forced step at a time, and keep going until n² being odd falls out the far end.",
     note:"This needs to hold for every possible odd number, not just the ones we try. That rules out checking examples."},
    {label:"Encode the hypothesis",phase:"Setup",
     prompt:"'n is odd' is a word. To compute with it, you need it as algebra. How do you write it?",
     options:["n = 2k","n = 2k + 1","n = k + 1"],
     correct:1,
     text:"Assume n is odd. By definition: n = 2k + 1, for some integer k.",
     note:"The integer k can be anything: k=0 gives n=1, k=1 gives n=3, k=5 gives n=11. One expression covers them all."},
    {label:"Square both sides",phase:"Argument",
     prompt:"We want to know about n². Now that n = 2k+1, what's the immediate next move?",
     options:["Add 1 to both sides of n = 2k+1.","Square both sides: n² = (2k+1)².","Divide both sides by 2."],
     correct:1,
     text:"n² = (2k + 1)²",
     note:"Nothing happened here. n is 2k+1, so n² is (2k+1)². Same object, different clothes."},
    {label:"Expand",phase:"Argument",
     prompt:"Expand (2k+1)² correctly using the distributive law:",
     options:["4k² + 4k + 1","4k² + 2k + 1","2k² + 4k + 1"],
     correct:0,
     text:"n² = 4k² + 4k + 1",
     note:"(2k+1)² = (2k+1)(2k+1) = 4k² + 2k + 2k + 1 = 4k² + 4k + 1."},
    {label:"Regroup",phase:"Argument",
     prompt:"To show n² is odd, we need the form 2·(integer) + 1. How should 4k² + 4k + 1 be regrouped?",
     options:["2(2k² + 2k) + 1","4(k² + k) + 1","2(k² + 2k) + 1"],
     correct:0,
     text:"n² = 2(2k² + 2k) + 1",
     note:"Pull a 2 out of the first two terms: 4k² + 4k = 2(2k² + 2k). You are not simplifying, you are dressing n² up as the definition of odd."},
    {label:"Name the integer",phase:"Argument",
     prompt:"Is 2k² + 2k guaranteed to be an integer, for every integer k?",
     options:["Yes, sums and products of integers are always integers.","Only when k is even.","No, only when k > 0."],
     correct:0,
     text:"Let m = 2k² + 2k. Since k is an integer, m is also an integer.",
     note:"2k² + 2k is a perfectly good integer, just a polynomial in k. Calling it m makes the final line readable."},
    {label:"Conclude",phase:"Conclusion",
     prompt:"We've reached n² = 2m + 1, where m is an integer. What does this let you conclude?",
     options:["n² is odd, since this matches the definition of odd exactly.",
              "n² is even, since 2m is always even.",
              "Nothing yet, we'd still need to check specific values."],
     correct:0,
     text:"n² = 2m + 1  →  n² is odd by definition.",
     note:"We did not assume n² was odd; we derived it from n = 2k+1 alone. That is the whole proof."},
  ]

  return<>
    <SlideIntro dark={dark} beats={[
      {mood:"idle",eyebrow:"Coach Pi",
       text:"Seven moves from n = 2k+1 to n squared being odd, and you make every one of them."},
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}}>
      <div style={{display:"flex",alignItems:"center",gap:"0.55rem",marginBottom:"0.7rem"}}>
        <div style={{width:"20px",height:"3px",borderRadius:"2px",background:pal.blue,flexShrink:0}}/>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",fontWeight:700,
          color:pal.blue,textTransform:"uppercase",letterSpacing:"0.15em"}}>
          Direct proof
        </div>
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.3rem",fontWeight:800,
        color:pal.ink,lineHeight:1.2,letterSpacing:"-0.02em",marginBottom:"1rem"}}>
        The most natural way to prove.<br/>
        <span style={{color:pal.blue}}>Assume. Compute. Conclude.</span>
      </div>

      {/* Three beats: what a direct proof does, that it needs no tricks, and
          that its one real skill is translation. The translation, being the
          move the whole slide turns on, is the hero object on screen rather
          than an example inside a sentence. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,
        color:pal.ink,lineHeight:1.5,marginBottom:"0.45rem"}}>
        You take the hypothesis you are given and follow logical steps forward
        until the conclusion falls out.
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.18rem",color:pal.ink2,
        lineHeight:1.65,marginBottom:"0.95rem"}}>
        No tricks, no clever detours, just a straight line of reasoning.
      </div>

      <div style={{textAlign:"center",padding:"1rem 0.9rem",borderRadius:14,marginBottom:"0.9rem",
        border:`2px solid ${pal.blue}45`,background:dark?`${pal.blue}0c`:`${pal.blue}06`}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",fontWeight:800,
          letterSpacing:"0.12em",textTransform:"uppercase",color:pal.blue,marginBottom:"0.55rem"}}>
          The one skill that matters
        </div>
        <div style={{display:"flex",alignItems:"center",justifyContent:"center",
          gap:"0.85rem",flexWrap:"wrap"}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.6rem",fontStyle:"italic",
            color:pal.ink2,fontWeight:600}}>"n is even"</div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.7rem",
            fontWeight:800,color:pal.blue}}>→</div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"2.4rem",fontWeight:800,
            color:pal.blue,lineHeight:1.1}}>n = 2k</div>
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.18rem",color:pal.ink,
          lineHeight:1.65,marginTop:"0.6rem"}}>
          A description you can only nod at becomes a tool you can compute with.
        </div>
      </div>

      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.18rem",color:pal.ink,
        lineHeight:1.7,marginBottom:"1.1rem"}}>
        "n is a multiple of 3" becomes n = 3m, the same way. Once the hypothesis lives in
        algebra, the algebra usually carries you the rest of the way.
      </div>
    </motion.div>

    {/* Step 0: the recipe */}
    <div style={{borderRadius:13,overflow:"hidden",marginBottom:"0.6rem",
      border:`2px solid ${pal.blue}${step>=1?"70":"40"}`}}>
      <div style={{padding:"0.75rem 1rem",
        background:dark?"linear-gradient(135deg,#0a0818,#12102a)":"linear-gradient(135deg,#f0eeff,#dcd8ff)",
        borderBottom:`1.5px solid ${pal.blue}28`,
        fontFamily:"'DM Mono',monospace",fontSize:"1rem",fontWeight:700,color:pal.blue}}>
        The direct proof recipe
      </div>
      <div style={{padding:"0.9rem 1rem",background:dark?"#0e0c18":"#fafaff",
        display:"flex",flexDirection:"column",gap:"0.4rem"}}>
        {[
          {n:"1",label:"Write the claim",col:pal.blue,
           desc:"Say exactly what P implies Q. Know which one you are handed and which one you owe, before you write a single line."},
          {n:"2",label:"Assume P",col:pal.pur,
           desc:"Take the hypothesis as true, then encode it on the spot: 'n is even' becomes n = 2k. That letter is the whole move."},
          {n:"3",label:"Manipulate",col:pal.gold,
           desc:"Algebra, definitions, theorems you already own. Each line forced by the one above it. No jumps."},
          {n:"4",label:"Arrive at Q",col:pal.teal,
           desc:"Show the expression now matches the definition of the conclusion. You never stated Q, you derived it. That is the proof."},
          {n:"5",label:"Write Q.E.D.",col:pal.teal,
           desc:"Quod Erat Demonstrandum, what was to be demonstrated. Mark the end so nobody wonders whether more is coming."},
        ].map(({n,label,col,desc})=>(
          <div key={n} style={{display:"flex",gap:"0",borderRadius:11,overflow:"hidden",
            border:`1.5px solid ${col}35`}}>
            {/* Number badge */}
            <div style={{display:"flex",alignItems:"center",justifyContent:"center",
              width:52,flexShrink:0,
              background:dark?`${col}18`:`${col}12`,
              borderRight:`1.5px solid ${col}30`}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.6rem",
                fontWeight:700,color:col}}>{n}</div>
            </div>
            {/* Content */}
            <div style={{padding:"0.7rem 0.9rem",background:dark?"rgba(0,0,0,0.12)":"#fff",
              flex:1}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.08rem",fontWeight:800,
                color:col,marginBottom:"0.25rem"}}>{label}</div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
                color:pal.ink,lineHeight:1.65}}>{desc}</div>
            </div>
          </div>
        ))}
        {step===0&&<motion.button whileHover={{scale:1.02,y:-1}} whileTap={{scale:0.97}}
          onClick={()=>setStep(1)}
          style={{width:"100%",padding:"0.75rem",borderRadius:10,border:"none",cursor:"pointer",
            background:pal.blue,color:"#fff",fontFamily:"'Fraunces',serif",
            fontSize:"1rem",fontWeight:700,boxShadow:`0 4px 14px ${pal.blue}44`,marginTop:"0.2rem"}}>
          Build a proof together →
        </motion.button>}
      </div>
    </div>

    {/* Step 1: guided proof builder */}
    {step>=1&&<motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}>
    <div style={{borderRadius:13,overflow:"hidden",marginBottom:"0.6rem",
      border:`2px solid ${pal.teal}${step>=2?"70":"40"}`}}>
      <div style={{padding:"0.75rem 1rem",
        background:dark?`${pal.teal}10`:`${pal.teal}07`,
        borderBottom:`1.5px solid ${pal.teal}28`,
        fontFamily:"'DM Mono',monospace",fontSize:"1rem",fontWeight:700,color:pal.teal}}>
        You make every move
      </div>
      <div style={{padding:"0.9rem 1rem",background:dark?"rgba(0,0,0,0.12)":"#fff",
        display:"flex",flexDirection:"column",gap:"0.4rem"}}>
        {/* No lines explaining how the widget behaves: it already shows a
            wrong pick greying out and a right one locking in. The theorem
            takes that space, and the instruction is two words on a pill. */}
        <div style={{textAlign:"center",marginBottom:"0.35rem"}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",fontWeight:800,
            letterSpacing:"0.12em",textTransform:"uppercase",color:pal.teal,marginBottom:"0.4rem"}}>
            Theorem
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.2rem",fontWeight:700,
            color:pal.ink,lineHeight:1.25,letterSpacing:"-0.015em"}}>
            n odd <span style={{color:pal.teal,fontWeight:800}}>⟹</span> n² odd
          </div>
          <div style={{display:"inline-flex",alignItems:"center",gap:"0.5rem",marginTop:"0.65rem",
            fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:800,
            letterSpacing:"0.08em",textTransform:"uppercase",color:pal.teal,
            background:dark?`${pal.teal}22`:`${pal.teal}12`,border:`1.5px solid ${pal.teal}`,
            borderRadius:20,padding:"0.42rem 1rem"}}>
            <motion.span animate={{x:[0,4,0]}} transition={{duration:1.5,repeat:Infinity,ease:"easeInOut"}}
              style={{display:"inline-block"}}>▸</motion.span>
            Pick each move
          </div>
        </div>
        {/* The six-part skeleton was named one slide ago; this is the first
            time the reader has to fill it in. */}
        <DecisionProof dark={dark} pal={pal} steps={buildSteps} accent={pal.teal}
          flavour="work" topic="Direct proof"
          bridge="You can name the six parts of a proof now, which is not the same as being able to write one. Seven moves from n = 2k+1 to n² odd, and none of them are written for you."
          correctMsgRef={sharedCorrectRef} wrongMsgRef={sharedWrongRef}
          onAllDone={step===1&&<motion.button whileHover={{scale:1.02,y:-1}} whileTap={{scale:0.97}}
            onClick={()=>setStep(2)}
            style={{width:"100%",padding:"0.75rem",borderRadius:10,border:"none",cursor:"pointer",
              background:pal.teal,color:"#fff",fontFamily:"'Fraunces',serif",
              fontSize:"1rem",fontWeight:700,marginTop:"0.3rem"}}>
            {/* Names the act, not the topic behind it. */}
            Show what the translation buys →
          </motion.button>}/>
      </div>
    </div>
    </motion.div>}

    {/* Step 2: the translation insight */}
    {step>=2&&<motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}>
    <div style={{borderRadius:13,overflow:"hidden",marginBottom:"0.85rem",
      border:`2px solid ${pal.gold}50`}}>
      <div style={{padding:"0.75rem 1rem",
        background:dark?`${pal.gold}12`:`${pal.gold}08`,
        borderBottom:`1.5px solid ${pal.gold}30`,
        fontFamily:"'DM Mono',monospace",fontSize:"1rem",fontWeight:700,color:pal.gold}}>
        The most important skill in direct proof: translating words into mathematics
      </div>
      <div style={{padding:"0.9rem 1rem",background:dark?"rgba(0,0,0,0.12)":"#fff",
        display:"flex",flexDirection:"column",gap:"0.65rem"}}>

        {/* The lead line is the hero, and then the thing school books skip:
            every one of these definitions is secretly an ∃ claim, and
            encoding the hypothesis is nothing more exotic than giving that
            hidden witness a name. Saying so turns four separate translations
            into one habit, and it is what the ∃ card on the language slide
            was setting up. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.55rem",fontWeight:700,
          color:pal.ink,lineHeight:1.45}}>
          "n is even" is a <span style={{color:pal.ink2}}>description</span>.{" "}
          "n = 2k" is a <span style={{color:pal.gold}}>tool</span>.
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.18rem",color:pal.ink2,
          lineHeight:1.7,marginTop:"-0.25rem"}}>
          Not because equations are nicer, but because they are the only form you can compute with.
        </div>

        <div style={{borderRadius:12,padding:"0.9rem 1.05rem",
          border:`2px solid ${pal.blue}45`,background:dark?`${pal.blue}0e`:`${pal.blue}07`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",fontWeight:800,
            letterSpacing:"0.1em",textTransform:"uppercase",color:pal.blue,marginBottom:"0.45rem"}}>
            What is really going on
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.75}}>
            Every definition below is an <b style={{color:pal.blue}}>∃ claim in disguise</b>.
            "n is even" means <i>there exists an integer k with n = 2k</i>. So the translation
            is never invention: you are told such a k exists, and you simply{" "}
            <b style={{color:pal.blue}}>give it a name</b> so the algebra can hold onto it.
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.16rem",color:pal.ink2,
            lineHeight:1.7,marginTop:"0.45rem"}}>
            That is why this works on a definition you have never met. Find the hidden "there
            exists", name the thing, and you have your first line.
          </div>
        </div>

        {[
          {word:"n is even",tag:"EVEN",col:pal.teal,
           algebra:"n = 2k",
           where:"k is any integer",
           why:"Even means 2 divides n with no remainder, so n is literally 2 multiplied by something whole. Every even number has this form, no exceptions.",
           eg:"4 = 2·2,  18 = 2·9,  100 = 2·50"},
          {word:"n is odd",tag:"ODD",col:pal.pur,
           algebra:"n = 2k + 1",
           where:"k is any integer",
           why:"Every odd number sits exactly one step above a multiple of 2. The +1 is what makes it odd; without it, you would have an even number.",
           eg:"1 = 2·0+1,  3 = 2·1+1,  7 = 2·3+1,  99 = 2·49+1"},
          {word:"n is a multiple of m",tag:"MULTIPLE",col:pal.blue,
           algebra:"n = mk",
           where:"k is any integer",
           why:"A multiple of m is a number m divides evenly. Writing n = mk makes this literal: n contains m as a factor exactly k times.",
           eg:"Multiples of 6:  12 = 6·2,  18 = 6·3,  60 = 6·10"},
          {word:"a divides b  (written a|b)",tag:"DIVIDES",col:pal.gold,
           algebra:"b = ak",
           where:"k is some integer",
           why:"a|b means b splits into groups of a with nothing left over. b = ak makes this literal: b is exactly k copies of a.",
           eg:"6|18  because  18 = 6·3     |     4|100  because  100 = 4·25"},
        ].map(({word,tag,col,algebra,where,why,eg})=>(
          <div key={word} style={{borderRadius:14,overflow:"hidden",
            border:`2.5px solid ${col}55`,marginBottom:"0.1rem",
            boxShadow:dark?`0 4px 22px ${col}26`:`0 4px 16px ${col}1c`}}>

            {/* Row 1: tag + word → algebra */}
            <div style={{display:"flex",alignItems:"center",
              padding:"0.8rem 1.1rem",gap:"0.85rem",flexWrap:"wrap",
              background:dark?`linear-gradient(135deg,${col}26,${col}0c)`:`linear-gradient(135deg,${col}18,${col}08)`,
              borderBottom:`1.5px solid ${col}30`}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.74rem",fontWeight:700,
                color:"#fff",background:col,borderRadius:6,padding:"0.25rem 0.6rem",
                letterSpacing:"0.08em",flexShrink:0}}>{tag}</div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.35rem",
                fontStyle:"italic",color:pal.ink,flex:1,minWidth:150}}>{word}</div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",
                fontWeight:800,color:col}}>→</div>
              {/* The algebra takes the card's own colour, so the translation
                  and the tag it belongs to read as one thing. */}
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"2.2rem",
                fontWeight:800,color:col,lineHeight:1.1}}>{algebra}</div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.08rem",
                color:pal.ink2,fontStyle:"italic",flexBasis:"100%",marginTop:"-0.1rem"}}>
                where {where}
              </div>
            </div>

            {/* Row 2: why */}
            <div style={{padding:"0.9rem 1.1rem",
              background:dark?"rgba(0,0,0,0.15)":"#fff",
              borderBottom:`1px solid ${pal.bdr}35`}}>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.16rem",
                color:pal.ink,lineHeight:1.85,marginBottom:"0.5rem"}}>{why}</div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.15rem",fontWeight:700,
                color:col,letterSpacing:"0.01em"}}>{eg}</div>
            </div>

          </div>
        ))}

        {/* No closing strip here. The block's header, the hero line above as
            description against tool, and the slide's own intro already say
            that translation is the first real move, and "the proof writes
            itself" overstates what follows. The four translation cards are a
            stronger place to end. */}

      </div>
    </div>
    </motion.div>}
    {/* The line carries the reader from one hidden ∃ to two of them. The
        flavour is `last` because this closes the slide: `work` is already
        worn by the seven-step builder higher up, and the slide's two
        challenges must not announce themselves identically. */}
    {step>=2&&<MCQ dark={dark} correctMsgRef={sharedCorrectRef} wrongMsgRef={sharedWrongRef}
      topic="Opening a direct proof"
      flavour="last"
      bridge="Encoding the hypothesis is finding the hidden there-exists and giving it a name, and you have now done that for one odd number. This claim hands you two of them at once."
      coachTip="Every option here is a legal thing to write. The question is whether it is the first line of the proof you were actually asked for."
      q="To prove 'if m and n are odd, then mn is odd' by direct proof, what should be the first step?"
      options={[
        "Write m = 2j+1 and n = 2k+1 for integers j and k, then compute mn = (2j+1)(2k+1).",
        "Check several examples: 3×5=15, 7×9=63, 11×13=143. All odd. The pattern is clear.",
        "Assume mn is even and derive a contradiction.",
      ]}
      correct={0}
      explanation={<>
        <ExSteps dark={dark} accent={pal.gold} steps={[
          <>Encode both hypotheses, each with its own letter: <strong>m = 2j+1</strong> and{" "}
            <strong>n = 2k+1</strong>. Two separate odd numbers hide two separate integers, and one
            shared letter would have quietly assumed m = n.</>,
          <>Compute: mn = <strong>4jk+2j+2k+1</strong>.</>,
          <>Regroup into the shape you are aiming at: <strong>2(2jk+j+k)+1</strong>, two times an
            integer plus one, which is the definition of odd.</>,
        ]}/>
        <div style={{marginTop:"0.7rem"}}>
          The option that checks examples is evidence. The one that assumes mn is even is contradiction, a different technique entirely.
        </div>
      </>}
      takeaway={<>Each hypothesis gets its own fresh letter. Sharing a letter between two independent objects quietly adds an assumption nobody gave you, and it is the most common way a first proof breaks.</>}
      hint="m odd and n odd are two independent facts about two independent numbers. Count how many separate letters an honest encoding needs before you read the options."
      onAnswer={v=>{if(v){setAns(true);}}}
    />}

    {ans&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(68,51,204,0.1)":"rgba(68,51,204,0.06)",
        border:`1.5px solid ${pal.blue}`,fontFamily:"'Fraunces',serif",
        fontSize:"1.2rem",color:pal.ink,lineHeight:1.72}}>
        Direct proof: assume the hypothesis, <strong style={{color:pal.blue}}>encode it
        algebraically</strong>, manipulate to the conclusion. The central skill is translation,
        and every definition you translate is a hidden{" "}
        <strong style={{color:pal.blue}}>∃</strong> whose witness you are simply naming.{" "}
        <span style={{fontWeight:700}}>Once n = 2k+1, the algebra leads you where you need to
        go.</span>
      </div>
      <Badge dark={dark} label="direct proof · hypothesis · algebraic encoding · conclude"/>
      <SlideVerdict dark={dark}/>
      <Next dark={dark} onClick={next}/>
    </motion.div>}
  </>
}
// Slide 4: proof by contradiction
function PR_S4({next,dark}){
  const pal=P(dark)
  // ONE anti-repeat ref pair shared by every answerable thing on this slide,
  // so two questions answered back to back can never land on the identical
  // coach reaction line.
  const sharedCorrectRef=useRef(-1)
  const sharedWrongRef=useRef(-1)
  const[step,setStep]=useState(0)
  const[ans,setAns]=useState(null)
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",9000)},[])

  const sqrtSteps=[
    {label:"Claim",phase:"Setup",
     prompt:"√2 is irrational. What does that actually mean?",
     options:["It cannot be written as a fraction a/b of integers, no matter how you choose a and b.",
              "It's simply a very large number.",
              "It cannot be computed to any decimal places at all."],
     correct:0,
     text:"√2 is irrational.",
     note:"√2 cannot be written as a fraction a/b where a and b are integers with no common factor."},
    {label:"Assume opposite",phase:"Setup",
     prompt:"A proof by contradiction always opens the same way. What should you assume instead of the claim?",
     options:["Assume √2 IS rational, for the sake of contradiction.",
              "Assume √2 = 1.5, to make the arithmetic simple.",
              "List every rational number and check whether any equals √2."],
     correct:0,
     text:"Suppose for contradiction that √2 IS rational.",
     note:"Nobody is asking you to believe it. You assume the opposite on purpose, hand it a rope, and wait."},
    {label:"Write it",phase:"Setup",
     prompt:"If √2 is rational, how must you be able to write it, to set up the strongest possible assumption?",
     options:["As a/b, where a and b are integers with no common factors (fully reduced).",
              "As a/b, for any integers a and b, possibly sharing factors.",
              "As a whole number."],
     correct:0,
     text:"Then √2 = a/b, where a, b are integers with no common factors (fully reduced fraction).",
     note:"Every rational can be written fully reduced, so asking for it costs nothing. And it is the trap: you set it here, and it does not spring until the very last line."},
    {label:"Square both sides",phase:"Argument",
     prompt:"Square both sides of √2 = a/b to eliminate the root. What do you get?",
     options:["2 = a²/b², so a² = 2b².","2 = a/b², so a = 2b².","4 = a²/b², so a² = 4b²."],
     correct:0,
     text:"2 = a²/b², so a² = 2b².",
     note:"The root is gone. What is left is a plain sentence about two whole numbers, and whole numbers you can push around."},
    {label:"Conclude about a",phase:"Argument",
     prompt:"a² = 2b² means a² is even. What must be true of a itself?",
     options:["a must be even too.","a must be odd.","a's parity can't be determined from this."],
     correct:0,
     text:"a² is even (it equals 2b²). So a must be even. Write a = 2k.",
     note:"If a were odd, a² would be odd; you proved that yourself in the direct-proof slide. So a² even forces a even."},
    {label:"Substitute",phase:"Argument",
     prompt:"Substitute a = 2k into a² = 2b² and simplify. What do you get?",
     options:["b² = 2k²","b² = 4k²","b = 2k²"],
     correct:0,
     text:"(2k)² = 2b², so 4k² = 2b², so b² = 2k².",
     note:"One substitution, and the same equation is now talking about b instead of a. Watch what it says about it."},
    {label:"Conclude about b",phase:"Argument",
     prompt:"b² = 2k² means b² is even too. By the same reasoning as before, what follows?",
     options:["b must be even as well.","b must be odd.","Nothing, b's parity is unrelated to a's."],
     correct:0,
     text:"b² is even. So b is also even.",
     note:"Exactly the argument you just ran on a, reused without a word of new work."},
    {label:"⚡ Contradiction",phase:"Argument",
     prompt:"a and b are both even. Why is that fatal to the assumption?",
     options:["Both share the factor 2, but we assumed a/b had no common factors at all.",
              "Even numbers can't be squared.",
              "It means a/b actually equals 1, which is false."],
     correct:0,
     text:"Both a and b are even; they share the factor 2. But we assumed they had no common factors. ↯",
     note:"↯ is the symbol for a contradiction. And notice where this one came from: not from outside, but from the assumption eating itself."},
    {label:"Conclude",phase:"Conclusion",
     prompt:"Assuming √2 is rational led to an impossible situation. What must you conclude?",
     options:["√2 is irrational, the assumption must have been false.",
              "√2 = a/b after all, contradiction or not.",
              "The proof is inconclusive and needs a different approach."],
     correct:0,
     text:"Therefore √2 is irrational. ∎",
     note:"Exactly one line in that chain was chosen rather than forced, and it was the assumption. So the assumption is what breaks. √2 is not a fraction, and nobody is ever going to find one."},
  ]

  return<>
    <SlideIntro dark={dark} beats={[
      {mood:"idle",eyebrow:"Coach Pi",
       text:"We break an assumption on purpose and watch it collapse."},
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}}>
      <div style={{display:"flex",alignItems:"center",gap:"0.55rem",marginBottom:"0.7rem"}}>
        <div style={{width:"20px",height:"3px",borderRadius:"2px",background:pal.blue,flexShrink:0}}/>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",fontWeight:700,
          color:pal.blue,textTransform:"uppercase",letterSpacing:"0.15em"}}>
          Proof by contradiction
        </div>
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.3rem",fontWeight:800,
        color:pal.ink,lineHeight:1.2,letterSpacing:"-0.02em",marginBottom:"1rem"}}>
        To prove something is true,<br/>
        <span style={{color:pal.red}}>assume it is false. Then watch reality break.</span>
      </div>

      {/* The theorem is the hero object, and the history sits in a card of
          its own rather than trailing the definition, so the logic of the
          technique, the result it produced and the legend about the ship are
          not three beats at one weight. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,
        color:pal.ink,lineHeight:1.5,marginBottom:"0.45rem"}}>
        Instead of proving P is true, assume P is false and show that assumption
        leads somewhere logically impossible.
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.18rem",color:pal.ink2,
        lineHeight:1.65,marginBottom:"0.95rem"}}>
        Contradictions cannot exist, so the assumption was wrong, so P must be true.
      </div>

      <div style={{textAlign:"center",padding:"1.05rem 0.9rem",borderRadius:14,marginBottom:"0.9rem",
        border:`2px solid ${pal.pur}50`,background:dark?`${pal.pur}12`:`${pal.pur}07`}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",fontWeight:800,
          letterSpacing:"0.12em",textTransform:"uppercase",color:pal.pur,marginBottom:"0.5rem"}}>
          What it proved
        </div>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"2.6rem",fontWeight:800,
          color:pal.pur,lineHeight:1.15}}>
          √2 ≠ a/b
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.18rem",color:pal.ink,
          lineHeight:1.65,marginTop:"0.5rem"}}>
          For no integers a and b. Not a hard fraction to find: no fraction at all.
        </div>
      </div>

      <div style={{display:"flex",gap:"0.7rem",alignItems:"flex-start",padding:"0.8rem 1rem",
        borderRadius:12,marginBottom:"1.1rem",
        background:dark?`${pal.gold}0e`:`${pal.gold}08`,border:`1.5px solid ${pal.gold}40`}}>
        <span style={{fontSize:"1.4rem",flexShrink:0}}>🏛️</span>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.7}}>
          The Greeks believed every number was a ratio of whole numbers, so this was one of the
          most shocking results in ancient mathematics. Legend says the man who found it was
          thrown overboard from a ship.
        </div>
      </div>
    </motion.div>

    {/* Step 0: the logic of contradiction */}
    <div style={{borderRadius:13,overflow:"hidden",marginBottom:"0.6rem",
      border:`2px solid ${pal.red}${step>=1?"70":"35"}`}}>
      <div style={{padding:"0.75rem 1rem",
        background:dark?"rgba(180,30,20,0.12)":"rgba(180,30,20,0.07)",
        borderBottom:`1.5px solid rgba(180,30,20,0.25)`,
        fontFamily:"'DM Mono',monospace",fontSize:"1rem",fontWeight:700,color:pal.red}}>
        How contradiction works, the logic
      </div>
      <div style={{padding:"0.9rem 1rem",background:dark?"rgba(0,0,0,0.12)":"#fff",
        display:"flex",flexDirection:"column",gap:"0.55rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.72}}>
          In logic: if a statement P leads to a contradiction, then P must be false.
          This is called <em>reductio ad absurdum</em>, "reduction to the absurd",
          and it is one of the oldest and most powerful proof techniques in mathematics.
        </div>
        <div style={{display:"flex",flexDirection:"column",gap:"0.35rem"}}>
          {[
            {label:"You want to prove",col:pal.blue,t:"Q is true"},
            {label:"Assume instead",col:pal.red,t:"¬Q (Q is false)"},
            {label:"Derive",col:pal.gold,t:"a contradiction, something that cannot be true"},
            {label:"Conclude",col:pal.teal,t:"since ¬Q leads to absurdity, Q must be true ∎"},
          ].map(({label,col,t})=>(
            <div key={label} style={{display:"flex",gap:"0.75rem",alignItems:"center",
              padding:"0.5rem 0.85rem",borderRadius:9,
              background:dark?`${col}0c`:`${col}08`,
              border:`1px solid ${col}28`}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",
                fontWeight:800,color:col,flexShrink:0,width:118}}>{label}</div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:600,
                color:pal.ink,lineHeight:1.6}}>{t}</div>
            </div>
          ))}
        </div>
        {/* A technique exists because a particular SHAPE of claim makes it
            the natural move, and saying so turns four techniques into one
            decision. Teaching the mechanics without the criterion leaves a
            reader able to follow the √2 proof and unable to pick the method
            on a claim they have not seen. The criterion is concrete and
            checkable: when the claim says something does NOT exist, forward
            reasoning has no object to work on, and negation is precisely what
            hands you one. That also makes the negation rules from the
            language slide pay off where they were introduced to pay off. */}
        <div style={{borderRadius:14,overflow:"hidden",marginTop:"0.25rem",
          border:`2px solid ${pal.gold}50`}}>
          <div style={{padding:"0.7rem 1rem",background:dark?`${pal.gold}14`:`${pal.gold}09`,
            borderBottom:`1.5px solid ${pal.gold}30`,fontFamily:"'DM Mono',monospace",
            fontSize:"1rem",fontWeight:800,letterSpacing:"0.06em",color:pal.gold}}>
            When contradiction is the natural move
          </div>
          <div style={{padding:"1rem",background:dark?"rgba(0,0,0,0.15)":"#fff"}}>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:700,
              color:pal.ink,lineHeight:1.45,marginBottom:"0.75rem"}}>
              Reach for it when the claim says{" "}
              <span style={{color:pal.gold}}>no such thing exists</span>.
            </div>
            {/* This paragraph stops at its first clause. The "now you own:"
                line under every example below it and the closing line of the
                block state the same trade, and each of those adds something
                this one does not: the concrete object and the symbolic
                rule. */}
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
              lineHeight:1.75,marginBottom:"0.85rem"}}>
              A claim of non-existence gives a direct proof <b style={{color:pal.gold}}>nothing to
              hold</b>: no object, so no equation, so no first line. Negating it produces the
              object out of thin air, complete with every property the claim said it would need.
            </div>
            <div style={{display:"flex",flexDirection:"column",gap:"0.45rem"}}>
              {[
                {claim:"√2 is irrational",neg:"suppose √2 = a/b, fully reduced",
                 got:"two integers and a shared-factor rule to break"},
                {claim:"There is no largest prime",neg:"suppose the list p₁ … pₙ is complete",
                 got:"a finite list you can multiply together"},
                {claim:"No rational number squares to 3",neg:"suppose some a/b does",
                 got:"an equation a² = 3b² to chase"},
              ].map(({claim,neg,got},i)=>(
                <motion.div key={i} initial={{opacity:0,x:-8}} animate={{opacity:1,x:0}}
                  transition={{delay:0.1+i*0.09,type:"spring",stiffness:260}}
                  style={{borderRadius:11,padding:"0.7rem 0.9rem",
                    border:`1.5px solid ${pal.pur}40`,background:dark?`${pal.pur}0c`:`${pal.pur}06`}}>
                  <div style={{display:"flex",gap:"0.6rem",alignItems:"center",flexWrap:"wrap"}}>
                    <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:700,
                      color:pal.ink2,lineHeight:1.4}}>{claim}</span>
                    <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.15rem",
                      fontWeight:800,color:pal.pur}}>→</span>
                    <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.22rem",fontWeight:700,
                      color:pal.pur,lineHeight:1.4}}>{neg}</span>
                  </div>
                  <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.12rem",color:pal.ink2,
                    lineHeight:1.6,marginTop:"0.25rem"}}>
                    now you own: {got}
                  </div>
                </motion.div>
              ))}
            </div>
            <div style={{marginTop:"0.85rem",fontFamily:"'Fraunces',serif",fontSize:"1.18rem",
              color:pal.ink,lineHeight:1.72}}>
              Same pattern every time, and it is the negation rule from the language slide doing
              the work: <b style={{color:pal.teal}}>¬(∃x: P(x))</b> is what you are proving, so{" "}
              <b style={{color:pal.teal}}>∃x: P(x)</b> is what you assume, and the x it gives you
              is your first line.
            </div>
            <div style={{marginTop:"0.5rem",fontFamily:"'Fraunces',serif",fontSize:"1.16rem",
              color:pal.ink2,lineHeight:1.7}}>
              One warning worth carrying: a contradiction proof tells you the thing cannot exist,
              and never tells you why. It closes the question without ever showing you the reason,
              which is why mathematicians prefer a direct proof when one is available.
            </div>
          </div>
        </div>

        {step===0&&<motion.button whileHover={{scale:1.02,y:-1}} whileTap={{scale:0.97}}
          onClick={()=>setStep(1)}
          style={{width:"100%",padding:"0.75rem",borderRadius:10,border:"none",cursor:"pointer",
            background:pal.red,color:"#fff",fontFamily:"'Fraunces',serif",
            fontSize:"1rem",fontWeight:700,marginTop:"0.3rem"}}>
          Run the proof that broke Greek mathematics →
        </motion.button>}
      </div>
    </div>

    {/* Step 1: the √2 proof, step by step */}
    {step>=1&&<motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}>
    <div style={{borderRadius:13,overflow:"hidden",marginBottom:"0.6rem",
      border:`2px solid ${pal.pur}50`}}>
      <div style={{padding:"0.75rem 1rem",
        background:dark?`${pal.pur}12`:`${pal.pur}08`,
        borderBottom:`1.5px solid ${pal.pur}28`,
        fontFamily:"'DM Mono',monospace",fontSize:"1rem",fontWeight:700,color:pal.pur}}>
        Proving √2 is irrational
      </div>
      <div style={{padding:"0.9rem 1rem",background:dark?"rgba(0,0,0,0.12)":"#fff",
        display:"flex",flexDirection:"column",gap:"0.35rem"}}>
        {/* The claim being attacked, plus a two word pill, rather than two
            lines of stage direction. */}
        <div style={{textAlign:"center",marginBottom:"0.35rem"}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.55rem",fontWeight:700,
            color:pal.ink,lineHeight:1.4}}>
            Suppose <span style={{color:pal.pur,fontWeight:800}}>√2 = a/b</span>. Watch what breaks.
          </div>
          <div style={{display:"inline-flex",alignItems:"center",gap:"0.5rem",marginTop:"0.6rem",
            fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:800,
            letterSpacing:"0.08em",textTransform:"uppercase",color:pal.pur,
            background:dark?`${pal.pur}22`:`${pal.pur}12`,border:`1.5px solid ${pal.pur}`,
            borderRadius:20,padding:"0.42rem 1rem"}}>
            <motion.span animate={{x:[0,4,0]}} transition={{duration:1.5,repeat:Infinity,ease:"easeInOut"}}
              style={{display:"inline-block"}}>▸</motion.span>
            Pick each move
          </div>
        </div>
        {/* `prove` because the slide has already asserted √2 ≠ a/b as a
            finished result; this is the reader checking it rather than taking
            it on trust. */}
        <DecisionProof dark={dark} pal={pal} steps={sqrtSteps} accent={pal.pur}
          flavour="prove" topic="√2 is irrational"
          bridge="Irrational means no pair of whole numbers can do the job, so there is nothing to compute with until you assume such a pair exists. Lowest terms is the condition that later has nowhere left to go."
          correctMsgRef={sharedCorrectRef} wrongMsgRef={sharedWrongRef}
          onAllDone={step===1&&<motion.button whileHover={{scale:1.02,y:-1}} whileTap={{scale:0.97}}
            onClick={()=>setStep(2)}
            style={{width:"100%",padding:"0.75rem",borderRadius:10,border:"none",cursor:"pointer",
              background:pal.pur,color:"#fff",fontFamily:"'Fraunces',serif",
              fontSize:"1rem",fontWeight:700,marginTop:"0.3rem"}}>
            {/* Names the act, not the topic behind it. */}
            See why it shocked the Greeks →
          </motion.button>}/>
      </div>
    </div>
    </motion.div>}

    {/* Step 2: why this matters */}
    {step>=2&&<motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}>
    <div style={{borderRadius:13,overflow:"hidden",marginBottom:"0.85rem",
      border:`2px solid ${pal.blue}45`}}>
      <div style={{padding:"0.75rem 1rem",
        background:dark?"linear-gradient(135deg,#0a0818,#12102a)":"linear-gradient(135deg,#f0eeff,#dcd8ff)",
        borderBottom:`1.5px solid ${pal.blue}28`,
        fontFamily:"'DM Mono',monospace",fontSize:"1rem",fontWeight:700,color:pal.blue}}>
        Why this result was devastating
      </div>
      <div style={{padding:"0.9rem 1rem",background:dark?"#0e0c18":"#fafaff",
        display:"flex",flexDirection:"column",gap:"0.55rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.72}}>
          The Pythagorean school believed that all of reality could be described
          by ratios of whole numbers. "All is number," Pythagoras said,
          and by "number" he meant integers and their ratios.
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.72}}>
          √2 appears naturally: it is the diagonal of a unit square, a physical length
          that exists in the world and can be measured with a ruler.
          But this proof shows it cannot be expressed as any fraction.
          It is a number that fits nowhere in their entire worldview.
        </div>
        {/* Hero line, three short verdicts as chips, and the concession that
            makes the point land kept underneath at supporting weight, so the
            sentence carrying the whole slide is not the last four words of
            five uniform lines. */}
        <div style={{padding:"1rem 1.05rem",borderRadius:12,
          background:dark?`${pal.teal}0e`:`${pal.teal}08`,borderLeft:`4px solid ${pal.teal}`}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.6rem",fontWeight:700,
            color:pal.ink,lineHeight:1.4,marginBottom:"0.65rem"}}>
            It left <span style={{color:pal.teal}}>no escape</span>.
          </div>
          <div style={{display:"flex",gap:"0.4rem",flexWrap:"wrap",marginBottom:"0.7rem"}}>
            {["You cannot argue with it","You cannot find the flaw","You can only accept it"].map((t,i)=>(
              <motion.span key={i} initial={{opacity:0,scale:0.9}} animate={{opacity:1,scale:1}}
                transition={{delay:0.12+i*0.1,type:"spring",stiffness:300}}
                style={{fontFamily:"'Fraunces',serif",fontSize:"1.12rem",color:pal.ink,
                  padding:"0.4rem 0.85rem",borderRadius:999,fontWeight:600,
                  border:`1.5px solid ${pal.teal}55`,background:dark?`${pal.teal}12`:`${pal.teal}0a`}}>
                {t}
              </motion.span>
            ))}
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.72}}>
            If you accept the rules of logic, you must accept the conclusion, even when it
            destroys your entire philosophy of mathematics.
            <strong style={{color:pal.teal}}> That is what proof does.</strong>
          </div>
        </div>
      </div>
    </div>
    </motion.div>}

    {/* `listen` because the answer is in what the reader has just done, nine
        steps ago, not in anything new. The tip points back at those nine
        steps rather than stating the correct option's content outright,
        which would end the question before the options were read. */}
    {/* MCQ option balance. All three options state what ¬Q IS in one clause,
        so the correct one is not pickable on shape alone by running the
        entire argument at twice the length of the distractors. The chain that
        follows from ¬Q is the ExSteps below, which is where working
        belongs. */}
    {step>=2&&<MCQ dark={dark} correctMsgRef={sharedCorrectRef} wrongMsgRef={sharedWrongRef}
      topic="The job of ¬Q"
      flavour="listen"
      bridge="Nine steps back you assumed something you did not believe for a second, and then spent the whole proof wrecking it. Worth making sure it is clear why that is allowed."
      coachTip="You have just run this exact move over nine steps. The answer is in what happened to the assumption at the end of it, not in any definition."
      q="In a proof by contradiction, what role does the assumption ¬Q play?"
      options={[
        "It is a temporary assumption, kept only until it forces a contradiction.",
        "It is the conclusion of the proof; we show the opposite of Q, then reverse it.",
        "It is an axiom we accept as true to simplify the argument.",
      ]}
      correct={0}
      explanation={<>
        <ExSteps dark={dark} accent={pal.gold} steps={[
          <><strong>¬Q</strong> is assumed temporarily and strategically, never because anyone
            believes it.</>,
          <>It is assumed because it is <strong>productive</strong>. It hands you a concrete object
            to compute with, where the original claim gave you nothing to hold.</>,
          <>When that object forces a contradiction, the assumption is the only thing that can be
            wrong, so <strong>Q</strong> is true.</>,
        ]}/>
        <ExNote dark={dark} accent={pal.gold} label="What ¬Q is not">
          It is not the conclusion and it is not an axiom. It is <strong>discarded</strong> the
          moment it has done its job.
        </ExNote>
      </>}
      takeaway={<>Every assumption in a proof is either something you are given or something you intend to destroy. ¬Q is the second kind, and knowing which kind you are looking at tells you what the proof is trying to do.</>}
      hint="Nobody believes ¬Q, so the question is what it is for. Anything that leads to a contradiction cannot be true, which makes assuming it a way of spending it."
      onAnswer={v=>{if(v){setAns(true);}}}
    />}

    {ans&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(68,51,204,0.1)":"rgba(68,51,204,0.06)",
        border:`1.5px solid ${pal.blue}`,fontFamily:"'Fraunces',serif",
        fontSize:"1.2rem",color:pal.ink,lineHeight:1.72}}>
        Proof by contradiction: assume ¬Q, derive an impossibility (↯), conclude Q. Reach for it
        when the claim says <strong style={{color:pal.pur}}>no such thing exists</strong>, because
        negating it is what puts the object in your hands in the first place.{" "}
        <span style={{fontWeight:700}}>The assumption is never a belief, it is bait.</span>
      </div>
      <Badge dark={dark} label="contradiction · reductio ad absurdum · ¬Q · ↯ · irrational numbers"/>
      <SlideVerdict dark={dark}/>
      <Next dark={dark} onClick={next}/>
    </motion.div>}
  </>
}

// Slide 5: mathematical induction
function PR_S5({next,dark}){
  const tally = useSlideTallies()
  const pal=P(dark)
  // ONE anti-repeat ref pair shared by every answerable thing on this slide,
  // so two questions answered back to back can never land on the identical
  // coach reaction line.
  const sharedCorrectRef=useRef(-1)
  const sharedWrongRef=useRef(-1)
  const[step,setStep]=useState(0)
  const[n,setN]=useState(4)
  const[showMirror,setShowMirror]=useState(false)
  // The second row is gated on a commitment, not on a reveal button: the
  // column total IS the trick this picture exists to show, so it is asked
  // before the row is drawn.
  const[mirrorWrong,setMirrorWrong]=useState(()=>new Set())
  const[dominoDone,setDominoDone]=useState(false)
  const[dominoTried,setDominoTried]=useState(false)
  const[ans,setAns]=useState(null)
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",9000)},[])

  // Triangular-number visualisation: n rows of dots
  function gaussSum(k){return k*(k+1)/2}

  const gaussSteps=[
    {label:"Base case",phase:"Setup",
     prompt:"Check the base case yourself: does the formula hold at n = 1?",
     options:["Yes, left side = 1, right side = 1(1+1)/2 = 1. They match.",
              "No, the two sides give different values at n=1.",
              "The formula only starts making sense at n=2."],
     correct:0,
     text:"n = 1: the left side is just 1. The right side is 1(1+1)/2 = 1. ✓"},
    {label:"Assume (IH)",phase:"Setup",
     prompt:"State the inductive hypothesis precisely: what do you actually get to assume for n = k?",
     options:["The formula holds for every n simultaneously.",
              "1 + 2 + ... + k = k(k+1)/2, for one specific k.",
              "k itself must be even."],
     correct:1,
     text:<>Suppose the formula holds for n = k: <strong>1 + 2 + ... + k = k(k+1)/2.</strong>{" "}
       This is the inductive hypothesis; we do not prove it, we assume it for one specific k.</>},
    {label:"Prove n = k+1",phase:"Argument",
     prompt:"Using the IH, what's the first move to reach the k+1 case?",
     options:["Add the new term (k+1) to both sides of the k-case sum.",
              "Multiply both sides of the IH by (k+1).",
              "Replace k with k+1 everywhere and assume the equation still holds."],
     correct:0,
     text:<>Goal: show that <strong>1 + 2 + ... + k + (k+1) = (k+1)(k+2)/2</strong>.
       <div style={{display:"flex",flexDirection:"column",gap:"0.05rem",marginTop:"0.5rem"}}>
         {[
           {expr:"[1+2+...+k] + (k+1)",note:"split off the new term"},
           {expr:"= k(k+1)/2 + (k+1)",note:"substitute using the inductive hypothesis, the one place IH is used"},
           {expr:"= (k(k+1) + 2(k+1)) / 2",note:"common denominator, so the two pieces combine"},
           {expr:"= (k+1)(k+2) / 2  ✓",note:"factor (k+1) out, exactly the target formula"},
         ].map((s,i)=>(
           <div key={i} style={{padding:"0.28rem 0",borderTop:i>0?`1px dashed ${pal.blue}25`:"none"}}>
             <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.25rem",fontWeight:800,color:pal.ink}}>{s.expr}</div>
             <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",fontStyle:"italic",color:pal.ink2,lineHeight:1.6}}>{s.note}</div>
           </div>
         ))}
       </div></>},
    {label:"Conclude",phase:"Conclusion",
     prompt:"The base case holds, and k true forces k+1 true. What can you now conclude?",
     options:["It holds for all positive integers n, by induction.",
              "It holds only up to whatever n we've explicitly checked.",
              "We would still need to verify several more values to be sure."],
     correct:0,
     // What makes induction startling is that a machine was built and one
     // case was checked, so that is what the closing line says, rather than
     // restating the two parts in the order the definition lists them.
     text:"n = 1 is standing, and the inductive step is a machine that turns any standing case into the next one. Push the 1 into it and it never stops. It holds for every positive integer n, and you verified exactly one of them."},
  ]

  return<>
    <SlideIntro dark={dark} beats={[
      {mood:"idle",eyebrow:"Coach Pi",
       text:"Two small steps, and infinitely many cases go down at once. Still feels illegal."},
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}}>
      <div style={{display:"flex",alignItems:"center",gap:"0.55rem",marginBottom:"0.7rem"}}>
        <div style={{width:"20px",height:"3px",borderRadius:"2px",background:pal.blue,flexShrink:0}}/>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",fontWeight:700,
          color:pal.blue,textTransform:"uppercase",letterSpacing:"0.15em"}}>
          Mathematical induction
        </div>
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.3rem",fontWeight:800,
        color:pal.ink,lineHeight:1.2,letterSpacing:"-0.02em",marginBottom:"1rem"}}>
        Two steps. Infinite conclusions.<br/>
        <span style={{color:pal.blue}}>The domino argument.</span>
      </div>
      {/* Lead line, then the one sentence that connects the picture to the
          mathematics. The two steps themselves are cards below, so they are
          not restated here and the analogy is not told twice. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,
        color:pal.ink,lineHeight:1.5,marginBottom:"0.45rem"}}>
        An infinite row of dominoes falls if you can show two things: the first one falls,
        and any fallen domino knocks over the next.
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.18rem",color:pal.ink2,
        lineHeight:1.7,marginBottom:"1.1rem"}}>
        Mathematical induction is exactly that argument applied to statements about integers:
        two steps, infinitely many cases, one proof.
      </div>
    </motion.div>

    {/* Step 0: the two steps */}
    <div style={{borderRadius:13,overflow:"hidden",marginBottom:"0.6rem",
      border:`2px solid ${pal.blue}${step>=1?"70":"40"}`}}>
      <div style={{padding:"0.75rem 1rem",
        background:dark?"linear-gradient(135deg,#0a0818,#12102a)":"linear-gradient(135deg,#f0eeff,#dcd8ff)",
        borderBottom:`1.5px solid ${pal.blue}28`,
        fontFamily:"'DM Mono',monospace",fontSize:"1rem",fontWeight:700,color:pal.blue}}>
        The two steps of induction
      </div>
      <div style={{padding:"0.9rem 1rem",background:dark?"#0e0c18":"#fafaff",
        display:"flex",flexDirection:"column",gap:"0.5rem"}}>
        <div style={{display:"flex",gap:"0.4rem",flexWrap:"wrap"}}>
          {[
            {n:"Step 1",label:"Base case",col:pal.teal,
             what:"Prove the statement for the smallest n the claim actually covers, which is often n = 1 but not always.",
             domino:"Push the first domino."},
            {n:"Step 2",label:"Inductive step",col:pal.blue,
             what:"Assume the statement is true for some arbitrary n = k. Then prove it is true for n = k+1.",
             domino:"Show each domino knocks over the next."},
          ].map(({n:num,label,col,what,domino})=>(
            <div key={num} style={{flex:1,minWidth:180,borderRadius:11,overflow:"hidden",
              border:`2px solid ${col}45`}}>
              <div style={{padding:"0.55rem 0.9rem",background:dark?`${col}14`:`${col}09`,
                borderBottom:`1px solid ${col}28`}}>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.92rem",
                  fontWeight:800,color:col,marginBottom:"0.15rem"}}>{num}</div>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.35rem",
                  fontWeight:800,color:pal.ink}}>{label}</div>
              </div>
              <div style={{padding:"0.65rem 0.9rem",background:dark?"rgba(0,0,0,0.12)":"#fff",
                display:"flex",flexDirection:"column",gap:"0.3rem"}}>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.18rem",
                  color:pal.ink,lineHeight:1.65}}>{what}</div>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.05rem",fontWeight:700,
                  color:col,fontStyle:"italic"}}>{domino}</div>
              </div>
            </div>
          ))}
        </div>
        {/* One question worth answering plus a pill, rather than three lines
            telling the user which buttons to press: the gates themselves
            pulse until one is touched, so the affordance is on the control
            and not in the sentence. */}
        <div style={{textAlign:"center",marginBottom:"0.1rem"}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,
            color:pal.ink,lineHeight:1.5}}>
            Skip one gate on purpose. How far does the chain get?
          </div>
          <div style={{display:"inline-flex",alignItems:"center",gap:"0.5rem",marginTop:"0.55rem",
            fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:800,
            letterSpacing:"0.08em",textTransform:"uppercase",color:pal.gold,
            background:dark?`${pal.gold}22`:`${pal.gold}12`,border:`1.5px solid ${pal.gold}`,
            borderRadius:20,padding:"0.42rem 1rem"}}>
            <motion.span animate={{scale:[1,1.2,1]}} transition={{duration:1.5,repeat:Infinity,ease:"easeInOut"}}
              style={{display:"inline-block"}}>⚡</motion.span>
            Try to break it
          </div>
        </div>
        <DominoRow dark={dark} pal={pal} onProven={()=>setDominoDone(true)} onInteract={()=>setDominoTried(true)}/>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.18rem",color:pal.ink,lineHeight:1.72,
          padding:"0.7rem 0.9rem",borderRadius:9,
          background:dark?`${pal.gold}0e`:`${pal.gold}08`,borderLeft:`3px solid ${pal.gold}`}}>
          The <strong style={{color:pal.gold}}>inductive hypothesis</strong> (the assumption behind gate two)
          is often what beginners find mysterious. You are not assuming what you want to prove.
          You are assuming it holds for one specific k, and showing this forces it to hold for k+1.
          The base case then starts the cascade.
        </div>

        {/* The criterion, not just the mechanism: the claim is indexed by n,
            and the (n+1) case physically contains the n case, which is what
            makes the hypothesis usable at all. Without it a reader can run an
            induction proof and still not recognise a claim that wants one.
            The second rule taught here is that the base case is wherever the
            claim starts, not "usually n = 1": the practice bank asks which
            value to verify for a claim stated for n ≥ 5, and this is where
            the two steps are being defined. */}
        <div style={{borderRadius:14,overflow:"hidden",marginTop:"0.1rem",
          border:`2px solid ${pal.pur}50`}}>
          <div style={{padding:"0.7rem 1rem",background:dark?`${pal.pur}14`:`${pal.pur}09`,
            borderBottom:`1.5px solid ${pal.pur}30`,fontFamily:"'DM Mono',monospace",
            fontSize:"1rem",fontWeight:800,letterSpacing:"0.06em",color:pal.pur}}>
            When induction is the natural move
          </div>
          <div style={{padding:"1rem",background:dark?"rgba(0,0,0,0.15)":"#fff"}}>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:700,
              color:pal.ink,lineHeight:1.45,marginBottom:"0.7rem"}}>
              Reach for it when the case <span style={{color:pal.pur}}>n + 1</span>{" "}
              literally contains the case <span style={{color:pal.pur}}>n</span>.
            </div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
              lineHeight:1.75,marginBottom:"0.8rem"}}>
              That is the real test, and it is stronger than "the claim mentions n". The sum
              1+2+…+(k+1) is the sum 1+2+…+k with one term stuck on the end, so the
              hypothesis is <b style={{color:pal.pur}}>already sitting inside</b> what you are
              trying to prove, waiting to be substituted. No nesting, nothing to substitute,
              no induction.
            </div>
            <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(215px,1fr))",gap:"0.5rem"}}>
              {[
                {ok:true,col:pal.teal,head:"Nests, so induction fits",
                 items:["sums and products up to n","anything defined by a recurrence","claims about n objects built from n−1"]},
                {ok:false,col:pal.red,head:"Does not nest, look elsewhere",
                 items:["√2 is irrational: there is no n","no largest prime: nothing to grow","|n| ≥ 0: one argument per sign, not per step"]},
              ].map(({ok,col,head,items})=>(
                <div key={head} style={{borderRadius:12,overflow:"hidden",
                  border:`2px solid ${col}45`}}>
                  <div style={{padding:"0.5rem 0.85rem",background:dark?`${col}16`:`${col}0a`,
                    borderBottom:`1px solid ${col}28`,fontFamily:"'DM Mono',monospace",
                    fontSize:"0.98rem",fontWeight:800,letterSpacing:"0.04em",color:col}}>
                    {ok?"✓ ":"✗ "}{head}
                  </div>
                  <div style={{padding:"0.6rem 0.85rem",background:dark?"rgba(0,0,0,0.12)":"#fff",
                    display:"flex",flexDirection:"column",gap:"0.3rem"}}>
                    {items.map((t,i)=>(
                      <div key={i} style={{fontFamily:"'Fraunces',serif",fontSize:"1.14rem",
                        color:pal.ink,lineHeight:1.55}}>{t}</div>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            <div style={{marginTop:"0.85rem",padding:"0.8rem 1rem",borderRadius:11,
              background:dark?`${pal.teal}10`:`${pal.teal}08`,borderLeft:`4px solid ${pal.teal}`}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.86rem",fontWeight:800,
                letterSpacing:"0.1em",textTransform:"uppercase",color:pal.teal,marginBottom:"0.35rem"}}>
                And the base case is not always 1
              </div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.72}}>
                The base case is wherever the claim <b style={{color:pal.teal}}>starts</b>. For a
                claim stated "for all n ≥ 5", the first domino is n = 5, and checking n = 1 proves
                nothing, because the claim never said anything about n = 1 in the first place.
              </div>
              <div style={{display:"flex",gap:"0.45rem",flexWrap:"wrap",marginTop:"0.6rem"}}>
                {[
                  {claim:"for all n ≥ 1",base:"check n = 1"},
                  {claim:"for all n ≥ 5",base:"check n = 5"},
                  {claim:"for all n ≥ 0",base:"check n = 0"},
                ].map(({claim,base},i)=>(
                  <span key={i} style={{fontFamily:"'DM Mono',monospace",fontSize:"1.02rem",
                    fontWeight:700,color:pal.ink,padding:"0.4rem 0.8rem",borderRadius:999,
                    border:`1.5px solid ${pal.teal}55`,background:dark?"#0e0c18":"#fff"}}>
                    {claim} <span style={{color:pal.teal}}>→ {base}</span>
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
        {step===0&&(dominoTried
          ?<motion.button initial={{opacity:0}} animate={{opacity:1}}
            whileHover={{scale:1.02,y:-1}} whileTap={{scale:0.97}}
            onClick={()=>setStep(1)}
            style={{width:"100%",padding:"0.75rem",borderRadius:10,border:"none",cursor:"pointer",
              background:pal.blue,color:"#fff",fontFamily:"'Fraunces',serif",
              fontSize:"1rem",fontWeight:700,boxShadow:`0 4px 14px ${pal.blue}44`}}>
            {dominoDone?"Prove the Gauss formula together →":"Continue anyway →"}
          </motion.button>
          :<div style={{textAlign:"center",fontFamily:"'DM Mono',monospace",fontSize:"1rem",
            color:pal.ink2,padding:"0.4rem"}}>
            Push the chain with any combination of gates, whenever you're ready.
          </div>)}
      </div>
    </div>

    {/* Step 1: the visualisation, then the proof */}
    {step>=1&&<motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}>
    <div style={{borderRadius:13,overflow:"hidden",marginBottom:"0.6rem",
      border:`2px solid ${pal.teal}${step>=2?"70":"40"}`}}>
      <div style={{padding:"0.75rem 1rem",
        background:dark?`${pal.teal}10`:`${pal.teal}07`,
        borderBottom:`1.5px solid ${pal.teal}28`,
        fontFamily:"'DM Mono',monospace",fontSize:"1rem",fontWeight:700,color:pal.teal}}>
        The Gauss sum
      </div>
      <div style={{padding:"0.9rem 1rem",background:dark?"rgba(0,0,0,0.12)":"#fff",
        display:"flex",flexDirection:"column",gap:"0.55rem"}}>
        {/* The claim is the hero, with the live n inside it and a spring pop
            on every change, and the instruction is two words on a pill above
            the selector, so the claim is not a small line in a card header
            while the stage direction sits at body size below it. */}
        <div style={{textAlign:"center",marginBottom:"0.15rem"}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",fontWeight:800,
            letterSpacing:"0.12em",textTransform:"uppercase",color:pal.teal,marginBottom:"0.4rem"}}>
            Claim
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.2rem",fontWeight:700,
            color:pal.ink,lineHeight:1.3,letterSpacing:"-0.015em"}}>
            1 + 2 + … + <motion.span key={n} initial={{scale:1.3}} animate={{scale:1}}
              transition={{type:"spring",stiffness:420,damping:17}}
              style={{display:"inline-block",color:pal.teal,fontWeight:800}}>{n}</motion.span>
            {" = "}
            <motion.span key={`s${n}`} initial={{scale:1.3}} animate={{scale:1}}
              transition={{type:"spring",stiffness:420,damping:17}}
              style={{display:"inline-block",color:pal.teal,fontWeight:800}}>{gaussSum(n)}</motion.span>
          </div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.15rem",fontWeight:700,
            color:pal.ink2,marginTop:"0.3rem"}}>
            n(n+1)/2
          </div>
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.18rem",color:pal.ink,lineHeight:1.7}}>
          Gauss allegedly did this in seconds as a schoolboy, not by adding, but by noticing
          a shortcut.
        </div>

        {/* n selector */}
        <div style={{display:"flex",gap:"0.5rem",flexWrap:"wrap",alignItems:"center",marginBottom:"0.2rem"}}>
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.92rem",fontWeight:800,
            letterSpacing:"0.08em",textTransform:"uppercase",color:pal.teal,
            background:dark?`${pal.teal}22`:`${pal.teal}12`,border:`1.5px solid ${pal.teal}`,
            borderRadius:20,padding:"0.35rem 0.85rem"}}>
            Pick an n
          </span>
          {[3,4,5,6,7].map(k=>(
            <motion.button key={k} whileHover={{scale:1.06,y:-1}} whileTap={{scale:0.93}}
              onClick={()=>{setN(k);setShowMirror(false);setMirrorWrong(new Set())}}
              style={{padding:"0.45rem 0.8rem",borderRadius:8,cursor:"pointer",
                fontFamily:"'DM Mono',monospace",fontSize:"1.05rem",fontWeight:n===k?800:500,
                background:n===k?pal.teal:(dark?"rgba(255,255,255,0.07)":"rgba(0,0,0,0.05)"),
                color:n===k?"#fff":pal.ink,border:`1.5px solid ${n===k?pal.teal:pal.bdr}`}}>
              {k}
            </motion.button>
          ))}
        </div>

        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink2,lineHeight:1.65}}>
          Here is the sequence 1 to {n}, one number per column:
        </div>

        {/* Column pairing: write the same numbers backwards directly
            underneath. Every column then adds to the same total, n+1. */}
        <div style={{padding:"1rem",borderRadius:10,
          background:dark?"rgba(0,0,0,0.2)":"rgba(0,0,0,0.03)",
          border:`1px solid ${pal.bdr}`,overflowX:"auto"}}>
          <div style={{display:"flex",gap:"9px",justifyContent:"center"}}>
            {Array.from({length:n},(_,i)=>(
              <div key={i} style={{display:"flex",flexDirection:"column",
                alignItems:"center",gap:"5px"}}>
                <div style={{width:40,height:40,borderRadius:8,display:"flex",
                  alignItems:"center",justifyContent:"center",background:pal.teal,
                  color:"#fff",fontFamily:"'DM Mono',monospace",fontWeight:800,
                  fontSize:"1.2rem"}}>{i+1}</div>
                {showMirror&&<motion.div initial={{opacity:0,y:-8}} animate={{opacity:1,y:0}}
                  transition={{delay:i*0.06}}
                  style={{width:40,height:40,borderRadius:8,display:"flex",
                    alignItems:"center",justifyContent:"center",background:pal.blue,
                    color:"#fff",fontFamily:"'DM Mono',monospace",fontWeight:800,
                    fontSize:"1.2rem"}}>{n-i}</motion.div>}
                {/* The column total is the invariant the reader was just
                    asked to predict and the one live value in the picture, so
                    it is not set smaller than the digits it totals. */}
                {showMirror&&<motion.div initial={{opacity:0}} animate={{opacity:1}}
                  transition={{delay:i*0.06+0.3}}
                  style={{fontFamily:"'DM Mono',monospace",fontSize:"1.15rem",fontWeight:800,
                    color:pal.gold,borderTop:`1.5px dashed ${pal.gold}70`,paddingTop:"4px",
                    width:40,textAlign:"center"}}>
                  = {n+1}
                </motion.div>}
              </div>
            ))}
          </div>
        </div>

        {!showMirror
          ?<div style={{borderRadius:12,padding:"0.85rem 1rem",
            border:`2px solid ${pal.blue}50`,background:dark?`${pal.blue}0e`:`${pal.blue}07`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.86rem",fontWeight:800,
              letterSpacing:"0.12em",textTransform:"uppercase",color:pal.blue,marginBottom:"0.35rem"}}>
              Before you look
            </div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.25rem",fontWeight:700,
              color:pal.ink,lineHeight:1.6,marginBottom:"0.65rem"}}>
              Write the same row backwards underneath, so 1 lands under {n} and {n} lands under 1.
              What happens to the <span style={{color:pal.blue}}>column totals</span>?
            </div>
            <div style={{display:"flex",flexDirection:"column",gap:"0.4rem"}}>
              {["They are all different: the columns have nothing in common.",
                "Every column gives the same total, n + 1.",
                "They climb by one as you move right, just as the top row does."].map((opt,oi)=>{
                const bad=mirrorWrong.has(oi)
                return(
                  <motion.button key={oi} disabled={bad}
                    whileHover={bad?{}:{x:4,borderColor:pal.blue,boxShadow:`0 3px 12px ${pal.blue}22`}}
                    whileTap={bad?{}:{scale:0.98}}
                    onClick={()=>{
                      tally.mark("mirror", oi===1)
                      if(oi===1){playSound("correct");setShowMirror(true)}
                      else{playSound("wrong");setMirrorWrong(w=>new Set([...w,oi]))}
                    }}
                    style={{textAlign:"left",padding:"0.65rem 0.9rem",borderRadius:9,
                      border:`1.5px solid ${bad?"#c8382060":`${pal.blue}45`}`,
                      background:bad
                        ?(dark?"rgba(200,56,32,0.1)":"rgba(200,56,32,0.06)")
                        :(dark?"rgba(0,0,0,0.22)":"#fff"),
                      color:bad?pal.ink2:pal.ink,fontFamily:"'Fraunces',serif",
                      fontSize:"1.15rem",lineHeight:1.55,
                      cursor:bad?"default":"pointer",opacity:bad?0.65:1}}>
                    {bad&&<span style={{color:"#c83820",fontWeight:700}}>✗ </span>}
                    {opt}
                  </motion.button>
                )
              })}
            </div>
            {mirrorWrong.size>0&&<motion.div initial={{opacity:0,y:4}} animate={{opacity:1,y:0}}
              style={{marginTop:"0.55rem",fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
                color:pal.ink2,lineHeight:1.65}}>
              Do two of them by hand first: the leftmost column is 1 and {n}, the rightmost is {n} and 1.
            </motion.div>}
          </div>
          :<motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
            transition={{delay:n*0.06+0.45}}
            style={{fontFamily:"'Fraunces',serif",fontSize:"1.18rem",color:pal.ink,lineHeight:1.75,
              padding:"0.8rem 0.95rem",borderRadius:9,
              background:dark?`${pal.gold}0e`:`${pal.gold}08`,borderLeft:`3px solid ${pal.gold}`}}>
            Exactly: every column adds to <strong style={{color:pal.gold}}>n + 1 = {n+1}</strong>,
            and it has to, because moving one column right adds 1 to the top row and takes 1
            off the bottom row. There are <strong>{n}</strong> columns, so the two rows
            together add up to <strong style={{color:pal.blue}}>{n} × {n+1} = {n*(n+1)}</strong>.{" "}
            But you wrote the same list <em>twice</em> (once forward, once backward), so that
            total is exactly double the sum you actually want. Divide by 2:{" "}
            <strong style={{color:pal.teal}}>{n}×{n+1}/2 = {gaussSum(n)}</strong>.{" "}
            Try a different n above: the same shortcut always works.
          </motion.div>}

        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:600,color:pal.ink,lineHeight:1.65}}>
          It works for every n you try. Now prove it for ALL n, not just the ones we check:
        </div>

        {/* The proof: the reader makes every move */}
        {/* The hand-over goes from the fold-it-in-half picture above to the
            thing that picture cannot do on its own. */}
        <DecisionProof dark={dark} pal={pal} steps={gaussSteps} accent={pal.teal}
          flavour="work" topic="Gauss by induction"
          bridge="Folding the row back on itself works for whichever n you dial in up there, which still leaves you with the ones you tried. Anchor it once and let the chain carry it to the rest."
          correctMsgRef={sharedCorrectRef} wrongMsgRef={sharedWrongRef}
          onAllDone={step===1&&<motion.button whileHover={{scale:1.02,y:-1}} whileTap={{scale:0.97}}
            onClick={()=>setStep(2)}
            style={{width:"100%",padding:"0.75rem",borderRadius:10,border:"none",cursor:"pointer",
              background:pal.teal,color:"#fff",fontFamily:"'Fraunces',serif",
              fontSize:"1rem",fontWeight:700,marginTop:"0.3rem"}}>
            {/* Names the act, not the topic behind it. */}
            Show why the step carries it all →
          </motion.button>}/>
      </div>
    </div>
    </motion.div>}

    {/* Step 2: the insight */}
    {step>=2&&<motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}>
    <div style={{borderRadius:13,overflow:"hidden",marginBottom:"0.85rem",
      border:`2px solid ${pal.blue}45`}}>
      <div style={{padding:"0.75rem 1rem",
        background:dark?"linear-gradient(135deg,#0a0818,#12102a)":"linear-gradient(135deg,#f0eeff,#dcd8ff)",
        borderBottom:`1.5px solid ${pal.blue}28`,
        fontFamily:"'DM Mono',monospace",fontSize:"1rem",fontWeight:700,color:pal.blue}}>
        The moment of insight, what the inductive step really does
      </div>
      <div style={{padding:"0.9rem 1rem",background:dark?"#0e0c18":"#fafaff",
        display:"flex",flexDirection:"column",gap:"0.55rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.72}}>
          {/* This names the second of the two steps of induction. It must
              not say "step 2": the four-step wizard directly above has its
              own step 2, the hypothesis, and step 3, the substitution. */}
          Notice what happened when you proved the k+1 case. You <em>used</em> the inductive
          hypothesis inside the inductive step: you substituted k(k+1)/2 for the sum.
          This is not circular reasoning. It is more like a chain:
        </div>
        <div style={{padding:"0.75rem 0.9rem",borderRadius:9,
          background:dark?`${pal.teal}0e`:`${pal.teal}08`,borderLeft:`3px solid ${pal.teal}`,
          fontFamily:"'DM Mono',monospace",fontSize:"1.15rem",fontWeight:700,
          color:pal.ink,lineHeight:1.7}}>
          {"Base case → k=1 is true"}
          {"  ⟹ k=2 is true  ⟹ k=3 is true  ⟹  ... ⟹  all k are true"}
        </div>
        {/* The block ends on the chain strip, which is the one thing it adds.
            The hero, the two step cards and the widget above all state the
            domino analogy already, and "One proof. Infinitely many
            conclusions." is the slide title and the recap line too. */}
      </div>
    </div>
    </motion.div>}

    {/* `listen`: the line points at the single line of the proof where the
        hypothesis was actually spent. The tip names the axis the three
        options differ on without settling it, since ending on "what it buys
        is a substitution" would be the correct option word for word. */}
    {step>=2&&<MCQ dark={dark} correctMsgRef={sharedCorrectRef} wrongMsgRef={sharedWrongRef}
      topic="Using the hypothesis"
      flavour="listen"
      bridge="The hypothesis got spent in exactly one place back there, where k(k+1)/2 went in for the sum. One question on what that assumption was actually buying you."
      coachTip="These three differ only in how far they let one assumption about a single k reach. Settle that for yourself before you read them."
      q="In an induction proof, the inductive hypothesis assumes the statement holds for n = k. What does this assumption allow you to do?"
      options={[
        "Use it as a known fact inside the proof for n = k+1, substituting the formula for the sum up to k, then building the k+1 case on top.",
        "Skip checking n = 1, since if k implies k+1, the statement must start somewhere.",
        "Conclude immediately that the statement holds for all n, the inductive step alone is sufficient.",
      ]}
      correct={0}
      explanation={<>
        <ExFacts dark={dark} accent={pal.gold} items={[
          { term:"One k", does:"Not all of them", note:"the hypothesis is assumed for a single k, never for every k at once" },
          { term:"k(k+1)/2", does:"Where it gets spent", note:"treated as a given fact and substituted for the sum" },
          { term:"k ⟹ k+1", does:"Derived, not assumed", note:"so the argument is not circular" },
        ]}/>
        <ExNote dark={dark} accent={pal.gold} label="Why the base case is not optional">
          The inductive step alone would be equally happy proving something <strong>false</strong>
          forever. The base case is what stops the chain from being a loop with no beginning.
        </ExNote>
      </>}
      takeaway={<>The hypothesis is used at exactly one point in an induction proof, the substitution. If you write out an inductive step and never actually use it, the step is not an induction and something has gone wrong.</>}
      hint="The hypothesis is scaffolding, not a finished claim. Find the option that says where in the k+1 argument it gets spent."
      onAnswer={v=>{if(v){setAns(true);}}}
    />}

    {ans&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(68,51,204,0.1)":"rgba(68,51,204,0.06)",
        border:`1.5px solid ${pal.blue}`,fontFamily:"'Fraunces',serif",
        fontSize:"1.2rem",color:pal.ink,lineHeight:1.72}}>
        Mathematical induction: <strong style={{color:pal.teal}}>base case</strong> (the claim at
        wherever it starts) plus <strong style={{color:pal.blue}}>inductive step</strong> (k true
        ⟹ k+1 true) gives the claim for every n. Reach for it when the k+1 case{" "}
        <strong style={{color:pal.teal}}>contains</strong> the k case.{" "}
        <span style={{fontWeight:700}}>Two finite steps, infinitely many conclusions.</span>
      </div>
      <Badge dark={dark} label="induction · base case · inductive hypothesis · domino argument · ∀n"/>
      <SlideVerdict dark={dark}/>
      <Next dark={dark} onClick={next}/>
    </motion.div>}
  </>
}
// Slide 6: proof by cases
function PR_S6({next,dark}){
  const tally = useSlideTallies()
  const pal=P(dark)
  // ONE anti-repeat ref pair shared by every answerable thing on this slide,
  // so two questions answered back to back can never land on the identical
  // coach reaction line.
  const sharedCorrectRef=useRef(-1)
  const sharedWrongRef=useRef(-1)
  const[step,setStep]=useState(0)
  const[ans,setAns]=useState(null)
  const[pickedN,setPickedN]=useState(null)
  // Picking a value asks which branch of the definition it goes down before
  // anything is printed. Printing the answer straight away only redraws what
  // the two case cards above have just stated; routing is the skill this
  // widget can actually test, and the worked line arrives as the verdict.
  const[routed,setRouted]=useState(false)
  const[routeMiss,setRouteMiss]=useState(null)
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",9000)},[])

  const absValSteps=[
    {label:"Case 1: n ≥ 0",phase:"Argument",
     prompt:"Case 1 is n ≥ 0. By the definition of absolute value, |n| = n here. What does that immediately tell you about |n|?",
     options:["|n| = n ≥ 0, by definition and by the case assumption itself.",
              "|n| could still be negative, the definition doesn't settle it.",
              "|n| = −n in this case, same as the other one."],
     correct:0,
     text:"Case 1: n ≥ 0. Then |n| = n ≥ 0 by definition and assumption."},
    {label:"Case 2: n < 0",phase:"Argument",
     prompt:"Case 2 is n < 0, so |n| = −n by definition. If n is negative, what sign does −n have?",
     options:["−n is positive, multiplying a negative number by −1 flips its sign.",
              "−n is still negative, since it's just n with a minus sign in front.",
              "−n's sign can't be determined without a specific value of n."],
     correct:0,
     text:"Case 2: n < 0. Then |n| = −n. Since n < 0, multiplying by −1 gives −n > 0. So |n| > 0 ≥ 0."},
    {label:"Conclude",phase:"Conclusion",
     prompt:"Every real number is either n ≥ 0 or n < 0, no third option. Both cases just gave |n| ≥ 0. What can you conclude?",
     options:["|n| ≥ 0 for all real n, the cases are exhaustive, so there's nowhere left to hide.",
              "|n| ≥ 0 only for the case n ≥ 0, the other case needs separate handling later.",
              "Nothing yet, a few more specific values should be checked first."],
     correct:0,
     text:"Every real number is either Case 1 or Case 2, and there is no third place to stand. Both gave |n| ≥ 0, so |n| ≥ 0 for all real n. ∎ That is the whole reason an absolute value can never come out negative."},
  ]

  return<>
    <SlideIntro dark={dark} beats={[
      {mood:"idle",eyebrow:"Coach Pi",
       text:"No single argument covers n≥0 and n<0 at once. So stop trying and split them."},
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}}>
      <div style={{display:"flex",alignItems:"center",gap:"0.55rem",marginBottom:"0.7rem"}}>
        <div style={{width:"20px",height:"3px",borderRadius:"2px",background:pal.blue,flexShrink:0}}/>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",fontWeight:700,
          color:pal.blue,textTransform:"uppercase",letterSpacing:"0.15em"}}>
          Proof by cases
        </div>
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.3rem",fontWeight:800,
        color:pal.ink,lineHeight:1.2,letterSpacing:"-0.02em",marginBottom:"1rem"}}>
        When one argument will not fit all situations,<br/>
        <span style={{color:pal.blue}}>split reality into cases and conquer each.</span>
      </div>
      {/* The two conditions the rest of the slide tests get a card each, so
          "exhaustive" and "mutually exclusive" arrive as two things to check
          rather than bold words inside one sentence to parse. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,
        color:pal.ink,lineHeight:1.5,marginBottom:"0.45rem"}}>
        Some claims are true for different reasons depending on the situation.
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.18rem",color:pal.ink2,
        lineHeight:1.7,marginBottom:"0.9rem"}}>
        A number is even or odd. A value is positive, negative or zero. When the argument
        itself changes with the case, you prove each case separately, and together they
        cover everything.
      </div>
      <div style={{display:"flex",gap:"0.5rem",flexWrap:"wrap",marginBottom:"0.6rem"}}>
        {[
          {word:"Exhaustive",col:pal.blue,t:"The cases cover every possibility. Nothing falls outside them."},
          {word:"Mutually exclusive",col:pal.pur,t:"The cases do not overlap. Nothing is counted in two of them."},
        ].map(({word,col,t})=>(
          <div key={word} style={{flex:1,minWidth:210,borderRadius:12,padding:"0.75rem 0.95rem",
            border:`2px solid ${col}45`,background:dark?`${col}10`:`${col}07`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.15rem",fontWeight:800,
              color:col,marginBottom:"0.3rem"}}>{word}</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,
              lineHeight:1.6}}>{t}</div>
          </div>
        ))}
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.18rem",color:pal.ink,
        lineHeight:1.7,marginBottom:"0.9rem"}}>
        Miss either requirement and the proof has a gap.
      </div>

      {/* The concrete trigger, not the symptom: a case split in a DEFINITION
          forces a case split in every proof that uses it, and the absolute
          value block later on this slide is an instance of it. Saying cases
          are used when the argument changes with the situation is true and
          circular, and it describes nothing a reader can look for on a claim
          they have not seen. */}
      <div style={{borderRadius:14,overflow:"hidden",marginBottom:"1.1rem",
        border:`2px solid ${pal.gold}50`}}>
        <div style={{padding:"0.7rem 1rem",background:dark?`${pal.gold}14`:`${pal.gold}09`,
          borderBottom:`1.5px solid ${pal.gold}30`,fontFamily:"'DM Mono',monospace",
          fontSize:"1rem",fontWeight:800,letterSpacing:"0.06em",color:pal.gold}}>
          When cases are the natural move
        </div>
        <div style={{padding:"1rem",background:dark?"rgba(0,0,0,0.15)":"#fff"}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:700,
            color:pal.ink,lineHeight:1.45,marginBottom:"0.7rem"}}>
            Reach for them when a <span style={{color:pal.gold}}>definition</span> in the claim
            already forks.
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
            lineHeight:1.75,marginBottom:"0.75rem"}}>
            A fork in a definition propagates into every proof that touches it, because there
            is no single algebraic expression that covers both branches. Look at the definition
            before you look for a clever argument: if it was written with the word{" "}
            <b style={{color:pal.gold}}>if</b> in it, your proof will need cases too.
          </div>
          <div style={{display:"flex",flexDirection:"column",gap:"0.4rem"}}>
            {[
              {def:"|n|",fork:"n if n ≥ 0, else −n"},
              {def:"an integer's parity",fork:"2k if even, 2k+1 if odd"},
              {def:"a piecewise function",fork:"one formula per interval"},
            ].map(({def,fork},i)=>(
              <motion.div key={i} initial={{opacity:0,x:-8}} animate={{opacity:1,x:0}}
                transition={{delay:0.1+i*0.08,type:"spring",stiffness:260}}
                style={{display:"flex",gap:"0.7rem",alignItems:"center",flexWrap:"wrap",
                  padding:"0.55rem 0.9rem",borderRadius:10,
                  border:`1.5px solid ${pal.pur}40`,background:dark?`${pal.pur}0c`:`${pal.pur}06`}}>
                <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",fontWeight:800,
                  color:pal.pur,minWidth:150}}>{def}</span>
                <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,
                  lineHeight:1.55}}>{fork}</span>
              </motion.div>
            ))}
          </div>
          <div style={{marginTop:"0.8rem",fontFamily:"'Fraunces',serif",fontSize:"1.16rem",
            color:pal.ink2,lineHeight:1.7}}>
            The flip side is worth knowing too: cases always work and are never elegant. If you
            find yourself writing a fourth one, that is usually a sign a single argument exists
            and you have not found it yet.
          </div>
        </div>
      </div>
    </motion.div>

    {/* Step 0: the recipe */}
    <div style={{borderRadius:13,overflow:"hidden",marginBottom:"0.6rem",
      border:`2px solid ${pal.blue}${step>=1?"70":"40"}`}}>
      <div style={{padding:"0.75rem 1rem",
        background:dark?"linear-gradient(135deg,#0a0818,#12102a)":"linear-gradient(135deg,#f0eeff,#dcd8ff)",
        borderBottom:`1.5px solid ${pal.blue}28`,
        fontFamily:"'DM Mono',monospace",fontSize:"1rem",fontWeight:700,color:pal.blue}}>
        Proof by cases, the structure
      </div>
      <div style={{padding:"0.9rem 1rem",background:dark?"#0e0c18":"#fafaff",
        display:"flex",flexDirection:"column",gap:"0.4rem"}}>
        {[
          {label:"Identify the cases",col:pal.gold,
           desc:"What are the possibilities that cover everything and overlap nowhere? Even or odd, positive or zero or negative, rational or irrational."},
          {label:"State them",col:pal.gold,
           desc:"Write 'Case 1: ..., Case 2: ...' and make it obvious the cases leave nothing out and nothing counted twice."},
          {label:"Prove each case",col:pal.blue,
           desc:"Inside a case, use whatever technique fits: direct, contradiction, induction. The cases do not have to agree on method."},
          {label:"Conclude",col:pal.teal,
           desc:"Every situation is one of the cases, and every case lands on the conclusion, so the claim holds everywhere."},
        ].map(({label,col,desc})=>(
          <div key={label} style={{display:"flex",gap:"0.85rem",alignItems:"flex-start",
            padding:"0.55rem 0.85rem",borderRadius:9,
            background:dark?`${col}0c`:`${col}07`,border:`1px solid ${col}28`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.02rem",
              fontWeight:800,color:col,flexShrink:0,width:136}}>{label}</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
              color:pal.ink,lineHeight:1.65}}>{desc}</div>
          </div>
        ))}
        {step===0&&<motion.button whileHover={{scale:1.02,y:-1}} whileTap={{scale:0.97}}
          onClick={()=>setStep(1)}
          style={{width:"100%",padding:"0.75rem",borderRadius:10,border:"none",cursor:"pointer",
            background:pal.blue,color:"#fff",fontFamily:"'Fraunces',serif",
            fontSize:"1rem",fontWeight:700,boxShadow:`0 4px 14px ${pal.blue}44`,marginTop:"0.2rem"}}>
          See a complete proof by cases →
        </motion.button>}
      </div>
    </div>

    {/* Step 1: full example */}
    {step>=1&&<motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}>
    <div style={{borderRadius:13,overflow:"hidden",marginBottom:"0.6rem",
      border:`2px solid ${pal.teal}${step>=2?"70":"40"}`}}>
      <div style={{padding:"0.75rem 1rem",
        background:dark?`${pal.teal}10`:`${pal.teal}07`,
        borderBottom:`1.5px solid ${pal.teal}28`,
        fontFamily:"'DM Mono',monospace",fontSize:"1rem",fontWeight:700,color:pal.teal}}>
        A complete proof by cases
      </div>
      <div style={{padding:"0.9rem 1rem",background:dark?"rgba(0,0,0,0.12)":"#fff",
        display:"flex",flexDirection:"column",gap:"0.45rem"}}>
        {/* The claim is the hero, the split is named in four words, the stage
            direction is a pill. */}
        <div style={{textAlign:"center",marginBottom:"0.3rem"}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",fontWeight:800,
            letterSpacing:"0.12em",textTransform:"uppercase",color:pal.teal,marginBottom:"0.4rem"}}>
            Claim
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.2rem",fontWeight:700,
            color:pal.ink,lineHeight:1.25,letterSpacing:"-0.015em"}}>
            n² + n is <span style={{color:pal.teal,fontWeight:800}}>even</span>, for every integer n
          </div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.1rem",fontWeight:700,
            color:pal.ink2,marginTop:"0.35rem"}}>
            split: n even | n odd
          </div>
          <div style={{display:"inline-flex",alignItems:"center",gap:"0.5rem",marginTop:"0.6rem",
            fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:800,
            letterSpacing:"0.08em",textTransform:"uppercase",color:pal.teal,
            background:dark?`${pal.teal}22`:`${pal.teal}12`,border:`1.5px solid ${pal.teal}`,
            borderRadius:20,padding:"0.42rem 1rem"}}>
            <motion.span animate={{x:[0,4,0]}} transition={{duration:1.5,repeat:Infinity,ease:"easeInOut"}}
              style={{display:"inline-block"}}>▸</motion.span>
            Pick each move
          </div>
        </div>
        {/* Every integer is even or odd and there is no third option: that is
            the licence for splitting a proof, and the hand-over says so
            before the first decision. */}
        <DecisionProof dark={dark} pal={pal} accent={pal.teal}
          flavour="work" topic="Split and cover"
          bridge="An integer is even or it is odd and there is no third thing it can be, which is the entire licence for cutting a proof in two. Take n² + n through both halves and see that nothing escapes."
          correctMsgRef={sharedCorrectRef} wrongMsgRef={sharedWrongRef} steps={[
          {label:"Claim",phase:"Setup",
           prompt:"n is either even or odd, those are the only two possibilities. What does that suggest as a strategy?",
           options:["Prove the even case and the odd case separately, together they cover every n.",
                    "Use induction on n.",
                    "Assume n²+n is odd and search for a contradiction."],
           correct:0,text:"For all integers n: n² + n is even."},
          {label:"Case 1: n even",phase:"Argument",
           prompt:"Write n = 2k. Compute n² + n and check its form:",
           options:["4k² + 2k = 2(2k² + k): even.","4k² + 2k = 2k² + k: odd.","This case can't be simplified further."],
           correct:0,text:"n = 2k. Then n² + n = (2k)² + 2k = 4k² + 2k = 2(2k² + k). This is 2 times an integer, so n² + n is even. ✓"},
          {label:"Case 2: n odd",phase:"Argument",
           prompt:"Write n = 2k + 1. Compute n² + n:",
           options:["4k²+6k+2 = 2(2k²+3k+1): even.","4k²+6k+1: odd.","The odd case always fails."],
           correct:0,text:"n = 2k+1. Then n²+n = (2k+1)²+(2k+1) = 4k²+4k+1+2k+1 = 4k²+6k+2 = 2(2k²+3k+1). Even. ✓"},
          {label:"Conclude",phase:"Conclusion",
           prompt:"Every integer is even or odd, no third option. What does covering both cases prove?",
           options:["n²+n is even for every integer n.","n²+n is even only for even n.","We'd still need a case for negative n."],
           correct:0,text:"Every integer is either even or odd; we have covered all cases. In both, n²+n is even. Therefore n²+n is even for all integers n."},
        ]} onAllDone={<>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.18rem",color:pal.ink,
            lineHeight:1.72,padding:"0.75rem 0.9rem",borderRadius:9,marginTop:"0.2rem",
            background:dark?`${pal.blue}0e`:`${pal.blue}07`,borderLeft:`3px solid ${pal.blue}`}}>
            There is also a cleaner proof: n² + n = n(n+1), and consecutive integers always
            include one even number, so their product is always even. That is a direct
            proof which avoids cases entirely. Finding the elegant single-line argument is
            often the art of mathematics; cases are the reliable fallback when elegance is elusive.
          </div>
          {step===1&&<motion.button whileHover={{scale:1.02,y:-1}} whileTap={{scale:0.97}}
            onClick={()=>setStep(2)}
            style={{width:"100%",padding:"0.75rem",borderRadius:10,border:"none",cursor:"pointer",
              background:pal.teal,color:"#fff",fontFamily:"'Fraunces',serif",
              fontSize:"1rem",fontWeight:700,marginTop:"0.3rem"}}>
            {/* Names the act, not the topic behind it. */}
            See when cases are the only way →
          </motion.button>}
        </>}/>
      </div>
    </div>
    </motion.div>}

    {/* Step 2: absolute value example */}
    {step>=2&&<motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}>
    <div style={{borderRadius:13,overflow:"hidden",marginBottom:"0.85rem",
      border:`2px solid ${pal.gold}50`}}>
      <div style={{padding:"0.75rem 1rem",
        background:dark?`${pal.gold}12`:`${pal.gold}08`,
        borderBottom:`1.5px solid ${pal.gold}30`,
        fontFamily:"'DM Mono',monospace",fontSize:"1rem",fontWeight:700,color:pal.gold}}>
        The unavoidable case split
      </div>
      <div style={{padding:"0.9rem 1rem",background:dark?"rgba(0,0,0,0.12)":"#fff",
        display:"flex",flexDirection:"column",gap:"0.5rem"}}>
        {/* The definition that FORCES the split is drawn, one branch per
            case, each in the colour that case keeps for the rest of the
            block, with the claim as the hero above them, so the reader does
            not have to reconstruct the fork from inside a sentence. */}
        <div style={{textAlign:"center",marginBottom:"0.15rem"}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",fontWeight:800,
            letterSpacing:"0.12em",textTransform:"uppercase",color:pal.gold,marginBottom:"0.4rem"}}>
            Claim
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.3rem",fontWeight:700,
            color:pal.ink,lineHeight:1.25,letterSpacing:"-0.015em"}}>
            |n| <span style={{color:pal.gold,fontWeight:800}}>≥ 0</span> for all real n
          </div>
        </div>
        <div style={{display:"flex",gap:"0.5rem",flexWrap:"wrap"}}>
          {[
            {tag:"Case 1",cond:"n ≥ 0",def:"|n| = n",col:pal.teal},
            {tag:"Case 2",cond:"n < 0",def:"|n| = −n",col:pal.pur},
          ].map(({tag,cond,def,col})=>(
            <div key={tag} style={{flex:1,minWidth:170,borderRadius:12,overflow:"hidden",
              textAlign:"center",border:`2px solid ${col}55`,
              background:dark?`${col}10`:`${col}07`}}>
              <div style={{padding:"0.4rem 0.8rem",background:dark?`${col}18`:`${col}0c`,
                borderBottom:`1px solid ${col}30`,fontFamily:"'DM Mono',monospace",
                fontSize:"0.95rem",fontWeight:800,letterSpacing:"0.06em",color:col}}>
                {tag} · {cond}
              </div>
              <div style={{padding:"0.65rem 0.8rem",fontFamily:"'DM Mono',monospace",
                fontSize:"1.75rem",fontWeight:800,color:col,lineHeight:1.2}}>
                {def}
              </div>
            </div>
          ))}
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.18rem",color:pal.ink,lineHeight:1.72}}>
          That split in the definition forces a split in any proof about |n|. There is no single
          algebraic form for |n| that works for both signs, so cases here are not a choice,
          they are a necessity.
        </div>

        <div style={{display:"flex",gap:"0.45rem",flexWrap:"wrap",alignItems:"center"}}>
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.92rem",fontWeight:800,
            letterSpacing:"0.08em",textTransform:"uppercase",color:pal.gold,
            background:dark?`${pal.gold}22`:`${pal.gold}12`,border:`1.5px solid ${pal.gold}`,
            borderRadius:20,padding:"0.35rem 0.85rem"}}>
            Route a value
          </span>
          {[-4,-1,0,3,7].map(v=>(
            <motion.button key={v} whileHover={{scale:1.06,y:-1}} whileTap={{scale:0.93}}
              onClick={()=>{setPickedN(v);setRouted(false);setRouteMiss(null)}}
              style={{padding:"0.45rem 0.85rem",borderRadius:8,cursor:"pointer",
                fontFamily:"'DM Mono',monospace",fontSize:"1.05rem",fontWeight:pickedN===v?800:500,
                background:pickedN===v?pal.gold:(dark?"rgba(255,255,255,0.07)":"rgba(0,0,0,0.05)"),
                color:pickedN===v?"#fff":pal.ink,border:`1.5px solid ${pickedN===v?pal.gold:pal.bdr}`}}>
              {v}
            </motion.button>
          ))}
        </div>
        {/* The commitment: which branch does this value go down? Nothing is
            computed until that is answered. */}
        {pickedN!==null&&!routed&&(
          <motion.div key={`ask${pickedN}`} initial={{opacity:0,y:4}} animate={{opacity:1,y:0}}
            style={{padding:"0.7rem 0.9rem",borderRadius:10,
              border:`1.5px solid ${pal.gold}55`,background:dark?`${pal.gold}0c`:`${pal.gold}07`}}>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:700,
              color:pal.ink,lineHeight:1.6,marginBottom:"0.55rem"}}>
              Which branch of the definition does <span style={{color:pal.gold}}>n = {pickedN}</span>{" "}
              go down?
            </div>
            <div style={{display:"flex",gap:"0.45rem",flexWrap:"wrap"}}>
              {/* The buttons name the FORMULA each branch applies, not its
                  condition, so routing −4 means choosing |n| = −n and facing
                  down the instinct that a minus sign must produce a negative.
                  That is the exact confusion Case 2 of the proof below clears
                  up, met here first with a value in hand. */}
              {[{k:1,def:"|n| = n",col:pal.teal},{k:2,def:"|n| = −n",col:pal.pur}].map(({k,def,col})=>{
                const right=(k===1)===(pickedN>=0)
                const missed=routeMiss===k
                return(
                  <motion.button key={k} disabled={missed}
                    animate={missed?{x:[0,-6,6,-4,4,0]}:{x:0}} transition={{x:{duration:0.4}}}
                    whileHover={missed?{}:{y:-2,boxShadow:`0 6px 18px ${col}3d`}}
                    whileTap={missed?{}:{scale:0.97}}
                    onClick={()=>{
                      tally.mark("route", right)
                      if(right){playSound("correct");setRouted(true)}
                      else{playSound("wrong");setRouteMiss(k)}
                    }}
                    style={{flex:1,minWidth:150,padding:"0.6rem 0.8rem",borderRadius:9,
                      cursor:missed?"default":"pointer",opacity:missed?0.6:1,
                      border:`2px solid ${missed?"#c8382060":col}`,
                      background:missed
                        ?(dark?"rgba(200,56,32,0.1)":"rgba(200,56,32,0.06)")
                        :(dark?`${col}12`:`${col}08`),
                      color:missed?pal.ink2:col,
                      fontFamily:"'DM Mono',monospace",fontWeight:800,fontSize:"1.05rem"}}>
                    {missed?"✗ ":""}Case {k} · {def}
                  </motion.button>
                )
              })}
            </div>
          </motion.div>
        )}
        {/* The answer stays pinned, and it takes the colour of whichever
            branch above the chosen value landed in. The branch formula is
            shown being applied, not just its result, so the line ties back to
            the two cards at the top of this block. */}
        {pickedN!==null&&routed&&(()=>{
          const cCol=pickedN>=0?pal.teal:pal.pur
          return<motion.div key={pickedN} initial={{opacity:0,y:4}} animate={{opacity:1,y:0}}
            style={{display:"flex",alignItems:"center",gap:"0.7rem",flexWrap:"wrap",
              padding:"0.65rem 0.9rem",borderRadius:9,
              background:dark?`${cCol}14`:`${cCol}09`,border:`1.5px solid ${cCol}`}}>
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.92rem",fontWeight:800,
              letterSpacing:"0.06em",textTransform:"uppercase",color:cCol}}>
              Case {pickedN>=0?"1 · n ≥ 0":"2 · n < 0"}
            </span>
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.55rem",fontWeight:800,
              color:cCol}}>
              |{pickedN}| = {pickedN>=0?"n":"−n"} = {Math.abs(pickedN)} ≥ 0
            </span>
          </motion.div>
        })()}

        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.25rem",fontWeight:700,
          color:pal.ink,lineHeight:1.55,marginTop:"0.15rem"}}>
          Now prove it for every real n at once, one case at a time.
        </div>
        {/* `prove` because routing values through the branches above settles
            one value at a time, which the first slide of the module taught
            the reader to distrust. */}
        <DecisionProof dark={dark} pal={pal} steps={absValSteps} accent={pal.gold}
          flavour="prove" topic="|n| ≥ 0"
          bridge="Routing values one at a time never gets past the values you tried, which slide one told you to distrust. Close it properly: two branches, with no real number left standing outside them."
          correctMsgRef={sharedCorrectRef} wrongMsgRef={sharedWrongRef}/>
      </div>
    </div>
    </motion.div>}

    {/* `last` closes the slide; the line names the two splits already made so
        the reader has something to compare against. The tip names the trap
        and leaves the two tests a split has to pass where they already are,
        in the hint and the takeaway. It must not claim the
        positive/negative split passes over the integers: the explanation
        directly below says the opposite and is right, since 0 is neither and
        coverage breaks. */}
    {step>=2&&<MCQ dark={dark} correctMsgRef={sharedCorrectRef} wrongMsgRef={sharedWrongRef}
      topic="Choosing the split"
      flavour="last"
      bridge="Twice now the split was chosen by the claim rather than by you: parity for n² + n, sign for |n|. Below, n² − n, and the work is deciding which property of n this expression actually turns on."
      coachTip="A bad split does not hand you a wrong answer, it hands you a proof with a hole in it. That is what makes one of these easy to wave through."
      q="You want to prove: 'for all integers n, n² − n is always even.' Which case split actually works, using only what you've seen so far?"
      options={[
        "Split into n even and n odd, the same two exhaustive, mutually exclusive cases used for n²+n.",
        "Split into n positive and n negative, since sign is what decides evenness.",
        "No cases needed, just try n = 1, 2, 3 and the pattern is clear.",
      ]}
      correct={0}
      explanation={<>
        n²−n splits exactly the way n²+n did, and both halves land on a multiple of 2.
        <ExFacts dark={dark} accent={pal.gold} items={[
          { term:"n even", does:"n = 2k", note:<>n²−n = <strong>2k(2k−1)</strong></> },
          { term:"n odd", does:"n = 2k+1", note:<>n²−n = <strong>(2k+1)(2k)</strong></> },
        ]}/>
        <ExNote dark={dark} accent={pal.gold} label="Why the sign split fails both tests">
          A split has to cover every integer and let no integer land twice. <strong>0</strong> is
          neither positive nor negative, so the coverage breaks, and evenness never mentions sign
          at all, so the split is not even about the right feature. The three examples are evidence,
          which the first slide already buried.
        </ExNote>
      </>}
      takeaway={<>Do not split on whatever feature catches your eye. Split on the feature the conclusion is actually defined in terms of, which here is divisibility by 2, so the split has to be parity.</>}
      hint="Test a split with two questions: does every integer land in one of them, and can any integer land in two of them? Then the one that actually decides it. What is the word even defined in terms of?"
      onAnswer={v=>{if(v){setAns(true);}}}
    />}

    {ans&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(68,51,204,0.1)":"rgba(68,51,204,0.06)",
        border:`1.5px solid ${pal.blue}`,fontFamily:"'Fraunces',serif",
        fontSize:"1.2rem",color:pal.ink,lineHeight:1.72}}>
        Proof by cases: split into <strong style={{color:pal.blue}}>exhaustive</strong> and{" "}
        <strong style={{color:pal.pur}}>mutually exclusive</strong> cases, prove each separately.
        Reach for it when a <strong style={{color:pal.gold}}>definition itself forks</strong>, the
        way |n| does, because then no single expression can cover both branches.{" "}
        <span style={{fontWeight:700}}>Always available, rarely elegant.</span>
      </div>
      <Badge dark={dark} label="proof by cases · exhaustive · mutually exclusive · case split"/>
      <SlideVerdict dark={dark}/>
      <Next dark={dark} onClick={next}/>
    </motion.div>}
  </>
}

// Slide 7: what cannot be proven
function PR_S7({next,dark}){
  const pal=P(dark)
  const[step,setStep]=useState(0)
  const[ans,setAns]=useState(null)
  const[branch,setBranch]=useState({})
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",9000)},[])
  const bothBranches=branch.provable&&branch.not

  return<>
    <SlideIntro dark={dark} beats={[
      {mood:"idle",eyebrow:"Coach Pi",
       text:"Everything so far was what proof can do. This one is the other half."},
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}}>
      <div style={{display:"flex",alignItems:"center",gap:"0.55rem",marginBottom:"0.7rem"}}>
        <div style={{width:"20px",height:"3px",borderRadius:"2px",background:pal.blue,flexShrink:0}}/>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",fontWeight:700,
          color:pal.blue,textTransform:"uppercase",letterSpacing:"0.15em"}}>
          What cannot be proven
        </div>
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.3rem",fontWeight:800,
        color:pal.ink,lineHeight:1.2,letterSpacing:"-0.02em",marginBottom:"1rem"}}>
        In 1931, a 24-year-old mathematician<br/>
        <span style={{color:pal.blue}}>broke the dream of perfect mathematics.</span>
      </div>
      {/* Two cards, before and after, with the verdict pinned under them at
          body weight, so the collision that makes this slide worth reading is
          not two flat paragraphs. */}
      <div style={{display:"flex",gap:"0.5rem",flexWrap:"wrap",marginBottom:"0.85rem"}}>
        {[
          {tag:"The dream",col:pal.gold,icon:"🏗️",
           t:"Given enough axioms and enough time, every true statement could eventually be proven. Mathematics was a puzzle waiting to be finished."},
          // This card has to keep the word "consistent": an inconsistent
          // system proves everything, so without it the claim is false, and
          // it would undercut this slide's own question, whose whole decision
          // is between incomplete and inconsistent.
          {tag:"Gödel, 1931",col:pal.pur,icon:"💥",
           t:"Not merely difficult: impossible. In any consistent system powerful enough for arithmetic there will always be true statements it cannot prove."},
        ].map(({tag,col,icon,t})=>(
          <div key={tag} style={{flex:1,minWidth:210,borderRadius:12,overflow:"hidden",
            border:`2px solid ${col}45`}}>
            <div style={{padding:"0.45rem 0.9rem",background:dark?`${col}16`:`${col}0a`,
              borderBottom:`1px solid ${col}28`,display:"flex",alignItems:"center",gap:"0.45rem",
              fontFamily:"'DM Mono',monospace",fontSize:"0.98rem",fontWeight:800,
              letterSpacing:"0.06em",textTransform:"uppercase",color:col}}>
              <span style={{fontSize:"1.05rem"}}>{icon}</span>{tag}
            </div>
            <div style={{padding:"0.7rem 0.9rem",background:dark?"rgba(0,0,0,0.15)":"#fff",
              fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.68}}>
              {t}
            </div>
          </div>
        ))}
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
        lineHeight:1.72,marginBottom:"1.1rem",padding:"0.75rem 1rem",borderRadius:12,
        background:dark?`${pal.blue}0e`:`${pal.blue}07`,borderLeft:`3px solid ${pal.blue}`}}>
        The incompleteness is not a gap waiting to be filled. It is the nature of
        mathematics itself.
      </div>
    </motion.div>

    {/* Axioms explained */}
    <div style={{borderRadius:13,overflow:"hidden",marginBottom:"0.6rem",
      border:`2px solid ${pal.blue}${step>=1?"70":"40"}`}}>
      <div style={{padding:"0.75rem 1rem",
        background:dark?"linear-gradient(135deg,#0a0818,#12102a)":"linear-gradient(135deg,#f0eeff,#dcd8ff)",
        borderBottom:`1.5px solid ${pal.blue}28`,
        fontFamily:"'DM Mono',monospace",fontSize:"1rem",fontWeight:700,color:pal.blue}}>
        First: what are axioms?
      </div>
      <div style={{padding:"0.9rem 1rem",background:dark?"#0e0c18":"#fafaff",
        display:"flex",flexDirection:"column",gap:"0.55rem"}}>
        {/* The regress is drawn rather than asserted: justify any step and
            you are asked to justify the justification, and a finite proof
            cannot survive that forever. That reason is the whole idea, so it
            is not left as a subordinate clause under a paragraph claiming
            axioms simply have to exist. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:700,
          color:pal.ink,lineHeight:1.45,marginBottom:"0.55rem"}}>
          Why any proof at all has to start somewhere.
        </div>
        <div style={{display:"flex",alignItems:"center",gap:"0.4rem",flexWrap:"wrap",
          padding:"0.85rem 0.95rem",borderRadius:12,marginBottom:"0.15rem",
          border:`2px solid ${pal.blue}45`,background:dark?`${pal.blue}0c`:`${pal.blue}06`}}>
          {[
            {t:"a step",sub:"why?"},
            {t:"what justifies it",sub:"why that?"},
            {t:"what justifies that",sub:"why THAT?"},
          ].map(({t,sub},i)=>(
            <React.Fragment key={i}>
              {i>0&&<span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.25rem",
                fontWeight:800,color:pal.blue}}>←</span>}
              <motion.div initial={{opacity:0,scale:0.9}} animate={{opacity:1,scale:1}}
                transition={{delay:0.1+i*0.12,type:"spring",stiffness:300}}
                style={{flex:1,minWidth:118,textAlign:"center",padding:"0.5rem 0.6rem",
                  borderRadius:10,border:`1.5px solid ${pal.blue}45`,
                  background:dark?"rgba(0,0,0,0.2)":"#fff",opacity:1-i*0.16}}>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.12rem",fontWeight:700,
                  color:pal.ink,lineHeight:1.35}}>{t}</div>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:700,
                  color:pal.blue,marginTop:"0.15rem"}}>{sub}</div>
              </motion.div>
            </React.Fragment>
          ))}
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.25rem",
            fontWeight:800,color:pal.blue}}>←</span>
          <motion.div initial={{opacity:0}} animate={{opacity:1}} transition={{delay:0.5}}
            style={{fontFamily:"'DM Mono',monospace",fontSize:"1.6rem",fontWeight:800,
              color:pal.ink2,flexShrink:0,padding:"0 0.3rem"}}>…</motion.div>
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.75}}>
          A proof is <b style={{color:pal.blue}}>finite</b>, so that chain has to stop. Whatever it
          stops on is accepted without proof, and those statements are called{" "}
          <strong style={{color:pal.blue}}>axioms</strong>. They are not obvious truths and not
          things nobody could question: they are simply where a field agrees to plant its feet.
        </div>
        <div style={{display:"flex",flexDirection:"column",gap:"0.3rem"}}>
          {[
            {ex:"For any two points, there is exactly one straight line through them. (Euclid)"},
            {ex:"For any two numbers a and b: a + b = b + a. (Arithmetic)"},
            {ex:"Every non-empty set of positive integers has a smallest element. (Set theory)"},
          ].map(({ex},i)=>(
            <div key={i} style={{padding:"0.45rem 0.85rem",borderRadius:9,
              background:dark?`${pal.blue}0c`:`${pal.blue}07`,
              border:`1px solid ${pal.blue}25`,
              fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
              color:pal.ink,fontStyle:"italic",lineHeight:1.65}}>{ex}</div>
          ))}
        </div>
        {/* THE question of the slide becomes the hero it is, and the two
            answers sit under it as a pair so the collision reads at a glance,
            rather than a setup, a question and a punchline all at one
            weight. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.18rem",color:pal.ink2,lineHeight:1.7}}>
          From a small set of axioms, all of mathematics is built by proof. Which raises the
          question that dominated the start of the 20th century.
        </div>
        <div style={{textAlign:"center",padding:"1rem 0.9rem",borderRadius:13,
          border:`2px solid ${pal.gold}50`,background:dark?`${pal.gold}0e`:`${pal.gold}07`}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.65rem",fontWeight:700,
            color:pal.ink,lineHeight:1.4,fontStyle:"italic"}}>
            Can axioms be chosen so complete that{" "}
            <span style={{color:pal.gold,fontStyle:"normal",fontWeight:800}}>every</span>{" "}
            true statement can eventually be proven?
          </div>
        </div>
        <div style={{display:"flex",gap:"0.5rem",flexWrap:"wrap"}}>
          {[
            {who:"Hilbert, and almost everyone",col:pal.teal,verdict:"Yes",
             t:"It is only a matter of finding the right axioms and enough patience."},
            {who:"Gödel, 1931",col:pal.pur,verdict:"No",
             t:"And not as an opinion. He proved it, using the very machinery this module has been teaching."},
          ].map(({who,col,verdict,t})=>(
            <div key={who} style={{flex:1,minWidth:210,borderRadius:12,overflow:"hidden",
              border:`2px solid ${col}45`}}>
              <div style={{padding:"0.5rem 0.9rem",background:dark?`${col}16`:`${col}0a`,
                borderBottom:`1px solid ${col}28`,display:"flex",alignItems:"baseline",gap:"0.55rem"}}>
                <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.55rem",fontWeight:800,
                  color:col,lineHeight:1}}>{verdict}</span>
                <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.92rem",fontWeight:700,
                  color:pal.ink2,letterSpacing:"0.04em"}}>{who}</span>
              </div>
              <div style={{padding:"0.7rem 0.9rem",background:dark?"rgba(0,0,0,0.15)":"#fff",
                fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.68}}>
                {t}
              </div>
            </div>
          ))}
        </div>
        {step===0&&<motion.button whileHover={{scale:1.02,y:-1}} whileTap={{scale:0.97}}
          onClick={()=>setStep(1)}
          style={{width:"100%",padding:"0.75rem",borderRadius:10,border:"none",cursor:"pointer",
            background:pal.blue,color:"#fff",fontFamily:"'Fraunces',serif",
            fontSize:"1rem",fontWeight:700,boxShadow:`0 4px 14px ${pal.blue}44`,marginTop:"0.2rem"}}>
          {/* Names the act, not the topic behind it. */}
          Show how Gödel proved it →
        </motion.button>}
      </div>
    </div>

    {/* The incompleteness idea */}
    {step>=1&&<motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}>
    <div style={{borderRadius:13,overflow:"hidden",marginBottom:"0.6rem",
      border:`2px solid ${pal.pur}50`}}>
      <div style={{padding:"0.75rem 1rem",
        background:dark?`${pal.pur}12`:`${pal.pur}08`,
        borderBottom:`1.5px solid ${pal.pur}28`,
        fontFamily:"'DM Mono',monospace",fontSize:"1rem",fontWeight:700,color:pal.pur}}>
        Gödel's idea, the self-referential sentence
      </div>
      <div style={{padding:"0.9rem 1rem",background:dark?"rgba(0,0,0,0.12)":"#fff",
        display:"flex",flexDirection:"column",gap:"0.55rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.72}}>
          Gödel's genius was to construct a mathematical statement that, translated into plain English,
          says exactly this:
        </div>
        {/* This sentence is the object the whole slide turns on, so it is the
            hero and not one notch above the paragraph describing it. */}
        <div style={{padding:"1.3rem 1.1rem",borderRadius:11,
          background:dark?`${pal.pur}14`:`${pal.pur}08`,
          border:`2px solid ${pal.pur}50`,textAlign:"center"}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.1rem",fontWeight:700,
            color:pal.pur,fontStyle:"italic",lineHeight:1.35,letterSpacing:"-0.015em"}}>
            "This statement cannot be proven in this system."
          </div>
        </div>
        {/* The fork is the mechanic, so it gets a question and a pill rather
            than a sentence explaining which buttons to press. */}
        <div style={{textAlign:"center"}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,
            color:pal.ink,lineHeight:1.5}}>
            So is it true, or false?
          </div>
          <div style={{display:"inline-flex",alignItems:"center",gap:"0.5rem",marginTop:"0.5rem",
            fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:800,
            letterSpacing:"0.08em",textTransform:"uppercase",color:pal.pur,
            background:dark?`${pal.pur}22`:`${pal.pur}12`,border:`1.5px solid ${pal.pur}`,
            borderRadius:20,padding:"0.42rem 1rem"}}>
            <motion.span animate={{rotate:[0,14,-14,0]}} transition={{duration:1.8,repeat:Infinity,ease:"easeInOut"}}
              style={{display:"inline-block"}}>⑂</motion.span>
            Try both branches
          </div>
        </div>
        <div style={{display:"flex",gap:"0.4rem",flexWrap:"wrap"}}>
          {[
            {key:"provable",label:"Try: assume it IS provable",col:pal.red},
            {key:"not",label:"Try: assume it is NOT provable",col:pal.teal},
          ].map(({key,label,col})=>(
            <motion.button key={key} whileHover={{scale:1.02,y:-1}} whileTap={{scale:0.97}}
              onClick={()=>setBranch(b=>({...b,[key]:true}))}
              style={{flex:1,minWidth:200,padding:"0.65rem 0.8rem",borderRadius:9,cursor:"pointer",
                border:`2px solid ${col}`,
                background:branch[key]?(dark?`${col}22`:`${col}14`):"none",
                color:col,fontFamily:"'DM Mono',monospace",fontWeight:700,fontSize:"1rem"}}>
              {branch[key]?"✓ ":""}{label}
            </motion.button>
          ))}
        </div>
        {branch.provable&&<motion.div initial={{opacity:0,y:4}} animate={{opacity:1,y:0}}
          style={{display:"flex",gap:"0.75rem",alignItems:"flex-start",
            padding:"0.65rem 0.85rem",borderRadius:10,
            background:dark?`${pal.red}0d`:`${pal.red}08`,border:`1.5px solid ${pal.red}35`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.98rem",
            fontWeight:800,color:pal.red,flexShrink:0,minWidth:134}}>If PROVABLE</div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.18rem",color:pal.ink,lineHeight:1.65}}>
            Then it is false (it claims it cannot be proven). But a false statement was just
            proven, which is a contradiction. The system is inconsistent.
          </div>
        </motion.div>}
        {branch.not&&<motion.div initial={{opacity:0,y:4}} animate={{opacity:1,y:0}}
          style={{display:"flex",gap:"0.75rem",alignItems:"flex-start",
            padding:"0.65rem 0.85rem",borderRadius:10,
            background:dark?`${pal.teal}0d`:`${pal.teal}08`,border:`1.5px solid ${pal.teal}35`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.98rem",
            fontWeight:800,color:pal.teal,flexShrink:0,minWidth:134}}>If NOT PROVABLE</div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.18rem",color:pal.ink,lineHeight:1.65}}>
            Then it is true (it correctly claims it cannot be proven). But a true statement
            that cannot be proven means the system is incomplete.
          </div>
        </motion.div>}
        {bothBranches&&<motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
          style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.72,
            padding:"0.75rem 0.9rem",borderRadius:9,
            background:dark?`${pal.blue}0e`:`${pal.blue}07`,borderLeft:`3px solid ${pal.blue}`}}>
          You just tried both branches and neither one is safe: provable breaks consistency,
          unprovable breaks completeness. Any consistent formal system capable of basic
          arithmetic must be incomplete. There will always exist true statements that cannot
          be proven within it. This is Gödel's First Incompleteness Theorem.
        </motion.div>}
        {step===1&&bothBranches&&<motion.button whileHover={{scale:1.02,y:-1}} whileTap={{scale:0.97}}
          onClick={()=>setStep(2)}
          style={{width:"100%",padding:"0.75rem",borderRadius:10,border:"none",cursor:"pointer",
            background:pal.pur,color:"#fff",fontFamily:"'Fraunces',serif",
            fontSize:"1rem",fontWeight:700,marginTop:"0.3rem"}}>
          {/* Names the act, not the topic behind it. */}
          Show what this means for you →
        </motion.button>}
      </div>
    </div>
    </motion.div>}

    {/* Step 2: what this means */}
    {step>=2&&<motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}>
    <div style={{borderRadius:13,overflow:"hidden",marginBottom:"0.85rem",
      border:`2px solid ${pal.teal}50`}}>
      <div style={{padding:"0.75rem 1rem",
        background:dark?`${pal.teal}10`:`${pal.teal}07`,
        borderBottom:`1.5px solid ${pal.teal}28`,
        fontFamily:"'DM Mono',monospace",fontSize:"1rem",fontWeight:700,color:pal.teal}}>
        What Gödel means, and what he does not mean
      </div>
      <div style={{padding:"0.9rem 1rem",background:dark?"rgba(0,0,0,0.12)":"#fff",
        display:"flex",flexDirection:"column",gap:"0.5rem"}}>
        <div style={{display:"flex",gap:"0.4rem",flexWrap:"wrap"}}>
          {[
            {label:"He does NOT mean",col:pal.red,
             items:["Mathematics is unreliable","Proofs are worthless","Anything can be true or false","You cannot trust what has been proven"]},
            {label:"He DOES mean",col:pal.teal,
             items:["No axiom system can prove everything","Some true statements will forever resist proof","Mathematical truth is larger than formal proof","The search can never end, mathematics is inexhaustible"]},
          ].map(({label,col,items})=>(
            <div key={label} style={{flex:1,minWidth:160,borderRadius:11,overflow:"hidden",
              border:`1.5px solid ${col}45`}}>
              <div style={{padding:"0.45rem 0.85rem",background:dark?`${col}14`:`${col}09`,
                borderBottom:`1px solid ${col}28`,fontFamily:"'DM Mono',monospace",
                fontSize:"1.02rem",fontWeight:800,letterSpacing:"0.04em",color:col}}>{label}</div>
              <div style={{padding:"0.6rem 0.85rem",background:dark?"rgba(0,0,0,0.12)":"#fff",
                display:"flex",flexDirection:"column",gap:"0.3rem"}}>
                {items.map((item,i)=>(
                  <div key={i} style={{display:"flex",gap:"0.4rem",alignItems:"flex-start"}}>
                    <span style={{color:col,fontWeight:700,flexShrink:0}}>
                      {col===pal.red?"✗":"✓"}
                    </span>
                    <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
                      color:pal.ink,lineHeight:1.6}}>{item}</span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.72,
          padding:"0.75rem 0.9rem",borderRadius:9,
          background:dark?`${pal.teal}0e`:`${pal.teal}08`,borderLeft:`3px solid ${pal.teal}`}}>
          Every proof you have learned to build in this module is still perfectly valid.
          Gödel does not make proofs less powerful; he makes the mathematical universe
          larger than any single formal system. That is not a limitation. It is a wonder.
        </div>
      </div>
    </div>
    </motion.div>}

    {/* `trap` is earned here: two of the three options are the misquotations
        everybody has heard, so familiarity is actively working against the
        reader. */}
    {step>=2&&<MCQ dark={dark}
      topic="True vs provable"
      flavour="trap"
      bridge="You have walked both branches yourself and watched each one shut. What Gödel proved is a statement about the reach of proof, not about the reliability of arithmetic."
      coachTip="Consistency is granted in the claim's opening words, so nothing this system proves can be false. The failure being described is of an entirely different kind."
      q="Gödel's incompleteness theorem states that in any consistent formal system capable of arithmetic, there exist statements that are:"
      options={[
        "True but unprovable within that system, the system is consistent but cannot prove everything true.",
        "False but provable, the system contains errors that produce wrong results.",
        "Neither true nor false, Gödel showed truth itself is relative.",
      ]}
      correct={0}
      explanation={<>
        <ExFacts dark={dark} accent={pal.gold} items={[
          { term:"Incomplete", does:"Misses something true", note:"true statements the system cannot reach" },
          { term:"Inconsistent", does:"Produces something false", note:"a different failure, with its own name" },
        ]}/>
        <div style={{marginTop:"0.7rem"}}>
          Gödel's result is that a system can be <strong>consistent or complete but not both</strong>.
          His sentence is true, since it correctly says it cannot be proven, and that truth is exactly
          what the system cannot reach. Truth stays absolute; it is provability that turns out to be
          the smaller thing.
        </div>
      </>}
      takeaway={<>Truth and provability are two different properties, and this is the only place in mathematics where the difference has teeth. Everything you proved earlier in this module is still proven.</>}
      hint="Two of these three describe failures Gödel never proved. Hold each one up against a system we have already assumed is consistent, and watch which of them that assumption kills."
      onAnswer={v=>{if(v){setAns(true);}}}
    />}

    {ans&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(68,51,204,0.1)":"rgba(68,51,204,0.06)",
        border:`1.5px solid ${pal.blue}`,fontFamily:"'Fraunces',serif",
        fontSize:"1.2rem",color:pal.ink,lineHeight:1.72}}>
        Gödel proved that <strong style={{color:pal.pur}}>proof itself has limits</strong>. Every
        consistent formal system that can do arithmetic contains statements that are{" "}
        <strong style={{color:pal.teal}}>true but unprovable inside it</strong>, so a system can
        be consistent or complete, never both.{" "}
        <span style={{fontWeight:700}}>Mathematics is not a puzzle to be completed, it is an
        infinite territory to be explored.</span>
      </div>
      <Badge dark={dark} label="Gödel · incompleteness · axioms · formal system · self-reference"/>
      <SlideVerdict dark={dark}/>
      <Next dark={dark} onClick={next}/>
    </motion.div>}
  </>
}

// Slide 8: now you prove it
function PR_S8({next,dark}){
  const pal=P(dark)
  const[chosen,setChosen]=useState(null)
  const[revealed,setRevealed]=useState({})
  const[guessResults,setGuessResults]=useState({})
  const[celebrated,setCelebrated]=useState(false)
  const[wrongIdxs,setWrongIdxs]=useState(new Set())
  // `technique` and `stepIdx` live per challenge, keyed by id, because this
  // slide opens and closes three of them. Shared single values lose the work:
  // reopening a finished challenge clears its technique, so the three commit
  // buttons come back instead of the completed proof and picking one
  // overwrites an instinct score already recorded, and leaving a half-built
  // proof to look at another challenge carries the other one's step counter
  // back with it. Keyed per challenge, reopening restores exactly what was
  // left and the score is written once.
  const[techniqueBy,setTechniqueBy]=useState({})
  const[progress,setProgress]=useState({})
  const technique=chosen?(techniqueBy[chosen]||null):null
  const stepIdx=chosen?(progress[chosen]||0):0
  const[ans,setAns]=useState(null)
  // This slide answers three things in sequence (the technique guess, the
  // guided build, the closing question), so one shared anti-repeat pair backs
  // all three: separate private memories let two of them land on the
  // identical coach line back to back.
  const sharedCorrectRef=useRef(-1)
  const sharedWrongRef=useRef(-1)
  const[techReaction,setTechReaction]=useState("")
  const techCorrectRef=sharedCorrectRef
  const techWrongRef=sharedWrongRef
  const[guidedReaction,setGuidedReaction]=useState("")
  const guidedCorrectRef=sharedCorrectRef
  const guidedWrongRef=sharedWrongRef
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",9000)},[])

  const challenges=[
    // `flavour` and `bridge` live on the table row rather than being
    // hard-coded into the card below, because the card is rendered once and
    // reused for all three challenges. `predict` and `listen` are the honest
    // labels: this slide asks for a commitment to a technique before anything
    // opens, using the compass taught directly above it.
    {id:"A",label:"Challenge A",
     claim:"For any integer n, n(n+1) is always even.",
     technique:"Direct proof",
     flavour:"predict",
     bridge:"This claim turns up already factored, which is the claim quietly telling you something about itself. Call the technique before you open it and see whether you heard.",
     hint:"Look at what the expression is already factored into. What do you know about any two consecutive integers?",
     guided:[
       {label:"Setup",phase:"Setup",
        prompt:"Before any reasoning happens: how should a direct proof of a for-all claim formally open?",
        options:["Take n = 4, so n(n+1) = 20, which is even.",
                 "n(n+1) is even, as this proof will now show.",
                 "Let n be any integer."],
        correct:2,
        text:"Let n be any integer."},
       {label:"Observe",phase:"Argument",
        prompt:"What's the key structural fact about n(n+1) that you should notice first?",
        options:["n(n+1) is always positive for n>0.",
                 "n(n+1) is the product of two consecutive integers.",
                 "n(n+1) equals n²+n, so expand it and simplify."],
        correct:1,
        text:"n(n+1) is the product of two consecutive integers."},
       {label:"Key fact",phase:"Argument",
        prompt:"What do you know about two consecutive integers that guarantees evenness?",
        options:["The sum of two consecutive integers is always odd.",
                 "Two consecutive integers are always coprime, so their product is odd.",
                 "Among any two consecutive integers, one is always even and one is always odd."],
        correct:2,
        text:"Among any two consecutive integers, one must be even, since integers alternate between even and odd."},
       {label:"Conclude",phase:"Conclusion",
        prompt:"How do you close the proof, in the language a mathematician would actually write?",
        options:["Checking n=1,2,3,4 all give even results, so the claim holds.",
                 "A product that contains an even factor is itself even. Therefore n(n+1) is even for every integer n.",
                 "n(n+1) is even, obviously, since it always has been in every case tried."],
        correct:1,
        text:"A product containing an even factor is even. Therefore n(n+1) is even for all integers n. ∎"},
     ],
     fun:"This tiny fact hides something bigger: n³−n is always divisible by 6 too, for a similar reason: three consecutive integers can never dodge a factor of 2 or a factor of 3. A fun rabbit hole to chase later, if you're curious."},
    {id:"B",label:"Challenge B",
     claim:"There is no largest prime number.",
     technique:"Proof by contradiction",
     flavour:"quick",
     bridge:"A claim that something does not exist hands you nothing at all to compute with, until you do one particular thing to it. One tap, no working out.",
     hint:"Assume there is a largest prime. Call the complete list p₁, p₂, ..., pₙ. Now construct a new number from this list.",
     guided:[
       {label:"Assume opposite",phase:"Setup",
        prompt:"A proof by contradiction always opens the same formal way. Which phrasing correctly sets it up?",
        options:["List every prime you can find and check whether the list ever ends.",
                 "Assume there are infinitely many primes, then try to verify it with examples.",
                 "Suppose, for contradiction, that there are only finitely many primes: p₁, p₂, ..., pₙ."],
        correct:2,
        text:"Suppose there are finitely many primes: p₁, p₂, ..., pₙ."},
       {label:"Construct",phase:"Argument",
        prompt:"You have a complete (assumed) list of every prime. What's Euclid's move?",
        options:["Multiply every prime in the list together and add 1: N = (p₁×p₂×...×pₙ) + 1.",
                 "Add every prime in the list together: N = p₁+p₂+...+pₙ.",
                 "Take the largest prime pₙ and add 1 to it: N = pₙ+1."],
        correct:0,
        text:"Let N = (p₁ × p₂ × ... × pₙ) + 1."},
       {label:"Analyse",phase:"Argument",
        prompt:"Why can't any prime pᵢ from your list divide N?",
        options:["N is bigger than every pᵢ, and bigger numbers can't be divided by smaller ones.",
                 "Dividing N by any pᵢ always leaves a remainder of 1, by the way N was built.",
                 "N might be prime itself, so it has no divisors at all."],
        correct:1,
        text:"N is not divisible by any pᵢ (dividing leaves remainder 1). So N has no prime factors in our list."},
       {label:"Contradiction",phase:"Argument",
        prompt:"What contradiction have you just found?",
        options:["Every integer greater than 1 has a prime factor, but N has no prime factor in our supposedly complete list.",
                 "N turns out to be negative, which is impossible for a product of primes.",
                 "N equals one of the primes already in the list, so the list has a repeat."],
        correct:0,
        text:"N must have a prime factor (every integer > 1 does). That prime is not in our complete list: contradiction. ↯"},
       {label:"Conclude",phase:"Conclusion",
        prompt:"What does this contradiction force you to conclude?",
        options:["N must not really be an integer.",
                 "The list was just incomplete by accident, a bigger list would work.",
                 "The assumption of a finite, complete list of primes must be false, so there are infinitely many primes."],
        correct:2,
        text:"Therefore there is no largest prime: infinitely many primes exist. ∎ (Euclid, ~300 BC)"},
     ],
     fun:"Euclid wrote this exact argument around 300 BC. Over 2,300 years and millions of pages of mathematics later, nobody has found a way to improve it; it is still taught, word for word, as one of the most beautiful proofs that has ever been written."},
    {id:"C",label:"Challenge C",
     claim:"For all n ≥ 1: 1 + 3 + 5 + ... + (2n−1) = n²",
     technique:"Mathematical induction",
     flavour:"listen",
     bridge:"One row of the compass above was about a claim indexed by n whose k+1 case has the k case sitting inside it. Check whether you spotted which row this one belongs to.",
     hint:"The left side is the sum of the first n odd numbers. Base case: n=1. Inductive step: assume it holds for k, prove k+1.",
     guided:[
       {label:"Base case",phase:"Setup",
        prompt:"Every induction proof opens the same way, with two named parts: What's the first one here?",
        options:["n=0: check that an empty sum equals 0² = 0.",
                 "n=1: the left side is just 1, and the right side is 1² = 1; they match.",
                 "Check several small values like n=1,2,3 to be safe."],
        correct:1,
        text:"n=1: left side = 1. Right side = 1² = 1. ✓"},
       {label:"Inductive hyp.",phase:"Setup",
        prompt:"What's the second named part: the assumption you formally state before arguing anything?",
        options:["Assume the formula holds for every n at once.",
                 "Assume the next odd number after 2k−1 is k+1.",
                 "Assume the formula holds for one particular value n=k: 1+3+...+(2k−1) = k²."],
        correct:2,
        text:"Assume: 1+3+...+(2k−1) = k² for some k ≥ 1."},
       {label:"Prove n=k+1",phase:"Argument",
        prompt:"Using that assumption, what do you need to show for n=k+1?",
        options:["Add the next odd number, 2(k+1)−1 = 2k+1, to both sides and show the total equals (k+1)².",
                 "Multiply both sides of the assumption by (k+1).",
                 "Just substitute k+1 for k everywhere and assume the equation still holds."],
        correct:0,
        text:"1+3+...+(2k−1)+(2(k+1)−1) = k² + (2k+1) = (k+1)². ✓"},
       {label:"Conclude",phase:"Conclusion",
        prompt:"How do the base case and inductive step combine into a full, formally-stated proof?",
        options:["Since it worked for n=1 and n=k+1, it must work for all n by pattern-matching.",
                 "The base case anchors n=1, and the inductive step shows k true forces k+1 true, so by induction, it holds for every n≥1.",
                 "You'd need to check every value of n individually to be fully sure."],
        correct:1,
        text:"By induction, 1+3+...+(2n−1) = n² for all n ≥ 1. ∎"},
     ],
     fun:"You can see this one, not just prove it: 1, then 1+3=4, then 1+3+5=9, then 1+3+5+7=16. Each odd number is exactly the L-shaped border that grows one square into the next. The Pythagoreans noticed this by staring at dots on the ground, 2,500 years before algebra existed."},
  ]

  const sel=chosen!==null?challenges.find(c=>c.id===chosen):null
  const solvedCount=Object.keys(revealed).length
  const correctGuessCount=Object.values(guessResults).filter(Boolean).length

  useEffect(()=>{
    if(solvedCount===3&&!celebrated){
      setCelebrated(true)
      coachSay("celebrate",
        correctGuessCount===3?"All three, right out of the gate. That's not luck anymore, that's you reading proofs like it's second nature.":
        correctGuessCount>=1?"Three proofs down, and your instincts are already getting sharper. That only keeps going.":
        "Three proofs down. The instinct for picking a technique takes reps, but you followed every step of the reasoning, and that's the part that actually matters.")
    }
  },[solvedCount])

  // Once every guided step for the open challenge is answered correctly, it
  // locks in as solved
  useEffect(()=>{
    if(chosen&&sel&&technique&&stepIdx>=sel.guided.length&&!revealed[chosen]){
      setRevealed(r=>({...r,[chosen]:true}))
    }
  },[stepIdx,chosen,technique])

  function pickOption(oi){
    if(!sel)return
    const step=sel.guided[stepIdx]
    if(oi===step.correct){
      setGuidedReaction(randomVariant(CORRECT_LINES,guidedCorrectRef))
      setProgress(p=>({...p,[sel.id]:(p[sel.id]||0)+1}));setWrongIdxs(new Set())
    }
    else{
      setGuidedReaction(randomVariant(WRONG_LINES,guidedWrongRef))
      setWrongIdxs(w=>new Set([...w,oi]))
    }
  }

  return<>
    <SlideIntro dark={dark} beats={[
      {mood:"idle",eyebrow:"Coach Pi",
       text:"You pick the technique this time, and I'm just watching."},
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}}>
      <div style={{display:"flex",alignItems:"center",gap:"0.55rem",marginBottom:"0.7rem"}}>
        <div style={{width:"20px",height:"3px",borderRadius:"2px",background:pal.blue,flexShrink:0}}/>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",fontWeight:700,
          color:pal.blue,textTransform:"uppercase",letterSpacing:"0.15em"}}>
          Now you prove it
        </div>
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.3rem",fontWeight:800,
        color:pal.ink,lineHeight:1.2,letterSpacing:"-0.02em",marginBottom:"1rem"}}>
        Three claims. No scaffolding.<br/>
        <span style={{color:pal.blue}}>You choose the technique.</span>
      </div>

      {/* The recap is three chips, one per technique already met, the
          guessing advice is two lines, and the anatomy is a colour strip
          using the exact Setup/Argument/Conclusion colours that tag every
          decision below, so the reminder and the thing it describes match by
          colour. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,
        color:pal.ink,lineHeight:1.5,marginBottom:"0.75rem"}}>
        This is what the whole module has been building toward.
      </div>
      <div style={{display:"flex",gap:"0.5rem",flexWrap:"wrap",marginBottom:"0.85rem"}}>
        {[
          {icon:"📐",col:pal.teal,t:"Gauss folded a triangle of numbers into a rectangle."},
          {icon:"💥",col:pal.pur,t:"√2 collapsed under the weight of its own contradiction."},
          {icon:"🁢",col:pal.blue,t:"The dominoes fell, one into the next, forever."},
        ].map(({icon,col,t},i)=>(
          <div key={i} style={{flex:1,minWidth:170,borderRadius:12,padding:"0.7rem 0.85rem",
            border:`2px solid ${col}45`,background:dark?`${col}10`:`${col}07`}}>
            <div style={{fontSize:"1.4rem",marginBottom:"0.25rem"}}>{icon}</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.12rem",color:pal.ink,
              lineHeight:1.6}}>{t}</div>
          </div>
        ))}
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
        lineHeight:1.72,marginBottom:"0.55rem"}}>
        Three claims wait below, and this time nobody tells you which technique to reach for.
        <strong style={{color:pal.blue}}> Guess it before you look.</strong> Being wrong costs
        nothing and shows you exactly where your instinct still needs sharpening. Being right
        feels like nothing else in mathematics.
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.18rem",color:pal.ink2,
        lineHeight:1.7,marginBottom:"0.9rem"}}>
        Take your time: the value is in the thinking, not the speed.
      </div>

      <div style={{borderRadius:12,overflow:"hidden",marginBottom:"1.1rem",
        border:`1.5px solid ${pal.bdr}`}}>
        <div style={{display:"flex"}}>
          {[
            {part:"Setup",col:pal.gold},
            {part:"Argument",col:pal.pur},
            {part:"Conclusion",col:pal.teal},
          ].map(({part,col},i)=>(
            <div key={part} style={{flex:1,textAlign:"center",padding:"0.55rem 0.4rem",
              background:dark?`${col}1c`:`${col}10`,
              borderLeft:i>0?`1.5px solid ${pal.bdr}`:"none",
              fontFamily:"'DM Mono',monospace",fontSize:"1.05rem",fontWeight:800,
              letterSpacing:"0.05em",color:col}}>
              {part}
            </div>
          ))}
        </div>
        <div style={{padding:"0.7rem 0.9rem",background:dark?"rgba(0,0,0,0.15)":"#fff",
          fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.65}}>
          Every proof is written in these three parts, in this order, each with its own formal
          language. Every decision below carries the tag of the part it belongs to, so you are
          learning the shape a proof has to take as well as the reasoning inside it.
        </div>
      </div>

      {/* This slide asks for a commitment to a technique before anything is
          seen, three times, and scores it with an instinct tracker, so the
          criterion for that choice has to be on screen before the guesses are
          spent, not inside the explanation of the closing question. Each
          technique exists because a particular shape of claim makes it the
          natural move, so naming the shapes turns four techniques into a
          single decision. Every row below is a criterion taught on its own
          slide earlier, gathered in one place: the quantifier asymmetry,
          claims that nothing exists, negation, nesting, and forked
          definitions. Nothing new is introduced here, it is assembled. */}
      <div style={{borderRadius:16,overflow:"hidden",marginBottom:"1.2rem",
        border:`2.5px solid ${pal.gold}60`,
        boxShadow:dark?`0 6px 26px ${pal.gold}22`:`0 6px 20px ${pal.gold}1a`}}>
        <div style={{padding:"0.8rem 1.1rem",background:`linear-gradient(120deg, ${pal.gold}, ${pal.gold}bb)`,
          display:"flex",alignItems:"center",gap:"0.6rem"}}>
          <span style={{fontSize:"1.2rem"}}>🧭</span>
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",color:"#fff",
            fontWeight:800,textTransform:"uppercase",letterSpacing:"0.11em"}}>
            How to choose, before you guess
          </span>
        </div>
        <div style={{padding:"1.1rem",background:dark?"rgba(0,0,0,0.15)":"#fff"}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.75rem",fontWeight:700,
            color:pal.ink,lineHeight:1.35,marginBottom:"0.45rem",letterSpacing:"-0.01em"}}>
            You are not choosing between four techniques.{" "}
            <span style={{color:pal.gold}}>You are reading the shape of the claim.</span>
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.18rem",color:pal.ink2,
            lineHeight:1.7,marginBottom:"0.9rem"}}>
            Each technique exists because one shape of claim makes it the obvious move. Learn the
            shapes and the choice stops being a guess.
          </div>

          <div style={{display:"flex",flexDirection:"column",gap:"0.5rem"}}>
            {[
              {shape:'"for every n …"',col:pal.teal,tech:"Induction",
               why:<>if the n+1 case <b style={{color:pal.teal}}>contains</b> the n case, the hypothesis is already inside what you are proving</>},
              {shape:'"no such thing exists"',col:pal.pur,tech:"Contradiction",
               why:<>there is no object to compute with, so <b style={{color:pal.pur}}>negate it</b> and the object appears</>},
              {shape:'"if P then Q", P easy to encode',col:pal.blue,tech:"Direct proof",
               why:<>write P in algebra and <b style={{color:pal.blue}}>push forward</b> until Q falls out</>},
              {shape:'"if P then Q", but ¬Q is easier',col:pal.blue,tech:"Direct proof of the contrapositive",
               why:<>prove <b style={{color:pal.blue}}>¬Q ⟹ ¬P</b> instead: same claim, easier starting material</>},
              {shape:"a definition in it forks",col:pal.gold,tech:"Cases",
               why:<>no single expression covers both branches, so <b style={{color:pal.gold}}>split and cover</b> every one</>},
            ].map(({shape,col,tech,why},i)=>(
              <motion.div key={i} initial={{opacity:0,x:-10}} animate={{opacity:1,x:0}}
                transition={{delay:0.1+i*0.08,type:"spring",stiffness:250}}
                style={{borderRadius:12,overflow:"hidden",
                  border:`2px solid ${col}45`,background:dark?`${col}0b`:`${col}06`}}>
                <div style={{display:"flex",alignItems:"center",gap:"0.7rem",flexWrap:"wrap",
                  padding:"0.6rem 0.9rem",background:dark?`${col}14`:`${col}09`,
                  borderBottom:`1px solid ${col}25`}}>
                  <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.25rem",fontWeight:700,
                    color:pal.ink,fontStyle:"italic",flex:1,minWidth:170,lineHeight:1.35}}>{shape}</span>
                  <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",
                    fontWeight:800,color:col}}>→</span>
                  <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.15rem",fontWeight:800,
                    color:col,letterSpacing:"0.02em"}}>{tech}</span>
                </div>
                <div style={{padding:"0.55rem 0.9rem",fontFamily:"'Fraunces',serif",
                  fontSize:"1.15rem",color:pal.ink,lineHeight:1.65}}>{why}</div>
              </motion.div>
            ))}
          </div>

          <div style={{marginTop:"0.95rem",padding:"0.85rem 1rem",borderRadius:12,
            background:dark?`${pal.blue}10`:`${pal.blue}08`,borderLeft:`4px solid ${pal.blue}`}}>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.75}}>
              These overlap on purpose, and more than one will often work. The question is never
              "which is legal", it is <b style={{color:pal.blue}}>which one hands you something to
              hold on the first line</b>. That is the only thing a proof needs to get started,
              and the rest is the work you have already done four times today.
            </div>
          </div>
        </div>
      </div>
    </motion.div>

    {/* Progress + instinct tracker */}
    <div style={{display:"flex",alignItems:"center",gap:"0.7rem",flexWrap:"wrap",
      marginBottom:"0.9rem"}}>
      <div style={{display:"flex",gap:"0.4rem"}}>
        {challenges.map(ch=>{
          const done=!!revealed[ch.id], right=guessResults[ch.id]
          return(
            <div key={ch.id} style={{width:36,height:36,borderRadius:9,display:"flex",
              alignItems:"center",justifyContent:"center",fontFamily:"'DM Mono',monospace",
              fontWeight:700,fontSize:"0.98rem",transition:"all 0.25s",
              border:`2px solid ${done?(right?pal.teal:pal.gold):pal.bdr}`,
              background:done?(right?(dark?`${pal.teal}22`:`${pal.teal}14`):(dark?`${pal.gold}22`:`${pal.gold}14`)):"transparent",
              color:done?(right?pal.teal:pal.gold):pal.ink2}}>
              {done?(right?"✓":"●"):ch.id}
            </div>
          )
        })}
      </div>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.85rem",color:pal.ink2}}>
        {solvedCount}/3 solved{solvedCount>0?` · instinct ${correctGuessCount}/${solvedCount}`:""}
      </div>
    </div>

    {/* Challenge selector */}
    <div style={{display:"flex",flexDirection:"column",gap:"0.5rem",marginBottom:"0.7rem"}}>
      {challenges.map(ch=>(
        <motion.div key={ch.id} layout style={{borderRadius:13,overflow:"hidden",
          border:`2px solid ${chosen===ch.id?pal.blue+"70":pal.bdr}`,
          boxShadow:chosen===ch.id?`0 6px 20px ${pal.blue}22`:"none",transition:"box-shadow 0.25s"}}>
          <motion.button whileHover={{opacity:0.94}} whileTap={{scale:0.99}}
            onClick={()=>{setChosen(chosen===ch.id?null:ch.id);setTechReaction("");setGuidedReaction("");setWrongIdxs(new Set())}}
            style={{width:"100%",textAlign:"left",padding:"0.85rem 1rem",
              background:chosen===ch.id
                ?(dark?"linear-gradient(135deg,#0a0818,#12102a)":"linear-gradient(135deg,#f0eeff,#dcd8ff)")
                :(dark?"rgba(255,255,255,0.02)":"rgba(0,0,0,0.02)"),
              border:"none",cursor:"pointer",
              display:"flex",justifyContent:"space-between",alignItems:"flex-start",gap:"0.75rem"}}>
            <div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.82rem",
                fontWeight:800,color:chosen===ch.id?pal.blue:pal.ink2,
                textTransform:"uppercase",letterSpacing:"0.09em",marginBottom:"0.35rem"}}>
                {ch.label}
              </div>
              {/* The claim is what the user is choosing between, so it reads
                  at hero-adjacent size, not at caption size. */}
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.35rem",fontWeight:600,
                color:pal.ink,lineHeight:1.5}}>
                <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",
                  fontWeight:800,letterSpacing:"0.08em",color:pal.blue}}>CLAIM </span>
                <span style={{fontStyle:"italic"}}>{ch.claim}</span>
              </div>
            </div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",
              color:pal.blue,flexShrink:0}}>{chosen===ch.id?"▲":"▼"}</div>
          </motion.button>

          {chosen===ch.id&&<div style={{padding:"0.9rem 1rem",
            background:dark?"#0e0c18":"#fafaff",
            borderTop:`1.5px solid ${pal.blue}25`,
            display:"flex",flexDirection:"column",gap:"0.55rem"}}>

            {/* The row's own flavour and bridge announce the committing
                moment the whole slide is built around, so opening a challenge
                does not drop the reader onto three unlabelled buttons. Both
                retire once the technique is committed. `topic` is the
                challenge label, so the pill still says which of the three
                this is. */}
            <CoachBridge dark={dark} bridge={ch.bridge} answered={!!technique}/>
            {!technique&&<ChallengeHead dark={dark} accent={pal.blue} topic={ch.label} flavour={ch.flavour}/>}

            {/* Technique selector */}
            {!technique&&<>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.25rem",fontWeight:700,
                color:pal.ink,lineHeight:1.55}}>
                Which technique fits this claim? Commit before you see anything.
              </div>
              <div style={{display:"flex",gap:"0.4rem",flexWrap:"wrap"}}>
                {["Direct proof","Proof by contradiction","Mathematical induction"].map(t=>(
                  <motion.button key={t} whileHover={{scale:1.03,y:-1,background:dark?"rgba(68,51,204,0.12)":"rgba(68,51,204,0.07)"}} whileTap={{scale:0.95}}
                    onClick={()=>{
                      const right=t===ch.technique
                      setTechniqueBy(m=>({...m,[ch.id]:t}))
                      setProgress(p=>({...p,[ch.id]:0}));setWrongIdxs(new Set());setGuidedReaction("")
                      setGuessResults(g=>({...g,[ch.id]:right}))
                      setTechReaction(right?randomVariant(CORRECT_LINES,techCorrectRef):randomVariant(WRONG_LINES,techWrongRef))
                    }}
                    style={{flex:1,minWidth:140,padding:"0.7rem 0.5rem",borderRadius:9,
                      border:`1.5px solid ${pal.blue}45`,background:"none",cursor:"pointer",
                      fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
                      color:pal.blue,fontWeight:700,textAlign:"center"}}>
                    {t}
                  </motion.button>
                ))}
              </div>
            </>}

            {/* After technique chosen */}
            {technique&&<>
              <div style={{padding:"0.5rem 0.85rem",borderRadius:9,
                background:technique===sel.technique
                  ?(dark?`${pal.teal}12`:`${pal.teal}08`)
                  :(dark?`${pal.gold}12`:`${pal.gold}08`),
                border:`1.5px solid ${technique===sel.technique?pal.teal:pal.gold}45`}}>
                <div style={{marginBottom:"0.6rem"}}>
                  <Coach mood={technique===sel.technique?"correct":"wrong"} message={techReaction||(technique===sel.technique?"Good instinct.":"Interesting choice.")} size={50} showBubble={true} autoSpeak dark={dark}/>
                </div>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.18rem",color:pal.ink,lineHeight:1.65}}>
                  {technique===sel.technique
                    ?<>That is indeed the right technique for this claim.</>
                    :<>The most natural technique here is <strong style={{color:pal.blue}}>{sel.technique}</strong>, though yours may also work. See why below.</>
                  }
                </div>
              </div>

              {/* Guided reasoning: build the proof yourself, one decision at
                  a time */}
              {!revealed[ch.id]&&<>
                <Hint hint={sel.hint} dark={dark}/>
                {/* A pill on the widget itself, rather than two italic lines
                    describing it. */}
                <div style={{textAlign:"center"}}>
                  <div style={{display:"inline-flex",alignItems:"center",gap:"0.5rem",
                    fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:800,
                    letterSpacing:"0.08em",textTransform:"uppercase",color:pal.blue,
                    background:dark?`${pal.blue}22`:`${pal.blue}12`,border:`1.5px solid ${pal.blue}`,
                    borderRadius:20,padding:"0.42rem 1rem"}}>
                    <motion.span animate={{x:[0,4,0]}} transition={{duration:1.5,repeat:Infinity,ease:"easeInOut"}}
                      style={{display:"inline-block"}}>▸</motion.span>
                    Build it yourself
                  </div>
                </div>

                {/* Confirmed steps so far */}
                {sel.guided.slice(0,stepIdx).map(({label,text,phase},i)=>(
                  <div key={i}>
                    <ProofStep step={i+1} label={label} phase={phase} dark={dark} col={pal.teal}>
                      {text}
                    </ProofStep>
                    {i===stepIdx-1&&guidedReaction&&<div style={{marginTop:"-0.15rem",paddingLeft:"0.15rem"}}>
                      <Coach mood="correct" message={guidedReaction} size={50} showBubble={true} autoSpeak dark={dark}/>
                    </div>}
                  </div>
                ))}

                {/* Current decision */}
                {stepIdx<sel.guided.length&&(()=>{
                  const step=sel.guided[stepIdx]
                  return(
                    <div style={{borderRadius:11,overflow:"hidden",
                      border:`1.5px solid ${pal.blue}45`}}>
                      <div style={{padding:"0.55rem 0.9rem",
                        background:dark?`${pal.blue}12`:`${pal.blue}08`,
                        borderBottom:`1px solid ${pal.blue}28`,
                        display:"flex",alignItems:"center",gap:"0.6rem"}}>
                        <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.85rem",
                          fontWeight:700,color:pal.blue}}>{`Step ${stepIdx+1} of ${sel.guided.length}`}</span>
                        {step.phase&&<span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.85rem",
                          fontWeight:700,color:phaseColor(pal,step.phase),
                          border:`1px solid ${phaseColor(pal,step.phase)}55`,borderRadius:5,
                          padding:"0.12rem 0.4rem",textTransform:"uppercase",letterSpacing:"0.06em"}}>
                          {step.phase}
                        </span>}
                      </div>
                      <div style={{padding:"0.8rem 0.9rem",background:dark?"rgba(0,0,0,0.12)":"#fff",
                        display:"flex",flexDirection:"column",gap:"0.55rem"}}>
                        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.25rem",fontWeight:600,
                          color:pal.ink,lineHeight:1.65}}>{step.prompt}</div>
                        <div style={{display:"flex",flexDirection:"column",gap:"0.4rem"}}>
                          {step.options.map((opt,oi)=>{
                            const isWrong=wrongIdxs.has(oi)
                            return(
                              <motion.button key={oi} disabled={isWrong}
                                whileHover={isWrong?{}:{x:4,borderColor:pal.blue,boxShadow:`0 3px 12px ${pal.blue}22`}}
                                whileTap={isWrong?{}:{scale:0.98}}
                                onClick={()=>pickOption(oi)}
                                style={{textAlign:"left",padding:"0.65rem 0.9rem",borderRadius:9,
                                  border:`1.5px solid ${isWrong?"#c8382060":pal.bdr}`,
                                  background:isWrong?(dark?"rgba(200,56,32,0.1)":"rgba(200,56,32,0.06)"):"transparent",
                                  color:isWrong?pal.ink2:pal.ink,
                                  fontFamily:"'Fraunces',serif",fontSize:"1.15rem",lineHeight:1.55,
                                  cursor:isWrong?"default":"pointer",opacity:isWrong?0.65:1}}>
                                {isWrong&&<span style={{color:"#c83820",fontWeight:700}}>✗ </span>}
                                {opt}
                              </motion.button>
                            )
                          })}
                        </div>
                        {wrongIdxs.size>0&&<div>
                          <Coach mood="wrong" message={guidedReaction||"Not that one. Look at the step before it."} size={50} showBubble={true} autoSpeak dark={dark}/>
                        </div>}
                      </div>
                    </div>
                  )
                })()}
              </>}

              {/* The completed proof */}
              {revealed[ch.id]&&<>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.98rem",fontWeight:800,
                  color:pal.blue,letterSpacing:"0.1em",marginBottom:"0.3rem"}}>
                  {sel.technique}, built by you, step by step
                </div>
                {sel.guided.map(({label,text,phase},i)=>(
                  <ProofStep key={i} step={i+1} label={label} phase={phase} dark={dark} col={pal.blue}>
                    {text}
                  </ProofStep>
                ))}
                <QED dark={dark}/>
                {sel.fun&&<motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
                  transition={{delay:0.25}}
                  style={{padding:"0.8rem 1.05rem",borderRadius:9,marginTop:"0.2rem",
                    background:dark?`${pal.pur}12`:`${pal.pur}08`,
                    border:`1px solid ${pal.pur}35`,display:"flex",gap:"0.65rem",
                    alignItems:"flex-start"}}>
                  <span style={{fontSize:"1.2rem",flexShrink:0}}>✦</span>
                  <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.12rem",
                    color:dark?"#f1ecff":"#241a3d",lineHeight:1.85,fontStyle:"italic"}}>{sel.fun}</div>
                </motion.div>}
              </>}
            </>}
          </div>}
        </motion.div>
      ))}
    </div>

    {solvedCount===3&&<motion.div initial={{opacity:0,y:10}} animate={{opacity:1,y:0}}
      style={{borderRadius:12,overflow:"hidden",marginBottom:"0.9rem",
        border:`2px dashed ${pal.pur}55`}}>
      <div style={{padding:"0.7rem 1rem",background:dark?`${pal.pur}12`:`${pal.pur}08`,
        fontFamily:"'DM Mono',monospace",fontSize:"1rem",fontWeight:800,color:pal.pur,
        textTransform:"uppercase",letterSpacing:"0.08em"}}>
        🎁 Bonus, for the curious
      </div>
      <div style={{padding:"0.9rem 1rem",background:dark?"rgba(0,0,0,0.12)":"#fff",
        fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.75}}>
        Here is one nobody has ever proved. Take any positive number. If it's even, halve it.
        If it's odd, triple it and add 1. Repeat. The <strong style={{color:pal.pur}}>Collatz conjecture</strong>{" "}
        claims you always eventually land on 1, and for every number anyone has ever tried,
        by hand or by supercomputer, it does. Nobody has proven it always happens.
        Nobody has found a single number where it fails. Mathematicians have offered real
        money for a proof either way. The techniques you just used (direct proof, contradiction,
        induction) are exactly the tools people are still throwing at it. Maybe one day, one of them is yours.
      </div>
    </motion.div>}

    {/* The last question of the Learn path, and the bridge points at the
        instinct score the slide has just printed. */}
    {solvedCount===3&&<MCQ dark={dark} correctMsgRef={sharedCorrectRef} wrongMsgRef={sharedWrongRef}
      topic="Reading the shape"
      flavour="last"
      bridge="The compass worked because each claim announced itself before any proof opened: already factored, nothing exists, indexed by n. The last question is what that announcement is made of."
      coachTip="These three descriptions differ only in where the work happens: inside the claim, inside the attempts, or in a table learned in advance."
      q="You have seen all three proofs. Which of these best describes what it means to choose the right proof technique?"
      options={[
        "It means identifying the structure of the claim, what form the hypothesis takes, what tools it suggests, and whether the conclusion follows naturally from those tools.",
        "It means trying all techniques until one produces a result.",
        "It means memorising which technique goes with which type of statement.",
      ]}
      correct={0}
      explanation={<>
        Choosing is reading, not recalling: you look at the claim and ask what shape it has.
        <ExFacts dark={dark} accent={pal.gold} items={[
          { term:"Indexed by n", does:"Wants induction", note:"the k+1 case contains the k case inside it" },
          { term:"Nothing exists", does:"Wants contradiction", note:"negating it is the only way to get an object in your hands" },
          { term:"Encodes in algebra", does:"Wants a direct proof", note:"the hypothesis already hands you something to compute with" },
        ]}/>
        <div style={{marginTop:"0.7rem"}}>
          Memorising pairs fails on the first unfamiliar claim, and trying everything is what you do
          when you have not read the claim yet.
        </div>
      </>}
      takeaway={<>The first line of a proof is decided by the claim, not by you. Find what the claim hands you to hold, and the technique is whichever one accepts it.</>}
      hint="Compare the three claims you just proved. In each, the technique was forced by one structural feature of the claim itself, visible before any work started."
      onAnswer={v=>{if(v){setAns(true);}}}
    />}

    {ans&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      {/* The score leads as the live number it is, what was learned becomes
          three chips, and the closing thought keeps the space it earns, so
          the six closing lines are not all at one weight. */}
      <div style={{borderRadius:14,overflow:"hidden",marginBottom:"0.8rem",
        border:`2px solid ${pal.blue}`}}>
        <div style={{padding:"0.95rem 1.1rem",textAlign:"center",
          background:dark?"rgba(68,51,204,0.14)":"rgba(68,51,204,0.08)",
          borderBottom:`1.5px solid ${pal.blue}35`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.86rem",fontWeight:800,
            letterSpacing:"0.12em",textTransform:"uppercase",color:pal.blue,marginBottom:"0.3rem"}}>
            Your instinct today
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.4rem",fontWeight:800,
            color:pal.blue,lineHeight:1.15}}>
            {correctGuessCount} <span style={{color:pal.ink2,fontSize:"1.6rem"}}>/ 3</span>
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.16rem",color:pal.ink2,
            lineHeight:1.6,marginTop:"0.25rem"}}>
            and that number climbs with every proof you read or write
          </div>
        </div>
        <div style={{padding:"0.95rem 1.1rem",background:dark?"rgba(0,0,0,0.15)":"#fff"}}>
          <div style={{display:"flex",gap:"0.4rem",flexWrap:"wrap",marginBottom:"0.8rem"}}>
            {[
              {icon:"🔎",t:"What a proof is"},
              {icon:"∀",t:"How to read its language"},
              {icon:"🧭",t:"How to choose a technique"},
            ].map(({icon,t},i)=>(
              <motion.span key={i} initial={{opacity:0,scale:0.9}} animate={{opacity:1,scale:1}}
                transition={{delay:0.35+i*0.09,type:"spring",stiffness:300}}
                style={{flex:1,minWidth:150,display:"flex",alignItems:"center",gap:"0.5rem",
                  padding:"0.5rem 0.85rem",borderRadius:999,fontFamily:"'Fraunces',serif",
                  fontSize:"1.12rem",color:pal.ink,fontWeight:600,
                  border:`1.5px solid ${pal.blue}45`,background:dark?`${pal.blue}0e`:`${pal.blue}07`}}>
                <span style={{fontSize:"1.1rem",flexShrink:0}}>{icon}</span>{t}
              </motion.span>
            ))}
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.28rem",fontWeight:700,
            color:pal.ink,lineHeight:1.6}}>
            More than that, you have felt what{" "}
            <span style={{color:pal.blue}}>mathematical certainty</span> feels like: the moment a
            chain of logic closes and leaves no doubt.
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.18rem",color:pal.ink2,
            lineHeight:1.7,marginTop:"0.4rem"}}>
            That feeling does not diminish. Mathematics has given you a way to know things forever.
          </div>
        </div>
      </div>
      <Badge dark={dark} label="direct · contradiction · induction · technique selection · mathematical proof"/>
      <SlideVerdict dark={dark}/>
      <Next dark={dark} onClick={next} label="Go to practice →"/>
    </motion.div>}
  </>
}








export default function ProofsModule({sent,mode,darkMode,onComplete,onGoToPractice,startSlide,onSlideChange}){
  // Re-entering the chapter starts the slide tallies from nothing.
  useEffect(()=>{ resetTally() },[])
  const pal=P(darkMode)
  // `sent` is set when the reader was aimed at a specific slide from outside
  // the chapter, by a panel that knows exactly which slide dismantles a given
  // belief. Such a visit skips the chapter's own Learn/Practice intro, so
  // this component must not open its own landing page offering the same two
  // choices again: being sent somewhere and then asked where you want to go
  // is not a deep link.
  const[view,setView]=useState(mode==="practice"?"practice":(sent?"learn":"landing"))
  const[slide,setSlide]=useState(startSlide||0)
  // Mounting only `SLIDES[slide]` makes React throw the whole subtree away on
  // navigation and build a brand new one, fresh useState everywhere, on the
  // way back, so every answered question, every revealed proof step and every
  // playground state resets. `visited` tracks every slide index reached in
  // this Learn session; the render below keeps each of those mounted
  // permanently, hidden with CSS `display` when it is not the current one, so
  // its internal state sits untouched until the reader scrolls back to it. A
  // slide never reached stays unmounted, so nothing narrates or plays a sound
  // ahead of the reader.
  const[visited,setVisited]=useState(()=>new Set([startSlide||0]))
  // `visited` has to be extended here rather than in goNext alone. Any other
  // way of arriving at a slide, Previous or resuming a saved session at an
  // index nobody walked to in this session, would move `slide` to an index
  // the render guard below still counts as unvisited, and the page comes back
  // empty with only the header on it. Tracking the current slide covers every
  // route in, including ones added later.
  useEffect(()=>{ setVisited(v=>v.has(slide)?v:new Set(v).add(slide)) },[slide])
  const SLIDES=[PR_Intro,PR_S1,PR_S2,PR_S3,PR_S4,PR_S5,PR_S6,PR_S7,PR_S8]

  useEffect(()=>{if(view==="landing"||view==="practice")return;onSlideChange?.(slide,SLIDES.length)},[slide,view])

  useEffect(()=>{piSilence();stopSpeaking()},[])

  function goNext(){
    if(slide===SLIDES.length-1){onGoToPractice?.();onComplete?.();return}
    stopSpeaking()
    const nextSlide=Math.min(slide+1,SLIDES.length-1)
    setSlide(nextSlide)
    setVisited(v=>v.has(nextSlide)?v:new Set(v).add(nextSlide))
    setTimeout(()=>{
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
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.6rem",fontWeight:500}}>
          <span style={{color:pal.blue}}>P</span><span style={{color:pal.ink}}> ⟹ </span>
          <span style={{color:pal.teal}}>Q</span>
        </div>
        <svg width="76" height="76" viewBox="0 0 76 76" style={{flexShrink:0,opacity:0.7}}>
          <motion.rect x="8" y="8" width="60" height="60" fill="none" stroke={pal.gold} strokeWidth={3.5}
            initial={{pathLength:0,opacity:0}} animate={{pathLength:1,opacity:1}}
            transition={{duration:1.1,ease:"easeInOut",delay:0.3}}/>
          <motion.text x="38" y="46" textAnchor="middle" fontFamily="'Fraunces',serif" fontSize="20" fill={pal.gold}
            initial={{opacity:0}} animate={{opacity:1}} transition={{delay:1.2}}>∎</motion.text>
        </svg>
      </div>

      <h1 style={{fontFamily:"'Fraunces',serif",fontSize:"2.2rem",fontWeight:700,
        color:pal.ink,marginBottom:"0.6rem",lineHeight:1.2}}>
        Learn to prove.
      </h1>
      <p style={{fontSize:"1.15rem",color:pal.ink2,lineHeight:1.9,marginBottom:"1.6rem",maxWidth:560}}>
        Reading a proof and building one are different sports, and school only ever
        drilled the first. What a proof actually is, the language it runs on, three
        techniques that cover most of mathematics, and then the place where proof
        itself runs out. By the end you prove claims you have never seen before.
      </p>

      <div style={{display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:"0.6rem",marginBottom:"2rem"}}>
        {[
          {icon:"🏛️",label:"Foundations of mathematics"},
          {icon:"💻",label:"Software correctness"},
          {icon:"🔐",label:"Cryptographic security"},
          {icon:"🧩",label:"Logic puzzles"},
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
      <ChapterVoice n={19} dark={darkMode} style={{marginBottom:"1.8rem"}}
        first={<>A proof is not a formality you write after the discovery. It is <b style={{color:pal.ink}}>the only thing that tells you the discovery is real</b>, and this chapter ends at the limit of what any proof can reach.</>}/>

      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"1rem"}}>
        {[
          {key:"learn",icon:"🔬",label:"Learn",accent:pal.blue,
           desc:"Eight slides, from what a proof even is to the sentence Gödel built that no proof can reach."},
          // No timer and no XP are promised here: the runner is sixteen
          // questions, three lives and a streak.
          {key:"practice",icon:"⚡",label:"Practice",accent:pal.gold,
           /* The count is written out rather than read off a bank in this
              file. Module.jsx hands the chapter to PracticeSession with its
              own sixteen questions, so any local bank counted here would
              advertise a number the run does not give. */
           desc:"Sixteen questions, three lives, one streak. No clock, so take as long as a proof deserves."},
        ].map(({key,icon,label,desc,accent})=>(
          <motion.button key={key} whileHover={{y:-3,boxShadow:`0 12px 32px ${accent}33`}} whileTap={{scale:0.97}}
            onClick={()=>key==="learn"?setView("learn"):onGoToPractice?.()}
            style={{background:pal.card,border:`2px solid ${pal.bdr}`,
              borderTop:`4px solid ${accent}`,borderRadius:16,padding:"1.5rem 1.2rem",
              cursor:"pointer",textAlign:"left"}}>
            <div style={{fontSize:"1.9rem",marginBottom:"0.5rem"}}>{icon}</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,marginBottom:"0.4rem"}}>{label}</div>
            <div style={{fontSize:"0.95rem",color:pal.ink2,lineHeight:1.6}}>{desc}</div>
          </motion.button>
        ))}
      </div>
    </motion.div>
  )

  

  const isIntro=slide===0
  const slideNum=isIntro?null:slide

  function goPrevOrExit(){
    stopSpeaking()
    piSilence()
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

  return(
    <motion.div initial={{opacity:0}} animate={{opacity:1}}
      style={{maxWidth:720,margin:"0 auto",padding:"1rem"}}>
      <div style={{display:"flex",alignItems:"center",gap:"0.75rem",marginBottom:"1rem"}}>
        <motion.button whileHover={{scale:1.03,x:-2,boxShadow:`0 4px 14px ${pal.gold}28`}} whileTap={{scale:0.96}}
          onClick={goPrevOrExit}
          style={{background:`${pal.gold}14`,border:`1.5px solid ${pal.gold}50`,borderRadius:10,
            padding:"0.5rem 1rem",color:pal.gold,fontSize:"0.76rem",fontWeight:600,
            fontFamily:"'DM Mono',monospace",letterSpacing:"0.08em",textTransform:"uppercase",
            cursor:"pointer",minHeight:40,display:"flex",alignItems:"center",gap:"0.4rem",
            boxShadow:`0 2px 8px ${pal.gold}14`}}>
          <span aria-hidden="true">←</span> Previous
        </motion.button>
        {!isIntro&&<div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.82rem",color:pal.ink2}}>
          {slideNum} / {SLIDES.length-1}
        </div>}
      </div>
      {/* Every slide the reader has ever reached stays mounted here
          permanently, display:none when it is not the current one, instead of
          being swapped for a fresh instance on every navigation, so Previous
          returns to exactly how that slide was left. See the `visited` note
          above its useState near the top of this component. Framer Motion
          still plays each slide's enter animation, but only the one time it
          first mounts: flipping `display` on an already-mounted node never
          re-triggers initial to animate, so revisiting shows it instantly,
          mid-progress, with no replayed intro or narration. */}
      <div style={{position:"relative"}}>
        {SLIDES.map((S,i)=>{
          if(!visited.has(i) && i!==slide) return null
          return(
            <div key={i} style={{display:i===slide?"block":"none"}}>
              <motion.div
                initial={{opacity:0,y:24,scale:0.98}}
                animate={{opacity:1,y:0,scale:1}}
                transition={{duration:0.32,ease:[0.25,0.46,0.45,0.94]}}>
                <SlideScope id={"m19s"+i}><S next={goNext} dark={darkMode}/></SlideScope>
              </motion.div>
            </div>
          )
        })}
      </div>
    </motion.div>
  )
}
