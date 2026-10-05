import { useState, useEffect, useRef, createContext, useContext } from "react"
import { motion, AnimatePresence } from "framer-motion"
import { coachSay, piPresence, piSilence } from "../CoachOverlay"
import { stopSpeaking, CoachRead } from "../Coach"
import Coach from "../Coach"
import { CoachGuide } from "../CoachCompanion"
import AskBlock from "../AskBlock"
import ChapterVoice from "../ChapterVoice"

const P = (dark) => ({
  ink:  dark?"#e8e0d4":"#1a1814", ink2:dark?"#9e9080":"#4a4540",
  bg2:  dark?"#181510":"#f2ede4", bdr: dark?"#2a2620":"#ddd5c8",
  card: dark?"#1a1714":"#ffffff", warm:dark?"#d4703a":"#c8602a", warmT:dark?"#d4703a":"#b3541f",
  sage: dark?"#4a8070":"#2d5a4e", sageT: dark?"#569182":"#2d5a4e", sand:dark?"#b89848":"#a8893e", sandT:dark?"#b89848":"#7f6626",
})

// A section heading announces itself before it is read: a short coloured tick
// precedes the eyebrow, the eyebrow is widely tracked, and the heading sits
// at 2.1rem with tight letter-spacing so the extra size reads as considered
// rather than merely bigger.
const SectionTitle = ({children,dark,eyebrow,accent}) => {
  const pal = P(dark)
  const col = accent||pal.warm
  return (
    <div style={{marginBottom:"1.2rem"}}>
      {eyebrow&&<div style={{display:"flex",alignItems:"center",gap:"0.55rem",marginBottom:"0.55rem"}}>
        <div style={{width:"20px",height:"3px",borderRadius:"2px",background:col,flexShrink:0}}/>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",fontWeight:700,
          letterSpacing:"0.16em",textTransform:"uppercase",color:col}}>{eyebrow}</div>
      </div>}
      <h2 style={{fontFamily:"'Fraunces',serif",fontSize:"2.1rem",fontWeight:800,
        color:pal.ink,lineHeight:1.25,letterSpacing:"-0.015em",margin:0}}>{children}</h2>
    </div>
  )
}

// The scoped inline-emphasis rule for `.mcq-explain` markup, held as one
// shared constant so any block that renders the class injects the same rule.
const MCQ_EXPLAIN_CSS = `.mcq-explain strong { font-family:'DM Mono',monospace; font-weight:800; padding:0 0.06em 0.06em; border-bottom:2.5px solid color-mix(in srgb, currentColor 38%, transparent); }`








// ── No practice mode in this file ────────────────────────────────────────────
// `view` is seeded from the `mode` prop, so it can hold "practice", but
// Module.jsx mounts every chapter as <ModuleComponent mode="learn"> and no
// branch here renders a practice view, so such a mount falls through to the
// learn render. The only practice that
// runs is PracticeSession; a second question bank, scoring and set of coach
// lines here would drift away from it with nobody able to see the drift.



function Next({ dark, onClick }) {
  const pal = P(dark)
  return (
    <motion.button onClick={onClick}
      whileHover={{ y:-2, boxShadow:"0 6px 20px rgba(200,96,42,0.3)" }}
      whileTap={{ scale:0.96 }}
      style={{ display:"block", margin:"0.6rem auto 0", padding:"0.72rem 2.1rem",
               background:pal.warm, border:"none", borderRadius:10,
               color:"#fff", fontSize:"1.08rem", fontWeight:700, cursor:"pointer" }}>
      Continue →
    </motion.button>
  )
}


// Four hues that identify the four option slots in a challenge, so A, B, C
// and D are told apart by colour and not only by a letter. They are
// deliberately NOT the palette's sage or the wrong-answer red: those two mean
// "correct" and "incorrect" everywhere in this app, and an option must not
// look like it is already giving the answer away before it has been picked.
const OPT_HUES = (dark) => dark
  ? ["#d4703a", "#5b8fb9", "#b89848", "#8f6bb0"]
  : ["#c8602a", "#3f7296", "#a8893e", "#75579b"]

// ── EXPLANATION KIT ───────────────────────────────────────────────────
// One paragraph per explanation gives every explanation in the module the
// same shape however different its content. These four pieces are the
// vocabulary an explanation is built from instead; a call site picks the one
// or two that fit ITS idea. See _EXPLANATION_STANDARD.md.
//
//   ExFacts    a row of 2-4 parallel things being contrasted
//   ExSteps    an argument that has to be walked in order
//   ExFormula  the one expression the whole thing reduces to
//   ExNote     the aside, the trap, the "watch out"
export function ExFacts({ dark, items = [], accent }) {
  const pal = P(dark)
  const col = accent || pal.sand
  return (
    <div style={{ display:"grid", gap:"0.6rem", marginTop:"0.2rem",
      gridTemplateColumns:`repeat(auto-fit,minmax(${items.length > 2 ? 150 : 200}px,1fr))` }}>
      {items.map((it,i)=>{
        const c = it.color || col
        return (
          <motion.div key={i} initial={{opacity:0,y:10}} animate={{opacity:1,y:0}}
            transition={{delay:0.1+i*0.11,type:"spring",stiffness:300,damping:24}}
            style={{ borderRadius:14, padding:"0.75rem 0.85rem 0.85rem",
              border:`1.5px solid ${c}4d`, background:dark?`${c}14`:`${c}0d` }}>
            <div style={{ fontFamily:"'DM Mono',monospace", fontSize:"1.45rem", fontWeight:800,
              color:c, lineHeight:1.1, marginBottom:"0.3rem" }}>
              {it.term}
            </div>
            <div style={{ fontSize:"1.22rem", color:pal.ink, fontWeight:700, lineHeight:1.35 }}>
              {it.does}
            </div>
            {it.note && (
              <div style={{ fontSize:"1.1rem", color:pal.ink2, lineHeight:1.5, marginTop:"0.25rem" }}>
                {it.note}
              </div>
            )}
          </motion.div>
        )
      })}
    </div>
  )
}

export function ExSteps({ dark, steps = [], accent }) {
  const pal = P(dark)
  const col = accent || pal.sand
  return (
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

export function ExFormula({ dark, formula, caption, accent }) {
  const pal = P(dark)
  const col = accent || pal.sand
  return (
    <motion.div initial={{opacity:0,scale:0.96}} animate={{opacity:1,scale:1}}
      transition={{delay:0.18,type:"spring",stiffness:280,damping:22}}
      style={{ marginTop:"0.75rem", borderRadius:14, overflow:"hidden",
        border:`1.5px solid ${col}59` }}>
      <div style={{ background:dark?`${col}20`:`${col}12`, padding:"0.85rem 1rem",
        textAlign:"center" }}>
        <div style={{ fontFamily:"'DM Mono',monospace", fontSize:"1.8rem", fontWeight:800,
          color:col, lineHeight:1.2, letterSpacing:"0.01em" }}>
          {formula}
        </div>
      </div>
      {caption && (
        <div style={{ padding:"0.7rem 1rem", fontSize:"1.18rem", color:pal.ink2, lineHeight:1.6,
          background:dark?"rgba(0,0,0,0.18)":"rgba(255,255,255,0.55)" }}>
          {caption}
        </div>
      )}
    </motion.div>
  )
}

export function ExNote({ dark, children, accent, label="Watch out" }) {
  const pal = P(dark)
  const col = accent || pal.warm
  return (
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.22}}
      style={{marginTop:"0.85rem",display:"flex",gap:"0.7rem",alignItems:"flex-start",
        borderRadius:12,padding:"0.8rem 1rem",borderLeft:`5px solid ${col}`,
        background:dark?`${col}16`:`${col}0c`}}>
      <span style={{ fontSize:"1.2rem", lineHeight:1.4, flexShrink:0 }}>⚠️</span>
      <div style={{ minWidth:0 }}>
        <div style={{ fontFamily:"'DM Mono',monospace", fontSize:"0.84rem", fontWeight:800,
          letterSpacing:"0.1em", textTransform:"uppercase", color:col, marginBottom:"0.2rem" }}>
          {label}
        </div>
        <div style={{ fontSize:"1.22rem", color:pal.ink, lineHeight:1.62 }}>{children}</div>
      </div>
    </motion.div>
  )
}

function HintButton({hint, dark, accent, onOpen}) {
  const pal = P(dark)
  const [shown, setShown] = useState(false)
  if(!hint) return null
  const col = accent || pal.sand
  return (
    <div style={{marginBottom:"1rem"}}>
      {/* The closed button does not sit inert until clicked: a slow looping
          pulse-ring and a periodic bulb wiggle mark it as something to press,
          and the revealed card gets a gradient header, a spring-in bulb pop
          and a soft shadow, so asking for help reads as a small reward rather
          than a plain expand. */}
      {!shown ? (
        <motion.button whileHover={{scale:1.05,y:-2}} whileTap={{scale:0.96}}
          onClick={()=>{setShown(true);playSound("tick");onOpen&&onOpen()}}
          animate={{boxShadow:[`0 0 0 0 ${col}00`,`0 0 0 7px ${col}22`,`0 0 0 0 ${col}00`]}}
          transition={{boxShadow:{duration:2.4,repeat:Infinity,ease:"easeInOut"}}}
          style={{display:"flex",alignItems:"center",gap:"0.55rem",
            background:dark?`${col}14`:`${col}0a`,cursor:"pointer",
            border:`1.5px solid ${col}`,borderRadius:12,
            padding:"0.65rem 1.25rem",
            fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",
            color:col,fontWeight:700,letterSpacing:"0.04em"}}>
          <motion.span animate={{rotate:[0,-14,12,-8,0]}}
            transition={{duration:1.6,repeat:Infinity,repeatDelay:1.6}}
            style={{fontSize:"1.2rem",display:"inline-block"}}>💡</motion.span>
          <span>Need a hint?</span>
        </motion.button>
      ) : (
        <motion.div
          initial={{opacity:0,y:-8,scale:0.94}}
          animate={{opacity:1,y:0,scale:1}}
          transition={{type:"spring",stiffness:300,damping:20}}>
          <div style={{borderRadius:14,overflow:"hidden",
            boxShadow:dark?`0 8px 24px ${col}30`:`0 8px 20px ${col}25`}}>
            <div style={{background:`linear-gradient(120deg, ${col}, ${col}bb)`,
              padding:"0.7rem 1.2rem",
              display:"flex",alignItems:"center",gap:"0.6rem"}}>
              <motion.span initial={{scale:0,rotate:-30}} animate={{scale:1,rotate:0}}
                transition={{type:"spring",stiffness:420,damping:14,delay:0.08}}
                style={{fontSize:"1.15rem",display:"inline-block"}}>💡</motion.span>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.86rem",
                color:"#fff",fontWeight:800,textTransform:"uppercase",
                letterSpacing:"0.11em"}}>Hint</span>
            </div>
            {/* Pi hands the hint over himself, and each sentence becomes
                its own numbered beat, so a two-sentence hint reads as two
                visible moves instead of one grey lump. Pi is silent here
                on purpose: the text beside him IS the delivery, and a
                second voice reading it over the challenge coach would be
                two Pis at once. */}
            <div className="hint-body" style={{background:dark?`${col}1c`:`${col}0d`,
              padding:"1.1rem 1.25rem",
              border:`1.5px solid ${col}`,borderTop:"none"}}>
              <style>{`.hint-body strong { font-family:'DM Mono',monospace; font-weight:800; padding:0 0.06em 0.06em; border-bottom:2.5px solid color-mix(in srgb, currentColor 38%, transparent); }`}</style>
              {/* A 0.72rem digit inside a 22px filled disc is too small to
                  read comfortably and too heavy to ignore, and it carries no
                  information: sentences read top to bottom already ARE in
                  order. A hairline rail with a dot on each beat expresses
                  that same sequence by position instead of by notation, and
                  the last dot wears a soft ring so the payoff line is marked
                  as the landing point without a word. Each marker sits in a
                  cell exactly one line-height tall and centres inside it, so
                  it lands on the first line at any type size instead of being
                  nudged there by a hand-tuned margin that drifts whenever the
                  type changes. */}
              {(() => {
                const parts = (typeof hint === "string"
                  ? hint.split(/(?<=[.!?])\s+/).filter(Boolean)
                  : [hint])
                const many = parts.length > 1
                const LINE = "2.07rem"   // 1.23rem type at 1.68 line-height
                return (
                  <div style={{display:"flex",gap:"0.95rem",alignItems:"flex-start"}}>
                    <motion.div initial={{opacity:0,scale:0.8,x:-8}} animate={{opacity:1,scale:1,x:0}}
                      transition={{type:"spring",stiffness:320,damping:20,delay:0.1}}
                      style={{flexShrink:0,marginTop:"-0.3rem"}}>
                      <Coach mood="thinking" size={58} showBubble={false} autoSpeak={false} dark={dark}/>
                    </motion.div>
                    <div style={{flex:1,minWidth:0,position:"relative"}}>
                      {many && (
                        <motion.span aria-hidden="true"
                          initial={{scaleY:0}} animate={{scaleY:1}}
                          transition={{duration:0.5,delay:0.22,ease:"easeOut"}}
                          style={{position:"absolute",left:5,width:2,borderRadius:2,
                            top:`calc(${LINE} / 2)`,bottom:`calc(${LINE} / 2)`,
                            background:col,opacity:0.3,transformOrigin:"top"}}/>
                      )}
                      {parts.map((part,i)=>{
                        const lastOne = i === parts.length - 1
                        return (
                          <motion.div key={i}
                            initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}
                            transition={{delay:0.24+i*0.24,type:"spring",stiffness:300,damping:24}}
                            style={{display:"flex",gap:"0.8rem",alignItems:"flex-start",
                              marginTop:i?"0.9rem":0}}>
                            {many && (
                              <span aria-hidden="true" style={{flexShrink:0,width:12,height:LINE,
                                display:"flex",alignItems:"center",justifyContent:"center"}}>
                                <span style={{width:lastOne?11:9,height:lastOne?11:9,borderRadius:"50%",
                                  background:col,display:"block",
                                  boxShadow:lastOne?`0 0 0 3.5px ${col}2e`:"none"}}/>
                              </span>
                            )}
                            <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.23rem",
                              color:pal.ink,lineHeight:1.68,display:"block",flex:1,minWidth:0}}>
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

// This badge carries each slide's actual takeaway rather than a caption, so
// it is set at 0.96rem and not at caption size.
function LevelBadge({ dark, label }) {
  const pal = P(dark)
  return (
    <div style={{ fontFamily:"'DM Mono',monospace", fontSize:"0.96rem", fontWeight:800,
                  letterSpacing:"0.08em", textTransform:"uppercase", lineHeight:1.5,
                  color:pal.sageT, textAlign:"center", margin:"0.7rem 0 0.35rem" }}>
      ✓ {label}
    </div>
  )
}



// ── playSound shim ─────────────────────────────────────────────────────────────
// Browsers cap live AudioContexts per document, WebKit at four to six, and a
// single Learn pass fires this forty-odd times, so building a new context per
// call would throw past the cap, the bare catch would swallow it, and every
// sound in the module would go silent for the rest of the session with
// nothing in the console. One context, created on first use and reused,
// avoids all of that.
let _audioCtx = null
function audioCtx() {
  if (!_audioCtx) {
    const AC = window.AudioContext || window.webkitAudioContext
    if (!AC) return null
    _audioCtx = new AC()
  }
  if (_audioCtx.state === "suspended") { try { _audioCtx.resume() } catch {} }
  return _audioCtx
}
function playSound(type) {
  try {
    const ctx = audioCtx()
    if (!ctx) return
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.connect(gain); gain.connect(ctx.destination)
    osc.frequency.value = type==="discover"?880:type==="wrong"?220:440
    osc.type = type==="discover"?"sine":"square"
    gain.gain.setValueAtTime(0.15,ctx.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.001,ctx.currentTime+0.18)
    osc.start(); osc.stop(ctx.currentTime+0.18)
    osc.onended = () => { try { osc.disconnect(); gain.disconnect() } catch {} }
  } catch(e){}
}

// ── Deferred UI steps ────────────────────────────────────────────────────────
// A setTimeout that schedules a setState and keeps no handle goes on firing
// into a dead tree when its component unmounts inside the delay, holding its
// whole closure alive for the length of it; the module unmounts on
// navigation. `later` is the same call with the handle kept and cleared on
// unmount.
function useTimers() {
  const handles = useRef([])
  useEffect(() => () => { handles.current.forEach(clearTimeout); handles.current = [] }, [])
  return (fn, ms) => {
    const h = setTimeout(() => {
      handles.current = handles.current.filter(x => x !== h)
      fn()
    }, ms)
    handles.current.push(h)
    return h
  }
}

// ── Drag-based gauge: colored fill track + oversized thumb, no native <input> ──
function DragGauge({ value, min, max, step=1, onChange, color, dark, disabled }) {
  const trackRef = useRef(null)
  const [dragging, setDragging] = useState(false)
  function valAt(clientX) {
    const rect = trackRef.current.getBoundingClientRect()
    const t = Math.min(1, Math.max(0, (clientX-rect.left)/rect.width))
    const raw = min + t*(max-min)
    return Math.round(raw/step)*step
  }
  function down(e) { if(disabled) return; e.currentTarget.setPointerCapture(e.pointerId); setDragging(true); onChange(valAt(e.clientX)) }
  function move(e) { if(dragging && !disabled) onChange(valAt(e.clientX)) }
  function up() { setDragging(false) }
  const pct = ((value-min)/(max-min))*100
  return (
    <div ref={trackRef}
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
      style={{position:"relative",flex:1,height:34,display:"flex",alignItems:"center",
        touchAction:"none",cursor:disabled?"default":dragging?"grabbing":"grab",opacity:disabled?0.5:1}}>
      <div style={{position:"absolute",left:0,right:0,top:"50%",transform:"translateY(-50%)",
        height:8,borderRadius:999,background:dark?"#2a2620":"#e8e2d6",overflow:"hidden",pointerEvents:"none"}}>
        <div style={{height:"100%",width:`${pct}%`,background:color,borderRadius:999}}/>
      </div>
      <motion.div animate={{left:`${pct}%`}} transition={dragging?{duration:0}:{type:"spring",stiffness:420}}
        style={{position:"absolute",top:"50%",width:28,height:28,borderRadius:"50%",
          background:color,border:"3px solid #fff",boxShadow:"0 2px 10px rgba(0,0,0,0.38)",
          transform:"translate(-50%,-50%)",pointerEvents:"none"}}/>
    </div>
  )
}

// ── HELPER ────────────────────────────────────────────────────────────────────
function NumInputCSS() {
  return (
    <style>{`
      .sm-numinput{transition:border-color 0.15s ease, box-shadow 0.15s ease, transform 0.1s ease;}
      .sm-numinput:hover{border-color:#c8602a;}
      .sm-numinput:focus{border-color:#c8602a;box-shadow:0 0 0 4px rgba(200,96,42,0.16);transform:scale(1.04);}
      /* The determinant playground and the equations-to-matrix pair are both
         multi-column grids. On a 390px phone a fixed determinant grid
         squeezes its dials to about 40px wide, unusable, and spills the value
         chips 31px off the card, and a fixed matrix pair pushes 50px past the
         screen edge, so both stack below 560px. */
      .sys-detgrid{grid-template-columns:minmax(0,200px) minmax(0,1fr);}
      .sys-detfig{min-width:0;}
      .sys-mxgrid{grid-template-columns:1fr 40px 1fr;}
      @media (max-width:560px){
        .sys-detgrid{grid-template-columns:1fr;}
        .sys-detfig{max-width:210px;margin:0 auto;}
        .sys-mxgrid{grid-template-columns:1fr;}
        .sys-mxarrow{transform:rotate(90deg);}
      }
    `}</style>
  )
}

// ── Propagation-standard additions (see _PROPAGATION_STANDARD.md) ────────────
// Anti-repeat picker for coach lines that fire from repeatable interactions,
// identical to the one in QuadraticModule.jsx so a reader who has met it once
// does not have to read it again.
// ── The slide tally and its verdict ──────────────────────────────────────────
// Everything else Pi says inside a chapter is about the mathematics: the
// bridge before a question, the tip inside it, the reaction to the pick. All
// of that is true of the question and none of it true of the person
// answering, so a slide could be finished without anybody having noticed how
// it went.
//
// This is the tally. Every question in the chapter reports one line when it
// is finally solved: right first time or not, hint opened or not, how many
// attempts it took. At the foot of the slide Pi reads that back. It is
// deliberately not a score: a slide answered perfectly and a slide fought
// through both get something worth hearing, and the second one gets the
// better sentence, because it is the one that actually taught something.
//
// Module scope rather than state: nothing here should cause a render, the
// slides stay mounted for the whole session anyway, and the component clears
// it on mount so re-entering the chapter starts from nothing.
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





function randomVariant(arr, ref) {
  if (!arr || arr.length === 0) return ""
  if (arr.length === 1) return arr[0]
  let idx = Math.floor(Math.random() * arr.length)
  if (idx === ref.current) idx = (idx + 1) % arr.length
  ref.current = idx
  return arr[idx]
}

// Shared pool for every correct-answer moment in this module. Each line names
// something specific to solving systems (elimination, substitution, matrices,
// determinants) rather than generic praise that would fit any other module
// unchanged.
const CORRECT_LINES = [
  "There it is. You went for the move that actually cancels something.",
  "Yes. You read the system before grabbing a method, and that is the whole skill.",
  "Exactly. The equations gave that away and you caught it.",
  "That is the shortcut, spotted instead of ground out.",
  "Right. A call like that saves you three lines of algebra.",
  "Two equations, one clean move. That is the entire trick.",
  "You are reading the coefficients now, not guessing at them.",
]

// Companion pool for wrong picks: encouraging, never a scold.
const SYSTEMS_WRONG_LINES = [
  "No. Look again at what those coefficients let you do.",
  "Not that one. Is anything already alone, or already set up to cancel?",
  "Fair guess, wrong one. Read the two equations again, line by line.",
  "Close. One of the other moves fits this pair better.",
  "Nope, and it costs you nothing. Trace what that choice does to x and y.",
  "Not it. Line the coefficients up again before you pick.",
]

// ── The challenge system, ported from QuadraticModule ──────────────────────────
// An identical banner on every question, followed by a rolled line from a
// pool of generic teases, is a dead spot: it is not about the question, it is
// not about the lesson, and by the third one it stops being read.
//
// So a challenge declares what KIND of moment it is, a quick check, a trap, a
// prediction, the last one on this idea, which keeps consecutive questions
// from looking identical. `bridge` then gives Pi a line written for THAT
// question, carrying over from the thing the slide has just taught, which is
// the hand-over a pool can only stand in for. There is no pool: a challenge
// either has something worth saying or Pi keeps quiet.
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
function CoachBridge({ dark, bridge, answered, onDone }) {
  if (answered || !bridge) return null
  return (
    <div style={{position:"relative",display:"flex",alignItems:"center",gap:"0.5rem",marginBottom:"0.75rem"}}>
      <Coach mood="challenge" message={bridge} size={58} showBubble autoSpeak speakOnVisible
        onSpeechEnd={onDone} dark={dark}/>
    </div>
  )
}


// Pi's reaction lives directly INSIDE the already-guaranteed-visible feedback
// box, never depending on the peripheral CoachOverlay avatar. StepReact is
// the lightweight version, for a checkpoint that takes one answer in place
// rather than through a full MCQCard: the same idea as MCQCard's feedback
// panel below, sized for a one-line strip.
function StepReact({ dark, ok, reaction }) {
  const pal = P(dark)
  if (!reaction) return null
  return (
    <motion.div initial={{ opacity:0, y:-4 }} animate={{ opacity:1, y:0 }}
      style={{ marginTop:"0.6rem", padding:"0.6rem 0.85rem", borderRadius:10,
        background: ok ? (dark?"rgba(45,90,78,0.15)":"rgba(45,90,78,0.08)") : (dark?"rgba(163,45,45,0.15)":"rgba(163,45,45,0.08)"),
        border:`1.5px solid ${ok?pal.sage:"#A32D2D"}` }}>
      <Coach mood={ok?"correct":"wrong"} message={reaction} size={50} showBubble={true} autoSpeak dark={dark}/>
    </motion.div>
  )
}

// The canonical local MCQ equivalent for every discrete multiple-choice
// question in this module's Learn slides: a real "Show hint" button,
// request-only, inline recolouring on pick, a wrong pick that never locks the
// question, and Pi's reaction embedded directly in the feedback panel via a
// small live Coach avatar. There is no "Pi's challenge" ceremony: it mounts
// as plain in-flow content like everything else on the slide.
function MCQCard({ dark, topic="Check the idea", flavour, bridge, prompt, options, correct, explanation, takeaway, hint, onAnswer, onDone, accent, coachTip, slide, correctMsgRef: sharedCorrectRef, wrongMsgRef: sharedWrongRef }) {
  const pal = P(dark)
  const [picked, setPicked] = useState(null)
  // What the slide's verdict is built from. Refs, not state: none of this is
  // drawn by this card, so none of it should cause it to render.
  const ctxSlide = useContext(SlideCtx)
  const triesRef = useRef(0)
  const hintRef = useRef(false)
  const solved = picked === correct
  const col = accent || pal.sand
  const [reaction, setReaction] = useState("")
  // ONE shared anti-repeat ref pair, handed down by a slide that mounts
  // several questions, so two questions answered back to back can never land
  // on the identical reaction line. A ref created fresh inside every instance
  // only ever stops ONE question repeating itself, never two siblings on the
  // same slide, and never two consecutive steps of one wizard, which remount
  // per step. A lone question passes nothing and keeps its own private refs.
  const localCorrectRef = useRef(-1)
  const localWrongRef = useRef(-1)
  const correctMsgRef = sharedCorrectRef || localCorrectRef
  const wrongMsgRef = sharedWrongRef || localWrongRef
  // A call site can hand Pi a real `coachTip`, the rule that applies, the
  // trap, what to look at first, and it replaces the generic tease entirely.
  // The pool is the fallback, not the norm.
  //
  // The read of the question is text inside the card rather than a second
  // spoken line held behind a gate: two portraits and a gate on the
  // question's own framing is the blocking part, so nothing here is withheld.

  function pick(i) {
    if (solved) return // locked only once correct; wrong picks stay open
    setPicked(i)
    const right = i === correct
    triesRef.current += 1
    playSound(right ? "discover" : "wrong")
    setReaction(right ? randomVariant(CORRECT_LINES, correctMsgRef) : randomVariant(SYSTEMS_WRONG_LINES, wrongMsgRef))
    onAnswer?.(right)
    if (right) {
      const meta = { firstTry: triesRef.current === 1, usedHint: hintRef.current,
        tries: triesRef.current }
      record(slide || ctxSlide, meta)
      onDone?.(meta)
    }
  }

  return (
    <div>
      {/* A real CHALLENGE banner sits above every question, an icon, the word
          itself and a coloured gradient underline, so there is no ambiguity
          that the slide has shifted from reading to being tested, and `topic`
          sits in a small filled pill beside it instead of carrying the whole
          weight alone as a tiny grey line. A banner on the same background as
          the lesson above it, over a vertical stack of full-width buttons,
          still reads as more page rather than as a moment, so this is a
          self-contained arena: its own bordered, tinted panel with a soft
          glow in the slide's colour, the question in a card of its own at
          1.55rem, and the options in a responsive grid where each letter
          carries its own hue and deals itself in one at a time. */}
      <div style={{ position:"relative", overflow:"hidden", borderRadius:20,
        border:`2px solid ${col}4d`, padding:"1.25rem 1.35rem 1.35rem",
        background: dark
          ? `linear-gradient(150deg, ${col}16, rgba(0,0,0,0.18) 62%)`
          : `linear-gradient(150deg, ${col}0f, rgba(255,255,255,0.7) 62%)`,
        boxShadow: dark ? `0 10px 34px ${col}22` : `0 10px 30px ${col}1a` }}>
        <div aria-hidden="true" style={{ position:"absolute", top:-70, right:-60, width:200, height:200,
          borderRadius:"50%", background:col, opacity:dark?0.14:0.09, filter:"blur(60px)",
          pointerEvents:"none" }}/>

        <CoachBridge dark={dark} bridge={bridge} answered={picked!==null}/>
        <ChallengeHead dark={dark} accent={col} topic={topic} flavour={flavour}/>

        {/* The question, in a card of its own, so it is never mistaken for
            one more paragraph of the lesson. */}
        <div style={{ position:"relative", borderRadius:15, padding:"0.95rem 1.1rem",
          border:`1.5px solid ${col}45`, background:dark?"rgba(0,0,0,0.22)":"rgba(255,255,255,0.72)",
          marginBottom:"1rem" }}>
          <AskBlock node={prompt} col={col} dark={dark}/>
          {/* Pi's read of the question, under the ask. Without this render
              the `coachTip` destructured above is written and never seen. */}
          <CoachRead tip={coachTip} dark={dark} col={col} id="sys-mcqcard"/>
        </div>

        <div style={{ position:"relative" }}>
          <HintButton dark={dark} hint={hint} accent={col}
            onOpen={()=>{ hintRef.current = true }}/>
        </div>

        <div style={{ position:"relative", display:"flex", alignItems:"center", gap:"0.5rem",
          marginBottom:"0.55rem" }}>
          <span style={{ fontFamily:"'DM Mono',monospace", fontSize:"0.74rem", fontWeight:800,
            letterSpacing:"0.14em", textTransform:"uppercase", color:pal.ink2 }}>
            {picked === null ? `Pick one of ${options.length}` : solved ? "Solved" : "Try another"}
          </span>
          <span style={{ flex:1, height:1, background:pal.bdr }}/>
        </div>

        <div style={{ position:"relative", display:"grid", gap:"0.65rem",
          gridTemplateColumns:"repeat(auto-fit,minmax(255px,1fr))" }}>
          {options.map((opt,i)=>{
            const hue = OPT_HUES(dark)[i % 4]
            const isPicked = i===picked
            const isCorrectPick = isPicked && solved
            const isWrongPick = isPicked && picked!==null && !solved
            const dimmed = picked !== null && !isPicked && !solved
            let bg=dark?"rgba(255,255,255,0.03)":"#fff", brd=`${hue}55`, txt=pal.ink, fw=600, sh="none"
            if (isCorrectPick) { bg = dark?"rgba(45,90,78,0.24)":"rgba(45,90,78,0.1)"; brd=pal.sage; txt=pal.sage; fw=800; sh="0 6px 20px rgba(45,90,78,0.28)" }
            if (isWrongPick) { bg = dark?"rgba(163,45,45,0.22)":"rgba(163,45,45,0.08)"; brd="#A32D2D"; txt="#A32D2D"; sh="0 6px 20px rgba(163,45,45,0.22)" }
            return (
              <motion.button key={i}
                initial={{opacity:0,y:14,scale:0.97}}
                animate={ isWrongPick
                  ? { opacity:1, y:0, scale:1, x:[0,-7,7,-5,5,0] }
                  : { opacity: dimmed ? 0.55 : 1, y:0, scale:1, x:0 } }
                transition={ isWrongPick
                  ? { x:{ duration:0.42 } }
                  : { delay:0.06+i*0.07, type:"spring", stiffness:290, damping:22 } }
                whileHover={!solved?{y:-3,scale:1.02,boxShadow:`0 10px 24px ${hue}3d`}:{}}
                whileTap={!solved?{scale:0.975}:{}}
                onClick={()=>pick(i)}
                style={{ background:bg, border:`2px solid ${brd}`, borderRadius:15, padding:"0.95rem 1.05rem",
                  textAlign:"left", color:txt, fontSize:"1.18rem", fontWeight:fw, cursor:solved?"default":"pointer",
                  display:"flex", alignItems:"center", gap:"0.8rem", width:"100%", fontFamily:"inherit",
                  lineHeight:1.4, boxShadow:sh }}>
                <span style={{ fontFamily:"'DM Mono',monospace", fontSize:"1rem", width:36, height:36, flexShrink:0,
                  fontWeight:800, display:"flex", alignItems:"center", justifyContent:"center", borderRadius:12,
                  background: isCorrectPick ? pal.sage : isWrongPick ? "#A32D2D" : `${hue}1f`,
                  border: `1.5px solid ${isCorrectPick ? pal.sage : isWrongPick ? "#A32D2D" : `${hue}80`}`,
                  color: (isCorrectPick||isWrongPick) ? "#fff" : hue }}>
                  {isCorrectPick ? "✓" : isWrongPick ? "✗" : String.fromCharCode(65+i)}
                </span>
                <span style={{ minWidth:0 }}>{opt}</span>
              </motion.button>
            )
          })}
        </div>
        <AnimatePresence>
          {picked !== null && (
            <motion.div initial={{opacity:0,y:-6}} animate={{opacity:1,y:0}} exit={{opacity:0}}
              style={{ marginTop:"1rem", padding:"1.05rem 1.2rem", borderRadius:14,
                background: solved ? (dark?"rgba(45,90,78,0.15)":"rgba(45,90,78,0.08)") : (dark?"rgba(163,45,45,0.15)":"rgba(163,45,45,0.08)"),
                border:`2px solid ${solved?pal.sage:"#A32D2D"}`,
                boxShadow: solved ? "0 6px 22px rgba(45,90,78,0.18)" : "0 6px 22px rgba(163,45,45,0.15)" }}>
              <div style={{ marginBottom:"0.7rem" }}>
                <Coach mood={solved?"correct":"wrong"} message={reaction || (solved ? "Correct!" : "Not quite")} size={50} showBubble={true} autoSpeak dark={dark}/>
              </div>
              {/* A labelled reasoning header separates this block from the
                  reaction above it, and the scoped `.mcq-explain` rule gives
                  every <strong> written into these explanations a monospace
                  face and a coloured rule underneath, so the values and the
                  punchline pop out of the prose without being cut out of the
                  sentence around them. */}
              {solved ? (
                <>
                  {takeaway && (
                    <motion.div initial={{opacity:0,y:-5}} animate={{opacity:1,y:0}}
                      style={{padding:"0.95rem 1.15rem 1.05rem",borderRadius:14,
                        border:`2px solid ${pal.sand}`,
                        background:dark?`${pal.sand}1e`:`${pal.sand}12`}}>
                      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.84rem",fontWeight:800,
                        letterSpacing:"0.13em",textTransform:"uppercase",color:pal.sandT,marginBottom:"0.4rem"}}>
                        The point
                      </div>
                      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.26rem,4.6vw,1.46rem)",
                        fontWeight:700,color:pal.ink,lineHeight:1.5}}>
                        {takeaway}
                      </div>
                    </motion.div>
                  )}
                  <div className="mcq-explain" style={{ marginTop:takeaway?"0.95rem":0 }}>
                    <style>{MCQ_EXPLAIN_CSS}</style>
                    <div style={{ display:"flex", alignItems:"center", gap:"0.4rem", marginBottom:"0.55rem" }}>
                      <span style={{fontSize:"1.05rem"}}>📐</span>
                      <span style={{ fontFamily:"'DM Mono',monospace", fontSize:"0.86rem", fontWeight:800,
                        letterSpacing:"0.12em", textTransform:"uppercase", color:pal.sageT }}>How it follows</span>
                    </div>
                    <div style={{ fontSize:"1.3rem", color:pal.ink, lineHeight:1.75 }}>
                      {explanation}
                    </div>
                  </div>
                </>
              ) : (
                <div style={{ fontSize:"1.1rem", color:pal.ink, lineHeight:1.75 }}>
                  Still open. Pick again, and the working turns up as soon as it lands.
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  )
}

// Per-slide narration that never blocks the content below it. Pi has one
// short line about the slide's topic but does not speak on mount: it waits
// for the reader's first interaction, pointerdown or scroll, speaks once,
// then gets out of the way. Copied near-verbatim from the finalized
// QuadraticModule.jsx reference.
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
      // Not this slide: stay armed and let the visible one take it.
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
  // the voice channel and fight the next slide's intro for it. Close it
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

// A module-level concept-hook slide: two independent roads, drawn on a small
// illustrated map, that travel on their own business and meet at exactly one
// junction. The real-world examples ride along the roads as waypoint pins
// instead of a card grid, the core idea is spoken by the junction itself, and
// "what's ahead" is a roadmap itinerary rather than a third card row. Slide1
// keeps its own interactive hook; this one purely sets up WHY a system of
// equations matters before any mechanics.
function Slide0({next, dark}) {
  const pal = P(dark)
  const BUILD = [
    { icon:"⚡", text:<>Make a variable <strong style={{color:pal.warmT}}>vanish</strong> on command</> },
    { icon:"🧭", text:"One answer, none at all, or infinitely many" },
    { icon:"🔢", text:"Read a system as a matrix" },
  ]
  // Two roads on a tiny map, each its own straight journey, meeting at one
  // junction point. Waypoint pins sit at fixed points along each road.
  const roadA = { x1:24, y1:34, x2:296, y2:132 }   // "2x + y = 7"
  const roadB = { x1:24, y1:196, x2:296, y2:132 }  // "x − y = 2"
  const along = (r,t) => ({ x:r.x1+t*(r.x2-r.x1), y:r.y1+t*(r.y2-r.y1) })
  const pinGPS  = along(roadA, 0.38)
  const pinGame = along(roadA, 0.74)
  const pinGrid = along(roadB, 0.52)
  return <>
    {/* One sentence, no setup, and no promise about what the module is "all
        about". */}
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:"Two roads, going their own way: watch where they're forced to agree." },
    ]}/>

    <motion.div initial={{opacity:0,y:-6}} animate={{opacity:1,y:0}} style={{marginBottom:"1rem"}}>
      {/* The eyebrow names the subject, the same way every other eyebrow in
          this file does, rather than saying where the reader is in the
          module. It is deliberately not Slide 1's "What a system is", which
          sits one screen away. */}
      <SectionTitle dark={dark} eyebrow="Systems of equations" accent={pal.warm}>
        What even is a system of equations?
      </SectionTitle>
    </motion.div>

    {/* The hero visual: two converging roads with real-world waypoints on
        them. */}
    <motion.div initial={{opacity:0,scale:0.97}} animate={{opacity:1,scale:1}} transition={{delay:0.1,duration:0.4}}
      style={{background:pal.card,border:`1.5px solid ${pal.bdr}`,borderRadius:18,
        padding:"0.9rem 0.9rem 0.6rem",marginBottom:"1rem",
        boxShadow:dark?"0 2px 16px rgba(0,0,0,0.3)":"0 2px 16px rgba(0,0,0,0.06)"}}>
      <svg viewBox="0 0 320 220" style={{width:"100%",height:"auto",display:"block"}}>
        <motion.path d={`M ${roadA.x1} ${roadA.y1} L ${roadA.x2} ${roadA.y2}`}
          fill="none" stroke={pal.warm} strokeWidth={4} strokeLinecap="round"
          initial={{pathLength:0}} animate={{pathLength:1}} transition={{delay:0.2,duration:0.75,ease:"easeInOut"}}/>
        <motion.path d={`M ${roadB.x1} ${roadB.y1} L ${roadB.x2} ${roadB.y2}`}
          fill="none" stroke={pal.sage} strokeWidth={4} strokeLinecap="round"
          initial={{pathLength:0}} animate={{pathLength:1}} transition={{delay:0.2,duration:0.75,ease:"easeInOut"}}/>

        {/* road labels, at their starting ends */}
        <text x={roadA.x1} y={roadA.y1-10} fontFamily="'DM Mono',monospace" fontSize="13" fontWeight="700" fill={pal.warm}>2x + y = 7</text>
        <text x={roadB.x1} y={roadB.y1+20} fontFamily="'DM Mono',monospace" fontSize="13" fontWeight="700" fill={pal.sage}>x − y = 2</text>

        {/* These three pins carry no names of their own. The card row below
            carries the same three names with a line of explanation attached,
            and one slide saying the same three things twice says one of them
            uselessly; the cards sit directly under the map so the emoji on
            the road and the card below it are plainly the same waypoint. */}
        <motion.g initial={{opacity:0}} animate={{opacity:1}} transition={{delay:0.55}}>
          <circle cx={pinGPS.x} cy={pinGPS.y} r={5} fill={pal.card} stroke={pal.warm} strokeWidth={2.5}/>
          <text x={pinGPS.x} y={pinGPS.y-11} textAnchor="middle" fontSize="15">📡</text>
        </motion.g>
        <motion.g initial={{opacity:0}} animate={{opacity:1}} transition={{delay:0.85}}>
          <circle cx={pinGame.x} cy={pinGame.y} r={5} fill={pal.card} stroke={pal.warm} strokeWidth={2.5}/>
          <text x={pinGame.x} y={pinGame.y-11} textAnchor="middle" fontSize="15">🎮</text>
        </motion.g>
        <motion.g initial={{opacity:0}} animate={{opacity:1}} transition={{delay:0.7}}>
          <circle cx={pinGrid.x} cy={pinGrid.y} r={5} fill={pal.card} stroke={pal.sage} strokeWidth={2.5}/>
          <text x={pinGrid.x} y={pinGrid.y+23} textAnchor="middle" fontSize="15">⚡</text>
        </motion.g>

        {/* the junction, where both roads are forced to agree */}
        <motion.circle cx={roadA.x2} cy={roadA.y2} r={9} fill={pal.sand}
          initial={{scale:0}} animate={{scale:1}} transition={{delay:1.02,type:"spring",stiffness:340,damping:14}}/>
        <motion.circle cx={roadA.x2} cy={roadA.y2} r={16} fill="none" stroke={pal.sand} strokeWidth={2}
          initial={{scale:0,opacity:0.8}} animate={{scale:1.6,opacity:0}} transition={{delay:1.06,duration:0.9,ease:"easeOut"}}/>
        {/* textAnchor="middle" would centre this caption ON the junction
            point, but that point sits at x=296 in a 320-wide viewBox, so a
            ~130px-wide string centred there pushes its right half past the
            viewBox edge and is clipped. Right-anchored to a safe inset from
            the edge instead, the whole caption always fits, however close the
            junction itself sits to the border. */}
        {/* 12px is this module's floor for SVG text. x=312 with
            textAnchor="end" is what keeps the size safe: right-anchored
            text grows leftward, so a bigger size still cannot clip on the
            edge. */}
        <motion.text x={312} y={roadA.y2+28} textAnchor="end" fontFamily="'DM Mono',monospace" fontSize="12"
          fontWeight="700" fill={pal.sand}
          initial={{opacity:0}} animate={{opacity:1}} transition={{delay:1.2}}>both true, right here</motion.text>
      </svg>
    </motion.div>

    {/* The three waypoints, spelled out. Each card sits under the pin it
        belongs to and carries its own accent, since three identical cards
        in a row is the fastest way to make three different ideas look
        like one. */}
    <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}} transition={{delay:1.3}}
      style={{display:"grid",gridTemplateColumns:"repeat(3,1fr)",gap:"0.55rem",marginBottom:"1.1rem"}}>
      {[
        {icon:"📡",col:pal.warm,title:"GPS",body:"four satellite distances, one position"},
        {icon:"🎮",col:pal.sand,title:"3D render",body:"where two surfaces meet"},
        {icon:"⚡",col:pal.sage,title:"Power grid",body:"supply kept equal to demand"},
      ].map(({icon,col,title,body},i)=>(
        <motion.div key={i} initial={{opacity:0,scale:0.92}} animate={{opacity:1,scale:1}}
          transition={{delay:1.34+i*0.1,type:"spring",stiffness:300}}
          style={{borderRadius:12,padding:"0.7rem 0.6rem",textAlign:"center",
            border:`1.5px solid ${col}`,background:dark?`${col}14`:`${col}0a`}}>
          <div style={{fontSize:"1.4rem",lineHeight:1,marginBottom:"0.35rem"}}>{icon}</div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.92rem",fontWeight:800,
            letterSpacing:"0.05em",textTransform:"uppercase",color:col,marginBottom:"0.25rem"}}>{title}</div>
          <div style={{fontSize:"1.15rem",color:pal.ink,lineHeight:1.45}}>{body}</div>
        </motion.div>
      ))}
    </motion.div>

    {/* Four beats, three worked examples, the abstraction and the definition,
        do not fit one 1.08rem paragraph. The definition is the thing the
        slide exists to deliver, so it is the hero line; the three examples
        get one card each, colour-matched to the pin that already carries them
        on the map above. */}
    <motion.div initial={{opacity:0}} animate={{opacity:1}} transition={{delay:1.62}}
      style={{textAlign:"center",marginBottom:"1rem"}}>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.25rem",fontWeight:700,
        color:pal.ink,lineHeight:1.25,letterSpacing:"-0.02em"}}>
        Several truths,<br/><span style={{color:pal.sandT}}>all at the same time.</span>
      </div>
      <div style={{fontSize:"1.2rem",color:pal.ink2,lineHeight:1.7,marginTop:"0.6rem"}}>
        Not one condition. Several. All of them, at once.
      </div>
    </motion.div>

    {/* Two roads crossing is not yet the one idea that makes every later
        slide inevitable: an equation is a constraint, and each independent
        constraint costs the unknowns exactly one degree of freedom. Read as a
        countdown from "a whole plane" to "one point", the three outcomes on
        Slide 5 stop being three cases to memorise and become the only three
        ways a countdown can end. Stated as a three-beat countdown, not a
        paragraph. */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:1.72}}
      style={{borderRadius:16,padding:"1.1rem 1.2rem",marginBottom:"1.1rem",
        border:`2px solid ${pal.sage}`,background:dark?`${pal.sage}14`:`${pal.sage}0a`}}>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.42rem",fontWeight:700,
        color:pal.ink,lineHeight:1.4,marginBottom:"0.9rem"}}>
        Every equation you add <span style={{color:pal.sageT}}>costs the unknowns one freedom.</span>
      </div>
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(168px,1fr))",gap:"0.55rem"}}>
        {[
          {n:"0", eq:"no equations", shape:"a whole plane", col:pal.ink2,
           body:<>Any pair <b style={{color:pal.ink}}>(x, y)</b> you like. Two unknowns, two freedoms.</>},
          {n:"1", eq:"2x + y = 7", shape:"a line", col:pal.warm,
           body:<>Choose x freely and y is <b style={{color:pal.warmT}}>forced</b>. One freedom left.</>},
          {n:"2", eq:"x − y = 2", shape:"a point", col:pal.sand,
           body:<>Nothing left to choose. That is <b style={{color:pal.sandT}}>the solution</b>.</>},
        ].map(({n,eq,shape,col,body},i)=>(
          <motion.div key={i} initial={{opacity:0,scale:0.9}} animate={{opacity:1,scale:1}}
            transition={{delay:1.82+i*0.12,type:"spring",stiffness:300}}
            style={{borderRadius:13,padding:"0.8rem 0.9rem",
              border:`2px solid ${col}`,background:dark?`${col}12`:`${col}08`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",fontWeight:800,
              letterSpacing:"0.06em",textTransform:"uppercase",color:col,marginBottom:"0.3rem"}}>
              {n} constraints
            </div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.55rem",fontWeight:800,
              color:col,lineHeight:1.2,marginBottom:"0.15rem"}}>{shape}</div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.02rem",color:pal.ink2,
              marginBottom:"0.4rem"}}>{eq}</div>
            <div style={{fontSize:"1.15rem",color:pal.ink,lineHeight:1.55}}>{body}</div>
          </motion.div>
        ))}
      </div>
      {/* Each branch names its own failure. With fewer equations than
          unknowns nothing is extra, so a contradiction in that branch cannot
          be blamed on "one of the extra equations": the clash, where there is
          one, is between the equations that were given. */}
      <div style={{marginTop:"0.9rem",fontSize:"1.18rem",color:pal.ink,lineHeight:1.7}}>
        So the working rule is short: <b style={{color:pal.sageT}}>n unknowns want n independent
        equations</b>. Fewer, and a freedom survives the countdown: infinitely many solutions.
        More, and the newcomers find no freedom left to take, so each one can only repeat what
        was already said or <b style={{color:pal.warmT}}>contradict</b> it. That second
        possibility is open at any count at all, and where it happens nothing survives.
      </div>
      <div style={{marginTop:"0.55rem",fontSize:"1.18rem",color:pal.ink2,lineHeight:1.7}}>
        Every outcome in this chapter is that same countdown, ending one of three ways.
      </div>
    </motion.div>

    {/* What's ahead, as a roadmap itinerary rather than a third row of
        cards. */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:2.12}}
      style={{borderTop:`1px solid ${pal.bdr}`,paddingTop:"1.1rem",marginBottom:"0.5rem"}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:800,
        color:pal.warmT,textTransform:"uppercase",letterSpacing:"0.12em",marginBottom:"0.9rem",textAlign:"center"}}>
        Where this goes next
      </div>
      <div style={{display:"flex",alignItems:"flex-start",justifyContent:"center",gap:0,flexWrap:"wrap"}}>
        {BUILD.map((c,i)=>(
          <div key={i} style={{display:"flex",alignItems:"flex-start"}}>
            <motion.div initial={{opacity:0,scale:0.7}} animate={{opacity:1,scale:1}}
              transition={{delay:2.22+i*0.12,type:"spring",stiffness:320}}
              style={{display:"flex",flexDirection:"column",alignItems:"center",width:126,textAlign:"center"}}>
              <div style={{width:38,height:38,borderRadius:"50%",background:dark?"#1a1714":"#fff",
                border:`2px solid ${pal.warm}`,display:"flex",alignItems:"center",justifyContent:"center",
                fontSize:"1.15rem",marginBottom:"0.5rem"}}>{c.icon}</div>
              <div style={{fontSize:"1.02rem",color:pal.ink,lineHeight:1.45}}>{c.text}</div>
            </motion.div>
            {i<BUILD.length-1&&(
              <div style={{width:36,height:2,background:pal.bdr,marginTop:17,
                backgroundImage:`repeating-linear-gradient(to right, ${pal.bdr} 0 4px, transparent 4px 8px)`}}/>
            )}
          </div>
        ))}
      </div>
    </motion.div>

    <Next dark={dark} onClick={next}/>
  </>
}

