import { useState, useEffect, useRef, useId, createContext, useContext } from "react"
import { motion, AnimatePresence } from "framer-motion"
import { coachSay, piPresence, piSilence } from "../CoachOverlay"
import Coach, { stopSpeaking, CoachRead } from "../Coach"
import ChapterVoice from "../ChapterVoice"
import { CoachGuide } from "../CoachCompanion"
import AskBlock from "../AskBlock"

// ── Sound feedback ──────────────────────────────────────────────────────────
// One AudioContext is created on first use and reused. Browsers cap live
// contexts per document (WebKit at four to six) and this module fires a sound
// dozens of times in one Learn pass, so a context per call reaches the cap,
// the constructor throws, the bare catch swallows it, and every sound in the
// module stays silent for the rest of the session with nothing in the
// console. resume() covers the autoplay policy suspending the context.
let _audioCtx = null
function audioCtx() {
  if (typeof window === 'undefined') return null
  if (!_audioCtx) {
    const AudioCtx = window.AudioContext || window.webkitAudioContext
    if (!AudioCtx) return null
    _audioCtx = new AudioCtx()
  }
  if (_audioCtx.state === "suspended") { try { _audioCtx.resume() } catch {} }
  return _audioCtx
}
function playSound(type) {
  try {
    const ctx = audioCtx()
    if (!ctx) return
    const o = ctx.createOscillator()
    const g = ctx.createGain()
    o.connect(g); g.connect(ctx.destination)
    if (type === "correct") {
      o.frequency.setValueAtTime(520, ctx.currentTime)
      o.frequency.setValueAtTime(660, ctx.currentTime + 0.08)
      g.gain.setValueAtTime(0.18, ctx.currentTime)
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.25)
      o.start(); o.stop(ctx.currentTime + 0.25)
    } else if (type === "wrong") {
      o.frequency.setValueAtTime(280, ctx.currentTime)
      o.frequency.setValueAtTime(220, ctx.currentTime + 0.1)
      g.gain.setValueAtTime(0.15, ctx.currentTime)
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.22)
      o.start(); o.stop(ctx.currentTime + 0.22)
    } else if (type === "tick") {
      o.frequency.setValueAtTime(800, ctx.currentTime)
      g.gain.setValueAtTime(0.08, ctx.currentTime)
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.06)
      o.start(); o.stop(ctx.currentTime + 0.06)
    } else if (type === "discover") {
      o.frequency.setValueAtTime(440, ctx.currentTime)
      o.frequency.setValueAtTime(550, ctx.currentTime + 0.06)
      o.frequency.setValueAtTime(660, ctx.currentTime + 0.12)
      g.gain.setValueAtTime(0.14, ctx.currentTime)
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.3)
      o.start(); o.stop(ctx.currentTime + 0.3)
    }
    // With one long-lived context the nodes no longer die with it, so they
    // are released the moment they finish rather than piling up in its graph.
    o.onended = () => { try { o.disconnect(); g.disconnect() } catch {} }
  } catch(e) {}
}

// ── Deferred UI steps ───────────────────────────────────────────────────────
// A setTimeout that schedules a setState and keeps no handle goes on firing
// into a dead tree when its component unmounts inside the delay, holding the
// whole closure alive, and this module unmounts on navigation. `later` is the
// same call with the handle kept and cleared on unmount.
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

// ── Auto-scroll helper ───────────────────────────────────────────────────────
function ScrollTo({deps=[]}) {
  const ref = useRef(null)
  useEffect(() => {
    if (!ref.current) return
    // The handle is kept and cleared: a slide left during the 80ms delay
    // would otherwise scroll the page from a node that no longer exists.
    const t = setTimeout(() => {
      ref.current?.scrollIntoView({behavior:"smooth",block:"nearest"})
    }, 80)
    return () => clearTimeout(t)
  }, deps)
  return <div ref={ref}/>
}


const P=(dark)=>({ink:dark?"#e8e0d4":"#1a1814",ink2:dark?"#9e9080":"#4a4540",bg2:dark?"#181510":"#f2ede4",bdr:dark?"#2a2620":"#ddd5c8",card:dark?"#1a1714":"#ffffff",warm:dark?"#d4703a":"#c8602a", warmT:dark?"#d4703a":"#b3541f",sage:dark?"#4a8070":"#2d5a4e", sageT:dark?"#569182":"#2d5a4e",sand:dark?"#b89848":"#a8893e", sandT:dark?"#b89848":"#7f6626"})
const RANGE_CSS=`input[type=range].pi-range{-webkit-appearance:none;-moz-appearance:none;appearance:none;width:100%;height:8px;border-radius:999px;outline:none;cursor:pointer;}
input[type=range].pi-range::-webkit-slider-runnable-track{height:8px;border-radius:999px;background:transparent;}
input[type=range].pi-range::-moz-range-track{height:8px;border-radius:999px;background:transparent;}
input[type=range].pi-range::-webkit-slider-thumb{-webkit-appearance:none;width:22px;height:22px;margin-top:-7px;border-radius:50%;background:#fff;border:3px solid var(--pi-thumb,#c8602a);box-shadow:0 2px 6px rgba(0,0,0,0.3);cursor:pointer;transition:transform 0.15s ease;}
input[type=range].pi-range::-webkit-slider-thumb:hover{transform:scale(1.15);}
input[type=range].pi-range::-webkit-slider-thumb:active{transform:scale(1.05);}
input[type=range].pi-range::-moz-range-thumb{width:22px;height:22px;border-radius:50%;background:#fff;border:3px solid var(--pi-thumb,#c8602a);box-shadow:0 2px 6px rgba(0,0,0,0.3);cursor:pointer;}`

// Every Learn slide in this module routes its heading through this one
// component. A 20x3px coloured tick leads the eyebrow, a graphic anchor that
// reads as "new section" before the word itself is read; the eyebrow is a
// touch bigger and more widely tracked; and the heading is about 17% larger
// and a notch heavier, with tighter letter-spacing so the extra size reads as
// considered rather than just bigger. `center` lays the eyebrow row out
// centered for a hero heading.
const SectionTitle=({children,dark=false,eyebrow,accent,center})=>{const pal=P(dark);const ac=accent||pal.warm;return<div style={{marginBottom:"1.2rem"}}>{eyebrow&&<div style={{display:"flex",alignItems:"center",gap:"0.55rem",marginBottom:"0.6rem",justifyContent:center?"center":"flex-start"}}><div style={{width:20,height:3,borderRadius:2,background:ac,flexShrink:0}}/><div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",fontWeight:800,color:ac,textTransform:"uppercase",letterSpacing:"0.15em"}}>{eyebrow}</div></div>}<h2 style={{fontFamily:"'Fraunces',serif",fontSize:"2.05rem",fontWeight:800,color:pal.ink,lineHeight:1.25,letterSpacing:"-0.015em",margin:0,textAlign:center?"center":"left"}}>{children}</h2></div>}
const ConceptCard=({title,formula,body,accent,dark,children})=>{const pal=P(dark);return<div style={{background:pal.card,border:`1px solid ${pal.bdr}`,borderLeft:`5px solid ${accent||pal.warm}`,borderRadius:"0 16px 16px 0",padding:"1.4rem 1.6rem",marginBottom:"1.2rem",boxShadow:dark?"0 2px 12px rgba(0,0,0,0.25)":"0 2px 12px rgba(0,0,0,0.06)"}}>{title&&<div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.8rem",letterSpacing:"0.12em",textTransform:"uppercase",color:accent||pal.warmT,fontWeight:700,marginBottom:"0.5rem"}}>{title}</div>}{formula&&<div style={{fontFamily:"'Fraunces',serif",fontSize:"1.35rem",color:pal.ink,textAlign:"center",padding:"0.6rem 0",marginBottom:body||children?"0.8rem":0}}>{formula}</div>}{body&&<div style={{fontSize:"1.1rem",color:pal.ink,lineHeight:1.7}}>{body}</div>}{children}</div>}
const CC = ConceptCard
const WorkedStep=({n,label,math,accent,dark})=>{const pal=P(dark);return<div style={{display:"flex",gap:"0.8rem",marginBottom:"0.8rem",alignItems:"flex-start"}}><div style={{flexShrink:0,width:26,height:26,borderRadius:"50%",background:accent||pal.warm,color:"#fff",fontSize:"0.72rem",fontWeight:700,display:"flex",alignItems:"center",justifyContent:"center",fontFamily:"'DM Mono',monospace"}}>{n}</div><div style={{flex:1}}><div style={{fontSize:"0.95rem",color:pal.ink2,marginBottom:"0.1rem"}}>{label}</div><div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink}}>{math}</div></div></div>}

// ── The slide verdict ────────────────────────────────────────────────────────
// Every question on a slide reports how it went, first try or not, hint
// opened or not, and Pi reads that back at the foot of the slide, so a slide
// does not end the same way whether it was walked straight through or fought
// for twenty minutes.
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







// ── Coach Pi reaction pools and anti-repeat picker, ported from
// QuadraticModule.jsx: every discrete question below computes one of these
// once per answer and shows it both as the visible feedback header AND as the
// embedded Coach's spoken line, so the reaction is on screen even when speech
// does not fire. A coach line is one short sentence, and the reasoning panel
// underneath carries the explanation. ──────────
const FN_CORRECT_LINES = [
  "That's the machine behaving exactly as it should.",
  "You're seeing the rule now, not guessing at it.",
  "Input in, rule applied, output out. Exactly that.",
  "Not luck. You read the function properly.",
  "That's the shape of it. Same rule, different clothes.",
  "And you memorized nothing to get there.",
  "You followed the rule where it led, not where it looked like it led.",
  "Got it in one.",
]
const FN_WRONG_LINES = [
  "Walk the rule one step at a time and try again.",
  "Recheck what the function actually does to that input.",
  "Natural place to guess from. Look again.",
  "Trace it input to output once more, slowly.",
  "No penalty. Follow the machine through again.",
  "Something got flipped or skipped along the way.",
  "Off by a step. Redo it slowly and see where it changes.",
]
function randomVariant(arr, ref) {
  if (!arr || arr.length === 0) return ""
  if (arr.length === 1) return arr[0]
  let idx = Math.floor(Math.random() * arr.length)
  if (idx === ref.current) idx = (idx + 1) % arr.length
  ref.current = idx
  return arr[idx]
}

// ── Per-slide narration that never blocks: Pi has one short line about
// the slide's topic but never speaks on mount. It waits silently for the
// first interaction (pointerdown or scroll), speaks once, then gets out of
// the way, and it never gates the content below it. ────────────────
function SlideIntro({ dark, beats }) {
  const [open, setOpen] = useState(false)
  const anchorRef = useRef(null)

  // Two correct decisions meet badly here. Every slide the reader has visited
  // STAYS MOUNTED (hidden with display:none) so that Previous keeps its
  // answers, while this intro arms a listener on `window`, which does not
  // care which slide is on screen. A click on Next is a pointerdown, so the
  // slide being left would open ITS intro while hidden, and its Coach speaks
  // with priority, which by design interrupts whatever else is talking. Two
  // guides then advance their beats against each other, each killing the
  // other's line, and the box on screen appears, dies mid sentence, and comes
  // back.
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





function Next({ dark, onClick }) {
  const pal = P(dark)
  return (
    <motion.button onClick={onClick}
      whileHover={{ y:-2, boxShadow:"0 6px 20px rgba(200,96,42,0.3)" }}
      whileTap={{ scale:0.96 }}
      style={{ display:"block", margin:"0.5rem auto 0", padding:"0.65rem 2rem",
               background:pal.warm, border:"none", borderRadius:10,
               color:"#fff", fontSize:"0.95rem", fontWeight:600, cursor:"pointer" }}>
      Continue →
    </motion.button>
  )
}


// The closed hint button carries a slow looping pulse-ring and a periodic
// wiggle on the bulb, and the reveal gets a spring-in bulb pop on top of its
// gradient header and shadow, so asking for help reads as a small reward. An
// instruction is overhead, so it gets the smallest shape that still works:
// two or three words on a pill with a looping motion cue, instead of a
// sentence telling the reader which control to touch.
function ActionPill({dark,col,icon="↔",children,center=true,axis="x"}){
  const pal = P(dark)
  const c = col||pal.warm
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

// A live quantity, big enough to watch, popping on every change, and
// colour-matched to the marker it names in the picture beside it.
function LiveStat({dark,col,label,value,sub}){
  const pal = P(dark)
  return <div style={{borderRadius:12,padding:"0.6rem 0.7rem",textAlign:"center",
    border:`2px solid ${col}`,background:dark?`${col}14`:`${col}0a`}}>
    <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",color:pal.ink2}}>{label}</div>
    <motion.div key={String(value)} initial={{scale:1.3}} animate={{scale:1}}
      transition={{type:"spring",stiffness:420,damping:17}}
      style={{fontFamily:"'DM Mono',monospace",fontSize:"1.85rem",fontWeight:800,
        color:col,lineHeight:1.15}}>{value}</motion.div>
    {sub&&<div style={{fontSize:"0.95rem",color:pal.ink2,lineHeight:1.35}}>{sub}</div>}
  </div>
}

// Four hues that identify the four option slots in a challenge, so A, B, C
// and D are told apart by colour and not only by a letter. They are
// deliberately NOT the palette's sage or the wrong-answer red: those two mean
// "correct" and "incorrect" everywhere in this app, and an option must not
// look like it is already giving the answer away before it is picked.
const OPT_HUES=(dark)=>dark
  ? ["#d4703a","#5b8fb9","#b89848","#8f6bb0"]
  : ["#c8602a","#3f7296","#a8893e","#75579b"]

// ── EXPLANATION KIT ───────────────────────────────────
// A single `explanation` paragraph gave every explanation in the project the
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
  // Numbered boxes make an argument look like an assembly manual, and a
  // number tells the reader nothing the order of the lines does not already
  // tell them. The steps hang off one accent rail, each arriving under the
  // one before it, and the final line, where the answer lands, carries the
  // weight.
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
        letterSpacing:"0.12em",textTransform:"uppercase",color:col,marginBottom:"0.25rem"}}>{label}</div>
      <div style={{fontSize:"1.22rem",color:pal.ink,lineHeight:1.62}}>{children}</div>
    </div>
  </motion.div>
}

// ── THE CARTESIAN FRAME ───────────────────────────────
// A curve on two grey threads is a PICTURE of a curve; the same curve on a
// numbered frame is a curve that can be READ.
//
// Copied verbatim from QuadraticModule (this project's convention: every
// module owns its own copy). Nothing here is adapted:
//   - the axis lines are recessive ink, never an accent colour
//   - the numbers wear a text token, not the curve's colour, so the eye still
//     reads the coloured thing as the subject
//   - the tick step is CHOSEN, not fixed: a step is picked so ticks land no
//     closer than ~26px apart. A plot that labels every unit is a ruler, not
//     a graph.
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
  // its labels out of the viewBox. Rather than drop the numbers or fake the
  // origin, which would print lies, they move to the roomy side of the axis.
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

// ── THE CHALLENGE ARENA ───────────────────────────────
// This module hand-rolls its questions inside seven different slides rather
// than routing them all through MCQ, so the arena is factored into four small
// pieces every one of them can drop in: the panel itself, the question card,
// the status rail, and one option button that knows its own hue. See
// _EXPLANATION_STANDARD.md.
function Arena({dark, col, children, style}) {
  return (
    <div style={{position:"relative",overflow:"hidden",borderRadius:20,
      border:`2px solid ${col}4d`,padding:"1.25rem 1.35rem 1.35rem",marginTop:"1.2rem",
      background:dark?`linear-gradient(150deg, ${col}16, rgba(0,0,0,0.18) 62%)`
        :`linear-gradient(150deg, ${col}0f, rgba(255,255,255,0.7) 62%)`,
      boxShadow:dark?`0 10px 34px ${col}22`:`0 10px 30px ${col}1a`,...style}}>
      <div aria-hidden="true" style={{position:"absolute",top:-70,right:-60,width:200,height:200,
        borderRadius:"50%",background:col,opacity:dark?0.14:0.09,filter:"blur(60px)",pointerEvents:"none"}}/>
      <div style={{position:"relative"}}>{children}</div>
    </div>
  )
}

// The card carries Pi's read of the question as well as the question, so the
// read is part of the ask instead of a separate block stacked under it. Pass
// `coachTip` and the arena's own answered flag.
function QCard({dark, col, children, answered, coachTip}) {
  const pal = P(dark)
  return (
    <div style={{borderRadius:15,padding:"0.95rem 1.1rem",
      border:`1.5px solid ${col}45`,background:dark?"rgba(0,0,0,0.22)":"rgba(255,255,255,0.72)",
      marginBottom:"1rem"}}>
      <AskBlock node={children} col={col} dark={dark}/>
      {/* Pi's read of the question, rendered under the ask. Every `coachTip`
          written at a call site below reaches the screen through this one
          node. */}
      <CoachRead tip={coachTip} dark={dark} col={col} id="fn-qcard"/>
    </div>
  )
}

function PickRail({dark, label}) {
  const pal = P(dark)
  return (
    <div style={{display:"flex",alignItems:"center",gap:"0.5rem",marginBottom:"0.55rem"}}>
      <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.74rem",fontWeight:800,
        letterSpacing:"0.14em",textTransform:"uppercase",color:pal.ink2}}>{label}</span>
      <span style={{flex:1,height:1,background:pal.bdr}}/>
    </div>
  )
}

function OptGrid({children}) {
  return <div style={{display:"grid",gap:"0.65rem",
    gridTemplateColumns:"repeat(auto-fit,minmax(255px,1fr))"}}>{children}</div>
}

// `mark` is null, "correct" or "wrong"; `dim` fades the options you did not
// pick once a pick has landed; `shake` is the wrong-answer wobble.
function OptBtn({dark, i, mark=null, dim=false, shake=false, disabled=false, onClick, children}) {
  const pal = P(dark)
  const hue = OPT_HUES(dark)[i%4]
  let bg=dark?"rgba(255,255,255,0.03)":"#fff", brd=`${hue}55`, txt=pal.ink, fw=600, sh="none"
  if (mark==="correct") { bg=dark?"rgba(45,90,78,0.24)":"rgba(45,90,78,0.1)"; brd="#2D5A4E"; txt=pal.sage; fw=800; sh="0 6px 20px rgba(45,90,78,0.28)" }
  if (mark==="wrong")   { bg=dark?"rgba(163,45,45,0.22)":"rgba(163,45,45,0.08)"; brd="#A32D2D"; txt="#A32D2D"; sh="0 6px 20px rgba(163,45,45,0.22)" }
  return (
    <motion.button
      initial={{opacity:0,y:14,scale:0.97}}
      animate={shake?{opacity:1,y:0,scale:1,x:[0,-7,7,-5,5,0]}:{opacity:dim?0.55:1,y:0,scale:1,x:0}}
      transition={shake?{x:{duration:0.42}}:{delay:0.06+i*0.07,type:"spring",stiffness:290,damping:22}}
      whileHover={disabled?{}:{y:-3,scale:1.02,boxShadow:`0 10px 24px ${hue}3d`}}
      whileTap={disabled?{}:{scale:0.975}}
      onClick={()=>{ if(!disabled) onClick?.() }}
      style={{padding:"0.95rem 1.05rem",borderRadius:15,border:`2px solid ${brd}`,
        textAlign:"left",fontSize:"1.18rem",lineHeight:1.4,fontFamily:"inherit",
        cursor:disabled?"default":"pointer",background:bg,color:txt,fontWeight:fw,
        display:"flex",alignItems:"center",gap:"0.8rem",width:"100%",boxShadow:sh}}>
      <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",width:36,height:36,flexShrink:0,
        fontWeight:800,display:"flex",alignItems:"center",justifyContent:"center",borderRadius:12,
        background:mark==="correct"?"#2D5A4E":mark==="wrong"?"#A32D2D":`${hue}1f`,
        border:`1.5px solid ${mark==="correct"?"#2D5A4E":mark==="wrong"?"#A32D2D":`${hue}80`}`,
        color:mark?"#fff":hue}}>
        {mark==="correct"?"✓":mark==="wrong"?"✗":String.fromCharCode(65+i)}
      </span>
      <span style={{minWidth:0}}>{children}</span>
    </motion.button>
  )
}

// Pi hands the hint over himself, and each sentence is a numbered beat, so a
// two-sentence hint reads as two moves to make. Pi is silent here on purpose:
// the text beside him IS the delivery, and a second voice over the challenge
// coach would be two Pis at once.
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
          onClick={()=>{setShown(true);onOpen&&onOpen();playSound("tick")}}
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
                style={{fontSize:"1.15rem",display:"inline-block"}}>💡</motion.span>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.84rem",
                color:"#fff",fontWeight:800,textTransform:"uppercase",
                letterSpacing:"0.11em"}}>Hint</span>
            </div>
            {/* The hint body is set at 1.25rem, a string hint arrives one
                sentence at a time with a stagger, and any <strong> an author
                wrote into a hint gets the tinted monospace pill the reasoning
                panel already uses, so a formula inside a hint reads as a
                formula. An array of JSX parts is accepted too, for hints
                wanting both. */}
            <div className="hint-body" style={{background:dark?`${col}1c`:`${col}0d`,
              padding:"1.15rem 1.3rem",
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

// This module does not funnel its Learn questions through one shared MCQ
// (each slide builds its own inline widget around its own interaction), so
// the presentation is factored out here and dropped on top of every one of
// them: a banner with the per-question topic on a filled pill, a rule
// underneath it, and Pi speaking, shown only until the question is answered,
// since the feedback box below then has its own Coach reacting to the actual
// pick and two talking avatars at once would fight each other.
//
// ── The challenge system ────────────────────────────────────────────────────
// A challenge declares what KIND of moment it is, a quick check, a trap, a
// prediction, the last one on this idea, so consecutive questions do not look
// identical, and `bridge` gives Pi a line written for THAT question, carrying
// over from what the slide has just taught. There is no pool of generic
// teases behind it: a challenge either has something worth saying or Pi keeps
// quiet.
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
// is about what you have just read rather than about a question you have not
// reached yet.
function CoachBridge({ dark, bridge, answered }) {
  if (answered || !bridge) return null
  return (
    <div style={{position:"relative",display:"flex",alignItems:"center",gap:"0.5rem",marginBottom:"0.75rem"}}>
      <Coach mood="challenge" message={bridge} size={58} showBubble autoSpeak speakOnVisible
        dark={dark}/>
    </div>
  )
}


// A labelled "why" header separates the explanation from the coach's reaction
// above it, and the scoped `.mcq-explain` rule gives every <strong> already
// written into these explanations its own monospace treatment in ITS OWN
// inline colour, so computed values and conclusions pop out of the prose with
// no rewriting of the explanation strings themselves. (A scoped <style> in
// JSX is already how Coach.jsx ships its keyframes.)
//
// Marking a value without its context is wasted. A grey block around a number
// cuts the sentence into pieces and says only that the number is a number:
// the reader still has to work out what it MEANS from the words either side,
// and those words are then visually demoted. The value keeps its monospace
// and picks up a coloured rule underneath instead, so it stays inside the
// sentence that gives it meaning and the sentence reads straight through. The
// same idea drives the rest of the kit: the point leads instead of trailing,
// the working is one rail rather than numbered boxes, and the body is big
// enough to read (see Takeaway and ExSteps below).
const MCQ_EXPLAIN_CSS = `.mcq-explain strong { font-family:'DM Mono',monospace; font-weight:800; padding:0 0.06em 0.06em; border-bottom:2.5px solid color-mix(in srgb, currentColor 38%, transparent); }`
function ReasoningHeader({ dark }) {
  const pal = P(dark)
  return (
    <div style={{display:"flex",alignItems:"center",gap:"0.4rem",marginBottom:"0.55rem"}}>
      <span style={{fontSize:"1.05rem"}}>📐</span>
      <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.86rem",fontWeight:800,
        letterSpacing:"0.12em",textTransform:"uppercase",color:pal.sageT}}>How it follows</span>
    </div>
  )
}
// An explanation wants three visually distinct zones: the computed values,
// the reasoning, and the one generalisable line. The first two are the
// `.mcq-explain strong` treatment and the labelled header here. The third is
// <Takeaway> below, a component of its own because it leads the block rather
// than trailing it.
function Reasoning({ dark, children, header=true }) {
  const pal = P(dark)
  return (
    <div className="mcq-explain">
      <style>{MCQ_EXPLAIN_CSS}</style>
      {header && <ReasoningHeader dark={dark}/>}
      <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75}}>
        {children}
      </div>
    </div>
  )
}

// The one sentence that matters leads the block, at heading size, and it is
// shown on a wrong answer too: somebody who has just got it wrong is the
// reader who most needs the point stated outright before the working explains
// where it comes from.
function Takeaway({ dark, children }) {
  const pal = P(dark)
  if (!children) return null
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

// One component backs two shapes, because they are the same shape: a slide's
// load-bearing idea gets a hero card plus a line on WHEN to reach for it, and
// a playground says what it lets the reader change, what to watch, and what
// it proves.
function KeyIdea({dark,col,kicker,children,reach,reachLabel="When you reach for it"}){
  const pal=P(dark)
  const c=col||pal.sand
  return <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}
    transition={{type:"spring",stiffness:230,damping:24}}
    style={{borderRadius:16,padding:"1.1rem 1.2rem",marginBottom:"1.2rem",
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

// Three chips under a playground saying what the reader changes, what to
// watch, and what it proves. The third is what stops a control being a toy,
// so it carries the accent colour and heavier weight.
function PlayContract({dark,col,change,watch,proves}){
  const pal=P(dark)
  const c=col||pal.sand
  return <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(168px,1fr))",
    gap:"0.5rem",marginBottom:"0.9rem"}}>
    {[
      {k:"You change", t:change, strong:false},
      {k:"Watch", t:watch, strong:false},
      {k:"What it proves", t:proves, strong:true},
    ].map(({k,t,strong})=>(
      <div key={k} style={{borderRadius:11,padding:"0.6rem 0.75rem",
        border:`${strong?2:1.5}px solid ${strong?c:pal.bdr}`,
        background:strong?(dark?`${c}16`:`${c}0b`):(dark?"rgba(255,255,255,0.03)":"rgba(0,0,0,0.02)")}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.76rem",fontWeight:800,
          letterSpacing:"0.1em",textTransform:"uppercase",color:strong?c:pal.ink2,
          marginBottom:"0.25rem"}}>{k}</div>
        <div style={{fontSize:"1.15rem",lineHeight:1.5,
          color:strong?pal.ink:pal.ink2,fontWeight:strong?700:400}}>{t}</div>
      </div>
    ))}
  </div>
}



function LevelBadge({ dark, label }) {
  const pal = P(dark)
  return (
    <motion.div initial={{opacity:0,scale:0.7,y:6}} animate={{opacity:1,scale:1,y:0}}
      transition={{type:"spring",stiffness:340,damping:18}}
      style={{display:"inline-flex",alignItems:"center",gap:"0.5rem",
        background:pal.sage,color:"#fff",borderRadius:20,
        padding:"0.45rem 1.05rem",fontSize:"0.92rem",fontWeight:700,
        fontFamily:"'DM Mono',monospace",marginTop:"0.8rem",marginRight:"0.6rem",
        boxShadow:`0 3px 12px ${pal.sage}55`}}>
      {label}
    </motion.div>
  )
}

// Custom drag-based single-value control, in place of a native <input
// type="range">. Horizontal track, big draggable knob (13px radius),
// quantized to `step`.
function DragSlider({ dark, value, onChange, onCommit, min=0, max=10, step=1, color, disabled }) {
  const trackRef = useRef(null)
  const [dragging, setDragging] = useState(false)
  const accent = color || (dark ? "#d4703a" : "#c8602a")
  function quantize(raw) {
    const n = Math.round((raw - min) / step)
    let v = min + n * step
    v = Math.min(max, Math.max(min, v))
    const decimals = step < 1 ? Math.min(6, (String(step).split(".")[1] || "").length) : 0
    return Number(v.toFixed(decimals))
  }
  function valAt(clientX) {
    const rect = trackRef.current.getBoundingClientRect()
    const t = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width))
    return quantize(min + t * (max - min))
  }
  // onChange fires only when the quantized value actually moves, not on every
  // pointermove. Four of the five call sites below answer it with
  // playSound("tick"), so emitting per move makes one slow drag across a
  // step-1 slider build and start a hundred oscillators playing the same note
  // and force a hundred pointless renders. Emitting only on a real change
  // makes the tick mean "you moved a notch".
  function down(e) {
    if (disabled || !trackRef.current) return
    e.currentTarget.setPointerCapture(e.pointerId)
    setDragging(true)
    const v = valAt(e.clientX)
    if (v !== value) onChange(v)
  }
  function move(e) {
    if (!dragging || disabled) return
    const v = valAt(e.clientX)
    if (v !== value) onChange(v)
  }
  function up() { setDragging(false); onCommit?.() }
  const pct = Math.max(0, Math.min(100, (value - min) / (max - min) * 100))
  return (
    <div ref={trackRef} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
      style={{ position:"relative", width:"100%", height:34, borderRadius:12, touchAction:"none",
        background:dark?"#1c1812":"#f2ede4", border:`1.5px solid ${dark?"#3a342c":"#ddd5c8"}`,
        cursor:disabled?"default":dragging?"grabbing":"grab", opacity:disabled?0.6:1 }}>
      <div style={{ position:"absolute", left:0, top:0, bottom:0, width:`${pct}%`,
        borderRadius:"12px 0 0 12px", background:dark?`${accent}30`:`${accent}22` }}/>
      <motion.div animate={{ left:`${pct}%` }} transition={dragging?{duration:0}:{type:"spring",stiffness:420}}
        style={{ position:"absolute", top:"50%", width:26, height:26, borderRadius:"50%",
          background:accent, border:"2.5px solid #fff", boxShadow:"0 3px 8px rgba(0,0,0,0.32)",
          transform:"translate(-50%,-50%)", pointerEvents:"none" }}/>
    </div>
  )
}


