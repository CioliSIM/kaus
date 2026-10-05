import { useState, useEffect, useRef, createContext, useContext } from "react"
import { motion, AnimatePresence } from "framer-motion"
import { piPresence, piSilence } from "../CoachOverlay"
import Coach, { stopSpeaking, CoachRead } from "../Coach"
import ChapterVoice from "../ChapterVoice"
import { CoachGuide } from "../CoachCompanion"
import AskBlock from "../AskBlock"

const P=(dark)=>({ink:dark?"#e8e0d4":"#1a1814",ink2:dark?"#9e9080":"#4a4540",bg2:dark?"#181510":"#f2ede4",bdr:dark?"#2a2620":"#ddd5c8",card:dark?"#1a1714":"#ffffff",warm:dark?"#d4703a":"#c8602a", warmT:dark?"#d4703a":"#b3541f",sage:dark?"#4a8070":"#2d5a4e", sageT:dark?"#569182":"#2d5a4e",sand:dark?"#b89848":"#a8893e", sandT:dark?"#b89848":"#7f6626"})

// Horizontal drag gauge: replaces the native <input type="range"> for a
// single continuous parameter.
function ParamGauge({dark,value,onChange,min,max,step,col}){
  const trackRef=useRef(null)
  const[dragging,setDragging]=useState(false)
  function valAt(clientX){
    const rect=trackRef.current.getBoundingClientRect()
    const t=Math.min(1,Math.max(0,(clientX-rect.left)/rect.width))
    const raw=min+t*(max-min)
    return Math.round(raw/step)*step
  }
  function down(e){e.currentTarget.setPointerCapture(e.pointerId);setDragging(true);onChange(valAt(e.clientX))}
  function move(e){if(dragging)onChange(valAt(e.clientX))}
  function up(){setDragging(false)}
  const pct=Math.min(100,Math.max(0,(value-min)/(max-min)*100))
  return <div ref={trackRef} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
    style={{position:"relative",height:44,borderRadius:14,touchAction:"none",cursor:"pointer",
      background:dark?"#1c1812":"#f2ede4",border:`1.5px solid ${dark?"#3a342c":"#ddd5c8"}`}}>
    <div style={{position:"absolute",left:0,top:0,bottom:0,width:`${pct}%`,borderRadius:"14px 0 0 14px",
      background:dark?`${col}30`:`${col}22`}}/>
    <motion.div animate={{left:`${pct}%`}} transition={dragging?{duration:0}:{type:"spring",stiffness:420}}
      style={{position:"absolute",top:"50%",width:30,height:30,borderRadius:"50%",background:col,
        border:"2.5px solid #fff",boxShadow:"0 3px 10px rgba(0,0,0,0.32)",transform:"translate(-50%,-50%)",
        pointerEvents:"none"}}/>
  </div>
}

// ── playSound ─────────────────────────────────────────────────────────────────
// Browsers cap live AudioContexts per document, WebKit at four to six, and a
// single Learn pass fires this forty-odd times (every pick, every quadrant
// chip, every unlocked step), so building a new context per call throws past
// the cap, the bare catch below swallows it, and every sound in the module
// goes silent for the rest of the session with nothing in the console. One
// context, created on first use and reused, avoids all of that.
let _audioCtx=null
function audioCtx(){
  if(!_audioCtx){
    const AC=window.AudioContext||window.webkitAudioContext
    if(!AC) return null
    _audioCtx=new AC()
  }
  if(_audioCtx.state==="suspended"){try{_audioCtx.resume()}catch{}}
  return _audioCtx
}
function playSound(t){try{const c=audioCtx();if(!c)return;const o=c.createOscillator(),g=c.createGain();o.connect(g);g.connect(c.destination);if(t==="correct"){o.frequency.value=523;g.gain.setValueAtTime(0.18,c.currentTime);g.gain.exponentialRampToValueAtTime(0.001,c.currentTime+0.4)}else{o.frequency.value=200;g.gain.setValueAtTime(0.12,c.currentTime);g.gain.exponentialRampToValueAtTime(0.001,c.currentTime+0.25)};o.start();o.stop(c.currentTime+0.5);o.onended=()=>{try{o.disconnect();g.disconnect()}catch{}}}catch(e){}}



function LevelBadge({dark,label}){const pal=P(dark);return<div style={{background:dark?"rgba(45,90,78,0.15)":"rgba(45,90,78,0.08)",border:`1.5px solid ${pal.sage}`,borderRadius:12,padding:"0.6rem 1rem",marginBottom:"0.8rem",fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",color:pal.sageT,fontWeight:700,textAlign:"center"}}>{label}</div>}
function Next({dark,onClick}){const pal=P(dark);return<motion.button whileHover={{y:-2}} whileTap={{scale:0.97}} onClick={onClick} style={{width:"100%",padding:"0.9rem",background:pal.sage,border:"none",borderRadius:12,color:"#fff",fontSize:"1.05rem",fontWeight:700,cursor:"pointer",boxShadow:`0 6px 20px ${pal.sage}44`}}>Got it →</motion.button>}
// Four hues that identify the option slots in a challenge, so A, B, C and D
// are told apart by colour and not only by a letter. They are deliberately
// NOT the palette's sage or the wrong-answer red: those two mean "correct"
// and "incorrect" everywhere in this app, and an option must not look like it
// is already giving the answer away before it has been picked.
const OPT_HUES=(dark)=>dark
  ? ["#d4703a","#5b8fb9","#b89848","#8f6bb0"]
  : ["#c8602a","#3f7296","#a8893e","#75579b"]

// ── EXPLANATION KIT ───────────────────────────────────
// One paragraph per explanation gives every explanation in the project the
// same shape however different its content. These four pieces are the
// vocabulary an explanation is built from instead; a call site picks the one
// or two that fit ITS idea, which is what keeps every explanation looking
// like itself rather than like a template. See _EXPLANATION_STANDARD.md.
//
//   ExFacts    a row of 2-4 parallel things being contrasted
//   ExSteps    an argument that has to be walked in order
//   ExFormula  the one expression the whole thing reduces to
//   ExNote     the aside, the trap, the "watch out"
export function ExFacts({dark,items=[],accent}){
  const pal=P(dark)
  const col=accent||pal.sand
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
  const col=accent||pal.sand
  // Numbered boxes make an argument look like an assembly manual, and the
  // number tells the reader nothing the order of the lines is not already
  // telling them. One accent rail with dots instead, and the final line,
  // where the answer lands, carries the weight.
  return<div style={{display:"flex",flexDirection:"column",gap:"0.15rem",marginTop:"0.2rem"}}>
    {steps.map((st,i)=>{
      const last=i===steps.length-1
      return (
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
  const col=accent||pal.sand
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

// ── Axes ─────────────────────────────────────────────────────────────────────
// A curve floating on two grey hairlines is a picture of a parabola; the same
// curve on a numbered frame is one that can be READ: where it cuts, how deep
// the vertex sits, what "c lifts it by 3" means in units. So these plots get
// a real frame, and the hard part is that the frame must not compete with the
// curve. Deliberately:
//   - the axis lines are recessive ink, never an accent colour
//   - the numbers wear a text token, not the curve's colour, so the eye still
//     reads the coloured thing as the subject
//   - the tick step is CHOSEN, not fixed: a step is picked so ticks land no
//     closer than about 26px apart, which is why one axis can label 5, 10
//     while the other labels every 2. A plot that labels every unit is a
//     ruler, not a graph.
//   - nothing is drawn outside the box, and the origin gets a single 0
//
// `sx` and `sy` are pixels per unit and are deliberately separate: most of
// these plots squash y, one of them drawing y at 0.38 of the x scale, so a
// tall curve still fits, and ticks that ignored that would be lies.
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
  // there is none: the y labels are right-aligned, so an origin 10px from the
  // left clips their leading digit, and an x axis close to the floor pushes
  // its labels out of the viewBox. Rather than dropping the numbers or faking
  // the origin, which would print lies, they move to the roomy side of the
  // axis.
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

// The closed hint button does not sit inert until clicked: a slow looping
// pulse-ring and a periodic bulb wiggle mark it as something to press, and
// the reveal is a small reward, with a gradient header bar, a spring-in bulb
// pop and a soft coloured shadow.
function HintButton({hint,dark,accent, onOpen}){
  const pal=P(dark)
  const [shown,setShown]=useState(false)
  if(!hint) return null
  const col=accent||pal.sand
  return (
    <div style={{marginBottom:"0.9rem"}}>
      {!shown?(
        <motion.button whileHover={{scale:1.05,y:-2}} whileTap={{scale:0.96}}
          animate={{boxShadow:[`0 0 0 0 ${col}00`,`0 0 0 7px ${col}22`,`0 0 0 0 ${col}00`]}}
          transition={{boxShadow:{duration:2.4,repeat:Infinity,ease:"easeInOut"}}}
          onClick={()=>{setShown(true);onOpen&&onOpen()}}
          style={{display:"flex",alignItems:"center",gap:"0.55rem",
            background:dark?`${col}14`:`${col}0a`,cursor:"pointer",
            border:`1.5px solid ${col}`,borderRadius:12,padding:"0.6rem 1.2rem",
            fontFamily:"'DM Mono',monospace",fontSize:"0.92rem",
            color:col,fontWeight:700,letterSpacing:"0.04em"}}>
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
                style={{fontSize:"1.15rem",display:"inline-block"}}>💡</motion.span>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.84rem",color:"#fff",
                fontWeight:800,textTransform:"uppercase",letterSpacing:"0.11em"}}>Hint</span>
            </div>
            {/* Three fixes, all of which work on hints that are plain strings
                so no call site has to change: the text steps up to 1.25rem,
                it arrives one sentence at a time instead of as a block, and
                anything an author marked with strong gets the tinted
                monospace pill the explanation panel already uses, so a
                formula inside a hint reads as a formula. */}
            <div className="hint-body" style={{background:dark?`${col}1c`:`${col}0d`,padding:"1.15rem 1.3rem",
              border:`1.5px solid ${col}`,borderTop:"none"}}>
              <style>{`.hint-body strong { font-family:'DM Mono',monospace; font-weight:800; padding:0 0.06em 0.06em; border-bottom:2.5px solid color-mix(in srgb, currentColor 38%, transparent); }`}</style>
              {/* Pi hands the hint over himself, and each sentence becomes
                  its own numbered beat, so a two-sentence hint reads as two
                  moves that can be made. Pi is silent here on purpose: the
                  text beside him IS the delivery, and a second voice over the
                  challenge coach would be two Pis at once. */}
              {/* A 0.72rem digit inside a 22px filled disc is too small to
                  read comfortably and too heavy to ignore, so it does the
                  worst of both: it pulls the eye off the sentence without
                  being legible itself. It also carries no information, since
                  two or three sentences read top to bottom are already in
                  order.

                  In its place, a thread: a hairline rail with a dot on each
                  beat, the same sequence expressed by position instead of by
                  notation. The last dot wears a soft ring, so the payoff line
                  is marked as the landing point without a word. Each marker
                  sits in a cell exactly one line-height tall and centres
                  inside it, so it lands on the first line at any type size
                  instead of being nudged there by a hand-tuned margin. */}
              {(() => {
                const parts = (Array.isArray(hint)
                  ? hint
                  : typeof hint==="string"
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
                              color:pal.ink,lineHeight:1.68,display:"block",flex:1,minWidth:0}}>{part}</span>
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

// Per-slide narration that never blocks. Pi has one short line about the
// slide's topic but never speaks on mount: it waits silently for the first
// move of the reader's own (a tap, a drag or a scroll) on that slide, then
// speaks once and gets out of the way. Nothing below it is ever gated: every
// slide is fully visible and interactive from the first frame whether or not
// Pi has spoken. Generic and shared by every slide from Trig_S0 to Trig_S8,
// and the same shape as QuadraticModule's `SlideIntro`, with the same shared
// `CoachGuide` companion and the same one-shot window-listener pattern.
function SlideIntro({ dark, beats }) {
  const [open, setOpen] = useState(false)
  const anchorRef = useRef(null)

  // Every slide already visited stays mounted, hidden with display:none, so
  // Previous keeps its answers. This intro arms a listener on `window`, which
  // does not care which slide is on screen: a click on Next is a pointerdown,
  // so the slide being left opens ITS intro while hidden, and its Coach
  // speaks with priority, which by design interrupts whatever else is
  // talking. Two guides then advance their beats against each other, each
  // killing the other's line, and the box on screen appears, dies mid
  // sentence and comes back. With eight or nine slides per module that
  // compounds.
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
      // A hidden slide stays armed and lets the visible one take the move.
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

// Anti-repeat picker for Pi's inline reaction lines, the same one as in
// QuadraticModule.jsx: small, self-contained, no dependencies. Pass a ref
// (useRef(-1)) local to the one call site so the exact same line never lands
// twice in a row at that spot.
function randomVariant(arr, ref) {
  if (!arr || arr.length === 0) return ""
  if (arr.length === 1) return arr[0]
  let idx = Math.floor(Math.random() * arr.length)
  if (idx === ref.current) idx = (idx + 1) % arr.length
  ref.current = idx
  return arr[idx]
}

// Warm, varied correct-answer lines for the shared `MCQ`'s inline feedback
// panel. Each one names the actual mechanics of this module, the unit circle,
// the sweeping angle, waves, rather than generic praise that could be dropped
// into any other module unchanged.
const TRIG_CORRECT_LINES = [
  "That came off the circle, not off a table. Completely different thing.",
  "You watched where the point actually goes. That is the whole method.",
  "That is the angle talking, and you heard it.",
  "You looked at the circle instead of the formula. That is the switch.",
  "That instinct is the entire reason the circle beats memorising.",
  "Nailed it. You read the shape of the wave, not a rule about it.",
  "Geometry, not guesswork.",
]

// Encouraging, never-scolding wrong-answer lines for the same panel.
const TRIG_WRONG_LINES = [
  "Nope. Go and stand where the point stands at that angle.",
  "Not that one. Which axis is that number even measuring?",
  "Not it, fair guess though. Trace the angle once more.",
  "Close, no. Which quadrant does that angle land in?",
  "Wrong, and nothing bad happens to you. Watch the point as the angle grows.",
  "Not that one. Watch the sweep, do not go hunting for a rule.",
]

// ── The challenge system ─────────────────────────────────────────────────────
// A question that announces itself with the same banner every time and then a
// line rolled from a pool of six generic teases is a dead spot: the line is
// not about the question and not about the lesson, and by the third one it
// stops being read. There is no such pool here.
//
// Two things take its place. A challenge declares what KIND of moment it is,
// a quick check, a trap, a prediction, the last one on this idea, so
// consecutive questions do not look identical. And `bridge` gives Pi a line
// written for THAT question, carrying over from what the slide has just
// taught. A challenge either has something worth saying or Pi says nothing.
const CHALLENGE_FLAVOURS = {
  work:    { icon:"🛠",  label:"Put it to work",          rule:"solid"  },
  quick:   { icon:"⚡",  label:"Quick one",               rule:"dotted" },
  trap:    { icon:"🪤",  label:"Mind the trap",           rule:"dashed" },
  predict: { icon:"🔮",  label:"Call it before you look", rule:"solid"  },
  listen:  { icon:"👂",  label:"Were you listening?",     rule:"dotted" },
  prove:   { icon:"🧾",  label:"Prove it",                rule:"double" },
  last:    { icon:"🏁",  label:"Last one on this",        rule:"solid"  },
}

// Pi hands over from the lesson to the test ABOVE the question, because it is
// about what has just been read rather than about a question not yet reached.
function CoachBridge({dark,bridge,answered}){
  if(answered||!bridge) return null
  return (
    <div style={{position:"relative",display:"flex",alignItems:"center",gap:"0.5rem",marginBottom:"0.75rem"}}>
      <Coach mood="challenge" message={bridge} size={58} showBubble autoSpeak speakOnVisible
        dark={dark}/>
    </div>
  )
}

// No line here says that the options are options. Such a line earns none of
// the reader's attention however well it is drawn, so what is left is what
// pays for itself: the hand-over above the arena, because it is about the
// lesson just left; the hint, because the reader asks for it; and `coachTip`,
// which these components accept and render under the question as Pi's read of
// what is being asked.

// Every slide in this file opened with the same inline eyebrow markup (DM
// Mono 0.82rem, uppercase, tracked), so it is extracted here once: a short
// coloured tick anchors the eyebrow in a flex row, and the label itself is a
// touch larger and more widely tracked. The heading under it is enlarged
// inline at each call site, because the headings differ per slide while the
// eyebrow never did.
function SlideEyebrow({ children, dark, color, center }) {
  const pal = P(dark)
  const col = color || pal.warm
  return (
    <div style={{display:"flex",alignItems:"center",gap:"0.55rem",marginBottom:"0.7rem",
      justifyContent:center?"center":"flex-start"}}>
      <div style={{width:"20px",height:"3px",borderRadius:"2px",background:col,flexShrink:0}}/>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",fontWeight:800,
        color:col,textTransform:"uppercase",letterSpacing:"0.14em"}}>
        {children}
      </div>
    </div>
  )
}

// Shared `MCQ`, backing every discrete question in every Learn slide from
// Trig_S0 to Trig_S8. Pi's reaction lives directly INSIDE this feedback
// panel, the one spot on screen guaranteed visible the instant an option is
// picked, since it is the panel the pick itself opens. A real, small,
// animated Coach instance reacts every time, correct or wrong, and still
// attempts speech through `autoSpeak` as a bonus, but the visible reaction
// never depends on that succeeding. Hint-on-request, inline recolour, inline
// feedback and wrong picks that do not lock are all kept; the tick or cross
// marker on the selected option is what makes the recolour literal rather
// than a plain colour swap.
//
// The question announces itself: a CHALLENGE banner, icon plus word plus
// gradient underline, makes it unmistakable that the slide has shifted from
// reading to being tested, the per-call label is demoted to a small filled
// pill beside it, and Pi opens with a varied one-liner before the first pick.
//
// `correctMsgRef` and `wrongMsgRef` are OPTIONAL shared refs. Created fresh
// inside each instance they only ever stop ONE question repeating itself; a
// slide mounting two questions answerable back to back can pass one shared
// pair so siblings draw from the same memory of what was just said.
// Single-question slides pass nothing and keep private refs.
//
//   `coachTip`  a method reminder (the rule that applies, the trap, what to
//               look at first) that REPLACES Pi's generic tease before the
//               first pick, which leaves the pool as the fallback, not the
//               norm
//   `takeaway`  the one generalisable line worth carrying to the next
//               question, set apart on its own tinted panel above the
//               reasoning rather than closing a paragraph
//
// `flavour` and `bridge` are both read in the body below. A call site passing
// one the component did not declare would be a ReferenceError that takes the
// whole slide down, so they are declared here rather than picked up from
// scope.
// ── The slide verdict ────────────────────────────────────────────────────────
// A slide would otherwise end the same way whether it was walked straight
// through or fought for twenty minutes. Every question on a slide reports how
// it went, first try or not, hint opened or not, and Pi reads that back at
// the foot of the slide.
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
  flavour="work",bridge,
  correctMsgRef:sharedCorrectRef,wrongMsgRef:sharedWrongRef}){
  const pal=P(dark)
  const [sel,setSel]=useState(null)
  const [shuffled]=useState(()=>{
    const idx=options.map((_,i)=>i)
    for(let i=idx.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[idx[i],idx[j]]=[idx[j],idx[i]]}
    return idx
  })
  const newCorrect=shuffled.indexOf(correct)
  const ok=sel===newCorrect
  const col=accent||pal.sand
  // Pi's reaction, computed once per pick rather than re-rolled on every
  // render, and reused as both the visible feedback header and the exact
  // string handed to the embedded Coach's `message` prop below.
  const [reaction,setReaction]=useState("")
  const localCorrectRef=useRef(-1)
  const localWrongRef=useRef(-1)
  const correctMsgRef=sharedCorrectRef||localCorrectRef
  const wrongMsgRef=sharedWrongRef||localWrongRef

  function pick(i){
    // Locked once correct, and re-tapping the option already selected does
    // nothing, so a double tap does not replay the sound and re-roll Pi's
    // line on top of itself. MCQ2 below carries the same guard.
    if(ok||sel===i) return // wrong picks stay open for another try
    setSel(i)
    const right = i===newCorrect
    playSound(right?"correct":"wrong")
    setReaction(right?randomVariant(TRIG_CORRECT_LINES,correctMsgRef):randomVariant(TRIG_WRONG_LINES,wrongMsgRef))
    onAnswer(right)
  }

  // The challenge is a self-contained arena: its own bordered, tinted panel
  // with a corner glow, the question in a card of its own at 1.55rem, and the
  // options in a responsive grid with one hue per letter, dealt in one at a
  // time. A question presented as small type followed by a plain list reads
  // as static and gets scrolled past. See _EXPLANATION_STANDARD.md.
  return (
    <div style={{position:"relative",overflow:"hidden",borderRadius:20,
      border:`2px solid ${col}4d`,padding:"1.25rem 1.35rem 1.35rem",marginTop:"1.2rem",
      background:dark?`linear-gradient(150deg, ${col}16, rgba(0,0,0,0.18) 62%)`
        :`linear-gradient(150deg, ${col}0f, rgba(255,255,255,0.7) 62%)`,
      boxShadow:dark?`0 10px 34px ${col}22`:`0 10px 30px ${col}1a`}}>
      <div aria-hidden="true" style={{position:"absolute",top:-70,right:-60,width:200,height:200,
        borderRadius:"50%",background:col,opacity:dark?0.14:0.09,filter:"blur(60px)",pointerEvents:"none"}}/>
      {/* Pi's hand-over from the lesson sits ABOVE the banner, and the banner
          itself is the shared TrigChallengeHead carrying this question's
          flavour, rather than a second hand-rolled copy of the same markup
          that could only ever say "CHALLENGE". */}
      <CoachBridge dark={dark} bridge={bridge} answered={sel!==null}/>
      <TrigChallengeHead dark={dark} col={col} topic={topic} flavour={flavour}/>
      <div style={{position:"relative",borderRadius:15,padding:"0.95rem 1.1rem",
        border:`1.5px solid ${col}45`,background:dark?"rgba(0,0,0,0.22)":"rgba(255,255,255,0.72)",
        marginBottom:"1rem"}}>
        <AskBlock node={q} col={col} dark={dark}/>
        {/* Question first, then Pi's read of it, inside the same card as a
            quiet line rather than a second portrait talking over the
            first. */}
        {/* Pi's read of the question, under the ask. Without this render
            `coachTip` is destructured and shown nowhere, and every read
            written into the banks goes unseen. */}
        <CoachRead tip={coachTip} dark={dark} col={col} id="trig-mcq"/>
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
          let bg=dark?"rgba(255,255,255,0.03)":"#fff", brd=`${hue}55`, txt=pal.ink, fw=600, sh="none"
          if(isCorrectPick){ bg=dark?"rgba(45,90,78,0.24)":"rgba(45,90,78,0.1)"; brd=pal.sage; txt=pal.sage; fw=800; sh="0 6px 20px rgba(45,90,78,0.28)" }
          if(isWrongPick){ bg=dark?"rgba(163,45,45,0.22)":"rgba(163,45,45,0.08)"; brd="#A32D2D"; txt="#A32D2D"; sh="0 6px 20px rgba(163,45,45,0.22)" }
          return (
            <motion.button key={i}
              initial={{opacity:0,y:14,scale:0.97}}
              animate={isWrongPick?{opacity:1,y:0,scale:1,x:[0,-7,7,-5,5,0]}:{opacity:dimmed?0.55:1,y:0,scale:1,x:0}}
              transition={isWrongPick?{x:{duration:0.42}}:{delay:0.06+i*0.07,type:"spring",stiffness:290,damping:22}}
              whileHover={!ok?{y:-3,scale:1.02,boxShadow:`0 10px 24px ${hue}3d`}:{}}
              whileTap={!ok?{scale:0.975}:{}}
              onClick={()=>pick(i)}
              style={{padding:"0.95rem 1.05rem",borderRadius:15,border:`2px solid ${brd}`,textAlign:"left",
                fontSize:"1.18rem",lineHeight:1.4,cursor:ok?"default":"pointer",background:bg,color:txt,fontWeight:fw,
                display:"flex",alignItems:"center",gap:"0.8rem",width:"100%",fontFamily:"inherit",
                boxShadow:sh}}>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",width:36,height:36,flexShrink:0,
                fontWeight:800,display:"flex",alignItems:"center",justifyContent:"center",borderRadius:12,
                background:isCorrectPick?pal.sage:isWrongPick?"#A32D2D":`${hue}1f`,
                border:`1.5px solid ${isCorrectPick?pal.sage:isWrongPick?"#A32D2D":`${hue}80`}`,
                color:(isCorrectPick||isWrongPick)?"#fff":hue}}>
                {isCorrectPick?"✓":isWrongPick?"✗":String.fromCharCode(65+i)}
              </span>
              <span style={{minWidth:0}}>{opt}</span>
            </motion.button>
          )
        })}
      </div>
      {sel!==null&&(
        <motion.div initial={{opacity:0,y:ok?-4:4}} animate={{opacity:1,y:0}}
          style={{position:"relative",marginTop:"1rem",padding:"1.05rem 1.2rem",borderRadius:14,
            background:ok?(dark?"rgba(45,90,78,0.15)":"rgba(45,90,78,0.08)"):(dark?"rgba(163,45,45,0.15)":"rgba(163,45,45,0.08)"),
            border:`2px solid ${ok?"#2D5A4E":"#A32D2D"}`,
            display:"flex",flexDirection:"column",gap:"0.7rem",
            boxShadow:ok?"0 6px 22px rgba(45,90,78,0.18)":"0 6px 22px rgba(163,45,45,0.15)"}}>
          <Coach mood={ok?"correct":"wrong"} message={reaction || (ok?"Correct!":"Not quite")} size={50} showBubble={true} autoSpeak dark={dark}/>
          {/* The point first, the working under it. This module shows the
              worked explanation on a wrong pick too, which is a nudge and not
              a spoiler since the question stays open to retry, and the
              takeaway follows the same rule: it is what a reader who has just
              missed the question needs most. Both branches render the shared
              TrigKeep rather than a second copy of this markup. */}
          <TrigKeep dark={dark}>{takeaway}</TrigKeep>
          <ExplainPanel dark={dark}>{explanation}</ExplainPanel>
        </motion.div>
      )}
    </div>
  )
}

// A labeled header separates the coach's reaction from the reasoning, and the
// scoped rule below turns every <strong> already written into these
// explanations into a monospace tinted pill in ITS OWN inline colour, so
// computed values pop out of the prose with no content rewriting. The body is
// set large, because the reader has earned the block by answering. A grey
// pill around a value would chop the sentence into pieces and say only "this
// is a number", so the value keeps its monospace and gains a coloured rule
// underneath, staying inside the sentence that gives it meaning. The header
// is not the opening of the block either: the takeaway states the point above
// it, so this reads as how the point follows rather than as the explanation's
// title.
function ExplainPanel({dark, children}) {
  const pal = P(dark)
  return (
    <div className="mcq-explain">
      <style>{`.mcq-explain strong { font-family:'DM Mono',monospace; font-weight:800; padding:0 0.06em 0.06em; border-bottom:2.5px solid color-mix(in srgb, currentColor 38%, transparent); }`}</style>
      <div style={{display:"flex",alignItems:"center",gap:"0.4rem",marginBottom:"0.55rem"}}>
        <span style={{fontSize:"1.05rem"}}>📐</span>
        <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.86rem",fontWeight:800,
          letterSpacing:"0.12em",textTransform:"uppercase",color:pal.sageT}}>How it follows</span>
      </div>
      <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75}}>
        {children}
      </div>
    </div>
  )
}




// The three small shared pieces of the arena, so MCQ, NumQ and MCQ2 do not
// each carry their own copy of the banner, the question card and the status
// rail. The head takes `flavour` rather than having a second component bolted
// on beside it: the fixed icon and "CHALLENGE" pair becomes the icon and
// label of the kind of moment this question is, and the underline changes
// weight with it, so two questions in a row are visibly different objects.
// `flavour` defaults to "work", so a call site that passes none renders
// exactly as it did before the prop existed.
function TrigChallengeHead({dark,col,topic,flavour="work"}){
  const c=col||P(dark).sand
  const FLAV=CHALLENGE_FLAVOURS[flavour]||CHALLENGE_FLAVOURS.work
  return (<>
    <div style={{position:"relative",display:"flex",alignItems:"center",justifyContent:"space-between",
      flexWrap:"wrap",gap:"0.5rem",marginBottom:"0.7rem"}}>
      <div style={{display:"flex",alignItems:"center",gap:"0.55rem"}}>
        <motion.span initial={{scale:0,rotate:-20}} animate={{scale:1,rotate:0}}
          transition={{type:"spring",stiffness:380,damping:16}}
          style={{fontSize:"1.35rem",display:"inline-block"}}>{FLAV.icon}</motion.span>
        <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",fontWeight:800,
          letterSpacing:"0.1em",textTransform:"uppercase",color:c}}>{FLAV.label}</span>
      </div>
      {topic&&(
        <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.78rem",fontWeight:700,
          letterSpacing:"0.06em",textTransform:"uppercase",color:dark?"#0b0a08":"#fff",
          background:c,padding:"0.22rem 0.6rem",borderRadius:20}}>{topic}</span>
      )}
    </div>
    {FLAV.rule==="solid"
      ? <div style={{position:"relative",height:3,width:"100%",borderRadius:2,marginBottom:"0.9rem",
          background:`linear-gradient(90deg, ${c}, ${c}00)`}}/>
      : <div style={{position:"relative",height:0,width:"100%",marginBottom:"0.9rem",
          borderTop:`${FLAV.rule==="double"?4:3}px ${FLAV.rule} ${c}`,opacity:0.7}}/>}
  </>)
}





