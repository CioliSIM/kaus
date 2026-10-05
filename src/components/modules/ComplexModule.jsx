import { useState, useEffect, useRef, createContext, useContext } from "react"
import { motion, AnimatePresence } from "framer-motion"
import { piPresence, piSilence } from "../CoachOverlay"
import { stopSpeaking, CoachRead } from "../Coach"
import Coach from "../Coach"
import ChapterVoice from "../ChapterVoice"
import { CoachGuide } from "../CoachCompanion"
import AskBlock from "../AskBlock"

const P=(dark)=>({ink:dark?"#e8e0d4":"#1a1814",ink2:dark?"#9e9080":"#4a4540",bg2:dark?"#181510":"#f2ede4",bdr:dark?"#2a2620":"#ddd5c8",card:dark?"#1a1714":"#ffffff",warm:dark?"#d4703a":"#c8602a", warmT:dark?"#d4703a":"#b3541f",sage:dark?"#4a8070":"#2d5a4e", sageT:dark?"#569182":"#2d5a4e",sand:dark?"#b89848":"#a8893e", sandT:dark?"#b89848":"#7f6626"})

// ── playSound ────────────────────────────────────────────────────────────────
// One AudioContext is created on first use and reused. A Learn pass through
// this module fires playSound dozens of times, and browsers cap the number
// of live contexts per document (WebKit at four to six). Past the cap the
// constructor throws, the bare catch swallows it, and every sound in the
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
  try {
    const ctx = audioCtx()
    if (!ctx) return
    const o = ctx.createOscillator(), g = ctx.createGain()
    o.connect(g); g.connect(ctx.destination)
    if(type==="discover"){ o.frequency.value=523; g.gain.setValueAtTime(0.18,ctx.currentTime); g.gain.exponentialRampToValueAtTime(0.001,ctx.currentTime+0.4) }
    else if(type==="wrong"){ o.frequency.value=200; g.gain.setValueAtTime(0.12,ctx.currentTime); g.gain.exponentialRampToValueAtTime(0.001,ctx.currentTime+0.25) }
    else { o.frequency.value=440; g.gain.setValueAtTime(0.1,ctx.currentTime); g.gain.exponentialRampToValueAtTime(0.001,ctx.currentTime+0.3) }
    o.start(); o.stop(ctx.currentTime+0.5)
    o.onended = () => { try { o.disconnect(); g.disconnect() } catch {} }
  } catch(e) {}
}

// ── deferred UI steps ────────────────────────────────────────────────────────
// A setTimeout that schedules a setState and keeps no handle goes on firing
// into a dead tree when the component unmounts inside the delay, holding its
// whole closure alive. `later` is the same call with the handle kept and
// cleared on unmount.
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


// A question declares `flavour` to say what KIND of moment it is, so two
// challenges in a row do not look identical, and `coachTip` carries Pi's
// read of the question. `takeaway` has to be threaded through every
// component sitting between a question bank and ExplainPanel, or the
// feedback opens on "How it follows" with no "The point" above it: the
// derivation of a conclusion that was never stated.
// ── the slide verdict ────────────────────────────────────────────────────────
// Every question on a slide reports how it went, first try or not, hint
// opened or not, and Pi reads that back at the foot of the slide.
//
// It is deliberately NOT a score. The slide that had to be returned to gets
// the better sentence, because it is the one that actually taught something.
//
// The slide a question belongs to arrives through context, so a question
// buried three helper components deep still lands in the right tally
// without anything having to thread an id down to it by hand.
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


// Four hues that identify the four option slots in a challenge, so A, B, C
// and D are told apart by colour and not only by a letter. They are
// deliberately NOT the palette's sage or the wrong-answer red: those two
// mean "correct" and "incorrect" everywhere in this app, and an option must
// not look like it is already giving the answer away before a pick.
const OPT_HUES = (dark) => dark
  ? ["#d4703a", "#5b8fb9", "#b89848", "#8f6bb0"]
  : ["#c8602a", "#3f7296", "#a8893e", "#75579b"]

// ── EXPLANATION KIT ───────────────────────────────────────────────────
// See _EXPLANATION_STANDARD.md. A single `explanation` paragraph gives every
// explanation in the project the same shape however different its content.
// These four pieces are the vocabulary an explanation is built from instead.
// A call site picks the one or two that fit ITS idea.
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
    // The steps hang off one accent rail rather than sitting in numbered
    // boxes: a number tells the reader nothing the order of the lines is not
    // already telling them, and the final line, where the answer lands,
    // carries the weight.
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

// The closed hint button carries a slow looping pulse-ring and a periodic
// wiggle on the bulb, and the reveal gets a gradient header, a spring-in bulb
// pop and a soft shadow, so asking for the hint reads as a small reward
// rather than a plain expand.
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
            {/* All three treatments work on hints that are plain strings,
                so no call site has to change: the text sits at 1.25rem, it
                arrives one sentence at a time, and anything an author marked
                with <strong> gets the tinted monospace pill the explanation
                panel already uses, so a formula inside a hint reads as
                one. */}
            <div className="hint-body" style={{background:dark?`${col}1c`:`${col}0d`,
              padding:"1.15rem 1.3rem",
              border:`1.5px solid ${col}`,borderTop:"none"}}>
              <style>{`.hint-body strong { font-family:'DM Mono',monospace; font-weight:800; padding:0 0.06em 0.06em; border-bottom:2.5px solid color-mix(in srgb, currentColor 38%, transparent); }`}</style>
              {/* Pi hands the hint over himself, and each sentence is a
                  separate beat, so a two-sentence hint reads as two moves
                  that can be made rather than one grey lump. Pi is silent
                  here on purpose: the text beside him IS the delivery, and a
                  second voice over the challenge coach would be two Pis at
                  once. */}
              {/* The beats carry no numbers. A 0.72rem digit inside a 22px
                  filled disc is too small to read comfortably and too heavy
                  to ignore, so it takes the eye off the sentence without
                  being legible itself, and it was never carrying information:
                  two or three sentences read top to bottom already ARE in
                  order.

                  What replaces them is a thread: a hairline rail with a dot
                  on each beat, the same sequence expressed by position
                  instead of by notation. The last dot wears a soft ring, so
                  the payoff line is marked as the landing point without a
                  word.

                  The dots align themselves. Each marker sits in a cell
                  exactly one line-height tall and centres inside it, so it is
                  on the first line at any type size, and the rail runs from
                  the first dot's centre to the last one's by construction. A
                  hand-tuned `marginTop` drifts the moment the type size
                  changes. */}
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

// Anti-repeat picker for Coach Pi's reaction lines. A ref (useRef(-1)) local
// to one call site keeps the exact same line from landing twice in a row at
// that spot.
function randomVariant(arr, ref) {
  if (!arr || arr.length === 0) return ""
  if (arr.length === 1) return arr[0]
  let idx = Math.floor(Math.random() * arr.length)
  if (idx === ref.current) idx = (idx + 1) % arr.length
  ref.current = idx
  return arr[idx]
}

const CORRECT_LINES = [
  "You are thinking in the plane now, not along one line.",
  "i stops being weird the second you see it as a rotation.",
  "Real and imaginary kept apart. That is the habit worth having.",
  "None of this was visible until somebody let numbers turn.",
  "That is the one rule this whole module hangs off.",
  "Nailed it. The picture is catching up with the algebra.",
  "That is the plane talking, and you read it.",
]

const CX_WRONG_LINES = [
  "Not quite. Did that step keep real and imaginary apart?",
  "Close. A sign or an i² slipped past you somewhere in there.",
  "Not that one. Put it on the plane as a point instead of symbols.",
  "Not this time. Which rule turns i² into something real?",
  "Off by a rotation somewhere. Walk the angle again.",
  "Wrong, and it costs you nothing. Look at the plane and go again.",
]

// A challenge declares what KIND of moment it is, a quick check, a trap, a
// prediction, the last one on this idea, so two questions in a row never look
// identical. `bridge` gives Pi a line written for THAT question, carrying
// over from what the slide has just taught, which is the hand-over a pool of
// generic openers can only stand in for. There is no pool and no fallback:
// Pi either has something worth saying or says nothing at all.
const CHALLENGE_FLAVOURS = {
  work:    { icon:"🛠",  label:"Put it to work",          rule:"solid"  },
  quick:   { icon:"⚡",  label:"Quick one",               rule:"dotted" },
  trap:    { icon:"🪤",  label:"Mind the trap",           rule:"dashed" },
  predict: { icon:"🔮",  label:"Call it before you look", rule:"solid"  },
  listen:  { icon:"👂",  label:"Were you listening?",     rule:"dotted" },
  prove:   { icon:"🧾",  label:"Prove it",                rule:"double" },
  last:    { icon:"🏁",  label:"Last one on this",        rule:"solid"  },
}

// Pi hands over from the lesson to the test, ABOVE the question, because a
// hand-over is about what you have just read rather than about a question you
// have not reached yet.
function CoachBridge({ dark, bridge, answered }) {
  if (answered || !bridge) return null
  return (
    <div style={{position:"relative",display:"flex",alignItems:"center",gap:"0.5rem",marginBottom:"0.75rem"}}>
      <Coach mood="challenge" message={bridge} size={58} showBubble autoSpeak speakOnVisible dark={dark}/>
    </div>
  )
}

// No line announces that the options are options. Content whose only claim
// is that a choice follows earns none of the reader's attention however well
// it is drawn, and a slide is judged by what it makes the reader read. What
// survives is what pays for itself: the hand-over above the arena, because
// it is about the lesson just left, and the hint, because the reader asks
// for it. `coachTip` is accepted by these components and rendered by
// SlideMCQInner below, under the ask.

// Every slide's eyebrow runs through here: a small coloured tick before the
// words, which reads as "new section" before a word has been read, plus
// slightly larger and more widely tracked type. `center` mirrors the centred
// intro hero (CxS0).
function SlideEyebrow({dark, color, children, center}) {
  const pal = P(dark)
  const col = color || pal.sand
  return (
    <div style={{display:"flex",alignItems:"center",justifyContent:center?"center":"flex-start",
      gap:"0.55rem",marginBottom:"0.6rem"}}>
      <div style={{width:20,height:3,borderRadius:2,background:col,flexShrink:0}}/>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.02rem",fontWeight:800,
        color:col,textTransform:"uppercase",letterSpacing:"0.2em"}}>{children}</div>
    </div>
  )
}

// The shared banner every question in this module opens with: an icon, a
// word, the per-question label as a filled pill and a rule underneath, so
// there is zero ambiguity that the slide just switched from reading to being
// tested. `flavour` picks the icon, the wording and the style of the rule
// from CHALLENGE_FLAVOURS above, so a trap does not announce itself like a
// one-liner and the last question on a topic says so. A fixed icon and word
// mark every moment the same way, which is the one thing this element must
// not do. `flavour` is additive and defaults to "work", so a call site that
// does not pass it is unaffected.
function ChallengeBanner({col, label, dark, flavour="work"}) {
  const FLAV = CHALLENGE_FLAVOURS[flavour] || CHALLENGE_FLAVOURS.work
  return (
    <>
      <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",
        flexWrap:"wrap",gap:"0.5rem",marginBottom:"0.7rem"}}>
        <div style={{display:"flex",alignItems:"center",gap:"0.55rem"}}>
          <motion.span initial={{scale:0,rotate:-20}} animate={{scale:1,rotate:0}}
            transition={{type:"spring",stiffness:380,damping:16}}
            style={{fontSize:"1.35rem",display:"inline-block"}}>{FLAV.icon}</motion.span>
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",fontWeight:800,
            letterSpacing:"0.1em",textTransform:"uppercase",color:col}}>{FLAV.label}</span>
        </div>
        {label && (
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.78rem",fontWeight:700,
            letterSpacing:"0.06em",textTransform:"uppercase",color:dark?"#0b0a08":"#fff",
            background:col,padding:"0.22rem 0.6rem",borderRadius:20}}>{label}</span>
        )}
      </div>
      {FLAV.rule === "solid"
        ? <div style={{height:3,width:"100%",borderRadius:2,marginBottom:"0.9rem",
            background:`linear-gradient(90deg, ${col}, ${col}00)`}}/>
        : <div style={{height:0,width:"100%",marginBottom:"0.9rem",
            borderTop:`${FLAV.rule==="double"?4:3}px ${FLAV.rule} ${col}`,opacity:0.7}}/>}
    </>
  )
}

// The scoped rule below turns every <strong> already written into an
// explanation string into a monospace value that stays part of its sentence,
// so computed values and punchlines pop out of the prose with no rewriting
// of the explanation content. A grey pill would chop the sentence into
// pieces and say only "this is a number", visually demoting the words either
// side that give it meaning, so the value keeps its monospace and picks up a
// coloured rule underneath instead.
//
// `takeaway` leads, at heading size, directly under Pi's reaction, because
// the reader wants the point before the working that justifies it. The body
// is larger than ordinary prose: this block has been earned by answering.
function ExplainPanel({children, dark, col, takeaway}) {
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
            fontWeight:700,color:pal.ink,lineHeight:1.5}}>{takeaway}</div>
        </motion.div>
      )}
      <div style={{marginTop:takeaway?"0.9rem":0}}>
        <div style={{display:"flex",alignItems:"center",gap:"0.45rem",marginBottom:"0.6rem"}}>
          <span style={{fontSize:"1.05rem"}}>📐</span>
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.86rem",fontWeight:800,
            letterSpacing:"0.12em",textTransform:"uppercase",color:col||pal.sageT}}>How it follows</span>
        </div>
        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75}}>{children}</div>
      </div>
    </div>
  )
}

// Shared question shape for every discrete Learn-slide question in this
// module: hint-on-request, inline recolor, wrong picks stay open, feedback
// lives permanently under the options with a live Coach Pi reaction on
// EVERY pick, right or wrong. See _PROPAGATION_STANDARD.md.
// Every question goes through here, so the slide it sits on knows how it
// went. The card itself is untouched: this only watches.
function SlideMCQ(props){
  const tally = useSlideTally(props.slide)
  const outer = props.onAnswer
  return <SlideMCQInner {...props} onHintOpen={tally.onHint}
    onAnswer={(ok)=>{ tally.mark(ok); outer && outer(ok) }}/>
}
function SlideMCQInner({onHintOpen, dark, topic="Check the idea", flavour, bridge, prompt, options, correct, explanation, takeaway, hint, accent, coachTip, onAnswer, onDone, correctMsgRef: sharedCorrectRef, wrongMsgRef: sharedWrongRef}) {
  const pal = P(dark)
  const [picked, setPicked] = useState(null)
  const solved = picked === correct
  const col = accent || pal.sand
  const [reaction, setReaction] = useState("")
  // An anti-repeat ref born fresh inside each instance only ever stops ONE
  // question from repeating itself, never two siblings on one slide landing
  // on the same line by chance. A slide mounting several questions hands down
  // ONE shared ref pair; a single-question slide passes nothing and keeps its
  // own private refs.
  const localCorrectRef = useRef(-1)
  const localWrongRef = useRef(-1)
  const correctMsgRef = sharedCorrectRef || localCorrectRef
  const wrongMsgRef = sharedWrongRef || localWrongRef
  // Pi has two separate jobs here and they are genuinely different: `bridge`
  // above the question is about the lesson just read, `coachTip` below it is
  // about the question itself, the rule that applies, the trap, what to look
  // at first. Neither has a generic fallback pool behind it. Only the bridge
  // speaks; the read is text in the question card and is there from the first
  // frame.

  function pick(i) {
    if (solved) return
    setPicked(i)
    const right = i === correct
    playSound(right ? "discover" : "wrong")
    setReaction(right ? randomVariant(CORRECT_LINES, correctMsgRef) : randomVariant(CX_WRONG_LINES, wrongMsgRef))
    onAnswer?.(right)
    if (right) onDone?.(true)
  }

  return (
    <div>
      {/* The challenge is a self-contained arena rather than more page: its
          own bordered, tinted panel with a soft glow in the slide's colour,
          the question in a card of its own at 1.55rem, and options in a
          responsive grid with one hue per letter. A heading, a line of prose
          and a vertical stack of full-width buttons on the same background as
          the lesson above read as more lesson rather than as a moment.
          See _EXPLANATION_STANDARD.md. */}
      <div style={{position:"relative",overflow:"hidden",borderRadius:20,
        border:`2px solid ${col}4d`,padding:"1.25rem 1.35rem 1.35rem",
        background: dark
          ? `linear-gradient(150deg, ${col}16, rgba(0,0,0,0.18) 62%)`
          : `linear-gradient(150deg, ${col}0f, rgba(255,255,255,0.7) 62%)`,
        boxShadow: dark ? `0 10px 34px ${col}22` : `0 10px 30px ${col}1a`}}>
        <div aria-hidden="true" style={{position:"absolute",top:-70,right:-60,width:200,height:200,
          borderRadius:"50%",background:col,opacity:dark?0.14:0.09,filter:"blur(60px)",
          pointerEvents:"none"}}/>

        {/* The hand-over sits ABOVE the banner, because it belongs to the
            lesson the reader has just finished, not to the question. */}
        <div style={{position:"relative"}}>
          <CoachBridge dark={dark} bridge={bridge} answered={picked !== null}/>
          <ChallengeBanner col={col} label={topic} dark={dark} flavour={flavour}/>
        </div>
        {prompt && (
          <div style={{position:"relative",borderRadius:15,padding:"0.95rem 1.1rem",
            border:`1.5px solid ${col}45`,background:dark?"rgba(0,0,0,0.22)":"rgba(255,255,255,0.72)",
            marginBottom:"1rem"}}>
            <AskBlock node={prompt} col={col} dark={dark}/>
            {/* Question first, then Pi's read of it. Only before a pick: once
                the feedback box below has its own Coach reacting to the
                actual answer, a second read would be noise. It is a line
                inside the card rather than a third portrait stacked under it,
                so nothing waits on anything. */}
            {/* This render is what puts `coachTip` on screen. Destructuring
                it and rendering it nowhere writes a read of the question that
                is never seen. */}
            <CoachRead tip={coachTip} dark={dark} col={col} id="cx-slidemcq"/>
          </div>
        )}
        <div style={{position:"relative"}}>
          <HintButton dark={dark} hint={hint} accent={col} onOpen={onHintOpen}/>
        </div>

        <div style={{position:"relative",display:"flex",alignItems:"center",gap:"0.5rem",
          marginBottom:"0.55rem"}}>
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.74rem",fontWeight:800,
            letterSpacing:"0.14em",textTransform:"uppercase",color:pal.ink2}}>
            {picked === null ? `Pick one of ${options.length}` : solved ? "Solved" : "Try another"}
          </span>
          <span style={{flex:1,height:1,background:pal.bdr}}/>
        </div>

        <div style={{position:"relative",display:"grid",gap:"0.65rem",
          gridTemplateColumns:"repeat(auto-fit,minmax(255px,1fr))"}}>
          {options.map((opt,i)=>{
            const hue = OPT_HUES(dark)[i % 4]
            const isPicked = i===picked
            const isCorrectPick = isPicked && solved
            const isWrongPick = isPicked && picked!==null && !solved
            const dimmed = picked !== null && !isPicked && !solved
            let bg=dark?"rgba(255,255,255,0.03)":"#fff", brd=`${hue}55`, txt=pal.ink, fw=600, sh="none"
            if (isCorrectPick) { bg = dark?"rgba(45,90,78,0.24)":"rgba(45,90,78,0.1)"; brd=pal.sage; txt=pal.sage; fw=800; sh=`0 6px 20px rgba(45,90,78,0.28)` }
            if (isWrongPick) { bg = dark?"rgba(163,45,45,0.22)":"rgba(163,45,45,0.08)"; brd="#A32D2D"; txt="#A32D2D"; sh=`0 6px 20px rgba(163,45,45,0.22)` }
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
                style={{background:bg,border:`2px solid ${brd}`,borderRadius:15,padding:"0.95rem 1.05rem",
                  textAlign:"left",color:txt,fontSize:"1.18rem",fontWeight:fw,cursor:solved?"default":"pointer",
                  display:"flex",alignItems:"center",gap:"0.8rem",width:"100%",fontFamily:"'Fraunces',serif",
                  lineHeight:1.4,boxShadow:sh}}>
                <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",width:36,height:36,flexShrink:0,
                  fontWeight:800,display:"flex",alignItems:"center",justifyContent:"center",borderRadius:12,
                  background: isCorrectPick ? pal.sage : isWrongPick ? "#A32D2D" : `${hue}1f`,
                  border: `1.5px solid ${isCorrectPick ? pal.sage : isWrongPick ? "#A32D2D" : `${hue}80`}`,
                  color: (isCorrectPick||isWrongPick) ? "#fff" : hue}}>
                  {isCorrectPick?"✓":isWrongPick?"✗":String.fromCharCode(65+i)}
                </span>
                <span style={{minWidth:0}}>{opt}</span>
              </motion.button>
            )
          })}
        </div>
        <AnimatePresence>
          {picked !== null && (
            <motion.div initial={{opacity:0,y:-6}} animate={{opacity:1,y:0}} exit={{opacity:0}}
              style={{position:"relative",marginTop:"1rem",padding:"1.05rem 1.2rem",borderRadius:14,
                background:solved?(dark?"rgba(45,90,78,0.15)":"rgba(45,90,78,0.08)"):(dark?"rgba(163,45,45,0.15)":"rgba(163,45,45,0.08)"),
                border:`2px solid ${solved?pal.sage:"#A32D2D"}`,
                boxShadow:solved?"0 6px 22px rgba(45,90,78,0.18)":"0 6px 22px rgba(163,45,45,0.15)"}}>
              <div style={{marginBottom:"0.7rem"}}>
                <Coach mood={solved?"correct":"wrong"} message={reaction || (solved?"That's the one.":"Not quite")} size={50} showBubble={true} autoSpeak dark={dark}/>
              </div>
              {solved ? (
                <ExplainPanel dark={dark} col={pal.sage} takeaway={takeaway}>{explanation}</ExplainPanel>
              ) : (
                <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75}}>
                  Give it another look: you can pick again.
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  )
}