// ── S1: Hook intro ─────────────────────────────────────────────────────────
function Slide1({next, dark}) {
  const pal = P(dark)
  const [phase, setPhase] = useState(0)
  // 0=cinematic  1=try it  2=found  3=reflect  4=graph

  const [howMethod, setHowMethod] = useState(null)
  const [yStepDone, setYStepDone] = useState(false)

  // The hunt, and the reason for it. Equation (1) is the machine the block
  // above builds: feed it an x and it returns the only y that keeps (1) true.
  // Equation (2) is the judge: it says whether that pair is the crossing. The
  // reader walks x until the judge agrees, which is a real search with a real
  // cost, and that cost is what the next two slides are for. The demo x is 1
  // rather than 3 because running the machine at the answer gives the answer
  // away before the search begins.
  const [huntX, setHuntX] = useState(0)
  const [huntFound, setHuntFound] = useState(false)
  const triedRef = useRef(new Set([0]))
  const huntY = 7 - 2*huntX
  const huntGap = huntX - huntY        // equation (2)'s left side, wants 2
  const huntOk = huntGap === 2
  useEffect(()=>{
    if(phase===2 && huntOk && !huntFound){ setHuntFound(true); playSound("discover") }
  },[phase, huntOk, huntFound])
  // x − y runs from −10 (x = −1) to 11 (x = 6), monotonically, so the track
  // below is a genuine "warmer / colder" and never doubles back on itself.
  const trackX = g => 10 + ((g + 10) / 21) * 280

  // Phase 0: the reader drags a pin to predict where the two lines cross. The
  // pin IS the position being taught, so dragging it is the right move.
  //
  // One mapping generates the axes, both lines and the marker, so the picture
  // cannot drift away from the system on the card. The grid is 22px per unit;
  // the system is 2x + y = 7, slope −2, and x − y = 2, slope +1; and the
  // marker sits at (3, 1), which is what every other panel of this slide, and
  // the next slide, says the answer is.
  const U0 = 22, OX0 = 110, OY0 = 110           // px per unit, and the origin
  const gx = mx => OX0 + mx * U0
  const gy = my => OY0 - my * U0
  const trueX0 = gx(3), trueY0 = gy(1)          // (3, 1): the actual solution
  const [guess0, setGuess0] = useState({ x:120, y:64 })
  const [guess0Locked, setGuess0Locked] = useState(false)
  const [dragging0, setDragging0] = useState(false)
  const svg0Ref = useRef(null)
  const dist0 = Math.hypot(guess0.x-trueX0, guess0.y-trueY0)
  const guess0Good = dist0 < 30
  function moveGuess0(e) {
    if(guess0Locked || !svg0Ref.current) return
    const rect = svg0Ref.current.getBoundingClientRect()
    const sx = 300/rect.width, sy = 160/rect.height
    setGuess0({
      x: Math.min(292, Math.max(8, (e.clientX-rect.left)*sx)),
      y: Math.min(152, Math.max(8, (e.clientY-rect.top)*sy)),
    })
  }

  // Pi presence during reading/exploring phases
  useEffect(()=>{
    if(phase===0) return piPresence("reading", 5000)  // time to read the hook
    if(phase===1) return piPresence("exploring", 8000) // trying values
    if(phase===2) return piPresence("exploring", 9000) // hunting for the x
    return ()=>piSilence()
  },[phase])


  const W=260, H=160, cx=W/2, cy=H/2, sc=20
  function svgX(v){ return cx+v*sc }
  function svgY(v){ return cy-v*sc }

  // Two options, and neither is wrong, because both are things the hunt above
  // actually allows. What separates them is what they cost, which is the
  // point the block underneath makes.
  const methods = [
    { key:"guess", label:"I moved x until the second equation stopped complaining", icon:"🎲",
      title:"Trial and error, and it worked",
      reveal:"It worked for two reasons, and neither of them is the method: the crossing happened to land on a whole number, and the dial had only eight places to stop. Take either away and the walk has nothing to recommend it." },
    { key:"read", label:"I read the two equations and worked out which x had to be right", icon:"🎯",
      title:"You did algebra and did not call it that",
      reveal:"Then you did in your head what the next two slides do on paper: you used one equation against the other instead of testing pairs against both. That move does not care whether the answer is a whole number, which is exactly why it is the one worth learning." },
  ]

  return <>
    {/* One sentence, and it points at what to do. */}
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:"Find where the two lines agree, and you've found your position." },
    ]}/>
    {phase===0&&(
      <motion.div initial={{opacity:0}} animate={{opacity:1}} transition={{duration:0.4}}>

        {/* GPS story: text first, then the graph */}
        <motion.div initial={{opacity:0,y:-10}} animate={{opacity:1,y:0}}
          transition={{delay:0.1}}
          style={{marginBottom:"1rem"}}>
          {/* This slide is the only one without a SectionTitle, so its own
              hero line gets the same treatment directly: tick and eyebrow
              above it, heading a notch larger and heavier. */}
          <div style={{display:"flex",alignItems:"center",gap:"0.55rem",marginBottom:"0.55rem"}}>
            <div style={{width:"20px",height:"3px",borderRadius:"2px",background:pal.warm,flexShrink:0}}/>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",fontWeight:700,
              letterSpacing:"0.16em",textTransform:"uppercase",color:pal.warmT}}>What a system is</div>
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.22rem",
            fontWeight:800,color:pal.warmT,lineHeight:1.25,letterSpacing:"-0.015em",marginBottom:"0.6rem"}}>
            Your GPS has no idea<br/>where you are.
          </div>
          <div style={{fontSize:"1.18rem",color:pal.ink,lineHeight:1.85,marginBottom:"0.7rem"}}>
            It knows one thing about you: your <strong>distance from four satellites</strong>.
            That is four equations, one per satellite.
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.45rem",
            color:pal.sandT,fontWeight:700,lineHeight:1.4,marginBottom:"0.7rem",
            borderLeft:`4px solid ${pal.sand}`,paddingLeft:"0.8rem"}}>
            You are the one point<br/>that keeps all four true at once.
          </div>
          <div style={{fontSize:"1.18rem",color:pal.ink,lineHeight:1.85}}>
            Two lines crossing on paper. Four spheres intersecting in space.
            <strong style={{color:pal.sageT}}> Same idea, different scale.</strong>
            <br/>And your phone bins the answer and solves the whole thing again a second later,
            for as long as the map is open.
          </div>
        </motion.div>

        {/* Stage directions are wasted words here. The question the slide
            actually asks is set at size, with a two word pill under it and
            the pulsing halo on the pin itself below, so the grab target
            announces itself instead of being described. */}
        <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
          transition={{delay:0.4}}
          style={{textAlign:"center",marginBottom:"0.7rem"}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:700,
            color:pal.ink,lineHeight:1.4}}>
            Where do these two cross?
          </div>
          <div style={{display:"inline-flex",alignItems:"center",gap:"0.5rem",marginTop:"0.6rem",
            fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:800,
            letterSpacing:"0.08em",textTransform:"uppercase",color:pal.warmT,
            background:dark?`${pal.warm}22`:`${pal.warm}12`,border:`1.5px solid ${pal.warm}`,
            borderRadius:20,padding:"0.42rem 1rem"}}>
            <motion.span animate={{y:[0,4,0]}} transition={{duration:1.5,repeat:Infinity,ease:"easeInOut"}}
              style={{display:"inline-block"}}>✥</motion.span>
            Drag the pin
          </div>
        </motion.div>

        {/* Graph: user drags a pin to predict the crossing point */}
        <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}
          transition={{delay:0.5}}
          style={{background:dark?"#0a0906":"#f0ebe0",borderRadius:16,
            overflow:"hidden",marginBottom:"1rem",touchAction:"none",
            boxShadow:dark?"0 4px 24px rgba(0,0,0,0.4)":"0 4px 24px rgba(0,0,0,0.08)"}}>
          <svg ref={svg0Ref} viewBox="0 0 300 160" width="100%"
            onPointerDown={e=>{ if(guess0Locked) return; e.currentTarget.setPointerCapture(e.pointerId); setDragging0(true); moveGuess0(e) }}
            onPointerMove={e=>{ if(dragging0) moveGuess0(e) }}
            onPointerUp={()=>setDragging0(false)}
            onPointerCancel={()=>setDragging0(false)}
            style={{display:"block",cursor:guess0Locked?"default":dragging0?"grabbing":"grab"}}>
            {[-4,-2,0,2,4,6,8].map(v=>(
              <line key={`v${v}`} x1={gx(v)} y1={0} x2={gx(v)} y2={160}
                stroke={dark?"#1a1714":"#e8e4da"} strokeWidth={1}/>
            ))}
            {[-2,0,2,4].map(v=>(
              <line key={`h${v}`} x1={0} y1={gy(v)} x2={300} y2={gy(v)}
                stroke={dark?"#1a1714":"#e8e4da"} strokeWidth={1}/>
            ))}
            <line x1={0} y1={gy(0)} x2={300} y2={gy(0)}
              stroke={dark?"#2a2520":"#ccc5b8"} strokeWidth={1.2}/>
            <line x1={gx(0)} y1={0} x2={gx(0)} y2={160}
              stroke={dark?"#2a2520":"#ccc5b8"} strokeWidth={1.2}/>
            {/* 2x + y = 7, i.e. y = 7 − 2x, clipped to the visible band */}
            <line x1={gx(1)} y1={gy(5)} x2={gx(4.6)} y2={gy(-2.2)}
              stroke={pal.warm} strokeWidth={2.5} strokeLinecap="round"/>
            {/* x − y = 2, i.e. y = x − 2 */}
            <line x1={gx(-0.2)} y1={gy(-2.2)} x2={gx(7)} y2={gy(5)}
              stroke={pal.sage} strokeWidth={2.5} strokeLinecap="round"/>

            {/* A motion.circle that animates `r` must also carry a static r
                attribute. Without it framer-motion reads the radius off a DOM
                node that has none, gets undefined, and writes that straight
                back on the first frame; the browser rejects it with `<circle>
                attribute r: Expected length, "undefined"`. */}
            {guess0Locked&&<>
              <motion.circle r={0}
                initial={{r:0,opacity:0}} animate={{r:12,opacity:1}}
                transition={{type:"spring",stiffness:220}}
                cx={trueX0} cy={trueY0}
                fill={pal.sand} stroke={dark?"#0a0906":"#f0ebe0"} strokeWidth={2.5}
                style={{filter:`drop-shadow(0 0 10px ${pal.sand})`}}/>
              <motion.text
                initial={{opacity:0}} animate={{opacity:1}}
                x={trueX0} y={trueY0-20} fontSize={13} textAnchor="middle"
                fontFamily="DM Mono" fill={pal.sand} fontWeight="bold">you are here</motion.text>
            </>}

            {/* A soft halo breathes under the pin until it is first moved, so
                the drag target is seen rather than explained. Purely
                decorative, gone on drag. */}
            {!dragging0 && !guess0Locked && (
              <motion.circle initial={{r:14,opacity:0.75}} cx={guess0.x} cy={guess0.y} r={14} fill="none"
                stroke={pal.warm} strokeWidth={2}
                animate={{ r:[14,25,14], opacity:[0.75,0,0.75] }}
                transition={{ duration:1.9, repeat:Infinity, ease:"easeOut" }}/>
            )}
            {/* Draggable guess pin: the pin IS the position being taught */}
            <circle cx={guess0.x} cy={guess0.y} r={14}
              fill={guess0Locked?(guess0Good?pal.sage:"#A32D2D"):pal.warm}
              stroke={dark?"#0a0906":"#f0ebe0"} strokeWidth={3}
              style={{filter:"drop-shadow(0 2px 8px rgba(0,0,0,0.35))"}}/>
          </svg>
        </motion.div>

        {!guess0Locked ? (
          <motion.button whileTap={{scale:0.97}} whileHover={{y:-2}}
            onClick={()=>{ setGuess0Locked(true); playSound(guess0Good?"discover":"wrong") }}
            style={{width:"100%",padding:"0.95rem",background:pal.warm,border:"none",
              borderRadius:14,color:"#fff",fontSize:"1rem",fontWeight:700,
              cursor:"pointer",boxShadow:`0 6px 24px ${pal.warm}55`}}>
            Lock in my guess →
          </motion.button>
        ) : (
          <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}>
            <div style={{padding:"0.85rem 1rem",borderRadius:12,marginBottom:"0.9rem",
              background:guess0Good?(dark?"rgba(45,90,78,0.12)":"rgba(45,90,78,0.07)"):(dark?"rgba(163,45,45,0.1)":"rgba(163,45,45,0.06)"),
              border:`1.5px solid ${guess0Good?pal.sage:"#A32D2D"}`,
              fontSize:"1.05rem",color:pal.ink,lineHeight:1.8}}>
              <div style={{marginBottom:"0.6rem"}}>
                <Coach mood={guess0Good?"correct":"wrong"}
                  message={guess0Good?"Right on the crossing.":"Close. The real one is the gold dot."}
                  size={50} showBubble={true} autoSpeak dark={dark}/>
              </div>
              <div style={{fontSize:"1.15rem",lineHeight:1.8}}>
                {guess0Good
                  ? <>That single point is the only spot that satisfies both lines at once.
                      It's exactly what your GPS is hunting for, just with two more
                      dimensions and two more satellites.</>
                  : <>Your GPS can't eyeball it either:{" "}
                      <strong>it solves the two equations exactly</strong>,
                      the same way you're about to.</>}
              </div>
            </div>
            <motion.button whileTap={{scale:0.97}} whileHover={{y:-2}}
              onClick={()=>{ setPhase(1); piSilence() }}
              style={{width:"100%",padding:"0.95rem",background:pal.warm,border:"none",
                borderRadius:14,color:"#fff",fontSize:"1rem",fontWeight:700,
                cursor:"pointer",boxShadow:`0 6px 24px ${pal.warm}55`}}>
              Find it exactly, with algebra →
            </motion.button>
          </motion.div>
        )}
      </motion.div>
    )}

    {phase===1&&(
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}>

        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.6rem",
          fontWeight:700,color:pal.ink,lineHeight:1.4,marginBottom:"0.7rem"}}>
          Why does this system<br/>
          <em style={{color:pal.warmT}}>have exactly one solution?</em>
        </div>

        {/* The two equations are the object this slide is about, so they get
            hero size instead of sitting at the same weight as the prose
            around them. */}
        <div style={{display:"flex",alignItems:"center",gap:"0.8rem",
          padding:"1rem 1.1rem",borderRadius:14,marginBottom:"0.9rem",
          background:dark?"rgba(200,96,42,0.07)":"rgba(200,96,42,0.04)",
          border:`1.5px solid ${pal.warm}33`,boxShadow:dark?"0 2px 12px rgba(0,0,0,0.22)":"0 2px 10px rgba(200,96,42,0.06)"}}>
          <svg width="26" height="68" viewBox="0 0 22 56" style={{flexShrink:0}}>
            <path d="M18 2 Q6 2 6 14 L6 23 Q6 28 2 28 Q6 28 6 33 L6 42 Q6 54 18 54"
              fill="none" stroke={pal.warm} strokeWidth="2.5" strokeLinecap="round"/>
          </svg>
          <div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.85rem",
              color:pal.warmT,fontWeight:700,marginBottom:"0.15rem",letterSpacing:"-0.01em"}}>2x + y = 7</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.85rem",
              color:pal.sageT,fontWeight:700,letterSpacing:"-0.01em"}}>x − y = 2</div>
          </div>
        </div>

        {/* Four beats, each line alone is infinite, both together pin one
            point, reason rather than calculate, and here is the substitution
            to try: lead line, two cards, then the concrete setup for the
            question below. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.35rem",fontWeight:700,
          color:pal.ink,lineHeight:1.5,marginBottom:"0.7rem",textAlign:"center"}}>
          One line each. One point together.
        </div>
        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"0.6rem",marginBottom:"0.9rem"}}>
          {[
            {col:pal.warm,head:"Each alone",val:"∞",sub:"any (x, y) on that line works"},
            {col:pal.sage,head:"Both at once",val:"1",sub:"the single point they share"},
          ].map(({col,head,val,sub},i)=>(
            <div key={i} style={{borderRadius:12,padding:"0.7rem 0.8rem",textAlign:"center",
              border:`2px solid ${col}`,background:dark?`${col}14`:`${col}0a`}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.85rem",fontWeight:800,
                letterSpacing:"0.08em",textTransform:"uppercase",color:col}}>{head}</div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.1rem",fontWeight:800,
                color:col,lineHeight:1.15}}>{val}</div>
              <div style={{fontSize:"1.15rem",color:pal.ink2,lineHeight:1.45}}>{sub}</div>
            </div>
          ))}
        </div>
        {/* The most load-bearing sentence on this slide is that an equation
            in two unknowns is a MACHINE that converts one into the other.
            That one reading is the whole reason substitution exists, it is
            why a line has one degree of freedom, and it is what the next two
            slides build on, so it gets hero treatment rather than sitting in
            a 1.18rem tinted paragraph as an aside, plus the line on when to
            reach for it. */}
        <div style={{borderRadius:16,padding:"1.1rem 1.2rem",marginBottom:"0.9rem",
          border:`2px solid ${pal.sage}`,background:dark?`${pal.sage}12`:`${pal.sage}08`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",fontWeight:800,
            letterSpacing:"0.1em",textTransform:"uppercase",color:pal.sageT,marginBottom:"0.5rem"}}>
            {/* The eyebrow names the idea underneath it, which is that one
                equation is a machine, rather than telling the reader how to
                think. The instruction is already carried by the card's own
                hero line and by the run-it question below. */}
            What one equation really is
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:700,
            color:pal.ink,lineHeight:1.45,marginBottom:"0.7rem"}}>
            One equation is not a fact about two numbers. It is a{" "}
            <span style={{color:pal.sageT}}>machine that turns x into y</span>.
          </div>
          <div style={{textAlign:"center",padding:"0.5rem 0 0.6rem"}}>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.3rem",fontWeight:800,
              color:pal.warmT,lineHeight:1.25,letterSpacing:"-0.015em"}}>
              2x + y = 7 <span style={{color:pal.ink2,fontSize:"1.5rem"}}>becomes</span> y = 7 − 2x
            </div>
          </div>
          <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.8}}>
            Feed it any x and it hands back the only y that keeps equation (1) true. That is
            exactly what <b style={{color:pal.sageT}}>one degree of freedom</b> looks like from
            the inside, and it is the entire mechanism behind{" "}
            <b style={{color:pal.sageT}}>substitution</b>: a machine like this can be poured into
            the other equation to delete a variable from it.
          </div>
          <div style={{marginTop:"0.6rem",fontSize:"1.18rem",color:pal.ink2,lineHeight:1.75}}>
            Reach for it the moment one variable is alone, or one step away from alone.
            Run the machine once, on any x you like, and watch it refuse to let you pick y too.
          </div>
        </div>

        {/* The arena brings its own frame, so this wrapper is only a spacing
            stack. */}
        {/* This card's coachTip frames the question against the machine the
            reader built two blocks up and says nothing about what the machine
            returns: performing the arithmetic there would be the hint's job
            and the explanation's answer, and it would be the same sentence
            four of this module's tips are built on. */}
        <div style={{display:"flex",flexDirection:"column",gap:"0.8rem",marginBottom:"0.9rem"}}>
          <MCQCard dark={dark} topic="Forcing y from x" flavour="predict"
            bridge="Pick x yourself and watch the equation refuse to let you pick y as well. That refusal is the whole subject."
            coachTip="The rearranged line two blocks up is a machine you already built. Nothing new is being asked for here: this is the first x you get to put into it."
            prompt={<>Run the machine at <strong>x = 1</strong>: equation (1) becomes <strong>2(1) + y = 7</strong>. What y does it hand back?</>}
            options={["5","9","−5","2"]} correct={0}
            hint="Only one number in that line is still unknown. Tidy the left side until y is the last thing standing, and read what has to sit opposite it."
            explanation={<>
              <ExSteps dark={dark} accent={pal.warm} steps={[
                <>The x-term is now just a number: 2(1) = <strong>2</strong>, so the equation reads 2 + y = 7.</>,
                <>Nothing is left to choose. y has to be <strong>5</strong>.</>,
              ]}/>
              <div style={{marginTop:"0.7rem"}}>You never picked y. The equation picked it for you the instant you fixed x. Which leaves the real question: was x = 1 the right thing to feed it?</div>
            </>}
            takeaway={<>Fix one unknown and a linear equation forces the other. You only ever get to choose once per line.</>}
            onDone={()=>setYStepDone(true)}/>
          {yStepDone && <Next dark={dark} onClick={()=>setPhase(2)}/>}
        </div>
      </motion.div>
    )}

    {/* ── Phase 2: the hunt ────────────────────────────────────────────────
        The machine above is a real machine, so it is wired to a dial: pick an
        x, (1) hands back the only y it allows, and (2) says whether that pair
        is the crossing. The reader walks it in, rather than being told "x =
        3, y = 1" and then asked how it was found. */}
    {phase===2&&(
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.6rem",fontWeight:700,
          color:pal.ink,lineHeight:1.4,marginBottom:"0.55rem"}}>
          (1) let you choose.<br/>
          <em style={{color:pal.warmT}}>(2) will not.</em>
        </div>
        <div style={{fontSize:"1.18rem",color:pal.ink,lineHeight:1.8,marginBottom:"0.9rem"}}>
          x = 1 forced y = 5. Give that pair to the second equation and it wants{" "}
          <b style={{color:pal.sageT}}>x − y = 2</b> but gets <b style={{color:"#A32D2D"}}>−4</b>,
          so (1, 5) sits on the first line and nowhere near the second. Only one x survives both.
          Go and find it.
        </div>

        <div style={{background:pal.bg2,border:`1.5px solid ${pal.bdr}`,borderRadius:16,
          padding:"1rem 1.1rem",marginBottom:"0.9rem"}}>
          {/* The two roles, generator and judge, ARE what this playground
              teaches, so they are set at 1.02rem rather than in a caption
              slot above 2rem readouts. */}
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.02rem",fontWeight:800,
            letterSpacing:"0.1em",textTransform:"uppercase",color:pal.warmT,marginBottom:"0.35rem"}}>
            (1) hands back y
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"2rem",fontWeight:700,
            color:pal.ink,lineHeight:1.25,letterSpacing:"-0.015em",marginBottom:"0.8rem"}}>
            y = 7 − 2(<span style={{color:pal.warmT}}>{huntX}</span>) ={" "}
            <motion.span key={`hy${huntY}`} initial={{scale:1.25}} animate={{scale:1}}
              transition={{type:"spring",stiffness:420,damping:17}}
              style={{display:"inline-block",color:pal.warmT,fontWeight:800}}>{huntY}</motion.span>
          </div>

          <div style={{display:"flex",alignItems:"center",gap:"0.75rem",marginBottom:"1.1rem"}}>
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.15rem",fontWeight:800,
              color:pal.warmT,flexShrink:0,minWidth:"3.4rem"}}>x = {huntX}</span>
            <DragGauge value={huntX} min={-1} max={6} step={1} color={pal.warm} dark={dark}
              disabled={huntFound}
              onChange={v=>{ if(huntFound) return; triedRef.current.add(v); setHuntX(v) }}/>
          </div>

          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.02rem",fontWeight:800,
            letterSpacing:"0.1em",textTransform:"uppercase",
            color:huntOk?pal.sageT:pal.ink2,marginBottom:"0.35rem"}}>
            (2) judges the pair
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.85rem",fontWeight:700,
            color:pal.ink,lineHeight:1.3,letterSpacing:"-0.015em"}}>
            x − y = {huntX} − {huntY} ={" "}
            <motion.span key={`hg${huntGap}`} initial={{scale:1.25}} animate={{scale:1}}
              transition={{type:"spring",stiffness:420,damping:17}}
              style={{display:"inline-block",fontWeight:800,
                color:huntOk?pal.sageT:"#A32D2D"}}>{huntGap}</motion.span>
            <span style={{color:pal.ink2,fontSize:"1.1rem",fontFamily:"'DM Mono',monospace"}}>
              {" · wanted 2"}
            </span>
          </div>

          {/* Warmer or colder, on one track. x − y climbs from −10 to 11
              without ever turning back, so the marker moving towards the
              green tick is honest feedback rather than decoration. */}
          <svg viewBox="0 0 300 46" style={{width:"100%",height:"auto",display:"block",marginTop:"0.5rem"}}>
            <line x1={10} y1={30} x2={290} y2={30} stroke={pal.bdr} strokeWidth={3} strokeLinecap="round"/>
            <line x1={trackX(2)} y1={18} x2={trackX(2)} y2={42} stroke={pal.sage} strokeWidth={2.5} strokeLinecap="round"/>
            <text x={trackX(2)} y={13} textAnchor="middle" fontFamily="'DM Mono',monospace"
              fontSize="12" fontWeight="700" fill={pal.sageT}>2</text>
            <circle cx={trackX(huntGap)} cy={30} r={8} fill={huntOk?pal.sage:pal.warm}
              stroke={dark?"#181510":"#f2ede4"} strokeWidth={2.5}
              style={{transition:"cx 0.28s cubic-bezier(.2,.7,.3,1), fill 0.25s"}}/>
          </svg>

          <div style={{textAlign:"center",marginTop:"0.4rem"}}>
            <motion.span key={`hv${huntGap}`} initial={{opacity:0,y:4}} animate={{opacity:1,y:0}}
              style={{display:"inline-flex",alignItems:"center",gap:"0.5rem",
                fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:800,
                letterSpacing:"0.08em",textTransform:"uppercase",
                color:huntOk?pal.sageT:pal.warmT,
                background:huntOk?(dark?`${pal.sage}22`:`${pal.sage}12`):(dark?`${pal.warm}22`:`${pal.warm}12`),
                border:`1.5px solid ${huntOk?pal.sage:pal.warm}`,borderRadius:20,
                padding:"0.4rem 1rem"}}>
              {huntOk ? "both equations true" : huntGap < 2 ? "under 2 · raise x" : "over 2 · lower x"}
            </motion.span>
          </div>
        </div>

        {huntFound&&(
          <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}>
            <motion.div initial={{scale:0.7,opacity:0}} animate={{scale:1,opacity:1}}
              transition={{type:"spring",stiffness:280}}
              style={{fontFamily:"'Fraunces',serif",fontSize:"2.2rem",fontWeight:700,
                color:pal.sageT,textAlign:"center",marginBottom:"0.5rem"}}>
              x = 3, y = 1 ✓
            </motion.div>
            <div style={{padding:"0.8rem 1rem",borderRadius:10,marginBottom:"0.9rem",
              background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.06)",
              border:`1.5px solid ${pal.sage}44`,fontSize:"1.15rem",color:pal.ink,lineHeight:1.85}}>
              Equation (1) fixed y = 1 the instant you chose x = 3, and equation (2) agreed:
              3 − 1 = 2.
              <br/><strong style={{color:pal.sageT}}>Both constraints met, and you are the one who
              found it.</strong>
            </div>
            <Next dark={dark} onClick={()=>setPhase(3)}/>
          </motion.div>
        )}
      </motion.div>
    )}

    {/* ── Phase 3: what that search actually cost ──────────────────────────── */}
    {phase===3&&!howMethod&&(
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.55rem",fontWeight:700,
          color:pal.ink,lineHeight:1.45,textAlign:"center",marginBottom:"0.3rem"}}>
          How did you get there?
        </div>
        <div style={{fontSize:"1.15rem",color:pal.ink2,lineHeight:1.7,textAlign:"center",
          marginBottom:"0.9rem"}}>
          Neither answer is the wrong one. They cost different amounts.
        </div>
        {methods.map(({key,label,icon})=>(
          <motion.button key={key} whileHover={{scale:1.02,y:-2,borderColor:pal.warm,boxShadow:dark?"0 4px 16px rgba(0,0,0,0.3)":"0 4px 16px rgba(0,0,0,0.08)"}} whileTap={{scale:0.96}}
            onClick={()=>{setHowMethod(key);playSound("tick"); coachSay("idle", key==="guess"?"It landed because the answer was a whole number. That will not last.":"Then you were already doing the thing the next two slides are about.")}}
            style={{display:"flex",alignItems:"center",gap:"0.7rem",
              width:"100%",padding:"0.95rem 1.1rem",marginBottom:"0.5rem",
              borderRadius:11,border:`1.5px solid ${pal.bdr}`,textAlign:"left",
              fontSize:"1.12rem",cursor:"pointer",lineHeight:1.5,transition:"border-color 0.2s",
              background:dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.03)",color:pal.ink}}>
            <span style={{fontSize:"1.35rem",flexShrink:0}}>{icon}</span>
            <span>{label}</span>
          </motion.button>
        ))}
      </motion.div>
    )}

    {phase===3&&howMethod&&(
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}>
        <div style={{padding:"1rem 1.1rem",borderRadius:14,marginBottom:"0.9rem",
          background:dark?"rgba(45,90,78,0.12)":"rgba(45,90,78,0.07)",
          border:`2px solid ${pal.sage}`}}>
          <div style={{display:"flex",alignItems:"center",gap:"0.6rem",marginBottom:"0.45rem"}}>
            <span style={{fontSize:"1.6rem",lineHeight:1}}>
              {methods.find(m=>m.key===howMethod)?.icon}
            </span>
            <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.42rem",fontWeight:800,
              color:pal.sageT,lineHeight:1.3}}>
              {methods.find(m=>m.key===howMethod)?.title}
            </span>
          </div>
          <div style={{fontSize:"1.18rem",color:pal.ink,lineHeight:1.85}}>
            {methods.find(m=>m.key===howMethod)?.reveal}
          </div>
          <div style={{marginTop:"0.7rem",fontFamily:"'DM Mono',monospace",fontSize:"1rem",
            fontWeight:800,letterSpacing:"0.04em",color:pal.ink2}}>
            x values put through the machine: {triedRef.current.size} of the 8 the dial offered
          </div>
        </div>

        {/* The reason, where a table of contents would otherwise sit: a
            search approaches an answer and an algebraic move produces one,
            and the gap between those two verbs is the whole rest of the
            module. */}
        <div style={{borderRadius:16,padding:"1.05rem 1.15rem",marginBottom:"0.9rem",
          border:`2px solid ${pal.sand}`,background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",fontWeight:800,
            letterSpacing:"0.1em",textTransform:"uppercase",color:pal.sandT,marginBottom:"0.5rem"}}>
            What searching costs
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:800,
            color:pal.ink,lineHeight:1.35,letterSpacing:"-0.015em",marginBottom:"0.7rem"}}>
            A search <span style={{color:pal.sandT}}>approaches</span> the answer. Algebra{" "}
            <span style={{color:pal.sandT}}>produces</span> it.
          </div>
          <div style={{fontSize:"1.18rem",color:pal.ink,lineHeight:1.8}}>
            Nothing forces a crossing onto a whole number, and the moment it sits at 2.37 a walk
            along x can get closer forever without arriving. Add a third unknown and you are no
            longer walking a line, you are hunting through a volume.
          </div>
          <div style={{marginTop:"0.6rem",fontSize:"1.18rem",color:pal.ink,lineHeight:1.8}}>
            So the next two slides are moves that hand you the number instead:{" "}
            <b style={{color:pal.warmT}}>elimination</b> deletes a variable by cancelling it,{" "}
            <b style={{color:pal.sageT}}>substitution</b> deletes it by replacing it. Neither one
            ever tries a value.
          </div>
        </div>

        <motion.button whileHover={{y:-2,background:dark?`${pal.warm}1a`:`${pal.warm}0d`}} whileTap={{scale:0.97}} onClick={()=>setPhase(4)}
          style={{width:"100%",padding:"0.75rem",background:"transparent",
            border:`2px solid ${pal.warm}`,borderRadius:10,color:pal.warmT,
            fontSize:"0.95rem",fontWeight:700,cursor:"pointer",transition:"background 0.2s"}}>
          Show me on a graph →
        </motion.button>
      </motion.div>
    )}

    {phase>=4&&(
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}>
        <div style={{background:dark?"#0e0c08":"#f5f0e8",borderRadius:14,
          border:`1.5px solid ${pal.bdr}`,padding:"0.5rem 0.8rem",marginBottom:"0.9rem"}}>
          <svg viewBox={`0 0 ${W} ${H}`} width="100%">
            <line x1={8} y1={cy} x2={W-8} y2={cy}
              stroke={dark?"#3a3028":"#c8c0b4"} strokeWidth={1.5}/>
            <line x1={cx} y1={8} x2={cx} y2={H-8}
              stroke={dark?"#3a3028":"#c8c0b4"} strokeWidth={1.5}/>
            {/* SVG floors: axis numbers at 12px, the two line labels at 13px,
                and the solution point's own coordinates at 17px, since that
                pair is the whole point of the picture. */}
            {[-4,-3,-2,-1,1,2,3,4].map(v=>(
              <text key={v} x={svgX(v)} y={cy+15} fontSize={12} textAnchor="middle"
                fontFamily="DM Mono" fill={dark?"#5a5048":"#888070"}>{v}</text>
            ))}
            <line x1={svgX(-1)} y1={svgY(9)} x2={svgX(4.5)} y2={svgY(-2)}
              stroke={pal.warm} strokeWidth={2.5} strokeLinecap="round"/>
            <text x={W-10} y={svgY(-2)+4} fontSize={13} textAnchor="end"
              fontFamily="DM Mono" fill={pal.warm} fontWeight="bold">2x+y=7</text>
            <line x1={svgX(-2)} y1={svgY(-4)} x2={svgX(4.5)} y2={svgY(2.5)}
              stroke={pal.sage} strokeWidth={2.5} strokeLinecap="round"/>
            <text x={W-10} y={svgY(2.5)-7} fontSize={13} textAnchor="end"
              fontFamily="DM Mono" fill={pal.sage} fontWeight="bold">x−y=2</text>
            <motion.circle r={0} initial={{r:0}} animate={{r:11}}
              transition={{type:"spring",stiffness:300}}
              cx={svgX(3)} cy={svgY(1)}
              fill={pal.sand} stroke={dark?"#0e0c08":"#f5f0e8"} strokeWidth={2.5}
              style={{filter:`drop-shadow(0 2px 8px ${pal.sand}aa)`}}/>
            <motion.text initial={{opacity:0}} animate={{opacity:1}} transition={{delay:0.4}}
              x={svgX(3)+15} y={svgY(1)+6} fontSize={17}
              fontFamily="Fraunces" fill={pal.sand} fontWeight="bold">(3, 1)</motion.text>
          </svg>
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.55rem",fontWeight:700,
          color:pal.ink,lineHeight:1.5,marginBottom:"0.9rem",textAlign:"center"}}>
          Every equation is a line.<br/>
          Every system is one question:<br/>
          <em style={{color:pal.sandT}}>where do they cross?</em>
        </div>
        <SlideVerdict dark={dark} accent={pal.warm}/>
        <LevelBadge dark={dark} label="System = find the crossing point"/>
        <Next dark={dark} onClick={next}/>
      </motion.div>
    )}
  </>
}