// The one sentence worth carrying leads, at heading size, directly under Pi's
// reaction, and on a wrong answer too: somebody who has just missed the
// question is the reader who most needs the point stated outright before the
// working shows where it comes from.
function TrigKeep({dark,children}){
  const pal=P(dark)
  if(!children) return null
  return (
    <motion.div initial={{opacity:0,y:-5}} animate={{opacity:1,y:0}}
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
  )
}


// ── S0: Module intro, concept hook, no UI-mechanic instructions ───────────────
// The concept hook before the first playground. It introduces the CONCEPT
// only, in plain language, before any interactive control has been seen, so
// nothing here tells the reader to drag or tap anything. The layout is a
// single clock-face dial rather than three cards, one big card and three
// more: the real-world examples sit around its rim like hour markers, and the
// core idea sits at its centre.
function Trig_S0({next,dark}){
  const pal=P(dark)
  const MARKERS=[
    {icon:"🎡",label:"A Ferris wheel",angle:-90},
    {icon:"🕰️",label:"A clock's hands",angle:30},
    {icon:"🎵",label:"A sound wave",angle:150},
  ]
  const BUILD=[
    {icon:"⊙",text:<>Read <strong style={{color:pal.warmT}}>cos</strong> and <strong style={{color:pal.sageT}}>sin</strong> straight off a circle. No table, ever</>},
    {icon:"🌊",text:"Take any wave apart, sound or light or current, into four numbers"},
    {icon:"✨",text:"Watch e^(iπ)+1=0 come out true instead of being told to believe it"},
  ]
  return <>
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:"All of this is one point going round a circle. That is the whole module." },
    ]}/>

    <motion.div initial={{opacity:0,y:-6}} animate={{opacity:1,y:0}}>
      <SlideEyebrow dark={dark} color={pal.warm} center>Before we touch anything</SlideEyebrow>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.81rem",fontWeight:800,letterSpacing:"-0.015em",
        color:pal.ink,lineHeight:1.25,marginBottom:"1.35rem",textAlign:"center"}}>
        What do a wheel, a clock, and a sound wave have in common?
      </div>
    </motion.div>

    {/* The dial, one hero visual. Real-world examples sit on its rim like
        hour markers; the core idea sits at its center. Nothing here is a card
        in a row. */}
    <motion.div initial={{opacity:0,scale:0.9}} animate={{opacity:1,scale:1}}
      transition={{delay:0.1,type:"spring",stiffness:200,damping:20}}
      style={{position:"relative",width:"min(88vw, 360px)",aspectRatio:"1/1",
        margin:"0 auto 1.3rem"}}>

      {/* rim + face */}
      <svg viewBox="0 0 200 200" width="100%" height="100%" style={{position:"absolute",inset:0}}>
        <circle cx="100" cy="100" r="82" fill="none" stroke={pal.bdr} strokeWidth={2}/>
        <circle cx="100" cy="100" r="82" fill="none" stroke={pal.warm} strokeWidth={2} strokeDasharray="2,7" opacity={0.6}/>
        {/* faint hour ticks all the way around, clock-style */}
        {Array.from({length:12}).map((_,i)=>{
          const a=(i/12)*2*Math.PI
          const x1=100+72*Math.cos(a), y1=100+72*Math.sin(a)
          const x2=100+80*Math.cos(a), y2=100+80*Math.sin(a)
          return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke={pal.bdr} strokeWidth={1.5}/>
        })}
        {/* the sweeping radius: one point, going around, forever */}
        <motion.g animate={{rotate:360}} transition={{duration:9,repeat:Infinity,ease:"linear"}}
          style={{transformOrigin:"100px 100px"}}>
          <line x1="100" y1="100" x2="100" y2="22" stroke={pal.warm} strokeWidth={2.5} strokeLinecap="round"/>
          <circle cx="100" cy="22" r="6.5" fill={pal.warm} stroke={dark?"#12100c":"#fff"} strokeWidth={2}/>
        </motion.g>
      </svg>

      {/* the core concept, dead center of the dial */}
      <div style={{position:"absolute",left:"50%",top:"50%",transform:"translate(-50%,-50%)",
        width:"58%",textAlign:"center",pointerEvents:"none"}}>
        {/* The mathematical object is the hero. This pair IS the whole
            module, so it gets hero weight at the centre of the dial instead
            of sitting at caption size. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.45rem,6.4vw,2.05rem)",
          color:pal.ink,fontWeight:800,letterSpacing:"-0.02em",lineHeight:1.12}}>
          (<span style={{color:pal.warmT}}>cos θ</span>, <span style={{color:pal.sageT}}>sin θ</span>)
        </div>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.98rem",color:pal.ink2,
          marginTop:"0.45rem",letterSpacing:"0.02em",lineHeight:1.4}}>
          where that point is
        </div>
      </div>

      {/* the three real-world examples, planted around the rim like hour
          markers */}
      {MARKERS.map((m,i)=>{
        const rad=(m.angle*Math.PI)/180
        const left=50+45*Math.cos(rad), top=50+45*Math.sin(rad)
        return (
          <motion.div key={m.label}
            initial={{opacity:0,scale:0.6}} animate={{opacity:1,scale:1}}
            transition={{delay:0.5+i*0.15,type:"spring",stiffness:300}}
            style={{position:"absolute",left:`${left}%`,top:`${top}%`,
              transform:"translate(-50%,-50%)",display:"flex",flexDirection:"column",
              alignItems:"center",gap:"0.15rem",width:"5.6rem"}}>
            <div style={{width:"2.6rem",height:"2.6rem",borderRadius:"50%",
              display:"flex",alignItems:"center",justifyContent:"center",fontSize:"1.3rem",
              background:pal.card,border:`1.5px solid ${pal.bdr}`,
              boxShadow:dark?"0 3px 12px rgba(0,0,0,0.4)":"0 3px 10px rgba(0,0,0,0.1)"}}>
              {m.icon}
            </div>
            <div style={{fontSize:"0.92rem",color:pal.ink2,fontWeight:600,textAlign:"center",lineHeight:1.25}}>
              {m.label}
            </div>
          </motion.div>
        )
      })}
    </motion.div>

    <motion.div initial={{opacity:0}} animate={{opacity:1}} transition={{delay:0.9}}
      style={{textAlign:"center",fontSize:"1.18rem",color:pal.ink2,marginBottom:"1.2rem",lineHeight:1.6}}>
      All three are the <strong style={{color:pal.warmT}}>same rotation</strong>, read off the dial from a different angle.
    </motion.div>

    {/* What is ahead: a short vertical list, not a row of matching cards */}
    <motion.div initial={{opacity:0}} animate={{opacity:1}} transition={{delay:1.05}}
      style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",color:pal.sandT,
        textTransform:"uppercase",letterSpacing:"0.1em",marginBottom:"0.5rem"}}>
      Once the dial reads easily
    </motion.div>
    <div style={{display:"flex",flexDirection:"column",gap:"0",marginBottom:"1rem"}}>
      {BUILD.map((c,i)=>(
        <motion.div key={i} initial={{opacity:0,x:-10}} animate={{opacity:1,x:0}} transition={{delay:1.15+i*0.1}}
          style={{display:"flex",alignItems:"center",gap:"0.9rem",padding:"0.55rem 0.1rem",
            borderBottom:i<BUILD.length-1?`1px dashed ${pal.bdr}`:"none"}}>
          <div style={{fontSize:"1.35rem",flexShrink:0,width:"1.7rem",textAlign:"center"}}>{c.icon}</div>
          <div style={{fontSize:"1.15rem",color:pal.ink,lineHeight:1.55}}>{c.text}</div>
        </motion.div>
      ))}
    </div>

    <div style={{textAlign:"center",fontSize:"1.05rem",color:pal.ink2,fontStyle:"italic",marginBottom:"0.4rem"}}>
      Nothing here gets explained at you. You drag it first.
    </div>

    <Next dark={dark} onClick={next}/>
  </>
}



// ── S1: Unit circle ──────────────────────────────────────────────────────────
function Trig_S1({next,dark}){
  const pal=P(dark)
  const[theta,setTheta]=useState(Math.PI/4)
  const[ans,setAns]=useState(null)
  const ok=ans
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",8000)},[])

  // Optional auto-preview, off by default: the learner drives the angle by
  // dragging the point.
  const[auto,setAuto]=useState(false)
  const[dragging,setDragging]=useState(false)
  const[hasDragged,setHasDragged]=useState(false)
  const tickRef=useRef(null)
  const svgRef=useRef(null)
  useEffect(()=>{
    if(!auto)return
    tickRef.current=setInterval(()=>setTheta(t=>(t+0.012)%(Math.PI*2)),40)
    return()=>clearInterval(tickRef.current)
  },[auto])

  const W=300,H=300,cx=150,cy=150,r=108
  const px=cx+r*Math.cos(-theta)
  const py=cy+r*Math.sin(-theta)
  const cosV=Math.cos(theta),sinV=Math.sin(theta)
  const thetaDeg=Math.round(theta*180/Math.PI)

  // Quadrant color
  const qCol=thetaDeg<=90?"#d04808":thetaDeg<=180?pal.sage:thetaDeg<=270?"#7050d0":"#2060c0"
  const springT=dragging?{duration:0}:{type:"spring",stiffness:90,damping:15}

  function angleFromClient(clientX,clientY){
    const svg=svgRef.current
    if(!svg) return theta
    const rect=svg.getBoundingClientRect()
    const scaleX=W/rect.width,scaleY=H/rect.height
    const x=(clientX-rect.left)*scaleX,y=(clientY-rect.top)*scaleY
    let a=-Math.atan2(y-cy,x-cx)
    if(a<0) a+=Math.PI*2
    return a
  }
  function onDragDown(e){
    e.currentTarget.setPointerCapture(e.pointerId)
    setAuto(false); setDragging(true); setHasDragged(true)
    setTheta(angleFromClient(e.clientX,e.clientY))
  }
  function onDragMove(e){ if(dragging) setTheta(angleFromClient(e.clientX,e.clientY)) }
  function onDragUp(){ setDragging(false) }

  return <>
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:"cos and sin are nothing more than where that point lands." },
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={pal.warm}>Trigonometry</SlideEyebrow>
      <div style={{borderLeft:`5px solid ${pal.warm}`,paddingLeft:"1.2rem",marginBottom:"1.1rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.81rem",fontWeight:800,letterSpacing:"-0.015em",
          color:pal.ink,lineHeight:1.25,marginBottom:"0.6rem"}}>
          They taught you sin and cos using triangles.
          <span style={{color:pal.warmT}}> That's not what they are.</span>
        </div>
        {/* One paragraph here would carry four beats, a triangle metaphor,
            the definition and a list of applications. Lead line plus two
            chips: same substance, one idea at a time. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.22rem",
          color:pal.ink,lineHeight:1.75,marginBottom:"0.6rem"}}>
          A triangle is a frozen moment. sin and cos describe{" "}
          <strong style={{color:pal.warmT}}>rotation</strong>: where a point ends up
          after spinning around a circle.
        </div>
        <div style={{display:"flex",gap:"0.45rem",flexWrap:"wrap"}}>
          {["waves","sound","electricity","light","orbits"].map(w=>(
            <span key={w} style={{fontFamily:"'DM Mono',monospace",fontSize:"0.92rem",fontWeight:700,
              color:pal.warmT,background:dark?`${pal.warm}1c`:`${pal.warm}12`,
              border:`1px solid ${pal.warm}66`,borderRadius:16,padding:"0.2rem 0.62rem"}}>{w}</span>
          ))}
          <span style={{fontSize:"1.02rem",color:pal.ink2,alignSelf:"center"}}>all come from this one idea</span>
        </div>
      </div>
    </motion.div>

    {/* The hero is the coordinate pair itself, live, popping on every change,
        with the two words of instruction on a pill instead of a sentence
        buried in the readout strip below the graph. */}
    <motion.div initial={{opacity:0,y:-6}} animate={{opacity:1,y:0}} transition={{delay:0.1}}
      style={{textAlign:"center",marginBottom:"0.9rem"}}>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.3rem",fontWeight:800,
        color:pal.ink,lineHeight:1.15,letterSpacing:"-0.02em"}}>
        (<motion.span key={`c${cosV.toFixed(2)}`} initial={{scale:1.18}} animate={{scale:1}}
          transition={{type:"spring",stiffness:420,damping:18}}
          style={{display:"inline-block",color:pal.warmT}}>{cosV.toFixed(2)}</motion.span>
        ,{" "}
        <motion.span key={`s${sinV.toFixed(2)}`} initial={{scale:1.18}} animate={{scale:1}}
          transition={{type:"spring",stiffness:420,damping:18}}
          style={{display:"inline-block",color:pal.sageT}}>{sinV.toFixed(2)}</motion.span>)
      </div>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.02rem",color:pal.ink2,marginTop:"0.25rem"}}>
        = (<span style={{color:pal.warmT}}>cos</span> <span style={{color:qCol,fontWeight:700}}>{thetaDeg}°</span>,{" "}
        <span style={{color:pal.sageT}}>sin</span> <span style={{color:qCol,fontWeight:700}}>{thetaDeg}°</span>)
      </div>
      {!hasDragged&&(
        <div style={{display:"inline-flex",alignItems:"center",gap:"0.5rem",marginTop:"0.7rem",
          fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:800,
          letterSpacing:"0.08em",textTransform:"uppercase",color:pal.warmT,
          background:dark?`${pal.warm}22`:`${pal.warm}12`,border:`1.5px solid ${pal.warm}`,
          borderRadius:20,padding:"0.42rem 1rem"}}>
          <motion.span animate={{rotate:[0,360]}} transition={{duration:2.6,repeat:Infinity,ease:"linear"}}
            style={{display:"inline-block"}}>↻</motion.span>
          Spin the point
        </div>
      )}
    </motion.div>

    {/* ── Interactive circle: warm card, no dark bg ── */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.15}}
      style={{borderRadius:18,overflow:"hidden",marginBottom:"1rem",
        border:`2px solid ${qCol}55`,
        boxShadow:dark?`0 8px 40px ${qCol}33`:`0 8px 32px ${qCol}22`,
        transition:"border-color 0.5s,box-shadow 0.5s"}}>

      {/* Coloured header: changes with quadrant */}
      <motion.div
        animate={{background:
          thetaDeg<=90?"linear-gradient(135deg,#7a3010,#b04820)":
          thetaDeg<=180?"linear-gradient(135deg,#1a3a28,#2a5e3e)":
          thetaDeg<=270?"linear-gradient(135deg,#2a1840,#4a2870)":
          "linear-gradient(135deg,#0e2040,#1a3868)"
        }}
        transition={{duration:0.4}}
        style={{padding:"0.85rem 1.3rem",
          display:"flex",justifyContent:"space-between",alignItems:"center"}}>
        <div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",
            color:"rgba(255,255,255,0.7)",marginBottom:"0.12rem"}}>
            Unit circle · θ = {thetaDeg}°
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.12rem",
            color:"#fff",fontWeight:700}}>
            {thetaDeg<=90?"Quadrant 1: both positive":
             thetaDeg<=180?"Quadrant 2: cos negative":
             thetaDeg<=270?"Quadrant 3: both negative":
             "Quadrant 4: sin negative"}
          </div>
        </div>
        {/* These two readouts carry one colour per function, matching each
            one's dashed projection line, so a number and its picture always
            agree. Swapping colour with their own sign instead turns a
            negative cos green, which is exactly sin's colour and the same
            green as the sin projection line in the graph below. */}
        <div style={{display:"flex",gap:"1rem"}}>
          <div style={{textAlign:"center"}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.85rem",
              color:"rgba(255,255,255,0.62)"}}>cos θ</div>
            <div style={{color:"#f0a060",
              fontFamily:"'Fraunces',serif",fontSize:"1.6rem",fontWeight:700,lineHeight:1}}>
              {cosV.toFixed(3)}
            </div>
          </div>
          <div style={{textAlign:"center"}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.85rem",
              color:"rgba(255,255,255,0.62)"}}>sin θ</div>
            <div style={{color:"#80e0b0",
              fontFamily:"'Fraunces',serif",fontSize:"1.6rem",fontWeight:700,lineHeight:1}}>
              {sinV.toFixed(3)}
            </div>
          </div>
        </div>
      </motion.div>

      {/* SVG, light background */}
      <div style={{background:dark?"#1a1610":"#faf7f0"}}>
        {/* Grab anywhere in the diagram and drag: the point IS θ, so no
            separate slider is needed */}
        <svg ref={svgRef} viewBox={`0 0 ${W} ${H}`} width="100%"
          style={{display:"block",cursor:dragging?"grabbing":"grab",touchAction:"none"}}
          onPointerDown={onDragDown} onPointerMove={onDragMove}
          onPointerUp={onDragUp} onPointerCancel={onDragUp}>
          {/* Invisible full-canvas hit area so a tap anywhere, not only
              exactly on the dot, grabs it */}
          <rect x={0} y={0} width={W} height={H} fill="transparent"/>
          {/* Subtle grid */}
          {[-1,-0.5,0.5,1].map(v=>[
            <line key={`h${v}`} x1={cx+r*v} y1={20} x2={cx+r*v} y2={H-20}
              stroke={dark?"rgba(255,255,255,0.05)":"rgba(0,0,0,0.04)"} strokeWidth={1}/>,
            <line key={`vv${v}`} x1={20} y1={cy+r*v} x2={W-20} y2={cy+r*v}
              stroke={dark?"rgba(255,255,255,0.05)":"rgba(0,0,0,0.04)"} strokeWidth={1}/>
          ])}

          {/* Quadrant fill */}
          <motion.path
 initial={{fill:qCol}}            d={`M ${cx},${cy} L ${cx+(cosV>0?r:-r)},${cy} A ${r},${r} 0 ${Math.abs(theta%(Math.PI*2))>Math.PI?1:0},0 ${px},${py} Z`}
            animate={{fill:qCol}} transition={{duration:0.4}}
            opacity={0.08}/>

          {/* This is the unit circle where a drawn frame pays off most
              plainly: the slide's entire job is reading cos and sin AS
              LENGTHS off the two dashed projections, and the live readouts
              are decimals, so two hairlines with a lone −1 and 1 caption are
              not enough. The circle has radius r, so one unit is exactly r
              pixels in BOTH directions; minPx is opened up to 40 so the step
              lands on 0.5 rather than 0.25. */}
          <Axes ox={cx} oy={cy} W={W} H={H} sx={r} sy={r} dark={dark} minPx={40}/>

          {/* Unit circle */}
          <circle cx={cx} cy={cy} r={r} fill="none"
            stroke={dark?"rgba(255,255,255,0.2)":"rgba(0,0,0,0.15)"} strokeWidth={2}/>

          {/* Trailing arc: shows the path swept */}
          <path d={`M ${cx+r},${cy} A ${r},${r} 0 ${theta>Math.PI?1:0},0 ${px},${py}`}
            fill="none" stroke={qCol} strokeWidth={3} opacity={0.35} strokeLinecap="round"/>

          {/* cos projection */}
          <motion.line initial={{x2:px,y2:py,y1:py}} x1={cx} y1={py} x2={px} y2={py}
            stroke={pal.warm} strokeWidth={3} strokeDasharray="7,4" opacity={0.9}
            animate={{x2:px,y2:py,y1:py}} transition={springT}/>
          {/* sin projection */}
          <motion.line initial={{x1:px,x2:px,y2:py}} x1={px} y1={cy} x2={px} y2={py}
            stroke={pal.sage} strokeWidth={3} strokeDasharray="7,4" opacity={0.9}
            animate={{x1:px,x2:px,y2:py}} transition={springT}/>
          {/* Radius */}
          <motion.line initial={{x2:px,y2:py}} x1={cx} y1={cy} x2={px} y2={py}
            stroke={dark?"rgba(255,255,255,0.55)":"rgba(0,0,0,0.4)"} strokeWidth={2.5}
            animate={{x2:px,y2:py}} transition={springT}/>

          {/* Angle arc */}
          <path d={`M ${cx+32},${cy} A 32,32 0 ${theta>Math.PI?1:0},0 ${cx+32*Math.cos(-theta)},${cy+32*Math.sin(-theta)}`}
            fill="none" stroke={qCol} strokeWidth={2} opacity={0.6}/>
          <text x={cx+46*Math.cos(-theta/2)} y={cy-46*Math.sin(theta/2)+5}
            fontSize={15} fontFamily="DM Mono"
            fill={qCol} textAnchor="middle" fontWeight={700}>θ</text>

          {/* Glow behind point */}
          <motion.circle initial={{cx:px,cy:py}} cx={px} cy={py} r={22}
            fill={qCol} opacity={0.14}
            animate={{cx:px,cy:py}} transition={springT}/>
          {/* The affordance is visual. A halo breathes under the handle until
              the first drag, in place of a sentence under the graph asking
              for one. */}
          {!hasDragged&&!auto&&(
            <motion.circle initial={{r:16,opacity:0.8}} cx={px} cy={py} r={16} fill="none" stroke={qCol} strokeWidth={2.5}
              animate={{r:[16,30,16],opacity:[0.8,0,0.8]}}
              transition={{duration:1.9,repeat:Infinity,ease:"easeOut"}}/>
          )}
          {/* Point: drag this, or anywhere in the circle, to set θ
              directly */}
          <motion.circle initial={{cx:px,cy:py}} cx={px} cy={py} r={12}
            fill={qCol} stroke={dark?"#1a1610":"#faf7f0"} strokeWidth={3}
            animate={{cx:px,cy:py}} transition={springT}/>

          {/* Live coordinate labels: values meant to be watched sit at 18px
              and up, not at axis-number size. */}
          <motion.text
            animate={{x:(cx+px)/2,y:py+(sinV<=0?24:-14)}}
            transition={springT}
            fontSize={19} fontFamily="Fraunces,serif"
            fill={pal.warm} fontWeight={700} textAnchor="middle"
            stroke={dark?"#1a1610":"#faf7f0"} strokeWidth={3} paintOrder="stroke">
            {cosV.toFixed(2)}
          </motion.text>
          <motion.text
            animate={{x:px+(cosV>=0?19:-19),y:(cy+py)/2+5}}
            transition={springT}
            fontSize={19} fontFamily="Fraunces,serif"
            fill={pal.sage} fontWeight={700} textAnchor={cosV>=0?"start":"end"}
            stroke={dark?"#1a1610":"#faf7f0"} strokeWidth={3} paintOrder="stroke">
            {sinV.toFixed(2)}
          </motion.text>
        </svg>
      </div>

      {/* Readout: no separate slider, the point above IS the control */}
      <div style={{padding:"0.8rem 1.2rem",
        background:dark?"rgba(0,0,0,0.1)":"rgba(255,255,255,0.8)",
        borderTop:`1px solid ${dark?"rgba(255,255,255,0.05)":"rgba(0,0,0,0.05)"}`}}>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center"}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
            color:pal.ink2,lineHeight:1.6}}>
            {!hasDragged&&!auto&&<span style={{color:qCol,fontWeight:700}}>Where does the point land?</span>}
            {hasDragged&&!auto&&thetaDeg<=5&&"Starting point (1,0). cos=1, sin=0."}
            {hasDragged&&!auto&&thetaDeg>5&&thetaDeg<=90&&`Q1: both positive. x=${cosV.toFixed(2)}, y=${sinV.toFixed(2)}.`}
            {hasDragged&&!auto&&thetaDeg>90&&thetaDeg<=180&&"Q2: x goes negative, so cos is negative."}
            {hasDragged&&!auto&&thetaDeg>180&&thetaDeg<=270&&"Q3: both negative, below and left."}
            {hasDragged&&!auto&&thetaDeg>270&&"Q4: x positive again, y still negative."}
            {auto&&<span style={{color:qCol,fontWeight:700}}>Rotating on its own. Drag to take control.</span>}
          </div>
          {/* "Auto" names a mode, not an action, so the only way to find out
              what the control does is to press it. The label says what it
              does instead, and at 0.95rem it is legible beside the 1.15rem
              line next to it rather than reading as fine print. */}
          {!auto&&<motion.button whileHover={{scale:1.05}} whileTap={{scale:0.95}}
            onClick={()=>setAuto(true)}
            style={{background:"none",border:`1.5px solid ${pal.bdr}`,borderRadius:8,
              padding:"0.3rem 0.8rem",fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",
              color:pal.ink2,cursor:"pointer",flexShrink:0,marginLeft:"0.8rem"}}>
            Spin it for me
          </motion.button>}
        </div>

        {/* The card under this slide claims cos²θ+sin²θ=1 is "just
            Pythagoras", and this strip is what shows it HOLDING: it
            recomputes from the two live values while the point is dragged,
            both squares swing wildly, and the total never moves off 1.000.
            The invariant becomes something to watch refuse to change, which
            is the whole point of the identity. */}
        <div style={{marginTop:"0.7rem",display:"flex",alignItems:"center",justifyContent:"center",
          gap:"0.45rem",flexWrap:"wrap",padding:"0.6rem 0.8rem",borderRadius:12,
          background:dark?"rgba(168,137,62,0.13)":"rgba(168,137,62,0.08)",
          border:`1.5px solid ${pal.sand}`}}>
          <motion.span key={`cq${cosV.toFixed(2)}`} initial={{scale:1.2}} animate={{scale:1}}
            transition={{type:"spring",stiffness:420,damping:18}}
            style={{display:"inline-block",fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",
              fontWeight:800,color:pal.warmT}}>
            {(cosV*cosV).toFixed(3)}
          </motion.span>
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.1rem",color:pal.ink2}}>+</span>
          <motion.span key={`sq${sinV.toFixed(2)}`} initial={{scale:1.2}} animate={{scale:1}}
            transition={{type:"spring",stiffness:420,damping:18}}
            style={{display:"inline-block",fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",
              fontWeight:800,color:pal.sageT}}>
            {(sinV*sinV).toFixed(3)}
          </motion.span>
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.1rem",color:pal.ink2}}>=</span>
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.55rem",fontWeight:800,color:pal.sandT}}>
            {(cosV*cosV+sinV*sinV).toFixed(3)}
          </span>
          <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.05rem",fontWeight:700,color:pal.sandT}}>
            always
          </span>
        </div>
        {/* A playground states what it PROVES, not just what it does. One
            line, and it names the thing to keep an eye on. */}
        <div style={{marginTop:"0.5rem",textAlign:"center",fontSize:"1.15rem",
          color:pal.ink2,lineHeight:1.6}}>
          Spin anywhere you like: <b style={{color:pal.warmT,fontWeight:800}}>both squares</b> swing,
          the <b style={{color:pal.sandT,fontWeight:800}}>total</b> never leaves 1.000.
        </div>
      </div>
    </motion.div>

    {/* This slide's load-bearing idea is a DEFINITION, and as a small caption
        under the live pair, or as the LevelBadge at the very bottom after the
        question is already answered, it is barely readable. It gets hero
        treatment here: the two equations at 2.3rem in the colours their own
        dashed projection lines wear in the graph, what they MEAN in plain
        words, and the line about when to reach for it that turns a definition
        into a tool. */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.28}}
      style={{borderRadius:16,marginBottom:"1rem",overflow:"hidden",
        border:`2px solid ${pal.sand}`,
        boxShadow:dark?`0 6px 26px ${pal.sand}30`:`0 6px 20px ${pal.sand}22`}}>
      <div style={{background:`linear-gradient(120deg, ${pal.sand}, ${pal.sand}bb)`,
        padding:"0.6rem 1.2rem",fontFamily:"'DM Mono',monospace",fontSize:"0.84rem",
        fontWeight:800,letterSpacing:"0.12em",textTransform:"uppercase",color:"#fff"}}>
        The definition, not a formula
      </div>
      <div style={{padding:"1.1rem 1.25rem",background:dark?`${pal.sand}12`:`${pal.sand}08`}}>
        <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(190px,1fr))",gap:"0.7rem"}}>
          {[
            {col:pal.warm,eq:<>cos θ = <em style={{fontStyle:"normal"}}>x</em></>,
             say:<>how far <b style={{color:pal.warmT,fontWeight:800}}>across</b> the point sits</>},
            {col:pal.sage,eq:<>sin θ = <em style={{fontStyle:"normal"}}>y</em></>,
             say:<>how far <b style={{color:pal.sageT,fontWeight:800}}>up</b> the point sits</>},
          ].map(({col,eq,say},i)=>(
            <div key={i} style={{borderRadius:13,padding:"0.85rem 1rem",textAlign:"center",
              border:`2px solid ${col}`,background:dark?`${col}14`:`${col}0a`}}>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.3rem",fontWeight:800,
                color:col,lineHeight:1.1,letterSpacing:"-0.02em"}}>{eq}</div>
              <div style={{fontSize:"1.15rem",color:pal.ink,lineHeight:1.5,marginTop:"0.3rem"}}>{say}</div>
            </div>
          ))}
        </div>
        <div style={{marginTop:"0.9rem",fontSize:"1.25rem",color:pal.ink,lineHeight:1.7}}>
          Not a ratio you look up. A <b style={{color:pal.sandT,fontWeight:800}}>pair of coordinates</b> you
          read off a picture.
        </div>
        <div style={{marginTop:"0.5rem",padding:"0.7rem 0.95rem",borderRadius:11,
          borderLeft:`5px solid ${pal.sand}`,background:dark?"rgba(0,0,0,0.2)":"rgba(255,255,255,0.7)"}}>
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.8rem",fontWeight:800,
            letterSpacing:"0.1em",textTransform:"uppercase",color:pal.sandT}}>Reach for it when</span>
          <div style={{fontSize:"1.18rem",color:pal.ink2,lineHeight:1.65,marginTop:"0.25rem"}}>
            an angle is past 90°, where no triangle exists any more. The circle still has a point
            there, so cos and sin still have values, and their signs come free with the quadrant.
          </div>
        </div>
      </div>
    </motion.div>

    {/* ── Three consequences, typographic ── */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}
      transition={{delay:0.35,duration:0.5}}>
      <div style={{display:"flex",flexDirection:"column",gap:"0.5rem",marginBottom:"1rem"}}>
        {[
          {col:pal.warm,sym:"cos²θ + sin²θ = 1",
           /* Five flat lines would carry the referent, the substitution, the
              check and the punchline all at one weight. Same substance,
              restructured: a hero claim, the substitution on its own tinted
              line, and the punchline set apart. */
           idea:<>
             <div style={{fontSize:"1.3rem",fontWeight:700,color:pal.ink,lineHeight:1.5,marginBottom:"0.5rem"}}>
               The total you just watched <b style={{color:pal.warmT,fontWeight:800}}>refuse to move</b> is this identity.
             </div>
             <div style={{fontSize:"1.15rem",color:pal.ink2,lineHeight:1.65,marginBottom:"0.5rem"}}>
               The point sits on a circle of radius 1, and that circle <em>is</em> x² + y² = 1.
             </div>
             <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.18rem",fontWeight:800,
               color:pal.warmT,padding:"0.55rem 0.8rem",borderRadius:9,
               background:dark?`${pal.warm}18`:`${pal.warm}0c`,border:`1px solid ${pal.warm}44`}}>
               x = cos θ, y = sin θ → (cos θ)² + (sin θ)² = 1 ✓
             </div>
             <div style={{fontSize:"1.15rem",color:pal.ink,lineHeight:1.65,marginTop:"0.5rem"}}>
               Not a mysterious trig fact: <b style={{color:pal.warmT,fontWeight:800}}>Pythagoras</b> on a radius-1 circle.
             </div>
           </>},
          {col:pal.sage,sym:"Period = 2π",
           idea:"One full turn puts the point back where it started. Trig repeats every 2π because circles do, and 2π radians is exactly one turn."},
          {col:"#7050d0",sym:"Every wave ↔ this circle",
           idea:"Sound, light, AC current. Every one of them is a point tracing this circle at some speed. Different frequency, same circle."},
        ].map(({col,sym,idea},i)=>(
          <motion.div key={i}
            initial={{opacity:0,x:-8}} animate={{opacity:1,x:0}}
            transition={{delay:0.4+i*0.08}}
            style={{borderRadius:12,padding:"0.9rem 1.1rem",
              border:`1.5px solid ${col}33`,
              background:dark?`${col}0d`:`${col}07`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.35rem",
              color:col,fontWeight:800,marginBottom:"0.45rem",letterSpacing:"-0.01em"}}>{sym}</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
              color:pal.ink,lineHeight:1.75}}>{idea}</div>
          </motion.div>
        ))}
      </div>
    </motion.div>

    {/* Flavour "trap": option B is the correct pair with its two numbers
        swapped, which is the mistake this whole slide exists to stop. The
        bridge hands over from the definition card immediately above it. */}
    {/* The options are parallel, and the reasoning lives in the hint going in
        and the explanation coming out. A correct option carrying the only
        parenthetical on the grid is also its longest line, and can be picked
        on shape alone without reading a single value. */}
    {/* The bridge is one sentence, and it asks for something. A first
        sentence narrating the drag the reader has just done spends the line
        on describing the screen back to the person looking at it; the
        callback survives as a clause. */}
    <MCQ dark={dark} topic="Naming the coordinates" accent={pal.warm} flavour="trap"
      bridge="That pair followed the point the whole way round, one across and one up. It is parked at the bottom now, so say which name owns which number."
      coachTip="There is no triangle to draw at the bottom of the circle, and the definition never wanted one. It wants the coordinates."
      q={<>At <b style={{color:"#7050d0",fontWeight:800}}>θ = 270°</b> the point sits at the bottom of the
        circle: <b style={{color:pal.ink,fontWeight:800}}>(0, −1)</b>. What are <b style={{color:pal.warmT,fontWeight:800}}>cos θ</b> and{" "}
        <b style={{color:pal.sageT,fontWeight:800}}>sin θ</b>?</>}
      options={[
        "cos = 0, sin = −1",
        "cos = −1, sin = 0",
        "cos = 0, sin = 1",
        "cos = −1, sin = −1",
      ]}
      correct={0}
      explanation={<>
        <ExFacts dark={dark} accent={pal.warm} items={[
          { term:"cos 270° = 0", does:"That is the x", note:"the across number in the pair (0, −1)" },
          { term:"sin 270° = −1", does:"That is the y", note:"the up number, a full unit below centre", color:pal.sageT },
        ]}/>
        <ExNote dark={dark} accent={pal.warm} label="Notice what you did not do">
          There is <strong>no triangle</strong> at 270°, and none was needed. The point still has
          coordinates, and coordinates are all the definition ever asked for.
        </ExNote>
      </>}
      takeaway={<>Any angle at all, however large or negative, has a cos and a sin, because the point always has an x and a y.</>}
      hint={[
        <>Nothing here has to be calculated. The prompt already hands you the point.</>,
        <>All that is left is matching two numbers to two names, so decide which <strong>axis</strong> each name belongs to first.</>,
      ]}
      onAnswer={v=>{if(v){setAns(true)}}}
    />
    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.06)",
        border:`1.5px solid ${pal.sage}`,fontSize:"1.18rem",color:pal.ink,lineHeight:1.8}}>
        The circle is the definition. Trig values are coordinates: geometry, not memorisation.
      </div>
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label="cos θ = x · sin θ = y · on the unit circle · period 2π"/>
      <Next dark={dark} onClick={next}/>
    </motion.div>}
  </>
}


