import React,{ useState, useEffect, useRef, createContext, useContext } from "react"
import { motion } from "framer-motion"
import { coachSay, piPresence, piSilence } from "../CoachOverlay"
import Coach, { stopSpeaking, CoachRead } from "../Coach"
import ChapterVoice from "../ChapterVoice"
import AskBlock from "../AskBlock"

const P=(dark)=>({
  ink:dark?"#eee6d8":"#1a1610",
  ink2:dark?"#a89a86":"#5a5040",
  bg2:dark?"#181410":"#f4efe6",
  bdr:dark?"#2e2820":"#e0d6c4",
  card:dark?"#1c1712":"#ffffff",
  gold:dark?"#e0b34a":"#a8790c",
  silver:dark?"#c7cfd6":"#7c8894",
  bronze:dark?"#d99a5c":"#a05a26",
  navy:dark?"#7d9bd6":"#2a3a5c",
})

// ── one audio context for the whole module ──────────────────────────────────
// playSound runs on every option pick, every hint reveal and every answer
// check. Browsers cap the number of live AudioContexts (Chrome at six), and
// once the cap is hit the constructor throws, straight into the empty catch
// below, so the module goes mute for the rest of the session with nothing in
// the console. One context, created on first use and resumed if the browser
// parked it, has none of that.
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

// ── deferred UI steps ───────────────────────────────────────────────────────
// A setTimeout that schedules a setState and keeps no handle goes on firing
// into a dead tree when the component unmounts inside the delay, holding its
// closure alive. `later` is the same call with the handle kept and cleared on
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


function Next({dark,onClick,label}){const pal=P(dark);return<motion.button whileHover={{y:-2}} whileTap={{scale:0.97}} onClick={onClick} style={{width:"100%",padding:"0.9rem",background:pal.navy,border:"none",borderRadius:12,color:"#fff",fontSize:"1.05rem",fontWeight:700,cursor:"pointer",boxShadow:`0 6px 20px ${pal.navy}44`}}>{label||"Got it →"}</motion.button>}

// Four hues that identify the option slots in a challenge, so A, B, C and D
// are told apart by colour and not only by a letter. They are drawn from this
// module's own medal palette (gold, navy, bronze, silver) and deliberately
// avoid the sage green and the red that mean "correct" and "incorrect"
// everywhere in this app: an option must not look like it is already telling
// you the answer before you have picked it.
const OPT_HUES=(dark)=>dark
  ? ["#e0b34a","#8fa9dd","#d99a5c","#b9c3cc"]
  : ["#a8790c","#33487a","#a05a26","#6f7c88"]

// ── EXPLANATION KIT ───────────────────────────────────────────────────
// `explanation` is built from these four pieces rather than from one
// paragraph, so an explanation can take the shape of its own idea. A call
// site picks the one or two that fit. See _EXPLANATION_STANDARD.md.
//
//   ExFacts    a row of 2-4 parallel things being contrasted
//   ExSteps    an argument that has to be walked in order
//   ExFormula  the one expression the whole thing reduces to
//   ExNote     the aside, the trap, the "watch out"
export function ExFacts({dark,items=[],accent}){
  const pal=P(dark)
  const col=accent||pal.gold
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
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.4rem",fontWeight:800,
              color:c,lineHeight:1.15,marginBottom:"0.3rem"}}>
              {it.term}
            </div>
            <div style={{fontSize:"1.22rem",color:pal.ink,fontWeight:700,lineHeight:1.35}}>
              {it.does}
            </div>
            {it.note&&(
              <div style={{fontSize:"1.1rem",color:pal.ink2,lineHeight:1.5,marginTop:"0.25rem"}}>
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
  const col=accent||pal.gold
  return(
    // The steps hang off one accent rail rather than sitting in numbered
    // boxes: the order of the lines already carries what a digit would say,
    // and the final line, where the answer lands, carries the weight.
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
              fontWeight:last?700:400,paddingBottom:last?0:"0.75rem"}}>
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
  const col=accent||pal.gold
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
          background:dark?"rgba(0,0,0,0.18)":"rgba(255,255,255,0.55)"}}>
          {caption}
        </div>
      )}
    </motion.div>
  )
}

export function ExNote({dark,children,accent,label="Watch out"}){
  const pal=P(dark)
  const col=accent||pal.bronze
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
        <div style={{fontSize:"1.22rem",color:pal.ink,lineHeight:1.62}}>{children}</div>
      </div>
    </motion.div>
  )
}

function HintButton({hint,dark,accent, onOpen}){const pal=P(dark);const[shown,setShown]=useState(false);if(!hint)return null;const col=accent||pal.bronze;return(<div style={{marginBottom:"1rem"}}>{!shown?(<motion.button whileHover={{scale:1.05,y:-2}} whileTap={{scale:0.96}} onClick={()=>{setShown(true);onOpen&&onOpen();playSound("discover")}} animate={{boxShadow:[`0 0 0 0 ${col}00`,`0 0 0 7px ${col}22`,`0 0 0 0 ${col}00`]}} transition={{boxShadow:{duration:2.4,repeat:Infinity,ease:"easeInOut"}}} style={{display:"flex",alignItems:"center",gap:"0.55rem",background:dark?`${col}14`:`${col}0a`,cursor:"pointer",border:`1.5px solid ${col}`,borderRadius:12,padding:"0.65rem 1.25rem",fontFamily:"'DM Mono',monospace",fontSize:"1.02rem",color:col,fontWeight:800,letterSpacing:"0.04em"}}><motion.span animate={{rotate:[0,-14,12,-8,0]}} transition={{duration:1.6,repeat:Infinity,repeatDelay:1.6}} style={{fontSize:"1.2rem",display:"inline-block"}}>💡</motion.span><span>Need a hint?</span></motion.button>):(<motion.div initial={{opacity:0,y:-8,scale:0.94}} animate={{opacity:1,y:0,scale:1}} transition={{type:"spring",stiffness:300,damping:20}}><div style={{borderRadius:14,overflow:"hidden",boxShadow:dark?`0 8px 24px ${col}30`:`0 8px 20px ${col}25`}}><div style={{background:`linear-gradient(120deg, ${col}, ${col}bb)`,padding:"0.7rem 1.2rem",display:"flex",alignItems:"center",gap:"0.6rem"}}><motion.span initial={{scale:0,rotate:-30}} animate={{scale:1,rotate:0}} transition={{type:"spring",stiffness:420,damping:14,delay:0.08}} style={{fontSize:"1.15rem",display:"inline-block"}}>💡</motion.span><span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.86rem",color:"#fff",fontWeight:800,textTransform:"uppercase",letterSpacing:"0.11em"}}>Hint</span></div>
    {/* Pi hands the hint over, and a multi-sentence hint arrives one sentence
        at a time, so it reads as separate moves rather than one grey lump. Pi
        is silent here on purpose: the text beside him IS the delivery, and a
        second voice reading it over the challenge coach would be two Pis at
        once. */}
    <div className="oly-hint-body" style={{background:dark?`${col}1c`:`${col}0d`,padding:"1.1rem 1.25rem",border:`1.5px solid ${col}`,borderTop:"none"}}>
      <style>{`.oly-hint-body strong { font-family:'DM Mono',monospace; font-weight:800; padding:0 0.06em 0.06em; border-bottom:2.5px solid color-mix(in srgb, currentColor 38%, transparent); }`}</style>
      {/* A rail with a dot per beat marks the order by position instead of by
          a digit, ringed on the last beat to mark the landing point; each dot
          sits in a one-line-tall cell so it stays on the first line at any
          type size. Hint text is 1.23rem, and a <strong> inside a hint picks
          up the coloured underline set by the scoped rule above, so a named
          rule reads as a rule rather than as more prose. */}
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
    </div></div></motion.div>)}</div>)}

// ── Anti-repeat picker for coach lines (verbatim pattern from
// QuadraticModule.jsx's own randomVariant/CORRECT_LINES). Pass a ref
// (useRef(-1)) local to the call-site so the same line never repeats
// twice in a row at that spot. ───────────────────────────────────────
function randomVariant(arr,ref){
  if(!arr||arr.length===0)return ""
  if(arr.length===1)return arr[0]
  let idx=Math.floor(Math.random()*arr.length)
  if(idx===ref.current)idx=(idx+1)%arr.length
  ref.current=idx
  return arr[idx]
}
// Reused verbatim from QuadraticModule.jsx, generic enough to travel.
const CORRECT_LINES=[
  "Yes. One idea, and the whole problem falls over.",
  "That's it. The thing that refuses to move is the thing that solves it.",
  "Right, and notice how little arithmetic that took.",
  "Exactly the leap the official solution makes, minus the pomp.",
  "Yes. That's the kind of line a judge circles in red ink.",
  "Correct. The structure was sitting there the whole time.",
  "That's the move. Competition problems are built to reward it.",
  "Yes, and I remember the moment that clicked for me. It is a good one.",
]
const OLY_WRONG_LINES=[
  "No. The invariant is pointing somewhere else entirely.",
  "Check the extreme case. These problems love breaking right there.",
  "Not this one. Shrink it: smallest example first, then look again.",
  "Wrong, but it's the wrong a first attempt is supposed to make.",
  "Not it. What stays fixed while everything else moves?",
  "Off by a layer. The real trick sits one step deeper.",
  "No, and brute force will not rescue this one. Look again.",
]
// ── the challenge system ────────────────────────────────────────────────────
// A challenge declares what KIND of moment it is, a quick one, a trap, a
// prediction, the last one on an idea, through `flavour`, so consecutive
// problems stop looking identical. `bridge` gives Pi a line written for THAT
// question, carrying over from what the slide has just taught. There is no
// pool of generic teases to roll from: a challenge either has something worth
// saying or Pi says nothing at all.
const CHALLENGE_FLAVOURS={
  work:    { icon:"🛠",  label:"Put it to work",          rule:"solid"  },
  quick:   { icon:"⚡",  label:"Quick one",               rule:"dotted" },
  trap:    { icon:"🪤",  label:"Mind the trap",           rule:"dashed" },
  predict: { icon:"🔮",  label:"Call it before you look", rule:"solid"  },
  listen:  { icon:"👂",  label:"Were you listening?",     rule:"dotted" },
  prove:   { icon:"🧾",  label:"Prove it",                rule:"double" },
  last:    { icon:"🏁",  label:"Last one on this",        rule:"solid"  },
}

// The CHALLENGE banner shared by every question component in this module: an
// icon, the word itself, the per-question label as a filled pill, and a ruled
// or gradient underline, so there is no ambiguity that the slide has shifted
// from reading to competing. `flavour` selects the icon, the wording and the
// rule style, and is independent of `col` and `label`.
// rule style, and is independent of `col` and `label`.
function ChallengeBanner({dark,col,label,flavour="work"}){
  const pal=P(dark)
  const c=col||pal.bronze
  const FLAV=CHALLENGE_FLAVOURS[flavour]||CHALLENGE_FLAVOURS.work
  return<>
    <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",flexWrap:"wrap",gap:"0.5rem",marginBottom:"0.7rem"}}>
      <div style={{display:"flex",alignItems:"center",gap:"0.55rem"}}>
        <motion.span initial={{scale:0,rotate:-20}} animate={{scale:1,rotate:0}}
          transition={{type:"spring",stiffness:380,damping:16}}
          style={{fontSize:"1.35rem",display:"inline-block"}}>{FLAV.icon}</motion.span>
        <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",fontWeight:800,
          letterSpacing:"0.1em",textTransform:"uppercase",color:c}}>{FLAV.label}</span>
      </div>
      {label&&<span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",fontWeight:700,
        letterSpacing:"0.06em",textTransform:"uppercase",color:dark?"#1a1610":"#fff",
        background:c,padding:"0.26rem 0.65rem",borderRadius:20}}>{label}</span>}
    </div>
    {FLAV.rule==="solid"
      ? <div style={{height:3,width:"100%",borderRadius:2,marginBottom:"0.9rem",
          background:`linear-gradient(90deg, ${c}, ${c}00)`}}/>
      : <div style={{height:0,width:"100%",marginBottom:"0.9rem",
          borderTop:`${FLAV.rule==="double"?4:3}px ${FLAV.rule} ${c}`,opacity:0.7}}/>}
  </>
}

// Pi hands over from the lesson to the problem, ABOVE the banner, because it
// is about what the reader has just read rather than about a question not yet
// reached.
function CoachBridge({dark,bridge,answered}){
  if(answered||!bridge)return null
  return(
    <div style={{position:"relative",display:"flex",alignItems:"center",gap:"0.5rem",marginBottom:"0.75rem"}}>
      <Coach mood="challenge" message={bridge} size={58} showBubble autoSpeak speakOnVisible
        dark={dark}/>
    </div>
  )
}


// The labelled reasoning header for every post-answer explanation in this
// module. Every <strong> already written into an explanation string keeps its
// own inline colour and picks up a monospace face plus a coloured rule
// underneath, scoped to .mcq-explain. An underline rather than a filled block
// keeps the value inside the sentence that gives it meaning, so the sentence
// reads straight through. The header says How it follows, because the point
// itself is stated above it by Takeaway, and the panel renders on a wrong
// answer as well as a right one.
function ExplainPanel({dark,col,children}){
  const pal=P(dark)
  return(
    <div className="mcq-explain">
      <style>{`.mcq-explain strong { font-family:'DM Mono',monospace; font-weight:800; padding:0 0.06em 0.06em; border-bottom:2.5px solid color-mix(in srgb, currentColor 38%, transparent); }`}</style>
      <div style={{display:"flex",alignItems:"center",gap:"0.4rem",marginBottom:"0.55rem"}}>
        <span style={{fontSize:"1.05rem"}}>📐</span>
        <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.86rem",fontWeight:800,
          letterSpacing:"0.12em",textTransform:"uppercase",color:col||pal.gold}}>How it follows</span>
      </div>
      <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75}}>{children}</div>
    </div>
  )
}

// The one generalisable line worth carrying to the next problem, on its own
// tinted strip so it can never read as the last clause of a paragraph. With
// no children it renders nothing, so a call site that passes no takeaway is
// unaffected.
function Takeaway({dark,children}){
  const pal=P(dark)
  if(!children)return null
  // The point leads the post-answer block, at heading size, and shows on a
  // wrong answer too: somebody who has just got it wrong is the reader who
  // most needs the point stated outright before the working explains where it
  // comes from.
  return(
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
        {children}
      </div>
    </motion.div>
  )
}

// ── the slide verdict ────────────────────────────────────────────────────────
// Every question on a slide reports how it went, first try or not, hint
// opened or not, and Pi reads that back at the foot of the slide, so a slide
// does not end the same way whether it was walked straight through or fought
// for twenty minutes.
//
// It is deliberately NOT a score. The slide that took a second attempt gets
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
// is a fact about what just happened, not praise for its own sake.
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
  const ring = [pal.bronze, pal.navy, pal.gold].filter(Boolean)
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
function MCQInner({onHintOpen, q,options,correct,explanation,takeaway,hint,dark,onAnswer,topic="Check the idea",flavour,bridge,accent,coachTip,correctMsgRef:sharedCorrectRef,wrongMsgRef:sharedWrongRef}){
  const pal=P(dark)
  const[sel,setSel]=useState(null)
  const[tried,setTried]=useState(()=>new Set())
  const[shuffled]=useState(()=>{const idx=options.map((_,i)=>i);for(let i=idx.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[idx[i],idx[j]]=[idx[j],idx[i]]};return idx})
  const newCorrect=shuffled.indexOf(correct)
  const ok=sel===newCorrect
  // Pi's reaction, computed once per pick and reused as both the visible
  // feedback header and the message handed to the embedded Coach.
  const[reaction,setReaction]=useState("")
  const col=accent||pal.bronze
  // A slide that mounts several questions in sequence passes down ONE shared
  // ref pair, so two siblings on the same slide cannot independently land on
  // the same reaction line. A lone question passes neither prop and keeps its
  // own private refs.
  const localCorrectRef=useRef(-1)
  const localWrongRef=useRef(-1)
  const correctMsgRef=sharedCorrectRef||localCorrectRef
  const wrongMsgRef=sharedWrongRef||localWrongRef
  // A call site can hand Pi a real `coachTip`: the technique that applies,
  // the trap, what to look at first. It is read rather than heard, inside the
  // question card, so nothing is withheld from the reader while a second
  // voice finishes talking.
  // Two fast taps on the correct option run the pick handler twice before
  // React has re-rendered with `ok` true. `ok` is state and therefore stale
  // inside the same tick; `settledRef` is not, so the second tap is dropped
  // where it happens.
  const settledRef=useRef(false)
  // The question is a self-contained arena: its own bordered panel tinted in
  // the slide's medal colour with a soft glow in one corner, the claim in a
  // card of its own under a THE QUESTION eyebrow, sized by the clamp AskBlock
  // sets, and the options in a responsive grid where each letter carries its
  // own medal hue and deals itself in one at a time.
  return<div style={{position:"relative",overflow:"hidden",borderRadius:20,marginTop:"1.2rem",
    border:`2px solid ${col}4d`,padding:"1.25rem 1.35rem 1.35rem",
    background:dark
      ? `linear-gradient(150deg, ${col}16, rgba(0,0,0,0.18) 62%)`
      : `linear-gradient(150deg, ${col}0f, rgba(255,255,255,0.7) 62%)`,
    boxShadow:dark?`0 10px 34px ${col}22`:`0 10px 30px ${col}1a`}}>
    <div aria-hidden="true" style={{position:"absolute",top:-70,right:-60,width:200,height:200,
      borderRadius:"50%",background:col,opacity:dark?0.14:0.09,filter:"blur(60px)",
      pointerEvents:"none"}}/>
    {/* The hand-over, above the banner: it is about the lesson just read, not
        about a question nobody has reached yet. */}
    <div style={{position:"relative"}}>
      <CoachBridge dark={dark} bridge={bridge} answered={sel!==null}/>
      <ChallengeBanner dark={dark} col={col} label={topic} flavour={flavour}/>
    </div>
    {/* The question, in a card of its own, so it is never mistaken for one
        more paragraph of the slide above it. */}
    <div style={{position:"relative",borderRadius:15,padding:"0.95rem 1.1rem",
      border:`1.5px solid ${col}45`,background:dark?"rgba(0,0,0,0.22)":"rgba(255,255,255,0.72)",
      marginBottom:"1rem"}}>
      <AskBlock node={q} col={col} dark={dark}/>
      {/* Pi's read of the question sits BELOW it and INSIDE it, so it never
          comments on a question the reader has not reached. Only before the
          first pick: once the feedback box below has its own Coach reacting
          to the actual answer, keeping this mounted too would just repeat the
          framing. */}
      {/* `coachTip` is what CoachRead renders here, under the ask, so a read
          written for a question is actually shown. */}
      <CoachRead tip={coachTip} dark={dark} col={col} id="oly-mcq"/>
    </div>
    <div style={{position:"relative"}}>
      {hint&&<HintButton hint={hint} dark={dark} accent={col} onOpen={onHintOpen}/>}
    </div>
    <div style={{position:"relative",display:"flex",alignItems:"center",gap:"0.5rem",marginBottom:"0.55rem"}}>
      <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.74rem",fontWeight:800,
        letterSpacing:"0.14em",textTransform:"uppercase",color:pal.ink2}}>
        {ok?"Solved":tried.size>0?"Try another":`Pick one of ${options.length}`}
      </span>
      <span style={{flex:1,height:1,background:pal.bdr}}/>
    </div>
    <div style={{position:"relative",display:"grid",gap:"0.65rem",
      gridTemplateColumns:"repeat(auto-fit,minmax(255px,1fr))"}}>
      {shuffled.map((origIdx,i)=>{
        const opt=options[origIdx]
        const hue=OPT_HUES(dark)[i%4]
        const isCorrect=i===newCorrect
        const isSelected=sel===i
        const isTried=tried.has(i)
        const isRightPick=isSelected&&isCorrect
        const isWrongPick=(isSelected&&!isCorrect)||isTried
        const dimmed=(!ok&&tried.size>0&&!isTried)||(ok&&!isCorrect)
        let bg=dark?"rgba(255,255,255,0.03)":"#fff",brd=`${hue}55`,txt=pal.ink,fw=600,sh="none"
        if(isRightPick){bg=dark?"rgba(45,90,78,0.24)":"rgba(45,90,78,0.1)";brd="#2D5A4E";txt="#2D5A4E";fw=800;sh="0 6px 20px rgba(45,90,78,0.28)"}
        if(isWrongPick){bg=dark?"rgba(163,45,45,0.22)":"rgba(163,45,45,0.08)";brd="#A32D2D";txt="#A32D2D";sh="0 6px 20px rgba(163,45,45,0.22)"}
        return<motion.button key={i} disabled={ok||isTried}
          initial={{opacity:0,y:14,scale:0.97}}
          animate={isWrongPick
            ? {opacity:0.8,y:0,scale:1,x:[0,-7,7,-5,5,0]}
            : {opacity:dimmed?0.55:1,y:0,scale:1,x:0}}
          transition={isWrongPick
            ? {x:{duration:0.42}}
            : {delay:0.06+i*0.07,type:"spring",stiffness:290,damping:22}}
          whileHover={!ok&&!isTried?{y:-3,scale:1.02,boxShadow:`0 10px 24px ${hue}3d`}:{}}
          whileTap={!ok&&!isTried?{scale:0.975}:{}}
          onClick={()=>{
            if(ok||isTried||settledRef.current)return
            setSel(i)
            if(i===newCorrect){
              settledRef.current=true
              playSound("discover")
              setReaction(randomVariant(CORRECT_LINES,correctMsgRef))
              onAnswer?.(true)
            }else{
              setTried(prev=>{const nx=new Set(prev);nx.add(i);return nx})
              playSound("wrong")
              setReaction(randomVariant(OLY_WRONG_LINES,wrongMsgRef))
              onAnswer?.(false)
            }
          }}
          style={{padding:"0.95rem 1.05rem",borderRadius:15,border:`2px solid ${brd}`,textAlign:"left",
            fontSize:"1.18rem",lineHeight:1.4,fontWeight:fw,cursor:(ok||isTried)?"default":"pointer",
            background:bg,color:txt,display:"flex",alignItems:"center",gap:"0.8rem",width:"100%",
            fontFamily:"inherit",boxShadow:sh}}>
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",width:36,height:36,flexShrink:0,
            fontWeight:800,display:"flex",alignItems:"center",justifyContent:"center",borderRadius:12,
            background:isRightPick?"#2D5A4E":isWrongPick?"#A32D2D":`${hue}1f`,
            border:`1.5px solid ${isRightPick?"#2D5A4E":isWrongPick?"#A32D2D":`${hue}80`}`,
            color:(isRightPick||isWrongPick)?"#fff":hue}}>
            {isRightPick?"✓":isWrongPick?"✗":String.fromCharCode(65+i)}
          </span>
          <span style={{minWidth:0}}>{opt}</span>
        </motion.button>
      })}
    </div>
    {sel!==null&&<motion.div initial={{opacity:0,y:ok?-4:4}} animate={{opacity:1,y:0}} transition={{type:ok?"spring":"tween",stiffness:350,duration:0.35}}
      style={{position:"relative",marginTop:"1rem",padding:"1.05rem 1.2rem",borderRadius:14,background:ok?"rgba(45,90,78,0.12)":"rgba(163,45,45,0.1)",border:`2px solid ${ok?"#2D5A4E":"#A32D2D"}`,display:"flex",flexDirection:"column",gap:"0.7rem",boxShadow:ok?"0 6px 22px rgba(45,90,78,0.18)":"0 6px 22px rgba(163,45,45,0.15)"}}>
      <Coach mood={ok?"correct":"wrong"} message={reaction||(ok?"That's it.":"No, not that one.")} size={50} showBubble={true} autoSpeak dark={dark}/>
      <Takeaway dark={dark}>{takeaway}</Takeaway>
      <ExplainPanel dark={dark} col={ok?pal.gold:pal.bronze}>{explanation}</ExplainPanel>
    </motion.div>}
  </div>
}