function Fn_S1({next, dark}) {
  const pal = P(dark)
  const [round, setRound] = useState(0) // highest unlocked, 0 to 2
  const [allDone, setAllDone] = useState(false)

  // f(x) = x² - 1
  const f = x => x*x - 1

  // Three rounds, each revealing a different facet of "function". Every one
  // gets its own persistent slice of state (below) and its own card, appended
  // rather than replaced: a single card keyed by the index would unmount the
  // previous one along with its answer and explanation.
  const rounds = [
    {
      setup: "You pick x. Machine spits out one number. What will it be?",
      xOptions: [-2, 0, 1, 3],
      col: pal.warm,
      pill: "One input always gives exactly one output",
    },
    {
      setup: "Same machine. Does x = −3 give the same as x = 3?",
      predictOptions: ["f(−3) = f(3), symmetric","f(−3) ≠ f(3), different results"],
      correctPred: 0, // f(-3)=8, f(3)=8, equal (even function)
      reveal: () => `f(−3) = ${f(-3)}, f(3) = ${f(3)}. Equal! x²−1 is symmetric around zero.`,
      coachRight: "Mirror the input across zero and the output doesn't even notice.", coachWrong: "Work out f(−3): square first, so the minus sign vanishes before the −1 shows up.",
      col: pal.sage,
      pill: "f(−3) = f(3), so this f is symmetric around zero",
    },
    // This one aims at an output where the symmetry the learner has just been
    // handed gives the WRONG prediction, so it has something of its own to
    // find. Asking which x values give 8 would be hollow: the card above has
    // already printed f(-3) = 8 and f(3) = 8, so the answer would be on
    // screen before the question is asked. The three-way answer ("two, one,
    // or none") that the closing card asserts is then something the learner
    // has watched happen.
    {
      setup: "Round 2 found a mirror pair. Does every output arrive with a partner?",
      predictOptions: ["Two x values, ±1","Exactly one: x = 0","No x gives −1","Infinitely many"],
      correctPred: 1, // x²−1 = −1 → x² = 0 → x = 0, the one input that is its own mirror
      reveal: () => `Only x = 0 lands on −1. Zero is its own mirror image, so it has no partner to arrive with, and nothing at all reaches −5.`,
      coachRight: "Zero is the one input that mirrors onto itself, so it turns up alone.", coachWrong: "Solve x²−1 = −1, so x² = 0. How many numbers square to give you zero?",
      col: pal.sand,
      pill: "0 is its own mirror, so −1 has exactly one input",
    },
  ]

  const [pickedXArr, setPickedXArr] = useState([null,null,null])
  const [xChosenArr, setXChosenArr] = useState([false,false,false])
  const [predictionArr, setPredictionArr] = useState([null,null,null])
  const [revealedArr, setRevealedArr] = useState([false,false,false])
  const [collapsedArr, setCollapsedArr] = useState([false,false,false])
  const [reactionArr, setReactionArr] = useState(["","",""])
  const correctMsgRef = useRef(-1)
  const wrongMsgRef = useRef(-1)

  function getOpts(xv) {
    const right = f(xv)
    const ds = [right+2, right-1, 2*xv+1, right+3, right-3, right+5].filter((v,i,a)=>v!==right&&a.indexOf(v)===i)
    return [right,...ds.slice(0,3)].sort((a,b)=>((a*7+xv*3)%11)-((b*7+xv*3)%11))
  }

  function setAt(setter, i, val) { setter(arr => arr.map((v,ix)=>ix===i?val:v)) }

  function chooseX(i, x) {
    if (xChosenArr[i]) return
    setAt(setPickedXArr, i, x)
    setAt(setXChosenArr, i, true)
    playSound("tick")
    // The line names the two moves the machine is about to make, in the order
    // it makes them, which is the whole of what the next tap tests.
    coachSay("idle",`x = ${x}. Square it first, then the minus one lands. In that order.`)
  }

  function predictValue(i, val) {
    if (predictionArr[i]!==null) return
    const xv = pickedXArr[i]
    const fxv = f(xv)
    const isRight = val === fxv
    setAt(setPredictionArr, i, val)
    setAt(setRevealedArr, i, true)
    setAt(setReactionArr, i, isRight
      ? `f(${xv}) really is ${fxv}. Feed the machine ${xv} again tomorrow and it still hands you ${fxv}.`
      : `Not ${val}. Run it again: ${xv}² is ${xv*xv}, then subtract 1.`)
    playSound(isRight?"correct":"wrong")
  }

  function predictOption(i, idx) {
    if (predictionArr[i]!==null) return
    const r = rounds[i]
    const isRight = idx === r.correctPred
    setAt(setPredictionArr, i, idx)
    setAt(setRevealedArr, i, true)
    setAt(setReactionArr, i, isRight ? r.coachRight : r.coachWrong)
    playSound(isRight?"correct":"wrong")
  }

  function toggleCollapse(i) { setAt(setCollapsedArr, i, !collapsedArr[i]) }

  function nextRound() {
    if (round >= 2) { setAllDone(true); return }
    setRound(r=>r+1)
  }

  return <>
    {/* The slide that establishes the subject carries a SlideIntro of its
        own, so Pi is not silent on it. */}
    {/* The line says the thing that is usable from the first prediction on:
        the order the machine works in, which is what every prediction on this
        slide turns on. Announcing that the symmetry breaks later would hand
        over a later answer before the learner has picked a single x. */}
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:"The machine squares first and subtracts second, and it never changes its mind about the order." },
    ]}/>
    <motion.div initial={{opacity:0,y:-6}} animate={{opacity:1,y:0}} transition={{duration:0.4}}>
      {/* The title says what the three rounds actually ask of the reader. A
          stage direction such as "then dig deeper" names nothing. */}
      <SectionTitle dark={dark} eyebrow="Functions · The Core Idea" accent={pal.warm}>Pick an x. Commit to f(x) before the machine answers.</SectionTitle>
    </motion.div>

    <motion.div initial={{opacity:0,x:-16}} animate={{opacity:1,x:0}} transition={{delay:0.2,duration:0.5}}
      style={{borderLeft:`4px solid ${pal.warm}`,background:dark?"rgba(200,96,42,0.1)":"rgba(200,96,42,0.06)",
        borderRadius:"0 14px 14px 0",padding:"1rem 1.25rem",marginBottom:"1.1rem",
        boxShadow:dark?"0 2px 12px rgba(0,0,0,0.2)":"0 2px 12px rgba(0,0,0,0.045)"}}>
      {/* The definition, the real-world grounding and the structure of the
          exercise are three separate facts, so they are a hero line and two
          short cards rather than one paragraph. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.55rem",fontWeight:700,
        color:pal.ink,lineHeight:1.4,letterSpacing:"-0.01em",marginBottom:"0.5rem"}}>
        One input <span style={{color:pal.warmT}}>→</span> one output. Always.
      </div>
      <div style={{fontSize:"1.16rem",color:pal.ink2,lineHeight:1.7}}>
        Route planners, playlist shufflers, face recognition: every algorithm is a function.
        <br/>Three rounds, each one showing something new.
      </div>
    </motion.div>

    {/* Progress dots */}
    <div style={{display:"flex",gap:"0.4rem",justifyContent:"center",marginBottom:"1rem"}}>
      {[0,1,2].map(i=>(
        <motion.div key={i}
          animate={{
            width: i===round?"2rem":"0.5rem",
            background: i<round?pal.sage:i===round?pal.warm:pal.bdr
          }}
          style={{height:"0.35rem",borderRadius:4,transition:"all 0.4s"}}/>
      ))}
    </div>

    {/* Every round answered stays mounted and visible below forever, and only
        the round the reader has not finished yet is interactive. A round can
        be manually tucked into a small pill once its own reveal has been read
        (never automatic, never on a timer) so three stacked full cards do not
        crowd the screen; the pill re-opens on click. */}
    {[0,1,2].filter(i=>i<=round).map(i=>{
      const r = rounds[i]
      const pickedXi = pickedXArr[i]
      const xChoseni = xChosenArr[i]
      const predictioni = predictionArr[i]
      const revealedi = revealedArr[i]
      const reactioni = reactionArr[i]
      const fxi = pickedXi !== null ? f(pickedXi) : null

      if (revealedi && collapsedArr[i]) {
        return (
          <motion.button key={i} onClick={()=>toggleCollapse(i)}
            initial={{opacity:0,height:0}} animate={{opacity:1,height:"auto"}}
            whileHover={{y:-1}} whileTap={{scale:0.98}}
            style={{display:"flex",alignItems:"center",gap:"0.65rem",width:"100%",
              textAlign:"left",cursor:"pointer",border:"none",marginBottom:"0.8rem",
              padding:"0.7rem 1rem",borderRadius:14,overflow:"hidden",
              background:dark?`${r.col}1c`:`${r.col}10`,borderLeft:`4px solid ${r.col}`}}>
            <span style={{fontSize:"1.1rem",flexShrink:0,color:r.col}}>✓</span>
            <span style={{flex:1,fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,lineHeight:1.4}}>
              round {i+1}: {r.pill}
            </span>
            <span style={{flexShrink:0,fontSize:"0.98rem",color:pal.ink2,opacity:0.8}}>▾ reopen</span>
          </motion.button>
        )
      }

      return (
        <motion.div key={i} initial={{opacity:0,x:20}} animate={{opacity:1,x:0}}
          transition={{duration:0.35,type:"spring",stiffness:280}}
          style={{background:dark?"#1a1510":"#faf7f2",border:`2px solid ${r.col}44`,
            borderRadius:16,padding:"1.1rem",marginBottom:"1rem",
            boxShadow:dark?"0 4px 18px rgba(0,0,0,0.28)":"0 4px 18px rgba(200,96,42,0.09)"}}>

          {/* The object the whole slide is about is the hero here, rather
              than a 1.3rem line above a taller label. */}
          <div style={{textAlign:"center",fontFamily:"'Fraunces',serif",fontSize:"2.4rem",
            fontWeight:700,letterSpacing:"-0.02em",lineHeight:1.2,
            color:pal.ink,marginBottom:"0.55rem"}}>
            f(x) = x² <span style={{color:r.col}}>− 1</span>
          </div>

          <div style={{textAlign:"center",marginBottom:"0.9rem"}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",
              color:r.col,fontWeight:800,letterSpacing:"0.12em",
              textTransform:"uppercase",marginBottom:"0.35rem"}}>
              round {i+1} of 3
            </div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
              color:pal.ink,lineHeight:1.5,fontWeight:600}}>
              {r.setup}
            </div>
          </div>

          {/* ── i === 0: pick x, then predict f(x) ── */}
          {i===0 && (
            <>
              {!xChoseni && (
                <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}>
                  <ActionPill dark={dark} col={r.col} icon="▸" axis="x">Pick an x</ActionPill>
                  <div style={{display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:"0.4rem"}}>
                    {r.xOptions.map(v=>(
                      <motion.button key={v} whileTap={{scale:0.9}} whileHover={{y:-2}}
                        onClick={()=>chooseX(i,v)}
                        style={{padding:"0.7rem 0.3rem",borderRadius:10,
                          border:`1.5px solid ${pal.bdr}`,
                          background:dark?"rgba(255,255,255,0.05)":"rgba(0,0,0,0.03)",
                          fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
                          cursor:"pointer",fontWeight:600}}>
                        {v}
                      </motion.button>
                    ))}
                  </div>
                </motion.div>
              )}

              {xChoseni && !revealedi && (
                <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}>
                  <div style={{textAlign:"center",marginBottom:"0.7rem"}}>
                    <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.05rem",color:pal.ink2}}>you picked </span>
                    <span style={{fontFamily:"'DM Mono',monospace",fontSize:"2rem",color:pal.warmT,fontWeight:800}}>x = {pickedXi}</span>
                  </div>
                  <div style={{textAlign:"center",marginBottom:"0.7rem"}}>
                    <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:600,color:pal.ink,marginBottom:"0.2rem"}}>
                      What does the machine output?
                    </div>
                    <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.5rem",color:pal.warmT,fontWeight:800}}>
                      f({pickedXi}) = ?
                    </div>
                  </div>
                  <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"0.4rem"}}>
                    {getOpts(pickedXi).map((val,vi)=>(
                      <motion.button key={vi} whileTap={{scale:0.94}} whileHover={{y:-2}}
                        onClick={()=>predictValue(i,val)}
                        style={{padding:"0.75rem",borderRadius:12,border:`1.5px solid ${pal.bdr}`,
                          background:dark?"rgba(255,255,255,0.05)":"rgba(0,0,0,0.03)",
                          fontFamily:"'Fraunces',serif",fontSize:"1.4rem",color:pal.ink,
                          cursor:"pointer",fontWeight:600}}>
                        {val}
                      </motion.button>
                    ))}
                  </div>
                </motion.div>
              )}

              {revealedi && (
                <motion.div initial={{opacity:0,scale:0.95}} animate={{opacity:1,scale:1}}>
                  <ScrollTo deps={[revealedi]}/>
                  <div style={{display:"grid",gridTemplateColumns:"1fr auto 1fr",
                    gap:"0.6rem",alignItems:"center",marginBottom:"0.7rem"}}>
                    <div style={{textAlign:"center",background:pal.bg2,borderRadius:12,padding:"0.7rem",
                      border:`1.5px solid ${pal.bdr}`}}>
                      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",color:pal.ink2,marginBottom:"0.15rem"}}>your guess</div>
                      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.9rem",
                        color:predictioni===fxi?pal.sageT:"#A32D2D",fontWeight:800}}>{predictioni}</div>
                    </div>
                    <div style={{fontSize:"1.5rem",textAlign:"center"}}>{predictioni===fxi?"✓":"✗"}</div>
                    <div style={{textAlign:"center",borderRadius:12,padding:"0.7rem",
                      background:dark?"rgba(45,90,78,0.18)":"rgba(45,90,78,0.1)",
                      border:`2px solid ${pal.sage}`}}>
                      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",color:pal.sageT,marginBottom:"0.15rem"}}>f({pickedXi})</div>
                      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.9rem",color:pal.sageT,fontWeight:800}}>{fxi}</div>
                    </div>
                  </div>
                  {predictioni!==fxi&&<div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.15rem",
                    color:pal.ink2,textAlign:"center",marginBottom:"0.5rem"}}>
                    {pickedXi}² − 1 = {pickedXi*pickedXi} − 1 = {fxi}
                  </div>}
                  <div style={{marginBottom:"0.7rem"}}>
                    <div style={{marginBottom:"0.6rem"}}><Coach mood={predictioni===fxi?"correct":"wrong"} message={reactioni} size={50} showBubble={true} autoSpeak dark={dark}/></div>
                    <div style={{fontSize:"1.16rem",color:pal.ink,lineHeight:1.7}}>
                      One input, one output. Whatever x you chose, the machine gives exactly one answer.
                    </div>
                  </div>
                </motion.div>
              )}
            </>
          )}

          {/* ── i === 1: symmetry, does f(-x) = f(x)? ── */}
          {i===1 && (
            <>
              <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"0.6rem",marginBottom:"0.8rem"}}>
                {[{x:-3,col:pal.warm},{x:3,col:pal.sage}].map(({x:xv,col})=>(
                  <div key={xv} style={{textAlign:"center",borderRadius:12,padding:"0.75rem",
                    background:dark?`${col}14`:`${col}09`,border:`1.5px solid ${col}55`}}>
                    <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.05rem",color:pal.ink2,marginBottom:"0.3rem"}}>
                      x = {xv}
                    </div>
                    <div style={{fontFamily:"'DM Mono',monospace",fontSize:"2rem",color:col,fontWeight:800}}>
                      {revealedi ? f(xv) : "?"}
                    </div>
                  </div>
                ))}
              </div>

              {!revealedi && (
                <div style={{display:"flex",flexDirection:"column",gap:"0.4rem"}}>
                  {r.predictOptions.map((opt,oi)=>(
                    <motion.button key={oi} whileHover={{y:-2,borderColor:pal.warm}} whileTap={{scale:0.97}}
                      onClick={()=>predictOption(i,oi)}
                      style={{padding:"0.8rem 1.05rem",borderRadius:10,border:`1.5px solid ${pal.bdr}`,
                        textAlign:"left",fontSize:"1.18rem",cursor:"pointer",
                        background:dark?"rgba(255,255,255,0.05)":"rgba(0,0,0,0.03)",
                        color:pal.ink,transition:"border-color 0.15s"}}>{opt}</motion.button>
                  ))}
                </div>
              )}

              {revealedi && (
                <motion.div initial={{opacity:0,y:-4}} animate={{opacity:1,y:0}}
                  style={{padding:"0.8rem 1rem",borderRadius:10,marginTop:"0.3rem",
                    background:predictioni===r.correctPred?"rgba(45,90,78,0.12)":"rgba(163,45,45,0.1)",
                    border:`2px solid ${predictioni===r.correctPred?pal.sage:"#A32D2D"}`}}>
                  <div style={{marginBottom:"0.6rem"}}><Coach mood={predictioni===r.correctPred?"correct":"wrong"} message={reactioni} size={50} showBubble={true} autoSpeak dark={dark}/></div>
                  <div style={{fontSize:"1.16rem",color:pal.ink,lineHeight:1.7}}>{r.reveal()}</div>
                </motion.div>
              )}
            </>
          )}

          {/* ── i === 2: one output, two inputs, so a function need not be
              injective ── */}
          {i===2 && (
            <>
              <div style={{textAlign:"center",marginBottom:"0.8rem"}}>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.05rem",color:pal.ink2,marginBottom:"0.3rem"}}>
                  we know f(x) = −1. which x?
                </div>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.4rem",fontWeight:700,
                  letterSpacing:"-0.02em",color:pal.warmT}}>
                  f(?) = −1
                </div>
              </div>

              {!revealedi && (
                <div style={{display:"flex",flexDirection:"column",gap:"0.4rem"}}>
                  {r.predictOptions.map((opt,oi)=>(
                    <motion.button key={oi} whileHover={{y:-2,borderColor:pal.warm}} whileTap={{scale:0.97}}
                      onClick={()=>predictOption(i,oi)}
                      style={{padding:"0.8rem 1.05rem",borderRadius:10,border:`1.5px solid ${pal.bdr}`,
                        textAlign:"left",fontSize:"1.18rem",cursor:"pointer",
                        background:dark?"rgba(255,255,255,0.05)":"rgba(0,0,0,0.03)",
                        color:pal.ink,transition:"border-color 0.15s"}}>{opt}</motion.button>
                  ))}
                </div>
              )}

              {revealedi && (
                <motion.div initial={{opacity:0,y:-4}} animate={{opacity:1,y:0}}>
                  {/* The three cases side by side. The card above showed a
                      pair; these are the other two counts an output can have,
                      and seeing all three at once is what makes "backward is
                      not guaranteed" a picture rather than a warning. */}
                  <motion.div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(150px,1fr))",
                    gap:"0.5rem",marginBottom:"0.8rem"}}>
                    {[
                      {c:pal.sage, xs:"x = 3 and x = −3", out:"8", note:"two inputs"},
                      {c:pal.warm, xs:"x = 0, alone",     out:"−1", note:"exactly one"},
                      {c:"#A32D2D", xs:"no x at all",     out:"−5", note:"none, the machine never goes that low"},
                    ].map(({c,xs,out,note},ci)=>(
                      <motion.div key={out} initial={{scale:0.8,opacity:0}} animate={{scale:1,opacity:1}}
                        transition={{type:"spring",stiffness:340,delay:0.1+ci*0.16}}
                        style={{textAlign:"center",padding:"0.6rem 0.7rem",borderRadius:12,
                          background:dark?`${c}1e`:`${c}0e`,border:`2px solid ${c}`}}>
                        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.02rem",color:pal.ink2,lineHeight:1.35}}>{xs}</div>
                        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.8rem",color:c,fontWeight:800}}>→ {out}</div>
                        <div style={{fontSize:"1.02rem",color:pal.ink,fontWeight:700,lineHeight:1.4}}>{note}</div>
                      </motion.div>
                    ))}
                  </motion.div>
                  <div style={{padding:"0.8rem 1rem",borderRadius:10,
                    background:predictioni===r.correctPred?"rgba(45,90,78,0.12)":"rgba(163,45,45,0.1)",
                    border:`2px solid ${predictioni===r.correctPred?pal.sage:"#A32D2D"}`}}>
                    <div style={{marginBottom:"0.6rem"}}><Coach mood={predictioni===r.correctPred?"correct":"wrong"} message={reactioni} size={50} showBubble={true} autoSpeak dark={dark}/></div>
                    <div style={{fontSize:"1.16rem",color:pal.ink,lineHeight:1.7}}>{r.reveal()}</div>
                  </div>
                </motion.div>
              )}
            </>
          )}

          {revealedi && (
            <motion.button initial={{opacity:0}} animate={{opacity:1}} transition={{delay:0.3}}
              onClick={()=>toggleCollapse(i)}
              whileHover={{y:-1}} whileTap={{scale:0.97}}
              style={{marginTop:"0.9rem",padding:"0.5rem 0.95rem",borderRadius:10,
                border:`1.5px solid ${r.col}66`,background:"transparent",
                color:r.col,fontSize:"1rem",fontWeight:700,cursor:"pointer"}}>
              Got it, tuck this away
            </motion.button>
          )}
        </motion.div>
      )
    })}

    {/* Next round or finish, appended below the still-visible round cards
        above and never replacing them. */}
    {revealedArr[round] && !allDone && (
      <motion.button initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.4}}
        whileTap={{scale:0.97}} whileHover={{y:-1}}
        onClick={nextRound}
        style={{width:"100%",padding:"0.75rem",background:"transparent",
          border:`2px solid ${pal.warm}`,borderRadius:10,color:pal.warmT,
          fontSize:"1.05rem",fontWeight:700,cursor:"pointer",marginBottom:"0.8rem"}}>
        {round<2?"Next round →":"Finish"}
      </motion.button>
    )}

    {allDone && (
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.2}}>
        <ScrollTo deps={[allDone]}/>
        {/* The three rounds are a sequence of surprises, and the idea they
            collectively establish is the ASYMMETRY: the definition constrains
            inputs only, so forward is always single-valued and backward need
            not be. Naming it is what stops a reader finishing the slide with
            three observations and no idea, and it is the whole reason the
            inverse slide later has anything to be difficult about. */}
        <KeyIdea dark={dark} col={pal.warm} kicker="What the three rounds were building"
          reach={<>Any time you want to run a function backwards, or ask "which input gave this?". Check for the two-inputs-one-output case first, because that is precisely where running backwards breaks.</>}>
          The rule is a promise about <span style={{color:pal.warmT}}>inputs only</span>. Forward is
          always single-valued. Backward carries no such guarantee, and round 3 is the proof.
          <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(196px,1fr))",
            gap:"0.5rem",marginTop:"0.85rem"}}>
            {[
              {c:pal.sage, head:"Forward", line:"x → f(x)", body:<>Always exactly one answer. That is the definition, and there are no exceptions.</>},
              {c:pal.sand, head:"Backward", line:"f(x) → x?", body:<>Two answers for 8, exactly one for −1, none at all for −5. Round 3 turned up all three counts from one machine.</>},
            ].map(({c,head,line,body})=>(
              <div key={head} style={{borderRadius:12,padding:"0.72rem 0.85rem",
                border:`2px solid ${c}`,background:dark?`${c}14`:`${c}09`}}>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",fontWeight:800,
                  letterSpacing:"0.07em",textTransform:"uppercase",color:c}}>{head}</div>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.36rem",fontWeight:800,
                  color:c,margin:"0.15rem 0 0.3rem"}}>{line}</div>
                <div style={{fontSize:"1.14rem",color:pal.ink,lineHeight:1.6}}>{body}</div>
              </div>
            ))}
          </div>
          <div style={{fontSize:"1.16rem",color:pal.ink2,lineHeight:1.7,
            fontWeight:400,marginTop:"0.7rem"}}>
            A function that never repeats an output is called{" "}
            <b style={{color:pal.warmT}}>one-to-one</b>, and those are exactly the ones that can be
            run backwards. x² − 1 is not one of them, which is the fact the inverse slide will
            have to deal with head on.
          </div>
        </KeyIdea>
        <SlideVerdict dark={dark}/>
        <LevelBadge dark={dark} label="f(x): one input → one output"/>
        <Next dark={dark} onClick={next}/>
      </motion.div>
    )}
  </>
}