// ── Tiny balance-scale widget: a true equation is a scale that stays level ────
function BalanceScale({ leftVal, rightVal, dark }) {
  const pal = P(dark)
  const diff = rightVal - leftVal
  const angle = Math.max(-11, Math.min(11, diff * 3.5))
  const balanced = diff === 0
  const col = balanced ? pal.sage : pal.warm
  return (
    <div style={{display:"flex",flexDirection:"column",alignItems:"center",padding:"0.3rem 0 0.5rem"}}>
      <svg width="220" height="104" viewBox="0 0 220 104">
        <line x1="110" y1="96" x2="110" y2="38" stroke={pal.ink2} strokeWidth="4" strokeLinecap="round"/>
        <polygon points="99,96 121,96 110,86" fill={pal.ink2}/>
        <motion.g animate={{ rotate: angle }} transition={{ type:"spring", stiffness:170, damping:14 }}
          style={{ transformOrigin:"110px 38px" }}>
          <line x1="30" y1="38" x2="190" y2="38" stroke={pal.ink} strokeWidth="4" strokeLinecap="round"/>
          <line x1="30" y1="38" x2="30" y2="62" stroke={pal.ink2} strokeWidth="2"/>
          <line x1="190" y1="38" x2="190" y2="62" stroke={pal.ink2} strokeWidth="2"/>
          <motion.rect initial={{fill:col}} x="6" y="62" width="48" height="26" rx="8" fill={col}
            animate={{ fill: col }} transition={{ duration:0.25 }}/>
          <text x="30" y="80" textAnchor="middle" fontSize="15" fontWeight="700" fill="#fff"
            fontFamily="'DM Mono',monospace">{leftVal}</text>
          <motion.rect initial={{fill:col}} x="166" y="62" width="48" height="26" rx="8" fill={col}
            animate={{ fill: col }} transition={{ duration:0.25 }}/>
          <text x="190" y="80" textAnchor="middle" fontSize="15" fontWeight="700" fill="#fff"
            fontFamily="'DM Mono',monospace">{rightVal}</text>
        </motion.g>
      </svg>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.05rem",fontWeight:800,
        letterSpacing:"0.04em",color:col}}>
        {balanced ? "⚖️ still level" : "⚠ it tips: not equal any more"}
      </div>
    </div>
  )
}

// Interactive discovery: why is adding to (or combining) two equations legal?
// The scale is played with before any explanation is offered, so the "why"
// arrives as a payoff line only after both outcomes have been felt.
function BalanceWhy({ dark }) {
  const pal = P(dark)
  const [mode, setMode] = useState("both") // "both" | "left"
  const [amt, setAmt] = useState(0)
  const [triedBoth, setTriedBoth] = useState(false)
  const [triedLeft, setTriedLeft] = useState(false)

  const leftVal = 5 + amt
  const rightVal = mode === "both" ? 5 + amt : 5

  function changeMode(m) {
    setMode(m)
    if (amt > 0) { if (m === "both") setTriedBoth(true); else setTriedLeft(true) }
  }
  function changeAmt(v) {
    setAmt(v)
    if (v > 0) { if (mode === "both") setTriedBoth(true); else setTriedLeft(true) }
  }

  const discovered = triedBoth && triedLeft

  return (
    <div style={{background:pal.bg2,border:`1.5px solid ${pal.bdr}`,borderRadius:14,
      padding:"1rem 1.1rem",marginBottom:"1rem"}}>
      {/* The scale says by itself that it starts at 5 = 5 and that weight can
          be added, so the equation gets hero size with the live weight inside
          it, the invitation shrinks to a two word pill, and the gauge handle
          carries the motion cue. */}
      <div style={{textAlign:"center",marginBottom:"0.3rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.25rem",fontWeight:700,
          color:pal.ink,lineHeight:1.2,letterSpacing:"-0.02em"}}>
          5 + <motion.span key={`l${amt}`} initial={{scale:1.3}} animate={{scale:1}}
            transition={{type:"spring",stiffness:420,damping:17}}
            style={{display:"inline-block",color:pal.warmT,fontWeight:800}}>{amt}</motion.span>
          {" = "}5 + <motion.span key={`r${mode}${amt}`} initial={{scale:1.3}} animate={{scale:1}}
            transition={{type:"spring",stiffness:420,damping:17}}
            style={{display:"inline-block",color:pal.sageT,fontWeight:800}}>{mode==="both"?amt:0}</motion.span>
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.25rem",fontWeight:600,
          color:pal.ink,marginTop:"0.45rem",lineHeight:1.45}}>
          Is adding to an equation even allowed?
        </div>
        {/* A playground has to say what it proves, not just what to press.
            One line does it: name what to watch, the pans, and what the
            experiment settles, which of the two moves is legal on an
            equation. The payoff itself still arrives live, after both modes
            have been felt. */}
        <div style={{fontSize:"1.18rem",color:pal.ink2,lineHeight:1.7,marginTop:"0.5rem",
          maxWidth:440,marginLeft:"auto",marginRight:"auto"}}>
          Watch the <b style={{color:pal.ink}}>pans</b>, not the numbers. Only one of these two
          moves leaves the scale level, and that one is the only one algebra lets you do.
        </div>
        <div style={{display:"inline-flex",alignItems:"center",gap:"0.5rem",marginTop:"0.55rem",
          fontFamily:"'DM Mono',monospace",fontSize:"0.92rem",fontWeight:800,
          letterSpacing:"0.08em",textTransform:"uppercase",color:pal.sageT,
          background:dark?`${pal.sage}22`:`${pal.sage}12`,border:`1.5px solid ${pal.sage}`,
          borderRadius:20,padding:"0.38rem 0.95rem"}}>
          <motion.span animate={{x:[0,5,0]}} transition={{duration:1.5,repeat:Infinity,ease:"easeInOut"}}
            style={{display:"inline-block"}}>↔</motion.span>
          Add weight
        </div>
      </div>

      <BalanceScale leftVal={leftVal} rightVal={rightVal} dark={dark}/>

      <div style={{display:"flex",gap:"0.5rem",justifyContent:"center",marginBottom:"0.7rem"}}>
        <motion.button whileHover={{scale:1.04}} whileTap={{scale:0.96}}
          onClick={()=>changeMode("both")}
          style={{padding:"0.5rem 1.05rem",borderRadius:9,cursor:"pointer",
            fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:700,
            border:`1.5px solid ${pal.sage}`,
            background:mode==="both"?pal.sage:"transparent",
            color:mode==="both"?"#fff":pal.sageT}}>
          add to both sides
        </motion.button>
        <motion.button whileHover={{scale:1.04}} whileTap={{scale:0.96}}
          onClick={()=>changeMode("left")}
          style={{padding:"0.5rem 1.05rem",borderRadius:9,cursor:"pointer",
            fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:700,
            border:`1.5px solid ${pal.warm}`,
            background:mode==="left"?pal.warm:"transparent",
            color:mode==="left"?"#fff":pal.warmT}}>
          add to left only
        </motion.button>
      </div>

      <div style={{display:"flex",alignItems:"center",gap:"0.7rem"}}>
        <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.1rem",fontWeight:800,
          color:mode==="both"?pal.sageT:pal.warmT,flexShrink:0,minWidth:"2.4rem"}}>+{amt}</span>
        <DragGauge value={amt} min={0} max={6} step={1}
          onChange={v=>changeAmt(v)}
          color={mode==="both"?pal.sage:pal.warm} dark={dark}/>
      </div>

      <AnimatePresence>
        {discovered && (
          <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
            style={{marginTop:"0.8rem",padding:"0.85rem 1rem",borderRadius:10,
              background:dark?"rgba(45,90,78,0.12)":"rgba(45,90,78,0.07)",
              border:`1.5px solid ${pal.sage}`}}>
            {/* Lead line at size, then the argument in one tight sentence,
                rather than one paragraph holding the rule, the two equations
                restated and the conclusion. */}
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.35rem",fontWeight:700,
              color:pal.sageT,lineHeight:1.45,marginBottom:"0.5rem"}}>
              Same amount both sides, still balanced.<br/>Different amounts, it tips.
            </div>
            <div style={{fontSize:"1.15rem",color:pal.ink,lineHeight:1.8}}>
              That's the whole license for adding two equations. (1) says <em>2x+y</em> and{" "}
              <em>7</em> are equal; (2) says <em>x−y</em> and <em>2</em> are equal. Adding (2)'s
              left side to (1)'s left, and (2)'s right to (1)'s right, puts equal amounts on both
              pans of a balanced scale. It can't tip.
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

// ── S2: Elimination, reasoned through step by step ──────────────────────────────
function Slide2({next, dark}) {
  const slideId = useContext(SlideCtx)
  const later = useTimers()   // the compact x pick clears itself
  const pal = P(dark)
  const [xPick, setXPick] = useState(null)
  const xTries = useRef(0)    // feeds the slide's verdict
  // ONE anti-repeat ref pair shared by every question on this slide, so two
  // answered back to back can never land on the identical coach reaction
  // line.
  const correctRef = useRef(-1)
  const wrongRef = useRef(-1)
  const [phase, setPhase] = useState(0)
  // 0=think  1=confirm mult  2=cancellation  3=solve x  4=solve y  5=done
  const [xOk, setXOk] = useState(false)
  const [yOk, setYOk] = useState(false)
  const [multAnswered, setMultAnswered] = useState(false)
  const [xAnswered, setXAnswered] = useState(false)
  const [yAnswered, setYAnswered] = useState(false)

  // Eq(1): 2x + y = 7   Eq(2): x − y = 2
  // The y-coefficient is +1 in (1) and −1 in (2), so the multiplier m
  // has to satisfy 1 + m*(−1) = 0, which gives m = 1.

  useEffect(()=>{
    if(phase===0) return piPresence("thinking_aloud", 6000) // the multiplier
    if(phase===2) return piPresence("reading", 4000) // the cancellation
    return ()=>piSilence()
  },[phase])

  return <>
    {/* One sentence, and it names the move. */}
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:"Pick the right multiplier and one variable simply disappears." },
    ]}/>
    <motion.div initial={{opacity:0,y:-8}} animate={{opacity:1,y:0}}>
      <SectionTitle dark={dark} accent={pal.warm} eyebrow="Elimination">Make a variable disappear.</SectionTitle>
    </motion.div>

    {/* Four beats, a callback to the last slide, the stacking metaphor, the
        mechanism and a "no guessing, no graphing" flourish, do not fit one
        paragraph: lead line plus three cards, one beat each. */}
    <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:700,
      color:pal.ink,lineHeight:1.5,marginBottom:"0.75rem"}}>
      Last slide you walked x along until both equations agreed.<br/>
      <span style={{color:pal.warmT}}>Here is the move that never walks anywhere.</span>
    </div>
    {/* The same three beats said as consequences rather than as steps. A
        numbered recipe, stack them, multiply, one unknown left, says what to
        do and leaves no reason it should work, so the reader arrives at the
        multiplier question with three instructions and no argument. As
        consequences the three beats are the whole justification for
        elimination, and they set up the "family of lines" block further down
        rather than duplicating the wizard below. */}
    <div style={{marginBottom:"1.1rem"}}>
      {[
        {col:pal.warm, t:<>Both equations are <b style={{color:pal.warmT}}>true</b> at the crossing point. That is what being the crossing means.</>},
        {col:pal.sand, t:<>So anything you build by adding them together is <b style={{color:pal.sandT}}>true there too</b>, whatever multiples you use.</>},
        {col:pal.sage, t:<>And one of those combinations has <b style={{color:pal.sageT}}>no y left in it</b>, which leaves x with nowhere to hide.</>},
      ].map(({col,t},i)=>(
        <div key={i}>
          {i>0&&(
            <div style={{display:"flex",alignItems:"center",gap:"0.55rem",padding:"0.28rem 0 0.28rem 1.15rem"}}>
              <span style={{width:2,height:20,background:pal.bdr,display:"block",borderRadius:1}}/>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.8rem",fontWeight:800,
                letterSpacing:"0.16em",textTransform:"uppercase",color:pal.ink2}}>so</span>
            </div>
          )}
          <motion.div initial={{opacity:0,x:-8}} animate={{opacity:1,x:0}}
            transition={{delay:0.12+i*0.14}}
            style={{display:"flex",alignItems:"flex-start",gap:"0.7rem",
              borderRadius:12,padding:"0.72rem 0.9rem",
              border:`1.5px solid ${col}`,background:dark?`${col}12`:`${col}08`}}>
            <span style={{width:10,height:10,borderRadius:"50%",background:col,flexShrink:0,
              marginTop:"0.45rem"}}/>
            <span style={{fontSize:"1.18rem",color:pal.ink,lineHeight:1.6}}>{t}</span>
          </motion.div>
        </div>
      ))}
    </div>

    <BalanceWhy dark={dark}/>

    {/* System */}
    <div style={{display:"flex",alignItems:"center",gap:"0.7rem",
      padding:"0.8rem 1rem",borderRadius:12,marginBottom:"1rem",
      background:dark?"rgba(200,96,42,0.06)":"rgba(200,96,42,0.03)",
      border:`1.5px solid ${pal.warm}33`,boxShadow:dark?"0 2px 12px rgba(0,0,0,0.22)":"0 2px 10px rgba(200,96,42,0.06)"}}>
      <svg width="22" height="56" viewBox="0 0 22 56" style={{flexShrink:0}}>
        <path d="M18 2 Q6 2 6 14 L6 23 Q6 28 2 28 Q6 28 6 33 L6 42 Q6 54 18 54"
          fill="none" stroke={pal.warm} strokeWidth="2.5" strokeLinecap="round"/>
      </svg>
      <div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.8rem",
          color:pal.warmT,fontWeight:700,marginBottom:"0.15rem",letterSpacing:"-0.01em"}}>(1) 2x + y = 7</div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.8rem",
          color:pal.sageT,fontWeight:700,letterSpacing:"-0.01em"}}>(2) x − y = 2</div>
      </div>
    </div>

    {/* Phase 0: reason first */}
    {phase===0&&(
      <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}>
        {/* The two y-terms ARE the thing this step is about, so they are the
            hero, each in its own equation's colour, and the question under
            them is one line. */}
        <div style={{padding:"1rem",borderRadius:12,marginBottom:"0.9rem",textAlign:"center",
          background:dark?"rgba(200,96,42,0.08)":"rgba(200,96,42,0.05)",
          border:`1px solid ${pal.warm}33`}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.3rem",fontWeight:800,
            lineHeight:1.2,letterSpacing:"-0.02em",color:pal.ink}}>
            <span style={{color:pal.warmT}}>+y</span>
            {"  +  "}
            <span style={{color:pal.ink2}}>m</span>
            <span style={{color:pal.sageT}}>(−y)</span>
            {"  =  0"}
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:600,
            color:pal.ink,marginTop:"0.5rem",lineHeight:1.45}}>
            What multiplier kills the y?
          </div>
        </div>

        {/* The general condition and its solved form are the formula this
            slide exists to hand over, so they get their own bordered card, at
            size, with the one line on when to reach for it. Showing the
            multiplier condition only for THIS pair of equations would leave
            the technique an example rather than a tool. */}
        <div style={{borderRadius:14,padding:"0.95rem 1.1rem",marginBottom:"0.9rem",
          border:`2px solid ${pal.sand}`,background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",fontWeight:800,
            letterSpacing:"0.1em",textTransform:"uppercase",color:pal.sandT,marginBottom:"0.45rem"}}>
            The rule behind the number
          </div>
          <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.7,marginBottom:"0.6rem"}}>
            Whatever the system, the y-coefficients are some <b style={{color:pal.warmT}}>p</b> and
            some <b style={{color:pal.sageT}}>q</b>, and you want them gone after adding:
          </div>
          <div style={{textAlign:"center",fontFamily:"'Fraunces',serif",fontSize:"2.1rem",
            fontWeight:800,color:pal.ink,lineHeight:1.3,letterSpacing:"-0.015em",padding:"0.2rem 0 0.4rem"}}>
            <span style={{color:pal.warmT}}>p</span> + m·<span style={{color:pal.sageT}}>q</span> = 0
            <span style={{color:pal.ink2,fontSize:"1.35rem"}}>{"   so   "}</span>
            m = −<span style={{color:pal.warmT}}>p</span>/<span style={{color:pal.sageT}}>q</span>
          </div>
          <div style={{fontSize:"1.18rem",color:pal.ink2,lineHeight:1.7}}>
            Reach for it whenever no variable is sitting alone: you never have to guess a
            multiplier, you divide two coefficients and flip the sign.
          </div>
        </div>

        <div style={{display:"flex",flexDirection:"column",gap:"0.8rem"}}>
          <MCQCard dark={dark} topic="Choosing the multiplier" flavour="work"
            bridge="You have the rule on the board: m = −p/q. Rules are cheap until you run one, so run it on the two numbers in front of you."
            correctMsgRef={correctRef} wrongMsgRef={wrongRef}
            coachTip="A multiplier has to leave the equation saying the same thing about x and y, which rules out anything that deletes a term you were not aiming at."
            prompt={<>The y-coefficients are <strong>p = +1</strong> in (1) and <strong>q = −1</strong> in (2). What do you multiply (2) by so the y-terms cancel on adding?</>}
            options={["1","−1","2","0"]} correct={0}
            hint="Everything you need is already written down. p and q are named in the question, m = −p/q is on the board two blocks up. Put one into the other instead of hunting for a number that looks right."
            explanation={<>
              <ExFormula dark={dark} accent={pal.warm} formula="m = −p/q = −(+1)/(−1) = 1"
                caption={<>Check it on the y-terms: +1 + 1×(−1) = <strong>0</strong>, so (1)'s +y and (2)'s −y annihilate.</>}/>
              {/* Why the zero multiplier needs a note of its own. */}
              <ExNote dark={dark} accent={pal.warm} label="Why 0 is not an answer">
                Multiplying (2) by 0 does remove its y. It also removes its <strong>x</strong> and its
                <strong> constant</strong>. What is left is 0 = 0: true, useless, and you are now one
                equation short.
              </ExNote>
            </>}
            takeaway={<>The multiplier is never a guess. It is −p/q, the two coefficients of the variable you want gone.</>}
            onDone={()=>setMultAnswered(true)}/>
          {multAnswered && <Next dark={dark} onClick={()=>setPhase(2)}/>}
        </div>
      </motion.div>
    )}

    {/* Phase 2: show the cancellation */}
    {phase>=2&&(
      <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}>
        <div style={{background:dark?"#0e0c08":"#faf7f2",borderRadius:14,
          border:`2px solid ${pal.sage}`,padding:"0.9rem 1rem",marginBottom:"0.9rem"}}>

          <div style={{display:"flex",alignItems:"baseline",gap:"0.5rem",
            marginBottom:"0.4rem"}}>
            {/* These two tags are the only thing saying which equation is
                which, on the one block whose answer is literally "(1) + (2)",
                so they are set at 1.05rem beside the 1.2rem equations. */}
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.05rem",
              color:pal.warmT,fontWeight:800,minWidth:28}}>(1)</span>
            <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink}}>
              2x + y = 7
            </span>
          </div>
          <div style={{display:"flex",alignItems:"baseline",gap:"0.5rem",
            marginBottom:"0.6rem"}}>
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.05rem",
              color:pal.sageT,fontWeight:800,minWidth:28}}>(2)</span>
            <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink}}>
              x − y = 2
            </span>
          </div>

          {/* The cancellation is the payoff of the whole slide, so it is
              drawn at hero size rather than at the same weight as the two
              lines feeding into it. */}
          <div style={{borderTop:`1px dashed ${pal.bdr}`,paddingTop:"0.7rem"}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:700,
              letterSpacing:"0.06em",color:pal.ink2,marginBottom:"0.4rem"}}>(1) + (2)  =</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.1rem",fontWeight:700,
              color:pal.ink,lineHeight:1.25,letterSpacing:"-0.015em"}}>
              3x +{" "}
              <motion.span
                initial={{opacity:1}} animate={{opacity:[1,1,0.34],scale:[1,1.12,1]}}
                transition={{delay:0.4,duration:0.7}}
                style={{color:"#A32D2D",fontWeight:800,display:"inline-block",
                  textDecoration:"line-through"}}>0y</motion.span>
              {" = 9"}
            </div>
            <motion.div initial={{opacity:0,y:4}} animate={{opacity:1,y:0}}
              transition={{delay:0.9}}
              style={{fontFamily:"'Fraunces',serif",fontSize:"2.3rem",
                color:pal.sageT,fontWeight:800,marginTop:"0.35rem",letterSpacing:"-0.015em"}}>
              → 3x = 9
            </motion.div>
          </div>
        </div>

        <div style={{padding:"0.8rem 1rem",borderRadius:10,marginBottom:"0.8rem",
          background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.06)",
          border:`1.5px solid ${pal.sage}44`,fontSize:"1.15rem",
          color:pal.ink,lineHeight:1.8}}>
          <strong style={{color:pal.sageT}}>y cancelled itself out.</strong>{" "}
          +y and −y came to zero. One equation, one unknown left: go.
        </div>

        {/* School teaches elimination as a procedure: multiply, add, the
            letter goes away. The reframing that makes it obvious instead of
            memorised is that (1) + m·(2) is ITSELF a line, and every line in
            that family passes through the intersection, because at that one
            point both of the sides being added are zero. So elimination never
            leaves the picture: it picks the one member of an infinite family
            that happens to stand straight up. If L1(x,y)=0 and L2(x,y)=0 at
            the solution, then L1 + m·L2 = 0 there too, for every m. */}
        <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.5}}
          style={{padding:"1.05rem 1.15rem",borderRadius:14,marginBottom:"0.9rem",
            border:`2px solid ${pal.sand}`,background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",fontWeight:800,
            letterSpacing:"0.1em",textTransform:"uppercase",color:pal.sandT,marginBottom:"0.5rem"}}>
            What you actually did
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:700,
            color:pal.ink,lineHeight:1.4,marginBottom:"0.8rem"}}>
            <span style={{color:pal.sandT}}>3x = 9 is a line too.</span> The vertical one through
            the answer.
          </div>
          <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(215px,1fr))",gap:"0.6rem"}}>
            <div style={{borderRadius:12,padding:"0.8rem 0.9rem",
              border:`1.5px solid ${pal.ink2}66`,background:dark?"rgba(255,255,255,0.03)":"rgba(0,0,0,0.02)"}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.25rem",fontWeight:800,
                color:pal.ink,marginBottom:"0.3rem"}}>(1) + m·(2)</div>
              <div style={{fontSize:"1.15rem",color:pal.ink,lineHeight:1.6}}>
                At the crossing both left sides already equal their right sides, so{" "}
                <b style={{color:pal.sandT}}>every m</b> gives a line through that same point.
              </div>
            </div>
            <div style={{borderRadius:12,padding:"0.8rem 0.9rem",
              border:`1.5px solid ${pal.sage}`,background:dark?`${pal.sage}12`:`${pal.sage}08`}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.25rem",fontWeight:800,
                color:pal.sageT,marginBottom:"0.3rem"}}>m = 1</div>
              <div style={{fontSize:"1.15rem",color:pal.ink,lineHeight:1.6}}>
                The one member of that family with <b style={{color:pal.sageT}}>no y in it</b>.
                A line with no y is vertical, and a vertical line names x outright.
              </div>
            </div>
          </div>
          <div style={{marginTop:"0.85rem",fontSize:"1.2rem",color:pal.ink,lineHeight:1.75}}>
            That is the honest description of elimination: you are not destroying information,
            you are <b style={{color:pal.sandT}}>steering through a whole family of lines</b> that
            all meet at your answer, and stopping at the one that reads the answer off directly.
          </div>
        </motion.div>
      </motion.div>
    )}

    {/* Phase 3: read x off the surviving line, as one compact row. A bridge,
        a coach tip, a hint, four options, a worked explanation and a takeaway
        wrapped around "3x = 9, what is x?" would be several times the size of
        the thought inside it, arriving straight after the two heaviest blocks
        on the slide. */}
    {phase>=2&&!xOk&&(
      <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
        style={{borderRadius:14,border:`2px solid ${pal.sage}`,padding:"0.95rem 1.05rem",
          marginBottom:"0.9rem",background:dark?`${pal.sage}10`:`${pal.sage}07`}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.84rem",fontWeight:800,
          letterSpacing:"0.12em",textTransform:"uppercase",color:pal.sageT,marginBottom:"0.45rem"}}>
          One division left
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:700,
          color:pal.ink,lineHeight:1.4,marginBottom:"0.7rem"}}>
          The family member with no y in it says{" "}
          <span style={{color:pal.sageT}}>3x = 9</span>. So x is?
        </div>
        <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(70px,1fr))",gap:"0.5rem"}}>
          {["3","6","9","12"].map(v=>{
            const sel = xPick===v
            const right = v==="3"
            return <motion.button key={v} whileHover={xAnswered?{}:{y:-2}} whileTap={{scale:0.95}}
              onClick={()=>{
                if(xAnswered) return
                setXPick(v); playSound(right?"discover":"wrong")
                xTries.current += 1
                if(right){ record(slideId, { firstTry: xTries.current === 1, tries: xTries.current })
                  setXAnswered(true) }
                else later(()=>setXPick(null), 850)
              }}
              style={{padding:"0.7rem 0.4rem",borderRadius:11,cursor:xAnswered?"default":"pointer",
                border:`2px solid ${sel?(right?pal.sage:"#A32D2D"):pal.bdr}`,
                background:sel?(right?"rgba(45,90,78,0.16)":"rgba(163,45,45,0.12)"):(dark?"rgba(255,255,255,0.04)":"#fff"),
                color:sel?(right?pal.sageT:"#A32D2D"):pal.ink,
                fontFamily:"'Fraunces',serif",fontSize:"1.45rem",fontWeight:800,
                transition:"all 0.18s"}}>{v}</motion.button>
          })}
        </div>
        {xAnswered&&(
          <motion.div initial={{opacity:0,y:4}} animate={{opacity:1,y:0}}>
            <div style={{marginTop:"0.75rem",fontSize:"1.15rem",color:pal.ink,lineHeight:1.75}}>
              Engineering the cancellation was the whole job. Everything after it is one
              division.
            </div>
            <Next dark={dark} onClick={()=>{ setXOk(true); setPhase(4) }}/>
          </motion.div>
        )}
      </motion.div>
    )}

    {xOk&&(
      <motion.div initial={{scale:0.8,opacity:0}} animate={{scale:1,opacity:1}}
        transition={{type:"spring",stiffness:260}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"2rem",
          color:pal.sageT,fontWeight:800,marginBottom:"0.5rem"}}>
          x = 3 ✓
        </div>
      </motion.div>
    )}

    {/* Phase 4: solve y */}
    {/* What makes these four options hard to separate is that they are two
        magnitudes and their negatives, so the list absorbs any sign slip
        without flagging it. */}
    {phase>=4&&!yOk&&(
      <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}>
        <div style={{display:"flex",flexDirection:"column",gap:"0.8rem"}}>
          <MCQCard dark={dark} topic="Back-substituting x" flavour="last"
            bridge="Elimination hands back one coordinate, and a crossing point needs two. Putting x back into an original equation is the move that recovers the other, and either of the two originals will do it."
            correctMsgRef={correctRef} wrongMsgRef={wrongRef}
            coachTip="Those four options are two magnitudes and their negatives, so whichever way a sign goes astray on the way there, the list has a home waiting for it."
            prompt={<>You know <strong>x = 3</strong>. Feed it back into (1): <strong>2(3) + y = 7</strong>. What is y?</>}
            options={["1","−1","6","−6"]} correct={0}
            hint="Equation (1) has no unknowns left but y. Work out what the x-term is now actually worth, then ask what must sit beside it to reach 7."
            explanation={<>
              <ExSteps dark={dark} accent={pal.warm} steps={[
                <>With x pinned, the x-term is a plain number: 2(3) = <strong>6</strong>.</>,
                <>So y = 7 − 6 = <strong>1</strong>.</>,
              ]}/>
              <ExNote dark={dark} accent={pal.warm} label="The check you get for free">
                Equation (2) hands back the <strong>same y</strong>. It has to: the solution is the pair that
                satisfies both lines, so disagreement here would mean an error further back.
              </ExNote>
            </>}
            takeaway={<>Once one unknown is pinned, put it back into either original equation. Agreement between the two is your free check.</>}
            onDone={()=>setYAnswered(true)}/>
          {yAnswered && <Next dark={dark} onClick={()=>{ setYOk(true); setPhase(5) }}/>}
        </div>
      </motion.div>
    )}

    {yOk&&(
      <motion.div initial={{scale:0.8,opacity:0}} animate={{scale:1,opacity:1}}
        transition={{type:"spring",stiffness:260}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"2rem",
          color:pal.sageT,fontWeight:800,marginBottom:"0.5rem"}}>
          y = 1 ✓
        </div>
      </motion.div>
    )}

    {/* Phase 5: done */}
    {phase>=5&&(
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}>
        <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.9rem",
          background:dark?"rgba(45,90,78,0.12)":"rgba(45,90,78,0.07)",
          border:`2px solid ${pal.sage}`}}>
          <motion.div initial={{scale:0.8,opacity:0}} animate={{scale:1,opacity:1}}
            transition={{type:"spring",stiffness:280}}
            style={{fontFamily:"'Fraunces',serif",fontSize:"2rem",
              color:pal.sageT,fontWeight:700,textAlign:"center",marginBottom:"0.4rem"}}>
            (3, 1) ✓
          </motion.div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:800,
            letterSpacing:"0.14em",textTransform:"uppercase",
            color:pal.warmT,marginBottom:"0.5rem",textAlign:"center"}}>
            elimination
          </div>
          <div style={{fontSize:"1.18rem",color:pal.ink,lineHeight:1.85}}>
            You worked out the multiplier, then solved. That is elimination in one line:{" "}
            <strong>build the cancellation, then read the answer off.</strong>
          </div>
        </div>
        <SlideVerdict dark={dark} accent={pal.sage}/>
        <LevelBadge dark={dark} label="Elimination: engineer the cancellation · solve"/>
        <Next dark={dark} onClick={next}/>
      </motion.div>
    )}
  </>
}


