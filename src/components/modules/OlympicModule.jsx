import React,{ useState, useEffect, useRef, createContext, useContext } from "react"
import { scrollPageToTop } from "../pageTop"
import { motion } from "framer-motion"
import { coachSay, piPresence, piSilence } from "../CoachOverlay"
import { useCoachCompanion, CoachTakeover } from "../CoachCompanion"
import Coach, { stopSpeaking, CoachRead } from "../Coach"
import { CoachGuide } from "../CoachCompanion"
import AskBlock from "../AskBlock"
import { litText, figHalo, whiteOn } from "../textSafe"
import { noteRep } from "../trainingLog"
// A number as a reader hears it, so a value under 1 is spoken rather than
// handed over as digits with a stray dot.
import { say, sliderKeys, sliderAria } from "../sliderA11y"
import { ChapterTitle, ChapterDoors } from "../ChapterLanding"
import SlideAside from "../SlideAside"
import { sharedAudioCtx } from "../audio"
const P=(dark)=>({
  // sand AND sandT, WHICH THIS PALETTE NEVER HAD. The quiet "thread" card
  // that opens a slide from what the last one left behind, and the default
  // accent of this module's own note helper, both ask for `pal.sand`: it
  // came with the device when the device was copied from the modules that
  // do have it. Every one of those sites resolved to undefined, so the
  // cards lost their left edge and their tint and rendered as plain text.
  // These are the same two values the rest of the project uses.
  sand: dark?"#b89848":"#a8893e", sandT: dark?"#b89848":"#786024",
  ink:dark?"#eee6d8":"#1a1610",
  ink2:dark?"#a89a86":"#5a5040",
  bg2:dark?"#181410":"#f4efe6",
  bdr:dark?"#2e2820":"#e0d6c4",
  card:dark?"#1c1712":"#ffffff",
  gold:dark?"#e0b34a":"#a8790c",
  silver:dark?"#c7cfd6":"#7c8894",
  bronze:dark?"#d99a5c":"#a05a26",
  navy:dark?"#7d9bd6":"#2a3a5c",

  // Text-safe partners. The raw hues above are fills, borders and glows;
  // used as TEXT several of them measured under 4.5:1, so these are the
  // same hues taken to at least 5:1 against white and against the dark
  // card. Only type changes colour, never a surface.
  goldT: dark ? "#e0b34a" : "#89630a",
  navyT: dark ? "#7d9bd6" : "#2a3a5c",
  bronzeT: dark ? "#d99a5c" : "#9b5725",
  silverT: dark ? "#c7cfd6" : "#5d6872",

  // The hue as a FILLED SURFACE: a third job beside the fill-and-glow hue and
  // its text-safe partner. A chip or a button that carries white type is a
  // surface, and the dark theme's hues are lifted precisely so they can be
  // read AS text against a dark page, which is what makes them too light to
  // be read ON. One value serves both themes here, because a filled button
  // is its own surface and has no reason to change with the page behind it.
  // Each is dark enough to hold white at 90% opacity, the faintest the app
  // ever sets it, so a dimmed label on a filled header stays readable too.
  goldF: "#8c650a",
  navyF: "#2a3a5c",
  bronzeF: "#a05a26",
})

// An accent handed back as the colour it has to be when used as TEXT. The raw
// hues are fills, borders and glows; several of them measured under 4.5:1 as
// type, so every label that takes a slide's accent goes through here. Only
// type changes; no surface does.
const _TXT = (() => { const m = { d: {}, l: {} }
  for (const dk of [true, false]) { const p = P(dk)
    for (const k of ["gold", "navy", "bronze", "silver"]) if (p[k] && p[k + "T"]) m[dk ? "d" : "l"][p[k]] = p[k + "T"] }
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

// ── one audio context for the whole module ──────────────────────────────────
// playSound runs on every option pick, every hint reveal and every answer
// check. Browsers cap the number of live AudioContexts (Chrome at six), and
// once the cap is hit the constructor throws, straight into the empty catch
// below, so the module goes mute for the rest of the session with nothing in
// the console. One context, created on first use and resumed if the browser
// parked it, has none of that.
// The context is shared with every other sound in the app. See audio.js:
// each file solving the cap on its own is what put the application past it.
function audioCtx() { return sharedAudioCtx() }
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

function Next({dark,onClick,label}){const pal=P(dark);return<motion.button data-kaus-next="" data-hold="" whileHover={{y:-2}} whileTap={{scale:0.97}} onClick={() => { onClick && onClick(); scrollPageToTop() }} style={{width:"100%",padding:"0.9rem",background:pal.navyF,border:"none",borderRadius:12,color:"#fff",fontSize:"1.12rem",fontWeight:700,cursor:"pointer",boxShadow:`0 6px 20px ${pal.navy}44`}}>{label||"Continue →"}</motion.button>}

// Four hues that identify the option slots in a challenge, so A, B, C and D
// are told apart by colour and not only by a letter. They are drawn from this
// module's own medal palette (gold, navy, bronze, silver) and deliberately
// avoid the sage green and the red that mean "correct" and "incorrect"
// everywhere in this app: an option must not look like it is already telling
// you the answer before you have picked it.
const OPT_HUES=(dark)=>dark
  ? ["#e0b34a","#8fa9dd","#d99a5c","#b9c3cc"]

  : ["#a8790c","#33487a","#a05a26","#6f7c88"]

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
// `explanation` is built from these four pieces rather than from one
// paragraph, so an explanation can take the shape of its own idea. A call
// site picks the one or two that fit. See _EXPLANATION_STANDARD.md.
//
//   ExFacts    a row of 2-4 parallel things being contrasted
//   ExSteps    an argument that has to be walked in order
export function ExFacts({ dark, items = [], accent }) {
  const pal = P(dark)
  const col = accent || pal.gold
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
  const col=accent||pal.gold
  return(
    // The steps hang off one accent rail rather than sitting in numbered
    // boxes: the order of the lines already carries what a digit would say,
    // and the final line, where the answer lands, carries the weight.
    // The emphasis inside a step was plain bold, which in a serif paragraph
    // reads as shouting rather than pointing. It takes the step's own accent
    // instead, set once here as a custom property so the rule can live in one
    // stylesheet rather than in every step.
    <div className="ex-steps" style={{display:"flex",flexDirection:"column",gap:"0.15rem",marginTop:"0.2rem","--emph":col}}>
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

// Written for the one question that draws them: the reader is asked to
// read a second root off the sum, not to hunt for an invariant.
const VIETA_CORRECT=[
  "Thirty and two. You never went near the roots, you went at their sum.",
  "That is it. One root plus the other has to make 32, and the rest is subtraction.",
  "Right. The coefficient of x handed you the sum, and you took it.",
  "Yes. Solving the quadratic would have worked too, and taken six times as long.",
]
const VIETA_WRONG=[
  "Not that. Nobody is asking you to solve the quadratic, only to read what the two roots have to add up to.",
  "No. The coefficient of x has already told you the sum of the roots, and you were handed one of them.",
  "Close. Write down what the two roots add to first, then take away the one you know.",
  "No. The quadratic knows the sum of its own roots before anybody solves it, which is the joke here.",
]
function HintButton({hint,dark,accent, onOpen}){const pal=P(dark);const[shown,setShown]=useState(false);if(!hint)return null;const col=accent||pal.bronze;return(<div style={{marginBottom:"1rem"}}>{!shown?(<motion.button whileHover={{scale:1.05,y:-2}} whileTap={{scale:0.96}} onClick={()=>{setShown(true);onOpen&&onOpen();playSound("discover")}} animate={{boxShadow:[`0 0 0 0 ${col}00`,`0 0 0 7px ${col}22`,`0 0 0 0 ${col}00`]}} transition={{boxShadow:{duration:2.4,repeat:Infinity,ease:"easeInOut"}}} style={{display:"flex",alignItems:"center",gap:"0.55rem",background:dark?`${col}14`:`${col}0a`,cursor:"pointer",border:`1.5px solid ${col}`,borderRadius:12,padding:"0.65rem 1.25rem",fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",color:pal.ink,fontWeight:800,letterSpacing:"0.04em"}}><motion.span animate={{rotate:[0,-14,12,-8,0]}} transition={{duration:1.6,repeat:Infinity,repeatDelay:1.6}} style={{fontSize:"1.3rem",display:"inline-block"}}>💡</motion.span><span>Need a hint?</span></motion.button>):(<motion.div initial={{opacity:0,y:-8,scale:0.94}} animate={{opacity:1,y:0,scale:1}} transition={{type:"spring",stiffness:300,damping:20}}><div style={{borderRadius:12,overflow:"hidden",boxShadow:dark?`0 8px 24px ${col}30`:`0 8px 20px ${col}25`}}><div style={{background:dark
              ? `linear-gradient(120deg, ${col}, ${col}bb)`
              // THE SECOND STOP WAS AN ALPHA: the accent at 73% over the
              // page is LIGHTER than the accent, so the white "HINT" ran
              // over a washed-out tail and measured 4.07:1, and 3.33:1 on
              // the palest accent. Two solid stops, each walked down by
              // whiteOn until white clears the bar, keep the run and lose
              // the hole in it.
              : `linear-gradient(120deg, ${whiteOn(col, 5.6)}, ${whiteOn(col, 4.6)})`,padding:"0.7rem 1.2rem",display:"flex",alignItems:"center",gap:"0.6rem"}}><motion.span initial={{scale:0,rotate:-30}} animate={{scale:1,rotate:0}} transition={{type:"spring",stiffness:420,damping:14,delay:0.08}} style={{fontSize:"1.2rem",display:"inline-block"}}>💡</motion.span><span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",color:"#fff",fontWeight:800,textTransform:"uppercase",letterSpacing:"0.11em"}}>Hint</span></div>
    {/* Pi hands the hint over, and a multi-sentence hint arrives one sentence
        at a time, so it reads as separate moves rather than one grey lump. Pi
        is silent here on purpose: the text beside him IS the delivery, and a
        second voice reading it over the challenge coach would be two Pis at
        once. */}
    <div className="oly-hint-body kaus-cardx" style={{background:dark?`${col}1c`:`${col}0d`,padding:"1.1rem 1.25rem",borderRight: `1.5px solid ${col}`, borderBottom: `1.5px solid ${col}`, borderLeft: `1.5px solid ${col}`,borderTop:"none"}}>
      <style>{`.oly-hint-body strong { font-family:'DM Mono',monospace; font-weight:800; color:color-mix(in srgb, currentColor 26%, var(--emph, #2d5a4e)); }`}</style>
      {/* A rail with a dot per beat marks the order by position instead of by
          a digit, ringed on the last beat to mark the landing point; each dot
          sits in a one-line-tall cell so it stays on the first line at any
          type size. Hint text is 1.23rem, and a <strong> inside a hint picks
          up the coloured underline set by the scoped rule above, so a named
          rule reads as a rule rather than as more prose. */}
      {(()=>{
        const parts=(typeof hint==="string"
          ? hint.replace(/([.!?])\s+/g,"$1\u0000").split("\u0000").filter(Boolean)
          : [hint])
        const many=parts.length>1
        const LINE="2.07rem"   // 1.23rem type at 1.68 line-height
        return(
          <div style={{display:"flex",gap:"0.95rem",alignItems:"flex-start"}}>
            <motion.div initial={{opacity:0,scale:0.8,x:-8}} animate={{opacity:1,scale:1,x:0}}
              transition={{type:"spring",stiffness:320,damping:20,delay:0.1}}
              style={{flexShrink:0,marginTop:"-0.3rem"}}>
              <Coach mood="thinking" size={36} showBubble={false} autoSpeak={false} dark={dark}/>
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
                    <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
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
// Reused verbatim from QuadraticModule.jsx, generic enough to travel.
const CORRECT_LINES=[
  "Yes. One idea, and the whole thing falls over.",
  "Right, and notice how little arithmetic that took.",
  "Exactly the reading the official solution makes, minus the pomp.",
  "Yes. That is the kind of line a judge circles in red ink.",
  "Correct. The structure was sitting there the whole time.",
  "That is the move. Competition problems are built to reward it.",
  "Yes, and I remember the moment that clicked for me. It is a good one.",
  "Right. You looked for what cannot change rather than for what to compute.",
  "Correct, and the whole solution now fits in two lines, which is the point of the sport.",
  "Yes. That is not cleverness, it is having seen the shape before. Now you have.",
  "That one. Olympiad problems hide one idea under a lot of scenery, and you went for the idea.",
  "Got it. Nothing in that was an accident of the numbers given.",
]
// A SHARED LINE MAY ASK, NEVER DIAGNOSE. This pool is drawn from at random on
// every wrong pick in the module, so no line in it can know which question it
// landed on. Lines that asserted what the reader had just done were therefore
// bluffing on most of the questions they reached, and a line that asserted how
// many options the card held was false wherever a question has fewer. A line
// may ask, or name something worth checking; the sentence that says what
// actually went wrong is the per-question note, written for its own question,
// and it is the only thing allowed to diagnose.
const OLY_WRONG_LINES=[
  "No. Read the claim again and say what it is actually about. Half an olympiad problem is scenery.",
  "Wrong, and this is the kind of wrong these problems are built to produce. Go again.",
  "Not it. What the question wants is usually one step deeper than where it looks.",
  "Not that. Check whether your answer is doing a job the question never asked for.",
  "No. Go back to what is in front of you and take it at its word.",
  "Not it. Try the smallest case allowed. Olympiad problems nearly always confess at n = 1 or n = 2.",
  "No. Ask what stays the same whatever you do. That is usually the entire problem hiding in one sentence.",
  "Close. Does that handle the claim, or only the example. The claim is what was asked.",
  "No. Say what you are allowed to assume, exactly, before you build anything on it.",
  "Not that. Brute force would take an afternoon here, which is the clue that you are not meant to need it.",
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
          {/* A FILLED BAR, NOT A LABEL AND A HAIRLINE.
          This sits at the moment the slide stops explaining and starts
          asking, which is the one place a reader most needs to be told by
          looking rather than by reading. Coloured type over a thin rule was
          the same weight as every other line on the page and announced
          nothing. Filled with the accent, carrying white type, it reads at a
          glance as the head of a thing you are about to do: the shape the
          later chapters use over every playground they own. */}
      <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",flexWrap:"wrap",gap:"0.5rem",marginBottom:"0.9rem",padding:"0.6rem 1rem",borderRadius:12,
        boxShadow:dark?`0 6px 22px ${col}22`:`0 4px 16px ${col}18`,
        background:dark
          ? `linear-gradient(135deg, ${col}55, ${col}99)`
          // THE SECOND STOP USED TO BE AN ALPHA. `${c}cc` is the accent at
          // 80% over the page, which is lighter than the accent itself, so a
          // bar whose dark end passed still ran white type over a washed-out
          // tail: measured 2.31:1 on the subtitle. Both stops are solid now,
          // each walked down by whiteOn until white clears the bar, which
          // keeps the light-to-dark run and loses the hole in it.
          : `linear-gradient(135deg, ${whiteOn(c, 5.6)}, ${whiteOn(c, 4.6)})`}}>
      <div style={{display:"flex",alignItems:"center",gap:"0.55rem"}}>
        <span aria-hidden="true" style={{fontSize:"1.12rem",display:"inline-block",
            lineHeight:1,}}>{FLAV.icon}</span>
        <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:800,
          letterSpacing:"0.1em",textTransform:"uppercase",color:"#fff"}}>{FLAV.label}</span>
      </div>
      {label&&<span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,
        letterSpacing:"0.06em",textTransform:"uppercase",color:TXT(dark?"#1a1610":"#fff", dark),
        // The bar itself is now whiteOn(c) in light mode, so the pill cannot
        // also be whiteOn(c) or it vanishes into its own background: it lifts
        // off with a translucent white wash and a hairline instead. The dark
        // theme writes near-black on the solid hue and wants it as it is.
        // The translucent WHITE wash lightened the bar under the label and
        // took it to 3.32:1. A dark wash lifts the pill off the bar the same
        // way and leaves the word on the contrast the bar was tuned for.
        background:dark?c:"rgba(0,0,0,0.16)",
        boxShadow:dark?"none":"inset 0 0 0 1px rgba(255,255,255,0.4)",
        padding:"0.26rem 0.65rem",borderRadius:20}}>{label}</span>}
    </div>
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
//
// IT ALSO HAS TO COME AFTER THE PILL. A line, then a label, then the
// exercise is three openings for one thing, and the line on its own above
// a pill is the small floating message this project spent a month
// removing. The pill says what kind of moment this is, and the hand-over
// is the first sentence of the moment itself, so it sits under the pill.
function CoachBridge({dark,bridge,answered,onDone}){
  if(answered||!bridge)return null
  const pal=P(dark)
  return(
    <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:500,
      color:pal.ink,lineHeight:1.5,marginBottom:"0.1rem"}}>{bridge}</div>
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
      <style>{`.mcq-explain strong { font-family:'DM Mono',monospace; font-weight:800; color:color-mix(in srgb, currentColor 26%, var(--emph, #2d5a4e)); }`}</style>
      <div style={{display:"flex",alignItems:"center",gap:"0.4rem",marginBottom:"0.55rem"}}>
        <span style={{fontSize:"1.12rem"}}>📐</span>
        <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
          letterSpacing:"0.12em",textTransform:"uppercase",color:TXT(col, dark)||pal.gold}}>How it follows</span>
      </div>
      <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75}}>{children}</div>
    </div>
  )
}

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
// is a fact about what just happened, not praise for its own sake.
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
function useSlideTallies(){
  const ctx = useContext(SlideCtx)
  const st = useRef({})
  const slot = (k) => st.current[k] || (st.current[k] = { t:0, h:false, d:false })
  const hint = (k) => { slot(k).h = true }
  const mark = (k, ok, final) => {
    const e = slot(k)
    if (e.d) return
    e.t += 1
    // `final` is for a call that cannot be taken again: it reports what
    // happened rather than waiting for a correct answer that cannot come.
    if (ok || final){ e.d = true; record(ctx, { firstTry: ok && e.t === 1, usedHint: e.h, tries: e.t }) }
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
  return<div className="kaus-challenge" style={{position:"relative",overflow:"hidden",borderRadius:20,marginTop:"1.2rem",
    border:`2px solid ${col}4d`,padding:"1.25rem clamp(0.8rem, 3.6vw, 1.35rem) 1.35rem",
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
      <ChallengeBanner dark={dark} col={col} label={topic} flavour={flavour}/>
    </div>
    {/* The question, in a card of its own, so it is never mistaken for one
        more paragraph of the slide above it. */}
    <div className="kaus-cardx" style={{position:"relative",borderRadius:16,padding:"0.95rem 1.1rem",
      border:`1.5px solid ${col}45`,background:dark?"rgba(0,0,0,0.22)":"rgba(255,255,255,0.72)",
      marginBottom:"1rem"}}>
      <AskBlock lead={(sel!==null)?null:(bridge)} node={q} given={given} col={col} dark={dark}/>
      {/* Pi's read of the question sits BELOW it and INSIDE it, so it never
          comments on a question the reader has not reached. Only before the
          first pick: once the feedback box below has its own Coach reacting
          to the actual answer, keeping this mounted too would just repeat the
          framing. */}
      {/* `coachTip` is what CoachRead renders here, under the ask, so a read
          written for a question is actually shown. */}
      <CoachRead tip={coachTip} answered={sel!==null} dark={dark} col={col} id="oly-mcq"/>
    </div>
    <div style={{position:"relative"}}>
      {hint&&<HintButton hint={hint} dark={dark} accent={col} onOpen={onHintOpen}/>}
    </div>
    <div style={{position:"relative",display:"flex",alignItems:"center",gap:"0.5rem",marginBottom:"0.55rem"}}>
      <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
        letterSpacing:"0.14em",textTransform:"uppercase",color:pal.ink2}}>
        {ok?"Solved":tried.size>0?"Try another":`Pick one of ${options.length}`}
      </span>
      <span style={{flex:1,height:1,background:pal.bdr}}/>
    </div>
    <div style={{position:"relative",display:"grid",gap:"0.65rem",
      gridTemplateColumns:"repeat(auto-fit,minmax(min(255px, 100%), 1fr))"}}>
      {shuffled.map((origIdx,i)=>{
        const opt=options[origIdx]
        const hue=OPT_HUES(dark)[i%4]
          const hueT=OPT_HUES_T(dark)[i%4]
        const isCorrect=i===newCorrect
        const isSelected=sel===i
        const isTried=tried.has(i)
        const isRightPick=isSelected&&isCorrect
        const isWrongPick=(isSelected&&!isCorrect)||isTried
        const dimmed=ok&&!isCorrect   // Dim only once the question is solved. Fading the alternatives after a wrong pick makes them look disabled exactly when the reader should be trying another one.
        let bg=dark?"rgba(255,255,255,0.03)":"#fff",brd=`${hue}55`,txt=pal.ink,fw=600,sh="none"
        if(isRightPick){bg=dark?"rgba(45,90,78,0.24)":"rgba(45,90,78,0.1)";brd="#2D5A4E";txt="#2D5A4E";fw=800;sh="0 6px 20px rgba(45,90,78,0.28)"}
        if(isWrongPick){bg=dark?"rgba(163,45,45,0.22)":"rgba(163,45,45,0.11)";brd="#A32D2D";txt="#A32D2D";sh="0 6px 20px rgba(163,45,45,0.22)"}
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
          style={{padding:"0.95rem clamp(0.62rem, 2.9vw, 1.05rem)",borderRadius:16,border:`2px solid ${brd}`,textAlign:"left",
            fontSize:"1.3rem",lineHeight:1.4,fontWeight:fw,cursor:(ok||isTried)?"default":"pointer",
            background:bg,color:TXT(txt, dark),display:"flex",alignItems:"center",gap:"0.8rem",width:"100%",
            fontFamily:"inherit",boxShadow:sh}}>
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",width:"clamp(30px, 8.4vw, 36px)",height:"clamp(30px, 8.4vw, 36px)",flexShrink:0,
            fontWeight:800,display:"flex",alignItems:"center",justifyContent:"center",borderRadius:12,
            background:isRightPick?"#2D5A4E":isWrongPick?"#A32D2D":`${hue}1f`,
            border:`1.5px solid ${isRightPick?"#2D5A4E":isWrongPick?"#A32D2D":`${hue}80`}`,
            color:(isRightPick||isWrongPick)?"#fff":hueT}}>
            {isRightPick?"✓":isWrongPick?"✗":String.fromCharCode(65+i)}
          </span>
          <span style={{minWidth:0}}>{opt}</span>
        </motion.button>
      })}
    </div>
    {sel!==null&&<motion.div initial={{opacity:0,y:ok?-4:4}} animate={{opacity:1,y:0}} transition={{type:ok?"spring":"tween",stiffness:350,duration:0.35}}
      className="kaus-ansx kaus-cardx" style={{position:"relative",marginTop:"1rem",padding:"1.05rem 1.2rem",borderRadius:12,background:ok?"rgba(45,90,78,0.12)":"rgba(163,45,45,0.1)",border:`2px solid ${ok?"#2D5A4E":"#A32D2D"}`,display:"flex",flexDirection:"column",gap:"0.7rem",boxShadow:ok?"0 6px 22px rgba(45,90,78,0.18)":"0 6px 22px rgba(163,45,45,0.15)"}}>
      <Coach mood={ok?"correct":"wrong"} message={reaction||(ok?"That’s it.":"No, not that one.")} size={36} showBubble={true} autoSpeak dark={dark}/>
      {/* `sel` is the position ON SCREEN after the deal, so it has to be mapped
          back through the order before it can index a source-ordered list. */}
      {!ok && <WrongNote dark={dark}>
        {(wrongNotes && sel!==null && wrongNotes[shuffled[sel]]) || wrongNote}
      </WrongNote>}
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
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700,color:pal.ink2}}>{label||"solved"}</div>
      <div style={{width:34,height:34,borderRadius:"50%",background:`radial-gradient(circle at 35% 30%,${pal.gold},${pal.bronze})`,
        display:"flex",alignItems:"center",justifyContent:"center",fontSize:"1.12rem",
        boxShadow:`0 3px 10px ${pal.gold}55`}}>🏅</div>
    </motion.div>
  )
}