function Fn_S2({next, dark}) {
  const tally = useSlideTallies()
  const pal = P(dark)
  const [x, setX] = useState(3)
  const [predicted, setPredicted] = useState(null) // "fog" or "gof"
  const [revealed, setRevealed] = useState(false)
  const [ans, setAns] = useState(null)
  const ok = ans === 2
  const [orderReaction, setOrderReaction] = useState("")
  const [orderRight, setOrderRight] = useState(true)
  const [reaction, setReaction] = useState("")
  const correctMsgRef = useRef(-1)
  const wrongMsgRef = useRef(-1)
  const later = useTimers()
  // The hand-over from this slide's playground to its question.
  const s2Bridge = "You have just watched the same two machines disagree with themselves at every value of x. Here are two fresh ones, and the whole answer turns on which of them you let touch the 3 first."

  const f = v => v + 3
  const g = v => v * v
  const fog_val = f(g(x))  // x²+3
  const gof_val = g(f(x))  // (x+3)²

  function predictOrder(order) {
    if (predicted) return
    setPredicted(order)
    playSound("discover")
    setRevealed(true)
    const tie = fog_val === gof_val
    const won = order==="fog" ? fog_val >= gof_val : gof_val >= fog_val
    tally.mark("order", tie || won)
    setOrderRight(tie || won)
    const mine = order==="fog" ? fog_val : gof_val
    const other = order==="fog" ? gof_val : fog_val
    const mineLbl = order==="fog" ? "f∘g" : "g∘f"
    const otherLbl = order==="fog" ? "g∘f" : "f∘g"
    setOrderReaction(tie
      ? `At x=${x} they land on the same number, ${mine}. That won't last as x moves.`
      : won
        ? `${mineLbl} does come out bigger here: ${mine} beats ${other}. Move x and that can flip.`
        : `${otherLbl} is the bigger one at x=${x}: ${other} versus ${mine}. Order changes the outcome.`)
  }

  return <>
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:"Two machines, two orders, eight inputs on the slider. On seven of them the order changes the answer." },
    ]}/>

    <motion.div initial={{opacity:0,y:-6}} animate={{opacity:1,y:0}} transition={{duration:0.4}}>
      <SectionTitle dark={dark} eyebrow="Function Composition" accent={pal.sage}>f then g, or g then f? Predict which gives the bigger result.</SectionTitle>
    </motion.div>

    <motion.div initial={{opacity:0,x:-16}} animate={{opacity:1,x:0}} transition={{delay:0.2,duration:0.5}}
      style={{borderLeft:`4px solid ${pal.sage}`,background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.06)",
        borderRadius:"0 14px 14px 0",padding:"1rem 1.25rem",marginBottom:"1.1rem",
        boxShadow:dark?"0 2px 12px rgba(0,0,0,0.2)":"0 2px 12px rgba(0,0,0,0.045)"}}>
      {/* The two functions are the objects this slide is about, so they get
          hero size, and the instruction sits on a pill under the controls
          rather than closing the paragraph. */}
      <div style={{textAlign:"center",fontFamily:"'Fraunces',serif",fontSize:"2.15rem",
        fontWeight:700,letterSpacing:"-0.02em",lineHeight:1.35,color:pal.ink,marginBottom:"0.5rem"}}>
        <span style={{color:pal.warmT}}>f(x) = x+3</span>
        <span style={{color:pal.ink2,fontSize:"1.4rem"}}>{"  ·  "}</span>
        <span style={{color:pal.sageT}}>g(x) = x²</span>
      </div>
      <div style={{fontSize:"1.16rem",color:pal.ink,lineHeight:1.8,textAlign:"center"}}>
        Composition wires one machine's output straight into the next one's input.
        <br/><strong style={{color:pal.sageT}}>f∘g means g first, then f.</strong>
      </div>
    </motion.div>

    {/* The right-to-left reading of f∘g is the single most common slip in
        this whole topic, and it is not a convention to memorise: f∘g is
        shorthand for f(g(x)), and inside parentheses the inner thing has to
        be evaluated first, which is a rule the reader has used since
        arithmetic. Deriving the order instead of asserting it is what makes
        it stick, and the two facts about what composition does and does not
        obey are the substance beside it. */}
    <KeyIdea dark={dark} col={pal.sage} kicker="Why the order reads backwards"
      reach={<>Every time you see a ∘, or nested parentheses. Unwrap from the inside out, which is the same rule you already use for 2·(3+4).</>}>
      <span style={{fontFamily:"'DM Mono',monospace",color:pal.sageT}}>f∘g</span> is only shorthand
      for <span style={{fontFamily:"'DM Mono',monospace",color:pal.sageT}}>f(g(x))</span>, and inside
      parentheses <span style={{color:pal.sageT}}>the inner thing goes first</span>. Nothing to
      memorise: it is the order of operations you already have.
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(215px,1fr))",
        gap:"0.5rem",marginTop:"0.85rem"}}>
        {[
          {c:"#A32D2D", head:"Order matters", line:"f∘g ≠ g∘f",
            body:<>Socks then shoes is not shoes then socks. Squaring then adding 3 is not adding 3 then squaring, and the two cards below will disagree by a lot.</>},
          {c:pal.sage, head:"Grouping does not", line:"(f∘g)∘h = f∘(g∘h)",
            body:<>Chain three machines and where you put the brackets changes nothing, because the pipeline still runs in the same sequence.</>},
        ].map(({c,head,line,body})=>(
          <div key={head} style={{borderRadius:12,padding:"0.72rem 0.85rem",
            border:`2px solid ${c}`,background:dark?`${c}14`:`${c}09`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",fontWeight:800,
              letterSpacing:"0.07em",textTransform:"uppercase",color:c}}>{head}</div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.34rem",fontWeight:800,
              color:c,margin:"0.15rem 0 0.3rem"}}>{line}</div>
            <div style={{fontSize:"1.14rem",color:pal.ink,lineHeight:1.6}}>{body}</div>
          </div>
        ))}
      </div>
      <div style={{fontSize:"1.16rem",color:pal.ink2,lineHeight:1.7,
        fontWeight:400,marginTop:"0.7rem"}}>
        One more thing the notation hides: g's output has to be something f will accept. Chain
        √x after a machine that can output negatives and the composition simply has no value
        there, which is the <b style={{color:pal.sageT}}>domain</b> of a composition shrinking.
      </div>
    </KeyIdea>

    {/* What moving x is for here. "The two orders disagree" is not true of
        every x on this slider: at one of the eight they land on the same
        number, so the strip below has a branch for that case. Saying there is
        one such x turns the slider into a hunt without saying which. */}
    <PlayContract dark={dark} col={pal.sand}
      change={<>the input x that both orders receive</>}
      watch={<>the gap between the two results, and where it closes</>}
      proves={<>the two orders disagree nearly everywhere, and exactly one x on this slider is the exception</>}/>

    {/* x slider */}
    <div style={{background:dark?"#1a1510":"#faf7f2",borderRadius:16,
      padding:"0.9rem 1rem",marginBottom:"0.8rem",border:`1.5px solid ${pal.bdr}`,
      boxShadow:dark?"0 3px 14px rgba(0,0,0,0.22)":"0 3px 14px rgba(0,0,0,0.05)"}}>
      <div style={{display:"flex",alignItems:"center",gap:"0.8rem",marginBottom:"0.5rem"}}>
        <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.05rem",fontWeight:700,color:pal.ink}}>x =</span>
        <div style={{flex:1}}>
          <DragSlider dark={dark} value={x} min={-3} max={4} step={1} color={pal.sand}
            onChange={v=>{setX(v);setPredicted(null);setRevealed(false);playSound("tick")}}/>
        </div>
        <motion.span key={x} initial={{scale:1.25}} animate={{scale:1}}
          transition={{type:"spring",stiffness:420,damping:17}}
          style={{display:"inline-block",fontFamily:"'DM Mono',monospace",fontSize:"2rem",
            fontWeight:800,color:pal.sandT,minWidth:34,textAlign:"right"}}>{x}</motion.span>
      </div>
      <div style={{display:"flex",gap:"1rem",justifyContent:"center"}}>
        {[{lbl:"f(x)=x+3",val:f(x),col:pal.warm},{lbl:"g(x)=x²",val:g(x),col:pal.sage}].map(({lbl,val,col})=>(
          <div key={lbl} style={{textAlign:"center"}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",color:col}}>{lbl}</div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.5rem",color:col,fontWeight:800}}>{val}</div>
          </div>
        ))}
      </div>
    </div>

    {/* Prediction step */}
    {!revealed && (
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}>
        <div style={{fontSize:"1.3rem",color:pal.ink,fontWeight:700,marginBottom:"0.4rem",
          textAlign:"center",lineHeight:1.5}}>
          With x={x}: which order gives the <em>larger</em> result?
        </div>
        <ActionPill dark={dark} col={pal.sage} icon="▸" axis="x">Pick an order</ActionPill>
        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"0.5rem"}}>
          {[{id:"fog",label:"f∘g",sub:"g first, then f",col:pal.sage},
            {id:"gof",label:"g∘f",sub:"f first, then g",col:pal.warm}].map(({id,label,sub,col})=>(
            <motion.button key={id} whileTap={{scale:0.96}} whileHover={{y:-2,boxShadow:`0 6px 16px ${col}33`}}
              onClick={() => predictOrder(id)}
              style={{padding:"0.9rem 0.6rem",borderRadius:14,border:`2px solid ${col}55`,
                background:dark?`${col}12`:`${col}08`,cursor:"pointer",textAlign:"center",transition:"box-shadow 0.15s"}}>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",color:col,fontWeight:700}}>{label}</div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",color:pal.ink2,marginTop:"0.2rem"}}>{sub}</div>
            </motion.button>
          ))}
        </div>
      </motion.div>
    )}

    {/* Reveal both results */}
    {revealed && (
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}>
        <ScrollTo deps={[revealed]}/>
        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"0.6rem",marginBottom:"0.8rem"}}>
          {[
            {id:"fog",label:"f∘g",steps:[{l:"g(x)=x²",v:g(x)},{l:"f(g(x))=+3",v:fog_val}],col:pal.sage},
            {id:"gof",label:"g∘f",steps:[{l:"f(x)=x+3",v:f(x)},{l:"g(f(x))=²",v:gof_val}],col:pal.warm},
          ].map(({id,label,steps,col})=>{
            const isPredicted = predicted===id
            const isWinner = id==="fog"?fog_val>gof_val:gof_val>fog_val
            return (
              <div key={id} style={{borderRadius:14,padding:"0.8rem",
                border:`2px solid ${isPredicted?(isWinner||fog_val===gof_val?pal.sage:"#A32D2D"):pal.bdr}`,
                background:isPredicted?(isWinner||fog_val===gof_val?dark?"rgba(45,90,78,0.18)":"rgba(45,90,78,0.1)":dark?"rgba(163,45,45,0.12)":"rgba(163,45,45,0.06)"):pal.bg2}}>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.25rem",color:col,
                  fontWeight:700,marginBottom:"0.5rem",display:"flex",justifyContent:"space-between"}}>
                  {label}
                  {isPredicted && <span style={{fontSize:"0.95rem"}}>← your pick</span>}
                </div>
                {steps.map((s,i)=>(
                  <div key={i} style={{fontFamily:"'DM Mono',monospace",fontSize:"1.05rem",
                    color:i===1?col:pal.ink2,fontWeight:i===1?700:400,marginBottom:"0.2rem"}}>
                    {s.l} = {s.v}
                  </div>
                ))}
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"2.1rem",
                  color:col,fontWeight:800,lineHeight:1.05,marginTop:"0.3rem"}}>
                  {id==="fog"?fog_val:gof_val}
                  {isWinner && fog_val!==gof_val && <span style={{fontSize:"0.9rem",marginLeft:"0.4rem"}}>▲</span>}
                </div>
              </div>
            )
          })}
        </div>

        {/* "f∘g ≠ g∘f" is the entire point of this slide, so it is the
            biggest thing on the card, it recomputes every time x moves, and
            each side keeps the colour of its own result card. */}
        {fog_val !== gof_val && (
          <motion.div key={`${fog_val}-${gof_val}`} initial={{scale:0.94,opacity:0}} animate={{scale:1,opacity:1}}
            transition={{type:"spring",stiffness:380,damping:20}}
            style={{textAlign:"center",fontFamily:"'Fraunces',serif",fontSize:"1.85rem",
              fontWeight:800,letterSpacing:"-0.015em",lineHeight:1.35,marginBottom:"0.8rem",
              padding:"0.7rem 0.9rem",borderRadius:12,
              border:"2px solid #A32D2D",
              background:dark?"rgba(163,45,45,0.14)":"rgba(163,45,45,0.07)"}}>
            <span style={{color:pal.sageT}}>{fog_val}</span>
            <span style={{color:"#A32D2D"}}>{"  ≠  "}</span>
            <span style={{color:pal.warmT}}>{gof_val}</span>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.02rem",fontWeight:700,
              color:pal.ink2,marginTop:"0.2rem"}}>
              f∘g({x}) versus g∘f({x})
            </div>
          </motion.div>
        )}

        {/* The tie. x²+3 = (x+3)² has exactly one solution, x = −1, and it
            sits on this slider. Rendering nothing there would reward finding
            the one x where order stops mattering with a blank space, so it
            gets the same hero treatment in the agreeing colour, and it says
            plainly that this is a single point and not a crack in the
            rule. */}
        {fog_val === gof_val && (
          <motion.div key={`tie-${x}`} initial={{scale:0.94,opacity:0}} animate={{scale:1,opacity:1}}
            transition={{type:"spring",stiffness:380,damping:20}}
            style={{textAlign:"center",fontFamily:"'Fraunces',serif",fontSize:"1.85rem",
              fontWeight:800,letterSpacing:"-0.015em",lineHeight:1.35,marginBottom:"0.8rem",
              padding:"0.7rem 0.9rem",borderRadius:12,
              border:`2px solid ${pal.sage}`,
              background:dark?"rgba(45,90,78,0.16)":"rgba(45,90,78,0.08)"}}>
            <span style={{color:pal.sageT}}>{fog_val}</span>
            <span style={{color:pal.ink2}}>{"  =  "}</span>
            <span style={{color:pal.sageT}}>{gof_val}</span>
            <div style={{fontSize:"1.16rem",fontWeight:400,fontFamily:"'Fraunces',serif",
              color:pal.ink,marginTop:"0.3rem",lineHeight:1.6}}>
              You found the one x where the order stops mattering. Solving x²+3 = (x+3)²
              collapses to 6x = −6, so there is exactly one such x and never a second.
              Everywhere else on this slider the two disagree.
            </div>
          </motion.div>
        )}

        <div style={{marginBottom:"1.1rem",
          padding:"0.6rem 0.9rem",borderRadius:10,
          background:dark?"rgba(168,137,62,0.08)":"rgba(168,137,62,0.05)"}}>
          <Coach mood={orderRight?"correct":"wrong"} message={orderReaction} size={50} showBubble={true} autoSpeak dark={dark}/>
        </div>

        {/* The prompt marks the two machines and the input in the colours
            they wear on this slide, rather than being a bare monospace line
            with nothing marked as given or asked. There is no "apply g first"
            note handing over half the work: the hint and the card above both
            cover it properly. */}
        <Arena dark={dark} col={pal.sage}>
        {/* `trap`: option B is g∘f(3) = 7, the answer that comes of reading
            the circle left to right. The coachTip names what the order does
            to the +1 rather than announcing that both orders are on the list.
            The bridge hands over from the f∘g ≠ g∘f strip the reader has just
            been moving with the slider. */}
        <CoachBridge dark={dark} bridge={s2Bridge} answered={ans!==null}/>
        <ChallengeHead dark={dark} accent={pal.sage} topic="Unwrapping the order" flavour="trap"/>
        {/* The tip names why the four options are hard to separate. Walking
            both orders in words would do the entire calculation the question
            asks for, out loud, before the options are read. */}
        <QCard dark={dark} col={pal.sage} answered={ans!==null} coachTip="Two of these four options are the same two machines run on 3 in opposite orders, so the number you land on is decided entirely by which one you let touch the 3 first.">
          New machines:{" "}
          <span style={{fontFamily:"'DM Mono',monospace",color:pal.warmT,fontWeight:800}}>f(x) = 2x</span>{" "}and{" "}
          <span style={{fontFamily:"'DM Mono',monospace",color:pal.sageT,fontWeight:800}}>g(x) = x+1</span>.
          <br/>
          What is{" "}
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.7rem",fontWeight:800,color:pal.sandT}}>(f∘g)(3)</span>?
        </QCard>
        <HintButton dark={dark} accent={pal.sage} hint={[
          <>The small circle is not a multiplication sign. Work out which of the two machines sits closest to the <strong>3</strong>, because that is the one that runs first.</>,
          <>Then evaluate that inner machine on its own, and feed whatever comes out of it into the outer one.</>,
        ]}/>
        <PickRail dark={dark} label={ans===null?"Pick one of 4":ok?"Solved":"Try another"}/>
        <OptGrid>{["5","7","8","6"].map((opt,i)=>{
          const sel=ans===i; const right=i===2
          return <OptBtn key={i} dark={dark} i={i}
            mark={sel?(right?"correct":"wrong"):null}
            dim={ans!==null&&!sel&&!ok}
            shake={sel&&!right}
            disabled={ok}
            onClick={()=>{if(ok)return
              tally.mark("mcq", right)
              if(right){setAns(i);playSound("correct");setReaction(randomVariant(FN_CORRECT_LINES,correctMsgRef))}
              else {playSound("wrong");setAns(i);setReaction(randomVariant(FN_WRONG_LINES,wrongMsgRef));later(()=>setAns(null),900)}}}>
            {opt}
          </OptBtn>
        })}</OptGrid>
        {ans!==null&&<motion.div initial={{opacity:0,y:ok?-4:4}} animate={{opacity:1,y:0}}
          style={{marginTop:"1rem",padding:"1.05rem 1.2rem",borderRadius:14,
            background:ok?"rgba(45,90,78,0.12)":"rgba(163,45,45,0.1)",
            border:`2px solid ${ok?pal.sage:"#A32D2D"}`,
            display:"flex",flexDirection:"column",gap:"0.7rem",
            boxShadow:ok?"0 6px 22px rgba(45,90,78,0.18)":"0 6px 22px rgba(163,45,45,0.15)"}}>
          <Coach mood={ok?"correct":"wrong"} message={reaction||(ok?"Correct!":"Not quite")} size={50} showBubble={true} autoSpeak dark={dark}/>
          <Takeaway dark={dark}>
            Rewrite every ∘ as nested brackets before you compute. The notation is the only
            hard part; the arithmetic never is.
          </Takeaway>
          {/* The explanation is built from the kit: two ordered moves, then
              the aside that names what the other order would have given. See
              _EXPLANATION_STANDARD.md. */}
          <Reasoning dark={dark}>
            {ok?<>
              <ExSteps dark={dark} accent={pal.sage} steps={[
                <>Inner bracket first: <strong style={{color:pal.sageT}}>g(3) = 4</strong>.</>,
                <>Feed that into the outer machine: <strong style={{color:pal.warmT}}>f(4) = 8</strong>.</>,
              ]}/>
              <ExNote dark={dark} accent={pal.sand} label="Run it the other way and it is not the same">
                g∘f does f first, so f(3) = 6 and then g(6) = <strong style={{color:"#A32D2D"}}>7</strong>. Same two machines, same input, different answer.
              </ExNote>
            </>
               :<>Unwrap the notation before computing: f∘g means g first. <strong>g(3) = 3+1 = 4</strong>, then <strong>f(4) = 2×4 = 8</strong>.</>}
          </Reasoning>
        </motion.div>}
        </Arena>
        {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
          <SlideVerdict dark={dark}/>
          <LevelBadge dark={dark} label="f∘g ≠ g∘f"/>
          <Next dark={dark} onClick={next}/>
        </motion.div>}
      </motion.div>
    )}
  </>
}

const FN_S3_WRONG_HINTS = {
  linear:      [opt=>`${opt} bends. This graph never does.`,
                opt=>`The slope is constant the whole way, which rules out ${opt.toLowerCase()}.`,
                opt=>`No curve, no fold, just a straight climb.`],
  quadratic:   [opt=>`${opt} doesn't have that symmetric U-shape.`,
                opt=>`Both sides curve the same way, and ${opt.toLowerCase()} doesn't.`,
                opt=>`This one bends smoothly into a bowl.`],
  exponential: [opt=>`Look how fast it climbs on the right. ${opt} can't keep up.`,
                opt=>`It barely moves, then rockets up. Not how ${opt.toLowerCase()} behaves.`,
                opt=>`It multiplies every step instead of adding.`],
  absolute:    [opt=>`See that sharp corner at the bottom? ${opt} has no fold.`,
                opt=>`Two straight lines meeting in a V. ${opt} won't make a point.`,
                opt=>`No smooth curve, just a hard crease in the middle.`],
}

function Fn_S3({next, dark}) {
  const tally = useSlideTallies()
  const pal = P(dark)
  const [active, setActive] = useState(0)
  const [scanX, setScanX] = useState(-4)
  const [hoveredOpt, setHoveredOpt] = useState(null)
  const lastWrongMsgRef = useRef(null)
  function fn_s3_wrongMsg(graphName, guessedLabel) {
    const arr = FN_S3_WRONG_HINTS[graphName] || FN_S3_WRONG_HINTS.linear
    let idx = Math.floor(Math.random()*arr.length)
    const last = lastWrongMsgRef.current
    if (arr.length>1 && last && last.graph===graphName && last.idx===idx) idx = (idx+1)%arr.length
    lastWrongMsgRef.current = {graph:graphName, idx}
    return arr[idx](guessedLabel)
  }

  const [scores, setScores] = useState([0,0,0,0]) // attempts per graph
  const [confirmed, setConfirmed] = useState([false,false,false,false])
  const [lastWrong, setLastWrong] = useState(null)
  const [ans, setAns] = useState(null)
  const [reaction, setReaction] = useState("")
  const [reactionOk, setReactionOk] = useState(null)
  const [mcqReaction, setMcqReaction] = useState("")
  const mcqCorrectRef = useRef(-1)
  const mcqWrongRef = useRef(-1)
  const later = useTimers()
  // The hand-over from this slide's classifier to its question.
  const s3Bridge = "Naming the exponential from its silhouette was the easy half. Now say how violent that constant ratio actually is, with nothing but your own instinct to go on."

  useEffect(()=>{ return piPresence("reading", 5000) },[])

  const ok = ans === 2

  const graphs = [
    {name:"linear",      fn:x=>0.8*x+0.5,         col:pal.warm},
    {name:"quadratic",   fn:x=>x*x*0.35-0.8,      col:pal.sage},
    {name:"exponential", fn:x=>Math.pow(1.7,x)*0.4-0.7, col:pal.sand},
    {name:"absolute",    fn:x=>Math.abs(x)*0.7-0.5, col:"#7b5ea7"},
  ]

  const options = [
    {id:"linear",      eq:"f(x) = x",   label:"Linear"},
    {id:"quadratic",   eq:"f(x) = x²",  label:"Quadratic"},
    {id:"exponential", eq:"f(x) = aˣ",  label:"Exponential"},
    {id:"absolute",    eq:"f(x) = |x|", label:"Absolute value"},
  ]

  const allDone = confirmed.every(Boolean)

  // Continuous scan animation, and it stops when the board does. Every slide
  // the reader has visited stays mounted for the rest of the session, so an
  // unconditional loop would go on pushing a state change 33 times a second
  // once the four graphs are named, re-rendering the whole slide, arena,
  // options, Coach and all, for as long as the module stays open.
  useEffect(() => {
    if (allDone) return
    const interval = setInterval(() => {
      setScanX(x => {
        const next = x + 0.08
        return next > 4 ? -4 : next
      })
    }, 30)
    return () => clearInterval(interval)
  }, [allDone])

  function guess(optId) {
    if (confirmed[active]) return // already solved and locked in
    const isRight = graphs[active].name === optId
    tally.mark("graph"+active, isRight)
    if (isRight) {
      playSound("discover")
      const line = ["Yep, straight as an arrow.","That's the parabola alright.","Whoa, that one takes off.","There's your V."][active]
      setReaction(line); setReactionOk(true)
      const nc = [...confirmed]; nc[active] = true; setConfirmed(nc)
      setLastWrong(null)
      // The just-solved graph stays put, fully visible, until the reader taps
      // another still-unconfirmed dot above. Auto-advancing `active` on a
      // timeout yanks the board off screen before the reaction has been read,
      // and every "tuck it away" transition in this app is manual, never
      // automatic.
    } else {
      playSound("wrong")
      const guessedLabel = options.find(o=>o.id===optId)?.label || optId
      const line = fn_s3_wrongMsg(graphs[active].name, guessedLabel)
      setReaction(line); setReactionOk(false)
      setLastWrong(optId)
      const ns = [...scores]; ns[active]++; setScores(ns)
      later(() => setLastWrong(null), 500)
    }
  }

  function pickGraph(i) {
    if (confirmed[i]) return
    setActive(i); setReaction(""); setReactionOk(null)
  }

  // The frame has to hold its own curves. The quadratic reaches 4.8 and the
  // linear 3.7, so y drawn at 0.85 of the x scale in a 130px-tall box gives a
  // visible band of only about ±2.3: all four polylines are cut off partway
  // across, and the scanning dot, hidden whenever it leaves the box, vanishes
  // for most of every sweep. The box is taller, y has its own scale rather
  // than borrowing x's, and the origin sits low enough that every curve and
  // the dot stay inside from x = −4 to x = 4.
  const W=300, H=190, OX=W/2, OY=114, SX=W/9, SY=22

  // Draw curve helper
  function curvePts(fn) {
    const pts=[]
    for(let xi=-4;xi<=4;xi+=0.12){
      const y=fn(xi); const sx=OX+xi*SX, sy=OY-y*SY
      if(sy>-5&&sy<H+5) pts.push(`${sx.toFixed(1)},${sy.toFixed(1)}`)
    }
    return pts.join(" ")
  }

  return <>
    {/* The line points at the one feature that separates the four, rather
        than welcoming the reader to the slide. */}
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:"Look for the one feature that only one family has: a corner, a bend, or a takeoff." },
    ]}/>
    <motion.div initial={{opacity:0,y:-6}} animate={{opacity:1,y:0}} transition={{duration:0.4}}>
      <SectionTitle dark={dark} eyebrow="Function Families" accent={pal.warm}>Name the curve. Wrong guesses cost you.</SectionTitle>
    </motion.div>

    <motion.div initial={{opacity:0,x:-16}} animate={{opacity:1,x:0}} transition={{delay:0.2,duration:0.5}}
      style={{borderLeft:`4px solid ${pal.warm}`,background:dark?"rgba(200,96,42,0.1)":"rgba(200,96,42,0.06)",
        borderRadius:"0 14px 14px 0",padding:"1rem 1.25rem",marginBottom:"1.1rem",
        boxShadow:dark?"0 2px 12px rgba(0,0,0,0.2)":"0 2px 12px rgba(0,0,0,0.045)"}}>
      {/* Stage directions for buttons that are already visible below live on
          a pill, not in this paragraph. */}
      {/* "Every curve belongs to one of four families" is simply false (sine,
          log, 1/x), and a claim the learner can break in one thought costs
          the slide its authority on the sentence after it. This names why
          these four are worth knowing first instead. */}
      <div style={{fontSize:"1.22rem",color:pal.ink,lineHeight:1.8,fontWeight:600}}>
        Four families carry most of what physics, biology and economics actually measure,
        and each one is given away by a single feature.
      </div>
    </motion.div>

    <ActionPill dark={dark} col={pal.warm} icon="▸" axis="x">Name the curve</ActionPill>

    {/* Score row */}
    <div style={{display:"flex",gap:"0.4rem",marginBottom:"0.8rem"}}>
      {graphs.map((g,i) => (
        <motion.div key={i}
          animate={{
            background: confirmed[i] ? pal.sage : i===active ? pal.warm : pal.bdr,
            scale: i===active ? 1.05 : 1
          }}
          onClick={() => pickGraph(i)}
          style={{flex:1,height:"0.4rem",borderRadius:4,cursor:confirmed[i]?"default":"pointer",
            transition:"background 0.3s"}}/>
      ))}
    </div>

    {/* Main graph: full width, large, the current challenge */}
    {!allDone && (
      <motion.div key={active} initial={{opacity:0,scale:0.97}} animate={{opacity:1,scale:1}}
        transition={{duration:0.3}}
        style={{background:dark?"#0e0c09":"#faf7f2",borderRadius:16,overflow:"hidden",
          border:`2px solid ${graphs[active].col}`,marginBottom:"0.8rem",
          boxShadow:`0 4px 18px ${graphs[active].col}33`,transition:"box-shadow 0.3s"}}>

        <div style={{padding:"0.6rem 1rem",display:"flex",justifyContent:"space-between",
          alignItems:"center",background:dark?`${graphs[active].col}22`:`${graphs[active].col}0f`}}>
          <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.35rem",
            color:graphs[active].col,fontWeight:700}}>
            Graph {["A","B","C","D"][active]}
          </span>
          {scores[active]>0 && (
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.02rem",fontWeight:700,
              color:"#A32D2D"}}>{scores[active]} wrong</span>
          )}
        </div>

        <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{display:"block"}}>
          {/* A numbered frame rather than two unlabelled hairlines, so the
              scanning dot's live (x, y) readout can be checked against the
              axis instead of taken on trust. */}
          <Axes ox={OX} oy={OY} W={W} H={H} sx={SX} sy={SY} dark={dark}/>

          {/* The candidate family draws its own dashed curve in its own
              colour straight over the mystery one, so hovering is a real
              comparison, does this shape lie on that shape, instead of a dot
              wandering off the line for no stated reason. The colour comes
              from `graphs` and not from `options`, whose rows have no `col`
              field at all, so a lookup there always falls back. The ghost is
              drawn for the matching family too, deliberately: if it only
              appeared for wrong guesses, seeing nothing appear would itself
              be the answer, and the candidate lying exactly along the curve
              is the thing the learner is supposed to look for. */}
          {hoveredOpt && (
            <polyline points={curvePts(graphs.find(g=>g.name===hoveredOpt).fn)}
              fill="none" stroke={graphs.find(g=>g.name===hoveredOpt).col}
              strokeWidth={2} strokeDasharray="6,4" strokeLinecap="round" opacity={0.85}/>
          )}

          {/* The true curve */}
          <polyline points={curvePts(graphs[active].fn)}
            fill="none" stroke={graphs[active].col} strokeWidth={3} strokeLinecap="round"/>

          {/* Scanning dot, tracing the selected or hovered function */}
          {(() => {
            const shown = hoveredOpt ? graphs.find(g=>g.name===hoveredOpt) : graphs[active]
            const activeFn = shown.fn
            const dotCol = shown.col
            const dotY = activeFn(scanX)
            const dotSx = OX + scanX*SX
            const dotSy = OY - dotY*SY
            if (dotSx<5||dotSx>W-5||dotSy<5||dotSy>H-5) return null
            return <>
              {/* Vertical drop line */}
              <line x1={dotSx} y1={OY} x2={dotSx} y2={dotSy}
                stroke={dotCol} strokeWidth={1} opacity={0.35} strokeDasharray="3,3"/>
              {/* The dot */}
              <circle cx={dotSx} cy={dotSy} r={5}
                fill={dotCol} stroke="#fff" strokeWidth={1.5}/>
              {/* x and y labels */}
              <text x={dotSx} y={OY+16} fontSize={13} fontFamily="DM Mono"
                fill={dotCol} textAnchor="middle" fontWeight="bold">
                {scanX.toFixed(1)}
              </text>
              <text x={dotSx>OX+30?dotSx-26:dotSx+7} y={dotSy-7}
                fontSize={13} fontFamily="DM Mono" fill={dotCol} fontWeight="bold">
                {dotY.toFixed(1)}
              </text>
            </>
          })()}


        </svg>


      </motion.div>
    )}

    {/* Option buttons */}
    {!allDone && (
      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"0.5rem",marginBottom:"0.8rem"}}>
        {options.map(({id,eq,label}) => {
          const isWrong = lastWrong===id
          const alreadyUsed = confirmed.some((v,i)=>v&&graphs[i].name===id)
          return (
            <motion.button key={id}
              whileTap={!alreadyUsed?{scale:0.94}:{}}
              whileHover={!alreadyUsed?{y:-2,scale:1.015}:{}}
              animate={isWrong?{x:[0,-6,6,-4,0]}:{x:0}}
              transition={isWrong?{duration:0.3}:{}}
              onMouseEnter={()=>!alreadyUsed&&setHoveredOpt(id)}
              onMouseLeave={()=>setHoveredOpt(null)}
              onClick={() => !alreadyUsed && guess(id)}
              style={{padding:"0.75rem 0.8rem",borderRadius:12,border:"none",
                background: alreadyUsed
                  ? dark?"rgba(45,90,78,0.15)":"rgba(45,90,78,0.08)"
                  : isWrong
                  ? dark?"rgba(163,45,45,0.25)":"rgba(163,45,45,0.12)"
                  : dark?"rgba(255,255,255,0.07)":"rgba(0,0,0,0.04)",
                cursor:alreadyUsed?"default":"pointer",
                opacity:alreadyUsed?0.5:1,
                textAlign:"left",transition:"background 0.15s"}}>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.25rem",
                color:alreadyUsed?pal.sageT:isWrong?"#A32D2D":pal.ink,
                fontWeight:700,marginBottom:"0.15rem"}}>
                {alreadyUsed?"✓ ":""}{label}
              </div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.15rem",fontWeight:700,
                color:alreadyUsed?pal.sageT:pal.ink2}}>{eq}</div>
            </motion.button>
          )
        })}
      </div>
    )}

    {/* Inline reaction, firing on every guess, right or wrong, and once right
        staying visible for as long as this graph is active; the reader moves
        on by tapping another dot above. */}
    {!allDone && reaction && (
      <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
        style={{marginBottom:"0.8rem",padding:"0.8rem 1rem",borderRadius:10,
          background:reactionOk?"rgba(45,90,78,0.12)":"rgba(163,45,45,0.1)",
          border:`2px solid ${reactionOk?pal.sage:"#A32D2D"}`}}>
        <Coach mood={reactionOk?"correct":"wrong"} message={reaction} size={50} showBubble={true} autoSpeak dark={dark}/>
      </motion.div>
    )}

    {!allDone && confirmed[active] && confirmed.some(v=>!v) && (
      <motion.button initial={{opacity:0}} animate={{opacity:1}} whileHover={{y:-1}} whileTap={{scale:0.97}}
        onClick={()=>{ const ni=confirmed.findIndex(v=>!v); if(ni!==-1) pickGraph(ni) }}
        style={{display:"block",width:"100%",padding:"0.6rem",marginBottom:"0.8rem",
          background:"transparent",border:`1.5px solid ${pal.sage}`,borderRadius:9,
          color:pal.sageT,fontSize:"1.05rem",fontWeight:700,cursor:"pointer"}}>
        Next graph →
      </motion.button>
    )}

    {/* Completed list */}
    {confirmed.some(Boolean) && (
      <div style={{display:"flex",gap:"0.4rem",flexWrap:"wrap",marginBottom:"0.8rem"}}>
        {graphs.map((g,i) => confirmed[i] && (
          <motion.div key={i} initial={{scale:0,opacity:0}} animate={{scale:1,opacity:1}}
            transition={{type:"spring",stiffness:350}}
            style={{padding:"0.3rem 0.7rem",borderRadius:20,
              background:dark?`${g.col}22`:`${g.col}0f`,
              border:`1.5px solid ${g.col}`,
              fontFamily:"'DM Mono',monospace",fontSize:"1.08rem",color:g.col,fontWeight:700}}>
            {["A","B","C","D"][i]} = {options.find(o=>o.id===g.name)?.eq} ✓
          </motion.div>
        ))}
      </div>
    )}

    {/* MCQ after all done */}
    {allDone && (
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
        <div style={{padding:"0.8rem 1rem",borderRadius:12,marginBottom:"0.8rem",
          background:dark?"rgba(45,90,78,0.12)":"rgba(45,90,78,0.07)",
          border:`2px solid ${pal.sage}`}}>
          {/* The hand-over: it says what the silhouette method can and cannot
              do, which is the reason the next card exists. Reciting the four
              silhouettes back here would contradict the card directly
              beneath, which opens "Do not look at the shape". */}
          <div style={{fontSize:"1.16rem",color:pal.ink,lineHeight:1.8}}>
            All four named from their outlines. That only ever works on a shape you have
            already been shown once, and most data arrives as a column of numbers with no
            picture attached.
          </div>
        </div>

        {/* Four families identified by the shape of their picture is pattern
            recognition, and it leaves a reader unable to classify anything
            they have not already been shown. The real classifier is not the
            silhouette, it is what stays CONSTANT as you step along the
            sequence of outputs: a constant difference, a constant second
            difference, a constant ratio. That test works on a table of
            numbers with no graph at all, and it makes the growth hierarchy
            the next question depends on an obvious consequence rather than a
            fact to accept. */}
        <KeyIdea dark={dark} col={pal.warm} kicker="How to classify without a picture"
          reach={<>A table of measurements with no graph. Take differences of consecutive outputs; if those are not constant, take differences again; if those are not constant either, try ratios.</>}>
          Do not look at the shape. Ask what stays{" "}
          <span style={{color:pal.warmT}}>constant</span> as you step from one output to the next.
          <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(178px,1fr))",
            gap:"0.5rem",marginTop:"0.85rem"}}>
            {[
              {c:pal.sage, head:"Linear", test:"f(x+1) − f(x)", body:<>a constant difference. Add the same amount every step.</>},
              {c:pal.sand, head:"Quadratic", test:"difference of the differences", body:<>constant only on the second pass. The step size itself grows linearly.</>},
              {c:pal.warm, head:"Exponential", test:"f(x+1) / f(x)", body:<>a constant ratio. Multiply by the same amount every step.</>},
            ].map(({c,head,test,body})=>(
              <div key={head} style={{borderRadius:12,padding:"0.7rem 0.82rem",
                border:`2px solid ${c}`,background:dark?`${c}14`:`${c}09`}}>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",fontWeight:800,
                  letterSpacing:"0.07em",textTransform:"uppercase",color:c}}>{head}</div>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.16rem",fontWeight:800,
                  color:c,margin:"0.15rem 0 0.28rem",lineHeight:1.35}}>{test}</div>
                <div style={{fontSize:"1.12rem",color:pal.ink,lineHeight:1.55}}>{body}</div>
              </div>
            ))}
          </div>
          <div style={{fontSize:"1.18rem",color:pal.ink,lineHeight:1.7,
            fontWeight:400,marginTop:"0.75rem"}}>
            That difference between <b style={{color:pal.sageT}}>adding</b> and{" "}
            <b style={{color:pal.warmT}}>multiplying</b> is the whole reason for the hierarchy{" "}
            <span style={{fontFamily:"'DM Mono',monospace",fontWeight:700}}>linear ≪ polynomial ≪ exponential</span>.
            An exponential eventually overtakes every polynomial, whatever head start the
            polynomial is given, because repeated multiplying cannot be outrun by repeated adding.
          </div>
        </KeyIdea>

        {/* The topic label names the subject of this question, and the prompt
            gives visual weight to the machine and the target. */}
        <Arena dark={dark} col={pal.warm}>
        {/* `predict`: the 1 to 1024 ladder that settles this is only revealed
            in the explanation below, so the pick genuinely comes before the
            reveal. */}
        <CoachBridge dark={dark} bridge={s3Bridge} answered={ans!==null}/>
        <ChallengeHead dark={dark} accent={pal.warm} topic="How fast doubling is" flavour="predict"/>
        {/* The tip names what is actually being tested. Carrying the
            reasoning that settles the question would steer straight at one
            option and repeat what the hint below already says. */}
        <QCard dark={dark} col={pal.warm} answered={ans!==null} coachTip="Nothing here is arithmetic: the four options are decades apart, so what is on trial is whether your feel for doubling is calibrated at all.">
          Start at{" "}
          <span style={{fontFamily:"'DM Mono',monospace",color:pal.warmT,fontWeight:800}}>f(x) = 2ˣ</span>{" "}
          with x = 0, so the output is 1.
          <br/>
          How many <b style={{color:pal.warmT}}>doublings</b> before it passes{" "}
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.6rem",fontWeight:800,color:pal.sandT}}>1000</span>?
        </QCard>
        <HintButton dark={dark} accent={pal.warm} hint={[
          <>Do not reason about it, run it: write out 1, 2, 4, 8 and keep going until you cross the target.</>,
          <>Count the <strong>steps</strong> as you go, not the values. The question asks how many doublings, not how big it got.</>,
        ]}/>
        <PickRail dark={dark} label={ans===null?"Pick one of 4":ok?"Solved":"Try another"}/>
        <OptGrid>{["~100","~50","~10","~30"].map((opt,i)=>{
          const sel=ans===i; const right=i===2
          return <OptBtn key={i} dark={dark} i={i}
            mark={sel?(right?"correct":"wrong"):null}
            dim={ans!==null&&!sel&&!ok}
            shake={sel&&!right}
            disabled={ok}
            onClick={()=>{if(ok)return
              tally.mark("mcq", right)
              if(right){setAns(i);playSound("correct");setMcqReaction(randomVariant(FN_CORRECT_LINES,mcqCorrectRef))}
              else {playSound("wrong");setAns(i);setMcqReaction(randomVariant(FN_WRONG_LINES,mcqWrongRef));later(()=>setAns(null),900)}}}>
            {opt} doublings
          </OptBtn>
        })}</OptGrid>
        {ans!==null&&<motion.div initial={{opacity:0,y:ok?-4:4}} animate={{opacity:1,y:0}}
          style={{marginTop:"1rem",padding:"1.05rem 1.2rem",borderRadius:14,
            background:ok?"rgba(45,90,78,0.12)":"rgba(163,45,45,0.1)",
            border:`2px solid ${ok?pal.sage:"#A32D2D"}`,
            display:"flex",flexDirection:"column",gap:"0.7rem",
            boxShadow:ok?"0 6px 22px rgba(45,90,78,0.18)":"0 6px 22px rgba(163,45,45,0.15)"}}>
          <ScrollTo deps={[ans]}/>
          <Coach mood={ok?"correct":"wrong"} message={mcqReaction||(ok?"Correct!":"Not quite")} size={50} showBubble={true} autoSpeak dark={dark}/>
          {/* The generalisable line, leading the block. */}
          <Takeaway dark={dark}>
            Human intuition is built for adding, so it underestimates every exponential.
            When a quantity multiplies each step, count the steps rather than guessing.
          </Takeaway>
          <Reasoning dark={dark}>
            {ok ? <>
              <ExFormula dark={dark} accent={pal.sage} formula="2¹⁰ = 1024"
                caption={<>Ten doublings, and the thousand is already behind you.</>}/>
              <div style={{display:"grid",gridTemplateColumns:"repeat(5,1fr)",gap:"0.25rem",margin:"0.75rem 0",textAlign:"center"}}>
                {[[1,2],[2,4],[3,8],[4,16],[5,32],[6,64],[7,128],[8,256],[9,512],[10,1024]].map(([n,v])=>(
                  <div key={n} style={{padding:"0.35rem 0.2rem",borderRadius:6,fontSize:"0.95rem",
                    background:n===10?dark?"rgba(45,90,78,0.3)":"rgba(45,90,78,0.15)":dark?"rgba(255,255,255,0.05)":"rgba(0,0,0,0.04)",
                    border:`1px solid ${n===10?pal.sage:pal.bdr}`,color:n===10?pal.sageT:pal.ink,
                    fontFamily:"'DM Mono',monospace",fontWeight:n===10?700:400}}>
                    {n}<br/>{v}
                  </div>
                ))}
              </div>
              <ExNote dark={dark} accent={pal.sand} label="Why it feels like nothing, then everything">
                Each step <strong style={{color:pal.sageT}}>multiplies</strong>, it never just adds. That is why compound interest, viral spread and Moore's law all feel slow and then suddenly explode.
              </ExNote>
            </> : <>
              Each step is a ×2 and nothing else, so ten steps is 2<sup>10</sup>.
              Work that one number out and the answer picks itself.
            </>}
          </Reasoning>
        </motion.div>}
        </Arena>
      </motion.div>
    )}

    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label="Four families, one test"/>
      <Next dark={dark} onClick={next}/>
    </motion.div>}

    {/* An instruction is overhead, so it gets the pill treatment with a
        motion cue instead of a line of italic prose. */}
    {!allDone&&!confirmed.some(Boolean)&&(
      <motion.div initial={{opacity:0}} animate={{opacity:1}} transition={{delay:1.5}}>
        <ActionPill dark={dark} col={pal.ink2} icon="👆" axis="y">Hover to preview</ActionPill>
      </motion.div>
    )}
  </>
}


