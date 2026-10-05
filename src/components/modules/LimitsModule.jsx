import React, { useState, useEffect, useRef, createContext, useContext } from "react"
import { motion, AnimatePresence } from "framer-motion"
// Only the presence and silence helpers from CoachOverlay are used in this
// module, so nothing else is imported from it.
import { piPresence, piSilence } from "../CoachOverlay"
import { stopSpeaking, CoachRead } from "../Coach"
import Coach from "../Coach"
import ChapterVoice from "../ChapterVoice"
import { CoachGuide } from "../CoachCompanion"
import AskBlock from "../AskBlock"

const P=(dark)=>({ink:dark?"#e8e0d4":"#1a1814",ink2:dark?"#9e9080":"#4a4540",bg2:dark?"#181510":"#f2ede4",bdr:dark?"#2a2620":"#ddd5c8",card:dark?"#1a1714":"#ffffff",warm:dark?"#d4703a":"#c8602a", warmT:dark?"#d4703a":"#b3541f",sage:dark?"#4a8070":"#2d5a4e", sageT:dark?"#569182":"#2d5a4e",sand:dark?"#b89848":"#a8893e", sandT:dark?"#b89848":"#7f6626"})

// Custom drag-based control for a single continuous value, in place of a
// native <input type="range">. Dragging the knob along the track IS the value
// being taught, as in x approaching a, so this is used wherever a slide has
// the reader move a variable toward a target.
function NumberDrag({dark, value, onChange, min, max, step=0.01, color, leftLabel, rightLabel, inverted=false, disabled=false}) {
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
  const pct = Math.max(0, Math.min(100, (value-min)/(max-min)*100))
  const trackBg = inverted ? "rgba(255,255,255,0.16)" : (dark?"#1c1812":"#f2ede4")
  const trackBdr = inverted ? "rgba(255,255,255,0.4)" : (dark?"#3a342c":"#ddd5c8")
  const fillBg = inverted ? "rgba(255,255,255,0.35)" : (dark?`${color}33`:`${color}22`)
  const knobBg = inverted ? "#fff" : color
  const knobBdr = inverted ? `2.5px solid ${color}` : "2.5px solid #fff"
  return (
    <div style={{display:"flex",alignItems:"center",gap:"0.7rem",opacity:disabled?0.45:1,transition:"opacity 0.25s"}}>
      {leftLabel!=null && <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.85rem",color:inverted?"rgba(255,255,255,0.9)":color,whiteSpace:"nowrap",fontWeight:700}}>{leftLabel}</span>}
      <div ref={trackRef}
        onPointerDown={down} onPointerMove={move} onPointerUp={up}
        style={{position:"relative",flex:1,height:42,borderRadius:14,touchAction:"none",
          cursor:disabled?"default":"pointer",background:trackBg,border:`1.5px solid ${trackBdr}`}}>
        <div style={{position:"absolute",left:0,top:0,bottom:0,width:`${pct}%`,borderRadius:"14px 0 0 14px",background:fillBg}}/>
        <motion.div animate={{left:`${pct}%`}} transition={dragging?{duration:0}:{type:"spring",stiffness:420}}
          style={{position:"absolute",top:"50%",width:32,height:32,borderRadius:"50%",background:knobBg,
            border:knobBdr,boxShadow:"0 3px 10px rgba(0,0,0,0.32)",transform:"translate(-50%,-50%)",pointerEvents:"none"}}/>
      </div>
      {rightLabel!=null && <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.85rem",color:inverted?"rgba(255,255,255,0.9)":color,whiteSpace:"nowrap",fontWeight:700}}>{rightLabel}</span>}
    </div>
  )
}

// ── playSound ─────────────────────────────────────────────────────────────────
// A new AudioContext per call, never closed, runs out: browsers cap live
// contexts per document, WebKit at four to six, and a full Learn pass plus a
// practice run fires this dozens of times. Past the cap the constructor
// throws, the bare catch swallows it, and every sound in the module goes
// silent for the rest of the session with nothing in the console. One
// context, created on first use and reused, has none of that. The oscillator
// nodes stay per-call and are disconnected when they end.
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
function playSound(t){try{const c=audioCtx();if(!c)return;const o=c.createOscillator(),g=c.createGain();o.connect(g);g.connect(c.destination);if(t==="discover"){o.frequency.value=523;g.gain.setValueAtTime(0.18,c.currentTime);g.gain.exponentialRampToValueAtTime(0.001,c.currentTime+0.4)}else{o.frequency.value=200;g.gain.setValueAtTime(0.12,c.currentTime);g.gain.exponentialRampToValueAtTime(0.001,c.currentTime+0.25)};o.start();o.stop(c.currentTime+0.5);o.onended=()=>{try{o.disconnect();g.disconnect()}catch{}}}catch(e){}}



// Anti-repeat picker for coach reaction lines. The caller passes a ref,
// useRef(-1), local to its own call site, so the same sentence never lands
// twice in a row at that spot. The other modules carry the same picker.
function randomVariant(arr, ref) {
  if (!arr || arr.length === 0) return ""
  if (arr.length === 1) return arr[0]
  let idx = Math.floor(Math.random() * arr.length)
  if (idx === ref.current) idx = (idx + 1) % arr.length
  ref.current = idx
  return arr[idx]
}

// Coach Pi's reaction lines for every discrete question in this module: warm
// and varied on a correct pick, encouraging and never scolding on a wrong
// one. A coach line is one short sentence. It carries no explanation of why
// the compliment is deserved, because that is already on screen in the
// reasoning panel right below.
const CORRECT_LINES = [
  "Approaching, not arriving. That's the whole subject.",
  "Right. The value at the point never mattered.",
  "That is the zoom-in instinct, and it is the one that pays.",
  "You treated the hole as no big deal, because it isn't.",
  "You're trusting the limit over the raw formula now.",
  "Destination found, without ever arriving there.",
  "That is the exact kind of close call limits were invented for.",
  "You just did in your head what ε and δ do formally.",
]
const WRONG_LINES = [
  "Easy trap: did you evaluate AT the point instead of approaching it?",
  "Close. Re-check which side you're approaching from.",
  "Not that one, no penalty. Try factoring.",
  "Is this asking what f(a) equals, or where f(x) is heading?",
  "Almost everybody picks that one first. Have another look.",
  "Right instinct, wrong box. Go again.",
  "Look again at what happens next to the point, never at it.",
]

// There is no pool of rolled teases here. A line that is about neither the
// question nor the slide is a dead spot, and by the third one it goes unread.
// Pi either has a `bridge` written for THAT question, carrying over from what
// the slide has just taught, or says nothing at all. See CHALLENGE_FLAVOURS
// below.

// The per-slide eyebrow lives here once rather than as the same inline div
// repeated on every slide. A small coloured tick before the words is a
// graphic anchor that reads as "new section" before any of them have been
// read, and the type is slightly larger and more widely tracked. `center`
// mirrors the one centered hero, on S0.
function SlideEyebrow({dark,color,children,center}){
  const pal=P(dark)
  const col=color||pal.sand
  return <div style={{display:"flex",alignItems:"center",justifyContent:center?"center":"flex-start",
    gap:"0.55rem",marginBottom:"0.6rem"}}>
    <div style={{width:20,height:3,borderRadius:2,background:col,flexShrink:0}}/>
    <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",fontWeight:800,
      color:col,textTransform:"uppercase",letterSpacing:"0.14em"}}>{children}</div>
  </div>
}

// The shared CHALLENGE banner every question in this module opens with: an
// icon, the word itself, the per-question label as a filled pill, and a
// gradient rule underneath, so there is no ambiguity that the slide has just
// switched from reading to being tested.
//
// A challenge also declares what KIND of moment it is, a quick check, a trap,
// a prediction, the last one on this idea, and carries its own icon and its
// own rule style, so two consecutive questions never look the same. Eight
// challenges opening with an identical banner look like one challenge shown
// eight times. `flavour` extends the one banner rather than adding a second
// component: a call site that passes no flavour gets the "Put it to work"
// default.
const CHALLENGE_FLAVOURS = {
  work:    { icon:"🛠",  label:"Put it to work",          rule:"solid"  },
  quick:   { icon:"⚡",  label:"Quick one",               rule:"dotted" },
  trap:    { icon:"🪤",  label:"Mind the trap",           rule:"dashed" },
  predict: { icon:"🔮",  label:"Call it before you look", rule:"solid"  },
  listen:  { icon:"👂",  label:"Were you listening?",     rule:"dotted" },
  prove:   { icon:"🧾",  label:"Prove it",                rule:"double" },
  last:    { icon:"🏁",  label:"Last one on this",        rule:"solid"  },
}

function ChallengeBanner({col,label,dark,flavour="work"}){
  const FLAV=CHALLENGE_FLAVOURS[flavour]||CHALLENGE_FLAVOURS.work
  return<>
    <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",flexWrap:"wrap",
      gap:"0.5rem",marginBottom:"0.7rem"}}>
      <div style={{display:"flex",alignItems:"center",gap:"0.55rem"}}>
        <motion.span initial={{scale:0,rotate:-20}} animate={{scale:1,rotate:0}}
          transition={{type:"spring",stiffness:380,damping:16}}
          style={{fontSize:"1.35rem",display:"inline-block"}}>{FLAV.icon}</motion.span>
        <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",fontWeight:800,
          letterSpacing:"0.1em",textTransform:"uppercase",color:col}}>{FLAV.label}</span>
      </div>
      {label&&<span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.78rem",fontWeight:700,
        letterSpacing:"0.06em",textTransform:"uppercase",color:dark?"#0b0a08":"#fff",
        background:col,padding:"0.22rem 0.6rem",borderRadius:20}}>{label}</span>}
    </div>
    {FLAV.rule==="solid"
      ? <div style={{height:3,width:"100%",borderRadius:2,marginBottom:"0.9rem",
          background:`linear-gradient(90deg, ${col}, ${col}00)`}}/>
      : <div style={{height:0,width:"100%",marginBottom:"0.9rem",
          borderTop:`${FLAV.rule==="double"?4:3}px ${FLAV.rule} ${col}`,opacity:0.7}}/>}
  </>
}

// Pi hands over from the lesson to the test ABOVE the question, because the
// hand-over is about what has just been read rather than about a question not
// yet reached. One line per question, written for that question.
function CoachBridge({ dark, bridge, answered, onDone }) {
  if (answered || !bridge) return null
  return (
    <div style={{position:"relative",display:"flex",alignItems:"center",gap:"0.5rem",marginBottom:"0.75rem"}}>
      <Coach mood="challenge" message={bridge} size={58} showBubble autoSpeak speakOnVisible
        onSpeechEnd={onDone} dark={dark}/>
    </div>
  )
}

// Nothing here renders a read of the question whose content is that the
// options are options: a line like that earns none of the reader's attention
// however well it is drawn, and a slide is judged by what it makes the reader
// read. What stays is what pays for itself: the hand-over above the arena,
// because it is about the lesson just left; the hint, because the reader asks
// for it; and `coachTip`, which every question in this module fills in and
// which `CoachRead` renders under the ask.

// `MCQ_EXPLAIN_CSS` scopes one rule to the explanation panel: every <strong>
// an author has already written into an explanation string becomes monospace
// with a coloured rule under it, so computed values and punchlines come out
// of the prose with no rewriting of the explanation content. A grey pill
// around a number cuts the sentence into pieces and tells you only that the
// number is a number; the underline keeps the value inside the sentence that
// gives it its meaning.
//
// `takeaway` is the sentence worth carrying to the next question. It leads
// the panel, at heading size, on BOTH branches: the reader who most needs the
// point stated outright is the one who has just got it wrong. The working
// below it is the answer to "why", which is why the header reads "How it
// follows". Optional everywhere, so a call site that passes none still
// renders.
const MCQ_EXPLAIN_CSS=`.mcq-explain strong { font-family:'DM Mono',monospace; font-weight:800; padding:0 0.06em 0.06em; border-bottom:2.5px solid color-mix(in srgb, currentColor 38%, transparent); }`
function ExplainPanel({children,dark,col,takeaway}){
  const pal=P(dark)
  return<div className="mcq-explain">
    <style>{MCQ_EXPLAIN_CSS}</style>
    {takeaway&&(
      <motion.div initial={{opacity:0,y:-5}} animate={{opacity:1,y:0}}
        style={{marginBottom:"1.1rem",padding:"0.95rem 1.15rem 1.05rem",borderRadius:14,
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
    <div style={{display:"flex",alignItems:"center",gap:"0.4rem",marginBottom:"0.55rem"}}>
      <span style={{fontSize:"1.05rem"}}>📐</span>
      <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.86rem",fontWeight:800,
        letterSpacing:"0.12em",textTransform:"uppercase",color:col||pal.sageT}}>How it follows</span>
    </div>
    <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.75}}>{children}</div>
  </div>
}

// Two shapes that turn out to be one: a slide's load-bearing idea with a line
// on WHEN you reach for it, and a playground that states what it lets you
// change, what to watch and what it proves. One component backs both.
function KeyIdea({dark,col,kicker,children,reach,reachLabel="When you reach for it"}){
  const pal=P(dark)
  const c=col||pal.sand
  return <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}
    transition={{type:"spring",stiffness:230,damping:24}}
    style={{borderRadius:16,padding:"1.1rem 1.2rem",marginBottom:"0.9rem",
      border:`2px solid ${c}`,background:dark?`${c}14`:`${c}0a`}}>
    {kicker&&<div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.86rem",fontWeight:800,
      letterSpacing:"0.12em",textTransform:"uppercase",color:c,marginBottom:"0.5rem"}}>{kicker}</div>}
    <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:700,
      color:pal.ink,lineHeight:1.45}}>{children}</div>
    {reach&&<div style={{marginTop:"0.85rem",paddingTop:"0.7rem",borderTop:`1.5px dashed ${c}55`,
      display:"flex",gap:"0.7rem",alignItems:"flex-start"}}>
      <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.82rem",fontWeight:800,
        letterSpacing:"0.06em",textTransform:"uppercase",color:c,flexShrink:0,
        paddingTop:"0.22rem",maxWidth:118,lineHeight:1.3}}>{reachLabel}</span>
      <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
        lineHeight:1.65}}>{reach}</span>
    </div>}
  </motion.div>
}

// The same contract in its compact form: three chips under a playground
// saying what you change, what to watch, and what it proves. The third is
// what stops a control being a toy, so it wears the accent colour and the
// heavier weight.
function PlayContract({dark,col,change,watch,proves}){
  const pal=P(dark)
  const c=col||pal.sand
  return <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(168px,1fr))",
    gap:"0.5rem",marginBottom:"0.8rem"}}>
    {[
      {k:"You change", t:change, c:pal.ink2, strong:false},
      {k:"Watch", t:watch, c:pal.ink2, strong:false},
      {k:"What it proves", t:proves, c:c, strong:true},
    ].map(({k,t,c:cc,strong})=>(
      <div key={k} style={{borderRadius:11,padding:"0.6rem 0.75rem",
        border:`${strong?2:1.5}px solid ${strong?c:pal.bdr}`,
        background:strong?(dark?`${c}16`:`${c}0b`):(dark?"rgba(255,255,255,0.03)":"rgba(0,0,0,0.02)")}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.76rem",fontWeight:800,
          letterSpacing:"0.1em",textTransform:"uppercase",color:strong?c:pal.ink2,
          marginBottom:"0.25rem"}}>{k}</div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",lineHeight:1.5,
          color:strong?pal.ink:cc,fontWeight:strong?700:400}}>{t}</div>
      </div>
    ))}
  </div>
}

// Per-slide narration that never blocks: Pi has one short line about the
// slide's topic and never speaks on mount. It waits silently for the reader's
// first interaction on the slide, a pointerdown or scroll caught by a
// one-shot window listener, then speaks once and gets out of the way. It
// never gates the content below it. The other modules carry the same
// component.
function SlideIntro({ dark, beats }) {
  const [open, setOpen] = useState(false)
  const anchorRef = useRef(null)

  // Two correct decisions meet badly here. Every slide the reader has visited
  // STAYS MOUNTED, hidden with display:none, so that Previous keeps its
  // answers. This intro arms a listener on `window`, which does not care
  // which slide is on screen. So the click on Next is itself a pointerdown:
  // the slide being left opens ITS intro while hidden, and its Coach speaks
  // with priority, which by design interrupts whatever else is talking. Two
  // guides then advance their beats against each other, each killing the
  // other's line, and the box on screen appears, dies mid sentence, and comes
  // back. With eight or nine slides per module this compounds.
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
      // A hidden slide stays armed and lets the visible one take it.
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

// A slide does not close with a box restating the explanation. By the time a
// reader reaches the foot of a slide they have had Pi's reaction, THE POINT
// at heading size, the working underneath it and often an aside, so a fourth
// restating, and a fifth in symbols on the badge, is texture rather than
// content. The slot carries the hand-off instead: what the next slide picks
// up, and why this one deliberately leaves it unfinished. One component here
// rather than eight hand-built boxes, so the shape is the same everywhere and
// the words are not.
function NextUp({dark,col,children}){
  const pal=P(dark)
  const c=col||pal.sand
  return <div style={{display:"flex",gap:"0.85rem",alignItems:"flex-start",
    padding:"0.85rem 1rem",borderRadius:12,marginBottom:"0.8rem",
    borderLeft:`5px solid ${c}`,background:dark?`${c}18`:`${c}0c`}}>
    <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.78rem",fontWeight:800,
      letterSpacing:"0.12em",textTransform:"uppercase",color:c,flexShrink:0,
      paddingTop:"0.35rem",width:52,lineHeight:1.3}}>Next up</span>
    <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
      lineHeight:1.7,minWidth:0}}>{children}</span>
  </div>
}

function LevelBadge({dark,label}){const pal=P(dark);return<div style={{background:dark?"rgba(45,90,78,0.15)":"rgba(45,90,78,0.08)",border:`1.5px solid ${pal.sage}`,borderRadius:12,padding:"0.6rem 1rem",marginBottom:"0.8rem",fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",color:pal.sageT,fontWeight:700,textAlign:"center"}}>{label}</div>}

function Next({dark,onClick}){const pal=P(dark);return<motion.button whileHover={{y:-2}} whileTap={{scale:0.97}} onClick={onClick} style={{width:"100%",padding:"0.9rem",background:pal.sage,border:"none",borderRadius:12,color:"#fff",fontSize:"1.05rem",fontWeight:700,cursor:"pointer",boxShadow:`0 6px 20px ${pal.sage}44`}}>Got it →</motion.button>}

// ── THE CARTESIAN FRAME ───────────────────────────────
// A curve on two grey threads is a PICTURE of a curve; the same curve on a
// numbered frame is a curve you can READ.
//
// Every module owns its own copy of this frame, and nothing here is adapted:
//   - the axis lines are recessive ink, never an accent colour
//   - the numbers wear a text token, not the curve's colour, so the eye still
//     reads the coloured thing as the subject
//   - the tick step is CHOSEN, not fixed: a step is picked so ticks land no
//     closer than about 26px apart. A plot that labels every unit is a ruler,
//     not a graph.
//   - nothing is drawn outside the box, and the origin gets a single 0
//
// `sx` and `sy` are pixels per unit and are deliberately separate: most of
// these plots squash y so a tall curve still fits, and ticks that ignored
// that would be lies.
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
  // its labels out of the viewBox. Rather than dropping the numbers, which
  // are the half that was missing in the first place, or faking the origin,
  // which would print lies, they move to the roomy side of the axis.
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

// An instruction is overhead, so it gets the smallest shape that still works:
// two or three words on a pill, with a looping motion cue carrying the
// direction, instead of a sentence explaining which control to touch.
function ActionPill({dark,col,icon="↔",children,center=true,axis="x"}){
  const pal=P(dark)
  const c=col||pal.sand
  const anim = axis==="y" ? {y:[0,4,0]} : axis==="in" ? {scale:[1,0.78,1]} : {x:[0,5,0]}
  return <div style={{display:"flex",justifyContent:center?"center":"flex-start",marginBottom:"0.75rem"}}>
    <div style={{display:"inline-flex",alignItems:"center",gap:"0.5rem",
      fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:800,
      letterSpacing:"0.08em",textTransform:"uppercase",color:c,
      background:dark?`${c}22`:`${c}12`,border:`1.5px solid ${c}`,
      borderRadius:20,padding:"0.42rem 1rem"}}>
      <motion.span animate={anim} transition={{duration:1.5,repeat:Infinity,ease:"easeInOut"}}
        style={{display:"inline-block"}}>{icon}</motion.span>
      {children}
    </div>
  </div>
}

// A live value big enough to watch, which pops on every change and is colour
// matched to whatever marker it names in the picture above it. Used for the
// quantities each slide asks the reader to feel shrinking, closing or
// splitting.
function LiveStat({dark,col,label,value,sub}){
  const pal=P(dark)
  return <div style={{borderRadius:12,padding:"0.6rem 0.7rem",textAlign:"center",
    border:`2px solid ${col}`,background:dark?`${col}14`:`${col}0a`}}>
    <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.02rem",color:pal.ink2}}>{label}</div>
    <motion.div key={String(value)} initial={{scale:1.3}} animate={{scale:1}}
      transition={{type:"spring",stiffness:420,damping:17}}
      style={{fontFamily:"'DM Mono',monospace",fontSize:"1.9rem",fontWeight:800,
        color:col,lineHeight:1.15}}>{value}</motion.div>
    {sub&&<div style={{fontSize:"1rem",color:pal.ink2,lineHeight:1.4}}>{sub}</div>}
  </div>
}


// The closed hint button carries a slow looping pulse-ring, the cue that
// reads as "there is something here", plus a periodic wiggle on the bulb, and
// the reveal gets a gradient header, a spring-in bulb pop and a soft shadow,
// so asking for the hint reads as a small reward rather than a plain expand.

// Four hues that identify the four option slots in a challenge, so A, B, C
// and D are told apart by colour and not only by a letter. They are
// deliberately NOT the palette's sage or the wrong-answer red: those two mean
// "correct" and "incorrect" everywhere in this app, and an option must not
// look like it is already telling you the answer before you have picked it.
const OPT_HUES=(dark)=>dark
  ? ["#d4703a","#5b8fb9","#b89848","#8f6bb0"]
  : ["#c8602a","#3f7296","#a8893e","#75579b"]

// ── EXPLANATION KIT ───────────────────────────────────
// An `explanation` that is always ONE paragraph gives every explanation in
// the project the same shape however different its content. These four pieces
// are the vocabulary an explanation is built from instead; a call site picks
// the one or two that fit ITS idea, which is what keeps every explanation
// looking like itself rather than like a template.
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
        {it.note&&<div style={{fontSize:"1.1rem",color:pal.ink2,lineHeight:1.5,marginTop:"0.3rem"}}>{it.note}</div>}
      </motion.div>
    })}
  </div>
}

