import { useState, useEffect, useRef, cloneElement, createContext, useContext } from "react"
import { motion, AnimatePresence } from "framer-motion"
import { coachSay, piPresence, piSilence } from "../CoachOverlay"
import { stopSpeaking, CoachRead } from "../Coach"
import { CoachGuide } from "../CoachCompanion"
import Coach from "../Coach"
import ChapterVoice from "../ChapterVoice"
import AskBlock from "../AskBlock"

const P=(dark)=>({ink:dark?"#e8e0d4":"#1a1814",ink2:dark?"#9e9080":"#4a4540",bg2:dark?"#181510":"#f2ede4",bdr:dark?"#2a2620":"#ddd5c8",card:dark?"#1a1714":"#ffffff",warm:dark?"#d4703a":"#c8602a", warmT:dark?"#d4703a":"#b3541f",sage:dark?"#4a8070":"#2d5a4e", sageT:dark?"#569182":"#2d5a4e",sand:dark?"#b89848":"#a8893e", sandT:dark?"#b89848":"#7f6626"})


// Every slide opens with the same eyebrow above its own heading: a short
// coloured tick in a flex row, then a tracked uppercase label. Only the
// eyebrow is shared, because each slide sizes its heading inline at the call
// site.
const SlideEyebrow=({children,dark,color,center})=>{
  const pal=P(dark)
  const col=color||pal.warm
  return <div style={{display:"flex",alignItems:"center",gap:"0.55rem",marginBottom:"0.7rem",
    justifyContent:center?"center":"flex-start"}}>
    <div style={{width:"20px",height:"3px",borderRadius:"2px",background:col,flexShrink:0}}/>
    <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.91rem",fontWeight:800,
      color:col,textTransform:"uppercase",letterSpacing:"0.15em"}}>{children}</div>
  </div>
}



// One AudioContext, created on first use and reused. Browsers cap the number
// of live contexts (Chrome allows about six), and this module fires a sound
// on every option pick, hand probe and candidate tap, so a context per sound
// passes the cap: the constructor throws, the try/catch swallows it, and the
// module goes silent for the rest of the session with nothing in the
// console.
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
  // One oscillator per event type, shaped by an exponential gain ramp.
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

// A deferred setState that keeps no handle can fire into a tree that is
// already gone, because the whole module unmounts on navigation: the
// callback then warns, keeps its entire closure alive for the length of the
// delay, and writes to a dead component. `later` is setTimeout with the
// handle kept and cleared on unmount, and every deferred setState in this
// module routes through it.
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

// ── Coach-in-box standard (propagated from QuadraticModule.jsx) ─────────────
// Anti-repeat picker for coach lines that fire from repeatable
// interactions. The call site passes a local useRef holding the last variant
// shown there, so the same sentence never lands twice in a row at that
// site.
function randomVariant(arr, ref) {
  if (!arr || arr.length === 0) return ""
  if (arr.length === 1) return arr[0]
  let idx = Math.floor(Math.random() * arr.length)
  if (idx === ref.current) idx = (idx + 1) % arr.length
  ref.current = idx
  return arr[idx]
}

// Correct-answer lines. They fire from many different questions across the
// module, so none of them can name a number or a concept; each reacts to the
// shape of what just happened (a pattern spotted, a rule earned by hand, a
// guess replaced by proof) rather than praising in the abstract.
const CORRECT_LINES = [
  "There it is. You found the pattern instead of me handing it over.",
  "Exactly. You did not need the formula, the reasoning got there first.",
  "Right, and that one sticks, because you worked it out rather than memorised it.",
  "Got it in one. You are seeing the structure before I point at it.",
  "Correct, and it holds well past this one example.",
  "Yes, and not by luck. Walk back through why and it works every time.",
  "Nailed it. The algebra was hiding in plain sight and you caught it.",
]

// Wrong-answer lines, also reused across many questions and therefore kept
// concept-agnostic. Each points at a concrete next move, such as re-checking
// the arithmetic, testing a value or rereading the setup, rather than a bare
// try again.
const POLY_WRONG_LINES = [
  "Not that one. Usually a step of arithmetic slipped, not the whole idea.",
  "Right instinct, wrong box. Put an actual number in and see what it says.",
  "No. That is the trap this one is built around, so go again with fresh eyes.",
  "Not this one, no penalty. Read the setup again and see what it is asking.",
  "Off by a step, not by a mile. Trace it once more.",
  "Not it, but testing ideas is the right move. Try another.",
]

// A challenge declares what KIND of moment it is, so two questions in a row
// do not look identical: the flavour supplies the banner's icon, its label
// and the style of its underline. There is no pool of generic pre-question
// teases. A challenge either carries a `bridge` written for that question or
// the coach says nothing at all.
const CHALLENGE_FLAVOURS = {
  work:    { icon:"🛠",  label:"Put it to work",          rule:"solid"  },
  quick:   { icon:"⚡",  label:"Quick one",               rule:"dotted" },
  trap:    { icon:"🪤",  label:"Mind the trap",           rule:"dashed" },
  predict: { icon:"🔮",  label:"Call it before you look", rule:"solid"  },
  listen:  { icon:"👂",  label:"Were you listening?",     rule:"dotted" },
  prove:   { icon:"🧾",  label:"Prove it",                rule:"double" },
  last:    { icon:"🏁",  label:"Last one on this",        rule:"solid"  },
}

// Every discrete question in the Learn slides is a bespoke inline block,
// with no single shared MCQ component, so the banner is the shared piece: an
// icon, the flavour's label, the per-question `topic` as a small filled pill
// beside them, and the flavour's own rule as the underline above the prompt.
// `flavour` defaults to "work", so a call site that passes none still
// renders.
function ChallengeBanner({ dark, topic="Check the idea", accent, flavour="work" }) {
  const pal = P(dark)
  const col = accent || pal.sand
  const FLAV = CHALLENGE_FLAVOURS[flavour] || CHALLENGE_FLAVOURS.work
  return (
    <div style={{marginBottom:"0.9rem"}}>
      <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",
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
            letterSpacing:"0.06em",textTransform:"uppercase",color:dark?"#0b0a08":"#fff",
            background:col,padding:"0.22rem 0.6rem",borderRadius:20}}>{topic}</span>
        )}
      </div>
      {FLAV.rule === "solid"
        ? <div style={{height:3,width:"100%",borderRadius:2,
            background:`linear-gradient(90deg, ${col}, ${col}00)`}}/>
        : <div style={{height:0,width:"100%",
            borderTop:`${FLAV.rule==="double"?4:3}px ${FLAV.rule} ${col}`,opacity:0.7}}/>}
    </div>
  )
}

// The hand-over from the lesson to the test sits ABOVE the question, because
// it is about what has just been read rather than about a question not yet
// reached. It keeps the portrait and the voice, and it is sized at 58 rather
// than 76 so it does not dominate the block it introduces. One line, written
// for this question only, and gone once an answer lands.
function CoachBridge({ dark, bridge, answered }) {
  if (answered || !bridge) return null
  return (
    <div style={{display:"flex",alignItems:"center",gap:"0.5rem",marginBottom:"0.75rem"}}>
      <Coach mood="challenge" message={bridge} size={58} showBubble autoSpeak speakOnVisible
        dark={dark}/>
    </div>
  )
}


// Every question in the Learn slides is a bespoke inline block, and all of
// them open with the same trio in the same order: the hand-over, the banner,
// the prompt. The trio lives here so the bridge and the flavour land
// identically everywhere instead of being copy-pasted per slide and
// drifting. `question` is the prompt node itself, kept at the call site so
// each slide keeps its own wording and colours. A `QPrompt` node is cloned
// with `coachTip` and `answered`, so the read of the question renders inside
// the question card, under the ask; the three questions that are bare
// headings rather than cards get no read at all.
function ChallengeIntro({ dark, accent, topic, flavour="work", bridge, coachTip, answered, question }) {
  const col = accent || P(dark).warm
  const carded = question && question.type === QPrompt
  return (<>
    <CoachBridge dark={dark} bridge={bridge} answered={answered}/>
    <ChallengeBanner dark={dark} topic={topic} accent={accent} flavour={flavour}/>
    {carded ? cloneElement(question, { coachTip, answered }) : question}
  </>)
}

// The option letter is a filled 30x30 circular badge: a tinted accent disc
// while unpicked, and a solid green or red disc with a white tick or cross
// once this option is the one that was picked.
function OptBadge({ i, sel, right, dark, color }) {
  const pal = P(dark)
  const col = color || pal.sand
  const good = sel && right, bad = sel && !right
  return (
    <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",width:30,height:30,flexShrink:0,
      fontWeight:800,display:"flex",alignItems:"center",justifyContent:"center",borderRadius:"50%",
      background: good?pal.sage : bad?"#A32D2D" : `${col}22`,
      color: (good||bad)?"#fff":col}}>
      {good?"✓":bad?"✗":String.fromCharCode(65+i)}
    </span>
  )
}

// The takeaway leads, at heading size, directly under the coach's reaction,
// with the working underneath it explaining where that point comes from, and
// a labelled header separates the reaction from the reasoning. The body is
// set no smaller than the slide text the reader has just finished. The
// scoped rule below gives every <strong> already written into an explanation
// a monospace face and a coloured rule in its own inline colour, so a
// computed value stands out without being cut out of the sentence that gives
// it meaning.
function ExplainPanel({ dark, children, takeaway }) {
  const pal = P(dark)
  return (
    <div className="mcq-explain">
      <style>{`.mcq-explain strong { font-family:'DM Mono',monospace; font-weight:800; padding:0 0.06em 0.06em; border-bottom:2.5px solid color-mix(in srgb, currentColor 38%, transparent); }`}</style>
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
      <div style={{display:"flex",alignItems:"center",gap:"0.45rem",
        marginTop:takeaway?"0.9rem":0,marginBottom:"0.6rem"}}>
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

// The reacting coach is embedded INSIDE the feedback box that every discrete
// question renders, rather than left to the peripheral CoachOverlay avatar:
// this box is the one spot guaranteed to be on screen the instant an answer
// is picked, because the click itself is what opens it. `showBubble` puts
// the reaction in the Coach's own speech bubble, falling back to a bare
// verdict, so there is one visible line instead of a bubble plus a duplicate
// plain-text header. `autoSpeak` is a bonus attempt at real speech, and the
// visible text never depends on it succeeding.
function CoachReaction({ dark, solved, reaction, explanation, takeaway, style }) {
  const pal = P(dark)
  return (
    <motion.div initial={{opacity:0,y:-6}} animate={{opacity:1,y:0}}
      style={{ marginTop:"1rem", padding:"1.05rem 1.2rem", borderRadius:14,
        background: solved ? (dark?"rgba(45,90,78,0.15)":"rgba(45,90,78,0.08)") : (dark?"rgba(163,45,45,0.15)":"rgba(163,45,45,0.08)"),
        border:`2px solid ${solved?"#2D5A4E":"#A32D2D"}`,
        boxShadow: solved ? "0 6px 22px rgba(45,90,78,0.18)" : "0 6px 22px rgba(163,45,45,0.15)", ...style }}>
      <div style={{ marginBottom: explanation?"0.7rem":0 }}>
        <Coach mood={solved?"correct":"wrong"} message={reaction || (solved ? "Correct!" : "Not quite")} size={50} showBubble={true} autoSpeak dark={dark}/>
      </div>
      {/* On a correct pick the worked reasoning gets its own labelled panel,
          with the <strong> pills inside it. A wrong pick's single nudge to
          pick again is not reasoning, so it stays plain prose. */}
      {explanation && (solved
        ? <ExplainPanel dark={dark} takeaway={takeaway}>{explanation}</ExplainPanel>
        : <div style={{ fontSize:"1.1rem", color:pal.ink, lineHeight:1.75 }}>{explanation}</div>)}
    </motion.div>
  )
}

// The manual trigger for moving on once a question is answered correctly,
// never a setTimeout auto-advance. The answered card above stays mounted for
// good; a click only appends the next step below it.
function ContinueButton({ dark, onClick, label="Continue →", color }) {
  const pal = P(dark)
  const col = color || pal.warm
  return (
    <motion.button initial={{opacity:0,y:4}} animate={{opacity:1,y:0}}
      whileHover={{ y:-2, boxShadow:`0 6px 18px ${col}55` }} whileTap={{scale:0.97}}
      onClick={onClick}
      style={{ display:"block", width:"100%", marginTop:"0.7rem", padding:"0.75rem 1rem",
        background:col, border:"none", borderRadius:11, color:"#fff",
        fontSize:"1rem", fontWeight:700, cursor:"pointer", transition:"box-shadow 0.2s" }}>
      {label}
    </motion.button>
  )
}

// Per-slide narration that never blocks. The coach has one short line about
// the slide's topic and does not speak on mount: the intro waits for the
// first pointerdown or scroll, speaks once, then gets out of the way.
// Everything on the slide is visible and interactive from the first frame
// either way.
function SlideIntro({ dark, beats }) {
  const [open, setOpen] = useState(false)
  const anchorRef = useRef(null)

  // Every slide already visited stays mounted, hidden with display:none, so
  // that Previous keeps the answers. The listener below is armed on
  // `window`, which does not care which slide is on screen, and the click
  // that moves to the next slide is itself a pointerdown. Without a guard,
  // the slide being left opens its own intro while hidden and its Coach
  // speaks with priority, which by design interrupts whatever else is
  // talking: two guides then advance their beats against each other and the
  // box on screen appears, dies mid sentence and comes back.
  //
  // A slide hidden with display:none has no offsetParent, while a slide that
  // is merely scrolled past still has one, and that is exactly the
  // distinction an intro needs to tell whether it is the one on screen.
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

  // If the reader moves on while this intro is still talking, the slide goes
  // display:none but the component stays mounted, so the guide would hold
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

// ── Polished slider: colored fill track + oversized draggable knob ────────────
// A pointer-driven drag control rather than a native range input. It snaps
// to `step` and fires the same {target:{value}} shape a native input does,
// so call sites read e.target.value unchanged.
function FancyRange({ value, min, max, step=1, onChange, color, dark }) {
  const trackRef = useRef(null)
  const [dragging, setDragging] = useState(false)
  const pct = ((value-min)/(max-min))*100
  function valAt(clientX) {
    const rect = trackRef.current.getBoundingClientRect()
    const t = Math.min(1, Math.max(0, (clientX-rect.left)/rect.width))
    const raw = min + t*(max-min)
    return Math.round(raw/step)*step
  }
  function fire(v) { onChange({ target:{ value:v } }) }
  return (
    <div ref={trackRef}
      onPointerDown={e=>{ e.currentTarget.setPointerCapture(e.pointerId); setDragging(true); fire(valAt(e.clientX)) }}
      onPointerMove={e=>{ if(dragging) fire(valAt(e.clientX)) }}
      onPointerUp={()=>setDragging(false)}
      style={{position:"relative",flex:1,height:38,display:"flex",alignItems:"center",
        touchAction:"none",cursor:dragging?"grabbing":"pointer"}}>
      <div style={{position:"absolute",left:0,right:0,top:"50%",transform:"translateY(-50%)",
        height:8,borderRadius:999,background:dark?"#2a2620":"#e8e2d6",overflow:"hidden",pointerEvents:"none"}}>
        <div style={{height:"100%",width:`${pct}%`,background:color,borderRadius:999,transition:dragging?"none":"width 0.08s linear"}}/>
      </div>
      <motion.div animate={{left:`${pct}%`}} transition={dragging?{duration:0}:{type:"spring",stiffness:420,damping:30}}
        style={{position:"absolute",top:"50%",width:30,height:30,borderRadius:"50%",
          background:color,border:"3px solid #fff",boxShadow:`0 3px 12px rgba(0,0,0,0.38)`,
          transform:"translate(-50%,-50%)",pointerEvents:"none"}}/>
    </div>
  )
}


function NumInput({value, onChange, onEnter, placeholder, width="4rem", style={}}) {
  return (
    <input
      type="number"
      value={value}
      onChange={e=>onChange(e.target.value)}
      onKeyDown={e=>{ if(e.key==="Enter" && onEnter) onEnter() }}
      placeholder={placeholder}
      style={{width, padding:"0.4rem 0.5rem", borderRadius:9, fontSize:"1.2rem",
        fontFamily:"'Fraunces',serif", fontWeight:700, textAlign:"center",
        border:"2px solid var(--bdr,#ddd5c8)", background:"transparent",
        color:"inherit", outline:"none", ...style}}
    />
  )
}




// ── The slide verdict ────────────────────────────────────────────────────────
// Every question on a slide reports how it went, first try or not and hint
// opened or not, and the foot of the slide reads that tally back. It is
// deliberately not a score: the slide that had to be fought gets the better
// sentence, because it is the one that taught something.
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









// ── No practice mode in this file ────────────────────────────────────────────
// `view` is seeded from the `mode` prop, so it can hold "practice", but
// Module.jsx mounts every chapter as <ModuleComponent mode="learn"> and no
// branch here renders a practice view, so such a mount falls through to the
// learn render. The only practice that runs is PracticeSession; a second
// question bank, scoring and set of coach lines in this file would drift away
// from it with nobody able to see the drift.


function LevelBadge({ dark, label }) {
  const pal = P(dark)
  return (
    <motion.div initial={{opacity:0,scale:0.7,y:6}} animate={{opacity:1,scale:1,y:0}}
      transition={{type:"spring",stiffness:340,damping:18}}
      style={{display:"inline-flex",alignItems:"center",gap:"0.5rem",
        background:pal.sage,color:"#fff",borderRadius:20,
        padding:"0.42rem 1rem",fontSize:"0.95rem",fontWeight:800,lineHeight:1.45,
        fontFamily:"'DM Mono',monospace",marginTop:"0.8rem",marginRight:"0.6rem"}}>
      {label}
    </motion.div>
  )
}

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


// Four hues that identify the option slots in a challenge, so A, B, C and D
// are told apart by colour and not only by a letter. They are deliberately
// NOT the palette's sage or the wrong-answer red: those two mean correct and
// incorrect everywhere in this app, and an option must not look like it is
// already giving the answer away before it is picked.
const OPT_HUES=(dark)=>dark
  ? ["#d4703a","#5b8fb9","#b89848","#8f6bb0"]
  : ["#c8602a","#3f7296","#a8893e","#75579b"]

// ── EXPLANATION KIT ───────────────────────────────────
// An explanation built as one paragraph comes out the same shape however
// different its content. These four pieces are the vocabulary an explanation
// is built from instead, and a call site picks the one or two that fit ITS
// idea, which is what keeps every explanation looking like itself rather
// than like a template.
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
        letterSpacing:"0.1em",textTransform:"uppercase",color:col,marginBottom:"0.2rem"}}>{label}</div>
      <div style={{fontSize:"1.22rem",color:pal.ink,lineHeight:1.62}}>{children}</div>
    </div>
  </motion.div>
}

// ── THE CHALLENGE ARENA ───────────────────────────────
// Every discrete question in this module is a bespoke inline block, with no
// single shared MCQ across the Learn slides, so the arena is three shared
// pieces a block wraps itself in rather than one component: `Arena` is the
// bordered, tinted panel with the corner glow, `QPrompt` is the question in
// a card of its own, and `OptRail` is the line above the option grid that
// says how many options there are and whether the question is solved. The
// options themselves are a `repeat(auto-fit,minmax(255px,1fr))` grid with
// one hue per letter, dealt in 70ms apart.
function Arena({ dark, col, children, style }) {
  return (
    <div style={{position:"relative",overflow:"hidden",borderRadius:20,
      border:`2px solid ${col}4d`,padding:"1.25rem 1.35rem 1.35rem",
      background:dark?`linear-gradient(150deg, ${col}16, rgba(0,0,0,0.18) 62%)`
        :`linear-gradient(150deg, ${col}0f, rgba(255,255,255,0.7) 62%)`,
      boxShadow:dark?`0 10px 34px ${col}22`:`0 10px 30px ${col}1a`, ...style}}>
      <div aria-hidden="true" style={{position:"absolute",top:-70,right:-60,width:200,height:200,
        borderRadius:"50%",background:col,opacity:dark?0.14:0.09,filter:"blur(60px)",pointerEvents:"none"}}/>
      <div style={{position:"relative"}}>{children}</div>
    </div>
  )
}

// `coachTip` and `answered` arrive from ChallengeIntro, which clones this
// element to hand them over, so the read of the question sits inside the
// card in a block of its own rather than as a second spoken block below.
function QPrompt({ dark, col, children, coachTip, answered }) {
  const pal = P(dark)
  return (
    <div style={{borderRadius:15,padding:"0.95rem 1.1rem",
      border:`1.5px solid ${col}45`,background:dark?"rgba(0,0,0,0.22)":"rgba(255,255,255,0.72)",
      marginBottom:"1rem"}}>
      <AskBlock node={children} col={col} dark={dark}/>
      {/* The read of the question, under the ask. Without this render the
          `coachTip` every call site writes would be destructured here and
          never seen. */}
      <CoachRead tip={coachTip} dark={dark} col={col} id="poly-qprompt"/>
    </div>
  )
}

function OptRail({ dark, label }) {
  const pal = P(dark)
  return (
    <div style={{display:"flex",alignItems:"center",gap:"0.5rem",marginBottom:"0.55rem"}}>
      <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.74rem",fontWeight:800,
        letterSpacing:"0.14em",textTransform:"uppercase",color:pal.ink2}}>{label}</span>
      <span style={{flex:1,height:1,background:pal.bdr}}/>
    </div>
  )
}

// The option grid every bespoke block shares, plus the per-option styling. A
// wrong pick shakes and the untouched options drop to 55% opacity, which is
// the "the others step back, look at this one" cue.
const OPT_GRID = { display:"grid", gap:"0.65rem",
  gridTemplateColumns:"repeat(auto-fit,minmax(255px,1fr))" }

function optStyle({ dark, i, isCorrectPick, isWrongPick, dimmed, locked }) {
  const pal = P(dark)
  const hue = OPT_HUES(dark)[i % 4]
  let bg = dark?"rgba(255,255,255,0.03)":"#fff", brd = `${hue}55`, txt = pal.ink, fw = 600, sh = "none"
  if (isCorrectPick) { bg = dark?"rgba(45,90,78,0.24)":"rgba(45,90,78,0.1)"; brd = pal.sage; txt = pal.sage; fw = 800; sh = "0 6px 20px rgba(45,90,78,0.28)" }
  if (isWrongPick) { bg = dark?"rgba(163,45,45,0.22)":"rgba(163,45,45,0.08)"; brd = "#A32D2D"; txt = "#A32D2D"; sh = "0 6px 20px rgba(163,45,45,0.22)" }
  return { hue, style:{ padding:"0.95rem 1.05rem", borderRadius:15, border:`2px solid ${brd}`,
    textAlign:"left", fontFamily:"'Fraunces',serif", fontSize:"1.18rem", lineHeight:1.4,
    background:bg, color:txt, fontWeight:fw, display:"flex", alignItems:"center",
    cursor: locked ? "default" : "pointer",
    gap:"0.8rem", width:"100%", boxShadow:sh, opacity: dimmed ? 0.55 : 1 } }
}

// The deal-in and shake pair, shared so every block gets the same 70ms
// stagger and the same 0.42s shake on a wrong pick.
const optAnim = (i, isWrongPick, dimmed) => ({
  initial:{opacity:0,y:14,scale:0.97},
  animate: isWrongPick
    ? {opacity:1,y:0,scale:1,x:[0,-7,7,-5,5,0]}
    : {opacity: dimmed?0.55:1, y:0, scale:1, x:0},
  transition: isWrongPick
    ? {x:{duration:0.42}}
    : {delay:0.06+i*0.07, type:"spring", stiffness:290, damping:22},
})

// The closed hint button does not sit inert until clicked: it carries a slow
// looping pulse-ring and a periodic wiggle on the bulb, and the reveal is a
// small reward of its own, with a gradient header bar, a spring-in bulb pop
// and a soft coloured shadow.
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
          onClick={()=>{setShown(true);onOpen&&onOpen();playSound("discover")}}
          style={{display:"flex",alignItems:"center",gap:"0.55rem",
            background:dark?`${col}14`:`${col}0a`,cursor:"pointer",
            border:`1.5px solid ${col}`,borderRadius:12,
            padding:"0.6rem 1.2rem",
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
            <div style={{background:`linear-gradient(120deg, ${col}, ${col}bb)`,
              padding:"0.65rem 1.15rem",
              display:"flex",alignItems:"center",gap:"0.6rem"}}>
              <motion.span initial={{scale:0,rotate:-30}} animate={{scale:1,rotate:0}}
                transition={{type:"spring",stiffness:420,damping:14,delay:0.08}}
                style={{fontSize:"1.15rem",display:"inline-block"}}>💡</motion.span>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.84rem",
                color:"#fff",fontWeight:800,textTransform:"uppercase",
                letterSpacing:"0.11em"}}>Hint</span>
            </div>
            {/* The payload gets as much attention as the button that opens
                it. All three steps work on hints that are plain strings, so
                no call site has to change: the text is set at 1.25rem, it
                arrives one sentence at a time, and anything an author marked
                with <strong> gets the tinted monospace pill the explanation
                panel already uses, so a formula inside a hint reads as
                one. */}
            <div className="hint-body" style={{background:dark?`${col}1c`:`${col}0d`,
              padding:"1.15rem 1.3rem",
              border:`1.5px solid ${col}`,borderTop:"none"}}>
              <style>{`.hint-body strong { font-family:'DM Mono',monospace; font-weight:800; padding:0 0.06em 0.06em; border-bottom:2.5px solid color-mix(in srgb, currentColor 38%, transparent); }`}</style>
              {/* The coach hands the hint over, and each sentence becomes
                  its own beat, so a two-sentence hint reads as two moves to
                  make. The portrait is silent on purpose: the text beside it
                  IS the delivery, and a second voice over the challenge
                  coach would be two of them talking at once. */}
              {/* The beats are marked by a thread, a hairline rail with a
                  dot on each one, rather than by numerals: sentences read
                  top to bottom already ARE in order, and a 0.72rem digit in
                  a 22px disc is too small to read and too heavy to ignore.
                  The last dot wears a soft ring, so the payoff line is
                  marked as the landing point without a word. Each marker
                  sits in a cell exactly one line-height tall and centres
                  inside it, so it lands on the first line at any type size
                  instead of being nudged there by a hand-tuned margin that
                  drifts whenever the type changes. */}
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

// ── Axes ─────────────────────────────────────────────────────────────────────
// A curve floating on two grey hairlines is a picture of a parabola; the
// same curve on a numbered frame is a parabola that can be read, for where
// it cuts, how deep the vertex sits and what a shift of 3 means in units.
//
// The frame must not compete with the curve, so, deliberately:
//   - the axis lines are recessive ink, never an accent colour
//   - the numbers wear a text token, not the curve's colour, so the eye
//     still reads the coloured thing as the subject
//   - the tick step is CHOSEN, not fixed: `niceStep` picks a step from
//     1, 2, 2.5, 5, 10 so that ticks land no closer than `minPx` apart,
//     which is why a squashed axis labels every 5 while the other labels
//     every 2. A plot that labels every unit is a ruler, not a graph.
//   - nothing is drawn outside the box, and the origin gets a single 0
//
// `sx` and `sy` are pixels per unit and are deliberately separate, because
// most of these plots squash y so that a tall curve still fits, and ticks
// that ignored that would be lies.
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
  // there is none: the y labels are right-aligned, so an origin 10px from
  // the left clips their leading digit, and an x axis close to the floor
  // pushes its labels out of the viewBox. Rather than dropping the numbers
  // or faking the origin, which would print lies, they move to the roomy
  // side of the axis.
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



// A minus typed on a keyboard is not the minus this module sets its
// mathematics in, and an SVG label is the one place `<strong>` styling
// cannot fix it afterwards.
const fmtNeg = n => String(n).replace("-", "−")

// The slides that hunt for roots with arithmetic alone ASK for those roots,
// so a curve on screen from the start would print the answer directly above
// the buttons meant to earn it. `RootPlot` opens as an empty numbered frame
// instead. Every value tested plants its own point at the height p(v); a
// root is the point that lands ON the axis, and it lights up there; and the
// curve itself only sweeps in once the hunt it would have spoiled is over.
// The picture is therefore always a record of what the learner has done,
// never a hint about what they have not.
//
// `probes` are the tested values that missed, `lit` the roots claimed so
// far, `stem` the one x whose height is being read as a remainder. A height
// outside the window becomes an edge chevron rather than a dot pinned to the
// border pretending to be in range, and a stem label sits at a fixed
// distance from the axis, on a plate in the panel colour, so that neither a
// value that ran off the window nor the curve itself can make it
// unreadable.
function RootPlot({ dark, poly, xMin, xMax, yMax, W=300, H=176, probes=[], lit=[],
                    showCurve=false, stem=null, stemLabel=null, accent }) {
  const pal = P(dark)
  const mx = 6, my = 9
  const sx = (W - 2*mx) / (xMax - xMin)
  const sy = (H - 2*my) / (2*yMax)
  const ox = mx - xMin*sx
  const oy = my + yMax*sy
  const X = x => ox + x*sx
  const Y = y => oy - Math.max(-yMax, Math.min(yMax, y))*sy
  const over = y => Math.abs(y) > yMax
  // #A32D2D is the module's "tested and missed" red, but on this plot's
  // near-black panel it sinks into the background, so dark mode gets the
  // same hue lifted rather than a second colour.
  const miss = dark ? "#d4614f" : "#A32D2D"
  const green = pal.sageT

  const segs = []; let seg = []
  if (showCurve) {
    for (let x = xMin; x <= xMax + 1e-9; x += 0.02) {
      const y = poly(x)
      if (!isFinite(y) || Math.abs(y) > yMax*1.06) { if (seg.length>1) segs.push(seg); seg = [] }
      else seg.push(`${X(x).toFixed(1)},${(oy - y*sy).toFixed(1)}`)
    }
    if (seg.length>1) segs.push(seg)
  }

  const sv = stem===null ? null : poly(stem)
  const sRoot = sv!==null && Math.abs(sv) < 1e-9
  const sRight = stem!==null && X(stem) > W*0.62

  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%"
      style={{display:"block",borderRadius:10,background:dark?"#0e0c08":"#f5f0e8"}}>
      <Axes ox={ox} oy={oy} W={W} H={H} sx={sx} sy={sy} dark={dark} yLabel="p"/>
      {segs.map((s,i)=>(
        <motion.polyline key={`c${i}`}
          initial={{opacity:0,pathLength:0}} animate={{opacity:1,pathLength:1}}
          transition={{duration:0.85,ease:"easeOut",delay:i*0.06}}
          points={s.join(' ')} fill="none" stroke={accent||pal.warm}
          strokeWidth={2.4} strokeLinecap="round"/>
      ))}
      {/* A root's stem has zero length, so there is nothing to draw and
          nothing to label: the lit crossing below IS the statement, and a
          "p(a) = 0" floating over the axis would only fight the tick numbers
          for the space. Every other stem keeps its label clear of the curve
          with a plate in the panel colour, at a fixed distance from the axis
          rather than at mid-stem, because mid-stem on a clamped value lands
          exactly on a row of y labels. */}
      {stem!==null&&!sRoot&&(()=>{
        const tw = (stemLabel?stemLabel.length:0)*7.2 + 10
        const ty = sv>0 ? oy-26 : oy+30
        const tx = X(stem) + (sRight?-8:8)
        return (
          <g key={`stem${stem}`}>
            <motion.line initial={{opacity:0}} animate={{opacity:0.85}}
              x1={X(stem)} y1={oy} x2={X(stem)} y2={Y(sv)}
              stroke={miss} strokeWidth={2.2}
              strokeDasharray={over(sv)?"4,3":undefined}/>
            {stemLabel&&<>
              <rect x={sRight?tx-tw:tx} y={ty-11.5} width={tw} height={16} rx={5}
                fill={dark?"#0e0c08":"#f5f0e8"} opacity={0.88}/>
              <text x={tx} y={ty} textAnchor={sRight?"end":"start"}
                fontFamily="'DM Mono',monospace" fontSize={12.5} fontWeight="bold"
                fill={miss}>{stemLabel}</text>
            </>}
          </g>
        )
      })()}
      {probes.map(v=>{
        const yv = poly(v), px = X(v), py = Y(yv)
        if (over(yv)) return (
          <motion.polygon key={`p${v}`} initial={{opacity:0}} animate={{opacity:0.92}}
            points={yv>0 ? `${px-5.5},${py+9} ${px+5.5},${py+9} ${px},${py}`
                         : `${px-5.5},${py-9} ${px+5.5},${py-9} ${px},${py}`}
            fill={miss}/>
        )
        return <motion.circle key={`p${v}`} initial={{opacity:0}} animate={{opacity:1}}
          transition={{duration:0.25}} cx={px} cy={py} r={4.2} fill={miss}/>
      })}
      {lit.map(r=>(
        <g key={`r${r}`}>
          <motion.circle cx={X(r)} cy={oy} r={7} fill="none" stroke={green} strokeWidth={1.6}
            initial={{opacity:0}} animate={{opacity:[0.75,0.16,0.75]}}
            transition={{duration:2.2,repeat:Infinity,ease:"easeInOut"}}/>
          <motion.circle cx={X(r)} cy={oy} r={4.5} fill={green}
            initial={{opacity:0}} animate={{opacity:1}} transition={{duration:0.3}}/>
        </g>
      ))}
    </svg>
  )
}

// ── Slide 1: Taylor, interactive term builder ────────────────────────────────
// ══════════════════════════════════════════════════════════════════════════════
// The layout conventions every slide below follows:
// • each logical block is its own motion.div with a staggered delay
// • a load-bearing sentence sits on a coloured borderLeft at 1.3-1.5rem
// • the main playgrounds carry a boxShadow
// • accent colours are used at full opacity, not as 0.05-0.08 washes
// • the rhythm alternates hook, insight, interaction and reveal, rather
//   than running walls of uniform text
// ══════════════════════════════════════════════════════════════════════════════