// Per-slide narration that never blocks: Pi has one short line about the
// slide's topic but does not speak on mount. It waits silently for the
// reader's first interaction (pointerdown or scroll), speaks once, then gets
// out of the way, and it never gates the content below it.
function SlideIntro({ dark, beats }) {
  const [open, setOpen] = useState(false)
  const anchorRef = useRef(null)

  // Two correct decisions meet badly here. Every slide that has been visited
  // STAYS MOUNTED, hidden with display:none, so that Previous keeps its
  // answers. This intro arms a listener on `window`, which does not care
  // which slide is on screen, so a click on Next is also a pointerdown: the
  // slide being left opens ITS intro while hidden, and its Coach speaks with
  // priority, which by design interrupts whatever else is talking. Two guides
  // then advance their beats against each other, each killing the other's
  // line, and the box on screen appears, dies mid sentence, and comes back.
  // With eight or nine slides per module this compounds.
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
      // A different slide: stay armed and let the visible one take it.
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

// ── shared ────────────────────────────────────────────────────────────────────

// The Cartesian frame, copied from the reference module. Every module owns
// its own copy, by convention.
//
// A curve floating on two grey threads is a PICTURE of a curve. The same
// curve on a numbered frame is a curve that can be READ. The second half of
// that is the harder half, so, deliberately: the axis lines are recessive ink
// and never an accent colour, the numbers wear a text token rather than the
// curve's colour, the tick step is CHOSEN so ticks land no closer than ~26px
// apart, nothing is drawn outside the box, and the origin gets a single 0.
//
// `sx` and `sy` are pixels per unit and are deliberately separate: a plot
// that squashes one axis and then labels both the same way prints numbers
// that are lies, which is worse than no numbers at all.
//
// On the Argand plane the two axes are Re and Im, not x and y, so those
// plots pass xLabel="Re" and yLabel="Im".
function niceStep(pxPerUnit, minPx = 26) {
  const raw = minPx / Math.max(pxPerUnit, 0.0001)
  const pow = Math.pow(10, Math.floor(Math.log10(raw)))
  for (const m of [1, 2, 2.5, 5, 10]) if (pow * m >= raw) return pow * m
  return pow * 10
}
// Axis numbers have a 12px floor, and the default here clears it at 12.5. The
// numbers on an axis are the difference between a picture and a reading, so
// they do not sit under the floor. Nothing else about the frame depends on
// the value: `belowOk` and the label offsets are already expressed in terms
// of `fontSize`.
function Axes({ ox, oy, W, H, sx, sy, dark, xLabel = "x", yLabel = "y", minPx = 26, fontSize = 12.5 }) {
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
  // are the half that makes the frame readable, or faking the origin, which
  // would print lies, they move to the roomy side of the axis.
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

// Custom drag control, used in place of a native <input type="range">
// everywhere in this file. Horizontal track, big pointer-driven knob, live
// fill. Drag, or tap to jump anywhere on the track.
function DragTrack({dark,value,onChange,min=0,max=100,step=1,col,height=44}){
  const trackRef = useRef(null)
  const [dragging,setDragging] = useState(false)
  const accent = col || (dark?"#d4703a":"#c8602a")
  function valAt(clientX){
    const rect = trackRef.current.getBoundingClientRect()
    const t = Math.min(1,Math.max(0,(clientX-rect.left)/rect.width))
    const raw = min + t*(max-min)
    const snapped = Math.round(raw/step)*step
    const rounded = Math.round(snapped*1000)/1000
    return Math.min(max,Math.max(min,rounded))
  }
  function down(e){ e.currentTarget.setPointerCapture(e.pointerId); setDragging(true); onChange(valAt(e.clientX)) }
  function move(e){ if(dragging) onChange(valAt(e.clientX)) }
  function up(){ setDragging(false) }
  const pct = (value-min)/(max-min)*100
  const knob = Math.max(30,height*0.78)
  return (
    <div ref={trackRef} onPointerDown={down} onPointerMove={move} onPointerUp={up}
      style={{position:"relative",height,borderRadius:height/2,touchAction:"none",
        background:dark?"#1c1812":"#f2ede4",border:`1.5px solid ${dark?"#3a342c":"#ddd5c8"}`,
        cursor:dragging?"grabbing":"pointer"}}>
      <div style={{position:"absolute",left:0,top:0,bottom:0,width:`${pct}%`,
        borderRadius:`${height/2}px 0 0 ${height/2}px`,
        background:dark?`${accent}30`:`${accent}20`}}/>
      <motion.div animate={{left:`${pct}%`}} transition={dragging?{duration:0}:{type:"spring",stiffness:420,damping:32}}
        style={{position:"absolute",top:"50%",width:knob,height:knob,borderRadius:"50%",
          background:accent,border:"2.5px solid #fff",boxShadow:`0 3px 12px ${accent}55`,
          transform:"translate(-50%,-50%)",pointerEvents:"none"}}/>
    </div>
  )
}

// Draggable point on the real number line: the point IS x, the value being
// tried. Used on the x²=−1 slide so the interaction is literally "confined to
// this one axis".
function RealAxisDrag({dark,value,onChange,pal,min=-3,max=3}){
  const trackRef = useRef(null)
  const [dragging,setDragging] = useState(false)
  function valAt(clientX){
    const rect = trackRef.current.getBoundingClientRect()
    const t = Math.min(1,Math.max(0,(clientX-rect.left)/rect.width))
    return Math.round((min+t*(max-min))*20)/20
  }
  function down(e){ e.currentTarget.setPointerCapture(e.pointerId); setDragging(true); onChange(valAt(e.clientX)) }
  function move(e){ if(dragging) onChange(valAt(e.clientX)) }
  function up(){ setDragging(false) }
  const pct = (value-min)/(max-min)*100
  const ticks = []
  for(let t=Math.ceil(min);t<=Math.floor(max);t++) ticks.push(t)
  return (
    <div style={{padding:"0 4px 1.4rem"}}>
      <div ref={trackRef} onPointerDown={down} onPointerMove={move} onPointerUp={up}
        style={{position:"relative",height:56,borderRadius:14,touchAction:"none",
          cursor:dragging?"grabbing":"pointer",
          background:dark?"#1c1812":"#f2ede4",border:`1.5px solid ${dark?"#3a342c":"#ddd5c8"}`}}>
        {/* the real axis itself */}
        <div style={{position:"absolute",left:10,right:10,top:"50%",height:2,
          transform:"translateY(-50%)",background:dark?"#4a4030":"#ccc5b0"}}/>
        {ticks.map(t=>(
          <div key={t}>
            <div style={{position:"absolute",left:`${(t-min)/(max-min)*100}%`,top:14,bottom:14,width:1.5,
              transform:"translateX(-50%)",background:dark?"#3a342c":"#ddd5c8"}}/>
            <div style={{position:"absolute",left:`${(t-min)/(max-min)*100}%`,bottom:-20,
              transform:"translateX(-50%)",fontFamily:"'DM Mono',monospace",fontSize:"1rem",
              color:t===0?pal.warmT:pal.ink2,fontWeight:t===0?800:600}}>{t}</div>
          </div>
        ))}
        <motion.div animate={{left:`${pct}%`}} transition={dragging?{duration:0}:{type:"spring",stiffness:420,damping:30}}
          style={{position:"absolute",top:"50%",width:38,height:38,borderRadius:"50%",
            background:pal.warm,border:"3px solid #fff",boxShadow:`0 3px 14px ${pal.warm}66`,
            transform:"translate(-50%,-50%)",display:"flex",alignItems:"center",justifyContent:"center",
            pointerEvents:"none"}}>
          <span style={{color:"#fff",fontFamily:"'DM Mono',monospace",fontWeight:800,fontSize:"0.8rem"}}>x</span>
        </motion.div>
      </div>
    </div>
  )
}

// ── CxSlide1: the problem, x²+1=0 ───────────────────────────────────────────
// Shows the problem before the solution is named.
function CxSlide1({next, dark}) {
  const pal = P(dark)
  const [guessX, setGuessX] = useState(0)
  const [triedMany, setTriedMany] = useState(false)
  const [phase, setPhase] = useState(0)
  const result = guessX * guessX + 1
  const closeEnough = result < 1.05

  useEffect(()=>{
    if(phase===0) return piPresence("exploring", 6000)
    return ()=>piSilence()
  },[phase])

  function onSlide(v){
    setGuessX(v)
    if(Math.abs(v)>1.5 && !triedMany) setTriedMany(true)
  }

  return <>
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:"For centuries this equation had no answer. Try to find one." },
    ]}/>
    {/* Hero: maximum visual impact */}
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.55}}>
      <div style={{marginBottom:"1rem"}}>
        <SlideEyebrow dark={dark} color={pal.warm}>The Impossible Equation</SlideEyebrow>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:500,
          color:pal.ink2,lineHeight:1.3,marginBottom:"0.6rem"}}>
          Mathematicians broke algebra.
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.46rem",fontWeight:800,letterSpacing:"-0.015em",
          color:pal.warmT,lineHeight:1.3,marginBottom:"0.5rem"}}>
          For 300 years,{" "}
          <span style={{background:dark?"rgba(200,96,42,0.2)":"rgba(200,96,42,0.12)",
            padding:"0.05em 0.3em",borderRadius:6}}>x² = −1</span>{" "}
          was called impossible.
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.25rem",fontWeight:600,
          color:pal.ink,lineHeight:1.6,fontStyle:"italic"}}>
          Then someone refused to accept that.
        </div>
      </div>
    </motion.div>

    {/* Why impossible: visual proof. Neutral tones, because nothing here is
        a "wrong answer", it is a settled mathematical fact and does not need
        alarm-red to make its point. The squares set the evidence up without
        closing it: a card ending in "x² is always ≥ 0, so x²+1 can never be
        zero" answers the playground below, whose stated task is "find one x
        with x²+1 = 0", before the search begins, and then answers it a second
        time in the box under the result. One statement survives, and it sits
        where the eye already is, under the live value, after the hands have
        made the case. */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.25,duration:0.45}}
      style={{borderRadius:14,overflow:"hidden",marginBottom:"1rem",
        boxShadow:dark?"0 6px 28px rgba(0,0,0,0.5)":"0 6px 24px rgba(0,0,0,0.1)"}}>
      <div style={{background:dark?"#1a1712":"#f7f3ea",padding:"0.8rem 1.1rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.45rem",
          color:pal.ink,fontWeight:800,marginBottom:"0.55rem",lineHeight:1.4}}>
          Why impossible?
        </div>
        <div style={{display:"flex",gap:"0.5rem",flexWrap:"wrap"}}>
          {[["x = 3","x² = 9"],["x = −3","x² = 9"],["x = 0.1","x² = 0.01"],["x = 0","x² = 0"]].map(([inp,out])=>(
            <div key={inp} style={{display:"flex",alignItems:"center",gap:"0.4rem",
              padding:"0.35rem 0.7rem",borderRadius:8,
              background:dark?"rgba(255,255,255,0.06)":"rgba(0,0,0,0.04)",
              border:`1px solid ${pal.bdr}`}}>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.05rem",fontWeight:700,color:pal.ink2}}>{inp}</span>
              <span style={{color:pal.ink2,fontSize:"1rem"}}>→</span>
              <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
                color:pal.warmT,fontWeight:800}}>{out}</span>
            </div>
          ))}
        </div>
      </div>
    </motion.div>

    {/* Drag control, to verify by hand. The point being dragged IS x, the
        real number under test, and it is confined to a single line, which is
        the whole point. */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.45,duration:0.4}}
      style={{background:dark?"#1a1510":"#faf7f2",
        border:`2px solid ${pal.warm}33`,borderRadius:16,
        boxShadow:dark?`0 6px 24px rgba(0,0,0,0.35)`:`0 6px 20px ${pal.warm}12`,
        padding:"1rem 1.1rem",marginBottom:"1rem"}}>
      {/* The target is the hero, the "drag along the real number line" stage
          direction shrinks to a pill, and the live x sits at a size that can
          be watched moving. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.55rem",fontWeight:800,
        color:pal.ink,marginBottom:"0.5rem",lineHeight:1.4}}>
        Find one x with x² + 1 = 0.
      </div>
      <div style={{display:"flex",alignItems:"center",gap:"0.7rem",flexWrap:"wrap",
        marginBottom:"0.75rem"}}>
        <span style={{display:"inline-flex",alignItems:"center",gap:"0.45rem",
          fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",fontWeight:800,
          letterSpacing:"0.08em",textTransform:"uppercase",color:pal.warmT,
          background:dark?`${pal.warm}22`:`${pal.warm}12`,border:`1.5px solid ${pal.warm}`,
          borderRadius:20,padding:"0.3rem 0.85rem"}}>
          <motion.span animate={{x:[0,5,0]}}
            transition={{duration:1.5,repeat:Infinity,ease:"easeInOut"}}
            style={{display:"inline-block"}}>↔</motion.span>
          Drag x
        </span>
        <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.05rem",color:pal.ink2}}>
          x = <motion.strong key={guessX} initial={{scale:1.25}} animate={{scale:1}}
            transition={{type:"spring",stiffness:420,damping:17}}
            style={{display:"inline-block",color:pal.warmT,fontSize:"1.4rem"}}>{guessX.toFixed(2)}</motion.strong>
        </span>
      </div>
      <RealAxisDrag dark={dark} pal={pal} value={guessX} onChange={onSlide} min={-3} max={3}/>
      {/* Result display: neutral until the search is settled. Red is
          reserved for a genuinely confirmed dead end, never for "still
          exploring". */}
      <motion.div key={Math.round(result*100)}
        initial={{scale:0.95}} animate={{scale:1}}
        style={{textAlign:"center",padding:"1rem",borderRadius:12,marginTop:"0.4rem",
          background:closeEnough?dark?"rgba(45,90,78,0.2)":"rgba(45,90,78,0.1)"
            :dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.03)",
          border:`2px solid ${closeEnough?pal.sage:pal.bdr}`,
          transition:"background 0.3s, border-color 0.3s"}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.05rem",fontWeight:700,
          color:pal.ink2,marginBottom:"0.35rem"}}>x² + 1 =</div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.8rem",
          color:closeEnough?pal.sageT:pal.ink,fontWeight:700,lineHeight:1}}>
          {result.toFixed(2)}
        </div>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.08rem",fontWeight:700,
          color:pal.ink2,marginTop:"0.35rem"}}>
          {result < 1.01 ? "closest you can get" :
           result < 1.5  ? "getting close..." :
                           "not zero"}
        </div>
      </motion.div>
      {triedMany&&(
        <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
          style={{marginTop:"0.85rem",borderRadius:12,overflow:"hidden",
            border:`2px solid ${pal.warm}`,
            boxShadow:dark?`0 5px 20px ${pal.warm}22`:`0 5px 18px ${pal.warm}1a`}}>
          <div style={{background:pal.warm,padding:"0.72rem 1rem"}}>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",color:"#fff",
              fontWeight:800,lineHeight:1.38,letterSpacing:"-0.01em"}}>
              x² is never negative, so x²+1 never drops below 1.
            </div>
          </div>
          <div style={{background:dark?"rgba(200,96,42,0.12)":"rgba(200,96,42,0.07)",
            padding:"0.85rem 1rem",fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
            color:pal.ink,lineHeight:1.75}}>
            Its floor is exactly <strong style={{color:pal.warmT}}>1</strong>, reached at x = 0,
            and nothing further along the line does better. So the solution is not sitting
            somewhere you have not dragged to yet. It is{" "}
            <b style={{color:pal.warmT}}>not on this line at all</b>.
          </div>
        </motion.div>
      )}
    </motion.div>

    {triedMany&&(
      <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}} transition={{delay:0.3}}
        style={{marginBottom:"0.9rem"}}>
        {/* `trap` because the tempting option is not a slip, it is the
            answer mathematics itself gave for three centuries. The bridge
            picks up the dragging the reader has just finished, which is why
            the question sits here rather than anywhere else. */}
        {/* The bridge keeps only the sentence that hands over. Retelling the
            drag and the floor of 1 would put its first sentence on screen for
            a third time, after the orange card above states both in bold, and
            the tip would then repeat the card's argument a fourth. The tip
            frames why the tempting option is tempting, without touching the
            mathematics. */}
        <SlideMCQ dark={dark} topic="When an equation has no answer" flavour="trap"
          bridge="What happens next depends entirely on what you decide that failure means."
          coachTip="Mathematics itself lived with one of these answers for three hundred years, so the tempting one here is not a careless slip."
          prompt={<>You dragged the whole line and the smallest value you could reach was <strong>1</strong>. So what do you do when an equation has <strong>no</strong> solution?</>}
          options={[
            "Give up: some equations just have no solution.",
            "Extend the number system: define a new number i where i² = −1.",
            "Use more decimal places: a precise enough x will work.",
          ]}
          correct={1}
          hint="You already produced the one number that settles this: the smallest value the whole line can reach. Since no choice of x can get underneath it, ask what else in the problem is even available to be changed."
          explanation={<>
            <ExSteps dark={dark} accent={pal.sand} steps={[
              <>No amount of extra decimals could ever save x²+1=0, because its minimum is <strong>1</strong>, full stop.</>,
              <>The only way out was a <strong>bigger number system</strong>, not a more careful search inside the old one.</>,
            ]}/>
            <ExNote dark={dark} accent={pal.warm} label="How it actually happened">
              That is exactly what Cardano and Bombelli did centuries ago: they did not discover i, they defined it into existence.
            </ExNote>
          </>}
          takeaway={<>"No solution" always means no solution among the numbers you are currently allowing. It is a statement about your number system, not about the equation.</>}
          onDone={()=>setPhase(1)}/>
      </motion.div>
    )}

    {phase===1&&(
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}>
        <div style={{borderRadius:14,overflow:"hidden",marginBottom:"0.9rem",
          boxShadow:dark?"0 4px 24px rgba(0,0,0,0.4)":"0 4px 20px rgba(0,0,0,0.1)"}}>
          <div style={{background:pal.sage,padding:"1rem 1.1rem",textAlign:"center"}}>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.6rem",
              color:"#fff",fontWeight:700}}>
              Define: <strong style={{fontSize:"2.6rem",letterSpacing:"-0.02em"}}>i² = −1</strong>
            </div>
          </div>
          <div style={{background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.06)",
            padding:"0.9rem 1.1rem",border:`1.5px solid ${pal.sage}`,borderTop:"none",
            fontSize:"1.18rem",color:pal.ink,lineHeight:1.9}}>
            Now <strong style={{color:pal.sageT}}>x = i</strong> solves x²+1 = 0.
            And x = −i is the other root.
            <br/>
            <span style={{color:pal.ink2}}>
              Negative numbers were called absurd for centuries. Now they sit on every thermometer.
              <strong style={{color:pal.warmT}}> i</strong> got called imaginary, and it now runs
              every AC circuit, radio signal and quantum calculation.
            </span>
          </div>
        </div>
        <SlideVerdict dark={dark}/>
        <LevelBadge dark={dark} label="i² = −1 · invented, not discovered"/>
        <Next dark={dark} onClick={next}/>
      </motion.div>
    )}
  </>
}


// ── CxSlide2: ×i turns by 90° ────────────────────────────────────────────────
// Touch it, predict it, then reveal the geometric reason.
function CxSlide2({next, dark}) {
  const pal = P(dark)
  const [rotations, setRotations] = useState(0)
  const [revealed, setRevealed] = useState(false)
  const [done, setDone] = useState(false)

  const W=220, H=220, cx=W/2, cy=H/2, r=80
  const pts = [
    {x:cx+r, y:cy,   label:"1",  col:pal.warm,   angle:"0°",   desc:"start"},
    {x:cx,   y:cy-r, label:"i",  col:pal.sage,   angle:"90°",  desc:"one turn"},
    {x:cx-r, y:cy,   label:"−1", col:"#A32D2D",  angle:"180°", desc:"two turns"},
    {x:cx,   y:cy+r, label:"−i", col:pal.sand,   angle:"270°", desc:"three turns"},
    {x:cx+r, y:cy,   label:"1",  col:pal.warm,   angle:"360°", desc:"back to start"},
  ]
  const current = pts[Math.min(rotations,4)]
  const atPredict = rotations===2 && !revealed

  useEffect(()=>{
    if(rotations===0) return piPresence("exploring",6000)
    return ()=>piSilence()
  },[rotations])

  // Explanations that appear after each ×i press. At the second press the
  // point's own label on the circle is masked with a "?" while the question
  // below asks for exactly that number, so the landing point is held in
  // `after` and swapped in only once the call has been made.
  const annotations = [
    null,
    { text: "1 × i = i. One step right became one step up: a 90° turn.", col: pal.sage },
    { text: "i × i = i². Two 90° turns, so 180° of turning in total.", col: "#A32D2D",
      after: "i × i = i². Two 90° turns = 180°, and you are standing on −1." },
    { text: "i² × i = i³ = −i. Three 90° turns = 270°.", col: pal.sand },
    { text: "i³ × i = i⁴ = 1. Four 90° turns = 360°. Full circle, back to start.", col: pal.warm },
  ]

  return <>
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:"Press ×i four times and watch where you land." },
    ]}/>
    <motion.div initial={{opacity:0,y:-10}} animate={{opacity:1,y:0}} transition={{duration:0.4}}>
      <SlideEyebrow dark={dark} color={pal.sage}>Multiplying by i</SlideEyebrow>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.05rem",fontWeight:800,letterSpacing:"-0.015em",
        color:pal.ink,lineHeight:1.28,marginBottom:"0.5rem"}}>
        × i = rotate 90°.
      </div>
      {/* "Press ×i and find out, the circle will show you" is stage direction
          for a button already labelled ×i. The question survives; the
          instruction becomes a pill. */}
      <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.75,marginBottom:"0.6rem"}}>
        You know <strong style={{color:pal.warmT}}>i² = −1</strong>. But what does multiplying
        by i actually <em>do</em>, geometrically?
      </div>
      <div style={{display:"inline-flex",alignItems:"center",gap:"0.5rem",marginBottom:"0.9rem",
        fontFamily:"'DM Mono',monospace",fontSize:"0.92rem",fontWeight:800,
        letterSpacing:"0.08em",textTransform:"uppercase",color:pal.sageT,
        background:dark?`${pal.sage}22`:`${pal.sage}12`,border:`1.5px solid ${pal.sage}`,
        borderRadius:20,padding:"0.36rem 0.95rem"}}>
        <motion.span animate={{rotate:[0,90,180,270,360]}}
          transition={{duration:3,repeat:Infinity,ease:"easeInOut"}}
          style={{display:"inline-block"}}>↻</motion.span>
        Press × i
      </div>
    </motion.div>

    {/* Main interactive: the circle leads */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.2,duration:0.4}}
      style={{background:dark?"#1a1510":"#faf7f2",border:`2px solid ${pal.sage}44`,
        boxShadow:dark?`0 6px 24px rgba(0,0,0,0.35)`:`0 6px 20px ${pal.sage}12`,
        borderRadius:16,padding:"1rem",marginBottom:"0.9rem"}}>

      <div style={{display:"flex",gap:"1rem",alignItems:"flex-start",flexWrap:"wrap"}}>
        {/* Circle: big and central */}
        <svg viewBox={`0 0 ${W} ${H}`} width={260} height={260} style={{flexShrink:0,maxWidth:"100%"}}>
          {/* Axes */}
          <line x1={20} y1={cy} x2={W-20} y2={cy} stroke={dark?"#3a3028":"#ccc5b8"} strokeWidth={1.5}/>
          <line x1={cx} y1={20} x2={cx} y2={H-20} stroke={dark?"#3a3028":"#ccc5b8"} strokeWidth={1.5}/>
          <text x={W-18} y={cy-7} fontSize={13} fontWeight="bold" fontFamily="DM Mono" fill={dark?"#7a6858":"#9a8878"}>Re</text>
          <text x={cx+7} y={15} fontSize={13} fontWeight="bold" fontFamily="DM Mono" fill={dark?"#7a6858":"#9a8878"}>Im</text>
          {/* Circle */}
          <circle cx={cx} cy={cy} r={r} fill="none"
            stroke={dark?"#2a2620":"#ddd5c8"} strokeWidth={1.5}/>
          {/* Arc showing current rotation */}
          {rotations>0&&rotations<=4&&(()=>{
            const angle = -90 * rotations
            const rad = angle * Math.PI/180
            const ex = cx + r * Math.cos(rad)
            const ey = cy + r * Math.sin(rad)
            const large = rotations > 2 ? 1 : 0
            return <path d={`M ${cx+r} ${cy} A ${r} ${r} 0 ${large} 1 ${ex.toFixed(1)} ${ey.toFixed(1)}`}
              fill="none" stroke={current.col} strokeWidth={2.5} strokeDasharray="6,3" opacity={0.5}/>
          })()}
          {/* Previous points: the trail */}
          {pts.slice(0,rotations).map((pt,i)=>(
            <g key={i}>
              <circle cx={pt.x} cy={pt.y} r={5}
                fill={dark?"#2a2620":"#f2ede4"} stroke={pt.col} strokeWidth={1.5}/>
              <text x={pt.x+(pt.x>cx?14:-14)} y={pt.y+(pt.y>cy?16:-8)}
                fontSize={15} fontFamily="Fraunces,serif" fill={pt.col}
                textAnchor="middle" fontWeight={700}>{pt.label}</text>
            </g>
          ))}
          {/* Current point: large and bold */}
          <circle cx={current.x} cy={current.y} r={10}
            fill={current.col} stroke="#fff" strokeWidth={2.5}/>
          <text x={current.x+(current.x>cx?16:-16)} y={current.y+(current.y>cy?18:-10)}
            fontSize={20} fontFamily="Fraunces,serif" fill={current.col}
            textAnchor="middle" fontWeight={700}>
            {rotations<2||revealed ? current.label : "?"}
          </text>
          {/* Angle label */}
          {rotations>0&&rotations<=4&&(
            <text x={cx+13} y={cy-13} fontSize={16} fontFamily="DM Mono"
              fill={current.col} fontWeight={700}>{current.angle}</text>
          )}
        </svg>

        {/* Side panel: explanation and button */}
        <div style={{flex:1,minWidth:100,display:"flex",flexDirection:"column",gap:"0.6rem"}}>
          {/* Current step explanation */}
          <motion.div key={rotations} initial={{opacity:0,x:8}} animate={{opacity:1,x:0}}
            style={{padding:"0.7rem 0.8rem",borderRadius:10,minHeight:70,
              background:dark?`${current.col}18`:`${current.col}0d`,
              border:`1.5px solid ${current.col}55`}}>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.3rem",
              color:current.col,fontWeight:800,marginBottom:"0.2rem",lineHeight:1.2}}>
              {rotations<2||revealed ? current.label : "?"}
            </div>
            {/* This is the live heading the reader is meant to watch climb
                90° at a time, so it sits at the 1.15rem body floor and not
                under it, smaller than the prose beside it. */}
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.15rem",fontWeight:700,
              color:pal.ink2,marginBottom:"0.25rem"}}>
              {rotations===0 && "start"}
              {rotations>=1 && `${rotations}× rotation`}
              {rotations>=1 && ` = ${current.angle}`}
            </div>
            {annotations[rotations]&&(
              <div style={{fontSize:"1.17rem",color:pal.ink,lineHeight:1.6,marginTop:"0.3rem"}}>
                {revealed&&annotations[rotations].after
                  ? annotations[rotations].after
                  : annotations[rotations].text}
              </div>
            )}
          </motion.div>

          {/* Button */}
          {rotations<4&&!atPredict&&(
            <motion.button whileHover={{y:-2}} whileTap={{scale:0.94}}
              onClick={()=>setRotations(r=>r+1)}
              style={{padding:"0.75rem 1rem",background:pal.sage,border:"none",
                borderRadius:11,color:"#fff",fontSize:"1.18rem",fontWeight:700,
                cursor:"pointer",boxShadow:`0 4px 16px ${pal.sage}44`,
                letterSpacing:"0.02em"}}>
              × i
            </motion.button>
          )}
          {/* No extra box at the fourth press. The annotation directly above
              already says "Four 90° turns = 360°. Full circle, back to
              start", and the summary card that opens at the same moment
              carries that exact sentence as its headline. */}
        </div>
      </div>
    </motion.div>

    {/* Prediction, only at step 2. Gated on rotations===2 alone and not on
        atPredict, so the question and its feedback stay visible for the whole
        time the reader is on this step, including right after a correct
        answer. atPredict controls only the smaller ×i advance button just
        above, never this card's own visibility. */}
    {rotations===2&&(
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}
        style={{marginBottom:"0.9rem"}}>
        {/* `predict`: the point's label on the circle above is literally
            masked with a "?" until this is answered, so the question
            genuinely comes before the reveal. */}
        {/* One bridge sentence, the one that says why the question arrives
            here. Restating the 90°-per-press rule would be the third telling
            on one screen, after the annotation beside the circle and the
            prompt below. */}
        <SlideMCQ dark={dark} topic="Where two turns land you" flavour="predict"
          bridge="Two presses is the first chance to compound the rule rather than just apply it."
          coachTip="The pull here is to compute i times i and quote the rule you were handed. Getting it that way and getting it from the picture are not the same achievement."
          prompt={<>You've done two ×i rotations. Each one is 90°.
            Two turns of 90° = <strong>180°</strong>. The point at 180° on the unit circle is:</>}
          options={["−1","i","1","−i"]}
          correct={0}
          hint="The circle has only four labelled stops, and one ×i moves you exactly one stop along. Ask which stop sits two moves from 1."
          explanation={<>
            <ExFormula dark={dark} accent={pal.sand} formula="i² = i×i = two 90° turns = 180° = −1"
              caption={<>Two quarter turns, read straight off the circle.</>}/>
            <ExNote dark={dark} accent={pal.sage} label="Why this is the point">
              The definition i² = −1 is not arbitrary at all. If multiplying by i is a quarter turn, then <strong>−1</strong> is the only place two of them could possibly land.
            </ExNote>
          </>}
          takeaway={<>The rule that looked like a decree is forced by geometry. Half of −1 worth of turning is exactly what i does.</>}
          onDone={()=>setRevealed(true)}/>
        {revealed&&(
          <motion.div initial={{opacity:0,y:-4}} animate={{opacity:1,y:0}}
            transition={{type:"spring",stiffness:350}}
            style={{marginTop:"0.7rem",textAlign:"right"}}>
            <motion.button whileHover={{y:-2}} whileTap={{scale:0.95}}
              onClick={()=>setRotations(3)}
              style={{padding:"0.5rem 1.2rem",background:pal.sage,border:"none",
                borderRadius:9,color:"#fff",fontSize:"0.97rem",fontWeight:700,cursor:"pointer"}}>
              Continue × i →
            </motion.button>
          </motion.div>
        )}
      </motion.div>
    )}

    {rotations===4&&!done&&(
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
        {/* Summary: the key insight */}
        <div style={{borderRadius:14,overflow:"hidden",marginBottom:"0.9rem",
          boxShadow:dark?"0 4px 24px rgba(0,0,0,0.4)":"0 4px 20px rgba(0,0,0,0.1)"}}>
          <div style={{background:pal.sage,padding:"0.8rem 1.1rem"}}>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",
              color:"#fff",fontWeight:800,lineHeight:1.4}}>
              × i is a rotation operator, not "imaginary" at all.
            </div>
          </div>
          <div style={{background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.06)",
            padding:"0.9rem 1.1rem",border:`1.5px solid ${pal.sage}`,borderTop:"none",
            fontSize:"1.18rem",color:pal.ink,lineHeight:1.9}}>
            Every multiplication by i turns the number 90° counterclockwise, and four turns
            is 360°, straight back to the start.
            <br/>
            Which is why i turns up everywhere in physics and engineering:{" "}
            <strong style={{color:pal.sageT}}>rotation is everywhere.</strong>{" "}
            Electrical circuits, signal processing, quantum mechanics all use × i.
          </div>
        </div>

        {/* Four turns return to the start, so the powers of i cycle with
            period 4 and only n mod 4 matters. That is the fact worth writing
            in a notebook, and without it a reader is left with a picture of
            the rotation and no way to answer "what is i²⁷". Verified:
            27 = 4·6 + 3, and i³ = −i. */}
        <div style={{borderRadius:16,padding:"1.1rem 1.2rem",marginBottom:"0.9rem",
          border:`2px solid ${pal.sand}`,background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",fontWeight:800,
            letterSpacing:"0.1em",textTransform:"uppercase",color:pal.sandT,marginBottom:"0.5rem"}}>
            What that closed circle is worth
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.55rem",fontWeight:700,
            color:pal.ink,lineHeight:1.4,marginBottom:"0.8rem"}}>
            Four turns come home, so the powers of i{" "}
            <span style={{color:pal.sandT}}>only ever have four values.</span>
          </div>
          <div style={{display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:"0.45rem",marginBottom:"0.85rem"}}>
            {[
              {p:"i¹",v:"i",col:pal.sage},
              {p:"i²",v:"−1",col:"#A32D2D"},
              {p:"i³",v:"−i",col:pal.sand},
              {p:"i⁴",v:"1",col:pal.warm},
            ].map(({p,v,col},k)=>(
              <div key={k} style={{borderRadius:11,padding:"0.6rem 0.3rem",textAlign:"center",
                border:`2px solid ${col}`,background:dark?`${col}14`:`${col}09`}}>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.05rem",fontWeight:800,
                  color:pal.ink2}}>{p}</div>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",fontWeight:800,
                  color:col,lineHeight:1.2}}>{v}</div>
              </div>
            ))}
          </div>
          <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.8}}>
            After that it repeats forever, so to evaluate any power you only need{" "}
            <b style={{color:pal.sandT}}>the remainder of n divided by 4</b>. For{" "}
            <b style={{color:pal.warmT}}>i²⁷</b>: 27 leaves remainder 3, so it is{" "}
            <b style={{color:pal.sandT}}>−i</b>, and you never multiplied anything twenty-seven
            times.
          </div>
          <div style={{marginTop:"0.6rem",fontSize:"1.18rem",color:pal.ink2,lineHeight:1.8}}>
            That is what a rotation of a whole turn buys you in general: anything that comes back
            to where it started lets you throw away the laps and keep only the leftover.
          </div>
        </div>

        {/* A button label has to say what the button DOES rather than report
            the reader's state of mind: this click closes the slide and opens
            the way on. */}
        <motion.button whileHover={{y:-2}} whileTap={{scale:0.96}}
          onClick={()=>setDone(true)}
          style={{width:"100%",padding:"0.85rem",background:pal.sage,border:"none",
            borderRadius:12,color:"#fff",fontSize:"1.05rem",fontWeight:700,cursor:"pointer",
            boxShadow:`0 4px 16px ${pal.sage}44`}}>
          Finish this slide →
        </motion.button>
      </motion.div>
    )}

    {done&&(
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.2}}>
        <SlideVerdict dark={dark}/>
        <LevelBadge dark={dark} label="× i = rotate 90° counterclockwise"/>
        <Next dark={dark} onClick={next}/>
      </motion.div>
    )}
  </>
}