function Trig_S2({next,dark}){
  const pal=P(dark)
  const[picked,setPicked]=useState(null)
  const[ans,setAns]=useState(null)
  // Five first-quadrant angles leave the sixteen entries of the standard
  // table looking like sixteen things to learn, and S5's cos(x) = −√2/2
  // question needs the missing twelve. `refQ` drives the reflection widget
  // below, which generates the other three quadrants from whichever
  // first-quadrant angle is in hand.
  const[refQ,setRefQ]=useState(0)
  const[touchedRef,setTouchedRef]=useState(false)
  // The reflection widget asks before it answers. A quadrant chip only moves
  // the point; the two signs stay withheld until they are called, one card
  // each, and the card then marks the call and names the half of the circle
  // that decided it. Printing the signs straight from the chip would have the
  // picture give away the thing it exists to make the reader work out.
  // Nothing is gated behind getting it right, and the magnitudes are never
  // hidden, because the size is the part the reference angle hands over for
  // free.
  const[sgn,setSgn]=useState({cos:null,sin:null})
  const ok=ans
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",7000)},[])

  const W=280,H=280,cx=140,cy=140,r=100

  const specials=[
    {deg:0,   rad:"0",      cos:"1",     sin:"0",     col:pal.warm,   label:"0°"},
    {deg:30,  rad:"π/6",    cos:"√3/2",  sin:"1/2",   col:"#d04808",  label:"30°"},
    {deg:45,  rad:"π/4",    cos:"√2/2",  sin:"√2/2",  col:pal.sage,   label:"45°"},
    {deg:60,  rad:"π/3",    cos:"1/2",   sin:"√3/2",  col:"#2060c0",  label:"60°"},
    {deg:90,  rad:"π/2",    cos:"0",     sin:"1",     col:"#7050d0",  label:"90°"},
  ]

  // Geometric insight for each. Every entry leads with the cut that produces
  // the triangle rather than with the triangle's NAME: the name is the one
  // part a reader cannot use, while the cut is what makes the values obvious.
  const insights=[
    "You have not moved yet. Still parked at (1,0), so cos is the whole width and sin has nothing to report.",
    "Fold an equilateral triangle down the middle and this one falls out, sides 1, √3, 2. Divide through by 2 and it is already standing on the unit circle.",
    "A square, cut corner to corner: sides 1, 1, √2. Divide by √2 and both legs come back the same, which is the one angle where cos and sin stop arguing.",
    "Same triangle, other corner. Walk from 30° round to 60° and cos and sin just swap jobs.",
    "A quarter turn and you are straight up at (0,1). Nothing across, everything up.",
  ]

  const cur = picked!==null ? specials[picked] : null

  return <>
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:"Every special angle comes from just two triangles." },
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={pal.sage}>Special Angles</SlideEyebrow>
      <div style={{borderLeft:`5px solid ${pal.sage}`,paddingLeft:"1.2rem",marginBottom:"1.1rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.76rem",fontWeight:800,letterSpacing:"-0.015em",
          color:pal.ink,lineHeight:1.25,marginBottom:"0.6rem"}}>
          Don't memorise the table. Understand two triangles.
        </div>
        {/* The two triangles are the substance, so they become two cards, and
            the instruction moves to the pill below rather than sharing a
            paragraph with them. */}
        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"0.6rem"}}>
          {[
            {col:pal.warm,name:"30-60-90",sides:"1 : √3 : 2",from:"half an equilateral triangle"},
            {col:pal.sage,name:"45-45-90",sides:"1 : 1 : √2",from:"a square cut diagonally"},
          ].map(({col,name,sides,from})=>(
            <div key={name} style={{borderRadius:12,padding:"0.7rem 0.8rem",textAlign:"center",
              border:`2px solid ${col}`,background:dark?`${col}14`:`${col}0a`}}>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:800,color:col,lineHeight:1.15}}>{name}</div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.15rem",fontWeight:700,
                color:pal.ink,marginTop:"0.2rem"}}>{sides}</div>
              <div style={{fontSize:"0.95rem",color:pal.ink2,lineHeight:1.4,marginTop:"0.2rem"}}>{from}</div>
            </div>
          ))}
        </div>
      </div>
    </motion.div>

    {/* Two words on a pill, plus the pulsing dots in the circle below. */}
    {picked===null&&(
      <div style={{textAlign:"center",marginBottom:"0.8rem"}}>
        <div style={{display:"inline-flex",alignItems:"center",gap:"0.5rem",
          fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:800,
          letterSpacing:"0.08em",textTransform:"uppercase",color:pal.sageT,
          background:dark?`${pal.sage}22`:`${pal.sage}12`,border:`1.5px solid ${pal.sage}`,
          borderRadius:20,padding:"0.42rem 1rem"}}>
          <motion.span animate={{scale:[1,1.25,1]}} transition={{duration:1.5,repeat:Infinity,ease:"easeInOut"}}
            style={{display:"inline-block"}}>◎</motion.span>
          Tap an angle
        </div>
      </div>
    )}

    {/* Unit circle with clickable dots */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.2}}
      style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",
        boxShadow:dark?"0 8px 40px rgba(0,0,0,0.55)":"0 8px 36px rgba(0,0,0,0.13)"}}>
      <div style={{background:dark?"linear-gradient(135deg,#0e1a12,#1a3020)":"linear-gradient(135deg,#1a4030,#2a6048)",
        padding:"0.75rem 1.3rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:"#fff",fontWeight:700}}>
          {cur?`${cur.label} = ${cur.rad} rad`:"Where do the values come from?"}
        </div>
      </div>
      <div style={{background:dark?"#0e1208":"#f4f8f0",display:"flex",justifyContent:"center"}}>
        <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{display:"block",maxWidth:300}}>
          <line x1={20} y1={cy} x2={W-20} y2={cy} stroke={dark?"#5a4a38":"#b0a080"} strokeWidth={1.5}/>
          <line x1={cx} y1={20} x2={cx} y2={H-20} stroke={dark?"#5a4a38":"#b0a080"} strokeWidth={1.5}/>
          <circle cx={cx} cy={cy} r={r} fill="none"
            stroke={dark?"rgba(255,255,255,0.15)":"rgba(0,0,0,0.12)"} strokeWidth={1.5}/>

          {specials.map(({deg,col,label},i)=>{
            const rad=deg*Math.PI/180
            const px=cx+r*Math.cos(-rad), py=cy+r*Math.sin(-rad)
            const isSel=picked===i
            return <g key={deg}>
              {/* The slide's whole claim is that these values come from two
                  triangles, so the right triangle the claim is about is
                  drawn, shaded, with its three sides labelled by the very
                  numbers in the cards below. Dots and two dashed segments
                  alone show no triangle anywhere. The dashed cos/sin legs
                  stay on top of it, so the projections and the triangle are
                  visibly the same two sides. */}
              {isSel&&deg!==0&&deg!==90&&(
                <polygon points={`${cx},${cy} ${px},${cy} ${px},${py}`}
                  fill={col} opacity={0.16} stroke={col} strokeWidth={2}/>
              )}
              {/* Radius line */}
              {isSel&&<line x1={cx} y1={cy} x2={px} y2={py}
                stroke={col} strokeWidth={2.5} opacity={0.85}/>}
              {/* cos/sin projections */}
              {isSel&&<>
                <line x1={cx} y1={py} x2={px} y2={py}
                  stroke={pal.warm} strokeWidth={2} strokeDasharray="5,3" opacity={0.7}/>
                <line x1={px} y1={cy} x2={px} y2={py}
                  stroke={pal.sage} strokeWidth={2.5} strokeDasharray="5,3" opacity={0.9}/>
                <line x1={cx} y1={cy} x2={px} y2={cy}
                  stroke={pal.warm} strokeWidth={2.5} strokeDasharray="5,3" opacity={0.9}/>
                {/* Side labels, coloured to match the cos/sin readouts
                    below */}
                {deg!==0&&deg!==90&&<>
                  <text x={(cx+px)/2} y={cy+(py<cy?18:-8)} fontSize={15} fontFamily="DM Mono"
                    fill={pal.warm} fontWeight="bold" textAnchor="middle"
                    stroke={dark?"#0e1208":"#f4f8f0"} strokeWidth={3} paintOrder="stroke">{cur?cur.cos:""}</text>
                  <text x={px+(px>cx?9:-9)} y={(cy+py)/2+5} fontSize={15} fontFamily="DM Mono"
                    fill={pal.sage} fontWeight="bold" textAnchor={px>cx?"start":"end"}
                    stroke={dark?"#0e1208":"#f4f8f0"} strokeWidth={3} paintOrder="stroke">{cur?cur.sin:""}</text>
                  <text x={cx+(px-cx)*0.42+(py<cy?-13:13)} y={cy+(py-cy)*0.42-8} fontSize={15} fontFamily="DM Mono"
                    fill={col} fontWeight="bold" textAnchor="middle"
                    stroke={dark?"#0e1208":"#f4f8f0"} strokeWidth={3} paintOrder="stroke">1</text>
                </>}
              </>}
              {/* The dots announce themselves until the first tap */}
              {picked===null&&(
                <motion.circle initial={{r:13,opacity:0.7}} cx={px} cy={py} r={13} fill="none" stroke={col} strokeWidth={2}
                  animate={{r:[13,21,13],opacity:[0.7,0,0.7]}}
                  transition={{duration:1.7,repeat:Infinity,ease:"easeOut",delay:i*0.18}}/>
              )}
              {/* Dot */}
              <motion.circle initial={{r:isSel?13:10}} cx={px} cy={py} r={isSel?13:10}
                fill={col} stroke={dark?"#0e1208":"#f4f8f0"} strokeWidth={isSel?3:2}
                style={{cursor:"pointer"}}
                animate={{r:isSel?13:10}}
                transition={{type:"spring",stiffness:300,damping:20}}
                onClick={()=>setPicked(picked===i?null:i)}/>
              {/* Label */}
              <text x={px+(px>cx?15:-15)} y={py+(py>cy?18:-13)}
                fontSize={14} fontFamily="DM Mono" fill={col} fontWeight={700}
                textAnchor={px>cx?"start":"end"}>{label}</text>
            </g>
          })}
        </svg>
      </div>

      {/* Detail for selected angle */}
      <AnimatePresence mode="wait">
        {cur?(
          <motion.div key={picked} initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
            exit={{opacity:0}} transition={{duration:0.2}}
            style={{borderTop:`3px solid ${cur.col}`,
              background:dark?`${cur.col}10`:`${cur.col}07`,
              padding:"0.9rem 1.2rem"}}>
            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",
              gap:"0.6rem",marginBottom:"0.7rem"}}>
              {[
                {label:"angle",val:`${cur.deg}° = ${cur.rad}`,col:dark?"rgba(255,255,255,0.7)":pal.ink},
                {label:"cos",val:cur.cos,col:pal.warm},
                {label:"sin",val:cur.sin,col:pal.sage},
              ].map(({label,val,col})=>(
                <div key={label} style={{textAlign:"center",padding:"0.5rem 0.3rem",
                  borderRadius:9,background:dark?"rgba(0,0,0,0.2)":"rgba(0,0,0,0.03)",
                  border:`1px solid ${cur.col}33`}}>
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",
                    color:cur.col,fontWeight:800,marginBottom:"0.25rem",
                    textTransform:"uppercase",letterSpacing:"0.06em"}}>{label}</div>
                  <motion.div key={val} initial={{scale:1.25}} animate={{scale:1}}
                    transition={{type:"spring",stiffness:420,damping:17}}
                    style={{fontFamily:"'DM Mono',monospace",fontSize:"1.55rem",
                      color:col,fontWeight:800,lineHeight:1.15}}>{val}</motion.div>
                </div>
              ))}
            </div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.18rem",
              color:pal.ink,lineHeight:1.7}}>
              💡 {insights[picked]}
            </div>
          </motion.div>
        ):(
          <div style={{padding:"0.75rem 1.2rem",borderTop:`1px solid ${pal.bdr}`,
            fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink2,textAlign:"center"}}>
            Tap a dot and the triangle behind that angle turns up here.
          </div>
        )}
      </AnimatePresence>
    </motion.div>

    {/* ── Reflections build the rest of the table ─────────────────────
        Five angles is a quarter of the standard table. The other twelve are
        not twelve more facts: they are these five reflected, with the two
        signs coming free from which half of the circle the point is in.
        Taught here, and used by the cos(x) = −√2/2 question two slides later,
        which needs it. */}
    {(()=>{
      const baseIdx=(picked!==null&&picked>0&&picked<4)?picked:2   // 30 / 45 / 60, default 45
      const base=specials[baseIdx]
      const rd=base.deg
      const QUADS=[
        {q:"Q1",deg:rd,        cs:"+",ss:"+",col:"#d04808",why:"right and up"},
        {q:"Q2",deg:180-rd,    cs:"−",ss:"+",col:pal.sage,  why:"left and up"},
        {q:"Q3",deg:180+rd,    cs:"−",ss:"−",col:"#7050d0", why:"left and down"},
        {q:"Q4",deg:360-rd,    cs:"+",ss:"−",col:"#2060c0", why:"right and down"},
      ]
      const cur=QUADS[refQ]
      const RW=300,RH=200,rcx=150,rcy=100,rr=74
      const curRad=cur.deg*Math.PI/180
      const cpx=rcx+rr*Math.cos(-curRad), cpy=rcy+rr*Math.sin(-curRad)
      return (
        <motion.div initial={{opacity:0,y:10}} animate={{opacity:1,y:0}} transition={{delay:0.3}}
          style={{borderRadius:16,overflow:"hidden",marginBottom:"1rem",
            border:`2px solid ${cur.col}`,
            boxShadow:dark?`0 6px 28px ${cur.col}33`:`0 6px 22px ${cur.col}22`,
            transition:"border-color 0.35s, box-shadow 0.35s"}}>

          <div style={{background:`linear-gradient(120deg, ${cur.col}, ${cur.col}bb)`,
            padding:"0.6rem 1.2rem",fontFamily:"'DM Mono',monospace",fontSize:"0.84rem",
            fontWeight:800,letterSpacing:"0.12em",textTransform:"uppercase",color:"#fff",
            transition:"background 0.35s"}}>
            The other three quadrants, for free
          </div>

          <div style={{padding:"1.05rem 1.2rem 0.9rem",background:dark?`${cur.col}0d`:`${cur.col}07`}}>
            {/* The hero claim: one sentence, and it is the whole slide's
                payoff. */}
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.52rem",fontWeight:700,
              color:pal.ink,lineHeight:1.45,marginBottom:"0.8rem"}}>
              Sixteen table entries, or <b style={{color:cur.col,fontWeight:800}}>four angles and one mirror</b>.
            </div>

            <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.7,marginBottom:"0.9rem"}}>
              Reflecting a point across an axis <b style={{color:pal.ink,fontWeight:800}}>never changes how far</b> it
              is from either axis. Only the <b style={{color:cur.col,fontWeight:800}}>direction</b> changes, so only
              the signs do.
            </div>

            {!touchedRef&&(
              <div style={{textAlign:"center",marginBottom:"0.7rem"}}>
                <span style={{display:"inline-flex",alignItems:"center",gap:"0.5rem",
                  fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:800,
                  letterSpacing:"0.08em",textTransform:"uppercase",color:cur.col,
                  background:dark?`${cur.col}22`:`${cur.col}12`,border:`1.5px solid ${cur.col}`,
                  borderRadius:20,padding:"0.42rem 1rem"}}>
                  <motion.span animate={{x:[0,5,0]}} transition={{duration:1.4,repeat:Infinity,ease:"easeInOut"}}
                    style={{display:"inline-block"}}>⇄</motion.span>
                  Mirror it
                </span>
              </div>
            )}

            {/* Four quadrant chips: free choice, no gate, no target. */}
            <div style={{display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:"0.4rem",marginBottom:"0.8rem"}}>
              {QUADS.map((Q,i)=>(
                <motion.button key={Q.q} whileHover={{y:-2}} whileTap={{scale:0.96}}
                  onClick={()=>{setRefQ(i);setTouchedRef(true);setSgn({cos:null,sin:null})}}
                  style={{padding:"0.55rem 0.3rem",borderRadius:11,cursor:"pointer",
                    border:`2px solid ${refQ===i?Q.col:`${Q.col}55`}`,
                    background:refQ===i?(dark?`${Q.col}26`:`${Q.col}14`):"transparent",
                    fontFamily:"'DM Mono',monospace",fontWeight:800,color:Q.col,
                    fontSize:"1.05rem",lineHeight:1.25}}>
                  <div style={{fontSize:"0.8rem",letterSpacing:"0.08em",opacity:0.85}}>{Q.q}</div>
                  <div style={{fontSize:"1.15rem"}}>{Q.deg}°</div>
                </motion.button>
              ))}
            </div>

            {/* The picture: the base angle greyed in Q1, the reflection
                live. */}
            <div style={{borderRadius:13,overflow:"hidden",marginBottom:"0.8rem",
              border:`1.5px solid ${cur.col}44`,background:dark?"#12100a":"#fbf8f2"}}>
              <svg viewBox={`0 0 ${RW} ${RH}`} width="100%" style={{display:"block"}}>
                <line x1={20} y1={rcy} x2={RW-20} y2={rcy} stroke={dark?"#5a4a38":"#c0b098"} strokeWidth={1.5}/>
                <line x1={rcx} y1={16} x2={rcx} y2={RH-34} stroke={dark?"#5a4a38":"#c0b098"} strokeWidth={1.5}/>
                <circle cx={rcx} cy={rcy} r={rr} fill="none"
                  stroke={dark?"rgba(255,255,255,0.15)":"rgba(0,0,0,0.12)"} strokeWidth={1.5}/>

                {/* the four reflected points, all four always drawn, so the
                    symmetry is visible even before the first tap */}
                {QUADS.map((Q,i)=>{
                  const a=Q.deg*Math.PI/180
                  const x=rcx+rr*Math.cos(-a), y=rcy+rr*Math.sin(-a)
                  const on=refQ===i
                  return <g key={Q.q}>
                    <line x1={rcx} y1={rcy} x2={x} y2={y} stroke={Q.col}
                      strokeWidth={on?2.6:1.4} opacity={on?0.9:0.3}/>
                    <circle cx={x} cy={y} r={on?9:5.5} fill={Q.col}
                      stroke={dark?"#12100a":"#fbf8f2"} strokeWidth={on?2.5:1.5} opacity={on?1:0.5}/>
                  </g>
                })}

                {/* the live reflection's own legs, in cos/sin colours */}
                <line x1={rcx} y1={cpy} x2={cpx} y2={cpy} stroke={pal.warm}
                  strokeWidth={2.5} strokeDasharray="5,3" opacity={0.9}/>
                <line x1={cpx} y1={rcy} x2={cpx} y2={cpy} stroke={pal.sage}
                  strokeWidth={2.5} strokeDasharray="5,3" opacity={0.9}/>
                <line x1={rcx} y1={rcy} x2={cpx} y2={rcy} stroke={pal.warm}
                  strokeWidth={2.5} strokeDasharray="5,3" opacity={0.9}/>

                {/* The leg labels print the magnitude only. Printing the sign
                    the cards below are about to ask for has the question
                    answer itself before it is asked, while the magnitude can
                    stay on screen because the reference angle is what hands
                    it over; only the sign waits for the reader's call. */}
                <text x={(rcx+cpx)/2} y={rcy+(cpy<rcy?16:-8)} fontSize={15} fontFamily="DM Mono"
                  fill={pal.warm} fontWeight="bold" textAnchor="middle"
                  stroke={dark?"#12100a":"#fbf8f2"} strokeWidth={3} paintOrder="stroke">
                  {sgn.cos?cur.cs:""}{base.cos}
                </text>
                <text x={cpx+(cpx>rcx?9:-9)} y={(rcy+cpy)/2+5} fontSize={15} fontFamily="DM Mono"
                  fill={pal.sage} fontWeight="bold" textAnchor={cpx>rcx?"start":"end"}
                  stroke={dark?"#12100a":"#fbf8f2"} strokeWidth={3} paintOrder="stroke">
                  {sgn.sin?cur.ss:""}{base.sin}
                </text>

                {/* This caption is short and small so that it fits the 300px
                    viewBox. At DM Mono 15px, "same 45° gap to the horizontal
                    axis, every time" is about 400px of text, so centred it
                    loses its first and last words to the frame. It still says
                    the one thing that matters: the gap to the horizontal axis
                    never changes. */}
                <text x={rcx} y={RH-12} fontSize={12} fontFamily="DM Mono" textAnchor="middle"
                  fill={cur.col} fontWeight="bold">
                  every arm: {rd}° off the horizontal
                </text>
              </svg>
            </div>

            {/* The readout is a commitment. The size is printed, because the
                reference angle gives it; the sign is the reader's to call off
                the picture, and only then does the card confirm it and name
                the half of the circle that decided it. */}
            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"0.55rem",marginBottom:"0.8rem"}}>
              {[
                {lab:"cos",col:pal.warm,sign:cur.cs,mag:base.cos,ask:"Right of centre, or left?",
                 where:cur.cs==="+"?"the right half, and across counts as positive there"
                                   :"the left half, so across counts as negative"},
                {lab:"sin",col:pal.sage,sign:cur.ss,mag:base.sin,ask:"Above centre, or below?",
                 where:cur.ss==="+"?"the top half, and up counts as positive there"
                                   :"the bottom half, so up counts as negative"},
              ].map(({lab,col,sign,mag,where,ask})=>{
                const said=sgn[lab]
                const right=said===sign
                const edge=said===null?col:right?pal.sage:"#A32D2D"
                return (
                  <div key={lab} style={{borderRadius:12,padding:"0.7rem 0.85rem",textAlign:"center",
                    border:`2px solid ${edge}`,background:dark?`${col}14`:`${col}0a`,
                    transition:"border-color 0.25s"}}>
                    <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.85rem",fontWeight:800,
                      letterSpacing:"0.08em",textTransform:"uppercase",color:col}}>{lab} {cur.deg}°</div>
                    {said===null?(
                      <>
                        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.6rem",fontWeight:800,
                          color:col,lineHeight:1.2,marginTop:"0.15rem",opacity:0.55}}>?{mag}</div>
                        <div style={{fontSize:"1.02rem",color:pal.ink,lineHeight:1.4,
                          marginTop:"0.2rem",fontWeight:700}}>{ask}</div>
                        <div style={{display:"flex",gap:"0.4rem",marginTop:"0.4rem"}}>
                          {["+","−"].map(s=>(
                            <motion.button key={s} whileHover={{y:-2}} whileTap={{scale:0.93}}
                              onClick={()=>{playSound(s===sign?"correct":"wrong");setSgn(g=>({...g,[lab]:s}))}}
                              style={{flex:1,padding:"0.35rem 0",borderRadius:10,cursor:"pointer",
                                border:`2px solid ${col}`,background:dark?`${col}22`:`${col}12`,
                                fontFamily:"'DM Mono',monospace",fontSize:"1.45rem",fontWeight:800,
                                color:col,lineHeight:1.1}}>{s}</motion.button>
                          ))}
                        </div>
                      </>
                    ):(
                      <>
                        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.6rem",fontWeight:800,
                          color:col,lineHeight:1.2,marginTop:"0.15rem"}}>
                          <motion.span key={sign} initial={{scale:1.5}} animate={{scale:1}}
                            transition={{type:"spring",stiffness:400,damping:16}}
                            style={{display:"inline-block"}}>{sign}</motion.span>{mag}
                        </div>
                        <div style={{fontSize:"1.02rem",color:pal.ink,lineHeight:1.45,marginTop:"0.2rem"}}>
                          {right
                            ? <>Yes. The point sits on {where}.</>
                            : <>It is <b style={{color:"#A32D2D",fontWeight:800}}>{sign}</b>. The point sits on {where}.</>}
                        </div>
                      </>
                    )}
                  </div>
                )
              })}
            </div>

            {/* The rule itself, stated once, as one rule and not four. */}
            <div style={{borderRadius:12,padding:"0.85rem 1rem",
              borderLeft:`5px solid ${pal.sand}`,background:dark?`${pal.sand}16`:`${pal.sand}0b`}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.8rem",fontWeight:800,
                letterSpacing:"0.1em",textTransform:"uppercase",color:pal.sandT,marginBottom:"0.3rem"}}>
                The reference angle
              </div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:700,
                color:pal.ink,lineHeight:1.45,marginBottom:"0.45rem"}}>
                Measure the gap to the <b style={{color:pal.sandT,fontWeight:800}}>horizontal axis</b>, not to zero.
              </div>
              <div style={{fontSize:"1.18rem",color:pal.ink,lineHeight:1.7}}>
                That acute gap is the reference angle. It gives you both <b style={{color:pal.warmT,fontWeight:800}}>sizes</b>,
                and the quadrant gives you both <b style={{color:cur.col,fontWeight:800}}>signs</b>. Two things to
                decide instead of a row to recall.
              </div>
            </div>
          </div>
        </motion.div>
      )
    })()}

    {/* Flavour "prove": the slide's headline claim is to understand two
        triangles rather than memorise the table, and this question tests that
        claim on one value rather than applying a method. */}
    {/* The constraint sets up and the question closes, so the emphasis lands
        on the thing wanted rather than on the method; S7's prompt has the
        same shape. The options carry no parenthetical, which would otherwise
        make the correct answer the only annotated line on the grid. */}
    <MCQ dark={dark} topic="Where the values come from" accent={pal.sage} flavour="prove"
      bridge="That was the claim: two triangles, not sixteen rows of a table. Test it on a single value, reasoning from the 1 : √3 : 2 sides rather than from anything you have memorised."
      coachTip="The two acute corners face different legs, so which corner you stand in decides which side lands on top. The hypotenuse is underneath either way."
      q={<>Work from the <b style={{color:pal.warmT,fontWeight:800}}>30-60-90</b> triangle, not from
        the row of a table you once learned. What is{" "}
        <b style={{color:pal.sageT,fontWeight:800}}>sin 60°</b>?</>}
      options={["√3/2","1/2","√2/2","1"]}
      correct={0}
      explanation={<>
        <ExFormula dark={dark} accent={pal.sage} formula="sin 60° = √3 / 2"
          caption={<>In the 1 : √3 : 2 triangle, the side facing 60° is the long leg √3 and the hypotenuse is 2.</>}/>
        <ExNote dark={dark} accent={pal.sage} label="The same triangle, other corner">
          Read that picture from the 30° corner instead and you get <strong>cos 30°</strong>, which is the
          identical number. One triangle is quietly answering two questions.
        </ExNote>
      </>}
      takeaway={<>A value is large when its side is the one opposite the wide angle. You can reconstruct any of them from the side ratio instead of recalling the row.</>}
      hint="Sine wants the side facing your angle, over the hypotenuse. So in the 1 : √3 : 2 triangle there is only one thing left to decide: which of those sides faces the 60° corner."
      onAnswer={v=>{if(v){setAns(true)}}}
    />
    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.06)",
        border:`1.5px solid ${pal.sage}`,fontSize:"1.18rem",color:pal.ink,lineHeight:1.8}}>
        Know the two triangles and you derive every standard angle in seconds. No table needed.
      </div>
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label="30-60-90: sides 1,√3,2 · 45-45-90: sides 1,1,√2"/>
      <Next dark={dark} onClick={next}/>
    </motion.div>}
  </>
}