function Fn_S4({next, dark}) {
  const tally = useSlideTallies()
  const pal = P(dark)
  const [x, setX] = useState(3)
  const [testInput, setTestInput] = useState("")
  const [tests, setTests] = useState([])       // [{y, result}]
  const [invPick, setInvPick] = useState(null)    // which option user picked
  const [invOptions] = useState([
    {label:"(x − 1) / 2", correct:true},
    {label:"(x + 1) / 2", correct:false},
    {label:"2x − 1",      correct:false},
    {label:"x / 2 + 1",  correct:false},
  ])
  const [invGuessResult, setInvGuessResult] = useState(null)
  const [showGraph, setShowGraph] = useState(false)
  const [ans, setAns] = useState(null)
  const [invReaction, setInvReaction] = useState("")
  const [reaction, setReaction] = useState("")
  // Every question on this slide aliases ONE shared anti-repeat pair, so two
  // adjacent questions cannot land on the same reaction line. A pair per
  // question only ever stops one question repeating itself, never two
  // siblings colliding by chance.
  const correctMsgRef = useRef(-1)
  const wrongMsgRef = useRef(-1)
  const invCorrectRef = correctMsgRef
  const invWrongRef = wrongMsgRef
  const later = useTimers()
  // The hand-over from this slide's mirror picture to its question.
  const s4Bridge = "You swapped input for output inside a formula, then watched the same swap happen to a pair of curves on one plate. Name the line that second swap folds them across."

  useEffect(()=>{ return piPresence("reading", 5000) },[])

  const ok = ans === 1

  const f    = v => 2*v + 1
  const finv = v => (v - 1) / 2

  // The "reverse machine": the reader feeds y values and sees what finv
  // produces.
  function tryReverse() {
    const y = Number(testInput)
    if (isNaN(y) || testInput.trim()==="") return
    const result = finv(y)
    setTests(t => [...t.slice(-4), {y, result}])
    setTestInput("")
    playSound("tick")
    if (tests.length >= 2) coachSay("idle","The inverse is just whatever x hands you that y back.")
  }


  const W=240,H=180,cxW=W/2,cyH=H/2,sc=18
  const fpts=[],invpts=[]
  for(let xi=-4;xi<=4;xi+=0.2){
    const y=f(xi); const sx=cxW+xi*sc,sy=cyH-y*sc
    if(sy>-5&&sy<H+5) fpts.push(`${sx.toFixed(1)},${sy.toFixed(1)}`)
  }
  for(let xi=-4;xi<=4;xi+=0.2){
    const y=finv(xi); const sx=cxW+xi*sc,sy=cyH-y*sc
    if(sy>-5&&sy<H+5) invpts.push(`${sx.toFixed(1)},${sy.toFixed(1)}`)
  }
  const diagpts=`${cxW-4*sc},${cyH+4*sc} ${cxW+4*sc},${cyH-4*sc}`

  const done = invGuessResult==="correct"

  // The mirror plate opens itself the moment the inverse is found, which is
  // exactly when it becomes the payoff; the button stays, so it can still be
  // folded away. Left behind a toggle nobody has to press, it would be a
  // promise about something that might never have been on screen, and the
  // challenge below it is flavoured "Were you listening?" with a wrong-answer
  // line reading "look back at the graph above".
  useEffect(()=>{ if(done) setShowGraph(true) },[done])

  return <>
    {/* The line hands over the method, which is the thing the reverse machine
        is about to make the reader rediscover. */}
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:"Undoing is done in reverse order, exactly like taking off shoes before socks." },
    ]}/>
    <motion.div initial={{opacity:0,y:-6}} animate={{opacity:1,y:0}} transition={{duration:0.4}}>
      <SectionTitle dark={dark} eyebrow="Inverse Functions" accent={pal.sage}>f goes forward. Can you build the machine that goes back?</SectionTitle>
    </motion.div>

    <motion.div initial={{opacity:0,x:-16}} animate={{opacity:1,x:0}} transition={{delay:0.2,duration:0.5}}
      style={{borderLeft:`4px solid ${pal.sage}`,background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.06)",
        borderRadius:"0 14px 14px 0",padding:"1rem 1.25rem",marginBottom:"1.1rem",
        boxShadow:dark?"0 2px 12px rgba(0,0,0,0.2)":"0 2px 12px rgba(0,0,0,0.045)"}}>
      {/* The equation is the hero, and the two closing sentences sit on a
          pill over the input box they refer to. */}
      <div style={{textAlign:"center",fontFamily:"'Fraunces',serif",fontSize:"2.3rem",
        fontWeight:700,letterSpacing:"-0.02em",lineHeight:1.25,color:pal.warmT,marginBottom:"0.5rem"}}>
        f(x) = 2x + 1
      </div>
      <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.8}}>
        The <strong style={{color:pal.sageT}}>inverse</strong> is the machine that{" "}
        <strong style={{color:pal.warmT}}>undoes it</strong>: feed it the output, it returns the original input.
      </div>
    </motion.div>

    {/* Reverse machine tester */}
    <motion.div initial={{opacity:0,y:10}} animate={{opacity:1,y:0}} transition={{delay:0.4,duration:0.5}}
      style={{background:dark?"#1a1510":"#faf7f2",border:`2px solid ${pal.sage}44`,
        borderRadius:16,padding:"1.1rem",marginBottom:"1rem",
        boxShadow:dark?"0 4px 18px rgba(0,0,0,0.28)":"0 4px 18px rgba(45,90,78,0.08)"}}>

      <div style={{display:"flex",alignItems:"center",justifyContent:"center",
        gap:"0.8rem",marginBottom:"0.9rem",flexWrap:"wrap"}}>
        <div style={{textAlign:"center",padding:"0.6rem 0.9rem",borderRadius:12,
          background:dark?"rgba(200,96,42,0.15)":"rgba(200,96,42,0.08)",
          border:`2px solid ${pal.warm}44`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.02rem",color:pal.warmT,marginBottom:"0.2rem"}}>
            f(x)
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",color:pal.warmT,fontWeight:700}}>
            2x + 1
          </div>
        </div>
        <div style={{fontSize:"1.8rem",color:pal.ink2}}>⟷</div>
        <div style={{textAlign:"center",padding:"0.6rem 0.9rem",borderRadius:12,
          background:dark?"rgba(45,90,78,0.15)":"rgba(45,90,78,0.08)",
          border:`2px solid ${pal.sage}44`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.02rem",color:pal.sageT,marginBottom:"0.2rem"}}>
            f⁻¹(y)
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",color:pal.sageT,fontWeight:700}}>
            ?
          </div>
        </div>
      </div>

      {/* What probing the reverse machine is for. */}
      <PlayContract dark={dark} col={pal.sage}
        change={<>the output y you hand the reverse machine</>}
        watch={<>the check on the right, f applied to what came back</>}
        proves={<>the reverse machine always lands back on the original input</>}/>

      <ActionPill dark={dark} col={pal.sage} icon="→" axis="x">Feed it a y</ActionPill>

      <div style={{display:"flex",gap:"0.5rem",marginBottom:"0.7rem"}}>
        <input
          type="number"
          value={testInput}
          onChange={e=>setTestInput(e.target.value)}
          onKeyDown={e=>e.key==="Enter"&&tryReverse()}
          placeholder="y = ?"
          style={{flex:1,padding:"0.6rem 0.9rem",borderRadius:10,
            border:`1.5px solid ${pal.sage}55`,background:pal.bg2,
            color:pal.ink,fontFamily:"'Fraunces',serif",fontSize:"1.1rem",outline:"none"}}/>
        {/* A button label has to say what the button DOES: this one sends the
            y typed above back through the reverse machine. "→ f⁻¹" names the
            machine rather than the action, and at 0.93rem it was also the
            smallest control on the card. */}
        <motion.button whileHover={{scale:1.04,boxShadow:`0 4px 14px ${pal.sage}44`}} whileTap={{scale:0.94}}
          onClick={tryReverse}
          style={{padding:"0.65rem 1.2rem",borderRadius:10,border:"none",
            background:pal.sage,color:"#fff",fontSize:"1.05rem",fontWeight:700,cursor:"pointer",
            whiteSpace:"nowrap"}}>
          Run it backwards
        </motion.button>
      </div>

      {tests.length > 0 && (
        <div style={{display:"flex",flexDirection:"column",gap:"0.3rem",marginBottom:"0.7rem"}}>
          {tests.map(({y,result},i)=>(
            <motion.div key={i} initial={{opacity:0,x:-8}} animate={{opacity:1,x:0}}
              style={{display:"flex",alignItems:"center",gap:"0.7rem",padding:"0.35rem 0.7rem",
                borderRadius:8,background:dark?"rgba(45,90,78,0.12)":"rgba(45,90,78,0.06)",
                border:`1px solid ${pal.sage}33`}}>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",color:pal.ink2}}>
                y={y}
              </span>
              <span style={{color:pal.ink2,fontSize:"1rem"}}>→</span>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",
                color:pal.sageT,fontWeight:800}}>
                f⁻¹({y}) = {result}
              </span>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",
                color:pal.ink2,marginLeft:"auto"}}>
                check: f({result}) = {f(result)} {f(result)===y?"✓":""}
              </span>
            </motion.div>
          ))}
        </div>
      )}

      {/* No prompt card here. The heading below already asks which formula
          matches the data, and a second card asking "See the pattern in the
          results?" would be two prompts for one decision. */}
    </motion.div>

    {/* Formula choice, appearing after 2 probes */}
    {tests.length >= 2 && !done && (
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.2}}>
        <div style={{fontSize:"1.3rem",color:pal.ink,fontWeight:700,
          marginBottom:"0.4rem",lineHeight:1.5,textAlign:"center"}}>
          Which formula matches your data?
        </div>
        <div style={{padding:"0.8rem 1rem",borderRadius:12,marginBottom:"0.7rem",
          background:dark?"rgba(168,137,62,0.08)":"rgba(168,137,62,0.05)",
          border:`1.5px solid ${pal.sand}44`}}>
          <div style={{fontSize:"1.15rem",color:pal.ink,lineHeight:1.85}}>
            <div style={{display:"flex",flexDirection:"column",gap:"0.3rem",marginBottom:"0.5rem"}}>
              <div style={{display:"flex",alignItems:"center",gap:"0.5rem",
                padding:"0.4rem 0.7rem",borderRadius:7,
                background:dark?"rgba(200,96,42,0.1)":"rgba(200,96,42,0.06)",
                border:`1px solid ${pal.warm}44`}}>
                <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,color:pal.warmT}}>f(1) = 3</span>
                <span style={{color:pal.ink2,fontSize:"1rem"}}>→ reverse:</span>
                <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",color:pal.sageT,fontWeight:800}}>f⁻¹(3) = 1</span>
              </div>
              <div style={{display:"flex",alignItems:"center",gap:"0.5rem",
                padding:"0.4rem 0.7rem",borderRadius:7,
                background:dark?"rgba(200,96,42,0.1)":"rgba(200,96,42,0.06)",
                border:`1px solid ${pal.warm}44`}}>
                <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,color:pal.warmT}}>f(3) = 7</span>
                <span style={{color:pal.ink2,fontSize:"1rem"}}>→ reverse:</span>
                <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",color:pal.sageT,fontWeight:800}}>f⁻¹(7) = 3</span>
              </div>
            </div>
            <strong style={{color:pal.warmT}}>The inverse</strong> undoes exactly what f did.
            What did the reverse machine actually <em>do</em> to those numbers?
            f goes ×2 then +1, so what should the reverse go?
          </div>
        </div>
        {/* These options render from `invOptions`, the same array the click
            guard above reads. A second character-for-character copy of the
            list gives one set of correct flags two sources, which breaks the
            moment one of them is edited. */}
        <div style={{display:"flex",flexDirection:"column",gap:"0.4rem",marginBottom:"0.6rem"}}>
          {invOptions.map(({label,correct},i) => {
            const sel = invPick===i
            const show = invPick!==null
            const isRight = correct
            return (
              <motion.button key={i}
                whileHover={!show?{y:-2,scale:1.01}:{}}
                whileTap={!show?{scale:0.97}:{}}
                onClick={()=>{
                  if (invPick!==null && invOptions[invPick].correct) return
                  setInvPick(i)
                  tally.mark("inverse", correct)
                  if (correct) {
                    setInvGuessResult("correct")
                    setInvReaction(randomVariant(FN_CORRECT_LINES,invCorrectRef))
                    playSound("discover")
                  } else {
                    setInvGuessResult("wrong")
                    setInvReaction(randomVariant(FN_WRONG_LINES,invWrongRef))
                    playSound("wrong")
                    later(()=>{setInvPick(null);setInvGuessResult(null)},800)
                  }
                }}
                style={{padding:"0.8rem 1rem",borderRadius:12,border:"none",
                  textAlign:"left",cursor:show&&invOptions&&invOptions[invPick]?.correct?"default":"pointer",
                  fontFamily:"'Fraunces',serif",fontSize:"1.1rem",
                  fontWeight:sel?700:400,
                  background:sel?(show?(isRight?pal.sage:"#A32D2D"):pal.warm)
                              :dark?"rgba(255,255,255,0.06)":"rgba(0,0,0,0.04)",
                  color:sel?"#fff":pal.ink,transition:"background 0.15s"}}>
                f⁻¹(x) = {label}
              </motion.button>
            )
          })}
        </div>

        {invGuessResult==="correct" && (
          <motion.div initial={{opacity:0,y:-4}} animate={{opacity:1,y:0}}
            style={{padding:"1rem 1.1rem",borderRadius:14,
              background:dark?"rgba(45,90,78,0.12)":"rgba(45,90,78,0.07)",
              border:`2px solid ${pal.sage}`,marginBottom:"0.6rem"}}>
            <div style={{marginBottom:"0.6rem"}}>
              <Coach mood="correct" message={invReaction || "f⁻¹(x) = (x−1)/2 ✓"} size={50} showBubble={true} autoSpeak dark={dark}/>
            </div>
            <div style={{fontSize:"1.12rem",color:pal.ink,lineHeight:1.85}}>
              f(x) = 2x+1 does two things: <strong style={{color:pal.warmT}}>multiplies by 2</strong>, then <strong style={{color:pal.warmT}}>adds 1</strong>.
              To undo it, you reverse the order and reverse each operation:
              first <strong style={{color:pal.sageT}}>subtract 1</strong>, then <strong style={{color:pal.sageT}}>divide by 2</strong>.
              No formula to memorize: undo each step, backwards.
            </div>
            <div style={{marginTop:"0.7rem",display:"flex",gap:"0.6rem",
              alignItems:"center",flexWrap:"wrap"}}>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",color:pal.ink2}}>verify:</span>
              {[1,3,5].map(xv=>(
                <span key={xv} style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",fontWeight:700,
                  color:pal.sageT}}>
                  f⁻¹(f({xv})) = f⁻¹({2*xv+1}) = {xv} ✓
                </span>
              ))}
            </div>
          </motion.div>
        )}

        {invGuessResult==="wrong" && (
          <div style={{marginTop:"0.3rem"}}>
            <div style={{marginBottom:"0.55rem"}}><Coach mood="wrong" message={invReaction} size={50} showBubble={true} autoSpeak dark={dark}/></div>
            <div style={{fontSize:"1.15rem",color:"#A32D2D",lineHeight:1.6}}>
              f(1)=3, so f⁻¹(3) should give back 1. Which formula does that?
            </div>
          </div>
        )}
      </motion.div>
    )}

    {/* After finding inverse: verify + graph */}
    {done && (
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}>
        <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.9rem",
          background:dark?"rgba(45,90,78,0.12)":"rgba(45,90,78,0.07)",
          border:`2px solid ${pal.sage}`}}>
          <div style={{textAlign:"center",fontFamily:"'Fraunces',serif",fontSize:"2.2rem",
            letterSpacing:"-0.02em",color:pal.sageT,fontWeight:800,lineHeight:1.25,marginBottom:"0.35rem"}}>
            f⁻¹(x) = (x−1)/2
          </div>
          <div style={{fontSize:"1.16rem",color:pal.ink,lineHeight:1.7}}>
            Pick any x, apply f, then f⁻¹, and you land back where you started. Every time.
          </div>
        </div>

        {/* The slide teaches how to BUILD an inverse, so what an inverse IS
            and when one is allowed to exist belong here. The definition is
            the round trip in both directions, which is what makes "undo each
            step backwards" a method rather than a habit; the existence
            condition is the one-to-one property S1 spends three rounds
            discovering, which turns that slide into groundwork instead of a
            detour. The reversal of order is the same reversal as f∘g on the
            composition slide, so it is worth saying out loud that these are
            one idea. */}
        <KeyIdea dark={dark} col={pal.sage} kicker="What an inverse is, and when one exists"
          reach={<>Solving for x: every "solve 2x+1 = 9" you have ever done is applying an inverse one step at a time. Logarithms and roots exist for exactly this reason, as the inverses of exponentials and powers.</>}>
          An inverse is not a formula you derive. It is{" "}
          <span style={{color:pal.sageT}}>whatever machine closes the round trip</span>, and the
          round trip has to close both ways.
          <div style={{textAlign:"center",padding:"0.9rem 0.7rem",borderRadius:12,marginTop:"0.6rem",
            background:dark?`${pal.sage}16`:`${pal.sage}0b`,border:`1.5px solid ${pal.sage}66`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.52rem",fontWeight:800,
              color:pal.ink,lineHeight:1.5}}>
              <span style={{color:pal.sageT}}>f⁻¹(f(x)) = x</span>
              {"   and   "}
              <span style={{color:pal.warmT}}>f(f⁻¹(y)) = y</span>
            </div>
          </div>
          <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(215px,1fr))",
            gap:"0.5rem",marginTop:"0.85rem"}}>
            {[
              {c:pal.warm, head:"How to build one", body:<>Undo each step, in <b style={{color:pal.warmT}}>reverse order</b>. f does ×2 then +1, so f⁻¹ does −1 then ÷2. Same reversal as taking off shoes before socks, and the same reversal that makes f∘g ≠ g∘f.</>},
              {c:"#A32D2D", head:"When there isn't one", body:<>Only a <b style={{color:"#A32D2D"}}>one-to-one</b> function has an inverse. x² − 1 sent both 3 and −3 to 8, so running it backwards from 8 has no single answer to give.</>},
            ].map(({c,head,body})=>(
              <div key={head} style={{borderRadius:12,padding:"0.72rem 0.85rem",
                border:`2px solid ${c}`,background:dark?`${c}14`:`${c}09`}}>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",fontWeight:800,
                  letterSpacing:"0.07em",textTransform:"uppercase",color:c,marginBottom:"0.28rem"}}>{head}</div>
                <div style={{fontSize:"1.14rem",color:pal.ink,lineHeight:1.6}}>{body}</div>
              </div>
            ))}
          </div>
          <div style={{fontSize:"1.16rem",color:pal.ink2,lineHeight:1.7,
            fontWeight:400,marginTop:"0.7rem"}}>
            That is the whole story behind √x meaning the non-negative root: x² is not one-to-one,
            so half the inputs get thrown away to force an inverse into existence. Nobody says that
            out loud at school. Restricting the domain is the standard repair, and it is a repair,
            not a discovery.
          </div>
        </KeyIdea>

        <div style={{display:"flex",alignItems:"center",gap:"0.8rem",marginBottom:"0.9rem"}}>
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.05rem",fontWeight:700,color:pal.ink}}>x =</span>
          <div style={{flex:1}}>
            <DragSlider dark={dark} value={x} min={-3} max={4} step={1} color={pal.sage}
              onChange={v=>{setX(v);playSound("tick")}}/>
          </div>
          <motion.span key={x} initial={{scale:1.25}} animate={{scale:1}}
            transition={{type:"spring",stiffness:420,damping:17}}
            style={{display:"inline-block",fontFamily:"'DM Mono',monospace",fontSize:"2rem",
              fontWeight:800,color:pal.sageT,minWidth:34,textAlign:"right"}}>{x}</motion.span>
        </div>

        <div style={{display:"grid",gridTemplateColumns:"1fr auto 1fr auto 1fr",
          gap:"0.4rem",alignItems:"center",marginBottom:"0.9rem"}}>
          {[
            {label:"x",val:x,col:pal.ink},
            {arrow:"→ f"},
            {label:"f(x)",val:f(x),col:pal.warm},
            {arrow:"→ f⁻¹"},
            {label:"back",val:finv(f(x)),col:pal.sage},
          ].map((item,i)=>item.arrow?(
            <div key={i} style={{textAlign:"center",fontSize:"1rem",fontWeight:700,
              color:pal.ink2,fontFamily:"DM Mono,monospace"}}>{item.arrow}</div>
          ):(
            <div key={i} style={{textAlign:"center",background:pal.bg2,borderRadius:10,padding:"0.55rem",
              border:`1.5px solid ${item.col}44`}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",
                color:item.col,marginBottom:"0.1rem"}}>{item.label}</div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.8rem",
                color:item.col,fontWeight:800,lineHeight:1.05}}>{item.val}</div>
            </div>
          ))}
        </div>

        {/* The identity this whole slide exists to teach is a live strip that
            recomputes as the slider moves, so the round trip closing is
            something to watch happen for every single x. */}
        {finv(f(x))===x && (
          <motion.div key={x} initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
            style={{textAlign:"center",marginBottom:"0.9rem",padding:"0.7rem 0.9rem",
              borderRadius:12,border:`2px solid ${pal.sage}`,
              background:dark?"rgba(45,90,78,0.16)":"rgba(45,90,78,0.08)"}}>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.8rem",fontWeight:800,
              letterSpacing:"-0.015em",color:pal.sageT,lineHeight:1.3}}>
              f⁻¹(f({x})) = {x}
            </div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.02rem",color:pal.ink2,marginTop:"0.15rem"}}>
              always back to the start
            </div>
          </motion.div>
        )}

        <motion.button whileHover={{scale:1.02,background:dark?"rgba(200,96,42,0.1)":"rgba(200,96,42,0.06)"}} whileTap={{scale:0.96}}
          onClick={()=>{setShowGraph(s=>!s);playSound("tick")}}
          style={{width:"100%",padding:"0.55rem",background:"transparent",
            border:`1.5px solid ${pal.warm}`,borderRadius:9,color:pal.warmT,
            fontSize:"1.02rem",fontWeight:700,cursor:"pointer",marginBottom:"0.7rem",transition:"background 0.15s"}}>
          {showGraph?"hide":"show"} both graphs, and see the mirror
        </motion.button>

        {showGraph && (
          <motion.div initial={{opacity:0,height:0}} animate={{opacity:1,height:"auto"}}>
            <svg viewBox={`0 0 ${W} ${H}`} width="100%"
              style={{display:"block",maxWidth:280,margin:"0 auto 0.8rem"}}>
              {/* A numbered frame in place of two bare hairlines. Reading (a,
                  b) off f and finding (b, a) on f⁻¹ is the whole argument for
                  y=x, and that needs real numbers. Square plot here: x and y
                  share the scale sc. */}
              <Axes ox={cxW} oy={cyH} W={W} H={H} sx={sc} sy={sc} dark={dark}/>
              <polyline points={diagpts} fill="none"
                stroke={dark?"#2a2620":"#ddd5c8"} strokeWidth={1.5} strokeDasharray="5,4"/>
              <text x={W-4} y={14} fontSize={13} fontFamily="DM Mono" fontWeight="bold"
                fill={dark?"#5a5048":"#b4aea6"} textAnchor="end">y=x</text>
              <polyline points={fpts.join(" ")} fill="none"
                stroke={pal.warm} strokeWidth={2.5} strokeLinecap="round"/>
              <text x={W-8} y={32} fontSize={15} fontFamily="DM Mono"
                fill={pal.warm} textAnchor="end" fontWeight="bold">f</text>
              <polyline points={invpts.join(" ")} fill="none"
                stroke={pal.sage} strokeWidth={2.5} strokeLinecap="round" strokeDasharray="6,3"/>
              <text x={12} y={H-8} fontSize={15} fontFamily="DM Mono"
                fill={pal.sage} fontWeight="bold">f⁻¹</text>
            </svg>
            <div style={{fontSize:"1.16rem",color:pal.ink,lineHeight:1.85,
              padding:"0.8rem 1rem",borderRadius:12,marginBottom:"0.8rem",
              background:pal.bg2,border:`1.5px solid ${pal.bdr}`}}>
              <strong style={{color:pal.sageT}}>Why y=x?</strong> Every point (a, b) on f becomes (b, a) on f⁻¹: input and output swap.
              Swapping coordinates geometrically is a reflection across y=x.
              That is why f and f⁻¹ are always symmetric across that diagonal. It is not a coincidence, it is what "inverse" means.
            </div>
          </motion.div>
        )}

        {/* The label names the subject, the prompt marks the two curves in
            their own colours and the asked-for thing, and Pi hands over the
            coordinate-swap idea rather than a tease. */}
        <Arena dark={dark} col={pal.sage}>
        {/* `listen`: the "Why y=x?" panel above states the answer outright
            for anyone who opened the graphs, so this checks whether it was
            read rather than whether it can be worked out. */}
        <CoachBridge dark={dark} bridge={s4Bridge} answered={ans!==null}/>
        <ChallengeHead dark={dark} accent={pal.sage} topic="The mirror line" flavour="listen"/>
        <QCard dark={dark} col={pal.sage} answered={ans!==null} coachTip="A mirror leaves itself exactly where it was, so test a line by swapping one point's coordinates and asking whether that line moved.">
          <span style={{color:pal.warmT,fontFamily:"'DM Mono',monospace",fontWeight:800}}>f</span>{" "}and{" "}
          <span style={{color:pal.sageT,fontFamily:"'DM Mono',monospace",fontWeight:800}}>f⁻¹</span>{" "}
          sit on the graph as mirror images.
          <br/>
          <b style={{color:pal.sageT}}>Which line is the mirror?</b>
        </QCard>
        <HintButton dark={dark} accent={pal.sage} hint={[
          <>Pick one concrete point on f and write down what it becomes on <strong>f⁻¹</strong>.</>,
          <>Plot both and look at what sits halfway between them. Do it again with a second point and the same line turns up.</>,
        ]}/>
        <PickRail dark={dark} label={ans===null?"Pick one of 4":ok?"Solved":"Try another"}/>
        <OptGrid>{["The x-axis","The line y = x","The y-axis","The origin"].map((opt,i)=>{
          const sel=ans===i; const right=i===1
          return <OptBtn key={i} dark={dark} i={i}
            mark={sel?(right?"correct":"wrong"):null}
            dim={ans!==null&&!sel&&!ok}
            shake={sel&&!right}
            disabled={ok}
            onClick={()=>{if(ok)return
              tally.mark("mcq", right)
              if(right){setAns(i);playSound("correct");setReaction(randomVariant(FN_CORRECT_LINES,correctMsgRef))}
              else {playSound("wrong");setAns(i);setReaction(randomVariant(FN_WRONG_LINES,wrongMsgRef));later(()=>setAns(null),900)}}}>
            {opt}
          </OptBtn>
        })}</OptGrid>
        {ans!==null&&<motion.div initial={{opacity:0,y:ok?-4:4}} animate={{opacity:1,y:0}}
          style={{marginTop:"1rem",padding:"1.05rem 1.2rem",borderRadius:14,
            background:ok?"rgba(45,90,78,0.12)":"rgba(163,45,45,0.1)",
            border:`2px solid ${ok?pal.sage:"#A32D2D"}`,
            display:"flex",flexDirection:"column",gap:"0.7rem",
            boxShadow:ok?"0 6px 22px rgba(45,90,78,0.18)":"0 6px 22px rgba(163,45,45,0.15)"}}>
          <ScrollTo deps={[ans]}/>
          <Coach mood={ok?"correct":"wrong"} message={reaction||(ok?"Correct!":"Not quite")} size={50} showBubble={true} autoSpeak dark={dark}/>
          {/* Every question in the module leads its feedback block with the
              point, so the reader who got it wrong meets the conclusion
              before the working. See _EXPLANATION_STANDARD.md. */}
          <Takeaway dark={dark}>
            Reflecting across y = x is simply what swapping the two coordinates looks like on
            paper. Every point (a, b) on f has a twin (b, a) on f⁻¹, and y = x is the line
            every one of those pairs straddles.
          </Takeaway>
          <Reasoning dark={dark}>
            {ok?<ExFacts dark={dark} accent={pal.sage} items={[
                 {term:"In the formula", does:"Swap x and y", note:"which is exactly the move that builds f⁻¹ out of f"},
                 {term:"On the graph", does:"Reflect across y = x", note:"the dashed diagonal running between the two curves above", color:pal.warmT},
               ]}/>
               :"Look back at the graph above. One dashed line runs right between f and f⁻¹, and every mirrored pair of points straddles it."}
          </Reasoning>
        </motion.div>}
        </Arena>
        {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
          <SlideVerdict dark={dark}/>
          <LevelBadge dark={dark} label="f⁻¹(f(x)) = x"/>
          <Next dark={dark} onClick={next}/>
        </motion.div>}
      </motion.div>
    )}

    {tests.length < 2 && (
      <motion.div initial={{opacity:0}} animate={{opacity:1}} transition={{delay:1.5}}
        style={{textAlign:"center",fontSize:"1.05rem",color:pal.ink2,fontStyle:"italic"}}>
        Try a few y values: 3, 7, 11
      </motion.div>
    )}
  </>
}