// ── CxSlide3: building the a+bi notation ─────────────────────────────────────
// Starts from two independent numbers: two coordinates are needed.
function CxSlide3({next, dark}) {
  const pal = P(dark)
  const [a, setA] = useState(3)
  const [b, setB] = useState(2)
  const [phase, setPhase] = useState(0)
  const [ans, setAns] = useState(null)
  const ok = ans === 0

  // The box is 216 tall rather than 200 so both end stops of the b track
  // stay inside it. At 200, with the origin at 100 and 24px per unit, b = −4
  // puts the point's centre at y = 196 and its lower half outside the
  // viewBox, so the dot being dragged is sliced off at the track's end stop.
  // 216 gives both extremes the 8px the marker needs.
  const W=260, H=216, cx=W/2, cy=H/2, sc=24
  const px = cx+a*sc, py = cy-b*sc
  const modulus = Math.sqrt(a*a+b*b)
  const arg = Math.atan2(b,a)*180/Math.PI

  useEffect(()=>{
    if(phase===0) return piPresence("exploring",7000)
    return ()=>piSilence()
  },[phase])

  return <>
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:"i opened a second direction, so every number now needs two coordinates." },
    ]}/>
    <motion.div initial={{opacity:0,y:-10}} animate={{opacity:1,y:0}} transition={{duration:0.4}}>
      <SlideEyebrow dark={dark} color={pal.warm}>The Complex Plane</SlideEyebrow>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.05rem",fontWeight:800,letterSpacing:"-0.015em",
        color:pal.ink,lineHeight:1.28,marginBottom:"0.6rem"}}>
        Two worlds, one point.
      </div>
    </motion.div>

    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.15,duration:0.4}}
      style={{marginBottom:"0.9rem",display:"flex",flexDirection:"column",gap:"0.5rem"}}>
      <div style={{padding:"0.75rem 0.9rem",borderRadius:10,
        background:dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.02)",
        border:`1px solid ${pal.bdr}`,fontSize:"1.18rem",color:pal.ink,lineHeight:1.8}}>
        Real numbers all sit on one <strong style={{color:pal.warmT}}>horizontal line</strong>.
        i went and stood <strong style={{color:pal.sageT}}>perpendicular</strong> to it, above and below.
        <br/>
        So you need <strong>two numbers</strong> to locate a point here: how far right
        (<strong style={{color:pal.warmT}}>a</strong>) and how far up (<strong style={{color:pal.sageT}}>b</strong>).
      </div>
      <div style={{padding:"0.75rem 0.9rem",borderRadius:10,
        background:dark?"rgba(200,96,42,0.08)":"rgba(200,96,42,0.05)",
        border:`1.5px solid ${pal.warm}44`,fontSize:"1.18rem",color:pal.ink,lineHeight:1.8}}>
        Writing <strong style={{color:pal.warmT}}>a</strong>+<strong style={{color:pal.sageT}}>b</strong>i
        {" "}is the compact form of{" "}
        <em>({" "}<strong style={{color:pal.warmT}}>a</strong>{" "}steps real,{" "}
        <strong style={{color:pal.sageT}}>b</strong>{" "}steps imaginary)</em>.
        The <strong style={{color:pal.sageT}}>i</strong> is a tag saying "this coordinate is vertical".
      </div>
      {/* "Move the sliders and notice how a moves it horizontally and b
          vertically" describes exactly what the two coloured tracks below
          already do on contact. Two words instead. */}
      <div style={{display:"inline-flex",alignItems:"center",gap:"0.5rem",alignSelf:"flex-start",
        fontFamily:"'DM Mono',monospace",fontSize:"0.92rem",fontWeight:800,
        letterSpacing:"0.08em",textTransform:"uppercase",color:pal.warmT,
        background:dark?`${pal.warm}22`:`${pal.warm}12`,border:`1.5px solid ${pal.warm}`,
        borderRadius:20,padding:"0.36rem 0.95rem"}}>
        <motion.span animate={{x:[0,5,0]}}
          transition={{duration:1.5,repeat:Infinity,ease:"easeInOut"}}
          style={{display:"inline-block"}}>↔</motion.span>
        Move a and b
      </div>
      {/* The two tracks say what to move; this says what moving them
          settles. What they settle is that a and b are genuinely independent,
          which is the reason one number needs two coordinates at all, and
          that r and θ are not extra data but the same point read a second
          way. */}
      <div style={{marginTop:"0.7rem",fontSize:"1.18rem",color:pal.ink2,lineHeight:1.8}}>
        Move one track and watch the other readout: <b style={{color:pal.warmT}}>a</b> and{" "}
        <b style={{color:pal.sageT}}>b</b> never budge each other, which is why one complex number
        genuinely needs two numbers. But watch{" "}
        <b style={{color:pal.sandT}}>r</b> and <b style={{color:pal.sandT}}>θ</b> below: they both
        move whichever track you touch, because they are the same point described a different way.
      </div>
    </motion.div>

    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.35,duration:0.4}}
      style={{background:dark?"#1a1510":"#faf7f2",border:`2px solid ${pal.warm}44`,
        boxShadow:dark?`0 6px 24px rgba(0,0,0,0.35)`:`0 6px 20px ${pal.warm}12`,
        borderRadius:16,padding:"1rem",marginBottom:"0.9rem"}}>
      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"0.7rem",marginBottom:"0.8rem"}}>
        {[
          {label:"a · real · horizontal",val:a,set:setA,col:pal.warm},
          {label:"b · imaginary · vertical",val:b,set:setB,col:pal.sage}
        ].map(({label,val,set,col})=>(
          <div key={label}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.98rem",color:col,fontWeight:800,marginBottom:"0.3rem"}}>
              {label} = <motion.strong key={val} initial={{scale:1.35,opacity:0.6}} animate={{scale:1,opacity:1}} transition={{duration:0.18}} style={{display:"inline-block",fontSize:"1.4rem"}}>{val}</motion.strong>
            </div>
            <DragTrack dark={dark} value={val} min={-4} max={4} step={1} col={col}
              onChange={v=>{set(v);setPhase(p=>Math.max(p,1))}}/>
          </div>
        ))}
      </div>

      <div style={{display:"flex",gap:"0.8rem",alignItems:"flex-start",flexWrap:"wrap"}}>
        <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{flex:"1 1 200px",maxWidth:280}}>
          <Axes ox={cx} oy={cy} W={W} H={H} sx={sc} sy={sc} dark={dark} xLabel="Re" yLabel="Im"/>
          {/* a component */}
          <line x1={cx} y1={py} x2={px} y2={py} stroke={pal.warm} strokeWidth={2} strokeDasharray="4,3"/>
          <text x={(cx+px)/2} y={py+(b>=0?16:-7)} fontSize={14} fontFamily="DM Mono"
            fill={pal.warm} textAnchor="middle" fontWeight={700}>a={a}</text>
          {/* b component */}
          <line x1={px} y1={cy} x2={px} y2={py} stroke={pal.sage} strokeWidth={2} strokeDasharray="4,3"/>
          {/* These two labels pick their side from the room left in the
              viewBox, not from the sign of a or b. Placed by sign alone they
              land outside it at the ends of the tracks: at a=4 the "b="
              caption starts at x=239 on a 260-wide box, and at b=4 the
              point's own a+bi label, the one label that names the number, is
              drawn above the top edge, at exactly the corner the sliders
              invite a drag to. */}
          <text x={px > W-52 ? px-13 : px + (a>=0 ? 13 : -34)} y={(cy+py)/2+5}
            fontSize={14} fontFamily="DM Mono"
            textAnchor={px > W-52 ? "end" : "start"}
            fill={pal.sage} fontWeight={700}>b={b}</text>
          {/* Two sand readout cards beside this plot announce "distance from
              0" and "angle from real axis", so both marks are drawn and both
              carry their letter in the sand those cards wear: a number can be
              matched to its picture by colour alone. With no arc in the
              picture, θ is a number the reader has to take on trust. The
              modulus line is at full strength because it is a quantity being
              read, not a construction line. */}
          {(a!==0||b!==0)&&(()=>{
            const AR = 26, rad = Math.atan2(b,a)
            const ex = cx+AR*Math.cos(rad), ey = cy-AR*Math.sin(rad)
            return <g style={{pointerEvents:"none"}}>
              <path d={`M${cx+AR},${cy} A${AR},${AR} 0 0,${b>=0?0:1} ${ex.toFixed(1)},${ey.toFixed(1)}`}
                fill="none" stroke={pal.sand} strokeWidth={2.5}/>
              <text x={cx+(AR+13)*Math.cos(rad/2)} y={cy-(AR+13)*Math.sin(rad/2)+5}
                fontSize={14} fontFamily="DM Mono" fill={pal.sand} fontWeight={700}
                textAnchor="middle">θ</text>
            </g>
          })()}
          {/* modulus */}
          <line x1={cx} y1={cy} x2={px} y2={py} stroke={pal.sand} strokeWidth={2.5} opacity={0.85}/>
          {(a!==0||b!==0)&&(()=>{
            const rad = Math.atan2(b,a)
            return <text x={(cx+px)/2 - 12*Math.sin(rad)} y={(cy+py)/2 - 12*Math.cos(rad)+5}
              fontSize={14} fontFamily="DM Mono" fill={pal.sand} fontWeight={700}
              textAnchor="middle" style={{pointerEvents:"none"}}>r</text>
          })()}
          <circle cx={px} cy={py} r={8} fill={pal.warm} stroke="#fff" strokeWidth={2}
            style={{transition:"cx 0.2s, cy 0.2s"}}/>
          <text x={px + (px > W-64 ? -13 : 13)} y={py + (py < 24 ? 24 : -11)}
            fontSize={19} fontFamily="Fraunces,serif"
            textAnchor={px > W-64 ? "end" : "start"}
            fill={pal.warm} fontWeight={700}>
            {a}{b>=0?"+":"−"}{Math.abs(b)}i
          </text>
        </svg>

        <div style={{flex:"1 1 90px",display:"flex",flexDirection:"column",gap:"0.45rem"}}>
          <div style={{borderRadius:10,overflow:"hidden",border:`1.5px solid ${pal.warm}44`}}>
            <div style={{background:dark?`${pal.warm}18`:`${pal.warm}0a`,padding:"0.45rem 0.7rem",
              borderBottom:`1px solid ${pal.warm}33`}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",color:pal.warmT,fontWeight:800}}>real part</div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.8rem",color:pal.warmT,fontWeight:800}}>{a}</div>
            </div>
            <div style={{background:dark?`${pal.sage}18`:`${pal.sage}0a`,padding:"0.45rem 0.7rem"}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",color:pal.sageT,fontWeight:800}}>imaginary part</div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.8rem",color:pal.sageT,fontWeight:800}}>{b}</div>
            </div>
          </div>
          <div style={{padding:"0.5rem 0.7rem",borderRadius:10,
            background:dark?"rgba(168,137,62,0.1)":"rgba(168,137,62,0.06)",
            border:`1.5px solid ${pal.sand}44`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",color:pal.sandT,fontWeight:800,marginBottom:"0.25rem"}}>distance from 0</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.sandT,lineHeight:1.6}}>
              √(a²+b²) = √({a*a}+{b*b}) = <strong style={{fontSize:"1.5rem"}}>{modulus.toFixed(2)}</strong>
            </div>
          </div>
          <div style={{padding:"0.5rem 0.7rem",borderRadius:10,
            background:dark?"rgba(168,137,62,0.1)":"rgba(168,137,62,0.06)",
            border:`1.5px solid ${pal.sand}44`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",color:pal.sandT,fontWeight:800,marginBottom:"0.25rem"}}>angle from real axis</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:pal.sandT,lineHeight:1.6}}>
              θ = atan2(b,a) = <strong style={{fontSize:"1.5rem"}}>{arg.toFixed(1)}°</strong>
            </div>
          </div>
        </div>
      </div>
    </motion.div>

    {phase>=1&&(
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.2}}
        style={{marginBottom:"0.9rem"}}>
        <div style={{borderRadius:14,overflow:"hidden",
          boxShadow:dark?"0 4px 20px rgba(0,0,0,0.3)":"0 4px 16px rgba(0,0,0,0.08)"}}>
          {/* The side panel has been printing r and θ live since the first
              drag, so polar form is not a new description, it is the one the
              reader has been watching. That leads, and the two names follow
              as labels. Opening on "there is a second way" announces a new
              system and then defines two of them, and polar form arrives as
              vocabulary. No claim moves either way. */}
          <div style={{background:pal.sand,padding:"0.7rem 1rem"}}>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",color:"#fff",
              fontWeight:800,lineHeight:1.4}}>
              A second way to name that point, and you have been reading it all along.
            </div>
          </div>
          <div style={{background:dark?"rgba(168,137,62,0.1)":"rgba(168,137,62,0.06)",
            padding:"0.9rem 1rem",border:`1.5px solid ${pal.sand}`,borderTop:"none",
            fontSize:"1.18rem",color:pal.ink,lineHeight:1.85}}>
            Those two readouts, the distance and the angle, fix the point just as tightly as a
            and b do. Nobody said so, because the thing had not been handed its name yet.
            <br/>
            <em>(a steps right, b steps up)</em> is the <strong>Cartesian form</strong> a+bi.{" "}
            <em>(distance r from the origin, at angle θ)</em> is the{" "}
            <strong style={{color:pal.sandT}}>polar form</strong>.
            <br/>
            Same point, two languages.
            <div style={{display:"flex",gap:"0.6rem",marginTop:"0.7rem",flexWrap:"wrap"}}>
              <div style={{padding:"0.5rem 0.9rem",borderRadius:9,
                background:dark?"rgba(200,96,42,0.12)":"rgba(200,96,42,0.07)",
                border:`1.5px solid ${pal.warm}`,fontFamily:"'Fraunces',serif",
                fontSize:"1.35rem",color:pal.warmT,fontWeight:800}}>
                a+bi &nbsp;<span style={{fontWeight:400,fontSize:"1.05rem",color:pal.ink2}}>Cartesian</span>
              </div>
              <div style={{padding:"0.5rem 0.9rem",borderRadius:9,
                background:dark?"rgba(168,137,62,0.12)":"rgba(168,137,62,0.07)",
                border:`1.5px solid ${pal.sand}`,fontFamily:"'Fraunces',serif",
                fontSize:"1.35rem",color:pal.sandT,fontWeight:800}}>
                r·e<sup>iθ</sup> &nbsp;<span style={{fontWeight:400,fontSize:"1.05rem",color:pal.ink2}}>polar</span>
              </div>
            </div>
            <div style={{marginTop:"0.7rem",fontSize:"1.16rem",color:pal.ink2,lineHeight:1.7}}>
              r is the distance you already computed, θ is the angle. Where r·e<sup>iθ</sup>{" "}
              comes from is the next slide's job.
            </div>
          </div>
        </div>
      </motion.div>
    )}

    {/* The addition rule goes in before the question below, which asks the
        reader to ADD two complex numbers. Left out, it would be explained
        only afterwards, inside that answer's own explanation. It arrives with
        the observation that matters: the two axes never talk to each other
        under addition, which is precisely why the next slide about
        multiplication is a different story. */}
    {phase>=1&&(
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.25}}
        style={{borderRadius:16,padding:"1.1rem 1.2rem",marginBottom:"0.9rem",
          border:`2px solid ${pal.sage}`,background:dark?`${pal.sage}14`:`${pal.sage}0a`}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",fontWeight:800,
          letterSpacing:"0.1em",textTransform:"uppercase",color:pal.sageT,marginBottom:"0.5rem"}}>
          Adding two of them
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:700,
          color:pal.ink,lineHeight:1.4,marginBottom:"0.7rem"}}>
          The two directions <span style={{color:pal.sageT}}>never interfere.</span>
        </div>
        <div style={{textAlign:"center",padding:"0.2rem 0 0.6rem"}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",fontWeight:800,
            color:pal.ink,lineHeight:1.4,letterSpacing:"-0.015em"}}>
            (<span style={{color:pal.warmT}}>a</span>+<span style={{color:pal.sageT}}>b</span>i) +
            (<span style={{color:pal.warmT}}>c</span>+<span style={{color:pal.sageT}}>d</span>i) ={" "}
            (<span style={{color:pal.warmT}}>a+c</span>) + (<span style={{color:pal.sageT}}>b+d</span>)i
          </div>
        </div>
        <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.8}}>
          Horizontal steps add to horizontal steps, vertical to vertical, and neither one can
          ever leak into the other. That is exactly{" "}
          <b style={{color:pal.sageT}}>vector addition</b>, tip to tail, the same move you already
          make with forces in physics.
        </div>
        <div style={{marginTop:"0.6rem",fontSize:"1.18rem",color:pal.ink2,lineHeight:1.8}}>
          Which is why addition is the boring operation here and nothing new was invented for it.
          Multiplication is where the two axes finally mix, and that is the next slide.
        </div>
      </motion.div>
    )}

    {phase>=1&&(
      <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}} style={{marginBottom:"0.9rem"}}>
        {/* `listen`: the addition rule is stated in the card directly above
            this question, so what is being checked is whether it was read
            rather than whether it can be derived. */}
        <SlideMCQ dark={dark} topic="Adding two complex numbers" flavour="listen"
          bridge="The card above claimed the horizontal and the vertical never leak into each other, and addition is where that claim is cheapest to test."
          coachTip="Each of these numbers is a pair of coordinates with an i marking which is which: the i is a label, not a factor, so nothing gets multiplied."
          prompt={<>You have <strong>3+2i</strong> and <strong>1+4i</strong>. What is their sum?</>}
          options={["4+6i","3+8i","4+2i","3+6i"]}
          correct={0}
          hint="There are four numbers in front of you and only two slots in the answer. Decide which numbers belong in which slot before you add anything at all."
          explanation={<>
            <ExFacts dark={dark} accent={pal.sand} items={[
              {term:"3 + 1 = 4", does:"The real parts", note:"the horizontal coordinate of the sum", color:pal.warmT},
              {term:"2 + 4 = 6", does:"The imaginary parts", note:"the vertical one, so the sum is 4+6i", color:pal.sageT},
            ]}/>
            <ExNote dark={dark} accent={pal.sand} label="Where you have met this before">
              In the plane this is tip-to-tail, exactly like adding force vectors in physics.
            </ExNote>
          </>}
          takeaway={<>Under addition a complex number behaves as two independent numbers travelling together. All the interesting behaviour is in multiplication.</>}
          onDone={()=>setAns(0)}/>
      </motion.div>
    )}

    {ok&&(
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
        <SlideVerdict dark={dark}/>
        <LevelBadge dark={dark} label="a+bi = point (a horizontal, b vertical)"/>
        <Next dark={dark} onClick={next}/>
      </motion.div>
    )}
  </>
}