// ── S3: Identities ────────────────────────────────────────────────────────────
function Trig_S3({next,dark}){
  const pal=P(dark)
  const[picked,setPicked]=useState(null)
  // The identity cards are driven entirely by `picked`; this slide keeps no
  // separate phase state for them.
  const[ans,setAns]=useState(null)
  const ok=ans
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",7000)},[])

  const identities=[
    {key:"pyth",col:pal.warm,label:"Pythagorean",formula:"sin²θ + cos²θ = 1",
     content:<>
       <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.8,marginBottom:"0.8rem"}}>
         The point (cosθ, sinθ) lives on the unit circle, and that circle is x²+y²=1.
         So substitute x=cosθ and y=sinθ and read what falls out:
       </div>
       <div style={{background:dark?"rgba(0,0,0,0.15)":"rgba(0,0,0,0.04)",borderRadius:10,
         padding:"0.8rem 1rem",marginBottom:"0.8rem",
         display:"flex",flexDirection:"column",gap:"0.35rem"}}>
         {["x² + y² = 1","(cosθ)² + (sinθ)² = 1","sin²θ + cos²θ = 1  ✓"].map((s,i)=>(
           <div key={i} style={{fontFamily:"'DM Mono',monospace",fontSize:"1.1rem",
             color:i===2?pal.warmT:pal.ink,fontWeight:i===2?700:400}}>{s}</div>
         ))}
       </div>
       <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",color:pal.warmT,
         fontWeight:700,textTransform:"uppercase",letterSpacing:"0.08em",marginBottom:"0.4rem"}}>
         Also gives you:
       </div>
       <div style={{display:"flex",flexDirection:"column",gap:"0.3rem",marginBottom:"0.8rem"}}>
         {[
           "÷ cos²θ  →  tan²θ + 1 = sec²θ",
           "÷ sin²θ  →  1 + cot²θ = csc²θ",
         ].map((s,i)=>(
           <div key={i} style={{fontFamily:"'DM Mono',monospace",fontSize:"1.06rem",
             color:pal.ink,padding:"0.35rem 0.7rem",borderRadius:7,
             background:dark?`${pal.warm}10`:`${pal.warm}08`,
             border:`1px solid ${pal.warm}30`}}>{s}</div>
         ))}
       </div>
       <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",color:pal.warmT,
         fontWeight:700,textTransform:"uppercase",letterSpacing:"0.08em",marginBottom:"0.4rem"}}>
         Worked example:
       </div>
       <div style={{display:"flex",flexDirection:"column",gap:"0.3rem"}}>
         {["sinθ = 3/5  →  sin²θ = 9/25",
           "cos²θ = 1 − 9/25 = 16/25",
           "cosθ = 4/5  ✓"].map((s,i)=>(
           <div key={i} style={{fontFamily:"'DM Mono',monospace",fontSize:"1.1rem",
             color:i===2?pal.warmT:pal.ink,fontWeight:i===2?700:400,
             borderLeft:i===2?`3px solid ${pal.warm}`:"none",
             paddingLeft:i===2?"0.6rem":"0"}}>{s}</div>
         ))}
       </div>
     </>,
    },
    {key:"dbl",col:pal.sage,label:"Double angle",formula:"sin(2θ) = 2 sinθ cosθ",
     content:<>
       <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.8,marginBottom:"0.8rem"}}>
         Take the addition formula sin(A+B) = sinA cosB + cosA sinB and feed it the same
         angle twice. Set A = B = θ:
       </div>
       <div style={{background:dark?"rgba(0,0,0,0.15)":"rgba(0,0,0,0.04)",borderRadius:10,
         padding:"0.8rem 1rem",marginBottom:"0.8rem",
         display:"flex",flexDirection:"column",gap:"0.35rem"}}>
         {["sin(θ+θ) = sinθ cosθ + cosθ sinθ",
           "sin(2θ)  = 2 sinθ cosθ  ✓"].map((s,i)=>(
           <div key={i} style={{fontFamily:"'DM Mono',monospace",fontSize:"1.1rem",
             color:i===1?pal.sageT:pal.ink,fontWeight:i===1?700:400}}>{s}</div>
         ))}
       </div>
       <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",color:pal.sageT,
         fontWeight:700,textTransform:"uppercase",letterSpacing:"0.08em",marginBottom:"0.4rem"}}>
         Also gives you:
       </div>
       <div style={{display:"flex",flexDirection:"column",gap:"0.3rem",marginBottom:"0.8rem"}}>
         {["cos(2θ) = cos²θ − sin²θ",
           "cos(2θ) = 2cos²θ − 1",
           "cos(2θ) = 1 − 2sin²θ"].map((s,i)=>(
           <div key={i} style={{fontFamily:"'DM Mono',monospace",fontSize:"1.06rem",
             color:pal.ink,padding:"0.35rem 0.7rem",borderRadius:7,
             background:dark?`${pal.sage}10`:`${pal.sage}08`,
             border:`1px solid ${pal.sage}30`}}>{s}</div>
         ))}
       </div>
       <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",color:pal.sageT,
         fontWeight:700,textTransform:"uppercase",letterSpacing:"0.08em",marginBottom:"0.4rem"}}>
         Worked example:
       </div>
       <div style={{display:"flex",flexDirection:"column",gap:"0.3rem"}}>
         {["sin(2 · 30°) = 2 · sin30° · cos30°",
           "           = 2 · (1/2) · (√3/2)",
           "           = √3/2 = sin(60°)  ✓"].map((s,i)=>(
           <div key={i} style={{fontFamily:"'DM Mono',monospace",fontSize:"1.1rem",
             color:i===2?pal.sageT:pal.ink,fontWeight:i===2?700:400,
             borderLeft:i===2?`3px solid ${pal.sage}`:"none",
             paddingLeft:i===2?"0.6rem":"0"}}>{s}</div>
         ))}
       </div>
     </>,
    },
    {key:"add",col:"#7050d0",label:"Addition formula",formula:"sin(A+B) = sinA cosB + cosA sinB",
     content:<>
       <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.8,marginBottom:"0.8rem"}}>
         This one looks like pure memorisation and it is not. It falls straight out of the rotation idea from slide one.
         The point at angle B is (cosB, sinB). Rotate that point by another angle A and it lands exactly on angle A+B,
         so if you can rotate a point by A, the formula is already yours.
       </div>
       <div style={{background:dark?"rgba(0,0,0,0.15)":"rgba(0,0,0,0.04)",borderRadius:10,
         padding:"0.8rem 1rem",marginBottom:"0.8rem",
         display:"flex",flexDirection:"column",gap:"0.35rem"}}>
         {["start at (cosB, sinB), the point at angle B",
           "rotating (1,0) by A lands at (cosA, sinA); rotating (0,1) by A lands at (−sinA, cosA)",
           "(cosB, sinB) = cosB·(1,0) + sinB·(0,1)",
           "rotate both pieces by A and add them back together:",
           "x = cosB·cosA − sinB·sinA        y = cosB·sinA + sinB·cosA",
           "and that point is, by definition, (cos(A+B), sin(A+B))  ✓"].map((s,i)=>(
           <div key={i} style={{fontFamily:"'DM Mono',monospace",fontSize:i===4?"1rem":"1.06rem",
             color:i===5?"#7050d0":pal.ink,fontWeight:i===5?700:400,lineHeight:1.6}}>{s}</div>
         ))}
       </div>
       <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink2,lineHeight:1.8,marginBottom:"0.9rem"}}>
         Match the components: the x-coordinate is cos(A+B), the y-coordinate is sin(A+B).
         Both formulas at once, read off one picture, and nothing memorised.
       </div>
       <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",color:"#7050d0",
         fontWeight:700,textTransform:"uppercase",letterSpacing:"0.08em",marginBottom:"0.4rem"}}>
         Companion identities (same rotation, sign flipped or swapped):
       </div>
       <div style={{display:"flex",flexDirection:"column",gap:"0.3rem",marginBottom:"0.8rem"}}>
         {["sin(A−B) = sinA cosB − cosA sinB",
           "cos(A+B) = cosA cosB − sinA sinB",
           "cos(A−B) = cosA cosB + sinA sinB"].map((s,i)=>(
           <div key={i} style={{fontFamily:"'DM Mono',monospace",fontSize:"1.06rem",
             color:pal.ink,padding:"0.35rem 0.7rem",borderRadius:7,
             background:dark?"rgba(112,80,208,0.1)":"rgba(112,80,208,0.07)",
             border:"1px solid rgba(112,80,208,0.3)"}}>{s}</div>
         ))}
       </div>
       <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",color:"#7050d0",
         fontWeight:700,textTransform:"uppercase",letterSpacing:"0.08em",marginBottom:"0.4rem"}}>
         Worked example, sin(75°):
       </div>
       <div style={{display:"flex",flexDirection:"column",gap:"0.3rem"}}>
         {["sin(75°) = sin(45° + 30°)",
           "= sin45°·cos30° + cos45°·sin30°",
           "= (√2/2)(√3/2) + (√2/2)(1/2)",
           "= (√6 + √2) / 4  ✓"].map((s,i)=>(
           <div key={i} style={{fontFamily:"'DM Mono',monospace",fontSize:"1.1rem",
             color:i===3?"#7050d0":pal.ink,fontWeight:i===3?700:400,
             borderLeft:i===3?"3px solid #7050d0":"none",
             paddingLeft:i===3?"0.6rem":"0"}}>{s}</div>
         ))}
       </div>
     </>,
    },
  ]

  return <>
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:"You need three identities, not twenty; the rest fall out of them." },
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={"#7050d0"}>Trig Identities</SlideEyebrow>
      <div style={{borderLeft:"5px solid #7050d0",paddingLeft:"1.2rem",marginBottom:"1.1rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.76rem",fontWeight:800,letterSpacing:"-0.015em",
          color:pal.ink,lineHeight:1.25,marginBottom:"0.6rem"}}>
          Three identities generate all the others.
        </div>
        {/* Lead line kept, instruction moved to the pill below. A third
            sentence of stage direction and a second one restating the first
            both earn nothing here. */}
        {/* This line names the mechanism rather than restating the claim:
            each card below opens on a derivation, so the reader knows what
            kind of thing is about to be shown. The heading above and Pi's
            arrival line already state the claim itself twice. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.22rem",
          color:pal.ink,lineHeight:1.8}}>
          Open one and you get its derivation, not its statement. Everything else on the formula
          sheet is one of these three{" "}
          <b style={{color:"#7050d0",fontWeight:800}}>divided through, fed the same angle twice, or
          run with one sign flipped</b>.
        </div>
      </div>

      {picked===null&&(
        <div style={{textAlign:"center",marginBottom:"0.8rem"}}>
          <div style={{display:"inline-flex",alignItems:"center",gap:"0.5rem",
            fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:800,
            letterSpacing:"0.08em",textTransform:"uppercase",color:"#7050d0",
            background:dark?"rgba(112,80,208,0.2)":"rgba(112,80,208,0.1)",
            border:"1.5px solid #7050d0",borderRadius:20,padding:"0.42rem 1rem"}}>
            <motion.span animate={{y:[0,3,0]}} transition={{duration:1.5,repeat:Infinity,ease:"easeInOut"}}
              style={{display:"inline-block"}}>▼</motion.span>
            Open a card
          </div>
        </div>
      )}

      {/* Three identity cards */}
      <div style={{display:"flex",flexDirection:"column",gap:"0.5rem",marginBottom:"0.9rem"}}>
        {identities.map(({key,col,label,formula,content})=>(
          <motion.div key={key} initial={{opacity:0,x:-12}} animate={{opacity:1,x:0}}
            style={{borderRadius:14,overflow:"hidden",
              border:`2px solid ${picked===key?col:`${col}50`}`,
              boxShadow:picked===key?dark?`0 6px 28px ${col}44`:`0 6px 22px ${col}28`:"none",
              transition:"border-color 0.25s,box-shadow 0.25s"}}>
            {/* Every accordion button in this file, on S3, S5, S6, S7 and S8,
                declares `background` exactly once. A style object that
                declares it twice renders correctly, because the second key
                wins silently, but the dead first one invites a future edit to
                "fix" the wrong declaration. */}
            <motion.button whileHover={{y:-2,boxShadow:`0 4px 16px ${col}30`}} whileTap={{scale:0.98}} onClick={()=>setPicked(picked===key?null:key)}
              style={{width:"100%",textAlign:"left",border:"none",
                cursor:"pointer",padding:"0.85rem 1.1rem",
                background:picked===key?dark?`${col}18`:`${col}0c`:"transparent",
                display:"flex",alignItems:"center",justifyContent:"space-between",
                transition:"background 0.2s"}}>
              <div>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",
                  color:col,fontWeight:800,textTransform:"uppercase",
                  letterSpacing:"0.1em",marginBottom:"0.3rem"}}>{label}</div>
                {/* the identity itself is the object this card is about, so
                    it carries the weight, not the category label */}
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.42rem",
                  color:picked===key?col:pal.ink,fontWeight:800,letterSpacing:"-0.01em"}}>{formula}</div>
              </div>
              <motion.span animate={{rotate:picked===key?180:0}} transition={{duration:0.25}}
                style={{color:col,opacity:0.7,display:"inline-block",fontSize:"0.9rem"}}>▼</motion.span>
            </motion.button>
            <AnimatePresence>
              {picked===key&&(
                <motion.div initial={{opacity:0,height:0}} animate={{opacity:1,height:"auto"}}
                  exit={{opacity:0,height:0}} transition={{duration:0.28}}>
                  <div style={{padding:"0.8rem 1.1rem 1rem",borderTop:`1px solid ${col}33`}}>
                    {content}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        ))}
      </div>

      {/* Each row names the situation that summons the identity. A hero size
          and a derivation leave a reader able to derive all three and still
          unable to choose one: a formula whose job is unstated has not really
          been taught. */}
      <div style={{borderRadius:15,overflow:"hidden",marginBottom:"1rem",
        border:`2px solid ${pal.sand}`,
        boxShadow:dark?`0 5px 22px ${pal.sand}2a`:`0 5px 18px ${pal.sand}1e`}}>
        <div style={{background:`linear-gradient(120deg, ${pal.sand}, ${pal.sand}bb)`,
          padding:"0.6rem 1.2rem",fontFamily:"'DM Mono',monospace",fontSize:"0.84rem",
          fontWeight:800,letterSpacing:"0.12em",textTransform:"uppercase",color:"#fff"}}>
          Which one to reach for
        </div>
        <div style={{padding:"1rem 1.2rem",background:dark?`${pal.sand}10`:`${pal.sand}07`}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.45rem",fontWeight:700,
            color:pal.ink,lineHeight:1.45,marginBottom:"0.85rem"}}>
            Each one answers a <b style={{color:pal.sandT,fontWeight:800}}>different question</b>.
          </div>
          <div style={{display:"flex",flexDirection:"column",gap:"0.55rem"}}>
            {[
              {col:pal.warm,name:"Pythagorean",
               when:<>You know <b style={{color:pal.warmT,fontWeight:800}}>one</b> of sin or cos and want the other.</>,
               buys:"Trades a known value for its partner, up to a sign the quadrant settles."},
              {col:pal.sage,name:"Double angle",
               when:<>An angle appears <b style={{color:pal.sageT,fontWeight:800}}>twice over</b>, as 2θ next to θ.</>,
               buys:"Collapses two different angles into one, which is what makes an equation solvable."},
              {col:"#7050d0",name:"Addition",
               when:<>An awkward angle is a <b style={{color:"#7050d0",fontWeight:800}}>sum</b> of two friendly ones.</>,
               buys:"75° becomes 45° + 30°, so a value you never learned comes out of two you did."},
            ].map(({col,name,when,buys})=>(
              <div key={name} style={{borderRadius:12,padding:"0.8rem 0.95rem",
                border:`2px solid ${col}`,background:dark?`${col}12`:`${col}08`}}>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",fontWeight:800,
                  letterSpacing:"0.09em",textTransform:"uppercase",color:col,marginBottom:"0.3rem"}}>{name}</div>
                <div style={{fontSize:"1.25rem",color:pal.ink,lineHeight:1.55}}>{when}</div>
                <div style={{fontSize:"1.12rem",color:pal.ink2,lineHeight:1.6,marginTop:"0.3rem"}}>{buys}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </motion.div>

    {/* Flavour "work": the "which one to reach for" card directly above names
        the exact situation this question sets up, so the bridge walks the
        reader from that row into using it. */}
    {/* The hint is the move and the tip is the frame, so neither repeats the
        other. The frame here is why the prompt puts bars around sin θ at all,
        which a reader can notice and be puzzled by without being any closer
        to 3/5. */}
    <MCQ dark={dark} topic="Trading sin for cos" accent={"#7050d0"} flavour="work"
        bridge="The card above says the Pythagorean identity is for when you hold one of sin or cos and want the other. You are about to be handed a cosine, so go and collect the sine."
        coachTip="Those bars around sin θ are not decoration. You are handed a cosine that is negative and an identity that is about to be entirely indifferent to that fact."
        q={<>You are told <b style={{color:pal.warmT,fontWeight:800}}>cos θ = −4/5</b>. Using{" "}
          <b style={{color:"#7050d0",fontWeight:800}}>sin²θ + cos²θ = 1</b>, what is{" "}
          <b style={{color:pal.sageT,fontWeight:800}}>|sin θ|</b>?</>}
        options={["3/5","4/5","1/5","√(16/25)"]}
        correct={0}
        explanation={<>
          <ExSteps dark={dark} accent={"#7050d0"} steps={[
            <>Squaring removes the minus before it can cause trouble: cos²θ = <strong>16/25</strong>.</>,
            <>The identity is then a plain subtraction: sin²θ = 1 − 16/25 = <strong>9/25</strong>.</>,
            <>Taking the root gives |sin θ| = <strong>3/5</strong>. Nothing was solved along the way, only traded.</>,
          ]}/>
        </>}
        takeaway={<>The identity is a one step exchange rate between sin and cos. It always gives the size; only the quadrant can give the sign.</>}
        hint="Square both sides of what you were given, so the minus sign stops mattering. Then the identity is a subtraction, not an equation to solve."
        onAnswer={v=>{if(v){setAns(true)}}}
      />
      {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
        <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
          background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.06)",
          border:`1.5px solid ${pal.sage}`,fontSize:"1.18rem",color:pal.ink,lineHeight:1.8}}>
          3/5. One identity, and an unknown trig value turns into the other one. Two quantities on one string.
        </div>
        <SlideVerdict dark={dark}/>
        <LevelBadge dark={dark} label="sin²+cos²=1 · sin(2θ)=2sinθcosθ · sin(A+B)=sinAcosB+cosAsinB"/>
        <Next dark={dark} onClick={next}/>
      </motion.div>}
  </>
}