function PolySlide1({next, dark}) {
  const tally = useSlideTallies()
  const pal = P(dark)
  const later = useTimers()   // deferred un-pick, cleared on unmount
  const [phase, setPhase] = useState(0)
  const [spotted, setSpotted]   = useState(null)
  const [addedTerms, setAddedTerms] = useState(1)
  const [mcqAns, setMcqAns]     = useState(null)
  const [guess, setGuess] = useState(null) // predict-first, before phase 0 explains
  // Two adjacent questions on one slide that each held their OWN anti-repeat
  // ref pair could still land on the same reaction line by chance, because a
  // pair only ever stops ONE question repeating itself. This slide mounts
  // two questions answered in sequence, the read of the two curves and the
  // coefficient question below it, so they share ONE pair and the second
  // remembers what the first just said.
  const sharedCorrectMsgRef = useRef(-1), sharedWrongMsgRef = useRef(-1)
  const [spottedReaction, setSpottedReaction] = useState("")
  const spottedCorrectRef = sharedCorrectMsgRef, spottedWrongRef = sharedWrongMsgRef
  const [finalReaction, setFinalReaction] = useState("")
  const finalCorrectRef = sharedCorrectMsgRef, finalWrongRef = sharedWrongMsgRef

  useEffect(()=>{
    if(phase===0) return piPresence("reading", 4000)
    if(phase===1) return piPresence("thinking_aloud", 5000)
    if(phase===2) return piPresence("exploring", 6000)
    return ()=>piSilence()
  },[phase])

  const x0 = Math.PI/2
  const termValues = [x0, -Math.pow(x0,3)/6, Math.pow(x0,5)/120, -Math.pow(x0,7)/5040]
  const cumulative = termValues.reduce((acc,v,i)=>[...acc,(acc[i-1]||0)+v],[])
  const errors = cumulative.map(v=>Math.abs(1-v))
  const termLabels = ["x", "−x³/6", "+x⁵/120", "−x⁷/5040"]
  const termColors = [pal.warm, pal.sage, pal.sand, "#7b5ea7"]
  // termDescs is what the Coach speaks after each term is added. One
  // sentence each, carrying the number that just moved, which is the one
  // thing the screen alone does not give at the instant the curve redraws:
  // the "why this term?" panel one tap earlier has already given the
  // derivation in full, and repeating it here would be reading the page
  // back.
  const termDescs = [
    "A straight line cannot bend, so at x=π/2 it hands back 1.5708 instead of 1.0000.",
    "−x³/6 was never aimed at π/2, and it still took the error there from 57% to 7.5%.",
    "+x⁵/120 pushes back against the cubic's overshoot: 7.5% down to 0.5%.",
    "−x⁷/5040 closes the last gap, 0.5% down to 0.016%.",
  ]
  // termCardNotes is the on-card log line for each added term, kept short
  // and factual: the full reasoning appears once in the "why this term?"
  // panel before the term is added, and again through the Coach, so a third
  // copy here would make the card redundant.
  const termCardNotes = [
    "x alone: 57% error at π/2, no bend.",
    "−x³/6 : error 57% → 7.5%.",
    "+x⁵/120 : error 7.5% → 0.5%.",
    "−x⁷/5040 : error 0.5% → 0.016%.",
  ]

  const W=280, H=100, scX=W/7, scY=35
  function svgPt(xi, fn) {
    return [W/2+xi*scX, H/2-fn(xi)*scY]
  }
  const sinPts=[], linePts=[]
  for(let xi=-3; xi<=3; xi+=0.08) {
    const [sx,sy]=svgPt(xi,Math.sin); if(sy>-5&&sy<H+5) sinPts.push(`${sx.toFixed(1)},${sy.toFixed(1)}`)
    const [lx,ly]=svgPt(xi,v=>v); if(ly>-5&&ly<H+5) linePts.push(`${lx.toFixed(1)},${ly.toFixed(1)}`)
  }
  const approxPts=[]
  for(let xi=-3; xi<=3; xi+=0.08) {
    let y=0
    const tv=[xi,-Math.pow(xi,3)/6,Math.pow(xi,5)/120,-Math.pow(xi,7)/5040]
    for(let k=0;k<addedTerms;k++) y+=tv[k]
    const [sx,sy]=svgPt(xi,()=>y)
    if(Math.abs(y)<4&&sy>-5&&sy<H+5) approxPts.push(`${sx.toFixed(1)},${sy.toFixed(1)}`)
  }
  const currentError = errors[addedTerms-1]
  const errColor = currentError<0.001?pal.sage:currentError<0.05?pal.sand:pal.warm

  function pickSpotted(i) {
    if(spotted!==null) return
    setSpotted(i)
    if(i===1) {
      playSound("discover")
      tally.mark("spotted", true)
      setSpottedReaction(randomVariant(CORRECT_LINES, spottedCorrectRef))
      // No auto-advance: the ContinueButton in the feedback panel below
      // moves to phase 2 only on a click.
    } else {
      playSound("wrong")
      tally.mark("spotted", false)
      setSpottedReaction(randomVariant(POLY_WRONG_LINES, spottedWrongRef))
      later(()=>setSpotted(null), 900)
    }
  }
  function addTerm() {
    if(addedTerms < 4) {
      const nxt = addedTerms+1
      setAddedTerms(nxt)
      coachSay("correct", termDescs[nxt-1])
    }
  }
  function pickFinal(i) {
    if(mcqAns!==null) return
    setMcqAns(i)
    if(i===0) {
      playSound("discover")
      tally.mark("final", true)
      setFinalReaction(randomVariant(CORRECT_LINES, finalCorrectRef))
      // No auto-advance: the ContinueButton below moves to phase 4.
    } else {
      playSound("wrong")
      tally.mark("final", false)
      setFinalReaction(randomVariant(POLY_WRONG_LINES, finalWrongRef))
      later(()=>setMcqAns(null), 900)
    }
  }

  return <>
    {/* The coach line is one sentence. */}
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:"A polynomial can fake any smooth curve you like. Watch one do it." },
    ]}/>
    {/* ── Phase 0 ── */}
    {phase===0&&guess===null&&(
      <motion.div initial={{opacity:0,y:-10}} animate={{opacity:1,y:0}} transition={{duration:0.4}}>
        <SlideEyebrow dark={dark} color={pal.warm}>Taylor Series</SlideEyebrow>
        {/* Flavour `predict`: this question is deliberately asked before the
            picture that settles it. The bridge carries over from the one
            line the coach has said on this slide so far. */}
        {/* The bridge asks and nothing more: repeating what the coach has
            just said, or promising the picture that is one tap away, would
            spend the reader's attention on what they already have. */}
        <ChallengeIntro dark={dark} accent={pal.warm} topic="How far x ≈ sin x holds" flavour="predict"
          bridge="Commit to how far out the imitation survives before you see one running."
          coachTip="Two curves agreeing near a point says nothing about what they do far away from it. This is a read on what sine does out there, not a calculation."
          answered={false}
          question={<div style={{fontFamily:"'Fraunces',serif",fontSize:"1.55rem",fontWeight:700,
            color:pal.ink,lineHeight:1.4,marginBottom:"1rem"}}>
            Near x = 0, <span style={{color:pal.warmT}}>sin(x)</span> is almost exactly{" "}
            <span style={{color:pal.warmT}}>x</span>. Does that closeness hold{" "}
            <span style={{color:pal.sageT}}>everywhere</span>, or only near zero?
          </div>}/>
        {["It holds everywhere: x and sin(x) stay close no matter how far out you go","Only close to zero: they drift apart further out"].map((opt,i)=>(
          <motion.button key={i} whileHover={{x:5,scale:1.02,boxShadow:`0 6px 18px ${pal.warm}22`}} whileTap={{scale:0.97}}
            onClick={()=>{ setGuess(i); playSound(i===1?"discover":"wrong") }}
            style={{display:"flex",alignItems:"center",gap:"0.9rem",width:"100%",padding:"1rem 1.2rem",marginBottom:"0.55rem",
              borderRadius:14,textAlign:"left",fontSize:"1.12rem",lineHeight:1.5,cursor:"pointer",
              border:`2px solid ${pal.bdr}`,
              background:dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.03)",color:pal.ink}}>
            <OptBadge i={i} sel={false} right={false} dark={dark} color={pal.warm}/>
            <span>{opt}</span>
          </motion.button>
        ))}
      </motion.div>
    )}
    {phase===0&&guess!==null&&(<>
      {/* Hook: fascination first, now that a prediction is committed to */}
      <motion.div initial={{opacity:0,y:-10}} animate={{opacity:1,y:0}} transition={{duration:0.4}}>
        <SlideEyebrow dark={dark} color={pal.warm}>Taylor Series</SlideEyebrow>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.22rem",fontWeight:800,letterSpacing:"-0.015em",
          color:pal.warmT,lineHeight:1.25,marginBottom:"0.8rem"}}>
          Every curve you've ever seen on a screen is secretly made of the same thing.
        </div>
      </motion.div>

      <motion.div initial={{opacity:0,x:-16}} animate={{opacity:1,x:0}} transition={{delay:0.2,duration:0.5}}
        style={{borderLeft:`4px solid ${pal.warm}`,paddingLeft:"0.9rem",marginBottom:"0.9rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.25rem",
          color:pal.ink,fontWeight:500,lineHeight:1.65}}>
          A polynomial is a sum of powers of x, and it can approximate{" "}
          <strong style={{color:pal.warmT}}>any smooth function</strong> to any precision:
          sin, cos, ln, eˣ, all of them.
          <br/>
          So your phone, your GPS and every 3D game ever rendered never compute the
          "real" functions.{" "}
          <strong style={{color:pal.warmT}}>They compute polynomials.</strong>
        </div>
      </motion.div>

      {/* The proof: sin(x) near zero */}
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.4,duration:0.5}}
        style={{background:dark?"#1a1510":"#faf7f2",borderRadius:14,
          border:`2px solid ${pal.warm}`,padding:"1.1rem",marginBottom:"0.9rem",
          boxShadow:dark?"0 6px 28px rgba(0,0,0,0.45)":"0 6px 24px rgba(200,96,42,0.14)"}}>

        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
          color:pal.ink,marginBottom:"0.9rem",lineHeight:1.6}}>
          {/* The claim leads. An announcement that a hint is coming says
              nothing the three rows underneath do not say better. */}
          Near zero,{" "}
          <strong style={{color:pal.warmT,fontSize:"1.3rem"}}>sin(x) ≈ x</strong>{" "}
          almost perfectly:
        </div>

        {/* Values, big and staggered */}
        <div style={{display:"flex",flexDirection:"column",gap:"0.5rem",marginBottom:"0.8rem"}}>
          {[{x:"0.1",sin:"0.09983",diff:"0.167%",delay:0},{x:"0.5",sin:"0.47943",diff:"4.11%",delay:0.1},{x:"1.0",sin:"0.84147",diff:"15.9%",delay:0.2}].map(({x,sin,diff,delay})=>(
            <motion.div key={x} initial={{opacity:0,x:-12}} animate={{opacity:1,x:0}} transition={{delay:0.4+delay,duration:0.4}}
            style={{display:"flex",alignItems:"center",
              padding:"0.7rem 0.9rem",borderRadius:11,
              background:dark?"rgba(200,96,42,0.12)":"rgba(200,96,42,0.07)",
              border:`1.5px solid ${pal.warm}55`,gap:"1rem"}}>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",
                color:pal.warmT,fontWeight:700,minWidth:48}}>
                x={x}
              </div>
              <div style={{flex:1}}>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
                  color:pal.ink,fontWeight:600,lineHeight:1.2}}>sin(x) = {sin}</div>
                <div style={{fontSize:"1.05rem",color:pal.ink2,marginTop:"0.15rem",lineHeight:1.45}}>
                  differs from x by <strong style={{color:pal.sageT}}>{diff}</strong>
                </div>
              </div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",
                color:pal.sageT,fontWeight:700}}>≈ x</div>
            </motion.div>
          ))}
        </div>

        <div style={{fontSize:"1.15rem",color:pal.ink,textAlign:"center",
          fontStyle:"italic",borderTop:`1px solid ${pal.warm}33`,paddingTop:"0.6rem",lineHeight:1.6}}>
          As x → 0 the two become impossible to tell apart
        </div>
        <div style={{marginTop:"0.7rem",fontSize:"1.12rem",textAlign:"center",lineHeight:1.65,
          color:guess===1?pal.sageT:pal.warmT,fontWeight:600}}>
          {guess===1
            ? "Right instinct: the diff column is already climbing, 0.167% → 15.9%, as x grows."
            : "Watch the diff column: 0.167% → 4.11% → 15.9%. It's already breaking, just slowly."}
        </div>
      </motion.div>

      <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}} transition={{delay:0.7,duration:0.4}}>
        <motion.button whileHover={{ y:-2, boxShadow:`0 8px 26px ${pal.warm}66` }} whileTap={{scale:0.97}}
          onClick={()=>{ setPhase(1); coachSay("idle","Near zero they're twins. What about out at x = π/2?") }}
          style={{width:"100%",padding:"0.9rem",background:pal.warm,border:"none",
            borderRadius:12,color:"#fff",fontSize:"1.05rem",fontWeight:700,cursor:"pointer",
            boxShadow:`0 6px 20px ${pal.warm}44`,transition:"box-shadow 0.2s"}}>
          {/* A button label says what pressing it DOES, rather than asking a
              question and leaving the action to be guessed. */}
          Test it far from zero →
        </motion.button>
      </motion.div>
    </>)}

    {/* Phase 1, gated on phase>=1 so this card stays mounted once reached:
        Continue appends phase 2 below it, never replaces it */}
    {phase>=1&&(<>
      <motion.div initial={{opacity:0,y:-10}} animate={{opacity:1,y:0}} transition={{duration:0.35}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"2rem",fontWeight:800,
          color:pal.ink,lineHeight:1.3,marginBottom:"0.8rem",letterSpacing:"-0.015em"}}>
          Near zero, perfect.
          <br/><em style={{color:"#A32D2D"}}>Far from zero, it breaks.</em>
        </div>
      </motion.div>

      <motion.div initial={{opacity:0,scale:0.97}} animate={{opacity:1,scale:1}} transition={{delay:0.2,duration:0.4}}
        style={{background:dark?"#0a0906":"#f0ebe0",borderRadius:16,
          overflow:"hidden",marginBottom:"0.9rem",
          boxShadow:dark?"0 4px 24px rgba(0,0,0,0.4)":"0 4px 24px rgba(0,0,0,0.08)"}}>
        <svg viewBox={`0 0 ${W} ${H}`} width="100%">
          {[-3,-1.5,0,1.5,3].map(v=>(
            <g key={v}>
              <line x1={W/2+v*scX} y1={0} x2={W/2+v*scX} y2={H}
                stroke={dark?"#1a1714":"#e8e4da"} strokeWidth={1}/>
              <line x1={0} y1={H/2+v*scY} x2={W} y2={H/2+v*scY}
                stroke={dark?"#1a1714":"#e8e4da"} strokeWidth={1}/>
            </g>
          ))}
          {/* The point of this picture is WHERE the dashed line peels away
              from sin(x), and "where" needs numbers. The mapping is svgPt:
              W/2 + x·scX across, H/2 − y·scY down, so the two pixel scales go
              in separately (scX is 40, scY is 35: close, but not equal, and
              equal is what a shared scale would claim). */}
          <Axes ox={W/2} oy={H/2} W={W} H={H} sx={scX} sy={scY} dark={dark}/>
          <motion.polyline points={sinPts.join(' ')} fill="none"
            stroke={pal.sage} strokeWidth={2.5} strokeLinecap="round"
            initial={{pathLength:0,opacity:0}} animate={{pathLength:1,opacity:1}}
            transition={{duration:1.2,ease:"easeOut",delay:0.3}}/>
          <motion.polyline points={linePts.join(' ')} fill="none"
            stroke={pal.warm} strokeWidth={2} strokeLinecap="round" strokeDasharray="5,3"
            initial={{pathLength:0,opacity:0}} animate={{pathLength:1,opacity:1}}
            transition={{duration:0.9,ease:"easeOut",delay:0.1}}/>
          <text x={W-6} y={14} fontSize={12} textAnchor="end"
            fontFamily="DM Mono" fill={pal.sage} fontWeight="bold">sin(x)</text>
          <text x={W-6} y={H-6} fontSize={12} textAnchor="end"
            fontFamily="DM Mono" fill={pal.warm} fontWeight="bold">x</text>
        </svg>
      </motion.div>

      <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}} transition={{delay:0.45,duration:0.4}}>
        {/* Flavour `prove`: the heading above has just asserted that the fit
            is perfect near zero and breaks far from it, and this is the
            learner checking that the drawing really says so. */}
        <ChallengeIntro dark={dark} accent={pal.warm} topic="Reading the two curves" flavour="prove"
          bridge="The picture above has drawn both curves out to x = 3, and the heading beside it has already announced a verdict. Check whether the drawing actually backs the heading up."
          coachTip="By x = 2 the sine curve here has already turned over once. Whether that turning is the same thing as sine being the smaller of the two is the point."
          answered={spotted!==null}
          question={<div style={{fontFamily:"'Fraunces',serif",fontSize:"1.35rem",color:pal.ink,
            fontWeight:700,marginBottom:"0.8rem",lineHeight:1.5}}>
            What do you notice about <span style={{color:pal.warmT}}>x</span> and{" "}
            <span style={{color:pal.sageT}}>sin(x)</span> as you move away from the origin?
          </div>}/>
         {/* The hint sends the eye to the one place the two curves part
             company. A hint about tracing each y value back to a unique x
             would point at injectivity, which this question is not about. */}
         <HintButton dark={dark} accent={pal.warm} hint={[
           <>Ignore the middle, where the two agree. Look at the right-hand edge instead.</>,
           <>Ask what each curve is still doing out there: one of them heads off in a single direction, and the other never stops turning around.</>,
         ]}/>
        {[
          "They're identical everywhere: x and sin(x) are the same function",
          "They agree near 0 but x keeps growing while sin(x) curves back and forth",
          "sin(x) is always between −1 and 1, so it's always smaller than x for large x",
        ].map((opt,i)=>{
          const sel=spotted===i, right=i===1
          return <motion.button key={i} whileHover={spotted===null?{x:5,scale:1.02,boxShadow:`0 6px 18px ${pal.sand}22`}:{}} whileTap={{scale:0.97}} onClick={()=>pickSpotted(i)}
            style={{display:"flex",alignItems:"center",gap:"0.9rem",width:"100%",padding:"0.85rem 1rem",
              marginBottom:"0.4rem",borderRadius:14,textAlign:"left",
              fontSize:"1.12rem",cursor:"pointer",transition:"all 0.2s",
              border:`2px solid ${sel?(right?pal.sage:"#A32D2D"):pal.bdr}`,
              fontWeight:sel?700:400,
              background:sel?(right?"rgba(45,90,78,0.15)":"rgba(163,45,45,0.12)"):dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.03)",
              color:sel?(right?pal.sageT:"#A32D2D"):pal.ink,
              boxShadow:sel?(right?"0 4px 16px rgba(45,90,78,0.25)":"0 4px 16px rgba(163,45,45,0.2)"):"none"}}>
            <OptBadge i={i} sel={sel} right={right} dark={dark}/>
            <span>{opt}</span>
          </motion.button>
        })}
        <AnimatePresence>
          {spotted!==null&&(
            <CoachReaction dark={dark} solved={spotted===1} reaction={spottedReaction}
              takeaway={spotted===1 ? <>A degree-1 approximation can only ever be a straight line. To follow a bend you have to buy a higher power.</> : undefined}
              explanation={spotted===1
                ? <>
                    <ExFacts dark={dark} accent={pal.warm} items={[
                      { term:"x", does:"Climbs and never stops", note:"a straight line has no bend available to it" },
                      { term:"sin(x)", does:"Turns back, again and again", note:"it is boxed in between −1 and 1 forever", color:pal.sageT },
                    ]}/>
                  </>
                : "Still open. Pick again, and the working turns up as soon as it lands."}/>
          )}
        </AnimatePresence>
        {spotted===1&&phase<2&&<ContinueButton dark={dark} onClick={()=>setPhase(2)} color={pal.warm}/>}
      </motion.div>
    </>)}

    {/* ── Phase 2 ── (phase>=2, so it stays appended below phase 1) */}
    {phase>=2&&(<>
      <motion.div initial={{opacity:0,y:-10}} animate={{opacity:1,y:0}} transition={{duration:0.35}}>
        {/* A lead line, one sentence for the mechanism, then a card per
            feature of the pattern, so each feature can be checked against
            the term list as it grows below. In one paragraph the fix, the
            recursion and the three features run together. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.75rem",fontWeight:800,
          color:pal.ink,lineHeight:1.35,marginBottom:"0.55rem",letterSpacing:"-0.015em"}}>
          Add a term that cancels the error.
        </div>
        <div style={{borderLeft:`4px solid ${pal.warm}`,paddingLeft:"0.9rem",
          marginBottom:"0.8rem"}}>
          <div style={{fontSize:"1.15rem",color:pal.ink,lineHeight:1.8}}>
            Then correct <em>that</em> error, and so on. Each term fixes what the previous
            one missed.
          </div>
        </div>
        <div style={{display:"grid",gridTemplateColumns:"repeat(3,1fr)",gap:"0.5rem",marginBottom:"0.9rem"}}>
          {[
            {k:"Powers",v:"odd only",sub:"x, x³, x⁵ …"},
            {k:"Signs",v:"alternate",sub:"+ − + −"},
            {k:"Denominators",v:"factorials",sub:"1, 6, 120, 5040"},
          ].map(({k,v,sub},i)=>(
            <div key={i} style={{borderRadius:11,padding:"0.65rem 0.7rem",textAlign:"center",
              border:`1.5px solid ${pal.warm}`,background:dark?`${pal.warm}14`:`${pal.warm}0a`}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.85rem",fontWeight:800,
                letterSpacing:"0.05em",textTransform:"uppercase",color:pal.warmT}}>{k}</div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",fontWeight:700,
                color:pal.ink,lineHeight:1.3,margin:"0.15rem 0"}}>{v}</div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",color:pal.ink2}}>{sub}</div>
            </div>
          ))}
        </div>

        {/* The slide's final question asks WHY the coefficient is −1/6 and
            its correct option answers that Taylor's formula assigns it, so
            the formula has to be on screen or that option can only be picked
            by elimination. It goes in at hero size, with the argument that
            makes it inevitable rather than memorised: each term is built so
            that one more derivative at 0 matches, and the n! is nothing but
            the number differentiating xⁿ n times spits out. Verified:
            dⁿ/dxⁿ(xⁿ) = n!, so cₙ·n! = f⁽ⁿ⁾(0) and cₙ = f⁽ⁿ⁾(0)/n!. For sin
            the derivatives at 0 cycle 0, 1, 0, −1, which is where the odd
            powers and the alternating signs in the three cards above come
            from. */}
        <div style={{borderRadius:16,padding:"1.1rem 1.2rem",marginBottom:"0.9rem",
          border:`2px solid ${pal.sand}`,background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",fontWeight:800,
            letterSpacing:"0.1em",textTransform:"uppercase",color:pal.sandT,marginBottom:"0.5rem"}}>
            Where those three patterns come from
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.55rem",fontWeight:700,
            color:pal.ink,lineHeight:1.4,marginBottom:"0.7rem"}}>
            Nobody guessed those coefficients. There is{" "}
            <span style={{color:pal.sandT}}>one formula</span>, and it fixes all of them at once.
          </div>
          <div style={{textAlign:"center",padding:"0.3rem 0 0.7rem"}}>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.4rem",fontWeight:800,
              color:pal.warmT,lineHeight:1.3,letterSpacing:"-0.02em"}}>
              cₙ = f⁽ⁿ⁾(0) / n!
            </div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.05rem",color:pal.ink2,
              marginTop:"0.35rem",lineHeight:1.6}}>
              the coefficient of xⁿ · from the nth derivative at 0
            </div>
          </div>
          <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.8,marginBottom:"0.8rem"}}>
            The idea behind it is one line. You pick each coefficient so the
            approximation <b style={{color:pal.sandT}}>bends the same way</b> the real function
            does at 0: same value, then same slope, then same curvature, then one more, forever.
          </div>
          <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(215px,1fr))",gap:"0.6rem"}}>
            <div style={{borderRadius:12,padding:"0.85rem 0.95rem",
              border:`2px solid ${pal.warm}`,background:dark?`${pal.warm}12`:`${pal.warm}08`}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.15rem",fontWeight:800,
                color:pal.warmT,marginBottom:"0.3rem"}}>why the n! is there</div>
              <div style={{fontSize:"1.15rem",color:pal.ink,lineHeight:1.6}}>
                Differentiate xⁿ n times and out drops{" "}
                <b style={{color:pal.warmT}}>n!</b>. To cancel it and be left with f⁽ⁿ⁾(0), you
                must divide by n!. The factorial is not decoration, it is the undo.
              </div>
            </div>
            <div style={{borderRadius:12,padding:"0.85rem 0.95rem",
              border:`2px solid ${pal.sage}`,background:dark?`${pal.sage}12`:`${pal.sage}08`}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.15rem",fontWeight:800,
                color:pal.sageT,marginBottom:"0.3rem"}}>why sin loses its even powers</div>
              <div style={{fontSize:"1.15rem",color:pal.ink,lineHeight:1.6}}>
                The derivatives of sin at 0 run{" "}
                <b style={{color:pal.sageT}}>0, 1, 0, −1</b> and repeat. Every even one is zero, so
                every even term dies, and the surviving signs alternate.
              </div>
            </div>
          </div>
          <div style={{marginTop:"0.9rem",fontSize:"1.2rem",color:pal.ink,lineHeight:1.8}}>
            Reach for this whenever a function is awkward but smooth, and you only care about a
            neighbourhood of one point. Everything is decided at{" "}
            <b style={{color:pal.sandT}}>x = 0 alone</b>, which is the strange and powerful part:
            the series never looks at π/2, yet it lands there anyway.
          </div>
        </div>
      </motion.div>

      {/* Graph */}
      <motion.div initial={{opacity:0,scale:0.97}} animate={{opacity:1,scale:1}} transition={{delay:0.2,duration:0.4}}
        style={{background:dark?"#0a0906":"#f0ebe0",borderRadius:16,overflow:"hidden",
          marginBottom:"0.9rem",boxShadow:dark?"0 4px 24px rgba(0,0,0,0.4)":"0 4px 20px rgba(0,0,0,0.08)"}}>
        <svg viewBox={`0 0 ${W} ${H}`} width="100%">
          {/* Same mapping as the graph above (W/2 + x·scX, H/2 − y·scY), so
              the same two scales. Numbering it is what shows that each new
              term buys accuracy further OUT, not just closer: the
              approximation hugs sin(x) to x=1, then x=2, then x=3, and those
              are places on the axis rather than impressions. */}
          <Axes ox={W/2} oy={H/2} W={W} H={H} sx={scX} sy={scY} dark={dark}/>
          <polyline points={sinPts.join(' ')} fill="none"
            stroke={pal.sage} strokeWidth={2.5} strokeLinecap="round" opacity={0.4}/>
          <motion.polyline key={addedTerms}
            initial={{opacity:0,pathLength:0}} animate={{opacity:1,pathLength:1}}
            transition={{duration:0.6,ease:"easeOut"}}
            points={approxPts.join(' ')} fill="none"
            stroke={errColor} strokeWidth={2.5} strokeLinecap="round"/>
          <text x={6} y={13} fontSize={12} fontFamily="DM Mono" fill={pal.sage} opacity={0.8} fontWeight="bold">sin(x)</text>
          <text x={6} y={26} fontSize={12} fontFamily="DM Mono" fill={errColor} fontWeight="bold">approx</text>
        </svg>
      </motion.div>

      {/* The growing approximation is the mathematical object of this slide,
          so it is the hero, with the newest term popping in as it lands. The
          slide also CLAIMS the error collapses, so the live error strip is
          pinned directly under the graph, recolouring and recomputing on
          every term added: in a small column on the right of each term row
          that collapse is read about rather than watched. */}
      <motion.div initial={{opacity:0,y:4}} animate={{opacity:1,y:0}} transition={{delay:0.3}}
        style={{textAlign:"center",fontFamily:"'Fraunces',serif",fontSize:"2.25rem",
          fontWeight:700,color:pal.ink,marginBottom:"0.6rem",lineHeight:1.35,
          letterSpacing:"-0.02em"}}>
        sin x ≈{" "}
        {termLabels.slice(0,addedTerms).map((t,i)=>(
          <motion.span key={i}
            initial={i===addedTerms-1?{scale:1.35,opacity:0}:false}
            animate={{scale:1,opacity:1}}
            transition={{type:"spring",stiffness:420,damping:17}}
            style={{color:termColors[i],fontWeight:800,display:"inline-block"}}>{t}{" "}</motion.span>
        ))}
      </motion.div>

      <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
        style={{padding:"0.7rem 0.9rem",borderRadius:12,marginBottom:"0.9rem",
          background:dark?`${errColor}1a`:`${errColor}10`,border:`1.5px solid ${errColor}`,
          display:"flex",alignItems:"center",justifyContent:"center",gap:"0.6rem",flexWrap:"wrap"}}>
        <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.05rem",color:pal.ink2}}>
          error at x = π/2:
        </span>
        <motion.span key={addedTerms} initial={{scale:1.3}} animate={{scale:1}}
          transition={{type:"spring",stiffness:420,damping:17}}
          style={{display:"inline-block",fontFamily:"'DM Mono',monospace",fontSize:"1.75rem",
            fontWeight:800,color:errColor}}>
          {(currentError*100).toFixed(currentError<0.001?3:1)}%
        </motion.span>
        <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.08rem",fontWeight:700,color:errColor}}>
          {currentError<0.001?"below anything a screen can show"
            :currentError<0.05?"close enough to fool your eye"
            :"still visibly off"}
        </span>
      </motion.div>

      {/* Term breakdown */}
      <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}} transition={{delay:0.4}}>
        <div style={{display:"flex",flexDirection:"column",gap:"0.45rem",marginBottom:"0.9rem"}}>
          {termLabels.slice(0,addedTerms).map((t,i)=>(
            <motion.div key={i}
              initial={{opacity:0,x:-10}} animate={{opacity:1,x:0}} transition={{delay:i*0.07,type:"spring",stiffness:280}}
              style={{display:"flex",alignItems:"center",gap:"0.7rem",
                padding:"0.65rem 0.9rem",borderRadius:10,
                background:dark?`${termColors[i]}18`:`${termColors[i]}0e`,
                border:`1.5px solid ${termColors[i]}`,
                boxShadow:i===addedTerms-1?dark?`0 2px 12px ${termColors[i]}33`:`0 2px 12px ${termColors[i]}22`:"none"}}>
              <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",
                color:termColors[i],fontWeight:800,minWidth:100}}>{t}</span>
              <span style={{fontSize:"1.12rem",color:pal.ink,flex:1,lineHeight:1.6}}>
                {termCardNotes[i]}
              </span>
              {/* The precision follows the size of the number, the same rule
                  the strip under the graph uses, so the two never disagree.
                  At a fixed one decimal place this row prints "0.0%" for the
                  x⁷ term while the note beside it on the same row reads
                  "error 0.5% → 0.016%". */}
              <motion.span key={i}
                initial={i===addedTerms-1?{scale:1.4,color:termColors[i]}:{}}
                animate={{scale:1}}
                transition={{type:"spring",stiffness:300}}
                style={{fontFamily:"'DM Mono',monospace",fontSize:"1.25rem",
                  color:i===addedTerms-1?termColors[i]:pal.ink2,
                  fontWeight:800,minWidth:66,textAlign:"right",display:"block"}}>
                {(errors[i]*100).toFixed(errors[i]<0.001?3:1)}%
              </motion.span>
            </motion.div>
          ))}
        </div>

        {addedTerms < 4 ? (<>
          {/* Why this next term? Show the logic before adding */}
          {[
            null, // the first term has no earlier error to correct
            {why:"The error from x alone grows like x³, so the next correction must be a cubic term. Its coefficient comes from Taylor's formula: −1/3! = −1/6."},
            {why:"The cubic slightly overshoots. What's left grows like x⁵. The correction: +x⁵/120."},
            {why:"One small oscillation remains. −x⁷/5040 cancels it. After this the error is below any measurable threshold."},
          ][addedTerms]&&(
            <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
              style={{padding:"0.7rem 0.9rem",borderRadius:10,marginBottom:"0.7rem",
                background:dark?`${termColors[addedTerms]}18`:`${termColors[addedTerms]}0c`,
                border:`1.5px solid ${termColors[addedTerms]}`,
                borderLeft:`4px solid ${termColors[addedTerms]}`}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",
                color:termColors[addedTerms],fontWeight:700,textTransform:"uppercase",
                letterSpacing:"0.07em",marginBottom:"0.3rem"}}>why this term?</div>
              <div style={{fontSize:"1.08rem",color:pal.ink,lineHeight:1.8}}>
                {[null,
                  <>The next term is a cubic ax³. Its coefficient isn't tuned to π/2 at all:
                    it's <strong style={{color:termColors[1]}}>−1/3! = −1/6</strong>,
                    the number Taylor's formula assigns to every function's cubic term.
                    Plug it in anyway: (−1/6)·(π/2)³ = <strong style={{color:termColors[1]}}>−0.6460</strong>,
                    pulling the estimate from 1.5708 down to 0.9248.
                    Result: error drops from <strong style={{color:termColors[1]}}>57% → 7.5%</strong>.</>,
                  <>x − x³/6 = 0.9248, still 7.5% below 1.
                    The next term, <strong style={{color:termColors[2]}}>+1/5! = +1/120</strong>, pushes back up:
                    (1/120)·(π/2)⁵ = <strong style={{color:termColors[2]}}>+0.0797</strong>, landing at 1.0045.
                    Error: <strong style={{color:termColors[2]}}>7.5% → 0.5%</strong>.</>,
                  <>Now 0.45% too high, a slight overshoot above 1.
                    A negative x⁷ term corrects it: <strong style={{color:termColors[3]}}>−1/7! = −1/5040</strong>.
                    (−1/5040)·(π/2)⁷ = <strong style={{color:termColors[3]}}>−0.0047</strong>, landing at 0.9998.
                    Pattern: each coefficient is ±1/n! for the next odd power, fixed by Taylor's formula, not by this point.
                    Error: <strong style={{color:termColors[3]}}>0.45% → 0.016%</strong>.</>,
                ][addedTerms]}
              </div>
            </motion.div>
          )}
          <motion.button whileHover={{ y:-2, boxShadow:`0 8px 26px ${termColors[addedTerms]}66` }} whileTap={{scale:0.97}} onClick={addTerm}
            style={{width:"100%",padding:"0.9rem",
              background:termColors[addedTerms],border:"none",
              borderRadius:12,color:"#fff",fontSize:"1.05rem",fontWeight:700,cursor:"pointer",
              boxShadow:`0 6px 20px ${termColors[addedTerms]}44`,transition:"box-shadow 0.2s"}}>
            Add term {addedTerms+1}: {termLabels[addedTerms]} →
          </motion.button>
        </>
        ) : (
          <motion.div initial={{opacity:0,scale:0.9}} animate={{opacity:1,scale:1}}
            transition={{type:"spring",stiffness:260}}>
            <div style={{textAlign:"center",padding:"0.8rem",borderRadius:12,
              background:dark?"rgba(45,90,78,0.2)":"rgba(45,90,78,0.1)",
              border:`2px solid ${pal.sage}`,marginBottom:"0.9rem",
              boxShadow:dark?"0 4px 16px rgba(45,90,78,0.3)":"0 4px 16px rgba(45,90,78,0.15)"}}>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"2rem",
                color:pal.sageT,fontWeight:800,letterSpacing:"-0.015em"}}>Error: 0.016%</div>
              <div style={{fontSize:"1.15rem",color:pal.ink,marginTop:"0.25rem",fontWeight:500,lineHeight:1.5}}>
                you cannot tell it from sin(x) any more
              </div>
            </div>
            {/* Flavour `last`: the closing question of the slide, after all
                four terms have been added by hand. */}
            <ChallengeIntro dark={dark} accent={pal.warm} topic="Where −1/6 comes from" flavour="last"
              bridge="Four taps, and −1/6, +1/120 and −1/5040 have squeezed the error at π/2 down to nothing. Not one of them was chosen with π/2 in mind."
              coachTip="A coefficient is fixed once, out of the function itself, and then used at every x. Anything varying with the point of evaluation could not be in the series."
              answered={mcqAns!==null}
              question={<div style={{fontFamily:"'Fraunces',serif",fontSize:"1.35rem",color:pal.ink,
                fontWeight:700,marginBottom:"0.8rem",lineHeight:1.55}}>
                Adding <span style={{color:pal.sageT}}>−x³/6</span> cut the error at{" "}
                <span style={{color:pal.warmT}}>x = π/2</span> from{" "}
                <span style={{color:pal.warmT}}>57%</span> to{" "}
                <span style={{color:pal.sageT}}>7.5%</span>, without being aimed at π/2 at all. So
                where does the <span style={{color:pal.sageT}}>−1/6</span> actually come from?
              </div>}/>
             {/* The hint names the move, lining each denominator up against
                 its own degree. Printing 1/0!, −1/3!, +1/5!, −1/7! would be
                 the answer rather than a nudge toward it. */}
             <HintButton dark={dark} accent={pal.warm} hint={[
               <>Write the denominators out beside the degree they belong to: 1 on x, <strong>6</strong> on x³, <strong>120</strong> on x⁵.</>,
               <>Now ask what single operation turns 3 into 6 and 5 into 120. You have met it before, in the coefficient rule itself.</>,
             ]}/>
            {[
              "It's 1/3! (factorial), the number Taylor's formula assigns to every function's cubic term, wherever you evaluate it",
              "It's chosen arbitrarily to make the series converge faster",
              "It's 1 divided by 3, the degree of the term",
            ].map((opt,i)=>{
              const sel=mcqAns===i, right=i===0
              return <motion.button key={i} whileHover={mcqAns===null?{x:5,scale:1.02,boxShadow:`0 6px 18px ${pal.sand}22`}:{}} whileTap={{scale:0.97}} onClick={()=>pickFinal(i)}
                style={{display:"flex",alignItems:"center",gap:"0.9rem",width:"100%",padding:"0.85rem 1rem",
                  marginBottom:"0.4rem",borderRadius:14,textAlign:"left",
                  fontSize:"1.12rem",cursor:"pointer",transition:"all 0.2s",
                  border:`2px solid ${sel?(right?pal.sage:"#A32D2D"):pal.bdr}`,
                  fontWeight:sel?700:400,
                  background:sel?(right?"rgba(45,90,78,0.15)":"rgba(163,45,45,0.12)"):dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.03)",
                  color:sel?(right?pal.sageT:"#A32D2D"):pal.ink,
              boxShadow:sel?(right?"0 4px 16px rgba(45,90,78,0.25)":"0 4px 16px rgba(163,45,45,0.2)"):"none"}}>
                <OptBadge i={i} sel={sel} right={right} dark={dark}/>
                <span>{opt}</span>
              </motion.button>
            })}
            <AnimatePresence>
              {mcqAns!==null&&(
                <CoachReaction dark={dark} solved={mcqAns===0} reaction={finalReaction}
                  takeaway={mcqAns===0 ? <>Fit the derivatives at one point and the fit propagates outward on its own. That is the whole reason a local rule reaches a distant value.</> : undefined}
                  explanation={mcqAns===0
                    ? <>
                        <ExFormula dark={dark} accent={pal.warm} formula="c₃ = f⁽³⁾(0) / 3! = −1/6"
                          caption={<>The third derivative of sin at 0 is −1, and 3! is 6. That is the entire derivation of the coefficient.</>}/>
                        <ExNote dark={dark} accent={pal.warm} label="Why this is the point">
                          Nothing in that line ever mentions π/2. Yet (−1/6)·(π/2)³ = <strong>−0.6460</strong>,
                          which is exactly the correction that took the error from 57% down to 7.5%.
                        </ExNote>
                      </>
                    : "Still open. Pick again, and the working turns up as soon as it lands."}/>
              )}
            </AnimatePresence>
            {mcqAns===0&&phase<4&&<ContinueButton dark={dark} onClick={()=>setPhase(4)} color={pal.sage}/>}
          </motion.div>
        )}
      </motion.div>
    </>)}

    {/* ── Phase 4: takeaway ── */}
    {phase>=4&&(<>
      <motion.div initial={{opacity:0,y:-10}} animate={{opacity:1,y:0}} transition={{duration:0.35}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"2rem",fontWeight:800,
          color:pal.ink,lineHeight:1.3,marginBottom:"0.7rem",letterSpacing:"-0.015em"}}>
          That's what a polynomial is.
        </div>
      </motion.div>
      <motion.div initial={{opacity:0,x:-16}} animate={{opacity:1,x:0}} transition={{delay:0.2,duration:0.5}}
        style={{borderLeft:`4px solid ${pal.sage}`,paddingLeft:"0.9rem",marginBottom:"0.9rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
          color:pal.ink,fontWeight:500,lineHeight:1.6}}>
          A sum of powers of x, each multiplied by a chosen coefficient.
          <br/>
          <strong style={{color:pal.sageT}}>Every smooth function you've ever used is secretly one of these.</strong>
        </div>
      </motion.div>
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.4,duration:0.4}}
        style={{background:dark?"rgba(45,90,78,0.12)":"rgba(45,90,78,0.07)",
          borderRadius:12,padding:"0.9rem 1rem",marginBottom:"0.9rem",
          border:`2px solid ${pal.sage}`,
          boxShadow:dark?"0 4px 20px rgba(45,90,78,0.25)":"0 4px 16px rgba(45,90,78,0.12)"}}>
        <div style={{fontSize:"1.18rem",color:pal.ink,lineHeight:1.9}}>
          Your phone does sin, cos, ln and √ exactly this way:
          add enough terms until the error is smaller than the display can show.
          The coefficients (1, −1/6, 1/120, …) are the engineering.
          <br/><strong style={{color:pal.sageT}}>The polynomial does the work.</strong>
        </div>
      </motion.div>
      <motion.div initial={{opacity:0}} animate={{opacity:1}} transition={{delay:0.6}}>
        <SlideVerdict dark={dark}/>
        <LevelBadge dark={dark} label="Polynomial = a sum of xⁿ terms · the coefficients are the engineering"/>
        <Next dark={dark} onClick={next}/>
      </motion.div>
    </>)}
  </>
}