// No numbered boxes: the numeral carries nothing the order of the lines does
// not already carry, and numbering makes every argument look like an assembly
// manual. One accent rail with a dot per step instead, and the final line,
// where the answer lands, takes the weight.
export function ExSteps({dark,steps=[],accent}){
  const pal=P(dark)
  const col=accent||pal.sand
  return<div style={{display:"flex",flexDirection:"column",gap:"0.15rem",marginTop:"0.2rem"}}>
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

function HintButton({hint, dark, accent, onOpen}) {
  const pal = P(dark)
  const [shown, setShown] = useState(false)
  if(!hint) return null
  const col = accent || pal.sand
  return (
    <div style={{marginBottom:"0.9rem"}}>
      {!shown ? (
        <motion.button whileHover={{scale:1.05,y:-2}} whileTap={{scale:0.96}}
          animate={{boxShadow:[`0 0 0 0 ${col}00`,`0 0 0 7px ${col}22`,`0 0 0 0 ${col}00`]}}
          transition={{boxShadow:{duration:2.4,repeat:Infinity,ease:"easeInOut"}}}
          onClick={()=>{setShown(true);onOpen&&onOpen()}}
          style={{display:"flex",alignItems:"center",gap:"0.55rem",
            background:dark?`${col}14`:`${col}0a`,cursor:"pointer",
            border:`1.5px solid ${col}`,borderRadius:12,
            padding:"0.6rem 1.15rem",
            fontFamily:"'DM Mono',monospace",fontSize:"0.92rem",
            color:col,fontWeight:700,letterSpacing:"0.04em"}}>
          <motion.span animate={{rotate:[0,-14,12,-8,0]}}
            transition={{duration:1.6,repeat:Infinity,repeatDelay:1.6}}
            style={{fontSize:"1.15rem",display:"inline-block"}}>💡</motion.span>
          <span>Need a hint?</span>
        </motion.button>
      ) : (
        <motion.div
          initial={{opacity:0,y:-8,scale:0.94}}
          animate={{opacity:1,y:0,scale:1}}
          transition={{type:"spring",stiffness:300,damping:20}}>
          <div style={{borderRadius:14,overflow:"hidden",
            boxShadow:dark?`0 8px 24px ${col}30`:`0 8px 20px ${col}25`}}>
            <div style={{background:`linear-gradient(120deg, ${col}, ${col}bb)`,padding:"0.65rem 1.15rem",
              display:"flex",alignItems:"center",gap:"0.6rem"}}>
              <motion.span initial={{scale:0,rotate:-30}} animate={{scale:1,rotate:0}}
                transition={{type:"spring",stiffness:420,damping:14,delay:0.08}}
                style={{fontSize:"1.12rem",display:"inline-block"}}>💡</motion.span>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.84rem",
                color:"#fff",fontWeight:800,textTransform:"uppercase",
                letterSpacing:"0.11em"}}>Hint</span>
            </div>
            {/* The hint body is the payload, so it gets the effort: the
                body steps up to 1.25rem, a string hint arrives one sentence
                at a time with a stagger instead of as a block, and any
                <strong> an author wrote into a hint gets the tinted
                monospace treatment the explanation panel already uses, so a
                formula inside a hint reads as a formula. None of it requires
                a call site to change. */}
            <div className="hint-body" style={{background:dark?`${col}1c`:`${col}0d`,
              padding:"1.15rem 1.3rem",
              border:`1.5px solid ${col}`,borderTop:"none"}}>
              <style>{`.hint-body strong { font-family:'DM Mono',monospace; font-weight:800; padding:0 0.06em 0.06em; border-bottom:2.5px solid color-mix(in srgb, currentColor 38%, transparent); }`}</style>
              {/* Pi hands the hint over himself, and each sentence is a
                  beat of its own, so a two-sentence hint reads as two moves
                  that can be made. Pi is silent here on purpose: the text
                  beside him IS the delivery, and a second voice over the
                  challenge coach would be two Pis at once. */}
              {/* The beats carry no numerals. A 0.72rem digit inside a 22px
                  filled disc is too small to read comfortably and too heavy
                  to ignore, so it does the worst of both: it pulls the eye
                  off the sentence without being legible itself. It also
                  carries no information, since two or three sentences read
                  top to bottom are already in order.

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
                  : typeof hint === "string"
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
// ── The slide verdict ────────────────────────────────────────────────────────
// A slide does not end the same way whether the reader walked straight
// through it or fought it for twenty minutes. Every question on a slide
// reports how it went, first try or not, hint opened or not, and Pi reads
// that back at the foot of the slide.
//
// It is deliberately NOT a score. The slide the reader had to come back to
// gets the better sentence, because it is the one that actually taught
// something.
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
function MCQInner({onHintOpen, q,options,correct,explanation,takeaway,hint,dark,onAnswer,topic="Check the idea",flavour,bridge,accent,coachTip,correctMsgRef:sharedCorrectRef,wrongMsgRef:sharedWrongRef}){
  const pal=P(dark)
  const col=accent||pal.sand
  const[sel,setSel]=useState(null)
  const[shuffled]=useState(()=>{const idx=options.map((_,i)=>i);for(let i=idx.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[idx[i],idx[j]]=[idx[j],idx[i]]};return idx})
  const newCorrect=shuffled.indexOf(correct)
  const ok=sel===newCorrect
  // Pi's reaction is computed once per pick and reused as both the visible
  // header text and the embedded Coach's spoken message.
  const[reaction,setReaction]=useState("")
  // An anti-repeat ref born fresh inside each instance only ever stops ONE
  // question from repeating itself, never two siblings on one slide landing
  // on the same line by chance. A slide mounting several questions can hand
  // down ONE shared ref pair; a single-question slide passes nothing and
  // keeps its own private refs.
  const localCorrectRef=useRef(-1)
  const localWrongRef=useRef(-1)
  const correctMsgRef=sharedCorrectRef||localCorrectRef
  const wrongMsgRef=sharedWrongRef||localWrongRef
  // A call site hands Pi a real `coachTip`: the rule that applies here, the
  // trap, what to look at first. There is no pooled fallback, so no tip means
  // no avatar. Nothing about the question is withheld from the reader while
  // the bridge is speaking; the read renders with the ask.
  function choose(i){
    if(ok)return
    setSel(i)
    const right=i===newCorrect
    playSound(right?"discover":"wrong")
    setReaction(right?randomVariant(CORRECT_LINES,correctMsgRef):randomVariant(WRONG_LINES,wrongMsgRef))
    onAnswer(right)
  }
  // The challenge is a self-contained arena: its own bordered, tinted panel
  // with a corner glow, the question in a card of its own at 1.55rem, and the
  // options in a responsive grid with one hue per letter, dealt in one at a
  // time.
  return<div style={{position:"relative",overflow:"hidden",borderRadius:20,
    border:`2px solid ${col}4d`,padding:"1.25rem 1.35rem 1.35rem",marginTop:"1.2rem",
    background:dark?`linear-gradient(150deg, ${col}16, rgba(0,0,0,0.18) 62%)`
      :`linear-gradient(150deg, ${col}0f, rgba(255,255,255,0.7) 62%)`,
    boxShadow:dark?`0 10px 34px ${col}22`:`0 10px 30px ${col}1a`}}>
    <div aria-hidden="true" style={{position:"absolute",top:-70,right:-60,width:200,height:200,
      borderRadius:"50%",background:col,opacity:dark?0.14:0.09,filter:"blur(60px)",pointerEvents:"none"}}/>
    {/* The hand-over from the lesson sits above the banner: it is about
        the slide just read, so it comes before the challenge declares
        itself. */}
    <div style={{position:"relative"}}>
      <CoachBridge dark={dark} bridge={bridge} answered={sel!==null}/>
      <ChallengeBanner col={col} label={topic} dark={dark} flavour={flavour}/>
    </div>
    {/* Pi's read belongs AFTER the question, never before it: a coach
        talking about a question the reader has not met yet cannot be
        understood. The line sits inside the card, in a block of its own. */}
    <div style={{position:"relative",borderRadius:15,padding:"0.95rem 1.1rem",
      border:`1.5px solid ${col}45`,background:dark?"rgba(0,0,0,0.22)":"rgba(255,255,255,0.72)",
      marginBottom:"1rem"}}>
      <AskBlock node={q} col={col} dark={dark}/>
      {/* Pi's read of the question, under the ask. Without this render
          every `coachTip` written into the banks below would be stored,
          passed down and shown to nobody. */}
      <CoachRead tip={coachTip} dark={dark} col={col} id="lim-mcq"/>
    </div>
    {hint&&<div style={{position:"relative"}}><HintButton hint={hint} dark={dark} accent={col} onOpen={onHintOpen}/></div>}
    <div style={{position:"relative",display:"flex",alignItems:"center",gap:"0.5rem",marginBottom:"0.55rem"}}>
      <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.74rem",fontWeight:800,
        letterSpacing:"0.14em",textTransform:"uppercase",color:pal.ink2}}>
        {sel===null?`Pick one of ${options.length}`:ok?"Solved":"Try another"}
      </span>
      <span style={{flex:1,height:1,background:pal.bdr}}/>
    </div>
    {/* `minmax(255px,1fr)` has a hard 255px floor, so a grid with less
        than that to work with overflows its own track rather than shrinking.
        Inside the arena's 1.35rem padding that happens on any phone narrower
        than about 420px, and the arena sets overflow:hidden, so the
        right-hand edge of every option is quietly cut off instead of
        scrolling. min(100%,255px) keeps the 255px two-column threshold on
        wide screens and lets the single column shrink to whatever is
        actually there on a narrow one. */}
    <div style={{position:"relative",display:"grid",gap:"0.65rem",
      gridTemplateColumns:"repeat(auto-fit,minmax(min(100%,255px),1fr))"}}>
      {shuffled.map((origIdx,i)=>{
        const opt=options[origIdx]
        const hue=OPT_HUES(dark)[i%4]
        const isSelected=sel===i
        const isCorrectPick=isSelected&&ok
        const isWrongPick=isSelected&&!ok
        const dimmed=sel!==null&&!isSelected&&!ok
        let bg=dark?"rgba(255,255,255,0.03)":"#fff",brd=`${hue}55`,txt=pal.ink,fw=600,sh="none"
        if(isCorrectPick){bg=dark?"rgba(45,90,78,0.24)":"rgba(45,90,78,0.1)";brd="#2D5A4E";txt=pal.sage;fw=800;sh="0 6px 20px rgba(45,90,78,0.28)"}
        if(isWrongPick){bg=dark?"rgba(163,45,45,0.22)":"rgba(163,45,45,0.08)";brd="#A32D2D";txt="#A32D2D";sh="0 6px 20px rgba(163,45,45,0.22)"}
        return<motion.button key={i}
          initial={{opacity:0,y:14,scale:0.97}}
          animate={isWrongPick?{opacity:1,y:0,scale:1,x:[0,-7,7,-5,5,0]}:{opacity:dimmed?0.55:1,y:0,scale:1,x:0}}
          transition={isWrongPick?{x:{duration:0.42}}:{delay:0.06+i*0.07,type:"spring",stiffness:290,damping:22}}
          whileHover={!ok?{y:-3,scale:1.02,boxShadow:`0 10px 24px ${hue}3d`}:{}} whileTap={!ok?{scale:0.975}:{}}
          onClick={()=>choose(i)}
          style={{padding:"0.95rem 1.05rem",borderRadius:15,border:`2px solid ${brd}`,textAlign:"left",
            fontFamily:"'Fraunces',serif",fontSize:"1.18rem",lineHeight:1.4,cursor:ok?"default":"pointer",
            background:bg,color:txt,fontWeight:fw,display:"flex",alignItems:"center",gap:"0.8rem",
            width:"100%",boxShadow:sh}}>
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
      transition={{type:ok?"spring":"tween",stiffness:350,duration:0.35}}
      style={{position:"relative",marginTop:"1rem",padding:"1.05rem 1.2rem",borderRadius:14,
        background:ok?(dark?"rgba(45,90,78,0.15)":"rgba(45,90,78,0.08)"):(dark?"rgba(163,45,45,0.15)":"rgba(163,45,45,0.08)"),
        border:`2px solid ${ok?"#2D5A4E":"#A32D2D"}`,
        boxShadow:ok?"0 6px 22px rgba(45,90,78,0.18)":"0 6px 22px rgba(163,45,45,0.15)"}}>
      <div style={{marginBottom:"0.7rem"}}>
        <Coach mood={ok?"correct":"wrong"} message={reaction||(ok?"Correct":"Not quite")} size={50} showBubble={true} autoSpeak dark={dark}/>
      </div>
      {/* The worked explanation shows on a wrong pick too, since the
          question never locks and can be answered again; both branches go
          through the same labeled, highlighted panel. The takeaway does not
          wait for a correct pick either: somebody who has just got it wrong
          is exactly the reader who needs the point stated outright before
          the working explains where it comes from. */}
      <ExplainPanel dark={dark} col={ok?pal.sage:"#A32D2D"} takeaway={takeaway}>{explanation}</ExplainPanel>
    </motion.div>}
  </div>
}




// ── Small helper used only by Lim_S0's zoom hero: draws the same line-with-a-
// hole near a target point, but cropped to a shrinking window around it, so
// each successive pane reads as "the same view, zoomed in further" rather
// than three unrelated pictures. ──────────────────────────────────────────
// The pane draws itself from `accent` and two literal backgrounds, so it
// takes no palette argument.
function ZoomPane({dark, halfWidth, size, accent, pulse}) {
  const W = 100, H = 100
  // A gentle straight run through the target, deliberately NOT the
  // (x²-4)/(x-2) example S1 explores in depth, so nothing here previews it.
  const L = 50 // target height in pixel space, fixed as the zoom tightens
  const scale = 34 / halfWidth // magnify more as the window narrows
  const seg = (fromX, toX) => {
    const pts = []
    for (let i = 0; i <= 10; i++) {
      const x = fromX + (toX - fromX) * (i / 10)
      const y = L - x * scale * 0.6
      pts.push(`${(W / 2 + x * scale).toFixed(1)},${y.toFixed(1)}`)
    }
    return pts.join(" ")
  }
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.75 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ type: "spring", stiffness: 220, damping: 20 }}
      style={{ position: "relative", width: size, height: size, borderRadius: "50%",
        background: dark ? "#12100c" : "#fdfcf7",
        border: `2px solid ${accent}80`,
        boxShadow: pulse ? `0 0 0 6px ${accent}20, 0 8px 24px rgba(0,0,0,0.25)` : `0 4px 16px rgba(0,0,0,0.15)`,
        flexShrink: 0, overflow: "hidden" }}>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" height="100%" style={{ display: "block" }}>
        {/* faint crosshair on the target, present at every zoom level */}
        <line x1={W / 2} y1={0} x2={W / 2} y2={H} stroke={accent} strokeWidth={0.6} strokeDasharray="3,3" opacity={0.35} />
        <line x1={0} y1={L} x2={W} y2={L} stroke={accent} strokeWidth={0.6} strokeDasharray="3,3" opacity={0.35} />
        {/* the run approaching from the left and from the right, never
            touching the middle */}
        <polyline points={seg(-halfWidth * 0.94, -halfWidth * 0.1)} fill="none" stroke={accent} strokeWidth={3.4} strokeLinecap="round" />
        <polyline points={seg(halfWidth * 0.1, halfWidth * 0.94)} fill="none" stroke={accent} strokeWidth={3.4} strokeLinecap="round" />
        {/* the open circle: approached is not the same as reached */}
        <motion.circle cx={W / 2} cy={L} r={5} fill={dark ? "#12100c" : "#fdfcf7"} stroke={accent} strokeWidth={2.6}
          animate={pulse ? { scale: [1, 1.22, 1] } : {}} transition={pulse ? { duration: 1.6, repeat: Infinity, ease: "easeInOut" } : {}} />
      </svg>
    </motion.div>
  )
}

// ── S0: Module intro, concept hook, zero UI-mechanic instructions ─────────────
// Every module intro in the app shares a "3 cards / 1 big card / 3 cards"
// template. This one is built around a single telescope-style zoom instead,
// since that IS what a limit is: the real-world grounding, the core idea and
// the coming attractions all sit at different stages of one continuous zoom
// toward a point, rather than being scattered across three separate card
// rows.
function Lim_S0({next, dark}) {
  const pal = P(dark)
  const STAGES = [
    { icon:"🚗", label:"A speedometer's instant reading", half:9,
      caption:"From far out, \"how fast right now\" is not a question you can answer. All you can clock is speed over a stretch of road." },
    { icon:"🔍", label:"Zooming into any smooth curve", half:3,
      caption:"Zoom in and the wandering stops mattering. Every smooth curve starts looking straight, given a tight enough crop." },
    { icon:"🎯", label:"An arrow closing on a target", half:0.7,
      caption:"Close enough and the target fills the frame. Closer and arrived are still two different claims, and that gap is the whole subject." },
  ]
  const NEXT_UP = [
    { icon:"🧰", text:"The four moves that solve almost any limit" },
    { icon:"↔️", text:"Why two ways into the same point can disagree" },
    { icon:"📐", text:"The definition that finally made all of this airtight" },
  ]
  return <>
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:"A limit asks where a function is heading, not where it lands." },
    ]}/>

    <motion.div initial={{opacity:0,y:-6}} animate={{opacity:1,y:0}}>
      <SlideEyebrow dark={dark} color={pal.sand} center>Before we touch anything</SlideEyebrow>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.3rem",fontWeight:800,letterSpacing:"-0.015em",
        color:pal.warmT,lineHeight:1.2,marginBottom:"1.1rem",textAlign:"center"}}>
        What does "approaching" even mean?
      </div>
    </motion.div>

    {/* The zoom itself: three panes of the SAME point, each a tighter crop
        than the last, connected by a receding line so the eye reads it as
        one continuous dive rather than three separate pictures. */}
    <div style={{display:"flex",alignItems:"center",justifyContent:"center",
      gap:"0.4rem",flexWrap:"wrap",marginBottom:"0.4rem"}}>
      {STAGES.map((s,i)=>(
        <React.Fragment key={s.label}>
          <ZoomPane dark={dark} halfWidth={s.half}
            size={i===0?128:i===1?96:72}
            accent={i===0?pal.sand:i===1?pal.sage:pal.warm}
            pulse={i===STAGES.length-1}/>
          {i<STAGES.length-1 && (
            <motion.div initial={{opacity:0}} animate={{opacity:1}} transition={{delay:0.3+i*0.2}}
              style={{fontSize:"1.4rem",color:pal.ink2,flexShrink:0}}>›</motion.div>
          )}
        </React.Fragment>
      ))}
    </div>

    {/* Each stage's grounding and its slice of the idea, stacked by zoom
        depth instead of laid out as a flat row of identical cards. */}
    <div style={{display:"flex",flexDirection:"column",gap:"0.6rem",marginBottom:"1.1rem"}}>
      {STAGES.map((s,i)=>(
        <motion.div key={s.label} initial={{opacity:0,x:-12}} animate={{opacity:1,x:0}}
          transition={{delay:0.45+i*0.15}}
          style={{display:"flex",alignItems:"flex-start",gap:"0.8rem",
            paddingLeft:`${i*1.1}rem`}}>
          <div style={{fontSize:"1.5rem",flexShrink:0,marginTop:"0.05rem"}}>{s.icon}</div>
          <div>
            <div style={{fontSize:"1.18rem",color:pal.ink,fontWeight:700,marginBottom:"0.15rem"}}>{s.label}</div>
            <div style={{fontSize:"1.15rem",color:pal.ink2,lineHeight:1.6}}>{s.caption}</div>
          </div>
        </motion.div>
      ))}
    </div>

    {/* The reveal, where the zoom lands: the definition made vivid right
        where the eye has just arrived, instead of in a separate big card. */}
    <motion.div initial={{opacity:0,scale:0.94}} animate={{opacity:1,scale:1}}
      transition={{delay:0.95,type:"spring",stiffness:240}}
      style={{textAlign:"center",padding:"1.3rem 1.2rem",borderRadius:18,marginBottom:"1.2rem",
        background:dark?`linear-gradient(135deg, ${pal.warm}20 0%, #1a1510 70%)`:`linear-gradient(135deg, ${pal.warm}14 0%, #fffdf8 70%)`,
        border:`2px solid ${pal.warm}60`}}>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.5rem",color:pal.ink,fontWeight:700,letterSpacing:"-0.02em",lineHeight:1.15}}>
        <span style={{color:pal.warmT}}>lim</span> f(x) = L
      </div>
      {/* "x -> a" is not a caption under the hero, it is half of the
          notation the hero states: which point the limit is taken at. At
          1.05rem beside a 2.5rem lim it reads as a footnote to itself. */}
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",color:pal.warmT,fontWeight:700,marginTop:"0.45rem",letterSpacing:"0.06em"}}>
        x → a
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.75,marginTop:"0.85rem"}}>
        However far you zoom, the open circle never fills in.
        <br/><strong style={{color:pal.warmT}}>Arbitrarily close, without arriving.</strong>
      </div>
    </motion.div>

    {/* The load-bearing idea of this whole module is that the equals sign
        in lim f(x) = L is NOT the equals sign of f(2) = 4: it is shorthand
        for a promise about a gap that can be forced below any margin.
        Saying that here, before a single technique, is what makes every
        later slide (one-sided limits, squeeze, the formal definition) read
        as one subject rather than a bag of tricks. */}
    <KeyIdea dark={dark} col={pal.sand} kicker="The idea the whole module hangs on"
      reach={<>Any time a quantity is described as "approaching", "in the long run", "instantaneous", or "in the limit". None of those are statements about a single value.</>}>
      That <span style={{color:pal.warmT}}>=</span> is not the equals sign of{" "}
      <span style={{fontFamily:"'DM Mono',monospace",color:pal.ink2}}>f(2) = 4</span>.
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
        lineHeight:1.7,fontWeight:400,marginTop:"0.5rem"}}>
        It is shorthand for a promise about a <b style={{color:pal.sandT}}>gap</b>.
        Name a margin, any margin, and the distance{" "}
        <span style={{fontFamily:"'DM Mono',monospace",color:pal.warmT,fontWeight:700}}>|f(x) − L|</span>{" "}
        can be forced under it by keeping x close enough to a.
        Every limit has an <b style={{color:pal.sandT}}>inequality</b> underneath it, never an equation.
      </div>
    </KeyIdea>

    {/* What's coming, framed as further zooms rather than a row of cards */}
    <motion.div initial={{opacity:0}} animate={{opacity:1}} transition={{delay:1.1}}
      style={{fontFamily:"'DM Mono',monospace",fontSize:"0.78rem",color:pal.sandT,
        textTransform:"uppercase",letterSpacing:"0.1em",marginBottom:"0.6rem",textAlign:"center"}}>
      Where this zoom goes next
    </motion.div>
    <div style={{display:"flex",flexDirection:"column",gap:"0",marginBottom:"1rem",
      maxWidth:480,marginLeft:"auto",marginRight:"auto"}}>
      {NEXT_UP.map((c,i)=>(
        <motion.div key={i} initial={{opacity:0,x:10}} animate={{opacity:1,x:0}} transition={{delay:1.25+i*0.12}}
          style={{display:"flex",alignItems:"center",gap:"0.9rem",padding:"0.6rem 0.2rem",
            borderBottom:i<NEXT_UP.length-1?`1px dashed ${pal.bdr}`:"none"}}>
          <div style={{width:26,height:26,borderRadius:"50%",flexShrink:0,
            display:"flex",alignItems:"center",justifyContent:"center",
            background:dark?"rgba(255,255,255,0.06)":"rgba(0,0,0,0.04)",
            fontFamily:"'DM Mono',monospace",fontSize:"0.78rem",color:pal.sandT,fontWeight:700}}>{i+1}</div>
          <div style={{fontSize:"1.4rem",flexShrink:0}}>{c.icon}</div>
          <div style={{fontSize:"1.15rem",color:pal.ink,lineHeight:1.45}}>{c.text}</div>
        </motion.div>
      ))}
    </div>

    {/* The closing line carries the one thing that distinguishes this
        module's approach, with the load-bearing half in the accent colour,
        rather than being a flat italic aside. */}
    <div style={{textAlign:"center",fontSize:"1.18rem",color:pal.ink2,
      lineHeight:1.65,marginBottom:"0.5rem"}}>
      Every rule ahead gets <b style={{color:pal.warmT}}>derived, not announced</b>:
      you move something, the number moves with it, and the formula is the name of what you just watched.
    </div>

    <Next dark={dark} onClick={next}/>
  </>
}