// ── CxSlide4: multiplication, derive the rule ─────────────────────────────────
// Shows the algebra, then the graph as visual confirmation.
function CxSlide4({next, dark}) {
  const pal = P(dark)
  const [r1, setR1] = useState(2)
  const [th1, setTh1] = useState(30)
  const [r2, setR2] = useState(2)
  const [th2, setTh2] = useState(45)
  const [phase, setPhase] = useState(0)
  const [dragging, setDragging] = useState(null) // 'z1' | 'z2' | null
  const [dragged, setDragged] = useState(false)
  const [ans, setAns] = useState(null)
  const ok = ans === 1
  const svgRef = useRef(null)

  const toRad = d => d*Math.PI/180
  const W=280, H=240, cx=W/2, cy=H/2, sc=24
  const z1x=cx+r1*Math.cos(toRad(th1))*sc, z1y=cy-r1*Math.sin(toRad(th1))*sc
  const z2x=cx+r2*Math.cos(toRad(th2))*sc, z2y=cy-r2*Math.sin(toRad(th2))*sc
  const zpr=r1*r2, zpth=th1+th2
  const zpx=cx+zpr*Math.cos(toRad(zpth))*sc, zpy=cy-zpr*Math.sin(toRad(zpth))*sc
  const inBounds = zpr*sc < 120 && isFinite(zpx) && isFinite(zpy)

  function arcPath(cx,cy,r,startDeg,endDeg){
    const s=toRad(startDeg), e=toRad(endDeg)
    const x1=cx+r*Math.cos(s), y1=cy-r*Math.sin(s)
    const x2=cx+r*Math.cos(e), y2=cy-r*Math.sin(e)
    const large=Math.abs(endDeg-startDeg)>180?1:0
    return `M${cx},${cy} L${x1.toFixed(1)},${y1.toFixed(1)} A${r},${r} 0 ${large},0 ${x2.toFixed(1)},${y2.toFixed(1)} Z`
  }

  function svgPoint(e){
    const svgEl = svgRef.current
    const pt = svgEl.createSVGPoint()
    pt.x = e.clientX; pt.y = e.clientY
    return pt.matrixTransform(svgEl.getScreenCTM().inverse())
  }

  useEffect(()=>{
    if(!dragging) return
    function onMove(e){
      const p = svgPoint(e)
      const dx = p.x-cx, dy = cy-p.y
      let ang = Math.atan2(dy,dx)*180/Math.PI
      if(ang<0) ang += 360
      ang = Math.round(ang/15)*15 % 360
      let rad = Math.round(Math.sqrt(dx*dx+dy*dy)/sc)
      rad = Math.min(4, Math.max(1, rad))
      if(dragging==='z1'){ setR1(rad); setTh1(ang) } else { setR2(rad); setTh2(ang) }
      setPhase(1); setDragged(true)
    }
    function onUp(){ setDragging(null) }
    window.addEventListener("pointermove", onMove)
    window.addEventListener("pointerup", onUp)
    return () => {
      window.removeEventListener("pointermove", onMove)
      window.removeEventListener("pointerup", onUp)
    }
  },[dragging])

  useEffect(()=>{
    if(phase===0) return piPresence("exploring",7000)
    return ()=>piSilence()
  },[phase])

  return <>
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:"The dashed product dot isn't moving randomly. Find the pattern." },
    ]}/>
    <motion.div initial={{opacity:0,y:-10}} animate={{opacity:1,y:0}} transition={{duration:0.4}}>
      <SlideEyebrow dark={dark} color={pal.sage}>Multiplication</SlideEyebrow>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.05rem",fontWeight:800,letterSpacing:"-0.015em",
        color:pal.ink,lineHeight:1.28,marginBottom:"0.5rem"}}>
        Multiply two complex numbers with your hands.
      </div>
      {/* Four lines naming which dots to drag, where they are and what to
          watch is stage direction. The question survives at size; the
          instruction is a pill, and the dots already carry grab cursors. */}
      <div style={{fontSize:"1.35rem",color:pal.ink,lineHeight:1.6,fontWeight:600,
        marginBottom:"0.55rem"}}>
        What decides the length and angle of{" "}
        <strong style={{color:pal.sandT}}>z₁·z₂</strong>?
      </div>
      <div style={{display:"inline-flex",alignItems:"center",gap:"0.5rem",marginBottom:"0.9rem",
        fontFamily:"'DM Mono',monospace",fontSize:"0.92rem",fontWeight:800,
        letterSpacing:"0.08em",textTransform:"uppercase",color:pal.sageT,
        background:dark?`${pal.sage}22`:`${pal.sage}12`,border:`1.5px solid ${pal.sage}`,
        borderRadius:20,padding:"0.36rem 0.95rem"}}>
        <motion.span animate={{rotate:[0,20,-20,0]}}
          transition={{duration:1.6,repeat:Infinity,ease:"easeInOut"}}
          style={{display:"inline-block"}}>✥</motion.span>
        Drag z₁ and z₂
      </div>
      {/* The playground says which dots to drag; this says what the dragging
          settles. It settles the whole slide: the product's length and angle
          depend on the two inputs in two completely different ways, and the
          two readouts below are what prove it. */}
      {/* The two experiments and what they settle are what teaching this
          playground needs. Choreography such as "keep one hand on a dot" is
          not, for two dots that already carry grab cursors and a pill above
          them. */}
      <div style={{fontSize:"1.18rem",color:pal.ink2,lineHeight:1.8,marginBottom:"0.9rem"}}>
        Lengthen a vector without turning it, then turn one without lengthening it, watching the{" "}
        <b style={{color:pal.sandT}}>two readouts under the graph</b>. The two effects never mix,
        and that separation is the rule this slide is named after.
      </div>
    </motion.div>

    {/* Playground: it leads, it does not follow */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.15,duration:0.4}}
      style={{background:dark?"#1a1510":"#faf7f2",
        border:`2px solid ${pal.sage}44`,borderRadius:16,
        boxShadow:dark?`0 6px 24px rgba(0,0,0,0.35)`:`0 6px 20px ${pal.sage}12`,
        padding:"1.1rem",marginBottom:"0.9rem"}}>

      <svg ref={svgRef} viewBox={`0 0 ${W} ${H}`} width="100%"
        style={{display:"block",maxWidth:320,margin:"0 auto 0.4rem"}}>
        <Axes ox={cx} oy={cy} W={W} H={H} sx={sc} sy={sc} dark={dark} xLabel="Re" yLabel="Im"/>
        {th1>0&&<path d={arcPath(cx,cy,22,0,th1)} fill={pal.warm} opacity={0.25}/>}
        {th2>0&&<path d={arcPath(cx,cy,34,0,th2)} fill={pal.sage} opacity={0.25}/>}
        {/* A single SVG arc cannot describe more than a full turn, so past
            360° this wedge draws back to front: θ₁=θ₂=345° is a 690° sweep
            rendered as a 330° one going the wrong way. The wedge is a reading
            aid for "the angles added up to this"; past a full lap the reduced
            angle under the readout says it instead. */}
        {inBounds&&zpth>0&&zpth<=360&&<path d={arcPath(cx,cy,46,0,zpth)} fill={pal.sand} opacity={0.18}/>}
        {th1>3&&<text x={cx+28*Math.cos(toRad(th1/2))}
          y={cy-28*Math.sin(toRad(th1/2))+4}
          fontSize={14} fontWeight="bold" fontFamily="DM Mono" fill={pal.warm} textAnchor="middle">{th1}°</text>}
        {th2>3&&<text x={cx+40*Math.cos(toRad(th2/2))}
          y={cy-40*Math.sin(toRad(th2/2))+4}
          fontSize={14} fontWeight="bold" fontFamily="DM Mono" fill={pal.sage} textAnchor="middle">{th2}°</text>}
        {inBounds&&zpth>3&&zpth<=360&&
          <text x={cx+52*Math.cos(toRad(zpth/2))}
            y={cy-52*Math.sin(toRad(zpth/2))+4}
            fontSize={15} fontWeight="bold" fontFamily="DM Mono" fill={pal.sand} textAnchor="middle">{zpth}°</text>}
        <line x1={cx} y1={cy} x2={z1x} y2={z1y} stroke={pal.warm} strokeWidth={4}/>
        <circle cx={z1x} cy={z1y} r={14} fill="transparent"
          onPointerDown={e=>{e.stopPropagation();setDragging("z1")}}
          style={{cursor:dragging==="z1"?"grabbing":"grab",touchAction:"none"}}/>
        <circle cx={z1x} cy={z1y} r={8} fill={pal.warm} stroke="#fff" strokeWidth={2.5}
          style={{pointerEvents:"none"}}/>
        <text x={z1x+14} y={z1y-8} fontSize={18} fontFamily="DM Mono"
          fill={pal.warm} fontWeight={700} style={{pointerEvents:"none"}}>z₁</text>
        <line x1={cx} y1={cy} x2={z2x} y2={z2y} stroke={pal.sage} strokeWidth={4}/>
        <circle cx={z2x} cy={z2y} r={14} fill="transparent"
          onPointerDown={e=>{e.stopPropagation();setDragging("z2")}}
          style={{cursor:dragging==="z2"?"grabbing":"grab",touchAction:"none"}}/>
        <circle cx={z2x} cy={z2y} r={8} fill={pal.sage} stroke="#fff" strokeWidth={2.5}
          style={{pointerEvents:"none"}}/>
        <text x={z2x+14} y={z2y-8} fontSize={18} fontFamily="DM Mono"
          fill={pal.sage} fontWeight={700} style={{pointerEvents:"none"}}>z₂</text>
        {inBounds&&<>
          <line x1={cx} y1={cy} x2={zpx} y2={zpy}
            stroke={pal.sand} strokeWidth={4.5} strokeDasharray="7,4"/>
          <circle cx={zpx} cy={zpy} r={10} fill={pal.sand} stroke="#fff" strokeWidth={3}/>
          <text x={zpx+15} y={zpy-9} fontSize={18} fontFamily="DM Mono"
            fill={pal.sand} fontWeight={700}>z₁z₂</text>
        </>}
        {!inBounds&&<text x={cx} y={H-10} fontSize={14} fontWeight="bold" fontFamily="DM Mono"
          fill={pal.ink2} textAnchor="middle">reduce r₁ or r₂</text>}
      </svg>
      <div style={{textAlign:"center",fontFamily:"'DM Mono',monospace",fontSize:"1rem",
        fontWeight:700,color:pal.ink2,marginBottom:"0.8rem"}}>
        {dragged ? "or fine-tune with the sliders:" : "or use the sliders:"}
      </div>

      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"0.6rem",marginBottom:"0.9rem"}}>
        {[
          {label:"r₁",val:r1,type:"r1",min:1,max:4,step:1,col:pal.warm},
          {label:"θ₁",val:th1,type:"th1",min:0,max:345,step:15,col:pal.warm,unit:"°"},
          {label:"r₂",val:r2,type:"r2",min:1,max:4,step:1,col:pal.sage},
          {label:"θ₂",val:th2,type:"th2",min:0,max:345,step:15,col:pal.sage,unit:"°"},
        ].map(({label,val,type:t,min,max,step=1,col,unit=""})=>(
          <div key={label}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",
              color:col,fontWeight:800,marginBottom:"0.25rem"}}>
              {label} = <motion.strong key={val} initial={{scale:1.35,opacity:0.6}} animate={{scale:1,opacity:1}} transition={{duration:0.18}} style={{display:"inline-block",fontSize:"1.4rem"}}>{val}{unit}</motion.strong>
            </div>
            <DragTrack dark={dark} value={val} min={min} max={max} step={step} col={col}
              onChange={v=>{
                if(t==='r1') setR1(v)
                if(t==='r2') setR2(v)
                if(t==='th1') setTh1(v)
                if(t==='th2') setTh2(v)
                setPhase(1)
              }}/>
          </div>
        ))}
      </div>

      {/* Live result: always visible, updates instantly */}
      <motion.div key={`${zpr}-${zpth}`}
        initial={{opacity:0.8,scale:0.99}} animate={{opacity:1,scale:1}}
        transition={{duration:0.1}}
        style={{borderRadius:12,overflow:"hidden",
          border:`2px solid ${pal.sand}`,
          boxShadow:dark?`0 3px 16px ${pal.sand}22`:`0 3px 12px ${pal.sand}18`}}>
        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr"}}>
          {/* The panel shows the two inputs and the one output and says
              nothing about how they are related: the relation is the thing
              left for the hands to find, and the card below names what was
              found. Headers reading "|z₁z₂| = r₁×r₂" and "angle = θ₁+θ₂" hand
              the rule over on arrival, before a single dot has been
              dragged. */}
          {/* In the picture above, warm is z₁, sage is z₂ and sand is the
              product: the dashed product vector, its dot and its angle wedge
              are all sand. Both readouts are therefore sand, because both
              describe the same sand object. An "angle of z₁z₂" card drawn in
              sage wears the colour of z₂ and sends a reader matching number
              to mark by colour alone to the wrong vector. The two input lines
              under them take their own vectors' colours for the same reason,
              which also makes the pairing visible without reading the
              subscripts. They clear the 1.15rem floor, since these are live
              values the reader is told in as many words to watch. */}
          <div style={{padding:"0.8rem 1rem",
            background:dark?`${pal.sand}18`:`${pal.sand}0a`,
            borderRight:`1px solid ${pal.sand}44`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.05rem",
              color:pal.sandT,fontWeight:800,marginBottom:"0.25rem"}}>
              length of z₁z₂
            </div>
            <motion.div key={zpr} initial={{scale:1.3}} animate={{scale:1}}
              transition={{type:"spring",stiffness:420,damping:17}}
              style={{fontFamily:"'Fraunces',serif",fontSize:"2.4rem",
              color:pal.sandT,fontWeight:800,lineHeight:1.05}}>
              {zpr}
            </motion.div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.15rem",
              color:pal.ink2,marginTop:"0.25rem"}}>
              <span style={{color:pal.warm,fontWeight:700}}>r₁ = {r1}</span>
              {" · "}
              <span style={{color:pal.sageT,fontWeight:700}}>r₂ = {r2}</span>
            </div>
          </div>
          <div style={{padding:"0.8rem 1rem",
            background:dark?`${pal.sand}10`:`${pal.sand}06`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.05rem",
              color:pal.sandT,fontWeight:800,marginBottom:"0.25rem"}}>
              angle of z₁z₂
            </div>
            <motion.div key={zpth} initial={{scale:1.3}} animate={{scale:1}}
              transition={{type:"spring",stiffness:420,damping:17}}
              style={{fontFamily:"'Fraunces',serif",fontSize:"2.4rem",
              color:pal.sandT,fontWeight:800,lineHeight:1.05}}>
              {zpth}°
            </motion.div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.15rem",
              color:pal.ink2,marginTop:"0.25rem"}}>
              <span style={{color:pal.warm,fontWeight:700}}>θ₁ = {th1}°</span>
              {" · "}
              <span style={{color:pal.sageT,fontWeight:700}}>θ₂ = {th2}°</span>
            </div>
            {/* Past a full turn the readout prints things like 690°, and
                nothing else on screen says that 690° and 330° are the same
                place on the circle, which is the one fact the roots slide
                later leans on. */}
            {zpth>=360&&(
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",
                color:pal.sandT,fontWeight:700,marginTop:"0.3rem"}}>
                same point as {zpth-360}°
              </div>
            )}
          </div>
        </div>
      </motion.div>
    </motion.div>

    {/* Payoff: the rule, named only after the hands have found it */}
    {phase>=1&&(
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}
        style={{marginBottom:"0.9rem"}}>
        <div style={{borderRadius:13,overflow:"hidden",
          boxShadow:dark?"0 4px 20px rgba(168,137,62,0.2)":"0 4px 16px rgba(168,137,62,0.1)"}}>
          <div style={{background:dark?"#1a1006":"#fff8e8",padding:"0.75rem 1.1rem",
            borderBottom:`2px solid ${pal.sand}33`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.92rem",
              color:pal.sandT,fontWeight:800,textTransform:"uppercase",
              letterSpacing:"0.07em",marginBottom:"0.45rem"}}>
              you just found it: here's the name
            </div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.85rem",
              color:pal.ink,lineHeight:1.5,fontWeight:800,letterSpacing:"-0.015em"}}>
              r₁e<sup style={{fontSize:"0.7em"}}>iθ₁</sup>{" "}·{" "}
              r₂e<sup style={{fontSize:"0.7em"}}>iθ₂</sup>{" "}={" "}
              <strong style={{color:pal.sandT}}>r₁r₂</strong>
              {" "}·{" "}e<sup style={{fontSize:"0.7em"}}>i(<strong style={{color:pal.sageT}}>θ₁+θ₂</strong>)</sup>
            </div>
            <div style={{display:"flex",gap:"0.6rem",marginTop:"0.5rem"}}>
              <span style={{padding:"0.25rem 0.7rem",borderRadius:8,
                background:dark?`${pal.sand}30`:`${pal.sand}18`,
                border:`1.5px solid ${pal.sand}`,fontFamily:"'DM Mono',monospace",
                fontSize:"1.02rem",color:pal.sandT,fontWeight:800}}>
                lengths multiply
              </span>
              <span style={{padding:"0.25rem 0.7rem",borderRadius:8,
                background:dark?`${pal.sage}28`:`${pal.sage}15`,
                border:`1.5px solid ${pal.sage}`,fontFamily:"'DM Mono',monospace",
                fontSize:"1.02rem",color:pal.sageT,fontWeight:800}}>
                angles add
              </span>
            </div>
          </div>
          <div style={{background:dark?"#160f04":"#fffdf6",
            padding:"0.85rem 1.1rem",fontFamily:"'Fraunces',serif",
            fontSize:"1.15rem",color:pal.ink,lineHeight:1.9}}>
            <span style={{color:pal.ink2,fontSize:"1.15rem"}}>Why: expand it, and the trig addition formulas do the rest.</span>
            <br/>
            cos θ₁cos θ₂ − sin θ₁sin θ₂ = cos(θ₁+θ₂), and sin θ₁cos θ₂ + cos θ₁sin θ₂ = sin(θ₁+θ₂).
            <br/>
            That's the whole proof. In Cartesian, the same fact is buried inside{" "}
            (a+bi)(c+di) = (ac−bd)+(ad+bc)i: correct, but it hides what's really happening.
          </div>
        </div>

        {/* Euler's formula goes here, where the previous slide's promise
            that "where r·e^(iθ) comes from is the next slide's job" points,
            and directly UNDER the trig identity, because that identity is the
            reason the exponential is the right notation rather than a
            decoration. This slide uses e^(iθ) three times in its own hero
            formula, the next two run De Moivre on it, and the closing toolkit
            lists it among the things the reader now owns, so leaving it
            unstated is a genuine hole. Verified: e^(iθ) is cos θ + i sin θ,
            and at θ = π that is cos π + i sin π, which is −1. */}
        <div style={{borderRadius:16,padding:"1.1rem 1.2rem",marginTop:"0.9rem",
          border:`2px solid ${pal.warm}`,background:dark?`${pal.warm}12`:`${pal.warm}08`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",fontWeight:800,
            letterSpacing:"0.1em",textTransform:"uppercase",color:pal.warmT,marginBottom:"0.5rem"}}>
            So why write a rotation as a power
          </div>
          <div style={{textAlign:"center",padding:"0.3rem 0 0.7rem"}}>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.15rem",fontWeight:800,
              color:pal.ink,lineHeight:1.3,letterSpacing:"-0.02em"}}>
              e<sup style={{fontSize:"0.62em"}}>iθ</sup> ={" "}
              <span style={{color:pal.warmT}}>cos θ</span> +{" "}
              <span style={{color:pal.sageT}}>i sin θ</span>
            </div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",fontWeight:800,
              color:pal.ink2,marginTop:"0.4rem",letterSpacing:"0.12em",textTransform:"uppercase"}}>
              Euler's formula
            </div>
          </div>
          <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.8}}>
            Read the right-hand side as a pair of coordinates and it is the point on the unit
            circle at angle <b style={{color:pal.sandT}}>θ</b>. Multiply that by r and you push
            it out to distance r, so <b style={{color:pal.sandT}}>r·e<sup>iθ</sup></b> is
            "length r, heading θ" written as one symbol.
          </div>
          <div style={{marginTop:"0.65rem",fontSize:"1.2rem",color:pal.ink,lineHeight:1.8}}>
            And the symbol had to be a <b style={{color:pal.warmT}}>power</b>. You have just
            watched two of these multiply while their angles{" "}
            <b style={{color:pal.sageT}}>added</b>, and turning a multiplication into an
            addition of exponents is the one thing powers do:{" "}
            <b style={{color:pal.warmT}}>e<sup>a</sup>·e<sup>b</sup> = e<sup>a+b</sup></b> is
            the same sentence as the trig identity above, in two characters instead of two lines.
          </div>
          <div style={{marginTop:"0.75rem",padding:"0.8rem 1rem",borderRadius:12,
            borderLeft:`5px solid ${pal.sage}`,background:dark?`${pal.sage}16`:`${pal.sage}0c`,
            fontSize:"1.2rem",color:pal.ink,lineHeight:1.75}}>
            Feed it half a turn, θ = π:{" "}
            <b style={{color:pal.sageT}}>e<sup>iπ</sup> = cos π + i sin π = −1</b>. Two quarter
            turns landed you on −1 back on the rotation slide; the same landing now falls out of
            a formula instead of a picture.
          </div>
        </div>
      </motion.div>
    )}

    {phase>=1&&(
      <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}} style={{marginBottom:"0.9rem"}}>
        {/* `work`: the rule has just been named, and the prompt asks for it
            with the sliders untouched, which is the only version of it that
            survives outside this playground. */}
        {/* The tip names what makes the four options hard to separate.
            Saying which quantities combine with which is the rule itself and
            therefore the answer, and the question would be over before the
            options are read. */}
        <SlideMCQ dark={dark} topic="Length and angle of a product" flavour="work"
          bridge="In Cartesian the same product reads (ac−bd)+(ad+bc)i, which is correct and tells you nothing. The rule above takes it apart into a length and a heading."
          coachTip="The four options pair two candidate lengths with two candidate angles, so settling either one of the two numbers throws half of them out."
          prompt={<><strong style={{color:pal.warmT}}>z₁</strong> has length 3, angle 40°.{" "}
            <strong style={{color:pal.sageT}}>z₂</strong> has length 5, angle 80°.
            Without touching the sliders, what is the length and angle of{" "}
            <strong style={{color:pal.sandT}}>z₁·z₂</strong>?</>}
          options={["length = 8,  angle = 120°","length = 15, angle = 120°","length = 15, angle = 3200°","length = 8,  angle = 3200°"]}
          correct={1}
          hint="Read z₂ not as a number but as an instruction you apply to z₁: stretch by this much, then turn by this much. A stretch and a turn are not the same operation, so ask separately what each one does to the length and to the heading."
          explanation={<>
            <ExFacts dark={dark} accent={pal.sand} items={[
              {term:"3 × 5 = 15", does:"Lengths multiply", note:"the two moduli are multiplied together"},
              {term:"40° + 80° = 120°", does:"Angles add", note:"the two arguments are added, never multiplied", color:pal.sageT},
            ]}/>
            <ExNote dark={dark} accent={pal.warm} label="Why polar form exists at all">
              One rule, no algebra. Division is the inverse: lengths divide and angles subtract.
            </ExNote>
          </>}
          takeaway={<>Multiplying by a complex number does two things at once: it scales by r and it rotates by θ. Every use of complex numbers in engineering is really that one sentence.</>}
          onDone={()=>setAns(1)}/>
      </motion.div>
    )}

    {ok&&(
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
        <SlideVerdict dark={dark}/>
        <LevelBadge dark={dark} label="z₁·z₂: lengths multiply, angles add"/>
        <Next dark={dark} onClick={next}/>
      </motion.div>
    )}
  </>
}


// ── CxSlide5: De Moivre, derive it then use it ───────────────────────────────
// The × z run stops at z⁴, halfway, with four lengths and four angles
// already on the plot and both rules visible, and asks for one call: where
// z⁸ ends up. The call is locked in, the remaining four clicks are then
// released, and the arrival IS the verdict. Nothing tells the learner
// whether the call was good until the run says so, so there is a moment it
// is possible to be wrong in.
//
// The four landings are separated by the one thing this slide exists to
// teach, that a full turn brings the direction home and cannot bring the
// length home, so a wrong call is wrong for a reason worth having rather
// than for want of arithmetic.
const CX_LANDINGS = [
  "Back at 1+i, eight turns of 45° is a full circle, so it returns to its start",
  "On the positive real axis, at 16",
  "On the positive real axis, at about 11.3",
  "On the negative real axis, at −16",
]
const CX_CALL_AT = 4        // the run pauses here
const CX_RIGHT_CALL = 1     // index into CX_LANDINGS