// One step of the ELIM/SUB step wizard below. Its own local "answered" state
// lets it show a manual Continue button once solved, instead of a timer that
// advances the step and wipes the reaction with it. The parent remounts this
// (via key={`step-${idx}`}) every time the active step changes, which is what
// resets `answered` back to false per step.
function StepMCQBlock({ step, dark, col, onAdvance, correctMsgRef, wrongMsgRef, slide }) {
  const pal = P(dark)
  const [answered, setAnswered] = useState(false)
  // No frame of its own: MCQCard brings its own bordered arena panel, and two
  // nested frames read as a box inside a box. The wiring is untouched by
  // that, so the parent still remounts this per step via key, and the shared
  // correct/wrong ref pair still travels straight through to MCQCard so two
  // consecutive steps never land on the same coach line.
  //
  // A `recognise` step is one the other column has already asked, with the
  // same four options and the same explanation. It still COUNTS as a step,
  // because 4 against 3 is the verdict the whole slide turns on, but it is
  // recognised in one tap instead of re-answered, which would teach nothing
  // and cost a seventh full question on a slide that already has ten.
  if (step.recognise) {
    return (
      <div style={{display:"flex",flexDirection:"column",gap:"0.8rem"}}>
        {!answered ? (
          <motion.button whileHover={{y:-2}} whileTap={{scale:0.97}}
            onClick={()=>{ setAnswered(true); playSound("discover") }}
            style={{width:"100%",padding:"0.9rem",borderRadius:12,border:`2px solid ${col}`,
              background:"transparent",color:col,fontFamily:"'DM Mono',monospace",
              fontSize:"1.02rem",fontWeight:800,letterSpacing:"0.04em",cursor:"pointer",
              transition:"background 0.2s"}}>
            {step.recogniseLabel}
          </motion.button>
        ) : (
          <motion.div initial={{opacity:0,y:4}} animate={{opacity:1,y:0}}
            style={{borderRadius:12,padding:"0.85rem 1rem",
              border:`1.5px solid ${pal.sage}`,
              background:dark?"rgba(45,90,78,0.12)":"rgba(45,90,78,0.07)"}}>
            <div style={{fontSize:"1.15rem",color:pal.ink,lineHeight:1.75}}>{step.recogniseNote}</div>
          </motion.div>
        )}
        {answered && <Next dark={dark} onClick={onAdvance}/>}
      </div>
    )
  }

  return (
    <div style={{display:"flex",flexDirection:"column",gap:"0.8rem"}}>
      {/* A wizard that runs the same card four times in a row is the worst
          offender for questions that all look alike, so each step declares
          its own kind of moment and carries its own hand-over line. */}
      <MCQCard dark={dark} topic={step.step} accent={col} slide={slide}
        flavour={step.flavour} bridge={step.bridge}
        correctMsgRef={correctMsgRef} wrongMsgRef={wrongMsgRef}
        prompt={step.prompt} options={step.options} correct={step.correctIdx}
        hint={step.hint} explanation={step.explain}
        coachTip={step.tip} takeaway={step.keep}
        onDone={()=>setAnswered(true)}/>
      {answered && <Next dark={dark} onClick={onAdvance}/>}
    </div>
  )
}

// ── S3: Comparing the two methods, one column at a time ───────────────────────
function Slide3({next, dark}) {
  const slideId = useContext(SlideCtx)
  const later = useTimers()   // deferred UI steps, cleared on unmount
  const pal = P(dark)
  const [phase, setPhase] = useState(0) // 0=elim  1=sub  2=verdict  3=mcq

  // Every step carries the tip that matters at that exact step, and, where
  // the step generalises past this system, the one line worth keeping,
  // instead of opening on a pooled tease and closing on a bare computation.
  const ELIM = [
    // The banner above lists y = 2x − 1 first and the substitution column
    // calls it (1), so this column numbers them the same way: on a slide
    // whose whole point is comparing the two side by side, "(1)" must not
    // mean opposite equations on the left and on the right.
    { step:"Rearrange (1)", flavour:"work",
      // The bridge frames this one step and no more. Promising the cost
      // comparison here would pre-announce the verdict the two step-count
      // cards deliver.
      bridge:"Elimination cannot start until both equations wear the same shape, so this first step is pure admin.",
      show:"(1) y = 2x − 1\nMove 2x to the left → ___x + y = −1",
      prompt:<>Moving <strong>2x</strong> across the equals sign: what coefficient does x end up with?</>,
      options:["−2","2","−1","1"], correctIdx:0,
      tip:"Subtracting 2x from both sides is the actual move; crossing the equals sign is shorthand for it. The coefficient is whatever 2x becomes under that subtraction.",
      hint:"A term does not survive a trip across the equals sign unchanged. Ask what happens to its sign, then write the left side out in ax + by order.",
      explain:<>Moving 2x to the left flips its sign: y − 2x = −1, so <strong>−2x + y = −1</strong>.</>,
      keep:<>Elimination wants both equations in ax + by = c form. Getting them there is a real cost, and it is the cost you compare against.</>,
      done:"−2x + y = −1 ✓" },
    { step:"Subtract (2) − (1)", flavour:"trap",
      bridge:"Both y-coefficients are +1 now, so one subtraction deletes y. The subtraction itself is where this step is usually lost, not the idea.",
      show:"(2) 3x + y = 14\n(1) −2x + y = −1\ny cancels → (3−(−2))x = 14−(−1)",
      prompt:<>Both y-coefficients are <strong>+1</strong>, so subtracting kills y. That leaves ___x = 15. What is the coefficient?</>,
      options:["5","1","−5","15"], correctIdx:0,
      tip:"Equal coefficients are the one case where you never need the multiplier rule at all. Subtracting is already what m = −1 means.",
      hint:"Both x-coefficients carry a sign of their own, and subtracting a negative one is where this step is usually lost. Write the subtraction out before you evaluate it.",
      explain:<>
        <ExFacts dark={dark} accent={pal.warm} items={[
          { term:"Left", does:"3 − (−2) = 5", note:"subtracting a negative adds" },
          { term:"Right", does:"14 − (−1) = 15", note:"the same subtraction, same trap" },
        ]}/>
        <div style={{marginTop:"0.7rem"}}>So the surviving equation is <strong>5x = 15</strong>.</div>
      </>,
      keep:<>When the two coefficients are already equal, subtract. Whatever you do to the left sides you do to the right, or the balance tips.</>,
      done:"5x = 15 ✓" },
    { step:"Solve x", flavour:"quick",
      bridge:"Two equations in two unknowns became one equation in one the moment y cancelled. A system is only a system while more than one unknown is still in play.",
      show:"5x = 15", prompt:"x =",
      options:["3","5","15","75"], correctIdx:0,
      tip:"Five lots of x come to fifteen, so x is the size of one lot. Division is what recovers it, and multiplying the two numbers together is the usual slip.",
      hint:"Whatever is stuck to x has to be undone. There is only one operation that does it.",
      explain:<>5x = 15, so x = <strong>3</strong>. Two steps ago this was two equations in two unknowns, and now it is a division.</>,
      done:"x = 3 ✓" },
    { step:"Solve y", flavour:"last",
      // The bridge names this step only. A second sentence pointing at the
      // next column would be a table of contents the slide reaches on its
      // own.
      bridge:"Last step of this column, and the only one that needs the x you just found.",
      show:"x = 3 → plug into (2): 3(3) + y = 14", prompt:"y =",
      options:["5","9","14","23"], correctIdx:0,
      // Every earlier step of this column ends by combining the two numbers
      // in front of the reader, and this one does not, which is exactly the
      // habit the distractors are built to catch. The tip names that trap
      // instead of doing the subtraction out loud.
      tip:"Every step of this column so far has ended by combining the two numbers in front of you. This one ends by asking what is missing between them.",
      // The hint points at equation (2), which is what the step above it and
      // its own "reach 14" are about. On a slide whose whole subject is
      // telling the two apart, sending the reader to (1) is the one
      // number-free mistake a learner cannot recover from.
      hint:"With x known, equation (2) has one unknown left in it. Work out what its x-term is now worth, then ask what must join it to reach 14.",
      explain:<>
        <ExSteps dark={dark} accent={pal.warm} steps={[
          <>3(3) = <strong>9</strong>, so (2) reads 9 + y = 14 and y = <strong>5</strong>.</>,
          <>Test the pair on the OTHER equation: 5 = 2(3) − 1 ✓. Both lines agree, so (3, 5) is the crossing.</>,
        ]}/>
      </>,
      done:"y = 5 ✓" },
  ]
  const SUB = [
    { step:"Substitute", flavour:"predict",
      bridge:"Same system, other route. Equation (1) already says what y IS, so watch how much of that admin step you just paid for disappears.",
      show:"y = 2x−1 already isolated\nPlug into (2): 3x + (2x−1) = 14\ncombine: 5x − 1 = 14",
      prompt:<>Pouring <strong>2x − 1</strong> in for y gave <strong>5x − 1 = 14</strong>. So 5x = ?</>,
      options:["15","13","14","9"], correctIdx:0,
      tip:"The brackets are already merged: 3x and 2x are the same kind of term. What is left is a lone constant sitting on the wrong side.",
      hint:"Only the −1 stands between you and a bare 5x. Ask what it becomes once it moves across.",
      explain:<>
        5x − 1 = 14, so 5x = 14 + 1 = <strong>15</strong>.
        <ExNote dark={dark} accent={pal.sage} label="Look where you have arrived">
          This is the <strong>same 5x = 15</strong> elimination reached, except elimination needed two
          steps to get here and substitution needed <strong>one</strong>. Equation (1) arrived already
          solved for y, so the rearrangement was skipped rather than done quickly.
        </ExNote>
      </>,
      keep:<>Substitution deletes a variable by replacing it, elimination by cancelling it. Both land on one equation in one unknown.</>,
      done:"5x = 15 ✓" },
    { step:"Solve x", flavour:"listen", recognise:true,
      bridge:"This is the same line elimination produced, reached from the other direction. When two routes through a system meet at an identical equation, it is because both were deleting the same variable.",
      show:"5x = 15", prompt:"x =",
      recogniseLabel:"Same line as before · x = 3 →",
      recogniseNote:<>It still counts as a step, and that is the point. Both columns have to solve
        this line; only one of them had to spend a rearrangement and a subtraction getting to it.
        The difference between the two routes was decided <strong>before</strong> this step, not
        in it.</>,
      done:"x = 3 ✓" },
    { step:"Solve y", flavour:"last",
      bridge:"Substitution finishes where it began. Equation (1) was already a rule for y in terms of x, and there is now an x to feed into it.",
      show:"x = 3 → use (1): y = 2(3) − 1", prompt:"y =",
      options:["5","6","4","7"], correctIdx:0,
      // What is really being tested here is not evaluation but the difference
      // in KIND between the two columns' last steps, which is the thing the
      // whole comparison exists to expose and which the step counts never
      // say. Walking the arithmetic in order would be the calculation itself.
      tip:"Elimination finished by solving an equation; substitution is about to finish without one. That difference in kind is what the two columns have been measuring.",
      hint:"Equation (1) is already a machine: it takes an x and hands back a y. Feed it the x you just found and read the output.",
      explain:<>
        2(3) = 6, then 6 − 1 = <strong>5</strong>.
        <ExFacts dark={dark} accent={pal.sage} items={[
          { term:"Elimination", does:"landed on (3, 5)", note:"four steps, one rearrangement" },
          { term:"Substitution", does:"landed on (3, 5)", note:"three steps, no rearrangement" },
        ]}/>
      </>,
      done:"y = 5 ✓" },
  ]

  const [eIdx, setEIdx] = useState(0)
  const [sIdx, setSIdx] = useState(0)
  const [eDone, setEDone] = useState(false)
  const [sDone, setSDone] = useState(false)
  const correctRef = useRef(-1)
  const wrongRef = useRef(-1)

  useEffect(()=>{
    if(phase===0 && !eDone) return piPresence("exploring", 12000)
    if(phase===1 && !sDone) return piPresence("exploring", 12000)
    if(phase===2) return piPresence("reading", 5000)
    return ()=>piSilence()
  },[phase, eDone, sDone])

  // Pi says the thing that decides THIS pair, which coefficient to look at
  // and where the fractions would come from, rather than a generic tease.
  const mcqSystems = [
    {eq1:"y = 3x + 2", eq2:"5x + y = 22", correct:"sub",
     tip:"Whether a variable already stands alone on one side is visible without writing anything down, and it settles what the first line of working would be.",
     why:<>y is already isolated, so pour <b>3x + 2</b> straight into (2). Zero rearranging, zero fractions.</>},
    // A coefficient of 1 anywhere is precisely the signal the takeaway
    // further down this slide tells the reader to substitute on, so this pair
    // carries none: 3, 2, 5 and −2 offer substitution nothing free, while the
    // +2 and −2 pair still makes elimination a single addition.
    {eq1:"3x + 2y = 12", eq2:"5x − 2y = 4", correct:"elim",
     tip:"No coefficient here is ±1, so isolating a variable drags a fraction through every line after. Weigh that against what the y-column is offering.",
     why:<>Nothing here is ±1, so substitution would start with a fraction. The y-coefficients are
       <b>+2</b> and <b>−2</b> though, so m = −p/q = 1: add the equations as they stand and y is gone,
       leaving <b>8x = 16</b>.</>},
    {eq1:"2x + 5y = 9", eq2:"4x + 3y = 11", correct:"elim",
     tip:"Nothing stands alone here and nothing is ±1, so no route is free. Look instead at whether one x-coefficient is a whole multiple of the other.",
     why:<>Nothing is isolated and no coefficient is ±1, so substituting would force <b>x = (9 − 5y)/2</b> and drag a fraction through every later line. Multiplying (1) by 2 makes the x-terms <b>4x</b> and <b>4x</b>, which subtract away in whole numbers.</>},
  ]
  // Every question's pick, reaction and "why this works" box are keyed by
  // their OWN index and never cleared once correct, so all three stack up and
  // stay visible; only the NEXT question's card is newly appended below. One
  // shared {mcqIdx, mcqAns} pair would swap a correctly answered question out
  // of the same DOM slot the instant it was solved, which is replacing
  // instead of appending.
  const mcqTries = useRef({})// per question
  const [mcqPicks, setMcqPicks] = useState({})       // qIdx -> locked answer
  const [mcqWrongPick, setMcqWrongPick] = useState({}) // qIdx -> wrong pick
  const [mcqReacts, setMcqReacts] = useState({})     // qIdx -> {ok, msg}
  const [mcqDone, setMcqDone] = useState(false)

  function pickMcq(qIdx, ans) {
    if(mcqPicks[qIdx] !== undefined) return // locked only once correct
    const right = ans === mcqSystems[qIdx].correct
    playSound(right?"discover":"wrong")
    mcqTries.current[qIdx] = (mcqTries.current[qIdx] || 0) + 1
    if(right) {
      record(slideId, { firstTry: mcqTries.current[qIdx] === 1, tries: mcqTries.current[qIdx] })
      const msg = randomVariant(CORRECT_LINES, correctRef)
      setMcqPicks(p=>({...p,[qIdx]:ans}))
      setMcqReacts(p=>({...p,[qIdx]:{ok:true,msg}}))
      if(qIdx === mcqSystems.length-1) {
        later(()=>{ setMcqDone(true); coachSay("correct","That's the whole skill: read the system first, then pick your tool.") }, 900)
      }
    } else {
      const msg = randomVariant(SYSTEMS_WRONG_LINES, wrongRef)
      setMcqWrongPick(p=>({...p,[qIdx]:ans}))
      setMcqReacts(p=>({...p,[qIdx]:{ok:false,msg}}))
      later(()=>{
        setMcqWrongPick(p=>({...p,[qIdx]:null}))
        setMcqReacts(p=>({...p,[qIdx]:{ok:null,msg:""}}))
      }, 900)
    }
  }

  // Active method display
  const isElim = phase === 0
  const STEPS  = isElim ? ELIM : SUB
  const idx    = isElim ? eIdx : sIdx
  const done   = isElim ? eDone : sDone
  const col    = isElim ? pal.warm : pal.sage
  const label  = isElim ? "⚡ Elimination" : "🎯 Substitution"
  const steps  = isElim ? ELIM.length : SUB.length
  // Each column stops on its own tally and the learner moves on from there.
  // Calling setEDone and setPhase(1) together would leave `done`, which reads
  // eDone only while isElim, false again on the very next render, so the "4
  // steps" card below would be unreachable, and on a slide whose verdict
  // turns on 4 against 3 that count is the beat that earns the verdict.
  function advanceStep() {
    if(isElim) {
      if(idx === ELIM.length-1) setEDone(true)
      else setEIdx(i=>i+1)
    } else {
      if(idx === SUB.length-1) { piSilence(); setSDone(true) }
      else setSIdx(i=>i+1)
    }
  }
  const completedSteps = done ? steps : idx

  return <>
    {/* One sentence, and it sets the thing to watch. */}
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:"Same system, two methods: count the steps each one costs." },
    ]}/>
    <motion.div initial={{opacity:0,y:-8}} animate={{opacity:1,y:0}}>
      <SectionTitle dark={dark} accent={pal.sage} eyebrow="Elimination vs. substitution">Same system. Two methods. You do both.</SectionTitle>
    </motion.div>

    {/* System reminder */}
    <div style={{display:"flex",alignItems:"center",gap:"0.6rem",
      padding:"0.7rem 0.9rem",borderRadius:12,marginBottom:"1rem",
      background:dark?"rgba(200,96,42,0.06)":"rgba(200,96,42,0.03)",
      border:`1.5px solid ${pal.warm}33`,boxShadow:dark?"0 2px 12px rgba(0,0,0,0.22)":"0 2px 10px rgba(200,96,42,0.06)"}}>
      <svg width="18" height="46" viewBox="0 0 18 46" style={{flexShrink:0}}>
        <path d="M15 2 Q5 2 5 11 L5 19 Q5 23 2 23 Q5 23 5 27 L5 35 Q5 44 15 44"
          fill="none" stroke={pal.warm} strokeWidth="2" strokeLinecap="round"/>
      </svg>
      <div>
        {/* This is the system both methods chew on for the whole slide, so it
            reads at hero size. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",
          color:pal.warmT,fontWeight:700,marginBottom:"0.12rem",letterSpacing:"-0.01em"}}>y = 2x − 1</div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",
          color:pal.warmT,fontWeight:700,letterSpacing:"-0.01em"}}>3x + y = 14</div>
      </div>
    </div>

    {/* ── Active solving: one method at a time, vertical, big ── */}
    {phase<=1&&(
      <motion.div key={phase} initial={{opacity:0,x:phase===0?0:30}} animate={{opacity:1,x:0}}>
        {/* Method header */}
        <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",
          marginBottom:"0.8rem"}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",
            color:col,fontWeight:700}}>{label}</div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",
            color:col,opacity:0.7}}>{steps} steps total</div>
        </div>

        {/* Progress bar */}
        <div style={{height:5,borderRadius:3,
          background:dark?"rgba(255,255,255,0.08)":"rgba(0,0,0,0.06)",
          marginBottom:"1rem",overflow:"hidden"}}>
          <motion.div
            initial={{width:0}}
            animate={{width:`${(completedSteps/steps)*100}%`}}
            transition={{type:"spring",stiffness:200}}
            style={{height:"100%",borderRadius:3,background:col}}/>
        </div>

        {/* Completed steps, shown stacked. `completedSteps`, not `idx`, so
            the final step also gets its chip once the column is done and the
            bar actually reaches the end. */}
        {STEPS.slice(0,completedSteps).map((step,i)=>(
          <motion.div key={i}
            initial={{opacity:0,y:-8,scale:0.97}} animate={{opacity:1,y:0,scale:1}}
            transition={{type:"spring",stiffness:260}}
            style={{display:"flex",alignItems:"center",gap:"0.7rem",
              padding:"0.7rem 0.9rem",borderRadius:10,marginBottom:"0.5rem",
              background:dark?`${col}18`:`${col}0d`,
              border:`1.5px solid ${col}44`}}>
            <div style={{width:28,height:28,borderRadius:"50%",
              background:col,display:"flex",alignItems:"center",
              justifyContent:"center",flexShrink:0}}>
              <span style={{color:"#fff",fontWeight:700,fontSize:"0.85rem"}}>✓</span>
            </div>
            <div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.85rem",
                color:col,fontWeight:700,textTransform:"uppercase",
                letterSpacing:"0.08em",marginBottom:"0.1rem"}}>{step.step}</div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
                color:pal.ink,fontWeight:700}}>{step.done}</div>
            </div>
          </motion.div>
        ))}

        {/* Current step, full size, prominent */}
        {!done&&(
          <motion.div
            key={`step-${idx}`}
            initial={{opacity:0,y:12,scale:0.96}} animate={{opacity:1,y:0,scale:1}}
            transition={{type:"spring",stiffness:280,delay:0.1}}
            style={{borderRadius:14,border:`2.5px solid ${col}`,
              background:dark?"#0e0c08":"#faf7f2",
              padding:"1.1rem 1.2rem",marginBottom:"0.8rem",
              boxShadow:dark?`0 6px 32px ${col}22`:`0 4px 20px ${col}18`}}>

            {/* Step label */}
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",
              color:col,fontWeight:700,textTransform:"uppercase",
              letterSpacing:"0.1em",marginBottom:"0.7rem"}}>
              Step {idx+1} of {steps} · {STEPS[idx].step}
            </div>

            {/* Context. The working lines ARE the maths of this step, so the
                lead line is hero-scale and the continuation lines clear the
                1.15rem body floor. */}
            <div style={{marginBottom:"0.9rem"}}>
              {STEPS[idx].show.split('\n').map((line,j)=>(
                <div key={j} style={{fontFamily:"'Fraunces',serif",
                  fontSize: j===0?"1.6rem":"1.18rem",
                  color: j===0?pal.ink:pal.ink2,
                  fontWeight: j===0?700:500,
                  lineHeight:1.5,
                  letterSpacing: j===0?"-0.01em":undefined,
                  marginBottom: j===0?"0.3rem":"0"}}>
                  {line}
                </div>
              ))}
            </div>

            {/* Input */}
            <StepMCQBlock key={`step-${idx}`} step={STEPS[idx]} dark={dark} col={col} correctMsgRef={correctRef} wrongMsgRef={wrongRef}
              onAdvance={advanceStep}/>
          </motion.div>
        )}

        {done&&(
          <motion.div initial={{scale:0.8,opacity:0}} animate={{scale:1,opacity:1}}
            transition={{type:"spring",stiffness:260}}
            style={{textAlign:"center",padding:"1rem",borderRadius:12,
              background:dark?`${col}15`:`${col}0a`,
              border:`2px solid ${col}`,marginBottom:"0.8rem"}}>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.4rem",
              color:col,fontWeight:800}}>{steps} steps</div>
            <div style={{fontSize:"1.18rem",color:pal.ink,marginTop:"0.3rem",lineHeight:1.6}}>
              {isElim
                ? <>That is elimination's bill for this system. Hold on to the number: the same
                    system, solved the other way, is about to quote you its own.</>
                : <>Substitution's bill, same system. Now put the two numbers side by side.</>}
            </div>
            <Next dark={dark} onClick={()=>setPhase(isElim?1:2)}/>
          </motion.div>
        )}
      </motion.div>
    )}

    {/* ── Verdict ── */}
    {phase===2&&(
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}>
        <div style={{padding:"1rem 1.1rem",borderRadius:14,marginBottom:"1rem",
          background:dark?"rgba(45,90,78,0.12)":"rgba(45,90,78,0.07)",
          border:`2px solid ${pal.sage}`}}>
          <motion.div initial={{scale:0.8,opacity:0}} animate={{scale:1,opacity:1}}
            transition={{type:"spring",stiffness:260}}
            style={{fontFamily:"'Fraunces',serif",fontSize:"2rem",
              color:pal.sageT,fontWeight:700,textAlign:"center",marginBottom:"0.6rem"}}>
            x = 3, y = 5 ✓
          </motion.div>
          {/* The extra step is drawn, not asserted. Two step-count cards
              showing only 4 and 3 mark nothing as the wasted step, so the
              elimination card carries its own cost chip naming the
              rearrangement and the claim below has something on screen to
              point at. */}
          <div style={{display:"flex",gap:"0.6rem",justifyContent:"center",marginBottom:"0.9rem",flexWrap:"wrap"}}>
            {[
              {label:"Elimination",steps:ELIM.length,col:pal.warm,cost:"+1 step just to rearrange"},
              {label:"Substitution",steps:SUB.length,col:pal.sage,cost:"y was already isolated"},
            ].map(({label,steps,col,cost})=>(
              <div key={label} style={{textAlign:"center",padding:"0.7rem 1.1rem",
                borderRadius:10,background:dark?`${col}18`:`${col}0c`,
                border:`1.5px solid ${col}`,maxWidth:200}}>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"2rem",
                  color:col,fontWeight:800,lineHeight:1.1}}>{steps}</div>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:800,
                  color:col,textTransform:"uppercase",letterSpacing:"0.08em"}}>
                  {label}
                </div>
                {/* This chip is the visible referent for "elimination
                    wasted a step rearranging", so it is set at 1.15rem
                    rather than under the body floor and smaller than the
                    label above it. */}
                <div style={{fontSize:"1.15rem",color:pal.ink2,lineHeight:1.45,marginTop:"0.35rem"}}>{cost}</div>
              </div>
            ))}
          </div>
          <div style={{fontSize:"1.18rem",color:pal.ink,lineHeight:1.85}}>
            Substitution won by exactly one step, and that step was elimination tidying up
            what substitution could already use.{" "}
            <strong style={{color:pal.sageT}}>The system told you which method to pick.</strong>
          </div>
        </div>

        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.45rem",color:pal.ink,
          fontWeight:700,marginBottom:"0.7rem",lineHeight:1.45}}>
          Which method would you pick?
        </div>

        {/* Every question APPENDS below the last, and none of them ever
            unmount or get swapped out once solved: the next question appears
            only after the previous one is answered correctly, and stays fully
            visible after that. */}
        {mcqSystems.map((sys,qIdx)=>{
          if(qIdx>0 && mcqPicks[qIdx-1]===undefined) return null
          const picked = mcqPicks[qIdx]
          const wrongPick = mcqWrongPick[qIdx]
          const solved = picked !== undefined
          const reaction = mcqReacts[qIdx] || { ok:null, msg:"" }
          return (
            <motion.div key={qIdx} initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}
              style={{marginBottom:"1.1rem"}}>
              <div style={{display:"flex",alignItems:"center",gap:"0.6rem",
                padding:"0.8rem 1rem",borderRadius:12,marginBottom:"0.6rem",
                background:dark?"rgba(200,96,42,0.07)":"rgba(200,96,42,0.04)",
                border:`1.5px solid ${pal.warm}33`,boxShadow:dark?"0 2px 12px rgba(0,0,0,0.22)":"0 2px 10px rgba(200,96,42,0.06)"}}>
                <svg width="18" height="46" viewBox="0 0 18 46" style={{flexShrink:0}}>
                  <path d="M15 2 Q5 2 5 11 L5 19 Q5 23 2 23 Q5 23 5 27 L5 35 Q5 44 15 44"
                    fill="none" stroke={pal.warm} strokeWidth="2" strokeLinecap="round"/>
                </svg>
                <div>
                  <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.55rem",
                    color:pal.warmT,fontWeight:700,marginBottom:"0.12rem",letterSpacing:"-0.01em"}}>
                    {sys.eq1}
                  </div>
                  <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.55rem",
                    color:pal.warmT,fontWeight:700,letterSpacing:"-0.01em"}}>
                    {sys.eq2}
                  </div>
                </div>
              </div>

              <div style={{display:"flex",gap:"0.6rem",marginBottom:"0.5rem",flexWrap:"wrap"}}>
                {["elim","sub"].map(m=>{
                  const right = m===sys.correct
                  const sel   = solved ? picked===m : wrongPick===m
                  return <motion.button key={m} whileHover={!solved?{scale:1.03,y:-2}:{}} whileTap={{scale:0.96}} onClick={()=>pickMcq(qIdx,m)}
                    style={{flex:"1 1 140px",minWidth:0,padding:"0.9rem",borderRadius:11,
                      cursor:solved?"default":"pointer",
                      border:`2px solid ${sel?(right?pal.sage:"#A32D2D"):pal.bdr}`,
                      background:sel?(right?"rgba(45,90,78,0.15)":"rgba(163,45,45,0.12)"):dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.03)",
                      fontFamily:"'DM Mono',monospace",fontSize:"1.08rem",fontWeight:800,
                      color:sel?(right?pal.sageT:"#A32D2D"):pal.ink2,transition:"all 0.2s",
                      textTransform:"uppercase",letterSpacing:"0.06em"}}>
                    {m==="elim"?"⚡ Elimination":"🎯 Substitution"}
                  </motion.button>
                })}
              </div>

              <StepReact dark={dark} ok={reaction.ok} reaction={reaction.msg}/>

              {solved&&(
                <motion.div initial={{opacity:0,y:4}} animate={{opacity:1,y:0}}
                  style={{borderRadius:10,marginTop:"0.5rem",overflow:"hidden"}}>
                  <div style={{background:dark?"rgba(45,90,78,0.15)":"rgba(45,90,78,0.09)",
                    padding:"0.6rem 0.9rem",borderLeft:`4px solid ${pal.sage}`}}>
                    <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.92rem",
                      color:pal.sageT,fontWeight:800,letterSpacing:"0.1em",
                      textTransform:"uppercase",marginBottom:"0.25rem"}}>why this works</div>
                    <div style={{fontSize:"1.18rem",color:pal.ink,lineHeight:1.7,fontWeight:500}}>
                      {sys.why}
                    </div>
                  </div>
                </motion.div>
              )}
            </motion.div>
          )
        })}

        {mcqDone&&(
          <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}>
            {/* No two-card recap here. "Variable isolated, so substitute;
                coefficients cancel, so eliminate" would sit immediately above
                the block that states the real test more precisely and then
                contradicts the second half of it: what decides the choice is
                whether any coefficient is ±1, not whether some pair happens
                to cancel. */}
            {/* A step COUNT on one example is evidence, not a criterion. The
                real test is one line and it is in no school summary:
                isolating is free only when some coefficient is ±1, and
                otherwise substitution pays for itself in fractions that ride
                through every subsequent line. The third system above shows
                it, since 2x + 5y = 9 isolates to x = (9 − 5y)/2. The scaling
                note is the honest reason elimination is the one that became
                an algorithm. */}
            <div style={{borderRadius:16,padding:"1.1rem 1.2rem",marginBottom:"1rem",
              border:`2px solid ${pal.sand}`,background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",fontWeight:800,
                letterSpacing:"0.1em",textTransform:"uppercase",color:pal.sandT,marginBottom:"0.5rem"}}>
                The test that actually decides it
              </div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.75rem",fontWeight:800,
                color:pal.ink,lineHeight:1.35,letterSpacing:"-0.015em",marginBottom:"0.8rem"}}>
                Scan the four coefficients for a{" "}
                <span style={{color:pal.sandT}}>1 or a −1</span>.
              </div>
              <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(225px,1fr))",gap:"0.6rem"}}>
                <div style={{borderRadius:12,padding:"0.85rem 0.95rem",
                  border:`2px solid ${pal.sage}`,background:dark?`${pal.sage}12`:`${pal.sage}08`}}>
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:800,
                    letterSpacing:"0.07em",textTransform:"uppercase",color:pal.sageT,marginBottom:"0.3rem"}}>
                    Found one
                  </div>
                  <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:800,
                    color:pal.sageT,lineHeight:1.25,marginBottom:"0.3rem"}}>Substitute</div>
                  <div style={{fontSize:"1.15rem",color:pal.ink,lineHeight:1.6}}>
                    That variable isolates with <b style={{color:pal.sageT}}>no division at all</b>,
                    so the expression you carry stays clean.
                  </div>
                </div>
                <div style={{borderRadius:12,padding:"0.85rem 0.95rem",
                  border:`2px solid ${pal.warm}`,background:dark?`${pal.warm}12`:`${pal.warm}08`}}>
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:800,
                    letterSpacing:"0.07em",textTransform:"uppercase",color:pal.warmT,marginBottom:"0.3rem"}}>
                    Found none
                  </div>
                  <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:800,
                    color:pal.warmT,lineHeight:1.25,marginBottom:"0.3rem"}}>Eliminate</div>
                  <div style={{fontSize:"1.15rem",color:pal.ink,lineHeight:1.6}}>
                    Isolating would hand you a <b style={{color:pal.warmT}}>fraction</b> to drag
                    through every line after. Multiplying keeps whole numbers.
                  </div>
                </div>
              </div>
              <div style={{marginTop:"0.9rem",fontSize:"1.2rem",color:pal.ink,lineHeight:1.75}}>
                Step counts are downstream of that one scan. Substitution won here only because
                (1) handed y over for free, and the third system above punished it for exactly
                the opposite reason: <b style={{color:pal.warmT}}>x = (9 − 5y)/2</b>.
              </div>
              <div style={{marginTop:"0.6rem",fontSize:"1.18rem",color:pal.ink2,lineHeight:1.75}}>
                One more thing, and it is why elimination is the one that became an algorithm:
                substitution branches, since you must choose what to isolate and where to put it.
                Elimination does the same mechanical move on every row, which is why it survives
                three unknowns, ten, or a thousand, under the name Gaussian elimination.
              </div>
            </div>

            <SlideVerdict dark={dark} accent={pal.sand}/>
            <LevelBadge dark={dark} label="Read the structure first, then pick the method"/>
            <Next dark={dark} onClick={next}/>
          </motion.div>
        )}
      </motion.div>
    )}
  </>
}