function Fn_S5({next, dark}) {
  const tally = useSlideTallies()
  const pal = P(dark)
  const [h, setH] = useState(0)
  const [k, setK] = useState(0)
  const [a, setA] = useState(1)
  const [discovered, setDiscovered] = useState(new Set())
  const [ans, setAns] = useState(null)
  const [paramReaction, setParamReaction] = useState({h:"",k:"",a:""})
  const [paramOk, setParamOk] = useState({h:null,k:null,a:null})
  // Every question on this slide aliases ONE shared anti-repeat pair, so two
  // adjacent questions cannot land on the same reaction line. A pair per
  // question only ever stops one question repeating itself, never two
  // siblings colliding by chance.
  const correctMsgRef = useRef(-1)
  const wrongMsgRef = useRef(-1)
  const [reaction, setReaction] = useState("")
  const mcqCorrectRef = correctMsgRef
  const mcqWrongRef = wrongMsgRef
  const later = useTimers()
  // The hand-over from the "inside acts backwards" panel to its test.
  const s5Bridge = "The lever told you h slides the curve sideways, and the panel just above told you which sideways and why. Commit to a direction with the bracket in front of you rather than the slider."

  useEffect(()=>{ return piPresence("reading", 5000) },[])

  const ok = ans === 1

  const W=300,H=180,cx=W/2,cy=H/2,sc=24

  const pts=[]
  for(let xi=-4;xi<=4;xi+=0.1){
    const y=a!==0?a*(xi-h)*(xi-h)+k:k
    const sx=cx+xi*sc,sy=cy-y*sc*0.5
    if(sy>-8&&sy<H+8)pts.push(`${sx.toFixed(1)},${sy.toFixed(1)}`)
  }
  const ghost=[]
  for(let xi=-4;xi<=4;xi+=0.15){
    const sx=cx+xi*sc,sy=cy-xi*xi*sc*0.5
    if(sy>-8&&sy<H+8)ghost.push(`${sx.toFixed(1)},${sy.toFixed(1)}`)
  }
  const vx=cx+h*sc, vy=cy-k*sc*0.5

  const EFFECTS={h:"moves left/right",k:"moves up/down",a:"stretches or flips"}

  function predict(param, guess) {
    const correct = guess===EFFECTS[param]
    playSound(correct?"discover":"wrong")
    setParamOk(p=>({...p,[param]:correct}))
    setParamReaction(p=>({...p,[param]: correct
      ? randomVariant(FN_CORRECT_LINES, correctMsgRef)
      : randomVariant(FN_WRONG_LINES, wrongMsgRef)}))
    if (correct) {
      // Only a correct pick locks the question in. Marking a wrong pick
      // "discovered" too would close it with no visible right or wrong
      // distinction; a wrong one just shows the reaction below and stays
      // open.
      const nd=new Set(discovered); nd.add(param); setDiscovered(nd)
    }
  }

  const hMoved=h!==0, kMoved=k!==0, aMoved=a!==1
  const allDiscovered=discovered.size>=3

  return <>
    {/* The line flags the one lever that will not behave as expected, which
        is the thing this slide exists to fix. */}
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:"Two of the three levers behave exactly as you would guess. One of them will not." },
    ]}/>
    <motion.div initial={{opacity:0,y:-6}} animate={{opacity:1,y:0}} transition={{duration:0.4}}>
      {/* The title asks the question the three levers answer. A stage
          direction followed by a promise to explain later teaches nothing,
          and the instruction is already a pill on the sliders themselves. */}
      <SectionTitle dark={dark} eyebrow="Transformations" accent={pal.warm}>Which lever moves it, which lifts it, which reshapes it?</SectionTitle>
    </motion.div>

    <motion.div initial={{opacity:0,x:-16}} animate={{opacity:1,x:0}} transition={{delay:0.2,duration:0.5}}
      style={{borderLeft:`4px solid ${pal.warm}`,background:dark?"rgba(200,96,42,0.1)":"rgba(200,96,42,0.06)",
        borderRadius:"0 14px 14px 0",padding:"1rem 1.25rem",marginBottom:"1.1rem",
        boxShadow:dark?"0 2px 12px rgba(0,0,0,0.2)":"0 2px 12px rgba(0,0,0,0.045)"}}>
      {/* The equation is the hero, the instruction is a pill on the levers
          themselves, and the one real sentence stays; the rest were stage
          directions. */}
      <div style={{textAlign:"center",fontFamily:"'Fraunces',serif",fontSize:"2.35rem",
        fontWeight:700,letterSpacing:"-0.02em",lineHeight:1.25,color:pal.ink,marginBottom:"0.45rem"}}>
        f(x) = <span style={{color:pal.sandT}}>a</span>(x−<span style={{color:pal.warmT}}>h</span>)²+<span style={{color:pal.sageT}}>k</span>
      </div>
      <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.75,textAlign:"center"}}>
        Three levers. Each one does exactly one thing to the shape.
      </div>
    </motion.div>

    {/* What the three levers are for. The claim they really share is that
        none of them can stop it being a parabola: "without ever changing its
        shape" is exactly what the a lever does change, and the slide's own
        locked label for a reads "stretches or flips". */}
    <PlayContract dark={dark} col={pal.warm}
      change={<>a, h and k, one at a time</>}
      watch={<>the vertex dot against the dashed original x²</>}
      proves={<>h and k move the curve, a reshapes it, and not one of the three can stop it being a parabola</>}/>

    {/* Graph + sliders */}
    <div style={{background:dark?"#1a1510":"#faf7f2",borderRadius:16,
      padding:"1rem",marginBottom:"0.8rem",border:`1.5px solid ${pal.bdr}`,
      boxShadow:dark?"0 3px 14px rgba(0,0,0,0.22)":"0 3px 14px rgba(0,0,0,0.05)"}}>
      <div style={{textAlign:"center",fontFamily:"'Fraunces',serif",fontSize:"2.4rem",
        fontWeight:700,letterSpacing:"-0.02em",lineHeight:1.25,color:pal.ink,marginBottom:"0.7rem"}}>
        <motion.span key={`a${a}`} initial={{scale:1.3}} animate={{scale:1}}
          transition={{type:"spring",stiffness:420,damping:17}}
          style={{display:"inline-block",color:pal.sandT,fontWeight:800}}>{a}</motion.span>
        (x−
        <motion.span key={`h${h}`} initial={{scale:1.3}} animate={{scale:1}}
          transition={{type:"spring",stiffness:420,damping:17}}
          style={{display:"inline-block",color:pal.warmT,fontWeight:800}}>{h}</motion.span>
        )²{k>=0?"+":""}
        <motion.span key={`k${k}`} initial={{scale:1.3}} animate={{scale:1}}
          transition={{type:"spring",stiffness:420,damping:17}}
          style={{display:"inline-block",color:pal.sageT,fontWeight:800}}>{k}</motion.span>
      </div>
      {!hMoved&&!kMoved&&!aMoved&&(
        <ActionPill dark={dark} col={pal.warm} icon="↔" axis="x">Drag a lever</ActionPill>
      )}

      {[
        {param:"h",val:h,set:setH,min:-3,max:3,col:pal.warm},
        {param:"k",val:k,set:setK,min:-3,max:3,col:pal.sage},
        {param:"a",val:a,set:setA,min:-2,max:3,col:pal.sand},
      ].map(({param,val,set,min,max,col})=>{
        const isFound = discovered.has(param)
        return (
        <div key={param} style={{marginBottom:"0.7rem",display:"flex",alignItems:"center",gap:"0.7rem",
          padding:"0.35rem 0.5rem",borderRadius:10,
          background:isFound?(dark?`${col}16`:`${col}0a`):"transparent",
          transition:"background 0.4s"}}>
          <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.55rem",color:col,fontWeight:800,minWidth:22}}>
            {param}
          </span>
          <div style={{flex:1}}>
            <DragSlider dark={dark} value={val} min={min} max={max} step={1} color={col}
              onChange={v=>{set(v);playSound("tick")}}/>
          </div>
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.5rem",fontWeight:800,color:col,minWidth:28,textAlign:"right"}}>
            {val}
          </span>
          <motion.span key={isFound?`${param}-found`:`${param}-locked`}
            initial={isFound?{scale:0.5,opacity:0}:false}
            animate={{scale:1,opacity:1}}
            transition={{type:"spring",stiffness:420,damping:15}}
            style={{fontFamily:"'DM Mono',monospace",fontSize:isFound?"0.92rem":"0.92rem",
              fontWeight:isFound?800:600,textAlign:"center",minWidth:112,flexShrink:0,
              color:isFound?"#fff":pal.ink2,
              padding:isFound?"0.22rem 0.55rem":0,borderRadius:20,
              background:isFound?col:"transparent"}}>
            {isFound?`✓ ${EFFECTS[param]}`:"🔒 ???"}
          </motion.span>
        </div>
      )})}

      <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{display:"block",maxWidth:440,margin:"0 auto"}}>
        {/* h and k are a position on the plane, so the plane is numbered. y
            is plotted at 0.5 of the x scale and the y ticks are told that
            scale, otherwise the vertex would read as the wrong k. */}
        <Axes ox={cx} oy={cy} W={W} H={H} sx={sc} sy={sc*0.5} dark={dark}/>
        <polyline points={ghost.join(" ")} fill="none" stroke={dark?"#2a2620":"#ddd5c8"} strokeWidth={1.5} strokeDasharray="4,4"/>
        {/* Guide lines to x=h and y=k once discovered, which makes the shift
            visually obvious and not only numeric */}
        {discovered.has("h") && vx>2 && vx<W-2 && (
          <line x1={vx} y1={0} x2={vx} y2={H} stroke={pal.warm} strokeWidth={1} strokeDasharray="3,3" opacity={0.55}/>
        )}
        {discovered.has("k") && vy>2 && vy<H-2 && (
          <line x1={0} y1={vy} x2={W} y2={vy} stroke={pal.sage} strokeWidth={1} strokeDasharray="3,3" opacity={0.55}/>
        )}
        {pts.length>1&&<polyline points={pts.join(" ")} fill="none" stroke={pal.warm} strokeWidth={3} strokeLinecap="round"/>}
        {vx>2&&vx<W-2&&vy>2&&vy<H-2&&<circle cx={vx} cy={vy} r={6} fill={pal.warm} stroke="#fff" strokeWidth={2}/>}
        <text x={6} y={16} fontSize={13} fontFamily="DM Mono" fontWeight="bold" fill={dark?"#5a5048":"#b4aea6"}>dashed = x²</text>
      </svg>
    </div>

    {/* Prediction prompts */}
    {[
      {param:"h",moved:hMoved},
      {param:"k",moved:kMoved},
      {param:"a",moved:aMoved},
    ].map(({param,moved})=>moved&&!discovered.has(param)&&(
      <motion.div key={param} initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
        style={{marginBottom:"0.6rem",padding:"0.8rem 0.9rem",borderRadius:12,
          background:pal.bg2,border:`1.5px solid ${{h:pal.warm,k:pal.sage,a:pal.sand}[param]}`}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:600,color:pal.ink,marginBottom:"0.45rem"}}>
          You moved <strong style={{color:{h:pal.warmT,k:pal.sageT,a:pal.sandT}[param]}}>{param}</strong>. What did it do?
          {discovered.size < 2 && <span style={{fontSize:"1rem",color:pal.ink2,marginLeft:"0.4rem"}}>
            ({2-discovered.size} more lever{discovered.size===1?"":"s"} to explore)
          </span>}
        </div>
        <div style={{display:"flex",gap:"0.4rem",flexWrap:"wrap"}}>
          {["moves left/right","moves up/down","stretches or flips"].map(opt=>(
            <motion.button key={opt} whileHover={{scale:1.05,y:-1,borderColor:pal.warm}} whileTap={{scale:0.94}}
              onClick={()=>predict(param,opt)}
              style={{padding:"0.45rem 0.9rem",borderRadius:8,border:`1.5px solid ${pal.bdr}`,
                background:dark?"rgba(255,255,255,0.05)":"rgba(0,0,0,0.04)",
                color:pal.ink,fontSize:"1.12rem",cursor:"pointer",transition:"border-color 0.15s"}}>
              {opt}
            </motion.button>
          ))}
        </div>
        {paramReaction[param] && (
          <motion.div initial={{opacity:0,y:4}} animate={{opacity:1,y:0}}
            style={{marginTop:"0.6rem",
              padding:"0.5rem 0.7rem",borderRadius:9,
              background:paramOk[param]?"rgba(45,90,78,0.1)":"rgba(163,45,45,0.08)"}}>
            <Coach mood={paramOk[param]?"correct":"wrong"} message={paramReaction[param]} size={50} showBubble={true} autoSpeak dark={dark}/>
          </motion.div>
        )}
      </motion.div>
    ))}

    {/* MCQ - the counterintuitive direction of h */}
    {allDiscovered&&(
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
        <ScrollTo deps={[allDiscovered]}/>
        {/* Five separate beats (the name, a four-row table, a universality
            claim, a per-lever recap and a real-world note) with <br/> as
            their only structure do not read as five things. Nothing is cut:
            the table keeps all four rows, the per-lever recap is the table's
            own third column instead of a repeat of it, and the two claims are
            a lead line and a closing line with their load-bearing words
            marked. */}
        <div style={{padding:"1rem 1.1rem",borderRadius:14,marginBottom:"0.9rem",
          background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.06)",
          border:`1.5px solid ${pal.sage}44`}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.42rem",fontWeight:700,
            color:pal.ink,lineHeight:1.45,marginBottom:"0.7rem"}}>
            What you were pulling on is called a{" "}
            <span style={{color:pal.sageT}}>transformation</span>: it moves a curve without
            changing what kind of curve it is.
          </div>
          <div style={{display:"flex",flexDirection:"column",gap:"0.35rem",marginBottom:"0.75rem"}}>
            {[
              {k:"h", formula:"f(x−h)", does:"translates horizontally", c:pal.warm},
              {k:"k", formula:"f(x)+k", does:"translates vertically", c:pal.sage},
              {k:"a", formula:"a·f(x)", does:"scales, and flips if negative", c:pal.sand},
              {k:"b", formula:"f(b·x)", does:"squeezes horizontally", c:"#7b5ea7"},
            ].map(({k,formula,does,c})=>(
              <div key={k} style={{display:"flex",alignItems:"center",gap:"0.75rem",
                padding:"0.5rem 0.8rem",borderRadius:9,
                background:dark?`${c}14`:`${c}09`,border:`1.5px solid ${c}55`}}>
                <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",fontWeight:800,
                  color:c,width:22,flexShrink:0}}>{k}</span>
                <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.16rem",fontWeight:700,
                  color:c,width:96,flexShrink:0}}>{formula}</span>
                <span style={{fontSize:"1.14rem",color:pal.ink,lineHeight:1.5}}>{does}</span>
              </div>
            ))}
          </div>
          <div style={{fontSize:"1.18rem",color:pal.ink2,lineHeight:1.7}}>
            Every function at all can be shifted, stretched or flipped this way. It is why the
            parabola in a physics problem, an economics model and an engineering drawing all look
            alike:{" "}
            <b style={{color:pal.sageT}}>they are the same x², wearing different numbers</b>.
          </div>
        </div>

        {/* Calling h's behaviour "counterintuitive" is an admission rather
            than an explanation, and it guarantees the reader re-derives it
            wrong under pressure later. It is not counterintuitive once you
            ask what the machine receives: to hand f the same input after
            subtracting h, you have to feed in a LARGER x, so every feature
            moves right. That single question also covers the general rule,
            outside acts on outputs and behaves, inside acts on inputs and
            inverts, which is the thing worth carrying past this one
            parabola. */}
        <KeyIdea dark={dark} col={pal.warm} kicker="Inside acts backwards, and here is why"
          reach={<>Any transformed function at all, and especially reading one off a graph. Decide first whether each number sits inside or outside the brackets; that alone tells you which way it acts.</>}>
          Ask what the machine <span style={{color:pal.warmT}}>receives</span>, not what you wrote.
          <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.7,
            fontWeight:400,marginTop:"0.55rem",marginBottom:"0.85rem"}}>
            In f(x−h) the machine is handed x−h. To hand it the same number as before, you must
            now feed in an x that is <b style={{color:pal.warmT}}>h larger</b>. Every feature of the
            curve therefore appears h further to the right, even though the formula says minus.
          </div>
          <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(215px,1fr))",gap:"0.5rem"}}>
            {[
              {c:pal.sage, head:"Outside the brackets", eg:"f(x) + k,  a·f(x)",
                body:<>Acts on what comes out, so it behaves exactly as written. Plus 2 really does mean up 2.</>},
              {c:pal.warm, head:"Inside the brackets", eg:"f(x − h),  f(b·x)",
                body:<>Acts on what goes in, so it <b style={{color:pal.warmT}}>inverts</b>. Minus h means right h, and multiplying by b squeezes by 1/b.</>},
            ].map(({c,head,eg,body})=>(
              <div key={head} style={{borderRadius:12,padding:"0.72rem 0.85rem",
                border:`2px solid ${c}`,background:dark?`${c}14`:`${c}09`}}>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",fontWeight:800,
                  letterSpacing:"0.07em",textTransform:"uppercase",color:c}}>{head}</div>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.24rem",fontWeight:800,
                  color:c,margin:"0.15rem 0 0.3rem"}}>{eg}</div>
                <div style={{fontSize:"1.14rem",color:pal.ink,lineHeight:1.6}}>{body}</div>
              </div>
            ))}
          </div>
        </KeyIdea>

        {/* The label names the subject and the prompt marks the setting and
            the asked-for thing. No sub-line hands over the method; the hint
            carries it. */}
        <Arena dark={dark} col={pal.warm}>
        {/* `trap`: option A is x = −2, the minus in the bracket read straight
            off. The coachTip gives the reason the sign is not a direction
            rather than pointing at that option and calling it popular. */}
        <CoachBridge dark={dark} bridge={s5Bridge} answered={ans!==null}/>
        <ChallengeHead dark={dark} accent={pal.warm} topic="Which way h pushes" flavour="trap"/>
        {/* The tip names the trap and stops there. A second sentence telling
            the reader to solve the bracket would be the hint, in the hint's
            own words, sitting above the hint button. */}
        <QCard dark={dark} col={pal.warm} answered={ans!==null} coachTip="The sign sitting inside the bracket is not a direction of travel.">
          The lever that catches everyone. Set{" "}
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.5rem",fontWeight:800,color:pal.warmT}}>h = 2</span>,
          so the curve is{" "}
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.5rem",fontWeight:800,color:pal.ink}}>(x−2)²</span>.
          <br/>
          <b style={{color:pal.warmT}}>Where does the vertex land?</b>
        </QCard>
        <HintButton dark={dark} accent={pal.warm} hint={[
          <>A square sits at its lowest exactly where it is <strong>zero</strong>, and a square is zero only when the thing inside it is.</>,
          <>So solve the bracket rather than reading a direction off the sign in front of the 2.</>,
        ]}/>
        <PickRail dark={dark} label={ans===null?"Pick one of 4":ok?"Solved":"Try another"}/>
        <OptGrid>{["x = −2","x = 2","x = 0","x = 4"].map((opt,i)=>{
          const sel=ans===i,right=i===1
          return <OptBtn key={i} dark={dark} i={i}
            mark={sel?(right?"correct":"wrong"):null}
            dim={ans!==null&&!sel&&!ok}
            shake={sel&&!right}
            disabled={ok}
            onClick={()=>{if(ok)return
              tally.mark("mcq", right)
              if(right){setAns(i);playSound("correct");setReaction(randomVariant(FN_CORRECT_LINES,mcqCorrectRef))}
              else{playSound("wrong");setAns(i);setReaction(randomVariant(FN_WRONG_LINES,mcqWrongRef));later(()=>setAns(null),900)}}}>
            {opt}
          </OptBtn>
        })}</OptGrid>
        {ans!==null&&<motion.div initial={{opacity:0,y:ok?-4:4}} animate={{opacity:1,y:0}}
          style={{marginTop:"1rem",padding:"1.05rem 1.2rem",borderRadius:14,
            background:ok?"rgba(45,90,78,0.12)":"rgba(163,45,45,0.1)",
            border:`2px solid ${ok?pal.sage:"#A32D2D"}`,
            display:"flex",flexDirection:"column",gap:"0.7rem",
            boxShadow:ok?"0 6px 22px rgba(45,90,78,0.18)":"0 6px 22px rgba(163,45,45,0.15)"}}>
          <ScrollTo deps={[ans]}/>
          <Coach mood={ok?"correct":"wrong"} message={reaction||(ok?"Correct!":"Not quite")} size={50} showBubble={true} autoSpeak dark={dark}/>
          <Takeaway dark={dark}>
            To read any shift off a formula, solve for the x that makes the bracket zero.
            That works for every function, not just squares.
          </Takeaway>
          <Reasoning dark={dark}>
            {ok?<>
              <ExSteps dark={dark} accent={pal.warm} steps={[
                <>(x−2)² is zero exactly when <strong style={{color:pal.warmT}}>x = 2</strong>, so the vertex lands at 2: to the <strong style={{color:pal.sageT}}>right</strong>, not the left.</>,
                <>The machine is handed x−2, so you have to feed it a bigger x to give it the same input it used to get.</>,
              ]}/>
              <ExNote dark={dark} accent={pal.sand} label="Go and watch it happen">
                Set h = 2 on the lever above and the dot moves the "wrong" way, exactly as the bracket said it would.
              </ExNote>
            </>
               :<>Set h = 2 on the lever and watch the orange vertex dot. It moves to <strong>x = 2</strong>, not x = −2.</>}
          </Reasoning>
        </motion.div>}
        </Arena>
        {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
          <SlideVerdict dark={dark}/>
          <LevelBadge dark={dark} label="a(x−h)²+k mapped"/>
          <Next dark={dark} onClick={next}/>
        </motion.div>}
      </motion.div>
    )}

  </>
}