function CxSlide5({next, dark}) {
  const pal = P(dark)
  const [power, setPower] = useState(1)
  const [ans, setAns] = useState(null)
  const [call, setCall] = useState(null)        // the landing named
  const [locked, setLocked] = useState(false)   // and committed to
  const [finished, setFinished] = useState(false) // the run reached z⁸ once
  const calledRight = call === CX_RIGHT_CALL
  const atCall = power === CX_CALL_AT && !locked
  const ok = ans === 1

  const r = Math.sqrt(2), theta = 45
  const rn = Math.pow(r,power), thn = theta*power
  const thRad = thn*Math.PI/180
  const W=240, H=200, cx=W/2, cy=H/2
  // The scale is whatever makes the spiral drawn SO FAR fit inside the box,
  // capped at 19 px per unit so the early clicks look unchanged and the plot
  // only ever zooms out. At a fixed 19, with the length growing as (√2)ⁿ,
  // the highlighted dot sits at (120, 252) on a 240×200 viewBox by z⁶ and at
  // (424, 100) by z⁸, so the climax of the slide, z⁸ landing back on the real
  // axis at exactly 16, happens entirely off the plot with the last three
  // clicks showing nothing move.
  const sc = (() => {
    let maxX = 0.001, maxY = 0.001
    for (let k = 1; k <= power; k++) {
      const rk = Math.pow(r,k), a = theta*k*Math.PI/180
      maxX = Math.max(maxX, Math.abs(rk*Math.cos(a)))
      maxY = Math.max(maxY, Math.abs(rk*Math.sin(a)))
    }
    return Math.min(19, (W/2 - 14)/maxX, (H/2 - 12)/maxY)
  })()

  // Step-by-step payoff text, templated with the real numbers of THIS run
  const annotations = [
    null,
    `z¹: still just (1+i), with r=${r.toFixed(2)} and θ=45°. The starting point.`,
    `z²: multiply z by itself. Lengths multiply (${r.toFixed(2)}×${r.toFixed(2)}=${(r*r).toFixed(2)}), angles add (45°+45°=90°).`,
    // These lines say what the picture is showing at that click and no more.
    // Forecasting the finish gives away the call the learner is about to
    // make: "halfway around the spiral" hands over that there is a loop and
    // how long it is, and saying outright that one more click closes it
    // hands over the answer.
    `z³: multiply again. r=${rn.toFixed(2)}, θ=${thn}°.`,
    `z⁴: r=${rn.toFixed(2)}, θ=${thn}°, which has swung the point onto the negative real axis.`,
    `z⁵: r=${rn.toFixed(2)}, θ=${thn}°.`,
    `z⁶: r=${rn.toFixed(2)}, θ=${thn}°.`,
    `z⁷: r=${rn.toFixed(2)}, θ=${thn}°.`,
    // Templating thn into a sentence that also states 360° prints
    // "θ=360° = 360°".
    `z⁸: r=${rn.toFixed(2)}, θ=${thn}°, one whole turn: back on the real axis at exactly 16.`,
  ]

  useEffect(()=>{
    if(power===1) return piPresence("exploring",7000)
    return ()=>piSilence()
  },[power])

  return <>
    {/* Pi frames the task and leaves the conclusion to be earned. Opening on
        "every click is the same multiplication rule, applied to itself" is
        word for word the line the payoff card lands on at the end of the
        run, delivered before the run has started. */}
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:"Eight multiplications, and halfway through you will be asked to call the finish." },
    ]}/>
    <motion.div initial={{opacity:0,y:-10}} animate={{opacity:1,y:0}} transition={{duration:0.4}}>
      <SlideEyebrow dark={dark} color={pal.warm}>De Moivre's Theorem</SlideEyebrow>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.05rem",fontWeight:800,letterSpacing:"-0.015em",
        color:pal.ink,lineHeight:1.28,marginBottom:"0.5rem"}}>
        Multiply a number by itself. Again. And again.
      </div>
      {/* "Press × z up to 8 times and watch where the point ends up" is a
          description of a button labelled × z. The recap of the rule stays;
          the instruction becomes a pill. */}
      <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.75,marginBottom:"0.6rem"}}>
        You already know multiplying <strong style={{color:pal.sandT}}>multiplies lengths</strong>{" "}
        and <strong style={{color:pal.sageT}}>adds angles</strong>. Start at z = 1+i.
      </div>
      <div style={{display:"inline-flex",alignItems:"center",gap:"0.5rem",marginBottom:"0.9rem",
        fontFamily:"'DM Mono',monospace",fontSize:"0.92rem",fontWeight:800,
        letterSpacing:"0.08em",textTransform:"uppercase",color:pal.warmT,
        background:dark?`${pal.warm}22`:`${pal.warm}12`,border:`1.5px solid ${pal.warm}`,
        borderRadius:20,padding:"0.36rem 0.95rem"}}>
        <motion.span animate={{rotate:[0,360]}}
          transition={{duration:2.4,repeat:Infinity,ease:"linear"}}
          style={{display:"inline-block"}}>↻</motion.span>
        Press × z
      </div>
    </motion.div>

    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.15,duration:0.4}}
      style={{background:dark?"#1a1510":"#faf7f2",border:`2px solid ${pal.warm}44`,
        boxShadow:dark?`0 6px 24px rgba(0,0,0,0.35)`:`0 6px 20px ${pal.warm}12`,
        borderRadius:16,padding:"1rem",marginBottom:"0.9rem"}}>

      <div style={{display:"flex",gap:"0.8rem",alignItems:"flex-start",flexWrap:"wrap",marginBottom:"0.9rem"}}>
        <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{flex:"1 1 180px",maxWidth:260}}>
          <Axes ox={cx} oy={cy} W={W} H={H} sx={sc} sy={sc} dark={dark} xLabel="Re" yLabel="Im"/>
          {Array.from({length:power},(_,k)=>{
            const rk=Math.pow(r,k+1), thk=theta*(k+1)*Math.PI/180
            const x=cx+rk*Math.cos(thk)*sc, y=cy-rk*Math.sin(thk)*sc
            return <circle key={k} cx={x} cy={y} r={k===power-1?8:3}
              fill={k===power-1?pal.warm:dark?"#2a2620":"#ddd5c8"}
              stroke={pal.warm} strokeWidth={k===power-1?0:1} opacity={k===power-1?1:0.5}/>
          })}
          <line x1={cx} y1={cy}
            x2={cx+rn*Math.cos(thRad)*sc} y2={cy-rn*Math.sin(thRad)*sc}
            stroke={pal.warm} strokeWidth={2.5}
            style={{transition:"x2 0.3s ease, y2 0.3s ease"}}/>
          <circle cx={cx+rn*Math.cos(thRad)*sc} cy={cy-rn*Math.sin(thRad)*sc}
            r={8} fill={pal.warm} stroke="#fff" strokeWidth={2}
            style={{transition:"cx 0.3s ease, cy 0.3s ease"}}/>
        </svg>

        <div style={{flex:"1 1 100px",display:"flex",flexDirection:"column",gap:"0.5rem"}}>
          <motion.div key={power} initial={{scale:1.25}} animate={{scale:1}}
            transition={{type:"spring",stiffness:420,damping:17}}
            style={{fontFamily:"'Fraunces',serif",fontSize:"2.1rem",fontWeight:800,
              color:pal.ink,lineHeight:1.2,letterSpacing:"-0.02em"}}>
            (1+i)<sup style={{fontSize:"0.62em"}}>{power}</sup>
          </motion.div>
          {[
            {label:"rⁿ = (√2)ⁿ",val:`= ${rn.toFixed(2)}`,col:pal.sand},
            {label:"n×θ = "+power+"×45°",val:`= ${thn}°`,col:pal.sage},
            power===8
              ?{label:"result",val:"= 16 ✓",col:pal.warm}
              :{label:"polar form",val:`${rn.toFixed(1)} at ${thn}°`,col:pal.warm},
          ].map(({label,val,col})=>(
            <div key={label} style={{background:dark?`${col}18`:`${col}0a`,
              border:`1.5px solid ${col}44`,borderRadius:10,padding:"0.45rem 0.7rem"}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:700,color:col,marginBottom:"0.15rem"}}>{label}</div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.35rem",color:col,fontWeight:800}}>{val}</div>
            </div>
          ))}
          {/* No fourth panel at the eighth click. The chip immediately above
              says "result = 16 ✓", the chip above THAT says "= 360°", and the
              annotation below the graph says both again in a sentence: one
              arrival, four announcements. */}
        </div>
      </div>

      {/* Step-by-step build-up: the click IS the derivation */}
      <motion.div key={power} initial={{opacity:0,y:4}} animate={{opacity:1,y:0}}
        style={{padding:"0.6rem 0.85rem",borderRadius:10,minHeight:44,marginBottom:"0.8rem",
          background:dark?`${pal.warm}18`:`${pal.warm}0d`,border:`1.5px solid ${pal.warm}55`,
          fontSize:"1.18rem",color:pal.ink,lineHeight:1.65}}>
        {annotations[power]}
      </motion.div>

      <div style={{display:"flex",alignItems:"center",gap:"0.8rem",flexWrap:"wrap"}}>
        {/* The run is withheld at z⁴ until the call below has been locked
            in. A learner who could keep pressing would never have to be wrong
            about anything, which is the whole reason the pause is here.
            `setFinished` is set from the computed next value, not from inside
            the updater. */}
        {power<8?(atCall?(
          <div style={{padding:"0.6rem 0.95rem",borderRadius:10,
            background:dark?`${pal.sand}1c`:`${pal.sand}10`,
            border:`2px dashed ${pal.sand}`,fontFamily:"'DM Mono',monospace",
            fontSize:"0.95rem",fontWeight:800,letterSpacing:"0.04em",color:pal.sandT}}>
            ↓ your call first
          </div>
        ):(
          <motion.button whileHover={{y:-2}} whileTap={{scale:0.94}}
            onClick={()=>{const np=Math.min(8,power+1);setPower(np);if(np===8)setFinished(true)}}
            style={{padding:"0.75rem 1.3rem",background:pal.warm,border:"none",
              borderRadius:11,color:"#fff",fontSize:"1.18rem",fontWeight:700,
              cursor:"pointer",boxShadow:`0 4px 16px ${pal.warm}44`,letterSpacing:"0.02em"}}>
            × z again
          </motion.button>
        )):(
          <div style={{padding:"0.6rem 0.9rem",borderRadius:10,
            background:dark?"rgba(45,90,78,0.18)":"rgba(45,90,78,0.1)",
            border:`2px solid ${pal.sage}`,fontSize:"1.05rem",color:pal.sageT,fontWeight:700}}>
            {/* This counts the clicks and says nothing about where they
                went. A third statement of the arrival, after the θ chip and
                the annotation, would be a fourth one ahead of the verdict
                below. */}
            8 × z · run complete
          </div>
        )}
        {power>1&&(
          <motion.button whileHover={{y:-1}} whileTap={{scale:0.95}}
            onClick={()=>setPower(1)}
            style={{background:"none",border:`1.5px solid ${pal.bdr}`,borderRadius:9,
              padding:"0.5rem 0.95rem",color:pal.ink2,fontSize:"1rem",fontWeight:700,
              cursor:"pointer",fontFamily:"'DM Mono',monospace"}}>
            ↺ restart
          </motion.button>
        )}
      </div>
    </motion.div>

    {/* THE CALL. Built in the module's own arena idiom (ChallengeBanner,
        AskBlock, HintButton, OPT_HUES) rather than through SlideMCQ, because
        SlideMCQ answers the instant a pick is made and that is precisely what
        must not happen here: the remaining four clicks, not a green border,
        tell the learner whether the call was good. Nothing here is coloured
        right or wrong until the run has been made. */}
    {power>=CX_CALL_AT&&!locked&&(
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} style={{marginBottom:"0.9rem"}}>
        <div style={{position:"relative",overflow:"hidden",borderRadius:20,
          border:`2px solid ${pal.sand}4d`,padding:"1.25rem 1.35rem 1.35rem",
          background:dark?`linear-gradient(150deg, ${pal.sand}16, rgba(0,0,0,0.18) 62%)`
            :`linear-gradient(150deg, ${pal.sand}0f, rgba(255,255,255,0.7) 62%)`,
          boxShadow:dark?`0 10px 34px ${pal.sand}22`:`0 10px 30px ${pal.sand}1a`}}>
          <div aria-hidden="true" style={{position:"absolute",top:-70,right:-60,width:200,height:200,
            borderRadius:"50%",background:pal.sand,opacity:dark?0.14:0.09,filter:"blur(60px)",
            pointerEvents:"none"}}/>
          <div style={{position:"relative"}}>
            <ChallengeBanner col={pal.sand} label="Where z⁸ lands" dark={dark} flavour="predict"/>
          </div>
          <div style={{position:"relative",borderRadius:15,padding:"0.95rem 1.1rem",
            border:`1.5px solid ${pal.sand}45`,background:dark?"rgba(0,0,0,0.22)":"rgba(255,255,255,0.72)",
            marginBottom:"1rem"}}>
            <AskBlock col={pal.sand} dark={dark} node={<>Four lengths and four angles are on the plot.
              Four more <strong>× z</strong> to go. Say now where <strong>z⁸</strong> ends up, the run
              itself will answer you.</>}/>
            {/* `answered` stays literally false here: this arena
                deliberately does not settle on a pick, so the read has to
                survive the call and stay up until the run unmounts the
                block. */}
          </div>
          <div style={{position:"relative"}}>
            <HintButton dark={dark} accent={pal.sand}
              hint="You have four lengths and four angles already. Continue the two lists four steps further, separately, and only then read the options, each list is doing something the other one cannot."/>
          </div>
          <div style={{position:"relative",display:"flex",alignItems:"center",gap:"0.5rem",marginBottom:"0.55rem"}}>
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.74rem",fontWeight:800,
              letterSpacing:"0.14em",textTransform:"uppercase",color:pal.ink2}}>
              {call===null?"Name one of 4":"One call, then the run"}
            </span>
            <span style={{flex:1,height:1,background:pal.bdr}}/>
          </div>
          {/* A JSX comment inside the map's argument list breaks the build,
              so this one lives above it. The letter chip is tinted in the
              option's own hue and never in sage or red: there is no correct
              answer on screen yet to colour. */}
          <div style={{position:"relative",display:"grid",gap:"0.65rem",
            gridTemplateColumns:"repeat(auto-fit,minmax(255px,1fr))"}}>
            {CX_LANDINGS.map((opt,i)=>{
              const hue=OPT_HUES(dark)[i%4]
              const chosen=call===i
              return <motion.button key={i}
                initial={{opacity:0,y:14,scale:0.97}}
                animate={{opacity:1,y:0,scale:1}}
                transition={{delay:0.06+i*0.07,type:"spring",stiffness:290,damping:22}}
                whileHover={{y:-3,scale:1.02,boxShadow:`0 10px 24px ${hue}3d`}}
                whileTap={{scale:0.975}}
                onClick={()=>setCall(i)}
                style={{padding:"0.95rem 1.05rem",borderRadius:15,textAlign:"left",
                  border:`2px solid ${chosen?hue:`${hue}55`}`,
                  background:chosen?(dark?`${hue}2a`:`${hue}14`):(dark?"rgba(255,255,255,0.03)":"#fff"),
                  color:chosen?hue:pal.ink,fontWeight:chosen?800:600,
                  fontSize:"1.18rem",fontFamily:"'Fraunces',serif",cursor:"pointer",
                  display:"flex",alignItems:"center",gap:"0.8rem",width:"100%",lineHeight:1.4,
                  boxShadow:chosen?`0 6px 20px ${hue}33`:"none"}}>
                <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",width:36,height:36,
                  flexShrink:0,fontWeight:800,display:"flex",alignItems:"center",justifyContent:"center",
                  borderRadius:12,background:chosen?hue:`${hue}1f`,border:`1.5px solid ${hue}`,
                  color:chosen?"#fff":hue}}>
                  {String.fromCharCode(65+i)}
                </span>
                <span style={{minWidth:0}}>{opt}</span>
              </motion.button>
            })}
          </div>
          <motion.button whileHover={call===null?{}:{y:-2}} whileTap={call===null?{}:{scale:0.95}}
            onClick={()=>{if(call!==null)setLocked(true)}}
            style={{position:"relative",marginTop:"1rem",padding:"0.8rem 1.6rem",borderRadius:12,
              border:"none",background:call===null?(dark?"#2a2620":"#e6dfd4"):pal.warm,
              color:call===null?pal.ink2:"#fff",fontFamily:"'DM Mono',monospace",
              fontSize:"1rem",fontWeight:800,letterSpacing:"0.06em",
              cursor:call===null?"default":"pointer",
              boxShadow:call===null?"none":`0 6px 20px ${pal.warm}44`}}>
            Lock it in
          </motion.button>
        </div>
      </motion.div>
    )}

    {/* The call, still on screen while the run that settles it plays out. */}
    {locked&&!finished&&(
      <motion.div initial={{opacity:0,y:-4}} animate={{opacity:1,y:0}}
        style={{display:"flex",alignItems:"center",gap:"0.7rem",flexWrap:"wrap",
          marginBottom:"0.9rem",padding:"0.7rem 1rem",borderRadius:12,
          border:`2px dashed ${pal.sand}`,background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>
        <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.78rem",fontWeight:800,
          letterSpacing:"0.13em",textTransform:"uppercase",color:pal.sandT,flexShrink:0}}>
          Your call
        </span>
        <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.16rem",color:pal.ink,
          fontWeight:700,lineHeight:1.4,minWidth:0}}>{CX_LANDINGS[call]}</span>
        <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",color:pal.ink2,
          fontWeight:700,marginLeft:"auto",flexShrink:0}}>
          {8-power} × z to go
        </span>
      </motion.div>
    )}

    {/* The verdict, delivered by the arrival and not by the pick. */}
    {finished&&(
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}
        style={{marginBottom:"0.9rem",padding:"1.05rem 1.2rem",borderRadius:14,
          background:calledRight?(dark?"rgba(45,90,78,0.15)":"rgba(45,90,78,0.08)")
            :(dark?"rgba(163,45,45,0.15)":"rgba(163,45,45,0.08)"),
          border:`2px solid ${calledRight?"#2D5A4E":"#A32D2D"}`,
          boxShadow:calledRight?"0 6px 22px rgba(45,90,78,0.18)":"0 6px 22px rgba(163,45,45,0.15)"}}>
        <div style={{marginBottom:"0.7rem"}}>
          <Coach mood={calledRight?"correct":"wrong"} size={50} showBubble autoSpeak dark={dark}
            message={calledRight
              ? "You called it before the run did, which is the only way to know you had the rule and not the answer."
              : `You called ${CX_LANDINGS[call].replace(/,.*$/,"").toLowerCase()}. The run went elsewhere, and the gap between the two is the lesson.`}/>
        </div>
        <ExplainPanel dark={dark} col={calledRight?pal.sage:"#A32D2D"}
          takeaway={<>A full turn brings the direction home and nothing else. Angles are periodic, lengths are not, and that single mismatch is why a power of z spirals instead of circling.</>}>
          <ExSteps dark={dark} accent={pal.warm} steps={[
            <>Eight clicks added 45° eight times, so the heading is <strong>360°</strong>, the same direction it set off in. That much of the journey really does come back.</>,
            <>The same eight clicks multiplied the length by √2 eight times, and multiplying by something bigger than 1 never undoes itself: <strong>(√2)⁸ = 2⁴</strong>.</>,
            <>So the direction came home and the size could not, and there was never a click at which both could have been true at once.</>,
          ]}/>
          <ExNote dark={dark} accent={pal.sage} label="What the call was really about">
            Had z started one unit from the origin instead of √2, its length would have had nothing to grow by, and the eighth click would have come home to the exact starting point. Every spiral on this slide is the work of <strong>r ≠ 1</strong> alone.
          </ExNote>
        </ExplainPanel>
      </motion.div>
    )}

    {/* Payoff: the name for what the clicking just proved */}
    {finished&&(
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} style={{marginBottom:"0.9rem"}}>
        <div style={{borderRadius:10,overflow:"hidden",border:`1.5px solid ${pal.warm}44`}}>
          <div style={{background:dark?"#1e1608":"#faf8f2",padding:"0.6rem 1rem",
            fontFamily:"'Fraunces',serif",color:pal.ink}}>
            <div style={{color:pal.warmT,fontWeight:800,fontSize:"1.15rem",
              fontFamily:"'DM Mono',monospace",letterSpacing:"0.08em",
              textTransform:"uppercase",marginBottom:"0.4rem"}}>De Moivre's theorem</div>
            <div style={{fontSize:"2.15rem",fontWeight:800,lineHeight:1.3,letterSpacing:"-0.02em"}}>
              (r · e<sup style={{fontSize:"0.62em"}}>iθ</sup>)ⁿ = r<strong style={{color:pal.sandT}}>ⁿ</strong>{" "}
              · e<sup style={{fontSize:"0.62em"}}>i·<strong style={{color:pal.sageT}}>nθ</strong></sup>
            </div>
          </div>
          <div style={{background:dark?"rgba(200,96,42,0.12)":"rgba(200,96,42,0.06)",
            padding:"0.5rem 1rem",borderTop:`1px solid ${pal.warm}33`,
            fontSize:"1.17rem",color:pal.ink,lineHeight:1.7}}>
            Nothing new was proved here. Every click was the multiplication rule applied to itself, n times over.
          </div>
        </div>

        {/* De Moivre run BACKWARDS is stated generally here rather than left
            inside the following question's own explanation, so that question
            still has to be worked out rather than read off. It is also the
            method the module's opening slide promises, "find every root:
            always exactly as many as the degree". Verified: the solutions of
            zⁿ = R·e^(iφ) are the n numbers with modulus R^(1/n) and arguments
            (φ + 360°k)/n for k = 0 up to n−1, equally spaced by 360°/n. */}
        <div style={{borderRadius:16,padding:"1.1rem 1.2rem",marginTop:"0.9rem",
          border:`2px solid ${pal.sand}`,background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",fontWeight:800,
            letterSpacing:"0.1em",textTransform:"uppercase",color:pal.sandT,marginBottom:"0.5rem"}}>
            Now run it backwards
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.55rem",fontWeight:700,
            color:pal.ink,lineHeight:1.4,marginBottom:"0.75rem"}}>
            Powers multiply the angle, so roots{" "}
            <span style={{color:pal.sandT}}>divide it</span>. That is the whole method.
          </div>
          <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(215px,1fr))",gap:"0.6rem"}}>
            <div style={{borderRadius:12,padding:"0.85rem 0.95rem",
              border:`2px solid ${pal.warm}`,background:dark?`${pal.warm}12`:`${pal.warm}08`}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.05rem",fontWeight:800,
                color:pal.warmT,marginBottom:"0.3rem"}}>the length</div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:800,
                color:pal.warmT,lineHeight:1.25,marginBottom:"0.25rem"}}>r = R<sup style={{fontSize:"0.6em"}}>1/n</sup></div>
              <div style={{fontSize:"1.15rem",color:pal.ink,lineHeight:1.6}}>
                One ordinary real nth root, and <b style={{color:pal.warmT}}>every</b> solution
                shares it. They all sit on one circle.
              </div>
            </div>
            <div style={{borderRadius:12,padding:"0.85rem 0.95rem",
              border:`2px solid ${pal.sage}`,background:dark?`${pal.sage}12`:`${pal.sage}08`}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.05rem",fontWeight:800,
                color:pal.sageT,marginBottom:"0.3rem"}}>the angles</div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:800,
                color:pal.sageT,lineHeight:1.25,marginBottom:"0.25rem"}}>θ = (φ + 360°k)/n</div>
              <div style={{fontSize:"1.15rem",color:pal.ink,lineHeight:1.6}}>
                Take <b style={{color:pal.sageT}}>k = 0, 1, … n−1</b>. After that the angles
                repeat, which is exactly why there are n roots and never n+1.
              </div>
            </div>
          </div>
          <div style={{marginTop:"0.9rem",fontSize:"1.2rem",color:pal.ink,lineHeight:1.8}}>
            Because consecutive k differ by one full turn before the division, the roots come out{" "}
            <b style={{color:pal.sandT}}>360°/n apart</b>, every time. So the solutions of any
            zⁿ = w are the corners of a <b style={{color:pal.sandT}}>regular n-gon</b>, and you
            only ever have to find the first one.
          </div>
          <div style={{marginTop:"0.6rem",fontSize:"1.18rem",color:pal.ink2,lineHeight:1.8}}>
            This is the promise from the opening slide, paid: over the complex numbers a
            degree-n equation has exactly n roots, and here you can see where they are before
            you have solved anything.
          </div>
        </div>
      </motion.div>
    )}

    {/* This and the payoff card above wait for the run to finish, so the
        theorem arrives as the name for something already watched happening.
        Opening them on the first click names De Moivre, runs it backwards
        and applies it to a roots question while the learner is still at
        z². */}
    {finished&&(
      <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}} style={{marginBottom:"0.9rem"}}>
        {/* `trap`: option C, "0°, 180°, 360°", is three angles that look
            like a full circle but hand back the first root twice, which is
            exactly what the explanation's note has to untangle. */}
        {/* The bridge hands over and no more. Walking two steps of the
            method and restating the |z| = 1 the prompt itself supplies would
            be doing the question's work. */}
        <SlideMCQ dark={dark} topic="The three cube roots of 1" flavour="trap"
          bridge="You ran De Moivre forwards, the card above ran it backwards, and this is the first time you run it yourself."
          coachTip="Angles that differ by a full turn name the same point on the circle, so a list can hold three angles and still only reach two places."
          prompt={<>The cube roots of 1 satisfy <strong>z³ = 1</strong>, so |z| = 1 and{" "}
            <strong>3θ = 360°·k</strong> with k = 0, 1, 2. What are the three angles?</>}
          options={["0°, 90°, 180°","0°, 120°, 240°","0°, 180°, 360°","45°, 135°, 225°"]}
          correct={1}
          hint="Everything you need is already in the line 3θ = 360°·k printed in the question. Solve that one line for θ, then let k = 0, 1, 2 do the rest of the work for you."
          explanation={<>
            <ExSteps dark={dark} accent={pal.sand} steps={[
              <>θ = 360°k/3, so k = 0, 1, 2 give <strong>0°</strong>, <strong>120°</strong> and <strong>240°</strong>.</>,
              <>Consecutive angles are 360°/3 = <strong>120°</strong> apart: three points one unit from the origin, an equilateral triangle.</>,
            ]}/>
            <ExNote dark={dark} accent={pal.warm} label="Why k stops at n−1">
              0° and 360° are the same point, so a fourth value of k would just hand you back the first root.
            </ExNote>
          </>}
          takeaway={<>Finding the nth roots of anything is one division and n−1 equal steps around a circle. No polynomial ever needs to be solved.</>}
          onDone={()=>setAns(1)}/>
      </motion.div>
    )}

    {ok&&(
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
        <SlideVerdict dark={dark}/>
        <LevelBadge dark={dark} label="(r·eⁱθ)ⁿ = rⁿ·eⁱⁿθ · the multiplication rule, n times"/>
        <Next dark={dark} onClick={next}/>
      </motion.div>
    )}
  </>
}