// Pi opened every slide of every other chapter in this app and said nothing
// at all in this one, which read as the app going quiet exactly where it
// should be most excited. Same component as the other modules.
function SlideIntro({ dark, beats }) {
  const [open, setOpen] = useState(false)
  const anchorRef = useRef(null)

  // Every slide the reader has visited stays mounted, hidden with
  // display:none, so Previous keeps the answers. A listener armed on `window`
  // does not care which slide is on screen, so the click that advances is a
  // pointerdown for the slide being left as well: its intro opens while
  // hidden and speaks with priority, interrupting whatever is already
  // talking, and two guides then advance their beats against each other and
  // kill each other's lines, so the box appears, dies mid sentence and comes
  // back.
  //
  // An intro therefore has to know whether it is the one on screen. A slide
  // hidden with display:none has no offsetParent, while a slide merely
  // scrolled past still has one, and that is exactly the distinction needed.
  const onScreen = () => {
    const el = anchorRef.current
    return !!el && el.offsetParent !== null
  }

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

  // If the reader moves on while this intro is still talking, the slide goes
  // display:none but this component stays mounted, so the guide would hold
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

// ── S1: What olympiad mathematics actually is ───────────────────────────
const LOYD_START=[1,2,3,4,5,6,7,8,9,10,11,12,13,15,14,0]
const PUZZLE_SOLVED=[1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,0]

// Every interactive element states, in one short line each: what it lets you
// change, what to watch while you change it, and what it proves. A playground
// that cannot answer the third one is a toy. Three chips, the third carrying
// the weight.

function Oly_S1({next,dark}){
  const pal=P(dark)
  const[guess,setGuess]=useState(null)
  const tally=useSlideTallies()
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
    /* THIS CARD USED TO READ "Nobody hands you the method", with "no worked
       example to copy and no chapter to reread", which is the OLYMPIAD MATHS
       card at the top of this same slide said a second time. The card stays,
       since nothing on this slide may be removed; what it says is the part
       that card does NOT say, and the part that is actually the skill. */
    {icon:"🧩",label:"Being stuck is the work",col:"navy",
     text:"Everywhere else, stuck means you missed a lesson. Here it means you have started. A solver sits in front of a claim that will not move for an hour and does not take it as evidence of anything, which is a habit and not a talent."},
    /* "Elegance is the point" was the paragraph above this row for the second
       time, and that paragraph says it better, with the magic trick and the
       laugh. What it never says is what a short proof BUYS, so this card
       carries that instead. */
    {icon:"✨",label:"A short proof is one you can hold",col:"bronze",
     text:"Three lines fit in your head whole, so you can turn them over and look for the hole yourself. Three pages have to be trusted a paragraph at a time. The hunt for the short path is not showing off, it is the only version you can check without help."},
    /* "65-year" contradicted the 1959 in its own sentence, and a hard count
       of years goes wrong again on its own every birthday. The date below
       carries the age. */
    {icon:"🌍",label:"A worldwide, decades-old obsession",col:"gold",
     text:"Right now, in over 100 countries, people are chasing the exact same rush you’re about to feel, a tradition that goes back to 1959."},
  ]

  return <>
    <SlideIntro dark={dark} beats={[
      { mood:"challenge", eyebrow:"Coach Pi",
        /* WAS "Nobody hands you a method in here. That is not a gap in the
           teaching. That is the subject." This slide already says that twice,
           in the ORDINARY-versus-OLYMPIAD pair and in the card below them, so
           the coach was the third voice saying it and the first thing the
           reader met. It sets the puzzle going instead, and gives nothing
           away about the question under it. */
        text:"Somebody offered a thousand dollars for the puzzle below. Slide the tiles about for a while before you decide whether you want the money." },
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <div className="kaus-eyebrow" style={{display:"flex",alignItems:"center",gap:"0.55rem",marginBottom:"1.3rem"}}>
        <div style={{width:"20px",height:"3px",borderRadius:"2px",background:pal.bronze,flexShrink:0}}/>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,
          color:pal.bronzeT,textTransform:"uppercase",letterSpacing:"0.17em"}}>
          Olympiad Mathematics
        </div>
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.9rem,8vw,2.6rem)",fontWeight:800,
        color:pal.ink,lineHeight:1.2,letterSpacing:"-0.015em",marginBottom:"0.7rem"}}>
        You are not meant to know what to do{" "}
        <span style={{color:pal.goldT}}>when you first read the question.</span>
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
           t:<>Hands you a claim you have never seen and nothing else. No formula to plug in, no procedure to recall, because the whole point is that <em>there isn’t one</em>.</>},
        ].map(({tag,col,icon,t})=>(
          <div key={tag} style={{flex:1,minWidth:230,borderRadius:12,overflow:"hidden",
            border:`2px solid ${col}45`}}>
            <div style={{padding:"0.5rem 0.95rem",background:dark?`${col}18`:`${col}0b`,
              borderBottom:`1px solid ${col}28`,display:"flex",alignItems:"center",gap:"0.5rem",
              fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
              letterSpacing:"0.06em",textTransform:"uppercase",color:TXT(col, dark)}}>
              <span style={{fontSize:"1.12rem"}}>{icon}</span>{tag}
            </div>
            <div style={{padding:"0.75rem 0.95rem",background:dark?"rgba(0,0,0,0.18)":"#fff",
              fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.7}}>
              {t}
            </div>
          </div>
        ))}
      </div>

    </motion.div>

    <motion.div initial={{opacity:0,y:12}} animate={{opacity:1,y:0}} transition={{delay:0.15}}
      className="kaus-cardx" style={{background:dark?`${pal.navy}14`:`${pal.navy}09`,border:`1.5px solid ${pal.navy}35`,
        borderRadius:12,padding:"0.9rem 1.1rem",marginBottom:"1rem"}}>
      {/* The offer, then the board state as two chips, then the question as
          the hero it is. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.72,
        marginBottom:"0.7rem"}}>
        Puzzle-maker Sam Loyd said he had offered <strong style={{color:pal.navyT}}>$1,000</strong>,
        a small fortune at the time, to the first person who could take the sliding-tile puzzle
        below and put it back into perfect numerical order.
      </div>
      {/* Three chips that each take their own line on a phone, one short
          enough to stay a pill and two long enough to wrap: three different
          widths, the icon centred against one line in one and against two
          in the others, and no two of them starting in the same place. On a
          phone they are one stack of equal rows with the icon on the first
          line of each. */}
      <style>{`
        .ol-facts { display:flex; gap:0.45rem; flex-wrap:wrap; margin-bottom:0.75rem; }
        .ol-facts > * { display:inline-flex; align-items:center; border-radius:999px; }
        @media (max-width:620px) {
          .ol-facts { flex-direction:column; align-items:stretch; }
          .ol-facts > * { align-items:flex-start; border-radius:12px; }
        }
      `}</style>
      <div className="ol-facts">
        {[
          {icon:"🔀",t:<>Tiles <b style={{color:pal.navyT,whiteSpace:"nowrap"}}>14 and 15</b> are swapped</>},
          {icon:"✅",t:<>Every other tile already sits where it belongs</>},
          {icon:"⇄",t:<>Slide any tile next to the blank square</>},
        ].map(({icon,t},i)=>(
          <span key={i} style={{gap:"0.5rem",
            padding:"0.45rem 0.85rem",fontFamily:"'Fraunces',serif",
            fontSize:"1.2rem",color:pal.ink,lineHeight:1.4,
            border:`1.5px solid ${pal.navy}45`,background:dark?"rgba(0,0,0,0.2)":"#fff"}}>
            <span style={{fontSize:"1.12rem",flexShrink:0}}>{icon}</span>{t}
          </span>
        ))}
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",fontWeight:800,
        color:pal.navyT,lineHeight:1.35}}>
        Can you win the prize?
      </div>
    </motion.div>

    {guess===null&&<motion.div initial={{opacity:0}} animate={{opacity:1}} style={{display:"flex",gap:"0.7rem",marginBottom:"1rem"}}>
      <motion.button whileHover={{y:-2}} whileTap={{scale:0.97}}
        onClick={()=>{setGuess(true);tally.mark("prize",false,true);coachSay("challenge","Good. Thousands of people were sure of that too, and Loyd kept his money. Go and find the move.")}}
        style={{flex:1,padding:"0.75rem",background:pal.card,border:`2px solid ${pal.bdr}`,borderRadius:12,
          color:pal.ink,fontFamily:"'DM Mono',monospace",fontWeight:700,cursor:"pointer"}}>Yes, I can solve it</motion.button>
      <motion.button whileHover={{y:-2}} whileTap={{scale:0.97}}
        onClick={()=>{setGuess(false);tally.mark("prize",true,true);coachSay("exploring","Then say what makes it impossible, because ‘I tried and failed’ is not a reason. There is a quantity in here that never changes.")}}
        style={{flex:1,padding:"0.75rem",background:pal.card,border:`2px solid ${pal.bdr}`,borderRadius:12,
          color:pal.ink,fontFamily:"'DM Mono',monospace",fontWeight:700,cursor:"pointer"}}>No, it’s impossible</motion.button>
    </motion.div>}

    {guess!==null&&<motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
        style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink2,lineHeight:1.65,
          marginBottom:"0.9rem",fontStyle:"italic"}}>
        {guess?"Take your time. Slide a few tiles before you call it. Thousands of people in 1880 were exactly this confident.":
          "Right, and instinct is not proof. Slide a few tiles anyway, then read the one idea that settles it for good."}
      </motion.div>}

      <div style={{display:"flex",flexDirection:"column",alignItems:"center",marginBottom:"0.9rem"}}>
        <div style={{borderRadius:12,overflow:"hidden",padding:12,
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
              {/* THE PUZZLE COULD ONLY BE PLAYED WITH A MOUSE. Fifteen tiles
                  carrying nothing but onClick, on the first screen of the
                  chapter, and sliding them is the whole invitation: the
                  slide asks whether you can win Sam Loyd's thousand dollars
                  and then hands you the board. A tile is a button, so it
                  takes the role, a stop in the tab order, Enter and Space,
                  and a name that says which tile it is and whether it can
                  move from where it stands. The ones with nowhere to go are
                  aria-disabled rather than skipped, because a keyboard
                  reader walking the board is entitled to find them.
                  A TILE THAT CANNOT MOVE MUST NOT PRETEND IT CAN either:
                  thirteen of the fifteen have nowhere to go at any moment,
                  and the lesson of the slide is exactly that most of the
                  board is stuck. Lifting under the cursor, pressing under
                  the click and showing a hand would teach the opposite, so
                  the hover, the tap and the cursor all wait for a gap. */}
              const canMove = Math.abs(r-br)+Math.abs(c-bc)===1
              return <motion.div key={val} layout
                role="button" tabIndex={canMove?0:-1} aria-disabled={canMove?undefined:true}
                aria-label={`Tile ${val}${canMove?", slide it into the gap":", it has nowhere to go"}`}
                onKeyDown={e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();e.stopPropagation();slide(val)}}}
                transition={{type:"spring",stiffness:500,damping:32,
                  boxShadow:{duration:1.9,repeat:Infinity,ease:"easeInOut"}}}
                animate={movable?{boxShadow:[`0 2px 6px rgba(0,0,0,0.25)`,`0 0 0 7px ${pal.gold}44`,`0 2px 6px rgba(0,0,0,0.25)`]}:{}}
                whileHover={canMove?{scale:1.08,boxShadow:"0 4px 12px rgba(0,0,0,0.35)"}:{}}
                whileTap={canMove?{scale:0.92}:{}}
                onClick={()=>slide(val)}
                style={{position:"absolute",width:TILE,height:TILE,
                  top:r*(TILE+GAP),left:c*(TILE+GAP),
                  display:"flex",alignItems:"center",justifyContent:"center",
                  borderRadius:6,cursor:canMove?"pointer":"default",userSelect:"none",
                  background:solved?pal.goldF:(inPlace?(dark?`${pal.goldF}30`:`${pal.goldF}22`):pal.navyF),
                  color:TXT(solved?"#fff":(inPlace?pal.gold:"#fff"), dark),
                  border:inPlace&&!solved?`2px solid ${pal.gold}`:"none",
                  fontFamily:"'DM Mono',monospace",fontWeight:700,fontSize:"1.2rem",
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
            fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
            letterSpacing:"0.08em",textTransform:"uppercase",color:pal.navyT,
            background:dark?`${pal.navy}22`:`${pal.navy}12`,border:`1.5px solid ${pal.navy}`,
            borderRadius:20,padding:"0.4rem 0.95rem"}}>
          <motion.span animate={{x:[0,5,0]}} transition={{duration:1.5,repeat:Infinity,ease:"easeInOut"}}
            style={{display:"inline-block"}}>⇄</motion.span>
          Slide a tile
        </motion.div>}
        <div style={{display:"flex",gap:"0.7rem",alignItems:"center",marginTop:"0.7rem"}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,color:pal.ink2}}>
            {moves} move{moves===1?"":"s"}
          </div>
          <motion.button whileHover={{y:-1}} whileTap={{scale:0.97}} onClick={resetPuzzle}
            style={{padding:"0.6rem 0.9rem",minHeight:44,background:"none",border:`1.5px solid ${pal.bdr}`,
              borderRadius:6,color:pal.ink2,fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",
              cursor:"pointer"}}>↺ Reset to 1880</motion.button>
        </div>
      </div>

      {/* The button sits on the same screen as the yes-or-no above it, so its
          label cannot carry the verdict: naming the tool, parity, says what
          opens without saying which of the two buttons was right. */}
      {!revealed&&<motion.button whileHover={{y:-2}} whileTap={{scale:0.97}} onClick={()=>{setRevealed(true);coachSay?.("thinking","One fact, and this puzzle closes for good.")}}
        style={{width:"100%",padding:"0.8rem",background:pal.navyF,border:"none",borderRadius:12,
          color:"#fff",fontFamily:"'DM Mono',monospace",fontWeight:700,cursor:"pointer",marginBottom:"1rem"}}>
        Show the parity argument →
      </motion.button>}

      {/* Each of these two term cards says what it counts and which slides
          move it, so the panel names TWO different quantities rather than one
          thing twice, and "two clocks, one rhythm" is readable before the
          argument below leans on it. */}
      {revealed&&<Insight dark={dark} col={pal.navy} title="Two clocks, one rhythm"
        terms={[
          {sym:"blank’s row",desc:"which row the empty square sits in, odd or even. A sideways slide leaves it alone; an up-or-down slide flips it.",accent:pal.gold},
          {sym:"tile order",desc:"how many pairs of tiles sit in the wrong order, odd or even. Flipped by exactly the same slides, and by no others.",accent:pal.bronze},
        ]}>
        <div style={{background:dark?`${pal.gold}12`:`${pal.gold}0a`,borderRadius:12,
          padding:"0.8rem 1rem",marginBottom:"1.05rem",fontStyle:"italic",color:pal.ink2}}>
          Because the blank always comes home to the bottom row, its parity has to match where
          it started, and since the two clocks move together,{" "}
          <strong style={{color:pal.navyT,fontStyle:"normal"}}>the tile order’s parity is forced
          to match too</strong>.
        </div>
        At the start, tiles 14 and 15 are swapped, a single pair out of order, an{" "}
        <strong style={{color:pal.goldT}}>odd</strong> count. The solved arrangement has zero
        pairs out of order, <strong style={{color:pal.navyT}}>even</strong>. Odd can never
        become even, not in one move, not in a million.{" "}
        <strong style={{color:pal.navyT}}>Loyd’s $1,000 was never claimed, and it never could
        be. ∎</strong>
        <br/><br/>
        This is your first taste of a move that resurfaces constantly in olympiad mathematics:
        find something that provably can’t change while everything else is in motion, an{" "}
        <strong style={{color:pal.goldT}}>invariant</strong>, and let that fixed point do the
        proving for you, instantly, for every possible case, without checking a single one by{" "}
        {/* THE COMMENT BELOW SITS INSIDE THE SENTENCE, so the line above ends
            with {" "}: without it the page printed "one byhand".
            AND IT STOPS THERE. The two lines that used to close this said the
            reader would meet the move again later and build one in the final
            capstone, which is a note about the running order arriving in the
            same breath as the chapter's first real idea. The idea is the
            thing worth landing; where it turns up next is the chapter's
            business and not the reader's. */}
        hand.
      </Insight>}

    {/* THE MANIFESTO USED TO COME FIRST. Four hundred words on what
        olympiad mathematics is, what it tests, why a proof can be called
        beautiful and what the training is worth, and only then the 15
        puzzle, which is the one thing on the chapter's opening page a reader
        can actually try. It is the wrong way round: "obvious once you see
        it, invisible until you do" is a claim while it is read and a fact
        once the reader has spent five minutes failing to swap two tiles and
        then been shown the parity argument. So the puzzle opens the chapter
        and the manifesto follows it, as the description of what just
        happened to them. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",fontWeight:700,
        color:pal.ink,lineHeight:1.4,marginBottom:"0.9rem",letterSpacing:"-0.01em"}}>
        You are not being tested on what you{" "}
        <span style={{color:pal.ink2}}>remember</span>. You are being tested on what you{" "}
        <span style={{color:pal.goldT}}>notice</span>.
      </div>

      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
        color:pal.ink,lineHeight:1.78,marginBottom:"1rem"}}>
        A four-line proof can land like a{" "}
        <strong style={{color:pal.goldT}}>magic trick</strong>: you laugh, then think{" "}
        <em>of course</em>. That is why people who do this for a living call a proof{" "}
        <strong style={{color:pal.navyT}}>beautiful</strong>. Not complicated.{" "}
        <strong style={{color:pal.navyT}}>Obvious once you see it, invisible until you do</strong>.
      </div>
    <div style={{marginBottom:"1.2rem"}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
        color:pal.ink2,textTransform:"uppercase",letterSpacing:"0.1em",marginBottom:"0.6rem"}}>
        ✦ What makes it special
      </div>
      {SPARKS.map((s,i)=>{
        const c=pal[s.col]
        return <motion.div key={i} initial={{opacity:0,y:10}} animate={{opacity:1,y:0}}
          transition={{delay:0.08*i,duration:0.4}}
          style={{background:dark?`linear-gradient(135deg,${c}18,${c}08)`:`linear-gradient(135deg,${c}12,${c}05)`,
            borderTop:`1.5px solid ${c}38`,borderRight:`1.5px solid ${c}38`,borderBottom:`1.5px solid ${c}38`,borderLeft:`5px solid ${c}`,
            borderRadius:12,padding:"0.85rem 1rem",marginBottom:"0.55rem",
            display:"flex",gap:"0.8rem",alignItems:"flex-start"}}>
          <motion.span animate={{scale:[1,1.15,1]}} transition={{duration:2.4,repeat:Infinity,repeatDelay:1.4,delay:0.3*i}}
            style={{fontSize:"1.4rem",flexShrink:0,lineHeight:1}}>{s.icon}</motion.span>
          <div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:700,color:TXT(c, dark),
              marginBottom:"0.35rem",lineHeight:1.3}}>{s.label}</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.65}}>
              {s.text}
            </div>
          </div>
        </motion.div>
      })}
    </div>

    {/* The claim about what the training is worth leads; the hand-off to the
        puzzle is demoted to support. */}
    <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:700,color:pal.ink,
      lineHeight:1.5,marginBottom:"0.5rem"}}>
      What it trains, underneath the medals, is an instinct that{" "}
      <span style={{color:pal.goldT}}>doesn’t switch off when the test ends</span>: the habit of
      hunting for hidden structure inside any hard problem, in any field, for the rest of your life.
    </div>
    <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:600,color:pal.ink,lineHeight:1.75,
      marginBottom:"1rem"}}>
      You used it a minute ago, on the tiles. Nobody told you to count anything, and the
      prize was safe the whole time.
    </div>

    <SlideVerdict dark={dark}/>
    {revealed&&<Next dark={dark} onClick={next} label="Four countries, one map →"/>}
  </>
}

const AREAS=[
  {key:"algebra",name:"Algebra",icon:"𝑓(𝑥)",col:"gold",
   hook:"Squeeze it. Don’t solve it.",
   blurb:"School algebra isolates x. Olympiad algebra bounds it, compares it, and forces equality between expressions that look nothing alike, using a small toolkit that reappears everywhere you look.",
   chips:["AM-GM","Cauchy-Schwarz","Functional Equations"],
   teaser:"For any three numbers a, b and c, positive or not: a²+b²+c² can never be smaller than ab+bc+ca. However you pick them, the inequality holds, and the whole reason is that a square is never negative. The algebra stop is where that one fact starts paying."},
  {key:"geometry",name:"Geometry",icon:"△",col:"navy",
   hook:"One diagram, ninety degrees of certainty.",
   blurb:"Almost no coordinates, almost no trigonometry, just angle-chasing around circles, triangles, and quadrilaterals, link by link, until the thing you’re asked to prove turns out to have been forced all along.",
   chips:["Angle-Chasing","Inscribed Angle Theorem","Thales’ Theorem"],
   teaser:"Draw a circle and pick a diameter, a straight line through the centre, touching both edges. Pick any third point elsewhere on the circle and connect it to both ends of the diameter. However you chose that point, the angle you get is always exactly a right angle."},
  {key:"numbertheory",name:"Number Theory",icon:"ℤ",col:"bronze",
   hook:"The 2,300-year-old branch.",
   blurb:"Questions about whole numbers, remainders, and divisibility, reasoned out with modular arithmetic until a claim about infinitely many integers collapses into a small, exhaustible handful of cases.",
   chips:["Modular Arithmetic","Euclid’s Proof","Divisibility"],
   teaser:"There is no largest prime number. However far you count, one more is always waiting beyond the last one you’ve found, a fact Euclid proved in a few lines, over two thousand years ago."},
  {key:"combinatorics",name:"Combinatorics",icon:"⚄",col:"silver",
   hook:"Counting your way to certainty.",
   blurb:"No calculus, often no formulas at all, just structure, and two signature moves that turn an overwhelming space of possibilities into a single guaranteed, checkable fact.",
   chips:["Pigeonhole","Invariants","Extremal Principle"],
   teaser:"Scatter any five points inside a square one unit wide. Two of them are always closer together than you would like, and the bound is the same every time, whatever you do with the other three. Nothing is measured to get there: the argument counts, and counting is enough."},
]

// ── S2: The four pillars, a map of the territory ─────────────────────────
function Oly_S2({next,dark}){
  const pal=P(dark)
  // A SET, NOT ONE KEY. These were an exclusive accordion, so opening the
  // next territory unmounted the one just read, taking its blurb, its three
  // chips and its worked taster off the page.
  const[open,setOpen]=useState(()=>new Set())
  const[ans,setAns]=useState(null)
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"})},[])
  useEffect(()=>{return piPresence("exploring",8000)},[])

  return <>
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:"Four territories, and about six ideas that keep turning up in all of them. Learn the six and you can already make a dent." },
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <div className="kaus-eyebrow" style={{display:"flex",alignItems:"center",gap:"0.55rem",marginBottom:"1.3rem"}}>
        <div style={{width:"20px",height:"3px",borderRadius:"2px",background:pal.bronze,flexShrink:0}}/>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,
          color:pal.bronzeT,textTransform:"uppercase",letterSpacing:"0.17em"}}>
          The Map
        </div>
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.9rem,8vw,2.6rem)",fontWeight:800,
        color:pal.ink,lineHeight:1.2,letterSpacing:"-0.015em",marginBottom:"0.7rem"}}>
        Every problem lives in one of four countries.
      </div>
      {/* The four names that are the entire point of the slide are four
          objects, colour matched to the cards below, and the instruction sits
          under them as a support line. */}
      {/* THE THREAD: one quiet line saying where the reader has just come from.
          Every chapter wears the same shape for it, so it reads as a hand-off
          rather than as the first sentence of the lesson. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.24rem,4vw,1.34rem)",
        fontWeight:500,color:pal.ink,lineHeight:1.6,
        marginTop:"0.75rem",marginBottom:"1rem",
        padding:"0.85rem 1rem",borderRadius:14,
        borderLeft:`5px solid ${pal.sand}`,
        background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>
        A claim and nothing else: that is the whole genre, and it sounds like it could be about
        anything at all. It is not.
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
        color:pal.ink,lineHeight:1.78,marginBottom:"0.7rem"}}>
        Thousands of olympiad problems exist, on every subject imaginable, but almost all of them
        sort into just <strong style={{color:pal.navyT}}>four territories</strong>. Every major
        competition, the IMO included, draws from all four, year after year.
      </div>
      <div style={{display:"flex",gap:"0.45rem",flexWrap:"wrap",marginBottom:"0.7rem"}}>
        {AREAS.map(a=>{
          const c=pal[a.col]
          return <span key={a.key} style={{display:"inline-flex",alignItems:"center",gap:"0.5rem",
            padding:"0.45rem 0.9rem",borderRadius:999,fontFamily:"'DM Mono',monospace",
            fontSize:"1.2rem",fontWeight:800,color:TXT(c, dark),
            border:`1.5px solid ${c}`,background:dark?`${c}16`:`${c}0b`}}>
            <span style={{fontSize:"1.12rem"}}>{a.icon}</span>{a.name}
          </span>
        })}
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
        color:pal.ink,lineHeight:1.7,marginBottom:"1rem"}}>
        Tap one. Each opens with a real claim, not a definition.
      </div>
    </motion.div>

    <div style={{display:"flex",flexDirection:"column",gap:"0.6rem",marginBottom:"1.1rem"}}>
      {AREAS.map(a=>{
        const c=pal[a.col]
        const isOpen=open.has(a.key)
        return <motion.div key={a.key} layout style={{borderRadius:12,overflow:"hidden",
          border:`1.5px solid ${isOpen?c+"70":pal.bdr}`,
          boxShadow:isOpen?`0 8px 24px ${c}28`:"none"}}>
          <motion.button whileHover={{opacity:0.92}} whileTap={{scale:0.995}} onClick={()=>setOpen(p=>{const n=new Set(p); isOpen?n.delete(a.key):n.add(a.key); return n})}
            style={{width:"100%",textAlign:"left",padding:"0.85rem 1.05rem",
              background:isOpen?(dark?`linear-gradient(135deg,${c}22,${c}0c)`:`linear-gradient(135deg,${c}18,${c}08)`):pal.card,
              border:"none",cursor:"pointer",display:"flex",alignItems:"center",gap:"0.9rem"}}>
            <motion.div animate={isOpen?{rotate:[0,-8,8,-4,0],scale:1.08}:{rotate:0,scale:1}}
              transition={{duration:0.5}}
              style={{width:42,height:42,borderRadius:12,flexShrink:0,
                background:`radial-gradient(circle at 32% 28%,${c},${c}99)`,
                display:"flex",alignItems:"center",justifyContent:"center",fontFamily:"'DM Mono',monospace",
                fontSize:"1.2rem",fontWeight:700,color:"#fff",boxShadow:`0 3px 10px ${c}55`}}>{a.icon}</motion.div>
            <div style={{flex:1,minWidth:0}}>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,color:pal.ink}}>{a.name}</div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700,
                color:TXT(isOpen?c:pal.ink2, dark),marginTop:"0.2rem",transition:"color 0.2s"}}>
                {a.hook}
              </div>
            </div>
            <motion.div animate={{rotate:isOpen?180:0}} style={{fontSize:"1.12rem",color:TXT(c, dark),flexShrink:0,fontWeight:700}}>▾</motion.div>
          </motion.button>
          {isOpen&&<motion.div initial={{opacity:0,height:0}} animate={{opacity:1,height:"auto"}}
            transition={{duration:0.25}} style={{padding:"0 1.05rem 1.1rem"}}>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.7,marginBottom:"0.75rem"}}>
              {a.blurb}
            </div>
            <div style={{display:"flex",flexWrap:"wrap",gap:"0.5rem",marginBottom:"0.85rem"}}>
              {a.chips.map((chip,ci)=>(
                <motion.span key={chip} initial={{opacity:0,scale:0.8}} animate={{opacity:1,scale:1}}
                  transition={{delay:0.06*ci,type:"spring",stiffness:400,damping:20}}
                  style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700,color:"#fff",
                    background:whiteOn(c),borderRadius:999,padding:"0.38rem 0.95rem",letterSpacing:"0.02em"}}>
                  {chip}
                </motion.span>
              ))}
            </div>
            <motion.div initial={{opacity:0,scale:0.96,y:6}} animate={{opacity:1,scale:1,y:0}} transition={{delay:0.15,type:"spring",stiffness:280,damping:22}}
              className="kaus-cardx" style={{background:dark?`linear-gradient(135deg,${c}30,${c}0c)`:`linear-gradient(135deg,${c}22,${c}09)`,
                borderTop:`2px solid ${c}55`,borderRight:`2px solid ${c}55`,borderBottom:`2px solid ${c}55`,borderLeft:`5px solid ${c}`,borderRadius:12,padding:"1rem 1.15rem",
                boxShadow:dark?`0 6px 20px ${c}25`:`0 6px 18px ${c}1c`}}>
              <div style={{display:"flex",alignItems:"center",gap:"0.5rem",marginBottom:"0.5rem"}}>
                <motion.span animate={{rotate:[0,15,-10,0],scale:[1,1.25,1]}}
                  transition={{duration:2.2,repeat:Infinity,repeatDelay:1.2}}
                  style={{fontSize:"1.2rem",display:"inline-block"}}>★</motion.span>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,color:TXT(c, dark),
                  textTransform:"uppercase",letterSpacing:"0.1em"}}>A taste of the problem</div>
              </div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.7,fontWeight:500}}>
                {a.teaser}
              </div>
            </motion.div>
          </motion.div>}
        </motion.div>
      })}
    </div>

    <motion.div initial={{opacity:0,y:10}} animate={{opacity:1,y:0}}
      className="kaus-cardx" style={{background:dark?`${pal.navy}14`:`${pal.navy}09`,border:`1.5px solid ${pal.navy}35`,
        borderRadius:12,padding:"0.9rem 1.1rem",marginBottom:"1rem"}}>
      {/* THE SAME TWELVE NAMES, A SECOND TIME. Each of the four territory
          cards above already carries its own techniques as chips, and this
          block dealt four of them out again as rows. A reader who has just
          opened all four cards meets Pigeonhole, modular arithmetic, AM-GM
          and the inscribed angle theorem twice on one screen, and the second
          telling adds nothing but the territory they were already filed
          under. The sentence that frames them is worth keeping; the rows are
          not. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:700,
        color:pal.ink,lineHeight:1.5,marginBottom:"0.75rem"}}>
        A handful of ideas recur so often they become a{" "}
        <span style={{color:pal.navyT}}>shared vocabulary</span> among competitors, whichever
        country the problem belongs to.
      </div>
      <div className="kaus-prose" style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
        color:pal.ink,lineHeight:1.75}}>
        Learn <strong style={{color:pal.navyT}}>those few well</strong> and you can already make a
        dent in problems from all four countries.
      </div>
    </motion.div>

    {/* The prompt leads with the claim as its own object and asks its
        question on a separate emphasised line, the topic pill names what is
        being tested rather than defaulting to "Check the idea", Pi opens with
        the actual sorting rule, and the explanation carries the one line
        worth taking forward. */}
    <MCQ dark={dark}
      topic="Sorting by what it is about"
      flavour="quick"
      accent={pal.navy}
      coachTip="Read the nouns, not the difficulty. What kind of object does the claim actually talk about?"
      q={<>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",fontWeight:800,
          color:pal.navyT,lineHeight:1.35,marginBottom:"0.5rem"}}>
          Show that 2ⁿ + 1 is never a multiple of 7.
        </div>
        <div style={{fontSize:"1.2rem",fontWeight:700,color:pal.ink,lineHeight:1.5}}>
          Which of the four countries is this problem from?
        </div>
      </>}
      options={["Number theory","Algebra","Geometry","Combinatorics"]}
      wrongNotes={[
        null,
        "There is an unknown in there, and that is not enough to make it algebra. The question is about divisibility by 7, which is a question about whole numbers and their remainders.",
        "Nothing here is a shape, a length or an angle. The objects in the sentence are integers and a divisor.",
        "Nothing is being counted or arranged. A single expression is being asked what remainder it can leave, which is the number theorist’s question.",
      ]}
      correct={0}
      explanation={<>
        Every object in that sentence is a whole number, and what it asks about is divisibility.
        That is what sorts it, and not whether it looks hard.
        <ExFacts dark={dark} accent={pal.navy} items={[
          { term:"Powers of 2, the number 7, the word multiple", read:"are all whole numbers and a divisibility question, which is number theory and nothing else." },
          { term:"The other three countries", read:"would have handed you an expression to bound, a figure to measure, or a set of things to count." },
        ]}/>
      </>}
      takeaway={<>Sort a problem by the objects it talks about and the tools come with the
        country. Sorting by how hard it looks tells you nothing you can use.</>}
      hint="Ignore the difficulty and list the nouns. Powers of two, the number 7, and the word multiple: what kind of object is every one of them?"
      onAnswer={v=>{if(v){setAns(true)}}}
    />
    {ans&&<>
    <SlideVerdict dark={dark}/>
    <Next dark={dark} onClick={next} label="The best way to cut ten in two →"/>
    </>}
  </>
}