// Medal stamp: playful QED equivalent for a closed-out olympiad problem
function Medal({dark,label}){
  const pal=P(dark)
  return(
    <motion.div initial={{opacity:0,scale:0.8}} animate={{opacity:1,scale:1}}
      transition={{type:"spring",stiffness:300,damping:18}}
      style={{display:"flex",alignItems:"center",gap:"0.6rem",justifyContent:"flex-end",marginTop:"0.5rem"}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:700,color:pal.ink2}}>{label||"solved"}</div>
      <div style={{width:34,height:34,borderRadius:"50%",background:`radial-gradient(circle at 35% 30%,${pal.gold},${pal.bronze})`,
        display:"flex",alignItems:"center",justifyContent:"center",fontSize:"1rem",
        boxShadow:`0 3px 10px ${pal.gold}55`}}>🏅</div>
    </motion.div>
  )
}

// ── S1: What olympiad mathematics actually is ───────────────────────────
const LOYD_START=[1,2,3,4,5,6,7,8,9,10,11,12,13,15,14,0]
const PUZZLE_SOLVED=[1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,0]

function Oly_S1({next,dark}){
  const pal=P(dark)
  const[guess,setGuess]=useState(null)
  const[revealed,setRevealed]=useState(false)
  const[board,setBoard]=useState(LOYD_START)
  const[moves,setMoves]=useState(0)
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"})},[])
  useEffect(()=>{return piPresence("exploring",8000)},[])

  const blankIdx=board.indexOf(0)
  const TILE=58, GAP=5
  const BW=TILE*4+GAP*3
  function slide(val){
    const idx=board.indexOf(val)
    const r1=Math.floor(idx/4),c1=idx%4, r2=Math.floor(blankIdx/4),c2=blankIdx%4
    if(Math.abs(r1-r2)+Math.abs(c1-c2)!==1)return
    const nb=[...board]
    ;[nb[idx],nb[blankIdx]]=[nb[blankIdx],nb[idx]]
    setBoard(nb)
    setMoves(m=>m+1)
  }
  function resetPuzzle(){setBoard(LOYD_START);setMoves(0)}
  const solved=board.join(",")===PUZZLE_SOLVED.join(",")

  const SPARKS=[
    {icon:"💥",label:"One idea can end the whole problem",col:"gold",
     text:"No grinding through pages of arithmetic. Just a nagging feeling that the loophole is hiding somewhere in this exact spot, and the electric moment when you finally find it."},
    {icon:"🧩",label:"Nobody hands you the method",col:"navy",
     text:"There's no worked example to copy and no chapter to reread. You're inventing the approach as you go, which is exactly what makes cracking one feel earned, not lucky."},
    {icon:"✨",label:"Elegance is the whole point",col:"bronze",
     text:"A three-line proof and a three-page proof of the same fact aren't equally admired. Solvers hunt for the shortest, cleverest path, the one that makes other mathematicians grin."},
    {icon:"🌍",label:"A worldwide, 65-year obsession",col:"gold",
     text:"Right now, in over 100 countries, people are chasing the exact same rush you're about to feel, a tradition that goes back to 1959. (Much more on that later.)"},
  ]

  return <>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <div style={{display:"flex",alignItems:"center",gap:"0.55rem",marginBottom:"0.5rem"}}>
        <div style={{width:"20px",height:"3px",borderRadius:"2px",background:pal.bronze,flexShrink:0}}/>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.84rem",fontWeight:700,
          color:pal.bronze,textTransform:"uppercase",letterSpacing:"0.17em"}}>
          Olympiad Mathematics
        </div>
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.6rem",fontWeight:800,
        color:pal.ink,lineHeight:1.2,letterSpacing:"-0.015em",marginBottom:"0.7rem"}}>
        The mathematics that makes you fall in love with thinking.
      </div>
      {/* The contrast between what ordinary maths asks and what olympiad
          maths asks is two bordered cards, the verdict the slide turns on is
          the hero, and the paragraph about how it feels keeps its own space
          with its load-bearing fragments lifted. */}
      <div style={{display:"flex",gap:"0.55rem",flexWrap:"wrap",marginBottom:"0.9rem"}}>
        {[
          {tag:"Ordinary maths",col:pal.ink2,icon:"📋",
           t:<>Hands you a method and asks you to repeat it, faster and more carefully than the person next to you.</>},
          {tag:"Olympiad maths",col:pal.gold,icon:"🔓",
           t:<>Hands you a claim you have never seen and nothing else. No formula to plug in, no procedure to recall, because the whole point is that <em>there isn't one</em>.</>},
        ].map(({tag,col,icon,t})=>(
          <div key={tag} style={{flex:1,minWidth:230,borderRadius:13,overflow:"hidden",
            border:`2px solid ${col}45`}}>
            <div style={{padding:"0.5rem 0.95rem",background:dark?`${col}18`:`${col}0b`,
              borderBottom:`1px solid ${col}28`,display:"flex",alignItems:"center",gap:"0.5rem",
              fontFamily:"'DM Mono',monospace",fontSize:"0.98rem",fontWeight:800,
              letterSpacing:"0.06em",textTransform:"uppercase",color:col}}>
              <span style={{fontSize:"1.05rem"}}>{icon}</span>{tag}
            </div>
            <div style={{padding:"0.75rem 0.95rem",background:dark?"rgba(0,0,0,0.18)":"#fff",
              fontFamily:"'Fraunces',serif",fontSize:"1.16rem",color:pal.ink,lineHeight:1.7}}>
              {t}
            </div>
          </div>
        ))}
      </div>

      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",fontWeight:700,
        color:pal.ink,lineHeight:1.4,marginBottom:"0.9rem",letterSpacing:"-0.01em"}}>
        You are not being tested on what you{" "}
        <span style={{color:pal.ink2}}>remember</span>. You are being tested on what you{" "}
        <span style={{color:pal.gold}}>notice</span>.
      </div>

      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.18rem",
        color:pal.ink,lineHeight:1.78,marginBottom:"1rem"}}>
        That shift changes everything about how it feels. A proof that takes four lines
        can land like a <strong style={{color:pal.gold}}>magic trick</strong>, the kind that
        makes you laugh, or sit back and think <em>of course, why didn't I see that</em>.
        It's the same jolt a musician gets resolving a chord, or a climber gets finding the one
        handhold nobody else tried. Mathematicians who've spent their whole lives at this still
        call certain proofs <strong style={{color:pal.navy}}>beautiful</strong>, not because
        they're complicated, but because they're{" "}
        <strong style={{color:pal.navy}}>obvious once you see them, and invisible until you
        do</strong>.
      </div>
    </motion.div>

    <div style={{marginBottom:"1.2rem"}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.92rem",fontWeight:800,
        color:pal.ink2,textTransform:"uppercase",letterSpacing:"0.1em",marginBottom:"0.6rem"}}>
        ✦ What makes it special
      </div>
      {SPARKS.map((s,i)=>{
        const c=pal[s.col]
        return <motion.div key={i} initial={{opacity:0,y:10}} animate={{opacity:1,y:0}}
          transition={{delay:0.08*i,duration:0.4}}
          style={{background:dark?`linear-gradient(135deg,${c}18,${c}08)`:`linear-gradient(135deg,${c}12,${c}05)`,
            border:`1.5px solid ${c}38`,borderLeft:`5px solid ${c}`,
            borderRadius:12,padding:"0.85rem 1rem",marginBottom:"0.55rem",
            display:"flex",gap:"0.8rem",alignItems:"flex-start"}}>
          <motion.span animate={{scale:[1,1.15,1]}} transition={{duration:2.4,repeat:Infinity,repeatDelay:1.4,delay:0.3*i}}
            style={{fontSize:"1.4rem",flexShrink:0,lineHeight:1}}>{s.icon}</motion.span>
          <div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.25rem",fontWeight:700,color:c,
              marginBottom:"0.35rem",lineHeight:1.3}}>{s.label}</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.65}}>
              {s.text}
            </div>
          </div>
        </motion.div>
      })}
    </div>

    {/* The claim about what the training is worth leads; the hand-off to the
        puzzle is demoted to support. */}
    <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.42rem",fontWeight:700,color:pal.ink,
      lineHeight:1.5,marginBottom:"0.5rem"}}>
      What it trains, underneath the medals, is an instinct that{" "}
      <span style={{color:pal.gold}}>doesn't switch off when the test ends</span>: the habit of
      hunting for hidden structure inside any hard problem, in any field, for the rest of your life.
    </div>
    <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.18rem",color:pal.ink2,lineHeight:1.75,
      marginBottom:"1rem"}}>
      Nothing shows that instinct better than a puzzle that had an entire country convinced it
      was solvable, for a reward that was never claimed.
    </div>

    <motion.div initial={{opacity:0,y:12}} animate={{opacity:1,y:0}} transition={{delay:0.15}}
      style={{background:dark?`${pal.navy}14`:`${pal.navy}09`,border:`1.5px solid ${pal.navy}35`,
        borderRadius:12,padding:"0.9rem 1.1rem",marginBottom:"1rem"}}>
      {/* The offer, then the board state as two chips, then the question as
          the hero it is. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.18rem",color:pal.ink,lineHeight:1.72,
        marginBottom:"0.7rem"}}>
        In 1880, puzzle-maker Sam Loyd offered <strong style={{color:pal.navy}}>$1,000</strong>,
        a small fortune at the time, to the first person who could take the sliding-tile puzzle
        below and put it back into perfect numerical order.
      </div>
      <div style={{display:"flex",gap:"0.45rem",flexWrap:"wrap",marginBottom:"0.75rem"}}>
        {[
          {icon:"🔀",t:<>Tiles <b style={{color:pal.navy}}>14 and 15</b> are swapped</>},
          {icon:"✅",t:<>Every other tile already sits where it belongs</>},
          {icon:"⇄",t:<>Slide any tile next to the blank square</>},
        ].map(({icon,t},i)=>(
          <span key={i} style={{display:"inline-flex",alignItems:"center",gap:"0.5rem",
            padding:"0.45rem 0.85rem",borderRadius:999,fontFamily:"'Fraunces',serif",
            fontSize:"1.1rem",color:pal.ink,lineHeight:1.4,
            border:`1.5px solid ${pal.navy}45`,background:dark?"rgba(0,0,0,0.2)":"#fff"}}>
            <span style={{fontSize:"1.05rem",flexShrink:0}}>{icon}</span>{t}
          </span>
        ))}
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.6rem",fontWeight:800,
        color:pal.navy,lineHeight:1.35}}>
        Can you win the prize?
      </div>
    </motion.div>

    {guess===null&&<motion.div initial={{opacity:0}} animate={{opacity:1}} style={{display:"flex",gap:"0.7rem",marginBottom:"1rem"}}>
      <motion.button whileHover={{y:-2}} whileTap={{scale:0.97}} onClick={()=>setGuess(true)}
        style={{flex:1,padding:"0.75rem",background:pal.card,border:`2px solid ${pal.bdr}`,borderRadius:10,
          color:pal.ink,fontFamily:"'DM Mono',monospace",fontWeight:700,cursor:"pointer"}}>Yes, I can solve it</motion.button>
      <motion.button whileHover={{y:-2}} whileTap={{scale:0.97}} onClick={()=>setGuess(false)}
        style={{flex:1,padding:"0.75rem",background:pal.card,border:`2px solid ${pal.bdr}`,borderRadius:10,
          color:pal.ink,fontFamily:"'DM Mono',monospace",fontWeight:700,cursor:"pointer"}}>No, it's impossible</motion.button>
    </motion.div>}

    {guess!==null&&<>
      <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
        style={{fontFamily:"'Fraunces',serif",fontSize:"1.18rem",color:pal.ink2,lineHeight:1.65,
          marginBottom:"0.9rem",fontStyle:"italic"}}>
        {guess?"Take your time. Slide a few tiles before you call it. Thousands of people in 1880 were exactly this confident.":
          "Right, and instinct is not proof. Slide a few tiles anyway, then read the one idea that settles it for good."}
      </motion.div>

      <div style={{display:"flex",flexDirection:"column",alignItems:"center",marginBottom:"0.9rem"}}>
        <div style={{borderRadius:14,overflow:"hidden",padding:12,
          background:dark?"#0f0d0a":"#fdfbf7",
          boxShadow:dark?"0 8px 32px rgba(0,0,0,0.5)":"0 8px 28px rgba(0,0,0,0.12)"}}>
          <div style={{position:"relative",width:BW,height:BW}}>
            {board.map((val,idx)=>{
              if(val===0)return null
              const r=Math.floor(idx/4),c=idx%4
              const home=val-1, hr=Math.floor(home/4), hc=home%4
              const inPlace=idx===home
              // Until the first move, the tiles that CAN move, the ones
              // orthogonally next to the blank, breathe a soft halo, so the
              // rule of the puzzle is visible rather than only written.
              const br=Math.floor(blankIdx/4), bc=blankIdx%4
              const movable=moves===0&&Math.abs(r-br)+Math.abs(c-bc)===1
              return <motion.div key={val} layout
                transition={{type:"spring",stiffness:500,damping:32,
                  boxShadow:{duration:1.9,repeat:Infinity,ease:"easeInOut"}}}
                animate={movable?{boxShadow:[`0 2px 6px rgba(0,0,0,0.25)`,`0 0 0 7px ${pal.gold}44`,`0 2px 6px rgba(0,0,0,0.25)`]}:{}}
                whileHover={{scale:1.08,boxShadow:"0 4px 12px rgba(0,0,0,0.35)"}}
                whileTap={{scale:0.92}}
                onClick={()=>slide(val)}
                style={{position:"absolute",width:TILE,height:TILE,
                  top:r*(TILE+GAP),left:c*(TILE+GAP),
                  display:"flex",alignItems:"center",justifyContent:"center",
                  borderRadius:8,cursor:"pointer",userSelect:"none",
                  background:solved?pal.gold:(inPlace?(dark?`${pal.gold}30`:`${pal.gold}22`):pal.navy),
                  color:solved?"#fff":(inPlace?pal.gold:"#fff"),
                  border:inPlace&&!solved?`2px solid ${pal.gold}`:"none",
                  fontFamily:"'DM Mono',monospace",fontWeight:700,fontSize:"1.15rem",
                  boxShadow:"0 2px 6px rgba(0,0,0,0.25)"}}>
                {val}
              </motion.div>
            })}
          </div>
        </div>
        {/* This two word pill repeats the written affordance in the card
            above right where the hand is, and disappears the moment the first
            tile moves. */}
        {moves===0&&<motion.div initial={{opacity:0}} animate={{opacity:1}}
          style={{display:"inline-flex",alignItems:"center",gap:"0.5rem",marginTop:"0.7rem",
            fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:800,
            letterSpacing:"0.08em",textTransform:"uppercase",color:pal.navy,
            background:dark?`${pal.navy}22`:`${pal.navy}12`,border:`1.5px solid ${pal.navy}`,
            borderRadius:20,padding:"0.4rem 0.95rem"}}>
          <motion.span animate={{x:[0,5,0]}} transition={{duration:1.5,repeat:Infinity,ease:"easeInOut"}}
            style={{display:"inline-block"}}>⇄</motion.span>
          Slide a tile
        </motion.div>}
        <div style={{display:"flex",gap:"0.7rem",alignItems:"center",marginTop:"0.7rem"}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",fontWeight:700,color:pal.ink2}}>
            {moves} move{moves===1?"":"s"}
          </div>
          <motion.button whileHover={{y:-1}} whileTap={{scale:0.97}} onClick={resetPuzzle}
            style={{padding:"0.4rem 0.8rem",background:"none",border:`1.5px solid ${pal.bdr}`,
              borderRadius:8,color:pal.ink2,fontFamily:"'DM Mono',monospace",fontSize:"0.92rem",
              cursor:"pointer"}}>↺ Reset to 1880</motion.button>
        </div>
      </div>

      {!revealed&&<motion.button whileHover={{y:-2}} whileTap={{scale:0.97}} onClick={()=>{setRevealed(true);coachSay?.("thinking","One fact, and this puzzle closes for good.")}}
        style={{width:"100%",padding:"0.8rem",background:pal.navy,border:"none",borderRadius:10,
          color:"#fff",fontFamily:"'DM Mono',monospace",fontWeight:700,cursor:"pointer",marginBottom:"1rem"}}>
        Reveal why it's impossible →
      </motion.button>}

      {/* Each of these two term cards says what it counts and which slides
          move it, so the panel names TWO different quantities rather than one
          thing twice, and "two clocks, one rhythm" is readable before the
          argument below leans on it. */}
      {revealed&&<Insight dark={dark} col={pal.navy} title="Two clocks, one rhythm"
        terms={[
          {sym:"blank's row",desc:"which row the empty square sits in, odd or even. A sideways slide leaves it alone; an up-or-down slide flips it.",accent:pal.gold},
          {sym:"tile order",desc:"how many pairs of tiles sit in the wrong order, odd or even. Flipped by exactly the same slides, and by no others.",accent:pal.bronze},
        ]}>
        <div style={{background:dark?`${pal.gold}12`:`${pal.gold}0a`,borderRadius:10,
          padding:"0.8rem 1rem",marginBottom:"1.05rem",fontStyle:"italic",color:pal.ink2}}>
          Because the blank always comes home to the bottom row, its parity has to match where
          it started, and since the two clocks move together,{" "}
          <strong style={{color:pal.navy,fontStyle:"normal"}}>the tile order's parity is forced
          to match too</strong>.
        </div>
        At the start, tiles 14 and 15 are swapped, a single pair out of order, an{" "}
        <strong style={{color:pal.gold}}>odd</strong> count. The solved arrangement has zero
        pairs out of order, <strong style={{color:pal.navy}}>even</strong>. Odd can never
        become even, not in one move, not in a million.{" "}
        <strong style={{color:pal.navy}}>Loyd's $1,000 was never claimed, and it never could
        be. ∎</strong>
        <br/><br/>
        This is your first taste of a move that resurfaces constantly in olympiad mathematics:
        find something that provably can't change while everything else is in motion, an{" "}
        <strong style={{color:pal.gold}}>invariant</strong>, and let that fixed point do the
        proving for you, instantly, for every possible case, without checking a single one by
        hand. You'll meet its cousins throughout this module, and get to build one yourself in
        the final capstone.
      </Insight>}
    </>}

    <SlideVerdict dark={dark}/>
    {revealed&&<Next dark={dark} onClick={next}/>}
  </>
}

const AREAS=[
  {key:"algebra",name:"Algebra",icon:"𝑓(𝑥)",col:"gold",
   hook:"Squeeze it. Don't solve it.",
   blurb:"School algebra isolates x. Olympiad algebra bounds it, compares it, and forces equality between expressions that look nothing alike, using a small toolkit that reappears everywhere you look.",
   chips:["AM–GM","Cauchy–Schwarz","Functional Equations"],
   teaser:"For any three positive numbers a, b, and c: a²+b²+c² can never be smaller than ab+bc+ca. However you pick them (try it in your head), the inequality always holds. Why should that be forced?"},
  {key:"geometry",name:"Geometry",icon:"△",col:"navy",
   hook:"One diagram, ninety degrees of certainty.",
   blurb:"Almost no coordinates, almost no trigonometry, just angle-chasing around circles, triangles, and quadrilaterals, link by link, until the thing you're asked to prove turns out to have been forced all along.",
   chips:["Angle-Chasing","Inscribed Angle Theorem","Thales' Theorem"],
   teaser:"Draw a circle and pick a diameter, a straight line through the center, touching both edges. Pick any third point elsewhere on the circle and connect it to both ends of the diameter. However you chose that point, the angle you get is always exactly a right angle."},
  {key:"numbertheory",name:"Number Theory",icon:"ℤ",col:"bronze",
   hook:"The 2,300-year-old branch.",
   blurb:"Questions about whole numbers, remainders, and divisibility, reasoned out with modular arithmetic until a claim about infinitely many integers collapses into a small, exhaustible handful of cases.",
   chips:["Modular Arithmetic","Euclid's Proof","Divisibility"],
   teaser:"There is no largest prime number. However far you count, one more is always waiting beyond the last one you've found, a fact Euclid proved in a few lines, over two thousand years ago."},
  {key:"combinatorics",name:"Combinatorics",icon:"⚄",col:"gold",
   hook:"Counting your way to certainty.",
   blurb:"No calculus, often no formulas at all, just structure, and two signature moves that turn an overwhelming space of possibilities into a single guaranteed, checkable fact.",
   chips:["Pigeonhole","Invariants","Extremal Principle"],
   teaser:"Invite any six people to a party. However their friendships happen to fall, who knows whom, who's a stranger to whom; you can always find three of them who are either all mutual friends, or all complete strangers to one another. Every single time, no matter what."},
]