function Slide4({next, dark}) {
  const slideId = useContext(SlideCtx)
  const later = useTimers()   // deferred UI steps, cleared on unmount
  const pal = P(dark)
  const [a, setA] = useState(2), [b, setB] = useState(3), [c, setC] = useState(7)
  const [d, setD] = useState(1), [e, setE] = useState(-1), [f, setF] = useState(2)
  const [phase, setPhase] = useState(0)  // 0=equations 1=matrix 2=live 3=done
  const [mcqAns, setMcqAns] = useState(null)
  const [reaction, setReaction] = useState({ ok:null, msg:"" })
  const correctRef = useRef(-1)
  const wrongRef = useRef(-1)

  function strip() { playSound("discover")
    coachSay("correct","Gone, and nothing was lost: the numbers were carrying it all."); later(()=>setPhase(1),1100) }

  useEffect(()=>{
    if(phase===0) return piPresence("reading", 4000)
    if(phase===1) return piPresence("exploring", 6000)
    if(phase===2) return piPresence("thinking_aloud", 4000)
    return ()=>piSilence()
  },[phase])

  const s4Tries = useRef(0)
  function pickMcq(i) {
    if(mcqAns!==null) return
    setMcqAns(i); playSound(i===1?"discover":"wrong")
    s4Tries.current += 1
    if(i===1) {
      record(slideId, { firstTry: s4Tries.current === 1, tries: s4Tries.current })
      const msg = randomVariant(CORRECT_LINES, correctRef)
      setReaction({ ok:true, msg })
      setPhase(3)
    } else {
      const msg = randomVariant(SYSTEMS_WRONG_LINES, wrongRef)
      setReaction({ ok:false, msg })
      later(()=>{ setMcqAns(null); setReaction({ok:null,msg:""}) },900)
    }
  }

  return <>
    {/* One sentence, and it does not restate the title. */}
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:"Strip the labels off and see what's actually carrying the information." },
    ]}/>
    <motion.div initial={{opacity:0,y:-8}} animate={{opacity:1,y:0}}>
      <SectionTitle dark={dark} accent={pal.sage} eyebrow="Matrix form">x and y were always just noise.</SectionTitle>
    </motion.div>

    {/* The claim is the hero line, with the two labels greyed out exactly the
        way the slide is about to delete them, and the remaining beats become
        two short lines rather than one paragraph with a tease on the end. */}
    <div style={{textAlign:"center",marginBottom:"1rem"}}>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.35rem",fontWeight:700,
        color:pal.ink,lineHeight:1.2,letterSpacing:"-0.02em"}}>
        2<span style={{color:pal.ink2,opacity:0.4}}>x</span> + 3<span style={{color:pal.ink2,opacity:0.4}}>y</span> = 7
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:600,
        color:pal.ink,marginTop:"0.5rem",lineHeight:1.5}}>
        The letters carry nothing. The numbers carry everything.
      </div>
      <div style={{fontSize:"1.15rem",color:pal.ink2,lineHeight:1.7,marginTop:"0.35rem"}}>
        So drop the letters. Keep the numbers.
      </div>
    </div>

    {/* Side-by-side: equations → matrix */}
    <div className="sys-mxgrid" style={{display:"grid",
      gap:"0.5rem",alignItems:"center",marginBottom:"1rem"}}>

      {/* Equations */}
      <div style={{borderRadius:12,border:`1.5px solid ${pal.warm}44`,
        background:dark?"rgba(200,96,42,0.06)":"rgba(200,96,42,0.03)",
        padding:"0.8rem",minHeight:90}}>
        {/* The editor is live from phase 1. The copy that says "Change any
            number and watch exactly one cell move with it", together with the
            bouncing ↑ "Edit a coefficient" cue, lives in the phase-1 block
            below, so gating the inputs on phase 2 would tell the reader to
            edit static text and then unmount the instruction before the
            fields existed. */}
        {phase<1?<>
          <motion.div style={{fontFamily:"'Fraunces',serif",fontSize:"1.35rem",fontWeight:700,
            color:pal.warmT,marginBottom:"0.4rem"}}>
            {a}x + {b}y = {c}
          </motion.div>
          <motion.div style={{fontFamily:"'Fraunces',serif",fontSize:"1.35rem",fontWeight:700,color:pal.warmT}}>
            {d}x {(e===""||String(e).startsWith("−")||String(e).startsWith("-"))?"":"+"}{e}y = {f}
          </motion.div>
        </>:
          <div style={{display:"flex",flexDirection:"column",gap:"0.5rem"}}>
            {[[a,b,c],[d,e,f]].map((row,ri)=>(
              <div key={ri} style={{display:"flex",gap:"0.4rem",alignItems:"center"}}>
                {[{v:row[0],label:"x"},{v:row[1],label:"y"},{v:row[2],label:"="}].map(({v,label},ci)=>(
                  <div key={ci} style={{display:"flex",alignItems:"center",gap:"0.2rem"}}>
                    {/* A negative coefficient cannot be typed into an <input
                        type="number">: the intermediate "-" is not a valid
                        number, so e.target.value comes back as "", Number("")
                        is 0, and the controlled re-render wipes the minus
                        sign the instant it is typed. The slide ships with e =
                        −1, so negatives are plainly part of the model. A lone
                        "-", and an empty field, is kept as-is and only
                        coerced once it parses; `ev` instead of `e` because
                        `e` is also this component's own state variable. */}
                    <input type="text" inputMode="numeric" value={v} className="sm-numinput"
                      onChange={ev=>{
                        const raw = ev.target.value
                        const set = ri===0
                          ? (ci===0?setA:ci===1?setB:setC)
                          : (ci===0?setD:ci===1?setE:setF)
                        if(raw===""||raw==="-"){ set(raw); return }
                        const n = Number(raw)
                        if(!Number.isNaN(n)) set(n)
                      }}

                      style={{width:"2.7rem",height:"2.7rem",textAlign:"center",
                        borderRadius:8,border:`1.5px solid ${pal.bdr}`,
                        background:dark?"rgba(200,96,42,0.06)":"rgba(200,96,42,0.04)",color:pal.warmT,
                        fontFamily:"'Fraunces',serif",fontSize:"1.15rem",fontWeight:700,outline:"none"}}/>
                    {/* This slide's whole claim is that the x and y say which
                        column a number belongs to, so they are set at 1.15rem
                        beside the 1.15rem inputs. */}
                    {ci<2&&<span style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
                      fontWeight:600,color:pal.ink2}}>{label}</span>}
                  </div>
                ))}
              </div>
            ))}
          </div>
        }
      </div>

      {/* Arrow */}
      <div className="sys-mxarrow" style={{textAlign:"center"}}>
        {phase===0
          ? <motion.div animate={{x:[0,5,0]}} transition={{repeat:Infinity,duration:1.5}}
              style={{fontSize:"1.3rem",color:pal.ink2}}>→</motion.div>
          : <motion.div initial={{scale:0}} animate={{scale:1}}
              transition={{type:"spring",stiffness:300}}
              style={{fontSize:"1.3rem",color:pal.sageT}}>→</motion.div>
        }
      </div>

      {/* Matrix */}
      <div style={{borderRadius:12,border:`1.5px solid ${pal.sage}44`,
        background:dark?"rgba(45,90,78,0.06)":"rgba(45,90,78,0.03)",
        padding:"0.8rem",minHeight:90,display:"flex",
        flexDirection:"column",justifyContent:"center"}}>
        {phase===0
          ? <div style={{textAlign:"center",fontFamily:"'DM Mono',monospace",
              fontSize:"0.95rem",color:pal.ink2,fontStyle:"italic",lineHeight:1.5}}>
              the grid lands here
            </div>
          : <motion.div initial={{opacity:0,x:10}} animate={{opacity:1,x:0}}>
              {[[a,b,c],[d,e,f]].map((row,ri)=>(
                <div key={ri} style={{display:"flex",gap:"0.5rem",justifyContent:"center",
                  marginBottom:ri===0?"0.4rem":"0"}}>
                  {row.map((v,ci)=>(
                    <motion.span key={`${ri}-${ci}-${v}`}
                      initial={{opacity:0,y:-6,scale:1.3}} animate={{opacity:1,y:0,scale:1}}
                      transition={{delay:phase===1?ri*0.1+ci*0.07:0,type:"spring",stiffness:400,damping:18}}
                      style={{fontFamily:"'Fraunces',serif",fontSize:"1.55rem",
                        fontWeight:800,minWidth:"1.9rem",textAlign:"center",
                        color:ci===2?pal.sandT:pal.sageT,
                        borderRight:ci===1?`1px solid ${pal.bdr}`:undefined,
                        paddingRight:ci===1?"0.4rem":0}}>
                      {v}
                    </motion.span>
                  ))}
                </div>
              ))}
              <div style={{display:"flex",gap:"0.5rem",justifyContent:"center",
                fontFamily:"'DM Mono',monospace",fontSize:"1rem",fontWeight:700,
                color:pal.ink2,marginTop:"0.25rem"}}>
                <span style={{minWidth:"1.9rem",textAlign:"center"}}>x</span>
                <span style={{minWidth:"1.9rem",textAlign:"center",paddingRight:"0.4rem"}}>y</span>
                <span style={{minWidth:"1.9rem",textAlign:"center"}}>b</span>
              </div>
            </motion.div>
        }
      </div>
    </div>

    {phase===0&&(
      <motion.button whileHover={{y:-2,boxShadow:`0 6px 22px ${pal.warm}66`}} whileTap={{scale:0.97}} onClick={strip}
        style={{width:"100%",padding:"0.85rem",background:pal.warm,border:"none",
          borderRadius:12,color:"#fff",fontSize:"1rem",fontWeight:700,
          cursor:"pointer",boxShadow:`0 4px 16px ${pal.warm}44`}}>
        Strip the variables →
      </motion.button>
    )}

    {phase===1&&(
      <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}>
        {/* Lead line, then a card per part: the name, the row meaning, the
            column meaning, the constants column and the "no wasted space"
            line do not fit one paragraph. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.55rem",
          color:pal.sageT,fontWeight:700,marginBottom:"0.6rem",lineHeight:1.4}}>
          That is a matrix. A grid of numbers, nothing more.
        </div>
        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:"0.5rem",marginBottom:"0.8rem"}}>
          {[
            {k:"Each row",v:"one equation",col:pal.sage},
            {k:"Each column",v:"one variable (x, then y)",col:pal.sage},
            {k:"After the divider",v:"the right-hand side",col:pal.sand},
          ].map(({k,v,col},i)=>(
            <div key={i} style={{borderRadius:11,padding:"0.65rem 0.7rem",textAlign:"center",
              border:`1.5px solid ${col}`,background:dark?`${col}14`:`${col}0a`}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",fontWeight:800,
                letterSpacing:"0.05em",textTransform:"uppercase",color:col,marginBottom:"0.2rem"}}>{k}</div>
              <div style={{fontSize:"1.15rem",color:pal.ink,lineHeight:1.45}}>{v}</div>
            </div>
          ))}
        </div>
        <div style={{fontSize:"1.15rem",color:pal.ink,lineHeight:1.8,marginBottom:"0.9rem"}}>
          Everything both equations said, with no wasted space and no repeated letters. The
          letters were never worthless, mind: their job was to say{" "}
          <b style={{color:pal.sageT}}>which column</b> each number belonged to, and position
          now does that job instead. Which is why 3y + 2x = 7 has to be put back in order before
          it can become a row.
        </div>

        {/* Ax = b is the object this slide delivers, so it is at hero
            size. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.5rem",
          color:pal.warmT,textAlign:"center",fontWeight:800,marginBottom:"0.5rem",
          letterSpacing:"-0.02em",lineHeight:1.2}}>
          Ax = b
        </div>
        <div style={{fontSize:"1.15rem",color:pal.ink2,textAlign:"center",
          marginBottom:"0.9rem",lineHeight:1.7}}>
          A is the matrix of coefficients · x is what you're solving for · b is the right side
        </div>

        {/* A label-by-label gloss on Ax = b says nothing about what the
            notation BUYS, so it reads as tidier bookkeeping. The reframing
            that makes every later slide inevitable is that A is not a grid,
            it is a machine that eats a point and returns a point, and the
            system asks the machine to run backwards. That is why the
            determinant slide can ask whether A is reversible at all, and why
            one A serves many b. */}
        <div style={{borderRadius:16,padding:"1.1rem 1.2rem",marginBottom:"1rem",
          border:`2px solid ${pal.sand}`,background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",fontWeight:800,
            letterSpacing:"0.1em",textTransform:"uppercase",color:pal.sandT,marginBottom:"0.5rem"}}>
            Why anyone bothers writing it this way
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.55rem",fontWeight:700,
            color:pal.ink,lineHeight:1.4,marginBottom:"0.85rem"}}>
            A is not a grid of numbers. It is a{" "}
            <span style={{color:pal.sandT}}>machine that moves points.</span>
          </div>
          <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(215px,1fr))",gap:"0.6rem"}}>
            <div style={{borderRadius:12,padding:"0.85rem 0.95rem",
              border:`2px solid ${pal.sage}`,background:dark?`${pal.sage}12`:`${pal.sage}08`}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:800,
                color:pal.sageT,marginBottom:"0.3rem"}}>forwards</div>
              <div style={{fontSize:"1.15rem",color:pal.ink,lineHeight:1.6}}>
                Hand A a point <b style={{color:pal.sageT}}>(x, y)</b> and it hands back a point.
                That direction is easy: it is just arithmetic.
              </div>
            </div>
            <div style={{borderRadius:12,padding:"0.85rem 0.95rem",
              border:`2px solid ${pal.warm}`,background:dark?`${pal.warm}12`:`${pal.warm}08`}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:800,
                color:pal.warmT,marginBottom:"0.3rem"}}>backwards</div>
              <div style={{fontSize:"1.15rem",color:pal.ink,lineHeight:1.6}}>
                Solving asks the hard direction: <b style={{color:pal.warmT}}>which input landed
                on b?</b> That is the whole job, restated in three symbols.
              </div>
            </div>
          </div>
          <div style={{marginTop:"0.9rem",fontSize:"1.2rem",color:pal.ink,lineHeight:1.75}}>
            Reach for this form the moment you have more than one right-hand side. The two
            equations are welded to their 7 and their 2; <b style={{color:pal.sandT}}>A is not</b>.
            Study the machine once and every b after that is cheap, which is exactly how a
            renderer solves the same geometry for a new frame sixty times a second.
          </div>
          <div style={{marginTop:"0.6rem",fontSize:"1.18rem",color:pal.ink2,lineHeight:1.75}}>
            {/* The question survives, the itinerary does not: naming the
                slide that answers it would be a table of contents standing
                where the hook belongs. */}
            It also raises a question the equations could never phrase: is this machine
            reversible at all? One number settles it, and it is built from these same four
            entries.
          </div>
        </div>

        {/* Two lines of stage directions become a two word pill, plus the one
            line saying what the edit proves. */}
        <div style={{textAlign:"center",marginBottom:"0.9rem"}}>
          <div style={{fontSize:"1.18rem",color:pal.ink2,lineHeight:1.7,marginBottom:"0.55rem",
            maxWidth:470,marginLeft:"auto",marginRight:"auto"}}>
            Change any number and watch <b style={{color:pal.ink}}>exactly one cell</b> move with
            it. The translation loses nothing, which is what lets you work on the grid instead of
            the equations from here on.
          </div>
          <div style={{display:"inline-flex",alignItems:"center",gap:"0.5rem",
            fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:800,
            letterSpacing:"0.08em",textTransform:"uppercase",color:pal.sageT,
            background:dark?`${pal.sage}22`:`${pal.sage}12`,border:`1.5px solid ${pal.sage}`,
            borderRadius:20,padding:"0.42rem 1rem"}}>
            <motion.span animate={{y:[0,-4,0]}} transition={{duration:1.5,repeat:Infinity,ease:"easeInOut"}}
              style={{display:"inline-block"}}>↑</motion.span>
            Edit a coefficient
          </div>
        </div>
        <motion.button whileHover={{y:-2,background:dark?`${pal.sage}1a`:`${pal.sage}0d`}} whileTap={{scale:0.97}} onClick={()=>setPhase(2)}
          style={{width:"100%",padding:"0.7rem",background:"transparent",
            border:`2px solid ${pal.sage}`,borderRadius:10,color:pal.sageT,
            fontSize:"0.95rem",fontWeight:700,cursor:"pointer",transition:"background 0.2s"}}>
          {/* A button label says what pressing it does, and this one opens
              the row-operation step. */}
          Try a row operation →
        </motion.button>
      </motion.div>
    )}

    {phase>=2&&(
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.45rem",color:pal.ink,
          fontWeight:700,marginBottom:"0.7rem",lineHeight:1.45}}>
          Multiply an equation by 3.<br/>What happens to its row?
        </div>

        {/* Visual example: equation → row */}
        <div style={{display:"flex",alignItems:"center",gap:"0.8rem",flexWrap:"wrap",
          padding:"0.75rem 1rem",borderRadius:10,marginBottom:"0.8rem",
          background:dark?"rgba(200,96,42,0.08)":"rgba(200,96,42,0.05)",
          border:`1.5px solid ${pal.warm}33`,boxShadow:dark?"0 2px 12px rgba(0,0,0,0.22)":"0 2px 10px rgba(200,96,42,0.06)"}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:700,color:pal.warmT}}>
            (1): <strong>2</strong>x + <strong>3</strong>y = <strong>7</strong>
          </div>
          <div style={{color:pal.ink2,fontSize:"1.05rem"}}>→ row:</div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.4rem",fontWeight:800,color:pal.sandT,
            padding:"0.25rem 0.6rem",borderRadius:6,
            background:dark?"rgba(168,137,62,0.15)":"rgba(168,137,62,0.08)"}}>
            2 &nbsp; 3 &nbsp;|&nbsp; 7
          </div>
        </div>
        <div style={{fontSize:"1.22rem",color:pal.ink,fontWeight:600,marginBottom:"0.6rem",lineHeight:1.6}}>
          Multiply equation (1) by <b style={{color:pal.warmT}}>3</b>. What does its{" "}
          <b style={{color:pal.sandT}}>row</b> become?
        </div>

        {/* The trap on this question is forgetting that the right-hand side
            is part of the row, so both distractors are the two real slips,
            each written out as the row it would produce. Picking is then
            reading three rows and deciding which is right, rather than
            eliminating nonsense: "the row disappears" is an option nobody
            believes, and a question whose only plausible option is the
            correct one tests nothing. */}
        {[
          {label:"6  9  |  7 · the coefficients triple, the right-hand side does not", detail:""},
          {label:"6  9  |  21 · every number in the row triples", detail:"→  3(2x + 3y) = 3(7): both sides at once, or it is not the same equation", right:true},
          {label:"6  3  |  7 · only the x-coefficient triples", detail:""},
        ].map(({label,detail,right},i)=>{
          const sel = mcqAns===i
          return <motion.button key={i} whileHover={mcqAns===null?{scale:1.015,y:-1,boxShadow:dark?"0 4px 14px rgba(0,0,0,0.3)":"0 4px 14px rgba(0,0,0,0.08)"}:{}} whileTap={{scale:0.97}} onClick={()=>pickMcq(i)}
            style={{display:"block",width:"100%",padding:"0.9rem 1.1rem",marginBottom:"0.45rem",
              borderRadius:11,border:`1.5px solid ${sel?(right?pal.sage:"#A32D2D"):pal.bdr}`,
              textAlign:"left",fontSize:"1.12rem",cursor:"pointer",fontWeight:sel?700:500,
              background:sel?(right?"rgba(45,90,78,0.15)":"rgba(163,45,45,0.12)"):dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.03)",
              color:sel?(right?pal.sageT:"#A32D2D"):pal.ink,transition:"all 0.2s"}}>
            <div>{label}</div>
            {detail&&sel&&right&&<div style={{fontFamily:"'DM Mono',monospace",
              fontSize:"1.15rem",color:pal.sageT,marginTop:"0.35rem",fontWeight:800}}>{detail}</div>}
          </motion.button>
        })}
        <StepReact dark={dark} ok={reaction.ok} reaction={reaction.msg}/>
      </motion.div>
    )}

    {phase>=3&&(
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}>
        {/* Lead line, then the two row operations as their own cards, since
            those two moves are the entire operating manual for everything
            that follows. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.45rem",fontWeight:700,
          color:pal.sageT,lineHeight:1.45,marginBottom:"0.6rem"}}>
          A row is the equation without its labels.
        </div>
        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"0.6rem",marginBottom:"0.9rem"}}>
          {[
            {op:"Multiply the equation",res:"multiply every number in the row"},
            {op:"Add two equations",res:"add their rows"},
          ].map(({op,res},i)=>(
            <div key={i} style={{borderRadius:12,padding:"0.75rem 0.85rem",
              border:`1.5px solid ${pal.sage}`,background:dark?`${pal.sage}14`:`${pal.sage}0a`}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",fontWeight:800,
                letterSpacing:"0.05em",textTransform:"uppercase",color:pal.sageT,marginBottom:"0.25rem"}}>{op}</div>
              <div style={{fontSize:"1.15rem",color:pal.ink,lineHeight:1.55}}>{res}</div>
            </div>
          ))}
        </div>
        <div style={{padding:"0.8rem 1rem",borderRadius:10,marginBottom:"0.9rem",
          background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.06)",
          border:`1.5px solid ${pal.sage}`,fontSize:"1.15rem",color:pal.ink,lineHeight:1.8}}>
          The same moves you already make on equations, with the clutter gone.
        </div>
        <SlideVerdict dark={dark} accent={pal.sage}/>
        <LevelBadge dark={dark} label="Matrix = equations without the x and y"/>
        <Next dark={dark} onClick={next}/>
      </motion.div>
    )}
  </>
}

// ── S5: Special cases, discovered one scenario at a time ──────────────────────
function Slide5({next, dark}) {
  const slideId = useContext(SlideCtx)
  const later = useTimers()   // deferred UI steps, cleared on unmount
  const pal = P(dark)
  const [scenario, setScenario] = useState(0)
  const [phase, setPhase] = useState(0)
  // 0=setup  1=user works step 1  2=user works step 2  3=reveal  4=mcq
  const [lhsAnswered, setLhsAnswered] = useState(false)
  const [rhsAnswered, setRhsAnswered] = useState(false)
  const [mcqAns, setMcqAns] = useState(null)
  const [mcqReact, setMcqReact] = useState({ ok:null, msg:"" })
  // ONE anti-repeat ref pair shared by every question on this slide, so two
  // answered back to back can never land on the identical coach reaction
  // line.
  const correctRef = useRef(-1)
  const wrongRef = useRef(-1)

  const scenarios = [
    {
      eq1:"x + y = 3", eq2:"x + y = 5",
      // Subtract (2) − (1):
      //   left:  (x+y) − (x+y) = 0
      //   right: 5 − 3 = 2
      lhsPrompt:"Left side: (x+y) − (x+y) =",
      rhsPrompt:"Right side: 5 − 3 =",
      lhsFlavour:"predict",
      lhsBridge:"Elimination subtracts one equation from another so that one variable disappears. Run it here exactly as you always have, and count how many variables actually disappear.",
      rhsFlavour:"trap",
      rhsBridge:"The variables are gone and we are not done, which has never happened to you before. Everything now depends on this one subtraction.",
      lhsAnswer:0,
      rhsAnswer:2,
      lhsOptions:["0","2","−2","1"], lhsCorrectIdx:0,
      rhsOptions:["2","8","−2","15"], rhsCorrectIdx:0,
      lhsHint:"The left sides are identical, so what's their difference?",
      rhsHint:"The left side is already gone, so whatever survives on the right is the system's whole verdict. Subtract the two constants in the same order you subtracted the equations.",
      lhsTip:"The two left sides are the same expression with the same coefficients, so nothing about x or y has to be settled before the subtraction.",
      rhsTip:"The right side is now a statement about numbers alone, with no unknown left to adjust. It is simply true or false, and the system inherits that verdict.",
      lhsExplain:<>
        <ExFormula dark={dark} accent={pal.sand} formula="(x+y) − (x+y) = 0"
          caption={<>Both variables left <strong>together</strong>, which is not what a healthy elimination looks like.</>}/>
      </>,
      lhsKeep:<>Losing one variable is elimination working. Losing both means the second equation was not independent of the first.</>,
      rhsExplain:<>5 − 3 = <strong>2</strong>, and this is the number that decides everything, because the left side is already gone.</>,
      bigResult:"0 = 2",
      bigColor:"#A32D2D",
      result:"impossible",
      // The punchline is split out of the paragraph so it can be rendered at
      // heading size above the reasoning that backs it.
      lead:"0 = 2 is a contradiction.",
      msg:"No pair (x, y) can make both equations true at the same time, and you proved it before drawing a single line.",
      geom:"Both equations describe lines with slope −1, so they are parallel. They never cross.",
      geomColor:"#A32D2D",
      mcqRight:0,
      mcqOpts:["No solution: parallel lines, no crossing","One solution","Infinitely many solutions"],
      geomReveal:"0 = k (k≠0) → parallel lines → no solution",
    },
    {
      eq1:"2x + y = 4", eq2:"4x + 2y = 8",
      // Subtract (2) − 2·(1):
      //   left:  (4x+2y) − 2(2x+y) = 0
      //   right: 8 − 2·4 = 0
      lhsPrompt:"Left side: (4x+2y) − 2(2x+y) =",
      rhsPrompt:"Right side: 8 − 2×4 =",
      lhsFlavour:"work",
      lhsBridge:"These two left sides are not identical, so scale (1) by 2 before you subtract anything. Then count how many variables survive the subtraction.",
      rhsFlavour:"predict",
      rhsBridge:"Both variables have vanished again, so whatever this line comes to is the entire verdict on the system. Work it out before you decide what it means.",
      lhsAnswer:0,
      rhsAnswer:0,
      lhsOptions:["0","4x","2","−2"], lhsCorrectIdx:0,
      rhsOptions:["0","4","16","−8"], rhsCorrectIdx:0,
      lhsHint:"Multiply (1) out by 2 before you subtract anything, and set the two left sides side by side. Then ask how many terms are actually left standing.",
      rhsHint:"The right sides get exactly the scaling and the subtraction the left sides got. Last scenario something survived here: watch whether anything does this time.",
      lhsTip:"The 2 multiplies every term inside the bracket, the y-term included. Distributing it before subtracting is where the two left sides either match or fail to.",
      rhsTip:"The right side takes exactly the scaling the left side took, factor of 2 included, and applied only to the constant that came from equation (1).",
      lhsExplain:<>
        <ExSteps dark={dark} accent={pal.sand} steps={[
          <>Scale (1) first: 2(2x+y) is <strong>4x + 2y</strong>, term for term what (2) already had.</>,
          <>Subtracting identical left sides leaves <strong>0</strong>. Both variables gone, exactly as in the last scenario.</>,
        ]}/>
      </>,
      lhsKeep:<>Proportional left sides always wipe out together. The left side can never tell these two cases apart.</>,
      rhsExplain:<>
        8 − 2×4 = <strong>0</strong>.
        <ExFacts dark={dark} accent={pal.sand} items={[
          { term:"Last time", does:"Right side survived", note:"0 = 2, a statement that is simply false" },
          { term:"This time", does:"Right side vanished", note:"0 = 0, a statement that is always true" },
        ]}/>
      </>,
      bigResult:"0 = 0",
      bigColor:pal.sage,
      result:"infinite",
      lead:"0 = 0 is always true, and useless.",
      msg:"Equation (2) carries no new information: it is equation (1) multiplied by 2. Same line, written differently.",
      geom:"Equation (2) is equation (1) doubled. One line, infinitely many points on it.",
      geomColor:pal.sage,
      mcqRight:2,
      mcqOpts:["No solution","One solution","Infinitely many solutions: same line"],
      geomReveal:"0 = 0 → same line → ∞ solutions",
    },
  ]

  const cur = scenarios[scenario]

  function reset(idx) {
    setScenario(idx)
    setPhase(0)
    setLhsAnswered(false); setRhsAnswered(false); setMcqAns(null)
    setMcqReact({ok:null,msg:""})
  }

  // Presence: Pi is there while user calculates
  useEffect(()=>{
    if(phase===0) return piPresence("reading", 4000)
    if(phase===1) return piPresence("thinking_aloud", 7000)
    if(phase>=3) return piPresence("reading", 5000)
    return ()=>piSilence()
  },[phase, scenario])

  const s5Tries = useRef(0)
  function pickMcq(i) {
    if(mcqAns!==null) return
    setMcqAns(i)
    const right = i===cur.mcqRight
    playSound(right?"discover":"wrong")
    s5Tries.current += 1
    if(right) {
      record(slideId, { firstTry: s5Tries.current === 1, tries: s5Tries.current })
      // Inside `if(right)`, so the message turns on which scenario is loaded;
      // testing `right` again here would leave an else branch that can never
      // run.
      const msg = cur.result==="impossible"
        ? "Parallel lines never cross, and the algebra knew it first."
        : "Same line, so every point on it is a solution."
      setMcqReact({ ok:true, msg })
    }
    else {
      const msg = randomVariant(SYSTEMS_WRONG_LINES, wrongRef)
      setMcqReact({ ok:false, msg })
      later(()=>{ setMcqAns(null); setMcqReact({ok:null,msg:""}) }, 900)
    }
  }

  // The band this picture needs is y between −2 and 5, so the frame is taller
  // than the others and the vertical origin is dropped to put that band
  // inside it. With H=100, cy=50 and sc=18, svgY(5) is −40 and svgY(7) is
  // −76: the two parallel lines are drawn largely above the top edge and
  // survive as a long segment and a short stub of visibly different lengths,
  // with the caption sitting on the stub.
  const W=260, H=140, cx=W/2, cyPix=104, sc=17
  const cy=cyPix
  function svgX(v){ return cx+v*sc }
  function svgY(v){ return cyPix-v*sc }

  return <>
    {/* One sentence, with no three-beat build-up. */}
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:"Same subtraction as always. When it goes strange, that's the answer." },
    ]}/>
    <motion.div initial={{opacity:0,y:-8}} animate={{opacity:1,y:0}}>
      <SectionTitle dark={dark} accent={pal.warm} eyebrow="Special cases">You followed the rules. Something broke.</SectionTitle>
    </motion.div>

    {/* Scenario selector */}
    {/* Each button is both the selector and the indicator of the scenario in
        view, so only a real change resets anything: tapping the highlighted
        one, the natural "yes, this one" gesture, would otherwise run reset()
        and throw away every answer, the verdict and the graph. */}
    <div style={{display:"flex",gap:"0.5rem",marginBottom:"1rem"}}>
      {scenarios.map(({eq1,eq2},i)=>(
        <motion.button key={i} whileHover={{scale:1.03,y:-1}} whileTap={{scale:0.96}}
          onClick={()=>{ if(i!==scenario) reset(i) }}
          style={{flex:1,padding:"0.55rem 0.7rem",borderRadius:10,cursor:"pointer",transition:"border-color 0.2s, background 0.2s",
            border:`2px solid ${scenario===i?pal.warm:pal.bdr}`,
            background:scenario===i?dark?"rgba(200,96,42,0.15)":"rgba(200,96,42,0.08)":dark?"rgba(255,255,255,0.03)":"rgba(0,0,0,0.02)",
            color:scenario===i?pal.warmT:pal.ink2,
            display:"flex",alignItems:"center",gap:"0.4rem",justifyContent:"center"}}>
          <svg width="12" height="36" viewBox="0 0 12 36" style={{flexShrink:0}}>
            <path d="M10 1 Q3 1 3 8 L3 14 Q3 18 1 18 Q3 18 3 22 L3 28 Q3 35 10 35"
              fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
          </svg>
          <div style={{textAlign:"left"}}>
            <div style={{fontSize:"1.02rem",fontFamily:"'Fraunces',serif",fontWeight:700}}>{eq1}</div>
            <div style={{fontSize:"1.02rem",fontFamily:"'Fraunces',serif",fontWeight:700}}>{eq2}</div>
          </div>
        </motion.button>
      ))}
    </div>

    {/* System display */}
    <div style={{display:"flex",alignItems:"center",gap:"0.7rem",
      padding:"0.8rem 1rem",borderRadius:12,marginBottom:"1rem",
      background:dark?"rgba(200,96,42,0.06)":"rgba(200,96,42,0.03)",
      border:`1.5px solid ${pal.warm}33`,boxShadow:dark?"0 2px 12px rgba(0,0,0,0.22)":"0 2px 10px rgba(200,96,42,0.06)"}}>
      <svg width="22" height="56" viewBox="0 0 22 56" style={{flexShrink:0}}>
        <path d="M18 2 Q6 2 6 14 L6 23 Q6 28 2 28 Q6 28 6 33 L6 42 Q6 54 18 54"
          fill="none" stroke={pal.warm} strokeWidth="2.5" strokeLinecap="round"/>
      </svg>
      <div>
        {/* The system under examination, at hero size. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.75rem",
          color:pal.warmT,fontWeight:700,marginBottom:"0.12rem",letterSpacing:"-0.01em"}}>{cur.eq1}</div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.75rem",
          color:pal.warmT,fontWeight:700,letterSpacing:"-0.01em"}}>{cur.eq2}</div>
      </div>
    </div>

    {/* Phase 0: instruction */}
    {phase===0&&(
      <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}>
        <div style={{padding:"0.95rem 1rem",borderRadius:12,marginBottom:"0.8rem",
          textAlign:"center",
          background:dark?"rgba(200,96,42,0.08)":"rgba(200,96,42,0.05)",
          border:`1px solid ${pal.warm}33`}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.2rem",fontWeight:800,
            color:pal.warmT,lineHeight:1.2,letterSpacing:"-0.02em"}}>
            {scenario===0 ? "(2) − (1)" : "(2) − 2·(1)"}
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.25rem",fontWeight:600,
            color:pal.ink,marginTop:"0.4rem",lineHeight:1.45}}>
            Subtract on both sides. What comes out?
          </div>
        </div>
        <motion.button whileHover={{y:-2,boxShadow:`0 6px 22px ${pal.warm}66`}} whileTap={{scale:0.97}}
          onClick={()=>{ setPhase(1); coachSay("idle","Start with the left side: what happens to the variables?") }}
          style={{width:"100%",padding:"0.8rem",background:pal.warm,border:"none",
            borderRadius:12,color:"#fff",fontSize:"1rem",fontWeight:700,cursor:"pointer",
            boxShadow:`0 4px 16px ${pal.warm}44`}}>
          {/* A button label names the action rather than the reader's mood,
              and this one starts the subtraction the card above asks for. */}
          Do the subtraction →
        </motion.button>
      </motion.div>
    )}

    {/* Phase 1+: working through it */}
    {phase>=1&&(
      <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}>
        <div style={{background:dark?"#0e0c08":"#faf7f2",borderRadius:12,
          border:`1.5px solid ${pal.bdr}`,padding:"0.9rem 1rem",marginBottom:"0.8rem"}}>

          {/* Operation header */}
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.02rem",fontWeight:700,
            color:pal.ink2,marginBottom:"0.7rem",letterSpacing:"0.05em"}}>
            {scenario===0?"Compute (2) − (1):":"Compute (2) − 2·(1):"}
          </div>

          {/* LHS */}
          <div style={{marginBottom:"0.6rem"}}>
            {phase===1 ? (
              <div style={{display:"flex",flexDirection:"column",gap:"0.8rem"}}>
                <MCQCard dark={dark} topic="What the variables do" prompt={cur.lhsPrompt}
                  flavour={cur.lhsFlavour} bridge={cur.lhsBridge}
                  correctMsgRef={correctRef} wrongMsgRef={wrongRef}
                  coachTip={cur.lhsTip} takeaway={cur.lhsKeep}
                  options={cur.lhsOptions} correct={cur.lhsCorrectIdx}
                  hint={cur.lhsHint} explanation={cur.lhsExplain}
                  onDone={()=>setLhsAnswered(true)}/>
                {lhsAnswered && <Next dark={dark} onClick={()=>setPhase(2)}/>}
              </div>
            ) : (
              <div style={{display:"flex",alignItems:"center",gap:"0.5rem",flexWrap:"wrap"}}>
                <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
                  color:pal.ink,lineHeight:1.5,flex:1}}>
                  {cur.lhsPrompt}
                </span>
                <motion.span initial={{scale:0.7,opacity:0}} animate={{scale:1,opacity:1}}
                  transition={{type:"spring",stiffness:260}}
                  style={{fontFamily:"'Fraunces',serif",fontSize:"1.8rem",
                    color:pal.sageT,fontWeight:800}}>{cur.lhsAnswer}</motion.span>
              </div>
            )}
          </div>

          {/* RHS */}
          {phase>=2&&(
            <motion.div initial={{opacity:0,y:4}} animate={{opacity:1,y:0}}>
              {phase===2 ? (
                <div style={{display:"flex",flexDirection:"column",gap:"0.8rem"}}>
                  <MCQCard dark={dark} topic="What the constants do" prompt={cur.rhsPrompt}
                    flavour={cur.rhsFlavour} bridge={cur.rhsBridge}
                    correctMsgRef={correctRef} wrongMsgRef={wrongRef}
                    coachTip={cur.rhsTip}
                    options={cur.rhsOptions} correct={cur.rhsCorrectIdx}
                    hint={cur.rhsHint} explanation={cur.rhsExplain}
                    onDone={()=>setRhsAnswered(true)}/>
                  {rhsAnswered && <Next dark={dark} onClick={()=>setPhase(3)}/>}
                </div>
              ) : (
                <div style={{display:"flex",alignItems:"center",gap:"0.5rem",flexWrap:"wrap"}}>
                  <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
                    color:pal.ink,lineHeight:1.5,flex:1}}>
                    {cur.rhsPrompt}
                  </span>
                  <motion.span initial={{scale:0.7,opacity:0}} animate={{scale:1,opacity:1}}
                    transition={{type:"spring",stiffness:260}}
                    style={{fontFamily:"'Fraunces',serif",fontSize:"1.8rem",
                      color:pal.sageT,fontWeight:800}}>{cur.rhsAnswer}</motion.span>
                </div>
              )}
            </motion.div>
          )}

          {/* Big result */}
          {phase>=3&&(
            <motion.div initial={{scale:0.5,opacity:0}} animate={{scale:1,opacity:1}}
              transition={{type:"spring",stiffness:200,delay:0.3}}
              style={{textAlign:"center",marginTop:"0.7rem",paddingTop:"0.7rem",
                borderTop:`1px dashed ${pal.bdr}`}}>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.6rem",
                fontWeight:700,color:cur.bigColor,lineHeight:1}}>
                {cur.bigResult}
              </div>
              <div style={{fontSize:"1.15rem",color:pal.ink2,marginTop:"0.35rem",fontStyle:"italic",lineHeight:1.5}}>
                no x, no y, nothing left to tune: whatever this line says, it says about the
                whole system
              </div>
            </motion.div>
          )}
        </div>
      </motion.div>
    )}

    {/* Phase 3 onwards: read the verdict, then the card and the graph that
        back it */}
    {phase>=3&&(
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.45rem",color:pal.ink,
          fontWeight:700,marginBottom:"0.6rem",lineHeight:1.45}}>
          So what does <span style={{color:cur.bigColor}}>{cur.bigResult}</span> mean for the
          system?
        </div>
        {/* The reading is asked before it is handed over: these three options
            are the slide's own question about the result above. */}
        {cur.mcqOpts.map((opt,i)=>{
          const sel=mcqAns===i, right=i===cur.mcqRight
          return <motion.button key={i} whileHover={mcqAns===null?{scale:1.015,y:-1,boxShadow:dark?"0 4px 14px rgba(0,0,0,0.3)":"0 4px 14px rgba(0,0,0,0.08)"}:{}} whileTap={{scale:0.97}} onClick={()=>pickMcq(i)}
            style={{display:"block",width:"100%",padding:"0.9rem 1.1rem",marginBottom:"0.45rem",
              borderRadius:11,border:`1.5px solid ${sel?(right?pal.sage:"#A32D2D"):pal.bdr}`,
              textAlign:"left",fontSize:"1.12rem",cursor:"pointer",fontWeight:sel?700:500,
              background:sel?(right?"rgba(45,90,78,0.15)":"rgba(163,45,45,0.12)"):dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.03)",
              color:sel?(right?pal.sageT:"#A32D2D"):pal.ink,transition:"all 0.2s"}}>
            {opt}
          </motion.button>
        })}
        <StepReact dark={dark} ok={mcqReact.ok} reaction={mcqReact.msg}/>
        {mcqAns===cur.mcqRight&&(
          <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}>
            {/* The reading is asked first, and the same card and the same
                picture arrive as its payoff. Rendering the verdict card, "0 =
                2 is a contradiction", and the graph captioned "parallel:
                never cross" above the multiple choice would have the slide
                answering its own question, since the correct option reads "No
                solution: parallel lines, no crossing". Nothing is cut; they
                confirm a commitment instead of pre-empting one. */}
            <div style={{padding:"1rem",borderRadius:12,marginBottom:"0.9rem",
              background:dark?`${cur.bigColor}18`:`${cur.bigColor}0c`,
              border:`2px solid ${cur.bigColor}`}}>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.6rem",fontWeight:800,
                color:cur.bigColor,lineHeight:1.35,marginBottom:"0.45rem",letterSpacing:"-0.01em"}}>
                {cur.lead}
              </div>
              <div style={{fontSize:"1.18rem",color:pal.ink,lineHeight:1.85}}>
                {cur.msg}
              </div>
            </div>

            <svg viewBox={`0 0 ${W} ${H}`} width="100%"
              style={{borderRadius:10,background:dark?"#0e0c08":"#f5f0e8",
                marginBottom:"0.9rem",display:"block"}}>
              {/* cx and cyPix are already svgX(0) and svgY(0), so the second
                  line completes a real pair of axes through the origin and
                  the same-slope claim becomes something checkable by eye. A
                  single unlabelled horizontal rule reads as a stray line
                  rather than as an axis, and leaves the two drawn lines
                  floating with nothing to sit against. */}
              <line x1={8} y1={cy} x2={W-8} y2={cy}
                stroke={dark?"#3a3028":"#c8c0b4"} strokeWidth={1}/>
              <line x1={cx} y1={22} x2={cx} y2={H-6}
                stroke={dark?"#3a3028":"#c8c0b4"} strokeWidth={1}/>
              {scenario===0&&<>
                {/* x + y = 3 */}
                <line x1={svgX(-1.6)} y1={svgY(4.6)} x2={svgX(4.6)} y2={svgY(-1.6)}
                  stroke={pal.warm} strokeWidth={2.5} strokeLinecap="round"/>
                {/* x + y = 5, the same slope two units higher */}
                <line x1={svgX(0.4)} y1={svgY(4.6)} x2={svgX(6.6)} y2={svgY(-1.6)}
                  stroke="#A32D2D" strokeWidth={2.5} strokeLinecap="round"/>
                <text x={W/2} y={16} fontSize={13} textAnchor="middle"
                  fontFamily="DM Mono" fill="#A32D2D" fontWeight="bold">parallel: never cross</text>
              </>}
              {scenario===1&&<>
                {/* 2x + y = 4 and 4x + 2y = 8 are one line, drawn twice */}
                <line x1={svgX(-0.3)} y1={svgY(4.6)} x2={svgX(2.8)} y2={svgY(-1.6)}
                  stroke={pal.sage} strokeWidth={6} strokeLinecap="round" opacity={0.35}/>
                <line x1={svgX(-0.3)} y1={svgY(4.6)} x2={svgX(2.8)} y2={svgY(-1.6)}
                  stroke={pal.warm} strokeWidth={2} strokeLinecap="round" strokeDasharray="5,4"/>
                <text x={W/2} y={16} fontSize={13} textAnchor="middle"
                  fontFamily="DM Mono" fill={pal.sage} fontWeight="bold">same line: ∞ solutions</text>
              </>}
            </svg>

            <div style={{borderRadius:10,marginBottom:"0.9rem",marginTop:"0.3rem",overflow:"hidden"}}>
              <div style={{background:dark?"rgba(45,90,78,0.15)":"rgba(45,90,78,0.09)",
                padding:"0.6rem 0.9rem",borderLeft:`4px solid ${pal.sage}`}}>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.92rem",
                  color:pal.sageT,fontWeight:800,letterSpacing:"0.1em",
                  textTransform:"uppercase",marginBottom:"0.25rem"}}>the pattern</div>
                <div style={{fontSize:"1.18rem",color:pal.ink,lineHeight:1.7,fontWeight:500}}>
                  {cur.geom}
                </div>
              </div>
            </div>

            {/* 0 = 2 and 0 = 0 are one rule with one branch, and saying so is
                what makes the practice questions on parallel against
                identical answerable without redoing the algebra; two
                scenarios walked separately leave the reader holding two
                unconnected facts. It also names the shared precondition,
                proportional left sides, which is exactly the quantity the
                determinant measures on the next slide. */}
            <div style={{borderRadius:16,padding:"1.1rem 1.2rem",marginBottom:"1rem",
              border:`2px solid ${pal.sand}`,background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",fontWeight:800,
                letterSpacing:"0.1em",textTransform:"uppercase",color:pal.sandT,marginBottom:"0.5rem"}}>
                Both breakdowns, one rule
              </div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.6rem",fontWeight:800,
                color:pal.ink,lineHeight:1.35,letterSpacing:"-0.015em",marginBottom:"0.5rem"}}>
                When the variables all vanish, read what is left of the{" "}
                <span style={{color:pal.sandT}}>right side.</span>
              </div>
              <div style={{fontSize:"1.18rem",color:pal.ink2,lineHeight:1.7,marginBottom:"0.8rem"}}>
                They vanish together only when one left side is a multiple of the other, so by
                then the lines already have the same slope. The only open question is whether they
                sit on top of each other or beside each other, and the constants answer it.
              </div>
              <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(215px,1fr))",gap:"0.6rem"}}>
                <div style={{borderRadius:12,padding:"0.85rem 0.95rem",
                  border:"2px solid #A32D2D",background:dark?"rgba(163,45,45,0.14)":"rgba(163,45,45,0.07)"}}>
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.45rem",fontWeight:800,
                    color:"#A32D2D",marginBottom:"0.25rem"}}>0 = k, k ≠ 0</div>
                  <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:800,
                    color:"#A32D2D",lineHeight:1.25,marginBottom:"0.3rem"}}>No solution</div>
                  <div style={{fontSize:"1.15rem",color:pal.ink,lineHeight:1.6}}>
                    A <b style={{color:"#A32D2D"}}>false</b> statement you derived from the
                    system, so the system itself is impossible. Parallel, distinct.
                  </div>
                </div>
                <div style={{borderRadius:12,padding:"0.85rem 0.95rem",
                  border:`2px solid ${pal.sage}`,background:dark?`${pal.sage}14`:`${pal.sage}08`}}>
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.45rem",fontWeight:800,
                    color:pal.sageT,marginBottom:"0.25rem"}}>0 = 0</div>
                  <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:800,
                    color:pal.sageT,lineHeight:1.25,marginBottom:"0.3rem"}}>Infinitely many</div>
                  <div style={{fontSize:"1.15rem",color:pal.ink,lineHeight:1.6}}>
                    A statement that is <b style={{color:pal.sageT}}>true for everything</b>, so it
                    rules nothing out. One line, written twice.
                  </div>
                </div>
              </div>
              <div style={{marginTop:"0.9rem",fontSize:"1.2rem",color:pal.ink,lineHeight:1.75}}>
                Back to the countdown from the very first slide: in both cases the second equation
                cost the unknowns <b style={{color:pal.sandT}}>no freedom at all</b>. It either
                repeated what the first already said, or flatly contradicted it. That is the whole
                of "special cases".
              </div>
            </div>

            <SlideVerdict dark={dark} accent={pal.warm}/>
            <LevelBadge dark={dark} label={cur.geomReveal}/>
            <Next dark={dark} onClick={next}/>
          </motion.div>
        )}
      </motion.div>
    )}
  </>
}