// ── S4: Graphs & transformations ─────────────────────────────────────────────
function Trig_S4({next,dark}){
  const pal=P(dark)
  const[A,setA]=useState(1)
  const[B,setB]=useState(1)
  const[C,setC]=useState(0)
  const[D,setD]=useState(0)
  const[ans,setAns]=useState(null)
  const[touchedParam,setTouchedParam]=useState(false)
  const ok=ans
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",7000)},[])

  // The plot keeps a real left gutter. PADL = 34 puts the origin at px 34, so
  // `Axes` sees room on the left (its `leftOk` test is ox > 24) and prints
  // the y numbers outside the axis, right-aligned at x = 28. An origin at px
  // 10 instead flips every y number to the INSIDE of the axis, at x = 16,
  // left-aligned, into the same band as the amplitude label, and at A = 2.5
  // the "A = 3.0" text and the "3" tick print on top of each other. The A
  // label starts at 38 with nothing behind it. Every marker below is
  // expressed through sx() and the two edge constants rather than the
  // literals 10 and W−10, so they all move with the mapping.
  const W=300,H=180
  const PADL=34,PADR=10
  const sx=v=>PADL+v/4*(W-PADL-PADR)
  const sy=v=>H/2-(v/3)*(H/2-12)
  const X0=sx(0),X4=sx(4)

  const curvePts=(()=>{
    const p=[]
    for(let i=0;i<=120;i++){
      const x=i/120*4,y=A*Math.sin(B*x*Math.PI+C)+D
      if(Math.abs(y)>3) continue
      p.push(`${p.length===0?"M":"L"}${sx(x).toFixed(1)},${sy(y).toFixed(1)}`)
    }
    return p.join(" ")
  })()
  const basePts=(()=>{
    const p=[]
    for(let i=0;i<=120;i++){
      const x=i/120*4,y=Math.sin(x*Math.PI)
      p.push(`${p.length===0?"M":"L"}${sx(x).toFixed(1)},${sy(y).toFixed(1)}`)
    }
    return p.join(" ")
  })()

  const period=(2/B).toFixed(2)
  const amplitude=Math.abs(A).toFixed(1)

  const params=[
    {key:"A",val:A,set:setA,min:0.2,max:3,step:0.1,col:pal.warm,
     label:"A",desc:`Amplitude = ${amplitude}`},
    {key:"B",val:B,set:setB,min:0.25,max:3,step:0.25,col:pal.sage,
     label:"B",desc:`Period = ${period}`},
    {key:"C",val:C,set:setC,min:-3.14,max:3.14,step:0.1,col:pal.sand,
     // This readout is ALREADY in plot units (−C/(Bπ)), so it carries no "π"
     // suffix: appending one labels a shift the graph draws one unit wide as
     // "1.00π", and the SVG marker beside it has no suffix, so the two would
     // disagree on screen. Both report the same distance in the same units.
     label:"C",desc:`Phase shift = ${(-C/(B*Math.PI)).toFixed(2)}`},
    {key:"D",val:D,set:setD,min:-2,max:2,step:0.25,col:"#7050d0",
     label:"D",desc:`Vertical shift = ${D.toFixed(2)}`},
  ]

  return <>
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:"The grey wave underneath is plain sin(x). It never moves, so you can see what each number did." },
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={pal.sand}>Sinusoidal Graphs</SlideEyebrow>
      <div style={{borderLeft:`5px solid ${pal.sand}`,paddingLeft:"1.2rem",marginBottom:"1.1rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.76rem",fontWeight:800,letterSpacing:"-0.015em",
          color:pal.ink,lineHeight:1.25,marginBottom:"0.6rem"}}>
          Four numbers control every wave in the universe.
        </div>
        {/* The list of phenomena and the equation are two beats, and an
            instruction is not a beat at all. Chips, hero, pill. */}
        <div style={{display:"flex",gap:"0.45rem",flexWrap:"wrap",marginBottom:"0.2rem"}}>
          {["sound","light","radio","tides","AC current"].map(w=>(
            <span key={w} style={{fontFamily:"'DM Mono',monospace",fontSize:"0.92rem",fontWeight:700,
              color:pal.sandT,background:dark?`${pal.sand}1c`:`${pal.sand}12`,
              border:`1px solid ${pal.sand}66`,borderRadius:16,padding:"0.2rem 0.62rem"}}>{w}</span>
          ))}
          <span style={{fontSize:"1.05rem",color:pal.ink2,alignSelf:"center"}}>all one equation</span>
        </div>
      </div>

      {/* Formula display: this is the hero of the slide, and every one of its
          four live numbers pops in its own colour, the same colour its gauge
          and its marker in the graph carry. */}
      <div style={{textAlign:"center",padding:"0.9rem 0.6rem",marginBottom:"0.9rem",
        borderRadius:13,background:dark?"rgba(168,137,62,0.1)":"rgba(168,137,62,0.07)",
        border:`2px solid ${pal.sand}55`}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.25rem",fontWeight:800,
          color:pal.ink,lineHeight:1.2,letterSpacing:"-0.02em"}}>
          y = <motion.span key={`A${A}`} initial={{scale:1.22}} animate={{scale:1}}
            transition={{type:"spring",stiffness:420,damping:17}}
            style={{display:"inline-block",color:pal.warmT}}>{A.toFixed(1)}</motion.span>·sin(
          <motion.span key={`B${B}`} initial={{scale:1.22}} animate={{scale:1}}
            transition={{type:"spring",stiffness:420,damping:17}}
            style={{display:"inline-block",color:pal.sageT}}>{B.toFixed(2)}</motion.span>πx +{" "}
          <motion.span key={`C${C}`} initial={{scale:1.22}} animate={{scale:1}}
            transition={{type:"spring",stiffness:420,damping:17}}
            style={{display:"inline-block",color:pal.sandT}}>{C.toFixed(2)}</motion.span>) +{" "}
          <motion.span key={`D${D}`} initial={{scale:1.22}} animate={{scale:1}}
            transition={{type:"spring",stiffness:420,damping:17}}
            style={{display:"inline-block",color:"#7050d0"}}>{D.toFixed(2)}</motion.span>
        </div>
        {!touchedParam&&(
          <div style={{display:"inline-flex",alignItems:"center",gap:"0.5rem",marginTop:"0.7rem",
            fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:800,
            letterSpacing:"0.08em",textTransform:"uppercase",color:pal.sandT,
            background:dark?`${pal.sand}22`:`${pal.sand}12`,border:`1.5px solid ${pal.sand}`,
            borderRadius:20,padding:"0.42rem 1rem"}}>
            <motion.span animate={{x:[0,5,0]}} transition={{duration:1.5,repeat:Infinity,ease:"easeInOut"}}
              style={{display:"inline-block"}}>↔</motion.span>
            Drag a number
          </div>
        )}
      </div>

      {/* SVG */}
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.2}}
        style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",
          boxShadow:dark?"0 6px 32px rgba(0,0,0,0.5)":"0 6px 28px rgba(0,0,0,0.12)"}}>
        <div style={{background:dark?"#110e06":"#fdf8f0"}}>
          <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{display:"block"}}>
            {[-2,-1,0,1,2].map(y=>(
              <line key={y} x1={X0} y1={sy(y)} x2={X4} y2={sy(y)}
                stroke={dark?"rgba(255,255,255,0.05)":"rgba(0,0,0,0.04)"} strokeWidth={1}/>
            ))}
            {[0,1,2,3,4].map(x=>(
              <line key={x} x1={sx(x)} y1={12} x2={sx(x)} y2={H-12}
                stroke={dark?"rgba(255,255,255,0.05)":"rgba(0,0,0,0.04)"} strokeWidth={1}/>
            ))}
            {/* The wave that most needs a frame. "Period = 2/B" and
                "amplitude = A" are claims about DISTANCES on this picture,
                and a bare horizontal line with no number on it supports
                neither. The mapping is x/4·(W−PADL−PADR)+PADL across and H/2
                − y/3·(H/2−12) down, so with the 34px left gutter x runs 64 px
                per unit and y only 26: one shared scale would put every y
                tick in the wrong place. The horizontal variable here is plain
                x, with the angle being Bπx inside the sine, so the axis is
                labelled x and not an angle unit. */}
            <Axes ox={X0} oy={sy(0)} W={W} H={H}
              sx={(W-PADL-PADR)/4} sy={(H/2-12)/3} dark={dark}/>
            {/* Base sin(x) in grey */}
            <path d={basePts} fill="none" stroke={dark?"rgba(255,255,255,0.12)":"rgba(0,0,0,0.1)"}
              strokeWidth={1.5} strokeDasharray="4,3"/>
            {/* Transformed curve */}
            <path d={curvePts} fill="none" stroke={pal.warm} strokeWidth={3} strokeLinecap="round"/>
            {/* Each parameter owns a marker in its own colour, so dragging a
                gauge visibly moves the thing its card names. Without them
                only A has a referent in this picture: the cards below claim B
                sets the period, C the phase and D the midline, and nothing on
                the graph moves that can be pointed at.

                D → the midline, drawn where the wave now oscillates about;
                B → a span bracket exactly one period wide, carrying 2/B;
                C → the wave's start offset from the grey reference wave. */}
            {/* D: the midline the wave rides on */}
            {D!==0&&<>
              <line x1={X0} y1={sy(D)} x2={X4} y2={sy(D)}
                stroke="#7050d0" strokeWidth={1.8} strokeDasharray="7,4" opacity={0.85}/>
              <text x={X4-4} y={sy(D)-6} fontSize={14} fontFamily="DM Mono" textAnchor="end"
                fill="#7050d0" fontWeight="bold"
                stroke={dark?"#110e06":"#fdf8f0"} strokeWidth={3} paintOrder="stroke">
                midline {D.toFixed(2)}
              </text>
            </>}
            {/* Amplitude markers. Each line is drawn only while its own value
                is inside the plotted band, because sy(A+D) and sy(D−A) with
                no range test put the top one at y = −40 when A = 3 meets D =
                2, off the viewBox entirely and the label with it. The "A ="
                label drops BELOW its line when that line is within a text
                height of the ceiling, which is A + D above 2.6, the case that
                otherwise clips it. */}
            {A!==1&&(()=>{
              const top=A+D,bot=D-A
              const topIn=top<=3&&top>=-3,botIn=bot<=3&&bot>=-3
              if(!topIn&&!botIn) return null
              const ty=sy(top)
              return <>
                {topIn&&<line x1={X0} y1={ty} x2={X4} y2={ty}
                  stroke={pal.warm} strokeWidth={1.2} strokeDasharray="3,4" opacity={0.55}/>}
                {botIn&&<line x1={X0} y1={sy(bot)} x2={X4} y2={sy(bot)}
                  stroke={pal.warm} strokeWidth={1.2} strokeDasharray="3,4" opacity={0.55}/>}
                {topIn&&<text x={X0+4} y={ty<22?ty+17:ty-6} fontSize={15} fontFamily="DM Mono"
                  fill={pal.warm} fontWeight="bold"
                  stroke={dark?"#110e06":"#fdf8f0"} strokeWidth={3} paintOrder="stroke">
                  A = {A.toFixed(1)}
                </text>}
              </>
            })()}
            {/* B: one whole period, measured on the graph. Whether one period
                fits in the four x units drawn is a question about the DATA,
                so it is asked in x units rather than as a pixel comparison
                against the right edge. */}
            {2/B<=4&&(()=>{
              const xe=sx(2/B)
              // The caption is about 153px wide at 15px DM Mono, so a
              // midpoint under 112 or over 212 runs it off the side of the
              // viewBox; at B = 3 the bracket is only 43px wide, and without
              // the clamp the midpoint puts the caption at x = 34 and cuts
              // its first four characters.
              const tx=Math.min(Math.max((X0+xe)/2,112),212)
              return <>
                <line x1={X0} y1={H-8} x2={xe} y2={H-8}
                  stroke={pal.sage} strokeWidth={2.5} opacity={0.9}/>
                <line x1={X0} y1={H-14} x2={X0} y2={H-2} stroke={pal.sage} strokeWidth={2.5}/>
                <line x1={xe} y1={H-14} x2={xe} y2={H-2} stroke={pal.sage} strokeWidth={2.5}/>
                <text x={tx} y={H-16} fontSize={15} fontFamily="DM Mono" textAnchor="middle"
                  fill={pal.sage} fontWeight="bold"
                  stroke={dark?"#110e06":"#fdf8f0"} strokeWidth={3} paintOrder="stroke">
                  one period = {period}
                </text>
              </>
            })()}
            {/* C: how far the wave's start has slid off the grey
                reference */}
            {C!==0&&(()=>{
              const shift=-C/(B*Math.PI)          // in the plot's own x units
              if(shift<0||shift>4) return null
              const mx=sx(shift)
              // "shifted 4.00" is about 101px wide, so a left-anchored
              // caption past x = 193 hangs off the right edge. Max shift here
              // is 3.14/(0.25π) = 4.00 exactly, which does, so the caption
              // flips sides.
              const flip=mx>193
              return <>
                <line x1={X0} y1={sy(D)} x2={mx} y2={sy(D)}
                  stroke={pal.sand} strokeWidth={4} opacity={0.75} strokeLinecap="round"/>
                <circle cx={mx} cy={sy(D)} r={5} fill={pal.sand}/>
                <text x={flip?mx-6:mx+6} y={sy(D)+20} fontSize={14} fontFamily="DM Mono"
                  textAnchor={flip?"end":"start"}
                  fill={pal.sand} fontWeight="bold"
                  stroke={dark?"#110e06":"#fdf8f0"} strokeWidth={3} paintOrder="stroke">
                  shifted {shift.toFixed(2)}
                </text>
              </>
            })()}
          </svg>
        </div>

        {/* Four sliders */}
        <div style={{padding:"0.9rem 1.2rem",
          background:dark?"rgba(0,0,0,0.2)":"rgba(255,255,255,0.9)",
          borderTop:`1px solid ${dark?"rgba(255,255,255,0.05)":"rgba(0,0,0,0.05)"}`,
          display:"flex",flexDirection:"column",gap:"0.6rem"}}>
          {params.map(({key,val,set,min,max,step,col,label,desc})=>(
            <div key={key}>
              <div style={{display:"flex",justifyContent:"space-between",alignItems:"baseline",marginBottom:"0.25rem"}}>
                {/* The gauge prints C and D to two decimals, matching the
                    hero equation two blocks up: one decimal there reads C =
                    −3.1 against C = −3.14 above, and D = 0.3 against D =
                    0.25, which is two live readouts of one number disagreeing
                    on screen. A is the only one whose step is a tenth, so it
                    keeps one decimal. */}
                <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.25rem",
                  color:col,fontWeight:800}}>{label} = {val.toFixed(key==="A"?1:2)}</span>
                <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.12rem",
                  color:col,fontWeight:700}}>{desc}</span>
              </div>
              <ParamGauge dark={dark} value={val} onChange={v=>{setTouchedParam(true);set(v)}} min={min} max={max} step={step} col={col}/>
            </div>
          ))}
        </div>
      </motion.div>

      {/* A playground says what it PROVES. Four gauges and four live readouts
          name nothing on their own, and the thing the dragging establishes is
          that the four effects are independent: each number owns one property
          of the wave and touching it leaves the other three alone. That is
          what makes reading a wave backwards possible at all, and it is the
          whole reason the slide has four separate controls instead of
          one. */}
      <div style={{borderRadius:13,padding:"0.9rem 1.1rem",marginBottom:"0.9rem",
        borderLeft:`5px solid ${pal.warm}`,
        background:dark?`${pal.warm}12`:`${pal.warm}08`}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.42rem",fontWeight:700,
          color:pal.ink,lineHeight:1.45,marginBottom:"0.4rem"}}>
          Four knobs, and <b style={{color:pal.warmT,fontWeight:800}}>none of them interfere</b>.
        </div>
        <div style={{fontSize:"1.18rem",color:pal.ink,lineHeight:1.7}}>
          Drag any one and watch the other three readouts: they do not move. Height, spacing,
          sideways position and level are separate properties of a wave, which is exactly why you
          can read a measured wave <b style={{color:pal.warmT,fontWeight:800}}>backwards</b> into four
          numbers instead of guessing at a shape.
        </div>
      </div>

      {/* Four-parameter table */}
      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"0.6rem",marginBottom:"0.9rem"}}>
        {[
          {sym:"A",col:pal.warm,name:"Amplitude",desc:"How far the peaks reach above the midline. Amplitude is |A|, so a minus sign turns the wave upside down and leaves its height alone."},
          /* The two middle cards state the rule in the one form that is true
             of either shape: divide by whatever multiplies x. Stating 2π/B
             and −C/B is the rule for y=A·sin(Bx+C) and NOT for the
             y=A·sin(Bπx+C) this playground plots, so the cards and the gauges
             would disagree. That single sentence also covers the 3sin(2x−π)
             question below, where the multiplier is 2. */
          {sym:"B",col:pal.sage,name:"Frequency",desc:"Period = 2π ÷ whatever multiplies x. B does not stretch the wave, it hurries it: bigger multiplier, tighter wave."},
          {sym:"C",col:pal.sand,name:"Phase shift",desc:"Offset = −C ÷ whatever multiplies x. It decides where the wave starts and has no say in anything else."},
          {sym:"D",col:"#7050d0",name:"Vertical shift",desc:"Lifts or drops the midline by D. The wave rides along on top of it, same shape, new sea level."},
        ].map(({sym,col,name,desc})=>(
          <div key={sym} style={{borderRadius:13,padding:"0.85rem 1rem",
            border:`2px solid ${col}`,
            background:dark?`${col}12`:`${col}08`,
            boxShadow:dark?`0 3px 16px ${col}30`:`0 3px 12px ${col}18`}}>
            <div style={{display:"flex",gap:"0.5rem",alignItems:"center",marginBottom:"0.45rem"}}>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.7rem",
                color:col,fontWeight:800,lineHeight:1}}>{sym}</span>
              <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
                color:pal.ink,fontWeight:700}}>{name}</span>
            </div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
              color:pal.ink,lineHeight:1.6}}>{desc}</div>
          </div>
        ))}
      </div>

    </motion.div>

    {/* Flavour "trap": the options shuffle 1, 2, 3 and π between the two
        labels, so a reader with the right numbers in the wrong slots still
        finds something that looks plausible. */}
    {/* The bridge keeps the useful half, that each knob owns exactly one
        property, and no narration. An opening that describes four dragged
        knobs describes the screen back to the person who has been looking at
        it. */}
    <MCQ dark={dark} topic="Reading a wave backwards" accent={pal.sand} flavour="trap"
        bridge="Each of those four knobs moved exactly one property of the wave. Read it the other way now, from the finished equation back to the numbers."
        coachTip="The sideways slide and the lift change where the wave sits, and neither can alter a height or a repeat length."
        q={<>Read this wave backwards: <b style={{color:pal.sandT,fontWeight:800}}>y = 3·sin(2x − π) + 1</b>.
          What are its <b style={{color:pal.warmT,fontWeight:800}}>amplitude</b> and{" "}
          <b style={{color:pal.sageT,fontWeight:800}}>period</b>?</>}
        options={["Amplitude=3, Period=π","Amplitude=3, Period=2π","Amplitude=1, Period=π","Amplitude=2, Period=3"]}
        correct={0}
        explanation={<>
          <ExFacts dark={dark} accent={pal.sand} items={[
            { term:"3", does:"Is the amplitude", note:"read straight off the front, no work at all" },
            { term:"2", does:"Sets the period", note:"2π ÷ 2 = π, so the wave repeats twice as often", color:pal.sageT },
            { term:"−π", does:"Slides it sideways", note:"changes where it starts, not its shape" },
            { term:"+1", does:"Lifts the midline", note:"moves the whole wave up, amplitude untouched", color:pal.warmT },
          ]}/>
        </>}
        takeaway={<>Amplitude is read off the front, period comes from the x-multiplier alone. The other two numbers move the wave without reshaping it.</>}
        hint="Amplitude and period live in two different slots of that expression, and neither of the remaining numbers touches either of them. Find the slot for each, then ask what a multiplier pressed against the x does to how often the wave repeats."
        onAnswer={v=>{if(v){setAns(true)}}}
      />
      {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
        <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
          background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.06)",
          border:`1.5px solid ${pal.sage}`,fontSize:"1.18rem",color:pal.ink,lineHeight:1.8}}>
          Sound, light, the current in the wall. Every one of them is these four numbers.
        </div>
        <SlideVerdict dark={dark}/>
        <LevelBadge dark={dark} label="amplitude = |A| · period = 2π ÷ the x-multiplier · shift = −C ÷ the x-multiplier"/>
        <Next dark={dark} onClick={next}/>
      </motion.div>}
  </>
}


// ── S5: Trig equations ────────────────────────────────────────────────────────
function Trig_S5({next,dark}){
  const pal=P(dark)
  const[phase,setPhase]=useState(0)
  const[unlocked,setUnlocked]=useState(0)
  const[ans,setAns]=useState(null)
  const ok=ans
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",7000)},[])

  const W=300,H=210,cx=150,cy=128,r=88
  const ptAt=deg=>{const rad=deg*Math.PI/180;return[cx+r*Math.cos(rad),cy-r*Math.sin(rad)]}
  const[p1x,p1y]=ptAt(30)
  const[p2x,p2y]=ptAt(150)
  const lineY=cy-r*0.5

  const steps=[
    {title:"Draw the line y = 1/2 across the circle",col:pal.warm,
     body:<>
       <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.16rem",color:pal.ink,lineHeight:1.8,marginBottom:"0.6rem"}}>
         sin(x) is the y-coordinate on the unit circle. So sin(x)=1/2 is really asking:{" "}
         <strong style={{color:pal.warmT}}>where does the circle cross the horizontal line y=1/2?</strong>
       </div>
       <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.16rem",color:pal.ink,lineHeight:1.8}}>
         You already know one crossing: the 30-60-90 triangle from two slides ago, sin(30°)=1/2.
         So x = π/6 is one solution. No new formula, just the triangle you've already built.
       </div>
     </>},
    {title:"The line crosses the circle twice",col:pal.sage,
     body:<>
       <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.16rem",color:pal.ink,lineHeight:1.8,marginBottom:"0.6rem"}}>
         A horizontal line through a circle almost always hits it at <strong style={{color:pal.sageT}}>two</strong> points,
         mirrored left-right across the vertical axis. Both points sit at the same height, so same sine.
       </div>
       <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.16rem",color:pal.ink,lineHeight:1.8}}>
         The mirror point is the same distance from 180° as the first point is from 0°:
         x = π − π/6 = 5π/6. That's the identity sin(π−θ)=sin(θ), not a rule to memorise,
         just "the circle is symmetric left to right."
       </div>
     </>},
    {title:"The circle keeps spinning, so do the solutions",col:pal.sand,
     body:<>
       <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.16rem",color:pal.ink,lineHeight:1.8,marginBottom:"0.6rem"}}>
         Nothing stops the point from going around again. After a full turn (2π) it's back at the same spot,
         crossing y=1/2 at the exact same two places, forever.
       </div>
       <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.16rem",color:pal.ink,lineHeight:1.8}}>
         So the two solutions you found aren't the only ones: they're just the first lap.
         Every solution is <strong style={{color:pal.sandT}}>x = π/6 + 2πk</strong> or{" "}
         <strong style={{color:pal.sandT}}>x = 5π/6 + 2πk</strong>, for any whole number k, positive or negative.
       </div>
     </>},
  ]

  const understood = unlocked>=steps.length
  function advance(i){
    playSound("correct")
    setUnlocked(u=>Math.max(u,i+1))
    setPhase(i<steps.length-1?i+1:-1)
  }

  return <>
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:"A trig equation asks where a line crosses a circle that never stops turning." },
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={"#c03050"}>Trig Equations</SlideEyebrow>
      <div style={{borderLeft:"5px solid #c03050",paddingLeft:"1.2rem",marginBottom:"1.1rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.76rem",fontWeight:800,letterSpacing:"-0.015em",
          color:pal.ink,lineHeight:1.25,marginBottom:"0.6rem"}}>
          Trig equations have infinitely many solutions. The circle is why.
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.22rem",
          color:pal.ink,lineHeight:1.8}}>
          A horizontal line through a sine wave hits it <em>infinitely</em> many times.
          The method is not a trick to memorise, it is reading the circle carefully.
        </div>
      </div>
    </motion.div>

    {/* The equation the whole slide reasons about is the hero here, not a
        1.15rem fragment at the end of a paragraph. */}
    <motion.div initial={{opacity:0,y:-6}} animate={{opacity:1,y:0}} transition={{delay:0.1}}
      style={{textAlign:"center",marginBottom:"0.9rem"}}>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.45rem",fontWeight:800,
        color:pal.ink,lineHeight:1.15,letterSpacing:"-0.02em"}}>
        sin(x) = <span style={{color:"#c03050"}}>1/2</span>
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:600,
        color:pal.ink,marginTop:"0.4rem"}}>
        So how many x are there?
      </div>
    </motion.div>

    {/* Live unit-circle diagram: reveals as steps are unlocked */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.15}}
      style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",
        boxShadow:dark?"0 6px 32px rgba(0,0,0,0.5)":"0 6px 28px rgba(0,0,0,0.12)"}}>
      <div style={{background:dark?"linear-gradient(135deg,#2a0e18,#4a1828)":"linear-gradient(135deg,#7a1830,#c03050)",
        padding:"0.75rem 1.3rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.25rem",color:"#fff",fontWeight:700}}>
          Where the circle meets y = 1/2
        </div>
      </div>
      <div style={{background:dark?"#150a0d":"#fdf3f5",display:"flex",justifyContent:"center"}}>
        <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{display:"block",maxWidth:320}}>
          {/* The second unit circle that earns a frame, for the most literal
              reason in the module: the slide asks where the circle crosses
              the horizontal line y = 1/2, and without a numbered y axis that
              line floats at no measured height. Stepped in halves, the red
              line lands exactly on the 0.5 tick and the question answers half
              of itself. One unit is r pixels each way; minPx 40 buys the 0.5
              step. */}
          <Axes ox={cx} oy={cy} W={W} H={H} sx={r} sy={r} dark={dark} minPx={40}/>
          <circle cx={cx} cy={cy} r={r} fill="none" stroke={dark?"rgba(255,255,255,0.18)":"rgba(0,0,0,0.14)"} strokeWidth={1.5}/>
          {/* the y=1/2 line, the whole point of the slide */}
          <line x1={20} y1={lineY} x2={W-20} y2={lineY} stroke="#c03050" strokeWidth={2} strokeDasharray="6,4" opacity={0.75}/>
          <text x={W-18} y={lineY-7} fontSize={15} fontFamily="DM Mono" fill="#c03050" fontWeight="bold" textAnchor="end">y = 1/2</text>

          {unlocked>=1&&<g>
            <line x1={cx} y1={cy} x2={p1x} y2={p1y} stroke={pal.warm} strokeWidth={2.5} opacity={0.8}/>
            <circle cx={p1x} cy={p1y} r={9} fill={pal.warm} stroke={dark?"#150a0d":"#fdf3f5"} strokeWidth={2.5}/>
            <text x={p1x+13} y={p1y-7} fontSize={19} fontFamily="DM Mono" fill={pal.warm} fontWeight="bold"
              stroke={dark?"#150a0d":"#fdf3f5"} strokeWidth={3} paintOrder="stroke">π/6</text>
          </g>}
          {unlocked>=2&&<g>
            <line x1={cx} y1={cy} x2={p2x} y2={p2y} stroke={pal.sage} strokeWidth={2.5} opacity={0.8}/>
            <circle cx={p2x} cy={p2y} r={9} fill={pal.sage} stroke={dark?"#150a0d":"#fdf3f5"} strokeWidth={2.5}/>
            <text x={p2x-13} y={p2y-7} fontSize={19} fontFamily="DM Mono" fill={pal.sage} fontWeight="bold" textAnchor="end"
              stroke={dark?"#150a0d":"#fdf3f5"} strokeWidth={3} paintOrder="stroke">5π/6</text>
          </g>}
          {/* Step 3 claims the solutions repeat forever because the point
              keeps going around, and a picture frozen at two dots gives that
              claim no referent. A radius sweeps the circle without stopping,
              and each time it passes one of the two crossings that crossing
              flashes, so every lap landing in the same two places is
              something to watch rather than read. */}
          {unlocked>=3&&<g>
            <motion.g animate={{rotate:360}} transition={{duration:5,repeat:Infinity,ease:"linear"}}
              style={{transformOrigin:`${cx}px ${cy}px`}}>
              <line x1={cx} y1={cy} x2={cx+r} y2={cy} stroke={pal.sand} strokeWidth={2} opacity={0.75}/>
              <circle cx={cx+r} cy={cy} r={6} fill={pal.sand}/>
            </motion.g>
            {[[p1x,p1y,pal.warm],[p2x,p2y,pal.sage]].map(([qx,qy,qc],k)=>(
              <motion.circle initial={{opacity:0,r:13}} key={k} cx={qx} cy={qy} r={13} fill="none" stroke={qc} strokeWidth={2.5}
                animate={{opacity:[0,0.95,0],r:[10,19,10]}}
                transition={{duration:5,repeat:Infinity,ease:"easeOut",
                  delay:k===0?5*(30/360):5*(150/360)}}/>
            ))}
            <text x={cx} y={H-4} fontSize={15} fontFamily="DM Mono" textAnchor="middle"
              fill={pal.sand} fontWeight="bold">every lap: + 2πk</text>
          </g>}
        </svg>
      </div>
      <div style={{padding:"0.65rem 1.2rem",borderTop:`1px solid ${pal.bdr}`,
        fontFamily:"'Fraunces',serif",fontSize:"1.18rem",color:pal.ink2,textAlign:"center"}}>
        {unlocked===0&&"Open step 1 below and the first crossing lands."}
        {unlocked===1&&"One crossing down. Step 2 has the other one."}
        {unlocked===2&&"Both crossings for this lap. Open step 3: the circle doesn't stop turning."}
        {understood&&<span style={{color:pal.sandT,fontWeight:700}}>Both points, every lap: +2πk forever.</span>}
      </div>
    </motion.div>

    {/* Reasoning steps: an accordion, not a quiz */}
    <div style={{display:"flex",flexDirection:"column",gap:"0.45rem",marginBottom:"0.9rem"}}>
      {steps.map(({title,col,body},i)=>(
        <motion.div key={i}
          initial={{opacity:0,x:-10}} animate={{opacity:1,x:0}}
          transition={{delay:0.06*i}}
          style={{borderRadius:14,overflow:"hidden",
            border:`2px solid ${phase===i?col:`${col}44`}`,
            boxShadow:phase===i?dark?`0 5px 24px ${col}44`:`0 5px 18px ${col}22`:"none",
            transition:"border-color 0.2s,box-shadow 0.2s"}}>
          <motion.button whileHover={{y:-2,boxShadow:`0 4px 16px ${col}30`}} whileTap={{scale:0.98}}
            onClick={()=>setPhase(phase===i?-1:i)}
            style={{width:"100%",textAlign:"left",border:"none",
              cursor:"pointer",padding:"0.85rem 1.1rem",
              background:phase===i?dark?`${col}18`:`${col}0c`:"transparent",
              display:"flex",alignItems:"center",gap:"0.9rem",transition:"background 0.2s"}}>
            <div style={{width:28,height:28,borderRadius:"50%",flexShrink:0,
              background:unlocked>i?col:phase===i?col:dark?`${col}25`:`${col}15`,
              border:`2px solid ${col}`,
              display:"flex",alignItems:"center",justifyContent:"center",
              fontFamily:"'DM Mono',monospace",fontSize:"0.98rem",
              color:(unlocked>i||phase===i)?"#fff":col,fontWeight:800}}>
              {unlocked>i?"✓":i+1}
            </div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.24rem",
              color:phase===i?col:pal.ink,fontWeight:700,transition:"color 0.2s"}}>
              {title}
            </div>
            <motion.span animate={{rotate:phase===i?180:0}} transition={{duration:0.25}}
              style={{color:col,opacity:0.7,display:"inline-block",fontSize:"0.9rem",
                marginLeft:"auto",flexShrink:0}}>▼</motion.span>
          </motion.button>
          <AnimatePresence>
            {phase===i&&(
              <motion.div initial={{opacity:0,height:0}} animate={{opacity:1,height:"auto"}}
                exit={{opacity:0,height:0}} transition={{duration:0.28}}>
                <div style={{padding:"0 1.1rem 1rem",borderTop:`1px solid ${col}33`}}>
                  <div style={{paddingTop:"0.8rem"}}>{body}</div>
                  <motion.button whileHover={{x:4}} whileTap={{scale:0.97}}
                    onClick={e=>{e.stopPropagation();advance(i)}}
                    style={{marginTop:"0.8rem",background:col,border:"none",
                      borderRadius:10,padding:"0.6rem 1.4rem",
                      color:"#fff",fontSize:"1.02rem",fontWeight:700,
                      cursor:"pointer",boxShadow:`0 4px 16px ${col}44`}}>
                    {i<steps.length-1?"Next insight →":"Got it →"}
                  </motion.button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>
      ))}
    </div>

    {/* Done */}
    {understood&&(
      <motion.div initial={{opacity:0,scale:0.96,y:12}} animate={{opacity:1,scale:1,y:0}}
        transition={{type:"spring",stiffness:200,damping:20}}
        style={{borderRadius:14,overflow:"hidden",marginBottom:"0.9rem",
          border:`2px solid ${pal.sage}`,
          boxShadow:dark?`0 6px 28px ${pal.sage}44`:`0 6px 22px ${pal.sage}28`}}>
        <div style={{background:pal.sage,padding:"0.8rem 1.1rem",
          display:"flex",alignItems:"center",gap:"0.8rem"}}>
          <span style={{fontSize:"1.4rem"}}>✓</span>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.25rem",color:"#fff",fontWeight:800}}>
            sin(x) = 1/2 → x = π/6 + 2πk  or  x = 5π/6 + 2πk
          </div>
        </div>
        {/* The closing method gives each of its three parts its own row and
            its own reason, so it reads as consequences of the picture above
            it rather than a sequence to follow. One line with an arrow chain
            and a parenthetical is the shape of a recipe, not of an idea. */}
        <div style={{padding:"0.95rem 1.1rem",background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.06)"}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.38rem",fontWeight:700,
            color:pal.ink,lineHeight:1.45,marginBottom:"0.7rem"}}>
            Three questions, and they never change.
          </div>
          <div style={{display:"flex",flexDirection:"column",gap:"0.5rem"}}>
            {[
              {col:pal.warm,q:"How big is the angle?",
               a:<>The reference angle, from the triangle you already know. It fixes the <b style={{color:pal.warmT,fontWeight:800}}>size</b>.</>},
              {col:pal.sage,q:"Which quadrants have the right sign?",
               a:<>Usually <b style={{color:pal.sageT,fontWeight:800}}>two</b> of them, because a horizontal or vertical line cuts a circle twice.</>},
              {col:pal.sand,q:"How many laps?",
               a:<>All of them, so every answer carries <b style={{color:pal.sandT,fontWeight:800}}>+2πk</b>. Tangent repeats twice as often, so it carries +πk.</>},
            ].map(({col,q,a},i)=>(
              <div key={i} style={{borderRadius:11,padding:"0.7rem 0.9rem",
                borderLeft:`5px solid ${col}`,background:dark?`${col}14`:`${col}09`}}>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.24rem",fontWeight:700,
                  color:col,lineHeight:1.35}}>{q}</div>
                <div style={{fontSize:"1.15rem",color:pal.ink,lineHeight:1.6,marginTop:"0.2rem"}}>{a}</div>
              </div>
            ))}
          </div>
        </div>
      </motion.div>
    )}

    {/* ── The sideways cut, the half-step the question needs ───────────────────
        The whole slide reasons with a HORIZONTAL line, which is the sine
        case, and then the question below asks for cos(x) = −√2/2, whose two
        solutions come from a VERTICAL line and land in a different pair of
        quadrants. The quadrant signs are taught back on the special-angles
        slide; this card is the half-step that connects them, so nothing in
        the question needs a rule that was never on screen. */}
    {understood&&(
      <motion.div initial={{opacity:0,y:10}} animate={{opacity:1,y:0}} transition={{delay:0.15}}
        style={{borderRadius:15,overflow:"hidden",marginBottom:"0.9rem",
          border:`2px solid ${pal.warm}`,
          boxShadow:dark?`0 5px 24px ${pal.warm}2e`:`0 5px 18px ${pal.warm}20`}}>
        <div style={{background:`linear-gradient(120deg, ${pal.warm}, ${pal.warm}bb)`,
          padding:"0.6rem 1.2rem",fontFamily:"'DM Mono',monospace",fontSize:"0.84rem",
          fontWeight:800,letterSpacing:"0.12em",textTransform:"uppercase",color:"#fff"}}>
          And if it says cos instead of sin
        </div>
        <div style={{padding:"1rem 1.2rem",background:dark?`${pal.warm}10`:`${pal.warm}07`}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.45rem",fontWeight:700,
            color:pal.ink,lineHeight:1.45,marginBottom:"0.75rem"}}>
            Turn the line <b style={{color:pal.warmT,fontWeight:800}}>sideways</b>. Nothing else changes.
          </div>
          <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(215px,1fr))",gap:"0.6rem",
            marginBottom:"0.8rem"}}>
            {[
              {col:pal.sage,lab:"sin x = k",line:"a horizontal line",
               cut:"cuts the circle at two points at the same height",
               where:<>both on the <b style={{color:pal.sageT,fontWeight:800}}>top</b> half when k is positive, both on the bottom when k is negative</>},
              {col:pal.warm,lab:"cos x = k",line:"a vertical line",
               cut:"cuts the circle at two points the same distance across",
               where:<>both on the <b style={{color:pal.warmT,fontWeight:800}}>right</b> half when k is positive, both on the left when k is negative</>},
            ].map(({col,lab,line,cut,where})=>(
              <div key={lab} style={{borderRadius:12,padding:"0.85rem 1rem",
                border:`2px solid ${col}`,background:dark?`${col}14`:`${col}0a`}}>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",fontWeight:800,
                  color:col,lineHeight:1.2}}>{lab}</div>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:700,
                  color:pal.ink,marginTop:"0.25rem"}}>{line}</div>
                <div style={{fontSize:"1.08rem",color:pal.ink2,lineHeight:1.55,marginTop:"0.2rem"}}>{cut}</div>
                <div style={{fontSize:"1.12rem",color:pal.ink,lineHeight:1.6,marginTop:"0.35rem"}}>{where}</div>
              </div>
            ))}
          </div>
          <div style={{borderRadius:11,padding:"0.75rem 0.95rem",
            borderLeft:`5px solid ${pal.sand}`,background:dark?`${pal.sand}16`:`${pal.sand}0b`}}>
            <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.7}}>
              A negative cosine puts both answers on the <b style={{color:pal.sandT,fontWeight:800}}>left</b> half,
              which is quadrants two and three. The two points there sit the reference angle away from the
              horizontal axis on either side of it, so they are <b style={{color:pal.sandT,fontWeight:800}}>π − ref</b> and{" "}
              <b style={{color:pal.sandT,fontWeight:800}}>π + ref</b>.
            </div>
          </div>
        </div>
      </motion.div>
    )}

    {understood&&<>
      {/* Flavour "listen": nothing here is new. It checks two things stated
          earlier, the reference angle from the special-angles slide and the
          sideways-line card directly above. */}
      <MCQ dark={dark} topic="Both solutions, one lap" accent={"#c03050"} flavour="listen"
        bridge="Everything up to here used a horizontal line, and the card above has just turned it on its side for cosine. This one is a cosine with a minus in front of it, so both halves of that matter."
        coachTip="The reflection widget a few slides back built angles like these out of a first-quadrant one. This is that same machinery, used in anger."
        q={<>Solve <b style={{color:"#c03050",fontWeight:800}}>cos x = −√2/2</b> on{" "}
          <b style={{color:pal.ink,fontWeight:800}}>[0, 2π)</b>. How many solutions, and where?</>}
        options={[
          "Two solutions: x = 3π/4 and x = 5π/4",
          "One solution: x = 3π/4",
          "Two solutions: x = π/4 and x = 7π/4",
          "Four solutions in [0, 2π)",
        ]}
        correct={0}
        explanation={<>
          <ExSteps dark={dark} accent={"#c03050"} steps={[
            <>Size first, sign later: <strong>√2/2</strong> is the 45-45-90 value, so the reference angle is <strong>π/4</strong>.</>,
            <>Feed that single number into the two slots: π − π/4 = <strong>3π/4</strong> and π + π/4 = <strong>5π/4</strong>.</>,
          ]}/>
          {/* A COSINE equation is a vertical cut, as the card immediately
              above has just finished explaining. Calling it a horizontal cut
              here would contradict the slide's own teaching two paragraphs
              later. The count of two is unaffected. */}
          <ExNote dark={dark} accent={"#c03050"} label="Why the count was two before you started">
            A vertical cut across the circle meets it in <strong>two</strong> places for any value strictly
            between −1 and 1. The number of answers was settled by the picture, not by the arithmetic.
          </ExNote>
        </>}
        takeaway={<>Size and sign are decided separately: the reference angle fixes how far from the horizontal axis, the sign of the value fixes which half of the circle.</>}
        hint="The size √2/2 belongs to a triangle you already know, so get the reference angle out of it first. Then ask the circle where a negative cosine is even allowed to live, and how many spots that leaves you."
        onAnswer={v=>{if(v){setAns(true)}}}
      />
      {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
        <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
          background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.06)",
          border:`1.5px solid ${pal.sage}`,fontSize:"1.18rem",color:pal.ink,lineHeight:1.8}}>
          {/* The condition is stated rather than left as "two solutions,
              always", which the ExNote a few lines above contradicts: it is
              careful to say strictly between −1 and 1, because a cut at
              exactly ±1 grazes the circle once and a cut outside ±1 misses
              it. Stating it costs three words. The badge also keeps k for the
              given value alone: using k for the lap counter in the same line
              makes x=arcsin(k)+2πk read as though the two were one
              number. */}
          Two solutions in [0,2π) for any sin or cos value strictly between −1 and 1, one when it is
          exactly ±1, none beyond. The picture settles the count before any arithmetic does.
        </div>
        <SlideVerdict dark={dark}/>
        <LevelBadge dark={dark} label="sin(x)=k → x=arcsin(k)+2πn and x=π−arcsin(k)+2πn"/>
        <Next dark={dark} onClick={next}/>
      </motion.div>}
    </>}
  </>
}