function PolySlide2({next, dark}) {
  const tally = useSlideTallies()
  const pal = P(dark)
  const later = useTimers()   // deferred un-pick, cleared on unmount
  // Three interactive steps, each building one piece of the rule, with no
  // upfront explanation: observe, reason, then discover.
  // step 0: observe x², why do both ends go up?
  // step 1: observe x³, why do the ends go opposite ways?
  // step 2: observe −x², what does the sign do?
  // phase 1: the summary of the rule just built
  const [step, setStep] = useState(0)
  const [phase, setPhase] = useState(0) // 0=steps  1=summary
  const [picks, setPicks] = useState({}) // step → chosen option index
  const [probed, setProbed] = useState({}) // step → the probe values tested
  const [reactions, setReactions] = useState({}) // step → Coach reaction line
  const correctRef = useRef(-1), wrongRef = useRef(-1)

  useEffect(()=>{
    if(phase===0) return piPresence("exploring", 8000)
    return ()=>piSilence()
  },[phase])

  const W=300, H=130
  function makePts(degree, sign, scale) {
    const pts=[]
    for(let xi=-3.2; xi<=3.2; xi+=0.06) {
      const y = sign*Math.pow(xi,degree)*scale
      const sx = W/2+xi*(W/7), sy = H/2-y
      if(sy>-10&&sy<H+10) pts.push(`${sx.toFixed(1)},${sy.toFixed(1)}`)
    }
    return pts
  }

  const stepData = [
    {
      degree:2, sign:1, scale:8, col:pal.sage, label:"x²",
      title:"Look at x². What are the two ends doing?",
      // Flavour and bridge are per-step data, threaded into the banner
      // below, because one call site serves all three examples. `trap` here:
      // every option opens with something true about x², and the clause that
      // fails is the one doing the explaining.
      flavour:"trap",
      bridge:"You have just put 10 and −10 through x² by hand and had the same number handed back both times. Now say why that sameness is what forces the two ends of the graph to agree.",
      question:"Both ends go up. Why does that happen?",
      // The third option makes a growth claim that never mentions sign and
      // is false the moment it is tried on x³. An option about a vertical
      // axis of symmetry would be a defensible answer to why the two ends
      // match, which is what the correct option says too, and the question
      // would have two right answers. The explanation argues from x = ±10,
      // the values the probe buttons actually hand over, rather than from
      // numbers nobody has seen.
      opts:[
        "x² is always ≥ 0, so it can only go up on both sides",
        "The sign of x doesn't affect the result: x² gives the same answer whether x is positive or negative",
        "x² grows faster the further out you go, and anything growing that fast has to head upward",
      ],
      correct:1,
      tip:"The ends are two inputs of opposite sign and enormous size. Whatever explains their match has to say what x² does to that sign, not where the outputs sit.",
      keep:<>An even power erases the sign of its input, so the far left and the far right become the same question.</>,
      wrongHint:"Positive, and growing fast, are both facts about the output. Neither mentions the one thing that differed between your probes. You put in 10 and −10, and the same number came back.",
      explain:<>
        <ExFacts dark={dark} accent={pal.sage} items={[
          { term:"x = 10", does:"Gives 100", note:"your probe far out to the right" },
          { term:"x = −10", does:"Gives 100 as well", note:"opposite input, identical output" },
        ]}/>
        <ExFormula dark={dark} accent={pal.sage} formula="(−x)² = x²"
          caption={<>The identity behind both probes. It holds for every x, not only the two you tested, which is why both ends rise together.</>}/>
      </>,
    },
    {
      degree:3, sign:1, scale:4, col:pal.warm, label:"x³",
      title:"Now x³. The ends go opposite ways. Why?",
      flavour:"work",
      bridge:"Same two inputs, one power higher, and the answers came back as opposites rather than twins. Say what the cube did to the minus sign.",
      question:"Left goes down, right goes up. What causes that?",
      opts:[
        "The left side of the graph is just a reflection of the right, so they must go opposite ways",
        "Cubing flips the sign: (−x)³ = −x³ for any x, so the left end and right end of the graph always pull in opposite directions",
        "Odd-degree polynomials always have at least one root, which forces the ends to separate",
      ],
      correct:1,
      tip:"x³ is symmetric about the origin and it has a root there, and both of those are true of x as well. Neither one, on its own, fixes a direction for either end.",
      keep:<>An odd power keeps the sign of its input, so the two ends are forced into opposite directions.</>,
      wrongHint:"Plug in x=10: you get 1000. Now plug in x=−10. You get −1000. That's not a reflection, it's an opposite.",
      explain:<>
        <ExFormula dark={dark} accent={pal.warm} formula="(−x)³ = −x³"
          caption={<>Your two probes are this identity in numbers: 1000 at x = 10, and exactly −1000 at x = −10.</>}/>
        <ExNote dark={dark} accent={pal.warm} label="Why we only look far out">
          The identity is true for <strong>every</strong> x, not just large ones. Large x is simply where
          the ends are, so it is the only place the picture can settle the question.
        </ExNote>
      </>,
    },
    {
      degree:2, sign:-1, scale:8, col:"#A32D2D", label:"−x²",
      title:"Now −x². Same curve, one minus sign out front.",
      flavour:"quick",
      bridge:"Two examples in, you can already say why x² sends both ends the same way and x³ does not. Nothing about this third graph is new except a minus sign out front, so account for it.",
      question:"x² had both ends going UP. −x² has both ends going DOWN. What does multiplying by −1 do to every output?",
      opts:[
        "It flips the sign of every output: what was +100 at x=10 is now −100",
        "It makes the polynomial grow more slowly toward the extremes",
        "It shifts the graph downward by 1 unit",
      ],
      correct:0,
      tip:"A downward shift moves every output by the same amount, and slower growth changes the gaps between them. Multiplying by −1 is neither of those moves.",
      keep:<>The leading sign flips the picture upside down and leaves the shape alone, which is why it only ever decides direction.</>,
      wrongHint:"You already have x² = 100 at x = 10. The minus out front does not reshape anything, it just sends that 100 to −100, and it does the same to every other output on the curve.",
      explain:<>
        <ExSteps dark={dark} accent="#A32D2D" steps={[
          <>At x = 10, x² is 100, so −x² is <strong>−100</strong>. At x = −10 the same thing happens, for the same reason.</>,
          <>Every output has been negated and nothing else about it has moved, so the curve you are looking at is x² <strong>reflected</strong> across the x-axis.</>,
        ]}/>
      </>,
    },
  ]

  function pick(i) {
    if(picks[step]!==undefined) return
    const right = i===stepData[step].correct
    tally.mark("step"+step, right)
    setPicks(p=>({...p,[step]:i}))
    if(right) {
      playSound("discover")
      setReactions(r=>({...r,[step]:randomVariant(CORRECT_LINES, correctRef)}))
      // The ContinueButton in the reveal below advances the step or the
      // phase: no auto setTimeout.
    } else {
      playSound("wrong")
      setReactions(r=>({...r,[step]:randomVariant(POLY_WRONG_LINES, wrongRef)}))
      later(()=>setPicks(p=>{const n={...p};delete n[step];return n}), 900)
    }
  }

  function probeVal(i, x) {
    const s = stepData[i]
    const iProbed = probed[i] || {}
    if(iProbed[10]!==undefined && iProbed[-10]!==undefined) return
    // `s.scale` is the SVG pixels-per-unit for the graph above, 8 for x² and
    // 4 for x³, so it has no business in the value printed on the probe
    // button: the probe is the value of the FUNCTION. Multiplied in, the
    // button reads "x² = 800" at x = 10 while the wrong-pick hint on the
    // same card says 1000 and the explanation says 100.
    const v = s.sign*Math.pow(x,s.degree)
    playSound("discover")
    setProbed(p=>({...p,[i]:{...(p[i]||{}),[x]:v}}))
  }

  // Every step from 0 to the current one is rendered permanently, past ones
  // as a compact done summary and only the active one interactive, so
  // nothing already answered is unmounted or swapped out. Driving both off a
  // single `current = stepData[step]` would replace each answered card with
  // the next one.
  function renderStepCard(i) {
    const s = stepData[i]
    const isPast = i < step
    const iProbed = probed[i] || {}
    const iBothProbed = iProbed[10]!==undefined && iProbed[-10]!==undefined
    const iAnswered = picks[i]===s.correct
    const iPts = makePts(s.degree, s.sign, s.scale)

    if (isPast) {
      // Compact, permanent summary: never removed, never re-collapsed.
      return (
        <motion.div key={`past-${i}`} initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
          style={{display:"flex",alignItems:"center",gap:"0.7rem",marginBottom:"0.6rem",
            padding:"0.6rem 0.9rem",borderRadius:11,
            background:dark?`${s.col}16`:`${s.col}0c`,border:`1.5px solid ${s.col}66`}}>
          <span style={{color:s.col,fontSize:"1.1rem",fontWeight:700,flexShrink:0}}>✓</span>
          <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",color:s.col,
            fontWeight:800,flexShrink:0}}>{s.label}</span>
          <span style={{fontSize:"1.08rem",color:pal.ink2,lineHeight:1.45}}>{s.opts[s.correct]}</span>
        </motion.div>
      )
    }

    return (
      <motion.div key={`active-${i}`} initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} style={{marginBottom:"1rem"}}>
        {/* Graph */}
        <motion.div key={`graph-${i}`}
          initial={{opacity:0,scale:0.96}} animate={{opacity:1,scale:1}}
          transition={{duration:0.35}}
          style={{background:dark?"#0a0906":"#f0ebe0",borderRadius:16,
            overflow:"hidden",marginBottom:"0.9rem",
            border:`2px solid ${s.col}55`,
            boxShadow:dark?"0 4px 24px rgba(0,0,0,0.4)":"0 4px 20px rgba(0,0,0,0.08)"}}>
          <svg viewBox={`0 0 ${W} ${H}`} width="100%">
            {[-2,0,2].map(v=>(
              <g key={v}>
                <line x1={W/2+v*(W/6)} y1={0} x2={W/2+v*(W/6)} y2={H}
                  stroke={dark?"#1a1714":"#e8e4da"} strokeWidth={1}/>
                <line x1={0} y1={H/2+v*25} x2={W} y2={H/2+v*25}
                  stroke={dark?"#1a1714":"#e8e4da"} strokeWidth={1}/>
              </g>
            ))}
            {/* "Both ends go up" is an observation about what the curve does
                far from the origin, so far from the origin has to be
                measured. makePts draws W/2 + x·(W/7) across and
                H/2 − (sign·xⁿ·scale) down, so one unit of the FUNCTION is
                exactly `scale` pixels tall: that, not the x scale, is what
                the y ticks are given, which is why x² at scale 8 numbers ±5
                while x³ at scale 4 numbers ±10. */}
            <Axes ox={W/2} oy={H/2} W={W} H={H} sx={W/7} sy={s.scale} dark={dark}/>
            {iPts.length>1&&(
              <motion.polyline key={`${i}`}
                initial={{opacity:0,pathLength:0}} animate={{opacity:1,pathLength:1}}
                transition={{duration:0.7,ease:"easeOut"}}
                points={iPts.join(' ')} fill="none"
                stroke={s.col} strokeWidth={2.5} strokeLinecap="round"/>
            )}
            {/* The curve's own equation is what the picture is of, so it is
                a chip at 24px, the largest thing in the frame, rather than a
                13px corner tag. */}
            <rect x={W-96} y={6} width={88} height={32} rx={9}
              fill={dark?`${s.col}2e`:`${s.col}18`} stroke={s.col} strokeWidth={1.5}/>
            <text x={W-52} y={29} fontSize={24} textAnchor="middle"
              fontFamily="Fraunces" fill={s.col} fontWeight="bold">
              {s.label}
            </text>
          </svg>
        </motion.div>

        {/* Everything from the banner down sits inside the arena panel, so
            the graph above reads as the lesson and the tinted, glowing block
            below it reads as the test. */}
        <Arena dark={dark} col={s.col}>
        {/* Observation title */}
        <motion.div key={`title-${i}`}
          initial={{opacity:0,y:4}} animate={{opacity:1,y:0}} transition={{delay:0.2}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:600,
            color:pal.ink,marginBottom:"0.7rem",lineHeight:1.5}}>{s.title}</div>
          {/* The label names the thing being decided, and the coach carries
              the per-question pointer. A label such as "Example 1 of 3" says
              where the reader is, not what the question is about. */}
          <ChallengeIntro dark={dark} accent={s.col} topic={`What ${s.label} does to the ends`}
            flavour={s.flavour} bridge={s.bridge} coachTip={s.tip}
            answered={picks[i]!==undefined}
            question={<QPrompt dark={dark} col={s.col}>{s.question}</QPrompt>}/>
        </motion.div>

        {/* Try it first: compute the value at x=10 and x=−10 by hand */}
        {!iAnswered&&!iBothProbed&&(
          <motion.div key={`probe-${i}`}
            initial={{opacity:0,y:6}} animate={{opacity:1,y:0}} transition={{delay:0.3}}
            style={{background:dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.03)",
              border:`1.5px solid ${s.col}55`,borderRadius:12,padding:"0.9rem 1rem",marginBottom:"0.7rem"}}>
            {/* The instruction is a pill: the buttons below already say "tap
                to compute" on their own face. */}
            <div style={{display:"flex",alignItems:"center",gap:"0.5rem",marginBottom:"0.75rem",
              flexWrap:"wrap"}}>
              <span style={{display:"inline-flex",alignItems:"center",gap:"0.45rem",
                fontFamily:"'DM Mono',monospace",fontSize:"0.92rem",fontWeight:800,
                letterSpacing:"0.08em",textTransform:"uppercase",color:s.col,
                background:dark?`${s.col}22`:`${s.col}12`,border:`1.5px solid ${s.col}`,
                borderRadius:20,padding:"0.36rem 0.95rem"}}>
                <motion.span animate={{scale:[1,1.25,1]}}
                  transition={{duration:1.5,repeat:Infinity,ease:"easeInOut"}}
                  style={{display:"inline-block"}}>👆</motion.span>
                Test both
              </span>
              <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink}}>
                compute {s.label} at each
              </span>
            </div>
            <div style={{display:"flex",gap:"0.6rem",flexWrap:"wrap"}}>
              {[10,-10].map(x=>{
                const done = iProbed[x]!==undefined
                return <motion.button key={x} whileHover={!done?{scale:1.05,y:-1}:{}} whileTap={{scale:0.95}}
                  onClick={()=>probeVal(i,x)}
                  style={{flex:"1 1 130px",padding:"0.75rem 0.6rem",borderRadius:10,cursor:done?"default":"pointer",
                    textAlign:"center",border:`2px solid ${done?s.col:pal.bdr}`,
                    background:done?dark?`${s.col}20`:`${s.col}12`:dark?"rgba(255,255,255,0.03)":"rgba(0,0,0,0.02)"}}>
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.05rem",fontWeight:700,color:pal.ink2}}>x = {x}</div>
                  <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.55rem",fontWeight:800,
                    color:done?s.col:pal.ink,marginTop:"0.25rem"}}>
                    {done ? `${s.label} = ${iProbed[x]}` : "tap to compute"}
                  </div>
                </motion.button>
              })}
            </div>
          </motion.div>
        )}

        {/* Options, unlocked once both values have been tested by hand */}
        {!iAnswered&&iBothProbed&&(
          <motion.div key={`opts-${i}`}
            initial={{opacity:0,y:6}} animate={{opacity:1,y:0}} transition={{duration:0.3}}>
            <OptRail dark={dark} label={picks[i]===undefined?`Pick one of ${s.opts.length}`:iAnswered?"Solved":"Try another"}/>
            <div style={OPT_GRID}>
            {s.opts.map((opt,oi)=>{
              const sel=picks[i]===oi, right=oi===s.correct
              const isCorrectPick=sel&&right, isWrongPick=sel&&!right
              const dimmed=picks[i]!==undefined&&!sel&&!iAnswered
              const {hue,style}=optStyle({dark,i:oi,isCorrectPick,isWrongPick,dimmed,locked:iAnswered})
              return <motion.button key={oi} {...optAnim(oi,isWrongPick,dimmed)}
                whileHover={!iAnswered?{y:-3,scale:1.02,boxShadow:`0 10px 24px ${hue}3d`}:{}}
                whileTap={!iAnswered?{scale:0.975}:{}} onClick={()=>pick(oi)}
                style={style}>
                <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",width:36,height:36,flexShrink:0,
                  fontWeight:800,display:"flex",alignItems:"center",justifyContent:"center",borderRadius:12,
                  background:isCorrectPick?pal.sage:isWrongPick?"#A32D2D":`${hue}1f`,
                  border:`1.5px solid ${isCorrectPick?pal.sage:isWrongPick?"#A32D2D":`${hue}80`}`,
                  color:(isCorrectPick||isWrongPick)?"#fff":hue}}>
                  {isCorrectPick?"✓":isWrongPick?"✗":String.fromCharCode(65+oi)}
                </span>
                <span style={{minWidth:0}}>{opt}</span>
              </motion.button>
            })}
            </div>
            {/* Every step carries a `wrongHint` written to catch the exact
                slip its own options invite, and this is where it is read. A
                wrong pick is the one place on this slide where a learner is
                stuck, so that is where the per-step pointer belongs. */}
            {picks[i]!==undefined&&!iAnswered&&(
              <CoachReaction dark={dark} solved={false} reaction={reactions[i]}
                explanation={s.wrongHint||"Still open. Pick again, and the working turns up as soon as it lands."}/>
            )}
          </motion.div>
        )}

        {/* Correct reveal: shows why, and stays visible once answered */}
        {iAnswered&&(
          <motion.div initial={{opacity:0,y:8,scale:0.97}} animate={{opacity:1,y:0,scale:1}}
            transition={{type:"spring",stiffness:280,damping:18}}
            style={{borderRadius:14,overflow:"hidden",
              boxShadow:dark?`0 4px 20px ${s.col}44`:`0 4px 16px ${s.col}22`}}>
            <div style={{background:s.col,padding:"0.8rem 1.1rem",
              fontFamily:"'Fraunces',serif",fontSize:"1.25rem",lineHeight:1.5,
              color:"#fff",fontWeight:700}}>
              ✓ {s.opts[s.correct]}
            </div>
            <div style={{padding:"0.85rem 1.1rem",
              background:dark?"rgba(20,16,12,0.85)":"rgba(255,252,245,0.97)",
              border:`1.5px solid ${s.col}`,borderTop:"none"}}>
              <CoachReaction dark={dark} solved reaction={reactions[i]} explanation={s.explain}
                takeaway={s.keep}
                style={{margin:0,border:"none",background:"transparent",padding:0}}/>
            </div>
            {step < stepData.length-1 ? (
              <ContinueButton dark={dark} onClick={()=>setStep(s2=>s2+1)} color={s.col} label="Got it, next example →"/>
            ) : (
              <ContinueButton dark={dark} onClick={()=>setPhase(1)} color={s.col} label="See the full rule →"/>
            )}
          </motion.div>
        )}
        </Arena>
      </motion.div>
    )
  }

  return <>
    {/* The coach line is one sentence, with no preamble. */}
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:"Three graphs, no formulas. Tell me what the ends are doing." },
    ]}/>
    <motion.div initial={{opacity:0,y:-10}} animate={{opacity:1,y:0}} transition={{duration:0.4}}>
      <SlideEyebrow dark={dark} color={pal.sage}>End Behavior</SlideEyebrow>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.16rem",fontWeight:800,letterSpacing:"-0.015em",
        color:pal.ink,lineHeight:1.25,marginBottom:"0.6rem"}}>
        The shape tells you{" "}<em style={{color:pal.sageT}}>everything</em>{" "}about the ends.
      </div>
    </motion.div>

    <motion.div initial={{opacity:0,x:-16}} animate={{opacity:1,x:0}} transition={{delay:0.2,duration:0.5}}
      style={{borderLeft:`4px solid ${pal.sage}`,paddingLeft:"0.9rem",marginBottom:"0.9rem"}}>
      <div style={{fontSize:"1.18rem",color:pal.ink,lineHeight:1.7}}>
        {/* The count lives in the pill and the claim keeps the sentence.
            Ending the claim with a promise to work it out one example at a
            time only repeats the progress bar and the three cards below. */}
        Two things decide where a polynomial goes at the extremes:
        the <strong style={{color:pal.sageT}}>degree</strong> and the{" "}
        <strong style={{color:pal.warmT}}>sign of the leading coefficient</strong>.
      </div>
      <div style={{display:"inline-flex",alignItems:"center",gap:"0.45rem",marginTop:"0.55rem",
        fontFamily:"'DM Mono',monospace",fontSize:"0.92rem",fontWeight:800,
        letterSpacing:"0.08em",textTransform:"uppercase",color:pal.sageT,
        background:dark?`${pal.sage}22`:`${pal.sage}12`,border:`1.5px solid ${pal.sage}`,
        borderRadius:20,padding:"0.32rem 0.9rem"}}>
        <motion.span animate={{scale:[1,1.22,1]}}
          transition={{duration:1.5,repeat:Infinity,ease:"easeInOut"}}
          style={{display:"inline-block"}}>👆</motion.span>
        One at a time
      </div>
    </motion.div>

    {phase===0&&(<>
      {/* Progress */}
      <div style={{display:"flex",gap:"0.4rem",marginBottom:"0.9rem",alignItems:"center"}}>
        {stepData.map((s,i)=>(
          <div key={i} style={{flex:1,height:4,borderRadius:2,
            background:i<step?pal.sage:i===step?`${pal.sage}44`:pal.bdr,
            transition:"background 0.4s"}}/>
        ))}
        <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.90rem",
          color:pal.ink2,marginLeft:"0.3rem"}}>{step+1}/3</span>
      </div>

      {stepData.slice(0, step+1).map((_,i)=>renderStepCard(i))}
    </>)}

    {/* Summary */}
    {phase>=1&&(
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.75rem",
          color:pal.ink,fontWeight:800,marginBottom:"0.7rem",letterSpacing:"-0.015em"}}>
          The rule you derived:
        </div>

        {/* A list of four rows is four things to remember. They are really
            two questions asked in order, and answering them in that order
            produces all four rows without any memorising, so the card states
            the rule and the table below shows the same content as the four
            cases it covers. */}
        <div style={{borderRadius:16,padding:"1.1rem 1.2rem",marginBottom:"0.9rem",
          border:`2px solid ${pal.sand}`,background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",fontWeight:800,
            letterSpacing:"0.1em",textTransform:"uppercase",color:pal.sandT,marginBottom:"0.5rem"}}>
            Two questions, in this order
          </div>
          <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(225px,1fr))",gap:"0.6rem"}}>
            <div style={{borderRadius:12,padding:"0.85rem 0.95rem",
              border:`2px solid ${pal.warm}`,background:dark?`${pal.warm}12`:`${pal.warm}08`}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:800,
                letterSpacing:"0.07em",textTransform:"uppercase",color:pal.warmT,marginBottom:"0.25rem"}}>
                1 · the sign of a
              </div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:800,
                color:pal.warmT,lineHeight:1.25,marginBottom:"0.3rem"}}>sets the right end</div>
              <div style={{fontSize:"1.15rem",color:pal.ink,lineHeight:1.6}}>
                Positive lead, right end goes <b style={{color:pal.warmT}}>up</b>. Negative, down.
                Nothing else touches it.
              </div>
            </div>
            <div style={{borderRadius:12,padding:"0.85rem 0.95rem",
              border:`2px solid ${pal.sage}`,background:dark?`${pal.sage}12`:`${pal.sage}08`}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:800,
                letterSpacing:"0.07em",textTransform:"uppercase",color:pal.sageT,marginBottom:"0.25rem"}}>
                2 · the parity of the degree
              </div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:800,
                color:pal.sageT,lineHeight:1.25,marginBottom:"0.3rem"}}>copies or mirrors it</div>
              <div style={{fontSize:"1.15rem",color:pal.ink,lineHeight:1.6}}>
                Even degree, the left end <b style={{color:pal.sageT}}>copies</b> the right. Odd
                degree, it does the <b style={{color:pal.sageT}}>opposite</b>.
              </div>
            </div>
          </div>
          <div style={{marginTop:"0.85rem",fontSize:"1.2rem",color:pal.ink,lineHeight:1.75}}>
            That is the whole thing. The four rows below are not four rules, they are these two
            questions answered in all four possible ways.
          </div>
        </div>

        <div style={{background:dark?"rgba(45,90,78,0.12)":"rgba(45,90,78,0.07)",
          borderRadius:14,padding:"1rem",marginBottom:"0.9rem",
          border:`2px solid ${pal.sage}`,
          boxShadow:dark?"0 4px 20px rgba(45,90,78,0.25)":"0 4px 14px rgba(45,90,78,0.12)"}}>
          <div style={{display:"flex",flexDirection:"column",gap:"0.5rem",marginBottom:"0.8rem"}}>
            {[
              {left:"Even degree + positive lead", right:"both ends → +∞", col:pal.sage},
              {left:"Even degree + negative lead", right:"both ends → −∞", col:pal.sage},
              {left:"Odd degree + positive lead",  right:"left −∞, right +∞", col:pal.warm},
              {left:"Odd degree + negative lead",  right:"left +∞, right −∞", col:pal.warm},
            ].map(({left,right,col},i)=>(
              <motion.div key={i}
                initial={{opacity:0,x:-8}} animate={{opacity:1,x:0}}
                transition={{delay:i*0.08,type:"spring",stiffness:260}}
                style={{display:"flex",alignItems:"center",
                  padding:"0.55rem 0.8rem",borderRadius:9,
                  background:dark?`${col}14`:`${col}09`,
                  border:`1.5px solid ${col}44`}}>
                <span style={{fontSize:"1.12rem",color:pal.ink,flex:1,lineHeight:1.45}}>{left}</span>
                <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
                  color:col,fontWeight:800,marginLeft:"0.5rem",textAlign:"right"}}>{right}</span>
              </motion.div>
            ))}
          </div>
          {/* The reason is the lead line and each consequence becomes its
              own chip, so a chip can be matched back against the three
              graphs just read. In one paragraph the reason and the three
              consequences run together. */}
          <div style={{borderTop:`1px solid ${pal.bdr}`,paddingTop:"0.7rem"}}>
            {/* Pulling the leading power out front makes the reason visible:
                every other coefficient ends up divided by a growing power of
                x, so the bracket walks to a and the polynomial behaves
                exactly like a·xⁿ. Asserting that the leading term dominates
                and offering x^100 against x^99 as intuition is a
                restatement, not a reason. Verified on the example shown:
                −3x⁴ + 2x − 7 = x⁴(−3 + 2/x³ − 7/x⁴), bracket → −3. */}
            <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.8,marginBottom:"0.7rem"}}>
              Why does only the top term get a vote? Pull it out front and watch what happens to
              everyone else.
            </div>
            <div style={{textAlign:"center",padding:"0.3rem 0 0.5rem"}}>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.75rem",fontWeight:800,
                color:pal.ink,lineHeight:1.4,letterSpacing:"-0.015em"}}>
                −3x⁴ + 2x − 7 = <span style={{color:pal.sageT}}>x⁴</span>
                <span style={{color:pal.ink2}}>(</span>
                <span style={{color:pal.warmT}}>−3</span> + 2/x³ − 7/x⁴
                <span style={{color:pal.ink2}}>)</span>
              </div>
            </div>
            <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.8,marginBottom:"0.7rem"}}>
              Send x off to infinity and <b style={{color:pal.ink2}}>2/x³</b> and{" "}
              <b style={{color:pal.ink2}}>7/x⁴</b> are crushed to nothing. The bracket walks to{" "}
              <b style={{color:pal.warmT}}>−3</b>, so far out the whole polynomial behaves like{" "}
              <b style={{color:pal.sageT}}>−3x⁴</b> and nothing else. Every other coefficient was
              divided into irrelevance, which is exactly why only the degree and the leading sign
              survive.
            </div>
            <div style={{display:"flex",flexDirection:"column",gap:"0.4rem"}}>
              {[
                {c:pal.sage,t:"Even power → same value for +x and −x → same direction both sides"},
                {c:pal.warm,t:"Odd power → opposite signs → ends pull apart"},
                {c:"#A32D2D",t:"Negative lead → flip everything vertically"},
              ].map(({c,t},i)=>(
                <div key={i} style={{padding:"0.55rem 0.85rem",borderRadius:9,
                  fontFamily:"'DM Mono',monospace",fontSize:"1.05rem",fontWeight:700,
                  color:c,lineHeight:1.5,
                  background:dark?`${c}18`:`${c}0c`,border:`1.5px solid ${c}55`}}>{t}</div>
              ))}
            </div>
          </div>
        </div>
        <SlideVerdict dark={dark}/>
        <LevelBadge dark={dark} label="Degree + leading sign → end behavior"/>
        <Next dark={dark} onClick={next}/>
      </motion.div>
    )}
  </>
}