// ── S1: What is a limit ───────────────────────────────────────────────────────
function Lim_S1({next, dark}) {
  const pal = P(dark)
  const [phase, setPhase] = useState(0)
  const [x, setX] = useState(2.5)
  const [side, setSide] = useState("right")
  const [ans, setAns] = useState(null)
  const ok = ans

  useEffect(()=>{ return piPresence("exploring",8000) },[])

  const fx = x === 2 ? null : (x*x - 4)/(x - 2)

  return <>
    {/* One line of intro on the slide that introduces the subject, and it
        carries the actual instruction for reading the graph below. */}
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:"Watch the two gap readouts, not the dot: they are what 'approaching' actually means." },
    ]}/>
    {/* Hero */}
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={pal.sand}>The Limit</SlideEyebrow>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.88rem",fontWeight:800,letterSpacing:"-0.015em",
        color:pal.warmT,lineHeight:1.14,marginBottom:"0.7rem"}}>
        Getting infinitely close<br/>without ever arriving.
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.16rem",
        color:pal.ink,lineHeight:1.8,marginBottom:"0.9rem"}}>
        Not what f(a) equals. Not whether f(a) even exists.
        Just one question:{" "}
        {/* The emphasised clause steps UP from the 1.16rem paragraph
            around it. At 1.15rem the one phrase the sentence is built
            around would render a hair smaller than the words beside it. */}
        <strong style={{color:pal.warmT,fontSize:"1.32rem"}}>where is f(x) heading?</strong>
      </div>
    </motion.div>

    {/* Formula, given visual weight */}
    <motion.div initial={{opacity:0,scale:0.96,y:8}} animate={{opacity:1,scale:1,y:0}}
      transition={{delay:0.18,duration:0.45,type:"spring",stiffness:220}}
      style={{borderRadius:16,overflow:"hidden",marginBottom:"1rem",
        boxShadow:dark?"0 6px 32px rgba(200,96,42,0.35)":"0 6px 28px rgba(200,96,42,0.15)"}}>
      <div style={{background:pal.warm,padding:"1.1rem 1.4rem",textAlign:"center"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.45rem",
          color:"#fff",fontWeight:800,letterSpacing:"-0.01em",lineHeight:1.15}}>
          lim f(x) = L
        </div>
        {/* Same as on S0: the point the limit is taken at is part of the
            notation, not a caption under it. */}
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",fontWeight:700,
          color:"rgba(255,255,255,0.92)",marginTop:"0.25rem",letterSpacing:"0.06em"}}>x → a</div>
      </div>
      <div style={{background:dark?"rgba(200,96,42,0.1)":"rgba(200,96,42,0.06)",
        padding:"0.9rem 1.3rem",border:`1.5px solid ${pal.warm}`,borderTop:"none",
        display:"flex",flexDirection:"column",gap:"0.5rem"}}>
        {[
          {icon:"→", text:"As x gets arbitrarily close to a…", col:pal.warm},
          {icon:"=", text:"f(x) approaches L.", col:pal.sand},
          {icon:"✗", text:"f(a) can be undefined. Doesn't matter.", col:pal.ink2},
        ].map(({icon,text,col})=>(
          <div key={icon} style={{display:"flex",gap:"0.9rem",alignItems:"center"}}>
            <div style={{width:28,height:28,borderRadius:"50%",flexShrink:0,
              background:dark?"rgba(255,255,255,0.08)":"rgba(0,0,0,0.06)",
              display:"flex",alignItems:"center",justifyContent:"center",
              fontFamily:"'DM Mono',monospace",fontSize:"0.85rem",color:col,fontWeight:700}}>
              {icon}
            </div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.16rem",
              color:col===pal.ink2?pal.ink2:pal.ink,lineHeight:1.5}}>
              {text}
            </div>
          </div>
        ))}
      </div>
    </motion.div>

    {/* Zeno: a narrative chip, visually striking */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.35,duration:0.4}}
      style={{borderRadius:14,overflow:"hidden",marginBottom:"1rem",
        boxShadow:dark?"0 4px 20px rgba(0,0,0,0.35)":"0 4px 16px rgba(0,0,0,0.08)"}}>
      <div style={{background:dark?"#1c1006":"#fff3e0",
        padding:"0.6rem 1.1rem",borderBottom:`2px solid ${pal.sand}33`,
        display:"flex",alignItems:"center",gap:"0.7rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"0.95rem",
          color:pal.sandT,fontStyle:"italic"}}>
          Zeno already understood this in 450 BC
        </div>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.78rem",
          color:pal.sandT,fontWeight:700,textTransform:"uppercase",letterSpacing:"0.06em"}}>
          2500 years ago
        </div>
      </div>
      <div style={{background:dark?"#140e04":"#fffbf4",
        padding:"1.2rem 1.3rem",border:`1.5px solid ${pal.sand}`,borderTop:"none",
        display:"flex",flexDirection:"column",gap:"1rem"}}>
        {/* Visual track, taller and cleaner */}
        <div style={{position:"relative",height:56,borderRadius:12,overflow:"hidden",
          background:dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.03)",
          border:`1px solid ${pal.bdr}`}}>
          {[pal.warm,pal.sand,pal.sage,"#7b5ea7",pal.warm,pal.sand,pal.sage].map((col,i)=>(
            <div key={i} style={{position:"absolute",
              left:`${(1-Math.pow(0.5,i))*100}%`,
              width:`${Math.pow(0.5,i+1)*100}%`,
              height:"100%",background:col,opacity:0.7}}/>
          ))}
          {/* The arrow walks the halvings and restarts, and each label sits
              over the centre of its own band. Parked at 50% the arrow makes
              the one thing Zeno's paradox is about, a journey that keeps
              halving and never lands, a still life; and fraction labels laid
              out with space-around across the full width put the quarter
              nowhere near the band it names, which turns the whole strip
              into decoration. */}
          <motion.div
            animate={{left:["50%","75%","87.5%","93.75%","96.9%"]}}
            transition={{duration:3.6,times:[0,0.3,0.55,0.78,1],
              repeat:Infinity,repeatDelay:1.1,ease:"easeOut"}}
            style={{position:"absolute",left:"50%",transform:"translateX(-50%)",
              top:"50%",marginTop:-14,fontSize:"1.8rem",zIndex:2}}>🏹</motion.div>
          <div style={{position:"absolute",right:8,top:"50%",marginTop:-12,fontSize:"1.5rem"}}>🎯</div>
          {/* These three are not decoration on the strip: they are the
              halvings the card restates a few lines down as a sum that comes
              to 1. At 0.85rem they would be the smallest thing in a picture
              built around them. */}
          {[{v:"½",i:0},{v:"¼",i:1},{v:"⅛",i:2}].map(({v,i})=>(
            <span key={v} style={{position:"absolute",bottom:3,
              left:`${((1-Math.pow(0.5,i))+Math.pow(0.5,i+1)/2)*100}%`,
              transform:"translateX(-50%)",
              fontFamily:"'DM Mono',monospace",fontSize:"1rem",
              color:"rgba(255,255,255,0.97)",fontWeight:800}}>{v}</span>
          ))}
          <span style={{position:"absolute",bottom:3,right:30,
            fontFamily:"'DM Mono',monospace",fontSize:"0.85rem",
            color:"rgba(255,255,255,0.95)",fontWeight:700}}>…</span>
        </div>

        {/* Narrative, bigger and more spaced */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.16rem",
          color:pal.ink,lineHeight:1.9}}>
          Zeno noticed: to reach the target, an arrow must first cross half the distance.
          Then half of what remains. Then half of that. <strong>Forever.</strong>
        </div>

        <div style={{padding:"0.75rem 1rem",borderRadius:10,
          background:dark?"rgba(163,45,45,0.12)":"rgba(163,45,45,0.07)",
          border:"1.5px solid #A32D2D44"}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.16rem",
            color:"#A32D2D",fontWeight:700,lineHeight:1.7}}>
            His conclusion: infinite steps means the arrow never truly arrives.
            {/* The paradox's whole comedy is that a watertight argument
                loses to an arrow that has already landed. Without the second
                sentence the card states a 2500-year-old error in the
                register of a train timetable. */}
            <span style={{color:pal.ink2,fontWeight:400}}> Which would be news to the arrow.</span>
          </div>
        </div>

        <div style={{padding:"0.75rem 1rem",borderRadius:10,
          background:dark?`${pal.sand}18`:`${pal.sand}0d`,
          border:`1.5px solid ${pal.sand}55`}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
            color:pal.sandT,fontWeight:700,marginBottom:"0.35rem"}}>
            ½ + ¼ + ⅛ + … = 1, exactly.
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.16rem",
            color:pal.ink,lineHeight:1.75}}>
            Infinite steps, finite sum.{" "}
            <strong style={{color:pal.warmT}}>That's a limit.</strong>
            <br/>
            <span style={{color:pal.ink2}}>
              An infinite process with one exact, finite answer, and limits are what
              turn that from a nice story into something you can prove.
            </span>
          </div>
        </div>
      </div>
    </motion.div>

    {/* Example + playground */}
    {phase === 0 && (
      <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}} transition={{delay:0.5}}>
        {/* Four beats (the function, the failure at the point, the
            factoring, the destination), with the equation at hero size and
            one card per beat, so each one is read instead of skimmed. As one
            paragraph they are skimmed as one. */}
        <div style={{padding:"1rem 1.1rem",borderRadius:12,marginBottom:"0.7rem",
          background:dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.02)",
          border:`1px solid ${pal.bdr}`}}>
          <div style={{textAlign:"center",fontFamily:"'Fraunces',serif",fontSize:"2.3rem",
            fontWeight:700,color:pal.ink,letterSpacing:"-0.02em",lineHeight:1.25,marginBottom:"0.85rem"}}>
            f(x) = <span style={{color:pal.warmT}}>(x²−4)</span>/<span style={{color:pal.sageT}}>(x−2)</span>
          </div>
          <div style={{display:"flex",flexDirection:"column",gap:"0.45rem"}}>
            {[
              {tag:"At x = 2", body:<>0/0. <strong style={{color:"#A32D2D"}}>Undefined.</strong></>, col:"#A32D2D"},
              {tag:"Factor it", body:<>(x+2)(x−2)/(x−2) = <strong style={{color:pal.sageT}}>x+2</strong>, for every x except 2.</>, col:pal.sage},
              {tag:"So as x → 2", body:<>f(x) → <strong style={{color:pal.warmT}}>4</strong>.</>, col:pal.warm},
            ].map(({tag,body,col})=>(
              <div key={tag} style={{display:"flex",gap:"0.8rem",alignItems:"baseline",
                padding:"0.5rem 0.8rem",borderRadius:10,borderLeft:`4px solid ${col}`,
                background:dark?`${col}12`:`${col}08`}}>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.92rem",fontWeight:800,
                  color:col,textTransform:"uppercase",letterSpacing:"0.06em",
                  flexShrink:0,minWidth:92}}>{tag}</div>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.6}}>{body}</div>
              </div>
            ))}
          </div>
          <div style={{marginTop:"0.7rem",fontFamily:"'Fraunces',serif",fontSize:"1.16rem",
            color:pal.ink2,lineHeight:1.7,textAlign:"center"}}>
            A hole in the graph. The limit is perfectly defined.
          </div>
        </div>
        <motion.button whileTap={{scale:0.95}} whileHover={{y:-2}}
          onClick={()=>setPhase(1)}
          style={{width:"100%",padding:"0.8rem",background:pal.warm,border:"none",
            borderRadius:12,color:"#fff",fontSize:"1.05rem",fontWeight:700,
            cursor:"pointer",boxShadow:`0 5px 18px ${pal.warm}44`}}>
          Watch the limit happen →
        </motion.button>
      </motion.div>
    )}

    {/* The thing worth writing down is not the cancellation but WHY
        cancelling is honest here: two functions that agree everywhere except
        at one point have the same limit there, because the limit never
        consults that point. That single sentence is what makes the factoring
        move, the conjugate move and every removable hole in this module
        obvious instead of memorised. */}
    <KeyIdea dark={dark} col={pal.sage} kicker="Why cancelling is allowed"
      reach={<>Every time substitution hands you <b style={{color:pal.sageT}}>0/0</b>. That form is not an answer, it is a note saying "this expression is disguised at this one point".</>}>
      Two functions that agree <span style={{color:pal.sageT}}>everywhere except at a</span> have the
      same limit at a.
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
        lineHeight:1.7,fontWeight:400,marginTop:"0.5rem"}}>
        The limit reads only the values <b style={{color:pal.warmT}}>around</b> a, so a disagreement
        exactly at a is invisible to it. That is the whole licence for writing{" "}
        <span style={{fontFamily:"'DM Mono',monospace",color:pal.sageT,fontWeight:700}}>(x+2)(x−2)/(x−2) = x+2</span>{" "}
        inside a limit: the two sides genuinely are equal at every x the limit looks at.
      </div>
    </KeyIdea>

    {phase >= 1 && (
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}
        style={{marginBottom:"0.9rem"}}>
        {/* A playground has to say what it proves, or it is a toy. These
            three chips are the contract for the drag below. */}
        <PlayContract dark={dark} col={pal.sand}
          change={<>x, and which side you come from</>}
          watch={<>the two gap readouts, |x−2| and |f(x)−4|</>}
          proves={<>both gaps shrink together and neither ever reaches 0</>}/>
        {/* Graph of f(x) = x+2 with a hole at x=2, live dot driven by
            the slider */}
        {(()=>{
          const W=340, H=220
          const toSx = x => 40 + (x/4)*260        // x in [0,4] → screen
          const toSy = y => H-20 - (y/8)*(H-40)   // y in [0,8] → screen
          const a=2, L=4  // limit point and limit value

          // f(x) = x+2, drawn in two segments, left and right of the hole.
          // Both branches stop 0.05 from 2, so the hole sits symmetrically
          // inside them. An asymmetric gap, five times wider on one side,
          // reads as a drawing error rather than as a single missing point.
          const leftPts  = Array.from({length:40},(_,i)=>{ const xv=i/39*1.95; return [toSx(xv),toSy(xv+2)] })
          const rightPts = Array.from({length:40},(_,i)=>{ const xv=2.05+i/39*1.95; return [toSx(xv),toSy(xv+2)] })
          const toPath = pts => pts.map((p,i)=>`${i===0?"M":"L"}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(" ")

          // Live dot, driven by the x slider and clamped to the active side
          const dotY = x + 2
          const dotCol = side==="left" ? pal.warm : pal.sage
          const dist = Math.abs(2-x)

          return <div style={{background:dark?"#12100e":"#fdfcf8",
            borderRadius:16,overflow:"hidden",
            border:`2px solid ${pal.bdr}`,
            boxShadow:dark?"0 4px 24px rgba(0,0,0,0.4)":"0 4px 20px rgba(0,0,0,0.1)"}}>
            <div style={{background:dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.02)",
              padding:"0.6rem 1rem",borderBottom:`1px solid ${pal.bdr}`,
              fontFamily:"'DM Mono',monospace",fontSize:"1rem",color:pal.ink,fontWeight:700}}>
              f(x) = (x²−4)/(x−2) = x+2 &nbsp;[x ≠ 2]
            </div>
            <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{display:"block"}}>
              {/* Subtle grid, only even values */}
              {[2,4,6].map(yv=>(
                <line key={yv} x1={44} y1={toSy(yv)} x2={W-16} y2={toSy(yv)}
                  stroke={dark?"rgba(255,255,255,0.05)":"rgba(0,0,0,0.04)"} strokeWidth={1}/>
              ))}
              {/* Axes */}
              <line x1={44} y1={toSy(0)} x2={W-16} y2={toSy(0)}
                stroke={dark?"#5a4a38":"#9a8a78"} strokeWidth={1.5}/>
              <line x1={44} y1={20} x2={44} y2={H-28}
                stroke={dark?"#5a4a38":"#9a8a78"} strokeWidth={1.5}/>
              {/* X axis labels, skipping 2 to avoid clutter */}
              {[1,3,4].map(xv=>(
                <text key={xv} x={toSx(xv)} y={H-11} fontSize={12}
                  fontFamily="DM Mono" fill={dark?"#8a7a68":"#7a6f60"} textAnchor="middle">
                  {xv}
                </text>
              ))}
              {/* Y axis labels */}
              {[2,4,6].map(yv=>(
                <text key={yv} x={38} y={toSy(yv)+4} fontSize={12}
                  fontFamily="DM Mono" fill={dark?"#8a7a68":"#7a6f60"} textAnchor="end">
                  {yv}
                </text>
              ))}
              {/* Function curve in two pieces, stopping well before x=2 */}
              <path d={toPath(leftPts)} fill="none" stroke={pal.warm} strokeWidth={2.5}/>
              <path d={toPath(rightPts)} fill="none" stroke={pal.sage} strokeWidth={2.5}/>
              {/* Dashed vertical line at x=2, kept inside the curve region
                  so it never crosses the labels */}
              <line x1={toSx(2)} y1={24} x2={toSx(2)} y2={toSy(4)-10}
                stroke={pal.sand} strokeWidth={1} strokeDasharray="4,4" opacity={0.5}/>
              <line x1={toSx(2)} y1={toSy(4)+10} x2={toSx(2)} y2={H-32}
                stroke={pal.sand} strokeWidth={1} strokeDasharray="4,4" opacity={0.5}/>
              {/* Dashed horizontal lines to y=4 from each side */}
              <line x1={46} y1={toSy(4)} x2={toSx(2)-10} y2={toSy(4)}
                stroke={pal.warm} strokeWidth={1} strokeDasharray="4,3" opacity={0.4}/>
              <line x1={toSx(2)+10} y1={toSy(4)} x2={W-18} y2={toSy(4)}
                stroke={pal.sage} strokeWidth={1} strokeDasharray="4,3" opacity={0.4}/>
              {/* Live dot, position driven by the x slider below */}
              <motion.circle
 initial={{cx:toSx(x),cy:toSy(dotY)}}                cx={toSx(x)} cy={toSy(dotY)} r={7}
                fill={dotCol} stroke="#fff" strokeWidth={2}
                animate={{cx:toSx(x), cy:toSy(dotY)}}
                transition={{type:"spring",stiffness:300,damping:26}}/>
              {/* Hole */}
              <circle cx={toSx(2)} cy={toSy(4)} r={7}
                fill={dark?"#12100e":"#fdfcf8"} stroke={pal.sand} strokeWidth={2.5}/>
              {/* "limit = 4" label, top right of the hole in clear space */}
              <rect x={toSx(2)+12} y={toSy(4)-22} width={76} height={22} rx={5}
                fill={dark?"rgba(18,16,14,0.92)":"rgba(253,252,248,0.92)"}
                stroke={pal.sand} strokeWidth={1}/>
              <text x={toSx(2)+18} y={toSy(4)-7} fontSize={14}
                fontFamily="DM Mono" fill={pal.sand} fontWeight={700}>
                lim = 4
              </text>
              {/* x=2 label, below the axis and centered */}
              <text x={toSx(2)} y={H-11} fontSize={12}
                fontFamily="DM Mono" fill={pal.sand} fontWeight={700} textAnchor="middle">
                2 (hole)
              </text>
              {/* Direction labels, well clear of the curves */}
              <text x={toSx(0.7)} y={toSy(2.7)-5} fontSize={14}
                fontFamily="Fraunces,serif" fill={pal.warm} fontWeight={700}>
                x→2⁻
              </text>
              <text x={toSx(3.1)} y={toSy(5.1)-5} fontSize={14}
                fontFamily="Fraunces,serif" fill={pal.sage} fontWeight={700}>
                x→2⁺
              </text>
            </svg>

            {/* Caption */}
            <div style={{padding:"0.8rem 1rem",borderTop:`1px solid ${pal.bdr}`,
              display:"flex",gap:"1.5rem",flexWrap:"wrap"}}>
              <div style={{display:"flex",alignItems:"center",gap:"0.5rem"}}>
                <div style={{width:24,height:3,borderRadius:2,background:pal.warm}}/>
                <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.98rem",color:pal.warmT,fontWeight:700}}>
                  approaching from left
                </span>
              </div>
              <div style={{display:"flex",alignItems:"center",gap:"0.5rem"}}>
                <div style={{width:24,height:3,borderRadius:2,background:pal.sage}}/>
                <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.98rem",color:pal.sageT,fontWeight:700}}>
                  approaching from right
                </span>
              </div>
              <div style={{display:"flex",alignItems:"center",gap:"0.5rem"}}>
                <div style={{width:12,height:12,borderRadius:"50%",
                  border:`2px solid ${pal.sand}`,background:"transparent"}}/>
                <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.98rem",color:pal.sandT,fontWeight:700}}>
                  hole: f(2) undefined
                </span>
              </div>
            </div>

            {/* Interactive control: drag x, toggle the side of approach */}
            <div style={{padding:"0.7rem 1rem 0.9rem",borderTop:`1px solid ${pal.bdr}`}}>
              <div style={{display:"flex",gap:"0.5rem",marginBottom:"0.6rem"}}>
                {[{key:"left",label:"x → 2⁻",preset:1.5,col:pal.warm},
                  {key:"right",label:"x → 2⁺",preset:2.5,col:pal.sage}].map(({key,label,preset,col})=>(
                  <motion.button key={key} whileHover={side!==key?{scale:1.04,y:-1}:{}} whileTap={{scale:0.96}}
                    onClick={()=>{setSide(key);setX(preset)}}
                    style={{flex:1,padding:"0.45rem 0.6rem",borderRadius:8,
                      border:`1.5px solid ${col}`,cursor:"pointer",
                      background:side===key?col:"transparent",
                      color:side===key?"#fff":col,
                      boxShadow:side===key?`0 2px 10px ${col}44`:"none",
                      transition:"background 0.2s,box-shadow 0.2s",
                      fontFamily:"'DM Mono',monospace",fontSize:"1rem",fontWeight:700}}>
                    {label}
                  </motion.button>
                ))}
              </div>
              <ActionPill dark={dark} col={dotCol} icon="→" axis="x">Drag x toward 2</ActionPill>
              <NumberDrag dark={dark} value={x} onChange={setX}
                min={side==="left"?0.5:2.01} max={side==="left"?1.99:3.5} step={0.01}
                color={dotCol}
                leftLabel={side==="left"?"0.5":"2.01"}
                rightLabel={side==="left"?"1.99":"3.5"}/>
              {/* The two gaps that are closing have their own readouts,
                  colour-matched to the dot and to the hole they measure, so
                  "approaching" is a number to watch fall rather than a claim
                  to believe. With only x live on screen the slide merely
                  keeps SAYING that f(x) approaches 4. For this f the two gaps
                  fall in lockstep, which is exactly the delta = epsilon the
                  last slide names. */}
              <div style={{textAlign:"center",marginTop:"0.6rem",marginBottom:"0.6rem",
                fontFamily:"'Fraunces',serif",fontSize:"1.5rem",color:dotCol,fontWeight:700}}>
                f({x.toFixed(2)}) ={" "}
                <motion.span key={fx.toFixed(4)} initial={{scale:1.25}} animate={{scale:1}}
                  transition={{type:"spring",stiffness:420,damping:17}}
                  style={{display:"inline-block",fontFamily:"'DM Mono',monospace",
                    fontSize:"1.9rem",fontWeight:800}}>
                  {fx.toFixed(4)}
                </motion.span>
              </div>
              <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"0.6rem"}}>
                <LiveStat dark={dark} col={dotCol} label={<>|x − 2|</>}
                  value={dist.toFixed(2)} sub="how far the dot still is"/>
                <LiveStat dark={dark} col={pal.sand} label={<>|f(x) − 4|</>}
                  value={Math.abs(fx-4).toFixed(2)} sub="how far the hole still is"/>
              </div>
              <div style={{textAlign:"center",marginTop:"0.5rem",fontFamily:"'Fraunces',serif",
                fontSize:"1.15rem",color:pal.ink,lineHeight:1.6}}>
                {dist < 0.12
                  ? <>Both gaps are almost gone, and neither one ever hits zero.</>
                  : <>Push x closer and watch both gaps fall together.</>}
              </div>
            </div>
          </div>
        })()}
      </motion.div>
    )}

    {phase >= 1 && (
      /* The prompt marks what is given and what is asked, the topic label
         names the subject rather than defaulting to "Check the idea", Pi's
         line is written for this question, and the explanation is built from
         the explanation kit rather than being one undifferentiated line. */
      /* The bridge hands over from the drag and from the cancelling licence
         this slide has just argued. The tip is about the question and the
         bridge is about the lesson before it, so the two carry different
         jobs. */
      /* The tip frames what the question is testing and leaves the move
         alone. Naming the difference of two squares hands over the first step
         of the working before the reader has touched it, and the hint right
         below already sends them hunting for that shared factor. */
      /* The bridge is the one clause that hands over, with no narration of
         what the reader has just done on screen, and the tip frames rather
         than reassures. */
      <MCQ dark={dark} topic="A hole you can cancel" accent={pal.sage}
        flavour="work"
        bridge="The same shape as the hole you just watched, with the numbers moved along one."
        coachTip="The test is whether a 0/0 now reads to you as an instruction rather than as a dead end."
        q={<>The same trick, new numbers.{" "}
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.55rem",fontWeight:800,color:pal.warmT,
            display:"inline-block",padding:"0 0.15em"}}>lim<sub style={{fontSize:"0.62em"}}>x→3</sub> (x²−9)/(x−3)</span>{" "}
          is heading <b style={{color:pal.sageT}}>where</b>?</>}
        hint={[
          <>Substitute 3 and watch the top and the bottom collapse to zero at the same moment.</>,
          <>Ask what one shared thing could possibly make both of them do that.</>,
        ]}
        options={["6","3","0","undefined"]}
        correct={0}
        explanation={<>
          <ExSteps dark={dark} accent={pal.sage} steps={[
            <>Factoring gives <strong>(x+3)(x−3)/(x−3) = x+3</strong> for every x other than 3.</>,
            <>As x→3 that heads for <strong>6</strong>.</>,
          ]}/>
          <ExNote dark={dark} accent={pal.warm} label="Both of these are true at once">
            The expression is still undefined AT x = 3, and the limit is still 6. Those two facts never conflict.
          </ExNote>
        </>}
        takeaway={<>A 0/0 built from a shared factor is a removable hole. Cancel the factor, then substitute.</>}
        onAnswer={v=>{if(v){setAns(true)}}}
      />
    )}

    {ok&&(
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
        <SlideVerdict dark={dark}/>
        <LevelBadge dark={dark} label="lim f(x) = L : the approach, not the arrival"/>
        <NextUp dark={dark} col={pal.sage}>
          Cancelling worked because the limit never inspects the point itself. That is one move,
          and it only fires when top and bottom share a factor. Three more are waiting, each one
          set off by a different symptom in what substitution hands back.
        </NextUp>
        <Next dark={dark} onClick={next}/>
      </motion.div>
    )}
  </>
}



function Lim_S2({next, dark}) {
  const pal = P(dark)
  const [picked, setPicked] = useState(null)
  const [ans, setAns] = useState(null)
  const ok = ans

  useEffect(()=>{ return piPresence("exploring",7000) },[])

  // Each `why` as a single five-to-seven line paragraph is flat, uniform
  // text, and that is where this slide's real content gets buried. Each one
  // is split into the sentence that carries the argument, `lead`, rendered as
  // a hero line in the technique's own colour, and the sentences that support
  // it, `rest`, demoted underneath. Same words, readable at a glance.
  const techniques = [
    {key:"sub",    label:"Direct substitution",  col:pal.warm,
     // Not "if f(a) is defined, you are done", which the continuity slide
     // spends a whole playground disproving: a function can have f(a)
     // defined, have a limit, and still not be heading where it sits. What
     // substitution licenses is the formula evaluating, so that is what this
     // says.
     when:"Always try this first. If the formula evaluates at a, that value is the limit.",
     trigger:"no symptom yet",
     // The failing example is the one the very next card solves, which makes
     // the list read as a chain, substitution refusing and factoring taking
     // over, rather than as two unrelated demonstrations. An example whose
     // limit does not exist at all would leave "try next" pointing at
     // nothing.
     steps:[
       {t:"lim(x→3) x² + 1",       r:"= 3² + 1 = 10 ✓"},
       {t:"lim(x→2) (x²−4)/(x−2)", r:"= 0/0 ✗  (try next)"},
     ],
     lead:"For an ordinary, unbroken function, where f sits at a and where f is heading as x→a are the same place. There is no gap between the two.",
     rest:[
       "Plugging in a is just reading off the destination directly instead of watching the approach.",
       "It only breaks when substitution itself hands you a problem, like 0/0. That is f(x) telling you it is not unbroken there, and that you need a different move.",
     ]},
    {key:"factor", label:"Factoring",            col:pal.sage,
     when:"When substitution gives 0/0. Factor and cancel.",
     trigger:"0/0, polynomials only",
     steps:[
       {t:"lim(x→2) (x²−4)/(x−2)",          r:"= (x+2)(x−2)/(x−2)"},
       {t:"cancel (x−2):",                    r:"= lim(x→2) x+2 = 4 ✓"},
     ],
     lead:"A limit only ever asks what happens as x approaches 2, it never looks at x=2 itself.",
     rest:[
       "For every OTHER value of x, (x−2)/(x−2) really does equal 1, no trick involved, so (x+2)(x−2)/(x−2) really does equal x+2 everywhere the limit is watching.",
       "The 0/0 you saw at the start wasn't the function breaking; it was a removable disguise hiding a perfectly good value underneath.",
     ]},
    {key:"conj",   label:"Conjugate",            col:pal.sand,
     when:"When a square root causes 0/0.",
     trigger:"0/0 with a root in it",
     steps:[
       {t:"lim(x→0) (√(x+1) − 1) / x",      r:"× (√(x+1)+1)/(√(x+1)+1)"},
       {t:"numerator: (x+1) − 1 = x",         r:"→ x / (x·(√(x+1)+1))"},
       {t:"cancel x:",                         r:"= 1/(√1+1) = 1/2 ✓"},
     ],
     lead:"(√(x+1)+1)/(√(x+1)+1) is just a disguised version of 1, so multiplying by it can't change the limit's value.",
     rest:[
       "But it's chosen deliberately: (a−1)(a+1)=a²−1 is the identity that erases square roots, so pairing √(x+1)−1 with its conjugate turns the numerator into the plain polynomial x.",
       "That's the whole point: trade an unfriendly root for a friendly x, then cancel exactly as in factoring.",
     ]},
    {key:"inf",    label:"Limits at infinity",   col:"#7b5ea7",
     when:"When x→∞. Divide by the highest power of x.",
     trigger:"x → ∞, or ∞/∞",
     steps:[
       {t:"lim(x→∞) (3x²+2x) / (x²−1)",     r:"÷ x² top and bottom"},
       {t:"= (3 + 2/x) / (1 − 1/x²)",        r:"as x→∞: 2/x→0, 1/x²→0"},
       {t:"result:",                           r:"= 3/1 = 3 ✓"},
     ],
     lead:"Dividing top and bottom by the same thing (x²) never changes the fraction's value, it just rewrites it.",
     rest:[
       "Once written this way, 2/x and 1/x² are ordinary fractions with an exploding denominator, so as x→∞ they're squeezed down to 0, not assumed away but actually driven there.",
       "What's left, 3 and 1, are the only terms that don't depend on x at all, so they're what survives.",
     ]},
  ]

  return <>
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:"Try substitution first, always; the other three are backups for when it gives you 0/0." },
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={pal.sand}>The Solving Toolkit</SlideEyebrow>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
        color:pal.ink2,marginBottom:"0.5rem"}}>
        Most limits look hard. Almost none of them are.
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.76rem",fontWeight:800,letterSpacing:"-0.015em",
        color:pal.warmT,lineHeight:1.18,marginBottom:"0.5rem"}}>
        Four moves, and most limits fall to one of them.
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.16rem",
        color:pal.ink,lineHeight:1.7,marginBottom:"0.9rem"}}>
        {/* There is one move wearing four names, and the card further down
            proves it. Opening on "try them in order, the first one that
            works is your answer" is a procedure handed over before the reader
            knows what any of the four are for, which makes the list below
            read as four recipes to memorise. Saying what the four have in
            common costs a sentence and changes how the list is read. */}
        There is really only one move, and it turns up four times wearing different clothes: rewrite
        f into something that agrees with it everywhere the limit is looking. Try them in order.
        The first one that works is your answer.
      </div>
    </motion.div>

    <ActionPill dark={dark} col={pal.sand} icon="▸" axis="x">Tap a move</ActionPill>

    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.2,duration:0.4}}
      style={{marginBottom:"0.9rem",display:"flex",flexDirection:"column",gap:"0.45rem"}}>
      {techniques.map(({key,label,col,when,trigger,steps,lead,rest},i)=>(
        <motion.button key={key} whileHover={{y:-2,boxShadow:`0 6px 20px ${col}30`}} whileTap={{scale:0.98}}
          onClick={()=>setPicked(picked===key?null:key)}
          initial={{opacity:0,x:-12}} animate={{opacity:1,x:0}}
          transition={{delay:0.3+i*0.07,duration:0.3}}
          style={{textAlign:"left",borderRadius:12,cursor:"pointer",
            border:`2px solid ${picked===key?col:pal.bdr}`,
            background:picked===key?dark?`${col}20`:`${col}0d`
              :dark?"rgba(255,255,255,0.03)":"rgba(0,0,0,0.02)",
            boxShadow:picked===key?`0 4px 18px ${col}33`:"none",
            transition:"all 0.25s",padding:0,overflow:"hidden"}}>
          <div style={{padding:"0.75rem 1rem",display:"flex",
            alignItems:"center",gap:"0.8rem"}}>
            <div style={{width:4,alignSelf:"stretch",borderRadius:4,
              background:col,flexShrink:0}}/>
            <div style={{flex:1,minWidth:0}}>
              <div style={{display:"flex",alignItems:"center",gap:"0.55rem",
                flexWrap:"wrap",marginBottom:"0.12rem"}}>
                <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.32rem",
                  color:picked===key?col:pal.ink,fontWeight:700}}>
                  {label}
                </span>
                {/* The symptom that sends you here, in the move's own
                    colour, so the list can be read as a decision table by
                    glance instead of by sentence. */}
                {/* The symptom is the concept this card teaches, and the
                    question below asks the reader to read one back, so it is
                    not set at 0.8rem, the smallest text in the list it is
                    supposed to let you scan. */}
                <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.97rem",fontWeight:800,
                  letterSpacing:"0.05em",textTransform:"uppercase",color:col,
                  border:`1.5px solid ${col}88`,borderRadius:20,padding:"0.18rem 0.6rem"}}>
                  {trigger}
                </span>
              </div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.02rem",
                color:pal.ink2,lineHeight:1.45}}>{when}</div>
            </div>
          </div>
          {picked===key&&(
            <motion.div initial={{opacity:0,height:0}} animate={{opacity:1,height:"auto"}}
              style={{padding:"0.9rem 1rem 1rem 1.4rem",
                borderTop:`1px solid ${col}33`,
                background:dark?`${col}10`:`${col}07`}}>
              <div style={{display:"flex",flexDirection:"column",gap:"0.35rem"}}>
                {steps.map(({t,r},si)=>(
                  <div key={si} style={{display:"grid",
                    gridTemplateColumns:"1fr auto",
                    gap:"0.5rem 1rem",alignItems:"baseline",
                    paddingLeft:"0.8rem",
                    borderLeft:`2px solid ${col}44`}}>
                    <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.16rem",
                      color:pal.ink,lineHeight:1.6}}>{t}</div>
                    <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.02rem",
                      color:col,fontWeight:700,lineHeight:1.6,
                      textAlign:"right",whiteSpace:"nowrap"}}>{r}</div>
                  </div>
                ))}
              </div>
              {lead&&(
                <div style={{marginTop:"0.8rem",padding:"0.85rem 1rem",borderRadius:10,
                  background:dark?`${col}1c`:`${col}0f`,border:`1.5px solid ${col}55`}}>
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.84rem",
                    color:col,fontWeight:700,textTransform:"uppercase",letterSpacing:"0.1em",
                    marginBottom:"0.4rem"}}>Why this actually works</div>
                  {/* The argument sentence is the hero; the two sentences
                      that back it up are demoted a size and a shade, so the
                      block has relief instead of being a uniform wall. */}
                  <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.34rem",fontWeight:700,
                    color:pal.ink,lineHeight:1.55,marginBottom:"0.55rem"}}>{lead}</div>
                  {rest.map((r,ri)=>(
                    <div key={ri} style={{display:"flex",gap:"0.6rem",alignItems:"flex-start",
                      marginTop:ri?"0.45rem":0}}>
                      <div style={{width:6,height:6,borderRadius:"50%",background:col,
                        flexShrink:0,marginTop:"0.62rem",opacity:0.8}}/>
                      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.16rem",
                        color:pal.ink2,lineHeight:1.7}}>{r}</div>
                    </div>
                  ))}
                </div>
              )}
            </motion.div>
          )}
        </motion.button>
      ))}
    </motion.div>

    {/* Four moves presented as four separate recipes is a procedure to
        memorise, and the two results that make all four legal, the limit laws
        and the rewrite principle, would otherwise appear nowhere on screen.
        They are one idea, so they get one card: every move rewrites f into
        something that agrees with it where the limit looks and whose pieces
        have limits already known, and the laws below combine those pieces.
        Nothing to memorise; the symptom picks the rewrite. */}
    <KeyIdea dark={dark} col={pal.sage} kicker="One rule behind all four"
      reach={<>When none of the four seems to fit: ask which piece of the expression has no limit you know yet, and rewrite <b style={{color:pal.sageT}}>that</b> piece. There is no fifth move waiting to be remembered.</>}>
      Every move here does the same job:{" "}
      <span style={{color:pal.sageT}}>rewrite f into something that agrees with it everywhere the limit is looking</span>,
      and whose pieces each have a limit you already know.
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
        lineHeight:1.7,fontWeight:400,marginTop:"0.5rem",marginBottom:"0.9rem"}}>
        The rewrite is the creative part. Combining the pieces afterwards is mechanical,
        because limits pass straight through the four arithmetic operations:
      </div>
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(196px,1fr))",gap:"0.5rem"}}>
        {[
          {law:<>lim (f + g) = lim f + lim g</>, note:"sums split", c:pal.warm},
          {law:<>lim (f · g) = lim f · lim g</>, note:"products split", c:pal.sage},
          {law:<>lim (f / g) = lim f / lim g</>, note:"only if lim g ≠ 0", c:pal.sand},
        ].map(({law,note,c})=>(
          <div key={note} style={{borderRadius:11,padding:"0.62rem 0.75rem",textAlign:"center",
            border:`1.5px solid ${c}`,background:dark?`${c}12`:`${c}08`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.04rem",fontWeight:800,
              color:c,lineHeight:1.4}}>{law}</div>
            {/* "only if lim g != 0" is the hypothesis of the quotient law and
                the reason 0/0 stops you, which the paragraph right below
                leans on, so it is not set as a caption at 0.88rem. */}
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.02rem",color:pal.ink2,
              fontWeight:700,marginTop:"0.24rem"}}>{note}</div>
          </div>
        ))}
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.16rem",color:pal.ink2,
        lineHeight:1.7,fontWeight:400,marginTop:"0.7rem"}}>
        Each law needs both pieces to have limits of their own. That single condition is
        why <b style={{color:pal.warmT}}>0/0</b> stops you: the quotient law has nothing to say
        when the bottom heads for 0, so you rewrite until it does.
      </div>
    </KeyIdea>

    {/* The prompt marks the given expression and the asked-for thing, the
        label names the subject instead of defaulting, Pi carries a real
        diagnostic, and the explanation ends on a transferable line rather
        than on this one example's answer. */}
    {/* Flavour `listen`: the slide prints a symptom pill on each of the
        four moves, and this question asks the reader to read one back. */}
    {/* The tip names why the four are hard to separate, without
        substituting and announcing 0/0 or pointing at the numerator, which
        between them leave nothing to decide and repeat the hint in substance.
        The four options are kept parallel in length: one running to nine
        words beside three of one or two makes the correct answer the longest
        box on screen before anybody reads it. */}
    <MCQ dark={dark} topic="Reading the symptom" accent={pal.sand}
      flavour="listen"
      bridge="Every move on that card arrived with the symptom that calls for it. Substitution still comes first, because what it hands back decides which of the others you reach for."
      coachTip="Each of the four is the right move somewhere, so none of them looks wrong on sight. The only question is which symptom this particular expression is showing."
      q={<>Do not solve it. Just diagnose it.{" "}
        <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.5rem",fontWeight:800,color:pal.warmT,
          display:"inline-block",padding:"0 0.15em"}}>lim<sub style={{fontSize:"0.62em"}}>x→0</sub> (√(x+4) − 2)/x</span>{" "}
        needs <b style={{color:pal.sandT}}>which of the four moves</b>?</>}
      hint={[
        <>Substitute x = 0 and read what the expression hands back, before you judge anything else.</>,
        <>Now look at what is actually blocking you. A polynomial that could factor, or a root that has to be cleared?</>,
      ]}
      options={["Conjugate","Factoring","Direct substitution","Limits at infinity"]}
      correct={0}
      explanation={<ExSteps dark={dark} accent={pal.sand} steps={[
        <>Substitution gives <strong>0/0</strong>, so the quotient law cannot be used yet.</>,
        <>There is a root in the numerator, and that is the conjugate signal.</>,
        <>Multiplying by <strong>(√(x+4)+2)</strong> clears the root and the limit comes out <strong>1/4</strong>.</>,
      ]}/>}
      takeaway={<>Diagnose before you compute. 0/0 says "rewrite", and what sits inside the 0/0 says which rewrite.</>}
      onAnswer={v=>{if(v){setAns(true)}}}
    />

    {ok&&(
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
        <SlideVerdict dark={dark}/>
        <LevelBadge dark={dark} label="Sub → Factor → Conjugate → Infinity, in that order"/>
        <NextUp dark={dark} col={pal.sage}>
          All four moves assume there is a single number to find. The next slide is the case
          where the approach from the left and the approach from the right hand back different
          answers, and no amount of rewriting can reconcile them.
        </NextUp>
        <Next dark={dark} onClick={next}/>
      </motion.div>
    )}
  </>
}

// ── S3: One-sided limits ──────────────────────────────────────────────────────
function Lim_S3({next, dark}) {
  const pal = P(dark)
  const [x, setX] = useState(0.5)
  const [ans, setAns] = useState(null)
  const ok = ans

  useEffect(()=>{ return piPresence("exploring",7000) },[])

  // |x|/x = sign function: 1 for x>0, -1 for x<0, undefined at 0. The graph
  // and the readouts below each build their own values inline, so nothing is
  // precomputed here.

  return <>
    {/* Pi's one line here is the thing that makes the criterion below
        make sense, not a welcome. */}
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:"Left and right are the only two ways onto a point, so a limit has to survive both." },
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={pal.sand}>One-Sided Limits</SlideEyebrow>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
        color:pal.ink2,marginBottom:"0.5rem"}}>
        There are exactly two ways to walk into a point on a line.
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.76rem",fontWeight:800,letterSpacing:"-0.015em",
        color:pal.warmT,lineHeight:1.18,marginBottom:"0.5rem"}}>
        Sometimes you get two different answers.
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.16rem",
        color:pal.ink,lineHeight:1.7,marginBottom:"0.9rem"}}>
        When they disagree, the two-sided limit does not exist.
        The function <strong style={{color:"#A32D2D"}}>jumps</strong>, and no single number can name a jump.
      </div>
    </motion.div>

    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.2,duration:0.4}}
      style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"0.6rem",marginBottom:"0.9rem"}}>
      {[
        {label:"Left-hand limit",notation:"lim f(x) (x→a⁻)",
         desc:"Walking in from below a.",col:pal.warm},
        {label:"Right-hand limit",notation:"lim f(x) (x→a⁺)",
         desc:"Walking in from above a.",col:pal.sage},
      ].map(({label,notation,desc,col})=>(
        <div key={label} style={{borderRadius:12,overflow:"hidden",
          boxShadow:dark?`0 3px 14px ${col}33`:`0 3px 10px ${col}22`}}>
          <div style={{background:col,padding:"0.65rem 0.9rem"}}>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.16rem",
              color:"#fff",fontWeight:700}}>{label}</div>
          </div>
          <div style={{background:dark?`${col}15`:`${col}08`,
            padding:"0.7rem 0.9rem",border:`1.5px solid ${col}`,borderTop:"none"}}>
            {/* Each card exists to attach a name to a piece of notation, so
                the notation is not the smallest text on the card at 0.85rem,
                under the sentence that merely glosses it. */}
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
              color:col,fontWeight:800,marginBottom:"0.34rem"}}>{notation}</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.16rem",
              color:pal.ink,lineHeight:1.5}}>{desc}</div>
          </div>
        </div>
      ))}
    </motion.div>

    {/* The criterion is not an extra rule bolted onto the definition: it
        follows from the definition, because "close to a" is a two-sided
        window by construction. Asserted in a single bold line with no reason
        given it is one more thing to memorise; giving the reason turns it
        into a fact the reader could have predicted. */}
    <KeyIdea dark={dark} col={pal.warm} kicker="The criterion, and why it is forced"
      reach={<>Any piecewise function, any absolute value, any function defined by cases: check the seam. The interior of each piece is never where a limit fails.</>}>
      <span style={{color:pal.warmT}}>lim f = L</span> at a means every route into a ends at L,
      and on a line there are exactly <span style={{color:pal.warmT}}>two routes</span>.
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
        lineHeight:1.7,fontWeight:400,marginTop:"0.5rem"}}>
        So checking the left and the right is not a shortcut, it is checking all of them.
        The formal version says the same thing in one symbol: the window{" "}
        <span style={{fontFamily:"'DM Mono',monospace",color:pal.sandT,fontWeight:700}}>0 &lt; |x − a| &lt; δ</span>{" "}
        catches x on <b style={{color:pal.warmT}}>both sides</b> of a at once, so a single L has to
        work for both or the definition simply fails.
      </div>
      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"0.5rem",marginTop:"0.9rem"}}>
        {[
          {c:pal.sage, head:"left = right", body:<>the two-sided limit exists, and equals that shared value</>},
          {c:"#A32D2D", head:"left ≠ right", body:<>no limit at all. A jump discontinuity, and no single number can name a jump</>},
        ].map(({c,head,body})=>(
          <div key={head} style={{borderRadius:11,padding:"0.7rem 0.8rem",
            border:`2px solid ${c}`,background:dark?`${c}14`:`${c}09`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:800,
              color:c,marginBottom:"0.22rem"}}>{head}</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.55}}>{body}</div>
          </div>
        ))}
      </div>
    </KeyIdea>

    {/* Graph of |x|/x: the jump is the whole point */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.35,duration:0.4}}
      style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",
        border:`2px solid ${pal.bdr}`,
        boxShadow:dark?"0 4px 20px rgba(0,0,0,0.35)":"0 4px 16px rgba(0,0,0,0.08)"}}>
      <div style={{background:dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.02)",
        padding:"0.95rem 1rem",borderBottom:`1px solid ${pal.bdr}`,
        textAlign:"center"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.3rem",fontWeight:700,
          color:pal.ink,letterSpacing:"-0.02em",lineHeight:1.2}}>
          f(x) = |x|/x
        </div>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",color:pal.ink2,
          marginTop:"0.2rem",letterSpacing:"0.04em"}}>the sign function</div>
      </div>
      {(()=>{
        const W=320, H=180
        const sx = v => 20 + ((v+1.5)/3)*( W-40)
        const sy = v => H/2 - v*(H/2-20)
        const dotX = sx(x)
        const dotY = x<0 ? sy(-1) : x>0 ? sy(1) : H/2
        const col = x<0 ? pal.warm : x>0 ? pal.sage : "#A32D2D"

        return <div style={{position:"relative"}}>
          <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{display:"block"}}>
            {/* Axes */}
            <line x1={20} y1={H/2} x2={W-20} y2={H/2}
              stroke={dark?"#5a4a38":"#9a8a78"} strokeWidth={1.5}/>
            <line x1={sx(0)} y1={20} x2={sx(0)} y2={H-20}
              stroke={dark?"#5a4a38":"#9a8a78"} strokeWidth={1.5}/>
            {/* Tick marks */}
            {[-1,1].map(v=>(
              <g key={v}>
                <line x1={sx(v)} y1={H/2-4} x2={sx(v)} y2={H/2+4}
                  stroke={dark?"#5a4a38":"#9a8a78"} strokeWidth={1.5}/>
                <text x={sx(v)} y={H/2+16} fontSize={12} fontFamily="DM Mono"
                  fill={dark?"#8a7a68":"#7a6f60"} textAnchor="middle">{v}</text>
              </g>
            ))}
            {[-1,1].map(v=>(
              <g key={v}>
                <line x1={sx(0)-4} y1={sy(v)} x2={sx(0)+4} y2={sy(v)}
                  stroke={dark?"#5a4a38":"#9a8a78"} strokeWidth={1.5}/>
                <text x={sx(0)-10} y={sy(v)+4} fontSize={12} fontFamily="DM Mono"
                  fill={dark?"#8a7a68":"#7a6f60"} textAnchor="end">{v}</text>
              </g>
            ))}
            {/* Left branch: f(x) = -1 for x<0 */}
            <line x1={20} y1={sy(-1)} x2={sx(-0.04)} y2={sy(-1)}
              stroke={pal.warm} strokeWidth={3}/>
            {/* Right branch: f(x) = +1 for x>0 */}
            <line x1={sx(0.04)} y1={sy(1)} x2={W-20} y2={sy(1)}
              stroke={pal.sage} strokeWidth={3}/>
            {/* Open circles at x=0 */}
            <circle cx={sx(0)} cy={sy(-1)} r={6}
              fill={dark?"#1a1510":"#faf7f2"} stroke={pal.warm} strokeWidth={2.5}/>
            <circle cx={sx(0)} cy={sy(1)} r={6}
              fill={dark?"#1a1510":"#faf7f2"} stroke={pal.sage} strokeWidth={2.5}/>
            {/* The jump gap, highlighted */}
            <line x1={sx(0)} y1={sy(-1)+7} x2={sx(0)} y2={sy(1)-7}
              stroke="#A32D2D" strokeWidth={2} strokeDasharray="4,3"/>
            {/* Moving dot, follows the slider */}
            {x!==0 && (
              <motion.circle
 initial={{cx:dotX,cy:dotY}}                cx={dotX} cy={dotY} r={7}
                fill={col} stroke="#fff" strokeWidth={2}
                animate={{cx:dotX, cy:dotY}}
                transition={{type:"spring",stiffness:300,damping:25}}/>
            )}
            {/* Labels */}
            <text x={sx(-0.95)} y={sy(-1)-9} fontSize={14} fontFamily="Fraunces,serif"
              fill={pal.warm} fontWeight={700}>f(x) = −1</text>
            <text x={sx(0.3)} y={sy(1)-9} fontSize={14} fontFamily="Fraunces,serif"
              fill={pal.sage} fontWeight={700}>f(x) = +1</text>
            {/* Jump label */}
            <rect x={sx(0)+8} y={sy(0)-12} width={68} height={24} rx={5}
              fill={dark?"rgba(163,45,45,0.9)":"rgba(255,255,255,0.94)"}
              stroke="#A32D2D" strokeWidth={1}/>
            <text x={sx(0)+13} y={sy(0)+5} fontSize={14} fontFamily="DM Mono"
              fill={dark?"#fff":"#A32D2D"} fontWeight={700}>gap = 2</text>
          </svg>
          {/* Slider inside the card */}
          <div style={{padding:"0.7rem 1rem 0.9rem",
            borderTop:`1px solid ${pal.bdr}`}}>
            {/* What this drag is actually for. */}
            <PlayContract dark={dark} col="#A32D2D"
              change={<>where x sits, on either side of 0</>}
              watch={<>the value card that lights up as you cross</>}
              proves={<>the gap of 2 never shrinks, no matter how close you get</>}/>
            <ActionPill dark={dark} col={col} icon="↔" axis="x">Drag across 0</ActionPill>
            <NumberDrag dark={dark} value={x} onChange={setX} min={-1} max={1} step={0.01}
              color={x<0?pal.warm:pal.sage} leftLabel="x→0⁻" rightLabel="x→0⁺"/>
            {/* Both answers stay permanently on screen in the colours of
                their own branches in the graph, and the one currently being
                stood on lights up. A readout that narrates which side you are
                on tells the disagreement between the two sides rather than
                showing it side by side. The gap between them is the third
                card and never moves, because it is the whole point of the
                slide. */}
            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:"0.5rem",marginTop:"0.7rem"}}>
              {[
                {side:"left", col:pal.warm, lab:"from the left", val:"−1", live:x<0},
                {side:"gap",  col:"#A32D2D", lab:"they differ by", val:"2", live:false},
                {side:"right",col:pal.sage, lab:"from the right", val:"+1", live:x>0},
              ].map(({side,col:c,lab,val,live})=>(
                <div key={side} style={{borderRadius:12,padding:"0.55rem 0.4rem",textAlign:"center",
                  border:`2px solid ${c}`,background:live?(dark?`${c}30`:`${c}1c`):(dark?`${c}12`:`${c}08`),
                  boxShadow:live?`0 0 0 3px ${c}33`:"none",transition:"background 0.2s,box-shadow 0.2s"}}>
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.02rem",color:pal.ink2,lineHeight:1.35}}>{lab}</div>
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.8rem",fontWeight:800,color:c,lineHeight:1.2}}>{val}</div>
                </div>
              ))}
            </div>
            {/* The two distances sit in the same sentence: the input gap
                under the reader's control falls towards nothing while the
                output gap refuses to move at all, which is the whole
                difference between this slide and S1. With only the side being
                stood on live, the card above would be asking for the claim
                that the gap of 2 never shrinks to be taken on trust. */}
            <div style={{textAlign:"center",marginTop:"0.55rem",
              fontFamily:"'Fraunces',serif",fontSize:"1.18rem",fontWeight:700,
              color:x===0?"#A32D2D":col,lineHeight:1.6}}>
              {x===0
                ? <>x = 0 is undefined, and the two sides never meet.</>
                : <>You are <strong style={{fontFamily:"'DM Mono',monospace"}}>{Math.abs(x).toFixed(2)}</strong> away
                    from the jump, and the two sides are still <strong style={{fontFamily:"'DM Mono',monospace"}}>2</strong> apart.
                    Closing the first gap does nothing to the second.</>}
            </div>
          </div>
        </div>
      })()}
    </motion.div>
    <div style={{padding:"0.7rem 1rem",borderRadius:10,marginBottom:"0.9rem",textAlign:"center",
      background:dark?"rgba(163,45,45,0.15)":"rgba(163,45,45,0.08)",
      border:"2px solid #A32D2D"}}>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.16rem",
        color:"#A32D2D",fontWeight:700}}>
        −1 ≠ +1, so the jump is real. The two-sided limit does not exist at x = 0.
      </div>
    </div>

    {/* Flavour `trap`: three of the four options are true of plenty of
        limits, which is exactly what makes them tempting here. */}
    {/* The tip names what makes the four hard to separate, which is the
        difference between what a limit REQUIRES and what usually happens to
        be true alongside it. Telling the reader to sort the options by
        whether they mention the punctured neighbourhood would be the hint
        directly under it, given twice. */}
    {/* The bridge is the sentence that teaches, with no stage direction
        about how long to hold a thought, which the coach cannot know and the
        reader cannot use. */}
    <MCQ dark={dark} topic="The existence criterion" accent={pal.warm}
      flavour="trap"
      bridge="The sign function failed at 0 because its two sides disagreed, not because anything went wrong at 0 itself."
      coachTip="The question asks what is required of a limit, not what usually comes along with one."
      q={<>You just watched the value teleport across 0.{" "}
        <b style={{color:pal.warmT}}>What exactly has to be true</b> for{" "}
        <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.4rem",fontWeight:800,color:pal.warmT,
          display:"inline-block",padding:"0 0.15em"}}>lim<sub style={{fontSize:"0.62em"}}>x→a</sub> f(x)</span>{" "}
        to exist at all?</>}
      hint={[
        <>Two of the four options are statements about <strong>f(a)</strong> itself and two are not. Sort them into those piles before anything else.</>,
        <>Then take each option left standing and ask one thing: could a limit exist without it?</>,
      ]}
      options={["f(a) must be defined","Left and right limits must both exist and be equal","The function must be continuous","The limit must equal f(a)"]}
      correct={1}
      explanation={<ExFacts dark={dark} accent={pal.warm} items={[
        {term:"Both one-sided limits", does:"Must exist and agree", note:"that is the entire criterion, and nothing else enters it", color:pal.sageT},
        {term:"f(a)", does:"Is never consulted", note:"it can be anything at all, or undefined"},
        {term:"Continuity", does:"Is a stronger demand", note:"it comes next slide and is not required here"},
      ]}/>}
      takeaway={<>Existence of a limit is decided entirely by the neighbours of a, never by a itself.</>}
      onAnswer={v=>{if(v){setAns(true)}}}
    />

    {ok&&(
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
        <SlideVerdict dark={dark}/>
        <LevelBadge dark={dark} label="Two-sided limit = left limit = right limit"/>
        <NextUp dark={dark} col={pal.sage}>
          A limit can exist at a point where the function does not, and it can miss a point
          where the function is perfectly well defined. The next slide names the stricter
          condition that rules both of those out at once.
        </NextUp>
        <Next dark={dark} onClick={next}/>
      </motion.div>
    )}
  </>
}

// The taxonomy card on S4 carries no thumbnails of the hole or of the jump.
// Both are shapes the learner has just watched at full size and in motion,
// the hole in the pen test directly above that card and the jump in the
// |x|/x graph on S3, so at 74x46 they could only be a worse retelling of a
// picture still on the retina. The asymptote is the one shape the module
// draws nowhere else, so it gets drawn properly, wide and stroke by stroke,
// and reads as the same pen carrying on rather than as an icon.
function AsymptoteSketch({col, dark}) {
  const W = 208, H = 72
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%"
      style={{display:"block",maxWidth:W,borderRadius:10,
        background:dark?"rgba(0,0,0,0.32)":"rgba(255,255,255,0.7)"}}>
      <line x1={8} y1={H-10} x2={W-8} y2={H-10}
        stroke={dark?"#5f574c":"#b5aca1"} strokeWidth={1.2}/>
      <line x1={W/2} y1={6} x2={W/2} y2={H-6}
        stroke={col} strokeWidth={1.4} strokeDasharray="4,4" opacity={0.85}/>
      <motion.path d={`M 12 ${H-18} Q ${W/2-26} ${H-24} ${W/2-7} 8`} fill="none"
        stroke={col} strokeWidth={2.8} strokeLinecap="round"
        initial={{pathLength:0}} animate={{pathLength:1}}
        transition={{duration:0.9,ease:"linear"}}/>
      <motion.path d={`M ${W-12} 14 Q ${W/2+26} 10 ${W/2+7} ${H-12}`} fill="none"
        stroke={col} strokeWidth={2.8} strokeLinecap="round"
        initial={{pathLength:0}} animate={{pathLength:1}}
        transition={{delay:1.05,duration:0.9,ease:"linear"}}/>
    </svg>
  )
}

// ── S4: Continuity ────────────────────────────────────────────────────────────
function Lim_S4({next, dark}) {
  const pal = P(dark)
  const [ans, setAns] = useState(null)
  const ok = ans
  // State for the pen test below.
  const [penCase, setPenCase] = useState(0)
  const [penGuess, setPenGuess] = useState(null)

  useEffect(()=>{ return piPresence("exploring",7000) },[])

  return <>
    {/* Pi names the distinction the pen test is about to make, which is
        usable the moment it is read. Pointing at a list the reader has not
        reached, and handing over the punchline of the KeyIdea card further
        down, would spoil both. */}
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:"A function can be defined at a point, have a limit there, and still break at it." },
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={pal.sand}>Continuity</SlideEyebrow>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
        color:pal.ink2,marginBottom:"0.5rem"}}>
        You can draw it without lifting your pen.
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.76rem",fontWeight:800,letterSpacing:"-0.015em",
        color:pal.warmT,lineHeight:1.18,marginBottom:"0.5rem"}}>
        That hand-wave has an exact definition underneath it.
      </div>
      {/* The load-bearing idea is one sentence, and every one of the
          three conditions is a way for that sentence to fail, so the sentence
          leads. Opening on "three things have to line up" is the definition's
          shape rather than the idea's: it hands the reader a checklist before
          saying what the checklist is checking, and three items is three
          things to forget. The boxes below are what the sentence looks like
          broken apart, and the card further down shows how the single
          equation contains all three. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.16rem",
        color:pal.ink,lineHeight:1.7,marginBottom:"0.9rem"}}>
        Where f is heading and where f actually is have to be the same place.
        That is all of it. The three boxes below are the three ways that one sentence can fail,
        and each failure is a different way for the pen to lift.
      </div>
    </motion.div>

    {/* Three conditions, drawn */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.2,duration:0.4}}
      style={{borderRadius:14,overflow:"hidden",marginBottom:"0.9rem",
        boxShadow:dark?"0 4px 24px rgba(0,0,0,0.4)":"0 4px 20px rgba(0,0,0,0.1)"}}>
      <div style={{background:pal.warm,padding:"0.85rem 1.2rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:"#fff",fontWeight:700}}>
          f is continuous at a if and only if all three hold:
        </div>
      </div>
      <div style={{background:dark?"rgba(200,96,42,0.08)":"rgba(200,96,42,0.04)",
        border:`1.5px solid ${pal.warm}`,borderTop:"none"}}>
        {[
          {n:"1",cond:"f(a) is defined",why:"There is actually something there at that point.",col:pal.warm},
          {n:"2",cond:"lim(x→a) f(x) exists",why:"Both one-sided limits exist and agree.",col:pal.sage},
          {n:"3",cond:"lim(x→a) f(x) = f(a)",why:"Where it is heading and where it sits are the same number. No gap, no jump.",col:pal.sand},
        ].map(({n,cond,why,col},i)=>(
          <div key={n} style={{padding:"0.8rem 1.2rem",
            borderBottom:i<2?`1px solid ${pal.bdr}`:"none",
            display:"flex",gap:"1rem",alignItems:"flex-start"}}>
            <div style={{width:28,height:28,borderRadius:"50%",background:col,
              color:"#fff",fontSize:"1rem",fontWeight:700,flexShrink:0,
              display:"flex",alignItems:"center",justifyContent:"center",
              fontFamily:"'DM Mono',monospace"}}>{n}</div>
            <div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.16rem",
                color:col,fontWeight:700,marginBottom:"0.2rem"}}>{cond}</div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.16rem",
                color:pal.ink,lineHeight:1.6}}>{why}</div>
            </div>
          </div>
        ))}
      </div>
    </motion.div>

    {/* Three conditions to check is three things to forget. They are not
        independent: writing lim(x->a) f(x) = f(a) as a single equation
        already ASSERTS that both sides exist, which is conditions 1 and 2.
        Collapsing them makes continuity one idea rather than a checklist, and
        it also explains, after the fact, why substitution was move number one
        two slides ago. The three conditions above stay listed; this card
        names what they add up to. */}
    {/* The kicker names what this card adds, the mapping from the one
        equation back onto the three boxes, rather than announcing news the
        slide has already opened with. */}
    <KeyIdea dark={dark} col={pal.sage} kicker="Where the three went"
      reach={<>It is the licence for direct substitution. Polynomials, sines, cosines and exponentials are continuous everywhere, which is the entire reason move number one works on them.</>}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"2.15rem",fontWeight:800,
        color:pal.sageT,lineHeight:1.25,letterSpacing:"-0.01em",marginBottom:"0.55rem"}}>
        lim<sub style={{fontSize:"0.55em"}}>x→a</sub> f(x) = f(a)
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
        lineHeight:1.7,fontWeight:400}}>
        That one sentence, written down. And writing it down is already all three conditions: a{" "}
        <b style={{color:pal.sageT}}>left side that exists</b> is condition 2, a{" "}
        <b style={{color:pal.sageT}}>right side that exists</b> is condition 1, and the equals sign
        between them is condition 3. Nothing was left out and nothing has to be remembered
        separately. <b style={{color:pal.warmT}}>An equation cannot be true if one of its sides is
        not there.</b>
      </div>
    </KeyIdea>

    {/* ── The pen test ────────────────────────────────────────────────────
        The learner calls the pen BEFORE it draws, on three functions that are
        identical everywhere except at x = 2. The third is the one nobody
        predicts: every value present, the limit present, and the pen still
        lifts, which is condition 3 earning its place. Without it this is the
        only slide in the module with nothing to do on it, and the slide's own
        opening line, "you can draw it without lifting your pen", is never
        once shown. The taxonomy below then stops being a list to absorb and
        becomes the names for what was just watched. */}
    {(()=>{
      const W=300, H=168
      const px = v => 34 + v*81.3
      const py = v => 142 - v*25.4
      const arc = (from,to,n=24) => Array.from({length:n+1},(_,i)=>{
        const v = from + (to-from)*(i/n)
        return `${i===0?"M":"L"}${px(v).toFixed(1)},${py(v*v/2).toFixed(1)}`
      }).join(" ")
      const CASES=[
        {rule:<>f(x) = x²/2 for every x, with no exceptions anywhere.</>,
         lifts:false, value:2, name:"Continuous at x = 2",
         verdict:<>f(2) is <b style={{color:pal.sageT}}>2</b>, the limit is <b style={{color:pal.sageT}}>2</b>, and the equation holds. There is nothing for the pen to jump over.</>},
        {rule:<>The same curve, except that f(2) was simply never defined.</>,
         lifts:true, value:null, name:"Condition 1 gives way",
         verdict:<>The limit is still <b style={{color:pal.sageT}}>2</b>. There is nothing at x = 2 for it to equal, so the right-hand side of the equation is missing and the pen has to hop the gap.</>},
        {rule:<>The same curve once more, except that f(2) has been defined to be 3.2.</>,
         lifts:true, value:3.2, name:"Condition 3 gives way",
         verdict:<>Both sides exist this time: f(2) is <b style={{color:pal.warmT}}>3.2</b> and the limit is <b style={{color:pal.sageT}}>2</b>. Nothing is missing, and the pen still lifts, because where f is heading and where f actually is are two different places.</>},
      ]
      const C = CASES[penCase]
      const guessRight = penGuess!==null && penGuess===C.lifts
      const last = penCase===CASES.length-1
      return <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}
        transition={{delay:0.26,duration:0.4}}
        style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",
          border:`2px solid ${pal.sand}`,background:dark?"#171208":"#fffcf3",
          boxShadow:dark?`0 6px 26px ${pal.sand}22`:`0 6px 22px ${pal.sand}1f`}}>
        <div style={{background:pal.sand,padding:"0.75rem 1.1rem",display:"flex",
          alignItems:"center",justifyContent:"space-between",gap:"0.6rem",flexWrap:"wrap"}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.32rem",color:"#fff",fontWeight:700}}>
            Will the pen lift at x = 2?
          </div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.8rem",fontWeight:800,
            letterSpacing:"0.1em",color:"#fff",background:"rgba(255,255,255,0.22)",
            border:"1.5px solid rgba(255,255,255,0.6)",borderRadius:20,padding:"0.2rem 0.65rem"}}>
            {penCase+1} of {CASES.length}
          </div>
        </div>
        <div style={{padding:"0.9rem 1.1rem 1.05rem"}}>
          <div style={{borderRadius:12,padding:"0.75rem 0.95rem",marginBottom:"0.85rem",
            border:`1.5px solid ${pal.warm}66`,background:dark?`${pal.warm}14`:`${pal.warm}09`,
            fontFamily:"'Fraunces',serif",fontSize:"1.22rem",color:pal.ink,lineHeight:1.6}}>
            {C.rule}
          </div>
          {penGuess===null ? <>
            <ActionPill dark={dark} col={pal.sand} icon="✋" axis="y">Call it before it draws</ActionPill>
            <div style={{display:"flex",gap:"0.6rem",flexWrap:"wrap"}}>
              {[{lab:"The pen lifts",v:true,c:"#A32D2D"},
                {lab:"It draws straight through",v:false,c:pal.sage}].map(({lab,v,c})=>(
                <motion.button key={lab} whileHover={{y:-2}} whileTap={{scale:0.96}}
                  onClick={()=>{setPenGuess(v);playSound(v===C.lifts?"discover":"wrong")}}
                  style={{flex:"1 1 150px",padding:"0.8rem 0.7rem",borderRadius:12,
                    border:`2px solid ${c}`,background:dark?`${c}1c`:`${c}0d`,color:c,
                    fontFamily:"'DM Mono',monospace",fontSize:"1.02rem",fontWeight:800,
                    cursor:"pointer"}}>
                  {lab}
                </motion.button>
              ))}
            </div>
          </> : (
            <motion.div key={penCase} initial={{opacity:0}} animate={{opacity:1}}>
              {/* SVG type floors. The axis numbers sit at 12.5 and the "pen
                  lifts" and f(2) = 3.2 readouts at 13.5, because both carry
                  meaning rather than captioning anything. This is the one
                  picture on the slide that answers the question the slide
                  asks, so nothing in it should be the hardest thing on screen
                  to read. */}
              <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{display:"block"}}>
                <line x1={20} y1={py(0)} x2={W-8} y2={py(0)}
                  stroke={dark?"#5f574c":"#b5aca1"} strokeWidth={1.2}/>
                <line x1={px(0)} y1={16} x2={px(0)} y2={py(0)}
                  stroke={dark?"#5f574c":"#b5aca1"} strokeWidth={1.2}/>
                {[1,2,3,4].map(v=>(
                  <g key={`y${v}`}>
                    <line x1={px(0)-3.5} y1={py(v)} x2={px(0)+3.5} y2={py(v)}
                      stroke={dark?"#5f574c":"#b5aca1"} strokeWidth={1.1}/>
                    <text x={px(0)-7} y={py(v)+4} fontSize={12.5} fontFamily="DM Mono"
                      fill={dark?"#9e9080":"#6b6258"} textAnchor="end">{v}</text>
                  </g>
                ))}
                {[1,2,3].map(v=>(
                  <text key={`x${v}`} x={px(v)} y={py(0)+15} fontSize={12.5} fontFamily="DM Mono"
                    fill={v===2?pal.sandT:(dark?"#9e9080":"#6b6258")} textAnchor="middle"
                    fontWeight={v===2?700:400}>{v}</text>
                ))}
                <line x1={px(2)} y1={16} x2={px(2)} y2={py(0)}
                  stroke={pal.sand} strokeWidth={1.2} strokeDasharray="4,4" opacity={0.7}/>
                <line x1={px(0)} y1={py(2)} x2={px(2)} y2={py(2)}
                  stroke={pal.sage} strokeWidth={1.2} strokeDasharray="4,3" opacity={0.6}/>
                {C.lifts ? <>
                  <motion.path d={arc(0,1.96)} fill="none" stroke={pal.warm} strokeWidth={2.8}
                    strokeLinecap="round" initial={{pathLength:0}} animate={{pathLength:1}}
                    transition={{duration:1.05,ease:"linear"}}/>
                  <motion.path d={arc(2.04,3)} fill="none" stroke={pal.warm} strokeWidth={2.8}
                    strokeLinecap="round" initial={{pathLength:0}} animate={{pathLength:1}}
                    transition={{delay:1.5,duration:0.55,ease:"linear"}}/>
                  <motion.g initial={{opacity:0}} animate={{opacity:1}}
                    transition={{delay:1.1,duration:0.3}}>
                    <text x={px(2)} y={32} fontSize={19} textAnchor="middle">✋</text>
                    <text x={px(2)} y={49} fontSize={13.5} fontFamily="DM Mono" fill="#A32D2D"
                      fontWeight={700} textAnchor="middle">pen lifts</text>
                  </motion.g>
                  <motion.circle cx={px(2)} cy={py(2)} r={5.5}
                    fill={dark?"#171208":"#fffcf3"} stroke={pal.sage} strokeWidth={2.4}
                    initial={{opacity:0}} animate={{opacity:1}} transition={{delay:1.05}}/>
                </> : (
                  <motion.path d={arc(0,3)} fill="none" stroke={pal.warm} strokeWidth={2.8}
                    strokeLinecap="round" initial={{pathLength:0}} animate={{pathLength:1}}
                    transition={{duration:1.7,ease:"linear"}}/>
                )}
                {C.value!==null && (
                  <motion.circle cx={px(2)} cy={py(C.value)} r={6}
                    fill={C.lifts?pal.warm:pal.sage} stroke="#fff" strokeWidth={2}
                    initial={{opacity:0}} animate={{opacity:1}}
                    transition={{delay:C.lifts?1.25:1.55}}/>
                )}
                {C.value!==null && C.lifts && (
                  <motion.text x={px(2)+11} y={py(C.value)+4} fontSize={13.5} fontFamily="DM Mono"
                    fill={pal.warmT} fontWeight={700}
                    initial={{opacity:0}} animate={{opacity:1}} transition={{delay:1.35}}>
                    f(2) = 3.2
                  </motion.text>
                )}
              </svg>
              <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
                transition={{delay:C.lifts?2.1:1.8}}
                style={{marginTop:"0.7rem",borderRadius:12,padding:"0.85rem 1rem",
                  border:`2px solid ${guessRight?pal.sage:"#A32D2D"}`,
                  background:guessRight?(dark?"rgba(45,90,78,0.16)":"rgba(45,90,78,0.07)")
                    :(dark?"rgba(163,45,45,0.16)":"rgba(163,45,45,0.07)")}}>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.82rem",fontWeight:800,
                  letterSpacing:"0.12em",textTransform:"uppercase",
                  color:guessRight?pal.sageT:"#A32D2D",marginBottom:"0.35rem"}}>
                  {guessRight?"You called it":"Not what you called"}
                </div>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.34rem",fontWeight:700,
                  color:pal.ink,lineHeight:1.45,marginBottom:"0.35rem"}}>{C.name}</div>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.18rem",color:pal.ink,
                  lineHeight:1.7}}>{C.verdict}</div>
              </motion.div>
              {!last ? (
                <motion.button initial={{opacity:0}} animate={{opacity:1}}
                  transition={{delay:C.lifts?2.3:2.0}}
                  whileHover={{y:-2}} whileTap={{scale:0.97}}
                  onClick={()=>{setPenCase(c=>c+1);setPenGuess(null)}}
                  style={{width:"100%",marginTop:"0.7rem",padding:"0.75rem",background:pal.sand,
                    border:"none",borderRadius:12,color:"#fff",fontFamily:"'DM Mono',monospace",
                    fontSize:"1rem",fontWeight:800,letterSpacing:"0.04em",cursor:"pointer"}}>
                  Change one thing, try again →
                </motion.button>
              ) : (
                <motion.div initial={{opacity:0}} animate={{opacity:1}} transition={{delay:2.3}}
                  style={{marginTop:"0.7rem",fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
                    color:pal.ink,lineHeight:1.7}}>
                  {/* This line ends on the question the taxonomy card
                      exists to answer, so the hand-over is a question rather
                      than a table of contents. Ending on "there is a third"
                      would announce the card as a list still to come. */}
                  Three functions agreeing everywhere but one point, and only the first can be
                  drawn in one stroke. Two different conditions gave way, which does not yet
                  tell you whether the pen lifted in two different ways.
                </motion.div>
              )}
            </motion.div>
          )}
        </div>
      </motion.div>
    })()}

    {/* ── Naming the three breaks ──────────────────────────────────────────
        The animation cannot sort: it draws two lifts, and the learner has no
        reason yet to suspect they are the SAME failure, nor which question
        would tell them. That is this card's job. It names the one quantity
        that separates the three, the pair of one-sided limits, untouched by
        either of the pen test's changes; it puts the three verdicts in the
        symbols of that quantity; and it points each row back at where it was
        already drawn. Only the asymptote, which the module draws nowhere
        else, still carries a picture, and that one draws itself: a 74x46
        thumbnail of the hole or the jump would restate, smaller, a graph the
        learner has just watched at full size and in motion. The per-row
        "condition n fails" tag sits inside the prose at reading size rather
        than at 0.9rem while carrying a concept. */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3,duration:0.4}}
      style={{marginBottom:"0.9rem"}}>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.32rem",color:pal.ink,
        fontWeight:700,marginBottom:"0.35rem"}}>
        Both of those lifts were the same break.
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.16rem",color:pal.ink,
        lineHeight:1.7,marginBottom:"0.7rem"}}>
        Which break you have is never read off the value at a: that value was changed twice
        and the break did not change with it. It is read off the two one-sided limits,{" "}
        <b style={{color:pal.sandT}}>L⁻</b> and <b style={{color:pal.sandT}}>L⁺</b>, the one
        thing neither of those cases touched, and there are only three things a pair of
        one-sided limits can do.
      </div>
      <div style={{display:"flex",flexDirection:"column",gap:"0.45rem"}}>
        {[
          {type:"Removable: a hole",test:"L⁻ = L⁺, finite",col:pal.warm,
           body:<>Which of the two conditions broke is not what you are being asked. As long as
             the limit came through as an honest number, there is something to define f(a) to
             be, and moving that one point repairs the whole function, which is why your two
             cases, different as they looked, end in the same row.</>},
          {type:"Jump: a step",test:"L⁻ ≠ L⁺, both finite",col:pal.sage,
           body:<>Condition 2 gave way, and no redefinition can help: whichever of the two
             values you hand to f(a), the other side still disagrees. You drew this one
             yourself on |x|/x, one slide back, and the gap of 2 refused to close.</>},
          {type:"Infinite: an asymptote",test:"L⁻ or L⁺ = ±∞",col:"#A32D2D",
           body:<>Condition 2 again, and worse: the limit is not a number at all, so there is
             nothing f(a) could be set to that would equal it. This is the one you have not
             drawn.</>,
           sketch:true},
        ].map(({type,test,body,col,sketch},i)=>(
          <motion.div key={type}
            initial={{opacity:0,x:-10}} animate={{opacity:1,x:0}}
            transition={{delay:0.35+i*0.07,duration:0.3}}
            style={{padding:"0.75rem 0.9rem",borderRadius:10,
              border:`1.5px solid ${col}44`,background:dark?`${col}12`:`${col}08`}}>
            <div style={{display:"flex",flexWrap:"wrap",alignItems:"baseline",gap:"0.5rem",
              marginBottom:"0.25rem"}}>
              <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.22rem",
                color:col,fontWeight:700}}>{type}</span>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.02rem",fontWeight:800,
                color:col,background:dark?`${col}1f`:`${col}12`,
                border:`1px solid ${col}55`,borderRadius:8,padding:"0.1rem 0.45rem"}}>{test}</span>
            </div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.16rem",
              color:pal.ink,lineHeight:1.6}}>{body}</div>
            {sketch&&<div style={{marginTop:"0.55rem"}}>
              <AsymptoteSketch col={col} dark={dark}/>
            </div>}
          </motion.div>
        ))}
      </div>
    </motion.div>

    {/* Flavour `prove`: the slide makes a claim, that one equation
        contains all three conditions, and this asks the learner to test it on
        a real function rather than accept it. */}
    {/* The asked-for thing is the last, emphasised line of the prompt,
        rather than trailing off unmarked after the emphasis has gone to
        "x = 1". The bridge hands over from the pen test instead of restating
        what the slide claims. */}
    {/* The tip does not say that which failure you have is read off the
        limit rather than off the value that went missing: that is, word for
        word, the argument the card above makes. The bridge stops describing
        the two ways the equation can break, since the pen test drew both, and
        hands over the job the card has just defined. */}
    {/* The bridge keeps the clause that hands over and spends nothing on
        stage directions, and the tip names what makes the four options hard
        to separate rather than performing the first move of the question,
        naming the shared factor and what cancelling it does, which would be
        the hint's job and the answer's at once. */}
    <MCQ dark={dark} topic="Which side of the equation breaks" accent={pal.sage}
      flavour="prove"
      bridge="Every break so far arrived with a note saying what had been done to it. This one arrives with nothing."
      coachTip="Three of the four options commit you to a particular shape of break, so deciding that continuity fails is only the first half of the answer."
      q={<>Test the equation on{" "}
        <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.5rem",fontWeight:800,color:pal.warmT,
          display:"inline-block",padding:"0 0.15em"}}>f(x) = (x²−1)/(x−1)</span>{" "}
        at x = 1.{" "}
        <b style={{color:pal.sageT}}>Is it continuous there, and if not, which failure is it?</b></>}
      hint={[
        <>Work out the right side first: what is <strong>f(1)</strong>?</>,
        <>Then the left side, using the same move you used two slides ago on a top that factors.</>,
        <>Put the two results side by side and ask what a graph would have to look like to produce that pair.</>,
      ]}
      options={["Yes","No: f(1) is undefined (removable discontinuity)","No: jump discontinuity","No: infinite discontinuity"]}
      correct={1}
      explanation={<>
        <ExFacts dark={dark} accent={pal.sage} items={[
          {term:"f(1)", does:"Does not exist", note:"it is 0/0, so condition 1 fails on its own", color:"#A32D2D"},
          {term:"lim f(x)", does:"Exists, and equals 2", note:"(x+1)(x−1)/(x−1) = x+1", color:pal.sageT},
        ]}/>
        <ExNote dark={dark} accent={pal.warm} label="Which failure that makes it">
          {/* A named failure of continuity is undone by writing one
              number down, and the name says so outright. Without the last two
              sentences "removable" goes back to being a label nobody
              unpacks. */}
          One side exists, the other does not, so the graph has a hole rather than a jump or an asymptote. Define f(1) = 2 and the equation holds. One number, written in by hand, and the discontinuity is gone. Removable means exactly that, and it is the only failure on this slide that lets you get away with it.
        </ExNote>
      </>}
      takeaway={<>A discontinuity where the limit still exists is removable: you can always redefine that one point and repair it.</>}
      onAnswer={v=>{if(v){setAns(true)}}}
    />

    {ok&&(
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
        <SlideVerdict dark={dark}/>
        <LevelBadge dark={dark} label="Continuity: f(a) defined, limit exists, they agree"/>
        <NextUp dark={dark} col={pal.sage}>
          Continuity is what licenses substitution, and factoring rescued you whenever
          substitution refused. The next slide takes a 0/0 with no factor anywhere in it,
          which leaves both of those with nothing to do.
        </NextUp>
        <Next dark={dark} onClick={next}/>
      </motion.div>
    )}
  </>
}

// ── S5: L'Hôpital's rule ──────────────────────────────────────────────────────
function Lim_S5({next, dark}) {
  const pal = P(dark)
  const [ans, setAns] = useState(null)
  const ok = ans
  // State for the "does the rule apply" check below.
  const [formGuess, setFormGuess] = useState(null)

  useEffect(()=>{ return piPresence("exploring",7000) },[])

  return <>
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:"Differentiate top and bottom, separately: it looks like cheating, and it isn't." },
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={pal.sand}>L'Hôpital's Rule</SlideEyebrow>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
        color:pal.ink2,marginBottom:"0.5rem"}}>
        You get 0/0. Everything breaks down. Then someone says:
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.76rem",fontWeight:800,letterSpacing:"-0.015em",
        color:pal.warmT,lineHeight:1.18,marginBottom:"0.7rem"}}>
        "Just differentiate the top and bottom separately."
      </div>
    </motion.div>

    {/* Quick derivative primer, assuming none are known */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.15,duration:0.4}}
      style={{borderRadius:12,overflow:"hidden",marginBottom:"0.9rem",
        border:`1.5px solid ${pal.bdr}`}}>
      <div style={{background:dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.03)",
        padding:"0.6rem 1rem",borderBottom:`1px solid ${pal.bdr}`}}>
        <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.8rem",
          color:pal.ink2,fontWeight:700,textTransform:"uppercase",letterSpacing:"0.07em"}}>
          thirty seconds on derivatives, then the rule
        </span>
      </div>
      <div style={{padding:"0.9rem 1.2rem",fontSize:"1.16rem",color:pal.ink,lineHeight:1.85,
        fontFamily:"'Fraunces',serif"}}>
        The <strong style={{color:pal.warmT}}>derivative f′(x)</strong> measures how fast f(x) is changing at x:
        the slope of the curve at that exact point.
        <br/><br/>
        A few rules you need here:
        <div style={{display:"flex",flexDirection:"column",gap:"0.5rem",marginTop:"0.7rem"}}>
          {[
            ["d/dx (xⁿ) = n·xⁿ⁻¹","e.g. d/dx x² = 2x",pal.warm],
            ["d/dx sin(x) = cos(x)","the slope of sin at any point",pal.sage],
            ["d/dx cos(x) = −sin(x)","cos and sin swap places, with a sign flip",pal.sand],
            ["d/dx (constant) = 0","constants don't change",pal.ink2],
          ].map(([rule,desc,col])=>(
            <div key={rule} style={{display:"flex",gap:"1rem",alignItems:"flex-start",
              padding:"0.55rem 0.9rem",borderRadius:9,
              background:dark?`${col}12`:`${col}08`,
              border:`1.5px solid ${col}33`}}>
              {/* These four ARE the primer: the rule is what the reader has
                  to carry into the worked example two cards down, so it is
                  not set at 0.95rem beside its own 1.16rem gloss, where the
                  formula reads as a footnote to the sentence explaining
                  it. */}
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
                color:col,fontWeight:800,flexShrink:0}}>{rule}</div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.16rem",
                color:pal.ink2,lineHeight:1.5}}>{desc}</div>
            </div>
          ))}
        </div>
        <div style={{marginTop:"0.8rem",fontFamily:"'Fraunces',serif",
          fontSize:"1.16rem",color:pal.ink,lineHeight:1.75}}>
          You do not need to master derivatives today. Knowing that{" "}
          <strong style={{color:pal.warmT}}>f′ is the rate of change of f</strong>{" "}
          is enough to use L'Hôpital.
        </div>
      </div>
    </motion.div>

    {/* This line names both ends, the trick in the headline and the one
        condition the rule turns on. "It works every single time the
        conditions are met" would point back over a whole card to a quotation,
        and the conditions would be ones the reader has not been shown. */}
    <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}} transition={{delay:0.25,duration:0.35}}
      style={{fontFamily:"'Fraunces',serif",fontSize:"1.18rem",
        color:pal.ink,lineHeight:1.7,marginBottom:"0.9rem"}}>
      With that much derivative in hand, the trick in the headline turns out to be a theorem.
      It is exact rather than an approximation, and the whole of it turns on{" "}
      <b style={{color:pal.warmT}}>one condition about the form you started with</b>.
    </motion.div>

    {/* The rule, given full visual weight */}
    <motion.div
      initial={{opacity:0,scale:0.97,y:8}} animate={{opacity:1,scale:1,y:0}}
      transition={{delay:0.15,duration:0.45,type:"spring",stiffness:200}}
      style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",
        boxShadow:dark?"0 6px 32px rgba(200,96,42,0.4)":"0 6px 28px rgba(200,96,42,0.18)"}}>
      <div style={{background:pal.warm,padding:"0.9rem 1.2rem",
        display:"flex",alignItems:"center",gap:"0.8rem"}}>
        <div style={{width:40,height:40,borderRadius:"50%",
          background:"rgba(255,255,255,0.2)",flexShrink:0,
          display:"flex",alignItems:"center",justifyContent:"center",
          fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:"#fff",fontWeight:700}}>★</div>
        <div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.78rem",
            color:"rgba(255,255,255,0.8)",textTransform:"uppercase",letterSpacing:"0.08em"}}>
            L'Hôpital's Rule (1696)
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.16rem",color:"rgba(255,255,255,0.9)"}}>
            {/* The same two facts, arranged so the joke is the
                arrangement. No claim added. */}
            discovered by Johann Bernoulli. Named after a marquis. Two different people
          </div>
        </div>
      </div>
      <div style={{background:dark?"#1e0e04":"#fff8f0",padding:"1.2rem 1.3rem",
        borderBottom:`2px solid ${pal.warm}33`,textAlign:"center"}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.08rem",
          color:pal.ink2,fontWeight:700,letterSpacing:"0.05em",
          textTransform:"uppercase",marginBottom:"0.45rem"}}>
          If lim f/g = 0/0 or ∞/∞
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.4rem",
          color:pal.warmT,fontWeight:800,lineHeight:1.25,letterSpacing:"-0.02em"}}>
          lim f/g = lim <span style={{color:pal.sageT}}>f′/g′</span>
        </div>
      </div>
      <div style={{background:dark?"rgba(200,96,42,0.08)":"rgba(200,96,42,0.04)",
        padding:"0.9rem 1.2rem",border:`1.5px solid ${pal.warm}`,borderTop:"none",
        fontSize:"1.16rem",color:pal.ink,lineHeight:1.85}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.25rem",fontWeight:700,
          color:pal.ink,lineHeight:1.6,marginBottom:"0.6rem"}}>
          Near the point, the ratio is a race between two speeds.
        </div>
        <div style={{display:"flex",flexDirection:"column",gap:"0.45rem"}}>
          {[
            {c:pal.warm, t:"Both f and g are heading to 0, so their ratio depends entirely on how fast each one gets there."},
            {c:pal.sage, t:"The derivative is exactly that speed, so f′/g′ compares the two speeds directly."},
            {c:"#A32D2D", t:"Only valid for 0/0 or ∞/∞. Apply it to any other form and you get wrong answers."},
          ].map(({c,t})=>(
            <div key={t} style={{display:"flex",gap:"0.7rem",alignItems:"flex-start",
              padding:"0.55rem 0.8rem",borderRadius:10,borderLeft:`4px solid ${c}`,
              background:dark?`${c}12`:`${c}08`}}>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.16rem",color:pal.ink,lineHeight:1.65}}>{t}</div>
            </div>
          ))}
        </div>
      </div>
    </motion.div>

    {/* "A race between two speeds" is a good image and still leaves the
        rule looking like magic to accept. The actual argument is two lines
        long and makes the rule inevitable: if f and g both vanish at a and
        are differentiable there, then near a each one is its own tangent
        line, both tangent lines pass through zero at a, and the common factor
        (x-a) cancels, leaving f'(a)/g'(a). Stated for the clean case
        (g'(a) != 0); the general theorem is proved from the mean value
        theorem, a later subject, so this card claims the intuition only. */}
    <KeyIdea dark={dark} col={pal.sage} kicker="Why differentiating both is not cheating"
      reach={<>The moment substitution returns 0/0 or ∞/∞ and no factoring or conjugate is available: transcendental functions mixed with polynomials, like sin x over x or eˣ−1 over x.</>}>
      Zoom far enough into a and every differentiable function <span style={{color:pal.sageT}}>becomes its
      own tangent line</span>.
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
        lineHeight:1.7,fontWeight:400,marginTop:"0.5rem",marginBottom:"0.85rem"}}>
        If f(a) = g(a) = 0, both of those tangent lines pass through zero at a, so near a the
        fraction is a ratio of two straight lines through the same point:
      </div>
      <div style={{textAlign:"center",padding:"0.9rem 0.7rem",borderRadius:12,
        background:dark?`${pal.sage}16`:`${pal.sage}0b`,border:`1.5px solid ${pal.sage}66`}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.55rem",fontWeight:800,
          color:pal.ink,lineHeight:1.5}}>
          f(x)/g(x) ≈ <span style={{color:pal.warmT}}>f′(a)·(x−a)</span> / <span style={{color:pal.sandT}}>g′(a)·(x−a)</span>
        </div>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.4rem",fontWeight:800,
          color:pal.sageT,marginTop:"0.35rem"}}>
          = f′(a) / g′(a)
        </div>
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.16rem",color:pal.ink,
        lineHeight:1.7,fontWeight:400,marginTop:"0.75rem"}}>
        The <b style={{color:pal.warmT}}>(x−a)</b> cancels, exactly as it did in the factoring move,
        and what is left is the ratio of the two slopes. The 0/0 was never a wall: it was the
        shared factor (x−a) hiding in both the top and the bottom.
      </div>
      <div style={{marginTop:"0.75rem",padding:"0.7rem 0.9rem",borderRadius:11,
        border:`2px solid #A32D2D`,background:dark?"rgba(163,45,45,0.14)":"rgba(163,45,45,0.07)"}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.82rem",fontWeight:800,
          letterSpacing:"0.1em",textTransform:"uppercase",color:"#A32D2D",marginBottom:"0.25rem"}}>
          The trap everyone falls into once
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.18rem",color:pal.ink,
          lineHeight:1.65,fontWeight:400}}>
          This is <b style={{color:"#A32D2D"}}>not</b> the quotient rule. You differentiate the top
          and the bottom separately and keep them in a fraction. No product, no subtraction, no g².
        </div>
      </div>
    </KeyIdea>

    {/* Worked example */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3,duration:0.4}}
      style={{borderRadius:12,overflow:"hidden",marginBottom:"0.9rem"}}>
      <div style={{background:dark?"#1a1208":"#fff8ee",padding:"0.6rem 1rem",
        borderBottom:`2px solid ${pal.sand}33`}}>
        <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.82rem",
          color:pal.sandT,fontWeight:700,textTransform:"uppercase",letterSpacing:"0.07em"}}>
          worked example: lim(x→0) sin(x)/x
        </span>
      </div>
      <div style={{background:dark?"#120e04":"#fffcf5",
        padding:"1rem 1.2rem",fontFamily:"'Fraunces',serif",
        fontSize:"1.16rem",color:pal.ink,lineHeight:2.1}}>
        <div style={{display:"flex",flexDirection:"column",gap:"0.35rem",
          paddingLeft:"1rem",borderLeft:`3px solid ${pal.sand}44`}}>
          <div>At x=0: sin(0)/0 = <strong style={{color:"#A32D2D"}}>0/0</strong>, indeterminate. L'Hôpital applies.</div>
          <div>Differentiate top: d/dx sin(x) = <strong style={{color:pal.warmT}}>cos(x)</strong></div>
          <div>Differentiate bottom: d/dx x = <strong style={{color:pal.sageT}}>1</strong></div>
          {/* The answer the whole worked example is for steps UP from the
              1.16rem block around it. At 1.15rem it renders a hair smaller
              than the working above it, the same fault S1's hero paragraph
              avoids. */}
          <div>New limit: lim(x→0) cos(x)/1 = <strong style={{color:pal.sandT,fontSize:"1.6rem"}}>1</strong></div>
        </div>

        {/* Here are the two functions themselves in the window the limit
            actually cares about: sin(x) and x, plotted together near 0. They
            lie on top of each other, which is the answer 1 drawn rather than
            computed. Without it the card above asserts that f'/g' compares
            two speeds with nothing on screen doing any comparing. */}
        {(()=>{
          const W=280, H=118, R=0.9
          const px = v => 14 + ((v+R)/(2*R))*(W-28)
          const py = v => (H-14) - ((v+R)/(2*R))*(H-28)
          const path = f => Array.from({length:61},(_,i)=>{
            const v = -R + (i/60)*(2*R)
            return `${i===0?"M":"L"}${px(v).toFixed(1)},${py(f(v)).toFixed(1)}`
          }).join(" ")
          return <div style={{marginTop:"0.9rem",borderRadius:12,padding:"0.5rem 0.4rem 0.7rem",
            background:dark?"rgba(255,255,255,0.03)":"rgba(0,0,0,0.02)",
            border:`1.5px solid ${pal.sand}44`}}>
            <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{display:"block"}}>
              <line x1={10} y1={py(0)} x2={W-10} y2={py(0)} stroke={dark?"#4a4038":"#c4bfb8"} strokeWidth={1}/>
              <line x1={px(0)} y1={8} x2={px(0)} y2={H-8} stroke={dark?"#4a4038":"#c4bfb8"} strokeWidth={1}/>
              <path d={path(v=>v)} fill="none" stroke={pal.sage} strokeWidth={4} strokeLinecap="round" opacity={0.55}/>
              <path d={path(Math.sin)} fill="none" stroke={pal.warm} strokeWidth={2.4} strokeLinecap="round"/>
              <circle cx={px(0)} cy={py(0)} r={5} fill={dark?"#120e04":"#fffcf5"} stroke={pal.sand} strokeWidth={2.4}/>
              <text x={W-14} y={22} fontSize={14} fontFamily="DM Mono" textAnchor="end"
                fill={pal.sage} fontWeight="bold">y = x</text>
              <text x={W-14} y={40} fontSize={14} fontFamily="DM Mono" textAnchor="end"
                fill={pal.warm} fontWeight="bold">y = sin x</text>
            </svg>
            <div style={{textAlign:"center",fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
              color:pal.ink,lineHeight:1.6,marginTop:"0.3rem"}}>
              This close to 0, the two curves lie on top of each other.
              That overlap <strong style={{color:pal.sandT}}>is</strong> the ratio 1.
            </div>
          </div>
        })()}
      </div>
    </motion.div>

    {/* ── Does the rule even apply? ───────────────────────────────────────
        The rule card carries a red line saying the rule is only valid on 0/0
        or infinity over infinity, and that any other form gives wrong
        answers. Without this the condition is a warning to believe rather
        than a thing anyone has seen misfire. The learner commits first, and
        waving it through means watching it hand back a confidently wrong
        number beside the right one. Nothing else in this module shows a
        technique being wrong, and it is the piece the first move of the
        question below depends on. */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.34,duration:0.4}}
      style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",
        border:`2px solid #A32D2D`,background:dark?"#180d0b":"#fffaf9",
        boxShadow:dark?"0 6px 26px rgba(163,45,45,0.22)":"0 6px 22px rgba(163,45,45,0.14)"}}>
      <div style={{background:"#A32D2D",padding:"0.75rem 1.1rem",
        fontFamily:"'Fraunces',serif",fontSize:"1.32rem",color:"#fff",fontWeight:700}}>
        One where you have to check first
      </div>
      <div style={{padding:"0.95rem 1.1rem 1.1rem"}}>
        <div style={{textAlign:"center",fontFamily:"'DM Mono',monospace",fontSize:"1.7rem",
          fontWeight:800,color:pal.ink,lineHeight:1.35,marginBottom:"0.8rem"}}>
          lim<sub style={{fontSize:"0.55em"}}>x→0</sub> (x+1)/(x+2)
        </div>
        {formGuess===null ? <>
          <ActionPill dark={dark} col="#A32D2D" icon="⚖" axis="y">Decide, then look</ActionPill>
          <div style={{display:"flex",gap:"0.6rem",flexWrap:"wrap"}}>
            {[{lab:"Differentiate top and bottom",v:true},
              {lab:"The rule has no business here",v:false}].map(({lab,v})=>(
              <motion.button key={lab} whileHover={{y:-2}} whileTap={{scale:0.96}}
                onClick={()=>{setFormGuess(v);playSound(v?"wrong":"discover")}}
                style={{flex:"1 1 160px",padding:"0.8rem 0.7rem",borderRadius:12,
                  border:`2px solid ${v?pal.warm:pal.sage}`,
                  background:dark?(v?`${pal.warm}1c`:`${pal.sage}1c`):(v?`${pal.warm}0d`:`${pal.sage}0d`),
                  color:v?pal.warmT:pal.sageT,fontFamily:"'DM Mono',monospace",
                  fontSize:"1.02rem",fontWeight:800,cursor:"pointer"}}>
                {lab}
              </motion.button>
            ))}
          </div>
        </> : (
          <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}>
            <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(200px,1fr))",
              gap:"0.6rem",marginBottom:"0.8rem"}}>
              {[
                {c:"#A32D2D", head:"Run the rule anyway",
                 line:"d/dx(x+1) = 1, d/dx(x+2) = 1", res:"→ 1"},
                {c:pal.sage, head:"Just substitute",
                 line:"(0+1)/(0+2)", res:"→ 1/2"},
              ].map(({c,head,line,res})=>(
                <div key={head} style={{borderRadius:12,padding:"0.75rem 0.85rem",
                  border:`2px solid ${c}`,background:dark?`${c}18`:`${c}0b`}}>
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.82rem",fontWeight:800,
                    letterSpacing:"0.1em",textTransform:"uppercase",color:c,
                    marginBottom:"0.3rem"}}>{head}</div>
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.05rem",
                    color:pal.ink2,lineHeight:1.45}}>{line}</div>
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:"2rem",fontWeight:800,
                    color:c,lineHeight:1.3}}>{res}</div>
                </div>
              ))}
            </div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.22rem",color:pal.ink,
              lineHeight:1.7,marginBottom:"0.7rem"}}>
              {formGuess
                ? <>You waved it through, and it answered <b style={{color:"#A32D2D"}}>1</b> without
                    hesitating. Substitution gives <b style={{color:pal.sageT}}>1/2</b>, and substitution
                    is right.</>
                : <>You held it back, and the two columns show why. Running it returns{" "}
                    <b style={{color:"#A32D2D"}}>1</b>, while the true value is{" "}
                    <b style={{color:pal.sageT}}>1/2</b>.</>}
            </div>
            <div style={{borderRadius:12,padding:"0.8rem 1rem",
              borderLeft:`5px solid ${pal.sand}`,background:dark?`${pal.sand}18`:`${pal.sand}0c`,
              fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.7}}>
              Nothing broke. The rule was never switched on: 1/2 is a perfectly ordinary value, so
              there was no indeterminacy to rescue and the two tangent slopes it compares are
              answering a question nobody asked. Check the form, every time, before the rule.
            </div>
          </motion.div>
        )}
      </div>
    </motion.div>

    {/* Flavour `work`: sin x over x is done for the learner line by line
        just above; this is the same two lines with the trig swapped. */}
    {/* The tip names the trap, which here is a memorised answer belonging
        to a different limit, rather than walking the derivative of the
        numerator and repeating the third hint in substance. The tip is the
        frame, the hint is the move. */}
    {/* The bridge is the clause that hands over, with no narration of the
        slide's own pedagogy before it. */}
    <MCQ dark={dark} topic="Applying the rule" accent={pal.sand}
      flavour="work"
      bridge="This one does qualify, and the two derivatives are yours to take."
      coachTip="Its famous neighbour, the same top over x squared, comes out at one half, and answering from memory rather than from the rule lands you there."
      q={<>Confirm the form, then run the rule on{" "}
        <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.5rem",fontWeight:800,color:pal.warmT,
          display:"inline-block",padding:"0 0.15em"}}>lim<sub style={{fontSize:"0.62em"}}>x→0</sub> (1 − cos x)/x</span>.{" "}
        <b style={{color:pal.sandT}}>What does it come to?</b></>}
      hint={[
        <>Substitute x = 0 into the top and the bottom separately and check the form before you touch the rule at all.</>,
        <>You need exactly two derivatives and both are sitting in the primer just above. Take them one line at a time.</>,
        <>Now substitute x = 0 into the new fraction, which is no longer indeterminate.</>,
      ]}
      options={["0","1","1/2","∞"]}
      correct={0}
      explanation={<>
        <ExSteps dark={dark} accent={pal.sand} steps={[
          <>The form is <strong>0/0</strong>, so the rule applies.</>,
          <>Differentiating top and bottom separately gives <strong>sin(x)/1</strong>, which is no longer indeterminate.</>,
          <>So substitute straight in: sin(0) = <strong>0</strong>.</>,
        ]}/>
        <ExNote dark={dark} accent={pal.sage} label="Why you keep meeting this one">
          This exact limit is what you need to differentiate cos x from first principles.
        </ExNote>
      </>}
      takeaway={<>After one application, always re-check the form. If it is still 0/0 you may apply the rule again; if it is not, just substitute.</>}
      onAnswer={v=>{if(v){setAns(true)}}}
    />

    {ok&&(
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
        <SlideVerdict dark={dark}/>
        <LevelBadge dark={dark} label="L'Hôpital: 0/0 or ∞/∞ → differentiate top and bottom"/>
        <NextUp dark={dark} col={pal.sage}>
          Every tool so far has needed the pieces to behave: a factor to cancel, a root to
          clear, a slope to take. The next slide handles an expression containing a factor
          that has no limit at all, and therefore nothing any of them can grip.
        </NextUp>
        <Next dark={dark} onClick={next}/>
      </motion.div>
    )}
  </>
}