// ── S6: Law of sines & cosines ────────────────────────────────────────────────
function Trig_S6({next,dark}){
  const pal=P(dark)
  const[picked,setPicked]=useState(null)
  const[ans,setAns]=useState(null)
  const ok=ans
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",7000)},[])

  const W=300,H=218
  // The Law of Cosines card calls the formula "Pythagoras with one correction
  // term that vanishes at 90°", and a fixed polygon under it would show
  // nothing of that term vanishing, leaving the claim pure assertion. Vertex
  // C is a free drag, with no target zone and no gate, and the strip under
  // the triangle recomputes a²+b², the correction −2ab·cos C, and c² live.
  // Park C where the angle reads 90° and the correction hits 0 on screen,
  // leaving a²+b²=c².
  const A=[50,170],B=[250,170]
  const [C,setC]=useState([150,40])
  const [movedC,setMovedC]=useState(false)
  const triSvgRef=useRef(null)
  const dragCRef=useRef(false)
  function cFromClient(clientX,clientY){
    const el=triSvgRef.current
    if(!el) return C
    const rect=el.getBoundingClientRect()
    const x=(clientX-rect.left)*(W/rect.width)
    const y=(clientY-rect.top)*(H/rect.height)
    return [Math.max(14,Math.min(W-14,x)), Math.max(14,Math.min(150,y))]
  }
  function cDown(e){ e.currentTarget.setPointerCapture(e.pointerId); dragCRef.current=true; setMovedC(true); setC(cFromClient(e.clientX,e.clientY)) }
  function cMove(e){ if(dragCRef.current) setC(cFromClient(e.clientX,e.clientY)) }
  function cUp(){ dragCRef.current=false }

  // Lengths are reported in a readable unit (25 drawing px = 1 unit), so the
  // squares in the strip below land in the tens rather than the tens of
  // thousands. Nothing about the relationship changes, only the scale.
  const U=25
  const sideA=Math.sqrt((C[0]-B[0])**2+(C[1]-B[1])**2)/U // opposite to A = BC
  const sideB=Math.sqrt((A[0]-C[0])**2+(A[1]-C[1])**2)/U // opposite to B = AC
  const sideC=Math.sqrt((A[0]-B[0])**2+(A[1]-B[1])**2)/U // opposite to C = AB
  // Angle at vertex C, from the two sides meeting there (CA and CB).
  const angC=(()=>{
    const u=[A[0]-C[0],A[1]-C[1]], v=[B[0]-C[0],B[1]-C[1]]
    const nu=Math.hypot(u[0],u[1]), nv=Math.hypot(v[0],v[1])
    if(nu===0||nv===0) return 0
    return Math.acos(Math.max(-1,Math.min(1,(u[0]*v[0]+u[1]*v[1])/(nu*nv))))*180/Math.PI
  })()
  // Everything in the strip is in the same drawing units the labels already
  // use.
  const sumSq=sideA*sideA+sideB*sideB
  const correction=-2*sideA*sideB*Math.cos(angC*Math.PI/180)
  const isRight=Math.abs(angC-90)<1.2

  const laws=[
    {
      key:"sines",col:pal.warm,
      label:"Law of Sines",
      formula:"a/sin A = b/sin B = c/sin C",
      content:<>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.8,marginBottom:"0.85rem"}}>
          Divide any side by the sine of the angle opposite it and you get the same number every time.
          That shared number is the <strong style={{color:pal.warmT}}>diameter of the circumscribed circle</strong>, the circle through all three vertices, which I did not believe until I checked it.
        </div>

        {/* Where a theorem is stated and then illustrated, the illustration
            is made the REASON it is true. The law asserted and then applied,
            with the circumscribed-circle fact offered as a second assertion,
            teaches neither. It is really a one-line consequence of measuring
            a single height in two ways, and that argument is short enough to
            draw. Drop the perpendicular from C onto AB: reading it from A's
            corner gives b·sin A, reading it from B's corner gives a·sin B,
            and they are the same segment. */}
        <div style={{borderRadius:13,overflow:"hidden",marginBottom:"0.9rem",
          border:`2px solid ${pal.warm}`}}>
          <div style={{background:`linear-gradient(120deg, ${pal.warm}, ${pal.warm}bb)`,
            padding:"0.55rem 1.05rem",fontFamily:"'DM Mono',monospace",fontSize:"0.8rem",
            fontWeight:800,letterSpacing:"0.11em",textTransform:"uppercase",color:"#fff"}}>
            Why it has to be true
          </div>
          <div style={{padding:"0.9rem 1.05rem",background:dark?`${pal.warm}10`:`${pal.warm}07`}}>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.35rem",fontWeight:700,
              color:pal.ink,lineHeight:1.45,marginBottom:"0.7rem"}}>
              Measure <b style={{color:pal.warmT,fontWeight:800}}>one height</b> two different ways.
            </div>

            <svg viewBox="0 0 260 130" width="100%" style={{display:"block",maxWidth:300,margin:"0 auto 0.7rem"}}>
              <polygon points="30,110 230,110 150,24" fill={dark?`${pal.warm}18`:`${pal.warm}0c`}
                stroke={pal.warm} strokeWidth={2}/>
              {/* the altitude from C, the one segment both readings
                  describe */}
              <line x1={150} y1={24} x2={150} y2={110} stroke={pal.sage} strokeWidth={2.5} strokeDasharray="6,4"/>
              <rect x={150} y={98} width={12} height={12} fill="none" stroke={pal.sage} strokeWidth={1.8}/>
              <text x={158} y={70} fontSize={17} fontFamily="DM Mono" fill={pal.sage} fontWeight="bold"
                stroke={dark?"#1a1714":"#fff"} strokeWidth={3} paintOrder="stroke">h</text>
              {/* corners */}
              <text x={20} y={120} fontSize={15} fontFamily="Fraunces,serif" fill={pal.warm} fontWeight={700}>A</text>
              <text x={234} y={120} fontSize={15} fontFamily="Fraunces,serif" fill={pal.warm} fontWeight={700}>B</text>
              <text x={146} y={18} fontSize={15} fontFamily="Fraunces,serif" fill={pal.warm} fontWeight={700}>C</text>
              {/* the two sides that carry the two readings */}
              <text x={78} y={58} fontSize={14} fontFamily="DM Mono" fill={pal.ink2} fontWeight="bold"
                stroke={dark?"#1a1714":"#fff"} strokeWidth={3} paintOrder="stroke">b</text>
              <text x={198} y={58} fontSize={14} fontFamily="DM Mono" fill={pal.ink2} fontWeight="bold"
                stroke={dark?"#1a1714":"#fff"} strokeWidth={3} paintOrder="stroke">a</text>
              <text x={130} y={126} fontSize={12} fontFamily="Fraunces,serif" fill={dark?"#8a7a58":"#a09070"}
                textAnchor="middle">the same dashed segment, twice</text>
            </svg>

            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"0.5rem",marginBottom:"0.7rem"}}>
              {[
                {from:"From A's corner",eq:"h = b · sin A"},
                {from:"From B's corner",eq:"h = a · sin B"},
              ].map(({from,eq})=>(
                <div key={from} style={{borderRadius:10,padding:"0.6rem 0.75rem",textAlign:"center",
                  border:`1.5px solid ${pal.warm}66`,background:dark?"rgba(0,0,0,0.22)":"rgba(255,255,255,0.7)"}}>
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.82rem",fontWeight:800,
                    letterSpacing:"0.06em",textTransform:"uppercase",color:pal.ink2}}>{from}</div>
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:800,
                    color:pal.warmT,marginTop:"0.2rem"}}>{eq}</div>
                </div>
              ))}
            </div>
            <div style={{fontSize:"1.18rem",color:pal.ink,lineHeight:1.7}}>
              One segment cannot have two lengths, so b·sin A = a·sin B, and dividing across gives{" "}
              <b style={{color:pal.warmT,fontWeight:800}}>a/sin A = b/sin B</b>. Drop the height from a different
              corner and the third ratio joins them.
            </div>
          </div>
        </div>

        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",color:pal.warmT,
          fontWeight:700,textTransform:"uppercase",letterSpacing:"0.08em",marginBottom:"0.5rem"}}>
          When to use
        </div>
        <div style={{display:"flex",flexDirection:"column",gap:"0.3rem",marginBottom:"0.85rem"}}>
          {[
            {tag:"AAS / ASA",desc:"Two angles and any one side, then find the rest"},
            {tag:"SSA",desc:"Two sides and an angle that is not between them, the one case that can hand you two different triangles"},
          ].map(({tag,desc})=>(
            <div key={tag} style={{display:"grid",gridTemplateColumns:"90px 1fr",gap:"0.7rem",
              alignItems:"center",padding:"0.45rem 0.7rem",borderRadius:8,
              background:dark?`${pal.warm}10`:`${pal.warm}07`,
              border:`1px solid ${pal.warm}30`}}>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",
                color:pal.warmT,fontWeight:800}}>{tag}</span>
              <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink}}>{desc}</span>
            </div>
          ))}
        </div>

        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",color:pal.warmT,
          fontWeight:700,textTransform:"uppercase",letterSpacing:"0.08em",marginBottom:"0.5rem"}}>
          Worked example
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink2,
          lineHeight:1.7,marginBottom:"0.6rem"}}>
          Given: A = 30°, a = 5, B = 45°. Find side b.
        </div>
        <div style={{display:"flex",flexDirection:"column",gap:"0.3rem"}}>
          {[
            "b/sin B = a/sin A",
            "b/sin 45° = 5/sin 30°",
            "b = 5 · sin(45°) / sin(30°)",
            "b = 5 · (√2/2) / (1/2)",
            "b = 5√2  ≈  7.07  ✓",
          ].map((s,i)=>(
            <div key={i} style={{fontFamily:"'DM Mono',monospace",fontSize:"1.1rem",
              color:i===4?pal.warmT:pal.ink,fontWeight:i===4?700:400,
              borderLeft:i===4?`3px solid ${pal.warm}`:"none",
              paddingLeft:i===4?"0.7rem":"0"}}>{s}</div>
          ))}
        </div>
      </>,
    },
    {
      key:"cosines",col:pal.sage,
      label:"Law of Cosines",
      formula:"c² = a² + b² − 2ab·cos C",
      content:<>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.16rem",color:pal.ink,lineHeight:1.8,marginBottom:"0.85rem"}}>
          Pythagoras with one correction term bolted on for the angle not being 90°.
          Put C at 90° and cos(90°) = 0 kills that term outright, leaving exactly <strong style={{color:pal.sageT}}>a² + b² = c²</strong>.
          Move C either way and the correction comes back to fix the answer.
        </div>

        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",color:pal.sageT,
          fontWeight:700,textTransform:"uppercase",letterSpacing:"0.08em",marginBottom:"0.5rem"}}>
          When to use
        </div>
        <div style={{display:"flex",flexDirection:"column",gap:"0.3rem",marginBottom:"0.85rem"}}>
          {[
            {tag:"SAS",desc:"Two sides plus the included angle, then find the opposite side"},
            {tag:"SSS",desc:"All three sides known, so find any angle via cos C = (a²+b²−c²)/2ab"},
          ].map(({tag,desc})=>(
            <div key={tag} style={{display:"grid",gridTemplateColumns:"90px 1fr",gap:"0.7rem",
              alignItems:"center",padding:"0.45rem 0.7rem",borderRadius:8,
              background:dark?`${pal.sage}10`:`${pal.sage}07`,
              border:`1px solid ${pal.sage}30`}}>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",
                color:pal.sageT,fontWeight:800}}>{tag}</span>
              <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink}}>{desc}</span>
            </div>
          ))}
        </div>

        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",color:pal.sageT,
          fontWeight:700,textTransform:"uppercase",letterSpacing:"0.08em",marginBottom:"0.5rem"}}>
          Worked example
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink2,
          lineHeight:1.7,marginBottom:"0.6rem"}}>
          Given: a = 5, b = 7, C = 60°. Find side c.
        </div>
        <div style={{display:"flex",flexDirection:"column",gap:"0.3rem"}}>
          {[
            "c² = a² + b² − 2ab·cos C",
            "c² = 25 + 49 − 2(5)(7)·cos 60°",
            "c² = 74 − 70 · (1/2)",
            "c² = 74 − 35 = 39",
            "c  = √39  ≈  6.24  ✓",
          ].map((s,i)=>(
            <div key={i} style={{fontFamily:"'DM Mono',monospace",fontSize:"1.1rem",
              color:i===4?pal.sageT:pal.ink,fontWeight:i===4?700:400,
              borderLeft:i===4?`3px solid ${pal.sage}`:"none",
              paddingLeft:i===4?"0.7rem":"0"}}>{s}</div>
          ))}
        </div>
      </>,
    },
  ]

  return <>
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:"Turns out Pythagoras was just a special case this whole time." },
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={pal.warm}>Non-Right Triangles</SlideEyebrow>
      <div style={{borderLeft:`5px solid ${pal.warm}`,paddingLeft:"1.2rem",marginBottom:"1.1rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.76rem",fontWeight:800,letterSpacing:"-0.015em",
          color:pal.ink,lineHeight:1.25,marginBottom:"0.6rem"}}>
          Pythagoras only works for right triangles. These two laws work for any triangle.
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
          color:pal.ink,lineHeight:1.85}}>
          Navigation, surveying, structural engineering: almost no real triangle is right-angled.
          Two laws cover all of them, and the only real work is picking <em>which one</em>.
        </div>
      </div>
    </motion.div>

    {/* Triangle SVG */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.2}}
      style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",
        boxShadow:dark?"0 6px 32px rgba(0,0,0,0.5)":"0 6px 28px rgba(0,0,0,0.12)"}}>
      <div style={{background:dark?"#110e06":"#fdf8f0"}}>
        <svg ref={triSvgRef} viewBox={`0 0 ${W} ${H}`} width="100%"
          style={{display:"block",touchAction:"none"}}
          onPointerMove={cMove} onPointerUp={cUp} onPointerCancel={cUp}>
          {/* Triangle */}
          <polygon points={`${A[0]},${A[1]} ${B[0]},${B[1]} ${C[0]},${C[1]}`}
            fill={isRight?(dark?"rgba(74,128,112,0.16)":"rgba(45,90,78,0.1)"):(dark?"rgba(200,96,42,0.08)":"rgba(200,96,42,0.05)")}
            stroke={isRight?pal.sage:pal.warm} strokeWidth={2.5}/>
          {/* The angle at C, and its square marker the instant it reaches
              90° */}
          {(()=>{
            const u=[A[0]-C[0],A[1]-C[1]], v=[B[0]-C[0],B[1]-C[1]]
            const nu=Math.hypot(u[0],u[1])||1, nv=Math.hypot(v[0],v[1])||1
            const ua=[u[0]/nu,u[1]/nu], va=[v[0]/nv,v[1]/nv]
            const R=26
            const p1=[C[0]+ua[0]*R,C[1]+ua[1]*R], p2=[C[0]+va[0]*R,C[1]+va[1]*R]
            return <>
              <path d={`M ${p1[0]},${p1[1]} A ${R},${R} 0 0,${(ua[0]*va[1]-ua[1]*va[0])>0?1:0} ${p2[0]},${p2[1]}`}
                fill="none" stroke={isRight?pal.sage:"#7050d0"} strokeWidth={2.5}/>
              {isRight&&<rect x={-7} y={-7} width={14} height={14} fill="none" stroke={pal.sage} strokeWidth={2}
                transform={`translate(${C[0]+(ua[0]+va[0])*10},${C[1]+(ua[1]+va[1])*10}) rotate(${Math.atan2(ua[1],ua[0])*180/Math.PI})`}/>}
              <text x={C[0]+(ua[0]+va[0])*24} y={C[1]+(ua[1]+va[1])*24+6} fontSize={19} fontFamily="DM Mono"
                textAnchor="middle" fill={isRight?pal.sage:"#7050d0"} fontWeight="bold"
                stroke={dark?"#110e06":"#fdf8f0"} strokeWidth={3} paintOrder="stroke">
                {angC.toFixed(0)}°
              </text>
            </>
          })()}
          {/* Vertices */}
          {[[A,"A",pal.warm,-18,8],[B,"B",pal.sage,10,8]].map(([pt,lbl,col,dx,dy])=>(
            <g key={lbl}>
              <circle cx={pt[0]} cy={pt[1]} r={6} fill={col} stroke={dark?"#110e06":"#fdf8f0"} strokeWidth={2}/>
              <text x={pt[0]+dx} y={pt[1]+dy} fontSize={16} fontFamily="Fraunces,serif"
                fill={col} fontWeight={700}>{lbl}</text>
            </g>
          ))}
          {/* C is the handle. It announces itself with a halo until first
              drag. */}
          {!movedC&&(
            <motion.circle initial={{r:14,opacity:0.8}} cx={C[0]} cy={C[1]} r={14} fill="none" stroke="#7050d0" strokeWidth={2.5}
              animate={{r:[14,26,14],opacity:[0.8,0,0.8]}}
              transition={{duration:1.9,repeat:Infinity,ease:"easeOut"}}/>
          )}
          <circle cx={C[0]} cy={C[1]} r={13} fill="#7050d0" stroke={dark?"#110e06":"#fdf8f0"} strokeWidth={2.5}
            style={{cursor:"grab"}} onPointerDown={cDown}/>
          <text x={C[0]} y={C[1]+5} fontSize={14} fontFamily="Fraunces,serif" textAnchor="middle"
            fill="#fff" fontWeight={700} style={{pointerEvents:"none"}}>C</text>
          {/* Side labels (a=BC, b=CA, c=AB) */}
          <text x={(B[0]+C[0])/2+12} y={(B[1]+C[1])/2} fontSize={16} fontFamily="DM Mono"
            fill={pal.warm} fontWeight="bold"
            stroke={dark?"#110e06":"#fdf8f0"} strokeWidth={3} paintOrder="stroke">a≈{sideA.toFixed(1)}</text>
          <text x={(A[0]+C[0])/2-18} y={(A[1]+C[1])/2} fontSize={16} fontFamily="DM Mono"
            fill={pal.sage} fontWeight="bold" textAnchor="end"
            stroke={dark?"#110e06":"#fdf8f0"} strokeWidth={3} paintOrder="stroke">b≈{sideB.toFixed(1)}</text>
          <text x={(A[0]+B[0])/2} y={(A[1]+B[1])/2+18} fontSize={16} fontFamily="DM Mono"
            fill="#7050d0" fontWeight="bold" textAnchor="middle"
            stroke={dark?"#110e06":"#fdf8f0"} strokeWidth={3} paintOrder="stroke">c≈{sideC.toFixed(1)}</text>
          {/* Convention note */}
          <text x={W/2} y={H-6} fontSize={12} fontFamily="Fraunces,serif"
            fill={dark?"#8a7a58":"#a09070"} textAnchor="middle">
            Lowercase = side · Uppercase = opposite angle
          </text>
        </svg>
      </div>

      {/* The payoff lives under the picture and recomputes while the drag
          continues: the correction term crosses zero at the exact frame the
          angle reads 90°, and the two sides of the equation meet. */}
      <div style={{padding:"0.75rem 1rem",borderTop:`1px solid ${pal.bdr}`,
        background:isRight?(dark?"rgba(74,128,112,0.14)":"rgba(45,90,78,0.08)")
          :(dark?"rgba(0,0,0,0.18)":"rgba(255,255,255,0.75)")}}>
        <div style={{display:"flex",alignItems:"center",justifyContent:"center",gap:"0.4rem",
          flexWrap:"wrap",fontFamily:"'DM Mono',monospace"}}>
          <span style={{fontSize:"1.05rem",color:pal.ink2}}>c² =</span>
          <span style={{fontSize:"1.35rem",fontWeight:800,color:pal.warmT}}>{sumSq.toFixed(1)}</span>
          <span style={{fontSize:"1.05rem",color:pal.ink2}}>(a²+b²)</span>
          <span style={{fontSize:"1.15rem",color:pal.ink2}}>{correction>=0?"+":"−"}</span>
          <motion.span key={correction.toFixed(1)} initial={{scale:1.22}} animate={{scale:1}}
            transition={{type:"spring",stiffness:420,damping:17}}
            style={{display:"inline-block",fontSize:"1.35rem",fontWeight:800,
              color:isRight?pal.sageT:"#7050d0"}}>
            {Math.abs(correction).toFixed(1)}
          </motion.span>
          <span style={{fontSize:"1.05rem",color:pal.ink2}}>=</span>
          <span style={{fontSize:"1.35rem",fontWeight:800,color:"#7050d0"}}>{(sideC*sideC).toFixed(1)}</span>
        </div>
        <div style={{textAlign:"center",marginTop:"0.35rem",fontFamily:"'Fraunces',serif",
          fontSize:"1.15rem",fontWeight:700,color:isRight?pal.sageT:pal.ink2}}>
          {isRight
            ? "C is 90°, the correction is 0, and this is exactly Pythagoras ✓"
            : `the correction term is what ${angC.toFixed(0)}° costs you`}
        </div>
        {/* What this drag PROVES, in one line. */}
        {movedC&&(
          <div style={{textAlign:"center",marginTop:"0.4rem",fontSize:"1.15rem",
            color:pal.ink2,lineHeight:1.6}}>
            The correction is not a patch bolted onto Pythagoras. It measures exactly how far
            C is from <b style={{color:pal.sageT,fontWeight:800}}>90°</b>, and it is the only thing
            standing between this triangle and a right one.
          </div>
        )}
        {!movedC&&(
          <div style={{textAlign:"center",marginTop:"0.5rem"}}>
            <span style={{display:"inline-flex",alignItems:"center",gap:"0.5rem",
              fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:800,
              letterSpacing:"0.08em",textTransform:"uppercase",color:"#7050d0",
              background:dark?"rgba(112,80,208,0.2)":"rgba(112,80,208,0.1)",
              border:"1.5px solid #7050d0",borderRadius:20,padding:"0.42rem 1rem"}}>
              <motion.span animate={{scale:[1,1.25,1]}} transition={{duration:1.5,repeat:Infinity,ease:"easeInOut"}}
                style={{display:"inline-block"}}>✥</motion.span>
              Drag C to 90°
            </span>
          </div>
        )}
      </div>
    </motion.div>

    {/* Two law cards */}
    <div style={{display:"flex",flexDirection:"column",gap:"0.5rem",marginBottom:"0.9rem"}}>
      {laws.map(({key,col,label,formula,content})=>(
        <motion.div key={key} initial={{opacity:0,x:-12}} animate={{opacity:1,x:0}}
          style={{borderRadius:14,overflow:"hidden",
            border:`2px solid ${picked===key?col:`${col}50`}`,
            boxShadow:picked===key?dark?`0 6px 28px ${col}44`:`0 6px 22px ${col}28`:"none",
            transition:"border-color 0.25s,box-shadow 0.25s"}}>
          <motion.button whileHover={{y:-2,boxShadow:`0 4px 16px ${col}30`}} whileTap={{scale:0.98}} onClick={()=>setPicked(picked===key?null:key)}
            style={{width:"100%",textAlign:"left",border:"none",
              cursor:"pointer",padding:"0.85rem 1.1rem",
              background:picked===key?dark?`${col}18`:`${col}0c`:"transparent",
              display:"flex",alignItems:"center",justifyContent:"space-between",
              transition:"background 0.2s"}}>
            <div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",
                color:col,fontWeight:800,textTransform:"uppercase",letterSpacing:"0.1em",marginBottom:"0.3rem"}}>{label}</div>
              {/* the law itself carries the weight, not its category
                  label */}
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.36rem",color:picked===key?col:pal.ink,fontWeight:800,letterSpacing:"-0.01em"}}>{formula}</div>
            </div>
            <motion.span animate={{rotate:picked===key?180:0}} transition={{duration:0.25}}
              style={{color:col,opacity:0.7,display:"inline-block",fontSize:"0.9rem"}}>▼</motion.span>
          </motion.button>
          <AnimatePresence>
            {picked===key&&(
              <motion.div initial={{opacity:0,height:0}} animate={{opacity:1,height:"auto"}}
                exit={{opacity:0,height:0}} transition={{duration:0.28}}>
                <div style={{padding:"0.85rem 1.1rem 1rem",borderTop:`1px solid ${col}33`}}>
                  {content}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>
      ))}
    </div>

    {/* Flavour "work": the drag above has already shown the correction term
        appearing and vanishing, so this is the same quantity computed by hand
        rather than a new idea. */}
    {/* Four bare values, and each wrong one is a slip somebody actually
        makes: 117 drops the correction, 171 adds it instead of subtracting
        it, 54 reports the correction on its own. Options that announce
        themselves as mistakes in their own text, against a correct one
        showing its working, can be sorted without knowing any trigonometry at
        all. The explanation names 117 and 54, and the takeaway's "under 90°
        pulls the side in" is exactly what rules out 171. */}
    <MCQ dark={dark} topic="Choosing the law" accent={pal.sage} flavour="work"
      bridge="You parked C at ninety degrees and watched the correction term fall to nothing. It is sixty degrees here, which means the correction is back, and it has a sign."
      coachTip="An angle narrower than a right angle pulls the far side in, so c² has to land below a² + b². That is a check you can run before any arithmetic."
      q={<>A triangle has <b style={{color:pal.warmT,fontWeight:800}}>a = 6</b>,{" "}
        <b style={{color:pal.sageT,fontWeight:800}}>b = 9</b> and the angle between them{" "}
        <b style={{color:"#7050d0",fontWeight:800}}>C = 60°</b>. What is{" "}
        <b style={{color:pal.ink,fontWeight:800}}>c²</b>?</>}
      options={["c² = 63","c² = 117","c² = 171","c² = 54"]}
      correct={0}
      explanation={<>
        <ExSteps dark={dark} accent={pal.sage} steps={[
          <>Two sides with the angle wedged between them is the Law of Cosines' case, and Pythagoras alone would say 36 + 81 = <strong>117</strong>.</>,
          <>The correction is 2ab·cos C = 108·(1/2) = <strong>54</strong>, and at 60° it is taken away rather than added, leaving c² = <strong>63</strong>.</>,
        ]}/>
      </>}
      takeaway={<>An angle under 90° pulls the opposite side in, so c² comes out below a² + b². Over 90° pushes it out and c² lands above. The sign of the correction is a check on your answer before you compute it.</>}
      hint="Two sides with the angle wedged between them picks one of the two laws outright. Write that formula down before substituting anything, and keep your eye on the sign in front of its correction term."
      onAnswer={v=>{if(v){setAns(true)}}}
    />
    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.06)",
        border:`1.5px solid ${pal.sage}`,fontSize:"1.18rem",color:pal.ink,lineHeight:1.8}}>
        The Law of Cosines contains Pythagoras as a special case. One formula, all triangles.
      </div>
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label="Sines: AAS/ASA/SSA · Cosines: SAS/SSS · Pythagoras is C=90° case"/>
      <Next dark={dark} onClick={next}/>
    </motion.div>}
  </>
}