function PolySlide3({next, dark}) {
  const tally = useSlideTallies()
  const pal = P(dark)
  const later = useTimers()   // deferred un-pick, cleared on unmount
  // Phase 0: the explanation, and the first root found with a hint
  // Phase 1: the second and third root tested by hand, 4 candidates shown
  // Phase 2: the MCQ on what factoring means
  // Phase 3: the reveal
  const [phase, setPhase] = useState(0)
  const [tested, setTested] = useState(new Set())
  const [found, setFound] = useState(new Set())
  const [lastVal, setLastVal] = useState(null)
  const [mcqAns, setMcqAns] = useState(null)
  const [mcqReaction, setMcqReaction] = useState("")
  const mcqCorrectRef = useRef(-1), mcqWrongRef = useRef(-1)

  const poly = x => x**3 - 6*x**2 + 11*x - 6
  // roots: 1, 2, 3
  // Phase 1 candidates: 2, 3, 4, 5 only, since 1 is already known to be a
  // root
  const phase1Candidates = [2, 3, 4, 5]

  useEffect(()=>{
    if(phase===0) return piPresence("reading", 5000)
    if(phase===1) return piPresence("exploring", 7000)
    if(phase===2) return piPresence("thinking_aloud", 4000)
    return ()=>piSilence()
  },[phase])

  function testCandidate(v) {
    const nt = new Set(tested); nt.add(v); setTested(nt)
    setLastVal(v)
    if(Math.abs(poly(v)) < 0.001 && !found.has(v)) {
      const nf = new Set(found); nf.add(v); setFound(nf)
      if(nf.size === 2) {
        coachSay("correct","And there it is. (x−1)(x−2)(x−3), fully split.")
        // No auto-advance: a manual Continue button reveals phase 2.
      } else {
        coachSay("correct","(x−"+v+") is a factor, zero remainder. One more.")
      }
      playSound("discover")
    }
  }

  function pickMcq(i) {
    if(mcqAns!==null) return
    setMcqAns(i)
    tally.mark("mcq", i===0)
    if(i===0) {
      playSound("discover")
      setMcqReaction(randomVariant(CORRECT_LINES, mcqCorrectRef))
      // No auto-advance: the ContinueButton below moves to phase 3.
    } else {
      playSound("wrong")
      setMcqReaction(randomVariant(POLY_WRONG_LINES, mcqWrongRef))
      later(()=>setMcqAns(null), 900)
    }
  }

  const lastResult = lastVal!==null ? poly(lastVal) : null
  const lastIsRoot = lastResult!==null && Math.abs(lastResult)<0.001
  const resColor = lastResult===null?pal.bdr:lastIsRoot?pal.sage:lastResult>0?pal.warm:"#A32D2D"

  return <>
    <motion.div initial={{opacity:0,y:-10}} animate={{opacity:1,y:0}} transition={{duration:0.4}}>
      <SlideEyebrow dark={dark} color={pal.warm}>Roots & Factoring</SlideEyebrow>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.16rem",fontWeight:800,letterSpacing:"-0.015em",
        color:pal.ink,lineHeight:1.25,marginBottom:"0.6rem"}}>
        Find a zero,
        <br/><em style={{color:pal.warmT}}>the polynomial cracks open.</em>
      </div>
    </motion.div>

    {/* The polynomial: large, warm, immediate */}
    <motion.div initial={{opacity:0,x:-16}} animate={{opacity:1,x:0}} transition={{delay:0.15,duration:0.5}}
      style={{borderLeft:`4px solid ${pal.warm}`,paddingLeft:"0.9rem",marginBottom:"0.9rem"}}>
      {/* This cubic is what the whole slide takes apart, so it reads at hero
          size rather than as one more line. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.3rem",
        color:pal.warmT,fontWeight:800,lineHeight:1.25,letterSpacing:"-0.02em"}}>
        p(x) = x³ − 6x² + 11x − 6
      </div>
    </motion.div>

    {/* The core insight, prominent rather than hidden in prose */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3,duration:0.4}}
      style={{background:dark?"rgba(200,96,42,0.1)":"rgba(200,96,42,0.06)",
        borderRadius:12,padding:"0.85rem 1rem",marginBottom:"0.9rem",
        border:`1.5px solid ${pal.warm}55`}}>
      {/* The rule at hero size, then what it means, then the plan, rather
          than all three inside one 1.08rem paragraph. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.9rem",fontWeight:800,
        color:pal.warmT,textAlign:"center",lineHeight:1.3,letterSpacing:"-0.02em",
        marginBottom:"0.5rem"}}>
        p(r) = 0 &nbsp;⟹&nbsp; p(x) = (x−r)·Q(x)
      </div>
      <div style={{fontSize:"1.18rem",color:pal.ink,lineHeight:1.8,marginBottom:"0.5rem"}}>
        The polynomial <em>splits</em>: (x−r) factors out cleanly and leaves a smaller
        polynomial Q(x) behind.
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,
        color:pal.warmT,lineHeight:1.5}}>
        Three roots, three factors, one clean factored form.
      </div>
    </motion.div>

    {/* The factor theorem is the most load-bearing idea in this module, so
        what it BUYS is stated rather than left implicit in an arrow that is
        then used. Two things, both immediate: every root found drops the
        degree by one, which is the only general ladder out of a high-degree
        polynomial, and a degree-n polynomial has at most n roots, because
        each distinct root spends one of the n degrees available. Verified:
        for distinct roots r₁ to r_k of p, the product of all the (x−rᵢ)
        divides p, so k ≤ deg p. */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.38,duration:0.4}}
      style={{borderRadius:16,padding:"1.1rem 1.2rem",marginBottom:"0.9rem",
        border:`2px solid ${pal.sand}`,background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",fontWeight:800,
        letterSpacing:"0.1em",textTransform:"uppercase",color:pal.sandT,marginBottom:"0.5rem"}}>
        Why this one rule carries the chapter
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.55rem",fontWeight:700,
        color:pal.ink,lineHeight:1.4,marginBottom:"0.85rem"}}>
        A root is not just a place where the graph touches down. It is{" "}
        <span style={{color:pal.sandT}}>one degree you get to spend.</span>
      </div>
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(225px,1fr))",gap:"0.6rem"}}>
        <div style={{borderRadius:12,padding:"0.85rem 0.95rem",
          border:`2px solid ${pal.warm}`,background:dark?`${pal.warm}12`:`${pal.warm}08`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.15rem",fontWeight:800,
            color:pal.warmT,marginBottom:"0.3rem"}}>it is a ladder down</div>
          <div style={{fontSize:"1.15rem",color:pal.ink,lineHeight:1.6}}>
            Pull out (x−r) and what is left, Q(x), has degree{" "}
            <b style={{color:pal.warmT}}>one lower</b>. A cubic you cannot solve becomes a
            quadratic you can. That is the only general escape route there is.
          </div>
        </div>
        <div style={{borderRadius:12,padding:"0.85rem 0.95rem",
          border:`2px solid ${pal.sage}`,background:dark?`${pal.sage}12`:`${pal.sage}08`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.15rem",fontWeight:800,
            color:pal.sageT,marginBottom:"0.3rem"}}>it caps the count</div>
          <div style={{fontSize:"1.15rem",color:pal.ink,lineHeight:1.6}}>
            Each distinct root costs one degree, and a degree-n polynomial only has n to give. So
            it can have <b style={{color:pal.sageT}}>at most n roots</b>, and you never have to
            wonder whether you missed one.
          </div>
        </div>
      </div>
      <div style={{marginTop:"0.85rem",fontSize:"1.2rem",color:pal.ink,lineHeight:1.8}}>
        Reach for it the instant a polynomial is too big to attack head on. There is no formula
        for a general quintic, and there never will be, but a single root found by any means at
        all, guessing included, hands you a quartic instead.
      </div>
      <div style={{marginTop:"0.6rem",fontSize:"1.18rem",color:pal.ink2,lineHeight:1.75}}>
        The cubic below has degree 3, so it can hold three roots and not one more. Watch the
        degree drain away as you find them.
      </div>
    </motion.div>

    {/* Phase 0: first root revealed, explained */}
    {phase===0&&(
      <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}} transition={{delay:0.45}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",
          color:pal.ink,fontWeight:700,marginBottom:"0.6rem",lineHeight:1.45}}>
          Let's verify: try x = 1.
        </div>
        <div style={{background:dark?"rgba(45,90,78,0.12)":"rgba(45,90,78,0.07)",
          borderRadius:12,padding:"0.9rem 1rem",marginBottom:"0.8rem",
          border:`2px solid ${pal.sage}`}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:700,
            color:pal.ink,lineHeight:1.75}}>
            p(1) = 1³ − 6·1² + 11·1 − 6
            <br/>
            &nbsp;&nbsp;&nbsp;&nbsp;= 1 − 6 + 11 − 6
            <br/>
            &nbsp;&nbsp;&nbsp;&nbsp;= <strong style={{color:pal.sageT,fontSize:"2rem"}}>0</strong>
          </div>
          <div style={{marginTop:"0.7rem",fontSize:"1.18rem",color:pal.ink,lineHeight:1.75}}>
            So <strong style={{color:pal.sageT}}>(x−1)</strong> divides p(x) exactly.
            Dividing it out: p(x) = (x−1)(x²−5x+6).
            Now find the two roots of <strong style={{color:pal.sageT}}>x²−5x+6</strong> →
          </div>
        </div>
        <motion.button whileHover={{ y:-2, boxShadow:`0 8px 26px ${pal.warm}66` }} whileTap={{scale:0.97}}
          onClick={()=>{ setPhase(1); coachSay("idle","Two roots are hiding in x²−5x+6, both somewhere in {2,3,4,5}.") }}
          style={{width:"100%",padding:"0.85rem",background:pal.warm,border:"none",
            borderRadius:12,color:"#fff",fontSize:"1.05rem",fontWeight:700,cursor:"pointer",
            boxShadow:`0 6px 20px ${pal.warm}44`,transition:"box-shadow 0.2s"}}>
          Find the other two roots →
        </motion.button>
      </motion.div>
    )}

    {/* Phase 1: test 4 candidates for the remaining 2 roots. phase>=1, so
        this stays appended even once phase 2's MCQ is revealed below */}
    {phase>=1&&(
      <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}>
        {/* Already found */}
        <div style={{display:"flex",gap:"0.5rem",marginBottom:"0.8rem",alignItems:"center"}}>
          <div style={{padding:"0.4rem 0.8rem",borderRadius:8,
            background:dark?"rgba(45,90,78,0.22)":"rgba(45,90,78,0.1)",
            border:`2px solid ${pal.sage}`,fontFamily:"'Fraunces',serif",
            fontSize:"1.3rem",color:pal.sageT,fontWeight:800}}>
            x=1 ✓
          </div>
          {Array.from(found).sort().map(r=>(
            <motion.div key={r}
              initial={{scale:0.7,opacity:0}} animate={{scale:1,opacity:1}}
              transition={{type:"spring",stiffness:320}}
              style={{padding:"0.4rem 0.8rem",borderRadius:8,
                background:dark?"rgba(45,90,78,0.22)":"rgba(45,90,78,0.1)",
                border:`2px solid ${pal.sage}`,fontFamily:"'Fraunces',serif",
                fontSize:"1.3rem",color:pal.sageT,fontWeight:800}}>
              x={r} ✓
            </motion.div>
          ))}
          {[...Array(2-found.size)].map((_,i)=>(
            <div key={i} style={{padding:"0.4rem 0.9rem",borderRadius:8,
              background:"transparent",border:`2px dashed ${pal.bdr}`,
              fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,color:pal.ink2}}>?</div>
          ))}
        </div>

        {/* The factored form sits here and BUILDS as each root is found: the
            two unknown factors show as (x−?) and fill in the instant one
            lands, so the polynomial cracking open is something watched
            rather than read about afterwards. */}
        <div style={{textAlign:"center",padding:"0.8rem 0.9rem",borderRadius:12,
          marginBottom:"0.75rem",border:`1.5px solid ${found.size>=2?pal.sage:pal.bdr}`,
          background:found.size>=2?(dark?"rgba(45,90,78,0.16)":"rgba(45,90,78,0.08)")
            :(dark?"rgba(255,255,255,0.03)":"rgba(0,0,0,0.02)")}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.95rem",fontWeight:800,
            lineHeight:1.3,letterSpacing:"-0.015em",color:pal.ink}}>
            p(x) = <span style={{color:pal.sageT}}>(x−1)</span>
            {[0,1].map(k=>{
              const r = Array.from(found).sort()[k]
              return <motion.span key={k} {...(r!==undefined?{initial:{scale:1.35},animate:{scale:1},
                transition:{type:"spring",stiffness:420,damping:17}}:{})}
                style={{display:"inline-block",color:r!==undefined?pal.sageT:pal.ink2,
                  opacity:r!==undefined?1:0.5}}>
                {r!==undefined?`(x−${r})`:"(x−?)"}
              </motion.span>
            })}
          </div>
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",
          color:pal.ink,fontWeight:700,marginBottom:"0.6rem",lineHeight:1.45}}>
          Which values make x²−5x+6 = 0?
        </div>

        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr 1fr",gap:"0.45rem",
          marginBottom:"0.8rem"}}>
          {phase1Candidates.map(v=>{
            const isFound = found.has(v)
            const isTested = tested.has(v) && !isFound
            return <motion.button key={v} whileHover={!isFound?{scale:1.08,y:-1}:{}} whileTap={{scale:0.93}}
              onClick={()=>testCandidate(v)}
              animate={isFound?{scale:[1,1.2,1]}:{}}
              transition={isFound?{type:"spring",stiffness:320}:{}}
              style={{padding:"0.7rem",borderRadius:10,cursor:"pointer",textAlign:"center",transition:"border-color 0.2s,background 0.2s",
                border:`2px solid ${isFound?pal.sage:isTested?"#A32D2D55":pal.bdr}`,
                background:isFound?dark?"rgba(45,90,78,0.25)":"rgba(45,90,78,0.1)":
                  isTested?dark?"rgba(163,45,45,0.08)":"rgba(163,45,45,0.04)":"transparent",
                fontFamily:"'Fraunces',serif",fontSize:"1.4rem",
                color:isFound?pal.sageT:isTested?pal.ink2:pal.ink,fontWeight:isFound?700:400}}>
              {v}
            </motion.button>
          })}
        </div>

        {lastVal!==null&&!lastIsRoot&&(
          <motion.div key={lastVal}
            initial={{opacity:0,y:4}} animate={{opacity:1,y:0}}
            style={{textAlign:"center",padding:"0.5rem",borderRadius:9,
              background:dark?"rgba(163,45,45,0.1)":"rgba(163,45,45,0.05)",
              border:"1.5px solid #A32D2D44",fontFamily:"'Fraunces',serif",
              fontSize:"1.4rem",fontWeight:700,color:"#A32D2D"}}>
            {/* The candidate is substituted in BOTH places. Left as a
                literal x² in the first, a tap on 4 prints "x²−5·4+6 = 2", an
                equation whose own left-hand side does not equal its
                right. */}
            {lastVal}²−5·{lastVal}+6 = {(lastVal**2-5*lastVal+6).toFixed(0)} ≠ 0
          </motion.div>
        )}

        {/* The same hunt in pictures, empty until the learner acts: each
            candidate tapped plants its own point, the two that are roots
            land on the axis and light up beside the x = 1 already proved
            above, and only once both are found does the curve sweep through
            every point that was planted. Drawn any earlier it would put
            three crossings on screen directly above the four buttons asking
            for two of them. The points are deliberately unlabelled: the
            readout above prints the QUADRATIC's value at that x while the
            plot is of the whole cubic, and two different numbers for one tap
            would confuse a picture whose only question is on the line or off
            it. */}
        <div style={{borderRadius:12,marginBottom:"0.75rem",padding:"0.7rem 0.75rem 0.8rem",
          border:`1.5px solid ${found.size>=2?pal.sage:pal.bdr}`,transition:"border-color 0.4s",
          background:dark?"rgba(255,255,255,0.02)":"rgba(0,0,0,0.015)"}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.85rem",fontWeight:800,
            letterSpacing:"0.1em",textTransform:"uppercase",marginBottom:"0.45rem",
            color:found.size>=2?pal.sageT:pal.ink2}}>
            {found.size>=2?"and that was the cubic all along":"what your taps are drawing"}
          </div>
          <RootPlot dark={dark} poly={poly} xMin={-0.8} xMax={5.6} yMax={8}
            accent={pal.warm} showCurve={found.size>=2}
            lit={[1,...Array.from(found)]}
            probes={Array.from(tested).filter(v=>!found.has(v))}/>
          <div style={{marginTop:"0.5rem",fontSize:"1.14rem",color:pal.ink,lineHeight:1.65}}>
            {found.size>=2
              ? <>It comes down through the axis at each of your{" "}
                  <b style={{color:pal.sageT}}>three green points</b> and meets it nowhere else in
                  this window. Between them it barely leaves the line, which is why the arithmetic
                  settled this and eyesight could not have.</>
              : <>Every value you try plants a point at its own height. A root is a point that lands{" "}
                  <b style={{color:pal.sageT}}>on the line itself</b>, not near it.</>}
          </div>
        </div>
        {found.size>=2&&phase<2&&<ContinueButton dark={dark} onClick={()=>setPhase(2)} color={pal.warm}
          label="Both found. What does that mean? →"/>}
      </motion.div>
    )}

    {/* Phase 2, the MCQ: phase>=2, so it stays appended below the root hunt
        above */}
    {phase>=2&&(
      <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}>
      <Arena dark={dark} col={pal.warm}>
        {/* Flavour `predict`: the factored form is revealed in phase 3,
            directly below this question, so the bridge asks rather than
            promising that form. Promising it tells the reader the hunt is
            already over. */}
        <ChallengeIntro dark={dark} accent={pal.warm} topic="What a root buys you" flavour="predict"
          bridge="Three numbers went in, three zeros came out, and you found every one by tapping. Say what that hunt actually earned you."
          coachTip="A root is a single number at which p vanishes. A factor is a whole expression that divides p exactly."
          answered={mcqAns!==null}
          question={<QPrompt dark={dark} col={pal.warm}>
            Roots at <span style={{color:pal.sageT}}>x = 1, 2, 3</span>. Now the key question:
            <br/>
            <span style={{color:pal.warmT}}>What did finding a root actually give you, algebraically?</span>
          </QPrompt>}/>
        {/* The hint separates the options by what each one lets you write */}
        <HintButton dark={dark} accent={pal.warm} hint={[
          <>One of the three is simply not true, so rule that one out first. Then separate the remaining two by what each of them lets you WRITE DOWN next.</>,
          <>Only one of them turns <strong>p(x) = 0 at x = r</strong> into a new expression for p itself.</>,
        ]}/>
        <OptRail dark={dark} label={mcqAns===null?"Pick one of 3":mcqAns===0?"Solved":"Try another"}/>
        <div style={OPT_GRID}>
        {[
          "Because each root r gives a factor (x−r), so p(x) splits into three linear pieces",
          "Because zeros tell you the x-intercepts, which helps sketch the graph",
          "Because roots are just points where p(x)=0, so they tell you nothing about the factors",
        ].map((opt,i)=>{
          const sel=mcqAns===i, right=i===0
          const isCorrectPick=sel&&right, isWrongPick=sel&&!right
          const solvedQ=mcqAns===0
          const dimmed=mcqAns!==null&&!sel&&!solvedQ
          const {hue,style}=optStyle({dark,i,isCorrectPick,isWrongPick,dimmed,locked:solvedQ})
          return <motion.button key={i} {...optAnim(i,isWrongPick,dimmed)}
            whileHover={!solvedQ?{y:-3,scale:1.02,boxShadow:`0 10px 24px ${hue}3d`}:{}}
            whileTap={!solvedQ?{scale:0.975}:{}} onClick={()=>pickMcq(i)}
            style={style}>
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
        <AnimatePresence>
          {mcqAns!==null&&(
            <CoachReaction dark={dark} solved={mcqAns===0} reaction={mcqReaction}
              takeaway={mcqAns===0 ? <>Roots and factors are the same information in two costumes. Finding either one hands you the other for free.</> : undefined}
              explanation={mcqAns===0
                ? <>
                    <ExSteps dark={dark} accent={pal.warm} steps={[
                      <>Each root r is a factor <strong>(x−r)</strong> waiting to be pulled out, so three roots hand you three linear factors.</>,
                      <>Three linear factors spend all <strong>3</strong> degrees the cubic had, so there is nothing left over and p collapses to <strong>(x−1)(x−2)(x−3)</strong>.</>,
                    ]}/>
                    <ExNote dark={dark} accent={pal.warm} label="About the option you did not pick">
                      The x-intercept reading is true too. It just leaves you with a picture, where this
                      one leaves you with a <strong>new expression</strong> you can keep working on.
                    </ExNote>
                  </>
                : "Still open. Pick again, and the working turns up as soon as it lands."}/>
          )}
        </AnimatePresence>
        {mcqAns===0&&phase<3&&<ContinueButton dark={dark} onClick={()=>setPhase(3)} color={pal.sage}/>}
      </Arena>
      </motion.div>
    )}

    {/* Phase 3: factored form reveal */}
    {phase>=3&&(
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}>
        <div style={{borderRadius:14,overflow:"hidden",marginBottom:"0.9rem",
          boxShadow:dark?"0 4px 20px rgba(45,90,78,0.3)":"0 4px 16px rgba(45,90,78,0.15)"}}>
          <div style={{background:pal.sage,padding:"0.85rem 1rem"}}>
            <motion.div initial={{scale:0.7,opacity:0}} animate={{scale:1,opacity:1}}
              transition={{type:"spring",stiffness:320,damping:16,delay:0.1}}
              style={{fontFamily:"'Fraunces',serif",fontSize:"2.15rem",letterSpacing:"-0.02em",
                color:"#fff",fontWeight:800,textAlign:"center"}}>
              p(x) = (x−1)(x−2)(x−3)
            </motion.div>
          </div>
          <div style={{background:dark?"rgba(45,90,78,0.12)":"rgba(45,90,78,0.07)",
            padding:"0.85rem 1rem",border:`2px solid ${pal.sage}`,borderTop:"none"}}>
            {/* Only the check stays, which is what this card is for. The
                line about roots and factors being the same information in
                two forms is word for word the takeaway the MCQ two blocks up
                already delivers as its point. */}
            <div style={{fontSize:"1.18rem",color:pal.ink,lineHeight:1.85}}>
              Each root became a factor. Multiply out: (x−1)(x−2)(x−3) = x³−6x²+11x−6. ✓
            </div>
          </div>
        </div>
        <SlideVerdict dark={dark}/>
        <LevelBadge dark={dark} label="Root at x=r → factor (x−r) → polynomial fully split"/>
        <Next dark={dark} onClick={next}/>
      </motion.div>
    )}
  </>
}