// ── S6: Squeeze theorem ────────────────────────────────────────────────────────
// ── S6 geometry ───────────────────────────────────────────────────────────────
// (1) x·sin(1/x) turns over many times inside a gap of 0.038 near 0, so a
//     sampling of 80 points across [-1.5, 1.5] draws the curve this slide
//     calls "wild" as a near-straight run into the origin, and the picture
//     quietly contradicts the sentence above it. At 420 samples the
//     oscillation fills the cage, which is the thing the squeeze argument has
//     to survive.
//
// (2) These three curves and the shaded cage between them depend on nothing
//     but the frame size, so they live out here and are built once. Inside
//     the component body they would be rebuilt on every pointermove of the
//     drag below: roughly 1,700 point computations and four string joins per
//     frame of a drag, on a phone.
const SQ_W=300, SQ_H=160, SQ_PTS=420
const sqPoints = (fn) => Array.from({length:SQ_PTS},(_,i)=>{
  const x = -1.5 + (i/(SQ_PTS-1))*3
  const y = fn(x)
  return {x: SQ_W/2 + x*(SQ_W/3), y: SQ_H/2 - y*(SQ_H/3)}
}).filter(p=>isFinite(p.y)&&p.y>0&&p.y<SQ_H)
const sqPath = ps => ps.map((p,i)=>`${i===0?"M":"L"}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ")
const SQ_UPPER = sqPoints(x => Math.abs(x))
const SQ_LOWER = sqPoints(x => -Math.abs(x))
const SQ_F     = sqPoints(x => x===0 ? 0 : x*Math.sin(1/x))
const SQ_UPPER_D = SQ_UPPER.length>1 ? sqPath(SQ_UPPER) : null
const SQ_LOWER_D = SQ_LOWER.length>1 ? sqPath(SQ_LOWER) : null
const SQ_F_D     = SQ_F.length>1     ? sqPath(SQ_F)     : null
const SQ_CAGE  = (SQ_UPPER.length>1 && SQ_LOWER.length>1)
  ? `${SQ_UPPER.map(p=>`${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ")} ${SQ_LOWER.slice().reverse().map(p=>`${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ")}`
  : null


function Lim_S6({next, dark}) {
  const pal = P(dark)
  const [ans, setAns] = useState(null)
  const ok = ans
  const [predicted, setPredicted] = useState(null)
  const [dragX, setDragX] = useState(1.3)

  useEffect(()=>{ return piPresence("exploring",7000) },[])

  const W=SQ_W, H=SQ_H

  // Live values driven by the drag control below: the reader moves x.
  const toScreenX = v => W/2 + v*(W/3)
  const toScreenY = v => H/2 - v*(H/3)
  const dragG = Math.abs(dragX)
  const dragH = -Math.abs(dragX)
  const dragF = dragX===0 ? 0 : dragX*Math.sin(1/dragX)
  const nearZero = Math.abs(dragX) < 0.08

  return <>
    {/* Pi's line names where the cage comes from, which is the part
        students actually get stuck on. */}
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:"A cage almost always comes from one bounded factor, and here that factor is the sine." },
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={pal.sand}>The Squeeze Theorem</SlideEyebrow>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
        color:pal.ink2,marginBottom:"0.5rem"}}>
        Some functions wobble so hard near a point that you cannot get a grip on them at all.
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.76rem",fontWeight:800,letterSpacing:"-0.015em",
        color:pal.warmT,lineHeight:1.18,marginBottom:"0.5rem"}}>
        So you corner them instead.
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.16rem",
        color:pal.ink,lineHeight:1.7,marginBottom:"0.9rem"}}>
        Build a cage of two simpler functions around the wild one.
        If the cage closes, the wild function has nowhere left to go.
      </div>
    </motion.div>

    {/* The theorem */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.2,duration:0.4}}
      style={{borderRadius:14,overflow:"hidden",marginBottom:"0.9rem",
        border:`2px solid ${pal.sand}44`}}>
      <div style={{background:dark?"rgba(168,137,62,0.15)":"rgba(168,137,62,0.08)",
        padding:"0.9rem 1.2rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.16rem",
          color:pal.sandT,fontWeight:700,marginBottom:"0.5rem"}}>The Squeeze Theorem</div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.16rem",
          color:pal.ink,lineHeight:1.85}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.75rem",fontWeight:700,
            color:pal.ink,lineHeight:1.4,letterSpacing:"-0.015em",marginBottom:"0.4rem"}}>
            <span style={{color:pal.warmT}}>g(x)</span> ≤ <span style={{color:pal.sandT}}>f(x)</span> ≤ <span style={{color:pal.sageT}}>h(x)</span>
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.65}}>
            near a, with <strong style={{color:pal.sageT}}>lim g = lim h = L</strong>,
            forces <strong style={{color:pal.sandT}}>lim f = L</strong>.
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.16rem",color:pal.ink2,lineHeight:1.7,marginTop:"0.4rem"}}>
            f is trapped between g and h. If the trap closes to L, f has no escape.
          </div>
        </div>
      </div>
    </motion.div>

    {/* Two holes closed here. The theorem stated and never argued reads
        as one more thing to accept; its proof is one sentence long in the
        inequality language this module has been building since S0, and that
        sentence is far more memorable than the statement. And the slide's own
        question asks the reader to squeeze x^2*sin(1/x^2), which needs the
        step "a sine is never outside [-1, 1], so multiplying it by x^2 gives
        a cage of +/-x^2". That step is assumed by the graph and otherwise
        stated nowhere on screen; it is the second half of this card. */}
    <KeyIdea dark={dark} col={pal.sage} kicker="Why the cage argument is airtight"
      reach={<>Whenever the expression contains a factor that wobbles but never grows: sin, cos, or anything you can bound between two numbers. Squeeze is the only one of these tools that copes with a function having no limit of its own.</>}>
      If f is caught between two numbers that are <span style={{color:pal.sageT}}>both within a margin
      of L</span>, then f is within that margin of L too.
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
        lineHeight:1.7,fontWeight:400,marginTop:"0.5rem"}}>
        That is the whole proof. Pick any margin; past some point both g and h are inside it,
        and f has been sitting between them the entire time, so f is inside it too. Notice what
        was never needed: <b style={{color:pal.warmT}}>f itself is never evaluated, factored or
        differentiated</b>. It is pinned by its neighbours.
      </div>
      <div style={{marginTop:"0.95rem",padding:"0.85rem 1rem",borderRadius:12,
        border:`2px solid ${pal.sand}`,background:dark?`${pal.sand}16`:`${pal.sand}0b`}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.84rem",fontWeight:800,
          letterSpacing:"0.1em",textTransform:"uppercase",color:pal.sandT,marginBottom:"0.35rem"}}>
          Where a cage comes from
        </div>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.45rem",fontWeight:800,
          color:pal.ink,lineHeight:1.4,marginBottom:"0.45rem"}}>
          −1 ≤ sin(anything) ≤ 1
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.18rem",color:pal.ink,
          lineHeight:1.7,fontWeight:400}}>
          Multiply that bound by whatever sits in front of the sine and the cage builds itself.
          A factor of <b style={{color:pal.warmT}}>x</b> gives the cage <b style={{color:pal.warmT}}>±|x|</b>,
          a factor of <b style={{color:pal.sageT}}>x²</b> gives <b style={{color:pal.sageT}}>±x²</b>.
          The wild part cannot escape, because a sine has nowhere to escape to.
        </div>
      </div>
    </KeyIdea>

    {/* Visual: x*sin(1/x) squeezed between +/-|x|. The reader predicts
        first, then drags x. */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3,duration:0.4}}
      style={{background:dark?"#1a1510":"#faf7f2",
        border:`2px solid ${pal.warm}44`,borderRadius:16,padding:"1rem",marginBottom:"0.9rem"}}>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.16rem",color:pal.ink,
        marginBottom:"0.8rem",lineHeight:1.7}}>
        f(x) = x·sin(1/x) oscillates wildly near 0, yet it is always between{" "}
        <strong style={{color:pal.warmT}}>−|x|</strong> and <strong style={{color:pal.sageT}}>+|x|</strong>.
      </div>

      {predicted===null ? (
        <div style={{padding:"0.9rem 1rem",borderRadius:12,
          background:dark?"rgba(168,137,62,0.12)":"rgba(168,137,62,0.07)",
          border:`1.5px solid ${pal.sand}55`}}>
          {/* The question the whole slide is gated on sits at the reading
              baseline, not at 1.1rem under a 1.15rem body, and its two
              answers are not 0.92rem inside two halves of a phone row that
              cannot wrap, where "Yes, f(x) -> 0 anyway" comes out on three
              cramped lines at 360px. A commitment the learner is asked to
              make should not be the smallest text near it, and the row is
              allowed to stack, which is what the pen test on S4 does with its
              two calls. */}
          {/* The function is the hero, the asked-for thing is marked, and
              the awkward clause becomes the line under it. Named inside a
              flat run of prose, the one object the reader has to hold in mind
              would be the least visible thing in the question this playground
              is gated on. */}
          <div style={{textAlign:"center",marginBottom:"0.8rem"}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.92rem",fontWeight:800,
              letterSpacing:"0.12em",textTransform:"uppercase",color:pal.sandT,
              marginBottom:"0.35rem"}}>Predict first</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.05rem",fontWeight:700,
              color:pal.ink,letterSpacing:"-0.02em",lineHeight:1.25}}>
              f(x) = <span style={{color:pal.sandT}}>x</span>·sin(1/<span style={{color:pal.sandT}}>x</span>)
            </div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.22rem",color:pal.ink,
              lineHeight:1.65,marginTop:"0.5rem"}}>
              As x shrinks toward 0, does f <b style={{color:pal.sandT}}>settle at 0</b>?
            </div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.16rem",color:pal.ink2,
              lineHeight:1.65,marginTop:"0.3rem"}}>
              And sin(1/x) on its own oscillates forever and settles nowhere.
            </div>
          </div>
          <div style={{display:"flex",gap:"0.6rem",flexWrap:"wrap"}}>
            <motion.button whileHover={{y:-2}} whileTap={{scale:0.96}}
              onClick={()=>setPredicted(true)}
              style={{flex:"1 1 150px",padding:"0.7rem 0.6rem",borderRadius:10,
                border:`2px solid ${pal.sage}`,
                background:"transparent",color:pal.sageT,fontFamily:"'DM Mono',monospace",
                fontWeight:700,fontSize:"1.02rem",cursor:"pointer"}}>
              Yes, f(x) → 0 anyway
            </motion.button>
            <motion.button whileHover={{y:-2}} whileTap={{scale:0.96}}
              onClick={()=>setPredicted(false)}
              style={{flex:"1 1 150px",padding:"0.7rem 0.6rem",borderRadius:10,
                border:`2px solid ${pal.warm}`,
                background:"transparent",color:pal.warmT,fontFamily:"'DM Mono',monospace",
                fontWeight:700,fontSize:"1.02rem",cursor:"pointer"}}>
              No, it keeps wobbling
            </motion.button>
          </div>
        </div>
      ) : (
        <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}>
          {/* The SVG fills the card rather than being capped at 320px
              inside a much wider one, which makes the one visual that shows
              the cage look like an afterthought. The shaded cage region
              itself, upper bound down to lower bound, is drawn too, so the
              metaphor in the text above, building a cage of two simpler
              functions, is something you can SEE closing in rather than two
              dashed lines to compare by eye. */}
          <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{display:"block"}}>
            {/* The cage closes on a number, so the frame carries numbers.
                With +/-0.5 and +/-1 on both axes the gap between +|x| and
                -|x| at a given x is visibly 2|x|, which is the squeeze
                argument drawn; two bare hairlines show none of that. Mapping
                here is x to W/3 px per unit, y to H/3 px per unit. */}
            <Axes ox={W/2} oy={H/2} W={W} H={H} sx={W/3} sy={H/3} dark={dark}/>
            {SQ_CAGE&&<polygon points={SQ_CAGE} fill={pal.sand} opacity={dark?0.14:0.1}/>}
            {SQ_UPPER_D&&<path d={SQ_UPPER_D} fill="none" stroke={pal.sage} strokeWidth={2} strokeDasharray="5,3"/>}
            {SQ_LOWER_D&&<path d={SQ_LOWER_D} fill="none" stroke={pal.warm} strokeWidth={2} strokeDasharray="5,3"/>}
            {SQ_F_D&&<path d={SQ_F_D} fill="none" stroke={pal.sand} strokeWidth={2}/>}
            <circle cx={W/2} cy={H/2} r={7} fill={pal.sand} stroke="#fff" strokeWidth={2}/>
            <text x={W-56} y={22} fontSize={14} fontFamily="DM Mono" fill={pal.sage} fontWeight="bold">+|x|</text>
            <text x={W-56} y={H-8} fontSize={14} fontFamily="DM Mono" fill={pal.warm} fontWeight="bold">−|x|</text>
            <text x={W/2+10} y={H/2-12} fontSize={14} fontFamily="DM Mono" fill={pal.sand} fontWeight="bold">f(x)</text>
            {/* The cage at the x the student is currently dragging to */}
            <line x1={toScreenX(dragX)} y1={toScreenY(dragG)} x2={toScreenX(dragX)} y2={toScreenY(dragH)}
              stroke={pal.ink2} strokeWidth={1.5} strokeDasharray="3,3" opacity={0.6}/>
            <circle cx={toScreenX(dragX)} cy={toScreenY(dragG)} r={5} fill={pal.sage} stroke="#fff" strokeWidth={2}/>
            <circle cx={toScreenX(dragX)} cy={toScreenY(dragH)} r={5} fill={pal.warm} stroke="#fff" strokeWidth={2}/>
            <motion.circle initial={{cx:toScreenX(dragX),cy:toScreenY(dragF)}} cx={toScreenX(dragX)} cy={toScreenY(dragF)} r={8}
              fill={pal.sand} stroke="#fff" strokeWidth={2.5}
              animate={{cx:toScreenX(dragX), cy:toScreenY(dragF)}}
              transition={{type:"spring",stiffness:340,damping:28}}/>
          </svg>

          <div style={{margin:"0.8rem 0 0.2rem"}}>
            {/* The point of the drag, in three chips. */}
            <PlayContract dark={dark} col={pal.sand}
              change={<>how close x sits to 0</>}
              watch={<>the cage width, and f trapped inside it</>}
              proves={<>f is forced to 0 while never settling down itself</>}/>
            <ActionPill dark={dark} col={pal.sand} icon="→" axis="in">Drag x toward 0</ActionPill>
            <NumberDrag dark={dark} value={dragX} onChange={setDragX} min={-1.5} max={1.5} step={0.01}
              color={pal.sand} leftLabel="−1.5" rightLabel="+1.5"/>
          </div>

          {/* What this slide teaches is that the cage width goes to 0, so
              that number is the hero readout, live, with the three trapped
              values under it in the colours of their own curves in the graph
              above. Buried in one small grey monospace line it is something
              the reader is told rather than watches. */}
          <div style={{textAlign:"center",marginTop:"0.7rem",marginBottom:"0.6rem"}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",
              color:pal.ink2,letterSpacing:"0.06em",textTransform:"uppercase",fontWeight:700}}>
              cage width
            </div>
            <motion.div key={(dragG-dragH).toFixed(2)} initial={{scale:1.25}} animate={{scale:1}}
              transition={{type:"spring",stiffness:420,damping:17}}
              style={{fontFamily:"'DM Mono',monospace",fontSize:"2.5rem",fontWeight:800,
                color:nearZero?pal.sageT:pal.sandT,lineHeight:1.15}}>
              {(dragG-dragH).toFixed(2)}
            </motion.div>
          </div>
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:"0.5rem",marginBottom:"0.6rem"}}>
            {[
              {k:"lo", c:pal.warm, lab:"−|x|", v:dragH.toFixed(2)},
              {k:"f",  c:pal.sand, lab:"f(x)", v:dragF.toFixed(2)},
              {k:"hi", c:pal.sage, lab:"+|x|", v:dragG.toFixed(2)},
            ].map(({k,c,lab,v})=>(
              <div key={k} style={{borderRadius:12,padding:"0.5rem 0.3rem",textAlign:"center",
                border:`2px solid ${c}`,background:dark?`${c}14`:`${c}0a`}}>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.02rem",color:pal.ink2}}>{lab}</div>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.45rem",fontWeight:800,color:c}}>{v}</div>
              </div>
            ))}
          </div>

          <div style={{textAlign:"center",fontFamily:"'Fraunces',serif",
            fontSize:"1.18rem",color:pal.sandT,fontWeight:700,lineHeight:1.65}}>
            {!nearZero
              ? <>Keep going. The cage closes on f from both sides at once.</>
              : predicted
                ? <>Exactly as you predicted: the cage is {(dragG-dragH).toFixed(2)} wide and f had nowhere to go but 0.</>
                : <>The cage closed to {(dragG-dragH).toFixed(2)} anyway, so f was trapped down to 0 while still oscillating.</>}
          </div>
        </motion.div>
      )}
    </motion.div>

    {/* Flavour `listen`: the "where a cage comes from" card already said
        what a factor of x squared does to the bound. This checks it came
        back. */}
    {/* The tip names the mode of reasoning, which is the thing that is
        actually strange about squeeze, rather than spelling out the bound on
        the sine and saying the rest is multiplying through, which is hints
        one and two in order with the first step already taken. */}
    <MCQ dark={dark} topic="Building the cage" accent={pal.sand}
      flavour="listen"
      bridge="The card above already told you what a factor of x squared does to the bound on a sine. All that has changed is how fast the sine inside has decided to wobble."
      coachTip="Nothing here can be evaluated at 0, so any claim about it has to be made from outside the function. That is the only mode a squeeze argument works in."
      q={<>A wilder one: the sine now oscillates infinitely fast.{" "}
        <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.5rem",fontWeight:800,color:pal.warmT,
          display:"inline-block",padding:"0 0.15em"}}>lim<sub style={{fontSize:"0.62em"}}>x→0</sub> x²·sin(1/x²)</span>{" "}
        <b style={{color:pal.sandT}}>ends up where?</b></>}
      hint={[
        <>Only one of the two factors can ever be pinned between fixed numbers. Find it, and say what those numbers are.</>,
        <>Then multiply the whole inequality through by the other factor, checking its sign so the inequalities keep their direction.</>,
        <>Now ask the only remaining question: where do both bounds go as x→0?</>,
      ]}
      options={["0","1","∞","undefined"]}
      correct={0}
      explanation={<>
        <ExFormula dark={dark} accent={pal.sand} formula="−x² ≤ x²·sin(1/x²) ≤ x²"
          caption={<>The cage, built because |sin| never exceeds 1. Both walls head to <strong>0</strong> as x→0, so it shuts completely and f has nowhere else to be.</>}/>
        <ExNote dark={dark} accent={pal.warm} label="What you never needed">
          sin(1/x²) itself has no limit at 0 at all, and the argument never needed it to.
        </ExNote>
      </>}
      takeaway={<>Squeeze is the tool for when part of an expression has no limit of its own. Bound it, multiply through, and let the walls do the work.</>}
      onAnswer={v=>{if(v){setAns(true)}}}
    />

    {ok&&(
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
        <SlideVerdict dark={dark}/>
        <LevelBadge dark={dark} label="Squeeze: g ≤ f ≤ h, lim g = lim h = L → lim f = L"/>
        <NextUp dark={dark} col={pal.sage}>
          Squeeze cornered a function by its neighbours at a single point. The next slide asks
          the same question where there is no point to stand on at all, only a direction, and
          the winner turns out to be decided by growth rate rather than by position.
        </NextUp>
        <Next dark={dark} onClick={next}/>
      </motion.div>
    )}
  </>
}