function Fn_S6({next, dark}) {
  const pal = P(dark)
  const [xL, setXL] = useState(1.5)
  const [xR, setXR] = useState(4.5)
  const [guess, setGuess] = useState(null)
  const [done, setDone] = useState(false)
  const [touchedL, setTouchedL] = useState(false)
  const [touchedR, setTouchedR] = useState(false)
  const [reaction, setReaction] = useState("")
  const correctMsgRef = useRef(-1)
  const wrongMsgRef = useRef(-1)
  const later = useTimers()
  // The hand-over from the two converging readouts to the question.
  const s6Bridge = "Both readouts have been creeping towards each other while x = 3 stayed off limits the whole time. Say what number they are settling on, not the x you were sliding towards."

  useEffect(()=>{ return piPresence("reading", 5000) },[])


  const f = x => Math.abs(x-3)<0.0001 ? null : (x*x-9)/(x-3)
  const fL = f(xL), fR = f(xR)

  function moveL(v) { setXL(v); setTouchedL(true); setGuess(null); playSound("tick") }
  function moveR(v) { setXR(v); setTouchedR(true); setGuess(null); playSound("tick") }

  // Free-drag only: the question appears as soon as both sliders have been
  // touched at all, regardless of how close. Gating it, and the convergence
  // readout with it, behind a 2.7 to 3.3 tolerance zone makes the slide a
  // forced target-zone completion. `close` and `veryClose` are purely
  // cosmetic and only set how brightly the dashed limit line glows.
  const touched = touchedL && touchedR
  const close = xL>=2.7 && xR<=3.3
  const veryClose = xL>=2.95 && xR<=3.05

  function submitGuess(v) {
    // Only a correct answer locks, which is the house rule everywhere else in
    // this module. Locking on the first pick whether right or wrong
    // contradicts the buttons below (`disabled={guess===6}`, and they shake
    // and re-offer on a wrong pick), and one wrong tap then leaves the slide
    // with no way forward at all: `done` never flips, so the reveal, the
    // KeyIdea and the Continue button below stay unreachable for the rest of
    // the session.
    if (guess===6) return
    const correct = Math.abs(v-6)<0.01
    setGuess(v)
    playSound(correct?"discover":"wrong")
    setReaction(correct ? randomVariant(FN_CORRECT_LINES, correctMsgRef) : randomVariant(FN_WRONG_LINES, wrongMsgRef))
    if (correct) { later(()=>setDone(true),500) }
  }

  const W=320,H=160,cxW=W/2,cyH=H*0.5,sc=30
  const pts=[]
  // The sweep runs past both edges of the box and the existing filter trims
  // it to the frame, so the line enters at the bottom left and leaves at the
  // top right, the way a line on a plotted axis is supposed to. A sweep from
  // x = 0.4 to 5.6 stops 82px short of each side and reads as a function that
  // ends.
  for(let xi=-2.5;xi<=8.5;xi+=0.04){
    const y=f(xi); if(y===null)continue
    const sx=cxW+(xi-3)*sc,sy=cyH-(y-6)*sc*0.55
    if(sx>-5&&sx<W+5&&sy>-5&&sy<H+5)pts.push(`${sx.toFixed(1)},${sy.toFixed(1)}`)
  }
  const lsx=cxW+(xL-3)*sc, lsy=fL!==null?cyH-(fL-6)*sc*0.55:null
  const rsx=cxW+(xR-3)*sc, rsy=fR!==null?cyH-(fR-6)*sc*0.55:null

  return <>
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:"x=3 is not even allowed, and there is still an answer waiting there." },
    ]}/>

    <motion.div initial={{opacity:0,y:-6}} animate={{opacity:1,y:0}} transition={{duration:0.4}}>
      <SectionTitle dark={dark} eyebrow="Limits" accent={pal.sage}>x=3 is off-limits. How close can you get?</SectionTitle>
    </motion.div>

    <motion.div initial={{opacity:0,x:-16}} animate={{opacity:1,x:0}} transition={{delay:0.2,duration:0.5}}
      style={{borderLeft:`4px solid ${pal.warm}`,background:dark?"rgba(200,96,42,0.1)":"rgba(200,96,42,0.06)",
        borderRadius:"0 14px 14px 0",padding:"1rem 1.25rem",marginBottom:"1.1rem",
        boxShadow:dark?"0 2px 12px rgba(0,0,0,0.2)":"0 2px 12px rgba(0,0,0,0.045)"}}>
      {/* The function is the hero, and the drag instruction sits on a pill on
          the sliders themselves. */}
      <div style={{textAlign:"center",fontFamily:"'Fraunces',serif",fontSize:"2.25rem",
        fontWeight:700,letterSpacing:"-0.02em",lineHeight:1.25,color:pal.ink,marginBottom:"0.45rem"}}>
        f(x) = <span style={{color:pal.warmT}}>(x²−9)</span>/<span style={{color:pal.sageT}}>(x−3)</span>
      </div>
      <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.8,textAlign:"center"}}>
        At x=3 it divides by zero. <strong style={{color:"#A32D2D"}}>Undefined.</strong>
        <br/>And yet both sides are heading somewhere very specific.
      </div>
    </motion.div>

    <div style={{background:dark?"#1a1510":"#faf7f2",borderRadius:16,
      padding:"1rem",marginBottom:"0.8rem",border:`1.5px solid ${pal.bdr}`,
      boxShadow:dark?"0 3px 14px rgba(0,0,0,0.22)":"0 3px 14px rgba(0,0,0,0.05)"}}>

      <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{display:"block",maxWidth:360,margin:"0 auto 0.9rem"}}>
        {/* This window is centred on (3, 6), so two bare hairlines crossing
            here are taken for the origin, which is a lie the numbers settle.
            The real origin sits below the box, so only the y axis survives,
            and that is the useful half: the value both sides are converging
            on is read off it. y is plotted at 0.55 of the x scale, and the
            ticks are told so. */}
        <Axes ox={cxW-3*sc} oy={cyH+6*sc*0.55} W={W} H={H} sx={sc} sy={sc*0.55} dark={dark}/>
        {/* Dashed limit line - brighter when close */}
        <line x1={0} y1={cyH} x2={W} y2={cyH}
          stroke={pal.sage} strokeWidth={1.5} strokeDasharray="7,5"
          opacity={close?0.9:0.2}/>
        {close&&<text x={W-4} y={cyH-8} fontSize={14} fontFamily="DM Mono"
          fill={pal.sage} textAnchor="end" fontWeight="bold">limit = ?</text>}
        {pts.length>1&&<polyline points={pts.join(" ")} fill="none"
          stroke={pal.warm} strokeWidth={2.5} strokeLinecap="round"/>}
        {/* Hole */}
        <circle cx={cxW} cy={cyH} r={7} fill={dark?"#1a1510":"#faf7f2"}
          stroke="#A32D2D" strokeWidth={2}/>
        <text x={cxW} y={cyH+24} fontSize={14} fontFamily="DM Mono" fontWeight="bold"
          fill="#A32D2D" textAnchor="middle">x=3 ✗</text>
        {/* Left point */}
        {lsy!==null&&lsx>4&&lsx<W-4&&lsy>4&&lsy<H-4&&
          <motion.circle key={xL} cx={lsx} cy={lsy} r={6}
            fill={pal.warm} stroke="#fff" strokeWidth={2}
            initial={{scale:0}} animate={{scale:1}} transition={{type:"spring",stiffness:500}}/>}
        {/* Right point */}
        {rsy!==null&&rsx>4&&rsx<W-4&&rsy>4&&rsy<H-4&&
          <motion.circle key={xR} cx={rsx} cy={rsy} r={6}
            fill={pal.sage} stroke="#fff" strokeWidth={2}
            initial={{scale:0}} animate={{scale:1}} transition={{type:"spring",stiffness:500}}/>}
        {/* Arrows pointing toward hole */}
        {lsx<cxW-12&&lsy!==null&&<text x={lsx+10} y={(lsy??cyH)-7} fontSize={16} fontWeight="bold" fill={pal.warm}>→</text>}
        {rsx>cxW+12&&rsy!==null&&<text x={rsx-20} y={(rsy??cyH)-7} fontSize={16} fontWeight="bold" fill={pal.sage}>←</text>}
      </svg>

      {/* Two sliders */}
      {/* What closing in on 3 is for. */}
      <PlayContract dark={dark} col={pal.sage}
        change={<>how close each side gets to 3</>}
        watch={<>the middle readout, the gap between the two sides</>}
        proves={<>both sides agree on a value the function is not allowed to take</>}/>
      {!touched&&<ActionPill dark={dark} col={pal.sage} icon="→" axis="in">Close in on 3</ActionPill>}
      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"1rem"}}>
        {[
          {label:"Left side →",val:xL,set:moveL,min:1,max:2.999,step:0.001,col:pal.warm,fv:fL,dir:"slide right"},
          {label:"← Right side",val:xR,set:moveR,min:3.001,max:5,step:0.001,col:pal.sage,fv:fR,dir:"slide left"},
        ].map(({label,val,set,min,max,step,col,fv,dir})=>(
          <div key={label} style={{textAlign:"center"}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.05rem",
              color:col,fontWeight:800,marginBottom:"0.3rem"}}>{label}</div>
            <DragSlider dark={dark} value={val} min={min} max={max} step={step} color={col}
              onChange={v=>set(v)}/>
            <div style={{display:"flex",justifyContent:"space-between",marginTop:"0.25rem"}}>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.02rem",color:pal.ink2}}>
                x={val.toFixed(3)}
              </span>
              <motion.span key={val}
                initial={{scale:0.7,opacity:0}} animate={{scale:1,opacity:1}}
                style={{fontFamily:"'DM Mono',monospace",fontSize:"1.35rem",color:col,fontWeight:800}}>
                {fv!==null?fv.toFixed(4):"?"}
              </motion.span>
            </div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",
              color:pal.ink2,fontStyle:"italic",marginTop:"0.1rem"}}>{dir}</div>
          </div>
        ))}
      </div>

      {/* Convergence message */}
      {/* The two values sit in their own branch colours at readable size, and
          the gap between them is a third live number that visibly collapses
          as the sliders close in: that collapse IS the limit, happening. In
          0.9rem prose the two numbers have to be compared by eye. */}
      {touched&&!done&&(
        <motion.div initial={{opacity:0,y:4}} animate={{opacity:1,y:0}}
          style={{marginTop:"0.9rem"}}>
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:"0.5rem"}}>
            <LiveStat dark={dark} col={pal.warm} label="from the left" value={fL?.toFixed(4)}/>
            <LiveStat dark={dark} col={pal.sand} label="they differ by"
              value={(fL!==null&&fR!==null)?Math.abs(fR-fL).toFixed(4):"?"} sub="closing"/>
            <LiveStat dark={dark} col={pal.sage} label="from the right" value={fR?.toFixed(4)}/>
          </div>
          <div style={{textAlign:"center",marginTop:"0.5rem",fontFamily:"'Fraunces',serif",
            fontSize:"1.15rem",fontWeight:700,color:pal.ink,lineHeight:1.6}}>
            {(fL!==null&&fR!==null&&Math.abs(fR-fL)<0.7)
              ? "Both sides have almost met, and x=3 is still forbidden."
              : "Push both closer and watch the middle number fall."}
          </div>
        </motion.div>
      )}
    </div>

    {touched&&!done&&(
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}>
        {/* This question carries a CHALLENGE banner like every other question
            in the module, and its prompt gives weight to the forbidden point
            and to the asked-for value. */}
        {/* `answered` on any pick, not only a right one: once the
            wrong-answer Coach below is on screen, keeping the opening tease
            mounted too would stack two talking avatars, which is the exact
            thing every other question in this module avoids. */}
        <Arena dark={dark} col={pal.sage}>
        {/* `prove`: the slide claims both sides are heading somewhere very
            specific, and the reader has spent the last minute watching the
            middle readout collapse. This is them confirming it. */}
        <CoachBridge dark={dark} bridge={s6Bridge} answered={guess!==null}/>
        <ChallengeHead dark={dark} accent={pal.sage} topic="Reading off a limit" flavour="prove"/>
        <QCard dark={dark} col={pal.sage} answered={guess!==null} coachTip="A value the formula flatly refuses to produce can still be approached from both sides. The gap between approaching and arriving is the whole idea here.">
          Both sides are closing on the same number, and{" "}
          <span style={{color:"#A32D2D",fontFamily:"'DM Mono',monospace",fontWeight:800}}>x = 3</span>{" "}
          is still forbidden.
          <br/>
          <b style={{color:pal.sageT}}>Which number is it?</b>
        </QCard>
        <HintButton dark={dark} accent={pal.sage} hint={[
          <>Drag closer to 3 from the left and read the value, then do the same from the right.</>,
          <>Both readouts are creeping toward the same number. It is that number you are being asked to report, not the x you are creeping toward.</>,
        ]}/>
        <PickRail dark={dark} label={guess===null?"Pick one of 4":guess===6?"Solved":"Try another"}/>
        <OptGrid>
          {[3,6,9,0].map((v,i)=>(
            <OptBtn key={v} dark={dark} i={i}
              mark={guess===v?(v===6?"correct":"wrong"):null}
              dim={guess!==null&&guess!==v&&guess!==6}
              shake={guess===v&&v!==6}
              disabled={guess===6}
              onClick={()=>submitGuess(v)}>
              {v}
            </OptBtn>
          ))}
        </OptGrid>
        {guess!==null&&guess!==6&&(
          <div style={{marginTop:"1rem",padding:"1.05rem 1.2rem",borderRadius:14,
            background:dark?"rgba(163,45,45,0.15)":"rgba(163,45,45,0.08)",
            border:"2px solid #A32D2D"}}>
            <div style={{marginBottom:"0.5rem"}}><Coach mood="wrong" message={reaction} size={50} showBubble={true} autoSpeak dark={dark}/></div>
            <div style={{fontSize:"1.15rem",color:"#A32D2D",lineHeight:1.6}}>
              Both values are closing on the same integer. Slide nearer to x=3 for a clearer pattern.
            </div>
          </div>
        )}
        </Arena>
      </motion.div>
    )}

    {done&&(
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.2}}>
        <ScrollTo deps={[done]}/>
        <div style={{padding:"1rem 1.1rem",borderRadius:14,marginBottom:"0.8rem",
          background:dark?"rgba(45,90,78,0.12)":"rgba(45,90,78,0.07)",
          border:`2px solid ${pal.sage}`}}>
          <div style={{marginBottom:"0.4rem"}}>
            <Coach mood="correct" message={reaction || "lim(x→3) f(x) = 6"} size={50} showBubble={true} autoSpeak dark={dark}/>
          </div>
          <div style={{fontSize:"1.16rem",color:pal.ink,lineHeight:1.8}}>
            <div style={{display:"flex",flexDirection:"column",gap:"0.3rem",marginBottom:"0.5rem"}}>
              {[["x = 2.9","2.9+3 = 5.9"],["x = 2.99","2.99+3 = 5.99"],["x = 3","undefined ✗"],
                ["x = 3.01","3.01+3 = 6.01"],["x = 3.1","3.1+3 = 6.1"]].map(([x,v])=>(
                <div key={x} style={{display:"flex",justifyContent:"space-between",
                  alignItems:"center",padding:"0.3rem 0.7rem",borderRadius:7,
                  background:x==="x = 3"?dark?"rgba(163,45,45,0.15)":"rgba(163,45,45,0.07)":dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.03)",
                  border:`1px solid ${x==="x = 3"?"#A32D2D44":"transparent"}`}}>
                  <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.08rem",color:pal.ink}}>{x}</span>
                  <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.08rem",
                    color:x==="x = 3"?"#A32D2D":pal.sageT,fontWeight:700}}>{v}</span>
                </div>
              ))}
            </div>
            <ExFormula dark={dark} accent={pal.sage} formula="(x+3)(x−3)/(x−3) = x+3 → 6"
              caption={<>f(3) is undefined, and yet both sides converge to 6, because the two expressions agree for every x≠3, and at x=3 the survivor reads 3+3.</>}/>
            <ExNote dark={dark} accent={pal.sand} label="Why this one question runs all of calculus">
              The limit is what the function <em>would be</em> if it could. Asking what a function approaches, rather than what it equals, is the engine underneath everything that follows.
            </ExNote>
          </div>
        </div>

        {/* A limit happening leaves the reader with an anecdote about one
            function unless two things are named. First, the cancellation is
            not a trick but a licence: the limit inspects only the neighbours
            of 3, so two expressions that agree everywhere except at 3 have
            the same limit there. Second, the gap the reader watched collapse
            is what "approaches" means as a statement, and it is an
            inequality, never an equation. Naming that also makes this slide
            the honest bridge into the continuity slide that follows. */}
        <KeyIdea dark={dark} col={pal.sage} kicker="Why the cancelling is honest"
          reach={<>Every 0/0 you will ever meet. That form is not an answer, it is a note saying the expression is disguised at exactly one point.</>}>
          The limit reads the <span style={{color:pal.sageT}}>neighbours</span> of 3 and never 3
          itself, so two expressions that agree everywhere except at 3 must have the same limit
          there.
          <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.7,
            fontWeight:400,marginTop:"0.55rem"}}>
            That is the entire licence for writing{" "}
            <b style={{color:pal.warmT,fontFamily:"'DM Mono',monospace"}}>(x+3)(x−3)/(x−3) = x+3</b>{" "}
            inside a limit. The two sides genuinely are equal at every x the limit looks at, so
            nothing was smuggled past you.
          </div>
          <div style={{marginTop:"0.9rem",padding:"0.85rem 1rem",borderRadius:12,
            border:`2px solid ${pal.sand}`,background:dark?`${pal.sand}16`:`${pal.sand}0b`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.84rem",fontWeight:800,
              letterSpacing:"0.1em",textTransform:"uppercase",color:pal.sandT,marginBottom:"0.35rem"}}>
              What the middle readout was really measuring
            </div>
            <div style={{fontSize:"1.18rem",color:pal.ink,lineHeight:1.7,fontWeight:400}}>
              "Approaches" is not an equation about a value. It is a promise about a{" "}
              <b style={{color:pal.sandT}}>gap</b>: name any margin and the distance from f(x) to 6
              can be pushed under it by keeping x close enough to 3. Underneath every limit there
              is an <b style={{color:pal.sandT}}>inequality</b>, which is exactly why "very close"
              can be made rigorous at all.
            </div>
          </div>
        </KeyIdea>

        <SlideVerdict dark={dark}/>
        <LevelBadge dark={dark} label="lim approach ≠ arrival"/>
        <Next dark={dark} onClick={next}/>
      </motion.div>
    )}

  </>
}


function Fn_S7({next, dark}) {
  const tally = useSlideTallies()
  const pal = P(dark)
  const [x, setX] = useState(-2)
  const [pendingX, setPendingX] = useState(null)
  const [crossCount, setCrossCount] = useState(0)
  const [lastCorrect, setLastCorrect] = useState(null)
  const [crossReaction, setCrossReaction] = useState("")
  const [ans, setAns] = useState(null)
  const [reaction, setReaction] = useState("")
  // Every question on this slide aliases ONE shared anti-repeat pair, so two
  // adjacent questions cannot land on the same reaction line. A pair per
  // question only ever stops one question repeating itself, never two
  // siblings colliding by chance.
  const mcqCorrectRef = useRef(-1)
  const mcqWrongRef = useRef(-1)
  const crossCorrectRef = mcqCorrectRef
  const crossWrongRef = mcqWrongRef
  const later = useTimers()
  // The hand-over from the one-line continuity test to running it.
  const s7Bridge = "The card above turned continuity into three numbers that must agree: the limit from the left, the limit from the right, and the value at the seam. Here they get compared."
  const ok = ans === 1

  const f = v => v<0 ? v+2 : v*v
  const result = f(x)
  const isLeft = x<0
  const col = isLeft ? pal.warm : pal.sage

  function handleSlide(nv) {
    playSound("tick")
    const wasLeft = x<0, nowLeft = nv<0
    if (wasLeft!==nowLeft && pendingX===null) setPendingX(nv)
    else if (pendingX===null) setX(nv)
  }

  function predictCross(rule) {
    const going = x<0?"right":"left"
    const correct = rule===(going==="right"?"x²":"x+2")
    setLastCorrect(correct)
    setCrossReaction(correct ? randomVariant(FN_CORRECT_LINES, crossCorrectRef) : randomVariant(FN_WRONG_LINES, crossWrongRef))
    playSound(correct?"correct":"wrong")
    later(()=>{
      if(pendingX!==null){setX(pendingX);setPendingX(null);setCrossCount(c=>c+1)}
    }, 500)
  }

  // The frame has to hold its own right-hand piece. The slider runs to x = 4,
  // where x² is 16, so y drawn at 0.6 of the x scale in a 160px box cuts the
  // parabola off past x ≈ 2.9 and, worse, hides the marker being dragged
  // whenever it leaves the box, leaving the last quarter of the slider moving
  // a dot that is not on screen. Taller box, its own y scale, origin low:
  // every value from x = −4 to x = 4 has a visible dot, and the 2-unit tear
  // at the seam still reads as 20px.
  const W=280,H=200,cx=W/2,cy=170,sc=32,ySc=10
  const lPts=[],rPts=[]
  for(let xi=-4;xi<0;xi+=0.1){const sx=cx+xi*sc,sy=cy-(xi+2)*ySc;if(sy>-5&&sy<H+5)lPts.push(`${sx.toFixed(1)},${sy.toFixed(1)}`)}
  for(let xi=0;xi<=4;xi+=0.1){const sx=cx+xi*sc,sy=cy-xi*xi*ySc;if(sy>-5&&sy<H+5)rPts.push(`${sx.toFixed(1)},${sy.toFixed(1)}`)}
  const csx=cx+x*sc, csy=cy-result*ySc

  return <>
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:"One function, two rules, and a messy border between them." },
    ]}/>

    <motion.div initial={{opacity:0,y:-6}} animate={{opacity:1,y:0}} transition={{duration:0.4}}>
      <SectionTitle dark={dark} eyebrow="Piecewise Functions" accent={pal.sand}>Two territories. Predict the rule before you cross.</SectionTitle>
    </motion.div>

    <motion.div initial={{opacity:0,x:-16}} animate={{opacity:1,x:0}} transition={{delay:0.2,duration:0.5}}
      style={{borderLeft:`4px solid ${pal.sand}`,background:dark?"rgba(168,137,62,0.1)":"rgba(168,137,62,0.06)",
        borderRadius:"0 14px 14px 0",padding:"1rem 1.25rem",marginBottom:"1.1rem",
        boxShadow:dark?"0 2px 12px rgba(0,0,0,0.2)":"0 2px 12px rgba(0,0,0,0.045)"}}>
      {/* The piecewise definition itself is the object, at hero size, and the
          two lines of stage direction became a pill on the slider that
          carries out the crossing. */}
      <div style={{textAlign:"center",fontFamily:"'Fraunces',serif",fontSize:"2rem",
        fontWeight:700,letterSpacing:"-0.02em",lineHeight:1.4,color:pal.ink}}>
        f(x) = <span style={{color:pal.warmT}}>x+2</span>
        <span style={{fontSize:"1.1rem",color:pal.ink2}}> if x&lt;0</span>
        <br/>
        <span style={{opacity:0}}>f(x) = </span><span style={{color:pal.sageT}}>x²</span>
        <span style={{fontSize:"1.1rem",color:pal.ink2}}> if x≥0</span>
      </div>
    </motion.div>

    <div style={{background:dark?"#1a1510":"#faf7f2",borderRadius:20,
      padding:"1rem",marginBottom:"0.8rem",border:`1.5px solid ${pal.bdr}`,
      boxShadow:dark?"0 3px 14px rgba(0,0,0,0.22)":"0 3px 14px rgba(0,0,0,0.05)"}}>

      {/* Active rule display */}
      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"0.6rem",marginBottom:"0.8rem"}}>
        {[{rule:"x + 2",cond:"x < 0",col:pal.warm,active:isLeft},
          {rule:"x²",   cond:"x ≥ 0",col:pal.sage,active:!isLeft}].map(({rule,cond,col,active})=>(
          <motion.div key={cond} animate={{scale:active?1.04:1,borderColor:active?col:pal.bdr+"88"}}
            style={{borderRadius:12,padding:"0.7rem",textAlign:"center",
              border:`2px solid ${active?col:pal.bdr+"88"}`,
              background:active?dark?`${col}18`:`${col}0c`:pal.bg2,transition:"background 0.3s"}}>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.8rem",
              color:active?col:pal.ink2,fontWeight:active?800:500,lineHeight:1.1}}>{rule}</div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.02rem",color:pal.ink2,marginTop:"0.2rem"}}>
              {cond}{active&&<span style={{color:col,fontWeight:800}}> ← now</span>}
            </div>
          </motion.div>
        ))}
      </div>

      {/* Crossing prediction */}
      {pendingX!==null&&(
        <motion.div initial={{opacity:0,scale:0.95}} animate={{opacity:1,scale:1}}
          style={{padding:"0.8rem",borderRadius:12,marginBottom:"0.8rem",
            background:dark?"rgba(168,137,62,0.15)":"rgba(168,137,62,0.08)",
            border:`2px solid ${pal.sand}`}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,color:pal.ink,marginBottom:"0.5rem",textAlign:"center"}}>
            Crossing into {pendingX>=0?"x≥0":"x<0"}. Which rule?
          </div>
          <div style={{display:"flex",gap:"0.5rem"}}>
            {["x+2","x²"].map(r=>(
              <motion.button key={r} whileHover={{scale:1.04,y:-1,boxShadow:`0 4px 12px ${pal.sand}33`}} whileTap={{scale:0.94}}
                onClick={()=>predictCross(r)}
                style={{flex:1,padding:"0.8rem",borderRadius:10,border:`1.5px solid ${pal.sand}`,
                  fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
                  background:dark?"rgba(168,137,62,0.08)":"rgba(168,137,62,0.05)",
                  cursor:"pointer",fontWeight:600,transition:"box-shadow 0.15s"}}>
                {r}
              </motion.button>
            ))}
          </div>
        </motion.div>
      )}

      {lastCorrect!==null&&pendingX===null&&(
        <motion.div initial={{opacity:0,x:-4}} animate={{opacity:1,x:0}}
          style={{padding:"0.5rem 0.8rem",borderRadius:8,marginBottom:"0.6rem",
            background:lastCorrect?"rgba(45,90,78,0.1)":"rgba(163,45,45,0.1)"}}>
          <Coach mood={lastCorrect?"correct":"wrong"} message={crossReaction} size={50} showBubble={true} autoSpeak dark={dark}/>
        </motion.div>
      )}

      <div style={{display:"flex",alignItems:"center",gap:"0.8rem",marginBottom:"0.8rem"}}>
        <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.05rem",fontWeight:700,color:pal.ink}}>x=</span>
        <div style={{flex:1}}>
          <DragSlider dark={dark} value={pendingX??x} min={-4} max={4} step={0.5} color={col}
            onChange={v=>handleSlide(v)}/>
        </div>
        <motion.span key={x} initial={{scale:1.25}} animate={{scale:1}}
          transition={{type:"spring",stiffness:420,damping:17}}
          style={{display:"inline-block",fontFamily:"'DM Mono',monospace",fontSize:"2rem",
            fontWeight:800,color:col,minWidth:44,textAlign:"right"}}>{x}</motion.span>
      </div>
      {crossCount<1&&pendingX===null&&(
        <>
          {/* What crossing zero settles. */}
          <PlayContract dark={dark} col={pal.sand}
            change={<>where x sits, on either side of zero</>}
            watch={<>which rule card lights up, and the output</>}
            proves={<>the value leaps at the seam, and only at the seam</>}/>
          <ActionPill dark={dark} col={pal.sand} icon="↔" axis="x">Cross zero</ActionPill>
        </>
      )}

      <div style={{display:"grid",gridTemplateColumns:"1fr auto 1fr",gap:"0.5rem",alignItems:"center",marginBottom:"0.8rem"}}>
        <div style={{textAlign:"center",background:pal.bg2,borderRadius:10,padding:"0.6rem",border:`1.5px solid ${pal.bdr}`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",color:pal.ink2}}>x</div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.8rem",color:pal.ink,fontWeight:800}}>{x}</div>
        </div>
        <motion.div key={isLeft} initial={{scale:0.7}} animate={{scale:1}}
          style={{textAlign:"center",fontSize:"1.02rem",color:col,fontFamily:"DM Mono,monospace",fontWeight:800}}>
          →{isLeft?"x+2":"x²"}→
        </motion.div>
        <motion.div key={result} initial={{scale:0.8,opacity:0}} animate={{scale:1,opacity:1}}
          transition={{type:"spring",stiffness:320}}
          style={{textAlign:"center",borderRadius:10,padding:"0.6rem",
            border:`2px solid ${col}`,background:dark?`${col}18`:`${col}0a`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",color:col}}>f({x})</div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.8rem",color:col,fontWeight:800}}>
            {Math.round(result*100)/100}
          </div>
        </motion.div>
      </div>

      {/* The slide's real subject is the size of the break at x=0, so the two
          one-sided values and the distance between them sit under the graph
          in the colours of their own branches, permanently. Without them the
          graph shows two curves and the MCQ later asserts a jump in prose,
          with nothing on screen to point at. */}
      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:"0.5rem",marginBottom:"0.8rem"}}>
        {[
          {k:"l", c:pal.warm,  lab:"approaching 0 from the left", v:"2", live:isLeft},
          {k:"g", c:"#A32D2D", lab:"the break at x=0",            v:"2", live:false},
          {k:"r", c:pal.sage,  lab:"f(0) itself",                 v:"0", live:!isLeft},
        ].map(({k,c,lab,v,live})=>(
          <div key={k} style={{borderRadius:12,padding:"0.55rem 0.4rem",textAlign:"center",
            border:`2px solid ${c}`,background:live?(dark?`${c}30`:`${c}1c`):(dark?`${c}12`:`${c}08`),
            boxShadow:live?`0 0 0 3px ${c}33`:"none",transition:"background 0.2s,box-shadow 0.2s"}}>
            {/* The label is what tells the reader WHICH of the three
                quantities the number under it is, so it carries the concept
                and not a caption, and it is sized for that rather than for a
                caption. */}
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.02rem",color:pal.ink2,lineHeight:1.35}}>{lab}</div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.7rem",fontWeight:800,color:c,lineHeight:1.2}}>{v}</div>
          </div>
        ))}
      </div>

      <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{display:"block",maxWidth:330,margin:"0 auto"}}>
        {/* The size of the jump at the seam is a number (2, not "some gap"),
            and a numbered frame is what turns it into one. The y ticks are
            told the separate y scale so they never print a lie. The sand
            dashed line below stays: it is the seam marker, not an axis, and
            it happens to sit over x=0. */}
        <Axes ox={cx} oy={cy} W={W} H={H} sx={sc} sy={ySc} dark={dark}/>
        <line x1={cx} y1={0} x2={cx} y2={H} stroke={pal.sand} strokeWidth={1.5} strokeDasharray="4,3" opacity={0.5}/>
        {lPts.length>1&&<polyline points={lPts.join(" ")} fill="none" stroke={pal.warm} strokeWidth={2.5} strokeLinecap="round"/>}
        {rPts.length>1&&<polyline points={rPts.join(" ")} fill="none" stroke={pal.sage} strokeWidth={2.5} strokeLinecap="round"/>}
        <circle cx={cx} cy={cy-2*ySc} r={4} fill={dark?"#1a1510":"#faf7f2"} stroke={pal.warm} strokeWidth={1.5}/>
        <circle cx={cx} cy={cy} r={4} fill={pal.sage} stroke={pal.sage} strokeWidth={1}/>
        {csx>0&&csx<W&&csy>0&&csy<H&&
          <motion.circle key={x} cx={csx} cy={csy} r={6} fill={col} stroke="#fff" strokeWidth={2}
            initial={{scale:0.6}} animate={{scale:1}} transition={{type:"spring",stiffness:400}}/>}
      </svg>
    </div>

    {crossCount>=1&&(
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}>
        <ScrollTo deps={[crossCount]}/>
        {/* Feeling the jump and being asked to name it gives the reader no
            criterion, so the answer is available only by recognising the
            word. Continuity at a point is one equation, and writing it as one
            equation is what makes it a test that can be run rather than a
            shape that has to be recognised. It also says where to look, which
            is the part that saves real work: the interior of each piece is
            never where a piecewise function breaks. */}
        {/* The sentence that makes the formula obvious leads, and the symbols
            follow as its shorthand. Leading with the three-quantity formula
            puts the definition's own shape first and buries that sentence at
            the end of the paragraph under it. */}
        <KeyIdea dark={dark} col={pal.sand} kicker="The test, in one line"
          reach={<>Every piecewise function, every absolute value, every function defined by cases. Check the seams and nothing else; the pieces themselves are continuous wherever their own formula is.</>}>
          Where the function is <span style={{color:pal.sandT}}>heading</span> and where it actually{" "}
          <span style={{color:pal.sandT}}>is</span> have to be the same place. That is continuity,
          all of it. The rest is that one sentence written in symbols:
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.85rem",fontWeight:800,
            color:pal.sandT,lineHeight:1.35,letterSpacing:"-0.01em",margin:"0.5rem 0"}}>
            left limit = right limit = f(a)
          </div>
          <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.7,fontWeight:400}}>
            Three quantities, one claim: all three are the same number. Written that way it already
            demands that each of them exists, so there is nothing extra to remember and no list of
            conditions to keep straight.
          </div>
          <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(178px,1fr))",
            gap:"0.5rem",marginTop:"0.85rem"}}>
            {[
              {c:pal.warm, head:"Left limit", v:"2", body:"what x+2 heads for as x→0⁻"},
              {c:pal.sage, head:"Right limit", v:"0", body:"what x² heads for as x→0⁺"},
              {c:"#A32D2D", head:"f(0) itself", v:"0", body:"the x≥0 piece owns the seam"},
            ].map(({c,head,v,body})=>(
              <div key={head} style={{borderRadius:12,padding:"0.66rem 0.8rem",textAlign:"center",
                border:`2px solid ${c}`,background:dark?`${c}14`:`${c}09`}}>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.86rem",fontWeight:800,
                  letterSpacing:"0.06em",textTransform:"uppercase",color:c}}>{head}</div>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.75rem",fontWeight:800,
                  color:c,lineHeight:1.2}}>{v}</div>
                <div style={{fontSize:"1.08rem",color:pal.ink2,lineHeight:1.45}}>{body}</div>
              </div>
            ))}
          </div>
        </KeyIdea>

        {/* The topic label names this question rather than the whole slide,
            and the prompt asks for the verdict and the reason for it. Handing
            over both one-sided values before asking leaves nothing to decide,
            and they are already on the cards above and in the live
            readouts. */}
        <Arena dark={dark} col={pal.sand}>
        {/* `work`: the criterion is stated one card up and this is the first
            place it gets applied to anything. */}
        <CoachBridge dark={dark} bridge={s7Bridge} answered={ans!==null}/>
        <ChallengeHead dark={dark} accent={pal.sand} topic="Running the test" flavour="work"/>
        <QCard dark={dark} col={pal.sand} answered={ans!==null} coachTip="Having a value at the seam and being continuous there are separate claims. One piece owns x = 0 and supplies a value, which settles nothing on its own.">
          You have dragged x right across the join.
          Apply the test at{" "}
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.5rem",fontWeight:800,color:pal.sandT}}>x = 0</span>:{" "}
          <b style={{color:pal.sandT}}>what is this function?</b>
        </QCard>
        <HintButton dark={dark} accent={pal.sand} hint={[
          <>Write the three cards above out as three numbers: the limit from the left, the limit from the right, and <strong>f(0)</strong> itself.</>,
          <>Continuity needs all three to agree. Check which of them is out on its own, and check whether f(0) exists at all, because that distinguishes two of the options.</>,
        ]}/>
        <PickRail dark={dark} label={ans===null?"Pick one of 4":ok?"Solved":"Try another"}/>
        <OptGrid>{["Continuous, no gap","Discontinuous, it jumps at x=0","Defined only on the left","Undefined at x=0"].map((opt,i)=>{
          const sel=ans===i,right=i===1
          return <OptBtn key={i} dark={dark} i={i}
            mark={sel?(right?"correct":"wrong"):null}
            dim={ans!==null&&!sel&&!ok}
            shake={sel&&!right}
            disabled={ok}
            onClick={()=>{if(ok)return
              tally.mark("mcq", right)
              if(right){setAns(i);playSound("correct");setReaction(randomVariant(FN_CORRECT_LINES,mcqCorrectRef))}
              else{playSound("wrong");setAns(i);setReaction(randomVariant(FN_WRONG_LINES,mcqWrongRef));later(()=>setAns(null),900)}}}>
            {opt}
          </OptBtn>
        })}</OptGrid>
        {ans!==null&&<motion.div initial={{opacity:0,y:ok?-4:4}} animate={{opacity:1,y:0}}
          style={{marginTop:"1rem",padding:"1.05rem 1.2rem",borderRadius:14,
            background:ok?"rgba(45,90,78,0.12)":"rgba(163,45,45,0.1)",
            border:`2px solid ${ok?pal.sage:"#A32D2D"}`,
            display:"flex",flexDirection:"column",gap:"0.7rem",
            boxShadow:ok?"0 6px 22px rgba(45,90,78,0.18)":"0 6px 22px rgba(163,45,45,0.15)"}}>
          <ScrollTo deps={[ans]}/>
          <Coach mood={ok?"correct":"wrong"} message={reaction||(ok?"Correct!":"Not quite")} size={50} showBubble={true} autoSpeak dark={dark}/>
          <Takeaway dark={dark}>
            A hole can be plugged by redefining one point. A jump cannot be plugged at all,
            because the two sides disagree before f(a) is even consulted.
          </Takeaway>
          <Reasoning dark={dark}>
            {ok?<>
              <ExSteps dark={dark} accent={pal.sand} steps={[
                <>Left limit <strong style={{color:pal.warmT}}>2</strong>, right limit <strong style={{color:pal.sageT}}>0</strong>: the three numbers the test compares are not all equal.</>,
                <>So the graph tears open by a height of <strong style={{color:"#A32D2D"}}>2</strong>, which is a jump discontinuity.</>,
              ]}/>
              <ExNote dark={dark} accent={pal.warm} label="The one kind you cannot repair">
                No choice of f(0) could ever close a gap between two different limits. There is no single value that is simultaneously 2 and 0.
              </ExNote>
            </>
               :<>Slide slowly from −0.5 up to 0 and watch: the value approaches <strong>2</strong>. Then from 0 onward, f(0) = <strong>0</strong>. Those two do not connect.</>}
          </Reasoning>
        </motion.div>}
        </Arena>
        {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
          <SlideVerdict dark={dark}/>
          <LevelBadge dark={dark} label="Jump discontinuity"/>
          <Next dark={dark} onClick={next}/>
        </motion.div>}
      </motion.div>
    )}

  </>
}