// ── S6: The determinant, built by hand before it is named ─────────────────────
function Slide6({next, dark}) {
  const slideId = useContext(SlideCtx)
  const later = useTimers()   // deferred UI steps, cleared on unmount
  const pal = P(dark)
  const [phase, setPhase] = useState(0)
  // 0=intro quiz 1=formula and det 2=build proportional 3=reveal 4=done

  // Phase 0
  const [q0, setQ0] = useState(null)
  const q6Tries = useRef(0)   // feeds the slide's verdict

  // Phase 1: compute det
  const [detAnswered, setDetAnswered] = useState(false)

  // Phase 2. Both coefficients of (2) are the reader's to move, across a
  // range where exactly two settings make the two rows proportional: (2, 3)
  // and (4, 6). det is live, and so is the parallelogram the two rows span,
  // so "det = 0" is watched happening rather than computed and then
  // explained.
  const C_MIN=1, C_MAX=4, D_MIN=1, D_MAX=6
  const [cVal, setCVal] = useState(1)
  const [dVal, setDVal] = useState(1)
  const [flat, setFlat] = useState(false)
  // The pair that first flattened it, frozen. Phase 3 argues about a specific
  // system, and the dials stay live after the reveal, so it must not read the
  // dials' current position.
  const [flatPair, setFlatPair] = useState(null)

  // A reaction slot per checkpoint in this slide.
  const [q0React, setQ0React] = useState({ ok:null, msg:"" })
  const correctRef = useRef(-1)
  const wrongRef = useRef(-1)

  const a=2, b=3                        // (1) is 2x + 3y = 5
  const det_live = a*dVal - b*cVal
  const det_color = det_live===0 ? "#A32D2D" : pal.sage
  // What the reader ended up building, and the factor it came out at.
  const fc = flatPair ? flatPair.c : 4
  const fd = flatPair ? flatPair.d : 6
  const fk = fc/a
  const fRhs = 5*fk

  useEffect(()=>{
    if(phase===0) return piPresence("reading", 4000)
    if(phase===1) return piPresence("thinking_aloud", 5000)
    if(phase===2) return piPresence("exploring", 9000)
    return ()=>piSilence()
  },[phase])

  useEffect(()=>{
    if(phase===2 && det_live===0 && !flat){
      setFlat(true); setFlatPair({c:cVal,d:dVal}); playSound("discover")
    }
  },[phase, det_live, flat, cVal, dVal])

  return <>
    {/* One sentence. */}
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:"One number tells you if a system has a unique answer, before you solve it." },
    ]}/>
    <motion.div initial={{opacity:0,y:-8}} animate={{opacity:1,y:0}}>
      <SectionTitle dark={dark} accent={pal.sage} eyebrow="The determinant">One number tells you everything about a system.</SectionTitle>
    </motion.div>

    {/* Phase 0: notice the proportionality */}
    {phase===0&&(
      <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.55rem",fontWeight:700,
          color:pal.ink,lineHeight:1.45,marginBottom:"0.9rem"}}>
          What if the lines <em style={{color:pal.warmT}}>can't</em> cross?
        </div>

        <div style={{display:"flex",alignItems:"center",gap:"0.7rem",
          padding:"0.9rem 1rem",borderRadius:14,marginBottom:"0.9rem",
          background:dark?"rgba(200,96,42,0.06)":"rgba(200,96,42,0.03)",
          border:`1.5px solid ${pal.warm}33`,boxShadow:dark?"0 2px 12px rgba(0,0,0,0.22)":"0 2px 10px rgba(200,96,42,0.06)"}}>
          <svg width="22" height="56" viewBox="0 0 22 56" style={{flexShrink:0}}>
            <path d="M18 2 Q6 2 6 14 L6 23 Q6 28 2 28 Q6 28 6 33 L6 42 Q6 54 18 54"
              fill="none" stroke={pal.warm} strokeWidth="2.5" strokeLinecap="round"/>
          </svg>
          <div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.8rem",
              color:pal.warmT,fontWeight:700,marginBottom:"0.12rem",letterSpacing:"-0.01em"}}>(1) 3x + y = 5</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.8rem",
              color:pal.warmT,fontWeight:700,letterSpacing:"-0.01em"}}>(2) 6x + 2y = 7</div>
          </div>
        </div>

        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",color:pal.ink,
          fontWeight:700,marginBottom:"0.7rem",lineHeight:1.45}}>
          Look hard at equation (2). What is going on?
        </div>
        {/* Option (a) is the mistake the whole slide turns on, written out:
            the left sides ARE doubled and the right sides are not, and
            missing that difference is exactly how a reader concludes (2) is
            just (1) again. Distractors nobody with eyes would pick leave the
            question answered by elimination of nonsense rather than by
            looking at the numbers. */}
        {[
          {k:"a", label:"(2) is exactly 2 × (1), start to finish"},
          {k:"b", label:"The left side of (2) is 2 × the left side of (1), but the right side is not"},
          {k:"c", label:"Nothing in (2) lines up with (1)"},
        ].map(({k,label})=>(
          <motion.button key={k} whileHover={q0===null?{scale:1.015,y:-1,borderColor:pal.warm}:{}} whileTap={{scale:0.96}}
            onClick={()=>{
              if(k==="b"){
                q6Tries.current += 1
                record(slideId, { firstTry: q6Tries.current === 1, tries: q6Tries.current })
                playSound("discover"); setQ0("b")
                const msg = "Proportional left sides, but the constants do not follow the same factor. That is a contradiction."
                setQ0React({ ok:true, msg })
                later(()=>setPhase(1),1100)
              } else {
                q6Tries.current += 1
                playSound("wrong"); setQ0(k)
                const msg = randomVariant(SYSTEMS_WRONG_LINES, wrongRef)
                setQ0React({ ok:false, msg })
                later(()=>{ setQ0(null); setQ0React({ok:null,msg:""}) }, 900)
              }
            }}
            style={{display:"block",width:"100%",padding:"0.95rem 1.1rem",
              marginBottom:"0.45rem",borderRadius:11,textAlign:"left",
              fontSize:"1.12rem",cursor:"pointer",transition:"all 0.2s",
              border:`1.5px solid ${q0===k?(k==="b"?pal.sage:"#A32D2D"):pal.bdr}`,
              fontWeight:q0===k?700:500,
              background:q0===k?(k==="b"?"rgba(45,90,78,0.15)":"rgba(163,45,45,0.12)"):dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.03)",
              color:q0===k?(k==="b"?pal.sageT:"#A32D2D"):pal.ink}}>
            {label}
          </motion.button>
        ))}
        <StepReact dark={dark} ok={q0React.ok} reaction={q0React.msg}/>
      </motion.div>
    )}

    {/* Phase 1: formula + compute det */}
    {phase===1&&(
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}>
        <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.9rem",
          background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.06)",
          border:`1.5px solid ${pal.sage}`}}>
          {/* The finding first, at size, then why it means parallel, then the
              reason a detector is worth having. */}
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:800,
            color:pal.sageT,lineHeight:1.4,marginBottom:"0.45rem"}}>
            {/* The comparison happens AFTER the scaling. 3x + y and 6x + 2y
                are not the same left side, and 5 ≠ 7 is not by itself a
                contradiction, or every system with different constants would
                be one. */}
            Double the first one and they disagree.
          </div>
          <div style={{fontSize:"1.18rem",color:pal.ink,lineHeight:1.85}}>
            2 × (1) reads <b style={{color:pal.sageT}}>6x + 2y = 10</b>. That is (2)'s left side
            exactly, and (2) says that same quantity equals <b style={{color:pal.warmT}}>7</b>. One
            expression, two different values: no pair (x, y) can do that. The lines are parallel and
            never cross, and one number detects it before you try to solve anything.
          </div>
        </div>

        <motion.div initial={{scale:0.7,opacity:0}} animate={{scale:1,opacity:1}}
          transition={{type:"spring",stiffness:240,delay:0.15}}
          style={{textAlign:"center",marginBottom:"0.9rem"}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.55rem",
            color:pal.warmT,fontWeight:800,marginBottom:"0.3rem",letterSpacing:"-0.02em"}}>
            det = ad − bc
          </div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.02rem",color:pal.ink2,lineHeight:1.6}}>
            a,b are the coefficients of (1) · c,d are the coefficients of (2)
          </div>
        </motion.div>

        <div style={{padding:"0.95rem 1rem",borderRadius:12,marginBottom:"0.8rem",
          textAlign:"center",
          background:dark?"rgba(200,96,42,0.08)":"rgba(200,96,42,0.05)",
          border:`1px solid ${pal.warm}33`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.02rem",color:pal.ink2,
            marginBottom:"0.35rem"}}>
            a=3, b=1, c=6, d=2
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"2rem",fontWeight:800,
            color:pal.warmT,lineHeight:1.25,letterSpacing:"-0.015em"}}>
            det = 3×2 − 1×6
          </div>
        </div>

        <div style={{display:"flex",flexDirection:"column",gap:"0.8rem"}}>
          <MCQCard dark={dark} topic="Computing det" flavour="prove"
            bridge="Do not take my word for the system being broken. The number that proves it is two multiplications long."
            correctMsgRef={correctRef} wrongMsgRef={wrongRef}
            coachTip="The determinant is a difference of two products, not a sum of them, and both diagonals have to be multiplied out before either meets that minus sign."
            prompt={<>With <strong>a=3, b=1, c=6, d=2</strong>, the determinant is <strong>3×2 − 1×6</strong>. What does it come to?</>}
            options={["0","12","−6","16"]} correct={0}
            hint="Work the two diagonal products out separately and write them both down before you subtract anything."
            explanation={<>
              <ExFacts dark={dark} accent={pal.sand} items={[
                { term:"ad", does:"3×2 = 6", note:"the main diagonal" },
                { term:"bc", does:"1×6 = 6", note:"the other diagonal, identical" },
              ]}/>
              <div style={{marginTop:"0.7rem"}}>
                Both diagonals came to the same 6, so det = <strong>0</strong>. The matrix is singular:
                it has collapsed, and no unique solution exists. Two products, one subtraction, and
                nobody had to solve anything.
              </div>
            </>}
            takeaway={<>det = 0 is a verdict you can reach before solving anything. It costs two multiplications.</>}
            onDone={()=>setDetAnswered(true)}/>
          {detAnswered && <Next dark={dark} onClick={()=>setPhase(2)}/>}
        </div>
      </motion.div>
    )}

    {/* Phase 2: flatten one yourself. Both coefficients are free, so the
        reader moves them, watches det, and watches the parallelogram the two
        rows span until it has no area left. Two multiple-choice questions, "2
        × 2" and "2 × 3", asked straight after an instruction that has already
        said to double equation (1), would hold nothing to find, and a live
        det panel that lit up only once both were answered would confirm a
        number the reader had just been walked to. */}
    {phase===2&&(
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}>
        <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"1rem",
          background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.06)",
          border:`1.5px solid ${pal.sage}`}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.55rem",fontWeight:800,
            color:pal.sageT,lineHeight:1.4,marginBottom:"0.45rem"}}>
            Now break one yourself.
          </div>
          <div style={{fontSize:"1.18rem",color:pal.ink,lineHeight:1.85}}>
            (1) stays at <strong style={{color:pal.warmT}}>2x + 3y</strong>. The two coefficients
            of (2) are yours. Read each row as an arrow out of the origin and the two of them
            span a shape:{" "}
            <strong>find the settings that leave it with no area at all</strong>.
          </div>
        </div>

        <div className="sys-detgrid"
          style={{display:"grid",gap:"1rem",alignItems:"center",
          background:dark?"#0e0c08":"#faf7f2",
          border:`2px solid ${det_color}`,borderRadius:16,padding:"0.9rem 1rem",
          transition:"border-color 0.4s",marginBottom:"0.8rem"}}>

          <div className="sys-detfig">
          <svg viewBox="0 0 150 200" style={{width:"100%",height:"auto",display:"block"}}>
            <line x1={14} y1={182} x2={146} y2={182} stroke={pal.bdr} strokeWidth={1}/>
            <line x1={22} y1={190} x2={22} y2={8} stroke={pal.bdr} strokeWidth={1}/>
            <polygon
              points={`22,182 ${22+a*18},${182-b*18} ${22+(a+cVal)*18},${182-(b+dVal)*18} ${22+cVal*18},${182-dVal*18}`}
              fill={det_color} fillOpacity={0.28} stroke={det_color} strokeWidth={1.5}
              style={{transition:"fill 0.3s, stroke 0.3s"}}/>
            <line x1={22} y1={182} x2={22+cVal*18} y2={182-dVal*18}
              stroke={pal.sageT} strokeWidth={5} strokeLinecap="round"
              style={{transition:"x2 0.28s cubic-bezier(.2,.7,.3,1), y2 0.28s cubic-bezier(.2,.7,.3,1)"}}/>
            <circle cx={22+cVal*18} cy={182-dVal*18} r={5} fill={pal.sageT}
              style={{transition:"cx 0.28s cubic-bezier(.2,.7,.3,1), cy 0.28s cubic-bezier(.2,.7,.3,1)"}}/>
            <line x1={22} y1={182} x2={22+a*18} y2={182-b*18}
              stroke={pal.warm} strokeWidth={2.5} strokeLinecap="round"/>
            <circle cx={22+a*18} cy={182-b*18} r={4} fill={pal.warm}/>
            <text x={22+a*18-9} y={182-b*18-5} textAnchor="end" fontFamily="'DM Mono',monospace"
              fontSize="13" fontWeight="800" fill={pal.warmT}>(1)</text>
            <text x={22+cVal*18+10} y={182-dVal*18+16} fontFamily="'DM Mono',monospace"
              fontSize="13" fontWeight="800" fill={pal.sageT}
              style={{transition:"x 0.28s, y 0.28s"}}>(2)</text>
          </svg>
          </div>

          <div style={{minWidth:0}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.84rem",fontWeight:800,
              letterSpacing:"0.12em",textTransform:"uppercase",color:pal.ink2,marginBottom:"0.3rem"}}>
              row of (2)
            </div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",fontWeight:800,
              color:pal.sageT,lineHeight:1.2,marginBottom:"0.7rem",letterSpacing:"-0.01em"}}>
              {cVal}x + {dVal}y
            </div>

            {[{l:"x-coefficient",v:cVal,set:setCVal,mn:C_MIN,mx:C_MAX},
              {l:"y-coefficient",v:dVal,set:setDVal,mn:D_MIN,mx:D_MAX}].map(({l,v,set,mn,mx})=>(
              <div key={l} style={{marginBottom:"0.6rem"}}>
                <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",
                  fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:700,
                  color:pal.ink2,marginBottom:"0.3rem"}}>
                  <span>{l}</span>
                  <span style={{fontWeight:800,color:"#fff",background:pal.sage,borderRadius:7,
                    minWidth:28,textAlign:"center",padding:"0.1rem 0.45rem",fontSize:"1.05rem"}}>{v}</span>
                </div>
                <DragGauge value={v} min={mn} max={mx} step={1} color={pal.sage} dark={dark}
                  onChange={val=>set(val)}/>
              </div>
            ))}

            <div style={{borderTop:`1px dashed ${pal.bdr}`,paddingTop:"0.6rem",marginTop:"0.7rem"}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.05rem",fontWeight:700,
                color:pal.ink2,marginBottom:"0.2rem"}}>
                det = {a}×{dVal} − {b}×{cVal}
              </div>
              <div style={{display:"flex",alignItems:"baseline",gap:"0.6rem",flexWrap:"wrap"}}>
                <motion.span key={det_live}
                  initial={{scale:0.7,opacity:0}} animate={{scale:1,opacity:1}}
                  transition={{type:"spring",stiffness:260}}
                  style={{fontFamily:"'Fraunces',serif",fontSize:"2.5rem",fontWeight:800,
                    color:det_color,lineHeight:1}}>{det_live}</motion.span>
                <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:800,
                  letterSpacing:"0.06em",textTransform:"uppercase",color:det_color}}>
                  {det_live===0 ? "flat: no area left" : `area ${Math.abs(det_live)}`}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* The one thing the dials cannot change, said where it is felt. */}
        <div style={{fontSize:"1.15rem",color:pal.ink2,lineHeight:1.7,marginBottom:"0.9rem"}}>
          Notice what is missing from that formula: neither right-hand side appears in it.
          det is a statement about the two <b style={{color:pal.ink}}>left</b> sides and nothing
          else.
        </div>

        {flat&&(
          <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}>
            <div style={{borderRadius:14,padding:"1rem 1.1rem",marginBottom:"0.8rem",
              border:`2px solid ${pal.sand}`,background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:800,
                color:pal.ink,lineHeight:1.35,marginBottom:"0.5rem",letterSpacing:"-0.015em"}}>
                You flattened it, and there was only one way to.
              </div>
              <div style={{fontSize:"1.18rem",color:pal.ink,lineHeight:1.8}}>
                Every setting that killed the area put the second row at the{" "}
                <b style={{color:pal.sandT}}>same 2 : 3 ratio</b> as the first, which is what it
                takes for the second arrow to lie along the first. Any other pair of numbers
                points somewhere else, and two arrows pointing somewhere else always enclose
                something.
              </div>
            </div>
            <Next dark={dark} onClick={()=>setPhase(3)}/>
          </motion.div>
        )}
      </motion.div>
    )}

    {/* Phase 3: the reveal, on the det = 0 the reader built. */}
    {phase>=3&&(
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}>
        <div style={{padding:"0.9rem 1rem",borderRadius:14,marginBottom:"0.9rem",
          background:dark?"rgba(163,45,45,0.1)":"rgba(163,45,45,0.06)",
          border:`2px solid #A32D2D`}}>
          <motion.div initial={{scale:0.7,opacity:0}} animate={{scale:1,opacity:1}}
            transition={{type:"spring",stiffness:240}}
            style={{fontFamily:"'Fraunces',serif",fontSize:"2rem",
              color:"#A32D2D",fontWeight:700,marginBottom:"0.5rem",textAlign:"center"}}>
            det = 0
          </motion.div>
          <div style={{display:"flex",alignItems:"center",gap:"0.6rem",
            padding:"0.7rem 0.9rem",borderRadius:10,marginBottom:"0.8rem",
            background:dark?"rgba(163,45,45,0.12)":"rgba(163,45,45,0.07)"}}>
            <svg width="18" height="46" viewBox="0 0 18 46" style={{flexShrink:0}}>
              <path d="M15 2 Q5 2 5 11 L5 19 Q5 23 2 23 Q5 23 5 27 L5 35 Q5 44 15 44"
                fill="none" stroke="#A32D2D" strokeWidth="2" strokeLinecap="round"/>
            </svg>
            <div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.6rem",
                color:"#A32D2D",fontWeight:700,marginBottom:"0.12rem"}}>2x + 3y = 5</div>{/* (1), fixed */}
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.6rem",
                color:"#A32D2D",fontWeight:700}}>{fc}x + {fd}y = {fRhs}</div>
            </div>
          </div>
          {/* The chips stay and each lesson gets its own block at its own
              weight: what was built, what ad − bc = 0 means, and the
              preflight habit are three separate lessons and do not belong in
              one paragraph behind a chip list. */}
          <div style={{display:"flex",flexDirection:"column",gap:"0.35rem",marginBottom:"0.75rem"}}>
            <div style={{padding:"0.5rem 0.85rem",borderRadius:8,fontFamily:"'DM Mono',monospace",
              fontSize:"1.02rem",color:pal.sageT,fontWeight:800,
              background:dark?"rgba(45,90,78,0.15)":"rgba(45,90,78,0.08)",
              border:`1.5px solid ${pal.sage}44`}}>(1) same equation</div>
            <div style={{padding:"0.5rem 0.85rem",borderRadius:8,fontFamily:"'DM Mono',monospace",
              fontSize:"1.02rem",color:pal.sageT,fontWeight:800,
              background:dark?"rgba(45,90,78,0.15)":"rgba(45,90,78,0.08)",
              border:`1.5px solid ${pal.sage}44`}}>(2) = {fk} × (1) → same line</div>
            <div style={{padding:"0.5rem 0.85rem",borderRadius:8,fontSize:"1.05rem",
              color:"#7b5ea7",fontWeight:800,
              background:dark?"rgba(123,94,167,0.15)":"rgba(123,94,167,0.08)",
              border:"1.5px solid #7b5ea7"}}>∞ solutions: every point on the line</div>
          </div>
          <div style={{fontSize:"1.18rem",color:pal.ink,lineHeight:1.85,marginBottom:"0.7rem"}}>
            You built it. {fk===1
              ? <>(2) came out as <strong>the very same equation written twice</strong>, </>
              : <>(2) came out as exactly <strong>{fk}×(1)</strong>, </>}so both describe the{" "}
            <strong>same line</strong>, and every point on it is a solution. Had the right sides
            disagreed, there would have been none.
          </div>
          <div style={{padding:"0.75rem 0.95rem",borderRadius:10,marginBottom:"0.7rem",
            background:dark?"rgba(163,45,45,0.14)":"rgba(163,45,45,0.07)",
            border:"1.5px solid #A32D2D"}}>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:800,
              color:"#A32D2D",lineHeight:1.35,marginBottom:"0.25rem"}}>
              ad − bc = 0 means the rows are proportional.
            </div>
            <div style={{fontSize:"1.15rem",color:pal.ink,lineHeight:1.75}}>
              The lines can't cross at a single point.
            </div>
          </div>
          <div style={{padding:"0.75rem 0.95rem",borderRadius:10,
            background:dark?`${pal.warm}18`:`${pal.warm}0c`,
            border:`1.5px solid ${pal.warm}`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.92rem",fontWeight:800,
              letterSpacing:"0.1em",textTransform:"uppercase",color:pal.warmT,marginBottom:"0.3rem"}}>
              Preflight check
            </div>
            <div style={{fontSize:"1.15rem",color:pal.ink,lineHeight:1.75}}>
              Work out det first. Non-zero, carry on. Zero, stop: there is no unique solution.
            </div>
          </div>
        </div>

        <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}} transition={{delay:0.2}}
          style={{padding:"0.85rem 1rem",borderRadius:12,marginBottom:"0.9rem",
          background:dark?"rgba(45,90,78,0.08)":"rgba(45,90,78,0.05)",
          border:`1px solid ${pal.sage}33`}}>
          {/* The algebra IS the answer to the question, so the question is
              the heading and the cancellation line is set at hero size
              instead of being buried mid-sentence. */}
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.45rem",fontWeight:800,
            color:pal.sageT,lineHeight:1.4,marginBottom:"0.5rem"}}>
            Why does it always land on exactly zero?
          </div>
          <div style={{fontSize:"1.15rem",color:pal.ink,lineHeight:1.8,marginBottom:"0.6rem"}}>
            You made (2) by scaling (1) by k={fk}, so c=k·a={fc} and d=k·b={fd}. Every other
            setting that flattened it is the same statement with a different k.
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.85rem",fontWeight:800,
            color:pal.ink,textAlign:"center",lineHeight:1.35,letterSpacing:"-0.015em",
            marginBottom:"0.6rem"}}>
            ad − bc = a(k·b) − b(k·a) = <span style={{color:pal.sageT}}>0</span>
          </div>
          <div style={{fontSize:"1.15rem",color:pal.ink,lineHeight:1.8}}>
            The same product, twice, with opposite signs. Any k, any a, any b: proportional rows
            zero the determinant every single time. You did not get lucky. You built it.
          </div>
        </motion.div>

        {/* Proving that proportional rows give ad − bc = 0 answers "does it
            work" but never "why THAT combination and not some other". The
            answer school skips: ad − bc is the signed area of the
            parallelogram the two coefficient rows span, so a zero determinant
            is a flattened parallelogram, and a machine that flattens the
            plane cannot be run backwards. It ties straight back to the matrix
            slide's "A is a machine that moves points" and makes the det = 0
            rule a picture rather than a formula. Both numbers drawn below
            check out: (3,1),(1,2) gives 3·2 − 1·1 = 5, and (2,3),(4,6) gives
            2·6 − 3·4 = 0. */}
        <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}
          style={{borderRadius:16,padding:"1.1rem 1.2rem",marginBottom:"1rem",
            border:`2px solid ${pal.sand}`,background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",fontWeight:800,
            letterSpacing:"0.1em",textTransform:"uppercase",color:pal.sandT,marginBottom:"0.5rem"}}>
            Why that combination and no other
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.6rem",fontWeight:800,
            color:pal.ink,lineHeight:1.35,letterSpacing:"-0.015em",marginBottom:"0.85rem"}}>
            ad − bc is an <span style={{color:pal.sandT}}>area</span>.
          </div>
          <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.8,marginBottom:"0.9rem"}}>
            Read each row of A as an arrow from the origin: <b style={{color:pal.warmT}}>(a, b)</b>{" "}
            and <b style={{color:pal.sageT}}>(c, d)</b>. Two arrows span a parallelogram, and{" "}
            <b style={{color:pal.sandT}}>ad − bc is exactly its area</b>, sign included.
          </div>
          <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(215px,1fr))",gap:"0.7rem"}}>
            {[
              { title:"det = 5", sub:"rows (3, 1) and (1, 2)", col:pal.sage,
                note:<>The arrows point different ways, so they enclose <b style={{color:pal.sageT}}>real area</b>. Nothing is lost, and the machine can be run backwards.</>,
                pts:"20,100 86,78 108,34 42,56",
                arrows:[[86,78,pal.warm],[42,56,pal.sage]], flat:false },
              { title:"det = 0", sub:"rows (2, 3) and (4, 6)", col:"#A32D2D",
                note:<>One arrow lies along the other, so the parallelogram is <b style={{color:"#A32D2D"}}>squashed flat</b>. Two dimensions went in, one came out, and there is no way back.</>,
                pts:"20,100 50,55 80,10 50,55",
                arrows:[[50,55,pal.warm],[80,10,pal.sage]], flat:true },
            // `flat` is destructured below, and the shorter arrow is drawn
            // last on the flat card. The two rows are collinear there, so
            // painting the long sage arrow over the short warm one leaves a
            // single arrow on the card and "one arrow lies along the other"
            // nothing to point at; drawn in this order both are on screen,
            // one lying inside the other, which IS the collapse.
            ].map(({title,sub,col,note,pts,arrows,flat},i)=>(
              <div key={i} style={{borderRadius:13,padding:"0.85rem 0.9rem",
                border:`2px solid ${col}`,background:dark?`${col}12`:`${col}08`}}>
                <svg viewBox="0 0 130 115" style={{width:"100%",height:"auto",display:"block",
                  marginBottom:"0.5rem"}}>
                  <line x1={20} y1={100} x2={126} y2={100} stroke={pal.bdr} strokeWidth={1}/>
                  <line x1={20} y1={100} x2={20} y2={4} stroke={pal.bdr} strokeWidth={1}/>
                  <polygon points={pts} fill={col} fillOpacity={0.3} stroke={col} strokeWidth={1.5}/>
                  {(flat ? [...arrows].reverse() : arrows).map(([ax,ay,ac],j)=>(
                    <g key={j}>
                      <line x1={20} y1={100} x2={ax} y2={ay} stroke={ac}
                        strokeWidth={flat&&j===1?4.5:3} strokeLinecap="round"/>
                      <circle cx={ax} cy={ay} r={4} fill={ac}/>
                    </g>
                  ))}
                </svg>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.55rem",fontWeight:800,
                  color:col,lineHeight:1.2}}>{title}</div>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.02rem",
                  color:pal.ink2,marginBottom:"0.35rem"}}>{sub}</div>
                <div style={{fontSize:"1.15rem",color:pal.ink,lineHeight:1.6}}>{note}</div>
              </div>
            ))}
          </div>
          <div style={{marginTop:"0.9rem",fontSize:"1.2rem",color:pal.ink,lineHeight:1.8}}>
            That is the honest meaning of "singular". The machine from the matrix slide crushes
            the whole plane onto a single line, so countless different inputs arrive at the same
            output, and <b style={{color:pal.sandT}}>no rule could ever send them back</b>. Not
            hard to invert. Impossible.
          </div>
          <div style={{marginTop:"0.6rem",fontSize:"1.18rem",color:pal.ink2,lineHeight:1.75}}>
            It also explains why the number is signed: swap the two rows and the parallelogram is
            traced the other way round, so the area comes out negative. Only whether it is zero
            ever decides solvability.
          </div>
        </motion.div>

        <SlideVerdict dark={dark} accent={pal.sage}/>
        <LevelBadge dark={dark} label="det ≠ 0 → unique solution · det = 0 → singular"/>
        <Next dark={dark} onClick={next}/>
      </motion.div>
    )}
  </>
}