// ── S2: The four pillars, a map of the territory ─────────────────────────
function Oly_S2({next,dark}){
  const pal=P(dark)
  const[open,setOpen]=useState(null)
  const[ans,setAns]=useState(null)
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"})},[])
  useEffect(()=>{return piPresence("exploring",8000)},[])

  return <>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <div style={{display:"flex",alignItems:"center",gap:"0.55rem",marginBottom:"0.5rem"}}>
        <div style={{width:"20px",height:"3px",borderRadius:"2px",background:pal.bronze,flexShrink:0}}/>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.84rem",fontWeight:700,
          color:pal.bronze,textTransform:"uppercase",letterSpacing:"0.17em"}}>
          The Map
        </div>
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.5rem",fontWeight:800,
        color:pal.ink,lineHeight:1.2,letterSpacing:"-0.015em",marginBottom:"0.7rem"}}>
        Every problem lives in one of four countries.
      </div>
      {/* The four names that are the entire point of the slide are four
          objects, colour matched to the cards below, and the instruction sits
          under them as a support line. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.18rem",
        color:pal.ink,lineHeight:1.78,marginBottom:"0.7rem"}}>
        Thousands of olympiad problems exist, on every subject imaginable, but almost all of them
        sort into just <strong style={{color:pal.navy}}>four territories</strong>. Every major
        competition, the IMO included, draws from all four, year after year.
      </div>
      <div style={{display:"flex",gap:"0.45rem",flexWrap:"wrap",marginBottom:"0.7rem"}}>
        {AREAS.map(a=>{
          const c=pal[a.col]
          return <span key={a.key} style={{display:"inline-flex",alignItems:"center",gap:"0.5rem",
            padding:"0.45rem 0.9rem",borderRadius:999,fontFamily:"'DM Mono',monospace",
            fontSize:"1.08rem",fontWeight:800,color:c,
            border:`1.5px solid ${c}`,background:dark?`${c}16`:`${c}0b`}}>
            <span style={{fontSize:"1.05rem"}}>{a.icon}</span>{a.name}
          </span>
        })}
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.16rem",
        color:pal.ink2,lineHeight:1.7,marginBottom:"1rem"}}>
        Tap one. Each opens with a real claim, not a definition.
      </div>
    </motion.div>

    <div style={{display:"flex",flexDirection:"column",gap:"0.6rem",marginBottom:"1.1rem"}}>
      {AREAS.map(a=>{
        const c=pal[a.col]
        const isOpen=open===a.key
        return <motion.div key={a.key} layout style={{borderRadius:14,overflow:"hidden",
          border:`1.5px solid ${isOpen?c+"70":pal.bdr}`,
          boxShadow:isOpen?`0 8px 24px ${c}28`:"none"}}>
          <motion.button whileHover={{opacity:0.92}} whileTap={{scale:0.995}} onClick={()=>setOpen(isOpen?null:a.key)}
            style={{width:"100%",textAlign:"left",padding:"0.85rem 1.05rem",
              background:isOpen?(dark?`linear-gradient(135deg,${c}22,${c}0c)`:`linear-gradient(135deg,${c}18,${c}08)`):pal.card,
              border:"none",cursor:"pointer",display:"flex",alignItems:"center",gap:"0.9rem"}}>
            <motion.div animate={isOpen?{rotate:[0,-8,8,-4,0],scale:1.08}:{rotate:0,scale:1}}
              transition={{duration:0.5}}
              style={{width:42,height:42,borderRadius:11,flexShrink:0,
                background:`radial-gradient(circle at 32% 28%,${c},${c}99)`,
                display:"flex",alignItems:"center",justifyContent:"center",fontFamily:"'DM Mono',monospace",
                fontSize:"1.1rem",fontWeight:700,color:"#fff",boxShadow:`0 3px 10px ${c}55`}}>{a.icon}</motion.div>
            <div style={{flex:1,minWidth:0}}>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,color:pal.ink}}>{a.name}</div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:700,
                color:isOpen?c:pal.ink2,marginTop:"0.2rem",transition:"color 0.2s"}}>
                {a.hook}
              </div>
            </div>
            <motion.div animate={{rotate:isOpen?180:0}} style={{fontSize:"1rem",color:c,flexShrink:0,fontWeight:700}}>▾</motion.div>
          </motion.button>
          {isOpen&&<motion.div initial={{opacity:0,height:0}} animate={{opacity:1,height:"auto"}}
            transition={{duration:0.25}} style={{padding:"0 1.05rem 1.1rem"}}>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.7,marginBottom:"0.75rem"}}>
              {a.blurb}
            </div>
            <div style={{display:"flex",flexWrap:"wrap",gap:"0.5rem",marginBottom:"0.85rem"}}>
              {a.chips.map((chip,ci)=>(
                <motion.span key={chip} initial={{opacity:0,scale:0.8}} animate={{opacity:1,scale:1}}
                  transition={{delay:0.06*ci,type:"spring",stiffness:400,damping:20}}
                  style={{fontFamily:"'DM Mono',monospace",fontSize:"0.92rem",fontWeight:700,color:"#fff",
                    background:c,borderRadius:999,padding:"0.38rem 0.95rem",letterSpacing:"0.02em"}}>
                  {chip}
                </motion.span>
              ))}
            </div>
            <motion.div initial={{opacity:0,scale:0.96,y:6}} animate={{opacity:1,scale:1,y:0}} transition={{delay:0.15,type:"spring",stiffness:280,damping:22}}
              style={{background:dark?`linear-gradient(135deg,${c}30,${c}0c)`:`linear-gradient(135deg,${c}22,${c}09)`,
                border:`2px solid ${c}55`,borderLeft:`5px solid ${c}`,borderRadius:14,padding:"1rem 1.15rem",
                boxShadow:dark?`0 6px 20px ${c}25`:`0 6px 18px ${c}1c`}}>
              <div style={{display:"flex",alignItems:"center",gap:"0.5rem",marginBottom:"0.5rem"}}>
                <motion.span animate={{rotate:[0,15,-10,0],scale:[1,1.25,1]}}
                  transition={{duration:2.2,repeat:Infinity,repeatDelay:1.2}}
                  style={{fontSize:"1.15rem",display:"inline-block"}}>★</motion.span>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",fontWeight:800,color:c,
                  textTransform:"uppercase",letterSpacing:"0.1em"}}>A taste of the problem</div>
              </div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.7,fontWeight:500}}>
                {a.teaser}
              </div>
            </motion.div>
          </motion.div>}
        </motion.div>
      })}
    </div>

    <motion.div initial={{opacity:0,y:10}} animate={{opacity:1,y:0}}
      style={{background:dark?`${pal.navy}14`:`${pal.navy}09`,border:`1.5px solid ${pal.navy}35`,
        borderRadius:12,padding:"0.9rem 1.1rem",marginBottom:"1rem"}}>
      {/* Five techniques, each paired with its territory, as a row each,
          colour matched to the territory card above rather than buried in one
          sentence. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.35rem",fontWeight:700,
        color:pal.ink,lineHeight:1.5,marginBottom:"0.75rem"}}>
        A handful of ideas recur so often they become a{" "}
        <span style={{color:pal.navy}}>shared vocabulary</span> among competitors, whichever
        country the problem belongs to.
      </div>
      <div style={{display:"flex",flexDirection:"column",gap:"0.4rem",marginBottom:"0.8rem"}}>
        {[
          {tool:"Pigeonhole, invariants",where:"combinatorics",col:pal.gold},
          {tool:"Modular arithmetic",where:"number theory",col:pal.bronze},
          {tool:"AM–GM, Cauchy–Schwarz",where:"algebra",col:pal.gold},
          {tool:"The inscribed angle theorem",where:"geometry",col:pal.navy},
        ].map(({tool,where,col},i)=>(
          <motion.div key={i} initial={{opacity:0,x:-8}} animate={{opacity:1,x:0}}
            transition={{delay:0.06*i,duration:0.35}}
            style={{display:"flex",gap:"0.7rem",alignItems:"center",flexWrap:"wrap",
              padding:"0.5rem 0.9rem",borderRadius:10,
              border:`1.5px solid ${col}45`,background:dark?`${col}0d`:`${col}07`}}>
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.14rem",fontWeight:800,
              color:col,flex:1,minWidth:190}}>{tool}</span>
            <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.12rem",color:pal.ink2,
              fontStyle:"italic"}}>in {where}</span>
          </motion.div>
        ))}
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.18rem",color:pal.ink,lineHeight:1.75}}>
        Learn <strong style={{color:pal.navy}}>those few well</strong> and you can already make a
        dent in problems from all four countries. The next few slides give you a taste of each.
      </div>
    </motion.div>

    {/* The prompt leads with the claim as its own object and asks its
        question on a separate emphasised line, the topic pill names what is
        being tested rather than defaulting to "Check the idea", Pi opens with
        the actual sorting rule, and the explanation carries the one line
        worth taking forward. */}
    {/* `flavour` and `bridge`: the map and the shared toolkit have just been
        handed over, so the honest kind of moment this is, is "put it to
        work", filing one real claim under one of the four headings.
        `onAnswer` below records only a correct pick. The progress gate is
        `ans!==null`, so storing `false` on a wrong pick would unlock the
        forward button and let the slide be left unsolved. The question itself
        still never locks on a wrong pick, so the retry is unaffected. */}
    <MCQ dark={dark}
      topic="Sorting a problem"
      flavour="work"
      bridge="Pigeonhole is filed under combinatorics and settles number-theory problems all day. So the machinery a problem calls for cannot be what decides where it belongs."
      accent={pal.bronze}
      coachTip="Vocabulary travels too: infinity and factoring turn up in all four territories. What stays put is the kind of object the claim is about."
      q={<>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.75rem",fontWeight:800,
          color:pal.bronze,lineHeight:1.3,marginBottom:"0.5rem",letterSpacing:"-0.01em"}}>
          Infinitely many prime numbers exist.
        </div>
        <div style={{fontSize:"1.3rem",fontWeight:700,color:pal.ink,lineHeight:1.5}}>
          Which of the four territories does this claim{" "}
          <span style={{color:pal.bronze}}>belong to</span>, and on what grounds?
        </div>
      </>}
      options={["Number theory: purely a statement about whole numbers and divisibility.",
                "Combinatorics: it involves an infinite collection.",
                "Algebra: primes come from factoring."]}
      correct={0}
      explanation={<>
        <ExFacts dark={dark} accent={pal.bronze} items={[
          { term:"Whole numbers", does:"The real tell", note:"integers, and which of them divide which, which is what number theory is" },
          { term:"Infinite", does:"Not combinatorics", note:"the claim never counts or arranges anything" },
          { term:"Factoring", does:"Not algebra here", note:"it turns up as a property of integers, not as something you do to an expression" },
        ]}/>
        <div style={{marginTop:"0.8rem"}}>
          Euclid settled it by assuming there are finitely many, multiplying the lot together,
          adding 1, and showing the result demands a prime that was not on the list. One of the{" "}
          <strong>oldest surviving arguments</strong> in all of mathematics, and it still fits
          in a sentence.
        </div>
      </>}
      takeaway={<>Sort a problem by the objects it talks about, never by the words that happen to appear in it. "Infinite" and "factor" show up in all four territories, whole numbers and divisibility only in one.</>}
      onAnswer={v=>{if(v)setAns(true);coachSay?.(v?"correct":"wrong",v?"Whole numbers and divisibility, nothing else. That is the tell every time.":"No. Strip it back and this one is whole numbers and divisibility, nothing else.")}}
    />

    <SlideVerdict dark={dark}/>
    {ans!==null&&<Next dark={dark} onClick={next}/>}
  </>
}

// ── S3: Algebra, a taste ──────────────────────────────────────────────────
// The two playgrounds in this slide share only the pointer maths below:
// turning a touch into a fraction of a track is mechanics, not teaching, and
// writing it out twice would be the duplication that actually costs
// something. Neither playground asks for a typed number.
function useDragFraction(onFrac,onGrab){
  const ref=useRef(null)
  const apply=(clientX)=>{
    const el=ref.current
    if(!el)return
    const r=el.getBoundingClientRect()
    if(!r.width)return
    onFrac(Math.max(0,Math.min(1,(clientX-r.left)/r.width)))
  }
  const release=e=>{try{e.currentTarget.releasePointerCapture(e.pointerId)}catch{}}
  // A captured pointer keeps delivering moves after it wanders off the
  // element, which is what lets a drag survive a shaky thumb. `buttons & 1`
  // is set for a mouse held down and for a finger in contact, and clear for a
  // hover, so the one test covers both and no separate "is dragging" flag is
  // needed.
  return{ref,bind:{
    onPointerDown:e=>{try{e.currentTarget.setPointerCapture(e.pointerId)}catch{};onGrab?.();apply(e.clientX)},
    onPointerMove:e=>{if(e.buttons&1)apply(e.clientX)},
    onPointerUp:release,
    onPointerCancel:release,
  }}
}

// The geometry of S3's two playgrounds, at module scope because none of it
// depends on state: the profile of a×b across every cut of 10 is the same
// 61-point curve on every render, and building it inside the component would
// rebuild it on every frame of a drag.
const S3_SUM=10
const S3_PEAK=(S3_SUM/2)*(S3_SUM/2)
const S3_PX0=12, S3_PX1=308, S3_PY0=16, S3_PY1=94
const s3px=a=>S3_PX0+(a/S3_SUM)*(S3_PX1-S3_PX0)
const s3py=p=>S3_PY1-(p/S3_PEAK)*(S3_PY1-S3_PY0)
const S3_PROFILE=Array.from({length:61},(_,i)=>{
  const a=(i/60)*S3_SUM
  return`${i?"L":"M"}${s3px(a).toFixed(1)} ${s3py(a*(S3_SUM-a)).toFixed(1)}`
}).join(" ")
// The disguise playground: x runs from 0.4 to 5.2 along a logarithmic track,
// so x and 1/x sit the same distance either side of 1 and the rectangle can
// never outgrow its frame. 52·5.2 ≈ 270 wide and 52/0.4 = 130 tall both fit
// inside the 320×196 viewBox, and the range is deliberately lopsided so that
// x = 1 is NOT the middle of the track and the answer cannot be found by
// aiming at the centre.
const S3_BU0=Math.log10(0.4), S3_BU1=Math.log10(5.2)
const S3_BS=52, S3_BX=14, S3_BY=156


// A single, fully-presented explanation card: light, orderly, a colored
// spine down the left edge instead of a dark header block. Everything is
// visible at once: no clicking through steps, no quiz, nothing to get wrong.
function Insight({dark,col,title,terms,children}){
  const pal=P(dark)
  const c=col||pal.navy
  return <motion.div initial={{opacity:0,y:12}} animate={{opacity:1,y:0}} transition={{duration:0.4}}
    style={{borderRadius:14,marginBottom:"1.3rem",background:pal.card,
      border:`1.5px solid ${c}38`,borderLeft:`5px solid ${c}`,
      boxShadow:dark?"0 4px 22px rgba(0,0,0,0.35)":"0 4px 18px rgba(0,0,0,0.07)",
      padding:"1.35rem 1.5rem"}}>
    {title&&<div style={{fontFamily:"'Fraunces',serif",fontSize:"1.42rem",fontWeight:700,
      color:c,lineHeight:1.3,marginBottom:terms?"1rem":"0.8rem"}}>{title}</div>}
    {terms&&<div style={{display:"flex",gap:"1.8rem",flexWrap:"wrap",
      marginBottom:"1.05rem",paddingBottom:"1.05rem",borderBottom:`1px solid ${c}25`}}>
      {terms.map(({sym,desc,accent})=>(
        <div key={sym} style={{maxWidth:230}}>
          <div style={{display:"flex",alignItems:"center",gap:"0.45rem",marginBottom:"0.3rem"}}>
            {accent&&<span style={{width:9,height:9,borderRadius:"50%",background:accent,flexShrink:0}}/>}
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.35rem",color:pal.ink,fontWeight:800}}>{sym}</span>
          </div>
          {/* A term's description is the definition of the object named above
              it, which is substance, not a caption. */}
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.16rem",
            color:pal.ink2,lineHeight:1.6}}>{desc}</div>
        </div>
      ))}
    </div>}
    <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
      color:pal.ink,lineHeight:1.95}}>
      {children}
    </div>
  </motion.div>
}