// ── S7: Euler's formula ───────────────────────────────────────────────────────
// The three values a coordinate on the unit circle can take at a quarter-turn
// multiple. Deliberately only three: the commitment in step four is about
// which coordinate is which, not about arithmetic, and a longer list would
// turn a reading into a guess.
const PI_CHOICES=[{v:-1,label:"−1"},{v:0,label:"0"},{v:1,label:"1"}]
function Trig_S7({next,dark}){
  const pal=P(dark)
  const[phase,setPhase]=useState(0)
  const[theta,setTheta]=useState(0)
  const[auto,setAuto]=useState(false)
  const[trail,setTrail]=useState([])
  const[ans,setAns]=useState(null)
  const ok=ans
  const[dragging,setDragging]=useState(false)
  const[hasDragged,setHasDragged]=useState(false)
  // The commitment step four takes before it will open the complex plane: the
  // reader states cos π and sin π, commits, and only the point arriving at −1
  // settles it. `reachedPI` latches, so the payoff survives spinning past π.
  const[predCos,setPredCos]=useState(null)
  const[predSin,setPredSin]=useState(null)
  const[committed,setCommitted]=useState(false)
  const[reachedPI,setReachedPI]=useState(false)
  const tickRef=useRef(null)
  const svgRef=useRef(null)
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",7000)},[])
  // A state updater has to be a pure function of its argument: React is free
  // to run it twice, and does under StrictMode in development. Calling
  // setTrail from inside the setTheta updater therefore pushes an extra copy
  // of the same angle into the trail, the comet tail advances at double speed
  // and its 90-sample window covers half the arc it is meant to. The angle is
  // kept in a ref so the next value is computed outside any updater, and both
  // pieces of state are then set once each, from the effect body where side
  // effects belong.
  const thetaRef=useRef(theta)
  useEffect(()=>{thetaRef.current=theta},[theta])
  useEffect(()=>{
    if(!auto)return
    tickRef.current=setInterval(()=>{
      const n=(thetaRef.current+0.022)%(Math.PI*2)
      thetaRef.current=n
      setTheta(n)
      setTrail(tr=>{const a=[...tr,n];return a.length>90?a.slice(-90):a})
    },40)
    return()=>clearInterval(tickRef.current)
  },[auto])

  const W=280,H=240,cx=140,cy=120,r=92
  const cosV=Math.cos(theta),sinV=Math.sin(theta)
  const px=cx+r*cosV,py=cy-r*sinV
  const thetaDeg=Math.round(theta*180/Math.PI)
  const isPI=Math.abs(theta-Math.PI)<0.08
  const springT2=dragging?{duration:0}:{type:"spring",stiffness:80,damping:14}
  const bothRight=predCos===-1&&predSin===0
  // The latch. Declared below `isPI` deliberately: a hook whose dependency
  // array reads a const declared later in the body throws on the very first
  // render. Landing on −1 is the whole payoff, so the auto-spin stops there
  // instead of sliding past, and θ snaps to π exactly so the readout prints
  // −1.00 + 0.00i rather than a rounding of it.
  useEffect(()=>{
    if(!committed||reachedPI||!isPI) return
    setReachedPI(true)
    setAuto(false)
    setTheta(Math.PI)
    thetaRef.current=Math.PI
    playSound("correct")
  },[committed,reachedPI,isPI])

  function angleFromClient2(clientX,clientY){
    const svg=svgRef.current
    if(!svg) return theta
    const rect=svg.getBoundingClientRect()
    const scaleX=W/rect.width,scaleY=H/rect.height
    const x=(clientX-rect.left)*scaleX,y=(clientY-rect.top)*scaleY
    let a=Math.atan2(-(y-cy),x-cx)
    if(a<0) a+=Math.PI*2
    return a
  }
  function onDragDown2(e){
    e.currentTarget.setPointerCapture(e.pointerId)
    setAuto(false); setDragging(true); setHasDragged(true); setTrail([])
    setTheta(angleFromClient2(e.clientX,e.clientY))
  }
  function onDragMove2(e){ if(dragging) setTheta(angleFromClient2(e.clientX,e.clientY)) }
  function onDragUp2(){ setDragging(false) }

  const steps=[
    {
      title:"First: what is eˣ?",
      col:pal.warm,
      body:<>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.16rem",color:pal.ink,lineHeight:1.85,marginBottom:"0.8rem"}}>
          e ≈ 2.718, and e² = e·e, e³ = e·e·e. Fine so far.
          <br/>
          Now multiply e by itself e<sup>2.7</sup> times. Or e<sup>−1</sup> times.
          <br/><br/>
          You cannot, so e<sup>x</sup> was defined for <em>any</em> number x through its Taylor series instead:
        </div>
        <div style={{background:dark?"rgba(0,0,0,0.15)":"rgba(0,0,0,0.04)",
          borderRadius:12,padding:"1rem 1.2rem",marginBottom:"0.9rem",
          border:`1px solid ${pal.warm}30`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.15rem",
            color:pal.warmT,fontWeight:700,marginBottom:"0.5rem",lineHeight:1.6}}>
            eˣ = 1 + x + x²/2! + x³/3! + x⁴/4! + …
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink2,lineHeight:1.7}}>
            Every term is xⁿ/n!, and the factorial on the bottom makes the sum converge for <em>any</em> x,
            real or imaginary. That is the crack everything else gets through.
          </div>
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.16rem",color:pal.ink,lineHeight:1.85,
          padding:"0.75rem 1rem",borderRadius:10,
          background:dark?`${pal.warm}0e`:`${pal.warm}08`,
          border:`1.5px solid ${pal.warm}44`}}>
          The question Euler asked:{" "}
          <strong style={{color:pal.warmT}}>what happens if you replace x with iθ?</strong>
          <br/>
          {/* Priority is not the interesting claim, and would not be true
              either: a logarithmic form of the same relation was published
              decades earlier. The claim is that the series has no opinion
              about whether x is real, so the substitution is legal before it
              is meaningful. */}
          <span style={{color:pal.ink2,fontSize:"1.15rem"}}>
            The series never asked whether x was real, so nothing stops you.
          </span>
        </div>
      </>,
    },
    {
      title:"Plug in iθ and simplify",
      col:"#7050d0",
      body:<>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.16rem",color:pal.ink,lineHeight:1.85,marginBottom:"0.7rem"}}>
          Substitute x = iθ into the series.
          Remember: i² = −1, i³ = −i, i⁴ = 1, then it repeats.
        </div>
        {/* θ reminder chip */}
        <div style={{display:"inline-flex",alignItems:"center",gap:"0.6rem",
          padding:"0.4rem 0.9rem",borderRadius:8,marginBottom:"0.7rem",
          background:dark?"rgba(112,80,208,0.12)":"rgba(112,80,208,0.08)",
          border:"1.5px solid rgba(112,80,208,0.35)"}}>
          <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",
            color:"#7050d0",fontWeight:700,lineHeight:1}}>θ</span>
          <span style={{fontFamily:"'Fraunces',serif",fontSize:"0.97rem",
            color:pal.ink2}}>= the angle (theta), <em>not</em> zero</span>
        </div>
        <div style={{background:dark?"rgba(0,0,0,0.12)":"rgba(0,0,0,0.03)",
          borderRadius:12,padding:"1rem 1.2rem",marginBottom:"0.9rem",
          border:"1px solid rgba(112,80,208,0.2)"}}>
          {[
            {s:"e^(iθ) = 1 + iθ + (iθ)²/2! + (iθ)³/3! + …",note:"start with the series",c:pal.ink2},
            {s:"     = 1 + iθ − θ²/2! − iθ³/3! + θ⁴/4! + …",note:"i²=−1, i³=−i, i⁴=1",c:pal.ink2},
            {s:"     = (1 − θ²/2! + θ⁴/4! − …)",note:"",c:pal.ink,w:400},
            {s:"     + i(θ − θ³/3! + θ⁵/5! − …)",note:"group real and imaginary",c:pal.ink,w:400},
            {s:"     = cos θ  +  i · sin θ  ✓",note:"",c:"#7050d0",w:700},
          ].map(({s,note,c,w},i)=>(
            <div key={i} style={{marginBottom:i===3?"0.6rem":"0"}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.08rem",
                color:c,fontWeight:w||400,lineHeight:1.65}}>{s}</div>
              {note&&<div style={{fontFamily:"'Fraunces',serif",fontSize:"0.98rem",
                color:pal.ink2,paddingLeft:"1rem",marginBottom:"0.1rem",
                fontStyle:"italic"}}>{note}</div>}
            </div>
          ))}
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.16rem",color:pal.ink,lineHeight:1.85,
          padding:"0.75rem 1rem",borderRadius:10,
          background:dark?"rgba(112,80,208,0.08)":"rgba(112,80,208,0.05)",
          border:"1px solid rgba(112,80,208,0.2)"}}>
          The real terms collect into the Taylor series for{" "}
          <strong style={{color:pal.warmT}}>cos θ</strong>.
          The imaginary terms collect into the Taylor series for{" "}
          <strong style={{color:pal.sageT}}>sin θ</strong>.
          <br/>
          Three completely separate functions, one underlying series.
          That's not a coincidence. That's why the formula is true.
        </div>
      </>,
    },
    {
      title:"Set θ = π",
      col:"#e03060",
      body:<>
        {/* This step substitutes θ=π and stops there. The two values and
            everything that follows from them live in step four, where the
            reader has to call them before the plane will open. Naming both
            values here, and printing e^(iπ)+1 = 0 as a hero on top of them,
            leaves step four asking for a prediction whose answer is two cards
            above it. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.16rem",color:pal.ink,lineHeight:1.85,marginBottom:"0.8rem"}}>
          The formula has no opinion about which angle you hand it, so hand it{" "}
          <strong style={{color:"#e03060"}}>half a turn</strong>.
        </div>
        <div style={{background:dark?"rgba(0,0,0,0.18)":"rgba(0,0,0,0.04)",
          borderRadius:12,padding:"0.9rem 1.1rem",marginBottom:"0.9rem",
          border:"1px solid rgba(224,48,96,0.25)"}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.24rem",lineHeight:1.6,
            color:pal.ink,fontWeight:700}}>
            e<sup>iπ</sup> = cos(π) + i · sin(π)
          </div>
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.16rem",color:pal.ink,lineHeight:1.85,
          padding:"0.8rem 1.05rem",borderRadius:10,
          background:dark?"rgba(224,48,96,0.07)":"rgba(224,48,96,0.04)",
          border:"1px solid rgba(224,48,96,0.2)"}}>
          Nothing has been computed yet, and that is the point: the most famous line in
          mathematics has just been reduced to{" "}
          <strong style={{color:"#e03060"}}>two readings on the unit circle</strong>, the across
          one and the up one, taken half a lap from the start.
        </div>
      </>,
    },
    {
      title:"Call the two values, then watch",
      col:pal.sage,
      body:<>
        {/* Steps one to three are derivations to read. A spinnable plane with
            a sentence on top asking for a prediction is not a commitment, so
            the plane is sealed until the reader states cos π and sin π and
            commits; then it opens, and the verdict is the point arriving at
            −1 with the live readout underneath it, not a tick from the
            page. */}
        {!committed&&(
          <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}
            style={{borderRadius:13,padding:"1rem 1.1rem",marginBottom:"0.7rem",
              border:`2px solid ${pal.sage}`,
              background:dark?`${pal.sage}14`:`${pal.sage}0a`}}>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.34rem",fontWeight:800,
              color:pal.ink,lineHeight:1.45,marginBottom:"0.25rem"}}>
              Half a lap from 1, the point stands somewhere definite. Where?
            </div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.12rem",
              color:pal.ink2,lineHeight:1.6,marginBottom:"0.85rem"}}>
              cos is the across-coordinate, sin the up one. Name both before the plane opens.
            </div>
            {[
              {k:"cos",sym:"cos π",set:setPredCos,val:predCos,c:pal.warmT},
              {k:"sin",sym:"sin π",set:setPredSin,val:predSin,c:pal.sageT},
            ].map(({k,sym,set,val,c})=>(
              <div key={k} style={{display:"flex",alignItems:"center",gap:"0.6rem",
                flexWrap:"wrap",marginBottom:"0.55rem"}}>
                <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.24rem",
                  fontWeight:800,color:c,minWidth:62}}>{sym} =</span>
                {PI_CHOICES.map(o=>(
                  <motion.button key={o.v} whileTap={{scale:0.94}}
                    onClick={()=>set(o.v)}
                    style={{fontFamily:"'DM Mono',monospace",fontSize:"1.14rem",fontWeight:800,
                      cursor:"pointer",borderRadius:11,padding:"0.42rem 0.95rem",
                      border:`2px solid ${val===o.v?c:`${c}4d`}`,
                      background:val===o.v?(dark?`${c}30`:`${c}1a`):"transparent",
                      color:val===o.v?c:pal.ink2}}>{o.label}</motion.button>
                ))}
              </div>
            ))}
            <motion.button whileHover={predCos!==null&&predSin!==null?{y:-2}:{}}
              whileTap={predCos!==null&&predSin!==null?{scale:0.97}:{}}
              onClick={()=>{if(predCos!==null&&predSin!==null){setCommitted(true);playSound("correct")}}}
              disabled={predCos===null||predSin===null}
              style={{width:"100%",marginTop:"0.5rem",padding:"0.8rem",
                border:"none",borderRadius:12,fontSize:"1.08rem",fontWeight:700,
                fontFamily:"inherit",
                color:predCos!==null&&predSin!==null?"#fff":pal.ink2,
                background:predCos!==null&&predSin!==null?pal.sage:dark?"#2a2620":"#e6e0d5",
                cursor:predCos!==null&&predSin!==null?"pointer":"not-allowed",
                boxShadow:predCos!==null&&predSin!==null?`0 6px 20px ${pal.sage}44`:"none"}}>
              {/* The label names both the thing being committed and what it
                  buys. "Commit to it" says neither what "it" is nor what
                  pressing produces. */}
              Lock both in, open the plane
            </motion.button>
          </motion.div>
        )}
        {/* Mini complex plane */}
        {committed&&<>
        <div style={{borderRadius:13,overflow:"hidden",marginBottom:"0.7rem",
          border:`1.5px solid ${pal.sage}55`}}>
          <div style={{background:dark?"#0a0814":"#f2eeff"}}>
            <svg ref={svgRef} viewBox={`0 0 ${W} ${H}`} width="100%"
              style={{display:"block",cursor:dragging?"grabbing":"grab",touchAction:"none"}}
              onPointerDown={onDragDown2} onPointerMove={onDragMove2}
              onPointerUp={onDragUp2} onPointerCancel={onDragUp2}>
              <rect x={0} y={0} width={W} height={H} fill="transparent"/>
              {[-1,0,1].map(v=>[
                <line key={`h${v}`} x1={cx+r*v} y1={12} x2={cx+r*v} y2={H-12}
                  stroke="rgba(112,80,208,0.07)" strokeWidth={1}/>,
                <line key={`vv${v}`} x1={12} y1={cy+r*v} x2={W-12} y2={cy+r*v}
                  stroke="rgba(112,80,208,0.07)" strokeWidth={1}/>
              ])}
              {/* The complex plane gets a real frame, labelled Re and Im
                  rather than x and y, so it is numbered instead of merely
                  implied and e^(iθ) = cos θ + i sin θ can be read off as two
                  measured coordinates. Radius r pixels per unit both ways;
                  minPx 40 puts the ticks on halves. */}
              <Axes ox={cx} oy={cy} W={W} H={H} sx={r} sy={r} dark={dark}
                xLabel="Re" yLabel="Im" minPx={40}/>
              <circle cx={cx} cy={cy} r={r} fill="none" stroke="rgba(112,80,208,0.18)" strokeWidth={2}/>
              {/* Trail */}
              {trail.length>1&&<polyline
                points={trail.map(t=>`${cx+r*Math.cos(t)},${cy-r*Math.sin(t)}`).join(" ")}
                fill="none" stroke="#9060e8" strokeWidth={2.5} opacity={0.5}
                strokeLinecap="round" strokeLinejoin="round"/>}
              {/* Special dots */}
              {[{t:0,l:"1",dx:10,dy:4},{t:Math.PI,l:"−1",dx:-12,dy:4,a:"end"},
                {t:Math.PI/2,l:"i",dx:6,dy:-8},{t:3*Math.PI/2,l:"−i",dx:6,dy:14}].map(({t,l,dx,dy,a})=>(
                <g key={l}>
                  <circle cx={cx+r*Math.cos(t)} cy={cy-r*Math.sin(t)} r={5}
                    fill="rgba(112,80,208,0.6)" stroke={dark?"#0a0814":"#f2eeff"} strokeWidth={1.5}/>
                  <text x={cx+r*Math.cos(t)+dx} y={cy-r*Math.sin(t)+dy}
                    fontSize={15} fontFamily="DM Mono" fill="rgba(112,80,208,0.9)"
                    fontWeight={700} textAnchor={a||"start"}>{l}</text>
                </g>
              ))}
              {/* Radius */}
              <motion.line initial={{x2:px,y2:py}} x1={cx} y1={cy} x2={px} y2={py}
                stroke={isPI?"#ff4080":"#7050d0"} strokeWidth={2.5}
                animate={{x2:px,y2:py}} transition={springT2}/>
              {/* Glow and point: drag this anywhere in the diagram to set
                  θ */}
              <motion.circle initial={{cx:px,cy:py}} cx={px} cy={py} r={20} fill={isPI?"#ff4080":"#7050d0"} opacity={0.14}
                animate={{cx:px,cy:py}} transition={springT2}/>
              {/* a breathing halo instead of a sentence saying which dot to
                  grab */}
              {!hasDragged&&!auto&&(
                <motion.circle initial={{r:16,opacity:0.8}} cx={px} cy={py} r={16} fill="none" stroke="#7050d0" strokeWidth={2.5}
                  animate={{r:[16,30,16],opacity:[0.8,0,0.8]}}
                  transition={{duration:1.9,repeat:Infinity,ease:"easeOut"}}/>
              )}
              <motion.circle initial={{cx:px,cy:py}} cx={px} cy={py} r={12}
                fill={isPI?"#ff4080":"#7050d0"} stroke={dark?"#0a0814":"#f2eeff"} strokeWidth={2.5}
                animate={{cx:px,cy:py}} transition={springT2}/>
            </svg>
          </div>
          <div style={{padding:"0.7rem 1rem",
            background:dark?"rgba(0,0,0,0.25)":"rgba(255,255,255,0.85)",
            borderTop:"1px solid rgba(112,80,208,0.1)"}}>
            {/* The instruction sentence is a pill; in its place the formula
                itself sits here at readable size with both halves live and
                colour matched to the cos and sin used everywhere else in this
                module, so the identity is being evaluated in front of the
                reader as the point turns. */}
            <div style={{textAlign:"center",fontFamily:"'DM Mono',monospace",
              fontSize:"1.35rem",fontWeight:800,marginBottom:"0.45rem",
              color:isPI?"#e03060":pal.ink}}>
              e<sup>i·{(theta/Math.PI).toFixed(2)}π</sup> ={" "}
              <span style={{color:pal.warmT}}>{cosV.toFixed(2)}</span>
              {sinV<0?" − ":" + "}
              <span style={{color:pal.sageT}}>{Math.abs(sinV).toFixed(2)}</span>i
            </div>
            <div style={{display:"flex",justifyContent:"space-between",alignItems:"center"}}>
              <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.12rem",
                color:isPI?"#e03060":pal.ink2}}>
                {!hasDragged&&!auto?<span style={{display:"inline-flex",alignItems:"center",gap:"0.5rem",
                  fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:800,
                  letterSpacing:"0.08em",textTransform:"uppercase",color:"#7050d0",
                  background:dark?"rgba(112,80,208,0.2)":"rgba(112,80,208,0.1)",
                  border:"1.5px solid #7050d0",borderRadius:20,padding:"0.36rem 0.9rem"}}>↻ Spin to π</span>:
                 isPI?"⚡ θ = 180°: half a turn, exactly":
                 auto?<span style={{color:"#7050d0",fontWeight:700}}>Rotating on its own. Drag to take control.</span>:
                 `θ = ${thetaDeg}°`}
              </span>
              {/* The label names both things this control does: it sends the
                  point back to the start AND then turns it on its own. At
                  0.75rem it was also the smallest text on the slide. */}
              {!auto&&<motion.button whileHover={{scale:1.05}} whileTap={{scale:0.95}}
                onClick={()=>{setTheta(0);setTrail([]);setAuto(true)}}
                style={{background:"none",border:"1.5px solid rgba(112,80,208,0.35)",
                  borderRadius:7,padding:"0.25rem 0.7rem",marginLeft:"0.6rem",
                  fontFamily:"'DM Mono',monospace",fontSize:"0.92rem",
                  color:"#7050d0",cursor:"pointer",flexShrink:0}}>Spin it from 0</motion.button>}
            </div>
          </div>
        </div>
        {!reachedPI&&(
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.16rem",
            color:pal.ink2,lineHeight:1.7,marginBottom:"0.3rem"}}>
            Your call is locked in. Take the point round to the far side and let the
            readout settle it.
          </div>
        )}
        {reachedPI&&<motion.div initial={{opacity:0,y:10}} animate={{opacity:1,y:0}}
          transition={{duration:0.35}}>
          <div style={{borderRadius:13,padding:"0.85rem 1rem",marginBottom:"0.8rem",
            border:`2px solid ${bothRight?pal.sage:"#A32D2D"}`,
            background:bothRight?(dark?"rgba(45,90,78,0.15)":"rgba(45,90,78,0.07)")
              :(dark?"rgba(163,45,45,0.15)":"rgba(163,45,45,0.07)")}}>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.26rem",fontWeight:800,
              color:pal.ink,lineHeight:1.45,marginBottom:"0.55rem"}}>
              {bothRight
                ?"Both of them, exactly as you called them."
                :"The circle disagrees with part of that."}
            </div>
            {[
              {sym:"cos π",said:predCos,truth:-1,c:pal.warmT,why:"the across-coordinate, and the point is hard against the left of the circle"},
              {sym:"sin π",said:predSin,truth:0,c:pal.sageT,why:"the up-coordinate, and the point is exactly level with the centre"},
            ].map(({sym,said,truth,c,why})=>(
              <div key={sym} style={{display:"flex",gap:"0.6rem",alignItems:"baseline",
                marginBottom:"0.3rem",flexWrap:"wrap"}}>
                <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.18rem",fontWeight:800,
                  color:said===truth?pal.sage:"#A32D2D",width:18,flexShrink:0}}>
                  {said===truth?"✓":"✗"}
                </span>
                <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.18rem",fontWeight:800,color:c}}>
                  {sym} = {truth===-1?"−1":"0"}
                </span>
                <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.1rem",color:pal.ink2,
                  lineHeight:1.55,minWidth:0}}>
                  {said===truth?why:<>you called it {said===-1?"−1":said===1?"1":"0"}; it is {why}</>}
                </span>
              </div>
            ))}
          </div>
          <div style={{textAlign:"center",padding:"1rem",marginBottom:"0.9rem",
            borderRadius:14,background:dark?"rgba(224,48,96,0.1)":"rgba(224,48,96,0.07)",
            border:"2px solid rgba(224,48,96,0.45)",
            boxShadow:dark?"0 4px 20px rgba(224,48,96,0.3)":"0 4px 16px rgba(224,48,96,0.15)"}}>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.5rem",fontWeight:800,color:"#e03060",
              marginBottom:"0.3rem"}}>
              e<sup>iπ</sup> + 1 = 0
            </div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.16rem",color:pal.ink2}}>
              −1 + 0i is just −1, and adding 1 to it gives zero.
            </div>
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.16rem",color:pal.ink,lineHeight:1.85,
            padding:"0.8rem 1.05rem",borderRadius:10,
            background:dark?"rgba(224,48,96,0.07)":"rgba(224,48,96,0.04)",
            border:"1px solid rgba(224,48,96,0.2)"}}>
            Five constants from completely different areas of mathematics:
            <strong style={{color:"#d04808"}}> e</strong> (calculus),
            <strong style={{color:"#7050d0"}}> i</strong> (algebra),
            <strong style={{color:pal.sageT}}> π</strong> (geometry),
            <strong style={{color:pal.sandT}}> 1</strong> and
            <strong style={{color:pal.ink}}> 0</strong> (arithmetic).
            They meet here because{" "}
            <strong style={{color:"#e03060"}}>exponential growth and rotation are the same operation</strong>
            {" "}(written in different languages).
          </div>
        </motion.div>}
        </>}
      </>,
    },
  ]

  return <>
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:"Rotation, trig and complex numbers are secretly the same thing." },
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={"#7050d0"}>Euler's Formula</SlideEyebrow>
      <div style={{borderLeft:"5px solid #7050d0",paddingLeft:"1.2rem",marginBottom:"1.1rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.81rem",fontWeight:800,letterSpacing:"-0.015em",
          color:pal.ink,lineHeight:1.25,marginBottom:"0.6rem"}}>
          What if you raise e to an imaginary power?
        </div>
        {/* Slide-opening paragraphs sit at 1.15rem across the module, so this
            one does too; at 1.1rem S7 opens visibly quieter than S1, S3, S5
            and S8. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.22rem",
          color:pal.ink,lineHeight:1.85}}>
          This sounds like nonsense. e is an ordinary number, and nothing in everyday life gets raised
          to an imaginary power. What comes out is{" "}
          <strong style={{color:"#7050d0"}}>the most beautiful equation ever written</strong>.
        </div>
      </div>

      {/* Formula preview */}
      <div style={{textAlign:"center",padding:"0.85rem 1rem 0.7rem",marginBottom:"1.1rem",
        borderRadius:14,
        background:dark?"rgba(112,80,208,0.1)":"rgba(112,80,208,0.07)",
        border:"2px solid rgba(112,80,208,0.35)"}}>
        {/* this is the object the whole slide builds toward */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.4rem",fontWeight:800,color:"#7050d0",
          letterSpacing:"-0.02em",lineHeight:1.2}}>
          e<sup>iθ</sup> = <span style={{color:pal.warmT}}>cos θ</span> + i · <span style={{color:pal.sageT}}>sin θ</span>
        </div>
      </div>
    </motion.div>

    {/* Four guided steps */}
    <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.18rem",color:pal.ink,fontWeight:600,
      marginBottom:"0.7rem"}}>
      Four steps to get there.
    </div>
    <div style={{display:"flex",flexDirection:"column",gap:"0.45rem",marginBottom:"0.9rem"}}>
      {steps.map(({title,col,body},i)=>(
        <motion.div key={i}
          initial={{opacity:0,x:-10}} animate={{opacity:1,x:0}}
          transition={{delay:0.06*i}}
          style={{borderRadius:14,overflow:"hidden",
            border:`2px solid ${phase===i?col:`${col}44`}`,
            boxShadow:phase===i?dark?`0 5px 24px ${col}44`:`0 5px 18px ${col}22`:"none",
            transition:"border-color 0.2s,box-shadow 0.2s"}}>
          <motion.button whileHover={{y:-2,boxShadow:`0 4px 16px ${col}30`}} whileTap={{scale:0.98}} onClick={()=>setPhase(phase===i?-1:i)}
            style={{width:"100%",textAlign:"left",border:"none",
              cursor:"pointer",padding:"0.85rem 1.1rem",
              background:phase===i?dark?`${col}18`:`${col}0c`:"transparent",
              display:"flex",alignItems:"center",gap:"0.9rem",
              transition:"background 0.2s"}}>
            <div style={{width:28,height:28,borderRadius:"50%",flexShrink:0,
              background:phase===i?col:dark?`${col}25`:`${col}15`,
              border:`2px solid ${col}`,
              display:"flex",alignItems:"center",justifyContent:"center",
              fontFamily:"'DM Mono',monospace",fontSize:"0.98rem",
              color:phase===i?"#fff":col,fontWeight:800}}>
              {i+1}
            </div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.24rem",
              color:phase===i?col:pal.ink,fontWeight:700,transition:"color 0.2s"}}>
              {title}
            </div>
            <motion.span animate={{rotate:phase===i?180:0}} transition={{duration:0.25}}
              style={{color:col,opacity:0.7,display:"inline-block",fontSize:"0.9rem",
                marginLeft:"auto",flexShrink:0}}>▼</motion.span>
          </motion.button>
          <AnimatePresence>
            {phase===i&&(
              <motion.div initial={{opacity:0,height:0}} animate={{opacity:1,height:"auto"}}
                exit={{opacity:0,height:0}} transition={{duration:0.3}}>
                <div style={{padding:"0 1.1rem 1rem",borderTop:`1px solid ${col}33`}}>
                  {body}
                  {i<steps.length-1&&(
                    <motion.button whileHover={{x:4}} whileTap={{scale:0.97}}
                      onClick={e=>{e.stopPropagation();setPhase(i+1)}}
                      style={{marginTop:"0.8rem",background:col,border:"none",
                        borderRadius:10,padding:"0.6rem 1.4rem",
                        color:"#fff",fontSize:"1.06rem",fontWeight:700,
                        cursor:"pointer",boxShadow:`0 4px 16px ${col}44`}}>
                      Next step →
                    </motion.button>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>
      ))}
    </div>

    {/* Flavour "predict": the slide's own step four asks the reader to call
        the value before spinning to it, and the explanation is built the same
        way round, picture first and formula second. */}
    <MCQ dark={dark} topic="The exponent is an angle" accent={"#7050d0"} flavour="predict"
      bridge="Four steps ago this was a series nobody had put an imaginary number into, and now the exponent is simply an angle. Call this one off the picture before you let the formula confirm it."
      coachTip="Every value of e^(iθ) has length exactly one, so the exponent is not setting a size. It says only how far round from the starting point at 1 you have travelled."
      q={<>Read the exponent as a <b style={{color:pal.sandT,fontWeight:800}}>quarter turn</b> first,
        then let the formula confirm it. What is{" "}
        <b style={{color:"#7050d0",fontWeight:800}}>e<sup>iπ/2</sup></b>?</>}
      options={["i","−1","1/2 + i·(√3/2)","−i"]}
      correct={0}
      explanation={<>
        <ExSteps dark={dark} accent={"#7050d0"} steps={[
          <>A quarter turn starting from 1 puts the point at the top of the circle, so you can predict the answer before touching the formula.</>,
          <>The formula agrees: cos(π/2) = <strong>0</strong> and sin(π/2) = <strong>1</strong>, so e<sup>iπ/2</sup> = 0 + i·1 = <strong>i</strong>.</>,
        ]}/>
        <ExNote dark={dark} accent={"#7050d0"} label="Why this is the point">
          If multiplying by i is a quarter turn, then <strong>i²</strong> is two of them, which is a half
          turn, which lands on −1. The old rule falls out of the picture.
        </ExNote>
      </>}
      takeaway={<>The exponent of e<sup>iθ</sup> is not a size, it is an angle. Reading it as "how far round" makes every value of the formula predictable from the picture alone.</>}
      hint="Read iπ/2 as a quarter turn starting from 1. Where on the circle does a quarter turn put you? Then check that cos and sin of π/2 give you that same point."
      onAnswer={v=>{if(v){setAns(true)}}}
    />
    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.06)",
        border:`1.5px solid ${pal.sage}`,fontSize:"1.18rem",color:pal.ink,lineHeight:1.8}}>
        i is a 90° rotation. e^(iθ) is rotation by θ. The imaginary unit was never about "imaginary" quantities, it is about turning.
      </div>
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label="e^(iθ)=cosθ+i·sinθ · from Taylor series · e^(iπ)+1=0"/>
      <Next dark={dark} onClick={next}/>
    </motion.div>}
  </>
}