// ── S3: Algebra, a taste ──────────────────────────────────────────────────
// The two playgrounds in this slide share only the pointer maths below:
// turning a touch into a fraction of a track is mechanics, not teaching, and
// writing it out twice would be the duplication that actually costs
// something. Neither playground asks for a typed number.
//
// WHAT THIS HOOK DOES NOT GIVE YOU IS A KEYBOARD. It returns pointer
// handlers and nothing else, which is correct: the keys belong to the value,
// and only the call site knows what the value is, what it steps by and how to
// say it out loud. Both call sites below therefore spread sliderKeys and
// sliderAria onto the same element, exactly as src/components/sliderA11y.js
// documents. Without them these two bars were the only controls in the
// chapters a reader without a mouse could not move at all.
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
// Option order. Every question in the app deals its options once per mount so
// the answer is not sitting in the same position for every reader. These two
// slides hold their options as objects keyed by a string, and every comparison
// reads that key rather than a position, so dealing the array itself is the
// whole fix.
function useDealt(build) {
  return useState(() => {
    const a = build()
    for (let i=a.length-1; i>0; i--) { const j=Math.floor(Math.random()*(i+1)); [a[i],a[j]]=[a[j],a[i]] }
    return a
  })[0]
}

// AN ARGUMENT WITH ITS JOINTS SHOWING.
//
// This is the shape every long reasoning block in the project gets turned
// into. A paragraph of five linked sentences prints, on a phone, as twenty to
// thirty rendered lines, and a reader who loses their place in it has lost
// the argument too: there is nothing in a block to lose your place AGAINST.
// The links were always there in the prose, in the ands and the sos; all this
// does is draw them.
//
// Top row: what case this is and where it ends up, so the answer can be taken
// without the argument. Then one numbered link per step, because here the
// ORDER is the proof and not a list of facts. An optional coda carries the
// line that is worth keeping after the proof is over, under its own name.
// `bare` is for the case where this already sits inside a card that has its
// own label, border and wash: a second box drawn inside the first one says
// nothing and costs 27px of the line on a phone, which is three characters a
// line of the argument it was meant to frame.
function StepChain({dark,col,label,verdict,steps=[],coda,bare=false}){
  const pal=P(dark)
  const t=TXT(col, dark)
  return <div style={bare?{minWidth:0}:{minWidth:0,padding:"0.62rem 0.85rem 0.72rem",
    borderRadius:12,borderLeft:`4px solid ${col}`,background:dark?`${col}12`:`${col}08`}}>
    {(label||verdict)&&<div style={{display:"flex",alignItems:"baseline",gap:"0.45rem",
      flexWrap:"wrap",marginBottom:"0.42rem"}}>
      {label&&<span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:800,
        color:t,letterSpacing:"0.02em"}}>{label}</span>}
      {verdict&&<>
        <span aria-hidden="true" style={{color:`${col}aa`,fontSize:"0.9rem"}}>▸</span>
        <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
          letterSpacing:"0.11em",textTransform:"uppercase",color:t}}>{verdict}</span>
      </>}
    </div>}
    {steps.filter(Boolean).map((st,i)=>(
      <div key={i} style={{display:"flex",gap:"0.42rem",alignItems:"flex-start",
        marginTop:i?"0.46rem":0}}>
        <span aria-hidden="true" style={{flexShrink:0,marginTop:"0.3rem",width:17,height:17,
          borderRadius:"50%",background:`${col}2a`,border:`1.5px solid ${col}7a`,color:t,
          fontFamily:"'DM Mono',monospace",fontSize:"max(12.4px, 0.76rem)",fontWeight:800,
          display:"flex",alignItems:"center",justifyContent:"center",lineHeight:1}}>{i+1}</span>
        <div className="kaus-prose" style={{minWidth:0,fontFamily:"'Fraunces',serif",
          fontSize:"1.3rem",color:pal.ink,lineHeight:1.65}}>{st}</div>
      </div>
    ))}
    {coda&&<div style={{marginTop:"0.62rem",paddingTop:"0.58rem",
      borderTop:`1px solid ${col}33`,minWidth:0}}>
      {coda.k&&<div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",fontWeight:800,
        letterSpacing:"0.11em",textTransform:"uppercase",color:t,marginBottom:"0.28rem"}}>{coda.k}</div>}
      <div className="kaus-prose" style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
        color:pal.ink,lineHeight:1.65}}>{coda.read}</div>
    </div>}
  </div>
}

function ProofStep({dark,col,n,label,children}){
  const pal=P(dark)
  // The badge and the label sit on a row of their own. Beside the text they
  // took 70px off a 300px card and the body came out at twenty-six characters
  // a line, which is a column, not a paragraph.
  return <div style={{minWidth:0,padding:"0.8rem 0.95rem",borderRadius:12,marginTop:"0.7rem",
    background:dark?`${col}12`:`${col}0a`,border:`1.5px solid ${col}3a`}}>
    <div style={{display:"flex",alignItems:"center",gap:"0.55rem",marginBottom:"0.4rem"}}>
      <div aria-hidden="true" style={{flexShrink:0,width:24,height:24,borderRadius:"50%",
        background:col,color:"#fff",fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",
        fontWeight:800,display:"flex",alignItems:"center",justifyContent:"center"}}>{n}</div>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.96rem",fontWeight:800,
        letterSpacing:"0.1em",textTransform:"uppercase",color:TXT(col, dark),
        minWidth:0}}>{label}</div>
    </div>
    <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
      lineHeight:1.8}}>{children}</div>
  </div>
}

// A hairline with four words on it, for the moment an argument starts over
// with the same shape on a different object. It is a rule the eye can rest
// on, which is the whole reason it is there rather than another paragraph.
function ProofTurn({dark,col,children}){
  return <div style={{display:"flex",alignItems:"center",gap:"0.7rem",
    marginTop:"1.25rem",marginBottom:"0.15rem"}}>
    <div style={{flex:1,height:1,background:`${col}44`}}/>
    {/* flexShrink was 0, so a four-word rule could not give way and pushed
        the page 9px wider than a 320px phone. The hairlines either side are
        what must give first, but only once the words themselves have run out
        of room, so the label shrinks and wraps and stays centred. */}
    <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
      letterSpacing:"0.12em",textTransform:"uppercase",color:TXT(col, dark),
      minWidth:0,textAlign:"center",lineHeight:1.35}}>{children}</div>
    <div style={{flex:1,height:1,background:`${col}44`}}/>
  </div>
}

// THE SAME HAIRLINE, PRESSABLE. olympiad-mathematics/5 was the one slide in
// the app over the 4,800px height alarm, at 5,097, and the reason is that it
// carries two complete proofs and two interactive boards: the five points in
// a square, then the same argument again as a party of six. Nothing on it is
// padding, so there was no 300px of slack to reclaim, and cutting a word was
// not on the table. What the slide's own prose already says is "watch the
// same idea do its work somewhere simpler first", so the second costume now
// waits behind the turn that announces it. Every word and the order are
// untouched; the reader arrives at one argument instead of two.
function ProofTurnOpen({dark,col,open,onOpen,children}){
  return <div style={{display:"flex",alignItems:"center",gap:"0.7rem",
    marginTop:"1.25rem",marginBottom:"0.15rem"}}>
    <div style={{flex:1,height:1,background:`${col}44`}}/>
    <motion.button whileHover={{opacity:0.9}} whileTap={{scale:0.99}}
      onClick={open?undefined:onOpen} aria-expanded={open}
      style={{background:"none",border:"none",padding:"0.3rem 0.2rem",minWidth:0,
        cursor:open?"default":"pointer",display:"flex",alignItems:"center",gap:"0.45rem",
        fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
        letterSpacing:"0.12em",textTransform:"uppercase",color:TXT(col, dark),
        textAlign:"center",lineHeight:1.35}}>
      <span style={{minWidth:0}}>{children}</span>
      <motion.span animate={{rotate:open?180:0}} style={{flexShrink:0,fontWeight:700}}>▾</motion.span>
    </motion.button>
    <div style={{flex:1,height:1,background:`${col}44`}}/>
  </div>
}