function Oly_S3({next,dark}){
  const pal=P(dark)
  const SUM=S3_SUM
  // ── The split: a claim you place, then have to defend ─────────────────────
  // The cut is dragged and the product is HIDDEN while it is being placed, so
  // neither the ceiling nor its value is handed over before the first move. A
  // second, separate question asks what the product does across every OTHER
  // cut, which is the part a reader can get wrong for a reason worth having.
  // Committing reveals the whole profile at once and scores the call against
  // it.
  const[cut,setCut]=useState(3.2)
  const[belief,setBelief]=useState(null)
  const[claimed,setClaimed]=useState(null)
  const[grabbed,setGrabbed]=useState(false)
  const split=useDragFraction(
    f=>setCut(Math.round((0.4+f*(SUM-0.8))*20)/20),
    ()=>setGrabbed(true))
  // ── The disguise: one call, then a hunt that has to fail ──────────────────
  // A fixed-area rectangle, dragged, because the two playgrounds teach
  // different things: the bar above is about a ceiling that cannot be beaten,
  // and this one is about how a bound BEHAVES as the numbers move, which can
  // only be read off a thing that moves. The invariant, x·1/x = 1, an area
  // that never changes, is what you see; the sum, drawn as the two sides laid
  // end to end, is what moves. The call is taken before the handle is handed
  // over, and it asks for the inference the bar deliberately does not make
  // for you: a pinned sum caps the product, so what does a pinned product do
  // to the sum?
  const[bCall,setBCall]=useState(null)
  const[bx,setBx]=useState(2.6)
  const[bLow,setBLow]=useState(null)
  const[bGrabs,setBGrabs]=useState(0)
  const[bFound,setBFound]=useState(false)
  const bFoundRef=useRef(false)
  const bDrag=useDragFraction(f=>{
    let x=Math.pow(10,S3_BU0+f*(S3_BU1-S3_BU0))
    // A small magnet at x = 1. The floor is reached at a single point, and a
    // point you can only land on within a pixel is a dexterity test, not a
    // mathematical one.
    if(Math.abs(x-1)<0.08)x=1
    const s=x+1/x
    setBx(x)
    setBLow(l=>l===null?s:Math.min(l,s))
    if(x===1&&!bFoundRef.current){
      bFoundRef.current=true
      setBFound(true)
      playSound("discover")
      coachSay?.("correct","Two exactly, and the only place it happens is where the rectangle turns into a square.")
    }
  },()=>setBGrabs(n=>n+1))
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"})},[])
  useEffect(()=>{return piPresence("exploring",8000)},[])

  const product=cut*(SUM-cut)
  const claimProduct=claimed===null?null:claimed*(SUM-claimed)
  const claimNear=claimed!==null&&Math.abs(claimed-SUM/2)<0.3
  const bFrac=(Math.log10(bx)-S3_BU0)/(S3_BU1-S3_BU0)
  const bSum=bx+1/bx
  function commitSplit(){
    if(belief===null)return
    setClaimed(cut)
    playSound("discover")
    coachSay?.(belief==="capped"?"correct":"thinking",
      belief==="capped"
        ? "Your call held. Twenty-five is the whole of what a sum of ten has to give, and that ceiling has a name."
        : "The curve has a top, and the sum you were handed put it there before you chose anything. That ceiling has a name.")
  }

  return <>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <div style={{display:"flex",alignItems:"center",gap:"0.55rem",marginBottom:"0.5rem"}}>
        <div style={{width:"20px",height:"3px",borderRadius:"2px",background:pal.bronze,flexShrink:0}}/>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.84rem",fontWeight:700,
          color:pal.bronze,textTransform:"uppercase",letterSpacing:"0.17em"}}>
          Area 1 of 4 · Algebra
        </div>
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.5rem",fontWeight:800,
        color:pal.ink,lineHeight:1.2,letterSpacing:"-0.015em",marginBottom:"0.7rem"}}>
        Fixed sum, greedy product.
      </div>
      {/* The rule of the game, which is what the reader has to hold in their
          head to play, leads; the aside about olympiad problems sits under it
          as support. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:700,
        color:pal.ink,lineHeight:1.45,marginBottom:"0.5rem"}}>
        Cut any positive number into two pieces.{" "}
        <span style={{color:pal.gold}}>Multiply the pieces together.</span> That's the entire game.
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.18rem",
        color:pal.ink,lineHeight:1.78,marginBottom:"1.5rem"}}>
        A version of it is hiding inside a{" "}
        <strong style={{color:pal.navy}}>surprising share</strong> of the hardest-looking olympiad
        algebra problems, including plenty that never mention a split at all. Play it first. The
        why can wait.
      </div>
    </motion.div>

    <div style={{marginBottom:"2rem"}}>
      <div style={{display:"flex",alignItems:"center",gap:"0.7rem",marginBottom:"0.9rem"}}>
        <div style={{width:5,height:30,borderRadius:3,background:pal.bronze,flexShrink:0}}/>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:700,color:pal.ink}}>
          Put the cut where it pays
        </div>
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.18rem",color:pal.ink,lineHeight:1.85,marginBottom:"1rem"}}>
        Drag the cut along the bar. Left piece <strong style={{color:pal.navy}}>a</strong>, right
        piece <strong style={{color:pal.gold}}>b</strong>, and whatever you do they add to 10. The
        product stays <strong style={{color:pal.bronze}}>covered up</strong> while you choose, so
        where you leave the cut is a claim rather than a reading.
      </div>
      {!grabbed&&<span style={{display:"inline-flex",alignItems:"center",gap:"0.45rem",
        fontFamily:"'DM Mono',monospace",fontSize:"0.92rem",fontWeight:800,
        letterSpacing:"0.08em",textTransform:"uppercase",color:pal.navy,
        background:dark?`${pal.navy}22`:`${pal.navy}12`,border:`1.5px solid ${pal.navy}`,
        borderRadius:20,padding:"0.35rem 0.85rem",marginBottom:"0.8rem"}}>
        <motion.span animate={{x:[0,4,0]}} transition={{duration:1.5,repeat:Infinity,ease:"easeInOut"}}
          style={{display:"inline-block"}}>▸</motion.span>
        Drag the cut
      </span>}
      <div ref={split.ref} {...split.bind}
        style={{position:"relative",height:46,borderRadius:12,marginBottom:"0.75rem",
          border:`1.5px solid ${pal.bdr}`,background:pal.bg2,cursor:"ew-resize",
          touchAction:"none",userSelect:"none",
          boxShadow:dark?"0 4px 14px rgba(0,0,0,0.3)":"0 4px 12px rgba(0,0,0,0.08)"}}>
        <div style={{position:"absolute",inset:0,borderRadius:11,overflow:"hidden",display:"flex"}}>
          <div style={{width:`${(cut/SUM)*100}%`,background:pal.navy,flexShrink:0}}/>
          <div style={{flex:1,background:pal.gold}}/>
        </div>
        <div style={{position:"absolute",top:-6,bottom:-6,left:`${(cut/SUM)*100}%`,width:15,
          transform:"translateX(-7.5px)",borderRadius:8,background:pal.card,
          border:`2.5px solid ${pal.ink}`,pointerEvents:"none",
          boxShadow:dark?"0 2px 10px rgba(0,0,0,0.55)":"0 2px 8px rgba(0,0,0,0.25)"}}/>
      </div>
      <div style={{display:"flex",gap:"1.15rem",flexWrap:"wrap",alignItems:"baseline",
        marginBottom:"1.1rem",fontFamily:"'DM Mono',monospace",fontSize:"1.15rem",fontWeight:800}}>
        <span style={{color:pal.navy}}>a = {cut.toFixed(2)}</span>
        <span style={{color:pal.gold}}>b = {(SUM-cut).toFixed(2)}</span>
        {claimed===null
          ? <span style={{color:pal.bronze}}>a × b = ▨▨▨</span>
          : <span style={{color:product>=S3_PEAK-0.005?pal.gold:pal.ink,
              textShadow:product>=S3_PEAK-0.005?`0 0 20px ${pal.gold}75`:"none"}}>
              a × b = {product.toFixed(2)}
            </span>}
      </div>

      {claimed===null?(
        <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}
          style={{borderRadius:15,padding:"1.1rem 1.25rem",
            border:`2px solid ${pal.gold}55`,background:dark?`${pal.gold}14`:`${pal.gold}0a`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",fontWeight:800,
            letterSpacing:"0.12em",textTransform:"uppercase",color:pal.gold,marginBottom:"0.45rem"}}>
            Say it before you see it
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,color:pal.ink,
            lineHeight:1.5,marginBottom:"0.85rem"}}>
            Where you left the cut is your claim for the best a 10 can be made to do. Now the
            separate question, about all the cuts you did not take:{" "}
            <span style={{color:pal.gold}}>what does the product do across the rest of the bar?</span>
          </div>
          <div style={{display:"grid",gap:"0.55rem",gridTemplateColumns:"repeat(auto-fit,minmax(210px,1fr))",
            marginBottom:"1rem"}}>
            {[
              {k:"flat",t:"Not much. Every cut of 10 lands on roughly the same product."},
              {k:"capped",t:"It rises to a best cut and stops. The sum 10 alone decides how high it ever gets."},
              {k:"nolimit",t:"It keeps climbing the more lopsided the cut gets. Nothing caps it."},
            ].map(({k,t},i)=>{
              const hue=OPT_HUES(dark)[i%4]
              const on=belief===k
              return<motion.button key={k} whileHover={{y:-3,scale:1.02,boxShadow:`0 10px 24px ${hue}3d`}}
                whileTap={{scale:0.975}} onClick={()=>setBelief(k)}
                initial={{opacity:0,y:12}} animate={{opacity:1,y:0}}
                transition={{delay:0.06+i*0.07,type:"spring",stiffness:290,damping:22}}
                style={{padding:"0.85rem 1rem",borderRadius:13,
                  border:`2px solid ${on?hue:`${hue}55`}`,
                  background:on?(dark?`${hue}26`:`${hue}14`):(dark?"rgba(255,255,255,0.03)":"#fff"),
                  color:pal.ink,textAlign:"left",fontFamily:"inherit",fontSize:"1.14rem",
                  lineHeight:1.4,fontWeight:on?800:600,cursor:"pointer",
                  display:"flex",alignItems:"center",gap:"0.75rem"}}>
                <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",width:32,height:32,
                  flexShrink:0,fontWeight:800,display:"flex",alignItems:"center",justifyContent:"center",
                  borderRadius:11,background:on?hue:`${hue}1f`,border:`1.5px solid ${hue}80`,
                  color:on?"#fff":hue}}>
                  {String.fromCharCode(65+i)}
                </span>
                <span style={{minWidth:0}}>{t}</span>
              </motion.button>
            })}
          </div>
          <motion.button whileHover={belief?{y:-2,boxShadow:`0 8px 22px ${pal.gold}55`}:{}}
            whileTap={belief?{scale:0.97}:{}} onClick={commitSplit} disabled={belief===null}
            style={{width:"100%",padding:"0.85rem",borderRadius:12,border:"none",
              background:belief?pal.gold:pal.bdr,color:belief?"#fff":pal.ink2,
              fontFamily:"'DM Mono',monospace",fontSize:"1.02rem",fontWeight:800,
              letterSpacing:"0.05em",cursor:belief?"pointer":"default"}}>
            {belief?"Commit to it →":"Pick one, then commit"}
          </motion.button>
        </motion.div>
      ):(
        <motion.div initial={{opacity:0,y:10}} animate={{opacity:1,y:0}} transition={{duration:0.45}}>
          <svg viewBox={`0 0 ${S3_PX1+S3_PX0} 110`} width="100%"
            style={{display:"block",height:"auto",marginBottom:"0.3rem"}}>
            <line x1={S3_PX0} y1={S3_PY1} x2={S3_PX1} y2={S3_PY1} stroke={pal.bdr} strokeWidth={1.5}/>
            <motion.line initial={{opacity:0}} animate={{opacity:0.85}} transition={{delay:0.85,duration:0.4}}
              x1={S3_PX0} y1={S3_PY0} x2={S3_PX1} y2={S3_PY0}
              stroke={pal.gold} strokeWidth={1.5} strokeDasharray="5,4"/>
            <motion.path d={S3_PROFILE} fill="none" stroke={pal.ink2} strokeWidth={2.5}
              strokeLinecap="round" strokeLinejoin="round"
              initial={{pathLength:0}} animate={{pathLength:1}} transition={{duration:0.9,ease:"easeOut"}}/>
            <line x1={s3px(claimed)} y1={S3_PY1} x2={s3px(claimed)} y2={s3py(claimProduct)}
              stroke={pal.bronze} strokeWidth={2} strokeDasharray="4,3"/>
            <circle cx={s3px(claimed)} cy={s3py(claimProduct)} r={5} fill={pal.bronze}/>
            <motion.circle initial={{opacity:0}} animate={{opacity:1}} transition={{delay:0.9,duration:0.35}}
              cx={s3px(SUM/2)} cy={s3py(S3_PEAK)} r={6.5} fill={pal.gold}/>
            <circle cx={s3px(cut)} cy={s3py(product)} r={5} fill={pal.navy}
              stroke={pal.card} strokeWidth={2}/>
          </svg>
          <div style={{display:"flex",gap:"1rem",flexWrap:"wrap",marginBottom:"1rem",
            fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:700}}>
            <span style={{color:pal.gold}}>● top: 25.00, at 5 | 5</span>
            <span style={{color:pal.bronze}}>● your cut: {claimed.toFixed(2)} → {claimProduct.toFixed(2)}</span>
            <span style={{color:pal.navy}}>● where you are now</span>
          </div>
          <div style={{display:"flex",gap:"0.85rem",alignItems:"flex-start",borderRadius:13,
            padding:"0.95rem 1.15rem",marginBottom:"0.8rem",
            borderLeft:`5px solid ${belief==="capped"?"#2D5A4E":pal.gold}`,
            background:belief==="capped"
              ? (dark?"rgba(45,90,78,0.2)":"rgba(45,90,78,0.09)")
              : (dark?`${pal.gold}16`:`${pal.gold}0c`)}}>
            <span style={{fontSize:"1.3rem",flexShrink:0,lineHeight:1.3,fontWeight:800,
              color:belief==="capped"?"#2D5A4E":pal.gold}}>{belief==="capped"?"✓":"✗"}</span>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.22rem",color:pal.ink,lineHeight:1.65}}>
              {belief==="capped"
                ? <>Your call held. The curve climbs, turns over at{" "}
                  <strong style={{color:pal.gold}}>25.00</strong>, and there is no cut anywhere on
                  that bar that gets past it, so the sum you were handed had fixed the ceiling
                  before you chose anything.</>
                : belief==="flat"
                ? <>You called the cut barely mattering. It matters enormously, from nearly nothing
                  at the ends to <strong style={{color:pal.gold}}>25.00</strong> in the middle. What
                  does not move is the top of the curve, and the sum 10 fixed that on its own.</>
                : <>You called it for no ceiling. The curve turns over instead: every cut past the
                  middle buys you less, not more, and the lopsided end is the worst place to stand.{" "}
                  <strong style={{color:pal.gold}}>25.00</strong> is the most a sum of 10 will ever
                  release.</>}
              {claimNear
                ? <> And you had put your cut within a hair of the top.</>
                : <> Your own cut was worth {claimProduct.toFixed(2)}.</>}
            </div>
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.16rem",color:pal.ink2,lineHeight:1.75}}>
            Drag it again, now that you can see the number. The navy dot rides the curve, and the
            dashed gold line is a lid it can touch exactly once and never cross.
          </div>
        </motion.div>
      )}
    </div>

    {/* Everything below waits for the commitment above. The finding this
        playground is meant to produce, that for a fixed sum the product is
        capped and the cap is at the even split, would otherwise be readable
        from the moment the slide opens by somebody who had not touched the
        bar. S4 gates its own Insight on the same principle. */}
    {claimed!==null&&<>
    <div style={{marginBottom:"1.4rem"}}>
      <div style={{display:"flex",alignItems:"center",gap:"0.7rem",marginBottom:"0.9rem"}}>
        <div style={{width:5,height:30,borderRadius:3,background:pal.bronze,flexShrink:0}}/>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:700,color:pal.ink}}>
          The recurring toolkit
        </div>
      </div>
      {/* The punchline, that recognising which method a problem is secretly
          asking for is most of the battle, leads this block instead of
          sitting in the middle of it. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.18rem",color:pal.ink,lineHeight:1.85,
        marginBottom:"0.6rem"}}>
        Here is what makes olympiad algebra learnable rather than just hard. Look closely and a
        large share of its problems collapse onto a{" "}
        <strong style={{color:pal.navy}}>small set of recurring methods</strong>, each reusable
        with small variations across many different problems, algebraic and otherwise.
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.45rem",fontWeight:700,
        color:pal.ink,lineHeight:1.5,marginBottom:"0.5rem"}}>
        Recognising which method a problem is{" "}
        <span style={{color:pal.gold}}>secretly asking for</span> is most of the battle.
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.16rem",color:pal.ink2,lineHeight:1.75}}>
        First on the list, and the one hiding inside the split-10 puzzle you just played:
      </div>
    </div>

    <Insight dark={dark} col={pal.navy} title="The AM-GM inequality"
      terms={[
        // The two bars drawn below use navy for the arithmetic mean and gold
        // for the geometric mean, so these two accent dots carry the same two
        // colours: the dot beside a name and the bar carrying its value have
        // to agree.
        {sym:"(x+y)/2",desc:"arithmetic mean. Add the two numbers, divide by two: the ordinary average",accent:pal.navy},
        {sym:"√(xy)",desc:"geometric mean. Multiply the two numbers, then take the square root: an older, stranger cousin",accent:pal.gold},
      ]}>
      For 5 and 5, both come out to exactly 5, no gap at all. But for 1 and 9, the average is
      still a comfortable 5, while the geometric mean, √9 = 3, has fallen well behind:
      <div style={{display:"flex",flexDirection:"column",gap:"0.5rem",margin:"0.8rem 0"}}>
        <div style={{display:"flex",alignItems:"center",gap:"0.7rem"}}>
          <span style={{width:140,fontFamily:"'DM Mono',monospace",fontSize:"0.98rem",color:pal.navy,fontWeight:800}}>arithmetic mean</span>
          <div style={{height:15,width:140,borderRadius:6,background:pal.navy}}/>
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.25rem",color:pal.navy,fontWeight:800}}>5</span>
        </div>
        <div style={{display:"flex",alignItems:"center",gap:"0.7rem"}}>
          <span style={{width:140,fontFamily:"'DM Mono',monospace",fontSize:"0.98rem",color:pal.gold,fontWeight:800}}>geometric mean</span>
          <div style={{height:15,width:84,borderRadius:6,background:pal.gold}}/>
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.25rem",color:pal.gold,fontWeight:800}}>3</span>
        </div>
      </div>
      It's never an accident: for any two non-negative numbers x and y, the arithmetic mean is
      never smaller than the geometric mean, (x+y)/2 ≥ √(xy), with equality exactly when the
      two numbers are equal. This is the <strong style={{color:pal.gold}}>AM-GM inequality</strong>,
      one of the single most reused ideas in olympiad mathematics.
      <br/><br/>
      Fix the sum, and it caps how big the product can get, exactly the puzzle you just played,
      and the cap sits at the even split because that is the one place the two means finally
      meet. Whenever a problem hands you one of these two quantities as a fixed total and asks
      you to bound the other, this is usually the first tool worth reaching for.

      {/* The general n-number statement, appended to the end of this
          Insight's own body. The capstone's Challenge C asks for a bound on
          abc given a + b + c = 3, which needs AM-GM for THREE numbers, so the
          slide that teaches the two-number case states the general form as
          well, in words and with the equality case. Every number below
          follows from the standard AM-GM statement. */}
      <div style={{borderRadius:14,overflow:"hidden",marginTop:"1.2rem",
        border:`2px solid ${pal.gold}55`}}>
        <div style={{padding:"0.7rem 1.1rem",background:dark?`${pal.gold}18`:`${pal.gold}0c`,
          borderBottom:`1.5px solid ${pal.gold}35`,fontFamily:"'DM Mono',monospace",
          fontSize:"0.95rem",fontWeight:800,letterSpacing:"0.08em",textTransform:"uppercase",
          color:pal.gold}}>
          It never stopped at two numbers
        </div>
        <div style={{padding:"1.1rem",background:dark?"rgba(0,0,0,0.18)":"#fff"}}>
          <div style={{textAlign:"center",marginBottom:"0.9rem"}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"2.1rem",fontWeight:800,
              color:pal.gold,lineHeight:1.3,letterSpacing:"-0.01em"}}>
              (x₁ + x₂ + … + xₙ)/n ≥ ⁿ√(x₁x₂…xₙ)
            </div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.16rem",color:pal.ink2,
              lineHeight:1.65,marginTop:"0.4rem"}}>
              for any n non-negative numbers, with equality exactly when they are all equal
            </div>
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
            lineHeight:1.8,marginBottom:"0.9rem"}}>
            Same sentence as before, any number of terms: the ordinary average never dips below
            the geometric one. Turn it around and it becomes the thing you actually use, a{" "}
            <strong style={{color:pal.gold}}>ceiling on the product from nothing but the sum</strong>.
            If n numbers add to S, their product can never exceed (S/n)ⁿ.
          </div>
          <div style={{display:"flex",gap:"0.5rem",flexWrap:"wrap",marginBottom:"0.9rem"}}>
            {[
              {n:"n = 2",eg:"sum 10 → product ≤ 5² = 25",note:"the game you just played"},
              {n:"n = 3",eg:"sum 3 → product ≤ 1³ = 1",note:"you will need exactly this later"},
            ].map(({n,eg,note})=>(
              <div key={n} style={{flex:1,minWidth:210,borderRadius:12,padding:"0.8rem 0.95rem",
                border:`2px solid ${pal.navy}45`,background:dark?`${pal.navy}12`:`${pal.navy}07`}}>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.1rem",fontWeight:800,
                  color:pal.navy,marginBottom:"0.25rem"}}>{n}</div>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:800,
                  color:pal.ink,lineHeight:1.4}}>{eg}</div>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.1rem",color:pal.ink2,
                  lineHeight:1.55,marginTop:"0.25rem",fontStyle:"italic"}}>{note}</div>
              </div>
            ))}
          </div>
          <div style={{padding:"0.85rem 1rem",borderRadius:11,
            background:dark?`${pal.bronze}14`:`${pal.bronze}0a`,borderLeft:`4px solid ${pal.bronze}`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",fontWeight:800,
              letterSpacing:"0.1em",textTransform:"uppercase",color:pal.bronze,marginBottom:"0.35rem"}}>
              The part competitors care about most
            </div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.8}}>
              The equality case is not a footnote, it is the answer. AM-GM tells you a bound
              exists; <strong style={{color:pal.bronze}}>"equal only when all the numbers are
              equal"</strong> tells you exactly where that bound is reached, so the maximum you
              were asked for is found without calculus, without testing values, in one line. That
              is why 5 and 5 beat every other split of 10, and it is the first thing to check on
              any olympiad inequality: set every variable equal and see what the bound becomes.
            </div>
          </div>
        </div>
      </div>
    </Insight>

    <div style={{marginBottom:"1.3rem"}}>
      <div style={{display:"flex",alignItems:"center",gap:"0.7rem",marginBottom:"0.9rem"}}>
        <div style={{width:5,height:30,borderRadius:3,background:pal.bronze,flexShrink:0}}/>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:700,color:pal.ink}}>
          Watch it wear a disguise
        </div>
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.18rem",color:pal.ink,lineHeight:1.85,marginBottom:"1rem"}}>
        Same game, one thing swapped. Take any positive <strong style={{color:pal.navy}}>x</strong>{" "}
        and let its partner be <strong style={{color:pal.gold}}>1/x</strong>. Multiply the pair and
        you get 1, every time, whatever you picked. So here it is the{" "}
        <strong style={{color:pal.bronze}}>product</strong> that is nailed down, and the sum that
        is free to move.
      </div>
      {bCall===null?(
        <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}
          style={{borderRadius:15,padding:"1.1rem 1.25rem",
            border:`2px solid ${pal.navy}55`,background:dark?`${pal.navy}14`:`${pal.navy}0a`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",fontWeight:800,
            letterSpacing:"0.12em",textTransform:"uppercase",color:pal.navy,marginBottom:"0.45rem"}}>
            Call it, then you get the handle
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,color:pal.ink,
            lineHeight:1.5,marginBottom:"0.85rem"}}>
            The bar had its sum pinned, and a ceiling appeared over the product. This one runs the
            other way round. With the product pinned at 1, what does that do to{" "}
            <span style={{color:pal.navy}}>x + 1/x</span>?
          </div>
          <div style={{display:"flex",flexDirection:"column",gap:"0.5rem"}}>
            {[
              {k:"pins",tag:"PINS IT",t:"the sum comes out the same number for every x"},
              {k:"ceiling",tag:"CAPS IT",t:"there is a largest value it can never get past"},
              {k:"floor",tag:"FLOORS IT",t:"there is a smallest value it can never get under"},
            ].map(({k,tag,t},i)=>{
              const hue=OPT_HUES(dark)[i%4]
              return<motion.button key={k} whileHover={{x:5,boxShadow:`0 8px 20px ${hue}33`}}
                whileTap={{scale:0.98}} onClick={()=>setBCall(k)}
                initial={{opacity:0,x:-12}} animate={{opacity:1,x:0}}
                transition={{delay:0.05+i*0.07,type:"spring",stiffness:300,damping:24}}
                style={{display:"flex",alignItems:"center",gap:"0.85rem",width:"100%",textAlign:"left",
                  padding:"0.72rem 0.95rem",borderRadius:12,cursor:"pointer",fontFamily:"inherit",
                  border:`2px solid ${hue}55`,background:dark?"rgba(255,255,255,0.03)":"#fff"}}>
                <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.82rem",fontWeight:800,
                  letterSpacing:"0.08em",color:hue,flexShrink:0,width:86,whiteSpace:"nowrap"}}>{tag}</span>
                <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.14rem",color:pal.ink,
                  lineHeight:1.45,minWidth:0}}>{t}</span>
              </motion.button>
            })}
          </div>
        </motion.div>
      ):(<>
        <div style={{display:"flex",gap:"0.75rem",alignItems:"center",flexWrap:"wrap",marginBottom:"0.7rem"}}>
          {bGrabs===0&&<span style={{display:"inline-flex",alignItems:"center",gap:"0.45rem",
            fontFamily:"'DM Mono',monospace",fontSize:"0.92rem",fontWeight:800,
            letterSpacing:"0.08em",textTransform:"uppercase",color:pal.navy,
            background:dark?`${pal.navy}22`:`${pal.navy}12`,border:`1.5px solid ${pal.navy}`,
            borderRadius:20,padding:"0.35rem 0.85rem"}}>
            <motion.span animate={{x:[0,4,0]}} transition={{duration:1.5,repeat:Infinity,ease:"easeInOut"}}
              style={{display:"inline-block"}}>▸</motion.span>
            Drag x
          </span>}
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:700,color:pal.ink2}}>
            x sweeps from 0.4 to 5.2
          </span>
        </div>
        <div ref={bDrag.ref} {...bDrag.bind}
          style={{position:"relative",height:36,marginBottom:"0.5rem",
            cursor:"ew-resize",touchAction:"none",userSelect:"none"}}>
          <div style={{position:"absolute",left:0,right:0,top:15,height:6,borderRadius:3,
            background:pal.bdr}}/>
          <div style={{position:"absolute",top:3,left:`${bFrac*100}%`,width:22,height:30,
            transform:"translateX(-11px)",borderRadius:8,background:pal.card,
            border:`2.5px solid ${bx===1?pal.bronze:pal.navy}`,pointerEvents:"none",
            boxShadow:dark?"0 2px 10px rgba(0,0,0,0.55)":"0 2px 8px rgba(0,0,0,0.25)"}}/>
        </div>
        <svg viewBox="0 0 320 196" width="100%" style={{display:"block",height:"auto"}}>
          <rect x={S3_BX} y={S3_BY-S3_BS/bx} width={S3_BS*bx} height={S3_BS/bx}
            fill={pal.navy} opacity={dark?0.18:0.1}/>
          <rect x={S3_BX} y={S3_BY-S3_BS/bx} width={S3_BS*bx} height={S3_BS/bx} fill="none"
            stroke={bx===1?pal.bronze:pal.bdr} strokeWidth={bx===1?2.5:1.5}/>
          <line x1={S3_BX} y1={S3_BY} x2={S3_BX+S3_BS*bx} y2={S3_BY}
            stroke={pal.navy} strokeWidth={5} strokeLinecap="round"/>
          <line x1={S3_BX} y1={S3_BY} x2={S3_BX} y2={S3_BY-S3_BS/bx}
            stroke={pal.gold} strokeWidth={5} strokeLinecap="round"/>
          <rect x={S3_BX} y={170} width={S3_BS*bx} height={12} fill={pal.navy}/>
          <rect x={S3_BX+S3_BS*bx} y={170} width={S3_BS/bx} height={12} fill={pal.gold}/>
          {bLow!==null&&<line x1={S3_BX+S3_BS*bLow} y1={164} x2={S3_BX+S3_BS*bLow} y2={190}
            stroke={pal.bronze} strokeWidth={2.5} strokeDasharray={bFound?"none":"4,3"}/>}
        </svg>
        <div style={{display:"flex",gap:"1.1rem",flexWrap:"wrap",alignItems:"baseline",
          margin:"0.5rem 0 0.35rem",fontFamily:"'DM Mono',monospace",fontSize:"1.06rem",fontWeight:800}}>
          <span style={{color:pal.navy}}>x = {bx.toFixed(2)}</span>
          <span style={{color:pal.gold}}>1/x = {(1/bx).toFixed(2)}</span>
          <span style={{color:pal.ink2,fontWeight:700}}>area = {(bx*(1/bx)).toFixed(2)}, and it has not moved once</span>
        </div>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.75rem",fontWeight:800,
          color:bFound?pal.bronze:pal.ink,lineHeight:1.3,
          textShadow:bFound?`0 0 22px ${pal.bronze}70`:"none"}}>
          x + 1/x = {bSum.toFixed(3)}
        </div>
        {bLow!==null&&<div style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",fontWeight:700,
          color:pal.ink2,marginTop:"0.2rem"}}>
          {bFound
            ? "and that is where it stops: the rectangle is a square, and nothing you drag gets under it"
            : `lowest you have driven it so far: ${bLow.toFixed(3)}`}
        </div>}
      </>)}
      {(bFound||bGrabs>=2)&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{duration:0.4}}
        style={{background:dark?`${pal.gold}16`:`${pal.gold}0d`,border:`1.5px solid ${pal.gold}40`,
          borderRadius:12,padding:"1.15rem 1.35rem",marginTop:"1.1rem"}}>
        <div style={{display:"flex",gap:"0.7rem",alignItems:"flex-start",marginBottom:"0.7rem"}}>
          <span style={{fontSize:"1.25rem",lineHeight:1.35,fontWeight:800,flexShrink:0,
            color:bCall==="floor"?"#2D5A4E":pal.bronze}}>{bCall==="floor"?"✓":"✗"}</span>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.7}}>
            {bCall==="floor"
              ? <>Your call held: a floor, at 2, and the sum runs off upwards as far as you like in
                either direction from there.</>
              : bCall==="ceiling"
              ? <>You called a ceiling. It goes the other way: drag either end and the sum climbs
                without limit, so the one thing pinning the product buys you is a bottom.</>
              : <>You called the sum pinned too. It moved the whole time, from 2 upwards without
                limit. The product is the pinned quantity; all the sum gets is a bottom.</>}
          </div>
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.24rem",fontWeight:700,color:pal.ink,
          lineHeight:1.6,marginBottom:"0.6rem"}}>
          Two games, one inequality, read in opposite directions:{" "}
          <span style={{color:pal.gold}}>pin the sum and the product meets a ceiling, pin the
          product and the sum meets a floor</span>, and both extremes sit in the same place, where
          the two numbers are equal.
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.16rem",color:pal.ink2,lineHeight:1.75}}>
          {bFound
            ? <>You drove it down to 2.000 and no further, at x = 1, which is that equality case
              arriving in person. </>
            : <>The best you have managed is {(bLow===null?bSum:bLow).toFixed(3)}; keep pushing
              toward the square and it settles on exactly 2, never under. </>}
          Nothing on this slide asked you to memorise the inequality. It asked you to{" "}
          <strong style={{color:pal.gold}}>recognise its shape through a disguise</strong>, which is
          what an olympiad problem will really demand, because it is not going to use the word
          "sum" either.
        </div>
      </motion.div>}
    </div>

    <SlideVerdict dark={dark}/>
    <Next dark={dark} onClick={next}/>
    </>}
  </>
}

