import { useState, useEffect, useRef, useId, createContext, useContext } from "react"
import { scrollPageToTop } from "../pageTop"
import Path from "../SlidePath"
import { motion, AnimatePresence } from "framer-motion"
import { Seam, Upshot, Hi, useFigK, figPx } from "../slideKit"
import { coachSay, piPresence, piSilence } from "../CoachOverlay"
import { noteRep } from "../trainingLog"
import { stopSpeaking, CoachRead } from "../Coach"
import Coach from "../Coach"
import { CoachGuide, useCoachCompanion, CoachTakeover } from "../CoachCompanion"
import AskBlock from "../AskBlock"
import { litText, whiteOn, quietText, axisLabel, figHalo } from "../textSafe"
import { sliderKeys, sliderAria } from "../sliderA11y"
import { ChapterTitle, ChapterDoors } from "../ChapterLanding"
import SlideAside from "../SlideAside"
import { sharedAudioCtx } from "../audio"
// Two palette tokens exist so that an accent is a function of `dark` rather
// than designed for one theme only.
//   rust/rustT  the module's fourth accent: the Bayes card on S2, all of S3
//               and S4, the negative-EV bets on S5, every miss on S6 and
//               all three games on S8. The dark values give 4.1:1 for fills
//               and 5.4:1 for type, holding the hue near 7 degrees so that
//               it stays red against warm's 21-degree orange instead of
//               collapsing into it.
//   violT       the text-weight sibling of `viol`. `viol` itself cannot move:
//               `Next` and `LevelBadge` put white ON it, and lightening it
//               drops that pairing from 7.9:1 to 3.7:1. Violet type on the
//               dark background is 2.3:1, so anything that colours type or a
//               small label violet uses this token instead. Same hue (260
//               deg), identical to `viol` in light mode.
// Superscript for exponents built at run time. Everything the reader sees
// writes a power as a real superscript; a caret in the middle of a worked
// line reads as a different notation from the one beside it.
const TO_SUP={"0":"\u2070","1":"\u00b9","2":"\u00b2","3":"\u00b3","4":"\u2074","5":"\u2075","6":"\u2076","7":"\u2077","8":"\u2078","9":"\u2079","-":"\u207b","\u2212":"\u207b","n":"\u207f","k":"\u1d4f","x":"\u02e3","(":"\u207d",")":"\u207e","+":"\u207a"}
const sup=(v)=>String(v).split("").map(c=>TO_SUP[c]||c).join("")

const P=(dark)=>({ink:dark?"#e8e0d4":"#1a1814",ink2:dark?"#9e9080":"#4a4540",bg2:dark?"#181510":"#f2ede4",bdr:dark?"#2a2620":"#ddd5c8",card:dark?"#1a1714":"#ffffff",warm:dark?"#d4703a":"#c8602a", warmT:dark?"#d97f4f":"#a24c1c",sage:dark?"#4a8070":"#2d5a4e", sageT:dark?"#5b9a8a":"#2d5a4e",sand:dark?"#b89848":"#a8893e", sandT:dark?"#b89848":"#786024",viol:"#6030c0", violT:dark?"#a87eeb":"#6030c0",rust:dark?"#d24a38":"#c04030", rustT:dark?"#e8604f":"#a8382a",gold:"#c89020",
  // Text-safe partners. The raw hues above are fills, borders and glows;
  // used as TEXT several of them measured under 4.5:1, so these are the
  // same hues taken to at least 5:1 against white and against the dark
  // card. Only type changes colour, never a surface.
  goldT: dark ? "#c89020" : "#795813",

  // The hue as a FILLED SURFACE: a third job beside the fill-and-glow hue and
  // its text-safe partner. A chip or a button that carries white type is a
  // surface, and the dark theme's hues are lifted precisely so they can be
  // read AS text against a dark page, which is what makes them too light to
  // be read ON. One value serves both themes here, because a filled button
  // is its own surface and has no reason to change with the page behind it.
  // Each is dark enough to hold white at 90% opacity, the faintest the app
  // ever sets it, so a dimmed label on a filled header stays readable too.
  warmF: "#ab5224",
  sageF: "#2d5a4e",
  sandF: "#816930",
  goldF: "#8c6516",
  violF: "#6030c0",
  rustF: "#be3f2f",
})

// An accent handed back as the colour it has to be when used as TEXT. The raw
// hues are fills, borders and glows; several of them measured under 4.5:1 as
// type, so every label that takes a slide's accent goes through here. Only
// type changes; no surface does.
const _TXT = (() => { const m = { d: {}, l: {} }
  for (const dk of [true, false]) { const p = P(dk)
    for (const k of ["warm", "sage", "sand", "viol", "gold", "rust"]) if (p[k] && p[k + "T"]) m[dk ? "d" : "l"][p[k]] = p[k + "T"] }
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
// Multi-digit unicode superscript exponents (e.g. "365³⁰") render with digits
// at inconsistent heights in most fonts, because the single-digit superscript
// codepoints come from different Unicode blocks. Any run of 2+ superscript
// digit characters is split out into a real <sup> with normal digits, which
// every font aligns correctly. A single superscript digit is left untouched,
// since it renders fine.
const SUP_MAP={"⁰":"0","¹":"1","²":"2","³":"3","⁴":"4","⁵":"5","⁶":"6","⁷":"7","⁸":"8","⁹":"9"}
function fixExp(text){if(typeof text!=="string")return text;return text.split(/([⁰¹²³⁴⁵⁶⁷⁸⁹]{2,})/g).map((p,i)=>/^[⁰¹²³⁴⁵⁶⁷⁸⁹]{2,}$/.test(p)?<sup key={i}>{p.split("").map(c=>SUP_MAP[c]).join("")}</sup>:p)}
// One AudioContext, created on first use and reused. Browsers cap the number
// of live contexts per page (Chrome stops at six), and past the cap the
// constructor throws into the catch below, so every later sound in the module
// goes silent with nothing in the console to say why. The context is built
// lazily rather than at import time, because one built before any user
// gesture starts suspended, which is what the resume on the way out handles.
// The context is shared with every other sound in the app. See audio.js:
// each file solving the cap on its own is what put the application past it.
function audioCtx() { return sharedAudioCtx() }
function playSound(t){try{const c=audioCtx();if(!c)return;const o=c.createOscillator(),g=c.createGain();o.connect(g);g.connect(c.destination);if(t==="correct"){o.frequency.value=523;g.gain.setValueAtTime(0.18,c.currentTime);g.gain.exponentialRampToValueAtTime(0.001,c.currentTime+0.4)}else{o.frequency.value=200;g.gain.setValueAtTime(0.12,c.currentTime);g.gain.exponentialRampToValueAtTime(0.001,c.currentTime+0.25)};o.start();o.stop(c.currentTime+0.5);o.onended=()=>{try{o.disconnect();g.disconnect()}catch{}}}catch(e){}}

// Deferred UI steps. A bare setTimeout that schedules a setState keeps no
// handle, so a component unmounted inside the delay (the whole module
// unmounts on navigation) goes on firing into a dead tree and holds its
// closure alive. `later` is the same call with the handle kept and cleared on
// unmount.
function useTimers(){
  const handles=useRef([])
  useEffect(()=>()=>{handles.current.forEach(clearTimeout);handles.current=[]},[])
  return(fn,ms)=>{
    const h=setTimeout(()=>{
      handles.current=handles.current.filter(x=>x!==h)
      fn()
    },ms)
    handles.current.push(h)
    return h
  }
}
// The staging band the other modules use: full column width, says what is
// coming, and puts the join at the top of the screen when pressed.
function ContinueButton({ dark, onClick, label="Keep going", color, done, step, of }) {
  const pal = P(dark)
  return <Seam dark={dark} accent={color || pal.warm} done={done} onClick={onClick}
    step={step} of={of} label={String(label).replace(/\s*→\s*$/, "")}/>
}

function LevelBadge({dark,label}){const pal=P(dark);return<div style={{background:dark?"rgba(96,48,192,0.15)":"rgba(96,48,192,0.11)",border:`1.5px solid ${pal.viol}`,borderRadius:12,padding:"0.6rem 1rem",marginBottom:"0.8rem",fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",color:pal.violT,fontWeight:700,textAlign:"center"}}>{label}</div>}
function Next({dark,onClick,label}){const pal=P(dark);return<motion.button data-kaus-next="" data-hold="" whileHover={{y:-2,boxShadow:`0 8px 24px ${pal.viol}44`}} whileTap={{scale:0.97}} onClick={() => { onClick && onClick(); scrollPageToTop() }} style={{width:"100%",padding:"0.9rem",background:pal.violF,border:"none",borderRadius:12,color:"#fff",fontSize:"1.12rem",fontWeight:700,cursor:"pointer",boxShadow:`0 6px 20px ${pal.viol}44`}}>{label||"Continue →"}</motion.button>}
// Anti-repeat picker for Coach Pi's reaction lines. Each call site passes a
// ref of its own (useRef(-1)), so the exact same line never lands twice in a
// row there.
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
// These pools fire from many different probability questions, so they stay
// concept-agnostic. They react to how the right answer is usually reached
// here, by running the numbers rather than trusting a gut feeling, instead of
// offering generic praise.
const CORRECT_LINES=[
  "Yes, and I would bet that is not what your gut said thirty seconds ago.",
  "That one. Reasoned instead of guessed, which is the trick this chapter turns on.",
  "Right. Probability is where instinct usually goes to be wrong, and it was not this time.",
  "Got it, and you got there by naming what was actually being asked rather than what it sounded like.",
  "Yes. Once it is set out properly it could not have been anything else.",
  "There. It only looks obvious now, which is the annoying thing about all of this.",
  "Correct. You counted the outcomes that matter against all the outcomes there are, and nothing more.",
  "Yes. You kept hold of what was already known, which is where most of these questions are won.",
  "Right. You settled what the question was counting before you counted anything.",
  "That one. A probability is a ratio, and you kept the same universe top and bottom.",
  "Yes, and professional gamblers have lost money on exactly that question.",
  "Got it. The hard part was the wording and you read it properly.",
]
// A SHARED LINE MAY ASK, NEVER DIAGNOSE. This pool is drawn from at random on
// every wrong pick in the module, so no line in it can know which question it
// landed on. Lines that asserted what the reader had just done were therefore
// bluffing on most of the questions they reached, and a line that asserted how
// many options the card held was false wherever a question has fewer. A line
// may ask, or name something worth checking; the sentence that says what
// actually went wrong is the per-question note, written for its own question,
// and it is the only thing allowed to diagnose.
const MCQ_WRONG_LINES=[
  "Not it. In probability the answer that feels right is the first suspect, every time.",
  "Close, and close is where the trap lives here. Go and count it rather than feel it.",
  "No. Look at what is actually being asked, not at what sounds fair.",
  "Not that. Run the logic once more, slower than feels necessary. This subject has embarrassed everybody.",
  "Off, and this chapter is full of wrong answers that have fooled better people than either of us.",
  "No. Half the wrong answers in here are right answers to a neighbouring question. Which question is this.",
  "Not it. List the outcomes for a smaller version of the same thing and count them on the page.",
  "No. Does one event change the odds of the other. That single question decides this one.",
  "Close. What is the denominator, exactly. Most misses here are the wrong universe rather than the wrong count.",
  "No. At least one and exactly one are different questions, and they have different answers.",
]
// A challenge declares what KIND of moment it is, a quick check, a trap, a
// prediction, the last one on an idea, so consecutive questions do not look
// identical. `bridge` gives Pi a line written for THAT question, carrying
// over from what the slide has just taught. There is no pool of generic
// teases: a challenge either has something worth saying or Pi stays quiet.
// `trap` is used heavily in this module, because probability is the one topic
// where the intuitive answer is a genuine competitor.
const CHALLENGE_FLAVOURS={
  work:    {icon:"🛠",  label:"Put it to work",          rule:"solid" },
  quick:   {icon:"⚡",  label:"Quick one",               rule:"dotted"},
  trap:    {icon:"🪤",  label:"Mind the trap",           rule:"dashed"},
  predict: {icon:"🔮",  label:"Call it before you look", rule:"solid" },
  listen:  {icon:"👂",  label:"Were you listening?",     rule:"dotted"},
  prove:   {icon:"🧾",  label:"Prove it",                rule:"double"},
  last:    {icon:"🏁",  label:"Last one on this",        rule:"solid" },
}
// Per-slide narration that never blocks. Pi has one short line about the
// slide's topic but does not speak on mount: the intro waits for the reader's
// first interaction (a pointerdown or a scroll), speaks once, then gets out
// of the way. It never gates the content below it.
function SlideIntro({dark,beats}){
  const[open,setOpen]=useState(false)
  const anchorRef=useRef(null)
  // Every visited slide stays MOUNTED (hidden with display:none) so Previous
  // preserves earlier answers, while this intro arms a listener on `window`,
  // which does not care which slide is on screen. Clicking Next is itself a
  // pointerdown, so the slide being left would open ITS intro while hidden
  // and its Coach would speak with priority, interrupting whatever else is
  // talking. A slide hidden with display:none has no offsetParent; one merely
  // scrolled past still has one, and that is the distinction this guard
  // needs.
  const onScreen=()=>{const el=anchorRef.current;return !!el&&el.offsetParent!==null}
  // ARRIVING IS THE TRIGGER, NOT TOUCHING.
  //
  // This used to arm a listener and wait for the reader's first tap, which
  // on a slide people read before they touch anything means Pi introducing
  // the slide when the slide is already behind them. The line belongs at
  // the top, so it goes out as soon as this slide is the one on screen.
  //
  // It still cannot simply fire on mount: every visited slide stays mounted
  // and hidden, so a slide that mounts behind the current one would speak
  // from off screen and fight for the voice. The poll below asks the one
  // question that tells them apart, and keeps asking, so coming back with
  // Previous also gets its line. The short delay lets the slide's entrance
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
// Four hues that identify the four option slots in a challenge, so A, B, C
// and D are told apart by colour and not only by a letter. They are
// deliberately NOT the palette's sage or the wrong-answer red: those two mean
// "correct" and "incorrect" everywhere in this app, and an option must not
// look as though it is already giving the answer away before a pick.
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
// `explanation` as one paragraph gives every explanation in the project the
// same shape however different its content. These four pieces are the
// vocabulary an explanation is built from instead, and a call site picks the
// one or two that fit ITS idea. See _EXPLANATION_STANDARD.md.
//
//   ExFacts    a row of 2-4 parallel things contrasted (prior vs posterior)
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

export function ExSteps({dark,steps=[],accent}){
  const pal=P(dark)
  const col=accent||pal.warm
  // The steps hang off one accent rail, each arriving under the one before
  // it, and the final line, where the answer lands, carries the weight.
  // Numbered boxes make an argument look like an assembly manual, and the
  // number tells the reader nothing the order of the lines does not already
  // say.
  return<div className="ex-steps" style={{display:"flex",flexDirection:"column",gap:"0.15rem",marginTop:"0.2rem","--emph":col}}>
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
            fontWeight:last?700:400,paddingBottom:last?0:"0.75rem"}}>{st}</div>
        </motion.div>
      )
    })}
  </div>
}

export function ExFormula({dark,formula,caption,accent}){
  const pal=P(dark)
  const col=accent||pal.warm
  return<motion.div initial={{opacity:0,scale:0.96}} animate={{opacity:1,scale:1}}
    transition={{delay:0.18,type:"spring",stiffness:280,damping:22}}
    style={{marginTop:"0.75rem",borderRadius:12,overflow:"hidden",border:`1.5px solid ${col}59`}}>
    <div style={{background:dark?`${col}20`:`${col}12`,padding:"0.85rem 1rem",textAlign:"center"}}>
      {/* MEASURED AT 320: this frame gives a formula 178px, and the
          longest one in the app, "n(n−1)···(n−k+1)", is 203 at 1.7rem, so
          it ran out through a frame with overflow hidden. The size
          follows the width and is back at 1.7rem by 315, so nothing but
          the narrowest phone sees a smaller one. */}
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"clamp(1.15rem,5.4vw,1.7rem)",fontWeight:800,
        color:TXT(col, dark),lineHeight:1.2,letterSpacing:"0.01em"}}>{formula}</div>
    </div>
    {caption&&<div style={{padding:"0.8rem 1rem",fontSize:"1.3rem",color:pal.ink2,lineHeight:1.6,
      background:dark?"rgba(0,0,0,0.18)":"rgba(255,255,255,0.55)"}}>{caption}</div>}
  </motion.div>
}

export // THE WARNING GLYPH USED TO STAND BESIDE THE TEXT, NOT ABOVE IT.
// A 1.3rem emoji plus its 0.7rem gutter is about 31px, and this note is
// usually three or four cards deep by the time it renders, so the body came
// out at 117px on a phone: ten characters a line, which is a column of word
// fragments rather than a paragraph. Three modules already set the mark as an
// absolute bar with the label on its own row; this is that shape, so every
// note in the project now reads the same and the text gets the full width.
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

function ExNote({dark,children,accent,label="Watch out"}){
  const pal=P(dark)
  const col=accent||pal.warm
  return <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.22}}
    className="kaus-notex" style={{marginTop:"0.85rem",position:"relative",overflow:"hidden",
      borderRadius:12,padding:"0.78rem 1rem 0.88rem 1.15rem",
      border:`1px solid ${col}33`,
      background:dark?`${col}16`:`${col}0d`}}>
    <span aria-hidden="true" style={{position:"absolute",left:0,top:0,bottom:0,width:5,
      background:col}}/>
    <div style={{display:"flex",alignItems:"center",gap:"0.45rem",marginBottom:"0.3rem"}}>
      <span aria-hidden="true" style={{fontSize:"1.03rem",lineHeight:1,flexShrink:0}}>⚠️</span>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
        letterSpacing:"0.12em",textTransform:"uppercase",color:TXT(col, dark),marginBottom:0}}>{label}</div>
    </div>
    <div className="kaus-prose" style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.62}}>{children}</div>
  </motion.div>
}

// The closed button carries a slow looping pulse-ring (the "there is
// something here, try me" cue) plus a periodic wiggle on the bulb, and the
// reveal has a gradient header, a spring-in bulb pop and a soft shadow, so
// asking for the hint reads as a small reward rather than a plain expand.
function HintButton({hint,dark,accent, onOpen}){
  const pal=P(dark)
  const[shown,setShown]=useState(false)
  if(!hint)return null
  const col=accent||pal.sand
  return<div style={{marginBottom:"0.9rem"}}>
    {!shown?<motion.button whileHover={{scale:1.05,y:-2}} whileTap={{scale:0.96}}
      animate={{boxShadow:[`0 0 0 0 ${col}00`,`0 0 0 7px ${col}22`,`0 0 0 0 ${col}00`]}}
      transition={{boxShadow:{duration:2.4,repeat:Infinity,ease:"easeInOut"}}}
      onClick={()=>{setShown(true);onOpen&&onOpen()}}
      style={{display:"flex",alignItems:"center",gap:"0.55rem",background:dark?`${col}14`:`${col}0a`,cursor:"pointer",
        border:`1.5px solid ${col}`,borderRadius:12,padding:"0.6rem 1.15rem",
        fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",color:pal.ink,fontWeight:700,letterSpacing:"0.04em"}}>
      <motion.span animate={{rotate:[0,-14,12,-8,0]}} transition={{duration:1.6,repeat:Infinity,repeatDelay:1.6}}
        style={{fontSize:"1.2rem",display:"inline-block"}}>💡</motion.span>
      <span>Need a hint?</span>
    </motion.button>:<motion.div initial={{opacity:0,y:-8,scale:0.94}} animate={{opacity:1,y:0,scale:1}}
      transition={{type:"spring",stiffness:300,damping:20}}>
      <div style={{borderRadius:12,overflow:"hidden",boxShadow:dark?`0 8px 24px ${col}30`:`0 8px 20px ${col}25`}}>
        <div style={{background:dark
              ? `linear-gradient(120deg, ${col}, ${col}bb)`
              // THE SECOND STOP WAS AN ALPHA: the accent at 73% over the
              // page is LIGHTER than the accent, so the white "HINT" ran
              // over a washed-out tail and measured 4.07:1, and 3.33:1 on
              // the palest accent. Two solid stops, each walked down by
              // whiteOn until white clears the bar, keep the run and lose
              // the hole in it.
              : `linear-gradient(120deg, ${whiteOn(col, 5.6)}, ${whiteOn(col, 4.6)})`,padding:"0.65rem 1.15rem",display:"flex",alignItems:"center",gap:"0.6rem"}}>
          <motion.span initial={{scale:0,rotate:-30}} animate={{scale:1,rotate:0}}
            transition={{type:"spring",stiffness:420,damping:14,delay:0.08}}
            style={{fontSize:"1.2rem",display:"inline-block"}}>💡</motion.span>
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",color:"#fff",fontWeight:800,textTransform:"uppercase",letterSpacing:"0.11em"}}>Hint</span>
        </div>
        {/* The hint payload gets as much attention as the button that opens
            it: the text sits at reading size, a string hint arrives one
            sentence at a time with a stagger rather than as one block, and
            anything an author marked with <strong> gets the same tinted
            monospace treatment the explanation panel uses, so a formula
            inside a hint reads as a formula. None of this requires a call
            site to change. */}
        <div className="hint-body kaus-cardx" style={{background:dark?`${col}1c`:`${col}0d`,padding:"1.15rem 1.3rem",borderRight: `1.5px solid ${col}`, borderBottom: `1.5px solid ${col}`, borderLeft: `1.5px solid ${col}`,borderTop:"none"}}>
          <style>{`.hint-body strong { font-family:'DM Mono',monospace; font-weight:800; color:color-mix(in srgb, currentColor 26%, var(--emph, #2d5a4e)); }`}</style>
          {/* Pi hands the hint over, and each sentence is its own beat, which
              turns a two-sentence hint into two visible moves instead of one
              grey lump. Pi is silent here on purpose: the text alongside IS
              the delivery, and a second voice reading it over the challenge
              coach would be two Pis at once. */}
          {/* The beats carry no numerals. A 0.72rem digit inside a 22px
              filled disc is too small to read comfortably and too heavy
              to ignore, so it takes the eye off the sentence without
              being legible itself, and it carries no information either:
              two or three sentences read top to bottom are already in
              order.

              What stands in for it is a thread, a hairline rail with a
              dot on each beat, which is the same sequence expressed by
              position instead of by notation. The last dot wears a soft
              ring, so the payoff line is marked as the landing point
              without a word.

              Each marker sits in a cell exactly one line-height tall and
              centres inside it, so it stays on the first line at any type
              size, and the rail runs from the first dot's centre to the
              last one's by construction. A hand-tuned `marginTop` on the
              first line drifts the moment the type size changes. */}
          {(()=>{
            const parts=(typeof hint==="string"?hint.replace(/([.!?])\s+/g,"$1\u0000").split("\u0000").filter(Boolean):[hint])
            const many=parts.length>1
            const LINE="2.07rem"   // 1.23rem type at 1.68 line-height
            return<div style={{display:"flex",gap:"0.95rem",alignItems:"flex-start"}}>
              <motion.div initial={{opacity:0,scale:0.8,x:-8}} animate={{opacity:1,scale:1,x:0}}
                transition={{type:"spring",stiffness:320,damping:20,delay:0.1}}
                style={{flexShrink:0,marginTop:"-0.3rem"}}>
                <Coach mood="thinking" size={36} showBubble={false} autoSpeak={false} dark={dark}/>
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
                  return<motion.div key={i} initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}
                    transition={{delay:0.24+i*0.24,type:"spring",stiffness:300,damping:24}}
                    style={{display:"flex",gap:"0.8rem",alignItems:"flex-start",marginTop:i?"0.9rem":0}}>
                    {many&&<span aria-hidden="true" style={{flexShrink:0,width:12,height:LINE,
                      display:"flex",alignItems:"center",justifyContent:"center"}}>
                      <span style={{width:lastOne?11:9,height:lastOne?11:9,borderRadius:"50%",
                        background:col,display:"block",
                        boxShadow:lastOne?`0 0 0 3.5px ${col}2e`:"none"}}/>
                    </span>}
                    <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
                      lineHeight:1.68,display:"block",flex:1,minWidth:0}}>
                      {part}
                    </span>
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

// The shared challenge banner that every question in this module opens with:
// an icon, the flavour's own word, the per-question label as a filled pill
// and a rule underneath, so there is no ambiguity that the slide has switched
// from reading to being tested. The icon, the word and the rule all come from
// `flavour`, so consecutive questions do not open identically. The signature
// is additive: a call site that passes no flavour gets `work`.
function ChallengeBanner({col,label,dark,flavour="work"}){
  const FLAV=CHALLENGE_FLAVOURS[flavour]||CHALLENGE_FLAVOURS.work
  return<>
    <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",flexWrap:"wrap",gap:"0.5rem",marginBottom:"0.7rem"}}>
      <div style={{display:"flex",alignItems:"center",gap:"0.55rem"}}>
        <span aria-hidden="true" style={{fontSize:"1.12rem",display:"inline-block",
            lineHeight:1,opacity:0.85}}>{FLAV.icon}</span>
        <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:800,
          letterSpacing:"0.1em",textTransform:"uppercase",color:TXT(col, dark)}}>{FLAV.label}</span>
      </div>
      {label&&<span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,
        letterSpacing:"0.06em",textTransform:"uppercase",color:TXT(col, dark),
        background:"transparent",border:`1px solid ${col}55`,
        padding:"0.18rem 0.55rem",borderRadius:20}}>{label}</span>}
    </div>
    {FLAV.rule==="solid"
      ?<div style={{height:2,width:"100%",borderRadius:2,marginBottom:"0.9rem",
          background:`linear-gradient(90deg, ${col}aa, ${col}00)`}}/>
      :<div style={{height:0,width:"100%",marginBottom:"0.9rem",
          borderTop:`${FLAV.rule==="double"?3:2}px ${FLAV.rule} ${col}`,opacity:0.5}}/>}
  </>
}

// THE SET-UP IS THE FIRST LINE OF THE QUESTION, NOT A SPEECH ABOVE IT.
// This was a bubble with an avatar, then a bare line with an avatar and a
// speaker button, sitting above the challenge banner, with the question in
// its own card underneath: one question drawn as three separate things.
// Simone, about several slides: "voglio che la compatti alla domanda e che la
// scrivi come la stessa, cosi organizzi anche meglio lo spazio."
// It now renders exactly like AskBlock's own set-up line, directly above the
// ask inside the same card, so the two read as one block. Pi still reads the
// question aloud from the card's own controls.
function CoachBridge({dark,bridge,answered,onDone}){
  if(answered||!bridge)return null
  const pal=P(dark)
  return(
    <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:500,
      color:pal.ink,lineHeight:1.5,marginBottom:"0.1rem"}}>{bridge}</div>
  )
}

// Three things are offered around a question and each has to earn its place:
// the hand-over above the arena, because it is about the lesson just left;
// the hint, because the reader asks for it; and `coachTip`, Pi's read of the
// question, rendered by `CoachRead` inside the ask card. A line whose only
// content is that the options are options earns none of the reader's
// attention however well it is drawn.

// The scoped rule below turns every <strong> already written into an
// explanation string into a monospace value in ITS OWN inline colour, so
// computed values and punchlines stand out of the prose with no rewriting of
// the explanation content. The value keeps that monospace and takes a
// coloured rule underneath rather than a filled block behind it, which would
// cut the number out of the sentence that gives it meaning. `takeaway` is the
// one generalisable line worth carrying to the next question. It leads, at
// heading size, before the working, on a wrong answer as much as on a right
// one, because the reader who just missed the question is the one who most
// needs it stated outright.
const MCQ_EXPLAIN_CSS=`.mcq-explain strong { font-family:'DM Mono',monospace; font-weight:800; color:color-mix(in srgb, currentColor 26%, var(--emph, #2d5a4e)); }`
// THE ONE THING THE READER IS MEANT TO LEAVE WITH, and it is sized like it.
// Simone, on chapter 1: "rendila piu bella e importante, cosi e brutta e
// sottovalutata." It used to be a quiet card with a small mono label, which
// read as a footnote to the slide rather than its conclusion. It is one
// block in all twenty two chapters now: a filled band with a key, then the
// sentence at heading size. The band fill is the hue's F-surface, which is
// the only version of it that can carry white type at 4.5:1; the raw hue was
// tuned to be read AS text on a light page and measures under 3:1 as a
// surface.
function Takeaway({ dark, children, col }) {
  const pal = P(dark)
  if (!children) return null
  const c = col || pal.sand
  const band = (() => { for (const k of ["warm","sage","sand","blue","viol","teal",
    "bronze","rose","gold","plum","olive","sky","clay"])
    if (pal[k] === c && pal[k + "F"]) return pal[k + "F"]
    return c })()
  return (
    <motion.div initial={{opacity:0,y:10}} animate={{opacity:1,y:0}}
      transition={{delay:0.3,duration:0.4,ease:"easeOut"}}
      style={{borderRadius:16,overflow:"hidden",
        border:`2px solid ${c}`,
        background:dark?`${c}1e`:`${c}10`,
        boxShadow:dark?`0 10px 30px ${c}26`:`0 8px 24px ${c}1f`}}>
      <div style={{background:band,padding:"0.62rem 1.1rem",
        display:"flex",alignItems:"center",gap:"0.6rem"}}>
        <span aria-hidden="true" style={{fontSize:"1.05rem",lineHeight:1}}>🔑</span>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.96rem",fontWeight:800,
          letterSpacing:"0.16em",textTransform:"uppercase",color:"rgba(255,255,255,0.97)"}}>
          the one thing to keep
        </div>
      </div>
      <div className="kaus-cardx" style={{padding:"1.05rem 1.15rem 1.15rem"}}>
        <div className="kaus-point" style={{fontFamily:"'Fraunces',serif",
          fontSize:"clamp(1.42rem,5vw,1.68rem)",
          fontWeight:700,color:pal.ink,lineHeight:1.5,letterSpacing:"-0.01em",
          overflowWrap:"anywhere"}}>{children}</div>
      </div>
    </motion.div>
  )
}
function ExplainPanel({children,dark,col,takeaway}){
  const pal=P(dark)
  return<div style={{display:"flex",flexDirection:"column",gap:"0.85rem"}}>
    <Takeaway dark={dark}>{takeaway}</Takeaway>
    <div className="mcq-explain">
      <style>{MCQ_EXPLAIN_CSS}</style>
      <div style={{display:"flex",alignItems:"center",gap:"0.45rem",marginBottom:"0.6rem"}}>
        <span style={{fontSize:"1.12rem"}}>📐</span>
        <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
          letterSpacing:"0.12em",textTransform:"uppercase",color:TXT(col, dark)||pal.sageT}}>How it follows</span>
      </div>
      <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75}}>{children}</div>
    </div>
  </div>
}
// ── The slide verdict ────────────────────────────────────────────────────────
// Every question on a slide reports how it went, first try or not, hint
// opened or not, and Pi reads that back at the foot of the slide, so a slide
// does not end the same way whether it was walked straight through or fought
// for twenty minutes.
//
// It is deliberately NOT a score. The slide that had to be come back to gets
// the better sentence, because it is the one that actually taught something.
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
function SlideVerdict(){
  // DRAWS NOTHING, DELIBERATELY. This card used to sit at the foot of
  // every slide and remark on how the reader had done on it. Simone:
  // "perche sono futili". It also broke this project's own rule that Pi
  // teaches rather than comments, and it was spending the last word of
  // all 196 slides doing it. It was first neutered to `return null` with
  // the body left unreachable below; the body is now gone from all
  // sixteen chapters that carried a copy. The tally machinery above is
  // still live, because the slides still record their answers.
  return null
}
function MCQ(props){
  const tally = useSlideTally(props.slide)
  const outer = props.onAnswer
  return <MCQInner {...props} onHintOpen={tally.onHint}
    onAnswer={(ok)=>{ tally.mark(ok); outer && outer(ok) }}/>
}
// WHERE IT WENT. A wrong pick used to be answered only by the coach's short
// line and by material about the question itself, so the same words came back
// whichever wrong option the reader chose. This band carries the sentence
// written for THAT option, and it never names the answer: the card stays open.
function WrongNote({ dark, children }) {
  const pal = P(dark)
  if (!children) return null
  return (
    <motion.div initial={{opacity:0,y:4}} animate={{opacity:1,y:0}}
      style={{marginTop:"0.2rem", marginBottom:"0.75rem", position:"relative",
        borderRadius:12, overflow:"hidden",
        background: dark ? "rgba(0,0,0,0.22)" : "rgba(255,255,255,0.72)",
        border:"1.5px solid rgba(163,45,45,0.35)",
        padding:"0.7rem 0.95rem 0.75rem 1.15rem"}}>
      <span aria-hidden="true" style={{position:"absolute",left:0,top:0,bottom:0,
        width:5,background:"#A32D2D"}}/>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
        letterSpacing:"0.13em",textTransform:"uppercase",
        color:TXT("#A32D2D", dark),marginBottom:"0.3rem"}}>where it went</div>
      <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.6,
        overflowWrap:"anywhere"}}>{children}</div>
    </motion.div>
  )
}

function MCQInner({given, onHintOpen, q,options,correct,explanation,takeaway,hint,dark,onAnswer,topic="Check the idea",flavour,bridge,accent,coachTip,correctMsgRef:sharedCorrectRef,wrongMsgRef:sharedWrongRef,wrongNote,wrongNotes}){
  const pal=P(dark)
  const col=accent||pal.warm
  const[sel,setSel]=useState(null)
  const[shuffled]=useState(()=>{const idx=options.map((_,i)=>i);for(let i=idx.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[idx[i],idx[j]]=[idx[j],idx[i]]};return idx})
  const newCorrect=shuffled.indexOf(correct)
  const ok=sel===newCorrect
  // Pi's reaction is computed once per pick and reused as both the visible
  // header text and the embedded Coach's spoken message, so the feedback
  // lands inside this already-visible box rather than depending on the corner
  // CoachOverlay avatar, which is easy to miss.
  const[reaction,setReaction]=useState("")
  // A slide mounting several questions can hand down ONE shared ref pair, so
  // two adjacent questions cannot land on the same reaction line by chance. A
  // ref born fresh inside each instance only ever stops one question from
  // repeating itself. A single-question slide passes nothing and keeps its
  // own private refs.
  const localCorrectRef=useRef(-1)
  const localWrongRef=useRef(-1)
  const correctMsgRef=sharedCorrectRef||localCorrectRef
  const wrongMsgRef=sharedWrongRef||localWrongRef
  // A call site hands Pi a real `coachTip`: the rule that applies, the trap,
  // what to look at first. There is no fallback pool of encouragement, so Pi
  // either has something worth saying or stays silent. Nothing about the
  // question is withheld while a voice finishes speaking; the tip is text,
  // under the ask.
  function choose(i){
    if(ok)return
    setSel(i)
    const right=i===newCorrect
    playSound(right?"correct":"wrong")
    setReaction(right?randomVariant(CORRECT_LINES,correctMsgRef):randomVariant(MCQ_WRONG_LINES,wrongMsgRef))
    onAnswer(right)
  }
  // The challenge is a self-contained arena rather than a flat card on the
  // same background as the lesson above it: its own bordered, tinted panel
  // with a soft glow in the slide's colour, so where the reading stops and
  // the test starts is visible without reading a word. The question sits in a
  // card of its own, and the options are a responsive grid rather than a
  // column, each letter with its own hue, dealing themselves in one at a
  // time.
  return<div className="kaus-challenge" style={{position:"relative",overflow:"hidden",borderRadius:20,marginTop:"1.2rem",
    border:`2px solid ${col}4d`,padding:"1.25rem clamp(0.8rem, 3.6vw, 1.35rem) 1.35rem",
    background:dark?`linear-gradient(150deg, ${col}16, rgba(0,0,0,0.18) 62%)`
      :`linear-gradient(150deg, ${col}0f, rgba(255,255,255,0.7) 62%)`,
    boxShadow:dark?`0 10px 34px ${col}22`:`0 10px 30px ${col}1a`}}>
    <div aria-hidden="true" style={{position:"absolute",top:-70,right:-60,width:200,height:200,
      borderRadius:"50%",background:col,opacity:dark?0.14:0.09,filter:"blur(60px)",pointerEvents:"none"}}/>
    {/* The hand-over sits ABOVE the banner: it is about the lesson the reader
        has just finished, not about the question underneath it. */}
    <div style={{position:"relative"}}>
      <ChallengeBanner col={col} label={topic} dark={dark} flavour={flavour}/>
    </div>
    {/* The question, in a card of its own, so it is never mistaken for one
        more paragraph of the lesson. Pi's read of it sits inside this same
        card, in a block of its own: it is part of the ask rather than a block
        stacked after it, and it shows only before a pick, because once the
        feedback box below has its own Coach the tip has been answered. */}
    <div className="kaus-cardx" style={{position:"relative",borderRadius:16,padding:"0.95rem 1.1rem",
      border:`1.5px solid ${col}45`,background:dark?"rgba(0,0,0,0.22)":"rgba(255,255,255,0.72)",
      marginBottom:"1rem"}}>
      <AskBlock lead={(sel!==null)?null:(bridge)} node={q} given={given} col={col} dark={dark}/>
      {/* Pi's read of the question, under the ask. Without this render
          `coachTip` is destructured and never shown, and every read written
          into the banks stays invisible. */}
      <CoachRead tip={coachTip} answered={sel!==null} dark={dark} col={col} id="prob-mcq"/>
    </div>
    {hint&&<div style={{position:"relative"}}><HintButton hint={hint} dark={dark} accent={col} onOpen={onHintOpen}/></div>}
    <div style={{position:"relative",display:"flex",alignItems:"center",gap:"0.5rem",marginBottom:"0.55rem"}}>
      <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
        letterSpacing:"0.14em",textTransform:"uppercase",color:pal.ink2}}>
        {sel===null?`Pick one of ${options.length}`:ok?"Solved":"Try another"}
      </span>
      <span style={{flex:1,height:1,background:pal.bdr}}/>
    </div>
    <div style={{position:"relative",display:"grid",gap:"0.65rem",
      gridTemplateColumns:"repeat(auto-fit,minmax(min(255px, 100%), 1fr))"}}>
      {shuffled.map((origIdx,i)=>{
        const opt=options[origIdx]
        const hue=OPT_HUES(dark)[i%4]
          const hueT=OPT_HUES_T(dark)[i%4]
        const isSelected=sel===i
        const isCorrectPick=isSelected&&ok
        const isWrongPick=isSelected&&!ok
        const dimmed=ok&&!isSelected   // Dim only once the question is solved. Fading the alternatives after a wrong pick makes them look disabled exactly when the reader should be trying another one.
        let bg=dark?"rgba(255,255,255,0.03)":"#fff",brd=`${hue}55`,txt=pal.ink,fw=600,sh="none"
        if(isCorrectPick){bg=dark?"rgba(45,90,78,0.24)":"rgba(45,90,78,0.1)";brd=pal.sage;txt=pal.sage;fw=800;sh="0 6px 20px rgba(45,90,78,0.28)"}
        if(isWrongPick){bg=dark?"rgba(163,45,45,0.22)":"rgba(163,45,45,0.11)";brd="#A32D2D";txt="#A32D2D";sh="0 6px 20px rgba(163,45,45,0.22)"}
        return<motion.button key={i}
          initial={{opacity:0,y:14,scale:0.97}}
          animate={isWrongPick
            ?{opacity:1,y:0,scale:1,x:[0,-7,7,-5,5,0]}
            :{opacity:dimmed?0.55:1,y:0,scale:1,x:0}}
          transition={isWrongPick
            ?{x:{duration:0.42}}
            :{delay:0.06+i*0.07,type:"spring",stiffness:290,damping:22}}
          whileHover={!ok?{y:-3,scale:1.02,boxShadow:`0 10px 24px ${hue}3d`}:{}} whileTap={!ok?{scale:0.975}:{}}
          onClick={()=>choose(i)}
          style={{padding:"0.95rem clamp(0.62rem, 2.9vw, 1.05rem)",borderRadius:16,border:`2px solid ${brd}`,textAlign:"left",fontSize:"1.3rem",
            cursor:ok?"default":"pointer",background:bg,color:TXT(txt, dark),fontWeight:fw,fontFamily:"inherit",
            display:"flex",alignItems:"center",gap:"clamp(0.5rem, 2vw, 0.8rem)",width:"100%",lineHeight:1.4,boxShadow:sh}}>
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",width:"clamp(30px, 8.4vw, 36px)",height:"clamp(30px, 8.4vw, 36px)",flexShrink:0,
            fontWeight:800,display:"flex",alignItems:"center",justifyContent:"center",borderRadius:12,
            background:isCorrectPick?pal.sageF:isWrongPick?"#A32D2D":`${hue}1f`,
            border:`1.5px solid ${isCorrectPick?pal.sage:isWrongPick?"#A32D2D":`${hue}80`}`,
            color:TXT((isCorrectPick||isWrongPick)?"#fff":hueT, dark)}}>
            {isCorrectPick?"✓":isWrongPick?"✗":String.fromCharCode(65+i)}
          </span>
          <span style={{minWidth:0}}>{opt}</span>
        </motion.button>
      })}
    </div>
    {sel!==null&&<motion.div initial={{opacity:0,y:ok?-4:4}} animate={{opacity:1,y:0}}
      className="kaus-ansx kaus-cardx" style={{position:"relative",marginTop:"1rem",padding:"1.05rem 1.2rem",borderRadius:12,background:ok?"rgba(45,90,78,0.12)":"rgba(163,45,45,0.1)",
        border:`2px solid ${ok?"#2D5A4E":"#A32D2D"}`,
        boxShadow:ok?"0 6px 22px rgba(45,90,78,0.18)":"0 6px 22px rgba(163,45,45,0.15)"}}>
      <div style={{marginBottom:"0.7rem"}}>
        <Coach mood={ok?"correct":"wrong"} message={reaction||(ok?"That is it.":"No, not that one.")} size={36} showBubble={true} autoSpeak dark={dark}/>
        {/* `sel` is the position ON SCREEN after the deal, so it has to be mapped
          back through the order before it can index a source-ordered list. */}
      {!ok && <WrongNote dark={dark}>
        {(wrongNotes && sel!==null && wrongNotes[shuffled[sel]]) || wrongNote}
      </WrongNote>}
      </div>
      <ExplainPanel dark={dark} takeaway={takeaway}>{explanation}</ExplainPanel>
    </motion.div>}
  </div>
}

// Drag-based control, with no native <input type="range">. Pointer-drag
// across a filled track, with a spring-animated knob (disabled while actively
// dragging so that it tracks the pointer exactly).
function RangeSlider({value,min,max,step=1,onChange,color,dark,ariaLabel,valueText}){
  const trackRef=useRef(null)
  const[dragging,setDragging]=useState(false)
  const pct=Math.max(0,Math.min(100,(value-min)/(max-min)*100))
  const trackBg=dark?"rgba(255,255,255,0.12)":"rgba(0,0,0,0.08)"
  function valAt(clientX){
    if(!trackRef.current)return value
    const rect=trackRef.current.getBoundingClientRect()
    const t=Math.min(1,Math.max(0,(clientX - rect.left - 13) / Math.max(1, rect.width - 26)))
    const raw=min+t*(max-min)
    const snapped=Math.round(raw/step)*step
    return Math.min(max,Math.max(min,Math.round(snapped*1000)/1000))
  }
  function down(e){
    e.currentTarget.setPointerCapture(e.pointerId)
    setDragging(true)
    onChange(valAt(e.clientX))
  }
  function move(e){ if(dragging) onChange(valAt(e.clientX)) }
  function up(){ setDragging(false) }
  return <div style={{width:"100%"}}>
    <div ref={trackRef}
      {...sliderKeys({value, min, max, step: step, onChange: onChange, disabled: undefined})}
      {...sliderAria({value, min, max, label: ariaLabel, valueText, disabled: undefined})}
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
      style={{
        position:"relative",width:"100%",height:34,borderRadius:16,
        touchAction:"none",cursor:"pointer",
        background:`linear-gradient(to right, ${color} 0%, ${color} ${pct}%, ${trackBg} ${pct}%, ${trackBg} 100%)`,
      }}>
      <motion.div animate={{left:`calc(${pct}% + ${(13 - pct*26/100).toFixed(2)}px)`}}
        transition={dragging?{duration:0}:{type:"spring",stiffness:420,damping:32}}
        style={{
          position:"absolute",top:"50%",width:26,height:26,borderRadius:"50%",boxSizing:"border-box",
          background:color,border:`3px solid ${dark?"#1a1510":"#ffffff"}`,
          boxShadow:"0 2px 8px rgba(0,0,0,0.35)",
          translate:"-50% -50%",pointerEvents:"none"}}/>
    </div>
  </div>
}

// No module-level combinations helper lives here. The one slide that needs
// combinations (PROB_S6) defines its own multiplicative C(n,k), which is
// exact for the sizes used there and does not overflow the way a ratio of
// factorials does.

// -- S0: module-level intro slide, card-based, concept only, with no
// UI-mechanic instructions (drag this, tap that) since none of those controls
// have been seen yet: a few real-world example cards, the core equation alone
// in one big highlighted card, then short preview cards for what is ahead.
// Every interactive element states, in one short line each: what it lets you
// change, what to watch while you change it, and what it proves. A playground
// that cannot answer the third one is a toy. Three chips, the third carrying
// the weight.

function PROB_S0({next,dark}){
  const pal=P(dark)
  // THE RIM CHIPS AND THE COMING-ATTRACTIONS STACK ARE BOTH GONE.
  // Three dashed circles sat on the wheel — 🏥 Medical testing, 🎰 Casino
  // odds, 🌦️ Weather forecasts — with a label row under the felt, and under
  // the hero one line did the explaining: "A medical test, a roulette wheel,
  // tomorrow's forecast. All the same move: count what you want, count what
  // could happen, divide." Three names and a slogan. Lower down, three more
  // chips promised what the chapter would cover later.
  // Simone, about this pattern across the whole project: the page shows a
  // lot and makes sure of nothing. One of the three is now told properly —
  // the forecast, because it is the probability every reader has already
  // been handed hundreds of times and almost nobody has had explained — and
  // the promise chips are deleted outright.
  // The slide promises that nothing gets explained before it is played, and
  // the one condition it calls "the whole slide" used to be a reveal. It is
  // the ask now, and this opens the statement of it.
  const[condDone,setCondDone]=useState(false)
  const pi = useCoachCompanion({ dark, wrongThreshold: 1 })
  return<>
    <CoachTakeover {...pi.takeoverProps}/>
    <SlideIntro dark={dark} beats={[
      {mood:"thinking",eyebrow:"Coach Pi",
       text:"Every odds question in here is counting wearing a disguise. Once you see that, the paradoxes stop being magic."},
    ]}/>

    {/* A route: one beat at a time, the way on says where it goes, and
        nothing the reader has not reached yet sits below them. */}
    <Path stack dark={dark} col={pal.warm} beats={[
      {node:<>
    <motion.div initial={{opacity:0,y:-6}} animate={{opacity:1,y:0}} style={{textAlign:"center",marginBottom:"1.1rem"}}>
      <div className="kaus-eyebrow" style={{display:"flex",alignItems:"center",justifyContent:"center",gap:"0.55rem",marginBottom:"1.3rem"}}>
        <div style={{width:"20px",height:"3px",borderRadius:"2px",background:pal.gold,flexShrink:0}}/>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700,
          color:pal.goldT,textTransform:"uppercase",letterSpacing:"0.14em"}}>
          {/* The gold dash to the left is the eyebrow mark, and it is the
              same one on all sixty-one eyebrows in the project. This was the
              only one that also wore a bullet on each side, so the first
              thing a reader met in this chapter was decorated in a way
              nothing else in the app is. */}
          Probability
        </div>
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",fontWeight:800,letterSpacing:"-0.015em",
        color:pal.ink,lineHeight:1.22}}>
        Before you bet anything on anything:<br/>
        <span style={{color:pal.warmT}}>what is that number actually measuring?</span>
      </div>
    </motion.div>

    {/* Hero: a felt table with a spinning wheel as the centerpiece. The core
        concept lives in the wheel's own hub and the three real-world examples
        sit as chips on the rim. Nothing here is a bordered rectangular
        card. */}
    <motion.div initial={{opacity:0,scale:0.94}} animate={{opacity:1,scale:1}} transition={{delay:0.1,type:"spring",stiffness:180}}
      style={{position:"relative",maxWidth:340,margin:"0 auto 1.3rem",padding:"1.6rem 0.5rem",
        borderRadius:"50% / 18%",
        background:dark?`radial-gradient(ellipse at center, #14261e 0%, #0d1a14 75%)`:`radial-gradient(ellipse at center, #1d4a3a 0%, #123024 75%)`,
        boxShadow:`inset 0 0 0 6px ${pal.gold}55, 0 14px 32px rgba(0,0,0,0.28)`}}>

      <div style={{position:"relative",width:"100%",aspectRatio:"1/1",margin:"0.6rem auto 0",maxWidth:260}}>
        {/* THE DISC IS A CIRCLE AND IT SPINS, AND A SPINNING SQUARE BOX IS
            WIDER THAN THE SQUARE. A rotated element contributes its rotated
            bounding box to the page's scrollable area, so the wheel pushed the
            page about 7px sideways on a 320 phone and the amount changed as it
            turned. The rotation now happens inside a round clip that does not
            rotate, so nothing of it leaves the 260px it was given. The two
            rings move to the clip, because a box-shadow drawn outside an
            element is not clipped by that element's own overflow. */}
        <div style={{position:"absolute",inset:0,borderRadius:"50%",overflow:"hidden",
          boxShadow:`0 0 0 4px ${pal.gold}, 0 0 0 8px ${dark?"#0d1a14":"#123024"}`}}>
          <motion.div animate={{rotate:360}} transition={{duration:22,ease:"linear",repeat:Infinity}}
            style={{position:"absolute",inset:0,borderRadius:"50%",
              background:`repeating-conic-gradient(${pal.warm} 0deg 45deg, ${pal.viol} 45deg 90deg)`}}/>
        </div>
        {/* Hub: the core concept, embedded in the wheel itself. */}
        <div style={{position:"absolute",top:"50%",left:"50%",transform:"translate(-50%,-50%)",
          width:"58%",height:"58%",borderRadius:"50%",
          background:dark?"#1a1714":"#fffdf8",
          border:`2px solid ${pal.gold}`,
          display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",
          boxShadow:"0 4px 16px rgba(0,0,0,0.3)",textAlign:"center",padding:"0.4rem"}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:800,color:pal.warmT,letterSpacing:"-0.02em"}}>
            P(A) = |A|/|Ω|
          </div>
          {/* The disc behind this hub is eight equal sectors, four of
              them warm, so the formula in the hub has its own instance
              directly underneath it rather than an abstract scale. */}
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,color:pal.ink2,marginTop:"0.3rem",lineHeight:1.45}}>
            here: 4/8<br/>0 = never, 1 = always
          </div>
        </div>

      </div>

    </motion.div>

    <motion.div initial={{opacity:0}} animate={{opacity:1}} transition={{delay:0.9}}
      style={{marginBottom:"1.2rem"}}>
      {/* CUT FROM THREE PARAGRAPHS TO TWO: the wheel above is the figure,
          and a page of prose under it is the thing Simone objects to. */}
      <p className="kaus-prose" style={{fontSize:"1.3rem",lineHeight:1.68,color:pal.ink,
        margin:"0 0 0.7rem"}}>
        You have been handed probabilities your whole life without anyone explaining what they
        say. Your phone says there is a{" "}
        <strong style={{color:pal.warmT}}>70% chance of rain tomorrow</strong>.
      </p>
      <ExBeats dark={dark} accent={pal.warm} beats={[
        {k:"What it does not say", read:<>Not rain over 70% of the city, not rain for 70% of the
          day.</>},
        {k:"What it claims", read:<>The forecaster pulls up every day on record that arrived
          looking like today, this pressure, this wind, this much moisture, and counts. On about
          seven hundred of every thousand of them, it rained.</>},
        {k:"So it is a count, not a feeling", read:<>It is a{" "}
          <strong>count over all the ways things like this have gone</strong>, written as one
          number, and the wheel above is that same count stripped bare: eight equal slices, four
          of them orange.</>},
      ]}/>
      <p className="kaus-prose" style={{fontSize:"1.3rem",lineHeight:1.68,color:pal.ink,
        margin:"0.7rem 0 0"}}>
        Every probability ahead is that one division, and every mistake people make with it is a
        mistake about <b style={{color:pal.sandT,fontWeight:800}}><em>which cases were ever on the table</em></b>.
      </p>
    </motion.div>

      </>},
      {cue:"What has to be true about the sample space", node:<>
    {/* The formula in the wheel's hub says what it computes but not what
        Ω is or, far more importantly, what has to be TRUE about Ω before
        the fraction is allowed. That condition is not a footnote: it is
        the single thing every surprise in this module turns on, so it
        gets its own panel. */}
    <motion.div initial={{opacity:0,y:10}} animate={{opacity:1,y:0}} transition={{delay:1.0}}
      className="kaus-cardx" style={{borderRadius:16,padding:"1.1rem 1.2rem",marginBottom:"1rem",
        border:`2px solid ${pal.warm}`,background:dark?`${pal.warm}14`:`${pal.warm}09`}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
        letterSpacing:"0.09em",textTransform:"uppercase",color:pal.warmT,marginBottom:"0.35rem"}}>
        The fraction, read out loud
      </div>
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(215px, 100%), 1fr))",gap:"0.6rem",
        marginBottom:"0.85rem"}}>
        {[
          {sym:"|A|",name:"the numerator",body:<>how many outcomes count as the thing you asked about</>},
          {sym:"|Ω|",name:"the sample space",body:<>how many outcomes were ever on the table in the first place</>},
        ].map(({sym,name,body},i)=>(
          <div key={i} style={{borderRadius:12,padding:"0.75rem 0.85rem",background:pal.card,
            border:`1.5px solid ${pal.warm}66`}}>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"2rem",fontWeight:800,
              color:pal.warmT,lineHeight:1.2}}>{sym}</div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
              letterSpacing:"0.06em",textTransform:"uppercase",color:pal.warmT,
              marginBottom:"0.2rem"}}>{name}</div>
            {/* This line carries the idea of the card, so it sits at the
            1.15rem body floor: the sentence saying what the object MEANS must
            not read smaller than the label naming it. */}
            <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.55}}>{body}</div>
          </div>
        ))}
      </div>
      {/* No `!condDone` guard: the correct answer sets condDone, so the
          card used to unmount in the same commit and the reader never saw
          the explanation they had just earned. */}
      <MCQ dark={dark} topic="One condition, before anything else" accent={pal.warm} flavour="predict"
        coachTip="Both dice have six faces, so |A| and |Ω| come out the same for both. Ask what that means for a fraction built out of nothing but those two counts."
        q={<>A fair die has six faces. A <b style={{color:pal.warmT,fontWeight:800}}>loaded</b> die,
          weighted to land on six twice as often as anything else, also has six faces.
          <span style={{display:"block",marginTop:"0.45rem",fontWeight:800}}>
            For which of them does P(A) = |A|/|Ω| give the right answer?
          </span></>}
        options={[
          "Only the fair one",
          "Both: same six outcomes",
          "Neither: no real die is fair",
          "Both, if you count correctly",
        ]}
        wrongNotes={[
          null,
          "The same six outcomes is not the same six chances. A count treats everything it counts as equal, and this die hands a six twice the weight of any other face.",
          "Fair here is a property of the model, not a claim about a plastic cube. Inside a model where the six faces really are equal, the counting rule is exact.",
          "No count fixes it, because the counting was never the problem. The six outcomes are not equally likely, and a count has no way of saying so.",
        ]}
        correct={0}
        explanation={<>
          <ExNote dark={dark} accent={pal.warm} label="Why the loaded die breaks it">
            <ExBeats dark={dark} accent={pal.warm} beats={[
              {k:"What the fraction can see", read:<>How many outcomes you asked about, and how
                many there were. It cannot see that one of them is heavier.</>},
              {k:"So it answers anyway", read:<>A loaded die still has six faces, so the fraction
                still says <strong>1/6</strong> for the six. It is wrong, and the arithmetic will
                never tell you: nothing in the division is capable of noticing.</>},
            ]}/>
          </ExNote>
          <ExNote dark={dark} accent={pal.warm} label="And why ‘neither’ is the wrong kind of careful">
            Equally likely is a property of the Ω you chose to write down, not a claim about
            physical dice. Choose Ω so its outcomes really are interchangeable and the fraction
            is exact, which is the move every slide after this one is making.
          </ExNote>
        </>}
        takeaway={<>P(A) = |A|/|Ω| is a counting argument, and a count treats everything it counts as the same size. The whole of this chapter is about choosing an Ω where that is true.</>}
        hint="Write the fraction for ‘the die shows a six’ on each of the two dice. Compare the two fractions, then compare the two dice."
        onAnswer={v=>{if(v){pi.clearWrong();setCondDone(true)}else{pi.bumpWrong("Write out |A|/|Ω| for a six on each die. The two fractions are identical, and the two dice are not, so the fraction cannot be telling the truth about both.")}}}/>

      {/* A SENTENCE THAT SAYS IT IS THE WHOLE SLIDE IS NOT SOMETHING THAT
          FOLLOWS A QUESTION. This was behind a correct answer, so a reader
          who missed the MCQ never met the one condition the counting
          argument rests on. */}
      {<div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75}}>
        One condition, and nothing on this slide works without it: this division only works when the outcomes in
        Ω are <b style={{color:pal.warmT,fontWeight:800}}>equally likely</b>. A loaded die still
        has six faces, so the fraction still says 1/6. It is wrong, and the arithmetic will
        never tell you.
      </div>}
    </motion.div>

      </>},
      {cue:"The spine of everything here", node:<>
    {/* The spine of this module. The paradoxes ahead are not four
        separate surprises: in every single case the intuitive answer is
        correct for a DIFFERENT sample space than the one the question is
        about. Stating that diagnosis up front turns the rest of the
        module from a collection of tricks into one skill that transfers
        to a problem nobody showed. */}
    <motion.div initial={{opacity:0,y:10}} animate={{opacity:1,y:0}} transition={{delay:1.15}}
      className="kaus-cardx" style={{borderRadius:16,padding:"1.1rem 1.2rem",marginBottom:"1.2rem",
        border:`2px solid ${pal.viol}`,background:dark?`${pal.viol}16`:`${pal.viol}0a`}}>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:800,color:pal.ink,
        lineHeight:1.35,marginBottom:"0.5rem"}}>
        Every paradox in this module is the{" "}
        <span style={{color:pal.violT}}>same mistake</span>.
      </div>
      <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75,marginBottom:"0.85rem"}}>
        Not one of them is a flaw in the mathematics. In each case intuition quietly
        answers a question about a <b style={{color:pal.violT,fontWeight:800}}>different
        Ω</b> than the one you were asked about, usually because it did not notice
        that something you already know has narrowed the possibilities.
      </div>
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(215px, 100%), 1fr))",gap:"0.6rem"}}>
        {[
          // The pair this card contrasts is P(positive | sick) = 90% against
          // P(sick | positive) = 9%, a factor of ten, which is what the Bayes
          // slide's worked example at a 1-in-100 prevalence produces. Naming
          // the first one as a positive firing on a HEALTHY person makes it
          // the false positive rate, which on that same example is 9% too, so
          // the two clauses would have identical answers.
          {q:"Two questions that sound identical",a:<>“How likely is a positive test to fire on a sick person” and “how likely is a positive patient to be sick” are not the same question, and on the medical test ahead their answers are ten times apart.</>},
          {q:"One habit that catches all of them",a:<>Before answering, say out loud what Ω is, and whether anything you were just told has removed outcomes from it.</>},
        ].map(({q,a},i)=>(
          <div key={i} style={{borderRadius:12,padding:"0.75rem 0.85rem",background:pal.card,
            border:`1.5px solid ${pal.viol}66`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
              letterSpacing:"0.06em",textTransform:"uppercase",color:pal.violT,marginBottom:"0.25rem"}}>{q}</div>
            {/* This line carries the idea of the card, so it sits at the
            1.15rem body floor: the sentence saying what the object MEANS must
            not read smaller than the label naming it. */}
            <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.6}}>{a}</div>
          </div>
        ))}
      </div>
    </motion.div>
      </>},
    ]}/>

    {/* THE THREE COMING-ATTRACTION CHIPS AND THE CLOSING SLOGAN STOOD
        HERE: 🎲 "Two bets that broke a professional gambler", 🧠 "Bayes'
        theorem, reversing a probability", 🚪 "Classic paradoxes that fooled
        real mathematicians", and then "Nothing in here is explained before
        you have played it first." A table of contents in circles, plus a
        claim the slide makes about itself. The reader has just answered the
        one question this screen exists to ask; what follows should be the
        next screen, not an advertisement for it. */}
    {condDone&&<SlideVerdict dark={dark}/>}
    <Next dark={dark} onClick={next} label="Place a bet →"/>
  </>
}

// -- S1: two bets that look identical, and the law of large numbers
function PROB_S1({next,dark}){
  // The story and the rule after the playground are asked for: 1=the 1654
  // wager  2=P(at least one) = 1 - P(none).
  const [told, setTold] = useState(0)
  const pal=P(dark)
  // Two bets, run simultaneously
  const[trials,setTrials]=useState(0)
  const[winsA,setWinsA]=useState(0)  // at least one 6 in 4 rolls
  const[winsB,setWinsB]=useState(0)  // at least one double-6 in 24 rolls
  const[running,setRunning]=useState(false)
  const[ans,setAns]=useState(null)
  const[guessed,setGuessed]=useState(null)
  const ok=ans
  const timerRef=useRef(null)
  const later=useTimers()   // deferred UI steps, cleared on unmount
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",9000)},[])
  useEffect(()=>{return ()=>{if(timerRef.current)clearInterval(timerRef.current)}},[])

  // True probabilities
  const pA=1-Math.pow(5/6,4)   // ≈ 0.5177
  const pB=1-Math.pow(35/36,24) // ≈ 0.4914

  function runBatch(n){
    let a=0,b=0
    for(let i=0;i<n;i++){
      // Bet A: at least one 6 in 4 rolls
      let gotA=false
      for(let r=0;r<4;r++) if(Math.floor(Math.random()*6)===0) gotA=true
      if(gotA) a++
      // Bet B: at least one double-6 in 24 rolls
      let gotB=false
      for(let r=0;r<24;r++) if(Math.floor(Math.random()*6)===0&&Math.floor(Math.random()*6)===0) gotB=true
      if(gotB) b++
    }
    setTrials(t=>t+n)
    setWinsA(w=>w+a)
    setWinsB(w=>w+b)
  }

  // The six second stop keeps its handle and is cancelled wherever the run
  // is. Fire and forget leaves it in flight across a reset: the next run
  // inherits what is left of the old countdown and is cut short, and the stop
  // clears an interval it never started.
  const stopRef=useRef(null)
  function clearStop(){ if(stopRef.current){clearTimeout(stopRef.current);stopRef.current=null} }
  function startAuto(){
    if(timerRef.current) return
    setRunning(true)
    clearStop()
    timerRef.current=setInterval(()=>runBatch(20),80)
    // The six second stop goes through `later`, so leaving the module
    // mid-simulation does not leave it scheduled. A bare setTimeout calls
    // setRunning on an unmounted component and clears whatever timerRef
    // happens to hold by then.
    stopRef.current=later(()=>{
      stopRef.current=null
      if(timerRef.current){clearInterval(timerRef.current);timerRef.current=null}
      setRunning(false)
    },6000)
  }

  function reset(){
    if(timerRef.current){clearInterval(timerRef.current);timerRef.current=null}
    clearStop()
    setTrials(0);setWinsA(0);setWinsB(0);setRunning(false)
  }

  const freqA=trials>0?winsA/trials:null
  const freqB=trials>0?winsB/trials:null
  const diff=freqA!==null&&freqB!==null?freqA-freqB:null


  // Pi watched this question in silence before. A miss now brings a real
  // hand on the first attempt, because a second blind guess teaches nothing.
  const pi = useCoachCompanion({ dark, wrongThreshold: 1 })

  return<>
    <CoachTakeover {...pi.takeoverProps}/>
    <SlideIntro dark={dark} beats={[
      {mood:"idle",eyebrow:"Coach Pi",
       text:"Two bets, and the gap between them is under three per cent. Everything here lives in that gap."},
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}}>
      <div className="kaus-eyebrow" style={{display:"flex",alignItems:"center",gap:"0.55rem",marginBottom:"1.3rem"}}>
        <div style={{width:"20px",height:"3px",borderRadius:"2px",background:pal.warm,flexShrink:0}}/>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700,
          color:pal.warmT,textTransform:"uppercase",letterSpacing:"0.1em"}}>
          Two bets
        </div>
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.82rem",fontWeight:800,letterSpacing:"-0.015em",
        color:pal.ink,lineHeight:1.2,marginBottom:"0.75rem"}}>
        Two bets that look identical.<br/>
        <span style={{color:pal.warmT}}>One of them quietly took a man’s money for years.</span>
      </div>
      {/* THE THREAD: opens from what the last slide left behind. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.24rem,4vw,1.34rem)",
        fontWeight:500,color:pal.ink,lineHeight:1.6,
        marginTop:"0.75rem",marginBottom:"1rem",
        padding:"0.85rem 1rem",borderRadius:14,
        borderLeft:`5px solid ${pal.sand}`,
        background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>
        A probability is a count: the cases you asked about, <b style={{color:pal.sandT,fontWeight:800}}>over the cases there were</b>. Fine
        on a wheel with eight equal slices. Here are two bets where that count is harder to
        take than it looks, and the man who got it wrong was a professional.
      </div>

      {/* Bet intro, which also states in plain language the one distinction
          the closing check below tests: probability describes the LONG RUN
          across many repetitions, never a single upcoming roll. */}
      {/* The definition keeps its own panel and the wager is its own line,
          rather than one paragraph carrying definition, setup and stage
          direction at once. The wording of the definition is left exactly as
          it stands, because a looser restatement of it would be false. */}
      <div style={{borderRadius:12,padding:"0.8rem 1rem",marginBottom:"0.7rem",
        border:`1.5px solid ${pal.warm}`,background:dark?`${pal.warm}12`:`${pal.warm}08`}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,
          color:pal.ink,lineHeight:1.65}}>
          Probability never predicts <em>“what happens next.”</em>{" "}
          It only predicts what happens <strong style={{color:pal.warmT}}>on average, across many repetitions</strong>.
        </div>
      </div>
      {/* The 2.63% is the answer to the commit below, since the commit's
          third option is "they’re about the same". It waits until a call
          has been made. */}
      {guessed!==null&&<div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
        color:pal.ink,lineHeight:1.7,marginBottom:"0.65rem"}}>
        The Chevalier de Méré staked his fortune on them being equivalent, and was wrong by{" "}
        <span className="kaus-nowrap-wide" style={{color:pal.warmT,fontFamily:"'DM Mono',monospace",fontWeight:800}}>2.63%</span>.
      </div>}

      {/* The two bets */}
      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"0.6rem",marginBottom:"0.9rem"}}>
        {[
          {key:"A",col:pal.warm,emoji:"🎲",label:"Bet A",
           rule:"Roll a die 4 times",
           win:"win with at least one ⚅"},
          {key:"B",col:pal.sage,emoji:"🎲🎲",label:"Bet B",
           rule:"Roll two dice 24 times",
           win:"win with at least one double ⚅⚅"},
        ].map(({key,col,emoji,label,rule,win})=>(
          <div key={key} style={{padding:"0.75rem 0.85rem",borderRadius:12,
            background:dark?`${col}14`:`${col}09`,
            borderTop: `2px solid ${col}45`, borderRight: `2px solid ${col}45`, borderBottom: `2px solid ${col}45`,
            borderLeft:`4px solid ${col}`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,
              color:TXT(col, dark),textTransform:"uppercase",letterSpacing:"0.07em",marginBottom:"0.3rem"}}>
              {emoji} {label}
            </div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
              color:pal.ink,fontWeight:700,lineHeight:1.4,marginBottom:"0.2rem"}}>
              {rule}
            </div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
              color:pal.ink2,lineHeight:1.45}}>{win}</div>
          </div>
        ))}
      </div>
    </motion.div>

    {/* Guess first */}
    {/* THE GUESS STAYS ON THE PAGE. Written {guessed===null}, picking a
        bet deleted the premise the rest of the slide then answers. */}
    {<motion.div initial={{opacity:0,y:10}} animate={{opacity:1,y:0}}
      style={{marginBottom:"0.9rem"}}>
      {/* Question header */}
      <div className="kaus-cardx" style={{borderRadius:"14px 14px 0 0",padding:"0.85rem 1.1rem",
        background:dark?"linear-gradient(135deg,#1a0a02,#2e1508)":"linear-gradient(135deg,#fff4ea,#ffe8cc)",
        borderTop: `2px solid ${pal.warm}`, borderRight: `2px solid ${pal.warm}`, borderLeft: `2px solid ${pal.warm}`,borderBottom:"none",
        display:"flex",alignItems:"center",gap:"0.6rem"}}>
        <div style={{width:10,height:10,borderRadius:"50%",background:pal.warm,
          boxShadow:`0 0 10px ${pal.warm}`,flexShrink:0}}/>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700,
          color:pal.warmT,textTransform:"uppercase",letterSpacing:"0.1em"}}>
          your call, before any numbers
        </div>
      </div>
      <div className="kaus-cardx" style={{padding:"0.9rem 1.1rem",
        borderLeft:`2px solid ${pal.warm}`,borderRight:`2px solid ${pal.warm}`,
        background:dark?"#120a04":"#fffaf4"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:700,
          color:pal.ink,lineHeight:1.4,marginBottom:"0.75rem"}}>
          Which bet would you take?
        </div>
        <div style={{display:"flex",flexDirection:"column",gap:"0.5rem"}}>
          {[
            // Bet A wears pal.warm here, the same as in the two bet cards
            // above and in the simulator below, so one bet is one colour
            // across the whole slide.
            {key:"A",label:"Bet A",sub:"at least one 6 in 4 rolls",col:pal.warm,emoji:"🎲"},
            {key:"B",label:"Bet B",sub:"at least one double-6 in 24 rolls",col:pal.sage,emoji:"🎲🎲"},
            {key:"same",label:"No preference",sub:"they’re about the same",col:pal.ink2,emoji:"🤷"},
          ].map(({key,label,sub,col,emoji})=>(
            <motion.button key={key}
              whileHover={{scale:1.02,x:5}}
              whileTap={{scale:0.97}}
              onClick={()=>setGuessed(key)}
              style={{padding:"0.75rem 1rem",borderRadius:12,
                border:`2px solid ${col}50`,
                background:dark?`${col}14`:`${col}0c`,
                cursor:"pointer",textAlign:"left",
                display:"flex",alignItems:"center",gap:"0.85rem",
                boxShadow:`0 2px 12px ${col}25`,
                transition:"all 0.15s"}}>
              <span style={{fontSize:"1.3rem",flexShrink:0}}>{emoji}</span>
              <div style={{flex:1}}>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
                  fontWeight:700,color:TXT(col, dark),marginBottom:"0.12rem"}}>
                  {label}
                </div>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
                  color:pal.ink,lineHeight:1.4}}>
                  {sub}
                </div>
              </div>
              {/* The chevron is the "this row is tappable" cue. At half
                  opacity it measured 1.3:1 and simply was not there, which
                  is the worst outcome: it takes the space of a signal and
                  gives none. The row's own accent, at full strength, reads
                  as a chevron and ties to the label above it. */}
              <div aria-hidden="true" style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",
                color:TXT(col, dark),flexShrink:0}}>›</div>
            </motion.button>
          ))}
        </div>
      </div>
      <div style={{borderRadius:"0 0 14px 14px",padding:"0.55rem 1.1rem",
        background:dark?`${pal.warm}10`:`${pal.warm}08`,
        borderRight: `2px solid ${pal.warm}`, borderBottom: `2px solid ${pal.warm}`, borderLeft: `2px solid ${pal.warm}`,borderTop:`1px solid ${pal.warm}30`,
        fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
        fontWeight:500,color:pal.ink}}>
        Pick one. Guessing and then checking beats reading, every time.
      </div>
    </motion.div>}

    {/* Playground: only after a guess */}
    {guessed!==null&&<>
      {/* Reveal guess feedback */}
      <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
        style={{padding:"0.6rem 0.9rem",borderRadius:12,marginBottom:"0.85rem",
          background:dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.03)",
          border:`1px solid ${pal.bdr}`,fontFamily:"'Fraunces',serif",
          fontSize:"1.2rem",color:pal.ink2,fontStyle:"italic"}}>
        You picked: <strong style={{color:pal.ink}}>
          {guessed==="A"?"Bet A, at least one 6 in 4 rolls":
           guessed==="B"?"Bet B, at least one double-6 in 24 rolls":
           "No preference, roughly the same"}
        </strong>. Now run the simulation.
      </motion.div>

      {/* Main simulator */}
      <div style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",
        border:`2px solid ${pal.warm}55`,
        boxShadow:dark?`0 8px 32px ${pal.warm}22`:`0 6px 24px ${pal.warm}12`}}>

        {/* Header */}
        <div style={{background:dark?"linear-gradient(135deg,#2a1408,#3a1c0c)":"linear-gradient(135deg,#7a2808,#c8602a)",
          padding:"0.8rem 1.2rem",display:"flex",justifyContent:"space-between",alignItems:"center"}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",color:"rgba(255,255,255,0.72)"}}>
            {trials===0?"run both bets simultaneously":`after ${trials.toLocaleString("en-GB")} rounds each`}
          </div>
          {trials>0&&<div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
            color:"rgba(255,255,255,0.9)",fontWeight:700}}>
            {diff!==null&&Math.abs(diff)>0.01
              ?`${diff>0?"A":"B"} wins more by ${(Math.abs(diff)*100).toFixed(1)}%`
              :"too close to call yet"}
          </div>}
        </div>

        <div style={{padding:"0.9rem 1rem",background:dark?"#120a04":"#fff8f2"}}>

          {/* Two bets side by side */}
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"0.6rem",marginBottom:"0.85rem"}}>
            {[
              {label:"Bet A",sub:"≥1 six in 4 rolls",freq:freqA,true_p:pA,col:pal.warm,wins:winsA},
              {label:"Bet B",sub:"≥1 double-six in 24 rolls",freq:freqB,true_p:pB,col:pal.sage,wins:winsB},
            ].map(({label,sub,freq,true_p,col,wins})=>(
              <div key={label} style={{padding:"0.7rem 0.8rem",borderRadius:12,
                background:dark?`${col}12`:`${col}08`,border:`2px solid ${col}40`}}>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",
                  fontWeight:700,color:TXT(col, dark),marginBottom:"0.1rem"}}>{label}</div>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.03rem",
                  color:pal.ink2,marginBottom:"0.45rem",fontStyle:"italic"}}>{sub}</div>
                {/* Win rate bar */}
                <div style={{height:8,borderRadius:2,background:dark?"rgba(255,255,255,0.08)":"rgba(0,0,0,0.07)",
                  marginBottom:"0.4rem",overflow:"hidden"}}>
                  <motion.div
                    animate={{width:`${(freq??0)*100}%`}}
                    transition={{type:"spring",stiffness:60,damping:16}}
                    style={{height:"100%",borderRadius:2,background:col}}/>
                </div>
                <div style={{display:"flex",justifyContent:"space-between",
                  fontFamily:"'DM Mono',monospace",fontSize:"0.93rem"}}>
                  <motion.span key={freq?.toFixed(3)}
                    initial={{scale:1.2}} animate={{scale:1}}
                    style={{fontWeight:800,color:TXT(col, dark),fontSize:"1.7rem",lineHeight:1.1}}>
                    {freq!==null?`${(freq*100).toFixed(1)}%`:"·"}
                  </motion.span>
                  {/* The observed frequency and the true probability it is
                      converging to are the two numbers the reader is asked to
                      compare, so they are set at the same size. */}
                  <span style={{color:pal.ink2,fontSize:"1.2rem",fontWeight:700,alignSelf:"flex-end"}}>
                    true: {(true_p*100).toFixed(1)}%
                  </span>
                </div>
                {trials>0&&<div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",
                  color:pal.ink2,marginTop:"0.2rem"}}>
                  {wins.toLocaleString("en-GB")} wins
                </div>}
              </div>
            ))}
          </div>

          {/* The gap, revealed as trials grow */}
          {/* The gap is the hero number, and under it the same edge is
              compounded into expected extra wins over 10, 100 and 1,000
              evenings, so "invisible in one session" and "ruinous over many"
              are one picture rather than two adjectives. Asserting that a
              2.63% gap is devastating over thousands shows nothing
              accumulating. */}
          {trials>=200&&<motion.div initial={{opacity:0,y:4}} animate={{opacity:1,y:0}}
            style={{padding:"0.75rem 0.9rem",borderRadius:12,marginBottom:"0.75rem",
              background:dark?"rgba(200,96,42,0.12)":"rgba(200,96,42,0.11)",
              border:`1.5px solid ${pal.warm}45`,textAlign:"center"}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
              color:pal.warmT,fontWeight:700,letterSpacing:"0.06em",textTransform:"uppercase"}}>
              the real difference
            </div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"clamp(1.75rem,7.2vw,2.3rem)",fontWeight:800,
              color:pal.warmT,lineHeight:1.15,marginBottom:"0.35rem"}}>
              {((pA-pB)*100).toFixed(2)}%
            </div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.65,
              marginBottom:"0.65rem"}}>
              {guessed==="same"?"Your instinct was close, but not quite: the gap is small and it never goes away.":
               guessed==="A"?"Your instinct was right. Bet A wins more often, and the edge never goes away.":
               "Bet A actually wins more, and the edge never goes away."}
            </div>
            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:"0.45rem"}}>
              {[10,100,1000].map((rounds,i)=>(
                <div key={rounds} style={{borderRadius:9,padding:"0.5rem 0.4rem",
                  border:`1.5px solid ${i===2?pal.warm:pal.bdr}`,
                  background:i===2?(dark?`${pal.warm}1a`:`${pal.warm}0d`):"transparent"}}>
                  {/* This strip is the slide's answer to "invisible in one
                      evening, ruinous across a thousand", so the horizon and
                      what it costs both sit above fine-print size. */}
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",color:pal.ink2}}>
                    {rounds.toLocaleString("en-GB")} bets
                  </div>
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.4rem",fontWeight:800,
                    color:TXT(i===2?pal.warmT:pal.ink, dark),lineHeight:1.2}}>
                    {((pA-pB)*rounds).toFixed(rounds===10?1:0)}
                  </div>
                  <div style={{fontSize:"1.12rem",color:pal.ink2,lineHeight:1.3}}>
                    extra wins for A
                  </div>
                </div>
              ))}
            </div>
          </motion.div>}

          {/* Buttons */}
          <div style={{display:"flex",gap:"0.5rem",flexWrap:"wrap"}}>
            <motion.button whileHover={{scale:1.04,y:-2}} whileTap={{scale:0.95}}
              onClick={startAuto} disabled={running}
              style={{flex:1,padding:"0.65rem",borderRadius:12,border:"none",
                cursor:running?"default":"pointer",
                background:running?`${pal.warmF}60`:pal.warmF,color:"#fff",
                fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,
                boxShadow:running?"none":`0 4px 14px ${pal.warm}44`}}>
              {running?"simulating…":"▶ run 1,500 rounds"}
            </motion.button>
            {trials>0&&<motion.button whileHover={{scale:1.04,borderColor:pal.warm,color:pal.warmT}} whileTap={{scale:0.95}} onClick={reset}
              style={{padding:"0.65rem 1rem",borderRadius:12,
                border:`1.5px solid ${pal.bdr}`,cursor:"pointer",
                background:"none",color:pal.ink2,
                fontFamily:"'DM Mono',monospace",fontSize:"0.93rem"}}>
              ↺ reset
            </motion.button>}
          </div>

          {/* Commentary */}
          {trials>0&&<motion.div key={Math.floor(trials/200)}
            initial={{opacity:0}} animate={{opacity:1}}
            style={{marginTop:"0.75rem",borderRadius:12,overflow:"hidden"}}>
            <div style={{padding:"0.6rem 0.85rem",
              background:dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.03)",
              borderLeft:`3px solid ${pal.warm}60`}}>
              {/* Observed vs theoretical explanation */}
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
                fontWeight:700,color:pal.warmT,textTransform:"uppercase",
                letterSpacing:"0.07em",marginBottom:"0.3rem"}}>
                {trials<100?"short run, high variance":
                 trials<400?"converging":
                 trials<900?"almost there":
                 "converged"}
              </div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
                color:pal.ink,lineHeight:1.7}}>
                {trials<100&&<>
                  The frequencies you see, <strong style={{color:pal.warmT}}>
                  {((freqA??0)*100).toFixed(1)}%
                  </strong> and <strong style={{color:pal.sageT}}>
                  {((freqB??0)*100).toFixed(1)}%
                  </strong>, are <em>observed frequencies</em>, not exact probabilities.
                  With only {trials} rounds, randomness dominates. The true values are
                  51.8% and 49.1%, and you need hundreds of rounds to see that.
                </>}
                {trials>=100&&trials<400&&<>
                  After {trials} rounds: Bet A at <strong style={{color:pal.warmT}}>
                  {((freqA??0)*100).toFixed(1)}%</strong> (true: 51.8%),
                  Bet B at <strong style={{color:pal.sageT}}>
                  {((freqB??0)*100).toFixed(1)}%</strong> (true: 49.1%).
                  The observed frequencies are approaching the theoretical ones, but not there yet.
                  The gap between the two bets is real, even if your measurements are still noisy.
                </>}
                {trials>=400&&trials<900&&<>
                  {trials} rounds in. Observed: <strong style={{color:pal.warmT}}>
                  {((freqA??0)*100).toFixed(1)}%</strong> vs <strong style={{color:pal.sageT}}>
                  {((freqB??0)*100).toFixed(1)}%</strong>.
                  Theory: 51.8% vs 49.1%. The observed values are converging to the true ones.{" "}
                  {/* The same edge stated as the count it actually produces,
                      rather than a slogan about certain financial ruin, which
                      overstates it and is easier to shrug off. */}
                  The {((pA-pB)*100).toFixed(2)}% gap is barely visible in 400 rounds,
                  yet across a million rounds it is {Math.round((pA-pB)*1e6).toLocaleString("en-GB")} wins
                  handed to the other side.
                </>}
                {trials>=900&&<>
                  After {trials} rounds: <strong style={{color:pal.warmT}}>
                  {((freqA??0)*100).toFixed(1)}%</strong> vs <strong style={{color:pal.sageT}}>
                  {((freqB??0)*100).toFixed(1)}%</strong>.
                  Theory: 51.8% vs 49.1%. The small remaining difference is just{" "}
                  <em>sampling noise</em>: run 100,000 rounds and both would sit close to theory, though never exactly on it. The law promises the gap shrinks, not that it closes.
                  This is the Law of Large Numbers in action.
                </>}
              </div>
            </div>
          </motion.div>}
        </div>
      </div>

      {/* ONE PRESS, ONE THING. Committing to a guess used to open the
          simulator, the story of the 1654 wager and the complement rule
          together, so the thing to play with arrived with its own moral
          already printed underneath. Each waits. */}
      <ContinueButton dark={dark} done={told>=1} step={1} of={2} onClick={()=>setTold(1)}
        color={pal.sand} label="Where the whole subject came from"/>

      {told>=1&&<>
      {/* The gambler's story, AFTER the playground.
          IT USED TO BE ONE CARD OF FOUR PARAGRAPHS, twenty-seven lines tall on
          a phone, with the scroll running past an emoji holding a narrow
          column open beside it. It is three beats, so it is three beats: what
          he bet, what he did about it, and what came out. Each one keeps its
          own words; what changed is that the eye can see where one ends. */}
      <div className="kaus-cardx" style={{borderRadius:12,padding:"0.95rem 1.1rem",marginBottom:"0.9rem",
        background:dark?"rgba(168,137,62,0.11)":"rgba(168,137,62,0.11)",
        border:`1.5px solid ${pal.sand}35`}}>
        <div style={{display:"flex",alignItems:"center",gap:"0.55rem",marginBottom:"0.6rem"}}>
          <span aria-hidden="true" style={{fontSize:"1.3rem",flexShrink:0,lineHeight:1}}>📜</span>
          <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:800,
            color:pal.warmT,lineHeight:1.25,minWidth:0}}>
            Paris, 1654. The gambler who broke mathematics.
          </span>
        </div>
        {/* A THIRD BEAT CAME OUT HERE, and the comment that recorded why was
            left INSIDE the array, between two elements. A JSX comment in JS
            context is not a comment, it is `{}`: the array carried a fourth,
            empty beat, and the only thing standing between it and a blank
            bordered row on the page was a `.filter(x => x && x.k)` added
            afterwards. The comment belongs out here, where it documents the
            deletion without being an element, and the filter is gone with it.
            This is the project's oldest JSX trap and it had come back.

            What came out: the clause that handed over to the explanation
            underneath. A third paragraph restating the two percentages and
            the "invisible in one evening, ruinous across a thousand" line
            makes the slide state its point three times, since the hero panel
            above shows the gap and the closing card below the challenge
            already uses that sentence word for word. */}
        {[
          {k:"The bet",
           t:<>The Chevalier de Méré had spent years winning money on Bet A. Then one evening he
              switched to Bet B, same logic scaled up, he thought. He started losing, night after
              night, and could not understand why. His intuition said the bets were equivalent.
              The money said otherwise.</>},
          {k:"The letters",
           t:<>In desperation he wrote to Blaise Pascal, the greatest mathematician in France.
              Pascal wrote to Fermat. For five months, two geniuses exchanged letters about
              gambling, and out of it came <strong style={{color:pal.warmT}}>probability
              theory</strong>, born from a gambler’s losing streak.</>},
          {k:"What he could not say",
           t:<>De Méré felt that gap before he could explain it. The next card is the explanation.</>},
        ].map(({k,t},n)=>(
          <div key={k} style={{marginTop:n?"0.7rem":0,paddingTop:n?"0.7rem":0,
            borderTop:n?`1px solid ${pal.sand}33`:"none"}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
              letterSpacing:"0.11em",textTransform:"uppercase",color:pal.sandT,
              marginBottom:"0.25rem"}}>{k}</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
              lineHeight:1.8}}>{t}</div>
          </div>
        ))}
      </div>
      </>}

      {told>=1&&<ContinueButton dark={dark} done={told>=2} step={2} of={2} onClick={()=>setTold(2)}
        color={pal.sage} label="So here is the explanation"/>}

      {told>=2&&<>
      {/* The complement trick is the load-bearing idea on this slide and the
          most reused technique in the module: it is what produces 51.8% and
          49.1%, and what diagnoses the gambler's error. Without it here the
          slide closes on "now you can explain it" and then never explains it,
          since the technique otherwise appears one slide later as the third
          line inside a symbol card that starts collapsed. So it gets hero
          treatment, its own "when you reach for it", and the worked numbers
          that close the story. */}
      <div className="kaus-cardx" style={{borderRadius:16,padding:"1.15rem 1.25rem",marginBottom:"0.9rem",
        border:`2px solid ${pal.sage}`,background:dark?`${pal.sage}14`:`${pal.sage}0a`}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
          letterSpacing:"0.09em",textTransform:"uppercase",color:pal.sageT,marginBottom:"0.4rem"}}>
          So here is the explanation
        </div>
        <div style={{textAlign:"center",marginBottom:"0.8rem"}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.75rem,7.2vw,2.3rem)",fontWeight:800,
            color:pal.sageT,letterSpacing:"-0.02em",lineHeight:1.2}}>
            P(at least one) = 1 − P(none)
          </div>
          <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.65,marginTop:"0.35rem",fontWeight:600}}>
            “At least one” has dozens of ways to happen. “None” has exactly one.
          </div>
        </div>
        <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(240px, 100%), 1fr))",gap:"0.65rem",
          marginBottom:"0.85rem"}}>
          {[
            {tag:"Bet A",col:pal.warm,line:"1 − (5/6)⁴",val:"51.8%",
             body:<>Four rolls, each missing the six with probability 5/6, and no roll changes the die for the next one. So the four misses multiply: (5/6)⁴, and the win is what is left after subtracting it from 1.</>},
            {tag:"Bet B",col:pal.sage,line:"1 − (35/36)²⁴",val:"49.1%",
             body:<>Twenty-four throws, each missing the double six with probability 35/36. Same shape, different numbers, and it lands just under half.</>},
          ].map(({tag,col,line,val,body},i)=>(
            <div key={i} style={{borderRadius:12,padding:"0.8rem 0.9rem",background:pal.card,
              border:`1.5px solid ${col}`}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
                letterSpacing:"0.07em",textTransform:"uppercase",color:TXT(col, dark),marginBottom:"0.25rem"}}>{tag}</div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",fontWeight:800,
                color:TXT(col, dark),lineHeight:1.35}}>{fixExp(line)}</div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"2rem",fontWeight:800,
                color:TXT(col, dark),lineHeight:1.2,marginBottom:"0.2rem"}}>{val}</div>
              {/* The sentence explaining each bet's complement calculation
                  sits at the 1.15rem body floor, under a percentage at 2rem,
                  rather than below that floor. */}
              <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.55}}>{body}</div>
            </div>
          ))}
        </div>
        <div style={{borderLeft:`5px solid ${pal.viol}`,paddingLeft:"1rem",marginBottom:"0.75rem"}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:800,
            color:pal.ink,lineHeight:1.4,marginBottom:"0.2rem"}}>
            And here is exactly where de Méré went wrong.
          </div>
          {/* HIS MISTAKE, HIS ASSUMPTION AND THE TRUTH IN ONE BLOCK.
              Seventeen rendered lines, and the whole thing turns on a single
              contrast: he added where the arithmetic multiplies. So the
              contrast is set as a contrast, with the two numbers that settle
              it underneath, and the reader can see the error before reading
              the sentence that names it. */}
          <div className="kaus-prose" style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.7}}>
            He reasoned that 4 rolls out of 6 faces scales up to 24 throws out of 36
            pairs, so the bets must be equal.
          </div>
          <div style={{display:"grid",gap:"0.45rem",marginTop:"0.6rem",
            gridTemplateColumns:"repeat(auto-fit,minmax(min(180px, 100%),1fr))"}}>
            {[
              {k:"What he assumed", v:"probabilities add", ok:false},
              {k:"What they do", v:"probabilities multiply", ok:true},
            ].map(({k,v,ok})=>{
              const c=ok?pal.sage:pal.viol
              return <div key={k} style={{minWidth:0,padding:"0.55rem 0.7rem",borderRadius:12,
                border:`1.5px solid ${c}55`,background:dark?`${c}14`:`${c}0a`}}>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",fontWeight:800,
                  letterSpacing:"0.09em",textTransform:"uppercase",color:TXT(c, dark)}}>{k}</div>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.25rem",fontWeight:700,
                  color:pal.ink,lineHeight:1.4,marginTop:"0.15rem"}}>{v}</div>
              </div>
            })}
          </div>
          <div className="kaus-prose" style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.7,
            marginTop:"0.6rem"}}>
            The chance of missing every time{" "}
            <b style={{color:pal.violT,fontWeight:800}}>multiplies</b>, because no throw changes
            the odds of the next, and (5/6)⁴ is not equal to (35/36)²⁴. Scaling both numbers by
            six kept his arithmetic tidy and quietly moved the answer across 50%.
          </div>
        </div>
        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.7}}>
          <b style={{color:pal.sageT,fontWeight:800}}>Reach for the complement</b>{" "}
          whenever a question contains the words “at least one”. Counting the ways to
          succeed means counting overlapping cases; counting the single way to fail
          never does.
        </div>
      </div>
      </>}
    </>}

    {/* The prompt separates the observation from the question, the topic
        label is set rather than defaulting to "Check the idea", and the
        hint is a hint rather than a stage direction pointing at a line
        above. */}
    {/* Flavour `trap`: the two wrong options are the gambler's fallacy and its
        superstitious cousin, which is as tempting as a distractor gets in this
        subject. */}
    {/* THE DEFINITION AT THE TOP OF THE SLIDE WAS THE ANSWER. It says in
        bold that probability never predicts what happens next and only
        predicts what happens on average across many repetitions, and the
        question underneath used to ask what a long-run frequency says about
        the next single round, with the correct option reading that card back
        almost word for word. The card stays exactly where it is, because a
        reader who taps nothing still has to be able to read the definition.
        The question moves on to what the definition does not settle by
        itself: whether a bad run leans on the round after it. All three
        options now name the same number and disagree about which way it
        moves, so none of them can be picked off by wording alone. */}
    {/* The coachTip names the axis the three options disagree on, not which
        one wins: what a finished round could possibly send forward into the
        next one. */}
    {/* THE QUESTION USED TO NAME BET A'S LONG-RUN PERCENTAGE, AND THE POLL
        TWO TILES UP IS HEADED "YOUR CALL, BEFORE ANY NUMBERS". Printing
        51.8% for Bet A handed that poll most of its answer and made its own
        eyebrow a lie, since the poll stays on the page for a reader who has
        tapped nothing. The gambler's fallacy needs a repeated bet and a
        long-run frequency, nothing else, so it runs on a plain one-roll side
        bet at one in six: the trap is untouched and neither bet in the poll
        is costed. */}
    <MCQ dark={dark} topic="What a probability predicts" flavour="trap"
      coachTip="Three answers, three different claims about what nine finished rounds send forward into the tenth. Name the thing that would have to carry it."
      q={<>
        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.6,marginBottom:"0.5rem"}}>
          A side bet pays whenever one roll of a fair die shows a{" "}
          <b style={{fontFamily:"'DM Mono',monospace",color:pal.warmT,fontWeight:800}}>six</b>,
          so in the long run it wins one round in six. A player has just lost nine
          rounds in a row.
        </div>
        <div style={{fontSize:"1.3rem",fontWeight:700,color:pal.ink,lineHeight:1.5}}>
          What are the odds that the{" "}
          <b style={{color:pal.warmT}}>tenth round</b> wins?
        </div>
      </>}
      options={[
        "One in six, the same as the first round and the thousandth",
        "More than one in six, because the frequency has to climb back up to it",
        "Less than one in six, because this die is plainly running cold",
      ]}
      wrongNotes={[
        null,
        "Nothing carries the nine losses forward into the tenth throw. The long-run frequency settles because the rounds pile up and outweigh any run, not because a run gets repaid.",
        "A die has no memory of nine rounds, or of nine hundred. Each throw meets the same six faces in the same state.",
      ]}
      correct={0}
      explanation={<>
        <ExFacts dark={dark} accent={pal.warm} items={[
          {term:"The long run", read:<>settles down: across hundreds or thousands of rounds the frequency stops wandering and sits near <strong>one win in six</strong>, which is the Law of Large Numbers.</>},
          {term:"The next round", read:"is still the same one in six, since nothing inside its single roll was changed by the rounds that went before it."},
        ]}/>
        {/* Three paragraphs in one note ran to thirty-six lines on a phone,
            and two of them are a pair: what the number says against what it
            does not. Set as a pair they are read as a pair. */}
        <ExNote dark={dark} accent={pal.warm} label="What the wrong answers assume">
          That past rolls reach forward somehow and lean on the next one. Nothing connects them.
          The die has no memory, no sense of fairness and no idea how the last nine rounds went.
        </ExNote>
        <ExFacts dark={dark} accent={pal.warm} items={[
          {term:"What one in six says", read:<>the share of rounds whose roll shows a six, and it is the same for the first round, the next one and the thousandth.</>},
          {term:"What it does not say", read:<>which way any single roll falls. It is not a debt either: nothing is owed, nothing is due, and no run of losses makes the next throw lean your way.</>},
        ]}/>
      </>}
      /* A POINT THAT RUNS TWENTY-ONE LINES IS NOT A POINT.
         This one is two: why the average settles, and then the thing that
         argument never used. The second half is what separates the law of
         large numbers from the gambler's fallacy, so it stays, under a rule
         of its own rather than at the end of a block. */
      takeaway={<>
        <div>The average settles for a reason worth knowing: across n rounds the wins pile up in
          proportion to n, while a run of luck either way grows far more slowly than the count it
          is sitting inside. Divide by n and the luck is crushed against a total that outgrew it,
          leaving p.</div>
        <div style={{marginTop:"0.6rem",paddingTop:"0.55rem",borderTop:`1px solid ${pal.sand}66`,
          fontSize:"1.22rem",fontWeight:400,lineHeight:1.62}}>
          Notice what that argument never needed: nothing about the next trial. The dice do not
          correct themselves, the denominator just outgrows the noise, and mistaking the first for
          the second is the gambler’s fallacy.
        </div>
      </>}
      hint="Ask what would have to travel out of those nine rounds and into the tenth for its odds to move. Then go looking for the thing that could carry it, roll by roll, and see whether it exists."
      onAnswer={v=>{if(v){pi.clearWrong();setAns(true)}else{pi.bumpWrong("Ask what would have to be true for the next roll to be more likely. The die would have to know what the previous rolls were. Nothing carries that information from one roll to the next, so nothing can change the odds of this one.")}}}
    />
    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div className="kaus-cardx" style={{padding:"1rem 1.1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.11)",
        border:`1.5px solid ${pal.sage}`}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:800,
          color:pal.ink,lineHeight:1.4,marginBottom:"0.35rem"}}>
          Two things you now own, and they are not the same thing.
        </div>
        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75}}>
          A <b style={{color:pal.sageT,fontWeight:800}}>method</b>, P(at least one) =
          1 − P(none), which is how both bets were actually computed. And a{" "}
          <b style={{color:pal.sageT,fontWeight:800}}>warning</b>: the 2.63% edge
          between them is invisible in one evening and ruinous across a thousand,
          because a probability only ever promises you the long run.
        </div>
      </div>
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label="P(A)=|A|/|Ω| · at least one = 1 − none · misses multiply, they do not add · long-run frequency only"/>
      <Next dark={dark} onClick={next} label="The eight symbols →"/>
    </motion.div>}
  </>
}

function PROB_S2({next,dark}){
  // See the note beside this slide’s closing question.
  const [walked, setWalked] = useState(false)
  const pal=P(dark)
  // A SET, NOT ONE INDEX. These cards were an exclusive accordion, so
  // opening the next one unmounted the one just read. Rule: nothing on
  // the page disappears once it has been shown.
  const[open,setOpen]=useState(()=>new Set())
  const toggleOpen=k=>setOpen(p=>{const n=new Set(p); n.has(k)?n.delete(k):n.add(k); return n})
  const[ans,setAns]=useState(null)
  const ok=ans
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",9000)},[])

  const SYMS=[
    {sym:"Ω", col:pal.warm, name:"Sample Space",
     short:"Everything that could possibly happen: the full universe of outcomes.",
     lines:[
       {t:"Before any formula exists, you must define Ω.",bold:true,col:pal.warm},
       {t:"Roll a die: Ω = {1, 2, 3, 4, 5, 6}. Flip a coin: Ω = {H, T}. Draw a card: Ω has 52 elements."},
       {t:"Probability = favourable outcomes ÷ |Ω|, and only when the outcomes in Ω are equally likely. Define Ω wrong, or weight it wrong, and every number you calculate is wrong even if the algebra is perfect.",bold:true},
     ]},
    // The one-liner used to open "A number between 0 and 1", which is word
    // for word the claim the bounds card at the foot of this list exists to
    // make. That card keeps it; this one says instead what the number is
    // measuring, which is the thing its own formula below computes.
    {sym:"P(A)", col:pal.viol, name:"Probability of A",
     short:"The share of Ω that A covers. How likely is A to happen?",
     lines:[
       {t:"P(A) = |A| / |Ω|",bold:true,col:pal.viol},
       {t:"Count the outcomes where A happens. Divide by the total number of outcomes, which is honest only while every outcome in Ω is equally likely. 0 means impossible. 1 means certain. Everything else lives between them."},
       {t:"P(rolling a 3) = 1/6.  P(drawing a heart) = 13/52 = 1/4.  P(rolling a 7) = 0.",col:pal.viol},
     ]},
    {sym:"Aᶜ", col:pal.sage, name:"Complement",
     short:"Everything that is NOT A. Together, A and Aᶜ cover all of Ω.",
     lines:[
       {t:"P(A) + P(Aᶜ) = 1, always.",bold:true,col:pal.sage},
       {t:"The back-door trick: sometimes P(Aᶜ) is easier to compute. Calculate it, then subtract from 1."},
       {t:"P(at least one 6 in 4 rolls)? Hard directly.  P(no 6 at all) = (5/6)⁴ ≈ 48.2%.  So P(at least one) = 1 − 0.482 = 51.8%.",bold:true,col:pal.sage},
     ]},
    {sym:"A∪B", col:pal.viol, name:"Union: A or B",
     short:"A OR B. At least one of them happens.",
     lines:[
       {t:"P(A∪B) = P(A) + P(B) − P(A∩B)",bold:true,col:pal.viol},
       {t:"Adding P(A)+P(B) counts the overlap twice. Subtract it once to correct. If A and B cannot both happen: P(A∩B)=0, so just add."},
       {t:"60% play sport. 30% play music. 15% do both.  → Sport OR music = 60+30−15 = 75%. Not 90%.",col:pal.viol,bold:true},
     ]},
    {sym:"A∩B", col:pal.warm, name:"Intersection: A and B",
     short:"A AND B. Both happen simultaneously.",
     lines:[
       {t:"P(A∩B) = P(A) · P(B|A)",bold:true,col:pal.warm},
       {t:"If A and B are independent (knowing one tells you nothing about the other), then P(A∩B) = P(A) · P(B). Just multiply."},
       {t:"Two dice rolls: independent.  Draw two cards without replacing: not independent, because the deck changed.",col:pal.warm},
     ]},
    {sym:"P(A|B)", col:pal.warm, name:"Conditional Probability",
     short:"Probability of A, given that B has already happened.",
     lines:[
       {t:"P(A|B) = P(A∩B) / P(B)",bold:true,col:pal.warm},
       {t:"It shrinks the world. You stop looking at all of Ω and look only at the outcomes where B happened, counting A inside that."},
       {t:"Defined only when P(B) > 0. Conditioning on something that cannot happen does not give you a smaller Ω, it gives you an empty one."},
       {t:"P(draw a king | card is a face card) = 4/12 = 1/3.  Not 4/52, because you already know it’s a face card.",col:pal.warm,bold:true},
     ]},
    {sym:"Bayes", col:pal.rust, name:"Bayes' Theorem",
     short:"How to reverse a conditional probability. From P(B|A) to P(A|B).",
     lines:[
       {t:"P(A|B) = P(B|A) · P(A) / P(B)",bold:true,col:pal.rust},
       {t:"You know how often a test is positive when you’re sick. Bayes tells you how likely you are sick when the test is positive. Those are different numbers."},
       // The denominator is the part of Bayes nobody explains, so the card
       // names it here rather than promising a later page.
       {t:"P(B) = P(B|A)·P(A) + P(B|Aᶜ)·P(Aᶜ), the total probability theorem. It is the denominator Bayes needs, and the piece that is usually left out.",col:pal.rust},
     ]},
    // This card wears sand rather than pal.ink2, so the two hard boundaries
    // of the whole subject do not arrive as the only grey-on-grey tile in a
    // coloured row of eight and read as a footnote. Sand is the accent this
    // row otherwise leaves unused, so it separates this card from the four
    // warm ones without colliding with anything.
    // "0 · 1" in mono reads as a product, and the card is about a range.
    // It is spelled out rather than set as [0,1]: interval brackets are not
    // introduced anywhere in this chapter, and the one chip in this list
    // that is a word rather than a symbol, Bayes, has already made room for
    // this one.
    {sym:"0 to 1", col:pal.sandT, name:"Impossible & Certain",
     short:"Every probability is between 0 (never) and 1 (always). No exceptions.",
     lines:[
       {t:"P(A) = 0 : A never happens.  P(A) = 1 : A always happens.",bold:true},
       {t:"Nothing lives above 1 or below 0. Not rare, not almost impossible: there is no such number in this subject at all."},
       {t:"P(roll a number between 1 and 6) = 1.  P(roll a 7 on a standard die) = 0.",col:pal.sandT},
     ]},
  ]


  // Pi watched this question in silence before. A miss now brings a real
  // hand on the first attempt, because a second blind guess teaches nothing.
  const pi = useCoachCompanion({ dark, wrongThreshold: 1 })

  return<>
    <CoachTakeover {...pi.takeoverProps}/>
    <SlideIntro dark={dark} beats={[
      {mood:"idle",eyebrow:"Coach Pi",
       text:"Nothing ahead of you uses a symbol that is not one of these eight. That is the alphabet, complete."},
    ]}/>
    {/* A route: one beat at a time, the way on says where it goes, and
        nothing the reader has not reached yet sits below them. */}
    <Path stack dark={dark} col={pal.viol} beats={[
      {node:<>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}}>
      <div className="kaus-eyebrow" style={{display:"flex",alignItems:"center",gap:"0.55rem",marginBottom:"1.3rem"}}>
        <div style={{width:"20px",height:"3px",borderRadius:"2px",background:pal.warm,flexShrink:0}}/>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700,
          color:pal.warmT,textTransform:"uppercase",letterSpacing:"0.1em"}}>
          The Language of Probability
        </div>
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.82rem",fontWeight:800,letterSpacing:"-0.015em",
        color:pal.ink,lineHeight:1.2,marginBottom:"0.55rem"}}>
        Eight symbols, and then you can read anything.<br/>
        <span style={{color:pal.warmT}}>Fewer than the notes on a piano.</span>
      </div>
      {/* THE THREAD: opens from what the last slide left behind. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.24rem,4vw,1.34rem)",
        fontWeight:500,color:pal.ink,lineHeight:1.6,
        marginTop:"0.75rem",marginBottom:"1rem",
        padding:"0.85rem 1rem",borderRadius:14,
        borderLeft:`5px solid ${pal.sand}`,
        background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>
        Both of those bets turned on one phrase: <i>at least one</i>. English is slippery
        about phrases like that, and <b style={{color:pal.sandT,fontWeight:800}}>the counting goes wrong exactly where the words do</b>. So
        here is the short alphabet that makes the question unambiguous before you count.
      </div>
      {/* A ROLL-CALL OF COMING ATTRACTIONS. This named five things the
           reader has not met, in one sentence, on a page whose job is to
           make eight symbols readable. The claim worth keeping is the one
           about the page they are on. */}
      <div className="kaus-prose" style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
        color:pal.ink,lineHeight:1.85,marginBottom:"0.7rem"}}>
        Everything built on top of these is built out of what is on this slide.
      </div>
      <div style={{textAlign:"center",marginBottom:"1rem"}}>
        <span style={{display:"inline-flex",alignItems:"center",gap:"0.5rem",
          fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
          letterSpacing:"0.08em",textTransform:"uppercase",color:pal.warmT,
          background:dark?`${pal.warm}22`:`${pal.warm}12`,border:`1.5px solid ${pal.warm}`,
          borderRadius:20,padding:"0.42rem 1rem"}}>
          <motion.span animate={{x:[0,5,0]}} transition={{duration:1.5,repeat:Infinity,ease:"easeInOut"}}
            style={{display:"inline-block"}}>›</motion.span>
          Tap a symbol
        </span>
      </div>
    </motion.div>

    {/* THE EIGHT SYMBOLS OPEN THE SLIDE NOW. They were the last beat of
        the route, two taps down, while the pill that says to tap a symbol
        has been on the first screen from the opening frame: a reader who
        tapped nothing met a slide headed "eight symbols" with not one
        symbol on it, and the one instruction it gave pointed at a list
        that had not been rendered. The alphabet is this page, so it
        arrives with the sentence that promises it, and the four rules
        that lean on it hardest are the stretch that follows. */}
    <div style={{display:"flex",flexDirection:"column",gap:"0.55rem",marginBottom:"1.1rem"}}>
      {SYMS.map(({sym,col,name,short,lines},i)=>{
        const isOpen=open.has(i)
        return<motion.div key={i} layout
          style={{borderRadius:16,overflow:"hidden",minWidth:0,
            border:`2px solid ${isOpen?col:pal.bdr}`,
            boxShadow:isOpen?`0 8px 28px ${col}35`:"none",
            transition:"border-color 0.2s, box-shadow 0.25s"}}>

          {/* Header row. A fixed 1.1rem padding and a 1rem gap beside a 64px
              tile put the longest of these names past the frame at 360, and
              the button had no border-box, so its own padding counted twice.
              Both follow the width now. */}
          <motion.button whileHover={!isOpen?{scale:1.008,background:dark?"rgba(255,255,255,0.06)":"rgba(0,0,0,0.035)"}:{}} whileTap={{scale:0.985}}
            onClick={()=>toggleOpen(i)}
            style={{width:"100%",boxSizing:"border-box",
              padding:"0.9rem clamp(0.55rem,3vw,1.1rem)",border:"none",cursor:"pointer",
              background:isOpen?(dark?`${col}18`:`${col}0c`):(dark?"rgba(255,255,255,0.03)":"rgba(0,0,0,0.02)"),
              display:"flex",alignItems:"center",gap:"clamp(0.55rem,2.6vw,1rem)",textAlign:"left",
              transition:"background 0.2s"}}>

            {/* Symbol: the mathematical notation, front and centre */}
            <div style={{
              width:"clamp(52px,16vw,64px)",height:52,borderRadius:12,flexShrink:0,
              background:isOpen?col:(dark?`${col}25`:`${col}14`),
              display:"flex",alignItems:"center",justifyContent:"center",
              boxShadow:isOpen?`0 4px 18px ${col}55`:`0 1px 6px ${col}20`,
              transition:"all 0.22s"}}>
              <span style={{
                fontFamily:"'DM Mono',monospace",
                fontSize:sym.length>5?"1rem":sym.length>3?"1.15rem":"1.5rem",
                fontWeight:700,color:TXT(isOpen?"#fff":col, dark),lineHeight:1,
                letterSpacing:"-0.01em"}}>
                {sym}
              </span>
            </div>

            {/* overflow:hidden as well as minWidth:0. The column wraps and
                draws correctly either way, but a flex container reports the
                MAX-CONTENT width of its items as its own scrollWidth, so
                without it the row reads as 25px of clipping to anything
                measuring the page. */}
            <div style={{flex:1,minWidth:0,overflow:"hidden"}}>
              {/* Mathematical name, monospace and uppercase */}
              <div style={{
                // The longest of these names, CONDITIONAL PROBABILITY, in
                // letterspaced mono caps beside a 64px symbol tile, ran 25px
                // off a 286px row. Size and spacing follow the width.
                fontFamily:"'DM Mono',monospace",fontSize:"clamp(0.84rem,3.2vw,1rem)",
                fontWeight:700,color:TXT(isOpen?col:pal.ink2, dark),
                textTransform:"uppercase",letterSpacing:"0.05em",
                overflowWrap:"anywhere",
                marginBottom:"0.28rem"}}>
                {name}
              </div>
              {/* One-line description at readable size */}
              <div style={{
                fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
                fontWeight:isOpen?600:400,
                color:pal.ink,lineHeight:1.55}}>
                {short}
              </div>
            </div>

            {/* This chevron is the only thing telling you the row opens, so
                drawing the closed state in the border colour had it backwards:
                invisible exactly when it is needed, visible only once you had
                already found it. Closed it takes the secondary ink; open it
                takes the row's accent, so the two states still read apart. */}
            <motion.div aria-hidden="true"
              animate={{rotate:isOpen?90:0}}
              transition={{duration:0.2}}
              style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",
                color:TXT(isOpen?TXT(col, dark):pal.ink2, dark),flexShrink:0,fontWeight:700,lineHeight:1}}>
              ›
            </motion.div>
          </motion.button>

          {/* Expanded: the detailed explanation */}
          <AnimatePresence>
          {isOpen&&<motion.div
            initial={{height:0,opacity:0}} animate={{height:"auto",opacity:1}}
            exit={{height:0,opacity:0}} transition={{duration:0.25,ease:"easeInOut"}}>
            <div className="kaus-cardx" style={{
              padding:"1rem 1.1rem 1.1rem",
              background:dark?"rgba(0,0,0,0.25)":"rgba(255,255,255,0.7)",
              borderTop:`1.5px solid ${col}25`}}>

              {/* Symbol displayed large: the notation as the hero */}
              <div style={{
                display:"flex",alignItems:"center",gap:"1rem",
                marginBottom:"0.9rem",
                padding:"0.75rem 1rem",borderRadius:12,
                background:dark?`${col}14`:`${col}09`,
                border:`1.5px solid ${col}35`}}>
                <div style={{
                  fontFamily:"'DM Mono',monospace",fontSize:"clamp(1.75rem,7.2vw,2.3rem)",
                  fontWeight:800,color:TXT(col, dark),lineHeight:1,flexShrink:0,
                  minWidth:70,textAlign:"center"}}>
                  {sym}
                </div>
                <div>
                  <div style={{
                    fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",
                    fontWeight:700,color:TXT(col, dark),textTransform:"uppercase",
                    letterSpacing:"0.09em",marginBottom:"0.18rem"}}>
                    {name}
                  </div>
                  <div style={{
                    fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
                    color:pal.ink,lineHeight:1.6,fontStyle:"italic"}}>
                    {short}
                  </div>
                </div>
              </div>

              {/* Lines: each one its own card */}
              <div style={{display:"flex",flexDirection:"column",gap:"0.5rem"}}>
                {lines.map(({t,bold,col:lc},li)=>(
                  <div key={li} style={{
                    padding:"0.7rem 1rem",
                    borderRadius:12,
                    background:bold
                      ?(dark?`${lc||col}18`:`${lc||col}0c`)
                      :(dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.025)"),
                    borderLeft:`3px solid ${lc||col}${bold?"":"50"}`,
                    fontFamily:bold?"'DM Mono',monospace":"'Fraunces',serif",
                    fontSize:"1.2rem",
                    fontWeight:bold?700:400,
                    color:TXT(bold?(lc||col):pal.ink, dark),
                    lineHeight:bold?1.7:1.9,
                    letterSpacing:bold?"-0.01em":"normal"}}>
                    {fixExp(t)}
                  </div>
                ))}
              </div>
            </div>
          </motion.div>}
          </AnimatePresence>
        </motion.div>
      })}
    </div>

      </>},
      {cue:"Which four you will use constantly", node:<>
    {/* These four rules are used constantly for the rest of the module, so
        they are spelled out at real size, each with the one line saying what
        it MEANS. Behind an accordion that starts closed, the union rule the
        question at the bottom of this very slide requires can be reached
        with nothing opened, and a formula that appears only as the answer to
        an exercise has not been taught. The wording of each formula is copied
        verbatim from its own symbol card in the alphabet above: a reworded
        conditional-probability statement is exactly the kind of restatement
        that silently changes what is true. */}
    <div style={{marginBottom:"1.1rem"}}>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:800,color:pal.ink,
        lineHeight:1.35,marginBottom:"0.15rem",textAlign:"center"}}>
        Four of the eight do nearly all the work.
      </div>
      {/* This line used to say which LATER pages the four rules carry, by
          name: conditional probability, Bayes, the paradoxes at the end.
          The headline directly above already makes the claim that matters,
          and naming three unmet things is the kind of sentence a reader can
          only answer with "why am I being told this now". */}
      {/* The union card is the one the challenge at the bottom of this
          slide checks, and its `col` paints a 1.32rem formula as well as
          its border. On `viol` that formula is 2.3:1 on the dark
          background while its three neighbours sit at 4.0 and 5.4, so the
          one card carrying the rule under test becomes the one card that
          cannot be read. `violT` is the same colour in light mode and the
          same hue in dark, and it is what the challenge below wears, so
          the claim and the check are one colour in both themes. */}
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(255px, 100%), 1fr))",gap:"0.6rem"}}>
        {[
          {col:pal.sage,f:"P(A) + P(Aᶜ) = 1",n:"Complement",
           w:<>Turns a hard “at least one” into an easy “none”. It is what settles both of de Méré's bets.</>},
          {col:pal.violT,f:"P(A∪B) = P(A) + P(B) − P(A∩B)",n:"Union: A or B",
           w:<>Adding P(A)+P(B) counts the overlap twice. Subtract it once to correct.</>},
          {col:pal.warm,f:"P(A∩B) = P(A) · P(B|A)",n:"Intersection: A and B",
           w:<>For “and”. When the two are independent, P(B|A) is just P(B) and you multiply straight across.</>},
          {col:pal.warm,f:"P(A|B) = P(A∩B) / P(B)",n:"Conditional",
           w:<>Restricts the sample space: instead of all of Ω, you now only look at the outcomes where B happened.</>},
        ].map(({col,f,n,w},i)=>(
          <motion.div key={i} initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}
            transition={{delay:0.1+i*0.08,type:"spring",stiffness:280}}
            style={{borderRadius:12,padding:"0.85rem 0.95rem",
              border:`2px solid ${col}`,background:dark?`${col}12`:`${col}08`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
              letterSpacing:"0.07em",textTransform:"uppercase",color:TXT(col, dark),marginBottom:"0.25rem"}}>{n}</div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",fontWeight:800,
              color:TXT(col, dark),lineHeight:1.4,marginBottom:"0.3rem",wordBreak:"break-word"}}>{f}</div>
            {/* These four lines are what each formula MEANS, the part the
                reader is meant to carry, so they sit at the 1.15rem body
                floor rather than being the smallest text in the card. */}
            <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.6}}>{w}</div>
          </motion.div>
        ))}
      </div>

      {/* MUTUALLY EXCLUSIVE WAS TESTED AND NEVER TAUGHT. Chapter 12 declares
          a `mutually-exclusive` skill and the practice pool carries two
          questions against it, and the words did not appear anywhere in this
          module. It belongs exactly here, under the union rule, because it
          is not a separate rule at all: it is the one case where the
          correction term in that rule is zero. Teaching it anywhere else
          would make it a fifth thing to remember instead of a reading of the
          second one. */}
      <div style={{borderRadius:12,padding:"0.9rem 1rem",marginTop:"0.7rem",
        border:`2px solid ${pal.violT}`,background:dark?`${pal.violT}12`:`${pal.violT}08`}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
          letterSpacing:"0.09em",textTransform:"uppercase",color:TXT(pal.violT, dark),
          marginBottom:"0.3rem"}}>when the subtraction disappears</div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:800,
          color:pal.ink,lineHeight:1.35,marginBottom:"0.5rem"}}>
          Some pairs of events cannot both happen. Those are called{" "}
          <span style={{color:TXT(pal.violT, dark)}}>mutually exclusive</span>.
        </div>
        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.72,marginBottom:"0.65rem"}}>
          There is nothing in the overlap, so P(A∩B) is 0, and the union rule above loses its
          correction entirely: <b style={{color:TXT(pal.violT, dark)}}>P(A∪B) = P(A) + P(B)</b>.
          That is the only situation in which adding two probabilities straight together is
          honest.
        </div>
        <div style={{display:"grid",gap:"0.5rem",
          gridTemplateColumns:"repeat(auto-fit,minmax(min(215px,100%),1fr))"}}>
          {[
            {ok:true, head:"one die: 2, or 5",
             body:<>A single roll cannot be both, so there is no overlap to take back out:{" "}
               <b>1/6 + 1/6 = 2/6</b>.</>},
            {ok:false, head:"one die: even, or under 3",
             body:<>Both are true at 2, so these are <b>not</b> exclusive. Adding gives 3/6 + 2/6
               = 5/6, and the honest answer is <b>4/6</b>, because 2 was counted twice.</>},
          ].map(({ok,head,body})=>{
            // `RED` is a local of the paradox slide much further down this
            // file, not a module constant, so the hue is named from the
            // palette here.
            const c = ok ? pal.sage : pal.rust
            return (
              <div key={head} style={{minWidth:0,borderRadius:12,padding:"0.7rem 0.85rem",
                border:`2px solid ${c}`,background:dark?`${c}14`:`${c}09`}}>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
                  letterSpacing:"0.05em",textTransform:"uppercase",color:TXT(c, dark),
                  marginBottom:"0.2rem"}}>{ok ? "exclusive" : "not exclusive"}</div>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,
                  color:pal.ink,lineHeight:1.35,marginBottom:"0.2rem"}}>{head}</div>
                <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.6}}>{body}</div>
              </div>
            )
          })}
        </div>
      </div>
    </div>

      </>},
    ]} onDone={()=>setWalked(true)}/>
    {/* THE QUESTION WAS OPEN BEFORE ITS RULE WAS ON SCREEN. Written after
        the route, the union question rendered from the first frame while
        the reader had only reached beat 0: the four rule cards and
        P(A∪B) = P(A) + P(B) − P(A∩B) are a beat further on. A
        question waits for the route it is about. */}
    {walked && (<>

    {/* The prompt states the constraint the question turns on: the two events
        are not separate. */}
    {/* Flavour `prove`: the union card above makes a claim about double
        counting, and six faces is small enough to check that claim by hand
        rather than take it on trust. */}
    {/* The coachTip names the axis the three options disagree on. Naming the
        method (how many distinct faces win) repeats the hint underneath it
        almost word for word. */}
    {/* The whole challenge is the union thread, from the card that makes the
        claim to the explanation that settles it. With a violet prompt, taken
        from the union card above, and no `accent` on the MCQ itself, the
        banner, the border, the hint and the explanation fall back to the
        component default of warm, so one idea arrives painted in two colours
        and the warm half points at the intersection card, which is the wrong
        rule. It uses `violT` rather than `viol`: in light mode they are the
        same colour, and in dark mode `viol` is a 2.3:1 violet that the banner
        label and the hint button would wear as type. */}
    <MCQ dark={dark} topic="Union with an overlap" flavour="prove" accent={pal.violT}
      coachTip="Three different counts of the same six faces. Write out which faces each answer is paying for, and which one it is paying for twice."
      q={<>
        <div className="kaus-nowrap-wide" style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.3rem,6.0vw,2rem)",fontWeight:800,
          color:pal.violT,lineHeight:1.25,marginBottom:"0.4rem",textAlign:"center"}}>
          P(even <span style={{color:pal.ink2}}>or</span> greater than 4)
        </div>
        <div style={{fontSize:"1.2rem",color:pal.ink2,lineHeight:1.55,marginBottom:"0.45rem",
          textAlign:"center"}}>
          one throw of a fair die, so Ω = {"{1, 2, 3, 4, 5, 6}"}
        </div>
        <div style={{fontSize:"1.3rem",fontWeight:700,color:pal.ink,lineHeight:1.5,textAlign:"center"}}>
          Careful: the two events are <b style={{color:pal.violT}}>not</b> separate.
        </div>
      </>}
      options={[
        // Option balance. All three options are a value plus the faces behind
        // it, and the working stays where it belongs, in the steps below. An
        // option that announces its own mistake ("without subtracting the
        // overlap") one line under a prompt warning that the two events are
        // not separate can be eliminated without looking at a die, and the
        // correct option must not be the only one carrying a count.
        "2/3, the faces {2,4,5,6}",
        "5/6, from 3/6 + 2/6",
        "1/2, the faces {2,4,6}",
      ]}
      wrongNotes={[
        null,
        "The two sets were added whole. 6 is in both of them, so adding counts it twice: subtract the overlap once and 5/6 comes back to 4/6.",
        "That is the even faces on their own. The question also lets in anything above 4, which brings 5 along with them.",
      ]}
      correct={0}
      explanation={<>
        <ExSteps dark={dark} accent={pal.violT} steps={[
          <>Write the faces out: A = {"{2,4,6}"}, B = {"{5,6}"}. Their union A∪B = {"{2,4,5,6}"} is <strong>4</strong> distinct outcomes, so P = <strong>4/6 = 2/3</strong>.</>,
          <>The formula says exactly that: <strong>3/6 + 2/6 − 1/6 = 4/6</strong>. The 6 sits in both events, so it comes back out once.</>,
        ]}/>
        <ExNote dark={dark} accent={pal.violT} label="Where 5/6 comes from">
          Adding blindly. That answer counts the 6 as though the die had two different sixes on it.
        </ExNote>
      </>}
      takeaway={<>You may add probabilities only when the two events cannot both happen. Look for a shared outcome first, every single time, because that one look is the difference between 2/3 and 5/6.</>}
      hint="Leave the formula alone. Write both events out as actual faces and count how many distinct ones would make you win. Now add the two set sizes and find where the two counts disagree."
      onAnswer={v=>{if(v){pi.clearWrong();setAns(true)}else{pi.bumpWrong("List the even faces, then the faces above 4, and write them down. One face turns up in both lists, and if you just add the counts you have paid for it twice.")}}}
    />
    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div className="kaus-cardx" style={{padding:"1rem 1.1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.11)",
        border:`1.5px solid ${pal.sage}`}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:800,
          color:pal.ink,lineHeight:1.4,marginBottom:"0.35rem"}}>
          Eight symbols, and only one of them is really a definition.
        </div>
        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75}}>
          Ω is the choice you make; everything else is forced once you have made it.
          Get Ω wrong and every formula on this slide will run perfectly and return
          the wrong number, which is why{" "}
          <b style={{color:pal.sageT,fontWeight:800}}>naming Ω out loud</b> is the
          first move on every problem ahead, not a formality.
        </div>
      </div>
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label="Ω first, always · P(A)=|A|/|Ω| · P(A)+P(Aᶜ)=1 · union subtracts the overlap · P(A|B) shrinks Ω to B"/>
      <Next dark={dark} onClick={next} label="When one draw changes the next →"/>
    </motion.div>}
    </>)}
  </>
}

function PROB_S3({next,dark}){
  const pal=P(dark)
  const[mode,setMode]=useState(null)   // null | 'indep' | 'dep'
  const[call,setCall]=useState(null)   // null | 'same' | 'half' | 'drop', committed before either box opens
  // The forced call IS this slide’s question, and it reported nothing, which
  // left a SlideVerdict mounted below that could never render.
  const callTally=useSlideTally()
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",9000)},[])

  // Box: 3R 2B 4Y = 9 balls
  const BALLS=[
    {c:"#d44020",l:"R"},{c:"#d44020",l:"R"},{c:"#d44020",l:"R"},
    {c:"#3060c0",l:"B"},{c:"#3060c0",l:"B"},
    {c:"#c8a020",l:"Y"},{c:"#c8a020",l:"Y"},{c:"#c8a020",l:"Y"},{c:"#c8a020",l:"Y"},
  ]

  // With replacement (independent):
  //   P(A) = 3/9    P(B) = 4/9    P(B|A) = 4/9  ← same, A irrelevant
  // Without replacement (dependent):
  //   P(A) = 3/9    P(B) = 4/9    P(B|A) = 4/8  ← changed, A matters

  const BOX_FULL=[...BALLS]
  const BOX_AFTER=BALLS.filter((_,i)=>i!==0) // removed one red

  // `highlight` receives the index as well as the ball, so the
  // with-replacement branch can mark WHICH ball was just drawn. With only the
  // ball it has to pass a predicate that is false by construction, and the
  // caption there then reports a red ball drawn over a picture in which
  // nothing is.
  function BallGrid({balls,highlight,fade}){
    return<div style={{display:"flex",gap:"0.4rem",flexWrap:"wrap"}}>
      {balls.map((b,i)=>{
        const isHi=highlight&&highlight(b,i)
        const isFade=fade&&fade(b,i)
        return<motion.div key={i}
          animate={{opacity:isFade?0.18:1,scale:isFade?0.5:isHi?1.1:1}}
          transition={{type:"spring",stiffness:200,damping:20}}
          style={{width:36,height:36,borderRadius:6,flexShrink:0,
            background:whiteOn(b.c),display:"flex",alignItems:"center",
            justifyContent:"center",fontFamily:"'DM Mono',monospace",
            fontSize:"0.93rem",fontWeight:700,color:"#fff",
            boxShadow:isHi?`0 0 14px ${b.c}80`:`0 2px 6px ${b.c}40`}}>
          {b.l}
        </motion.div>
      })}
    </div>
  }

  return<>
    <SlideIntro dark={dark} beats={[
      {mood:"idle",eyebrow:"Coach Pi",
       text:"The arithmetic is not what settles this slide. A choice made before any of it is."},
    ]}/>

    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}}>
      <div className="kaus-eyebrow" style={{display:"flex",alignItems:"center",gap:"0.55rem",marginBottom:"1.3rem"}}>
        <div style={{width:"20px",height:"3px",borderRadius:"2px",background:pal.warm,flexShrink:0}}/>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700,
          color:pal.warmT,textTransform:"uppercase",letterSpacing:"0.1em"}}>
          Conditional Probability
        </div>
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.82rem",fontWeight:800,letterSpacing:"-0.015em",
        color:pal.ink,lineHeight:1.2,marginBottom:"0.65rem"}}>
        One box, two draws.<br/>
        <span style={{color:pal.warmT}}>Does the first one tell you anything about the second?</span>
      </div>
      {/* THE THREAD: opens from what the last slide left behind. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.24rem,4vw,1.34rem)",
        fontWeight:500,color:pal.ink,lineHeight:1.6,
        marginTop:"0.75rem",marginBottom:"1rem",
        padding:"0.85rem 1rem",borderRadius:14,
        borderLeft:`5px solid ${pal.sand}`,
        background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>
        Every count so far has assumed the cases on the table never change. Now take something
        out of the box and do not put it back. <b style={{color:pal.sandT,fontWeight:800}}>The cases that were on the table a second ago are not the cases on it now.</b>
      </div>
    </motion.div>

    {/* Setup: the box and two events */}
    <div className="kaus-cardx" style={{borderRadius:12,padding:"0.9rem 1.1rem",marginBottom:"0.85rem",
      background:dark?"rgba(255,255,255,0.03)":"rgba(0,0,0,0.02)",
      border:`1.5px solid ${pal.bdr}`}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,
        color:pal.ink2,textTransform:"uppercase",letterSpacing:"0.07em",marginBottom:"0.55rem"}}>
        The setup
      </div>
      <div style={{marginBottom:"0.7rem"}}>
        <BallGrid balls={BOX_FULL}/>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
          color:pal.ink2,marginTop:"0.35rem"}}>
          <span style={{color:TXT("#d44020", dark),fontWeight:700}}>3 red</span>{"  "}
          <span style={{color:TXT("#3060c0", dark),fontWeight:700}}>2 blue</span>{"  "}
          <span style={{color:TXT("#c8a020", dark),fontWeight:700}}>4 yellow</span>{"  =  9 total"}
        </div>
      </div>
      <div style={{display:"flex",flexDirection:"column",gap:"0.35rem"}}>
        {[
          {label:"A",col:"#d44020",text:"first ball drawn is red",p:"P(A) = 3/9 = 1/3"},
          {label:"B",col:"#c8a020",text:"second ball drawn is yellow",p:"P(B) = 4/9 (before knowing anything)"},
        ].map(({label,col,text,p})=>(
          /* "P(B) = 4/9 (before knowing anything)" is 329px of unbreakable
             monospace. Held at flexShrink:0 it pushed the row 88px off a
             phone; wrapping lets it drop under the sentence it belongs to. */
          <div key={label} style={{display:"flex",alignItems:"center",gap:"0.65rem",
            padding:"0.45rem 0.7rem",borderRadius:9,flexWrap:"wrap",
            background:dark?`${col}14`:`${col}09`,
            border:`1.5px solid ${col}40`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:800,
              color:TXT(col, dark),minWidth:22}}>{label}</div>
            <div style={{flex:"1 1 10rem",minWidth:0,fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink}}>{text}</div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",minWidth:0,
              overflowWrap:"anywhere",color:TXT(col, dark),fontWeight:700}}>{p}</div>
          </div>
        ))}
      </div>
    </div>

    {/* The core question */}
    {/* The question the whole slide answers carries hero weight instead of
        sitting as one line of a three line block. */}
    <div style={{marginBottom:"0.75rem",padding:"0.9rem 1rem",borderRadius:12,textAlign:"center",
      background:dark?`${pal.warm}12`:`${pal.warm}08`,
      border:`1.5px solid ${pal.warm}35`}}>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:600,
        color:pal.ink,lineHeight:1.6,marginBottom:"0.4rem"}}>
        A red ball comes out for A, then you draw again for B.
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"2rem",fontWeight:800,
        color:pal.warmT,lineHeight:1.25,letterSpacing:"-0.015em"}}>
        Does knowing A change P(B)?
      </div>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
        fontWeight:600,color:pal.ink2,marginTop:"0.45rem"}}>
        It depends on one thing: is the first ball put back?
      </div>
      {/* The heading asks a question, so what follows it hands over to the
          reader’s call rather than being the answer. */}
      {call===null&&<div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
        color:pal.ink,lineHeight:1.6,marginTop:"0.5rem",fontStyle:"italic"}}>
        Take the harder of the two cases first, and commit to an answer.
      </div>}
    </div>

    {/* The two buttons below ARE the answer to the heading above them: press
        one and the panel says whether knowing A moved P(B). The call is taken
        first, so something is committed and there is something to be wrong
        about. It is aimed at the exact slip this slide exists to correct: the
        yellow count does not change when a RED ball leaves, so 4/9 is the
        honest instinct and it is wrong. Three chips, one line, and the
        boxes stay shut until one of them is pressed. */}
    {/* THE CALL ASKS FOR THE NUMBER, NOT THE DIRECTION. It used to offer
        up, stays put and down, and the closing pair of cards plus the level
        badge sit further down this same slide with no gate on them: between
        them "P(B|A) ≠ P(B)" and "conditioning shrinks Ω" rule out stays put
        and point straight at up. Both of those have to stay readable to a
        reader who taps nothing, so the call moves on to what they do not
        settle, which is the fraction itself: 4/8, and not the 3/8 you get by
        docking a yellow that never left. */}
    {/* The card STAYS after the call. Swapping it out for the one-line
        "You said" took 266px off the document, and the two panels below it,
        which the reader can already see, jumped that far up the screen the
        instant an option was touched. The chosen fraction is now marked in
        place instead, so the claim stays readable beside the evidence. */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}
      style={{borderRadius:12,padding:"0.95rem 1.05rem",marginBottom:"0.85rem",
        border:`2px solid ${pal.viol}`,background:dark?`${pal.viol}14`:`${pal.viol}09`}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
        letterSpacing:"0.09em",textTransform:"uppercase",color:pal.violT,marginBottom:"0.4rem"}}>
        Your call, before either box opens
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,
        color:pal.ink,lineHeight:1.55,marginBottom:"0.75rem"}}>
        The red ball is drawn and kept out. None of the{" "}
        <b style={{color:TXT("#c8a020", dark)}}>four yellows</b> was touched, and P(B) was{" "}
        <b style={{fontFamily:"'DM Mono',monospace",color:pal.violT}}>4/9</b>. What is it now?
      </div>
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(150px, 100%), 1fr))",gap:"0.5rem"}}>
        {[
          {v:"same", t:"4/9", s:"exactly what it was"},
          {v:"half", t:"4/8", s:"the yellows stay, the box does not"},
          {v:"drop", t:"3/8", s:"one ball gone from both counts"},
        ].map(({v,t,s})=>{
          const chosen=call===v, answered=call!==null
          return<motion.button key={v} whileHover={answered?{}:{y:-3,scale:1.03}}
            whileTap={answered?{}:{scale:0.96}}
            onClick={()=>{
              if(call!==null)return
              callTally.mark(v==="half")
              setCall(v)
              // The slide's own intro promises that one decision settles the
              // whole thing. That decision is made here, and it used to be
              // made in silence. None of these lines gives the number away.
              coachSay(v==="same"?"challenge":"exploring",
                v==="same" ? "That is the answer you would give if the ball had gone back in the box. Check whether it did."
                : v==="half" ? "Possible. But say what left the box and what stayed before you decide that fraction grew."
                :              "The ball that left the box was red. Check whether that touches the count of yellows at all.")
            }}
            style={{padding:"0.7rem 0.8rem",borderRadius:12,textAlign:"left",
              cursor:answered?"default":"pointer",
              opacity:answered&&!chosen?0.5:1,
              background:chosen?(dark?`${pal.viol}2a`:`${pal.viol}18`):(dark?`${pal.viol}18`:`${pal.viol}0c`),
              border:`2px solid ${chosen?pal.viol:`${pal.viol}70`}`,
              boxShadow:chosen?`0 2px 14px ${pal.viol}3a`:`0 2px 12px ${pal.viol}22`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:800,
              color:pal.violT,marginBottom:"0.12rem"}}>{t}</div>
            {/* These sub-lines say what each of the three fractions above
                them is claiming, so they sit at the body floor rather than
                below it under the number. */}
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
              lineHeight:1.4}}>{s}</div>
          </motion.button>
        })}
      </div>
    </motion.div>

    {/* The call is about the box that is NOT refilled, so only the "keep it
        out" panel can settle it. Opening the other one first must not be told
        it was right or wrong about a case it is not looking at. */}
    {call!==null&&<motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
      style={{padding:"0.65rem 0.95rem",borderRadius:12,marginBottom:"0.85rem",
        borderLeft:`5px solid ${mode==="dep"?(call==="half"?pal.sage:pal.rust):pal.viol}`,
        background:dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.03)",
        fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.6}}>
      {/* The chosen fraction is marked in the card above, so repeating it
          here was two lines of height saying what the reader can see. */}
      {mode===null
        ? "Open both boxes. Only one of them is the case you just called."
        : mode==="indep"
          ? "This is the other box, the one that gets refilled. Open “keep it out” when you want your call settled."
          : call==="half"
            ? "It is: 4 out of 8. The yellows never moved; the denominator did."
            : "It is 4 out of 8. The yellows never moved, which is exactly why this one is easy to miss: the denominator did."}
    </motion.div>}

    {/* Mode selector */}
    {call!==null&&<div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"0.6rem",marginBottom:"0.85rem"}}>
      {[
        {val:"indep",emoji:"↩️",title:"Put it back",sub:"ball returns before second draw",col:pal.sage},
        {val:"dep",  emoji:"🚫",title:"Keep it out",sub:"ball stays out, box has 8 left",col:pal.warm},
      ].map(({val,emoji,title,sub,col})=>{
        const active=mode===val
        return<motion.button key={val}
          whileHover={{y:-2,scale:1.02}} whileTap={{scale:0.97}}
          onClick={()=>setMode(val)}
          style={{padding:"0.85rem 0.9rem",borderRadius:12,
            cursor:"pointer",textAlign:"left",
            background:active?col:(dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.03)"),
            border:`2px solid ${active?col:pal.bdr}`,
            boxShadow:active?`0 4px 18px ${col}45`:"none",
            transition:"all 0.18s"}}>
          <div style={{fontSize:"1.4rem",marginBottom:"0.3rem"}}>{emoji}</div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:800,
            color:TXT(active?"#fff":pal.ink, dark),marginBottom:"0.15rem"}}>{title}</div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.03rem",
            color:TXT(active?"rgba(255,255,255,0.85)":pal.ink2, dark),lineHeight:1.4}}>{sub}</div>
        </motion.button>
      })}
    </div>}

    {/* Result for chosen mode */}
    <AnimatePresence mode="wait">
    {mode==="indep"&&<motion.div key="indep"
      initial={{opacity:0,y:10}} animate={{opacity:1,y:0}} exit={{opacity:0,y:-10}}
      style={{borderRadius:16,overflow:"hidden",marginBottom:"0.85rem",
        border:`2px solid ${pal.sage}55`}}>

      <div style={{padding:"0.75rem 1.1rem",
        background:dark?"rgba(45,90,78,0.15)":"rgba(45,90,78,0.11)",
        borderBottom:`1px solid ${pal.sage}25`}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700,
          color:pal.sageT,textTransform:"uppercase",letterSpacing:"0.07em"}}>
          With replacement: the box resets
        </div>
      </div>

      <div className="kaus-cardx" style={{padding:"0.9rem 1.1rem",
        background:dark?"#060c08":"#f8fdf9"}}>

        {/* A happens */}
        <div style={{marginBottom:"0.8rem"}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",
            color:TXT("#d44020", dark),fontWeight:700,marginBottom:"0.3rem"}}>
            A occurs: red ball drawn
          </div>
          <BallGrid balls={BOX_FULL} highlight={(_,i)=>i===0}/>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",
            color:TXT("#d44020", dark),marginTop:"0.25rem",fontWeight:700}}>
            That red ball came out, and it goes straight back in
          </div>
        </div>

        {/* Box after */}
        <div style={{marginBottom:"0.85rem"}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",
            color:pal.sageT,fontWeight:700,marginBottom:"0.3rem"}}>
            Box for second draw: unchanged, still 9 balls
          </div>
          <BallGrid balls={BOX_FULL} highlight={b=>b.l==="Y"}/>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",
            color:pal.ink2,marginTop:"0.25rem"}}>
            <span style={{color:TXT("#c8a020", dark),fontWeight:700}}>4 yellow</span> out of 9, highlighted
          </div>
        </div>

        {/* The result */}
        <div style={{padding:"0.8rem 0.9rem",borderRadius:12,
          background:dark?`${pal.sage}18`:`${pal.sage}0c`,
          border:`2px solid ${pal.sage}50`}}>
          <div style={{display:"flex",alignItems:"center",gap:"1rem",marginBottom:"0.5rem"}}>
            <div style={{textAlign:"center",flexShrink:0}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"2rem",
                fontWeight:700,color:pal.sageT,lineHeight:1}}>4</div>
              <div style={{height:2,background:pal.sageF,margin:"0.12rem 0"}}/>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"2rem",
                fontWeight:700,color:"#fff",lineHeight:1}}>9</div>
            </div>
            <div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.7rem",
                fontWeight:800,color:pal.sageT}}>P(B | A) = 4/9</div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
                color:pal.ink2,marginTop:"0.15rem"}}>same as P(B) = 4/9</div>
            </div>
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
            color:pal.ink,lineHeight:1.75,
            borderTop:`1px solid ${pal.sage}25`,paddingTop:"0.5rem"}}>
            <strong style={{color:pal.sageT}}>P(B|A) = P(B).</strong>{" "}
            Knowing A happened changed nothing about B.
            The box was reset, so A left no trace.
            These events are <strong style={{color:pal.sageT}}>independent</strong>.
          </div>
        </div>
      </div>
    </motion.div>}

    {mode==="dep"&&<motion.div key="dep"
      initial={{opacity:0,y:10}} animate={{opacity:1,y:0}} exit={{opacity:0,y:-10}}
      style={{borderRadius:16,overflow:"hidden",marginBottom:"0.85rem",
        border:`2px solid ${pal.warm}55`}}>

      <div style={{padding:"0.75rem 1.1rem",
        background:dark?"rgba(200,96,42,0.15)":"rgba(200,96,42,0.11)",
        borderBottom:`1px solid ${pal.warm}25`}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700,
          color:pal.warmT,textTransform:"uppercase",letterSpacing:"0.07em"}}>
          Without replacement: the box changed
        </div>
      </div>

      <div className="kaus-cardx" style={{padding:"0.9rem 1.1rem",
        background:dark?"#120a04":"#fffaf6"}}>

        {/* A happens */}
        <div style={{marginBottom:"0.8rem"}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",
            color:TXT("#d44020", dark),fontWeight:700,marginBottom:"0.3rem"}}>
            A occurs: red ball drawn and kept out
          </div>
          <BallGrid balls={BOX_FULL} highlight={()=>false} fade={(_,i)=>i===0}/>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",
            color:TXT("#d44020", dark),marginTop:"0.25rem",fontWeight:700}}>
            One red removed, box now has 8 balls
          </div>
        </div>

        {/* Box after */}
        <div style={{marginBottom:"0.85rem"}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",
            color:pal.warmT,fontWeight:700,marginBottom:"0.3rem"}}>
            Box for second draw: 8 balls remain
          </div>
          <BallGrid balls={BOX_AFTER} highlight={b=>b.l==="Y"}/>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",
            color:pal.ink2,marginTop:"0.25rem"}}>
            <span style={{color:TXT("#d44020", dark),fontWeight:700}}>2 red</span>{" "}
            <span style={{color:TXT("#3060c0", dark),fontWeight:700}}>2 blue</span>{" "}
            <span style={{color:TXT("#c8a020", dark),fontWeight:700}}>4 yellow</span>{" = 8 total"}
          </div>
        </div>

        {/* The result */}
        <div style={{padding:"0.8rem 0.9rem",borderRadius:12,
          background:dark?`${pal.warm}18`:`${pal.warm}0c`,
          border:`2px solid ${pal.warm}50`}}>
          <div style={{display:"flex",alignItems:"center",gap:"1rem",marginBottom:"0.5rem"}}>
            <div style={{textAlign:"center",flexShrink:0}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"2rem",
                fontWeight:700,color:pal.warmT,lineHeight:1}}>4</div>
              <div style={{height:2,background:pal.warmF,margin:"0.12rem 0"}}/>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"2rem",
                fontWeight:700,color:"#fff",lineHeight:1}}>8</div>
            </div>
            <div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.7rem",
                fontWeight:800,color:pal.warmT}}>P(B | A) = 4/8 = 1/2</div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
                color:pal.rustT,marginTop:"0.15rem",fontWeight:700}}>
                ≠ P(B) = 4/9
              </div>
            </div>
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
            color:pal.ink,lineHeight:1.75,
            borderTop:`1px solid ${pal.warm}25`,paddingTop:"0.5rem"}}>
            <strong style={{color:pal.warmT}}>P(B|A) ≠ P(B).</strong>{" "}
            Knowing A happened changed P(B): from 4/9 to 4/8.
            The denominator shrank because A consumed a ball.
            A and B are <strong style={{color:pal.warmT}}>dependent</strong>,
            and P(B|A) is called the <strong style={{color:pal.warmT}}>conditional probability</strong> of B given A.
          </div>
        </div>

        {/* The formula */}
        <div style={{marginTop:"0.75rem",padding:"0.7rem 0.9rem",borderRadius:12,
          background:dark?"rgba(255,255,255,0.03)":"rgba(0,0,0,0.02)",
          border:`1px solid ${pal.bdr}`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
            color:pal.ink2,marginBottom:"0.35rem",textTransform:"uppercase",
            letterSpacing:"0.06em",fontWeight:700}}>
            The formula, always:
          </div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.7rem",
            fontWeight:800,color:pal.warmT,marginBottom:"0.25rem"}}>
            P(B | A) = P(A ∩ B) / P(A)
          </div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",color:pal.ink2}}>
            = (3/9 · 4/8) / (3/9) = 4/8 = 1/2  ✓
          </div>
        </div>
      </div>
    </motion.div>}
    </AnimatePresence>

    {/* Compare both */}
    {mode&&<div style={{padding:"0.7rem 0.9rem",borderRadius:12,marginBottom:"0.9rem",
      background:dark?"rgba(255,255,255,0.03)":"rgba(0,0,0,0.02)",
      border:`1px solid ${pal.bdr}`,
      fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",lineHeight:1.7}}>
      <div style={{color:pal.sageT,fontWeight:700}}>with replacement:{"    "}
        P(B|A) = 4/9 = P(B){"  →  "}independent</div>
      <div style={{color:pal.warmT,fontWeight:700}}>without replacement: P(B|A) = 4/8 ≠ P(B){"  →  "}dependent</div>
    </div>}

    {/* P(B|A) = P(A∩B)/P(A) is not a new formula to learn: it is the
        counting fraction from slide zero with Ω replaced by A. Presented
        as new, which is how most textbooks do it, it is also why Bayes
        feels mysterious later. Saying it this way turns the rest of this
        module into one idea, and it is the diagnosis the intro slide
        promises. The second card handles the other half, that
        "independent" is a numerical condition and not a judgement about
        whether two things feel related. */}
    {mode&&<motion.div initial={{opacity:0,y:10}} animate={{opacity:1,y:0}}
      className="kaus-cardx" style={{borderRadius:16,padding:"1.1rem 1.2rem",marginBottom:"0.9rem",
        border:`2px solid ${pal.viol}`,background:dark?`${pal.viol}14`:`${pal.viol}09`}}>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:800,color:pal.ink,
        lineHeight:1.35,marginBottom:"0.6rem"}}>
        Conditioning is not a new formula. It is a{" "}
        <span style={{color:pal.violT}}>smaller Ω</span>.
      </div>
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(215px, 100%), 1fr))",gap:"0.6rem",
        marginBottom:"0.8rem"}}>
        {[
          {tag:"Before",f:"P(B) = |B| / |Ω|",body:<>You divide by everything that could have happened. Nine balls.</>},
          {tag:"Given A",f:"P(B|A) = |A∩B| / |A|",body:<>You divide by everything still possible now that A is known. Eight balls.</>},
        ].map(({tag,f,body},i)=>(
          <div key={i} style={{borderRadius:12,padding:"0.75rem 0.85rem",background:pal.card,
            border:`1.5px solid ${pal.viol}66`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
              letterSpacing:"0.06em",textTransform:"uppercase",color:pal.violT,marginBottom:"0.25rem"}}>{tag}</div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",fontWeight:800,
              color:pal.violT,lineHeight:1.4,marginBottom:"0.25rem"}}>{f}</div>
            {/* "nine balls" against "eight balls" is the whole point of the
                pair of cards, so it sits at the body floor rather than being
                the smallest type in them. */}
            <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.55}}>{body}</div>
          </div>
        ))}
      </div>
      <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75,marginBottom:"0.85rem"}}>
        Same fraction, same rule, new universe. Learning something{" "}
        <b style={{color:pal.violT,fontWeight:800}}>deletes outcomes from Ω</b>, and
        the numbers move because the denominator moved. Every surprise left in this
        module is a case where somebody forgot to delete them.
      </div>
      <div style={{borderTop:`1px solid ${pal.viol}44`,paddingTop:"0.8rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:800,
          color:pal.ink,lineHeight:1.4,marginBottom:"0.3rem"}}>
          “Independent” is a calculation, not a feeling.
        </div>
        <div style={{textAlign:"center",fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",
          fontWeight:800,color:pal.sageT,padding:"0.45rem 0.6rem",borderRadius:12,
          background:pal.card,border:`1.5px solid ${pal.sage}`,marginBottom:"0.5rem"}}>
          A and B are independent exactly when P(A∩B) = P(A) · P(B)
        </div>
        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.7}}>
          Which is the same as saying P(B|A) = P(B), the line you just watched come
          true with replacement and fail without it. Two things can feel completely
          unrelated and still fail this test, and two things can feel connected and
          pass it. <b style={{color:pal.sageT,fontWeight:800}}>Check the numbers</b>,
          and never multiply probabilities on the strength of a hunch.
        </div>
      </div>
    </motion.div>}

    {/* The prompt is not a run-on, the constraint that matters is not
        buried mid-sentence, and the hint is a way of seeing the problem
        rather than a three step recipe. */}
    {/* Flavour `work`: the conditioning has just been demonstrated on the
        nine-ball box, and this is the first time the reader redraws a sample
        space with nobody drawing it for them. */}
    {/* The slide closed on a question that asked the reader to run, alone, the move the slide had just finished teaching. The reading ends when the reading is finished; Practice is where it is tested. */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      {/* Two contrasted cases as two bordered cards, each in the colour it
          already wears above, rather than three <br/>-separated lines at one
          weight. */}
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(235px, 100%), 1fr))",gap:"0.6rem",
        marginBottom:"0.8rem"}}>
        {[
          {col:pal.sage,head:"Independent",f:"P(B|A) = P(B)",
           body:<>A leaves no trace on the box. You may multiply straight across.</>},
          {col:pal.warm,head:"Dependent",f:"P(B|A) ≠ P(B)",
           body:<>A changed the conditions for B, so B’s probability has to be recomputed inside the new box.</>},
        ].map(({col,head,f,body},i)=>(
          <div key={i} style={{borderRadius:12,padding:"0.85rem 0.95rem",
            border:`2px solid ${col}`,background:dark?`${col}12`:`${col}08`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
              letterSpacing:"0.07em",textTransform:"uppercase",color:TXT(col, dark),marginBottom:"0.25rem"}}>{head}</div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.4rem",fontWeight:800,
              color:TXT(col, dark),lineHeight:1.35,marginBottom:"0.3rem"}}>{f}</div>
            {/* The independent against dependent contrast is carried by these
                two sentences, so they sit at the body floor. */}
            <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.6}}>{body}</div>
          </div>
        ))}
      </div>
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label="P(B|A)=P(A∩B)/P(A) · conditioning shrinks Ω · independent ⟺ P(A∩B)=P(A)P(B) · check, don’t assume"/>
      <Next dark={dark} onClick={next} label="Reversing a probability →"/>
    </motion.div>
  </>
}

// ── WhichDenominator ─────────────────────────────────────────────────────────
// THE ONE PICTURE BAYES NEEDS, AND THE SLIDE DID NOT HAVE IT. Before this,
// the theorem arrived as symbols and was followed straight away by four
// abstract names for its four parts, so the reader held P(A), P(B|A), P(B)
// and P(A|B) with nothing to put them on, for two screens, before the
// thousand-people panel further down the route finally made any of it
// concrete.
//
// Two blocks that overlap say the whole thing: the ill, the ones the test
// calls positive, and the slice that is both. The slice NEVER MOVES. What
// moves is which block you divide it by, and that is the entire content of
// "the number you can measure points the wrong way". Pressing the two
// buttons swaps the denominator and nothing else, which is the point made
// as a gesture rather than as a sentence.
//
// No numbers on the figure on purpose: the moment real percentages go on it,
// the reader starts arithmetic and stops seeing that one quantity is being
// divided two different ways.
function WhichDenominator({dark}){
  const pal=P(dark)
  const ref=useRef(null), k=useFigK(ref)
  const [side,setSide]=useState("lab")   // "lab" = divide by the ill, "want" = divide by the positives
  const lab=axisLabel(dark)
  const bg=dark?"#0e0804":"#fffbf7"
  // THE PROPORTIONS ARE THE LESSON, so they are not drawn for convenience.
  // Out of a thousand tested with a one-per-cent condition and a good test,
  // about sixty come back positive and only about nine of those are ill. So
  // the positive block is a MINORITY of everybody, the ill block is smaller
  // still, and most of the positive block is not ill. A picture where the
  // positives fill the frame teaches the opposite of what the slide says.
  const W=330, H=196
  const FX=10, FW=W-20, TOP=46, BH=60
  // The ill block is drawn wide enough that the part of it the test MISSES
  // is still visible: at 24 units the solid slice swallowed it and "ill" and
  // "both" looked like the same block, which is the one thing the figure
  // must not say.
  const AX=40, AW=36          // the ill
  const BX=46, BW=118         // everyone the test calls positive
  const OX=BX, OW=AX+AW-BX    // both, and it is almost the whole of the ill block
  const ill=pal.rust, pos=pal.warm
  // The size the longest label is actually drawn at, and the room it needs:
  // the figure is set in DM Mono, so a glyph is about two thirds of the size
  // wide, and the estimate is deliberately generous because a label cut off
  // is a fault and a label a few units further left is not.
  const POSS = figPx(11.8,k,11.8)
  const POSW = "test says positive".length * POSS * 0.68
  const onIll = side==="lab"
  return <div style={{padding:"0.9rem 0.9rem 0.8rem",background:bg,
    borderTop:`1.5px solid ${pal.warm}33`}}>
    <svg ref={ref} viewBox={`0 0 ${W} ${H}`} style={{width:"100%",display:"block"}}
      role="img" aria-label={`A wide frame holding everybody who was tested. Inside it, well to the left, a block holds everyone the test called positive, and it takes up only about a third of the frame: most people test negative and are never in this story. Inside that, a much narrower block holds the people who are ill, and nearly all of it falls inside the positive block, because the test catches nearly everybody who has the condition. That shared slice is filled solid and labelled both. ${onIll?"The narrow ill block is outlined, which is the reading a laboratory can measure: the solid slice divided by everyone who is ill. Almost the whole of that block is solid, so the answer is large.":"The wider positive block is outlined, which is the reading you actually want: the same solid slice divided by everyone the test called positive. Most of that block is empty, so the answer is small."} The solid slice does not change between the two; only the block it is divided by does.`}>
      {/* everybody tested */}
      <rect x={FX} y={TOP-6} width={FW} height={BH+12} rx={10}
        fill="none" stroke={lab} strokeWidth={1.2} opacity={0.4}/>
      {/* on the right, because the ill block's leader comes up on the left
          and the two labels were printing across each other */}
      <text x={FX+FW-4} y={TOP-14} fontSize={figPx(11.5,k,11.5)} fontWeight={700} textAnchor="end"
        fontFamily="'DM Mono',monospace" fill={lab} {...figHalo(bg)}>everybody tested</text>
      {/* the positives */}
      <rect x={BX} y={TOP} width={BW} height={BH} rx={6} fill={pos} opacity={0.2}/>
      <rect x={BX} y={TOP} width={BW} height={BH} rx={6} fill="none"
        stroke={TXT(pos,dark)} strokeWidth={onIll?1.4:3.4} opacity={onIll?0.5:1}/>
      {/* the ill */}
      <rect x={AX} y={TOP} width={AW} height={BH} rx={5} fill={ill} opacity={0.2}/>
      <rect x={AX} y={TOP} width={AW} height={BH} rx={5} fill="none"
        stroke={TXT(ill,dark)} strokeWidth={onIll?3.4:1.4} opacity={onIll?1:0.5}/>
      {/* both: the same slice whichever reading is on screen */}
      <rect x={OX} y={TOP} width={OW} height={BH} rx={3} fill={TXT(ill,dark)} opacity={0.9}/>
      {/* names on leaders, so nothing is written across the picture */}
      <line x1={AX+AW/2} y1={TOP-2} x2={AX+AW/2} y2={TOP-12} stroke={TXT(ill,dark)} strokeWidth={1.3}/>
      <text x={AX+AW/2} y={TOP-16} fontSize={figPx(11.8,k,11.8)} fontWeight={800} textAnchor="middle"
        fontFamily="'DM Mono',monospace" fill={TXT(ill,dark)} {...figHalo(bg)}>ill</text>
      <line x1={OX+OW/2} y1={TOP+BH+2} x2={OX+OW/2} y2={TOP+BH+12} stroke={TXT(ill,dark)} strokeWidth={1.3}/>
      <text x={OX+OW/2+5} y={TOP+BH+22} fontSize={figPx(11.8,k,11.8)} fontWeight={800}
        fontFamily="'DM Mono',monospace" fill={TXT(ill,dark)} {...figHalo(bg)}>both</text>
      <line x1={BX+BW-14} y1={TOP+BH+2} x2={BX+BW-14} y2={TOP+BH+28} stroke={TXT(pos,dark)} strokeWidth={1.3}/>
      {/* THE LONGEST NAME ON THE FIGURE, AND THE FRAME CUT IT. Started at the
          block's right edge it needs 195 of the 330 units the frame has once
          the type grows on a 320px phone, and the reader saw "test says
          positi". It is pulled left only as far as it has to be to stay
          inside, so on a wider screen it starts where it always did. */}
      <text x={Math.min(BX+BW-9, W-6-POSW)} y={TOP+BH+38} fontSize={POSS} fontWeight={800}
        fontFamily="'DM Mono',monospace" fill={TXT(pos,dark)} {...figHalo(bg)}>test says positive</text>
      {/* the reading on screen, written as the division it is */}
      <text x={FX+4} y={H-8} fontSize={figPx(13.5,k,13.5)} fontWeight={800}
        fontFamily="'DM Mono',monospace" fill={onIll?TXT(ill,dark):TXT(pos,dark)} {...figHalo(bg)}>
        both ÷ {onIll?"ill":"test says positive"}
      </text>
    </svg>
    <div style={{display:"flex",gap:"0.4rem",marginTop:"0.6rem",flexWrap:"wrap"}}>
      {[{k:"lab",t:"what a lab can measure",c:ill},{k:"want",t:"what you actually want",c:pos}].map(({k:kk,t,c})=>(
        <button key={kk} onClick={()=>setSide(kk)}
          aria-pressed={side===kk}
          style={{flex:"1 1 150px",padding:"0.55rem 0.7rem",borderRadius:10,cursor:"pointer",
            border:`2px solid ${side===kk?TXT(c,dark):pal.bdr}`,
            background:side===kk?(dark?`${c}22`:`${c}12`):"transparent",
            fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:side===kk?800:600,
            color:side===kk?TXT(c,dark):pal.ink2,lineHeight:1.3}}>
          {t}
        </button>
      ))}
    </div>
    <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
      lineHeight:1.65,marginTop:"0.55rem"}}>
      {onIll
        ? <>Almost the whole of the narrow block is solid, so this reading comes out high. It is
            the one a laboratory can run, and it is not the one you are asking.</>
        : <>The same solid slice, divided by a far bigger block, so this reading comes out low.
            It is the one you are asking, and nobody can measure it directly.</>}
    </div>
  </div>
}


// ── BellFromCounts ───────────────────────────────────────────────────────────
// THE SLIDE IS ABOUT A CURVE AND NEVER DREW ONE. It counted the ways ten
// pushes can land, 1 and 10 and 252, said "that is the bell", and the reader
// met no bell for another two screens. The counts ARE the bell, so they are
// drawn: one bar per outcome, each as tall as the number of ways to reach it,
// and a dial for how many pushes are being added. At one push there are two
// bars of the same height and nothing resembling a curve; by ten the shape is
// unmistakable, and nothing about the pushes changed on the way. That is the
// claim of the slide, performed instead of asserted.
//
// C(n,k) is chapter eleven, one chapter back, so nothing is borrowed here
// that the reader has not been given.
function BellFromCounts({dark}){
  const pal=P(dark)
  const ref=useRef(null), k=useFigK(ref)
  const [n,setN]=useState(10)
  const lab=axisLabel(dark)
  const bg=dark?"#1a1714":"#ffffff"
  const W=330, H=138, x0=16, x1=W-16, base=H-30, top=18
  // ways to land on each outcome: the binomial row, built the way the slide
  // counts it rather than read off a formula
  const row=[]
  { let c=1; for(let i=0;i<=n;i++){ row.push(c); c=c*(n-i)/(i+1) } }
  const max=Math.max(...row)
  const bw=(x1-x0)/(n+1)
  const hi = n===10 ? {0:pal.warm, 1:pal.sand, 5:pal.sage, 9:pal.sand, 10:pal.warm} : {}
  return <div style={{marginBottom:"0.9rem",padding:"0.85rem 0.9rem 0.8rem",borderRadius:12,
    border:`1.5px solid ${pal.bdr}`,background:dark?"rgba(0,0,0,0.18)":"#fffdf8"}}>
    <svg ref={ref} viewBox={`0 0 ${W} ${H}`} style={{width:"100%",display:"block"}}
      role="img" aria-label={`A row of ${n+1} bars, one for every way ${n} ${n===1?"push":"pushes"} can come out, each as tall as the number of ways to reach that outcome. ${n<3?"With this few pushes the bars are almost the same height and there is no curve to see.":n<6?"The middle bars are already taller than the ends, and the outline is starting to bend.":"The middle towers over the ends and the outline is a bell, with the two end bars so short they barely leave the axis."} Nothing but the number of pushes was changed to get here.`}>
      {row.map((v,i)=>{
        const h=Math.max(1.5,(v/max)*(base-top))
        const c=hi[i]||pal.ink2
        return <rect key={i} x={x0+i*bw+bw*0.12} y={base-h} width={bw*0.76} height={h} rx={2}
          fill={TXT(c,dark)} opacity={hi[i]?0.95:0.5}/>
      })}
      <line x1={x0} y1={base} x2={x1} y2={base} stroke={lab} strokeWidth={1.3} opacity={0.6}/>
      <text x={x0} y={base+15} fontSize={figPx(11.5,k,11.5)} fontWeight={700}
        fontFamily="'DM Mono',monospace" fill={lab} {...figHalo(bg)}>all down</text>
      <text x={x1} y={base+15} fontSize={figPx(11.5,k,11.5)} fontWeight={700} textAnchor="end"
        fontFamily="'DM Mono',monospace" fill={lab} {...figHalo(bg)}>all up</text>
      <text x={(x0+x1)/2} y={base+15} fontSize={figPx(11.5,k,11.5)} fontWeight={700} textAnchor="middle"
        fontFamily="'DM Mono',monospace" fill={lab} {...figHalo(bg)}>an even mixture</text>
    </svg>
    <div style={{marginTop:"0.5rem"}}>
      <RangeSlider value={n} min={1} max={20} step={1} onChange={setN} color={pal.warm} dark={dark}
        ariaLabel="how many pushes are being added" valueText={`${n} ${n===1?"push":"pushes"}`}/>
    </div>
    <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
      lineHeight:1.65,marginTop:"0.45rem"}}>
      {n<3
        ? <>With this few pushes there is no shape at all, only outcomes.</>
        : n<6
        ? <>The middle is pulling ahead already, and nothing about the pushes has changed.</>
        : <>Every bar is a count of ways, and the bell is what counting does.</>}
    </div>
  </div>
}

function PROB_S4({next,dark}){
  // See the note beside this slide’s closing question.
  const [walked, setWalked] = useState(false)
  // The question after the Bayes card is asked for, not delivered with it.
  const [asked, setAsked] = useState(false)
  const pal=P(dark)
  const[prev,setPrev]=useState(0.01)
  // The slide's conclusion is written in the past tense ("while you
  // dragged"), so it has to know whether anyone has.
  const[prevMoved,setPrevMoved]=useState(false)
  const[ans,setAns]=useState(null)
  const ok=ans
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",9000)},[])

  // Quick-jump presets; the slider itself is the real control
  const PRESETS=[
    {emoji:"🦠",label:"rare, 1 in 100",val:0.01},
    {emoji:"🤧",label:"uncommon, 1 in 3",val:1/3},
    {emoji:"😷",label:"common, 7 in 10",val:0.70},
  ]
  const col=prev<0.25?pal.rust:prev<0.65?pal.warm:pal.sage
  const pop=1000
  const has=Math.round(pop*prev)
  // Floor, not round: at the slider minimum has = 5 and Math.round(4.5)
  // is 5, so all five sick people were caught by a test that catches 90%.
  const tp=Math.floor(has*0.9)
  const fp=Math.round((pop-has)*0.09)
  const totalPos=tp+fp
  const posterior=totalPos>0?tp/totalPos:0
  const pA=prev
  const pB=0.9*pA+0.09*(1-pA)


  // Pi watched this question in silence before. A miss now brings a real
  // hand on the first attempt, because a second blind guess teaches nothing.
  const pi = useCoachCompanion({ dark, wrongThreshold: 1 })

  return<>
    <CoachTakeover {...pi.takeoverProps}/>
    <SlideIntro dark={dark} beats={[
      {mood:"thinking",eyebrow:"Coach Pi",
       text:"The same positive test result means two wildly different things depending on how rare the disease is. This one took me a while."},
    ]}/>

    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}}>
      <div className="kaus-eyebrow" style={{display:"flex",alignItems:"center",gap:"0.55rem",marginBottom:"1.3rem"}}>
        <div style={{width:"20px",height:"3px",borderRadius:"2px",background:pal.warm,flexShrink:0}}/>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700,
          color:pal.warmT,textTransform:"uppercase",letterSpacing:"0.1em"}}>
          Bayes’ Theorem
        </div>
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.82rem",fontWeight:800,letterSpacing:"-0.015em",
        color:pal.ink,lineHeight:1.2,marginBottom:"0.75rem"}}>
        Your test came back positive.<br/>
        <span style={{color:pal.warmT}}>Now: what are the odds you are actually ill?</span>
      </div>
      {/* THE THREAD: opens from what the last slide left behind. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.24rem,4vw,1.34rem)",
        fontWeight:500,color:pal.ink,lineHeight:1.6,
        marginTop:"0.75rem",marginBottom:"1rem",
        padding:"0.85rem 1rem",borderRadius:14,
        borderLeft:`5px solid ${pal.sand}`,
        background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>
        You can now say how a known cause changes the odds of an effect. Real life almost
        always hands you the opposite: <b style={{color:pal.sandT,fontWeight:800}}>you see the effect and want the cause</b>. Those two are
        not the same question, and confusing them is the single most expensive mistake in this
        subject.
      </div>
      {/* This slide opens by connecting itself to the idea it comes out of:
          conditioning is exactly what the reader has been doing, and what is
          new here is that the conditional you can measure runs the opposite
          way to the one you want. That is the sentence that makes Bayes
          inevitable rather than merely introduced. A general remark about
          updating beliefs connects to nothing. */}
      {/* THE LAST SENTENCE DESCRIBED A SLIDER THAT IS NOT ON THIS SCREEN.
          The prevalence slider is a route beat further on, so on the opening
          page the sentence pointed at a control that is not rendered, and it
          did it while printing the two numbers the slider exists to make the
          reader discover: 90% holding still and the other one swinging from
          under a tenth of it to almost all of it. It now says which two
          quantities get swapped and stops there, which is the part that
          belongs in an opening. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
        lineHeight:1.85,marginBottom:"0.9rem"}}>
        Bayes is for when the number you can measure{" "}
        <b style={{color:pal.warmT,fontWeight:800}}>points the wrong way</b>. A lab can tell you{" "}
        {/* THE COMMENT BELOW STANDS INSIDE THE SENTENCE, so the fragment above
            it ends with {" "}. It used to sit between
            "when the" and "test fires", and a JSX expression between two text
            nodes eats the whitespace-only newlines on both sides of it. The
            page printed "when thetest fires". A note about the paragraph
            belongs above the paragraph.
            What it said: "Those are two different questions" ends the
            hand-off directly above this one, word for word, and that one also
            says what it costs to confuse them. The two sentences of lab and
            patient ARE the difference, so saying it again between them and
            the theorem is the third telling on one screen. */}
        how often the test fires when you are sick. You need how often you are sick when the
        test fires. The theorem is the only honest way of getting from the one you have to the
        one you want.
      </div>
    </motion.div>

    {/* A route: the way on names where it goes, one beat fills the
        screen, and nothing waits below the fold. */}
    <Path stack dark={dark} col={pal.sage} beats={[
      {node:<>
    {/* THE THEOREM, front and centre */}
    <div style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",
      border:`2px solid ${pal.warm}55`,
      boxShadow:dark?`0 8px 32px ${pal.warm}25`:`0 6px 22px ${pal.warm}15`}}>

      {/* Formula: big and immediate */}
      <div className="kaus-cardx" style={{padding:"1.2rem 1.3rem",
        background:dark?"linear-gradient(135deg,#1a0a02,#2e1508)":"linear-gradient(135deg,#fff4ea,#ffe8cc)",
        borderBottom:`2px solid ${pal.warm}30`}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,
          color:pal.warmT,textTransform:"uppercase",letterSpacing:"0.1em",marginBottom:"0.5rem"}}>
          Bayes’ Theorem
        </div>
        {/* THE THEOREM IS THE SLIDE AND IT WAS IN THREE PIECES. At a flat
            2.3rem it needs 621px and the card has 274, so wordBreak cut it
            wherever the line ran out. It breaks after the equals sign now,
            which is the one place it means anything. */}
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"clamp(1.05rem,5.8vw,2.3rem)",
          fontWeight:800,color:pal.warmT,marginBottom:"0.4rem",letterSpacing:"-0.02em",
          lineHeight:1.25}}>
          <div className="kaus-nowrap-wide">P(A|B) =</div>
          <div className="kaus-nowrap-wide">P(B|A) · P(A) / P(B)</div>
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
          lineHeight:1.65}}>
          Read it as: <em>“the probability of A given B”</em> equals
          {" "}<em>“the probability of B given A”</em> times
          {" "}<em><i>the probability of A</i></em> divided by
          {" "}<em><i>the probability of B</i>.</em>
        </div>
      </div>

      {/* THE PICTURE BEFORE THE NAMES. The four terms below are a lookup, and
          a lookup wants the thing it refers to already on screen. */}
      <WhichDenominator dark={dark}/>

      {/* What each piece means, clean and spaced */}
      <div style={{background:dark?"#0e0804":"#fffbf7"}}>
        {[
          {sym:"P(A)",   col:pal.ink2,
           name:"Prior: your starting belief",
           explain:"What you believed about A before observing anything. How likely is A in general?"},
          {sym:"P(B|A)", col:pal.sage,
           name:"Likelihood: how likely B would be if A were true",
           explain:"If A is true, how probable is it to observe B? This connects the two events."},
          {sym:"P(B)",   col:pal.ink2,
           name:"Evidence: how common is B overall",
           explain:"How often does B happen, regardless of A? This is the normalising term."},
          {sym:"P(A|B)", col:pal.warm,
           name:"Posterior: your updated belief",
           explain:"What you now believe about A, after observing B. This is what you wanted to know."},
        ].map(({sym,col:tc,name,explain},i,arr)=>(
          <div key={sym} style={{display:"flex",gap:"0",
            borderBottom:i<arr.length-1?`1px solid ${pal.bdr}`:"none"}}>
            {/* Symbol column */}
            <div style={{width:96,flexShrink:0,padding:"1rem 0.9rem",
              display:"flex",flexDirection:"column",justifyContent:"center",alignItems:"center",
              borderRight:`1px solid ${pal.bdr}`,
              background:dark?`${tc}12`:`${tc}09`}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.4rem",
                fontWeight:800,color:TXT(tc, dark),textAlign:"center",lineHeight:1}}>{sym}</div>
            </div>
            {/* Content column */}
            <div className="kaus-cardx" style={{flex:1,padding:"1rem 1.1rem"}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",
                fontWeight:700,color:TXT(tc, dark),textTransform:"uppercase",
                letterSpacing:"0.08em",marginBottom:"0.3rem"}}>{name}</div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
                color:pal.ink,lineHeight:1.75}}>{explain}</div>
            </div>
          </div>
        ))}
      </div>

      {/* The key idea */}
      <div className="kaus-cardx" style={{padding:"0.85rem 1.1rem",
        background:dark?`${pal.warm}12`:`${pal.warm}08`,
        borderTop:`1.5px solid ${pal.warm}30`}}>
        {/* This used to open "In plain words: you start with a belief about
            A. You observe B. You ask: does B make A more or less likely?"
            The four cards immediately above had just said all three of
            those, one per card, with the names attached. Only the last
            sentence was adding anything, and it is the one worth keeping. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.8}}>
          <strong style={{color:pal.warmT}}>And it is exact.</strong>{" "}
          Bayes does not nudge the belief in the right direction, it returns the updated
          probability itself. Nothing new was assumed to get it, either: P(A∩B) is one number
          written two ways, P(A|B)·P(B) and P(B|A)·P(A). Set those equal, divide by P(B), and
          the formula above is already there.
        </div>
        {/* THE WORD THAT CONTRADICTS THE FIRST SLIDE OF THE CHAPTER. Slide
            one is emphatic: a probability is a count over the cases, not a
            feeling. Four cards up, the same quantity is called a belief that
            gets updated. A reader who took the opening seriously has just
            caught the chapter apparently changing its mind, and nothing on
            the slide acknowledges it. The resolution is the chapter's own
            trick, count people, and the honest bit is that the divide is
            real and old. Naming it defends slide one instead of quietly
            abandoning it. _TEACHING_STANDARD rule 13. */}
        <div style={{marginTop:"0.7rem",paddingTop:"0.65rem",
          borderTop:`1.5px dashed ${pal.warm}55`,
          fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.78}}>
          One thing to settle, because the first slide of this chapter was blunt about it: a
          probability is a count over the cases, and emphatically{" "}
          <i>not</i> a feeling. And now there are two cards up there calling it a{" "}
          <strong style={{color:pal.warmT}}>belief</strong>.{" "}
          <strong style={{color:pal.warmT}}>Nothing has gone soft.</strong> Every prior in what
          follows is a count: ten people in a thousand have the thing, which is as hard a
          number as any on this slide. Belief is only the word for whichever count you are
          carrying before you look, and update is the word for what the arithmetic does to it.
        </div>
        <div style={{marginTop:"0.5rem",fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
          color:pal.ink,lineHeight:1.78}}>
          {/* "is worth one line" was a stage direction, and a false one: four
              sentences follow it. The substance leads instead. */}
          {/* "People have argued about this for two centuries, and the
              argument is a real one" opened this, and the beat below
              closed with "is a real quarrel". The quarrel is named once
              now, where the examples that make it real have just been
              given. */}
          The softer word is there because Bayes keeps working when there is no population
          left to count over: how likely is it that this suspect did it, that this theory is
          right, that it rains tomorrow. There is one tomorrow and you cannot run it a
          thousand times.
        </div>
        <div style={{marginTop:"0.6rem"}}>
          Whether a number like that is a probability in the same sense as a count on a die is
          a real quarrel, two centuries old, and not one this chapter has to settle. Everything
          ahead of you is countable, so take every prior here literally, as people in a room.
        </div>
      </div>
    </div>

      </>},
      {cue:"Now put it on a real test result", node:<>
    {/* THE APPLICATION, once the theorem is understood. This block used to
        sit OUTSIDE the bayesStep >= 2 fragment, which was empty, so it was
        already on screen when the button offering it appeared. */}
    <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:700,
      color:pal.ink,lineHeight:1.4,marginBottom:"0.65rem"}}>
      Now apply it.
    </div>

    <div style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",
      border:`2px solid ${col}45`,
      boxShadow:dark?`0 6px 24px ${col}20`:`0 4px 16px ${col}12`}}>

      {/* Setup */}
      <div className="kaus-cardx" style={{padding:"0.85rem 1.1rem",
        background:dark?`${col}15`:`${col}0a`,
        borderBottom:`1.5px solid ${col}22`}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
          lineHeight:1.75,marginBottom:"0.55rem"}}>
          A disease test has a <strong style={{color:pal.sageT}}>hit rate of 90%</strong>:
          if you’re sick, it catches you 9 times in 10.
          But 9% of healthy people also test positive (false alarm), so “90% accurate” would be
          the wrong name for it: the two numbers answer different questions.
          You test positive. How likely are you actually sick?{" "}
          <strong style={{color:pal.warmT}}>It depends on how common the disease is.</strong>
        </div>
        {/* Prevalence dial: drag it, and everything below tracks live */}
        <div style={{marginBottom:"0.6rem"}}>
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"baseline",marginBottom:"0.4rem"}}>
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700,
              color:pal.ink2,textTransform:"uppercase",letterSpacing:"0.06em"}}>
              how common is the disease?
            </span>
            <motion.span key={Math.round(prev*1000)} initial={{scale:1.25}} animate={{scale:1}}
              transition={{type:"spring",stiffness:420,damping:17}}
              style={{display:"inline-block",fontFamily:"'DM Mono',monospace",fontSize:"1.7rem",fontWeight:800,color:TXT(col, dark)}}>
              {(prev*100).toFixed(1)}%
            </motion.span>
          </div>
          <RangeSlider value={prev} min={0.005} max={0.9} step={0.005} onChange={v=>{setPrev(v);setPrevMoved(true)}} color={col} dark={dark}
            ariaLabel="how common the condition is" valueText={`${(prev*100).toFixed(1)} percent`}/>
        </div>
        {/* Scenario shortcuts */}
        <div style={{display:"flex",gap:"0.4rem",flexWrap:"wrap"}}>
          {PRESETS.map(({emoji,label,val},i)=>{
            const on=Math.abs(prev-val)<0.004
            return<motion.button key={i} whileHover={!on?{scale:1.05,y:-1}:{}} whileTap={{scale:0.93}}
              onClick={()=>{setPrev(val);setPrevMoved(true)}}
              style={{padding:"0.34rem 0.7rem",borderRadius:9,
                cursor:"pointer",display:"flex",alignItems:"center",gap:"0.35rem",
                background:on?col:(dark?"rgba(255,255,255,0.08)":"rgba(0,0,0,0.06)"),
                border:`1.5px solid ${on?col:pal.bdr}`,
                boxShadow:on?`0 2px 10px ${col}50`:"none",transition:"all 0.15s"}}>
              <span style={{fontSize:"0.93rem"}}>{emoji}</span>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",
                fontWeight:on?700:500,color:TXT(on?"#fff":pal.ink, dark)}}>{label}</span>
            </motion.button>
          })}
        </div>
      </div>

      <div className="kaus-cardx" style={{padding:"0.9rem 1.1rem",background:dark?"#0e0804":"#fdfaf7"}}>
        <div>

          {/* Bayes applied step by step */}
          <div style={{display:"flex",flexDirection:"column",gap:"0.5rem",marginBottom:"0.85rem"}}>
            {[
              {sym:"P(A)",   val:`${(pA*100).toFixed(1)}%`,col:pal.ink2,
               note:`${Math.round(pop*prev)} in 1,000 have the disease. Prior.`},
              {sym:"P(B|A)", val:"90%",                   col:pal.sage,
               note:"test catches 90% of sick people. Likelihood."},
              {sym:"P(B)",   val:`${(pB*100).toFixed(1)}%`,col:pal.ink2,
               note:`${(0.9*pA*100).toFixed(1)}% sick test positive + ${(0.09*(1-pA)*100).toFixed(1)}% healthy test positive`},
              {sym:"P(A|B)", val:`${(posterior*100).toFixed(0)}%`,col:col,
               note:"probability you’re sick, given the positive test. Posterior.",big:true},
            ].map(({sym,val,col:tc,note,big})=>(
              /* The symbol and the value are fixed width and the note took
                 whatever was left, which on a phone was 128px: three words a
                 line under a 2.4rem number. The note wraps to its own line
                 there instead. */
              <div key={sym} style={{display:"flex",alignItems:"center",gap:"0.75rem",flexWrap:"wrap",
                padding:`${big?"0.75":"0.55"}rem 0.9rem`,borderRadius:12,
                background:big?(dark?`${col}18`:`${col}0c`):(dark?"rgba(255,255,255,0.03)":"rgba(0,0,0,0.02)"),
                border:`${big?2:1}px solid ${tc}${big?"55":"20"}`}}>
                <div style={{fontFamily:"'DM Mono',monospace",fontWeight:800,
                  fontSize:big?"1.15rem":"1.05rem",color:TXT(tc, dark),minWidth:70,flexShrink:0}}>{sym} =</div>
                <motion.div key={val} initial={{scale:1.2,opacity:0}} animate={{scale:1,opacity:1}}
                  transition={{type:"spring",stiffness:420,damping:17}}
                  style={{fontFamily:"'DM Mono',monospace",fontWeight:800,
                    fontSize:big?"2.4rem":"1.35rem",color:TXT(tc, dark),flexShrink:0}}>{val}</motion.div>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",flex:"1 1 190px",minWidth:0,
                  color:TXT(big?pal.ink:pal.ink2, dark),lineHeight:1.5}}>{note}</div>
              </div>
            ))}
          </div>

          {/* Dot grid */}
          <div style={{marginBottom:"0.55rem"}}>
            {/* These three counts ARE the "count people, not percentages"
                trick this slide hands over, they move live with the dial, and
                they sit above the smallest type in the playground. */}
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:700,
              color:pal.ink2,marginBottom:"0.35rem",display:"flex",gap:"1rem",flexWrap:"wrap"}}>
              <span><span style={{color:TXT(col, dark),fontWeight:700}}>■</span> {tp} true positive</span>
              <span><span style={{color:TXT("#c05030", dark),fontWeight:700}}>■</span> {fp} false positive</span>
              <span><span style={{color:TXT(dark?"rgba(255,255,255,0.15)":"rgba(0,0,0,0.12)", dark),fontWeight:700}}>■</span> {pop-tp-fp} negative</span>
            </div>
            {/* Plain divs with a CSS transition, not framer-motion nodes.
                The prevalence dial fires on every pointermove, so a
                thousand motion nodes each running their own spring on
                `background` re-arm a thousand springs per frame and the
                grid stutters exactly while the reader is doing the one
                thing this playground asks. The transition repaints
                identically, keeps the staggered wave via transitionDelay,
                and costs nothing to drag. */}
            <div style={{display:"flex",flexWrap:"wrap",gap:2}}>
              {Array.from({length:pop},(_,i)=>{
                const isTP=i<tp
                const isFP=i>=has&&i<has+fp
                return<div key={i}
                  style={{width:8,height:8,borderRadius:2,flexShrink:0,
                    background:isTP?col:isFP?"#c05030":dark?"rgba(255,255,255,0.07)":"rgba(0,0,0,0.07)",
                    transition:"background 0.3s ease",transitionDelay:`${(i*0.0002).toFixed(3)}s`}}/>
              })}
            </div>
          </div>

          {/* Insight */}
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
            lineHeight:1.75,borderLeft:`3px solid ${col}`,paddingLeft:"0.75rem"}}>
            {posterior<0.25&&<>Out of {totalPos} positive results, only {tp} are real cases. The disease is so rare that false alarms ({fp}) outnumber real positives ({tp}). <strong style={{color:TXT(col, dark)}}>The prior dominates everything.</strong></>}
            {posterior>=0.25&&posterior<0.65&&<>Out of {totalPos} positives, {tp} are real. More balanced, and the test becomes useful at this prevalence. <strong style={{color:TXT(col, dark)}}>Prior and likelihood balance out.</strong></>}
            {posterior>=0.65&&<>Out of {totalPos} positives, {tp} are real. When the disease is common, most positives are genuine. <strong style={{color:TXT(col, dark)}}>High prior means high posterior.</strong></>}
          </div>
        </div>
      </div>
    </div>
      </>},
    ]} onDone={()=>setWalked(true)}/>
    {/* THE QUESTION WAS OPEN BEFORE ITS RULE WAS ON SCREEN. Written after
        the route, the union question rendered from the first frame while
        the reader had only reached beat 0: the four rule cards and
        P(A∪B) = P(A) + P(B) − P(A∩B) were two beats further on. A
        question waits for the route it is about. */}
    {walked && (<>
    {/* The playground computes in whole people (the true and false positive
        counts in the grid above), which is the single most effective thing
        known about teaching Bayes. Named, it is portable: the next base rate
        problem can be done on a napkin without the theorem.

        THERE USED TO BE A "CHANGE / WATCH / IT PROVES" GRID AT THE FOOT OF
        this card. Two of its three cells told the reader to go back up and
        operate a slider they had already operated, and the third gave away
        the finding in the same breath. The finding is below the card now,
        as an upshot, and the instructions are gone. */}
    <div className="kaus-cardx" style={{borderRadius:16,padding:"1.1rem 1.2rem",marginBottom:"0.9rem",
      border:`2px solid ${pal.sage}`,background:dark?`${pal.sage}14`:`${pal.sage}0a`}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
        letterSpacing:"0.09em",textTransform:"uppercase",color:pal.sageT,marginBottom:"0.3rem"}}>
        The trick that makes Bayes easy
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:800,color:pal.ink,
        lineHeight:1.35,marginBottom:"0.6rem"}}>
        Stop using percentages. Count <span style={{color:pal.sageT}}>people</span>.
      </div>
      <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75,marginBottom:"0.8rem"}}>
        Picture 1,000 people. How many are sick, how many of those test positive, how many
        healthy ones test positive anyway. Now look only at the positives and ask{" "}
        <b style={{color:pal.sageT,fontWeight:800}}>what fraction of them are actually
        sick</b>. That is Bayes, with no theorem in sight.
      </div>
    </div>

    {/* THIS WAS WRITTEN IN THE PAST TENSE AND RENDERED UNCONDITIONALLY.
        The note above it even says "after the dial has been dragged", and
        there was no guard, so the dial's whole finding was printed above
        the dial and the reader had nothing left to find. Until the dial
        moves it says what to watch for; afterwards it says what happened. */}
    <Upshot dark={dark} accent={pal.sage} ink={pal.ink}>
      {prevMoved ? <>
        Nothing about the test itself moved while you dragged: same hit rate,
        same false alarm rate. The same positive result still meant{" "}
        <Hi dark={dark} accent={pal.sage}>9% on one preset and 96% on the other</Hi>.
        The evidence was never the answer on its own. How common the thing is
        was always half of it.
      </> : <>
        Drag it, and watch which of the two numbers moves. The hit rate and the
        false alarm rate are fixed by the test; only one thing on this screen is
        yours to change.
      </>}
    </Upshot>

    {/* ONE PRESS, ONE THING. Walking the grid used to put the trick, the
        finding under it and a fresh question on screen together, so the card
        was read with a question already waiting below it. The question is
        asked for. */}
    <ContinueButton dark={dark} done={asked} onClick={()=>setAsked(true)}
      color={pal.viol} label="Change the disease, keep the test"/>

    {asked&&<>
    {/* The hint points at the move. A stage direction telling the reader to
        move a slider and read the answer off the screen teaches nothing and
        defeats the question. */}
    {/* Flavour `trap`: two of the three options are numbers lifted straight
        off the prompt, which is the exact reflex the prevalence dial has been
        training the reader out of. */}
    {/* The coachTip names the axis the three options differ on. Saying
        that positives arrive from two separate groups is the method, and
        it is also the hint's opening sentence. */}
    <MCQ dark={dark} topic="Total probability" flavour="trap"
      bridge={prevMoved
        ? "You have just dragged the prevalence and watched the same test swing from useless to decisive. This one asks which population a percentage is taken over."
        : "The dial above holds the test fixed and moves only how common the thing is. This one asks which population a percentage is taken over."}
      coachTip="Three percentages. Same test, same people. What changes is the population each one is taken over."
      q={<>
        <div style={{fontSize:"1.3rem",color:pal.ink2,lineHeight:1.6,marginBottom:"0.5rem",textAlign:"center"}}>
          A different disease, same test
        </div>
        <div style={{display:"flex",flexWrap:"wrap",gap:"0.5rem",justifyContent:"center",
          marginBottom:"0.6rem"}}>
          {[{n:"4%",t:"have it",c:pal.viol},{n:"90%",t:"of the sick test positive",c:pal.sage},
            {n:"9%",t:"of the healthy test positive",c:pal.warm}].map(({n,t,c})=>(
            <span key={t} style={{display:"inline-flex",alignItems:"baseline",gap:"0.4rem",
              padding:"0.35rem 0.8rem",borderRadius:999,background:pal.card,
              border:`1.5px solid ${c}`}}>
              <b style={{fontFamily:"'DM Mono',monospace",fontSize:"1.85rem",color:TXT(c, dark),fontWeight:800}}>{n}</b>
              <span style={{fontSize:"1.12rem",color:pal.ink2}}>{t}</span>
            </span>
          ))}
        </div>
        <div style={{fontSize:"1.3rem",fontWeight:700,color:pal.ink,lineHeight:1.5,textAlign:"center"}}>
          What fraction of <b style={{color:pal.warmT}}>everybody</b> tests positive?
        </div>
      </>}
      options={[
        "12.24%, from 0.9×0.04 + 0.09×0.96",
        "90%, the same as test sensitivity",
        "4%, the same as prevalence",
      ]}
      wrongNotes={[
        null,
        "90% is how often a sick person tests positive, which is one of the two paths to a positive and not all of it. The healthy are 96% of everybody and 9% of them test positive too.",
        "4% is how many have the disease, not how many test positive. Most positives in a rare disease come from the healthy majority.",
      ]}
      correct={0}
      // The thousand people lead and the formula arrives afterwards as the
      // same count written in another notation, which is the order a slide
      // needs when its one lesson is to count people rather than percentages.
      explanation={<>
        <ExSteps dark={dark} accent={pal.warm} steps={[
          <>Take 1,000 people. About <strong>40</strong> are sick, and <strong>36</strong> of those test positive.</>,
          <>Of the 960 healthy ones, <strong>86</strong> test positive anyway, which is the bigger of the two piles.</>,
          <>So <strong>122</strong> positives in 1,000, and most of them are not ill.</>,
        ]}/>
        <ExFormula dark={dark} accent={pal.warm} formula="P(B) = P(B|A)·P(A) + P(B|Aᶜ)·P(Aᶜ)"
          caption={<>That is the same count in percentages: <strong>0.9×0.04 + 0.09×0.96</strong> = 0.036 + 0.0864 = <strong>0.1224</strong> ≈ 12.24%. The two groups worked out apart and added, which is all the theorem ever says.</>}/>
      </>}
      takeaway={<>Split the population into the cases that can produce the outcome, work each one out on its own, and add. That splitting move is the law of total probability, and it is the denominator underneath every Bayes calculation.</>}
      hint="Positives arrive from two different groups and you need both of them. Take a thousand people. How many are sick and test positive, and how many are healthy and test positive anyway? Add those two and hold the total up against the thousand."
      onAnswer={v=>{if(v){pi.clearWrong();setAns(true)}else{pi.bumpWrong("There are two ways to test positive: sick and correctly flagged, or healthy and wrongly flagged. Work out each one as a fraction of everybody and add them.")}}}
    />
    </>}

    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      {/* The rule and its consequence are split, with the consequence given
          the weight it earns, rather than three flat lines at one weight for
          the module's most important single result. */}
      <div className="kaus-cardx" style={{padding:"1rem 1.1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.11)",
        border:`1.5px solid ${pal.sage}`}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",fontWeight:800,
          color:pal.sageT,lineHeight:1.4,marginBottom:"0.5rem",textAlign:"center",
          wordBreak:"break-word"}}>
          prior × likelihood ÷ evidence = posterior
        </div>
        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75,marginBottom:"0.5rem"}}>
          Start with what you believed, observe something, and update by exactly this
          much. Not more, not less.
        </div>
        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75}}>
          And the consequence worth carrying out of this module:{" "}
          <b style={{color:pal.sageT,fontWeight:800}}>strong evidence about a rare thing
          is still weak evidence</b>. The test above catches 90% of the ill and
          cries wolf on 9% of the well, and on a 1-in-100 disease a positive still
          leaves you far more likely healthy than sick. No amount of confidence in
          the test changes that, because the prior was never part of the test.
        </div>
      </div>
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label="P(A|B)=P(B|A)·P(A)/P(B) · count people, not percentages · P(B) splits into sick + healthy · the prior never goes away"/>
      <Next dark={dark} onClick={next} label="What a bet is actually worth →"/>
    </motion.div>}
    </>)}
  </>
}

function PROB_S5({next,dark}){
  const pal=P(dark)
  const[chosen,setChosen]=useState(null)
  const[revealed,setRevealed]=useState(false)
  const[running,setRunning]=useState(false)
  const[results,setResults]=useState([null,null,null]) // gains for each bet after sim
  const[trials,setTrials]=useState(0)
  // The instinct pick IS this slide's question, and it reported nothing.
  const betTally=useSlideTally()
  const timerRef=useRef(null)
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",9000)},[])
  useEffect(()=>{return()=>{if(timerRef.current)clearInterval(timerRef.current)}},[])

  // Three bets, picked before the expected values are known. The expected
  // values are computed in one place, by the map below; a hand-written `ev`
  // on each row is overwritten by it and only looks authoritative. The
  // arithmetic those fields carried survives in the trailing comments.
  const BETS=[
    {id:"A", emoji:"🎲", cost:2, winProb:1/6,  winGain:10,
     title:"Roll a die. Win €10 on 6, lose €2 otherwise."},          // 10/6 − 10/6 = 0, fair
    {id:"B", emoji:"🎰", cost:2, winProb:0.5,  winGain:3,
     title:"Flip a coin. Win €3 on heads, lose €2 on tails."},       // 1.5 − 1 = +0.5, good
    {id:"C", emoji:"🎟️", cost:4, winProb:1/20, winGain:50,
     title:"Lottery ticket: win €50 with 1 in 20 chance, otherwise lose €4."}, // 2.5 − 3.8 = −1.3
  ]

  const BETS_FIXED=BETS.map(b=>({
    ...b,
    // Rounded once at the source: in IEEE-754 (1/6)·10 + (5/6)·(−2) comes
    // out at −2.22e−16, whose toFixed(2) is the string "-0.00", printed
    // beside a badge reading FAIR GAME.
    ev: Math.round((b.winProb*b.winGain + (1-b.winProb)*(-b.cost))*1e6)/1e6,
  }))

  function runSim(){
    if(running)return
    setRunning(true)
    setTrials(0)
    setResults([null,null,null])
    let t=0, gains=[0,0,0]
    timerRef.current=setInterval(()=>{
      const batch=50
      for(let i=0;i<batch;i++){
        BETS_FIXED.forEach((b,bi)=>{
          if(Math.random()<b.winProb) gains[bi]+=b.winGain
          else gains[bi]-=b.cost
        })
      }
      t+=batch
      setTrials(t)
      setResults([...gains])
      if(t>=10000){
        clearInterval(timerRef.current)
        timerRef.current=null
        setRunning(false)
      }
    },60)
  }

  function reset(){
    if(timerRef.current){clearInterval(timerRef.current);timerRef.current=null}
    setChosen(null); setRevealed(false)
    setTrials(0); setResults([null,null,null]); setRunning(false)
  }


  return<>
    <SlideIntro dark={dark} beats={[
      {mood:"challenge",eyebrow:"Coach Pi",
       text:"One of these three quietly bleeds you dry, and it does not look any worse than the others."},
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}}>
      <div className="kaus-eyebrow" style={{display:"flex",alignItems:"center",gap:"0.55rem",marginBottom:"1.3rem"}}>
        <div style={{width:"20px",height:"3px",borderRadius:"2px",background:pal.warm,flexShrink:0}}/>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700,
          color:pal.warmT,textTransform:"uppercase",letterSpacing:"0.1em"}}>
          Expected Value
        </div>
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.82rem",fontWeight:800,letterSpacing:"-0.015em",
        color:pal.ink,lineHeight:1.2,marginBottom:"0.65rem"}}>
        Three bets on the table.<br/>
        <span style={{color:pal.warmT}}>Pick the one you would actually take.</span>
      </div>
      {/* THE THREAD: opens from what the last slide left behind. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.24rem,4vw,1.34rem)",
        fontWeight:500,color:pal.ink,lineHeight:1.6,
        marginTop:"0.75rem",marginBottom:"1rem",
        padding:"0.85rem 1rem",borderRadius:14,
        borderLeft:`5px solid ${pal.sand}`,
        background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>
        Knowing the odds of a thing is not the same as knowing whether it is worth doing. A
        one-in-a-million ticket is <b style={{color:pal.sandT,fontWeight:800}}>a terrible bet at €2 and a wonderful one at a cent</b>, and
        nothing you have learned so far can tell those two apart.
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
        lineHeight:1.85,marginBottom:"0.7rem"}}>
        One of them is genuinely good. One is roughly fair. One will eat you alive, slowly,
        and nothing on its face gives that away.
      </div>
      <div style={{textAlign:"center",marginBottom:"0.9rem"}}>
        <span style={{display:"inline-flex",alignItems:"center",gap:"0.5rem",
          fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
          letterSpacing:"0.08em",textTransform:"uppercase",color:pal.warmT,
          background:dark?`${pal.warm}22`:`${pal.warm}12`,border:`1.5px solid ${pal.warm}`,
          borderRadius:20,padding:"0.42rem 1rem"}}>
          <motion.span animate={{y:[0,4,0]}} transition={{duration:1.5,repeat:Infinity,ease:"easeInOut"}}
            style={{display:"inline-block"}}>↓</motion.span>
          Pick on instinct
        </span>
      </div>
    </motion.div>

    {/* Step 1: pick a bet */}
    {chosen===null&&<div style={{display:"flex",flexDirection:"column",gap:"0.5rem",marginBottom:"0.9rem"}}>
      {BETS_FIXED.map(({id,emoji,title},i)=>(
        <motion.button key={id} whileHover={{scale:1.02,x:4}} whileTap={{scale:0.97}}
          onClick={()=>{
            if(chosen===null)betTally.mark(i===1)
            setChosen(i)
            // A bet picked on instinct deserves an answer on instinct. The
            // verdict comes later; this only names what to go and check.
            coachSay("thinking","Picked. Now work out what each one actually pays against how often it actually lands, because one of the three is counting on you not to.")
          }}
          className="kaus-cardx" style={{padding:"0.9rem 1.1rem",borderRadius:12,cursor:"pointer",
            textAlign:"left",display:"flex",alignItems:"center",gap:"0.85rem",
            background:dark?"rgba(255,255,255,0.05)":"rgba(0,0,0,0.04)",
            border:`2px solid ${pal.bdr}`,transition:"all 0.15s"}}>
          <span style={{fontSize:"1.5rem",flexShrink:0}}>{emoji}</span>
          <div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",
              fontWeight:700,color:pal.warmT,marginBottom:"0.12rem"}}>Bet {id}</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
              color:pal.ink,lineHeight:1.5}}>{title}</div>
          </div>
          {/* Same chevron, same reason. These rows carry no per-row accent,
              so it takes the colour of the "Bet N" label above it. Drawn in
              the border colour it was invisible. */}
          <div aria-hidden="true" style={{marginLeft:"auto",fontFamily:"'DM Mono',monospace",
            fontSize:"1.12rem",color:pal.warmT,flexShrink:0}}>›</div>
        </motion.button>
      ))}
    </div>}

    {/* Step 2: reveal EV for all three */}
    {/* Stays mounted past the reveal: this is the only place on the slide
        where E[X] is actually worked out, and it used to be unmounted by
        the button underneath it, leaving the simulator's finished chips as
        the only trace of the derivation. */}
    {chosen!==null&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}
      style={{marginBottom:"0.9rem"}}>
      <div style={{padding:"0.75rem 1rem",borderRadius:12,marginBottom:"0.75rem",
        background:dark?`${pal.warm}12`:`${pal.warm}08`,
        border:`1.5px solid ${pal.warm}35`,
        fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.7}}>
        You picked <strong style={{color:pal.warmT}}>Bet {BETS_FIXED[chosen].id}</strong>:{" "}
        {BETS_FIXED[chosen].title}
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"2rem",fontWeight:800,
          color:pal.warmT,textAlign:"center",margin:"0.6rem 0 0.35rem",lineHeight:1.25}}>
          E[X] = Σ xᵢ · P(xᵢ)
        </div>
        <div style={{textAlign:"center",fontSize:"1.2rem",color:pal.ink}}>
          Multiply each outcome by its probability, then sum.
        </div>
        {/* FOUR SYMBOLS AND A GREEK LETTER IN ONE LINE, AND X HAD NEVER
            APPEARED IN THE CHAPTER. The sentence under the formula says
            what to DO and still leaves the reader unable to say what any
            of the marks stand for, which is the difference between
            copying a recipe and owning one. */}
        <div style={{marginTop:"0.6rem",paddingTop:"0.55rem",
          borderTop:`1.5px dashed ${pal.warm}55`,fontSize:"1.2rem",
          color:pal.ink,lineHeight:1.66}}>
          Reading it: <b style={{color:pal.warmT}}>X</b> is the amount you end up with, a number
          that is not settled until the thing happens. <b style={{color:pal.warmT}}>xᵢ</b> is one
          of the amounts it could be, and <b style={{color:pal.warmT}}>P(xᵢ)</b> the chance of
          that one. <b style={{color:pal.warmT}}>Σ</b> says do it for every outcome and add.
          <b style={{color:pal.warmT}}> E[X]</b> is the answer: not what will happen, but the
          average of what would happen if you played it for ever.
        </div>
      </div>
      <div style={{display:"flex",flexDirection:"column",gap:"0.4rem",marginBottom:"0.75rem"}}>
        {BETS_FIXED.map(({id,emoji,title,winProb,winGain,cost,ev},i)=>{
          const isChosen=i===chosen
          const evPos=ev>0.01,evNeg=ev<-0.01
          const evCol=evPos?pal.sage:evNeg?pal.rust:pal.ink2
          const[tagBg,tagLabel]= evPos
            ?[`${pal.sage}18`,"✓ POSITIVE, GOOD BET"]
            :evNeg
            ?[`${pal.rust}1f`,"✗ NEGATIVE, HOUSE WINS"]
            :[dark?"rgba(255,255,255,0.07)":"rgba(0,0,0,0.06)","≈ FAIR GAME"]
          const insight= evPos
            ?"Play long enough and the AVERAGE lands here, which is what the law promises. Not the same as a guaranteed profit: any finite run can still lose, and with a finite bankroll you can go broke before the average arrives."
            :evNeg
            ?"The house extracts €1.30 from you per play on average. Feeling lucky? The maths doesn’t care."
            :"Neither side has an edge. Your expected result after any number of plays is exactly zero."
          const formula=`${winProb===1/6?"1/6":winProb===0.5?"1/2":"1/20"} × €${winGain} + ${(1-winProb)===5/6?"5/6":(1-winProb)===0.5?"1/2":"19/20"} × (−€${cost})`

          return<div key={id} style={{padding:"0.85rem 1rem",borderRadius:12,
            background:isChosen?(dark?`${pal.warm}12`:`${pal.warm}07`):(dark?"rgba(255,255,255,0.03)":"rgba(0,0,0,0.02)"),
            borderTop: `2px solid ${isChosen?pal.warm:evCol}35`, borderRight: `2px solid ${isChosen?pal.warm:evCol}35`, borderBottom: `2px solid ${isChosen?pal.warm:evCol}35`,
            borderLeft:`4px solid ${evCol}`}}>

            {/* Header */}
            <div style={{display:"flex",alignItems:"center",gap:"0.55rem",marginBottom:"0.5rem"}}>
              <span style={{fontSize:"1.3rem",flexShrink:0}}>{emoji}</span>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
                fontWeight:800,color:TXT(isChosen?pal.warmT:pal.ink, dark)}}>
                Bet {id}
              </span>
              {isChosen&&<span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
                fontWeight:700,color:"#fff",background:pal.warmF,
                padding:"0.1rem 0.45rem",borderRadius:6}}>your pick</span>}
              {/* Verdict badge, right */}
              <div style={{marginLeft:"auto",fontFamily:"'DM Mono',monospace",
                fontSize:"0.93rem",fontWeight:700,color:TXT(evCol, dark),
                background:tagBg,padding:"0.22rem 0.55rem",borderRadius:6,
                letterSpacing:"0.04em",flexShrink:0}}>
                {tagLabel}
              </div>
            </div>

            {/* Scenario description */}
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
              color:pal.ink,lineHeight:1.5,marginBottom:"0.5rem"}}>{title}</div>

            {/* Formula */}
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
              color:pal.ink2,marginBottom:"0.4rem",
              padding:"0.35rem 0.6rem",borderRadius:6,
              background:dark?"rgba(255,255,255,0.05)":"rgba(0,0,0,0.04)"}}>
              E[X] = {formula}
            </div>

            {/* Result and insight side by side */}
            <div style={{display:"flex",alignItems:"flex-start",gap:"0.75rem"}}>
              <div style={{flexShrink:0,textAlign:"center",
                padding:"0.4rem 0.7rem",borderRadius:9,
                background:`${evCol}14`,border:`1.5px solid ${evCol}35`}}>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"2rem",
                  fontWeight:800,color:TXT(evCol, dark),lineHeight:1.1}}>
                  {ev>0?"+":""}{ev.toFixed(2)}€
                </div>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
                  color:pal.ink2,marginTop:"0.15rem"}}>per play</div>
              </div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
                color:pal.ink,lineHeight:1.65,flex:1,
                borderLeft:`2px solid ${evCol}40`,paddingLeft:"0.65rem"}}>
                <span style={{color:TXT(evCol, dark),fontWeight:700}}>
                  {evPos?"Good bet. ":evNeg?"Bad bet. ":"Fair game. "}
                </span>
                {insight}
              </div>
            </div>
          </div>
        })}
      </div>
      {!revealed&&<motion.button whileHover={{scale:1.03,y:-1}} whileTap={{scale:0.96}}
        onClick={()=>setRevealed(true)}
        style={{width:"100%",padding:"0.7rem",borderRadius:12,border:"none",
          background:pal.warmF,color:"#fff",cursor:"pointer",
          fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700,
          boxShadow:`0 4px 16px ${pal.warm}50`}}>
        {/* The button label names the action the button performs, rather than
            promising what the reader will feel afterwards. */}
        Now watch all three play it out →
      </motion.button>}
    </motion.div>}

    {/* Step 3: simulation, all 3 bets in parallel */}
    {revealed&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}
      style={{marginBottom:"0.9rem"}}>

      {/* Header */}
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",
        marginBottom:"0.65rem"}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
          fontWeight:700,color:pal.warmT}}>
          {trials===0?"run all 3 bets simultaneously":
           trials>=10000?"10,000 plays, converged ✓":
           `${trials.toLocaleString("en-GB")} plays running…`}
        </div>
        {trials>0&&trials<10000&&<div style={{display:"flex",gap:4}}>
          {[0,1,2].map(i=>(
            <motion.div key={i}
              animate={{width:i===Math.floor(trials/3334)?20:12,
                background:i===Math.floor(trials/3334)?pal.warm:`${pal.warm}40`}}
              style={{height:4,borderRadius:2}}/>
          ))}
        </div>}
      </div>

      {/* 3 bet cards side by side */}
      <div style={{display:"flex",flexDirection:"column",gap:"0.5rem",marginBottom:"0.85rem"}}>
        {BETS_FIXED.map(({id,emoji,ev,winProb,winGain,cost},i)=>{
          const isChosen=chosen===i
          const gain=results[i]
          const avg=gain!==null&&trials>0?gain/trials:null
          const evPos=ev>0.01,evNeg=ev<-0.01
          const evCol=evPos?pal.sage:evNeg?pal.rust:pal.ink2
          const gap=avg!==null?avg-ev:null
          const converged=gap!==null&&Math.abs(gap)<0.2

          return<div key={id} style={{borderRadius:12,overflow:"hidden",
            border:`2px solid ${isChosen?pal.warm:evCol}40`,
            boxShadow:isChosen?`0 4px 16px ${pal.warm}28`:"none"}}>

            {/* Bet label row */}
            <div style={{display:"flex",alignItems:"center",gap:"0.6rem",
              padding:"0.6rem 0.9rem",
              background:isChosen?(dark?`${pal.warm}15`:`${pal.warm}09`):(dark?"rgba(255,255,255,0.03)":"rgba(0,0,0,0.02)"),
              borderBottom:`1px solid ${evCol}20`}}>
              <span style={{fontSize:"1.2rem"}}>{emoji}</span>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
                fontWeight:800,color:TXT(isChosen?pal.warmT:pal.ink, dark)}}>
                Bet {id}{isChosen&&<span style={{fontFamily:"'DM Mono',monospace",
                  fontSize:"0.93rem",fontWeight:500,color:pal.warmT,
                  marginLeft:"0.4rem"}}>← your pick</span>}
              </span>
              <span style={{marginLeft:"auto",fontFamily:"'DM Mono',monospace",
                fontSize:"1.12rem",fontWeight:700,color:TXT(evCol, dark),
                padding:"0.15rem 0.5rem",borderRadius:6,background:`${evCol}15`}}>
                E[X] = {ev>0?"+":""}{ev.toFixed(2)}€
              </span>
            </div>

            {/* Results row */}
            <div style={{padding:"0.65rem 0.9rem",
              background:dark?"#0c0806":"#fffbf7",
              display:"flex",alignItems:"center",gap:"1rem"}}>

              {/* Total gain */}
              <div style={{flex:1}}>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
                  color:pal.ink2,marginBottom:"0.15rem",textTransform:"uppercase",
                  letterSpacing:"0.06em"}}>total after {trials>0?trials.toLocaleString("en-GB"):"0"} plays</div>
                <motion.div key={gain===null?-1:Math.floor((gain||0)/100)}
                  initial={{scale:1.08}} animate={{scale:1}}
                  style={{fontFamily:"'DM Mono',monospace",fontSize:"2rem",
                    fontWeight:800,lineHeight:1.1,
                    color:TXT(gain===null?pal.bdr:(gain||0)>5?pal.sageT:(gain||0)<-5?pal.rustT:pal.ink2, dark)}}>
                  {gain===null?"·":`${(gain||0)>=0?"+€":"-€"}${Math.abs(gain||0).toLocaleString("en-GB")}`}
                </motion.div>
              </div>

              {/* Average against theory */}
              <div style={{textAlign:"right",flexShrink:0}}>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
                  color:pal.ink2,marginBottom:"0.15rem",textTransform:"uppercase",
                  letterSpacing:"0.06em"}}>avg / play</div>
                <div style={{display:"flex",alignItems:"baseline",gap:"0.4rem",justifyContent:"flex-end"}}>
                  <motion.div key={avg===null?-1:Math.floor((avg||0)*100)}
                    initial={{scale:1.08}} animate={{scale:1}}
                    style={{fontFamily:"'DM Mono',monospace",fontSize:"1.5rem",
                      fontWeight:800,
                      color:TXT(avg===null?pal.bdr:avg>0.05?pal.sageT:avg<-0.05?pal.rustT:pal.ink2, dark)}}>
                    {avg===null?"·":`${avg>0?"+":""}${avg.toFixed(2)}€`}
                  </motion.div>
                  {converged&&<span style={{fontFamily:"'DM Mono',monospace",
                    fontSize:"0.93rem",fontWeight:700,color:pal.sageT}}>≈ E[X]</span>}
                </div>
              </div>
            </div>

            {/* Mini progress bar */}
            {trials>0&&<div style={{height:4,background:dark?"rgba(255,255,255,0.06)":"rgba(0,0,0,0.05)"}}>
              <motion.div animate={{width:`${Math.min(trials/10000,1)*100}%`,
                background:converged?pal.sage:evCol}}
                transition={{duration:0.25}}
                style={{height:"100%"}}/>
            </div>}
          </div>
        })}
      </div>

      {/* Narrative */}
      {trials>0&&<div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
        fontStyle:"italic",color:pal.ink,lineHeight:1.7,
        borderLeft:`3px solid ${trials>=10000?pal.sage:pal.warm}50`,
        paddingLeft:"0.75rem",marginBottom:"0.85rem"}}>
        {trials<2000?"Noisy so far. The averages are still jumping about, and this is what randomness actually looks like from inside it.":
         trials<6000?"The gaps are closing. Each bet is drifting towards its own E[X] and staying there.":
         trials<10000?"Almost there. Bet C’s total keeps sinking while Bet B’s climbs, and neither of them has changed its mind once.":
         "Done. Three bets, three E[X] values, three long-run fates, and every one of them was readable from a single line of arithmetic before the first trial ran."}
      </div>}

      {/* Buttons */}
      <div style={{display:"flex",gap:"0.5rem"}}>
        <motion.button whileHover={{scale:1.04,y:-2}} whileTap={{scale:0.95}}
          onClick={runSim} disabled={running||trials>=10000}
          style={{flex:1,padding:"0.68rem",borderRadius:12,border:"none",
            cursor:running||trials>=10000?"default":"pointer",
            background:running||trials>=10000?`${pal.warmF}50`:pal.warmF,
            color:"#fff",fontFamily:"'DM Mono',monospace",
            fontSize:"1.03rem",fontWeight:700,
            boxShadow:running?"none":`0 4px 16px ${pal.warm}50`}}>
          {running?"running all 3…":trials===0?"▶  run 10,000 plays, all 3 bets":
           trials>=10000?"✓  completed":"▶  run again"}
        </motion.button>
        <motion.button whileHover={{scale:1.04,borderColor:pal.warm,color:pal.warmT}} whileTap={{scale:0.95}} onClick={reset}
          style={{padding:"0.68rem 1.1rem",borderRadius:12,
            border:`1.5px solid ${pal.bdr}`,background:"none",
            cursor:"pointer",fontFamily:"'DM Mono',monospace",
            fontSize:"0.93rem",color:pal.ink2}}>
          ↺ reset
        </motion.button>
      </div>
    </motion.div>}

    {/* Punchline, always visible after the reveal */}
    {revealed&&<div style={{padding:"0.8rem 1rem",borderRadius:12,marginBottom:"0.9rem",
      background:dark?"rgba(255,255,255,0.03)":"rgba(0,0,0,0.02)",
      border:`1px solid ${pal.bdr}`}}>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.8}}>
        Casinos don’t gamble. They run <strong style={{color:pal.warmT}}>millions of plays</strong> of games
        where E[X] {"<"} 0 for the player, and the Law of Large Numbers guarantees they profit:
        never on a single hand, always in the long run.
        Every lottery, every insurance policy, every casino game is the same idea,
        selling a negative-EV product to people who feel the thrill, not the maths.
      </div>
    </div>}

    {/* Two things a strong student's notes need, which a defined, simulated
        and applied E[X] still leaves out: that the expected value is
        frequently a number that can never actually be received, and that
        expectation ADDS whatever the pieces are, which is the one property
        that turns genuinely hard problems into one-line answers and that
        school books mention, if at all, in a footnote. */}
    {revealed&&<div className="kaus-cardx" style={{borderRadius:16,padding:"1.1rem 1.2rem",marginBottom:"0.9rem",
      border:`2px solid ${pal.viol}`,background:dark?`${pal.viol}14`:`${pal.viol}09`}}>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:800,color:pal.ink,
        lineHeight:1.35,marginBottom:"0.3rem"}}>
        The expected value is often an <span style={{color:pal.violT}}>impossible</span> outcome.
      </div>
      <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75,marginBottom:"0.9rem"}}>
        {/* Bet C's E[X] is the one the card further up this slide
            computes, −€1.30 from (1/20)·50 + (19/20)·(−4). The point
            survives either number, but the slide must not disagree with
            itself about which one it is. */}
        A die has E[X] = 3.5 and no face reading 3.5. Bet C loses you €1.30 a play
        and there is no play on which you lose exactly €1.30. E[X] is the{" "}
        <b style={{color:pal.violT,fontWeight:800}}>centre of gravity</b> of the
        outcomes, not a prediction of any one of them, which is why it is
        meaningless for a single bet and decisive across ten thousand.
      </div>
      <div style={{borderTop:`1px solid ${pal.viol}44`,paddingTop:"0.85rem"}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
          letterSpacing:"0.09em",textTransform:"uppercase",color:pal.violT,marginBottom:"0.3rem"}}>
          The property that does the real work
        </div>
        <div style={{textAlign:"center",fontFamily:"'Fraunces',serif",fontSize:"2rem",
          fontWeight:800,color:pal.violT,lineHeight:1.25,marginBottom:"0.45rem"}}>
          E[X + Y] = E[X] + E[Y]
        </div>
        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75,marginBottom:"0.75rem"}}>
          Always. Whether or not X and Y have anything to do with each other, whether
          or not they are independent, whether or not their joint behaviour is
          anything you could write down. Almost nothing else in probability is that
          generous, and it means you can break a{" "}
          <b style={{color:pal.violT,fontWeight:800}}>tangled total into simple
          pieces</b>, average each piece on its own, and add.
        </div>
        <div style={{borderRadius:12,padding:"0.8rem 0.9rem",background:pal.card,
          border:`1.5px solid ${pal.viol}66`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
            letterSpacing:"0.06em",textTransform:"uppercase",color:pal.violT,marginBottom:"0.25rem"}}>
            What that buys you
          </div>
          <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.65}}>
            A hundred people throw their hats in a pile and each takes one at random.
            How many get their own hat back, on average? Whether one person succeeds
            is hopelessly tangled with whether the others did. But each person has a
            1/100 chance on their own, and expectation adds regardless, so the answer
            is <b style={{color:pal.violT,fontWeight:800}}>100 × 1/100 = 1</b>. One
            person, on average. For a thousand people, still one. That calculation is
            genuinely hard any other way, and it took one line.
          </div>
        </div>
      </div>
    </div>}

    {/* The hint points at the move. Restating the formula with the variables
        renamed is not a hint. */}
    {/* Flavour `work`: the three bets have been simulated to convergence, so
        this is the first E[X] the reader computes with no simulation standing
        behind it to confirm the answer. */}
    {/* The coachTip names the tension the reader has to resolve and
        settles none of it. Walking through the losing row and saying it
        belongs in the sum is the work itself, and is also the hint's
        second sentence. */}
    {/* The slide closed on a question that asked the reader to run, alone, the move the slide had just finished teaching. The reading ends when the reading is finished; Practice is where it is tested. */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div className="kaus-cardx" style={{padding:"1rem 1.1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.11)",
        border:`1.5px solid ${pal.sage}`}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:800,
          color:pal.ink,lineHeight:1.4,marginBottom:"0.35rem"}}>
          E[X] is a verdict on the strategy, never on the play.
        </div>
        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75}}>
          <b style={{color:pal.sageT,fontWeight:800}}>Reach for it</b> whenever you are
          choosing between repeatable options: which bet, which insurance policy,
          which of two business decisions you will make a thousand times. Positive
          means profit over many plays, negative means loss, and a single result tells
          you nothing either way.
        </div>
      </div>
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label="E[X]=Σxᵢ·P(xᵢ) · every outcome gets a row · E[X] need not be attainable · E[X+Y]=E[X]+E[Y], always"/>
      <Next dark={dark} onClick={next} label="Five shots, three in →"/>
    </motion.div>
  </>
}

function PROB_S6({next,dark}){
  const pal=P(dark)
  const[step,setStep]=useState(0)  // 0=concept, 1=build, 2=explore
  const[k,setK]=useState(3)        // chosen k for phase 1
  const n=5
  const p=0.7
  const[runs,setRuns]=useState([])
  const[lastShots,setLastShots]=useState([])
  const[running,setRunning]=useState(false)
  const[seq,setSeq]=useState([true,true,true,false,false])   // step-0 build-your-sequence toggle
  const[showArrangements,setShowArrangements]=useState(false)
  const[ans,setAns]=useState(null)
  const ok=ans
  const timerRef=useRef(null)
  const tabContentRef=useRef(null)
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",9000)},[])
  useEffect(()=>{return()=>{if(timerRef.current)clearInterval(timerRef.current)}},[])

  function C(n,k){
    if(k<0||k>n)return 0
    let r=1
    for(let i=0;i<k;i++) r=r*(n-i)/(i+1)
    return Math.round(r)
  }
  function binom(kk,nn,pp){ return C(nn,kk)*Math.pow(pp,kk)*Math.pow(1-pp,nn-kk) }

  function runMany(total){
    if(running)return
    setRunning(true)
    let added=0
    timerRef.current=setInterval(()=>{
      const batch=Math.min(25,total-added)
      // The batch is rolled here, once, and the updater only appends. A state
      // updater has to be a pure function of the previous state: React is
      // free to call it more than once, and does in StrictMode, so rolling
      // inside the setRuns updater rolls a fresh set of shots per extra call
      // and the "last experiment" panel then shows five shots that are not
      // the run counted in the histogram beside it.
      const rolled=Array.from({length:batch},()=>Array.from({length:n},()=>Math.random()<p))
      const lastS=rolled.length>0?rolled[rolled.length-1]:[]
      setRuns(r=>[...r,...rolled.map(sh=>sh.filter(Boolean).length)])
      setLastShots(lastS)
      added+=batch
      if(added>=total){
        clearInterval(timerRef.current)
        timerRef.current=null
        setRunning(false)
      }
    },50)
  }

  const freq=Array.from({length:n+1},(_,kk)=>runs.filter(r=>r===kk).length)
  const maxFreq=Math.max(...freq,1)
  const maxTheo=Math.max(...Array.from({length:n+1},(_,kk)=>binom(kk,n,p)))

  // Build sequences for chosen k: all C(n,k) of them
  function allCombos(n,k){
    const result=[]
    function gen(start,chosen){
      if(chosen.length===k){result.push([...chosen]);return}
      for(let i=start;i<=n-(k-chosen.length);i++) gen(i+1,[...chosen,i])
    }
    gen(0,[])
    return result
  }
  const combos=C(n,k)<=20?allCombos(n,k):null
  const totalProb=binom(k,n,p)

  // step-0 build-your-sequence derived values (fixed scenario: n=5, p=0.7)
  const buildK=seq.filter(Boolean).length
  const buildSeqProb=Math.pow(0.7,buildK)*Math.pow(0.3,5-buildK)
  const buildCount=C(5,buildK)


  // Pi watched this question in silence before. A miss now brings a real
  // hand on the first attempt, because a second blind guess teaches nothing.
  const pi = useCoachCompanion({ dark, wrongThreshold: 1 })

  return<>
    <CoachTakeover {...pi.takeoverProps}/>
    <SlideIntro dark={dark} beats={[
      {mood:"exploring",eyebrow:"Coach Pi",
       text:"Tap out one sequence of flips and the whole binomial formula just falls out of it. Watch."},
    ]}/>

    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}}>
      <div className="kaus-eyebrow" style={{display:"flex",alignItems:"center",gap:"0.55rem",marginBottom:"1.3rem"}}>
        <div style={{width:"20px",height:"3px",borderRadius:"2px",background:pal.warm,flexShrink:0}}/>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700,
          color:pal.warmT,textTransform:"uppercase",letterSpacing:"0.1em"}}>
          Binomial Distribution
        </div>
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.82rem",fontWeight:800,letterSpacing:"-0.015em",
        color:pal.ink,lineHeight:1.2,marginBottom:"0.55rem"}}>
        Five shots at 70%. Exactly three go in.<br/>
        <span style={{color:pal.warmT}}>Say the odds out loud before you scroll.</span>
      </div>
      {/* THE THREAD: opens from what the last slide left behind. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.24rem,4vw,1.34rem)",
        fontWeight:500,color:pal.ink,lineHeight:1.6,
        marginTop:"0.75rem",marginBottom:"1rem",
        padding:"0.85rem 1rem",borderRadius:14,
        borderLeft:`5px solid ${pal.sand}`,
        background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>
        One shot at 70% is easy. The moment the same thing is repeated (five shots, ten flips,
        a thousand customers) the question stops being about one outcome and starts
        being about <i>how many</i>, and <b style={{color:pal.sandT,fontWeight:800}}>the counting from the combinatorics chapter walks straight back in</b>.
      </div>
      {/* THE FINISHED FORMULA USED TO OPEN THE SLIDE at hero size, with
          three glossary rows under it defining n, p and P(X = k), and then
          a line admitting that "that formula is never memorised, it is
          derived". The slide was contradicting itself: it handed over the
          thing first and said afterwards that handing it over is not how it
          should be learnt. A reader who has already read the formula will
          treat the derivation below as decoration, because the answer is
          already in their hand.
          Simone's rule: the curious question comes first, the result
          arrives when it has been earned. The formula is assembled two
          beats down, at "Put the two together", out of the two pieces the
          reader builds themselves, with the same colours. Here there is
          only the question and what it will take to answer it. The letters
          are not defined in the abstract either: n, p and k turn up in the
          scenario below as 5, 70% and 3, which is where they mean
          something. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
        lineHeight:1.8,marginBottom:"0.9rem"}}>
        That is not a question you can answer by counting equally likely cases, which has been
        the whole method so far. <b style={{color:pal.sandT,fontWeight:800}}>The five shots are not equally likely to go in and out</b>, and
        there is more than one way for exactly three of them to land.
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
        lineHeight:1.8,borderLeft:`3px solid ${pal.warm}`,paddingLeft:"0.85rem",
        marginBottom:"0.9rem"}}>
        So it gets split into two questions you can already answer:{" "}
        <strong style={{color:pal.violT}}>how likely is one particular run of five shots</strong>,
        and <strong style={{color:pal.sageT}}>how many different runs have exactly three
        hits</strong>. Answer those two and multiply.
        {/* "and there is no formula to remember, there is a formula you
            wrote. Which is exactly what happens below" closed this: a
            promise about the next two screens, made on a slide that then
            keeps it. The reader can be told afterwards that they wrote the
            formula, and they are. */}
      </div>
    </motion.div>

    {/* Tab navigator */}
    <div style={{display:"flex",gap:"0.3rem",marginBottom:"0.9rem"}}>
      {/* SHORTER, UNLOCKED, AND ALLOWED TO SHRINK. "① Where the formula
          comes from" wrapped to five lines in a third of the column and the
          row ran 4px off the page, and tabs 2 and 3 were dead until the
          reader had been through 1, which is a lock on reading order that
          nothing on this slide needs: each tab keeps its own state, so
          moving between them loses no work. */}
      {[
        {i:0,label:"① The derivation"},
        {i:1,label:"② Build it"},
        {i:2,label:"③ The distribution"},
      ].map(({i,label})=>{
        const on=step===i
        const locked=false
        return<motion.button key={i} whileTap={!locked?{scale:0.96}:{}} aria-disabled={locked||undefined}
          onClick={()=>{if(!locked){setStep(i);setTimeout(()=>{if(tabContentRef.current){tabContentRef.current.scrollIntoView({behavior:"instant",block:"start"})}},50)}}}
          style={{flex:"1 1 0",minWidth:0,padding:"0.7rem 0.35rem",borderRadius:12,
            cursor:locked?"default":"pointer",textAlign:"center",
            fontFamily:"'DM Mono',monospace",fontSize:"clamp(0.92rem,3.4vw,1.1rem)",fontWeight:on?700:500,
            background:on?pal.warmF:(dark?"rgba(255,255,255,0.05)":"rgba(0,0,0,0.04)"),
            color:on?"#fff":locked?quietText(dark):TXT(pal.ink, dark),
            border:`1.5px solid ${on?pal.warm:pal.bdr}`,
            boxShadow:on?`0 3px 12px ${pal.warm}50`:"none",
            transition:"all 0.15s",lineHeight:1.4}}>
          {label}
        </motion.button>
      })}
    </div>

    <div ref={tabContentRef}/>
    {/* STEP 0: where the formula comes from */}
    {step===0&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}>

      {/* Context */}
      <div className="kaus-cardx" style={{padding:"0.9rem 1.1rem",borderRadius:12,marginBottom:"0.85rem",
        background:dark?`${pal.warm}12`:`${pal.warm}08`,
        borderTop: `2px solid ${pal.warm}40`, borderRight: `2px solid ${pal.warm}40`, borderBottom: `2px solid ${pal.warm}40`,borderLeft:`5px solid ${pal.warm}`}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,
          color:pal.warmT,textTransform:"uppercase",letterSpacing:"0.08em",marginBottom:"0.3rem"}}>
          Fixed scenario
        </div>
        {/* This is the scenario every card on the tab refers back to, so it
            sits at the 1.15rem body floor. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,
          color:pal.ink,lineHeight:1.65}}>
          A basketball player makes{" "}
          <strong style={{color:pal.warmT}}>p = 70%</strong> of free throws.
          She shoots <strong style={{color:pal.warmT}}>n = 5</strong> times.
          What is P(exactly <strong style={{color:pal.warmT}}>k = 3</strong> successes)?
        </div>
      </div>

      {/* Card 1: build a sequence yourself */}
      <div style={{borderRadius:12,overflow:"hidden",marginBottom:"0.65rem",
        border:`2px solid ${pal.viol}45`}}>
        <div style={{padding:"0.7rem 1.05rem",
          background:dark?`${pal.viol}22`:`${pal.viol}10`,
          borderBottom:`1.5px solid ${pal.viol}25`,
          display:"flex",alignItems:"center",gap:"0.6rem"}}>
          <div style={{width:28,height:28,borderRadius:6,
            background:pal.violF,display:"flex",alignItems:"center",justifyContent:"center",
            fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700,color:"#fff",
            flexShrink:0}}>①</div>
          {/* The numeral lives in the badge only. In the badge AND at the
              front of the label, all three cards read "① ① Build any
              sequence". */}
          <div style={{fontFamily:"'DM Mono',monospace",fontWeight:700,
            color:pal.violT,fontSize:"1.12rem"}}>Build any sequence</div>
        </div>
        <div style={{padding:"0.9rem 1.05rem",background:dark?"#0a0806":"#fff"}}>
          {/* The teaching sentence starts on the mathematics. The
              instruction to tap a shot to flip hit or miss is a pill on
              the control, since the coloured squares and their hover lift
              already say it. */}
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
            lineHeight:1.8,marginBottom:"0.6rem"}}>
            Every shot is <strong style={{color:pal.violT}}>independent</strong>,
            so the probability of the exact sequence you build is just the product of each shot’s chance.
          </div>
          <div style={{marginBottom:"0.6rem"}}>
            <span style={{display:"inline-flex",alignItems:"center",gap:"0.45rem",
              fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
              letterSpacing:"0.08em",textTransform:"uppercase",color:pal.violT,
              background:dark?`${pal.viol}22`:`${pal.viol}12`,border:`1.5px solid ${pal.viol}`,
              borderRadius:20,padding:"0.32rem 0.85rem"}}>
              <motion.span animate={{scale:[1,1.25,1]}} transition={{duration:1.5,repeat:Infinity,ease:"easeInOut"}}
                style={{display:"inline-block"}}>✓</motion.span>
              Tap to flip
            </span>
          </div>
          {/* Tappable sequence */}
          <div style={{display:"flex",gap:"0.5rem",marginBottom:"0.75rem",flexWrap:"wrap"}}>
            {seq.map((hit,i)=>(
              <motion.button key={i} whileHover={{scale:1.08,y:-2}} whileTap={{scale:0.9}}
                onClick={()=>setSeq(s=>s.map((v,j)=>j===i?!v:v))}
                // FIVE TICKS AND CROSSES, AND NOT ONE OF THEM HAD A NAME.
                // A screen reader met five buttons called "✓" or "✗" with
                // nothing to say which shot they were or what pressing one
                // would do.
                aria-label={`Shot ${i+1}: ${hit?"a hit":"a miss"}. Tap to make it ${hit?"a miss":"a hit"}.`}
                style={{width:58,height:58,borderRadius:12,border:"none",cursor:"pointer",
                  background:hit?pal.sageF:pal.rustF,
                  display:"flex",alignItems:"center",justifyContent:"center",
                  fontFamily:"'DM Mono',monospace",fontSize:"1.7rem",fontWeight:700,color:"#fff",
                  boxShadow:hit?`0 3px 14px ${pal.sage}55`:`0 3px 14px ${pal.rust}55`}}>
                {hit?"✓":"✗"}
              </motion.button>
            ))}
          </div>
          {/* Live product */}
          <motion.div key={seq.join("")} initial={{opacity:0,y:4}} animate={{opacity:1,y:0}}
            style={{padding:"0.75rem 1rem",borderRadius:12,marginBottom:"0.65rem",
            background:dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.03)",
            border:`1.5px solid ${pal.viol}30`}}>
            {/* This product recomputes under the reader's finger as the
                sequence is tapped, which makes it a live value, so it is not
                the smallest thing in the card that exists to show it. */}
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",
              color:pal.ink,lineHeight:1.9}}>
              {seq.map((hit,i)=>(
                <span key={i}>
                  <span style={{color:TXT(hit?pal.sageT:pal.rustT, dark),fontWeight:700}}>{hit?"0.7":"0.3"}</span>
                  {i<seq.length-1?" × ":""}
                </span>
              ))}
              {" = "}
              {/* The exponents are real <sup> elements. As plain JSX
                  children next to the base this prints "p3×(1−p)2", so
                  the one place on the slide where the general form is
                  named renders as a pair of two digit numbers. The live
                  values keep matching the notation as the sequence is
                  tapped. */}
              <span style={{color:pal.violT,fontWeight:700}}>
                p<sup>{buildK}</sup>×(1−p)<sup>{5-buildK}</sup> = {buildSeqProb.toFixed(4)}
              </span>
            </div>
          </motion.div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
            color:pal.ink,lineHeight:1.75,fontStyle:"italic"}}>
            This sequence has {buildK} hit{buildK!==1?"s":""}. Rearrange the ✓s and ✗s however you like:
            every arrangement with exactly {buildK} hit{buildK!==1?"s":""} and {5-buildK} miss{5-buildK!==1?"es":""} shares this exact probability, because order never changes the product.
          </div>
        </div>
      </div>

      {/* A route: the way on names where it goes, one beat fills the
          screen, and nothing waits below the fold. */}
      <Path stack dark={dark} col={pal.viol} beats={[
        {node:<>
      {/* Card 2: count arrangements, driven by whichever k was built */}
      <div style={{borderRadius:12,overflow:"hidden",marginBottom:"0.65rem",
        border:`2px solid ${pal.sage}45`}}>
        <div style={{padding:"0.7rem 1.05rem",
          background:dark?`${pal.sage}22`:`${pal.sage}10`,
          borderBottom:`1.5px solid ${pal.sage}25`,
          display:"flex",alignItems:"center",gap:"0.6rem"}}>
          <div style={{width:28,height:28,borderRadius:6,
            background:pal.sageF,display:"flex",alignItems:"center",justifyContent:"center",
            fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700,color:"#fff",
            flexShrink:0}}>②</div>
          <div style={{fontFamily:"'DM Mono',monospace",fontWeight:700,
            color:pal.sageT,fontSize:"1.12rem"}}>How many arrangements exist?</div>
        </div>
        <div style={{padding:"0.9rem 1.05rem",background:dark?"#0a0806":"#fff"}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
            lineHeight:1.8,marginBottom:"0.75rem"}}>
            How many ways can {buildK} hit{buildK!==1?"s":""} appear in 5 shots?
            You need to <strong style={{color:pal.sageT}}>choose {buildK} position{buildK!==1?"s":""} out of 5</strong>, which is a combinatorics problem:
          </div>
          <motion.div key={buildK} initial={{opacity:0,y:3}} animate={{opacity:1,y:0}}
            style={{padding:"0.65rem 1rem",borderRadius:12,marginBottom:"0.7rem",
            background:dark?`${pal.sage}15`:`${pal.sage}09`,
            border:`1.5px solid ${pal.sage}40`,
            fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",fontWeight:700,color:pal.sageT}}>
            C(5,{buildK}) = {buildCount} way{buildCount!==1?"s":""}
          </motion.div>
          {/* Where that number comes from. Without it C(n,k) is a black box
              and the slide's own formula stops working the moment n leaves 5. */}
          {/* THE DERIVATION WAS AN 81-WORD PARAGRAPH, AND IT IS THREE MOVES.
              Counting, then correcting the count, then the division: a
              reader who loses the thread halfway through a wall of prose
              cannot see where to pick it back up. On the rail each move
              waits for the one before it. */}
          <div style={{marginBottom:"0.75rem"}}>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
              lineHeight:1.8,marginBottom:"0.3rem"}}>
              And there is no magic in that number. Count it yourself, with three hits
              in five shots:
            </div>
            <ExSteps dark={dark} accent={pal.sage} steps={[
              <>Pick the hit positions one at a time: 5 choices, then 4, then 3.
                That is <strong style={{color:pal.sageT}}>60</strong> ordered picks.</>,
              <>But order was never part of the question, and every set of three
                got counted in all <strong style={{color:pal.sageT}}>3! = 6</strong> orders
                it could have been picked in.</>,
              <>So 60 ÷ 6 = <strong style={{color:pal.sageT}}>10</strong>.</>,
            ]}/>
            {/* Written as a real fraction rather than with a slash: on a
                phone the one-line version broke after the numerator and
                left / k! stranded underneath, which reads as a separate
                thing instead of a denominator. */}
            <ExFormula dark={dark} accent={pal.sage}
              formula={<span style={{display:"inline-flex",flexDirection:"column",
                alignItems:"center",gap:"0.2rem",fontSize:"0.78em",lineHeight:1.25}}>
                <span>C(n,k) =</span>
                <span style={{display:"inline-flex",flexDirection:"column",
                  alignItems:"center",gap:"0.1rem"}}>
                  <span>n(n−1)···(n−k+1)</span>
                  <span style={{alignSelf:"stretch",height:2,borderRadius:2,
                    background:"currentColor",opacity:0.75}}/>
                  <span>k!</span>
                </span>
              </span>}
              caption={<>The same two steps, written once for any n and k. It is how
                C(10,7) = 120 arrives without anybody listing a thing.</>}/>
          </div>
          {!showArrangements&&<motion.button whileHover={{scale:1.03}} whileTap={{scale:0.96}}
            onClick={()=>setShowArrangements(true)}
            style={{width:"100%",padding:"0.55rem",borderRadius:9,border:`1.5px solid ${pal.sage}50`,
              background:"none",color:pal.sageT,cursor:"pointer",
              fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700}}>
            show all {buildCount} arrangement{buildCount!==1?"s":""} →
          </motion.button>}
          {showArrangements&&<div style={{display:"flex",flexWrap:"wrap",gap:"0.35rem"}}>
            {allCombos(5,buildK).map((combo,i)=>(
              <motion.div key={i} initial={{opacity:0,scale:0.8}} animate={{opacity:1,scale:1}}
                transition={{delay:i*0.02}}
                style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
                padding:"0.28rem 0.55rem",borderRadius:6,
                background:dark?`${pal.sage}18`:`${pal.sage}0d`,
                color:pal.sageT,letterSpacing:"0.08em",fontWeight:600}}>
                {Array.from({length:5},(_,j)=>combo.includes(j)?"✓":"✗").join("")}
              </motion.div>
            ))}
          </div>}
        </div>
      </div>

      {/* Third in the chain, inside the second: closed before this, both
          buttons stood open at binStep 0 and the second skipped the first. */}
        </>},
        {cue:"Put the two together", node:<>
      {/* Card 3: multiply into the formula, live from the built sequence */}
      <div style={{borderRadius:12,overflow:"hidden",marginBottom:"0.85rem",
        border:`2px solid ${pal.warm}55`}}>
        <div style={{padding:"0.7rem 1.05rem",
          background:dark?`${pal.warm}22`:`${pal.warm}10`,
          borderBottom:`1.5px solid ${pal.warm}30`,
          display:"flex",alignItems:"center",gap:"0.6rem"}}>
          <div style={{width:28,height:28,borderRadius:6,
            background:pal.warmF,display:"flex",alignItems:"center",justifyContent:"center",
            fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700,color:"#fff",
            flexShrink:0}}>③</div>
          <div style={{fontFamily:"'DM Mono',monospace",fontWeight:700,
            color:pal.warmT,fontSize:"1.12rem"}}>Multiply, and the formula appears</div>
        </div>
        <div style={{padding:"0.9rem 1.05rem",background:dark?"#0a0806":"#fff"}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
            lineHeight:1.8,marginBottom:"0.75rem"}}>
            Each of the {buildCount} arrangements has the same probability.
            Multiply the number of arrangements by the probability of each:
          </div>
          <motion.div key={buildK} initial={{opacity:0,y:3}} animate={{opacity:1,y:0}}
            style={{padding:"0.75rem 1rem",borderRadius:12,marginBottom:"0.75rem",
            background:dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.03)",
            border:`1.5px solid ${pal.warm}30`,
            fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",color:pal.ink,lineHeight:2}}>
            <span style={{color:pal.violT,fontWeight:700}}>{buildCount}</span>{" × "}
            <span style={{color:pal.sageT,fontWeight:700}}>0.7{buildK>0?sup(buildK):""}</span>{" × "}
            <span style={{color:pal.rustT,fontWeight:700}}>0.3{5-buildK>0?sup(5-buildK):""}</span>
            {" = "}
            <span style={{color:pal.warmT,fontWeight:700,fontSize:"1.4rem"}}>{(binom(buildK,5,0.7)*100).toFixed(1)}%</span>
          </motion.div>
          {/* The general formula */}
          <div style={{padding:"0.8rem 1rem",borderRadius:12,
            background:dark?`${pal.warm}14`:`${pal.warm}09`,
            border:`2px solid ${pal.warm}45`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,
              color:pal.warmT,textTransform:"uppercase",letterSpacing:"0.08em",marginBottom:"0.4rem"}}>
              General formula
            </div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",
              fontWeight:700,color:pal.warmT,marginBottom:"0.45rem",letterSpacing:"-0.01em"}}>
              P(X=k) = C(n,k) · pᵏ · (1−p)ⁿ⁻ᵏ
            </div>
            <div style={{display:"flex",flexDirection:"column",gap:"0.25rem"}}>
              {[
                {sym:"C(n,k)",col:pal.viol,  def:"counts all valid arrangements"},
                {sym:"pᵏ",    col:pal.sage,   def:"probability of k successes"},
                {sym:"(1−p)ⁿ⁻ᵏ",col:pal.rust,def:"probability of (n−k) failures"},
              ].map(({sym,col,def})=>(
                <div key={sym} style={{display:"flex",gap:"0.6rem",alignItems:"center",
                  padding:"0.25rem 0"}}>
                  <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
                    fontWeight:700,color:TXT(col, dark),minWidth:90,flexShrink:0}}>{sym}</span>
                  <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
                    color:pal.ink}}>→ {def}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

        </>},
      ]}/>
      <motion.button whileHover={{scale:1.03,y:-1}} whileTap={{scale:0.96}}
        onClick={()=>{setStep(1);setTimeout(()=>{if(tabContentRef.current)tabContentRef.current.scrollIntoView({behavior:"instant",block:"start"})},50)}}
        style={{width:"100%",padding:"0.7rem",borderRadius:12,border:"none",
          background:pal.warmF,color:"#fff",cursor:"pointer",
          fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700,
          boxShadow:`0 4px 16px ${pal.warm}50`}}>
        compute it yourself for any k →
      </motion.button>
    </motion.div>}

    {/* STEP 1: build P(X=k) for a chosen k */}
    {step===1&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
        lineHeight:1.8,marginBottom:"0.8rem"}}>
        Same scenario: <strong style={{color:pal.warmT}}>n=5 shots, p=0.7</strong>.
        Pick a k and the formula reassembles live, step by step.
      </div>

      {/* k selector */}
      <div style={{display:"flex",gap:"0.4rem",marginBottom:"0.9rem",flexWrap:"wrap",
        alignItems:"center"}}>
        <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
          color:pal.ink2,marginRight:"0.2rem",fontWeight:700}}>k =</span>
        {Array.from({length:n+1},(_,kk)=>{
          const on=k===kk
          return<motion.button key={kk} whileHover={{y:-3}} whileTap={{scale:0.9}}
            onClick={()=>setK(kk)}
            style={{width:48,height:48,borderRadius:12,cursor:"pointer",
              fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",fontWeight:700,
              background:on?pal.warmF:(dark?"rgba(255,255,255,0.07)":"rgba(0,0,0,0.05)"),
              color:TXT(on?"#fff":pal.warmT, dark),
              border:`2px solid ${on?pal.warm:pal.warm+"40"}`,
              boxShadow:on?`0 4px 14px ${pal.warm}55`:"none",
              transition:"all 0.15s"}}>
            {kk}
          </motion.button>
        })}
      </div>

      <AnimatePresence mode="wait">
      <motion.div key={k} initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
        exit={{opacity:0,y:-6}} transition={{duration:0.18}}>

        {/* Card 1: what does p^k mean? */}
        <div style={{borderRadius:12,overflow:"hidden",marginBottom:"0.55rem",
          border:`2px solid ${pal.sage}45`}}>
          <div style={{padding:"0.6rem 1rem",
            background:dark?`${pal.sage}20`:`${pal.sage}0d`,
            borderBottom:`1px solid ${pal.sage}25`,
            display:"flex",justifyContent:"space-between",alignItems:"center"}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
              fontWeight:700,color:pal.sageT,textTransform:"uppercase",letterSpacing:"0.07em"}}>
              Probability of {k} hits: p{sup(k)}
            </div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",
              fontWeight:700,color:pal.sageT}}>
              {Math.pow(p,k).toFixed(4)}
            </div>
          </div>
          <div style={{padding:"0.85rem 1rem",background:dark?"#0a0806":"#fff"}}>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
              lineHeight:1.85,marginBottom:k>0?"0.6rem":"0"}}>
              Each shot is independent: whether the previous one went in doesn’t affect the next.
              So the probability of {k} consecutive hits is just{" "}
              <strong style={{color:pal.sageT,fontFamily:"'DM Mono',monospace"}}>p multiplied by itself {k} times</strong>:
            </div>
            {k>0&&<div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
              color:pal.ink,lineHeight:2,
              padding:"0.5rem 0.8rem",borderRadius:9,
              background:dark?`${pal.sage}12`:`${pal.sage}08`}}>
              {Array.from({length:k},(_,i)=>(
                <span key={i}>
                  <span style={{color:pal.sageT,fontWeight:700}}>0.7</span>
                  {i<k-1?" × ":""}
                </span>
              ))}
              {" = "}
              <span style={{color:pal.sageT,fontWeight:700}}>{Math.pow(p,k).toFixed(4)}</span>
            </div>}
            {k===0&&<div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
              color:pal.ink2,fontStyle:"italic"}}>
              p⁰ = 1. Zero hits means there are no hit probabilities to multiply, so the product is 1 by convention.
            </div>}
          </div>
        </div>

        {/* Card 2: what does (1-p)^(n-k) mean? */}
        <div style={{borderRadius:12,overflow:"hidden",marginBottom:"0.55rem",
          border:`2px solid ${pal.rust}45`}}>
          <div style={{padding:"0.6rem 1rem",
            background:dark?`${pal.rust}2e`:`${pal.rust}14`,
            borderBottom:`1px solid ${pal.rust}33`,
            display:"flex",justifyContent:"space-between",alignItems:"center"}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
              fontWeight:700,color:pal.rustT,textTransform:"uppercase",letterSpacing:"0.07em"}}>
              Probability of {n-k} misses: (1−p){sup(n-k)}
            </div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",
              fontWeight:700,color:pal.rustT}}>
              {Math.pow(1-p,n-k).toFixed(4)}
            </div>
          </div>
          <div style={{padding:"0.85rem 1rem",background:dark?"#0a0806":"#fff"}}>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
              lineHeight:1.85,marginBottom:n-k>0?"0.6rem":"0"}}>
              The remaining {n-k} shots must all miss. Each miss has probability{" "}
              <strong style={{color:pal.rustT,fontFamily:"'DM Mono',monospace"}}>1 − p = {(1-p).toFixed(1)}</strong>.
              Again independent, so multiply {n-k} times:
            </div>
            {n-k>0&&<div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
              color:pal.ink,lineHeight:2,
              padding:"0.5rem 0.8rem",borderRadius:9,
              background:dark?`${pal.rust}1a`:`${pal.rust}0f`}}>
              {Array.from({length:n-k},(_,i)=>(
                <span key={i}>
                  <span style={{color:pal.rustT,fontWeight:700}}>{(1-p).toFixed(1)}</span>
                  {i<n-k-1?" × ":""}
                </span>
              ))}
              {" = "}
              <span style={{color:pal.rustT,fontWeight:700}}>{Math.pow(1-p,n-k).toFixed(4)}</span>
            </div>}
            {n-k===0&&<div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
              color:pal.ink2,fontStyle:"italic"}}>
              (1−p)⁰ = 1. Zero misses means no miss probabilities to multiply, so the product is 1.
            </div>}
          </div>
        </div>

        {/* Card 3: what does C(n,k) mean? */}
        <div style={{borderRadius:12,overflow:"hidden",marginBottom:"0.55rem",
          border:`2px solid ${pal.viol}45`}}>
          <div style={{padding:"0.6rem 1rem",
            background:dark?`${pal.viol}20`:`${pal.viol}0d`,
            borderBottom:`1px solid ${pal.viol}25`,
            display:"flex",justifyContent:"space-between",alignItems:"center"}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
              fontWeight:700,color:pal.violT,textTransform:"uppercase",letterSpacing:"0.07em"}}>
              Number of arrangements: C({n},{k})
            </div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",
              fontWeight:700,color:pal.violT}}>
              {C(n,k)}
            </div>
          </div>
          <div style={{padding:"0.85rem 1rem",background:dark?"#0a0806":"#fff"}}>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
              lineHeight:1.85,marginBottom:"0.6rem"}}>
              Any sequence with exactly {k} hits and {n-k} misses has the same probability,
              <strong style={{color:pal.violT}}>{" "}p{sup(k)} × (1−p){sup(n-k)}</strong>.
              But there are <strong style={{color:pal.violT}}>C({n},{k}) = {C(n,k)}</strong> different ways to arrange {k} hits among {n} shots.
              Each one counts separately.
            </div>
            {combos&&k>0&&k<n&&<div style={{display:"flex",flexWrap:"wrap",gap:"0.3rem"}}>
              {combos.map((combo,i)=>(
                <div key={i} style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",
                  padding:"0.22rem 0.5rem",borderRadius:6,
                  background:dark?`${pal.viol}18`:`${pal.viol}0d`,
                  color:pal.violT,letterSpacing:"0.06em",fontWeight:600}}>
                  {Array.from({length:n},(_,j)=>combo.includes(j)?"✓":"✗").join("")}
                </div>
              ))}
            </div>}
            {k===0&&<div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
              color:pal.ink,fontStyle:"italic"}}>
              C(5,0) = 1. There is only one way to have zero hits: miss every shot.
            </div>}
            {k===n&&<div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
              color:pal.ink,fontStyle:"italic"}}>
              C(5,5) = 1. There is only one way to hit every shot: make them all.
            </div>}
          </div>
        </div>

        {/* Final result: multiply all three. Inside cardStep>=1, because
            outside it the whole assembled answer stood above an unpressed
            button offering to take the formula apart. */}
        <div className="kaus-cardx" style={{padding:"1rem 1.1rem",borderRadius:12,marginBottom:"0.85rem",
          background:dark?`${pal.warm}15`:`${pal.warm}09`,
          border:`2px solid ${pal.warm}55`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700,
            color:pal.warmT,textTransform:"uppercase",letterSpacing:"0.08em",marginBottom:"0.5rem"}}>
            Put it together
          </div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
            color:pal.ink,marginBottom:"0.5rem",lineHeight:2}}>
            <span style={{color:pal.violT,fontWeight:700}}>C({n},{k})={C(n,k)}</span>
            {" × "}
            <span style={{color:pal.sageT,fontWeight:700}}>p{sup(k)}={Math.pow(p,k).toFixed(4)}</span>
            {" × "}
            <span style={{color:pal.rustT,fontWeight:700}}>(1−p){sup(n-k)}={Math.pow(1-p,n-k).toFixed(4)}</span>
          </div>
          <motion.div key={k} initial={{scale:1.1,opacity:0}} animate={{scale:1,opacity:1}}
            style={{fontFamily:"'DM Mono',monospace",fontSize:"2rem",
              fontWeight:700,color:pal.warmT,lineHeight:1,marginBottom:"0.3rem"}}>
            P(X={k}) = {(totalProb*100).toFixed(2)}%
          </motion.div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
            lineHeight:1.7,fontStyle:"italic"}}>
            {totalProb>0.3
              ?"Near the peak. This is roughly what the thing is trying to do when you leave it alone."
              :totalProb>0.1
              ?"Not the favourite, but nothing surprising about it either. You would see this one often enough."
              :"Out in the tail. Still perfectly possible, just not something to plan an afternoon around."}
          </div>
        </div>
      </motion.div>
      </AnimatePresence>

      <motion.button whileHover={{scale:1.03,y:-1}} whileTap={{scale:0.96}}
        onClick={()=>{setStep(2);setRuns([]);setTimeout(()=>{if(tabContentRef.current)tabContentRef.current.scrollIntoView({behavior:"instant",block:"start"})},50)}}
        style={{width:"100%",padding:"0.65rem",borderRadius:12,border:"none",
          background:pal.warmF,color:"#fff",cursor:"pointer",
          fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,
          boxShadow:`0 4px 16px ${pal.warm}50`}}>
        {/* The button label names the action rather than promising an
            outcome. */}
        Run the experiment →
      </motion.button>
    </motion.div>}

    {/* STEP 2: empirical against theoretical */}
    {step===2&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}>

      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
        lineHeight:1.8,marginBottom:"0.85rem"}}>
        {/* The lead line says what the run IS. The histogram and the
            dashed outline carry the rest, so nothing here narrates the
            order in which to press the buttons underneath it. */}
        Each run: shoot 5 times at p=0.7, count the hits.
      </div>

      {/* Last experiment: the actual shots */}
      <div style={{borderRadius:12,overflow:"hidden",marginBottom:"0.7rem",
        border:`2px solid ${pal.warm}45`}}>
        <div style={{padding:"0.6rem 1rem",
          background:dark?`${pal.warm}15`:`${pal.warm}09`,
          borderBottom:`1px solid ${pal.warm}25`,
          display:"flex",justifyContent:"space-between",alignItems:"center"}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
            fontWeight:700,color:pal.warmT}}>
            {runs.length===0?"press 'run once' to shoot":"last experiment"}
          </div>
          {runs.length>0&&<div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",
            color:pal.ink2}}>{runs.length} total runs</div>}
        </div>
        <div className="kaus-cardx" style={{padding:"1rem 1.1rem",background:dark?"#0a0806":"#fff",
          minHeight:80,display:"flex",flexDirection:"column",
          alignItems:"center",justifyContent:"center"}}>
          {runs.length===0&&<div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
            color:pal.ink2,fontStyle:"italic"}}>
            Nothing yet. Each run is 5 independent shots at p=0.7
          </div>}
          {runs.length>0&&<>
            {/* The 5 shots of the last run */}
            <div style={{display:"flex",gap:"0.6rem",marginBottom:"0.75rem"}}>
              {lastShots.map((hit,i)=>(
                <motion.div key={i}
                  initial={{scale:0,opacity:0}}
                  animate={{scale:1,opacity:1}}
                  transition={{delay:i*0.08,type:"spring",stiffness:200,damping:14}}
                  style={{width:48,height:48,borderRadius:12,
                    background:hit?pal.sageF:pal.rustF,
                    display:"flex",alignItems:"center",justifyContent:"center",
                    fontFamily:"'DM Mono',monospace",fontSize:"1.4rem",
                    fontWeight:700,color:"#fff",
                    boxShadow:hit?`0 3px 12px ${pal.sage}55`:`0 3px 12px ${pal.rust}55`}}>
                  {hit?"✓":"✗"}
                </motion.div>
              ))}
            </div>
            {/* ONE NOWRAP LINE RAN 20px OFF A 286px ROW. The two halves of
                the readout are a block each now, so the prediction drops
                under the count instead of past the frame. */}
            <motion.div key={runs[runs.length-1]}
              initial={{scale:1.3,opacity:0}} animate={{scale:1,opacity:1}}
              style={{fontFamily:"'DM Mono',monospace",
                fontSize:"clamp(1.05rem,4vw,1.3rem)",
                fontWeight:700,color:pal.warmT}}>
              <span style={{display:"block"}}>
                k = {runs[runs.length-1]} hit{runs[runs.length-1]!==1?"s":""}
              </span>
              <span style={{display:"block",color:pal.ink2,
                fontSize:"clamp(0.95rem,3.6vw,1.1rem)"}}>
                P(X={runs[runs.length-1]}) = {(binom(runs[runs.length-1],n,p)*100).toFixed(1)}% predicted
              </span>
            </motion.div>
          </>}
        </div>
      </div>

      {/* Distribution: bars plus formula overlay */}
      {runs.length>=3&&<motion.div initial={{opacity:0}} animate={{opacity:1}}
        style={{borderRadius:12,overflow:"hidden",marginBottom:"0.7rem",
          border:`1.5px solid ${pal.bdr}`}}>
        <div style={{padding:"0.6rem 1rem",
          background:dark?"rgba(255,255,255,0.03)":"rgba(0,0,0,0.02)",
          borderBottom:`1px solid ${pal.bdr}`,
          display:"flex",justifyContent:"space-between",alignItems:"center",
          flexWrap:"wrap",gap:"0.3rem 0.7rem"}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
            fontWeight:700,color:pal.ink2}}>
            frequency after {runs.length} runs
          </div>
          {/* The legend and the caption shared one nowrap row and ran 6px
              past the frame at 360. */}
          <div style={{display:"flex",gap:"0.7rem",flexWrap:"wrap"}}>
            <div style={{display:"flex",alignItems:"center",gap:"0.35rem"}}>
              <div style={{width:14,height:10,borderRadius:2,background:pal.warmF,opacity:0.85}}/>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",color:"#fff"}}>observed</span>
            </div>
            <div style={{display:"flex",alignItems:"center",gap:"0.35rem"}}>
              <div style={{width:14,height:10,border:`1.5px dashed ${pal.warm}60`,borderRadius:2}}/>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",color:pal.ink2}}>formula</span>
            </div>
          </div>
        </div>
        <div style={{padding:"1rem 1rem 0.6rem",background:dark?"#0a0806":"#fff"}}>
          <div style={{display:"flex",gap:"0.4rem",alignItems:"flex-end",height:110,
            marginBottom:"0.4rem"}}>
            {Array.from({length:n+1},(_,kk)=>{
              const obs=freq[kk]
              const obsH=runs.length>0?Math.max((obs/maxFreq)*90,obs>0?4:0):0
              const theoH=Math.max((binom(kk,n,p)/maxTheo)*90,2)
              return<div key={kk} style={{flex:1,display:"flex",
                flexDirection:"column",alignItems:"center",gap:0,position:"relative",
                justifyContent:"flex-end"}}>
                <div style={{position:"absolute",bottom:0,width:"100%",
                  height:theoH,borderRadius:"3px 3px 0 0",
                  border:`1.5px dashed ${pal.warm}55`,
                  background:"transparent",boxSizing:"border-box"}}/>
                <motion.div
                  animate={{height:obsH}}
                  transition={{type:"spring",stiffness:100,damping:18}}
                  style={{width:"85%",borderRadius:"3px 3px 0 0",
                    background:pal.warm,opacity:0.85,position:"relative",zIndex:1}}/>
              </div>
            })}
          </div>
          <div style={{display:"flex",gap:"0.4rem"}}>
            {Array.from({length:n+1},(_,kk)=>(
              <div key={kk} style={{flex:1,textAlign:"center",
                fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
                fontWeight:700,color:pal.warmT}}>{kk}</div>
            ))}
          </div>
          <div style={{textAlign:"center",fontFamily:"'DM Mono',monospace",
            fontSize:"0.93rem",color:pal.ink2,marginTop:"0.2rem"}}>k (number of hits)</div>
        </div>
        {/* Insight */}
        <div style={{padding:"0.65rem 1rem",
          background:dark?`${pal.warm}10`:`${pal.warm}07`,
          borderTop:`1px solid ${pal.warm}20`,
          fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.7}}>
          {runs.length<20&&"Still noisy: a few runs aren’t enough. Each experiment is random, but the pattern emerges from many."}
          {runs.length>=20&&runs.length<100&&"A shape is forming. The bars are approaching the dashed outline, which is the formula’s prediction."}
          {runs.length>=100&&<><strong style={{color:pal.sageT}}>The formula wins.</strong>{" "}The observed frequencies have converged to P(X=k) = C(n,k)·pᵏ·(1−p)ⁿ⁻ᵏ. Run a million and the bars would be very close, though a small gap always survives: the law makes it shrink, it never makes it vanish.</>}
        </div>
      </motion.div>}

      {/* Buttons */}
      <div style={{display:"flex",gap:"0.45rem",flexWrap:"wrap"}}>
        <motion.button whileHover={{scale:1.06,y:-2}} whileTap={{scale:0.93}}
          onClick={()=>{
            const shots=Array.from({length:n},()=>Math.random()<p)
            setLastShots(shots)
            setRuns(r=>[...r,shots.filter(Boolean).length])
          }}
          style={{padding:"0.65rem 1.2rem",borderRadius:12,border:"none",
            cursor:"pointer",background:pal.warmF,color:"#fff",
            fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700,
            boxShadow:`0 3px 14px ${pal.warm}50`}}>
          run once
        </motion.button>
        {[10,100,500].map(amt=>(
          <motion.button key={amt} whileHover={{scale:1.04,y:-1}} whileTap={{scale:0.95}}
            onClick={()=>runMany(amt)} disabled={running}
            style={{padding:"0.65rem 0.9rem",borderRadius:12,
              cursor:running?"default":"pointer",
              background:running?`${pal.warm}40`:dark?`${pal.warm}22`:`${pal.warm}14`,
              color:TXT(running?`${pal.warmT}80`:pal.warmT, dark),
              fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700,
              border:`1.5px solid ${pal.warm}40`}}>
            ×{amt}
          </motion.button>
        ))}
        {runs.length>0&&<motion.button whileTap={{scale:0.95}}
          onClick={()=>{
            if(timerRef.current){clearInterval(timerRef.current);timerRef.current=null}
            setRuns([]); setLastShots([]); setRunning(false)
          }}
          style={{padding:"0.65rem 0.9rem",borderRadius:12,
            border:`1.5px solid ${pal.bdr}`,background:"none",
            cursor:"pointer",fontFamily:"'DM Mono',monospace",
            fontSize:"0.93rem",color:pal.ink2,marginLeft:"auto"}}>
          ↺ reset
        </motion.button>}
      </div>
    </motion.div>}

    {/* E[X] = np is derived here rather than appearing only in the
        closing summary line and the badge beside it, where it hangs off
        the words "the derivation takes two steps" and those steps are
        never shown. A formula that appears only in a summary has not been
        taught. The derivation is one line, because the expected value
        slide before this one establishes that expectation adds whether or
        not the pieces are related. That is the payoff: a result that is
        normally an ugly sum over k comes out of nothing but "each flip
        contributes p on average". The derivation and the question that
        follows it are a slide of their own now: this one ends with the
        distribution built and run. */}
    <Next dark={dark} onClick={next} label="What it costs you on average →"/>
  </>
}

function PROB_S6B({next, dark}) {
  const pal=P(dark)
  const pi=useCoachCompanion({dark, wrongThreshold:1})
  const[ans,setAns]=useState(null)
  const ok=ans
  const n=5, p=0.7
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  return <>
    <SlideIntro dark={dark} beats={[
      {mood:"idle",eyebrow:"Coach Pi",
       text:"Seventy free throws at eighty percent. You already know the answer, and the formula is only here to agree with you."},
    ]}/>
    <CoachTakeover {...pi.takeoverProps}/>
    <div className="kaus-cardx" style={{borderRadius:16,padding:"1.1rem 1.2rem",marginBottom:"0.9rem",
      border:`2px solid ${pal.viol}`,background:dark?`${pal.viol}14`:`${pal.viol}09`}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
        letterSpacing:"0.09em",textTransform:"uppercase",color:pal.violT,marginBottom:"0.3rem"}}>
        How many successes should you expect?
      </div>
      <div style={{textAlign:"center",marginBottom:"0.7rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.75rem,7.2vw,2.3rem)",fontWeight:800,
          color:pal.violT,letterSpacing:"-0.02em",lineHeight:1.2}}>
          E[X] = n · p
        </div>
        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.6,marginTop:"0.3rem",fontWeight:600}}>
          70 free throws at 80% is 56 baskets, and you did not need the formula above
          at all.
        </div>
      </div>
      <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75,marginBottom:"0.8rem"}}>
        The whole derivation: score each flip 1 or 0. One flip is worth p on average. The total
        is n of those, and <b style={{color:pal.violT,fontWeight:800}}>expectation adds</b>, so
        it is p added n times. No sum over k, no binomial coefficients.
      </div>
      <div style={{display:"flex",flexWrap:"wrap",alignItems:"center",gap:"0.5rem",
        justifyContent:"center"}}>
        {["one flip: E = p","n flips: E = p + p + … + p","so E[X] = np"].map((t,i)=>(
          <span key={i} style={{display:"flex",alignItems:"center",gap:"0.5rem"}}>
            {i>0&&<span style={{color:pal.ink2,fontSize:"1.3rem"}}>→</span>}
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:700,
              color:TXT(i===2?pal.viol:pal.ink, dark),padding:"0.35rem 0.7rem",borderRadius:9,
              background:pal.card,border:`1.5px solid ${i===2?pal.viol:pal.bdr}`}}>{t}</span>
          </span>
        ))}
      </div>
      <div style={{marginTop:"0.8rem",fontSize:"1.3rem",color:pal.ink,lineHeight:1.7}}>
        Worth noticing what was NOT required: the flips did not have to be
        independent for this. Independence is what the formula above needs. The
        average never needed it.
      </div>
    </div>

    {/* The prompt gives the setup and the question at different weights, and
        the hint says where the count comes from rather than restating the
        formula with an instruction attached. */}
    {/* Flavour `listen`: the reader assembled C(n,k)·pᵏ(1−p)ⁿ⁻ᵏ by hand
        three cards ago, and this asks only whether the counting half of that
        assembly actually stuck. */}
    {/* The coachTip names the shape of the trap, not its content. Saying
        that the exponent has to cover every flip and that the two tails
        carry a probability of their own is exactly what separates the
        tempting wrong answer from the right one, so the question is over
        before the options are read, and it points at the exponent while
        the prompt asks about the coefficient. */}
    <MCQ dark={dark} topic="Why the coefficient is there" flavour="listen"
      coachTip="All five tosses have to be accounted for, not just the three that went your way. Then every order they could have come in."
      q={<>
        <div className="kaus-nowrap-wide"
          style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.1rem,5.3vw,2rem)",fontWeight:800,
          color:pal.ink,lineHeight:1.25,marginBottom:"0.45rem",textAlign:"center"}}>
          <span style={{color:pal.warmT}}>exactly 3</span> heads in{" "}
          <span style={{color:pal.violT}}>5</span> fair flips
        </div>
        <div style={{fontSize:"1.3rem",fontWeight:700,color:pal.ink,lineHeight:1.5,textAlign:"center"}}>
          What is the probability, and how many of the 32 equally likely
          five-flip sequences does it <b style={{color:pal.warmT}}>pay out</b> on?
        </div>
      </>}
      options={[
        // Option balance, and a giveaway. All three options are the bare
        // computation and the same shape. An option that both confesses its
        // error and prints C(5,3)=10 hands over exactly what the prompt asks
        // the reader to account for.
        "31.25%, from 10 × 1/32",
        "12.5%, from (1/2)³",
        "50%, since three of five is more than half",
      ]}
      wrongNotes={[
        null,
        "That prices ONE sequence of three heads and stops. There are ten different orders in which three heads can land, and each is worth that same amount.",
        "More than half is a statement about the count, not about the probability, and the five flips land in 32 ways rather than two.",
      ]}
      correct={0}
      explanation={<>
        <ExSteps dark={dark} accent={pal.warm} steps={[
          <>Any one specific sequence, say HHHTT, has probability <strong>(1/2)⁵ = 1/32</strong>.</>,
          <>But the question did not ask for that sequence, it asked for any three heads, and <strong>C(5,3) = 10</strong> sequences qualify.</>,
          <>So P = <strong>10/32 = 31.25%</strong>. The tempting <strong>12.5%</strong> is <strong>(1/2)³ = 1/8</strong>, which prices three chosen flips and forgets the other two entirely.</>,
        ]}/>
      </>}
      takeaway={<>Price one sequence, then count how many sequences would have pleased you as much. Multiply.</>}
      hint="Price one specific run first, say heads heads heads tails tails. Then ask how many other orders of three heads and two tails would have made you just as happy."
      onAnswer={v=>{if(v){pi.clearWrong();setAns(true)}else{pi.bumpWrong("Drop the 10 and you have priced one named run, HHHTT and nothing else. The question pays out on ten different runs.")}}}
    />

    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div className="kaus-cardx" style={{padding:"1rem 1.1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.11)",
        border:`1.5px solid ${pal.sage}`}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:800,
          color:pal.ink,lineHeight:1.4,marginBottom:"0.35rem"}}>
          Two halves, and each one is something you already had.
        </div>
        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75}}>
          <b style={{color:pal.sageT,fontWeight:800}}>C(n,k)</b> is pure counting, the
          combination from a different chapter entirely.{" "}
          <b style={{color:pal.sageT,fontWeight:800}}>pᵏ(1−p)ⁿ⁻ᵏ</b> is the
          multiplication rule for independent events. The binomial distribution is not
          a new idea at all: it is counting and multiplying, stapled together.
        </div>
      </div>
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label="P(X=k)=C(n,k)pᵏ(1−p)ⁿ⁻ᵏ · one sequence × how many qualify · E[X]=np from linearity alone"/>
    </motion.div>}
    <Next dark={dark} onClick={next} label="One curve, everywhere →"/>
  </>
}

function PROB_S7({next,dark}){
  const pal=P(dark)
  const[zone,setZone]=useState(1)   // 1=68%, 2=95%, 3=99.7%
  const[ans,setAns]=useState(null)
  const ok=ans
  // The three <defs> below take their ids from useId. SVG ids are
  // document-global, and this app keeps every visited slide mounted (see the
  // `visited` note in the module component) while other modules render their
  // own curves alongside, so a hardcoded name such as "glow" lets a second
  // element anywhere in the document silently repaint this one.
  const uid=useId()
  const ID_SHADE=`shade-${uid}`,ID_GLOW=`glow-${uid}`,ID_CURVE=`curve-${uid}`
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",9000)},[])

  // SVG bell curve: normal pdf, discretized
  const W=320,H=140,PAD=20
  function pdf(x){return Math.exp(-0.5*x*x)/Math.sqrt(2*Math.PI)}
  const xs=Array.from({length:200},(_,i)=>-4+i*8/199)
  const maxPdf=pdf(0)
  function xToSvg(x){return PAD+(x+4)/(8)*(W-2*PAD)}
  function yToSvg(y){return H-PAD-y/maxPdf*(H-2*PAD)*0.88}

  // Build path
  const linePath=xs.map((x,i)=>`${i===0?"M":"L"}${xToSvg(x).toFixed(1)},${yToSvg(pdf(x)).toFixed(1)}`).join(" ")

  // Shaded region for zone
  const zoneX=zone===1?1:zone===2?2:3
  const shadedXs=xs.filter(x=>Math.abs(x)<=zoneX)
  const shadedPath=shadedXs.length>0
    ?`M${xToSvg(shadedXs[0]).toFixed(1)},${yToSvg(0).toFixed(1)} `+
      shadedXs.map(x=>`L${xToSvg(x).toFixed(1)},${yToSvg(pdf(x)).toFixed(1)}`).join(" ")+
      ` L${xToSvg(shadedXs[shadedXs.length-1]).toFixed(1)},${yToSvg(0).toFixed(1)} Z`
    :""

  const ZONES=[
    {n:1,label:"μ ± 1σ",pct:"68%",col:pal.warm,
     explain:"About 2 in 3 values fall within one standard deviation of the mean. These three numbers are not three facts: they are one area under one bell, measured at three widths. The z-score has already divided out μ and σ, so every normal curve there has ever been is this curve."},
    {n:2,label:"μ ± 2σ",pct:"95%",col:pal.sage,
     explain:"19 out of 20 values fall within two standard deviations."},
    {n:3,label:"μ ± 3σ",pct:"99.7%",col:pal.viol,
     explain:"Almost everything: only 0.3% of values fall outside three standard deviations."},
  ]
  const currentZone=ZONES[zone-1]


  // Pi watched this question in silence before. A miss now brings a real
  // hand on the first attempt, because a second blind guess teaches nothing.
  const pi = useCoachCompanion({ dark, wrongThreshold: 1 })

  return<>
    <CoachTakeover {...pi.takeoverProps}/>
    <SlideIntro dark={dark} beats={[
      {mood:"thinking",eyebrow:"Coach Pi",
       // The three chips this listed were cut from the body of the slide,
       // for being an assertion where numbers belonged, and survived up here.
       // What is left of them was also the headline word for word. The only
       // original thing in the line was the last sentence, so that is what
       // the beat now is.
       text:"Nobody arranged this. That is the part worth being bothered by."},
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}}>
      <div className="kaus-eyebrow" style={{display:"flex",alignItems:"center",gap:"0.55rem",marginBottom:"1.3rem"}}>
        <div style={{width:"20px",height:"3px",borderRadius:"2px",background:pal.warm,flexShrink:0}}/>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,
          color:pal.warmT,textTransform:"uppercase",letterSpacing:"0.1em"}}>
          Normal Distribution
        </div>
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.82rem",fontWeight:800,letterSpacing:"-0.015em",
        color:pal.ink,lineHeight:1.2,marginBottom:"0.75rem"}}>
        One curve keeps turning up.<br/>
        <span style={{color:pal.warmT}}>In places that have nothing to do with each other.</span>
      </div>
      {/* THE THREAD: opens from what the last slide left behind. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.24rem,4vw,1.34rem)",
        fontWeight:500,color:pal.ink,lineHeight:1.6,
        marginTop:"0.75rem",marginBottom:"1rem",
        padding:"0.85rem 1rem",borderRadius:14,
        borderLeft:`5px solid ${pal.sand}`,
        background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>
        Draw the binomial for ten flips and you get a lump in the middle with thin tails. Draw
        it for a hundred and the lump is smoother. Keep going and it stops being about flips
        at all: <b style={{color:pal.sandT,fontWeight:800}}>the same shape arrives whatever you are adding up</b>.
      </div>
      {/* The Central Limit Theorem statement is its own card, word for word,
          rather than buried mid-paragraph, since loosening it would make it
          false. */}
      {/* THREE CHIPS AND AN ASSERTION USED TO DO THIS JOB: 📏 heights,
          📝 exam scores, 🔬 measurement errors, then "Three things with
          nothing in common, one identical shape. Nobody arranged that." The
      {/* THREE PARAGRAPHS RAN HERE, and the middle one did its counting in
          words, the one thing that should never be prose when the counts
          can be printed. Simone, on openings made of text: "è noiosissimo e
          la cosa peggiore che puoi fare." The asymmetry is three numbers to
          compare at a glance now, and the words are cut to what numbers
          cannot say. */}
      <p style={{fontSize:"1.3rem",lineHeight:1.68,color:pal.ink,margin:"0 0 0.85rem"}}>
        Take human height. Nobody decides it: it is <b style={{color:pal.sandT,fontWeight:800}}>the sum of a great many small pushes with nothing to do with each other</b>: hundreds of genes each nudging up or down, how well
        someone ate as a child, which illnesses they had. Say ten such pushes, each one up or
        down, and count the ways each outcome can happen.
      </p>
      <div style={{display:"flex",flexDirection:"column",gap:"0.5rem",margin:"0 0 0.85rem"}}>
        {[
          {ways:"1 way",    out:"all ten push up",    col:pal.warm, note:"very tall, and exactly one way to get there"},
          {ways:"10 ways",  out:"nine up, one down",  col:pal.sand, note:"already ten times easier to land on"},
          {ways:"252 ways", out:"five up, five down", col:pal.sage, note:"the middle, reachable 252 different ways"},
        ].map(({ways,out,col,note},i)=>(
          <motion.div key={i} initial={{opacity:0,x:-8}} animate={{opacity:1,x:0}}
            transition={{delay:0.2+i*0.12}}
            style={{display:"grid",gridTemplateColumns:"auto 1fr",columnGap:"0.8rem",
              rowGap:"0.1rem",alignItems:"baseline",borderLeft:`4px solid ${col}`,
              paddingLeft:"0.85rem"}}>
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",fontWeight:800,
              color:TXT(col, dark),whiteSpace:"nowrap"}}>{ways}</span>
            <span style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.5}}>{out}</span>
            <span/>
            <span style={{fontSize:"1.12rem",color:pal.ink2,lineHeight:1.5}}>{note}</span>
          </motion.div>
        ))}
      </div>
      {/* THE BELL ITSELF, drawn from the counts just listed, before the
          sentence that calls it a bell. */}
      <BellFromCounts dark={dark}/>
      <p className="kaus-prose" style={{fontSize:"1.3rem",lineHeight:1.68,color:pal.ink,
        margin:"0 0 0.6rem"}}>
        That is the bell, and nothing about height produced it.{" "}
        <strong style={{color:pal.warmT}}>Adding produced it.</strong>
      </p>
      <ExBeats dark={dark} accent={pal.warm} beats={[
        {k:"Why the middle is crowded", read:<>An extreme needs almost every push to go the same
          way, which is rare; the middle takes any mixture at all.</>},
        {k:"So the curve keeps turning up", read:<>In exam scores and in measurement error alike.
          Both are totals of many small, unrelated nudges, which is exactly what the theorem
          below says.</>},
      ]}/>
      <div style={{height:"0.7rem"}}/>
    </motion.div>

    {/* A route: the way on names where it goes, one beat fills the
        screen, and nothing waits below the fold. */}
    <Path stack dark={dark} col={pal.sage} beats={[
      {node:<>
    {/* The two parameters, defined clearly before the curve */}
    {/* Two definitions at half a phone each run six and seven lines of
        two words. One column there. */}
    <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(196px, 100%), 1fr))",gap:"0.55rem",
      marginBottom:"0.9rem"}}>
      {[
        {sym:"μ",name:"Mean",col:pal.warm,
         def:"The centre of the distribution. Where the peak sits. The expected value of X."},
        {sym:"σ",name:"Standard deviation",col:pal.sage,
         def:"The spread. How far values typically stray from μ. Small σ: narrow bell. Large σ: wide bell."},
      ].map(({sym,name,col,def})=>(
        <div key={sym} style={{borderRadius:12,overflow:"hidden",
          border:`2px solid ${col}45`}}>
          <div style={{padding:"0.65rem 0.85rem",
            background:dark?`${col}20`:`${col}0d`,
            borderBottom:`1px solid ${col}25`,
            display:"flex",alignItems:"center",gap:"0.6rem"}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"2rem",
              fontWeight:700,color:TXT(col, dark),lineHeight:1,minWidth:32}}>{sym}</div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
              fontWeight:700,color:TXT(col, dark),textTransform:"uppercase",
              letterSpacing:"0.07em"}}>{name}</div>
          </div>
          <div style={{padding:"0.7rem 0.85rem",background:dark?"#0a0806":"#fff",
            fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
            color:pal.ink,lineHeight:1.75}}>
            {def}
          </div>
        </div>
      ))}
    </div>

    {/* The notation */}
    <div style={{padding:"0.75rem 1rem",borderRadius:12,marginBottom:"0.9rem",
      background:dark?"rgba(255,255,255,0.03)":"rgba(0,0,0,0.02)",
      border:`1px solid ${pal.bdr}`}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,
        color:pal.ink2,textTransform:"uppercase",letterSpacing:"0.08em",marginBottom:"0.35rem"}}>
        Notation
      </div>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"clamp(1.75rem,7.2vw,2.3rem)",
        fontWeight:800,color:pal.warmT,marginBottom:"0.35rem"}}>
        X ~ N(μ, σ²)
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.7}}>
        Read as: <i>X follows a normal distribution with mean μ and variance σ²</i>.
        Every bell curve is the same shape, just shifted by μ and scaled by σ.
      </div>
    </div>

      </>},
      {cue:"Now the curve, and the rule you read off it", node:<>
    {/* The curve, with its interactive zone selector. It used to sit OUTSIDE
        the normStep >= 2 fragment, which was empty, so the button naming it
        pointed at something the reader was already looking at. */}
    <div style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",
      border:`2px solid ${currentZone.col}50`,
      boxShadow:dark?`0 8px 28px ${currentZone.col}22`:`0 5px 18px ${currentZone.col}14`}}>

      {/* Zone selector */}
      <div style={{padding:"0.7rem 1rem",
        background:dark?`${currentZone.col}14`:`${currentZone.col}09`,
        borderBottom:`1.5px solid ${currentZone.col}25`}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,
          color:pal.ink2,textTransform:"uppercase",letterSpacing:"0.07em",marginBottom:"0.45rem"}}>
          The 68-95-99.7 rule
        </div>
        <div style={{display:"flex",gap:"0.4rem"}}>
          {ZONES.map(({n,label,pct,col})=>{
            const on=zone===n
            return<motion.button key={n} whileTap={{scale:0.95}}
              onClick={()=>setZone(n)}
              style={{flex:1,padding:"0.5rem 0.3rem",borderRadius:9,
                cursor:"pointer",textAlign:"center",
                background:on?whiteOn(col):(dark?"rgba(255,255,255,0.06)":"rgba(0,0,0,0.05)"),
                border:`1.5px solid ${on?col:pal.bdr}`,
                boxShadow:on?`0 2px 10px ${col}50`:"none",transition:"all 0.15s"}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",
                fontWeight:700,color:TXT(on?"#fff":col, dark),lineHeight:1}}>{pct}</div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",
                color:on?"#fff":TXT(pal.ink2, dark),marginTop:"0.15rem"}}>{label}</div>
            </motion.button>
          })}
        </div>
      </div>

      <div style={{padding:"0.9rem 1rem",background:dark?"#0e0804":"#fdfaf7"}}>
        {/* SVG bell curve */}
        {/* The three buttons above and the card below both print the
            percentage, so the label does not lead with it. What the drawing
            alone carries is how much of the bell the shading actually
            swallows, and that the next band out adds far less than the one
            before it: that shrinking is the whole reason the three numbers
            are 68, 95 and 99.7 rather than 33, 66 and 99. */}
        <svg role="img" aria-label={`A bell curve on an axis marked from minus 3 sigma to plus 3 sigma, with mu at the centre. The stretch from ${zoneX===1?"minus 1 sigma to plus 1 sigma":zoneX===2?"minus 2 sigma to plus 2 sigma":"minus 3 sigma to plus 3 sigma"} is shaded under the curve, ${
            zoneX===1?"covering the tall middle of the bell and leaving a visible tail on each side"
            :zoneX===2?"covering the middle and most of both shoulders, leaving only thin tails"
            :"covering very nearly the whole bell, with the tails too thin to see"}. ${currentZone.pct} is written inside the shaded part.`}
          viewBox={`0 0 ${W} ${H}`} style={{width:"100%",height:"auto",
          display:"block",marginBottom:"0.65rem",borderRadius:12,overflow:"visible"}}>
          <defs>
            {/* Gradient for shaded region */}
            <linearGradient id={ID_SHADE} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={currentZone.col} stopOpacity={0.45}/>
              <stop offset="100%" stopColor={currentZone.col} stopOpacity={0.08}/>
            </linearGradient>
            {/* Glow filter for curve */}
            <filter id={ID_GLOW} x="-20%" y="-20%" width="140%" height="140%">
              <feGaussianBlur stdDeviation="2.5" result="blur"/>
              <feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge>
            </filter>
            {/* Gradient for curve stroke */}
            <linearGradient id={ID_CURVE} x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor={currentZone.col} stopOpacity={0.4}/>
              <stop offset="50%" stopColor={currentZone.col} stopOpacity={1}/>
              <stop offset="100%" stopColor={currentZone.col} stopOpacity={0.4}/>
            </linearGradient>
          </defs>

          {/* Subtle horizontal grid lines */}
          {[0.25,0.5,0.75].map(frac=>{
            const y=yToSvg(maxPdf*frac)
            return<line key={frac} x1={PAD} y1={y} x2={W-PAD} y2={y}
              stroke={dark?"rgba(255,255,255,0.06)":"rgba(0,0,0,0.05)"}
              strokeWidth={1}/>
          })}

          {/* Baseline */}
          <line x1={PAD} y1={yToSvg(0)} x2={W-PAD} y2={yToSvg(0)}
            stroke={dark?"rgba(255,255,255,0.15)":"rgba(0,0,0,0.12)"} strokeWidth={1}/>

          {/* Shaded region: gradient fill */}
          <AnimatePresence>
          <motion.path key={`shade-${zone}`}
            d={shadedPath}
            fill={`url(#${ID_SHADE})`}
            initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}}
            transition={{duration:0.35}}/>
          </AnimatePresence>

          {/* Soft shadow behind curve */}
          <path d={linePath} fill="none"
            stroke={currentZone.col} strokeOpacity={0.15}
            strokeWidth={8} strokeLinejoin="round" strokeLinecap="round"/>

          {/* Main curve: coloured and glowing */}
          <path d={linePath} fill="none"
            stroke={`url(#${ID_CURVE})`}
            strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round"
            filter={`url(#${ID_GLOW})`}/>

          {/* Zone boundary lines: vertical dashes */}
          <AnimatePresence>
          {[-zoneX,zoneX].map(z=>(
            <motion.line key={`${zone}-${z}`}
              x1={xToSvg(z)} y1={yToSvg(pdf(z))-4}
              x2={xToSvg(z)} y2={yToSvg(0)}
              stroke={currentZone.col} strokeWidth={2}
              strokeDasharray="5,4" strokeLinecap="round"
              initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}}
              transition={{duration:0.25}}/>
          ))}
          </AnimatePresence>

          {/* σ axis labels */}
          {[-3,-2,-1,0,1,2,3].map(z=>{
            const isCenter=z===0
            const isZoneBound=Math.abs(z)===zoneX
            return<g key={z}>
              <line x1={xToSvg(z)} y1={yToSvg(0)} x2={xToSvg(z)} y2={yToSvg(0)+5}
                stroke={isZoneBound?currentZone.col:dark?"rgba(255,255,255,0.25)":"rgba(0,0,0,0.18)"}
                strokeWidth={isZoneBound?2:1}/>
              {/* SVG axis labels have a 12px floor, and these are not
                  bare numbers: they are the σ marks the whole 68-95-99.7
                  reading is taken off, so they sit at the 13px
                  meaningful-label size. */}
              <text x={xToSvg(z)} y={yToSvg(0)+15}
                textAnchor="middle" fontSize={isCenter?15:13}
                fontWeight={isCenter||isZoneBound?700:400}
                fill={isCenter||isZoneBound?TXT(currentZone.col, dark):axisLabel(dark)}>
                {z===0?"μ":z>0?`+${z}σ`:`${z}σ`}
              </text>
            </g>
          })}

          {/* Percentage label inside shaded area */}
          <motion.text key={`pct-${zone}`}
            x={xToSvg(0)} y={yToSvg(maxPdf*0.42)}
            textAnchor="middle" fontSize={18} fontWeight={700}
            fill={currentZone.col} fillOpacity={0.9}
            initial={{opacity:0,scale:0.8}} animate={{opacity:1,scale:1}}
            transition={{duration:0.3}}>
            {currentZone.pct}
          </motion.text>
        </svg>

        {/* Result */}
        <AnimatePresence mode="wait">
        <motion.div key={zone} initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
          exit={{opacity:0,y:-6}} transition={{duration:0.2}}
          style={{padding:"0.75rem 0.9rem",borderRadius:12,
            background:dark?`${currentZone.col}15`:`${currentZone.col}0a`,
            border:`2px solid ${currentZone.col}40`}}>
          <div style={{display:"flex",alignItems:"baseline",gap:"0.75rem",
            marginBottom:"0.3rem",flexWrap:"wrap"}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"clamp(1.75rem,7.2vw,2.3rem)",
              fontWeight:700,color:TXT(currentZone.col, dark),lineHeight:1}}>
              {currentZone.pct}
            </div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",
              fontWeight:700,color:pal.ink2}}>
              of all values fall within {currentZone.label}
            </div>
          </div>
          {/* This sentence says what the shaded band MEANS in people, so it
              sits at the body floor. */}
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
            color:pal.ink,lineHeight:1.75}}>
            {currentZone.explain}
          </div>
        </motion.div>
        </AnimatePresence>
      </div>
    </div>

    {/* Standard normal */}
    <div style={{padding:"0.85rem 1rem",borderRadius:12,marginBottom:"0.9rem",
      background:dark?"rgba(255,255,255,0.03)":"rgba(0,0,0,0.02)",
      border:`1px solid ${pal.bdr}`}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700,
        color:pal.ink2,textTransform:"uppercase",letterSpacing:"0.07em",marginBottom:"0.4rem"}}>
        The standard normal: N(0, 1)
      </div>
      {/* The z-score is what the question below requires, so it is the
          hero of its own card, with the line saying what it is FOR: it
          collapses infinitely many bell curves into the single one worth
          knowing. As one clause inside an eight line paragraph at 1.1rem
          it disappears. */}
      <div style={{textAlign:"center",marginBottom:"0.55rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.75rem,7.2vw,2.3rem)",fontWeight:800,
          color:pal.warmT,letterSpacing:"-0.02em",lineHeight:1.2}}>
          z = (X − μ) / σ
        </div>
        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.6,marginTop:"0.3rem",fontWeight:600}}>
          how many standard deviations X sits from the mean
        </div>
      </div>
      <ExBeats dark={dark} accent={pal.warm} beats={[
        {k:"The one curve", read:<>When μ=0 and σ=1, the result is the{" "}
          <strong style={{color:pal.warmT}}>standard normal distribution</strong>, and the z-score
          converts any normal into it.</>},
        {k:"So there is one table", read:<>Strip out μ and σ, and every bell curve in the world is
          the same curve, which is why there is only ever{" "}
          <b style={{color:pal.warmT,fontWeight:800}}>one set of percentages</b> to learn.</>},
        {k:"And the reading never changes", read:<>A z-score of +2 means the value is 2σ above
          average, whether it is an IQ, a height or a manufacturing tolerance.</>},
      ]}/>
    </div>
      </>},
    // THE THEOREM USED TO COME BEFORE THE CURVE, which is the wrong way
    // round twice over. Four hundred and seventy words, the Central Limit
    // Theorem, its finite-variance exception, the Pascal counting argument
    // and the heavy-tail warning, all read before the reader had seen a
    // bell curve or touched a single band on one. The curve and the
    // 68-95-99.7 rule come first, because that is the thing that can be
    // played with; the theorem that says WHY this one curve keeps turning
    // up now answers a question the reader already has.
      {cue:"Now why it is this curve, every time", node:<>
      {/* The most consequential theorem in the module gets hero
          treatment, the line saying what it BUYS, and the case that
          breaks a naive reading: the CLT is not a law of nature that
          makes everything bell shaped, and believing that it is has cost
          people real money. As a 1.15rem paragraph inside a small card it
          reads smaller than the σ and μ definitions below it. The
          statement itself is kept word for word, because a reworded limit
          theorem is very easy to make false. */}
      <div className="kaus-cardx" style={{borderRadius:12,padding:"1.05rem 1.15rem",marginBottom:"0.85rem",
        border:`2px solid ${pal.warm}`,background:dark?`${pal.warm}12`:`${pal.warm}08`}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
          letterSpacing:"0.08em",textTransform:"uppercase",color:pal.warmT,marginBottom:"0.35rem"}}>
          The Central Limit Theorem
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",fontWeight:800,
          color:pal.ink,lineHeight:1.35,marginBottom:"0.5rem"}}>
          Add up enough small independent things and you get a{" "}
          <span style={{color:pal.warmT}}>bell curve</span>, whatever they were.
        </div>
        {/* THE THEOREM, ITS ONE EXCEPTION AND ITS CONSEQUENCE WERE ONE
            74-WORD BLOCK, so the word that carries the whole exception,
            almost, sat mid-paragraph where it reads as a hedge rather than
            as the condition it is. The statement keeps its wording, the
            condition gets the rail it deserves, and the reason the bell is
            everywhere lands on its own line. */}
        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.8}}>
          When you add together many independent random variables, almost regardless of what
          distribution each one has, <strong style={{color:pal.sageT}}>the result tends towards a
          normal distribution</strong>.
        </div>
        <ExNote dark={dark} accent={pal.warm} label="That word almost">
          Each one does need a finite spread. A distribution with tails heavy enough to
          have no variance never settles into a bell, however many of them you add.
        </ExNote>
        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.8,margin:"0.85rem 0 0.8rem"}}>
          Nature, meanwhile, is full of quantities that are sums of many small
          effects. That is why the bell curve keeps turning up in
          places nobody put it.
        </div>
        {/* Where the bell comes from, in the one case this chapter works
            out by hand. Counting is the mechanism: the middle of a Pascal
            row towers over the ends because there are vastly more ways to
            be middling than to be extreme. That argument is honest and it
            is also not the theorem, so the boundary is stated rather than
            blurred. The sentence no longer credits the reader with having
            built the row, because the builder that draws it is elsewhere
            and a reader who tapped nothing there never touched it. */}
        {/* THE COUNT IS THE ARGUMENT, SO THE COUNT GOES ON THE SCREEN. This
            was 126 words in which the three numbers that settle it, one way,
            n ways, astronomically many, were a clause between two other
            clauses. Three rows and the reader has already believed it before
            the sentence underneath explains why. */}
        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.7,marginBottom:"0.6rem"}}>
          The bell is not mysterious. It is counting: in n coin flips the number of ways to land
          on k heads is C(n,k), the Pascal row the binomial is built on.
        </div>
        <div style={{display:"flex",flexDirection:"column",gap:"0.4rem",marginBottom:"0.7rem"}}>
          {[["all heads","one way",1],["all but one","n ways",2],["roughly half","astronomically many",3]]
            .map(([what,howmany,w])=>(
            <div key={what} style={{borderRadius:12,padding:"0.5rem 0.8rem",minWidth:0,
              border:`1.5px solid ${pal.warm}33`,
              background:dark?"rgba(255,255,255,0.03)":"rgba(255,255,255,0.55)"}}>
              {/* The two labels share a wrapping row and the bar takes the
                  full width underneath. Side by side with the bar between
                  them, "astronomically many" could not shrink and pushed the
                  card 10px past the screen at 390. */}
              <div style={{display:"flex",justifyContent:"space-between",alignItems:"baseline",
                gap:"0.6rem",flexWrap:"wrap",minWidth:0}}>
                <span style={{fontSize:"1.12rem",color:pal.ink,minWidth:0}}>{what}</span>
                <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",minWidth:0,
                  fontWeight:700,color:pal.warmT}}>{howmany}</span>
              </div>
              <span aria-hidden="true" style={{display:"block",height:8,borderRadius:2,
                marginTop:"0.35rem",
                background:`linear-gradient(90deg, ${pal.warm}, ${pal.warm}44)`,
                transform:`scaleX(${w/3})`,transformOrigin:"left"}}/>
            </div>
          ))}
        </div>
        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75,marginBottom:"0.8rem"}}>
          The row towers in the middle because{" "}
          <strong style={{color:pal.warmT}}>there are enormously more ways to be middling than to
          be extreme</strong>. Add more flips and it gets more lopsided still, as long as you
          measure the right thing: the raw count spreads out as n grows, and it is the{" "}
          <strong style={{color:pal.warmT}}>proportion</strong> of heads that tightens around a
          half. Sums land in the middle because the middle has more room.
        </div>
        <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.72,marginBottom:"0.8rem"}}>
          What that argument does <i>not</i> reach is the words <i>whatever they were</i>. That the
          same curve shows up no matter what you are adding, dice or incomes or measurement
          errors, is the real theorem, and proving it needs machinery this chapter does not
          build. Worth knowing which half you have been shown.
        </div>
        <div style={{borderRadius:12,padding:"0.75rem 0.9rem",marginBottom:"0.6rem",
          background:pal.card,border:`1.5px solid ${pal.sage}`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
            letterSpacing:"0.06em",textTransform:"uppercase",color:pal.sageT,marginBottom:"0.25rem"}}>
            What it buys you
          </div>
          {/* At the body floor, like every line that carries an idea. */}
          <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.65}}>
            You almost never know the real distribution of anything. The CLT says you do not
            have to: add up enough small independent things and{" "}
            <b style={{color:pal.sageT,fontWeight:800}}>this one curve</b> describes the total.
            Every poll’s margin of error is cashing in on that.
          </div>
        </div>
        {/* The case that breaks the naive reading. */}
        <div style={{borderRadius:12,padding:"0.75rem 0.9rem",
          background:pal.card,border:`1.5px dashed ${pal.viol}`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
            letterSpacing:"0.06em",textTransform:"uppercase",color:pal.violT,marginBottom:"0.25rem"}}>
            And where it does not apply
          </div>
          {/* This card carries the three conditions the CLT needs, so it sits
              at the body floor and must not read as fine print. */}
          <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.65}}>
            The three conditions are load-bearing.{" "}
            <b style={{color:pal.violT,fontWeight:800}}>Independent</b>: in a crash everything
            falls together, so no bell.{" "}
            <b style={{color:pal.violT,fontWeight:800}}>Added</b>: returns multiply, and a
            product is not normal.{" "}
            <b style={{color:pal.violT,fontWeight:800}}>Small</b>: one giant contribution and
            the tail never thins. Assuming a bell anyway is how people lose money.
          </div>
        </div>
      </div>
      </>},
    ]}/>

    {/* NO WAY OFF THIS SLIDE. The chapter only ever moves forward through
        each slide's own `next`, and this one never called it: there is no
        question here to hang a Continue on, so the route's last beat ended
        the page and the reader was left on the normal distribution with
        Previous as the only control. The close is ungated, the same as the
        chapter's opening page, because nothing here is a check that could
        gate it. The label names what is coming rather than counting to it. */}
    <Next dark={dark} onClick={next} label="Now the paradoxes →"/>
  </>
}

// -- S8 sub-games: each concept earned by playing, not by reading a reveal --

function MontyHallGame({dark,col}){
  const pal=P(dark)
  const[carDoor,setCarDoor]=useState(()=>Math.floor(Math.random()*3))
  const[pick,setPick]=useState(null)
  const[opened,setOpened]=useState(null)
  const[choice,setChoice]=useState(null)
  const[stats,setStats]=useState({stay:{w:0,t:0},switch:{w:0,t:0}})
  const[autoRunning,setAutoRunning]=useState(false)
  const timerRef=useRef(null)
  useEffect(()=>{return()=>{if(timerRef.current)clearInterval(timerRef.current)}},[])

  function pickDoor(i){
    if(pick!==null)return
    const opts=[0,1,2].filter(d=>d!==i&&d!==carDoor)
    setPick(i)
    setOpened(opts[Math.floor(Math.random()*opts.length)])
  }
  function decide(strategy){
    if(choice)return
    const finalDoor=strategy==="stay"?pick:[0,1,2].find(d=>d!==pick&&d!==opened)
    const win=finalDoor===carDoor
    setStats(s=>({...s,[strategy]:{w:s[strategy].w+(win?1:0),t:s[strategy].t+1}}))
    setChoice(strategy)
  }
  function playAgain(){
    setCarDoor(Math.floor(Math.random()*3))
    setPick(null);setOpened(null);setChoice(null)
  }
  function autoSim(strategy,total){
    if(autoRunning)return
    setAutoRunning(true)
    let added=0
    timerRef.current=setInterval(()=>{
      const batch=Math.min(50,total-added)
      let w=0
      for(let i=0;i<batch;i++){
        const car=Math.floor(Math.random()*3)
        const p=Math.floor(Math.random()*3)
        const opts=[0,1,2].filter(d=>d!==p&&d!==car)
        const op=opts[Math.floor(Math.random()*opts.length)]
        const finalDoor=strategy==="stay"?p:[0,1,2].find(d=>d!==p&&d!==op)
        if(finalDoor===car)w++
      }
      setStats(s=>({...s,[strategy]:{w:s[strategy].w+w,t:s[strategy].t+batch}}))
      added+=batch
      if(added>=total){clearInterval(timerRef.current);timerRef.current=null;setAutoRunning(false)}
    },40)
  }

  const finalDoor=choice?(choice==="stay"?pick:[0,1,2].find(d=>d!==pick&&d!==opened)):null
  const win=choice?finalDoor===carDoor:null
  const stayPct=stats.stay.t>0?(stats.stay.w/stats.stay.t*100):null
  const switchPct=stats.switch.t>0?(stats.switch.w/stats.switch.t*100):null

  return<div>
    <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.8,marginBottom:"0.8rem"}}>
      Three doors, one car, two goats. You pick a door; the host, who knows where the car is, always opens a
      different door with a goat behind it. <strong style={{color:pal.warmT}}>Then you decide: stay, or switch?</strong>
    </div>

    <div style={{display:"flex",gap:"0.6rem",marginBottom:"0.85rem"}}>
      {[0,1,2].map(i=>{
        const isPick=pick===i
        const isOpened=opened===i
        const isFinal=choice&&finalDoor===i
        const revealCar=choice&&i===carDoor
        const clickable=pick===null
        let icon="🚪"
        if(isOpened&&!choice)icon="🐐"
        if(choice)icon=revealCar?"🚗":"🐐"
        const doorCol=isFinal?(win?pal.sage:pal.rust):isPick?pal.warm:isOpened?pal.rust:pal.bdr
        // One colour was doing two jobs. As a BORDER, bdr is right for a door
        // that has no state yet: the door is there and says nothing. As the
        // door's NAME it measured 1.34:1, and "Door 2" is the only thing on the
        // card that says which door is which. So the name takes the ink while
        // the door is neutral and picks up the hue once the door has a state.
        const doorInk=doorCol===pal.bdr?pal.ink:doorCol
        // THE DOOR IS THE WHOLE INTERACTION OF THIS SLIDE, and it was a
        // div: the tap gesture gave it a tab stop, and a reader who landed
        // on it was told nothing about what it was and had no key that
        // opened it. It is a button while it can be pressed, and plain
        // content once the choice is made, which is also what the cursor
        // and the hover already say.
        return<motion.div key={i}
          whileHover={clickable?{scale:1.05,y:-3}:{}}
          whileTap={clickable?{scale:0.95}:{}}
          role={clickable?"button":undefined}
          tabIndex={clickable?0:undefined}
          aria-label={clickable?`Pick door ${i+1}`:undefined}
          onKeyDown={clickable?(e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();e.stopPropagation();pickDoor(i)}}):undefined}
          onClick={()=>clickable&&pickDoor(i)}
          style={{flex:1,padding:"1rem 0.5rem",borderRadius:12,
            border:`2.5px solid ${doorCol}${isFinal?"":"70"}`,
            background:isFinal?(win?(dark?`${pal.sage}20`:`${pal.sage}10`):(dark?`${pal.rust}26`:`${pal.rust}14`))
              :isPick?(dark?`${pal.warm}18`:`${pal.warm}0d`)
              :isOpened?(dark?`${pal.rust}1a`:`${pal.rust}0d`)
              :(dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.03)"),
            cursor:clickable?"pointer":"default",
            display:"flex",flexDirection:"column",alignItems:"center",gap:"0.35rem",
            transition:"all 0.2s"}}>
          <span style={{fontSize:"2rem",lineHeight:1}}>{icon}</span>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:800,color:TXT(doorInk, dark)}}>Door {i+1}</div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,
            color:TXT(doorInk, dark),textTransform:"uppercase",letterSpacing:"0.05em",minHeight:"1em"}}>
            {isPick&&!choice?"your pick":isOpened&&!choice?"opened":isFinal?"final choice":""}
          </div>
        </motion.div>
      })}
    </div>

    {pick!==null&&!choice&&<motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
      style={{display:"flex",gap:"0.5rem",marginBottom:"0.85rem"}}>
      <motion.button whileHover={{scale:1.03,y:-1}} whileTap={{scale:0.96}} onClick={()=>decide("stay")}
        style={{flex:1,padding:"0.75rem",borderRadius:12,border:`2px solid ${pal.warm}`,
          background:"none",color:pal.warmT,cursor:"pointer",
          fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700}}>
        Stay: Door {pick+1}
      </motion.button>
      <motion.button whileHover={{scale:1.03,y:-1}} whileTap={{scale:0.96}} onClick={()=>decide("switch")}
        style={{flex:1,padding:"0.75rem",borderRadius:12,border:"none",
          background:pal.sageF,color:"#fff",cursor:"pointer",
          fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,
          boxShadow:`0 4px 14px ${pal.sage}50`}}>
        Switch: Door {[0,1,2].find(d=>d!==pick&&d!==opened)+1}
      </motion.button>
    </motion.div>}

    {choice&&<motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
      style={{padding:"0.8rem 1rem",borderRadius:12,marginBottom:"0.85rem",
        background:win?(dark?"rgba(45,90,78,0.15)":"rgba(45,90,78,0.11)"):(dark?`${pal.rust}26`:`${pal.rust}14`),
        border:`2px solid ${win?pal.sage:pal.rust}`}}>
      {/* The strategy leads and the outcome follows it, which is the
          pairing the record below is built out of. The verdict line is
          also the only place that records which strategy was played, and
          an exclamation mark with an emoji inside the sentence is
          cheerleading. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:700,
        color:TXT(win?pal.sageT:pal.rustT, dark),marginBottom:"0.3rem"}}>
        You chose to {choice}, and you {win?"won":"lost"}.
      </div>
      {/* This line reveals where the car was, which is the result of the
          round, so it is not the smallest text in the verdict box. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.6,marginBottom:"0.7rem"}}>
        The car was behind Door {carDoor+1}. One round proves nothing, so play again or run the simulation below.
      </div>
      <motion.button whileHover={{scale:1.03}} whileTap={{scale:0.96}} onClick={playAgain}
        style={{padding:"0.6rem 1.2rem",borderRadius:12,border:"none",background:whiteOn(col),color:"#fff",
          cursor:"pointer",fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700}}>
        play again →
      </motion.button>
    </motion.div>}

    <div style={{padding:"0.85rem 1rem",borderRadius:12,marginBottom:"0.4rem",
      background:dark?"rgba(255,255,255,0.03)":"rgba(0,0,0,0.02)",border:`1px solid ${pal.bdr}`}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,
        color:pal.ink2,textTransform:"uppercase",letterSpacing:"0.06em",marginBottom:"0.55rem"}}>
        running record: stay vs switch
      </div>
      {[
        {label:"Stay",pct:stayPct,t:stats.stay.t,w:stats.stay.w,theo:33.3,c:pal.warm},
        {label:"Switch",pct:switchPct,t:stats.switch.t,w:stats.switch.w,theo:66.7,c:pal.sage},
      ].map(({label,pct,t,w,theo,c})=>(
        <div key={label} style={{marginBottom:"0.5rem"}}>
          {/* THE THEORY COLUMN USED TO PRINT FROM FRAME ZERO, beside two
              empty bars, on the one simulation in the chapter whose whole
              value is that the reader does not believe 2/3 until they
              see it. It arrives once a batch has run.

              AND THE ROW WITH NOTHING IN IT WAS THREE PLACEHOLDERS. With no
              plays the left read "Stay (0/0)", a score of nothing out of
              nothing, and the right put a lone middot where the percentage
              goes directly in front of the middot already leading "call it
              first", so the row arrived as "Stay (0/0) · · call it first" and
              the doubled separator read as a value that had failed to load.
              It was also long enough to wrap "Switch" away from its own
              count. Until a side has been played the row is its name and
              the one instruction, both unbreakable; the count, the
              percentage and the theory column appear together with the
              first result. */}
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"baseline",
            gap:"0.6rem",fontFamily:"'DM Mono',monospace",
            fontSize:"1.12rem",color:pal.ink2,marginBottom:"0.25rem"}}>
            <span style={{color:TXT(c, dark),fontWeight:800,whiteSpace:"nowrap"}}>{t>0?`${label} (${w}/${t})`:label}</span>
            {t>0
              ? <span style={{fontWeight:700,color:TXT(c, dark)}}>{pct.toFixed(1)}% <span style={{color:TXT(pal.ink2, dark),fontWeight:400}}>· theory {theo}%</span></span>
              : <span className="kaus-nowrap-wide" style={{fontWeight:400,color:TXT(pal.ink2, dark)}}>call it first</span>}
          </div>
          <div style={{height:8,borderRadius:2,background:dark?"rgba(255,255,255,0.08)":"rgba(0,0,0,0.07)",overflow:"hidden"}}>
            <motion.div animate={{width:`${pct??0}%`}} transition={{type:"spring",stiffness:60,damping:16}}
              style={{height:"100%",background:c,borderRadius:2}}/>
          </div>
        </div>
      ))}
      <div style={{display:"flex",gap:"0.5rem",marginTop:"0.6rem"}}>
        <motion.button whileHover={{scale:1.03}} whileTap={{scale:0.95}} onClick={()=>autoSim("stay",500)} disabled={autoRunning}
          style={{flex:1,padding:"0.5rem",borderRadius:9,border:`1.5px solid ${pal.warm}50`,
            background:"none",color:pal.warmT,cursor:autoRunning?"default":"pointer",
            fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700,opacity:autoRunning?0.5:1}}>
          simulate 500 stays
        </motion.button>
        <motion.button whileHover={{scale:1.03}} whileTap={{scale:0.95}} onClick={()=>autoSim("switch",500)} disabled={autoRunning}
          style={{flex:1,padding:"0.5rem",borderRadius:9,border:`1.5px solid ${pal.sage}50`,
            background:"none",color:pal.sageT,cursor:autoRunning?"default":"pointer",
            fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700,opacity:autoRunning?0.5:1}}>
          simulate 500 switches
        </motion.button>
      </div>
    </div>

    {/* A side nobody has played is not a side that lost. This line used to
        print 0% for it, so running 500 stays and no switches produced
        "switching won 0%", which is both false and the opposite of what the
        slide is trying to show. A side with no games is now named as
        untried, and the sentence asks for the games that would settle it. */}
    {stats.stay.t+stats.switch.t>=40&&<div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
      color:pal.ink,lineHeight:1.7,fontStyle:"italic",borderLeft:`3px solid ${col}50`,paddingLeft:"0.7rem",marginTop:"0.7rem"}}>
      {stayPct!==null&&switchPct!==null
        ? <>Across {stats.stay.t+stats.switch.t} plays, staying won {stayPct.toFixed(0)}% of the
           time and switching won {switchPct.toFixed(0)}%.</>
        : stayPct!==null
        ? <>Across {stats.stay.t} stays, staying won {stayPct.toFixed(0)}% of the time. Switching
           has not been tried yet, and it is the half that decides this.</>
        : <>Across {stats.switch.t} switches, switching won {switchPct.toFixed(0)}% of the time.
           Staying has not been tried yet, and the comparison needs both.</>}
      {" "}The host can never open your door or the car’s,
      and that forced move is what quietly hands the switcher a 2-in-3 shot.
    </div>}
  </div>
}

function BirthdayParadoxGame({dark,col}){
  const pal=P(dark)
  const[n,setN]=useState(23)
  const[trials,setTrials]=useState(0)
  const[matches,setMatches]=useState(0)
  const[lastDraw,setLastDraw]=useState(null)
  const[autoRunning,setAutoRunning]=useState(false)
  const timerRef=useRef(null)
  useEffect(()=>{return()=>{if(timerRef.current)clearInterval(timerRef.current)}},[])
  // Stopping the running batch is part of changing the room. A batch left
  // alive keeps drawing rooms of the OLD size from its closure, so the
  // observed bar fills with results for one room size while the label and the
  // theory line beside it name another.
  useEffect(()=>{
    if(timerRef.current){clearInterval(timerRef.current);timerRef.current=null}
    setAutoRunning(false)
    setTrials(0);setMatches(0);setLastDraw(null)
  },[n])

  const MONTH_DAYS=[31,28,31,30,31,30,31,31,30,31,30,31]
  const MONTH_NAMES=["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"]
  function dayToDate(d){let m=0,r=d;while(r>=MONTH_DAYS[m]){r-=MONTH_DAYS[m];m++};return `${MONTH_NAMES[m]} ${r+1}`}

  function theoretical(nn){
    let noMatch=1
    for(let i=0;i<nn;i++) noMatch*=(365-i)/365
    return 1-noMatch
  }
  const theo=theoretical(n)

  function drawRoom(){
    const days=Array.from({length:n},()=>Math.floor(Math.random()*365))
    const seen={}
    let i1=-1,i2=-1
    for(let i=0;i<days.length;i++){
      if(seen[days[i]]!==undefined){i1=seen[days[i]];i2=i;break}
      seen[days[i]]=i
    }
    setLastDraw({days,hasMatch:i2!==-1,i1,i2})
    setTrials(t=>t+1)
    if(i2!==-1)setMatches(m=>m+1)
  }
  function simMany(total){
    if(autoRunning)return
    setAutoRunning(true)
    let added=0
    timerRef.current=setInterval(()=>{
      const batch=Math.min(50,total-added)
      let m=0
      for(let i=0;i<batch;i++){
        const seen=new Set()
        let matched=false
        for(let j=0;j<n;j++){
          const d=Math.floor(Math.random()*365)
          if(seen.has(d)){matched=true;break}
          seen.add(d)
        }
        if(matched)m++
      }
      setTrials(t=>t+batch)
      setMatches(mm=>mm+m)
      added+=batch
      if(added>=total){clearInterval(timerRef.current);timerRef.current=null;setAutoRunning(false)}
    },30)
  }
  function reset(){setTrials(0);setMatches(0);setLastDraw(null)}

  const empPct=trials>0?(matches/trials*100):null

  return<div>
    <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.8,marginBottom:"0.8rem"}}>
      {/* The lead line states what the two figures beside the room mean,
          which is what makes filling it worth doing, rather than naming
          which control to move first. */}
      A room of {n} people, birthdays drawn at random. The figure beside the room size is
      what the formula predicts, and the bar below is what actually happens.
    </div>

    <div style={{marginBottom:"0.7rem"}}>
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"baseline",marginBottom:"0.4rem"}}>
        <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700,color:pal.ink2,
          textTransform:"uppercase",letterSpacing:"0.06em"}}>people in the room: {n}</span>
        <motion.span key={n} initial={{scale:1.25}} animate={{scale:1}}
          transition={{type:"spring",stiffness:420,damping:17}}
          style={{display:"inline-block",fontFamily:"'DM Mono',monospace",fontSize:"1.7rem",fontWeight:800,color:TXT(col, dark)}}>
          {(theo*100).toFixed(1)}% theoretical
        </motion.span>
      </div>
      <RangeSlider value={n} min={2} max={80} step={1} onChange={setN} color={col} dark={dark}
        ariaLabel="people in the room" valueText={`${n} people`}/>
      {/* Where the theoretical figure comes from. It was computed in a
          function the reader never sees, on the one slide whose whole point
          is that the number is not the one anybody guesses. */}
      <div style={{marginTop:"0.5rem",fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
        color:pal.ink,lineHeight:1.7}}>
        Count the misses, as on slide two. Each new person has to miss everybody already in the
        room, so P(no match) = (365/365) × (364/365) × … × ({366-n}/365), and the number above is
        1 minus that. It crosses a half at 23 people.
      </div>
    </div>

    <div style={{borderRadius:12,overflow:"hidden",marginBottom:"0.75rem",border:`2px solid ${col}45`}}>
      <div style={{padding:"0.9rem 1rem",background:dark?"#0a0806":"#fff",minHeight:96,
        display:"flex",flexDirection:"column",justifyContent:"center"}}>
        {!lastDraw&&<div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink2,
          fontStyle:"italic",textAlign:"center"}}>
          Nobody in the room yet. Fill it and watch what {n} random birthdays get up to
        </div>}
        {lastDraw&&<>
          <div style={{display:"flex",flexWrap:"wrap",gap:4,marginBottom:"0.65rem"}}>
            {lastDraw.days.map((d,i)=>{
              const hit=i===lastDraw.i1||i===lastDraw.i2
              return<motion.div key={i} initial={{opacity:0,scale:0.4}} animate={{opacity:1,scale:1}}
                transition={{delay:i*0.01}}
                style={{width:14,height:14,borderRadius:2,background:hit?pal.rust:col,opacity:hit?1:0.45}}/>
            })}
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,
            color:TXT(lastDraw.hasMatch?pal.rustT:pal.ink, dark),textAlign:"center"}}>
            {/* The match line names the two red squares in the row above,
                which is what ties the picture to the sentence, and it opens
                with neither an emoji nor an exclamation. */}
            {lastDraw.hasMatch
              ?`Match: person ${lastDraw.i1+1} and person ${lastDraw.i2+1} were both born ${dayToDate(lastDraw.days[lastDraw.i1])}.`
              :`No match this time: all ${n} birthdays came out different.`}
          </div>
        </>}
      </div>
    </div>

    <div style={{display:"flex",gap:"0.5rem",marginBottom:"0.75rem",flexWrap:"wrap"}}>
      <motion.button whileHover={{scale:1.04,y:-1}} whileTap={{scale:0.95}} onClick={drawRoom}
        style={{flex:1,padding:"0.65rem",borderRadius:12,border:"none",background:whiteOn(col),color:"#fff",
          cursor:"pointer",fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,
          boxShadow:`0 4px 14px ${col}50`}}>
        fill the room →
      </motion.button>
      <motion.button whileHover={{scale:1.04}} whileTap={{scale:0.95}} onClick={()=>simMany(300)} disabled={autoRunning}
        style={{padding:"0.65rem 0.9rem",borderRadius:12,border:`1.5px solid ${col}50`,background:"none",
          color:TXT(col, dark),cursor:autoRunning?"default":"pointer",fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
          fontWeight:700,opacity:autoRunning?0.5:1}}>
        simulate 300 more
      </motion.button>
      {trials>0&&<motion.button whileTap={{scale:0.95}} onClick={reset}
        style={{padding:"0.65rem 0.9rem",borderRadius:12,border:`1.5px solid ${pal.bdr}`,background:"none",
          color:pal.ink2,cursor:"pointer",fontFamily:"'DM Mono',monospace",fontSize:"0.93rem"}}>
        ↺ reset
      </motion.button>}
    </div>

    {trials>0&&<div style={{padding:"0.7rem 0.9rem",borderRadius:12,
      background:dark?"rgba(255,255,255,0.03)":"rgba(0,0,0,0.02)",border:`1px solid ${pal.bdr}`}}>
      {/* The observed figure against the theoretical one is the entire point
          of running the playground, and the bar above them carries no numbers
          at all, so neither is printed at fine-print size. */}
      <div style={{display:"flex",justifyContent:"space-between",fontFamily:"'DM Mono',monospace",
        fontSize:"1.2rem",marginBottom:"0.35rem"}}>
        <span style={{color:TXT(col, dark),fontWeight:700}}>observed: {empPct.toFixed(1)}% ({matches}/{trials})</span>
        <span style={{color:pal.ink2}}>theory: {(theo*100).toFixed(1)}%</span>
      </div>
      <div style={{height:8,borderRadius:2,background:dark?"rgba(255,255,255,0.08)":"rgba(0,0,0,0.07)",
        overflow:"hidden",position:"relative"}}>
        <motion.div animate={{width:`${empPct??0}%`}} transition={{type:"spring",stiffness:60,damping:16}}
          style={{height:"100%",background:col,borderRadius:2}}/>
        <div style={{position:"absolute",top:0,bottom:0,left:`${theo*100}%`,width:2,background:pal.ink2}}/>
      </div>
    </div>}
  </div>
}

function GamblersRuinGame({dark,col}){
  const pal=P(dark)
  const[edge,setEdge]=useState(0.5)
  const[history,setHistory]=useState([5])
  const[running,setRunning]=useState(false)
  const[batchRunning,setBatchRunning]=useState(false)
  const[stats,setStats]=useState({wins:0,total:0})
  const timerRef=useRef(null)
  const batchTimerRef=useRef(null)
  const recordedRef=useRef(false)
  useEffect(()=>{return()=>{if(timerRef.current)clearInterval(timerRef.current);if(batchTimerRef.current)clearInterval(batchTimerRef.current)}},[])

  const balance=history[history.length-1]
  const over=balance===0||balance===10

  useEffect(()=>{
    if(over&&!recordedRef.current){
      recordedRef.current=true
      setStats(s=>({wins:s.wins+(balance===10?1:0),total:s.total+1}))
    }
  },[history])

  function winProb(p){
    if(Math.abs(p-0.5)<1e-9)return 5/10
    const r=(1-p)/p
    return (1-Math.pow(r,5))/(1-Math.pow(r,10))
  }
  const theo=winProb(edge)

  function flip(){
    if(over||running)return
    // The coin is flipped here and the value that was rolled is appended. A
    // flip inside the updater happens twice when the updater is
    // double-invoked and the second result is the one kept.
    const nxt=balance+(Math.random()<edge?1:-1)
    setHistory(h=>[...h,nxt])
  }
  // The walk lives in a ref, the timer decides when to stop, and setHistory
  // only appends the balance the tick actually produced. An updater must be a
  // pure function of the previous state; React may run it twice, so flipping
  // the coin, clearing the interval and calling setRunning from inside the
  // setHistory updater flips two coins for one tick and tears the timer down
  // from inside a render phase.
  const balanceRef=useRef(history[history.length-1])
  useEffect(()=>{balanceRef.current=history[history.length-1]},[history])
  function autoPlay(){
    if(over||running)return
    setRunning(true)
    balanceRef.current=history[history.length-1]
    timerRef.current=setInterval(()=>{
      const cur=balanceRef.current
      if(cur===0||cur===10){
        clearInterval(timerRef.current);timerRef.current=null;setRunning(false);return
      }
      const nxt=cur+(Math.random()<edge?1:-1)
      balanceRef.current=nxt
      setHistory(h=>[...h,nxt])
      if(nxt===0||nxt===10){
        clearInterval(timerRef.current);timerRef.current=null;setRunning(false)
      }
    },150)
  }
  function newGame(){
    if(timerRef.current){clearInterval(timerRef.current);timerRef.current=null}
    setRunning(false)
    recordedRef.current=false
    setHistory([5])
  }
  function simMany(total){
    if(batchRunning)return
    setBatchRunning(true)
    let added=0
    batchTimerRef.current=setInterval(()=>{
      const batch=Math.min(50,total-added)
      let w=0
      for(let i=0;i<batch;i++){
        let bal=5
        while(bal>0&&bal<10){bal+=Math.random()<edge?1:-1}
        if(bal===10)w++
      }
      setStats(s=>({wins:s.wins+w,total:s.total+batch}))
      added+=batch
      if(added>=total){clearInterval(batchTimerRef.current);batchTimerRef.current=null;setBatchRunning(false)}
    },30)
  }

  const empPct=stats.total>0?(stats.wins/stats.total*100):null

  return<div>
    <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.8,marginBottom:"0.8rem"}}>
      {/* The rules of the game stay; a tour of the controls that sit directly
          under this line does not. */}
      Start with €5. Each flip is +€1 or −€1, and you stop at €0 or €10. The edge below is
      your chance of winning a single flip.
    </div>

    <div style={{marginBottom:"0.75rem"}}>
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"baseline",marginBottom:"0.4rem"}}>
        <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700,color:pal.ink2,
          textTransform:"uppercase",letterSpacing:"0.06em"}}>chance of winning each flip: {(edge*100).toFixed(0)}%</span>
        <motion.span key={Math.round(edge*100)} initial={{scale:1.25}} animate={{scale:1}}
          transition={{type:"spring",stiffness:420,damping:17}}
          style={{display:"inline-block",fontFamily:"'DM Mono',monospace",fontSize:"1.7rem",fontWeight:800,color:TXT(col, dark)}}>
          theory: {(theo*100).toFixed(1)}%
        </motion.span>
      </div>
      {/* Changing the edge stops the running batch, as changing the birthday
          room does. A batch left playing at the old edge refills the observed
          bar with games nobody asked for, next to a theory figure for a
          different edge. */}
      <RangeSlider value={edge} min={0.4} max={0.6} step={0.01}
        ariaLabel="your chance of winning each flip" valueText={`${(edge*100).toFixed(0)} percent`}
        onChange={v=>{
          if(batchTimerRef.current){clearInterval(batchTimerRef.current);batchTimerRef.current=null}
          setBatchRunning(false)
          setEdge(v);setStats({wins:0,total:0})
        }} color={col} dark={dark}/>
    </div>

    <div style={{borderRadius:12,overflow:"hidden",marginBottom:"0.75rem",border:`2px solid ${col}45`}}>
      <div style={{padding:"1rem 1rem 0.7rem",background:dark?"#0a0806":"#fff"}}>
        <div style={{position:"relative",height:34,marginBottom:"0.5rem"}}>
          <div style={{position:"absolute",top:14,left:0,right:0,height:6,borderRadius:2,
            background:dark?"rgba(255,255,255,0.08)":"rgba(0,0,0,0.07)"}}/>
          <motion.div animate={{left:`${balance*10}%`}} transition={{type:"spring",stiffness:200,damping:20}}
            style={{position:"absolute",top:0,width:34,height:34,marginLeft:-17,borderRadius:"50%",
              background:over?(balance===10?pal.sageF:pal.rustF):col,
              display:"flex",alignItems:"center",justifyContent:"center",
              fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,color:"#fff",
              boxShadow:`0 3px 12px ${col}55`}}>
            €{balance}
          </motion.div>
        </div>
        <div style={{display:"flex",justifyContent:"space-between",fontFamily:"'DM Mono',monospace",
          fontSize:"1.03rem",fontWeight:700,color:pal.ink2}}>
          <span>€0 · bust</span><span>€10 · target</span>
        </div>
      </div>
      {over&&<div style={{padding:"0.6rem 1rem",textAlign:"center",
        background:balance===10?(dark?"rgba(45,90,78,0.15)":"rgba(45,90,78,0.11)"):(dark?`${pal.rust}26`:`${pal.rust}14`),
        fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,
        color:TXT(balance===10?pal.sageT:pal.rustT, dark)}}>
        {/* The one sentence that reports the result carries neither an emoji
            nor an exclamation mark. */}
        {balance===10?"Reached the €10 target.":"Busted at €0."}
      </div>}
    </div>

    <div style={{display:"flex",gap:"0.5rem",marginBottom:"0.6rem",flexWrap:"wrap"}}>
      <motion.button whileHover={!over&&!running?{scale:1.04,y:-1}:{}} whileTap={{scale:0.95}}
        onClick={flip} disabled={over||running}
        style={{padding:"0.6rem 1rem",borderRadius:12,border:"none",
          background:over||running?`${col}40`:col,color:"#fff",cursor:over||running?"default":"pointer",
          fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700}}>
        flip once
      </motion.button>
      <motion.button whileHover={!over&&!running?{scale:1.04,y:-1}:{}} whileTap={{scale:0.95}}
        onClick={autoPlay} disabled={over||running}
        style={{padding:"0.6rem 1rem",borderRadius:12,border:`1.5px solid ${col}50`,
          background:"none",color:TXT(col, dark),cursor:over||running?"default":"pointer",
          fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,opacity:over||running?0.5:1}}>
        {running?"playing…":"auto-play this game"}
      </motion.button>
      <motion.button whileTap={{scale:0.95}} onClick={newGame}
        style={{padding:"0.6rem 1rem",borderRadius:12,border:`1.5px solid ${pal.bdr}`,
          background:"none",color:pal.ink2,cursor:"pointer",fontFamily:"'DM Mono',monospace",fontSize:"0.93rem"}}>
        ↺ new game
      </motion.button>
    </div>

    <div style={{marginBottom:"0.75rem"}}>
      <motion.button whileHover={{scale:1.02}} whileTap={{scale:0.97}}
        onClick={()=>simMany(500)} disabled={batchRunning}
        style={{width:"100%",padding:"0.6rem",borderRadius:12,border:"none",
          background:batchRunning?`${col}40`:col,color:"#fff",cursor:batchRunning?"default":"pointer",
          fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700}}>
        {batchRunning?"simulating…":"simulate 500 games instantly"}
      </motion.button>
    </div>

    {stats.total>0&&<div style={{padding:"0.7rem 0.9rem",borderRadius:12,
      background:dark?"rgba(255,255,255,0.03)":"rgba(0,0,0,0.02)",border:`1px solid ${pal.bdr}`}}>
      {/* The observed figure against the theoretical one is the entire point
          of running the playground, and the bar above them carries no numbers
          at all, so neither is printed at fine-print size. */}
      <div style={{display:"flex",justifyContent:"space-between",fontFamily:"'DM Mono',monospace",
        fontSize:"1.2rem",marginBottom:"0.35rem"}}>
        <span style={{color:TXT(col, dark),fontWeight:700}}>observed: {empPct.toFixed(1)}% ({stats.wins}/{stats.total})</span>
        <span style={{color:pal.ink2}}>theory: {(theo*100).toFixed(1)}%</span>
      </div>
      <div style={{height:8,borderRadius:2,background:dark?"rgba(255,255,255,0.08)":"rgba(0,0,0,0.07)",
        overflow:"hidden",position:"relative"}}>
        <motion.div animate={{width:`${empPct??0}%`}} transition={{type:"spring",stiffness:60,damping:16}}
          style={{height:"100%",background:col,borderRadius:2}}/>
        <div style={{position:"absolute",top:0,bottom:0,left:`${theo*100}%`,width:2,background:pal.ink2}}/>
      </div>
    </div>}
  </div>
}

function PROB_S8({next,dark}){
  // See the note beside this slide’s closing question.
  const [walked, setWalked] = useState(false)
  const pal=P(dark)
  const[ans,setAns]=useState(null)
  const ok=ans
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",9000)},[])

  // RED is the palette's `rust`, split the way every other accent in this
  // module is split: the base for fills, borders and shadows, the tint for
  // anything that is type. As a literal it would be one fixed red in both
  // themes.
  const RED=pal.rust
  const REDT=pal.rustT


  // Pi watched this question in silence before. A miss now brings a real
  // hand on the first attempt, because a second blind guess teaches nothing.
  const pi = useCoachCompanion({ dark, wrongThreshold: 1 })

  return<>
    <CoachTakeover {...pi.takeoverProps}/>
    <SlideIntro dark={dark} beats={[
      {mood:"thinking",eyebrow:"Coach Pi",
       text:"I have been caught by one of these, and I knew the right answer at the time. Knowing it is not the same as believing it."},
    ]}/>
    {/* A route: one beat at a time, the way on says where it goes, and
        nothing the reader has not reached yet sits below them. */}
    <Path stack dark={dark} col={pal.warm} beats={[
      {node:<>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}}>
      <div className="kaus-eyebrow" style={{display:"flex",alignItems:"center",gap:"0.55rem",marginBottom:"1.3rem"}}>
        <div style={{width:"20px",height:"3px",borderRadius:"2px",background:RED,flexShrink:0}}/>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700,
          color:TXT(REDT, dark),textTransform:"uppercase",letterSpacing:"0.1em"}}>
          Probability in the Wild
        </div>
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.82rem",fontWeight:800,letterSpacing:"-0.015em",
        color:pal.ink,lineHeight:1.2,marginBottom:"0.75rem"}}>
        {/* Credentials were doing the work here: "humiliated Nobel laureates
            and PhDs" asks the reader to be impressed rather than curious, and
            it is the one headline in the project that leans on who got a
            thing wrong instead of on the thing. */}
        Three problems with an obvious answer.<br/>
        <span style={{color:TXT(REDT, dark)}}>All three of the obvious answers are wrong.</span>
      </div>
      {/* THE THREAD: opens from what the last slide left behind. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.24rem,4vw,1.34rem)",
        fontWeight:500,color:pal.ink,lineHeight:1.6,
        marginTop:"0.75rem",marginBottom:"1rem",
        padding:"0.85rem 1rem",borderRadius:14,
        borderLeft:`5px solid ${pal.sand}`,
        background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>
        Every tool in this chapter is now yours, and so is the one habit that matters: say out
        loud <b style={{color:pal.sandT,fontWeight:800}}>which cases were ever on the table</b>. Here are three famous problems where
        everybody, including people who should have known better, failed to do exactly
        that.
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
        lineHeight:1.85,marginBottom:"0.7rem"}}>
        Not one of these needs anything you have not already got. All three have produced{" "}
        <b style={{color:pal.sandT,fontWeight:800}}>confident, loud, published wrong answers from professors and statisticians</b>.
      </div>
      <div style={{textAlign:"center",marginBottom:"1rem"}}>
        <span style={{display:"inline-flex",alignItems:"center",gap:"0.5rem",
          fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
          letterSpacing:"0.08em",textTransform:"uppercase",color:TXT(REDT, dark),
          background:dark?`${RED}22`:`${RED}12`,border:`1.5px solid ${RED}`,
          borderRadius:20,padding:"0.42rem 1rem"}}>
          <motion.span animate={{y:[0,4,0]}} transition={{duration:1.5,repeat:Infinity,ease:"easeInOut"}}
            style={{display:"inline-block"}}>↓</motion.span>
          Play each one
        </span>
      </div>
    </motion.div>

    {/* Monty Hall */}
    <div style={{borderRadius:16,overflow:"hidden",marginBottom:"1rem",border:`2px solid ${pal.warm}45`,
      boxShadow:dark?`0 8px 28px ${pal.warm}20`:`0 5px 18px ${pal.warm}12`}}>
      <div className="kaus-cardx" style={{padding:"0.9rem 1.1rem",background:dark?`${pal.warm}15`:`${pal.warm}09`,
        borderBottom:`1.5px solid ${pal.warm}25`}}>
        <div style={{display:"flex",alignItems:"center",gap:"0.6rem",marginBottom:"0.35rem"}}>
          <span style={{fontSize:"1.4rem"}}>🚪</span>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:700,color:pal.ink}}>
            The Monty Hall Problem
          </div>
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink2,
          lineHeight:1.6,fontStyle:"italic"}}>
          1990: Marilyn vos Savant published the correct answer and received 10,000 furious letters,
          many from PhDs. She was right. They weren’t.
        </div>
      </div>
      <div className="kaus-cardx" style={{padding:"1rem 1.1rem",background:dark?"#0e0804":"#fdfaf7"}}>
        <MontyHallGame dark={dark} col={pal.warm}/>
      </div>
    </div>

      </>},
      {cue:"The second one: the birthday paradox", node:<>
    {/* Birthday Paradox */}
    <div style={{borderRadius:16,overflow:"hidden",marginBottom:"1rem",border:`2px solid ${pal.sage}45`,
      boxShadow:dark?`0 8px 28px ${pal.sage}20`:`0 5px 18px ${pal.sage}12`}}>
      <div className="kaus-cardx" style={{padding:"0.9rem 1.1rem",background:dark?`${pal.sage}15`:`${pal.sage}09`,
        borderBottom:`1.5px solid ${pal.sage}25`}}>
        <div style={{display:"flex",alignItems:"center",gap:"0.6rem",marginBottom:"0.35rem"}}>
          <span style={{fontSize:"1.4rem"}}>🎂</span>
          {/* The way on to this beat is already labelled "the second one:
              the birthday paradox", so the card's own heading was the name
              a second time. It asks the question instead. */}
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:700,color:pal.ink}}>
            How many people before two of them share a birthday?
          </div>
        </div>
        {/* The three paradox cards are siblings and are set in one scale.
            The 23-people claim is the surprise the playground exists to
            settle, so it is not fine print. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
          lineHeight:1.6,fontStyle:"italic"}}>
          Just 23 people already tips past 50% odds of a shared birthday. It never feels true until
          you draw the room yourself.
        </div>
      </div>
      <div className="kaus-cardx" style={{padding:"1rem 1.1rem",background:dark?"#060c08":"#f8fdf9"}}>
        <BirthdayParadoxGame dark={dark} col={pal.sage}/>
      </div>
    </div>

      </>},
      {cue:"The third: the gambler who cannot lose", node:<>
    {/* Gambler's Ruin */}
    <div style={{borderRadius:16,overflow:"hidden",marginBottom:"1rem",border:`2px solid ${RED}45`,
      boxShadow:dark?`0 8px 28px ${RED}20`:`0 5px 18px ${RED}12`}}>
      <div className="kaus-cardx" style={{padding:"0.9rem 1.1rem",background:dark?`${RED}15`:`${RED}09`,
        borderBottom:`1.5px solid ${RED}25`}}>
        <div style={{display:"flex",alignItems:"center",gap:"0.6rem",marginBottom:"0.35rem"}}>
          <span style={{fontSize:"1.4rem"}}>🎲</span>
          {/* This title matches the other two paradox titles at 1.4rem, with
              the same standfirst size, so the third card does not read as a
              lesser sibling of the two above it. */}
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:700,color:pal.ink}}>
            The Gambler’s Ruin
          </div>
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
          lineHeight:1.6,fontStyle:"italic"}}>
          “Stay long enough to get lucky” is how this theorem eats people alive. Against deeper
          pockets than yours a perfectly fair game already ruins you, and the edge only sets the
          speed.
        </div>
      </div>
      <div className="kaus-cardx" style={{padding:"1rem 1.1rem",background:dark?"#120a04":"#fffaf6"}}>
        <GamblersRuinGame dark={dark} col={RED}/>
      </div>
    </div>

      </>},
      {cue:"What goes wrong in all three, and it is the same thing", node:<>
    {/* The payoff the intro slide promises. All three games are got wrong in
        the same specific way, and naming that way converts three memorable
        curiosities into one transferable diagnostic. Closing on "probability
        rewards those who count carefully" is a slogan: it tells a reader who
        got it wrong nothing about what went wrong. */}
    <div className="kaus-cardx" style={{borderRadius:16,padding:"1.15rem 1.25rem",marginBottom:"0.9rem",
      border:`2px solid ${RED}`,background:dark?`${RED}14`:`${RED}09`}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
        letterSpacing:"0.09em",textTransform:"uppercase",color:TXT(REDT, dark),marginBottom:"0.3rem"}}>
        The diagnosis, and it is the same one three times
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:800,color:pal.ink,
        lineHeight:1.3,marginBottom:"0.55rem"}}>
        Your gut was not bad at arithmetic. It answered a{" "}
        <span style={{color:TXT(REDT, dark)}}>different question</span>.
      </div>
      <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75,marginBottom:"0.9rem"}}>
        In each game the intuitive answer is the correct answer to some other
        problem. What went missing every time was the same thing: the{" "}
        <b style={{color:TXT(REDT, dark),fontWeight:800}}>Ω the question is actually about</b>.
      </div>
      <div style={{display:"flex",flexDirection:"column",gap:"0.6rem"}}>
        {[
          {g:"Monty Hall",gut:"Two doors are left, so it must be 50-50.",
           real:<>The host is not a coin. He knows where the car is and always opens a loser, so the two remaining doors were never equally likely. Your door is still the 1 in 3 it was when you picked it, and all the rest of the probability has been squeezed onto the other one.</>},
          {g:"The Birthday Paradox",gut:"With 23 people, what are the odds anyone matches me?",
           real:<>Nobody asked about you. The question is whether <i>any</i> two of them match, and 23 people make <b style={{color:TXT(REDT, dark),fontWeight:800}}>253 pairs</b>, not 22 comparisons. That is eleven and a half times as many chances to collide as the ones intuition counted.</>},
          {g:"The Gambler’s Ruin",gut:"Given enough time, my luck has to turn.",
           real:<>It does turn, repeatedly, and it is irrelevant. The Ω here is not one session, it is the whole sequence until somebody runs out of money, and against an opponent with unlimited funds you run out first even in a perfectly fair game. A house edge only makes it faster.</>},
        ].map(({g,gut,real},i)=>(
          <div key={i} style={{borderRadius:12,padding:"0.8rem 0.9rem",background:pal.card,
            border:`1.5px solid ${RED}55`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
              letterSpacing:"0.06em",textTransform:"uppercase",color:TXT(REDT, dark),marginBottom:"0.35rem"}}>{g}</div>
            <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(200px, 100%), 1fr))",gap:"0.55rem"}}>
              <div style={{borderLeft:`4px solid ${pal.ink2}`,paddingLeft:"0.65rem"}}>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
                  letterSpacing:"0.06em",textTransform:"uppercase",color:pal.ink2,marginBottom:"0.15rem"}}>
                  what the gut answered
                </div>
                {/* The gut answer and the real Ω are the two halves of the
                    diagnosis this whole slide lands on, so both sit at the
                    body floor. */}
                <div style={{fontSize:"1.3rem",color:pal.ink2,lineHeight:1.55,fontStyle:"italic"}}>{gut}</div>
              </div>
              <div style={{borderLeft:`4px solid ${RED}`,paddingLeft:"0.65rem"}}>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
                  letterSpacing:"0.06em",textTransform:"uppercase",color:TXT(REDT, dark),marginBottom:"0.15rem"}}>
                  what Ω actually was
                </div>
                <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.55}}>{real}</div>
              </div>
            </div>
          </div>
        ))}
      </div>
      <div style={{marginTop:"0.85rem",paddingTop:"0.8rem",borderTop:`1px solid ${RED}44`,
        fontSize:"1.3rem",color:pal.ink,lineHeight:1.75}}>
        So the habit is not “be suspicious of your intuition”, which is useless
        advice. It is one concrete question you can ask on a problem nobody has
        shown you: <b style={{color:TXT(REDT, dark),fontWeight:800}}>what exactly is Ω here, and
        has anything I already know removed outcomes from it?</b>
      </div>
    </div>
      </>},
    ]} onDone={()=>setWalked(true)}/>
    {/* THE QUESTION WAS OPEN BEFORE ITS RULE WAS ON SCREEN. Written after
        the route, the union question rendered from the first frame while
        the reader had only reached beat 0: the four rule cards and
        P(A∪B) = P(A) + P(B) − P(A∩B) were two beats further on. A
        question waits for the route it is about. */}
    {walked && (<>

    {/* The running record above prints "Stay, theory 33.3%" from the first
        frame and the diagnosis card says it in words, so asking for the
        1/3 again would be reading. This changes the one thing the slide
        has not changed, the host's habit, and the takeaway already on this
        question is exactly the argument that decides it. */}
    <MCQ dark={dark} topic="A host who is not told" flavour="last"
      accent={RED}
      coachTip="The number on screen was worked out for a host who could never open the car. This one could have."
      q={<>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.85rem",fontWeight:800,
          color:pal.ink,lineHeight:1.25,marginBottom:"0.45rem",textAlign:"center"}}>
          Same three doors, but this host <span style={{color:TXT(REDT, dark)}}>does not know</span> where the car is.
        </div>
        <div style={{textAlign:"center",marginBottom:"0.5rem"}}>
          {/* A 30-character uppercase sentence at a fixed 1rem is wider
              than a phone, and a pill with a 999px radius wrapped onto two
              lines is a lozenge with a hole in it. It scales instead. */}
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"clamp(0.8rem, 3.3vw, 1rem)",fontWeight:800,
            letterSpacing:"0.05em",textTransform:"uppercase",color:"#fff",background:whiteOn(RED),
            padding:"0.3rem 0.85rem",borderRadius:999,display:"inline-block"}}>he opened one at random, and it showed a goat</span>
        </div>
        <div style={{fontSize:"1.3rem",fontWeight:700,color:pal.ink,lineHeight:1.5,textAlign:"center"}}>
          Now what is <b style={{color:TXT(REDT, dark)}}>staying</b> worth?
        </div>
      </>}
      options={[
        "1/2, because this time the goat could have been the car",
        "Still 1/3, since your own door was never touched",
        "2/3, because a door has been removed either way",
      ]}
      wrongNotes={[
        null,
        "Your door was not touched, and that is not the same as having learned nothing. A host who could have opened the car and happened not to has told you something, and it lifts your door from 1/3 to 1/2.",
        "2/3 is the answer when the host KNOWS and always avoids the car. Here the goat turned up by luck, and that luck is itself evidence, which is what makes this version different.",
      ]}
      correct={0}
      explanation={<>
        <ExFacts dark={dark} accent={RED} items={[
          {term:"The knowing host", read:"was always going to open a goat, whichever door you picked. An observation guaranteed to happen rules nothing out, so your 1/3 stood and the other door carried 2/3."},
          {term:"The blind host", read:"opens the car a third of the time. Those runs have just been thrown away, and that is what makes this a real observation."},
          {term:"What is left", read:"is the two runs where a goat turned up: the one where your door has the car and the one where the other remaining door does. Equally likely, so 1/2 each.", color:TXT(REDT, dark)},
        ]}/>
        <ExNote dark={dark} accent={RED} label="Nothing visible on stage changed">
          Same three doors, same pick, same opened goat. The only thing that changed is what the
          host could have done instead, and it moved the answer from 1/3 to 1/2. That is why
          “what exactly is Ω here” is a better question than “what did I see”.
        </ExNote>
      </>}
      takeaway={<>Evidence only moves a probability if it was capable of NOT happening. An observation that was guaranteed regardless of the truth carries no information about it, and the same observation from someone who might have shown you something else carries a great deal.</>}
      hint="List the runs that could have led to what you are looking at, and then cross out the ones this host would have ruined by opening the car. Count what survives."
      onAnswer={v=>{if(v){pi.clearWrong();setAns(true)}else{pi.bumpWrong("The 1/3 on screen was computed for a host who could never open the car. This one could have, and a third of the time he does. Ask what happened to those runs, and what is left.")}}}
    />

    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div className="kaus-cardx" style={{padding:"1rem 1.1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.11)",
        border:`1.5px solid ${pal.sage}`}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:800,
          color:pal.ink,lineHeight:1.4,marginBottom:"0.4rem"}}>
          Nine slides, and one question underneath all of them.
        </div>
        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75,marginBottom:"0.55rem"}}>
          What is Ω? Counting needs it. Conditioning shrinks it. Bayes reweights it.
          The bell curve is what it looks like when you add a great many small pieces
          of it together. And <strong style={{color:pal.warmT}}>every paradox on this slide was somebody using the
          wrong one</strong>.
        </div>
        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75}}>
          That is why probability is not a collection of formulas to recognise. It is{" "}
          <b style={{color:pal.sageT,fontWeight:800}}>the discipline of naming your
          sample space before you trust an answer</b>, including when the answer feels
          obvious. Especially then.
        </div>
      </div>
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label="Monty Hall · birthday paradox · gambler’s ruin · every paradox is the wrong Ω · name Ω before answering"/>
      <Next dark={dark} onClick={next} label="Finish the chapter →"/>
    </motion.div>}
    </>)}
  </>
}

// ── No module-local practice mode ────────────────────────────────────────────
// There is no `PracticeMode` here and no `view==="practice"` render branch.
// `view` is seeded from the `mode` prop, so it can hold "practice", but
// Module.jsx mounts every chapter as <ModuleComponent mode="learn"> and no
// branch here renders a practice view, so such a mount falls through to the
// learn render. Every route into practice
// lands in PracticeSession.
//
// It would not be inert either. It would hold its own question bank, its own
// scoring and its own coach lines, all of them drifting away from the real
// practice engine where nobody can see the drift, and work spent on its
// questions is work spent on rows no learner can be shown. The only practice
// in this project is the one that actually runs.

function buildSlides(){
  return[
    {accent:"#c8602a",content:(dark,next)=><PROB_S0 dark={dark} next={next}/>},
    {accent:"#c8602a",content:(dark,next)=><PROB_S1 dark={dark} next={next}/>},
    {accent:"#6030c0",content:(dark,next)=><PROB_S2 dark={dark} next={next}/>},
    {accent:"#2d5a4e",content:(dark,next)=><PROB_S3 dark={dark} next={next}/>},
    {accent:"#a8893e",content:(dark,next)=><PROB_S4 dark={dark} next={next}/>},
    {accent:"#2d5a4e",content:(dark,next)=><PROB_S5 dark={dark} next={next}/>},
    {accent:"#6030c0",content:(dark,next)=><PROB_S6 dark={dark} next={next}/>},
    {accent:"#6030c0",content:(dark,next)=><PROB_S6B dark={dark} next={next}/>},
    {accent:"#c8602a",content:(dark,next)=><PROB_S7 dark={dark} next={next}/>},
    {accent:"#c04000",content:(dark,next)=><PROB_S8 dark={dark} next={next}/>},
  ]
}

export default function ProbabilityModule({sent,mode,darkMode,onComplete,onGoToPractice,startSlide,onSlideChange}){
  // Re-entering the chapter starts the slide tallies from nothing.
  useEffect(()=>{ resetTally() },[])
  const pal=P(darkMode)
  // `sent` is set when the reader was aimed at a specific slide from outside
  // the chapter (the beliefs panel's "Take it apart", which knows exactly
  // which slide dismantles the belief). Module skips its own Learn/Practice
  // intro for such a visit, so this component must not open its OWN landing
  // page offering the same two choices again: being sent somewhere and then
  // asked where to go is not a deep link.
  const[view,setView]=useState(mode==="practice"?"practice":(sent?"learn":"landing"))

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
  const[slide,setSlide]=useState(startSlide||0)
  // `visited` tracks every slide index reached in this Learn session, and the
  // render below keeps each of those mounted forever afterwards, hidden with
  // CSS `display` when it is not the current one, so a slide's internal
  // state, answered questions, revealed hints, simulation counters, simply
  // sits there untouched until the reader comes back. Giving the visible
  // slide's subtree a `key={slide}` inside AnimatePresence makes React
  // unmount it completely on leaving and build a brand new one, with fresh
  // useState everywhere, on returning, so Previous brings a slide back as if
  // it were being seen for the first time. A slide never reached is still not
  // mounted at all, so nothing narrates or runs ahead of the reader.
  const[visited,setVisited]=useState(()=>new Set([startSlide||0]))
  // The current slide is tracked here rather than only in goNext. Extending
  // `visited` from goNext alone leaves any other way of arriving at a slide,
  // Previous, or resuming a saved session at an index nobody walked to in
  // THIS session, moving `slide` to an index the render guard below still
  // counts as unvisited, and the page comes back empty with only the header
  // on it. Doing it here covers every route in, including ones added later,
  // instead of patching each navigation callback.
  useEffect(()=>{ setVisited(v=>v.has(slide)?v:new Set(v).add(slide)) },[slide])
  const slides=buildSlides()
  // A SAVED RESUME POSITION CAN OUTLIVE THE CHAPTER IT POINTS INTO. The
  // index and the chapter's length are both written to localStorage when the
  // reader leaves, and neither is revalidated when they come back; every
  // slide added or removed since then makes the stored pair a little more
  // wrong. Left alone, an index past the end matches no slide in the render
  // below, so the chapter paints as an empty page under a counter reading
  // "10 / 9", with nothing on it and no way forward.
  useEffect(()=>{ if(slide > slides.length-1) setSlide(Math.max(0, slides.length-1)) },
    [slide, slides.length])

  useEffect(()=>{ if(view==="landing"||view==="practice")return; onSlideChange?.(slide, slides.length) }, [slide, view])

  // Each slide carries its own local SlideIntro: Pi narrates once per slide
  // visit, over content that is already fully visible and interactive, then
  // gets out of the way. A module-level auto-`coachSay` that fires the
  // instant a slide mounts or changes makes Pi talk twice over the same
  // transition.
  useEffect(()=>{piSilence();stopSpeaking()},[])

  function goNext(){
    // THE LAST NEXT ENDS THE CHAPTER, IT DOES NOT SKIP PAST IT. This
    // used to call onGoToPractice as well, which threw the reader into
    // sixteen questions the instant the last slide was done and walked
    // straight over the closing screen Module.jsx now shows. Seven of
    // the twenty-two chapters did that and fifteen did not, so the end
    // of a chapter depended on which chapter it was. The questions are
    // one press away on the screen that follows.
    if(slide===slides.length-1){onComplete?.();return}
    stopSpeaking()
    const next=Math.min(slide+1,slides.length-1)
    setSlide(next)
    setVisited(v=>v.has(next)?v:new Set(v).add(next))
    scrollPageToTop()
  }

  function goPrevOrExit(){
    stopSpeaking();piSilence()
    if(slide>0){
      setSlide(s=>Math.max(s-1,0))
      scrollPageToTop()
    }else{
      setView("landing")
    }
  }

  if(view==="landing")return(
    <motion.div initial={{opacity:0,y:16}} animate={{opacity:1,y:0}}
      style={{maxWidth:720,margin:"0 auto",padding:"1rem"}}>

      <div className="kaus-mast" style={{display:"flex",alignItems:"center",gap:"1rem",flexWrap:"wrap",marginBottom:"1.15rem",paddingTop:"0.3rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.9rem,8vw,2.6rem)",fontWeight:500}}>
          <span style={{color:pal.warmT}}>P</span><span style={{color:pal.ink}}>(</span>
          <span style={{color:pal.sageT}}>A</span><span style={{color:pal.ink}}>|</span>
          <span style={{color:pal.sandT}}>B</span><span style={{color:pal.ink}}>)</span>
        </div>
        {/* The chapter landing carries one flourish beside its own big symbol: a curve, an arc, a row of dots, drawn at 0.6 opacity next to a heading that already names the subject. It illustrates the title rather than adding to it, and every one of the twenty-one chapters has the same one, so none of them is announced. */}
        <svg aria-hidden="true" focusable="false" width="150" height="88" viewBox="0 0 150 88" style={{flexShrink:0,opacity:0.6}}>
          <motion.path d="M 8 78 Q 45 78 62 20 Q 75 62 90 20 Q 105 78 142 78" fill="none" stroke={pal.warm} strokeWidth={3.5}
            strokeLinecap="round"
            initial={{pathLength:0,opacity:0}} animate={{pathLength:1,opacity:1}}
            transition={{duration:1.3,ease:"easeInOut",delay:0.25}}/>
        </svg>
      </div>

      {/* The blurb's middle sentence was four nouns in a row: "Coin flips,
          medical tests, casinos, machine learning." Of the twenty-two chapter
          blurbs it was the only one that listed instead of saying something,
          and the list promised nothing a reader could want. The chapter has
          one thread running through every slide of it, which is that nearly
          every famous mistake about chance is the same mistake, so that is
          what the middle sentence names now. */}
      <ChapterTitle dark={darkMode} pal={pal}
        title={<>Everyone thinks this is about luck. It is about counting.</>}
        blurb={<>Your instinct about uncertainty is wrong, reliably, and in ways that have been named
        after the people who first noticed. Nearly all of those mistakes are one mistake, made again:
        counting the wrong set of possibilities.{" "}
        <strong style={{color:pal.warmT}}>Every symbol in here exists because somebody got badly surprised and wanted to know why</strong>.</>}/>


<ChapterDoors n={12} dark={darkMode} pal={pal}
        learnDesc={"Why naming the possibilities is the whole job, and then the tools for it: unions, conditionals, Bayes, expected value, the binomial, the normal curve, and three paradoxes that have ended friendships."}
        practiceDesc={"No clock, and no going back once an answer is in."}
        onLearn={()=>setView("learn")} onPractice={()=>onGoToPractice?.()}/>

      
    </motion.div>
  )

  

  return(
    <div>
      <div style={{display:"flex",alignItems:"center",gap:"1rem",
        maxWidth:720,margin:"0 auto",marginBottom:"1rem"}}>
        <motion.button whileHover={{scale:1.03,x:-2,boxShadow:`0 4px 14px ${pal.warm}28`}} whileTap={{scale:0.96}}
          onClick={goPrevOrExit}
          style={{background:`${pal.warm}14`,border:`1.5px solid ${pal.warm}50`,borderRadius:12,
            padding:"0.5rem 1rem",color:pal.ink,fontSize:"0.93rem",fontWeight:600,
            fontFamily:"'DM Mono',monospace",letterSpacing:"0.08em",
            textTransform:"uppercase",cursor:"pointer",minHeight:40,
            display:"flex",alignItems:"center",gap:"0.4rem",
            boxShadow:`0 2px 8px ${pal.warm}14`}}>
          <span aria-hidden="true">←</span> Previous
        </motion.button>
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
          permanently (display:none when it is not the current one) instead of
          being swapped for a fresh instance on every navigation, so Previous
          returns to exactly how that slide was left. See the `visited` note
          near the top of this component. Framer Motion still plays each
          slide's own enter animation, but only the one time it first mounts:
          flipping `display` on an already-mounted node never re-triggers
          `initial` to `animate`, so revisiting a slide shows it instantly,
          mid-progress, with no replayed intro or coach narration.
          AnimatePresence is gone from here because nothing unmounts any
          more. */}
      <div style={{position:"relative",maxWidth:720,margin:"0 auto",padding:"0 1rem"}}>
        {slides.map((s,i)=>{
          if(!visited.has(i) && i!==slide) return null
          return(
            <div key={i} style={{display:i===slide?"block":"none"}}>
              <motion.div
                initial={{opacity:0,x:24}} animate={{opacity:1,x:0}}
                transition={{duration:0.3}}>
                <SlideScope id={"m12s"+i}>{s.content(darkMode,goNext)}</SlideScope>
                <SlideAside n={12} i={i} dark={darkMode} />
              </motion.div>
            </div>
          )
        })}
        <div style={{height:"3rem"}}/>
      </div>
    </div>
  )
}