// ── Cx_S6: roots of unity, the polygon from the formula ───────────────────────
function Cx_S6({next, dark}) {
  const pal = P(dark)
  const [n, setN] = useState(3)
  const [theta, setTheta] = useState(10)
  const [found, setFound] = useState(()=>new Set())
  const [justFound, setJustFound] = useState(null)
  const [dragging, setDragging] = useState(false)
  const [ans, setAns] = useState(null)
  const ok = ans === 1
  // The hunt is not the only way forward. `touched`, set by any drag at all,
  // plus a manual "show me" button unlock the payoff card and its question,
  // so no playground forces a target-zone completion before the reader can
  // advance. Gating that content on every single root having been found by
  // dragging into a tight angular tolerance makes the hunt mandatory; the
  // hunt is still here and still worth finishing.
  const [touched, setTouched] = useState(false)
  const [skipped, setSkipped] = useState(false)
  const svgRef = useRef(null)
  const lastHitRef = useRef(null)
  // A bare setTimeout clearing the "found it" flash below fires setJustFound
  // into an unmounted component when the slide or the module is left inside
  // those 900ms. `later` clears it on unmount.
  const later = useTimers()

  const W=240, H=240, cx=W/2, cy=H/2, R=88

  // Colors for each root, cycling through warm, sage, sand and violet
  const rootCols = [pal.warm, pal.sage, pal.sand, '#7b5ea7', '#A32D2D', pal.warm, pal.sage, pal.sand]
  // When n divides 360 the gap is exact and is shown as it is; when it does
  // not, it is marked as the approximation it is. A rounded decimal printed
  // inside the word "exactly" claims at n = 7 that the roots sit "exactly
  // 51.43° apart", which is not a true statement about 360/7 and sits badly
  // beside a payoff whose whole point is that the spacing is forced. The
  // per-root angle labels follow the same rule.
  const spacingExact = 360/n
  const exactStep = Number.isInteger(spacingExact)
  const spacing = exactStep ? `${spacingExact}°` : `≈ ${spacingExact.toFixed(1)}°`
  const rootAngle = k => exactStep ? `${Math.round(360*k/n)}°` : `≈ ${(360*k/n).toFixed(1)}°`
  const allFound = found.size === n
  const revealPayoff = allFound || skipped

  const thetaRad = theta*Math.PI/180
  const zx = cx+R*Math.cos(thetaRad), zy = cy-R*Math.sin(thetaRad)
  const nTheta = ((theta*n)%360+360)%360
  const nThetaRad = nTheta*Math.PI/180
  const ghostR = R*0.58
  const gx = cx+ghostR*Math.cos(nThetaRad), gy = cy-ghostR*Math.sin(nThetaRad)
  const distTo1 = Math.min(nTheta,360-nTheta)
  const isHot = distTo1<15, isHit = distTo1<2.2
  const heat = isHit?pal.sage:isHot?pal.warm:pal.ink2

  useEffect(()=>{ setFound(new Set()); lastHitRef.current=null }, [n])

  useEffect(()=>{
    if(!isHit){ lastHitRef.current=null; return }
    const k = (((Math.round(theta*n/360)%n)+n)%n)
    if(lastHitRef.current===k) return
    lastHitRef.current = k
    if(found.has(k)) return
    playSound("discover")
    setJustFound(k)
    later(()=>setJustFound(null),900)
    setFound(prev=>new Set(prev).add(k))
  },[isHit, theta, n, found])

  function svgPoint(e){
    const svgEl = svgRef.current
    const pt = svgEl.createSVGPoint()
    pt.x = e.clientX; pt.y = e.clientY
    return pt.matrixTransform(svgEl.getScreenCTM().inverse())
  }

  useEffect(()=>{
    if(!dragging) return
    function onMove(e){
      const p = svgPoint(e)
      const dx = p.x-cx, dy = cy-p.y
      let ang = Math.atan2(dy,dx)*180/Math.PI
      if(ang<0) ang+=360
      setTheta(ang)
      setTouched(true)
    }
    function onUp(){ setDragging(false) }
    window.addEventListener("pointermove", onMove)
    window.addEventListener("pointerup", onUp)
    return () => {
      window.removeEventListener("pointermove", onMove)
      window.removeEventListener("pointerup", onUp)
    }
  },[dragging])

  useEffect(()=>{
    if(found.size===0) return piPresence("exploring",7000)
    return ()=>piSilence()
  },[found.size===0])

  return <>
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:"Hunt for every angle that lands zⁿ exactly back on 1." },
    ]}/>
    <motion.div initial={{opacity:0,y:-10}} animate={{opacity:1,y:0}} transition={{duration:0.4}}>
      <SlideEyebrow dark={dark} color={pal.sage}>Roots of Unity</SlideEyebrow>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.05rem",fontWeight:800,letterSpacing:"-0.015em",
        color:pal.ink,lineHeight:1.28,marginBottom:"0.5rem"}}>
        Hunt for the angles that land back on 1.
      </div>
      {/* Five lines describing the drag, the second dot and the win
          condition are four lines too many. The equation being solved is the
          hero, the mechanism is one sentence, and the goal is a pill. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.2rem",fontWeight:800,
        color:pal.sandT,lineHeight:1.25,letterSpacing:"-0.02em",marginBottom:"0.45rem"}}>
        zⁿ = 1
      </div>
      <div style={{fontSize:"1.18rem",color:pal.ink,lineHeight:1.75,marginBottom:"0.55rem"}}>
        Multiply z by itself <strong style={{color:pal.sageT}}>n</strong> times and a second,
        faster dot (<strong style={{color:pal.sandT}}>zⁿ</strong>) goes racing round the circle.
        There are n angles that park it back on <strong>1</strong>. Not about n. Exactly n.
      </div>
      <div style={{display:"inline-flex",alignItems:"center",gap:"0.5rem",marginBottom:"0.7rem",
        fontFamily:"'DM Mono',monospace",fontSize:"0.92rem",fontWeight:800,
        letterSpacing:"0.08em",textTransform:"uppercase",color:pal.warmT,
        background:dark?`${pal.warm}22`:`${pal.warm}12`,border:`1.5px solid ${pal.warm}`,
        borderRadius:20,padding:"0.36rem 0.95rem"}}>
        <motion.span animate={{rotate:[0,360]}}
          transition={{duration:2.6,repeat:Infinity,ease:"linear"}}
          style={{display:"inline-block"}}>↻</motion.span>
        Find all n
      </div>
      <div style={{display:"flex",gap:"0.4rem",flexWrap:"wrap"}}>
        {[2,3,4,5,6,7,8].map(ex=>(
          <motion.button key={ex} whileHover={{y:-2}} whileTap={{scale:0.94}}
            onClick={()=>setN(ex)}
            style={{padding:"0.4rem 0.8rem",borderRadius:9,cursor:"pointer",
              border:`1.5px solid ${n===ex?pal.sage:pal.bdr}`,
              background:n===ex?dark?"rgba(45,90,78,0.22)":"rgba(45,90,78,0.1)":"transparent",
              fontFamily:"'DM Mono',monospace",fontSize:"1.08rem",fontWeight:800,
              color:n===ex?pal.sageT:pal.ink2}}>
            n={ex}
          </motion.button>
        ))}
      </div>
    </motion.div>

    {/* Search playground */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.15,duration:0.4}}
      style={{background:dark?"#1a1510":"#faf7f2",
        border:`2px solid ${isHit?pal.sage:pal.sage+"44"}`,borderRadius:16,padding:"1rem",
        marginBottom:"0.9rem",transition:"border-color 0.2s",
        boxShadow:dark?`0 6px 24px rgba(0,0,0,0.35)`:`0 6px 20px ${pal.sage}12`}}>

      <div style={{display:"flex",gap:"0.9rem",alignItems:"flex-start",flexWrap:"wrap"}}>
        <svg ref={svgRef} viewBox={`0 0 ${W} ${H}`} width="100%" style={{flex:"1 1 190px",maxWidth:250}}>
          <circle cx={cx} cy={cy} r={R} fill="none" stroke={dark?"#2a2620":"#ddd5c8"} strokeWidth={1.5}/>
          <line x1={15} y1={cy} x2={W-15} y2={cy} stroke={dark?"#9e9080":"#4a4540"} strokeWidth={1} opacity={0.25}/>
          <line x1={cx} y1={15} x2={cx} y2={H-15} stroke={dark?"#9e9080":"#4a4540"} strokeWidth={1} opacity={0.25}/>
          {/* Target: "1", the destination for zⁿ */}
          <circle cx={cx+R} cy={cy} r={6} fill="none" stroke={pal.sand} strokeWidth={2} strokeDasharray="2,2"/>
          <text x={cx+R+11} y={cy+6} fontSize={18} fontFamily="Fraunces,serif" fill={pal.sand} fontWeight={700}>1</text>

          {/* Found roots: lit permanently, polygon appears once complete */}
          {allFound && Array.from(found).sort((a,b)=>a-b).map((k,i,arr)=>{
            const a1=2*Math.PI*k/n
            const p1={x:cx+R*Math.cos(a1),y:cy-R*Math.sin(a1)}
            const k2=arr[(i+1)%arr.length]
            const a2=2*Math.PI*k2/n
            const p2={x:cx+R*Math.cos(a2),y:cy-R*Math.sin(a2)}
            return <line key={`e${k}`} x1={p1.x} y1={p1.y} x2={p2.x} y2={p2.y}
              stroke={pal.sand} strokeWidth={1.5} opacity={0.4}/>
          })}
          {Array.from(found).map(k=>{
            const a=2*Math.PI*k/n
            const px=cx+R*Math.cos(a), py=cy-R*Math.sin(a)
            const col=rootCols[k%rootCols.length]
            return <motion.g key={k} initial={{scale:0}} animate={{scale:1}} transition={{type:"spring",stiffness:400,damping:14}} style={{transformOrigin:`${px}px ${py}px`}}>
              <line x1={cx} y1={cy} x2={px} y2={py} stroke={col} strokeWidth={2} opacity={0.45}/>
              <circle cx={px} cy={py} r={9} fill={col} stroke="#fff" strokeWidth={2.5}/>
              <text x={px+(px>cx?16:-16)} y={py+(py>cy?18:-10)} fontSize={14} fontFamily="DM Mono"
                fill={col} textAnchor="middle" fontWeight={700}>{rootAngle(k)}</text>
            </motion.g>
          })}

          {/* Ghost: zⁿ, sweeping n times as fast */}
          <line x1={cx} y1={cy} x2={gx} y2={gy} stroke={heat} strokeWidth={2} strokeDasharray="4,3" opacity={0.85}/>
          <circle cx={gx} cy={gy} r={5} fill={heat}/>
          <text x={gx+9} y={gy-7} fontSize={16} fontFamily="DM Mono" fill={heat} fontWeight={700}>zⁿ</text>

          {/* Search point: draggable */}
          <line x1={cx} y1={cy} x2={zx} y2={zy} stroke={pal.warm} strokeWidth={3}/>
          <circle cx={zx} cy={zy} r={16} fill="transparent"
            onPointerDown={e=>{e.stopPropagation();setDragging(true)}}
            style={{cursor:dragging?"grabbing":"grab",touchAction:"none"}}/>
          <circle cx={zx} cy={zy} r={9} fill={pal.warm} stroke="#fff" strokeWidth={2.5} style={{pointerEvents:"none"}}/>
          <text x={zx+15} y={zy-9} fontSize={18} fontFamily="DM Mono" fill={pal.warm} fontWeight={700} style={{pointerEvents:"none"}}>z</text>
        </svg>

        <div style={{flex:"1 1 100px",display:"flex",flexDirection:"column",gap:"0.5rem"}}>
          <div style={{background:dark?`${heat}18`:`${heat}0d`,border:`1.5px solid ${heat}55`,
            borderRadius:10,padding:"0.5rem 0.7rem",transition:"background 0.15s, border-color 0.15s"}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.98rem",color:heat,fontWeight:800}}>zⁿ lands at</div>
            <motion.div key={Math.round(nTheta)} initial={{scale:1.18}} animate={{scale:1}}
              transition={{type:"spring",stiffness:420,damping:18}}
              style={{fontFamily:"'Fraunces',serif",fontSize:"2.1rem",color:heat,fontWeight:800,lineHeight:1.1}}>
              {nTheta.toFixed(0)}°
            </motion.div>
            {/* The hunt's live feedback line, the one thing on this panel
                the reader is steering by, sits at the 1.15rem body floor
                rather than under it. */}
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.15rem",fontWeight:700,
              color:pal.ink2,marginTop:"0.15rem"}}>
              {isHit?"that is one 🎯":isHot?"getting warm…":"keep searching"}
            </div>
          </div>
          <div style={{background:dark?`${pal.sage}18`:`${pal.sage}0d`,border:`1.5px solid ${pal.sage}55`,
            borderRadius:10,padding:"0.5rem 0.7rem"}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.98rem",color:pal.sageT,fontWeight:800}}>roots found</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.1rem",color:pal.sageT,fontWeight:800,lineHeight:1.1}}>{found.size} / {n}</div>
          </div>
          <AnimatePresence>
            {justFound!==null&&(
              <motion.div initial={{opacity:0,scale:0.8}} animate={{opacity:1,scale:1}} exit={{opacity:0}}
                style={{background:pal.sage,borderRadius:10,padding:"0.5rem 0.7rem",
                  fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:"#fff",fontWeight:800,textAlign:"center"}}>
                z at {rootAngle(justFound)} ✓
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      <div style={{display:"flex",alignItems:"center",gap:"0.7rem",marginTop:"0.8rem"}}>
        <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",fontWeight:700,color:pal.ink2,flexShrink:0}}>fine-tune:</span>
        <div style={{flex:1}}>
          <DragTrack dark={dark} value={theta} min={0} max={359.9} step={0.1} col={pal.warm}
            onChange={v=>{setTheta(v);setTouched(true)}}/>
        </div>
      </div>
      {touched&&!allFound&&!skipped&&(
        <div style={{textAlign:"center",marginTop:"0.8rem"}}>
          <motion.button whileHover={{y:-2}} whileTap={{scale:0.95}}
            onClick={()=>setSkipped(true)}
            style={{background:"none",border:`1.5px solid ${pal.bdr}`,borderRadius:9,
              padding:"0.55rem 1.1rem",color:pal.ink2,fontSize:"1rem",fontWeight:700,
              cursor:"pointer",fontFamily:"'DM Mono',monospace"}}>
            I get the pattern. Show me why →
          </motion.button>
        </div>
      )}
    </motion.div>

    {/* Payoff: appears once every root has been found, or once the reader
        has asked to move on early. No playground may force a target-zone
        completion before advancing, which is what `touched` and `skipped`
        above are for. */}
    {revealPayoff&&(
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} style={{marginBottom:"0.9rem"}}>
        <div style={{borderRadius:12,overflow:"hidden"}}>
          <div style={{background:pal.sand,padding:"0.7rem 1rem"}}>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",color:"#fff",
              fontWeight:800,lineHeight:1.4}}>
              {allFound
                ? <>All {n} found, one every {spacing}.</>
                : <>Every root of zⁿ=1 sits one step of {spacing} from the next.</>}
            </div>
          </div>
          <div style={{background:dark?"rgba(168,137,62,0.1)":"rgba(168,137,62,0.06)",
            padding:"0.9rem 1rem",border:`1.5px solid ${pal.sand}`,borderTop:"none",
            fontSize:"1.17rem",color:pal.ink,lineHeight:1.85}}>
            Not a coincidence. De Moivre says zⁿ lands at angle n×θ, so to hit 1 (angle 0°),
            n×θ must be a whole multiple of 360°:{" "}
            <strong style={{color:pal.sandT}}>θ = 360°·k / n</strong>.
            Plug in k=0,1,…,n−1 and the gaps between consecutive roots are forced to be exactly{" "}
            <strong style={{color:pal.sandT}}>360°/n</strong>, which for n = {n} is{" "}
            <strong style={{color:pal.sandT}}>{spacing}</strong>. Evenly spaced was never optional.
          </div>
        </div>
      </motion.div>
    )}

    {revealPayoff&&(
      <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}} style={{marginBottom:"0.9rem"}}>
        {/* `prove`: the slide asserts the roots sum to zero, and this asks
            for the reason rather than the fact. Two of the four options are
            true statements that prove nothing, which is the point. */}
        <SlideMCQ dark={dark} topic="Why the roots cancel" flavour="prove"
          /* The hand-over names what is genuinely new, which is that the
             question moves from where the roots are to what they do when
             added, and that the answer does not depend on n. The panel above
             derives where the roots sit and stops; it says nothing about
             them summing to zero. The tip names the kind of claim being
             looked for, because handing over the discriminating experiment
             is doing the work and is also what the hint is for. */
          bridge="Everything so far has been about where the roots sit. What they do when you add them all together is a separate question, and the answer comes out the same for every n on that row of buttons."
          coachTip="A property the roots happen to have and a reason the sum vanishes are not the same kind of claim, and three of these four are only the first kind."
          prompt={<>The roots always sum to <strong>zero</strong>. Why, geometrically? Look at the coloured vectors above: each one points from the origin to a root.</>}
          options={["Because they all have modulus 1","Equally spaced vectors are symmetric around the origin, so they cancel exactly","Because n is always even","Because the product of all roots equals 1"]}
          correct={1}
          hint="Cover one vector with your finger and look only at the ones left. Ask whether they can pull anywhere except straight back at the one you covered."
          explanation={<>
            <ExSteps dark={dark} accent={pal.sand} steps={[
              <>Equally spaced vectors point in all directions equally, so no direction is favoured and the sum must be <strong>0</strong>.</>,
              <>Modulus 1 alone could not do it: n vectors of length 1 can sum to almost anything.</>,
              <>It is the <strong>spacing</strong> that forces the cancellation.</>,
            ]}/>
            <ExFormula dark={dark} accent={pal.sage} formula="1 + ω + ω² + … + ωⁿ⁻¹ = 0"
              caption={<>The algebraic backbone of the Fourier Transform and all of signal processing.</>}/>
          </>}
          takeaway={<>Perfect symmetry around a point forces a sum of zero. That single argument is why Fourier analysis works at all.</>}
          onDone={()=>setAns(1)}/>
      </motion.div>
    )}

    {ok&&(
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
        <SlideVerdict dark={dark}/>
        <LevelBadge dark={dark} label="zⁿ=1 → n equally spaced points, sum=0"/>
        <Next dark={dark} onClick={next}/>
      </motion.div>
    )}
  </>
}