// ── S4: Geometry, a taste ─────────────────────────────────────────────────
function Oly_S4({next,dark}){
  const pal=P(dark)
  const ARC=120 // central angle ∠AOB, fixed, only P moves
  const[t,setT]=useState(null)
  const[tries,setTries]=useState(0)
  // Trail of past drops, purely visual: it shows at a glance that every P
  // tried landed the angle in the same place, instead of asking the reader to
  // remember past values. Caps at 6 so the circle never gets cluttered.
  const[history,setHistory]=useState([])
  // The outcome is called before the first P lands, so every drop after that
  // is evidence for or against something the learner committed to. Printing
  // the finding and then offering a button that redraws it as a picture
  // leaves nothing to be surprised by.
  const[call,setCall]=useState(null)
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"})},[])
  useEffect(()=>{return piPresence("exploring",8000)},[])

  const O={x:130,y:130}, R=100
  const toRad=d=>d*Math.PI/180
  const pt=deg=>({x:O.x+R*Math.cos(toRad(deg)),y:O.y-R*Math.sin(toRad(deg))})
  const angleA=180-ARC/2, angleB=180+ARC/2
  const A=pt(angleA), B=pt(angleB)
  function angleBetween(v1,v2){
    const dot=v1.x*v2.x+v1.y*v2.y
    const m1=Math.hypot(v1.x,v1.y), m2=Math.hypot(v2.x,v2.y)
    return Math.acos(Math.max(-1,Math.min(1,dot/(m1*m2))))*180/Math.PI
  }
  // coachSay must not run inside the setTries updater. An updater has to be a
  // pure function of the previous state, React is free to call it twice for
  // one update and does exactly that in StrictMode, so Pi would say the same
  // line twice over. The next value is computed from the counter here and the
  // speech happens outside.
  function dropP(){
    const nv=0.03+Math.random()*0.94
    const nt=tries+1
    setT(nv)
    setHistory(h=>[...h.slice(-5),nv])
    setTries(nt)
    // On the third drop Pi points at the pair of numbers, which is the
    // mechanism the Insight below is about to name and the one thing on the
    // diagram nobody has read yet. The readout already counts the drops and
    // the verdict above already scores the call, so saying "same angle
    // wherever P lands" here would be the third thing on screen saying it.
    if(nt===3) coachSay?.("thinking","The 120° at the centre never moved either. Look at the two numbers together: one of them is half the other.")
  }
  const Pp=t!==null?pt(angleB+t*(360-ARC)):null
  const inscribed=Pp?angleBetween({x:A.x-Pp.x,y:A.y-Pp.y},{x:B.x-Pp.x,y:B.y-Pp.y}):null
  // Small fixed arc at O marking the 120° central angle ∠AOB, so the
  // "120° at the centre, always 60° at P" relationship is something you can
  // see at a glance, not just read in the text below.
  function smallArcPt(deg,r){const rad=deg*Math.PI/180;return{x:O.x+r*Math.cos(rad),y:O.y-r*Math.sin(rad)}}
  const centralArcSmallPts=Array.from({length:25},(_,i)=>{
    const deg=angleA+(angleB-angleA)*(i/24)
    const p=smallArcPt(deg,30)
    return`${p.x.toFixed(1)},${p.y.toFixed(1)}`
  }).join(" ")
  const centralArcLabelPt=smallArcPt((angleA+angleB)/2,44)

  return <>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <div style={{display:"flex",alignItems:"center",gap:"0.55rem",marginBottom:"0.5rem"}}>
        <div style={{width:"20px",height:"3px",borderRadius:"2px",background:pal.bronze,flexShrink:0}}/>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.84rem",fontWeight:700,
          color:pal.bronze,textTransform:"uppercase",letterSpacing:"0.17em"}}>
          Area 2 of 4 · Geometry
        </div>
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.5rem",fontWeight:800,
        color:pal.ink,lineHeight:1.2,letterSpacing:"-0.015em",marginBottom:"0.7rem"}}>
        The angle that refuses to move.
      </div>
      {/* The definition of angle-chasing leads, and the playground
          instruction states all three things: what you change, what to watch,
          and what the playing settles. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.18rem",
        color:pal.ink,lineHeight:1.78,marginBottom:"0.75rem"}}>
        Olympiad geometry rarely needs coordinates or trigonometry. Most of it is{" "}
        <strong style={{color:pal.navy}}>angle-chasing</strong>: tracking how angles relate to
        each other around circles, triangles and quadrilaterals until something is{" "}
        <strong style={{color:pal.navy}}>forced</strong> to be true.
      </div>
      <div style={{display:"flex",flexDirection:"column",gap:"0.35rem",marginBottom:"1rem"}}>
        {[
          {k:"You change",v:"where the third point P sits on the arc",col:pal.gold},
          {k:"Watch",v:"the angle ∠APB it sees between the two fixed points",col:pal.gold},
          // This row names the question the dropping settles rather than the
          // finding itself. Printing "the angle never depended on P at all"
          // above the playground would hand over the whole result before the
          // first drop; the verdict is left to the drops and to the
          // prediction taken just below.
          {k:"It settles",v:"whether that angle depends on where P sits, or only on the arc between A and B",col:pal.navy},
        ].map(({k,v,col})=>(
          <div key={k} style={{display:"flex",gap:"0.75rem",alignItems:"flex-start",flexWrap:"wrap",
            padding:"0.5rem 0.85rem",borderRadius:10,
            border:`1.5px solid ${col}38`,background:dark?`${col}0c`:`${col}06`}}>
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.92rem",fontWeight:800,
              letterSpacing:"0.06em",textTransform:"uppercase",color:col,flexShrink:0,
              width:86,paddingTop:"0.15rem"}}>{k}</span>
            <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.16rem",color:pal.ink,
              lineHeight:1.6,flex:1,minWidth:180}}>{v}</span>
          </div>
        ))}
      </div>
    </motion.div>

    {call===null?(
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}
        style={{borderRadius:15,padding:"1.1rem 1.25rem",marginBottom:"1.2rem",
          border:`2px solid ${pal.gold}55`,
          background:dark?`${pal.gold}14`:`${pal.gold}0a`}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",fontWeight:800,
          letterSpacing:"0.12em",textTransform:"uppercase",color:pal.gold,marginBottom:"0.45rem"}}>
          Call it first
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,color:pal.ink,
          lineHeight:1.5,marginBottom:"0.85rem"}}>
          A and B stay nailed down. P is about to land somewhere on the far arc, then somewhere
          else, then somewhere else again. What does{" "}
          <span style={{color:pal.gold}}>∠APB</span> do?
        </div>
        <div style={{display:"grid",gap:"0.55rem",gridTemplateColumns:"repeat(auto-fit,minmax(210px,1fr))"}}>
          {[
            {k:"grows",t:"It opens wider as P moves further from A and B"},
            {k:"same",t:"It stays on the same number, wherever P lands"},
            {k:"wanders",t:"It wanders; P is free, so the angle is too"},
          ].map(({k,t},i)=>{
            const hue=OPT_HUES(dark)[i%4]
            return<motion.button key={k} whileHover={{y:-3,scale:1.02,boxShadow:`0 10px 24px ${hue}3d`}}
              whileTap={{scale:0.975}} onClick={()=>setCall(k)}
              initial={{opacity:0,y:12}} animate={{opacity:1,y:0}}
              transition={{delay:0.06+i*0.07,type:"spring",stiffness:290,damping:22}}
              style={{padding:"0.85rem 1rem",borderRadius:13,border:`2px solid ${hue}66`,
                background:dark?"rgba(255,255,255,0.03)":"#fff",color:pal.ink,textAlign:"left",
                fontFamily:"inherit",fontSize:"1.14rem",lineHeight:1.4,fontWeight:600,
                cursor:"pointer",display:"flex",alignItems:"center",gap:"0.75rem"}}>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",width:32,height:32,
                flexShrink:0,fontWeight:800,display:"flex",alignItems:"center",justifyContent:"center",
                borderRadius:11,background:`${hue}1f`,border:`1.5px solid ${hue}80`,color:hue}}>
                {String.fromCharCode(65+i)}
              </span>
              <span style={{minWidth:0}}>{t}</span>
            </motion.button>
          })}
        </div>
      </motion.div>
    ):(
      <motion.button whileHover={{y:-1}} whileTap={{scale:0.97}} onClick={dropP}
        animate={tries===0?{boxShadow:[`0 0 0 0 ${pal.navy}00`,`0 0 0 8px ${pal.navy}26`,`0 0 0 0 ${pal.navy}00`]}:{}}
        transition={{boxShadow:{duration:2.2,repeat:Infinity,ease:"easeInOut"}}}
        style={{padding:"0.6rem 1.05rem",background:pal.navy,border:"none",borderRadius:9,color:"#fff",
          fontFamily:"'DM Mono',monospace",fontSize:"1rem",fontWeight:800,cursor:"pointer",marginBottom:"1.2rem"}}>
        {tries===0?"Drop P somewhere on the arc →":"Drop it somewhere else →"}
      </motion.button>
    )}

    <div style={{display:"flex",gap:"1.2rem",flexWrap:"wrap",alignItems:"center",marginBottom:"1.4rem"}}>
      <svg width={260} height={260} style={{flexShrink:0}}>
        <circle cx={O.x} cy={O.y} r={R} fill="none" stroke={pal.bdr} strokeWidth={2}/>
        {/* Faint trail of every past P dropped: the eye does the "always the
            same" proof before the text says it. */}
        {history.slice(0,-1).map((ht,hi)=>{
          const hp=pt(angleB+ht*(360-ARC))
          return<g key={hi} opacity={0.28}>
            <line x1={hp.x} y1={hp.y} x2={A.x} y2={A.y} stroke={pal.gold} strokeWidth={1}/>
            <line x1={hp.x} y1={hp.y} x2={B.x} y2={B.y} stroke={pal.gold} strokeWidth={1}/>
            <circle cx={hp.x} cy={hp.y} r={3.5} fill={pal.gold}/>
          </g>
        })}
        <line x1={A.x} y1={A.y} x2={B.x} y2={B.y} stroke={pal.bronze} strokeWidth={2}/>
        <line x1={O.x} y1={O.y} x2={A.x} y2={A.y} stroke={pal.navy} strokeWidth={1.5} strokeDasharray="4,3" opacity={0.6}/>
        <line x1={O.x} y1={O.y} x2={B.x} y2={B.y} stroke={pal.navy} strokeWidth={1.5} strokeDasharray="4,3" opacity={0.6}/>
        <polyline points={centralArcSmallPts} fill="none" stroke={pal.navy} strokeWidth={2}/>
        <text x={centralArcLabelPt.x} y={centralArcLabelPt.y+4} fontSize={15} fontFamily="DM Mono"
          fill={pal.navy} fontWeight={700} textAnchor="middle">120°</text>
        <circle cx={O.x} cy={O.y} r={3} fill={pal.navy}/>
        {Pp&&<>
          <motion.line key={`l1-${tries}`} initial={{opacity:0}} animate={{opacity:1}} x1={Pp.x} y1={Pp.y} x2={A.x} y2={A.y} stroke={pal.gold} strokeWidth={2.5}/>
          <motion.line key={`l2-${tries}`} initial={{opacity:0}} animate={{opacity:1}} x1={Pp.x} y1={Pp.y} x2={B.x} y2={B.y} stroke={pal.gold} strokeWidth={2.5}/>
          <motion.circle key={`p-${tries}`} initial={{scale:0}} animate={{scale:1}} cx={Pp.x} cy={Pp.y} r={7} fill={pal.gold}/>
        </>}
        <circle cx={A.x} cy={A.y} r={6} fill={pal.bronze}/>
        <circle cx={B.x} cy={B.y} r={6} fill={pal.bronze}/>
        <text x={A.x-18} y={A.y+ (A.y>O.y?18:-11)} fontSize={15} fontFamily="DM Mono" fill={pal.bronze} fontWeight={700}>A</text>
        <text x={B.x+7} y={B.y+ (B.y>O.y?18:-11)} fontSize={15} fontFamily="DM Mono" fill={pal.bronze} fontWeight={700}>B</text>
        {Pp&&<text x={Pp.x+ (Pp.x>O.x?11:-24)} y={Pp.y+ (Pp.y>O.y?18:-11)} fontSize={15} fontFamily="DM Mono" fill={pal.gold} fontWeight={700}>P</text>}
      </svg>
      <div style={{flex:1,minWidth:160}}>
        {/* The angle is the live value the reader is meant to watch, so it is
            hero sized; and the relationship the Insight below states in
            words, that the centre angle is double the inscribed one, is drawn
            here as two colour matched numbers, navy for the 120° arc marked
            at the centre and gold for the angle at P, so the halving is
            visible while dropping points. */}
        {inscribed!==null&&<motion.div key={`ang-${tries}`} initial={{opacity:0,scale:0.7}} animate={{opacity:1,scale:1}}
          style={{fontFamily:"'DM Mono',monospace",fontSize:"2.2rem",fontWeight:800,color:pal.gold,lineHeight:1.15}}>
          ∠APB = {inscribed.toFixed(1)}°
        </motion.div>}
        {inscribed!==null&&<div style={{display:"flex",alignItems:"center",gap:"0.5rem",flexWrap:"wrap",
          marginTop:"0.4rem",fontFamily:"'DM Mono',monospace",fontSize:"1.08rem",fontWeight:700}}>
          <span style={{color:pal.navy}}>{ARC}° at O</span>
          <span style={{color:pal.ink2}}>÷ 2 =</span>
          <span style={{color:pal.gold}}>{(ARC/2).toFixed(0)}° at P</span>
        </div>}
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",fontWeight:700,color:pal.ink2,marginTop:"0.45rem"}}>
          {/* One drop says what it is: one drop. Claiming "always the same
              angle" off a single data point is the exact habit the module
              spends eight slides arguing against. */}
          {tries===0?"Drop it, and keep your eye on the angle."
            :tries===1?"One drop down. Put P somewhere else and compare."
            :`Dropped ${tries} times, always the same angle.`}
        </div>
        {history.length>=2&&<div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.92rem",fontWeight:700,color:pal.gold,marginTop:"0.35rem",opacity:0.85}}>
          faint gold lines = every P you've already tried
        </div>}
      </div>
    </div>

    {/* The verdict on the call taken above, and the gate on the theorem below
        it. The Insight waits for two drops, which is the smallest amount of
        evidence that makes "always" mean anything; rendering it from the
        moment the slide opens would make the whole finding available by
        scrolling past the playground. */}
    {tries>=2&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}
      style={{display:"flex",gap:"0.85rem",alignItems:"flex-start",borderRadius:13,
        padding:"0.95rem 1.15rem",marginBottom:"1.2rem",
        borderLeft:`5px solid ${call==="same"?"#2D5A4E":pal.gold}`,
        background:call==="same"
          ? (dark?"rgba(45,90,78,0.2)":"rgba(45,90,78,0.09)")
          : (dark?`${pal.gold}16`:`${pal.gold}0c`)}}>
      <span style={{fontSize:"1.3rem",flexShrink:0,lineHeight:1.3,
        color:call==="same"?"#2D5A4E":pal.gold,fontWeight:800}}>{call==="same"?"✓":"✗"}</span>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.22rem",color:pal.ink,lineHeight:1.65}}>
        {call==="same"
          ? <>Your call held. {tries} different positions for P, one number for ∠APB, and P was
            never the thing deciding it.</>
          : <>You called it for the angle moving. It has not moved once in {tries} drops, and P is
            the only thing on that diagram you changed, so whatever fixes ∠APB is not P.</>}
      </div>
    </motion.div>}

    {tries>=2&&<Insight dark={dark} col={pal.navy} title="The Inscribed Angle Theorem"
      terms={[{sym:"∠APB",desc:"always 60°, exactly half the 120° angle A and B make at the centre",accent:pal.gold}]}>
      However many times you dropped P, ∠APB always landed on the same number. Wherever a point
      sits on a circle, the angle it sees between two fixed points depends only on the arc
      between them, never on the point itself.
      <div style={{background:dark?`${pal.gold}16`:`${pal.gold}0d`,border:`1.5px solid ${pal.gold}40`,
        borderRadius:11,padding:"0.95rem 1.15rem",margin:"0.9rem 0"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.75}}>
          Here is why, and it is one sentence. For any two points on a circle, the angle their
          chord makes <strong style={{color:pal.gold}}>at the centre</strong> is always exactly{" "}
          <strong style={{color:pal.gold}}>double</strong> the angle that same chord makes at any
          other point on the circle. The centre angle cannot move. So nothing on the arc can move
          either, and that one fact is quietly running everything below.
        </div>
      </div>
      Push A and B all the way apart, until the line between them cuts straight through the
      centre, a diameter. The central angle is now 180°, so the inscribed angle is locked to
      exactly half of that: <strong style={{color:pal.gold}}>90°</strong>, always, from
      absolutely anywhere on the circle. That special case has its own name:{" "}
      <strong>Thales' Theorem</strong>, one of the most reused single facts in olympiad
      geometry.
      <div style={{display:"flex",alignItems:"center",gap:"0.9rem",margin:"0.8rem 0"}}>
        <svg width={130} height={82}>
          <circle cx={65} cy={41} r={34} fill="none" stroke={dark?"rgba(255,255,255,0.25)":"rgba(0,0,0,0.15)"} strokeWidth={1.5}/>
          <line x1={31} y1={41} x2={99} y2={41} stroke={pal.bronze} strokeWidth={2}/>
          <line x1={31} y1={41} x2={50} y2={13} stroke={pal.gold} strokeWidth={2}/>
          <line x1={99} y1={41} x2={50} y2={13} stroke={pal.gold} strokeWidth={2}/>
          <rect x={46} y={28} width={7} height={7} fill="none" stroke={pal.gold} strokeWidth={1.5}/>
          <circle cx={31} cy={41} r={4} fill={pal.bronze}/><circle cx={99} cy={41} r={4} fill={pal.bronze}/>
          <circle cx={50} cy={13} r={4.5} fill={pal.gold}/>
        </svg>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.6,fontStyle:"italic"}}>
          Diameter as the base, any third point on the circle: always a right angle.
        </div>
      </div>
      Chain four points around a circle into a quadrilateral and the same theorem hands you
      another fact for free: opposite angles always add up to 180°. Each one is half of the arc facing it,
      and the two arcs together sweep out the entire circle, so the two angles together come to
      half of 360°, which is 180°. One theorem, quietly running the whole show.
    </Insight>}

    <SlideVerdict dark={dark}/>
    {tries>=2&&<Next dark={dark} onClick={next}/>}
  </>
}