// ── S7: Limits at infinity ─────────────────────────────────────────────────────
function Lim_S7({next, dark}) {
  const pal = P(dark)
  const [x, setX] = useState(5)
  const [ans, setAns] = useState(null)
  const ok = ans

  useEffect(()=>{ return piPresence("exploring",7000) },[])

  // f(x) = (3x²+2x)/(x²-1)
  const fx = (3*x*x + 2*x) / (x*x - 1)

  return <>
    {/* Pi's line is the actual reading instruction for the algebra
        below. */}
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:"Compare the top and bottom degrees before you divide anything: that comparison already knows the answer." },
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={pal.sand}>Limits At Infinity</SlideEyebrow>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
        color:pal.ink2,marginBottom:"0.5rem"}}>
        Not all infinities grow at the same speed.
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.76rem",fontWeight:800,letterSpacing:"-0.015em",
        color:pal.warmT,lineHeight:1.18,marginBottom:"0.5rem"}}>
        The fastest one wins. Every time.
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.16rem",
        color:pal.ink,lineHeight:1.7,marginBottom:"0.9rem"}}>
        When x→∞, smaller terms become noise.
        What matters is which term grows fastest: it drowns everything else out.
      </div>
    </motion.div>

    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.2,duration:0.4}}
      style={{borderRadius:14,overflow:"hidden",marginBottom:"0.9rem",
        boxShadow:dark?"0 4px 24px rgba(0,0,0,0.4)":"0 4px 20px rgba(0,0,0,0.1)"}}>
      <div style={{background:pal.warm,padding:"0.85rem 1.2rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.16rem",color:"#fff",fontWeight:700}}>
          The trick: divide everything by the highest power of x.
        </div>
      </div>
      {/* Four beats (the example, the division, the vanishing, the
          moral), one bordered row each with its stage named in its own
          colour, so the reader can see where the algebra stops and the
          conclusion starts. Five flat lines separated by <br/> show none of
          that. */}
      <div style={{background:dark?"rgba(200,96,42,0.08)":"rgba(200,96,42,0.04)",
        padding:"1rem 1.2rem",border:`1.5px solid ${pal.warm}`,borderTop:"none"}}>
        {[
          {tag:"Start", col:pal.ink2,
            body:<span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",fontWeight:800,color:pal.ink}}>lim(x→∞) (3x²+2x)/(x²−1)</span>},
          {tag:"Divide by x²", col:pal.sage,
            body:<span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",fontWeight:800,color:pal.sageT}}>(3 + 2/x) / (1 − 1/x²)</span>},
          {tag:"Let x grow", col:pal.sand,
            body:<>2/x → 0 and 1/x² → 0, leaving <b style={{color:pal.warmT,fontFamily:"'DM Mono',monospace",fontSize:"1.3rem"}}>3/1 = 3</b></>},
        ].map(({tag,col,body})=>(
          <div key={tag} style={{display:"flex",gap:"0.85rem",alignItems:"baseline",
            padding:"0.55rem 0.8rem",borderRadius:10,borderLeft:`4px solid ${col}`,
            background:dark?`${col}12`:`${col}08`,marginBottom:"0.45rem"}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",fontWeight:800,
              color:col,textTransform:"uppercase",letterSpacing:"0.06em",
              flexShrink:0,minWidth:112}}>{tag}</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.6}}>{body}</div>
          </div>
        ))}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.18rem",color:pal.ink2,
          lineHeight:1.7,marginTop:"0.6rem"}}>
          The lower-order terms (2x, −1) stop mattering.
          Only the <b style={{color:pal.warmT}}>leading terms</b>, the ones that dominate,
          decide the limit.
        </div>
      </div>
    </motion.div>

    {/* Growth hierarchy */}
    <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}} transition={{delay:0.3,duration:0.35}}
      style={{marginBottom:"0.9rem"}}>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.16rem",color:pal.ink,
        fontWeight:700,marginBottom:"0.6rem"}}>
        How fast these grow, slowest first:
      </div>
      <div style={{display:"flex",gap:"0.4rem",flexWrap:"wrap",alignItems:"center"}}>
        {["log x","xⁿ","aˣ","x!"].map((t,i,arr)=>(
          <React.Fragment key={t}>
            <div style={{padding:"0.4rem 0.9rem",borderRadius:9,
              background:dark?`rgba(${i===0?'200,96,42':i===1?'45,90,78':i===2?'168,137,62':'123,94,167'},0.18)`:
                `rgba(${i===0?'200,96,42':i===1?'45,90,78':i===2?'168,137,62':'123,94,167'},0.09)`,
              border:`1.5px solid rgba(${i===0?'200,96,42':i===1?'45,90,78':i===2?'168,137,62':'123,94,167'},0.4)`,
              fontFamily:"'Fraunces',serif",fontSize:"1.16rem",
              color:i===0?pal.warmT:i===1?pal.sageT:i===2?pal.sandT:"#7b5ea7",fontWeight:700}}>
              {t}
            </div>
            {i<arr.length-1&&<span style={{color:pal.ink2,fontSize:"1.2rem",fontWeight:700}}>≪</span>}
          </React.Fragment>
        ))}
      </div>
      {/* All four evaluated at the same modest x = 20, with each bar as
          long as the number has digits, so the gap between the classes is
          something to look at rather than take on trust. "The rightmost one
          always wins" is otherwise a claim with nothing on screen winning
          anything. */}
      <div style={{marginTop:"0.7rem",display:"flex",flexDirection:"column",gap:"0.4rem"}}>
        {[
          {t:"log x", digits:1,  val:"≈ 3",              col:pal.warm},
          {t:"x²",    digits:3,  val:"400",              col:pal.sage},
          {t:"2ˣ",    digits:7,  val:"1 048 576",        col:pal.sand},
          {t:"x!",    digits:19, val:"≈ 2.4 × 10¹⁸",     col:"#7b5ea7"},
        ].map(({t,digits,val,col})=>(
          <div key={t} style={{display:"flex",alignItems:"center",gap:"0.7rem"}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.05rem",fontWeight:800,
              color:col,minWidth:52,flexShrink:0}}>{t}</div>
            <div style={{flex:1,height:16,borderRadius:8,overflow:"hidden",
              background:dark?"rgba(255,255,255,0.05)":"rgba(0,0,0,0.04)"}}>
              <motion.div initial={{width:0}} animate={{width:`${(digits/19)*100}%`}}
                transition={{duration:0.7,ease:"easeOut"}}
                style={{height:"100%",background:col,borderRadius:8}}/>
            </div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.02rem",fontWeight:700,
              color:col,minWidth:118,textAlign:"right",flexShrink:0}}>{val}</div>
          </div>
        ))}
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink2,
        marginTop:"0.5rem",lineHeight:1.65}}>
        {/* Deadpan about an enormous number, and the number is already
            on screen. Stating the ordering the bars have just drawn is the
            one thing the picture does not need said. */}
        All four at the same x = 20, each bar as long as its value has digits. The first needs one
        digit. The last needs nineteen. And 20 is not a large number.
        At a limit to ∞, the rightmost class always wins.
      </div>
    </motion.div>

    {/* S7 playground */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.35,duration:0.4}}
      style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",
        boxShadow:dark?"0 4px 24px rgba(0,0,0,0.4)":"0 4px 20px rgba(0,0,0,0.1)"}}>

      {/* Header with slider */}
      <div style={{background:pal.warm,padding:"0.9rem 1.2rem"}}>
        <div style={{textAlign:"center",marginBottom:"0.35rem"}}>
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.1rem",
            color:"rgba(255,255,255,0.85)",fontWeight:700}}>x = </span>
          <motion.span key={x} initial={{scale:1.25}} animate={{scale:1}}
            transition={{type:"spring",stiffness:420,damping:17}}
            style={{display:"inline-block",fontFamily:"'DM Mono',monospace",
              fontSize:"2.1rem",fontWeight:800,color:"#fff"}}>{x}</motion.span>
        </div>
        <div style={{display:"flex",justifyContent:"center",marginBottom:"0.5rem"}}>
          <div style={{display:"inline-flex",alignItems:"center",gap:"0.45rem",
            fontFamily:"'DM Mono',monospace",fontSize:"0.92rem",fontWeight:800,
            letterSpacing:"0.08em",textTransform:"uppercase",color:"#fff",
            background:"rgba(255,255,255,0.18)",border:"1.5px solid rgba(255,255,255,0.55)",
            borderRadius:20,padding:"0.32rem 0.85rem"}}>
            <motion.span animate={{x:[0,5,0]}} transition={{duration:1.5,repeat:Infinity,ease:"easeInOut"}}
              style={{display:"inline-block"}}>→</motion.span>
            Push x toward 200
          </div>
        </div>
        {/* The track starts past the pole. This fraction has its vertical
            asymptote at x = 1, since x^2 - 1 = 0 there, so a drag starting at
            1 prints "Infinity" as the result, "Infinity" as the distance to
            the limit, and a paragraph explaining that Infinity "is not yet
            3". The slide is about a limit at infinity and has no business
            visiting the pole. */}
        <NumberDrag dark={dark} value={x} onChange={setX} min={2} max={200} step={1}
          color={pal.warm} inverted leftLabel="2" rightLabel="200"/>
      </div>
      {/* What pushing x is for. */}
      <div style={{background:dark?"#1a1208":"#fff8ee",padding:"0.8rem 1rem 0.2rem"}}>
        <PlayContract dark={dark} col={pal.warm}
          change={<>how large x gets</>}
          watch={<>the two coloured terms fading out of the fraction</>}
          proves={<>only the leading terms survive, and 3 is what is left</>}/>
      </div>

      {/* The formula, with live substitution */}
      <div style={{background:dark?"#1a1208":"#fff8ee",
        padding:"1.2rem 1.4rem",borderBottom:`2px solid ${pal.warm}33`}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.16rem",
          color:pal.ink2,marginBottom:"0.5rem"}}>Divide top and bottom by x² = {x*x}:</div>

        {/* Fraction display */}
        <div style={{display:"flex",alignItems:"center",gap:"1rem",flexWrap:"wrap"}}>
          {/* Before */}
          <div style={{textAlign:"center"}}>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
              color:pal.ink,fontWeight:700,borderBottom:`2px solid ${pal.ink}`,
              paddingBottom:"0.3rem",marginBottom:"0.3rem"}}>
              3x² + 2x
            </div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
              color:pal.ink,fontWeight:700}}>x² − 1</div>
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",color:pal.ink2}}>=</div>
          {/* After */}
          <div style={{textAlign:"center"}}>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
              color:pal.ink,fontWeight:700,borderBottom:`2px solid ${pal.ink}`,
              paddingBottom:"0.3rem",marginBottom:"0.3rem"}}>
              <span style={{color:pal.warmT}}>3</span>
              {" + "}
              <span style={{color:pal.sageT,
                opacity:Math.max(0.1, Math.min(1, 4/x))}}>
                2/{x}
              </span>
            </div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
              color:pal.ink,fontWeight:700}}>
              <span>1 − </span>
              <span style={{color:pal.sandT,
                opacity:Math.max(0.05, Math.min(1, 8/(x*x)))}}>
                1/{x*x}
              </span>
            </div>
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",color:pal.ink2}}>=</div>
          {/* Result */}
          <motion.div key={fx.toFixed(3)} initial={{scale:1.2}} animate={{scale:1}}
            transition={{type:"spring",stiffness:420,damping:17}}
            style={{fontFamily:"'DM Mono',monospace",fontSize:"2.3rem",
              color:pal.warmT,fontWeight:800}}>{fx.toFixed(3)}</motion.div>
        </div>

        {/* The slide's whole promise is that this fraction approaches 3,
            so the distance to 3 lives here and keeps recomputing while the
            reader drags, instead of being announced once at the end. */}
        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:"0.6rem",marginTop:"0.9rem"}}>
          <LiveStat dark={dark} col={pal.sage} label="2/x" value={(2/x).toFixed(3)} sub="dying"/>
          <LiveStat dark={dark} col={pal.sand} label="1/x²" value={(1/(x*x)).toFixed(4)} sub="dying faster"/>
          <LiveStat dark={dark} col={pal.warm} label={<>|f(x) − 3|</>} value={Math.abs(fx-3).toFixed(3)} sub="distance to the limit"/>
        </div>
      </div>

      {/* What's happening */}
      <div style={{background:dark?"rgba(200,96,42,0.08)":"rgba(200,96,42,0.04)",
        padding:"1rem 1.2rem",border:`1.5px solid ${pal.warm}`,borderTop:"none"}}>
        <motion.div key={x<10?"a":x<50?"b":x<120?"c":"d"}
          initial={{opacity:0,y:4}} animate={{opacity:1,y:0}}>
          {x < 10 ? (
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.16rem",
              color:pal.ink,lineHeight:1.8}}>
              <strong style={{color:pal.sageT}}>2/{x}</strong> and <strong style={{color:pal.sandT}}>1/{x*x}</strong> are still large enough to matter.
              The result is <strong style={{color:pal.warmT}}>{fx.toFixed(3)}</strong>, not yet 3.
            </div>
          ) : x < 50 ? (
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.16rem",
              color:pal.ink,lineHeight:1.8}}>
              <strong style={{color:pal.sageT}}>2/{x} = {(2/x).toFixed(3)}</strong> is fading out of the formula above.
              Result: <strong style={{color:pal.warmT}}>{fx.toFixed(4)}</strong>.
            </div>
          ) : x < 120 ? (
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.16rem",
              color:pal.ink,lineHeight:1.8}}>
              The coloured terms are nearly invisible now.
              The fraction is collapsing to{" "}
              <strong style={{color:pal.warmT}}>3 / 1</strong>.
            </div>
          ) : (
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.16rem",
              color:pal.ink,lineHeight:1.8}}>
              The extra terms have <strong style={{color:pal.sageT}}>vanished</strong>.
              What's left is <strong style={{color:pal.warmT,fontSize:"1.3rem"}}>3/1 = 3</strong>: the limit.
            </div>
          )}
        </motion.div>
      </div>
    </motion.div>


    {/* The question below is a rational limit at infinity, and the recap
        after the answer names the rule that solves it, the ratio of leading
        coefficients when the degrees match. The slide only ever shows one
        worked division, so that rule has to be taught before it is used.
        Rather than three separate cases to memorise, this card gives the one
        reframing they all come from: throw away everything except the leading
        terms, and the surviving power of x decides the outcome on its own.
        The three cases below are that one line, read three ways. */}
    <KeyIdea dark={dark} col={pal.sage} kicker="The whole rule, in one line"
      reach={<>Any ratio of polynomials heading to infinity. You can answer it by looking, without dividing anything, and the division is then just the written justification.</>}>
      At infinity only the leading terms are left, so the entire question is{" "}
      <span style={{color:pal.sageT}}>what x<sup>p−q</sup> does</span>.
      <div style={{textAlign:"center",padding:"0.9rem 0.7rem",borderRadius:12,marginTop:"0.6rem",
        background:dark?`${pal.sage}16`:`${pal.sage}0b`,border:`1.5px solid ${pal.sage}66`}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.5rem",fontWeight:800,
          color:pal.ink,lineHeight:1.5}}>
          (<span style={{color:pal.warmT}}>a</span>x<sup>p</sup> + …) / (<span style={{color:pal.sandT}}>b</span>x<sup>q</sup> + …)
          {"  →  "}
          (<span style={{color:pal.warmT}}>a</span>/<span style={{color:pal.sandT}}>b</span>)·x<sup>p−q</sup>
        </div>
      </div>
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(178px,1fr))",
        gap:"0.5rem",marginTop:"0.7rem"}}>
        {[
          {c:pal.warm, head:"p < q", res:"0", body:<>a negative power of x, which dies. The bottom outgrows the top.</>},
          {c:pal.sage, head:"p = q", res:"a / b", body:<>x⁰ = 1, so only the leading coefficients are left.</>},
          {c:"#7b5ea7", head:"p > q", res:"±∞", body:<>a positive power of x, which explodes. No finite limit.</>},
        ].map(({c,head,res,body})=>(
          <div key={head} style={{borderRadius:12,padding:"0.7rem 0.8rem",
            border:`2px solid ${c}`,background:dark?`${c}14`:`${c}09`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",fontWeight:800,
              letterSpacing:"0.06em",color:c}}>{head}</div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.65rem",fontWeight:800,
              color:c,lineHeight:1.25,margin:"0.1rem 0 0.25rem"}}>{res}</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.12rem",color:pal.ink,lineHeight:1.55}}>{body}</div>
          </div>
        ))}
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.16rem",color:pal.ink2,
        lineHeight:1.7,fontWeight:400,marginTop:"0.7rem"}}>
        The example above is the middle case: p = q = 2, a = 3, b = 1, so the answer had to be 3
        before any dividing happened.
      </div>
    </KeyIdea>

    {/* Flavour `trap`: the three wrong options are the answers to the
        other two cases and to the wrong coefficient, so none of them looks
        out of place until the case is settled. */}
    {/* The tip names the trap rather than throwing away the -2x and the 7
        on the reader's behalf, which is hint one word for word and the only
        step the question contains. */}
    <MCQ dark={dark} topic="Comparing degrees" accent={pal.sage}
      flavour="trap"
      bridge="Three cases were laid out on the card, and which one a ratio falls into is settled by its two degrees. The dividing-through you watched only ever confirmed what those degrees had already decided."
      coachTip="You are meant to answer this one by eye, so the risk is not arithmetic. It is deciding too quickly which term on each line is the one that counts."
      q={<>Answer it by looking, not by dividing.{" "}
        <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.45rem",fontWeight:800,color:pal.warmT,
          display:"inline-block",padding:"0 0.15em"}}>lim<sub style={{fontSize:"0.62em"}}>x→∞</sub> (5x³ − 2x)/(x³ + 7)</span>{" "}
        <b style={{color:pal.sageT}}>settles at what?</b></>}
      hint={[
        <>Find p and q by reading only the highest power on each line and ignoring every other term.</>,
        <>Compare those two powers and decide which of the three cases you have landed in.</>,
        <>Only once the case is settled should you look at anything else on the two lines.</>,
      ]}
      options={["5","−2","0","∞"]}
      correct={0}
      explanation={<ExSteps dark={dark} accent={pal.sage} steps={[
        <>Both degrees are <strong>3</strong>, so this is the equal case and the answer is the ratio of leading coefficients, <strong>5/1 = 5</strong>.</>,
        <>Writing it out confirms it: dividing through by x³ gives (5 − 2/x²)/(1 + 7/x³), and both small terms die.</>,
      ]}/>}
      takeaway={<>For a ratio of polynomials at infinity, compare the degrees first. The two leading coefficients only matter once the degrees turn out equal.</>}
      onAnswer={v=>{if(v){setAns(true)}}}
    />

    {ok&&(
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
        <SlideVerdict dark={dark}/>
        <LevelBadge dark={dark} label="lim(x→∞) rational: ratio of leading coefficients"/>
        <NextUp dark={dark} col={pal.sage}>
          Eight slides have now rested on one unexamined word: approaches. The last slide is
          the sentence that finally says what it means, and it contains no equation about f
          at all, only inequalities.
        </NextUp>
        <Next dark={dark} onClick={next}/>
      </motion.div>
    )}
  </>
}