function Insight({dark,col,title,terms,children}){
  const pal=P(dark)
  const c=col||pal.navy
  return <motion.div initial={{opacity:0,y:12}} animate={{opacity:1,y:0}} transition={{duration:0.4}}
    className="kaus-cardx" style={{borderRadius:12,marginBottom:"1.3rem",background:pal.card,
      borderTop:`1.5px solid ${c}38`,borderRight:`1.5px solid ${c}38`,borderBottom:`1.5px solid ${c}38`,borderLeft:`5px solid ${c}`,
      boxShadow:dark?"0 4px 22px rgba(0,0,0,0.35)":"0 4px 18px rgba(0,0,0,0.07)",
      padding:"1.35rem 1.5rem"}}>
    {title&&<div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:700,
      color:TXT(c, dark),lineHeight:1.3,marginBottom:terms?"1rem":"0.8rem"}}>{title}</div>}
    {terms&&<div style={{display:"flex",gap:"1.8rem",flexWrap:"wrap",
      marginBottom:"1.05rem",paddingBottom:"1.05rem",borderBottom:`1px solid ${c}25`}}>
      {terms.map(({sym,desc,accent})=>(
        <div key={sym} style={{maxWidth:230}}>
          <div style={{display:"flex",alignItems:"center",gap:"0.45rem",marginBottom:"0.3rem"}}>
            {accent&&<span style={{width:9,height:9,borderRadius:"50%",background:accent,flexShrink:0}}/>}
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.4rem",color:pal.ink,fontWeight:800}}>{sym}</span>
          </div>
          {/* A term's description is the definition of the object named above
              it, which is substance, not a caption. */}
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
            color:pal.ink2,lineHeight:1.6}}>{desc}</div>
        </div>
      ))}
    </div>}
    <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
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
  const tally=useSlideTallies()
  const beliefOpts=useDealt(()=>[
    {k:"flat",t:"Not much. Every cut of 10 lands on roughly the same product."},
    {k:"capped",t:"It climbs to a best cut and falls away again. The sum 10 alone decides how high it ever gets."},
    {k:"nolimit",t:"It keeps climbing the more lopsided the cut gets. Nothing caps it."},
  ])
  const[claimed,setClaimed]=useState(null)
  const[grabbed,setGrabbed]=useState(false)
  const split=useDragFraction(
    f=>setCut(Math.min(SUM-0.4,Math.max(0.4,Math.round(f*SUM*20)/20))),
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
  // Named, because the keyboard drives the same landing as the pointer: one
  // function, two ways in, and the magnet and the discovery below belong to
  // both of them.
  const applyBFrac=f=>{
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
  }
  const bDrag=useDragFraction(applyBFrac,()=>setBGrabs(n=>n+1))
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
        ? "Your call held. Twenty-five is the most a sum of ten has to give, and that ceiling has a name."
        : "The curve has a top, and the sum you were handed put it there before you chose anything. That ceiling has a name.")
  }

  return <>
    <SlideIntro dark={dark} beats={[
      { mood:"thinking", eyebrow:"Coach Pi",
        text:"The sum is pinned at ten and the cut is yours. Before you drag anything, decide what you think the product is allowed to do." },
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <div className="kaus-eyebrow" style={{display:"flex",alignItems:"center",gap:"0.55rem",marginBottom:"1.3rem"}}>
        <div style={{width:"20px",height:"3px",borderRadius:"2px",background:pal.bronze,flexShrink:0}}/>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,
          color:pal.bronzeT,textTransform:"uppercase",letterSpacing:"0.17em"}}>
          Area 1 of 4 · Algebra
        </div>
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.9rem,8vw,2.6rem)",fontWeight:800,
        color:pal.ink,lineHeight:1.2,letterSpacing:"-0.015em",marginBottom:"0.7rem"}}>
        Fixed sum, greedy product.
      </div>
      {/* The rule of the game, which is what the reader has to hold in their
          head to play, leads; the aside about olympiad problems sits under it
          as support. */}
      {/* THE THREAD: one quiet line saying where the reader has just come from.
          Every chapter wears the same shape for it, so it reads as a hand-off
          rather than as the first sentence of the lesson. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.24rem,4vw,1.34rem)",
        fontWeight:500,color:pal.ink,lineHeight:1.6,
        marginTop:"0.75rem",marginBottom:"1rem",
        padding:"0.85rem 1rem",borderRadius:14,
        borderLeft:`5px solid ${pal.sand}`,
        background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>
        First territory. Olympiad algebra hardly ever asks you to solve for x. It asks how big
        something is allowed to get.
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:700,
        color:pal.ink,lineHeight:1.45,marginBottom:"0.5rem"}}>
        Cut any positive number into two pieces.{" "}
        <span style={{color:pal.goldT}}>Multiply the pieces together.</span> That’s the entire game.
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
        color:pal.ink,lineHeight:1.78,marginBottom:"1.5rem"}}>
        A version of it is hiding inside a{" "}
        <strong style={{color:pal.navyT}}>surprising share</strong> of the hardest-looking olympiad
        algebra problems, including plenty that never mention a split at all. Play it first. The
        why can wait.
      </div>
    </motion.div>

    <div style={{marginBottom:"2rem"}}>
      <div style={{display:"flex",alignItems:"center",gap:"0.7rem",marginBottom:"0.9rem"}}>
        <div style={{width:5,height:30,borderRadius:2,background:pal.bronzeF,flexShrink:0}}/>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:700,color:pal.ink}}>
          Put the cut where it pays
        </div>
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.85,marginBottom:"1rem"}}>
        Drag the cut along the bar. Left piece <strong style={{color:pal.navyT}}>a</strong>, right
        piece <strong style={{color:pal.goldT}}>b</strong>, and whatever you do they add to 10. The
        product stays <strong style={{color:pal.bronzeT}}>covered up</strong> while you choose, so
        where you leave the cut is a claim rather than a reading.
      </div>
      {!grabbed&&<span style={{display:"inline-flex",alignItems:"center",gap:"0.45rem",
        fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
        letterSpacing:"0.08em",textTransform:"uppercase",color:pal.navyT,
        background:dark?`${pal.navy}22`:`${pal.navy}12`,border:`1.5px solid ${pal.navy}`,
        borderRadius:20,padding:"0.35rem 0.85rem",marginBottom:"0.8rem"}}>
        <motion.span animate={{x:[0,4,0]}} transition={{duration:1.5,repeat:Infinity,ease:"easeInOut"}}
          style={{display:"inline-block"}}>▸</motion.span>
        Drag the cut
      </span>}
      {/* THE CUT, FROM THE KEYBOARD. aria names a and b and stops there:
          the product is covered up on purpose until the claim is made, and a
          reader using a screen reader has to be able to make that same claim
          blind to it, not be handed the answer the sighted reader is being
          kept from. */}
      <div ref={split.ref} {...split.bind}
        {...sliderKeys({value:cut, min:0.4, max:9.6, step:0.05,
          onChange:v=>{setGrabbed(true);setCut(v)}, disabled:undefined})}
        {...sliderAria({value:cut, min:0.4, max:9.6,
          label:"the cut along a bar of ten",
          valueText:`a = ${say(cut)}, b = ${say(SUM-cut)}`, disabled:undefined})}
        style={{position:"relative",height:46,borderRadius:12,marginBottom:"0.75rem",
          border:`1.5px solid ${pal.bdr}`,background:pal.bg2,cursor:"ew-resize",
          touchAction:"none",userSelect:"none",
          boxShadow:dark?"0 4px 14px rgba(0,0,0,0.3)":"0 4px 12px rgba(0,0,0,0.08)"}}>
        <div style={{position:"absolute",inset:0,borderRadius:12,overflow:"hidden",display:"flex"}}>
          <div style={{width:`${(cut/SUM)*100}%`,background:pal.navy,flexShrink:0}}/>
          <div style={{flex:1,background:pal.gold}}/>
        </div>
        <div style={{position:"absolute",top:-6,bottom:-6,left:`${(cut/SUM)*100}%`,width:15,
          transform:"translateX(-7.5px)",borderRadius:6,background:pal.card,
          border:`2.5px solid ${pal.ink}`,pointerEvents:"none",
          boxShadow:dark?"0 2px 10px rgba(0,0,0,0.55)":"0 2px 8px rgba(0,0,0,0.25)"}}/>
      </div>
      <div style={{display:"flex",gap:"1.15rem",flexWrap:"wrap",alignItems:"baseline",
        marginBottom:"1.1rem",fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:800}}>
        <span style={{color:pal.navyT}}>a = {cut.toFixed(2)}</span>
        <span style={{color:pal.goldT}}>b = {(SUM-cut).toFixed(2)}</span>
        {claimed===null
          ? <span style={{color:pal.bronzeT}}>a × b = ▨▨▨</span>
          : <span style={{color:TXT(product>=S3_PEAK-0.005?pal.gold:pal.ink, dark),
              textShadow:product>=S3_PEAK-0.005?`0 0 20px ${pal.gold}75`:"none"}}>
              a × b = {product.toFixed(2)}
            </span>}
      </div>

      {claimed===null?(
        <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}
          className="kaus-cardx" style={{borderRadius:16,padding:"1.1rem 1.25rem",
            border:`2px solid ${pal.gold}55`,background:dark?`${pal.gold}14`:`${pal.gold}0a`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
            letterSpacing:"0.12em",textTransform:"uppercase",color:pal.goldT,marginBottom:"0.45rem"}}>
            Say it before you see it
          </div>
          {/* Written for a reader whose handle has not moved: the cut is where
              they will leave it, not where they left it, so the card can sit
              above an untouched bar and still be true. */}
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,color:pal.ink,
            lineHeight:1.5,marginBottom:"0.85rem"}}>
            Wherever you leave the cut is your claim for the best a 10 can be made to do. Now the
            separate question, about every cut you do not take:{" "}
            <span style={{color:pal.goldT}}>what does the product do across the rest of the bar?</span>
          </div>
          <div style={{display:"grid",gap:"0.55rem",gridTemplateColumns:"repeat(auto-fit,minmax(min(210px, 100%), 1fr))",
            marginBottom:"1rem"}}>
            {beliefOpts.map(({k,t},i)=>{
              const hue=OPT_HUES(dark)[i%4]
          const hueT=OPT_HUES_T(dark)[i%4]
              const on=belief===k
              return<motion.button key={k} whileHover={{y:-3,scale:1.02,boxShadow:`0 10px 24px ${hue}3d`}}
                whileTap={{scale:0.975}} onClick={()=>{setBelief(k);tally.mark("belief",k==="capped",true)}}
                initial={{opacity:0,y:12}} animate={{opacity:1,y:0}}
                transition={{delay:0.06+i*0.07,type:"spring",stiffness:290,damping:22}}
                style={{padding:"0.85rem 1rem",borderRadius:12,
                  border:`2px solid ${on?hue:`${hue}55`}`,
                  background:on?(dark?`${hue}26`:`${hue}14`):(dark?"rgba(255,255,255,0.03)":"#fff"),
                  color:pal.ink,textAlign:"left",fontFamily:"inherit",fontSize:"1.2rem",
                  lineHeight:1.4,fontWeight:on?800:600,cursor:"pointer",
                  display:"flex",alignItems:"center",gap:"0.75rem"}}>
                <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",width:32,height:32,
                  flexShrink:0,fontWeight:800,display:"flex",alignItems:"center",justifyContent:"center",
                  borderRadius:12,background:on?hue:`${hue}1f`,border:`1.5px solid ${hue}80`,
                  color:on?"#fff":hueT}}>
                  {String.fromCharCode(65+i)}
                </span>
                <span style={{minWidth:0}}>{t}</span>
              </motion.button>
            })}
          </div>
          <motion.button whileHover={belief?{y:-2,boxShadow:`0 8px 22px ${pal.gold}55`}:{}}
            whileTap={belief?{scale:0.97}:{}} onClick={commitSplit} disabled={belief===null}
            style={{width:"100%",padding:"0.85rem",borderRadius:12,border:"none",
              background:belief?pal.goldF:pal.bdr,color:TXT(belief?"#fff":pal.ink2, dark),
              fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:800,
              letterSpacing:"0.05em",cursor:belief?"pointer":"default"}}>
            {belief?"Commit to it →":"Pick one, then commit"}
          </motion.button>
        </motion.div>
      ):(
        <motion.div initial={{opacity:0,y:10}} animate={{opacity:1,y:0}} transition={{duration:0.45}}>
          {/* The legend under this frame names the three dots. The frame
              itself is the shape of the claim: an arch, which is why there
              IS a cap and why it sits over the middle. Three readings with
              no arch between them would leave the ceiling an assertion. */}
          <svg role="img" aria-label={`A smooth arch rising from the left, peaking in the middle and falling to the right: the product of two numbers against where the sum of 10 is cut. A gold dot sits at the very top of the arch, at the even split, 5 and 5, where the product reaches 25. A bronze dot with a dashed drop to the axis marks the cut you claimed, at ${claimed.toFixed(2)}, giving ${claimProduct.toFixed(2)}${claimed===cut?", with the navy marker for where you are standing now sitting inside it, because you have not moved yet":`, and a navy dot marks where you are standing now, at ${cut.toFixed(2)}, giving ${product.toFixed(2)}`}. A dashed gold line runs across the frame at the height of the peak, and no part of the arch reaches above it.`}
            viewBox={`0 0 ${S3_PX1+S3_PX0} 110`} width="100%"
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
            <circle cx={s3px(claimed)} cy={s3py(claimProduct)} r={claimed===cut?9:5} fill={pal.bronze}/>
            <motion.circle initial={{opacity:0}} animate={{opacity:1}} transition={{delay:0.9,duration:0.35}}
              cx={s3px(SUM/2)} cy={s3py(S3_PEAK)} r={6.5} fill={pal.gold}/>
            <circle cx={s3px(cut)} cy={s3py(product)} r={5} fill={pal.navy}
              stroke={pal.card} strokeWidth={2}/>
          </svg>
          <div style={{display:"flex",gap:"1rem",flexWrap:"wrap",marginBottom:"1rem",
            fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700}}>
            <span style={{color:pal.goldT}}>● top: 25.00, at 5 | 5</span>
            <span style={{color:pal.bronzeT}}>● your cut: {claimed.toFixed(2)} → {claimProduct.toFixed(2)}</span>
            {claimed!==cut&&<span style={{color:pal.navyT}}>● where you are now</span>}
          </div>
          <div className="kaus-cardx" style={{display:"flex",gap:"0.85rem",alignItems:"flex-start",borderRadius:12,
            padding:"0.95rem 1.15rem",marginBottom:"0.8rem",
            borderLeft:`5px solid ${belief==="capped"?"#2D5A4E":pal.gold}`,
            background:belief==="capped"
              ? (dark?"rgba(45,90,78,0.2)":"rgba(45,90,78,0.11)")
              : (dark?`${pal.gold}16`:`${pal.gold}0c`)}}>
            <span style={{fontSize:"1.3rem",flexShrink:0,lineHeight:1.3,fontWeight:800,
              color:TXT(belief==="capped"?"#2D5A4E":pal.gold, dark)}}>{belief==="capped"?"✓":"✗"}</span>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.65}}>
              {belief==="capped"
                ? <>Your call held. The curve climbs, turns over at{" "}
                  <strong style={{color:pal.goldT}}>25.00</strong>, and there is no cut anywhere on
                  that bar that gets past it, so the sum you were handed had fixed the ceiling
                  before you chose anything.</>
                : belief==="flat"
                ? <>You called the cut barely mattering. It matters enormously, from nearly nothing
                  at the ends to <strong style={{color:pal.goldT}}>25.00</strong> in the middle. What
                  does not move is the top of the curve, and the sum 10 fixed that on its own.</>
                : <>You called it for no ceiling. The curve turns over instead: every cut past the
                  middle buys you less, not more, and the lopsided end is the worst place to stand.{" "}
                  <strong style={{color:pal.goldT}}>25.00</strong> is the most a sum of 10 will ever
                  release.</>}
              {claimNear
                ? <> And you had put your cut within a hair of the top.</>
                : <> Your own cut was worth {claimProduct.toFixed(2)}.</>}
            </div>
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.75}}>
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
    <div style={{marginBottom:"1.4rem"}}>
      <div style={{display:"flex",alignItems:"center",gap:"0.7rem",marginBottom:"0.9rem"}}>
        <div style={{width:5,height:30,borderRadius:2,background:pal.bronzeF,flexShrink:0}}/>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:700,color:pal.ink}}>
          The recurring toolkit
        </div>
      </div>
      {/* The punchline, that recognising which method a problem is secretly
          asking for is most of the battle, leads this block instead of
          sitting in the middle of it. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.85,
        marginBottom:"0.6rem"}}>
        {/* "Here is what makes olympiad algebra learnable rather than just
            hard" announced a point instead of making it, and the trailing
            "each reusable with small variations across many different
            problems" was a qualifier the line underneath already covers. */}
        A large share of olympiad algebra collapses onto a{" "}
        <strong style={{color:pal.navyT}}>small set of recurring methods</strong>.
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:700,
        color:pal.ink,lineHeight:1.5,marginBottom:"0.5rem"}}>
        Recognising which method a problem is{" "}
        <span style={{color:pal.goldT}}>secretly asking for</span> is most of the battle.
      </div>
      {/* THE COLON HAD NOTHING AFTER IT. The method it hands off to waits for
          the commitment on the bar, so a reader who had tapped nothing met a
          heading promising a small set of methods, a lead-in promising the
          first of them, and then the bottom of the card. The first one is
          named here, ungated: its name gives away neither the ceiling nor
          where the ceiling sits, which is what the bar is for and what stays
          behind the commitment. While it is still closed, the line says what
          opens it. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.75}}>
        First on the list, and the one hiding inside the split-10 bar above: the{" "}
        <strong style={{color:pal.navyT}}>AM-GM inequality</strong>, two lines about two different
        ways of averaging a pair of numbers.
        {claimed===null&&" Claim a cut on the bar and commit to a call, and it opens up in full here."}
      </div>

      {/* SECOND ON THE LIST, AND IT WAS MISSING ENTIRELY. This chapter
          declares a `gauss-sum` skill and the practice pool asks a question
          against it, and the name Gauss did not appear anywhere in the
          module, nor did the sum it belongs to. A card under the heading
          that promises a small set of recurring methods is the one place it
          can go without moving anything: the toolkit said "a small set" and
          then named one. */}
      <div style={{marginTop:"0.85rem",borderRadius:12,padding:"0.85rem 1rem",
        border:`2px solid ${pal.gold}55`,background:dark?`${pal.gold}10`:`${pal.gold}07`}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
          letterSpacing:"0.1em",textTransform:"uppercase",color:pal.goldT,
          marginBottom:"0.35rem"}}>second on the list · pairing</div>
        {/* THE SCHOOLMASTER STORY IS TOLD IN FULL IN CHAPTER 6, where the
            arithmetic series is derived from it. Telling it again here as
            though it were new makes a reader who has been through that
            chapter read the same anecdote twice. One line keeps it standing
            on its own for anyone who starts here, and the move, which is
            what this card is actually for, gets the room. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
          lineHeight:1.8,marginBottom:"0.55rem"}}>
          Told to add 1 + 2 + 3 + … + 100, a nine-year-old called{" "}
          <strong style={{color:pal.goldT}}>Gauss</strong> added nothing at all. He folded the
          list in half and read off what the pairs came to.
        </div>
        {/* THE FOLD, FOLDED. Three lines of "1 + 100 = 101" are the
            arithmetic of the move with the move itself left out: what
            Gauss did was lay the list against itself back to front, and
            that is two rows and a column of sums. Drawn, the reader can
            see WHY every column agrees, which no amount of equals signs
            says. */}
        <div style={{borderRadius:12,padding:"0.7rem 0.6rem 0.5rem",marginBottom:"0.55rem",
          background:dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.03)"}}>
          {/* MEASURED, r405. The box was 330 units wide and this card is only
              199px across at a 320 viewport, so every number in it was
              drawn at 11.4px against the project's 11.5 SVG floor, and the
              caption underneath at 9.6. Raising the font sizes inside a
              330-unit box is the wrong lever: it would swell the numbers
              against the drawing and still leave the caption short. The box
              itself came down to 250 units instead, which lifts the scale
              from 0.603 to 0.796 and the numbers to 15.1px with nothing
              else touched. The caption came OUT of the drawing, the same
              move as "one x, two heights" in Limits: 33 characters of mono
              need 317 units at a readable size and the box no longer has
              them, and a line that describes the whole figure never had to
              live inside it. */}
          <svg viewBox="0 0 250 104" role="img"
            aria-label="The list written out forwards on the top row, 1, 2, 3 and on to 50, and backwards on the row under it, 100, 99, 98 and on to 51. Every column adds to the same 101, and there are fifty of them."
            style={{width:"100%",display:"block"}}>
            {[{x:34,a:"1",b:"100"},{x:94,a:"2",b:"99"},{x:154,a:"3",b:"98"},
              {x:224,a:"50",b:"51"}].map(({x,a,b})=>(
              <g key={x}>
                <text x={x} y={26} textAnchor="middle" fontSize={19} fontWeight={700}
                  fontFamily="'DM Mono',monospace" fill={pal.ink}>{a}</text>
                <text x={x} y={54} textAnchor="middle" fontSize={19} fontWeight={700}
                  fontFamily="'DM Mono',monospace" fill={pal.ink2}>{b}</text>
                <line x1={x-24} y1={66} x2={x+24} y2={66} stroke={pal.gold} strokeWidth={2}/>
                <text x={x} y={92} textAnchor="middle" fontSize={19} fontWeight={800}
                  fontFamily="'DM Mono',monospace" fill={TXT(pal.gold, dark)}>101</text>
              </g>
            ))}
            <text x={190} y={60} textAnchor="middle" fontSize={20} fontWeight={700}
              fontFamily="'DM Mono',monospace" fill={pal.ink2}>…</text>
          </svg>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"max(12.4px, 0.82rem)",fontWeight:700,
            letterSpacing:"0.02em",color:pal.ink2,textAlign:"center",marginTop:"0.4rem"}}>
            50 columns, every one of them 101
          </div>
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
          lineHeight:1.8}}>
          50 × 101 = <strong style={{color:pal.goldT}}>5050</strong>, and the same fold works on
          any n: the list pairs into n/2 pairs each worth n+1, so{" "}
          <strong style={{color:pal.goldT,fontFamily:"'DM Mono',monospace"}}>1 + 2 + … + n = n(n+1)/2</strong>.
          The move is the one worth keeping, not the formula: when a sum is hard to add
          forwards, try folding it and see what the two ends come to.
        </div>
      </div>
    </div>

    {/* Only the named rule waits for the commitment, because it states the
        cap and says where it sits, which is exactly what the bar is for. */}
    {claimed!==null&&<>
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
      still a comfortable 5, while the geometric mean, √9 = 3, has fallen well behind. And the gap
      never goes the other way, for a reason that fits on one line: (√x − √y)² ≥ 0 expands to
      x + y ≥ 2√(xy). AM-GM is nothing but the fact that a square is never negative, and equality
      needs √x = √y, which is why the ceiling is reached exactly at the even split:
      <div style={{display:"flex",flexDirection:"column",gap:"0.5rem",margin:"0.8rem 0"}}>
        <div style={{display:"flex",alignItems:"center",gap:"0.7rem"}}>
          <span style={{width:140,fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",color:pal.navyT,fontWeight:800}}>arithmetic mean</span>
          <div style={{height:15,width:140,borderRadius:6,background:pal.navy}}/>
          <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",color:pal.navyT,fontWeight:800}}>5</span>
        </div>
        <div style={{display:"flex",alignItems:"center",gap:"0.7rem"}}>
          <span style={{width:140,fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",color:pal.goldT,fontWeight:800}}>geometric mean</span>
          <div style={{height:15,width:84,borderRadius:6,background:pal.gold}}/>
          <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",color:pal.goldT,fontWeight:800}}>3</span>
        </div>
      </div>
      It holds for any two non-negative numbers, which is all the square root asks for, and
      it holds for every pair of them rather than for the two the bars happen to be showing.
      That is the <strong style={{color:pal.goldT}}>AM-GM inequality</strong>,
      one of the single most reused ideas in olympiad mathematics.
      <br/><br/>
      Fix the sum, and it caps how big the product can get, exactly the puzzle you just played,
      and the cap sits at the even split because that is the one place the two means finally
      meet. Whenever a problem hands you one of these two quantities as a fixed total and asks
      you to bound the other, this is usually the first tool worth reaching for.

      {/* THE WORD NOBODY JUSTIFIES. "An older, stranger cousin" is honest and
          leaves the reader holding the obvious question: there is no geometry
          anywhere in a square root, so why is it called the geometric mean?
          There is, it is the side of the equal-area square, and saying so
          turns AM-GM from an inequality to be trusted into a sentence about
          rectangles, which is also exactly the bar the reader has just
          dragged. _TEACHING_STANDARD rule 13. */}
      <div style={{borderRadius:12,overflow:"hidden",marginTop:"1.2rem",
        border:`2px solid ${pal.gold}55`}}>
        <div style={{padding:"0.7rem 1.1rem",background:dark?`${pal.gold}18`:`${pal.gold}0c`,
          borderBottom:`1.5px solid ${pal.gold}35`,fontFamily:"'DM Mono',monospace",
          fontSize:"1.03rem",fontWeight:800,letterSpacing:"0.08em",textTransform:"uppercase",
          color:pal.goldT}}>
          Why on earth it is called geometric
        </div>
        <div style={{padding:"1.1rem",background:dark?"rgba(0,0,0,0.18)":"#fff",
          fontFamily:"'Fraunces',serif",fontSize:"1.25rem",color:pal.ink,lineHeight:1.78}}>
          There is no geometry anywhere in <span style={{fontFamily:"'DM Mono',monospace"}}>√(xy)</span>,
          which makes the name look like somebody showing off. It is not. Lay out a rectangle
          with sides x and y. Its area is xy, so the square holding that same area has side{" "}
          <span style={{fontFamily:"'DM Mono',monospace"}}>√(xy)</span>, and that is a length
          you can construct with a straightedge and a compass.{" "}
          <strong style={{color:pal.goldT}}>The geometric mean is the side of the square equal
          in area to your rectangle</strong>, which is where the word has come from the whole
          time.
          <div style={{marginTop:"0.6rem"}}>
            And it hands the inequality back as a sentence about shapes. Fixing x + y fixes
            the rectangle’s perimeter, so AM ≥ GM is saying that among all rectangles of that
            perimeter, none holds more area than the square.{" "}
            <strong style={{color:pal.navyT}}>Which is the bar you just dragged.</strong> A
            sum of 10 builds a 5 by 5 square holding 25, and every other cut is a thinner
            rectangle with less inside it.
          </div>
        </div>
      </div>

      {/* The general n-number statement, appended to the end of this
          Insight's own body. The capstone's Challenge C asks for a bound on
          abc given a + b + c = 3, which needs AM-GM for THREE numbers, so the
          slide that teaches the two-number case states the general form as
          well, in words and with the equality case. Every number below
          follows from the standard AM-GM statement. */}
      <div style={{borderRadius:12,overflow:"hidden",marginTop:"1.2rem",
        border:`2px solid ${pal.gold}55`}}>
        <div style={{padding:"0.7rem 1.1rem",background:dark?`${pal.gold}18`:`${pal.gold}0c`,
          borderBottom:`1.5px solid ${pal.gold}35`,fontFamily:"'DM Mono',monospace",
          fontSize:"1.03rem",fontWeight:800,letterSpacing:"0.08em",textTransform:"uppercase",
          color:pal.goldT}}>
          It never stopped at two numbers
        </div>
        <div style={{padding:"1.1rem",background:dark?"rgba(0,0,0,0.18)":"#fff"}}>
          <div style={{textAlign:"center",marginBottom:"0.9rem"}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"2rem",fontWeight:800,
              color:pal.goldT,lineHeight:1.3,letterSpacing:"-0.01em"}}>
              (x₁ + x₂ + … + xₙ)/n ≥ ⁿ√(x₁x₂…xₙ)
            </div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink2,
              lineHeight:1.65,marginTop:"0.4rem"}}>
              for any n non-negative numbers, with equality exactly when they are all equal
            </div>
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
            lineHeight:1.8,marginBottom:"0.9rem"}}>
            Same sentence as before, any number of terms: the ordinary average never dips below
            the geometric one. Turn it around and it becomes the thing you actually use, a{" "}
            <strong style={{color:pal.goldT}}>ceiling on the product from nothing but the sum</strong>.
            If n non-negative numbers add to S, their product can never exceed (S/n)ⁿ.
          </div>
          <div style={{display:"flex",gap:"0.5rem",flexWrap:"wrap",marginBottom:"0.9rem"}}>
            {[
              {n:"n = 2",eg:"sum 10 → product ≤ 5² = 25",note:"the game you just played"},
              {n:"n = 3",eg:"sum 3 → product ≤ 1³ = 1",note:"you will need exactly this later"},
            ].map(({n,eg,note})=>(
              <div key={n} style={{flex:1,minWidth:210,borderRadius:12,padding:"0.8rem 0.95rem",
                border:`2px solid ${pal.navy}45`,background:dark?`${pal.navy}12`:`${pal.navy}07`}}>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:800,
                  color:pal.navyT,marginBottom:"0.25rem"}}>{n}</div>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",fontWeight:800,
                  color:pal.ink,lineHeight:1.4}}>{eg}</div>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink2,
                  lineHeight:1.55,marginTop:"0.25rem",fontStyle:"italic"}}>{note}</div>
              </div>
            ))}
          </div>
          <div style={{padding:"0.85rem 1rem",borderRadius:12,
            background:dark?`${pal.bronze}14`:`${pal.bronze}0a`,borderLeft:`4px solid ${pal.bronze}`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
              letterSpacing:"0.1em",textTransform:"uppercase",color:pal.bronzeT,marginBottom:"0.35rem"}}>
              The part competitors care about most
            </div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.8}}>
              The equality case is not a footnote, it is the answer. AM-GM tells you a bound
              exists; <strong style={{color:pal.bronzeT}}>“equal only when all the numbers are
              equal”</strong> tells you exactly where that bound is reached, so the maximum you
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
        <div style={{width:5,height:30,borderRadius:2,background:pal.bronzeF,flexShrink:0}}/>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:700,color:pal.ink}}>
          Watch it wear a disguise
        </div>
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.85,marginBottom:"1rem"}}>
        Same game, one thing swapped. Take any positive <strong style={{color:pal.navyT}}>x</strong>{" "}
        and let its partner be <strong style={{color:pal.goldT}}>1/x</strong>. Multiply the pair and
        you get 1, every time, whatever you picked. So here it is the{" "}
        <strong style={{color:pal.bronzeT}}>product</strong> that is nailed down, and the sum that
        is free to move.
      </div>
      {bCall===null?(
        <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}
          className="kaus-cardx" style={{borderRadius:16,padding:"1.1rem 1.25rem",
            border:`2px solid ${pal.navy}55`,background:dark?`${pal.navy}14`:`${pal.navy}0a`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
            letterSpacing:"0.12em",textTransform:"uppercase",color:pal.navyT,marginBottom:"0.45rem"}}>
            Call it, then you get the handle
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,color:pal.ink,
            lineHeight:1.5,marginBottom:"0.85rem"}}>
            The bar had its sum pinned, and a ceiling appeared over the product. This one runs the
            other way round. With the product pinned at 1, what does that do to{" "}
            <span style={{color:pal.navyT}}>x + 1/x</span>?
          </div>
          <div style={{display:"flex",flexDirection:"column",gap:"0.5rem"}}>
            {[
              {k:"pins",tag:"PINS IT",t:"the sum comes out the same number for every x"},
              {k:"ceiling",tag:"CAPS IT",t:"there is a largest value it can never get past"},
              {k:"floor",tag:"FLOORS IT",t:"there is a smallest value it can never get under"},
            ].map(({k,tag,t},i)=>{
              const hue=OPT_HUES(dark)[i%4]
          const hueT=OPT_HUES_T(dark)[i%4]
              return<motion.button key={k} whileHover={{x:5,boxShadow:`0 8px 20px ${hue}33`}}
                whileTap={{scale:0.98}} onClick={()=>{
                  setBCall(k);tally.mark("bcall",k==="floor",true)
                  // The call is where the reader commits, so it is where Pi
                  // answers. Each line sends them to the handle with a
                  // different thing to watch; none of them scores the call.
                  coachSay(k==="floor"?"exploring":"challenge",
                    k==="floor" ? "Then there is a smallest value it can never get under. Find the x where it sits, and check it really cannot go lower."
                    : k==="pins" ? "Careful. Try x = 1 and then x = 2 before you commit to that, and see whether the sum really came out the same."
                    : "A ceiling means it cannot get LARGE. Try a big x, or a tiny one, and see which direction this thing actually runs off in.")
                }}
                initial={{opacity:0,x:-12}} animate={{opacity:1,x:0}}
                transition={{delay:0.05+i*0.07,type:"spring",stiffness:300,damping:24}}
                style={{display:"flex",alignItems:"center",gap:"0.85rem",width:"100%",textAlign:"left",
                  padding:"0.72rem 0.95rem",borderRadius:12,cursor:"pointer",fontFamily:"inherit",
                  border:`2px solid ${hue}55`,background:dark?"rgba(255,255,255,0.03)":"#fff"}}>
                <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
                  letterSpacing:"0.08em",color:hueT,flexShrink:0,width:86,whiteSpace:"nowrap"}}>{tag}</span>
                <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
                  lineHeight:1.45,minWidth:0}}>{t}</span>
              </motion.button>
            })}
          </div>
        </motion.div>
      ):(<>
        <div style={{display:"flex",gap:"0.75rem",alignItems:"center",flexWrap:"wrap",marginBottom:"0.7rem"}}>
          {bGrabs===0&&<span style={{display:"inline-flex",alignItems:"center",gap:"0.45rem",
            fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
            letterSpacing:"0.08em",textTransform:"uppercase",color:pal.navyT,
            background:dark?`${pal.navy}22`:`${pal.navy}12`,border:`1.5px solid ${pal.navy}`,
            borderRadius:20,padding:"0.35rem 0.85rem"}}>
            <motion.span animate={{x:[0,4,0]}} transition={{duration:1.5,repeat:Infinity,ease:"easeInOut"}}
              style={{display:"inline-block"}}>▸</motion.span>
            Drag x
          </span>}
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700,color:pal.ink2}}>
            x sweeps from 0.4 to 5.2
          </span>
        </div>
        {/* THE SECOND BAR, FROM THE KEYBOARD. The value the keys step is the
            EXPONENT, because the track is logarithmic: x runs from 0.4 to
            5.2 and a step that reads well at 5 is the whole lower half of
            the track at 0.4. Stepping u in x = 10^u makes every press the
            same multiplicative move, which is what the bar draws. Arrow
            keys land on the grid, and the nearest grid point to u = 0 is
            inside the magnet above, so the square is reachable without a
            pointer. */}
        <div ref={bDrag.ref} {...bDrag.bind}
          {...sliderKeys({value:Math.log10(bx), min:S3_BU0, max:S3_BU1, step:0.025,
            onChange:u=>{setBGrabs(n=>n+1);applyBFrac((u-S3_BU0)/(S3_BU1-S3_BU0))}, disabled:undefined})}
          {...sliderAria({value:Number(Math.log10(bx).toFixed(3)),
            min:Number(S3_BU0.toFixed(3)), max:Number(S3_BU1.toFixed(3)),
            label:"x, the width of a rectangle whose area stays at one",
            valueText:`x = ${say(bx)}, and x plus one over x is ${say(bSum,3)}`, disabled:undefined})}
          style={{position:"relative",height:36,marginBottom:"0.5rem",
            cursor:"ew-resize",touchAction:"none",userSelect:"none"}}>
          <div style={{position:"absolute",left:0,right:0,top:15,height:6,borderRadius:2,
            background:pal.bdr}}/>
          <div style={{position:"absolute",top:3,left:`${bFrac*100}%`,width:22,height:30,
            transform:"translateX(-11px)",borderRadius:6,background:pal.card,
            border:`2.5px solid ${bx===1?pal.bronze:pal.navy}`,pointerEvents:"none",
            boxShadow:dark?"0 2px 10px rgba(0,0,0,0.55)":"0 2px 8px rgba(0,0,0,0.25)"}}/>
        </div>
        {/* A rectangle whose area never changes while its shape does: that
            is the whole disguise, and it is only readable as a picture. The
            two sides are drawn as two coloured bars so the sum of them is
            something with a visible length, and the square is the one
            moment both bars are equal. */}
        <svg role="img" aria-label={`A rectangle whose area stays at 1 however its shape changes. Right now it is ${bx>1.05?`${say(bx)} wide and ${say(1/bx)} tall, a flat wide box`:bx<0.95?`${say(bx)} wide and ${say(1/bx)} tall, a narrow tall box`:"a square, both sides equal"}. Its base is drawn as one thick bar and its height as another, so the two together show the sum of the sides${bx>0.95&&bx<1.05?", and at this shape the two bars are the same length":""}.`}
          viewBox="0 0 320 196" width="100%" style={{display:"block",height:"auto"}}>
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
          margin:"0.5rem 0 0.35rem",fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:800}}>
          <span style={{color:pal.navyT}}>x = {bx.toFixed(2)}</span>
          <span style={{color:pal.goldT}}>1/x = {(1/bx).toFixed(2)}</span>
          <span style={{color:pal.ink2,fontWeight:700}}>area = {(bx*(1/bx)).toFixed(2)}, and it has not moved once</span>
        </div>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.7rem",fontWeight:800,
          color:TXT(bFound?pal.bronze:pal.ink, dark),lineHeight:1.3,
          textShadow:bFound?`0 0 22px ${pal.bronze}70`:"none"}}>
          x + 1/x = {bSum.toFixed(3)}
        </div>
        {bLow!==null&&<div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,
          color:pal.ink2,marginTop:"0.2rem"}}>
          {bFound
            ? "and that is where it stops: the rectangle is a square, and nothing you drag gets under it"
            : `lowest you have driven it so far: ${bLow.toFixed(3)}`}
        </div>}
      </>)}
      {(bFound||bGrabs>=2)&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{duration:0.4}}
        className="kaus-cardx" style={{background:dark?`${pal.gold}16`:`${pal.gold}0d`,border:`1.5px solid ${pal.gold}40`,
          borderRadius:12,padding:"1.15rem 1.35rem",marginTop:"1.1rem"}}>
        <div style={{display:"flex",gap:"0.7rem",alignItems:"flex-start",marginBottom:"0.7rem"}}>
          <span style={{fontSize:"1.2rem",lineHeight:1.35,fontWeight:800,flexShrink:0,
            color:TXT(bCall==="floor"?"#2D5A4E":pal.bronze, dark)}}>{bCall==="floor"?"✓":"✗"}</span>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.7}}>
            {bCall==="floor"
              ? <>Your call held: a floor, at 2, and the sum runs off upwards as far as you like in
                either direction from there.</>
              : bCall==="ceiling"
              ? <>You called a ceiling. It goes the other way. This track stops at 5.2, so it has
                a largest reading on it, but push x towards 0 or out past the end and whichever of
                x and 1/x is running away carries the sum up with nothing to stop it. The one thing
                pinning the product buys you is a bottom, not a top.</>
              : <>You called the sum pinned too. It moved the whole time, from 2 upwards without
                limit. The product is the pinned quantity; all the sum gets is a bottom.</>}
          </div>
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:700,color:pal.ink,
          lineHeight:1.6,marginBottom:"0.6rem"}}>
          Two games, one inequality, read in opposite directions:{" "}
          <span style={{color:pal.goldT}}>pin the sum and the product meets a ceiling, pin the
          product and the sum meets a floor</span>, and both extremes sit in the same place, where
          the two numbers are equal.
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.75}}>
          {bFound
            ? <>You drove it down to 2.000 and no further, at x = 1, which is that equality case
              arriving in person. </>
            : <>The best you have managed is {(bLow===null?bSum:bLow).toFixed(3)}; keep pushing
              towards the square and it settles on exactly 2, never under. </>}
          Nothing on this slide asked you to memorise the inequality. It asked you to{" "}
          <strong style={{color:pal.goldT}}>recognise its shape through a disguise</strong>, which is
          what an olympiad problem will really demand, because it is not going to use the word
          “sum” either.
        </div>
      </motion.div>}
    </div>

    <SlideVerdict dark={dark}/>
    <Next dark={dark} onClick={next} label="An angle that will not change →"/>
    </>}
  </>
}