function Trig_S8({next,dark,onGoToPractice}){
  const pal=P(dark)
  const[picked,setPicked]=useState(null)
  const[ans,setAns]=useState(null)
  const ok=ans
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",7000)},[])

  // Each of these four bodies is built in the card idiom the rest of the
  // module uses rather than as a flat five-line paragraph split once by
  // <br/><br/>: a `claim` carrying the whole point at hero size, then an
  // ExSteps chain of what follows from it, one consequence per link, the last
  // one holding the weight. The physics sits in the middle of each chain, the
  // power factor, the arc-to-kilometres step, and what the Fourier weights
  // actually are.
  //
  // `tx` is the accent at text contrast: `col` is tuned for borders and a
  // 44px chip, and #2060c0 or #d04808 set as running prose on the dark card
  // background is a colour that has to be leaned into. It is named here
  // rather than inlined because each one is used twice, once as the chain's
  // rail and once on the load-bearing words inside it, where outside
  // `.mcq-explain` a bare <strong> is only bold, and bold alone is not
  // relief.
  const txAc=dark?"#e8823f":"#b8420a"
  const txNav=pal.sageT
  const txEl=dark?"#6aa0e0":"#1b55ab"
  const txSig=dark?"#a48cf0":"#5d3fbe"
  const apps=[
    {
      icon:"🔊",col:"#d04808",tx:txAc,label:"Acoustics",
      formula:"p(t) = A·sin(2πft + φ)",
      title:"Sound is a trig function",
      claim:<>A pure tone <em>is</em> a sine wave, so those three letters are three things you can hear.</>,
      chain:[
        <>f is how fast the point goes round, so f is the <strong style={{color:txAc}}>pitch</strong>; A is how far it swings, so A is the <strong style={{color:txAc}}>volume</strong>.</>,
        <>φ is inaudible on its own, and decisive the moment a second wave arrives, because waves add instant by instant.</>,
        <>Half a turn apart, every value meets its own negative and the sum is silence: <strong style={{color:txAc}}>destructive interference</strong>, sold in a box as noise cancelling.</>,
      ],
    },
    {
      icon:"🌍",col:pal.sage,tx:txNav,label:"Navigation",
      formula:"d = R·arccos(sinφ₁sinφ₂ + cosφ₁cosφ₂·cos Δλ)",
      title:"Great-circle distance",
      claim:<>The shortest route between two cities is an arc, so distance on Earth is an <em>angle</em> before it is a length.</>,
      chain:[
        <>Two places are pinned by two latitudes and one difference of longitude, and all three of those are <strong style={{color:txNav}}>angles</strong>.</>,
        <>The arccos hands back the angle the great circle subtends at the Earth's centre, and multiplying by R turns that angle into kilometres.</>,
        <>Flight routes, GPS fixes and satellite tracking all run this: the <strong style={{color:txNav}}>Law of Cosines on a sphere</strong>, not Pythagoras on a plane.</>,
      ],
    },
    {
      icon:"⚡",col:"#2060c0",tx:txEl,label:"Electrical Engineering",
      formula:"V(t) = V₀·sin(ωt + φ)",
      title:"Alternating current",
      claim:<>Mains power oscillates, and the phase between voltage and current decides how much of it does any work at all.</>,
      chain:[
        <>Both are sine waves at 50 or 60 Hz, but a coil or a capacitor delays one against the other, and that delay is φ.</>,
        <>The power a circuit actually uses is the peak product scaled by <strong style={{color:txEl}}>cos φ</strong>, so push φ towards a quarter turn and almost none of the current does work.</>,
        <><strong style={{color:txEl}}>Phasors</strong> turn each sinusoid into a complex number through Euler's formula, and the differential equations behind all of it collapse into algebra.</>,
      ],
    },
    {
      icon:"🌊",col:"#7050d0",tx:txSig,label:"Signal Processing",
      formula:"f(x) = Σ [aₙcos(nx) + bₙsin(nx)]",
      title:"Fourier series: any wave, any shape",
      claim:<><em>Every</em> periodic signal is a sum of sines and cosines. Not approximated by them, built out of them.</>,
      chain:[
        <>A square wave has corners and a sine has none, yet sines at n, 3n, 5n with the right weights build those corners exactly in the limit.</>,
        <>The weights aₙ and bₙ say how much of each frequency is present, and finding them is what a <strong style={{color:txSig}}>Fourier transform</strong> does.</>,
        <>Keep the large weights, throw the small ones away, and the signal is compressed: that is JPEG, that is MP3, and that is how an MRI reads a body.</>,
      ],
    },
  ]

  return <>
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:"All of this is running right now in your headphones, your GPS and the wall socket." },
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={pal.warm}>Applications</SlideEyebrow>
      <div style={{borderLeft:`5px solid ${pal.warm}`,paddingLeft:"1.2rem",marginBottom:"1.1rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.76rem",fontWeight:800,letterSpacing:"-0.015em",
          color:pal.ink,lineHeight:1.25,marginBottom:"0.6rem"}}>
          The universe is periodic. Trigonometry is its language.
        </div>
        {/* The list of domains is one beat; the instruction is not a beat at
            all, so it becomes the pill under the cards. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.22rem",
          color:pal.ink,lineHeight:1.8}}>
          Anything that repeats is a sine and a cosine underneath: sound, light,
          electricity, where the Earth is, your own heartbeat.
        </div>
      </div>
    </motion.div>

    {picked===null&&(
      <div style={{textAlign:"center",marginBottom:"0.8rem"}}>
        <div style={{display:"inline-flex",alignItems:"center",gap:"0.5rem",
          fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:800,
          letterSpacing:"0.08em",textTransform:"uppercase",color:pal.warmT,
          background:dark?`${pal.warm}22`:`${pal.warm}12`,border:`1.5px solid ${pal.warm}`,
          borderRadius:20,padding:"0.42rem 1rem"}}>
          <motion.span animate={{y:[0,3,0]}} transition={{duration:1.5,repeat:Infinity,ease:"easeInOut"}}
            style={{display:"inline-block"}}>▼</motion.span>
          Open a field
        </div>
      </div>
    )}

    <div style={{display:"flex",flexDirection:"column",gap:"0.5rem",marginBottom:"0.9rem"}}>
      {apps.map(({icon,col,tx,label,formula,title,claim,chain},i)=>(
        <motion.div key={label} initial={{opacity:0,x:-12}} animate={{opacity:1,x:0}}
          transition={{delay:0.07*i}}
          style={{borderRadius:14,overflow:"hidden",
            border:`2px solid ${picked===i?col:`${col}50`}`,
            boxShadow:picked===i?dark?`0 6px 28px ${col}44`:`0 6px 22px ${col}28`:"none",
            transition:"border-color 0.25s,box-shadow 0.25s"}}>
          <motion.button whileHover={{y:-2,boxShadow:`0 4px 16px ${col}30`}} whileTap={{scale:0.98}} onClick={()=>setPicked(picked===i?null:i)}
            style={{width:"100%",textAlign:"left",border:"none",
              cursor:"pointer",padding:"0.85rem 1.1rem",
              background:picked===i?dark?`${col}18`:`${col}0c`:"transparent",
              display:"flex",alignItems:"center",gap:"1rem",transition:"background 0.2s"}}>
            <div style={{width:44,height:44,borderRadius:"50%",
              background:dark?`${col}25`:`${col}15`,
              border:`2px solid ${col}55`,
              display:"flex",alignItems:"center",justifyContent:"center",
              fontSize:"1.4rem",flexShrink:0}}>{icon}</div>
            <div style={{flex:1}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",
                color:col,fontWeight:800,textTransform:"uppercase",
                letterSpacing:"0.1em",marginBottom:"0.15rem"}}>{label}</div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.22rem",
                color:picked===i?col:pal.ink,fontWeight:700,transition:"color 0.2s"}}>{title}</div>
            </div>
            {/* The formula lives in the opened card below, on its own line at
                a size that can be read, which is where a mathematical object
                belongs anyway. In the closed row it sat in a 130px box with
                wordBreak:"break-all", so "d = R·arccos(sinφ₁sinφ₂ +
                cosφ₁cosφ₂·cos Δλ)" came out as four lines split mid-symbol,
                and a formula chopped through the middle of its own operators
                is worse than no formula. */}
            <motion.span animate={{rotate:picked===i?180:0}} transition={{duration:0.25}}
              style={{color:col,opacity:0.7,display:"inline-block",fontSize:"1rem",flexShrink:0}}>▼</motion.span>
          </motion.button>
          <AnimatePresence>
            {picked===i&&(
              <motion.div initial={{opacity:0,height:0}} animate={{opacity:1,height:"auto"}}
                exit={{opacity:0,height:0}} transition={{duration:0.28}}>
                <div style={{padding:"0.8rem 1.2rem 1rem",borderTop:`1px solid ${col}33`}}>
                  <div style={{borderRadius:11,padding:"0.7rem 0.9rem",marginBottom:"0.75rem",
                    textAlign:"center",border:`1.5px solid ${col}59`,
                    background:dark?`${col}1c`:`${col}0e`,
                    fontFamily:"'DM Mono',monospace",fontSize:"1.16rem",fontWeight:800,
                    color:col,lineHeight:1.5,overflowWrap:"break-word"}}>{formula}</div>
                  {/* The claim, then what follows from it. The claim is the
                      line a reader should be able to leave with on its own;
                      the chain below is why it is true and what it buys. */}
                  <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.36rem",fontWeight:800,
                    color:pal.ink,lineHeight:1.42,marginBottom:"0.25rem",
                    borderLeft:`4px solid ${col}`,paddingLeft:"0.75rem"}}>{claim}</div>
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.8rem",fontWeight:800,
                    letterSpacing:"0.12em",textTransform:"uppercase",color:tx,
                    margin:"0.75rem 0 0.1rem"}}>What follows</div>
                  <ExSteps dark={dark} accent={tx} steps={chain}/>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>
      ))}
    </div>

    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.4}}
      style={{padding:"1rem 1.2rem",borderRadius:14,marginBottom:"0.9rem",
        background:dark?"rgba(200,96,42,0.1)":"rgba(200,96,42,0.06)",
        border:`1.5px solid ${pal.warm}55`,
        fontFamily:"'Fraunces',serif",fontSize:"1.22rem",color:pal.ink,lineHeight:1.8}}>
      You started with a point rotating on a circle.
      You've arrived at the mathematics that describes sound, electricity, the Earth's orbit, and the structure of every digital signal.
      <strong style={{color:pal.warmT}}> That's trigonometry.</strong>
    </motion.div>

    {/* Flavour "last": the final question of the Learn path, and it closes
        the loop back to the half-turn fact from slide one. */}
    {/* The tip frames what actually separates the four options, which is
        whether a shift can touch a size at all. A tip saying what the hint
        says, and saying it closer to the answer, is wasted: "diametrically
        opposite" is one step from "they negate". The correct option also
        carries no derivation of its own while the other three stay three
        words long. */}
    <MCQ dark={dark} topic="A half turn inverts a wave" accent={pal.warm} flavour="last"
      bridge="Noise cancelling is one line of trigonometry sold in a box. You already have the half-turn fact from the circle, so all this asks is what happens when a wave meets its own mirror image."
      coachTip="Half a turn changes no size anywhere on the circle, so whatever happens here happens to a sign."
      q={<>A sound wave and its noise-cancelling signal are identical but shifted by{" "}
        <b style={{color:pal.warmT,fontWeight:800}}>π</b>, half a turn. What is their{" "}
        <b style={{color:pal.sageT,fontWeight:800}}>sum</b>?</>}
      options={["Zero at every instant","Double the amplitude","The same wave again","It depends on the frequency"]}
      correct={0}
      explanation={<>
        <ExFormula dark={dark} accent={pal.warm} formula="sin(x + π) = −sin x"
          caption={<>Half a lap sends the point to the diametrically opposite spot, so both of its coordinates come back with the sign flipped.</>}/>
        <ExNote dark={dark} accent={pal.warm} label="What the headphones are doing">
          Adding the two signals adds a number to its own negative at <strong>every instant</strong>, so the
          sum is 0 all the way through. That is destructive interference, built from one geometric fact.
        </ExNote>
      </>}
      takeaway={<>Adding π to an angle negates both sin and cos, because it is a half turn. That one geometric fact is the whole mechanism behind cancellation.</>}
      hint="Adding π moves the point halfway around the circle, to the spot directly opposite. What happens to the up-coordinate of a point when you send it to the other side of the centre?"
      onAnswer={v=>{if(v){setAns(true)}}}
    />
    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.06)",
        border:`1.5px solid ${pal.sage}`,fontSize:"1.1rem",color:pal.ink,lineHeight:1.85}}>
        Zero. The phase shift of π inverts the wave, so the two cancel perfectly.
        This is the same identity you proved on the unit circle in slide 1.
      </div>
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label="sin(x+π)=−sin(x) · destructive interference · Fourier: any wave = Σ sines"/>
      <motion.button onClick={()=>onGoToPractice?.()}
        whileHover={{y:-2,boxShadow:`0 8px 28px ${pal.warm}55`}}
        whileTap={{scale:0.97}}
        style={{display:"block",width:"100%",padding:"1rem",
          background:`linear-gradient(135deg,${pal.warm},#e07020)`,
          border:"none",borderRadius:12,color:"#fff",fontSize:"1.1rem",fontWeight:700,
          cursor:"pointer",boxShadow:`0 6px 24px ${pal.warm}44`,letterSpacing:"0.01em"}}>
        Go to Practice →
      </motion.button>
    </motion.div>}
  </>
}






// ── No practice mode in this file ────────────────────────────────────────────
// `view` is seeded from the `mode` prop, so it can hold "practice", but
// Module.jsx mounts every chapter as <ModuleComponent mode="learn"> and no
// branch here renders a practice view, so such a mount falls through to the
// learn render. It would not be inert
// either: it would carry its own question bank, its own scoring and its own
// coach lines, all of which drift away from the real practice engine with
// nobody able to see the drift, and editing them is time spent on rows no
// learner can be shown. The only practice that runs is PracticeSession.


function buildSlides(dark){const pal=P(dark);return[
  {accent:pal.warm,content:({next,dark})=><Trig_S0 next={next} dark={dark}/>},
  {accent:pal.warm,content:({next,dark})=><Trig_S1 next={next} dark={dark}/>},
  {accent:pal.sage,content:({next,dark})=><Trig_S2 next={next} dark={dark}/>},
  {accent:"#7050d0",content:({next,dark})=><Trig_S3 next={next} dark={dark}/>},
  {accent:pal.sand,content:({next,dark})=><Trig_S4 next={next} dark={dark}/>},
  {accent:"#c03050",content:({next,dark})=><Trig_S5 next={next} dark={dark}/>},
  {accent:pal.warm,content:({next,dark})=><Trig_S6 next={next} dark={dark}/>},
  {accent:"#7050d0",content:({next,dark})=><Trig_S7 next={next} dark={dark}/>},
  {accent:pal.sand,content:({next,dark,onGoToPractice})=><Trig_S8 next={next} dark={dark} onGoToPractice={onGoToPractice}/>},
]}

export default function TrigonometryModule({sent,mode,darkMode,onComplete,onGoToPractice,startSlide,onSlideChange}){
  // Re-entering the chapter starts the slide tallies from nothing.
  useEffect(()=>{ resetTally() },[])
  const pal=P(darkMode)
  // `sent` is set when the reader was aimed at a specific slide from outside
  // the chapter, by the beliefs panel's "Take it apart", which knows exactly
  // which slide dismantles the belief. Module has already skipped its own
  // Learn/Practice intro for such a visit, so this component opens straight
  // on the slide: being sent somewhere and then asked where to go is not a
  // deep link.
  const[view,setView]=useState(mode==="practice"?"practice":(sent?"learn":"landing"))
  const[slide,setSlide]=useState(startSlide||0)
  // Giving the visible slide's whole subtree a `key={slide}` inside
  // AnimatePresence makes React unmount it completely on the way out and
  // build a brand new one, with fresh useState everywhere, on the way back,
  // so Previous returns a slide with every answered question and every
  // playground drag reset. `visited` tracks every slide index reached in this
  // Learn session, and the render below keeps each of those mounted forever
  // afterward, just hidden via CSS `display` when it is not the current one,
  // so its internal state sits there untouched until the reader comes back. A
  // slide never reached is still not mounted at all, so nothing narrates
  // ahead of the reader.
  const[visited,setVisited]=useState(()=>new Set([startSlide||0]))
  // Extending `visited` only from goNext leaves every other way of arriving
  // at a slide, Previous or resuming a saved session at an index nobody
  // walked to in THIS session, moving `slide` to an index the render guard
  // below counts as unvisited, and the page comes back empty with only the
  // header on it. Tracking the current slide here covers every route in,
  // including ones added later, instead of patching each navigation callback.
  useEffect(()=>{ setVisited(v=>v.has(slide)?v:new Set(v).add(slide)) },[slide])
  const slides=buildSlides(darkMode)
  useEffect(()=>{ if(view==="landing"||view==="practice")return; onSlideChange?.(slide, slides.length) },[slide, view])
  // Every slide from Trig_S0 to Trig_S8 carries its own local `SlideIntro`:
  // Pi narrates once per slide-visit, silently, only after the reader's own
  // first interaction on that slide, and never gates anything. An ambient
  // corner narration firing on mount and on every "Next" click here as well
  // would have Pi speaking twice over the same transition.
  useEffect(()=>{piSilence();stopSpeaking()},[])
  function goNext(){
    if(slide===slides.length-1){onComplete?.();return}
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
  function goToPractice(){onComplete?.();onGoToPractice?.()}
  if(view==="landing")return(
    <motion.div initial={{opacity:0,y:16}} animate={{opacity:1,y:0}}
      style={{maxWidth:720,margin:"0 auto",padding:"1rem"}}>

      <div style={{display:"flex",alignItems:"center",gap:"1.2rem",flexWrap:"wrap",
        marginBottom:"1.3rem",paddingTop:"0.6rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"2rem",fontWeight:500}}>
          <span style={{color:pal.warmT}}>sin θ</span><span style={{color:pal.ink}}>, </span>
          <span style={{color:pal.sageT}}>cos θ</span>
        </div>
        <svg width="110" height="110" viewBox="0 0 110 110" style={{flexShrink:0,opacity:0.7}}>
          <motion.circle cx="55" cy="55" r="42" fill="none" stroke={pal.bdr} strokeWidth={2}
            initial={{pathLength:0,opacity:0}} animate={{pathLength:1,opacity:1}}
            transition={{duration:1,ease:"easeInOut",delay:0.15}}/>
          <motion.line x1="55" y1="55" x2="90" y2="20" stroke={pal.warm} strokeWidth={3} strokeLinecap="round"
            initial={{pathLength:0,opacity:0}} animate={{pathLength:1,opacity:1}}
            transition={{duration:0.8,ease:"easeInOut",delay:0.5}}/>
          <motion.line x1="55" y1="55" x2="90" y2="55" stroke={pal.bdr} strokeWidth={2}
            initial={{opacity:0}} animate={{opacity:1}} transition={{delay:0.9}}/>
          <motion.line x1="90" y1="55" x2="90" y2="20" stroke={pal.sage} strokeWidth={3} strokeLinecap="round"
            initial={{pathLength:0,opacity:0}} animate={{pathLength:1,opacity:1}}
            transition={{duration:0.6,ease:"easeInOut",delay:1.0}}/>
        </svg>
      </div>

      <h1 style={{fontFamily:"'Fraunces',serif",fontSize:"2.3rem",fontWeight:700,color:pal.ink,
        marginBottom:"0.6rem",lineHeight:1.2}}>The mathematics of waves and rotation.</h1>
      <p style={{fontSize:"1.15rem",color:pal.ink2,lineHeight:1.85,marginBottom:"1.6rem",maxWidth:560}}>
        One point going round a circle generates the whole of trigonometry. Out of that one picture:
        the unit circle, special angles, identities, wave equations, Euler's formula, and the
        mathematics of sound, light and electricity.
      </p>

      <div style={{display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:"0.6rem",marginBottom:"2rem"}}>
        {[
          {icon:"🌊",label:"Sound & light waves"},
          {icon:"🏗️",label:"Engineering trusses"},
          {icon:"🎮",label:"Game rotations"},
          {icon:"🛰️",label:"GPS triangulation"},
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

      {/* the one strip on this screen that knows who is arriving */}
      <ChapterVoice n={8} dark={darkMode} style={{marginBottom:"1.8rem"}}
        first={<>Sine and cosine are not formulas to memorise. They are <b style={{color:pal.ink}}>the coordinates of a point walking round a circle</b>, and every identity in this chapter falls out of that one picture.</>}/>

      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"1rem"}}>
        {[
          {key:"learn",icon:"⊙",label:"Learn",accent:pal.warm,
           desc:"Unit circle, special angles, identities, graphs, equations, laws, Euler's formula, applications."},
          {key:"practice",icon:"⚡",label:"Practice",accent:pal.sage,
           desc:"Sixteen questions, three lives. The difficulty follows you: up on a streak, back down after a miss."},
        ].map(({key,icon,label,desc,accent})=>(
          <motion.button key={key} whileHover={{y:-3,boxShadow:`0 12px 32px ${accent}33`}} whileTap={{scale:0.97}}
            onClick={()=>{if(key==="learn"){setView("learn")}else onGoToPractice?.()}}
            style={{background:pal.card,border:`2px solid ${pal.bdr}`,borderTop:`4px solid ${accent}`,
              borderRadius:16,padding:"1.5rem 1.2rem",cursor:"pointer",textAlign:"left"}}>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.9rem",color:accent,
              marginBottom:"0.5rem"}}>{icon}</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,
              color:pal.ink,marginBottom:"0.4rem"}}>{label}</div>
            <div style={{fontSize:"1.03rem",color:pal.ink2,lineHeight:1.6}}>{desc}</div>
          </motion.button>
        ))}
      </div>
    </motion.div>
  )
  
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
  return<div><div style={{display:"flex",alignItems:"center",gap:"1rem",maxWidth:720,margin:"0 auto",marginBottom:"1rem"}}><motion.button whileHover={{scale:1.03,x:-2}} whileTap={{scale:0.96}} onClick={goPrevOrExit} style={{background:`${pal.warm}14`,border:`1.5px solid ${pal.warm}50`,borderRadius:10,padding:"0.5rem 1rem",color:pal.warmT,fontSize:"0.74rem",fontWeight:600,fontFamily:"'DM Mono',monospace",letterSpacing:"0.08em",textTransform:"uppercase",cursor:"pointer",minHeight:40,display:"flex",alignItems:"center",gap:"0.4rem",boxShadow:`0 2px 8px ${pal.warm}14`}}><span aria-hidden="true">←</span> Previous</motion.button><div style={{flex:1,height:1,background:`linear-gradient(90deg,transparent,${pal.bdr},transparent)`}}/><div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",color:pal.ink2,flexShrink:0}}>{slide+1} / {slides.length}</div></div>
    {/* Every slide the reader has ever reached stays mounted here
        permanently, with display:none when it is not the current one, instead
        of being swapped for a fresh instance on every navigation, so Previous
        genuinely returns to exactly how that slide was left. Framer Motion
        still plays each slide's enter animation, but only the ONE time it
        first mounts: flipping `display` on an already-mounted node never
        re-triggers the initial-to-animate transition, so a revisit shows
        instantly, mid-progress, with no replayed intro and no replayed
        narration. */}
    <div style={{position:"relative",maxWidth:720,margin:"0 auto"}}>
      {slides.map((s,i)=>{
        if(!visited.has(i) && i!==slide) return null
        return (
          <div key={i} style={{display:i===slide?"block":"none"}}>
            <motion.div
              initial={{opacity:0,y:24,scale:0.98}}
              animate={{opacity:1,y:0,scale:1}}
              transition={{duration:0.32,ease:[0.25,0.46,0.45,0.94]}}
              style={{background:pal.card,border:`1px solid ${pal.bdr}`,
                borderTop:`3px solid ${s.accent}`,borderRadius:18,
                padding:"2.2rem 2.4rem",
                boxShadow:darkMode?"0 8px 48px rgba(0,0,0,0.5)":"0 8px 48px rgba(0,0,0,0.08)"}}>
              <SlideScope id={"m8s"+i}>{s.content({next:goNext,onGoToPractice:goToPractice,onComplete,dark:darkMode})}</SlideScope>
            </motion.div>
          </div>
        )
      })}
    </div>
  </div>
}
