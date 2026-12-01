import React,{ useState, useEffect, useRef, createContext, useContext } from "react"
import { scrollPageToTop } from "../pageTop"
import{motion}from"framer-motion"
import{coachSay,piPresence,piSilence}from"../CoachOverlay"
import{stopSpeaking,CoachRead}from"../Coach"
import Coach from"../Coach"
import AskBlock from "../AskBlock"
import { litText, whiteOn } from "../textSafe"
import { noteRep } from "../trainingLog"
import { ChapterTitle, ChapterDoors } from "../ChapterLanding"
import SlideAside from "../SlideAside"
import { sharedAudioCtx } from "../audio"
import{CoachGuide,useCoachCompanion,CoachTakeover}from"../CoachCompanion"

// Palette: deep ink, violet proof-blue, emerald teal, warm gold
const P=(dark)=>({
  // sand AND sandT, WHICH THIS PALETTE NEVER HAD. The quiet "thread" card
  // that opens a slide from what the last one left behind, and the default
  // accent of this module's own note helper, both ask for `pal.sand`: it
  // came with the device when the device was copied from the modules that
  // do have it. Every one of those sites resolved to undefined, so the
  // cards lost their left edge and their tint and rendered as plain text.
  // These are the same two values the rest of the project uses.
  sand: dark?"#b89848":"#a8893e", sandT: dark?"#b89848":"#786024",
  ink:  dark?"#eceae4":"#0e0f12",
  ink2: dark?"#8a8880":"#52535a",
  bg2:  dark?"#12141a":"#f4f2ee",
  bdr:  dark?"#1e2028":"#d8d5ce",
  card: dark?"#181a22":"#ffffff",
  blue: dark?"#7a6ef0":"#4433cc",  // proof violet
  blue2:dark?"#5a50d0":"#2a1fa0",
  gold: dark?"#d4a820":"#b88c10",  // insight gold
  red:  dark?"#d44040":"#b82020",  // wrong / contradiction
  teal: dark?"#38c098":"#1a8060",  // accent / QED
  pur:  dark?"#9a80f8":"#6644ee",  // soft purple

  // Text-safe partners. The raw hues above are fills, borders and glows;
  // used as TEXT several of them measured under 4.5:1, so these are the
  // same hues taken to at least 5:1 against white and against the dark
  // card. Only type changes colour, never a surface.
  goldT: dark ? "#d4a820" : "#86650b",
  blueT: dark ? "#8175fe" : "#4433cc",
  tealT: dark ? "#38c098" : "#18795b",
  redT: dark ? "#f44a4a" : "#b82020",
  purT: dark ? "#9a80f8" : "#6644ee",

  // The hue as a FILLED SURFACE: a third job beside the fill-and-glow hue and
  // its text-safe partner. A chip or a button that carries white type is a
  // surface, and the dark theme's hues are lifted precisely so they can be
  // read AS text against a dark page, which is what makes them too light to
  // be read ON. One value serves both themes here, because a filled button
  // is its own surface and has no reason to change with the page behind it.
  // Each is dark enough to hold white at 90% opacity, the faintest the app
  // ever sets it, so a dimmed label on a filled header stays readable too.
  goldF: "#88670c",
  redF: "#b82020",
  blueF: "#4433cc",
  tealF: "#197a5b",
  purF: "#6644ee",
})

// An accent handed back as the colour it has to be when used as TEXT. The raw
// hues are fills, borders and glows; several of them measured under 4.5:1 as
// type, so every label that takes a slide's accent goes through here. Only
// type changes; no surface does.
const _TXT = (() => { const m = { d: {}, l: {} }
  for (const dk of [true, false]) { const p = P(dk)
    for (const k of ["gold", "blue", "teal", "red", "pur"]) if (p[k] && p[k + "T"]) m[dk ? "d" : "l"][p[k]] = p[k + "T"] }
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

// ── playSound ─────────────────────────────────────────────────────────────────
// A new AudioContext per call is never closed, and browsers cap live
// contexts per document (WebKit at four to six). A single Learn pass fires
// this dozens of times, every decision in every DecisionProof, every MCQ
// pick, every hint reveal, so past the cap the constructor throws, the bare
// catch swallows it, and every sound in the module dies silently for the
// rest of the session with nothing in the console. One context, created on
// first use and reused, has none of that.
// The context is shared with every other sound in the app. See audio.js:
// each file solving the cap on its own is what put the application past it.
function audioCtx() { return sharedAudioCtx() }
function playSound(t){try{const c=audioCtx();if(!c)return;const o=c.createOscillator(),g=c.createGain();o.connect(g);g.connect(c.destination);if(t==="correct"){o.frequency.value=523;g.gain.setValueAtTime(0.18,c.currentTime);g.gain.exponentialRampToValueAtTime(0.001,c.currentTime+0.4)}else{o.frequency.value=200;g.gain.setValueAtTime(0.12,c.currentTime);g.gain.exponentialRampToValueAtTime(0.001,c.currentTime+0.25)};o.start();o.stop(c.currentTime+0.5);o.onended=()=>{try{o.disconnect();g.disconnect()}catch{}}}catch(e){}}

// ── Anti-repeat picker for coach reaction lines ────────────────────────
// A call site passes its own ref (useRef(-1)) so the exact same line never
// fires twice in a row at that one spot. Same helper as QuadraticModule.jsx.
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
// Warm, varied lines for the coach reaction, rendered inside a question's
// own feedback box. Every discrete question and challenge in this module
// pulls from these two pools, so the coach reacts to every answer, right or
// wrong, in the one spot on screen guaranteed visible the instant a pick
// lands. The pools fire from many different proof steps, so they stay
// content-agnostic, and they react to what a proof step demands (airtight
// logic, not intuition) rather than praising in the abstract.
// (airtight logic, not intuition) rather than praising in the abstract.
const CORRECT_LINES=[
  "Yes. Every line there falls out of the one above it, and nothing else is asked of it.",
  "Nothing waved at in that step. It holds because the logic leaves it nowhere else to go.",
  "That one you can check instead of trusting. That is the point of the exercise.",
  "Right, and ‘probably’ would not have survived there. You didn’t reach for it.",
  "One airtight link. A proof is a lot of those in a row and nothing else.",
  "Yes, and that step would still stand with somebody arguing at you across a table.",
  "Correct. You asked what licenses the step rather than whether the step looks reasonable.",
  "Yes. That settles every case at once, which is the only thing a proof is for.",
  "Right. An example would have suggested it. That argument establishes it.",
  "That one. You kept what you were given apart from what you were trying to show.",
  "Correct, and nobody has to take your word for any part of it.",
  "Yes. Proof is the one place in mathematics where being convinced is not enough, and you went past convinced.",
]
// Written for the broken-proof exhibit, where the answer is a step number
// rather than a link in an argument the reader is building.
const BROKEN_CORRECT=[
  "That is the one. The line that does not follow was the most ordinary-looking line on the board.",
  "Found it. Everything under that line is scrap, and nothing above it was ever in trouble.",
  "Yes. That step is legal most of the time, which is exactly how it gets through.",
  "Right. One line that only holds under a condition nobody checked, and the whole proof goes with it.",
]
const BROKEN_WRONG=[
  "Not that one. That line is honest algebra. Look for the one whose operation is only legal sometimes.",
  "No. Check each operation against what step 1 told you about a and b.",
  "Not it. Every line up to the break is fine, so ask which one quietly needed a condition to hold.",
  "No. Read each step as an instruction and ask when that instruction is allowed to fail.",
]
// Written for the technique guess, which is a choice of tool and not a
// verdict on a step.
const TECH_CORRECT=[
  "Right shape, right tool.",
  "That is what the opening line of the claim was asking for.",
  "Yes. The form of the claim chooses the technique, and you let it.",
  "Right. Picking the tool before writing anything is most of the work.",
  "That one. Read what you are given and what you must rule out, and the method names itself.",
]
const TECH_WRONG=[
  "Not the usual one for this shape. Read what the claim hands you on its very first line.",
  "That tool fits a different shape of claim. Ask what you are given and what you are asked to rule out.",
  "Not it. Is the claim about every case, about one case, or about something being impossible. Three claims, three tools.",
  "No. That technique would get there eventually, and the claim is offering you a shorter road.",
  "Not that. Say the claim back as if then, and the shape it wants becomes obvious.",
]
// A SHARED LINE MAY ASK, NEVER DIAGNOSE. This pool is drawn from at random on
// every wrong pick in the module, so no line in it can know which question it
// landed on. Lines that asserted what the reader had just done were therefore
// bluffing on most of the questions they reached, and a line that asserted how
// many options the card held was false wherever a question has fewer. A line
// may ask, or name something worth checking; the sentence that says what
// actually went wrong is the per-question note, written for its own question,
// and it is the only thing allowed to diagnose.
const WRONG_LINES=[
  "No. Check what your answer is actually standing on before anything else.",
  "Close, and close is the one thing a proof will not accept. That is also what makes a proof worth having.",
  "Not it. A gap is exactly what this is built to catch, so go and find what is missing.",
  "No, and it costs you nothing. Read back what has actually been established.",
  "Spotting a leap is the whole skill here. Look one step earlier than where you looked.",
  "No. Ask what you are allowed to assume at this point, and what you are not yet.",
  "No. Is that step true in general, or only true of the example in front of you.",
  "Not it. Name the rule or the earlier line each step rests on. The one you cannot name is the one that broke.",
  "No. Check whether you are assuming the thing you were asked to show, and start from the other end.",
  "Close. Separate the claim from its converse, because only one of the two was handed to you.",
]

// ── The challenge system ─────────────────────────────────────────────────────
// A challenge declares what KIND of moment it is, a quick check, a trap, a
// prediction, the last one on this idea, so two challenges in a row never
// look identical. `bridge` carries a line written for THAT question, handing
// over from what the slide has just taught. There is no pool and no
// fallback behind either: a challenge either has something worth saying or
// says nothing at all.
const CHALLENGE_FLAVOURS={
  work:    { icon:"🛠",  label:"Put it to work",          rule:"solid"  },
  quick:   { icon:"⚡",  label:"Quick one",               rule:"dotted" },
  trap:    { icon:"🪤",  label:"Mind the trap",           rule:"dashed" },
  predict: { icon:"🔮",  label:"Call it before you look", rule:"solid"  },
  listen:  { icon:"👂",  label:"Were you listening?",     rule:"dotted" },
  prove:   { icon:"🧾",  label:"Prove it",                rule:"double" },
  last:    { icon:"🏁",  label:"Last one on this",        rule:"solid"  },
  // Nothing is being put to work in a DecisionProof: there is no finished
  // argument waiting to be applied. The reader assembles one, a move at a
  // time, and the banner should say so before the first move rather than
  // after the last.
  build:   { icon:"🧩",  label:"Build the proof",         rule:"double" },
}

function ChallengeHead({dark,accent,topic,flavour="work"}){
  const pal=P(dark)
  const col=accent||pal.gold
  const FLAV=CHALLENGE_FLAVOURS[flavour]||CHALLENGE_FLAVOURS.work
  return(
    <>
            {/* A FILLED BAR, NOT A LABEL AND A HAIRLINE.
          This sits at the moment the slide stops explaining and starts
          asking, which is the one place a reader most needs to be told by
          looking rather than by reading. Coloured type over a thin rule was
          the same weight as every other line on the page and announced
          nothing. Filled with the accent, carrying white type, it reads at a
          glance as the head of a thing you are about to do: the shape the
          later chapters use over every playground they own. */}
      <div style={{position:"relative",display:"flex",alignItems:"center",justifyContent:"space-between",
        flexWrap:"wrap",gap:"0.5rem",marginBottom:"0.9rem",padding:"0.6rem 1rem",borderRadius:12,
        boxShadow:dark?`0 6px 22px ${col}22`:`0 4px 16px ${col}18`,
        background:dark
          ? `linear-gradient(135deg, ${col}55, ${col}99)`
          // THE SECOND STOP USED TO BE AN ALPHA. `${c}cc` is the accent at
          // 80% over the page, which is lighter than the accent itself, so a
          // bar whose dark end passed still ran white type over a washed-out
          // tail: measured 2.31:1 on the subtitle. Both stops are solid now,
          // each walked down by whiteOn until white clears the bar, which
          // keeps the light-to-dark run and loses the hole in it.
          : `linear-gradient(135deg, ${whiteOn(col, 5.6)}, ${whiteOn(col, 4.6)})`}}>
        <div style={{display:"flex",alignItems:"center",gap:"0.55rem"}}>
          <span aria-hidden="true" style={{fontSize:"1.12rem",display:"inline-block",
            lineHeight:1,}}>{FLAV.icon}</span>
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:800,
            letterSpacing:"0.1em",textTransform:"uppercase",color:"#fff"}}>{FLAV.label}</span>
        </div>
        {topic&&(
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,
            // A white veil under white type: the pill lightened the bar by
            // 18% and the label measured 2.31:1. Darkening it keeps both.
            letterSpacing:"0.06em",textTransform:"uppercase",color:"#fff",
            background:"rgba(0,0,0,0.16)",border:"1px solid rgba(255,255,255,0.34)",
            padding:"0.18rem 0.55rem",borderRadius:20}}>{topic}</span>
        )}
      </div>
    </>
  )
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

// Per-slide narration that never blocks: the coach has one short line about
// the slide's topic, but never speaks on mount and never gates the content
// below it. It waits for the first interaction on the slide (a pointerdown
// or a scroll), speaks once, then gets out of the way.
function SlideIntro({dark,beats}){
  const[open,setOpen]=useState(false)
  const anchorRef=useRef(null)
  // Every visited slide stays MOUNTED, hidden with display:none, so Previous
  // preserves the answers on it, while this intro arms its listener on
  // `window`, which does not care which slide is on screen. Clicking Next is
  // itself a pointerdown, so a slide being left would open ITS intro while
  // hidden and speak with priority, interrupting whatever else is talking:
  // two guides then advance against each other and the visible box dies mid
  // sentence and comes back.
  // A slide hidden with display:none has no offsetParent; one merely scrolled
  // past still has one. That is the distinction this guard needs.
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

function Badge({dark,label}){const pal=P(dark);return(
  <div style={{background:dark?"rgba(68,51,204,0.15)":"rgba(68,51,204,0.11)",border:`1.5px solid ${pal.blue}`,borderRadius:12,padding:"0.6rem 1rem",marginBottom:"0.8rem",fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",color:pal.blueT,fontWeight:700,textAlign:"center",letterSpacing:"0.04em"}}>{label}</div>
)}

function Next({dark,onClick,label}){const pal=P(dark);return(
  <motion.button data-kaus-next="" data-hold="" whileHover={{y:-2,boxShadow:`0 8px 24px ${pal.blue}44`}} whileTap={{scale:0.97}} onClick={() => { onClick && onClick(); scrollPageToTop() }}
    style={{width:"100%",padding:"0.9rem",background:pal.blueF,border:"none",borderRadius:12,color:"#fff",fontSize:"1.12rem",fontWeight:700,cursor:"pointer",fontFamily:"'DM Mono',monospace",boxShadow:`0 6px 20px ${pal.blue}44`,letterSpacing:"0.04em"}}>
    {label||"Continue →"}
  </motion.button>
)}

// Four hues that identify the option slots in a challenge, so A, B and C are
// told apart by colour and not only by a letter. They deliberately avoid
// this module's two verdict colours: the proof-violet `pal.blue` marks a
// correct pick and #c83820 marks a wrong one, and an option must not look
// like it is already telling you the answer before you have picked it.
const OPT_HUES=(dark)=>dark
  ? ["#d09a48","#5fb0c0","#c072b0","#8fae5e"]

  : ["#a8762a","#2f7f8f","#8a3f7a","#5f7a3a"]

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
// Explanations in this module run long, several of them contrasting three
// candidate proofs inside one block of prose. These four pieces are the
// vocabulary an explanation is built from instead, and a call site picks the
// one or two that fit ITS idea. See _EXPLANATION_STANDARD.md.
//
//   ExFacts    a row of 2-4 parallel things being contrasted
//   ExSteps    an argument that has to be walked in order
//   ExFormula  the one expression the whole thing reduces to
//   ExNote     the aside, the trap, the "watch out"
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
  const col=accent||pal.blue
  return(
    // No step numbers: the order of the lines already carries the sequence,
    // and a numbered box makes every argument look like an assembly manual.
    // The steps hang off one accent rail, each arriving under the one before
    // it, and the final line, where the answer lands, carries the weight.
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
              fontWeight:last?700:400,paddingBottom:last?0:"0.75rem",
              fontFamily:"'Fraunces',serif"}}>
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
  const col=accent||pal.blue
  return(
    <motion.div initial={{opacity:0,scale:0.96}} animate={{opacity:1,scale:1}}
      transition={{delay:0.18,type:"spring",stiffness:280,damping:22}}
      style={{marginTop:"0.75rem",borderRadius:12,overflow:"hidden",
        border:`1.5px solid ${col}59`}}>
      <div style={{background:dark?`${col}20`:`${col}12`,padding:"0.85rem 1rem",textAlign:"center"}}>
        {/* MEASURED AT 320: this frame gives a formula 178px, and the
          longest one in the app, "n(n−1)···(n−k+1)", is 203 at 1.7rem, so
          it ran out through a frame with overflow hidden. The size
          follows the width and is back at 1.7rem by 315, so nothing but
          the narrowest phone sees a smaller one. */}
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"clamp(1.15rem,5.4vw,1.7rem)",fontWeight:800,
          color:TXT(col, dark),lineHeight:1.25,letterSpacing:"0.01em"}}>
          {formula}
        </div>
      </div>
      {caption&&(
        <div style={{padding:"0.7rem 1rem",fontSize:"1.3rem",color:pal.ink2,lineHeight:1.6,
          fontFamily:"'Fraunces',serif",
          background:dark?"rgba(0,0,0,0.18)":"rgba(255,255,255,0.55)"}}>
          {caption}
        </div>
      )}
    </motion.div>
  )
}

// THE WARNING GLYPH USED TO STAND BESIDE THE TEXT, NOT ABOVE IT.
// A 1.3rem emoji plus its 0.7rem gutter is about 31px, and this note is
// usually three or four cards deep by the time it renders, so the body came
// out at ten characters a line. Same shape as the other twenty-one modules.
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

export function ExNote({dark,children,accent,label="Watch out"}){
  const pal=P(dark)
  const col=accent||pal.gold
  return(
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.22}}
      className="kaus-notex" style={{marginTop:"0.85rem",position:"relative",overflow:"hidden",
        borderRadius:12,padding:"0.78rem 1rem 0.88rem 1.15rem",
        border:`1px solid ${col}33`,
        background:dark?`${col}16`:`${col}0d`}}>
      <span aria-hidden="true" style={{position:"absolute",left:0,top:0,bottom:0,width:5,
        background:col}}/>
      <div style={{display:"flex",alignItems:"center",gap:"0.45rem",marginBottom:"0.3rem"}}>
        <span aria-hidden="true" style={{fontSize:"1.03rem",lineHeight:1,flexShrink:0}}>⚠️</span>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
          letterSpacing:"0.12em",textTransform:"uppercase",color:pal.ink}}>
          {label}
        </div>
      </div>
      <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.62,
        fontFamily:"'Fraunces',serif"}}>{children}</div>
    </motion.div>
  )
}

function Hint({hint,dark,accent,onOpen}){const pal=P(dark);const[s,set]=useState(false);if(!hint)return null;const col=accent||pal.gold;return(
  <div style={{marginBottom:"1rem"}}>
    {!s?<motion.button whileHover={{scale:1.05,y:-2}} whileTap={{scale:0.96}} onClick={()=>{set(true);onOpen?.();playSound("correct")}}
      animate={{boxShadow:[`0 0 0 0 ${col}00`,`0 0 0 7px ${col}22`,`0 0 0 0 ${col}00`]}}
      transition={{boxShadow:{duration:2.4,repeat:Infinity,ease:"easeInOut"}}}
      style={{display:"flex",alignItems:"center",gap:"0.55rem",background:dark?`${col}14`:`${col}0a`,cursor:"pointer",border:`1.5px solid ${col}`,borderRadius:12,padding:"0.65rem 1.25rem",fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",color:pal.ink,fontWeight:800,letterSpacing:"0.04em"}}>
      <motion.span animate={{rotate:[0,-14,12,-8,0]}} transition={{duration:1.6,repeat:Infinity,repeatDelay:1.6}}
        style={{fontSize:"1.3rem",display:"inline-block"}}>💡</motion.span>
      <span>Need a hint?</span>
    </motion.button>
    :<motion.div initial={{opacity:0,y:-8,scale:0.94}} animate={{opacity:1,y:0,scale:1}}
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
              : `linear-gradient(120deg, ${whiteOn(col, 5.6)}, ${whiteOn(col, 4.6)})`,padding:"0.7rem 1.2rem",display:"flex",alignItems:"center",gap:"0.6rem"}}>
          <motion.span initial={{scale:0,rotate:-30}} animate={{scale:1,rotate:0}}
            transition={{type:"spring",stiffness:420,damping:14,delay:0.08}}
            style={{fontSize:"1.2rem",display:"inline-block"}}>💡</motion.span>
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",color:"#fff",fontWeight:800,textTransform:"uppercase",letterSpacing:"0.11em"}}>Hint</span>
        </div>
        {/* The coach hands the hint over himself, and a multi-sentence hint
            is split into beats, so two sentences read as two moves to make
            rather than one grey lump. He is silent here on purpose: the text
            beside him IS the delivery, and a second voice reading it over the
            challenge coach would be two coaches at once. */}
        <div className="hint-body kaus-cardx" style={{background:dark?`${col}1c`:`${col}0d`,padding:"1.1rem 1.25rem",borderRight: `1.5px solid ${col}`, borderBottom: `1.5px solid ${col}`, borderLeft: `1.5px solid ${col}`,borderTop:"none"}}>
          <style>{`.hint-body strong { font-family:'DM Mono',monospace; font-weight:800; color:color-mix(in srgb, currentColor 26%, var(--emph, #2d5a4e)); }`}</style>
          {/* The beats are marked by a hairline rail with a dot on each one,
              not by numerals: a small digit in a filled disc is too small to
              read and too heavy to ignore, and it carries no information that
              sentences read top to bottom do not already carry. A soft ring
              on the last dot makes the payoff line the landing point.
              Each marker sits in a cell exactly one line-height tall and
              centres inside it, so it lands on the first line at any type
              size instead of relying on a hand-tuned margin that drifts. */}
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
        </div>
      </div>
    </motion.div>}
  </div>
)}
// `flavour` and `bridge` are real props in the signature, not read off some
// ambient object: a `flavour={flavour}` in the JSX below with no `flavour`
// here is a ReferenceError that takes the whole slide down with it.
// ── The slide verdict ────────────────────────────────────────────────────────
// Every question on a slide reports how it went, first try or not, hint
// opened or not, and the coach reads that back at the foot of the slide, so
// a slide does not end the same way whether it was walked straight through
// or fought for twenty minutes.
//
// It is deliberately NOT a score. The slide that had to be revisited gets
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
// Reads its own slide's tally and says one true thing about it. Every branch
// is a fact about what just happened; none is praise for its own sake.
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

function MCQInner({given, onHintOpen, q,options,correct,explanation,takeaway,hint,dark,onAnswer,topic="Check the idea",accent,flavour,bridge,coachTip,correctMsgRef:sharedCorrectRef,wrongMsgRef:sharedWrongRef,wrongNote,wrongNotes}){
  const pal=P(dark)
  const col=accent||pal.gold
  const[wrong,setWrong]=useState(new Set())
  const[solved,setSolved]=useState(false)
  const[reaction,setReaction]=useState("")
  // The anti-repeat ref must not be created fresh inside every instance, or
  // it only ever stops ONE question repeating itself, never two siblings on
  // the same slide independently landing on the same line. A slide that
  // mounts several answerable things in sequence passes down ONE shared ref
  // pair; a lone question omits the props and keeps its own private ref.
  const localCorrectRef=useRef(-1)
  const localWrongRef=useRef(-1)
  const correctMsgRef=sharedCorrectRef||localCorrectRef
  const wrongMsgRef=sharedWrongRef||localWrongRef
  // A call site hands the coach a real `coachTip`: the rule that applies
  // here, the trap, what to look at first. No pooled fallback sits behind it,
  // so a question with nothing worth saying says nothing. The tip is read,
  // not spoken, so there is nothing for it to collide with.
  const[shuffled]=useState(()=>{const idx=options.map((_,i)=>i);for(let i=idx.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[idx[i],idx[j]]=[idx[j],idx[i]]};return idx})
  const nc=shuffled.indexOf(correct)
  // Which wrong option was pressed LAST. The set above remembers every miss,
  // which is right for dimming them and says nothing about which one the note
  // below should be answering.
  const[lastPick,setLastPick]=useState(null)
  function pick(i){
    if(solved||wrong.has(i))return
    setLastPick(i)
    if(i===nc){setSolved(true);playSound("correct");setReaction(randomVariant(CORRECT_LINES,correctMsgRef));onAnswer?.(true)}
    else{setWrong(prev=>new Set([...prev,i]));playSound("wrong");setReaction(randomVariant(WRONG_LINES,wrongMsgRef));onAnswer?.(false)}
  }
  return(
    // A self-contained arena rather than a flat card over a vertical stack of
    // full-width buttons, which reads as more page: a bordered panel tinted
    // in the slide's colour with a soft glow in one corner, the claim in a
    // card of its own under a THE QUESTION eyebrow, and the options in a
    // responsive grid where each letter carries its own hue and deals itself
    // in one at a time. AskBlock sizes the claim with a clamp, so it tracks
    // the viewport rather than sitting at one fixed size.
    <div className="kaus-challenge" style={{position:"relative",overflow:"hidden",borderRadius:20,marginTop:"1.2rem",
      border:`2px solid ${col}4d`,padding:"1.25rem clamp(0.8rem, 3.6vw, 1.35rem) 1.35rem",
      background:dark
        ? `linear-gradient(150deg, ${col}16, rgba(0,0,0,0.18) 62%)`
        : `linear-gradient(150deg, ${col}0f, rgba(255,255,255,0.7) 62%)`,
      boxShadow:dark?`0 10px 34px ${col}22`:`0 10px 30px ${col}1a`}}>
      <div aria-hidden="true" style={{position:"absolute",top:-70,right:-60,width:200,height:200,
        borderRadius:"50%",background:col,opacity:dark?0.14:0.09,filter:"blur(60px)",
        pointerEvents:"none"}}/>

      {/* The head says what KIND of moment this is rather than the identical
          word above every question in the module, and the hand-over from the
          lesson sits above it. The per-question label is a filled pill beside
          the head instead of a tiny grey line carrying the whole weight. */}
      <ChallengeHead dark={dark} accent={col} topic={topic} flavour={flavour}/>

      {/* The question, in a card of its own, so it is never mistaken for one
          more paragraph of the lesson. */}
      <div className="kaus-cardx" style={{position:"relative",borderRadius:16,padding:"0.95rem 1.1rem",
        border:`1.5px solid ${col}45`,background:dark?"rgba(0,0,0,0.22)":"rgba(255,255,255,0.72)",
        marginBottom:"1rem"}}>
        <AskBlock lead={(solved||wrong.size>0)?null:(bridge)} node={q} given={given} col={col} dark={dark}/>
        {/* The coach sits INSIDE the ask, in a block of its own, as one quiet
            written line: part of the question rather than a second portrait
            commenting on a question the reader has not reached yet. */}
        {/* This render is what makes `coachTip` visible. Destructured without
            it, every one of these reads is written and never seen. */}
        <CoachRead tip={coachTip} answered={solved||wrong.size>0} dark={dark} col={col} id="proof-mcq"/>
      </div>

      <div style={{position:"relative"}}>
        {hint&&<Hint hint={hint} dark={dark} accent={col} onOpen={onHintOpen}/>}
      </div>

      <div style={{position:"relative",display:"flex",alignItems:"center",gap:"0.5rem",marginBottom:"0.55rem"}}>
        <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
          letterSpacing:"0.14em",textTransform:"uppercase",color:pal.ink2}}>
          {solved?"Solved":wrong.size>0?"Try another":`Pick one of ${options.length}`}
        </span>
        <span style={{flex:1,height:1,background:pal.bdr}}/>
      </div>

      <div style={{position:"relative",display:"grid",gap:"0.65rem",
        gridTemplateColumns:"repeat(auto-fit,minmax(min(255px, 100%), 1fr))"}}>
        {shuffled.map((orig,i)=>{
          const hue=OPT_HUES(dark)[i%4]
          const hueT=OPT_HUES_T(dark)[i%4]
          const isW=wrong.has(i),isC=i===nc
          const isCorrectPick=solved&&isC
          const dimmed=solved&&!isC   // Dim only once the question is solved. Fading the alternatives after a wrong pick makes them look disabled exactly when the reader should be trying another one.
          let bg=dark?"rgba(255,255,255,0.03)":"#fff",brd=`${hue}55`,txt=pal.ink,fw=600,sh="none"
          if(isCorrectPick){bg=dark?"rgba(68,51,204,0.2)":"rgba(68,51,204,0.11)";brd=pal.blue;txt=pal.blue;fw=800;sh=`0 6px 20px ${pal.blue}38`}
          if(isW){bg=dark?"rgba(200,56,32,0.2)":"rgba(200,56,32,0.11)";brd="#c83820";txt="#c83820";sh="0 6px 20px rgba(200,56,32,0.22)"}
          return(
            <motion.button key={i}
              initial={{opacity:0,y:14,scale:0.97}}
              animate={isW
                ? {opacity:0.75,y:0,scale:1,x:[0,-7,7,-5,5,0]}
                : {opacity:dimmed?0.55:1,y:0,scale:1,x:0}}
              transition={isW
                ? {x:{duration:0.42}}
                : {delay:0.06+i*0.07,type:"spring",stiffness:290,damping:22}}
              whileHover={solved||isW?{}:{y:-3,scale:1.02,boxShadow:`0 10px 24px ${hue}3d`}}
              whileTap={solved||isW?{}:{scale:0.975}}
              onClick={()=>pick(i)}
              style={{textAlign:"left",padding:"0.95rem clamp(0.62rem, 2.9vw, 1.05rem)",borderRadius:16,
                border:`2px solid ${brd}`,background:bg,boxShadow:sh,
                color:TXT(txt, dark),fontSize:"1.3rem",lineHeight:1.4,fontWeight:fw,
                cursor:solved||isW?"default":"pointer",
                display:"flex",alignItems:"center",gap:"0.8rem",width:"100%",
                fontFamily:"'Fraunces',serif"}}>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",width:"clamp(30px, 8.4vw, 36px)",height:"clamp(30px, 8.4vw, 36px)",flexShrink:0,
                fontWeight:800,display:"flex",alignItems:"center",justifyContent:"center",borderRadius:12,
                background:isCorrectPick?pal.blueF:isW?"#c83820":`${hue}1f`,
                border:`1.5px solid ${isCorrectPick?pal.blue:isW?"#c83820":`${hue}80`}`,
                color:TXT((isCorrectPick||isW)?"#fff":hueT, dark)}}>
                {isCorrectPick?"✓":isW?"✗":String.fromCharCode(65+i)}
              </span>
              <span style={{minWidth:0}}>{options[orig]}</span>
            </motion.button>
          )
        })}
      </div>
      {(solved||wrong.size>0)&&<motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
        className="kaus-ansx kaus-cardx" style={{position:"relative",marginTop:"1rem",padding:"1.05rem 1.2rem",borderRadius:12,
          background:solved?(dark?"rgba(68,51,204,0.12)":"rgba(68,51,204,0.11)"):(dark?"rgba(200,56,32,0.13)":"rgba(200,56,32,0.11)"),
          border:`2px solid ${solved?pal.blue:"#c83820"}`,
          boxShadow:solved?`0 6px 22px ${pal.blue}22`:"0 6px 22px rgba(200,56,32,0.15)"}}>
        <div style={{marginBottom:"0.7rem"}}>
          <Coach mood={solved?"correct":"wrong"} message={reaction||(solved?"That one holds.":"Not that link.")} size={36} showBubble={true} autoSpeak dark={dark}/>
          {/* `lastPick` is the position ON SCREEN after the deal, so it is
              mapped back through the order before indexing a source-ordered
              list. */}
          {!solved && <WrongNote dark={dark}>
            {(wrongNotes && lastPick!==null && wrongNotes[shuffled[lastPick]]) || wrongNote}
          </WrongNote>}
        </div>
        {/* A labeled reasoning header separates this block from the reaction
            above it, and the scoped `.mcq-explain` rule gives every <strong>
            a monospace face and a coloured rule underneath, in ITS OWN inline
            colour. */}
        {/* The takeaway leads, at heading size, directly under the reaction,
            because the one generalisable sentence is the part worth carrying
            to the next proof and it is wasted at the bottom under the
            working. The working follows under a header reading "How it
            follows", because the point is already stated above it. A
            highlighted value keeps its monospace and gains a coloured rule,
            staying inside the sentence that gives it meaning, instead of a
            grey pill that cuts the sentence into pieces and says only "this
            is a number". The retry gate is deliberate: this card lets you
            pick again, so nothing is revealed until the pick is right. */}
        {solved?(
          <>
            {takeaway&&(
              <motion.div initial={{opacity:0,y:10}} animate={{opacity:1,y:0}}
                transition={{delay:0.3,duration:0.4,ease:"easeOut"}}
                style={{marginBottom:"0.4rem",borderRadius:16,overflow:"hidden",
                  border:`2px solid ${pal.gold}`,
                  background:dark?`${pal.gold}1e`:`${pal.gold}10`,
                  boxShadow:dark?`0 10px 30px ${pal.gold}26`:`0 8px 24px ${pal.gold}1f`}}>
                {/* THE SAME BLOCK AS THE OTHER TWENTY ONE CHAPTERS. It was a quiet
                    card under a small "The point" label, which read as a footnote to
                    the slide rather than its conclusion. The band fill is the hue's
                    F-surface, the only version of it that carries white type at
                    4.5:1. */}
                <div style={{background:pal.goldF||pal.gold,padding:"0.62rem 1.1rem",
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
                    overflowWrap:"anywhere"}}>{takeaway}</div>
                </div>
              </motion.div>
            )}
            <div className="mcq-explain" style={{marginTop:takeaway?"1rem":0}}>
              <style>{`.mcq-explain strong { font-family:'DM Mono',monospace; font-weight:800; color:color-mix(in srgb, currentColor 26%, var(--emph, #2d5a4e)); }`}</style>
              <div style={{display:"flex",alignItems:"center",gap:"0.4rem",marginBottom:"0.55rem"}}>
                <span style={{fontSize:"1.12rem"}}>📐</span>
                <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
                  letterSpacing:"0.12em",textTransform:"uppercase",color:pal.tealT}}>How it follows</span>
              </div>
              <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75,fontFamily:"'Fraunces',serif"}}>
                {explanation}
              </div>
            </div>
          </>
        ):(
          <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.75,fontFamily:"'Fraunces',serif"}}>
            Card is still open. Go again.
          </div>
        )}
      </motion.div>}
    </div>
  )
}

// Anatomy-of-a-proof phase colours, matching the Claim/Setup/Argument/
// Conclusion coding used on the language slide.
// A BRANCH OF THE FORK, DRAWN AS A FORK.
//
// Both branches of Gödel's sentence used to be a label in mono sitting BESIDE
// a paragraph, in a flex row. Measured at 390px the label held 134px of a
// 284px row and the reasoning came out at ELEVEN characters a line and
// thirty-two lines tall: a column of words standing next to its own title,
// which is the shape of a receipt and not of an argument.
//
// A narrower label would not have fixed it, because the paragraph was the
// other half of the problem. A branch of this fork IS a chain: assume
// something, follow what it forces, arrive somewhere you cannot stay. So it
// is drawn as a chain. The label goes on a row of its own, each consequence
// gets its own line with a fall arrow between them, and the place you end up
// is a chip you can read without reading the chain first. The reader can see
// the shape of the argument before reading a word of it, and can then read
// one step at a time instead of one block.
function ForkArm({dark,col,label,beats=[],verdict}){
  const pal=P(dark)
  const t=TXT(col, dark)
  return <div style={{minWidth:0,padding:"0.75rem 0.85rem 0.8rem",borderRadius:12,
    background:dark?`${col}0d`:`${col}08`,border:`1.5px solid ${col}35`}}>
    <div style={{display:"flex",alignItems:"center",gap:"0.45rem",marginBottom:"0.55rem"}}>
      <span aria-hidden="true" style={{flexShrink:0,fontSize:"1.05rem",color:t,lineHeight:1}}>⑂</span>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",fontWeight:800,
        letterSpacing:"0.1em",textTransform:"uppercase",color:t,minWidth:0}}>{label}</div>
    </div>
    {beats.map((b,i)=>(
      <div key={i} style={{minWidth:0}}>
        {i>0&&<div aria-hidden="true" style={{color:`${col}80`,fontSize:"1.05rem",lineHeight:1,
          margin:"0.3rem 0 0.3rem 0.1rem"}}>↓</div>}
        <div className="kaus-prose" style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
          color:pal.ink,lineHeight:1.65}}>{b}</div>
      </div>
    ))}
    {verdict&&<div style={{marginTop:"0.7rem",paddingTop:"0.6rem",borderTop:`1.5px solid ${col}33`,
      display:"flex",alignItems:"center",gap:"0.45rem"}}>
      <span aria-hidden="true" style={{flexShrink:0,color:t,fontSize:"1rem",lineHeight:1}}>⇒</span>
      <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.05rem",fontWeight:800,
        letterSpacing:"0.12em",textTransform:"uppercase",color:t}}>{verdict}</span>
    </div>}
  </div>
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

function phaseColor(pal,phase){
  return phase==="Setup"?pal.gold:phase==="Argument"?pal.pur:phase==="Conclusion"?pal.teal:null
}

// Proof step component: shows steps one at a time, building the chain
function ProofStep({step,label,children,dark,col,phase}){
  const pal=P(dark)
  const c=col||pal.blue
  const pc=phaseColor(pal,phase)
  return(
    <motion.div className="kaus-sidelabel" initial={{opacity:0,x:-8}} animate={{opacity:1,x:0}}
      style={{display:"flex",gap:"0.85rem",alignItems:"flex-start",
        padding:"0.65rem 0.9rem",borderRadius:12,
        background:dark?`${c}0e`:`${c}08`,
        border:`1.5px solid ${c}35`,marginBottom:"0.4rem"}}>
      <div style={{flexShrink:0,width:112,display:"flex",flexDirection:"column",gap:"0.3rem"}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:800,
          color:TXT(c, dark),lineHeight:1.25,wordBreak:"break-word",overflowWrap:"anywhere"}}>{label||`Step ${step}`}</div>
        {pc&&<div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,
          color:TXT(pc, dark),textTransform:"uppercase",letterSpacing:"0.06em"}}>{phase}</div>}
      </div>
      {/* A locked-in proof line is the substance of this module, so it is set
          at body size and never below it. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
        color:pal.ink,lineHeight:1.72}}>{children}</div>
    </motion.div>
  )
}

// QED stamp
function QED({dark}){
  const pal=P(dark)
  return(
    <motion.div initial={{opacity:0,scale:0.9}} animate={{opacity:1,scale:1}} transition={{delay:0.2}}
      style={{display:"flex",justifyContent:"flex-end",marginTop:"0.5rem"}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,
        color:pal.tealT,border:`2px solid ${pal.teal}`,borderRadius:6,
        padding:"0.2rem 0.7rem",letterSpacing:"0.1em"}}>
        Q.E.D.
      </div>
    </motion.div>
  )
}

// Reusable interactive proof builder. Each step is a decision the learner
// makes BEFORE its line of reasoning is revealed: pick the move that
// actually advances the argument, get it wrong and retry, get it right and
// the step locks in and the next decision appears. A proof the learner
// performs, one committed move at a time, rather than prose to read.
// `steps`: [{label,phase,prompt,options,correct,text,note}]
// This wizard is the module's biggest challenge moment, six to nine
// committed decisions, so it announces itself: `flavour`, `topic` and
// `bridge` are real props in the signature, and `coachTip` is accepted for
// the same interface as MCQ even where a call site has nothing to say.
function DecisionProof({dark,pal,steps,accent,onAllDone,flavour,topic,bridge,coachTip,correctMsgRef:sharedCorrectRef,wrongMsgRef:sharedWrongRef}){
  const tally = useSlideTallies()
  const[idx,setIdx]=useState(0)
  const[wrong,setWrong]=useState(new Set())
  const[okReaction,setOkReaction]=useState("")
  const[badReaction,setBadReaction]=useState("")
  // Optional shared anti-repeat refs, same reasoning as MCQ's: a slide that
  // runs this wizard and then asks a question right after it must not land
  // on the identical coach line twice in a row.
  const localCorrectRef=useRef(-1)
  const localWrongRef=useRef(-1)
  const correctMsgRef=sharedCorrectRef||localCorrectRef
  const wrongMsgRef=sharedWrongRef||localWrongRef
  const[deal]=useState(()=>steps.map(s=>{
    const order=s.options.map((_,i)=>i)
    for(let i=order.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[order[i],order[j]]=[order[j],order[i]]}
    return order
  }))
  const done=idx>=steps.length
  // WHICH wrong line was chosen last. `wrong` remembers all of them, which is
  // what dims them, and says nothing about which one the note should answer.
  const[lastBad,setLastBad]=useState(null)
  function pick(src){
    const step=steps[idx]
    tally.mark("step"+idx, src===step.correct)
    if(src===step.correct){playSound("correct");setOkReaction(randomVariant(CORRECT_LINES,correctMsgRef));setBadReaction("");setLastBad(null);setIdx(i=>i+1);setWrong(new Set())}
    else{playSound("wrong");setBadReaction(randomVariant(WRONG_LINES,wrongMsgRef));setLastBad(src);setWrong(w=>new Set([...w,src]))}
  }
  return(
    <div style={{display:"flex",flexDirection:"column",gap:"0.5rem"}}>
      {/* The hand-over, then what kind of moment this is. The bridge retires
          the instant the first move is committed: it is about the lesson
          behind you, and you are now inside the proof. */}
      {(flavour||topic)&&<ChallengeHead dark={dark} accent={accent} topic={topic} flavour={flavour}/>}
      <CoachBridge dark={dark}answered={idx>0}/>
      {steps.slice(0,idx).map((s,i)=>(
        <div key={i}>
          <ProofStep step={i+1} label={s.label} phase={s.phase} dark={dark} col={accent}>
            {s.text}
            {/* A step's `note` is its justification, which is proof substance
                and not commentary, so it is set at body size like the step
                line it belongs to. */}
            {s.note&&<div style={{marginTop:"0.4rem",fontFamily:"'Fraunces',serif",
              fontSize:"1.2rem",color:pal.ink2,fontStyle:"italic",lineHeight:1.65}}>{s.note}</div>}
          </ProofStep>
          {i===idx-1&&okReaction&&<div style={{marginTop:"-0.15rem",paddingLeft:"0.15rem"}}>
            <Coach mood="correct" message={okReaction} size={36} showBubble={true} autoSpeak dark={dark}/>
          </div>}
        </div>
      ))}
      {!done&&(()=>{
        const step=steps[idx]
        return(
          <motion.div initial={{opacity:0,y:-6}} animate={{opacity:1,y:0}}
            style={{borderRadius:12,overflow:"hidden",border:`1.5px solid ${accent}50`}}>
            <div style={{padding:"0.55rem 0.9rem",background:dark?`${accent}14`:`${accent}09`,
              borderBottom:`1px solid ${accent}28`,display:"flex",alignItems:"center",gap:"0.6rem"}}>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,color:TXT(accent, dark)}}>
                {`Step ${idx+1} of ${steps.length}`}
              </span>
              {step.phase&&<span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,
                color:TXT(phaseColor(pal,step.phase), dark),border:`1px solid ${phaseColor(pal,step.phase)}55`,
                borderRadius:6,padding:"0.12rem 0.4rem",textTransform:"uppercase",letterSpacing:"0.06em"}}>
                {step.phase}
              </span>}
            </div>
            <div style={{padding:"0.8rem 0.9rem",background:dark?"rgba(0,0,0,0.12)":"#fff",
              display:"flex",flexDirection:"column",gap:"0.55rem"}}>
              {/* The decision the learner has to make is the loudest thing in
                  this card, not a caption above the buttons. */}
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:600,
                color:pal.ink,lineHeight:1.65}}>
                {step.prompt}
              </div>
              {/* This render is what makes `coachTip` visible. Destructured
                  without it, every one of these reads is written and never
                  seen. */}
              <CoachRead tip={coachTip} answered={idx>0} dark={dark} col={accent} id="proof-decision"/>
              <div style={{display:"flex",flexDirection:"column",gap:"0.4rem"}}>
                {deal[idx].map(src=>{
                  const opt=step.options[src]
                  const isWrong=wrong.has(src)
                  return(
                    <motion.button key={src} disabled={isWrong}
                      whileHover={isWrong?{}:{x:4,borderColor:accent,boxShadow:`0 3px 12px ${accent}22`}}
                      whileTap={isWrong?{}:{scale:0.98}}
                      onClick={()=>pick(src)}
                      style={{textAlign:"left",padding:"0.75rem 0.9rem",borderRadius:9,
                        border:`1.5px solid ${isWrong?"#c8382060":pal.bdr}`,
                        background:isWrong?(dark?"rgba(200,56,32,0.1)":"rgba(200,56,32,0.11)"):"transparent",
                        color:TXT(isWrong?pal.ink2:pal.ink, dark),
                        fontFamily:"'Fraunces',serif",fontSize:"1.2rem",lineHeight:1.55,
                        cursor:isWrong?"default":"pointer",opacity:isWrong?0.65:1}}>
                      {isWrong&&<span style={{color:TXT("#c83820", dark),fontWeight:700}}>✗ </span>}
                      {opt}
                    </motion.button>
                  )
                })}
              </div>
              {wrong.size>0&&<div>
                <Coach mood="wrong" message={badReaction||"Not that one. Look at the step before it."} size={36} showBubble={true} autoSpeak dark={dark}/>
                {/* THE LINE THAT NAMES THIS STEP'S MISTAKE. The coach line above
                    is drawn from a pool shared by the whole chapter, so it can
                    only ever talk about proofs in general. Assembling a proof is
                    what this chapter IS, and a reader who picks the converse, or
                    pins a general letter to one value, has made a specific
                    mistake with a name. `pick` is handed the SOURCE index, so no
                    mapping back through the deal is needed here. */}
                <WrongNote dark={dark}>
                  {lastBad!==null && steps[idx] && steps[idx].wrongNotes
                    ? steps[idx].wrongNotes[lastBad] : null}
                </WrongNote>
              </div>}
            </div>
          </motion.div>
        )
      })()}
      {done&&<>
        <QED dark={dark}/>
        {onAllDone}
      </>}
    </div>
  )
}

// Interactive induction widget, literal dominoes. Two gates (base case,
// inductive step) control whether pushing the first domino propagates. Skip
// a gate and the chain visibly fails partway, so the necessity of each piece
// is discovered by watching it break rather than asserted in prose.
function DominoRow({dark,pal,onProven,onInteract}){
  const N=8
  const[baseOK,setBaseOK]=useState(false)
  const[stepOK,setStepOK]=useState(false)
  const[fallenTo,setFallenTo]=useState(-1)
  const[outcome,setOutcome]=useState(null) // null | "none" | "stuck" | "all"
  const provenRef=useRef(false)

  function reset(){setFallenTo(-1);setOutcome(null)}
  function push(){
    onInteract?.() // tracked on first try, never gated on being right
    if(!baseOK){setFallenTo(-1);setOutcome("none");return}
    if(!stepOK){setFallenTo(0);setOutcome("stuck");return}
    setFallenTo(N-1)
    setOutcome("all")
    if(!provenRef.current){provenRef.current=true;onProven?.()}
  }

  // Until a gate has been touched, both gates pulse softly: the affordance
  // lives on the control instead of in a sentence above it, and it stops the
  // moment the user engages.
  const untouched=!baseOK&&!stepOK&&outcome===null
  const pulse=c=>untouched?{boxShadow:[`0 0 0 0 ${c}00`,`0 0 0 8px ${c}26`,`0 0 0 0 ${c}00`]}:{}
  const pulseT={boxShadow:{duration:2.2,repeat:Infinity,ease:"easeInOut"}}

  return(
    <div style={{display:"flex",flexDirection:"column",gap:"0.65rem"}}>
      <div style={{display:"flex",gap:"0.5rem",flexWrap:"wrap"}}>
        <motion.button whileHover={{scale:1.02,y:-1}} whileTap={{scale:0.97}}
          animate={pulse(pal.teal)} transition={pulseT}
          onClick={()=>{setBaseOK(v=>!v);reset()}}
          style={{flex:"1 1 190px",minWidth:0,padding:"0.7rem 0.8rem",borderRadius:9,cursor:"pointer",
            border:`2px solid ${pal.teal}`,
            background:baseOK?(dark?`${pal.teal}22`:`${pal.teal}14`):"none",
            color:pal.tealT,fontFamily:"'DM Mono',monospace",fontWeight:700,fontSize:"1.12rem"}}>
          {baseOK?"✓ ":""}Base case proven (n=1 holds)
        </motion.button>
        <motion.button whileHover={{scale:1.02,y:-1}} whileTap={{scale:0.97}}
          animate={pulse(pal.blue)} transition={pulseT}
          onClick={()=>{setStepOK(v=>!v);reset()}}
          style={{flex:"1 1 190px",minWidth:0,padding:"0.7rem 0.8rem",borderRadius:9,cursor:"pointer",
            border:`2px solid ${pal.blue}`,
            background:stepOK?(dark?`${pal.blue}22`:`${pal.blue}14`):"none",
            color:pal.blueT,fontFamily:"'DM Mono',monospace",fontWeight:700,fontSize:"1.12rem"}}>
          {stepOK?"✓ ":""}Inductive step proven (k ⟹ k+1)
        </motion.button>
      </div>

      <div style={{display:"flex",gap:"6px",justifyContent:"center",alignItems:"flex-end",
        padding:"1.5rem 1rem 0.7rem",borderRadius:12,
        background:dark?"rgba(0,0,0,0.2)":"rgba(0,0,0,0.03)",border:`1px solid ${pal.bdr}`,
        overflowX:"auto"}}>
        {Array.from({length:N},(_,i)=>{
          const fallen=i<=fallenTo
          const col=fallen?pal.gold:(i===0?pal.teal:pal.blue)
          return(
            <motion.div key={i} initial={{rotate:0}}
              animate={{rotate:fallen?68:0}}
              transition={{delay:fallen?i*0.11:0,duration:0.3,ease:"easeIn"}}
              style={{width:16,height:52,borderRadius:2,transformOrigin:"bottom center",
                background:col,border:`1.5px solid ${col}`,flexShrink:0}}/>
          )
        })}
      </div>

      <div style={{display:"flex",gap:"0.6rem",alignItems:"center",flexWrap:"wrap"}}>
        <motion.button whileHover={{scale:1.03,y:-1}} whileTap={{scale:0.96}}
          onClick={push}
          style={{padding:"0.55rem clamp(0.6rem,2.6vw,1.1rem)",borderRadius:9,border:"none",
            cursor:"pointer",
            background:pal.goldF,color:"#fff",fontFamily:"'DM Mono',monospace",
            fontWeight:700,fontSize:"clamp(0.95rem,4.3vw,1.12rem)",flexShrink:0}}>
          {/* The widget's primary action, set at the same size as the two
              gate buttons it depends on so it does not read as secondary.
              IT DID NOT FIT A PHONE. Twenty-three monospace characters at
              1.12rem plus 35px of padding is 283, and at 320 this card
              gives 246: the button ran 36px out through the card and the
              arrow, which is the part that says it is a button, was the
              part cut off. The type and the side padding scale with the
              viewport and are back at full size on any phone wider than
              the narrowest one. */}
          Push the first domino →
        </motion.button>
        {outcome&&<motion.div initial={{opacity:0}} animate={{opacity:1}}
          style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
            lineHeight:1.6,flex:1,minWidth:220}}>
          {outcome==="none"&&"Nothing happens: with no proven base case there is nothing to knock over in the first place."}
          {outcome==="stuck"&&"Domino 1 falls, which is all the base case buys you. You never proved a falling domino knocks over the next one, so the chain stops cold at n=1, forever."}
          {outcome==="all"&&"Both pieces are in place, and the chain never stops. Every domino, all the way out, because each one is guaranteed to knock over the next."}
        </motion.div>}
      </div>
    </div>
  )
}
// Intro slide
// Every interactive element states, in one short line each: what it lets you
// change, what to watch while you change it, and what it proves. A playground
// that cannot answer the third one is a toy. Three chips, the third carrying
// the weight.

function PR_Intro({next,dark}){
  const pal=P(dark)
  const[ans,setAns]=useState(null)
  const[openCase,setOpenCase]=useState(null)
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])

  // The module intro is a detective's case board rather than the shared
  // 3-cards / 1-big-card / 3-cards template used by the other module intros,
  // because this module is already about argument and evidence: three solved
  // cases pinned up with string running to a central verdict card, and the
  // upcoming work laid out as a fanned stack of open case files instead of a
  // third row of cards.
  // The pins sit at 18%, 50% and 82% of the board and each card is capped at
  // min(118px, 33%) of the board's width. The board clips, so pins further
  // out with a fixed card width put the outer two cards half off the edge on
  // a phone, which is the first thing the module shows.
  // y is the CENTRE of each card, so a card needs half its own height of
  // headroom. These were 14, 9 and 14, which put every one of them a third
  // of the way off the top of the board: the icons were sliced and the
  // middle card lost the last letter of "exists". The x values move in from
  // 18/82 for the same reason on a phone, where a 118px card pinned at 18%
  // of a 344px board hangs off the edge.
  // The y values move again, from 28/25/28, because the notes and the
  // verdict were sharing the middle of the board. At phone width every line
  // of a note wraps, so the stack reaches down to the verdict's top edge:
  // the middle note lost its CLOSED line under it and the right-hand one
  // read "LOSED ✓" with the C behind the verdict's corner. The notes now
  // have the top band to themselves and the verdict the lower one, with the
  // strings crossing the gap between.
  // THE BOARD SAID "THE STRING SHOWS YOU EXACTLY HOW IT WAS CLOSED" AND
  // SHOWED NOTHING OF THE KIND. Three notes reading CLOSED, three strings,
  // and no way to open a single one of them. Measured against the other
  // chapters this slide talked for two hundred and sixteen words before the
  // reader could act, on a chapter whose entire subject is that you can
  // settle a thing yourself. A case file you cannot open is a poster of a
  // case file, so each note opens now, and what comes out is the actual
  // argument in one line: not a summary of the proof, the proof.
  const EVIDENCE=[
    {icon:"🔷",label:"√2 is irrational",x:18,y:22,rot:-4,
      how:<>Suppose it were a fraction in lowest terms. The algebra then forces the top
        and the bottom to be <b>both even</b>, which is not lowest terms. Only the
        supposition could have been wrong.</>},
    {icon:"♾️",label:"No largest prime exists",x:50,y:20,rot:2,
      how:<>Suppose you had the complete list. Multiply every prime on it together and
        add one. Nothing on the list divides that number, so <b>whatever does is a prime
        nobody wrote down</b>.</>},
    {icon:"🔢",label:"Even + even is always even",x:82,y:22,rot:5,
      how:<>Two even numbers are two twos, each times something whole. Take the two
        outside the bracket and what is left inside is still whole, so the total is{" "}
        <b>twice a whole number</b>, which is what even means.</>},
  ]
  // The verdict card is pinned over the strings, and at 68% of a 340px
  // board its top edge landed on the bottom line of the evidence notes:
  // the third one read "ED ✓" where it says "CLOSED ✓". A taller board
  // with the notes a little higher and the verdict a little lower keeps
  // the overlapping-pinboard look and stops it eating a word.
  // 368px was still not enough of it: a note that wraps to four lines ends
  // exactly where the verdict begins. The board is 430 tall now and the
  // verdict card is wide enough that its own caption wraps to three lines
  // rather than four, so the two bands clear each other at every width this
  // board gets rendered at.
  const centerX=50, centerY=72

  return<>
    {/* One sentence, no preamble, and no promise about later slides. */}
    <SlideIntro dark={dark} beats={[
      {mood:"challenge",eyebrow:"Coach Pi",
       text:"Every proof in here, you build yourself."},
    ]}/>

    <motion.div initial={{opacity:0,y:12}} animate={{opacity:1,y:0}}>
      <div className="kaus-eyebrow" style={{display:"flex",alignItems:"center",gap:"0.55rem",marginBottom:"1.3rem"}}>
        <div style={{width:"20px",height:"3px",borderRadius:"2px",background:pal.blue,flexShrink:0}}/>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,
          color:pal.blueT,textTransform:"uppercase",letterSpacing:"0.15em"}}>
          Mathematical Proofs
        </div>
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.75rem,7.2vw,2.3rem)",fontWeight:800,
        color:pal.ink,lineHeight:1.2,letterSpacing:"-0.02em",marginBottom:"1rem"}}>
        {/* "Mathematics is the only subject where certainty is possible" is
            a boast, and an absolute one. The four cards under it do something
            better than boast: they set a physicist's best law against a
            theorem, provisional against permanent. The headline now names
            those two objects instead of ranking the subjects. */}
        A physicist&rsquo;s best law is the one nothing has broken yet.<br/>
        <span style={{color:pal.blueT}}>Nothing in here is waiting to be broken.</span>
      </div>

      {/* Four separate beats (physics is provisional, mathematics is
          permanent, what a proof actually is, and the case-board framing),
          one per card, so the contrast that matters, guess against proof,
          is readable at a glance instead of reconstructed from a run-on
          paragraph. Nothing on this slide is set under 1.15rem. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,
        color:pal.ink,lineHeight:1.5,marginBottom:"0.85rem"}}>
        Physics has its best guesses. Mathematics has proof.
      </div>
      <div style={{display:"flex",gap:"0.5rem",flexWrap:"wrap",marginBottom:"0.9rem"}}>
        {[
          {tag:"Physics",col:pal.red,icon:"🔬",
           t:"Even the best theory is a successful guess. One new experiment can overturn it."},
          {tag:"Mathematics",col:pal.teal,icon:"🔒",
           t:"Once something is proven, it is proven forever, true across every universe that could possibly exist."},
        ].map(({tag,col,icon,t})=>(
          <div key={tag} style={{flex:1,minWidth:200,borderRadius:12,overflow:"hidden",
            border:`2px solid ${col}45`}}>
            <div style={{padding:"0.45rem 0.9rem",background:dark?`${col}16`:`${col}0a`,
              borderBottom:`1px solid ${col}28`,display:"flex",alignItems:"center",gap:"0.45rem",
              fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
              letterSpacing:"0.06em",textTransform:"uppercase",color:TXT(col, dark)}}>
              <span style={{fontSize:"1.12rem"}}>{icon}</span>{tag}
            </div>
            <div style={{padding:"0.7rem 0.9rem",background:dark?"rgba(0,0,0,0.15)":"#fff",
              fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.7}}>
              {t}
            </div>
          </div>
        ))}
      </div>
      <div style={{padding:"0.75rem 1rem",borderRadius:12,marginBottom:"1rem",
        background:dark?`${pal.blue}0e`:`${pal.blue}07`,borderLeft:`3px solid ${pal.blue}`,
        fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.7}}>
        That permanence comes from one thing: <strong style={{color:pal.blueT}}>a proof</strong>,
        a chain of logical steps so tight the conclusion has no choice but to be true.
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
        lineHeight:1.7,marginBottom:"1rem"}}>
        It is detective work. Every claim on the board below is already a closed case,
        and the string shows you exactly how it was closed.
      </div>
    </motion.div>

    {/* ── The case board: three solved cases, strung to one verdict ──────────── */}
    <div style={{position:"relative",width:"100%",height:430,marginBottom:"1rem",
      borderRadius:16,overflow:"hidden",
      background:dark
        ?"radial-gradient(circle at 30% 20%, #3a2f1e 0%, #2a2114 55%, #201808 100%)"
        :"radial-gradient(circle at 30% 20%, #d9c39a 0%, #c9ac78 55%, #b89860 100%)",
      border:`1px solid ${dark?"#4a3d28":"#a8895a"}`,
      boxShadow:"inset 0 0 40px rgba(0,0,0,0.35)"}}>

      {/* Cork grain */}
      <div style={{position:"absolute",inset:0,opacity:dark?0.25:0.18,
        backgroundImage:"radial-gradient(rgba(0,0,0,0.5) 1px, transparent 1px)",
        backgroundSize:"9px 9px"}}/>

      {/* String: quadratic sag from each evidence pin to the verdict */}
      {/* Red strings on a corkboard, running from each piece of evidence
          down to the verdict pinned at the centre. The cards and the verdict
          are real text and the reading order already takes a reader from
          one to the next, so the strings say nothing the page does not, and
          three unnamed graphics across an intro board would be three
          interruptions before the first card. */}
      <svg aria-hidden="true" focusable="false"
        viewBox="0 0 100 100" preserveAspectRatio="none"
        style={{position:"absolute",inset:0,width:"100%",height:"100%"}}>
        {EVIDENCE.map((e,i)=>(
          <motion.path key={i}
            d={`M ${e.x} ${e.y+6} Q ${(e.x+centerX)/2} ${(e.y+centerY)/2+10} ${centerX} ${centerY-8}`}
            fill="none" stroke={pal.red} strokeWidth={0.5} opacity={0.75}
            initial={{pathLength:0,opacity:0}} animate={{pathLength:1,opacity:0.75}}
            transition={{duration:0.7,delay:0.3+i*0.15,ease:"easeOut"}}/>
        ))}
      </svg>

      {/* Evidence cards */}
      {EVIDENCE.map((e,i)=>(
        <motion.div key={e.label}
          role="button" tabIndex={0}
          aria-pressed={openCase===e.label}
          aria-label={`Open the case: ${e.label}`}
          onClick={()=>setOpenCase(c=>c===e.label?null:e.label)}
          onKeyDown={ev=>{ if(ev.key==="Enter"||ev.key===" "){ ev.preventDefault()
            setOpenCase(c=>c===e.label?null:e.label) } }}
          initial={{opacity:0,y:-14,rotate:0}} animate={{opacity:1,y:0,rotate:e.rot}}
          transition={{delay:0.15+i*0.12,type:"spring",stiffness:260}}
          style={{position:"absolute",left:`${e.x}%`,top:`${e.y}%`,translate:"-50% -50%",
            cursor:"pointer",
            outlineOffset:2,
            // border-box, so the width really is the card's width: without
            // it the padding was added on top and three cards at 33% came
            // to 119% of the board, covering each other's text on a phone.
            // Three cards at 31% centred on 21/50/79 overlapped by 7px
            // before their rotation was counted, and the middle one covered
            // the last letter of "irrational". The corners still overlap,
            // which is what a pinboard looks like; the words do not.
            // At 29.5% of a phone-width board the content box came to 85px
            // and "irrational" needs 96 of them at 1rem of DM Mono, so the
            // word ran past the card and the final letter was painted on the
            // cork. A point and a half wider, a little less side padding and
            // a slightly smaller label fit the longest word on the board at
            // every width, and break-word is the backstop if one ever does
            // not: a broken word stays inside the note, an overflowing one
            // does not.
            width:"min(118px, 31%)",boxSizing:"border-box",
            padding:"0.6rem 0.4rem",borderRadius:2,textAlign:"center",
            background:dark?"#1c1a16":"#fffdf5",
            boxShadow:"0 6px 14px rgba(0,0,0,0.4)"}}>
          <div style={{position:"absolute",left:"50%",top:-7,transform:"translateX(-50%)",
            width:12,height:12,borderRadius:"50%",background:pal.red,
            boxShadow:"0 2px 4px rgba(0,0,0,0.5)"}}/>
          <div style={{fontSize:"1.5rem",marginBottom:"0.15rem"}}>{e.icon}</div>
          {/* The note's paper already turns with the theme two lines up;
              its writing was left in the light ink and measured 1.02 against
              the dark paper, which is a label nobody can read. */}
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,
            color:pal.ink,lineHeight:1.35,overflowWrap:"break-word"}}>{e.label}</div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,
            color:pal.tealT,marginTop:"0.25rem",letterSpacing:"0.06em"}}>CLOSED ✓</div>
        </motion.div>
      ))}

      {/* Verdict card, pinned at the convergence point */}
      <motion.div initial={{opacity:0,scale:0.8}} animate={{opacity:1,scale:1}}
        transition={{delay:0.75,type:"spring",stiffness:240}}
        style={{position:"absolute",left:`${centerX}%`,top:`${centerY}%`,translate:"-50% -50%",rotate:"-1.5deg",
          width:"min(220px, 68%)",boxSizing:"border-box",
          padding:"0.9rem 1rem",borderRadius:6,textAlign:"center",
          background:dark?"#181622":"#fffdf8",
          border:`2px solid ${pal.blue}`,
          boxShadow:"0 10px 26px rgba(0,0,0,0.45)"}}>
        <div style={{position:"absolute",left:"50%",top:-7,transform:"translateX(-50%)",
          width:13,height:13,borderRadius:"50%",background:pal.gold,
          boxShadow:"0 2px 4px rgba(0,0,0,0.5)"}}/>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,
          color:pal.blueT,letterSpacing:"0.12em",marginBottom:"0.3rem"}}>THE VERDICT</div>
        {/* The one mathematical object on this slide, at hero size. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"2rem",color:pal.ink,fontWeight:800,lineHeight:1.15}}>
          <span style={{color:pal.blueT}}>P</span> ⟹ <span style={{color:pal.tealT}}>Q</span>
        </div>
        {/* This line is what P ⟹ Q MEANS, the one concept on the intro's
            verdict card, so it is not set at caption size under the symbol
            above it. */}
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:600,color:pal.ink2,
          marginTop:"0.4rem",letterSpacing:"0.01em",lineHeight:1.45}}>
          hypothesis holds → conclusion has no choice
        </div>
      </motion.div>
    </div>

    {/* What comes out of the file. One at a time, under the board rather
        than inside a 118px note, and it stays until another is opened. */}
    <motion.div initial={false} animate={{opacity:1}}
      style={{maxWidth:560,margin:"0 auto 1rem",minHeight:"4.4em"}}>
      {openCase ? (
        <motion.div key={openCase} initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
          style={{borderLeft:`4px solid ${pal.teal}`,paddingLeft:"1rem"}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"max(12.4px, 0.78rem)",fontWeight:800,
            letterSpacing:"0.14em",textTransform:"uppercase",color:pal.tealT,
            marginBottom:"0.35rem"}}>
            How it was closed
          </div>
          <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.65}}>
            {(EVIDENCE.find(x=>x.label===openCase)||{}).how}
          </div>
        </motion.div>
      ) : (
        <div style={{textAlign:"center",fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",
          color:pal.ink2,letterSpacing:"0.04em",paddingTop:"0.6rem"}}>
          press a case to open it
        </div>
      )}
    </motion.div>

    {/* The board's three claims are not the three the module ends on: only
        the prime one is in both. Promising all three here was a promise two
        thirds of it never keeps. */}
    <motion.div initial={{opacity:0}} animate={{opacity:1}} transition={{delay:1.1}}
      style={{textAlign:"center",fontSize:"1.3rem",color:pal.ink2,lineHeight:1.65,marginBottom:"1.2rem"}}>
      Three closed cases, one shared verdict: <strong style={{color:pal.blueT}}>proven, forever</strong>.
      One of the three comes back at the end as yours to close.
    </motion.div>

    {/* The board says three cases are closed. A fourth claim, sounding much
        like them, is one no proof could ever start on, and saying which is
        the whole subject of the next slide. Asked here, before any of it. */}
    <MCQ dark={dark}
      topic="What a proof can get hold of"
      flavour="predict"
      coachTip="A proof has to know exactly who the claim is about and exactly what it promises. One of these never says."
      q="Three of these are settled by proof. Which one could a proof never even start on?"
      options={[
        "Most large numbers have lots of prime factors.",
        "Every integer above 1 has a prime factor.",
        "The square of an odd number is odd.",
        "No perfect square ends in a 7.",
      ]}
      wrongNotes={[
        null,
        "That one is sharp: name an integer above 1 with no prime factor and it falls. It has a proof, and it is the first half of the fundamental theorem.",
        "Sharp and provable. Write the odd number as 2k+1, square it, and look at what comes out. One even square of an odd number would kill it.",
        "Sharp as well: one perfect square ending in 7 would settle it, and squaring the ten possible last digits proves it in a line.",
      ]}
      correct={0}
      explanation={<>
        <ExFacts dark={dark} accent={pal.gold} items={[
          { term:"Most, lots, large", read:"name no number and no threshold, so there is nothing to assume at the start and nothing to have reached at the end." },
          { term:"The other three", read:"each say exactly who they are about and exactly what is promised, which is what gives a proof its first and last line." },
        ]}/>
      </>}
      takeaway={<>Before a proof can begin, the claim has to be sharp enough to fail. A sentence that cannot be wrong cannot be proved either.</>}
      hint="Try writing the first line of a proof of each one. For three of them you can say ‘let n be…’ and mean it. For the fourth, ask what you would be allowed to assume."
      onAnswer={v=>{if(v){setAns(true)}}}
    />

    {/* A FANNED STACK OF THREE CASE FILES STOOD HERE, READING "build a proof
        yourself", "spot the flaw in a broken argument" and "choose the right
        technique". That is the chapter's own table of contents, announced
        before the reader has done any of it, and the three slides that do
        those things introduce themselves perfectly well when they arrive. */}

    {ans&&<>
    <SlideVerdict dark={dark}/>
    <Next dark={dark} onClick={next} label="Turn a word into something you can compute with →"/>
    </>}
  </>
}

// The broken-proof exhibit used by the first slide. Finding the illegal step
// is a question like any other in this module, so `flavour` and `bridge` are
// real props in the signature (a `flavour={flavour}` below with no `flavour`
// here would be a ReferenceError) and it announces itself the same way every
// other challenge does.
function BrokenProof({dark,onDone,flavour,topic,bridge,coachTip,correctMsgRef:sharedCorrectRef,wrongMsgRef:sharedWrongRef}){
  const pal=P(dark)
  const[guessed,setGuessed]=useState(null)
  const[showSolution,setShowSolution]=useState(false)
  const[reaction,setReaction]=useState("")
  // Optional shared anti-repeat refs, as in MCQ.
  const localCorrectRef=useRef(-1)
  const localWrongRef=useRef(-1)
  const correctMsgRef=sharedCorrectRef||localCorrectRef
  const wrongMsgRef=sharedWrongRef||localWrongRef

  const steps=[
    {label:"Step 1",op:"Given",
     text:"Let a = b, with a and b non-zero.",
     explain:"Two names, one non-zero number. Nothing has happened yet and nothing can be wrong yet. The non-zero clause is doing real work: it is what lets the last line divide 2b = b by b, and it is exactly what a − b fails to inherit.",
     bad:false},
    {label:"Step 2",op:"Multiply both sides by a",
     text:"a · a = a · b  →  a² = ab.",
     explain:"Both sides hit with the same a. Two equal things stay equal when you multiply them both by the same number, so this line is as safe as the one above it.",
     bad:false},
    {label:"Step 3",op:"Subtract b² from both sides",
     text:"a² − b² = ab − b².",
     explain:"The same b² taken off both sides, which holds for the same reason the multiplication did. Still nothing to object to.",
     bad:false},
    {label:"Step 4",op:"Factor both sides",
     text:"(a − b)(a + b) = b(a − b).",
     explain:"Difference of squares on the left, a b pulled out on the right, and nothing changed value. Before reading on, look hard at the factor now sitting on both sides.",
     bad:false},
    {label:"Step 5",op:"Divide both sides by (a − b)",
     text:"a + b = b.",
     explain:"Cancel (a − b) from both sides. Except step 1 said a = b, so a − b is zero, and this line quietly divides by zero. There is no number system in which that means anything. One move, and every line under it is scrap.",
     bad:true},
    {label:"Step 6",op:"Substitute a = b",
     text:"b + b = b  →  2b = b  →  2 = 1.",
     explain:"With a = b this reads 2b = b, so 2 = 1. Absurd, and yet it follows perfectly from step 5. That is the thing worth taking away: the ridiculous line is almost never where the crime happened.",
     bad:false},
  ]

  return(
    <>
    {/* The hand-over sits above the exhibit, because it is about the
        airtight chain the reader has just built, not about the rigged one
        below. The flavour rule then says, before a word of algebra is read,
        that this one is a trap on purpose. */}
    <ChallengeHead dark={dark} accent={pal.red} topic={topic} flavour={flavour}/>
    <CoachBridge dark={dark}answered={guessed!==null}/>
    <div style={{borderRadius:12,overflow:"hidden",marginBottom:"0.85rem",
      border:`2px solid ${pal.red}50`}}>
      <div style={{padding:"0.75rem 1rem",
        background:dark?"rgba(180,30,20,0.12)":"rgba(180,30,20,0.11)",
        borderBottom:`1.5px solid rgba(180,30,20,0.28)`,
        fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,color:pal.redT}}>
        A “proof” that 1 = 2
      </div>
      <div style={{padding:"0.9rem 1rem",background:dark?"rgba(0,0,0,0.15)":"#fff",
        display:"flex",flexDirection:"column",gap:"0.0rem"}}>

        {/* The absurd conclusion is the hero, since it is what makes the
            exercise worth doing; the setup is one line and the reading
            instructions are a pill. The six steps and their justifications
            below are the substance of the exercise. */}
        <div style={{textAlign:"center",marginBottom:"0.8rem"}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.75rem,7.2vw,2.3rem)",fontWeight:800,
            color:pal.redT,lineHeight:1.2,letterSpacing:"-0.02em"}}>
            2 = 1
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:600,
            color:pal.ink,lineHeight:1.6,marginTop:"0.4rem"}}>
            Six steps below get here. Exactly one of them is not legal.
          </div>
          <div style={{display:"inline-flex",alignItems:"center",gap:"0.5rem",marginTop:"0.65rem",
            fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
            letterSpacing:"0.08em",textTransform:"uppercase",color:pal.redT,
            background:dark?`${pal.red}22`:`${pal.red}12`,border:`1.5px solid ${pal.red}`,
            borderRadius:20,padding:"0.42rem 1rem"}}>
            <motion.span animate={{scale:[1,1.18,1]}} transition={{duration:1.6,repeat:Infinity,ease:"easeInOut"}}
              style={{display:"inline-block"}}>🔍</motion.span>
            Find the illegal step
          </div>
        </div>

        {/* All steps */}
        <div style={{display:"flex",flexDirection:"column",gap:"0.5rem",marginBottom:"0.5rem"}}>
          {steps.map((s,i)=>{
            const highlight=showSolution&&s.bad
            return(
              <div key={i} style={{borderRadius:12,overflow:"hidden",
                border:`1.5px solid ${highlight?pal.red+"60":pal.bdr+"80"}`}}>
                {/* Header: step + operation */}
                <div style={{display:"flex",alignItems:"center",gap:"0.6rem",
                  padding:"0.5rem 0.9rem",
                  background:highlight
                    ?(dark?"rgba(180,30,20,0.16)":"rgba(180,30,20,0.11)")
                    :(dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.03)"),
                  borderBottom:`1px solid ${highlight?pal.red+"40":pal.bdr+"50"}`}}>
                  <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
                    fontWeight:700,color:TXT(highlight?pal.red:pal.blue, dark),flexShrink:0}}>{s.label}</span>
                  <span style={{width:1,height:12,background:highlight?pal.red+"50":pal.bdr,flexShrink:0}}/>
                  <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.12rem",
                    color:TXT(highlight?pal.red:pal.ink2, dark),fontStyle:"italic",flex:1}}>{s.op}</span>
                  {/* This marker is the answer to the whole exercise, the
                      one verdict the reader has been hunting for, so it is
                      not the smallest text on the slide. */}
                  {highlight&&<span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
                    fontWeight:800,color:pal.redT,letterSpacing:"0.03em"}}>⚠ illegal</span>}
                </div>
                {/* Expression: large, prominent */}
                <div style={{padding:"0.65rem 0.9rem",
                  background:dark?"rgba(0,0,0,0.18)":"rgba(0,0,0,0.025)",
                  borderBottom:`1px solid ${highlight?pal.red+"30":pal.bdr+"40"}`}}>
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.4rem",fontWeight:700,
                    color:TXT(highlight?pal.red:pal.ink, dark),letterSpacing:"0.01em"}}>{s.text}</div>
                </div>
                {/* A justification renders only after the guess. Step 5's
                    says in so many words that it divides by zero and destroys
                    the chain, and step 6's says the disaster happened one
                    step earlier, so rendering them with the exhibit would end
                    the hunt before it started. The six operations and their
                    algebra are what the reader hunts through; the
                    justifications are the reward for committing, and they
                    give the full-explanation button something real to do. */}
                {showSolution&&(
                  <motion.div initial={{opacity:0,height:0}} animate={{opacity:1,height:"auto"}}
                    transition={{delay:0.06*i,duration:0.28}}
                    style={{overflow:"hidden",background:dark?"#0e0c18":"#fafaff"}}>
                    <div style={{padding:"0.6rem 0.9rem",fontFamily:"'Fraunces',serif",
                      fontSize:"1.2rem",color:TXT(highlight?pal.red:pal.ink2, dark),lineHeight:1.72}}>
                      {s.explain}
                    </div>
                  </motion.div>
                )}
              </div>
            )
          })}
        </div>

        {/* Challenge */}
        {/* `!guessed` is true when guessed is 0, so it would leave the six
            buttons on screen beside the verdict after Step 1 was picked and
            let the reader silently re-guess. The test compares against
            null. */}
        {guessed===null&&!showSolution&&(
          <div style={{display:"flex",flexDirection:"column",gap:"0.35rem",
            marginTop:"0.7rem",padding:"0.75rem 0.85rem",borderRadius:12,
            background:dark?`${pal.gold}0e`:`${pal.gold}08`,
            border:`1.5px solid ${pal.gold}40`}}>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:700,
              color:pal.ink,lineHeight:1.6,marginBottom:"0.3rem"}}>
              Which step is the illegal one?
            </div>
            {/* The gold prompt card is this arena's ask, so Pi's written read
                belongs inside it rather than below the whole exhibit. */}
            {/* This render is what makes `coachTip` visible. Destructured
                without it, every one of these reads is written and never
                seen. */}
            <CoachRead tip={coachTip} answered={guessed!==null} dark={dark} col={pal.gold} id="proof-broken"/>
            <div style={{display:"flex",gap:"0.35rem",flexWrap:"wrap"}}>
              {steps.map((s,i)=>(
                <motion.button key={i} whileHover={{scale:1.05,y:-1,background:dark?"rgba(212,168,32,0.12)":"rgba(212,168,32,0.11)"}} whileTap={{scale:0.94}}
                  onClick={()=>{setGuessed(i);setReaction(i===4?randomVariant(BROKEN_CORRECT,correctMsgRef):randomVariant(BROKEN_WRONG,wrongMsgRef))}}
                  style={{padding:"0.5rem 0.9rem",borderRadius:6,border:`1.5px solid ${pal.gold}50`,
                    background:"none",cursor:"pointer",fontFamily:"'DM Mono',monospace",
                    fontSize:"1.12rem",fontWeight:700,color:pal.goldT}}>
                  {s.label}
                </motion.button>
              ))}
            </div>
          </div>
        )}

        {/* After guess */}
        {guessed!==null&&!showSolution&&(
          <motion.div initial={{opacity:0,y:4}} animate={{opacity:1,y:0}}
            style={{marginTop:"0.7rem",display:"flex",flexDirection:"column",gap:"0.4rem"}}>
            <div style={{padding:"0.65rem 0.9rem",borderRadius:12,
              background:guessed===4
                ?(dark?`${pal.teal}12`:`${pal.teal}08`)
                :(dark?`${pal.red}0e`:`${pal.red}08`),
              border:`1.5px solid ${guessed===4?pal.teal:pal.red}40`}}>
              <div style={{marginBottom:"0.6rem"}}>
                <Coach mood={guessed===4?"correct":"wrong"} message={reaction||(guessed===4?"That is the one.":"No, and that is a reasonable place to look.")} size={36} showBubble={true} autoSpeak dark={dark}/>
              </div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
                color:pal.ink,lineHeight:1.75}}>
                {guessed===4
                  ?"Step 5 is the illegal move. See the full annotation below."
                  /* The step's own annotation used to be quoted here and
                     then printed again, word for word, in the full
                     annotation one button away. Naming the step is enough:
                     the reason is waiting right below it. */
                  :<>Step {guessed+1} is valid algebra. The illegal move is Step 5, and here is why.</>}
              </div>
            </div>
            <motion.button whileHover={{scale:1.02,y:-1}} whileTap={{scale:0.97}}
              onClick={()=>setShowSolution(true)}
              style={{width:"100%",padding:"0.7rem",borderRadius:12,border:"none",
                cursor:"pointer",background:pal.redF,color:"#fff",
                fontFamily:"'Fraunces',serif",fontSize:"1.12rem",fontWeight:700}}>
              Show the full explanation →
            </motion.button>
          </motion.div>
        )}

        {/* Solution revealed: already shown inline by the highlight, so this
            only adds the conclusion and the continue button. */}
        {showSolution&&(
          <motion.div initial={{opacity:0,y:4}} animate={{opacity:1,y:0}}
            style={{marginTop:"0.7rem",display:"flex",flexDirection:"column",gap:"0.4rem"}}>
            <div style={{padding:"0.65rem 0.9rem",borderRadius:12,
              background:dark?`${pal.red}0d`:`${pal.red}08`,borderLeft:`3px solid ${pal.red}`}}>
              {/* The first three sentences of this box used to repeat the
                  annotation on step 5 itself, a few hundred pixels above:
                  that the cancel divides by zero, and that one move makes
                  scrap of every line under it. The reader has just read
                  that, with the offending line highlighted beside it. Only
                  the last sentence was new, and it is the one the slide
                  exists to leave behind. */}
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.75}}>
                <strong style={{color:pal.redT}}>This is why a proof justifies every operation</strong>,
                and why “it looks right” is never enough. The illegal line was the one that
                looked the most ordinary.
              </div>
            </div>
            {onDone&&<motion.button whileHover={{scale:1.02,y:-1}} whileTap={{scale:0.97}}
              onClick={onDone}
              style={{width:"100%",padding:"0.75rem",borderRadius:12,border:"none",
                cursor:"pointer",background:pal.blueF,color:"#fff",
                fontFamily:"'Fraunces',serif",fontSize:"1.12rem",fontWeight:700,
                boxShadow:`0 4px 14px ${pal.blue}44`}}>
              Continue →
            </motion.button>}
          </motion.div>
        )}

      </div>
    </div>
    </>
  )
}

// Slide 1: what is a proof?
// NOTHING TO PRESS AFTER A FINISHED PROOF. Each DecisionProof on this
// chapter's slides ended with a button that opened the section below it, so
// the reader finished a proof and was then asked to click before being told
// what it bought them. Simone: "fai cliccare dei tasti come continue per poi
// far ricomparire una nuova cosa sulla stessa slide ... a questo punto allora
// li fai apparire direttamente sotto dopo aver finito". This renders nothing
// and simply reports, once, that the thing above it is done.
function OpensNext({ onFire }) {
  useEffect(()=>{ onFire && onFire() }, [])
  return null
}

function PR_S1({next,dark}){
  const pal=P(dark)
  // ONE anti-repeat ref pair shared by every answerable thing on this slide,
  // so two questions answered back to back can never land on the identical
  // coach reaction line.
  const sharedCorrectRef=useRef(-1)
  const sharedWrongRef=useRef(-1)
  const[step,setStep]=useState(0)
  // Which odd numbers the reader has tested, and whether the claim has been
  // killed by one of them; see the note on the claim card.
  const[oddTried,setOddTried]=useState([])
  const oddDead = oddTried.includes(9) || oddTried.includes(15)
  const[ans,setAns]=useState(null)
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",9000)},[])

  const evenSumSteps=[
    {label:"Define",phase:"Setup",
     prompt:"a and b are ‘any two even numbers.’ By definition, a number is even if it equals 2 times some integer. How should you write a and b so the argument works for every even pair at once, not just one example?",
     options:["a = 2m and b = 2n, where m and n are integers.",
              "a = 2 and b = 2, since both must be even.",
              "a = m and b = n, for any two numbers m and n."],
     correct:0,
     wrongNotes:[
      null,
      "That picks one even pair out of all of them. The argument has to hold for every even pair at once, which is what a letter does and a single number cannot.",
      "That says a and b are numbers, which was never in doubt. Nothing in it says EVEN, and the whole claim rests on what being even forces.",
     ],
     // The encoding leads and the definition of even follows it: the encoding
     // is the whole move, and what makes it a move is that m is not a number.
     text:<>Write <strong>a = 2m</strong> and <strong>b = 2n</strong>, with m and n integers. The trick happens in one line: m is not some number, it is any of them, so those two expressions have already caught every even pair there will ever be.</>},
    {label:"Compute",phase:"Argument",
     prompt:"Add them: a + b = 2m + 2n. What’s the useful next move, to get this into the shape ‘even number’ actually means?",
     options:["Factor out the 2: a + b = 2(m + n).",
              "Divide both sides by 2 to simplify.",
              "Substitute m = n, since they’re both just integers."],
     correct:0,
     wrongNotes:[
      null,
      "Dividing leaves m + n, which is an integer and no longer the sum you are proving anything about. You want a + b to LOOK even, not to disappear.",
      "m and n are independent, and setting them equal quietly narrows the claim to pairs of equal evens. A proof may never add a condition nobody gave it.",
     ],
     text:<>Add them: a + b = 2m + 2n, then pull the 2 out front: <strong>a + b = 2(m + n)</strong>. You are not tidying up here, you are steering it into the shape the word even is written in.</>},
    {label:"Conclude",phase:"Conclusion",
     prompt:"m and n are integers, so m + n is too. What does that let you conclude about a + b?",
     options:["a + b equals 2 times an integer, exactly the definition of even.",
              "a + b is odd, since 2(m+n) always has a leftover +n term.",
              "Nothing yet; this would still need to be checked for specific m and n."],
     correct:0,
     wrongNotes:[
      null,
      "There is no leftover: the 2 came out of both terms, so nothing sits outside the bracket. Odd is 2 times an integer PLUS ONE, and there is no plus one here.",
      "There is nothing left to check. m + n is an integer whatever m and n were, so this line already covers every even pair at once.",
     ],
     text:"m + n is an integer, because integers added to integers are. So a + b is 2 times an integer, which is what even means, and it is done. Every even pair there is, and you never checked a single one of them."},
  ]


  // Pi watched this question in silence before. A miss now brings a real
  // hand on the first attempt, because a second blind guess teaches nothing.
  const pi = useCoachCompanion({ dark, wrongThreshold: 1 })

  return<>
    <CoachTakeover {...pi.takeoverProps}/>
    <SlideIntro dark={dark} beats={[
      {mood:"exploring",eyebrow:"Coach Pi",
       // A BEAT THAT SAYS THE HEADLINE IS A BEAT SPENT. This one read
       // "Ten confirmations lose to one counterexample. Watch which.",
       // one line above a headline that reads "One example proves
       // nothing. One counterexample destroys everything." The reader was
       // told the asymmetry twice before touching the row of buttons that
       // exists to make them feel it. A beat's job is to make somebody
       // want the slide, not to summarise it.
       text:"You can press these all day. Only one of them will ever decide anything."},
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}}>
      <div className="kaus-eyebrow" style={{display:"flex",alignItems:"center",gap:"0.55rem",marginBottom:"1.3rem"}}>
        <div style={{width:"20px",height:"3px",borderRadius:"2px",background:pal.blue,flexShrink:0}}/>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,
          color:pal.blueT,textTransform:"uppercase",letterSpacing:"0.15em"}}>
          What is a proof?
        </div>
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.75rem,7.2vw,2.3rem)",fontWeight:800,
        color:pal.ink,lineHeight:1.2,letterSpacing:"-0.02em",marginBottom:"1rem"}}>
        One example proves nothing.<br/>
        <span style={{color:pal.blueT}}>One counterexample destroys everything.</span>
      </div>
      {/* THE THREAD: this slide opens from what the last one left behind. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.24rem,4vw,1.34rem)",
        fontWeight:500,color:pal.ink,lineHeight:1.6,
        marginTop:"0.75rem",marginBottom:"1rem",
        padding:"0.85rem 1rem",borderRadius:14,
        borderLeft:`5px solid ${pal.sand}`,
        background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>
        A chain so tight the conclusion has no choice: that was the promise. The quickest way to feel why is to watch <b style={{color:pal.sandT,fontWeight:800}}>a pile of agreeable examples fail to be a chain at all</b>.
      </div>

      {/* The claim is the hero object and the evidence is DRAWN: four
          confirmations in teal, then 9 arriving in red with its own
          factorisation underneath. The asymmetry the slide is about, that ten
          ticks lose to one cross, is visible without reading a word. */}
      <div style={{textAlign:"center",padding:"1rem 0.9rem 0.9rem",borderRadius:12,
        marginBottom:"0.9rem",border:`2px solid ${pal.blue}45`,
        background:dark?`${pal.blue}0c`:`${pal.blue}06`}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
          letterSpacing:"0.12em",textTransform:"uppercase",color:pal.blueT,marginBottom:"0.5rem"}}>
          The claim
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.75rem,7.2vw,2.3rem)",fontWeight:700,
          color:pal.ink,lineHeight:1.25,letterSpacing:"-0.015em",marginBottom:"0.9rem"}}>
          All odd numbers are prime
        </div>
        {/* THE CLAIM WAS KILLED FOR THE READER, ON A TIMER. Four ticks
            animated in, then 9 dropped in red with its factorisation, and
            the line underneath announced that the claim was dead: the first
            act of the chapter on proof, and the reader watched it happen.
            The whole asymmetry this slide is about is something you have to
            try to feel: ticks pile up and change nothing, one cross ends it.
            So the odd numbers are a row of buttons, the reader tests them in
            whatever order they like, and the claim dies in their hand. */}
        <div style={{display:"flex",justifyContent:"center",alignItems:"flex-start",
          gap:"0.5rem",flexWrap:"wrap"}}>
          {[{n:3,ok:true},{n:5,ok:true},{n:7,ok:true},{n:9,ok:false,why:"3 × 3"},
            {n:11,ok:true},{n:13,ok:true},{n:15,ok:false,why:"3 × 5"},
          ].map(({n,ok,why})=>{
            const tried=oddTried.includes(n)
            return(
              <motion.button key={n} disabled={tried}
                onClick={()=>{if(!tried){setOddTried(l=>[...l,n]);playSound(ok?"wrong":"discover")}}}
                whileHover={tried?{}:{y:-2,scale:1.05}} whileTap={tried?{}:{scale:0.94}}
                initial={{opacity:0,scale:0.8}} animate={{opacity:1,scale:1}}
                aria-label={tried?`${n}: ${ok?"prime":"not prime, "+why}`:`Test ${n}`}
                style={{minWidth:64,padding:"0.5rem 0.35rem",borderRadius:12,
                  cursor:tried?"default":"pointer",
                  border:`2.5px solid ${!tried?pal.bdr:ok?pal.teal:pal.red}`,
                  background:!tried?(dark?"rgba(255,255,255,0.04)":"#fff")
                    :ok?(dark?`${pal.teal}16`:`${pal.teal}0b`):(dark?`${pal.red}22`:`${pal.red}12`),
                  boxShadow:tried&&!ok?`0 6px 20px ${pal.red}40`:"none"}}>
                {/* MEASURED AT 320: this frame gives a formula 178px, and the
          longest one in the app, "n(n−1)···(n−k+1)", is 203 at 1.7rem, so
          it ran out through a frame with overflow hidden. The size
          follows the width and is back at 1.7rem by 315, so nothing but
          the narrowest phone sees a smaller one. */}
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"clamp(1.15rem,5.4vw,1.7rem)",fontWeight:800,
                  color:TXT(!tried?pal.ink:ok?pal.teal:pal.red, dark),lineHeight:1.1}}>{n}</div>
                <div style={{fontSize:"1.12rem",fontWeight:800,
                  color:TXT(!tried?pal.ink2:ok?pal.teal:pal.red, dark)}}>
                  {tried?(ok?"✓":"✗"):"?"}
                </div>
                {tried&&why&&<div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",
                  fontWeight:800,color:pal.redT,marginTop:"0.15rem"}}>{why}</div>}
              </motion.button>
            )
          })}
        </div>
        {!oddDead&&<div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
          color:pal.ink,marginTop:"0.7rem",lineHeight:1.6}}>
          {oddTried.length===0
            ? "Test them. Tap an odd number and see whether it is prime."
            : `${oddTried.length} tested, all prime so far. Keep going, or decide the claim is safe.`}
        </div>}
        {oddDead&&<motion.div initial={{opacity:0,y:4}} animate={{opacity:1,y:0}}
          style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,
            color:pal.redT,marginTop:"0.8rem",lineHeight:1.5}}>
          {oddTried.length>1
            ? `${oddTried.length-1} confirmation${oddTried.length>2?"s":""}, then one that is not prime. The claim is dead, forever.`
            : "One number that is not prime, and the claim is dead, forever."}
        </motion.div>}
      </div>

      {oddDead&&<>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
        lineHeight:1.75,marginBottom:"1rem",padding:"0.75rem 1rem",borderRadius:12,
        background:dark?`${pal.blue}0e`:`${pal.blue}07`,borderLeft:`3px solid ${pal.blue}`}}>
        The first rule of mathematical thinking:
        <strong style={{color:pal.blueT}}> no number of confirming examples proves a universal
        claim.</strong> A single counterexample disproves one instantly. Check ten more odd
        primes if you like: it changes nothing either way.
      </div>

      {/* The asymmetry has one cause: which quantifier the claim carries.
          Naming it turns the asymmetry from a rule of etiquette into a
          consequence, and it tells the reader, for any claim they are handed,
          whether one example is worthless or whether one example is the
          entire proof. The 2x2 is standard predicate logic, and the
          quantifiers themselves are taught properly on the next slide. */}
      <div style={{borderRadius:12,overflow:"hidden",marginBottom:"1rem",
        border:`2px solid ${pal.gold}50`}}>
        <div style={{padding:"0.7rem 1rem",background:dark?`${pal.gold}14`:`${pal.gold}09`,
          borderBottom:`1.5px solid ${pal.gold}30`,fontFamily:"'DM Mono',monospace",
          fontSize:"1.12rem",fontWeight:800,letterSpacing:"0.06em",color:pal.goldT}}>
          Why the asymmetry exists at all
        </div>
        <div style={{padding:"1rem",background:dark?"rgba(0,0,0,0.15)":"#fff"}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:700,
            color:pal.ink,lineHeight:1.45,marginBottom:"0.85rem"}}>
            It is not about examples. It is about{" "}
            <span style={{color:pal.goldT}}>which word the claim starts with</span>.
          </div>
          <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(230px, 100%), 1fr))",gap:"0.55rem"}}>
            {[
              {q:"every",sym:"∀",col:pal.blue,
               head:"Every x has the property",
               prove:<>needs an <b style={{color:pal.blueT}}>argument</b> covering all x</>,
               kill:<>one example <b style={{color:pal.blueT}}>kills</b> it</>},
              {q:"some",sym:"∃",col:pal.teal,
               head:"Some x has the property",
               prove:<>one example <b style={{color:pal.tealT}}>proves</b> it outright</>,
               kill:<>needs an <b style={{color:pal.tealT}}>argument</b> to kill it</>},
            ].map(({q,sym,col,head,prove,kill})=>(
              <div key={q} style={{borderRadius:12,overflow:"hidden",
                border:`2px solid ${col}50`,background:dark?`${col}0e`:`${col}07`}}>
                <div style={{padding:"0.6rem 0.9rem",display:"flex",alignItems:"center",gap:"0.6rem",
                  background:dark?`${col}18`:`${col}0c`,borderBottom:`1px solid ${col}30`}}>
                  <span style={{fontFamily:"'DM Mono',monospace",fontSize:"2rem",fontWeight:800,
                    color:TXT(col, dark),lineHeight:1}}>{sym}</span>
                  <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,
                    color:pal.ink,lineHeight:1.35}}>{head}</span>
                </div>
                <div style={{padding:"0.7rem 0.9rem",display:"flex",flexDirection:"column",gap:"0.4rem"}}>
                  <div style={{display:"flex",gap:"0.5rem",alignItems:"flex-start"}}>
                    <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
                      color:TXT(col, dark),flexShrink:0,width:78,letterSpacing:"0.05em"}}>PROVE</span>
                    <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
                      lineHeight:1.55}}>{prove}</span>
                  </div>
                  <div style={{display:"flex",gap:"0.5rem",alignItems:"flex-start"}}>
                    <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
                      /* 56px held "PROVE" and cut "DISPROVE", which then ran
                         into the sentence beside it. The pair shares one
                         width so the two rows still line up. */
                      color:TXT(col, dark),flexShrink:0,width:78,letterSpacing:"0.05em"}}>DISPROVE</span>
                    <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
                      lineHeight:1.55}}>{kill}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
          <div style={{marginTop:"0.85rem",fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
            color:pal.ink,lineHeight:1.72}}>
            The two rows are mirror images, because <b style={{color:pal.goldT}}>disproving an
            “every” claim is proving a “some” claim</b>: the number you found is exactly the
            witness that some odd number is not prime. The example did not become worthless, it changed jobs.
          </div>
          <div style={{marginTop:"0.5rem",fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
            fontWeight:600,color:pal.ink,lineHeight:1.7}}>
            So before you decide whether to hunt for examples, read the first word of the claim.
            It tells you whether an example would be a proof or only a rumour.
          </div>
        </div>
      </div>
      </>}
    </motion.div>

    {/* Step 0: evidence vs proof */}
    <div style={{borderRadius:12,overflow:"hidden",marginBottom:"0.6rem",
      border:`2px solid ${pal.blue}${step>=1?"70":"40"}`}}>
      <div style={{padding:"0.75rem 1rem",
        background:dark?"linear-gradient(135deg,#0a0818,#12102a)":"linear-gradient(135deg,#f0eeff,#dcd8ff)",
        borderBottom:`1.5px solid ${pal.blue}28`,
        fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,color:pal.blueT}}>
        What a proof actually is
      </div>
      <div style={{padding:"0.9rem 1rem",background:dark?"#0e0c18":"#fafaff",
        display:"flex",flexDirection:"column",gap:"0.55rem"}}>
        {/* The module's own definition of its subject, so the definition is
            the hero and the three clauses that actually bite (nothing on
            faith, nothing on intuition, every step challengeable) are chips
            rather than an afterthought at the end of five uniform lines. The
            word `axiom` keeps the blue it wears everywhere else here. */}
        <div style={{textAlign:"center",padding:"0.3rem 0 0.2rem"}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
            letterSpacing:"0.12em",textTransform:"uppercase",color:pal.blueT,marginBottom:"0.5rem"}}>
            Definition
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",fontWeight:700,
            color:pal.ink,lineHeight:1.4,letterSpacing:"-0.01em"}}>
            A finite chain of statements where each one is{" "}
            <span style={{color:pal.blueT,fontWeight:800}}>forced</span> by the ones before it,
            starting from <span style={{color:pal.blueT,fontWeight:800}}>axioms</span>.
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:600,color:pal.ink,
            lineHeight:1.65,marginTop:"0.45rem"}}>
            Axioms are the statements a field agrees to accept without proof. Everything
            else has to be earned from them.
          </div>
        </div>
        <div style={{display:"flex",gap:"0.4rem",flexWrap:"wrap"}}>
          {[
            {icon:"🚫",t:<>Nothing is taken on <b style={{color:pal.blueT}}>faith</b></>},
            {icon:"🧊",t:<>Nothing rests on <b style={{color:pal.blueT}}>intuition</b></>},
            {icon:"⚖️",t:<>Every step can be <b style={{color:pal.blueT}}>challenged</b></>},
          ].map(({icon,t},i)=>(
            <motion.div key={i} initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
              transition={{delay:0.12+i*0.09,type:"spring",stiffness:280}}
              style={{flex:1,minWidth:150,display:"flex",alignItems:"center",gap:"0.5rem",
                padding:"0.55rem 0.8rem",borderRadius:999,
                border:`1.5px solid ${pal.blue}40`,background:dark?`${pal.blue}0e`:`${pal.blue}07`}}>
              <span style={{fontSize:"1.2rem",flexShrink:0}}>{icon}</span>
              <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
                lineHeight:1.45}}>{t}</span>
            </motion.div>
          ))}
        </div>
        {/* THE CARD CONTRADICTS ITSELF AND THE READER CAN SEE IT. Two lines
            up: axioms are accepted without proof. One line down: nothing is
            taken on faith. Anybody paying attention is now holding the
            objection, and leaving it there makes the three pills look like
            slogans. The resolution is the honest one and it is also the most
            useful sentence on the slide: a theorem never claims its
            conclusion is true, it claims the conclusion FOLLOWS. The reader
            has already lived through the consequence, in Euclidean Geometry,
            where swapping the fifth postulate built a different geometry
            that is just as valid. _TEACHING_STANDARD rule 13. */}
        <div style={{padding:"0.75rem 0.9rem",borderRadius:12,
          border:`1.5px dashed ${pal.blue}66`,
          background:dark?`${pal.blue}10`:`${pal.blue}06`,
          fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.72}}>
          Those two sit awkwardly together, and that is worth facing now rather than later:{" "}
          <b style={{color:pal.blueT}}>axioms are accepted without proof</b>, and the chip
          above says nothing is taken on faith. Both are right, because a proof never claims
          its conclusion is <i>true</i>. It claims the conclusion{" "}
          <b style={{color:pal.blueT}}>follows</b>.
          {/* THE SHAPE OF A THEOREM, DRAWN. The sentence said every theorem
              in mathematics reads "if these axioms, then this, and that
              conditional is what gets proved" — a conditional is two boxes
              and an arrow, and which part carries the proof is the whole
              point being made. Said as a line of prose it was the fourth
              clause of a long paragraph; here the arrow is the thing the
              eye lands on. */}
          <div style={{display:"flex",alignItems:"center",justifyContent:"center",
            flexWrap:"wrap",gap:"0.45rem",marginTop:"0.7rem",marginBottom:"0.35rem"}}>
            <span style={{padding:"0.45rem 0.8rem",borderRadius:10,
              border:`1.5px solid ${pal.blue}66`,background:dark?`${pal.blue}14`:`${pal.blue}0a`,
              fontFamily:"'DM Mono',monospace",fontSize:"1.08rem",fontWeight:700,
              color:pal.ink}}>if these axioms</span>
            <span aria-hidden="true" style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",
              fontWeight:800,color:pal.blueT}}>→</span>
            <span style={{padding:"0.45rem 0.8rem",borderRadius:10,
              border:`1.5px solid ${pal.blue}66`,background:dark?`${pal.blue}14`:`${pal.blue}0a`,
              fontFamily:"'DM Mono',monospace",fontSize:"1.08rem",fontWeight:700,
              color:pal.ink}}>then this</span>
          </div>
          <div style={{textAlign:"center",fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
            color:pal.ink2,lineHeight:1.6,marginBottom:"0.3rem"}}>
            Every theorem in mathematics is that sentence, and it is the arrow that gets
            proved beyond argument, never the box on the right.
          </div>
          <div style={{marginTop:"0.45rem"}}>
            So an axiom is not something anybody believes on faith, it is something somebody{" "}
            <b style={{color:pal.blueT}}>declares</b>, out loud, where you can see it and
            object to it. You have already watched that go the other way: in Euclidean
            Geometry, swapping the fifth postulate for a different one did not break anything.
            It built a second geometry, just as valid, and the universe turned out to run on
            that one.
          </div>
        </div>
        {/* AN EIGHT-CELL EVIDENCE-VERSUS-PROOF TABLE STOOD HERE. Six
            confirmations and one counterexample had already made the point
            at the top of this slide, the forall/exists rows had explained
            why it holds, and the three pills above say it a third time. A
            fourth telling in list form taught nobody anything. */}
        {/* STAYS, MARKED SPENT. This used to be {step===0&&…}, so the control
            vanished the instant it was pressed and a reader coming back up
            the page found a silent gap where the way on had been. */}
        {step>0 ? (
          <div style={{width:"100%",padding:"0.7rem",borderRadius:12,boxSizing:"border-box",
            border:`2px solid ${pal.blue}`,background:dark?`${pal.blue}18`:`${pal.blue}0c`,
            color:TXT(pal.blue, dark),fontFamily:"'Fraunces',serif",textAlign:"center",
            fontSize:"1.03rem",fontWeight:700}}>✓ Show me what a proof looks like</div>
        ) : (
          <motion.button whileHover={{scale:1.02,y:-1}} whileTap={{scale:0.97}}
            onClick={()=>setStep(1)}
            style={{width:"100%",padding:"0.75rem",borderRadius:12,border:"none",cursor:"pointer",
              background:pal.blueF,color:"#fff",fontFamily:"'Fraunces',serif",
              fontSize:"1.12rem",fontWeight:700,boxShadow:`0 4px 14px ${pal.blue}44`}}>
            Show me what a proof looks like →
          </motion.button>
        )}
      </div>
    </div>

    {/* Step 1: first real proof, even + even = even */}
    {step>=1&&<motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}>
    <div style={{borderRadius:12,overflow:"hidden",marginBottom:"0.6rem",
      border:`2px solid ${pal.teal}${step>=2?"70":"40"}`}}>
      <div style={{padding:"0.75rem 1rem",
        background:dark?`${pal.teal}12`:`${pal.teal}08`,
        borderBottom:`1.5px solid ${pal.teal}28`,
        fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,color:pal.tealT}}>
        Your first proof, built step by step
      </div>
      <div style={{padding:"0.9rem 1rem",background:dark?"rgba(0,0,0,0.12)":"#fff",
        display:"flex",flexDirection:"column",gap:"0.45rem"}}>
        {/* The claim is the object this block is about, so it is the hero;
            the doubt it has to answer is one line; and the stage direction is
            a pill on the control itself. */}
        <div style={{textAlign:"center",marginBottom:"0.4rem"}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
            letterSpacing:"0.12em",textTransform:"uppercase",color:pal.tealT,marginBottom:"0.4rem"}}>
            Claim
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.75rem,7.2vw,2.3rem)",fontWeight:700,
            color:pal.ink,lineHeight:1.25,letterSpacing:"-0.015em"}}>
            even + even = <span style={{color:pal.tealT,fontWeight:800}}>even</span>
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:600,
            color:pal.ink,lineHeight:1.6,marginTop:"0.5rem",textAlign:"left"}}>
            You have seen it a thousand times. But how do you know it holds for
            <em> every</em> pair, including two numbers with billions of digits?
          </div>
          <div style={{display:"inline-flex",alignItems:"center",gap:"0.5rem",marginTop:"0.7rem",
            fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
            letterSpacing:"0.08em",textTransform:"uppercase",color:pal.tealT,
            background:dark?`${pal.teal}22`:`${pal.teal}12`,border:`1.5px solid ${pal.teal}`,
            borderRadius:20,padding:"0.42rem 1rem"}}>
            <motion.span animate={{x:[0,4,0]}} transition={{duration:1.5,repeat:Infinity,ease:"easeInOut"}}
              style={{display:"inline-block"}}>▸</motion.span>
            Pick each move
          </div>
        </div>
        {/* The slide has just shown that four confirmations lose to one 9;
            the hand-over says so and points the reader at the one thing
            examples cannot do. */}
        <DecisionProof dark={dark} pal={pal} steps={evenSumSteps} accent={pal.teal}
          flavour="build" topic="Your first proof"
          correctMsgRef={sharedCorrectRef} wrongMsgRef={sharedWrongRef}
          onAllDone={<>
            {/* A closing paragraph used to sit here: "Notice what just
                happened. We did not check any specific pair..." It said what
                the two cards above it had already said, and said it less
                well. Define had just told the reader that m "is not some
                number, it is any of them, so those two expressions have
                already caught every even pair there will ever be", and
                Conclude finished with "every even pair there is, and you
                never checked a single one of them". Following that with the
                power of algebra as a proof tool is a lecture after the
                punchline. */}
            {step===1&&<motion.button whileHover={{scale:1.02,y:-1}} whileTap={{scale:0.97}}
              onClick={()=>setStep(2)}
              style={{width:"100%",padding:"0.75rem",borderRadius:12,border:"none",cursor:"pointer",
                background:pal.tealF,color:"#fff",fontFamily:"'Fraunces',serif",
                fontSize:"1.12rem",fontWeight:700,marginTop:"0.3rem"}}>
              {/* A button label has to say what pressing it DOES. A step
              button that asks a question leaves the reader to infer that the
              answer is behind it. */}
          See a proof break down →
            </motion.button>}
          </>}/>
      </div>
    </div>
    </motion.div>}

    {/* Step 2: a broken proof, interactive reveal plus challenge */}
    {step>=2&&<motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}>
    {/* `trap` is literal here: the exhibit is rigged, and saying so up front
        turns reading six steps into hunting through them. */}
    <BrokenProof dark={dark} onDone={()=>setStep(3)}
      flavour="trap" topic="The illegal step"
      coachTip="Five of the six lines are ordinary school algebra. The illegal one is ordinary too, which is why it has to be checked against what step 1 said rather than against how it looks."
      correctMsgRef={sharedCorrectRef} wrongMsgRef={sharedWrongRef}/>
    </motion.div>}

    {/* The closing question of the slide, so the flavour is `last`: the
        broken proof directly above is itself a trap, and two challenges in a
        row must not wear the same badge. `q` has to be passed or the prompt
        card renders an empty AskBlock and the reader is handed three options
        with nothing asked of them. The tip names the kind of decision rather
        than naming an option and pronouncing it unfinished, which is the
        explanation's job and would leave only two options standing. */}
    {step>=3&&<MCQ dark={dark} correctMsgRef={sharedCorrectRef} wrongMsgRef={sharedWrongRef}
      topic="Evidence vs proof"
      flavour="last"
      coachTip="All three are true. Two of them lean on something you would still have to prove; only one finishes itself as you read it."
      q="Which of these three is a proof that every multiple of 6 is even?"
      options={[
        'Let n be any integer. Then 6n = 2·(3n). Since 3n is an integer, 6n is divisible by 2, so it is even. This covers every multiple of 6.',
        'I checked: 6, 12, 18, 24, 30, 36, 42, 48, 54, 60. All even. The pattern is clear.',
        'Multiples of 6 end in 2, 4, 6, 8, or 0, and numbers ending in those digits are always even.',
      ]}
      wrongNotes={[
        null,
        "Ten cases out of infinitely many. However many more you add, the next multiple of 6 is still untested, and a proof has to cover all of them at once.",
        "The conclusion is right and the first claim is the unproved one: why DO multiples of 6 end in exactly those digits? That is the part carrying the weight, and it was assumed.",
      ]}
      correct={0}
      explanation={<>
        <ExFormula dark={dark} accent={pal.gold} formula="6n = 2·(3n)"
          caption={<>3n is an integer, so the whole thing is 2 times an integer, which is the
            definition of even. One line, and it has already covered every multiple of 6.</>}/>
        <ExFacts dark={dark} accent={pal.gold} items={[
          { term:"Ten numbers", read:"check ten of infinitely many cases. The claim starts with EVERY, and an every-claim is a promise about cases nobody can finish listing, which is why one letter closes it and a thousand numbers cannot." },
          { term:"Last digits", read:"are correct but unfinished, because why multiples of 6 end in 2, 4, 6, 8, 0 is as much work as the original question." },
        ]}/>
      </>}
      takeaway={<>A letter standing for “any one of them” is what turns a check into a proof, because the argument never touches a specific value and so cannot run out of them.</>}
      hint="One of these checks ten numbers and stops. One quotes a fact about last digits that nobody here has proved. One argues about a multiple of 6 it never has to name. Ask which of the three leaves nothing owing."
      onAnswer={v=>{if(v){pi.clearWrong();setAns(true)}else{pi.bumpWrong("Ask what the claim promises: it says EVERY multiple of 6. So the argument has to hold for a multiple of 6 you have never seen. Write one down without choosing it, 6n, and see what you can say about it.")}}}
    />}

    {step>=3&&ans&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(68,51,204,0.1)":"rgba(68,51,204,0.11)",
        border:`1.5px solid ${pal.blue}`,fontFamily:"'Fraunces',serif",
        fontSize:"1.3rem",color:pal.ink,lineHeight:1.72}}>
        {/* The load-bearing fragment of the closing recap carries the
            slide's accent and real weight, so a reader skimming gets the
            point from the highlights alone. */}
        A proof is a chain where each link is <strong style={{color:pal.blueT}}>forced</strong> by
        the last. No examples, no intuition, no authority, just logic.{" "}
        <span style={{fontWeight:700}}>One broken link destroys the whole chain.</span>{" "}
        One valid chain proves the claim for <strong style={{color:pal.blueT}}>every case that
        will ever exist</strong>.
      </div>
      <Badge dark={dark} label="proof · axiom · counterexample · logical necessity · universal claim"/>
      <SlideVerdict dark={dark}/>
      <Next dark={dark} onClick={next} label="The language built for it →"/>
    </motion.div>}
  </>
}
// The drawn referent for the quantifier-order question on the language
// slide. "Each x gets its own y" and "one y serves every x" are the same six
// words rearranged, which is why reading them does not stick; three arrows
// fanning out beside three arrows converging does. No SVG ids, so nothing
// here can be stolen by another slide that stays mounted.
function QuantPic({kind,dark,pal}){
  const ys=[16,48,80]
  const own=[pal.teal,pal.blue,pal.gold]
  return(
    // The comment above says exactly what this picture is for: the two
    // quantifier orders are the same six words rearranged, and the arrows
    // are what makes them two different things. A reader who gets only the
    // words gets the problem and not the fix, so each picture says which
    // way the arrows go and how many targets they arrive at.
    <svg role="img" aria-label={kind==="one"
        ? "Three circles down the left, and three lines running from them to the right. All three arrive at the same single large circle: one target serving every one of them."
        : "Three circles down the left, and three lines running straight across to the right. Each one arrives at its own separate circle, in its own colour: three targets, one for each."}
      viewBox="0 0 132 96" width="100%" height="84" style={{display:"block"}}>
      {ys.map((y,i)=>(
        <motion.line key={`l${i}`} x1={22} y1={y} x2={106} y2={kind==="one"?48:y}
          stroke={kind==="one"?pal.pur:own[i]} strokeWidth={2.6} strokeLinecap="round"
          initial={{pathLength:0,opacity:0}} animate={{pathLength:1,opacity:0.85}}
          transition={{duration:0.5,delay:0.15+i*0.13,ease:"easeOut"}}/>
      ))}
      {ys.map((y,i)=>(
        <circle key={`x${i}`} cx={16} cy={y} r={7}
          fill={dark?"#2a2a33":"#ffffff"} stroke={pal.ink2} strokeWidth={2.4}/>
      ))}
      {kind==="one"
        ? <motion.circle cx={112} cy={48} r={11} fill={pal.pur} stroke={pal.pur} strokeWidth={2.4}
            initial={{scale:0,opacity:0}} animate={{scale:1,opacity:1}}
            transition={{type:"spring",stiffness:340,damping:16,delay:0.55}}
            style={{transformOrigin:"112px 48px"}}/>
        : ys.map((y,i)=>(
            <motion.circle key={`y${i}`} cx={112} cy={y} r={7.5} fill={own[i]} stroke={own[i]} strokeWidth={2.4}
              initial={{scale:0,opacity:0}} animate={{scale:1,opacity:1}}
              transition={{type:"spring",stiffness:340,damping:16,delay:0.4+i*0.13}}
              style={{transformOrigin:`112px ${y}px`}}/>
          ))}
    </svg>
  )
}

// Slide 2: the language of proof
function PR_S2({next,dark}){
  const pal=P(dark)
  const[ans,setAns]=useState(null)
  const[orderPick,setOrderPick]=useState(null)
  // The negation rules and the contrapositive are both RULES WITH A SHAPE,
  // and a shape is something a reader can be asked to fill in before it is
  // shown to them. They are one gate here: fill the two negation cells,
  // answer a second and separate question about the arrow, then commit, and
  // only then do the readings, the examples and the chain open as the
  // verdict. No prose above the tables states either rule, because that
  // gives the answer away.
  const[negPick,setNegPick]=useState([null,null])   // per row: "∃" | "∀"
  const[cpPick,setCpPick]=useState(null)            // the equivalent rewrite
  const[negDone,setNegDone]=useState(false)         // the commit
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",9000)},[])

  // A card carries the one line that says what the symbol MEANS, the worked
  // example, and, only where there is something a definition cannot tell
  // you, a single clause on what the symbol costs or buys inside a proof. A
  // `why` that restates the `meaning` in other words is not kept.
  // EIGHT CARDS IN ONE COLUMN IS A GLOSSARY, AND IT MEASURED 3511px, the
  // tallest unbroken stretch in this chapter. The symbols are not eight
  // unrelated marks, though: they do three different jobs, and grouping them
  // by the job says something a flat list cannot, which is what each one is
  // FOR. Three short headers break the run and carry the reason.
  // ¬P also moves. It used to sit between ⟺ and ∴, among the arrows,
  // when what it actually does is build a condition out of another one,
  // which is what ∧ and ∨ do.
  const symbolGroups=[
    {group:"how much is being claimed",
     why:"Every theorem opens by saying how far it reaches. These two settle that, and nothing else on the line can.",
     items:[
      {sym:"∀x",read:"for all x",
       meaning:"Every object in the set satisfies this. No exceptions allowed.",
       ex:'∀n ∈ ℤ: n² ≥ 0   (every integer, squared, is non-negative)',
       use:"The most common opener of a theorem."},
      {sym:"∃x",read:"there exists an x",
       meaning:"At least one object satisfies it, and you never have to say which.",
       ex:'∃x ∈ ℝ: x² = 2   (namely √2)'},
     ]},
    {group:"how conditions are built",
     why:"The hypothesis of a theorem is rarely one condition. These three join them together, and deny them.",
     items:[
      {sym:"∧",read:"and",
       meaning:"Both conditions hold at once.",
       ex:'x > 0 ∧ x < 1   (x strictly between 0 and 1, both bounds binding)'},
      {sym:"∨",read:"or",
       meaning:"At least one holds, possibly both. Mathematical or is inclusive.",
       ex:'n is even ∨ n is odd   (every integer satisfies at least one)'},
      {sym:"¬P",read:"not P",
       meaning:"P is false.",
       ex:'¬(n is prime)   (for n ≥ 2: n is composite)'},
     ]},
    {group:"what follows from what",
     why:"A proof is a chain. These three say which way each link points, and where the chain is allowed to stop.",
     items:[
      {sym:"P ⟹ Q",read:"P implies Q",
       meaning:"Whenever P is true, Q must be too. P is the hypothesis, Q the conclusion.",
       ex:'x divisible by 4 ⟹ x even   (a factor of 4 forces a factor of 2)',
       use:"The backbone of every proof: you are given P and have to earn Q."},
      {sym:"P ⟺ Q",read:"P if and only if Q",
       meaning:"Each one forces the other, in both directions.",
       ex:'n even ⟺ n² even   (either fact hands you the other)',
       use:"Costs two proofs, one per direction. Never assume the second is free."},
      {sym:"∴",read:"therefore",
       meaning:"What follows is forced by what came before.",
       ex:'a = 2m, b = 2n  ∴  a+b = 2(m+n), which is even',
       use:"Marks the moment the proof lands. Nothing new may enter after it."},
     ]},
  ]

  // The two negation equivalences, each with its cell left open. `ans` is
  // the quantifier the negation leaves behind; the reader supplies it.
  const negRows=[
    {from:"¬(∀x: P(x))",cell:"∃",col:pal.blue,
     read:"To deny that every x works, you only have to produce one x that fails.",
     eg:<>“all odd numbers are prime” is denied by the single number <b style={{color:pal.blueT}}>9</b>.</>},
    {from:"¬(∃x: P(x))",cell:"∀",col:pal.teal,
     read:"To deny that some x works, you have to rule out every single x.",
     eg:<>“<b style={{color:pal.tealT}}>no</b> fraction squares to 2” has to rule out every fraction at once, which is why its proof argues about an unnamed a/b and never about a particular one.</>},
  ]
  // The contrapositive question. Index 1 is the only rewrite that is the same
  // claim; the converse and the inverse are each a different statement. The
  // inverse is on the board because reaching for it instead of the
  // contrapositive is the exact slip this question exists to catch.
  const cpRows=[
    {t:"If n is even, then n is divisible by 4.",sym:"Q ⟹ P",tag:"Converse",col:pal.red,ok:false,
     verdict:"A different claim, and a false one: n = 6 is even and not divisible by 4."},
    {t:"If n is not even, then n is not divisible by 4.",sym:"¬Q ⟹ ¬P",tag:"Contrapositive",col:pal.teal,ok:true,
     verdict:"The same statement wearing different clothes. Prove either one and you have proved both."},
    {t:"If n is not divisible by 4, then n is not even.",sym:"¬P ⟹ ¬Q",tag:"Inverse",col:pal.red,ok:false,
     verdict:"The converse in disguise, and false for the same n = 6. Negating both sides is not the flip."},
  ]
  const negReady=negPick[0]!==null&&negPick[1]!==null&&cpPick!==null
  const negAllRight=negPick[0]==="∃"&&negPick[1]==="∀"&&cpPick===1


  // Pi watched this question in silence before. A miss now brings a real
  // hand on the first attempt, because a second blind guess teaches nothing.
  const pi = useCoachCompanion({ dark, wrongThreshold: 1 })

  return<>
    <CoachTakeover {...pi.takeoverProps}/>
    <SlideIntro dark={dark} beats={[
      {mood:"thinking",eyebrow:"Coach Pi",
       // No promise about later slides: the line names the thing this slide
       // is about to show instead.
       text:"Ordinary words hide questions nobody answered. These eight symbols cannot."},
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}}>
      <div className="kaus-eyebrow" style={{display:"flex",alignItems:"center",gap:"0.55rem",marginBottom:"1.3rem"}}>
        <div style={{width:"20px",height:"3px",borderRadius:"2px",background:pal.blue,flexShrink:0}}/>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,
          color:pal.blueT,textTransform:"uppercase",letterSpacing:"0.15em"}}>
          The language of proof
        </div>
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.75rem,7.2vw,2.3rem)",fontWeight:800,
        color:pal.ink,lineHeight:1.2,letterSpacing:"-0.02em",marginBottom:"1rem"}}>
        {/* The slide puts the same claim side by side in two languages, one
            vague and one exact. "Built for one purpose: precision" is a
            textbook sentence about that; this one is the thing itself. */}
        The same claim, written twice.<br/>
        <span style={{color:pal.blueT}}>Only one of them can be argued with.</span>
      </div>

      {/* The two languages sit side by side so the reader can compare them
          directly: the same kind of claim, once vague and once exact, with
          what goes wrong written under each. The evidence ("how large?",
          "how many is most?") is the point, so it is not buried
          mid-sentence. */}
      {/* THE THREAD: one quiet line saying where the reader has just come from.
          Every chapter wears the same shape for it, so it reads as a hand-off
          rather than as the first sentence of the lesson. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.24rem,4vw,1.34rem)",
        fontWeight:500,color:pal.ink,lineHeight:1.6,
        marginTop:"0.75rem",marginBottom:"1rem",
        padding:"0.85rem 1rem",borderRadius:14,
        borderLeft:`5px solid ${pal.sand}`,
        background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>
        You brought down a claim with a single number. That worked only because the claim said exactly what it meant, and <b style={{color:pal.sandT,fontWeight:800}}>ordinary language almost never does</b>.
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,
        color:pal.ink,lineHeight:1.5,marginBottom:"0.8rem"}}>
        A proof cannot survive a word that means two things.
      </div>
      <div style={{display:"flex",gap:"0.5rem",flexWrap:"wrap",marginBottom:"0.9rem"}}>
        {[
          {tag:"Ordinary words",col:pal.red,ok:false,
           lines:[["Some numbers are large.","how large?"],["Most primes are odd.","how many is most?"]],
           foot:'“some”, “most”, “usually”, “often”: each one hides a question nobody answered.'},
          {tag:"Mathematical language",col:pal.teal,ok:true,
           lines:[["∀n ∈ ℤ: n² ≥ 0","every integer, no exception"],["∃x ∈ ℝ: x² = 2","at least one such x"]],
           foot:"Each symbol carries exactly one meaning, and there are surprisingly few of them."},
        ].map(({tag,col,ok,lines,foot})=>(
          <div key={tag} style={{flex:1,minWidth:230,borderRadius:12,overflow:"hidden",
            border:`2px solid ${col}45`}}>
            <div style={{padding:"0.45rem 0.9rem",background:dark?`${col}16`:`${col}0a`,
              borderBottom:`1px solid ${col}28`,fontFamily:"'DM Mono',monospace",
              fontSize:"1.12rem",fontWeight:800,letterSpacing:"0.05em",color:TXT(col, dark)}}>
              {ok?"✓ ":"✗ "}{tag}
            </div>
            <div style={{padding:"0.7rem 0.9rem",background:dark?"rgba(0,0,0,0.15)":"#fff",
              display:"flex",flexDirection:"column",gap:"0.55rem"}}>
              {lines.map(([claim,verdict],i)=>(
                <div key={i}>
                  <div style={{fontFamily:ok?"'DM Mono',monospace":"'Fraunces',serif",
                    fontSize:ok?"1.2rem":"1.18rem",fontWeight:ok?700:600,
                    color:pal.ink,lineHeight:1.45,fontStyle:ok?"normal":"italic"}}>{claim}</div>
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
                    color:TXT(col, dark),fontWeight:700,marginTop:"0.12rem"}}>→ {verdict}</div>
                </div>
              ))}
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink2,
                lineHeight:1.6,borderTop:`1px solid ${pal.bdr}`,paddingTop:"0.5rem"}}>{foot}</div>
            </div>
          </div>
        ))}
      </div>
      {/* No paragraph here asserting that symbols are precise and precision
          matters: the two cards directly above demonstrate it, and
          demonstrated beats asserted. */}
      <div style={{height:"0.5rem"}}/>
    </motion.div>

    {/* THE SLIDE WAS A GLOSSARY WITH A QUESTION BEHIND IT. Eight symbol
        cards, a composed example and a press stood between the reader and
        the only thing here worth thinking about: which way round ∀ and ∃
        are written. Four hundred and seventy words of lookup table, read
        front to back, before anything could be decided. A glossary is a
        thing you consult while working, not a chapter you read, so the
        question comes first and the alphabet opens under it, once the
        reader has a reason to want it. ∀ and ∃ are the only two marks the
        question needs, and the two cards above have just read both out. */}
    {/* Step 1: translation exercise */}
    <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}>
    <div style={{borderRadius:12,overflow:"hidden",marginBottom:"0.6rem",
      border:`2px solid ${pal.gold}50`}}>
      <div style={{padding:"0.75rem 1rem",
        background:dark?`${pal.gold}12`:`${pal.gold}08`,
        borderBottom:`1.5px solid ${pal.gold}30`,
        fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,color:pal.goldT}}>
        Reading claims precisely
      </div>
      <div style={{padding:"0.9rem 1rem",background:dark?"rgba(0,0,0,0.12)":"#fff",
        display:"flex",flexDirection:"column",gap:"0.5rem"}}>
        {/* The difference between the two orders is shown as two coloured
            cards rather than claimed in a paragraph, which would ask the
            reader to hold both English sentences in their head at once. */}
        {/* The whole point of the quantifier swap is that the two orders look
            identical until the reader is made to separate them, so separating
            them first in two labelled cards gives it away. It asks first, and
            only then opens both readings with a picture of the difference:
            three arrows fanning out, three arrows converging. The same two
            readings and glosses are in the reveal. */}
        <div style={{borderRadius:12,overflow:"hidden",marginBottom:"0.45rem",
          border:`2px solid ${pal.pur}50`,background:dark?`${pal.pur}0b`:`${pal.pur}06`}}>
          <div style={{padding:"0.85rem 1rem"}}>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
              lineHeight:1.65}}>
              Both lines use the same pieces, ∀ and ∃ over a friendship between x and y.
              They differ only in which quantifier is written first.
            </div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,
              color:pal.ink,lineHeight:1.55,marginTop:"0.35rem"}}>
              Only one of them claims{" "}
              <span style={{color:pal.purT}}>a single person is everybody’s best friend</span>.
              Which one?
            </div>
          </div>
          <div style={{display:"flex",gap:"0.5rem",flexWrap:"wrap",padding:"0 1rem 0.9rem"}}>
            {[
              {sym:"∀x, ∃y",kind:"each",col:pal.teal,
               says:"For every person, there exists a best friend.",
               gloss:"Each x picks its own y, and y is allowed to depend on x."},
              {sym:"∃y, ∀x",kind:"one",col:pal.pur,
               says:"There exists one person who is everyone’s best friend.",
               gloss:"One y is fixed before x is even mentioned, so it must serve all of them."},
            ].map(({sym,kind,col,says,gloss},i)=>{
              const picked=orderPick===i, right=i===1
              const decided=orderPick!==null
              return(
                <motion.button key={sym} disabled={decided}
                  onClick={()=>{if(orderPick===null){setOrderPick(i);playSound(i===1?"correct":"wrong")}}}
                  animate={picked&&!right?{x:[0,-7,7,-5,5,0]}:{x:0}}
                  transition={{x:{duration:0.42}}}
                  whileHover={decided?{}:{y:-3,boxShadow:`0 8px 22px ${col}3d`}}
                  whileTap={decided?{}:{scale:0.98}}
                  style={{flex:1,minWidth:210,textAlign:"left",cursor:decided?"default":"pointer",
                    borderRadius:12,padding:"0.75rem 0.9rem",
                    border:`2px solid ${decided?(right?col:pal.bdr):col+"55"}`,
                    opacity:decided&&!right&&!picked?0.6:1,
                    background:decided
                      ?(right?(dark?`${col}18`:`${col}0d`):(dark?"rgba(0,0,0,0.2)":"#fff"))
                      :(dark?`${col}0e`:`${col}07`)}}>
                  <div style={{display:"flex",alignItems:"center",gap:"0.5rem"}}>
                    <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.7rem",fontWeight:800,
                      color:TXT(decided?(right?col:pal.ink2):col, dark),lineHeight:1.15}}>{sym}</span>
                    {decided&&<span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",
                      fontWeight:800,letterSpacing:"0.06em",textTransform:"uppercase",
                      color:TXT(right?col:pal.ink2, dark)}}>
                      {right?"this one":"not this one"}
                    </span>}
                  </div>
                  {decided&&<motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
                    transition={{delay:0.12+i*0.08}}>
                    <div style={{margin:"0.55rem 0 0.35rem"}}>
                      <QuantPic kind={kind} dark={dark} pal={pal}/>
                    </div>
                    <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
                      lineHeight:1.55,fontStyle:"italic"}}>{says}</div>
                    <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:600,
                      color:TXT(col, dark),marginTop:"0.2rem",lineHeight:1.55}}>{gloss}</div>
                  </motion.div>}
                </motion.button>
              )
            })}
          </div>
        </div>
        {orderPick!==null&&<motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
          transition={{delay:0.3}}
          style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
            lineHeight:1.7,marginBottom:"0.2rem",padding:"0.7rem 0.95rem",borderRadius:12,
            background:dark?`${pal.gold}0e`:`${pal.gold}08`,borderLeft:`4px solid ${pal.gold}`}}>
          <ExBeats dark={dark} accent={pal.gold} beats={[
            {k:"Whatever is written first is fixed first", read:<>Put ∃y first and that y is
              chosen before x exists, so it has to work for all of them.</>},
            {k:"So the order is not word order", read:<>
              <b style={{color:pal.goldT}}>It is dependency</b>, and that is the difference
              between a claim everybody believes and a claim that is almost certainly
              false.</>},
          ]}/>
        </motion.div>}
        {/* NO PRESS HERE. Simone: "fai cliccare dei tasti come continue per
            poi far ricomparire una nuova cosa sulla stessa slide ... a
            questo punto allora li fai apparire direttamente sotto dopo aver
            finito". Answering the question IS finishing, so the alphabet
            below arrives on its own. */}
      </div>
    </div>
    </motion.div>
    {/* The core symbols, now the second thing on the slide rather than the
        first: the reader arrives here having already been caught, or not
        caught, by a quantifier order, which is what makes a lookup table
        worth reading. */}
    {orderPick!==null&&<motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}>
    <div style={{borderRadius:12,overflow:"hidden",marginBottom:"0.6rem",
      border:`2px solid ${pal.blue}${negPick[0]!==null?"70":"40"}`}}>
      <div style={{padding:"0.75rem 1rem",
        background:dark?"linear-gradient(135deg,#0a0818,#12102a)":"linear-gradient(135deg,#f0eeff,#dcd8ff)",
        borderBottom:`1.5px solid ${pal.blue}28`,
        fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,color:pal.blueT}}>
        The symbols every proof is written with
      </div>
      <div style={{padding:"0.9rem 1rem",background:dark?"#0e0c18":"#fafaff",
        display:"flex",flexDirection:"column",gap:"0.45rem"}}>
        {/* THE CARDS BELOW EXPLAIN EIGHT SYMBOLS AND USE THREE MORE IN
            THEIR OWN EXAMPLES. “∀n ∈ ℤ: n² ≥ 0” is glossed as a whole
            sentence, so the reader can read the line and still not know
            which mark carried which word, and could not write one of their
            own. The three marks the examples borrow are named first. */}
        <div style={{borderRadius:12,padding:"0.6rem 0.85rem",
          border:`1.5px dashed ${pal.blue}55`,
          background:dark?"rgba(255,255,255,0.03)":"rgba(0,0,0,0.025)",
          fontSize:"1.2rem",color:pal.ink,lineHeight:1.65}}>
          <div style={{marginBottom:"0.55rem"}}>
            Three marks turn up in the examples below before they get cards of their own.
          </div>
          {/* A GLOSSARY OF SYMBOLS IS THE ONE THING THAT MUST NEVER BE A
              PARAGRAPH. The reader is here to find out what a mark means,
              which is a lookup, and a lookup inside running prose is the
              slowest shape there is. Each mark now stands at the head of its
              own line at a size you can tell ℤ from ℝ at. */}
          {[["∈","reads “is in”, and says which collection the letter is drawn from."],
            ["ℤ","the whole numbers, negatives included."],
            ["ℝ","every number on the line, fractions and √2 and π with them."]].map(([sym,read])=>(
            <div key={sym} style={{display:"flex",gap:"0.75rem",alignItems:"baseline",
              marginBottom:"0.4rem"}}>
              <b style={{fontFamily:"'DM Mono',monospace",fontSize:"1.5rem",fontWeight:800,
                color:pal.blueT,lineHeight:1.1,minWidth:"1.6rem",flexShrink:0,
                textAlign:"center"}}>{sym}</b>
              <span style={{minWidth:0}}>{read}</span>
            </div>
          ))}
          <div style={{marginTop:"0.55rem",paddingTop:"0.55rem",
            borderTop:`1px dashed ${pal.blue}3a`}}>
            The colon reads “it holds that”, so{" "}
            <b style={{fontFamily:"'DM Mono',monospace",color:pal.blueT}}>∀n ∈ ℤ: n² ≥ 0</b>{" "}
            is read straight across as a sentence.
          </div>
        </div>
        {symbolGroups.map(({group,why,items})=>(
          <div key={group} style={{display:"flex",flexDirection:"column",gap:"0.45rem"}}>
            <div style={{marginTop:"0.35rem"}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
                letterSpacing:"0.12em",textTransform:"uppercase",color:pal.blueT,
                marginBottom:"0.15rem"}}>{group}</div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink2,
                lineHeight:1.6}}>{why}</div>
            </div>
            {items.map(({sym,read,meaning,ex,use})=>(
          <motion.div key={sym} whileHover={{y:-2,boxShadow:`0 6px 18px ${pal.blue}22`}} style={{borderRadius:12,overflow:"hidden",
            border:`1.5px solid ${pal.blue}30`,transition:"box-shadow 0.2s"}}>
            <div style={{display:"flex",alignItems:"center",gap:"0.85rem",
              padding:"0.55rem 0.9rem",
              background:dark?`${pal.blue}10`:`${pal.blue}07`,
              borderBottom:`1px solid ${pal.blue}20`}}>
              {/* The symbol IS the object of this card, so it leads at hero
                  size instead of matching the sentence beside it. */}
              <div style={{fontFamily:"'DM Mono',monospace",fontWeight:800,
                color:pal.blueT,flexShrink:0,whiteSpace:"nowrap",lineHeight:1.1,
                fontSize:sym.length>3?"1.7rem":"2.3rem"}}>{sym}</div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:600,
                color:pal.ink,fontStyle:"italic"}}>{read}</div>
            </div>
            <div style={{padding:"0.75rem 0.9rem",background:dark?"rgba(0,0,0,0.12)":"#fff",
              display:"flex",flexDirection:"column",gap:"0.4rem"}}>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
                color:pal.ink,lineHeight:1.65}}>{meaning}</div>
              {/* The worked example is how a reader checks they have actually
                  understood the symbol, not a footnote. */}
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",
                color:pal.blueT,lineHeight:1.6}}>{ex}</div>
              {use&&<div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
                color:pal.ink2,lineHeight:1.62,paddingLeft:"0.6rem",
                borderLeft:`3px solid ${pal.blue}55`}}>{use}</div>}
            </div>
          </motion.div>
            ))}
          </div>
        ))}
        {/* The one translation card kept, because it is the only place where
            ∀, ∧ and ⟹ appear composed into one claim. It sits here, where
            the symbols it composes are still on screen. */}
        <div style={{marginTop:"0.35rem",borderRadius:12,overflow:"hidden",
          border:`1.5px solid ${pal.blue}38`}}>
          <div style={{padding:"0.5rem 0.85rem",background:dark?"rgba(255,255,255,0.03)":"rgba(0,0,0,0.025)",
            borderBottom:`1px solid ${pal.blue}22`,fontFamily:"'Fraunces',serif",
            fontSize:"1.3rem",color:pal.ink,fontStyle:"italic",lineHeight:1.55}}>
            Every prime greater than 2 is odd.
          </div>
          <div style={{padding:"0.6rem 0.85rem",background:dark?"rgba(0,0,0,0.12)":"#fff"}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.4rem",fontWeight:800,
              color:pal.blueT,marginBottom:"0.3rem",lineHeight:1.3}}>
              ∀p: (p is prime ∧ p &gt; 2) ⟹ p is odd
            </div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
              fontWeight:600,color:pal.ink,lineHeight:1.6}}>
              Three of them in one line: ∀ sets the range, ∧ builds the hypothesis out of two
              conditions, ⟹ carries it to the conclusion. This is what the symbols are for.
            </div>
          </div>
        </div>
        {/* STAYS, MARKED SPENT. This used to be {step===0&&…}, so the control
            vanished the instant it was pressed and a reader coming back up
            the page found a silent gap where the way on had been. */}
      </div>
    </div>
    </motion.div>}

    {/* Both of these are rules with a SHAPE, and the shape is the only part
        worth discovering: the quantifier survives, P gets the negation, and
        the only open question is which quantifier comes out. So the
        equivalences arrive with that one cell blank and the reader fills it,
        the arrow question is asked separately because it is a different move
        on a different object, and the commit turns both into a verdict. No
        heading above them states the rule. This matters beyond the slide: the
        contradiction slide asks the reader to assume √2 IS rational, and this
        slide's closing work asks them to turn "there is no largest prime"
        into "suppose there are finitely many". Neither is answerable without
        exactly this rule. */}
    {orderPick!==null&&<motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}>
    <div style={{borderRadius:12,overflow:"hidden",marginBottom:"0.6rem",
      border:`2px solid ${pal.pur}${negDone?"70":"50"}`}}>
      <div style={{padding:"0.7rem 1rem",background:dark?`${pal.pur}14`:`${pal.pur}09`,
        borderBottom:`1.5px solid ${pal.pur}30`,fontFamily:"'DM Mono',monospace",
        fontSize:"1.12rem",fontWeight:800,letterSpacing:"0.06em",color:pal.purT}}>
        Negation: the move that makes contradiction possible
      </div>
      <div style={{padding:"1rem",background:dark?"rgba(0,0,0,0.15)":"#fff"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:700,
          color:pal.ink,lineHeight:1.45,marginBottom:"0.4rem"}}>
          Every proof by contradiction starts by negating the thing you want.
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:600,color:pal.ink,
          lineHeight:1.68,marginBottom:"0.9rem"}}>
          Get it wrong and you spend the rest of the proof attacking a claim nobody made. Both
          equivalences below are missing the same piece.{" "}
          <b style={{color:pal.purT}}>Fill it in</b>, then answer the question underneath.
        </div>

        <div style={{display:"flex",flexDirection:"column",gap:"0.5rem"}}>
          {negRows.map(({from,cell,col,read,eg},ri)=>{
            const chosen=negPick[ri]
            const right=chosen===cell
            return(
              <div key={from} style={{borderRadius:12,overflow:"hidden",
                border:`2px solid ${negDone?(right?col:pal.red)+"70":(chosen?col+"66":pal.bdr)}`,
                background:dark?`${col}0a`:`${col}05`,transition:"border-color 0.25s"}}>
                <div style={{display:"flex",alignItems:"center",justifyContent:"center",
                  gap:"0.5rem",flexWrap:"wrap",padding:"0.75rem 0.7rem",
                  background:dark?`${col}12`:`${col}08`,borderBottom:`1px solid ${col}26`}}>
                  <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",
                    fontWeight:800,color:pal.ink2,lineHeight:1.15}}>{from}</span>
                  <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",
                    fontWeight:800,color:TXT(col, dark)}}>⟺</span>
                  {/* The chosen cell is a tinted fill with the glyph left in
                      the accent, not white on a solid accent: pal.teal in
                      dark mode is #38c098 and a white ∀ on it is unreadable
                      at 40px. Border plus ring carries the selection instead,
                      and it reads the same in both themes. */}
                  <span style={{display:"inline-flex",gap:"0.28rem"}}>
                    {["∃","∀"].map(o=>(
                      <motion.button key={o} disabled={negDone}
                        onClick={()=>{if(!negDone)setNegPick(p=>{const n=[...p];n[ri]=o;return n})}}
                        whileTap={negDone?{}:{scale:0.93}}
                        style={{width:40,height:40,borderRadius:9,padding:0,
                          cursor:negDone?"default":"pointer",
                          fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",fontWeight:800,
                          border:`2px solid ${chosen===o?col:pal.bdr}`,
                          background:chosen===o?(dark?`${col}2e`:`${col}18`)
                            :(dark?"rgba(0,0,0,0.25)":"#fff"),
                          color:TXT(chosen===o?col:pal.ink2, dark),
                          boxShadow:chosen===o?`0 0 0 3px ${col}22`:"none",
                          opacity:negDone&&chosen!==o?0.3:1,
                          transition:"background 0.18s, border-color 0.18s, color 0.18s"}}>
                        {o}
                      </motion.button>
                    ))}
                  </span>
                  <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",
                    fontWeight:800,color:TXT(col, dark),lineHeight:1.15}}>x: ¬P(x)</span>
                </div>
                {negDone&&<motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
                  transition={{delay:0.1+ri*0.12}} style={{padding:"0.7rem 0.95rem"}}>
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
                    letterSpacing:"0.06em",textTransform:"uppercase",
                    color:TXT(right?col:pal.red, dark),marginBottom:"0.3rem"}}>
                    {right?"✓ that is the one":`✗ ¬ leaves ${cell}, not ${chosen}`}
                  </div>
                  <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
                    lineHeight:1.65}}>{read}</div>
                  <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink2,
                    lineHeight:1.6,marginTop:"0.25rem"}}>{eg}</div>
                </motion.div>}
              </div>
            )
          })}
        </div>

        {/* The second, separate question: the same flip, applied to an arrow
            instead of a quantifier. Standard and exactly true: P⟹Q and ¬Q⟹¬P
            are logically equivalent, while the converse Q⟹P and the inverse
            ¬P⟹¬Q are each a different statement. */}
        <div style={{marginTop:"0.9rem",paddingTop:"0.9rem",borderTop:`1px solid ${pal.bdr}`}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,
            color:pal.ink,lineHeight:1.5,marginBottom:"0.15rem"}}>
            Now the same flip on an arrow. Take{" "}
            <span style={{color:pal.blueT,fontFamily:"'DM Mono',monospace"}}>P ⟹ Q</span>:
          </div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:700,
            color:pal.ink,lineHeight:1.5,marginBottom:"0.45rem"}}>
            If n is divisible by 4, then n is even.
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,
            color:pal.ink,lineHeight:1.55,marginBottom:"0.5rem"}}>
            Which rewrite is the <span style={{color:pal.purT}}>same claim</span>, not a new one?
          </div>
          <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(215px, 100%), 1fr))",gap:"0.5rem"}}>
            {cpRows.map(({t,sym,tag,col,ok,verdict},i)=>{
              const picked=cpPick===i
              return(
                <motion.button key={i} disabled={negDone}
                  onClick={()=>{if(!negDone)setCpPick(i)}}
                  whileTap={negDone?{}:{scale:0.98}}
                  whileHover={negDone?{}:{y:-3,boxShadow:`0 8px 20px ${pal.pur}30`}}
                  style={{textAlign:"left",borderRadius:12,padding:"0.75rem 0.9rem",
                    cursor:negDone?"default":"pointer",
                    border:`2px solid ${negDone?(ok?col:pal.bdr):(picked?pal.pur:pal.bdr)}`,
                    opacity:negDone&&!ok&&!picked?0.55:1,
                    background:negDone
                      ?(ok?(dark?`${col}14`:`${col}09`):(dark?"rgba(0,0,0,0.2)":"#fff"))
                      :(picked?(dark?`${pal.pur}18`:`${pal.pur}0d`):(dark?"rgba(0,0,0,0.18)":"#fff")),
                    transition:"border-color 0.2s, background 0.2s"}}>
                  <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
                    lineHeight:1.6}}>{t}</div>
                  {negDone&&<motion.div initial={{opacity:0,y:5}} animate={{opacity:1,y:0}}
                    transition={{delay:0.14+i*0.08}} style={{marginTop:"0.45rem"}}>
                    <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.4rem",fontWeight:800,
                      color:TXT(col, dark),lineHeight:1.2}}>{sym}</div>
                    <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
                      letterSpacing:"0.05em",textTransform:"uppercase",color:TXT(col, dark),
                      margin:"0.15rem 0 0.25rem"}}>
                      {tag}{picked?" · your pick":""}
                    </div>
                    <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink2,
                      lineHeight:1.55}}>{verdict}</div>
                  </motion.div>}
                </motion.button>
              )
            })}
          </div>
        </div>

        {!negDone&&<motion.button
          disabled={!negReady}
          whileHover={negReady?{scale:1.02,y:-1}:{}} whileTap={negReady?{scale:0.97}:{}}
          onClick={()=>{if(negReady){setNegDone(true);playSound(negAllRight?"correct":"wrong")}}}
          style={{width:"100%",marginTop:"0.9rem",padding:"0.8rem",borderRadius:12,border:"none",
            cursor:negReady?"pointer":"default",
            background:negReady?pal.purF:(dark?"rgba(255,255,255,0.07)":"rgba(0,0,0,0.06)"),
            color:TXT(negReady?"#fff":pal.ink2, dark),fontFamily:"'Fraunces',serif",
            fontSize:"1.2rem",fontWeight:700,
            boxShadow:negReady?`0 5px 16px ${pal.pur}44`:"none",transition:"all 0.2s"}}>
          {negReady?"Commit to it":"Both cells and the arrow first"}
        </motion.button>}

        {negDone&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}
          transition={{delay:0.4}} style={{marginTop:"0.9rem",padding:"0.85rem 1rem",
          borderRadius:12,background:dark?`${pal.gold}10`:`${pal.gold}08`,
          borderLeft:`4px solid ${pal.gold}`}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
            lineHeight:1.72}}>
            ¬ walks through the quantifier and flips it, so{" "}
            <b style={{color:pal.goldT}}>a claim that something does not exist becomes a claim
            that something does</b>. That is why contradiction works: “no fraction
            squares to 2” gives you nothing to hold, while its negation hands you the fraction
            itself, ready to be taken apart. You do exactly that when the proof by contradiction
            arrives, which is what makes the negation worth learning here rather than there.
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
            lineHeight:1.7,marginTop:"0.5rem"}}>
            The arrow version earns its keep the same way: when the hypothesis you are handed is
            awkward and its negation is clean, prove the contrapositive and keep the result.
            And it is the same result, not a related one: P ⟹ Q and ¬Q ⟹ ¬P both say exactly
            this, that there is no case where P holds and Q fails. One statement, two ways in.
          </div>
          {/* The rule was stated and justified and then never used, which is
              how a rule becomes something to recite. This is the smallest
              honest case where the swap decides the proof, and it is not a
              detour: it is the lemma the contradiction slide leans on twice,
              so the reader meets it here and spends it there. */}
          <div style={{marginTop:"0.75rem",paddingTop:"0.7rem",borderTop:`1px solid ${pal.gold}44`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
              letterSpacing:"0.08em",textTransform:"uppercase",color:pal.goldT,
              marginBottom:"0.4rem"}}>
              Spend it once, right now
            </div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
              lineHeight:1.72}}>
              Try to prove <b style={{color:pal.goldT}}>if n² is even then n is even</b> the way
              it is written. You are handed n² = 2k and asked to say something about n, which
              means taking a square root and hoping it lands on a whole number. Nothing to grip.
            </div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
              lineHeight:1.72,marginTop:"0.45rem"}}>
              Now flip it. <b style={{color:pal.goldT}}>If n is odd then n² is odd</b> hands you
              n = 2k+1, and squaring is something you can actually do: n² = 4k² + 4k + 1 =
              2(2k² + 2k) + 1, odd. Three lines, no hoping. And by the rule above that is not a
              weaker result or a cousin of the one you wanted. It is the one you wanted.
            </div>
            {/* A PARAGRAPH TELLING THE READER WHAT THE NEXT TWO SLIDES WILL
                DO WITH THIS LEMMA CAME OUT OF HERE. It is a trailer, and the
                slides it advertises spend the lemma in front of the reader
                anyway, which is a better way of making the point than
                promising it. */}
          </div>
        </motion.div>}

        {/* NEITHER "FALLACY" NOR "SUFFICIENT" APPEARED ANYWHERE IN THIS
            CHAPTER, and the practice pool tests both: `logical-fallacies`
            asks which fallacy "the game was cancelled, therefore it rained"
            commits, and `necessary-sufficient` asks what rain is to wet
            ground. Two topics tested and never taught.
            They belong exactly here and nowhere else. The two wrong rewrites
            the reader has just had on screen, with their verdicts, ARE those
            two fallacies, so naming them costs one card and lands on
            something already understood rather than on a definition. And P
            is sufficient for Q, Q necessary for P, is the same arrow read
            from each end, which is the one idea this block is about. */}
        {negDone&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}
          transition={{delay:0.5}} style={{marginTop:"0.75rem",borderRadius:12,
          overflow:"hidden",border:`2px solid ${pal.red}45`}}>
          <div style={{padding:"0.65rem 1rem",background:dark?`${pal.red}12`:`${pal.red}08`,
            borderBottom:`1px solid ${pal.red}28`,fontFamily:"'DM Mono',monospace",
            fontSize:"1.03rem",fontWeight:800,letterSpacing:"0.08em",textTransform:"uppercase",
            color:TXT(pal.redT, dark)}}>
            the two wrong ones have names
          </div>
          <div style={{padding:"0.85rem 1rem",background:dark?"rgba(0,0,0,0.12)":"#fff"}}>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
              lineHeight:1.7,marginBottom:"0.6rem"}}>
              An argument that looks valid and is not is called a{" "}
              <b style={{color:TXT(pal.redT, dark)}}>fallacy</b>. The two rewrites you just ruled
              out are the two famous ones, and both are the same mistake: reading an arrow
              backwards.
            </div>
            <div style={{display:"grid",gap:"0.5rem",
              gridTemplateColumns:"repeat(auto-fit,minmax(min(225px,100%),1fr))"}}>
              {[
                {n:"Affirming the consequent",sym:"Q ⟹ P",
                 b:<>The converse. “If it rains the game is off. The game was off, so it
                   rained.” A flooded pitch calls it off just as well.</>},
                {n:"Denying the antecedent",sym:"¬P ⟹ ¬Q",
                 b:<>The inverse. “It did not rain, so the game was on.” Same error, read from
                   the other end.</>},
              ].map(({n,sym,b})=>(
                <div key={n} style={{minWidth:0,borderRadius:12,padding:"0.7rem 0.85rem",
                  border:`1.5px solid ${pal.red}55`,
                  background:dark?`${pal.red}0e`:`${pal.red}07`}}>
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.4rem",fontWeight:800,
                    color:TXT(pal.redT, dark),lineHeight:1.2}}>{sym}</div>
                  <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:800,
                    color:pal.ink,lineHeight:1.3,margin:"0.15rem 0 0.2rem"}}>{n}</div>
                  <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink2,
                    lineHeight:1.6}}>{b}</div>
                </div>
              ))}
            </div>
            <div style={{marginTop:"0.8rem",paddingTop:"0.7rem",
              borderTop:`1px solid ${pal.red}33`}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
                letterSpacing:"0.08em",textTransform:"uppercase",color:pal.tealT,
                marginBottom:"0.35rem"}}>and the two ends of the arrow have names too</div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
                lineHeight:1.72}}>
                In <b style={{color:pal.tealT,fontFamily:"'DM Mono',monospace"}}>P ⟹ Q</b>, P is{" "}
                <b style={{color:pal.tealT}}>sufficient</b> for Q: having P is enough, and
                nothing else has to be checked. Q is{" "}
                <b style={{color:pal.tealT}}>necessary</b> for P: without Q there is no way P
                can hold, which is the contrapositive again. Rain is sufficient for wet ground.
                It is not necessary, because a burst pipe does it too.
              </div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink2,
                lineHeight:1.72,marginTop:"0.45rem"}}>
                When each is both, you are no longer looking at an arrow. You are looking at{" "}
                <b style={{color:pal.tealT,fontFamily:"'DM Mono',monospace"}}>P ⟺ Q</b>.
              </div>
            </div>
          </div>
        </motion.div>}

      </div>
    </div>
    </motion.div>}

    {/* Step 3: anatomy of a proof */}
    {negDone&&<motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}>
    <div style={{borderRadius:12,overflow:"hidden",marginBottom:"0.85rem",
      border:`2px solid ${pal.teal}50`}}>
      <div style={{padding:"0.75rem 1rem",
        background:dark?`${pal.teal}10`:`${pal.teal}07`,
        borderBottom:`1.5px solid ${pal.teal}28`,
        fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,color:pal.tealT}}>
        Anatomy of a proof, the standard structure
      </div>
      <div style={{padding:"0.9rem 1rem",background:dark?"rgba(0,0,0,0.12)":"#fff",
        display:"flex",flexDirection:"column",gap:"0.45rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:700,color:pal.ink,
          lineHeight:1.55,marginBottom:"0.3rem"}}>
          Six parts, always in this order. You will see this skeleton in every proof you ever read.
        </div>
        {[
          {part:"Claim",col:pal.blue,
           text:"Say exactly what you are about to prove. Any wobble here poisons every line under it.",
           ex:"Theorem: for all integers n, n² + n is even."},
          {part:"Proof",col:pal.teal,
           text:"Write ‘Proof.’ One word, and the reader knows what follows is an argument and not a chat about one.",
           ex:"Proof."},
          {part:"Setup",col:pal.gold,
           text:"Bring out the objects you are going to reason about. Name them. Say what you are assuming.",
           ex:"Let n be any integer."},
          {part:"Argument",col:pal.pur,
           text:"The chain itself. Every link forced by the one above it, by a rule of logic or something already known.",
           ex:"n² + n = n(n+1). One of n, n+1 must be even (consecutive integers). So their product is even."},
          {part:"Conclusion",col:pal.teal,
           text:"Say what you have shown, and say it in the words of the claim you started with.",
           ex:"Therefore n² + n is even for any integer n."},
          {part:"QED / ∎",col:pal.teal,
           text:"Mark the end. Quod Erat Demonstrandum, what was to be demonstrated. The chain is closed.",
           ex:"∎"},
        ].map(({part,col,text,ex})=>(
          <div key={part} style={{display:"flex",gap:"0.85rem",alignItems:"flex-start",
            padding:"0.6rem 0.85rem",borderRadius:12,
            background:dark?`${col}0d`:`${col}08`,border:`1.5px solid ${col}35`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:800,
              color:TXT(col, dark),flexShrink:0,width:86}}>{part}</div>
            <div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
                color:pal.ink,lineHeight:1.65,marginBottom:"0.25rem"}}>{text}</div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:600,
                color:TXT(col, dark),fontStyle:"italic"}}>{ex}</div>
            </div>
          </div>
        ))}
      </div>
    </div>
    </motion.div>}

    {/* `listen` because the slide has already put the two languages side by side
        and named what "some" and "most" hide; this question only asks whether
        that landed. The tip names the kind of failure at stake rather than
        quoting an option or handing over the counterexample, which is the
        explanation's job. */}
    {/* MCQ option balance. All three options end in a short
        self-description, which is the right shape, but the correct one must
        not end on the question's own word, 'precise', or it matches the
        prompt on vocabulary before any logic is read. Its trailer says what
        the claim covers, which is true of it and gives nothing away. */}
    {negDone&&<MCQ dark={dark}
      topic="Precision in a claim"
      flavour="listen"
      coachTip="Unprovable comes in more than one flavour. Only one of them is being false. Both are on this list."
      q='Which statement is precisely formed and could begin a valid proof?'
      options={[
        '∀n ∈ ℤ: n(n+1) is even; a statement about every integer without exception.',
        'Most large numbers have lots of prime factors, a clear mathematical observation.',
        'If you square a number it gets bigger, obviously true and worth proving.',
      ]}
      wrongNotes={[
        null,
        "How large is large, and how many is lots? Nothing here could be shown to be false, which is exactly why nothing here could be shown to be true.",
        "Square 0.5 and you get 0.25. The claim never says which numbers it ranges over, and that is the first thing a provable claim has to settle.",
      ]}
      correct={0}
      explanation={<>
        The ∀n ∈ ℤ statement names its quantifier and its universe. <strong>∀n ∈ ℤ</strong> fixes exactly which
        objects are being talked about, and “n(n+1) is even” is either true or false for each one,
        so a proof has something it can close. The claim about large numbers rests on <strong>most</strong> and{" "}
        <strong>lots</strong>, neither of which is a quantity, so there is nothing there to prove or
        to disprove.
        <ExNote dark={dark} accent={pal.gold} label="The squaring claim fails for a second reason">
          It is false. At <strong>x = 0.5</strong>, squaring makes the number smaller, so the claim
          fails before informality is even the problem.
        </ExNote>
      </>}
      takeaway={<>A claim is provable only once you can say which objects it ranges over and what would count as a single failure. If you cannot name a counterexample’s shape, the claim is not yet mathematics.</>}
      hint="A provable claim names its universe and leaves exactly one way to fail. So try building a counterexample to each of these. Where you cannot even say what one would look like, there is nothing there to prove."
      onAnswer={v=>{if(v){pi.clearWrong();setAns(true)}else{pi.bumpWrong("The squaring claim is the tempting one, because it sounds definite. Put x = 0.5 into it.")}}}
    />}

    {ans&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(68,51,204,0.1)":"rgba(68,51,204,0.11)",
        border:`1.5px solid ${pal.blue}`,fontFamily:"'Fraunces',serif",
        fontSize:"1.3rem",color:pal.ink,lineHeight:1.72}}>
        ∀, ∃, ∧, ∨, ⟹, ⟺, ¬, ∴: eight symbols that eliminate ambiguity entirely, and the
        rule you filled in yourself,{" "}
        <strong style={{color:pal.purT}}>¬ crossing a quantifier</strong>, is the one every
        contradiction proof opens with. Every proof follows the same structure: claim, setup,
        argument, conclusion, QED.{" "}
        <span style={{fontWeight:700}}>Precision is not pedantry, it is the only way to be
        certain.</span>
      </div>
      <Badge dark={dark} label="∀ ∃ ∧ ∨ ⟹ ⟺ ¬ ∴ · quantifier · implication · proof structure"/>
      <SlideVerdict dark={dark}/>
      <Next dark={dark} onClick={next} label="Assume, compute, conclude →"/>
    </motion.div>}
  </>
}

// Slide 3: direct proof
function PR_S3({next,dark}){
  const pal=P(dark)
  // ONE anti-repeat ref pair shared by every answerable thing on this slide,
  // so two questions answered back to back can never land on the identical
  // coach reaction line.
  const sharedCorrectRef=useRef(-1)
  const sharedWrongRef=useRef(-1)
  const[step,setStep]=useState(0)
  const[ans,setAns]=useState(null)
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",9000)},[])

  const buildSteps=[
    {label:"The claim",phase:"Setup",
     prompt:"Before writing a single line: what will a direct proof of ‘if n is odd, then n² is odd’ actually require you to do?",
     options:["Assume n is odd, then derive that n² must be odd as a consequence.",
              "Try several odd values of n and confirm n² comes out odd each time.",
              "Assume n² is odd and work backwards to show n was odd."],
     correct:0,
     wrongNotes:[
      null,
      "Examples can only ever disprove. However many odd n come out right, the next one is still untested, and the claim is about all of them.",
      "That is the CONVERSE, which is a different claim. A direct proof starts from what you were handed, and here you were handed that n is odd.",
     ],
     text:"Theorem: if n is odd, then n² is odd. Take the hypothesis as given, walk forward one forced step at a time, and keep going until n² being odd falls out the far end.",
     note:"This needs to hold for every possible odd number, not just the ones we try. That rules out checking examples."},
    {label:"Encode the hypothesis",phase:"Setup",
     prompt:"‘n is odd’ is a word. To compute with it, you need it as algebra. How do you write it?",
     options:["n = 2k","n = 2k + 1","n = k + 1"],
     correct:1,
     wrongNotes:[
      "That is the definition of EVEN. An odd number is one more than an even one.",
      null,
      "k + 1 is any integer at all, since k is. Nothing in it forces n to be odd.",
     ],
     text:"Assume n is odd. By definition: n = 2k + 1, for some integer k.",
     note:"The integer k can be anything: k=0 gives n=1, k=1 gives n=3, k=5 gives n=11. One expression covers them all."},
    {label:"Square both sides",phase:"Argument",
     prompt:"We want to know about n². Now that n = 2k+1, what’s the immediate next move?",
     options:["Add 1 to both sides of n = 2k+1.","Square both sides: n² = (2k+1)².","Divide both sides by 2."],
     correct:1,
     wrongNotes:[
      "That gives n + 1, and the claim is about n². Whatever the move is, it has to produce the square.",
      null,
      "2k + 1 does not halve evenly, which is exactly what makes n odd. And the claim is about n², so halving walks away from it.",
     ],
     text:"n² = (2k + 1)²",
     note:"Nothing happened here. n is 2k+1, so n² is (2k+1)². Same object, different clothes."},
    {label:"Expand",phase:"Argument",
     prompt:"Expand (2k+1)² correctly using the distributive law:",
     options:["4k² + 4k + 1","4k² + 2k + 1","2k² + 4k + 1"],
     correct:0,
     wrongNotes:[
      null,
      "The middle term was counted once. (2k+1)² is (2k+1)(2k+1), and the cross term turns up twice, so it comes to 4k.",
      "The first term is (2k)², which is 4k². The 2 gets squared as well as the k.",
     ],
     text:"n² = 4k² + 4k + 1",
     note:"(2k+1)² = (2k+1)(2k+1) = 4k² + 2k + 2k + 1 = 4k² + 4k + 1."},
    {label:"Regroup",phase:"Argument",
     prompt:"To show n² is odd, we need the form 2·(integer) + 1. How should 4k² + 4k + 1 be regrouped?",
     options:["2(2k² + 2k) + 1","4(k² + k) + 1","2(k² + 2k) + 1"],
     correct:0,
     wrongNotes:[
      null,
      "The arithmetic is right and the SHAPE is wrong. Odd means 2 times an integer plus one, so the factor outside the bracket has to be exactly 2.",
      "Multiply it back out: 2k² + 4k + 1, which is not what you started with. Both terms inside the bracket have to survive the check.",
     ],
     text:"n² = 2(2k² + 2k) + 1",
     note:"Pull a 2 out of the first two terms: 4k² + 4k = 2(2k² + 2k). You are not simplifying, you are dressing n² up as the definition of odd."},
    {label:"Name the integer",phase:"Argument",
     prompt:"Is 2k² + 2k guaranteed to be an integer, for every integer k?",
     options:["Yes, sums and products of integers are always integers.","Only when k is even.","No, only when k > 0."],
     correct:0,
     wrongNotes:[
      null,
      "k² and 2k are integers whatever k is. Nothing in either of them asks k to be even.",
      "Negative integers are integers too, and squaring them or doubling them keeps them that way.",
     ],
     text:"Let m = 2k² + 2k. Since k is an integer, m is also an integer.",
     note:"2k² + 2k is a perfectly good integer, just a polynomial in k. Calling it m makes the final line readable."},
    {label:"Conclude",phase:"Conclusion",
     prompt:"We’ve reached n² = 2m + 1, where m is an integer. What does this let you conclude?",
     options:["n² is odd, since this matches the definition of odd exactly.",
              "n² is even, since 2m is always even.",
              "Nothing yet, we’d still need to check specific values."],
     correct:0,
     wrongNotes:[
      null,
      "2m on its own is even, and there is a +1 standing beside it. That one is what makes the whole thing odd.",
      "There is nothing left to check. k stood for any integer from the first line onward, so every odd n was carried the whole way through.",
     ],
     text:"n² = 2m + 1  →  n² is odd by definition.",
     note:"We did not assume n² was odd; we derived it from n = 2k+1 alone, and the proof is finished."},
  ]


  // Pi watched this question in silence before. A miss now brings a real
  // hand on the first attempt, because a second blind guess teaches nothing.
  const pi = useCoachCompanion({ dark, wrongThreshold: 1 })

  return<>
    <CoachTakeover {...pi.takeoverProps}/>
    <SlideIntro dark={dark} beats={[
      {mood:"idle",eyebrow:"Coach Pi",
       text:"Seven moves from n = 2k+1 to n squared being odd, and you make every one of them."},
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}}>
      <div className="kaus-eyebrow" style={{display:"flex",alignItems:"center",gap:"0.55rem",marginBottom:"1.3rem"}}>
        <div style={{width:"20px",height:"3px",borderRadius:"2px",background:pal.blue,flexShrink:0}}/>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,
          color:pal.blueT,textTransform:"uppercase",letterSpacing:"0.15em"}}>
          Direct proof
        </div>
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.75rem,7.2vw,2.3rem)",fontWeight:800,
        color:pal.ink,lineHeight:1.2,letterSpacing:"-0.02em",marginBottom:"1rem"}}>
        {/* Three words in a row is a slogan, not a headline, and "the most
            natural way to prove" is a ranking nobody asked for. The slide's
            own point, made in its three beats, is that a direct proof needs
            no tricks and that the one hard part is the first line. */}
        No tricks anywhere in this one.<br/>
        <span style={{color:pal.blueT}}>The whole skill is the first line.</span>
      </div>

      {/* Three beats: what a direct proof does, that it needs no tricks, and
          that its one real skill is translation. The translation, being the
          move the whole slide turns on, is the hero object on screen rather
          than an example inside a sentence. */}
      {/* THE THREAD: one quiet line saying where the reader has just come from.
          Every chapter wears the same shape for it, so it reads as a hand-off
          rather than as the first sentence of the lesson. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.24rem,4vw,1.34rem)",
        fontWeight:500,color:pal.ink,lineHeight:1.6,
        marginTop:"0.75rem",marginBottom:"1rem",
        padding:"0.85rem 1rem",borderRadius:14,
        borderLeft:`5px solid ${pal.sand}`,
        background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>
        Your claims now say precisely one thing each. Time to prove one, and the plainest route
        is also the one you will use most.
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,
        color:pal.ink,lineHeight:1.5,marginBottom:"0.45rem"}}>
        You take the hypothesis you are given and follow logical steps forward
        until the conclusion falls out.
      </div>
      {/* "No tricks, no clever detours, just a straight line of reasoning"
          stood here, under a headline that already reads "No tricks
          anywhere in this one" and a line that already says the steps go
          forward until the conclusion falls out. Three sentences, one
          fact. */}

      <div style={{textAlign:"center",padding:"1rem 0.9rem",borderRadius:12,marginBottom:"0.9rem",
        border:`2px solid ${pal.blue}45`,background:dark?`${pal.blue}0c`:`${pal.blue}06`}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
          letterSpacing:"0.12em",textTransform:"uppercase",color:pal.blueT,marginBottom:"0.55rem"}}>
          The one skill that matters
        </div>
        <div style={{display:"flex",alignItems:"center",justifyContent:"center",
          gap:"0.85rem",flexWrap:"wrap"}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",fontStyle:"italic",
            color:pal.ink2,fontWeight:600}}>“n is even”</div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.7rem",
            fontWeight:800,color:pal.blueT}}>→</div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"clamp(1.75rem,7.2vw,2.3rem)",fontWeight:800,
            color:pal.blueT,lineHeight:1.1}}>n = 2k</div>
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
          lineHeight:1.65,marginTop:"0.6rem"}}>
          A description you can only nod at becomes a tool you can compute with.
        </div>
      </div>

      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
        lineHeight:1.7,marginBottom:"1.1rem"}}>
        <i>n is a multiple of 3</i> becomes n = 3m, the same way. Once the hypothesis lives in
        algebra, the algebra usually carries you the rest of the way.
      </div>
    </motion.div>

    {/* Step 0: the recipe */}
    <div style={{borderRadius:12,overflow:"hidden",marginBottom:"0.6rem",
      border:`2px solid ${pal.blue}${step>=1?"70":"40"}`}}>
      <div style={{padding:"0.75rem 1rem",
        background:dark?"linear-gradient(135deg,#0a0818,#12102a)":"linear-gradient(135deg,#f0eeff,#dcd8ff)",
        borderBottom:`1.5px solid ${pal.blue}28`,
        fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,color:pal.blueT}}>
        What a direct proof is made of
      </div>
      {/* This was five numbered cards: write the claim, assume P, manipulate,
          arrive at Q, write QED. A recipe to read before doing anything, and
          two of its five rungs were already on the slide: the headline says
          Assume, Compute, Conclude, and the card above hands over 'n is even'
          becomes n = 2k. The builder underneath makes the reader perform all
          five, which is the only place any of them can be learned.
          What survives is the one thing the doing never announces: the
          conclusion is not written down, it arrives. */}
      <div style={{padding:"0.9rem 1rem 0.7rem",background:dark?"#0e0c18":"#fafaff",
        display:"flex",flexDirection:"column",gap:"0.7rem"}}>
        <div style={{display:"flex",alignItems:"center",gap:"0.5rem",flexWrap:"wrap"}}>
          {[{t:"Assume P",c:pal.pur},{t:"one forced line at a time",c:pal.gold},{t:"Q falls out",c:pal.teal}].map(({t,c},k)=>(
            <span key={k} style={{display:"flex",alignItems:"center",gap:"0.5rem"}}>
              {k>0&&<span style={{color:pal.ink2,fontSize:"1.3rem"}}>&rarr;</span>}
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:800,
                color:TXT(c, dark),padding:"0.4rem 0.8rem",borderRadius:999,
                border:`1.5px solid ${c}55`,background:dark?`${c}14`:`${c}0a`}}>{t}</span>
            </span>
          ))}
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.7}}>
          The last arrow is the one people get wrong. You never <i>state</i> Q.{" "}
          <b style={{color:pal.tealT}}>You keep going until what is in front of you already matches
          the definition of Q</b>, and then write Q.E.D. so nobody wonders whether more is coming.
        </div>
        {/* STAYS, MARKED SPENT. This used to be {step===0&&…}, so the control
            vanished the instant it was pressed and a reader coming back up
            the page found a silent gap where the way on had been. */}
        {step>0 ? (
          <div style={{width:"100%",padding:"0.7rem",borderRadius:12,boxSizing:"border-box",
            border:`2px solid ${pal.blue}`,background:dark?`${pal.blue}18`:`${pal.blue}0c`,
            color:TXT(pal.blue, dark),fontFamily:"'Fraunces',serif",textAlign:"center",
            fontSize:"1.03rem",fontWeight:700,marginTop:"0.2rem"}}>✓ Build a proof together</div>
        ) : (
          <motion.button whileHover={{scale:1.02,y:-1}} whileTap={{scale:0.97}}
            onClick={()=>setStep(1)}
            style={{width:"100%",padding:"0.75rem",borderRadius:12,border:"none",cursor:"pointer",
              background:pal.blueF,color:"#fff",fontFamily:"'Fraunces',serif",
              fontSize:"1.12rem",fontWeight:700,boxShadow:`0 4px 14px ${pal.blue}44`,marginTop:"0.2rem"}}>
            Build a proof together →
          </motion.button>
        )}
      </div>
    </div>

    {/* Step 1: guided proof builder */}
    {step>=1&&<motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}>
    <div style={{borderRadius:12,overflow:"hidden",marginBottom:"0.6rem",
      border:`2px solid ${pal.teal}${step>=2?"70":"40"}`}}>
      <div style={{padding:"0.75rem 1rem",
        background:dark?`${pal.teal}10`:`${pal.teal}07`,
        borderBottom:`1.5px solid ${pal.teal}28`,
        fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,color:pal.tealT}}>
        You make every move
      </div>
      <div style={{padding:"0.9rem 1rem",background:dark?"rgba(0,0,0,0.12)":"#fff",
        display:"flex",flexDirection:"column",gap:"0.4rem"}}>
        {/* No lines explaining how the widget behaves: it already shows a
            wrong pick greying out and a right one locking in. The theorem
            takes that space, and the instruction is two words on a pill. */}
        <div style={{textAlign:"center",marginBottom:"0.35rem"}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
            letterSpacing:"0.12em",textTransform:"uppercase",color:pal.tealT,marginBottom:"0.4rem"}}>
            Theorem
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.75rem,7.2vw,2.3rem)",fontWeight:700,
            color:pal.ink,lineHeight:1.25,letterSpacing:"-0.015em"}}>
            n odd <span style={{color:pal.tealT,fontWeight:800}}>⟹</span> n² odd
          </div>
          <div style={{display:"inline-flex",alignItems:"center",gap:"0.5rem",marginTop:"0.65rem",
            fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
            letterSpacing:"0.08em",textTransform:"uppercase",color:pal.tealT,
            background:dark?`${pal.teal}22`:`${pal.teal}12`,border:`1.5px solid ${pal.teal}`,
            borderRadius:20,padding:"0.42rem 1rem"}}>
            <motion.span animate={{x:[0,4,0]}} transition={{duration:1.5,repeat:Infinity,ease:"easeInOut"}}
              style={{display:"inline-block"}}>▸</motion.span>
            Pick each move
          </div>
        </div>
        {/* The six-part skeleton was named one slide ago; this is the first
            time the reader has to fill it in. */}
        <DecisionProof dark={dark} pal={pal} steps={buildSteps} accent={pal.teal}
          flavour="build" topic="Direct proof"
          correctMsgRef={sharedCorrectRef} wrongMsgRef={sharedWrongRef}
          onAllDone={step===1&&<OpensNext onFire={()=>setStep(2)}/>}/>
      </div>
    </div>
    </motion.div>}

    {/* Step 2: the translation insight */}
    {step>=2&&<motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}>
    <div style={{borderRadius:12,overflow:"hidden",marginBottom:"0.85rem",
      border:`2px solid ${pal.gold}50`}}>
      <div style={{padding:"0.75rem 1rem",
        background:dark?`${pal.gold}12`:`${pal.gold}08`,
        borderBottom:`1.5px solid ${pal.gold}30`,
        fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,color:pal.goldT}}>
        The most important skill in direct proof: translating words into mathematics
      </div>
      <div style={{padding:"0.9rem 1rem",background:dark?"rgba(0,0,0,0.12)":"#fff",
        display:"flex",flexDirection:"column",gap:"0.65rem"}}>

        {/* The lead line is the hero, and then the thing school books skip:
            every one of these definitions is secretly an ∃ claim, and
            encoding the hypothesis is nothing more exotic than giving that
            hidden witness a name. Saying so turns four separate translations
            into one habit, and it is what the ∃ card on the language slide
            was setting up. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:700,
          color:pal.ink,lineHeight:1.45}}>
          <i>n is even</i> is a <span style={{color:pal.ink2}}>description</span>.{" "}
          “n = 2k” is a <span style={{color:pal.goldT}}>tool</span>.
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:600,color:pal.ink,
          lineHeight:1.7,marginTop:"-0.25rem"}}>
          Not because equations are nicer, but because they are the only form you can compute with.
        </div>

        <div style={{borderRadius:12,padding:"0.9rem 1.05rem",
          border:`2px solid ${pal.blue}45`,background:dark?`${pal.blue}0e`:`${pal.blue}07`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
            letterSpacing:"0.1em",textTransform:"uppercase",color:pal.blueT,marginBottom:"0.45rem"}}>
            What is really going on
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.75}}>
            Every definition below is an <b style={{color:pal.blueT}}>∃ claim in disguise</b>.{" "}
            <i>n is even</i> means there exists an integer k with n = 2k. So the translation
            is never invention: you are told such a k exists, and you simply{" "}
            <b style={{color:pal.blueT}}>give it a name</b> so the algebra can hold onto it.
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:600,color:pal.ink,
            lineHeight:1.7,marginTop:"0.45rem"}}>
            That is why this works on a definition you have never met. Find the hidden “there
            exists”, name the thing, and you have your first line.
          </div>
        </div>

        {[
          {word:"n is even",tag:"EVEN",col:pal.teal,
           algebra:"n = 2k",
           where:"k is any integer",
           why:"Even means 2 divides n with no remainder, so n is literally 2 multiplied by something whole. Every even number has this form, no exceptions.",
           eg:"4 = 2·2,  18 = 2·9,  100 = 2·50"},
          {word:"n is odd",tag:"ODD",col:pal.pur,
           algebra:"n = 2k + 1",
           where:"k is any integer",
           why:"Every odd number sits exactly one step above a multiple of 2. The +1 is what makes it odd; without it, you would have an even number.",
           eg:"1 = 2·0+1,  3 = 2·1+1,  7 = 2·3+1,  99 = 2·49+1"},
          {word:"n is a multiple of m",tag:"MULTIPLE",col:pal.blue,
           algebra:"n = mk",
           where:"k is any integer",
           why:"A multiple of m is a number m divides evenly. Writing n = mk makes this literal: n contains m as a factor exactly k times.",
           eg:"Multiples of 6:  12 = 6·2,  18 = 6·3,  60 = 6·10"},
          {word:"a divides b  (written a|b)",tag:"DIVIDES",col:pal.gold,
           algebra:"b = ak",
           where:"k is some integer",
           why:"a|b means b splits into groups of a with nothing left over. b = ak makes this literal: b is exactly k copies of a.",
           eg:"6|18  because  18 = 6·3     |     4|100  because  100 = 4·25"},
        ].map(({word,tag,col,algebra,where,why,eg})=>(
          <div key={word} style={{borderRadius:12,overflow:"hidden",
            border:`2.5px solid ${col}55`,marginBottom:"0.1rem",
            boxShadow:dark?`0 4px 22px ${col}26`:`0 4px 16px ${col}1c`}}>

            {/* Row 1: tag + word → algebra */}
            <div style={{display:"flex",alignItems:"center",
              padding:"0.8rem 1.1rem",gap:"0.85rem",flexWrap:"wrap",
              background:dark?`linear-gradient(135deg,${col}26,${col}0c)`:`linear-gradient(135deg,${col}18,${col}08)`,
              borderBottom:`1.5px solid ${col}30`}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,
                color:"#fff",background:whiteOn(col),borderRadius:6,padding:"0.25rem 0.6rem",
                letterSpacing:"0.08em",flexShrink:0}}>{tag}</div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",
                fontStyle:"italic",color:pal.ink,flex:1,minWidth:150}}>{word}</div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",
                fontWeight:800,color:TXT(col, dark)}}>→</div>
              {/* The algebra takes the card's own colour, so the translation
                  and the tag it belongs to read as one thing. */}
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"clamp(1.75rem,7.2vw,2.3rem)",
                fontWeight:800,color:TXT(col, dark),lineHeight:1.1}}>{algebra}</div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
                color:pal.ink2,fontStyle:"italic",flexBasis:"100%",marginTop:"-0.1rem"}}>
                where {where}
              </div>
            </div>

            {/* Row 2: why */}
            <div className="kaus-cardx" style={{padding:"0.9rem 1.1rem",
              background:dark?"rgba(0,0,0,0.15)":"#fff",
              borderBottom:`1px solid ${pal.bdr}35`}}>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
                color:pal.ink,lineHeight:1.85,marginBottom:"0.5rem"}}>{why}</div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:700,
                color:TXT(col, dark),letterSpacing:"0.01em"}}>{eg}</div>
            </div>

          </div>
        ))}

        {/* No closing strip here. The block's header, the hero line above as
            description against tool, and the slide's own intro already say
            that translation is the first real move, and "the proof writes
            itself" overstates what follows. The four translation cards are a
            stronger place to end. */}

      </div>
    </div>
    </motion.div>}
    {/* The line carries the reader from one hidden ∃ to two of them. The
        flavour is `last` because this closes the slide: `work` is already
        worn by the seven-step builder higher up, and the slide's two
        challenges must not announce themselves identically. */}
    {step>=2&&<MCQ dark={dark} correctMsgRef={sharedCorrectRef} wrongMsgRef={sharedWrongRef}
      topic="Opening a direct proof"
      flavour="last"
      coachTip="One of these is not a proof of anything and one is a proof by a different technique. Sort them that way before you pick."
      q="To prove ‘if m and n are odd, then mn is odd’ by direct proof, what should be the first step?"
      options={[
        "Write m = 2j+1 and n = 2k+1 for integers j and k, then compute mn = (2j+1)(2k+1).",
        "Check several examples: 3×5=15, 7×9=63, 11×13=143. All odd. The pattern is clear.",
        "Assume mn is even and derive a contradiction.",
      ]}
      wrongNotes={[
        null,
        "Three cases, and the claim is about every odd pair there is. An example can disprove a claim and can never prove one.",
        "That is a proof by contradiction, and this asks for a direct one. It may well work; it is simply not the method on the table.",
      ]}
      correct={0}
      explanation={<>
        <ExSteps dark={dark} accent={pal.gold} steps={[
          <>Encode both hypotheses, each with its own letter: <strong>m = 2j+1</strong> and{" "}
            <strong>n = 2k+1</strong>. Two separate odd numbers hide two separate integers, and one
            shared letter would have quietly assumed m = n.</>,
          <>Compute: mn = <strong>4jk+2j+2k+1</strong>.</>,
          <>Regroup into the shape you are aiming at: <strong>2(2jk+j+k)+1</strong>, two times an
            integer plus one, which is the definition of odd.</>,
        ]}/>
        <div style={{marginTop:"0.7rem"}}>
          The option that checks examples is evidence. The one that assumes mn is even is contradiction, a different technique entirely.
        </div>
      </>}
      takeaway={<>Each hypothesis gets its own fresh letter. Sharing a letter between two independent objects quietly adds an assumption nobody gave you, and it is the most common way a first proof breaks.</>}
      hint="m odd and n odd are two independent facts about two independent numbers. Count how many separate letters an honest encoding needs before you read the options."
      onAnswer={v=>{if(v){pi.clearWrong();setAns(true)}else{pi.bumpWrong("Check what 3×5 = 15 actually establishes. It establishes that 3×5 is odd, and leaves infinitely many pairs untouched.")}}}
    />}

    {ans&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(68,51,204,0.1)":"rgba(68,51,204,0.11)",
        border:`1.5px solid ${pal.blue}`,fontFamily:"'Fraunces',serif",
        fontSize:"1.3rem",color:pal.ink,lineHeight:1.72}}>
        Direct proof: assume the hypothesis, <strong style={{color:pal.blueT}}>encode it
        algebraically</strong>, manipulate to the conclusion. The central skill is translation,
        and every definition you translate is a hidden{" "}
        <strong style={{color:pal.blueT}}>∃</strong> whose witness you are simply naming.{" "}
        <span style={{fontWeight:700}}>Once n = 2k+1, the algebra leads you where you need to
        go.</span>
      </div>
      <Badge dark={dark} label="direct proof · hypothesis · algebraic encoding · conclude"/>
      <SlideVerdict dark={dark}/>
      <Next dark={dark} onClick={next} label="Assume the opposite, watch it break →"/>
    </motion.div>}
  </>
}
// Slide 4: proof by contradiction
function PR_S4({next,dark}){
  const pal=P(dark)
  // ONE anti-repeat ref pair shared by every answerable thing on this slide,
  // so two questions answered back to back can never land on the identical
  // coach reaction line.
  const sharedCorrectRef=useRef(-1)
  const sharedWrongRef=useRef(-1)
  const[step,setStep]=useState(0)
  const[ans,setAns]=useState(null)
  // THE STRATEGY IS THE THING WORTH ASKING FOR, and it used to be handed
  // over. Four hundred words explained what contradiction is, when to reach
  // for it and why it works, and only then was the reader allowed to run a
  // proof whose every decision had already been made for them. A reader who
  // has never once had to choose between "check lots of cases" and "assume
  // the opposite and chase it" has not learned to reason, they have learned
  // to follow. So the choice comes first, cold, on the claim this slide is
  // about, and the explanation below is the debrief of that choice.
  const[stratPick,setStratPick]=useState(null)
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",9000)},[])

  const sqrtSteps=[
    {label:"Claim",phase:"Setup",
     prompt:"√2 is irrational. What does that actually mean?",
     options:["It cannot be written as a fraction a/b of integers with b not zero, no matter how you choose a and b.",
              "It’s simply a very large number.",
              "It cannot be computed to any decimal places at all."],
     correct:0,
     wrongNotes:[
      null,
      "√2 is about 1.414, which is not large at all. Irrational is about what it cannot be WRITTEN as, never about size.",
      "It can be computed to as many places as you like, and that is the point: the digits never fall into a repeat, because no fraction is behind them.",
     ],
     text:"√2 is irrational.",
     note:"√2 cannot be written as a fraction a/b where a and b are integers, b is not zero, and the two share no common factor."},
    {label:"Assume opposite",phase:"Setup",
     prompt:"A proof by contradiction always opens the same way. What should you assume instead of the claim?",
     options:["Assume √2 IS rational, for the sake of contradiction.",
              "Assume √2 = 1.5, to make the arithmetic simple.",
              "List every rational number and check whether any equals √2."],
     correct:0,
     wrongNotes:[
      null,
      "Picking one value proves something about 1.5 and nothing about √2. The assumption has to be the claim’s opposite, in full generality.",
      "There are infinitely many rationals, so that list never ends. Contradiction exists precisely so you never have to walk it.",
     ],
     text:"Suppose for contradiction that √2 IS rational.",
     note:"Nobody is asking you to believe it. You assume the opposite on purpose, hand it a rope, and wait."},
    {label:"Write it",phase:"Setup",
     prompt:"If √2 is rational, how must you be able to write it, to set up the strongest possible assumption?",
     options:["As a/b, where a and b are integers with no common factors (fully reduced).",
              "As a/b, for any integers a and b, possibly sharing factors.",
              "As a whole number."],
     correct:0,
     wrongNotes:[
      null,
      "Allowing common factors is legal and buys nothing. The contradiction at the end is exactly that a and b share one, so cancelling first is what sets the trap.",
      "Rational includes fractions, and assuming a whole number assumes far more than you were given. The assumption has to be as weak as the claim allows.",
     ],
     text:"Then √2 = a/b, where a, b are integers with no common factors (fully reduced fraction).",
     note:"Every rational really can be written fully reduced, and here is why it costs nothing: keep cancelling common factors and the numerator is a positive integer getting smaller each time, so it cannot go on forever. And it is the trap: you set it here, and it does not spring until the very last line."},
    {label:"Square both sides",phase:"Argument",
     prompt:"Square both sides of √2 = a/b to eliminate the root. What do you get?",
     options:["2 = a²/b², so a² = 2b².","2 = a/b², so a = 2b².","4 = a²/b², so a² = 4b²."],
     correct:0,
     wrongNotes:[
      null,
      "Only the bottom got squared. Squaring a/b squares both parts of it: a² over b².",
      "The left side is (√2)², and squaring a square root gives 2. The 4 came from squaring the 2 rather than the root.",
     ],
     text:"2 = a²/b², so a² = 2b².",
     note:"The root is gone. What is left is a plain sentence about two whole numbers, and whole numbers you can push around."},
    {label:"Conclude about a",phase:"Argument",
     prompt:"a² = 2b² means a² is even. What must be true of a itself?",
     options:["a must be even too.","a must be odd.","a’s parity can’t be determined from this."],
     correct:0,
     wrongNotes:[
      null,
      "An odd number squared is odd, so an odd a could never produce an even a². Try it: 3² is 9.",
      "It can be determined. a² is even, and only an even number squares to an even one.",
     ],
     text:"a² is even (it equals 2b²). So a must be even. Write a = 2k.",
     note:"If a were odd, a² would be odd; you proved that yourself in the direct-proof slide. So a² even forces a even."},
    {label:"Substitute",phase:"Argument",
     prompt:"Substitute a = 2k into a² = 2b² and simplify. What do you get?",
     options:["b² = 2k²","b² = 4k²","b = 2k²"],
     correct:0,
     wrongNotes:[
      null,
      "The 2 on the right was never divided out. (2k)² is 4k², and that equals 2b², so b² comes to 2k².",
      "A square went missing. The equation is about b², and taking a root here is both unnecessary and wrong.",
     ],
     text:"(2k)² = 2b², so 4k² = 2b², so b² = 2k².",
     note:"One substitution, and the same equation is now talking about b instead of a. Watch what it says about it."},
    {label:"Conclude about b",phase:"Argument",
     prompt:"b² = 2k² means b² is even too. By the same reasoning as before, what follows?",
     options:["b must be even as well.","b must be odd.","Nothing, b’s parity is unrelated to a’s."],
     correct:0,
     wrongNotes:[
      null,
      "Same step as the one you ran for a, and it went the other way then. An even square forces an even root.",
      "It is not about a at all. b² is even on its own evidence, and that alone forces b to be even.",
     ],
     text:"b² is even. So b is also even.",
     note:"Exactly the argument you just ran on a, reused without a word of new work."},
    {label:"⚡ Contradiction",phase:"Argument",
     prompt:"a and b are both even. Why is that fatal to the assumption?",
     options:["Both share the factor 2, but we assumed a/b had no common factors at all.",
              "Even numbers can’t be squared.",
              "It means a/b actually equals 1, which is false."],
     correct:0,
     wrongNotes:[
      null,
      "They can be squared, and nothing in the proof says otherwise. The clash is with the assumption that a/b was already fully reduced.",
      "Sharing a factor of 2 says nothing about what the ratio equals. What it contradicts is the word reduced.",
     ],
     text:"Both a and b are even; they share the factor 2. But we assumed they had no common factors. ↯",
     note:"↯ is the symbol for a contradiction. And notice where this one came from: not from outside, but from the assumption eating itself."},
    {label:"Conclude",phase:"Conclusion",
     prompt:"Assuming √2 is rational led to an impossible situation. What must you conclude?",
     options:["√2 is irrational, the assumption must have been false.",
              "√2 = a/b after all, contradiction or not.",
              "The proof is inconclusive and needs a different approach."],
     correct:0,
     wrongNotes:[
      null,
      "A contradiction is not something to live alongside. One of the assumptions has to go, and only one was ever made.",
      "It is as conclusive as proofs get. Every line after the assumption was forced, so the only thing that can be wrong is the assumption itself.",
     ],
     text:"Therefore √2 is irrational. ∎",
     note:"Exactly one line in that chain was chosen rather than forced, and it was the assumption. So the assumption is what breaks. √2 is not a fraction, and nobody is ever going to find one."},
  ]


  // Pi watched this question in silence before. A miss now brings a real
  // hand on the first attempt, because a second blind guess teaches nothing.
  const pi = useCoachCompanion({ dark, wrongThreshold: 1 })

  return<>
    <CoachTakeover {...pi.takeoverProps}/>
    <SlideIntro dark={dark} beats={[
      {mood:"exploring",eyebrow:"Coach Pi",
       text:"We break an assumption on purpose and watch it collapse."},
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}}>
      <div className="kaus-eyebrow" style={{display:"flex",alignItems:"center",gap:"0.55rem",marginBottom:"1.3rem"}}>
        <div style={{width:"20px",height:"3px",borderRadius:"2px",background:pal.blue,flexShrink:0}}/>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,
          color:pal.blueT,textTransform:"uppercase",letterSpacing:"0.15em"}}>
          Proof by contradiction
        </div>
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.75rem,7.2vw,2.3rem)",fontWeight:800,
        color:pal.ink,lineHeight:1.2,letterSpacing:"-0.02em",marginBottom:"1rem"}}>
        To prove something is true,<br/>
        <span style={{color:pal.redT}}>assume it is false. Then watch reality break.</span>
      </div>

      {/* The theorem is the hero object, and the history sits in a card of
          its own rather than trailing the definition, so the logic of the
          technique, the result it produced and the legend about the ship are
          not three beats at one weight. */}
      {/* THE THREAD: one quiet line saying where the reader has just come from.
          Every chapter wears the same shape for it, so it reads as a hand-off
          rather than as the first sentence of the lesson. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.24rem,4vw,1.34rem)",
        fontWeight:500,color:pal.ink,lineHeight:1.6,
        marginTop:"0.75rem",marginBottom:"1rem",
        padding:"0.85rem 1rem",borderRadius:14,
        borderLeft:`5px solid ${pal.sand}`,
        background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>
        A direct proof walks forward from the hypothesis. Some claims hand you nothing to walk
        from: “no fraction equals √2” gives you no fraction to pick up. <b style={{color:pal.sandT,fontWeight:800}}>So you start from the opposite instead.</b>
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,
        color:pal.ink,lineHeight:1.5,marginBottom:"0.45rem"}}>
        Instead of proving P is true, assume P is false and show that assumption
        leads somewhere logically impossible.
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:600,color:pal.ink,
        lineHeight:1.65,marginBottom:"0.95rem"}}>
        Contradictions cannot exist, so the assumption was wrong, so P must be true.
      </div>

      <div style={{textAlign:"center",padding:"1.05rem 0.9rem",borderRadius:12,marginBottom:"0.9rem",
        border:`2px solid ${pal.pur}50`,background:dark?`${pal.pur}12`:`${pal.pur}07`}}>
        {/* "What IT proved" had no antecedent: nothing on the page had yet
            named a proof. This card points at the proof waiting under the
            control below, which is where √2 actually gets run. It used to
            point at "where this slide ends up", which names a slide and was
            not true of the ending either: the ending is the recap. */}
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
          letterSpacing:"0.12em",textTransform:"uppercase",color:pal.purT,marginBottom:"0.5rem"}}>
          The most famous one, and the proof waiting below
        </div>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"clamp(1.9rem,8vw,2.6rem)",fontWeight:800,
          color:pal.purT,lineHeight:1.15}}>
          √2 ≠ a/b
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
          lineHeight:1.65,marginTop:"0.5rem"}}>
          For no integers a and b. Not a hard fraction to find: no fraction at all.
        </div>
      </div>

      <div style={{display:"flex",gap:"0.7rem",alignItems:"flex-start",padding:"0.8rem 1rem",
        borderRadius:12,marginBottom:"1.1rem",
        background:dark?`${pal.gold}0e`:`${pal.gold}08`,border:`1.5px solid ${pal.gold}40`}}>
        <span style={{fontSize:"1.4rem",flexShrink:0}}>🏛️</span>
        {/* THE SAME STORY TWICE ON ONE SLIDE. The gated section below, under
            "Why this result was devastating", tells the Pythagorean school
            at length and has somewhere to put it. This card now says only
            what the reader needs here, which is that the result was a
            shock rather than a curiosity. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.7}}>
          This was not a technical nuisance when it was found. It broke something the Greeks
          believed about what numbers were, and the proof below is why they could not argue
          with it.
        </div>
      </div>
    </motion.div>

    {/* The first decision on the slide, before a word of technique. */}
    <div style={{borderRadius:12,overflow:"hidden",marginBottom:"0.6rem",
      border:`2px solid ${pal.pur}55`}}>
      <div style={{padding:"0.75rem 1rem",background:dark?`${pal.pur}12`:`${pal.pur}08`,
        borderBottom:`1.5px solid ${pal.pur}30`,
        fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,color:pal.purT}}>
        Before any technique: where would you start?
      </div>
      <div style={{padding:"0.9rem 1rem",background:dark?"rgba(0,0,0,0.12)":"#fff"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:700,
          color:pal.ink,lineHeight:1.5,marginBottom:"0.3rem"}}>
          No fraction squares to exactly 2.
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
          lineHeight:1.7,marginBottom:"0.75rem"}}>
          That is the claim. There are infinitely many fractions, so you cannot look at them
          one at a time. Pick the opening move.
        </div>
        <div style={{display:"flex",flexDirection:"column",gap:"0.5rem"}}>
          {[
            {t:"Test fractions, finer and finer, until one of them squares to 2",
             ok:false,col:pal.red,
             note:<>A search can run forever and prove nothing: 1.414², 1.4142², 1.41421² all
               land near 2 and none of them lands on it, and “I did not find one” is not
               “there is not one”. Infinitely many candidates cannot be ruled out one by one.</>},
            {t:"Suppose some fraction does square to 2, and see what that forces",
             ok:true,col:pal.teal,
             note:<>This is the move. The claim says no such thing exists, so it hands a direct
               proof <b>nothing to hold</b>: no object, no equation, no first line. Assuming the
               thing exists produces it out of thin air, with every property the claim said it
               would have, and now there is something to work on.</>},
            {t:"Find the largest fraction whose square is still below 2",
             ok:false,col:pal.red,
             note:<>There is no largest one, and even if there were, this answers a question
               nobody asked. The claim is about <b>every</b> fraction, so the proof has to be
               about an unnamed one, not a particular one.</>},
          ].map(({t,ok,col,note},i)=>{
            const decided=stratPick!==null, picked=stratPick===i
            return(
              <div key={i}>
                <motion.button disabled={decided}
                  onClick={()=>{if(stratPick===null){setStratPick(i);playSound(ok?"correct":"wrong")}}}
                  animate={picked&&!ok?{x:[0,-7,7,-5,5,0]}:{x:0}}
                  transition={{x:{duration:0.42}}}
                  whileHover={decided?{}:{y:-2,boxShadow:`0 6px 18px ${pal.pur}33`}}
                  whileTap={decided?{}:{scale:0.98}}
                  style={{width:"100%",textAlign:"left",cursor:decided?"default":"pointer",
                    borderRadius:12,padding:"0.7rem 0.9rem",boxSizing:"border-box",
                    border:`2px solid ${decided?(ok?col:pal.bdr):pal.pur+"55"}`,
                    opacity:decided&&!ok&&!picked?0.55:1,
                    background:decided
                      ?(ok?(dark?`${col}18`:`${col}0d`):(dark?"rgba(0,0,0,0.2)":"#fff"))
                      :(dark?`${pal.pur}0e`:`${pal.pur}07`),
                    fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:600,
                    color:pal.ink,lineHeight:1.6}}>
                  {decided&&<span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",
                    fontWeight:800,letterSpacing:"0.06em",textTransform:"uppercase",
                    color:TXT(ok?col:pal.ink2, dark),display:"block",marginBottom:"0.2rem"}}>
                    {ok?"the opening move":"not this one"}
                  </span>}
                  {t}
                </motion.button>
                {decided&&<motion.div initial={{opacity:0,y:4}} animate={{opacity:1,y:0}}
                  transition={{delay:0.1+i*0.06}}
                  style={{margin:"0.35rem 0 0.1rem",padding:"0.6rem 0.9rem",borderRadius:12,
                    borderLeft:`4px solid ${col}`,background:dark?`${col}12`:`${col}09`,
                    fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
                    lineHeight:1.65}}>{note}</motion.div>}
              </div>
            )
          })}
        </div>
      </div>
    </div>

    {/* Step 0, now the DEBRIEF of the choice above rather than the lecture
        that preceded it: the same four logic rows and the same criterion,
        read by somebody who has already committed to an opening move. */}
    {stratPick!==null&&<motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}>
    {/* Step 0: the logic of contradiction */}
    <div style={{borderRadius:12,overflow:"hidden",marginBottom:"0.6rem",
      border:`2px solid ${pal.red}${step>=1?"70":"35"}`}}>
      <div style={{padding:"0.75rem 1rem",
        background:dark?"rgba(180,30,20,0.12)":"rgba(180,30,20,0.11)",
        borderBottom:`1.5px solid rgba(180,30,20,0.25)`,
        fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,color:pal.redT}}>
        How contradiction works, the logic
      </div>
      <div style={{padding:"0.9rem 1rem",background:dark?"rgba(0,0,0,0.12)":"#fff",
        display:"flex",flexDirection:"column",gap:"0.55rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.72}}>
          In logic: if a statement P leads to a contradiction, then P must be false.
          This is called <em>reductio ad absurdum</em>, <i>reduction to the absurd</i>,
          and it is the oldest proof technique anyone still uses by name.
        </div>
        <div style={{display:"flex",flexDirection:"column",gap:"0.35rem"}}>
          {[
            {label:"You want to prove",col:pal.blue,t:"Q is true"},
            {label:"Assume instead",col:pal.red,t:"¬Q (Q is false)"},
            {label:"Derive",col:pal.gold,t:"a contradiction, something that cannot be true"},
            {label:"Conclude",col:pal.teal,t:"since ¬Q leads to absurdity, Q must be true ∎"},
          ].map(({label,col,t})=>(
            <div key={label} className="kaus-sidelabel" style={{display:"flex",gap:"0.75rem",alignItems:"center",
              padding:"0.5rem 0.85rem",borderRadius:9,
              background:dark?`${col}0c`:`${col}08`,
              border:`1px solid ${col}28`}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",
                fontWeight:800,color:TXT(col, dark),flexShrink:0,width:118}}>{label}</div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:600,
                color:pal.ink,lineHeight:1.6}}>{t}</div>
            </div>
          ))}
        </div>
        {/* A technique exists because a particular SHAPE of claim makes it
            the natural move, and saying so turns four techniques into one
            decision. Teaching the mechanics without the criterion leaves a
            reader able to follow the √2 proof and unable to pick the method
            on a claim they have not seen. The criterion is concrete and
            checkable: when the claim says something does NOT exist, forward
            reasoning has no object to work on, and negation is precisely what
            hands you one. That also makes the negation rules from the
            language slide pay off where they were introduced to pay off. */}
        <div style={{borderRadius:12,overflow:"hidden",marginTop:"0.25rem",
          border:`2px solid ${pal.gold}50`}}>
          <div style={{padding:"0.7rem 1rem",background:dark?`${pal.gold}14`:`${pal.gold}09`,
            borderBottom:`1.5px solid ${pal.gold}30`,fontFamily:"'DM Mono',monospace",
            fontSize:"1.12rem",fontWeight:800,letterSpacing:"0.06em",color:pal.goldT}}>
            When contradiction is the natural move
          </div>
          <div style={{padding:"1rem",background:dark?"rgba(0,0,0,0.15)":"#fff"}}>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:700,
              color:pal.ink,lineHeight:1.45,marginBottom:"0.75rem"}}>
              Reach for it when the claim says{" "}
              <span style={{color:pal.goldT}}>no such thing exists</span>.
            </div>
            {/* This paragraph stops at its first clause. The "now you own:"
                line under every example below it and the closing line of the
                block state the same trade, and each of those adds something
                this one does not: the concrete object and the symbolic rule.
                ITS SECOND SENTENCE WENT THE SAME WAY, for the same reason one
                level up: "Negating it produces the object out of thin air,
                complete with every property the claim said it would need" is
                word for word the second half of the note on the correct
                option a hundred lines above, on this same slide, and it is
                also precisely what the three rows directly below show with
                an actual object in each one. Said here it is a promise; said
                by the rows it is a demonstration. */}
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
              lineHeight:1.75,marginBottom:"0.85rem"}}>
              A claim of non-existence gives a direct proof <b style={{color:pal.goldT}}>nothing to
              hold</b>: no object, so no equation, so no first line.
            </div>
            <div style={{display:"flex",flexDirection:"column",gap:"0.45rem"}}>
              {[
                {claim:"√2 is irrational",neg:"suppose √2 = a/b, fully reduced",
                 got:"two integers and a shared-factor rule to break"},
                {claim:"There are infinitely many primes",neg:"suppose the list p₁ … pₙ is all of them",
                 got:"a finite list you can multiply together"},
                {claim:"No rational number squares to 3",neg:"suppose some a/b does",
                 got:"an equation a² = 3b² to chase"},
              ].map(({claim,neg,got},i)=>(
                <motion.div key={i} initial={{opacity:0,x:-8}} animate={{opacity:1,x:0}}
                  transition={{delay:0.1+i*0.09,type:"spring",stiffness:260}}
                  style={{borderRadius:12,padding:"0.7rem 0.9rem",
                    border:`1.5px solid ${pal.pur}40`,background:dark?`${pal.pur}0c`:`${pal.pur}06`}}>
                  {/* Claim, arrow and negation used to be three items in one
                      wrapping row, so where the arrow landed was decided by
                      how far the claim happened to reach: trailing the title
                      on the short one, alone on a line of its own under the
                      two-line one, leading the second line on the third. The
                      claim takes its own line now and the arrow leads the
                      negation under it, which is the same shape in all three
                      and leaves the arrow nothing to be stranded by. */}
                  <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,
                    color:pal.ink2,lineHeight:1.4}}>{claim}</div>
                  <div style={{display:"flex",gap:"0.5rem",alignItems:"baseline",
                    marginTop:"0.15rem"}}>
                    <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",
                      fontWeight:800,color:pal.purT,flexShrink:0}}>→</span>
                    <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,
                      color:pal.purT,lineHeight:1.4}}>{neg}</span>
                  </div>
                  <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink2,
                    lineHeight:1.6,marginTop:"0.25rem"}}>
                    now you own: {got}
                  </div>
                </motion.div>
              ))}
            </div>
            <div style={{marginTop:"0.85rem",fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
              color:pal.ink,lineHeight:1.72}}>
              Same pattern every time, and it is the negation rule from the language slide doing
              the work: <b style={{color:pal.tealT}}>¬(∃x: P(x))</b> is what you are proving, so{" "}
              <b style={{color:pal.tealT}}>∃x: P(x)</b> is what you assume, and the x it gives you
              is your first line.
            </div>
            <div style={{marginTop:"0.5rem"}}>
              <ExBeats dark={dark} accent={pal.blue} beats={[
                {k:"One warning worth carrying", read:<>A contradiction proof can close a question
                  without ever handing you the object the question was about.</>},
                {k:"Which half it settles", read:<><strong style={{color:pal.blueT}}><i>no such
                  thing exists</i> gets settled; <i>here is one, and here is how to build it</i>{" "}
                  does not</strong>, which is why mathematicians reach for a direct proof when one
                  is available.</>},
              ]}/>
            </div>
          </div>
        </div>

        {/* STAYS, MARKED SPENT. This used to be {step===0&&…}, so the control
            vanished the instant it was pressed. */}
        {step>0 ? (
          <div style={{width:"100%",padding:"0.7rem",borderRadius:12,boxSizing:"border-box",
            border:`2px solid ${pal.red}`,background:dark?`${pal.red}18`:`${pal.red}0c`,
            color:TXT(pal.red, dark),fontFamily:"'Fraunces',serif",textAlign:"center",
            fontSize:"1.03rem",fontWeight:700,marginTop:"0.3rem"}}>✓ Run the proof that broke Greek mathematics</div>
        ) : (
          <motion.button whileHover={{scale:1.02,y:-1}} whileTap={{scale:0.97}}
            onClick={()=>setStep(1)}
            style={{width:"100%",padding:"0.75rem",borderRadius:12,border:"none",cursor:"pointer",
              background:pal.redF,color:"#fff",fontFamily:"'Fraunces',serif",
              fontSize:"1.12rem",fontWeight:700,marginTop:"0.3rem"}}>
            Run the proof that broke Greek mathematics →
          </motion.button>
        )}
      </div>
    </div>
    </motion.div>}

    {/* Step 1: the √2 proof, step by step */}
    {step>=1&&<motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}>
    <div style={{borderRadius:12,overflow:"hidden",marginBottom:"0.6rem",
      border:`2px solid ${pal.pur}50`}}>
      <div style={{padding:"0.75rem 1rem",
        background:dark?`${pal.pur}12`:`${pal.pur}08`,
        borderBottom:`1.5px solid ${pal.pur}28`,
        fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,color:pal.purT}}>
        Proving √2 is irrational
      </div>
      <div style={{padding:"0.9rem 1rem",background:dark?"rgba(0,0,0,0.12)":"#fff",
        display:"flex",flexDirection:"column",gap:"0.35rem"}}>
        {/* The claim being attacked, plus a two word pill, rather than two
            lines of stage direction. */}
        <div style={{textAlign:"center",marginBottom:"0.35rem"}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:700,
            color:pal.ink,lineHeight:1.4}}>
            Suppose <span style={{color:pal.purT,fontWeight:800}}>√2 = a/b</span>. Watch what breaks.
          </div>
          <div style={{display:"inline-flex",alignItems:"center",gap:"0.5rem",marginTop:"0.6rem",
            fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
            letterSpacing:"0.08em",textTransform:"uppercase",color:pal.purT,
            background:dark?`${pal.pur}22`:`${pal.pur}12`,border:`1.5px solid ${pal.pur}`,
            borderRadius:20,padding:"0.42rem 1rem"}}>
            <motion.span animate={{x:[0,4,0]}} transition={{duration:1.5,repeat:Infinity,ease:"easeInOut"}}
              style={{display:"inline-block"}}>▸</motion.span>
            Pick each move
          </div>
        </div>
        {/* `prove` because the slide has already asserted √2 ≠ a/b as a
            finished result; this is the reader checking it rather than taking
            it on trust. */}
        <DecisionProof dark={dark} pal={pal} steps={sqrtSteps} accent={pal.pur}
          flavour="prove" topic="√2 is irrational"
          correctMsgRef={sharedCorrectRef} wrongMsgRef={sharedWrongRef}
          onAllDone={step===1&&<OpensNext onFire={()=>setStep(2)}/>}/>
      </div>
    </div>
    </motion.div>}

    {/* Step 2: why this matters */}
    {step>=2&&<motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}>
    <div style={{borderRadius:12,overflow:"hidden",marginBottom:"0.85rem",
      border:`2px solid ${pal.blue}45`}}>
      <div style={{padding:"0.75rem 1rem",
        background:dark?"linear-gradient(135deg,#0a0818,#12102a)":"linear-gradient(135deg,#f0eeff,#dcd8ff)",
        borderBottom:`1.5px solid ${pal.blue}28`,
        fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,color:pal.blueT}}>
        Why this result was devastating
      </div>
      <div style={{padding:"0.9rem 1rem",background:dark?"#0e0c18":"#fafaff",
        display:"flex",flexDirection:"column",gap:"0.55rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.72}}>
          The Pythagorean school believed that all of reality could be described
          by ratios of whole numbers. “All is number,” Pythagoras said,
          and by “number” he meant integers and their ratios.
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.72}}>
          √2 appears naturally: it is the diagonal of a unit square, a physical length
          that exists in the world and can be measured with a ruler.
          But this proof shows it cannot be expressed as any fraction.{" "}
          <strong style={{color:pal.goldT}}>It is a number that fits nowhere in their entire worldview</strong>.
        </div>
        {/* Hero line, three short verdicts as chips, and the concession that
            makes the point land kept underneath at supporting weight, so the
            sentence carrying the whole slide is not the last four words of
            five uniform lines. */}
        <div style={{padding:"1rem 1.05rem",borderRadius:12,
          background:dark?`${pal.teal}0e`:`${pal.teal}08`,borderLeft:`4px solid ${pal.teal}`}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",fontWeight:700,
            color:pal.ink,lineHeight:1.4,marginBottom:"0.65rem"}}>
            It left <span style={{color:pal.tealT}}>no escape</span>.
          </div>
          <div style={{display:"flex",gap:"0.4rem",flexWrap:"wrap",marginBottom:"0.7rem"}}>
            {["You cannot argue with it","You cannot find the flaw","You can only accept it"].map((t,i)=>(
              <motion.span key={i} initial={{opacity:0,scale:0.9}} animate={{opacity:1,scale:1}}
                transition={{delay:0.12+i*0.1,type:"spring",stiffness:300}}
                style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
                  padding:"0.4rem 0.85rem",borderRadius:999,fontWeight:600,
                  border:`1.5px solid ${pal.teal}55`,background:dark?`${pal.teal}12`:`${pal.teal}0a`}}>
                {t}
              </motion.span>
            ))}
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.72}}>
            If you accept the rules of logic, you must accept the conclusion, even when it
            destroys your entire philosophy of mathematics.
            <strong style={{color:pal.tealT}}> That is what proof does.</strong>
          </div>
        </div>
      </div>
    </div>
    </motion.div>}

    {/* `listen` because the material is entirely what the reader has just
        done, nine steps ago, and nothing new is introduced. Asking what ¬Q
        is for would have been a rerun: the step note at the top of the
        wizard already says it hands the assumption a rope and waits. What
        the nine steps imply and never state is which of them is load
        bearing, and the shortest way to find out is to run them on a number
        where the conclusion has to be false.
        Option balance: each option names one line of the argument and says
        what happens to it, so the correct one is not pickable on shape. The
        two substitutions side by side are the ExSteps below, which is where
        the working belongs. */}
    {step>=2&&<MCQ dark={dark} correctMsgRef={sharedCorrectRef} wrongMsgRef={sharedWrongRef}
      topic="Where the argument actually bites"
      flavour="listen"
      coachTip="Every step you committed is still on the screen above. One of them produced a second conclusion out of the first, and that is the one to re-run."
      q="Take the same nine steps and put √4 where √2 was. Every line survives until one of them stops being forced. Which?"
      options={[
        "a² = 4b² still makes a even, but it no longer makes b even, so the reduced fraction is never contradicted.",
        "√4 is a whole number, so it cannot be written as a fraction in lowest terms and the proof never opens.",
        "a² = 4b² is no longer an equation between integers, so squaring both sides stops being legal.",
      ]}
      wrongNotes={[
        null,
        "2 is 2/1, a fraction in lowest terms. The proof opens perfectly well on √4, and what gives way is further down.",
        "It is still an equation between integers: a and b are whole numbers and squaring them is still legal. Every line stays legal, and one of them stops being forced.",
      ]}
      correct={0}
      explanation={<>
        <ExSteps dark={dark} accent={pal.gold} steps={[
          <>With 2: <strong>a² = 2b²</strong> makes a even, so a = 2k and <strong>4k² = 2b²</strong>,
            which is <strong>b² = 2k²</strong>. Dividing by the 2 left one behind on the other side,
            and that is what makes b even too.</>,
          <>With 4: <strong>a² = 4b²</strong> makes a even, so a = 2k and <strong>4k² = 4b²</strong>,
            which is <strong>k² = b²</strong>. Nothing is left over, and b is free to be odd.</>,
          <>So the contradiction never arrives, which is exactly right: <strong>√4 = 2/1</strong> is
            a reduced fraction and nothing should have ruled it out.</>,
        ]}/>
        <ExNote dark={dark} accent={pal.gold} label="What the proof was really about">
          Not square roots. The prime <strong>2</strong>. The same nine lines close on √3 and on
          √5 and say nothing whatever about √4 or √9.
        </ExNote>
      </>}
      takeaway={<>A proof that works is worth re-running on a case where it must break, because the line that gives way is the line carrying the real hypothesis. Here it is the step that turns “a is even” into “b is even”, and it needs the multiplier to be prime.</>}
      hint="Go to the turning point: a² = 2b² forces a even, you substitute a = 2k, and a factor of 2 lands back on the b side. Do that substitution again with a 4 in place of the 2 and see what is left on each side."
      onAnswer={v=>{if(v){pi.clearWrong();setAns(true)}else{pi.bumpWrong("√4 = 2/1 is a perfectly reduced fraction, so the proof is right to fail here. The question is which single line lets it.")}}}
    />}

    {ans&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(68,51,204,0.1)":"rgba(68,51,204,0.11)",
        border:`1.5px solid ${pal.blue}`,fontFamily:"'Fraunces',serif",
        fontSize:"1.3rem",color:pal.ink,lineHeight:1.72}}>
        Proof by contradiction: assume ¬Q, derive an impossibility (↯), conclude Q. Reach for it
        when the claim says <strong style={{color:pal.purT}}>no such thing exists</strong>, because
        negating it is what puts the object in your hands in the first place.{" "}
        <span style={{fontWeight:700}}>The assumption is never a belief, it is bait.</span>
      </div>
      <Badge dark={dark} label="contradiction · reductio ad absurdum · ¬Q · ↯ · irrational numbers"/>
      <SlideVerdict dark={dark}/>
      <Next dark={dark} onClick={next} label="Two steps, infinite conclusions →"/>
    </motion.div>}
  </>
}

// Slide 5: mathematical induction
// ── Does it nest? ───────────────────────────────────────────────────────────
// TWO COLUMNS OF ANSWERS STOOD HERE, three claims under "nests, so
// induction fits" and three under "does not nest, look elsewhere". The
// test the slide has just taught is a decision, and a decision read off a
// list is not a decision at all: the reader agrees with six verdicts and
// has never once applied the rule. Same six claims, same two verdicts,
// and the reader makes the call first. The reason lands on the press, and
// it is the reason the slide already gave: does the case n+1 contain the
// case n, or is there no n to contain anything.
const NEST_CASES = [
  { claim:"1 + 2 + … + n", nests:true,
    why:"The (k+1) case is the k case with one term stuck on the end." },
  { claim:"√2 is irrational", nests:false,
    why:"There is no n anywhere in it. Nothing to step from, nothing to step to." },
  { claim:"a sequence defined by a recurrence", nests:true,
    why:"Each term is built out of the one before it, which is the step, handed over." },
  { claim:"there is no largest prime", nests:false,
    why:"Nothing grows by one here. The claim is about all of them at once." },
  { claim:"n objects, each built from n−1", nests:true,
    why:"The n−1 case is sitting inside the n case, by construction." },
  { claim:"|n| ≥ 0 for every n", nests:false,
    why:"One argument per sign, not one per step. Nothing nests." },
]
function NestSort({ dark }){
  const pal = P(dark)
  const [said, setSaid] = useState({})
  const done = Object.keys(said).length
  return <div style={{ marginTop:"0.2rem" }}>
    <div style={{ display:"flex", alignItems:"baseline", gap:"0.6rem", flexWrap:"wrap",
      marginBottom:"0.5rem" }}>
      <div style={{ fontFamily:"'DM Mono',monospace", fontSize:"1.03rem", fontWeight:800,
        letterSpacing:"0.06em", textTransform:"uppercase", color:pal.purT }}>
        Your call, one at a time
      </div>
      <div style={{ fontFamily:"'DM Mono',monospace", fontSize:"0.95rem", fontWeight:700,
        color:pal.ink2 }}>{done} of {NEST_CASES.length}</div>
    </div>
    <div style={{ display:"flex", flexDirection:"column", gap:"0.45rem" }}>
      {NEST_CASES.map((c, i) => {
        const gave = said[i]
        const right = gave !== undefined && gave === c.nests
        const col = gave === undefined ? pal.bdr : right ? pal.teal : pal.red
        return <div key={i} style={{ borderRadius:12, padding:"0.7rem 0.85rem",
          border:`2px solid ${col}${gave === undefined ? "" : "aa"}`,
          background: gave === undefined ? "transparent"
            : dark ? `${right ? pal.teal : pal.red}12` : `${right ? pal.teal : pal.red}08` }}>
          <div style={{ fontFamily:"'Fraunces',serif", fontSize:"1.25rem", fontWeight:700,
            color:pal.ink, lineHeight:1.4, marginBottom:"0.45rem" }}>{c.claim}</div>
          {gave === undefined ? (
            <div style={{ display:"flex", gap:"0.45rem", flexWrap:"wrap" }}>
              {[true, false].map(v => (
                <motion.button key={String(v)} type="button" whileTap={{ scale:0.95 }}
                  onClick={() => setSaid(o => ({ ...o, [i]: v }))}
                  style={{ minHeight:44, padding:"0.4rem 0.95rem", borderRadius:999,
                    cursor:"pointer", fontFamily:"'DM Mono',monospace", fontSize:"1.02rem",
                    fontWeight:800, color:pal.ink,
                    border:`1.5px solid ${v ? pal.teal : pal.red}`,
                    background: dark ? `${v ? pal.teal : pal.red}14` : `${v ? pal.teal : pal.red}09` }}>
                  {v ? "it nests" : "it does not"}
                </motion.button>
              ))}
            </div>
          ) : (
            <div>
              <div style={{ fontFamily:"'DM Mono',monospace", fontSize:"1rem", fontWeight:800,
                letterSpacing:"0.04em", textTransform:"uppercase",
                color:TXT(right ? pal.teal : pal.red, dark), marginBottom:"0.2rem" }}>
                {/* A wrong call on a claim that DOES nest would otherwise
                    print "yes, it nests" in the red of a miss. The verdict
                    says which way it went; the opening word says whether
                    the reader got there. */}
                {right ? "yes" : "not quite"}, it {c.nests ? "nests" : "does not nest"}
              </div>
              <div style={{ fontFamily:"'Fraunces',serif", fontSize:"1.18rem", color:pal.ink,
                lineHeight:1.6 }}>{c.why}</div>
            </div>
          )}
        </div>
      })}
    </div>
  </div>
}

function PR_S5({next,dark}){
  const tally = useSlideTallies()
  const pal=P(dark)
  // ONE anti-repeat ref pair shared by every answerable thing on this slide,
  // so two questions answered back to back can never land on the identical
  // coach reaction line.
  const sharedCorrectRef=useRef(-1)
  const sharedWrongRef=useRef(-1)
  const[step,setStep]=useState(0)
  const[n,setN]=useState(4)
  const[showMirror,setShowMirror]=useState(false)
  // The second row is gated on a commitment, not on a reveal button: the
  // column total IS the trick this picture exists to show, so it is asked
  // before the row is drawn.
  const[mirrorWrong,setMirrorWrong]=useState(()=>new Set())
  // Dealt once per mount, like every option list in the app. `mirrorWrong` and
  // the correctness test both read the index in the source array, so the deal
  // moves the position on screen only.
  const[dealMirror]=useState(()=>{const idx=[0,1,2];for(let i=2;i>0;i--){const j=Math.floor(Math.random()*(i+1));[idx[i],idx[j]]=[idx[j],idx[i]]};return idx})
  const[dominoDone,setDominoDone]=useState(false)
  const[dominoTried,setDominoTried]=useState(false)
  const[ans,setAns]=useState(null)
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",9000)},[])

  // Triangular-number visualisation: n rows of dots
  function gaussSum(k){return k*(k+1)/2}

  const gaussSteps=[
    {label:"Base case",phase:"Setup",
     prompt:"Check the base case yourself: does the formula hold at n = 1?",
     options:["Yes, left side = 1, right side = 1(1+1)/2 = 1. They match.",
              "No, the two sides give different values at n=1.",
              "The formula only starts making sense at n=2."],
     correct:0,
     wrongNotes:[
      null,
      "Work both sides out: the left is just 1, and 1(1+1)/2 is 2/2, which is 1 as well.",
      "The formula is stated from n = 1, and it holds there. A base case that gets skipped is exactly how a false formula slips through.",
     ],
     text:"n = 1: the left side is just 1. The right side is 1(1+1)/2 = 1. ✓"},
    {label:"Assume (IH)",phase:"Setup",
     prompt:"State the inductive hypothesis precisely: what do you actually get to assume for n = k?",
     options:["The formula holds for every n simultaneously.",
              "1 + 2 + ... + k = k(k+1)/2, for an arbitrary k.",
              "k itself must be even."],
     correct:1,
     wrongNotes:[
      "That is the thing being proved, so assuming it proves nothing at all. The hypothesis is about ONE arbitrary k.",
      null,
      "Nothing in the claim mentions parity. The hypothesis is the formula at k, and k is any positive integer.",
     ],
     text:<>Suppose the formula holds for n = k: <strong>1 + 2 + ... + k = k(k+1)/2.</strong>{" "}
       This is the inductive hypothesis. We do not prove it, we assume it for a k we never pin down, and that is the point: what gets proved is that ANY k hands the claim on to k+1.</>},
    {label:"Prove n = k+1",phase:"Argument",
     prompt:"Using the IH, what’s the first move to reach the k+1 case?",
     options:["Add the new term (k+1) to both sides of the k-case sum.",
              "Multiply both sides of the IH by (k+1).",
              "Replace k with k+1 everywhere and assume the equation still holds."],
     correct:0,
     wrongNotes:[
      null,
      "Multiplying changes what the sum IS. Going from k to k+1 means one more term is added on the end, not that everything gets scaled.",
      "That assumes the k+1 case, which is the very thing the step has to derive. The argument would be proving itself.",
     ],
     text:<>Goal: show that <strong>1 + 2 + ... + k + (k+1) = (k+1)(k+2)/2</strong>.
       <div style={{display:"flex",flexDirection:"column",gap:"0.05rem",marginTop:"0.5rem"}}>
         {[
           {expr:"[1+2+...+k] + (k+1)",note:"split off the new term"},
           {expr:"= k(k+1)/2 + (k+1)",note:"substitute using the inductive hypothesis, the one place IH is used"},
           {expr:"= (k(k+1) + 2(k+1)) / 2",note:"common denominator, so the two pieces combine"},
           {expr:"= (k+1)(k+2) / 2  ✓",note:"factor (k+1) out, exactly the target formula"},
         ].map((s,i)=>(
           <div key={i} style={{padding:"0.28rem 0",borderTop:i>0?`1px dashed ${pal.blue}25`:"none"}}>
             <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:800,color:pal.ink}}>{s.expr}</div>
             <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontStyle:"italic",color:pal.ink2,lineHeight:1.6}}>{s.note}</div>
           </div>
         ))}
       </div></>},
    {label:"Conclude",phase:"Conclusion",
     prompt:"The base case holds, and k true forces k+1 true. What can you now conclude?",
     options:["It holds for all positive integers n, by induction.",
              "It holds only up to whatever n we’ve explicitly checked.",
              "We would still need to verify several more values to be sure."],
     correct:0,
     wrongNotes:[
      null,
      "The checking stopped at 1, and the step carries it from each n to the next for ever. That chain is what induction is for.",
      "Every further value is already reached: 1 is proved, and the step takes 1 to 2, 2 to 3, and on with no end.",
     ],
     // What makes induction startling is that a machine was built and one
     // case was checked, so that is what the closing line says, rather than
     // restating the two parts in the order the definition lists them.
     text:"n = 1 is standing, and the inductive step is a machine that turns any standing case into the next one. Push the 1 into it and it never stops. It holds for every positive integer n, and you verified exactly one of them."},
  ]


  // Pi watched this question in silence before. A miss now brings a real
  // hand on the first attempt, because a second blind guess teaches nothing.
  const pi = useCoachCompanion({ dark, wrongThreshold: 1 })

  return<>
    <CoachTakeover {...pi.takeoverProps}/>
    <SlideIntro dark={dark} beats={[
      {mood:"thinking",eyebrow:"Coach Pi",
       text:"Two small steps, and infinitely many cases go down at once."},
      {mood:"thinking",eyebrow:"Coach Pi",
       text:"It feels illegal until you count. n = 1000 is the base case plus the step, 999 times. No case is ever reached by an infinite argument."},
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}}>
      <div className="kaus-eyebrow" style={{display:"flex",alignItems:"center",gap:"0.55rem",marginBottom:"1.3rem"}}>
        <div style={{width:"20px",height:"3px",borderRadius:"2px",background:pal.blue,flexShrink:0}}/>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,
          color:pal.blueT,textTransform:"uppercase",letterSpacing:"0.15em"}}>
          Mathematical induction
        </div>
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.75rem,7.2vw,2.3rem)",fontWeight:800,
        color:pal.ink,lineHeight:1.2,letterSpacing:"-0.02em",marginBottom:"1rem"}}>
        Two steps. Infinite conclusions.<br/>
        <span style={{color:pal.blueT}}>The domino argument.</span>
      </div>
      {/* Lead line, then the one sentence that connects the picture to the
          mathematics. The two steps themselves are cards below, so they are
          not restated here and the analogy is not told twice. */}
      {/* THE THREAD: one quiet line saying where the reader has just come from.
          Every chapter wears the same shape for it, so it reads as a hand-off
          rather than as the first sentence of the lesson. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.24rem,4vw,1.34rem)",
        fontWeight:500,color:pal.ink,lineHeight:1.6,
        marginTop:"0.75rem",marginBottom:"1rem",
        padding:"0.85rem 1rem",borderRadius:14,
        borderLeft:`5px solid ${pal.sand}`,
        background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>
        Contradiction settled a claim about one object, √2. Here is the tool for a claim about
        infinitely many of them at once.
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,
        color:pal.ink,lineHeight:1.5,marginBottom:"0.45rem"}}>
        An infinite row of dominoes falls if you can show two things: the first one falls,
        and any fallen domino knocks over the next.
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:600,color:pal.ink,
        lineHeight:1.7,marginBottom:"1.1rem"}}>
        {/* "TWO STEPS" WAS ON SCREEN FOUR TIMES BEFORE THE DOMINOES MOVED:
            in the subhead, in "the domino argument", here, and again as the
            heading of the card below. The one job this line has that none of
            the others do is carrying the argument from falling dominoes over
            to statements about integers, so that is all it says now. */}
        Induction is that argument, moved off the dominoes and onto statements about integers.
      </div>
    </motion.div>

    {/* Step 0: the two steps */}
    <div style={{borderRadius:12,overflow:"hidden",marginBottom:"0.6rem",
      border:`2px solid ${pal.blue}${step>=1?"70":"40"}`}}>
      <div style={{padding:"0.75rem 1rem",
        background:dark?"linear-gradient(135deg,#0a0818,#12102a)":"linear-gradient(135deg,#f0eeff,#dcd8ff)",
        borderBottom:`1.5px solid ${pal.blue}28`,
        fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,color:pal.blueT}}>
        The two steps of induction
      </div>
      <div style={{padding:"0.9rem 1rem",background:dark?"#0e0c18":"#fafaff",
        display:"flex",flexDirection:"column",gap:"0.5rem"}}>
        {/* flex:"1 1 180px" with minWidth:0, not minWidth:180: a flex item
            whose floor is wider than the column it sits in pushes past the
            frame instead of wrapping, which is how this row ran 9px off the
            side at 360. */}
        <div style={{display:"flex",gap:"0.4rem",flexWrap:"wrap"}}>
          {[
            {n:"Step 1",label:"Base case",col:pal.teal,
             what:"Prove the statement for the smallest n the claim actually covers, which is often n = 1 but not always.",
             domino:"Push the first domino."},
            {n:"Step 2",label:"Inductive step",col:pal.blue,
             what:"Assume the statement is true for some arbitrary n = k. Then prove it is true for n = k+1.",
             domino:"Show each domino knocks over the next."},
          ].map(({n:num,label,col,what,domino})=>(
            <div key={num} style={{flex:"1 1 180px",minWidth:0,borderRadius:12,overflow:"hidden",
              border:`2px solid ${col}45`}}>
              <div style={{padding:"0.55rem 0.9rem",background:dark?`${col}14`:`${col}09`,
                borderBottom:`1px solid ${col}28`}}>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",
                  fontWeight:800,color:TXT(col, dark),marginBottom:"0.15rem"}}>{num}</div>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.4rem",
                  fontWeight:800,color:pal.ink}}>{label}</div>
              </div>
              <div style={{padding:"0.65rem 0.9rem",background:dark?"rgba(0,0,0,0.12)":"#fff",
                display:"flex",flexDirection:"column",gap:"0.3rem"}}>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
                  color:pal.ink,lineHeight:1.65}}>{what}</div>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,
                  color:TXT(col, dark),fontStyle:"italic"}}>{domino}</div>
              </div>
            </div>
          ))}
        </div>
        {/* One question worth answering plus a pill, rather than three lines
            telling the user which buttons to press: the gates themselves
            pulse until one is touched, so the affordance is on the control
            and not in the sentence. */}
        <div style={{textAlign:"center",marginBottom:"0.1rem"}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,
            color:pal.ink,lineHeight:1.5}}>
            Skip one gate on purpose. How far does the chain get?
          </div>
          <div style={{display:"inline-flex",alignItems:"center",gap:"0.5rem",marginTop:"0.55rem",
            fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
            letterSpacing:"0.08em",textTransform:"uppercase",color:pal.goldT,
            background:dark?`${pal.gold}22`:`${pal.gold}12`,border:`1.5px solid ${pal.gold}`,
            borderRadius:20,padding:"0.42rem 1rem"}}>
            <motion.span animate={{scale:[1,1.2,1]}} transition={{duration:1.5,repeat:Infinity,ease:"easeInOut"}}
              style={{display:"inline-block"}}>⚡</motion.span>
            Try to break it
          </div>
        </div>
        <DominoRow dark={dark} pal={pal} onProven={()=>setDominoDone(true)} onInteract={()=>setDominoTried(true)}/>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.72,
          padding:"0.7rem 0.9rem",borderRadius:9,
          background:dark?`${pal.gold}0e`:`${pal.gold}08`,borderLeft:`3px solid ${pal.gold}`}}>
          The <strong style={{color:pal.goldT}}>inductive hypothesis</strong> looks like cheating
          and is not. You assume it for <em>one</em> k, then show that forces k+1. The base case
          starts the cascade.
        </div>

        {step===0&&(dominoTried
          ?<motion.button initial={{opacity:0}} animate={{opacity:1}}
            whileHover={{scale:1.02,y:-1}} whileTap={{scale:0.97}}
            onClick={()=>setStep(1)}
            style={{width:"100%",padding:"0.75rem",borderRadius:12,border:"none",cursor:"pointer",
              background:pal.blueF,color:"#fff",fontFamily:"'Fraunces',serif",
              fontSize:"1.12rem",fontWeight:700,boxShadow:`0 4px 14px ${pal.blue}44`}}>
            {dominoDone?"Prove the Gauss formula together →":"Continue anyway →"}
          </motion.button>
          :<div style={{textAlign:"center",fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
            color:pal.ink2,padding:"0.4rem"}}>
            Push the chain with any combination of gates, whenever you’re ready.
          </div>)}
      </div>
    </div>

    {/* Step 1: the visualisation, then the proof */}
    {step>=1&&<motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}>
    <div style={{borderRadius:12,overflow:"hidden",marginBottom:"0.6rem",
      border:`2px solid ${pal.teal}${step>=2?"70":"40"}`}}>
      <div style={{padding:"0.75rem 1rem",
        background:dark?`${pal.teal}10`:`${pal.teal}07`,
        borderBottom:`1.5px solid ${pal.teal}28`,
        fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,color:pal.tealT}}>
        The Gauss sum
      </div>
      <div style={{padding:"0.9rem 1rem",background:dark?"rgba(0,0,0,0.12)":"#fff",
        display:"flex",flexDirection:"column",gap:"0.55rem"}}>
        {/* The claim is the hero, with the live n inside it and a spring pop
            on every change, and the instruction is two words on a pill above
            the selector, so the claim is not a small line in a card header
            while the stage direction sits at body size below it. */}
        <div style={{textAlign:"center",marginBottom:"0.15rem"}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
            letterSpacing:"0.12em",textTransform:"uppercase",color:pal.tealT,marginBottom:"0.4rem"}}>
            Claim
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.75rem,7.2vw,2.3rem)",fontWeight:700,
            color:pal.ink,lineHeight:1.3,letterSpacing:"-0.015em"}}>
            1 + 2 + … + <motion.span key={n} initial={{scale:1.3}} animate={{scale:1}}
              transition={{type:"spring",stiffness:420,damping:17}}
              style={{display:"inline-block",color:pal.tealT,fontWeight:800}}>{n}</motion.span>
            {" = "}
            <motion.span key={`s${n}`} initial={{scale:1.3}} animate={{scale:1}}
              transition={{type:"spring",stiffness:420,damping:17}}
              style={{display:"inline-block",color:pal.tealT,fontWeight:800}}>{gaussSum(n)}</motion.span>
          </div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:700,
            color:pal.ink2,marginTop:"0.3rem"}}>
            n(n+1)/2
          </div>
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.7}}>
          Gauss allegedly did this in seconds as a schoolboy, not by adding, but by noticing
          a shortcut.
        </div>

        {/* n selector */}
        <div style={{display:"flex",gap:"0.5rem",flexWrap:"wrap",alignItems:"center",marginBottom:"0.2rem"}}>
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
            letterSpacing:"0.08em",textTransform:"uppercase",color:pal.tealT,
            background:dark?`${pal.teal}22`:`${pal.teal}12`,border:`1.5px solid ${pal.teal}`,
            borderRadius:20,padding:"0.35rem 0.85rem"}}>
            Pick an n
          </span>
          {[3,4,5,6,7].map(k=>(
            <motion.button key={k} whileHover={{scale:1.06,y:-1}} whileTap={{scale:0.93}}
              onClick={()=>{setN(k);setShowMirror(false);setMirrorWrong(new Set())}}
              style={{padding:"0.45rem 0.8rem",borderRadius:6,cursor:"pointer",
                fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:n===k?800:500,
                background:n===k?pal.tealF:(dark?"rgba(255,255,255,0.07)":"rgba(0,0,0,0.05)"),
                color:TXT(n===k?"#fff":pal.ink, dark),border:`1.5px solid ${n===k?pal.teal:pal.bdr}`}}>
              {k}
            </motion.button>
          ))}
        </div>

        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink2,lineHeight:1.65}}>
          Here is the sequence 1 to {n}, one number per column:
        </div>

        {/* Column pairing: write the same numbers backwards directly
            underneath. Every column then adds to the same total, n+1. */}
        <div style={{padding:"1rem",borderRadius:12,
          background:dark?"rgba(0,0,0,0.2)":"rgba(0,0,0,0.03)",
          border:`1px solid ${pal.bdr}`,overflowX:"auto"}}>
          <div style={{display:"flex",gap:"9px",justifyContent:"center"}}>
            {Array.from({length:n},(_,i)=>(
              <div key={i} style={{display:"flex",flexDirection:"column",
                alignItems:"center",gap:"5px"}}>
                <div style={{width:40,height:40,borderRadius:6,display:"flex",
                  alignItems:"center",justifyContent:"center",background:pal.tealF,
                  color:"#fff",fontFamily:"'DM Mono',monospace",fontWeight:800,
                  fontSize:"1.3rem"}}>{i+1}</div>
                {showMirror&&<motion.div initial={{opacity:0,y:-8}} animate={{opacity:1,y:0}}
                  transition={{delay:i*0.06}}
                  style={{width:40,height:40,borderRadius:6,display:"flex",
                    alignItems:"center",justifyContent:"center",background:pal.blueF,
                    color:"#fff",fontFamily:"'DM Mono',monospace",fontWeight:800,
                    fontSize:"1.3rem"}}>{n-i}</motion.div>}
                {/* The column total is the invariant the reader was just
                    asked to predict and the one live value in the picture, so
                    it is not set smaller than the digits it totals. */}
                {showMirror&&<motion.div initial={{opacity:0}} animate={{opacity:1}}
                  transition={{delay:i*0.06+0.3}}
                  style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:800,
                    color:pal.goldT,borderTop:`1.5px dashed ${pal.gold}70`,paddingTop:"4px",
                    width:40,textAlign:"center"}}>
                  = {n+1}
                </motion.div>}
              </div>
            ))}
          </div>
        </div>

        {!showMirror
          ?<div style={{borderRadius:12,padding:"0.85rem 1rem",
            border:`2px solid ${pal.blue}50`,background:dark?`${pal.blue}0e`:`${pal.blue}07`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
              letterSpacing:"0.12em",textTransform:"uppercase",color:pal.blueT,marginBottom:"0.35rem"}}>
              Before you look
            </div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:700,
              color:pal.ink,lineHeight:1.6,marginBottom:"0.65rem"}}>
              Write the same row backwards underneath, so 1 lands under {n} and {n} lands under 1.
              What happens to the <span style={{color:pal.blueT}}>column totals</span>?
            </div>
            <div style={{display:"flex",flexDirection:"column",gap:"0.4rem"}}>
              {dealMirror.map(oi=>{
                const opt=["They are all different: the columns have nothing in common.",
                  "Every column gives the same total, n + 1.",
                  "They climb by one as you move right, just as the top row does."][oi]
                const bad=mirrorWrong.has(oi)
                return(
                  <motion.button key={oi} disabled={bad}
                    whileHover={bad?{}:{x:4,borderColor:pal.blue,boxShadow:`0 3px 12px ${pal.blue}22`}}
                    whileTap={bad?{}:{scale:0.98}}
                    onClick={()=>{
                      tally.mark("mirror", oi===1)
                      if(oi===1){playSound("correct");setShowMirror(true)}
                      else{playSound("wrong");setMirrorWrong(w=>new Set([...w,oi]))}
                    }}
                    style={{textAlign:"left",padding:"0.65rem 0.9rem",borderRadius:9,
                      border:`1.5px solid ${bad?"#c8382060":`${pal.blue}45`}`,
                      background:bad
                        ?(dark?"rgba(200,56,32,0.1)":"rgba(200,56,32,0.11)")
                        :(dark?"rgba(0,0,0,0.22)":"#fff"),
                      color:TXT(bad?pal.ink2:pal.ink, dark),fontFamily:"'Fraunces',serif",
                      fontSize:"1.2rem",lineHeight:1.55,
                      cursor:bad?"default":"pointer",opacity:bad?0.65:1}}>
                    {bad&&<span style={{color:TXT("#c83820", dark),fontWeight:700}}>✗ </span>}
                    {opt}
                  </motion.button>
                )
              })}
            </div>
            {mirrorWrong.size>0&&<motion.div initial={{opacity:0,y:4}} animate={{opacity:1,y:0}}
              style={{marginTop:"0.55rem",fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
                color:pal.ink2,lineHeight:1.65}}>
              Do two of them by hand first: the leftmost column is 1 and {n}, the rightmost is {n} and 1.
            </motion.div>}
          </div>
          :<motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
            transition={{delay:n*0.06+0.45}}
            style={{padding:"0.8rem 0.95rem",borderRadius:9,
              background:dark?`${pal.gold}0e`:`${pal.gold}08`,borderLeft:`3px solid ${pal.gold}`}}>
            {/* The pairing argument is four moves and it was one block.
                Numbered, the reader can check each number against the grid
                above before taking the next one. */}
            <StepChain dark={dark} col={pal.gold} bare steps={[
              <>Exactly: every column adds to{" "}
                <strong style={{color:pal.goldT}}>n + 1 = {n+1}</strong>, and it has to, because
                moving one column right adds 1 to the top row and takes 1 off the bottom row.</>,
              <>There are <strong>{n}</strong> columns, so the two rows together add up to{" "}
                <strong style={{color:pal.blueT}}>{n} × {n+1} = {n*(n+1)}</strong>.</>,
              <>But you wrote the same list <em>twice</em>, once forward and once backward, so
                that total is exactly double the sum you actually want.</>,
              <>Divide by 2:{" "}
                <strong style={{color:pal.tealT}}>{n}×{n+1}/2 = {gaussSum(n)}</strong>.</>,
            ]}/>
            <div className="kaus-prose" style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
              color:pal.ink,lineHeight:1.75,marginTop:"0.6rem"}}>
              Try a different n above: the same shortcut always works.
            </div>
          </motion.div>}

        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:600,color:pal.ink,lineHeight:1.65}}>
          It works for every n you try. Now prove it for ALL n, not just the ones you check:
        </div>

        {/* The proof: the reader makes every move */}
        {/* The hand-over goes from the fold-it-in-half picture above to the
            thing that picture cannot do on its own. */}
        <DecisionProof dark={dark} pal={pal} steps={gaussSteps} accent={pal.teal}
          flavour="build" topic="Gauss by induction"
          correctMsgRef={sharedCorrectRef} wrongMsgRef={sharedWrongRef}
          onAllDone={step===1&&<OpensNext onFire={()=>setStep(2)}/>}/>
      </div>
    </div>
    </motion.div>}

    {/* Step 2: the insight */}
    {step>=2&&<motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}>
    <div style={{borderRadius:12,overflow:"hidden",marginBottom:"0.85rem",
      border:`2px solid ${pal.blue}45`}}>
      <div style={{padding:"0.75rem 1rem",
        background:dark?"linear-gradient(135deg,#0a0818,#12102a)":"linear-gradient(135deg,#f0eeff,#dcd8ff)",
        borderBottom:`1.5px solid ${pal.blue}28`,
        fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,color:pal.blueT}}>
        The moment of insight, what the inductive step really does
      </div>
      <div style={{padding:"0.9rem 1rem",background:dark?"#0e0c18":"#fafaff",
        display:"flex",flexDirection:"column",gap:"0.55rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.72}}>
          {/* This names the second of the two steps of induction. It must
              not say "step 2": the four-step wizard directly above has its
              own step 2, the hypothesis, and step 3, the substitution. */}
          Notice what happened when you proved the k+1 case. You <em>used</em> the inductive
          hypothesis inside the inductive step: you substituted k(k+1)/2 for the sum.
          This is not circular reasoning. It is more like a chain:
        </div>
        <div style={{padding:"0.75rem 0.9rem",borderRadius:9,
          background:dark?`${pal.teal}0e`:`${pal.teal}08`,borderLeft:`3px solid ${pal.teal}`,
          fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:700,
          color:pal.ink,lineHeight:1.7}}>
          {"Base case → k=1 is true"}
          {"  ⟹ k=2 is true  ⟹ k=3 is true  ⟹  … ⟹  all k are true"}
        </div>
        {/* The block ends on the chain strip, which is the one thing it adds.
            The hero, the two step cards and the widget above all state the
            domino analogy already, and "One proof. Infinitely many
            conclusions." is the slide title and the recap line too. */}
      </div>
    </div>
    </motion.div>}

    {/* `listen`: the material is the induction the reader has just built,
        with one half removed. Asking what the hypothesis lets you do would
        have been a rerun, since the card directly above states it: "you
        substituted k(k+1)/2 for the sum". What that card implies and never
        states is what the other half is for, and the sharpest way to show it
        is a formula whose inductive step is flawless and which is false at
        every single n. The tip names what the question turns on, the worth
        of an unanchored chain, without naming which option carries it. */}
    {step>=2&&<MCQ dark={dark} correctMsgRef={sharedCorrectRef} wrongMsgRef={sharedWrongRef}
      topic="What the step is worth alone"
      flavour="listen"
      coachTip="Nothing here turns on whether the formula is true. It turns on what a chain of implications is worth with nothing holding its first link."
      q="You prove the inductive step for every k ≥ 1 and never check a base case. Which of these would that argument carry just as happily?"
      options={[
        "1 + 2 + … + n = n(n+1)/2 + 7, for every n ≥ 1.",
        "Nothing at all: with no base case there is no k to assume.",
        "The real formula, but only from n = 2 upward.",
      ]}
      wrongNotes={[
        null,
        "The step is a conditional: IF it holds at k THEN it holds at k+1. That can be proved entirely on its own, which is precisely what makes a missing base case dangerous.",
        "Shifting where it starts exposes nothing, because the formula is true from n = 2 as well. What a missing base case lets through is a formula that is never true anywhere.",
      ]}
      correct={0}
      explanation={<>
        <ExSteps dark={dark} accent={pal.gold} steps={[
          <>Assume the k case of the bent formula: <strong>1 + … + k = k(k+1)/2 + 7</strong>.</>,
          <>Add k+1 to both sides: <strong>1 + … + (k+1) = k(k+1)/2 + (k+1) + 7</strong>, and
            k(k+1)/2 + (k+1) = <strong>(k+1)(k+2)/2</strong>, so the right side is
            (k+1)(k+2)/2 + 7.</>,
          <>That is the k+1 case, word for word. The step is valid for every k ≥ 1, and the
            statement is false for every n: at n = 1 it claims <strong>1 = 8</strong>.</>,
        ]}/>
        <ExNote dark={dark} accent={pal.gold} label="Why nothing is salvaged by starting later">
          The 7 never cancels, so no starting point rescues it. An inductive step is a promise
          about <strong>pairs</strong> of cases and never about any single one.
        </ExNote>
      </>}
      takeaway={<>Add any constant you like to a correct formula and its inductive step survives untouched, because the constant appears on both sides of the step and cancels. Only the base case can tell the two formulas apart, which is why it is not a formality.</>}
      hint="The step only ever says ‘if k, then k+1’. Ask whether a statement that is false for every single n could still satisfy a promise of that shape."
      onAnswer={v=>{if(v){pi.clearWrong();setAns(true)}else{pi.bumpWrong("Take the formula the slide just proved and add a constant to the right-hand side. Run the step on that and see whether anything objects.")}}}
    />}

    {ans&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(68,51,204,0.1)":"rgba(68,51,204,0.11)",
        border:`1.5px solid ${pal.blue}`,fontFamily:"'Fraunces',serif",
        fontSize:"1.3rem",color:pal.ink,lineHeight:1.72}}>
        Mathematical induction: <strong style={{color:pal.tealT}}>base case</strong> (the claim at
        wherever it starts) plus <strong style={{color:pal.blueT}}>inductive step</strong> (k true
        ⟹ k+1 true) gives the claim for every n. Reach for it when the k+1 case{" "}
        <strong style={{color:pal.tealT}}>contains</strong> the k case.{" "}
        <span style={{fontWeight:700}}>Two finite steps, infinitely many conclusions.</span>
      </div>
      <Badge dark={dark} label="induction · base case · inductive hypothesis · domino argument · ∀n"/>
      <SlideVerdict dark={dark}/>
      <Next dark={dark} onClick={next} label="When to reach for it →"/>
    </motion.div>}
  </>
}
// Slide 6: proof by cases
function PR_S5B({next, dark}) {
  const pal=P(dark)
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  return <>
    <SlideIntro dark={dark} beats={[
      {mood:"thinking",eyebrow:"Coach Pi",
       text:"Induction is not the move for every claim. Here is how to spot the ones where it is the obvious one."},
    ]}/>
    <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
      letterSpacing:"0.1em",textTransform:"uppercase",color:TXT(pal.pur, dark),marginBottom:"0.3rem"}}>
      When to reach for it
    </div>
        {/* The criterion, not just the mechanism: the claim is indexed by n,
            and the (n+1) case physically contains the n case, which is what
            makes the hypothesis usable at all. Without it a reader can run an
            induction proof and still not recognise a claim that wants one.
            The second rule taught here is that the base case is wherever the
            claim starts, not "usually n = 1": the practice bank asks which
            value to verify for a claim stated for n ≥ 5, and this is where
            the two steps are being defined. */}
        <div style={{borderRadius:12,overflow:"hidden",marginTop:"0.1rem",
          border:`2px solid ${pal.pur}50`}}>
          <div style={{padding:"0.7rem 1rem",background:dark?`${pal.pur}14`:`${pal.pur}09`,
            borderBottom:`1.5px solid ${pal.pur}30`,fontFamily:"'DM Mono',monospace",
            fontSize:"1.12rem",fontWeight:800,letterSpacing:"0.06em",color:pal.purT}}>
            When induction is the natural move
          </div>
          <div style={{padding:"1rem",background:dark?"rgba(0,0,0,0.15)":"#fff"}}>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:700,
              color:pal.ink,lineHeight:1.45,marginBottom:"0.7rem"}}>
              Reach for it when the case <span className="kaus-nowrap" style={{color:pal.purT}}>n + 1</span>{" "}
              literally contains the case <span style={{color:pal.purT}}>n</span>.
            </div>
            {/* THE SENTENCE DESCRIBED A PICTURE: "1+2+…+(k+1) is 1+2+…+k
                with one term stuck on the end, so the case you assume sits
                INSIDE the case you are proving". Nesting is a thing you can
                see in one line, and once it is drawn the sentence only has
                to say what the drawing is for. */}
            <div style={{display:"flex",alignItems:"center",flexWrap:"wrap",gap:"0.4rem",
              fontFamily:"'DM Mono',monospace",fontSize:"1.25rem",fontWeight:700,
              color:pal.ink,marginBottom:"0.45rem"}}>
              <span style={{padding:"0.4rem 0.7rem",borderRadius:10,
                border:`2px solid ${pal.pur}`,background:dark?`${pal.pur}1c`:`${pal.pur}0d`,
                color:pal.purT}}>1 + 2 + … + k</span>
              <span>+ (k+1)</span>
            </div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
              lineHeight:1.75,marginBottom:"0.8rem"}}>
              The boxed part is the case you are allowed to assume, sitting inside the case you
              are proving, which is what gives the step something to push against. That is a
              harder test to pass than <i>the claim mentions n</i>: where nothing nests, there
              is nothing to substitute and nothing for induction to do.
            </div>
            <NestSort dark={dark}/>

            <div style={{marginTop:"0.85rem",padding:"0.8rem 1rem",borderRadius:12,
              background:dark?`${pal.teal}10`:`${pal.teal}08`,borderLeft:`4px solid ${pal.teal}`}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
                letterSpacing:"0.1em",textTransform:"uppercase",color:pal.tealT,marginBottom:"0.35rem"}}>
                And the base case is not always 1
              </div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.72}}>
                The base case is wherever the claim <b style={{color:pal.tealT}}>starts</b>. In a claim
                that reads <i>for all n ≥ 5</i>, the first domino is n = 5. Checking n = 1 proves
                nothing: the claim never mentioned it.
              </div>
              <div style={{display:"flex",gap:"0.45rem",flexWrap:"wrap",marginTop:"0.6rem"}}>
                {[
                  {claim:"for all n ≥ 1",base:"check n = 1"},
                  {claim:"for all n ≥ 5",base:"check n = 5"},
                  {claim:"for all n ≥ 0",base:"check n = 0"},
                ].map(({claim,base},i)=>(
                  <span key={i} style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
                    fontWeight:700,color:pal.ink,padding:"0.4rem 0.8rem",borderRadius:999,
                    border:`1.5px solid ${pal.teal}55`,background:dark?"#0e0c18":"#fff"}}>
                    {claim} <span style={{color:pal.tealT}}>→ {base}</span>
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
    <Next dark={dark} onClick={next} label="Split it, then conquer each →"/>
  </>
}

function PR_S6({next,dark}){
  const tally = useSlideTallies()
  const pal=P(dark)
  // ONE anti-repeat ref pair shared by every answerable thing on this slide,
  // so two questions answered back to back can never land on the identical
  // coach reaction line.
  const sharedCorrectRef=useRef(-1)
  const sharedWrongRef=useRef(-1)
  const[step,setStep]=useState(0)
  // Why this claim needs cases at all: the reader's call, before the
  // criterion is stated. See the note on that card.
  const[casePick,setCasePick]=useState(null)
  const[ans,setAns]=useState(null)
  const[pickedN,setPickedN]=useState(null)
  // Picking a value asks which branch of the definition it goes down before
  // anything is printed. Printing the answer straight away only redraws what
  // the two case cards above have just stated; routing is the skill this
  // widget can actually test, and the worked line arrives as the verdict.
  const[routed,setRouted]=useState(false)
  const[routeMiss,setRouteMiss]=useState(null)
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",9000)},[])

  const absValSteps=[
    {label:"Case 1: n ≥ 0",phase:"Argument",
     prompt:"Case 1 is n ≥ 0. By the definition of absolute value, |n| = n here. What does that immediately tell you about |n|?",
     options:["|n| = n ≥ 0, by definition and by the case assumption itself.",
              "|n| could still be negative, the definition doesn’t settle it.",
              "|n| = −n in this case, same as the other one."],
     correct:0,
     wrongNotes:[
      null,
      "In this case |n| IS n, and the case itself says n ≥ 0. There is nowhere for a negative to come from.",
      "That is the other case. For n ≥ 0 the definition hands back n untouched.",
     ],
     text:"Case 1: n ≥ 0. Then |n| = n ≥ 0 by definition and assumption."},
    {label:"Case 2: n < 0",phase:"Argument",
     prompt:"Case 2 is n < 0, so |n| = −n by definition. If n is negative, what sign does −n have?",
     options:["−n is positive, multiplying a negative number by −1 flips its sign.",
              "−n is still negative, since it’s just n with a minus sign in front.",
              "−n’s sign can’t be determined without a specific value of n."],
     correct:0,
     wrongNotes:[
      null,
      "n is already negative here, so the minus turns it up rather than down. Try n = −3: −n is 3.",
      "It can be determined: n < 0 is given, and multiplying anything negative by −1 makes it positive.",
     ],
     text:"Case 2: n < 0. Then |n| = −n. Since n < 0, multiplying by −1 gives −n > 0. So |n| > 0 ≥ 0."},
    {label:"Conclude",phase:"Conclusion",
     prompt:"Every real number is either n ≥ 0 or n < 0, no third option. Both cases just gave |n| ≥ 0. What can you conclude?",
     options:["|n| ≥ 0 for all real n, the cases are exhaustive, so there’s nowhere left to hide.",
              "|n| ≥ 0 only for the case n ≥ 0, the other case needs separate handling later.",
              "Nothing yet, a few more specific values should be checked first."],
     correct:0,
     wrongNotes:[
      null,
      "The other case was handled in the step before this one, and it landed on |n| ≥ 0 as well. Both branches are in.",
      "The two cases cover every real number between them, so there is no value left anywhere to check.",
     ],
     text:"Every real number is either Case 1 or Case 2, and there is no third place to stand. Both gave |n| ≥ 0, so |n| ≥ 0 for all real n. ∎ And that is why an absolute value can never come out negative."},
  ]


  // Pi watched this question in silence before. A miss now brings a real
  // hand on the first attempt, because a second blind guess teaches nothing.
  const pi = useCoachCompanion({ dark, wrongThreshold: 1 })

  return<>
    <CoachTakeover {...pi.takeoverProps}/>
    <SlideIntro dark={dark} beats={[
      {mood:"idle",eyebrow:"Coach Pi",
       text:"No single argument covers n≥0 and n<0 at once. So stop trying and split them."},
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}}>
      <div className="kaus-eyebrow" style={{display:"flex",alignItems:"center",gap:"0.55rem",marginBottom:"1.3rem"}}>
        <div style={{width:"20px",height:"3px",borderRadius:"2px",background:pal.blue,flexShrink:0}}/>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,
          color:pal.blueT,textTransform:"uppercase",letterSpacing:"0.15em"}}>
          Proof by cases
        </div>
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.75rem,7.2vw,2.3rem)",fontWeight:800,
        color:pal.ink,lineHeight:1.2,letterSpacing:"-0.02em",marginBottom:"1rem"}}>
        {/* "Split reality into cases and conquer each" is grand and vague,
            and divide-and-conquer is a borrowed phrase. The two things the
            slide then tests are that the cases leave no gap and that they do
            not overlap, so the headline points at the first of them. */}
        One argument will not cover it.<br/>
        <span style={{color:pal.blueT}}>So cover it with several, and leave no gap.</span>
      </div>
      {/* The two conditions the rest of the slide tests get a card each, so
          "exhaustive" and "mutually exclusive" arrive as two things to check
          rather than bold words inside one sentence to parse. */}
      {/* THE THREAD: one quiet line saying where the reader has just come from.
          Every chapter wears the same shape for it, so it reads as a hand-off
          rather than as the first sentence of the lesson. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.24rem,4vw,1.34rem)",
        fontWeight:500,color:pal.ink,lineHeight:1.6,
        marginTop:"0.75rem",marginBottom:"1rem",
        padding:"0.85rem 1rem",borderRadius:14,
        borderLeft:`5px solid ${pal.sand}`,
        background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>
        Induction needs cases that lean on each other, each one knocking over the next. When they refuse to line up like that, <b style={{color:pal.sandT,fontWeight:800}}>you stop stacking them and start sorting them</b>.
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,
        color:pal.ink,lineHeight:1.5,marginBottom:"0.45rem"}}>
        Some claims are true for different reasons depending on the situation.
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:600,color:pal.ink,
        lineHeight:1.7,marginBottom:"0.9rem"}}>
        A number is even or odd. A value is positive, negative or zero. When the argument
        itself changes with the case, you prove each case separately, and <strong style={{color:pal.blueT}}>together they
        cover everything</strong>.
      </div>
      <div style={{display:"flex",gap:"0.5rem",flexWrap:"wrap",marginBottom:"0.6rem"}}>
        {[
          {word:"Exhaustive",col:pal.blue,t:"The cases cover every possibility. Nothing falls outside them."},
          {word:"Mutually exclusive",col:pal.pur,t:"The cases do not overlap. Nothing is counted in two of them."},
        ].map(({word,col,t})=>(
          <div key={word} style={{flex:1,minWidth:210,borderRadius:12,padding:"0.75rem 0.95rem",
            border:`2px solid ${col}45`,background:dark?`${col}10`:`${col}07`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:800,
              color:TXT(col, dark),marginBottom:"0.3rem"}}>{word}</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
              lineHeight:1.6}}>{t}</div>
          </div>
        ))}
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
        lineHeight:1.7,marginBottom:"0.9rem"}}>
        Miss either requirement and the proof has a gap.
      </div>

      {/* The concrete trigger, not the symptom: a case split in a DEFINITION
          forces a case split in every proof that uses it, and the absolute
          value block later on this slide is an instance of it. Saying cases
          are used when the argument changes with the situation is true and
          circular, and it describes nothing a reader can look for on a claim
          they have not seen. */}
      {/* THE CRITERION WAS THE ANSWER TO A QUESTION NOBODY ASKED. Three
          hundred words told the reader when cases are the natural move, what
          exhaustive and mutually exclusive mean and the four steps of the
          recipe, and only then did anything become touchable. The criterion
          itself is a judgement a reader can make cold, on the claim this
          slide proves: look at |n| and see that its definition forks. So
          that is the question, and the criterion card below is the answer to
          it. */}
      <div style={{borderRadius:12,overflow:"hidden",marginBottom:"1.1rem",
        border:`2px solid ${pal.pur}55`}}>
        <div style={{padding:"0.7rem 1rem",background:dark?`${pal.pur}12`:`${pal.pur}08`,
          borderBottom:`1.5px solid ${pal.pur}30`,fontFamily:"'DM Mono',monospace",
          fontSize:"1.12rem",fontWeight:800,letterSpacing:"0.06em",color:pal.purT}}>
          Why would this one need cases at all?
        </div>
        <div style={{padding:"1rem",background:dark?"rgba(0,0,0,0.15)":"#fff"}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:800,
            color:pal.ink,lineHeight:1.45,marginBottom:"0.3rem"}}>
            |n| ≥ 0, for every integer n.
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
            lineHeight:1.7,marginBottom:"0.7rem"}}>
            True, and nobody doubts it. What stops one line of algebra from settling it?
          </div>
          <div style={{display:"flex",flexDirection:"column",gap:"0.5rem"}}>
            {[
              {k:"pos",ok:false,col:pal.red,
               t:"Nothing. |n| is defined to be positive, so there is nothing to prove.",
               note:<>|n| is not defined as “positive”: it is defined by a fork, n when n ≥ 0 and
                 −n otherwise. And it is not positive either, since |0| = 0. Writing down what
                 the symbol means is the whole first step, and the definition is in two pieces.</>},
              {k:"fork",ok:true,col:pal.teal,
               t:"Its definition is in two pieces: n when n ≥ 0, −n otherwise. No single expression covers both.",
               note:<>Exactly. The fork is in the definition, so it spreads into any proof that
                 touches it: you cannot write one expression for |n| and push it forward,
                 because there is no one expression. Two pieces in, two cases out.</>},
              {k:"infinite",ok:false,col:pal.red,
               t:"There are infinitely many integers, so you cannot check them one at a time.",
               note:<>True of almost every claim in this chapter, and it is not what is special
                 here: a direct proof never checks cases one at a time anyway, it argues about an
                 unnamed n. What blocks that here is that |n| itself has no single formula.</>},
            ].map(({k,ok,col,t,note})=>{
              const decided=casePick!==null, mine=casePick===k
              return(
                <div key={k}>
                  <motion.button disabled={decided}
                    onClick={()=>{if(casePick===null){setCasePick(k)
                      if(ok){pi.clearWrong()}else{pi.bumpWrong("Write down what |n| means, in full. How many expressions did that take?")}
                    }}}
                    animate={mine&&!ok?{x:[0,-7,7,-5,5,0]}:{x:0}}
                    transition={{x:{duration:0.42}}}
                    whileHover={decided?{}:{y:-2,boxShadow:`0 6px 18px ${pal.pur}33`}}
                    whileTap={decided?{}:{scale:0.98}}
                    style={{width:"100%",textAlign:"left",cursor:decided?"default":"pointer",
                      borderRadius:12,padding:"0.7rem 0.9rem",boxSizing:"border-box",
                      border:`2px solid ${decided?(ok?col:pal.bdr):pal.pur+"55"}`,
                      opacity:decided&&!ok&&!mine?0.5:1,
                      background:decided?(ok?(dark?`${col}18`:`${col}0d`):(dark?"rgba(0,0,0,0.2)":"#fff"))
                        :(dark?`${pal.pur}0e`:`${pal.pur}07`),
                      fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:600,
                      color:pal.ink,lineHeight:1.6}}>{t}</motion.button>
                  {decided&&<motion.div initial={{opacity:0,y:4}} animate={{opacity:1,y:0}}
                    style={{margin:"0.35rem 0 0.1rem",padding:"0.6rem 0.9rem",borderRadius:12,
                      borderLeft:`4px solid ${col}`,background:dark?`${col}12`:`${col}09`,
                      fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
                      lineHeight:1.65}}>{note}</motion.div>}
                </div>
              )
            })}
          </div>
        </div>
      </div>

      {casePick!==null&&<>
      <div style={{borderRadius:12,overflow:"hidden",marginBottom:"1.1rem",
        border:`2px solid ${pal.gold}50`}}>
        <div style={{padding:"0.7rem 1rem",background:dark?`${pal.gold}14`:`${pal.gold}09`,
          borderBottom:`1.5px solid ${pal.gold}30`,fontFamily:"'DM Mono',monospace",
          fontSize:"1.12rem",fontWeight:800,letterSpacing:"0.06em",color:pal.goldT}}>
          When cases are the natural move
        </div>
        <div style={{padding:"1rem",background:dark?"rgba(0,0,0,0.15)":"#fff"}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:700,
            color:pal.ink,lineHeight:1.45,marginBottom:"0.7rem"}}>
            Reach for them when a <span style={{color:pal.goldT}}>definition</span> in the claim
            already forks.
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
            lineHeight:1.75,marginBottom:"0.75rem"}}>
            A fork in a definition spreads into every proof that touches it, because no single
            expression covers both branches. Read the definition before hunting for cleverness:
            if it gives one formula under one condition and a{" "}
            <b style={{color:pal.goldT}}>different formula otherwise</b>, your proof needs cases.
          </div>
          <div style={{display:"flex",flexDirection:"column",gap:"0.4rem"}}>
            {[
              {def:"|n|",fork:"n if n ≥ 0, else −n"},
              {def:"an integer’s parity",fork:"2k if even, 2k+1 if odd"},
              {def:"a piecewise function",fork:"one formula per interval"},
            ].map(({def,fork},i)=>(
              <motion.div key={i} initial={{opacity:0,x:-8}} animate={{opacity:1,x:0}}
                transition={{delay:0.1+i*0.08,type:"spring",stiffness:260}}
                style={{display:"flex",gap:"0.7rem",alignItems:"center",flexWrap:"wrap",
                  padding:"0.55rem 0.9rem",borderRadius:12,
                  border:`1.5px solid ${pal.pur}40`,background:dark?`${pal.pur}0c`:`${pal.pur}06`}}>
                <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",fontWeight:800,
                  color:pal.purT,minWidth:150}}>{def}</span>
                <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
                  lineHeight:1.55}}>{fork}</span>
              </motion.div>
            ))}
          </div>
          <div style={{marginTop:"0.8rem",fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
            color:pal.ink,lineHeight:1.7}}>
            The flip side is worth knowing too: <strong style={{color:pal.goldT}}>cases are always available and rarely elegant</strong>. If you
            find yourself writing a fourth one, that is usually a sign a single argument exists
            and you have not found it yet.
          </div>
        </div>
      </div>
      </>}
    </motion.div>

    {/* Step 0: the recipe, which opens together with the criterion above
        once the reader has called why this claim needs cases at all. */}
    {casePick!==null&&<motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}>
    <div style={{borderRadius:12,overflow:"hidden",marginBottom:"0.6rem",
      border:`2px solid ${pal.blue}${step>=1?"70":"40"}`}}>
      <div style={{padding:"0.75rem 1rem",
        background:dark?"linear-gradient(135deg,#0a0818,#12102a)":"linear-gradient(135deg,#f0eeff,#dcd8ff)",
        borderBottom:`1.5px solid ${pal.blue}28`,
        fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,color:pal.blueT}}>
        Proof by cases, the structure
      </div>
      <div style={{padding:"0.9rem 1rem",background:dark?"#0e0c18":"#fafaff",
        display:"flex",flexDirection:"column",gap:"0.4rem"}}>
        {[
          {label:"Identify the cases",col:pal.gold,
           // The three examples that used to close this line, even or odd,
           // positive or zero or negative, rational or irrational, are the
           // same three the slide opens with a few inches above. The
           // question is the part worth carrying.
           desc:"What are the possibilities that cover everything and overlap nowhere?"},
          {label:"State them",col:pal.gold,
           desc:"Write ‘Case 1: …, Case 2: …’ and make it obvious the cases leave nothing out and nothing counted twice."},
          {label:"Prove each case",col:pal.blue,
           desc:"Inside a case, use whatever technique fits: direct, contradiction, induction. The cases do not have to agree on method."},
          {label:"Conclude",col:pal.teal,
           desc:"Every situation is one of the cases, and every case lands on the conclusion, so the claim holds everywhere."},
        ].map(({label,col,desc})=>(
          <div key={label} className="pf-case" style={{
            padding:"0.55rem 0.85rem",borderRadius:9,
            background:dark?`${col}0c`:`${col}07`,border:`1px solid ${col}28`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
              fontWeight:800,color:TXT(col, dark),flexShrink:0,width:136}}>{label}</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
              color:pal.ink,lineHeight:1.65}}>{desc}</div>
          </div>
        ))}
        {/* STAYS, MARKED SPENT. This used to be {step===0&&…}, so the control
            vanished the instant it was pressed and a reader coming back up
            the page found a silent gap where the way on had been. */}
        {step>0 ? (
          <div style={{width:"100%",padding:"0.7rem",borderRadius:12,boxSizing:"border-box",
            border:`2px solid ${pal.blue}`,background:dark?`${pal.blue}18`:`${pal.blue}0c`,
            color:TXT(pal.blue, dark),fontFamily:"'Fraunces',serif",textAlign:"center",
            fontSize:"1.03rem",fontWeight:700,marginTop:"0.2rem"}}>✓ See a complete proof by cases</div>
        ) : (
          <motion.button whileHover={{scale:1.02,y:-1}} whileTap={{scale:0.97}}
            onClick={()=>setStep(1)}
            style={{width:"100%",padding:"0.75rem",borderRadius:12,border:"none",cursor:"pointer",
              background:pal.blueF,color:"#fff",fontFamily:"'Fraunces',serif",
              fontSize:"1.12rem",fontWeight:700,boxShadow:`0 4px 14px ${pal.blue}44`,marginTop:"0.2rem"}}>
            See a complete proof by cases →
          </motion.button>
        )}
      </div>
    </div>
    </motion.div>}

    {/* Step 1: full example */}
    {step>=1&&<motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}>
    <div style={{borderRadius:12,overflow:"hidden",marginBottom:"0.6rem",
      border:`2px solid ${pal.teal}${step>=2?"70":"40"}`}}>
      <div style={{padding:"0.75rem 1rem",
        background:dark?`${pal.teal}10`:`${pal.teal}07`,
        borderBottom:`1.5px solid ${pal.teal}28`,
        fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,color:pal.tealT}}>
        A complete proof by cases
      </div>
      <div style={{padding:"0.9rem 1rem",background:dark?"rgba(0,0,0,0.12)":"#fff",
        display:"flex",flexDirection:"column",gap:"0.45rem"}}>
        {/* The claim is the hero, the split is named in four words, the stage
            direction is a pill. */}
        <div style={{textAlign:"center",marginBottom:"0.3rem"}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
            letterSpacing:"0.12em",textTransform:"uppercase",color:pal.tealT,marginBottom:"0.4rem"}}>
            Claim
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.75rem,7.2vw,2.3rem)",fontWeight:700,
            color:pal.ink,lineHeight:1.25,letterSpacing:"-0.015em"}}>
            n² + n is <span style={{color:pal.tealT,fontWeight:800}}>even</span>, for every integer n
          </div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:700,
            color:pal.ink2,marginTop:"0.35rem"}}>
            split: n even | n odd
          </div>
          <div style={{display:"inline-flex",alignItems:"center",gap:"0.5rem",marginTop:"0.6rem",
            fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
            letterSpacing:"0.08em",textTransform:"uppercase",color:pal.tealT,
            background:dark?`${pal.teal}22`:`${pal.teal}12`,border:`1.5px solid ${pal.teal}`,
            borderRadius:20,padding:"0.42rem 1rem"}}>
            <motion.span animate={{x:[0,4,0]}} transition={{duration:1.5,repeat:Infinity,ease:"easeInOut"}}
              style={{display:"inline-block"}}>▸</motion.span>
            Pick each move
          </div>
        </div>
        {/* Every integer is even or odd and there is no third option: that is
            the licence for splitting a proof, and the hand-over says so
            before the first decision. */}
        <DecisionProof dark={dark} pal={pal} accent={pal.teal}
          flavour="build" topic="Split and cover"
          correctMsgRef={sharedCorrectRef} wrongMsgRef={sharedWrongRef} steps={[
          {label:"Claim",phase:"Setup",
           prompt:"n is either even or odd, those are the only two possibilities. What does that suggest as a strategy?",
           options:["Prove the even case and the odd case separately, together they cover every n.",
                    "Use induction on n.",
                    "Assume n²+n is odd and search for a contradiction."],
           correct:0,
           wrongNotes:[
            null,
            "Induction climbs from one n to the next, and this claim has no chain in it: n² + n at 7 does not lean on what happened at 6. It also covers the negative integers, which a ladder starting at 1 never reaches.",
            "That is a legal route and it is not the one the prompt handed you. The sentence says every integer is even or odd with no third option, and that is a licence to SPLIT rather than to negate.",
           ],
           text:"For all integers n: n² + n is even."},
          {label:"Case 1: n even",phase:"Argument",
           prompt:"Write n = 2k. Compute n² + n and check its form:",
           options:["4k² + 2k = 2(2k² + k): even.","4k² + 2k = 2k² + k: odd.","This case can’t be simplified further."],
           correct:0,
           wrongNotes:[
            null,
            "The 2 was removed rather than taken out. Factoring leaves it standing in front: 2(2k² + k), and the bracket is still multiplied by it.",
            "It simplifies in one move. Both terms carry a factor of 2, so the 2 comes out front and what is left inside the bracket is an integer.",
           ],
           text:"n = 2k. Then n² + n = (2k)² + 2k = 4k² + 2k = 2(2k² + k). This is 2 times an integer, so n² + n is even. ✓"},
          {label:"Case 2: n odd",phase:"Argument",
           prompt:"Write n = 2k + 1. Compute n² + n:",
           options:["4k²+6k+2 = 2(2k²+3k+1): even.","4k²+6k+1: odd.","The odd case always fails."],
           correct:0,
           wrongNotes:[
            null,
            "One unit went missing. (2k+1)² contributes a +1 and the +(2k+1) contributes another, so the constants come to 2 rather than to 1.",
            "It does not fail: it is the half the proof needs. Work it through and the constants add to 2, which makes this case come out even as well.",
           ],
           text:"n = 2k+1. Then n²+n = (2k+1)²+(2k+1) = 4k²+4k+1+2k+1 = 4k²+6k+2 = 2(2k²+3k+1). Even. ✓"},
          {label:"Conclude",phase:"Conclusion",
           prompt:"Every integer is even or odd, no third option. What does covering both cases prove?",
           options:["n²+n is even for every integer n.","n²+n is even only for even n.","We’d still need a case for negative n."],
           correct:0,
           wrongNotes:[
            null,
            "The odd case was just worked through and came out even as well. Only would mean that half had failed, and it did not.",
            "k stood for any integer from the first line, negatives included: −7 arrives as 2k+1 with k = −4, and the odd case already covers it.",
           ],
           text:"Every integer is either even or odd; we have covered all cases. In both, n²+n is even. Therefore n²+n is even for all integers n."},
        ]} onAllDone={<>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
            lineHeight:1.72,padding:"0.75rem 0.9rem",borderRadius:9,marginTop:"0.2rem",
            background:dark?`${pal.blue}0e`:`${pal.blue}07`,borderLeft:`3px solid ${pal.blue}`}}>
            There is also a cleaner proof: n² + n = n(n+1), and <strong style={{color:pal.blueT}}>consecutive integers always
            include one even number</strong>, so their product is always even. That is a direct
            proof which avoids cases entirely, and it is worth looking for one before you
            commit to a split: n(n+1) is two facts, while the split above was two proofs.
          </div>
          {step===1&&<motion.button whileHover={{scale:1.02,y:-1}} whileTap={{scale:0.97}}
            onClick={()=>setStep(2)}
            style={{width:"100%",padding:"0.75rem",borderRadius:12,border:"none",cursor:"pointer",
              background:pal.tealF,color:"#fff",fontFamily:"'Fraunces',serif",
              fontSize:"1.12rem",fontWeight:700,marginTop:"0.3rem"}}>
            {/* Names the act, not the topic behind it. */}
            See when cases are the only way →
          </motion.button>}
        </>}/>
      </div>
    </div>
    </motion.div>}

    {/* Step 2: absolute value example */}
    {step>=2&&<motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}>
    <div style={{borderRadius:12,overflow:"hidden",marginBottom:"0.85rem",
      border:`2px solid ${pal.gold}50`}}>
      <div style={{padding:"0.75rem 1rem",
        background:dark?`${pal.gold}12`:`${pal.gold}08`,
        borderBottom:`1.5px solid ${pal.gold}30`,
        fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,color:pal.goldT}}>
        The unavoidable case split
      </div>
      <div style={{padding:"0.9rem 1rem",background:dark?"rgba(0,0,0,0.12)":"#fff",
        display:"flex",flexDirection:"column",gap:"0.5rem"}}>
        {/* The definition that FORCES the split is drawn, one branch per
            case, each in the colour that case keeps for the rest of the
            block, with the claim as the hero above them, so the reader does
            not have to reconstruct the fork from inside a sentence. */}
        <div style={{textAlign:"center",marginBottom:"0.15rem"}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
            letterSpacing:"0.12em",textTransform:"uppercase",color:pal.goldT,marginBottom:"0.4rem"}}>
            Claim
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.75rem,7.2vw,2.3rem)",fontWeight:700,
            color:pal.ink,lineHeight:1.25,letterSpacing:"-0.015em"}}>
            |n| <span style={{color:pal.goldT,fontWeight:800}}>≥ 0</span> for all real n
          </div>
        </div>
        <div style={{display:"flex",gap:"0.5rem",flexWrap:"wrap"}}>
          {[
            {tag:"Case 1",cond:"n ≥ 0",def:"|n| = n",col:pal.teal},
            {tag:"Case 2",cond:"n < 0",def:"|n| = −n",col:pal.pur},
          ].map(({tag,cond,def,col})=>(
            <div key={tag} style={{flex:1,minWidth:170,borderRadius:12,overflow:"hidden",
              textAlign:"center",border:`2px solid ${col}55`,
              background:dark?`${col}10`:`${col}07`}}>
              <div style={{padding:"0.4rem 0.8rem",background:dark?`${col}18`:`${col}0c`,
                borderBottom:`1px solid ${col}30`,fontFamily:"'DM Mono',monospace",
                fontSize:"1.03rem",fontWeight:800,letterSpacing:"0.06em",color:TXT(col, dark)}}>
                {tag} · {cond}
              </div>
              <div style={{padding:"0.65rem 0.8rem",fontFamily:"'DM Mono',monospace",
                fontSize:"1.7rem",fontWeight:800,color:TXT(col, dark),lineHeight:1.2}}>
                {def}
              </div>
            </div>
          ))}
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.72}}>
          That split in the definition forces a split in any proof about |n|. There is no single
          algebraic form for |n| that works for both signs, so <strong style={{color:pal.goldT}}>cases here are not a choice,
          they are a necessity</strong>.
        </div>

        <div style={{display:"flex",gap:"0.45rem",flexWrap:"wrap",alignItems:"center"}}>
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
            letterSpacing:"0.08em",textTransform:"uppercase",color:pal.goldT,
            background:dark?`${pal.gold}22`:`${pal.gold}12`,border:`1.5px solid ${pal.gold}`,
            borderRadius:20,padding:"0.35rem 0.85rem"}}>
            Route a value
          </span>
          {[-4,-1,0,3,7].map(v=>(
            <motion.button key={v} whileHover={{scale:1.06,y:-1}} whileTap={{scale:0.93}}
              onClick={()=>{setPickedN(v);setRouted(false);setRouteMiss(null)}}
              style={{padding:"0.45rem 0.85rem",borderRadius:6,cursor:"pointer",
                fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:pickedN===v?800:500,
                background:pickedN===v?pal.goldF:(dark?"rgba(255,255,255,0.07)":"rgba(0,0,0,0.05)"),
                color:TXT(pickedN===v?"#fff":pal.ink, dark),border:`1.5px solid ${pickedN===v?pal.gold:pal.bdr}`}}>
              {v}
            </motion.button>
          ))}
        </div>
        {/* The commitment: which branch does this value go down? Nothing is
            computed until that is answered. */}
        {pickedN!==null&&!routed&&(
          <motion.div key={`ask${pickedN}`} initial={{opacity:0,y:4}} animate={{opacity:1,y:0}}
            style={{padding:"0.7rem 0.9rem",borderRadius:12,
              border:`1.5px solid ${pal.gold}55`,background:dark?`${pal.gold}0c`:`${pal.gold}07`}}>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,
              color:pal.ink,lineHeight:1.6,marginBottom:"0.55rem"}}>
              Which branch of the definition does <span style={{color:pal.goldT}}>n = {pickedN}</span>{" "}
              go down?
            </div>
            <div style={{display:"flex",gap:"0.45rem",flexWrap:"wrap"}}>
              {/* The buttons name the FORMULA each branch applies, not its
                  condition, so routing −4 means choosing |n| = −n and facing
                  down the instinct that a minus sign must produce a negative.
                  That is the exact confusion Case 2 of the proof below clears
                  up, met here first with a value in hand. */}
              {[{k:1,def:"|n| = n",col:pal.teal},{k:2,def:"|n| = −n",col:pal.pur}].map(({k,def,col})=>{
                const right=(k===1)===(pickedN>=0)
                const missed=routeMiss===k
                return(
                  <motion.button key={k} disabled={missed}
                    animate={missed?{x:[0,-6,6,-4,4,0]}:{x:0}} transition={{x:{duration:0.4}}}
                    whileHover={missed?{}:{y:-2,boxShadow:`0 6px 18px ${col}3d`}}
                    whileTap={missed?{}:{scale:0.97}}
                    onClick={()=>{
                      tally.mark("route", right)
                      if(right){playSound("correct");setRouted(true)}
                      else{playSound("wrong");setRouteMiss(k)}
                    }}
                    style={{flex:1,minWidth:150,padding:"0.6rem 0.8rem",borderRadius:9,
                      cursor:missed?"default":"pointer",opacity:missed?0.6:1,
                      border:`2px solid ${missed?"#c8382060":col}`,
                      background:missed
                        ?(dark?"rgba(200,56,32,0.1)":"rgba(200,56,32,0.11)")
                        :(dark?`${col}12`:`${col}08`),
                      color:TXT(missed?pal.ink2:col, dark),
                      fontFamily:"'DM Mono',monospace",fontWeight:800,fontSize:"1.12rem"}}>
                    {missed?"✗ ":""}Case {k} · {def}
                  </motion.button>
                )
              })}
            </div>
          </motion.div>
        )}
        {/* The answer stays pinned, and it takes the colour of whichever
            branch above the chosen value landed in. The branch formula is
            shown being applied, not just its result, so the line ties back to
            the two cards at the top of this block. */}
        {pickedN!==null&&routed&&(()=>{
          const cCol=pickedN>=0?pal.teal:pal.pur
          return<motion.div key={pickedN} initial={{opacity:0,y:4}} animate={{opacity:1,y:0}}
            style={{display:"flex",alignItems:"center",gap:"0.7rem",flexWrap:"wrap",
              padding:"0.65rem 0.9rem",borderRadius:9,
              background:dark?`${cCol}14`:`${cCol}09`,border:`1.5px solid ${cCol}`}}>
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
              letterSpacing:"0.06em",textTransform:"uppercase",color:TXT(cCol, dark)}}>
              Case {pickedN>=0?"1 · n ≥ 0":"2 · n < 0"}
            </span>
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.5rem",fontWeight:800,
              color:TXT(cCol, dark)}}>
              |{pickedN}| = {pickedN>=0?"n":"−n"} = {Math.abs(pickedN)} ≥ 0
            </span>
          </motion.div>
        })()}

        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:700,
          color:pal.ink,lineHeight:1.55,marginTop:"0.15rem"}}>
          Now prove it for every real n at once, one case at a time.
        </div>
        {/* `prove` because routing values through the branches above settles
            one value at a time, which the first slide of the module taught
            the reader to distrust. */}
        <DecisionProof dark={dark} pal={pal} steps={absValSteps} accent={pal.gold}
          flavour="prove" topic="|n| ≥ 0"
          correctMsgRef={sharedCorrectRef} wrongMsgRef={sharedWrongRef}/>
      </div>
    </div>
    </motion.div>}

    {/* `last` closes the slide; the line names the two splits already made so
        the reader has something to compare against. The tip names the trap
        and leaves the two tests a split has to pass where they already are,
        in the hint and the takeaway. It must not claim the
        positive/negative split passes over the integers: the explanation
        directly below says the opposite and is right, since 0 is neither and
        coverage breaks. */}
    {step>=2&&<MCQ dark={dark} correctMsgRef={sharedCorrectRef} wrongMsgRef={sharedWrongRef}
      topic="Choosing the split"
      flavour="last"
      coachTip="A bad split does not give a wrong answer, it gives a proof with a hole. That is why one of these waves through."
      q="You want to prove: ‘for all integers n, n² − n is always even.’ Which case split actually works, using only what you’ve seen so far?"
      options={[
        "Split into n even and n odd, the same two cases used for n²+n.",
        "Split into n positive and n negative, since sign is what decides evenness.",
        "No cases needed, just try n = 1, 2, 3 and read the pattern off them.",
      ]}
      wrongNotes={[
        null,
        "Sign has nothing to do with being even: −4 and 4 are both even. The conclusion is about divisibility by 2, so that is what the split has to be about.",
        "Three values out of infinitely many. Reading a pattern off them is how a claim gets guessed, not how it gets proved.",
      ]}
      correct={0}
      explanation={<>
        n²−n splits exactly the way n²+n did, and both halves land on a multiple of 2.
        <ExFacts dark={dark} accent={pal.gold} items={[
          { term:"n even", read:<>means n = 2k, so n²−n = <strong>2k(2k−1)</strong>.</> },
          { term:"n odd", read:<>means n = 2k+1, so n²−n = <strong>(2k+1)(2k)</strong>.</> },
        ]}/>
        <ExNote dark={dark} accent={pal.gold} label="Why the sign split fails both tests">
          A split has to cover every integer and let no integer land twice. <strong>0</strong> is
          neither positive nor negative, so the coverage breaks, and evenness never mentions sign
          at all, so the split is not even about the right feature. The three examples are evidence,
          which the first slide already buried.
        </ExNote>
      </>}
      takeaway={<>Do not split on whatever feature catches your eye. Split on the feature the conclusion is actually defined in terms of, which here is divisibility by 2, so parity is the split that works. A case split is one route, never the only one: n² − n is n(n−1), two consecutive integers, and one of any two consecutive integers is even, which settles it with no cases at all.</>}
      hint="Test a split with two questions: does every integer land in one of them, and can any integer land in two of them? Then the one that actually decides it. What is the word even defined in terms of?"
      onAnswer={v=>{if(v){pi.clearWrong();setAns(true)}else{pi.bumpWrong("If you split on sign, say where n = 0 goes. That split also sorts integers by something the word even never mentions.")}}}
    />}

    {ans&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(68,51,204,0.1)":"rgba(68,51,204,0.11)",
        border:`1.5px solid ${pal.blue}`,fontFamily:"'Fraunces',serif",
        fontSize:"1.3rem",color:pal.ink,lineHeight:1.72}}>
        Proof by cases: split into <strong style={{color:pal.blueT}}>exhaustive</strong> and{" "}
        <strong style={{color:pal.purT}}>mutually exclusive</strong> cases, prove each separately.
        Reach for it when a <strong style={{color:pal.goldT}}>definition itself forks</strong>, the
        way |n| does, because then no single expression can cover both branches.{" "}
        <span style={{fontWeight:700}}>Always available, rarely elegant.</span>
      </div>
      <Badge dark={dark} label="proof by cases · exhaustive · mutually exclusive · case split"/>
      <SlideVerdict dark={dark}/>
      <Next dark={dark} onClick={next} label="What no proof can reach →"/>
    </motion.div>}
  </>
}

// Slide 7: what cannot be proven
function PR_S7({next,dark}){
  const pal=P(dark)
  const[step,setStep]=useState(0)
  const[ans,setAns]=useState(null)
  const[branch,setBranch]=useState({})
  // The century's question is a bet the reader places before the slide
  // answers it; see the note above the card.
  const[bet,setBet]=useState(null)
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",9000)},[])
  const bothBranches=branch.provable&&branch.not


  // Pi watched this question in silence before. A miss now brings a real
  // hand on the first attempt, because a second blind guess teaches nothing.
  const pi = useCoachCompanion({ dark, wrongThreshold: 1 })

  return<>
    <CoachTakeover {...pi.takeoverProps}/>
    <SlideIntro dark={dark} beats={[
      {mood:"thinking",eyebrow:"Coach Pi",
       text:"Everything so far was what proof can do. This one is the other half."},
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}}>
      <div className="kaus-eyebrow" style={{display:"flex",alignItems:"center",gap:"0.55rem",marginBottom:"1.3rem"}}>
        <div style={{width:"20px",height:"3px",borderRadius:"2px",background:pal.blue,flexShrink:0}}/>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,
          color:pal.blueT,textTransform:"uppercase",letterSpacing:"0.15em"}}>
          What cannot be proven
        </div>
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.75rem,7.2vw,2.3rem)",fontWeight:800,
        color:pal.ink,lineHeight:1.2,letterSpacing:"-0.02em",marginBottom:"1rem"}}>
        {/* THE AGE, NOT THE YEAR, is the checkable number here. Goedel was
            born in April 1906, announced the result at Koenigsberg in
            September 1930 and saw it printed in 1931, so "in 1931, a
            24-year-old" is true for four months of that year and false for
            the other eight, and a reader who looks it up finds "25" in most
            places. The age now hangs on the finding, which is unambiguous,
            and the year is still on the card below, where it belongs. */}
        At twenty-four, a mathematician<br/>
        <span style={{color:pal.blueT}}>broke the dream of perfect mathematics.</span>
      </div>
      {/* THE THREAD: this slide opens from what the last one left behind. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.24rem,4vw,1.34rem)",
        fontWeight:500,color:pal.ink,lineHeight:1.6,
        marginTop:"0.75rem",marginBottom:"1rem",
        padding:"0.85rem 1rem",borderRadius:14,
        borderLeft:`5px solid ${pal.sand}`,
        background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>
        Four techniques, and between them they look like they cover everything. <b style={{color:pal.sandT,fontWeight:800}}>For thirty years the best mathematicians alive assumed they did.</b>
      </div>
      {/* Two cards, before and after, with the verdict pinned under them at
          body weight, so the collision that makes this slide worth reading is
          not two flat paragraphs. */}
      <div style={{display:"flex",gap:"0.5rem",flexWrap:"wrap",marginBottom:"0.85rem"}}>
        {[
          {tag:"The dream",col:pal.gold,icon:"🏗️",
           t:"Given enough axioms and enough time, every true statement could eventually be proven. Mathematics was a puzzle waiting to be finished."},
          // This card has to keep the word "consistent": an inconsistent
          // system proves everything, so without it the claim is false.
          // It used to carry the word and not the claim. It announced that
          // one word carried the result, defined the word, and left the
          // result itself to "the question", which pointed down at the gold
          // hero, and that asks about completeness and never says
          // consistent. A qualifier to a claim the reader has not been
          // handed is nothing to hold on to, so the result is stated here
          // and the hypothesis hangs off it.
          // Saying it costs this slide nothing it was keeping: the headline
          // above and the No card under the gold hero both already name the
          // incompleteness. What the fork below holds back is HOW Gödel got
          // there, and that is the part a reader builds.
          {tag:"And then, 1931",col:pal.pur,icon:"💥",
           t:<>One paper settled it, and the answer was not the one anybody wanted:{" "}
             <strong>any consistent system big enough to do arithmetic holds true statements it
             cannot prove</strong>. Consistent is doing real work in that sentence. A system that
             contradicts itself proves every statement there is, and proving everything was never
             what anybody meant by finishing mathematics.</>},
        ].map(({tag,col,icon,t})=>(
          <div key={tag} style={{flex:1,minWidth:210,borderRadius:12,overflow:"hidden",
            border:`2px solid ${col}45`}}>
            <div style={{padding:"0.45rem 0.9rem",background:dark?`${col}16`:`${col}0a`,
              borderBottom:`1px solid ${col}28`,display:"flex",alignItems:"center",gap:"0.45rem",
              fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
              letterSpacing:"0.06em",textTransform:"uppercase",color:TXT(col, dark)}}>
              <span style={{fontSize:"1.12rem"}}>{icon}</span>{tag}
            </div>
            <div style={{padding:"0.7rem 0.9rem",background:dark?"rgba(0,0,0,0.15)":"#fff",
              fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.68}}>
              {t}
            </div>
          </div>
        ))}
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
        lineHeight:1.72,marginBottom:"1.1rem",padding:"0.75rem 1rem",borderRadius:12,
        background:dark?`${pal.blue}0e`:`${pal.blue}07`,borderLeft:`3px solid ${pal.blue}`}}>
        The incompleteness is not a gap waiting to be filled. It is the nature of
        mathematics itself.
      </div>
    </motion.div>

    {/* THE SLIDE ASKED THE CENTURY'S QUESTION AND ANSWERED IT IN THE SAME
        BREATH. "Can axioms be chosen so complete that every true statement
        can be proven?" sat in a card, and directly under it two more cards
        gave Hilbert's yes and Gödel's no, both before the reader had been
        asked to think for a second about which way it goes. Everybody in
        1920 was wrong about this, which is the whole drama, and a reader who
        is told the answer never gets to be wrong with them. So the question
        is a bet now, placed before the regress and the proof, and the two
        verdicts are the reveal. The axiom panel below opens once the bet is
        down: it is three hundred words, and none of them are needed to have
        an opinion on this. */}
    <div style={{borderRadius:12,overflow:"hidden",marginBottom:"0.6rem",
      border:`2px solid ${pal.gold}55`}}>
      <div style={{padding:"0.75rem 1rem",background:dark?`${pal.gold}12`:`${pal.gold}08`,
        borderBottom:`1.5px solid ${pal.gold}30`,
        fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,color:pal.goldT}}>
        Place your bet first
      </div>
      <div style={{padding:"0.9rem 1rem",background:dark?"rgba(0,0,0,0.12)":"#fff",
        display:"flex",flexDirection:"column",gap:"0.6rem"}}>
        <div style={{textAlign:"center",padding:"1rem 0.9rem",borderRadius:12,
          border:`2px solid ${pal.gold}50`,background:dark?`${pal.gold}0e`:`${pal.gold}07`}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",fontWeight:700,
            color:pal.ink,lineHeight:1.4,fontStyle:"italic"}}>
            Can axioms be chosen so complete that{" "}
            <span style={{color:pal.goldT,fontStyle:"normal",fontWeight:800}}>every</span>{" "}
            true statement can eventually be proven?
          </div>
        </div>
        <div style={{display:"flex",gap:"0.5rem",flexWrap:"wrap"}}>
          {[
            {k:"yes",label:"Yes",sub:"the right axioms exist, somebody just has to find them",col:pal.teal},
            {k:"no",label:"No",sub:"something true will always sit outside every finite list of axioms",col:pal.pur},
          ].map(({k,label,sub,col})=>{
            const decided=bet!==null, mine=bet===k
            return(
              <motion.button key={k} disabled={decided}
                onClick={()=>{if(bet===null){setBet(k);playSound(k==="no"?"correct":"wrong")}}}
                whileHover={decided?{}:{y:-2,boxShadow:`0 6px 18px ${col}3a`}}
                whileTap={decided?{}:{scale:0.98}}
                style={{flex:1,minWidth:170,textAlign:"left",cursor:decided?"default":"pointer",
                  borderRadius:12,padding:"0.75rem 0.9rem",boxSizing:"border-box",
                  border:`2px solid ${decided&&!mine?pal.bdr:col}`,
                  opacity:decided&&!mine?0.55:1,
                  background:decided?(mine?(dark?`${col}18`:`${col}0d`):(dark?"rgba(0,0,0,0.2)":"#fff"))
                    :(dark?`${col}0e`:`${col}07`)}}>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:800,
                  color:TXT(col, dark),lineHeight:1.15}}>{label}
                  {decided&&mine&&<span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
                    fontWeight:800,letterSpacing:"0.08em",textTransform:"uppercase",
                    color:pal.ink2,marginLeft:"0.5rem"}}>your bet</span>}
                </div>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
                  lineHeight:1.6,marginTop:"0.2rem"}}>{sub}</div>
              </motion.button>
            )
          })}
        </div>
        {bet!==null&&<motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
          style={{display:"flex",flexDirection:"column",gap:"0.6rem"}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
            lineHeight:1.72,padding:"0.7rem 0.95rem",borderRadius:12,
            background:dark?`${pal.gold}0e`:`${pal.gold}08`,borderLeft:`4px solid ${pal.gold}`}}>
            {bet==="yes"
              ? <>You are in excellent company: that was the settled view of nearly every
                  mathematician alive, and the programme built on it ran for thirty years.
                  It is also wrong, and the proof came from inside the machinery.</>
              : <>That is the right answer, and almost nobody alive at the time held it.</>}
          </div>
        <div style={{display:"flex",gap:"0.5rem",flexWrap:"wrap"}}>
          {[
            {who:"Hilbert, and almost everyone",col:pal.teal,verdict:"Yes",
             t:"It is only a matter of finding the right axioms and enough patience."},
            {who:"Gödel, 1931",col:pal.pur,verdict:"No",
             t:"And not as an opinion. He proved it, using the very machinery this chapter has been teaching."},
          ].map(({who,col,verdict,t})=>(
            <div key={who} style={{flex:1,minWidth:210,borderRadius:12,overflow:"hidden",
              border:`2px solid ${col}45`}}>
              <div style={{padding:"0.5rem 0.9rem",background:dark?`${col}16`:`${col}0a`,
                borderBottom:`1px solid ${col}28`,display:"flex",alignItems:"baseline",gap:"0.55rem"}}>
                <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:800,
                  color:TXT(col, dark),lineHeight:1}}>{verdict}</span>
                <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700,
                  color:pal.ink2,letterSpacing:"0.04em"}}>{who}</span>
              </div>
              <div style={{padding:"0.7rem 0.9rem",background:dark?"rgba(0,0,0,0.15)":"#fff",
                fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.68}}>
                {t}
              </div>
            </div>
          ))}
        </div>
        </motion.div>}
      </div>
    </div>

    {/* Axioms explained: the debrief of the bet, not its preface. */}
    {bet!==null&&<motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}>
    <div style={{borderRadius:12,overflow:"hidden",marginBottom:"0.6rem",
      border:`2px solid ${pal.blue}${step>=1?"70":"40"}`}}>
      <div style={{padding:"0.75rem 1rem",
        background:dark?"linear-gradient(135deg,#0a0818,#12102a)":"linear-gradient(135deg,#f0eeff,#dcd8ff)",
        borderBottom:`1.5px solid ${pal.blue}28`,
        fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,color:pal.blueT}}>
        {/* "First: what are axioms?" promised a definition slide 1 already
            gave word for word. What is new here is the regress, which is
            what the panel actually contains. */}
        Why a proof cannot justify everything
      </div>
      <div style={{padding:"0.9rem 1rem",background:dark?"#0e0c18":"#fafaff",
        display:"flex",flexDirection:"column",gap:"0.55rem"}}>
        {/* The regress is drawn rather than asserted: justify any step and
            you are asked to justify the justification, and a finite proof
            cannot survive that forever. That reason is the whole idea, so it
            is not left as a subordinate clause under a paragraph claiming
            axioms simply have to exist. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:700,
          color:pal.ink,lineHeight:1.45,marginBottom:"0.55rem"}}>
          Why any proof at all has to start somewhere.
        </div>
        <div style={{display:"flex",alignItems:"center",gap:"0.4rem",flexWrap:"wrap",
          padding:"0.85rem 0.95rem",borderRadius:12,marginBottom:"0.15rem",
          border:`2px solid ${pal.blue}45`,background:dark?`${pal.blue}0c`:`${pal.blue}06`}}>
          {[
            {t:"a step",sub:"why?"},
            {t:"what justifies it",sub:"why that?"},
            {t:"what justifies that",sub:"why THAT?"},
          ].map(({t,sub},i)=>(
            <React.Fragment key={i}>
              {i>0&&<span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",
                fontWeight:800,color:pal.blueT}}>←</span>}
              <motion.div initial={{opacity:0,scale:0.9}} animate={{opacity:1,scale:1}}
                transition={{delay:0.1+i*0.12,type:"spring",stiffness:300}}
                style={{flex:1,minWidth:118,textAlign:"center",padding:"0.5rem 0.6rem",
                  borderRadius:12,border:`1.5px solid ${pal.blue}45`,
                  background:dark?"rgba(0,0,0,0.2)":"#fff",opacity:1-i*0.16}}>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:700,
                  color:pal.ink,lineHeight:1.35}}>{t}</div>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700,
                  color:pal.blueT,marginTop:"0.15rem"}}>{sub}</div>
              </motion.div>
            </React.Fragment>
          ))}
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",
            fontWeight:800,color:pal.blueT}}>←</span>
          <motion.div initial={{opacity:0}} animate={{opacity:1}} transition={{delay:0.5}}
            style={{fontFamily:"'DM Mono',monospace",fontSize:"1.7rem",fontWeight:800,
              color:pal.ink2,flexShrink:0,padding:"0 0.3rem"}}>…</motion.div>
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.75}}>
          A proof is <b style={{color:pal.blueT}}>finite</b>, so the chain stops somewhere. What
          it stops on is accepted without proof, and those are the{" "}
          <strong style={{color:pal.blueT}}>axioms</strong>. Not obvious truths. Just where a
          field agrees to plant its feet.
        </div>
        <div style={{display:"flex",flexDirection:"column",gap:"0.3rem"}}>
          {[
            {ex:"For any two distinct points, there is exactly one straight line through them. (Hilbert’s axioms for plane geometry)"},
            {ex:"Every whole number has a next one, and no two share it. (Peano’s arithmetic)"},
            {ex:"If a claim holds for 0 and survives every step, it holds for all of them. (Peano’s induction)"},
          ].map(({ex},i)=>(
            <div key={i} style={{padding:"0.45rem 0.85rem",borderRadius:9,
              background:dark?`${pal.blue}0c`:`${pal.blue}07`,
              border:`1px solid ${pal.blue}25`,
              fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
              color:pal.ink,fontStyle:"italic",lineHeight:1.65}}>{ex}</div>
          ))}
        </div>
        {/* THE question of the slide becomes the hero it is, and the two
            answers sit under it as a pair so the collision reads at a glance,
            rather than a setup, a question and a punchline all at one
            weight. */}
        {/* ELEVEN UNHEADED LINES, on a slide where every neighbouring block
            has a heading, a colour and a bold claim. Two stretches now, and
            the bold sits on the thing that surprises rather than on
            nothing. */}
        <div style={{borderLeft:`4px solid ${pal.gold}`,paddingLeft:"0.9rem",
          marginBottom:"0.7rem"}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
            letterSpacing:"0.12em",textTransform:"uppercase",color:pal.goldT,
            marginBottom:"0.3rem"}}>Which truths get to be axioms is a choice</div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.7}}>
            <b>a + b = b + a feels axiomatic and is not</b>: from Peano’s axioms, with addition
            defined recursively on top of them, it is a theorem, proved by induction. Pick a
            different starting set and the roles trade places. A proof is always a proof{" "}
            <i>from</i> somewhere.
          </div>
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.7}}>
          From a small set of axioms, all of mathematics is built by proof, which is why the
          bet you just made was the one that mattered: it is a bet about whether that building
          can ever be finished.
        </div>
        {/* STAYS, MARKED SPENT. This used to be {step===0&&…}, so the control
            vanished the instant it was pressed. */}
        {step>0 ? (
          <div style={{width:"100%",padding:"0.7rem",borderRadius:12,boxSizing:"border-box",
            border:`2px solid ${pal.blue}`,background:dark?`${pal.blue}18`:`${pal.blue}0c`,
            color:TXT(pal.blue, dark),fontFamily:"'Fraunces',serif",textAlign:"center",
            fontSize:"1.03rem",fontWeight:700,marginTop:"0.2rem"}}>✓ Show how Gödel proved it</div>
        ) : (
          <motion.button whileHover={{scale:1.02,y:-1}} whileTap={{scale:0.97}}
            onClick={()=>setStep(1)}
            style={{width:"100%",padding:"0.75rem",borderRadius:12,border:"none",cursor:"pointer",
              background:pal.blueF,color:"#fff",fontFamily:"'Fraunces',serif",
              fontSize:"1.12rem",fontWeight:700,boxShadow:`0 4px 14px ${pal.blue}44`,marginTop:"0.2rem"}}>
            Show how Gödel proved it →
          </motion.button>
        )}
      </div>
    </div>

    </motion.div>}

    {/* The incompleteness idea */}
    {step>=1&&<motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}>
    <div style={{borderRadius:12,overflow:"hidden",marginBottom:"0.6rem",
      border:`2px solid ${pal.pur}50`}}>
      <div style={{padding:"0.75rem 1rem",
        background:dark?`${pal.pur}12`:`${pal.pur}08`,
        borderBottom:`1.5px solid ${pal.pur}28`,
        fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,color:pal.purT}}>
        Gödel’s idea, the self-referential sentence
      </div>
      <div style={{padding:"0.9rem 1rem",background:dark?"rgba(0,0,0,0.12)":"#fff",
        display:"flex",flexDirection:"column",gap:"0.55rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.72}}>
          Gödel’s genius was in how he got arithmetic to talk about itself. He gave every
          statement and every proof a number, so that claims about proofs became claims about
          numbers, which arithmetic can already make. With that in place he could build one
          statement that, translated into plain English, says exactly this:
        </div>
        {/* This sentence is the object the whole slide turns on, so it is the
            hero and not one notch above the paragraph describing it. */}
        <div className="kaus-cardx" style={{padding:"1.3rem 1.1rem",borderRadius:12,
          background:dark?`${pal.pur}14`:`${pal.pur}08`,
          border:`2px solid ${pal.pur}50`,textAlign:"center"}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"2rem",fontWeight:700,
            color:pal.purT,fontStyle:"italic",lineHeight:1.35,letterSpacing:"-0.015em"}}>
            “This statement cannot be proven in this system.”
          </div>
        </div>
        {/* The fork is the mechanic, so it gets a question and a pill rather
            than a sentence explaining which buttons to press. */}
        <div style={{textAlign:"center"}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,
            color:pal.ink,lineHeight:1.5}}>
            So is it true, or false?
          </div>
          <div style={{display:"inline-flex",alignItems:"center",gap:"0.5rem",marginTop:"0.5rem",
            fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
            letterSpacing:"0.08em",textTransform:"uppercase",color:pal.purT,
            background:dark?`${pal.pur}22`:`${pal.pur}12`,border:`1.5px solid ${pal.pur}`,
            borderRadius:20,padding:"0.42rem 1rem"}}>
            <motion.span animate={{rotate:[0,14,-14,0]}} transition={{duration:1.8,repeat:Infinity,ease:"easeInOut"}}
              style={{display:"inline-block"}}>⑂</motion.span>
            Try both branches
          </div>
        </div>
        <div style={{display:"flex",gap:"0.4rem",flexWrap:"wrap"}}>
          {[
            {key:"provable",label:"Try: assume it IS provable",col:pal.red},
            {key:"not",label:"Try: assume it is NOT provable",col:pal.teal},
          ].map(({key,label,col})=>(
            <motion.button key={key} whileHover={{scale:1.02,y:-1}} whileTap={{scale:0.97}}
              onClick={()=>setBranch(b=>({...b,[key]:true}))}
              style={{flex:1,minWidth:200,padding:"0.65rem 0.8rem",borderRadius:9,cursor:"pointer",
                border:`2px solid ${col}`,
                background:branch[key]?(dark?`${col}22`:`${col}14`):"none",
                color:TXT(col, dark),fontFamily:"'DM Mono',monospace",fontWeight:700,fontSize:"1.12rem"}}>
              {branch[key]?"✓ ":""}{label}
            </motion.button>
          ))}
        </div>
        {branch.provable&&<motion.div initial={{opacity:0,y:4}} animate={{opacity:1,y:0}}>
          <ForkArm dark={dark} col={pal.red} label="If provable" verdict="Inconsistent"
            beats={[
              <>Then what it claims is false, so it can be proven after all.</>,
              <>That alone would only make the system <strong>unsound</strong>, which is bad enough.</>,
              <>Gödel closes it harder: a system that can do arithmetic can also talk about its
                own proofs, so from a proof of G it can build a proof that G is provable, which
                is exactly ¬G.</>,
              <>It would then prove G and ¬G both.</>,
            ]}/>
        </motion.div>}
        {branch.not&&<motion.div initial={{opacity:0,y:4}} animate={{opacity:1,y:0}}>
          <ForkArm dark={dark} col={pal.teal} label="If not provable" verdict="Incomplete"
            beats={[
              <>Then it correctly claims it cannot be proven, so it is <strong>true</strong>.</>,
              <>A true statement the system cannot reach is precisely what incomplete means.</>,
            ]}/>
        </motion.div>}
        {/* THE NAME WAS AT THE BOTTOM OF A PARAGRAPH.
            This block said the two verdicts, then the theorem, then its name,
            in one run of five sentences. The name of the thing is the most
            useful object on the slide and it was the last four words. It is a
            heading now, the statement sits under it as the statement, and the
            line about the two branches goes above as what it is: the reader
            being told what they just did. */}
        {bothBranches&&<motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}>
          <div className="kaus-prose" style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
            color:pal.ink,lineHeight:1.72,padding:"0.7rem 0.9rem",borderRadius:9,
            background:dark?`${pal.blue}0e`:`${pal.blue}07`,borderLeft:`3px solid ${pal.blue}`}}>
            You just tried both branches and neither one is safe: provable breaks consistency,
            unprovable breaks completeness.
          </div>
          <div style={{marginTop:"0.7rem",padding:"0.85rem 0.95rem 0.95rem",borderRadius:12,
            background:dark?`${pal.blue}14`:`${pal.blue}0a`,border:`2px solid ${pal.blue}45`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:800,
              letterSpacing:"0.1em",textTransform:"uppercase",color:pal.blueT,marginBottom:"0.45rem"}}>
              Gödel’s First Incompleteness Theorem
            </div>
            <div className="kaus-prose" style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
              color:pal.ink,lineHeight:1.68}}>
              Any consistent formal system that can do basic arithmetic and whose axioms a
              machine could list must be incomplete.
            </div>
            <div style={{marginTop:"0.5rem",paddingTop:"0.5rem",borderTop:`1.5px solid ${pal.blue}2e`,
              fontFamily:"'Fraunces',serif",fontSize:"1.22rem",color:pal.ink,lineHeight:1.6}}>
              There will always exist true statements that cannot be proven within it.
            </div>
          </div>
        </motion.div>}
        {step===1&&bothBranches&&<motion.button whileHover={{scale:1.02,y:-1}} whileTap={{scale:0.97}}
          onClick={()=>setStep(2)}
          style={{width:"100%",padding:"0.75rem",borderRadius:12,border:"none",cursor:"pointer",
            background:pal.purF,color:"#fff",fontFamily:"'Fraunces',serif",
            fontSize:"1.12rem",fontWeight:700,marginTop:"0.3rem"}}>
          {/* Names the act, not the topic behind it. */}
          Show what this means for you →
        </motion.button>}
      </div>
    </div>
    </motion.div>}

    {/* Step 2: what this means */}
    {step>=2&&<motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}>
    <div style={{borderRadius:12,overflow:"hidden",marginBottom:"0.85rem",
      border:`2px solid ${pal.teal}50`}}>
      <div style={{padding:"0.75rem 1rem",
        background:dark?`${pal.teal}10`:`${pal.teal}07`,
        borderBottom:`1.5px solid ${pal.teal}28`,
        fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,color:pal.tealT}}>
        What Gödel means, and what he does not mean
      </div>
      <div style={{padding:"0.9rem 1rem",background:dark?"rgba(0,0,0,0.12)":"#fff",
        display:"flex",flexDirection:"column",gap:"0.5rem"}}>
        <div style={{display:"flex",gap:"0.4rem",flexWrap:"wrap"}}>
          {[
            {label:"He does NOT mean",col:pal.red,
             items:["Mathematics is unreliable","Proofs are worthless","Anything can be true or false","You cannot trust what has been proven"]},
            {label:"He DOES mean",col:pal.teal,
             items:["No axiom system a machine could write down can prove everything","Some true statements will forever resist proof","Mathematical truth is larger than formal proof","The search can never end, mathematics is inexhaustible"]},
          ].map(({label,col,items})=>(
            <div key={label} style={{flex:1,minWidth:160,borderRadius:12,overflow:"hidden",
              border:`1.5px solid ${col}45`}}>
              <div style={{padding:"0.45rem 0.85rem",background:dark?`${col}14`:`${col}09`,
                borderBottom:`1px solid ${col}28`,fontFamily:"'DM Mono',monospace",
                fontSize:"1.12rem",fontWeight:800,letterSpacing:"0.04em",color:TXT(col, dark)}}>{label}</div>
              <div style={{padding:"0.6rem 0.85rem",background:dark?"rgba(0,0,0,0.12)":"#fff",
                display:"flex",flexDirection:"column",gap:"0.3rem"}}>
                {items.map((item,i)=>(
                  <div key={i} style={{display:"flex",gap:"0.4rem",alignItems:"flex-start"}}>
                    <span style={{color:TXT(col, dark),fontWeight:700,flexShrink:0}}>
                      {col===pal.red?"✗":"✓"}
                    </span>
                    <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
                      color:pal.ink,lineHeight:1.6}}>{item}</span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.72,
          padding:"0.75rem 0.9rem",borderRadius:9,
          background:dark?`${pal.teal}0e`:`${pal.teal}08`,borderLeft:`3px solid ${pal.teal}`}}>
          Every proof you have learned to build in this module is still perfectly valid.
          Gödel does not make proofs less powerful; <strong style={{color:pal.goldT}}>he makes the mathematical universe
          larger than any single formal system</strong>. That is not a limitation. It is a wonder.
        </div>
      </div>
    </div>
    </motion.div>}

    {/* `trap` is earned here: the reader has just been told, twice, that such
        a system must be incomplete, and the reflex is to carry that verdict
        over to a system the theorem was never about. The familiar sentence
        is the trap. */}
    {step>=2&&<MCQ dark={dark}
      topic="The clause that is not fine print"
      flavour="trap"
      coachTip="Nothing here turns on whether the statements are true. It turns on what a proof is allowed to start from."
      q="Take as your axioms every true statement about the whole numbers, all of them. No machine could ever write that list down. What does dropping that one condition leave the system free to be?"
      options={[
        "Consistent and complete at once, with Gödel’s theorem simply not reaching it.",
        "Still incomplete, because Gödel’s sentence can be built inside any system whatsoever.",
        "Inconsistent, because a list that long is certain to contradict itself somewhere.",
      ]}
      wrongNotes={[
        null,
        "Gödel’s construction needs the axioms to be listable by a machine. Hand it a list no machine could ever write out and the construction has nothing to build on.",
        "Every statement on that list is TRUE, and true statements cannot contradict one another. The system comes out consistent and complete, and useless.",
      ]}
      correct={0}
      explanation={<>
        <ExFacts dark={dark} accent={pal.gold} items={[
          { term:"Consistent", read:"because every axiom on the list is true, and true statements cannot contradict each other." },
          { term:"Complete", read:"because every truth about the whole numbers is already an axiom, so every one of them has a one-line proof." },
          { term:"Not listable", read:"and that is the condition that has gone. No machine can enumerate the true statements, so nothing here contradicts Gödel." },
        ]}/>
        <div style={{marginTop:"0.7rem"}}>
          Gödel’s construction needs a system whose rules a machine can check, because that is what
          lets him write a sentence <em>inside</em> the system that talks about the system’s own
          proofs. Take the checkable rules away and there is no sentence left to build.
          <div style={{marginTop:"0.55rem",fontSize:"1.2rem",color:pal.ink,lineHeight:1.7}}>
            Which is why the theorem is not really a limit on truth. It is a limit on what you can
            get out of a finite set of rules you are able to write down, and that is the only kind
            of mathematics anyone can actually do.
          </div>
        </div>
      </>}
      takeaway={<>Truth and provability are two different properties, and this is the only place in mathematics where the difference has teeth. A system can have all the truths and still be useless, because having them is not the same as being able to find them.</>}
      hint="The theorem has three conditions and you have just been told which one fails here. Strike it, then ask what is left standing in the way of the system being both things at once."
      onAnswer={v=>{if(v){pi.clearWrong();setAns(true)}else{pi.bumpWrong("Count the conditions. Consistent, capable of arithmetic, axioms a machine could list. This system fails the third, so the theorem has nothing to say about it.")}}}
    />}

    {ans&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(68,51,204,0.1)":"rgba(68,51,204,0.11)",
        border:`1.5px solid ${pal.blue}`,fontFamily:"'Fraunces',serif",
        fontSize:"1.3rem",color:pal.ink,lineHeight:1.72}}>
        Gödel proved that <strong style={{color:pal.purT}}>proof itself has limits</strong>. Every
        formal system that can do arithmetic, and whose axioms a machine could list, contains statements
        that are <strong style={{color:pal.tealT}}>true but unprovable inside it</strong>, so such a system
        can be consistent or complete, never both.{" "}
        <span style={{fontWeight:700}}>Mathematics is not a puzzle to be completed, it is an
        infinite territory to be explored.</span>
      </div>
      <Badge dark={dark} label="Gödel · incompleteness · axioms · formal system · self-reference"/>
      <SlideVerdict dark={dark}/>
      <Next dark={dark} onClick={next} label="Now you prove it →"/>
    </motion.div>}
  </>
}

// Slide 8: now you prove it
function PR_S8({next,dark}){
  const pal=P(dark)
  const[chosen,setChosen]=useState(null)
  // The shape-to-technique map is a reminder the reader opens, not a table
  // printed in front of the question; see the note on the card below.
  const[mapOpen,setMapOpen]=useState(false)
  const[revealed,setRevealed]=useState({})
  const[guessResults,setGuessResults]=useState({})
  const[celebrated,setCelebrated]=useState(false)
  const[wrongIdxs,setWrongIdxs]=useState(new Set())
  // `technique` and `stepIdx` live per challenge, keyed by id, because this
  // slide opens and closes three of them. Shared single values lose the work:
  // reopening a finished challenge clears its technique, so the three commit
  // buttons come back instead of the completed proof and picking one
  // overwrites an instinct score already recorded, and leaving a half-built
  // proof to look at another challenge carries the other one's step counter
  // back with it. Keyed per challenge, reopening restores exactly what was
  // left and the score is written once.
  const[techniqueBy,setTechniqueBy]=useState({})
  const[progress,setProgress]=useState({})
  const technique=chosen?(techniqueBy[chosen]||null):null
  const stepIdx=chosen?(progress[chosen]||0):0
  const[ans,setAns]=useState(null)
  // This slide answers three things in sequence (the technique guess, the
  // guided build, the closing question), so one shared anti-repeat pair backs
  // all three: separate private memories let two of them land on the
  // identical coach line back to back.
  const sharedCorrectRef=useRef(-1)
  const sharedWrongRef=useRef(-1)
  const[techReaction,setTechReaction]=useState("")
  const techCorrectRef=sharedCorrectRef
  const techWrongRef=sharedWrongRef
  const[guidedOk,setGuidedOk]=useState("")
  const[guidedBad,setGuidedBad]=useState("")
  // Which guided line was chosen last. `wrongIdxs` holds every miss, which is
  // what dims them, and cannot say which one the note is answering.
  const[lastGuidedBad,setLastGuidedBad]=useState(null)
  const guidedCorrectRef=sharedCorrectRef
  const guidedWrongRef=sharedWrongRef
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",9000)},[])

  const challenges=[
    // `flavour` and `bridge` live on the table row rather than being
    // hard-coded into the card below, because the card is rendered once and
    // reused for all three challenges. `predict` and `listen` are the honest
    // labels: this slide asks for a commitment to a technique before anything
    // opens, using the compass taught directly above it.
    {id:"A",label:"Challenge A",
     claim:"For any integer n, n(n+3) is always even.",
     technique:"Direct proof",
     flavour:"predict",
     // THE SET-UP AND THE FIRST ASK ARE ONE BLOCK NOW. Simone: "voglio che
     // la compatti alla domanda e che la scrivi come la stessa, cosi
     // organizzi anche meglio lo spazio."
     hint:"Look at what the expression is already factored into. The two factors are not consecutive, so ask what the gap between them is and whether that is enough.",
     guided:[
       {label:"Setup",phase:"Setup",
        prompt:"This claim turns up already factored, and that is it telling you something about itself. Before any reasoning happens: how should a direct proof of a for-all claim formally open?",
        options:["Take n = 4, so n(n+3) = 28, which is even.",
                 "n(n+3) is even, as this proof will now show.",
                 "Let n be any integer."],
        correct:2,
       wrongNotes:[
        "One value, and the claim is about every integer there is. An example can open an illustration and never a proof.",
        "That announces the conclusion before anything supports it. A proof opens by naming what it is GIVEN, not what it intends to reach.",
        null,
       ],
        text:"Let n be any integer."},
       {label:"Observe",phase:"Argument",
        prompt:"What’s the key structural fact about n(n+3) that you should notice first?",
        options:["n(n+3) is always positive for n>0.",
                 "n(n+3) is the product of two integers three apart.",
                 "n(n+3) equals n²+3n, so expand it and simplify."],
        correct:1,
       wrongNotes:[
        "True, and it says nothing about being even. The claim also covers negative n, which this would leave out entirely.",
        null,
        "Expanding is legal and it hides the thing doing the work. As a product you can ask about each factor’s parity; as a sum you cannot.",
       ],
        text:"n(n+3) is the product of two integers that differ by 3."},
       {label:"Key fact",phase:"Argument",
        prompt:"Two integers three apart. What guarantees one of them is even?",
        options:["Three is a factor of one of them, and every multiple of 3 is even.",
                 "Adding 3 to an integer never changes whether it is even, so both have the same parity.",
                 "Adding an odd number flips parity, so n and n+3 are never both even and never both odd."],
        correct:2,
       wrongNotes:[
        "6 is a multiple of 3 and 9 is a multiple of 3. Being a multiple of 3 says nothing at all about being even.",
        "It always changes it. 4 is even and 7 is odd, which is exactly why n and n+3 can never share a parity.",
        null,
       ],
        text:"Adding an odd number flips parity, so exactly one of n and n+3 is even."},
       {label:"Conclude",phase:"Conclusion",
        prompt:"How do you close the proof, in the language a mathematician would actually write?",
        options:["Checking n=1,2,3,4 all give even results, so the claim holds.",
                 "A product that contains an even factor is itself even. Therefore n(n+3) is even for every integer n.",
                 "n(n+3) is even, obviously, since it always has been in every case tried."],
        correct:1,
       wrongNotes:[
        "Four values out of infinitely many. The argument above already covered all of them, and finishing on examples throws that away.",
        null,
        "Obvious is not a step. Every line here was forced, so the closing line should name the fact that forces it.",
       ],
        text:"A product containing an even factor is even. Therefore n(n+3) is even for all integers n. ∎"},
     ],
     fun:"Nothing in that argument cared about the 3 in particular, only that it was odd: n(n+k) is even for every odd k. For an even k the parity never flips, so n(n+k) is even exactly when n is, and the whole fact turns out to be one line about parity wearing a product as a disguise."},
    {id:"B",label:"Challenge B",
     claim:"There is no largest prime number.",
     technique:"Proof by contradiction",
     flavour:"quick",
     // THE SET-UP AND THE FIRST ASK ARE ONE BLOCK NOW. Simone: "voglio che
     // la compatti alla domanda e che la scrivi come la stessa, cosi
     // organizzi anche meglio lo spazio."
     hint:"Assume there is a largest prime. Call the complete list p₁, p₂, …, pₙ. Now construct a new number from this list.",
     guided:[
       {label:"Assume opposite",phase:"Setup",
        prompt:"A claim that something does not exist gives you nothing to work with until you do one particular thing to it. A proof by contradiction always opens the same formal way: which phrasing correctly sets it up?",
        options:["List every prime you can find and check whether the list ever ends.",
                 "Assume there are infinitely many primes, then try to verify it with examples.",
                 "Suppose, for contradiction, that there are only finitely many primes: p₁, p₂, …, pₙ."],
        correct:2,
       wrongNotes:[
        "The list never ends, which is the thing being proved, and no amount of listing could ever show it.",
        "Contradiction assumes the OPPOSITE of the claim. Assuming the claim and then checking it is not an argument at all.",
        null,
       ],
        text:"Suppose there are finitely many primes: p₁, p₂, …, pₙ."},
       {label:"Construct",phase:"Argument",
        prompt:"You have a complete (assumed) list of every prime. What’s Euclid’s move?",
        options:["Multiply every prime in the list together and add 1: N = (p₁×p₂×…×pₙ) + 1.",
                 "Add every prime in the list together: N = p₁+p₂+…+pₙ.",
                 "Take the largest prime pₙ and add 1 to it: N = pₙ+1."],
        correct:0,
       wrongNotes:[
        null,
        "A sum gives you no control over divisibility. It is the PRODUCT that makes every prime on the list divide it exactly.",
        "pₙ + 1 need not avoid the other primes on the list. Take 7 + 1 = 8, which 2 divides.",
       ],
        text:"Let N = (p₁ × p₂ × ... × pₙ) + 1."},
       {label:"Analyse",phase:"Argument",
        prompt:"Why can’t any prime pᵢ from your list divide N?",
        options:["N is bigger than every pᵢ, and bigger numbers can’t be divided by smaller ones.",
                 "Dividing N by any pᵢ always leaves a remainder of 1, by the way N was built.",
                 "N might be prime itself, so it has no divisors at all."],
        correct:1,
       wrongNotes:[
        "Bigger numbers are divided by smaller ones constantly: 10 by 2. Size is not what rules the divisors out.",
        null,
        "It might be prime, and that is a separate branch rather than the reason. A prime also has divisors, 1 and itself.",
       ],
        text:"N is not divisible by any pᵢ (dividing leaves remainder 1). So N has no prime factors in our list."},
       {label:"Contradiction",phase:"Argument",
        prompt:"What contradiction have you just found?",
        options:["Every integer greater than 1 has a prime factor, but N has no prime factor in our supposedly complete list.",
                 "N turns out to be negative, which is impossible for a product of primes.",
                 "N equals one of the primes already in the list, so the list has a repeat."],
        correct:0,
       wrongNotes:[
        null,
        "N is a product of positive numbers with one added, so it is positive and large.",
        "N is bigger than every prime on the list, since it is all of them multiplied together and then one more.",
       ],
        text:"N must have a prime factor (every integer > 1 does). That prime is not in our complete list: contradiction. ↯"},
       {label:"Conclude",phase:"Conclusion",
        prompt:"What does this contradiction force you to conclude?",
        options:["N must not really be an integer.",
                 "The list was just incomplete by accident, a bigger list would work.",
                 "The assumption of a finite, complete list of primes must be false, so there are infinitely many primes."],
        correct:2,
       wrongNotes:[
        "N was built out of integers by multiplying and adding, so an integer is exactly what it is. The clash is elsewhere.",
        "The list was assumed COMPLETE, and the argument works against any finite list whatever. There is no bigger one that escapes it.",
        null,
       ],
        text:"Therefore there is no largest prime: infinitely many primes exist. ∎ (Euclid, c. 300 BC)"},
     ],
     fun:"Euclid built this number, (p₁ × … × pₙ) + 1, around 300 BC, though he wrote it forwards rather than by contradiction: hand him any finite list of primes and he produces a prime that is not on it. Over 2,300 years and millions of pages of mathematics later, nobody has found a way to improve it."},
    {id:"C",label:"Challenge C",
     claim:"For all n ≥ 1: 1 + 3 + 5 + … + (2n−1) = n²",
     technique:"Mathematical induction",
     flavour:"listen",
     // THE SET-UP AND THE FIRST ASK ARE ONE BLOCK NOW. Simone: "voglio che
     // la compatti alla domanda e che la scrivi come la stessa, cosi
     // organizzi anche meglio lo spazio."
     hint:"The left side is the sum of the first n odd numbers. Base case: n=1. Inductive step: assume it holds for k, prove k+1.",
     guided:[
       {label:"Base case",phase:"Setup",
        prompt:"This is a claim indexed by n whose k+1 case has the k case sitting inside it. Every induction proof opens the same way, with two named parts: what is the first one here?",
        options:["n=0: check that an empty sum equals 0² = 0.",
                 "n=1: the left side is just 1, and the right side is 1² = 1; they match.",
                 "Check several small values like n=1,2,3 to be safe."],
        correct:1,
       wrongNotes:[
        "The claim is stated from n ≥ 1, so the base case is the first value it actually covers.",
        null,
        "A base case is ONE value, and the inductive step carries it from there. Checking more is not wrong, it is just not the named part.",
       ],
        text:"n=1: left side = 1. Right side = 1² = 1. ✓"},
       {label:"Inductive hyp.",phase:"Setup",
        prompt:"What’s the second named part: the assumption you formally state before arguing anything?",
        options:["Assume the formula holds for every n at once.",
                 "Assume the next odd number after 2k−1 is k+1.",
                 "Assume the formula holds for one particular value n=k: 1+3+…+(2k−1) = k²."],
        correct:2,
       wrongNotes:[
        "That is the claim itself, so assuming it leaves nothing to prove.",
        "The next odd number after 2k−1 is 2k+1. k+1 is not generally odd at all.",
        null,
       ],
        text:"Assume: 1+3+…+(2k−1) = k² for some k ≥ 1."},
       {label:"Prove n=k+1",phase:"Argument",
        prompt:"Using that assumption, what do you need to show for n=k+1?",
        options:["Add the next odd number, 2(k+1)−1 = 2k+1, to both sides and show the total equals (k+1)².",
                 "Multiply both sides of the assumption by (k+1).",
                 "Just substitute k+1 for k everywhere and assume the equation still holds."],
        correct:0,
       wrongNotes:[
        null,
        "The sum grows by ADDING its next term, not by scaling everything already inside it.",
        "That assumes the k+1 case, which is precisely what the step has to show. The argument would be proving itself.",
       ],
        text:"1+3+...+(2k−1)+(2(k+1)−1) = k² + (2k+1) = (k+1)². ✓"},
       {label:"Conclude",phase:"Conclusion",
        prompt:"How do the base case and inductive step combine into a full, formally-stated proof?",
        options:["Since it worked for n=1 and n=k+1, it must work for all n by pattern-matching.",
                 "The base case anchors n=1, and the inductive step shows k true forces k+1 true, so by induction, it holds for every n≥1.",
                 "You’d need to check every value of n individually to be fully sure."],
        correct:1,
       wrongNotes:[
        "Pattern-matching is not what carries it. The step is a conditional, and the base case is what sets it running.",
        null,
        "That is the work induction exists to avoid, and it could never finish.",
       ],
        text:"By induction, 1+3+…+(2n−1) = n² for all n ≥ 1. ∎"},
     ],
     fun:"You can see this one, not just prove it: 1, then 1+3=4, then 1+3+5=9, then 1+3+5+7=16. Each odd number is exactly the L-shaped border that grows one square into the next. The Pythagoreans noticed this by staring at dots on the ground 2,500 years ago, more than a thousand years before anyone wrote a line of algebra."},
  ]

  const sel=chosen!==null?challenges.find(c=>c.id===chosen):null
  const solvedCount=Object.keys(revealed).length
  const correctGuessCount=Object.values(guessResults).filter(Boolean).length

  useEffect(()=>{
    if(solvedCount===3&&!celebrated){
      setCelebrated(true)
      coachSay("celebrate",
        correctGuessCount===3?"Three for three, and the three were different animals: one built forwards, one assumed the opposite, one climbed a ladder. Picking the right one is most of the difficulty and you did it cold.":
        correctGuessCount>=1?"Three closed. Notice what decided each one: a claim that arrived already factored wanted nothing but the factoring, a claim that something cannot exist wanted contradiction, a claim whose k+1 case has its k case inside it wanted induction. The shape chose the tool, not the topic.":
        "Three closed. The technique was the part you guessed at, and that is the part worth collecting: a claim that hands you its own structure on line one, a claim that nothing exists, a claim about all n whose cases nest. Each of those has a usual answer.")
    }
  },[solvedCount])

  // Once every guided step for the open challenge is answered correctly, it
  // locks in as solved
  useEffect(()=>{
    if(chosen&&sel&&technique&&stepIdx>=sel.guided.length&&!revealed[chosen]){
      setRevealed(r=>({...r,[chosen]:true}))
    }
  },[stepIdx,chosen,technique])

  function pickOption(oi){
    if(!sel)return
    const step=sel.guided[stepIdx]
    if(oi===step.correct){
      setGuidedOk(randomVariant(CORRECT_LINES,guidedCorrectRef));setGuidedBad("");setLastGuidedBad(null)
      setProgress(p=>({...p,[sel.id]:(p[sel.id]||0)+1}));setWrongIdxs(new Set())
    }
    else{
      setGuidedBad(randomVariant(WRONG_LINES,guidedWrongRef))
      setLastGuidedBad(oi)
      setWrongIdxs(w=>new Set([...w,oi]))
    }
  }


  // Pi watched this question in silence before. A miss now brings a real
  // hand on the first attempt, because a second blind guess teaches nothing.
  const pi = useCoachCompanion({ dark, wrongThreshold: 1 })

  return<>
    <CoachTakeover {...pi.takeoverProps}/>
    <SlideIntro dark={dark} beats={[
      {mood:"challenge",eyebrow:"Coach Pi",
       text:"You pick the technique this time, and I’m just watching."},
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}}>
      <div className="kaus-eyebrow" style={{display:"flex",alignItems:"center",gap:"0.55rem",marginBottom:"1.3rem"}}>
        <div style={{width:"20px",height:"3px",borderRadius:"2px",background:pal.blue,flexShrink:0}}/>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,
          color:pal.blueT,textTransform:"uppercase",letterSpacing:"0.15em"}}>
          Now you prove it
        </div>
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.75rem,7.2vw,2.3rem)",fontWeight:800,
        color:pal.ink,lineHeight:1.2,letterSpacing:"-0.02em",marginBottom:"1rem"}}>
        Three claims. No scaffolding.<br/>
        <span style={{color:pal.blueT}}>You choose the technique.</span>
      </div>

      {/* THE RECAP CAME OUT OF THE TOP OF THIS SLIDE. A line saying this
          is what every slide before it was building towards, then three
          chips reading back the three proofs the reader had just done:
          Gauss folding the triangle, √2 collapsing, the dominoes falling.
          Simone, on recaps: a reader who has just finished a slide does not
          need it read back to them. What is left is the one thing this
          page needs said, which is what the reader is about to be asked to
          do and what the compass below is for.
          Two lines of encouragement went with it. "Being right feels like
          nothing else in mathematics" and "take your time, the value is in
          the thinking, not the speed" are both about the reader rather than
          about the mathematics, and the slide is better without them. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
        lineHeight:1.72,marginBottom:"0.9rem"}}>
        Three claims wait below, and no label on any of them says which technique it wants: the
        compass below is the only help there is.
        <strong style={{color:pal.blueT}}> Read the shape, then commit before you open it.</strong>{" "}
        Being wrong costs nothing, and it shows you exactly where the instinct is still soft.
      </div>

      <div style={{borderRadius:12,overflow:"hidden",marginBottom:"1.1rem",
        border:`1.5px solid ${pal.bdr}`}}>
        {/* THREE EQUAL COLUMNS AT 1.15rem RAN 28px OFF A 288px ROW, and
            "Conclusion" is the word that was cut. The type follows the
            width now and the letter spacing comes off at the small end.
            AND 288 IS NOT THE NARROWEST ROW. At 320 the card gives 248,
            so a column is 83 and "Conclusion" at the old 0.9rem floor was
            90: the same word, cut again, by 12. The floor is the
            project's own 12.4px for prose, the side padding comes in, and
            the tracking goes, which together put the longest of the three
            at 75 in the 79 a column then has. */}
        <div style={{display:"flex"}}>
          {[
            {part:"Setup",col:pal.gold},
            {part:"Argument",col:pal.pur},
            {part:"Conclusion",col:pal.teal},
          ].map(({part,col},i)=>(
            <div key={part} style={{flex:"1 1 0",minWidth:0,textAlign:"center",
              padding:"0.55rem clamp(0.1rem,1.2vw,0.25rem)",
              background:dark?`${col}1c`:`${col}10`,
              borderLeft:i>0?`1.5px solid ${pal.bdr}`:"none",
              fontFamily:"'DM Mono',monospace",
              fontSize:"clamp(0.78rem, 3.3vw, 1.15rem)",fontWeight:800,
              color:TXT(col, dark)}}>
              {part}
            </div>
          ))}
        </div>
        <div style={{padding:"0.7rem 0.9rem",background:dark?"rgba(0,0,0,0.15)":"#fff",
          fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.65}}>
          Every proof has these three parts, in this order. Each decision below is tagged with
          its part, so <strong style={{color:pal.blueT}}>you pick up the shape as well as the
          reasoning</strong>.
        </div>
      </div>

      {/* THE CHEAT SHEET WAS OPEN ON THE DESK DURING THE EXAM. This slide
          asks the reader to read the shape of three unlabelled claims and
          commit to a technique, and directly above those three claims sat a
          table mapping five shapes to their techniques, which turns the
          capstone from a judgement into a lookup. Every row in it is a
          criterion taught on its own slide earlier, so it is a reminder, not
          new material, and a reminder belongs where a reader can reach for
          it rather than in front of the question. It is one tap away, on the
          same screen, closed by default: whoever opens it is choosing to,
          which is itself worth knowing. */}
      {!mapOpen ? (
        <motion.button whileHover={{scale:1.01,y:-1}} whileTap={{scale:0.98}}
          onClick={()=>setMapOpen(true)}
          style={{width:"100%",padding:"0.8rem 1rem",marginBottom:"1.2rem",
            borderRadius:12,boxSizing:"border-box",cursor:"pointer",textAlign:"left",
            border:`2px dashed ${pal.gold}70`,background:dark?`${pal.gold}0c`:`${pal.gold}07`,
            display:"flex",alignItems:"center",gap:"0.7rem"}}>
          <span style={{fontSize:"1.3rem"}}>🧭</span>
          <span style={{minWidth:0}}>
            <span style={{display:"block",fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
              fontWeight:800,textTransform:"uppercase",letterSpacing:"0.1em",
              color:TXT(pal.gold, dark)}}>If you want the map</span>
            <span style={{display:"block",fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
              color:pal.ink,lineHeight:1.55,marginTop:"0.15rem"}}>
              Which shape of claim calls for which technique, all five in one place. Try reading
              the three claims first.
            </span>
          </span>
        </motion.button>
      ) : (
      <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}>
      {/* This slide asks for a commitment to a technique before anything is
          seen, three times, and scores it with an instinct tracker, so the
          criterion for that choice has to be on screen before the guesses are
          spent, not inside the explanation of the closing question. Each
          technique exists because a particular shape of claim makes it the
          natural move, so naming the shapes turns four techniques into a
          single decision. Every row below is a criterion taught on its own
          slide earlier, gathered in one place: the quantifier asymmetry,
          claims that nothing exists, negation, nesting, and forked
          definitions. Nothing new is introduced here, it is assembled. */}
      <div style={{borderRadius:16,overflow:"hidden",marginBottom:"1.2rem",
        border:`2.5px solid ${pal.gold}60`,
        boxShadow:dark?`0 6px 26px ${pal.gold}22`:`0 6px 20px ${pal.gold}1a`}}>
        {/* Two solid stops walked down by whiteOn, for the same reason as
            the challenge bar: the `bb` alpha stop was the accent at 73% over
            the page, lighter than the accent, and the white heading on it
            measured 3.09:1. */}
        <div style={{padding:"0.8rem 1.1rem",background:`linear-gradient(120deg, ${whiteOn(pal.gold, 5.6)}, ${whiteOn(pal.gold, 4.6)})`,
          display:"flex",alignItems:"center",gap:"0.6rem"}}>
          <span style={{fontSize:"1.3rem"}}>🧭</span>
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",color:"#fff",
            fontWeight:800,textTransform:"uppercase",letterSpacing:"0.11em"}}>
            How to choose, before you guess
          </span>
        </div>
        <div style={{padding:"1.1rem",background:dark?"rgba(0,0,0,0.15)":"#fff"}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",fontWeight:700,
            color:pal.ink,lineHeight:1.35,marginBottom:"0.45rem",letterSpacing:"-0.01em"}}>
            {/* The list under this line has five rows, because two of them
                are the same technique run on two shapes of claim, so the
                count did not survive being read. The point was never the
                count. */}
            You are not choosing between techniques.{" "}
            <span style={{color:pal.goldT}}>You are reading the shape of the claim.</span>
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:600,color:pal.ink,
            lineHeight:1.7,marginBottom:"0.9rem"}}>
            Each technique exists because one shape of claim makes it the obvious move. Learn the
            shapes and the choice stops being a guess.
          </div>

          <div style={{display:"flex",flexDirection:"column",gap:"0.5rem"}}>
            {[
              {shape:'“for every n …”',col:pal.teal,tech:"Induction",
               why:<>if the n+1 case <b style={{color:pal.tealT}}>contains</b> the n case, the hypothesis is already inside what you are proving</>},
              {shape:'“no such thing exists”',col:pal.pur,tech:"Contradiction",
               why:<>there is no object to compute with, so <b style={{color:pal.purT}}>negate it</b> and the object appears</>},
              {shape:'“if P then Q”, P easy to encode',col:pal.blue,tech:"Direct proof",
               why:<>write P in algebra and <b style={{color:pal.blueT}}>push forward</b> until Q falls out</>},
              {shape:'“if P then Q”, but ¬Q is easier',col:pal.blue,tech:"Direct proof of the contrapositive",
               why:<>prove <b style={{color:pal.blueT}}>¬Q ⟹ ¬P</b> instead: same claim, easier starting material</>},
              {shape:"a definition in it forks",col:pal.gold,tech:"Cases",
               why:<>no single expression covers both branches, so <b style={{color:pal.goldT}}>split and cover</b> every one</>},
            ].map(({shape,col,tech,why},i)=>(
              <motion.div key={i} initial={{opacity:0,x:-10}} animate={{opacity:1,x:0}}
                transition={{delay:0.1+i*0.08,type:"spring",stiffness:250}}
                style={{borderRadius:12,overflow:"hidden",
                  border:`2px solid ${col}45`,background:dark?`${col}0b`:`${col}06`}}>
                <div style={{display:"flex",alignItems:"center",gap:"0.7rem",flexWrap:"wrap",
                  padding:"0.6rem 0.9rem",background:dark?`${col}14`:`${col}09`,
                  borderBottom:`1px solid ${col}25`}}>
                  <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:700,
                    color:pal.ink,fontStyle:"italic",flex:1,minWidth:170,lineHeight:1.35}}>{shape}</span>
                  <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",
                    fontWeight:800,color:TXT(col, dark)}}>→</span>
                  <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:800,
                    color:TXT(col, dark),letterSpacing:"0.02em"}}>{tech}</span>
                </div>
                <div style={{padding:"0.55rem 0.9rem",fontFamily:"'Fraunces',serif",
                  fontSize:"1.2rem",color:pal.ink,lineHeight:1.65}}>{why}</div>
              </motion.div>
            ))}
          </div>

          {/* A reader can arrive here having tapped nothing, so the last
              line cannot count proofs they have already built: it used to
              say four of them were behind them. It describes what the
              techniques do instead, which is true on arrival. */}
          <div style={{marginTop:"0.95rem",padding:"0.85rem 1rem",borderRadius:12,
            background:dark?`${pal.blue}10`:`${pal.blue}08`,borderLeft:`4px solid ${pal.blue}`}}>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.75}}>
              These overlap on purpose, and more than one usually works. The question is never
              “which is legal”, it is{" "}
              <b style={{color:pal.blueT}}>which one hands you something to hold on line one</b>.
              After that it is the ordinary work of whichever technique does that.
            </div>
          </div>
        </div>
      </div>
      </motion.div>
      )}

    </motion.div>

    {/* Progress + instinct tracker */}
    <div style={{display:"flex",alignItems:"center",gap:"0.7rem",flexWrap:"wrap",
      marginBottom:"0.9rem"}}>
      <div style={{display:"flex",gap:"0.4rem"}}>
        {challenges.map(ch=>{
          const done=!!revealed[ch.id], right=guessResults[ch.id]
          return(
            <div key={ch.id} style={{width:36,height:36,borderRadius:9,display:"flex",
              alignItems:"center",justifyContent:"center",fontFamily:"'DM Mono',monospace",
              fontWeight:700,fontSize:"1.03rem",transition:"all 0.25s",
              border:`2px solid ${done?(right?pal.teal:pal.gold):pal.bdr}`,
              background:done?(right?(dark?`${pal.teal}22`:`${pal.teal}14`):(dark?`${pal.gold}22`:`${pal.gold}14`)):"transparent",
              color:TXT(done?(right?pal.teal:pal.gold):pal.ink2, dark)}}>
              {done?(right?"✓":"●"):ch.id}
            </div>
          )
        })}
      </div>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",color:pal.ink2}}>
        {solvedCount}/3 solved{solvedCount>0?` · instinct ${correctGuessCount}/${solvedCount}`:""}
      </div>
    </div>

    {/* Challenge selector */}
    <div style={{display:"flex",flexDirection:"column",gap:"0.5rem",marginBottom:"0.7rem"}}>
      {challenges.map(ch=>(
        <motion.div key={ch.id} layout style={{borderRadius:12,overflow:"hidden",
          border:`2px solid ${chosen===ch.id?pal.blue+"70":pal.bdr}`,
          boxShadow:chosen===ch.id?`0 6px 20px ${pal.blue}22`:"none",transition:"box-shadow 0.25s"}}>
          <motion.button whileHover={{opacity:0.94}} whileTap={{scale:0.99}}
            onClick={()=>{setChosen(chosen===ch.id?null:ch.id);setTechReaction("");setGuidedOk("");setGuidedBad("");setWrongIdxs(new Set())}}
            style={{width:"100%",textAlign:"left",padding:"0.85rem 1rem",
              background:chosen===ch.id
                ?(dark?"linear-gradient(135deg,#0a0818,#12102a)":"linear-gradient(135deg,#f0eeff,#dcd8ff)")
                :(dark?"rgba(255,255,255,0.02)":"rgba(0,0,0,0.02)"),
              border:"none",cursor:"pointer",
              display:"flex",justifyContent:"space-between",alignItems:"flex-start",gap:"0.75rem"}}>
            <div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
                fontWeight:800,color:TXT(chosen===ch.id?pal.blue:pal.ink2, dark),
                textTransform:"uppercase",letterSpacing:"0.09em",marginBottom:"0.35rem"}}>
                {ch.label}
              </div>
              {/* The claim is what the user is choosing between, so it reads
                  at hero-adjacent size, not at caption size. */}
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:600,
                color:pal.ink,lineHeight:1.5}}>
                <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
                  fontWeight:800,letterSpacing:"0.08em",color:pal.blueT}}>CLAIM </span>
                <span style={{fontStyle:"italic"}}>{ch.claim}</span>
              </div>
            </div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",
              color:pal.blueT,flexShrink:0}}>{chosen===ch.id?"▲":"▼"}</div>
          </motion.button>

          {chosen===ch.id&&<div style={{padding:"0.9rem 1rem",
            background:dark?"#0e0c18":"#fafaff",
            borderTop:`1.5px solid ${pal.blue}25`,
            display:"flex",flexDirection:"column",gap:"0.55rem"}}>

            {/* The row's own flavour and bridge announce the committing
                moment the whole slide is built around, so opening a challenge
                does not drop the reader onto three unlabelled buttons. Both
                retire once the technique is committed. `topic` is the
                challenge label, so the pill still says which of the three
                this is. */}
            {!technique&&<ChallengeHead dark={dark} accent={pal.blue} topic={ch.label} flavour={ch.flavour}/>}
            <CoachBridge dark={dark}answered={!!technique}/>

            {/* Technique selector */}
            {!technique&&<>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:700,
                color:pal.ink,lineHeight:1.55}}>
                Which technique fits this claim? Commit before you see anything.
              </div>
              <div style={{display:"flex",gap:"0.4rem",flexWrap:"wrap"}}>
                {/* ALL FIVE, because the compass directly above this card
                    teaches five shapes and a reader who follows it to
                    "Cases" or to the contrapositive could not say so. A
                    pick that is not the most natural one is already
                    handled kindly below, so widening the list costs
                    nothing and stops the slide contradicting itself. */}
                {["Direct proof","Direct proof of the contrapositive","Proof by contradiction",
                  "Mathematical induction","Proof by cases"].map(t=>(
                  <motion.button key={t} whileHover={{scale:1.03,y:-1,background:dark?"rgba(68,51,204,0.12)":"rgba(68,51,204,0.11)"}} whileTap={{scale:0.95}}
                    onClick={()=>{
                      const right=t===ch.technique
                      setTechniqueBy(m=>({...m,[ch.id]:t}))
                      setProgress(p=>({...p,[ch.id]:0}));setWrongIdxs(new Set());setGuidedOk("");setGuidedBad("")
                      setGuessResults(g=>({...g,[ch.id]:right}))
                      setTechReaction(right?randomVariant(TECH_CORRECT,techCorrectRef):randomVariant(TECH_WRONG,techWrongRef))
                    }}
                    style={{flex:1,minWidth:140,padding:"0.7rem 0.5rem",borderRadius:9,
                      border:`1.5px solid ${pal.blue}45`,background:"none",cursor:"pointer",
                      fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
                      color:pal.blueT,fontWeight:700,textAlign:"center"}}>
                    {t}
                  </motion.button>
                ))}
              </div>
            </>}

            {/* After technique chosen */}
            {technique&&<>
              <div style={{padding:"0.5rem 0.85rem",borderRadius:9,
                background:technique===sel.technique
                  ?(dark?`${pal.teal}12`:`${pal.teal}08`)
                  :(dark?`${pal.gold}12`:`${pal.gold}08`),
                border:`1.5px solid ${technique===sel.technique?pal.teal:pal.gold}45`}}>
                <div style={{marginBottom:"0.6rem"}}>
                  <Coach mood={technique===sel.technique?"correct":"wrong"} message={techReaction||(technique===sel.technique?"Good instinct.":"Interesting choice.")} size={36} showBubble={true} autoSpeak dark={dark}/>
                </div>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.65}}>
                  {technique===sel.technique
                    ?<>That is indeed the right technique for this claim.</>
                    :<>The most natural technique here is <strong style={{color:pal.blueT}}>{sel.technique}</strong>, though yours may also work. See why below.</>
                  }
                </div>
              </div>

              {/* Guided reasoning: build the proof yourself, one decision at
                  a time */}
              {!revealed[ch.id]&&<>
                <Hint hint={sel.hint} dark={dark}/>
                {/* A pill on the widget itself, rather than two italic lines
                    describing it. */}
                <div style={{textAlign:"center"}}>
                  <div style={{display:"inline-flex",alignItems:"center",gap:"0.5rem",
                    fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
                    letterSpacing:"0.08em",textTransform:"uppercase",color:pal.blueT,
                    background:dark?`${pal.blue}22`:`${pal.blue}12`,border:`1.5px solid ${pal.blue}`,
                    borderRadius:20,padding:"0.42rem 1rem"}}>
                    <motion.span animate={{x:[0,4,0]}} transition={{duration:1.5,repeat:Infinity,ease:"easeInOut"}}
                      style={{display:"inline-block"}}>▸</motion.span>
                    Build it yourself
                  </div>
                </div>

                {/* Confirmed steps so far */}
                {sel.guided.slice(0,stepIdx).map(({label,text,phase},i)=>(
                  <div key={i}>
                    <ProofStep step={i+1} label={label} phase={phase} dark={dark} col={pal.teal}>
                      {text}
                    </ProofStep>
                    {i===stepIdx-1&&guidedOk&&<div style={{marginTop:"-0.15rem",paddingLeft:"0.15rem"}}>
                      <Coach mood="correct" message={guidedOk} size={36} showBubble={true} autoSpeak dark={dark}/>
                    </div>}
                  </div>
                ))}

                {/* Current decision */}
                {stepIdx<sel.guided.length&&(()=>{
                  const step=sel.guided[stepIdx]
                  return(
                    <div style={{borderRadius:12,overflow:"hidden",
                      border:`1.5px solid ${pal.blue}45`}}>
                      <div style={{padding:"0.55rem 0.9rem",
                        background:dark?`${pal.blue}12`:`${pal.blue}08`,
                        borderBottom:`1px solid ${pal.blue}28`,
                        display:"flex",alignItems:"center",gap:"0.6rem"}}>
                        <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
                          fontWeight:700,color:pal.blueT}}>{`Step ${stepIdx+1} of ${sel.guided.length}`}</span>
                        {step.phase&&<span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
                          fontWeight:700,color:TXT(phaseColor(pal,step.phase), dark),
                          border:`1px solid ${phaseColor(pal,step.phase)}55`,borderRadius:6,
                          padding:"0.12rem 0.4rem",textTransform:"uppercase",letterSpacing:"0.06em"}}>
                          {step.phase}
                        </span>}
                      </div>
                      <div style={{padding:"0.8rem 0.9rem",background:dark?"rgba(0,0,0,0.12)":"#fff",
                        display:"flex",flexDirection:"column",gap:"0.55rem"}}>
                        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:600,
                          color:pal.ink,lineHeight:1.65}}>{step.prompt}</div>
                        <div style={{display:"flex",flexDirection:"column",gap:"0.4rem"}}>
                          {step.options.map((opt,oi)=>{
                            const isWrong=wrongIdxs.has(oi)
                            return(
                              <motion.button key={oi} disabled={isWrong}
                                whileHover={isWrong?{}:{x:4,borderColor:pal.blue,boxShadow:`0 3px 12px ${pal.blue}22`}}
                                whileTap={isWrong?{}:{scale:0.98}}
                                onClick={()=>pickOption(oi)}
                                style={{textAlign:"left",padding:"0.65rem 0.9rem",borderRadius:9,
                                  border:`1.5px solid ${isWrong?"#c8382060":pal.bdr}`,
                                  background:isWrong?(dark?"rgba(200,56,32,0.1)":"rgba(200,56,32,0.11)"):"transparent",
                                  color:TXT(isWrong?pal.ink2:pal.ink, dark),
                                  fontFamily:"'Fraunces',serif",fontSize:"1.2rem",lineHeight:1.55,
                                  cursor:isWrong?"default":"pointer",opacity:isWrong?0.65:1}}>
                                {isWrong&&<span style={{color:TXT("#c83820", dark),fontWeight:700}}>✗ </span>}
                                {opt}
                              </motion.button>
                            )
                          })}
                        </div>
                        {wrongIdxs.size>0&&<div>
                          <Coach mood="wrong" message={guidedBad||"Not that one. Look at the step before it."} size={36} showBubble={true} autoSpeak dark={dark}/>
                          {/* The line written for THIS wrong step. These three
                              challenges are where the chapter hands the work
                              over, so a miss here deserves better than a line
                              about proofs in general. */}
                          <WrongNote dark={dark}>
                            {lastGuidedBad!==null && sel && sel.guided[stepIdx] && sel.guided[stepIdx].wrongNotes
                              ? sel.guided[stepIdx].wrongNotes[lastGuidedBad] : null}
                          </WrongNote>
                        </div>}
                      </div>
                    </div>
                  )
                })()}
              </>}

              {/* The completed proof */}
              {revealed[ch.id]&&<>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
                  color:pal.blueT,letterSpacing:"0.1em",marginBottom:"0.3rem"}}>
                  {sel.technique}, built by you, step by step
                </div>
                {sel.guided.map(({label,text,phase},i)=>(
                  <ProofStep key={i} step={i+1} label={label} phase={phase} dark={dark} col={pal.blue}>
                    {text}
                  </ProofStep>
                ))}
                <QED dark={dark}/>
                {sel.fun&&<motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
                  transition={{delay:0.25}}
                  style={{padding:"0.8rem 1.05rem",borderRadius:9,marginTop:"0.2rem",
                    background:dark?`${pal.pur}12`:`${pal.pur}08`,
                    border:`1px solid ${pal.pur}35`,display:"flex",gap:"0.65rem",
                    alignItems:"flex-start"}}>
                  <span style={{fontSize:"1.3rem",flexShrink:0}}>✦</span>
                  <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
                    color:TXT(dark?"#f1ecff":"#241a3d", dark),lineHeight:1.85,fontStyle:"italic"}}>{sel.fun}</div>
                </motion.div>}
              </>}
            </>}
          </div>}
        </motion.div>
      ))}
    </div>

    {solvedCount===3&&<motion.div initial={{opacity:0,y:10}} animate={{opacity:1,y:0}}
      style={{borderRadius:12,overflow:"hidden",marginBottom:"0.9rem",
        border:`2px dashed ${pal.pur}55`}}>
      <div style={{padding:"0.7rem 1rem",background:dark?`${pal.pur}12`:`${pal.pur}08`,
        fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:800,color:pal.purT,
        textTransform:"uppercase",letterSpacing:"0.08em"}}>
        🎁 Bonus, for the curious
      </div>
      <div style={{padding:"0.9rem 1rem",background:dark?"rgba(0,0,0,0.12)":"#fff",
        fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.75}}>
        Here is one nobody has ever proved. Take any positive whole number. If it’s even, halve it.
        If it’s odd, triple it and add 1. Repeat. The <strong style={{color:pal.purT}}>Collatz conjecture</strong>{" "}
        claims you always land on 1. Every number anyone has tried, by hand or by supercomputer,
        does. Nobody has proved it always happens, and nobody has found one where it fails.
        The three techniques you just used are the ones still being thrown at it.
      </div>
    </motion.div>}

    {/* THE BRIDGE USED TO HAND OVER THE ANSWER. It read "it was the shape of
        the claim that chose the tool. Say what that means in one line", and
        the right option read "reading what shape the claim has, and which
        technique that shape calls for": the reader matched six words and
        scored. It was also a question about the ACTIVITY rather than about
        any claim, which is the recite-a-definition shape this project rules
        out. A fourth claim, unproved, sorted by its own shape, is a decision
        instead: all three options name a real technique and only the claim
        decides. */}
    {solvedCount===3&&<MCQ dark={dark} correctMsgRef={sharedCorrectRef} wrongMsgRef={sharedWrongRef}
      topic="Reading the shape"
      flavour="last"
      coachTip="All three techniques are on the table. Ask which one the claim actually hands something to."
      q={<>For every integer n ≥ 1: <b>2<sup>n</sup> &gt; n</b>. Which technique does the shape of that claim call for?</>}
      options={[
        "Induction: it is indexed by n, and the n+1 case has the n case sitting inside it.",
        "Contradiction: assume some n breaks it, and derive something impossible.",
        "A direct proof: the claim hands you algebra, and you compute your way to the inequality.",
      ]}
      wrongNotes={[
        null,
        "Contradiction is what a claim that NOTHING EXISTS asks for, because negating it is the only way to get an object in your hands. This one claims an inequality holds everywhere, and negating it hands you a single n with no structure attached to it.",
        "A direct proof needs a hypothesis to encode, and the only thing given here is the range n ≥ 1, which is not an object you can compute with. Write the claim one step up and the giveaway appears: 2ⁿ⁺¹ is 2·2ⁿ, so the case you want contains the case you have.",
      ]}
      correct={0}
      explanation={<>
        2<sup>n+1</sup> = 2·2<sup>n</sup>, so the n+1 case is the n case doubled, and a claim that
        carries its own previous case inside it is asking for induction. Choosing is reading, not
        recalling: you look at the claim and ask what shape it has.
        <ExFacts dark={dark} accent={pal.gold} items={[
          { term:"Indexed by n", read:"wants induction, because the k+1 case contains the k case inside it." },
          { term:"Nothing exists", read:"wants contradiction, because negating it is the only way to get an object in your hands." },
          { term:"Encodes in algebra", read:"wants a direct proof, because the hypothesis already hands you something to compute with." },
        ]}/>
        <div style={{marginTop:"0.7rem"}}>
          Memorising pairs fails on the first unfamiliar claim, and trying everything is what you do
          when you have not read the claim yet.
        </div>
      </>}
      takeaway={<>The first line of a proof is decided by the claim, not by you. Find what the claim hands you to hold, and the technique is whichever one accepts it.</>}
      hint="Write the claim out at n+1 and look at it for a moment. If the thing you are trying to prove contains the thing you already have, one technique is built for exactly that."
      onAnswer={v=>{if(v){pi.clearWrong();setAns(true)}else{pi.bumpWrong("Write 2ⁿ⁺¹ as 2·2ⁿ and look at what is standing on the right. The claim is holding its own previous case out to you.")}}}
    />}

    {ans&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      {/* The score leads as the live number it is, what was learned becomes
          three chips, and the closing thought keeps the space it earns, so
          the six closing lines are not all at one weight. */}
      <div style={{borderRadius:12,overflow:"hidden",marginBottom:"0.8rem",
        border:`2px solid ${pal.blue}`}}>
        <div className="kaus-cardx" style={{padding:"0.95rem 1.1rem",textAlign:"center",
          background:dark?"rgba(68,51,204,0.14)":"rgba(68,51,204,0.11)",
          borderBottom:`1.5px solid ${pal.blue}35`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
            letterSpacing:"0.12em",textTransform:"uppercase",color:pal.blueT,marginBottom:"0.3rem"}}>
            Your instinct today
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.75rem,7.2vw,2.3rem)",fontWeight:800,
            color:pal.blueT,lineHeight:1.15}}>
            {correctGuessCount} <span style={{color:pal.ink2,fontSize:"1.7rem"}}>/ 3</span>
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink2,
            lineHeight:1.6,marginTop:"0.25rem"}}>
            and that number climbs with every proof you read or write
          </div>
        </div>
        <div className="kaus-cardx" style={{padding:"0.95rem 1.1rem",background:dark?"rgba(0,0,0,0.15)":"#fff"}}>
          <div style={{display:"flex",gap:"0.4rem",flexWrap:"wrap",marginBottom:"0.8rem"}}>
            {[
              {icon:"🔎",t:"What a proof is"},
              {icon:"∀",t:"How to read its language"},
              {icon:"🧭",t:"How to choose a technique"},
            ].map(({icon,t},i)=>(
              <motion.span key={i} initial={{opacity:0,scale:0.9}} animate={{opacity:1,scale:1}}
                transition={{delay:0.35+i*0.09,type:"spring",stiffness:300}}
                style={{flex:1,minWidth:150,display:"flex",alignItems:"center",gap:"0.5rem",
                  padding:"0.5rem 0.85rem",borderRadius:999,fontFamily:"'Fraunces',serif",
                  fontSize:"1.2rem",color:pal.ink,fontWeight:600,
                  border:`1.5px solid ${pal.blue}45`,background:dark?`${pal.blue}0e`:`${pal.blue}07`}}>
                <span style={{fontSize:"1.2rem",flexShrink:0}}>{icon}</span>{t}
              </motion.span>
            ))}
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,
            color:pal.ink,lineHeight:1.6}}>
            More than that, you have felt what{" "}
            <span style={{color:pal.blueT}}>mathematical certainty</span> feels like: the moment a
            chain of logic closes and leaves no doubt.
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:600,color:pal.ink,
            lineHeight:1.7,marginTop:"0.4rem"}}>
            That feeling does not diminish. Mathematics has given you a way to know things forever.
          </div>
        </div>
      </div>
      <Badge dark={dark} label="direct · contradiction · induction · technique selection · mathematical proof"/>
      <SlideVerdict dark={dark}/>
      <Next dark={dark} onClick={next} label="Finish the chapter →"/>
    </motion.div>}
  </>
}

export default function ProofsModule({sent,mode,darkMode,onComplete,onGoToPractice,startSlide,onSlideChange}){
  // Re-entering the chapter starts the slide tallies from nothing.
  useEffect(()=>{ resetTally() },[])
  const pal=P(darkMode)
  // `sent` is set when the reader was aimed at a specific slide from outside
  // the chapter, by a panel that knows exactly which slide dismantles a given
  // belief. Such a visit skips the chapter's own Learn/Practice intro, so
  // this component must not open its own landing page offering the same two
  // choices again: being sent somewhere and then asked where you want to go
  // is not a deep link.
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
  // Mounting only `SLIDES[slide]` makes React throw the whole subtree away on
  // navigation and build a brand new one, fresh useState everywhere, on the
  // way back, so every answered question, every revealed proof step and every
  // playground state resets. `visited` tracks every slide index reached in
  // this Learn session; the render below keeps each of those mounted
  // permanently, hidden with CSS `display` when it is not the current one, so
  // its internal state sits untouched until the reader scrolls back to it. A
  // slide never reached stays unmounted, so nothing narrates or plays a sound
  // ahead of the reader.
  const[visited,setVisited]=useState(()=>new Set([startSlide||0]))
  // `visited` has to be extended here rather than in goNext alone. Any other
  // way of arriving at a slide, Previous or resuming a saved session at an
  // index nobody walked to in this session, would move `slide` to an index
  // the render guard below still counts as unvisited, and the page comes back
  // empty with only the header on it. Tracking the current slide covers every
  // route in, including ones added later.
  useEffect(()=>{ setVisited(v=>v.has(slide)?v:new Set(v).add(slide)) },[slide])
  const SLIDES=[PR_Intro,PR_S1,PR_S2,PR_S3,PR_S4,PR_S5,PR_S5B,PR_S6,PR_S7,PR_S8]
  // A SAVED RESUME POSITION CAN OUTLIVE THE CHAPTER IT POINTS INTO. The
  // index and the chapter's length are both written to localStorage when the
  // reader leaves, and neither is revalidated when they come back; every
  // slide added or removed since then makes the stored pair a little more
  // wrong. Left alone, an index past the end matches no slide in the render
  // below, so the chapter paints as an empty page under a counter reading
  // "10 / 9", with nothing on it and no way forward.
  useEffect(()=>{ if(slide > SLIDES.length-1) setSlide(Math.max(0, SLIDES.length-1)) },
    [slide, SLIDES.length])

  useEffect(()=>{if(view==="landing"||view==="practice")return;onSlideChange?.(slide,SLIDES.length)},[slide,view])

  useEffect(()=>{piSilence();stopSpeaking()},[])

  function goNext(){
    // THE LAST NEXT ENDS THE CHAPTER, IT DOES NOT SKIP PAST IT. This
    // used to call onGoToPractice as well, which threw the reader into
    // sixteen questions the instant the last slide was done and walked
    // straight over the closing screen Module.jsx now shows. Seven of
    // the twenty-two chapters did that and fifteen did not, so the end
    // of a chapter depended on which chapter it was. The questions are
    // one press away on the screen that follows.
    if(slide===SLIDES.length-1){onComplete?.();return}
    stopSpeaking()
    const nextSlide=Math.min(slide+1,SLIDES.length-1)
    setSlide(nextSlide)
    setVisited(v=>v.has(nextSlide)?v:new Set(v).add(nextSlide))
    scrollPageToTop()
  }

  if(view==="landing")return(
    <motion.div initial={{opacity:0,y:16}} animate={{opacity:1,y:0}}
      style={{maxWidth:720,margin:"0 auto",padding:"1rem"}}>

      <div className="kaus-mast" style={{display:"flex",alignItems:"center",gap:"1rem",flexWrap:"wrap",marginBottom:"1.15rem",paddingTop:"0.3rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.9rem,8vw,2.6rem)",fontWeight:500}}>
          <span style={{color:pal.blueT}}>P</span><span style={{color:pal.ink}}> ⟹ </span>
          <span style={{color:pal.tealT}}>Q</span>
        </div>
        {/* The chapter landing carries one flourish beside its own big symbol: a curve, an arc, a row of dots, drawn at low opacity next to a heading that already names the subject. It illustrates the title rather than adding to it, and every chapter has the same one, so none is announced. */}
        <svg aria-hidden="true" focusable="false" width="76" height="76" viewBox="0 0 76 76" style={{flexShrink:0,opacity:0.7}}>
          <motion.rect x="8" y="8" width="60" height="60" fill="none" stroke={pal.gold} strokeWidth={3.5}
            initial={{pathLength:0,opacity:0}} animate={{pathLength:1,opacity:1}}
            transition={{duration:1.1,ease:"easeInOut",delay:0.3}}/>
          <motion.text x="38" y="46" textAnchor="middle" fontFamily="'Fraunces',serif" fontSize="20" fill={pal.gold}
            initial={{opacity:0}} animate={{opacity:1}} transition={{delay:1.2}}>∎</motion.text>
        </svg>
      </div>

      <ChapterTitle dark={darkMode} pal={pal}
        title={<>Learn to prove.</>}
        blurb={<>Reading a proof and building one are different sports, and school only ever
        drilled the first. What a proof actually is, the language it runs on, four
        techniques that cover most of mathematics, and then the place where proof
        itself runs out. <strong style={{color:pal.goldT}}>By the end you prove claims you have never seen before</strong>.</>}/>


<ChapterDoors n={19} dark={darkMode} pal={pal} learnCol={pal.blue} practiceCol={pal.teal}
        learnDesc={"What a proof even is, the language it runs on, four techniques that cover most of mathematics, and three claims you close with nobody telling you how."}
        practiceDesc={"No clock, so take as long as a proof deserves."}
        onLearn={()=>setView("learn")} onPractice={()=>onGoToPractice?.()}/>

      
    </motion.div>
  )

  

  const isIntro=slide===0
  const slideNum=isIntro?null:slide

  function goPrevOrExit(){
    stopSpeaking()
    piSilence()
    if(slide>0){
      setSlide(s=>Math.max(s-1,0))
      scrollPageToTop()
    }else{
      setView("landing")
    }
  }

  return(
    <motion.div initial={{opacity:0}} animate={{opacity:1}}
      style={{maxWidth:720,margin:"0 auto",padding:"1rem"}}>
      <style>{`
        /* A 136px label column and a 0.85rem gap leave the sentence beside
           it 143px on a phone: two words a line, eleven lines deep. The
           label keeps its column where there is room and sits above the
           sentence where there is not. */
        .pf-case { display:flex; gap:0.85rem; align-items:flex-start; }
        .pf-case > * { min-width:0; }
        @media (max-width:620px) { .pf-case { display:block; }
          .pf-case > :first-child { width:auto !important; margin-bottom:0.2rem; } }
      `}</style>
      <div style={{display:"flex",alignItems:"center",gap:"0.75rem",marginBottom:"1rem"}}>
        <motion.button whileHover={{scale:1.03,x:-2,boxShadow:`0 4px 14px ${pal.gold}28`}} whileTap={{scale:0.96}}
          onClick={goPrevOrExit}
          style={{background:`${pal.gold}14`,border:`1.5px solid ${pal.gold}50`,borderRadius:12,
            padding:"0.5rem 1rem",color:pal.ink,fontSize:"0.93rem",fontWeight:600,
            fontFamily:"'DM Mono',monospace",letterSpacing:"0.08em",textTransform:"uppercase",
            cursor:"pointer",minHeight:40,display:"flex",alignItems:"center",gap:"0.4rem",
            boxShadow:`0 2px 8px ${pal.gold}14`}}>
          <span aria-hidden="true">←</span> Previous
        </motion.button>
        {!isIntro&&<>
        <div style={{flex:1,minWidth:0}}/>
        <div style={{display:"flex",alignItems:"baseline",gap:"0.25rem",flexShrink:0,
          fontFamily:"'DM Mono',monospace"}}>
          <span style={{fontSize:"1.2rem",fontWeight:800,color:pal.goldT,
            letterSpacing:"-0.01em"}}>{slideNum}</span>
          <span style={{fontSize:"0.93rem",fontWeight:700,color:pal.ink2}}>/ {SLIDES.length-1}</span>
        </div>
        </>}
      </div>
      {/* Every slide the reader has ever reached stays mounted here
          permanently, display:none when it is not the current one, instead of
          being swapped for a fresh instance on every navigation, so Previous
          returns to exactly how that slide was left. See the `visited` note
          above its useState near the top of this component. Framer Motion
          still plays each slide's enter animation, but only the one time it
          first mounts: flipping `display` on an already-mounted node never
          re-triggers initial to animate, so revisiting shows it instantly,
          mid-progress, with no replayed intro or narration. */}
      <div style={{position:"relative"}}>
        {SLIDES.map((S,i)=>{
          if(!visited.has(i) && i!==slide) return null
          return(
            <div key={i} style={{display:i===slide?"block":"none"}}>
              <motion.div
                initial={{opacity:0,y:24,scale:0.98}}
                animate={{opacity:1,y:0,scale:1}}
                transition={{duration:0.32,ease:[0.25,0.46,0.45,0.94]}}>
                <SlideScope id={"m19s"+i}><S next={goNext} dark={darkMode}/></SlideScope>
                <SlideAside n={19} i={i} dark={darkMode} />
              </motion.div>
            </div>
          )
        })}
      </div>
    </motion.div>
  )
}