// ── S4: Geometry, a taste ─────────────────────────────────────────────────
function Oly_S4({next,dark}){
  const pal=P(dark)
  const tally=useSlideTallies()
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
  const callOpts=useDealt(()=>[
    {k:"grows",t:"It opens wider as P moves further from A and B"},
    {k:"same",t:"It stays on the same number, wherever P lands"},
    {k:"wanders",t:"It wanders; P is free, so the angle is too"},
  ])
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
  // Radius 44 is exactly where the chord crosses the bisector, because the
  // chord of a 120° wedge sits at half the circle's radius: the label was
  // cutting AB in two. Past the chord, in the empty segment, nothing is in
  // the way. 75 rather than 63 because the label now carries the vertex name
  // as well as the number, and two stacked lines centred at 63 would reach
  // back across AB.
  const centralArcLabelPt=smallArcPt((angleA+angleB)/2,75)

  return <>
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:"Olympiad geometry is mostly angle chasing. Here is one angle worth chasing before I tell you anything about it." },
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <div className="kaus-eyebrow" style={{display:"flex",alignItems:"center",gap:"0.55rem",marginBottom:"1.3rem"}}>
        <div style={{width:"20px",height:"3px",borderRadius:"2px",background:pal.bronze,flexShrink:0}}/>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,
          color:pal.bronzeT,textTransform:"uppercase",letterSpacing:"0.17em"}}>
          Area 2 of 4 · Geometry
        </div>
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.9rem,8vw,2.6rem)",fontWeight:800,
        color:pal.ink,lineHeight:1.2,letterSpacing:"-0.015em",marginBottom:"0.7rem"}}>
        Three points on a circle, and only one of them moves.
      </div>
      {/* THERE USED TO BE THREE ROWS UNDER THIS PARAGRAPH reading "You
          change", "Watch" and "It settles", printed above a playground the
          reader had not touched. Every job they did is done better by what
          already follows them: the call block names the setup in a sentence
          ("A and B stay nailed down, P is about to land somewhere"), asks
          the question instead of announcing it, and hands over a pulsing
          button that says what to press. Instructions before the toy only
          made the toy a procedure. See the note on Upshot in ../slideKit. */}
      {/* THE THREAD: one quiet line saying where the reader has just come from.
          Every chapter wears the same shape for it, so it reads as a hand-off
          rather than as the first sentence of the lesson. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.24rem,4vw,1.34rem)",
        fontWeight:500,color:pal.ink,lineHeight:1.6,
        marginTop:"0.75rem",marginBottom:"1rem",
        padding:"0.85rem 1rem",borderRadius:14,
        borderLeft:`5px solid ${pal.sand}`,
        background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>
        Algebra’s move was to bound a quantity rather than solve for it. Geometry’s move is to
        chase an angle around a picture until it has nowhere left to go.
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
        color:pal.ink,lineHeight:1.78,marginBottom:"0.75rem"}}>
        Olympiad geometry rarely needs coordinates or trigonometry. Most of it is{" "}
        <strong style={{color:pal.navyT}}>angle-chasing</strong>: tracking how angles relate to
        each other around circles, triangles and quadrilaterals until something is{" "}
        <strong style={{color:pal.navyT}}>forced</strong> to be true.
      </div>
      {/* The theorem below is not new to the reader: Euclidean Geometry
          proves it, from the radii being equal. Said out loud, because it is
          the chapter's own claim in miniature, that the olympiad asks more of
          the same tools rather than handing out better ones. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
        color:pal.ink,lineHeight:1.78,marginBottom:"0.75rem"}}>
        Nothing below is a tool you do not already own. Euclidean Geometry proved the result this
        slide runs on, out of the radii all being the same length. What changes here is what gets
        asked of it.
      </div>
    </motion.div>

    {/* The call card STAYS after the call is made. It used to be swapped out
        for the small drop button, which took about 300px off the document in
        one frame: the browser then clamped the scroll and the whole slide
        jumped 232px up under the reader, which is the movement-after-an-answer
        this project does not allow. Keeping the card also keeps the claim the
        reader committed to on screen while the evidence lands against it. */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}
      className="kaus-cardx" style={{borderRadius:16,padding:"1.1rem 1.25rem",marginBottom:"1.2rem",
          border:`2px solid ${pal.gold}55`,
          background:dark?`${pal.gold}14`:`${pal.gold}0a`}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
          letterSpacing:"0.12em",textTransform:"uppercase",color:pal.goldT,marginBottom:"0.45rem"}}>
          Call it first
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,color:pal.ink,
          lineHeight:1.5,marginBottom:"0.85rem"}}>
          A and B stay nailed down. P is about to land somewhere on the far arc, then somewhere
          else, then somewhere else again. What does{" "}
          <span style={{color:pal.goldT}}>∠APB</span> do?
        </div>
        <div style={{display:"grid",gap:"0.55rem",gridTemplateColumns:"repeat(auto-fit,minmax(min(210px, 100%), 1fr))"}}>
          {callOpts.map(({k,t},i)=>{
            const hue=OPT_HUES(dark)[i%4]
          const hueT=OPT_HUES_T(dark)[i%4]
            const chosen=call===k, answered=call!==null
            return<motion.button key={k} whileHover={answered?{}:{y:-3,scale:1.02,boxShadow:`0 10px 24px ${hue}3d`}}
              whileTap={answered?{}:{scale:0.975}} onClick={()=>{
                if(call!==null)return
                setCall(k);tally.mark("call",k==="same",true)
                coachSay(k==="same"?"exploring":"challenge",
                  k==="same" ? "Strong claim. Drop P a few times and keep your eye on the readout rather than on the picture."
                  : k==="grows" ? "Then the number should climb as P slides away from A and B. Drop it a few times and watch whether it does."
                  : "If it really wandered, the angle would be useless and olympiad geometry would not be built on it. Drop P and see.")
              }}
              initial={{opacity:0,y:12}} animate={{opacity:1,y:0}}
              transition={{delay:0.06+i*0.07,type:"spring",stiffness:290,damping:22}}
              style={{padding:"0.85rem 1rem",borderRadius:12,
                border:`2px solid ${chosen?hue:`${hue}66`}`,
                background:chosen?(dark?`${hue}1f`:`${hue}12`):(dark?"rgba(255,255,255,0.03)":"#fff"),
                opacity:answered&&!chosen?0.5:1,
                color:pal.ink,textAlign:"left",
                fontFamily:"inherit",fontSize:"1.2rem",lineHeight:1.4,fontWeight:600,
                cursor:answered?"default":"pointer",display:"flex",alignItems:"center",gap:"0.75rem"}}>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",width:32,height:32,
                flexShrink:0,fontWeight:800,display:"flex",alignItems:"center",justifyContent:"center",
                borderRadius:12,background:`${hue}1f`,border:`1.5px solid ${hue}80`,color:hueT}}>
                {String.fromCharCode(65+i)}
              </span>
              <span style={{minWidth:0}}>{t}</span>
            </motion.button>
          })}
        </div>
      {call!==null&&<motion.button onClick={dropP}
        whileHover={{y:-1}} whileTap={{scale:0.97}}
        initial={{opacity:0}}
        animate={tries===0
          ? {opacity:1,boxShadow:[`0 0 0 0 ${pal.navy}00`,`0 0 0 8px ${pal.navy}26`,`0 0 0 0 ${pal.navy}00`]}
          : {opacity:1}}
        transition={{boxShadow:{duration:2.2,repeat:Infinity,ease:"easeInOut"}}}
        style={{marginTop:"0.95rem",padding:"0.6rem 1.05rem",background:pal.navyF,border:"none",
          borderRadius:9,color:"#fff",fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
          fontWeight:800,cursor:"pointer"}}>
        {tries===0?"Drop P somewhere on the arc →":"Drop it somewhere else →"}
      </motion.button>}
    </motion.div>

    <div style={{display:"flex",gap:"1.2rem",flexWrap:"wrap",alignItems:"center",marginBottom:"1.4rem"}}>
      {/* The readout beside this circle gives the angle. The circle holds
          the evidence that it never changes: every P dropped so far is
          still faintly there, each with its own pair of lines, and they
          all open by the same amount from completely different places. A
          single reading proves nothing; the fan of them is the argument. */}
      {/* Before the first drop there is no P in the picture, so the label
          describes what is actually drawn, A and B with the central angle at
          O, rather than a point and a pair of lines a screen reader would be
          hunting for. */}
      <svg role="img" aria-label={t===null
          ? "A circle with A and B fixed on its rim, each joined to the centre O by a dashed line, and the 120 degree central angle AOB marked between them. P has not landed on the far arc yet."
          : `A circle with A and B fixed on its rim and the point P standing somewhere on the far arc, with two lines running from P to A and to B. ${
          history.length<=1?"This is the first place P has been dropped."
          :`The latest P is drawn solid, and the ${history.length-1} places it was dropped before are still there faintly, each with its own pair of lines to A and to B, and all of them open by the same amount.`}`}
        width={260} height={260} style={{flexShrink:0}}>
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
        {/* Out past the chord, in the segment between AB and the rim, which
            is empty. The halo stays so the label holds its own against the
            circle's stroke if the geometry ever changes.

            The number is named ∠AOB and the dot it belongs to is named O,
            because 120° standing alone at an unlabelled dot inside the
            circle reads as the angle the question is about, and it is not:
            it is the central angle, twice ∠APB. A reader who takes it for
            ∠APB sees the reading halve the moment P lands and concludes the
            angle moves, which is the opposite of what the figure is here to
            show. */}
        <text {...figHalo(pal.card)} x={centralArcLabelPt.x} y={centralArcLabelPt.y-3} fontSize={12} fontFamily="DM Mono"
          fill={TXT(pal.navy, dark)} fontWeight={700} textAnchor="middle">∠AOB</text>
        <text {...figHalo(pal.card)} x={centralArcLabelPt.x} y={centralArcLabelPt.y+15} fontSize={15} fontFamily="DM Mono"
          fill={TXT(pal.navy, dark)} fontWeight={700} textAnchor="middle">120°</text>
        <circle cx={O.x} cy={O.y} r={3} fill={pal.navy}/>
        <text {...figHalo(pal.card)} x={O.x+7} y={O.y+16} fontSize={13} fontFamily="DM Mono"
          fill={TXT(pal.navy, dark)} fontWeight={700}>O</text>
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
          style={{fontFamily:"'DM Mono',monospace",fontSize:"clamp(1.75rem,7.2vw,2.3rem)",fontWeight:800,color:pal.goldT,lineHeight:1.15}}>
          ∠APB = {inscribed.toFixed(1)}°
        </motion.div>}
        {inscribed!==null&&<div style={{display:"flex",alignItems:"center",gap:"0.5rem",flexWrap:"wrap",
          marginTop:"0.4rem",fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:700}}>
          <span style={{color:pal.navyT}}>{ARC}° at O</span>
          <span style={{color:pal.ink2}}>÷ 2 =</span>
          <span style={{color:pal.goldT}}>{(ARC/2).toFixed(0)}° at P</span>
        </div>}
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,color:pal.ink,marginTop:"0.45rem"}}>
          {/* One drop says what it is: one drop. Claiming "always the same
              angle" off a single data point is the exact habit the module
              spends eight slides arguing against. */}
          {tries===0?"Drop it, and keep your eye on the angle."
            :tries===1?"One drop down. Put P somewhere else and compare."
            :`Dropped ${tries===1?"once":tries===2?"twice":`${tries} times`}, always the same angle.`}
        </div>
        {history.length>=2&&<div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700,color:pal.goldT,marginTop:"0.35rem",opacity:0.85}}>
          faint gold lines = every P you’ve already tried
        </div>}
      </div>
    </div>

    {/* The verdict on the call taken above, and the gate on the theorem below
        it. The Insight waits for two drops, which is the smallest amount of
        evidence that makes "always" mean anything; rendering it from the
        moment the slide opens would make the whole finding available by
        scrolling past the playground. */}
    {tries>=2&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}
      className="kaus-cardx" style={{display:"flex",gap:"0.85rem",alignItems:"flex-start",borderRadius:12,
        padding:"0.95rem 1.15rem",marginBottom:"1.2rem",
        borderLeft:`5px solid ${call==="same"?"#2D5A4E":pal.gold}`,
        background:call==="same"
          ? (dark?"rgba(45,90,78,0.2)":"rgba(45,90,78,0.11)")
          : (dark?`${pal.gold}16`:`${pal.gold}0c`)}}>
      <span style={{fontSize:"1.3rem",flexShrink:0,lineHeight:1.3,
        color:TXT(call==="same"?"#2D5A4E":pal.gold, dark),fontWeight:800}}>{call==="same"?"✓":"✗"}</span>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.65}}>
        {call==="same"
          ? <>Your call held. {tries} different positions for P, one number for ∠APB, and P was
            never the thing deciding it.</>
          : <>You called it for the angle moving. It has not moved once in {tries} drops, and P is
            the only thing on that diagram you changed, so whatever fixes ∠APB is not P.</>}
      </div>
    </motion.div>}

    {tries>=2&&<Insight dark={dark} col={pal.navy} title="The Inscribed Angle Theorem"
      terms={[{sym:"∠APB",desc:"always 60°, exactly half the 120° angle A and B make at the centre",accent:pal.gold}]}>
      However many times you dropped P, ∠APB always landed on the same number. Anywhere P sits on{" "}
      <i>that</i> arc, the angle it sees between A and B depends only on the arc between them,
      never on where along it P happens to be. Walk P across the chord to the other arc and it
      changes, to 120° here, the supplement, which is the same theorem seen from the other side.
      <div className="kaus-cardx" style={{background:dark?`${pal.gold}16`:`${pal.gold}0d`,border:`1.5px solid ${pal.gold}40`,
        borderRadius:12,padding:"0.95rem 1.15rem",margin:"0.9rem 0"}}>
        {/* A 150-WORD PARAGRAPH STOOD HERE AND IT WAS A CHAIN WEARING PROSE.
            The order IS the proof (radii, then the exterior angle, then the
            one case split), and in a single block the reader could not count
            the steps or find the place where the argument forks. Nothing is
            removed and no slide moved: the same sentences, one beat per rung.
            Simone approved reshaping inside a card on 2026-11-16. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
          lineHeight:1.75,marginBottom:"0.7rem"}}>
          Here is why, and the whole of it rests on one thing: every radius has the same length.
          For any two points on a circle, the angle their chord makes{" "}
          <strong style={{color:pal.goldT}}>at the centre</strong> is always exactly{" "}
          <strong style={{color:pal.goldT}}>double</strong> the angle that same chord makes from
          the far arc.
        </div>
        <StepChain dark={dark} col={pal.gold} bare
          label="Draw OP as well as OA and OB" verdict="three radii, two isosceles triangles"
          steps={[
            <>OA, OB and OP are all radii, so they are all the same length. That makes OAP and
              OBP <strong style={{color:pal.goldT}}>isosceles</strong>, and an isosceles triangle
              has its two base angles equal: the angle at A equals the angle OPA, and the angle at
              B equals the angle OPB.</>,
            <>An exterior angle of a triangle is the sum of the two it does not touch. So the
              angle at O on the A side is <strong style={{color:pal.goldT}}>twice OPA</strong>,
              and on the B side <strong style={{color:pal.goldT}}>twice OPB</strong>. The doubling
              is already there, one triangle at a time.</>,
            <>Now the one place the argument forks. If OP falls between PA and PB, add the two
              halves and the central angle is twice the whole angle at P. If P sits close enough
              to A or to B that OP swings outside them, subtract instead, and the same doubling
              drops out. Two cases, one answer, and no third case exists.</>,
          ]}
          coda={{k:"And that is why nothing moves",read:<>The centre angle cannot change while A
            and B stay put, so nothing on that arc can change either. That one fact is quietly
            running everything below.</>}}/>
      </div>
      Push A and B all the way apart, until the line between them cuts straight through the
      centre, a diameter. The central angle is now 180°, so the inscribed angle is locked to
      exactly half of that: <strong style={{color:pal.goldT}}>90°</strong>, always, from
      absolutely anywhere on the circle. That special case has its own name:{" "}
      <strong>Thales’ Theorem</strong>, one of the most reused single facts in olympiad
      geometry.
      <div style={{display:"flex",alignItems:"center",gap:"0.9rem",margin:"0.8rem 0"}}>
        {/* The paragraph beside this says the angle is locked to 90 from
            anywhere on the circle. The thumbnail is the one drawing of it,
            and the small square in the corner is where the claim lands. */}
        <svg role="img" aria-label="A circle with a straight line drawn right through its centre, from one side of the rim to the other. A third point on the rim above is joined to both ends of that line, and the corner where the two joins meet carries a small square: a right angle."
          width={130} height={82}>
          <circle cx={65} cy={41} r={34} fill="none" stroke={dark?"rgba(255,255,255,0.25)":"rgba(0,0,0,0.15)"} strokeWidth={1.5}/>
          <line x1={31} y1={41} x2={99} y2={41} stroke={pal.bronze} strokeWidth={2}/>
          <line x1={31} y1={41} x2={48} y2={11.6} stroke={pal.gold} strokeWidth={2}/>
          <line x1={99} y1={41} x2={48} y2={11.6} stroke={pal.gold} strokeWidth={2}/>
          <polyline points="44,18.5 50.9,22.5 54.9,15.6" fill="none" stroke={pal.gold} strokeWidth={1.5}/>
          <circle cx={31} cy={41} r={4} fill={pal.bronze}/><circle cx={99} cy={41} r={4} fill={pal.bronze}/>
          <circle cx={48} cy={11.6} r={4.5} fill={pal.gold}/>
        </svg>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.6,fontStyle:"italic"}}>
          Diameter as the base, any third point on the circle: always a right angle.
        </div>
      </div>
      Chain four points into a quadrilateral and the same theorem gives another fact free:
      opposite angles add to 180°. Each is half the arc facing it, the two arcs make the whole
      circle, so the two angles make half of 360°.
    </Insight>}

    <SlideVerdict dark={dark}/>
    {tries>=2&&<Next dark={dark} onClick={next} label="The remainders a square can never leave →"/>}
  </>
}

// ── S5: Number theory, a taste ────────────────────────────────────────────
function Oly_S5({next,dark}){
  const pal=P(dark)
  const[tried,setTried]=useState({})
  // The four n² mod 4 remainders the reader works out; see the note below.
  const[modPick,setModPick]=useState({})
  const[revealed,setRevealed]=useState(false)
  const[call,setCall]=useState(null)
  const tally=useSlideTallies()
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"})},[])
  useEffect(()=>{return piPresence("exploring",8000)},[])

  function tryPair(r,c){setTried(t=>({...t,[`${r}-${c}`]:(r*r+c*c)%4}))}
  const cellsTried=Object.keys(tried).length

  return <>
    <SlideIntro dark={dark} beats={[
      { mood:"thinking", eyebrow:"Coach Pi",
        text:"Sixteen cases is not giving up and checking everything. Sixteen cases that between them cover every pair of integers alive is a proof." },
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <div className="kaus-eyebrow" style={{display:"flex",alignItems:"center",gap:"0.55rem",marginBottom:"1.3rem"}}>
        <div style={{width:"20px",height:"3px",borderRadius:"2px",background:pal.bronze,flexShrink:0}}/>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,
          color:pal.bronzeT,textTransform:"uppercase",letterSpacing:"0.17em"}}>
          Area 3 of 4 · Number Theory
        </div>
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.9rem,8vw,2.6rem)",fontWeight:800,
        color:pal.ink,lineHeight:1.2,letterSpacing:"-0.015em",marginBottom:"0.7rem"}}>
        Sometimes, checking everything is the trick.
      </div>
      {/* The technique is the one thing this slide teaches, so it gets the
          hero band; the history, the exhaustive-cases point and the hand-off
          to the grid sit around it at their proper weights. */}
      {/* THE THREAD: one quiet line saying where the reader has just come from.
          Every chapter wears the same shape for it, so it reads as a hand-off
          rather than as the first sentence of the lesson. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.24rem,4vw,1.34rem)",
        fontWeight:500,color:pal.ink,lineHeight:1.6,
        marginTop:"0.75rem",marginBottom:"1rem",
        padding:"0.85rem 1rem",borderRadius:14,
        borderLeft:`5px solid ${pal.sand}`,
        background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>
        Angle-chasing forces a result by following one moving thing. Number theory does it by
        herding a number into a small box and checking every corner of it.
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
        color:pal.ink,lineHeight:1.78,marginBottom:"0.7rem"}}>
        {/* “Among the oldest” rather than “the oldest”: the Elements is mostly
            geometry, and geometry was being done in Babylon and Egypt long
            before Euclid wrote any of it down, so the date below supports a
            claim of great age and not a claim of first place. */}
        Number theory is among the oldest of the four territories. Euclid was already proving facts
        about primes over 2,300 years ago: hand him any finite list of primes and he would{" "}
        <strong style={{color:pal.goldT}}>multiply them together, add one, and show you that
        whatever divides the result cannot be any prime on your list</strong>.
      </div>
      <div className="kaus-cardx" style={{padding:"1rem 1.1rem",borderRadius:12,marginBottom:"0.8rem",
        border:`2px solid ${pal.bronze}50`,background:dark?`${pal.bronze}10`:`${pal.bronze}07`}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
          letterSpacing:"0.1em",textTransform:"uppercase",color:pal.bronzeT,marginBottom:"0.4rem"}}>
          Its secret weapon
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:700,
          color:pal.ink,lineHeight:1.45}}>
          Stop wrestling with the numbers themselves. Reason about{" "}
          <span style={{color:pal.bronzeT}}>what’s left over</span> after dividing by something small.
        </div>
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
        color:pal.ink,lineHeight:1.78,marginBottom:"0.7rem"}}>
        The opening puzzle warned you off brute force, but a sharp competitor also knows exactly
        when a problem collapses down to a <em>handful</em> of cases, and then{" "}
        <strong style={{color:pal.bronzeT}}>checking every single one isn’t cheating, it’s the
        entire proof</strong>.
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
        fontWeight:600,color:pal.ink,lineHeight:1.72,marginBottom:"1.4rem"}}>
        Watch it happen below. Four values of n are enough to see it, and the line under them is what carries it to the rest.
      </div>
    </motion.div>

    <div style={{display:"flex",gap:"0.7rem",marginBottom:"1.7rem",flexWrap:"wrap",justifyContent:"center"}}>
      {[0,1,2,3].map((n,i)=>{
        const sq=n*n
        return <motion.div key={n} initial={{opacity:0,y:12}} animate={{opacity:1,y:0}}
          transition={{delay:i*0.06,duration:0.4}}
          style={{padding:"0.95rem 0.65rem",borderRadius:12,background:pal.card,minWidth:100,
            border:`1.5px solid ${pal.bdr}`,textAlign:"center",
            boxShadow:dark?"0 4px 16px rgba(0,0,0,0.28)":"0 4px 12px rgba(0,0,0,0.07)"}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:700,color:pal.ink}}>
            n = {n}
          </div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",color:pal.ink2,
            marginTop:"0.3rem"}}>
            n² = {sq}
          </div>
          <div style={{height:1,background:pal.bdr,margin:"0.6rem 0"}}/>
          {/* THE FOUR REMAINDERS WERE PRINTED, and they are the discovery of
              the slide: squares leave only 0 or 1 behind, never 2 and never
              3, which is the whole reason a² + b² cannot be 3 mod 4. It is
              also one division each. So the reader does the four divisions,
              and the pattern is something they found rather than something
              they were shown. */}
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.4rem",fontWeight:800,color:pal.goldT,
            whiteSpace:"nowrap"}}>
            {sq} mod 4 = {modPick[n]===sq%4 ? sq%4 : "?"}
          </div>
          {/* FOUR CARDS, FOUR IDENTICAL ROWS OF 0 1 2 3. Which division is
              being done is printed on the card, directly above the row, so
              a reader moving by tab met sixteen buttons carrying four names
              between them. The row takes the division as its name. */}
          {modPick[n]!==sq%4&&<div role="group" aria-label={`${sq} mod 4`}
            style={{display:"flex",gap:"0.25rem",justifyContent:"center",
            marginTop:"0.45rem"}}>
            {[0,1,2,3].map(v=>{
              const wrong=modPick[n]===v
              return(
                <motion.button key={v}
                  onClick={()=>{setModPick(r=>({...r,[n]:v}));playSound(v===sq%4?"discover":"wrong")}}
                  animate={wrong?{x:[0,-5,5,-3,3,0]}:{x:0}}
                  transition={{x:{duration:0.4}}}
                  whileHover={{y:-1}} whileTap={{scale:0.94}}
                  style={{width:30,height:30,borderRadius:8,cursor:"pointer",padding:0,
                    fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
                    border:`1.5px solid ${wrong?"#A32D2D":pal.bdr}`,
                    background:wrong?(dark?"rgba(163,45,45,0.2)":"rgba(163,45,45,0.1)")
                      :(dark?"rgba(255,255,255,0.05)":"#fff"),
                    color:TXT(wrong?"#A32D2D":pal.ink, dark)}}>{v}</motion.button>
              )
            })}
          </div>}
        </motion.div>
      })}
    </div>

    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}
      className="kaus-cardx" style={{background:dark?`${pal.navy}14`:`${pal.navy}09`,border:`1.5px solid ${pal.navy}35`,
        borderRadius:12,padding:"0.9rem 1.1rem",marginBottom:"1rem"}}>
      {/* EIGHTEEN RENDERED LINES HOLDING THREE DIFFERENT THINGS: what the
          picture says, the algebra that makes it certain, and the count that
          turns infinity into sixteen. The algebra is two cases and nothing
          else, so it is drawn as two cases side by side, and the question at
          the end is set as a question rather than as the last sentence of a
          block. */}
      <div className="kaus-prose" style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
        color:pal.ink,lineHeight:1.75}}>
        Every gold line says the same thing: a square is{" "}
        <strong style={{color:pal.goldT}}>0 or 1 mod 4</strong>. Never 2, never 3. And you do not
        have to trust the picture.
      </div>
      <div style={{display:"grid",gap:"0.45rem",marginTop:"0.6rem",
        gridTemplateColumns:"repeat(auto-fit,minmax(min(185px, 100%),1fr))"}}>
        {[
          {k:"x is even", a:"x = 2m", b:"(2m)² = 4m²", r:"0"},
          {k:"x is odd",  a:"x = 2m+1", b:"(2m+1)² = 4(m²+m) + 1", r:"1"},
        ].map(({k,a,b,r})=>(
          <div key={k} style={{minWidth:0,padding:"0.6rem 0.75rem",borderRadius:12,
            border:`1.5px solid ${pal.gold}55`,background:dark?`${pal.gold}14`:`${pal.gold}0a`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",fontWeight:800,
              letterSpacing:"0.1em",textTransform:"uppercase",color:pal.goldT,
              marginBottom:"0.3rem"}}>{k}</div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",color:pal.ink,
              lineHeight:1.5,overflowWrap:"anywhere"}}>{a}</div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",color:pal.ink,
              lineHeight:1.5,overflowWrap:"anywhere"}}>{b}</div>
            <div style={{marginTop:"0.3rem",fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",
              fontWeight:800,color:pal.goldT}}>lands on {r}</div>
          </div>
        ))}
      </div>
      <div className="kaus-prose" style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
        color:pal.ink,lineHeight:1.75,marginTop:"0.6rem"}}>
        There is no third kind of integer to try.
      </div>
      <div className="kaus-prose" style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
        color:pal.ink,lineHeight:1.75,marginTop:"0.6rem",paddingTop:"0.6rem",
        borderTop:`1px solid ${pal.navy}30`}}>
        x has 4 possible remainders and so does y. That is{" "}
        <strong style={{color:pal.goldT,whiteSpace:"nowrap"}}>16 pairs</strong>, and every pair of
        whole numbers that will ever exist is one of them. Sixteen checks instead of infinity.
      </div>
      <div style={{marginTop:"0.75rem",paddingTop:"0.65rem",
        borderTop:`1px solid ${pal.navy}30`}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",fontWeight:800,
          letterSpacing:"0.11em",textTransform:"uppercase",color:TXT(pal.navy, dark),
          marginBottom:"0.3rem"}}>Before you tap anything</div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.32rem",fontWeight:700,
          color:pal.ink,lineHeight:1.5}}>
          Can x² + y² leave remainder 3 when divided by 4?
        </div>
      </div>
    </motion.div>

    {/* The call has to come before the grid, or the grid is a search rather
        than a test of anything. */}
    {call===null
      ?<div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(200px, 100%), 1fr))",
        gap:"0.55rem",marginBottom:"1.1rem"}}>
        {[{k:"yes",t:"Yes, somewhere in those 16"},{k:"no",t:"No, not once in all 16"}].map(({k,t})=>(
          <motion.button key={k} whileHover={{y:-2,scale:1.02}} whileTap={{scale:0.97}}
            onClick={()=>{setCall(k);tally.mark("mod4",k==="no",true)}}
            style={{padding:"0.8rem 0.9rem",borderRadius:12,cursor:"pointer",
              border:`2px solid ${pal.navy}`,background:dark?`${pal.navy}20`:`${pal.navy}10`,
              color:pal.ink,fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:700,
              lineHeight:1.4,textAlign:"left"}}>{t}</motion.button>
        ))}
      </div>
      :<div style={{borderLeft:`5px solid ${pal.navy}`,borderRadius:"0 12px 12px 0",
        padding:"0.7rem 1rem",marginBottom:"1.1rem",
        background:dark?`${pal.navy}14`:`${pal.navy}09`,
        fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.72}}>
        {call==="no"
          ?<>You called it: not once. Now go and make the sixteen cells say so, because a call is
            not a proof until every case has been looked at.</>
          :<>You called yes. Sixteen cells and no more, so one of them will settle this
            either way. Go and find your 3.</>}
      </div>}

    {/* The caption keeps the meaning of a cell and the instruction sits on a
        pill beside it, so one line is not carrying both. */}
    <div style={{display:"flex",alignItems:"center",gap:"0.7rem",flexWrap:"wrap",marginBottom:"0.8rem"}}>
      <span style={{display:"inline-flex",alignItems:"center",gap:"0.45rem",
        fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
        letterSpacing:"0.08em",textTransform:"uppercase",color:pal.navyT,
        background:dark?`${pal.navy}22`:`${pal.navy}12`,border:`1.5px solid ${pal.navy}`,
        borderRadius:20,padding:"0.35rem 0.85rem",flexShrink:0}}>
        <motion.span animate={{scale:[1,1.2,1]}} transition={{duration:1.5,repeat:Infinity,ease:"easeInOut"}}
          style={{display:"inline-block"}}>👆</motion.span>
        Tap a cell
      </span>
      <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",color:pal.ink2,flex:1,minWidth:200,lineHeight:1.55}}>
        Every cell is <strong className="kaus-nowrap" style={{color:pal.ink}}>(x²+y²) mod 4</strong> for its row’s x and
        column’s y, one of the 16 combinations above.
      </span>
    </div>

    <div style={{display:"flex",gap:"1.2rem",flexWrap:"wrap",marginBottom:"1.4rem"}}>
      <div style={{padding:"0.9rem",borderRadius:12,background:pal.card,border:`1.5px solid ${pal.bdr}`,
        boxShadow:dark?"0 6px 22px rgba(0,0,0,0.32)":"0 6px 18px rgba(0,0,0,0.08)"}}>
      <div style={{display:"grid",gridTemplateColumns:"repeat(5,1fr)",gap:"5px",width:245}}>
        <div style={{display:"flex",alignItems:"center",justifyContent:"center",textAlign:"center",
          fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,color:pal.ink2,lineHeight:1.25,
          fontStyle:"italic"}}>
          x²+y²<br/>mod 4
        </div>
        {[0,1,2,3].map(c=><div key={c} style={{textAlign:"center",fontFamily:"'DM Mono',monospace",
          fontSize:"1.12rem",color:pal.bronzeT,fontWeight:800,alignSelf:"center"}}>y≡{c}</div>)}
        {[0,1,2,3].map(r=><React.Fragment key={r}>
          <div style={{textAlign:"center",fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
            color:pal.bronzeT,fontWeight:800,alignSelf:"center"}}>x≡{r}</div>
          {[0,1,2,3].map(c=>{
            const key=`${r}-${c}`
            const val=(r*r+c*c)%4
            const show=revealed||tried[key]!==undefined
            return <motion.button key={c} whileHover={show?{}:{scale:1.08,boxShadow:`0 3px 10px ${pal.navy}35`}} whileTap={{scale:0.92}}
              initial={false} animate={show?{scale:[0.75,1.08,1]}:{scale:1}} transition={{duration:0.35}}
              onClick={()=>tryPair(r,c)}
              // SIXTEEN CELLS, EVERY ONE OF THEM A BUTTON CALLED "?". The
              // grid is the slide's whole argument and a screen reader heard
              // sixteen unnamed controls; each one now says which pair of
              // remainders it is and, once opened, what it came to.
              aria-label={show
                ? `x ≡ ${r}, y ≡ ${c}: the sum of the squares is ${val} mod 4`
                : `Try x ≡ ${r} with y ≡ ${c}`}
              style={{aspectRatio:"1",borderRadius:6,
                border:show?`1px solid ${val===3?"#c83030":pal.bdr}`:`1.5px dashed ${pal.bdr}`,
                background:!show?pal.bg2:(val===3?"#c83030":val===0||val===1?`${pal.goldF}30`:pal.bg2),
                color:TXT(!show?pal.ink2:(val===3?"#fff":pal.ink), dark),fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",
                fontWeight:800,cursor:"pointer",
                boxShadow:show&&val===3?"0 2px 8px rgba(200,48,48,0.4)":"none"}}>
              {show?val:"?"}
            </motion.button>
          })}
        </React.Fragment>)}
      </div>
      </div>
      <div style={{flex:1,minWidth:180,display:"flex",flexDirection:"column",gap:"0.6rem",justifyContent:"center"}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,color:pal.ink2}}>
          {cellsTried}/16 combinations tried
        </div>
        {/* The slide's whole claim is that 3 never appears. This tally lights
            up each residue the moment a cell shows it and keeps 3 visibly
            dark, so the absence is something the reader watches accumulate
            while clicking, rather than prose arriving after the reveal. */}
        {cellsTried>0&&<div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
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
                  justifyContent:"center",fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",
                  fontWeight:800,
                  border:seen?`2px solid ${c}`:`1.5px dashed ${pal.bdr}`,
                  background:seen?(dark?`${c}2a`:`${c}18`):"transparent",
                  color:TXT(seen?c:pal.ink2, dark),opacity:seen?1:0.5}}>
                {v}
              </motion.div>
            })}
          </div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700,
            color:TXT(Object.values(tried).includes(3)?"#c83030":pal.ink2, dark),marginTop:"0.4rem"}}>
            {Object.values(tried).includes(3)?"a 3 appeared":"still no 3"}
          </div>
        </div>}
        {/* Once all sixteen are on screen this button has nothing left to
            do, and it was staying put above two thousand pixels of them. */}
        {!revealed && (
          <motion.button whileHover={{y:-1}} whileTap={{scale:0.97}} onClick={()=>{setRevealed(true);coachSay?.("exploring","Not one 3 in sixteen cells. And sixteen was every case there is.")}}
            style={{padding:"0.6rem 1rem",background:pal.navyF,border:"none",borderRadius:6,
              color:"#fff",fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
              cursor:"pointer"}}>Reveal all 16 →</motion.button>
        )}
      </div>
    </div>

    {/* THIRTY-ONE RENDERED LINES IN ONE CARD, measured on a phone, holding
        three separate things: what the grid showed, the two lines that turn
        that into a proof, and a number to try it on. The two lines ARE the
        proof, so they are two steps; and the three numbers at the end are
        three numbers, so they are shown as three, with their residues and
        their verdicts, which is the whole argument in one glance. */}
    {revealed&&<Insight dark={dark} col={pal.navy} title="What the 16 cells prove">
      Every one of the 16 cells lands on 0, 1, or 2, never a{" "}
      <strong style={{color:TXT("#c83030", dark)}}>3</strong>. Not a coincidence, not a pattern that just
      happens to hold for small numbers: with only 4 possible residues mod 4, those 16 cells
      cover every combination that could ever exist. The absence is total.

      <ProofStep dark={dark} col={pal.gold} n={1} label="The right-hand side">
        4z+3 is always ≡3 (mod 4), by definition, for any integer z.
      </ProofStep>
      <ProofStep dark={dark} col={pal.gold} n={2} label="The left-hand side">
        And x²+y² can never land on 3 (mod 4), as you just watched exhaustively.
      </ProofStep>
      <ProofTurn dark={dark} col={pal.navy}>So the two can never meet</ProofTurn>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",lineHeight:1.8,
        marginTop:"0.5rem"}} className="kaus-prose">
        <strong style={{color:pal.goldT}}>x² + y² = 4z + 3 has no integer solutions at all</strong>:
        not “probably none,” not “none found yet.” None, ever, proven by 16 cases because 16 cases
        really was every case.
      </div>

      <ProofTurn dark={dark} col={pal.navy}>Try it on a real number</ProofTurn>
      <div style={{display:"grid",gap:"0.45rem",marginTop:"0.5rem",
        gridTemplateColumns:"repeat(auto-fit,minmax(min(190px, 100%),1fr))"}}>
        {[
          {n:"43", r:"3", bad:true,  say:<>However long you search, you will never find two
            integers whose squares add up to it.</>},
          {n:"50", r:"2", bad:false, say:<>50 = 1² + 7². Residue 2, which is not forbidden.</>},
          {n:"8",  r:"0", bad:false, say:<>8 = 2² + 2². Residue 0, which is not forbidden.</>},
        ].map(({n,r,bad,say})=>{
          const c=bad?"#c83030":pal.gold
          return <div key={n} style={{minWidth:0,padding:"0.6rem 0.75rem",borderRadius:12,
            border:`1.5px solid ${c}55`,background:dark?`${c}14`:`${c}0a`}}>
            <div style={{display:"flex",alignItems:"baseline",gap:"0.4rem",marginBottom:"0.25rem"}}>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",fontWeight:800,
                color:TXT(c, dark)}}>{n}</span>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",fontWeight:700,
                letterSpacing:"0.08em",textTransform:"uppercase",color:pal.ink2}}>
                mod 4 = {r}
              </span>
            </div>
            <div className="kaus-prose" style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
              color:pal.ink,lineHeight:1.55}}>{say}</div>
          </div>
        })}
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",lineHeight:1.8,
        marginTop:"0.6rem"}} className="kaus-prose">
        One small grid, and an infinite search question is already closed.
      </div>
    </Insight>}

    {/* THE SAME MOVE, ONE BASE OVER. This chapter declares a
        `units-digit-cycles` skill and the practice pool asks for the last
        digit of 7^2023, and neither the words "units digit" nor "cycle"
        appeared anywhere in the module. It goes here rather than anywhere
        else because it is not a second technique: it is this slide's own
        technique, reasoning about the remainder instead of the number, run
        mod 10 instead of mod 4. Nothing on the slide moves to make room; it
        is a card at the end of the argument it extends. */}
    {revealed&&<div style={{borderRadius:16,padding:"1rem 1.1rem",margin:"0.9rem 0",
      border:`2px solid ${pal.gold}55`,background:dark?`${pal.gold}10`:`${pal.gold}07`}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
        letterSpacing:"0.1em",textTransform:"uppercase",color:pal.goldT,
        marginBottom:"0.35rem"}}>the same move, one base over</div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:800,
        color:pal.ink,lineHeight:1.35,marginBottom:"0.5rem"}}>
        What is the last digit of 7<sup>2023</sup>?
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
        lineHeight:1.8,marginBottom:"0.6rem"}}>
        That number has over seventeen hundred digits and nobody is going to compute it. But the
        last digit of a product depends on the last digits alone, which is the same sentence as
        above with <strong style={{color:pal.goldT}}>mod 10</strong> in place of mod 4. So keep
        multiplying by 7 and watch only the end.
      </div>
      <div style={{display:"flex",gap:"0.4rem",flexWrap:"wrap",marginBottom:"0.6rem"}}>
        {[["7¹","7"],["7²","9"],["7³","3"],["7⁴","1"],["7⁵","7 again"]].map(([k,v],i)=>(
          <div key={k} style={{minWidth:0,flex:"1 1 72px",borderRadius:12,padding:"0.5rem 0.4rem",
            textAlign:"center",border:`1.5px solid ${i===4?pal.gold:`${pal.gold}55`}`,
            background:i===4?(dark?`${pal.gold}22`:`${pal.gold}14`):"transparent"}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:800,
              color:pal.ink2}}>{k}</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:800,
              color:pal.goldT,lineHeight:1.3}}>{v}</div>
          </div>
        ))}
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
        lineHeight:1.8}}>
        It has nowhere else to go: there are only ten possible last digits, so the run has to
        repeat, and it does, every <strong style={{color:pal.goldT}}>four</strong> steps. Now
        2023 = 4×505 + 3, so 7<sup>2023</sup> sits three steps into a fresh turn of the cycle,
        and its last digit is <strong style={{color:pal.goldT}}>3</strong>. The number itself was
        never computed, and never needed to be.
      </div>
    </div>}

    <SlideVerdict dark={dark}/>
    {revealed&&<Next dark={dark} onClick={next} label="The argument no amount of checking can match →"/>}
  </>
}