// ── S5: Number theory, a taste ────────────────────────────────────────────
function Oly_S5({next,dark}){
  const pal=P(dark)
  const[tried,setTried]=useState({})
  const[revealed,setRevealed]=useState(false)
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"})},[])
  useEffect(()=>{return piPresence("exploring",8000)},[])

  function tryPair(r,c){setTried(t=>({...t,[`${r}-${c}`]:(r*r+c*c)%4}))}
  const cellsTried=Object.keys(tried).length

  return <>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <div style={{display:"flex",alignItems:"center",gap:"0.55rem",marginBottom:"0.5rem"}}>
        <div style={{width:"20px",height:"3px",borderRadius:"2px",background:pal.bronze,flexShrink:0}}/>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.84rem",fontWeight:700,
          color:pal.bronze,textTransform:"uppercase",letterSpacing:"0.17em"}}>
          Area 3 of 4 · Number Theory
        </div>
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.5rem",fontWeight:800,
        color:pal.ink,lineHeight:1.2,letterSpacing:"-0.015em",marginBottom:"0.7rem"}}>
        Sometimes, checking everything is the trick.
      </div>
      {/* The technique is the one thing this slide teaches, so it gets the
          hero band; the history, the exhaustive-cases point and the hand-off
          to the grid sit around it at their proper weights. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.18rem",
        color:pal.ink2,lineHeight:1.78,marginBottom:"0.7rem"}}>
        Number theory is the oldest of the four territories. Euclid was already proving facts
        about primes over 2,300 years ago, and his argument still hasn't been improved on since.
      </div>
      <div style={{padding:"1rem 1.1rem",borderRadius:13,marginBottom:"0.8rem",
        border:`2px solid ${pal.bronze}50`,background:dark?`${pal.bronze}10`:`${pal.bronze}07`}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",fontWeight:800,
          letterSpacing:"0.1em",textTransform:"uppercase",color:pal.bronze,marginBottom:"0.4rem"}}>
          Its secret weapon
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:700,
          color:pal.ink,lineHeight:1.45}}>
          Stop wrestling with the numbers themselves. Reason about{" "}
          <span style={{color:pal.bronze}}>what's left over</span> after dividing by something small.
        </div>
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.18rem",
        color:pal.ink,lineHeight:1.78,marginBottom:"0.7rem"}}>
        The opening puzzle warned you off brute force, but a sharp competitor also knows exactly
        when a problem collapses down to a <em>handful</em> of cases, and then{" "}
        <strong style={{color:pal.bronze}}>checking every single one isn't cheating, it's the
        entire proof</strong>.
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.16rem",
        color:pal.ink2,lineHeight:1.72,marginBottom:"1.4rem"}}>
        Watch it happen below. Every square number there will ever be, sorted by what it leaves behind mod 4.
      </div>
    </motion.div>

    <div style={{display:"flex",gap:"0.7rem",marginBottom:"1.7rem",flexWrap:"wrap",justifyContent:"center"}}>
      {[0,1,2,3,4,5,6,7].map((n,i)=>{
        const sq=n*n
        return <motion.div key={n} initial={{opacity:0,y:12}} animate={{opacity:1,y:0}}
          transition={{delay:i*0.06,duration:0.4}}
          style={{padding:"0.95rem 0.65rem",borderRadius:13,background:pal.card,minWidth:100,
            border:`1.5px solid ${pal.bdr}`,textAlign:"center",
            boxShadow:dark?"0 4px 16px rgba(0,0,0,0.28)":"0 4px 12px rgba(0,0,0,0.07)"}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.15rem",fontWeight:700,color:pal.ink}}>
            n = {n}
          </div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.08rem",color:pal.ink2,
            marginTop:"0.3rem"}}>
            n² = {sq}
          </div>
          <div style={{height:1,background:pal.bdr,margin:"0.6rem 0"}}/>
          {/* The remainder is the one number this whole card exists to show,
              so it is the largest thing on it. */}
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.4rem",fontWeight:800,color:pal.gold,
            whiteSpace:"nowrap"}}>
            {sq} mod 4 = {sq%4}
          </div>
        </motion.div>
      })}
    </div>

    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}
      style={{background:dark?`${pal.navy}14`:`${pal.navy}09`,border:`1.5px solid ${pal.navy}35`,
        borderRadius:12,padding:"0.9rem 1.1rem",marginBottom:"1rem"}}>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.75}}>
        Look at the gold line on every card: n² mod 4 is <strong style={{color:pal.gold}}>always 0 or 1</strong>,
        never 2 or 3, true for literally every integer, because n² mod 4 only ever depends on
        n mod 4, and there are just 4 possible residues.
        <br/><br/>
        Here's the leap that makes this powerful: since that's true for x and for y separately,
        every pair of integers (x, y), however huge, falls into exactly one of just{" "}
        <strong style={{color:pal.gold}}>4 × 4 = 16 possible remainder combinations</strong>.
        Checking those 16 is the same as checking every pair that will ever exist. So: pick two
        residues below and test them, can x²+y² ever land on a remainder of 3 mod 4?
      </div>
    </motion.div>

    {/* The caption keeps the meaning of a cell and the instruction sits on a
        pill beside it, so one line is not carrying both. */}
    <div style={{display:"flex",alignItems:"center",gap:"0.7rem",flexWrap:"wrap",marginBottom:"0.8rem"}}>
      <span style={{display:"inline-flex",alignItems:"center",gap:"0.45rem",
        fontFamily:"'DM Mono',monospace",fontSize:"0.92rem",fontWeight:800,
        letterSpacing:"0.08em",textTransform:"uppercase",color:pal.navy,
        background:dark?`${pal.navy}22`:`${pal.navy}12`,border:`1.5px solid ${pal.navy}`,
        borderRadius:20,padding:"0.35rem 0.85rem",flexShrink:0}}>
        <motion.span animate={{scale:[1,1.2,1]}} transition={{duration:1.5,repeat:Infinity,ease:"easeInOut"}}
          style={{display:"inline-block"}}>👆</motion.span>
        Tap a cell
      </span>
      <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.02rem",color:pal.ink2,flex:1,minWidth:200,lineHeight:1.55}}>
        Every cell is <strong style={{color:pal.ink}}>(x²+y²) mod 4</strong> for its row's x and
        column's y, one of the 16 combinations above.
      </span>
    </div>

    <div style={{display:"flex",gap:"1.2rem",flexWrap:"wrap",marginBottom:"1.4rem"}}>
      <div style={{padding:"0.9rem",borderRadius:14,background:pal.card,border:`1.5px solid ${pal.bdr}`,
        boxShadow:dark?"0 6px 22px rgba(0,0,0,0.32)":"0 6px 18px rgba(0,0,0,0.08)"}}>
      <div style={{display:"grid",gridTemplateColumns:"repeat(5,1fr)",gap:"5px",width:245}}>
        <div style={{display:"flex",alignItems:"center",justifyContent:"center",textAlign:"center",
          fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",fontWeight:700,color:pal.ink2,lineHeight:1.25,
          fontStyle:"italic"}}>
          x²+y²<br/>mod 4
        </div>
        {[0,1,2,3].map(c=><div key={c} style={{textAlign:"center",fontFamily:"'DM Mono',monospace",
          fontSize:"1rem",color:pal.bronze,fontWeight:800,alignSelf:"center"}}>y≡{c}</div>)}
        {[0,1,2,3].map(r=><React.Fragment key={r}>
          <div style={{textAlign:"center",fontFamily:"'DM Mono',monospace",fontSize:"1rem",
            color:pal.bronze,fontWeight:800,alignSelf:"center"}}>x≡{r}</div>
          {[0,1,2,3].map(c=>{
            const key=`${r}-${c}`
            const val=(r*r+c*c)%4
            const show=revealed||tried[key]!==undefined
            return <motion.button key={c} whileHover={show?{}:{scale:1.08,boxShadow:`0 3px 10px ${pal.navy}35`}} whileTap={{scale:0.92}}
              initial={false} animate={show?{scale:[0.75,1.08,1]}:{scale:1}} transition={{duration:0.35}}
              onClick={()=>tryPair(r,c)}
              style={{aspectRatio:"1",borderRadius:7,
                border:show?`1px solid ${val===3?"#c83030":pal.bdr}`:`1.5px dashed ${pal.bdr}`,
                background:!show?pal.bg2:(val===3?"#c83030":val===0||val===1?`${pal.gold}30`:pal.bg2),
                color:!show?pal.ink2:(val===3?"#fff":pal.ink),fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",
                fontWeight:800,cursor:"pointer",
                boxShadow:show&&val===3?"0 2px 8px rgba(200,48,48,0.4)":"none"}}>
              {show?val:"?"}
            </motion.button>
          })}
        </React.Fragment>)}
      </div>
      </div>
      <div style={{flex:1,minWidth:180,display:"flex",flexDirection:"column",gap:"0.6rem",justifyContent:"center"}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.05rem",fontWeight:700,color:pal.ink2}}>
          {cellsTried}/16 combinations tried
        </div>
        {/* The slide's whole claim is that 3 never appears. This tally lights
            up each residue the moment a cell shows it and keeps 3 visibly
            dark, so the absence is something the reader watches accumulate
            while clicking, rather than prose arriving after the reveal. */}
        {cellsTried>0&&<div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",fontWeight:800,
            letterSpacing:"0.08em",textTransform:"uppercase",color:pal.ink2,marginBottom:"0.4rem"}}>
            Remainders seen
          </div>
          <div style={{display:"flex",gap:"0.4rem"}}>
            {[0,1,2,3].map(v=>{
              const seen=Object.values(tried).includes(v)
              const forbidden=v===3
              const c=forbidden?"#c83030":pal.gold
              return <motion.div key={v} animate={seen?{scale:[1,1.15,1]}:{scale:1}}
                transition={{duration:0.35}}
                style={{width:40,height:40,borderRadius:9,display:"flex",alignItems:"center",
                  justifyContent:"center",fontFamily:"'DM Mono',monospace",fontSize:"1.25rem",
                  fontWeight:800,
                  border:seen?`2px solid ${c}`:`1.5px dashed ${pal.bdr}`,
                  background:seen?(dark?`${c}2a`:`${c}18`):"transparent",
                  color:seen?c:pal.ink2,opacity:seen?1:0.5}}>
                {v}
              </motion.div>
            })}
          </div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:700,
            color:Object.values(tried).includes(3)?"#c83030":pal.ink2,marginTop:"0.4rem"}}>
            {Object.values(tried).includes(3)?"a 3 appeared":"still no 3"}
          </div>
        </div>}
        <motion.button whileHover={{y:-1}} whileTap={{scale:0.97}} onClick={()=>{setRevealed(true);coachSay?.("correct","Not one 3 in sixteen cells. And sixteen was every case there is.")}}
          style={{padding:"0.6rem 1rem",background:pal.navy,border:"none",borderRadius:8,
            color:"#fff",fontFamily:"'DM Mono',monospace",fontSize:"0.98rem",fontWeight:800,
            cursor:"pointer"}}>Reveal all 16 →</motion.button>
      </div>
    </div>

    {revealed&&<Insight dark={dark} col={pal.navy} title="What the 16 cells prove">
      Every one of the 16 cells lands on 0, 1, or 2, never a{" "}
      <strong style={{color:"#c83030"}}>3</strong>. Not a coincidence, not a pattern that just
      happens to hold for small numbers: with only 4 possible residues mod 4, those 16 cells
      cover every combination that could ever exist. The absence is total.
      <br/><br/>
      4z+3 is always ≡3 (mod 4), by definition, for any integer z. And x²+y² can never land on 3
      (mod 4), as you just watched exhaustively. So the equation{" "}
      <strong style={{color:pal.gold}}>x² + y² = 4z + 3 has no integer solutions at all</strong>:
      not "probably none," not "none found yet." None, ever, proven by 16 cases because 16 cases
      really was every case.
      <br/><br/>
      Try it on a real number: 43 mod 4 is 3, so however long you search, you will never find
      two integers whose squares add up to 43. Meanwhile 50 = 1² + 7² and 8 = 2² + 2² both work
      out just fine, 50 and 8 land on residues 2 and 0, neither of them forbidden. One small
      grid, and an infinite search question is already closed.
    </Insight>}

    <SlideVerdict dark={dark}/>
    {revealed&&<Next dark={dark} onClick={next}/>}
  </>
}

// ── S6: Combinatorics, a taste ────────────────────────────────────────────
function Oly_S6({next,dark}){
  const pal=P(dark)
  const[points,setPoints]=useState([])
  const[toldFull,setToldFull]=useState(false)
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"})},[])
  useEffect(()=>{return piPresence("exploring",8000)},[])

  const SIZE=270, PAD=16
  const full=points.length>=5
  // The click is converted into the SVG's own coordinates before being
  // measured against the square. Measuring against the whole SVG, padding
  // included, and then drawing against the square inside it pushes every
  // point toward the middle, worst exactly where the pigeonhole argument is
  // tightest. Working in SVG coordinates also survives the responsive scaling
  // on the element below.
  function addPoint(e){
    if(full)return
    const rect=e.currentTarget.getBoundingClientRect()
    const scale=rect.width/(SIZE+PAD*2)
    const clamp=v=>Math.min(0.995,Math.max(0.005,v))
    const fx=clamp(((e.clientX-rect.left)/scale-PAD)/SIZE)
    const fy=clamp(((e.clientY-rect.top)/scale-PAD)/SIZE)
    setPoints(p=>[...p,{x:fx,y:fy}])
  }
  function scatter(){
    setPoints(Array.from({length:5},()=>({x:0.05+Math.random()*0.9,y:0.05+Math.random()*0.9})))
  }
  function resetPts(){setPoints([]);setToldFull(false)}

  const quadOf=p=>(p.x<0.5?0:1)+(p.y<0.5?0:2)
  const quadCounts=[0,0,0,0]
  if(full)points.forEach(p=>{quadCounts[quadOf(p)]++})
  let crowdedPair=null
  if(full){
    const byQuad={}
    points.forEach((p,i)=>{const q=quadOf(p);(byQuad[q]=byQuad[q]||[]).push(i)})
    for(const q in byQuad){
      const idxs=byQuad[q]
      if(idxs.length>=2){
        let best=null
        for(let a=0;a<idxs.length;a++)for(let b=a+1;b<idxs.length;b++){
          const pa=points[idxs[a]],pb=points[idxs[b]]
          const d=Math.hypot(pa.x-pb.x,pa.y-pb.y)
          if(!best||d<best.d)best={a:idxs[a],b:idxs[b],d}
        }
        if(!crowdedPair||best.d<crowdedPair.d)crowdedPair=best
      }
    }
  }
  useEffect(()=>{
    if(full&&!toldFull){
      setToldFull(true)
      coachSay?.("correct","Five points, four boxes. Two were always going to share. Look how close that forces them.")
    }
  },[full])

  return <>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <div style={{display:"flex",alignItems:"center",gap:"0.55rem",marginBottom:"0.5rem"}}>
        <div style={{width:"20px",height:"3px",borderRadius:"2px",background:pal.bronze,flexShrink:0}}/>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.84rem",fontWeight:700,
          color:pal.bronze,textTransform:"uppercase",letterSpacing:"0.17em"}}>
          Area 4 of 4 · Combinatorics
        </div>
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.5rem",fontWeight:800,
        color:pal.ink,lineHeight:1.2,letterSpacing:"-0.015em",marginBottom:"0.7rem"}}>
        Two ways to force certainty.
      </div>
      {/* The party claim reads as a claim and its emphatic verdict follows,
          the note naming the branch of mathematics it founded sits quieter,
          the pigeonhole principle gets the hero band it deserves since it is
          the load bearing idea of the whole slide, and the hand-off to the
          widget closes. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.18rem",
        color:pal.ink,lineHeight:1.78,marginBottom:"0.6rem"}}>
        Invite any six people to a party. However their friendships happen to fall, who already
        knows whom, who's a complete stranger to whom, in any mix at all, you're guaranteed to
        find <strong style={{color:pal.gold}}>three who all know each other</strong>, or{" "}
        <strong style={{color:pal.gold}}>three who are all strangers</strong> to one another.
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.45rem",fontWeight:700,
        color:pal.ink,lineHeight:1.45,marginBottom:"0.75rem"}}>
        Not "probably." <span style={{color:pal.gold}}><em>Every</em> group of six</span>, no
        exceptions, ever.
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.18rem",
        color:pal.ink2,lineHeight:1.75,marginBottom:"0.8rem"}}>
        That single fact is the founding example of an entire branch of mathematics, Ramsey
        theory, and the whole argument rests on an idea simple enough to fit in one sentence.
      </div>
      <div style={{textAlign:"center",padding:"1rem 1.1rem",borderRadius:13,marginBottom:"0.8rem",
        border:`2px solid ${pal.gold}55`,background:dark?`${pal.gold}12`:`${pal.gold}08`}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",fontWeight:800,
          letterSpacing:"0.1em",textTransform:"uppercase",color:pal.gold,marginBottom:"0.4rem"}}>
          The whole idea
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.75rem",fontWeight:800,
          color:pal.ink,lineHeight:1.35,letterSpacing:"-0.01em"}}>
          More pigeons than holes forces a{" "}
          <span style={{color:pal.gold}}>crowded hole</span>.
        </div>
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.16rem",
        color:pal.ink2,lineHeight:1.72,marginBottom:"1.5rem"}}>
        The six-person proof takes a few careful steps. Watch the same idea do its work
        somewhere simpler first.
      </div>
    </motion.div>

    <div style={{marginBottom:"1.2rem"}}>
      <div style={{display:"flex",alignItems:"center",gap:"0.7rem",marginBottom:"0.9rem"}}>
        <div style={{width:5,height:30,borderRadius:3,background:pal.gold,flexShrink:0}}/>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:700,color:pal.ink}}>
          Try to beat 0.707
        </div>
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.8}}>
        <strong style={{color:pal.gold}}>Claim:</strong> place any 5 points inside a 1×1 square,
        same idea as the party, different costume. Two of them will always end up within{" "}
        <strong>√2⁄2 ≈ 0.707</strong> of each other. Try to beat it.
      </div>
    </div>

    <div style={{display:"flex",gap:"0.7rem",marginBottom:"1.1rem",alignItems:"center",flexWrap:"wrap"}}>
      <motion.button whileHover={{y:-1,boxShadow:`0 6px 16px ${pal.gold}45`}} whileTap={{scale:0.97}} onClick={scatter}
        style={{padding:"0.62rem 1.15rem",background:pal.gold,border:"none",
          borderRadius:9,color:"#fff",fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",
          fontWeight:700,cursor:"pointer"}}>🎲 Scatter 5 points</motion.button>
      <motion.button whileHover={{y:-1}} whileTap={{scale:0.97}} onClick={resetPts}
        style={{padding:"0.62rem 1.15rem",background:"none",border:`1.5px solid ${pal.bdr}`,
          borderRadius:9,color:pal.ink2,fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",
          fontWeight:700,cursor:"pointer"}}>Reset</motion.button>
      {/* The square below is clickable, but nothing says so except the
          crosshair cursor. The pill goes once the first point lands. */}
      {points.length===0&&<span style={{display:"inline-flex",alignItems:"center",gap:"0.45rem",
        fontFamily:"'DM Mono',monospace",fontSize:"0.92rem",fontWeight:800,
        letterSpacing:"0.08em",textTransform:"uppercase",color:pal.gold,
        background:dark?`${pal.gold}22`:`${pal.gold}12`,border:`1.5px solid ${pal.gold}`,
        borderRadius:20,padding:"0.35rem 0.85rem"}}>
        <motion.span animate={{scale:[1,1.2,1]}} transition={{duration:1.5,repeat:Infinity,ease:"easeInOut"}}
          style={{display:"inline-block"}}>👆</motion.span>
        Or tap the square
      </span>}
      <div style={{marginLeft:"auto",fontFamily:"'DM Mono',monospace",fontSize:"1rem",
        color:pal.ink2,fontWeight:700}}>{points.length}/5 placed</div>
    </div>

    <div style={{borderRadius:16,overflow:"hidden",marginBottom:"1.1rem",
      boxShadow:dark?"0 10px 36px rgba(0,0,0,0.5)":"0 10px 30px rgba(0,0,0,0.13)"}}>
      {/* The square is 302px across at full size, SIZE plus twice PAD, inside
          a card with about 283px of room on a phone, so a fixed width pushes
          the page sideways. A viewBox with a fluid width keeps it at full
          size on a desktop and shrinks it to the card on a phone. */}
      <svg viewBox={`0 0 ${SIZE+PAD*2} ${SIZE+PAD*2}`} width={SIZE+PAD*2} height={SIZE+PAD*2}
        style={{display:"block",margin:"0 auto",maxWidth:"100%",height:"auto",
        background:dark?"#0f0d0a":"#fdfbf7",cursor:full?"default":"crosshair"}}
        onClick={addPoint}>
        <rect x={PAD} y={PAD} width={SIZE} height={SIZE} fill="none"
          stroke={pal.bdr} strokeWidth={2}/>
        {full&&<>
          <line x1={PAD+SIZE/2} y1={PAD} x2={PAD+SIZE/2} y2={PAD+SIZE} stroke={pal.navy} strokeWidth={1.5} strokeDasharray="5,4" opacity={0.55}/>
          <line x1={PAD} y1={PAD+SIZE/2} x2={PAD+SIZE} y2={PAD+SIZE/2} stroke={pal.navy} strokeWidth={1.5} strokeDasharray="5,4" opacity={0.55}/>
        </>}
        {crowdedPair&&(()=>{
          const pa=points[crowdedPair.a],pb=points[crowdedPair.b]
          return <line x1={PAD+pa.x*SIZE} y1={PAD+pa.y*SIZE} x2={PAD+pb.x*SIZE} y2={PAD+pb.y*SIZE}
            stroke="#c83030" strokeWidth={2.5}/>
        })()}
        {full&&[0,1,2,3].map(q=>{
          const cx=PAD+(q===0||q===2?SIZE*0.16:SIZE*0.84)
          const cy=PAD+(q===0||q===1?SIZE*0.16:SIZE*0.84)
          const n=quadCounts[q]
          const crowded=n>=2
          return <g key={q}>
            <circle cx={cx} cy={cy} r={13} fill={crowded?"#c83030":pal.card}
              stroke={crowded?"#c83030":pal.bdr} strokeWidth={1.5}/>
            <text x={cx} y={cy+6} textAnchor="middle" fontSize={16} fontFamily="'DM Mono',monospace"
              fontWeight={700} fill={crowded?"#fff":pal.ink2}>{n}</text>
          </g>
        })}
        {points.map((p,i)=>(
          <circle key={i} cx={PAD+p.x*SIZE} cy={PAD+p.y*SIZE} r={7.5}
            fill={crowdedPair&&(i===crowdedPair.a||i===crowdedPair.b)?"#c83030":pal.gold}
            stroke={dark?"#0f0d0a":"#fdfbf7"} strokeWidth={2.5}/>
        ))}
      </svg>
    </div>

    {full&&<div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.02rem",fontWeight:700,color:pal.ink2,
      textAlign:"center",marginBottom:"1rem"}}>
      The badge in each corner counts the points in that quarter-square, {quadCounts.join(" + ")}{" "}
      = 5, across only 4 boxes.
    </div>}

    {full&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,scale:[1,1.08,1],y:0}}
      transition={{duration:0.5}}
      style={{background:dark?`${pal.gold}14`:`${pal.gold}09`,border:`1.5px solid ${pal.gold}40`,
        borderRadius:11,padding:"0.85rem 1.1rem",marginBottom:"1.1rem",textAlign:"center"}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.45rem",fontWeight:800,color:pal.ink}}>
        Your crowded pair, distance <strong style={{color:"#c83030"}}>
        {crowdedPair?Math.hypot(points[crowdedPair.a].x-points[crowdedPair.b].x,points[crowdedPair.a].y-points[crowdedPair.b].y).toFixed(3):"…"}</strong>
      </div>
    </motion.div>}

    {full&&<Insight dark={dark} col={pal.gold} title="Holes, pigeons, bound"
      terms={[{sym:"Pigeonhole Principle",
        desc:"More items than containers ⇒ some container holds more than one. Always.",
        accent:pal.gold}]}>
      Two things happened here, and only one of them was clever.
      <br/><br/>
      <strong style={{color:pal.gold}}>Step 1, the actual pigeonhole:</strong> the 4
      quarter-squares are the holes, your 5 points are the pigeons. However you placed them,
      the 4 corner badges above had to add up to 5, and 4 boxes can't each hold just 1 when
      there are 5 to place. Some box was <em>forced</em> to get 2. With only 4 points, one per
      box is possible and nothing is forced, the 5th point is what makes it unavoidable. This
      step knows nothing about distance yet.
      <br/><br/>
      <strong style={{color:pal.gold}}>Step 2, plain geometry:</strong> once two points are
      stuck sharing one 0.5-side square, they cannot be farther apart than that square's
      corner-to-corner diagonal, <strong style={{color:pal.gold}}>0.5√2 ≈ 0.707</strong>.
      That part really is that simple. Pigeonhole's entire job was making sure step 2 always
      has two trapped points to measure. ∎
      <br/><br/>
      Six people, five points, same two-step shape, different costume: something forces a
      pair together (pigeonhole), then a separate, easier fact about pairs finishes the job.
    </Insight>}

    {full&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}
      style={{background:dark?`${pal.bronze}14`:`${pal.bronze}09`,border:`1.5px solid ${pal.bronze}35`,
        borderRadius:14,padding:"1.5rem 1.6rem",marginTop:"0.4rem",marginBottom:"1.3rem"}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.94rem",fontWeight:800,color:pal.bronze,
        textTransform:"uppercase",letterSpacing:"0.12em",marginBottom:"0.5rem"}}>Technique 2 of 2</div>
      <div style={{display:"flex",alignItems:"center",gap:"0.7rem",marginBottom:"0.9rem"}}>
        <div style={{width:5,height:30,borderRadius:3,background:pal.bronze,flexShrink:0}}/>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:700,color:pal.ink}}>
          Invariants, a preview
        </div>
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.95}}>
        Pigeonhole counts possibilities down to one. Its cousin, invariants, works differently:
        instead of counting, it goes hunting for a single quantity that <strong style={{color:pal.bronze}}>
        never changes</strong>, no matter which choices you make along the way, the same trick,
        in disguise, as the parity trap that made Loyd's sliding puzzle impossible right at the start.
        You'll get to build one yourself, from scratch, in the final challenge of this module.
      </div>

      {/* The module uses an invariant twice, in the sliding puzzle's parity
          and in the capstone's handshake challenge, and naming the recipe
          turns it from a trick you either think of or do not into a procedure
          the reader can run: name the quantity, check it survives one move,
          then compare start with target. */}
      <div style={{marginTop:"1.1rem",borderRadius:14,overflow:"hidden",
        border:`2px solid ${pal.navy}50`}}>
        <div style={{padding:"0.7rem 1.05rem",background:dark?`${pal.navy}18`:`${pal.navy}0c`,
          borderBottom:`1.5px solid ${pal.navy}35`,fontFamily:"'DM Mono',monospace",
          fontSize:"0.95rem",fontWeight:800,letterSpacing:"0.08em",textTransform:"uppercase",
          color:pal.navy}}>
          How you actually find one
        </div>
        <div style={{padding:"1.05rem",background:dark?"rgba(0,0,0,0.18)":"#fff"}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:700,
            color:pal.ink,lineHeight:1.45,marginBottom:"0.85rem"}}>
            Reach for an invariant when a problem asks{" "}
            <span style={{color:pal.navy}}>"can you ever get from here to there?"</span>
          </div>
          <div style={{display:"flex",flexDirection:"column",gap:"0.45rem",marginBottom:"0.9rem"}}>
            {[
              {n:"1",t:<>Name a quantity the moves might touch: a count, a total, a parity, a remainder.</>},
              {n:"2",t:<>Check it against <b style={{color:pal.navy}}>one single move</b>. If it survives one, it survives a million.</>},
              {n:"3",t:<>Compute it at the start and at the target. Different values means <b style={{color:pal.navy}}>you can never get there</b>, and you are done.</>},
            ].map(({n,t})=>(
              <div key={n} style={{display:"flex",gap:"0.8rem",alignItems:"flex-start",
                padding:"0.6rem 0.85rem",borderRadius:10,
                border:`1.5px solid ${pal.navy}35`,background:dark?`${pal.navy}0c`:`${pal.navy}06`}}>
                <div style={{flexShrink:0,width:28,height:28,borderRadius:"50%",background:pal.navy,
                  color:"#fff",display:"flex",alignItems:"center",justifyContent:"center",
                  fontFamily:"'DM Mono',monospace",fontWeight:800,fontSize:"1rem"}}>{n}</div>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.16rem",color:pal.ink,
                  lineHeight:1.6}}>{t}</div>
              </div>
            ))}
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.8}}>
            Step 2 is where all the power sits. Checking one move is finite work, and it buys you a
            statement about <b style={{color:pal.bronze}}>every sequence of moves that will ever
            exist</b>, which is why Loyd's puzzle fell to a single observation instead of a search.
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.16rem",color:pal.ink2,
            lineHeight:1.72,marginTop:"0.5rem"}}>
            Note what this can and cannot do: a mismatched invariant proves something is
            impossible, for good. A matching one proves nothing on its own, it only means this
            particular obstruction is not in the way.
          </div>
        </div>
      </div>
    </motion.div>}

    <SlideVerdict dark={dark}/>
    {full&&<Next dark={dark} onClick={next}/>}
  </>
}