function Fn_S8({next, dark, onGoToPractice}) {
  const tally = useSlideTallies()
  const pal = P(dark)
  const [step, setStep] = useState(0) // 0: build the composition pipeline, 1: build + prove its inverse, 2: generalize + final check
  const [startVal, setStartVal] = useState(null)
  const [ran, setRan] = useState(false)
  const [ans, setAns] = useState(null)
  const ok = ans === 0
  const done = ans !== null && ok
  // Every question on this slide aliases ONE shared anti-repeat pair, so two
  // adjacent questions cannot land on the same reaction line. A pair per
  // question only ever stops one question repeating itself, never two
  // siblings colliding by chance.
  const [reaction, setReaction] = useState("")
  const mcqCorrectRef = useRef(-1)
  const mcqWrongRef = useRef(-1)
  const fwdCorrectRef = mcqCorrectRef
  const fwdWrongRef = mcqWrongRef
  const invCorrectRef = mcqCorrectRef
  const invWrongRef = mcqWrongRef
  const later = useTimers()
  // The hand-over from the circuit just run to the one question that asks
  // whether it closed by luck or by structure.
  const s8Bridge = "You built the forward machine, built its undo, and sent your own numbers round the loop. Now say whether it closed because of those numbers or because of how the machines were made."

  const fogVal = v => 2*v + 7      // (f∘g)(v), f(x)=2x+1, g(x)=x+3
  const fogInv = v => (v - 7) / 2
  const mid = startVal!==null ? fogVal(startVal) : null
  const back = mid!==null ? fogInv(mid) : null

  // ── The composition broken into its three atomic moves. Built
  // forward, the machine is [g's move, f's first move, f's second move]. Its
  // inverse is discovered, not told, by trying to run the undo-moves in some
  // order and watching whether the number actually gets home. ──
  const FWD_OPS = [
    {id:"g",  label:"+ 3",   fn:v=>v+3},
    {id:"f1", label:"× 2",   fn:v=>v*2},
    {id:"f2", label:"+ 1",   fn:v=>v+1},
  ]
  const INV_OPS = [
    {id:"u2", label:"− 1", fn:v=>v-1},
    {id:"u1", label:"÷ 2", fn:v=>v/2},
    {id:"ug", label:"− 3", fn:v=>v-3},
  ]
  function seqApply(ids, ops, v) {
    return ids.reduce((acc,id)=>{ const op=ops.find(o=>o.id===id); return op ? op.fn(acc) : acc }, v)
  }
  const [fwdPoolOrder] = useState(()=>{
    const ids=FWD_OPS.map(o=>o.id)
    for(let i=ids.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[ids[i],ids[j]]=[ids[j],ids[i]]}
    return ids
  })
  const [invPoolOrder] = useState(()=>{
    const ids=INV_OPS.map(o=>o.id)
    for(let i=ids.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[ids[i],ids[j]]=[ids[j],ids[i]]}
    return ids
  })

  const [fwdSeq, setFwdSeq] = useState([])
  const [fwdTestX, setFwdTestX] = useState(2)
  const [fwdResult, setFwdResult] = useState(null) // null | "correct" | "wrong"
  const [fwdWrong, setFwdWrong] = useState(null)
  const [fwdReaction, setFwdReaction] = useState("")

  function toggleFwd(id) {
    if (fwdResult==="correct") return
    setFwdSeq(seq => seq.includes(id) ? seq.filter(x=>x!==id) : (seq.length<3 ? [...seq,id] : seq))
  }

  useEffect(()=>{
    if (fwdSeq.length<3) { setFwdResult(null); setFwdWrong(null); return }
    const checkXs=[2,5]
    const allGood = checkXs.every(xv => seqApply(fwdSeq,FWD_OPS,xv) === fogVal(xv))
    tally.mark("forward", allGood)
    if (allGood) {
      setFwdResult("correct")
      setFwdReaction(randomVariant(FN_CORRECT_LINES, fwdCorrectRef))
      playSound("discover")
    } else {
      setFwdResult("wrong")
      setFwdReaction(randomVariant(FN_WRONG_LINES, fwdWrongRef))
      playSound("wrong")
      const xv=2
      setFwdWrong({x:xv, got:seqApply(fwdSeq,FWD_OPS,xv), want:fogVal(xv)})
      const t=setTimeout(()=>{ setFwdSeq([]); setFwdResult(null); setFwdWrong(null) }, 1100)
      return ()=>clearTimeout(t)
    }
  }, [fwdSeq])

  const [invSeq, setInvSeq] = useState([])
  const [invResult, setInvResult] = useState(null)
  const [invWrong, setInvWrong] = useState(null)
  const [invReaction, setInvReaction] = useState("")

  function toggleInv(id) {
    if (invResult==="correct" || startVal===null) return
    setInvSeq(seq => seq.includes(id) ? seq.filter(x=>x!==id) : (seq.length<3 ? [...seq,id] : seq))
  }

  useEffect(()=>{
    if (startVal===null || invSeq.length<3) { setInvResult(null); setInvWrong(null); return }
    const otherStart = startVal+2
    const back1 = seqApply(invSeq, INV_OPS, mid)
    const back2 = seqApply(invSeq, INV_OPS, fogVal(otherStart))
    tally.mark("undo", back1===startVal && back2===otherStart)
    if (back1===startVal && back2===otherStart) {
      setInvResult("correct")
      setInvReaction(randomVariant(FN_CORRECT_LINES, invCorrectRef))
      playSound("discover")
    } else {
      setInvResult("wrong")
      setInvReaction(randomVariant(FN_WRONG_LINES, invWrongRef))
      playSound("wrong")
      setInvWrong({got:back1, want:startVal})
      const t=setTimeout(()=>{ setInvSeq([]); setInvResult(null); setInvWrong(null) }, 1100)
      return ()=>clearTimeout(t)
    }
  }, [invSeq, startVal])

  function advance() {
    playSound("tick")
    coachSay("idle", step===0
      ? "That's the whole composition. Now build its opposite."
      : "That's the undo, in the only order that works. Now see if it survives numbers you didn't build it on.")
    setStep(s=>s+1)
  }

  function runCircuit() {
    if (startVal===null) return
    setRan(true)
    playSound("discover")
    coachSay("correct", `${startVal} makes the whole round trip and lands back on itself.`)
  }

  function ChipRow({ops, order, seq, onToggle, disabled, col}) {
    return (
      <div style={{display:"flex",gap:"0.5rem",flexWrap:"wrap",justifyContent:"center",marginBottom:"0.9rem"}}>
        {order.map(id=>{
          const o = ops.find(x=>x.id===id)
          const placed = seq.includes(id)
          return (
            <motion.button key={id} whileHover={!disabled&&!placed?{y:-2,scale:1.05}:{}} whileTap={!disabled?{scale:0.93}:{}}
              onClick={()=>onToggle(id)}
              style={{padding:"0.6rem 1.05rem",borderRadius:11,cursor:disabled?"default":"pointer",
                border:`1.5px solid ${placed?col:pal.bdr}`,
                background:placed?(dark?`${col}20`:`${col}10`):dark?"rgba(255,255,255,0.05)":"rgba(0,0,0,0.03)",
                opacity:placed?0.4:1,
                fontFamily:"'Fraunces',serif",fontSize:"1.1rem",fontWeight:700,
                color:placed?col:pal.ink,transition:"opacity 0.2s"}}>
              {o.label}
            </motion.button>
          )
        })}
      </div>
    )
  }

  function Pipeline({ops, seq, start, col}) {
    let running = start
    return (
      <div style={{display:"flex",alignItems:"center",gap:"0.3rem",flexWrap:"wrap",justifyContent:"center",
        padding:"0.9rem 0.7rem",background:dark?"#1a1510":"#faf7f2",borderRadius:14,
        border:`1.5px solid ${pal.bdr}`,marginBottom:"0.9rem"}}>
        <motion.div key={`start-${start}`} initial={{scale:0.75,opacity:0}} animate={{scale:1,opacity:1}}
          style={{padding:"0.5rem 0.8rem",borderRadius:10,background:pal.bg2,border:`1.5px solid ${pal.bdr}`,
            fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,fontWeight:700}}>
          {start}
        </motion.div>
        {[0,1,2].map(i=>{
          const id = seq[i]
          const op = id ? ops.find(o=>o.id===id) : null
          if (op && running!==null) running = op.fn(running)
          return (
            <div key={i} style={{display:"flex",alignItems:"center",gap:"0.3rem"}}>
              <span style={{color:pal.ink2,fontSize:"1rem"}}>→</span>
              <motion.div animate={{opacity:op?1:0.35}}
                style={{padding:"0.45rem 0.65rem",borderRadius:9,
                  border:`1.5px dashed ${op?col:pal.bdr}`,
                  background:op?(dark?`${col}1c`:`${col}0d`):"transparent",
                  fontFamily:"'DM Mono',monospace",fontSize:"0.98rem",fontWeight:700,
                  color:op?col:pal.ink2,minWidth:42,textAlign:"center"}}>
                {op?op.label:"?"}
              </motion.div>
              <span style={{color:pal.ink2,fontSize:"1rem"}}>=</span>
              <motion.div key={`${i}-${op?running:"x"}`} initial={{scale:0.7,opacity:0}} animate={{scale:1,opacity:1}}
                style={{padding:"0.45rem 0.65rem",borderRadius:9,
                  background:op?(dark?`${col}22`:`${col}12`):pal.bg2,
                  border:`1.5px solid ${op?col:pal.bdr}`,
                  fontFamily:"'Fraunces',serif",fontSize:"1rem",fontWeight:700,
                  color:op?col:pal.ink2,minWidth:38,textAlign:"center"}}>
                {op&&running!==null?running:"?"}
              </motion.div>
            </div>
          )
        })}
      </div>
    )
  }

  return <>
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:"Compose it, invert it, and see if you land back where you started." },
    ]}/>

    <motion.div initial={{opacity:0,y:-6}} animate={{opacity:1,y:0}} transition={{duration:0.4}}>
      <SectionTitle dark={dark} eyebrow="Putting It Together" accent={pal.sand}>Build the composition. Then build the machine that undoes it.</SectionTitle>
    </motion.div>

    <motion.div initial={{opacity:0,x:-16}} animate={{opacity:1,x:0}} transition={{delay:0.2,duration:0.5}}
      style={{borderLeft:`4px solid ${pal.sand}`,background:dark?"rgba(168,137,62,0.1)":"rgba(168,137,62,0.06)",
        borderRadius:"0 14px 14px 0",padding:"1rem 1.25rem",marginBottom:"1.1rem",
        boxShadow:dark?"0 2px 12px rgba(0,0,0,0.2)":"0 2px 12px rgba(0,0,0,0.045)"}}>
      {/* The two functions are the hero, and the "tap the three moves in the
          right order" stage direction is a pill sitting on the tray of moves
          it refers to. */}
      <div style={{textAlign:"center",fontFamily:"'Fraunces',serif",fontSize:"2.1rem",
        fontWeight:700,letterSpacing:"-0.02em",lineHeight:1.35,color:pal.ink,marginBottom:"0.45rem"}}>
        <span style={{color:pal.warmT}}>f(x) = 2x+1</span>
        <span style={{color:pal.ink2,fontSize:"1.4rem"}}>{"  ·  "}</span>
        <span style={{color:pal.sageT}}>g(x) = x+3</span>
      </div>
      <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.8,textAlign:"center"}}>
        Composing them chains two machines into one.
      </div>
    </motion.div>

    {/* No instruction pill above the progress dots. Each of the two step
        cards below carries its own ("Tap in running order", "Tap the undo
        order"), attached to the tray it refers to, and one here would still
        read "Order the moves" at steps 1 and 2, where ordering the forward
        moves is already done. */}

    {/* Progress dots */}
    <div style={{display:"flex",gap:"0.3rem",margin:"0.7rem 0"}}>
      {[0,1,2].map(i=>(
        <div key={i} style={{height:4,flex:1,borderRadius:2,
          background:i<step?pal.warm:i===step?pal.sand:pal.bdr,transition:"background 0.3s"}}/>
      ))}
    </div>

    {/* STEP 0: build the composition by tapping moves into order, with the
        tracer confirming live */}
    {step===0 && (
      <motion.div initial={{opacity:0,x:12}} animate={{opacity:1,x:0}}
        style={{background:pal.bg2,border:`2px solid ${pal.warm}`,borderRadius:14,
          padding:"1.1rem 1.2rem",marginBottom:"0.9rem"}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",color:pal.warmT,
          fontWeight:800,textTransform:"uppercase",letterSpacing:"0.1em",marginBottom:"0.6rem"}}>
          Build (f∘g)(x)
        </div>

        <div style={{display:"flex",alignItems:"center",gap:"0.8rem",marginBottom:"0.8rem"}}>
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.02rem",fontWeight:700,color:pal.ink}}>test x =</span>
          <div style={{flex:1}}>
            <DragSlider dark={dark} value={fwdTestX} min={-2} max={4} step={1} color={pal.warm}
              onChange={v=>setFwdTestX(v)}/>
          </div>
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.8rem",fontWeight:800,color:pal.warmT,minWidth:30,textAlign:"right"}}>{fwdTestX}</span>
        </div>

        <Pipeline ops={FWD_OPS} seq={fwdSeq} start={fwdTestX} col={pal.warm}/>

        {/* What ordering the moves settles. The stage direction that would
            sit here is a pill with a motion cue instead, which also keeps
            this block above the 1.15rem body floor. */}
        <PlayContract dark={dark} col={pal.warm}
          change={<>the order the three moves run in</>}
          watch={<>the tracer, which recomputes at every stage</>}
          proves={<>only one order reproduces (f∘g), so composition is not a set of moves but a sequence</>}/>
        <ActionPill dark={dark} col={pal.warm} icon="▸" axis="x">Tap in running order</ActionPill>
        <ChipRow ops={FWD_OPS} order={fwdPoolOrder} seq={fwdSeq} onToggle={toggleFwd}
          disabled={fwdResult==="correct"} col={pal.warm}/>

        {fwdResult==="wrong" && fwdWrong && (
          <motion.div initial={{opacity:0,y:4}} animate={{opacity:1,y:0}}
            style={{padding:"0.7rem 0.9rem",borderRadius:10,marginBottom:"0.6rem",
              background:"rgba(163,45,45,0.1)",border:"2px solid #A32D2D"}}>
            <div style={{marginBottom:"0.6rem"}}><Coach mood="wrong" message={fwdReaction} size={50} showBubble={true} autoSpeak dark={dark}/></div>
            <div style={{fontSize:"1.15rem",color:pal.ink,lineHeight:1.65}}>
              At x={fwdWrong.x} that order gives {fwdWrong.got}, but (f∘g)({fwdWrong.x}) should be {fwdWrong.want}.
              Order matters here, so the tray resets.
            </div>
          </motion.div>
        )}

        {fwdResult==="correct" && (
          <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
            style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.9rem",
              background:dark?"rgba(200,96,42,0.14)":"rgba(200,96,42,0.08)",border:`2px solid ${pal.warm}`}}>
            <div style={{marginBottom:"0.6rem"}}><Coach mood="correct" message={fwdReaction} size={50} showBubble={true} autoSpeak dark={dark}/></div>
            {/* The payoff of step 0, the sentence that says what the order
                the learner just found actually built, so it is set above the
                reading baseline and not under it. */}
            <div style={{fontSize:"1.18rem",color:pal.ink,lineHeight:1.75}}>
              <strong style={{color:pal.warmT}}>(f∘g)(x) = 2x + 7.</strong> g runs first, since it is the
              one directly touching x, then f's own two moves run on whatever g handed back.
            </div>
          </motion.div>
        )}

        {fwdResult==="correct" && (
          <motion.button initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
            whileHover={{y:-2}} whileTap={{scale:0.97}} onClick={advance}
            style={{padding:"0.6rem 1.3rem",background:pal.warm,border:"none",
              borderRadius:9,color:"#fff",fontSize:"0.98rem",fontWeight:700,cursor:"pointer"}}>
            Now build the machine that undoes it →
          </motion.button>
        )}
      </motion.div>
    )}

    {step>=1 && (
      <motion.div initial={{opacity:0,x:-8}} animate={{opacity:1,x:0}}
        style={{display:"flex",gap:"0.5rem",marginBottom:"0.6rem",padding:"0.6rem 0.9rem",
          borderRadius:10,background:dark?"rgba(200,96,42,0.1)":"rgba(200,96,42,0.06)",
          border:`1.5px solid ${pal.warm}44`}}>
        <span style={{color:pal.warmT,fontWeight:700,flexShrink:0}}>✓</span>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.08rem",fontWeight:700,color:pal.ink}}>
          (f∘g)(x) = 2x + 7, with g first, then f's two moves.
        </div>
      </motion.div>
    )}

    {/* STEP 1: build the inverse pipeline; the reversed order is discovered
        by failing forward-order attempts */}
    {step===1 && (
      <motion.div initial={{opacity:0,x:12}} animate={{opacity:1,x:0}}
        style={{background:pal.bg2,border:`2px solid ${pal.sage}`,borderRadius:14,
          padding:"1.1rem 1.2rem",marginBottom:"0.9rem"}}>
        <ScrollTo deps={[step]}/>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",color:pal.sageT,
          fontWeight:800,textTransform:"uppercase",letterSpacing:"0.1em",marginBottom:"0.5rem"}}>
          Build (f∘g)⁻¹(x)
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontStyle:"italic",fontSize:"1.2rem",
          color:pal.ink,lineHeight:1.6,marginBottom:"0.9rem"}}>
          Socks on, then shoes. Taking them off again: same order, or the other way around?
        </div>

        {startVal===null ? (
          <>
            <div style={{fontSize:"1.05rem",color:pal.ink,fontWeight:700,marginBottom:"0.6rem"}}>
              Pick a number to send through the machine you just built:
            </div>
            <div style={{display:"flex",gap:"0.5rem",flexWrap:"wrap"}}>
              {[3,5,-2,8].map(v=>(
                <motion.button key={v} whileTap={{scale:0.92}} whileHover={{y:-2}}
                  onClick={()=>{setStartVal(v);playSound("tick")}}
                  style={{padding:"0.6rem 1.1rem",borderRadius:10,border:`1.5px solid ${pal.bdr}`,
                    background:dark?"rgba(255,255,255,0.05)":"rgba(0,0,0,0.03)",
                    fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.ink,
                    cursor:"pointer",fontWeight:600}}>
                  {v}
                </motion.button>
              ))}
            </div>
          </>
        ) : (
          <>
            <div style={{textAlign:"center",fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
              color:pal.ink,lineHeight:1.6,marginBottom:"0.5rem"}}>
              <b style={{color:pal.warmT,fontFamily:"'DM Mono',monospace"}}>{startVal}</b> goes in,
              (f∘g) runs, and it lands on{" "}
              <b style={{color:pal.warmT,fontFamily:"'DM Mono',monospace"}}>{mid}</b>. Now bring it back.
            </div>
            <Pipeline ops={INV_OPS} seq={invSeq} start={mid} col={pal.sage}/>
            <ActionPill dark={dark} col={pal.sage} icon="↺" axis="x">Tap the undo order</ActionPill>
            <ChipRow ops={INV_OPS} order={invPoolOrder} seq={invSeq} onToggle={toggleInv}
              disabled={invResult==="correct"} col={pal.sage}/>

            {invResult==="wrong" && invWrong && (
              <motion.div initial={{opacity:0,y:4}} animate={{opacity:1,y:0}}
                style={{padding:"0.7rem 0.9rem",borderRadius:10,marginBottom:"0.6rem",
                  background:"rgba(163,45,45,0.1)",border:"2px solid #A32D2D"}}>
                <div style={{marginBottom:"0.6rem"}}><Coach mood="wrong" message={invReaction} size={50} showBubble={true} autoSpeak dark={dark}/></div>
                <div style={{fontSize:"1.15rem",color:pal.ink,lineHeight:1.65}}>
                  Starting from {mid}, that order lands on {invWrong.got}, not back at {startVal}.
                  Try flipping the order.
                </div>
              </motion.div>
            )}

            {invResult==="correct" && (
              <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
                style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.9rem",
                  background:dark?"rgba(45,90,78,0.14)":"rgba(45,90,78,0.08)",border:`2px solid ${pal.sage}`}}>
                <div style={{marginBottom:"0.6rem"}}><Coach mood="correct" message={invReaction} size={50} showBubble={true} autoSpeak dark={dark}/></div>
                <div style={{fontSize:"1.08rem",color:pal.ink,lineHeight:1.75}}>
                  <strong style={{color:pal.sageT}}>(f∘g)⁻¹(x) = (x − 7) / 2.</strong> The order you needed
                  is the forward pipeline run backwards, with every move flipped: undo +1 first (the
                  last thing (f∘g) did), then undo ×2, then undo +3. That is why the shoes come off before the socks.
                </div>
              </motion.div>
            )}

            {invResult==="correct" && (
              <motion.button initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
                whileHover={{y:-2}} whileTap={{scale:0.97}} onClick={advance}
                style={{padding:"0.6rem 1.3rem",background:pal.sage,border:"none",
                  borderRadius:9,color:"#fff",fontSize:"0.98rem",fontWeight:700,cursor:"pointer"}}>
                Now prove it holds for any number →
              </motion.button>
            )}
          </>
        )}
      </motion.div>
    )}

    {step>=2 && (
      <motion.div initial={{opacity:0,x:-8}} animate={{opacity:1,x:0}}
        style={{display:"flex",gap:"0.5rem",marginBottom:"0.9rem",padding:"0.6rem 0.9rem",
          borderRadius:10,background:dark?"rgba(45,90,78,0.12)":"rgba(45,90,78,0.07)",
          border:`1.5px solid ${pal.sage}44`}}>
        <span style={{color:pal.sageT,fontWeight:700,flexShrink:0}}>✓</span>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.08rem",fontWeight:700,color:pal.ink}}>
          (f∘g)⁻¹(x) = (x − 7) / 2, so undo +1, then undo ×2, then undo +3.
        </div>
      </motion.div>
    )}

    {/* The identity this whole slide acts out, written down. Physically
        reversing a pipeline and being told "that is why the shoes come off
        before the socks" transfers nothing to a composition the reader has
        not personally dragged. The identity is short, it is exactly the
        content of what they just did, and it closes the circle back to the
        composition slide: the order reverses here for the same reason f∘g ≠
        g∘f there. */}
    {step>=2 && (
      <KeyIdea dark={dark} col={pal.sage} kicker="The identity you just built by hand"
        reach={<>Undoing anything with more than one step: solving an equation, reversing a chain of unit conversions, decoding something that was encoded in stages.</>}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"2rem",fontWeight:800,
          color:pal.sageT,lineHeight:1.35,letterSpacing:"-0.01em",marginBottom:"0.5rem"}}>
          (f∘g)⁻¹ = g⁻¹ ∘ f⁻¹
        </div>
        <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.7,fontWeight:400}}>
          Look at the order on the right: f and g have <b style={{color:pal.sageT}}>swapped
          places</b>. Undo the last thing that happened first, and work backwards to the first
          thing. That is the socks and shoes rule written in symbols, and it is the same
          order-sensitivity that made f∘g ≠ g∘f two slides ago.
        </div>
        <div style={{fontSize:"1.16rem",color:pal.ink2,lineHeight:1.7,
          fontWeight:400,marginTop:"0.6rem"}}>
          Here g added 3, then f doubled and added 1, so the inverse subtracts 1, halves, and only
          then subtracts 3. Reverse the pipeline, flip every move, and the number comes home.
        </div>
      </KeyIdea>
    )}

    {/* STEP 2: interactive proof. Pick any number, watch the circuit close,
        then one real check */}
    {step===2 && (
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}>
        <ScrollTo deps={[step]}/>
        <div style={{fontSize:"1.12rem",color:pal.ink,fontWeight:700,marginBottom:"0.6rem"}}>
          You proved it for {startVal}. Does a different number survive the round trip too?
        </div>
        <div style={{display:"flex",gap:"0.5rem",marginBottom:"0.9rem",flexWrap:"wrap"}}>
          {[3,5,-2,8].map(v=>(
            <motion.button key={v} whileTap={{scale:0.92}} whileHover={{y:-2}}
              onClick={()=>{setStartVal(v);setRan(false);playSound("tick")}}
              style={{padding:"0.6rem 1.1rem",borderRadius:10,border:`1.5px solid ${startVal===v?pal.sand:pal.bdr}`,
                background:startVal===v?(dark?`${pal.sand}22`:`${pal.sand}12`):dark?"rgba(255,255,255,0.05)":"rgba(0,0,0,0.03)",
                fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:startVal===v?pal.sandT:pal.ink,
                cursor:"pointer",fontWeight:startVal===v?700:400}}>
              {v}
            </motion.button>
          ))}
        </div>

        {/* Circuit visual, driven by the number the reader picked */}
        <div style={{display:"flex",alignItems:"center",gap:"0.5rem",justifyContent:"center",
          flexWrap:"wrap",padding:"0.9rem 1rem",marginBottom:"1rem",
          background:dark?"#1a1510":"#faf7f2",borderRadius:16,border:`1.5px solid ${pal.bdr}`,
          boxShadow:dark?"0 3px 14px rgba(0,0,0,0.22)":"0 3px 14px rgba(0,0,0,0.05)"}}>
          {[
            {label:startVal??"?",  col:pal.ink,  lit:startVal!==null},
            {label:"→f∘g→",        col:pal.warm, lit:startVal!==null},
            {label:ran?mid:"?",    col:pal.warm, lit:ran},
            // `back` is computed with fogInv and the whole slide is about the
            // inverse of the COMPOSITION rather than of f alone, so the arrow
            // is labelled (f∘g)⁻¹. An "f⁻¹" label contradicts the number
            // beside it and undercuts the identity stated two cards below.
            {label:"→(f∘g)⁻¹→",    col:pal.sage, lit:ran},
            {label:ran?back:"?",   col:pal.sage, lit:ran},
          ].map(({label,col,lit},i)=>(
            <motion.span key={i} animate={{opacity:lit?1:0.25}}
              style={{fontFamily:i%2===0?"'Fraunces',serif":"'DM Mono',monospace",
                fontSize:i%2===0?"1.4rem":"0.85rem",
                color:lit?col:pal.bdr,fontWeight:lit&&i%2===0?700:400}}>
              {label}
            </motion.span>
          ))}
        </div>

        {startVal!==null && !ran && (
          <motion.button whileHover={{y:-2}} whileTap={{scale:0.96}} onClick={runCircuit}
            style={{display:"block",margin:"0 auto 0.9rem",padding:"0.65rem 1.6rem",background:pal.sand,
              border:"none",borderRadius:10,color:"#fff",fontSize:"0.98rem",fontWeight:700,cursor:"pointer"}}>
            Run it →
          </motion.button>
        )}

        {ran && (
          <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
            style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"1rem",
              background:dark?"rgba(45,90,78,0.12)":"rgba(45,90,78,0.07)",
              border:`2px solid ${pal.sage}`}}>
            <div style={{fontSize:"1.12rem",color:pal.ink,lineHeight:1.8}}>
              (f∘g)({startVal}) = {mid}. Then (f∘g)⁻¹({mid}) = {back}
              {back===startVal ? ", right back where it started." : "."}
              {" "}Try a different number above: it always lands back on itself, because the
              inverse was built, step by step, specifically to reverse everything (f∘g) does.
            </div>
          </motion.div>
        )}

        {ran && (
          <>
            {/* The label names the subject, the prompt marks the composed
                expression, and Pi points at what the reader just watched
                rather than announcing a test. */}
            <Arena dark={dark} col={pal.warm}>
            {/* `last`: the closing question of the closing slide, and the
                module's final challenge before Practice. */}
            <CoachBridge dark={dark} bridge={s8Bridge} answered={ans!==null}/>
            <ChallengeHead dark={dark} accent={pal.warm} topic="The round trip" flavour="last"/>
            {/* The tip names the decision. Saying the inverse is built to
                undo the composed pair rules out one option and points at
                another before the options have been read, and a reverse-order
                clause after it answers a question this one does not ask. */}
            <QCard dark={dark} col={pal.warm} answered={ans!==null} coachTip="This is not about these two particular machines. It is about whether an inverse undoes a single step or a whole journey.">
              Whichever number you had picked, the circuit closed.
              <br/>
              So{" "}
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.5rem",fontWeight:800,color:pal.warmT}}>(f∘g)⁻¹(f∘g(x))</span>{" "}
              <b style={{color:pal.warmT}}>always equals what?</b>
            </QCard>
            <HintButton dark={dark} accent={pal.warm} hint={[
              <>Run one more number through the circuit above, one you have not tried yet, and watch what comes out.</>,
              <>Then say out loud what the outer machine was built to undo, and check whether it undoes all of it or only some of it.</>,
            ]}/>
            <PickRail dark={dark} label={ans===null?"Pick one of 4":ok?"Solved":"Try another"}/>
            <OptGrid>{["x","0","f(x)","depends on x"].map((opt,i)=>{
              const sel=ans===i,right=i===0
              return <OptBtn key={i} dark={dark} i={i}
                mark={sel?(right?"correct":"wrong"):null}
                dim={ans!==null&&!sel&&!ok}
                shake={sel&&!right}
                disabled={ok}
                onClick={()=>{if(ok)return
                  tally.mark("mcq", right)
                  if(right){setAns(i);playSound("correct");setReaction(randomVariant(FN_CORRECT_LINES,mcqCorrectRef))}
                  else{playSound("wrong");setAns(i);setReaction(randomVariant(FN_WRONG_LINES,mcqWrongRef));later(()=>setAns(null),900)}}}>
                {opt}
              </OptBtn>
            })}</OptGrid>
            {/* This MCQ carries the same inline feedback panel and
                Coach-in-box treatment as every other MCQ in the module. */}
            {ans!==null && <motion.div initial={{opacity:0,y:ok?-4:4}} animate={{opacity:1,y:0}}
              style={{marginTop:"1rem",padding:"1.05rem 1.2rem",borderRadius:14,
                background:ok?"rgba(45,90,78,0.12)":"rgba(163,45,45,0.1)",
                border:`2px solid ${ok?pal.sage:"#A32D2D"}`,
                display:"flex",flexDirection:"column",gap:"0.7rem",
                boxShadow:ok?"0 6px 22px rgba(45,90,78,0.18)":"0 6px 22px rgba(163,45,45,0.15)"}}>
              <Coach mood={ok?"correct":"wrong"} message={reaction||(ok?"Correct!":"Not quite")} size={50} showBubble={true} autoSpeak dark={dark}/>
              <Takeaway dark={dark}>
                A function and its inverse compose to the identity, in either order. That
                round trip is not a property of an inverse, it is the whole definition of one.
              </Takeaway>
              <Reasoning dark={dark}>
                {ok ? <ExFormula dark={dark} accent={pal.sage} formula="(f∘g)⁻¹(f∘g(x)) = x"
                        caption={<>Composing any function with its own inverse hands the input straight back, whichever x you started from. That round trip is the definition of an inverse, not a happy accident of these particular numbers.</>}/>
                    : <>Look back at the circuit: whatever number you sent in came out the other side <strong>unchanged</strong>.</>}
              </Reasoning>
            </motion.div>}
            </Arena>
          </>
        )}
      </motion.div>
    )}

    {done&&(
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}
        style={{background:dark?"rgba(200,96,42,0.12)":"rgba(200,96,42,0.07)",
          border:`2px solid ${pal.warm}`,borderRadius:16,padding:"1.4rem",textAlign:"center",marginTop:"0.6rem"}}>
        <ScrollTo deps={[done]}/>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.55rem",fontWeight:800,
          color:pal.ink,marginBottom:"0.5rem",letterSpacing:"-0.01em"}}>
          Function Analysis, complete.
        </div>
        <div style={{fontSize:"1.15rem",color:pal.ink2,marginBottom:"1rem",lineHeight:1.7}}>
          Definition · Composition · Families · Inverses · Transformations · Limits · Piecewise · Circuit
        </div>
        <SlideVerdict dark={dark}/>
        <LevelBadge dark={dark} label="✓ Function Analysis"/>
        <motion.button onClick={()=>onGoToPractice?.()}
          whileHover={{y:-2}} whileTap={{scale:0.97}}
          style={{marginTop:"1rem",padding:"0.85rem 2.4rem",background:pal.warm,border:"none",
            borderRadius:10,color:"#fff",fontSize:"1rem",fontWeight:700,cursor:"pointer",
            display:"block",margin:"1rem auto 0"}}>
          Go to Practice →
        </motion.button>
      </motion.div>
    )}
  </>
}