// ── S6: Combinatorics, a taste ────────────────────────────────────────────
// ── Six at a party ───────────────────────────────────────────────────────────
// WHY THIS IS DRAWN AND NOT DESCRIBED. The claim is about a coloured
// graph: six people, fifteen relationships, two colours. The slide stated
// that in words and then ran an argument over it, which asks the reader to
// hold fifteen edges in their head and hope. They are on the page now.
// NOTHING HERE ASSERTS THE THEOREM. Every party is a genuinely random
// colouring of the fifteen pairs, and the three are found by searching the
// twenty triples of THAT party. The reader throws parties and the search
// keeps coming back with one, which is the fact, happening, rather than a
// sentence promising it.
const PARTY_LET = ["A","B","C","D","E","F"]
const PARTY_PAIRS = (() => {
  const out = []
  for (let i = 0; i < 6; i++) for (let j = i + 1; j < 6; j++) out.push([i, j])
  return out
})()
const PARTY_PTS = Array.from({ length: 6 }, (_, i) => {
  const a = (-90 + i * 60) * Math.PI / 180
  return { x: 165 + 104 * Math.cos(a), y: 152 + 104 * Math.sin(a) }
})
const PARTY_IDX = (i, j) => PARTY_PAIRS.findIndex(([a, b]) => a === Math.min(i, j) && b === Math.max(i, j))
function dealParty(){ return PARTY_PAIRS.map(() => Math.random() < 0.5) }
function forcedThree(edges){
  const knows = (i, j) => edges[PARTY_IDX(i, j)]
  for (let i = 0; i < 6; i++) for (let j = i + 1; j < 6; j++) for (let k = j + 1; k < 6; k++) {
    if (knows(i, j) === knows(i, k) && knows(i, k) === knows(j, k))
      return { trio: [i, j, k], friends: knows(i, j) }
  }
  return null
}
function SixParty({ dark }){
  const pal = P(dark)
  const [edges, setEdges] = useState(dealParty)
  const [shown, setShown] = useState(false)
  const [thrown, setThrown] = useState(1)
  const [seen, setSeen] = useState(0)
  const found = forcedThree(edges)
  const trio = shown && found ? found.trio : null
  const inTrio = (i, j) => !!trio && trio.includes(i) && trio.includes(j)
  const FRIEND = pal.gold, STRANGER = pal.navy
  const lab = trio
    ? `Party ${thrown}. ${PARTY_LET[trio[0]]}, ${PARTY_LET[trio[1]]} and ${PARTY_LET[trio[2]]} are three mutual ${found.friends ? "friends" : "strangers"}.`
    : `Party ${thrown} of six people, every pair either friends or strangers. The three have not been named yet.`
  const btn = (on) => ({
    padding:"0.7rem 1rem", borderRadius:12, cursor:on?"pointer":"default",
    border:`2px solid ${on?pal.bronze:pal.bdr}`,
    background: on ? (dark?`${pal.bronze}1c`:`${pal.bronze}0d`) : "transparent",
    color: on ? pal.ink : pal.ink2, fontFamily:"'DM Mono',monospace",
    fontSize:"1rem", fontWeight:800, letterSpacing:"0.04em", minHeight:48,
  })
  return <div style={{ marginTop:"0.9rem", marginBottom:"0.3rem" }}>
    {/* The legend is the only way to read the picture, so it is above it. */}
    <div style={{ display:"flex", gap:"1.1rem", flexWrap:"wrap", alignItems:"center",
                  fontFamily:"'DM Mono',monospace", fontSize:"0.95rem", fontWeight:700,
                  color:pal.ink2, marginBottom:"0.5rem" }}>
      <span style={{ display:"flex", alignItems:"center", gap:"0.4rem" }}>
        <span aria-hidden="true" style={{ width:22, height:3, background:FRIEND, borderRadius:2 }}/>
        friends
      </span>
      <span style={{ display:"flex", alignItems:"center", gap:"0.4rem" }}>
        <span aria-hidden="true" style={{ width:22, height:3, background:STRANGER, borderRadius:2 }}/>
        strangers
      </span>
    </div>
    <svg viewBox="0 0 330 300" role="img" aria-label={lab}
      style={{ width:"100%", display:"block", maxWidth:360, margin:"0 auto" }}>
      {PARTY_PAIRS.map(([i, j], k) => {
        const on = inTrio(i, j)
        return <line key={k} x1={PARTY_PTS[i].x} y1={PARTY_PTS[i].y}
          x2={PARTY_PTS[j].x} y2={PARTY_PTS[j].y}
          stroke={edges[k] ? FRIEND : STRANGER}
          strokeWidth={on ? 5 : 2}
          strokeLinecap="round"
          opacity={trio ? (on ? 1 : 0.16) : 0.85}/>
      })}
      {PARTY_PTS.map((p, i) => {
        const on = !!trio && trio.includes(i)
        return <g key={i}>
          <circle cx={p.x} cy={p.y} r={17}
            fill={on ? (found.friends ? FRIEND : STRANGER) : pal.card}
            stroke={on ? (found.friends ? FRIEND : STRANGER) : pal.bdr} strokeWidth={2}/>
          <text x={p.x} y={p.y + 6} textAnchor="middle" fontSize={17}
            fontFamily="'DM Mono',monospace" fontWeight={800}
            fill={on ? "#fff" : pal.ink2}>{PARTY_LET[i]}</text>
        </g>
      })}
    </svg>
    <div style={{ display:"flex", gap:"0.55rem", flexWrap:"wrap", marginTop:"0.6rem" }}>
      <motion.button type="button" whileTap={{ scale:0.96 }}
        onClick={() => { setEdges(dealParty()); setShown(false); setThrown(t => t + 1) }}
        style={btn(true)}>
        🎉 Throw another party
      </motion.button>
      <motion.button type="button" whileTap={{ scale:0.96 }} disabled={shown}
        onClick={() => { setShown(true); setSeen(s => s + 1); playSound("discover") }}
        style={btn(!shown)}>
        {shown ? "There they are" : "Where are the three?"}
      </motion.button>
    </div>
    {/* The count is the argument in its shortest form: it has never not
        worked, and the reader is the one who kept throwing. */}
    {seen > 0 && <div style={{ marginTop:"0.55rem", fontFamily:"'DM Mono',monospace",
      fontSize:"1.02rem", fontWeight:800, color:TXT(pal.bronze, dark) }}>
      {thrown} part{thrown === 1 ? "y" : "ies"} thrown · {seen} with three of a kind
    </div>}
  </div>
}