function PolySlide4({next, dark}) {
  const tally = useSlideTallies()
  const pal = P(dark)
  const later = useTimers()   // deferred un-pick, cleared on unmount
  const [phase, setPhase] = useState(0) // 0=briefing  1=build p/q lists  2=hunt  3=done
  const [tested, setTested] = useState(new Set())
  const [foundRoots, setFoundRoots] = useState(new Set())
  const [foundP, setFoundP] = useState(new Set())
  const [foundQ, setFoundQ] = useState(new Set())
  const [wrongFlashP, setWrongFlashP] = useState(null)
  const [wrongFlashQ, setWrongFlashQ] = useState(null)

  const poly = x => 2*x**3 - 3*x**2 - 11*x + 6
  const candidates = [1,-1,2,-2,3,-3,6,-6,0.5,-0.5,1.5,-1.5]
  const labels = {
    "1":"1","-1":"−1","2":"2","-2":"−2","3":"3","-3":"−3",
    "6":"6","-6":"−6","0.5":"½","-0.5":"−½","1.5":"³⁄₂","-1.5":"−³⁄₂"
  }

  const pOptions = [1,2,3,4,5,6]
  const pCorrect = new Set([1,2,3,6])
  const qOptions = [1,2,3,4]
  const qCorrect = new Set([1,2])
  const pDone = foundP.size === pCorrect.size
  const qDone = foundQ.size === qCorrect.size

  useEffect(()=>{
    if(phase===0) return piPresence("reading", 4000)
    if(phase===1) return piPresence("exploring", 6000)
    if(phase===2) return piPresence("exploring", 7000)
    return ()=>piSilence()
  },[phase])

  useEffect(()=>{
    if(pDone && qDone) {
      tally.mark("plist", true)
      playSound("discover")
      coachSay("correct", `Every p over every q, with a ± each: ${candidates.length} numbers, and the infinite search is over.`)
    }
  }, [pDone, qDone])

  function tapP(v) {
    if(foundP.has(v)) return
    if(pCorrect.has(v)) {
      playSound("discover")
      setFoundP(prev => new Set([...prev, v]))
    } else {
      playSound("wrong")
      tally.mark("plist", false)
      setWrongFlashP(v)
      later(()=>setWrongFlashP(w=>w===v?null:w), 450)
    }
  }
  function tapQ(v) {
    if(foundQ.has(v)) return
    if(qCorrect.has(v)) {
      playSound("discover")
      setFoundQ(prev => new Set([...prev, v]))
    } else {
      playSound("wrong")
      tally.mark("plist", false)
      setWrongFlashQ(v)
      later(()=>setWrongFlashQ(w=>w===v?null:w), 450)
    }
  }

  const [testedVals, setTestedVals] = useState({}) // key → p(v)
  function testCandidate(v) {
    const key = String(v)
    const pv = poly(v)
    const nt = new Set(tested); nt.add(key); setTested(nt)
    setTestedVals(prev=>({...prev,[key]:pv}))
    if(Math.abs(pv) < 0.01) {
      const nf = new Set(foundRoots); nf.add(v); setFoundRoots(nf)
      playSound("discover")
      coachSay("correct", nf.size===3
        ? "All three were on the list of 12. Not one slipped through."
        : `x=${labels[String(v)]} is a root. ${3-nf.size} more on the list.`)
      // No auto-advance: a manual Continue button reveals phase 3.
    } else {
      coachSay("idle", `p(${labels[String(v)]}) = ${pv.toFixed(1)}, not zero. Try another.`)
    }
  }

  return <>
    <motion.div initial={{opacity:0,y:-10}} animate={{opacity:1,y:0}} transition={{duration:0.4}}>
      <SlideEyebrow dark={dark} color={pal.sand}>Rational Root Theorem</SlideEyebrow>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.16rem",fontWeight:800,letterSpacing:"-0.015em",
        color:pal.ink,lineHeight:1.25,marginBottom:"0.6rem"}}>
        There are infinitely many rationals.
        <br/><em style={{color:pal.sandT}}>The theorem gives you 12.</em>
      </div>
    </motion.div>

    {phase===0&&(<>
      {/* Briefing: the goal and the tool, before any reading-heavy proof */}
      <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}} transition={{delay:0.15,duration:0.4}}
        style={{background:dark?"rgba(168,137,62,0.12)":"rgba(168,137,62,0.07)",
          borderRadius:14,padding:"1rem 1.1rem",marginBottom:"0.9rem",
          border:`2px solid ${pal.sand}`,
          boxShadow:dark?`0 4px 24px ${pal.sand}33`:`0 4px 20px ${pal.sand}22`}}>
{/* The polynomial under attack is the hero, and the impossible search and
            the theorem's two conditions each get their own block. Run
            together, the mission, the problem, the theorem and the plan sit
            in one box at 1.15/1.05rem. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.2rem",fontWeight:800,
          color:pal.sandT,textAlign:"center",lineHeight:1.25,letterSpacing:"-0.02em",
          marginBottom:"0.5rem"}}>
          2x³ − 3x² − 11x + 6
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,
          color:pal.ink,textAlign:"center",lineHeight:1.45,marginBottom:"0.75rem"}}>
          Find every rational root.
        </div>
        <div style={{fontSize:"1.18rem",color:pal.ink,lineHeight:1.8,marginBottom:"0.7rem"}}>
          Checking every fraction is impossible:{" "}
          <strong style={{color:"#A32D2D"}}>⅓, ¼, 17/5, −8/3 …</strong> forever.
        </div>
        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"0.6rem",marginBottom:"0.7rem"}}>
          {[
            {col:pal.sand,v:"p",sub:"divides the constant term"},
            {col:pal.warm,v:"q",sub:"divides the leading coefficient"},
          ].map(({col,v,sub},i)=>(
            <div key={i} style={{borderRadius:12,padding:"0.7rem 0.8rem",textAlign:"center",
              border:`2px solid ${col}`,background:dark?`${col}18`:`${col}0c`}}>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"2rem",fontWeight:800,
                color:col,lineHeight:1.15}}>{v}</div>
              <div style={{fontSize:"1.15rem",color:pal.ink,lineHeight:1.5}}>{sub}</div>
            </div>
          ))}
        </div>
        {/* The stage direction for the two taps that follow is not carried
            at the weight of the theorem beside it, or the loudest words in
            the briefing are the overhead. The button underneath already says
            what happens next. */}
        <div style={{fontSize:"1.18rem",color:pal.ink,lineHeight:1.8}}>
          Any rational root p/q has to satisfy <strong>both</strong> conditions at once, which is
          what turns an endless search into a short list.
        </div>
      </motion.div>

      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3,duration:0.4}}>
        <motion.button whileHover={{ y:-2, boxShadow:`0 8px 26px ${pal.sand}66` }} whileTap={{scale:0.97}}
          onClick={()=>{ setPhase(1); coachSay("idle","Constant term 6, leading coefficient 2: tap what divides each one.") }}
          style={{width:"100%",padding:"0.9rem",background:pal.sand,border:"none",
            borderRadius:12,color:"#fff",fontSize:"1.05rem",fontWeight:700,cursor:"pointer",
            boxShadow:`0 6px 20px ${pal.sand}44`,transition:"box-shadow 0.2s"}}>
          Build the candidate list →
        </motion.button>
      </motion.div>
    </>)}

    {phase===1&&(
      <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}>
        {/* The polynomial, prominent */}
        <div style={{textAlign:"center",fontFamily:"'Fraunces',serif",fontSize:"1.9rem",
          color:pal.sandT,fontWeight:800,marginBottom:"0.9rem",padding:"0.8rem",
          letterSpacing:"-0.015em",lineHeight:1.3,
          borderRadius:10,background:dark?"rgba(168,137,62,0.1)":"rgba(168,137,62,0.06)",
          border:`1.5px solid ${pal.sand}44`}}>
          p(x) = 2x³ − 3x² − 11x + 6
        </div>

        {/* p row: tap the divisors of the constant term, one tap each */}
        <div style={{marginBottom:"1rem"}}>
          {/* The instruction is the target number at size plus a two word
              pill; the grid below is self-evidently tappable. */}
          <div style={{display:"flex",alignItems:"baseline",gap:"0.6rem",flexWrap:"wrap",
            marginBottom:"0.55rem"}}>
            <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:800,
              color:pal.ink,lineHeight:1.4}}>
              Divisors of <span style={{color:pal.sandT}}>6</span>
            </span>
            <span style={{display:"inline-flex",alignItems:"center",gap:"0.45rem",
              fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",fontWeight:800,
              letterSpacing:"0.08em",textTransform:"uppercase",color:pal.sandT,
              background:dark?`${pal.sand}22`:`${pal.sand}12`,border:`1.5px solid ${pal.sand}`,
              borderRadius:20,padding:"0.3rem 0.85rem"}}>
              <motion.span animate={{scale:[1,1.25,1]}}
                transition={{duration:1.5,repeat:Infinity,ease:"easeInOut"}}
                style={{display:"inline-block"}}>👆</motion.span>
              Tap them all
            </span>
            <span style={{fontSize:"1.08rem",color:pal.ink2}}>your <strong>p</strong> list</span>
          </div>
          <div style={{display:"grid",gridTemplateColumns:"repeat(6,1fr)",gap:"0.4rem"}}>
            {pOptions.map(v=>{
              const isFound = foundP.has(v)
              const isWrong = wrongFlashP===v
              return <motion.button key={v} whileHover={!isFound?{scale:1.08,y:-1}:{}} whileTap={{scale:0.9}}
                onClick={()=>tapP(v)}
                animate={isFound?{scale:[1,1.2,1]}:isWrong?{x:[0,-5,5,-5,0]}:{}}
                transition={isWrong?{duration:0.35}:{type:"spring",stiffness:320}}
                style={{padding:"0.6rem 0.3rem",borderRadius:10,cursor:isFound?"default":"pointer",
                  textAlign:"center",transition:"border-color 0.2s,background 0.2s",
                  border:`2px solid ${isFound?pal.sand:isWrong?"#A32D2D":pal.bdr}`,
                  background:isFound?dark?"rgba(168,137,62,0.28)":"rgba(168,137,62,0.14)"
                    :isWrong?dark?"rgba(163,45,45,0.12)":"rgba(163,45,45,0.06)"
                    :dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.02)",
                  fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:isFound?800:600,
                  color:isFound?pal.sandT:isWrong?"#A32D2D":pal.ink}}>
                {v}
              </motion.button>
            })}
          </div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.05rem",fontWeight:700,
            color:foundP.size===pCorrect.size?pal.sandT:pal.ink2,marginTop:"0.45rem"}}>
            {foundP.size} of {pCorrect.size} found
          </div>
        </div>

        {/* q row: tap divisors of the leading coefficient */}
        <div style={{marginBottom:"0.9rem"}}>
          <div style={{display:"flex",alignItems:"baseline",gap:"0.6rem",flexWrap:"wrap",
            marginBottom:"0.55rem"}}>
            <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:800,
              color:pal.ink,lineHeight:1.4}}>
              Divisors of <span style={{color:pal.warmT}}>2</span>
            </span>
            <span style={{display:"inline-flex",alignItems:"center",gap:"0.45rem",
              fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",fontWeight:800,
              letterSpacing:"0.08em",textTransform:"uppercase",color:pal.warmT,
              background:dark?`${pal.warm}22`:`${pal.warm}12`,border:`1.5px solid ${pal.warm}`,
              borderRadius:20,padding:"0.3rem 0.85rem"}}>
              <motion.span animate={{scale:[1,1.25,1]}}
                transition={{duration:1.5,repeat:Infinity,ease:"easeInOut"}}
                style={{display:"inline-block"}}>👆</motion.span>
              Tap them all
            </span>
            <span style={{fontSize:"1.08rem",color:pal.ink2}}>your <strong>q</strong> list</span>
          </div>
          <div style={{display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:"0.4rem",maxWidth:280}}>
            {qOptions.map(v=>{
              const isFound = foundQ.has(v)
              const isWrong = wrongFlashQ===v
              return <motion.button key={v} whileHover={!isFound?{scale:1.08,y:-1}:{}} whileTap={{scale:0.9}}
                onClick={()=>tapQ(v)}
                animate={isFound?{scale:[1,1.2,1]}:isWrong?{x:[0,-5,5,-5,0]}:{}}
                transition={isWrong?{duration:0.35}:{type:"spring",stiffness:320}}
                style={{padding:"0.6rem 0.3rem",borderRadius:10,cursor:isFound?"default":"pointer",
                  textAlign:"center",transition:"border-color 0.2s,background 0.2s",
                  border:`2px solid ${isFound?pal.warm:isWrong?"#A32D2D":pal.bdr}`,
                  background:isFound?dark?"rgba(200,96,42,0.25)":"rgba(200,96,42,0.12)"
                    :isWrong?dark?"rgba(163,45,45,0.12)":"rgba(163,45,45,0.06)"
                    :dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.02)",
                  fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:isFound?800:600,
                  color:isFound?pal.warmT:isWrong?"#A32D2D":pal.ink}}>
                {v}
              </motion.button>
            })}
          </div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.05rem",fontWeight:700,
            color:foundQ.size===qCorrect.size?pal.warmT:pal.ink2,marginTop:"0.45rem"}}>
            {foundQ.size} of {qCorrect.size} found
          </div>
        </div>

        <AnimatePresence>
          {pDone&&qDone&&(
            <motion.div initial={{opacity:0,y:8,scale:0.97}} animate={{opacity:1,y:0,scale:1}}
              transition={{type:"spring",stiffness:280,damping:18}}>
              <div style={{display:"flex",alignItems:"center",gap:"0.5rem",marginBottom:"0.9rem",flexWrap:"wrap"}}>
                <div style={{padding:"0.35rem 0.75rem",borderRadius:7,
                  background:dark?`${pal.sand}20`:`${pal.sand}12`,border:`1.5px solid ${pal.sand}`,
                  fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.sandT,fontWeight:800}}>p ∈ {"{1,2,3,6}"}</div>
                <div style={{color:pal.ink2,fontSize:"1.1rem"}}>÷</div>
                <div style={{padding:"0.35rem 0.75rem",borderRadius:7,
                  background:dark?`${pal.warm}20`:`${pal.warm}12`,border:`1.5px solid ${pal.warm}`,
                  fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.warmT,fontWeight:800}}>q ∈ {"{1,2}"}</div>
                <div style={{color:pal.ink2,fontSize:"1.1rem"}}>=</div>
                <div style={{padding:"0.35rem 0.75rem",borderRadius:7,
                  background:dark?"rgba(45,90,78,0.2)":"rgba(45,90,78,0.1)",border:`1.5px solid ${pal.sage}`,
                  fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.sageT,fontWeight:800}}>{candidates.length} candidates</div>
              </div>
              <motion.button whileHover={{ y:-2, boxShadow:`0 8px 26px ${pal.sand}66` }} whileTap={{scale:0.97}}
                onClick={()=>setPhase(2)}
                style={{width:"100%",padding:"0.9rem",background:pal.sand,border:"none",
                  borderRadius:12,color:"#fff",fontSize:"1.05rem",fontWeight:700,cursor:"pointer",
                  boxShadow:`0 6px 20px ${pal.sand}44`,transition:"box-shadow 0.2s"}}>
                Start the hunt →
              </motion.button>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    )}

    {/* phase>=2 so the hunt stays appended below forever, even once the
        phase 3 reveal is shown */}
    {phase>=2&&(
      <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}>

        {/* The polynomial, as an anchor */}
        <div style={{textAlign:"center",fontFamily:"'Fraunces',serif",fontSize:"1.25rem",
          color:pal.sandT,fontWeight:700,marginBottom:"0.7rem",padding:"0.7rem",
          borderRadius:11,background:dark?"rgba(168,137,62,0.12)":"rgba(168,137,62,0.07)",
          border:`2px solid ${pal.sand}`,
          boxShadow:dark?`0 4px 20px ${pal.sand}33`:`0 4px 16px ${pal.sand}22`}}>
          p(x) = 2x³ − 3x² − 11x + 6
        </div>

        {/* List summary, compact */}
        <div style={{display:"flex",alignItems:"center",gap:"0.5rem",
          marginBottom:"0.8rem",flexWrap:"wrap"}}>
          <div style={{padding:"0.35rem 0.75rem",borderRadius:7,
            background:dark?`${pal.sand}20`:`${pal.sand}12`,
            border:`1.5px solid ${pal.sand}`,
            fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
            color:pal.sandT,fontWeight:800}}>p ∈ {"{1,2,3,6}"}</div>
          <div style={{color:pal.ink2,fontSize:"1.1rem"}}>÷</div>
          <div style={{padding:"0.35rem 0.75rem",borderRadius:7,
            background:dark?`${pal.warm}20`:`${pal.warm}12`,
            border:`1.5px solid ${pal.warm}`,
            fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
            color:pal.warmT,fontWeight:800}}>q ∈ {"{1,2}"}</div>
          <div style={{color:pal.ink2,fontSize:"1.1rem"}}>=</div>
          <div style={{padding:"0.35rem 0.75rem",borderRadius:7,
            background:dark?"rgba(45,90,78,0.2)":"rgba(45,90,78,0.1)",
            border:`1.5px solid ${pal.sage}`,
            fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
            color:pal.sageT,fontWeight:800}}>12 candidates</div>
        </div>

        {/* Instruction */}
        {/* The guarantee is the claim and reads at size; that each tap shows
            p(x) is overhead the buttons already announce with their own tap
            face, so it shrinks to a pill. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:800,
          color:pal.ink,lineHeight:1.45,marginBottom:"0.5rem"}}>
          Every rational root <em style={{color:pal.sageT}}>must</em> be one of these 12.
        </div>
        <div style={{display:"flex",alignItems:"center",gap:"0.6rem",flexWrap:"wrap",
          marginBottom:"0.8rem"}}>
          <span style={{display:"inline-flex",alignItems:"center",gap:"0.45rem",
            fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",fontWeight:800,
            letterSpacing:"0.08em",textTransform:"uppercase",color:pal.sageT,
            background:dark?`${pal.sage}22`:`${pal.sage}12`,border:`1.5px solid ${pal.sage}`,
            borderRadius:20,padding:"0.3rem 0.85rem"}}>
            <motion.span animate={{scale:[1,1.25,1]}}
              transition={{duration:1.5,repeat:Infinity,ease:"easeInOut"}}
              style={{display:"inline-block"}}>👆</motion.span>
            Find all three
          </span>
          <span style={{fontSize:"1.15rem",color:pal.ink2}}>each tap shows you p(x)</span>
        </div>
        {/* What tapping settles is the search itself, in both directions,
            and the second direction is the one worth naming: a grid that
            says only what to tap leaves that unsaid. */}
        <div style={{fontSize:"1.18rem",color:pal.ink2,lineHeight:1.75,marginBottom:"0.8rem"}}>
          Watch how many come back <b style={{color:"#A32D2D"}}>nonzero</b>. Twelve taps is the
          entire search: whatever this grid does not turn up{" "}
          <b style={{color:pal.ink}}>does not exist as a rational root</b>.
        </div>

        {/* Candidate grid, 3 columns, showing p(v) after a tap */}
        <div style={{display:"grid",gridTemplateColumns:"repeat(3,1fr)",
          gap:"0.45rem",marginBottom:"0.8rem"}}>
          {candidates.map(v=>{
            const key = String(v)
            const isFound = foundRoots.has(v)
            const isTested = tested.has(key) && !isFound
            const pv = testedVals[key]
            return <motion.button key={key} whileHover={!isFound?{scale:1.06,y:-1}:{}} whileTap={{scale:0.92}}
              onClick={()=>testCandidate(v)}
              animate={isFound?{scale:[1,1.18,1]}:{}}
              transition={isFound?{type:"spring",stiffness:320}:{}}
              style={{padding:"0.6rem 0.4rem",borderRadius:10,cursor:"pointer",
                textAlign:"center",position:"relative",
                border:`2px solid ${isFound?pal.sage:isTested?"#A32D2D55":pal.bdr}`,
                background:isFound
                  ?dark?"rgba(45,90,78,0.28)":"rgba(45,90,78,0.14)"
                  :isTested
                    ?dark?"rgba(163,45,45,0.12)":"rgba(163,45,45,0.06)"
                    :dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.02)",
                boxShadow:isFound?`0 0 14px ${pal.sage}66`:"none",
                transition:"all 0.2s"}}>
              <div style={{fontFamily:"'Fraunces',serif",
                fontSize:isFound?"1.6rem":"1.5rem",
                color:isFound?pal.sageT:isTested?pal.ink2:pal.ink,
                fontWeight:isFound?800:600,
                lineHeight:1.2}}>
                {labels[key]}
              </div>
              {isFound&&(
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",
                  color:pal.sageT,marginTop:"0.2rem",fontWeight:800}}>root ✓</div>
              )}
              {isTested&&pv!==undefined&&(
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.05rem",fontWeight:700,
                  color:"#A32D2D",marginTop:"0.2rem",opacity:0.9}}>
                  p={pv>0?"+":""}{pv.toFixed(1)}
                </div>
              )}
              {!isTested&&!isFound&&(
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",
                  color:pal.ink2,marginTop:"0.2rem",opacity:0.55}}>tap</div>
              )}
            </motion.button>
          })}
        </div>

        {/* Roots found */}
        {foundRoots.size>0&&(
          <div style={{display:"flex",gap:"0.5rem",justifyContent:"center",
            flexWrap:"wrap",marginBottom:"0.4rem"}}>
            {Array.from(foundRoots).sort().map(r=>(
              <motion.div key={r}
                initial={{scale:0.7,opacity:0}} animate={{scale:1,opacity:1}}
                transition={{type:"spring",stiffness:300}}
                style={{padding:"0.5rem 1rem",borderRadius:9,
                  background:dark?"rgba(45,90,78,0.25)":"rgba(45,90,78,0.12)",
                  border:`2px solid ${pal.sage}`,fontFamily:"'Fraunces',serif",
                  fontSize:"1.4rem",color:pal.sageT,fontWeight:800}}>
                x={labels[String(r)]} ✓
              </motion.div>
            ))}
            {foundRoots.size<3&&(
              <div style={{padding:"0.5rem 1rem",borderRadius:9,
                border:`2px dashed ${pal.bdr}`,fontFamily:"'Fraunces',serif",
                fontSize:"1.4rem",fontWeight:700,color:pal.ink2}}>
                {3-foundRoots.size} more
              </div>
            )}
          </div>
        )}
        {foundRoots.size>=3&&phase<3&&<ContinueButton dark={dark} onClick={()=>setPhase(3)} color={pal.sage}
          label="All three found. See why it's guaranteed →"/>}
      </motion.div>
    )}

    {phase>=3&&(
      <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}>
        <div style={{borderRadius:14,overflow:"hidden",marginBottom:"0.9rem",
          boxShadow:dark?"0 4px 20px rgba(45,90,78,0.3)":"0 4px 16px rgba(45,90,78,0.15)"}}>
          <div style={{background:pal.sage,padding:"0.8rem 1rem"}}>
            <motion.div initial={{scale:0.6,opacity:0}} animate={{scale:1,opacity:1}}
              transition={{type:"spring",stiffness:280,damping:14}}
              style={{fontFamily:"'Fraunces',serif",fontSize:"2.15rem",letterSpacing:"-0.02em",
                color:"#fff",fontWeight:800,textAlign:"center"}}>
              x = ½,  x = −2,  x = 3 ✓
            </motion.div>
          </div>
          <div style={{background:dark?"rgba(45,90,78,0.12)":"rgba(45,90,78,0.07)",
            padding:"0.85rem 1rem",border:`2px solid ${pal.sage}`,borderTop:"none"}}>
            <div style={{fontSize:"1.18rem",color:pal.ink,lineHeight:1.85}}>
              All three roots were in the 12 candidates, and the theorem{" "}
              <em>guarantees</em> that: if a rational root exists, it is on the list.
              <strong style={{color:pal.sageT}}> No guessing. No infinite search.</strong>
            </div>
          </div>
        </div>

        {/* Payoff: why it is guaranteed, once it is proved on a real case */}
        <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}
          style={{background:dark?"rgba(168,137,62,0.1)":"rgba(168,137,62,0.06)",
            borderRadius:12,padding:"0.9rem 1rem",marginBottom:"0.9rem",
            border:`1.5px solid ${pal.sand}55`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.92rem",
            color:pal.sandT,fontWeight:800,textTransform:"uppercase",letterSpacing:"0.08em",marginBottom:"0.45rem"}}>
            why it's guaranteed
          </div>
          {/* A lead line, then a card per half, colour matched to the p and
              q lists built by hand above. As six flat lines in one block the
              two halves of the argument, what p is forced to do and what q
              is forced to do, run together. */}
          <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.8,marginBottom:"0.75rem"}}>
            Plug p/q into the polynomial and multiply everything by q³ to clear the fractions.
            Now look at what each term is forced to carry.
          </div>
          <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(215px,1fr))",gap:"0.6rem"}}>
            <div style={{borderRadius:12,padding:"0.85rem 0.95rem",
              border:`2px solid ${pal.sand}`,background:dark?`${pal.sand}12`:`${pal.sand}08`}}>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.6rem",fontWeight:800,
                color:pal.sandT,lineHeight:1.2,marginBottom:"0.3rem"}}>p divides the constant</div>
              <div style={{fontSize:"1.15rem",color:pal.ink,lineHeight:1.6}}>
                Every term except the constant one now carries a factor of{" "}
                <b style={{color:pal.sandT}}>p</b>. For the sum to reach zero, the constant term has
                to be divisible by p as well.
              </div>
            </div>
            <div style={{borderRadius:12,padding:"0.85rem 0.95rem",
              border:`2px solid ${pal.warm}`,background:dark?`${pal.warm}12`:`${pal.warm}08`}}>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.6rem",fontWeight:800,
                color:pal.warmT,lineHeight:1.2,marginBottom:"0.3rem"}}>q divides the lead</div>
              <div style={{fontSize:"1.15rem",color:pal.ink,lineHeight:1.6}}>
                Every term except the leading one carries a factor of{" "}
                <b style={{color:pal.warmT}}>q</b>, by exactly the same argument, so the leading
                coefficient must be divisible by q.
              </div>
            </div>
          </div>
          <div style={{marginTop:"0.85rem",fontSize:"1.2rem",color:pal.ink,lineHeight:1.8}}>
            No exceptions, and that is what makes the theorem worth having. Note which way the
            guarantee points: <b style={{color:pal.sandT}}>every rational root is on the list</b>,
            not every number on the list is a root. Most of your 12 were not.
          </div>
          <div style={{marginTop:"0.6rem",fontSize:"1.18rem",color:pal.ink2,lineHeight:1.8}}>
            The negative result is the sharper half. Tap all twelve, find nothing, and you have
            not failed: you have <b style={{color:pal.ink}}>proved</b> this polynomial has no
            rational root at all, and that any root it does have is irrational.
          </div>
        </motion.div>

        <SlideVerdict dark={dark}/>
        <LevelBadge dark={dark} label="RRT: factors of constant ÷ factors of lead = all candidates"/>
        <Next dark={dark} onClick={next}/>
      </motion.div>
    )}
  </>
}



