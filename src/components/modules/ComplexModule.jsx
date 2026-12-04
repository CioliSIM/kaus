import {L as tr, markItalian } from "../lang"
import { useState, useEffect, useRef, createContext, useContext } from "react"
import { scrollPageToTop } from "../pageTop"
import { Seam, useFigK, figPx } from "../slideKit"
import { motion, AnimatePresence } from "framer-motion"
import { piPresence, piSilence } from "../CoachOverlay"
import { noteRep } from "../trainingLog"
import { stopSpeaking, SpeakThis } from "../Coach"
import Coach from "../Coach"
import { CoachGuide, useCoachCompanion, CoachTakeover } from "../CoachCompanion"
import { askText, splitAsk, Given } from "../AskBlock"
import { litText, figHalo, whiteOn } from "../textSafe"
import { sliderKeys, sliderAria, say } from "../sliderA11y"
import { ChapterTitle, ChapterDoors } from "../ChapterLanding"
import SlideAside from "../SlideAside"
import { sharedAudioCtx } from "../audio"


const P=(dark)=>({ink:dark?"#e8e0d4":"#1a1814",ink2:dark?"#9e9080":"#4a4540",bg2:dark?"#181510":"#f2ede4",bdr:dark?"#2a2620":"#ddd5c8",card:dark?"#1a1714":"#ffffff",warm:dark?"#d4703a":"#c8602a", warmT:dark?"#d97f4f":"#a24c1c",sage:dark?"#4a8070":"#2d5a4e", sageT:dark?"#5b9a8a":"#2d5a4e",sand:dark?"#b89848":"#a8893e", sandT:dark?"#b89848":"#786024",

  // The hue as a FILLED SURFACE: a third job beside the fill-and-glow hue and
  // its text-safe partner. A chip or a button that carries white type is a
  // surface, and the dark theme’s hues are lifted precisely so they can be
  // read AS text against a dark page, which is what makes them too light to
  // be read ON. One value serves both themes here, because a filled button
  // is its own surface and has no reason to change with the page behind it.
  // Each is dark enough to hold white at 90% opacity, the faintest the app
  // ever sets it, so a dimmed label on a filled header stays readable too.
  warmF: "#ab5224",
  sageF: "#2d5a4e",
  sandF: "#816930",
})

// An accent handed back as the colour it has to be when used as TEXT. The raw
// hues are fills, borders and glows; several of them measured under 4.5:1 as
// type, so every label that takes a slide’s accent goes through here. Only
// type changes; no surface does.
const _TXT = (() => { const m = { d: {}, l: {} }
  for (const dk of [true, false]) { const p = P(dk)
    for (const k of ["warm", "sage", "sand"]) if (p[k] && p[k + "T"]) m[dk ? "d" : "l"][p[k]] = p[k + "T"] }
  return m })()
// An accent handed back as the colour it has to be when used as TEXT, for the
// surface it is read on. The raw hues are fills, borders and glows; several
// of them measure under 4.5:1 as type, and which ones depends on the theme:
// sage reads at 7.25 on the cream page and 2.28 on the dark card. A hue whose
// literal is written the same in both themes cannot be answered by a map
// keyed on the hue at all, so those come from the shared table. Leaving
// `dark` out still answers for the light surface, which is what every call
// site meant before the dark surface was measured.
const TXT = (c, dark) => litText(c, dark) || (dark ? _TXT.d : _TXT.l)[c] || _TXT.l[c] || c

// A number formatted for READING. toFixed hands back an ASCII hyphen, and a
// hyphen is not a minus sign: beside the U+2212 this chapter prints in every
// figure and every line of prose it is visibly a different, shorter mark, and
// a screen reader handed one may say "dash nought point five" or nothing at
// all. Every readout a reader sees goes through here; coordinates inside SVG
// path data do not, because those are machine strings.
const nf = (v, dp = 2) => {
  const t = Number(v).toFixed(dp)
  return t.startsWith("-") ? "\u2212" + t.slice(1) : t
}

// The same hue again, as a SURFACE that can carry white type. The palette
// above already carries warmF/sageF/sandF for exactly this, but nothing in
// the chapter ever reached them from a raw hue, so every filled banner was
// drawing white on the fill-and-glow hue instead: white on pal.sand measures
// 3.33:1 and on pal.warm 4.07:1, both under the 4.5 floor, on the one
// element whose whole job is to be the loudest thing on the page.
// `FILL` lived here, a lookup from an accent to its filled variant, used
// only by the challenge banner.

// ── playSound ────────────────────────────────────────────────────────────────
// One AudioContext is created on first use and reused. A Learn pass through
// this module fires playSound dozens of times, and browsers cap the number
// of live contexts per document (WebKit at four to six). Past the cap the
// constructor throws, the bare catch swallows it, and every sound in the
// module goes silent for the rest of the session with nothing in the
// console.
// The context is shared with every other sound in the app. See audio.js:
// each file solving the cap on its own is what put the application past it.
function audioCtx() { return sharedAudioCtx() }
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
// challenges in a row do not look identical, and `coachTip` carries Pi’s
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
  // ── AND THE REP LEAVES THE CHAPTER ───────────────────────────────────────
  // Everything above this line has been running in all twenty-two chapters
  // for rounds and the number went nowhere: SlideVerdict, the one thing that
  // ever read SLIDE_TALLY, was neutered to `return null`, so every check a
  // reader answered inside a slide was counted and thrown away when they left
  // the chapter. The work was being done and not written down.
  //
  // One line, in the one function every check in this chapter already funnels
  // through, so no question and no slide has to know the diary exists.
  // trainingLog keeps counts and nothing else: not which question, not which
  // answer, not which chapter.
  try { noteRep({ firstTry: !!(meta && meta.firstTry) && !(meta && meta.usedHint) }) } catch {}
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
// `SlideVerdict` lived here: a card at the foot of every slide that read the
// slide’s own tally and remarked on how the reader had done, "first time, no
// hint", "one question, one answer, hint untouched". Simone, on the one at the
// foot of slide 2: futile. It is, and it also breaks this project’s own rule
// that Pi teaches rather than comments, because a remark about the reader’s
// run says nothing about complex numbers and spends the last word of the
// slide saying it. Gone from this chapter with its eight call sites. The same
// component is still in the other modules, which is Simone’s call, not mine.

// The staging band the other modules use: full column width, says what is
// coming, and puts the join at the top of the screen when pressed.
function ContinueButton({ dark, onClick, label=tr("Keep going", "Continua"), color, done, step, of }) {
  const pal = P(dark)
  return <Seam dark={dark} accent={color || pal.warm} done={done} onClick={onClick}
    step={step} of={of} label={String(label).replace(/\s*→\s*$/, "")}/>
}

function LevelBadge({ dark, label }) {
  const pal = P(dark)
  return (
    <motion.div initial={{opacity:0,scale:0.7,y:6}} animate={{opacity:1,scale:1,y:0}}
      transition={{type:"spring",stiffness:340,damping:18}}
      style={{display:"inline-flex",alignItems:"center",gap:"0.5rem",
        background:pal.sageF,color:"#fff",borderRadius:20,
        padding:"0.42rem 1rem",fontSize:"1.03rem",fontWeight:800,lineHeight:1.45,
        fontFamily:"'DM Mono',monospace",marginTop:"0.8rem",marginRight:"0.6rem"}}>
      {label}
    </motion.div>
  )
}

function Next({ dark, onClick, label }) {
  const pal = P(dark)
  return (
    <motion.button data-kaus-next="" data-hold="" onClick={() => { onClick && onClick(); scrollPageToTop() }}
      whileHover={{ y:-2, boxShadow:"0 6px 20px rgba(200,96,42,0.3)" }}
      whileTap={{ scale:0.96 }}
      style={{ display:"block", margin:"0.6rem auto 0", padding:"0.72rem 2.1rem",
               background:pal.warmF, border:"none", borderRadius:12,
               color:"#fff", fontSize:"1.2rem", fontWeight:700, cursor:"pointer" }}>
      {label || "Continue →"}
    </motion.button>
  )
}

// Four hues that identify the four option slots in a challenge, so A, B, C
// and D are told apart by colour and not only by a letter. They are
// deliberately NOT the palette’s sage or the wrong-answer red: those two
// mean "correct" and "incorrect" everywhere in this app, and an option must
// not look like it is already giving the answer away before a pick.
const OPT_HUES = (dark) => dark
  ? ["#d4703a", "#5b8fb9", "#b89848", "#8f6bb0"]

  : ["#c8602a", "#3f7296", "#a8893e", "#75579b"]

// The same four identities, deepened just enough to be legible AS TEXT on
// their own 12% tint. Measured across 195 slides: the raw hues give 3.27,
// 4.11, 2.74 and 4.61 against that tint, so three of the four option letters
// sat under the bar and the gold one was badly under. Fills, borders and
// glows keep the raw hues, so no option changes colour; only its letter does.
// The option letter sits in a chip washed with its own hue at 12%, not on the
// card, so these are measured against that chip and not against the page.
// Three of the dark four were a tenth or two short of 4.5 there.
const OPT_HUES_T = (dark) => dark
  ? ["#d67744","#6093bc","#b89848","#a27dc4"]
  : ["#a24e22","#3b6a8c","#7b642d","#75579b"]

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
  // One reading per line, each a sentence that begins at its own term.
  // This was a grid of cards holding a term, a verb phrase and a trailing
  // grey fragment in three different sizes, which read as a summary table
  // of everything that mattered rather than as somebody noticing
  // something. `read` carries the whole clause now, so the term stays
  // inside the sentence that gives it its meaning instead of being lifted
  // out of it into a heading.
  return (
    <div style={{ display:"flex", flexDirection:"column", gap:"0.62rem", marginTop:"0.3rem" }}>
      {items.map((it,i)=>{
        const c = it.color || col
        return (
          <motion.div key={i} initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
            transition={{delay:0.1+i*0.09,duration:0.3}}
            style={{ display:"flex", gap:"0.7rem", alignItems:"flex-start" }}>
            <span aria-hidden="true" style={{ width:7, height:7, borderRadius:"50%",
              background:c, flexShrink:0, marginTop:"0.64rem" }}/>
            <span style={{ flex:1, minWidth:0, fontSize:"1.3rem", color:pal.ink, lineHeight:1.6 }}>
              <span style={{ fontFamily:"'DM Mono',monospace", fontWeight:800, color:TXT(c, dark),
                borderBottom:`2.5px solid ${c}61`, padding:"0 0.06em 0.06em" }}>{it.term}</span>{" "}
              {it.read}
            </span>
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
    // The emphasis inside a step was plain bold, which in a serif paragraph
    // reads as shouting rather than pointing. It takes the step’s own accent
    // instead, set once here as a custom property so the rule can live in one
    // stylesheet rather than in every step.
    <div className="ex-steps" style={{display:"flex",flexDirection:"column",gap:"0.15rem",marginTop:"0.2rem","--emph":col}}>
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
      style={{ marginTop:"0.75rem", borderRadius:12, overflow:"hidden",
        border:`1.5px solid ${col}59` }}>
      <div style={{ background:dark?`${col}20`:`${col}12`, padding:"0.85rem 1rem",
        textAlign:"center" }}>
        {/* MEASURED AT 320: this frame gives a formula 178px, and the
            longest one in the app is 203 at 1.7rem, so it ran out through
            a frame with overflow hidden. The size follows the width and
            is back at 1.7rem by 315. */}
        <div style={{ fontFamily:"'DM Mono',monospace", fontSize:"clamp(1.15rem,5.4vw,1.7rem)",
          fontWeight:800,
          color:TXT(col, dark), lineHeight:1.2, letterSpacing:"0.01em" }}>
          {formula}
        </div>
      </div>
      {caption && (
        <div style={{ padding:"0.7rem 1rem", fontSize:"1.3rem", color:pal.ink2, lineHeight:1.6,
          background:dark?"rgba(0,0,0,0.18)":"rgba(255,255,255,0.55)" }}>
          {caption}
        </div>
      )}
    </motion.div>
  )
}

// THE ⚠️ COLUMN WENT. This was the one ExNote in the app built as a flex
// row with an emoji beside the text: the glyph and its gap took 37px off
// every line, and because these notes sit four boxes deep, inside the
// explanation panel inside the question card inside a slide panel, the
// words were wrapping in a 197px column on a 430px screen. Combinatorics
// and Systems put the accent bar in absolute position, where it costs the
// text nothing, and give the body the full width. Measured after: 241px,
// against 243 in Systems and 246 in Combinatorics. A warning triangle was
// never carrying any meaning the label was not already carrying.
// `where it went`, the same block Systems and Inequalities put under a
// wrong pick, and the one piece of question furniture this chapter never
// had. A wrong answer got Pi’s reaction and then the line "Give it another
// look: you can pick again": the reader is sent back to compare four
// sentences with no idea which one to look at, while the chapter knows
// exactly which one they picked.
function WrongNote({ dark, children }) {
  const pal = P(dark)
  if (!children) return null
  return (
    <motion.div initial={{opacity:0,y:4}} animate={{opacity:1,y:0}}
      style={{marginBottom:"0.2rem", position:"relative",
        borderRadius:12, overflow:"hidden",
        background: dark ? "rgba(0,0,0,0.22)" : "rgba(255,255,255,0.72)",
        border:"1.5px solid rgba(163,45,45,0.35)",
        padding:"0.7rem 0.95rem 0.75rem 1.15rem"}}>
      <span aria-hidden="true" style={{position:"absolute",left:0,top:0,bottom:0,
        width:5,background:"#A32D2D"}}/>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
        letterSpacing:"0.13em",textTransform:"uppercase",
        color:TXT("#A32D2D", dark),marginBottom:"0.3rem"}}>{tr(<>where it went</>, <>dove è andato</>)}</div>
      <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.6,
        overflowWrap:"anywhere"}}>{children}</div>
    </motion.div>
  )
}

// BEATS WITH THEIR OWN NAMES.
//
// ExSteps draws a chain where the ORDER is the point. Some notes are not a
// chain: they are two or three separate things said about one idea, and
// numbering them implies a sequence that is not there. Those used to be one
// paragraph with <br/><br/> in it, which is a block pretending to be three,
// and measured on a phone it printed as thirty-eight lines with no landing
// place in them.
//
// So: each beat carries a short name in mono above it, and a hairline
// separates it from the next. The names are the argument in four words each.
// A reader who only reads the names has still read the shape of the note,
// which is the thing a paragraph can never offer.
function ExBeats({dark,accent,beats=[]}){
  const pal=P(dark)
  const col=accent||pal.sand
  return <div style={{marginTop:"0.15rem"}}>
    {beats.filter(b=>b&&b.read).map((b,i)=>(
      <div key={i} style={{minWidth:0,marginTop:i?"0.62rem":0,paddingTop:i?"0.58rem":0,
        borderTop:i?`1px solid ${col}2e`:"none"}}>
        {b.k&&<div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",fontWeight:800,
          letterSpacing:"0.1em",textTransform:"uppercase",color:TXT(col, dark),
          marginBottom:"0.28rem"}}>{b.k}</div>}
        <div className="kaus-prose" style={{fontSize:"1.3rem",color:pal.ink,
          lineHeight:1.62}}>{b.read}</div>
      </div>
    ))}
  </div>
}

export function ExNote({ dark, children, accent, label=tr("Watch out", "Attenzione") }) {
  const pal = P(dark)
  const col = accent || pal.warm
  return (
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.22}}
      className="kaus-notex" style={{marginTop:"0.85rem",position:"relative",overflow:"hidden",
        borderRadius:12,padding:"0.78rem 1rem 0.88rem 1.15rem",
        border:`1px solid ${col}33`,
        background:dark?`${col}16`:`${col}0d`}}>
      <span aria-hidden="true" style={{position:"absolute",left:0,top:0,bottom:0,width:5,
        background:col}}/>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
        letterSpacing:"0.12em",textTransform:"uppercase",color:TXT(col, dark),
        marginBottom:"0.3rem"}}>{label}</div>
      <div className="kaus-prose" style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.62}}>{children}</div>
    </motion.div>
  )
}

// THE HINT IS ONE READING WITH AN ORDER, NOT A LADDER OF STEPS.
//
// What stood here before: every sentence broken out as its own beat, each
// with a dot of its own, strung on a vertical rail. Three sentences of
// reasoning came out looking like three separate instructions to carry
// out, which is not what a hint is. And when a question also carried a
// coach tip, the tip and the hint were wrapped together in one JSX
// fragment, which the splitter could not read at all, so those questions
// got no order whatsoever: one grey block of four sentences.
//
// What stands here now: the way in comes first, set apart and in the
// accent, and everything that follows from it reads underneath as ordinary
// prose. The idea, then the mathematics the idea makes available. An order,
// without the sentences being isolated from each other.
function HintButton({hint, tip, dark, accent, onOpen}) {
  const pal = P(dark)
  const [shown, setShown] = useState(false)
  if (!hint && !tip) return null
  const col = accent || pal.sand
  const ink = TXT(col, dark)
  // A string arrives as its sentences, an array as its entries, and an
  // entry that is itself a string still splits, so folding a tip in at the
  // front costs the hint nothing.
  const beats = h => (
    h == null || h === false ? []
    : Array.isArray(h) ? h.flatMap(x => beats(x))
    : typeof h === "string" ? h.replace(/([.!?])\s+/g,"$1\u0000").split("\u0000").filter(Boolean)
    : [h])
  // The tip IS the idea, so the whole of it leads, however many sentences it
  // runs to. Leading on its first sentence alone left three-word openings
  // like "Do not solve anything." carrying the accent while the thought they
  // belong to sat in the body underneath. With no tip the hint supplies its
  // own opening and the rest follows it.
  const tipParts = beats(tip)
  const hintParts = beats(hint)
  const lead = tipParts.length ? tipParts : hintParts.slice(0, 1)
  const rest = tipParts.length ? hintParts : hintParts.slice(1)
  const flow = xs => xs.map((part, i) => <span key={i}>{i ? " " : ""}{part}</span>)
  return (
    <div style={{marginBottom:"0.9rem"}}>
      {!shown ? (
        // THE SAME SPECIES AS EVERY OTHER CONTROL IN THE APP. Two wrong
        // answers came before this one: a lowercase monospace tag that read
        // as marked-up text rather than a button, and then a full-width bar
        // with a chevron that was neither a button nor a heading and had no
        // colour of its own. Simone: "non ha un colore che lo faccia
        // risaltare né lo stile che deve avere perché deve invogliare a
        // premerlo, come lo hanno invece tasti tipo ← Chapters".
        //
        // So: BackPill’s shape exactly, which is the app’s one pressable
        // capsule. Tinted fill, hairline border in the same hue, small caps
        // in mono, a glyph that nudges on a slow loop, a soft shadow in the
        // accent. Auto width, a notch larger than the back pill, and the
        // label says what the press gives you rather than describing the
        // reader’s state.
        <motion.button whileHover={{y:-2,boxShadow:`0 8px 22px ${col}3d`}} whileTap={{scale:0.97}}
          aria-expanded="false"
          onClick={()=>{setShown(true);playSound("tick");onOpen&&onOpen()}}
          style={{display:"inline-flex",alignItems:"center",gap:"0.55rem",
            cursor:"pointer",textAlign:"left",
            background:dark?`${col}24`:`${col}16`,
            border:`1.5px solid ${col}99`,borderRadius:999,
            padding:"0.6rem 1.25rem 0.6rem 1rem",color:ink,
            fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
            letterSpacing:"0.12em",textTransform:"uppercase",
            boxShadow:`0 3px 12px ${col}26`,transition:"box-shadow 0.2s"}}>
          <motion.span aria-hidden="true"
            animate={{rotate:[0,-12,10,-6,0]}}
            transition={{duration:1.8,repeat:Infinity,repeatDelay:2.2,ease:"easeInOut"}}
            style={{display:"inline-block",fontSize:"1.12rem"}}>💡</motion.span>{tr(<>
          Give me a hint
        </>, <>Dammi un suggerimento</>)}</motion.button>
      ) : (
        <motion.div initial={{opacity:0,y:-8,scale:0.94}} animate={{opacity:1,y:0,scale:1}}
          transition={{type:"spring",stiffness:300,damping:20}}>
          <div style={{borderRadius:12,overflow:"hidden",
            boxShadow:dark?`0 8px 24px ${col}30`:`0 8px 20px ${col}25`}}>
            <div style={{background:dark
              ? `linear-gradient(120deg, ${col}, ${col}bb)`
              // THE SECOND STOP WAS AN ALPHA: the accent at 73% over the
              // page is LIGHTER than the accent, so the white "HINT" ran
              // over a washed-out tail and measured 4.07:1, and 3.33:1 on
              // the palest accent. Two solid stops, each walked down by
              // whiteOn until white clears the bar, keep the run and lose
              // the hole in it.
              : `linear-gradient(120deg, ${whiteOn(col, 5.6)}, ${whiteOn(col, 4.6)})`,
              padding:"0.65rem 1.15rem",display:"flex",alignItems:"center",gap:"0.6rem"}}>
              <motion.span initial={{scale:0,rotate:-30}} animate={{scale:1,rotate:0}}
                transition={{type:"spring",stiffness:420,damping:14,delay:0.08}}
                style={{fontSize:"1.2rem",display:"inline-block"}}>💡</motion.span>
              {tr(<><span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",color:"#fff",
                fontWeight:800,textTransform:"uppercase",letterSpacing:"0.11em"}}>Hint</span></>, <><span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",color:"#fff",
                fontWeight:800,textTransform:"uppercase",letterSpacing:"0.11em"}}>Suggerimento</span></>)}
            </div>
            <div className="hint-body kaus-cardx" style={{background:dark?`${col}1c`:`${col}0d`,
              padding:"1.15rem 1.3rem",
              borderRight:`1.5px solid ${col}`,borderBottom:`1.5px solid ${col}`,
              borderLeft:`1.5px solid ${col}`,borderTop:"none"}}>
              <style>{`.hint-body strong { font-family:'DM Mono',monospace; font-weight:800; color:color-mix(in srgb, currentColor 26%, var(--emph, #2d5a4e)); }`}</style>
              {/* Pi hands the hint over and stays silent: the text beside him
                  IS the delivery, and a second voice over the question coach
                  would be two Pis at once. */}
              {/* Pi stands beside the IDEA and nothing else. He used to own a
                  column running the whole depth of the hint, which cost the
                  working about fifty pixels of width at 430 and left him
                  stranded at the top of six lines he was not next to. The
                  lead is short, so the column costs it little, and the
                  working underneath gets the full width of the card. */}
              <div style={{display:"flex",gap:"0.85rem",alignItems:"flex-start"}}>
                <motion.div initial={{opacity:0,scale:0.8,x:-8}} animate={{opacity:1,scale:1,x:0}}
                  transition={{type:"spring",stiffness:320,damping:20,delay:0.1}}
                  style={{flexShrink:0,marginTop:"-0.3rem"}}>
                  <Coach mood="thinking" size={34} showBubble={false} autoSpeak={false} dark={dark}/>
                </motion.div>
                <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
                  transition={{delay:0.14,type:"spring",stiffness:300,damping:24}}
                  style={{flex:1,minWidth:0,fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
                    fontWeight:600,color:ink,lineHeight:1.62}}>
                  {flow(lead)}
                </motion.div>
              </div>
              {rest.length > 0 && (
                <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
                  transition={{delay:0.3,type:"spring",stiffness:300,damping:24}}
                  style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
                    lineHeight:1.68,marginTop:"0.85rem"}}>
                  {flow(rest)}
                </motion.div>
              )}
            </div>
          </div>
        </motion.div>
      )}
    </div>
  )
}

// Anti-repeat picker for Coach Pi’s reaction lines. A ref (useRef(-1)) local
// to one call site keeps the exact same line from landing twice in a row at
// that spot.
// A SHUFFLED BAG, NOT A FRESH COIN FLIP EVERY TIME.
// This used to draw an index at random and refuse only the one immediately
// before it, remembered in a ref owned by the call site. Most call sites own
// their own ref and a question is answered once, so the guard almost never
// had anything to compare against: across a chapter the draws were
// independent, and with six lines in a pool two questions in a row landing on
// the same sentence is a one in six event. It happened, and a coach who says
// the same sentence twice running stops sounding like anybody.
// Each pool is now dealt from a shuffled bag held for the whole chapter, so
// every line is used once before any line is used twice, and a fresh bag
// never opens with the line the last one closed on. The ref is still written
// for any caller that reads it.
const _variantBags = new Map()
function randomVariant(arr, ref) {
  if (!arr || arr.length === 0) return ""
  if (arr.length === 1) return arr[0]
  let bag = _variantBags.get(arr)
  if (!bag || bag.left.length === 0) {
    const left = arr.slice()
    for (let i = left.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
      const t = left[i]; left[i] = left[j]; left[j] = t
    }
    const last = bag ? bag.last : null
    if (left[0] === last && left.length > 1) { const t = left[0]; left[0] = left[1]; left[1] = t }
    bag = { left, last }
    _variantBags.set(arr, bag)
  }
  const out = bag.left.shift()
  bag.last = out
  if (ref) ref.current = arr.indexOf(out)
  return out
}

// A REACTION CANNOT NAME SOMETHING THE READER HAS NOT MET.
// These two pools were picked at random for every question in the chapter,
// so the first slide, whose whole job is to establish that no real number
// squares to a negative, could answer a correct pick with "i stops being
// weird the second you see it as a rotation": i does not exist yet on that
// slide and rotation is three slides away. "You are thinking in the plane
// now" had the same problem, and on the wrong side "a sign or an i² slipped
// past you" is not a sentence that means anything before i is defined.
//
// The lines are all worth keeping; what was missing was knowing when each
// one becomes true. A question already knows which slide it is on, through
// the same context the tally uses, so the pool is chosen rather than the
// lines being thrown away: generic while i is still being argued for, plus
// the plane lines once the plane is drawn, plus the turning lines once
// multiplication has been shown to set a length and a direction at once.
//
// THE ORDER OF THOSE TWO TIERS IS NOT THE ORDER THEY WERE WRITTEN IN. The
// chapter used to spend a whole slide on ×i as a quarter turn, before the
// plane; that slide is gone, and turning now arrives later than the plane
// rather than earlier. The tiers follow the chapter as it stands, so a line
// about steering is held back until the slide that earns it.
const CORRECT_ANY = [
  "That followed from one thing, and you found which one.",
  "Nailed it. The picture is catching up with the algebra.",
  "Right, and you got there by reading it rather than by trying things.",
  "Yes. Nothing in that needed a new rule, only the one you already had.",
  "Yes. You read what was in front of you rather than reaching for something new.",
  "Right. Everything that answer needed had already been said on this slide.",
]
// The same, in Italian.
const CORRECT_ANY_IT = [
  markItalian("Questa veniva da una cosa sola, e hai trovato quale."),
  markItalian("Centrato. Il disegno sta raggiungendo l'algebra."),
  markItalian("Giusto, e ci sei arrivato leggendola invece che provando cose a caso."),
  markItalian("Sì. Niente lì richiedeva una regola nuova, solo quella che avevi già."),
  markItalian("Sì. Hai letto quello che avevi davanti invece di prendere qualcosa di nuovo."),
  markItalian("Giusto. Tutto quello che serviva a quella risposta era già stato detto in questa slide."),
]
const CORRECT_TURN = [
  "Weirdness drains out of i the moment multiplying is allowed to steer.",
  "None of this was visible until somebody let numbers turn.",
  "Right. Multiplying here sets a length and a direction at the same time, and both of them obeyed.",
  "Yes. Four quarter turns and you are back where you started, which is all i⁴ = 1 ever said.",
  "Correct. Complex numbers are strange to believe in and ordinary to work with.",
  "Got it. The word imaginary is the worst name in mathematics, and that answer is why.",
  "Yes, and it took mathematicians two centuries to be as comfortable with i as you just were.",
]
// The same, in Italian.
const CORRECT_TURN_IT = [
  markItalian("La stranezza scivola via da i nel momento in cui si lascia guidare il moltiplicare."),
  markItalian("Niente di tutto questo si vedeva finché qualcuno non ha lasciato girare i numeri."),
  markItalian("Giusto. Moltiplicare qui fissa una lunghezza e una direzione insieme, e hanno obbedito entrambe."),
  markItalian("Sì. Quattro quarti di giro e sei di nuovo dove eri partito, che è tutto quello che i⁴ = 1 abbia mai detto."),
  markItalian("Corretto. I numeri complessi sono strani da credere e normali da usare."),
  markItalian("Esatto. La parola immaginario è il nome peggiore della matematica, e quella risposta è il perché."),
  markItalian("Sì, e ai matematici sono serviti due secoli per stare tranquilli con i quanto lo sei stato tu adesso."),
]
const CORRECT_PLANE = [
  "You are thinking in the plane now, not along one line.",
  "Real and imaginary kept apart. That is the habit worth having.",
  "That is the plane talking, and you read it.",
  "Yes. A number with a position behaves better than a number with only a size.",
  "Correct, and you can point at that answer, which is new for an equation with no real roots.",
  "That one. Two parts, kept apart, and the arithmetic takes care of itself.",
]
// The same, in Italian.
const CORRECT_PLANE_IT = [
  markItalian("Ora stai pensando nel piano, non lungo una retta sola."),
  markItalian("Reale e immaginario tenuti separati. È l'abitudine che vale la pena avere."),
  markItalian("È il piano che parla, e tu l'hai letto."),
  markItalian("Sì. Un numero con una posizione si comporta meglio di un numero che ha solo una grandezza."),
  markItalian("Corretto, e puoi indicare quella risposta col dito, che è una novità per un'equazione senza radici reali."),
  markItalian("Quella. Due parti, tenute separate, e l'aritmetica si sistema da sola."),
]

// A SHARED LINE MAY ASK, NEVER DIAGNOSE. This pool is drawn from at random on
// every wrong pick in the module, so no line in it can know which question it
// landed on. Lines that asserted what the reader had just done were therefore
// bluffing on most of the questions they reached, and a line that asserted how
// many options the card held was false wherever a question has fewer. A line
// may ask, or name something worth checking; the sentence that says what
// actually went wrong is the per-question note, written for its own question,
// and it is the only thing allowed to diagnose.
const WRONG_ANY = [
  "Not this time. These numbers are remarkably well behaved, so when one fights back it is usually the question that got misread.",
  "Off somewhere. Go again one step at a time. Nothing in this chapter needs a leap, which is the surprise of it.",
  "Not quite. Something already on this slide rules that out, and it is worth finding before anything else.",
  "No. Look for a place where something was multiplied that wanted adding, or the other way about.",
  "Not it. Try the smallest case the question allows. Small cases are honest.",
  "No. Take the question at its word. It is asking something narrower than it looks.",
]
// The same, in Italian.
const WRONG_ANY_IT = [
  markItalian("Non questa volta. Questi numeri si comportano straordinariamente bene, quindi quando uno si ribella di solito è la domanda a essere stata letta male."),
  markItalian("Sbagliato da qualche parte. Rifallo un passo alla volta. Niente in questo capitolo richiede un salto, ed è proprio la sorpresa."),
  markItalian("Non proprio. Qualcosa che c'è già in questa slide lo esclude, e vale la pena trovarlo prima di tutto."),
  markItalian("No. Cerca un punto in cui si è moltiplicato qualcosa che voleva essere sommato, o il contrario."),
  markItalian("Non è questa. Prova il caso più piccolo che la domanda permette. I casi piccoli non ingannano."),
  markItalian("No. Prendi la domanda alla lettera. Chiede qualcosa di più stretto di quanto sembri."),
]
const WRONG_TURN = [
  "Close. A sign or an i² is where this one usually lives, and those two are the same fact in different clothes.",
  "Not that one. Ask what happened to the length and what happened to the direction. They are answered separately.",
  "No. i² is −1 and not 1, and that single minus sign is the whole reason any of this works.",
  "Close. Treat i as an ordinary number with one extra rule and go again. It really is that well behaved.",
]
// The same, in Italian.
const WRONG_TURN_IT = [
  markItalian("Ci sei quasi. Di solito questa si nasconde in un segno o in un i², e sono lo stesso fatto in due forme diverse."),
  markItalian("Non quella. Chiediti che cosa è successo alla lunghezza e che cosa alla direzione. Si risponde separatamente."),
  markItalian("No. i² è −1 e non 1, e quel solo segno meno è tutto il motivo per cui funziona qualunque cosa qui."),
  markItalian("Ci sei quasi. Tratta i come un numero normale con una regola in più e riprova. Si comporta davvero così bene."),
]
const WRONG_PLANE = [
  "Not quite. Did that step keep the real and the imaginary parts apart. They never mix, which is the relief of the arithmetic.",
  "Not that one. Put it on the plane as a point instead of as symbols, and see whether it still looks right.",
  "No. Give the thing a position. Almost everything in this chapter gets easier the moment it is standing somewhere.",
  "Not it. Which axis did that number belong to.",
  "No. A conjugate is a reflection in the real axis, so ask which way across the plane that one went.",
  "No. Which part is the question about, the real one or the imaginary one. Two answers live inside one number here.",
  "Not that. Write it as a + bi first. That form exists for one reason, which is that it makes everything else obvious.",
]
// The same, in Italian.
const WRONG_PLANE_IT = [
  markItalian("Non proprio. Quel passaggio ha tenuto separate parte reale e parte immaginaria? Non si mescolano mai, ed è il sollievo dell'aritmetica."),
  markItalian("Non quella. Mettilo sul piano come punto invece che come simboli, e guarda se sembra ancora giusto."),
  markItalian("No. Dai una posizione alla cosa. Quasi tutto in questo capitolo diventa più facile appena sta da qualche parte."),
  markItalian("Non è questa. A quale asse apparteneva quel numero?"),
  markItalian("No. Un coniugato è una riflessione rispetto all'asse reale, quindi chiediti da che parte del piano è andato quello."),
  markItalian("No. Di quale parte parla la domanda, quella reale o quella immaginaria? Qui dentro un numero vivono due risposte."),
  markItalian("Non quella. Scrivilo prima come a + bi. Quella forma esiste per un solo motivo, cioè rendere ovvio tutto il resto."),
]

// Index 2 is where the plane is drawn and index 3 is where multiplication is
// shown to set a length and a turn at once, so a line about position or
// about steering is withheld until the reader has been shown the thing it
// talks about. An id this function cannot read falls back to the widest
// pool, which is the right default for anything outside the Learn run.
//
// THE THREE TIERS ARE BUILT ONCE, HERE, and that is the whole point of this
// block rather than an optimisation. `linesFor` used to end in
// `return [...base, ...turn, ...plane]`, a fresh array on every single call,
// and `randomVariant` recognises a pool by the array object itself: the bag
// that stops a line being spoken twice running was therefore rebuilt from
// nothing every time and never remembered anything. Every draw in this
// chapter was an independent roll out of three to eight lines, so two
// neighbouring questions landed on the identical sentence about one run in
// three. Naming the three arrays is what makes the anti-repeat exist at all.
const CORRECT_TIERS = [
  CORRECT_ANY,
  [...CORRECT_ANY, ...CORRECT_PLANE],
  [...CORRECT_ANY, ...CORRECT_PLANE, ...CORRECT_TURN],
]
const WRONG_TIERS = [
  WRONG_ANY,
  [...WRONG_ANY, ...WRONG_PLANE],
  [...WRONG_ANY, ...WRONG_PLANE, ...WRONG_TURN],
]
function linesFor(slideId, right){
  const n = /^m13s(\d+)$/.test(String(slideId)) ? +String(slideId).slice(4) : 99
  const tier = n >= 3 ? 2 : n >= 2 ? 1 : 0
  return (right ? CORRECT_TIERS : WRONG_TIERS)[tier]
}

// Each tier keeps its own bag, so the one moment the bags cannot cover for
// each other is the slide where the reader crosses from one tier to the next:
// the last line of tier 1 and the first line of tier 2 come out of two
// different bags and could be the same sentence. One remembered line per side
// closes that seam. A second draw is guaranteed to differ, because the bag it
// comes from has just recorded the first one as its `last`.
const _lastSaid = { right: null, wrong: null }
function variantFor(slideId, right, ref){
  const pool = linesFor(slideId, right)
  const key = right ? "right" : "wrong"
  let out = randomVariant(pool, ref)
  if (pool.length > 1 && out === _lastSaid[key]) out = randomVariant(pool, ref)
  _lastSaid[key] = out
  return out
}

// A challenge declares what KIND of moment it is, a quick check, a trap, a
// prediction, the last one on this idea, so two questions in a row never look
// identical. `bridge` gives Pi a line written for THAT question, carrying
// over from what the slide has just taught, which is the hand-over a pool of
// generic openers can only stand in for. There is no pool and no fallback:
// Pi either has something worth saying or says nothing at all.
// `CHALLENGE_FLAVOURS` lived here: the icon and headline each question
// wore above itself. The banner that read them is gone.

// `CoachBridge` lived here. It drew the banner with its icon and flavour
// headline, or the "before you answer" bubble, above every question in
// this chapter. Neither survives: a question is the ask and the answers,
// the way Combinatorics has it.

// No line announces that the options are options. Content whose only claim
// is that a choice follows earns none of the reader’s attention however well
// it is drawn, and a slide is judged by what it makes the reader read. What
// survives is what pays for itself: the hand-over above the arena, because
// it is about the lesson just left, and the hint, because the reader asks
// for it. `coachTip` is accepted by these components and rendered by
// SlideMCQInner below, under the ask.

// Every slide’s eyebrow runs through here: a small coloured tick before the
// words, which reads as "new section" before a word has been read, plus
// slightly larger and more widely tracked type. `center` mirrors the centred
// intro hero (CxS0).
// ── KeepI ────────────────────────────────────────────────────────
// Every eyebrow and label in this project is set in uppercase mono, which
// is the house style and stays. In THIS chapter it had one casualty: the
// subject of the chapter is a single lowercase letter, so "what i is for"
// was painted WHAT I IS FOR and "multiplying by i" came out MULTIPLYING BY
// I. Both read as the English pronoun, in the one chapter where the letter
// is a number. Three labels were affected.
//
// The letter is exempted rather than the style: a standalone i, with or
// without a power, keeps its own case inside a label that is otherwise
// uppercased. The word boundary and the lookahead together are what stop
// this firing on the i inside "inventing" or "is".
//
// A later sweep of the rendered screens found two more, both of them the
// label on a button rather than a heading, so neither had been wrapped:
// "Press × i" was painting PRESS × I, and "Press × z" was painting
// PRESS × Z on the slide where z is the name of a point. z joins i in the
// exemption for the same reason: it is a lowercase letter standing for a
// number, not a word.

// ── Sym ─────────────────────────────────────────────────────────────────────
// One lowercase mathematical symbol inside a label the house style sets in
// uppercase. Every eyebrow, pill and card heading in this project is
// uppercased, which is right for words and wrong for a letter that IS a
// number: the chapter teaches that a and b are the two parts of a + bi, and n, c and x name numbers, and the label then shows it in
// capitals, where it is a different symbol or an English word.
// The style stays; the letter is exempted.
const Sym = ({children}) => <span style={{textTransform:"none"}}>{children}</span>

function KeepI({ children }) {
  const parts = String(children).split(/(\b[iz][²³⁴]?(?![A-Za-z]))/)
  return <>{parts.map((p, k) =>
    /^[iz][²³⁴]?$/.test(p)
      ? <span key={k} style={{ textTransform: "none" }}>{p}</span>
      : p)}</>
}

function SlideEyebrow({dark, color, children, center}) {
  const pal = P(dark)
  const col = color || pal.sand
  return (
    <div className="kaus-eyebrow" style={{display:"flex",alignItems:"center",justifyContent:center?"center":"flex-start",
      gap:"0.55rem",marginBottom:"1.3rem"}}>
      <div style={{width:20,height:3,borderRadius:2,background:col,flexShrink:0}}/>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:800,
        color:TXT(col, dark),textTransform:"uppercase",letterSpacing:"0.2em"}}>{children}</div>
    </div>
  )
}

// `ChallengeBanner` lived here. It drew the banner with its icon and flavour
// headline, or the "before you answer" bubble, above every question in
// this chapter. Neither survives: a question is the ask and the answers,
// the way Combinatorics has it.

// The scoped rule below turns every <strong> already written into an
// explanation string into a monospace value that stays part of its sentence,
// so computed values and punchlines pop out of the prose with no rewriting
// of the explanation content. A grey pill would chop the sentence into
// pieces and say only "this is a number", visually demoting the words either
// side that give it meaning, so the value keeps its monospace and picks up a
// coloured rule underneath instead.
//
// `takeaway` leads, at heading size, directly under Pi’s reaction, because
// the reader wants the point before the working that justifies it. The body
// is larger than ordinary prose: this block has been earned by answering.
function ExplainPanel({children, dark, col, takeaway}) {
  const pal = P(dark)
  return (
    <div className="mcq-explain">
      <style>{`.mcq-explain strong { font-family:'DM Mono',monospace; font-weight:800; color:color-mix(in srgb, currentColor 26%, var(--emph, #2d5a4e)); }`}</style>
      {takeaway && (
        <motion.div initial={{opacity:0,y:10}} animate={{opacity:1,y:0}}
          transition={{delay:0.3,duration:0.4,ease:"easeOut"}}
          style={{borderRadius:16,overflow:"hidden",
            border:`2px solid ${pal.sand}`,
            background:dark?`${pal.sand}1e`:`${pal.sand}10`,
            boxShadow:dark?`0 10px 30px ${pal.sand}26`:`0 8px 24px ${pal.sand}1f`}}>
          {/* THE SAME BLOCK AS THE OTHER TWENTY ONE CHAPTERS. It was a quiet
              card with a small "The point" label, which read as a footnote to
              the slide rather than its conclusion. */}
          <div style={{background:pal.sandF||pal.sand,padding:"0.62rem 1.1rem",
            display:"flex",alignItems:"center",gap:"0.6rem"}}>
            <span aria-hidden="true" style={{fontSize:"1.05rem",lineHeight:1}}>🔑</span>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.96rem",fontWeight:800,
              letterSpacing:"0.16em",textTransform:"uppercase",color:"rgba(255,255,255,0.97)"}}>{tr(<>
              the one thing to keep
            </>, <>l'unica cosa da tenere</>)}</div>
          </div>
          <div className="kaus-cardx" style={{padding:"1.05rem 1.15rem 1.15rem"}}>
            <div className="kaus-point" style={{fontFamily:"'Fraunces',serif",
              fontSize:"clamp(1.42rem,5vw,1.68rem)",
              fontWeight:700,color:pal.ink,lineHeight:1.5,letterSpacing:"-0.01em",
              overflowWrap:"anywhere"}}>{takeaway}</div>
          </div>
        </motion.div>
      )}
      <div style={{marginTop:takeaway?"0.9rem":0}}>
        <div style={{display:"flex",alignItems:"center",gap:"0.45rem",marginBottom:"0.6rem"}}>
          {tr(<><span style={{fontSize:"1.12rem"}}>📐</span>
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
            letterSpacing:"0.12em",textTransform:"uppercase",color:TXT(col, dark)||pal.sageT}}>How it follows</span></>, <><span style={{fontSize:"1.12rem"}}>📐</span><span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
            letterSpacing:"0.12em",textTransform:"uppercase",color:TXT(col, dark)||pal.sageT}}>Come ne segue</span></>)}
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
// `wrongNotes` is one note per option, in the SOURCE order of `options`, so
// a reader is told where THEIR answer went rather than where an answer
// goes. `wrongNote` is the fallback for a question whose wrong options are
// all wrong the same way. The entry for the correct option is never read,
// so it is written as null.
function SlideMCQInner({given, onHintOpen, dark, topic=tr("Check the idea", "Controlla l'idea"), flavour, bridge, prompt, options, correct, explanation, takeaway, hint, accent, coachTip, onAnswer, onDone, wrongNote, wrongNotes, correctMsgRef: sharedCorrectRef, wrongMsgRef: sharedWrongRef}) {
  const pal = P(dark)
  const [picked, setPicked] = useState(null)
  // Every other chapter deals its options in a random order and maps `correct`
  // through it. This one rendered them in source order, so the position of the
  // answer was fixed for every reader and every retry: across the six questions
  // in this module it sat at A or B each time and never once at C or D. A
  // reader who notices that halves the grid without doing any mathematics,
  // which is the one thing a practice question must not allow. Shuffle the
  // indices once per mount and ask where `correct` landed.
  const [shuffled] = useState(()=>{const idx=options.map((_,i)=>i);for(let i=idx.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[idx[i],idx[j]]=[idx[j],idx[i]]};return idx})
  const newCorrect = shuffled.indexOf(correct)
  const solved = picked === newCorrect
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
  // Which slide this question sits on, so the reaction cannot congratulate
  // the reader with an idea the chapter has not reached yet.
  const slideIdForLines = useContext(SlideCtx)
  // A prompt that carries its own set-up is split: the set-up becomes Pi’s
  // line and the question stays as the ask. A prompt that is one bare
  // question has no set-up of its own, and the hand-over written for that
  // question is exactly what Pi should be saying at that moment, so the
  // bridge becomes the set-up rather than a second bubble above the card.
  const { setup: promptSetup, ask } = splitAsk(prompt, col)
  const setup = promptSetup || (bridge || null)
  const spoken = [typeof setup === "string" ? setup : "", askText(prompt)]
    .filter(Boolean).join(" ")
  const piSprite = (size) => (
    // THE CARD ALREADY SAYS THIS. `spoken` is the set-up and the question
    // joined, and both are printed an inch away at reading size, so
    // speaking them was the voice reading the page aloud more slowly than
    // the reader does. Same rule as the slide bar: written, not spoken,
    // with the speaker beside the question for anyone who wants it.
    <span style={{display:"inline-flex",flexDirection:"column",alignItems:"center",gap:"0.1rem"}}>
      <Coach mood="challenge" message={spoken} size={size} showBubble={false}
        autoSpeak speakOnVisible dark={dark}/>
      <SpeakThis text={spoken} mood="challenge" dark={dark} size={15}/>
    </span>
  )

  function pick(i) {
    if (solved) return
    setPicked(i)
    // `i` is the position on screen, not the position in the source array
    const right = i === newCorrect
    playSound(right ? "discover" : "wrong")
    setReaction(variantFor(slideIdForLines, right, right ? correctMsgRef : wrongMsgRef))
    onAnswer?.(right)
    if (right) onDone?.(true)
  }

  return (
    <div>
      {/* The challenge is a self-contained arena rather than more page: its
          own bordered, tinted panel with a soft glow in the slide’s colour,
          the question in a card of its own at 1.55rem, and options in a
          responsive grid with one hue per letter. A heading, a line of prose
          and a vertical stack of full-width buttons on the same background as
          the lesson above read as more lesson rather than as a moment.
          See _EXPLANATION_STANDARD.md. */}
      <div className="kaus-challenge" style={{position:"relative",overflow:"hidden",borderRadius:20,
        border:`2px solid ${col}4d`,padding:"1.25rem clamp(0.8rem, 3.6vw, 1.35rem) 1.35rem",
        background: dark
          ? `linear-gradient(150deg, ${col}16, rgba(0,0,0,0.18) 62%)`
          : `linear-gradient(150deg, ${col}0f, rgba(255,255,255,0.7) 62%)`,
        boxShadow: dark ? `0 10px 34px ${col}22` : `0 10px 30px ${col}1a`}}>
        <div aria-hidden="true" style={{position:"absolute",top:-70,right:-60,width:200,height:200,
          borderRadius:"50%",background:col,opacity:dark?0.14:0.09,filter:"blur(60px)",
          pointerEvents:"none"}}/>

        {/* A QUESTION IS A QUESTION AND A SET OF ANSWERS. EVERYTHING ELSE
            WENT, and it was all still here: a coach bubble captioned
            "before you answer", a banner with an icon and a flavour
            headline, a pill repeating the topic, an eyebrow reading "The
            question", a SECOND coach reading the question under it, a hint
            button above the options, and a rule saying "Pick one of 4".
            Seven pieces of furniture and three hundred pixels between the
            figure and the answers, so by the time the reader reached the
            options the thing the question is ABOUT was off the top of the
            screen. Simone, on this exact card: "una domanda brutta
            esteticamente, pesante a vedersi ... questo era proprio lo stile
            che ti avevo detto di eliminare".

            Combinatorics and Systems carry the ask and the answers and
            nothing else. Pi is in it, small, to the left, and Pi READS the
            question, which costs no space at all because the line he says
            is the line already on the card. The hint moves under the
            options, where a reader who is stuck goes looking for it, and
            `coachTip` rides in with it. */}
        <div style={{position:"relative",marginBottom:"1rem"}}>
                  {/* THE SET-UP IS PART OF THE QUESTION NOW, NOT A BUBBLE ABOVE IT.
            It used to arrive as Pi with an avatar, a speech tail and a
            "Coach Pi" label, which made one question look like two things
            and put a hundred and thirty-nine of them across the project.
            Simone: "vorrei cercare di togliere queste nuvolette dei messaggi
            del coach prima di una domanda e invece compattarle insieme alla
            domanda quando sono rilevanti, altrimenti eliminarle proprio."
            Pi stays beside the ask itself, where he reads it aloud.

            AND THEN IT WAS STILL A NOTE. The bubble went, but what
            replaced it was greyed ink behind a coloured rule, which reads
            as a margin annotation rather than as the opening line of the
            ask: a small faded message, then the question under it. Simone:
            "questa brutta composizione con un messaggino piccolo sopra e la
            domanda appena sotto." It is now set in the same ink at the same
            size as the question's own set-up, with nothing drawn around it,
            which is exactly what AskBlock's `lead` does. One block, read
            top to bottom, with no second voice in it. */}
        {setup && <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:500,
          color:pal.ink,lineHeight:1.5,marginBottom:"0.4rem"}}>{setup}</div>}
          {given && <div style={{marginBottom:"0.75rem"}}>
            <Given given={given} col={col} dark={dark}/>
          </div>}
          <div style={{display:"flex",gap:"0.6rem",alignItems:"flex-start"}}>
            <span style={{flexShrink:0,marginTop:"0.1rem"}}>{piSprite(38)}</span>
            <div style={{flex:1,minWidth:0,fontFamily:"'Fraunces',serif",
              fontSize:"clamp(1.42rem,3.2vw,1.8rem)",
              fontWeight:800,color:pal.ink,lineHeight:1.32,letterSpacing:"-0.012em",
              overflowWrap:"anywhere",
              paddingLeft:"0.8rem",borderLeft:`4px solid ${col}`}}>{ask}</div>
          </div>
        </div>

        <div style={{position:"relative",display:"grid",gap:"0.65rem",
          gridTemplateColumns:"repeat(auto-fit,minmax(min(255px, 100%), 1fr))"}}>
          {shuffled.map((origIdx,i)=>{
            const opt = options[origIdx]
            const hue = OPT_HUES(dark)[i % 4]
          const hueT = OPT_HUES_T(dark)[i % 4]
            const isPicked = i===picked
            const isCorrectPick = isPicked && solved
            const isWrongPick = isPicked && picked!==null && !solved
            const dimmed = solved && !isPicked   // Dim only once the question is solved. Fading the alternatives after a wrong pick makes them look disabled exactly when the reader should be trying another one.
            let bg=dark?"rgba(255,255,255,0.03)":"#fff", brd=`${hue}55`, txt=pal.ink, fw=600, sh="none"
            if (isCorrectPick) { bg = dark?"rgba(45,90,78,0.24)":"rgba(45,90,78,0.1)"; brd=pal.sage; txt=pal.sage; fw=800; sh=`0 6px 20px rgba(45,90,78,0.28)` }
            if (isWrongPick) { bg = dark?"rgba(163,45,45,0.22)":"rgba(163,45,45,0.11)"; brd="#A32D2D"; txt="#A32D2D"; sh=`0 6px 20px rgba(163,45,45,0.22)` }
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
                style={{background:bg,border:`2px solid ${brd}`,borderRadius:16,padding:"0.95rem 1.05rem",
                  textAlign:"left",color:TXT(txt, dark),fontSize:"1.3rem",fontWeight:fw,cursor:solved?"default":"pointer",
                  display:"flex",alignItems:"center",gap:"0.8rem",width:"100%",fontFamily:"'Fraunces',serif",
                  lineHeight:1.4,boxShadow:sh}}>
                <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",width:"clamp(30px, 8.4vw, 36px)",height:"clamp(30px, 8.4vw, 36px)",flexShrink:0,
                  fontWeight:800,display:"flex",alignItems:"center",justifyContent:"center",borderRadius:12,
                  background: isCorrectPick ? pal.sageF : isWrongPick ? "#A32D2D" : `${hue}1f`,
                  border: `1.5px solid ${isCorrectPick ? pal.sage : isWrongPick ? "#A32D2D" : `${hue}80`}`,
                  color: TXT((isCorrectPick||isWrongPick) ? "#fff" : hueT, dark)}}>
                  {isCorrectPick?"✓":isWrongPick?"✗":String.fromCharCode(65+i)}
                </span>
                <span style={{minWidth:0}}>{opt}</span>
              </motion.button>
            )
          })}
        </div>
        {(hint||coachTip)&&<div style={{position:"relative",marginTop:"0.85rem"}}>
          <HintButton dark={dark} accent={col} onOpen={onHintOpen}
            hint={hint} tip={coachTip}/>
        </div>}
        <AnimatePresence>
          {picked !== null && (
            <motion.div initial={{opacity:0,y:-6}} animate={{opacity:1,y:0}} exit={{opacity:0}}
              className="kaus-ansx kaus-cardx" style={{position:"relative",marginTop:"1rem",padding:"1.05rem 1.2rem",borderRadius:12,
                background:solved?(dark?"rgba(45,90,78,0.15)":"rgba(45,90,78,0.11)"):(dark?"rgba(163,45,45,0.15)":"rgba(163,45,45,0.11)"),
                border:`2px solid ${solved?pal.sage:"#A32D2D"}`,
                boxShadow:solved?"0 6px 22px rgba(45,90,78,0.18)":"0 6px 22px rgba(163,45,45,0.15)"}}>
              <div style={{marginBottom:"0.7rem"}}>
                <Coach mood={solved?"correct":"wrong"} message={reaction || (solved?tr("That’s the one.", "È quella."):tr("Not quite", "Non proprio"))} size={36} showBubble={true} autoSpeak dark={dark}/>
              </div>
              {solved ? (
                <ExplainPanel dark={dark} col={pal.sage} takeaway={takeaway}>{explanation}</ExplainPanel>
              ) : (
                <>
                  {/* `picked` is the position ON SCREEN after the deal, so
                      it has to be mapped back through the order before it
                      can index a source-ordered list. */}
                  <WrongNote dark={dark}>
                    {(wrongNotes && picked !== null && wrongNotes[shuffled[picked]]) || wrongNote}
                  </WrongNote>
                  <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75}}>{tr(<>
                    Card is still open. Go again.
                  </>, <>La scheda è ancora aperta. Riprova.</>)}</div>
                </>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  )
}

// Per-slide narration that never blocks: Pi has one short line about the
// slide’s topic but does not speak on mount. It waits silently for the
// reader’s first interaction (pointerdown or scroll), speaks once, then gets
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
  // then advance their beats against each other, each killing the other’s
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

  // ARRIVING IS THE TRIGGER, NOT TOUCHING.
  //
  // This used to arm a listener and wait for the reader’s first tap, which
  // on a slide people read before they touch anything means Pi introducing
  // the slide when the slide is already behind them. The line belongs at
  // the top, so it goes out as soon as this slide is the one on screen.
  //
  // It still cannot simply fire on mount: every visited slide stays mounted
  // and hidden, so a slide that mounts behind the current one would speak
  // from off screen and fight for the voice. The poll below asks the one
  // question that tells them apart, and keeps asking, so coming back with
  // Previous also gets its line. The short delay lets the slide’s entrance
  // settle, so the guide does not land on a card still sliding in.
  useEffect(() => {
    let taken = false
    let openTimer = null
    function take() {
      if (taken || !onScreen()) return
      taken = true
      clearInterval(poll)
      openTimer = setTimeout(() => setOpen(true), 260)
    }
    const poll = setInterval(take, 200)
    take()
    return () => { clearInterval(poll); if (openTimer) clearTimeout(openTimer) }
  }, [])

  // If the reader moves on while this intro is still talking, the slide goes
  // display:none but this component stays mounted, so the guide would hold
  // the voice channel and fight the next slide’s intro for it. Close it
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
// curve’s colour, the tick step is CHOSEN so ticks land no closer than ~26px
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
// `part`: an SVG has no z-index, so a figure that draws its axes first and
// its curves second ends with the curve painted across the numbers.
// Splitting the component lets a caller lay the rules and ticks down early,
// where they belong, and come back for the numbers once the drawing is
// finished. `bg` is the panel colour the numbers are outlined in, so a line
// that crosses one passes behind it instead of through it.
// fontSize 12.5 in viewBox units is NOT 12.5 physical pixels. These plots
// run at viewBox widths of 260 and 280 rendered into about 248 of a 360px
// screen, so the axis numbers landed at 10.9 and 11.9 real pixels, under the
// 12px floor the rest of the chapter keeps. 14.5 clears it at the smaller of
// the two scales, and every offset below is already written in terms of
// `fontSize`, so the frame moves with it.
function Axes({ ox, oy, W, H, sx, sy, dark, xLabel = "x", yLabel = "y", minPx = 26, fontSize = 14.5, part = "all", bg }) {
  const line = dark ? "#5f574c" : "#b5aca1"
  // #6b6258 at 0.9 measures 4.50:1 on the cream panel and at 0.75 only 3.31,
  // so the numbers were at the floor and the axis letters well under it.
  // Full strength is 5.59, and the frame still recedes: it recedes by being
  // grey against near-black ink and thin against the drawing, not by being
  // too pale to read.
  const lab  = dark ? "#9e9080" : "#6b6258"
  const rules = part !== "labels", nums = part !== "lines"
  const halo = figHalo(bg || (dark ? "#110e06" : "#fdf8f0"))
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
      {rules && showX && <line x1={0} y1={oy} x2={W} y2={oy} stroke={line} strokeWidth={1.1} opacity={0.75}/>}
      {rules && showY && <line x1={ox} y1={0} x2={ox} y2={H} stroke={line} strokeWidth={1.1} opacity={0.75}/>}
      {rules && showX && xs.map(v => (
        <line key={`xt${v}`} x1={ox + v * sx} y1={oy - 3.5} x2={ox + v * sx} y2={oy + 3.5} stroke={line} strokeWidth={1.1}/>
      ))}
      {rules && showY && ys.map(v => (
        <line key={`yt${v}`} x1={ox - 3.5} y1={oy - v * sy} x2={ox + 3.5} y2={oy - v * sy} stroke={line} strokeWidth={1.1}/>
      ))}
      {nums && showX && xs.map(v => (
        <text {...halo} key={`x${v}`} x={ox + v * sx} y={belowOk ? oy + fontSize + 4 : oy - 6} textAnchor="middle" fill={lab}>{fmt(v)}</text>
      ))}
      {nums && showY && ys.map(v => (
        <text {...halo} key={`y${v}`} x={leftOk ? ox - 6 : ox + 6} y={oy - v * sy + fontSize * 0.36}
          textAnchor={leftOk ? "end" : "start"} fill={lab}>{fmt(v)}</text>
      ))}
      {nums && showX && showY && leftOk && belowOk && (
        <text {...halo} x={ox - 6} y={oy + fontSize + 4} textAnchor="end" fill={lab}>0</text>
      )}
      {/* The axis letter sits above the axis at its right end, which is
          also where the LAST number goes whenever there is no room for
          the numbers below the axis: on Logarithms#9 the "10" and the
          "t" printed as one word. When the numbers come up, the letter
          goes up a line further. */}
      {nums && showX && <text {...halo} x={W - 3} y={belowOk ? oy - 6 : oy - fontSize - 11} textAnchor="end" fill={lab} fontStyle="italic">{xLabel}</text>}
      {nums && showY && <text {...halo} x={ox + 6} y={fontSize + 1} textAnchor="start" fill={lab} fontStyle="italic">{yLabel}</text>}
    </g>
  )
}

// Custom drag control, used in place of a native <input type="range">
// everywhere in this file. Horizontal track, big pointer-driven knob, live
// fill. Drag, or tap to jump anywhere on the track.
function DragTrack({dark,value,onChange,min=0,max=100,step=1,col,height=44,ariaLabel,valueText}){
  const trackRef = useRef(null)
  const [dragging,setDragging] = useState(false)
  const accent = col || (dark?"#d4703a":"#c8602a")
  function valAt(clientX){
    const rect = trackRef.current.getBoundingClientRect()
    const t = Math.min(1,Math.max(0,(clientX - rect.left - 19) / Math.max(1, rect.width - 38)))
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
    <div ref={trackRef}
      {...sliderKeys({value, min, max, step: step, onChange: onChange, disabled: undefined})}
      {...sliderAria({value, min, max, label: ariaLabel, valueText, disabled: undefined})} onPointerDown={down} onPointerMove={move} onPointerUp={up}
      style={{position:"relative",height,borderRadius:height/2,touchAction:"none",
        background:dark?"#1c1812":"#f2ede4",border:`1.5px solid ${dark?"#3a342c":"#ddd5c8"}`,
        cursor:dragging?"grabbing":"pointer"}}>
      <div style={{position:"absolute",left:0,top:0,bottom:0,width:`calc(${pct}% + ${(19 - pct*38/100).toFixed(2)}px)`,
        borderRadius:`${height/2}px 0 0 ${height/2}px`,
        background:dark?`${accent}30`:`${accent}20`}}/>
      <motion.div animate={{left:`calc(${pct}% + ${(19 - pct*38/100).toFixed(2)}px)`}} transition={dragging?{duration:0}:{type:"spring",stiffness:420,damping:32}}
        style={{position:"absolute",top:"50%",width:knob,height:knob,borderRadius:"50%",
          background:accent,border:"2.5px solid #fff",boxShadow:`0 3px 12px ${accent}55`,
          translate:"-50% -50%",pointerEvents:"none"}}/>
    </div>
  )
}

// Draggable point on the real number line: the point IS x, the value being
// tried. Used on the x²=−1 slide so the interaction is literally "confined to
// this one axis".
function RealAxisDrag({dark,value,onChange,pal,min=-3,max=3,ariaLabel,valueText}){
  const trackRef = useRef(null)
  const [dragging,setDragging] = useState(false)
  function valAt(clientX){
    const rect = trackRef.current.getBoundingClientRect()
    const t = Math.min(1,Math.max(0,(clientX - rect.left - 19) / Math.max(1, rect.width - 38)))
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
      {/* userSelect on the track: measured, a drag across it left 401
          characters of the slide selected behind it, because a pointer drag
          is still a text drag as far as the browser is concerned. The reader
          got a blue page for their trouble, every single time. */}
      <div ref={trackRef}
      {...sliderKeys({value, min, max, step: 0.05, onChange: onChange, disabled: undefined})}
      {...sliderAria({value, min, max, label: ariaLabel, valueText, disabled: undefined})} onPointerDown={down} onPointerMove={move} onPointerUp={up}
        style={{position:"relative",height:56,borderRadius:12,touchAction:"none",
          userSelect:"none",WebkitUserSelect:"none",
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
              transform:"translateX(-50%)",fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
              color:TXT(t===0?pal.warmT:pal.ink2, dark),fontWeight:t===0?800:600}}>{t<0?`\u2212${-t}`:t}</div>
          </div>
        ))}
        <motion.div animate={{left:`calc(${pct}% + ${(19 - pct*38/100).toFixed(2)}px)`}} transition={dragging?{duration:0}:{type:"spring",stiffness:420,damping:30}}
          style={{position:"absolute",top:"50%",width:38,height:38,borderRadius:"50%",boxSizing:"border-box",
            background:pal.warmF,border:"3px solid #fff",boxShadow:`0 3px 14px ${pal.warm}66`,
            transform:"translate(-50%,-50%)",display:"flex",alignItems:"center",justifyContent:"center",
            pointerEvents:"none"}}>
          <span style={{color:"#fff",fontFamily:"'DM Mono',monospace",fontWeight:800,fontSize:"0.93rem"}}>x</span>
        </motion.div>
      </div>
    </div>
  )
}

// ── SquareOutputLine ─────────────────────────────────────────────
// WHERE x² LANDS, DRAWN ON A LINE OF ITS OWN.
//
// The playground used to be a draggable x and a grey box reading
// "x² = 1.00 / still above zero". Everything true about this slide was in
// that caption and nothing was in the picture: the reader was told there is
// a floor at zero, told the line climbs away from it in both directions, and
// shown a number changing. A slide whose entire argument is that a region of
// the number line is UNREACHABLE has to put that region on the screen, or it
// is asking to be believed.
//
// So there are two lines now, and the second one is the point. The top line
// is x, which the reader drags. This one is x², and it runs from −2 so that
// −1, the number the whole chapter is named after, is a real place on it
// rather than an idea. Everything left of 0 is hatched and labelled: it is
// drawn as part of the line, it is clearly somewhere a number could be, and
// the dot never goes there. Every value the reader visits leaves a mark, so
// a sweep from −3 to 3 piles marks up on the right and leaves the hatched
// side conspicuously, visibly empty. That is the wall, and the reader builds
// it themselves by dragging.
const OUT_MIN = -2, OUT_MAX = 9
const outPct = v => ((Math.max(OUT_MIN, Math.min(OUT_MAX, v)) - OUT_MIN) / (OUT_MAX - OUT_MIN)) * 100

function SquareOutputLine({dark, pal, x, trail}) {
  const y = x * x
  const atFloor = Math.abs(y) < 1e-9
  const hatch = dark
    ? "repeating-linear-gradient(135deg, rgba(255,255,255,0.055) 0 6px, transparent 6px 12px)"
    : "repeating-linear-gradient(135deg, rgba(0,0,0,0.065) 0 6px, transparent 6px 12px)"
  return (
    <div style={{marginTop:"0.2rem"}}>
      {/* The axis and everything on it share one box, so a mark at p% is at
          p% of the AXIS rather than p% of the card, and the end labels stay
          inside the card at 360px. */}
      <div style={{position:"relative",height:74,borderRadius:12,padding:"0 19px",
        background:dark?"#1c1812":"#f2ede4",border:`1.5px solid ${dark?"#3a342c":"#ddd5c8"}`}}>
        <div style={{position:"relative",height:"100%"}}>
          {/* the forbidden stretch, drawn rather than described */}
          <div aria-hidden="true" style={{position:"absolute",left:0,width:`${outPct(0)}%`,
            top:10,bottom:24,borderRadius:"8px 0 0 8px",
            background:hatch,
            borderRight:`2px solid ${pal.warm}`}}/>
          {/* THE WORD "NEVER" USED TO SIT INSIDE THE HATCH. At 390 the
              hatched stretch is about sixty pixels wide and the live value
              chip is about fifty-six, so whenever x² was small the chip
              parked on top of the word. The caption under the line names the
              stretch at reading size and does it better, so the hatch is
              left to be a hatch. */}
          {/* the axis */}
          <div style={{position:"absolute",left:0,right:0,top:"50%",height:2,
            transform:"translateY(-50%)",background:dark?"#4a4030":"#ccc5b0"}}/>
          {/* every value the reader has already produced */}
          {trail.map(v => (
            <div key={v} aria-hidden="true" style={{position:"absolute",left:`${outPct(v)}%`,
              top:"50%",width:2,height:13,transform:"translate(-50%,-50%)",
              background:pal.warm,opacity:0.33}}/>
          ))}
          {/* Every tick is drawn; only four are named. Six numbers across a
              350px axis leaves about forty pixels each and they touched at
              390. −1 and 0 are named because they are the whole argument:
              one is the value being hunted and the other is the floor. */}
          {[-1, 0, 2, 4, 6, 8].map(t => (
            <div key={t}>
              <div style={{position:"absolute",left:`${outPct(t)}%`,top:t===0?16:22,bottom:24,
                width:t===0?2.5:1.5,transform:"translateX(-50%)",
                background:t===0?pal.warm:(dark?"#3a342c":"#ddd5c8")}}/>
              {[-1, 0, 4, 8].includes(t) && (
                <div style={{position:"absolute",left:`${outPct(t)}%`,bottom:1,
                  transform:"translateX(-50%)",fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",
                  color:TXT(t<=0?pal.warmT:pal.ink2, dark),fontWeight:t<=0?800:600,
                  whiteSpace:"nowrap"}}>{t<0?`\u2212${-t}`:t}</div>
              )}
            </div>
          ))}
          {/* where x² is now */}
          <motion.div animate={{left:`${outPct(y)}%`}}
            transition={{type:"spring",stiffness:420,damping:30}}
            style={{position:"absolute",top:"50%",transform:"translate(-50%,-50%)",
              display:"flex",flexDirection:"column",alignItems:"center",pointerEvents:"none"}}>
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
              color:"#fff",background:pal.warmF,borderRadius:6,padding:"0.1rem 0.42rem",
              marginBottom:4,whiteSpace:"nowrap",boxShadow:`0 2px 10px ${pal.warm}55`}}>
              {y.toFixed(2)}
            </span>
            <span style={{width:17,height:17,borderRadius:"50%",background:pal.warmF,
              border:"3px solid #fff",boxShadow:`0 2px 10px ${pal.warm}66`}}/>
          </motion.div>
        </div>
      </div>
      <div style={{marginTop:"0.5rem",textAlign:"center",fontFamily:"'Fraunces',serif",
        fontSize:"1.2rem",lineHeight:1.5,color:pal.ink}}>
        {atFloor
          ? <>{tr(<>x = 0 puts it on the floor. That is as low as it goes.</>, <>x = 0 la mette sul pavimento. Più in basso di così non va.</>)}</>
          : <>{tr(<>The dot has never once been in the hatched stretch, and <strong
              style={{color:pal.warmT}}>−1</strong> is in there.</>, <>Il punto non è mai stato nemmeno una volta nel tratto tratteggiato, e <strong
              style={{color:pal.warmT}}>−1</strong> sta lì dentro.</>)}</>}
      </div>
    </div>
  )
}

// ── CxSlide1: the problem, x²+1=0 ───────────────────────────────────────────
// Shows the problem before the solution is named.
// Every interactive element states, in one short line each: what it lets you
// change, what to watch while you change it, and what it proves. A playground
// that cannot answer the third one is a toy. Three chips, the third carrying
// the weight.

// ── ONE OBJECT, CHECKED ON AS MANY NEGATIVES AS YOU LIKE ─────────────────
// The reader taps a negative and the arithmetic that answers "why only
// one" runs in front of them, with their number in it. Nothing here is
// asserted: every line is the square being taken, which is the one move
// the whole widening rests on. The letter is still a question mark,
// because i has not been defined yet and using it here would assume the
// thing being argued for.
function CxOneIsEnough({ dark, pal }) {
  const CASES = [
    { n: 4,  r: "2" },
    { n: 9,  r: "3" },
    { n: 15, r: "√15" },
    { n: 2,  r: "√2" },
    { n: 25, r: "5" },
  ]
  const [open, setOpen] = useState([])
  const cur = open.length ? CASES.find(c => c.n === open[open.length - 1]) : null
  const take = (n) => setOpen(o => o.includes(n) ? o : [...o, n])
  return (
    <div style={{borderRadius:12,padding:"0.9rem 0.95rem 1rem",marginBottom:"0.9rem",
      border:`1.5px solid ${pal.warm}59`,background:dark?"rgba(255,255,255,0.03)":"rgba(0,0,0,0.02)"}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"max(12.4px, 0.82rem)",fontWeight:800,
        letterSpacing:"0.12em",textTransform:"uppercase",color:TXT(pal.warmT, dark),
        marginBottom:"0.6rem"}}>{tr(<>
        tap a negative and square it
      </>, <>tocca un negativo ed elevalo al quadrato</>)}</div>
      <div style={{display:"flex",gap:"0.45rem",flexWrap:"wrap",marginBottom:"0.8rem"}}>
        {CASES.map(c => {
          const on = open.includes(c.n)
          return (
            <button key={c.n} onClick={() => take(c.n)}
              aria-label={tr(`Check minus ${c.n}`, `Controlla meno ${c.n}`)}
              aria-pressed={on}
              style={{minHeight:44,minWidth:62,borderRadius:999,cursor:"pointer",
                fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:800,
                color: on ? "#fff" : TXT(pal.warmT, dark),
                background: on ? whiteOn(pal.warm) : "transparent",
                border:`2px solid ${pal.warm}${on ? "" : "66"}`,
                transition:"background 0.18s, color 0.18s"}}>
              −{c.n}
            </button>
          )
        })}
      </div>
      {cur ? (
        <div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"clamp(1rem, 3.4vw, 1.25rem)",
            fontWeight:800,color:TXT(pal.warmT, dark),textAlign:"center",lineHeight:1.9,
            padding:"0.7rem 0.5rem",borderRadius:12,
            background:dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.035)"}}>
            ({cur.r} · ?)² = {cur.n} · ?² = {cur.n} · (−1) = −{cur.n}
          </div>
          <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.65,marginTop:"0.6rem"}}>{tr(<>
            So √−{cur.n} is just <strong>{cur.r}</strong> of the same new object.
          </>, <>Quindi √−{cur.n} è solo <strong>{cur.r}</strong> dello stesso nuovo oggetto.</>)}</div>
        </div>
      ) : (
        <div style={{fontSize:"1.15rem",color:pal.ink2,lineHeight:1.6}}>{tr(<>
          Pick one and the square gets taken in front of you.
        </>, <>Scegline uno e il quadrato viene fatto davanti a te.</>)}</div>
      )}
      {open.length >= 3 && (
        <div style={{marginTop:"0.8rem",paddingTop:"0.75rem",
          borderTop:`1.5px dashed ${pal.warm}59`,fontSize:"1.25rem",color:pal.ink,lineHeight:1.7}}>
          {/* ONE LINE, NOT TWO CARDS. The second beat here explained that a
              new number needs new notation, with negatives, fractions and
              √2 as precedent. True, and beside the point: the reader is
              looking at the letter already. The thing the three taps earn
              is that there is a single new object, so that is the only
              thing said. */}{tr(<>
          Three different negatives, one new number between them. Every missing root is an
          ordinary number multiplied by the <strong>same</strong> i, so one addition closes
          the whole gap, and <strong style={{color:TXT(pal.warmT, dark)}}>−1</strong> is
          the plainest place to anchor it.
        </>, <>Tre negativi diversi, un solo numero nuovo tra loro. Ogni radice mancante è un numero normale moltiplicato per la <strong>stessa</strong> i, quindi un'aggiunta chiude tutto il buco, e <strong style={{color:TXT(pal.warmT, dark)}}>−1</strong> è il posto più semplice dove ancorarla.</>)}</div>
      )}
    </div>
  )
}

// ── CxSlide1: where i comes from ────────────────────────────────────────────
//
// WHAT THIS SLIDE IS FOR, AND NOTHING ELSE.
// Simone, reading the old version: "questa slide serviva solo a far capire
// perché da quando sono stati introdotti i numeri immaginari, è uscita fuori
// questa i, non fare domande o finire in spiegazioni inutili e lunghe, era
// molto più semplice e la cosa più importante è la chiarezza, che ora non
// c'è per niente, anche tutte quelle applicazioni che hai presentato, sono
// inutili, conta solo illustrare bene il concetto e cosa conta."
//
// So everything that was not that is gone: the 300-years headline, the
// Cardano timeline, the multiple-choice question about 3 − 5 with its
// wrong notes and its takeaway, the "what it solves / what it costs /
// the name is a slur" triple, the circular seal, and the row of AC
// circuits, signal processing and fractals. None of them said where i
// comes from; between them they were four screens of company around a
// one-line definition.
//
// What is left is one straight line of reasoning, in the order a person
// actually asks it:
//   nothing on the line squares to −1, and you can either stop or make room
//   you make room: a number whose square is −1, and it needs a name
//   one letter is enough, because every other missing root is that one scaled
//   and that single definition already decides every power of i there is
// The last step came up from the deleted rotation slide, which is where the
// four-value cycle used to live. It never needed the rotation: i³ = i²·i and
// i⁴ = i²·i² are the definition applied twice, and the reader can check both.
function CxSlide1({next, dark}) {
  const pal = P(dark)

  const POWERS = [
    { p:"i¹", v:"i",  how:"i itself",        col:pal.sage },
    { p:"i²", v:"−1", how:tr("the definition", "la definizione"),  col:"#A32D2D" },
    { p:"i³", v:"−i", how:"i² · i",          col:pal.sand },
    { p:"i⁴", v:"1",  how:"i² · i²",         col:pal.warm },
  ]

  return <>
    <SlideIntro dark={dark} beats={[
      { mood:"thinking", eyebrow:"Coach Pi",
        text:tr("Nothing on that line squares to −1. True, and not the end of it.", "Niente su quella retta ha quadrato −1. Vero, e non è la fine.") },
    ]}/>

    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.55}}>
      <div style={{marginBottom:"1rem"}}>
        {/* NOT "Where i comes from". SlideEyebrow sets text-transform:
            uppercase, so the imaginary unit became the pronoun and the
            label on the slide that invents it read WHERE I COMES FROM. The
            glyph the slide is actually about survives capitals. */}
        <SlideEyebrow dark={dark} color={pal.warm}>{tr(<>Where √−1 comes from</>, <>Da dove viene √−1</>)}</SlideEyebrow>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.68rem,6.9vw,2.16rem)",fontWeight:800,
          letterSpacing:"-0.015em",color:pal.ink,lineHeight:1.25,marginBottom:"0.3rem"}}>{tr(<>
          You went looking on the line.
        </>, <>Sei andato a cercare sulla retta.</>)}</div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.68rem,6.9vw,2.16rem)",fontWeight:800,
          letterSpacing:"-0.015em",color:pal.warmT,lineHeight:1.3}}>{tr(<>
          So stop looking on the line.
        </>, <>Quindi smetti di cercare sulla retta.</>)}</div>
      </div>
    </motion.div>

    {/* The opening is one short paragraph, said the way a person says it,
        not a card and not a list. The one piece of history that earns its
        place is the half-sentence that makes the move feel allowed, because
        a reader's first reaction to inventing a number is that it is
        cheating. */}
    <div className="kaus-prose" style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.8,
      marginBottom:"1.1rem"}}>{tr(<>
      There are exactly two things you can do here. Accept that x² = −1 has no answer and walk
      away, which is what everybody did for a very long time.
    </>, <>Qui puoi fare esattamente due cose. Accettare che x² = −1 non ha risposta e andartene, che è quello che hanno fatto tutti per moltissimo tempo.</>)}</div>
    <div className="kaus-prose" style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.8,
      marginBottom:"1.1rem"}}>{tr(<>
      Or say that the answer <strong>exists</strong>, give it a name, and then go and check
      that nothing you already knew falls apart. It feels like cheating the first time you see
      it. It is also how negative numbers arrived, and fractions, and √2.
    </>, <>Oppure dire che la risposta <strong>esiste</strong>, darle un nome, e poi andare a controllare che niente di quello che sapevi già vada in pezzi. La prima volta che lo vedi sembra un imbroglio. È anche il modo in cui sono arrivati i numeri negativi, e le frazioni, e √2.</>)}</div>

    {/* THE DEFINITION, ALONE ON THE SCREEN. It used to arrive wrapped in
        three cards saying what it buys, which is a different subject and
        helps nobody who has just been handed a letter. */}
    <div className="kaus-cardx" style={{borderRadius:14,overflow:"hidden",marginBottom:"1.1rem",
      boxShadow:dark?"0 4px 24px rgba(0,0,0,0.4)":"0 4px 20px rgba(0,0,0,0.1)"}}>
      <div style={{background:pal.sageF,padding:"1rem 1.1rem 1.1rem",textAlign:"center"}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
          letterSpacing:"0.16em",textTransform:"uppercase",color:"rgba(255,255,255,0.82)",
          marginBottom:"0.45rem"}}>{tr(<>So we say there is a number whose square is −1</>, <>Quindi diciamo che esiste un numero il cui quadrato è −1</>)}</div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.9rem,8vw,2.6rem)",lineHeight:1.1,
          color:"#fff",fontWeight:800,letterSpacing:"-0.02em"}}>i² = −1</div>
      </div>
      <div style={{background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.11)",
        padding:"0.95rem 1.1rem",
        borderRight:`1.5px solid ${pal.sage}`,borderBottom:`1.5px solid ${pal.sage}`,
        borderLeft:`1.5px solid ${pal.sage}`,
        fontSize:"1.3rem",color:pal.ink,lineHeight:1.8}}>{tr(<>
        That is the whole definition. <strong style={{color:pal.sageT}}>i</strong> cannot be
        anywhere on the number line, because you have just spent a slide proving that no place on
        it squares to −1. It is a new number, and being new is the entire point of it.
      </>, <>È tutta la definizione. <strong style={{color:pal.sageT}}>i</strong> non può stare da nessuna parte sulla retta dei numeri, perché hai appena passato una slide a dimostrare che nessun punto lì ha quadrato −1. È un numero nuovo, ed essere nuovo è tutto il suo senso.</>)}</div>
    </div>

    {/* THE OBJECTION A READER ACTUALLY HAS, answered by letting them run the
        arithmetic rather than by being told. One new number for every
        negative would be a terrible bargain, and the reason it is not
        needed is two lines of multiplication they can check. */}
    <div className="kaus-prose" style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.8,
      marginBottom:"0.8rem"}}>{tr(<>
      Now the thing that makes one letter enough. You would expect to need a second new number
      for √−4, a third for √−9, and a fresh one for every negative there is.{" "}
      <strong style={{color:pal.warmT}}>You do not.</strong> Take any negative and square the
      obvious candidate.
    </>, <>Ora la cosa che fa bastare una sola lettera. Ti aspetteresti di aver bisogno di un secondo numero nuovo per √−4, di un terzo per √−9, e di uno nuovo per ogni negativo che esista. <strong style={{color:pal.warmT}}>Non serve.</strong> Prendi un negativo qualsiasi ed eleva al quadrato il candidato ovvio.</>)}</div>

    <CxOneIsEnough dark={dark} pal={pal}/>

    {/* THE CYCLE, moved up from the deleted rotation slide. It belongs with
        the definition because it IS the definition, used twice: nothing on
        this card needs a picture, an axis or a turn. */}
    <div className="kaus-prose" style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.8,
      margin:"1.2rem 0 0.8rem"}}>{tr(<>
      And one line of mathematics is already paying for itself. Keep multiplying by i and see
      how far you get before something repeats.
    </>, <>E una riga di matematica si sta già ripagando. Continua a moltiplicare per i e guarda fin dove arrivi prima che qualcosa si ripeta.</>)}</div>

    <div className="kaus-cardx" style={{borderRadius:16,padding:"1.1rem 1.2rem",marginBottom:"1rem",
      border:`2px solid ${pal.sand}`,background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>
      <div style={{display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:"0.45rem",
        marginBottom:"0.85rem"}}>
        {POWERS.map(({p,v,how,col},k)=>(
          <div key={k} style={{borderRadius:12,padding:"0.6rem 0.3rem",textAlign:"center",
            border:`2px solid ${col}`,background:dark?`${col}14`:`${col}09`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
              color:pal.ink2}}>{p}</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",fontWeight:800,
              color:TXT(col, dark),lineHeight:1.2}}>{v}</div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"max(12.4px, 0.82rem)",
              color:pal.ink2,marginTop:"0.15rem",lineHeight:1.3}}>{how}</div>
          </div>
        ))}
      </div>
      <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.8}}>{tr(<>
        i⁵ is i⁴ · i, which is 1 · i, which is i again. So it never grows and never wanders:{" "}
        <strong style={{color:pal.sandT}}>four values, for ever.</strong></>, <>i⁵ è i⁴ · i, cioè 1 · i, cioè di nuovo i. Quindi non cresce mai e non vaga mai: <strong style={{color:pal.sandT}}>quattro valori, per sempre.</strong></>)}
      </div>
      <div style={{marginTop:"0.7rem",paddingTop:"0.65rem",
        borderTop:`1.5px dashed ${pal.sand}66`,
        fontSize:"1.3rem",color:pal.ink,lineHeight:1.8}}>{tr(<>
        Which means a frightening power is no work at all.{" "}
        <b style={{color:pal.warmT}}>i²⁷</b>: divide 27 by 4 and 3 is left over, so i²⁷ is i³,
        which is <b style={{color:pal.sandT}}>−i</b>. You never multiplied anything
        twenty-seven times.
      </>, <>Il che vuol dire che una potenza spaventosa non costa niente. <b style={{color:pal.warmT}}>i²⁷</b>: dividi 27 per 4 e resta 3, quindi i²⁷ è i³, cioè <b style={{color:pal.sandT}}>−i</b>. Non hai mai moltiplicato niente ventisette volte.</>)}</div>
    </div>

    <LevelBadge dark={dark} label={tr("i² = −1 · one new number, and the rest follows", "i² = −1 · un numero nuovo, e il resto ne segue")}/>
    <Next dark={dark} onClick={next} label={tr("Where these numbers live →", "Dove vivono questi numeri →")}/>
  </>
}

// ── THE ROTATION SLIDE WAS DELETED HERE (chapter went 9 slides to 8) ───────
//
// It taught that × i turns a point a quarter of the way round: ×(−1) as a
// half turn of the whole line, then "i twice is ×(−1), so once is a
// quarter", then the four-step circle. Simone: "è inutile e non mi piace,
// per me non ha senso insegnare come moltiplicare per i funziona, non lo
// voglio spiegato né imparare, lo ritengo inutile per capire i numeri
// complessi ... voglio che elimini la slide 3, che è inutile e che invece
// unisci questa spiegazione [the four powers of i] in modo migliore alla
// slide 2, così da presentare bene i numeri immaginari."
//
// The cycle moved to CxSlide1, where it is derived from i² = −1 alone and
// needs no picture. MultiplyMoves and HalfTurnLine went with the slide:
// they drew the half turn and nothing else used them.
//
// WHAT THIS COSTS, AND WHO HAS TO PAY IT. The quarter turn was the reason
// the imaginary axis is drawn perpendicular, and the plane slide leaned on
// it. It does not any more: a + bi is two amounts that can never be added
// into one, and two independent amounts are what a second axis is for,
// which is both honest and checkable one slide after meeting i. The later
// slides that genuinely turn things, Multiplication and De Moivre, build
// the angle where they need it.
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
  // puts the point’s centre at y = 196 and its lower half outside the
  // viewBox, so the dot being dragged is sliced off at the track’s end stop.
  // 216 gives both extremes the 8px the marker needs.
  const W=260, H=216, cx=W/2, cy=H/2, sc=24
  const px = cx+a*sc, py = cy-b*sc
  const modulus = Math.sqrt(a*a+b*b)
  const arg = Math.atan2(b,a)*180/Math.PI

  useEffect(()=>{
    if(phase===0) return piPresence("exploring",7000)
    return ()=>piSilence()
  },[phase])


  // Pi watched this question in silence before. A miss now brings a real
  // hand on the first attempt, because a second blind guess teaches nothing.
  const pi = useCoachCompanion({ dark, wrongThreshold: 1 })

  return <>
    <CoachTakeover {...pi.takeoverProps}/>
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:tr("3 + 2i. Try to finish that sum. You cannot, and that is the whole slide.", "3 + 2i. Prova a finire quella somma. Non ci riesci, ed è tutta la slide.") },
    ]}/>
    <motion.div initial={{opacity:0,y:-10}} animate={{opacity:1,y:0}} transition={{duration:0.4}}>
      <SlideEyebrow dark={dark} color={pal.warm}>{tr(<>The Complex Plane</>, <>Il piano complesso</>)}</SlideEyebrow>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.68rem,6.9vw,2.16rem)",fontWeight:800,
        letterSpacing:"-0.015em",color:pal.ink,lineHeight:1.26,marginBottom:"0.3rem"}}>{tr(<>
        3 + 2i never becomes one number.
      </>, <>3 + 2i non diventa mai un numero solo.</>)}</div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.68rem,6.9vw,2.16rem)",fontWeight:800,
        letterSpacing:"-0.015em",color:pal.warmT,lineHeight:1.3,marginBottom:"0.7rem"}}>{tr(<>
        So give it two directions.
      </>, <>Allora dagli due direzioni.</>)}</div>
    </motion.div>

    {/* WHY THERE IS A SECOND AXIS, ARGUED RATHER THAN DECREED.
        This paragraph used to say that multiplying 1 by i turns it a
        quarter of the way round, so i sits perpendicular. That was true and
        it is no longer available: Simone had the rotation slide deleted,
        and he was right that a reader one slide past meeting i cannot use
        it. The reason that works without it is simpler and the reader can
        check it on the spot: 3 and 2i cannot be added together, so they are
        two separate amounts, and two amounts that never mix are exactly
        what a second direction is for. */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.15,duration:0.4}}
      style={{marginBottom:"0.9rem",display:"flex",flexDirection:"column",gap:"0.5rem"}}>
      <div className="kaus-prose" style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.8}}>{tr(<>
        Add 3 and 5 and you get 8, one number, done. Try the same with{" "}
        <strong style={{color:pal.warmT}}>3</strong> and{" "}
        <strong style={{color:pal.sageT}}>2i</strong> and nothing happens. There is no
        arithmetic that pulls them together, because <strong style={{color:pal.sageT}}>i</strong>{" "}
        is nowhere on the line and the 3 is nothing but a place on it. They are stuck with
        each other and separate for ever.
      </>, <>Somma 3 e 5 e ottieni 8, un numero, fatto. Prova lo stesso con <strong style={{color:pal.warmT}}>3</strong> e <strong style={{color:pal.sageT}}>2i</strong> e non succede niente. Non c'è nessuna aritmetica che li metta insieme, perché <strong style={{color:pal.sageT}}>i</strong> non sta da nessuna parte sulla retta e il 3 non è altro che un posto su di essa. Sono bloccati l'uno con l'altro e separati per sempre.</>)}</div>
      <div className="kaus-prose" style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.8}}>{tr(<>
        So stop fighting it. <strong>3 + 2i is not one quantity, it is two</strong>, carried
        around together: three of the real kind and two of the new kind. And two amounts that
        can never leak into one another is precisely what a{" "}
        <strong style={{color:pal.warmT}}>second direction</strong> is for. Draw it square
        across the old line, because at right angles is what independent looks like on paper.
      </>, <>Quindi smetti di combattere. <strong>3 + 2i non è una quantità, sono due</strong>, portate in giro insieme: tre del tipo reale e due del tipo nuovo. E due quantità che non possono mai versarsi l'una nell'altra sono esattamente ciò a cui serve una <strong style={{color:pal.warmT}}>seconda direzione</strong>. Disegnala ad angolo retto con la vecchia retta, perché ad angolo retto è l'aspetto che ha l'indipendenza sulla carta.</>)}</div>
      <div style={{padding:"0.75rem 0.9rem",borderRadius:12,
        background:dark?"rgba(200,96,42,0.11)":"rgba(200,96,42,0.11)",
        border:`1.5px solid ${pal.warm}44`,fontSize:"1.3rem",color:pal.ink,lineHeight:1.8}}>{tr(<>
        Now every complex number is a place. <strong style={{color:pal.warmT}}>a</strong> says
        how far along the real line, <strong style={{color:pal.sageT}}>b</strong> says how far
        up the new one, and <strong style={{color:pal.warmT}}>a</strong>+
        <strong style={{color:pal.sageT}}>b</strong>i is just the short way of writing that
        pair down. The <strong style={{color:pal.sageT}}>i</strong> is the tag that says{" "}
        <i>this one is the vertical amount</i>.
      </>, <>Ora ogni numero complesso è un posto. <strong style={{color:pal.warmT}}>a</strong> dice quanto lontano lungo la retta reale, <strong style={{color:pal.sageT}}>b</strong> dice quanto in alto lungo quella nuova, e <strong style={{color:pal.warmT}}>a</strong>+<strong style={{color:pal.sageT}}>b</strong>i è solo il modo breve di scrivere quella coppia. La <strong style={{color:pal.sageT}}>i</strong> è l'etichetta che dice <i>questa è la quantità verticale</i>.</>)}</div>
      {/* THE TWO WORDS ON THE AXES, WHICH THE SLIDER IS ABOUT TO LABEL.
          "real" and "imaginary" arrive here as axis names and the chapter
          never says a word about them, which leaves the reader with the
          question everybody actually has about this subject: are these
          numbers really numbers, or is the word imaginary telling me they
          are a fiction that happens to be useful? Slide one has already
          built the answer, since the negatives got exactly the same
          treatment, and Descartes meant the word as an insult. One paragraph
          turns a name that undermines the whole chapter into a piece of
          history. _TEACHING_STANDARD rule 13. */}
      <div className="kaus-prose" style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.8,
        marginTop:"0.2rem"}}>
        {/* TWO PARAGRAPHS MAKING ONE POINT: the name is a slur, not a
            claim. The first said it about i, the second said it again
            through the negatives, and both opened by announcing that they
            were about to say something about the word. One paragraph, with
            every fact kept: the date, the insult, the engineers, the
            negatives and the reading to take away. */}{tr(<>
        One word about that word, because it has done more damage than any other name in
        mathematics. <strong style={{color:pal.sageT}}>Imaginary</strong> was Descartes
        complaining, in 1637, that these things are not really there, and it stuck the way
        insults do.{" "}
        <strong style={{color:pal.warmT}}>There is nothing imaginary about the vertical
        axis.</strong> It measures a real amount of a real thing, and electrical engineers and
        quantum physicists spend their working lives on it. Negative numbers got exactly the
        same reception, called false, absurd and fictitious for centuries, and nobody now
        thinks −3 is a fiction. So read <i>real</i> and <i>imaginary</i> as nothing grander
        than <i>along</i> and <i>up</i>: two directions, two names mathematics got stuck with,
        and no claim about which of them exists.
      </>, <>Una parola su quella parola, perché ha fatto più danni di qualunque altro nome della matematica. <strong style={{color:pal.sageT}}>Immaginario</strong> era Cartesio che si lamentava, nel 1637, che queste cose non ci fossero davvero, ed è rimasto attaccato come restano gli insulti. <strong style={{color:pal.warmT}}>Sull'asse verticale non c'è niente di immaginario.</strong> Misura una quantità vera di una cosa vera, e ingegneri elettrici e fisici quantistici passano la vita lavorativa su di lui. I numeri negativi hanno avuto esattamente la stessa accoglienza, chiamati falsi, assurdi e fittizi per secoli, e nessuno oggi pensa che −3 sia una finzione. Quindi leggi <i>reale</i> e <i>immaginario</i> come niente di più grande di <i>di lato</i> e <i>in alto</i>: due direzioni, due nomi con cui la matematica è rimasta bloccata, e nessuna affermazione su quale delle due esista.</>)}</div>
      {/* "Move the sliders and notice how a moves it horizontally and b
          vertically" describes exactly what the two coloured tracks below
          already do on contact. Two words instead. */}
      <div style={{display:"inline-flex",alignItems:"center",gap:"0.5rem",alignSelf:"flex-start",
        fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
        letterSpacing:"0.08em",textTransform:"uppercase",color:pal.warmT,
        background:dark?`${pal.warm}22`:`${pal.warm}12`,border:`1.5px solid ${pal.warm}`,
        borderRadius:20,padding:"0.36rem 0.95rem"}}>
        <motion.span animate={{x:[0,5,0]}}
          transition={{duration:1.5,repeat:Infinity,ease:"easeInOut"}}
          style={{display:"inline-block"}}>↔</motion.span>
        <span>{tr(<>Move </>, <>Muovi </>)}<Sym>a</Sym>{tr(<> and </>, <> e </>)}<Sym>b</Sym></span>
      </div>
      {/* The two tracks say what to move; this says what moving them
          settles. What they settle is that a and b are genuinely independent,
          which is the reason one number needs two coordinates at all, and
          that r and θ are not extra data but the same point read a second
          way. */}
      {/* THIS PARAGRAPH TOLD THE READER WHAT THEY WERE ABOUT TO FIND OUT.
          Eighty words describing what the two tracks do before a track had
          been touched, which is the house rule about questions and evidence
          broken in prose form: a and b not budging each other, and θ holding
          still only along a ray, are both things the sliders say in one
          second each. The observation that is actually worth keeping is
          underneath the playground now, where it is a conclusion. */}
    </motion.div>

    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.35,duration:0.4}}
      style={{background:dark?"#1a1510":"#faf7f2",border:`2px solid ${pal.warm}44`,
        boxShadow:dark?`0 6px 24px rgba(0,0,0,0.35)`:`0 6px 20px ${pal.warm}12`,
        borderRadius:16,padding:"1rem",marginBottom:"0.9rem"}}>
      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"0.7rem",marginBottom:"0.8rem"}}>
        {[
          {label:tr("a · real · horizontal", "a · reale · orizzontale"),val:a,set:setA,col:pal.warm},
          {label:tr("b · imaginary · vertical", "b · immaginario · verticale"),val:b,set:setB,col:pal.sage}
        ].map(({label,val,set,col})=>(
          <div key={label}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",color:TXT(col, dark),fontWeight:800,marginBottom:"0.3rem"}}>
              {label} = <motion.strong key={val} initial={{scale:1.35,opacity:0.6}} animate={{scale:1,opacity:1}} transition={{duration:0.18}} style={{display:"inline-block",fontSize:"1.4rem"}}>{nf(val,0)}</motion.strong>
            </div>
            <DragTrack dark={dark} value={val} min={-4} max={4} step={1} col={col}
              ariaLabel={label} valueText={`${label} = ${val}`}
              onChange={v=>{set(v);setPhase(p=>Math.max(p,1))}}/>
          </div>
        ))}
      </div>

      <div style={{display:"flex",gap:"0.8rem",alignItems:"flex-start",flexWrap:"wrap"}}>
        {/* One point on the plane, reached by going across and then up.
            The description keeps that order because the order is what makes
            a complex number a pair of coordinates rather than a number with
            a strange letter in it, and ends with the distance from the
            origin, which is the only thing in the picture the two
            coordinates do not say outright. */}
        <svg role="img" aria-label={tr(`The complex plane with one point marked, reached by going ${say(Math.abs(a),0)} ${a<0?"left":"right"} along the real axis and ${say(Math.abs(b),0)} ${b<0?"down":"up"} the imaginary axis. A solid line runs from the origin to it, of length ${say(Math.hypot(a,b))}, with the two dashed legs showing the ${say(Math.abs(a),0)} across and the ${say(Math.abs(b),0)} up that reach it.`, `Il piano complesso con un punto segnato, raggiunto andando di ${say(Math.abs(a),0)} ${a<0?"a sinistra":"a destra"} lungo l'asse reale e di ${say(Math.abs(b),0)} ${b<0?"in giù":"in su"} lungo l'asse immaginario. Un segmento pieno va dall'origine fino a lui, lungo ${say(Math.hypot(a,b))}, con i due cateti tratteggiati che mostrano i ${say(Math.abs(a),0)} di lato e i ${say(Math.abs(b),0)} in alto che lo raggiungono.`)}
          viewBox={`0 0 ${W} ${H}`} width="100%" style={{flex:"1 1 200px",maxWidth:280}}>
          <Axes ox={cx} oy={cy} W={W} H={H} sx={sc} sy={sc} dark={dark} xLabel="Re" yLabel="Im" part="lines"/>
          {/* a component. This leg ran from the imaginary axis across to the
              point, at height b, so the one horizontal distance in the
              picture was drawn everywhere except along the real axis, and
              its caption fell across the modulus: a=3 printed on the slanted
              line, which reads as a claim that the slanted line is 3 while
              the card below reads 3.61. On the axis, the two dashed legs and
              the modulus are the right triangle the √(a²+b²) in that card is
              about. */}
          <line x1={cx} y1={cy} x2={px} y2={cy} stroke={pal.warm} strokeWidth={2} strokeDasharray="4,3"/>
          {/* The caption takes the side of the axis the triangle is not on.
              The wedge is θ’s, and the strip immediately below the axis
              belongs to the axis numbers, so for a point above the line the
              caption clears both by sitting under the number row. */}
          {b!==0&&<text x={(cx+px)/2} y={b>0?cy+33:cy-8} fontSize={14} fontFamily="DM Mono"
            fill={TXT(pal.warm, dark)} textAnchor="middle" fontWeight={700}>a={nf(a,0)}</text>}
          {/* b component */}
          <line x1={px} y1={cy} x2={px} y2={py} stroke={pal.sage} strokeWidth={2} strokeDasharray="4,3"/>
          {/* These two labels pick their side from the room left in the
              viewBox, not from the sign of a or b. Placed by sign alone they
              land outside it at the ends of the tracks: at a=4 the "b="
              caption starts at x=239 on a 260-wide box, and at b=4 the
              point’s own a+bi label, the one label that names the number, is
              drawn above the top edge, at exactly the corner the sliders
              invite a drag to. */}
          <text x={px > W-52 ? px-13 : px + (a>=0 ? 13 : -34)} y={(cy+py)/2+5}
            fontSize={14} fontFamily="DM Mono"
            textAnchor={px > W-52 ? "end" : "start"}
            fill={TXT(pal.sage, dark)} fontWeight={700}>b={nf(b,0)}</text>
          {/* Two sand readout cards beside this plot announce "distance from
              0" and "angle from real axis", so both marks are drawn and both
              carry their letter in the sand those cards wear: a number can be
              matched to its picture by colour alone. With no arc in the
              picture, θ is a number the reader has to take on trust. The
              modulus line is at full strength because it is a quantity being
              read, not a construction line. */}
          {/* THE ARC, THE SPOKE AND THEIR TWO LETTERS WAIT FOR phase>=1.
              At phase 0 the reader has met a and b and nothing else, and the
              picture was already carrying an r and a θ nobody had mentioned:
              two labelled quantities with no name, on the one drawing the
              slide asks them to read. They appear with the card that
              introduces them, one slider-step away. */}
          {phase>=1&&(a!==0||b!==0)&&(()=>{
            const AR = 26, rad = Math.atan2(b,a)
            const ex = cx+AR*Math.cos(rad), ey = cy-AR*Math.sin(rad)
            return <g style={{pointerEvents:"none"}}>
              <path d={`M${cx+AR},${cy} A${AR},${AR} 0 0,${b>=0?0:1} ${ex.toFixed(1)},${ey.toFixed(1)}`}
                fill="none" stroke={pal.sand} strokeWidth={2.5}/>
              <text x={cx+(AR+13)*Math.cos(rad/2)} y={cy-(AR+13)*Math.sin(rad/2)+5}
                fontSize={14} fontFamily="DM Mono" fill={TXT(pal.sand, dark)} fontWeight={700}
                textAnchor="middle">θ</text>
            </g>
          })()}
          {/* modulus */}
          {phase>=1&&<line x1={cx} y1={cy} x2={px} y2={py} stroke={pal.sand} strokeWidth={2.5} opacity={0.85}/>}
          {/* r sat in the wedge between the modulus and the real axis, a
              hand’s width from the vertical b leg and the b= caption, so the
              one length that is neither a nor b was labelled in among them.
              The wedge is θ’s and the legs are captioned on their own sides,
              which leaves the far side of the modulus, away from the real
              axis, with nothing on it. */}
          {phase>=1&&(a!==0||b!==0)&&(()=>{
            const rad = Math.atan2(b,a)
            // b = 0 is the case the far-side argument does not cover: the
            // modulus lies ALONG the real axis and has no far side, so the
            // formula’s 16·sin(rad) vanishes and r was pushed straight up
            // onto the baseline of the point’s own name. On that line it
            // goes below the axis instead, where nothing else is drawn.
            // Only a point ABOVE the axis had r in the wedge: below it, the
            // same formula already pointed clear of the angle. And at a = 0
            // there is no wedge to leave, while the far side of a vertical
            // modulus is the column the imaginary axis numbers stand in, so
            // that one stays where it was too.
            const s  = (a!==0 && b>0) ? -1 : 1
            const ox = b===0 ? 0  : s*16*Math.sin(rad)
            const oy = b===0 ? 20 : s*16*Math.cos(rad)
            return <text x={cx+0.7*(px-cx) + ox} y={cy+0.7*(py-cy) + oy + 5}
              fontSize={14} fontFamily="DM Mono" fill={TXT(pal.sand, dark)} fontWeight={700}
              textAnchor="middle" style={{pointerEvents:"none"}}>r</text>
          })()}
          <circle cx={px} cy={py} r={8} fill={pal.warm} stroke="#fff" strokeWidth={2}
            style={{transition:"cx 0.2s, cy 0.2s"}}/>
          <text x={px + (px > W-64 ? -13 : 13)} y={py + (py < 24 ? 24 : -11)}
            fontSize={19} fontFamily="Fraunces,serif"
            textAnchor={px > W-64 ? "end" : "start"}
            fill={TXT(pal.warm, dark)} fontWeight={700}>
            {nf(a,0)}{b>=0?"+":"−"}{Math.abs(b)}i
          </text>
          {/* The numbers go on last: an SVG has no z-index, so drawn
              where the axes are they end up under the curve. */}
          <Axes ox={cx} oy={cy} W={W} H={H} sx={sc} sy={sc} dark={dark} xLabel="Re" yLabel="Im" part="labels"/>
        </svg>

        {/* FOUR GREY BOXES IN A COLUMN, AND NOTHING SAYING WHAT THEY WERE
            FOR. "real part / imaginary part / distance from 0 / angle from
            real axis" is a readout, not a lesson: it printed four numbers
            about the same dot and left the reader to notice, if they ever
            did, that the first two and the last two are TWO COMPLETE
            ADDRESSES for it. That is the whole of this slide, so it is what
            the panel says now: two labelled cards side by side with "the
            same point" written across the join, the pair that walks and the
            pair that turns, each in its own hue. The third line, why anyone
            would want the second address, used to be nowhere on the slide. */}
        <div style={{flex:"1 1 150px",display:"flex",flexDirection:"column",gap:"0.5rem"}}>
          <div style={{borderRadius:12,overflow:"hidden",
            border:`2px solid ${pal.warm}`,background:dark?`${pal.warm}14`:`${pal.warm}09`}}>
            <div style={{background:dark?`${pal.warm}26`:`${pal.warm}16`,padding:"0.4rem 0.7rem",
              fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
              letterSpacing:"0.12em",textTransform:"uppercase",color:TXT(pal.warm, dark)}}>{tr(<>
              Address 1 · walk there
            </>, <>Indirizzo 1 · vai lì</>)}</div>
            <div style={{padding:"0.55rem 0.7rem",display:"flex",gap:"0.9rem",flexWrap:"wrap"}}>
              <div>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
                  color:pal.ink2,fontWeight:700}}>{tr(<>right</>, <>a destra</>)}</div>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",
                  color:TXT(pal.warm, dark),fontWeight:800,lineHeight:1.1}}>{nf(a,0)}</div>
              </div>
              <div>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
                  color:pal.ink2,fontWeight:700}}>up</div>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",
                  color:TXT(pal.sage, dark),fontWeight:800,lineHeight:1.1}}>{nf(b,0)}</div>
              </div>
              <div style={{alignSelf:"flex-end",fontFamily:"'Fraunces',serif",
                fontSize:"1.4rem",fontWeight:800,color:pal.ink,lineHeight:1.2}}>
                = {nf(a,0)}{b<0?"−":"+"}{Math.abs(b)}i
              </div>
            </div>
          </div>

          {/* THE SECOND ADDRESS WAITS FOR THE FIRST TO BE USED. Both cards
              used to be printed together under the words "the same point",
              so the reader met a+bi and a pair of polar numbers in the same
              breath and had a reason for neither. This one appears once a
              track has moved, with one line saying why anybody would want
              it: the picture is already offering it. */}
          {phase>=1&&<div className="kaus-prose" style={{fontSize:"1.2rem",color:pal.ink,
            lineHeight:1.65}}>{tr(<>
            And look what the drawing is handing you for nothing. That dot has a distance
            from zero and a direction, and those two numbers pin it down exactly as tightly
            as a and b do.
          </>, <>E guarda che cosa ti dà gratis il disegno. Quel punto ha una distanza dallo zero e una direzione, e quei due numeri lo fissano esattamente quanto a e b.</>)}</div>}

          {phase>=1&&<div style={{borderRadius:12,overflow:"hidden",
            border:`2px solid ${pal.sand}`,background:dark?`${pal.sand}14`:`${pal.sand}09`}}>
            <div style={{background:dark?`${pal.sand}26`:`${pal.sand}16`,padding:"0.4rem 0.7rem",
              fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
              letterSpacing:"0.12em",textTransform:"uppercase",color:TXT(pal.sand, dark)}}>{tr(<>
              Address 2 · turn and step
            </>, <>Indirizzo 2 · gira e fai un passo</>)}</div>
            <div style={{padding:"0.55rem 0.7rem",display:"flex",gap:"0.9rem",flexWrap:"wrap"}}>
              <div>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
                  color:pal.ink2,fontWeight:700}}>{tr(<>turn</>, <>gira</>)}</div>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",
                  color:TXT(pal.sand, dark),fontWeight:800,lineHeight:1.1}}>
                  {(a===0&&b===0) ? "·" : `${nf(arg,1)}°`}
                </div>
              </div>
              <div>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
                  color:pal.ink2,fontWeight:700}}>{tr(<>then step</>, <>poi fai un passo</>)}</div>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",
                  color:TXT(pal.sand, dark),fontWeight:800,lineHeight:1.1}}>{modulus.toFixed(2)}</div>
              </div>
            </div>
            <div style={{padding:"0 0.7rem 0.6rem",fontFamily:"'DM Mono',monospace",
              fontSize:"1.03rem",color:pal.ink2,fontWeight:700,lineHeight:1.5}}>{tr(<>
              step = √({a*a}+{b*b}) = </>, <>passo = √({a*a}+{b*b}) = </>)}{modulus.toFixed(2)}
            </div>
            {/* THE SQUARE ROOT APPEARED WITH NO REASON. The two dashed legs
                in the drawing above and the arrow from the origin are a
                right triangle, which is the whole of why the step is that
                root. One clause, not a paragraph. */}
            <div style={{padding:"0 0.7rem 0.6rem",fontSize:"1.12rem",
              color:pal.ink,lineHeight:1.55}}>{tr(<>
              That is Pythagoras on the two dashed legs above, nothing more.
            </>, <>È Pitagora sui due cateti tratteggiati qui sopra, nient'altro.</>)}</div>
            {/* THE TWO WORDS THE REST OF MATHEMATICS USES FOR THESE. The
                chapter calls them turn and step, which is the right way to
                meet them, and then slide 9 draws the escape circle as
                |z| = 2 with no bridge at all. The names are given here,
                beside the things they name, and the bars with them. */}
            <div style={{padding:"0 0.7rem 0.7rem",fontSize:"1.12rem",
              color:pal.ink,lineHeight:1.6}}>{tr(<>
              The step has a name everywhere else:{" "}
              <b style={{color:TXT(pal.sand, dark),fontWeight:800}}>modulus</b>, written{" "}
              <b style={{fontFamily:"'DM Mono',monospace"}}>|z|</b>, the two bars meaning
              distance from zero. The turn is the{" "}
              <b style={{color:TXT(pal.sand, dark),fontWeight:800}}>argument</b>.
            </>, <>Il passo ha un nome dappertutto: <b style={{color:TXT(pal.sand, dark),fontWeight:800}}>modulo</b>, scritto <b style={{fontFamily:"'DM Mono',monospace"}}>|z|</b>, con le due sbarre che vogliono dire distanza dallo zero. La rotazione è l'<b style={{color:TXT(pal.sand, dark),fontWeight:800}}>argomento</b>.</>)}</div>
          </div>}

          {/* TWO BLOCKS CAME OUT HERE, AND BOTH POINTED AT SLIDES THE
              READER HAS NOT REACHED. One said that two addresses look like
              waste until you multiply, and that in the second one you add
              the turns and multiply the steps, which is the whole lesson of
              the next slide given away on this one. The other gave the
              branch convention, −180° to 180°, plus the remark that going
              360° round lands on the same point and that the roots slide is
              built on it. Simone: "dai solo tante informazioni a caso che
              l'utente non comprende e non impara o capisce mai". Both facts
              are real and both arrive where they are used. */}
        </div>
      </div>

      {/* The observation that was printed ABOVE the playground, now sitting
          under it, where it is a conclusion about the two tracks rather than
          a list of what to expect from them. It still has to be true for
          somebody who has touched neither, so it says what the tracks do,
          in the present, and not what the reader watched them do. */}
      {/* AND IT WAITS FOR A TRACK TO MOVE. Sitting below the playground was
          not enough on its own: unguarded, it opened the slide with the
          three things the two tracks exist to show, so a reader who moved
          one was confirming a sentence rather than finding anything. Every
          other payoff on this slide is already behind phase>=1, which is
          one slider step away, and the pill above the tracks says to move
          them. */}
      {phase>=1&&<div style={{marginTop:"0.9rem",borderLeft:`5px solid ${pal.sand}`,paddingLeft:"1rem"}}>
        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.7}}>{tr(<>
          Watch what each track does. <b style={{color:pal.warmT,fontWeight:800}}>a</b> and{" "}
          <b style={{color:pal.sageT,fontWeight:800}}>b</b> never budge each other, which is
          why one complex number needs two of them. But{" "}
          <b style={{color:pal.sandT,fontWeight:800}}>the step moves whichever track you
          touch</b>, and the turn holds still only while the point slides straight along a line
          it is already on.
        </>, <>Guarda che cosa fa ogni binario. <b style={{color:pal.warmT,fontWeight:800}}>a</b> e <b style={{color:pal.sageT,fontWeight:800}}>b</b> non si spostano mai a vicenda, ed è per questo che un numero complesso ne vuole due. Ma <b style={{color:pal.sandT,fontWeight:800}}>il passo muove qualunque binario tu tocchi</b>, e la rotazione sta ferma solo mentre il punto scivola dritto lungo una retta su cui sta già.</>)}</div>
      </div>}
    </motion.div>

    {/* THE POLAR CARD WAS CUT HERE. It opened "a second way to name that
        point, and you have been reading it all along", then named Cartesian
        and polar form, printed a+bi beside r·e^(iθ) in two pills, and
        closed by saying that where r·e^(iθ) comes from is Euler's formula
        and that the argument is coming. Three things wrong with it at once:
        it was the THIRD telling of the two addresses on one slide, it put
        an exponential with an imaginary exponent in front of a reader who
        met i ten minutes ago, and it ended on a promise instead of on
        anything. Simone: "non presenti l'argomento principale in modo
        comprensibile, non spieghi come avviene o perché". The two addresses
        are said once, in the panel, with the names beside the numbers they
        belong to. r·e^(iθ) already has a home: the multiplication slide
        states Euler's formula and uses it three times in its own hero
        line, which is where a reader has a reason to want it. Checked
        before cutting, so nothing is left unintroduced. */}
    {/* The addition rule goes in before the question below, which asks the
        reader to ADD two complex numbers. Left out, it would be explained
        only afterwards, inside that answer’s own explanation. It arrives with
        the observation that matters: the two axes never talk to each other
        under addition, which is precisely why the next slide about
        multiplication is a different story. */}
    {phase>=1&&(
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.25}}
        className="kaus-cardx" style={{borderRadius:16,padding:"1.1rem 1.2rem",marginBottom:"0.9rem",
          border:`2px solid ${pal.sage}`,background:dark?`${pal.sage}14`:`${pal.sage}0a`}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
          letterSpacing:"0.1em",textTransform:"uppercase",color:pal.sageT,marginBottom:"0.5rem"}}>{tr(<>
          Adding two of them
        </>, <>Sommarne due</>)}</div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:700,
          color:pal.ink,lineHeight:1.4,marginBottom:"0.7rem"}}>{tr(<>
          The two directions <span style={{color:pal.sageT}}>never interfere.</span></>, <>Le due direzioni <span style={{color:pal.sageT}}>non interferiscono mai.</span></>)}
        </div>
        <div style={{textAlign:"center",padding:"0.2rem 0 0.6rem"}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",fontWeight:800,
            color:pal.ink,lineHeight:1.4,letterSpacing:"-0.015em"}}>
            (<span style={{color:pal.warmT}}>a</span>+<span style={{color:pal.sageT}}>b</span>i) +
            (<span style={{color:pal.warmT}}>c</span>+<span style={{color:pal.sageT}}>d</span>i) ={" "}
            (<span style={{color:pal.warmT}}>a+c</span>) + (<span style={{color:pal.sageT}}>b+d</span>)i
          </div>
        </div>
        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.8}}>{tr(<>
          Horizontal steps add to horizontal steps, vertical to vertical, and neither one can
          ever leak into the other. That is exactly{" "}
          <b style={{color:pal.sageT}}>vector addition</b>, tip to tail, the same move you already
          make with forces in physics.
        </>, <>I passi orizzontali si sommano ai passi orizzontali, quelli verticali ai verticali, e nessuno dei due può mai versarsi nell'altro. È esattamente la <b style={{color:pal.sageT}}>somma di vettori</b>, punta e coda, la stessa mossa che fai già con le forze in fisica.</>)}</div>
        {/* "that is the next slide" dates the sentence to one position in
            the deck. What matters is not where multiplication is but that it
            is the operation with something in it. */}
        <div style={{marginTop:"0.6rem",fontSize:"1.3rem",fontWeight:600,color:pal.ink,lineHeight:1.8}}>{tr(<>
          Which is why addition is the boring operation here and nothing new was invented for it.
          Multiplication is where the two axes finally mix, and that is where the work is.
        </>, <>Ed è per questo che la somma qui è l'operazione noiosa e non si è inventato niente di nuovo per lei. È con la moltiplicazione che i due assi finalmente si mescolano, ed è lì che c'è il lavoro.</>)}</div>
      </motion.div>
    )}

    {phase>=1&&(
      <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}} style={{marginBottom:"0.9rem"}}>
        {/* `listen`: the addition rule is stated in the card directly above
            this question, so what is being checked is whether it was read
            rather than whether it can be derived. */}
        <SlideMCQ dark={dark} topic={tr("Adding two complex numbers", "Sommare due numeri complessi")} flavour="listen"
          coachTip={tr("All four answers are made of the same four numbers, paired up differently, so this turns on which number belongs with which rather than on the arithmetic.", "Tutte e quattro le risposte sono fatte con gli stessi quattro numeri, accoppiati in modo diverso, quindi questa gira su quale numero va con quale e non sull'aritmetica.")}
          prompt={<>{tr(<>You have <strong>3+2i</strong> and <strong>1+4i</strong>. What is their sum?</>, <>Hai <strong>3+2i</strong> e <strong>1+4i</strong>. Quanto fa la loro somma?</>)}</>}
          options={["4+6i","3+8i","4+2i","3+6i"]}
          correct={0}
          wrongNotes={[
            null,
            tr("Neither part came out of an addition here: the real part is still the first number’s 3, and 8 is not 2 + 4. Add real to real and imaginary to imaginary, each pair on its own.", "Nessuna delle due parti è venuta da un'addizione qui: la parte reale è ancora il 3 del primo numero, e 8 non è 2 + 4. Somma reale con reale e immaginario con immaginario, ogni coppia per conto suo."),
            tr("The real parts are right, 3 + 1 = 4, and the imaginary part is still the first number’s 2. The 4i from the second number has to go in as well: 2 + 4 = 6.", "Le parti reali sono giuste, 3 + 1 = 4, e la parte immaginaria è ancora il 2 del primo numero. Deve entrare anche il 4i del secondo: 2 + 4 = 6."),
            tr("The imaginary parts are right, 2 + 4 = 6, and the real part is still the first number’s 3. The 1 from the second number has to go in as well: 3 + 1 = 4.", "Le parti immaginarie sono giuste, 2 + 4 = 6, e la parte reale è ancora il 3 del primo numero. Deve entrare anche l'1 del secondo: 3 + 1 = 4."),
          ]}
          hint={tr("Four numbers in front of you and two slots in the answer. Decide which numbers belong in which slot before you add anything at all.", "Quattro numeri davanti a te e due posti nella risposta. Decidi quali numeri vanno in quale posto prima di sommare qualunque cosa.")}
          explanation={<>
            <ExFacts dark={dark} accent={pal.sand} items={[
              {term:"3 + 1 = 4", read:tr("is the real parts gathered, the horizontal coordinate of the sum.", "sono le parti reali raccolte, la coordinata orizzontale della somma."), color:pal.warmT},
              {term:"2 + 4 = 6", read:tr("is the imaginary parts gathered, the vertical coordinate, so the sum is 4+6i.", "sono le parti immaginarie raccolte, la coordinata verticale, quindi la somma è 4+6i."), color:pal.sageT},
            ]}/>
            <ExNote dark={dark} accent={pal.sand} label={tr("Where you have met this before", "Dove l'hai già incontrata")}>{tr(<>
              In the plane this is tip-to-tail, exactly like adding force vectors in physics.
            </>, <>Nel piano è punta e coda, esattamente come sommare vettori forza in fisica.</>)}</ExNote>
          </>}
          takeaway={<>{tr(<>Under addition a complex number behaves as two independent numbers travelling together. All the interesting behaviour is in multiplication.</>, <>Con la somma un numero complesso si comporta come due numeri indipendenti che viaggiano insieme. Tutto il comportamento interessante sta nella moltiplicazione.</>)}</>}
          onDone={()=>setAns(0)}
          onAnswer={v=>{if(v){pi.clearWrong()}else{pi.bumpWrong(tr("3+8i uses three of the four numbers in front of you and multiplies two of them. Count what your answer did with each of the four.", "3+8i usa tre dei quattro numeri che hai davanti e ne moltiplica due. Conta che cosa ha fatto la tua risposta con ciascuno dei quattro."))}}}
    />
      </motion.div>
    )}

    {ok&&(
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
        <LevelBadge dark={dark} label={tr("a+bi = point (a horizontal, b vertical)", "a+bi = punto (a orizzontale, b verticale)")}/>
        <Next dark={dark} onClick={next} label={tr("Where the product lands →", "Dove arriva il prodotto →")}/>
      </motion.div>
    )}
  </>
}

// ── CxSlide4: multiplication, derive the rule ─────────────────────────────────
// Shows the algebra, then the graph as visual confirmation.
const CxOpBox = ({ revealed, op, dark, col }) => (
  // THE READOUT SHOWED TWO INPUTS, AN ANSWER, AND A COMMA.
  // Simone: "non è chiaro il grafico né le cose che spiega". He is right
  // about the panel. It printed 4.5 with "r₁ = 3, r₂ = 1.5" under it, and a
  // comma says nothing: a reader cannot tell whether the two numbers were
  // added, multiplied or anything else, so the one relation the whole
  // playground exists to expose was invisible rather than hidden.
  // Hidden is what it should be, because the question underneath asks the
  // reader to name it. So the operator is a BLANK: a boxed question mark
  // sitting where the sign goes. The structure is then obvious at a glance,
  // two things in and one out, and the only thing withheld is the one thing
  // being asked. Once the question is answered the box fills in with × and
  // +, so the panel finishes the sentence it started.
  <span style={{display:"inline-flex",alignItems:"center",justifyContent:"center",
    minWidth:"1.55em",height:"1.55em",margin:"0 0.3em",borderRadius:6,
    border:`1.5px ${revealed?"solid":"dashed"} ${col}`,
    background:revealed ? (dark?`${col}2a`:`${col}18`) : "transparent",
    fontFamily:"'DM Mono',monospace",fontWeight:800,lineHeight:1,
    color:TXT(col, dark)}}>{revealed ? op : "?"}</span>
)

function CxSlide4({next, dark}) {
  const pal = P(dark)
  // NOT 2 at 30° and 2 at 45°. Fifteen degrees apart at the same radius put
  // z₁ and z₂ about fourteen pixels from each other with their labels on top
  // of one another, and their product, r = 4 at 75°, hard against the top of
  // the frame with its label clipped. A reader opening the slide saw one
  // smudge where the slide needs three distinct dots.
  const [r1, setR1] = useState(2)
  const [th1, setTh1] = useState(20)
  const [r2, setR2] = useState(1.5)
  const [th2, setTh2] = useState(70)
  const [phase, setPhase] = useState(0)
  const [dragging, setDragging] = useState(null) // 'z1' | 'z2' | null
  const [dragged, setDragged] = useState(false)
  // Set by the prediction below, which stands between finding the rule with
  // the hands and being told its name.
  const [named, setNamed] = useState(false)
  const pi = useCoachCompanion({ dark, wrongThreshold: 1 })
  const svgRef = useRef(null)

  const toRad = d => d*Math.PI/180
  // H WAS 240 AND THE PRODUCT WENT THROUGH THE CEILING. With the origin at
  // the middle of a 240-high box the furthest in-bounds product sits 120
  // above it, which is y = 0, so at any angle near 90° the sand dot was
  // drawn half outside the viewBox and its name landed on the Im label.
  // 256 gives the top 8px of air the dot and its 3px rim need, and the
  // bottom half never needed more than the 96 the four units take.
  const W=280, H=256, cx=W/2, cy=H/2, sc=24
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
    <CoachTakeover {...pi.takeoverProps}/>
    <SlideIntro dark={dark} beats={[
      { mood:"exploring", eyebrow:"Coach Pi",
        text:tr("The dashed product dot isn’t moving randomly. Find the pattern.", "Il punto tratteggiato del prodotto non si muove a caso. Trova lo schema.") },
    ]}/>
    <motion.div initial={{opacity:0,y:-10}} animate={{opacity:1,y:0}} transition={{duration:0.4}}>
      <SlideEyebrow dark={dark} color={pal.sage}>{tr(<>Multiplication</>, <>Moltiplicazione</>)}</SlideEyebrow>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"2rem",fontWeight:800,letterSpacing:"-0.015em",
        color:pal.ink,lineHeight:1.28,marginBottom:"0.5rem"}}>{tr(<>
        Where does the product land?
      </>, <>Dove arriva il prodotto?</>)}</div>
      {/* Four lines naming which dots to drag, where they are and what to
          watch is stage direction. The question survives at size; the
          instruction is a pill, and the dots already carry grab cursors. */}
      {/* The headline used to be "Multiply two complex numbers with your
          hands", which names the input device rather than the idea, and
          the actual question of the slide sat underneath it in smaller
          type. They have swapped places: the question is the headline and
          the dragging is the instruction. */}
      {/* THE THREAD: one quiet line saying where the reader has just come from.
          Every chapter wears the same shape for it, so it reads as a hand-off
          rather than as the first sentence of the lesson. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.24rem,4vw,1.34rem)",
        fontWeight:500,color:pal.ink,lineHeight:1.6,
        marginTop:"0.75rem",marginBottom:"1rem",
        padding:"0.85rem 1rem",borderRadius:14,
        borderLeft:`5px solid ${pal.sand}`,
        background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>{tr(<>
        Adding two of these was the boring operation: the two directions never met. Multiplying
        is where they finally do, and the plane is about to show you the rule.
      </>, <>Sommarne due era l'operazione noiosa: le due direzioni non si incontravano mai. È moltiplicando che finalmente si incontrano, e il piano sta per mostrarti la regola.</>)}</div>
      <div style={{fontSize:"1.4rem",color:pal.ink,lineHeight:1.6,fontWeight:600,
        marginBottom:"0.55rem"}}>{tr(<>
        Drag both numbers and watch what decides the length and the angle of{" "}
        <strong style={{color:pal.sandT}}>z₁·z₂</strong>.
      </>, <>Trascina entrambi i numeri e guarda che cosa decide la lunghezza e l'angolo di <strong style={{color:pal.sandT}}>z₁·z₂</strong>.</>)}</div>
      <div style={{display:"inline-flex",alignItems:"center",gap:"0.5rem",marginBottom:"0.9rem",
        fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
        letterSpacing:"0.08em",textTransform:"uppercase",color:pal.sageT,
        background:dark?`${pal.sage}22`:`${pal.sage}12`,border:`1.5px solid ${pal.sage}`,
        borderRadius:20,padding:"0.36rem 0.95rem"}}>
        <motion.span animate={{rotate:[0,20,-20,0]}}
          transition={{duration:1.6,repeat:Infinity,ease:"easeInOut"}}
          style={{display:"inline-block"}}>✥</motion.span>{tr(<>
        Drag z₁ and z₂
      </>, <>Trascina z₁ e z₂</>)}</div>
      {/* The playground says which dots to drag; this says what the dragging
          settles. It settles the whole slide: the product’s length and angle
          depend on the two inputs in two completely different ways, and the
          two readouts below are what prove it. */}
      {/* The two experiments and what they settle are what teaching this
          playground needs. Choreography such as "keep one hand on a dot" is
          not, for two dots that already carry grab cursors and a pill above
          them. */}
      {/* The sentence used to end "the rule this slide is named after",
          and the slide is named Multiplication: nothing on it is named
          after the separation. What the separation IS answers the heading,
          which is the claim worth making here. */}
      <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.8,marginBottom:"0.9rem"}}>{tr(<>
        Lengthen a vector without turning it, then turn one without lengthening it, watching the{" "}
        <b style={{color:pal.sandT}}>two readouts under the graph</b>. The two effects never mix,
        and that separation is the rule the product obeys.
      </>, <>Allunga un vettore senza girarlo, poi girane uno senza allungarlo, guardando le <b style={{color:pal.sandT}}>due letture sotto il grafico</b>. I due effetti non si mescolano mai, e quella separazione è la regola a cui obbedisce il prodotto.</>)}</div>
    </motion.div>

    {/* Playground: it leads, it does not follow */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.15,duration:0.4}}
      style={{background:dark?"#1a1510":"#faf7f2",
        border:`2px solid ${pal.sage}44`,borderRadius:16,
        boxShadow:dark?`0 6px 24px rgba(0,0,0,0.35)`:`0 6px 20px ${pal.sage}12`,
        padding:"1.1rem",marginBottom:"0.9rem"}}>

      {/* The two rules of multiplying in polar form are a length and an
          angle, and this picture is the proof of both at once. The
          description gives the two inputs and then the product, in that
          order, so the multiplication and the addition are heard as the two
          separate things they are. */}
      <svg role="img" aria-label={tr(`Two arrows from the origin on the complex plane: one of length ${say(r1)} at ${say(th1,0)} degrees, one of length ${say(r2)} at ${say(th2,0)} degrees. Their product is a third arrow, of length ${say(r1*r2)} at ${say(th1+th2,0)} degrees: the lengths multiplied, the angles added.`, `Due frecce dall'origine sul piano complesso: una di lunghezza ${say(r1)} a ${say(th1,0)} gradi, una di lunghezza ${say(r2)} a ${say(th2,0)} gradi. Il loro prodotto è una terza freccia, di lunghezza ${say(r1*r2)} a ${say(th1+th2,0)} gradi: le lunghezze moltiplicate, gli angoli sommati.`)}
        ref={svgRef} viewBox={`0 0 ${W} ${H}`} width="100%"
        style={{display:"block",maxWidth:320,margin:"0 auto 0.4rem"}}>
        <Axes ox={cx} oy={cy} W={W} H={H} sx={sc} sy={sc} dark={dark} xLabel="Re" yLabel="Im" part="lines"/>
        {th1>0&&<path d={arcPath(cx,cy,22,0,th1)} fill={pal.warm} opacity={0.25}/>}
        {th2>0&&<path d={arcPath(cx,cy,34,0,th2)} fill={pal.sage} opacity={0.25}/>}
        {/* A single SVG arc cannot describe more than a full turn, so past
            360° this wedge draws back to front: θ₁=θ₂=345° is a 690° sweep
            rendered as a 330° one going the wrong way. The wedge is a reading
            aid for "the angles added up to this"; past a full lap the reduced
            angle under the readout says it instead. */}
        {inBounds&&zpth>0&&zpth<=360&&<path d={arcPath(cx,cy,46,0,zpth)} fill={pal.sand} opacity={0.18}/>}
        {/* The three angles used to be written inside their own wedges, at
            radii 28, 40 and 52 along bisectors that for any ordinary pair of
            vectors lie within 20° of each other: at θ₁=30 and θ₂=45 the
            three readings printed on top of one another at the origin, and
            the 4px vectors were drawn over them afterwards. They were also
            saying nothing new. θ₁ and θ₂ are on their own sliders directly
            under this figure, in their own colours, and both appear again in
            the readout below that. What only the picture can say is that the
            third wedge is the first two laid end to end, so that is the one
            reading it keeps, and it keeps it by COLOUR. Every radius tried
            for a number inside that wedge lands on something: the wedge is
            fixed at 46 while the two dots and their z₁ and z₂ labels sit
            wherever r₁ and r₂ put them, and the bisector sweeps the whole
            circle as θ₁+θ₂ runs to 345. The card under the figure already
            prints the sum, and it is sand because this wedge is sand, which
            is the tie the author wrote the figure around. */}
        <line x1={cx} y1={cy} x2={z1x} y2={z1y} stroke={pal.warm} strokeWidth={4}/>
        <circle cx={z1x} cy={z1y} r={14} fill="transparent"
          onPointerDown={e=>{e.stopPropagation();setDragging("z1")}}
          style={{cursor:dragging==="z1"?"grabbing":"grab",touchAction:"none"}}/>
        <circle cx={z1x} cy={z1y} r={8} fill={pal.warm} stroke="#fff" strokeWidth={2.5}
          style={{pointerEvents:"none"}}/>
        {/* Both names used to be pinned up and to the right of their own
            dot, so how far apart they printed depended only on how far apart
            the dots were: at θ₁=30 and θ₂=45 with equal radii they touched.
            Each one now steps off its OWN vector, by a fixed amount, so the
            two angles cannot bring them together.
            BOTH STEP CLOCKWISE, AND z₂ STEPS FURTHER. Sending z₂ the other
            way put it on the side of its own vector that the product lies
            on: the product sits at θ₁+θ₂, so for any small θ₁ the gold
            dashed line runs straight through that label, and 14px from a
            dot drawn with an 8px radius and a 2.5px white rim leaves the
            subscript inside the rim. At the opening values it also landed
            on the imaginary axis, where the tick numbers are painted last
            and over it. Counter-clockwise of z₂ is where everything else on
            this figure is, so the label goes the other way, and 22px clears
            the rim. */}
        <text x={z1x+14*Math.cos(toRad(th1-60))} y={z1y-14*Math.sin(toRad(th1-60))+6} fontSize={18} fontFamily="DM Mono"
          fill={TXT(pal.warm, dark)} fontWeight={700} textAnchor="middle" style={{pointerEvents:"none"}}>z₁</text>
        <line x1={cx} y1={cy} x2={z2x} y2={z2y} stroke={pal.sage} strokeWidth={4}/>
        <circle cx={z2x} cy={z2y} r={14} fill="transparent"
          onPointerDown={e=>{e.stopPropagation();setDragging("z2")}}
          style={{cursor:dragging==="z2"?"grabbing":"grab",touchAction:"none"}}/>
        <circle cx={z2x} cy={z2y} r={8} fill={pal.sage} stroke="#fff" strokeWidth={2.5}
          style={{pointerEvents:"none"}}/>
        <text x={z2x+22*Math.cos(toRad(th2-60))} y={z2y-22*Math.sin(toRad(th2-60))+6} fontSize={18} fontFamily="DM Mono"
          fill={TXT(pal.sage, dark)} fontWeight={700} textAnchor="middle" style={{pointerEvents:"none"}}>z₂</text>
        {inBounds&&<>
          <line x1={cx} y1={cy} x2={zpx} y2={zpy}
            stroke={pal.sand} strokeWidth={4.5} strokeDasharray="7,4"/>
          <circle cx={zpx} cy={zpy} r={10} fill={pal.sand} stroke="#fff" strokeWidth={3}/>
          {/* Above the dot by default, below it when the dot is within a
              line's height of the top edge. The product is the one marker on
              this figure whose position the reader does not control
              directly, so it is the one whose label cannot be parked at a
              fixed offset and left there. */}
          <text x={zpx + (zpx > W-56 ? -15 : 15)} y={zpy < 34 ? zpy+26 : zpy-9}
            fontSize={18} fontFamily="DM Mono"
            textAnchor={zpx > W-56 ? "end" : "start"}
            fill={TXT(pal.sand, dark)} fontWeight={700}>z₁z₂</text>
        </>}
        {!inBounds&&<text x={cx} y={H-10} fontSize={14} fontWeight="bold" fontFamily="DM Mono"
          fill={pal.ink2} textAnchor="middle">{tr(<>reduce r₁ or r₂</>, <>riduci r₁ o r₂</>)}</text>}
        {/* The numbers go on last: an SVG has no z-index, so drawn
            where the axes are they end up under the curve. */}
        <Axes ox={cx} oy={cy} W={W} H={H} sx={sc} sy={sc} dark={dark} xLabel="Re" yLabel="Im" bg={dark?"#1a1510":"#faf7f2"} part="labels"/>
      </svg>
      <div style={{textAlign:"center",fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
        fontWeight:700,color:pal.ink2,marginBottom:"0.8rem"}}>
        {dragged ? tr("or fine-tune with the sliders:", "o regola meglio con gli slider:") : tr("or use the sliders:", "o usa gli slider:")}
      </div>

      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"0.6rem",marginBottom:"0.9rem"}}>
        {[
          {label:"r₁",val:r1,type:"r1",min:1,max:4,step:1,col:pal.warm},
          {label:"θ₁",val:th1,type:"th1",min:0,max:345,step:15,col:pal.warm,unit:"°"},
          {label:"r₂",val:r2,type:"r2",min:1,max:4,step:1,col:pal.sage},
          {label:"θ₂",val:th2,type:"th2",min:0,max:345,step:15,col:pal.sage,unit:"°"},
        ].map(({label,val,type:t,min,max,step=1,col,unit=""})=>(
          <div key={label}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
              color:TXT(col, dark),fontWeight:800,marginBottom:"0.25rem"}}>
              {label} = <motion.strong key={val} initial={{scale:1.35,opacity:0.6}} animate={{scale:1,opacity:1}} transition={{duration:0.18}} style={{display:"inline-block",fontSize:"1.4rem"}}>{val}{unit}</motion.strong>
            </div>
            <DragTrack dark={dark} value={val} min={min} max={max} step={step} col={col}
              ariaLabel={label} valueText={`${label} = ${val}${unit}`}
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
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
              color:pal.sandT,fontWeight:800,marginBottom:"0.25rem"}}>{tr(<>
              length of z₁z₂
            </>, <>lunghezza di z₁z₂</>)}</div>
            <motion.div key={zpr} initial={{scale:1.3}} animate={{scale:1}}
              transition={{type:"spring",stiffness:420,damping:17}}
              style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.75rem,7.2vw,2.3rem)",
              color:pal.sandT,fontWeight:800,lineHeight:1.05}}>
              {zpr}
            </motion.div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",
              color:pal.ink2,marginTop:"0.3rem",display:"flex",
              alignItems:"center",flexWrap:"wrap"}}>
              <span style={{color:pal.warmT,fontWeight:800}}>{r1}</span>
              <CxOpBox revealed={named} op="×" dark={dark} col={pal.sand}/>
              <span style={{color:pal.sageT,fontWeight:800}}>{r2}</span>
            </div>
          </div>
          <div style={{padding:"0.8rem 1rem",
            background:dark?`${pal.sand}10`:`${pal.sand}06`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
              color:pal.sandT,fontWeight:800,marginBottom:"0.25rem"}}>{tr(<>
              angle of z₁z₂
            </>, <>angolo di z₁z₂</>)}</div>
            <motion.div key={zpth} initial={{scale:1.3}} animate={{scale:1}}
              transition={{type:"spring",stiffness:420,damping:17}}
              style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.75rem,7.2vw,2.3rem)",
              color:pal.sandT,fontWeight:800,lineHeight:1.05}}>
              {zpth}°
            </motion.div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",
              color:pal.ink2,marginTop:"0.3rem",display:"flex",
              alignItems:"center",flexWrap:"wrap"}}>
              <span style={{color:pal.warmT,fontWeight:800}}>{th1}°</span>
              <CxOpBox revealed={named} op="+" dark={dark} col={pal.sand}/>
              <span style={{color:pal.sageT,fontWeight:800}}>{th2}°</span>
            </div>
            {/* Past a full turn the readout prints things like 690°, and
                nothing else on screen says that 690° and 330° are the same
                place on the circle, which is the one fact the roots slide
                later leans on. */}
            {zpth>=360&&(
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",
                color:pal.sandT,fontWeight:700,marginTop:"0.3rem"}}>{tr(<>
                same point as {zpth-360}°
              </>, <>stesso punto di {zpth-360}°</>)}</div>
            )}
          </div>
        </div>
      </motion.div>
    </motion.div>

    {/* No `!named` guard, for the same reason as CxS0: the answer sets
        `named`, which used to unmount the card and its explanation. */}
    {phase>=1&&(
      <SlideMCQ dark={dark} topic={tr("Call it before it has a name", "Dillo prima che abbia un nome")} flavour="predict"
        coachTip={tr("You watched four numbers go in and two come out. Before you read the options, decide for yourself what each readout did with its own pair.", "Hai visto entrare quattro numeri e uscirne due. Prima di leggere le opzioni, decidi da solo che cosa ha fatto ogni lettura con la propria coppia.")}
        given={[tr("z₁ : length 3 at 20°", "z₁ : lunghezza 3 a 20°"),tr("z₂ : length 4 at 50°", "z₂ : lunghezza 4 a 50°")]}
        prompt={<>{tr(<>Forget the sliders for a moment. What is <b>z₁z₂</b>?</>, <>Dimentica per un momento gli slider. Quanto fa <b>z₁z₂</b>?</>)}</>}
        options={["12 at 70°","7 at 70°","12 at 1000°","12 at 35°"]}
        correct={0}
        wrongNotes={[
          null,
          tr("The angle is right, so you added those correctly. Lengths are not added, they are multiplied: 3 × 4 = 12. A stretch by 3 followed by a stretch by 4 leaves everything 12 times longer, not 7.", "L'angolo è giusto, quindi quelli li hai sommati bene. Le lunghezze non si sommano, si moltiplicano: 3 × 4 = 12. Un allungamento di 3 seguito da uno di 4 lascia tutto 12 volte più lungo, non 7."),
          tr("The length is right. Angles are added, not multiplied: 20 + 50 = 70. Multiplying them would make the answer depend on whether the angle had been written in degrees or in radians, which no fact about the plane can.", "La lunghezza è giusta. Gli angoli si sommano, non si moltiplicano: 20 + 50 = 70. Moltiplicarli farebbe dipendere la risposta dal fatto che l'angolo sia scritto in gradi o in radianti, cosa che nessun fatto del piano può fare."),
          tr("The length is right, and 35 is half of the turn you actually made. Each factor turns the plane by its own angle and you did both, so the turns add: 20° and then 50° is 70° from where you set off.", "La lunghezza è giusta, e 35 è metà della rotazione che hai fatto davvero. Ogni fattore gira il piano del proprio angolo e li hai fatti entrambi, quindi le rotazioni si sommano: 20° e poi 50° fanno 70° da dove eri partito."),
        ]}
        hint={tr("Put the two lengths side by side and ask what the readout did with them. Then do the same with the two angles. The two answers are not the same operation.", "Metti le due lunghezze una accanto all'altra e chiediti che cosa ne ha fatto la lettura. Poi fai lo stesso con i due angoli. Le due risposte non sono la stessa operazione.")}
        explanation={<>
          <ExSteps dark={dark} accent={pal.sand} steps={[
            <>{tr(<>The lengths <strong>multiply</strong>: 3 × 4 = <strong>12</strong>. Doubling either
              arrow doubles the product, which is what the r sliders did to the readout.</>, <>Le lunghezze si <strong>moltiplicano</strong>: 3 × 4 = <strong>12</strong>. Raddoppiare una delle due frecce raddoppia il prodotto, che è quello che gli slider di r hanno fatto alla lettura.</>)}</>,
            <>{tr(<>The angles <strong>add</strong>: 20° + 50° = <strong>70°</strong>. Turning either
              arrow turns the product by the same amount, which is what the θ sliders did.</>, <>Gli angoli si <strong>sommano</strong>: 20° + 50° = <strong>70°</strong>. Girare una delle due frecce gira il prodotto della stessa quantità, che è quello che hanno fatto gli slider di θ.</>)}</>,
            <>{tr(<>So 7 adds the lengths, 1000° multiplies the angles, and 35° averages them. Each one
              is the right operation applied to the wrong half.</>, <>Quindi 7 somma le lunghezze, 1000° moltiplica gli angoli, e 35° ne fa la media. Ognuna è l'operazione giusta applicata alla metà sbagliata.</>)}</>,
          ]}/>
        </>}
        takeaway={<>{tr(<>One multiplication does two completely different things to the two halves of a complex number, and which half gets which is the rule.</>, <>Una sola moltiplicazione fa due cose completamente diverse alle due metà di un numero complesso, e quale metà riceve quale è la regola.</>)}</>}
        onDone={()=>setNamed(true)}
        onAnswer={v=>{if(v){pi.clearWrong();setNamed(true)}else{pi.bumpWrong(tr("Drag r₁ from 2 to 4 and watch the length readout, then drag θ₁ by 10° and watch the angle readout. One of them doubles and the other shifts, and that difference is the answer.", "Trascina r₁ da 2 a 4 e guarda la lettura della lunghezza, poi trascina θ₁ di 10° e guarda la lettura dell'angolo. Una raddoppia e l'altra si sposta, e quella differenza è la risposta."))}}}
      />
    )}

    {/* Payoff: the rule, named only after the hands have found it AND the
        reader has called it on a pair the sliders cannot reach. */}
    {named&&(
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}
        style={{marginBottom:"0.9rem"}}>
        <div style={{borderRadius:12,overflow:"hidden",
          boxShadow:dark?"0 4px 20px rgba(168,137,62,0.2)":"0 4px 16px rgba(168,137,62,0.1)"}}>
          <div style={{background:dark?"#1a1006":"#fff8e8",padding:"0.75rem 1.1rem",
            borderBottom:`2px solid ${pal.sand}33`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",
              color:pal.sandT,fontWeight:800,textTransform:"uppercase",
              letterSpacing:"0.07em",marginBottom:"0.45rem"}}>{tr(<>
              you just found it: here’s the name
            </>, <>l'hai appena trovata: ecco il nome</>)}</div>
            {/* THE RULE IN THE READER'S OWN WORDS, NOT IN A NOTATION THEY
                HAVE NOT MET. This line used to read r₁e^(iθ₁)·r₂e^(iθ₂) =
                r₁r₂·e^(i(θ₁+θ₂)), which is the right fact wearing a symbol
                this chapter cannot introduce: e^(iθ) means cos θ + i sin θ,
                and in the order of the home page a reader arrives at Complex
                Numbers out of Polynomials, with no trigonometry behind them
                at all. The rule is a sentence about lengths and turns, so it
                is written as one. */}
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.3rem,5vw,1.6rem)",
              color:pal.ink,lineHeight:1.55,fontWeight:800,letterSpacing:"-0.015em"}}>{tr(<>
              (length <span style={{color:pal.warmT}}>r₁</span>, turn{" "}
              <span style={{color:pal.warmT}}>θ₁</span>) · (length{" "}
              <span style={{color:pal.sageT}}>r₂</span>, turn{" "}
              <span style={{color:pal.sageT}}>θ₂</span>)
              </>, <>(lunghezza <span style={{color:pal.warmT}}>r₁</span>, rotazione <span style={{color:pal.warmT}}>θ₁</span>) · (lunghezza <span style={{color:pal.sageT}}>r₂</span>, rotazione <span style={{color:pal.sageT}}>θ₂</span>)</>)}<div style={{marginTop:"0.3rem"}}>{tr(<>
                = (length <strong style={{color:pal.sandT}}>r₁r₂</strong>, turn{" "}
                <strong style={{color:pal.sageT}}>θ₁+θ₂</strong>)
              </>, <>= (lunghezza <strong style={{color:pal.sandT}}>r₁r₂</strong>, rotazione <strong style={{color:pal.sageT}}>θ₁+θ₂</strong>)</>)}</div>
            </div>
            <div style={{display:"flex",gap:"0.6rem",marginTop:"0.5rem"}}>
              {tr(<><span style={{padding:"0.25rem 0.7rem",borderRadius:6,
                background:dark?`${pal.sand}30`:`${pal.sand}18`,
                border:`1.5px solid ${pal.sand}`,fontFamily:"'DM Mono',monospace",
                fontSize:"1.12rem",color:pal.sandT,fontWeight:800}}>
                lengths multiply
              </span>
              <span style={{padding:"0.25rem 0.7rem",borderRadius:6,
                background:dark?`${pal.sage}28`:`${pal.sage}15`,
                border:`1.5px solid ${pal.sage}`,fontFamily:"'DM Mono',monospace",
                fontSize:"1.12rem",color:pal.sageT,fontWeight:800}}>
                angles add
              </span></>, <><span style={{padding:"0.25rem 0.7rem",borderRadius:6,
                background:dark?`${pal.sand}30`:`${pal.sand}18`,
                border:`1.5px solid ${pal.sand}`,fontFamily:"'DM Mono',monospace",
                fontSize:"1.12rem",color:pal.sandT,fontWeight:800}}>le lunghezze si moltiplicano</span><span style={{padding:"0.25rem 0.7rem",borderRadius:6,
                background:dark?`${pal.sage}28`:`${pal.sage}15`,
                border:`1.5px solid ${pal.sage}`,fontFamily:"'DM Mono',monospace",
                fontSize:"1.12rem",color:pal.sageT,fontWeight:800}}>gli angoli si sommano</span></>)}
            </div>
          </div>
          {/* THE PROOF WAS WRITTEN IN A LANGUAGE THE READER DOES NOT HAVE.
              It ran on cos θ₁cos θ₂ − sin θ₁sin θ₂ = cos(θ₁+θ₂), and
              Trigonometry is chapter 8 in the Geometry run while this is the
              last chapter of Algebra, so in the order of the home page
              nobody arriving here has met a cosine. Simone's test from round
              116 applies exactly: "se guardando indietro l'utente ha i mezzi
              per comprenderlo oppure non glieli hai ancora forniti".
              Half of the rule can be proved with nothing but the brackets
              this reader has been expanding since chapter 1, so that half is
              proved. The other half is what the plane just showed them, and
              saying where its proof lives is more honest than performing one
              out of symbols they cannot read. Checked by expanding both
              sides: (ac−bd)² + (ad+bc)² = a²c² + b²d² + a²d² + b²c² =
              (a²+b²)(c²+d²). */}
          <div className="kaus-cardx" style={{background:dark?"#160f04":"#fffdf6",
            padding:"0.95rem 1.1rem",fontSize:"1.2rem",color:pal.ink,lineHeight:1.8}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
              letterSpacing:"0.1em",textTransform:"uppercase",color:pal.sandT,
              marginBottom:"0.5rem"}}>{tr(<>Half of this you can prove right now</>, <>Metà di questa la puoi dimostrare adesso</>)}</div>{tr(<>
            Multiply the two out as brackets, the ordinary way, remembering only that i² = −1:
            </>, <>Sviluppa le due parentesi, nel modo normale, ricordando solo che i² = −1:</>)}<div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.2rem,4.6vw,1.45rem)",
              fontWeight:800,color:pal.ink,textAlign:"center",lineHeight:1.5,
              margin:"0.6rem 0"}}>
              (a+bi)(c+di) = (ac−bd) + (ad+bc)i
            </div>{tr(<>
            Now square that answer’s two parts and add them, which is the length squared, and
            square each factor’s length and multiply those together. Both sides come out{" "}
            <b style={{color:pal.sandT}}>(a²+b²)(c²+d²)</b>. So{" "}
            <b style={{color:pal.sandT}}>lengths multiply</b> is not something the picture
            suggested, it is algebra you already had.
            </>, <>Ora eleva al quadrato le due parti di quella risposta e sommale, che è la lunghezza al quadrato, ed eleva al quadrato la lunghezza di ciascun fattore e moltiplicale tra loro. Entrambi i lati vengono <b style={{color:pal.sandT}}>(a²+b²)(c²+d²)</b>. Quindi <b style={{color:pal.sandT}}>le lunghezze si moltiplicano</b> non è qualcosa che suggeriva il disegno, è algebra che avevi già.</>)}<div style={{marginTop:"0.7rem",paddingTop:"0.65rem",
              borderTop:`1.5px dashed ${pal.sand}66`}}>
              {tr(<><b style={{color:pal.sageT}}>Angles add</b> is the half the plane showed you, and
              it stays that way here on purpose. Proving it needs the two formulas that take
              cos and sin of a sum, which belong to{" "}
              <b>Trigonometry</b> and are built there. You are not being asked to take the rule
              on faith: you watched it hold on every pair you dragged, and you have just
              checked the other half by hand.
            </>, <><b style={{color:pal.sageT}}>Gli angoli si sommano</b> è la metà che ti ha mostrato il piano, e qui resta così apposta. Dimostrarlo richiede le due formule che danno cos e sin di una somma, che appartengono alla <b>Trigonometria</b> e lì vengono costruite. Non ti si chiede di prendere la regola sulla fiducia: l'hai vista reggere su ogni coppia che hai trascinato, e hai appena controllato a mano l'altra metà.</>)}</div>
          </div>
        </div>

        {/* THE CONJUGATE WAS MISSING FROM THE WHOLE CHAPTER. The word
            appeared once, in a line of feedback a reader only sees after a
            wrong answer, and the practice pool asks for it twice and asks
            for one division. It belongs here rather than in a definition of
            its own: the rule the slide has just built is that angles add,
            so the one partner whose angle cancels yours is the point
            mirrored under the real axis, and a product that lands on the
            line is the only way back out of the plane. Division is then the
            use, not a second technique. Checked: (a+bi)(a−bi) = a²+b², and
            (4+7i)/(2+i) = (4+7i)(2−i)/5 = (15+10i)/5 = 3+2i. */}
        <div className="kaus-cardx" style={{borderRadius:16,padding:"1.1rem 1.2rem",marginTop:"0.9rem",
          border:`2px solid ${pal.sage}`,background:dark?`${pal.sage}12`:`${pal.sage}08`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
            letterSpacing:"0.09em",textTransform:"uppercase",color:TXT(pal.sageT, dark),
            marginBottom:"0.4rem"}}>{tr(<>
            the one partner that cancels your angle
          </>, <>l'unico compagno che cancella il tuo angolo</>)}</div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
            lineHeight:1.78,marginBottom:"0.55rem"}}>{tr(<>
            Angles add. So if you want a product that lands back on the real line, where the
            angle is zero, you need a partner holding your own angle with the sign flipped:
            the same point mirrored under the real axis. Flip the sign of b and you have it.
            That twin is called the <b style={{color:TXT(pal.sageT, dark)}}>conjugate</b>, written{" "}
            <span style={{fontFamily:"'DM Mono',monospace"}}>z̄</span>.
          </>, <>Gli angoli si sommano. Quindi se vuoi un prodotto che torni sulla retta reale, dove l'angolo è zero, ti serve un compagno con il tuo stesso angolo cambiato di segno: lo stesso punto riflesso sotto l'asse reale. Cambia il segno di b e ce l'hai. Quel gemello si chiama <b style={{color:TXT(pal.sageT, dark)}}>coniugato</b>, scritto <span style={{fontFamily:"'DM Mono',monospace"}}>z̄</span>.</>)}</div>
          <div style={{textAlign:"center",fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",
            fontWeight:800,color:TXT(pal.sageT, dark),lineHeight:1.5,margin:"0 0 0.55rem",
            overflowWrap:"anywhere"}}>
            (a+bi)(a−bi) = a² + b²
            <div style={{fontFamily:"'Inter',sans-serif",fontSize:"1.03rem",fontWeight:600,
              color:pal.ink2,marginTop:"0.25rem"}}>{tr(<>the i terms kill each other, and what is left is the length squared</>, <>i termini in i si uccidono a vicenda, e resta la lunghezza al quadrato</>)}</div>
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
            lineHeight:1.78}}>{tr(<>
            Which is what division is for. A fraction with an i downstairs is not wrong, it is
            unreadable: nobody can see where{" "}
            <span style={{fontFamily:"'DM Mono',monospace"}}>(4+7i)/(2+i)</span> sits. Multiply
            top and bottom by the conjugate of the bottom and the bottom turns real:{" "}
            <span style={{fontFamily:"'DM Mono',monospace"}}>(4+7i)(2−i) = 15+10i</span>, over{" "}
            <span style={{fontFamily:"'DM Mono',monospace"}}>2²+1² = 5</span>, so the answer is{" "}
            <b style={{color:TXT(pal.sageT, dark)}}>3+2i</b>, and now you know where it is.
          </>, <>È a questo che serve la divisione. Una frazione con una i al denominatore non è sbagliata, è illeggibile: nessuno vede dove sta <span style={{fontFamily:"'DM Mono',monospace"}}>(4+7i)/(2+i)</span>. Moltiplica numeratore e denominatore per il coniugato del denominatore e il denominatore diventa reale: <span style={{fontFamily:"'DM Mono',monospace"}}>(4+7i)(2−i) = 15+10i</span>, su <span style={{fontFamily:"'DM Mono',monospace"}}>2²+1² = 5</span>, quindi la risposta è <b style={{color:TXT(pal.sageT, dark)}}>3+2i</b>, e ora sai dove sta.</>)}</div>
        </div>

        {/* THE WHOLE EULER SECTION WAS CUT FROM HERE, AND IT IS THE BIGGEST
            THING WRONG WITH THIS CHAPTER THAT NOBODY HAD NAMED.
            It ran: why a rotation is written as a power, e^(iθ) = cos θ +
            i sin θ, then why the base is e rather than 2, taking the series
            e^x = 1 + x + x²/2! + … "you built in Sequences", feeding iθ into
            it, sorting the terms into two piles and landing on i at θ = π/2,
            then two caveats, then e^(iπ) = −1.
            Every step of that is correct and every step of it is unreachable
            here. CHAPTER_ORDER runs Algebra first, so the home page sends a
            reader into Complex Numbers straight out of Polynomials: no
            cosine, no sine, and no exponential series, because Sequences and
            Logarithms are both in the Analysis run that comes after. The
            block also credited the reader with having built that series and
            with having watched a rotation slide that no longer exists.
            Simone: "dai solo tante informazioni a caso che l'utente non
            comprende e non impara o capisce mai".
            Nothing is lost from the project: Trigonometry has its own
            Euler's Formula slide, where cos and sin are a chapter old and
            the formula is the thing that chapter has been building towards.
            What this chapter actually needs from the polar picture, lengths
            multiply and turns add, is stated above in words and half proved
            by hand, and De Moivre and the roots run on exactly that. */}
      </motion.div>
    )}

    {/* The slide used to close on a question asking for the rule it had
        just finished naming, with the sliders untouched. The ask moved to
        where it earns something: between the dragging and the naming. */}
    {named&&(
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
        <LevelBadge dark={dark} label={tr("z₁·z₂: lengths multiply, angles add", "z₁·z₂: le lunghezze si moltiplicano, gli angoli si sommano")}/>
        <Next dark={dark} onClick={next} label={tr("Multiply it by itself, again and again →", "Moltiplicalo per se stesso, più e più volte →")}/>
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
// The same, in Italian.
const CX_LANDINGS_IT = [
  markItalian("Di nuovo in 1+i, otto rotazioni di 45° fanno un giro completo, quindi torna al punto di partenza"),
  markItalian("Sull'asse reale positivo, a 16"),
  markItalian("Sull'asse reale positivo, a circa 11,3"),
  markItalian("Sull'asse reale negativo, a −16"),
]
const CX_CALL_AT = 4        // the run pauses here
const CX_RIGHT_CALL = 1     // index into CX_LANDINGS
// THE RUN OPENS ON z², NOT z¹. At n=1 every readout on the slide printed
// the number the slide starts from: "(1+i)¹", "rⁿ = (√2)ⁿ = 1.41", "n×θ =
// 1×45° = 45°" and an annotation saying it is still just (1+i), which is a
// playground demonstrating nothing on arrival. At n=2 both halves of the
// rule have fired once, the point has turned a quarter turn and doubled its
// length away from where it began, and the annotation for that click is the
// one that names both halves. × z and restart still reach z¹, which is
// where the "starting point" line belongs.
const CX_START_POWER = 2

function CxSlide5({next, dark}) {
  const pal = P(dark)
  const [power, setPower] = useState(CX_START_POWER)
  const [ans, setAns] = useState(null)
  const [call, setCall] = useState(null)        // the landing named
  // Dealt once per mount, like every option list in the app. CX_LANDINGS is a
  // module constant and CX_RIGHT_CALL indexes into it, so the deal moves the
  // position on screen only: `o` stays the index in CX_LANDINGS, which is what
  // `call` holds and what the verdict below reads, and `p` is where the option
  // landed and carries its letter and hue.
  const deal = useState(()=>{const idx=tr(CX_LANDINGS, CX_LANDINGS_IT).map((_,i)=>i);for(let i=idx.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[idx[i],idx[j]]=[idx[j],idx[i]]};return idx})[0]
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
    tr(`z¹: still just (1+i), with r=${r.toFixed(2)} and θ=45°. The starting point.`, `z¹: ancora solo (1+i), con r=${r.toFixed(2).replace(".", ",")} e θ=45°. Il punto di partenza.`),
    // The rounded length times itself does not give the rounded product:
    // this line used to print "1.41×1.41=2.00", and 1.41² is 1.9881. The
    // card above the figure already names r as (√2)ⁿ, so the exact form is
    // both shorter and true.
    tr(`z²: multiply z by itself. Lengths multiply (√2 × √2 = 2), angles add (45° + 45° = 90°).`, `z²: moltiplica z per se stesso. Le lunghezze si moltiplicano (√2 × √2 = 2), gli angoli si sommano (45° + 45° = 90°).`),
    // These lines say what the picture is showing at that click and no more.
    // Forecasting the finish gives away the call the learner is about to
    // make: "halfway around the spiral" hands over that there is a loop and
    // how long it is, and saying outright that one more click closes it
    // hands over the answer.
    tr(`z³: multiply again. r=${rn.toFixed(2)}, θ=${thn}°.`, `z³: moltiplica ancora. r=${rn.toFixed(2).replace(".", ",")}, θ=${thn}°.`),
    tr(`z⁴: r=${rn.toFixed(2)}, θ=${thn}°, which has swung the point onto the negative real axis.`, `z⁴: r=${rn.toFixed(2).replace(".", ",")}, θ=${thn}°, che ha fatto girare il punto sull'asse reale negativo.`),
    `z⁵: r=${rn.toFixed(2)}, θ=${thn}°.`,
    `z⁶: r=${rn.toFixed(2)}, θ=${thn}°.`,
    `z⁷: r=${rn.toFixed(2)}, θ=${thn}°.`,
    // Templating thn into a sentence that also states 360° prints
    // "θ=360° = 360°".
    tr(`z⁸: r=${rn.toFixed(2)}, θ=${thn}°, one whole turn: back on the real axis at exactly 16.`, `z⁸: r=${rn.toFixed(2).replace(".", ",")}, θ=${thn}°, un giro intero: di nuovo sull'asse reale esattamente a 16.`),
  ]

  useEffect(()=>{
    if(power===CX_START_POWER) return piPresence("exploring",7000)
    return ()=>piSilence()
  },[power])


  // Pi watched this question in silence before. A miss now brings a real
  // hand on the first attempt, because a second blind guess teaches nothing.
  const pi = useCoachCompanion({ dark, wrongThreshold: 1 })

  return <>
    <CoachTakeover {...pi.takeoverProps}/>
    {/* Pi frames the task and leaves the conclusion to be earned. Opening on
        "every click is the same multiplication rule, applied to itself" is
        word for word the line the payoff card lands on at the end of the
        run, delivered before the run has started. */}
    <SlideIntro dark={dark} beats={[
      { mood:"challenge", eyebrow:"Coach Pi",
        text:tr("Eight multiplications, and halfway through you will be asked to call the finish.", "Otto moltiplicazioni, e a metà strada ti verrà chiesto di dire dove finisce.") },
    ]}/>
    <motion.div initial={{opacity:0,y:-10}} animate={{opacity:1,y:0}} transition={{duration:0.4}}>
      <SlideEyebrow dark={dark} color={pal.warm}>{tr(<>De Moivre’s Theorem</>, <>La formula di De Moivre</>)}</SlideEyebrow>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"2rem",fontWeight:800,letterSpacing:"-0.015em",
        color:pal.ink,lineHeight:1.28,marginBottom:"0.5rem"}}>{tr(<>
        Multiply a number by itself.<br/>
        <span style={{color:TXT(pal.warm, dark)}}>Again. And again.</span></>, <>Moltiplica un numero per se stesso.<br/><span style={{color:TXT(pal.warm, dark)}}>Ancora. E ancora.</span></>)}
      </div>
      {/* "Press × z up to 8 times and watch where the point ends up" is a
          description of a button labelled × z. The recap of the rule stays;
          the instruction becomes a pill. */}
      <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75,marginBottom:"0.6rem"}}>{tr(<>
        You already know multiplying <strong style={{color:pal.sandT}}>multiplies lengths</strong>{" "}
        and <strong style={{color:pal.sageT}}>adds angles</strong>. Start at z = 1+i.
      </>, <>Sai già che moltiplicare <strong style={{color:pal.sandT}}>moltiplica le lunghezze</strong> e <strong style={{color:pal.sageT}}>somma gli angoli</strong>. Parti da z = 1+i.</>)}</div>
      <div style={{display:"inline-flex",alignItems:"center",gap:"0.5rem",marginBottom:"0.9rem",
        fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
        letterSpacing:"0.08em",textTransform:"uppercase",color:pal.warmT,
        background:dark?`${pal.warm}22`:`${pal.warm}12`,border:`1.5px solid ${pal.warm}`,
        borderRadius:20,padding:"0.36rem 0.95rem"}}>
        <motion.span animate={{rotate:[0,360]}}
          transition={{duration:2.4,repeat:Infinity,ease:"linear"}}
          style={{display:"inline-block"}}>↻</motion.span>
        <span><KeepI>{tr(<>Press × z</>, <>Premi × z</>)}</KeepI></span>
      </div>
    </motion.div>

    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.15,duration:0.4}}
      style={{background:dark?"#1a1510":"#faf7f2",border:`2px solid ${pal.warm}44`,
        boxShadow:dark?`0 6px 24px rgba(0,0,0,0.35)`:`0 6px 20px ${pal.warm}12`,
        borderRadius:16,padding:"1rem",marginBottom:"0.9rem"}}>

      {/* THE PLOT CAME FIRST, FULL WIDTH. It used to share a wrapping row
          with the readout column, which at 430px left it about 180px wide:
          the opening point sat a few pixels from the origin and three
          painted readout cards carried the same visual weight as the
          picture the slide exists for. */}
      <div style={{display:"flex",gap:"0.8rem",alignItems:"flex-start",flexWrap:"wrap",marginBottom:"0.9rem"}}>
        {/* The panel beside this frame prints the current length and angle.
            The frame holds what no readout can: every power so far left on
            the plane as a faint dot, which is a spiral winding outward, and
            the fact that each new press lands a fixed turn further round and
            a fixed factor further out. The count of dots is the power, so
            the label gives it rather than describing a generic spiral. */}
        <svg role="img" aria-label={tr(`The complex plane with the real axis across and the imaginary axis up. ${power===1?"One point is marked":`${power} points are marked, each one a step further round and further out than the last, winding outward as a spiral`}, and a line is drawn from the origin to ${power===1?"it":"the newest of them"}, now ${say(rn)} long and ${say(thn,0)} degrees round from the real axis.`, `Il piano complesso con l'asse reale orizzontale e l'asse immaginario verticale. ${power===1?"È segnato un punto":`Sono segnati ${power} punti, ognuno un passo più in là e più lontano del precedente, che si avvolgono verso l'esterno a spirale`}, e un segmento va dall'origine fino a ${power===1?"lui":"il più recente"}, ora lungo ${say(rn)} e girato di ${say(thn,0)} gradi dall'asse reale.`)}
          viewBox={`0 0 ${W} ${H}`} width="100%" style={{flex:"1 1 300px",minWidth:"min(100%, 260px)"}}>
          <Axes ox={cx} oy={cy} W={W} H={H} sx={sc} sy={sc} dark={dark} xLabel="Re" yLabel="Im" part="lines"/>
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
          {/* The numbers go on last: an SVG has no z-index, so drawn
              where the axes are they end up under the curve. */}
          <Axes ox={cx} oy={cy} W={W} H={H} sx={sc} sy={sc} dark={dark} xLabel="Re" yLabel="Im" bg={dark?"#1a1510":"#faf7f2"} part="labels"/>
        </svg>

        <div style={{flex:"1 1 100px",display:"flex",flexDirection:"column",gap:"0.5rem"}}>
          <motion.div key={power} initial={{scale:1.25}} animate={{scale:1}}
            transition={{type:"spring",stiffness:420,damping:17}}
            style={{fontFamily:"'Fraunces',serif",fontSize:"2rem",fontWeight:800,
              color:pal.ink,lineHeight:1.2,letterSpacing:"-0.02em"}}>
            (1+i)<sup style={{fontSize:"0.62em"}}>{power}</sup>
          </motion.div>
          {[
            {label:"rⁿ = (√2)ⁿ",val:`= ${rn.toFixed(2)}`,col:pal.sand},
            {label:"n×θ = "+power+"×45°",val:`= ${thn}°`,col:pal.sage},
            power===8
              ?{label:tr("result", "risultato"),val:"= 16 ✓",col:pal.warm}
              :/* Two cards on the same screen printed the same length to different
                 precision: "rⁿ = (√2)ⁿ = 1.41" above and "polar form 1.4 at
                 45°" below, which reads as two slightly different numbers
                 rather than one number said twice. */
               {label:tr("polar form", "forma polare"),val:tr(`${rn.toFixed(2)} at ${thn}°`, `${rn.toFixed(2).replace(".", ",")} a ${thn}°`),col:pal.warm},
          ].map(({label,val,col})=>(
            <div key={label} style={{background:dark?`${col}18`:`${col}0a`,
              border:`1.5px solid ${col}44`,borderRadius:12,padding:"0.45rem 0.7rem"}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700,color:TXT(col, dark),marginBottom:"0.15rem"}}>{label}</div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",color:TXT(col, dark),fontWeight:800}}>{val}</div>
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
        style={{padding:"0.6rem 0.85rem",borderRadius:12,minHeight:44,marginBottom:"0.8rem",
          background:dark?`${pal.warm}18`:`${pal.warm}0d`,border:`1.5px solid ${pal.warm}55`,
          fontSize:"1.3rem",color:pal.ink,lineHeight:1.65}}>
        {annotations[power]}
      </motion.div>

      <div style={{display:"flex",alignItems:"center",gap:"0.8rem",flexWrap:"wrap"}}>
        {/* The run is withheld at z⁴ until the call below has been locked
            in. A learner who could keep pressing would never have to be wrong
            about anything, which is the whole reason the pause is here.
            `setFinished` is set from the computed next value, not from inside
            the updater. */}
        {power<8?(atCall?(
          <div style={{padding:"0.6rem 0.95rem",borderRadius:12,
            background:dark?`${pal.sand}1c`:`${pal.sand}10`,
            border:`2px dashed ${pal.sand}`,fontFamily:"'DM Mono',monospace",
            fontSize:"1.03rem",fontWeight:800,letterSpacing:"0.04em",color:pal.sandT}}>{tr(<>
            ↓ your call first
          </>, <>↓ prima la tua scelta</>)}</div>
        ):(
          <motion.button whileHover={{y:-2}} whileTap={{scale:0.94}}
            onClick={()=>{const np=Math.min(8,power+1);setPower(np);if(np===8)setFinished(true)}}
            style={{padding:"0.75rem 1.3rem",background:pal.warmF,border:"none",
              borderRadius:12,color:"#fff",fontSize:"1.3rem",fontWeight:700,
              cursor:"pointer",boxShadow:`0 4px 16px ${pal.warm}44`,letterSpacing:"0.02em"}}>{tr(<>
            × z again
          </>, <>× z ancora</>)}</motion.button>
        )):(
          <div style={{padding:"0.6rem 0.9rem",borderRadius:12,
            background:dark?"rgba(45,90,78,0.18)":"rgba(45,90,78,0.1)",
            border:`2px solid ${pal.sage}`,fontSize:"1.12rem",color:pal.sageT,fontWeight:700}}>
            {/* This counts the clicks and says nothing about where they
                went. A third statement of the arrival, after the θ chip and
                the annotation, would be a fourth one ahead of the verdict
                below. */}{tr(<>
            8 × z · run complete
          </>, <>8 × z · giro completo</>)}</div>
        )}
        {/* Kept in place rather than conditional on power>1: pressing it
            sent power back to 1 and the control removed itself, which took
            its own height out of the page under the reader’s finger. */}
        <motion.button whileHover={power>1?{y:-1}:{}} whileTap={power>1?{scale:0.95}:{}}
          disabled={power<=1} onClick={()=>setPower(1)}
          style={{minHeight:44,background:"none",border:`1.5px solid ${pal.bdr}`,borderRadius:9,
            padding:"0.5rem 0.95rem",color:pal.ink2,fontSize:"1.12rem",fontWeight:700,
            opacity:power>1?1:0.4,cursor:power>1?"pointer":"default",
            fontFamily:"'DM Mono',monospace"}}>{tr(<>
          ↺ restart
        </>, <>↺ ricomincia</>)}</motion.button>
      </div>
    </motion.div>

    {/* THE CALL. Built in the module’s own arena idiom (ChallengeBanner,
        AskBlock, HintButton, OPT_HUES) rather than through SlideMCQ, because
        SlideMCQ answers the instant a pick is made and that is precisely what
        must not happen here: the remaining four clicks, not a green border,
        tell the learner whether the call was good. Nothing here is coloured
        right or wrong until the run has been made. */}
    {power>=CX_CALL_AT&&!locked&&(
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} style={{marginBottom:"0.9rem"}}>
        <div className="kaus-challenge" style={{position:"relative",overflow:"hidden",borderRadius:20,
          border:`2px solid ${pal.sand}4d`,padding:"1.25rem clamp(0.8rem, 3.6vw, 1.35rem) 1.35rem",
          background:dark?`linear-gradient(150deg, ${pal.sand}16, rgba(0,0,0,0.18) 62%)`
            :`linear-gradient(150deg, ${pal.sand}0f, rgba(255,255,255,0.7) 62%)`,
          boxShadow:dark?`0 10px 34px ${pal.sand}22`:`0 10px 30px ${pal.sand}1a`}}>
          <div aria-hidden="true" style={{position:"absolute",top:-70,right:-60,width:200,height:200,
            borderRadius:"50%",background:pal.sand,opacity:dark?0.14:0.09,filter:"blur(60px)",
            pointerEvents:"none"}}/>
          {/* Same shape as every other question in the app now: Pi small
              to the left reading the ask, the ask itself, the options, and
              the hint underneath them. The banner, the topic pill, the
              eyebrow and the "Name one of 4" rule were four pieces of
              furniture between the plot and the answers. */}
          <div style={{position:"relative",marginBottom:"1rem",display:"flex",
            gap:"0.6rem",alignItems:"flex-start"}}>
            <span style={{flexShrink:0,marginTop:"0.1rem"}}>
              <Coach mood="challenge" size={38} showBubble={false} autoSpeak speakOnVisible dark={dark}
                message={tr("Four lengths and four angles are on the plot. Four more times z to go. Say now where z to the eighth ends up, the run itself will answer you.", "Sul grafico ci sono quattro lunghezze e quattro angoli. Mancano altre quattro moltiplicazioni per z. Di' adesso dove finisce z all'ottava, ti risponderà il giro stesso.")}/>
            </span>
            <div style={{flex:1,minWidth:0,fontFamily:"'Fraunces',serif",
              fontSize:"clamp(1.42rem,3.2vw,1.8rem)",fontWeight:800,color:pal.ink,
              lineHeight:1.32,letterSpacing:"-0.012em",overflowWrap:"anywhere",
              paddingLeft:"0.8rem",borderLeft:`4px solid ${pal.sand}`}}>{tr(<>
              Four lengths and four angles are on the plot. Four more{" "}
              <strong>× z</strong> to go. Say now where <strong>z⁸</strong> ends up, the run
              itself will answer you.
            </>, <>Sul grafico ci sono quattro lunghezze e quattro angoli. Mancano altri quattro <strong>× z</strong>. Di' adesso dove finisce <strong>z⁸</strong>, ti risponderà il giro stesso.</>)}</div>
          </div>
          {/* A JSX comment inside the map’s argument list breaks the build,
              so this one lives above it. The letter chip is tinted in the
              option’s own hue and never in sage or red: there is no correct
              answer on screen yet to colour. */}
          <div style={{position:"relative",display:"grid",gap:"0.65rem",
            gridTemplateColumns:"repeat(auto-fit,minmax(min(255px, 100%), 1fr))"}}>
            {deal.map((o,i)=>{
              const opt=tr(CX_LANDINGS, CX_LANDINGS_IT)[o]
              const hue=OPT_HUES(dark)[i%4]
          const hueT=OPT_HUES_T(dark)[i%4]
              const chosen=call===o
              return <motion.button key={o}
                initial={{opacity:0,y:14,scale:0.97}}
                animate={{opacity:1,y:0,scale:1}}
                transition={{delay:0.06+i*0.07,type:"spring",stiffness:290,damping:22}}
                whileHover={{y:-3,scale:1.02,boxShadow:`0 10px 24px ${hue}3d`}}
                whileTap={{scale:0.975}}
                onClick={()=>setCall(o)}
                style={{padding:"0.95rem clamp(0.62rem, 2.9vw, 1.05rem)",borderRadius:16,textAlign:"left",
                  border:`2px solid ${chosen?hue:`${hue}55`}`,
                  background:chosen?(dark?`${hue}2a`:`${hue}14`):(dark?"rgba(255,255,255,0.03)":"#fff"),
                  color:TXT(chosen?hue:pal.ink, dark),fontWeight:chosen?800:600,
                  fontSize:"1.3rem",fontFamily:"'Fraunces',serif",cursor:"pointer",
                  display:"flex",alignItems:"center",gap:"clamp(0.5rem, 2vw, 0.8rem)",width:"100%",lineHeight:1.4,
                  boxShadow:chosen?`0 6px 20px ${hue}33`:"none"}}>
                <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",width:36,height:36,
                  flexShrink:0,fontWeight:800,display:"flex",alignItems:"center",justifyContent:"center",
                  borderRadius:12,background:chosen?hue:`${hue}1f`,border:`1.5px solid ${hue}`,
                  color:chosen?"#fff":hueT}}>
                  {String.fromCharCode(65+i)}
                </span>
                <span style={{minWidth:0}}>{opt}</span>
              </motion.button>
            })}
          </div>
          <div style={{position:"relative",marginTop:"0.85rem"}}>
            <HintButton dark={dark} accent={pal.sand}
              hint={tr("The lengths and the angles are doing two different things, and neither list can tell you what the other is up to. You have four of each already: continue both lists four steps further, separately, and only then read the options.", "Le lunghezze e gli angoli stanno facendo due cose diverse, e nessuna delle due liste può dirti che cosa sta combinando l'altra. Ne hai già quattro di ciascuna: continua entrambe le liste per altri quattro passi, separatamente, e solo dopo leggi le opzioni.")}/>
          </div>
          <motion.button whileHover={call===null?{}:{y:-2}} whileTap={call===null?{}:{scale:0.95}}
            onClick={()=>{if(call!==null)setLocked(true)}}
            style={{position:"relative",marginTop:"1rem",padding:"0.8rem 1.6rem",borderRadius:12,
              border:"none",background:call===null?(dark?"#2a2620":"#e6dfd4"):pal.warmF,
              color:TXT(call===null?pal.ink2:"#fff", dark),fontFamily:"'DM Mono',monospace",
              fontSize:"1.12rem",fontWeight:800,letterSpacing:"0.06em",
              cursor:call===null?"default":"pointer",
              boxShadow:call===null?"none":`0 6px 20px ${pal.warm}44`}}>{tr(<>
            Lock it in
          </>, <>Blocca</>)}</motion.button>
        </div>
      </motion.div>
    )}

    {/* The call, still on screen while the run that settles it plays out. */}
    {locked&&!finished&&(
      <motion.div initial={{opacity:0,y:-4}} animate={{opacity:1,y:0}}
        style={{display:"flex",alignItems:"center",gap:"0.7rem",flexWrap:"wrap",
          marginBottom:"0.9rem",padding:"0.7rem 1rem",borderRadius:12,
          border:`2px dashed ${pal.sand}`,background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>
        <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
          letterSpacing:"0.13em",textTransform:"uppercase",color:pal.sandT,flexShrink:0}}>
          {tr("Your call", "La tua scelta")}
        </span>
        <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
          fontWeight:700,lineHeight:1.4,minWidth:0}}>{tr(CX_LANDINGS, CX_LANDINGS_IT)[call]}</span>
        <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",color:pal.ink2,
          fontWeight:700,marginLeft:"auto",flexShrink:0}}>
          {tr(<>{8-power} × z to go</>, <>mancano {8-power} × z</>)}
        </span>
      </motion.div>
    )}

    {/* The verdict, delivered by the arrival and not by the pick. */}
    {finished&&(
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}
        className="kaus-ansx kaus-cardx" style={{marginBottom:"0.9rem",padding:"1.05rem 1.2rem",borderRadius:12,
          background:calledRight?(dark?"rgba(45,90,78,0.15)":"rgba(45,90,78,0.11)")
            :(dark?"rgba(163,45,45,0.15)":"rgba(163,45,45,0.11)"),
          border:`2px solid ${calledRight?"#2D5A4E":"#A32D2D"}`,
          boxShadow:calledRight?"0 6px 22px rgba(45,90,78,0.18)":"0 6px 22px rgba(163,45,45,0.15)"}}>
        <div style={{marginBottom:"0.7rem"}}>
          <Coach mood={calledRight?"correct":"wrong"} size={36} showBubble autoSpeak dark={dark}
            message={calledRight
              ? tr("You called it before the run did, which is the only way to know you had the rule and not the answer.", "L'hai detto prima del giro, che è l'unico modo per sapere che avevi la regola e non la risposta.")
              : tr(`You called "${tr(CX_LANDINGS, CX_LANDINGS_IT)[call]}". The run landed at 16 on the positive real axis: see which half of your call came home and which did not.`, `Hai detto "${tr(CX_LANDINGS, CX_LANDINGS_IT)[call]}". Il giro è arrivato a 16 sull'asse reale positivo: guarda quale metà della tua scelta è tornata a casa e quale no.`)}/>
        </div>
        <ExplainPanel dark={dark} col={calledRight?pal.sage:"#A32D2D"}
          takeaway={<>{tr(<>A full turn brings the direction home and nothing else. Angles are periodic, lengths are not, and that single mismatch is why a power of z spirals instead of circling.</>, <>Un giro completo riporta a casa la direzione e nient'altro. Gli angoli sono periodici, le lunghezze no, e quella sola differenza è il motivo per cui una potenza di z va a spirale invece di girare in tondo.</>)}</>}>
          <ExSteps dark={dark} accent={pal.warm} steps={[
            <>{tr(<>Eight steps up from 1 added 45° eight times, so the heading is <strong>360°</strong>: a whole lap, measured from the real axis. That points the way <strong>1</strong> does, not the way z did, which is one 45° step further round. The angle really does come home, to where the measuring started.</>, <>Otto passi a partire da 1 hanno sommato 45° otto volte, quindi la direzione è <strong>360°</strong>: un giro intero, misurato dall'asse reale. Punta come <strong>1</strong>, non come z, che è un passo di 45° più in là. L'angolo torna davvero a casa, a dove è cominciata la misura.</>)}</>,
            <>{tr(<>The same eight steps multiplied the length by √2 eight times, and multiplying by something bigger than 1 never undoes itself: <strong>(√2)⁸ = 2⁴</strong>.</>, <>Gli stessi otto passi hanno moltiplicato la lunghezza per √2 otto volte, e moltiplicare per qualcosa più grande di 1 non si disfa mai da solo: <strong>(√2)⁸ = 2⁴</strong>.</>)}</>,
            <>{tr(<>So the direction came home and the size could not, and there was never a step at which both could have been true at once.</>, <>Quindi la direzione è tornata a casa e la grandezza non poteva, e non c'è mai stato un passo in cui entrambe le cose potessero essere vere insieme.</>)}</>,
          ]}/>
          <ExNote dark={dark} accent={pal.sage} label={tr("What the call was really about", "Di che cosa parlava davvero la scelta")}>{tr(<>
            Had z started one unit from the origin instead of √2, those eight steps would have walked the unit circle exactly once and finished on 1, and a ninth would have landed back on z itself. Every spiral on this slide is the work of <strong>r ≠ 1</strong> alone.
          </>, <>Se z fosse partito a un'unità dall'origine invece che a √2, quegli otto passi avrebbero percorso la circonferenza unitaria esattamente una volta e sarebbero finiti su 1, e un nono sarebbe tornato su z stesso. Ogni spirale di questa slide è opera del solo <strong>r ≠ 1</strong>.</>)}</ExNote>
        </ExplainPanel>
      </motion.div>
    )}

    {/* Payoff: the name for what the clicking just proved */}
    {finished&&(
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} style={{marginBottom:"0.9rem"}}>
        <div style={{borderRadius:12,overflow:"hidden",border:`1.5px solid ${pal.warm}44`}}>
          <div style={{background:dark?"#1e1608":"#faf8f2",padding:"0.6rem 1rem",
            fontFamily:"'Fraunces',serif",color:pal.ink}}>
            <div style={{color:pal.warmT,fontWeight:800,fontSize:"1.2rem",
              fontFamily:"'DM Mono',monospace",letterSpacing:"0.08em",
              textTransform:"uppercase",marginBottom:"0.4rem"}}>{tr(<>De Moivre’s theorem</>, <>La formula di De Moivre</>)}</div>
            <div style={{fontSize:"clamp(1.68rem,6.9vw,2.15rem)",fontWeight:800,lineHeight:1.3,letterSpacing:"-0.02em"}}>
              (r · e<sup style={{fontSize:"0.62em"}}>iθ</sup>)ⁿ = r<strong style={{color:pal.sandT}}>ⁿ</strong>{" "}
              · e<sup style={{fontSize:"0.62em"}}>i·<strong style={{color:pal.sageT}}>nθ</strong></sup>
            </div>
          </div>
          <div style={{background:dark?"rgba(200,96,42,0.12)":"rgba(200,96,42,0.11)",
            padding:"0.5rem 1rem",borderTop:`1px solid ${pal.warm}33`,
            fontSize:"1.3rem",color:pal.ink,lineHeight:1.7}}>{tr(<>
            Nothing new was proved here. Every click was the multiplication rule applied to itself, n times over.
          </>, <>Qui non si è dimostrato niente di nuovo. Ogni clic era la regola della moltiplicazione applicata a se stessa, n volte.</>)}</div>
        </div>

        {/* De Moivre run BACKWARDS is stated generally here rather than left
            inside the following question’s own explanation, so that question
            still has to be worked out rather than read off. It is also the
            method the module’s opening slide promises, "find every root:
            always exactly as many as the degree". Verified: the solutions of
            zⁿ = R·e^(iφ) are the n numbers with modulus R^(1/n) and arguments
            (φ + 360°k)/n for k = 0 up to n−1, equally spaced by 360°/n. */}
        <div className="kaus-cardx" style={{borderRadius:16,padding:"1.1rem 1.2rem",marginTop:"0.9rem",
          border:`2px solid ${pal.sand}`,background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
            letterSpacing:"0.1em",textTransform:"uppercase",color:pal.sandT,marginBottom:"0.5rem"}}>{tr(<>
            Now run it backwards
          </>, <>Ora falla girare al contrario</>)}</div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:700,
            color:pal.ink,lineHeight:1.4,marginBottom:"0.75rem"}}>{tr(<>
            Powers multiply the angle, so roots{" "}
            <span style={{color:pal.sandT}}>divide it</span>. That is the method.
          </>, <>Le potenze moltiplicano l'angolo, quindi le radici lo <span style={{color:pal.sandT}}>dividono</span>. È questo il metodo.</>)}</div>
          <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(215px, 100%), 1fr))",gap:"0.6rem"}}>
            <div style={{borderRadius:12,padding:"0.85rem 0.95rem",
              border:`2px solid ${pal.warm}`,background:dark?`${pal.warm}12`:`${pal.warm}08`}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:800,
                color:pal.warmT,marginBottom:"0.3rem"}}>{tr(<>the length</>, <>la lunghezza</>)}</div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:800,
                color:pal.warmT,lineHeight:1.25,marginBottom:"0.25rem"}}>r = R<sup style={{fontSize:"0.6em"}}>1/n</sup></div>
              <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.6}}>{tr(<>
The one positive real nth root, and <b style={{color:pal.warmT}}>every</b> solution
                shares it. They all sit on one circle.
              </>, <>L'unica radice n-esima reale positiva, e la condividono <b style={{color:pal.warmT}}>tutte</b> le soluzioni. Stanno tutte su una circonferenza.</>)}</div>
            </div>
            <div style={{borderRadius:12,padding:"0.85rem 0.95rem",
              border:`2px solid ${pal.sage}`,background:dark?`${pal.sage}12`:`${pal.sage}08`}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:800,
                color:pal.sageT,marginBottom:"0.3rem"}}>{tr(<>the angles</>, <>gli angoli</>)}</div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:800,
                color:pal.sageT,lineHeight:1.25,marginBottom:"0.25rem"}}>θ = (φ + 360°k)/n</div>
              <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.6}}>{tr(<>
                Take <b style={{color:pal.sageT}}>k = 0, 1, … n−1</b>. After that the angles
                repeat, which is exactly why there are n roots and never n+1.
              </>, <>Prendi <b style={{color:pal.sageT}}>k = 0, 1, … n−1</b>. Dopo, gli angoli si ripetono, ed è proprio per questo che le radici sono n e mai n+1.</>)}</div>
            </div>
          </div>
          <div style={{marginTop:"0.9rem",fontSize:"1.3rem",color:pal.ink,lineHeight:1.8}}>{tr(<>
            Because consecutive k differ by one full turn before the division, the roots come out{" "}
            <b style={{color:pal.sandT}}>360°/n apart</b>, every time. So for any w other than
            0 the solutions of zⁿ = w are the corners of a{" "}
            <b style={{color:pal.sandT}}>regular n-gon</b>, and you only ever have to find the
            first one. The exception is the one you would expect: zⁿ = 0 has no polygon and no
            circle, just the single root 0 used n times over.
          </>, <>Siccome k consecutivi differiscono di un giro intero prima della divisione, le radici vengono <b style={{color:pal.sandT}}>a 360°/n l'una dall'altra</b>, ogni volta. Quindi per ogni w diverso da 0 le soluzioni di zⁿ = w sono i vertici di un <b style={{color:pal.sandT}}>n-agono regolare</b>, e devi sempre trovare solo la prima. L'eccezione è quella che ti aspetteresti: zⁿ = 0 non ha né poligono né circonferenza, solo l'unica radice 0 usata n volte.</>)}</div>
          <div style={{marginTop:"0.6rem",fontSize:"1.3rem",fontWeight:600,color:pal.ink,lineHeight:1.8}}>{tr(<>
            This is the promise from the opening slide, paid: over the complex numbers <strong style={{color:pal.sageT}}>a
            degree-n equation has exactly n roots</strong>, and here you can see where they are before
            you have solved anything.
          </>, <>È la promessa della prima slide, mantenuta: sui numeri complessi <strong style={{color:pal.sageT}}>un'equazione di grado n ha esattamente n radici</strong>, e qui puoi vedere dove stanno prima di aver risolto qualunque cosa.</>)}</div>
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
            exactly what the explanation’s note has to untangle. */}
        {/* Walking two steps of the method and restating the |z| = 1 the prompt
            itself supplies would be doing the question’s work. */}
        {/* The label said "the three cube roots of 1" over a question about
            z³ = −8, which is a different number with different roots: 1 has
            a root at 0° and −8 does not, and that is exactly the thing this
            question is testing. */}
        <SlideMCQ dark={dark} topic={tr("The three cube roots of −8", "Le tre radici cubiche di −8")} flavour="trap"
          coachTip={tr("Two halves to this, and they are different operations. Do not settle one and assume the other came with it.", "Questa ha due metà, e sono operazioni diverse. Non sistemarne una dando per scontato che l'altra sia venuta con lei.")}
          prompt={<>{tr(<>Now a root of something that is not 1: <strong>z³ = −8</strong>.
            <span style={{display:"block",marginTop:"0.4rem"}}>Where is the first root, going anticlockwise from the positive real axis?</span></>, <>Ora una radice di qualcosa che non è 1: <strong>z³ = −8</strong>.<span style={{display:"block",marginTop:"0.4rem"}}>Dove sta la prima radice, girando in senso antiorario dall'asse reale positivo?</span></>)}</>}
          options={["2 at 60°","8 at 60°","2 at 120°","2 at 0°"]}
          correct={0}
          wrongNotes={[
            null,
            tr("The angle is right. The length is not 8: cubing a root cubes its length too, so what you want is the number whose cube is 8, and 2 × 2 × 2 = 8.", "L'angolo è giusto. La lunghezza non è 8: elevare al cubo una radice eleva al cubo anche la sua lunghezza, quindi quello che vuoi è il numero il cui cubo è 8, e 2 × 2 × 2 = 8."),
            tr("The length is right. 120° is the step BETWEEN the three roots, not where the first one sits. Cubing triples the angle, so the first root sits at a third of −8’s angle: 180 ÷ 3 = 60.", "La lunghezza è giusta. 120° è il passo TRA le tre radici, non dove sta la prima. Il cubo triplica l'angolo, quindi la prima radice sta a un terzo dell'angolo di −8: 180 ÷ 3 = 60."),
            tr("The length is right, and 0° cubes to 0°, which is the positive real axis, so that root would cube to +8. The cube has to land on 180°, where −8 lives, which puts the root at 60°.", "La lunghezza è giusta, e 0° al cubo fa 0°, che è l'asse reale positivo, quindi quella radice al cubo farebbe +8. Il cubo deve arrivare a 180°, dove vive −8, il che mette la radice a 60°."),
          ]}
          hint={tr("Write −8 in polar form first: what is its length, and what angle is it at? Then deal with the length and the angle separately, because the root does a different thing to each.", "Scrivi prima −8 in forma polare: qual è la sua lunghezza, e a che angolo sta? Poi tratta lunghezza e angolo separatamente, perché la radice fa una cosa diversa a ciascuno.")}
          explanation={<>
            <ExSteps dark={dark} accent={pal.sand} steps={[
              <>{tr(<>−8 is <strong>8 at 180°</strong>: length 8, pointing left.</>, <>−8 è <strong>8 a 180°</strong>: lunghezza 8, che punta a sinistra.</>)}</>,
              <>{tr(<>The length is a real cube root, not a division: <strong>8^(1/3) = 2</strong>. Dividing 8 by 3 would give 2.67 and cube to 19.</>, <>La lunghezza è una radice cubica reale, non una divisione: <strong>8^(1/3) = 2</strong>. Dividere 8 per 3 darebbe 2,67 e al cubo farebbe 19.</>)}</>,
              <>{tr(<>The angle IS a division: θ = (180° + 360°k)/3, so k = 0 gives <strong>60°</strong>, and the other two follow at 180° and 300°, each 360°/3 = 120° on.</>, <>L'angolo È una divisione: θ = (180° + 360°k)/3, quindi k = 0 dà <strong>60°</strong>, e le altre due seguono a 180° e 300°, ognuna 360°/3 = 120° più in là.</>)}</>,
            ]}/>
            <ExNote dark={dark} accent={pal.warm} label={tr("Check the one you can check", "Controlla quella che puoi controllare")}>{tr(<>
              k = 1 gives 2 at 180°, which is the real number −2, and (−2)³ = −8. ✓ The other
              two are the ones the real line could never have shown you. All three are complex
              numbers, including −2: that is what the word means here, and it is why ℂ does not
              have to make an exception for the reals.
            </>, <>k = 1 dà 2 a 180°, che è il numero reale −2, e (−2)³ = −8. ✓ Le altre due sono quelle che la retta reale non avrebbe mai potuto mostrarti. Tutte e tre sono numeri complessi, −2 compreso: è questo che vuol dire qui la parola, ed è per questo che ℂ non deve fare un'eccezione per i reali.</>)}</ExNote>
          </>}
          takeaway={<>{tr(<>For any w except 0, the nth roots are a real nth root of the length, a division of the angle, and n−1 equal steps round the circle. Two different operations, and not one polynomial had to be solved to get them.</>, <>Per ogni w tranne 0, le radici n-esime sono una radice n-esima reale della lunghezza, una divisione dell'angolo, e n−1 passi uguali lungo la circonferenza. Due operazioni diverse, e non si è dovuto risolvere nemmeno un polinomio per averle.</>)}</>}
          onDone={()=>setAns(1)}
          onAnswer={v=>{if(v){pi.clearWrong()}else{pi.bumpWrong(tr("Split the job in two before you pick. The length of −8 is 8 and the angle is 180°, and the root treats those two completely differently: one of them gets a cube root taken, the other gets divided by 3.", "Dividi il lavoro in due prima di scegliere. La lunghezza di −8 è 8 e l'angolo è 180°, e la radice tratta quelle due cose in modo del tutto diverso: di una si prende la radice cubica, l'altra viene divisa per 3."))}}}
    />
      </motion.div>
    )}

    {ok&&(
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
        <LevelBadge dark={dark} label={tr("(r·eⁱθ)ⁿ = rⁿ·eⁱⁿθ · the multiplication rule, n times", "(r·eⁱθ)ⁿ = rⁿ·eⁱⁿθ · la regola della moltiplicazione, n volte")}/>
        <Next dark={dark} onClick={next} label={tr("Exactly n answers, never more →", "Esattamente n risposte, mai di più →")}/>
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
  // On the circle, not inside it: |z| = 1, so |zⁿ| = 1ⁿ = 1 and zⁿ cannot
  // be anywhere else. Drawn at 0.58R the ghost never reached the target
  // marker it is being driven into.
  const ghostR = R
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
    // THE TARGET WAS SMALLER THAN A PIXEL.
    // A root counts as found when zⁿ lands within 2.2° of 1, which is a
    // window of 2.2/n degrees on the handle: 0.31° at n = 7. The circle
    // draws at about 110px of radius, so one pixel of travel is half a
    // degree, and the window was narrower than the pointer could resolve
    // for every n past 3. The hunt was winnable with arrow keys and by
    // nobody at all with a finger: a full pixel-by-pixel sweep at n = 7
    // finds none of the seven.
    //
    // The fix is magnetism, not a looser window. Inside 5° of a root the
    // handle snaps exactly onto it, so the reader still has to work out
    // roughly where the roots are, which is the whole lesson, and stops
    // being asked for sub-pixel aim, which is not. The angle the readout
    // prints is then the exact 360k/n rather than a near miss.
    function onMove(e){
      const p = svgPoint(e)
      const dx = p.x-cx, dy = cy-p.y
      let ang = Math.atan2(dy,dx)*180/Math.PI
      if(ang<0) ang+=360
      const step = 360/n
      const near = (((Math.round(ang/step)*step)%360)+360)%360
      const gap = Math.abs(((ang-near+540)%360)-180)
      if(gap<=5) ang = near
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
  },[dragging, n])

  useEffect(()=>{
    if(found.size===0) return piPresence("exploring",7000)
    return ()=>piSilence()
  },[found.size===0])


  // Pi watched this question in silence before. A miss now brings a real
  // hand on the first attempt, because a second blind guess teaches nothing.
  const pi = useCoachCompanion({ dark, wrongThreshold: 1 })

  return <>
    <CoachTakeover {...pi.takeoverProps}/>
    <SlideIntro dark={dark} beats={[
      { mood:"exploring", eyebrow:"Coach Pi",
        text:tr("Nothing here needs solving. Every answer is a question about angles, and an angle is a thing you can see.", "Qui non c'è niente da risolvere. Ogni risposta è una domanda sugli angoli, e un angolo è una cosa che si vede.") },
    ]}/>
    <motion.div initial={{opacity:0,y:-10}} animate={{opacity:1,y:0}} transition={{duration:0.4}}>
      <SlideEyebrow dark={dark} color={pal.sage}>{tr(<>Roots of Unity</>, <>Radici dell'unità</>)}</SlideEyebrow>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"2rem",fontWeight:800,letterSpacing:"-0.015em",
        color:pal.ink,lineHeight:1.28,marginBottom:"0.5rem"}}>{tr(<>
        Exactly n answers. Never more, never fewer.
      </>, <>Esattamente n risposte. Mai di più, mai di meno.</>)}</div>
      {/* Five lines describing the drag, the second dot and the win
          condition are four lines too many. The equation being solved is the
          hero, the mechanism is one sentence, and the goal is a pill. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.75rem,7.2vw,2.3rem)",fontWeight:800,
        color:pal.sandT,lineHeight:1.25,letterSpacing:"-0.02em",marginBottom:"0.45rem"}}>
        zⁿ = 1
      </div>
      {/* THE THREAD: one quiet line saying where the reader has just come from.
          Every chapter wears the same shape for it, so it reads as a hand-off
          rather than as the first sentence of the lesson. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.24rem,4vw,1.34rem)",
        fontWeight:500,color:pal.ink,lineHeight:1.6,
        marginTop:"0.75rem",marginBottom:"1rem",
        padding:"0.85rem 1rem",borderRadius:14,
        borderLeft:`5px solid ${pal.sand}`,
        background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>{tr(<>
        De Moivre said it in one line: powers multiply the length and add the angle up. Read
        that backwards and it becomes a question with a guaranteed number of answers.
      </>, <>De Moivre l'ha detto in una riga: le potenze moltiplicano la lunghezza e sommano l'angolo. Leggilo al contrario e diventa una domanda con un numero garantito di risposte.</>)}</div>
      <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75,marginBottom:"0.55rem"}}>{tr(<>
        Multiply z by itself <strong style={{color:pal.sageT}}>n</strong> times and a second,
        faster dot (<strong style={{color:pal.sandT}}>zⁿ</strong>) goes racing round the circle.
        Your job is to find every angle that parks it back on <strong>1</strong>, and the
        count above says in advance how many there are to find.
      </>, <>Moltiplica z per se stesso <strong style={{color:pal.sageT}}>n</strong> volte e un secondo punto, più veloce (<strong style={{color:pal.sandT}}>zⁿ</strong>), corre attorno alla circonferenza. Il tuo lavoro è trovare ogni angolo che lo parcheggia di nuovo su <strong>1</strong>, e il conteggio qui sopra dice in anticipo quanti ce ne sono da trovare.</>)}</div>
      <div style={{display:"inline-flex",alignItems:"center",gap:"0.5rem",marginBottom:"0.7rem",
        fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
        letterSpacing:"0.08em",textTransform:"uppercase",color:pal.warmT,
        background:dark?`${pal.warm}22`:`${pal.warm}12`,border:`1.5px solid ${pal.warm}`,
        borderRadius:20,padding:"0.36rem 0.95rem"}}>
        <motion.span animate={{rotate:[0,360]}}
          transition={{duration:2.6,repeat:Infinity,ease:"linear"}}
          style={{display:"inline-block"}}>↻</motion.span>
        <span>{tr(<>Find all </>, <>Trovale tutte </>)}<Sym>n</Sym></span>
      </div>
      <div style={{display:"flex",gap:"0.4rem",flexWrap:"wrap"}}>
        {[2,3,4,5,6,7,8].map(ex=>(
          <motion.button key={ex} whileHover={{y:-2}} whileTap={{scale:0.94}}
            onClick={()=>setN(ex)}
            style={{padding:"0.4rem 0.8rem",borderRadius:9,cursor:"pointer",
              border:`1.5px solid ${n===ex?pal.sage:pal.bdr}`,
              background:n===ex?dark?"rgba(45,90,78,0.22)":"rgba(45,90,78,0.1)":"transparent",
              fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:800,
              color:TXT(n===ex?pal.sageT:pal.ink2, dark)}}>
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
        {/* n points evenly spaced on a circle, and a hand sweeping round to
            find them. The spacing is the fact: 360 over n, every time,
            which is why the roots of 1 are never anywhere surprising. */}
        <svg role="img" aria-label={tr(`The unit circle with ${n} marks evenly spaced round it, one every ${say(360/n,0)} degrees, starting at 1 on the right. The sweeping arm sits at ${say(theta,0)} degrees, and ${found.size} of the ${n} marks ${found.size===1?"has":"have"} been found.`, `La circonferenza unitaria con ${n} segni equidistanti attorno, uno ogni ${say(360/n,0)} gradi, a partire da 1 a destra. Il braccio che ruota sta a ${say(theta,0)} gradi, e ${found.size} dei ${n} segni ${found.size===1?"è stato trovato":"sono stati trovati"}.`)}
          ref={svgRef} viewBox={`0 0 ${W} ${H}`} width="100%" style={{flex:"1 1 190px",maxWidth:250}}>
          <circle cx={cx} cy={cy} r={R} fill="none" stroke={dark?"#2a2620":"#ddd5c8"} strokeWidth={1.5}/>
          <line x1={15} y1={cy} x2={W-15} y2={cy} stroke={dark?"#9e9080":"#4a4540"} strokeWidth={1} opacity={0.25}/>
          <line x1={cx} y1={15} x2={cx} y2={H-15} stroke={dark?"#9e9080":"#4a4540"} strokeWidth={1} opacity={0.25}/>
          {/* Target: "1", the destination for zⁿ */}
          <circle cx={cx+R} cy={cy} r={6} fill="none" stroke={pal.sand} strokeWidth={2} strokeDasharray="2,2"/>
          <text x={cx+R+11} y={cy+6} fontSize={18} fontFamily="Fraunces,serif" fill={TXT(pal.sand, dark)} fontWeight={700}>1</text>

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
              <text x={Math.max(4,Math.min(W-4,px+(px>cx?14:-14)))} y={py+(py>cy?18:-10)}
                fontSize={14} fontFamily="DM Mono"
                fill={TXT(col, dark)} textAnchor={px>cx?"start":"end"} fontWeight={700}>{rootAngle(k)}</text>
            </motion.g>
          })}

          {/* Ghost: zⁿ, sweeping n times as fast */}
          <line x1={cx} y1={cy} x2={gx} y2={gy} stroke={heat} strokeWidth={2} strokeDasharray="4,3" opacity={0.85}/>
          {/* An open ring, so the ghost reads as a different object from
              the solid z handle it now shares a circle with. */}
          <circle cx={gx} cy={gy} r={6} fill={dark?"#140e1e":"#fbf8ff"} stroke={heat} strokeWidth={2.5}/>
          <text x={gx+9} y={gy-7} fontSize={16} fontFamily="DM Mono" fill={TXT(heat, dark)} fontWeight={700}>zⁿ</text>

          {/* Search point: draggable */}
          <line x1={cx} y1={cy} x2={zx} y2={zy} stroke={pal.warm} strokeWidth={3}/>
          <circle cx={zx} cy={zy} r={16} fill="transparent"
            onPointerDown={e=>{e.stopPropagation();setDragging(true)}}
            style={{cursor:dragging?"grabbing":"grab",touchAction:"none"}}/>
          <circle cx={zx} cy={zy} r={9} fill={pal.warm} stroke="#fff" strokeWidth={2.5} style={{pointerEvents:"none"}}/>
          <text x={zx+15} y={zy-9} fontSize={18} fontFamily="DM Mono" fill={TXT(pal.warm, dark)} fontWeight={700} style={{pointerEvents:"none"}}>z</text>
        </svg>

        <div style={{flex:"1 1 100px",display:"flex",flexDirection:"column",gap:"0.5rem"}}>
          <div style={{background:dark?`${heat}18`:`${heat}0d`,border:`1.5px solid ${heat}55`,
            borderRadius:12,padding:"0.5rem 0.7rem",transition:"background 0.15s, border-color 0.15s"}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",color:TXT(heat, dark),fontWeight:800}}>{tr(<>zⁿ lands at</>, <>zⁿ arriva in</>)}</div>
            <motion.div key={Math.round(nTheta)} initial={{scale:1.18}} animate={{scale:1}}
              transition={{type:"spring",stiffness:420,damping:18}}
              style={{fontFamily:"'Fraunces',serif",fontSize:"2rem",color:TXT(heat, dark),fontWeight:800,lineHeight:1.1}}>
              {nTheta.toFixed(0)}°
            </motion.div>
            {/* The hunt’s live feedback line, the one thing on this panel
                the reader is steering by, sits at the 1.15rem body floor
                rather than under it. */}
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:700,
              color:pal.ink2,marginTop:"0.15rem"}}>
              {isHit?tr("that is one 🎯", "ecco una 🎯"):isHot?tr("getting warm…", "ci sei quasi…"):tr("keep searching", "continua a cercare")}
            </div>
          </div>
          <div style={{background:dark?`${pal.sage}18`:`${pal.sage}0d`,border:`1.5px solid ${pal.sage}55`,
            borderRadius:12,padding:"0.5rem 0.7rem"}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",color:pal.sageT,fontWeight:800}}>{tr(<>roots found</>, <>radici trovate</>)}</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"2rem",color:pal.sageT,fontWeight:800,lineHeight:1.1}}>{found.size} / {n}</div>
          </div>
          <AnimatePresence>
            {justFound!==null&&(
              <motion.div initial={{opacity:0,scale:0.8}} animate={{opacity:1,scale:1}} exit={{opacity:0}}
                style={{background:pal.sageF,borderRadius:12,padding:"0.5rem 0.7rem",
                  fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:"#fff",fontWeight:800,textAlign:"center"}}>
                z at {rootAngle(justFound)} ✓
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      <div style={{display:"flex",alignItems:"center",gap:"0.7rem",marginTop:"0.8rem"}}>
        {tr(<><span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,color:pal.ink2,flexShrink:0}}>fine-tune:</span></>, <><span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,color:pal.ink2,flexShrink:0}}>regola fine:</span></>)}
        <div style={{flex:1}}>
          <DragTrack dark={dark} value={theta} min={0} max={359.9} step={0.1} col={pal.warm}
            ariaLabel={tr("fine-tune the angle, in degrees", "regola finemente l'angolo, in gradi")} valueText={tr(`${theta.toFixed(1)} degrees`, `${theta.toFixed(1).replace(".", ",")} gradi`)}
            onChange={v=>{setTheta(v);setTouched(true)}}/>
        </div>
      </div>
      {touched&&!allFound&&!skipped&&(
        <div style={{textAlign:"center",marginTop:"0.8rem"}}>
          <motion.button whileHover={{y:-2}} whileTap={{scale:0.95}}
            onClick={()=>setSkipped(true)}
            style={{background:"none",border:`1.5px solid ${pal.bdr}`,borderRadius:9,
              padding:"0.55rem 1.1rem",color:pal.ink2,fontSize:"1.12rem",fontWeight:700,
              cursor:"pointer",fontFamily:"'DM Mono',monospace"}}>{tr(<>
            I get the pattern. Show me why →
          </>, <>Ho capito lo schema. Fammi vedere perché →</>)}</motion.button>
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
          <div style={{background:pal.sandF,padding:"0.7rem 1rem"}}>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",color:"#fff",
              fontWeight:800,lineHeight:1.4}}>
              {allFound
                ? <>{tr(<>All {n} found, one every {spacing}.</>, <>Trovate tutte e {n}, una ogni {spacing}.</>)}</>
                : <>{tr(<>Every root of zⁿ=1 sits one step of {spacing} from the next.</>, <>Ogni radice di zⁿ=1 sta a un passo di {spacing} dalla successiva.</>)}</>}
            </div>
          </div>
          <div style={{background:dark?"rgba(168,137,62,0.1)":"rgba(168,137,62,0.11)",
            padding:"0.9rem 1rem",borderRight: `1.5px solid ${pal.sand}`, borderBottom: `1.5px solid ${pal.sand}`, borderLeft: `1.5px solid ${pal.sand}`,borderTop:"none",
            fontSize:"1.3rem",color:pal.ink,lineHeight:1.85}}>
            {/* THE TWO HALVES OF DE MOIVRE WERE ONE PARAGRAPH, and they answer
                two different questions: how far out the roots sit, and how
                they are spaced. Length first, angle second, each with the one
                line of reasoning it needs. */}
            {tr(<><b style={{color:pal.sandT}}>Lengths multiply.</b> zⁿ = 1 forces |z|ⁿ = 1 and
            therefore |z| = 1, so every root sits on this circle and the handle never leaves
            it. That settles the length and leaves only the angle.
            <br/><br/>
            <b style={{color:pal.sandT}}>Angles add.</b> zⁿ lands at angle n×θ, so to hit 1,
            which sits at 0°, n×θ has to be a whole multiple of 360°: θ = 360°·k / n. Put in
            k = 0, 1, …, n−1 and the gaps between consecutive roots are forced to be exactly{" "}
            <strong style={{color:pal.sandT}}>360°/n</strong>, which for n = {n} is{" "}
            <strong style={{color:pal.sandT}}>{spacing}</strong>. Evenly spaced was never optional.
          </>, <><b style={{color:pal.sandT}}>Le lunghezze si moltiplicano.</b> zⁿ = 1 impone |z|ⁿ = 1 e quindi |z| = 1, quindi ogni radice sta su questa circonferenza e la maniglia non la lascia mai. Questo sistema la lunghezza e lascia solo l'angolo.<br/><br/><b style={{color:pal.sandT}}>Gli angoli si sommano.</b> zⁿ arriva all'angolo n×θ, quindi per colpire 1, che sta a 0°, n×θ deve essere un multiplo intero di 360°: θ = 360°·k / n. Metti k = 0, 1, …, n−1 e gli spazi tra radici consecutive sono obbligati a essere esattamente <strong style={{color:pal.sandT}}>360°/n</strong>, che per n = {n} fa <strong style={{color:pal.sandT}}>{spacing}</strong>. Equidistanti non è mai stato facoltativo.</>)}</div>
        </div>
      </motion.div>
    )}

    {revealPayoff&&(
      <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}} style={{marginBottom:"0.9rem"}}>
        {/* `prove`: the slide asserts the roots sum to zero, and this asks
            for the reason rather than the fact. Two of the four options are
            true statements that prove nothing, which is the point. */}
        <SlideMCQ dark={dark} topic={tr("Why the roots cancel", "Perché le radici si cancellano")} flavour="prove"
          /* The hand-over names what is genuinely new, which is that the
             question moves from where the roots are to what they do when
             added, and that the answer does not depend on n. The panel above
             derives where the roots sit and stops; it says nothing about
             them summing to zero. The tip names the kind of claim being
             looked for, because handing over the discriminating experiment
             is doing the work and is also what the hint is for. */
          coachTip={tr("The picture above is showing one value of n. Before you pick, set it to another and ask whether your reason still holds.", "Il disegno qui sopra mostra un solo valore di n. Prima di scegliere, mettilo su un altro e chiediti se il tuo motivo regge ancora.")}
          prompt={<>{tr(<>The roots always sum to <strong>zero</strong>. Why, geometrically? Look at the coloured vectors above: each one points from the origin to a root.</>, <>Le radici sommano sempre a <strong>zero</strong>. Perché, geometricamente? Guarda i vettori colorati qui sopra: ognuno va dall'origine a una radice.</>)}</>}
          options={[tr("Because every one of them has modulus exactly 1", "Perché ognuna ha modulo esattamente 1"),tr("Turning the set by one step lands it on itself, and only 0 survives", "Girare l'insieme di un passo lo fa cadere su se stesso, e sopravvive solo lo 0"),tr("Equally spaced vectors cancel in symmetric pairs", "Vettori equidistanti si cancellano a coppie simmetriche"),tr("Because the product of all the roots comes to 1", "Perché il prodotto di tutte le radici fa 1")]}
          correct={1}
          wrongNotes={[
            tr("True of these roots, and not the reason. Three vectors of length 1 can add to plenty of things: point all three at 0° and they sum to 3. What settles it is where they point, not how long they are.", "Vero per queste radici, e non è il motivo. Tre vettori di lunghezza 1 possono sommare a tante cose: puntali tutti e tre a 0° e sommano a 3. A deciderlo è la direzione in cui puntano, non quanto sono lunghi."),
            null,
            tr("That works when there is an even number of them, where every vector has one facing it. With three, or any odd count, nothing is directly opposite anything, and the sum is still zero, so pairing cannot be what is doing the work.", "Funziona quando sono in numero pari, dove ogni vettore ne ha uno di fronte. Con tre, o con qualunque numero dispari, niente sta proprio di fronte a niente, e la somma è comunque zero, quindi non può essere l'accoppiamento a fare la differenza."),
            tr("The product is a different fact and does not settle the sum. The roots of x³ − 1 have product 1 and sum 0; the roots of x³ − x are 0, 1 and −1, with product 0 and sum 0 as well. One tells you nothing about the other.", "Il prodotto è un fatto diverso e non decide la somma. Le radici di x³ − 1 hanno prodotto 1 e somma 0; le radici di x³ − x sono 0, 1 e −1, con prodotto 0 e somma anche lei 0. Uno non ti dice niente dell'altro."),
          ]}
          /* The old hint ("cover one vector and look at the rest") is a
             true observation that leads somewhere else: it is the pairing
             intuition, which is option C, the distractor. A hint has to
             point at the move the right option names, without naming it.
             Which is why it says 360 degrees over n and not "by one step":
             the option says "by one step" too, and a hint the reader can
             match word for word against an option is a lookup. */
          hint={tr("Do not add anything up. Rotate the whole picture through 360°/n and set it beside the one you started with. Then ask what that turn did to the sum.", "Non sommare niente. Ruota tutto il disegno di 360°/n e mettilo accanto a quello di partenza. Poi chiediti che cosa ha fatto quella rotazione alla somma.")}
          explanation={<>
            <ExSteps dark={dark} accent={pal.sand} steps={[
              <>{tr(<>Turn the whole set by one step, 360°/n, and it lands back on itself, so the sum S satisfies S = ω·S, where ω is that one-step turn. The only number unchanged by a genuine rotation is <strong>0</strong>. That argument needs no pairing, which matters here: at n = 7 there are no symmetric pairs to cancel.</>, <>Gira tutto l'insieme di un passo, 360°/n, e cade di nuovo su se stesso, quindi la somma S soddisfa S = ω·S, dove ω è quella rotazione di un passo. L'unico numero che non cambia con una vera rotazione è <strong>0</strong>. Quel ragionamento non ha bisogno di coppie, il che qui conta: con n = 7 non ci sono coppie simmetriche da cancellare.</>)}</>,
              <>{tr(<>Modulus 1 alone could not do it: n vectors of length 1 can sum to almost anything.</>, <>Il modulo 1 da solo non poteva farlo: n vettori di lunghezza 1 possono sommare quasi a qualunque cosa.</>)}</>,
              <>{tr(<>Pairing is the tempting answer and it only works when n is even. Set n to 3 and look: 0°, 120°, 240°, and not one of them has anything opposite it. They still sum to zero.</>, <>L'accoppiamento è la risposta che tenta e funziona solo quando n è pari. Metti n a 3 e guarda: 0°, 120°, 240°, e nessuno ha qualcosa di fronte. Sommano comunque a zero.</>)}</>,
              <>{tr(<>It is the <strong>spacing</strong> that forces the cancellation, and the rotation is what turns spacing into a proof.</>, <>È la <strong>spaziatura</strong> a imporre la cancellazione, e la rotazione è quello che trasforma la spaziatura in una dimostrazione.</>)}</>,
            ]}/>
            <ExFormula dark={dark} accent={pal.sage} formula="1 + ω + ω² + … + ωⁿ⁻¹ = 0"
              caption={<>{tr(<>where ω is the first root round from 1, one step of 360°/n, the one whose powers
                generate all the others. The hypothesis matters: take ω = 1, which is also an nth
                root of unity, and the sum is n rather than 0. This is the algebraic backbone of the
                Fourier Transform and all of signal processing.</>, <>dove ω è la prima radice dopo 1, un passo di 360°/n, quella le cui potenze generano tutte le altre. L'ipotesi conta: prendi ω = 1, che è anch'essa una radice n-esima dell'unità, e la somma fa n invece di 0. È la spina dorsale algebrica della trasformata di Fourier e di tutta l'elaborazione dei segnali.</>)}</>}/>
          </>}
          takeaway={<>{tr(<>Perfect symmetry around a point forces a sum of zero. That single argument is why Fourier analysis works at all.</>, <>Una simmetria perfetta attorno a un punto impone una somma zero. Quel solo ragionamento è il motivo per cui l'analisi di Fourier funziona.</>)}</>}
          onDone={()=>setAns(1)}
          onAnswer={v=>{if(v){pi.clearWrong()}else{pi.bumpWrong(tr("Set n to 3 and look at the picture before you pick again: three roots, no two of them opposite, and the sum is still zero. Whatever the reason is, it has to survive that.", "Metti n a 3 e guarda il disegno prima di scegliere di nuovo: tre radici, nessuna coppia opposta, e la somma è ancora zero. Qualunque sia il motivo, deve sopravvivere a questo."))}}}
    />
      </motion.div>
    )}

    {ok&&(
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
        <LevelBadge dark={dark} label={tr("zⁿ=1 → n equally spaced points, sum=0", "zⁿ=1 → n punti equidistanti, somma=0")}/>
        <Next dark={dark} onClick={next} label={tr("One question about every number →", "Una domanda su ogni numero →")}/>
      </motion.div>
    )}
  </>
}

// ── Cx_S7: Mandelbrot, the question before the formula ────────────────────────
function Cx_S7({next, dark}) {
  // On a 320px phone this frame lands on a card narrow enough that its
  // labels fell under the 11.5px readability floor. figPx asks for a size
  // ON SCREEN, so figPx's own max(base, ...) holds every wider reading
  // exactly where it was and only the narrow phone grows the type; every
  // label in the figure grows by the same factor, so the hierarchy the
  // drawing already had is the hierarchy it keeps.
  const figRef = useRef(null), figK = useFigK(figRef)
  const pal = P(dark)
  const [c_re, setCRe] = useState(-0.5)
  const [c_im, setCIm] = useState(0.5)
  const [phase, setPhase] = useState(0)
  const [ans, setAns] = useState(null)
  const ok = ans === 0

  // 200, not 12: the verdict below is a claim about the whole orbit, and
  // of the 61x61 settings the sliders can reach, 170 escape only after the
  // twelfth step. At 12 those were all printed as "in the set". The drawing
  // still shows the first eight points; only the verdict looks further.
  function orbit(cre,cim,maxIter=200){
    let zre=0,zim=0; const pts=[{re:0,im:0}]
    for(let i=0;i<maxIter;i++){
      const nr=zre*zre-zim*zim+cre, ni=2*zre*zim+cim
      zre=nr; zim=ni; pts.push({re:zre,im:zim})
      if(zre*zre+zim*zim>4) return{pts,bounded:false}
    }
    return{pts,bounded:true}
  }

  const {pts,bounded}=orbit(c_re,c_im)
  // H is 240 rather than 200 because the escape circle has radius 2·sc =
  // 110: about a centre at H/2 it needs 220 of vertical room, and at H=200
  // its top and bottom caps were clipped away by the viewBox on the slide
  // whose whole mechanism is crossing that circle.
  const W=280,H=240,cx=W/2,cy=H/2,sc=55

  useEffect(()=>{
    if(phase===0) return piPresence("exploring",6000)
    return ()=>piSilence()
  },[phase])


  // Pi watched this question in silence before. A miss now brings a real
  // hand on the first attempt, because a second blind guess teaches nothing.
  const pi = useCoachCompanion({ dark, wrongThreshold: 1 })

  return <>
    <CoachTakeover {...pi.takeoverProps}/>
    <SlideIntro dark={dark} beats={[
      { mood:"exploring", eyebrow:"Coach Pi",
        text:tr("Some points stay put forever. Others race off the screen.", "Alcuni punti restano fermi per sempre. Altri scappano via dallo schermo.") },
    ]}/>
    <motion.div initial={{opacity:0,y:-10}} animate={{opacity:1,y:0}} transition={{duration:0.4}}>
      {/* The eyebrow names what the slide is actually about, which is the
          point of a label: this slide iterates z → z² + c and reaches the
          Mandelbrot set, and Euler’s formula is never mentioned on it. */}
      <SlideEyebrow dark={dark} color={pal.warm}>{tr(<>Iteration & the Mandelbrot Set</>, <>Iterazione e insieme di Mandelbrot</>)}</SlideEyebrow>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"2rem",fontWeight:800,letterSpacing:"-0.015em",
        color:pal.ink,lineHeight:1.28,marginBottom:"0.6rem"}}>{tr(<>
        One question about every complex number.
      </>, <>Una domanda su ogni numero complesso.</>)}</div>
      {/* THIS SLIDE USED TO LAND FROM NOWHERE. It sits between roots of
          unity and the fundamental theorem, which are the two slides in the
          chapter most directly connected to each other, and it opened on
          "pick any complex number c" with no account of why the reader was
          being asked to. The move it runs on is the one they have just
          spent a whole slide doing, so the slide says so. */}
      <div style={{borderLeft:`4px solid ${pal.sage}`,paddingLeft:"0.95rem",
        marginBottom:"1rem"}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
          letterSpacing:"0.1em",textTransform:"uppercase",color:pal.sageT,marginBottom:"0.4rem"}}>{tr(<>
          Same move, one character different
        </>, <>Stessa mossa, un carattere diverso</>)}</div>
        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.8}}>
          {/* The last slide is roots of unity, which runs z → zⁿ with n
              chosen by the reader and the ANGLE varying, not z → z² over
              varying starting points. It is named by what it hunted rather
              than by where it sits, since a reader who reaches this page
              another way has no "last slide", and the sentence credited
              them with having run it. It is in the present for the same
              reason, which also settles the disagreement between "was" and
              "come": the hunt is what the idea IS, whether or not this
              reader has been on it. */}{tr(<>
          Hunting the roots of unity means taking a number and raising it to a power again
          and again: <b style={{color:pal.sageT}}>z → zⁿ</b>, and the question is which z come
          home to 1. Add one thing to that rule, the same thing every time, and you get{" "}
          <b style={{color:pal.warmT}}>z → z² + c</b>. The move is identical. The question it
          answers is not.
        </>, <>Cercare le radici dell'unità vuol dire prendere un numero ed elevarlo a una potenza più e più volte: <b style={{color:pal.sageT}}>z → zⁿ</b>, e la domanda è quali z tornano a casa su 1. Aggiungi una cosa a quella regola, sempre la stessa, e ottieni <b style={{color:pal.warmT}}>z → z² + c</b>. La mossa è identica. La domanda a cui risponde no.</>)}</div>
      </div>
    </motion.div>

    {/* The question first, before the formula */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.15,duration:0.4}}
      style={{marginBottom:"0.9rem",display:"flex",flexDirection:"column",gap:"0.5rem"}}>
      <div style={{padding:"0.75rem 0.9rem",borderRadius:12,
        background:dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.02)",
        border:`1px solid ${pal.bdr}`,fontSize:"1.3rem",color:pal.ink,lineHeight:1.85}}>
        {/* The rule the whole slide runs on is the hero, not a bolded clause
            inside a paragraph. */}
        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.85,marginBottom:"0.55rem"}}>{tr(<>
          Pick any complex number c and ask one question.
        </>, <>Scegli un numero complesso c qualsiasi e fai una domanda.</>)}</div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.75rem,7.2vw,2.3rem)",fontWeight:800,
          color:pal.warmT,textAlign:"center",lineHeight:1.25,letterSpacing:"-0.02em",
          marginBottom:"0.5rem"}}>
          z → z² + c
        </div>
        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.85}}>{tr(<>
          Apply it over and over from z=0. Does the result <strong>stay bounded</strong> or{" "}
          <strong>run to infinity</strong>? One formula, one question, asked at every point
          of the complex plane.
        </>, <>Applicala più e più volte partendo da z=0. Il risultato <strong>resta limitato</strong> o <strong>scappa all'infinito</strong>? Una formula, una domanda, fatta in ogni punto del piano complesso.</>)}</div>
      </div>
      <div style={{padding:"0.75rem 0.9rem",borderRadius:12,
        background:dark?"rgba(200,96,42,0.11)":"rgba(200,96,42,0.11)",
        border:`1.5px solid ${pal.warm}44`,fontSize:"1.3rem",color:pal.ink,lineHeight:1.85}}>
        {tr(<><strong style={{color:pal.warmT}}>The Mandelbrot set</strong> is every c where the answer
        is <i>stays bounded</i>.
        <br/>
        The boundary between <i>stays</i> and <i>escapes</i> never stops being complicated: zoom in forever
        and new structure keeps arriving, all of it out of that one line.
      </>, <><strong style={{color:pal.warmT}}>L'insieme di Mandelbrot</strong> è ogni c per cui la risposta è <i>resta limitato</i>.<br/>Il confine tra <i>resta</i> e <i>scappa</i> non smette mai di essere complicato: ingrandisci per sempre e continua ad arrivare nuova struttura, tutta da quella sola riga.</>)}</div>
      {/* "Start with c=0, trace it by hand, then try the others, the
          question is always the same" is three lines of stage direction for
          a list of labelled buttons. One line plus a pill. */}
      <div style={{display:"flex",alignItems:"center",gap:"0.6rem",flexWrap:"wrap",
        padding:"0 0.9rem"}}>
        <span style={{display:"inline-flex",alignItems:"center",gap:"0.45rem",
          fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
          letterSpacing:"0.08em",textTransform:"uppercase",color:pal.warmT,
          background:dark?`${pal.warm}22`:`${pal.warm}12`,border:`1.5px solid ${pal.warm}`,
          borderRadius:20,padding:"0.34rem 0.9rem"}}>
          <motion.span animate={{scale:[1,1.25,1]}}
            transition={{duration:1.5,repeat:Infinity,ease:"easeInOut"}}
            style={{display:"inline-block"}}>👆</motion.span>
          <span>{tr(<>Pick a </>, <>Scegli una </>)}<Sym>c</Sym></span>
        </span>
        {/* "start at c = 0, then try the rest" sends the reader somewhere
            the sliders do not open, and c = 0 is the one value the question
            further down traces by hand, so the playground must not be
            sitting on it either. The caption says what the controls are
            instead of where to put them. */}
        {tr(<><span style={{fontSize:"1.2rem",color:pal.ink}}>
          a row or the two sliders, and the same question either way
        </span></>, <><span style={{fontSize:"1.2rem",color:pal.ink}}>riga o i due slider, e la stessa domanda in entrambi i casi</span></>)}
      </div>
    </motion.div>

    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.35,duration:0.4}}
      style={{background:dark?"#1a1510":"#faf7f2",
        border:`2px solid ${bounded?pal.sage:"#A32D2D"}`,
        boxShadow:dark?`0 6px 24px rgba(0,0,0,0.35)`:`0 6px 20px ${bounded?pal.sage:"#A32D2D"}12`,
        borderRadius:16,padding:"1rem",marginBottom:"0.9rem",transition:"border-color 0.4s, box-shadow 0.4s"}}>
      {/* Preset points */}
      <div style={{marginBottom:"0.9rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",
          color:pal.ink,fontWeight:800,marginBottom:"0.8rem",lineHeight:1.4}}>{tr(<>
          Bounded, or escapes?
        </>, <>Limitato, o scappa?</>)}</div>
        <div style={{display:"flex",flexDirection:"column",gap:"0.5rem"}}>
          {/* Every preset has to be settled inside the twelve iterations
              this slide runs, or the picture, the badge and the note all
              agree on the wrong answer: c = −0.7+0.27i is quiet for a long
              time and then escapes at step 102, which twelve iterations never
              see, so it reads as deep in the set when it is outside it.
              c = −0.1+0.75i sits in the period-3 bulb, is on the sliders' own
              0.05 grid so its label is exact, and locks into a three-point
              cycle short enough to see inside twelve iterations, against the
              four-point one at 0.3+0.5i. Each note arrives with
              the orbit rather than before the row is clicked, so the list is
              a question and the graph is the answer. */}
          {[
            {re:0,   im:0,    label:"c = 0",          note:tr("stays at 0 forever", "resta a 0 per sempre"),          col:pal.sage,  type:"bounded"},
            {re:-2,  im:0,    label:"c = −2",         note:tr("right on the boundary", "proprio sul confine"),       col:pal.sand,  type:"edge"},
            {re:0.3, im:0.5,  label:"c = 0.3+0.5i",   note:tr("settles into a 4-step cycle", "si assesta in un ciclo di 4 passi"), col:pal.warm,  type:"bounded"},
            {re:0.5, im:0.5,  label:"c = 0.5+0.5i",   note:tr("escapes in a few steps", "scappa in pochi passi"),      col:"#A32D2D", type:"escapes"},
            {re:-0.1,im:0.75, label:"c = −0.1+0.75i", note:tr("locks into a 3-step cycle", "si blocca in un ciclo di 3 passi"),   col:"#7b5ea7", type:"bounded"},
            {re:1,   im:0,    label:"c = 1",           note:tr("escapes to infinity", "scappa all'infinito"),          col:"#A32D2D", type:"escapes"},
          ].map(({re,im,label,note,col,type:ptype})=>{
            const sel = c_re===re && c_im===im
            const inSet = ptype==="bounded"||ptype==="edge"
            return (
              <motion.button key={label} whileHover={{y:-2,boxShadow:`0 6px 18px ${col}30`}} whileTap={{scale:0.97}}
                onClick={()=>{setCRe(re);setCIm(im);setPhase(1)}}
                className="kaus-cardx" style={{display:"flex",alignItems:"center",gap:"1rem",
                  padding:"0.85rem 1.1rem",borderRadius:12,cursor:"pointer",
                  textAlign:"left",width:"100%",
                  border:`2px solid ${sel?col:pal.bdr}`,
                  background:sel
                    ?dark?`${col}22`:`${col}10`
                    :dark?"rgba(255,255,255,0.03)":"rgba(0,0,0,0.02)",
                  boxShadow:sel?`0 4px 20px ${col}40`:"none",
                  transition:"all 0.25s"}}>
                {/* Colour bar on left */}
                <div style={{width:4,alignSelf:"stretch",borderRadius:2,
                  background:col,flexShrink:0,opacity:sel?1:0.5}}/>
                {/* Label + note */}
                <div style={{flex:1,minWidth:0}}>
                  <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",
                    color:TXT(sel?col:pal.ink, dark),fontWeight:800,marginBottom:"0.2rem"}}>
                    {label}
                  </div>
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
                    color:TXT(sel?col:pal.ink2, dark),lineHeight:1.45,minHeight:"1.45em"}}>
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
                  fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
                  color:TXT(sel?(inSet?pal.sageT:"#A32D2D"):pal.ink2, dark),
                  whiteSpace:"nowrap",minWidth:28,textAlign:"center"}}>
                  {sel?(inSet?tr("in set", "nell'insieme"):tr("escapes", "scappa")):"?"}
                </div>
              </motion.button>
            )
          })}
        </div>
      </div>
      {/* Fine-tuning sliders. The grey box they used to sit in was a
          fourth painted surface inside the playground, around two controls
          that already draw their own tracks: a hairline above them says
          "different control, same panel" with nothing to look at. */}
      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"0.6rem",
        marginTop:"0.3rem",marginBottom:"0.8rem",paddingTop:"0.7rem",
        borderTop:`1px dashed ${pal.bdr}`}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,color:pal.ink2,
          gridColumn:"1/-1",marginBottom:"0.35rem"}}>{tr(<>or fine-tune:</>, <>o regola fine:</>)}</div>
        {[
          {label:"Re(c)",val:c_re,set:setCRe,min:-2,max:1,step:0.05,col:pal.warm},
          {label:"Im(c)",val:c_im,set:setCIm,min:-1.5,max:1.5,step:0.05,col:pal.sage},
        ].map(({label,val,set,min,max,step,col})=>(
          <div key={label}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",
              color:TXT(col, dark),fontWeight:800,marginBottom:"0.25rem"}}>
              {label} = <motion.span key={val.toFixed(2)} initial={{opacity:0.5}} animate={{opacity:1}} transition={{duration:0.15}} style={{display:"inline-block",fontSize:"1.3rem"}}>{nf(val)}</motion.span>
            </div>
            <DragTrack dark={dark} value={val} min={min} max={max} step={step} col={col}
              ariaLabel={label} valueText={`${label} = ${nf(val)}`}
              onChange={v=>{set(v);setPhase(1)}}/>
          </div>
        ))}
      </div>

      {/* A path of dots, and the one question about it: does it settle or
          does it leave. The circle of radius 2 is named because crossing it
          is the test, and a reader who cannot see the path needs the
          verdict in the same breath as the picture. */}
      {/* WHAT THE PICTURE ACTUALLY IS. The aria-label below says all of
          this to a screen reader and the screen said none of it: a sighted
          reader met a dashed circle named |z|=2 and a tangle of joined dots
          with no legend, on the one slide of this chapter whose figure is
          not a thing they dragged into existence themselves. One line, in
          front of the picture, naming the dots and the circle. */}
      <div style={{fontSize:"1.12rem",lineHeight:1.5,color:pal.ink2,textAlign:"center",
        maxWidth:360,margin:"0 auto 0.55rem"}}>{tr(<>
        Each dot is one step of z → z²+c starting from 0, so the first one lands on c itself.
        The dashed circle is the test: a step that lands outside it never comes back.
      </>, <>Ogni punto è un passo di z → z²+c partendo da 0, quindi il primo cade su c stesso. La circonferenza tratteggiata è il test: un passo che cade fuori non torna mai.</>)}</div>
      <svg ref={figRef} role="img" aria-label={tr(`The complex plane with a dashed circle of radius 2 and a path of dots starting at the origin, each one the square of the last plus c. With c at ${say(c_re)} ${c_im < 0 ? "minus" : "plus"} ${say(Math.abs(c_im))} i, the path ${bounded ? `stays inside the circle after ${pts.length} steps: this c is in the set` : `crosses the circle and runs away after ${pts.length} steps: this c is outside the set`}.`, `Il piano complesso con una circonferenza tratteggiata di raggio 2 e un percorso di punti che parte dall'origine, ognuno il quadrato del precedente più c. Con c in ${say(c_re)} ${c_im < 0 ? "meno" : "più"} ${say(Math.abs(c_im))} i, il percorso ${bounded ? `resta dentro la circonferenza dopo ${pts.length} passi: questo c è nell'insieme` : `attraversa la circonferenza e scappa dopo ${pts.length} passi: questo c è fuori dall'insieme`}.`)}
        viewBox={`0 0 ${W} ${H}`} width="100%" style={{display:"block",maxWidth:320,margin:"0 auto"}}>
        <Axes ox={cx} oy={cy} W={W} H={H} sx={sc} sy={sc} dark={dark} xLabel="Re" yLabel="Im" minPx={40} part="lines"/>
        <circle cx={cx} cy={cy} r={2*sc} fill="none" stroke={dark?"#2a2620":"#ddd5c8"} strokeWidth={1} strokeDasharray="4,3"/>
        {/* The circle’s name sat at the right end of the real axis, on top of
            the "Re" the axis labels put there, and the axis labels paint
            last. It moves to the top of the circle, which nothing else
            occupies. */}
        <text x={cx-1.414*sc-6} y={cy-1.414*sc-4} fontSize={figPx(11.8, figK, 14.5)} fontWeight="bold" fontFamily="DM Mono" fill={dark?"#9e9080":"#4a4540"}>|z|=2</text>
        {/* The bound is the viewBox, not an arbitrary 3: at |re| > 3 the
            first point to leave the circle was dropped on both escaping
            presets, so the path stopped ON the circle and the escape, which
            is what the figure is for, was never drawn. */}
        {pts.slice(0,Math.min(pts.length,8)).map((pt,i)=>{
          if(i===0)return null
          const pv=pts[i-1]
          if(Math.abs(pt.re)>W/(2*sc)||Math.abs(pt.im)>H/(2*sc))return null
          return <line key={i}
            x1={cx+pv.re*sc} y1={cy-pv.im*sc}
            x2={cx+pt.re*sc} y2={cy-pt.im*sc}
            stroke={bounded?pal.sage:"#A32D2D"} strokeWidth={1.2} opacity={0.6}/>
        })}
        {pts.slice(1,Math.min(pts.length,8)).map((pt,i)=>{
          if(Math.abs(pt.re)>W/(2*sc)||Math.abs(pt.im)>H/(2*sc))return null
          return <circle key={i} cx={cx+pt.re*sc} cy={cy-pt.im*sc} r={3}
            fill={bounded?pal.sage+"99":"#A32D2D99"}/>
        })}
        <circle cx={cx+c_re*sc} cy={cy-c_im*sc} r={7}
          fill={bounded?pal.sage:"#A32D2D"} stroke="#fff" strokeWidth={1.5}/>
        <text x={cx+c_re*sc+11} y={cy-c_im*sc-6} fontSize={figPx(14.6, figK, 18)} fontFamily="DM Mono"
          fill={bounded?pal.sage:"#A32D2D"} fontWeight={700}>c</text>
        {/* The numbers go on last: an SVG has no z-index, so drawn
            where the axes are they end up under the curve. */}
        <Axes ox={cx} oy={cy} W={W} H={H} sx={sc} sy={sc} dark={dark} xLabel="Re" yLabel="Im" minPx={40} part="labels"/>
      </svg>

      <motion.div key={String(bounded)} initial={{scale:0.9,opacity:0}} animate={{scale:1,opacity:1}}
        style={{textAlign:"center",marginTop:"0.7rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",
          color:TXT(bounded?pal.sageT:"#A32D2D", dark),fontWeight:800,lineHeight:1.35}}>
          {bounded?tr("Bounded: c is in the set", "Limitato: c è nell'insieme"):tr("Escapes: c is outside the set", "Scappa: c è fuori dall'insieme")}
        </div>
        {/* This is the live count the verdict above it rests on, so it
            clears the 1.15rem body floor. */}
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:700,color:pal.ink2,marginTop:"0.25rem"}}>{tr(<>
          after </>, <>dopo </>)}{Math.min(pts.length-1,12)}{tr(<> iterations of z → z²+c
        </>, <> iterazioni di z → z²+c</>)}</div>
      </motion.div>
    </motion.div>

    {phase>=1&&(
      <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}} style={{marginBottom:"0.9rem"}}>
        {/* `quick`: three lines of arithmetic and done. */}
        {/* Performing its first step is the same step the prompt below walks out in
            full, so the hand-over would be answering its own question. */}
        <SlideMCQ dark={dark} topic={tr("Tracing the orbit of c = 0", "Seguire l'orbita di c = 0")} flavour="quick"
          coachTip={tr("Try the claim out on the sliders before you commit to it. One counterexample is enough to settle any of these four.", "Prova l'affermazione sugli slider prima di impegnarti. Basta un controesempio per decidere ciascuna di queste quattro.")}
          /* The ask names the two things the answer has to carry, so option
             B, "c = 0 is real, so the orbit stays real", is visibly not an
             answer to it rather than an unlucky one. A prompt ending on "What
             happens?" leaves B a perfectly true description of what happens,
             and the question with two defensible answers. It is also what
             Pi’s line about real and bounded being separate properties is
             there to be about. */
          prompt={<>{tr(<>Trace <strong>c = 0</strong> by hand: z₀ = 0, then z₁ = 0²+0, then z₂ = z₁²+0, and on. Where does that orbit end up, and is c = 0 in the set?</>, <>Segui a mano <strong>c = 0</strong>: z₀ = 0, poi z₁ = 0²+0, poi z₂ = z₁²+0, e così via. Dove finisce quell'orbita, e c = 0 è nell'insieme?</>)}</>}
          options={[tr("0→0→0→… it never moves, so c=0 is in the set", "0→0→0→… non si muove mai, quindi c=0 è nell'insieme"),tr("c=0 is real, so the orbit stays real", "c=0 è reale, quindi l'orbita resta reale"),tr("The orbit creeps upwards and escapes after many steps", "L'orbita sale piano piano e scappa dopo molti passi"),tr("z→z²+0=z², which grows without bound from z₀=0", "z→z²+0=z², che cresce senza limiti partendo da z₀=0")]}
          correct={0}
          wrongNotes={[
            null,
            tr("The orbit does stay real, and that is not what decides it. Plenty of real c escape: c = 2 gives 0, 2, 6, 38 and away. Staying real and staying bounded are two different things.", "L'orbita resta davvero reale, e non è quello che lo decide. Molti c reali scappano: c = 2 dà 0, 2, 6, 38 e via. Restare reale e restare limitato sono due cose diverse."),
            tr("Run it by hand: 0² + 0 is 0, and 0² + 0 is 0 again. Nothing creeps, because every step squares a zero and adds a zero.", "Fallo a mano: 0² + 0 fa 0, e 0² + 0 fa di nuovo 0. Niente sale piano piano, perché ogni passo eleva al quadrato uno zero e somma uno zero."),
            tr("The rule is right and the starting point is being left out. z₀ is 0, and 0² is 0. Squaring only grows a number when it is bigger than 1.", "La regola è giusta e si sta lasciando fuori il punto di partenza. z₀ è 0, e 0² è 0. Elevare al quadrato fa crescere un numero solo quando è più grande di 1."),
          ]}
          hint={tr("Work out z₁ from z₀ = 0, then ask whether z₂ has any way of coming out different from z₁. Whatever this orbit is doing by the second step, it is doing forever.", "Calcola z₁ da z₀ = 0, poi chiediti se z₂ ha un qualunque modo di venire diverso da z₁. Qualunque cosa faccia quest'orbita al secondo passo, la fa per sempre.")}
          explanation={<>
            <ExFacts dark={dark} accent={pal.sand} items={[
              {term:"c = 0", read:tr("never moves, 0 → 0 → 0 → …, a fixed point and the simplest bounded orbit there is.", "non si muove mai, 0 → 0 → 0 → …, un punto fisso e l'orbita limitata più semplice che ci sia."), color:pal.sageT},
              {term:"c = 0.5+0.5i", read:tr("escapes in a few steps, the very same formula with a different value of c.", "scappa in pochi passi, la stessa identica formula con un valore diverso di c."), color:pal.warmT},
            ]}/>
            <ExNote dark={dark} accent={pal.warm} label={tr("Why this is the point", "Perché è questo il punto")}>{tr(<>
              The set is every c that stays bounded, and all that structure lives on its <strong>boundary</strong>, the edge between staying and escaping: <strong>infinite complexity from one rule.</strong></>, <>L'insieme è ogni c che resta limitato, e tutta quella struttura vive sul suo <strong>confine</strong>, il bordo tra restare e scappare: <strong>complessità infinita da una regola sola.</strong></>)}
            </ExNote>
          </>}
          takeaway={<>{tr(<>The rule is the same everywhere. All the structure comes from which starting point you hand it, not from the formula being complicated.</>, <>La regola è la stessa dappertutto. Tutta la struttura viene da quale punto di partenza le dai, non da una formula complicata.</>)}</>}
          onDone={()=>setAns(0)}
          onAnswer={v=>{if(v){pi.clearWrong()}else{pi.bumpWrong(tr("Try the same trace with c = 2: 0, 2, 6, 38, gone. Real the whole way, which is what “stays real” is worth here.", "Prova lo stesso percorso con c = 2: 0, 2, 6, 38, sparito. Reale per tutto il tragitto, che è quanto vale qui “resta reale”."))}}}
    />
      </motion.div>
    )}

    {ok&&(
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
        <LevelBadge dark={dark} label={tr("🌀 Mandelbrot: z→z²+c · infinite complexity, one rule", "🌀 Mandelbrot: z→z²+c · complessità infinita, una regola")}/>
        <Next dark={dark} onClick={next} label={tr("The theorem that closes algebra →", "Il teorema che chiude l'algebra →")}/>
      </motion.div>
    )}
  </>
}

// ── Cx_S8: the Fundamental Theorem, the climax ────────────────────────────────
function Cx_S8A({next, dark}) {
  const pal = P(dark)
  // The second half of the slide is asked for rather than scrolled into.
  const [shown, setShown] = useState(false)
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  return <>
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:tr("How many roots does a polynomial have? Until this slide the honest answer was: it depends. After it, it never depends again.", "Quante radici ha un polinomio? Fino a questa slide la risposta sincera era: dipende. Dopo, non dipende mai più.") },
    ]}/>
    {/* Hero */}
    <motion.div initial={{opacity:0,y:-12}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={pal.sand}>{tr(<>The Fundamental Theorem</>, <>Il teorema fondamentale</>)}</SlideEyebrow>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.9rem,8vw,2.6rem)",fontWeight:800,letterSpacing:"-0.015em",
        color:pal.warmT,lineHeight:1.22,marginBottom:"0.5rem"}}>{tr(<>
        ℂ closes algebra.
      </>, <>ℂ chiude l'algebra.</>)}</div>
      {/* The closing slide stated its verdict before saying what it was the
          verdict ON. Eight slides have been spent adding one number and
          finding out what the room it opened contains; this is the sentence
          that says the room is exactly the right size and the chapter can
          stop. */}
      {/* The paragraph counted slides from the first to this one and
          credited the reader with having drawn the Mandelbrot set, which
          nobody does: the playground there plots one orbit. The chapter and
          the theorem have names, and the list says what the rule carves out
          rather than who carved it. */}
      {/* AND IT STILL LISTED THE CHAPTER BACK. "Rotation, the plane, the two
          addresses, powers, roots, the set one rule carves out of the
          plane" is the contents page of the eight slides the reader has
          just finished. The sentence works without it, and what it is
          really about is the debt the chapter opened with: every earlier
          number system was invented because something had no answer. */}
      <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.8,marginBottom:"0.9rem"}}>{tr(<>
        All of it came out of one decision: let a number square to{" "}
        <b style={{color:pal.warmT}}>−1</b>. Every number system before this one was built the
        same way, to answer something that had no answer, and every one of them left a question
        open for the next.
        </>, <>Tutto è venuto da una sola decisione: lasciare che un numero abbia quadrato <b style={{color:pal.warmT}}>−1</b>. Ogni sistema di numeri prima di questo è stato costruito allo stesso modo, per rispondere a qualcosa che non aveva risposta, e ognuno ha lasciato una domanda aperta per il successivo.</>)}{/* "The theorem below is the one that says this is the last time,
            and why" closed this paragraph: an announcement of the card
            directly under it, which states the theorem, and of the line
            after that card, which says x² = −1 "was the last one". A
            heading that promises what the next heading will say is the
            cheapest line on any slide. */}
      </div>
    </motion.div>

    {/* Fundamental Theorem */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.25,duration:0.4}}
      style={{borderRadius:12,overflow:"hidden",marginBottom:"1rem",
        border:`2px solid ${pal.warm}44`}}>
      <div className="kaus-cardx" style={{background:dark?"rgba(200,96,42,0.12)":"rgba(200,96,42,0.11)",
        padding:"1rem 1.3rem"}}>
        {/* The theorem itself is the biggest thing in its own card. */}
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",
          color:pal.warmT,fontWeight:800,letterSpacing:"0.1em",textTransform:"uppercase",
          marginBottom:"0.5rem"}}>{tr(<>
          Fundamental Theorem of Algebra
        </>, <>Teorema fondamentale dell'algebra</>)}</div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"2rem",
          color:pal.ink,lineHeight:1.3,marginBottom:"0.5rem",fontWeight:800,
          letterSpacing:"-0.02em"}}>{tr(<>
          Degree n → <span style={{color:pal.warmT}}>exactly n roots</span> in ℂ.
        </>, <>Grado n → <span style={{color:pal.warmT}}>esattamente n radici</span> in ℂ.</>)}</div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
          color:pal.ink,lineHeight:1.8}}>{tr(<>
          The hard half is that <strong style={{color:pal.warmT}}>one</strong> root always
          exists. The count then comes for free: each root you find lets you divide out a factor
          (z − root), which lowers the degree by one, so n roots is that one theorem applied n
          times until nothing is left.
          <br/>
          Over <strong style={{color:pal.warmT}}>ℝ</strong>: x²+1=0 has no solution.{" "}
          Over <strong style={{color:pal.sageT}}>ℂ</strong>: it has 2, because it is a
          quadratic and the count is the degree.
        </>, <>La metà difficile è che <strong style={{color:pal.warmT}}>una</strong> radice esiste sempre. Il conteggio poi viene gratis: ogni radice che trovi ti permette di dividere via un fattore (z − radice), che abbassa il grado di uno, quindi n radici sono quell'unico teorema applicato n volte finché non resta niente.<br/>Su <strong style={{color:pal.warmT}}>ℝ</strong>: x²+1=0 non ha soluzioni. Su <strong style={{color:pal.sageT}}>ℂ</strong>: ne ha 2, perché è di secondo grado e il conteggio è il grado.</>)}</div>
        {/* Came down from slide 2, where it was the headline of a block
            announcing this theorem nine slides early. The slide opens by
            saying the theorem is the one that means you never make that
            decision again, which is the same point said abstractly; this is
            it said plainly, and it belongs against the statement. */}
        <div style={{marginTop:"0.75rem",fontFamily:"'Fraunces',serif",fontSize:"1.4rem",
          fontWeight:800,color:pal.ink,lineHeight:1.5,letterSpacing:"-0.012em"}}>{tr(<>
          x² = −1 was not one awkward equation that needed patching. It was the{" "}
          <span style={{color:pal.sandT}}>last</span> one: whatever the degree, whatever the
          coefficients, no equation ever again sends you hunting for a new kind of number.
        </>, <>x² = −1 non era un'equazione scomoda da rattoppare. Era l'<span style={{color:pal.sandT}}>ultima</span>: qualunque sia il grado, qualunque siano i coefficienti, nessuna equazione ti manderà mai più a caccia di un nuovo tipo di numero.</>)}</div>
      </div>

      {/* NOTHING TO PRESS ON 393 WORDS. handson reported this slide as one
          of twenty-one with no control on it at all but the way out, and it
          is the longest of them. It is two things to read, not one: the
          theorem with its three paragraphs, and then what the theorem does
          to the quadratic formula the reader already has. The second waits
          for the press. */}
      <ContinueButton dark={dark} done={shown} onClick={()=>setShown(true)}
        color={pal.sage} label={tr("The discriminant that used to end the road", "Il discriminante che prima chiudeva la strada")}/>

      {shown&&<>
      {/* THE CHAPTER NEVER ONCE SOLVED A QUADRATIC WITH A NEGATIVE
          DISCRIMINANT, and the practice pool asks for a root of x²+2x+5.
          The theorem above promises the two roots exist; this is the half
          minute it takes to see them, and it closes the loop with Quadratic
          Equations, where a negative discriminant was the end of the road.
          It also pays off the conjugate: a and b come out of the same
          formula with one ± in front of the i, so complex roots can only
          ever arrive in mirrored pairs. Checked: Δ = 4 − 20 = −16, √−16 =
          4i, x = (−2 ± 4i)/2 = −1 ± 2i, and (−1+2i)² + 2(−1+2i) + 5 =
          (1 − 4i − 4) + (−2 + 4i) + 5 = 0. */}
      <div className="kaus-cardx" style={{borderRadius:16,padding:"1.1rem 1.2rem",marginBottom:"0.9rem",
        border:`2px solid ${pal.sage}`,background:dark?`${pal.sage}12`:`${pal.sage}08`}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
          letterSpacing:"0.09em",textTransform:"uppercase",color:TXT(pal.sageT, dark),
          marginBottom:"0.4rem"}}>{tr(<>
          what that does to the formula you already have
        </>, <>che cosa fa alla formula che hai già</>)}</div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
          lineHeight:1.78,marginBottom:"0.55rem"}}>{tr(<>
          In Quadratic Equations a negative discriminant was where the road ended: the square
          root had no number to give back, so the curve missed the axis and that was the whole
          answer. Nothing about the formula was broken. It was asking for{" "}
          <span style={{fontFamily:"'DM Mono',monospace"}}>√−16</span>, and now that is an
          address rather than an error.
        </>, <>Nelle Equazioni di secondo grado un discriminante negativo era dove finiva la strada: la radice quadrata non aveva nessun numero da restituire, quindi la curva mancava l'asse e quella era tutta la risposta. Nella formula non c'era niente di rotto. Chiedeva <span style={{fontFamily:"'DM Mono',monospace"}}>√−16</span>, e ora quello è un indirizzo invece che un errore.</>)}</div>
        <div style={{textAlign:"center",fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",
          fontWeight:800,color:TXT(pal.sageT, dark),lineHeight:1.6,margin:"0 0 0.55rem",
          overflowWrap:"anywhere"}}>
          x² + 2x + 5 = 0
          <div>Δ = 4 − 20 = −16, so √Δ = 4i</div>
          <div>x = (−2 ± 4i) / 2 = −1 ± 2i</div>
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
          lineHeight:1.78}}>{tr(<>
          Look at what the ± did: the two roots differ only in the sign of the imaginary part,
          which makes them each other’s{" "}
          <b style={{color:TXT(pal.sageT, dark)}}>conjugate</b>, one the mirror of the other
          across the real line.
          </>, <>Guarda che cosa ha fatto il ±: le due radici differiscono solo nel segno della parte immaginaria, il che le rende l'una il <b style={{color:TXT(pal.sageT, dark)}}>coniugato</b> dell'altra, una lo specchio dell'altra rispetto alla retta reale.</>)}{/* "That is not a coincidence of these numbers, and the ± is not
              the reason: this slide uses the same fact on the quartic
              below, where there is no ± anywhere" stood here, which is an
              announcement that the next paragraph is about to give the
              reason. The next paragraph gives the reason. */}
        </div>
        {/* THE MIRROR, DRAWN. Two roots that differ only in the sign of the
            imaginary part are two dots either side of the real line, and
            this chapter has spent eight slides teaching the reader to read
            exactly that picture. */}
        <svg viewBox="0 0 330 132" role="img"
          aria-label={tr("The complex plane with the two roots marked: minus one plus two i above the real line, and minus one minus two i the same distance below it, mirror images across the line.", "Il piano complesso con le due radici segnate: meno uno più due i sopra la retta reale, e meno uno meno due i alla stessa distanza sotto, immagini speculari rispetto alla retta.")}
          style={{width:"100%",maxWidth:340,display:"block",margin:"0.55rem auto 0"}}>
          <line x1="16" y1="66" x2="314" y2="66" stroke={pal.bdr} strokeWidth="1.5"/>
          <line x1="150" y1="10" x2="150" y2="122" stroke={pal.bdr} strokeWidth="1.5"/>
          <line x1="110" y1="26" x2="110" y2="106" stroke={pal.sage} strokeWidth="1.5"
            strokeDasharray="4 4" opacity="0.8"/>
          <circle cx="110" cy="26" r="6" fill={pal.sage}/>
          <circle cx="110" cy="106" r="6" fill={pal.sage}/>
          <text x="118" y="22" fontSize="17" fontWeight="800" fontFamily="'DM Mono',monospace"
            fill={TXT(pal.sageT, dark)}>−1 + 2i</text>
          <text x="118" y="118" fontSize="17" fontWeight="800" fontFamily="'DM Mono',monospace"
            fill={TXT(pal.sageT, dark)}>−1 − 2i</text>
        </svg>
        {/* Fifteen lines in one block. The observation and the reason are
            two beats, and the reason is the one that generalises. */}
        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.72,marginTop:"0.55rem"}}>{tr(<>
          Flip the sign of every i in a polynomial whose coefficients are real and those
          coefficients do not notice, because there is no i in them. So a root and its mirror
          satisfy the same equation, and complex roots of a real polynomial arrive in pairs at
          any degree.
        </>, <>Cambia il segno di ogni i in un polinomio a coefficienti reali e quei coefficienti non se ne accorgono, perché in loro non c'è nessuna i. Quindi una radice e il suo specchio soddisfano la stessa equazione, e le radici complesse di un polinomio reale arrivano a coppie a qualunque grado.</>)}</div>
      </div>
      </>}
      {/* NO HAND-OVER BAR ON THE FOOT OF THE THEOREM CARD. It read "now
          call the real root count on each of these", and the line directly
          above the four rows says the same thing more exactly, so the set
          was introduced twice in three elements with Pi saying it a third
          time in between. The instruction belongs next to the rows it
          governs; the theorem card ends on the theorem. */}
    </motion.div>
    <Next dark={dark} onClick={next} label={tr("Count the roots yourself →", "Conta tu le radici →")}/>
  </>
}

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
  // The four root-count guesses ARE this slide’s questions and they reported
  // nothing, so the verdict below them was a component that could never
  // render. One tally per row, marked on every attempt.
  const rowTally = [useSlideTally(),useSlideTally(),useSlideTally(),useSlideTally()]
  const allRevealed = revealed.size === 4

  // THE FOUR ROWS ASKED THE QUESTION THE THEOREM TWO CARDS ABOVE THEM
  // ANSWERS. "Degree n → exactly n roots in ℂ" settles every row at once,
  // and the line under it, "x²+1=0 has no solution over ℝ, always exactly 2
  // over ℂ", settled the first row twice over, by name. The theorem keeps
  // its cards and the rows ask the thing it is silent about: how many of
  // those n roots a reader could find on the real line. z²+1 is the one
  // equation the card names, so the opening row is a quadratic the card does
  // not mention, and one whose roots are both real, since a chapter spent
  // leaving ℝ has to say somewhere that ℝ never left ℂ.
  const polys = [
    {eq:"z² − 4 = 0", degree:2, realRoots:2,
     roots:["2","−2"], col:pal.warm,
     insight:tr("Both roots are real, and a real number is a complex number with b = 0. Two in ℂ, two of them on the line.", "Entrambe le radici sono reali, e un numero reale è un numero complesso con b = 0. Due in ℂ, due sulla retta.")},
    {eq:"z³ − 1 = 0", degree:3, realRoots:1,
     roots:["1",<>e<sup>2πi/3</sup></>,<>e<sup>4πi/3</sup></>], col:pal.sage,
     // The equilateral triangle is the one hunted two slides back, on the
     // roots-of-unity slide, and not on the Mandelbrot slide immediately
     // before this one. A reference that sends the reader to the wrong place
     // is worse than none.
     insight:tr("One root is real, the other two are not. Three in ℂ either way. The triangle you hunted on the roots-of-unity slide.", "Una radice è reale, le altre due no. Tre in ℂ in ogni caso. Il triangolo che hai cercato nella slide sulle radici dell'unità.")},
    {eq:"z⁴ + 4 = 0", degree:4, realRoots:0,
     roots:["1+i","1−i","−1+i","−1−i"], col:pal.sand,
     insight:tr("Not one of the four is real, and there are still exactly four. The degree never lies.", "Nessuna delle quattro è reale, e sono comunque esattamente quattro. Il grado non mente mai.")},
    {eq:"z⁵ − 1 = 0", degree:5, realRoots:1,
     roots:["1",<>e<sup>2πi/5</sup></>,<>e<sup>4πi/5</sup></>,<>e<sup>6πi/5</sup></>,<>e<sup>8πi/5</sup></>], col:"#7b5ea7",
     insight:tr("A regular pentagon on the unit circle, and exactly one of its five vertices sits on the real axis.", "Un pentagono regolare sulla circonferenza unitaria, e esattamente uno dei suoi cinque vertici sta sull'asse reale.")},
  ]

  function guess(polyIdx,n){
    const {realRoots}=polys[polyIdx]
    if(guesses[polyIdx]===realRoots)return // locked once correct, else retry
    setGuesses(g=>({...g,[polyIdx]:n}))
    const right = n===realRoots
    rowTally[polyIdx].mark(right)
    playSound(right?"discover":"wrong")
    // randomVariant WRITES to the ref it is handed, which is how the
    // anti-repeat works, so it is rolled once out here. React is free to run
    // an updater more than once for one setState, which advances the shared
    // cursor twice and can hand the row a different line from the one the
    // cursor then remembers, the exact failure the shared ref pair prevents.
    const line = variantFor("m13s8", right, right ? slideCorrectRef : slideWrongRef)
    setReactions(r=>({...r,[polyIdx]: line}))
    if(right) setRevealed(r=>{const nr=new Set(r);nr.add(polyIdx);return nr})
  }

  return <>
    {/* PI OPENS THE PAIR ON THE SLIDE BEFORE. The theorem and the counting
        are two slides now; the beat went with the theorem, and saying it
        again here is the same sentence twice in a row. */}
    {/* AND THE NAME WENT WITH IT TOO. The eyebrow and the headline of this
        slide left with the theorem, so a reader arriving here met Pi's
        instruction and four polynomials with nothing saying what screen
        they were on: the only slide in the chapter with no name. */}
    <SlideEyebrow dark={dark} color={pal.sand}>{tr(<>Count them yourself</>, <>Contale tu</>)}</SlideEyebrow>
    <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.5rem,6vw,1.9rem)",fontWeight:800,
      color:pal.ink,lineHeight:1.22,margin:"0.4rem 0 1.1rem"}}>{tr(<>
      Four polynomials. <span style={{color:pal.warmT}}>The count is already settled.</span></>, <>Quattro polinomi. <span style={{color:pal.warmT}}>Il conteggio è già deciso.</span></>)}
    </div>

    {/* Polynomial guessing game */}
    {/* The module’s last challenge gets ONE header and ONE hand-over for the
        whole set rather than four, because four rows are mounted at once and
        four autoSpeak avatars would fight each other for the voice channel,
        the same collision SlideIntro documents above. With no banner, four
        guess rows simply appear under the theorem card with nothing marking
        the switch from reading to being tested. `last` is literal here:
        nothing else on this topic follows. */}
    {/* Pi beside the hand-over and nothing else: no banner, no flavour
        headline, no topic pill. The four rows below are plainly a set of
        questions, and Pi hands over a way in rather than restating the ask
        that is printed under the bubble. */}
    {/* ONE INSTRUCTION FOR THE WHOLE SET, beside Pi, who reads it aloud.
        It used to be two things: a Coach Pi bubble with an avatar and a
        tail saying how to answer, and the ask printed underneath it, so a
        reader met the same instruction twice in two voices. One line now,
        and Pi says it rather than introduces it. */}
    <div style={{display:"flex",gap:"0.6rem",alignItems:"flex-start",marginBottom:"0.9rem"}}>
      <span style={{flexShrink:0,marginTop:"0.1rem"}}>
        <Coach mood="challenge" size={40} showBubble={false} autoSpeak speakOnVisible dark={dark}
          message={tr("The theorem has already fixed how many roots each one has. Nothing here needs solving. Sketch each curve and count where it crosses the horizontal axis. Every root you cannot see there is off the line.", "Il teorema ha già fissato quante radici ha ciascuno. Qui non c'è niente da risolvere. Abbozza ogni curva e conta dove attraversa l'asse orizzontale. Ogni radice che lì non vedi sta fuori dalla retta.")}/>
      </span>
      <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.6,flex:1,minWidth:0,
        paddingLeft:"0.75rem",borderLeft:`3px solid ${pal.sand}55`}}>{tr(<>
        The theorem has already fixed how many roots each one has in ℂ. Nothing here needs
        solving: sketch each curve, count where it crosses the horizontal axis, and say how
        many of its roots you could find on the real line. Every root you cannot see there
        is off the line.
      </>, <>Il teorema ha già fissato quante radici ha ciascuno in ℂ. Qui non c'è niente da risolvere: abbozza ogni curva, conta dove attraversa l'asse orizzontale, e di' quante delle sue radici potresti trovare sulla retta reale. Ogni radice che lì non vedi sta fuori dalla retta.</>)}</div>
    </div>
    <div style={{display:"flex",flexDirection:"column",gap:"0.8rem",marginBottom:"1rem"}}>
      {polys.map(({eq,degree,realRoots,roots,col,insight},i)=>{
        const myGuess=guesses[i], isRevealed=revealed.has(i)
        return(
          <motion.div key={i}
            initial={{opacity:0,x:-12}} animate={{opacity:1,x:0}}
            transition={{delay:0.3+i*0.07,duration:0.35}}
            style={{borderRadius:12,border:`2px solid ${isRevealed?col:pal.bdr}`,
              overflow:"hidden",transition:"border-color 0.4s",
              boxShadow:isRevealed?(dark?`0 4px 20px ${col}33`:`0 4px 16px ${col}22`):"none"}}>
            <div className="kaus-cardx" style={{padding:"1rem 1.2rem",
              background:isRevealed?dark?`${col}18`:`${col}09`
                :dark?"rgba(255,255,255,0.03)":"rgba(0,0,0,0.02)",
              transition:"background 0.4s"}}>
              {/* Equation: large */}
              {/* The equation being judged is the hero of its row. */}
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"2rem",
                color:TXT(col, dark),fontWeight:800,marginBottom:"0.6rem",letterSpacing:"-0.02em"}}>
                {eq}
              </div>
              {/* THE QUESTION USED TO BE DELETED BY ITS OWN ANSWER. A right
                  pick swapped the whole asking branch out for the reveal, and
                  where a wrong note was open that branch was the taller of
                  the two, so answering correctly made the page SHRINK by
                  about 330px and threw the reader backwards. The question and
                  the row of numbers stay, with the row frozen and the pick
                  marked, and the reveal is appended underneath. The card only
                  ever grows. */}
              <>
                <>
                  {/* "(read the degree off it first)" used to hang off all
                      four of these, which is the same instruction printed
                      four times down one screen. It is said once, above the
                      set.

                      AND SO DID THE QUESTION. "How many of its roots are
                      real?" sat on every card under every equation, which
                      is the same sentence four times on one screen, under
                      an instruction that had already asked it once for the
                      whole set. The equation and the row of numbers under
                      it say what to do without being told again. */}
                  {/* AND THE ROW OF NUMBERS IS THE SAME ROW FOUR TIMES. The
                      equation above it is what makes each one a different
                      question, and a reader moving by tab had four rows of
                      "0, 1, 2" with no equation attached to any of them.
                      The row carries the equation as its name. */}
                  <div role="group" aria-label={tr(`how many roots of ${eq} are real`, `quante radici di ${eq} sono reali`)}
                    style={{display:"flex",gap:"0.5rem",flexWrap:"wrap"}}>
                    {/* 0 to the degree, since the theorem has already
                        fixed the total and no polynomial can have more real
                        roots than that. The old range ran to degree+1, which
                        was a deliberately impossible option when the
                        question was the total itself. */}
                    {[0,1,2,3,4,5].filter(n=>n<=degree).map(n=>{
                      const sel=myGuess===n
                      const wrongSel = sel && myGuess!==realRoots
                      const isAnswer = isRevealed && n===realRoots
                      return <motion.button key={n} disabled={isRevealed}
                        whileHover={isRevealed?{}:{scale:1.08,y:-2}} whileTap={isRevealed?{}:{scale:0.88}}
                        onClick={()=>guess(i,n)}
                        style={{padding:"0.6rem 1.2rem",borderRadius:12,border:"none",
                          fontFamily:"'Fraunces',serif",fontSize:"1.4rem",
                          fontWeight:(sel||isAnswer)?700:400,
                          cursor:isRevealed?"default":"pointer",
                          opacity:isRevealed&&!isAnswer?0.38:1,
                          background:isAnswer?col:wrongSel?"#A32D2D":sel?col:dark?"rgba(255,255,255,0.08)":"rgba(0,0,0,0.05)",
                          color:TXT((sel||isAnswer)?"#fff":pal.ink, dark),
                          transition:"background 0.15s"}}>{n}</motion.button>
                    })}
                  </div>
                  {!isRevealed&&myGuess!==undefined&&myGuess!==realRoots&&(
                    <motion.div initial={{opacity:0,y:-4}} animate={{opacity:1,y:0}}
                      style={{marginTop:"0.7rem",padding:"0.7rem 0.9rem",borderRadius:12,
                        background:dark?"rgba(163,45,45,0.15)":"rgba(163,45,45,0.11)",
                        border:"2px solid #A32D2D"}}>
                      <div style={{marginBottom:"0.5rem"}}>
                        <Coach mood="wrong" message={reactions[i]||tr("Not quite", "Non proprio")} size={36} showBubble={true} autoSpeak dark={dark}/>
                      </div>
                      {/* This points at the one thing the count depends
                          on. Printing the answer and then saying "Try
                          again" leaves the retry with nothing in it but
                          clicking the number just given. Mirror pairs narrow
                          the buttons to every second one without settling
                          which of them it is. */}
                      <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.7}}>{tr(<>
                        Roots off the real line come in{" "}
                        <b style={{color:TXT(col, dark)}}>mirror pairs</b>: a+bi and a−bi are
                        either both roots or neither is. So the real ones are the degree minus
                        an even number, which rules out every second button here before you
                        solve anything.
                      </>, <>Le radici fuori dalla retta reale arrivano a <b style={{color:TXT(col, dark)}}>coppie speculari</b>: a+bi e a−bi sono o entrambe radici o nessuna delle due. Quindi quelle reali sono il grado meno un numero pari, il che esclude un pulsante sì e uno no prima di risolvere qualunque cosa.</>)}</div>
                    </motion.div>
                  )}
                </>
                {isRevealed&&(
                <motion.div initial={{opacity:0,y:4}} animate={{opacity:1,y:0}}
                  style={{marginTop:"0.8rem",paddingTop:"0.8rem",
                    borderTop:`1.5px dashed ${col}55`}}>
                  <div style={{display:"flex",gap:"0.5rem",flexWrap:"wrap",marginBottom:"0.6rem"}}>
                    {roots.map((root,j)=>(
                      <div key={j} style={{background:dark?`${col}25`:`${col}12`,
                        border:`1.5px solid ${col}`,borderRadius:9,
                        padding:"0.3rem 0.8rem",
                        fontFamily:"'Fraunces',serif",fontSize:"1.4rem",
                        color:TXT(col, dark),fontWeight:800}}>
                        {root}
                      </div>
                    ))}
                  </div>
                  <div style={{marginBottom:"0.4rem"}}>
                    <Coach mood="correct" message={reactions[i]||tr("That’s the one.", "È quella.")} size={36} showBubble={true} autoSpeak dark={dark}/>
                  </div>
                  <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
                    color:pal.ink,lineHeight:1.7}}>{insight}</div>
                </motion.div>
                )}
              </>
            </div>
          </motion.div>
        )
      })}
    </div>

    {/* THE FINE PRINT AND THE HISTORY CAME OFF THE THEOREM CARD. Between
        the statement of the theorem and the four equations it is tested on
        sat two hundred words about Gauss's incomplete proof, Ostrowski,
        Argand and counting with multiplicity: all of it worth reading, none
        of it needed in order to count real roots, and all of it standing
        between the reader and the only thing on the slide they could do.
        The theorem card now ends on the theorem. */}
    <div style={{marginTop:"1.9rem",marginBottom:"0.6rem"}}>
      <SlideEyebrow dark={dark} color={pal.sand}>{tr(<>The fine print, and who actually proved it</>, <>Le clausole in piccolo, e chi l'ha dimostrato davvero</>)}</SlideEyebrow>
    </div>
        {/* "Gauss proved it in 1799" is what every textbook says and it is
            not quite what happened. This chapter has already stopped twice
            to say which steps are proved and which are only watched, so it
            does not get to wave this one through, and the real story is
            better anyway: the theorem that closes the number system was
            closed last, by the same outsider who gave √−1 its direction. */}
        <div style={{marginTop:"0.8rem",fontSize:"1.2rem",color:pal.ink2,lineHeight:1.8,
          borderLeft:`3px solid ${pal.bdr}`,paddingLeft:"0.9rem"}}>
          {/* THE YEAR WAS WRONG, OR AT LEAST CONTESTED, AND THE SLIDE STATED
              IT FLATLY. It read "the first airtight proof came in 1806", which
              is the year Argand published the geometric essay that gave √−1 a
              direction. The proof is in a different paper, Réflexions sur la
              nouvelle théorie d'analyse, and the sources do not agree on the
              date: Wikipedia's article on the theorem says 1806, its article
              on Argand says 1814 and names the 1806 publication as the essay
              on the diagram. A chapter that teaches somebody to ask what
              would have to be true does not get to print the contested
              number as if it were settled, so the sentence says what is not
              in dispute: later, and in a separate paper. */}
          {/* Two beats, and they were one 79-word block: the famous proof
              has a hole in it, and the one that holds came from an amateur.
              The second is the surprise, and it was arriving while the
              reader was still counting the dates in the first. */}
          <div>{tr(<>The proof everybody names is not the proof that worked. Gauss’s 1799 proof
            leaned on a fact about curves that nobody had established, and the hole in it
            stayed open until Ostrowski closed it in 1920.</>, <>La dimostrazione che tutti citano non è quella che ha funzionato. La dimostrazione di Gauss del 1799 si appoggiava a un fatto sulle curve che nessuno aveva stabilito, e quel buco è rimasto aperto finché Ostrowski non l'ha chiuso nel 1920.</>)}</div>
          <div style={{marginTop:"0.55rem"}}>{tr(<>The first proof generally accepted as complete
            came from <strong style={{color:pal.sageT}}>Jean-Robert Argand</strong>, who was
            not a professional mathematician at all, and who is the same Argand that gave
            √−1 a direction in 1806, in a separate paper a few years before the proof.</>, <>La prima dimostrazione accettata in generale come completa venne da <strong style={{color:pal.sageT}}>Jean-Robert Argand</strong>, che non era affatto un matematico di professione, ed è lo stesso Argand che nel 1806 aveva dato una direzione a √−1, in un altro articolo qualche anno prima della dimostrazione.</>)}</div>
        </div>

        {/* "Exactly n roots, no exceptions" is only true when roots are
            counted with multiplicity: (z−1)² = 0 has degree 2 and one
            distinct root. The caveat is not a footnote, it is the reason the
            theorem can be an equality at all, and it connects straight back
            to the factor theorem in the Polynomials chapter. The line saying
            what the theorem buys the reader goes with it. */}
        <div style={{marginTop:"0.9rem",padding:"0.85rem 1rem",borderRadius:12,
          borderLeft:`5px solid ${pal.sand}`,background:dark?`${pal.sand}18`:`${pal.sand}0d`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
            letterSpacing:"0.1em",textTransform:"uppercase",color:pal.sandT,marginBottom:"0.3rem"}}>{tr(<>
            The one word in the statement doing work
          </>, <>L'unica parola dell'enunciato che conta davvero</>)}</div>
          <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.8}}>{tr(<>
            The n counts <b style={{color:pal.sandT}}>with multiplicity</b>. (z−1)² = 0 has one
            distinct root used twice, so the count is still 2. The useful phrasing: every
            degree-n polynomial splits all the way into{" "}
            <b style={{color:pal.sandT}}>n linear factors</b> over ℂ, never getting stuck.
          </>, <>L'n conta <b style={{color:pal.sandT}}>con molteplicità</b>. (z−1)² = 0 ha una sola radice distinta usata due volte, quindi il conteggio è comunque 2. Il modo utile di dirlo: ogni polinomio di grado n si scompone fino in fondo in <b style={{color:pal.sandT}}>n fattori lineari</b> su ℂ, senza mai bloccarsi.</>)}</div>
          <div style={{marginTop:"0.5rem",fontSize:"1.3rem",fontWeight:600,color:pal.ink,lineHeight:1.8}}>{tr(<>
            That is what you reach for it for: you always know in advance how many roots you are
            hunting, so you know when to stop looking.
          </>, <>È per questo che lo usi: sai sempre in anticipo quante radici stai cercando, quindi sai quando smettere di cercare.</>)}</div>
        </div>

    {/* THE ℝ-VERSUS-ℂ RETROSPECTIVE USED TO OPEN THE SLIDE, four hundred
        words above the first thing the reader could touch: a comparison of
        two number systems, written for somebody who has just finished the
        chapter, placed before they had done anything on it. It is a
        retrospective, so it reads after the counting, where "you lived
        inside a line" lands on four equations the reader has just judged
        rather than on a promise. */}
    {/* Matrix moment: readable, large */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.15,duration:0.4}}
      style={{borderRadius:16,overflow:"hidden",marginBottom:"1rem",
        boxShadow:dark?"0 8px 40px rgba(0,0,0,0.55)":"0 8px 32px rgba(0,0,0,0.12)"}}>

      {/* Narrative */}
      <div className="kaus-cardx" style={{background:dark?"#181208":"#fefaf2",
        padding:"1.3rem 1.4rem",
        borderBottom:`2px solid ${pal.sand}33`}}>
        {/* Two paragraphs each carrying three beats become two colour
            matched cards, one per number system, so the comparison the slide
            is making is a comparison that can be seen. */}
        {/* A bare 1fr 1fr cannot go below its own min-content, and the
            longest word in these two paragraphs ("incomplete:") is about
            150px wide with the card’s padding: two of those plus the gap
            need 320px, and the grid has 238 at a 360px viewport, so the
            second card hung 75px past the panel and the page cut it in
            half. Two columns of seven characters would be unreadable
            anyway, so the pair stacks on a phone and sits side by side
            from the width where the comparison is actually legible. */}
        <div style={{display:"grid",gap:"0.7rem",marginBottom:"1rem",
          gridTemplateColumns:"repeat(auto-fit,minmax(min(240px,100%),1fr))"}}>
          {[
            {col:pal.warm,sym:"ℝ",head:tr("one dimension", "una dimensione"),
             body:<>{tr(<>A single line. Powerful, but incomplete: some equations had no solution
               at all, and you accepted <em>“impossible”</em> as an answer.</>, <>Una retta sola. Potente, ma incompleta: alcune equazioni non avevano proprio soluzione, e accettavi <em>“impossibile”</em> come risposta.</>)}</>},
            {col:pal.sage,sym:"ℂ",head:tr("the full plane", "il piano intero"),
             body:<>{tr(<>Two dimensions, every point reachable.{" "}
               <strong style={{color:pal.warmT}}>i²=−1</strong> was never a trick, it was the key
               that unlocked the second axis.</>, <>Due dimensioni, ogni punto raggiungibile. <strong style={{color:pal.warmT}}>i²=−1</strong> non è mai stato un trucco, era la chiave che apriva il secondo asse.</>)}</>},
          ].map(({col,sym,head,body},i)=>(
            <div key={i} style={{borderRadius:12,padding:"0.85rem 0.95rem",minWidth:0,
              overflowWrap:"anywhere",
              border:`2px solid ${col}`,background:dark?`${col}16`:`${col}0b`}}>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.75rem,7.2vw,2.3rem)",fontWeight:800,
                color:TXT(col, dark),lineHeight:1.1}}>{sym}</div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
                letterSpacing:"0.06em",textTransform:"uppercase",color:TXT(col, dark),marginBottom:"0.35rem"}}>{head}</div>
              <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.65}}>{body}</div>
            </div>
          ))}
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
          color:pal.sandT,fontWeight:700,lineHeight:1.65,
          borderLeft:`4px solid ${pal.sand}`,paddingLeft:"1rem"}}>{tr(<>
          Discovering ℂ is like realising you lived inside a line
          when the whole plane was always there.
        </>, <>Scoprire ℂ è come rendersi conto di aver vissuto dentro una retta quando il piano intero era sempre stato lì.</>)}</div>
      </div>

      {/* FIVE CLOSINGS IN A ROW, AND THREE OF THEM THE SAME ONE.
          "In ℝ algebra is incomplete / in ℂ algebra closes" stood here, one
          line under "you lived inside a line when the whole plane was always
          there", which says it better, and two blocks above "a complete,
          closed number system ... in which every polynomial equation has a
          solution", which says it precisely. A chapter ending is the one
          place where saying it again feels like generosity and reads as
          padding. The image stays, the precise statement stays, the slogan
          in between goes. */}
    </motion.div>

    {/* Final reveal */}
    {allRevealed&&(
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.2}}
        style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",
          boxShadow:dark?"0 6px 32px rgba(200,96,42,0.4)":"0 6px 28px rgba(200,96,42,0.15)"}}>
        <div className="kaus-cardx" style={{background:pal.warmF,padding:"1.1rem 1.4rem",textAlign:"center"}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",
            color:"#fff",fontWeight:700}}>{tr(<>
            Degree n → exactly n roots in ℂ. Always.
          </>, <>Grado n → esattamente n radici in ℂ. Sempre.</>)}</div>
        </div>
        <div className="kaus-cardx" style={{background:dark?"#181208":"#fefaf2",
          padding:"1.2rem 1.4rem",
          borderTop:`2px solid ${pal.warm}`,fontSize:"1.3rem",color:pal.ink,lineHeight:1.9}}>
          <div style={{fontFamily:"'Fraunces',serif",marginBottom:"1rem"}}>
            {tr(<><strong style={{color:pal.warmT}}>i²=−1</strong> was the whole of the invention, and
            you have now seen where it goes: a complete, closed number system, the smallest one
            containing the real numbers in which every polynomial equation has a solution.
          </>, <><strong style={{color:pal.warmT}}>i²=−1</strong> era tutta l'invenzione, e ora hai visto dove porta: un sistema di numeri completo e chiuso, il più piccolo che contiene i numeri reali in cui ogni equazione polinomiale ha una soluzione.</>)}</div>
          {/* AND THE LAST ONE ADMIRED THE READER. "You are no longer playing
              in a subset of mathematics, you are playing in the full game" is
              a pat on the back, and Simone has thrown out every line in this
              project that does that: the two asides he rejected were both of
              this kind. The sentence above it already says what was gained,
              in numbers, and that is the better thing to end on. */}
          {/* Toolkit */}
          <div style={{display:"flex",flexDirection:"column",gap:"0.5rem"}}>
            {/* THE TOOLKIT LISTED WHAT THE CHAPTER NO LONGER CLAIMS.
                "Two forms, a+bi for algebra and re^(iθ) for geometry" and
                Euler's formula both went when the exponential notation came
                off the multiplication slide: in the home page's order a
                reader reaches this chapter with no trigonometry, so
                cos θ + i sin θ names nothing for them. Trigonometry's own
                Euler slide owns that one. What this chapter does hand over
                is the geometric reading, listed in the words it was taught
                in. And this comment sits OUTSIDE the array on purpose: a
                JSX comment between two array elements compiles to an empty
                object and kills the page. */}
            {[
              {t:tr("Two readings", "Due letture"),   d:tr("a+bi to compute with · length and turn to see with", "a+bi per calcolare · lunghezza e rotazione per vedere")},
              {t:tr("The conjugate", "Il coniugato"),  d:tr("flip the sign of b and the product turns real", "cambia il segno di b e il prodotto diventa reale")},
              {t:tr("De Moivre", "De Moivre"),       d:tr("nth power: length to the n, turn times n", "potenza n-esima: lunghezza alla n, rotazione per n")},
              {t:tr("Roots", "Radici"),           d:tr("degree n → exactly n roots in ℂ", "grado n → esattamente n radici in ℂ")},
            ].map(({t,d})=>(
              /* The label holds 130px open and the formula is mono and
                 unbreakable, so at 360 the De Moivre line was handed 63px
                 and ran 11px past the card. Wrapping lets the formula drop
                 onto its own full-width line instead of being squeezed
                 into a column narrower than itself. */
              <div key={t} style={{display:"flex",flexWrap:"wrap",gap:"0.2rem 1rem",
                alignItems:"baseline",
                padding:"0.6rem 0.9rem",borderRadius:12,
                background:dark?"rgba(255,255,255,0.05)":"rgba(0,0,0,0.03)"}}>
                <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
                  color:pal.warmT,fontWeight:700,flexShrink:0,minWidth:130}}>{t}</span>
                <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
                  color:pal.ink2,lineHeight:1.55,flexGrow:1,minWidth:"15ch",
                  overflowWrap:"anywhere"}}>{d}</span>
              </div>
            ))}
          </div>
        </div>
        <LevelBadge dark={dark} label={tr("ℂ is algebraically closed: no equation can take you outside it", "ℂ è algebricamente chiuso: nessuna equazione può portarti fuori")}/>
        <motion.button onClick={()=>onGoToPractice?.()}
          whileHover={{y:-2}} whileTap={{scale:0.97}}
          style={{display:"block",width:"100%",padding:"1rem",background:pal.warmF,border:"none",
            borderRadius:"0 0 16px 16px",color:"#fff",fontSize:"1.3rem",fontWeight:700,
            cursor:"pointer",boxShadow:`0 6px 24px ${pal.warm}44`}}>{tr(<>
          Go to Practice →
        </>, <>Vai alla pratica →</>)}</motion.button>
      </motion.div>
    )}

    {/* This is the one thing the reader cannot see at a glance, namely how
        much of the set is still standing. A second copy of the instruction
        already printed above the rows is overhead, and it would point at an
        affordance that does not exist: there is no reveal button, a correct
        count opens its own row. */}
    {!allRevealed&&(
      <motion.div initial={{opacity:0}} animate={{opacity:1}} transition={{delay:1.5}}
        style={{textAlign:"center",fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
          color:pal.ink2}}>
        {tr(<>{revealed.size} of 4 counted
      </>, <>{revealed.size} di 4 contati</>)}</motion.div>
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
  // The slide declared that nothing on the line squares to −1 and then
  // opened the portal, without once asking. That claim is the ask now.
  const [called, setCalled] = useState(false)
  // The drag: `moved` is the first touch, `swept` is a sweep wide enough
  // that the reader has genuinely tested the claim rather than nudged it.
  const [guessX, setGuessX] = useState(1)
  const [moved, setMoved] = useState(false)
  const [swept, setSwept] = useState(false)
  const span = useRef({lo:1, hi:1})
  // Every square the reader has produced, so the output line below can keep
  // their marks. Rounded to a twentieth, which is the drag's own step, so a
  // slow sweep leaves a readable row of ticks rather than a solid smear.
  const [trail, setTrail] = useState([1])
  function onSlide(v){
    setGuessX(v)
    if(!moved) setMoved(true)
    const sq = Math.round(v*v*20)/20
    setTrail(t => (t.includes(sq) ? t : [...t, sq]))
    span.current = { lo: Math.min(span.current.lo, v), hi: Math.max(span.current.hi, v) }
    if((Math.abs(v)>1.5 || span.current.hi-span.current.lo>=1.5) && !swept) setSwept(true)
  }
  const pi = useCoachCompanion({ dark, wrongThreshold: 1 })
  return <>
    <CoachTakeover {...pi.takeoverProps}/>
    <SlideIntro dark={dark} beats={[
      { mood:"thinking", eyebrow:"Coach Pi",
        text:tr("Every number you’ve met lives on one line. There’s a door on it.", "Ogni numero che hai incontrato vive su una retta. C'è una porta, lì sopra.") },
    ]}/>
    {/* A route: one beat at a time, the way on says where it goes, and
        nothing the reader has not reached yet sits below them. */}
    {/* This palette has three hues and no `viol`: the key was left behind
        when the chapter moved off the reference palette, so every colour
        string the rail builds from it came out as "undefined44" and the
        browser dropped it. The rail’s dots, the way-on button and the
        dashed frame were all drawing uncoloured. `sand` is this slide’s
        own accent in buildSlides, so the route now matches the slide it
        is routing through. */}
    {/* THE SLIDE WAS A ROUTE AND IS NOW A PAGE. It ran through `Path`, the
        shared component that shows one beat at a time and takes the
        previous one off the screen when you press the way on. Simone,
        pointing at Combinatorics: "fai cliccare dei tasti come continue per
        poi far ricomparire una nuova cosa sulla stessa slide con sopra
        delle scritte, non è bello né ordinato ... a questo punto allora li
        fai apparire direttamente sotto dopo aver finito". Combinatorics
        stacks: a slide is one page that grows downward and the only
        Continue is the one that leaves it. So the three beats are three
        stretches of one page now, and what opens the second and the third
        is answering the question in the first. `Path` is untouched and
        still in use by twelve other chapters.

        The two way-on labels were the only words the route contributed, and
        they were good ones, so they stay as the eyebrows of the stretches
        they used to introduce. */}
    {/* THE CHAPTER HAS TO INTRODUCE ITSELF FIRST. It opened on "What even is
        an imaginary number?", which asks the reader about a thing the chapter
        has not named, defined or motivated, and quietly assumes they already
        know what one is. Simone: "non mi introduce i numeri complessi, cosa
        sono, una interpretazione interessante magari ... ma io non lo so
        minimamente, e allora perché già me lo stai mostrando".
        What earns the question is the pattern the reader already lived
        through three times at school without being told it was a pattern:
        every kind of number was invented because a question had no answer. */}
    <motion.div initial={{opacity:0,y:-8}} animate={{opacity:1,y:0}}>
      <SlideEyebrow dark={dark} color={pal.sand}>{tr(<>Complex Numbers</>, <>Numeri complessi</>)}</SlideEyebrow>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.75rem,7.2vw,2.3rem)",fontWeight:800,
        letterSpacing:"-0.02em",lineHeight:1.2,color:pal.ink,marginBottom:"0.7rem"}}>{tr(<>
        Every kind of number was invented<br/>
        <span style={{color:TXT(pal.sandT, dark)}}>because something had no answer.</span></>, <>Ogni tipo di numero è stato inventato<br/><span style={{color:TXT(pal.sandT, dark)}}>perché qualcosa non aveva risposta.</span></>)}
      </div>
      <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75,marginBottom:"1rem"}}>{tr(<>
        Not discovered. Invented, each time by someone who refused to accept that a perfectly
        sensible question was forbidden. You have already been handed three of them.
      </>, <>Non scoperto. Inventato, ogni volta da qualcuno che si è rifiutato di accettare che una domanda perfettamente sensata fosse vietata. Te ne sono già stati dati tre.</>)}</div>
    </motion.div>

    <div style={{borderRadius:16,padding:"1rem 1.05rem",marginBottom:"1.1rem",
      border:`2.5px solid ${pal.sand}`,background:dark?`${pal.sand}14`:`${pal.sand}09`}}>
      {[["3 − 5", tr("had no answer, until somebody allowed numbers below zero", "non aveva risposta, finché qualcuno non ha ammesso numeri sotto lo zero"), tr("negatives", "negativi"), pal.warm, pal.warmT],
        ["1 ÷ 3", tr("had no answer, until somebody allowed numbers between the whole ones", "non aveva risposta, finché qualcuno non ha ammesso numeri tra quelli interi"), tr("fractions", "frazioni"), pal.sage, pal.sageT],
        ["√2", tr("had no answer, until somebody allowed numbers no fraction can write", "non aveva risposta, finché qualcuno non ha ammesso numeri che nessuna frazione sa scrivere"), tr("irrationals", "irrazionali"), pal.sand, pal.sandT],
      ].map(([q,why,name,c,ct],i)=>(
        <motion.div key={q} initial={{opacity:0,x:-10}} animate={{opacity:1,x:0}}
          transition={{delay:0.15+i*0.14,type:"spring",stiffness:260,damping:24}}
          style={{display:"flex",alignItems:"center",gap:"0.8rem",padding:"0.6rem 0",
            borderBottom:`1px dashed ${pal.bdr}`}}>
          {tr(<><span style={{flexShrink:0,minWidth:"3.4rem",textAlign:"center",
            fontFamily:"'Fraunces',serif",fontSize:"clamp(1.5rem,5.6vw,1.9rem)",fontWeight:800,
            color:TXT(ct, dark),lineHeight:1.1}}>{q}</span>
          <span style={{minWidth:0,fontSize:"1.2rem",color:pal.ink,lineHeight:1.55}}>
            {why}, now called <b style={{color:TXT(ct, dark)}}>{name}</b>.
          </span></>, <><span style={{flexShrink:0,minWidth:"3.4rem",textAlign:"center",
            fontFamily:"'Fraunces',serif",fontSize:"clamp(1.5rem,5.6vw,1.9rem)",fontWeight:800,
            color:TXT(ct, dark),lineHeight:1.1}}>{q}</span><span style={{minWidth:0,fontSize:"1.2rem",color:pal.ink,lineHeight:1.55}}>{why}, ora chiamati <b style={{color:TXT(ct, dark)}}>{name}</b>.</span></>)}
        </motion.div>
      ))}
      <motion.div initial={{opacity:0,x:-10}} animate={{opacity:1,x:0}}
        transition={{delay:0.6,type:"spring",stiffness:260,damping:24}}
        style={{display:"flex",alignItems:"center",gap:"0.8rem",paddingTop:"0.7rem"}}>
        {tr(<><span style={{flexShrink:0,minWidth:"3.4rem",textAlign:"center",
          fontFamily:"'Fraunces',serif",fontSize:"clamp(1.5rem,5.6vw,1.9rem)",fontWeight:800,
          color:pal.ink,lineHeight:1.1}}>x² = −1</span>
        <span style={{minWidth:0,fontSize:"1.2rem",color:pal.ink,lineHeight:1.55,fontWeight:700}}>
          has no answer either. This chapter is the fourth time somebody refused to leave it
          there.
        </span></>, <><span style={{flexShrink:0,minWidth:"3.4rem",textAlign:"center",
          fontFamily:"'Fraunces',serif",fontSize:"clamp(1.5rem,5.6vw,1.9rem)",fontWeight:800,
          color:pal.ink,lineHeight:1.1}}>x² = −1</span><span style={{minWidth:0,fontSize:"1.2rem",color:pal.ink,lineHeight:1.55,fontWeight:700}}>non ha risposta nemmeno lei. Questo capitolo è la quarta volta che qualcuno si è rifiutato di lasciarla così.</span></>)}
      </motion.div>
    </div>

    <motion.div initial={{opacity:0,y:-6}} animate={{opacity:1,y:0}} style={{textAlign:"center",marginBottom:"1.2rem"}}>
      <div style={{marginBottom:"0.8rem"}}>
        <SlideEyebrow dark={dark} color={pal.sand} center>{tr(<>First, see the wall</>, <>Prima, guarda il muro</>)}</SlideEyebrow>
      </div>
      <h2 style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.75rem,7.2vw,2.3rem)",fontWeight:800,letterSpacing:"-0.015em",
        lineHeight:1.25,marginTop:0,color:pal.ink}}>{tr(<>
        Why does x² = −1 have no answer?
      </>, <>Perché x² = −1 non ha risposta?</>)}</h2>
    </motion.div>

    {/* The squared-off bottom corners and the missing bottom border were
        there to butt this panel against the "beyond the door" panel that
        used to follow it. That panel is on the next slide now, so the
        join was a join to nothing. */}
    {/* WORLD 1, the real line. The panel squares a few real numbers in view,
        lets the reader see that every result is zero or positive, and then
        states the conclusion in words. Pinning a "?" gap circle on top of the
        0 dot and saying "somewhere near 0 sits the answer" is actively
        misleading: the answer to x²=−1 is not located near 0 and is not
        located anywhere on this line at all, so giving it a specific spot
        invents a position for something that has none. */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.1}}
      className="kaus-cardx" style={{padding:"1.3rem 1.4rem 1.6rem",borderRadius:16,marginBottom:"1.2rem",
        background:dark?"#1a1714":"#fff",border:`1.5px solid ${pal.bdr}`,
        position:"relative"}}>
      {/* This panel’s content and argument are protected. The squared values
          and the conclusion are what the panel exists to show, so they clear
          the body type floors. */}
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:800,color:pal.ink2,
        textTransform:"uppercase",letterSpacing:"0.1em",marginBottom:"1.1rem"}}>{tr(<>The world you know · the real line</>, <>Il mondo che conosci · la retta reale</>)}</div>
      {/* THE FIVE SQUARINGS CANNOT SIT ON THE TICKS THEY BELONG TO.
          They used to: each tick carried its own "n² = n²" label, nowrap,
          absolutely positioned and centred on the tick. Those labels are
          66 to 78 pixels wide and the ticks are 71 apart at 430, so the
          five of them overlapped each other, and the outer two hung 39px
          past the left edge of the card and 33px past the right, where
          the card’s own overflow cut them in half. At 360 the leftmost
          one was simply gone.

          And the notation was wrong, which matters more. "−2² = 4" is
          not what −2² means: the exponent binds tighter than the minus,
          so −2² is −(2²) = −4. The one slide in the chapter whose whole
          argument is that a square cannot be negative was printing a
          negative square as if it were positive. Squaring a negative
          needs its brackets.

          So the line carries the five INPUTS, which fit under their own
          ticks at any width, and the squarings sit below it as chips that
          wrap instead of colliding. */}
      {/* THE READER PROVES THE WALL WITH THEIR OWN HANDS, AND ONLY ONCE.
          Five printed squarings are an assertion the reader has to take on
          trust, and the drag that actually tested the claim lived on the
          NEXT slide, where it re-proved a wall this slide had already
          declared and the reader had already accepted. Simone: "si sta
          perdendo l'unicità e l'armonia delle slide ... ogni passaggio
          aveva un senso". Two slides making the same case in the same order
          is the clearest possible break in that thread, so the hands come
          here, where the claim is first made, and the next slide starts
          from the dead end instead of walking back into it. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:800,
        color:pal.ink,margin:"0 0 0.65rem",lineHeight:1.4,textAlign:"center"}}>{tr(<>
        Put x anywhere on the line. Watch x².
      </>, <>Metti x dove vuoi sulla retta. Guarda x².</>)}</div>
      <div style={{display:"flex",alignItems:"center",gap:"0.7rem",flexWrap:"wrap",
        justifyContent:"center",marginBottom:"0.75rem"}}>
        <span style={{display:"inline-flex",alignItems:"center",gap:"0.45rem",
          fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
          letterSpacing:"0.08em",textTransform:"uppercase",color:pal.warmT,
          background:dark?`${pal.warm}22`:`${pal.warm}12`,border:`1.5px solid ${pal.warm}`,
          borderRadius:20,padding:"0.3rem 0.85rem"}}>
          <motion.span animate={{x:[0,5,0]}}
            transition={{duration:1.5,repeat:Infinity,ease:"easeInOut"}}
            style={{display:"inline-block"}}>↔</motion.span>
          <span>{tr(<>Drag </>, <>Trascina </>)}<Sym>x</Sym></span>
        </span>
        <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",color:pal.ink2}}>
          x = <motion.strong key={guessX} initial={{scale:1.25}} animate={{scale:1}}
            transition={{type:"spring",stiffness:420,damping:17}}
            style={{display:"inline-block",color:pal.warmT,fontSize:"1.4rem"}}>{nf(guessX)}</motion.strong>
        </span>
      </div>
      <RealAxisDrag dark={dark} pal={pal} value={guessX} onChange={onSlide} min={-3} max={3}
        ariaLabel={tr("x, on the real number line", "x, sulla retta dei numeri reali")} valueText={`x = ${nf(guessX)}`}/>
      {/* The readout is deliberately x², not x²+1: this slide’s equation is
          x² = −1, and a readout that silently adds one to it is answering a
          different question from the one printed above it.

          It is a second number line rather than a number in a box. See
          SquareOutputLine: the box could only ever assert the wall, and the
          line shows it, because −1 is a place on it that the dot refuses to
          visit however the reader drags. */}
      <div style={{display:"flex",alignItems:"center",justifyContent:"center",
        gap:"0.6rem",margin:"0.55rem 0 0.35rem"}}>
        {tr(<><span aria-hidden="true" style={{fontSize:"1.3rem",lineHeight:1,color:pal.warmT}}>↓</span>
        <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
          letterSpacing:"0.07em",textTransform:"uppercase",color:pal.ink2}}>square it</span></>, <><span aria-hidden="true" style={{fontSize:"1.3rem",lineHeight:1,color:pal.warmT}}>↓</span><span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
          letterSpacing:"0.07em",textTransform:"uppercase",color:pal.ink2}}>elevalo al quadrato</span></>)}
      </div>
      <SquareOutputLine dark={dark} pal={pal} x={guessX} trail={trail}/>
      {moved&&!swept&&(
        <motion.div initial={{opacity:0}} animate={{opacity:1}}
          style={{marginTop:"0.7rem",textAlign:"center",fontFamily:"'DM Mono',monospace",
            fontSize:"1.03rem",color:pal.ink2,lineHeight:1.5}}>{tr(<>
          Take it further out, both ways. The claim is about the whole line.
        </>, <>Portala più lontano, in entrambe le direzioni. L'affermazione riguarda tutta la retta.</>)}</motion.div>
      )}
      {swept&&(
        <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
          style={{marginTop:"0.85rem",borderRadius:12,overflow:"hidden",
            border:`2px solid ${pal.warm}`}}>
          <div style={{background:pal.warmF,padding:"0.7rem 1rem"}}>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",color:"#fff",
              fontWeight:800,lineHeight:1.38,letterSpacing:"-0.01em"}}>{tr(<>
              Negative x, tiny x, huge x. Every one of them lands at zero or above.
            </>, <>x negativa, x minuscola, x enorme. Ognuna arriva a zero o sopra.</>)}</div>
          </div>
          <div style={{background:dark?`${pal.warm}1f`:`${pal.warm}1c`,padding:"0.8rem 1rem",
            fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.75}}>{tr(<>
            The floor is exactly <strong style={{color:pal.warmT}}>0</strong>, reached at x = 0,
            and the line climbs away from it in both directions. Two minus signs cancel, which
            is why dragging left does not help.
          </>, <>Il pavimento è esattamente <strong style={{color:pal.warmT}}>0</strong>, raggiunto in x = 0, e la retta sale da lì in entrambe le direzioni. Due segni meno si cancellano, ed è per questo che trascinare a sinistra non aiuta.</>)}</div>
        </motion.div>
      )}
    </motion.div>

    {/* THE QUESTION IS OUT OF THE PANEL NOW, NOT JUST OUT OF ITS PADDING.
        It used to sit inside the world panel with a negative margin
        cancelling the padding, which widened the text but left the card
        nested one surface deeper than it needs to be: slide card, world
        panel, question card, option, badge, five painted rings around a
        line of four words. Simone: "rendi più chiara anche la grafica, nel
        senso di più pulita."
        The panel is the evidence, the question is what you do about the
        evidence, and they are two things. The panel closes above. */}
      {/* THE BRIDGE WAS A STAGE DIRECTION, SO IT IS GONE. "Drag x across the
          line and watch where x² lands each time" tells the reader to do the
          thing the track above already invites them to do, says nothing they
          could not see, and then stands between them and the question as a
          separate small line. Simone: "questa scritta è inutile ... se erano
          inutili e non dicevano nulla di rilevante ma solo qualcosa di
          ridondante, li eliminavamo e organizzavamo meglio lo spazio."
          It was also false half the time: the track is free and the question
          is not gated on it, so a reader can arrive here having dragged
          nothing. The question opens the card now. */}
        {/* THE ASK NAMED NOTHING. "Which of these can x² land on, for some
            real x" asks the reader to test four candidates against a
            quantifier, which is the shape of the proof rather than the shape
            of a question, and Simone read it twice without knowing what was
            wanted. The playground directly above has a readout and the
            reader has just watched it move, so the question is about that
            readout and says so: where does it bottom out. Same four options,
            same three misconceptions, one thing being asked.

            The coachTip pointed at "the five values above", which have not
            been on this slide since the five printed squarings were replaced
            by the drag. It points at the readout now, because that is what
            is there. */}
      <SlideMCQ dark={dark} topic={tr("Before the door opens", "Prima che si apra la porta")} flavour="predict"
        coachTip={tr("You are not being asked to find a value that works. You are being asked where that readout bottoms out, and whether any x on the line above can push it lower.", "Non ti si chiede di trovare un valore che funzioni. Ti si chiede dove tocca il fondo quella lettura, e se qualche x sulla retta qui sopra può spingerla più in basso.")}
        prompt={<>{tr(<>Wherever you put x, the readout follows it.
          <span style={{display:"block",marginTop:"0.45rem",fontWeight:800}}>
            What is the smallest value that readout can ever show?
          </span></>, <>Ovunque metti x, la lettura la segue.<span style={{display:"block",marginTop:"0.45rem",fontWeight:800}}>Qual è il valore più piccolo che quella lettura può mai mostrare?</span></>)}</>}
        options={["0","−1",tr("−0.000001, if x is small enough", "−0,000001, se x è abbastanza piccola"),tr("any negative you like, if x is negative", "qualunque negativo, se x è negativa")]}
        correct={0}
        wrongNotes={[
          null,
          tr("That is the value being hunted, and the slide is that no x reaches it. Try to produce one: a positive x squares to positive, a negative x squares to positive because the two minus signs cancel, and 0 squares to 0.", "Questo è il valore che si sta cercando, e il punto è che nessuna x ci arriva. Prova a produrne uno: una x positiva al quadrato è positiva, una x negativa al quadrato è positiva perché i due segni meno si cancellano, e 0 al quadrato fa 0."),
          tr("Shrinking x makes the square small, not negative: (0.001)² = 0.000001, which is above zero rather than below it. The square walks towards 0 from above and stops there.", "Rimpicciolire x rende piccolo il quadrato, non negativo: (0,001)² = 0,000001, che sta sopra lo zero e non sotto. Il quadrato cammina verso 0 da sopra e si ferma lì."),
          tr("This is the one that catches people. (−3)² = 9, not −9, because the two minus signs cancel. A negative x gives exactly the same square as its positive twin.", "Questa è quella che frega la gente. (−3)² = 9, non −9, perché i due segni meno si cancellano. Una x negativa dà esattamente lo stesso quadrato del suo gemello positivo."),
        ]}
        hint={tr("Try x negative and square it. Then try x between 0 and 1 and square that. Does either one put the dot left of zero?", "Prova una x negativa ed elevala al quadrato. Poi prova una x tra 0 e 1 ed eleva al quadrato quella. Una delle due mette il punto a sinistra dello zero?")}
        explanation={<>
          <ExSteps dark={dark} accent={pal.warm} steps={[
            <>{tr(<>x = 0 gives 0, so <strong>0</strong> is reachable, and it is the smallest value a
              square can take.</>, <>x = 0 dà 0, quindi <strong>0</strong> si raggiunge, ed è il valore più piccolo che può avere un quadrato.</>)}</>,
            <>{tr(<>A negative x does not help: (−3)² = 9, because two minus signs cancel. That is the
              one that catches people, and it is why "any negative you like" fails.</>, <>Una x negativa non aiuta: (−3)² = 9, perché due segni meno si cancellano. È quella che frega la gente, ed è il motivo per cui "qualunque negativo" fallisce.</>)}</>,
            <>{tr(<>A tiny x does not help either: (0.001)² = 0.000001, which is small and{" "}
              <strong>positive</strong>. Shrinking x drives the square towards 0 from above and
              never past it.</>, <>Nemmeno una x minuscola aiuta: (0,001)² = 0,000001, che è piccolo e <strong>positivo</strong>. Rimpicciolire x porta il quadrato verso 0 da sopra e mai oltre.</>)}</>,
            <>{tr(<>So the answer to x² = −1 is not hiding somewhere on the line, close to 0 or far out.
              It has no address there at all.</>, <>Quindi la risposta a x² = −1 non è nascosta da qualche parte sulla retta, vicino a 0 o lontano. Lì non ha proprio nessun indirizzo.</>)}</>,
          ]}/>
        </>}
        takeaway={<>{tr(<>A square is never negative on the real line, and no amount of searching changes that. Something has to be added rather than found.</>, <>Un quadrato non è mai negativo sulla retta reale, e nessuna ricerca lo cambia. Qualcosa va aggiunto invece che trovato.</>)}</>}
        onDone={()=>setCalled(true)}
        onAnswer={v=>{if(v){pi.clearWrong();setCalled(true)}else{pi.bumpWrong(tr("Square a negative number and a tiny number and see where each one lands. Both come out above zero, and nothing on the line does anything else.", "Eleva al quadrato un numero negativo e un numero minuscolo e guarda dove arriva ciascuno. Vengono entrambi sopra lo zero, e niente sulla retta fa altro."))}}}
      />

      {/* A ✕ card closed the slide here, saying every square is zero or
          positive and that −1 has no address on the line. By the time a
          reader reached it the panel above had shown it, the question had
          asked it, the three reasoning steps had proved it and the takeaway
          had generalised it. Simone: "la puoi togliere." Fifth telling. */}


    {/* THE WAY OUT WAS ON SCREEN BEFORE THE QUESTION WAS ANSWERED. Both the
        closing line and Continue sat outside the `called` gate, so the slide
        offered an exit while its one question was still open, which is the
        one thing a question card must never do. */}
    {/* THIS SLIDE ENDS AT THE DEAD END. It used to walk straight through
        the door, name i, show the imaginary axis and list what the whole
        chapter buys, and then the next slide opened by proving the wall all
        over again and asking the reader what to do about it. The question
        on the next slide cannot be a real question if this slide has
        already answered it, so everything past the wall moved there, and
        this slide closes on the one sentence the wall is for. */}
    {called && <>
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.25}}
        className="kaus-cardx" style={{borderRadius:16,padding:"1.15rem 1.25rem",marginBottom:"1.1rem",
          border:`2px solid ${pal.sand}`,background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
          letterSpacing:"0.1em",textTransform:"uppercase",color:pal.sandT,marginBottom:"0.5rem"}}>{tr(<>
          Where that leaves you
        </>, <>Dove ti lascia questo</>)}</div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",fontWeight:800,
          color:pal.ink,lineHeight:1.35,letterSpacing:"-0.015em",marginBottom:"0.7rem"}}>{tr(<>
          The answer cannot be <span style={{color:pal.sandT}}>found</span>.<br/>
          It has to be <span style={{color:pal.warmT}}>added</span>.
        </>, <>La risposta non si può <span style={{color:pal.sandT}}>trovare</span>.<br/>Va <span style={{color:pal.warmT}}>aggiunta</span>.</>)}</div>
        {/* "The next slide is the fourth time" dates the sentence to a
            position in the deck, and the card at the top of this slide
            already calls the fourth time this chapter, so the fourth time
            can simply start here. */}
        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.8}}>{tr(<>
          That is exactly what happened with 3 − 5, with 1 ÷ 3 and with √2. Each time, the
          line was not big enough and somebody made it bigger. The fourth time starts here,
          and it is the last one anybody ever needed.
        </>, <>È esattamente quello che è successo con 3 − 5, con 1 ÷ 3 e con √2. Ogni volta la retta non era abbastanza grande e qualcuno l'ha ingrandita. La quarta volta comincia qui, ed è l'ultima di cui qualcuno abbia mai avuto bisogno.</>)}</div>
      </motion.div>

      <Next dark={dark} onClick={next} label={tr("So where does i come from →", "Allora da dove viene i →")}/>
    </>}
  </>
}

function buildSlides(dark) {
  const pal = P(dark)
  return [
    { accent:pal.sand, content:({next,dark})=><CxS0 next={next} dark={dark}/> },
    { accent:pal.warm, content:({next,dark})=><CxSlide1 next={next} dark={dark}/> },
    { accent:pal.sand, content:({next,dark})=><CxSlide3 next={next} dark={dark}/> },
    { accent:pal.sage, content:({next,dark})=><CxSlide4 next={next} dark={dark}/> },
    { accent:pal.warm, content:({next,dark})=><CxSlide5 next={next} dark={dark}/> },
    { accent:pal.sage, content:({next,dark})=><Cx_S6 next={next} dark={dark}/> },
    { accent:pal.warm, content:({next,dark})=><Cx_S7 next={next} dark={dark}/> },
    { accent:pal.sand, content:({next,dark})=><Cx_S8A next={next} dark={dark}/> },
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
  // given belief. Such a visit skips this component’s own landing page:
  // being sent somewhere and then asked where to go is not a deep link.
  const [view,setView]=useState(mode==="practice"?"practice":(sent?"learn":"landing"))

  // ── Entering Learn has to put the page back at the top ──────────────────
  // Swapping the view does not touch the scroll position, and the landing
  // page is long enough to scroll: the written intro, the two cards and
  // their descriptions. A reader who had scrolled down to read the Learn
  // card and then pressed it landed partway into the first slide, with the
  // start of it above the fold and no sign that anything had been missed.
  //
  // Keyed on `view` rather than bolted onto the button, because the three
  // call sites across the modules are written three different ways and a
  // fix attached to one shape silently misses the others. The 80ms delay
  // lets the new view mount and lay out first, so the scroll lands against
  // the real document height rather than the old one.
  useEffect(() => {
    if (view !== "learn") return
    const t = setTimeout(() => {
      try { window.scrollTo({ top: 0, behavior: "instant" }) }
      catch { window.scrollTo(0, 0) }
      try { document.documentElement.scrollTo({ top: 0, behavior: "instant" }) } catch {}
      try { document.body.scrollTo({ top: 0, behavior: "instant" }) } catch {}
    }, 80)
    return () => clearTimeout(t)
  }, [view])

  // Any change of view is a new page for the reader, and a new page
  // starts at the top of itself. Landing to slides, slides to practice
  // and back again all change the page without changing the slide, so
  // nothing else in the app was resetting the scroll for them.
  useEffect(()=>{ scrollPageToTop() },[view])
  const [slide,setSlide]=useState(startSlide||0)
  // `visited` tracks every slide index reached in this Learn session, and
  // the render below keeps each visited slide mounted forever afterwards,
  // hidden with CSS `display` when it is not the current one, so its internal
  // state, answered questions, dragged dots, revealed roots, sits there
  // untouched until the reader comes back to it. Giving the visible slide’s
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
  // A SAVED RESUME POSITION CAN OUTLIVE THE CHAPTER IT POINTS INTO. The
  // index and the chapter’s length are both written to localStorage when the
  // reader leaves, and neither is revalidated when they come back; every
  // slide added or removed since then makes the stored pair a little more
  // wrong. Left alone, an index past the end matches no slide in the render
  // below, so the chapter paints as an empty page under a counter reading
  // "10 / 9", with nothing on it and no way forward.
  useEffect(()=>{ if(slide > slides.length-1) setSlide(Math.max(0, slides.length-1)) },
    [slide, slides.length])
  useEffect(()=>{ if(view==="landing"||view==="practice")return; onSlideChange?.(slide, slides.length) },[slide, view])
  useEffect(()=>{ piSilence(); stopSpeaking() },[])
  function goNext(){
    if(slide===slides.length-1){onComplete?.();return}
    stopSpeaking()
    const nextSlide=Math.min(slide+1,slides.length-1)
    setSlide(nextSlide)
    setVisited(v=>v.has(nextSlide)?v:new Set(v).add(nextSlide))
    scrollPageToTop()
  }
  function goToPractice(){onComplete?.();onGoToPractice?.()}
  function goPrevOrExit(){
    stopSpeaking(); piSilence()
    if(slide>0){
      setSlide(s=>Math.max(s-1,0))
      scrollPageToTop()
    }else{
      setView("landing")
    }
  }

  if(view==="landing") return <motion.div initial={{opacity:0,y:16}} animate={{opacity:1,y:0}} style={{maxWidth:720,margin:"0 auto",padding:"1rem"}}>

    <div className="kaus-mast" style={{display:"flex",alignItems:"center",gap:"1rem",flexWrap:"wrap",marginBottom:"1.15rem",paddingTop:"0.3rem"}}>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.9rem,8vw,2.6rem)",fontWeight:500}}>
        <span style={{color:pal.warmT}}>a</span><span style={{color:pal.ink}}>+</span><span style={{color:pal.sageT}}>b</span><span style={{color:pal.ink}}>i</span>
      </div>
      {/* The chapter landing carries one flourish beside its own big symbol: a curve, an arc, a row of dots, drawn at 0.6 opacity next to a heading that already names the subject. It illustrates the title rather than adding to it, and every one of the twenty-one chapters has the same one, so none of them is announced. */}
      <svg aria-hidden="true" focusable="false" width="150" height="88" viewBox="0 0 150 88" style={{flexShrink:0,opacity:0.6}}>
        <line x1="12" y1="76" x2="138" y2="76" stroke={pal.bdr} strokeWidth={1.5}/>
        <line x1="75" y1="12" x2="75" y2="76" stroke={pal.bdr} strokeWidth={1.5}/>
        <motion.line x1="75" y1="76" x2="118" y2="26" stroke={pal.sand} strokeWidth={3.5} strokeLinecap="round"
          initial={{pathLength:0,opacity:0}} animate={{pathLength:1,opacity:1}}
          transition={{duration:1.1,ease:"easeInOut",delay:0.25}}/>
        <circle cx="118" cy="26" r="4.5" fill={pal.sand}/>
      </svg>
    </div>

    <ChapterTitle dark={darkMode} pal={pal}
      title={<>{tr(<>The impossible number<br/>that worked anyway.</>, <>Il numero impossibile<br/>che funzionava lo stesso.</>)}</>}
      blurb={<>{tr(<>√−1 was used for 300 years before anyone could say what it was. <strong style={{color:pal.warmT}}>It kept giving right answers the whole time, which is what made it impossible to throw away</strong>. What it turned out to be is a quarter turn of the plane, and that is why it runs through electricity, quantum mechanics, and every signal your phone has ever received.</>, <>√−1 è stato usato per 300 anni prima che qualcuno sapesse dire che cosa fosse. <strong style={{color:pal.warmT}}>Ha continuato a dare risposte giuste per tutto il tempo, ed è questo che lo ha reso impossibile da buttare via</strong>. Si è scoperto che è un quarto di giro del piano, ed è per questo che attraversa l'elettricità, la meccanica quantistica e ogni segnale che il tuo telefono abbia mai ricevuto.</>)}</>}/>

    {/* Four fixed columns cannot go narrower than the widest word in them,
        and "Rotations" with the chip’s padding needs 78px: four of those
        plus the gaps run 5px past a 360px screen, so the chapter’s own front
        door shipped a horizontal scrollbar. They wrap to three on a phone
        and sit in a row of four everywhere else. */}

    {/* Two fixed columns put these two descriptions into 112px of text
        on a 360px screen, which wraps "the complex plane, polar form, De
        Moivre" one or two words to a line and turns the chapter’s front
        door into a column of fragments. They stack on a phone. */}
    <ChapterDoors n={13} dark={darkMode} pal={pal}
      learnDesc={tr("From i² to a number with a position: the complex plane, polar form, De Moivre, roots of unity, and the Mandelbrot set.", "Da i² a un numero con una posizione: il piano complesso, la forma polare, De Moivre, le radici dell'unità e l'insieme di Mandelbrot.")}
      practiceDesc={tr("Points, a streak that compounds, and an explanation after each one.", "Punti, una serie di risposte giuste che si accumula, e una spiegazione dopo ciascuna.")}
      onLearn={()=>setView("learn")} onPractice={()=>onGoToPractice?.()}/>

    
  </motion.div>

  

  return <div>
    <div style={{display:"flex",alignItems:"center",gap:"1rem",maxWidth:720,margin:"0 auto",marginBottom:"1rem"}}>
      <motion.button whileHover={{scale:1.03,x:-2,boxShadow:`0 4px 14px ${pal.warm}30`}} whileTap={{scale:0.96}}
        onClick={goPrevOrExit}
        style={{background:`${pal.warm}14`,border:`1.5px solid ${pal.warm}50`,borderRadius:12,
          padding:"0.5rem 1rem",color:pal.ink,fontSize:"0.93rem",fontWeight:600,
          fontFamily:"'DM Mono',monospace",letterSpacing:"0.08em",
          textTransform:"uppercase",cursor:"pointer",minHeight:40,
          display:"flex",alignItems:"center",gap:"0.4rem",
          boxShadow:`0 2px 8px ${pal.warm}14`}}>
        {tr(<><span aria-hidden="true">←</span> Previous
      </>, <><span aria-hidden="true">←</span> Precedente</>)}</motion.button>
        {/* NOTHING BETWEEN THE TWO. There was a progress bar here, and
            before that a hairline doing nothing. Simone: "non mi piace
            proprio la linea colorata che hai messo a sinistra di 4 / 10 per
            far vedere a che punto siamo, non ha senso, lo si sa gia' con
            solo il numero, levala". The counter says it, so the bar was the
            same fact drawn twice. What is left is the space that pushes the
            counter to the right-hand end of the row. */}
        <div style={{flex:1,minWidth:0}}/>
        <div style={{display:"flex",alignItems:"baseline",gap:"0.25rem",flexShrink:0,
          fontFamily:"'DM Mono',monospace"}}>
          <span style={{fontSize:"1.2rem",fontWeight:800,color:pal.warmT,
            letterSpacing:"-0.01em"}}>{slide+1}</span>
          <span style={{fontSize:"0.93rem",fontWeight:700,color:pal.ink2}}>/ {slides.length}</span>
        </div>
    </div>
    {/* Every slide the reader has ever reached stays mounted here
        permanently, display:none when it is not the current one, instead of
        being swapped for a fresh instance on every navigation, so Previous
        genuinely returns to exactly how that slide was left. See the
        `visited` note near the top of this component. Framer Motion still
        plays each slide’s enter animation, but only the ONE time it first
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
              className="kaus-slidepad" style={{background:pal.card,borderRight: `1px solid ${pal.bdr}`, borderBottom: `1px solid ${pal.bdr}`, borderLeft: `1px solid ${pal.bdr}`,
                borderTop:`3px solid ${s.accent}`,borderRadius:16,
                padding:"2.2rem clamp(1.15rem, 4.8vw, 2.4rem)",
                boxShadow:darkMode?"0 8px 48px rgba(0,0,0,0.5)":"0 8px 48px rgba(0,0,0,0.08)"}}>
              <SlideScope id={"m13s"+i}>{s.content({next:goNext,onGoToPractice:goToPractice,onComplete,dark:darkMode})}</SlideScope>
              <SlideAside n={13} i={i} dark={darkMode} />
            </motion.div>
          </div>
        )
      })}
    </div>
  </div>
}