function Oly_S6({next,dark}){
  const pal=P(dark)
  const[points,setPoints]=useState([])
  const[toldFull,setToldFull]=useState(false)
  const[whyFive,setWhyFive]=useState(null)
  const[partyOpen,setPartyOpen]=useState(false)
  const fiveTally=useSlideTallies()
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
    const clamp=v=>Math.min(1,Math.max(0,v))
    const fx=clamp(((e.clientX-rect.left)/scale-PAD)/SIZE)
    const fy=clamp(((e.clientY-rect.top)/scale-PAD)/SIZE)
    setPoints(p=>[...p,{x:fx,y:fy}])
  }
  function scatter(){
    setPoints(Array.from({length:5},()=>({x:0.05+Math.random()*0.9,y:0.05+Math.random()*0.9})))
  }
  function resetPts(){setPoints([]);setToldFull(false)}
  // THE SQUARE IS PLACED WITH A MOUSE AND THERE WAS NO OTHER WAY IN.
  // Scatter throws all five at once, which skips the thing the slide is
  // about: watching the fifth point be forced into an occupied quarter.
  // This drops one point at a time, and it deliberately picks the emptiest
  // quarter so a keyboard reader sees the quarters fill one by one and the
  // last point land with nowhere free to go.
  function placeOne(){
    if(full)return
    const c=[0,0,0,0]
    points.forEach(q=>{c[(q.x<0.5?0:1)+(q.y<0.5?0:2)]++})
    let best=0
    for(let i=1;i<4;i++) if(c[i]<c[best]) best=i
    const x=(best%2)*0.5+0.12+Math.random()*0.26
    const y=(best>1?0.5:0)+0.12+Math.random()*0.26
    setPoints(p=>[...p,{x,y}])
  }

  const quadOf=p=>(p.x<0.5?0:1)+(p.y<0.5?0:2)
  // Counted from the first point rather than from the fifth, because the
  // corner badges are on screen from the start now and a badge that is drawn
  // has to be telling the truth about its quarter.
  const quadCounts=[0,0,0,0]
  points.forEach(p=>{quadCounts[quadOf(p)]++})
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
      coachSay?.("correct","Five down. Before I say anything, work out for yourself why it was five and not four.")
    }
  },[full])

  return <>
    <SlideIntro dark={dark} beats={[
      { mood:"thinking", eyebrow:"Coach Pi",
        /* PI WAS SAYING THE SLIDE'S OWN BANNER. "More pigeons than holes
           forces a crowded hole" is printed at heading size a screen below
           this, and the formal card under the playground says it a third
           time. He says the thing none of the three say instead. */
        text:"The clever half of this is never the counting. It is noticing what the counting has made impossible." },
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <div className="kaus-eyebrow" style={{display:"flex",alignItems:"center",gap:"0.55rem",marginBottom:"1.3rem"}}>
        <div style={{width:"20px",height:"3px",borderRadius:"2px",background:pal.bronze,flexShrink:0}}/>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,
          color:pal.bronzeT,textTransform:"uppercase",letterSpacing:"0.17em"}}>
          Area 4 of 4 · Combinatorics
        </div>
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.9rem,8vw,2.6rem)",fontWeight:800,
        color:pal.ink,lineHeight:1.2,letterSpacing:"-0.015em",marginBottom:"0.7rem"}}>
        Two ways to force certainty.
      </div>
      {/* The party claim reads as a claim and its emphatic verdict follows,
          the note naming the branch of mathematics it founded sits quieter,
          the pigeonhole principle gets the hero band it deserves since it is
          the load bearing idea of the whole slide, and the hand-off to the
          widget closes. */}
      {/* THE THREAD: one quiet line saying where the reader has just come from.
          Every chapter wears the same shape for it, so it reads as a hand-off
          rather than as the first sentence of the lesson. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.24rem,4vw,1.34rem)",
        fontWeight:500,color:pal.ink,lineHeight:1.6,
        marginTop:"0.75rem",marginBottom:"1rem",
        padding:"0.85rem 1rem",borderRadius:14,
        borderLeft:`5px solid ${pal.sand}`,
        background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>
        Remainders shrank an infinite problem down to a handful of cases. Combinatorics pulls
        the same trick on people, boxes and handshakes.
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
        color:pal.ink,lineHeight:1.78,marginBottom:"0.6rem"}}>
        Invite any six people to a party. However the friendships fall, you are guaranteed{" "}
        <strong style={{color:pal.goldT}}>three who all know each other</strong> or{" "}
        <strong style={{color:pal.goldT}}>three complete strangers</strong>.
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:700,
        color:pal.ink,lineHeight:1.45,marginBottom:"0.75rem"}}>
        Not “probably.” <span style={{color:pal.goldT}}><em>Every</em> group of six</span>, no
        exceptions, ever.
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
        fontWeight:600,color:pal.ink,lineHeight:1.75,marginBottom:"0.8rem"}}>
        That single fact is the founding example of an entire branch of mathematics, Ramsey
        theory, and the whole argument rests on an idea simple enough to fit in one sentence.
      </div>
      <div className="kaus-cardx" style={{textAlign:"center",padding:"1rem 1.1rem",borderRadius:12,marginBottom:"0.8rem",
        border:`2px solid ${pal.gold}55`,background:dark?`${pal.gold}12`:`${pal.gold}08`}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
          letterSpacing:"0.1em",textTransform:"uppercase",color:pal.goldT,marginBottom:"0.4rem"}}>
          The whole idea
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",fontWeight:800,
          color:pal.ink,lineHeight:1.35,letterSpacing:"-0.01em"}}>
          More pigeons than holes forces a{" "}
          <span style={{color:pal.goldT}}>crowded hole</span>.
        </div>
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
        fontWeight:600,color:pal.ink,lineHeight:1.72,marginBottom:"1.5rem"}}>
        The six-person proof takes a few careful steps. Watch the same idea do its work
        somewhere simpler first.
      </div>
    </motion.div>

    <div style={{marginBottom:"1.2rem"}}>
      <div style={{display:"flex",alignItems:"center",gap:"0.7rem",marginBottom:"0.9rem"}}>
        <div style={{width:5,height:30,borderRadius:2,background:pal.goldF,flexShrink:0}}/>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:700,color:pal.ink}}>
          Try to beat √2/2
        </div>
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.8}}>
        <strong style={{color:pal.goldT}}>Claim:</strong> place any 5 points inside a 1×1 square,
        same idea as the party, different costume. Two of them will always end up within{" "}
        <strong className="kaus-nowrap">√2/2 ≈ 0.7071</strong> of each other. Try to beat it. There is exactly one
        arrangement that even matches it, and finding that one is the puzzle.
      </div>
    </div>

    <div style={{display:"flex",gap:"0.7rem",marginBottom:"1.1rem",alignItems:"center",flexWrap:"wrap"}}>
      <motion.button whileHover={{y:-1,boxShadow:`0 6px 16px ${pal.gold}45`}} whileTap={{scale:0.97}} onClick={scatter}
        style={{padding:"0.62rem 1.15rem",background:pal.goldF,border:"none",
          borderRadius:9,color:"#fff",fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
          fontWeight:700,cursor:"pointer"}}>🎲 Scatter 5 points</motion.button>
      <motion.button whileHover={{y:-1}} whileTap={{scale:0.97}} onClick={placeOne}
        disabled={full}
        style={{padding:"0.62rem 1.15rem",background:"none",
          border:`1.5px solid ${full?pal.bdr:pal.gold}`,
          borderRadius:9,color:full?pal.ink2:pal.goldT,fontFamily:"'DM Mono',monospace",
          fontSize:"0.93rem",fontWeight:700,cursor:full?"default":"pointer",
          opacity:full?0.55:1}}>+ Place one point</motion.button>
      <motion.button whileHover={{y:-1}} whileTap={{scale:0.97}} onClick={resetPts}
        style={{padding:"0.62rem 1.15rem",background:"none",border:`1.5px solid ${pal.bdr}`,
          borderRadius:9,color:pal.ink2,fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
          fontWeight:700,cursor:"pointer"}}>Reset</motion.button>
      {/* The square below is clickable, but nothing says so except the
          crosshair cursor. The pill goes once the first point lands. */}
      {points.length===0&&<span style={{display:"inline-flex",alignItems:"center",gap:"0.45rem",
        fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
        letterSpacing:"0.08em",textTransform:"uppercase",color:pal.goldT,
        background:dark?`${pal.gold}22`:`${pal.gold}12`,border:`1.5px solid ${pal.gold}`,
        borderRadius:20,padding:"0.35rem 0.85rem"}}>
        <motion.span animate={{scale:[1,1.2,1]}} transition={{duration:1.5,repeat:Infinity,ease:"easeInOut"}}
          style={{display:"inline-block"}}>👆</motion.span>
        Or tap the square
      </span>}
      <div style={{marginLeft:"auto",fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
        color:pal.ink2,fontWeight:700}}>{points.length}/5 placed</div>
    </div>

    <div style={{borderRadius:16,overflow:"hidden",marginBottom:"1.1rem",
      boxShadow:dark?"0 10px 36px rgba(0,0,0,0.5)":"0 10px 30px rgba(0,0,0,0.13)"}}>
      {/* The square is 302px across at full size, SIZE plus twice PAD, inside
          a card with about 283px of room on a phone, so a fixed width pushes
          the page sideways. A viewBox with a fluid width keeps it at full
          size on a desktop and shrinks it to the card on a phone. */}
      {/* Tapping the square is one way to place a point and the Scatter
          button beside it is the other, so the keyboard already has a path
          in and this frame can be read as a picture. What it reports is
          the one thing the counter cannot: where the points have actually
          landed relative to the quartering lines, which is what the
          pigeonhole argument is about. */}
      <svg role="img" aria-label={`A square frame, quartered by a dashed line down the middle and another across, with a badge in each corner counting the points in that quarter. It holds ${points.length} of 5 points.${full&&whyFive!==null?" With five points in four quarters, at least one quarter has two of them in it.":""}`}
        viewBox={`0 0 ${SIZE+PAD*2} ${SIZE+PAD*2}`} width={SIZE+PAD*2} height={SIZE+PAD*2}
        style={{display:"block",margin:"0 auto",maxWidth:"100%",height:"auto",
        background:dark?"#0f0d0a":"#fdfbf7",cursor:full?"default":"crosshair"}}
        onClick={addPoint}>
        <rect x={PAD} y={PAD} width={SIZE} height={SIZE} fill="none"
          stroke={pal.bdr} strokeWidth={2}/>
        {/* The quartering lines and the corner badges used to wait for the
            fifth point, which left an untouched reader a blank square under
            a proof that points at “the 4 quarter-squares” and “the 4 corner
            badges above”. The holes are the board the puzzle is played on,
            not a reward for finishing it, so they are drawn from the start
            and the badges start at zero. */}
        <line x1={PAD+SIZE/2} y1={PAD} x2={PAD+SIZE/2} y2={PAD+SIZE} stroke={pal.navy} strokeWidth={1.5} strokeDasharray="5,4" opacity={0.55}/>
        <line x1={PAD} y1={PAD+SIZE/2} x2={PAD+SIZE} y2={PAD+SIZE/2} stroke={pal.navy} strokeWidth={1.5} strokeDasharray="5,4" opacity={0.55}/>
        {crowdedPair&&(()=>{
          const pa=points[crowdedPair.a],pb=points[crowdedPair.b]
          return <line x1={PAD+pa.x*SIZE} y1={PAD+pa.y*SIZE} x2={PAD+pb.x*SIZE} y2={PAD+pb.y*SIZE}
            stroke="#c83030" strokeWidth={2.5}/>
        })()}
        {[0,1,2,3].map(q=>{
          const cx=PAD+(q===0||q===2?SIZE*0.16:SIZE*0.84)
          const cy=PAD+(q===0||q===1?SIZE*0.16:SIZE*0.84)
          const n=quadCounts[q]
          // Red is the pigeonhole landing, so it waits for the fifth point:
          // two points sharing a quarter while three are still in hand is a
          // choice the reader made, not a thing the count forced.
          const crowded=full&&n>=2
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

    {/* Between the crowded pair appearing and the Insight explaining it,
        the reader had nothing to be wrong about. The threshold is the whole
        pigeonhole step, so that is what the call is on. */}
    {full&&whyFive===null&&<div style={{marginBottom:"1.1rem"}}>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,
        color:pal.ink,lineHeight:1.45,marginBottom:"0.6rem"}}>
        Four points can be placed with every pair further apart than that. Five cannot. Why is
        five the number?
      </div>
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(210px, 100%), 1fr))",gap:"0.5rem"}}>
        {[{k:"boxes",t:"Four quarter-squares hold one point each, and a fifth has nowhere new to go"},
          {k:"corners",t:"Four points can be pushed into the four corners, and a fifth cannot"},
          {k:"diag",t:"√2/2 is the diagonal of the whole square, so five points cannot fit along it"},
          {k:"halves",t:"Any five points include two in the same half of the square"}].map(({k,t})=>(
          <motion.button key={k} whileHover={{y:-2,scale:1.02}} whileTap={{scale:0.97}}
            onClick={()=>{setWhyFive(k);fiveTally.mark("why5",k==="boxes",true)}}
            style={{padding:"0.75rem 0.85rem",borderRadius:12,cursor:"pointer",
              border:`2px solid ${pal.gold}`,background:dark?`${pal.gold}1c`:`${pal.gold}0d`,
              color:pal.ink,fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:700,
              lineHeight:1.4,textAlign:"left"}}>{t}</motion.button>
        ))}
      </div>
    </div>}

    {full&&whyFive!==null&&<div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,color:pal.ink2,
      textAlign:"center",marginBottom:"1rem"}}>
      The badge in each corner counts the points in that quarter-square, {quadCounts.join(" + ")}{" "}
      = 5, across only 4 boxes.
    </div>}

    {full&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,scale:[1,1.08,1],y:0}}
      transition={{duration:0.5}}
      className="kaus-cardx" style={{background:dark?`${pal.gold}14`:`${pal.gold}09`,border:`1.5px solid ${pal.gold}40`,
        borderRadius:12,padding:"0.85rem 1.1rem",marginBottom:"1.1rem",textAlign:"center"}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.4rem",fontWeight:800,color:pal.ink}}>
        Your crowded pair, distance <strong style={{color:TXT("#c83030", dark)}}>
        {crowdedPair?Math.hypot(points[crowdedPair.a].x-points[crowdedPair.b].x,points[crowdedPair.a].y-points[crowdedPair.b].y).toFixed(3):"…"}</strong>
      </div>
    </motion.div>}

    {/* The proof used to need five points placed and a follow-up answered
        before it would appear. It is the chapter's central argument. */}
    <Insight dark={dark} col={pal.gold} title="Holes, pigeons, bound"
      terms={[{sym:"Pigeonhole Principle",
        desc:"More items than containers ⇒ some container holds more than one. Always.",
        accent:pal.gold}]}>
      Two things happen here, and only one of them is clever.

      <ProofStep dark={dark} col={pal.gold} n="1" label="The actual pigeonhole">
        The 4 quarter-squares are the holes, your 5 points are the pigeons. Four boxes
        cannot hold one each when there are five to place, so one is <em>forced</em> to take
        two. With four points nothing is forced, which is exactly what the fifth changes.
        No distance has been mentioned yet.
      </ProofStep>

      <ProofStep dark={dark} col={pal.gold} n="2" label="Plain geometry">
        Once two points are stuck sharing one 0.5-side square, they cannot be farther apart
        than that square’s corner-to-corner diagonal,{" "}
        <strong style={{color:pal.goldT}}>0.5√2 ≈ 0.707</strong>. Pigeonhole’s entire job
        was making sure this step always has two trapped points to measure. ∎
      </ProofStep>

      <ProofTurnOpen dark={dark} col={pal.bronze} open={partyOpen}
        onOpen={()=>setPartyOpen(true)}>The same shape, again</ProofTurnOpen>

      {partyOpen&&<motion.div initial={{opacity:0,height:0}} animate={{opacity:1,height:"auto"}}
        transition={{duration:0.25}} style={{overflow:"hidden"}}>
        <div style={{marginTop:"0.55rem"}}>
          Six people, five points, same two-step shape in a different costume. Throw the party
          yourself: fifteen relationships, decided at random, and go looking for three who all
          gave the same answer about each other.
        </div>

        <SixParty dark={dark}/>

        <ProofStep dark={dark} col={pal.bronze} n="1" label="The pigeonhole, in colours">
          Take any one of the six. Five relationships, two colours, so one colour has at least
          three of them. Those three are the only people left to look at.
        </ProofStep>

        <ProofStep dark={dark} col={pal.bronze} n="2" label="The easier fact about pairs">
          If any two of those three gave each other that same colour, they close the triangle
          with the person you started from. If none of them did, the three of them are the
          triangle. There is no third case, which is why it is every party and not most of
          them. ∎
        </ProofStep>
      </motion.div>}
    </Insight>

    {full&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}
      className="kaus-cardx" style={{background:dark?`${pal.bronze}14`:`${pal.bronze}09`,border:`1.5px solid ${pal.bronze}35`,
        borderRadius:12,padding:"1.5rem 1.6rem",marginTop:"0.4rem",marginBottom:"1.3rem"}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,color:pal.bronzeT,
        textTransform:"uppercase",letterSpacing:"0.12em",marginBottom:"0.5rem"}}>Technique 2 of 2</div>
      <div style={{display:"flex",alignItems:"center",gap:"0.7rem",marginBottom:"0.9rem"}}>
        <div style={{width:5,height:30,borderRadius:2,background:pal.bronzeF,flexShrink:0}}/>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:700,color:pal.ink}}>
          Invariants, a preview
        </div>
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.95}}>
        Pigeonhole counts possibilities down to one. Its cousin, invariants, works differently:
        instead of counting, it goes hunting for a single quantity that <strong style={{color:pal.bronzeT}}>
        never changes</strong>, no matter which choices you make along the way, the same trick,
        in disguise, as the parity trap that made Loyd’s sliding puzzle impossible right at the start.
        You’ll meet one again in the capstone, in the handshake challenge.
      </div>

      {/* The module uses an invariant twice, in the sliding puzzle's parity
          and in the capstone's handshake challenge, and naming the recipe
          turns it from a trick you either think of or do not into a procedure
          the reader can run: name the quantity, check it survives one move,
          then compare start with target. */}
      <div style={{marginTop:"1.1rem",borderRadius:12,overflow:"hidden",
        border:`2px solid ${pal.navy}50`}}>
        <div style={{padding:"0.7rem 1.05rem",background:dark?`${pal.navy}18`:`${pal.navy}0c`,
          borderBottom:`1.5px solid ${pal.navy}35`,fontFamily:"'DM Mono',monospace",
          fontSize:"1.03rem",fontWeight:800,letterSpacing:"0.08em",textTransform:"uppercase",
          color:pal.navyT}}>
          How you actually find one
        </div>
        <div style={{padding:"1.05rem",background:dark?"rgba(0,0,0,0.18)":"#fff"}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:700,
            color:pal.ink,lineHeight:1.45,marginBottom:"0.85rem"}}>
            Reach for an invariant when a problem asks{" "}
            <span style={{color:pal.navyT}}>“can you ever get from here to there?”</span>
          </div>
          <div style={{display:"flex",flexDirection:"column",gap:"0.45rem",marginBottom:"0.9rem"}}>
            {[
              {n:"1",t:<>Name a quantity the moves might touch: a count, a total, a parity, a remainder.</>},
              {n:"2",t:<>Check it against <b style={{color:pal.navyT}}>one single move</b>. If it survives one, it survives a million.</>},
              {n:"3",t:<>Compute it at the start and at the target. Different values means <b style={{color:pal.navyT}}>you can never get there</b>, and you are done.</>},
            ].map(({n,t})=>(
              <div key={n} style={{display:"flex",gap:"0.8rem",alignItems:"flex-start",
                padding:"0.6rem 0.85rem",borderRadius:12,
                border:`1.5px solid ${pal.navy}35`,background:dark?`${pal.navy}0c`:`${pal.navy}06`}}>
                <div style={{flexShrink:0,width:28,height:28,borderRadius:"50%",background:pal.navyF,
                  color:"#fff",display:"flex",alignItems:"center",justifyContent:"center",
                  fontFamily:"'DM Mono',monospace",fontWeight:800,fontSize:"1.12rem"}}>{n}</div>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
                  lineHeight:1.6}}>{t}</div>
              </div>
            ))}
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.8}}>
            Step 2 is where all the power sits. Checking one move is finite work, and it buys you a
            statement about <b style={{color:pal.bronzeT}}>every sequence of moves that will ever
            exist</b>, which is why Loyd’s puzzle fell to a single observation instead of a search.
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:600,color:pal.ink,
            lineHeight:1.72,marginTop:"0.5rem"}}>
            Note what this can and cannot do: a mismatched invariant proves something is
            impossible, for good. <strong style={{color:pal.goldT}}>A matching one proves nothing on its own</strong>, it only means this
            particular obstruction is not in the way.
          </div>
        </div>
      </div>
    </motion.div>}

    <SlideVerdict dark={dark}/>
    {full&&<Next dark={dark} onClick={next} label="Two before you compete →"/>}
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
// ── The chain that keeps landing on a square ─────────────────────────────────
// The slide CLAIMED the arithmetic ("a=8, b=30 gives ab+1 = 241 and a²+b² =
// 964, and 964/241 = 4") in the middle of a paragraph, which is a reader
// being told the result of a sum they could have watched. Three pairs, one
// press each, and the three are not three examples: each one is the one
// before it after the very move the proof is about, 4·30 − 8 = 112. So the
// strip is also the only honest foreshadow of Vieta jumping, made of
// arithmetic the reader can check in their head.
const SQ_CHAIN = [
  { a:2,  b:8 },
  { a:8,  b:30 },
  { a:30, b:112 },
]
function SquareChain({ dark }){
  const pal = P(dark)
  const [at, setAt] = useState(null)
  const cur = at === null ? null : SQ_CHAIN[at]
  const den = cur ? cur.a * cur.b + 1 : 0
  const num = cur ? cur.a * cur.a + cur.b * cur.b : 0
  const q = cur ? num / den : 0
  return <div style={{ marginBottom:"1.1rem" }}>
    <div style={{ fontFamily:"'DM Mono',monospace", fontSize:"0.96rem", fontWeight:800,
                  letterSpacing:"0.1em", textTransform:"uppercase", color:TXT(pal.gold, dark),
                  marginBottom:"0.5rem" }}>
      Check a pair yourself
    </div>
    <div style={{ display:"flex", gap:"0.5rem", flexWrap:"wrap" }}>
      {SQ_CHAIN.map((pr, i) => {
        const on = at === i
        return <motion.button key={i} type="button" whileTap={{ scale:0.96 }}
          onClick={() => { setAt(i); playSound("discover") }}
          aria-pressed={on}
          style={{ minHeight:48, padding:"0.6rem 1rem", borderRadius:12, cursor:"pointer",
                   border:`2px solid ${pal.gold}`,
                   background: on ? (dark?`${pal.gold}26`:`${pal.gold}16`) : "transparent",
                   color:pal.ink, fontFamily:"'DM Mono',monospace", fontSize:"1.1rem",
                   fontWeight:800 }}>
          a={pr.a}, b={pr.b}
        </motion.button>
      })}
    </div>
    {cur && <motion.div initial={{ opacity:0, y:6 }} animate={{ opacity:1, y:0 }}
      className="kaus-cardx"
      style={{ marginTop:"0.7rem", padding:"0.9rem 1.1rem", borderRadius:12,
               border:`1.5px solid ${pal.gold}40`,
               background: dark ? `${pal.gold}12` : `${pal.gold}09`,
               fontFamily:"'DM Mono',monospace", fontSize:"1.12rem", fontWeight:700,
               color:pal.ink, lineHeight:1.9 }}>
      <div>ab+1 = {den}</div>
      <div>a²+b² = {num}</div>
      <div>{num} / {den} = <strong style={{ color:TXT(pal.gold, dark) }}>{q}</strong>
        {" "}= {Math.round(Math.sqrt(q))}²</div>
    </motion.div>}
    {at === 2 && <div style={{ marginTop:"0.6rem", fontFamily:"'Fraunces',serif",
      fontSize:"1.25rem", color:pal.ink2, lineHeight:1.65 }}>
      And the three are one pair, jumped twice: 4·8 − 2 = 30, then 4·30 − 8 = 112. The proof
      runs that move the other way, downhill.
    </div>}
  </div>
}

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
    setReaction(randomVariant(ok?VIETA_CORRECT:VIETA_WRONG,ok?correctMsgRef:wrongMsgRef))
    if(ok){pi.clearWrong();playSound("discover");onSolved?.()}
    else {playSound("wrong");pi.bumpWrong()}
  }
  // "Just show me" hands the answer over and says so. Rolling a line from
  // CORRECT_LINES here would praise somebody for pressing the surrender
  // button, which is the sort of line that makes Pi stop being worth
  // listening to.
  function giveUp(){setRes(true);setReaction("Fine, I’ll hand it over. Read the line below and the jump is yours next time it shows up.");onSolved?.()}

  // A wrong value used to draw one line from a shared pool. The whole
  // point of this question is that you never find P, so the hint says
  // that rather than telling the reader to look again.
  const pi = useCoachCompanion({
    dark,
    hint: "You are not meant to find the roots. Read the sum off the quadratic first, using the rule above it, then take away the root you were handed.",
    wrongThreshold: 1,
  })

  return <div className="kaus-cardx" style={{background:dark?`${pal.gold}12`:`${pal.gold}08`,border:`1.5px solid ${pal.gold}40`,
    borderRadius:12,padding:"1.15rem 1.35rem",marginBottom:"1.1rem"}}>
    <CoachTakeover {...pi.takeoverProps}/>
    <ChallengeBanner dark={dark} col={pal.gold} label={topic} flavour={flavour}/>
    <CoachBridge dark={dark}answered={res!==null}/>
    {/* Every MCQ in this module goes through AskBlock, which separates the
        set-up from the ask; this prompt is hand-laid, so it gets the same two
        tiers by hand: the given quadratic and the root-sum fact quieter, the
        thing actually being asked last, emphasised, and big enough to be the
        prompt. */}
    <div style={{marginBottom:"0.9rem"}}>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.72}}>
        {/* "which here is 32" read S off the quadratic for the reader, and
            reading S off the quadratic is the step the question exists to
            teach. The general statement stays; the instance is theirs. */}
        {/* THE QUADRATIC ARRIVED FROM NOWHERE. It is the problem’s own
            claim with a = 8 put in and b left as the unknown, and until
            that is shown the reader is being asked to work on an equation
            they have no reason to believe in. Two lines of algebra, and S
            and P get their names. */}
        The pair (8, 30) satisfies (a²+b²)/(ab+1) = 4. Hold a = 8 and let the other one be x:
        clearing the fraction gives 64 + x² = 4(8x + 1), and collecting everything on one side
        gives <strong className="kaus-nowrap" style={{color:pal.goldT}}>x² − 32x + 60 = 0</strong>, which has{" "}
        <strong style={{color:pal.goldT}}>x = 30</strong> as one root (900 − 960 + 60 = 0 ✓).
        Vieta: for x² − Sx + P = 0 the two roots add up to S and multiply to P.
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:700,color:pal.ink,
        lineHeight:1.5,marginTop:"0.7rem",paddingLeft:"0.9rem",borderLeft:`4px solid ${pal.gold}`}}>
        One root is 30. What is the{" "}
        <span style={{color:pal.goldT}}>other one</span>, exactly?
      </div>
    </div>
    <HintButton dark={dark} accent={pal.gold} onOpen={()=>tally.hint("vieta")}
      hint="Everything you need is already on the line above, and none of it is P. Ask what is left of the sum once the root you were given has taken its share."/>
    <div style={{display:"flex",gap:"0.6rem",alignItems:"center",flexWrap:"wrap"}}>
      <input value={val} onChange={e=>{setVal(e.target.value);setRes(null)}} onKeyDown={e=>e.key==="Enter"&&check()}
        aria-label="The other root"
        placeholder="the other root"
        style={{flex:"1 1 190px",minWidth:0,maxWidth:260,padding:"0.6rem 0.9rem",borderRadius:6,
          border:`1.5px solid ${res===true?"#2D5A4E":res===false?"#A32D2D":pal.bdr}`,background:pal.card,color:pal.ink,
          fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",outline:"none",transition:"border-color 0.15s"}}/>
      <motion.button whileHover={{y:-1,boxShadow:`0 4px 12px ${pal.gold}45`}} whileTap={{scale:0.97}} onClick={check}
        style={{padding:"0.6rem 1.2rem",background:pal.goldF,border:"none",borderRadius:6,color:"#fff",
          fontWeight:800,cursor:"pointer",fontFamily:"'DM Mono',monospace",fontSize:"1.12rem"}}>Check →</motion.button>
      {res===false&&tries>=1&&<motion.button initial={{opacity:0}} animate={{opacity:1}} whileHover={{opacity:0.8}}
        onClick={giveUp}
        style={{background:"none",border:"none",cursor:"pointer",color:pal.ink2,fontFamily:"'DM Mono',monospace",
          fontSize:"1.03rem",textDecoration:"underline",padding:0}}>Just show me →</motion.button>}
    </div>
    {/* The post-answer shape here matches the rest of the module: the point
        at heading size, then the working under How it follows. The wrong
        branch keeps its gate and its one-line nudge, because the answer here
        is a number the learner is meant to go back and get. */}
    {res!==null&&<motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
      style={{marginTop:"0.9rem",display:"flex",flexDirection:"column",gap:"0.7rem"}}>
      <Coach mood={res?"correct":"wrong"} message={reaction||(res?"That’s it.":"No, not that one.")} size={36} showBubble={true} autoSpeak dark={dark}/>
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
            <strong style={{color:pal.goldT}}>Vieta jumping</strong>, and you are about to watch it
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
    <SlideIntro dark={dark} beats={[
      { mood:"thinking", eyebrow:"Coach Pi",
        /* Pi was the fourth telling of the same framing, before the reader
           had seen either problem. He says the thing none of the four say. */
        text:"You are allowed to be stuck on the second one. Everybody alive is." },
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <div className="kaus-eyebrow" style={{display:"flex",alignItems:"center",gap:"0.55rem",marginBottom:"1.3rem"}}>
        <div style={{width:"20px",height:"3px",borderRadius:"2px",background:pal.bronze,flexShrink:0}}/>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,
          color:pal.bronzeT,textTransform:"uppercase",letterSpacing:"0.17em"}}>
          Before You Compete
        </div>
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.9rem,8vw,2.6rem)",fontWeight:800,
        color:pal.ink,lineHeight:1.2,letterSpacing:"-0.015em",marginBottom:"0.7rem"}}>
        One nobody skips. One nobody has solved.
      </div>
      {/* The two problems that are the two halves of this slide get one card
          each, matched to the colour each problem keeps below: navy for the
          unsolved one, gold for the solved one. */}
      {/* THE THREAD: one quiet line saying where the reader has just come from.
          Every chapter wears the same shape for it, so it reads as a hand-off
          rather than as the first sentence of the lesson. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.24rem,4vw,1.34rem)",
        fontWeight:500,color:pal.ink,lineHeight:1.6,
        marginTop:"0.75rem",marginBottom:"1rem",
        padding:"0.85rem 1rem",borderRadius:14,
        borderLeft:`5px solid ${pal.sand}`,
        background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>
        {/* The heading above says "one nobody skips, one nobody has
            solved" and the two cards under this say it again with an icon
            each. This sentence was the third telling, and the hand-off from
            the four territories is the part only it can carry. */}
        Four territories, one idea apiece.
      </div>

      <div style={{display:"flex",gap:"0.55rem",flexWrap:"wrap",marginBottom:"1rem"}}>
        {[
          {tag:"Cracked by teenagers",col:pal.gold,icon:"⚡",
           t:<>Solved decades ago with a trick so unexpected the judges almost didn’t believe it worked.</>},
          {tag:"Never solved",col:pal.navy,icon:"🕳️",
           t:<>Not by you, not by anyone alive, which puts you in exactly the same position as the best mathematicians on Earth.</>},
        ].map(({tag,col,icon,t})=>(
          <div key={tag} style={{flex:1,minWidth:230,borderRadius:12,overflow:"hidden",
            border:`2px solid ${col}45`}}>
            <div style={{padding:"0.5rem 0.95rem",background:dark?`${col}18`:`${col}0b`,
              borderBottom:`1px solid ${col}28`,display:"flex",alignItems:"center",gap:"0.5rem",
              fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
              letterSpacing:"0.06em",textTransform:"uppercase",color:TXT(col, dark)}}>
              <span style={{fontSize:"1.12rem"}}>{icon}</span>{tag}
            </div>
            <div style={{padding:"0.75rem 0.95rem",background:dark?"rgba(0,0,0,0.18)":"#fff",
              fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.7}}>
              {t}
            </div>
          </div>
        ))}
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
        color:pal.ink,lineHeight:1.78,marginBottom:"1.5rem"}}>
        Following the solved one is well within reach.{" "}
        <strong style={{color:pal.goldT}}>Finding it yourself, cold, is a different story</strong>,
        and that gap is exactly what practice closes.
      </div>
    </motion.div>

    <div style={{marginBottom:"1.1rem"}}>
      <div style={{display:"flex",alignItems:"center",gap:"0.7rem",marginBottom:"0.9rem"}}>
        <div style={{width:5,height:30,borderRadius:2,background:pal.goldF,flexShrink:0}}/>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:700,color:pal.ink}}>
          Solved, by a stroke of genius
        </div>
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.8}}>
        In 1988, Problem 6 asked competitors to prove: if a and b are positive integers and{" "}
        <strong style={{color:pal.goldT}}>ab+1 divides a²+b²</strong>, then the quotient{" "}
        <strong style={{color:pal.goldT}}>(a²+b²)/(ab+1)</strong> is always a perfect square. The
        organizers sent it to four professional number theorists, who worked on it for six
        hours and got nowhere. The jury included it anyway.
        {/* "Eleven teenagers got a perfect score" stood here. The number is
            Engel's, in the preface to Problem-Solving Strategies, and other
            retellings of the same afternoon say one perfect score and
            eleven partial ones. The official per-problem results for 1988
            are not reachable, so the count cannot be settled, and a site
            that is about to be published should not rest a famous story on
            a figure two sources contradict each other about. What nothing
            disputes is in the UK team leader's own report of that IMO: the
            problem was extremely difficult, and the competition's single
            special prize went to a Bulgarian contestant for his solution
            to it. */}
        {" "}Teenagers solved it in the hall that week, and the one special prize of the whole
        competition went to a Bulgarian for the way he did it.
      </div>
    </div>

    <SquareChain dark={dark}/>

    <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.8,marginBottom:"1.1rem"}}>
      Checking pairs never proves <em>every</em> pair, though, and expanding the algebra makes
      no square fall out. That is where the professionals stalled. The proof turns on one
      unusual move, and you can run it yourself before reading a word about it.
    </div>

    {/* `predict`: this arrives deliberately BEFORE the proof names the
        technique, so the learner runs the move once before being told what it
        is called. */}
    <VietaJumpTry dark={dark} pal={pal} onSolved={()=>setJumpSolved(true)}
      flavour="predict"
/>

    {jumpSolved&&<Insight dark={dark} col={pal.gold} title="Vieta jumping"
      terms={[
        {sym:"Contradiction",desc:"assume the claim is false, then chase that assumption until it breaks",accent:pal.gold},
        {sym:"Extremal principle",desc:"among every counterexample, pin down the single smallest one",accent:pal.gold},
        {sym:"Vieta’s formulas",desc:"a quadratic’s two roots sum and multiply to fixed values, know one, get the other free",accent:pal.gold},
        {sym:"Infinite descent",desc:"a counterexample that always spawns a smaller one can’t exist at all",accent:pal.gold},
      ]}>
      That’s the whole engine, and you just ran it yourself: one root of a quadratic hands you the
      other, no factoring required. Wrap that move in three more ideas and it’s strong enough to
      prove the entire claim. Here’s the full chain, in order.
      <div style={{display:"flex",flexDirection:"column",gap:"0",margin:"1rem 0"}}>
        {[
          {n:1,label:"Contradiction",body:<>assume the claim is
            false. Some pair (a, b) gives a quotient k = (a²+b²)/(ab+1) that is <em>not</em> a
            perfect square. If that assumption can be walked into a wall, the claim survives.</>},
          {n:2,label:"The extremal principle",body:<>many pairs
            might produce this same non-square k. Instead of an arbitrary one, pin down the single
            pair with the smallest sum a+b. Some pair has to be smallest; this costs nothing, and
            it gives one concrete pair to actually reason about. Name its larger member a, so
            a ≥ b, which is the only thing step 4 will ask of the labelling.</>},
          {n:3,label:"Vieta’s formulas make the jump",body:<>the
            divisibility condition rearranges into a² − k·b·a + (b²−k) = 0: an ordinary quadratic
            in a, with b and k held fixed, the shape you just solved by hand. Your minimal pair’s
            a is one root, so the other is a′ = k·b − a, free. All three are whole numbers, so a′
            is whole too, and with b it gives the same k.</>},
          {n:4,label:"Infinite descent closes it",body:<>and it is smaller, which you can see
            rather than take on faith. Vieta’s other formula gives a·a′ = b² − k, so a′ = (b²−k)/a,
            which is below b²/a, and since the pair was labelled with a the larger, b²/a is at most
            a. So a′ &lt; a, and (a′, b) has a smaller sum than the pair you called smallest.
            Negative is no escape either: with a′ ≤ −1 the square term is at least 1 and −k·b·a′
            is at least k·b, so the whole expression is at least 1 + k·b + b² − k, which is at
            least 1 + b² because b ≥ 1. A value that big is not zero, so a′ ≤ −1 is not a root. The only escape left is a′ = 0, and that
            forces k = b², a perfect square, contradicting Step 1 instead. A counterexample that
            always makes a smaller counterexample can never start, so k was a square all along. ∎</>},
        ].map((s,i)=>(
          <motion.div key={s.n} initial={{opacity:0,x:-10}} animate={{opacity:1,x:0}}
            transition={{delay:i*0.08,duration:0.4}}
            className="kaus-cardx" style={{display:"flex",gap:"0.9rem",alignItems:"flex-start",
              background:dark?`${pal.gold}14`:`${pal.gold}0a`,
              borderRight: `1.5px solid ${pal.gold}35`, borderBottom: `1.5px solid ${pal.gold}35`, borderLeft: `1.5px solid ${pal.gold}35`,
              borderRadius:i===0?"11px 11px 0 0":i===3?"0 0 11px 11px":0,
              borderTop:i>0?"none":undefined,
              padding:"0.85rem 1.1rem"}}>
            <div style={{flexShrink:0,width:30,height:30,borderRadius:"50%",
              background:pal.goldF,color:"#fff",display:"flex",alignItems:"center",justifyContent:"center",
              fontFamily:"'DM Mono',monospace",fontWeight:800,fontSize:"1.2rem",boxShadow:`0 2px 8px ${pal.gold}55`}}>
              {s.n}
            </div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.78}}>
              <strong style={{color:pal.goldT}}>{s.label}:</strong> {s.body}
            </div>
          </motion.div>
        ))}
      </div>
      None of those four moves belongs only to this problem. Contradiction, the extremal
      principle, Vieta’s formulas, and infinite descent are some of the most reused tools in
      olympiad mathematics; this proof is just an unusually clean example of chaining all four
      together. Recognising when a problem is shaped for that chain is a skill built by seeing
      it more than once, not a spark you either have or don’t.
    </Insight>}

    {/* THE UNSOLVED PROBLEM USED TO COME FIRST, and it cost the slide two
        hundred and fifty words of reading, including the Erdős story and
        two Ramsey bounds, before the reader could touch the one thing here
        they can actually do. It also wasted its own punch: R(5,5) is far
        more striking read directly after the reader has personally made the
        move that beat four professional number theorists than as the
        opening of a slide. So the problem you can crack comes first, and
        the one nobody can crack closes the slide. */}
    <div style={{marginBottom:"1.1rem"}}>
      <div style={{display:"flex",alignItems:"center",gap:"0.7rem",marginBottom:"0.9rem"}}>
        <div style={{width:5,height:30,borderRadius:2,background:pal.navyF,flexShrink:0}}/>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:700,color:pal.ink}}>
          Unsolved: how many people force five?
        </div>
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.8}}>
        You have met this already. Six people at a party forces 3 mutual friends or 3 mutual
        strangers, and that 6 is called <strong style={{color:pal.navyT}}>R(3,3)</strong>.
        Ask the same thing for groups of five and you get R(5,5). Nobody has found it since
        the 1950s.
      </div>
    </div>

    <Insight dark={dark} col={pal.navy} title="R(5,5): nobody knows"
      terms={[{sym:"43 ≤ R(5,5) ≤ 46",desc:"the exact value is still unknown, as of the most recent published bound",accent:pal.navy}]}>
      {/* Three paragraphs ran twenty-six lines with nothing for the eye to
          land on, and the first of them is a RANGE: two numbers with a gap
          between them that nobody has closed. A gap is a thing you can draw,
          so it is drawn, with the two dates that pinned each end beside it.
          The Erdős line is a story and gets told as one, in its two halves,
          and the closing thought gets its own rule. */}
      Somewhere between 43 and 46, and nobody, with pen and paper or with the fastest computers
      there are, has pinned down which.
      <svg viewBox="0 0 300 62" width="100%" height="62" role="img"
        aria-label="The value of R(5,5) lies somewhere between 43 and 46, and is not known"
        style={{display:"block",marginTop:"0.6rem"}}>
        <rect x="36" y="16" width="228" height="18" rx="9" fill={pal.navy} fillOpacity="0.16"
          stroke={pal.navy} strokeOpacity="0.55" strokeWidth="1.5" strokeDasharray="5 4"/>
        <line x1="36" y1="8" x2="36" y2="42" stroke={pal.navy} strokeWidth="2.6" strokeLinecap="round"/>
        <line x1="264" y1="8" x2="264" y2="42" stroke={pal.navy} strokeWidth="2.6" strokeLinecap="round"/>
        <text x="150" y="31" textAnchor="middle" fontFamily="DM Mono" fontSize="16"
          fontWeight="800" fill={TXT(pal.navy, dark)}>somewhere in here</text>
        <text x="36" y="57" textAnchor="middle" fontFamily="DM Mono" fontSize="16"
          fontWeight="800" fill={TXT(pal.navy, dark)}>43</text>
        <text x="264" y="57" textAnchor="middle" fontFamily="DM Mono" fontSize="16"
          fontWeight="800" fill={TXT(pal.navy, dark)}>46</text>
      </svg>
      <div style={{display:"grid",gap:"0.45rem",marginTop:"0.3rem",
        gridTemplateColumns:"repeat(auto-fit,minmax(min(165px, 100%),1fr))"}}>
        {[
          {k:"The lower bound", v:"has stood since 1989"},
          {k:"The upper bound", v:"came down to 46 only in 2024"},
        ].map(({k,v})=>(
          <div key={k} style={{minWidth:0,padding:"0.5rem 0.7rem",borderRadius:10,
            border:`1.5px solid ${pal.navy}45`,background:dark?`${pal.navy}12`:`${pal.navy}08`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",fontWeight:800,
              letterSpacing:"0.09em",textTransform:"uppercase",color:TXT(pal.navy, dark)}}>{k}</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
              lineHeight:1.45}}>{v}</div>
          </div>
        ))}
      </div>

      <div style={{marginTop:"0.85rem",paddingTop:"0.7rem",borderTop:`1px solid ${pal.navy}38`}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",fontWeight:800,
          letterSpacing:"0.11em",textTransform:"uppercase",color:TXT(pal.navy, dark),
          marginBottom:"0.35rem"}}>Paul Erdős put it this way</div>
        <div className="kaus-prose" style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.7}}>
          If aliens threatened to destroy Earth unless we handed over the exact value of R(5,5),
          we should throw every mathematician and every computer at it, and we would probably
          make it.
        </div>
        <div className="kaus-prose" style={{marginTop:"0.5rem",fontSize:"1.2rem",color:pal.ink,
          lineHeight:1.7}}>
          If they asked for R(6,6), our best move would be to{" "}
          <strong style={{color:pal.navyT}}>attack the aliens</strong>.
        </div>
      </div>

      <div className="kaus-prose" style={{marginTop:"0.85rem",paddingTop:"0.7rem",
        borderTop:`1px solid ${pal.navy}38`,fontSize:"1.2rem",color:pal.ink,lineHeight:1.7}}>
        {/* THIS PARAGRAPH SAID THE SLIDE TWICE. The card above already opens
            on "You have met this already... ask the same thing for groups of
            five", and the aside at the foot of the slide already carries
            "a question a child can understand, and the best minds alive
            cannot finish it". So it says the one thing neither of them does,
            which is why it is hard. */}
        Erdős was not joking about the computers. Settling R(5,5) by checking means sorting
        every way 45 people could be friends or strangers, and 45 people make 990 pairs, so
        that is{" "}
        <strong style={{color:pal.navyT}}>two to the power of 990 arrangements</strong>, a
        number with about three hundred digits. The question is simple. The only method anyone
        has for it is not.
      </div>
    </Insight>


    <SlideVerdict dark={dark}/>
    {jumpSolved&&<Next dark={dark} onClick={next} label="Now compete →"/>}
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
   // A PROOF IS A CHAIN AND IT IS DRAWN AS ONE. These three bodies were
   // paragraphs with a <br/><br/> in the middle, which measured sixteen to
   // twenty-one rendered lines on a phone. The body takes the theme and the
   // challenge's own colour so it can be set as numbered links.
   body:(dark,col)=><StepChain dark={dark} col={col} bare steps={[
     <>Divide by 4 and there are only four possible leftovers: 0, 1, 2, 3. You were handed
       five numbers.</>,
     <>Two of them have to land on the same leftover, and no choice of five numbers can dodge
       that. Pigeonhole, with the remainders as the holes.</>,
     <>And two numbers with the same remainder mod 4 have a difference that leaves remainder 0,
       which is the long way of saying a − b is a multiple of 4. ∎</>,
   ]}/>},
  {id:"B",label:"Challenge B",tech:"Invariants",col:"bronze",icon:"🔗",
   // SIX RENDERED LINES OF FLAT PROSE AT PHONE WIDTH (rule 5 and 6). A claim
   // is a prompt, so it cannot usually buy relief with emphasis without
   // pointing at its own answer. Here the two words worth lifting are odd and
   // even, and they give nothing away: the hidden step is that a handshake
   // adds 2 to the tally, and keeping the two words apart while reading is
   // the actual difficulty of the sentence. So the claim becomes JSX, and the
   // relief lands on the one contrast the reader has to hold.
   claim:<>In any group of people who shake hands with each other, the number of people who
     shook an <b style={{fontWeight:800}}>odd</b> number of hands is{" "}
     <b style={{fontWeight:800}}>even</b>.</>,
   context:"Same family as the invariants preview from that same combinatorics stop; this time you build the whole argument yourself, from scratch.",
   hint:"Add up the number of handshakes each person made. What does that total count, exactly?",
   fun:"This is the Handshake Lemma, the first real theorem most people meet in graph theory, and it falls out of one clean invariant: the sum of degrees is always even.",
   insightTitle:"The quantity worth tracking",
   // Leads with the one load-bearing fact, that a handshake adds 2, and does
   // not name the total degree at all: the name is not what the argument
   // needs.
   body:(dark,col)=><StepChain dark={dark} col={col} bare steps={[
     <>Every handshake adds exactly 2 to the tally, one for each hand in it.</>,
     <>So add up how many hands each person shook and the total cannot come out odd, whatever
       the group got up to: it is always 2 × (number of handshakes).</>,
     <>Now the people who shook an even number contribute an even amount between them, so
       whatever is left over for the odd-number people is even too.</>,
     <>And a pile of odd numbers only adds up to something even when there is an even number of
       them in the pile. ∎</>,
   ]}/>},
  {id:"C",label:"Challenge C",tech:"AM-GM",col:"navy",icon:"⚖️",
   claim:"For positive reals a, b, c with a + b + c = 3, prove that abc ≤ 1.",
   context:"The AM-GM inequality from the algebra tour stop, back again, same fixed-sum-bounds-product shape, now with three numbers instead of two.",
   hint:"That a + b + c = 3 is not decoration. Without it abc can be as large as you like. So you want the tool that eats a sum and hands back something about a product.",
   fun:"This is the three-variable heartbeat of thousands of olympiad algebra problems: fixed sum, bounded product, equality when everything is equal, a = b = c = 1 here.",
   insightTitle:"Spotting the shape",
   terms:[{sym:"(a+b+c)/3 ≥ ∛(abc)",desc:"AM-GM for three numbers, equality exactly when a=b=c"}],
   body:(dark,col)=><StepChain dark={dark} col={col} bare steps={[
     <>A fixed sum and a product you want to bound. That is the shape AM-GM was built for, and
       recognising it is most of the work.</>,
     <>Since a + b + c = 3, the left side is 3/3 = 1, so 1 ≥ ∛(abc).</>,
     <>Cube both sides and 1 ≥ abc, which is the claim, with equality at a = b = c = 1. ∎</>,
   ]}/>},
]