// ── PolySlide5: Vieta, read the roots off the coefficients ────────────────────
function PolySlide5({next, dark, onGoToPractice}) {
  const tally = useSlideTallies()
  const pal = P(dark)
  const later = useTimers()   // deferred un-pick, cleared on unmount
  // Phase 0: the numbers themselves, no hints, just a polynomial and its
  //          roots
  // Phase 1: verify on a second polynomial of the reader's choice, integer
  //          roots only
  // Phase 2: the Root Lab, two roots on live sliders and the polynomial
  //          building itself, then one confidence-check before the rule is
  //          named
  // Phase 3: use it blind, coefficients given, predict without solving
  // Phase 4: done
  const [phase, setPhase] = useState(0)
  const [noticed, setNoticed] = useState(null)

  // Phase 1: fixed set of nice polynomials with integer roots
  const poly1Options = [
    {b:-5, c:6,  r1:2, r2:3, label:"x²−5x+6"},
    {b:-7, c:10, r1:2, r2:5, label:"x²−7x+10"},
    {b:-8, c:15, r1:3, r2:5, label:"x²−8x+15"},
    {b:-6, c:8,  r1:2, r2:4, label:"x²−6x+8"},
  ]
  const [poly1Idx, setPoly1Idx] = useState(1) // default: second one (not same as phase 0)
  const [revealed1, setRevealed1] = useState(false)
  const p1 = poly1Options[poly1Idx]

  // Phase 2, the Root Lab: dial two roots and watch the polynomial build
  // itself live. The dials are a free, always-live, untargeted drag, and
  // reaching the confidence-check MCQ only requires having moved each of
  // them at least once. Landing on the exact target is a bonus payoff line,
  // never a requirement: gating advancement on a position or a tolerance is
  // what the standard forbids.
  const [r1, setR1] = useState(0)
  const [r2, setR2] = useState(0)
  const [r1Touched, setR1Touched] = useState(false)
  const [r2Touched, setR2Touched] = useState(false)
  const [mcqAns2, setMcqAns2] = useState(null)
  // This slide mounts two questions answered in sequence, the read of roots
  // against coefficients and the sum-and-product check further down.
  // Separate anti-repeat ref pairs would each stop only their own question
  // repeating, so the two could independently land on the identical reaction
  // line. One shared pair covers both.
  const sharedCorrectMsgRef = useRef(-1), sharedWrongMsgRef = useRef(-1)
  const [mcq2Reaction, setMcq2Reaction] = useState("")
  const mcq2CorrectRef = sharedCorrectMsgRef, mcq2WrongRef = sharedWrongMsgRef
  const TARGET_B = 1, TARGET_C = -12 // r1=3 with r2=-4 hits it; a bonus
  const labB = -(r1+r2)
  const labC = r1*r2
  const labMatched = labB===TARGET_B && labC===TARGET_C
  const bothTouched = r1Touched && r2Touched

  // Phase 3: predict from coefficients, 3 rounds, no sliders
  const predict3 = [
    {b:-11, c:28, sum:11, prod:28, label:"x²−11x+28"},
    {b:-9,  c:18, sum:9,  prod:18, label:"x²−9x+18"},
    {b:-13, c:40, sum:13, prod:40, label:"x²−13x+40"},
  ]
  const [p3answers, setP3Answers] = useState([{},{},{}])

  useEffect(()=>{
    if(phase===0) return piPresence("exploring", 5000)
    if(phase===1) return piPresence("thinking_aloud", 6000)
    if(phase===2) return piPresence("reading", 5000)
    return ()=>piSilence()
  },[phase])

  const [noticedReaction, setNoticedReaction] = useState("")
  const noticedCorrectRef = sharedCorrectMsgRef, noticedWrongRef = sharedWrongMsgRef

  function pickNoticed(i) {
    if(noticed!==null) return
    setNoticed(i)
    tally.mark("noticed", i===1)
    if(i===1) {
      playSound("discover")
      setNoticedReaction(randomVariant(CORRECT_LINES, noticedCorrectRef))
      // No auto-advance: the ContinueButton below moves to phase 1.
    } else {
      playSound("wrong")
      setNoticedReaction(randomVariant(POLY_WRONG_LINES, noticedWrongRef))
      later(()=>setNoticed(null), 900)
    }
  }

  function pickMcq2(i) {
    if(mcqAns2!==null) return
    setMcqAns2(i)
    tally.mark("mcq2", i===0)
    if(i===0) {
      playSound("discover")
      setMcq2Reaction(randomVariant(CORRECT_LINES, mcq2CorrectRef))
      // No auto-advance: the ContinueButton below moves to phase 3.
    } else {
      playSound("wrong")
      setMcq2Reaction(randomVariant(POLY_WRONG_LINES, mcq2WrongRef))
      later(()=>setMcqAns2(null), 900)
    }
  }

  return <>
    {/* The coach line is one sentence. */}
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:"The roots are hiding inside the coefficients. Go and get them." },
    ]}/>
    <motion.div initial={{opacity:0,y:-10}} animate={{opacity:1,y:0}} transition={{duration:0.4}}>
      <SlideEyebrow dark={dark} color={pal.sage}>Vieta's Formulas</SlideEyebrow>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.16rem",fontWeight:800,letterSpacing:"-0.015em",
        color:pal.ink,lineHeight:1.25,marginBottom:"0.7rem"}}>
        Something strange is hiding
        <br/><em style={{color:pal.sageT}}>inside these coefficients.</em>
      </div>
    </motion.div>

    {/* Phase 0: show the polynomial and its roots and let the reader notice.
        phase>=0 is always true, so this stays appended once answered */}
    {phase>=0&&(<>
      <motion.div initial={{opacity:0,x:-16}} animate={{opacity:1,x:0}} transition={{delay:0.2,duration:0.5}}
        style={{borderLeft:`4px solid ${pal.sage}`,paddingLeft:"0.9rem",marginBottom:"0.9rem"}}>
        <div style={{fontSize:"1.18rem",color:pal.ink,lineHeight:1.8}}>
          {/* The instruction to put the roots next to the coefficients
              belongs to the question two cards down, which opens with it.
              Here it would be the same instruction a second time, in the one
              place where it does nothing. */}
          A simple quadratic, with roots 2 and 3. Verify it if you like:
          (x−2)(x−3) = x²−5x+6. ✓
        </div>
      </motion.div>

      {/* The polynomial and its roots, with no hint about the connection */}
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.35,duration:0.4}}
        style={{background:dark?"#1a1510":"#faf7f2",borderRadius:14,
          padding:"1.2rem 1.4rem",marginBottom:"0.9rem",
          border:`1.5px solid ${pal.bdr}`,
          boxShadow:dark?"0 4px 24px rgba(0,0,0,0.4)":"0 4px 20px rgba(0,0,0,0.08)"}}>

        {/* The quadratic is the object here, so it is the hero. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.4rem",
          fontWeight:800,textAlign:"center",color:pal.ink,marginBottom:"1rem",
          letterSpacing:"-0.02em",lineHeight:1.2}}>
          x² − <span style={{color:pal.sageT}}>5</span>x + <span style={{color:pal.warmT}}>6</span>
        </div>

        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",
          gap:"0.5rem",marginBottom:"0.9rem"}}>
          {[
            {label:"leading", val:"a = 1",  col:pal.ink2},
            {label:"x coefficient", val:"b = −5", col:pal.sage},
            {label:"constant",  val:"c = 6",  col:pal.warm},
          ].map(({label,val,col})=>(
            <div key={label} style={{textAlign:"center",padding:"0.6rem 0.3rem",
              borderRadius:9,background:dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.03)",
              border:`1px solid ${pal.bdr}`}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.90rem",
                color:pal.ink2,marginBottom:"0.2rem",textTransform:"uppercase"}}>{label}</div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",
                color:col,fontWeight:800}}>{val}</div>
            </div>
          ))}
        </div>

        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"0.7rem"}}>
          {[
            {label:"root 1", val:"r₁ = 2", col:pal.sage},
            {label:"root 2", val:"r₂ = 3", col:pal.sage},
          ].map(({label,val,col})=>(
            <div key={label} style={{textAlign:"center",padding:"0.8rem 0.5rem",
              borderRadius:10,background:dark?`${col}14`:`${col}09`,
              border:`2px solid ${col}55`}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.90rem",
                color:pal.ink2,marginBottom:"0.2rem",textTransform:"uppercase"}}>{label}</div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.9rem",
                color:col,fontWeight:800}}>{val}</div>
            </div>
          ))}
        </div>
      </motion.div>

      <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}} transition={{delay:0.6}}>
      <Arena dark={dark} col={pal.sage}>
        {/* Flavour `quick`: two bits of arithmetic on 2 and 3, and no rule
            named yet for the learner to apply. */}
        <ChallengeIntro dark={dark} accent={pal.sage} topic="Roots against coefficients" flavour="quick"
          bridge="No rule has been handed to you yet. The card above simply laid the two roots beside the two coefficients, and that arrangement is the entire hint you are getting."
          coachTip="Both roots are positive and yet b is −5, so no relation here can be a bare match of digits. Something in it has to supply that minus sign."
          answered={noticed!==null}
          question={<QPrompt dark={dark} col={pal.sage}>
            Put the roots <span style={{color:pal.sageT}}>2</span> and{" "}
            <span style={{color:pal.sageT}}>3</span> next to the coefficients{" "}
            <span style={{color:pal.sageT}}>b = −5</span> and{" "}
            <span style={{color:pal.warmT}}>c = 6</span>. What do you notice?
          </QPrompt>}/>
        {/* The hint points at the arithmetic to try and stops there.
            Telling the reader to expand (x−2)(x−3) hands over the
            explanation's own argument before the question. */}
         <HintButton dark={dark} accent={pal.sage} hint={[
           <>Do the two easiest things you can do to 2 and 3, and write both results down.</>,
           <>Now hunt for each result among <strong>b = −5</strong> and <strong>c = 6</strong>, signs included.</>,
         ]}/>
        <OptRail dark={dark} label={noticed===null?"Pick one of 3":noticed===1?"Solved":"Try another"}/>
        <div style={OPT_GRID}>
        {[
          "c=6 is larger than b=−5, so the roots must be close together",
          "2+3=5 which matches −b, and 2×3=6 which matches c exactly",
          "The roots are both positive, which explains why all coefficients are positive or negative",
        ].map((opt,i)=>{
          const sel=noticed===i, right=i===1
          const isCorrectPick=sel&&right, isWrongPick=sel&&!right
          const solvedQ=noticed===1
          const dimmed=noticed!==null&&!sel&&!solvedQ
          const {hue,style}=optStyle({dark,i,isCorrectPick,isWrongPick,dimmed,locked:solvedQ})
          return <motion.button key={i} {...optAnim(i,isWrongPick,dimmed)}
            whileHover={!solvedQ?{y:-3,scale:1.02,boxShadow:`0 10px 24px ${hue}3d`}:{}}
            whileTap={!solvedQ?{scale:0.975}:{}} onClick={()=>pickNoticed(i)}
            style={style}>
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
        <AnimatePresence>
          {noticed!==null&&(
            <CoachReaction dark={dark} solved={noticed===1} reaction={noticedReaction}
              takeaway={noticed===1 ? <>The roots are already sitting inside the coefficients, as their sum and their product. You do not have to solve anything to read them out.</> : undefined}
              explanation={noticed===1
                ? <>
                    <ExFacts dark={dark} accent={pal.sage} items={[
                      { term:"2 + 3 = 5", does:"That is −b", note:"b is −5, so the sum turns up with its sign flipped" },
                      { term:"2 × 3 = 6", does:"That is c", note:"the product lands on the constant term untouched", color:pal.warmT },
                    ]}/>
                    <ExNote dark={dark} accent={pal.sage} label="Why it is not a coincidence">
                      Expanding <strong>(x−2)(x−3)</strong> builds the middle coefficient out of the sum and the
                      constant out of the product. The pattern was assembled by the multiplication itself.
                    </ExNote>
                  </>
                : "Still open. Pick again, and the working turns up as soon as it lands."}/>
          )}
        </AnimatePresence>
        {noticed===1&&phase<1&&<ContinueButton dark={dark} onClick={()=>setPhase(1)} color={pal.sage}/>}
      </Arena>
      </motion.div>
    </>)}

    {/* Phase 1: check a second polynomial, integer roots only, reader's
        choice. phase>=1, so it stays appended below phase 0 */}
    {phase>=1&&(<>
      <motion.div initial={{opacity:0,x:-16}} animate={{opacity:1,x:0}} transition={{duration:0.4}}
        style={{borderLeft:`4px solid ${pal.sage}`,paddingLeft:"0.9rem",marginBottom:"0.9rem"}}>
        {/* The doubt is the idea; the stage directions for the four buttons
            directly below are a pill, because the buttons announce
            themselves. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:700,
          color:pal.ink,lineHeight:1.45}}>
          One case could be a fluke.
        </div>
        <div style={{display:"inline-flex",alignItems:"center",gap:"0.45rem",marginTop:"0.5rem",
          fontFamily:"'DM Mono',monospace",fontSize:"0.92rem",fontWeight:800,
          letterSpacing:"0.08em",textTransform:"uppercase",color:pal.sageT,
          background:dark?`${pal.sage}22`:`${pal.sage}12`,border:`1.5px solid ${pal.sage}`,
          borderRadius:20,padding:"0.32rem 0.9rem"}}>
          <motion.span animate={{scale:[1,1.22,1]}}
            transition={{duration:1.5,repeat:Infinity,ease:"easeInOut"}}
            style={{display:"inline-block"}}>👆</motion.span>
          Pick another
        </div>
      </motion.div>

      {/* Polynomial selector: 4 buttons, not sliders */}
      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"0.5rem",marginBottom:"0.9rem"}}>
        {poly1Options.map((p,i)=>(
          i===0 ? null : // skip the one already used in phase 0
          <motion.button key={i} whileHover={poly1Idx!==i?{scale:1.03,y:-1}:{}} whileTap={{scale:0.97}}
            onClick={()=>{ setPoly1Idx(i); setRevealed1(false) }}
            style={{padding:"0.8rem",borderRadius:11,cursor:"pointer",transition:"border-color 0.2s,background 0.2s",
              border:`2px solid ${poly1Idx===i?pal.sage:pal.bdr}`,
              background:poly1Idx===i?dark?"rgba(45,90,78,0.18)":"rgba(45,90,78,0.1)":dark?"rgba(255,255,255,0.03)":"rgba(0,0,0,0.02)",
              fontFamily:"'Fraunces',serif",fontSize:"1.4rem",
              color:poly1Idx===i?pal.sageT:pal.ink,fontWeight:poly1Idx===i?800:600}}>
            {p.label}
          </motion.button>
        ))}
      </div>

      {/* Show selected polynomial cleanly */}
      <motion.div key={poly1Idx}
        initial={{opacity:0,y:4}} animate={{opacity:1,y:0}}
        style={{background:dark?"#1a1510":"#faf7f2",borderRadius:14,
          padding:"1rem 1.2rem",marginBottom:"0.8rem",
          border:`1.5px solid ${pal.bdr}`}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.2rem",letterSpacing:"-0.02em",
          fontWeight:800,textAlign:"center",color:pal.ink,marginBottom:"0.7rem",lineHeight:1.25}}>
          x² − <span style={{color:pal.sageT}}>{-p1.b}</span>x + <span style={{color:pal.warmT}}>{p1.c}</span>
        </div>

        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"0.5rem",marginBottom:"0.7rem"}}>
          {[{label:"b",val:p1.b,col:pal.sage},{label:"c",val:p1.c,col:pal.warm}].map(({label,val,col})=>(
            <div key={label} style={{textAlign:"center",padding:"0.5rem",borderRadius:8,
              border:`1.5px solid ${col}44`,background:dark?`${col}10`:`${col}07`}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.90rem",color:pal.ink2,textTransform:"uppercase"}}>{label} =</div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",color:col,fontWeight:800}}>{val}</div>
            </div>
          ))}
        </div>

        {!revealed1&&(
          <motion.button whileHover={{ y:-2, boxShadow:`0 6px 18px ${pal.sage}44` }} whileTap={{scale:0.97}} onClick={()=>setRevealed1(true)}
            style={{width:"100%",padding:"0.75rem",background:pal.sage,border:"none",
              borderRadius:10,color:"#fff",fontSize:"1.05rem",fontWeight:700,cursor:"pointer",transition:"box-shadow 0.2s"}}>
            Show me the roots →
          </motion.button>
        )}

        {revealed1&&(
          <motion.div initial={{opacity:0,y:4}} animate={{opacity:1,y:0}}>
            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"0.5rem",marginBottom:"0.7rem"}}>
              {[{label:"r₁",val:p1.r1},{label:"r₂",val:p1.r2}].map(({label,val})=>(
                <div key={label} style={{textAlign:"center",padding:"0.6rem",borderRadius:9,
                  background:dark?"rgba(45,90,78,0.14)":"rgba(45,90,78,0.08)",
                  border:`2px solid ${pal.sage}55`}}>
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.90rem",color:pal.ink2}}>{label} =</div>
                  <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.9rem",color:pal.sageT,fontWeight:800}}>{val}</div>
                </div>
              ))}
            </div>

            {/* Now check: show sum and product with the coefficients */}
            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"0.5rem"}}>
              {[
                {left:`${p1.r1}+${p1.r2}=${p1.r1+p1.r2}`, right:`−b = ${-p1.b}`, match:p1.r1+p1.r2===-p1.b, col:pal.sage, label:"sum"},
                {left:`${p1.r1}×${p1.r2}=${p1.r1*p1.r2}`, right:`c = ${p1.c}`, match:p1.r1*p1.r2===p1.c, col:pal.warm, label:"product"},
              ].map(({left,right,match,col,label})=>(
                <motion.div key={label}
                  initial={{scale:0.9,opacity:0}} animate={{scale:1,opacity:1}}
                  transition={{type:"spring",stiffness:260}}
                  style={{padding:"0.6rem 0.5rem",borderRadius:10,textAlign:"center",
                    background:dark?`${col}15`:`${col}09`,
                    border:`2px solid ${match?col:pal.bdr}`}}>
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.15rem",color:pal.ink,fontWeight:700,marginBottom:"0.25rem"}}>{left}</div>
                  <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.45rem",
                    color:match?col:"#A32D2D",fontWeight:800}}>
                    {match?"= ":"≠ "}{right} {match?"✓":""}
                  </div>
                </motion.div>
              ))}
            </div>
          </motion.div>
        )}
      </motion.div>

      {revealed1&&p1.r1+p1.r2===-p1.b&&(
        <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.55rem",color:pal.ink,
            fontWeight:800,marginBottom:"0.55rem",lineHeight:1.4,letterSpacing:"-0.015em"}}>
            It holds again.
            <br/><span style={{color:pal.sageT}}>There's a reason.</span>
          </div>
          <motion.button whileHover={{ y:-2, boxShadow:`0 8px 26px ${pal.sage}66` }} whileTap={{scale:0.97}} onClick={()=>setPhase(2)}
            style={{width:"100%",padding:"0.85rem",background:pal.sage,border:"none",
              borderRadius:12,color:"#fff",fontSize:"1.05rem",fontWeight:700,cursor:"pointer",
              boxShadow:`0 6px 20px ${pal.sage}44`,transition:"box-shadow 0.2s"}}>
            Show me why it always works →
          </motion.button>
        </motion.div>
      )}
    </>)}

    {/* Phase 2, the Root Lab: dial two roots, watch the polynomial build */}
    {/* phase>=2 so it stays appended below phases 0-1 forever */}
    {phase>=2&&(<>
      <motion.div initial={{opacity:0,x:-16}} animate={{opacity:1,x:0}} transition={{duration:0.4}}
        style={{borderLeft:`4px solid ${pal.sage}`,paddingLeft:"0.9rem",marginBottom:"0.9rem"}}>
        {/* The goal at size plus a two word pill, with the dials below
            carrying the affordance. Three lines of stage directions, to
            forget the algebra, turn the dials, watch it build and maybe land
            on a target, say what the controls already say. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:800,
          color:pal.ink,lineHeight:1.45,marginBottom:"0.5rem"}}>
          Place two roots. Watch the polynomial write itself.
        </div>
        <div style={{display:"flex",alignItems:"center",gap:"0.6rem",flexWrap:"wrap"}}>
          <span style={{display:"inline-flex",alignItems:"center",gap:"0.45rem",
            fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",fontWeight:800,
            letterSpacing:"0.08em",textTransform:"uppercase",color:pal.sageT,
            background:dark?`${pal.sage}22`:`${pal.sage}12`,border:`1.5px solid ${pal.sage}`,
            borderRadius:20,padding:"0.3rem 0.85rem"}}>
            <motion.span animate={{x:[0,5,0]}}
              transition={{duration:1.5,repeat:Infinity,ease:"easeInOut"}}
              style={{display:"inline-block"}}>↔</motion.span>
            Drag both
          </span>
          <span style={{fontSize:"1.08rem",color:pal.ink2}}>
            bonus target: <strong style={{color:pal.sageT}}>x² + x − 12</strong>
          </span>
        </div>
      </motion.div>

      <div style={{background:dark?"#1a1510":"#faf7f2",borderRadius:14,
        border:`2px solid ${labMatched?pal.sage:pal.bdr}`,padding:"1.1rem",marginBottom:"0.9rem",
        transition:"border-color 0.3s",
        boxShadow:dark?"0 4px 24px rgba(0,0,0,0.4)":"0 4px 20px rgba(0,0,0,0.08)"}}>

        <div style={{marginBottom:"0.9rem"}}>
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"baseline",
            fontFamily:"'DM Mono',monospace",fontSize:"1.05rem",fontWeight:700,
            color:pal.ink2,marginBottom:"0.35rem"}}>
            <span>r₁ · first root</span>
            <motion.span key={r1} initial={{scale:1.3}} animate={{scale:1}}
              transition={{type:"spring",stiffness:420,damping:17}}
              style={{display:"inline-block",color:pal.sageT,fontWeight:800,
                fontFamily:"'Fraunces',serif",fontSize:"1.7rem"}}>{r1}</motion.span>
          </div>
          <FancyRange value={r1} min={-6} max={6} step={1} color={pal.sage} dark={dark}
            onChange={e=>{ setR1(Number(e.target.value)); setR1Touched(true) }}/>
        </div>

        <div style={{marginBottom:"1rem"}}>
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"baseline",
            fontFamily:"'DM Mono',monospace",fontSize:"1.05rem",fontWeight:700,
            color:pal.ink2,marginBottom:"0.35rem"}}>
            <span>r₂ · second root</span>
            <motion.span key={r2} initial={{scale:1.3}} animate={{scale:1}}
              transition={{type:"spring",stiffness:420,damping:17}}
              style={{display:"inline-block",color:pal.warmT,fontWeight:800,
                fontFamily:"'Fraunces',serif",fontSize:"1.7rem"}}>{r2}</motion.span>
          </div>
          <FancyRange value={r2} min={-6} max={6} step={1} color={pal.warm} dark={dark}
            onChange={e=>{ setR2(Number(e.target.value)); setR2Touched(true) }}/>
        </div>

        {/* Number-line preview: both roots plotted live on the same axis the
            sliders scan, so the sum and the product are not only numbers
            below. The two points slide toward or away from each other as
            they are dragged, which is what drives b and c. */}
        {/* The sum is exactly twice the midpoint of the two roots, so the
            midpoint is drawn as a sand tick that tracks it live and carries
            its own value: without it nothing on the line stands for the SUM,
            and "b equals minus the sum" has no referent while dragging. Sand
            here and sand on the sum card below. */}
        <svg viewBox="0 0 280 62" width="100%" style={{display:"block",marginBottom:"0.8rem"}}>
          <line x1={10} y1={30} x2={270} y2={30} stroke={dark?"#3a3028":"#c8c0b4"} strokeWidth={1.5}/>
          {[-6,-4,-2,0,2,4,6].map(t=>(
            <line key={t} x1={10+(t+6)*(260/12)} y1={26} x2={10+(t+6)*(260/12)} y2={34}
              stroke={dark?"#3a3028":"#c8c0b4"} strokeWidth={1}/>
          ))}
          <text x={10} y={56} fontSize={12} fontFamily="DM Mono" fontWeight="bold" fill={pal.ink2}>−6</text>
          <text x={10+6*(260/12)-7} y={56} fontSize={12} fontFamily="DM Mono" fontWeight="bold" fill={pal.ink2}>0</text>
          <text x={256} y={56} fontSize={12} fontFamily="DM Mono" fontWeight="bold" fill={pal.ink2}>6</text>
          {/* the span between the roots, and its midpoint = (r₁+r₂)/2 */}
          {/* Every animated attribute also carries the current value
              statically. Supplied ONLY through `animate`, x1/x2/cx/x are
              missing from the element until framer's first commit, SVG reads
              a missing attribute as 0 and a stale value survives a re-mount,
              so the two root dots and the midpoint line spend the first
              frame stacked at the left edge instead of on their values. The
              static value is also what the element falls back to if the
              animation never runs. */}
          <motion.line initial={{x1:10+(Math.min(r1,r2)+6)*(260/12),x2:10+(Math.max(r1,r2)+6)*(260/12)}} x1={10+(Math.min(r1,r2)+6)*(260/12)} x2={10+(Math.max(r1,r2)+6)*(260/12)}
            animate={{x1:10+(Math.min(r1,r2)+6)*(260/12), x2:10+(Math.max(r1,r2)+6)*(260/12)}}
            transition={{type:"spring",stiffness:300,damping:24}}
            y1={30} y2={30} stroke={pal.sand} strokeWidth={4} opacity={0.35} strokeLinecap="round"/>
          <motion.line initial={{x1:10+((r1+r2)/2+6)*(260/12),x2:10+((r1+r2)/2+6)*(260/12)}} x1={10+((r1+r2)/2+6)*(260/12)} x2={10+((r1+r2)/2+6)*(260/12)}
            animate={{x1:10+((r1+r2)/2+6)*(260/12), x2:10+((r1+r2)/2+6)*(260/12)}}
            transition={{type:"spring",stiffness:300,damping:24}}
            y1={10} y2={44} stroke={pal.sand} strokeWidth={2} strokeDasharray="5,4"/>
          <motion.text x={10+((r1+r2)/2+6)*(260/12)}
            animate={{x:10+((r1+r2)/2+6)*(260/12)}}
            transition={{type:"spring",stiffness:300,damping:24}}
            y={8} fontSize={12} textAnchor="middle" fontFamily="DM Mono"
            fill={pal.sand} fontWeight="bold">midpoint {(r1+r2)/2}</motion.text>
          <motion.circle initial={{cx:10+(r1+6)*(260/12)}} cx={10+(r1+6)*(260/12)}
            animate={{cx:10+(r1+6)*(260/12)}} transition={{type:"spring",stiffness:300,damping:24}}
            cy={30} r={8} fill={pal.sage} stroke={dark?"#0a0906":"#fff"} strokeWidth={2}/>
          <motion.circle initial={{cx:10+(r2+6)*(260/12)}} cx={10+(r2+6)*(260/12)}
            animate={{cx:10+(r2+6)*(260/12)}} transition={{type:"spring",stiffness:300,damping:24}}
            cy={30} r={8} fill={pal.warm} stroke={dark?"#0a0906":"#fff"} strokeWidth={2}/>
        </svg>

        {/* Two colour matched readout cards, so the numbers the rule talks
            about are the numbers the picture is already moving: sand for the
            midpoint line, warm for the product. */}
        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"0.6rem",marginBottom:"0.7rem"}}>
          {[
            {k:"sum", col:pal.sand, lhs:<><span style={{color:pal.sageT}}>r₁</span>+<span style={{color:pal.warmT}}>r₂</span></>,
             val:r1+r2, tag:"= −b", sub:"twice the midpoint"},
            {k:"prod", col:pal.warm, lhs:<><span style={{color:pal.sageT}}>r₁</span>·<span style={{color:pal.warmT}}>r₂</span></>,
             val:r1*r2, tag:"= c", sub:"the constant term"},
          ].map(({k,col,lhs,val,tag,sub})=>(
            <div key={k} style={{borderRadius:12,padding:"0.6rem 0.7rem",textAlign:"center",
              border:`2px solid ${col}`,background:dark?`${col}14`:`${col}0a`}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.05rem",color:pal.ink2}}>
                {lhs} <span style={{opacity:0.7}}>{tag}</span>
              </div>
              <motion.div key={val} initial={{scale:1.35}} animate={{scale:1}}
                transition={{type:"spring",stiffness:420,damping:17}}
                style={{fontFamily:"'DM Mono',monospace",fontSize:"2rem",fontWeight:800,
                  color:col,lineHeight:1.15}}>
                {val}
              </motion.div>
              <div style={{fontSize:"0.98rem",color:pal.ink2,lineHeight:1.4}}>{sub}</div>
            </div>
          ))}
        </div>

        {/* Live factored form */}
        <div style={{textAlign:"center",fontFamily:"'Fraunces',serif",fontSize:"1.5rem",
          fontWeight:700,color:pal.ink2,marginBottom:"0.5rem"}}>
          (x−{r1<0?`(${r1})`:r1})(x−{r2<0?`(${r2})`:r2})
        </div>

        {/* Live expanded form, recomputed on every drag */}
        <motion.div key={`${r1}-${r2}`} initial={{opacity:0,y:4}} animate={{opacity:1,y:0}}
          style={{textAlign:"center",fontFamily:"'Fraunces',serif",fontSize:"2.35rem",fontWeight:800,
            letterSpacing:"-0.02em",lineHeight:1.25,
            color:labMatched?pal.sageT:pal.ink,padding:"0.8rem",borderRadius:10,
            background:labMatched?dark?"rgba(45,90,78,0.22)":"rgba(45,90,78,0.1)"
              :dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.03)"}}>
          x² {labB>=0?"+":"−"} {Math.abs(labB)}x {labC>=0?"+":"−"} {Math.abs(labC)}
          {labMatched&&<span style={{marginLeft:"0.5rem"}}>✓</span>}
        </motion.div>
      </div>

      {/* Reaching the confidence-check MCQ only requires having moved BOTH
          dials at least once, never a position or tolerance gate. Landing on
          the exact target is a bonus, so the intro line below adapts either
          way. */}
      <AnimatePresence>
        {bothTouched&&(
          <motion.div initial={{opacity:0,y:8,scale:0.97}} animate={{opacity:1,y:0,scale:1}}
            transition={{type:"spring",stiffness:280,damping:18}}>
            <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.9rem",
              background:dark?"rgba(45,90,78,0.14)":"rgba(45,90,78,0.08)",
              border:`2px solid ${pal.sage}`}}>
              {/* The observation, the rule at hero size, and the reason it
                  cannot fail, as three beats rather than one paragraph
                  repeated across both branches. */}
              <div style={{fontSize:"1.15rem",color:pal.ink,lineHeight:1.8,marginBottom:"0.5rem"}}>
                {labMatched
                  ? <>Landed on it: r₁={r1}, r₂={r2}.</>
                  : <>With r₁={r1}, r₂={r2}: b={labB}, c={labC}.</>}
              </div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:800,
                color:pal.sageT,lineHeight:1.45,marginBottom:"0.5rem"}}>
                b = −(r₁+r₂) &nbsp;·&nbsp; c = r₁·r₂
              </div>
              <div style={{fontSize:"1.15rem",color:pal.ink,lineHeight:1.8}}>
                However you turn those dials. Multiply out (x−r₁)(x−r₂) and both identities
                fall straight out of the expansion, so there is nothing to memorise.
              </div>
            </div>

            {/* The leading coefficient goes in, derived rather than
                asserted, along with the degree-n generalisation. Taught on
                the MONIC case x²+bx+c alone, the slide closes on a badge
                reading r₁+r₂=−b/a while the practice set asks for the
                product of the roots of 2x²−7x−4, which is c/a, and nothing
                on screen answers it. Verified:
                a(x−r₁)(x−r₂) = ax² − a(r₁+r₂)x + a·r₁r₂, so b = −a(r₁+r₂)
                and c = a·r₁r₂. For ax³+bx²+cx+d the three roots satisfy
                r₁+r₂+r₃ = −b/a and r₁r₂r₃ = −d/a. */}
            <div style={{borderRadius:16,padding:"1.1rem 1.2rem",marginBottom:"1rem",
              border:`2px solid ${pal.sand}`,background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",fontWeight:800,
                letterSpacing:"0.1em",textTransform:"uppercase",color:pal.sandT,marginBottom:"0.5rem"}}>
                What if the x² has a number in front?
              </div>
              <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.8,marginBottom:"0.7rem"}}>
                Everything above assumed the polynomial starts with a bare x². Put an{" "}
                <b style={{color:pal.warmT}}>a</b> out front and expand again. The same expansion,
                one extra factor riding along:
              </div>
              <div style={{textAlign:"center",padding:"0.2rem 0 0.6rem"}}>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",fontWeight:800,
                  color:pal.ink,lineHeight:1.4,letterSpacing:"-0.015em"}}>
                  <span style={{color:pal.warmT}}>a</span>(x−r₁)(x−r₂) ={" "}
                  <span style={{color:pal.warmT}}>a</span>x² −{" "}
                  <span style={{color:pal.warmT}}>a</span>(r₁+r₂)x +{" "}
                  <span style={{color:pal.warmT}}>a</span>r₁r₂
                </div>
              </div>
              <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(200px,1fr))",gap:"0.6rem"}}>
                {[
                  {col:pal.sage,eq:"r₁ + r₂ = −b/a",lbl:"sum"},
                  {col:pal.warm,eq:"r₁ · r₂ = c/a",lbl:"product"},
                ].map(({col,eq,lbl},i)=>(
                  <div key={i} style={{borderRadius:12,padding:"0.8rem 0.9rem",textAlign:"center",
                    border:`2px solid ${col}`,background:dark?`${col}12`:`${col}08`}}>
                    <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.92rem",fontWeight:800,
                      letterSpacing:"0.07em",textTransform:"uppercase",color:col,marginBottom:"0.25rem"}}>{lbl}</div>
                    <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.6rem",fontWeight:800,
                      color:col,lineHeight:1.25}}>{eq}</div>
                  </div>
                ))}
              </div>
              <div style={{marginTop:"0.85rem",fontSize:"1.2rem",color:pal.ink,lineHeight:1.8}}>
                Match coefficients and it falls out: b = −a(r₁+r₂) and c = a·r₁r₂. Divide each by
                a and you have the general form. The monic version you dialled in is just this one
                with <b style={{color:pal.warmT}}>a = 1</b>.
              </div>
              <div style={{marginTop:"0.7rem",fontSize:"1.2rem",color:pal.ink2,lineHeight:1.8}}>
                And it does not stop at two. Expand a(x−r₁)(x−r₂)(x−r₃) and every coefficient
                turns out to be a combination of the roots with alternating signs: the sum is{" "}
                <b style={{color:pal.sageT}}>−b/a</b> and the product is{" "}
                <b style={{color:pal.warmT}}>−d/a</b>. Which is why Vieta is worth having at all,
                because it answers questions about roots{" "}
                <b style={{color:pal.ink}}>without ever finding them</b>, even for degrees where
                no formula exists.
              </div>
            </div>

            <Arena dark={dark} col={pal.sage}>
            {/* Flavour `trap`: two of the four options differ from the
                answer by nothing but a sign, which is exactly the slip the
                backwards direction invites. */}
            <ChallengeIntro dark={dark} accent={pal.sage} topic="From roots back to coefficients" flavour="trap"
              bridge="One expansion just gave you b = −a(r₁+r₂) and c = a·r₁r₂, read left to right. Running the same two identities backwards is where the minus sign goes astray, so mind it."
              coachTip="The polynomial here is monic, so a = 1 and neither Vieta relation needs dividing through by anything."
              answered={mcqAns2!==null}
              question={<QPrompt dark={dark} col={pal.sage}>
                Two roots have <span style={{color:pal.sageT}}>sum 7</span> and{" "}
                <span style={{color:pal.warmT}}>product 12</span>. What are{" "}
                <span style={{color:pal.sageT}}>b</span> and <span style={{color:pal.warmT}}>c</span>{" "}
                in x² + bx + c?
              </QPrompt>}/>
            {/* The hint points at the one place a sign can go wrong, without
                settling it. */}
            <HintButton dark={dark} accent={pal.sage} hint={[
              <>Two of the four options only differ by a sign, so decide the signs before you decide anything else.</>,
              <>One of the two Vieta relations carries a minus and the other does not. Work out which, and the option list shortens to one.</>,
            ]}/>
            <OptRail dark={dark} label={mcqAns2===null?"Pick one of 4":mcqAns2===0?"Solved":"Try another"}/>
            <div style={OPT_GRID}>
            {[
              "b = −7, c = 12",
              "b = 7, c = 12",
              "b = −7, c = −12",
              "b = 12, c = −7",
            ].map((opt,i)=>{
              const sel=mcqAns2===i, right=i===0
              const isCorrectPick=sel&&right, isWrongPick=sel&&!right
              const solvedQ=mcqAns2===0
              const dimmed=mcqAns2!==null&&!sel&&!solvedQ
              const {hue,style}=optStyle({dark,i,isCorrectPick,isWrongPick,dimmed,locked:solvedQ})
              return <motion.button key={i} {...optAnim(i,isWrongPick,dimmed)}
                whileHover={!solvedQ?{y:-3,scale:1.02,boxShadow:`0 10px 24px ${hue}3d`}:{}}
                whileTap={!solvedQ?{scale:0.975}:{}} onClick={()=>pickMcq2(i)}
                style={style}>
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
            <AnimatePresence>
              {mcqAns2!==null&&(
                <CoachReaction dark={dark} solved={mcqAns2===0} reaction={mcq2Reaction}
                  takeaway={mcqAns2===0 ? <>The minus sign lives on the sum, never on the product. b = −a(r₁+r₂), c = a·r₁r₂.</> : undefined}
                  explanation={mcqAns2===0
                    ? <>
                        <ExFacts dark={dark} accent={pal.sage} items={[
                          { term:"sum 7", does:"Becomes b = −7", note:"b = −a(r₁+r₂), and a = 1 here" },
                          { term:"product 12", does:"Becomes c = 12", note:"c = a·r₁r₂, no sign change at all", color:pal.warmT },
                        ]}/>
                        <ExNote dark={dark} accent={pal.sage} label="Notice what you did not do">
                          You never found out that the roots are <strong>3 and 4</strong>. You did not need
                          to. Their sum and their product answered the whole question, and the roots
                          themselves stayed none of your business.
                        </ExNote>
                      </>
                    : "Still open. Pick again, and the working turns up as soon as it lands."}/>
              )}
            </AnimatePresence>
            {mcqAns2===0&&phase<3&&<ContinueButton dark={dark} onClick={()=>setPhase(3)} color={pal.sage}/>}
            </Arena>
          </motion.div>
        )}
      </AnimatePresence>
    </>)}

    {/* Phase 3: predict sum and product, 3 clean rounds, no sliders */}
    {phase===3&&(<>
      <motion.div initial={{opacity:0,y:-8}} animate={{opacity:1,y:0}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.6rem",
          color:pal.ink,fontWeight:800,lineHeight:1.45,marginBottom:"0.8rem",
          letterSpacing:"-0.015em"}}>
          Now run it backwards.
        </div>
      </motion.div>

      {(()=>{
        // Three challenge types, each forcing real reasoning
        const hints = [
          "Vieta runs in this direction too. One of the two relations carries a minus sign and the other does not, so settle which is which before you write anything down.",
          "You are handed the sum of the two roots and one of the roots itself. Recover the missing root first, then reach for the relation you have not used yet.",
          "A positive product with a negative sum already fixes the sign both numbers must have. Decide that sign first, then go looking for a pair of factors of 20.",
        ]
        const challenges = [
          {
            type:"roots_to_poly",
            prompt:<>
              Roots: <strong style={{color:pal.sageT}}>r₁ = 2</strong>, <strong style={{color:pal.sageT}}>r₂ = 5</strong>.
              <br/>Find b and c of x²+bx+c.
            </>,
            fields:[
              {label:"b =", key:"b", check:(v)=>Number(v)===-7,
               reveal:()=><>b = −(2+5) = <strong style={{color:pal.sageT}}>−7</strong></>},
              {label:"c =", key:"c", check:(v)=>Number(v)===10,
               reveal:()=><>c = 2×5 = <strong style={{color:pal.warmT}}>10</strong></>},
            ]
          },
          {
            type:"hidden_root",
            prompt:<>
              x²−<strong style={{color:pal.sageT}}>7</strong>x+c, one root is x=3.
              <br/>Find the other root and c.
            </>,
            fields:[
              {label:"other root =", key:"r", check:(v)=>Number(v)===4,
               reveal:()=><>r₂ = 7 − 3 = <strong style={{color:pal.sageT}}>4</strong></>},
              {label:"c =", key:"c", check:(v)=>Number(v)===12,
               reveal:()=><>c = 3 × 4 = <strong style={{color:pal.warmT}}>12</strong></>},
            ]
          },
          {
            type:"sum_product",
            prompt:<>
              Two numbers: <strong style={{color:pal.sageT}}>sum = −9</strong>, <strong style={{color:pal.warmT}}>product = 20</strong>.
              <br/>What are they?
            </>,
            // The guard against the same root twice reads the sibling's
            // value directly, locked or not, so a repeated root is rejected
            // the moment it is typed. Reading only a LOCKED sibling, and a
            // field locks on Enter, −4 typed into both boxes without Enter
            // satisfies both checks, the card ticks itself green on a pair
            // summing to −8, and the completion gate further down, which
            // does compare the two, then silently withholds Continue and
            // leaves the slide with no way forward.
            fields:[
              {label:"r₁ =", key:"r1",
               checkWithAns:(v,ans)=>{
                 const n=Number(v); if(n!==-4&&n!==-5) return false
                 const other=Number(ans.r2)
                 if(other===-4||other===-5) return n!==other
                 return true
               },
               reveal:(v)=><>r₁ = <strong style={{color:pal.sageT}}>{Number(v)}</strong></>},
              {label:"r₂ =", key:"r2",
               checkWithAns:(v,ans)=>{
                 const n=Number(v); if(n!==-4&&n!==-5) return false
                 const other=Number(ans.r1)
                 if(other===-4||other===-5) return n!==other
                 return true
               },
               reveal:(v)=><>r₂ = <strong style={{color:pal.sageT}}>{Number(v)}</strong> &nbsp;✓ sum=−9, product=20</>},
            ]
          },
        ]

        // A field counts as satisfied if it is already locked in, frozen the
        // moment it was first answered correctly, OR its live value checks
        // out. Locking stops a field that was confirmed correct from
        // flipping back to wrong because a sibling's value changed.
        const fieldOk = (f, ans) => {
          if (ans[`_lock_${f.key}`]) return true
          const v = ans[f.key] ?? ''
          return f.checkWithAns ? f.checkWithAns(v, ans) : f.check(v)
        }
        return challenges.map((ch,i)=>{
          const ans = p3answers[i] || {}
          const allDone = ch.fields.every(f=>fieldOk(f, ans))
          return(
            <motion.div key={i}
              initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}
              transition={{delay:i*0.08,type:"spring",stiffness:260}}
              style={{borderRadius:13,overflow:"hidden",marginBottom:"0.6rem",
                border:`2px solid ${allDone?pal.sage:pal.bdr}`,
                boxShadow:allDone?`0 2px 14px ${pal.sage}33`:"none",
                transition:"all 0.3s"}}>

              {/* Challenge header */}
              <div style={{padding:"0.8rem 1rem",
                background:dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.02)",
                borderBottom:`1px solid ${pal.bdr}`,
                display:"flex",alignItems:"flex-start",justifyContent:"space-between"}}>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:600,
                  color:pal.ink,lineHeight:1.6}}>{ch.prompt}</div>
                {allDone&&<span style={{color:pal.sageT,fontSize:"1.3rem",flexShrink:0,marginLeft:"0.5rem"}}>✓</span>}
              </div>

              {/* Input fields */}
              <div style={{background:dark?"#18140e":"#faf8f2"}}>
                <div style={{display:"grid",
                  gridTemplateColumns:ch.fields.length===1?"1fr":"1fr 1fr"}}>
                  {ch.fields.map((f,fi)=>{
                    const val = ans[f.key]??""
                    const ok = fieldOk(f, ans)
                    const wrong = val && !ok
                    return(
                      <div key={fi} style={{padding:"0.7rem 0.9rem",
                        borderRight:fi<ch.fields.length-1?`1px solid ${pal.bdr}`:"none"}}>
                        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.98rem",
                          color:ok?pal.sageT:pal.ink2,fontWeight:800,marginBottom:"0.4rem"}}>
                          {f.label}
                        </div>
                        {ok ? (
                          <motion.div
                            initial={{scale:0.8,opacity:0}} animate={{scale:1,opacity:1}}
                            transition={{type:"spring",stiffness:320}}
                            style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",
                              color:pal.sageT,fontWeight:700,lineHeight:1.5}}>
                            {f.reveal(val)}
                          </motion.div>
                        ) : (
                          <div style={{display:"flex",alignItems:"center",gap:"0.4rem"}}>
                            <NumInput
                              value={val} width="3.5rem"
                              onChange={v=>setP3Answers(a=>{
                                const n=[...a]
                                n[i]={...n[i],[f.key]:v}
                                return n
                              })}
                              onEnter={()=>{
                                const passes = f.checkWithAns ? f.checkWithAns(val, ans) : f.check(val)
                                if(!passes) {
                                  coachSay("challenge", hints[i])
                                } else {
                                  const okMsgs = [
                                    `${f.label} ${val}. The formula worked backwards.`,
                                    `${val}. Straight off the formula, no solving needed.`,
                                    `${f.label} ${val}. Vieta again, pointed the other way.`,
                                  ]
                                  coachSay("correct", okMsgs[(i*2+fi) % okMsgs.length])
                                  // Freeze this field's correctness: a later
                                  // change to a sibling must never
                                  // un-complete it.
                                  setP3Answers(a=>{
                                    const n=[...a]
                                    n[i]={...n[i],[`_lock_${f.key}`]:true}
                                    return n
                                  })
                                }
                              }}
                              style={{borderColor:wrong?"#A32D2D":undefined}}
                            />
                            {wrong&&(
                              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",
                                fontWeight:700,color:"#A32D2D"}}>try again</span>
                            )}
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
                {/* Hint button, shown only while something is unanswered */}
                {!allDone&&(
                  <div style={{padding:"0.4rem 0.9rem 0.6rem",
                    borderTop:`1px solid ${pal.bdr}`}}>
                    {p3answers[i]?.hint ? (
                      <motion.div
                        initial={{opacity:0,y:4}} animate={{opacity:1,y:0}}
                        style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
                          color:pal.ink2,lineHeight:1.7,
                          padding:"0.5rem 0.7rem",borderRadius:7,
                          background:dark?"rgba(168,137,62,0.1)":"rgba(168,137,62,0.06)",
                          border:`1px solid ${pal.sand}44`}}>
                        💡 {hints[i]}
                      </motion.div>
                    ) : (
                      <motion.button whileHover={{scale:1.05,y:-1,background:dark?`${pal.sand}20`:`${pal.sand}12`}} whileTap={{scale:0.96}}
                        onClick={()=>{
                          setP3Answers(a=>{
                            const n=[...a]; n[i]={...n[i],hint:true}; return n
                          })
                          coachSay("challenge", hints[i])
                        }}
                        style={{background:"none",border:`1px solid ${pal.sand}55`,
                          borderRadius:7,padding:"0.3rem 0.7rem",cursor:"pointer",
                          fontFamily:"'DM Mono',monospace",fontSize:"0.92rem",
                          color:pal.sandT,fontWeight:800,textTransform:"uppercase",
                          letterSpacing:"0.06em",transition:"background 0.15s"}}>
                        💡 hint
                      </motion.button>
                    )}
                  </div>
                )}
              </div>
            </motion.div>
          )
        })
      })()}

      {/* All done */}
      {predict3.every((_,i)=>{
        const challenges=[
          {fields:[{key:"b",check:(v)=>Number(v)===-7},{key:"c",check:(v)=>Number(v)===10}]},
          {fields:[{key:"c",check:(v)=>Number(v)===12},{key:"r",check:(v)=>Number(v)===4}]},
          {fields:[{key:"r1",check:(v)=>Number(v)===-4||Number(v)===-5},
                   {key:"r2",check:(v)=>(Number(v)===-4||Number(v)===-5)&&Number(v)!==Number(p3answers[2]?.r1??0)}]},
        ]
        return challenges[i].fields.every(f=>f.check(p3answers[i]?.[f.key]??''))
      })&&(
        <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
          style={{padding:"0.85rem 1rem",borderRadius:11,
            background:dark?"rgba(45,90,78,0.18)":"rgba(45,90,78,0.1)",
            border:`2px solid ${pal.sage}`,marginBottom:"0.9rem"}}>
          <div style={{marginBottom:"0.6rem"}}>
            <Coach mood="correct" message="All three. And the last one ran backwards: a sum and a product in, the two numbers out." size={50} showBubble={true} autoSpeak dark={dark}/>
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:700,
            color:pal.ink,lineHeight:1.55}}>
            Coefficients → roots. Roots → coefficients.<br/>
            <span style={{color:pal.sageT}}>Same information, written two ways.</span>
          </div>
        </motion.div>
      )}
      {predict3.every((_,i)=>{
        const challenges=[
          {fields:[{key:"b",check:(v)=>Number(v)===-7},{key:"c",check:(v)=>Number(v)===10}]},
          {fields:[{key:"c",check:(v)=>Number(v)===12},{key:"r",check:(v)=>Number(v)===4}]},
          {fields:[{key:"r1",check:(v)=>Number(v)===-4||Number(v)===-5},
                   {key:"r2",check:(v)=>(Number(v)===-4||Number(v)===-5)&&Number(v)!==Number(p3answers[2]?.r1??0)}]},
        ]
        return challenges[i].fields.every(f=>f.check(p3answers[i]?.[f.key]??''))
      })&&(<>
        <SlideVerdict dark={dark}/>
        <LevelBadge dark={dark} label="Vieta: r₁+r₂=−b/a · r₁·r₂=c/a"/>
        <Next dark={dark} onClick={next}/>
      </>)}
    </>)}
  </>
}