// Slide7's frame deals two matrices in turn, A and the same matrix with one
// entry changed, and each deal takes a call before it runs: the picture stays
// blank until the call is locked, and the reveal answers the OPTION that was
// picked, not the question in general. The two claims the slide exists to
// make, that one A⁻¹ serves every point and that a singular matrix leaves
// nothing to send back, would otherwise arrive as announcements, and prose
// stating both of them above the button would turn the button into a
// confirmation of reading.
const S7_CALLS = [
  { eyebrow:"Call it before it runs",
    prompt:"A moves your dot somewhere, then A⁻¹ acts on wherever it landed. Which dots does A⁻¹ bring home?",
    correctIdx:2,
    options:[
      { text:"This one. A⁻¹ was worked out for this dot; a different x, y would need its own undo.",
        verdict:"Your x and y never enter the formula for A⁻¹ at all; only A's four entries do. It cannot be tuned to a dot it has never been shown, and that is precisely why one A⁻¹ covers the whole plane. Move the gauges and watch it keep landing." },
      { text:"Every dot except the origin. Nothing comes back from zero.",
        verdict:"That is 1/0 borrowed where it does not apply. A sends (0,0) to (0,0) and destroys nothing on the way, so there is nothing to recover: A⁻¹ hands the origin back like every other dot. Set both gauges to 0 and watch." },
      { text:"Every dot on the plane, all of them by this same A⁻¹.",
        verdict:"Your call, and it holds for a reason worth naming: A⁻¹ was computed from A's four entries alone, so it knows nothing about which dot it is undoing. Move the gauges and watch: the green ring keeps landing on the orange dot." },
    ] },
  { eyebrow:"Second call, on the broken one",
    prompt:"A could be undone because nothing about your dot was lost on the way. S loses something. Say what: which other dot does S drop onto the same gold dot as yours?",
    correctIdx:1,
    options:[
      { text:"The dot straight opposite, (−x, −y).",
        verdict:"S sends (−x, −y) to the negative of where it sends your dot, so the two of them land at opposite ends of the line rather than on top of each other. Symmetry about the origin is not what S destroys." },
      { text:"Two left and two up, (x − 2, y + 2).",
        verdict:"That is it, and the reason is written in S: both of its rows read x + y and nothing else. Two left and two up leaves that sum untouched, so a whole diagonal of dots hands S the same number and arrives at the same gold dot." },
      { text:"Two right and two up, (x + 2, y + 2).",
        verdict:"That move adds 4 to x + y, and x + y is the only quantity S passes on, so it lands somewhere else along the line. What S loses is every difference the sum cannot see, and that move is not one of them." },
    ] },
]

// The call block itself: a claim panel that stays inert until one option is
// picked, then hands the commit button over. Same option hues and letter
// chips as the module's other question panels, so a call reads as a question
// rather than as a settings row.
function CallBlock({ dark, accent, eyebrow, prompt, options, picked, correctIdx, locked, onPick, onCommit }) {
  const pal = P(dark)
  const col = accent || pal.warm
  return (
    <div style={{borderRadius:16,border:`2px solid ${col}`,padding:"1rem 1.1rem 1.1rem",
      marginBottom:"0.8rem",background:dark?`${col}12`:`${col}08`}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.86rem",fontWeight:800,
        letterSpacing:"0.12em",textTransform:"uppercase",color:col,marginBottom:"0.45rem"}}>
        {eyebrow}
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.42rem",fontWeight:700,
        color:pal.ink,lineHeight:1.45,marginBottom:"0.85rem",letterSpacing:"-0.01em"}}>
        {prompt}
      </div>
      <div style={{display:"grid",gap:"0.55rem"}}>
        {options.map((o,i)=>{
          const hue = OPT_HUES(dark)[i%4]
          const sel = picked===i
          const right = i===correctIdx
          let brd = sel?col:`${hue}55`
          let bg = sel?(dark?`${col}22`:`${col}14`):(dark?"rgba(255,255,255,0.03)":"#fff")
          let txt = pal.ink
          if(locked && sel){
            brd = right?pal.sage:"#A32D2D"
            bg = right?(dark?"rgba(45,90,78,0.22)":"rgba(45,90,78,0.1)"):(dark?"rgba(163,45,45,0.2)":"rgba(163,45,45,0.08)")
            txt = right?pal.sageT:"#A32D2D"
          }
          return (
            <motion.button key={i} whileHover={locked?{}:{y:-2}} whileTap={locked?{}:{scale:0.98}}
              onClick={()=>{ if(!locked) onPick(i) }}
              style={{display:"flex",alignItems:"center",gap:"0.75rem",width:"100%",textAlign:"left",
                padding:"0.8rem 0.9rem",borderRadius:13,border:`2px solid ${brd}`,background:bg,
                color:txt,fontFamily:"inherit",fontSize:"1.12rem",fontWeight:sel?700:500,
                lineHeight:1.45,cursor:locked?"default":"pointer",transition:"all 0.18s",
                opacity:locked&&!sel?0.5:1}}>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",width:32,height:32,
                flexShrink:0,fontWeight:800,display:"flex",alignItems:"center",justifyContent:"center",
                borderRadius:11,border:`1.5px solid ${locked&&sel?brd:`${hue}80`}`,
                background:locked&&sel?brd:`${hue}1f`,color:locked&&sel?"#fff":hue}}>
                {locked&&sel?(right?"✓":"✗"):String.fromCharCode(65+i)}
              </span>
              <span style={{minWidth:0}}>{o.text}</span>
            </motion.button>
          )
        })}
      </div>
      {!locked && (
        <motion.button whileHover={picked===null?{}:{y:-2,boxShadow:`0 6px 20px ${col}55`}}
          whileTap={picked===null?{}:{scale:0.97}}
          onClick={()=>{ if(picked!==null) onCommit() }}
          style={{width:"100%",marginTop:"0.85rem",padding:"0.8rem",borderRadius:12,border:"none",
            background:picked===null?(dark?"#2a2620":"#ddd5c8"):col,
            color:picked===null?pal.ink2:"#fff",fontSize:"1rem",fontWeight:800,
            cursor:picked===null?"default":"pointer",transition:"background 0.2s"}}>
          {picked===null?"Pick one first":"Lock the call in →"}
        </motion.button>
      )}
    </div>
  )
}

function Slide7({next, dark}) {
  const slideId = useContext(SlideCtx)
  const later = useTimers()   // deferred UI steps, cleared on unmount
  const pal = P(dark)
  const [phase, setPhase] = useState(0)
  // 0=analogy 1=the frame 2=when it exists 3=done
  const [dragX, setDragX] = useState(2)
  const [dragY, setDragY] = useState(1)
  // One call per dealt matrix. `deal` is which matrix is loaded (0 = A, 1 =
  // the singular S), `picks` the option claimed for each, `locked` whether
  // that claim has been committed. The frame draws nothing beyond the orange
  // dot until the call for the loaded matrix is locked.
  const [deal, setDeal] = useState(0)
  const [picks, setPicks] = useState([null,null])
  const [locked, setLocked] = useState([false,false])
  const [mcqAns, setMcqAns] = useState(null)
  const [reaction, setReaction] = useState({ ok:null, msg:"" })
  // Only wrongRef is used here: the correct-path line on this slide is
  // hand-written rather than rolled from the shared pool.
  const wrongRef = useRef(-1)

  // The module writes "#A32D2D" for red in both themes, which is fine on a
  // page background but not on this frame: the playground card is #0e0c08 in
  // dark, darker than anything else the red normally sits on, and the
  // singular deal puts red at heading size right on it. One lifted variant,
  // built the way OPT_HUES and the palette's own `T` colours are built, is
  // used for the red TEXT introduced here. Borders and tints keep the
  // module's #A32D2D.
  const redT = dark?"#c9564e":"#A32D2D"

  const call = S7_CALLS[deal]
  const pick = picks[deal]
  const shown = locked[deal]
  const callOk = pick === call.correctIdx

  // Deal 0: A = [[2,1],[1,1]], A⁻¹ = [[1,−1],[−1,2]], det = 1. Deal 1: S =
  // [[1,1],[1,1]], det = 0, which is A with its 2 turned into a 1. Both
  // matrices share the second row, so only the first coordinate of b changes.
  const SING = deal===1
  const bx = SING ? dragX + dragY : 2*dragX + dragY
  const by = dragX + dragY
  // A⁻¹b: [1*bx-1*by, -1*bx+2*by] = [bx-by, -bx+2by] = [dragX, dragY] ✓
  const rx = bx - by
  const ry = -bx + 2*by
  // S reads x + y and nothing else, so (x−2, y+2) is dropped on the same
  // point. Both coordinates stay inside the frame for every gauge setting:
  // x−2 is in [−4,0] and y+2 is in [0,4], against a frame that holds |x| ≤
  // 6.6 and |y| ≤ 4.6.
  const tx = dragX - 2
  const ty = dragY + 2

  // The gauges are clamped to a range b cannot escape from. Over −3 to 4 the
  // pair b = (2x + y, x + y) reaches (12, 8) while this frame shows only |x|
  // ≤ 7 and |y| ≤ 4, so the gold b dot and its label spend much of the slider
  // range outside the viewBox, which breaks the one thing the playground is
  // for: watching A move a point and A⁻¹ bring it back. The frame is taller
  // for the same reason.
  const W=280, H=200, cx=W/2, cy=H/2, sc=20
  function svgX(v){ return cx+v*sc }
  function svgY(v){ return cy-v*sc }

  useEffect(()=>{
    if(phase===0) return piPresence("reading", 4000)
    if(phase===1) return piPresence("exploring", 6000)
    if(phase===2) return piPresence("thinking_aloud", 4000)
    return ()=>piSilence()
  },[phase])

  // The commit. No side effect inside the updaters: the sound and the coach
  // line fire from here, the updaters only copy and set.
  function lockCall() {
    if(pick===null || locked[deal]) return
    const right = pick===call.correctIdx
    // A call is committed once and cannot be retried, so first try is simply
    // whether the call was right.
    record(slideId, { firstTry: right, tries: 1 })
    playSound(right?"discover":"wrong")
    setLocked(l=>{ const n=[...l]; n[deal]=true; return n })
    coachSay(right?"correct":"thinking",
      right ? "Called it. Now move the gauges and make it prove itself."
            : "Not what happens. Read what did, then move the gauges.")
  }

  const s7Tries = useRef(0)
  function pickMcq(i) {
    if(mcqAns!==null) return
    setMcqAns(i)
    const right = i===1
    playSound(right?"discover":"wrong")
    s7Tries.current += 1
    if(right){
      record(slideId, { firstTry: s7Tries.current === 1, tries: s7Tries.current })
      const msg = "det=0 collapses space onto a line, so there's no way back."
      setReaction({ ok:true, msg })
      setPhase(3)
    }
    else{
      const msg = randomVariant(SYSTEMS_WRONG_LINES, wrongRef)
      setReaction({ ok:false, msg })
      later(()=>{ setMcqAns(null); setReaction({ok:null,msg:""}) },900)
    }
  }

  return <>
    {/* One sentence, and it is the idea rather than the instructions, which
        the controls below carry themselves. */}
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:"You can't divide by a matrix, but you can build something that undoes it." },
    ]}/>
    <motion.div initial={{opacity:0,y:-8}} animate={{opacity:1,y:0}}>
      <SectionTitle dark={dark} accent={pal.warm} eyebrow="The inverse matrix">You can't divide by a matrix. But you can undo it.</SectionTitle>
    </motion.div>

    {phase===0&&(
      <motion.div initial={{opacity:0,x:-16}} animate={{opacity:1,x:0}}>
        <div style={{marginBottom:"0.9rem"}}>
          <div style={{display:"flex",justifyContent:"center",alignItems:"center",
            gap:"1.5rem",marginBottom:"0.9rem",flexWrap:"wrap"}}>
            {/* The parallel between dividing by 3 and applying A⁻¹ is the
                whole analogy, so it reads at hero size. */}
            {[["3x = 6","÷3","x = 2"],["Ax = b","·A⁻¹","x = A⁻¹b"]].map(([left,op,right],i)=>(
              <div key={i} style={{display:"flex",alignItems:"center",gap:"0.5rem"}}>
                <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.6rem",fontWeight:700,color:pal.ink}}>{left}</span>
                <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.1rem",
                  color:pal.warmT,fontWeight:800,padding:"0.2rem 0.6rem",
                  background:dark?"rgba(200,96,42,0.15)":"rgba(200,96,42,0.08)",
                  borderRadius:7}}>{op}</span>
                <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.6rem",
                  color:i===1?pal.sageT:pal.ink,fontWeight:i===1?800:700}}>{right}</span>
              </div>
            ))}
          </div>
          {/* What A⁻¹ IS stays here; what it manages to do is left to be
              claimed and then watched. Stating "A does something to a point,
              A⁻¹ completely undoes it" here would turn the first call below
              into a check on reading. */}
          <div style={{padding:"0.9rem 1rem",borderRadius:10,
            background:dark?"rgba(45,90,78,0.08)":"rgba(45,90,78,0.05)",
            border:`1px solid ${pal.sage}33`}}>
            <div style={{fontSize:"1.18rem",color:pal.ink,lineHeight:1.85,marginBottom:"0.65rem"}}>
              If 3x = 6 you divide both sides by 3 and out comes x = 2. Matrices have no
              division. There is nothing to divide by.
            </div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.45rem",fontWeight:800,
              color:pal.warmT,lineHeight:1.4}}>
              So somebody built A⁻¹, a matrix whose entire job is to send back whatever A moved.
            </div>
          </div>
        </div>
        <motion.button whileHover={{y:-2,boxShadow:`0 6px 22px ${pal.warm}66`}} whileTap={{scale:0.97}} onClick={()=>{setPhase(1);coachSay("idle","Put the dot wherever you like. Then tell me what you think that job amounts to, before I run it.")}}
          style={{width:"100%",padding:"0.8rem",background:pal.warm,border:"none",
            borderRadius:12,color:"#fff",fontSize:"1rem",fontWeight:700,cursor:"pointer",
            boxShadow:`0 4px 16px ${pal.warm}44`}}>
          Put that job to the test →
        </motion.button>
      </motion.div>
    )}

    {phase>=1&&(
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}>
        {/* Deal 0's result has to survive the swap to deal 1, or the second
            half of the slide argues against something no longer on the page.
            One strip, carried forward. */}
        {SING&&(
          <div style={{display:"flex",alignItems:"center",gap:"0.6rem",marginBottom:"0.7rem",
            padding:"0.55rem 0.9rem",borderRadius:11,
            background:dark?"rgba(45,90,78,0.12)":"rgba(45,90,78,0.07)",
            border:`1.5px solid ${pal.sage}`}}>
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.8rem",fontWeight:800,
              letterSpacing:"0.1em",textTransform:"uppercase",color:pal.sageT,flexShrink:0}}>Settled</span>
            <span style={{fontSize:"1.08rem",color:pal.ink,lineHeight:1.55}}>
              One A⁻¹ walked every dot you tried back home. A·A⁻¹ = I.
            </span>
          </div>
        )}

        <div style={{background:dark?"#0e0c08":"#f5f0e8",borderRadius:14,
          border:`1.5px solid ${SING?"#A32D2D":pal.bdr}`,padding:"0.6rem",marginBottom:"0.8rem"}}>
          {/* Which matrix is loaded is the first thing on the frame, because
              the second deal IS the first one with one entry changed and that
              entry has to be visible for the change to mean anything. */}
          <div style={{display:"flex",alignItems:"center",justifyContent:"center",
            gap:"0.6rem",flexWrap:"wrap",padding:"0.25rem 0 0.5rem"}}>
            <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:800,
              color:SING?redT:pal.warmT}}>{SING?"S":"A"} =</span>
            <span style={{display:"inline-flex",alignItems:"center",gap:"0.3rem"}}>
              <span style={{fontFamily:"'Fraunces',serif",fontSize:"2.1rem",fontWeight:300,
                lineHeight:0.9,color:SING?redT:pal.warmT}}>[</span>
              <span style={{display:"grid",gridTemplateColumns:"auto auto",gap:"0 0.6rem",
                fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:800,
                textAlign:"center",color:pal.ink}}>
                <span style={{color:SING?redT:pal.warmT}}>{SING?1:2}</span><span>1</span>
                <span>1</span><span>1</span>
              </span>
              <span style={{fontFamily:"'Fraunces',serif",fontSize:"2.1rem",fontWeight:300,
                lineHeight:0.9,color:SING?redT:pal.warmT}}>]</span>
            </span>
            {SING&&(
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.86rem",fontWeight:800,
                letterSpacing:"0.06em",textTransform:"uppercase",color:redT,
                border:`1.5px solid ${redT}`,borderRadius:20,padding:"0.22rem 0.6rem"}}>
                the 2 became a 1
              </span>
            )}
          </div>
          <svg viewBox={`0 0 ${W} ${H}`} width="100%">
            <line x1={8} y1={cy} x2={W-8} y2={cy}
              stroke={dark?"#3a3028":"#c8c0b4"} strokeWidth={1.5}/>
            <line x1={cx} y1={8} x2={cx} y2={H-8}
              stroke={dark?"#3a3028":"#c8c0b4"} strokeWidth={1.5}/>
            {/* SVG floors outside the protected inverse-marker block below:
                axis numbers at 12px and the live x coordinates at 14px. */}
            {[-4,-3,-2,-1,1,2,3,4].map(v=>(
              <text key={v} x={svgX(v)} y={cy+15} fontSize={12} textAnchor="middle"
                fontFamily="DM Mono" fill={dark?"#5a5048":"#888070"}>{v}</text>
            ))}
            {/* Every S-image lands on y = x, so the line is drawn under the
                dots: it is the thing the whole plane is being pressed onto,
                not an annotation on top of it. Endpoints ±4.6 are the frame
                edges, (48,192) to (232,8). */}
            {shown&&SING&&(
              <line x1={svgX(-4.6)} y1={svgY(-4.6)} x2={svgX(4.6)} y2={svgY(4.6)}
                stroke={pal.sand} strokeWidth={2} strokeDasharray="2,4" opacity={0.5}/>
            )}
            {/* x vector */}
            <circle cx={svgX(dragX)} cy={svgY(dragY)} r={11}
              fill={pal.warm} stroke={dark?"#0e0c08":"#f5f0e8"} strokeWidth={2}
              style={{filter:`drop-shadow(0 2px 6px ${pal.warm}88)`}}/>
            <text x={svgX(dragX)+14} y={svgY(dragY)+5} fontSize={14}
              fontFamily="DM Mono" fill={pal.warm} fontWeight="bold">
              x=({dragX},{dragY})
            </text>
            {/* Ax = b vector, drawn only once the call for this matrix is
                locked, so the picture never answers a question still
                open. */}
            {shown&&<>
              <line x1={svgX(dragX)} y1={svgY(dragY)} x2={svgX(bx)} y2={svgY(by)}
                stroke={pal.sand} strokeWidth={1.5} strokeDasharray="5,3"/>
              <circle cx={svgX(bx)} cy={svgY(by)} r={11}
                fill={pal.sand} stroke={dark?"#0e0c08":"#f5f0e8"} strokeWidth={2}
                style={{filter:`drop-shadow(0 2px 6px ${pal.sand}88)`}}/>
              {/* This label sits ABOVE or BELOW its dot, whichever side of
                  the frame it is on, centred and clamped 40px off each edge,
                  which clears the x label, always to the RIGHT of its dot, by
                  construction. It is suppressed at the origin, the one
                  setting where b sits on x and the two labels would be
                  printed over each other. At 9px, below the 12px floor the
                  rest of the module keeps, and pinned to the right of the
                  gold dot, it was thrown clean off the frame wherever b = (2x
                  + y, x + y) reached (6, 4) at the top of the gauges, and
                  running rightwards it crossed the orange dot, which S puts
                  much closer to b. */}
              {(bx!==dragX||by!==dragY)&&(
                <text x={Math.max(40,Math.min(W-40,svgX(bx)))}
                  y={svgY(by)>cy?svgY(by)-17:svgY(by)+23} fontSize={12} textAnchor="middle"
                  fontFamily="DM Mono" fill={pal.sand} fontWeight="bold">
                  b=({bx},{by})
                </text>
              )}
              {!SING&&<>
                {/* A⁻¹ lands exactly back on x, so instead of a second
                    filled dot sitting on top of the warm one, which would
                    hide it and crowd its label, this is an expanding ring
                    around the same point plus a label chip offset well
                    clear, below it. */}
                <motion.line initial={{opacity:0}} animate={{opacity:1}} transition={{delay:0.4}}
                  x1={svgX(bx)} y1={svgY(by)} x2={svgX(rx)} y2={svgY(ry)}
                  stroke={pal.sage} strokeWidth={1.5} strokeDasharray="5,3"/>
                <motion.circle r={0} initial={{r:0,opacity:0.9}} animate={{r:18,opacity:0}}
                  transition={{delay:0.5,duration:0.8,ease:"easeOut"}}
                  cx={svgX(rx)} cy={svgY(ry)}
                  fill="none" stroke={pal.sage} strokeWidth={2.5}/>
                <motion.circle initial={{scale:0}} animate={{scale:1}} transition={{delay:0.5,type:"spring"}}
                  cx={svgX(rx)} cy={svgY(ry)} r={11}
                  fill="none" stroke={pal.sage} strokeWidth={3}/>
                <motion.g initial={{opacity:0}} animate={{opacity:1}} transition={{delay:0.6}}>
                  <rect x={svgX(rx)-48} y={svgY(ry)>H-50?svgY(ry)-36:svgY(ry)+16} width={96} height={20} rx={5}
                    fill={dark?"#0e0c08":"#f5f0e8"} stroke={pal.sage} strokeWidth={1}/>
                  <text x={svgX(rx)} y={svgY(ry)>H-50?svgY(ry)-22:svgY(ry)+30} fontSize={12} textAnchor="middle"
                    fontFamily="DM Mono" fill={pal.sage} fontWeight="bold">
                    A⁻¹b=({rx},{ry})
                  </text>
                </motion.g>
              </>}
              {/* The singular reveal: a SECOND starting dot, arriving at the
                  gold dot the reader's own dot arrived at. The twin's
                  coordinates stay out of the SVG and go in the readout below,
                  so the frame only ever carries a two-character tag. */}
              {SING&&<>
                {(tx!==bx||ty!==by)&&(
                  <motion.line initial={{opacity:0}} animate={{opacity:1}} transition={{delay:0.45}}
                    x1={svgX(tx)} y1={svgY(ty)} x2={svgX(bx)} y2={svgY(by)}
                    stroke={pal.sand} strokeWidth={1.5} strokeDasharray="5,3"/>
                )}
                <motion.circle initial={{scale:0}} animate={{scale:1}} transition={{delay:0.45,type:"spring"}}
                  cx={svgX(tx)} cy={svgY(ty)} r={10}
                  fill="none" stroke={pal.warm} strokeWidth={3} strokeDasharray="4,3"/>
                <motion.text initial={{opacity:0}} animate={{opacity:1}} transition={{delay:0.6}}
                  x={svgX(tx)-16} y={svgY(ty)+5} fontSize={14} textAnchor="end"
                  fontFamily="DM Mono" fill={pal.warm} fontWeight="bold">x′</motion.text>
              </>}
            </>}
          </svg>

          {/* Drag gauges for x and y. The whole picture is a function of
              x and y, so moving them recomputes it rather than wiping the
              reveal, which would fight the one instruction the reveal
              gives. */}
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"0.7rem",
            padding:"0.3rem 0.3rem 0"}}>
            {[{l:"x",v:dragX,set:setDragX},{l:"y",v:dragY,set:setDragY}].map(({l,v,set})=>(
              <div key={l}>
                <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",
                  fontFamily:"'DM Mono',monospace",fontSize:"1.05rem",fontWeight:700,
                  color:pal.warmT,marginBottom:"0.35rem"}}>
                  <span>{l} =</span>
                  <span style={{fontWeight:800,color:"#fff",background:pal.warm,borderRadius:7,
                    minWidth:30,textAlign:"center",padding:"0.12rem 0.5rem",fontSize:"1.1rem"}}>{v}</span>
                </div>
                <DragGauge value={v} min={-2} max={2} step={1} color={pal.warm} dark={dark}
                  onChange={val=>set(val)}/>
              </div>
            ))}
          </div>
        </div>

        {!shown&&(
          <CallBlock dark={dark} accent={SING?redT:pal.warm}
            eyebrow={call.eyebrow} prompt={call.prompt} options={call.options}
            picked={pick} correctIdx={call.correctIdx} locked={false}
            onPick={i=>setPicks(p=>{ const n=[...p]; n[deal]=i; return n })}
            onCommit={lockCall}/>
        )}

        {shown&&(
          <motion.div initial={{opacity:0,y:4}} animate={{opacity:1,y:0}}>
            {/* The verdict is on the OPTION that was locked in, not on
                the question: every option carries its own answer, so a
                wrong call buys an explanation of the thing that was
                actually believed. */}
            <div style={{padding:"0.9rem 1.05rem",borderRadius:14,marginBottom:"0.8rem",
              background:callOk?(dark?"rgba(45,90,78,0.13)":"rgba(45,90,78,0.07)"):(dark?"rgba(163,45,45,0.13)":"rgba(163,45,45,0.07)"),
              border:`2px solid ${callOk?pal.sage:"#A32D2D"}`}}>
              <div style={{marginBottom:"0.65rem"}}>
                <Coach mood={callOk?"correct":"wrong"} size={50} showBubble autoSpeak dark={dark}
                  message={callOk?"That is what the frame just did.":"The frame did something else."}/>
              </div>
              <div style={{fontSize:"1.25rem",color:pal.ink,lineHeight:1.75}}>
                {call.options[pick].verdict}
              </div>
            </div>

            {/* The trip out and back is the payoff, so it is drawn at size
                and recomputes live as the gauges move. The live numbers and
                the moving pill are the proof, and the verdict above is the
                only place the claim gets words: a paragraph here saying "one
                undo button, good for every point" would repeat the locked
                call out loud. */}
            <div style={{padding:"0.75rem 1rem",borderRadius:10,marginBottom:"0.8rem",
              background:SING?(dark?"rgba(163,45,45,0.1)":"rgba(163,45,45,0.06)")
                             :(dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.06)"),
              border:`1.5px solid ${SING?"#A32D2D":pal.sage}`}}>
              {!SING?<>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.6rem",fontWeight:700,
                  color:pal.ink,lineHeight:1.45,textAlign:"center",letterSpacing:"-0.01em"}}>
                  <span style={{color:pal.warmT}}>({dragX},{dragY})</span>
                  {" "}<span style={{color:pal.ink2,fontSize:"1.1rem",fontFamily:"'DM Mono',monospace"}}>·A →</span>{" "}
                  <span style={{color:pal.sandT}}>({bx},{by})</span>
                  {" "}<span style={{color:pal.ink2,fontSize:"1.1rem",fontFamily:"'DM Mono',monospace"}}>·A⁻¹ →</span>{" "}
                  <span style={{color:pal.sageT}}>({rx},{ry})</span>
                </div>
                <div style={{fontSize:"1.15rem",color:pal.ink,lineHeight:1.8,marginTop:"0.55rem"}}>
                  A·A⁻¹ = I, the identity matrix: the two matrices together do nothing at all.
                </div>
              </>:<>
                {/* The two inputs and the one output, live, so the collision
                    survives every gauge setting rather than being a claim
                    about one. x' has to earn its tag on the frame. */}
                <div style={{display:"grid",gap:"0.3rem",justifyContent:"center",
                  fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:700,
                  color:pal.ink,lineHeight:1.4,letterSpacing:"-0.01em"}}>
                  {[["x",dragX,dragY],["x′",tx,ty]].map(([tag,px,py])=>(
                    <div key={tag}>
                      <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.05rem",
                        color:pal.ink2,marginRight:"0.3rem"}}>{tag}</span>
                      <span style={{color:pal.warmT}}>({px},{py})</span>
                      {" "}<span style={{color:pal.ink2,fontSize:"1.05rem",fontFamily:"'DM Mono',monospace"}}>·S →</span>{" "}
                      <span style={{color:pal.sandT}}>({bx},{by})</span>
                    </div>
                  ))}
                </div>
                <div style={{fontSize:"1.15rem",color:pal.ink,lineHeight:1.8,marginTop:"0.55rem"}}>
                  Hand the gold dot to any rule you like and ask it which of those two it came
                  from. There is nothing in the output to answer with, and that is what "no
                  inverse" means.
                </div>
              </>}
              <div style={{textAlign:"center",marginTop:"0.6rem"}}>
                <span style={{display:"inline-flex",alignItems:"center",gap:"0.5rem",
                  fontFamily:"'DM Mono',monospace",fontSize:"0.92rem",fontWeight:800,
                  letterSpacing:"0.08em",textTransform:"uppercase",color:pal.warmT,
                  background:dark?`${pal.warm}22`:`${pal.warm}12`,border:`1.5px solid ${pal.warm}`,
                  borderRadius:20,padding:"0.36rem 0.95rem"}}>
                  <motion.span animate={{x:[0,5,0]}} transition={{duration:1.5,repeat:Infinity,ease:"easeInOut"}}
                    style={{display:"inline-block"}}>↔</motion.span>
                  Move x or y
                </span>
              </div>
            </div>

            {/* The second deal is dealt, not chosen: the learner does not get
                to pick a nice matrix, they get A with one entry changed and
                have to call what that costs. */}
            {!SING&&(
              <motion.button whileHover={{y:-2,boxShadow:"0 6px 20px rgba(163,45,45,0.4)"}} whileTap={{scale:0.97}}
                onClick={()=>{ setDeal(1); playSound("click");
                  coachSay("thinking","Same frame, same dot. I have changed one entry of A.") }}
                style={{width:"100%",padding:"0.75rem",background:"transparent",
                  border:`2px solid ${redT}`,borderRadius:11,color:redT,
                  fontSize:"0.95rem",fontWeight:800,cursor:"pointer",marginBottom:"0.8rem",
                  transition:"background 0.2s"}}>
                Now change one entry of A →
              </motion.button>
            )}

            {/* This card waits for the singular deal, so the order is: watch
                A⁻¹ work, watch S destroy a difference, and only then meet the
                number that predicted both. Sitting between the single reveal
                and the det question, it would announce that det lives in the
                denominator before anything had been seen to fail. The closing
                paragraph does the same three moves on S and runs into the
                division by zero. */}
            {SING&&<>
            {/* The 2x2 closed form, on a slide about A⁻¹ that would otherwise
                carry no formula for A⁻¹ anywhere. It is short, and it is the
                single best argument this project can make for why det = 0
                kills the inverse: det sits in the denominator. Checked
                against the matrix this playground already uses, A =
                [[2,1],[1,1]]: det = 2·1 − 1·1 = 1, swap 2 and 1 on the
                diagonal, negate the two off-diagonal 1s, divide by 1, and out
                comes [[1,−1],[−1,2]], exactly the A⁻¹ that sends the point
                home. Three moves, no memorising. */}
            <div style={{borderRadius:16,padding:"1.1rem 1.2rem",marginBottom:"0.8rem",
              border:`2px solid ${pal.sand}`,background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",fontWeight:800,
                letterSpacing:"0.1em",textTransform:"uppercase",color:pal.sandT,marginBottom:"0.5rem"}}>
                Where A⁻¹ actually comes from
              </div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.45rem",fontWeight:700,
                color:pal.ink,lineHeight:1.4,marginBottom:"0.8rem"}}>
                For a 2x2 it is not a search. It is{" "}
                <span style={{color:pal.sandT}}>three moves.</span>
              </div>
              <div style={{textAlign:"center",padding:"0.4rem 0 0.7rem"}}>
                <div style={{display:"inline-flex",alignItems:"center",gap:"0.6rem",flexWrap:"wrap",
                  justifyContent:"center"}}>
                  <span style={{fontFamily:"'Fraunces',serif",fontSize:"2.2rem",fontWeight:800,
                    color:pal.ink,letterSpacing:"-0.015em"}}>A⁻¹ =</span>
                  <span style={{display:"inline-flex",flexDirection:"column",alignItems:"center",
                    fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:800,color:pal.warmT}}>
                    <span>1</span>
                    <span style={{borderTop:`2.5px solid ${pal.warm}`,padding:"0.1rem 0.3rem 0"}}>ad − bc</span>
                  </span>
                  <span style={{display:"inline-flex",alignItems:"center",gap:"0.35rem"}}>
                    <span style={{fontFamily:"'Fraunces',serif",fontSize:"2.6rem",color:pal.sandT,
                      fontWeight:300,lineHeight:0.9}}>[</span>
                    <span style={{display:"grid",gridTemplateColumns:"auto auto",gap:"0.1rem 0.7rem",
                      fontFamily:"'DM Mono',monospace",fontSize:"1.45rem",fontWeight:800,textAlign:"center"}}>
                      <span style={{color:pal.sageT}}>d</span><span style={{color:"#A32D2D"}}>−b</span>
                      <span style={{color:"#A32D2D"}}>−c</span><span style={{color:pal.sageT}}>a</span>
                    </span>
                    <span style={{fontFamily:"'Fraunces',serif",fontSize:"2.6rem",color:pal.sandT,
                      fontWeight:300,lineHeight:0.9}}>]</span>
                  </span>
                </div>
              </div>
              <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(150px,1fr))",gap:"0.5rem"}}>
                {[
                  {n:"1",col:pal.sage,head:"Swap the diagonal",body:<>a and d trade places.</>},
                  {n:"2",col:"#A32D2D",head:"Negate the other two",body:<>b and c flip sign, stay put.</>},
                  {n:"3",col:pal.warm,head:"Divide by det",body:<>Every entry, by ad − bc.</>},
                ].map(({n,col,head,body},i)=>(
                  <div key={i} style={{borderRadius:11,padding:"0.6rem 0.7rem",
                    border:`1.5px solid ${col}`,background:dark?`${col}12`:`${col}08`}}>
                    <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",fontWeight:800,
                      letterSpacing:"0.05em",textTransform:"uppercase",color:col,marginBottom:"0.2rem"}}>
                      {n} · {head}
                    </div>
                    <div style={{fontSize:"1.15rem",color:pal.ink,lineHeight:1.5}}>{body}</div>
                  </div>
                ))}
              </div>
              <div style={{marginTop:"0.85rem",fontSize:"1.2rem",color:pal.ink,lineHeight:1.8}}>
                Run it on the A you started with, <b style={{color:pal.warmT}}>[[2, 1], [1, 1]]</b>:
                det = 2·1 − 1·1 = <b style={{color:pal.warmT}}>1</b>, swap to get 1 and 2, negate the
                two 1s, divide by 1. Out comes{" "}
                <b style={{color:pal.sageT}}>[[1, −1], [−1, 2]]</b>, the very matrix that walked your
                point home.
              </div>
              {/* The card starts the same three moves on the matrix just
                  watched failing and stops one step short: the third move
                  needs det, and what det(S) turns out to be is exactly what
                  the question below asks for. Carrying the arithmetic all the
                  way here would answer that question before it is put. */}
              <div style={{marginTop:"0.7rem",fontSize:"1.2rem",color:pal.ink,lineHeight:1.8}}>
                Now start it on <b style={{color:redT}}>S = [[1, 1], [1, 1]]</b>, the matrix that
                just lost your dot. Swap the diagonal: 1 and 1. Negate the other two: −1 and −1.
                Both moves go through exactly as they did for A. The third move needs{" "}
                <b style={{color:pal.warmT}}>det</b>, and det is the one thing about S nobody has
                worked out yet.
              </div>
            </div>

            {phase===1&&(
              <motion.button whileHover={{y:-2,background:dark?`${pal.warm}1a`:`${pal.warm}0d`}} whileTap={{scale:0.97}} onClick={()=>setPhase(2)}
                style={{width:"100%",padding:"0.7rem",background:"transparent",
                  border:`2px solid ${pal.warm}`,borderRadius:10,color:pal.warmT,
                  fontSize:"0.95rem",fontWeight:700,cursor:"pointer",transition:"background 0.2s"}}>
                {/* A button label says what pressing it does. */}
                Find out when it exists →
              </motion.button>
            )}
            </>}
          </motion.div>
        )}
      </motion.div>
    )}

    {phase>=2&&(
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.75rem",color:pal.ink,
          fontWeight:800,marginBottom:"0.5rem",lineHeight:1.35,letterSpacing:"-0.015em"}}>
          A⁻¹ doesn't always exist.
        </div>
        {/* This paragraph only ties what was on the frame to the number the
            question is about. The singular deal showed the collapse and the
            formula card divided by it, so introducing it from scratch here
            would be the third telling. */}
        <div style={{fontSize:"1.18rem",color:pal.ink,lineHeight:1.8,
          marginBottom:"0.75rem"}}>
          S destroyed the difference between two dots. Multiplying an ordinary number by zero
          does the same thing to two numbers, which is why nothing can be run backwards through
          it afterwards. The question is what, in a matrix, plays the part of that zero.
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.45rem",color:pal.ink,
          fontWeight:700,marginBottom:"0.7rem",lineHeight:1.45}}>
          {/* The question names which matrices it is asking about. Asked
              unrestricted, "when A has more rows than columns" is a perfectly
              correct answer, since a rectangular matrix has no inverse
              either, and the question is about the formula on screen. */}
          For a <span style={{color:pal.warmT}}>2×2</span> matrix, when does{" "}
          <span style={{color:pal.warmT}}>A⁻¹</span> fail to exist?
        </div>
        {/* The hint points at the formula two blocks up, where ad − bc sits
            in the denominator, which is where the answer is visible. */}
        <HintButton dark={dark} hint={<>Every entry of A⁻¹ is divided by <strong>ad − bc</strong>. There is exactly one value of that number the formula cannot survive.</>}/>
        {[
          "When A has a zero somewhere on its diagonal",
          "When det(A) = 0, for the same reason 1/0 is undefined",
          "When A has negative entries",
        ].map((opt,i)=>{
          const sel=mcqAns===i, right=i===1
          return <motion.button key={i} whileHover={mcqAns===null?{scale:1.015,y:-1,boxShadow:dark?"0 4px 14px rgba(0,0,0,0.3)":"0 4px 14px rgba(0,0,0,0.08)"}:{}} whileTap={{scale:0.97}} onClick={()=>pickMcq(i)}
            style={{display:"block",width:"100%",padding:"0.9rem 1.1rem",marginBottom:"0.45rem",
              borderRadius:11,border:`1.5px solid ${sel?(right?pal.sage:"#A32D2D"):pal.bdr}`,
              textAlign:"left",fontSize:"1.12rem",cursor:"pointer",fontWeight:sel?700:500,
              background:sel?(right?"rgba(45,90,78,0.15)":"rgba(163,45,45,0.12)"):dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.03)",
              color:sel?(right?pal.sageT:"#A32D2D"):pal.ink,transition:"all 0.2s"}}>
            {opt}
          </motion.button>
        })}
        <StepReact dark={dark} ok={reaction.ok} reaction={reaction.msg}/>
      </motion.div>
    )}

    {phase>=3&&(
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}>
        <div style={{padding:"0.85rem 1rem",borderRadius:12,marginBottom:"0.9rem",
          background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.06)",
          border:`1.5px solid ${pal.sage}`}}>
          {/* Three beats out of one paragraph, with the formula the slide was
              built to deliver set as the hero. The first beat finishes the
              arithmetic the formula card deliberately stopped short of and
              names the dashed line, the one thing still on screen with no
              name, rather than deriving the collapse a third time after the
              frame has shown it and the question above has been answered
              about it. */}
          <div style={{fontSize:"1.18rem",color:pal.ink,lineHeight:1.85,marginBottom:"0.65rem"}}>
            Finish the third move: det(S) = 1·1 − 1·1 = <strong>0</strong>, so it asks you to
            divide every entry by zero and the formula has nowhere to go. That dashed diagonal
            is what the zero looks like from the inside: the whole plane pressed onto one line,
            with nothing left over to say where anything came from.
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.3rem",fontWeight:800,
            color:pal.sageT,textAlign:"center",lineHeight:1.25,letterSpacing:"-0.02em",
            marginBottom:"0.5rem"}}>
            x = A⁻¹b
          </div>
          <div style={{fontSize:"1.18rem",color:pal.ink,lineHeight:1.85}}>
            One move solves any system, and only when <strong>det(A) ≠ 0</strong>. That is the
            whole reason anyone cares about the determinant: it says whether the undo button exists.
          </div>
        </div>
        <SlideVerdict dark={dark} accent={pal.warm}/>
        <LevelBadge dark={dark} label="A⁻¹ exists only when det≠0 · x = A⁻¹b"/>
        <Next dark={dark} onClick={next}/>
      </motion.div>
    )}
  </>
}