// ── S8: Now compete, capstone ────────────────────────────────────────────
function Oly_S8({next,dark,onGoToPractice}){
  const pal=P(dark)
  const[chosen,setChosen]=useState(()=>new Set())
  const[revealed,setRevealed]=useState({})
  const[techCall,setTechCall]=useState({})
  const tally=useSlideTallies()
  const TECHS=["Pigeonhole","Invariants","AM-GM"]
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
    const opening=!chosen.has(id)
    setChosen(p=>{const n=new Set(p); opening?n.add(id):n.delete(id); return n})
    // coachSay must not fire inside this updater. An updater must be a pure
    // function of the previous state, and React may run it twice for one
    // update, as it does in StrictMode, so Pi could announce the same
    // challenge twice at once. The "first time only" test reads `revealed`
    // directly here and the speech happens outside the updater.
    if(opening&&!revealed[id]){
      const ch=OLY_CHALLENGES.find(c=>c.id===id)
      if(ch) coachSay?.("thinking","Take a real swing at this one before you ask for the working.")
    }
    // Cards no longer collapse one another, so nothing above the one being
    // opened changes height. The scroll still goes to the card's own top,
    // because a long challenge opening below the fold otherwise unfolds off
    // screen, and it is routed through the module's `later` so leaving the
    // slide inside the delay does not leave a timer scrolling a tree that is
    // no longer on screen.
    if(opening){
      requestAnimationFrame(()=>{
        later(()=>{
          const el=cardRefs.current[id]
          if(el)el.scrollIntoView({behavior:"instant",block:"start"})
        },60)
      })
    }
  }

  return <>
    <SlideIntro dark={dark} beats={[
      { mood:"challenge", eyebrow:"Coach Pi",
        text:"Sit with each claim for a minute before you open it. That minute is the part that does the work." },
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <div className="kaus-eyebrow" style={{display:"flex",alignItems:"center",gap:"0.55rem",marginBottom:"1.3rem"}}>
        <div style={{width:"20px",height:"3px",borderRadius:"2px",background:pal.bronze,flexShrink:0}}/>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,
          color:pal.bronzeT,textTransform:"uppercase",letterSpacing:"0.17em"}}>
          Now Compete
        </div>
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.9rem,8vw,2.6rem)",fontWeight:800,
        color:pal.ink,lineHeight:1.2,letterSpacing:"-0.015em",marginBottom:"0.7rem"}}>
        Three problems. Your move.
      </div>
      {/* The four ideas being recapped become four chips, each in the colour
          of the slide it came from, and the instruction for this slide stands
          on its own where it can be read.
          THE LINE ABOVE THE CHIPS USED TO BE "Four territories behind you,
          and one idea picked up in each", which is word for word the job the
          previous slide's own hand-off line already does ("Four territories,
          one idea apiece"). Two slides in a row opening with the same count
          makes the chapter read as a recap rather than a step. The chips name
          the four ideas on their own, so the sentence is free to carry the
          one thing that actually changes here: until now every idea arrived
          with the name of its territory over it. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
        color:pal.ink,lineHeight:1.8,marginBottom:"0.65rem"}}>
        Every idea so far arrived with the name of its territory over it.
        Nothing below carries that label.
      </div>
      <div style={{display:"flex",gap:"0.45rem",flexWrap:"wrap",marginBottom:"0.85rem"}}>
        {[
          {t:"AM-GM’s equality case",col:pal.gold},
          {t:"The inscribed angle theorem",col:pal.navy},
          {t:"Squares are 0 or 1 mod 4",col:pal.bronze},
          {t:"A pigeonhole bound",col:pal.silver},
        ].map(({t,col},i)=>(
          <motion.span key={i} initial={{opacity:0,scale:0.9}} animate={{opacity:1,scale:1}}
            transition={{delay:0.08+i*0.07,type:"spring",stiffness:320}}
            style={{padding:"0.45rem 0.9rem",borderRadius:999,fontFamily:"'Fraunces',serif",
              fontSize:"1.2rem",fontWeight:700,color:TXT(col, dark),
              border:`1.5px solid ${col}`,background:dark?`${col}16`:`${col}0b`}}>
            {t}
          </motion.span>
        ))}
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,
        color:pal.ink,lineHeight:1.55,marginBottom:"1.3rem"}}>
        {/* Pi says "sit with each claim for a minute before you open it"
            in the beat at the top of this slide, and this line repeated it
            word for word a few seconds later, highlighted, as if it were
            new. The instruction stays; only the wording that was already
            spoken is replaced. */}
        Three real competition problems below, one tool each.{" "}
        <span style={{color:pal.goldT}}>Have a genuine go before you open anything</span>.
        Then read how the idea cracks it.
      </div>
    </motion.div>

    <div style={{display:"flex",gap:"0.8rem",marginBottom:"1.4rem",alignItems:"center",justifyContent:"center"}}>
      {OLY_CHALLENGES.map((ch,i)=>{
        const c=pal[ch.col]
        const done=revealed[ch.id]
        const active=chosen.has(ch.id)
        return <React.Fragment key={ch.id}>
          {i>0&&<div style={{width:28,height:2,background:pal.bdr,flexShrink:0}}/>}
          <motion.div animate={active?{scale:1.08}:{scale:1}}
            style={{width:52,height:52,borderRadius:"50%",flexShrink:0,display:"flex",
            alignItems:"center",justifyContent:"center",fontFamily:"'DM Mono',monospace",
            fontSize:"1.2rem",fontWeight:700,
            background:done?c:active?`${c}22`:pal.bg2,
            border:`2px solid ${done||active?c:pal.bdr}`,
            color:TXT(done?"#fff":active?c:pal.ink2, dark),
            boxShadow:done?`0 4px 14px ${c}55`:"none"}}>
            {done?"✓":ch.id}
          </motion.div>
        </React.Fragment>
      })}
    </div>

    {OLY_CHALLENGES.map(ch=>{
      const isOpen=chosen.has(ch.id)
      const done=!!revealed[ch.id]
      const c=pal[ch.col]
      return <div key={ch.id} ref={el=>{cardRefs.current[ch.id]=el}}
        style={{marginBottom:"1rem",borderRadius:16,overflow:"hidden",
        borderTop:`1.5px solid ${done||isOpen?c+"60":pal.bdr}`,borderRight:`1.5px solid ${done||isOpen?c+"60":pal.bdr}`,borderBottom:`1.5px solid ${done||isOpen?c+"60":pal.bdr}`,borderLeft:`5px solid ${c}`,
        boxShadow:isOpen?`0 8px 26px ${c}25`:`0 2px 10px ${c}12`}}>
        <motion.button whileHover={{opacity:0.94,y:-2,boxShadow:`0 6px 18px ${c}22`}} whileTap={{scale:0.995}} onClick={()=>open(ch.id)}
          className="kaus-cardx" style={{width:"100%",textAlign:"left",padding:"1.25rem 1.4rem",
            background:done||isOpen?`${c}16`:pal.card,
            border:"none",cursor:"pointer",display:"flex",justifyContent:"space-between",alignItems:"flex-start",gap:"1rem"}}>
          {/* Without a flex basis this block sized itself to its own
              longest unbreakable run, the "CHALLENGE B · INVARIANTS" label,
              and the claim underneath wrapped inside that width with half
              the card left empty beside it. */}
          <div style={{display:"flex",gap:"0.9rem",alignItems:"flex-start",flex:"1 1 auto",minWidth:0}}>
            <span style={{fontSize:"1.7rem",flexShrink:0,marginTop:"0.1rem"}}>{ch.icon}</span>
            <div style={{minWidth:0,flex:"1 1 auto"}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",color:TXT(c, dark),fontWeight:800,
                textTransform:"uppercase",letterSpacing:"0.08em",marginBottom:"0.6rem"}}>{ch.label}{techCall[ch.id]?` · ${ch.tech}`:""}</div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",color:TXT(c, dark),fontWeight:700,
                background:`${c}1c`,display:"inline-block",padding:"0.18rem 0.55rem",borderRadius:6,
                textTransform:"uppercase",letterSpacing:"0.08em",marginBottom:"0.5rem"}}>Claim</div>
              {/* The claim is the object the reader is being asked to sit
                  with, so it reads a clear step above the card's labels. */}
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:600,color:pal.ink,lineHeight:1.5}}>
                {ch.claim}
              </div>
            </div>
          </div>
          <div style={{fontSize:"1.3rem",color:TXT(c, dark),flexShrink:0,fontWeight:700}}>{done?"✓":isOpen?"▾":"▸"}</div>
        </motion.button>

        {isOpen&&<div style={{padding:"0 1.25rem 1.25rem"}}>
          {/* Which tool the claim calls for, committed before anything
              opens. The hint belongs to the attempt, so it waits for the
              call too, and so does `context`: every one of the three names
              its own technique, which left nothing for the call to decide. */}
          {!techCall[ch.id]
            ?<div style={{marginBottom:"0.9rem"}}>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,
                color:pal.ink,lineHeight:1.5,marginBottom:"0.55rem"}}>
                Before anything else: which of the three tools is this claim shaped for?
              </div>
              <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(150px, 100%), 1fr))",gap:"0.5rem"}}>
                {TECHS.map(t=>(
                  <motion.button key={t} whileHover={{y:-2,scale:1.02}} whileTap={{scale:0.97}}
                    onClick={()=>{setTechCall(m=>({...m,[ch.id]:t}));tally.mark(ch.id,t===ch.tech,true)}}
                    style={{padding:"0.7rem 0.8rem",borderRadius:12,cursor:"pointer",
                      border:`2px solid ${c}`,background:dark?`${c}1c`:`${c}0d`,color:pal.ink,
                      fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:700,
                      lineHeight:1.35,textAlign:"left"}}>{t}</motion.button>
                ))}
              </div>
            </div>
            :<div style={{marginBottom:"0.9rem"}}>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
                lineHeight:1.65}}>
                {techCall[ch.id]===ch.tech
                  ?<>You called <strong style={{color:TXT(c, dark)}}>{ch.tech}</strong>, which is the
                    one. Now go and run it before you unlock anything.</>
                  :<>You called <strong>{techCall[ch.id]}</strong>; the shape here is{" "}
                    <strong style={{color:TXT(c, dark)}}>{ch.tech}</strong>. Work out why before you
                    unlock, because that is the part worth having.</>}
              </div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:TXT(c, dark),
                lineHeight:1.65,fontStyle:"italic",marginTop:"0.45rem"}}>
                {ch.context}
              </div>
            </div>}
          {techCall[ch.id]&&<HintButton hint={ch.hint} dark={dark} accent={c} onOpen={()=>tally.hint(ch.id)}/>}
          {!techCall[ch.id]?null:!done?(
            <motion.button whileHover={{y:-2,boxShadow:`0 10px 26px ${c}45`}} whileTap={{scale:0.98}}
              onClick={()=>peek(ch.id)}
              animate={{boxShadow:[`0 0 0 0 ${c}00`,`0 0 0 8px ${c}22`,`0 0 0 0 ${c}00`]}}
              transition={{boxShadow:{duration:2.4,repeat:Infinity,ease:"easeInOut"}}}
              className="kaus-cardx" style={{width:"100%",padding:"0.95rem 1.1rem",borderRadius:12,cursor:"pointer",
                border:`2px solid ${c}`,background:dark?`${c}1c`:`${c}0d`,color:TXT(c, dark),
                fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:800,
                letterSpacing:"0.04em",display:"flex",alignItems:"center",justifyContent:"center",
                gap:"0.6rem"}}>
              <span aria-hidden="true" style={{fontSize:"1.2rem"}}>🔓</span>
              I’ve had a go, show me how it cracks →
            </motion.button>
          ):(<>
            <Insight dark={dark} col={c} title={ch.insightTitle}
              terms={ch.terms?.map(t=>({...t,accent:c}))}>{ch.body(dark,c)}</Insight>

            <Medal dark={dark}/>
            {/* The star used to be a flex sibling, which took 34px off a
                241px card and left this line at twenty-two characters. It is
                a mark on the sentence, not a column, so it runs inline and
                only the first line pays for it. */}
            <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}} transition={{delay:0.2}}
              className="kaus-cardx"
              className="kaus-cardx" style={{padding:"1rem 1.2rem",borderRadius:12,marginTop:"0.6rem",
                background:dark?`${c}16`:`${c}0c`,
                border:`1.5px solid ${c}40`}}>
              <div className="kaus-prose" style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
                color:pal.ink,lineHeight:1.75,fontStyle:"italic"}}>
                <span aria-hidden="true" style={{fontStyle:"normal",marginRight:"0.4rem"}}>✦</span>
                {ch.fun}
              </div>
            </motion.div>
          </>)}
        </div>}
      </div>
    })}

    {solvedCount===OLY_CHALLENGES.length&&<motion.div initial={{opacity:0,y:10,scale:0.97}} animate={{opacity:1,y:0,scale:1}}
      transition={{duration:0.5}}
      className="kaus-cardx" style={{background:dark?`linear-gradient(135deg,${pal.gold}20,${pal.navy}14)`:`linear-gradient(135deg,${pal.gold}16,${pal.navy}0c)`,
        border:`1.5px solid ${pal.gold}50`,borderRadius:16,padding:"1.6rem 1.5rem",
        marginTop:"0.6rem",marginBottom:"1.1rem",textAlign:"center"}}>
      <div style={{fontSize:"clamp(1.9rem,8vw,2.6rem)",marginBottom:"0.4rem"}}>🏆</div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"2rem",fontWeight:800,color:pal.goldT,marginBottom:"0.6rem",letterSpacing:"-0.015em"}}>
        Three for three.
      </div>
      {/* The sentence that names the module's actual thread is lifted out of
          the closing paragraph and set on its own, above the support
          lines. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.8,
        maxWidth:540,margin:"0 auto 0.85rem",textAlign:"left"}}>
        Pigeonhole, an invariant, and AM-GM: three completely different families of thought, each
        one turning an overwhelming space of possibilities into{" "}
        <strong style={{color:pal.goldT}}>one clean, checkable fact</strong>.
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:700,color:pal.ink,
        lineHeight:1.5,maxWidth:540,margin:"0 auto 0.6rem",textAlign:"left"}}>
        That collapse, from <span style={{color:pal.ink2}}>“too many cases”</span> to{" "}
        <span style={{color:pal.goldT}}>“one certain statement”</span>, is the real thread running
        through this whole module.
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:600,color:pal.ink,lineHeight:1.75,
        maxWidth:540,margin:"0 auto"}}>
        And that is the difference between a proof that feels like an idea and one that feels like a chore.
      </div>
    </motion.div>}

    <SlideVerdict dark={dark}/>
    {/* `next`, not `onGoToPractice`: this is the final slide, and its
        button now ends the chapter rather than jumping over the closing
        screen into the questions. goNext already calls onComplete here. */}
    <Next dark={dark} onClick={next} label="Finish the chapter →"/>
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

export default function OlympicModule({sent,darkMode,onComplete,onGoToPractice,startSlide,onSlideChange}){
  // Re-entering the chapter starts the slide tallies from nothing.
  useEffect(()=>{ resetTally() },[])
  // `sent` is set when the reader was aimed at a specific slide from outside
  // the chapter (the beliefs panel's "Take it apart", which knows which slide
  // dismantles the belief). Such a visit opens straight into the Learn view
  // rather than this component's own landing page, because being sent
  // somewhere and then asked where you want to go is not a deep link.
  const pal=P(darkMode);const[view,setView]=useState(sent?"learn":"landing");const[slide,setSlide]=useState(startSlide||0);const slides=buildSlides(darkMode)
  // A SAVED RESUME POSITION CAN OUTLIVE THE CHAPTER IT POINTS INTO. The
  // index and the chapter's length are both written to localStorage when the
  // reader leaves, and neither is revalidated when they come back; every
  // slide added or removed since then makes the stored pair a little more
  // wrong. Left alone, an index past the end matches no slide in the render
  // below, so the chapter paints as an empty page under a counter reading
  // "10 / 9", with nothing on it and no way forward.
  useEffect(()=>{ if(slide > slides.length-1) setSlide(Math.max(0, slides.length-1)) },
    [slide, slides.length])

  // ── Entering Learn has to put the page back at the top ──────────────────
  // Swapping the view does not touch the scroll position, and the landing
  // page is long enough to scroll. A reader who had scrolled down to read
  // the Learn card and then pressed it landed partway into the first
  // slide, with the start of it above the fold and no sign of it.
  // Keyed on `view`, not on the button, because the call sites across the
  // modules are written three different ways. The 80ms lets the new view
  // mount so the scroll lands against the real document height.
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
    scrollPageToTop()
  }
  function goToPractice(){onComplete?.();onGoToPractice?.()}
  if(view==="landing")return(
    <motion.div initial={{opacity:0,y:16}} animate={{opacity:1,y:0}} style={{maxWidth:720,margin:"0 auto",padding:"1rem"}}>
      {/* THE CHAPTER NAME WAS PRINTED TWICE, FORTY PIXELS APART. The bar
          above this screen already carries it, and twenty of the twenty-two
          landings open straight on the symbol. These two repeated it in an
          eyebrow first. Gone, so every chapter opens the same way. */}
      <div className="kaus-mast" style={{display:"flex",alignItems:"center",gap:"1rem",flexWrap:"wrap",marginBottom:"1.15rem",paddingTop:"0.3rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.9rem,8vw,2.6rem)",fontWeight:500}}>
          <span style={{color:pal.goldT}}>a</span><span style={{color:pal.ink}}>²+</span>
          <span style={{color:pal.navyT}}>b</span><span style={{color:pal.ink}}>²≥2</span>
          <span style={{color:pal.bronzeT}}>ab</span>
        </div>
        <motion.div initial={{opacity:0,scale:0.6,rotate:-8}} animate={{opacity:0.8,scale:1,rotate:-8}}
          transition={{duration:0.6,delay:0.35,ease:"easeOut"}}
          style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:700,color:pal.navyT,
            border:`2.5px solid ${pal.navy}`,borderRadius:6,padding:"0.15rem 0.55rem",flexShrink:0}}>∎</motion.div>
      </div>

      <ChapterTitle dark={darkMode} pal={pal}
        title={<>One idea can outrun a thousand calculations.</>}
        blurb={<>A puzzle-maker once said he would pay $1,000 for a solution to a sliding-tile puzzle. He never paid a cent, and <strong style={{color:pal.goldT}}>the reason is four lines long</strong>. That is the sport in here, played every year in over a hundred countries, with no calculators and nothing to memorise.</>}/>


<ChapterDoors n={20} dark={darkMode} pal={pal} learnCol={pal.bronze} practiceCol={pal.gold}
        /* "The history behind it" is not what the last two slides are: one is
           a solved problem beside an open one, the other is three real
           competition problems with no label on them. */
        learnDesc={"What this sport actually is, a tour of its four territories, one problem teenagers cracked and one nobody has, and three claims to close with."}
        practiceDesc={"Problems spanning the whole chapter, and a streak that gets noticed."}
        onLearn={()=>setView("learn")} onPractice={()=>onGoToPractice?.()}/>

      
    </motion.div>
  )
  
  function goPrevOrExit(){stopSpeaking();piSilence();if(slide>0){setSlide(s=>Math.max(s-1,0));scrollPageToTop()}else{setView("landing")}}
  return<div><div style={{display:"flex",alignItems:"center",gap:"1rem",maxWidth:720,margin:"0 auto",marginBottom:"1rem"}}><motion.button whileHover={{scale:1.03,x:-2,boxShadow:`0 4px 14px ${pal.bronze}28`}} whileTap={{scale:0.96}} onClick={goPrevOrExit} style={{background:`${pal.bronze}14`,border:`1.5px solid ${pal.bronze}50`,borderRadius:12,padding:"0.5rem 1rem",color:pal.ink,fontSize:"0.93rem",fontWeight:600,fontFamily:"'DM Mono',monospace",letterSpacing:"0.08em",textTransform:"uppercase",cursor:"pointer",minHeight:40,display:"flex",alignItems:"center",gap:"0.4rem",boxShadow:`0 2px 8px ${pal.bronze}14`}}><span aria-hidden="true">←</span> Previous</motion.button>{/* NOTHING BETWEEN THE TWO. There was a progress bar here, and
            before that a hairline doing nothing. Simone: "non mi piace
            proprio la linea colorata che hai messo a sinistra di 4 / 10 per
            far vedere a che punto siamo, non ha senso, lo si sa gia' con
            solo il numero, levala". The counter says it, so the bar was the
            same fact drawn twice. What is left is the space that pushes the
            counter to the right-hand end of the row. */}
        <div style={{flex:1,minWidth:0}}/>
        <div style={{display:"flex",alignItems:"baseline",gap:"0.25rem",flexShrink:0,
          fontFamily:"'DM Mono',monospace"}}>
          <span style={{fontSize:"1.2rem",fontWeight:800,color:pal.goldT,
            letterSpacing:"-0.01em"}}>{slide+1}</span>
          <span style={{fontSize:"0.93rem",fontWeight:700,color:pal.ink2}}>/ {slides.length}</span>
        </div></div>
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
              className="kaus-slidepad" style={{background:pal.card,borderRight: `1px solid ${pal.bdr}`, borderBottom: `1px solid ${pal.bdr}`, borderLeft: `1px solid ${pal.bdr}`,borderTop:`3px solid ${s.accent}`,borderRadius:16,padding:"2.2rem clamp(1.15rem, 4.8vw, 2.4rem)",boxShadow:darkMode?"0 8px 48px rgba(0,0,0,0.5)":"0 8px 48px rgba(0,0,0,0.08)"}}>
              <SlideScope id={"m20s"+i}>{s.content({next:goNext,onGoToPractice:goToPractice,onComplete,dark:darkMode})}</SlideScope>
              <SlideAside n={20} i={i} dark={darkMode} />
            </motion.div>
          </div>
        )
      })}
    </div>
  </div>
}