// Hands-on jump: before the proof's third step is spelled out, the reader
// computes it on concrete numbers pulled straight from the problem, so that
// the other root of a quadratic being free once one of them is known is
// discovered by doing that arithmetic rather than by reading it described.
// It is a question like any other in the module, so it takes `flavour` and
// `bridge` and uses the flavour banner; the topic pill carries the "first",
// because doing this before reading the proof is the whole point of the
// block.
function VietaJumpTry({dark,pal,onSolved,flavour="predict",bridge,topic="Try the jump first"}){
  const tally = useSlideTallies()
  const[val,setVal]=useState("")
  const[res,setRes]=useState(null)
  const[tries,setTries]=useState(0)
  const[reaction,setReaction]=useState("")
  const correctMsgRef=useRef(-1)
  const wrongMsgRef=useRef(-1)
  function check(){
    if(!val.trim())return
    const v=parseFloat(val.replace(",","."))
    const ok=!isNaN(v)&&Math.abs(v-2)<0.001
    tally.mark("vieta", ok)
    setRes(ok)
    setTries(t=>t+1)
    setReaction(randomVariant(ok?CORRECT_LINES:OLY_WRONG_LINES,ok?correctMsgRef:wrongMsgRef))
    if(ok){playSound("discover");onSolved?.()}else playSound("wrong")
  }
  // "Just show me" hands the answer over and says so. Rolling a line from
  // CORRECT_LINES here would praise somebody for pressing the surrender
  // button, which is the sort of line that makes Pi stop being worth
  // listening to.
  function giveUp(){setRes(true);setReaction("Fine, I'll hand it over. Read the line below and the jump is yours next time it shows up.");onSolved?.()}
  return <div style={{background:dark?`${pal.gold}12`:`${pal.gold}08`,border:`1.5px solid ${pal.gold}40`,
    borderRadius:13,padding:"1.15rem 1.35rem",marginBottom:"1.1rem"}}>
    <CoachBridge dark={dark} bridge={bridge} answered={res!==null}/>
    <ChallengeBanner dark={dark} col={pal.gold} label={topic} flavour={flavour}/>
    {/* Every MCQ in this module goes through AskBlock, which separates the
        set-up from the ask; this prompt is hand-laid, so it gets the same two
        tiers by hand: the given quadratic and the root-sum fact quieter, the
        thing actually being asked last, emphasised, and big enough to be the
        prompt. */}
    <div style={{marginBottom:"0.9rem"}}>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.16rem",color:pal.ink2,lineHeight:1.72}}>
        x² − 32x + 60 = 0 has <strong style={{color:pal.gold}}>x = 30</strong> as one root (check it:
        30² − 32·30 + 60 = 900 − 960 + 60 = 0 ✓). Vieta's formulas guarantee the two roots of any
        quadratic x² − Sx + P = 0 always add up to S, which here is 32.
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.36rem",fontWeight:700,color:pal.ink,
        lineHeight:1.5,marginTop:"0.7rem",paddingLeft:"0.9rem",borderLeft:`4px solid ${pal.gold}`}}>
        One root is 30. What is the{" "}
        <span style={{color:pal.gold}}>other one</span>, exactly?
      </div>
    </div>
    <HintButton dark={dark} accent={pal.gold} hint="Everything you need is already on the line above, and none of it is P. Ask what is left of the sum once the root you were given has taken its share."/>
    <div style={{display:"flex",gap:"0.6rem",alignItems:"center",flexWrap:"wrap"}}>
      <input value={val} onChange={e=>{setVal(e.target.value);setRes(null)}} onKeyDown={e=>e.key==="Enter"&&check()}
        placeholder="the other root" autoFocus
        style={{width:150,padding:"0.6rem 0.9rem",borderRadius:8,
          border:`1.5px solid ${res===true?"#2D5A4E":res===false?"#A32D2D":pal.bdr}`,background:pal.card,color:pal.ink,
          fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",outline:"none",transition:"border-color 0.15s"}}/>
      <motion.button whileHover={{y:-1,boxShadow:`0 4px 12px ${pal.gold}45`}} whileTap={{scale:0.97}} onClick={check}
        style={{padding:"0.6rem 1.2rem",background:pal.gold,border:"none",borderRadius:8,color:"#fff",
          fontWeight:800,cursor:"pointer",fontFamily:"'DM Mono',monospace",fontSize:"1rem"}}>Check →</motion.button>
      {res===false&&tries>=1&&<motion.button initial={{opacity:0}} animate={{opacity:1}} whileHover={{opacity:0.8}}
        onClick={giveUp}
        style={{background:"none",border:"none",cursor:"pointer",color:pal.ink2,fontFamily:"'DM Mono',monospace",
          fontSize:"0.92rem",textDecoration:"underline",padding:0}}>Just show me →</motion.button>}
    </div>
    {/* The post-answer shape here matches the rest of the module: the point
        at heading size, then the working under How it follows. The wrong
        branch keeps its gate and its one-line nudge, because the answer here
        is a number the learner is meant to go back and get. */}
    {res!==null&&<motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
      style={{marginTop:"0.9rem",display:"flex",flexDirection:"column",gap:"0.7rem"}}>
      <Coach mood={res?"correct":"wrong"} message={reaction||(res?"That's it.":"No, not that one.")} size={50} showBubble={true} autoSpeak dark={dark}/>
      {res?<>
        <Takeaway dark={dark}>
          Know what two roots must add to, and know one of them, and the second root costs you a
          subtraction. No factoring, no discriminant, no guessing.
        </Takeaway>
        <ExplainPanel dark={dark} col={pal.gold}>
          <ExSteps dark={dark} accent={pal.gold} steps={[
            <>The roots are required to add to <strong>32</strong>, and one of them was handed to
              you as 30.</>,
            <>So the other is <strong>32 − 30 = 2</strong>, and the pair (30, 8) has just become
              (2, 8), one step down the chain the real proof walks: …, 2, 8, 30, 112, …</>,
          ]}/>
          <div style={{marginTop:"0.8rem"}}>
            That free second root is the entire engine behind{" "}
            <strong style={{color:pal.gold}}>Vieta jumping</strong>, and you are about to watch it
            drive the whole proof below.
          </div>
        </ExplainPanel>
      </>:(
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",lineHeight:1.75,color:pal.ink}}>
          No factoring needed here, just the one fact: both roots of this equation
          are required to sum to 32, and one of them is 30.
        </div>
      )}
    </motion.div>}
  </div>
}

// ── S7: Two problems worth knowing (one open, one solved by a spark) ─────
function Oly_S7({next,dark}){
  const pal=P(dark)
  const[jumpSolved,setJumpSolved]=useState(false)
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"})},[])
  useEffect(()=>{return piPresence("reading",9000)},[])

  return <>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <div style={{display:"flex",alignItems:"center",gap:"0.55rem",marginBottom:"0.5rem"}}>
        <div style={{width:"20px",height:"3px",borderRadius:"2px",background:pal.bronze,flexShrink:0}}/>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.84rem",fontWeight:700,
          color:pal.bronze,textTransform:"uppercase",letterSpacing:"0.17em"}}>
          Before You Compete
        </div>
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.5rem",fontWeight:800,
        color:pal.ink,lineHeight:1.2,letterSpacing:"-0.015em",marginBottom:"0.7rem"}}>
        One nobody has solved. One nobody skips.
      </div>
      {/* The two problems that are the two halves of this slide get one card
          each, matched to the colour each problem keeps below: navy for the
          unsolved one, gold for the solved one. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,
        color:pal.ink,lineHeight:1.5,marginBottom:"0.75rem"}}>
        Two problems worth sitting with before you compete.
      </div>
      <div style={{display:"flex",gap:"0.55rem",flexWrap:"wrap",marginBottom:"1rem"}}>
        {[
          {tag:"Never solved",col:pal.navy,icon:"🕳️",
           t:<>Not by you, not by anyone alive, which puts you in exactly the same position as the best mathematicians on Earth.</>},
          {tag:"Cracked by teenagers",col:pal.gold,icon:"⚡",
           t:<>Solved decades ago with a trick so unexpected the judges almost didn't believe it worked.</>},
        ].map(({tag,col,icon,t})=>(
          <div key={tag} style={{flex:1,minWidth:230,borderRadius:13,overflow:"hidden",
            border:`2px solid ${col}45`}}>
            <div style={{padding:"0.5rem 0.95rem",background:dark?`${col}18`:`${col}0b`,
              borderBottom:`1px solid ${col}28`,display:"flex",alignItems:"center",gap:"0.5rem",
              fontFamily:"'DM Mono',monospace",fontSize:"0.98rem",fontWeight:800,
              letterSpacing:"0.06em",textTransform:"uppercase",color:col}}>
              <span style={{fontSize:"1.05rem"}}>{icon}</span>{tag}
            </div>
            <div style={{padding:"0.75rem 0.95rem",background:dark?"rgba(0,0,0,0.18)":"#fff",
              fontFamily:"'Fraunces',serif",fontSize:"1.16rem",color:pal.ink,lineHeight:1.7}}>
              {t}
            </div>
          </div>
        ))}
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.18rem",
        color:pal.ink,lineHeight:1.78,marginBottom:"1.5rem"}}>
        Following the second one is well within reach.{" "}
        <strong style={{color:pal.gold}}>Finding it yourself, cold, is a different story</strong>,
        and that gap is exactly what practice closes.
      </div>
    </motion.div>

    <div style={{marginBottom:"1.1rem"}}>
      <div style={{display:"flex",alignItems:"center",gap:"0.7rem",marginBottom:"0.9rem"}}>
        <div style={{width:5,height:30,borderRadius:3,background:pal.navy,flexShrink:0}}/>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:700,color:pal.ink}}>
          Unsolved: how many people force five?
        </div>
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.8}}>
        You already met this question in miniature. Invite 6 people to a party and you're
        guaranteed 3 mutual friends or 3 mutual strangers; that number, 6, is called{" "}
        <strong style={{color:pal.navy}}>R(3,3)</strong>. Ask the same question for groups of
        five instead of three, the smallest party size that guarantees 5 mutual friends or 5
        mutual strangers, and you get R(5,5). Mathematicians have been hunting for that exact
        number since the 1950s.
      </div>
    </div>

    <Insight dark={dark} col={pal.navy} title="R(5,5): nobody knows"
      terms={[{sym:"43 ≤ R(5,5) ≤ 46",desc:"the exact value is still unknown, as of the most recent published bound",accent:pal.navy}]}>
      That's it. That's the whole state of human knowledge on the question: somewhere between
      43 and 46, and nobody, not with pen and paper, not with the world's fastest computers,
      has managed to pin down which one. The lower bound has stood since 1989; the upper bound
      was only tightened to 46 as recently as 2024.
      <br/><br/>
      Paul Erdős, one of the most prolific mathematicians of the 20th century, put it like this:
      if aliens landed and threatened to destroy Earth unless we handed them the exact value of
      R(5,5), he said, we should throw every mathematician and every computer we have at the
      problem, we'd probably get there in time. But if they asked for R(6,6) instead, he said
      our best move would be to attack the aliens, because we have no realistic hope of finding
      it first.
      <br/><br/>
      You understand this question completely, it's the identical idea as the party you already
      solved, just asking for five instead of three. That's the strange, humbling part about the
      genuinely open problems in this corner of mathematics: the statement is simple enough for
      anyone to follow, and it has still defeated every mathematician who's tried, for over
      seventy years running.
    </Insight>

    <div style={{marginBottom:"1.1rem"}}>
      <div style={{display:"flex",alignItems:"center",gap:"0.7rem",marginBottom:"0.9rem"}}>
        <div style={{width:5,height:30,borderRadius:3,background:pal.gold,flexShrink:0}}/>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:700,color:pal.ink}}>
          Solved, by a stroke of genius
        </div>
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.8}}>
        In 1988, Problem 6 asked competitors to prove: if a and b are positive integers and{" "}
        <strong style={{color:pal.gold}}>ab+1 divides a²+b²</strong>, then the quotient{" "}
        <strong style={{color:pal.gold}}>(a²+b²)/(ab+1)</strong> is always a perfect square. The
        organizers were so unsure of it that they sent it to four professional number theorists,
        who worked on it for six hours and got nowhere. The jury included it anyway. Eleven
        teenagers still walked away with a perfect score.
      </div>
    </div>

    <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.8,marginBottom:"1.1rem"}}>
      A quick check first, so this isn't just a claim: take a=8, b=30. Then ab+1 = 241, and
      a²+b² = 964, and 964/241 = 4, a perfect square. It works. But checking cases will never
      prove it works for <em>every</em> pair, and there's no obvious way to expand the algebra
      and see a square fall out. The direct approach goes nowhere, which is exactly why the
      professionals got stuck. The proof needs one unusual weapon, and you can put your hands on
      the exact move it hinges on before reading a single word about it.
    </div>

    {/* `predict`: this arrives deliberately BEFORE the proof names the
        technique, so the learner runs the move once before being told what it
        is called. */}
    <VietaJumpTry dark={dark} pal={pal} onSolved={()=>setJumpSolved(true)}
      flavour="predict"
      bridge="A divisibility condition on two integers looks nothing like a quadratic until you hold one of them still. The other is then a root of one, and the root beside it is a second pair obeying it."/>

    {jumpSolved&&<Insight dark={dark} col={pal.gold} title="Vieta jumping"
      terms={[
        {sym:"Contradiction",desc:"assume the claim is false, then chase that assumption until it breaks",accent:pal.gold},
        {sym:"Extremal principle",desc:"among every counterexample, pin down the single smallest one",accent:pal.gold},
        {sym:"Vieta's formulas",desc:"a quadratic's two roots sum and multiply to fixed values, know one, get the other free",accent:pal.gold},
        {sym:"Infinite descent",desc:"a counterexample that always spawns a smaller one can't exist at all",accent:pal.gold},
      ]}>
      That's the whole engine, and you just ran it yourself: one root of a quadratic hands you the
      other, no factoring required. Wrap that move in three more ideas and it's strong enough to
      prove the entire claim. Here's the full chain, in order.
      <div style={{display:"flex",flexDirection:"column",gap:"0",margin:"1rem 0"}}>
        {[
          {n:1,label:"Contradiction",body:<>assume the claim is
            false. Some pair (a, b) gives a quotient k = (a²+b²)/(ab+1) that is <em>not</em> a
            perfect square. If that assumption can be walked into a wall, the claim survives.</>},
          {n:2,label:"The extremal principle",body:<>many pairs
            might produce this same non-square k. Instead of an arbitrary one, pin down the single
            pair with the smallest sum a+b. Some pair has to be smallest; this costs nothing, and
            it gives one concrete pair to actually reason about.</>},
          {n:3,label:"Vieta's formulas make the jump",body:<>the
            divisibility condition rearranges into a² − k·b·a + (b²−k) = 0, an ordinary quadratic
            in a, treating b and k as fixed, the exact shape you just solved by hand above. Your
            minimal pair's a is one root of it, so the other root is simply a′ = k·b − a, free, no
            factoring needed. Since k, b and a are all whole numbers, a′ is automatically a whole
            number too. Paired with b, it produces the exact same quotient k.</>},
          {n:4,label:"Infinite descent closes it",body:<>that new
            pair (a′, b) turns out smaller than the one you picked in Step 2, contradicting your
            choice of the smallest. The only escape is a′ = 0, but plugging that in forces k = b²
            outright, a perfect square, contradicting Step 1 instead. Every path dead-ends. A
            counterexample that always manufactures a strictly smaller counterexample can never
            get started in the first place, so k was a perfect square all along. ∎</>},
        ].map((s,i)=>(
          <motion.div key={s.n} initial={{opacity:0,x:-10}} animate={{opacity:1,x:0}}
            transition={{delay:i*0.08,duration:0.4}}
            style={{display:"flex",gap:"0.9rem",alignItems:"flex-start",
              background:dark?`${pal.gold}14`:`${pal.gold}0a`,
              border:`1.5px solid ${pal.gold}35`,
              borderRadius:i===0?"11px 11px 0 0":i===3?"0 0 11px 11px":0,
              borderTop:i>0?"none":undefined,
              padding:"0.85rem 1.1rem"}}>
            <div style={{flexShrink:0,width:30,height:30,borderRadius:"50%",
              background:pal.gold,color:"#fff",display:"flex",alignItems:"center",justifyContent:"center",
              fontFamily:"'DM Mono',monospace",fontWeight:800,fontSize:"1.1rem",boxShadow:`0 2px 8px ${pal.gold}55`}}>
              {s.n}
            </div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.78}}>
              <strong style={{color:pal.gold}}>{s.label}:</strong> {s.body}
            </div>
          </motion.div>
        ))}
      </div>
      None of those four moves belongs only to this problem. Contradiction, the extremal
      principle, Vieta's formulas, and infinite descent are some of the most reused tools in
      olympiad mathematics; this proof is just an unusually clean example of chaining all four
      together. Recognising when a problem is shaped for that chain is a skill built by seeing
      it more than once, not a spark you either have or don't.
    </Insight>}

    <SlideVerdict dark={dark}/>
    {jumpSolved&&<Next dark={dark} onClick={next}/>}
  </>
}

const OLY_CHALLENGES=[
  {id:"A",label:"Challenge A",tech:"Pigeonhole",col:"gold",icon:"🕳️",
   claim:"Among any 5 integers, two of them have a difference divisible by 4.",
   context:"The exact idea from the square you played with in the combinatorics tour, 5 pigeons, fewer holes, aimed at a brand-new question.",
   hint:"Divide each of the five by 4 and keep only the leftover. Now count how many different leftovers there even are, and put that number next to five.",
   fun:"Sort into remainder classes, then pigeonhole. That pair is one of the most reused moves in all of olympiad number theory, and once you have seen it you stop being able to un-see it.",
   insightTitle:"Pigeons and holes",
   // Leads with the count that decides it, four leftovers and five numbers,
   // and the pigeon-and-hole casting arrives after: the metaphor is the label
   // for the argument, not the argument.
   body:<>Divide by 4 and there are only four possible leftovers: 0, 1, 2, 3. You were handed
     five numbers. Two of them have to land on the same leftover, and no choice of five numbers
     can dodge that. Pigeonhole, with the remainders as the holes.
     <br/><br/>
     And two numbers with the same remainder mod 4 have a difference that leaves remainder 0,
     which is the long way of saying a − b is a multiple of 4. ∎</>},
  {id:"B",label:"Challenge B",tech:"Invariants",col:"bronze",icon:"🔗",
   claim:"In any group of people who shake hands with each other, the number of people who shook an odd number of hands is even.",
   context:"Same family as the invariants preview from that same combinatorics stop; this time you build the whole argument yourself, from scratch.",
   hint:"Add up the number of handshakes each person made. What does that total count, exactly?",
   fun:"This is the Handshake Lemma, the first real theorem most people meet in graph theory, and it falls out of one clean invariant: the sum of degrees is always even.",
   insightTitle:"The quantity worth tracking",
   // Leads with the one load-bearing fact, that a handshake adds 2, and does
   // not name the total degree at all: the name is not what the argument
   // needs.
   body:<>Every handshake adds exactly 2 to the tally, one for each hand in it. So add up how
     many hands each person shook and the total cannot come out odd, whatever the group got up
     to: it is always 2 × (number of handshakes).
     <br/><br/>
     Now the people who shook an even number contribute an even amount between them, so whatever
     is left over for the odd-number people is even too. And a pile of odd numbers only adds up
     to something even when there is an even number of them in the pile. ∎</>},
  {id:"C",label:"Challenge C",tech:"AM–GM",col:"navy",icon:"⚖️",
   claim:"For positive reals a, b, c with a + b + c = 3, prove that abc ≤ 1.",
   context:"The AM-GM inequality from the algebra tour stop, back again, same fixed-sum-bounds-product shape, now with three numbers instead of two.",
   hint:"That a + b + c = 3 is not decoration. Without it abc can be as large as you like. So you want the tool that eats a sum and hands back something about a product.",
   fun:"This is the three-variable heartbeat of thousands of olympiad algebra problems: fixed sum, bounded product, equality when everything is equal, a = b = c = 1 here.",
   insightTitle:"Spotting the shape",
   terms:[{sym:"(a+b+c)/3 ≥ ∛(abc)",desc:"AM-GM for three numbers, equality exactly when a=b=c"}],
   body:<>A fixed sum and a product you want to bound. That is the shape AM-GM was built for,
     and it is the whole of the problem.
     <br/><br/>
     Since a + b + c = 3, the left side is 3/3 = 1, so 1 ≥ ∛(abc). Cube both sides and 1 ≥ abc,
     which is the claim, with equality at a = b = c = 1. ∎</>},
]