// ── Cx_S7: Mandelbrot, the question before the formula ────────────────────────
function Cx_S7({next, dark}) {
  const pal = P(dark)
  const [c_re, setCRe] = useState(-0.5)
  const [c_im, setCIm] = useState(0.5)
  const [phase, setPhase] = useState(0)
  const [ans, setAns] = useState(null)
  const ok = ans === 0

  function orbit(cre,cim,maxIter=12){
    let zre=0,zim=0; const pts=[{re:0,im:0}]
    for(let i=0;i<maxIter;i++){
      const nr=zre*zre-zim*zim+cre, ni=2*zre*zim+cim
      zre=nr; zim=ni; pts.push({re:zre,im:zim})
      if(zre*zre+zim*zim>4) return{pts,bounded:false}
    }
    return{pts,bounded:true}
  }

  const {pts,bounded}=orbit(c_re,c_im)
  const W=280,H=200,cx=W/2,cy=H/2,sc=55

  useEffect(()=>{
    if(phase===0) return piPresence("exploring",6000)
    return ()=>piSilence()
  },[phase])

  return <>
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:"Some points stay put forever. Others race off the screen." },
    ]}/>
    <motion.div initial={{opacity:0,y:-10}} animate={{opacity:1,y:0}} transition={{duration:0.4}}>
      {/* The eyebrow names what the slide is actually about, which is the
          point of a label: this slide iterates z → z² + c and reaches the
          Mandelbrot set, and Euler's formula is never mentioned on it. */}
      <SlideEyebrow dark={dark} color={pal.warm}>Iteration & the Mandelbrot Set</SlideEyebrow>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.05rem",fontWeight:800,letterSpacing:"-0.015em",
        color:pal.ink,lineHeight:1.28,marginBottom:"0.6rem"}}>
        One question about every complex number.
      </div>
    </motion.div>

    {/* The question first, before the formula */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.15,duration:0.4}}
      style={{marginBottom:"0.9rem",display:"flex",flexDirection:"column",gap:"0.5rem"}}>
      <div style={{padding:"0.75rem 0.9rem",borderRadius:10,
        background:dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.02)",
        border:`1px solid ${pal.bdr}`,fontSize:"1.18rem",color:pal.ink,lineHeight:1.85}}>
        {/* The rule the whole slide runs on is the hero, not a bolded clause
            inside a paragraph. */}
        <div style={{fontSize:"1.18rem",color:pal.ink,lineHeight:1.85,marginBottom:"0.55rem"}}>
          Pick any complex number c and ask one question.
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.3rem",fontWeight:800,
          color:pal.warmT,textAlign:"center",lineHeight:1.25,letterSpacing:"-0.02em",
          marginBottom:"0.5rem"}}>
          z → z² + c
        </div>
        <div style={{fontSize:"1.18rem",color:pal.ink,lineHeight:1.85}}>
          Apply it over and over from z=0. Does the result <strong>stay bounded</strong> or{" "}
          <strong>run to infinity</strong>? One formula, one question, asked at every point
          of the complex plane.
        </div>
      </div>
      <div style={{padding:"0.75rem 0.9rem",borderRadius:10,
        background:dark?"rgba(200,96,42,0.08)":"rgba(200,96,42,0.05)",
        border:`1.5px solid ${pal.warm}44`,fontSize:"1.18rem",color:pal.ink,lineHeight:1.85}}>
        <strong style={{color:pal.warmT}}>The Mandelbrot set</strong> is every c where the answer
        is "stays bounded".
        <br/>
        The boundary between "stays" and "escapes" never stops being complicated: zoom in forever
        and new structure keeps arriving, all of it out of that one line.
      </div>
      {/* "Start with c=0, trace it by hand, then try the others, the
          question is always the same" is three lines of stage direction for
          a list of labelled buttons. One line plus a pill. */}
      <div style={{display:"flex",alignItems:"center",gap:"0.6rem",flexWrap:"wrap",
        padding:"0 0.9rem"}}>
        <span style={{display:"inline-flex",alignItems:"center",gap:"0.45rem",
          fontFamily:"'DM Mono',monospace",fontSize:"0.92rem",fontWeight:800,
          letterSpacing:"0.08em",textTransform:"uppercase",color:pal.warmT,
          background:dark?`${pal.warm}22`:`${pal.warm}12`,border:`1.5px solid ${pal.warm}`,
          borderRadius:20,padding:"0.34rem 0.9rem"}}>
          <motion.span animate={{scale:[1,1.25,1]}}
            transition={{duration:1.5,repeat:Infinity,ease:"easeInOut"}}
            style={{display:"inline-block"}}>👆</motion.span>
          Pick a c
        </span>
        <span style={{fontSize:"1.12rem",color:pal.ink}}>
          start at <strong style={{color:pal.sageT}}>c = 0</strong>, then try the rest
        </span>
      </div>
    </motion.div>

    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.35,duration:0.4}}
      style={{background:dark?"#1a1510":"#faf7f2",
        border:`2px solid ${bounded?pal.sage:"#A32D2D"}`,
        boxShadow:dark?`0 6px 24px rgba(0,0,0,0.35)`:`0 6px 20px ${bounded?pal.sage:"#A32D2D"}12`,
        borderRadius:16,padding:"1rem",marginBottom:"0.9rem",transition:"border-color 0.4s, box-shadow 0.4s"}}>
      {/* Preset points */}
      <div style={{marginBottom:"0.9rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.45rem",
          color:pal.ink,fontWeight:800,marginBottom:"0.8rem",lineHeight:1.4}}>
          Bounded, or escapes?
        </div>
        <div style={{display:"flex",flexDirection:"column",gap:"0.5rem"}}>
          {/* Every preset has to be settled inside the twelve iterations
              this slide runs, or the picture, the badge and the note all
              agree on the wrong answer: c = −0.7+0.27i is quiet for a long
              time and then escapes at step 102, which twelve iterations never
              see, so it reads as deep in the set when it is outside it.
              c = −0.1+0.75i sits in the period-3 bulb, is on the sliders' own
              0.05 grid so its label is exact, and locks into a visible
              three-point cycle, a different behaviour from every other preset
              rather than a fifth version of "bounded". Each note arrives with
              the orbit rather than before the row is clicked, so the list is
              a question and the graph is the answer. */}
          {[
            {re:0,   im:0,    label:"c = 0",          note:"stays at 0 forever",          col:pal.sage,  type:"bounded"},
            {re:-2,  im:0,    label:"c = −2",         note:"right on the boundary",       col:pal.sand,  type:"edge"},
            {re:0.3, im:0.5,  label:"c = 0.3+0.5i",   note:"spirals in, stays bounded",   col:pal.warm,  type:"bounded"},
            {re:0.5, im:0.5,  label:"c = 0.5+0.5i",   note:"escapes in a few steps",      col:"#A32D2D", type:"escapes"},
            {re:-0.1,im:0.75, label:"c = −0.1+0.75i", note:"locks into a 3-step cycle",   col:"#7b5ea7", type:"bounded"},
            {re:1,   im:0,    label:"c = 1",           note:"escapes to infinity",          col:"#A32D2D", type:"escapes"},
          ].map(({re,im,label,note,col,type:ptype})=>{
            const sel = c_re===re && c_im===im
            const inSet = ptype==="bounded"||ptype==="edge"
            return (
              <motion.button key={label} whileHover={{y:-2,boxShadow:`0 6px 18px ${col}30`}} whileTap={{scale:0.97}}
                onClick={()=>{setCRe(re);setCIm(im);setPhase(1)}}
                style={{display:"flex",alignItems:"center",gap:"1rem",
                  padding:"0.85rem 1.1rem",borderRadius:12,cursor:"pointer",
                  textAlign:"left",width:"100%",
                  border:`2px solid ${sel?col:pal.bdr}`,
                  background:sel
                    ?dark?`${col}22`:`${col}10`
                    :dark?"rgba(255,255,255,0.03)":"rgba(0,0,0,0.02)",
                  boxShadow:sel?`0 4px 20px ${col}40`:"none",
                  transition:"all 0.25s"}}>
                {/* Colour bar on left */}
                <div style={{width:4,alignSelf:"stretch",borderRadius:4,
                  background:col,flexShrink:0,opacity:sel?1:0.5}}/>
                {/* Label + note */}
                <div style={{flex:1,minWidth:0}}>
                  <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",
                    color:sel?col:pal.ink,fontWeight:800,marginBottom:"0.2rem"}}>
                    {label}
                  </div>
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.02rem",
                    color:sel?col:pal.ink2,lineHeight:1.45,minHeight:"1.45em"}}>
                    {sel?note:""}
                  </div>
                </div>
                {/* Badge */}
                <div style={{flexShrink:0,padding:"0.3rem 0.75rem",borderRadius:20,
                  background:sel
                    ?(inSet?dark?"rgba(45,90,78,0.35)":"rgba(45,90,78,0.15)"
                           :dark?"rgba(163,45,45,0.35)":"rgba(163,45,45,0.15)")
                    :dark?"rgba(255,255,255,0.06)":"rgba(0,0,0,0.05)",
                  border:`1.5px solid ${sel?(inSet?pal.sage:"#A32D2D"):pal.bdr}`,
                  fontFamily:"'DM Mono',monospace",fontSize:"0.98rem",fontWeight:800,
                  color:sel?(inSet?pal.sageT:"#A32D2D"):pal.ink2,
                  whiteSpace:"nowrap",minWidth:28,textAlign:"center"}}>
                  {sel?(inSet?"in set":"escapes"):"?"}
                </div>
              </motion.button>
            )
          })}
        </div>
      </div>
      {/* Fine-tuning sliders */}
      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"0.6rem",marginBottom:"0.8rem",
        padding:"0.6rem 0.8rem",borderRadius:10,
        background:dark?"rgba(255,255,255,0.03)":"rgba(0,0,0,0.02)",
        border:`1px solid ${pal.bdr}`}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",fontWeight:700,color:pal.ink2,
          gridColumn:"1/-1",marginBottom:"0.35rem"}}>or fine-tune:</div>
        {[
          {label:"Re(c)",val:c_re,set:setCRe,min:-2,max:1,step:0.05,col:pal.warm},
          {label:"Im(c)",val:c_im,set:setCIm,min:-1.5,max:1.5,step:0.05,col:pal.sage},
        ].map(({label,val,set,min,max,step,col})=>(
          <div key={label}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.98rem",
              color:col,fontWeight:800,marginBottom:"0.25rem"}}>
              {label} = <motion.span key={val.toFixed(2)} initial={{opacity:0.5}} animate={{opacity:1}} transition={{duration:0.15}} style={{display:"inline-block",fontSize:"1.3rem"}}>{val.toFixed(2)}</motion.span>
            </div>
            <DragTrack dark={dark} value={val} min={min} max={max} step={step} col={col}
              onChange={v=>{set(v);setPhase(1)}}/>
          </div>
        ))}
      </div>

      <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{display:"block",maxWidth:320,margin:"0 auto"}}>
        <Axes ox={cx} oy={cy} W={W} H={H} sx={sc} sy={sc} dark={dark} xLabel="Re" yLabel="Im"/>
        <circle cx={cx} cy={cy} r={2*sc} fill="none" stroke={dark?"#2a2620":"#ddd5c8"} strokeWidth={1} strokeDasharray="4,3"/>
        <text x={cx+2*sc+5} y={cy-5} fontSize={13} fontWeight="bold" fontFamily="DM Mono" fill={dark?"#9e9080":"#4a4540"}>|z|=2</text>
        {pts.slice(0,Math.min(pts.length,8)).map((pt,i)=>{
          if(i===0)return null
          const pv=pts[i-1]
          if(Math.abs(pt.re)>3||Math.abs(pt.im)>3)return null
          return <line key={i}
            x1={cx+pv.re*sc} y1={cy-pv.im*sc}
            x2={cx+pt.re*sc} y2={cy-pt.im*sc}
            stroke={bounded?pal.sage:"#A32D2D"} strokeWidth={1.2} opacity={0.6}/>
        })}
        {pts.slice(1,Math.min(pts.length,8)).map((pt,i)=>{
          if(Math.abs(pt.re)>3||Math.abs(pt.im)>3)return null
          return <circle key={i} cx={cx+pt.re*sc} cy={cy-pt.im*sc} r={3}
            fill={bounded?pal.sage+"99":"#A32D2D99"}/>
        })}
        <circle cx={cx+c_re*sc} cy={cy-c_im*sc} r={7}
          fill={bounded?pal.sage:"#A32D2D"} stroke="#fff" strokeWidth={1.5}/>
        <text x={cx+c_re*sc+11} y={cy-c_im*sc-6} fontSize={18} fontFamily="DM Mono"
          fill={bounded?pal.sage:"#A32D2D"} fontWeight={700}>c</text>
      </svg>

      <motion.div key={String(bounded)} initial={{scale:0.9,opacity:0}} animate={{scale:1,opacity:1}}
        style={{textAlign:"center",marginTop:"0.7rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",
          color:bounded?pal.sageT:"#A32D2D",fontWeight:800,lineHeight:1.35}}>
          {bounded?"Bounded: c is in the set":"Escapes: c is outside the set"}
        </div>
        {/* This is the live count the verdict above it rests on, so it
            clears the 1.15rem body floor. */}
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.15rem",fontWeight:700,color:pal.ink2,marginTop:"0.25rem"}}>
          after {Math.min(pts.length-1,12)} iterations of z → z²+c
        </div>
      </motion.div>
    </motion.div>

    {phase>=1&&(
      <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}} style={{marginBottom:"0.9rem"}}>
        {/* `quick`: three lines of arithmetic and done. It sits right after
            the reader has clicked through the flashier preset values, so the
            bridge names that contrast rather than dressing it up. */}
        {/* The bridge stops short of the trace. Performing its first step is
            the same step the prompt below walks out in full, so the hand-over
            would be answering its own question. */}
        <SlideMCQ dark={dark} topic="Tracing the orbit of c = 0" flavour="quick"
          bridge="Every preset you clicked was settled by the picture. This one is small enough to settle by hand."
          coachTip="Staying real and staying bounded are separate properties, and only one is being asked about. The real axis carries plenty of orbits that run off to infinity."
          /* The ask names the two things the answer has to carry, so option
             B, "c = 0 is real, so the orbit stays real", is visibly not an
             answer to it rather than an unlucky one. A prompt ending on "What
             happens?" leaves B a perfectly true description of what happens,
             and the question with two defensible answers. It is also what
             Pi's line about real and bounded being separate properties is
             there to be about. */
          prompt={<>Trace <strong>c = 0</strong> by hand: z₀ = 0, then z₁ = 0²+0, then z₂ = z₁²+0, and on. Where does that orbit end up, and is c = 0 in the set?</>}
          options={["0→0→0→… it never moves, so c=0 is in the set","c=0 is real, so the orbit stays real","The orbit creeps upwards and escapes after many steps","z→z²+0=z², which grows without bound from z₀=0"]}
          correct={0}
          hint="Work out z₁ from z₀ = 0, then ask whether z₂ has any way of coming out different from z₁. Whatever this orbit is doing by the second step, it is doing forever."
          explanation={<>
            <ExFacts dark={dark} accent={pal.sand} items={[
              {term:"c = 0", does:"Never moves", note:"0 → 0 → 0 → …, a fixed point and the simplest bounded orbit there is", color:pal.sageT},
              {term:"c = 0.5+0.5i", does:"Escapes in a few steps", note:"the very same formula, a different value of c", color:pal.warmT},
            ]}/>
            <ExNote dark={dark} accent={pal.warm} label="Why this is the point">
              The boundary between staying and escaping is the Mandelbrot set: <strong>infinite complexity from one rule.</strong>
            </ExNote>
          </>}
          takeaway={<>The rule is the same everywhere. All the structure comes from which starting point you hand it, not from the formula being complicated.</>}
          onDone={()=>setAns(0)}/>
      </motion.div>
    )}

    {ok&&(
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
        <SlideVerdict dark={dark}/>
        <LevelBadge dark={dark} label="🌀 Mandelbrot: z→z²+c · infinite complexity, one rule"/>
        <Next dark={dark} onClick={next}/>
      </motion.div>
    )}
  </>
}

// ── Cx_S8: the Fundamental Theorem, the climax ────────────────────────────────
function Cx_S8({next, dark, onGoToPractice}) {
  const pal = P(dark)
  const [guesses, setGuesses] = useState({})
  const [revealed, setRevealed] = useState(new Set())
  const [reactions, setReactions] = useState({})
  // This slide mounts FOUR guess widgets at once, one per polynomial. A
  // private anti-repeat ref pair per widget only ever stops ONE polynomial
  // from repeating itself, so two neighbouring rows can still independently
  // land on the exact same sentence. One shared pair for the whole slide
  // gives every row the same "do not repeat what was just said" memory.
  const slideCorrectRef = useRef(-1)
  const slideWrongRef = useRef(-1)
  const allRevealed = revealed.size === 4

  const polys = [
    {eq:"z² + 1 = 0", degree:2, totalRoots:2,
     roots:["i","−i"], col:pal.warm,
     insight:"No real solutions, but exactly 2 in ℂ. The degree decides."},
    {eq:"z³ − 1 = 0", degree:3, totalRoots:3,
     roots:["1","e^(2πi/3)","e^(4πi/3)"], col:pal.sage,
     // The equilateral triangle is the one hunted two slides back, on the
     // roots-of-unity slide, and not on the Mandelbrot slide immediately
     // before this one. A reference that sends the reader to the wrong place
     // is worse than none.
     insight:"One real, two complex. Always 3 total. The triangle you hunted on the roots-of-unity slide."},
    {eq:"z⁴ + 4 = 0", degree:4, totalRoots:4,
     roots:["1+i","1−i","−1+i","−1−i"], col:pal.sand,
     insight:"Zero real roots. Four complex. The degree never lies."},
    {eq:"z⁵ − 1 = 0", degree:5, totalRoots:5,
     roots:["1","e^(2πi/5)","e^(4πi/5)","e^(6πi/5)","e^(8πi/5)"], col:"#7b5ea7",
     insight:"A regular pentagon on the unit circle. Always exactly 5."},
  ]

  function guess(polyIdx,n){
    const {totalRoots}=polys[polyIdx]
    if(guesses[polyIdx]===totalRoots)return // locked once correct, else retry
    setGuesses(g=>({...g,[polyIdx]:n}))
    const right = n===totalRoots
    playSound(right?"discover":"wrong")
    // randomVariant WRITES to the ref it is handed, which is how the
    // anti-repeat works, so it is rolled once out here. React is free to run
    // an updater more than once for one setState, which advances the shared
    // cursor twice and can hand the row a different line from the one the
    // cursor then remembers, the exact failure the shared ref pair prevents.
    const line = right
      ? randomVariant(CORRECT_LINES, slideCorrectRef)
      : randomVariant(CX_WRONG_LINES, slideWrongRef)
    setReactions(r=>({...r,[polyIdx]: line}))
    if(right) setRevealed(r=>{const nr=new Set(r);nr.add(polyIdx);return nr})
  }

  return <>
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:"Every equation has exactly as many roots as its degree. Every one." },
    ]}/>
    {/* Hero */}
    <motion.div initial={{opacity:0,y:-12}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={pal.sand}>The Fundamental Theorem</SlideEyebrow>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.57rem",fontWeight:800,letterSpacing:"-0.015em",
        color:pal.warmT,lineHeight:1.22,marginBottom:"0.5rem"}}>
        ℂ closes algebra.
      </div>
    </motion.div>

    {/* Matrix moment: readable, large */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.15,duration:0.4}}
      style={{borderRadius:16,overflow:"hidden",marginBottom:"1rem",
        boxShadow:dark?"0 8px 40px rgba(0,0,0,0.55)":"0 8px 32px rgba(0,0,0,0.12)"}}>

      {/* Narrative */}
      <div style={{background:dark?"#181208":"#fefaf2",
        padding:"1.3rem 1.4rem",
        borderBottom:`2px solid ${pal.sand}33`}}>
        {/* Two paragraphs each carrying three beats become two colour
            matched cards, one per number system, so the comparison the slide
            is making is a comparison that can be seen. */}
        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"0.7rem",marginBottom:"1rem"}}>
          {[
            {col:pal.warm,sym:"ℝ",head:"one dimension",
             body:<>A single line. Powerful, but incomplete: some equations had no solution
               at all, and you accepted <em>"impossible"</em> as an answer.</>},
            {col:pal.sage,sym:"ℂ",head:"the full plane",
             body:<>Two dimensions, every point reachable.{" "}
               <strong style={{color:pal.warmT}}>i²=−1</strong> was never a trick, it was the key
               that unlocked the second axis.</>},
          ].map(({col,sym,head,body},i)=>(
            <div key={i} style={{borderRadius:12,padding:"0.85rem 0.95rem",
              border:`2px solid ${col}`,background:dark?`${col}16`:`${col}0b`}}>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.4rem",fontWeight:800,
                color:col,lineHeight:1.1}}>{sym}</div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.92rem",fontWeight:800,
                letterSpacing:"0.06em",textTransform:"uppercase",color:col,marginBottom:"0.35rem"}}>{head}</div>
              <div style={{fontSize:"1.15rem",color:pal.ink,lineHeight:1.65}}>{body}</div>
            </div>
          ))}
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.25rem",
          color:pal.sandT,fontWeight:700,lineHeight:1.65,
          borderLeft:`4px solid ${pal.sand}`,paddingLeft:"1rem"}}>
          Discovering ℂ is like realising you lived inside a line
          when the whole plane was always there.
        </div>
      </div>

      {/* Footer bar */}
      <div style={{background:pal.warm,padding:"1rem 1.4rem",
        display:"flex",justifyContent:"space-between",alignItems:"center",flexWrap:"wrap",gap:"0.5rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.25rem",
          color:"#fff",fontWeight:700}}>
          In ℝ: algebra is incomplete.
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.25rem",
          color:"#fff",fontWeight:700}}>
          In ℂ: algebra closes.
        </div>
      </div>
    </motion.div>

    {/* Fundamental Theorem */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.25,duration:0.4}}
      style={{borderRadius:14,overflow:"hidden",marginBottom:"1rem",
        border:`2px solid ${pal.warm}44`}}>
      <div style={{background:dark?"rgba(200,96,42,0.12)":"rgba(200,96,42,0.07)",
        padding:"1rem 1.3rem"}}>
        {/* The theorem itself is the biggest thing in its own card. */}
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",
          color:pal.warmT,fontWeight:800,letterSpacing:"0.1em",textTransform:"uppercase",
          marginBottom:"0.5rem"}}>
          Fundamental Theorem of Algebra
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.1rem",
          color:pal.ink,lineHeight:1.3,marginBottom:"0.5rem",fontWeight:800,
          letterSpacing:"-0.02em"}}>
          Degree n → <span style={{color:pal.warmT}}>exactly n roots</span> in ℂ.
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
          color:pal.ink,lineHeight:1.8}}>
          Always. No exceptions. Gauss proved it in his doctoral thesis in 1799, then went back
          and proved it three more times over his life.
          <br/>
          Over <strong style={{color:pal.warmT}}>ℝ</strong>: x²+1=0 has no solution.{" "}
          Over <strong style={{color:pal.sageT}}>ℂ</strong>: always exactly 2 roots.
        </div>

        {/* "Exactly n roots, no exceptions" is only true when roots are
            counted with multiplicity: (z−1)² = 0 has degree 2 and one
            distinct root. The caveat is not a footnote, it is the reason the
            theorem can be an equality at all, and it connects straight back
            to the factor theorem in the Polynomials chapter. The line saying
            what the theorem buys the reader goes with it. */}
        <div style={{marginTop:"0.9rem",padding:"0.85rem 1rem",borderRadius:12,
          borderLeft:`5px solid ${pal.sand}`,background:dark?`${pal.sand}18`:`${pal.sand}0d`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.85rem",fontWeight:800,
            letterSpacing:"0.1em",textTransform:"uppercase",color:pal.sandT,marginBottom:"0.3rem"}}>
            One piece of fine print, and it matters
          </div>
          <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.8}}>
            The n is counted <b style={{color:pal.sandT}}>with multiplicity</b>. (z−1)² = 0 has
            degree 2 and only one distinct root, but that root is used twice, so the count still
            comes to 2. Said the other way round, which is the useful way: every degree-n
            polynomial splits completely into <b style={{color:pal.sandT}}>n linear factors</b>{" "}
            over ℂ, and never gets stuck part-way.
          </div>
          <div style={{marginTop:"0.5rem",fontSize:"1.18rem",color:pal.ink2,lineHeight:1.8}}>
            That is what you reach for it for: you always know in advance how many roots you are
            hunting, so you know when to stop looking.
          </div>
        </div>
      </div>
      <div style={{background:dark?"rgba(200,96,42,0.06)":"rgba(200,96,42,0.03)",
        padding:"0.7rem 1.3rem",borderTop:`1px solid ${pal.warm}33`,
        fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,color:pal.ink,
        lineHeight:1.5}}>
        Now call the root count on each of these.
      </div>
    </motion.div>

    {/* Polynomial guessing game */}
    {/* The module's last challenge gets ONE header and ONE hand-over for the
        whole set rather than four, because four rows are mounted at once and
        four autoSpeak avatars would fight each other for the voice channel,
        the same collision SlideIntro documents above. With no banner, four
        guess rows simply appear under the theorem card with nothing marking
        the switch from reading to being tested. `last` is literal here:
        nothing else on this topic follows. */}
    <div style={{position:"relative",marginBottom:"0.9rem"}}>
      <CoachBridge dark={dark} bridge="Four polynomials, and not one of them is going to be solved. How many real roots each has swings about from row to row; the count the theorem above fixes is a different count."
        answered={revealed.size>0}/>
      <ChallengeBanner col={pal.sand} label="Count the roots" dark={dark} flavour="last"/>
    </div>
    <div style={{display:"flex",flexDirection:"column",gap:"0.8rem",marginBottom:"1rem"}}>
      {polys.map(({eq,degree,totalRoots,roots,col,insight},i)=>{
        const myGuess=guesses[i], isRevealed=revealed.has(i)
        const correct = myGuess===totalRoots
        return(
          <motion.div key={i}
            initial={{opacity:0,x:-12}} animate={{opacity:1,x:0}}
            transition={{delay:0.3+i*0.07,duration:0.35}}
            style={{borderRadius:14,border:`2px solid ${isRevealed?col:pal.bdr}`,
              overflow:"hidden",transition:"border-color 0.4s",
              boxShadow:isRevealed?(dark?`0 4px 20px ${col}33`:`0 4px 16px ${col}22`):"none"}}>
            <div style={{padding:"1rem 1.2rem",
              background:isRevealed?dark?`${col}18`:`${col}09`
                :dark?"rgba(255,255,255,0.03)":"rgba(0,0,0,0.02)",
              transition:"background 0.4s"}}>
              {/* Equation: large */}
              {/* The equation being judged is the hero of its row. */}
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"2rem",
                color:col,fontWeight:800,marginBottom:"0.6rem",letterSpacing:"-0.02em"}}>
                {eq}
              </div>
              {!isRevealed?(
                <>
                  <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.18rem",
                    color:pal.ink2,marginBottom:"0.7rem"}}>
                    How many roots in ℂ?
                    <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.02rem",
                      fontWeight:700,color:pal.ink2,marginLeft:"0.5rem"}}>(degree = {degree})</span>
                  </div>
                  <div style={{display:"flex",gap:"0.5rem",flexWrap:"wrap"}}>
                    {[0,1,2,3,4,5].filter(n=>n<=degree+1).map(n=>{
                      const sel=myGuess===n
                      const wrongSel = sel && myGuess!==totalRoots
                      return <motion.button key={n} whileHover={{scale:1.08,y:-2}} whileTap={{scale:0.88}}
                        onClick={()=>guess(i,n)}
                        style={{padding:"0.6rem 1.2rem",borderRadius:10,border:"none",
                          fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:sel?700:400,
                          cursor:"pointer",
                          background:wrongSel?"#A32D2D":sel?col:dark?"rgba(255,255,255,0.08)":"rgba(0,0,0,0.05)",
                          color:sel?"#fff":pal.ink,
                          transition:"background 0.15s"}}>{n}</motion.button>
                    })}
                  </div>
                  {myGuess!==undefined&&myGuess!==totalRoots&&(
                    <motion.div initial={{opacity:0,y:-4}} animate={{opacity:1,y:0}}
                      style={{marginTop:"0.7rem",padding:"0.7rem 0.9rem",borderRadius:10,
                        background:dark?"rgba(163,45,45,0.15)":"rgba(163,45,45,0.08)",
                        border:"2px solid #A32D2D"}}>
                      <div style={{marginBottom:"0.5rem"}}>
                        <Coach mood="wrong" message={reactions[i]||"Not quite"} size={50} showBubble={true} autoSpeak dark={dark}/>
                      </div>
                      {/* This points at the one thing the count depends
                          on. Printing the answer and then saying "Try
                          again" leaves the retry with nothing in it but
                          clicking the number just given. */}
                      <div style={{fontSize:"1.22rem",color:pal.ink,lineHeight:1.7}}>
                        The count is not how many roots are <b style={{color:col}}>real</b>, and
                        not how many you could write down. Every one of these has roots off the
                        real line as well, and the theorem above says how many there are all
                        told.
                      </div>
                    </motion.div>
                  )}
                </>
              ):(
                <motion.div initial={{opacity:0,y:4}} animate={{opacity:1,y:0}}>
                  <div style={{display:"flex",gap:"0.5rem",flexWrap:"wrap",marginBottom:"0.6rem"}}>
                    {roots.map((root,j)=>(
                      <div key={j} style={{background:dark?`${col}25`:`${col}12`,
                        border:`1.5px solid ${col}`,borderRadius:9,
                        padding:"0.3rem 0.8rem",
                        fontFamily:"'Fraunces',serif",fontSize:"1.4rem",
                        color:col,fontWeight:800}}>
                        {root}
                      </div>
                    ))}
                  </div>
                  <div style={{marginBottom:"0.4rem"}}>
                    <Coach mood="correct" message={reactions[i]||"That's the one."} size={50} showBubble={true} autoSpeak dark={dark}/>
                  </div>
                  <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.18rem",
                    color:pal.ink,lineHeight:1.7}}>{insight}</div>
                </motion.div>
              )}
            </div>
          </motion.div>
        )
      })}
    </div>

    {/* Final reveal */}
    {allRevealed&&(
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.2}}
        style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",
          boxShadow:dark?"0 6px 32px rgba(200,96,42,0.4)":"0 6px 28px rgba(200,96,42,0.15)"}}>
        <div style={{background:pal.warm,padding:"1.1rem 1.4rem",textAlign:"center"}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.6rem",
            color:"#fff",fontWeight:700}}>
            Degree n → exactly n roots in ℂ. Always.
          </div>
        </div>
        <div style={{background:dark?"#181208":"#fefaf2",
          padding:"1.2rem 1.4rem",
          borderTop:`2px solid ${pal.warm}`,fontSize:"1.18rem",color:pal.ink,lineHeight:1.9}}>
          <div style={{fontFamily:"'Fraunces',serif",marginBottom:"1rem"}}>
            <strong style={{color:pal.warmT}}>i²=−1</strong> was the whole of the invention, and
            you have now seen where it goes: a complete, closed number system, the only one where
            every polynomial equation has a solution.
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
            color:pal.sandT,fontWeight:700,marginBottom:"1rem",
            borderLeft:`4px solid ${pal.sand}`,paddingLeft:"1rem",lineHeight:1.7}}>
            You're no longer playing in a subset of mathematics.
            You're playing in the full game.
          </div>
          {/* Toolkit */}
          <div style={{display:"flex",flexDirection:"column",gap:"0.5rem"}}>
            {[
              {t:"Two forms",       d:"a+bi for algebra · re^(iθ) for geometry"},
              {t:"Euler's formula", d:"e^(iθ) = cos θ + i sin θ"},
              {t:"De Moivre",       d:"(re^(iθ))^n = r^n · e^(inθ)"},
              {t:"Roots",           d:"degree n → exactly n roots in ℂ"},
              {t:"Rotations",       d:"×i rotates 90°, the basis of signal processing"},
            ].map(({t,d})=>(
              <div key={t} style={{display:"flex",gap:"1rem",alignItems:"baseline",
                padding:"0.6rem 0.9rem",borderRadius:10,
                background:dark?"rgba(255,255,255,0.05)":"rgba(0,0,0,0.03)"}}>
                <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.16rem",
                  color:pal.warmT,fontWeight:700,flexShrink:0,minWidth:130}}>{t}</span>
                <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.05rem",
                  color:pal.ink2,lineHeight:1.55}}>{d}</span>
              </div>
            ))}
          </div>
        </div>
        <SlideVerdict dark={dark}/>
        <LevelBadge dark={dark} label="ℂ: the only algebraically closed field"/>
        <motion.button onClick={()=>onGoToPractice?.()}
          whileHover={{y:-2}} whileTap={{scale:0.97}}
          style={{display:"block",width:"100%",padding:"1rem",background:pal.warm,border:"none",
            borderRadius:"0 0 16px 16px",color:"#fff",fontSize:"1.18rem",fontWeight:700,
            cursor:"pointer",boxShadow:`0 6px 24px ${pal.warm}44`}}>
          Go to Practice →
        </motion.button>
      </motion.div>
    )}

    {/* This is the one thing the reader cannot see at a glance, namely how
        much of the set is still standing. A second copy of the instruction
        already printed above the rows is overhead, and it would point at an
        affordance that does not exist: there is no reveal button, a correct
        count opens its own row. */}
    {!allRevealed&&(
      <motion.div initial={{opacity:0}} animate={{opacity:1}} transition={{delay:1.5}}
        style={{textAlign:"center",fontFamily:"'Fraunces',serif",fontSize:"1.17rem",
          color:pal.ink2}}>
        {revealed.size} of 4 counted
      </motion.div>
    )}
  </>
}