function Poly_S6({next, dark}) {
  const tally = useSlideTallies()
  const pal = P(dark)
  const later = useTimers()   // deferred un-pick, cleared on unmount
  const [b2, setB2] = useState(-2)
  const [phase, setPhase] = useState(0)
  const [mcqAns, setMcqAns] = useState(null)
  const [mcqReaction, setMcqReaction] = useState("")
  const mcqCorrectRef = useRef(-1), mcqWrongRef = useRef(-1)

  const W=300, H=150, cx=W/2, cy=H/2

  useEffect(()=>{
    if(phase===0) return piPresence("exploring", 6000)
    return ()=>piSilence()
  },[phase])

  function fVal(x) {
    const d = x*x - b2
    return Math.abs(d)<0.04 ? null : (x*x+1)/d
  }

  const segs=[]; let seg=[]
  for(let xi=-4; xi<=4; xi+=0.05) {
    const y=fVal(xi); const sx=W/2+xi*(W/9)
    if(y===null||Math.abs(y)>7) { if(seg.length>1)segs.push([...seg]); seg=[] }
    else { const sy=cy-y*14; if(sy>-5&&sy<H+5)seg.push(`${sx.toFixed(1)},${sy.toFixed(1)}`) }
  }
  if(seg.length>1) segs.push(seg)

  // The slider opens at b = −2, where x² + 2 genuinely never reaches zero.
  // The denominator here is x² − b, so at b = 0 it is x², which dies at
  // x = 0: starting at 0 and labelling that end smooth with no real zeros
  // has the plot drawing the tear while the readout denies it exists. b = 0
  // is kept and named for what it is, the one instant where the two zeros of
  // x² − b sit on top of each other before splitting into the pair at ±√b,
  // and watching them separate is the better lesson anyway.
  const twoWalls = b2>0
  const oneWall  = b2===0
  const hasVA = b2>=0
  const vaX = twoWalls ? Math.sqrt(b2).toFixed(2) : null
  const wallXs = twoWalls ? [Math.sqrt(b2), -Math.sqrt(b2)] : oneWall ? [0] : []

  function pickMcq(i) {
    if(mcqAns!==null) return
    setMcqAns(i)
    tally.mark("mcq", i===0)
    if(i===0) {
      playSound("discover")
      setMcqReaction(randomVariant(CORRECT_LINES, mcqCorrectRef))
      // No auto-advance: the ContinueButton below moves to phase 1.
    } else {
      playSound("wrong")
      setMcqReaction(randomVariant(POLY_WRONG_LINES, mcqWrongRef))
      later(()=>setMcqAns(null), 900)
    }
  }

  return <>
    {/* The coach line is one sentence. */}
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:"Push the denominator to zero and watch the graph tear in half." },
    ]}/>
    <motion.div initial={{opacity:0,y:-10}} animate={{opacity:1,y:0}} transition={{duration:0.4}}>
      <SlideEyebrow dark={dark} color={pal.warm}>Rational Functions & Asymptotes</SlideEyebrow>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.16rem",fontWeight:800,letterSpacing:"-0.015em",
        color:pal.ink,lineHeight:1.25,marginBottom:"0.6rem"}}>
        Make the denominator zero.
        <br/><em style={{color:pal.warmT}}>Watch the graph explode.</em>
      </div>
    </motion.div>
    <motion.div initial={{opacity:0,x:-16}} animate={{opacity:1,x:0}} transition={{delay:0.2,duration:0.5}}
      style={{borderLeft:`4px solid ${pal.warm}`,paddingLeft:"0.9rem",marginBottom:"0.7rem"}}>
      {/* The function under study is the hero, the 1/x intuition is its own
          sentence and the drag instruction is a pill. Run together as one
          block, the function itself ends up set SMALLER than the prose
          around it. */}
      <div style={{fontSize:"1.18rem",color:pal.ink,fontWeight:500,lineHeight:1.8,
        marginBottom:"0.7rem"}}>
        Think about <strong style={{color:pal.warmT}}>1/x</strong>: as x→0 it explodes to ±∞,
        because dividing by something tiny gives something huge. Dividing by exactly zero is
        undefined, so the function simply doesn't exist there.
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.15rem",fontWeight:800,
        color:pal.warmT,lineHeight:1.25,letterSpacing:"-0.02em",marginBottom:"0.45rem"}}>
        f(x) = (x²+1)/(x²−<span style={{color:"#A32D2D"}}>b</span>)
      </div>
      <div style={{display:"flex",alignItems:"center",gap:"0.6rem",flexWrap:"wrap"}}>
        <span style={{display:"inline-flex",alignItems:"center",gap:"0.45rem",
          fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",fontWeight:800,
          letterSpacing:"0.08em",textTransform:"uppercase",color:"#A32D2D",
          background:dark?"rgba(163,45,45,0.2)":"rgba(163,45,45,0.1)",
          border:"1.5px solid #A32D2D",borderRadius:20,padding:"0.3rem 0.85rem"}}>
          <motion.span animate={{x:[0,5,0]}}
            transition={{duration:1.5,repeat:Infinity,ease:"easeInOut"}}
            style={{display:"inline-block"}}>→</motion.span>
          Drag b right
        </span>
        <span style={{fontSize:"1.15rem",color:pal.ink}}>when x²=b, the denominator is 0</span>
      </div>
      {/* What dragging the slider proves: the walls are not a feature of the
          picture, they are wherever the denominator happens to die, and they
          move when it moves. */}
      <div style={{marginTop:"0.6rem",fontSize:"1.18rem",color:pal.ink2,lineHeight:1.75}}>
        Watch the <b style={{color:"#A32D2D"}}>red walls</b>, and where they stand compared to the
        value of b. They are not painted on: they sit exactly at the x that kills the bottom of
        the fraction, and they slide as soon as you change it.
      </div>
    </motion.div>

    <motion.div initial={{opacity:0,scale:0.97}} animate={{opacity:1,scale:1}} transition={{delay:0.35,duration:0.4}}>
    {/* Denominator slider */}
    <div style={{background:dark?"#1a1510":"#faf7f2",borderRadius:14,
      border:`2px solid ${hasVA?"#A32D2D44":pal.bdr}`,
      padding:"1rem",marginBottom:"0.9rem",transition:"border-color 0.3s",
      boxShadow:dark?"0 4px 24px rgba(0,0,0,0.4)":"0 4px 20px rgba(0,0,0,0.08)"}}>

      <div style={{marginBottom:"0.8rem"}}>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",
          fontFamily:"'DM Mono',monospace",fontSize:"1.05rem",fontWeight:700,marginBottom:"0.45rem"}}>
          <span style={{color:pal.ink2}}>🎚 solve x² {b2<0?"+":"−"} {Math.abs(b2)} = 0</span>
          <motion.span key={twoWalls?vaX:oneWall?"zero":"none"}
            initial={{scale:0.85,opacity:0.6}} animate={{scale:1,opacity:1}}
            transition={{type:"spring",stiffness:340,damping:16}}
            style={{color:"#fff",background:hasVA?"#A32D2D":pal.sage,borderRadius:8,fontWeight:800,
            fontSize:"1.2rem",padding:"0.18rem 0.65rem"}}>
            {twoWalls?`x = ±${vaX}`:oneWall?"x = 0, twice over":"no real solution"}
          </motion.span>
        </div>
        {/* Only a genuine change to b clears the answer below. FancyRange
            fires on every pointer move, so without this guard a drag that
            never crosses into a new integer still wipes a correct pick. */}
        <FancyRange value={b2} min={-4} max={4} step={1} color="#A32D2D" dark={dark}
          onChange={e=>{ const v=Number(e.target.value); if(v===b2) return; setB2(v); setMcqAns(null) }}/>
        <div style={{display:"flex",justifyContent:"space-between",
          fontFamily:"'DM Mono',monospace",fontSize:"1rem",color:pal.ink2,marginTop:"0.15rem"}}>
          <span style={{fontWeight:700}}>b=−4 no walls</span><span style={{fontWeight:700}}>b=4 two walls</span>
        </div>
      </div>

      <svg viewBox={`0 0 ${W} ${H}`} width="100%"
        style={{display:"block",borderRadius:8,
          background:dark?"#0e0c08":"#f5f0e8"}}>
        {/* This slide asks for two specific values to be read off the
            picture: the horizontal asymptote at y=1 and the vertical ones at
            x=±√b. Neither is readable without a numbered frame. The mapping
            is W/2 + x·(W/9) across and cy − y·14 down, so x runs 33.3 px per
            unit and y only 14, and one scale for both would put the y
            numbers in the wrong places entirely. */}
        <Axes ox={cx} oy={cy} W={W} H={H} sx={W/9} sy={14} dark={dark}/>
        {/* Horizontal asymptote: numerator and denominator are both degree
            2, so the graph levels off at the ratio of their leading
            coefficients, y=1. Drawn always-on, so that levelling off, named
            later in the text, is something the eye has already seen. */}
        {/* At b = −1 the curve is drawn directly on top of this dashed line
            and hides it, which would leave the one frame worth stopping on
            looking like an ordinary flat graph. A soft halo under the
            asymptote at that b keeps it visible as a channel the warm curve
            is sitting inside, so the note below has something on screen to
            point at. */}
        {b2===-1&&(
          <motion.line initial={{opacity:0}} animate={{opacity:0.45}} transition={{duration:0.4}}
            x1={0} y1={cy-1*14} x2={W} y2={cy-1*14}
            stroke={pal.sage} strokeWidth={9} strokeLinecap="round"/>
        )}
        <line x1={0} y1={cy-1*14} x2={W} y2={cy-1*14}
          stroke={pal.sage} strokeWidth={1.3} strokeDasharray="3,3" opacity={0.65}/>
        <text x={6} y={cy-1*14-6} fontSize={14} fontWeight="bold" fontFamily="DM Mono" fill={pal.sage} opacity={0.95}>y=1</text>
        {wallXs.map((wx,wi)=>(
          <motion.line key={`${wi}-${b2}`}
            initial={{opacity:0,strokeWidth:4}}
            animate={{opacity:0.9,strokeWidth:1.5}}
            transition={{duration:0.4}}
            x1={cx+wx*(W/9)} y1={0}
            x2={cx+wx*(W/9)} y2={H}
            stroke="#A32D2D" strokeDasharray="4,3"/>
        ))}
        {segs.map((s,i)=>(
          <motion.polyline key={`${i}-${b2}`}
            initial={{opacity:0}} animate={{opacity:1}} transition={{duration:0.3,delay:i*0.05}}
            points={s.join(' ')}
            fill="none" stroke={pal.warm} strokeWidth={2.5} strokeLinecap="round"/>
        ))}
      </svg>
      {/* At b = −1 the note below says everything this line says and more,
          so this one stands down rather than sitting above it as a weaker
          preamble. */}
      {!hasVA&&b2!==-1&&(
        <div style={{textAlign:"center",fontSize:"1.1rem",color:pal.ink2,
          marginTop:"0.55rem",fontStyle:"italic",lineHeight:1.5}}>
          One unbroken curve: nothing here divides by zero. Slide right →
        </div>
      )}
      {/* b = −1 makes the denominator x²+1, which is the numerator, so f is
          the constant 1 and the curve lies exactly along the y = 1 line it
          is only ever supposed to approach. Passed through in silence, the
          most interesting stop on the track looks like the dullest. The
          point it settles is the one most readers get wrong about
          asymptotes: the line is a limit, not a barrier, and touching it is
          allowed. */}
      {b2===-1&&(
        <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
          style={{marginTop:"0.6rem",padding:"0.75rem 0.95rem",borderRadius:11,
            background:dark?`${pal.sage}1e`:`${pal.sage}10`,border:`2px solid ${pal.sage}`}}>
          {/* This sentence is the card's claim, not a category label, so it
              is set at claim size rather than at 0.9rem in the eyebrow slot
              the module reserves for labels. */}
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.35rem",fontWeight:800,
            color:pal.sageT,lineHeight:1.3,letterSpacing:"-0.01em",
            marginBottom:"0.35rem"}}>
            The curve is sitting on its own asymptote.
          </div>
          <div style={{fontSize:"1.15rem",color:pal.ink,lineHeight:1.65}}>
            The bottom is <b style={{color:pal.sageT}}>x²+1</b>, which is the top, so f(x) = 1 at
            every x and the curve lies flat along the y = 1 it is only supposed to approach. An
            asymptote is where a graph is heading, not a fence it has to stay off.
          </div>
        </motion.div>
      )}
      {/* b = 0 is the frame worth stopping on. Naming the collision is the
          one observation this playground can make that a worked example
          cannot: the pair of walls is born from a single one. */}
      {oneWall&&(
        <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
          style={{marginTop:"0.6rem",padding:"0.75rem 0.95rem",borderRadius:11,
            background:dark?`${pal.sand}1e`:`${pal.sand}10`,border:`2px solid ${pal.sand}`}}>
          {/* Same as the b = −1 card above: this is the observation the
              stop exists to make, so it reads as one. */}
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.35rem",fontWeight:800,
            color:pal.sandT,lineHeight:1.3,letterSpacing:"-0.01em",
            marginBottom:"0.35rem"}}>
            One wall, not two.
          </div>
          <div style={{fontSize:"1.15rem",color:pal.ink,lineHeight:1.65}}>
            x² − 0 still reaches zero, at <b style={{color:pal.sandT}}>x = 0</b>, and only there.
            Keep going right and that single wall splits into the pair at ±√b.
          </div>
        </motion.div>
      )}
    </div></motion.div>

    {/* The MCQ appears when the walls do, gated on the wall count alone and
        not on mcqAns===null or phase===0, so the just-picked recolouring and
        the feedback panel are never unmounted the instant an answer is
        chosen or the phase advances. TWO walls, not any wall: the prompt
        below asks about x = ±vaX, and at b = 0 there is one wall and no ± to
        speak of. */}
    {twoWalls&&(
      <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}>
      <Arena dark={dark} col={pal.warm}>
        {/* Flavour `work`: the learner has watched the tear appear and now
            has to put a reason under it. */}
        <ChallengeIntro dark={dark} accent={pal.warm} topic="Why the graph tears" flavour="work"
          bridge={`You dragged b upward and the curve tore itself in two at x = ±${vaX}, which is precisely where the denominator ran out of room. Put a reason underneath what you just watched.`}
          coachTip="An explanation for a tear has to single out that one value of x and nothing else, which is stricter than merely being true of the function."
          answered={mcqAns!==null}
          question={<QPrompt dark={dark} col={pal.warm}>
            The graph explodes at <span style={{color:"#A32D2D"}}>x = ±{vaX}</span>. Why exactly
            there?
          </QPrompt>}/>
        {/* The hint names what an explanation of the tear must pick out */}
        <HintButton dark={dark} accent={pal.warm} hint={[
          <>Put x = {vaX} into the denominator and say what number comes out, not what the graph looks like.</>,
          <>Then ask whether the function has a value there at all, or only near there.</>,
        ]}/>
        <OptRail dark={dark} label={mcqAns===null?"Pick one of 3":mcqAns===0?"Solved":"Try another"}/>
        <div style={OPT_GRID}>
        {[
          "Because division by zero is undefined, so the function doesn't exist there",
          "Because the numerator becomes very large",
          "Because x² is always positive",
        ].map((opt,i)=>{
          const sel=mcqAns===i, right=i===0
          const isCorrectPick=sel&&right, isWrongPick=sel&&!right
          const solvedQ=mcqAns===0
          const dimmed=mcqAns!==null&&!sel&&!solvedQ
          const {hue,style}=optStyle({dark,i,isCorrectPick,isWrongPick,dimmed,locked:solvedQ})
          return <motion.button key={i} {...optAnim(i,isWrongPick,dimmed)}
            whileHover={!solvedQ?{y:-3,scale:1.02,boxShadow:`0 10px 24px ${hue}3d`}:{}}
            whileTap={!solvedQ?{scale:0.975}:{}} onClick={()=>pickMcq(i)}
            style={style}>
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
        <AnimatePresence>
          {mcqAns!==null&&(
            <CoachReaction dark={dark} solved={mcqAns===0} reaction={mcqReaction}
              takeaway={mcqAns===0 ? <>Asymptotes are not drawn onto a graph. They are where the formula refuses to produce a value, showing up as a gap.</> : undefined}
              explanation={mcqAns===0
                ? <>
                    <ExSteps dark={dark} accent={pal.warm} steps={[
                      <>At x = ±{vaX} the denominator is exactly <strong>0</strong>, and dividing by zero has no value at all, so the function simply does not exist at those two x values.</>,
                      <>One step to either side the denominator is tiny but still alive, and dividing by something tiny gives something <strong>enormous</strong>. That is the climb you watched.</>,
                    ]}/>
                  </>
                : "Still open. Pick again, and the working turns up as soon as it lands."}/>
          )}
        </AnimatePresence>
        {mcqAns===0&&phase<1&&<ContinueButton dark={dark} onClick={()=>setPhase(1)} color={pal.warm}/>}
      </Arena>
      </motion.div>
    )}

    {phase>=1&&(
      <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}>
        {/* Two different asymptotes, two cards, each in the colour of the
            line that draws it in the graph above: red for the vertical
            walls, sage for the y=1 level-off. */}
        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"0.6rem",marginBottom:"0.9rem"}}>
          {[
            {col:"#A32D2D",title:"Vertical asymptote",
             body:<>at every zero of the denominator where the numerator is <b>not</b> also zero.
               The function doesn't exist there, so the graph shoots to ±∞.</>},
            {col:pal.sage,title:"Horizontal asymptote",
             body:<>when numerator and denominator have the same degree. Their ratio
               (here 1) is where the graph levels off.</>},
          ].map(({col,title,body},i)=>(
            <div key={i} style={{borderRadius:12,padding:"0.8rem 0.9rem",
              border:`2px solid ${col}`,background:dark?`${col}16`:`${col}0b`}}>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:800,
                color:col,lineHeight:1.35,marginBottom:"0.3rem"}}>{title}</div>
              <div style={{fontSize:"1.15rem",color:pal.ink,lineHeight:1.6}}>{body}</div>
            </div>
          ))}
        </div>

        {/* Both halves of the test, stated in full. A vertical rule that
            names every zero of the denominator and stops is false when the
            numerator vanishes there too, which is a hole rather than a wall,
            and the module's own practice set checks the numerator before
            declaring an asymptote. A horizontal rule covering only the
            equal-degree case leaves a reader with nothing to say about
            (x+3)/(x²−4) or x²/(x+1), so all three cases go in as the one
            comparison they are. Verified: for p/q, deg p < deg q gives
            y = 0, equal degrees give the ratio of leading coefficients, and
            a numerator of higher degree has no horizontal asymptote at
            all. */}
        <div style={{borderRadius:16,padding:"1.1rem 1.2rem",marginBottom:"0.9rem",
          border:`2px solid ${pal.sand}`,background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",fontWeight:800,
            letterSpacing:"0.1em",textTransform:"uppercase",color:pal.sandT,marginBottom:"0.5rem"}}>
            The full test, both directions
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:700,
            color:pal.ink,lineHeight:1.4,marginBottom:"0.55rem"}}>
            A wall needs the bottom to die <span style={{color:"#A32D2D"}}>alone</span>.
          </div>
          <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.8,marginBottom:"0.9rem"}}>
            If the top is zero at the same x, the two zeros cancel and you get a{" "}
            <b style={{color:pal.sandT}}>hole</b>, a single missing point, not a wall. So always
            check the numerator there before calling it an asymptote. In{" "}
            <b style={{color:pal.warmT}}>(x+3)/(x²−4)</b> the bottom dies at x = ±2 while the top
            is 5 and 1, so both are genuine walls.
          </div>
          {/* The horizontal half: the three rows below are the three ways
              the race between the degrees can end, not three rules. */}
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:700,
            color:pal.ink,lineHeight:1.4,marginBottom:"0.35rem"}}>
            Sideways, the fraction stops <span style={{color:pal.sageT}}>behaving like a fraction</span>.
          </div>
          <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.8,marginBottom:"0.6rem"}}>
            Far enough out, every term except the leading one is noise, so the whole thing behaves
            like one power over another. Race those two powers. The three rows below are not three
            rules, they are the three ways that race can end.
          </div>
          <div style={{display:"flex",flexDirection:"column",gap:"0.5rem"}}>
            {[
              {col:pal.sage,cmp:"top < bottom",res:"y = 0",
               body:<>The bottom outgrows the top, so the fraction is squeezed to nothing far out.</>},
              {col:pal.warm,cmp:"top = bottom",res:"y = ratio of the leads",
               body:<>Both grow at the same rate, so only their leading coefficients survive. That is the y = 1 line already drawn above.</>},
              {col:"#A32D2D",cmp:"top > bottom",res:"none",
               body:<>The top wins and the graph runs off forever. Nothing to level off at.</>},
            ].map(({col,cmp,res,body},i)=>(
              <div key={i} style={{display:"flex",gap:"0.75rem",alignItems:"flex-start",
                borderRadius:12,padding:"0.7rem 0.9rem",
                border:`1.5px solid ${col}`,background:dark?`${col}12`:`${col}08`}}>
                <div style={{flexShrink:0,minWidth:118}}>
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.02rem",fontWeight:800,
                    color:pal.ink2}}>{cmp}</div>
                  <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:800,
                    color:col,lineHeight:1.25}}>{res}</div>
                </div>
                <div style={{fontSize:"1.15rem",color:pal.ink,lineHeight:1.6}}>{body}</div>
              </div>
            ))}
          </div>
          <div style={{marginTop:"0.85rem",fontSize:"1.18rem",color:pal.ink2,lineHeight:1.8}}>
            Reach for the degree comparison before sketching anything. Two numbers, no algebra,
            and the far ends of the graph are already decided.
          </div>
        </div>

        <SlideVerdict dark={dark}/>
        <LevelBadge dark={dark} label="Denom = 0 with live numerator → wall · degree comparison → horizontal"/>
        <Next dark={dark} onClick={next}/>
      </motion.div>
    )}
  </>
}

// ── Poly_S7: Remainder Theorem, find the divisor yourself ─────────────────────
function Poly_S7({next, dark}) {
  const tally = useSlideTallies()
  const pal = P(dark)
  const later = useTimers()   // deferred un-pick, cleared on unmount
  const [xTest, setXTest] = useState(1)
  const [xTried, setXTried] = useState({})
  const [phase, setPhase] = useState(0) // 0=explore  1=found  2=explain  3=done
  const [foundRoot, setFoundRoot] = useState(null)
  const [mcqAns, setMcqAns] = useState(null)
  const [mcqReaction, setMcqReaction] = useState("")
  const mcqCorrectRef = useRef(-1), mcqWrongRef = useRef(-1)

  // p(x) = x³ − 2x² − x + 2 = (x−2)(x+1)(x−1), roots: −1, 1, 2
  const poly = x => x**3 - 2*x**2 - x + 2
  // The candidate list lives here alone: both the grid and the crossing
  // counter read it from this constant, and how many crossings there are is
  // derived rather than typed. Written out a second time for the plot, it
  // becomes a second thing to forget to edit.
  const CANDS = [-3,-2,-1,1,2,3,4,5]
  const rootsHere = CANDS.filter(v=>Math.abs(poly(v))<0.001)
  const litRoots = rootsHere.filter(v=>xTried[v]!==undefined)

  useEffect(()=>{
    if(phase===0) return piPresence("exploring", 5000)
    if(phase>=1) return piPresence("thinking_aloud", 4000)
    return ()=>piSilence()
  },[phase])
  const result = poly(xTest)
  const isRoot = Math.abs(result) < 0.001
  const resCol = isRoot ? pal.sage : result > 0 ? pal.warm : "#A32D2D"

  function pickMcq(i) {
    if(mcqAns!==null) return
    setMcqAns(i)
    tally.mark("mcq", i===1)
    if(i===1) {
      playSound("discover")
      setMcqReaction(randomVariant(CORRECT_LINES, mcqCorrectRef))
      // No auto-advance: the ContinueButton below moves to phase 3.
    } else {
      playSound("wrong")
      setMcqReaction(randomVariant(POLY_WRONG_LINES, mcqWrongRef))
      later(()=>setMcqAns(null), 900)
    }
  }

  return <>
    {/* The coach line is one sentence. */}
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:"One evaluation, and you know whether (x−a) is a factor." },
    ]}/>
    <motion.div initial={{opacity:0,y:-10}} animate={{opacity:1,y:0}} transition={{duration:0.4}}>
      <SlideEyebrow dark={dark} color={pal.sage}>Remainder & Factor Theorem</SlideEyebrow>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.16rem",fontWeight:800,letterSpacing:"-0.015em",
        color:pal.ink,lineHeight:1.25,marginBottom:"0.6rem"}}>
        Long division is never necessary.
        <br/><em style={{color:pal.sageT}}>Here's why.</em>
      </div>
    </motion.div>

    <motion.div initial={{opacity:0,x:-16}} animate={{opacity:1,x:0}} transition={{delay:0.2,duration:0.5}}
      style={{borderLeft:`4px solid ${pal.sage}`,paddingLeft:"0.9rem",marginBottom:"0.9rem"}}>
      {/* The claim IS the slide, at hero size; the direction to tap values
          until a root lands shrinks to a pill on the controls below. */}
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.92rem",fontWeight:800,
        letterSpacing:"0.1em",textTransform:"uppercase",color:pal.sageT,marginBottom:"0.35rem"}}>
        the claim
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.85rem",
        color:pal.sageT,fontWeight:800,marginBottom:"0.45rem",lineHeight:1.35,
        letterSpacing:"-0.015em"}}>
        p(x) ÷ (x−a) leaves remainder p(a).
      </div>
      <div style={{display:"flex",alignItems:"center",gap:"0.6rem",flexWrap:"wrap"}}>
        <span style={{display:"inline-flex",alignItems:"center",gap:"0.45rem",
          fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",fontWeight:800,
          letterSpacing:"0.08em",textTransform:"uppercase",color:pal.sageT,
          background:dark?`${pal.sage}22`:`${pal.sage}12`,border:`1.5px solid ${pal.sage}`,
          borderRadius:20,padding:"0.3rem 0.85rem"}}>
          <motion.span animate={{scale:[1,1.25,1]}}
            transition={{duration:1.5,repeat:Infinity,ease:"easeInOut"}}
            style={{display:"inline-block"}}>👆</motion.span>
          Find a root
        </span>
        <span style={{fontSize:"1.08rem",color:pal.ink}}>no long division, just evaluate</span>
      </div>
    </motion.div>

    <motion.div initial={{opacity:0,scale:0.97}} animate={{opacity:1,scale:1}} transition={{delay:0.35,duration:0.4}}>
    {/* Slider + result */}
    <div style={{background:dark?"#1a1510":"#faf7f2",borderRadius:14,
      border:`2px solid ${resCol}44`,padding:"1rem",
      marginBottom:"0.9rem",transition:"border-color 0.4s",
      boxShadow:dark?"0 4px 24px rgba(0,0,0,0.4)":"0 4px 20px rgba(0,0,0,0.08)"}}>
      {/* The polynomial is the hero, and an instruction to tap and read p(x)
          is redundant with the buttons' own faces, so only the search range
          survives. */}
      <div style={{textAlign:"center",fontFamily:"'Fraunces',serif",fontSize:"2.15rem",
        fontWeight:800,color:pal.ink,marginBottom:"0.6rem",lineHeight:1.25,
        letterSpacing:"-0.02em"}}>
        p(x) = x³ − 2x² − x + 2
      </div>
      <div style={{textAlign:"center",fontSize:"1.15rem",color:pal.ink2,
        marginBottom:"0.7rem",lineHeight:1.6}}>
        a root hides between −3 and 5
      </div>
      <div style={{display:"grid",gridTemplateColumns:"repeat(3,1fr)",
        gap:"0.4rem",marginBottom:"0.9rem"}}>
        {CANDS.map(v=>{
          const pv = poly(v)
          const isRoot = Math.abs(pv)<0.001
          const tried = xTried[v]!==undefined
          return <motion.button key={v} whileHover={!(isRoot&&tried)?{scale:1.08,y:-1}:{}} whileTap={{scale:0.92}}
            onClick={()=>{
              setXTest(v)
              setXTried(t=>({...t,[v]:pv}))
              if(isRoot && phase===0){
                setFoundRoot(v); setPhase(1)
                playSound("discover")
                coachSay("correct",`p(${v}) = 0, so (x−${v}) divides cleanly.`)
              }
            }}
            style={{padding:"0.6rem 0.3rem",borderRadius:10,cursor:"pointer",transition:"border-color 0.2s,background 0.2s",
              textAlign:"center",
              border:`2px solid ${isRoot&&tried?pal.sage:tried?"#A32D2D44":pal.bdr}`,
              background:isRoot&&tried
                ?dark?"rgba(45,90,78,0.25)":"rgba(45,90,78,0.12)"
                :tried?dark?"rgba(163,45,45,0.08)":"rgba(163,45,45,0.04)"
                :dark?"rgba(255,255,255,0.03)":"rgba(0,0,0,0.02)",
              boxShadow:isRoot&&tried?`0 0 12px ${pal.sage}55`:"none"}}>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",
              color:isRoot&&tried?pal.sageT:pal.ink,fontWeight:700}}>{v}</div>
            {tried&&(
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",
                color:isRoot?pal.sageT:"#A32D2D",marginTop:"0.15rem",fontWeight:800}}>
                {isRoot?"root ✓":`p=${pv>0?"+":""}${pv.toFixed(0)}`}
              </div>
            )}
          </motion.button>
        })}
      </div>

      {/* This slide turns on a number, p(a), that the buttons print without
          anything on screen saying what it is the size OF. Here every tap
          raises a bar whose height IS the remainder the claim at the top
          promises, so a root is visibly the one tap with no bar left to
          raise. The curve stays out until a root has been found, because a
          cubic drawn over this window shows all three crossings and would
          end the hunt on the buttons above it; afterwards the other two
          crossings stay dark until they are tapped too, which is what the
          counter is for. */}
      <RootPlot dark={dark} poly={poly} xMin={-3.5} xMax={5.5} yMax={9}
        accent={pal.sageT} showCurve={phase>=1}
        lit={litRoots}
        probes={Object.keys(xTried).map(Number).filter(v=>Math.abs(poly(v))>=0.001)}
        stem={xTried[xTest]!==undefined?xTest:null}
        stemLabel={xTried[xTest]!==undefined
          ? `p(${fmtNeg(xTest)}) = ${poly(xTest)>0?"+":""}${fmtNeg(Math.round(poly(xTest)))}`
          : null}/>
      <div style={{display:"flex",alignItems:"center",gap:"0.6rem",flexWrap:"wrap",
        marginTop:"0.6rem"}}>
        {phase>=1&&(
          <span style={{flexShrink:0,fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",
            fontWeight:800,letterSpacing:"0.06em",textTransform:"uppercase",
            borderRadius:20,padding:"0.3rem 0.8rem",
            color:litRoots.length===rootsHere.length?"#fff":pal.sageT,
            background:litRoots.length===rootsHere.length?pal.sage
              :(dark?`${pal.sage}22`:`${pal.sage}12`),
            border:`1.5px solid ${pal.sage}`}}>
            {litRoots.length===rootsHere.length?"all three lit"
              :`${litRoots.length} of ${rootsHere.length} crossings lit`}
          </span>
        )}
        <span style={{flex:"1 1 200px",fontSize:"1.14rem",color:pal.ink,lineHeight:1.65}}>
          {litRoots.length===rootsHere.length
            ? <>Three crossings on a cubic, which is every root it is permitted to own. Nothing you
                tap from here can be a fourth.</>
            : phase>=1
              ? <>A crossing is a bar with <b style={{color:pal.sageT}}>no height left</b>: nothing
                  over, so that (x−a) goes in exactly.{" "}
                  {rootsHere.length-litRoots.length===1
                    ? "One more number up there does the same."
                    : `${rootsHere.length-litRoots.length} more numbers up there do the same.`}</>
              : <>Each tap raises a bar, and its height is the{" "}
                  <b style={{color:pal.sageT}}>remainder</b> the claim above promises. You are
                  hunting the one value that raises no bar at all.</>}
        </span>
      </div>
    </div></motion.div>

    {/* phase>=1 alone, not also mcqAns===null, so the just-picked
        recolouring and the feedback panel are never unmounted the instant an
        answer lands */}
    {phase>=1&&(
      <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}>
      <Arena dark={dark} col={pal.sage}>
        {/* Flavour `listen`: this checks the claim printed at the top of the
            slide, not anything newly computed. */}
        <ChallengeIntro dark={dark} accent={pal.sage} topic="What a zero remainder means" flavour="listen"
          bridge="The claim at the top of this slide was that dividing by (x−a) leaves p(a) behind, and you have just found an a where p(a) is nothing at all. Read that claim back with a zero in it."
          coachTip="With a zero remainder, p(x) = (x−a)q(x) + 0 is an exact equation for p. That says rather more about the polynomial than the single value p(a) = 0 does."
          answered={mcqAns!==null}
          question={<QPrompt dark={dark} col={pal.sage}>
            You found <span style={{color:pal.sageT}}>p(a) = 0</span>, so the remainder is{" "}
            <span style={{color:pal.sageT}}>zero</span>. What does that make{" "}
            <span style={{color:pal.warmT}}>(x−a)</span>?
          </QPrompt>}/>
        {/* The hint names what to compare the options against, rather than
            restating the question. */}
         <HintButton dark={dark} accent={pal.sage} hint={[
           <>Think about what "remainder zero" would mean for ordinary numbers: 12 divided by 4 leaves nothing, so 4 is a <strong>factor</strong> of 12.</>,
           <>Only one option says the same thing about polynomials. The others describe something you also learned, but not from the remainder.</>,
         ]}/>
        <OptRail dark={dark} label={mcqAns===null?"Pick one of 3":mcqAns===1?"Solved":"Try another"}/>
        <div style={OPT_GRID}>
        {[
          "It means we found a value where p(x)=0, which is useful for graphing",
          "(x−a) divides p(x) with no remainder, so it's an exact factor",
          "It means the polynomial has no more roots after this",
        ].map((opt,i)=>{
          const sel=mcqAns===i, right=i===1
          const isCorrectPick=sel&&right, isWrongPick=sel&&!right
          const solvedQ=mcqAns===1
          const dimmed=mcqAns!==null&&!sel&&!solvedQ
          const {hue,style}=optStyle({dark,i,isCorrectPick,isWrongPick,dimmed,locked:solvedQ})
          return <motion.button key={i} {...optAnim(i,isWrongPick,dimmed)}
            whileHover={!solvedQ?{y:-3,scale:1.02,boxShadow:`0 10px 24px ${hue}3d`}:{}}
            whileTap={!solvedQ?{scale:0.975}:{}} onClick={()=>pickMcq(i)}
            style={style}>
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
        <AnimatePresence>
          {mcqAns!==null&&(
            <CoachReaction dark={dark} solved={mcqAns===1} reaction={mcqReaction}
              takeaway={mcqAns===1 ? <>One evaluation settles whether (x−a) is a factor. Testing a divisor never requires performing the division.</> : undefined}
              explanation={mcqAns===1
                ? <>
                    <ExFormula dark={dark} accent={pal.sage} formula="p(a) = 0  ⟺  (x−a) | p(x)"
                      caption={<>The Factor Theorem, which is the Remainder Theorem read at the one value where the remainder happens to vanish.</>}/>
                    <ExNote dark={dark} accent={pal.sage} label="About the option you did not pick">
                      "A value where p(x) = 0" is true, and it is worth having for a sketch. It just
                      does not hand you a <strong>factor</strong> you can divide out.
                    </ExNote>
                  </>
                : "Still open. Pick again, and the working turns up as soon as it lands."}/>
          )}
        </AnimatePresence>
        {mcqAns===1&&phase<3&&<ContinueButton dark={dark} onClick={()=>setPhase(3)} color={pal.sage}/>}
      </Arena>
      </motion.div>
    )}

    {phase>=3&&(
      <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}>
        <div style={{padding:"0.85rem 1rem",borderRadius:12,marginBottom:"0.9rem",
          background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.06)",
          border:`1.5px solid ${pal.sage}`}}>
          {/* The theorem itself is the hero, then the worked example, then
              what it combines with. */}
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.92rem",fontWeight:800,
            letterSpacing:"0.1em",textTransform:"uppercase",color:pal.sageT,marginBottom:"0.35rem"}}>
            factor theorem
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"2rem",fontWeight:800,
            color:pal.sageT,lineHeight:1.3,letterSpacing:"-0.02em",marginBottom:"0.55rem"}}>
            p(a) = 0 ⟺ (x−a) divides p(x)
          </div>
          {/* The division follows the root actually tapped. The grid above
              lets the learner land on −1, 1 or 2, so naming (x−1) and its
              quotient x²−x−2 outright shows two readers in three a division
              they have not done, of a factor they have not found. Verified
              by synthetic division on 1, −2, −1, 2: at 1 → x²−x−2; at
              −1 → x²−3x+2; at 2 → x²−1. */}
          <div style={{fontSize:"1.18rem",color:pal.ink,lineHeight:1.85}}>
            {(()=>{
              const quo = {
                "1":  <>x²−x−2 = (x−2)(x+1)</>,
                "-1": <>x²−3x+2 = (x−1)(x−2)</>,
                "2":  <>x²−1 = (x−1)(x+1)</>,
              }[String(foundRoot)]
              const fac = foundRoot<0 ? `x+${-foundRoot}` : `x−${foundRoot}`
              return <>Once you know ({fac}) is a factor, divide it out and the cubic drops to{" "}
                {quo}. Pair this with the Rational Root Theorem and you can factor any polynomial
                with rational roots, systematically.</>
            })()}
          </div>
        </div>

        {/* Payoff: why it had to work, using the actual root just found */}
        <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.25}}
          style={{background:dark?"rgba(200,96,42,0.1)":"rgba(200,96,42,0.06)",
            borderRadius:12,padding:"0.9rem 1rem",marginBottom:"0.9rem",
            border:`1.5px solid ${pal.warm}55`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.92rem",
            color:pal.warmT,fontWeight:800,textTransform:"uppercase",letterSpacing:"0.08em",marginBottom:"0.45rem"}}>
            why it had to be this way
          </div>
          <div style={{fontSize:"1.18rem",color:pal.ink,lineHeight:1.8}}>
            {(()=>{
              const rootFactor = foundRoot<0 ? `x+${-foundRoot}` : `x−${foundRoot}`
              const rootMinusRoot = foundRoot<0 ? `${foundRoot}−(${foundRoot})` : `${foundRoot}−${foundRoot}`
              return <>
                Dividing by ({rootFactor}) always leaves{" "}
                <strong style={{color:pal.warmT}}>p(x) = ({rootFactor})·Q(x) + R</strong>, where R has to be
                a plain number, because its degree can't reach the degree-1 divisor. Plug in x={foundRoot}:
                the first term collapses to ({rootMinusRoot})·Q({foundRoot}) = 0, leaving{" "}
                <strong style={{color:pal.warmT}}>p({foundRoot}) = R</strong>. You tested p({foundRoot}) and
                got 0, which is the theorem showing up, not a coincidence.
              </>
            })()}
          </div>
        </motion.div>

        {/* The slide is titled so that long division is never necessary, and
            every use of the theorem above it has remainder zero, so the
            general statement that makes the title true goes here: the
            remainder is p(a) for ANY a, root or not. It costs three lines
            and it is the version that gets used. Verified on this slide's
            own polynomial: p(3) = 27 − 18 − 3 + 2 = 8, so x³−2x²−x+2
            divided by (x−3) leaves remainder 8. */}
        <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.35}}
          style={{borderRadius:16,padding:"1.1rem 1.2rem",marginBottom:"0.9rem",
            border:`2px solid ${pal.sand}`,background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",fontWeight:800,
            letterSpacing:"0.1em",textTransform:"uppercase",color:pal.sandT,marginBottom:"0.5rem"}}>
            You do not need a root for this
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:700,
            color:pal.ink,lineHeight:1.4,marginBottom:"0.75rem"}}>
            Zero remainder is just the <span style={{color:pal.sandT}}>lucky case</span>. The
            theorem hands you the remainder for every a.
          </div>
          <div style={{textAlign:"center",padding:"0.2rem 0 0.6rem"}}>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.75rem",fontWeight:800,
              color:pal.ink,lineHeight:1.45,letterSpacing:"-0.015em"}}>
              p(x) ÷ (x−<span style={{color:pal.warmT}}>3</span>) leaves{" "}
              <span style={{color:pal.warmT}}>p(3)</span> = 27 − 18 − 3 + 2 ={" "}
              <span style={{color:pal.sandT}}>8</span>
            </div>
          </div>
          <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.8}}>
            No division anywhere. Four multiplications and three additions replaced the
            whole long-division layout, which is what the title of this slide meant: you are
            never obliged to divide, because <b style={{color:pal.sandT}}>evaluating is
            dividing</b>, told backwards.
          </div>
          <div style={{marginTop:"0.65rem",fontSize:"1.18rem",color:pal.ink2,lineHeight:1.8}}>
            Reach for it any time a question asks only for the remainder, and whenever you want
            to test a candidate root cheaply: a single evaluation is the whole test.
          </div>
        </motion.div>

        <SlideVerdict dark={dark}/>
        <LevelBadge dark={dark} label="Remainder = p(a) · p(a)=0 → (x−a) is a factor"/>
        <Next dark={dark} onClick={next}/>
      </motion.div>
    )}
  </>
}