// ── S8: Now compete, capstone ────────────────────────────────────────────
function Oly_S8({next,dark,onGoToPractice}){
  const pal=P(dark)
  const[chosen,setChosen]=useState(null)
  const[revealed,setRevealed]=useState({})
  const[celebrated,setCelebrated]=useState(false)
  const cardRefs=useRef({})
  const later=useTimers()
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"})},[])
  useEffect(()=>{return piPresence("exploring",9000)},[])

  const solvedCount=Object.values(revealed).filter(Boolean).length

  useEffect(()=>{
    if(solvedCount===OLY_CHALLENGES.length&&!celebrated){
      setCelebrated(true)
      coachSay?.("celebrate","Three real competition ideas, start to finish, and none of them handed to you.")
    }
  },[solvedCount])

  // Opening a card gives the claim, the context and the hint; the working
  // waits behind a deliberate press, so Pi's line about taking a real swing
  // lands while there is still something to swing at, and the slide's own
  // instruction to sit with each claim has the interface backing it up.
  function peek(id){setRevealed(r=>r[id]?r:{...r,[id]:true})}
  function open(id){
    const opening=chosen!==id
    setChosen(opening?id:null)
    // coachSay must not fire inside this updater. An updater must be a pure
    // function of the previous state, and React may run it twice for one
    // update, as it does in StrictMode, so Pi could announce the same
    // challenge twice at once. The "first time only" test reads `revealed`
    // directly here and the speech happens outside the updater.
    if(opening&&!revealed[id]){
      const ch=OLY_CHALLENGES.find(c=>c.id===id)
      if(ch) coachSay?.("thinking",`${ch.tech} is the family this one is in. Take a real swing before you ask for the working.`)
    }
    // Opening a card can collapse whichever card was open before it,
    // removing a large block of content above, which lets the browser's own
    // scroll-anchoring land you mid-way through the newly opened content
    // instead of at its top. The scroll is taken over explicitly once the new
    // layout has settled, and routed through the module's `later`, so leaving
    // the slide inside the delay does not leave a timer scrolling a tree that
    // is no longer on screen.
    if(opening){
      requestAnimationFrame(()=>{
        later(()=>{
          const el=cardRefs.current[id]
          if(el)el.scrollIntoView({behavior:"smooth",block:"start"})
        },60)
      })
    }
  }

  return <>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <div style={{display:"flex",alignItems:"center",gap:"0.55rem",marginBottom:"0.5rem"}}>
        <div style={{width:"20px",height:"3px",borderRadius:"2px",background:pal.bronze,flexShrink:0}}/>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.84rem",fontWeight:700,
          color:pal.bronze,textTransform:"uppercase",letterSpacing:"0.17em"}}>
          Now Compete
        </div>
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.5rem",fontWeight:800,
        color:pal.ink,lineHeight:1.2,letterSpacing:"-0.015em",marginBottom:"0.7rem"}}>
        Three problems. Your move.
      </div>
      {/* The four ideas being recapped become four chips, each in the colour
          of the slide it came from, and the instruction for this slide stands
          on its own where it can be read. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.18rem",
        color:pal.ink2,lineHeight:1.8,marginBottom:"0.65rem"}}>
        Four territories behind you, and four ideas picked up on the way through.
      </div>
      <div style={{display:"flex",gap:"0.45rem",flexWrap:"wrap",marginBottom:"0.85rem"}}>
        {[
          {t:"Loyd's parity trap",col:pal.navy},
          {t:"A pigeonhole bound",col:pal.gold},
          {t:"An invariant",col:pal.bronze},
          {t:"AM–GM's equality case",col:pal.gold},
        ].map(({t,col},i)=>(
          <motion.span key={i} initial={{opacity:0,scale:0.9}} animate={{opacity:1,scale:1}}
            transition={{delay:0.08+i*0.07,type:"spring",stiffness:320}}
            style={{padding:"0.45rem 0.9rem",borderRadius:999,fontFamily:"'Fraunces',serif",
              fontSize:"1.12rem",fontWeight:700,color:col,
              border:`1.5px solid ${col}`,background:dark?`${col}16`:`${col}0b`}}>
            {t}
          </motion.span>
        ))}
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,
        color:pal.ink,lineHeight:1.55,marginBottom:"1.3rem"}}>
        Three real competition problems below, one per family.{" "}
        <span style={{color:pal.gold}}>Sit with each claim for a minute before you open it</span>.
        Have a genuine go. Then read how the idea cracks it.
      </div>
    </motion.div>

    <div style={{display:"flex",gap:"0.8rem",marginBottom:"1.4rem",alignItems:"center",justifyContent:"center"}}>
      {OLY_CHALLENGES.map((ch,i)=>{
        const c=pal[ch.col]
        const done=revealed[ch.id]
        const active=chosen===ch.id
        return <React.Fragment key={ch.id}>
          {i>0&&<div style={{width:28,height:2,background:pal.bdr,flexShrink:0}}/>}
          <motion.div animate={active?{scale:1.08}:{scale:1}}
            style={{width:52,height:52,borderRadius:"50%",flexShrink:0,display:"flex",
            alignItems:"center",justifyContent:"center",fontFamily:"'DM Mono',monospace",
            fontSize:"1.15rem",fontWeight:700,
            background:done?c:active?`${c}22`:pal.bg2,
            border:`2px solid ${done||active?c:pal.bdr}`,
            color:done?"#fff":active?c:pal.ink2,
            boxShadow:done?`0 4px 14px ${c}55`:"none"}}>
            {done?"✓":ch.id}
          </motion.div>
        </React.Fragment>
      })}
    </div>

    {OLY_CHALLENGES.map(ch=>{
      const isOpen=chosen===ch.id
      const done=!!revealed[ch.id]
      const c=pal[ch.col]
      return <div key={ch.id} ref={el=>{cardRefs.current[ch.id]=el}}
        style={{marginBottom:"1rem",borderRadius:15,overflow:"hidden",
        border:`1.5px solid ${done||isOpen?c+"60":pal.bdr}`,borderLeft:`5px solid ${c}`,
        boxShadow:isOpen?`0 8px 26px ${c}25`:`0 2px 10px ${c}12`}}>
        <motion.button whileHover={{opacity:0.94,y:-2,boxShadow:`0 6px 18px ${c}22`}} whileTap={{scale:0.995}} onClick={()=>open(ch.id)}
          style={{width:"100%",textAlign:"left",padding:"1.25rem 1.4rem",
            background:done||isOpen?`${c}16`:pal.card,
            border:"none",cursor:"pointer",display:"flex",justifyContent:"space-between",alignItems:"flex-start",gap:"1rem"}}>
          <div style={{display:"flex",gap:"0.9rem",alignItems:"flex-start"}}>
            <span style={{fontSize:"1.7rem",flexShrink:0,marginTop:"0.1rem"}}>{ch.icon}</span>
            <div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.98rem",color:c,fontWeight:800,
                textTransform:"uppercase",letterSpacing:"0.08em",marginBottom:"0.6rem"}}>{ch.label} · {ch.tech}</div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.82rem",color:c,fontWeight:700,
                background:`${c}1c`,display:"inline-block",padding:"0.18rem 0.55rem",borderRadius:6,
                textTransform:"uppercase",letterSpacing:"0.08em",marginBottom:"0.5rem"}}>Claim</div>
              {/* The claim is the object the reader is being asked to sit
                  with, so it reads a clear step above the card's labels. */}
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.45rem",fontWeight:600,color:pal.ink,lineHeight:1.5}}>
                {ch.claim}
              </div>
            </div>
          </div>
          <div style={{fontSize:"1.3rem",color:c,flexShrink:0,fontWeight:700}}>{done?"✓":isOpen?"▾":"▸"}</div>
        </motion.button>

        {isOpen&&<div style={{padding:"0 1.25rem 1.25rem"}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.18rem",color:c,lineHeight:1.65,
            fontStyle:"italic",marginBottom:"0.9rem"}}>
            {ch.context}
          </div>
          <HintButton hint={ch.hint} dark={dark} accent={c}/>
          {!done?(
            <motion.button whileHover={{y:-2,boxShadow:`0 10px 26px ${c}45`}} whileTap={{scale:0.98}}
              onClick={()=>peek(ch.id)}
              animate={{boxShadow:[`0 0 0 0 ${c}00`,`0 0 0 8px ${c}22`,`0 0 0 0 ${c}00`]}}
              transition={{boxShadow:{duration:2.4,repeat:Infinity,ease:"easeInOut"}}}
              style={{width:"100%",padding:"0.95rem 1.1rem",borderRadius:13,cursor:"pointer",
                border:`2px solid ${c}`,background:dark?`${c}1c`:`${c}0d`,color:c,
                fontFamily:"'DM Mono',monospace",fontSize:"1.02rem",fontWeight:800,
                letterSpacing:"0.04em",display:"flex",alignItems:"center",justifyContent:"center",
                gap:"0.6rem"}}>
              <span aria-hidden="true" style={{fontSize:"1.15rem"}}>🔓</span>
              I've had a go, show me how it cracks →
            </motion.button>
          ):(<>
            <Insight dark={dark} col={c} title={ch.insightTitle}
              terms={ch.terms?.map(t=>({...t,accent:c}))}>{ch.body}</Insight>

            <Medal dark={dark}/>
            <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}} transition={{delay:0.2}}
              style={{padding:"1rem 1.2rem",borderRadius:11,marginTop:"0.6rem",
                background:dark?`${c}16`:`${c}0c`,
                border:`1.5px solid ${c}40`,display:"flex",gap:"0.75rem",alignItems:"flex-start"}}>
              <span style={{fontSize:"1.35rem",flexShrink:0}}>✦</span>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.18rem",color:pal.ink,
                lineHeight:1.75,fontStyle:"italic"}}>{ch.fun}</div>
            </motion.div>
          </>)}
        </div>}
      </div>
    })}

    {solvedCount===OLY_CHALLENGES.length&&<motion.div initial={{opacity:0,y:10,scale:0.97}} animate={{opacity:1,y:0,scale:1}}
      transition={{duration:0.5}}
      style={{background:dark?`linear-gradient(135deg,${pal.gold}20,${pal.navy}14)`:`linear-gradient(135deg,${pal.gold}16,${pal.navy}0c)`,
        border:`1.5px solid ${pal.gold}50`,borderRadius:16,padding:"1.6rem 1.5rem",
        marginTop:"0.6rem",marginBottom:"1.1rem",textAlign:"center"}}>
      <div style={{fontSize:"2.6rem",marginBottom:"0.4rem"}}>🏆</div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"2rem",fontWeight:800,color:pal.gold,marginBottom:"0.6rem",letterSpacing:"-0.015em"}}>
        Three for three.
      </div>
      {/* The sentence that names the module's actual thread is lifted out of
          the closing paragraph and set on its own, above the support
          lines. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.18rem",color:pal.ink,lineHeight:1.8,
        maxWidth:540,margin:"0 auto 0.85rem"}}>
        Pigeonhole, an invariant, and AM–GM: three completely different families of thought, each
        one turning an overwhelming space of possibilities into{" "}
        <strong style={{color:pal.gold}}>one clean, checkable fact</strong>.
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:700,color:pal.ink,
        lineHeight:1.5,maxWidth:540,margin:"0 auto 0.6rem"}}>
        That collapse, from <span style={{color:pal.ink2}}>"too many cases"</span> to{" "}
        <span style={{color:pal.gold}}>"one certain statement"</span>, is the real thread running
        through this whole module.
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.16rem",color:pal.ink2,lineHeight:1.75,
        maxWidth:540,margin:"0 auto"}}>
        And that is the difference between a proof that feels like an idea and one that feels like a chore.
      </div>
    </motion.div>}

    <SlideVerdict dark={dark}/>
    <Next dark={dark} onClick={onGoToPractice} label="Go to practice →"/>
  </>
}











function buildSlides(dark){const pal=P(dark);return[
  {accent:pal.gold,content:({next,dark})=><Oly_S1 next={next} dark={dark}/>},
  {accent:pal.navy,content:({next,dark})=><Oly_S2 next={next} dark={dark}/>},
  {accent:pal.gold,content:({next,dark})=><Oly_S3 next={next} dark={dark}/>},
  {accent:pal.navy,content:({next,dark})=><Oly_S4 next={next} dark={dark}/>},
  {accent:pal.bronze,content:({next,dark})=><Oly_S5 next={next} dark={dark}/>},
  {accent:pal.gold,content:({next,dark})=><Oly_S6 next={next} dark={dark}/>},
  {accent:pal.bronze,content:({next,dark})=><Oly_S7 next={next} dark={dark}/>},
  {accent:pal.navy,content:({next,dark,onGoToPractice})=><Oly_S8 next={next} dark={dark} onGoToPractice={onGoToPractice}/>},
]}

export default function OlympicModule({sent,mode,darkMode,onComplete,onGoToPractice,startSlide,onSlideChange}){
  // Re-entering the chapter starts the slide tallies from nothing.
  useEffect(()=>{ resetTally() },[])
  // `sent` is set when the reader was aimed at a specific slide from outside
  // the chapter (the beliefs panel's "Take it apart", which knows which slide
  // dismantles the belief). Such a visit opens straight into the Learn view
  // rather than this component's own landing page, because being sent
  // somewhere and then asked where you want to go is not a deep link.
  const pal=P(darkMode);const[view,setView]=useState(mode==="practice"?"practice":(sent?"learn":"landing"));const[slide,setSlide]=useState(startSlide||0);const slides=buildSlides(darkMode)
  // The two deferred scroll-to-top calls below run through `later`, so
  // navigating away from the module inside the 80ms window does not leave a
  // timer scrolling a page this module no longer owns.
  const later=useTimers()
  // `visited` tracks every slide index reached in this Learn session, and
  // the render below keeps each of those mounted permanently, hidden with CSS
  // `display` when it is not the current one, so its internal state sits
  // untouched until the reader scrolls back to it. Giving the visible slide's
  // subtree a `key={slide}` inside AnimatePresence instead unmounts it the
  // moment the reader leaves and builds a brand new one, with fresh useState
  // everywhere, on the way back, which resets every answered question, every
  // puzzle move and every opened territory card. A slide never reached stays
  // unmounted, so nothing narrates or plays a sound ahead of the reader.
  const[visited,setVisited]=useState(()=>new Set([startSlide||0]))
  // `visited` has to be extended here and not only in goNext: arriving at a
  // slide by Previous, or resuming a saved session at an index nobody walked
  // to in this session, otherwise moves `slide` to an index the render guard
  // below still considers unvisited and the page comes back empty with only
  // the header on it. Tracking the current slide covers every route in,
  // including ones added later.
  useEffect(()=>{ setVisited(v=>v.has(slide)?v:new Set(v).add(slide)) },[slide])
  useEffect(()=>{ if(view==="landing"||view==="practice")return; onSlideChange?.(slide, slides.length) }, [slide, view])
  useEffect(()=>{piSilence();stopSpeaking()},[])
  function goNext(){
    if(slide===slides.length-1){onComplete?.();return}
    stopSpeaking()
    const nextSlide=Math.min(slide+1,slides.length-1)
    setSlide(nextSlide)
    setVisited(v=>v.has(nextSlide)?v:new Set(v).add(nextSlide))
    later(()=>{window.scrollTo({top:0,behavior:"smooth"});document.documentElement.scrollTo({top:0,behavior:"smooth"});document.body.scrollTo({top:0,behavior:"smooth"})},80)
  }
  function goToPractice(){onComplete?.();onGoToPractice?.()}
  if(view==="landing")return(
    <motion.div initial={{opacity:0,y:16}} animate={{opacity:1,y:0}} style={{maxWidth:720,margin:"0 auto",padding:"1rem"}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.78rem",letterSpacing:"0.2em",textTransform:"uppercase",color:pal.bronze,marginBottom:"0.6rem"}}>Olympiad Mathematics</div>

      <div style={{display:"flex",alignItems:"center",gap:"1.2rem",flexWrap:"wrap",marginBottom:"1rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.6rem",fontWeight:500}}>
          <span style={{color:pal.gold}}>a</span><span style={{color:pal.ink}}>²+</span>
          <span style={{color:pal.navy}}>b</span><span style={{color:pal.ink}}>²≥2</span>
          <span style={{color:pal.bronze}}>ab</span>
        </div>
        <motion.div initial={{opacity:0,scale:0.6,rotate:-8}} animate={{opacity:0.8,scale:1,rotate:-8}}
          transition={{duration:0.6,delay:0.35,ease:"easeOut"}}
          style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:700,color:pal.navy,
            border:`2.5px solid ${pal.navy}`,borderRadius:6,padding:"0.15rem 0.55rem",flexShrink:0}}>∎</motion.div>
      </div>

      <h1 style={{fontFamily:"'Fraunces',serif",fontSize:"2.2rem",fontWeight:700,color:pal.ink,marginBottom:"0.6rem",lineHeight:1.2}}>One idea can outrun a thousand calculations.</h1>
      <p style={{fontSize:"1.15rem",color:pal.ink2,lineHeight:1.9,marginBottom:"1.6rem",maxWidth:560}}>In 1880 a puzzle-maker offered $1,000 to anyone who could solve a simple sliding-tile puzzle. He never paid a cent, because a four-line argument proves it's impossible. That's the sport hiding in here, played every year at the IMO, in over a hundred countries, with no calculators and no formulas to memorise. What it is, the four territories it spans, and sixty years of history behind it.</p>

      <div style={{display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:"0.6rem",marginBottom:"2rem"}}>
        {[
          {icon:"🏆",label:"IMO problems"},
          {icon:"🧠",label:"Proof techniques"},
          {icon:"🥇",label:"Competition strategy"},
          {icon:"🌍",label:"Olympiads worldwide"},
        ].map((app,i)=>(
          <motion.div key={app.label} initial={{opacity:0,y:10}} animate={{opacity:1,y:0}} transition={{delay:0.5+i*0.08}}
            style={{background:pal.card,border:`1px solid ${pal.bdr}`,borderRadius:12,padding:"0.7rem 0.4rem",textAlign:"center"}}>
            <div style={{fontSize:"1.4rem",marginBottom:"0.25rem"}}>{app.icon}</div>
            <div style={{fontSize:"0.8rem",color:pal.ink2,lineHeight:1.3}}>{app.label}</div>
          </motion.div>
        ))}
      </div>

      {/* The one strip on this screen that knows who is arriving. */}
      <ChapterVoice n={20} dark={darkMode} style={{marginBottom:"1.8rem"}}
        first={<>Olympiad problems are not harder exercises. They are problems where <b style={{color:pal.ink}}>the method is not given to you</b>, and this chapter is about how people find one anyway.</>}/>

      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"1rem"}}>
        {[{key:"learn",icon:"🏆",label:"Learn",accent:pal.gold,desc:"What this sport actually is, a tour of its four territories, and the history behind it."},
          {key:"practice",icon:"⚡",label:"Practice",accent:pal.navy,desc:"Sixteen problems spanning the chapter, three lives, and a streak that gets noticed."}]
          .map(({key,icon,label,desc,accent})=><motion.button key={key} whileHover={{y:-3,boxShadow:`0 12px 32px ${accent}33`}} whileTap={{scale:0.97}} onClick={()=>key==="learn"?setView("learn"):onGoToPractice?.()} style={{background:pal.card,border:`2px solid ${pal.bdr}`,borderTop:`4px solid ${accent}`,borderRadius:16,padding:"1.5rem 1.2rem",cursor:"pointer",textAlign:"left"}}>
            <div style={{fontSize:"1.9rem",marginBottom:"0.5rem"}}>{icon}</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,marginBottom:"0.4rem"}}>{label}</div>
            <div style={{fontSize:"1.02rem",color:pal.ink2,lineHeight:1.6}}>{desc}</div>
          </motion.button>)}
      </div>
    </motion.div>
  )
  
  function goPrevOrExit(){stopSpeaking();piSilence();if(slide>0){setSlide(s=>Math.max(s-1,0));later(()=>{window.scrollTo({top:0,behavior:"smooth"});document.documentElement.scrollTo({top:0,behavior:"smooth"});document.body.scrollTo({top:0,behavior:"smooth"})},80)}else{setView("landing")}}
  return<div><div style={{display:"flex",alignItems:"center",gap:"1rem",maxWidth:720,margin:"0 auto",marginBottom:"1rem"}}><motion.button whileHover={{scale:1.03,x:-2,boxShadow:`0 4px 14px ${pal.bronze}28`}} whileTap={{scale:0.96}} onClick={goPrevOrExit} style={{background:`${pal.bronze}14`,border:`1.5px solid ${pal.bronze}50`,borderRadius:10,padding:"0.5rem 1rem",color:pal.bronze,fontSize:"0.76rem",fontWeight:600,fontFamily:"'DM Mono',monospace",letterSpacing:"0.08em",textTransform:"uppercase",cursor:"pointer",minHeight:40,display:"flex",alignItems:"center",gap:"0.4rem",boxShadow:`0 2px 8px ${pal.bronze}14`}}><span aria-hidden="true">←</span> Previous</motion.button><div style={{flex:1,height:1,background:`linear-gradient(90deg,transparent,${pal.bdr},transparent)`}}/><div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",color:pal.ink2,flexShrink:0}}>{slide+1} / {slides.length}</div></div>
    {/* Every slide the reader has ever reached stays mounted here
        permanently, display:none when it is not the current one, instead of
        being swapped for a fresh instance on every navigation, so Previous
        returns to exactly how that slide was left. Framer Motion still plays
        each slide's enter animation, but only the one time it first mounts:
        flipping `display` on an already-mounted node never re-triggers the
        initial-to-animate transition, so revisiting shows it instantly,
        mid-progress, with no replayed intro or replayed coach narration. */}
    <div style={{position:"relative",maxWidth:720,margin:"0 auto"}}>
      {slides.map((s,i)=>{
        if(!visited.has(i) && i!==slide) return null
        return(
          <div key={i} style={{display:i===slide?"block":"none"}}>
            <motion.div
              initial={{opacity:0,y:24,scale:0.98}}
              animate={{opacity:1,y:0,scale:1}}
              transition={{duration:0.32,ease:[0.25,0.46,0.45,0.94]}}
              style={{background:pal.card,border:`1px solid ${pal.bdr}`,borderTop:`3px solid ${s.accent}`,borderRadius:18,padding:"2.2rem 2.4rem",boxShadow:darkMode?"0 8px 48px rgba(0,0,0,0.5)":"0 8px 48px rgba(0,0,0,0.08)"}}>
              <SlideScope id={"m20s"+i}>{s.content({next:goNext,onGoToPractice:goToPractice,onComplete,dark:darkMode})}</SlideScope>
            </motion.div>
          </div>
        )
      })}
    </div>
  </div>
}