function Slide8({next, dark, onGoToPractice}) {
  const slideId = useContext(SlideCtx)
  const later = useTimers()   // deferred UI steps, cleared on unmount
  const pal = P(dark)
  const [active, setActive] = useState(null)   // which card is open
  const [guessed, setGuessed] = useState({})   // id → bool (right/wrong)
  const [revealed, setRevealed] = useState(new Set())
  // Which option was tapped per card, and Pi's reaction to it, so a pick
  // recolours inline and gets a visible Coach reaction before the card, on a
  // correct pick, transitions into its permanent revealed state.
  const [picks, setPicks] = useState({})       // id → picked option index
  const [reacts, setReacts] = useState({})     // id → {ok, msg}
  const correctRef = useRef(-1)
  const wrongRef = useRef(-1)

  const apps = [
    {
      id:0, icon:"📡",
      col: pal.warm,
      hook: "Your position in space is three numbers.\nA GPS fix needs four satellites.",
      question: "Three unknowns, four equations. What is the fourth one paying for?",
      opts:[
        "Redundancy, in case one signal drops out",
        "The phone's own clock, which is the fourth unknown",
        "Altitude: the first three only give latitude and longitude",
        "Nothing, four is simply what the network broadcasts",
      ],
      correct:1,
      stat: "4",
      statLabel: "unknowns: x, y, z, t",
      reveal: [
        "A distance is the speed of light times a travel time, so the phone has to know exactly when each signal left and arrived.",
        "The satellites carry atomic clocks. Your phone carries a cheap one, and light covers 300 metres in a millionth of a second.",
        "So the clock error stops being an error and becomes a fourth unknown, alongside x, y and z.",
        "Four unknowns want four independent equations, which is the countdown from the first slide, decided by hardware.",
      ],
    },
    {
      id:1, icon:"🎮",
      col: pal.sage,
      hook: "Every frame of every 3D game:\nmillions of points, each hit by one matrix.",
      question: "Rotating, scaling and adding perspective are three separate operations. What does folding them into a single matrix buy?",
      opts:[
        "Three passes over every vertex collapse into one",
        "The numbers involved come out smaller",
        "The GPU can skip vertices that are off screen",
        "Nothing: it is only a tidier notation",
      ],
      correct:0,
      stat: "18M",
      statLabel: "matrix ops/sec per game",
      reveal: [
        "100K triangles is 300K vertices, for one object.",
        "Rotation, scale and perspective are multiplied together into one matrix before anything is drawn.",
        "Every vertex then costs one multiplication by that matrix instead of three.",
        "60 frames a second × 300K vertices = 18 million of them, every second you play.",
      ],
    },
    {
      id:2, icon:"⚡",
      col: pal.sand,
      hook: "The power grid keeping your screen on\nsolves a 1000×1000 system constantly.",
      // The prompt asks the thing the options actually answer. Asking which
      // FIELD uses this while offering four laws leaves the honest answer off
      // the list.
      question: "Which law turns every junction in the grid into one equation?",
      opts:["Ohm's law","Kirchhoff's law","Newton's law","Faraday's law"],
      correct:1,
      stat: "1000×1000",
      statLabel: "equations, right now",
      reveal: [
        "Every junction: current in = current out.",
        "1000 junctions → 1000 equations, 1000 unknowns.",
        "Gaussian elimination balances the whole grid.",
        "Fail to solve it and the lights go out.",
      ],
    },
    {
      id:3, icon:"📊",
      col: "#7b5ea7",
      hook: "Steel needs coal. Coal needs electricity.\nElectricity needs steel.",
      question: "So how much steel should a country make? Why can that not be settled one industry at a time?",
      opts:[
        "Each industry's demand depends on the others', so every amount is fixed at the same instant",
        "Because the numbers involved are too large to handle",
        "Because prices move while the calculation is running",
        "It can be, industry by industry, it is only slow",
      ],
      correct:0,
      stat: "500",
      statLabel: "equations, one per industry",
      reveal: [
        "Ask how much steel is needed and the answer depends on coal, which depends on electricity, which depends back on steel.",
        "Leontief gave every US industry one equation: what it must produce to supply everyone who draws on it.",
        "In 1949 that came to 500 equations in 500 unknowns, run on Harvard's Mark II.",
        "Circular demand is exactly what a system of equations is for. The Nobel followed in 1973.",
      ],
    },
  ]

  const allDone = revealed.size === apps.length

  useEffect(()=>{
    if(!allDone) return piPresence("reading", 6000)
    return ()=>piSilence()
  },[allDone])

  const s8Tries = useRef({})
  function guess(id, optIdx) {
    if(guessed[id] !== undefined) return
    const right = apps[id].correct === optIdx
    s8Tries.current[id] = (s8Tries.current[id] || 0) + 1
    if(right) record(slideId, { firstTry: s8Tries.current[id] === 1, tries: s8Tries.current[id] })
    setGuessed(p=>({...p,[id]:right}))
    setPicks(p=>({...p,[id]:optIdx}))
    if(right) {
      playSound("discover")
      const msg = [
        "A cheap clock, promoted to a fourth unknown.",
        "Three passes over every vertex, folded into one.",
        "One equation per junction, keeping the lights on.",
        "Circular demand is exactly what a system is for.",
      ][id]
      setReacts(p=>({...p,[id]:{ok:true,msg}}))
      // Let the recoloured pick and the Coach reaction paint before the card
      // swaps into its permanent revealed-facts state, instead of an instant
      // swap that skips straight past the feedback.
      later(()=>{ setRevealed(s=>{const n=new Set(s);n.add(id);return n}) }, 900)
    } else {
      playSound("wrong")
      const msg = randomVariant(SYSTEMS_WRONG_LINES, wrongRef)
      setReacts(p=>({...p,[id]:{ok:false,msg}}))
      later(()=>{
        setGuessed(p=>{const n={...p};delete n[id];return n})
        setPicks(p=>{const n={...p};delete n[id];return n})
        setReacts(p=>{const n={...p};delete n[id];return n})
      }, 900)
    }
  }

  return <>
    {/* One sentence. */}
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:"All of this is running right now, in places you'd never guess." },
    ]}/>
    <motion.div initial={{opacity:0,y:-8}} animate={{opacity:1,y:0}}>
      <SectionTitle dark={dark} accent={pal.sand} eyebrow="Where this shows up">The algorithm you just learned runs the modern world.</SectionTitle>
    </motion.div>

    {/* The two operations are the claim, so they get the heading, and "read
        the clue, guess the field" becomes a pill rather than being buried
        inside an instruction sentence. */}
    <div style={{marginBottom:"1.1rem"}}>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.55rem",fontWeight:700,
        color:pal.ink,lineHeight:1.45,marginBottom:"0.5rem"}}>
        Two operations. Multiply a row, add it to another.
      </div>
      <div style={{fontSize:"1.15rem",color:pal.ink,lineHeight:1.8,marginBottom:"0.6rem"}}>
        That is the whole of Gaussian elimination, and four things you touch every day are
        running it right now. Each card hides one, behind a question about how it works rather
        than what it is called.
      </div>
      <div style={{display:"inline-flex",alignItems:"center",gap:"0.5rem",
        fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:800,
        letterSpacing:"0.08em",textTransform:"uppercase",color:pal.sandT,
        background:dark?`${pal.sand}22`:`${pal.sand}12`,border:`1.5px solid ${pal.sand}`,
        borderRadius:20,padding:"0.42rem 1rem"}}>
        <motion.span animate={{y:[0,3,0]}} transition={{duration:1.5,repeat:Infinity,ease:"easeInOut"}}
          style={{display:"inline-block"}}>▸</motion.span>
        Open a card
      </div>
    </div>

    <div style={{display:"flex",flexDirection:"column",gap:"0.7rem",marginBottom:"1rem"}}>
      {apps.map(({id,icon,col,hook,question,opts,stat,statLabel,reveal})=>{
        const isOpen     = active===id
        const isRevealed = revealed.has(id)

        return (
          <motion.div key={id} layout
            style={{borderRadius:16,overflow:"hidden",
              border:`2px solid ${isRevealed?col:isOpen?col+"88":pal.bdr}`,
              transition:"border-color 0.3s",
              boxShadow:isRevealed?dark?`0 4px 24px ${col}33`:`0 4px 20px ${col}22`:"none"}}>

            {/* Card header, always visible */}
            <motion.div
              onClick={()=>!isRevealed&&setActive(isOpen?null:id)}
              style={{cursor:isRevealed?"default":"pointer",
                background:isRevealed?dark?`${col}20`:`${col}10`:dark?"rgba(255,255,255,0.03)":"rgba(0,0,0,0.02)",
                padding:"0.9rem 1rem",transition:"background 0.3s"}}>
              <div style={{display:"flex",alignItems:"flex-start",gap:"0.8rem"}}>
                <motion.span
                  animate={isRevealed?{scale:[1,1.3,1],rotate:[0,10,-5,0]}:{scale:1}}
                  transition={{duration:0.5}}
                  style={{fontSize:"2rem",flexShrink:0,lineHeight:1}}>{icon}</motion.span>
                <div style={{flex:1}}>
                  {/* Hook: two lines, large */}
                  {hook.split('\n').map((line,j)=>(
                    <div key={j} style={{fontFamily:"'Fraunces',serif",
                      fontSize: j===0?"1.3rem":"1.18rem",
                      color: isRevealed?col:pal.ink,
                      fontWeight: j===0?700:500,
                      lineHeight:1.4,
                      marginBottom: j===0?"0.1rem":"0",
                      transition:"color 0.3s"}}>
                      {line}
                    </div>
                  ))}
                </div>
                {/* Stat badge, revealed only */}
                {isRevealed&&(
                  <motion.div initial={{scale:0,opacity:0}} animate={{scale:1,opacity:1}}
                    transition={{type:"spring",stiffness:300,delay:0.2}}
                    style={{textAlign:"center",padding:"0.4rem 0.7rem",borderRadius:10,
                      background:dark?`${col}30`:`${col}18`,border:`1.5px solid ${col}`,
                      flexShrink:0}}>
                    <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.6rem",
                      color:col,fontWeight:800,lineHeight:1.05}}>{stat}</div>
                    <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:700,
                      color:col,lineHeight:1.35,marginTop:"0.15rem"}}>{statLabel}</div>
                  </motion.div>
                )}
                {!isRevealed&&(
                  <motion.div animate={{rotate:isOpen?90:0}}
                    style={{color:pal.ink2,fontSize:"1.1rem",flexShrink:0,
                      marginTop:"0.2rem"}}>›</motion.div>
                )}
              </div>
            </motion.div>

            {/* Expanded: question + options */}
            <AnimatePresence>
              {isOpen&&!isRevealed&&(
                <motion.div
                  initial={{height:0,opacity:0}} animate={{height:"auto",opacity:1}}
                  exit={{height:0,opacity:0}} transition={{duration:0.25}}>
                  <div style={{padding:"0 1rem 0.9rem 1rem",
                    borderTop:`1px solid ${col}33`}}>
                    <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
                      color:pal.ink,fontWeight:700,marginBottom:"0.65rem",lineHeight:1.45,
                      marginTop:"0.75rem"}}>{question}</div>
                    <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"0.4rem"}}>
                      {opts.map((opt,i)=>{
                        const picked = picks[id]===i
                        const pickedRight = picked && guessed[id]===true
                        const pickedWrong = picked && guessed[id]===false
                        let bg=dark?"rgba(255,255,255,0.05)":"rgba(0,0,0,0.03)", brd=pal.bdr, txt=pal.ink
                        if(pickedRight){ bg=dark?"rgba(45,90,78,0.2)":"rgba(45,90,78,0.1)"; brd=pal.sage; txt=pal.sage }
                        if(pickedWrong){ bg=dark?"rgba(163,45,45,0.18)":"rgba(163,45,45,0.08)"; brd="#A32D2D"; txt="#A32D2D" }
                        return (
                          <motion.button key={i} whileHover={guessed[id]===undefined?{scale:1.03,borderColor:col}:{}} whileTap={{scale:0.96}}
                            onClick={()=>guess(id,i)}
                            style={{padding:"0.75rem 0.85rem",borderRadius:10,
                              border:`1.5px solid ${brd}`,
                              fontSize:"1.1rem",cursor:guessed[id]!==undefined?"default":"pointer",textAlign:"left",
                              lineHeight:1.5,fontWeight:picked?700:500,
                              background:bg,
                              color:txt,transition:"all 0.15s"}}>
                            {pickedRight?"✓ ":pickedWrong?"✗ ":""}{opt}
                          </motion.button>
                        )
                      })}
                    </div>
                    <StepReact dark={dark} ok={(reacts[id]||{}).ok} reaction={(reacts[id]||{}).msg}/>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Revealed: bullet facts */}
            <AnimatePresence>
              {isRevealed&&(
                <motion.div
                  initial={{height:0,opacity:0}} animate={{height:"auto",opacity:1}}
                  transition={{duration:0.3}}>
                  <div style={{padding:"0 1rem 1rem 1rem",
                    borderTop:`1px solid ${col}33`}}>
                    <div style={{display:"flex",flexDirection:"column",gap:"0.4rem",
                      marginTop:"0.7rem"}}>
                      {reveal.map((fact,i)=>(
                        <motion.div key={i}
                          initial={{opacity:0,x:-10}} animate={{opacity:1,x:0}}
                          transition={{delay:i*0.08}}
                          style={{display:"flex",gap:"0.5rem",alignItems:"flex-start"}}>
                          <span style={{color:col,fontWeight:800,fontSize:"1.15rem",
                            flexShrink:0,marginTop:"0.05rem"}}>→</span>
                          <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.18rem",
                            color:pal.ink,lineHeight:1.6,fontWeight:500}}>{fact}</span>
                        </motion.div>
                      ))}
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        )
      })}
    </div>

    {allDone&&(
      <motion.div initial={{opacity:0,y:10}} animate={{opacity:1,y:0}}>
        <div style={{padding:"1rem 1.1rem",borderRadius:14,marginBottom:"0.9rem",
          background:dark?"rgba(45,90,78,0.12)":"rgba(45,90,78,0.07)",
          border:`2px solid ${pal.sage}`}}>
          <motion.div initial={{scale:0.8,opacity:0}} animate={{scale:1,opacity:1}}
            transition={{type:"spring",stiffness:240}}
            style={{fontFamily:"'Fraunces',serif",fontSize:"1.75rem",
              fontWeight:800,color:pal.sageT,marginBottom:"0.5rem",lineHeight:1.3,
              letterSpacing:"-0.015em"}}>
            GPS · graphics · power grids · a whole economy
          </motion.div>
          <div style={{fontSize:"1.18rem",color:pal.ink,lineHeight:1.85}}>
            Four fields, four wildly different scales, and the same two moves:{" "}
            <strong>multiply a row, add it to another</strong>.
          </div>
          {/* Gauss published the method in 1810 and it was already ancient:
              the Chinese Nine Chapters lays the coefficients out in a
              rectangular array and eliminates down the columns, in a chapter
              named after the array itself. Worth saying on the last screen of
              a module that has spent nine slides arguing that the reasoning
              came before the notation. */}
          <div style={{fontSize:"1.18rem",color:pal.ink2,lineHeight:1.85,marginTop:"0.6rem"}}>
            Gauss published them in 1810 and the method carries his name. The{" "}
            <em>Nine Chapters on the Mathematical Art</em> had already set the same two moves out
            on a rectangular array of coefficients, in a chapter called{" "}
            <b style={{color:pal.sageT}}>fangcheng</b>, some seventeen centuries earlier. Nobody
            had to invent the idea twice. They had to invent it once and then wait for someone
            to write it down in a language the rest of the world was reading.
          </div>
        </div>

        {/* The algorithm is three lines, every one of them a move the reader
            has already made by hand on Slide 2 and Slide 3, and saying so is
            what turns the module's last screen from trivia into a closing
            idea. Asserting that two row operations scale to a thousand
            equations without saying HOW leaves the 1000x1000 claim a stat
            rather than something understood. The n³ cost is the standard
            operation count for Gaussian elimination. */}
        <div style={{borderRadius:16,padding:"1.1rem 1.2rem",marginBottom:"1rem",
          border:`2px solid ${pal.sand}`,background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",fontWeight:800,
            letterSpacing:"0.1em",textTransform:"uppercase",color:pal.sandT,marginBottom:"0.5rem"}}>
            How two moves reach a thousand equations
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.6rem",fontWeight:800,
            color:pal.ink,lineHeight:1.35,letterSpacing:"-0.015em",marginBottom:"0.85rem"}}>
            You do not solve a thousand at once. You{" "}
            <span style={{color:pal.sandT}}>shrink it by one</span>, a thousand times.
          </div>
          <div style={{display:"flex",flexDirection:"column",gap:"0.5rem"}}>
            {[
              {n:"1",col:pal.warm,head:"Clear a column",
               body:<>Use the first equation to kill x out of <b style={{color:pal.warmT}}>every</b> equation below it. Exactly the multiplier move from the elimination slide, repeated down the list.</>},
              {n:"2",col:pal.sage,head:"Repeat on what is left",
               body:<>What remains is a system with one fewer equation and one fewer unknown. Do the same thing to it. Then again.</>},
              {n:"3",col:"#7b5ea7",head:"Read it back up the triangle",
               body:<>The last row has one unknown, so it reads off directly. Feed it up into the row above, and up again. That is the <b style={{color:"#7b5ea7"}}>back-substitution</b> you already did twice by hand.</>},
            ].map(({n,col,head,body},i)=>(
              <motion.div key={i} initial={{opacity:0,x:-10}} animate={{opacity:1,x:0}}
                transition={{delay:0.15+i*0.12,type:"spring",stiffness:260}}
                style={{display:"flex",gap:"0.75rem",alignItems:"flex-start",
                  borderRadius:12,padding:"0.75rem 0.9rem",
                  border:`1.5px solid ${col}`,background:dark?`${col}12`:`${col}08`}}>
                <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.9rem",fontWeight:800,
                  color:col,lineHeight:1,flexShrink:0}}>{n}</span>
                <div>
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:800,
                    letterSpacing:"0.05em",textTransform:"uppercase",color:col,marginBottom:"0.2rem"}}>{head}</div>
                  <div style={{fontSize:"1.18rem",color:pal.ink,lineHeight:1.6}}>{body}</div>
                </div>
              </motion.div>
            ))}
          </div>
          <div style={{marginTop:"0.9rem",fontSize:"1.2rem",color:pal.ink,lineHeight:1.8}}>
            Nothing in that loop cares whether n is 2 or 1000, which is the entire reason a
            grid operator can trust it. The work grows like{" "}
            <b style={{color:pal.sandT}}>n³</b>, so doubling the grid costs about eight times as
            much, and that is a bill a computer is happy to pay.
          </div>
          <div style={{marginTop:"0.6rem",fontSize:"1.18rem",color:pal.ink2,lineHeight:1.8}}>
            It is also why the determinant mattered: on a thousand equations you cannot eyeball
            whether two of them secretly say the same thing, and the algorithm tells you by
            arriving at a row of zeros instead of a usable pivot.
          </div>
        </div>

        <SlideVerdict dark={dark} accent={pal.sand}/>
        <LevelBadge dark={dark} label="Gaussian elimination → GPS · graphics · grids · economics"/>
        <motion.button onClick={()=>onGoToPractice?.()}
          whileHover={{y:-2}} whileTap={{scale:0.97}}
          style={{display:"block",width:"100%",padding:"0.95rem",
            background:pal.warm,border:"none",borderRadius:13,color:"#fff",
            fontSize:"1.15rem",fontWeight:700,cursor:"pointer",marginTop:"0.5rem",
            boxShadow:`0 6px 24px ${pal.warm}44`}}>
          Go to Practice →
        </motion.button>
      </motion.div>
    )}
  </>
}


function buildSlides(dark) {
  const pal = P(dark)

  // ── Slide 0: concept-hook intro, before any mechanics ───────────────────────
  // ── Slide 1: what a system is, found as an intersection ─────────────────────
  return [
    { accent:pal.warm,  content:({next,dark})=><Slide0 next={next} dark={dark}/> },
    { accent:pal.warm,  content:({next,dark})=><Slide1 next={next} dark={dark}/> },
    { accent:pal.sage,  content:({next,dark})=><Slide2 next={next} dark={dark}/> },
    { accent:pal.warm,  content:({next,dark})=><Slide3 next={next} dark={dark}/> },
    { accent:pal.sage,  content:({next,dark})=><Slide4 next={next} dark={dark}/> },
    { accent:pal.warm,  content:({next,dark})=><Slide5 next={next} dark={dark}/> },

    // Slide 6: determinants, with an interactive 2x2 calculator
    { accent:pal.sage, content:({next,dark})=><Slide6 next={next} dark={dark}/> },
    { accent:pal.warm, content:({next,dark})=><Slide7 next={next} dark={dark}/> },
    { accent:pal.sand, content:({next,dark,onGoToPractice})=><Slide8 next={next} dark={dark} onGoToPractice={onGoToPractice}/> }
  ]
}

export default function SystemsModule({sent,mode,darkMode,onComplete,onGoToPractice,startSlide,onSlideChange}) {
  const pal=P(darkMode)
  // `sent` is set when the reader was aimed at a specific slide from outside
  // the chapter (the beliefs panel's "Take it apart", which knows exactly
  // which slide dismantles the belief). Such a visit opens straight into
  // Learn: Module already skips its own Learn/Practice intro for it, so a
  // landing page here would offer the same two choices a second time, and
  // being sent somewhere and then asked where to go is not a deep link.
  const[view,setView]=useState(mode==="practice"?"practice":(sent?"learn":"landing"))
  const[slide,setSlide]=useState(startSlide||0)
  // `visited` tracks every slide index the reader has ever reached in this
  // Learn session, and the render below keeps each of those mounted
  // permanently, hidden with CSS `display` when it is not the current one, so
  // its internal state sits untouched until the reader scrolls back to it.
  // Giving the visible slide's subtree a `key={slide}` inside AnimatePresence
  // instead has React unmount it completely on the way out and build a brand
  // new one, with fresh useState everywhere, on the way back, which resets
  // every answered question, every solved wizard step and every dragged
  // playground value. A slide never reached stays unmounted, so nothing
  // narrates or plays a sound ahead of the reader.
  const[visited,setVisited]=useState(()=>new Set([startSlide||0]))
  // Tracking the current slide here covers every route into a slide at once,
  // including ones added later, instead of patching each navigation callback.
  // Extending `visited` from goNext alone leaves every other arrival,
  // Previous or resuming a saved session at an index nobody walked to in THIS
  // session, moving `slide` to an index the render guard below still counts
  // as unvisited, and the page comes back empty with only the header on it.
  useEffect(()=>{ setVisited(v=>v.has(slide)?v:new Set(v).add(slide)) },[slide])
  const slides=buildSlides(darkMode)

  useEffect(()=>{ if(view==="landing"||view==="practice")return; onSlideChange?.(slide, slides.length) }, [slide, view])

  useEffect(()=>{
    piSilence(); stopSpeaking()
    resetTally()   // a re-entry starts from nothing
  },[])
  function goNext(){if(slide===slides.length-1){onComplete?.();return}const nextSlide=Math.min(slide+1,slides.length-1);setSlide(nextSlide);setVisited(v=>v.has(nextSlide)?v:new Set(v).add(nextSlide));setTimeout(()=>{window.scrollTo({top:0,behavior:"smooth"});document.documentElement.scrollTo({top:0,behavior:"smooth"});document.body.scrollTo({top:0,behavior:"smooth"})},80)}
  function goToPractice(){onComplete?.();onGoToPractice?.()}

  if(view==="landing") return (
    <motion.div initial={{opacity:0,y:16}} animate={{opacity:1,y:0}} style={{maxWidth:720,margin:"0 auto",padding:"1rem"}}>

      <div style={{display:"flex",alignItems:"center",gap:"1.2rem",flexWrap:"wrap",marginBottom:"1.3rem",paddingTop:"0.6rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",fontWeight:500,lineHeight:1.35}}>
          <div><span style={{color:pal.warmT}}>a</span><span style={{color:pal.ink}}>x + </span><span style={{color:pal.sageT}}>b</span><span style={{color:pal.ink}}>y = </span><span style={{color:pal.sandT}}>c</span></div>
          <div><span style={{color:pal.warmT}}>d</span><span style={{color:pal.ink}}>x + </span><span style={{color:pal.sageT}}>e</span><span style={{color:pal.ink}}>y = </span><span style={{color:pal.sandT}}>f</span></div>
        </div>
        <svg width="100" height="88" viewBox="0 0 100 88" style={{flexShrink:0,opacity:0.65}}>
          <motion.line x1="6" y1="70" x2="94" y2="14" stroke={pal.warm} strokeWidth={3} strokeLinecap="round"
            initial={{pathLength:0,opacity:0}} animate={{pathLength:1,opacity:1}} transition={{duration:1,ease:"easeInOut",delay:0.2}}/>
          <motion.line x1="6" y1="14" x2="94" y2="70" stroke={pal.sage} strokeWidth={3} strokeLinecap="round"
            initial={{pathLength:0,opacity:0}} animate={{pathLength:1,opacity:1}} transition={{duration:1,ease:"easeInOut",delay:0.4}}/>
          <motion.circle cx="50" cy="42" r="4.5" fill={pal.sand}
            initial={{scale:0,opacity:0}} animate={{scale:1,opacity:1}} transition={{delay:0.95,type:"spring"}}/>
        </svg>
      </div>

      <h1 style={{fontFamily:"'Fraunces',serif",fontSize:"2.2rem",fontWeight:700,color:pal.ink,lineHeight:1.3,marginBottom:"0.5rem"}}>Systems of Equations</h1>
      <p style={{fontSize:"1.15rem",color:pal.ink2,lineHeight:1.85,marginBottom:"1.6rem",maxWidth:560}}>Every GPS route, every circuit board, every 3D animation runs on systems of equations solved thousands of times per second. Two lines meet at one point, and finding it is the entire skill.</p>

      {/* Each chip says what the system in it actually is, at a size somebody
          would read, in its own colour. Four chips at 0.8rem each holding a
          noun and nothing else are a row of labels rather than four reasons
          to care. */}
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(142px,1fr))",
        gap:"0.6rem",marginBottom:"1.6rem"}}>
        {[
          {icon:"🛰️",label:"GPS",body:"four satellite distances, one position",col:pal.warm},
          {icon:"🏭",label:"Markets",body:"the price where supply meets demand",col:pal.sage},
          {icon:"💊",label:"Mixtures",body:"how much of each to reach one concentration",col:pal.sand},
          {icon:"🎮",label:"3D",body:"where two surfaces cross",col:"#7b5ea7"},
        ].map((app,i)=>(
          <motion.div key={app.label}
            initial={{opacity:0,y:10}} animate={{opacity:1,y:0}} transition={{delay:0.5+i*0.08}}
            style={{background:darkMode?`${app.col}12`:`${app.col}0a`,
              border:`1.5px solid ${app.col}55`,borderRadius:13,padding:"0.8rem 0.85rem"}}>
            <div style={{fontSize:"1.4rem",lineHeight:1,marginBottom:"0.3rem"}}>{app.icon}</div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.86rem",fontWeight:800,
              letterSpacing:"0.1em",textTransform:"uppercase",color:app.col,
              marginBottom:"0.25rem"}}>{app.label}</div>
            <div style={{fontSize:"1.05rem",color:pal.ink,lineHeight:1.45}}>{app.body}</div>
          </motion.div>
        ))}
      </div>

      {/* The one strip on this screen that knows who is arriving. */}
      <ChapterVoice n={3} dark={darkMode} style={{marginBottom:"1.8rem"}}
        first={<>Everything in this chapter is one question asked in different shapes:{" "}
          <b style={{color:pal.ink}}>where do two things agree?</b> You will not be asked to
          memorise a method before you have needed one.</>}/>

      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"1rem"}}>
        {[{key:"learn",icon:"📖",label:"Learn",accent:pal.warm,desc:"Elimination, substitution, the two ways a system can break, and a solver you can poke."},{key:"practice",icon:"⚡",label:"Practice",accent:pal.sage,desc:"Sixteen questions, three lives, no clock. Two hints for the moments where you know the method and not the move."}].map(({key,icon,label,desc,accent})=>(
          <motion.button key={key} whileHover={{y:-3,boxShadow:`0 12px 32px ${accent}33`}} whileTap={{scale:0.97}}
            onClick={()=>{if(key==="learn"){setView("learn")}else onGoToPractice?.()}}
            style={{background:pal.card,border:`2px solid ${pal.bdr}`,borderTop:`4px solid ${accent}`,borderRadius:16,padding:"1.5rem 1.2rem",cursor:"pointer",textAlign:"left"}}>
            <div style={{fontSize:"1.9rem",marginBottom:"0.5rem"}}>{icon}</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,marginBottom:"0.4rem"}}>{label}</div>
            <div style={{fontSize:"1.1rem",color:pal.ink2,lineHeight:1.6}}>{desc}</div>
          </motion.button>
        ))}
      </div>
    </motion.div>
  )

  

  function goPrevOrExit(){
    stopSpeaking(); piSilence()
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
  return (
    <div>
      <NumInputCSS/>
      <div style={{display:"flex",alignItems:"center",gap:"1rem",maxWidth:720,margin:"0 auto",marginBottom:"1rem"}}>
        <motion.button whileHover={{ scale:1.03, x:-2 }} whileTap={{ scale:0.97 }}
          onClick={goPrevOrExit}
          style={{ background:`${pal.warm}14`, border:`1.5px solid ${pal.warm}50`, borderRadius:10,
            padding:"0.5rem 1rem", color:pal.warmT, fontSize:"0.78rem", fontWeight:600,
            fontFamily:"'DM Mono',monospace", letterSpacing:"0.06em",
            textTransform:"uppercase", cursor:"pointer", minHeight:40,
            display:"flex", alignItems:"center", gap:"0.45rem",
            boxShadow:`0 2px 8px ${pal.warm}14`, transition:"box-shadow 0.2s" }}>
          <span aria-hidden="true" style={{ fontSize:"0.95rem" }}>←</span> Previous
        </motion.button>
        <div style={{flex:1,height:1,background:`linear-gradient(90deg,transparent,${pal.bdr},transparent)`}}/>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",color:pal.ink2,flexShrink:0}}>
          {slide+1} / {slides.length}
        </div>
      </div>
      {/* See the `visited` note near the top of this component. Every slide
          the reader has ever reached stays mounted here permanently,
          display:none when it is not the current one, instead of being
          swapped for a fresh instance on every navigation, so Previous
          returns to exactly how that slide was left. Framer Motion still
          plays each slide's enter animation, but only the one time it first
          mounts: flipping `display` on an already-mounted node never
          re-triggers initial to animate, so revisiting shows it instantly,
          mid-progress, with no replayed intro and no replayed coach
          narration. `id="kaus-slide"` stays on the currently-visible card
          only, so anything outside still finds exactly one of it. */}
      <div style={{position:"relative",maxWidth:720,margin:"0 auto"}}>
        {slides.map((s,i)=>{
          if(!visited.has(i) && i!==slide) return null
          return (
            <div key={i} style={{display:i===slide?"block":"none"}}>
              <motion.div id={i===slide?"kaus-slide":undefined}
                initial={{opacity:0,y:24,scale:0.98}} animate={{opacity:1,y:0,scale:1}}
                transition={{duration:0.32,ease:[0.25,0.46,0.45,0.94]}}
                style={{background:pal.card,border:`1px solid ${pal.bdr}`,borderTop:`3px solid ${s.accent}`,borderRadius:18,padding:"2.2rem 2.4rem",boxShadow:darkMode?"0 8px 48px rgba(0,0,0,0.5)":"0 8px 48px rgba(0,0,0,0.08)"}}>
                <SlideScope id={"m3s"+i}>{s.content({next:goNext,onGoToPractice:goToPractice,dark:darkMode})}</SlideScope>
              </motion.div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