// ── A module-level intro slide built around one dominant "blueprint
// machine" schematic: an input, a process and an output, drawn like an
// engineering plate, dashed dimension lines and all.
//
// The split between the plate and the words is by medium, not by size. A
// 600-unit viewBox stretched into a container about 272px wide on a phone
// renders a 12 to 13 unit label at roughly 6 CSS px, which leaves the
// module's first screen, the one that has to say what a function is,
// unreadable on the device most of it is read on; and the type cannot simply
// be made bigger inside a 600-wide box, because labels there already collide
// and already ran off the right edge. So the SVG keeps only what is genuinely
// a drawing (three stations, two pipes, the numbered tie-points) at a viewBox
// shrunk to that content, and every word that used to hang off a leader line
// is HTML, which wraps, scales with the reader's own type size, and cannot be
// clipped by a viewBox. The leader lines survive as ①②③ badges: the tie
// between a station and its chip is carried by a number rather than by a
// hairline, which is the one form of pointing that still works when the chips
// wrap under the plate on a phone.
function Fn_S0({next, dark}) {
  const pal = P(dark)
  // The three stations, shared by the plate's badges and the chips below, so
  // a colour or a number can never drift between the two halves of the hero.
  const PARTS = [
    { n:"1", c:pal.ink2, head:"Input · the domain",
      body:<>🌡️ the °C you hand a temperature converter</> },
    { n:"2", c:pal.warm, head:"The rule · f itself",
      body:<>📱 the plan you pick, priced by one fixed rule</> },
    { n:"3", c:pal.sage, head:"Output · the range",
      body:<>🚀 the height that comes back, and its shape names the family</> },
  ]
  // SVG ids are document global, so a hardcoded arrowhead marker id breaks as
  // soon as a second plate is on screen (this slide stays mounted while the
  // reader walks the rest of the module, and another module can mount beside
  // it): both pipes resolve url(#fnArrow) to whichever marker rendered first,
  // and a dark-mode and light-mode pair then paints one plate's arrows in the
  // other's colour. useId gives each instance its own.
  const arrowId = `fnArrow-${useId().replace(/:/g,"")}`
  return <>
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:"Here is the machine we will spend the whole module taking apart." },
    ]}/>

    <motion.div initial={{opacity:0,y:-6}} animate={{opacity:1,y:0}}>
      <SectionTitle dark={dark} eyebrow="Before we touch anything" accent={pal.warm}>
        What even is a function?
      </SectionTitle>
    </motion.div>

    {/* The blueprint plate, the dominant hero visual. It draws the machine
        and nothing else; anything that has to be READ is below it. */}
    <motion.div initial={{opacity:0,scale:0.97}} animate={{opacity:1,scale:1}} transition={{delay:0.1,duration:0.4}}
      style={{position:"relative",background:pal.bg2,border:`1.5px solid ${pal.bdr}`,borderRadius:14,
        padding:"0.7rem 0.6rem 0.5rem",marginBottom:"0.7rem",
        backgroundImage:`linear-gradient(${pal.bdr}55 1px, transparent 1px), linear-gradient(90deg, ${pal.bdr}55 1px, transparent 1px)`,
        backgroundSize:"24px 24px",
        boxShadow:dark?"0 2px 18px rgba(0,0,0,0.35)":"0 2px 18px rgba(0,0,0,0.08)"}}>
      {/* 264 units wide, capped at 440px (the module's usual cap). On a phone
          the plate renders at about 1:1 with its own units, so an 11-unit
          label really is an 11px label; without the cap the same label would
          reach 29px on a desktop, which is the opposite failure. */}
      <svg viewBox="0 0 264 128" width="100%" style={{display:"block",maxWidth:440,margin:"0 auto"}}>
        {/* corner registration mark and drawing stamp: the blueprint's
            voice */}
        <path d="M12 4 v12 M4 12 h12" fill="none" stroke={pal.ink2} strokeWidth="1" opacity="0.5"/>
        <text x="258" y="13" textAnchor="end" fontFamily="'DM Mono',monospace" fontSize="9" fill={pal.ink2} opacity="0.7" letterSpacing="0.08em">FIG. 1 · f(x) MACHINE</text>

        {/* station 1: what goes in */}
        <motion.rect initial={{opacity:0}} animate={{opacity:1}} transition={{delay:0.2}}
          x="4" y="30" width="70" height="58" rx="8" fill="none" stroke={pal.ink2} strokeWidth="1.3" strokeDasharray="4,2.5"/>
        <text x="39" y="50" textAnchor="middle" fontFamily="'DM Mono',monospace" fontSize="11" fontWeight="700" fill={pal.ink2} letterSpacing="0.06em">INPUT</text>
        <text x="39" y="79" textAnchor="middle" fontFamily="'Fraunces',serif" fontSize="26" fontWeight="700" fill={pal.ink}>x</text>

        <motion.path initial={{pathLength:0}} animate={{pathLength:1}} transition={{delay:0.4,duration:0.5}}
          d="M76 59 L96 59" fill="none" stroke={pal.warm} strokeWidth="1.8" markerEnd={`url(#${arrowId})`}/>

        {/* station 2: the rule, the one solid box on the plate */}
        <motion.rect initial={{opacity:0,scale:0.9}} animate={{opacity:1,scale:1}} transition={{delay:0.55,type:"spring",stiffness:260}}
          x="100" y="18" width="64" height="82" rx="10" fill={dark?`${pal.warm}18`:`${pal.warm}12`} stroke={pal.warm} strokeWidth="1.8"/>
        <text x="132" y="44" textAnchor="middle" fontFamily="'DM Mono',monospace" fontSize="11" fontWeight="700" fill={pal.warm} letterSpacing="0.06em">RULE</text>
        <text x="132" y="86" textAnchor="middle" fontFamily="'Fraunces',serif" fontSize="34" fontWeight="800" fill={pal.warm}>f</text>

        <motion.path initial={{pathLength:0}} animate={{pathLength:1}} transition={{delay:0.75,duration:0.5}}
          d="M166 59 L186 59" fill="none" stroke={pal.warm} strokeWidth="1.8" markerEnd={`url(#${arrowId})`}/>

        {/* station 3: what comes out */}
        <motion.rect initial={{opacity:0}} animate={{opacity:1}} transition={{delay:0.95}}
          x="190" y="30" width="70" height="58" rx="8" fill="none" stroke={pal.sage} strokeWidth="1.3" strokeDasharray="4,2.5"/>
        <text x="225" y="50" textAnchor="middle" fontFamily="'DM Mono',monospace" fontSize="11" fontWeight="700" fill={pal.sage} letterSpacing="0.06em">OUTPUT</text>
        <text x="225" y="79" textAnchor="middle" fontFamily="'Fraunces',serif" fontSize="24" fontWeight="700" fill={pal.ink}>f(x)</text>

        {/* The tie-points. Each one is the stub of a leader line; the
            sentence it used to drag out into the margin of the drawing is a
            chip below now, and the number is the tie. */}
        <motion.g initial={{opacity:0}} animate={{opacity:1}} transition={{delay:1.1}}>
          <line x1="39" y1="88" x2="39" y2="105" stroke={pal.ink2} strokeWidth="1" strokeDasharray="3,3"/>
          <circle cx="39" cy="114" r="9" fill={pal.bg2} stroke={pal.ink2} strokeWidth="1.4"/>
          <text x="39" y="118" textAnchor="middle" fontFamily="'DM Mono',monospace" fontSize="11" fontWeight="800" fill={pal.ink2}>1</text>

          <line x1="132" y1="100" x2="132" y2="105" stroke={pal.warm} strokeWidth="1" strokeDasharray="3,3"/>
          <circle cx="132" cy="114" r="9" fill={pal.bg2} stroke={pal.warm} strokeWidth="1.4"/>
          <text x="132" y="118" textAnchor="middle" fontFamily="'DM Mono',monospace" fontSize="11" fontWeight="800" fill={pal.warm}>2</text>

          <line x1="225" y1="88" x2="225" y2="105" stroke={pal.sage} strokeWidth="1" strokeDasharray="3,3"/>
          <circle cx="225" cy="114" r="9" fill={pal.bg2} stroke={pal.sage} strokeWidth="1.4"/>
          <text x="225" y="118" textAnchor="middle" fontFamily="'DM Mono',monospace" fontSize="11" fontWeight="800" fill={pal.sage}>3</text>
        </motion.g>

        <defs>
          {/* markerUnits="userSpaceOnUse": the default scales the head by the
              stroke width, which on a 264-unit plate makes a 20-unit
              arrowhead that swallows its own 20-unit pipe. */}
          <marker id={arrowId} markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" refX="7" refY="4.5" orient="auto">
            <path d="M0,0 L9,4.5 L0,9 Z" fill={pal.warm}/>
          </marker>
        </defs>
      </svg>
    </motion.div>

    {/* The three real-world callouts, in HTML. Each one names the part it is
        an example of, so the badge on the plate does the pointing and the
        sentence is free to wrap to whatever width it gets. Deliberately NOT
        definitions of domain and range: the KeyIdea below defines both, and
        saying it here as well would be saying it twice. */}
    <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(172px,1fr))",
      gap:"0.5rem",marginBottom:"0.85rem"}}>
      {PARTS.map(({n,c,head,body})=>(
        <motion.div key={n} initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
          transition={{delay:1.15+Number(n)*0.08}}
          style={{borderRadius:12,padding:"0.62rem 0.75rem",border:`2px solid ${c}`,
            background:dark?`${c}14`:`${c}09`,display:"flex",gap:"0.55rem",alignItems:"flex-start"}}>
          <span style={{flexShrink:0,width:22,height:22,borderRadius:"50%",
            border:`1.8px solid ${c}`,color:c,fontFamily:"'DM Mono',monospace",
            fontSize:"0.8rem",fontWeight:800,display:"flex",alignItems:"center",
            justifyContent:"center",marginTop:"0.12rem"}}>{n}</span>
          <span style={{flex:1,minWidth:0}}>
            <span style={{display:"block",fontFamily:"'DM Mono',monospace",fontSize:"0.82rem",
              fontWeight:800,letterSpacing:"0.07em",textTransform:"uppercase",color:c,
              marginBottom:"0.22rem"}}>{head}</span>
            {/* The concrete example is the whole content of the chip, since
                the badge on the plate does the pointing, so it is set at the
                body floor and not under it. */}
            <span style={{display:"block",fontSize:"1.16rem",color:pal.ink,lineHeight:1.55}}>{body}</span>
          </span>
        </motion.div>
      ))}
    </div>

    {/* The three satellites (compose, inverse, the undefined gap) are forward
        references rather than parts of the machine, so they sit below the
        plate instead of floating around it as dashed boxes with 13px
        labels. */}
    {/* Three separate ideas, each of which owns a later slide, get one row
        each, in the colour each already had, rather than riding in one
        sentence chained by semicolons below the body floor with nothing to
        separate one from the next. */}
    <motion.div initial={{opacity:0}} animate={{opacity:1}} transition={{delay:1.4}}
      style={{marginBottom:"0.9rem"}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.86rem",fontWeight:800,
        letterSpacing:"0.1em",textTransform:"uppercase",color:pal.ink2,
        marginBottom:"0.45rem"}}>Three things this one machine can do, a slide each</div>
      <div style={{display:"flex",flexDirection:"column",gap:"0.4rem"}}>
        {[
          {c:pal.sageT, sym:"∘", name:"compose", body:"f's output becomes g's input"},
          {c:pal.sageT, sym:"⟲", name:"inverse", body:"the same machine run backwards"},
          {c:pal.sandT, sym:"🕳️", name:"gaps", body:"a value can still be approached at an x the rule refuses to answer"},
        ].map(({c,sym,name,body})=>(
          <div key={name} style={{display:"flex",gap:"0.65rem",alignItems:"baseline",
            padding:"0.45rem 0.7rem",borderRadius:10,borderLeft:`4px solid ${c}`,
            background:dark?`${c}12`:`${c}08`}}>
            <span style={{fontSize:"1.2rem",flexShrink:0}}>{sym}</span>
            <span style={{fontSize:"1.16rem",color:pal.ink,lineHeight:1.55}}>
              <b style={{color:c}}>{name}</b>: {body}
            </span>
          </div>
        ))}
      </div>
    </motion.div>

    <motion.div initial={{opacity:0}} animate={{opacity:1}} transition={{delay:1.5}}
      style={{textAlign:"center",fontFamily:"'Fraunces',serif",fontSize:"1.7rem",fontWeight:800,
        color:pal.ink,letterSpacing:"-0.01em",lineHeight:1.4,marginBottom:"0.9rem"}}>
      One input in, <span style={{color:pal.warmT}}>exactly one</span> output out. Always.
    </motion.div>

    {/* The schematic names the parts and stops, which leaves the "exactly
        one" clause looking like pedantry. It is not pedantry, it is the
        load-bearing restriction of the entire module: every later slide is
        something that clause makes possible, and the one slide about inverses
        is what happens when the restriction is applied in reverse and fails.
        This is also the only place the domain and the range are defined; the
        two words themselves sit in the eyebrows of chips ① and ③, where they
        are read at full size. */}
    <KeyIdea dark={dark} col={pal.warm} kicker="The one restriction everything rests on"
      reach={<>Whenever something is described as depending on something else. If one input could give two answers, no prediction, no graph and no inverse would be meaningful.</>}>
      "Exactly one" is not fussiness. It is the clause that makes a function{" "}
      <span style={{color:pal.warmT}}>predictable</span>, and every tool ahead is built on it.
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(178px,1fr))",
        gap:"0.5rem",marginTop:"0.85rem"}}>
        {[
          {c:pal.ink2, head:"Domain", body:<>every x the machine will accept. Some are refused: division by zero, roots of negatives.</>},
          {c:pal.sage, head:"Range", body:<>every f(x) that actually comes out. Usually smaller than you expect.</>},
          {c:pal.warm, head:"Vertical line test", body:<>the picture of the rule. A vertical line may cross the graph <b style={{color:pal.warmT}}>at most once</b>, or one x had two answers.</>},
        ].map(({c,head,body})=>(
          <div key={head} style={{borderRadius:12,padding:"0.7rem 0.82rem",
            border:`2px solid ${c}`,background:dark?`${c}14`:`${c}09`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",fontWeight:800,
              letterSpacing:"0.07em",textTransform:"uppercase",color:c,marginBottom:"0.25rem"}}>{head}</div>
            <div style={{fontSize:"1.14rem",color:pal.ink,lineHeight:1.6}}>{body}</div>
          </div>
        ))}
      </div>
      <div style={{fontSize:"1.16rem",color:pal.ink2,lineHeight:1.7,
        fontWeight:400,marginTop:"0.7rem"}}>
        A circle fails that test: x = 0 gives both y = 3 and y = −3, so a circle is a perfectly
        good curve and not a function of x. Keep that example, because the slide on inverses is
        exactly this problem arriving from the other direction.
      </div>
    </KeyIdea>

    {/* The line that says what kind of module this is, with the load-bearing
        half highlighted, rather than a flat italic aside. */}
    <div style={{textAlign:"center",fontSize:"1.18rem",color:pal.ink2,
      lineHeight:1.65,marginBottom:"0.5rem"}}>
      Nothing ahead arrives as a rule to accept:{" "}
      <b style={{color:pal.warmT}}>you drive the machine, and the rule is the name of what it did</b>.
    </div>

    <Next dark={dark} onClick={next}/>
  </>
}


function buildSlides(dark) {
  const pal = P(dark)

  // The Learn slides are defined outside buildSlides and render the
  // module-level `SectionTitle`, so this local one shadows it inside this
  // function only. It is kept in sync with the enlarged treatment anyway, so
  // nothing here can quietly ship the old small heading.
  const SectionTitle = ({ children }) => (
    <h2 style={{ fontFamily:"'Fraunces',serif", fontSize:"2rem",
      fontWeight:800, color:pal.ink, lineHeight:1.25, letterSpacing:"-0.015em",
      marginBottom:"1.2rem", marginTop:0 }}>{children}</h2>
  )
  const CC = ({ children, accent, title }) => (
    <div style={{ background:pal.card, border:`1px solid ${pal.bdr}`,
      borderTop:`4px solid ${accent||pal.warm}`, borderRadius:"0 0 16px 16px",
      padding:"1.2rem 1.4rem", marginBottom:"1.1rem",
      boxShadow:dark?"0 2px 12px rgba(0,0,0,0.25)":"0 2px 12px rgba(0,0,0,0.06)" }}>
      {title && <div style={{ fontFamily:"'DM Mono',monospace", fontSize:"0.8rem",
        letterSpacing:"0.12em", textTransform:"uppercase", color:accent||pal.warmT,
        fontWeight:700, marginBottom:"0.4rem" }}>{title}</div>}
      {children}
    </div>
  )
  const ST = SectionTitle
  const ConceptCard = CC
  const WorkedStep = ({ n, label, math, accent }) => (
    <div style={{ display:"flex", gap:"0.8rem", marginBottom:"0.8rem",
      alignItems:"flex-start" }}>
      <div style={{ flexShrink:0, width:26, height:26, borderRadius:"50%",
        background:accent||pal.warm, color:"#fff", fontSize:"0.72rem",
        fontWeight:700, display:"flex", alignItems:"center",
        justifyContent:"center", fontFamily:"'DM Mono',monospace" }}>{n}</div>
      <div style={{ flex:1 }}>
        {label && <div style={{ fontSize:"0.78rem", color:pal.ink2,
          marginBottom:"0.1rem" }}>{label}</div>}
        {math && <div style={{ fontFamily:"'Fraunces',serif", fontSize:"1rem",
          color:pal.ink }}>{math}</div>}
      </div>
    </div>
  )
  return [
    { accent:pal.warm, content:({next,dark})=><Fn_S0 next={next} dark={dark}/> },
    { accent:pal.warm, content:({next,dark})=><Fn_S1 next={next} dark={dark}/> },
    { accent:pal.sage, content:({next,dark})=><Fn_S2 next={next} dark={dark}/> },
    { accent:pal.warm, content:({next,dark})=><Fn_S3 next={next} dark={dark}/> },
    { accent:pal.sage, content:({next,dark})=><Fn_S4 next={next} dark={dark}/> },
    { accent:pal.warm, content:({next,dark})=><Fn_S5 next={next} dark={dark}/> },
    { accent:pal.sage, content:({next,dark})=><Fn_S6 next={next} dark={dark}/> },
    { accent:pal.sand, content:({next,dark})=><Fn_S7 next={next} dark={dark}/> },
    { accent:pal.warm, content:({next,dark,onGoToPractice})=><Fn_S8 next={next} dark={dark} onGoToPractice={onGoToPractice}/> },
  ]
}

export default function FunctionModule({sent,mode,darkMode,onComplete,onGoToPractice,startSlide,onSlideChange}){
  // Re-entering the chapter starts the slide tallies from nothing.
  useEffect(()=>{ resetTally() },[])
  // `sent` is set when the reader was aimed at a specific slide from outside
  // the chapter (the beliefs panel's "Take it apart", which knows exactly
  // which slide dismantles the belief). Module skips its own Learn and
  // Practice intro for such a visit, so opening a landing page here offering
  // the same two choices again would mean being sent somewhere and then asked
  // where to go.
  const pal=P(darkMode);const[view,setView]=useState(mode==="practice"?"practice":(sent?"learn":"landing"));const[slide,setSlide]=useState(startSlide||0);const slides=buildSlides(darkMode)
  // `visited` tracks every slide index the reader has reached in this Learn
  // session, and the render below keeps every visited slide mounted forever
  // afterwards (just hidden via CSS `display` when it is not the current
  // one), so its internal state sits there untouched until the reader scrolls
  // back to it. Giving the visible slide's whole subtree a `key={slide}`
  // inside AnimatePresence instead unmounts it completely, destroying every
  // local useState, so Previous brings a slide back with every answered
  // question and every playground drag reset. A slide not yet reached is not
  // mounted at all, so nothing narrates or plays a sound before the reader
  // actually arrives on it.
  const[visited,setVisited]=useState(()=>new Set([startSlide||0]))
  // `visited` is extended here rather than inside goNext, so every route into
  // a slide is covered, including ones added later. Extended only by goNext,
  // any other arrival (Previous, or resuming a saved session at an index
  // nobody has walked to in this session) moves `slide` to an index the
  // render guard below still considers unvisited, and the page comes back
  // empty with only the header on it.
  useEffect(()=>{ setVisited(v=>v.has(slide)?v:new Set(v).add(slide)) },[slide])
  useEffect(()=>{ if(view==="landing"||view==="practice")return; onSlideChange?.(slide, slides.length) }, [slide, view])
  // Every slide carries its own local `SlideIntro`, which waits for the
  // reader's first interaction and never gates content, so this wrapper only
  // needs to keep Pi quiet between slide transitions. Auto-speaking a
  // scripted line over the corner overlay the instant a slide mounts is the
  // blocking, speaks-on-mount pattern the standard bans.
  useEffect(()=>{
    piSilence(); stopSpeaking()
  },[])
  function goNext(){if(slide===slides.length-1){onComplete?.();return}stopSpeaking();const nextSlide=Math.min(slide+1,slides.length-1);setSlide(nextSlide);setVisited(v=>v.has(nextSlide)?v:new Set(v).add(nextSlide));setTimeout(()=>{window.scrollTo({top:0,behavior:"smooth"});document.documentElement.scrollTo({top:0,behavior:"smooth"});document.body.scrollTo({top:0,behavior:"smooth"})},80)}
  function goToPractice(){onComplete?.();onGoToPractice?.()}
  function goPrevOrExit(){ stopSpeaking(); piSilence(); if(slide>0){setSlide(s=>Math.max(s-1,0));setTimeout(()=>{window.scrollTo({top:0,behavior:"smooth"});document.documentElement.scrollTo({top:0,behavior:"smooth"});document.body.scrollTo({top:0,behavior:"smooth"})},80)}else{setView("landing")} }
  if(view==="landing")return<motion.div initial={{opacity:0,y:16}} animate={{opacity:1,y:0}} style={{maxWidth:720,margin:"0 auto",padding:"1rem"}}>
    <div style={{display:"flex",alignItems:"center",gap:"1.2rem",flexWrap:"wrap",marginBottom:"1.3rem",paddingTop:"0.6rem"}}>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.6rem",fontWeight:500}}>
        <span style={{color:pal.warmT}}>f</span><span style={{color:pal.ink}}>(</span>
        <span style={{color:pal.sageT}}>x</span><span style={{color:pal.ink}}>)=</span>
        <span style={{color:pal.sandT}}>y</span>
      </div>
      <svg width="150" height="88" viewBox="0 0 150 88" style={{flexShrink:0,opacity:0.6}}>
        <motion.path d="M 8 66 C 40 8, 70 84, 100 30 S 142 12, 142 12" fill="none" stroke={pal.warm} strokeWidth={3.5} strokeLinecap="round"
          initial={{pathLength:0,opacity:0}} animate={{pathLength:1,opacity:1}} transition={{duration:1.3,ease:"easeInOut",delay:0.25}}/>
      </svg>
    </div>
    <h1 style={{fontFamily:"'Fraunces',serif",fontSize:"2.3rem",fontWeight:700,color:pal.ink,lineHeight:1.15,marginBottom:"0.7rem"}}>Function Analysis</h1>
    <p style={{fontSize:"1.18rem",color:pal.ink2,lineHeight:1.85,marginBottom:"1.6rem",maxWidth:560}}>Every algorithm, every formula, every physical law is a function: a rule that assigns exactly one output to each input. They are the fundamental objects of mathematics, and once you start seeing them it is hard to find a piece of it that isn't one.</p>
    <div style={{display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:"0.6rem",marginBottom:"2rem"}}>{[{icon:"🌡️",label:"Temperature curves"},{icon:"📱",label:"App algorithms"},{icon:"🎵",label:"Sound waves"},{icon:"📈",label:"Economic models"}].map((app,i)=><motion.div key={app.label} initial={{opacity:0,y:10}} animate={{opacity:1,y:0}} transition={{delay:0.5+i*0.08}} style={{background:pal.card,border:`1px solid ${pal.bdr}`,borderRadius:12,padding:"0.7rem 0.4rem",textAlign:"center"}}><div style={{fontSize:"1.4rem",marginBottom:"0.25rem"}}>{app.icon}</div><div style={{fontSize:"0.85rem",color:pal.ink2,lineHeight:1.3}}>{app.label}</div></motion.div>)}</div>
    {/* The one strip on this screen that knows who is arriving. */}
    <ChapterVoice n={5} dark={darkMode} style={{marginBottom:"1.8rem"}}
      first={<>A function is a machine with one rule: <b style={{color:pal.ink}}>one input, one output, no exceptions</b>. Everything in this chapter is what follows from taking that rule completely seriously.</>}/>

    <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"1rem"}}>{[{key:"learn",icon:"📖",label:"Learn",accent:pal.warm,desc:"Domain, composition, inverses, parity, transformations."},{key:"practice",icon:"⚡",label:"Practice",accent:pal.sage,desc:"Sixteen questions, three lives, two hints. Nothing is timed, so the only pressure is the one you bring."}].map(({key,icon,label,desc,accent})=><motion.button key={key} whileHover={{y:-3,boxShadow:`0 12px 32px ${accent}33`}} whileTap={{scale:0.97}} onClick={()=>{if(key==="learn"){;setView("learn")}else onGoToPractice?.()}} style={{background:pal.card,border:`2px solid ${pal.bdr}`,borderTop:`4px solid ${accent}`,borderRadius:16,padding:"1.5rem 1.2rem",cursor:"pointer",textAlign:"left"}}><div style={{fontSize:"1.9rem",marginBottom:"0.5rem"}}>{icon}</div><div style={{fontFamily:"'Fraunces',serif",fontSize:"1.35rem",fontWeight:700,color:pal.ink,marginBottom:"0.4rem"}}>{label}</div><div style={{fontSize:"1.02rem",color:pal.ink2,lineHeight:1.6}}>{desc}</div></motion.button>)}</div>
  </motion.div>
  
  return<div><style>{RANGE_CSS}</style><div style={{display:"flex",alignItems:"center",gap:"1rem",maxWidth:720,margin:"0 auto",marginBottom:"1rem"}}>
        <motion.button whileHover={{x:-2,scale:1.03}} whileTap={{scale:0.96}}
          onClick={goPrevOrExit}
          style={{background:`${pal.warm}14`,border:`1.5px solid ${pal.warm}50`,borderRadius:10,
            padding:"0.5rem 1rem",color:pal.warmT,fontSize:"0.72rem",fontWeight:600,
            fontFamily:"'DM Mono',monospace",letterSpacing:"0.1em",
            textTransform:"uppercase",cursor:"pointer",minHeight:40,
            display:"flex",alignItems:"center",gap:"0.4rem",
            boxShadow:`0 2px 8px ${pal.warm}14`,transition:"background 0.15s"}}>
          ← Previous
        </motion.button>
        <div style={{flex:1,height:1,background:`linear-gradient(90deg,transparent,${pal.bdr},transparent)`}}/>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",color:pal.ink2,flexShrink:0}}>
          {slide+1} / {slides.length}
        </div>
      </div>
  {/* Every slide the reader has ever reached stays mounted here permanently
      (display:none when it is not the current one) instead of being swapped
      for a fresh instance on every navigation, so Previous genuinely returns
      to exactly how that slide was left. See the `visited` note near the top
      of this component. Framer Motion still plays each slide's own enter
      animation, but only the ONE time it first mounts: flipping `display`
      back and forth on an already-mounted node never re-triggers
      initial→animate, so revisiting a slide just shows it instantly,
      mid-progress, with no replayed intro animation and no replayed coach
      narration. */}
  <div style={{position:"relative",maxWidth:720,margin:"0 auto"}}>
    {slides.map((s,i)=>{
      if(!visited.has(i) && i!==slide) return null
      return (
        <div key={i} style={{display:i===slide?"block":"none"}}>
          <motion.div id={i===slide?"kaus-slide":undefined}
            initial={{opacity:0,y:24,scale:0.98}}
            animate={{opacity:1,y:0,scale:1}}
            transition={{duration:0.32,ease:[0.25,0.46,0.45,0.94]}}
            style={{background:pal.card,border:`1px solid ${pal.bdr}`,borderTop:`3px solid ${s.accent}`,borderRadius:18,padding:"2.2rem 2.4rem",boxShadow:darkMode?"0 8px 48px rgba(0,0,0,0.5)":"0 8px 48px rgba(0,0,0,0.08)"}}>
            <SlideScope id={"m5s"+i}>{s.content({next:goNext,dark:darkMode,onGoToPractice:goToPractice,onComplete})}</SlideScope>
          </motion.div>
        </div>
      )
    })}
  </div></div>
}