// ── Poly_S8: Partial Fractions, split it to integrate it ──────────────────────

// Fraction display: numerator over denominator with a horizontal bar
function Frac({num, den, color, size="1.1rem"}) {
  return (
    <span style={{display:"inline-flex",flexDirection:"column",
      alignItems:"center",verticalAlign:"middle",
      margin:"0 0.15em",lineHeight:1.15,color:color||"inherit"}}>
      <span style={{fontSize:size,fontWeight:700,
        paddingBottom:"0.1em",textAlign:"center",width:"100%"}}>{num}</span>
      <span style={{display:"block",height:"1.5px",width:"100%",
        background:color||"currentColor",margin:"0.05em 0"}}/>
      <span style={{fontSize:size,fontWeight:700,
        paddingTop:"0.1em",textAlign:"center",width:"100%"}}>{den}</span>
    </span>
  )
}


function Poly_S8({next, dark, onGoToPractice}) {
  const tally = useSlideTallies()
  const pal = P(dark)
  const later = useTimers()   // deferred un-pick, cleared on unmount
  const [step, setStep] = useState(0)
  const [picks, setPicks] = useState({})
  const [finished, setFinished] = useState(false)
  const [reactions, setReactions] = useState({}) // step → Coach reaction line
  const s8CorrectRef = useRef(-1), s8WrongRef = useRef(-1)

  const steps = [
    {
      type:"mcq",
      question:"You need ∫ 1/(x−1)(x+1) dx. No formula applies directly. What's the move?",
      opts:[
        "Use partial fractions: split it into simpler pieces",
        "Use substitution u = x²−1",
        "Integrate by parts",
        "The integral doesn't exist",
      ],
      correct:0,
      topic:"Choosing the strategy",
      // Flavour and bridge are per-step data, threaded into the banner
      // below, since one call site renders whichever step is current.
      flavour:"work",
      bridge:"You have exactly one antiderivative in your pocket, ∫1/(x−a) dx, and a fraction whose bottom is two linear factors glued together. Put the first to work on the second.",
      tip:"A substitution needs the derivative of the inside sitting in the numerator, and the numerator here is a bare 1.",
      coach:"Split the fraction into pieces you already know how to integrate.",
      hint:"The only antiderivative you have needs ONE linear factor underneath it. So the question was never how to integrate this fraction. It is how to turn it into two fractions that each already look like the thing you can do.",
      // `ask` is the on-demand hint behind the bulb and names the move;
      // `hint` is the wrong-pick correction; `reveal` is the short line
      // pinned to the accumulated-reveals list; and the worked reasoning on
      // a correct pick lives in `explain`.
      ask:["Only one of these four moves is reversible in the direction you need. Ask which of them UNDOES an operation rather than applying a new one.","The denominator here is already factored, which is a clue about how the fraction was built in the first place."],
      reveal:"Strategy: partial fractions, reversing the addition that made this fraction.",
      explain:(dark)=>(<>
        <ExSteps dark={dark} accent={P(dark).sand} steps={[
          <>The only antiderivative in reach is <strong>∫1/(x−a)dx = ln|x−a|</strong>, which needs a single linear factor underneath.</>,
          <>Partial fractions is the move that produces exactly that shape, by undoing the addition that glued the two factors together.</>,
        ]}/>
      </>),
      keep:<>A fraction with a factored denominator was almost certainly built by adding simpler ones. Undo that addition and the integral becomes routine.</>,
    },
    {
      type:"num",
      question:"Multiply both sides by (x−1)(x+1): 1 = A(x+1) + B(x−1). Set x=1, and the moment (x−1)=0 the whole B-term dies. Solve what's left for A:",
      placeholder:"A =",
      accept:v=>Math.abs(v-0.5)<0.01,
      topic:"Killing the B term",
      flavour:"quick",
      bridge:"Partial fractions was your call, and the identity above is what it produced. Here is the good bit: you get to choose x, and one choice deletes half the equation.",
      tip:"x = 1 is chosen because it is the root of (x−1), the factor A sits above. What A depends on is therefore the other bracket, (x+1), evaluated right there.",
      coach:"A=½. The B term vanished because (x−1)=0 at x=1: choose x to kill a term.",
      hint:"Put x = 1 into the identity and look at B's bracket: it becomes (1−1). Whatever B is, it is now being multiplied by zero, so the whole line collapses to 2A = 1.",
      ask:["Put x = 1 into both bracketed pieces and look at what each one becomes before you do any arithmetic.","One of the two turns into a zero, which leaves a single unknown standing alone."],
      reveal:"At x=1: 2A = 1 → A = ½",
      explain:(dark)=>(<>
        <ExFormula dark={dark} accent={P(dark).warm} formula="2A = 1  →  A = ½"
          caption={<>At x = 1 the identity reads A(1+1) + B(0) = 1, so the B term is simply not there any more. You did not solve for B. You picked an x that made it stop existing.</>}/>
      </>),
      keep:<>Substituting a root of one factor deletes every term containing it. That turns a system in A and B into two independent one-line solves.</>,
    },
    {
      type:"num",
      question:"Same trick, opposite target: set x=−1 so the A-term dies instead. Solve for B:",
      placeholder:"B =",
      accept:v=>Math.abs(v+0.5)<0.01,
      topic:"Killing the A term",
      flavour:"last",
      bridge:"A came out of one well-chosen x, in a single line, no system of equations anywhere. The other factor has a root of its own, so do it again and aim at B.",
      tip:"The bracket left standing this time is (−1−1) rather than (1+1), so it differs from the last one in more than size. Evaluate it before you divide by it.",
      coach:"−2B=1 → B=−½. So 1/(x−1)(x+1) = ½/(x−1) − ½/(x+1). Each half now integrates to a log.",
      hint:"Same move, other target: at x = −1 it is A's bracket that goes to zero. What is left standing is B times (−1−1), so the line reads −2B = 1, minus sign and all.",
      ask:["Same move as last time, aimed at the other factor. Put x = −1 in and see which bracket collapses now.","Keep track of the sign on the bracket that survives: it is not the same one as before."],
      reveal:"At x=−1: −2B = 1 → B = −½",
      explain:(dark)=>(<>
        <ExFormula dark={dark} accent={P(dark).sage} formula="−2B = 1  →  B = −½"
          caption={<>At x = −1 the surviving bracket is (−1−1) = −2, which is where the minus sign on B comes from.</>}/>
        <ExNote dark={dark} accent={P(dark).sage} label="What you have now">
          Together the two solves give <strong>½/(x−1) − ½/(x+1)</strong>, and each half is a
          single linear factor, so each integrates to a log.
        </ExNote>
      </>),
      keep:<>One substitution per distinct root recovers one unknown. However many linear factors there are, you never solve a system.</>,
    },
  ]

  const [reveals, setReveals] = useState([])
  const [numVal, setNumVal] = useState("")

  useEffect(()=>{ setNumVal("") }, [step])

  useEffect(()=>{
    if(!finished) return piPresence("reading", 5000)
    return ()=>piSilence()
  },[finished])

  function pick(i) {
    if(picks[step]!==undefined) return
    const right = steps[step].correct===i
    tally.mark("step"+step, right)
    setPicks(p=>({...p,[step]:i}))
    if(right) {
      playSound("discover")
      setReactions(r=>({...r,[step]:randomVariant(CORRECT_LINES, s8CorrectRef)}))
      setReveals(r=>[...r, steps[step].reveal])
      // No auto-advance: the ContinueButton in the feedback panel below
      // moves to the next step, or reveals the finished summary, only on a
      // click.
    } else {
      playSound("wrong")
      setReactions(r=>({...r,[step]:randomVariant(POLY_WRONG_LINES, s8WrongRef)}))
      later(()=>setPicks(p=>{const n={...p};delete n[step];return n}), 900)
    }
  }

  function submitNum() {
    if(picks[step]!==undefined) return
    const v = parseFloat(String(numVal).replace(",","."))
    const okNum = !isNaN(v) && steps[step].accept(v)
    tally.mark("step"+step, okNum)
    if(okNum) {
      setPicks(p=>({...p,[step]:0}))
      playSound("discover")
      setReactions(r=>({...r,[step]:randomVariant(CORRECT_LINES, s8CorrectRef)}))
      setReveals(r=>[...r, steps[step].reveal])
      // No auto-advance: the ContinueButton below moves forward.
    } else {
      playSound("wrong")
      setReactions(r=>({...r,[step]:randomVariant(POLY_WRONG_LINES, s8WrongRef)}))
    }
  }


  return <>
    {/* The coach line is one sentence. */}
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:"Undo the addition that built this fraction and every piece integrates." },
    ]}/>
    <motion.div initial={{opacity:0,y:-10}} animate={{opacity:1,y:0}} transition={{duration:0.4}}>
      <SlideEyebrow dark={dark} color={pal.sand}>Partial Fractions</SlideEyebrow>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.16rem",fontWeight:800,letterSpacing:"-0.015em",
        color:pal.ink,lineHeight:1.25,marginBottom:"0.6rem"}}>
        You can't integrate this.
        <br/><em style={{color:pal.sandT}}>Until you take it apart.</em>
      </div>
    </motion.div>

    <motion.div initial={{opacity:0,x:-16}} animate={{opacity:1,x:0}} transition={{delay:0.2,duration:0.5}}
      style={{borderLeft:`4px solid ${pal.sand}`,paddingLeft:"0.9rem",marginBottom:"0.9rem"}}>
      {/* The integral that works, the one that does not, and the move, as
          three beats at readable size. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.6rem",fontWeight:700,
        color:pal.ink,lineHeight:1.5,marginBottom:"0.4rem"}}>
        ∫1/(x−a)dx = ln|x−a|
      </div>
      <div style={{fontSize:"1.18rem",color:pal.ink,lineHeight:1.75,marginBottom:"0.4rem"}}>
        Clean and direct. But <>∫ <Frac num="1" den="(x−1)(x+1)" size="1.18rem"/> dx</> has
        no formula at all.
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:800,
        color:pal.sandT,lineHeight:1.45}}>
        So reverse the addition: split it back into integrable pieces.
      </div>
    </motion.div>

    {/* Equation + key insight about the trick */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.35,duration:0.4}}>
      <div style={{background:pal.sand,padding:"0.9rem 1.1rem",borderRadius:"12px 12px 0 0",
        fontFamily:"'Fraunces',serif",fontSize:"1.25rem",color:"#fff",
        textAlign:"center",fontWeight:700,letterSpacing:"0.01em",
        boxShadow:`0 6px 24px ${pal.sand}33`}}>
        <span style={{display:"flex",alignItems:"center",justifyContent:"center",
          gap:"0.6rem",flexWrap:"wrap"}}>
          <Frac num="1" den="(x−1)(x+1)" color="#fff" size="1.6rem"/>
          <span style={{color:"rgba(255,255,255,0.85)",fontSize:"1.8rem"}}>=</span>
          <Frac num="A" den="x−1" color="rgba(255,255,255,0.9)" size="1.6rem"/>
          <span style={{color:"rgba(255,255,255,0.85)",fontSize:"1.6rem"}}>+</span>
          <Frac num="B" den="x+1" color="rgba(255,255,255,0.9)" size="1.6rem"/>
        </span>
      </div>
      <div style={{background:dark?"rgba(168,137,62,0.12)":"rgba(168,137,62,0.07)",
        padding:"0.7rem 1rem",borderRadius:"0 0 12px 12px",marginBottom:"0.9rem",
        border:`1.5px solid ${pal.sand}`,borderTop:"none"}}>
        {/* The multiplication, the trick, and its two instances, as a lead
            plus two colour matched cards. */}
        <div style={{fontSize:"1.18rem",color:pal.ink,lineHeight:1.8,marginBottom:"0.55rem"}}>
          Multiply both sides by (x−1)(x+1) → <strong>1 = A(x+1) + B(x−1)</strong>.
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:800,
          color:pal.sandT,lineHeight:1.45,marginBottom:"0.55rem"}}>
          The trick: choose x so one term vanishes.
        </div>
        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"0.55rem"}}>
          {[
            {col:pal.warm,head:"Set x = 1",body:"B(1−1) = 0, so B disappears and A is alone"},
            {col:pal.sage,head:"Set x = −1",body:"A(−1+1) = 0, so only B remains"},
          ].map(({col,head,body},i)=>(
            <div key={i} style={{borderRadius:11,padding:"0.7rem 0.8rem",
              border:`2px solid ${col}`,background:dark?`${col}16`:`${col}0b`}}>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:800,
                color:col,lineHeight:1.3,marginBottom:"0.25rem"}}>{head}</div>
              <div style={{fontSize:"1.05rem",color:pal.ink,lineHeight:1.55}}>{body}</div>
            </div>
          ))}
        </div>
      </div>
    </motion.div>

    {/* Accumulated reveals */}
    {reveals.length>0&&(
      <div style={{display:"flex",flexDirection:"column",gap:"0.4rem",marginBottom:"0.8rem"}}>
        {reveals.map((r,i)=>{
          // Each strip is keyed to the step that produced it: sand for the
          // strategy call, then the colour of the card that found that
          // letter, matching the ExFormula accents those two steps use.
          // Taken from index parity instead, the A result, won by setting
          // x = 1 on the WARM card at the top of the slide, comes out sage,
          // and the B result, won at x = −1 on the SAGE card, comes out
          // warm: a readout wearing the colour of the other substitution is
          // the one thing a colour must never do here.
          const rc  = [pal.sand, pal.warm, pal.sage][i] || pal.sand
          const rcT = [pal.sandT, pal.warmT, pal.sageT][i] || pal.sandT
          return (
          <motion.div key={i}
            initial={{opacity:0,x:-20}} animate={{opacity:1,x:0}}
            transition={{type:"spring",stiffness:280,damping:20}}
            style={{display:"flex",gap:"0.6rem",alignItems:"center",
              padding:"0.65rem 0.9rem",borderRadius:10,
              background:dark?`${rc}20`:`${rc}10`,
              border:`2px solid ${rc}`,
              boxShadow:dark?`0 2px 12px ${rc}33`:`0 2px 10px ${rc}22`}}>
            <span style={{color:rcT,fontWeight:700,fontSize:"1.1rem"}}>✓</span>
            <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
              color:pal.ink,fontWeight:700,lineHeight:1.5}}>{r}</span>
          </motion.div>
          )
        })}
      </div>
    )}

    {/* The current question: an MCQ for the strategy step, direct numeric
        solving for A and B. Gated on `finished` rather than `allDone`, so
        the last step's own feedback panel and Continue button get their
        moment on screen before the wrap-up card appears, instead of swapping
        in on the same render the correct answer lands. */}
    {!finished&&(
      <motion.div key={step} initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}>
        {/* The label names the move and the coach carries the pointer that
            helps on this step. A label such as "Step 2 of 3" says where the
            reader is, not what is being asked. */}
      <Arena dark={dark} col={pal.sand}>
        <ChallengeIntro dark={dark} accent={pal.sand} topic={steps[step].topic}
          flavour={steps[step].flavour} bridge={steps[step].bridge} coachTip={steps[step].tip}
          answered={picks[step]!==undefined}
          question={<QPrompt dark={dark} col={pal.sand}>{steps[step].question}</QPrompt>}/>
        {/* `ask` is the on-demand hint for each of the three steps, and it
            names a move rather than running the arithmetic. */}
        <HintButton dark={dark} accent={pal.sand} hint={steps[step].ask}/>
        <OptRail dark={dark} label={
          steps[step].type==="mcq"
            ? (picks[step]===undefined?`Pick one of ${steps[step].opts.length}`:picks[step]===steps[step].correct?"Solved":"Try another")
            : (picks[step]===undefined?"Type your answer":"Solved")}/>
        {steps[step].type==="mcq" ? <div style={OPT_GRID}>{steps[step].opts.map((opt,i)=>{
          const sel=picks[step]===i, right=i===steps[step].correct
          const isCorrectPick=sel&&right, isWrongPick=sel&&!right
          const solvedQ=picks[step]===steps[step].correct
          const dimmed=picks[step]!==undefined&&!sel&&!solvedQ
          const {hue,style}=optStyle({dark,i,isCorrectPick,isWrongPick,dimmed,locked:solvedQ})
          return <motion.button key={i} {...optAnim(i,isWrongPick,dimmed)}
            whileHover={!solvedQ?{y:-3,scale:1.02,boxShadow:`0 10px 24px ${hue}3d`}:{}}
            whileTap={!solvedQ?{scale:0.975}:{}} onClick={()=>pick(i)}
            style={style}>
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",width:36,height:36,flexShrink:0,
              fontWeight:800,display:"flex",alignItems:"center",justifyContent:"center",borderRadius:12,
              background:isCorrectPick?pal.sage:isWrongPick?"#A32D2D":`${hue}1f`,
              border:`1.5px solid ${isCorrectPick?pal.sage:isWrongPick?"#A32D2D":`${hue}80`}`,
              color:(isCorrectPick||isWrongPick)?"#fff":hue}}>
              {isCorrectPick?"✓":isWrongPick?"✗":String.fromCharCode(65+i)}
            </span>
            <span style={{minWidth:0}}>{opt}</span>
          </motion.button>
        })}</div> : (
          <div style={{display:"flex",alignItems:"center",gap:"0.7rem",
            padding:"0.9rem 1rem",borderRadius:11,
            background:dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.03)",
            border:`1.5px solid ${pal.bdr}`}}>
            <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",
              color:pal.sandT,fontWeight:800}}>{steps[step].placeholder}</span>
            {picks[step]!==undefined ? (
              <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",fontWeight:800,color:pal.sageT}}>
                {numVal} ✓
              </span>
            ) : (<>
              <NumInput value={numVal}
                onChange={v=>{
                  setNumVal(v)
                  setReactions(r=>{ const n={...r}; delete n[step]; return n })
                }}
                onEnter={submitNum} placeholder="?" width="4.5rem"/>
              <motion.button whileHover={{y:-2}} whileTap={{scale:0.96}} onClick={submitNum}
                style={{background:pal.sand,border:"none",borderRadius:9,padding:"0.6rem 1.2rem",
                  color:"#fff",fontSize:"1.08rem",fontWeight:700,cursor:"pointer"}}>
                Check
              </motion.button>
            </>)}
          </div>
        )}

        {/* The coach reacts INSIDE the feedback box on every answer, right
            or wrong, for the MCQ step and the numeric steps alike. */}
        <AnimatePresence>
          {steps[step].type==="mcq" ? (
            picks[step]!==undefined && (
              <CoachReaction dark={dark} solved={picks[step]===steps[step].correct} reaction={reactions[step]}
                takeaway={picks[step]===steps[step].correct ? steps[step].keep : undefined}
                explanation={picks[step]===steps[step].correct ? steps[step].explain(dark) : steps[step].hint}/>
            )
          ) : (
            reactions[step] && (
              <CoachReaction dark={dark} solved={picks[step]!==undefined} reaction={reactions[step]}
                takeaway={picks[step]!==undefined ? steps[step].keep : undefined}
                explanation={picks[step]!==undefined ? steps[step].explain(dark) : steps[step].hint}/>
            )
          )}
        </AnimatePresence>

        {/* Manual Continue, never an auto-advance */}
        {picks[step]!==undefined && (
          step < steps.length-1
            ? <ContinueButton dark={dark} onClick={()=>setStep(s=>s+1)} color={pal.sand} label="Next →"/>
            : <ContinueButton dark={dark} onClick={()=>setFinished(true)} color={pal.sage} label="See the full picture →"/>
        )}
      </Arena>
      </motion.div>
    )}

    {finished&&(
      <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}>
        <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.9rem",
          background:dark?"rgba(45,90,78,0.12)":"rgba(45,90,78,0.07)",
          border:`2px solid ${pal.sage}`,
          boxShadow:dark?"0 4px 20px rgba(45,90,78,0.3)":"0 4px 16px rgba(45,90,78,0.15)"}}>
          <motion.div initial={{scale:0.8,opacity:0}} animate={{scale:1,opacity:1}}
            transition={{type:"spring",stiffness:260}}
            style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
              color:pal.sageT,fontWeight:700,marginBottom:"0.7rem"}}>
            <span style={{display:"flex",alignItems:"center",
              justifyContent:"center",gap:"0.6rem"}}>
              <Frac num="½" den="x−1" color={pal.sage} size="1.7rem"/>
              <span style={{color:pal.ink,fontSize:"1.7rem"}}>−</span>
              <Frac num="½" den="x+1" color={pal.sage} size="1.7rem"/>
            </span>
          </motion.div>
          <div style={{fontSize:"1.18rem",color:pal.ink,lineHeight:1.85,marginBottom:"0.5rem"}}>
            Each piece integrates:
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.6rem",textAlign:"center",
            color:pal.sageT,fontWeight:800,marginBottom:"0.6rem",lineHeight:1.45}}>
            <Frac num="1" den="2" size="1.25rem"/> ln|x−1| −{" "}
            <Frac num="1" den="2" size="1.25rem"/> ln|x+1| + C
          </div>
          <div style={{fontSize:"1.18rem",color:pal.ink,lineHeight:1.85}}>
            <strong style={{color:pal.sageT}}>Partial fractions</strong> turn any rational
            function into a sum of pieces your formulas can handle, and the polynomial roots
            in the denominator are the splitting points.
          </div>
        </div>

        {/* The setup rule, which is the part that is genuinely hard to
            guess. With one clean case run on the slide, two distinct linear
            factors and a constant on top, nothing here transfers off that
            example. All three standard forms are below, plus the degree
            precondition that gets forgotten on a first attempt. */}
        <div style={{borderRadius:16,padding:"1.1rem 1.2rem",marginBottom:"0.9rem",
          border:`2px solid ${pal.sand}`,background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",fontWeight:800,
            letterSpacing:"0.1em",textTransform:"uppercase",color:pal.sandT,marginBottom:"0.5rem"}}>
            Setting one up on your own
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:700,
            color:pal.ink,lineHeight:1.4,marginBottom:"0.75rem"}}>
            First, a gate: the top must have{" "}
            <span style={{color:"#A32D2D"}}>lower degree</span> than the bottom.
          </div>
          {/* The gate and the one rule that decides every numerator, above
              the three shapes, which are that rule met three times. */}
          <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.8,marginBottom:"0.9rem"}}>
            If it does not, divide first and split whatever is left over. Skipping this is the
            usual reason a setup refuses to solve. Past the gate it is one piece per factor, and a
            single rule decides every numerator: it sits <b style={{color:pal.sandT}}>one degree
            below its own denominator</b>. The three shapes below are that one rule, met three
            times.
          </div>
          <div style={{display:"flex",flexDirection:"column",gap:"0.5rem"}}>
            {[
              {col:pal.sage,f:"(x − a)",p:"A / (x − a)",
               body:<>A distinct linear factor gets a single constant on top, and the cover-up trick finds it in one substitution.</>},
              {col:pal.warm,f:"(x − a)²",p:"A/(x − a) + B/(x − a)²",
               body:<>A repeated factor needs one piece at <b style={{color:pal.warmT}}>every</b> power up to its multiplicity, or the sum cannot reproduce the original.</>},
              {col:"#7b5ea7",f:"x² + bx + c",p:"(Ax + B) / (x² + bx + c)",
               body:<>A quadratic that will not factor over the reals gets a <b style={{color:"#7b5ea7"}}>linear</b> numerator, not a constant. One degree lower than its denominator, same as everywhere else.</>},
            ].map(({col,f,p,body},i)=>(
              <div key={i} style={{borderRadius:12,padding:"0.8rem 0.9rem",
                border:`1.5px solid ${col}`,background:dark?`${col}12`:`${col}08`}}>
                <div style={{display:"flex",alignItems:"baseline",gap:"0.6rem",flexWrap:"wrap",
                  marginBottom:"0.3rem"}}>
                  <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.15rem",fontWeight:800,
                    color:pal.ink2}}>{f}</span>
                  <span style={{color:pal.ink2,fontSize:"1.05rem"}}>→</span>
                  <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.35rem",fontWeight:800,
                    color:col}}>{p}</span>
                </div>
                <div style={{fontSize:"1.15rem",color:pal.ink,lineHeight:1.6}}>{body}</div>
              </div>
            ))}
          </div>
          <div style={{marginTop:"0.9rem",fontSize:"1.2rem",color:pal.ink2,lineHeight:1.8}}>
            Reach for the whole technique whenever a rational function blocks you, in an integral,
            in an inverse Laplace transform, or in a series expansion.
          </div>
        </div>

        <SlideVerdict dark={dark}/>
        <LevelBadge dark={dark} label="Partial fractions: split → integrate each piece"/>
        <motion.button onClick={()=>onGoToPractice?.()}
          whileHover={{y:-2}} whileTap={{scale:0.97}}
          style={{display:"block",width:"100%",padding:"0.95rem",
            background:pal.warm,border:"none",borderRadius:13,color:"#fff",
            fontSize:"1.05rem",fontWeight:700,cursor:"pointer",
            boxShadow:`0 6px 24px ${pal.warm}44`}}>
          Go to Practice →
        </motion.button>
      </motion.div>
    )}
  </>
}



function buildSlides(dark) {
  const pal = P(dark)
  return [
    { accent:pal.warm, content:({next,dark,onGoToPractice})=><PolySlide1 next={next} dark={dark}/> },
    { accent:pal.sage, content:({next,dark})=><PolySlide2 next={next} dark={dark}/> },
    { accent:pal.warm, content:({next,dark})=><PolySlide3 next={next} dark={dark}/> },
    { accent:pal.sand, content:({next,dark})=><PolySlide4 next={next} dark={dark}/> },
    { accent:pal.sage, content:({next,dark,onGoToPractice})=><PolySlide5 next={next} dark={dark} onGoToPractice={onGoToPractice}/> },
    { accent:pal.warm, content:({next,dark})=><Poly_S6 next={next} dark={dark}/> },
    { accent:pal.sage, content:({next,dark})=><Poly_S7 next={next} dark={dark}/> },
    { accent:pal.sand, content:({next,dark,onGoToPractice})=><Poly_S8 next={next} dark={dark} onGoToPractice={onGoToPractice}/> },
  ]
}

export default function PolynomialsModule({sent,mode,darkMode,onComplete,onGoToPractice,startSlide,onSlideChange}){
  // Re-entering the chapter starts the slide tallies from nothing.
  useEffect(()=>{ resetTally() },[])
  const pal=P(darkMode)
  // `sent` is set when the reader was aimed at a specific slide from outside
  // the chapter, by a panel that knows exactly which slide dismantles the
  // belief it is about. Module skips its own Learn/Practice intro for such a
  // visit, so opening this component's OWN landing page with the same two
  // choices would ask the reader where they want to go straight after
  // sending them somewhere.
  const [view,setView]=useState(mode==="practice"?"practice":(sent?"learn":"landing"))
  const [slide,setSlide]=useState(startSlide||0)
  // `visited` tracks every slide index reached in this Learn session, and
  // the render below keeps each of those mounted for good, hidden with CSS
  // `display` when it is not the current one, so a slide's internal state,
  // the answered questions, the revealed phases and hints and the dialled
  // sliders, sits untouched until the reader comes back. Giving the visible
  // slide's subtree a `key={slide}` inside AnimatePresence instead unmounts
  // it completely on the way out and builds a brand new one, with fresh
  // useState everywhere, on the way back, so Previous returns a slide as if
  // it had never been seen. A slide never reached is not mounted at all, so
  // nothing narrates ahead of the reader.
  const [visited,setVisited]=useState(()=>new Set([startSlide||0]))
  // `visited` is extended here, from the current slide, rather than only in
  // goNext: every other way of arriving at a slide, Previous included, and
  // resuming a saved session at an index nobody walked to in THIS session,
  // moves `slide` to an index the render guard below counts as unvisited,
  // and the page comes back empty with only the header on it. Tracking it
  // here covers every route in, including ones added later, instead of
  // patching each navigation callback.
  useEffect(()=>{ setVisited(v=>v.has(slide)?v:new Set(v).add(slide)) },[slide])
  const slides=buildSlides(darkMode)
  useEffect(()=>{ if(view==="landing"||view==="practice")return; onSlideChange?.(slide, slides.length) }, [slide, view])
  useEffect(()=>{ piSilence(); stopSpeaking() },[])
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

  if(view==="landing") return (
    <motion.div initial={{opacity:0,y:16}} animate={{opacity:1,y:0}} style={{maxWidth:720,margin:"0 auto",padding:"1rem"}}>

      <div style={{display:"flex",alignItems:"center",gap:"1.2rem",flexWrap:"wrap",marginBottom:"1.3rem",paddingTop:"0.6rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.3rem",fontWeight:500}}>
          <span style={{color:pal.warmT}}>aₙ</span><span style={{color:pal.ink}}>xⁿ+...+</span>
          <span style={{color:pal.sageT}}>a₁</span><span style={{color:pal.ink}}>x+</span>
          <span style={{color:pal.sandT}}>a₀</span>
        </div>
        <svg width="140" height="88" viewBox="0 0 140 88" style={{flexShrink:0,opacity:0.6}}>
          <motion.path d="M 8 20 C 35 20, 35 68, 62 68 C 89 68, 89 12, 116 12 C 128 12, 132 30, 132 44"
            fill="none" stroke={pal.warm} strokeWidth={3.5} strokeLinecap="round"
            initial={{pathLength:0,opacity:0}} animate={{pathLength:1,opacity:1}}
            transition={{duration:1.3,ease:"easeInOut",delay:0.25}}/>
        </svg>
      </div>

      <h1 style={{fontFamily:"'Fraunces',serif",fontSize:"2.2rem",fontWeight:400,color:pal.ink,marginBottom:"0.5rem"}}>Polynomials</h1>
      <p style={{fontSize:"1.15rem",color:pal.ink2,lineHeight:1.85,marginBottom:"1.6rem",maxWidth:560}}>Every curve on a screen is secretly made of the same thing. Polynomials, sums of powers of x, can approximate any smooth function. Your phone, your GPS, every 3D game: they compute polynomials.</p>

      <div style={{display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:"0.6rem",marginBottom:"2rem"}}>
        {[
          {icon:"📱",label:"Curve fitting on screens"},
          {icon:"🎮",label:"3D game curves"},
          {icon:"📡",label:"Signal approximation"},
          {icon:"🧮",label:"Calculator algorithms"},
        ].map((app,i)=>(
          <motion.div key={app.label} initial={{opacity:0,y:10}} animate={{opacity:1,y:0}} transition={{delay:0.5+i*0.08}}
            style={{background:pal.card,border:`1px solid ${pal.bdr}`,borderRadius:12,padding:"0.7rem 0.4rem",textAlign:"center"}}>
            <div style={{fontSize:"1.4rem",marginBottom:"0.25rem"}}>{app.icon}</div>
            <div style={{fontSize:"0.8rem",color:pal.ink2,lineHeight:1.3}}>{app.label}</div>
          </motion.div>
        ))}
      </div>

      {/* The one strip on this screen that knows who is arriving. */}
      <ChapterVoice n={4} dark={darkMode} style={{marginBottom:"1.8rem"}}
        first={<>A polynomial is a sum of powers, and the whole of its shape is settled by two things: <b style={{color:pal.ink}}>the top term and the roots</b>. The first decides what happens far out, the others decide everything in between.</>}/>

      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"1rem"}}>{[{key:"learn",icon:"📖",label:"Learn",accent:pal.warm,desc:"Taylor series, roots, Vieta, asymptotes, and splitting a fraction you cannot integrate."},{key:"practice",icon:"⚡",label:"Practice",accent:pal.sage,desc:"Sixteen questions and three lives. Every answer is followed by why, including the ones you got right."}].map(({key,icon,label,desc,accent})=><motion.button key={key} whileHover={{y:-3,boxShadow:`0 12px 32px ${accent}33`}} whileTap={{scale:0.97}} onClick={()=>{if(key==="learn"){setView("learn")}else onGoToPractice?.()}} style={{background:pal.card,border:`2px solid ${pal.bdr}`,borderTop:`4px solid ${accent}`,borderRadius:16,padding:"1.5rem 1.2rem",cursor:"pointer",textAlign:"left"}}><div style={{fontSize:"1.9rem",marginBottom:"0.5rem"}}>{icon}</div><div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,marginBottom:"0.4rem"}}>{label}</div><div style={{fontSize:"1.1rem",color:pal.ink2,lineHeight:1.6}}>{desc}</div></motion.button>)}</div>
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

  return <div>
    <div style={{display:"flex",alignItems:"center",gap:"1rem",maxWidth:720,margin:"0 auto",marginBottom:"1rem"}}>
      <motion.button whileHover={{scale:1.03,x:-2,boxShadow:`0 4px 14px ${pal.warm}38`}} whileTap={{scale:0.97}}
        onClick={goPrevOrExit}
        style={{background:`${pal.warm}14`,border:`1.5px solid ${pal.warm}50`,borderRadius:10,
          padding:"0.5rem 1rem",color:pal.warmT,fontSize:"0.78rem",fontWeight:600,
          fontFamily:"'DM Mono',monospace",letterSpacing:"0.1em",
          textTransform:"uppercase",cursor:"pointer",minHeight:40,
          display:"flex",alignItems:"center",gap:"0.4rem",
          boxShadow:`0 2px 8px ${pal.warm}14`,transition:"box-shadow 0.2s"}}>
        ← Previous
      </motion.button>
      <div style={{flex:1,height:1,background:`linear-gradient(90deg,transparent,${pal.bdr},transparent)`}}/>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",color:pal.ink2,flexShrink:0}}>
        {slide+1} / {slides.length}
      </div>
    </div>
    {/* See the `visited` note near this component's useState calls. Every
        slide ever reached stays mounted here permanently, with display:none
        when it is not the current one, instead of being swapped for a fresh
        instance on every navigation, so Previous returns to exactly how that
        slide was left. Framer Motion still plays each slide's enter
        animation, but only the ONE time it first mounts: flipping `display`
        on an already-mounted node never re-triggers initial to animate, so a
        revisit shows instantly, mid-progress, with no replayed intro and no
        replayed narration. */}
    <div style={{position:"relative",maxWidth:720,margin:"0 auto"}}>
      {slides.map((s,i)=>{
        if(!visited.has(i) && i!==slide) return null
        return (
          <div key={i} style={{display:i===slide?"block":"none"}}>
            <motion.div id={i===slide?"kaus-slide":undefined}
              initial={{opacity:0,y:24,scale:0.98}}
              animate={{opacity:1,y:0,scale:1}}
              transition={{duration:0.32,ease:[0.25,0.46,0.45,0.94]}}
              style={{background:pal.card,border:`1px solid ${pal.bdr}`,
                borderTop:`3px solid ${s.accent}`,borderRadius:18,
                padding:"2.2rem 2.4rem",
                boxShadow:darkMode?"0 8px 48px rgba(0,0,0,0.5)":"0 8px 48px rgba(0,0,0,0.08)"}}>
              <SlideScope id={"m4s"+i}>{s.content({next:goNext,onGoToPractice:goToPractice,onComplete,dark:darkMode})}</SlideScope>
            </motion.div>
          </div>
        )
      })}
    </div>
  </div>
}