// ── CxS0: module-level concept hook, cards only ──────────────────────────────
// A dedicated hook slide before the first interactive mechanic, introducing
// the CONCEPT alone, why complex numbers exist and what gets built, with
// zero assumed familiarity with any drag or click control not yet seen. See
// _PROPAGATION_STANDARD.md, and QuadS0 in the reference module for the exact
// shape being mirrored here.
function CxS0({next, dark}) {
  const pal = P(dark)
  // Real-world applications live INSIDE the imaginary world panel, as
  // signals arriving through the portal, not as a separate row of cards.
  const SIGNALS = [
    { icon:"⚡", label:"AC circuits", pos:"22%" },
    { icon:"📡", label:"Signal processing", pos:"50%" },
    { icon:"🌀", label:"Fractals", pos:"78%" },
  ]
  // What is ahead: a portal directory, a vertical annotated list, not a row
  // of equal cards.
  const BUILD = [
    { icon:"🔄", text:"Rotate a number 90° just by multiplying it." },
    { icon:"📐", text:"Multiply lengths and add angles instead of expanding algebra." },
    { icon:"⬡", text:"Find every root of an equation: always exactly as many as its degree." },
  ]
  return <>
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:"Every number you've met lives on one line. There's a door on it." },
    ]}/>
    <motion.div initial={{opacity:0,y:-6}} animate={{opacity:1,y:0}} style={{textAlign:"center",marginBottom:"1.2rem"}}>
      <div style={{marginBottom:"0.8rem"}}>
        <SlideEyebrow dark={dark} color={pal.sand} center>Before we touch anything</SlideEyebrow>
      </div>
      <h2 style={{fontFamily:"'Fraunces',serif",fontSize:"2.22rem",fontWeight:800,letterSpacing:"-0.015em",
        lineHeight:1.25,marginTop:0,color:pal.ink}}>
        What even is an "imaginary" number?
      </h2>
    </motion.div>

    {/* WORLD 1, the real line. The panel squares a few real numbers in view,
        lets the reader see that every result is zero or positive, and then
        states the conclusion in words. Pinning a "?" gap circle on top of the
        0 dot and saying "somewhere near 0 sits the answer" is actively
        misleading: the answer to x²=−1 is not located near 0 and is not
        located anywhere on this line at all, so giving it a specific spot
        invents a position for something that has none. */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.1}}
      style={{padding:"1.3rem 1.4rem 1.6rem",borderRadius:"16px 16px 4px 4px",
        background:dark?"#1a1714":"#fff",border:`1.5px solid ${pal.bdr}`,borderBottom:"none",
        position:"relative"}}>
      {/* This panel's content and argument are protected. The squared values
          and the conclusion are what the panel exists to show, so they clear
          the body type floors. */}
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",fontWeight:800,color:pal.ink2,
        textTransform:"uppercase",letterSpacing:"0.1em",marginBottom:"1.1rem"}}>The world you know · the real line</div>
      <div style={{position:"relative",height:78,margin:"0 0.5rem"}}>
        <div style={{position:"absolute",left:0,right:0,top:22,height:2,background:pal.bdr}}/>
        {[-2,-1,0,1,2].map(n=>(
          <div key={n} style={{position:"absolute",left:`${((n+2)/4)*100}%`,top:0,
            transform:"translateX(-50%)",display:"flex",flexDirection:"column",alignItems:"center"}}>
            <div style={{width:9,height:9,borderRadius:"50%",background:n===0?pal.warm:pal.ink2,marginTop:17}}/>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.08rem",fontWeight:700,
              color:n===0?pal.warmT:pal.ink2,
              marginTop:"0.6rem",whiteSpace:"nowrap"}}>{n}<sup>2</sup>&nbsp;=&nbsp;{n*n}</div>
          </div>
        ))}
      </div>
      <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}} transition={{delay:0.7}}
        style={{display:"flex",alignItems:"flex-start",gap:"0.7rem",marginTop:"1.1rem",
          padding:"0.85rem 1rem",borderRadius:10,background:`${pal.warm}14`,border:`1.5px dashed ${pal.warm}`}}>
        <div style={{fontSize:"1.25rem",flexShrink:0,color:pal.warmT,lineHeight:1}}>✕</div>
        <div style={{fontSize:"1.15rem",color:pal.ink,lineHeight:1.65}}>
          Every square above comes out <strong>zero or positive</strong>, and that's true for every
          point on this line, not just the five shown. Keep checking forever and you'll
          never find one that squares to <strong style={{color:pal.warmT}}>−1</strong>: the answer to
          x² = −1 doesn't have an address on this line. It isn't hiding near 0; it just isn't here.
        </div>
      </motion.div>
    </motion.div>

    {/* THE PORTAL, the seam between the two worlds, where the line turns 90°
        into an axis of its own. This IS the core concept, not a separate
        boxed callout. */}
    <motion.div initial={{opacity:0,scale:0.85}} animate={{opacity:1,scale:1}} transition={{delay:0.85,type:"spring",stiffness:220}}
      style={{position:"relative",zIndex:2,margin:"-1.3rem auto -1.3rem",width:124,height:124,
        borderRadius:"50%",
        background:dark?`radial-gradient(circle, ${pal.warm}38 0%, #1a1510 72%)`:`radial-gradient(circle, ${pal.warm}2a 0%, #fffdf8 72%)`,
        border:`2.5px solid ${pal.warm}`,boxShadow:`0 0 0 7px ${dark?"#14110d":"#f2ede4"}, 0 8px 24px rgba(0,0,0,0.18)`,
        display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center"}}>
      <motion.div animate={{rotate:[0,90,90,0]}} transition={{duration:3.4,times:[0,0.5,0.85,1],repeat:Infinity,repeatDelay:1.4,ease:"easeInOut"}}
        style={{width:30,height:3,background:pal.warm,borderRadius:2,marginBottom:"0.45rem"}}/>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.55rem",color:pal.ink,fontWeight:800,
        letterSpacing:"-0.01em"}}>i² = −1</div>
    </motion.div>

    {/* WORLD 2, the imaginary axis beyond the door. The real-world uses of i
        arrive here as signals along the axis, woven into this world rather
        than listed as a separate row of icon cards. */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}
      style={{padding:"1.7rem 1.4rem 1.4rem",borderRadius:"4px 4px 16px 16px",
        background:dark?`linear-gradient(180deg, #1c1710 0%, #241a12 100%)`:`linear-gradient(180deg, #fdf7ec 0%, #f7ecd6 100%)`,
        border:`1.5px solid ${pal.sand}70`,borderTop:"none",marginBottom:"1.4rem"}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",fontWeight:800,color:pal.sandT,
        textTransform:"uppercase",letterSpacing:"0.1em",textAlign:"center",marginBottom:"1.1rem"}}>Beyond the door · the imaginary axis</div>
      <div style={{position:"relative",height:76,margin:"0 0.5rem"}}>
        <div style={{position:"absolute",left:0,right:0,top:"50%",height:2,background:`${pal.sand}55`}}/>
        {SIGNALS.map((s,i)=>(
          <motion.div key={s.label} initial={{opacity:0,y:-10,scale:0.6}} animate={{opacity:1,y:0,scale:1}}
            transition={{delay:1.1+i*0.15,type:"spring",stiffness:300}}
            style={{position:"absolute",left:s.pos,top:"50%",transform:"translate(-50%,-50%)",
              width:56,height:56,borderRadius:"50%",background:dark?"#241a12":"#fff",
              border:`2px solid ${pal.sand}`,display:"flex",alignItems:"center",justifyContent:"center",
              boxShadow:`0 0 12px ${pal.sand}33`,fontSize:"1.4rem"}}>
            {s.icon}
          </motion.div>
        ))}
      </div>
      <div style={{display:"flex",gap:"0.6rem",marginTop:"0.8rem"}}>
        {SIGNALS.map(s=>(
          <div key={s.label} style={{flex:1,textAlign:"center",fontSize:"1.05rem",fontWeight:600,color:pal.ink2,lineHeight:1.4}}>{s.label}</div>
        ))}
      </div>
      <div style={{textAlign:"center",fontSize:"1.15rem",color:pal.ink,marginTop:"1.1rem",lineHeight:1.6}}>
        Every signal here is real engineering. The tool that describes it{" "}
        <strong style={{color:pal.warmT}}>had to be invented one axis over</strong>.
      </div>
    </motion.div>

    {/* Two load-bearing answers to what inventing i BUYS, which is the only
        thing that stops i² = −1 reading as an arbitrary decree. Showing
        beautifully WHERE i lives says nothing about that.
        (1) The decision is made exactly once, since every other property of
        i is forced by ordinary arithmetic rather than chosen, and
        (2) the Fundamental Theorem of Algebra, which is the reason the
        invention stops here: over the complex numbers every polynomial that
        is not constant has a root, so a degree-n polynomial has exactly n
        roots counted with multiplicity, and no further number system is ever
        needed.
        The protected real-line panel above is untouched. */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:1.35}}
      style={{borderRadius:16,padding:"1.15rem 1.25rem",marginBottom:"1.3rem",
        border:`2px solid ${pal.sage}`,background:dark?`${pal.sage}14`:`${pal.sage}0a`}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",fontWeight:800,
        letterSpacing:"0.1em",textTransform:"uppercase",color:pal.sageT,marginBottom:"0.55rem"}}>
        Why invent a number at all
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.65rem",fontWeight:800,
        color:pal.ink,lineHeight:1.35,letterSpacing:"-0.015em",marginBottom:"0.9rem"}}>
        One invention, and{" "}
        <span style={{color:pal.sageT}}>nothing ever had to be invented again.</span>
      </div>
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(235px,1fr))",gap:"0.65rem"}}>
        <div style={{borderRadius:13,padding:"0.9rem 1rem",
          border:`2px solid ${pal.warm}`,background:dark?`${pal.warm}12`:`${pal.warm}08`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.05rem",fontWeight:800,
            color:pal.warmT,marginBottom:"0.35rem"}}>you decide exactly once</div>
          <div style={{fontSize:"1.18rem",color:pal.ink,lineHeight:1.65}}>
            <b style={{color:pal.warmT}}>i² = −1</b> is the only new rule anyone ever wrote down.
            What i³ is, what i⁴ is, how two of these multiply, the entire plane: none of it was
            chosen. It all follows from the arithmetic you already had.
          </div>
        </div>
        <div style={{borderRadius:13,padding:"0.9rem 1rem",
          border:`2px solid ${pal.sand}`,background:dark?`${pal.sand}12`:`${pal.sand}08`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.05rem",fontWeight:800,
            color:pal.sandT,marginBottom:"0.35rem"}}>and then it is finished</div>
          <div style={{fontSize:"1.18rem",color:pal.ink,lineHeight:1.65}}>
            Once i exists, <b style={{color:pal.sandT}}>every</b> polynomial has all its roots
            here. Degree 5, degree 100, whatever coefficients you like. There is no next
            equation that sends you hunting for a new kind of number.
          </div>
        </div>
      </div>
      <div style={{marginTop:"0.9rem",fontSize:"1.2rem",color:pal.ink,lineHeight:1.8}}>
        That second one has a name, the <b style={{color:pal.sandT}}>Fundamental Theorem of
        Algebra</b>, and it is the real reason i is not a trick. x² = −1 was not one awkward
        equation that needed patching. It was the{" "}
        <b style={{color:pal.sageT}}>last</b> one.
      </div>
      <div style={{marginTop:"0.6rem",fontSize:"1.18rem",color:pal.ink2,lineHeight:1.8}}>
        So you reach for i whenever the answer refuses to sit on the line: a circuit whose
        current lags its voltage, a wave with a phase as well as a size, a root a real graph
        never crosses to show you.
      </div>
    </motion.div>

    {/* Portal directory: a vertical annotated list of what is ahead, instead
        of a row of equal cards. */}
    <div style={{marginBottom:"1rem"}}>
      {BUILD.map((c,i)=>(
        <motion.div key={i} initial={{opacity:0,x:-12}} animate={{opacity:1,x:0}} transition={{delay:1.6+i*0.12}}
          style={{display:"flex",alignItems:"center",gap:"1rem",padding:"0.8rem 0.2rem",
            borderBottom:i<BUILD.length-1?`1px dashed ${pal.bdr}`:"none"}}>
          <div style={{fontSize:"1.4rem",flexShrink:0,width:38,textAlign:"center"}}>{c.icon}</div>
          <div style={{fontSize:"1.15rem",color:pal.ink,lineHeight:1.55}}>{c.text}</div>
        </motion.div>
      ))}
    </div>

    <div style={{textAlign:"center",fontSize:"1.15rem",color:pal.ink2,fontStyle:"italic",
      marginBottom:"0.5rem",lineHeight:1.6}}>
      Nothing here gets explained at you. You drag or click it first.
    </div>

    <Next dark={dark} onClick={next}/>
  </>
}

function buildSlides(dark) {
  const pal = P(dark)
  return [
    { accent:pal.sand, content:({next,dark})=><CxS0 next={next} dark={dark}/> },
    { accent:pal.warm, content:({next,dark})=><CxSlide1 next={next} dark={dark}/> },
    { accent:pal.sage, content:({next,dark})=><CxSlide2 next={next} dark={dark}/> },
    { accent:pal.warm, content:({next,dark})=><CxSlide3 next={next} dark={dark}/> },
    { accent:pal.sage, content:({next,dark})=><CxSlide4 next={next} dark={dark}/> },
    { accent:pal.warm, content:({next,dark})=><CxSlide5 next={next} dark={dark}/> },
    { accent:pal.sage, content:({next,dark})=><Cx_S6 next={next} dark={dark}/> },
    { accent:pal.warm, content:({next,dark})=><Cx_S7 next={next} dark={dark}/> },
    { accent:pal.sand, content:({next,dark,onGoToPractice})=><Cx_S8 next={next} dark={dark} onGoToPractice={onGoToPractice}/> },
  ]
}

// ── export default ────────────────────────────────────────────────────────────
export default function ComplexModule({sent,mode,darkMode,onComplete,onGoToPractice,startSlide,onSlideChange}){
  // Re-entering the chapter starts the slide tallies from nothing.
  useEffect(()=>{ resetTally() },[])
  const pal=P(darkMode)
  // `sent` is set when the reader was aimed at a specific slide from outside
  // the chapter, by a panel that knows exactly which slide dismantles a
  // given belief. Such a visit skips this component's own landing page:
  // being sent somewhere and then asked where to go is not a deep link.
  const [view,setView]=useState(mode==="practice"?"practice":(sent?"learn":"landing"))
  const [slide,setSlide]=useState(startSlide||0)
  // `visited` tracks every slide index reached in this Learn session, and
  // the render below keeps each visited slide mounted forever afterwards,
  // hidden with CSS `display` when it is not the current one, so its internal
  // state, answered questions, dragged dots, revealed roots, sits there
  // untouched until the reader comes back to it. Giving the visible slide's
  // whole subtree a `key={slide}` inside AnimatePresence unmounts it
  // completely on leaving and builds a brand new one, fresh useState
  // everywhere, on return, so Previous brings a slide back as though it had
  // never been seen. A slide never reached stays unmounted, so nothing
  // narrates or plays a sound ahead of the reader.
  const [visited,setVisited]=useState(()=>new Set([startSlide||0]))
  // Tracking the current slide here covers every route in, including ones
  // added later, instead of patching each navigation callback. Extending
  // `visited` only in goNext leaves any other way of arriving at a slide,
  // Previous, or resuming a saved session at an index nobody walked to in
  // THIS session, pointing at an index the render guard below still counts as
  // unvisited, and the page comes back empty with only the header on it.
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
    setTimeout(()=>{
      window.scrollTo({top:0,behavior:"smooth"})
      document.documentElement.scrollTo({top:0,behavior:"smooth"})
      document.body.scrollTo({top:0,behavior:"smooth"})
    },80)
  }
  function goToPractice(){onComplete?.();onGoToPractice?.()}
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

  if(view==="landing") return <motion.div initial={{opacity:0,y:16}} animate={{opacity:1,y:0}} style={{maxWidth:720,margin:"0 auto",padding:"1rem"}}>

    <div style={{display:"flex",alignItems:"center",gap:"1.2rem",flexWrap:"wrap",marginBottom:"1.3rem",paddingTop:"0.6rem"}}>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.6rem",fontWeight:500}}>
        <span style={{color:pal.warmT}}>a</span><span style={{color:pal.ink}}>+</span><span style={{color:pal.sageT}}>b</span><span style={{color:pal.ink}}>i</span>
      </div>
      <svg width="150" height="88" viewBox="0 0 150 88" style={{flexShrink:0,opacity:0.6}}>
        <line x1="12" y1="76" x2="138" y2="76" stroke={pal.bdr} strokeWidth={1.5}/>
        <line x1="75" y1="12" x2="75" y2="76" stroke={pal.bdr} strokeWidth={1.5}/>
        <motion.line x1="75" y1="76" x2="118" y2="26" stroke={pal.sand} strokeWidth={3.5} strokeLinecap="round"
          initial={{pathLength:0,opacity:0}} animate={{pathLength:1,opacity:1}}
          transition={{duration:1.1,ease:"easeInOut",delay:0.25}}/>
        <circle cx="118" cy="26" r="4.5" fill={pal.sand}/>
      </svg>
    </div>

    <h1 style={{fontFamily:"'Fraunces',serif",fontSize:"2.2rem",fontWeight:400,color:pal.ink,marginBottom:"0.5rem"}}>Complex Numbers</h1>
    <p style={{fontSize:"1.15rem",color:pal.ink2,lineHeight:1.85,marginBottom:"1.6rem",maxWidth:560}}>For 300 years √−1 was called meaningless. Then somebody defined i anyway, and everything downstream of it changed. Complex numbers describe electrical circuits, quantum mechanics, signal processing, and the most beautiful structure in mathematics.</p>

    <div style={{display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:"0.6rem",marginBottom:"2rem"}}>
      {[
        {icon:"⚡",label:"AC circuits"},
        {icon:"📡",label:"Signal processing"},
        {icon:"🌀",label:"Fractals"},
        {icon:"🎮",label:"Rotations in games"},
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
    <ChapterVoice n={13} dark={darkMode} style={{marginBottom:"1.8rem"}}
      first={<>Nobody invented i because they wanted a new kind of number. They invented it because <b style={{color:pal.ink}}>a formula that worked kept passing through one</b>, and refusing to follow it was costing them real answers.</>}/>

    <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"1rem"}}>{[{key:"learn",icon:"📖",label:"Learn",accent:pal.warm,desc:"i², the complex plane, polar form, De Moivre, roots of unity, Mandelbrot."},{key:"practice",icon:"⚡",label:"Practice",accent:pal.sage,desc:"Sixteen questions, three lives. Points, a streak that compounds, and an explanation after each one."}].map(({key,icon,label,desc,accent})=><motion.button key={key} whileHover={{y:-3,boxShadow:`0 12px 32px ${accent}33`}} whileTap={{scale:0.97}} onClick={()=>{if(key==="learn"){setView("learn")}else onGoToPractice?.()}} style={{background:pal.card,border:`2px solid ${pal.bdr}`,borderTop:`4px solid ${accent}`,borderRadius:16,padding:"1.5rem 1.2rem",cursor:"pointer",textAlign:"left"}}><div style={{fontSize:"1.9rem",marginBottom:"0.5rem"}}>{icon}</div><div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,marginBottom:"0.4rem"}}>{label}</div><div style={{fontSize:"0.9rem",color:pal.ink2,lineHeight:1.6}}>{desc}</div></motion.button>)}</div>
  </motion.div>

  

  return <div>
    <div style={{display:"flex",alignItems:"center",gap:"1rem",maxWidth:720,margin:"0 auto",marginBottom:"1rem"}}>
      <motion.button whileHover={{scale:1.03,x:-2,boxShadow:`0 4px 14px ${pal.warm}30`}} whileTap={{scale:0.96}}
        onClick={goPrevOrExit}
        style={{background:`${pal.warm}14`,border:`1.5px solid ${pal.warm}50`,borderRadius:10,
          padding:"0.5rem 1rem",color:pal.warmT,fontSize:"0.75rem",fontWeight:600,
          fontFamily:"'DM Mono',monospace",letterSpacing:"0.08em",
          textTransform:"uppercase",cursor:"pointer",minHeight:40,
          display:"flex",alignItems:"center",gap:"0.4rem",
          boxShadow:`0 2px 8px ${pal.warm}14`}}>
        <span aria-hidden="true">←</span> Previous
      </motion.button>
      <div style={{flex:1,height:1,background:`linear-gradient(90deg,transparent,${pal.bdr},transparent)`}}/>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",color:pal.ink2,flexShrink:0}}>
        {slide+1} / {slides.length}
      </div>
    </div>
    {/* Every slide the reader has ever reached stays mounted here
        permanently, display:none when it is not the current one, instead of
        being swapped for a fresh instance on every navigation, so Previous
        genuinely returns to exactly how that slide was left. See the
        `visited` note near the top of this component. Framer Motion still
        plays each slide's enter animation, but only the ONE time it first
        mounts: flipping `display` never re-triggers initial to animate, so a
        revisit shows the slide instantly, mid-progress, with no replayed
        intro and no replayed narration. */}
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
              <SlideScope id={"m13s"+i}>{s.content({next:goNext,onGoToPractice:goToPractice,onComplete,dark:darkMode})}</SlideScope>
            </motion.div>
          </div>
        )
      })}
    </div>
  </div>
}