// ── S8: The formal ε-δ definition ─────────────────────────────────────────────
function Lim_S8({next, dark, onGoToPractice}) {
  const pal = P(dark)
  const [epsilon, setEpsilon] = useState(0.5)
  const [ans, setAns] = useState(null)
  const ok = ans
  // The learner offers a δ and has it tested, rather than having one computed
  // as `delta = epsilon` and drawn the instant ε moves. A playground where
  // you push a control and the picture answers has no sceptic in it, and the
  // test here is the definition itself.
  const [userDelta, setUserDelta] = useState(1.1)
  const [tested, setTested] = useState(false)
  const delta = userDelta
  // The worst x the offered window allows is its own edge, and for f(x) = x+2
  // the output gap there is exactly the input gap.
  const worstGap = userDelta
  const holds = worstGap <= epsilon + 1e-9

  useEffect(()=>{ return piPresence("exploring",7000) },[])

  return <>
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:"Name any tolerance you like. Finding the window that answers it is the part that is actually work." },
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={pal.sand}>The Formal Definition</SlideEyebrow>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
        color:pal.ink2,marginBottom:"0.5rem"}}>
        For 200 years, mathematicians used limits without defining them.
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.76rem",fontWeight:800,letterSpacing:"-0.015em",
        color:pal.warmT,lineHeight:1.18,marginBottom:"0.7rem"}}>
        Weierstrass finally made it airtight.
      </div>
    </motion.div>

    {/* Build epsilon and delta from scratch, with no symbols yet */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.18,duration:0.4}}
      style={{borderRadius:14,overflow:"hidden",marginBottom:"0.9rem",
        boxShadow:dark?"0 4px 20px rgba(0,0,0,0.3)":"0 4px 16px rgba(0,0,0,0.08)"}}>
      <div style={{background:dark?"#1c1006":"#fff8ee",padding:"0.7rem 1.1rem",
        borderBottom:`1px solid ${pal.sand}33`}}>
        <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.8rem",
          color:pal.sandT,fontWeight:700,textTransform:"uppercase",letterSpacing:"0.07em"}}>
          What "arbitrarily close" actually means
        </span>
      </div>
      {/* This is literally a conversation, so it is drawn as one:
          challenges on one side in the epsilon colour, responses on the other
          in the delta colour. Eight flat lines of dialogue separated by <br/>
          is uniform texture, and it buries the one thing this slide is for.
          Every sentence is preserved, and the roles are visible before a word
          is read. */}
      <div style={{background:dark?"#140e04":"#fffcf5",padding:"1rem 1.2rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
          lineHeight:1.6,fontWeight:700,marginBottom:"0.85rem"}}>
          Say I claim: as x approaches 2, f(x) approaches 4. You're skeptical.
        </div>
        <div style={{display:"flex",flexDirection:"column",gap:"0.5rem"}}>
          {[
            {who:"You demand", c:"#A32D2D", side:"left",
              t:<>"Prove f(x) stays <b style={{color:"#A32D2D"}}>within 0.1</b> of 4."</>},
            {who:"I answer", c:pal.sage, side:"right",
              t:<>"Keep x <b style={{color:pal.sageT}}>within 0.1</b> of 2, and it does." ✓</>},
            {who:"You push", c:"#A32D2D", side:"left",
              t:<>"Then <b style={{color:"#A32D2D"}}>within 0.001</b> of 4."</>},
            {who:"I answer", c:pal.sage, side:"right",
              t:<>I find a tighter window. ✓ You push harder again. I always find a window.</>},
          ].map(({who,c,side,t},i)=>(
            <motion.div key={i} initial={{opacity:0,x:side==="left"?-12:12}} animate={{opacity:1,x:0}}
              transition={{delay:0.25+i*0.12,type:"spring",stiffness:260}}
              style={{display:"flex",justifyContent:side==="left"?"flex-start":"flex-end"}}>
              <div style={{maxWidth:"86%",borderRadius:13,padding:"0.7rem 0.95rem",
                border:`2px solid ${c}`,background:dark?`${c}18`:`${c}0b`,
                borderBottomLeftRadius:side==="left"?4:13,
                borderBottomRightRadius:side==="left"?13:4}}>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.8rem",fontWeight:800,
                  letterSpacing:"0.1em",textTransform:"uppercase",color:c,marginBottom:"0.2rem"}}>{who}</div>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.6}}>{t}</div>
              </div>
            </motion.div>
          ))}
        </div>
        <div style={{marginTop:"0.95rem",padding:"0.85rem 1rem",borderRadius:12,
          borderLeft:`5px solid ${pal.warm}`,background:dark?`${pal.warm}18`:`${pal.warm}0c`}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.42rem",fontWeight:700,
            color:pal.ink,lineHeight:1.5}}>
            If I can answer <span style={{color:pal.warmT}}>ANY</span> tolerance you name,
            however small, the limit is real.
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.17rem",color:pal.ink2,
            lineHeight:1.7,marginTop:"0.5rem"}}>
            Mathematicians named your tolerance <b style={{color:"#A32D2D"}}>ε (epsilon)</b>{" "}
            and my window <b style={{color:pal.sageT}}>δ (delta)</b>.
            Two Greek letters for "output margin" and "input window." Nothing more than that.
          </div>
        </div>
      </div>
    </motion.div>

    <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}} transition={{delay:0.3,duration:0.35}}
      style={{fontFamily:"'Fraunces',serif",fontSize:"1.16rem",
        color:pal.ink,lineHeight:1.7,marginBottom:"0.9rem"}}>
      That conversation is the definition. Here it is in symbols:
    </motion.div>

    {/* The definition */}
    <motion.div
      initial={{opacity:0,scale:0.97,y:8}} animate={{opacity:1,scale:1,y:0}}
      transition={{delay:0.15,duration:0.45,type:"spring",stiffness:200}}
      style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",
        boxShadow:dark?"0 6px 32px rgba(168,137,62,0.35)":"0 6px 28px rgba(168,137,62,0.15)"}}>
      <div style={{background:pal.sand,padding:"0.9rem 1.2rem",
        display:"flex",alignItems:"center",gap:"0.8rem"}}>
        <div style={{width:40,height:40,borderRadius:"50%",
          background:"rgba(255,255,255,0.2)",flexShrink:0,
          display:"flex",alignItems:"center",justifyContent:"center",
          fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:"#fff",fontWeight:700}}>★</div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.16rem",color:"#fff",fontWeight:700}}>
          The ε-δ Definition (Weierstrass, 1850s)
        </div>
      </div>
      {/* This is the object the entire module has been building toward,
          so it is not set in body text at 1.16rem separated by <br/>s with
          the implication marked only by a <strong>. The quantifier line keeps
          its wording; the implication is lifted to hero size in the two
          colours the bands in the playground below already wear. */}
      <div style={{background:dark?"#1a1208":"#fff8ee",
        padding:"1.1rem 1.3rem",borderBottom:`2px solid ${pal.sand}33`}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink2,
          lineHeight:1.7,marginBottom:"0.5rem"}}>
          lim(x→a) f(x) = L means:
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.34rem",color:pal.ink,
          fontWeight:700,lineHeight:1.6,marginBottom:"0.7rem"}}>
          For every <span style={{color:"#A32D2D"}}>ε &gt; 0</span>{" "}
          there exists <span style={{color:pal.sageT}}>δ &gt; 0</span> such that:
        </div>
        <div style={{textAlign:"center",fontFamily:"'Fraunces',serif",
          fontSize:"clamp(1.35rem, 5.6vw, 2.25rem)",fontWeight:800,letterSpacing:"-0.015em",
          color:pal.ink,lineHeight:1.35}}>
          if 0 &lt; |x−a| &lt; <span style={{color:pal.sageT}}>δ</span>{" "}
          then |f(x)−L| &lt; <span style={{color:"#A32D2D"}}>ε</span>
        </div>
      </div>
      {/* "In plain English" carries four beats: the promise, what
          epsilon is, what delta is, and the conclusion. Every sentence is
          kept, split into a lead line, one card per letter in that letter's
          own colour (the same red and sage as the bands in the playground
          below, so a reader can match card to band without reading either),
          and the conclusion on its own. */}
      <div style={{background:dark?"rgba(168,137,62,0.08)":"rgba(168,137,62,0.04)",
        padding:"0.95rem 1.2rem",border:`1.5px solid ${pal.sand}`,borderTop:"none"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.28rem",color:pal.ink,
          fontWeight:700,lineHeight:1.6,marginBottom:"0.7rem"}}>
          However tight a tolerance <span style={{color:"#A32D2D"}}>ε</span> you demand on the
          output, I can always find a window <span style={{color:pal.sageT}}>δ</span> around the
          input that keeps the output within ε.
        </div>
        <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(196px,1fr))",gap:"0.5rem"}}>
          {[
            {c:"#A32D2D", sym:"ε", role:"the challenge", quote:"get within this of L."},
            {c:pal.sage,  sym:"δ", role:"the response",  quote:"stay within this of a."},
          ].map(({c,sym,role,quote})=>(
            <div key={sym} style={{borderRadius:12,padding:"0.7rem 0.85rem",
              border:`2px solid ${c}`,background:dark?`${c}16`:`${c}0a`}}>
              <div style={{display:"flex",alignItems:"baseline",gap:"0.5rem",marginBottom:"0.2rem"}}>
                <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.9rem",
                  fontWeight:800,color:c,lineHeight:1.1}}>{sym}</span>
                <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.16rem",
                  fontWeight:700,color:c}}>is {role}</span>
              </div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.16rem",color:pal.ink,
                lineHeight:1.55}}>"{quote}"</div>
            </div>
          ))}
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
          lineHeight:1.7,marginTop:"0.7rem"}}>
          If a response always exists, the limit is <b style={{color:pal.sandT}}>L</b>.
        </div>
      </div>
    </motion.div>

    {/* The definition's single most important feature is the ORDER of the
        two quantifiers, and printing it and immediately softening it into "in
        plain English" leaves that invisible. Every intuitive limit argument
        in the eight slides before this one is hand-waving precisely because
        it has no order; this is what replaces the hand-waving with a proof
        obligation. It is also where the module's opening claim lands: the
        definition contains no equation about f at a, only three
        inequalities. */}
    <KeyIdea dark={dark} col={pal.warm} kicker="The part that makes it rigorous"
      reach={<>When an argument about approaching needs to be defended rather than believed: proving a limit, disproving one, or explaining why a plausible-looking claim about infinity is false.</>}>
      <span style={{color:pal.warmT}}>δ is chosen after ε, and is allowed to depend on it.</span>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
        lineHeight:1.7,fontWeight:400,marginTop:"0.5rem"}}>
        Reverse those two and the statement becomes something else entirely, and a false one.
        "For every ε there is a δ" is a promise you can keep forever, because you get to see the
        demand before you answer it. That single ordering is the difference between a proof and
        a feeling.
      </div>
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(210px,1fr))",
        gap:"0.5rem",marginTop:"0.9rem"}}>
        {[
          {c:pal.sand, head:"Not one equation in sight",
            body:<>Three inequalities and nothing else: <span style={{fontFamily:"'DM Mono',monospace",fontWeight:700,color:pal.sandT}}>ε &gt; 0</span>, <span style={{fontFamily:"'DM Mono',monospace",fontWeight:700,color:pal.sandT}}>0 &lt; |x−a| &lt; δ</span>, <span style={{fontFamily:"'DM Mono',monospace",fontWeight:700,color:pal.sandT}}>|f(x)−L| &lt; ε</span>. "Approaches" never could have been an equation.</>},
          {c:pal.sage, head:"The 0 < in front is doing work",
            body:<>It excludes x = a itself, which is why f(a) has been irrelevant on every slide since the first one. The definition was built to ignore it.</>},
        ].map(({c,head,body})=>(
          <div key={head} style={{borderRadius:12,padding:"0.72rem 0.85rem",
            border:`2px solid ${c}`,background:dark?`${c}14`:`${c}09`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",fontWeight:800,
              letterSpacing:"0.06em",textTransform:"uppercase",color:c,marginBottom:"0.3rem"}}>{head}</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.14rem",color:pal.ink,lineHeight:1.6}}>{body}</div>
          </div>
        ))}
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.16rem",color:pal.ink2,
        lineHeight:1.7,fontWeight:400,marginTop:"0.75rem"}}>
        Below you play both parts: you set the demand, then you have to answer it yourself.
        The widest δ that survives depends entirely on f. For f(x) = x+2 the output gap |f(x)−4|
        is literally the input gap |x−2|; for f(x) = 3x the outputs move three times as fast and
        the honest answer would be <b style={{color:pal.sageT}}>δ = ε/3</b>.
        Finding that number for a given f is the work.
      </div>
    </KeyIdea>

    {/* epsilon-delta playground: an SVG graph showing the windows */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3,duration:0.4}}
      style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",
        boxShadow:dark?"0 4px 24px rgba(0,0,0,0.4)":"0 4px 20px rgba(0,0,0,0.1)"}}>

      <div style={{background:pal.sand,padding:"0.85rem 1.2rem",textAlign:"center"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:"#fff",fontWeight:700}}>
          You name ε. Then you have to answer it.
        </div>
      </div>

      {(()=>{
        const W=300, H=220
        // f(x) = x+2, limit at x=2 is L=4
        const a=2, L=4
        // Map: x in [0,4] → screen, y in [2,6] → screen
        const sx = v => 40 + (v/4)*(W-50)
        const sy = v => H-30 - ((v-2)/4)*(H-50)
        // `delta` is the learner's offer, read from the component above
        // rather than recomputed from ε here.

        return <div>
          <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{display:"block"}}>
            {/* epsilon band: horizontal, red, around L=4 on the Y axis */}
            <rect x={40} y={sy(L+epsilon)} width={W-50}
              height={sy(L-epsilon)-sy(L+epsilon)}
              fill="#A32D2D" opacity={0.12}/>
            {/* delta band: vertical, sage, around a=2 on the X axis */}
            <rect x={sx(a-delta)} y={20}
              width={sx(a+delta)-sx(a-delta)}
              height={H-50}
              fill={pal.sage} opacity={0.14}/>

            {/* Axes */}
            <line x1={40} y1={sy(2)} x2={W-10} y2={sy(2)}
              stroke={dark?"#5a4a38":"#9a8a78"} strokeWidth={1.5}/>
            <line x1={40} y1={20} x2={40} y2={H-30}
              stroke={dark?"#5a4a38":"#9a8a78"} strokeWidth={1.5}/>
            {/* Axis labels */}
            <text x={W-8} y={sy(2)+15} fontSize={13} fontFamily="DM Mono"
              fill={dark?"#8a7a68":"#7a6f60"} textAnchor="end" fontWeight="bold">x</text>
            <text x={44} y={16} fontSize={13} fontFamily="DM Mono"
              fill={dark?"#8a7a68":"#7a6f60"} fontWeight="bold">f(x)</text>

            {/* Tick marks */}
            {[1,2,3,4].map(v=>(
              <g key={v}>
                <line x1={sx(v)} y1={sy(2)-4} x2={sx(v)} y2={sy(2)+4}
                  stroke={dark?"#5a4a38":"#9a8a78"} strokeWidth={1}/>
                <text x={sx(v)} y={sy(2)+17} fontSize={12} fontFamily="DM Mono"
                  fill={v===2?"#A32D2D":dark?"#8a7a68":"#7a6f60"} textAnchor="middle"
                  fontWeight={v===2?700:600}>{v}</text>
              </g>
            ))}
            {[3,4,5].map(v=>(
              <g key={v}>
                <line x1={36} y1={sy(v)} x2={44} y2={sy(v)}
                  stroke={dark?"#5a4a38":"#9a8a78"} strokeWidth={1}/>
                <text x={32} y={sy(v)+4} fontSize={12} fontFamily="DM Mono"
                  fill={v===4?"#A32D2D":dark?"#8a7a68":"#7a6f60"} textAnchor="end"
                  fontWeight={v===4?700:600}>{v}</text>
              </g>
            ))}

            {/* f(x) = x+2 line */}
            <line x1={sx(0.5)} y1={sy(2.5)} x2={sx(3.8)} y2={sy(5.8)}
              stroke={pal.warm} strokeWidth={2.5}/>
            <text x={sx(3.2)} y={sy(5.5)-9} fontSize={14} fontFamily="Fraunces,serif"
              fill={pal.warm} fontWeight={700}>f(x)=x+2</text>

            {/* ε boundary lines */}
            <line x1={40} y1={sy(L+epsilon)} x2={W-10} y2={sy(L+epsilon)}
              stroke="#A32D2D" strokeWidth={1.5} strokeDasharray="5,3"/>
            <line x1={40} y1={sy(L-epsilon)} x2={W-10} y2={sy(L-epsilon)}
              stroke="#A32D2D" strokeWidth={1.5} strokeDasharray="5,3"/>

            {/* δ boundary lines */}
            <line x1={sx(a-delta)} y1={20} x2={sx(a-delta)} y2={H-30}
              stroke={pal.sage} strokeWidth={1.5} strokeDasharray="5,3"/>
            <line x1={sx(a+delta)} y1={20} x2={sx(a+delta)} y2={H-30}
              stroke={pal.sage} strokeWidth={1.5} strokeDasharray="5,3"/>

            {/* epsilon arrow and label on the LEFT, showing output height */}
            <line x1={26} y1={sy(L+epsilon)} x2={26} y2={sy(L-epsilon)}
              stroke="#A32D2D" strokeWidth={2}/>
            <polygon points={`26,${sy(L+epsilon)} 22,${sy(L+epsilon)+8} 30,${sy(L+epsilon)+8}`}
              fill="#A32D2D"/>
            <polygon points={`26,${sy(L-epsilon)} 22,${sy(L-epsilon)-8} 30,${sy(L-epsilon)-8}`}
              fill="#A32D2D"/>
            <text x={19} y={sy(L)} fontSize={17} fontFamily="DM Mono"
              fill="#A32D2D" fontWeight={700} textAnchor="middle"
              dominantBaseline="middle">ε</text>

            {/* delta arrow and label on the BOTTOM, showing input width */}
            <line x1={sx(a-delta)} y1={H-16} x2={sx(a+delta)} y2={H-16}
              stroke={pal.sage} strokeWidth={2}/>
            <polygon points={`${sx(a-delta)},${H-16} ${sx(a-delta)+8},${H-20} ${sx(a-delta)+8},${H-12}`}
              fill={pal.sage}/>
            <polygon points={`${sx(a+delta)},${H-16} ${sx(a+delta)-8},${H-20} ${sx(a+delta)-8},${H-12}`}
              fill={pal.sage}/>
            <text x={sx(a)} y={H-3} fontSize={17} fontFamily="DM Mono"
              fill={pal.sage} fontWeight={700} textAnchor="middle">δ</text>

            {/* Callout: ε = how far f(x) can stray from 4 */}
            {/* This box hangs under the LOWER epsilon line, which moves the
                opposite way as epsilon grows, and it is capped just above the
                x axis, so as the band widens it can neither leave the frame
                nor climb into the corner above. */}
            {(()=>{
              const ey = Math.min(sy(L-epsilon)+6, H-68)
              return <>
                <rect x={W-104} y={ey} width={100} height={36} rx={6}
                  fill={dark?"rgba(163,45,45,0.9)":"rgba(255,240,240,0.97)"}
                  stroke="#A32D2D" strokeWidth={1.2}/>
                <text x={W-54} y={ey+14} fontSize={12} fontFamily="Fraunces,serif"
                  fill={dark?"#fff":"#A32D2D"} textAnchor="middle" fontWeight="bold">how close</text>
                <text x={W-54} y={ey+27} fontSize={12} fontFamily="Fraunces,serif"
                  fill={dark?"#fff":"#A32D2D"} textAnchor="middle" fontWeight="bold">f(x) must be to 4</text>
              </>
            })()}

            {/* No "how close x must be to 2" box sits in this corner. It
                would say in two lines what the delta arrow below, the delta
                readout under the graph and the definition card above all
                already say, and leaving the corner clear keeps it for the
                decisive point of the picture, the witness drawn below. */}

            {/* Limit point */}
            <circle cx={sx(a)} cy={sy(L)} r={7}
              fill={pal.sand} stroke="#fff" strokeWidth={2.5}/>
            <text x={sx(a)+12} y={sy(L)-9} fontSize={14} fontFamily="Fraunces,serif"
              fill={pal.sand} fontWeight={700}>limit (2, 4)</text>

            {/* The witness. The worst x the offered window lets through is
                its own right-hand edge, so that is the only point the claim
                has to survive. Inside the red band the offered delta answers
                this epsilon; above it, the red stub is exactly how far that
                window let f escape. */}
            {tested && (<>
              {!holds && (
                <line x1={sx(a+delta)} y1={sy(L+epsilon)} x2={sx(a+delta)} y2={sy(L+delta)}
                  stroke="#A32D2D" strokeWidth={3.5} strokeLinecap="round"/>
              )}
              <motion.circle cx={sx(a+delta)} cy={sy(L+delta)} r={7.5}
                fill={holds?pal.sage:"#A32D2D"} stroke="#fff" strokeWidth={2.5}
                initial={{opacity:0}} animate={{opacity:1}} transition={{duration:0.3}}/>
            </>)}
          </svg>
          {/* Slider */}
          <div style={{padding:"0.8rem 1.2rem",borderTop:`1px solid ${pal.bdr}`}}>
            {/* Both parts of the argument belong to the reader, so what
                this proves is not "a delta turns up" but "one exists for
                every epsilon, and finding it is work". */}
            <PlayContract dark={dark} col="#A32D2D"
              change={<>ε first, then the δ you offer against it</>}
              watch={<>the dot sitting on the edge of your own window</>}
              proves={<>a δ exists for every ε you can name, however small</>}/>
            <ActionPill dark={dark} col="#A32D2D" icon="→" axis="in">Demand, then answer</ActionPill>
            <div style={{display:"flex",alignItems:"center",gap:"0.8rem",marginBottom:"0.55rem"}}>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.15rem",
                color:"#A32D2D",fontWeight:800,width:32,flexShrink:0}}>ε =</span>
              <div style={{flex:1}}>
                <NumberDrag dark={dark} value={epsilon}
                  onChange={v=>{setEpsilon(v);setTested(false)}}
                  min={0.05} max={1.5} step={0.05} color="#A32D2D"/>
              </div>
            </div>
            <div style={{display:"flex",alignItems:"center",gap:"0.8rem",marginBottom:"0.7rem"}}>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.15rem",
                color:pal.sageT,fontWeight:800,width:32,flexShrink:0}}>δ =</span>
              <div style={{flex:1}}>
                <NumberDrag dark={dark} value={userDelta}
                  onChange={v=>{setUserDelta(v);setTested(false)}}
                  min={0.05} max={1.5} step={0.05} color={pal.sage}/>
              </div>
            </div>
            {/* Both quantities sit side by side in the colours of their
                own bands. */}
            <div style={{display:"grid",gridTemplateColumns:"1fr auto 1fr",gap:"0.6rem",
              alignItems:"center",marginBottom:"0.7rem"}}>
              <LiveStat dark={dark} col="#A32D2D" label="ε you demand"
                value={epsilon.toFixed(2)} sub="red band, on the output"/>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.6rem",color:pal.ink2}}>→</div>
              <LiveStat dark={dark} col={pal.sage} label="δ you offer"
                value={userDelta.toFixed(2)} sub="sage band, on the input"/>
            </div>
            {!tested ? (
              <motion.button whileHover={{y:-2}} whileTap={{scale:0.97}}
                onClick={()=>{setTested(true);playSound(holds?"discover":"wrong")}}
                style={{width:"100%",padding:"0.8rem",borderRadius:12,border:"none",
                  background:pal.sand,color:"#fff",fontFamily:"'DM Mono',monospace",
                  fontSize:"1rem",fontWeight:800,letterSpacing:"0.04em",cursor:"pointer",
                  boxShadow:`0 5px 18px ${pal.sand}44`}}>
                Test my δ against that ε →
              </motion.button>
            ) : (
              <motion.div initial={{opacity:0,y:5}} animate={{opacity:1,y:0}}
                style={{borderRadius:12,padding:"0.85rem 1rem",
                  border:`2px solid ${holds?pal.sage:"#A32D2D"}`,
                  background:holds?(dark?"rgba(45,90,78,0.16)":"rgba(45,90,78,0.07)")
                    :(dark?"rgba(163,45,45,0.16)":"rgba(163,45,45,0.07)")}}>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.82rem",fontWeight:800,
                  letterSpacing:"0.12em",textTransform:"uppercase",
                  color:holds?pal.sageT:"#A32D2D",marginBottom:"0.35rem"}}>
                  {holds?"Your δ holds":"Your δ leaks"}
                </div>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
                  lineHeight:1.7}}>
                  {holds
                    ? <>The edge of your window sits at x ={" "}
                        <b style={{fontFamily:"'DM Mono',monospace",color:pal.sageT}}>{(2+userDelta).toFixed(2)}</b>,
                        where f is <b style={{fontFamily:"'DM Mono',monospace",color:pal.sageT}}>{(4+userDelta).toFixed(2)}</b>:
                        a distance of {userDelta.toFixed(2)} from 4, inside the {epsilon.toFixed(2)} you demanded.
                        Everything nearer than the edge is closer still, so one point settled the lot.</>
                    : <>The edge of your window sits at x ={" "}
                        <b style={{fontFamily:"'DM Mono',monospace",color:"#A32D2D"}}>{(2+userDelta).toFixed(2)}</b>,
                        where f is <b style={{fontFamily:"'DM Mono',monospace",color:"#A32D2D"}}>{(4+userDelta).toFixed(2)}</b>:
                        a distance of {userDelta.toFixed(2)} from 4, and you only allowed {epsilon.toFixed(2)}.
                        The red stub above the band is the overshoot. Narrow δ until it is gone.</>}
                </div>
                {holds && (
                  <div style={{marginTop:"0.5rem",fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
                    color:pal.ink2,lineHeight:1.65}}>
                    Now tighten ε and find a new δ. You will not run out of them, and not running
                    out is the entire content of the definition.
                  </div>
                )}
              </motion.div>
            )}
          </div>
        </div>
      })()}
    </motion.div>


    {/* Flavour `last`: the final question of the module, on the
        definition every earlier slide has been leaning on. */}
    <MCQ dark={dark} topic="Which side ε lives on" accent="#A32D2D"
      flavour="last"
      bridge="Every round ran in the same order: the sceptic sets the demand, then the prover finds something that meets it. Which letter takes which role is the whole of it."
      coachTip="Both letters are small positive distances, and no part of either symbol tells you which axis it lives on."
      q={<>In{" "}
        <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.35rem",fontWeight:800,color:pal.ink,
          display:"inline-block",padding:"0 0.15em"}}>
          for every <span style={{color:"#A32D2D"}}>ε</span> &gt; 0 there exists <span style={{color:pal.sageT}}>δ</span> &gt; 0 such that…
        </span>{" "}
        <b style={{color:"#A32D2D"}}>what is ε measuring?</b></>}
      hint={[
        <>One of the two letters lives on the vertical axis and one on the horizontal. Look at which band was red in the picture.</>,
        <>Then find ε in the written statement and read what sits beside it inside the bars.</>,
      ]}
      options={["How close x must be to a","How close f(x) must be to L","The limit itself","The derivative at a"]}
      correct={1}
      explanation={<>
        <ExFacts dark={dark} accent={"#A32D2D"} items={[
          {term:"ε", does:"The output tolerance", note:"it appears only in |f(x) − L| < ε, and both f(x) and L are outputs", color:"#A32D2D"},
          {term:"δ", does:"The input control", note:"how close x must stay to a in order to deliver that", color:pal.sageT},
        ]}/>
        <ExNote dark={dark} accent={pal.sand} label="Who speaks first">
          The sceptic names ε, the prover answers with δ, never the other way round.
        </ExNote>
      </>}
      takeaway={<>ε is the demand and δ is the response. Whenever you lose track, ask which of the two you would be allowed to choose first.</>}
      onAnswer={v=>{if(v){setAns(true)}}}
    />

    {ok&&(
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
        <SlideVerdict dark={dark}/>
        <LevelBadge dark={dark} label="ε-δ: for every ε>0 there exists δ>0 such that..."/>
        <NextUp dark={dark} col={pal.sage}>
          Nothing is left to define. Practice is where the four moves stop being things you
          have read about: you get the symptom and nothing else, and you have to pick the
          rewrite yourself.
        </NextUp>
        <motion.button onClick={()=>onGoToPractice?.()}
          whileHover={{y:-2}} whileTap={{scale:0.97}}
          style={{display:"block",width:"100%",padding:"0.95rem",background:pal.warm,border:"none",
            borderRadius:12,color:"#fff",fontSize:"1.05rem",fontWeight:700,cursor:"pointer",
            boxShadow:`0 6px 24px ${pal.warm}44`}}>
          Go to Practice →
        </motion.button>
      </motion.div>
    )}
  </>
}





// ── No module-local practice mode ────────────────────────────────────────────
// This module has no `PracticeMode` and no `view==="practice"` render branch.
// `view` is seeded from the `mode` prop, so it can hold "practice", but
// Module.jsx mounts every chapter as <ModuleComponent mode="learn"> and no
// branch here renders a practice view, so such a mount falls through to the
// learn render. Entering practice by either
// route lands in PracticeSession.
//
// It would not be inert either. It would hold its own question bank, its own
// scoring and its own coach lines, all free to drift away from the real
// practice engine without anyone being able to see the drift, and a pass over
// its questions would be spent editing rows no learner could ever be shown.
// The only practice in this project is the one that actually runs.


function buildSlides(dark){
  const pal=P(dark)
  return[
    {accent:pal.warm,content:({next,dark})=><Lim_S0 next={next} dark={dark}/>},
    {accent:pal.warm,content:({next,dark})=><Lim_S1 next={next} dark={dark}/>},
    {accent:pal.sage,content:({next,dark})=><Lim_S2 next={next} dark={dark}/>},
    {accent:pal.warm,content:({next,dark})=><Lim_S3 next={next} dark={dark}/>},
    {accent:pal.sage,content:({next,dark})=><Lim_S4 next={next} dark={dark}/>},
    {accent:pal.sand,content:({next,dark})=><Lim_S5 next={next} dark={dark}/>},
    {accent:pal.warm,content:({next,dark})=><Lim_S6 next={next} dark={dark}/>},
    {accent:pal.sage,content:({next,dark})=><Lim_S7 next={next} dark={dark}/>},
    {accent:pal.sand,content:({next,dark,onGoToPractice})=><Lim_S8 next={next} dark={dark} onGoToPractice={onGoToPractice}/>},
  ]
}

export default function LimitsModule({sent,mode,darkMode,onComplete,onGoToPractice,startSlide,onSlideChange}){
  // Re-entering the chapter starts the slide tallies from nothing.
  useEffect(()=>{ resetTally() },[])
  const pal=P(darkMode)
  // `sent` is set when the reader was aimed at a specific slide from outside
  // the chapter, by the beliefs panel's "Take it apart", which knows exactly
  // which slide dismantles the belief. Module has already skipped its own
  // Learn/Practice intro for such a visit, so this component must not open
  // its OWN landing page offering the same two choices again: being sent
  // somewhere and then asked where you want to go is not a deep link.
  const[view,setView]=useState(mode==="practice"?"practice":(sent?"learn":"landing"))
  const[slide,setSlide]=useState(startSlide||0)
  // Giving the visible slide's whole subtree a `key={slide}` inside
  // AnimatePresence makes React unmount it completely on leaving and build a
  // brand new one, with fresh useState everywhere, on coming back, so
  // Previous returns a slide with every answered question and every drag
  // reset. `visited` tracks every slide index reached in this Learn session,
  // and the render below keeps each visited slide mounted from then on,
  // merely hidden with CSS `display`, so its internal state, answered
  // questions, drag positions, revealed hints, sits there untouched until the
  // reader comes back to it. A slide never reached stays unmounted, so
  // nothing narrates or plays a sound ahead of the reader.
  const[visited,setVisited]=useState(()=>new Set([startSlide||0]))
  // Extending `visited` only from goNext leaves every other way of arriving
  // at a slide, Previous or resuming a saved session at an index nobody
  // walked to in THIS session, pointing at an index the render guard below
  // still counts as unvisited, and the page comes back empty with only the
  // header on it. Tracking the current slide here covers every route in,
  // including ones added later, instead of patching each navigation callback.
  useEffect(()=>{ setVisited(v=>v.has(slide)?v:new Set(v).add(slide)) },[slide])
  const slides=buildSlides(darkMode)
  useEffect(()=>{ if(view==="landing"||view==="practice")return; onSlideChange?.(slide, slides.length) },[slide, view])
  useEffect(()=>{ piSilence(); stopSpeaking() },[])
  function goNext(){
    if(slide===slides.length-1){onComplete?.();return}
    stopSpeaking()
    const nextSlide=Math.min(slide+1,slides.length-1)
    setSlide(nextSlide)
    setVisited(v=>v.has(nextSlide)?v:new Set(v).add(nextSlide))
    setTimeout(()=>{window.scrollTo({top:0,behavior:"smooth"});document.documentElement.scrollTo({top:0,behavior:"smooth"});document.body.scrollTo({top:0,behavior:"smooth"})},80)
  }
  function goToPractice(){onComplete?.();onGoToPractice?.()}
  // Three constraints on the landing card.
  // (1) The Practice button routes to the shared practice engine through
  //     `onGoToPractice`, so its copy describes THAT session and not a
  //     module-local one: fourteen questions, three lives, two hints, and no
  //     clock anywhere.
  // (2) The four application tiles are auto-fit at 150px, not
  //     `repeat(4,1fr)`. Locked to four columns, each one is a 75px column at
  //     phone width holding a 0.8rem label, so "Market behaviour near
  //     extremes" breaks into four stacked fragments, well under the 1.15rem
  //     body baseline for text that is not a caption. auto-fit gives two
  //     columns on a phone and the same four from 720px up.
  // (3) The two big buttons are auto-fit at 240px, not "1fr 1fr". Locked,
  //     they are two 128px columns of 0.9rem prose on a phone. auto-fit
  //     stacks them below about 500px and leaves the desktop pair alone.
  if(view==="landing")return<motion.div initial={{opacity:0,y:16}} animate={{opacity:1,y:0}} style={{maxWidth:720,margin:"0 auto",padding:"1rem"}}><div style={{display:"flex",alignItems:"center",gap:"1.2rem",flexWrap:"wrap",marginBottom:"1.3rem",paddingTop:"0.6rem"}}><div style={{fontFamily:"'Fraunces',serif",fontSize:"2.6rem",fontWeight:500}}><span style={{color:pal.ink}}>lim</span><span style={{color:pal.sandT}}> x→a</span><span style={{color:pal.ink}}> </span><span style={{color:pal.warmT}}>f(x)</span></div><svg width="150" height="70" viewBox="0 0 150 70" style={{flexShrink:0,opacity:0.6}}><motion.path d="M 8 55 Q 75 -8 108 34" fill="none" stroke={pal.sage} strokeWidth={3} strokeLinecap="round" strokeDasharray="1 0" initial={{pathLength:0,opacity:0}} animate={{pathLength:1,opacity:1}} transition={{duration:1,ease:"easeInOut",delay:0.2}}/><motion.path d="M 142 8 Q 118 30 110 33" fill="none" stroke={pal.sage} strokeWidth={3} strokeLinecap="round" initial={{pathLength:0,opacity:0}} animate={{pathLength:1,opacity:1}} transition={{duration:0.6,ease:"easeInOut",delay:1.1}}/><motion.circle cx="109" cy="34" r="5" fill={pal.warm} initial={{opacity:0,scale:0.4}} animate={{opacity:1,scale:1}} transition={{delay:1.6,duration:0.4}}/><line x1="109" y1="0" x2="109" y2="62" stroke={pal.bdr} strokeWidth={1} strokeDasharray="3 3"/></svg></div><h1 style={{fontFamily:"'Fraunces',serif",fontSize:"2.2rem",fontWeight:400,color:pal.ink,marginBottom:"0.5rem"}}>The mathematics of approaching.</h1><p style={{fontSize:"1.15rem",color:pal.ink2,lineHeight:1.85,marginBottom:"1.6rem",maxWidth:560}}>What does it actually mean to get infinitely close? Limits are the precise language for approach, continuity and instantaneous change, and the rest of calculus is built on top of them.</p><div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(150px,1fr))",gap:"0.6rem",marginBottom:"2rem"}}>{[{icon:"📸",label:"Instantaneous speed"},{icon:"🌡️",label:"Continuity in nature"},{icon:"💹",label:"Market behaviour near extremes"},{icon:"🔬",label:"Physics at the very small/large"}].map((app,i)=><motion.div key={app.label} initial={{opacity:0,y:10}} animate={{opacity:1,y:0}} transition={{delay:0.5+i*0.08}} style={{background:pal.card,border:`1px solid ${pal.bdr}`,borderRadius:12,padding:"0.7rem 0.4rem",textAlign:"center"}}><div style={{fontSize:"1.4rem",marginBottom:"0.25rem"}}>{app.icon}</div><div style={{fontSize:"1rem",color:pal.ink2,lineHeight:1.35}}>{app.label}</div></motion.div>)}</div>{/* The one strip on this screen that knows who is arriving. */}
      <ChapterVoice n={7} dark={darkMode} style={{marginBottom:"1.8rem"}}
        first={<>A limit is not where a function arrives. It is <b style={{color:pal.ink}}>where it is clearly heading</b>, and keeping those two apart is the reason the whole of calculus holds together.</>}/>

      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(240px,1fr))",gap:"1rem"}}>{[{key:"learn",icon:"📖",label:"Learn",accent:pal.warm,desc:"Limit concept, four techniques, one-sided limits, continuity, L'Hôpital, squeeze, infinity, ε-δ."},{key:"practice",icon:"⚡",label:"Practice",accent:pal.sage,desc:"Fourteen questions, three lives, two hints. No clock anywhere, because rushing a limit is how you get it wrong."}].map(({key,icon,label,desc,accent})=><motion.button key={key} whileHover={{y:-3,boxShadow:`0 12px 32px ${accent}33`}} whileTap={{scale:0.97}} onClick={()=>{if(key==="learn"){setView("learn")}else onGoToPractice?.()}} style={{background:pal.card,border:`2px solid ${pal.bdr}`,borderTop:`4px solid ${accent}`,borderRadius:16,padding:"1.5rem 1.2rem",cursor:"pointer",textAlign:"left"}}><div style={{fontSize:"1.9rem",marginBottom:"0.5rem"}}>{icon}</div><div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,marginBottom:"0.4rem"}}>{label}</div><div style={{fontSize:"1.05rem",color:pal.ink2,lineHeight:1.6}}>{desc}</div></motion.button>)}</div></motion.div>
  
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
  return<div><div style={{display:"flex",alignItems:"center",gap:"1rem",maxWidth:720,margin:"0 auto",marginBottom:"1rem"}}><motion.button whileHover={{scale:1.03,x:-2}} whileTap={{scale:0.96}} onClick={goPrevOrExit} style={{background:`${pal.warm}14`,border:`1.5px solid ${pal.warm}50`,borderRadius:10,padding:"0.5rem 1rem",color:pal.warmT,fontSize:"0.74rem",fontWeight:600,fontFamily:"'DM Mono',monospace",letterSpacing:"0.08em",textTransform:"uppercase",cursor:"pointer",minHeight:40,display:"flex",alignItems:"center",gap:"0.4rem",boxShadow:`0 2px 8px ${pal.warm}14`}}><span aria-hidden="true">←</span> Previous</motion.button><div style={{flex:1,height:1,background:`linear-gradient(90deg,transparent,${pal.bdr},transparent)`}}/><div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",color:pal.ink2,flexShrink:0}}>{slide+1} / {slides.length}</div></div><div style={{position:"relative",maxWidth:720,margin:"0 auto"}}>{slides.map((s,i)=>{
    if(!visited.has(i) && i!==slide) return null
    // The slide card's horizontal padding is fluid, floored at 1rem and still
    // 2.4rem from 853px up, rather than a flat 2.4rem. This container has no
    // padding of its own, so a flat 2.4rem spends 77px of a 360px phone,
    // better than a fifth of the screen, on whitespace and hands every slide
    // a 283px column. That single number is behind most of what goes wrong at
    // phone width: the MCQ option grid asks for tracks of at least 255px and
    // would have 240px to put them in, so the options are clipped by the
    // arena's own overflow:hidden, and a 340-wide viewBox drawn into 283px
    // renders its 11.5px axis labels at 9.6px. Fluid padding leaves the
    // desktop card unchanged and grows the phone column to 328px.
    return <div key={i} style={{display:i===slide?"block":"none"}}>
      <motion.div
        initial={{opacity:0,y:24,scale:0.98}}
        animate={{opacity:1,y:0,scale:1}}
        transition={{duration:0.32,ease:[0.25,0.46,0.45,0.94]}}
        style={{background:pal.card,border:`1px solid ${pal.bdr}`,borderTop:`3px solid ${s.accent}`,borderRadius:18,padding:"clamp(1.2rem,4.2vw,2.2rem) clamp(1rem,4.5vw,2.4rem)",boxShadow:darkMode?"0 8px 48px rgba(0,0,0,0.5)":"0 8px 48px rgba(0,0,0,0.08)"}}>
        <SlideScope id={"m7s"+i}>{s.content({next:goNext,onGoToPractice:goToPractice,onComplete,dark:darkMode})}</SlideScope>
      </motion.div>
    </div>
  })}</div></div>
}
