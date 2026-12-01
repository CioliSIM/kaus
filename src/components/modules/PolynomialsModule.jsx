import { useState, useEffect, useRef, createContext, useContext } from "react"
import { scrollPageToTop } from "../pageTop"
import { Seam, useFigK, figPx } from "../slideKit"
import { motion, AnimatePresence } from "framer-motion"
import { coachSay, piPresence, piSilence } from "../CoachOverlay"
import { noteRep } from "../trainingLog"
import { stopSpeaking, SpeakThis } from "../Coach"
import { CoachGuide } from "../CoachCompanion"
import Coach from "../Coach"
import AskBlock, { askText, splitAsk, Given } from "../AskBlock"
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

// The accent as the solid surface a white-type band sits on. Same three
// values the palette already names, reached by hue so a component handed
// `pal.warm` can find `warmF` without the call site passing both.
const _FILL = { "#c8602a":"#ab5224", "#d4703a":"#ab5224",
                "#2d5a4e":"#2d5a4e", "#4a8070":"#2d5a4e",
                "#a8893e":"#816930", "#b89848":"#816930" }
const FILL = (c) => _FILL[c] || c

// WHERE IT WENT. A wrong pick used to be answered by a full-page coach
// takeover, or by nothing at all. This is the sentence that names the move
// that was missed, on the card the reader is already looking at, and it
// never names the answer.
function WrongNote({ dark, children, top = false }) {
  const pal = P(dark)
  if (!children) return null
  return (
    <motion.div initial={{opacity:0,y:4}} animate={{opacity:1,y:0}}
      style={{marginTop: top ? "0.6rem" : 0, marginBottom:"0.2rem", position:"relative",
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

// ── Sym ─────────────────────────────────────────────────────────────────────
// One lowercase mathematical symbol inside a label the house style sets in
// uppercase. Every eyebrow, pill and card heading in this project is
// uppercased, which is right for words and wrong for a letter that IS a
// number: the chapter teaches that the root being hunted is p/q and the slider is b, and the label then shows it in
// capitals, where it is a different symbol or an English word.
// The style stays; the letter is exempted.
const Sym = ({children}) => <span style={{textTransform:"none"}}>{children}</span>

const TXT = (c, dark) => litText(c, dark) || (dark ? _TXT.d : _TXT.l)[c] || _TXT.l[c] || c

// JAVASCRIPT PRINTS A HYPHEN WHERE MATHS WANTS A MINUS, and it prints
// "−6.0" where a whole number is wanted. Every readout the reader compares
// against a label elsewhere on the same screen goes through here, so the
// sign in "p = −6" is the same glyph as the sign in the "−6" on the tile
// above it, and an integer result has no decimal tail. `signed` adds the
// leading + that a column of results reads better with.
const num = (v, { dp = 2, signed = false } = {}) => {
  if (v === undefined || v === null || Number.isNaN(v)) return ""
  let t = Number(v).toFixed(dp)
  if (t.includes(".")) t = t.replace(/\.?0+$/, "")
  if (t === "-0") t = "0"
  const neg = t.startsWith("-")
  const body = neg ? t.slice(1) : t
  // Zero takes no sign, so a value that rounds to nothing never comes
  // back wearing a + it has not earned.
  if (Number(t) === 0) return body
  return neg ? `−${body}` : signed ? `+${body}` : body
}

// The two live readouts on the Vieta playground, written the way a person
// writes them. Printed straight from the numbers, r₁ = −3 gave the factor
// "(x−(-3))" and the expansion of (x−3)(x+4) gave "x² + 1x − 12", which is
// the bonus target "x² + x − 12" set in a notation that does not match it,
// so landing on the target did not look like landing on it. A zero
// coefficient is dropped rather than printed as "+ 0x".
const factorOf = r => r === 0 ? "x" : r > 0 ? `(x − ${r})` : `(x + ${Math.abs(r)})`
// Both roots at zero is the one pair whose factors do not read when simply
// written next to each other: "xx" is not a product, so that case keeps
// its dot.
const factoredPair = (a, b) =>
  a === 0 && b === 0 ? "x · x" : factorOf(a) + factorOf(b)
const monicQuadratic = (b, c) => {
  let t = "x²"
  if (b !== 0) t += ` ${b > 0 ? "+" : "−"} ${Math.abs(b) === 1 ? "" : Math.abs(b)}x`
  if (c !== 0) t += ` ${c > 0 ? "+" : "−"} ${Math.abs(c)}`
  return t
}

// Every slide opens with the same eyebrow above its own heading: a short
// coloured tick in a flex row, then a tracked uppercase label. Only the
// eyebrow is shared, because each slide sizes its heading inline at the call
// site.
const SlideEyebrow=({children,dark,color,center})=>{
  const pal=P(dark)
  const col=color||pal.warm
  return <div className="kaus-eyebrow" style={{display:"flex",alignItems:"center",gap:"0.55rem",marginBottom:"1.3rem",
    justifyContent:center?"center":"flex-start"}}>
    <div style={{width:"20px",height:"3px",borderRadius:"2px",background:col,flexShrink:0}}/>
    <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
      color:TXT(col, dark),textTransform:"uppercase",letterSpacing:"0.15em"}}>{children}</div>
  </div>
}

// One AudioContext, created on first use and reused. Browsers cap the number
// of live contexts (Chrome allows about six), and this module fires a sound
// on every option pick, hand probe and candidate tap, so a context per sound
// passes the cap: the constructor throws, the try/catch swallows it, and the
// module goes silent for the rest of the session with nothing in the
// console.
// The context is shared with every other sound in the app. See audio.js:
// each file solving the cap on its own is what put the application past it.
function audioCtx() { return sharedAudioCtx() }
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

// Correct-answer lines. They fire from many different questions across the
// module, so none of them may name a number or a concept: one of them would
// be nonsense on a question about end behaviour, the next on a question
// about a remainder. What EVERY question in this chapter has in common is
// an expression whose written form already carries the answer, so each line
// reacts to that move being made rather than praising in the abstract.
const CORRECT_LINES = [
  "Yes. You read that off the form instead of computing it.",
  "Right. The shape of the expression answered it before any arithmetic could.",
  "Correct, and it holds well past this one example.",
  "You asked what the expression is made of, and it told you. That is the move.",
  "Got it, and by reasoning about the thing rather than about the formula for it.",
  "Yes, and not by luck. Trace it back and the same reasoning works on the next one.",
  "There it is. You found the structure instead of me handing it over.",
  "Right. Degree, leading coefficient, roots: a polynomial carries its biography in public.",
  "Yes. One substitution settles a claim that looks like it needs an argument.",
  "Correct. You treated it as something built out of factors rather than as a long sum.",
  "That one. Nothing about the answer depended on the numbers being small.",
  "Got it, and the same reading scales to degree nine, where nobody wants to expand anything.",
]

// Wrong-answer lines, also reused across many questions and therefore kept
// concept-agnostic for the same reason. Each names a concrete next move that
// is available on ANY polynomial question here, such as substituting a
// value, re-reading the form or checking a sign, rather than a bare try
// again. The line that follows is the per-question note, which is where
// anything specific belongs.
// A SHARED LINE MAY ASK, NEVER DIAGNOSE. This pool is drawn from at random on
// every wrong pick in the module, so no line in it can know which question it
// landed on. Lines that asserted what the reader had just done were therefore
// bluffing on most of the questions they reached, and a line that asserted how
// many options the card held was false wherever a question has fewer. A line
// may ask, or name something worth checking; the sentence that says what
// actually went wrong is the per-question note, written for its own question,
// and it is the only thing allowed to diagnose.
const POLY_WRONG_LINES = [
  "Not that one. Put an actual number in. A polynomial will answer a claim about itself in a single substitution.",
  "No. Read the expression again and say what it is made of before deciding what it does.",
  "Close. Something true is not automatically the thing that was asked, so check it against the question.",
  "No. Check the signs. More wrong answers in this chapter come from one sign than from anything else.",
  "Not it. Go back to the last line you are sure of and move forward one at a time.",
  "No. Count what the expression actually has: how many terms, which powers, and which powers are missing.",
  "Not it. What is the degree. That alone rules some of these out before any work.",
  "No. A root and a factor are one fact written two ways. Which of the two did the question want.",
  "Close. Multiply your answer back out and see whether you get what you started with. Polynomials are checkable, which is rare and worth using.",
  "Not that. The leading term decides what happens far from zero and the constant decides what happens at it.",
]

// The two typed-answer steps need their own openers. Half the MCQ pool is
// written about an option list ("something in there is true, but it is not
// what was asked"), which says nothing to someone who has typed a number,
// and the note underneath already names the slip. These are short on
// purpose: the reading that follows is the content.
const POLY_TYPED_WRONG_LINES = [
  "Not that number. The line you are solving is shorter than it looks.",
  "No. Write the surviving line down on its own first, then solve that.",
  "Not quite. One of the two brackets is doing nothing at all at this value of x.",
  "No. Put your number back in and see which side refuses to balance.",
  "Close. Solve the bracket that is actually doing the work and leave the other one alone.",
]

// Every question in the Learn slides is a bespoke inline block, and all of
// them open with the same trio in the same order: the hand-over, the banner,
// the prompt. The trio lives here so the bridge and the flavour land
// identically everywhere instead of being copy-pasted per slide and
// drifting. `question` is the prompt node itself, kept at the call site so
// each slide keeps its own wording and colours. A `QPrompt` node is a
// marker: it is never mounted, it is unpacked, so the set-up, the given
// panel and the ask are laid out by this one component for every question
// in the chapter.
// A QUESTION IS A QUESTION AND A SET OF ANSWERS. EVERYTHING ELSE WENT.
//
// What used to stand between the figure above and the options: a coach
// bubble captioned "before you answer", a filled banner carrying a flavour
// headline and an icon, a pill repeating the topic, an eyebrow reading "The
// question", and a second read of the prompt by Pi underneath it. Five
// pieces of furniture and most of a screen, and by the time the reader had
// scrolled past them the figure the question is ABOUT had gone off the top.
// A question you cannot see the subject of is not a question, it is a
// memory test.
//
// So the trio holds the ask and nothing else. Pi is in it, small, on the
// left, and Pi READS the question, which costs no height at all because the
// line he says is the line already on the card. `coachTip` moves down to
// ride in with the hint, under the options, where a reader who is stuck
// goes looking. Same card as the reference chapter.
//
// `topic`, `flavour` and `answered` are still accepted so no call site has
// to change; nothing draws them any more.
function ChallengeIntro({ dark, accent, topic, flavour="work", bridge, answered, question }) {
  const pal = P(dark)
  const col = accent || pal.sand
  const carded = question && question.type === QPrompt
  // A carded prompt keeps its own `given` panel and its own node; a bare
  // heading question is passed through untouched.
  const node = carded ? question.props.children : question
  const { setup: promptSetup, ask } = splitAsk(node, col)
  // A prompt that is one bare question has no set-up of its own, and the
  // hand-over written for that question is exactly what Pi should be saying
  // at that moment, so it becomes the set-up instead of a separate bubble.
  const setup = promptSetup || (bridge || null)
  const spoken = [typeof setup === "string" ? setup : "", askText(node)]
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
  const given = carded ? question.props.given : null
  return (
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
  )
}

// The option letter is a filled 30x30 circular badge: a tinted accent disc
// while unpicked, and a solid green or red disc with a white tick or cross
// once this option is the one that was picked.
// `OptBadge` lived here: a flat 30px disc tinted with whatever accent the
// slide happened to be using, with no hue of its own. Three option lists
// in this file were built around it while the other seven already used
// the shared row, which is why those three looked like a different app.
// All ten now draw the same badge inline, as every other chapter does.

// The takeaway leads, at heading size, directly under the coach’s reaction,
// with the working underneath it explaining where that point comes from, and
// a labelled header separates the reaction from the reasoning. The body is
// set no smaller than the slide text the reader has just finished. The
// scoped rule below gives every <strong> already written into an explanation
// a monospace face and a coloured rule in its own inline colour, so a
// computed value stands out without being cut out of the sentence that gives
// it meaning.
// THE WORKING LEADS AND THE POINT CLOSES.
//
// These were the other way round: the general statement first, then the
// numbers that make it true, under a "📐 How it follows" header, which is a
// caption announcing that an explanation is about to happen directly above
// the explanation happening. A reader who has just answered a question
// about particular numbers is handed the generalisation before the reason
// for it, which is the one order in which neither lands.
//
// The point also stops being a tinted box and becomes a banded one: the
// loudness lives in the strip across the top, where the type is short and
// uppercase and a fill is doing a label’s job, and the sentence itself goes
// back to full ink on a tint, because white serif on a block of colour does
// not read.
function ExplainPanel({ dark, children, takeaway, col }) {
  const pal = P(dark)
  const c = col || pal.sand
  return (
    <div className="mcq-explain">
      <style>{`.mcq-explain strong { font-family:'DM Mono',monospace; font-weight:800; color:color-mix(in srgb, currentColor 26%, var(--emph, #2d5a4e)); }`}</style>
      <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75,overflowWrap:"anywhere"}}>
        {children}
      </div>
      {takeaway && (
        <motion.div initial={{opacity:0,y:10}} animate={{opacity:1,y:0}}
          transition={{delay:0.3,duration:0.4,ease:"easeOut"}}
          style={{marginTop:"0.95rem",borderRadius:16,overflow:"hidden",
            border:`2px solid ${c}`,
            background:dark?`${c}1e`:`${c}10`,
            boxShadow:dark?`0 10px 30px ${c}26`:`0 8px 24px ${c}1f`}}>
          <div style={{background:FILL(c),padding:"0.62rem 1.1rem",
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
              overflowWrap:"anywhere"}}>
              {takeaway}
            </div>
          </div>
        </motion.div>
      )}
    </div>
  )
}

// The reacting coach is embedded INSIDE the feedback box that every discrete
// question renders, rather than left to the peripheral CoachOverlay avatar:
// this box is the one spot guaranteed to be on screen the instant an answer
// is picked, because the click itself is what opens it. `showBubble` puts
// the reaction in the Coach’s own speech bubble, falling back to a bare
// verdict, so there is one visible line instead of a bubble plus a duplicate
// plain-text header. `autoSpeak` is a bonus attempt at real speech, and the
// visible text never depends on it succeeding.
// `wrongNote` is the sentence a missed pick gets: the move that was not
// made, named on the card the reader is already looking at. It used to be
// handed to a full-page coach takeover instead, which answered a question
// about the thing on screen by covering the thing on screen.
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

function CoachReaction({ dark, solved, reaction, explanation, takeaway, wrongNote, col, style }) {
  const pal = P(dark)
  return (
    <motion.div initial={{opacity:0,y:-6}} animate={{opacity:1,y:0}}
      className="kaus-ansx kaus-cardx" style={{ marginTop:"1rem", padding:"1.05rem 1.2rem", borderRadius:12,
        background: solved ? (dark?"rgba(45,90,78,0.15)":"rgba(45,90,78,0.11)") : (dark?"rgba(163,45,45,0.15)":"rgba(163,45,45,0.11)"),
        border:`2px solid ${solved?"#2D5A4E":"#A32D2D"}`,
        boxShadow: solved ? "0 6px 22px rgba(45,90,78,0.18)" : "0 6px 22px rgba(163,45,45,0.15)", ...style }}>
      <div style={{ marginBottom: explanation?"0.7rem":0 }}>
        <Coach mood={solved?"correct":"wrong"} message={reaction || (solved ? "Correct" : "Not quite")} size={36} showBubble={true} autoSpeak dark={dark}/>
      </div>
      {/* On a correct pick the worked reasoning gets its own labelled panel,
          with the <strong> pills inside it. A wrong pick’s single nudge to
          pick again is not reasoning, so it stays plain prose. */}
      {!solved && wrongNote && <WrongNote dark={dark}>{wrongNote}</WrongNote>}
      {explanation && (solved
        ? <ExplainPanel dark={dark} takeaway={takeaway} col={col}>{explanation}</ExplainPanel>
        : <div style={{ fontSize:"1.2rem", color:pal.ink, lineHeight:1.75,
            marginTop: wrongNote ? "0.6rem" : 0 }}>{explanation}</div>)}
    </motion.div>
  )
}

// A CALL TO ACTION THAT KEEPS CALLING AFTER THE ACTION IS DONE IS NOISE.
// Eight of these pills sat across the chapter with their glyph pulsing on
// an infinite loop, and seven of them went on pulsing after the thing they
// asked for had already happened: "Find all three" still beating under
// three roots already found, "Drag b right" still beating under two walls
// already up. The loop is what makes a pill a prompt, so the loop is what
// stops. Once `done` is true the glyph freezes into a tick and the label
// says what happened rather than what to do; everything else about the
// pill is unchanged, so it stays the same object in the same place instead
// of being swapped for a different one.
//
// `kind` picks the motion that matches the gesture being asked for: a tap
// beats, a drag slides.
function CuePill({ dark, col, glyph="👆", kind="tap", children, done=false, doneLabel, style }) {
  return (
    <span style={{display:"inline-flex",alignItems:"center",gap:"0.45rem",
      fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
      letterSpacing:"0.08em",textTransform:"uppercase",color:TXT(col, dark),
      background:dark?`${col}22`:`${col}12`,border:`1.5px solid ${col}`,
      borderRadius:20,padding:"0.32rem 0.9rem", ...style}}>
      <motion.span aria-hidden="true"
        animate={done ? {scale:1,x:0} : kind==="drag" ? {x:[0,5,0]} : {scale:[1,1.22,1]}}
        transition={done ? {duration:0} : {duration:1.5,repeat:Infinity,ease:"easeInOut"}}
        style={{display:"inline-block"}}>{done ? "✓" : glyph}</motion.span>
      <span>{done && doneLabel ? doneLabel : children}</span>
    </span>
  )
}

// The manual trigger for moving on once a question is answered correctly,
// never a setTimeout auto-advance. The answered card above stays mounted for
// good; a click only appends the next step below it.
// ── Open the next part of this slide ─────────────────────────────────────────
// THIRTEEN OF THESE SAID "Continue →", WHICH IS THE CHAPTER'S OWN LABEL.
// Same words, same full width, same filled accent bar as the one control that
// leaves the slide, so a reader could not tell which of the two they were
// about to press, and pressing the wrong one moved the page in a way nothing
// had led them to expect. Simone: "potevo sia cliccare il tasto che era
// comparso che andare sotto e leggere altro, non hai guidato l'utente e lo
// hai fatto sentire perso".
//
// It is now the seam used elsewhere in the project: a rule across the page
// with a named capsule in the middle and a down arrow, so it reads as "the
// slide carries on below" and never as "leave this slide". The label says
// what is being opened wherever the caller knows.
// A SEAM THAT DELETES ITSELF STILL MOVES THE PAGE. data-hold stops the
// reveal anchor from scrolling, but it cannot stop layout: a control that
// unmounts takes its own 60-odd pixels out of the document above the
// reader’s eye, and everything below slides up to fill the hole. That is
// the jump Simone kept reporting at "Put it to work" and at the inline
// Next buttons, and it is why a `done` state exists rather than a call
// site writing `{phase<3 && <ContinueButton/>}`. Pressed, the row keeps
// exactly the space it had and turns into a quiet ✓ marker of the stretch
// the reader has already opened. Nothing moves at all.
// ─── THE WHOLE-SLIDE STANDARD ────────────────────────────────────────────
// A slide is ONE organised page, not an intro plus a button that throws the
// reader somewhere else for the next paragraph. Simone, on the Rational
// Root slide: "la mia visione di slide era tutta unita e organizzata bene,
// senza esagerare con troppi contenuti ma comunque una bella organizzazione
// interna che mi presentasse tutto."
//
// What that means in code:
//
// 1. PROSE IS NEVER GATED. If a stretch only has to be read, it is on the
//    page. A button whose whole job is to show the next paragraph is a
//    page break pretending to be an interaction, and it costs the reader
//    the context they were using.
//
// 2. A GATE IS ONLY EVER AROUND A QUESTION. The reader must not be able to
//    read the answer before committing, so a question gates its own
//    explanation and a game gates what it teaches. Nothing else gates.
//
// 3. NOTHING THAT IS ON THE PAGE EVER LEAVES IT. A stretch the reader has
//    worked through stays mounted. Unmounting shortens the document above
//    their eye and everything below slides up, which is read as being
//    thrown somewhere, and it also deletes the worked example they were
//    about to compare against.
//
// 4. A SEAM MARKS ITSELF DONE INSTEAD OF DISAPPEARING. See ContinueButton
//    and BigSeam: pressed, the control keeps its row and turns into a flat
//    ✓ marker. data-hold stops the reveal anchor; `done` stops the layout.
//    Both are needed, and the second is the one that was missing.
//
// 5. THE ORDER IS WHAT, WHY, HOW, THEN THE RULE. A rule that arrives before
//    the reader wants it is a formula to memorise. The three questions a
//    reader has on meeting an idea are what it is, why anyone bothers, and
//    how it is actually done; the rule is what those three build to.
//
// 6. EVERY STRETCH IS TITLED AND COLOURED. A page of undifferentiated
//    1.2rem body text at one weight in one hue has nothing to land on. A
//    stretch gets a heading, a hue of its own, and the words that carry its
//    claim in bold.
//
// 7. NOTHING APPEARS WITHOUT FOLLOWING FROM WHAT CAME BEFORE IT, AND NO
//    SLIDE EVER MAKES A CASE A PREVIOUS SLIDE HAS ALREADY MADE. Simone:
//    "lo noto come un miscuglio di diversi concetti che però sono buttati
//    lì, senza un vero filo logico che aiuti l'utente a comprendere il
//    tutto ... si sta perdendo l'unicità e l'armonia delle slide che
//    esponevano i concetti in modo chiaro e logico, che ogni passaggio
//    aveva un senso".
//
//    Three concrete obligations, in the order they are usually broken:
//
//    (a) A SLIDE SAYS WHY IT IS THE NEXT SLIDE. The last thing before the
//        way out names what the next slide does and what in THIS slide
//        makes it the next thing. Limits does this on every slide and
//        reads as one argument; Function had nine slides and not one
//        sentence joining any two of them, and read as nine topics that
//        happen to share a chapter.
//
//    (b) A CASE IS MADE ONCE. Complex proved "nothing on the real line
//        squares to −1" on slide 0 and then proved it again on slide 1
//        with a drag, and then asked the reader what to do about it after
//        slide 0 had already told them. A question whose answer the reader
//        has already been handed is not a question. Where two slides make
//        the same case, the hands go on the slide that makes it first, and
//        the second slide starts from the conclusion.
//
//    (c) A STRETCH OPENS FROM THE ONE ABOVE IT, NOT FROM ITS OWN TITLE.
//        "Pick any complex number c and ask one question" lands cold.
//        "You have just multiplied a number by itself over and over; add
//        one thing to that rule" lands on something the reader is holding.
//        Well-designed cards in an order nobody can reconstruct are still
//        a pile.

// BIG SEAM. The full-width sibling of ContinueButton, for the places a
// chapter wants a heavier press than the capsule. Same contract and the
// same reason for it: a seam that unmounts takes its own height out of the
// document above the reader, so `done` keeps the row and turns it into a
// flat ✓ marker instead. data-hold so the reveal anchor also stands down.
function BigSeam({ dark, onClick, label, color, done }) {
  const pal = P(dark)
  return <Seam dark={dark} accent={color || pal.warm} done={done} onClick={onClick}
    label={String(label).replace(/\s*→\s*$/, "")}/>
}

// Both of this chapter’s seams are the shared Seam now. They kept their own
// names because twenty-eight call sites use them, and their own shapes
// because the chapter had a capsule and a full-width press for two different
// weights of join. Neither shape survived contact with a reader: see the
// note on Seam in slideKit.
// `step`/`of` are forwarded because a slide that opens in several stages
// should say which stage is coming: the seam prints "next up · 2 of 4", and
// its done state leaves a numbered milestone behind.
function ContinueButton({ dark, onClick, label="Keep going", color, done, step, of }) {
  const pal = P(dark)
  return <Seam dark={dark} accent={color || pal.warm} done={done} onClick={onClick}
    step={step} of={of} label={String(label).replace(/\s*→\s*$/, "")}/>
}

// Per-slide narration that never blocks. The coach has one short line about
// the slide’s topic and does not speak on mount: the intro waits for the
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
  // display:none but the component stays mounted, so the guide would hold
  // the voice channel and fight the next slide’s intro for it. Close it.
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
function FancyRange({ value, min, max, step=1, onChange, color, dark, ariaLabel, valueText }) {
  const trackRef = useRef(null)
  const [dragging, setDragging] = useState(false)
  const pct = ((value-min)/(max-min))*100
  function valAt(clientX) {
    const rect = trackRef.current.getBoundingClientRect()
    const t = Math.min(1, Math.max(0, (clientX - rect.left - 15) / Math.max(1, rect.width - 30)))
    const raw = min + t*(max-min)
    return Math.round(raw/step)*step
  }
  function fire(v) { onChange({ target:{ value:v } }) }
  return (
    <div ref={trackRef}
      {...sliderKeys({value, min, max, step: step, onChange: fire, disabled: undefined})}
      {...sliderAria({value, min, max, label: ariaLabel, valueText, disabled: undefined})}
      onPointerDown={e=>{ e.currentTarget.setPointerCapture(e.pointerId); setDragging(true); fire(valAt(e.clientX)) }}
      onPointerMove={e=>{ if(dragging) fire(valAt(e.clientX)) }}
      onPointerUp={()=>setDragging(false)}
      style={{position:"relative",flex:1,height:38,display:"flex",alignItems:"center",
        touchAction:"none",cursor:dragging?"grabbing":"pointer"}}>
      <div style={{position:"absolute",left:0,right:0,top:"50%",transform:"translateY(-50%)",
        height:8,borderRadius:999,background:dark?"#2a2620":"#e8e2d6",overflow:"hidden",pointerEvents:"none"}}>
        <div style={{height:"100%",width:`calc(${pct}% + ${(15 - pct*30/100).toFixed(2)}px)`,background:color,borderRadius:999,transition:dragging?"none":"width 0.08s linear"}}/>
      </div>
      <motion.div animate={{left:`calc(${pct}% + ${(15 - pct*30/100).toFixed(2)}px)`}} transition={dragging?{duration:0}:{type:"spring",stiffness:420,damping:30}}
        style={{position:"absolute",top:"50%",width:30,height:30,borderRadius:"50%",boxSizing:"border-box",
          background:color,border:"3px solid #fff",boxShadow:`0 3px 12px rgba(0,0,0,0.38)`,
          transform:"translate(-50%,-50%)",pointerEvents:"none"}}/>
    </div>
  )
}

function NumInput({value, onChange, onEnter, placeholder, width="4rem", style={}, label}) {
  return (
    <input
      type="number"
      value={value}
      onChange={e=>onChange(e.target.value)}
      onKeyDown={e=>{ if(e.key==="Enter" && onEnter) onEnter() }}
      placeholder={placeholder}
      // Both call sites use this for a coefficient the reader fills in, and
      // one of them has "?" for a placeholder, which is no name at all.
      aria-label={label || "A number"}
      style={{width, padding:"0.4rem 0.5rem", borderRadius:9, fontSize:"1.3rem",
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


// Some slides ask their questions inline rather than through a question
// card: a list of options with their own click handler. Those call this
// instead, with a key of their own choosing, so several questions on one
// slide stay apart.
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

// Four hues that identify the option slots in a challenge, so A, B, C and D
// are told apart by colour and not only by a letter. They are deliberately
// NOT the palette’s sage or the wrong-answer red: those two mean correct and
// incorrect everywhere in this app, and an option must not look like it is
// already giving the answer away before it is picked.
const OPT_HUES=(dark)=>dark
  ? ["#d4703a","#5b8fb9","#b89848","#8f6bb0"]

  : ["#c8602a","#3f7296","#a8893e","#75579b"]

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
  const col=accent||pal.sand
  return<div className="ex-steps" style={{display:"flex",flexDirection:"column",gap:"0.15rem",marginTop:"0.2rem","--emph":col}}>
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
    {caption&&<div style={{padding:"0.7rem 1rem",fontSize:"1.3rem",color:pal.ink2,lineHeight:1.6,
      background:dark?"rgba(0,0,0,0.18)":"rgba(255,255,255,0.55)"}}>{caption}</div>}
  </motion.div>
}

// A WARNING TRIANGLE ON A NOTE THAT IS NOT A WARNING. Every one of the ten
// asides in this chapter extends the point just made ("why this is the
// point", "notice what you did not do", "what you have now"), and every one
// of them was stamped with ⚠️, which says danger before a word is read and
// says it ten times. The note is marked the way the reference chapter marks
// it: a bar of the accent down its left edge and the label in that accent,
// so it reads as an aside in the colour of the thing it is about.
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

export function ExNote({dark,children,accent,label="One more thing"}){
  const pal=P(dark)
  const col=accent||pal.warm
  return<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.22}}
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
}

// ── THE CHALLENGE ARENA ───────────────────────────────
// Every discrete question in this module is a bespoke inline block, with no
// single shared MCQ across the Learn slides, so the arena is two shared
// pieces a block wraps itself in rather than one component: `Arena` is the
// bordered, tinted panel with the corner glow, and `QPrompt` marks a prompt
// as wanting the question-card treatment. The options themselves are a
// `repeat(auto-fit,minmax(min(255px, 100%), 1fr))` grid with one hue per
// letter, dealt in 70ms apart.
//
// A RULE READING "PICK ONE OF 3" IS NOT INFORMATION. It stood between the
// ask and the answers on seven questions, counting options that are visible
// and countable, and after an answer it turned into "Solved" or "Try
// another", which the tick, the cross and the coach underneath already say
// twice over. The reference chapter names it as furniture and has none, so
// neither does this one: nothing stands between a question and its
// answers.
function Arena({ dark, col, children, style }) {
  return (
    <div className="kaus-challenge" style={{position:"relative",overflow:"hidden",borderRadius:20,
      border:`2px solid ${col}4d`,padding:"1.25rem clamp(0.8rem, 3.6vw, 1.35rem) 1.35rem",
      background:dark?`linear-gradient(150deg, ${col}16, rgba(0,0,0,0.18) 62%)`
        :`linear-gradient(150deg, ${col}0f, rgba(255,255,255,0.7) 62%)`,
      boxShadow:dark?`0 10px 34px ${col}22`:`0 10px 30px ${col}1a`, ...style}}>
      <div aria-hidden="true" style={{position:"absolute",top:-70,right:-60,width:200,height:200,
        borderRadius:"50%",background:col,opacity:dark?0.14:0.09,filter:"blur(60px)",pointerEvents:"none"}}/>
      <div style={{position:"relative"}}>{children}</div>
    </div>
  )
}

// QPrompt is a MARKER, not a renderer. A call site writes
// `question={<QPrompt …>…</QPrompt>}` and ChallengeIntro tests
// `question.type === QPrompt` to know the prompt wants the card treatment:
// it then takes `children` and `given` off the element and lays them out
// itself, so this body is never mounted. It stays a real component rather
// than a bare symbol so the call sites keep reading as JSX, and it renders
// the same ask it marks if one is ever mounted directly.
function QPrompt({ given, dark, col, children }) {
  return <AskBlock node={children} given={given} col={col} dark={dark}/>
}

// The option grid every bespoke block shares, plus the per-option styling. A
// wrong pick shakes and the untouched options drop to 55% opacity, which is
// the "the others step back, look at this one" cue.
const OPT_GRID = { display:"grid", gap:"0.65rem",
  gridTemplateColumns:"repeat(auto-fit,minmax(min(255px, 100%), 1fr))" }

// Option order. Nineteen of the twenty-two chapters route their questions
// through a shared MCQ that deals the options in a random order and maps the
// answer through it. This module writes its option rows out by hand, one list
// per slide, so each list has to be dealt explicitly or the answer sits in the
// same position for every reader and every retry, which is a cue the author
// never meant to give.
//
// The deal moves the position on screen and nothing else: `o` stays the index
// in the source array, so every `sel`, `solvedQ` and takeaway test goes on
// comparing source indices and no slide’s state logic changes, while `p` is
// where the row landed and is what drives the A/B/C/D badge and the hue.
function useDeal(n) {
  return useState(() => {
    const idx = Array.from({length:n}, (_,i)=>i)
    for (let i=n-1; i>0; i--) { const j=Math.floor(Math.random()*(i+1)); [idx[i],idx[j]]=[idx[j],idx[i]] }
    return idx
  })[0]
}

function optStyle({ dark, i, isCorrectPick, isWrongPick, dimmed, locked }) {
  const pal = P(dark)
  const hue = OPT_HUES(dark)[i % 4]
  const hueT = OPT_HUES_T(dark)[i % 4]
  let bg = dark?"rgba(255,255,255,0.03)":"#fff", brd = `${hue}55`, txt = pal.ink, fw = 600, sh = "none"
  if (isCorrectPick) { bg = dark?"rgba(45,90,78,0.24)":"rgba(45,90,78,0.1)"; brd = pal.sage; txt = pal.sage; fw = 800; sh = "0 6px 20px rgba(45,90,78,0.28)" }
  if (isWrongPick) { bg = dark?"rgba(163,45,45,0.22)":"rgba(163,45,45,0.11)"; brd = "#A32D2D"; txt = "#A32D2D"; sh = "0 6px 20px rgba(163,45,45,0.22)" }
  return { hue, hueT, style:{ padding:"0.95rem 1.05rem", borderRadius:16, border:`2px solid ${brd}`,
    textAlign:"left", fontFamily:"'Fraunces',serif", fontSize:"1.3rem", lineHeight:1.4,
    background:bg, color:TXT(txt, dark), fontWeight:fw, display:"flex", alignItems:"center",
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
            style={{display:"inline-block",fontSize:"1.12rem"}}>💡</motion.span>
          Give me a hint
        </motion.button>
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
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",color:"#fff",
                fontWeight:800,textTransform:"uppercase",letterSpacing:"0.11em"}}>Hint</span>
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

// ── Axes ─────────────────────────────────────────────────────────────────────
// A curve floating on two grey hairlines is a picture of a parabola; the
// same curve on a numbered frame is a parabola that can be read, for where
// it cuts, how deep the vertex sits and what a shift of 3 means in units.
//
// The frame must not compete with the curve, so, deliberately:
//   - the axis lines are recessive ink, never an accent colour
//   - the numbers wear a text token, not the curve’s colour, so the eye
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
// `part`: an SVG has no z-index, so a figure that draws its axes first and
// its curves second ends with the curve painted across the numbers.
// Splitting the component lets a caller lay the rules and ticks down early,
// where they belong, and come back for the numbers once the drawing is
// finished. `bg` is the panel colour the numbers are outlined in, so a line
// that crosses one passes behind it instead of through it.
// 12.2 rather than 11.5. The number is in VIEWBOX units and these plots are
// drawn in a box a little wider than the card they land in, so 11.5 arrived
// on the page at 11.2px, just under the floor this project holds figure type
// to. Measured across the chapters, the scale sits near 0.97, so 12.2 lands
// at about 11.8.
function Axes({ ox, oy, W, H, sx, sy, dark, xLabel = "x", yLabel = "y", minPx = 26, fontSize = 12.2, part = "all", bg }) {
  // THE SAME NUMBER IS A DIFFERENT SIZE ON EVERY SCREEN. fontSize here is
  // in VIEWBOX units and these plots are width:100%, so one value cannot be
  // right twice: measured, 12.2 units arrived at 11.8px on a 430px phone and
  // at 9.9px on a 360px one, well under the floor this project holds figure
  // type to. The group measures itself once it is on the page, and the size
  // is computed back from that so a tick number is about 12px wherever it is
  // read. The ratio is bbox-over-rect, which is the scale whatever the font
  // is currently set to, so there is no feedback loop.
  const axRef = useRef(null)
  const [axK, setAxK] = useState(1)
  useEffect(() => {
    const el = axRef.current
    if (!el) return
    const read = () => {
      try {
        const b = el.getBBox(), r = el.getBoundingClientRect()
        if (b.width > 1 && r.width > 1) {
          const k = b.width / r.width
          setAxK(p => (Math.abs(p - k) > 0.02 ? k : p))
        }
      } catch {}
    }
    read()
    if (typeof ResizeObserver === "undefined") return
    const svg = el.ownerSVGElement
    if (!svg) return
    const ro = new ResizeObserver(read)
    ro.observe(svg)
    return () => ro.disconnect()
  }, [])
  const axFS = Math.max(fontSize, Math.min(fontSize * 2.2, 12 * axK))
  const line = dark ? "#5f574c" : "#b5aca1"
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
  // there is none: the y labels are right-aligned, so an origin 10px from
  // the left clips their leading digit, and an x axis close to the floor
  // pushes its labels out of the viewBox. Rather than dropping the numbers
  // or faking the origin, which would print lies, they move to the roomy
  // side of the axis.
  const leftOk  = ox > 24
  const belowOk = oy < H - (fontSize + 8)
  return (
    <g ref={axRef} aria-hidden="true" fontFamily="'DM Mono',monospace" fontSize={axFS}>
      {rules && showX && <line x1={0} y1={oy} x2={W} y2={oy} stroke={line} strokeWidth={1.1} opacity={0.75}/>}
      {rules && showY && <line x1={ox} y1={0} x2={ox} y2={H} stroke={line} strokeWidth={1.1} opacity={0.75}/>}
      {rules && showX && xs.map(v => (
        <line key={`xt${v}`} x1={ox + v * sx} y1={oy - 3.5} x2={ox + v * sx} y2={oy + 3.5} stroke={line} strokeWidth={1.1}/>
      ))}
      {rules && showY && ys.map(v => (
        <line key={`yt${v}`} x1={ox - 3.5} y1={oy - v * sy} x2={ox + 3.5} y2={oy - v * sy} stroke={line} strokeWidth={1.1}/>
      ))}
      {nums && showX && xs.map(v => (
        <text {...halo} key={`x${v}`} x={ox + v * sx} y={belowOk ? oy + fontSize + 4 : oy - 6} textAnchor="middle" fill={lab} opacity={0.9}>{fmt(v)}</text>
      ))}
      {nums && showY && ys.map(v => (
        <text {...halo} key={`y${v}`} x={leftOk ? ox - 6 : ox + 6} y={oy - v * sy + fontSize * 0.36}
          textAnchor={leftOk ? "end" : "start"} fill={lab} opacity={0.9}>{fmt(v)}</text>
      ))}
      {nums && showX && showY && leftOk && belowOk && (
        <text {...halo} x={ox - 6} y={oy + fontSize + 4} textAnchor="end" fill={lab} opacity={0.75}>0</text>
      )}
      {/* The axis letter sits above the axis at its right end, which is
          also where the LAST number goes whenever there is no room for
          the numbers below the axis: on Logarithms#9 the "10" and the
          "t" printed as one word. When the numbers come up, the letter
          goes up a line further. */}
      {nums && showX && <text {...halo} x={W - 3} y={belowOk ? oy - 6 : oy - fontSize - 11} textAnchor="end" fill={lab} opacity={0.75} fontStyle="italic">{xLabel}</text>}
      {nums && showY && <text {...halo} x={ox + 6} y={fontSize + 1} textAnchor="start" fill={lab} opacity={0.75} fontStyle="italic">{yLabel}</text>}
    </g>
  )
}

// A minus typed on a keyboard is not the minus this module sets its
// mathematics in, and an SVG label is the one place `<strong>` styling
// cannot fix it afterwards.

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
// SVG TEXT IS NOT MEASURED IN PIXELS, IT IS MEASURED IN VIEWBOX UNITS, and
// every one of these plots is drawn at `width:100%`, so the same 11.5 unit
// axis number came out at 11.6px on one slide and 9.5px on another, under
// the 12px floor on four of the five, on a 360px screen. The size is
// therefore chosen per figure, from the width that figure actually gets at
// 360: rendered px = unit size x (box width / viewBox width), so a plot
// rendering at 0.82 needs 14.8 units to clear 12px while one rendering at
// 1.01 needs 12.2 and would look absurd at 14.8.
const AXFS_ROOTPLOT = 14.8   // renders at 0.823 on the narrowest card -> 12.2px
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
  // #A32D2D is the module’s "tested and missed" red, but on this plot’s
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

  // This frame is a record of what the reader has tried, and the record is
  // the lesson: misses sit off the axis at the height p actually reached,
  // hits sit ON the axis. A reader who is told only "a graph of p" has the
  // picture and none of the argument, so the label counts the marks and
  // says which is which. It never names a root that has not been found,
  // because the frame does not draw one either.
  const said = (() => {
    const n = v => say(v, 2)
    const bits = []
    bits.push(showCurve
      ? `The curve of p drawn across a numbered frame, from x equals ${n(xMin)} to ${n(xMax)}.`
      : `A numbered frame from x equals ${n(xMin)} to ${n(xMax)}, with the curve of p not drawn.`)
    if (lit.length) bits.push(`${lit.length===1?"One root has":`${lit.length} roots have`} been found and ${lit.length===1?"is":"are"} lit on the axis, at x equals ${lit.map(n).join(" and ")}.`)
    if (probes.length) bits.push(`${probes.length===1?"One value was":`${probes.length} values were`} tested and missed, marked off the axis at the height p actually reached: x equals ${probes.map(v=>`${n(v)}, where p is ${n(poly(v))}`).join("; ")}.`)
    if (!lit.length && !probes.length) bits.push("Nothing has been marked on it yet.")
    if (stem !== null && !sRoot) bits.push(`A vertical line runs from the axis at x equals ${n(stem)} up to the curve, labelled ${stemLabel||`p of ${n(stem)} equals ${n(sv)}`}.`)
    return bits.join(" ")
  })()

  return (
    <svg role="img" aria-label={said}
      viewBox={`0 0 ${W} ${H}`} width="100%"
      style={{display:"block",borderRadius:12,background:dark?"#0e0c08":"#f5f0e8"}}>
      <Axes ox={ox} oy={oy} W={W} H={H} sx={sx} sy={sy} dark={dark} yLabel="p" fontSize={AXFS_ROOTPLOT} minPx={30} part="lines"/>
      {segs.map((s,i)=>(
        <motion.polyline key={`c${i}`}
          initial={{opacity:0,pathLength:0}} animate={{opacity:1,pathLength:1}}
          transition={{duration:0.85,ease:"easeOut",delay:i*0.06}}
          points={s.join(' ')} fill="none" stroke={accent||pal.warm}
          strokeWidth={2.4} strokeLinecap="round"/>
      ))}
      {/* A root’s stem has zero length, so there is nothing to draw and
          nothing to label: the lit crossing below IS the statement, and a
          "p(a) = 0" floating over the axis would only fight the tick numbers
          for the space. Every other stem keeps its label clear of the curve
          with a plate in the panel colour, at a fixed distance from the axis
          rather than at mid-stem, because mid-stem on a clamped value lands
          exactly on a row of y labels. */}
      {stem!==null&&!sRoot&&(()=>{
        // The chip is sized from the label it holds, so its width tracks
        // the type size: DM Mono advances about 0.6em per character.
        const tw = (stemLabel?stemLabel.length:0)*AXFS_ROOTPLOT*0.6 + 11
        // BELOW THE AXIS IS WHERE THE TICK NUMBERS LIVE. At oy+30 the label
        // for a negative remainder landed on the row of x numbers: measured,
        // "p(−3) = −40" overlapped −5, −1, −2 and 0 at once, and the plate
        // behind it at 0.88 let them show through as a smear. It clears the
        // tick row now, and the plate is opaque.
        const ty = sv>0 ? oy-26 : oy+52
        const tx = X(stem) + (sRight?-8:8)
        return (
          <g key={`stem${stem}`}>
            <motion.line initial={{opacity:0}} animate={{opacity:0.85}}
              x1={X(stem)} y1={oy} x2={X(stem)} y2={Y(sv)}
              stroke={miss} strokeWidth={2.2}
              strokeDasharray={over(sv)?"4,3":undefined}/>
            {stemLabel&&<>
              <rect x={sRight?tx-tw:tx} y={ty-AXFS_ROOTPLOT*0.92} width={tw} height={AXFS_ROOTPLOT*1.28} rx={5}
                fill={dark?"#0e0c08":"#f5f0e8"}/>
              <text x={tx} y={ty} textAnchor={sRight?"end":"start"}
                fontFamily="'DM Mono',monospace" fontSize={AXFS_ROOTPLOT} fontWeight="bold"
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
      {/* The numbers go on last: an SVG has no z-index, so drawn
          where the axes are they end up under the curve. */}
      <Axes ox={ox} oy={oy} W={W} H={H} sx={sx} sy={sy} dark={dark} yLabel="p" fontSize={AXFS_ROOTPLOT} minPx={30} part="labels"/>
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

// Every interactive element states, in one short line each: what it lets you
// change, what to watch while you change it, and what it proves. A playground
// that cannot answer the third one is a toy. Three chips, the third carrying
// the weight.

// ── S0: what a polynomial is ─────────────────────────────────────────────────
// THE CHAPTER USED TO OPEN ON sin(x). Its first screen asked how far x stays
// close to sine, under an eyebrow reading "Taylor Series", before the word
// polynomial had been used once. Simone: "non mi puoi parlare per prima cosa
// del seno di x, altrimenti andavo direttamente al modulo della trigonometria
// ... ci sta che tu voglia parlare della chicca delle serie di Taylor, però è
// sbagliatissimo metterlo nella prima slide."
//
// He is right twice over: the Taylor slide is the best thing in the chapter
// AND it is unreadable first, because it is an answer to a question about
// polynomials that nobody has asked yet. It now sits near the end, where it
// lands. This is the opening: what the thing is, what the one rule is, what
// the degree buys you, and a question that pays for the next slide.
// Each shape carries the window that shows it off: a fixed frame would clamp
// the quartic into a flat-topped box and the reader would be looking at the
// clipping, not the curve.
// THE DEGREES HAVE NAMES AND THE CHAPTER USED THEM WITHOUT ATTACHING THEM.
// “A cubic you cannot solve becomes a quadratic you can” turns up three
// slides later, and nothing on the slide that TEACHES degree ever says
// which number each word is. The name rides along with the shape.
const DEG_SHAPES = [
  { n:1, f:"x + 1",         name:"linear",    turns:0, roots:1, x0:-3,   x1:3,   y0:-4, y1:4,
    y:x=>x+1 },
  { n:2, f:"x² − 2",        name:"quadratic", turns:1, roots:2, x0:-3,   x1:3,   y0:-3, y1:7,
    y:x=>x*x-2 },
  { n:3, f:"x³ − 3x",       name:"cubic",     turns:2, roots:3, x0:-2.3, x1:2.3, y0:-4, y1:4,
    y:x=>x*x*x-3*x },
  { n:4, f:"x⁴ − 4x² + 1",  name:"quartic",   turns:3, roots:4, x0:-2.4, x1:2.4, y0:-4, y1:6,
    y:x=>x**4-4*x*x+1 },
]

function PolySlide0({next, dark}) {
  const pal = P(dark)
  const [deg, setDeg] = useState(1)
  // WHAT OPENS THE REST OF THE SLIDE IS PLAYING WITH THIS, NOT REACHING x⁴.
  //
  // Both the conclusion under the graph and the question after it used to
  // hang off `deg >= 4`, which produced three separate faults in one.
  // Pressing x¹, x² or x³ appeared to do nothing at all, so the reader
  // had no reason to think the control led anywhere. Pressing x⁴ then
  // dumped a paragraph and a whole question onto the page at once and
  // dragged the page down after it. And going back to x² to look at the
  // shape again TOOK ALL OF IT AWAY, which is the one thing nothing in
  // this app is allowed to do. Simone: "la questione non era che dovevi
  // far comparire la scritta sotto appena cliccava x4, ma quando giocava
  // un pò con il playground, e poi non è che se cambia x allora scompare
  // tutto."
  //
  // So: the degrees the reader has actually looked at are counted, three
  // of them is playing with it, and `explored` is a latch. Once it is
  // true nothing closes it again, and the reader can run up and down the
  // four shapes as often as they like with everything still on the page.
  // The degrees looked at are a tally, not something the page draws, so
  // they live in a ref: as state they would re-render the whole slide on
  // every press for nothing.
  const triedDegrees = useRef(new Set([1]))
  const [explored, setExplored] = useState(false)
  function pickDeg(n){
    setDeg(n)
    triedDegrees.current.add(n)
    if (triedDegrees.current.size >= 3) setExplored(true)
    playSound("tick")
  }
  const [ans, setAns] = useState(null)
  const deal = useDeal(4)
  const shape = DEG_SHAPES[deg-1]
  const solved = ans === 0

  useEffect(()=>{
    if(deg < 4) return piPresence("exploring", 7000)
    return piPresence("reading", 5000)
  },[deg])

  const GW = 300, GH = 190, GP = 14
  const gx = x => GP + (x - shape.x0) / (shape.x1 - shape.x0) * (GW - 2*GP)
  const gy = y => (GH - GP) - (Math.max(shape.y0, Math.min(shape.y1, y)) - shape.y0)
    / (shape.y1 - shape.y0) * (GH - 2*GP)
  const curve = Array.from({length:81}, (_,i)=>{
    const x = shape.x0 + i * (shape.x1 - shape.x0) / 80
    return `${gx(x).toFixed(1)},${gy(shape.y(x)).toFixed(1)}`
  }).join(" ")

  return <>
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:"Four words and you have the definition. Everything after it is a consequence." },
    ]}/>

    <motion.div initial={{opacity:0,y:-10}} animate={{opacity:1,y:0}} transition={{duration:0.4}}>
      <SlideEyebrow dark={dark} color={pal.warm}>Polynomials</SlideEyebrow>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.75rem,7.2vw,2.3rem)",fontWeight:800,
        letterSpacing:"-0.02em",color:pal.ink,lineHeight:1.18,marginBottom:"0.7rem"}}>
        Powers of x,<br/><span style={{color:TXT(pal.warmT, dark)}}>added up.</span>
      </div>
      <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75,marginBottom:"1rem"}}>
        That is all of it. No roots of x, no x on the bottom of a fraction, no sin or log.
        Multiply x by itself as often as you like, scale each piece by a number, and add.
      </div>
      {/* WHY THIS FAMILY AND NOT ANOTHER, AND IT GOES HERE. This paragraph
          sat inside the degree card, under the heading "So what does the
          degree actually buy?", which it does not answer: it answers why
          anybody should care about the family at all. A heading and the
          words under it have to be about the same thing. Not one word
          changed, it is the same sentence one box earlier, where it is the
          first thing a reader meets after the definition. */}
      <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75,marginBottom:"1rem"}}>
        Plain as they are, these are the curves everything else gets copied into: adding and
        multiplying is all a machine can really do, so when a computer needs a sine or a
        logarithm, what it actually evaluates is a polynomial.
      </div>
    </motion.div>

    {/* THE DEGREE, DRIVEN, AND IT GOES FIRST.
        This stood at the foot of the slide, after two hundred and twenty
        words of vocabulary: coefficients, powers, degree, leading
        coefficient, constant term, the one rule, three traps. Measured
        against the other chapters that was one of the longest silences in
        the project, and it was a glossary, which is the purest form of
        being explained at. The reader turns the degree up here and watches
        the bends arrive one at a time, and the names that follow are then
        names for parts of something they have already bent. The fact is
        also what the next four slides lean on, and it is cheaper to see
        than to be told. */}
    <div style={{borderRadius:16,padding:"1rem 1.05rem",marginBottom:"1rem",
      border:`2.5px solid ${pal.sage}`,background:dark?`${pal.sage}14`:`${pal.sage}09`}}>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.4rem,5.4vw,1.75rem)",
        fontWeight:800,color:pal.ink,lineHeight:1.35,marginBottom:"0.6rem"}}>
        So what does the degree actually buy?
      </div>
      <svg role="img" viewBox={`0 0 ${GW} ${GH}`} width="100%"
        aria-label={`The graph of ${shape.f}, a curve with ${shape.turns} turning point${shape.turns===1?"":"s"}.`}
        style={{display:"block",borderRadius:12,marginBottom:"0.6rem",
          background:dark?"#0e0c08":"#f3efe6"}}>
        {[-2,-1,1,2].map(v=>(
          v>shape.x0 && v<shape.x1 ? <line key={`v${v}`} x1={gx(v)} y1={GP} x2={gx(v)} y2={GH-GP}
            stroke={dark?"#241f18":"#e6ded0"} strokeWidth={1}/> : null
        ))}
        {[-2,2,4].map(v=>(
          v>shape.y0 && v<shape.y1 ? <line key={`h${v}`} x1={GP} y1={gy(v)} x2={GW-GP} y2={gy(v)}
            stroke={dark?"#241f18":"#e6ded0"} strokeWidth={1}/> : null
        ))}
        <line x1={GP} y1={gy(0)} x2={GW-GP} y2={gy(0)}
          stroke={dark?"#4a4036":"#c9bfae"} strokeWidth={1.6}/>
        <line x1={gx(0)} y1={GP} x2={gx(0)} y2={GH-GP}
          stroke={dark?"#4a4036":"#c9bfae"} strokeWidth={1.6}/>
        <motion.polyline key={deg} initial={{pathLength:0}} animate={{pathLength:1}}
          transition={{duration:0.6,ease:"easeOut"}}
          points={curve} fill="none" stroke={pal.sage}
          strokeWidth={3.4} strokeLinecap="round" strokeLinejoin="round"/>
      </svg>

      {/* THE PAGE NEVER MOVES ON THESE. They used to carry `data-hold`
          only once the playground had been explored, which left the one
          press that opens the rest of the slide free to scroll the page.
          Simone, twice: "mi fa fare anche uno scroll verso il basso che
          non volevo", and then "vi è ancora quel piccolo scroll down di
          cui ti avevo parlato prima, il che non ci serve e può solo che
          risultare fastidioso". He is comparing shapes while he presses
          these, and nothing arrives off screen: the sentence opens
          directly under the chips, inside the same card. So the attribute
          is unconditional and the reveal anchor stands down for every
          press, first one included. */}
      <div style={{display:"flex",gap:"0.4rem",justifyContent:"center",flexWrap:"wrap",
        marginBottom:"0.7rem"}}>
        {DEG_SHAPES.map(d=>(
          <motion.button key={d.n} data-hold=""
            whileHover={{y:-2}} whileTap={{scale:0.96}}
            onClick={()=>pickDeg(d.n)}
            aria-pressed={deg===d.n}
            style={{padding:"0.5rem 0.95rem",borderRadius:999,cursor:"pointer",
              border:`2px solid ${deg===d.n?pal.sage:pal.bdr}`,
              background:deg===d.n?(dark?`${pal.sage}28`:`${pal.sage}16`):"transparent",
              color:TXT(deg===d.n?pal.sageT:pal.ink2, dark),
              fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800}}>
            x<sup>{d.n}</sup></motion.button>
        ))}
      </div>

      <motion.div key={deg} initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}>
        <div style={{textAlign:"center",fontFamily:"'Fraunces',serif",
          fontSize:"clamp(1.45rem,5.8vw,1.8rem)",fontWeight:800,
          color:TXT(pal.sageT, dark),lineHeight:1.25,marginBottom:"0.3rem"}}>
          {shape.f}
        </div>
        <div style={{textAlign:"center",fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",
          fontWeight:800,letterSpacing:"0.1em",textTransform:"uppercase",
          color:pal.ink2,marginBottom:"0.45rem"}}>
          degree {shape.n} · called {shape.name}
        </div>
        <div style={{display:"flex",gap:"0.5rem",justifyContent:"center",flexWrap:"wrap"}}>
          {/* "1 crossings" and "1 bends". The chips print a count and a
              noun and nobody had made the noun agree with it, which is the
              kind of thing a reader notices without being able to say what
              is wrong with the page. */}
          {[["bend", shape.turns],["crossing", shape.roots]].map(([lab,n])=>(
            <span key={lab} style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
              fontWeight:800,padding:"0.2rem 0.65rem",borderRadius:999,
              color:TXT(pal.sageT, dark),border:`1.5px solid ${pal.sage}`,
              background:dark?`${pal.sage}1a`:`${pal.sage}0d`}}>{n} {lab}{n===1?"":"s"}</span>
          ))}
        </div>
      </motion.div>

      {explored && (
        <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}
          style={{marginTop:"0.8rem",fontSize:"1.3rem",color:pal.ink,lineHeight:1.75}}>
          One more power, one more bend, one more place it can cross. A degree of{" "}
          <b style={{color:TXT(pal.sageT, dark)}}>n</b> buys you at most{" "}
          <b style={{color:TXT(pal.sageT, dark)}}>n − 1 bends</b> and at most{" "}
          <b style={{color:TXT(pal.sageT, dark)}}>n crossings</b>. It is a budget, and you are
          about to spend all of it.
        </motion.div>
      )}
    </div>

    {/* THE ANATOMY, NAMED ON ONE EXAMPLE. Every word the chapter will use
        later is pinned to a part of a polynomial the reader can point at. */}
    <div style={{borderRadius:16,padding:"1.1rem 1.05rem",marginBottom:"1rem",
      border:`2.5px solid ${pal.warm}`,background:dark?`${pal.warm}14`:`${pal.warm}09`}}>
      <div style={{textAlign:"center",fontFamily:"'Fraunces',serif",
        fontSize:"clamp(1.9rem,7.6vw,2.6rem)",fontWeight:800,color:pal.ink,
        lineHeight:1.25,marginBottom:"0.8rem",overflowWrap:"anywhere"}}>
        <span style={{color:TXT(pal.sageT, dark)}}>3</span>x
        <sup style={{color:TXT(pal.sandT, dark),fontSize:"0.62em"}}>4</sup>{" "}
        − <span style={{color:TXT(pal.sageT, dark)}}>2</span>x
        <sup style={{color:TXT(pal.sandT, dark),fontSize:"0.62em"}}>2</sup>{" "}
        + <span style={{color:TXT(pal.sageT, dark)}}>7</span>
      </div>
      {/* THE GLOSSARY THAT USED TO SIT HERE IS GONE. Three cards naming
          coefficients, powers and degree, then three traps, then the rule,
          all of it before the reader had touched anything. Simone: "non si
          puo fare che non ho ancora toccato il playground grafico e gia
          sotto ho tantissime scritte che dovrei leggere, che poi la
          maggior parte di queste cose, cioe tutto tranne il leading
          coefficient e il constant term li puoi proprio levare, che manco
          servono al momento". Degree is already driven at the top of this
          slide, the rule is already in the opening paragraph, and the two
          names that the later slides actually lean on are below. */}
      {/* TWO OF THE COEFFICIENTS HAVE NAMES, AND THE CHAPTER USES THEM
          WITHOUT EVER HAVING TAUGHT THEM. “Leading coefficient” turns up
          on the end-behaviour slide and “constant term” carries the whole
          Rational Root Theorem, and until now a reader met both as words
          they were expected to already own. Simone, reading that slide:
          “io ancora non so minimamente cosa sono p e q, quando le trovo in
          un polinomio normale, come le trovo, a cosa corrispondono, non
          capisco proprio niente senza sapere questo.”
          They are named here, on the example already on the page, where
          the reader can put a finger on each one. */}
      <div>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
          letterSpacing:"0.1em",textTransform:"uppercase",color:TXT(pal.warmT, dark),
          marginBottom:"0.5rem"}}>two coefficients have names of their own</div>
        <div style={{display:"grid",gap:"0.5rem",
          gridTemplateColumns:"repeat(auto-fit,minmax(min(190px, 100%), 1fr))"}}>
          {[[pal.sage, pal.sageT, "leading coefficient", "3",
             <>the number riding the biggest power. Put the polynomial in descending order first and it is the one at the front.</>],
            [pal.sand, pal.sandT, "constant term", "7",
             <>the piece with no x on it at all. It is what the whole thing comes to when x = 0.</>]
          ].map(([c,ct,name,val,body])=>(
            <div key={name} style={{minWidth:0,borderRadius:12,padding:"0.7rem 0.8rem",
              border:`2px solid ${c}`,background:dark?"rgba(0,0,0,0.22)":"rgba(255,255,255,0.78)"}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
                letterSpacing:"0.1em",textTransform:"uppercase",color:TXT(ct, dark)}}>{name}</div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",fontWeight:800,
                color:TXT(ct, dark),lineHeight:1.15}}>{val}</div>
              <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.55}}>{body}</div>
            </div>
          ))}
        </div>
      </div>
    </div>

    {/* THE ONE RULE CARD IS GONE TOO, for the same reason as the glossary
        above it. The rule it stated, that every power has to be a whole
        number, is already the opening paragraph of this slide ("No roots of
        x, no x on the bottom of a fraction, no sin or log"), and it was
        being said a second time under a heading of its own with three
        worked examples attached. A definition stated twice on one screen is
        not twice as clear, and this slide's job is the degree, which is now
        the only thing on it that is not a name. */}

    {explored && (<>
      <ChallengeIntro dark={dark} accent={pal.sand} topic="The budget" flavour="predict"
        answered={solved}
        question={<div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:700,
          color:pal.ink,lineHeight:1.4,marginBottom:"1rem"}}>
          A polynomial of <span style={{color:pal.sandT}}>degree 5</span>. At most how many
          times can its graph cross the x-axis?
        </div>}/>
      <div style={OPT_GRID}>
      {deal.map((o,p)=>{ const opt=["5","4","6","As many as you like, if the coefficients are large enough"][o]
        const sel=ans===o, right=o===0
        const isCorrectPick=sel&&right, isWrongPick=sel&&!right
        const dimmed=solved&&!sel
        const {hue,hueT,style}=optStyle({dark,i:p,isCorrectPick,isWrongPick,dimmed,locked:solved})
        return <motion.button key={o} {...optAnim(p,isWrongPick,dimmed)}
          whileHover={!solved?{y:-3,scale:1.02,boxShadow:`0 10px 24px ${hue}3d`}:{}}
          whileTap={!solved?{scale:0.975}:{}}
          onClick={()=>{ if(solved) return; setAns(o); playSound(o===0?"correct":"wrong")
          coachSay(o===0?"correct":"wrong", o===0
            ? "Called it. Degree first, crossings second, and no amount of clever coefficients changes that order."
            : "Not this one. Every crossing has to be paid for with a root, and a degree 5 polynomial carries five coins.") }}
          style={style}>
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",width:"clamp(30px, 8.4vw, 36px)",height:"clamp(30px, 8.4vw, 36px)",flexShrink:0,
            fontWeight:800,display:"flex",alignItems:"center",justifyContent:"center",borderRadius:12,
            background:isCorrectPick?pal.sageF:isWrongPick?"#A32D2D":`${hue}1f`,
            border:`1.5px solid ${isCorrectPick?pal.sage:isWrongPick?"#A32D2D":`${hue}80`}`,
            color:TXT((isCorrectPick||isWrongPick)?"#fff":hueT, dark)}}>
            {isCorrectPick?"✓":isWrongPick?"✗":String.fromCharCode(65+p)}
          </span>
          <span style={{minWidth:0}}>{opt}</span>
        </motion.button>
      })}
      </div>
      <HintButton dark={dark} accent={pal.sand}
        tip="You watched the count go up one at a time as the power did."
        hint="Degree 1 crossed once, degree 2 twice, degree 3 three times. The pattern is not a coincidence, and the word at is doing work in at most."/>

      {ans!==null && !solved && (
        <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
          className="kaus-cardx" style={{marginTop:"0.9rem",padding:"1rem 1.1rem",borderRadius:12,
            border:"2px solid #A32D2D",
            background:dark?"rgba(163,45,45,0.15)":"rgba(163,45,45,0.1)"}}>
          <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.72}}>
            {ans===1
              ? <>4 is the number of <b>bends</b> a degree-5 curve can have, not the number of crossings. A bend is a turn, a crossing is a visit to zero, and there is one more crossing than there are bends.</>
              : ans===2
              ? <>6 would need a sixth power somewhere. Each crossing uses up one of the degree’s units, and there are only five of them.</>
              : <>Coefficients move the curve around; they cannot buy it extra crossings. The degree is the hard ceiling, and no choice of numbers gets past it.</>}
          </div>
          <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75,marginTop:"0.5rem"}}>
            Card is still open. Go again.
          </div>
        </motion.div>
      )}

      {solved && (
        <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}>
          {/* THE PAYOFF CARD WAS A PARAGRAPH IN A BOX. Three claims that
              chain into each other were run together in one sentence at one
              weight in one colour, so the chain was invisible and the line
              that names the whole chapter read like a caption. They are three
              lines now, each with the word it turns on carried in colour, and
              the count that answers the question is the size it deserves. */}
          <div className="kaus-cardx" style={{marginTop:"1rem",padding:"1.3rem 1.2rem",borderRadius:16,
            border:`2px solid ${pal.sage}`,
            background:dark?"rgba(45,90,78,0.16)":"rgba(45,90,78,0.09)"}}>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"2rem",fontWeight:800,
              color:TXT(pal.sage, dark),lineHeight:1.15,marginBottom:"0.9rem"}}>
              Five. And not one more.
            </div>
            {/* THE THIRD LINE WAS NOT TRUE AS IT STOOD. "A degree-5
                polynomial has exactly five factors to spend" is false of
                x⁵ + x, which has two: x and x⁴ + 1. What is exactly five
                is the DEGREE, and the argument only ever needed that: each
                root hands you a factor (x − r), and six of those multiply
                out to degree six. The chain is airtight now and no longer
                than it was. */}
            {[
              {a:<>Every <b style={{color:TXT(pal.sage, dark),fontWeight:800}}>crossing</b> is a root.</>},
              {a:<>Every root hands you a <b style={{color:TXT(pal.sage, dark),fontWeight:800}}>factor
                (x − r)</b>.</>},
              {a:<>Six of those multiply out to <b style={{color:TXT(pal.sage, dark),fontWeight:800}}>degree
                six</b>, and this one is five.</>},
            ].map(({a},i)=>(
              <div key={i} style={{display:"flex",gap:"0.7rem",alignItems:"flex-start",
                marginBottom:i<2?"0.5rem":"0.9rem"}}>
                <span style={{flexShrink:0,width:9,height:9,borderRadius:9,marginTop:"0.52rem",
                  background:pal.sage}}/>
                <span style={{fontSize:"1.3rem",fontWeight:600,color:pal.ink,
                  lineHeight:1.55}}>{a}</span>
              </div>
            ))}
            {/* "Those three lines are the next three slides" was a contents
                page. The three lines are an ARGUMENT, and what it deserves at
                the end is the thing the argument settles, not the schedule it
                will be delivered on. */}
            <div style={{fontSize:"1.2rem",color:pal.ink2,lineHeight:1.6,
              borderTop:`1px dashed ${pal.sage}66`,paddingTop:"0.75rem"}}>
              Nothing in those three lines looked at the drawing. The picture cannot overrule
              them, and no degree-5 curve anybody draws will ever cross six times.
            </div>
          </div>

          {/* THE CHAPTER MAP WAS FOUR GREY LINES UNDER A GREY LABEL, numbered
              in a monospace so small the numerals read as punctuation, each
              line a full sentence of what the slide would cover and none of
              them telling the reader what they would walk away able to do.
              It is four cards now: a coloured numeral, the thing itself in
              bold, and one line saying what it buys. The last one is the
              payoff of the chapter and is allowed to look like it. */}
          <div style={{marginTop:"1.4rem",marginBottom:"0.5rem"}}>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:800,
              color:pal.ink,lineHeight:1.3,marginBottom:"0.9rem"}}>
              Where this chapter goes
            </div>
            <div style={{display:"flex",flexDirection:"column",gap:"0.65rem"}}>
              {[
                {n:"1", hue:pal.warm, hueT:pal.warmT, t:"The two ends",
                  d:<>Which way the curve runs far left and far right, read off{" "}
                    <b style={{fontWeight:800}}>two numbers</b> and nothing else.</>},
                {n:"2", hue:pal.sage, hueT:pal.sageT, t:"The roots",
                  d:<>Where it meets zero, and why finding one root{" "}
                    <b style={{fontWeight:800}}>shrinks the problem by a degree</b>.</>},
                {n:"3", hue:pal.sand, hueT:pal.sandT, t:"The division",
                  d:<>Dividing one polynomial by another, and what the{" "}
                    <b style={{fontWeight:800}}>remainder</b> tells you for free.</>},
              ].map(({n,hue,hueT,t,d},i)=>(
                <div key={i} style={{display:"flex",gap:"0.8rem",alignItems:"flex-start",
                  padding:"0.85rem 0.95rem",borderRadius:12,background:pal.card,
                  border:`1.5px solid ${hue}55`,borderLeft:`5px solid ${hue}`,
                  boxShadow:dark?"none":`0 2px 10px ${hue}14`}}>
                  <span style={{flexShrink:0,width:32,height:32,borderRadius:32,
                    display:"flex",alignItems:"center",justifyContent:"center",
                    fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:800,
                    color:"#fff",background:hue}}>{n}</span>
                  <span style={{minWidth:0}}>
                    <span style={{display:"block",fontFamily:"'Fraunces',serif",
                      fontSize:"1.3rem",fontWeight:800,color:hueT,lineHeight:1.3,
                      marginBottom:"0.15rem"}}>{t}</span>
                    <span style={{display:"block",fontSize:"1.2rem",color:pal.ink,
                      lineHeight:1.55}}>{d}</span>
                  </span>
                </div>
              ))}
              {/* THE CHAPTER MAP GAVE AWAY ITS OWN ENDING. A fourth box
                  here used to announce that your phone has no sine button
                  and computes sin, cos and ln with polynomials, which is
                  exactly what the last slide but one spends itself
                  arriving at. Simone: "lo leverei, non è bello graficamente
                  e puoi evitarlo, anche per lasciare la sorpresa all'utente
                  alla fine." A map says where the road goes. It does not
                  photograph the view. */}
            </div>
          </div>

          <Next dark={dark} onClick={next} label="What the far ends do →"/>
        </motion.div>
      )}
    </>)}
  </>
}

function PolySlide1({next, dark}) {
  const tally = useSlideTallies()
  const pal = P(dark)
  const deal = useDeal(3)        // the sin(x) comparison, phase 1
  const dealFinal = useDeal(3)   // the 1/3! question that closes the slide
  const [phase, setPhase] = useState(0)
  const [spotted, setSpotted]   = useState(null)
  const [addedTerms, setAddedTerms] = useState(1)
  const [mcqAns, setMcqAns]     = useState(null)
  const [guess, setGuess] = useState(null) // predict-first, before phase 0 explains
  const dealGuess = useDeal(2)             // the two-row predict above phase 0
  // Two adjacent questions on one slide that each held their OWN anti-repeat
  // ref pair could still land on the same reaction line by chance, because a
  // pair only ever stops ONE question repeating itself. This slide mounts
  // two questions answered in sequence, the read of the two curves and the
  // coefficient question below it, so they share ONE pair and the second
  // remembers what the first just said.
  const sharedCorrectMsgRef = useRef(-1), sharedWrongMsgRef = useRef(-1)
  const [spottedReaction, setSpottedReaction] = useState("")
  const [spottedNote, setSpottedNote] = useState("")
  const spottedCorrectRef = sharedCorrectMsgRef, spottedWrongRef = sharedWrongMsgRef
  const [finalReaction, setFinalReaction] = useState("")
  const [finalNote, setFinalNote] = useState("")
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
    "+x⁵/120 pushes back against the cubic’s overshoot: 7.5% down to 0.5%.",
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
  const AXFS = 12.2            // renders at 1.01 at 360 -> 12.3px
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
    // Locks on the RIGHT answer only. The guard used to be "answered at
    // all", and the wrong pick was wiped after 900ms, which is what
    // unlocked it. Keeping the wrong pick on screen without changing the
    // guard would have locked the reader out of their own question, so
    // the two go together: the mistake and its reading stay up, and the
    // next pick replaces them.
    if(spotted===1) return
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
      // The two wrong options are wrong for different reasons, so they get
      // different notes. One claims the curves never part; the other
      // claims a true fact about sin and calls it the answer.
      setSpottedNote(i===0
        ? "Identical would mean they agree at every x, not just the ones near zero. Read off the graph at x = 3: one of the two is above 3 and the other is below 1."
        : "That sin stays between −1 and 1 is true, and it is the reason the answer is what it is, not the answer itself. The question asked what the two curves DO out there, and staying small is only half of what sin does.")
    }
  }
  function addTerm() {
    if(addedTerms < 4) {
      const nxt = addedTerms+1
      setAddedTerms(nxt)
      // Adding a term is a press, not an answer, so Pi watches the curve
      // rather than congratulating the reader for pressing.
      coachSay("exploring", termDescs[nxt-1])
    }
  }
  function pickFinal(i) {
    // Locks on the RIGHT answer only. The guard used to be "answered at
    // all", and the wrong pick was wiped after 900ms, which is what
    // unlocked it. Keeping the wrong pick on screen without changing the
    // guard would have locked the reader out of their own question, so
    // the two go together: the mistake and its reading stay up, and the
    // next pick replaces them.
    if(mcqAns===0) return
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
      // Two wrong options, two different mistakes: one says the number was
      // tuned, the other guesses the wrong rule for making it.
      setFinalNote(i===1
        ? "Nothing about −1/6 was tuned. It was fixed by sin alone, before anyone asked how far out the fit had to hold, which is why it cut the error at π/2 without ever being aimed there."
        : "Test that rule on the next term up. Its degree is 5 and its denominator is 120, not 5, so the degree is not what is doing the dividing.")
    }
  }


  // Every wrong answer on this slide used to draw a line from one shared
  // pool, so it said the same thing whatever had been missed. Pi now
  // arrives with the hint for the question actually in front of the
  // reader.

  return <>
    {/* The coach line is one sentence. */}
    <SlideIntro dark={dark} beats={[
      { mood:"exploring", eyebrow:"Coach Pi",
        text:"A polynomial can fake any smooth curve you like. Watch one do it." },
    ]}/>
    {/* ── Phase 0 ── */}
    {/* THE QUESTION STAYS. It was gated on `guess===null`, so committing to a
        prediction deleted the prediction, the two options and the question
        they answered, all in the same frame. The page then lost 600px, the
        reader’s landmark went with it, and what they saw was the page
        jumping backwards for no reason they could name. Simone: "dopo una
        risposta mi fa uno scroll up nella slide che non ha senso". */}
    {/* AND IT STILL DID NOT STAY. The gate moved from `guess===null` to
        `phase===0`, which only postponed the disappearance: pressing "Test
        it far from zero" unmounted the question, the reader’s own answer and
        the hint under it in one frame, 245px out of the page above them. A
        question that has been answered is a landmark, not clutter. It is
        ungated now; the options lock themselves once the right one is
        picked, which is all that was ever needed. */}
    {(
      <motion.div initial={{opacity:0,y:-10}} animate={{opacity:1,y:0}} transition={{duration:0.4}}>
        {/* This is the first screen of the chapter, and it was the only opening
            slide in the app that named no chapter and asked its question cold,
            under an eyebrow reading "Taylor Series", which belongs to a chapter
            three doors down. The prediction still comes first, as it should,
            but the reader is told which room they are standing in and why a
            question about sine is the way into polynomials. */}
        <SlideEyebrow dark={dark} color={pal.warm}>Polynomials as approximations</SlideEyebrow>
        {/* The opening used to say "a question about sine, in the chapter on
            polynomials, and that is not a slip" and leave it there. It named
            no reason, so the question that followed arrived with nothing
            behind it. This says the reason outright, in one concrete fact
            about a thing the reader owns. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.68rem,6.9vw,2.16rem)",fontWeight:800,
          letterSpacing:"-0.015em",color:pal.ink,lineHeight:1.25,marginBottom:"0.55rem"}}>
          Your phone has no idea what{" "}
          <span style={{color:pal.warmT}}>sine</span> is.
        </div>
        {/* THE THREAD: one quiet line saying where the reader has just come from.
            Every chapter wears the same shape for it, so it reads as a hand-off
            rather than as the first sentence of the lesson. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.24rem,4vw,1.34rem)",
          fontWeight:500,color:pal.ink,lineHeight:1.6,
          marginTop:"0.75rem",marginBottom:"1rem",
          padding:"0.85rem 1rem",borderRadius:14,
          borderLeft:`5px solid ${pal.sand}`,
          background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>
          Taking a polynomial apart is one direction. Building one on purpose, to a
          specification, is the other, and it is the direction that put polynomials inside
          every machine you own.
        </div>

        {/* THE CHAPTER SAYS "SINE" AND NEVER SAYS WHAT IT IS.
            On the home page Polynomials is the fourth door, the last of the
            Algebra run, and Trigonometry is the twelfth: a reader following
            the site arrives here with no sine at all, and the word is used
            on two slides of this chapter as if it were furniture. The fix is
            the one this project already uses for a borrowed tool, the same
            move Limits makes for L'Hopital and Parametric for dx/dt: hand it
            over in three lines, say whose chapter it really is, and take
            only what this slide needs, which is a function whose values you
            can be given and whose rule you cannot write with +, − and ×. */}
        <div style={{borderRadius:12,padding:"0.85rem 1rem",marginBottom:"1rem",
          border:`1.5px dashed ${pal.sand}`,
          background:dark?"rgba(255,255,255,0.03)":"rgba(0,0,0,0.02)",
          fontSize:"1.2rem",color:pal.ink,lineHeight:1.7}}>
          {/* Seventeen lines in one block for a tool borrowed from a later
              chapter. Two paragraphs: what sine is, and the three things
              this slide needs from it. */}
          <b style={{color:pal.sandT}}>Thirty seconds on sine, if you have not met it.</b>{" "}
          Walk a point round a circle and watch only its height. That height, as the walk goes
          on, is <b>sin(x)</b>: up to 1, back down through 0, to −1, and round again.
        </div>
        <div style={{marginTop:"0.55rem",fontSize:"1.2rem",color:pal.ink,lineHeight:1.7}}>
          Trigonometry is where it is built properly and you lose nothing by not having it yet.
          All this slide needs is that it is a real function, that your calculator can give you
          its values, and that there is no way to write it with the three operations you have:
          adding, subtracting and multiplying.
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
          lineHeight:1.72,marginBottom:"0.9rem"}}>
          Ask your phone
          for sin(1.2) and it looks nothing up. It adds a few powers of x and hands back an
          answer with more decimals than the screen can show, and the cheapest version of that
          trick is already in front of you.
        </div>
        {/* The anchor the question needs: one line of evidence, so the
            prediction is a read on something seen rather than a guess. */}
        <div style={{display:"flex",gap:"0.5rem",flexWrap:"wrap",marginBottom:"0.9rem"}}>
          {/* Five decimals, matching the table further down the slide, which
              prints the same two values as 0.09983 and 0.47943. The same
              number shown to two different precisions on one slide reads as
              two different numbers. */}
          {[{x:"0.1", s:"0.09983"},{x:"0.5", s:"0.47943"}].map(({x,s:v})=>(
            <div key={x} style={{flex:"1 1 180px",borderRadius:12,padding:"0.6rem 0.8rem",
              border:`1.5px solid ${pal.warm}`,background:dark?`${pal.warm}12`:`${pal.warm}08`}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:800,
                color:TXT(pal.warm, dark)}}>sin({x}) = {v}</div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink2,
                marginTop:"0.15rem"}}>and x itself is {x}</div>
            </div>
          ))}
        </div>
        {/* Flavour `predict`: this question is deliberately asked before the picture
            that settles it. */}
        <ChallengeIntro dark={dark} accent={pal.warm} topic="How far x ≈ sin x holds" flavour="predict"
          answered={false}
          question={<div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:700,
            color:pal.ink,lineHeight:1.4,marginBottom:"1rem"}}>
            So near zero, the simplest fake for sine is just{" "}
            <span style={{color:pal.warmT}}>x</span> itself, and it is nearly perfect. Does it stay
            that good <span style={{color:pal.sageT}}>further out</span>?
          </div>}/>
        {/* Dealt, like every other option list. Two options and a fixed order
            means the right one is always the second row, which is the easiest
            pattern of all to spot; `o` is still the index in the source array
            so `guess===1` downstream keeps its meaning. */}
        {/* THE SAME OPTION ROW AS EVERY OTHER CHAPTER. These three lists were
            written before the shared one existed: a grey border, a grey fill,
            a flat disc tinted with the slide accent, no hue of their own and
            no state on the row itself. Simone: "le opzioni sono prive di
            colori, presentate in modo brutto e sbagliato". optStyle and
            optAnim were already here and already used by the other seven
            lists in this file. */}
        <div style={OPT_GRID}>
        {dealGuess.map((o,p)=>{ const opt=["It keeps working: x stays close to sin(x) however far out you go","It falls apart: they drift away from each other further out"][o]
          const sel=guess===o, right=o===1
          const isCorrectPick=sel&&right, isWrongPick=sel&&!right
          const solvedQ=guess!==null
          const dimmed=solvedQ&&!sel
          const {hue,hueT,style}=optStyle({dark,i:p,isCorrectPick,isWrongPick,dimmed,locked:solvedQ})
          return <motion.button key={o} {...optAnim(p,isWrongPick,dimmed)}
            whileHover={!solvedQ?{y:-3,scale:1.02,boxShadow:`0 10px 24px ${hue}3d`}:{}}
            whileTap={!solvedQ?{scale:0.975}:{}}
            onClick={()=>{ if(solvedQ) return; setGuess(o); playSound(o===1?"discover":"wrong") }}
            style={style}>
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",width:"clamp(30px, 8.4vw, 36px)",height:"clamp(30px, 8.4vw, 36px)",flexShrink:0,
              fontWeight:800,display:"flex",alignItems:"center",justifyContent:"center",borderRadius:12,
              background:isCorrectPick?pal.sageF:isWrongPick?"#A32D2D":`${hue}1f`,
              border:`1.5px solid ${isCorrectPick?pal.sage:isWrongPick?"#A32D2D":`${hue}80`}`,
              color:TXT((isCorrectPick||isWrongPick)?"#fff":hueT, dark)}}>
              {isCorrectPick?"✓":isWrongPick?"✗":String.fromCharCode(65+p)}
            </span>
            <span style={{minWidth:0}}>{opt}</span>
          </motion.button>
        })}
        </div>
        {/* Under the options, where a reader who is stuck goes looking. The
            tip is the framing; the beat after it names the one place to
            look without saying what is found there. */}
        <HintButton dark={dark} accent={pal.warm}
          tip="Two numbers agreeing in one place says nothing about the rest of the line."
          hint="Picture what each of the two does a long way from zero, and ask whether they can both keep doing it."/>
      </motion.div>
    )}
    {/* Gated on the prediction, not on the phase: advancing to phase 1
        used to unmount the reader’s own commitment and the diff table
        written for it, which is the one place this slide shrank instead of
        growing. */}
    {guess!==null&&(<>
      {/* Hook: fascination first, now that a prediction is committed to */}
      <motion.div initial={{opacity:0,y:-10}} animate={{opacity:1,y:0}} transition={{duration:0.4}}>
        <SlideEyebrow dark={dark} color={pal.warm}>Taylor Series</SlideEyebrow>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.75rem,7.2vw,2.3rem)",fontWeight:800,letterSpacing:"-0.015em",
          color:pal.warmT,lineHeight:1.25,marginBottom:"0.8rem"}}>
          Every curve you’ve ever seen on a screen is secretly made of the same thing.
        </div>
      </motion.div>

      {/* ONE HUNDRED AND THIRTY-ONE WORDS IN ONE BLOCK. The definition, the
          caveat about the interval, the payoff about your phone and a
          digression about how chips actually fit their coefficients all ran
          together behind a single <br/>, which is the longest unbroken
          stretch of prose in the chapter and about seventy words past the
          longest in the reference one. Three ideas, three blocks: what a
          polynomial can do, what that costs, and what your devices do with
          it. The chip digression is real and worth keeping, so it becomes
          the aside it always was. */}
      <motion.div initial={{opacity:0,x:-16}} animate={{opacity:1,x:0}} transition={{delay:0.2,duration:0.5}}
        style={{borderLeft:`4px solid ${pal.warm}`,paddingLeft:"0.9rem",marginBottom:"0.9rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
          color:pal.ink,fontWeight:500,lineHeight:1.65}}>
          A polynomial is a sum of powers of x, and <strong style={{color:pal.warmT}}>over any
          stretch you fix in advance</strong> it can shadow a smooth function as closely as you{" "}
          {/* The {" "} above is load-bearing: this comment stands inside the
              sentence, and without it the page printed "as closely as youlike".
              THE LINE NAMED FOUR FUNCTIONS AND OWNED ONE. sin and cos are
              Trigonometry, eˣ and ln are Logarithms, and both of those
              chapters are read after this one on the home page, so a list of
              four strangers was standing in for the idea. The idea is that
              it works on curves your algebra cannot write down, and sine is
              the one this chapter actually puts on screen and hands over. */}
          like: sine, which this slide is about to do in front of you, and every other
          smooth curve your algebra has no way of writing down.
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
          color:pal.ink,fontWeight:500,lineHeight:1.65,marginTop:"0.6rem"}}>
          {/* THIS POINTED AT A SLIDE THAT DOES NOT EXIST. The catch is
              settled at the bottom of THIS slide, under "and how far it
              reaches"; the next slide is partial fractions. A forward
              reference that lands on the wrong page is worse than none. */}
          <strong style={{color:pal.warmT}}>The stretch is the catch.</strong> A polynomial always
          runs off to infinity in the end, so no single one can follow sin forever. How far one
          does reach is settled at the bottom of this slide.
        </div>
      </motion.div>

      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3,duration:0.5}}
        style={{marginBottom:"0.9rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
          color:pal.ink,fontWeight:500,lineHeight:1.65}}>
          So your phone, your GPS and every 3D frame ever rendered never compute the
          “real” functions.{" "}
          <strong style={{color:pal.warmT}}>They compute polynomials.</strong>
        </div>
        <ExNote dark={dark} accent={pal.warm} label="Not these exact ones">
          A chip uses a polynomial fitted to keep its <i>worst</i> error small across the whole
          interval, rather than its error at one point. Same accuracy, fewer terms. The idea it
          trades on is the one on this slide.
        </ExNote>
      </motion.div>

      {/* The proof: sin(x) near zero */}
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.4,duration:0.5}}
        style={{background:dark?"#1a1510":"#faf7f2",borderRadius:12,
          border:`2px solid ${pal.warm}`,padding:"1.1rem",marginBottom:"0.9rem",
          boxShadow:dark?"0 6px 28px rgba(0,0,0,0.45)":"0 6px 24px rgba(200,96,42,0.14)"}}>

        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
          color:pal.ink,marginBottom:"0.9rem",lineHeight:1.6}}>
          {/* The claim leads. An announcement that a hint is coming says
              nothing the three rows underneath do not say better. */}
          Near zero,{" "}
          <strong style={{color:pal.warmT,fontSize:"1.3rem"}}>sin(x) ≈ x</strong>{" "}
          almost perfectly:
        </div>

        {/* Values, big and staggered */}
        <div style={{display:"flex",flexDirection:"column",gap:"0.5rem",marginBottom:"0.8rem"}}>
          {/* The error is measured against sin(x), the true value, on every
              row, and it is measured the same way at π/2 further down the
              slide. Measured against x instead these read 0.167, 4.11 and
              15.9, which are close enough to look right and would have made
              the π/2 figure of 57% the fourth term of a series whose first
              three were computed a different way. One escalating series,
              one convention: 0.167 → 4.29 → 18.8 → 57.1. */}
          {[{x:"0.1",sin:"0.09983",diff:"0.167%",delay:0},{x:"0.5",sin:"0.47943",diff:"4.29%",delay:0.1},{x:"1.0",sin:"0.84147",diff:"18.8%",delay:0.2}].map(({x,sin,diff,delay})=>(
            <motion.div key={x} initial={{opacity:0,x:-12}} animate={{opacity:1,x:0}} transition={{delay:0.4+delay,duration:0.4}}
            style={{display:"flex",alignItems:"center",
              padding:"0.7rem 0.9rem",borderRadius:12,
              background:dark?"rgba(200,96,42,0.12)":"rgba(200,96,42,0.11)",
              border:`1.5px solid ${pal.warm}55`,gap:"1rem"}}>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",
                color:pal.warmT,fontWeight:700,minWidth:48}}>
                x={x}
              </div>
              <div style={{flex:1}}>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
                  color:pal.ink,fontWeight:600,lineHeight:1.2}}>sin(x) = {sin}</div>
                <div style={{fontSize:"1.12rem",color:pal.ink2,marginTop:"0.15rem",lineHeight:1.45}}>
                  x overshoots it by <strong style={{color:pal.sageT}}>{diff}</strong>
                </div>
              </div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",
                color:pal.sageT,fontWeight:700}}>≈ x</div>
            </motion.div>
          ))}
        </div>

        <div style={{fontSize:"1.2rem",color:pal.ink,textAlign:"center",
          fontStyle:"italic",borderTop:`1px solid ${pal.warm}33`,paddingTop:"0.6rem",lineHeight:1.6}}>
          As x → 0 the two become impossible to tell apart
        </div>
        <div style={{marginTop:"0.7rem",fontSize:"1.2rem",textAlign:"center",lineHeight:1.65,
          color:TXT(guess===1?pal.sageT:pal.warmT, dark),fontWeight:600}}>
          {guess===1
            ? "Right instinct: the error column is already climbing, 0.167% → 18.8%, as x grows."
            : "Watch the error column: 0.167% → 4.29% → 18.8%. It is already breaking, just slowly."}
        </div>
      </motion.div>

      {/* A button label says what pressing it DOES, rather than asking a
          question and leaving the action to be guessed. Kept mounted once
          used: see BigSeam. */}
      <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}} transition={{delay:0.7,duration:0.4}}>
        <BigSeam dark={dark} done={phase>=1} color={pal.warmF}
          onClick={()=>{ setPhase(1); coachSay("idle","Near zero they’re twins. What about out at x = π/2?") }}
          label="Test it far from zero"/>
      </motion.div>
    </>)}

    {/* Phase 1, gated on phase>=1 so this card stays mounted once reached:
        Continue appends phase 2 below it, never replaces it */}
    {phase>=1&&(<>
      <motion.div initial={{opacity:0,y:-10}} animate={{opacity:1,y:0}} transition={{duration:0.35}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"2rem",fontWeight:800,
          color:pal.ink,lineHeight:1.3,marginBottom:"0.8rem",letterSpacing:"-0.015em"}}>
          Near zero, perfect.
          <br/><em style={{color:TXT("#A32D2D", dark)}}>Far from zero, it breaks.</em>
        </div>
      </motion.div>

      <motion.div initial={{opacity:0,scale:0.97}} animate={{opacity:1,scale:1}} transition={{delay:0.2,duration:0.4}}
        style={{background:dark?"#0a0906":"#f0ebe0",borderRadius:16,
          overflow:"hidden",marginBottom:"0.9rem",
          boxShadow:dark?"0 4px 24px rgba(0,0,0,0.4)":"0 4px 24px rgba(0,0,0,0.08)"}}>
        {/* The line above says it: near zero perfect, far from zero it
            breaks. The picture is where "breaks" happens, and the only
            honest way to give it is to say where the two part company,
            because that distance is the entire claim. */}
        <svg role="img" aria-label="Two curves on a numbered frame: the wave of sin x, and the straight line y = x laid over it. Through the middle of the frame, either side of the origin, the two lie on top of each other; further out the straight line keeps climbing while the wave turns over, and the gap between them opens wide."
          viewBox={`0 0 ${W} ${H}`} width="100%">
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
          <Axes ox={W/2} oy={H/2} W={W} H={H} sx={scX} sy={scY} dark={dark} fontSize={AXFS} part="lines"/>
          <motion.polyline points={sinPts.join(' ')} fill="none"
            stroke={pal.sage} strokeWidth={2.5} strokeLinecap="round"
            initial={{pathLength:0,opacity:0}} animate={{pathLength:1,opacity:1}}
            transition={{duration:1.2,ease:"easeOut",delay:0.3}}/>
          <motion.polyline points={linePts.join(' ')} fill="none"
            stroke={pal.warm} strokeWidth={2} strokeLinecap="round" strokeDasharray="5,3"
            initial={{pathLength:0,opacity:0}} animate={{pathLength:1,opacity:1}}
            transition={{duration:0.9,ease:"easeOut",delay:0.1}}/>
          {/* A LABEL IN A CORNER IS NOT A LABEL, IT IS A GUESS. These two sat
              at the top right and the bottom right, and neither curve is in
              either corner: the straight line leaves through the TOP of the
              frame at x = 1.43, and the wave ends the frame just under the
              axis at sin(3) = 0.14. So the reader met "sin(x)" printed above
              where the straight line goes and "x" printed below where
              nothing goes, in a figure whose whole subject is telling the
              two apart. Each name now sits on its own curve, at the point
              where that curve leaves the frame. */}
          {/* THE TWO NAMES USED TO SIT IN OPPOSITE CORNERS AND NEITHER CURVE
              WAS IN EITHER. "sin(x)" was printed at the top right, which is
              where the straight LINE leaves the frame, and "x" at the
              bottom right, where nothing goes at all, in a figure whose
              only subject is telling the two apart. The frame is 100 units
              tall and by x = 1.4 both curves are in the upper right of it,
              so there is no room to label each one where it runs: the
              lower right collides with the "3" tick, the left with the
              trough. So they are a legend, stacked in the one empty corner,
              each in its own curve’s colour and in the dash pattern that
              curve is drawn with, which is the same legend the sibling
              figure further down this slide already uses. */}
          <g fontFamily="DM Mono" fontSize={AXFS} fontWeight="bold">
            <line x1={6} y1={10} x2={24} y2={10} stroke={pal.warm} strokeWidth={2}
              strokeDasharray="5,3" strokeLinecap="round"/>
            <text x={29} y={14} fill={TXT(pal.warm, dark)}>x</text>
            <line x1={6} y1={26} x2={24} y2={26} stroke={pal.sage} strokeWidth={2.5}
              strokeLinecap="round"/>
            <text x={29} y={30} fill={TXT(pal.sage, dark)}>sin(x)</text>
          </g>
          {/* The numbers go on last: an SVG has no z-index, so drawn
              where the axes are they end up under the curve. */}
          <Axes ox={W/2} oy={H/2} W={W} H={H} sx={scX} sy={scY} dark={dark} bg={dark?"#0a0906":"#f0ebe0"} fontSize={AXFS} part="labels"/>
        </svg>
      </motion.div>

      <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}} transition={{delay:0.45,duration:0.4}}>
        {/* Flavour `prove`: the heading above has just asserted that the fit
            is perfect near zero and breaks far from it, and this is the
            learner checking that the drawing really says so. */}
        <ChallengeIntro dark={dark} accent={pal.warm} topic="Reading the two curves" flavour="prove"
          answered={spotted!==null}
          question={<div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",color:pal.ink,
            fontWeight:700,marginBottom:"0.8rem",lineHeight:1.5}}>
            What do you notice about <span style={{color:pal.warmT}}>x</span> and{" "}
            <span style={{color:pal.sageT}}>sin(x)</span> as you move away from the origin?
          </div>}/>
        {deal.map((o,p)=>{ const opt=[
          "They’re identical everywhere: x and sin(x) are the same function",
          "They agree near 0 but x keeps growing while sin(x) curves back and forth",
          "sin(x) is always between −1 and 1, so it stays smaller than x in both directions",
        ][o]
          const sel=spotted===o, right=o===1
          const isCorrectPick=sel&&right, isWrongPick=sel&&!right
          const solvedQ=spotted===1
          const dimmed=solvedQ&&!sel
          const {hue,hueT,style}=optStyle({dark,i:p,isCorrectPick,isWrongPick,dimmed,locked:solvedQ})
          return <motion.button key={o} {...optAnim(p,isWrongPick,dimmed)}
            whileHover={!solvedQ?{y:-3,scale:1.02,boxShadow:`0 10px 24px ${hue}3d`}:{}}
            whileTap={!solvedQ?{scale:0.975}:{}} onClick={()=>pickSpotted(o)}
            style={style}>
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",width:"clamp(30px, 8.4vw, 36px)",height:"clamp(30px, 8.4vw, 36px)",flexShrink:0,
              fontWeight:800,display:"flex",alignItems:"center",justifyContent:"center",borderRadius:12,
              background:isCorrectPick?pal.sageF:isWrongPick?"#A32D2D":`${hue}1f`,
              border:`1.5px solid ${isCorrectPick?pal.sage:isWrongPick?"#A32D2D":`${hue}80`}`,
              color:TXT((isCorrectPick||isWrongPick)?"#fff":hueT, dark)}}>
              {isCorrectPick?"✓":isWrongPick?"✗":String.fromCharCode(65+p)}
            </span>
            <span style={{minWidth:0}}>{opt}</span>
          </motion.button>
        })}
        {/* The hint sends the eye to the one place the two curves part
            company. A hint about tracing each y value back to a unique x
            would point at injectivity, which this question is not about. */}
        <HintButton dark={dark} accent={pal.warm}
          tip={<>Being smaller than the other curve and behaving differently from it are not the same claim.</>}
          hint={[
            <>Ignore the middle, where the two agree. Look at the right-hand edge instead.</>,
            <>Ask what each curve is still doing out there: one of them heads off in a single direction, and the other never stops turning around.</>,
          ]}/>
        <AnimatePresence>
          {spotted!==null&&(
            <CoachReaction dark={dark} solved={spotted===1} reaction={spottedReaction} wrongNote={spottedNote}
              takeaway={spotted===1 ? <>A degree-1 approximation can only ever be a straight line. To follow a bend you have to buy a higher power.</> : undefined}
              explanation={spotted===1
                ? <>
                    <ExFacts dark={dark} accent={pal.warm} items={[
                      { term:"x", read:"climbs and never stops, because a straight line has no bend available to it." },
                      { term:"sin(x)", read:"turns back again and again, boxed in between −1 and 1 forever.", color:pal.sageT },
                    ]}/>
                  </>
                : "Nothing is shown before you commit. Reading the reasoning for an answer you have not chosen is reading, not thinking."}/>
          )}
        </AnimatePresence>
        {spotted===1&&<ContinueButton dark={dark} done={phase>=2} onClick={()=>setPhase(2)} color={pal.warm} label="Then fix it"/>}
      </motion.div>
    </>)}

    {/* ── Phase 2 ── (phase>=2, so it stays appended below phase 1) */}
    {phase>=2&&(<>
      <motion.div initial={{opacity:0,y:-10}} animate={{opacity:1,y:0}} transition={{duration:0.35}}>
        {/* A lead line, one sentence for the mechanism, then a card per
            feature of the pattern, so each feature can be checked against
            the term list as it grows below. In one paragraph the fix, the
            recursion and the three features run together. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",fontWeight:800,
          color:pal.ink,lineHeight:1.35,marginBottom:"0.55rem",letterSpacing:"-0.015em"}}>
          Add a term that cancels the error.
        </div>
        <div style={{borderLeft:`4px solid ${pal.warm}`,paddingLeft:"0.9rem",
          marginBottom:"0.8rem"}}>
          <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.8}}>
            Then correct <em>that</em> error, and so on. Each term fixes what the previous
            one missed.
          </div>
        </div>
        {/* Three fixed columns put DENOMINATORS, twelve uppercase monospace
            characters, in an 85px cell at 320, and the word pushed the whole
            page sideways. The cards wrap instead wherever a column would fall
            under 96px. */}
        <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(96px,100%),1fr))",gap:"0.5rem",marginBottom:"0.9rem"}}>
          {[
            {k:"Powers",v:"odd only",sub:"x, x³, x⁵ …"},
            {k:"Signs",v:"alternate",sub:"+ − + −"},
            {k:"Denominators",v:"factorials",sub:"1, 6, 120, 5040"},
          ].map(({k,v,sub},i)=>(
            <div key={i} style={{borderRadius:12,padding:"0.65rem 0.7rem",textAlign:"center",
              border:`1.5px solid ${pal.warm}`,background:dark?`${pal.warm}14`:`${pal.warm}0a`}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
                letterSpacing:"0.05em",textTransform:"uppercase",color:pal.warmT}}>{k}</div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:700,
                color:pal.ink,lineHeight:1.3,margin:"0.15rem 0"}}>{v}</div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",color:pal.ink2}}>{sub}</div>
            </div>
          ))}
        </div>

        {/* The slide’s final question asks WHY the coefficient is −1/6 and
            its correct option answers that Taylor’s formula assigns it, so
            the formula has to be on screen or that option can only be picked
            by elimination. It goes in at hero size, with the argument that
            makes it inevitable rather than memorised: each term is built so
            that one more derivative at 0 matches, and the n! is nothing but
            the number differentiating xⁿ n times spits out. Verified:
            dⁿ/dxⁿ(xⁿ) = n!, so cₙ·n! = f⁽ⁿ⁾(0) and cₙ = f⁽ⁿ⁾(0)/n!. For sin
            the derivatives at 0 cycle 0, 1, 0, −1, which is where the odd
            powers and the alternating signs in the three cards above come
            from. */}
        <div className="kaus-cardx" style={{borderRadius:16,padding:"1.1rem 1.2rem",marginBottom:"0.9rem",
          border:`2px solid ${pal.sand}`,background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
            letterSpacing:"0.1em",textTransform:"uppercase",color:pal.sandT,marginBottom:"0.5rem"}}>
            Why those numbers and not others
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:700,
            color:pal.ink,lineHeight:1.4,marginBottom:"0.7rem"}}>
            Nobody guessed the 6 and the 120. One rule sets{" "}
            <span style={{color:pal.sandT}}>every</span> coefficient.
          </div>
          {/* THE DERIVATIVE RULE CAME OUT OF THIS CARD, AND WITH IT THE
              TALLEST BLOCK IN THE CHAPTER. It printed cₙ = f⁽ⁿ⁾(0) / n!
              and explained it as tuning a copy to match the real curve's
              height, then its tilt, then its bend, then the bend of the
              bend, in chapter 4, where nobody has met a derivative. Simone's
              rule: ask every time whether, looking back, the reader has been
              given the means to understand this fully, or whether you have
              not handed them over yet. Tilt and bend of a curve are
              chapter 21. They had not been handed over.
              What is left is what a reader HERE can check with their own
              eyes: the denominators are the factorials of the degrees, and
              the even powers are missing for a reason about symmetry that
              this chapter did teach. That is enough to read the pattern and
              to answer the question below. */}
          <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.75,marginBottom:"0.8rem"}}>
            Line each denominator up with the power it sits under and the numbers stop looking
            arbitrary: <b style={{color:pal.sandT}}>1 under x, 6 under x³, 120 under x⁵,
            5040 under x⁷</b>. Those are 1, 3·2·1, 5·4·3·2·1 and 7·6·5·4·3·2·1. Every
            coefficient is one over the factorial of its own degree, and not one of them was
            chosen by hand.
          </div>
          <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(215px, 100%), 1fr))",gap:"0.6rem"}}>
            <div style={{borderRadius:12,padding:"0.85rem 0.95rem",
              border:`2px solid ${pal.warm}`,background:dark?`${pal.warm}12`:`${pal.warm}08`}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:800,
                color:pal.warmT,marginBottom:"0.3rem"}}>what the 6 and the 120 are</div>
              <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.65}}>
                They are factorials, and the factorial is the one thing you can build out of a
                degree and nothing else: <b style={{color:pal.warmT}}>3! = 6</b> under the cube,
                5! = 120 under the fifth power. The denominator of a term is decided entirely by
                which power it sits on.
              </div>
            </div>
            <div style={{borderRadius:12,padding:"0.85rem 0.95rem",
              border:`2px solid ${pal.sage}`,background:dark?`${pal.sage}12`:`${pal.sage}08`}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:800,
                color:pal.sageT,marginBottom:"0.3rem"}}>why only odd powers survive</div>
              <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.65}}>
                Sine is the same curve flipped upside down on the left of zero, and{" "}
                <b style={{color:pal.sageT}}>odd powers do exactly that</b>. Even ones look
                identical on both sides, so any amount of them would break the symmetry, which is
                why every even coefficient comes out as nothing at all.
              </div>
            </div>
          </div>
          <div style={{marginTop:"0.9rem",fontSize:"1.2rem",color:pal.ink,lineHeight:1.75}}>
            Here is the strange part. Not one of those numbers was worked out by looking at{" "}
            <b style={{color:pal.sandT}}>π/2</b>, and the copy lands on the real curve there
            anyway.
          </div>
        </div>
      </motion.div>

      {/* Graph */}
      <motion.div initial={{opacity:0,scale:0.97}} animate={{opacity:1,scale:1}} transition={{delay:0.2,duration:0.4}}
        style={{background:dark?"#0a0906":"#f0ebe0",borderRadius:16,overflow:"hidden",
          marginBottom:"0.9rem",boxShadow:dark?"0 4px 24px rgba(0,0,0,0.4)":"0 4px 20px rgba(0,0,0,0.08)"}}>
        {/* The card beside this frame gives the error. The frame gives the
            thing the error number cannot: how far OUT the approximation
            still tracks the wave before it peels off. Each new term pushes
            that parting point further from the origin, and watching it
            travel is the whole reason the terms are added one at a time. */}
        <svg role="img" aria-label={`The wave of sin x drawn faint across a numbered frame, with the approximation built from ${addedTerms} ${addedTerms===1?"term":"terms"} drawn solid over it. ${addedTerms<4 ? "The two lie together through the middle and then part company, the approximation swinging away from the wave once it is far enough from the origin." : "The two lie together right across the frame: at this many terms no gap is visible anywhere in the window."}`}
          viewBox={`0 0 ${W} ${H}`} width="100%">
          {/* Same mapping as the graph above (W/2 + x·scX, H/2 − y·scY), so
              the same two scales. Numbering it is what shows that each new
              term buys accuracy further OUT, not just closer: the
              approximation hugs sin(x) to x=1, then x=2, then x=3, and those
              are places on the axis rather than impressions. */}
          <Axes ox={W/2} oy={H/2} W={W} H={H} sx={scX} sy={scY} dark={dark} fontSize={AXFS} part="lines"/>
          <polyline points={sinPts.join(' ')} fill="none"
            stroke={pal.sage} strokeWidth={2.5} strokeLinecap="round" opacity={0.4}/>
          <motion.polyline key={addedTerms}
            initial={{opacity:0,pathLength:0}} animate={{opacity:1,pathLength:1}}
            transition={{duration:0.6,ease:"easeOut"}}
            points={approxPts.join(' ')} fill="none"
            stroke={errColor} strokeWidth={2.5} strokeLinecap="round"/>
          <text x={6} y={13} fontSize={AXFS} fontFamily="DM Mono" fill={TXT(pal.sage, dark)} opacity={0.8} fontWeight="bold">sin(x)</text>
          {/* `errColor` is a STROKE colour, and it is used as one on the
              curve just above. As the legend’s type it is the raw hue, which
              measures 2.9:1 for sand and 3.4:1 for warm on this panel. The
              two readouts below this figure already pass it through TXT; the
              legend was the one that did not, because it is SVG and the
              contrast sweep walks HTML. */}
          <text x={6} y={27} fontSize={AXFS} fontFamily="DM Mono" fill={TXT(errColor, dark)} fontWeight="bold">approx</text>
          {/* The numbers go on last: an SVG has no z-index, so drawn
              where the axes are they end up under the curve. */}
          <Axes ox={W/2} oy={H/2} W={W} H={H} sx={scX} sy={scY} dark={dark} bg={dark?"#0a0906":"#f0ebe0"} fontSize={AXFS} part="labels"/>
        </svg>
      </motion.div>

      {/* The growing approximation is the mathematical object of this slide,
          so it is the hero, with the newest term popping in as it lands. The
          slide also CLAIMS the error collapses, so the live error strip is
          pinned directly under the graph, recolouring and recomputing on
          every term added: in a small column on the right of each term row
          that collapse is read about rather than watched. */}
      <motion.div initial={{opacity:0,y:4}} animate={{opacity:1,y:0}} transition={{delay:0.3}}
        style={{textAlign:"center",fontFamily:"'Fraunces',serif",fontSize:"clamp(1.75rem,7.2vw,2.3rem)",
          fontWeight:700,color:pal.ink,marginBottom:"0.6rem",lineHeight:1.35,
          letterSpacing:"-0.02em"}}>
        sin x ≈{" "}
        {termLabels.slice(0,addedTerms).map((t,i)=>(
          <motion.span key={i}
            initial={i===addedTerms-1?{scale:1.35,opacity:0}:false}
            animate={{scale:1,opacity:1}}
            transition={{type:"spring",stiffness:420,damping:17}}
            style={{color:TXT(termColors[i], dark),fontWeight:800,display:"inline-block"}}>{t}{" "}</motion.span>
        ))}
      </motion.div>

      <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
        style={{padding:"0.7rem 0.9rem",borderRadius:12,marginBottom:"0.9rem",
          background:dark?`${errColor}1a`:`${errColor}10`,border:`1.5px solid ${errColor}`,
          display:"flex",alignItems:"center",justifyContent:"center",gap:"0.6rem",flexWrap:"wrap"}}>
        <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",color:pal.ink2}}>
          error at x = π/2:
        </span>
        <motion.span key={addedTerms} initial={{scale:1.3}} animate={{scale:1}}
          transition={{type:"spring",stiffness:420,damping:17}}
          style={{display:"inline-block",fontFamily:"'DM Mono',monospace",fontSize:"1.7rem",
            fontWeight:800,color:TXT(errColor, dark)}}>
          {(currentError*100).toFixed(currentError<0.001?3:1)}%
        </motion.span>
        <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:700,color:TXT(errColor, dark)}}>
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
                padding:"0.65rem 0.9rem",borderRadius:12,
                background:dark?`${termColors[i]}18`:`${termColors[i]}0e`,
                border:`1.5px solid ${termColors[i]}`,
                boxShadow:i===addedTerms-1?dark?`0 2px 12px ${termColors[i]}33`:`0 2px 12px ${termColors[i]}22`:"none"}}>
              <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",
                color:TXT(termColors[i], dark),fontWeight:800,minWidth:100}}>{t}</span>
              <span style={{fontSize:"1.2rem",color:pal.ink,flex:1,lineHeight:1.6}}>
                {termCardNotes[i]}
              </span>
              {/* The precision follows the size of the number, the same rule
                  the strip under the graph uses, so the two never disagree.
                  At a fixed one decimal place this row prints "0.0%" for the
                  x⁷ term while the note beside it on the same row reads
                  "error 0.5% → 0.016%". */}
              <motion.span key={i}
                initial={i===addedTerms-1?{scale:1.4,color:TXT(termColors[i], dark)}:{}}
                animate={{scale:1}}
                transition={{type:"spring",stiffness:300}}
                style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",
                  color:TXT(i===addedTerms-1?termColors[i]:pal.ink2, dark),
                  fontWeight:800,minWidth:66,textAlign:"right",display:"block"}}>
                {(errors[i]*100).toFixed(errors[i]<0.001?3:1)}%
              </motion.span>
            </motion.div>
          ))}
        </div>

        {addedTerms < 4 ? (<>
          {/* Why this next term? Show the logic before adding. The first
              term has no earlier error to correct, so the card starts at
              one and runs to three. */}
          {addedTerms>=1&&addedTerms<=3&&(
            <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
              style={{padding:"0.7rem 0.9rem",borderRadius:12,marginBottom:"0.7rem",
                background:dark?`${termColors[addedTerms]}18`:`${termColors[addedTerms]}0c`,
                borderTop: `1.5px solid ${termColors[addedTerms]}`, borderRight: `1.5px solid ${termColors[addedTerms]}`, borderBottom: `1.5px solid ${termColors[addedTerms]}`,
                borderLeft:`4px solid ${termColors[addedTerms]}`}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
                color:TXT(termColors[addedTerms], dark),fontWeight:700,textTransform:"uppercase",
                letterSpacing:"0.07em",marginBottom:"0.3rem"}}>why this term?</div>
              <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.8}}>
                {[null,
                  <>The next term is a cubic ax³. Its coefficient isn’t tuned to π/2 at all:
                    it’s <strong style={{color:TXT(termColors[1], dark)}}>−1/3! = −1/6</strong>.
                    The 1/3! is the part every function’s cubic term carries; the minus sign is
                    sine’s own, and it is the one that makes the signs alternate all the way down.
                    Plug it in anyway: (−1/6)·(π/2)³ = <strong style={{color:TXT(termColors[1], dark)}}>−0.6460</strong>,
                    pulling the estimate from 1.5708 down to 0.9248.
                    Result: error drops from <strong style={{color:TXT(termColors[1], dark)}}>57% → 7.5%</strong>.</>,
                  <>x − x³/6 = 0.9248, still 7.5% below 1.
                    The next term, <strong style={{color:TXT(termColors[2], dark)}}>+1/5! = +1/120</strong>, pushes back up:
                    (1/120)·(π/2)⁵ = <strong style={{color:TXT(termColors[2], dark)}}>+0.0797</strong>, landing at 1.0045.
                    Error: <strong style={{color:TXT(termColors[2], dark)}}>7.5% → 0.5%</strong>.</>,
                  <>Now 0.45% too high, a slight overshoot above 1.
                    A negative x⁷ term corrects it: <strong style={{color:TXT(termColors[3], dark)}}>−1/7! = −1/5040</strong>.
                    (−1/5040)·(π/2)⁷ = <strong style={{color:TXT(termColors[3], dark)}}>−0.0047</strong>, landing at 0.9998.
                    Pattern: each coefficient is ±1/n! for the next odd power, decided by the power itself and never by this point.
                    Error: <strong style={{color:TXT(termColors[3], dark)}}>0.45% → 0.016%</strong>.</>,
                ][addedTerms]}
              </div>
            </motion.div>
          )}
          {/* This one genuinely relabels itself on every press rather than
              disappearing, so it is a live control throughout and needs no
              done state: what it must not do is vanish, and it does not. */}
          <motion.button data-hold="" whileHover={{ y:-2, boxShadow:`0 8px 26px ${termColors[addedTerms]}66` }} whileTap={{scale:0.97}} onClick={addTerm}
            style={{width:"100%",padding:"0.9rem",
              background:termColors[addedTerms],border:"none",
              borderRadius:12,color:"#fff",fontSize:"1.12rem",fontWeight:700,cursor:"pointer",
              boxShadow:`0 6px 20px ${termColors[addedTerms]}44`,transition:"box-shadow 0.2s"}}>
            Add term {addedTerms+1}: {termLabels[addedTerms]} →
          </motion.button>
        </>
        ) : (
          <motion.div initial={{opacity:0,scale:0.9}} animate={{opacity:1,scale:1}}
            transition={{type:"spring",stiffness:260}}>
            {/* The add-term button has nothing left to add, so it cannot
                stay live; but removing it took 145px out of the page at the
                moment the payoff card arrived. The marker holds the row. */}
            <ContinueButton dark={dark} done color={pal.sage} label="All four terms added"/>
            <div style={{textAlign:"center",padding:"0.8rem",borderRadius:12,
              background:dark?"rgba(45,90,78,0.2)":"rgba(45,90,78,0.1)",
              border:`2px solid ${pal.sage}`,marginBottom:"0.9rem",
              boxShadow:dark?"0 4px 16px rgba(45,90,78,0.3)":"0 4px 16px rgba(45,90,78,0.15)"}}>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"2rem",
                color:pal.sageT,fontWeight:800,letterSpacing:"-0.015em"}}>Error: 0.016%</div>
              <div style={{fontSize:"1.2rem",color:pal.ink,marginTop:"0.25rem",fontWeight:500,lineHeight:1.5}}>
                you cannot tell it from sin(x) any more
              </div>
            </div>
            {/* Flavour `last`: the closing question of the slide, after all
                four terms have been added by hand. */}
            <ChallengeIntro dark={dark} accent={pal.warm} topic="Where −1/6 comes from" flavour="last"
              answered={mcqAns!==null}
              question={<div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",color:pal.ink,
                fontWeight:700,marginBottom:"0.8rem",lineHeight:1.55}}>
                Adding <span style={{color:pal.sageT}}>−x³/6</span> cut the error at{" "}
                <span style={{color:pal.warmT}}>x = π/2</span> from{" "}
                <span style={{color:pal.warmT}}>57%</span> to{" "}
                <span style={{color:pal.sageT}}>7.5%</span>, without being aimed at π/2 at all. So
                where does the <span style={{color:pal.sageT}}>−1/6</span> actually come from?
              </div>}/>
            {dealFinal.map((o,p)=>{ const opt=[
              "It’s 1/3! (factorial), the denominator Taylor’s formula puts under every function’s cubic term, whatever that function is",
              "It’s chosen arbitrarily to make the series converge faster",
              "It’s 1 divided by 3, the degree of the term",
            ][o]
              const sel=mcqAns===o, right=o===0
              const isCorrectPick=sel&&right, isWrongPick=sel&&!right
              const solvedQ=mcqAns===0
              const dimmed=solvedQ&&!sel
              const {hue,hueT,style}=optStyle({dark,i:p,isCorrectPick,isWrongPick,dimmed,locked:solvedQ})
              return <motion.button key={o} {...optAnim(p,isWrongPick,dimmed)}
                whileHover={!solvedQ?{y:-3,scale:1.02,boxShadow:`0 10px 24px ${hue}3d`}:{}}
                whileTap={!solvedQ?{scale:0.975}:{}} onClick={()=>pickFinal(o)}
                style={style}>
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",width:"clamp(30px, 8.4vw, 36px)",height:"clamp(30px, 8.4vw, 36px)",flexShrink:0,
              fontWeight:800,display:"flex",alignItems:"center",justifyContent:"center",borderRadius:12,
              background:isCorrectPick?pal.sageF:isWrongPick?"#A32D2D":`${hue}1f`,
              border:`1.5px solid ${isCorrectPick?pal.sage:isWrongPick?"#A32D2D":`${hue}80`}`,
              color:TXT((isCorrectPick||isWrongPick)?"#fff":hueT, dark)}}>
              {isCorrectPick?"✓":isWrongPick?"✗":String.fromCharCode(65+p)}
            </span>
            <span style={{minWidth:0}}>{opt}</span>
              </motion.button>
            })}
            {/* The hint names the move, lining each denominator up against
                its own degree. Printing 1/0!, −1/3!, +1/5!, −1/7! would be
                the answer rather than a nudge toward it. */}
            <HintButton dark={dark} accent={pal.warm}
              tip={<>A coefficient is fixed once and used everywhere, so anything that moves with x is not one.</>}
              hint={[
                <>Write the denominators out beside the degree they belong to: 1 on x, <strong>6</strong> on x³, <strong>120</strong> on x⁵.</>,
                <>Now ask what single operation turns 3 into 6 and 5 into 120. Multiply every whole number from 1 up to it: 1·2·3 is <strong>6</strong>, and 1·2·3·4·5 is <strong>120</strong>. It is written with an exclamation mark, so 3! and 5!.</>,
              ]}/>
            <AnimatePresence>
              {mcqAns!==null&&(
                <CoachReaction dark={dark} solved={mcqAns===0} reaction={finalReaction} wrongNote={finalNote}
                  takeaway={mcqAns===0 ? <>Fix every coefficient from the degree it sits on, at one single point, and the match spreads outward on its own. That is why nothing here ever had to look at π/2.</> : undefined}
                  explanation={mcqAns===0
                    ? <>
                        {/* THE DERIVATION BY DIFFERENTIATION IS GONE. It
                            printed c₃ = f⁽³⁾(0) / 3! and then differentiated
                            c₀ + c₁x + c₂x² + c₃x³ three times to show where
                            the 3! came from: a correct argument, and one
                            that needs Derivatives, six chapters further on
                            in the order the home page reads in. The
                            factorial reading below needs nothing but
                            multiplication. */}
                        <ExFormula dark={dark} accent={pal.warm} formula="x³ → 3! = 3·2·1 = 6"
                          caption={<>So the cubic term is −1/6 · x³, and the minus is the
                            alternating sign the pattern above already showed you.</>}/>
                        <ExNote dark={dark} accent={pal.warm} label="Why this is the point">
                          Nothing in that line ever mentions π/2. Yet (−1/6)·(π/2)³ = <strong>−0.6460</strong>,
                          which is exactly the correction that took the error from 57% down to 7.5%.
                        </ExNote>
                      </>
                    : "Nothing is shown before you commit. Reading the reasoning for an answer you have not chosen is reading, not thinking."}/>
              )}
            </AnimatePresence>
            {mcqAns===0&&<ContinueButton dark={dark} done={phase>=4} onClick={()=>setPhase(4)} color={pal.sage} label="What that buys"/>}
          </motion.div>
        )}
      </motion.div>
    </>)}

    {/* ── Phase 4: the payoff ──
        THIS TAIL WAS WRITTEN WHEN THE SLIDE CAME FIRST. It closed on "That’s
        what a polynomial is", which was the right line for an opening slide
        and is the wrong one here: the chapter defined a polynomial eight
        slides ago and the reader has been factoring them ever since. What is
        new on this slide is the other direction, so that is what closes it. */}
    {phase>=4&&(<>
      <motion.div initial={{opacity:0,y:-10}} animate={{opacity:1,y:0}} transition={{duration:0.35}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.9rem,7.2vw,2.3rem)",
          fontWeight:800,color:pal.ink,lineHeight:1.2,marginBottom:"0.5rem",
          letterSpacing:"-0.02em"}}>
          So sine was a polynomial<br/>
          <span style={{color:TXT(pal.sageT, dark)}}>all along.</span>
        </div>
        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75,marginBottom:"1rem"}}>
          Not approximately, and not as a trick. Four terms, and the gap between the two curves
          went from <b style={{color:TXT(pal.warmT, dark)}}>57%</b> to{" "}
          <b style={{color:TXT(pal.sageT, dark)}}>0.016%</b>. Add more and it keeps going down,
          for as long as you are willing to pay for the terms.
        </div>
      </motion.div>

      <div style={{display:"grid",gap:"0.6rem",marginBottom:"1rem",
        gridTemplateColumns:"repeat(auto-fit,minmax(min(230px, 100%), 1fr))"}}>
        {[[pal.sage, pal.sageT, "📱", "Your phone has no sine button",
           "It has no sine anything. Ask it for sin(1.2) and it adds up terms like these until the error is smaller than the screen can show, then stops. Same for cos, ln and √."],
          [pal.warm, pal.warmT, "🔧", "The coefficients are the engineering",
           "1, −1/6, 1/120, −1/5040. Nobody tuned them by hand, every one of them is one over a factorial, and every one buys a bend the term before it could not make."]
        ].map(([c,ct,icon,head,body])=>(
          <motion.div key={head} initial={{opacity:0,y:10}} whileInView={{opacity:1,y:0}}
            viewport={{once:true,amount:0.2}} transition={{type:"spring",stiffness:260,damping:26}}
            style={{minWidth:0,borderRadius:16,padding:"0.9rem 0.95rem",
              border:`2.5px solid ${c}`,background:dark?`${c}16`:`${c}0a`}}>
            <div style={{fontSize:"1.7rem",lineHeight:1,marginBottom:"0.3rem"}}>{icon}</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:800,
              color:TXT(ct, dark),lineHeight:1.25,marginBottom:"0.25rem"}}>{head}</div>
            <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.6}}>{body}</div>
          </motion.div>
        ))}
      </div>

      {/* THE HONEST LIMIT, ON ITS OWN. It used to ride at the end of the
          takeaway sentence, where a caveat that matters is read as a clause
          that does not. */}
      <div style={{borderRadius:16,padding:"0.95rem 1.05rem",marginBottom:"1rem",
        borderLeft:`5px solid ${pal.sand}`,background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
          letterSpacing:"0.1em",textTransform:"uppercase",color:TXT(pal.sandT, dark),
          marginBottom:"0.45rem"}}>and how far it reaches</div>
        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75}}>
          Not always everywhere. The series built at 0 for ln(1 + x) is worthless past{" "}
          <b style={{color:TXT(pal.sandT, dark)}}>x = 1</b> and says nothing at all beyond it.
          sin and eˣ happen to reach the whole line, which is exactly why they are the examples
          everybody shows you.
        </div>
      </div>

      <div className="kaus-cardx" style={{borderRadius:16,padding:"1.1rem 1.15rem",marginBottom:"0.9rem",
        border:`2.5px solid ${pal.sage}`,background:dark?`${pal.sage}16`:`${pal.sage}0b`}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.45rem,5.6vw,1.8rem)",
          fontWeight:800,color:pal.ink,lineHeight:1.35}}>
          A polynomial is the only thing a machine can actually compute:{" "}
          <span style={{color:TXT(pal.sageT, dark)}}>multiply, add, repeat</span>. Everything
          else it claims to know, it is faking with one of these.
        </div>
      </div>

      <motion.div initial={{opacity:0}} animate={{opacity:1}} transition={{delay:0.4}}>
        <LevelBadge dark={dark} label="sin and eˣ are not polynomials · a polynomial can fake either as closely as you ask · multiply, add, repeat"/>
        <Next dark={dark} onClick={next} label="Taking a fraction apart →"/>
      </motion.div>
    </>)}
  </>
}

// x³ − 500x², the honest version of "but what if the coefficient is huge".
// Two ordinary terms, a big number sitting on the lower power, and a
// crossover the reader can find by hand.
const END_OPTS = [
  {t:"x³, from some point onward and for good after that.",
   why:""},
  {t:"500x², because 500 is enormous and 1 is not.",
   why:<>True for a while, and the while is finite. The two are equal when x = 500, and
     out past that x³ is ahead and pulling away: at x = 1000 it is a billion against half
     a billion. The coefficient bought a head start, not the race.</>},
  {t:"Neither. They keep swapping places as x grows.",
   why:<>They swap once and then never again. The two are equal at x = 0 and then at
            x = 500, and after that every step out
     multiplies x³ by more than it multiplies 500x². A gap that only widens cannot
     close again.</>},
]

function PolySlide2({next, dark}) {
  const tally = useSlideTallies()
  const pal = P(dark)
  // Two interactive steps, each building one piece of the rule, with no
  // upfront explanation: observe, reason, then discover.
  // step 0: observe x², why do both ends go up?
  // step 1: observe x³, why do the ends go opposite ways?
  // phase 1: the summary of the rule just built
  // A THIRD STEP, −x², was taken out at Simone's request (the note is on
  // the stepData array below). The count was left behind in five places,
  // two of them reader-facing: Coach Pi opened with "Three graphs" and the
  // progress pill ended on "all three" with a denominator of 2.
  const [step, setStep] = useState(0)
  const [phase, setPhase] = useState(0) // 0=steps  1=summary
  const [endAns, setEndAns] = useState(null)
  // The right answer was written first and would have sat under A on every
  // reading of this slide. The deal moves where each option LANDS; endAns
  // keeps holding the source index, so the check below is untouched.
  const endDeal = useDeal(3)
  const [picks, setPicks] = useState({}) // step → chosen option index
  const [probed, setProbed] = useState({}) // step → the probe values tested
  const [reactions, setReactions] = useState({}) // step → Coach reaction line
  const [stepNotes, setStepNotes] = useState({})
  const correctRef = useRef(-1), wrongRef = useRef(-1)

  useEffect(()=>{
    if(phase===0) return piPresence("exploring", 8000)
    return ()=>piSilence()
  },[phase])

  const W=300, H=130
  const AXFS = 13.2            // renders at 0.929 at 360 -> 12.3px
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
      probeThen:<>both computed, now compare the two signs</>,
      title:"Look at x². What are the two ends doing?",
      // Flavour and bridge are per-step data, threaded into the banner
      // below, because one call site serves both examples. `trap` here:
      // every option opens with something true about x², and the clause that
      // fails is the one doing the explaining.
      flavour:"trap",
      // AND IN THE END THE BRIDGE WENT. Every version of it said, in other
      // words, what the question itself already says: the two ends are two
      // inputs of opposite sign, looked at far out. The question carries that
      // in its own first clause, so the line above it was the same sentence
      // twice, the second time in a smaller voice. Simone: "se erano inutili e
      // non dicevano nulla di rilevante ma solo qualcosa di ridondante ... li
      // eliminavamo e organizzavamo meglio lo spazio." The pill, then the
      // question, then the two probes.
      question:<>The middle of a curve says nothing about its ends, so <b style={{color:pal.sandT,fontWeight:800}}>the ends have to be looked at far out, in both directions</b>. Why must the two ends come out the same?</>,
      // The third option makes a growth claim that never mentions sign and
      // is false the moment it is tried on x³. An option about a vertical
      // axis of symmetry would be a defensible answer to why the two ends
      // match, which is what the correct option says too, and the question
      // would have two right answers. The explanation argues from x = ±10,
      // the values the probe buttons actually hand over, rather than from
      // numbers nobody has seen.
      opts:[
        "x² is always ≥ 0, so it can only go up on both sides",
        "The sign of x doesn’t affect the result: x² gives the same answer whether x is positive or negative",
        "x² grows faster the further out you go, and anything growing that fast has to head upward",
      ],
      correct:1,
      tip:"The ends are two inputs of opposite sign and enormous size. Whatever explains their match has to say what x² does to that sign, not where the outputs sit.",
      keep:<>An even power erases the sign of its input, so the far left and the far right become the same question.</>,
      wrongHint:"Positive, and growing fast, are both facts about the output. Neither mentions the one thing that differed between your probes. You put in 10 and −10, and the same number came back.",
      explain:<>
        <ExFacts dark={dark} accent={pal.sage} items={[
          { term:"x = 10", read:"gives 100, your probe far out to the right." },
          { term:"x = −10", read:"gives 100 as well, opposite input and identical output." },
        ]}/>
        <ExFormula dark={dark} accent={pal.sage} formula="(−x)² = x²"
          caption={<>The identity behind both probes. It holds for every x, not only the two you tested, which is why both ends rise together.</>}/>
      </>,
    },
    {
      degree:3, sign:1, scale:4, col:pal.warm, label:"x³",
      probeThen:<>both computed, now compare the two signs</>,
      // The title stands ABOVE the two probe buttons, so "the ends go
      // opposite ways" was the result of the probe printed before the
      // probe was taken. The reader is told which curve is up next and
      // nothing else; the question below, which they reach after probing,
      // is where the observation belongs.
      title:"Now x³. Same two numbers.",
      flavour:"work",
      // THE OLD BRIDGE GAVE THE ANSWER AWAY. "Watch one of the signs refuse
      // to follow" is the correct option, (−x)³ = −x³, said in words,
      // printed above the question in the one block a reader cannot skip.
      // This says that the two outputs differ, which the probes are about
      // to show anyway, and leaves why to the question.
      // THE SET-UP AND THE ASK ARE ONE BLOCK NOW. Simone: "uniscilo in
      // un'unica scritta compatta ... voglio che la compatti alla domanda e
      // che la scrivi come la stessa, cosi organizzi anche meglio lo
      // spazio." A fact the question runs on is part of the question.
      question:"x² sent both ends the same way. The same two numbers through x³ do not come back the same. Left goes down, right goes up: what causes that?",
      opts:[
        "The left half of the graph is the mirror image of the right half across the y-axis, so they must go opposite ways",
        "Cubing flips the sign: (−x)³ = −x³ for any x, so the left end and right end of the graph always pull in opposite directions",
        "Odd-degree polynomials always have at least one root, which forces the ends to separate",
      ],
      correct:1,
      tip:"Plain x also has a root at the origin and also runs off in two directions. Whatever you pick has to say something x³ does that plain x does not.",
      keep:<>An odd power keeps the sign of its input, so the two ends are forced into opposite directions.</>,
      wrongHint:"Plug in x=10: you get 1000. Now plug in x=−10. You get −1000. A y-axis mirror would have handed back 1000 again, the way x² does. This is a sign flip, not a mirror.",
      explain:<>
        <ExFormula dark={dark} accent={pal.warm} formula="(−x)³ = −x³"
          caption={<>Your two probes are this identity in numbers: 1000 at x = 10, and exactly −1000 at x = −10.</>}/>
        <ExNote dark={dark} accent={pal.warm} label="Why far out is the only place to look">
          The identity is true for <strong>every</strong> x, not just large ones. Large x is where
          the ends are, so it is the only place the picture can settle the question.
        </ExNote>
      </>,
    },
    // A THIRD EXAMPLE STOOD HERE: −x², and a question asking which of 3x²,
    // −x³ and −x⁴ puts both ends back up. Simone: "non serve che ripassi
    // le parabole, quello lo abbiamo già fatto nelle equazioni di secondo
    // grado, i primi due esempi ci stanno, ma poi vai avanti e spiega pure
    // qualcosa di utile e interessante." The one fact it carried that the
    // other two do not, that the SIZE of the leading coefficient changes
    // nothing, moved into the derivation below, where it is one line of a
    // argument instead of a whole third round.
  ]

  // One deal per example, built once. The examples are answered in the
  // same slide-visit, so a fixed order lets the shape of the right row be
  // learned from the first one. `picks[i]` holds the index in that step’s own
  // `opts` array, so the deal moves the position on screen and nothing else.
  const [stepDeals] = useState(() => stepData.map(st => {
    const idx = st.opts.map((_,k)=>k)
    for (let k=idx.length-1; k>0; k--) { const j=Math.floor(Math.random()*(k+1)); [idx[k],idx[j]]=[idx[j],idx[k]] }
    return idx
  }))
  // One line per step, read as STEP_STUCK[step]. The third one went with the
  // third example: it opened "the way you just did with −x²", and a reader
  // who never met −x² would have been sent back to something that is not
  // on the slide.
  const STEP_STUCK = [
    "Put 10 in, then put −10 in, and compare the two answers. An even power cannot tell the two apart, and there is nothing more to it.",
    "Put 10 in and then −10 in. 1000 and −1000 are not a reflection of each other, they are opposites, and that is a different kind of end.",
  ]
  function pick(i) {
    // Locks on the right answer only: a wrong pick and its reading stay up,
    // and the next pick replaces them.
    if(picks[step]===stepData[step].correct) return
    const right = i===stepData[step].correct
    // One line per example. A single string here fired on every example
    // alike, back when there were three of them, and on x³ it was simply
    // untrue.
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
      setStepNotes(n=>({...n,[step]:STEP_STUCK[step]}))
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
    const iProbed = probed[i] || {}
    const iBothProbed = iProbed[10]!==undefined && iProbed[-10]!==undefined
    const iAnswered = picks[i]===s.correct
    const iPts = makePts(s.degree, s.sign, s.scale)

    // A FINISHED CARD USED TO COLLAPSE TO ONE LINE, and that was two
    // mistakes in one. The slide asks the reader to notice what three
    // graphs have in common, and it was throwing each graph away as they
    // went: by the third there was nothing left to compare it against. And
    // the collapse fired on the same press as the reveal, so the document
    // lost about nine hundred pixels from ABOVE the reader at the exact
    // moment the seam was trying to put itself at the top of the screen.
    // The seam landed wherever the collapsing page left it. Simone, on
    // pressing "Next example": "non c'è alcun scroll up, il che è
    // fastidioso". Nothing collapses now; the page only grows downward, the
    // two graphs stay side by side down the slide, and the seam’s scroll
    // has a stable document to aim at.

    return (
      <motion.div key={`active-${i}`} initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} style={{marginBottom:"1rem"}}>
        {/* A CARD THAT OPENED ON A BARE GRAPH. Pressing "Next example" put
            the reader at the top of a new frame with a curve in it and no
            word anywhere saying which example this was or why it had been
            put in front of them; the sentence that framed it, "Now x³, same
            two numbers", sat UNDER the picture. Simone: "compare subito
            questo grafico senza quasi capirci niente e la domanda". The
            example announces itself first: which number it is, what is being
            changed from the one before, and only then the curve. */}
        <div style={{display:"flex",alignItems:"baseline",gap:"0.6rem",flexWrap:"wrap",
          marginBottom:"0.5rem"}}>
          <span style={{flexShrink:0,fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
            fontWeight:800,letterSpacing:"0.14em",textTransform:"uppercase",
            color:TXT(s.col, dark),
            background:dark?`${s.col}22`:`${s.col}14`,border:`1.5px solid ${s.col}66`,
            borderRadius:20,padding:"0.2rem 0.65rem"}}>
            Example {i+1} of {stepData.length}
          </span>
          <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:800,
            color:pal.ink,lineHeight:1.3,minWidth:0}}>{s.title}</span>
        </div>
        {/* Graph */}
        <motion.div key={`graph-${i}`}
          initial={{opacity:0,scale:0.96}} animate={{opacity:1,scale:1}}
          transition={{duration:0.35}}
          style={{background:dark?"#0a0906":"#f0ebe0",borderRadius:16,
            overflow:"hidden",marginBottom:"0.9rem",
            border:`2px solid ${s.col}55`,
            boxShadow:dark?"0 4px 24px rgba(0,0,0,0.4)":"0 4px 20px rgba(0,0,0,0.08)"}}>
          <svg role="img" aria-label={`A numbered frame with a chip in the top right reading ${
              s.label.replace("−","minus ").replace("²"," squared").replace("³"," cubed")
            }, and the curve of it drawn across the frame: ${
              s.degree%2===0
                ? (s.sign>0 ? "a bowl, falling to the origin and rising again, with both arms running off the top of the frame"
                            : "a dome, rising to the origin and falling again, with both arms running off the bottom of the frame")
                : (s.sign>0 ? "an S shape, flattening at the origin, running off the bottom of the frame on the left and off the top on the right"
                            : "an S shape, flattening at the origin, running off the top of the frame on the left and off the bottom on the right")
            }.`}
            viewBox={`0 0 ${W} ${H}`} width="100%">
            {/* Driven by the SAME two scales as the curve and the numbered
                Axes below, or the grid lies about where the numbers are.
                Across: W/7 per x-unit, so v = ±2 lands on the ticks marked
                2. Down: the y ticks are ±5 at scale 8 and ±10 at scale 4,
                both of which are 40px from the axis, which is what v*20
                gives at v = ±2. */}
            {[-2,0,2].map(v=>(
              <g key={v}>
                <line x1={W/2+v*(W/7)} y1={0} x2={W/2+v*(W/7)} y2={H}
                  stroke={dark?"#1a1714":"#e8e4da"} strokeWidth={1}/>
                <line x1={0} y1={H/2+v*20} x2={W} y2={H/2+v*20}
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
            <Axes ox={W/2} oy={H/2} W={W} H={H} sx={W/7} sy={s.scale} dark={dark} fontSize={AXFS} minPx={28} part="lines"/>
            {iPts.length>1&&(
              <motion.polyline key={`${i}`}
                initial={{opacity:0,pathLength:0}} animate={{opacity:1,pathLength:1}}
                transition={{duration:0.7,ease:"easeOut"}}
                points={iPts.join(' ')} fill="none"
                stroke={s.col} strokeWidth={2.5} strokeLinecap="round"/>
            )}
            {/* The curve’s own equation is what the picture is of, so it is
                a chip at 24px, the largest thing in the frame, rather than a
                13px corner tag. */}
            {/* The chip is drawn after the curve, but its fill is a 9% tint
                of its own hue, so the curve came straight through it and
                through the equation inside. A chip is a surface: the panel’s
                own colour goes down first, opaque, and the tint sits on that
                the way it was meant to. */}
            {/* The chip is opaque, so it has to sit where the curve is not.
                x² and x³ both climb through the top right, and −x² leaves
                the top right empty, so the chip goes left for the two
                upward curves and right for the downward one. */}
            {(()=>{ const chipX = s.sign>0 ? 8 : W-96; return (<>
              <rect x={chipX} y={6} width={88} height={32} rx={9}
                fill={dark?"#0a0906":"#f0ebe0"}/>
              <rect x={chipX} y={6} width={88} height={32} rx={9}
                fill={dark?`${s.col}2e`:`${s.col}18`} stroke={s.col} strokeWidth={1.5}/>
              {/* Large type gets a 3:1 allowance rather than 4.5:1, and
                  this chip clears that, but the chapter holds one standard
                  for type and this is the only label in it that was reading
                  the raw hue. */}
              <text x={chipX+44} y={29} fontSize={24} textAnchor="middle"
                fontFamily="Fraunces" fill={TXT(s.col, dark)} fontWeight="bold">
                {s.label}
              </text>
            </>)})()}
            {/* The numbers go on last: an SVG has no z-index, so drawn
                where the axes are they end up under the curve. */}
            <Axes ox={W/2} oy={H/2} W={W} H={H} sx={W/7} sy={s.scale} dark={dark} bg={dark?"#0a0906":"#f0ebe0"} fontSize={AXFS} minPx={28} part="labels"/>
          </svg>
        </motion.div>

        {/* Everything from the banner down sits inside the arena panel, so
            the graph above reads as the lesson and the tinted, glowing block
            below it reads as the test. */}
        <Arena dark={dark} col={s.col}>
        {/* The title moved to the head of the card, above the graph, so it
            is not printed a second time here. */}
        <motion.div key={`title-${i}`}
          initial={{opacity:0,y:4}} animate={{opacity:1,y:0}} transition={{delay:0.2}}>
          {/* The label names the thing being decided, and the coach carries
              the per-question pointer. A label such as "Example 1 of 3" says
              where the reader is, not what the question is about. */}
          <ChallengeIntro dark={dark} accent={s.col} topic={`What ${s.label} does to the ends`}
            flavour={s.flavour}            answered={picks[i]!==undefined}
            question={<QPrompt dark={dark} col={s.col}>{s.question}</QPrompt>}/>
        </motion.div>

        {/* Try it first: compute the value at x=10 and x=−10 by hand.
            The panel used to unmount the instant the SECOND value was
            computed, because the options were gated on !iBothProbed and this
            on !iBothProbed too. So the reader tapped, the number they had
            just asked for appeared and was swept off the screen in the same
            frame, and they were looking at four options instead. Both
            readings now stay put: they are the evidence the question is
            about, and the options open underneath them. */}
        {/* THE PROBES STAY. They are the two numbers the question is about,
            and they were being deleted at the moment the question was
            settled, which is the moment they finally mean something. */}
        {(
          <motion.div key={`probe-${i}`}
            initial={{opacity:0,y:6}} animate={{opacity:1,y:0}} transition={{delay:0.3}}
            style={{background:dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.03)",
              border:`1.5px solid ${s.col}55`,borderRadius:12,padding:"0.9rem 1rem",marginBottom:"0.7rem"}}>
            {/* The instruction is a pill: the buttons below already say "tap
                to compute" on their own face. */}
            <div style={{display:"flex",alignItems:"center",gap:"0.5rem",marginBottom:"0.75rem",
              flexWrap:"wrap"}}>
              <CuePill dark={dark} col={s.col} done={iBothProbed} doneLabel="Both tested">Test both</CuePill>
              <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink}}>
                {iBothProbed ? s.probeThen : <>compute {s.label} at each</>}
              </span>
            </div>
            <div style={{display:"flex",gap:"0.6rem",flexWrap:"wrap"}}>
              {[10,-10].map(x=>{
                const done = iProbed[x]!==undefined
                return <motion.button key={x} whileHover={!done?{scale:1.05,y:-1}:{}} whileTap={{scale:0.95}}
                  onClick={()=>probeVal(i,x)}
                  style={{flex:"1 1 130px",padding:"0.75rem 0.6rem",borderRadius:12,cursor:done?"default":"pointer",
                    textAlign:"center",border:`2px solid ${done?s.col:pal.bdr}`,
                    background:done?dark?`${s.col}20`:`${s.col}12`:dark?"rgba(255,255,255,0.03)":"rgba(0,0,0,0.02)"}}>
                  {/* The two probe buttons read "x = 10" and "x = −10", and
                      the second one printed a raw hyphen while the axis
                      three inches above it, and the result underneath,
                      both print a true minus. */}
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,color:pal.ink2}}>x = {num(x)}</div>
                  <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:800,
                    color:TXT(done?s.col:pal.ink, dark),marginTop:"0.25rem"}}>
                    {done ? `${s.label} = ${num(iProbed[x], {dp:0})}` : "tap to compute"}
                  </div>
                </motion.button>
              })}
            </div>
          </motion.div>
        )}

        {/* THE ANSWER VANISHED THE INSTANT IT WAS RIGHT, and that caused
            both of the things Simone reported on this card. The option row
            was gated on !iAnswered, so getting it right unmounted the
            question, the four options and the button still under the
            reader’s finger. The reveal anchor then found no control where
            the press had been, took its "consumed by what it revealed"
            branch, and scrolled to the topmost new node on the page: 1373px
            upward, measured. And the reader lost their own answer.
            `optStyle` has carried a `locked` state and a `dimmed` state
            since it was written, for exactly this; the gate was what kept
            them dead. The row stays, locked, with the tick on the option
            that was chosen. */}
        {iBothProbed&&(
          <motion.div key={`opts-${i}`}
            initial={{opacity:0,y:6}} animate={{opacity:1,y:0}} transition={{duration:0.3}}>
            <div style={OPT_GRID}>
            {(stepDeals[i]||[]).map((oi,pp)=>{
              const opt=s.opts[oi]
              const sel=picks[i]===oi, right=oi===s.correct
              const isCorrectPick=sel&&right, isWrongPick=sel&&!right
              const dimmed=iAnswered&&!sel
              const {hue,hueT,style}=optStyle({dark,i:pp,isCorrectPick,isWrongPick,dimmed,locked:iAnswered})
              return <motion.button key={oi} {...optAnim(pp,isWrongPick,dimmed)}
                whileHover={!iAnswered?{y:-3,scale:1.02,boxShadow:`0 10px 24px ${hue}3d`}:{}}
                whileTap={!iAnswered?{scale:0.975}:{}} onClick={()=>pick(oi)}
                style={style}>
                <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",width:"clamp(30px, 8.4vw, 36px)",height:"clamp(30px, 8.4vw, 36px)",flexShrink:0,
                  fontWeight:800,display:"flex",alignItems:"center",justifyContent:"center",borderRadius:12,
                  background:isCorrectPick?pal.sageF:isWrongPick?"#A32D2D":`${hue}1f`,
                  border:`1.5px solid ${isCorrectPick?pal.sage:isWrongPick?"#A32D2D":`${hue}80`}`,
                  color:TXT((isCorrectPick||isWrongPick)?"#fff":hueT, dark)}}>
                  {isCorrectPick?"✓":isWrongPick?"✗":String.fromCharCode(65+pp)}
                </span>
                <span style={{minWidth:0}}>{opt}</span>
              </motion.button>
            })}
            </div>
            {/* Each step’s pointer waits under its own options, as a hint
                the reader opens if they want it, rather than being said
                over the question by a second voice. */}
            <HintButton dark={dark} accent={s.col} tip={s.tip}/>
            {/* Every step carries a `wrongHint` written to catch the exact
                slip its own options invite, and this is where it is read. A
                wrong pick is the one place on this slide where a learner is
                stuck, so that is where the per-step pointer belongs. */}
            {picks[i]!==undefined&&!iAnswered&&(
              <CoachReaction dark={dark} solved={false} reaction={reactions[i]} wrongNote={stepNotes[i]}
                explanation={s.wrongHint||"Nothing is shown before you commit. Reading the reasoning for an answer you have not chosen is reading, not thinking."}/>
            )}
          </motion.div>
        )}

        {/* Correct reveal: shows why, and stays visible once answered */}
        {iAnswered&&(
          <motion.div initial={{opacity:0,y:8,scale:0.97}} animate={{opacity:1,y:0,scale:1}}
            transition={{type:"spring",stiffness:280,damping:18}}
            style={{borderRadius:12,overflow:"hidden",
              boxShadow:dark?`0 4px 20px ${s.col}44`:`0 4px 16px ${s.col}22`}}>
            {/* The header used to carry the whole correct option, a
                two-line sentence set in white on a saturated bar. Long prose
                reversed out of a strong colour is the hardest thing on the
                page to read, and it was also the only slide in the app that
                announced its answer that way. The bar now says one word, and
                the sentence sits in the body with the explanation, in ink,
                the way every other slide does it. */}
            <div style={{background:whiteOn(s.col),padding:"0.6rem 1.1rem",
              fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",lineHeight:1.4,
              letterSpacing:"0.12em",textTransform:"uppercase",
              color:"#fff",fontWeight:800}}>
              ✓ Correct
            </div>
            <div className="kaus-cardx" style={{padding:"0.9rem 1.1rem",
              background:dark?"rgba(20,16,12,0.85)":"rgba(255,252,245,0.97)",
              borderRight: `1.5px solid ${s.col}`, borderBottom: `1.5px solid ${s.col}`, borderLeft: `1.5px solid ${s.col}`,borderTop:"none"}}>
              {/* THE ANSWER WAS PRINTED TWICE, FOUR PIXELS APART. The
                  option row stays mounted after it is answered, with the
                  chosen option ticked and set in bold, and this panel then
                  repeated that same twenty-word sentence as its opening
                  line. One of the two had to go, and it is this one: the
                  reader can see what they picked, and what this panel is
                  for is why it is right. */}
              <CoachReaction dark={dark} solved reaction={reactions[i]} explanation={s.explain}
                takeaway={s.keep}
                style={{margin:0,border:"none",background:"transparent",padding:0}}/>
            </div>
            {i < stepData.length-1 ? (
              <ContinueButton dark={dark} done={step>i} onClick={()=>setStep(s2=>s2+1)} color={s.col} label="Next example"/>
            ) : (
              <ContinueButton dark={dark} done={phase>=1} onClick={()=>setPhase(1)} color={s.col} label="The full rule"/>
            )}
          </motion.div>
        )}
        </Arena>
      </motion.div>
    )
  }


  // Every wrong answer on this slide used to draw a line from one shared
  // pool, so it said the same thing whatever had been missed. Pi now
  // arrives with the hint for the question actually in front of the
  // reader.

  return <>
    {/* The coach line is one sentence, with no preamble. */}
    <SlideIntro dark={dark} beats={[
      { mood:"exploring", eyebrow:"Coach Pi",
        text:"Two graphs, no formulas. Tell me what the ends are doing." },
    ]}/>
    <motion.div initial={{opacity:0,y:-10}} animate={{opacity:1,y:0}} transition={{duration:0.4}}>
      <SlideEyebrow dark={dark} color={pal.sage}>End Behaviour</SlideEyebrow>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.68rem,6.9vw,2.16rem)",fontWeight:800,letterSpacing:"-0.015em",
        color:pal.ink,lineHeight:1.25,marginBottom:"0.6rem"}}>
        {/* "THE SHAPE TELLS YOU EVERYTHING ABOUT THE ENDS" names the wrong
            thing. The slide teaches that the degree and the leading
            coefficient decide both ends, and says so in its own lead: two
            of the numbers in front of you decide which, and the middle of
            the curve has no say in it at all. The shape is what gets
            decided, not what does the deciding. */}
        Two numbers decide{" "}<em style={{color:pal.sageT}}>both</em>{" "}ends, and the middle has no say.
      </div>
    </motion.div>

    {/* THE THREAD: one quiet line saying where the reader has just come from.
        Every chapter wears the same shape for it, so it reads as a hand-off
        rather than as the first sentence of the lesson. */}
    <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.24rem,4vw,1.34rem)",
      fontWeight:500,color:pal.ink,lineHeight:1.6,
      marginTop:"0.75rem",marginBottom:"1rem",
      padding:"0.85rem 1rem",borderRadius:14,
      borderLeft:`5px solid ${pal.sand}`,
      background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>
      The last slide let you count a curve’s bends. It said nothing about where the curve finally
      goes, and that is the half you can read off without plotting a single point.
    </div>
    <motion.div initial={{opacity:0,x:-16}} animate={{opacity:1,x:0}} transition={{delay:0.2,duration:0.5}}
      style={{borderLeft:`4px solid ${pal.sage}`,paddingLeft:"0.9rem",marginBottom:"0.9rem"}}>
      <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.7}}>
        {/* The count lives in the pill and the claim keeps the sentence.
            Ending the claim with a promise to work it out one example at a
            time only repeats the progress bar and the two cards below. */}
        {/* THE ANSWER USED TO BE HERE, in the sentence that opens the
            slide: "two things decide it, the degree and the sign of the
            leading coefficient". The two examples below are built to let a
            reader find exactly that, and a reader who has already been told
            is only checking somebody else's claim. The question goes here
            instead, and the two things get named at the bottom, where they
            have been earned. */}
        A polynomial wanders as much as it likes in the middle; go far enough out in either
        direction, though, and it stops being complicated: it either climbs away for good or
        falls away for good. Two of the numbers in front of you decide which, and the middle
        of the curve has no say in it at all.
      </div>
      <CuePill dark={dark} col={pal.sage} style={{marginTop:"0.55rem"}}
        done={phase>=1} doneLabel="Both worked">One at a time</CuePill>
    </motion.div>

    {/* THE THREE EXAMPLES USED TO VANISH when the rule opened. Unmounting a
        tall stretch of a page shortens the document above the reader’s eye,
        so everything below jumps up to fill the gap and one button press
        reads as being thrown somewhere else. They stay where they are. The
        rule is appended underneath, which is where the reader already is. */}
    <>
      {/* Progress */}
      <div style={{display:"flex",gap:"0.4rem",marginBottom:"0.9rem",alignItems:"center"}}>
        {stepData.map((s,i)=>(
          <div key={i} style={{flex:1,height:4,borderRadius:2,
            background:(i<step||phase>=1)?pal.sage:i===step?`${pal.sage}44`:pal.bdr,
            transition:"background 0.4s"}}/>
        ))}
        <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
          color:pal.ink2,marginLeft:"0.3rem"}}>
          {phase>=1?"both":`${step+1}/${stepData.length}`}</span>
      </div>

      {stepData.slice(0, step+1).map((_,i)=>renderStepCard(i))}
    </>

    {/* Summary */}
    {phase>=1&&(
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}>
        {/* THE DERIVATION WAS FOUR CARDS OF PROSE. Each one was correct and
            the four together were a wall: no picture, no control, no
            question, no coach, on the one stretch of the chapter that has
            to persuade. Simone: "tutto questo testo non è interessante, è
            privo di cose come grafici, domande, playground o il coach per
            intrattenere l'utente, non rimarrà mai incollato a questa parte".
            The argument is the same argument. It is driven now: the reader
            walks x outward and watches the three terms' shares of the total
            move, the coach says what is happening at each stop, a question
            tests the one thing the picture could be misread as, and the
            algebra at the end is wired to the same x so the bracket is seen
            walking to −3 rather than asserted to. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.85rem",
          color:pal.ink,fontWeight:800,marginBottom:"0.3rem",letterSpacing:"-0.015em"}}>
          Why only the top term gets a vote
        </div>
        {/* THE REASON, IN ONE SENTENCE, BEFORE ANY MACHINERY. The slide used
            to open this stretch with "walk x outward and watch who is left",
            which sends the reader into a playground to deduce the claim
            themselves and then leaves the playground doing all the arguing.
            Simone: "così mi stai dimostrando solo che un numero elevato ad
            una potenza alta vale di più ... se mi vuoi spiegare realmente
            ciò, basta una frase chiara". So the sentence is here, first, and
            the playground underneath is what makes it believable rather than
            what has to carry it. */}
        <div className="kaus-cardx" style={{borderRadius:12,padding:"1rem 1.1rem",marginBottom:"1rem",
          borderLeft:`5px solid ${pal.sage}`,
          background:dark?`${pal.sage}18`:`${pal.sage}0d`}}>
          <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.7}}>
            The ends are a question about <b style={{fontWeight:800}}>huge x</b>, and out there
            the term with the <b style={{color:TXT(pal.sage, dark),fontWeight:800}}>highest
            power wins every time</b>, because <b style={{fontWeight:800}}>its lead keeps
            growing while the others stay the size they are</b>. The coefficients cannot
            change that. They are fixed numbers; a power is not.
          </div>
          <div style={{fontSize:"1.2rem",color:pal.ink2,lineHeight:1.6,marginTop:"0.6rem"}}>
            Below is why it is true, on{" "}
            <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontWeight:800,
              color:TXT(pal.sage, dark)}}>−3x⁴ + 2x − 7</span>, in one line of algebra.
          </div>
        </div>

        {/* ── THE ALGEBRA, WHICH IS THE WHOLE ARGUMENT ──────────────
            This stretch used to be driven by a playground: seven stops for
            x, three bars showing each term's share of the total, and a
            coach line per stop. Simone: "non serve questo playground per
            dimostrare che le potenze più alte crescono più in fretta,
            rischi solo di confondere chi non ha chiaro cosa sta succedendo
            e cosa stai cercando di spiegargli con ciò." He is right, and
            the reason is that the playground was arguing from a handful of
            x values for a claim about all of them. What settles it is one
            line of algebra, so the algebra is what the page shows now, laid
            out term by term with the reason for every step rather than
            printed finished. */}
        <div className="kaus-cardx" style={{borderRadius:16,padding:"1.1rem 1.15rem",marginBottom:"1rem",
          border:`2px solid ${pal.sage}`,background:dark?`${pal.sage}16`:`${pal.sage}0a`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
            letterSpacing:"0.14em",textTransform:"uppercase",color:TXT(pal.sage, dark),
            marginBottom:"0.45rem"}}>How you prove it for every x at once</div>
          <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.72,marginBottom:"0.8rem"}}>
            Putting in bigger and bigger numbers never finishes, because there is always a
            bigger one. So instead of testing x, <b style={{fontWeight:800}}>take the top
            power out of every term</b> and look at what is left. One line, and it covers
            every x there is.
          </div>

          {/* STEP 1: every term rewritten as x⁴ times something. This is the
              step that was missing. The finished factorisation used to
              appear in one jump, and a reader who could not perform that
              jump had no way back into the argument. */}
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
            letterSpacing:"0.12em",textTransform:"uppercase",color:pal.ink2,
            marginBottom:"0.4rem"}}>one · write each term as x⁴ times something</div>
          <div style={{display:"grid",gap:"0.3rem",marginBottom:"0.85rem"}}>
            {[["−3x⁴", "x⁴ · (−3)", "already x⁴ times a number"],
              ["+2x",  "x⁴ · (2/x³)", "because x⁴ · 2/x³ gives back 2x"],
              ["−7",   "x⁴ · (−7/x⁴)", "because x⁴ · 7/x⁴ gives back 7"]].map(([a,b,why])=>(
              <div key={a} style={{display:"grid",alignItems:"baseline",gap:"0.2rem 0.6rem",
                gridTemplateColumns:"minmax(52px,auto) auto 1fr",
                padding:"0.45rem 0.6rem",borderRadius:12,
                background:dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.028)"}}>
                <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
                  fontWeight:800,color:pal.ink}}>{a}</span>
                <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
                  fontWeight:800,color:TXT(pal.sage, dark),whiteSpace:"nowrap"}}>= {b}</span>
                <span style={{gridColumn:"1 / -1",fontSize:"1.12rem",color:pal.ink2,
                  lineHeight:1.5}}>{why}</span>
              </div>
            ))}
          </div>

          {/* STEP 2: the common factor comes out front. */}
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
            letterSpacing:"0.12em",textTransform:"uppercase",color:pal.ink2,
            marginBottom:"0.4rem"}}>two · every term has x⁴ in it, so pull it out</div>
          <div style={{textAlign:"center",padding:"0.25rem 0 0.75rem"}}>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.22rem,5vw,1.7rem)",
              fontWeight:800,color:pal.ink,lineHeight:1.45,letterSpacing:"-0.015em"}}>
              −3x⁴ + 2x − 7 = <span style={{color:TXT(pal.sage, dark)}}>x⁴</span>
              <span style={{color:pal.ink2}}>(</span>
              <span style={{color:TXT(pal.warm, dark)}}>−3 + 2/x³ − 7/x⁴</span>
              <span style={{color:pal.ink2}}>)</span>
            </div>
          </div>

          {/* STEP 3: what the two halves are for. The point of factoring is
              that it splits the expression into the part that grows and the
              part that settles, and that is the sentence the old version
              never said out loud. */}
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
            letterSpacing:"0.12em",textTransform:"uppercase",color:pal.ink2,
            marginBottom:"0.4rem"}}>three · and that is why it was worth doing</div>
          <div style={{display:"grid",gap:"0.5rem",marginBottom:"0.8rem",
            gridTemplateColumns:"repeat(auto-fit,minmax(min(225px,100%),1fr))"}}>
            <div style={{borderRadius:12,padding:"0.75rem 0.85rem",
              border:`2px solid ${pal.sage}`,background:dark?`${pal.sage}12`:`${pal.sage}08`}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:800,
                color:TXT(pal.sage, dark),marginBottom:"0.25rem"}}>x⁴ · the part that grows</div>
              <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.62}}>
                Nothing stops it and nothing competes with it. It is the only growing thing
                left in the expression.
              </div>
            </div>
            <div style={{borderRadius:12,padding:"0.75rem 0.85rem",
              border:`2px solid ${pal.warm}`,background:dark?`${pal.warm}12`:`${pal.warm}08`}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:800,
                color:TXT(pal.warmT, dark),marginBottom:"0.25rem"}}>( ) · the part that settles</div>
              <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.62}}>
                Every term in here except the first has x <b>underneath</b> it, and a fixed
                number over a growing power shrinks towards nothing.
              </div>
            </div>
          </div>
          <div style={{display:"grid",gap:"0.25rem",marginBottom:"0.75rem"}}>
            {[["x = 10", "−3 + 0.002 − 0.0007", "= −2.9987"],
              /* 7/x⁴ at x = 100 is 7/100,000,000, which is 0.00000007 and not
                 0.0000007: the printed value was ten times too big, and it is
                 the one term on this card a reader might count the zeros of. */
              ["x = 100", "−3 + 0.000002 − 0.00000007", "= −2.999998"],
              ["x = 1000", "−3 + 0.000000002 − …", "= −3.000000"]].map(([at,sum,val])=>(
              <div key={at} style={{display:"flex",flexWrap:"wrap",alignItems:"baseline",
                gap:"0.2rem 0.6rem",padding:"0.4rem 0.6rem",borderRadius:12,
                background:dark?`${pal.warm}12`:`${pal.warm}0a`}}>
                <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",
                  fontWeight:700,color:pal.ink2,minWidth:76}}>{at}</span>
                <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",
                  color:pal.ink2,minWidth:0,flex:"1 1 auto"}}>{sum}</span>
                <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
                  fontWeight:800,color:TXT(pal.warmT, dark)}}>{val}</span>
              </div>
            ))}
          </div>
          <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.72}}>
            The bracket walks to <b style={{color:TXT(pal.warmT, dark),fontWeight:800}}>−3</b>{" "}
            and stops there. So far out the polynomial is{" "}
            <b style={{color:TXT(pal.sage, dark),fontWeight:800}}>−3x⁴</b> and a vanishing
            remainder: the <b style={{fontWeight:800}}>degree</b> and the{" "}
            <b style={{fontWeight:800}}>leading sign</b> are the only two things that survived.
          </div>
        </div>

        {/* ── THE QUESTION, which is the objection a reader actually has ──
            It used to be "change the +2x into +2,000,000x, what happens to
            the ends". Simone: "chi non ha dimestichezza con ciò rischia di
            finire spaesato e dire, ma ora che vuol dire questo con quello
            di cui stavamo parlando prima". The worry underneath it is a
            real one and worth asking, but editing a coefficient into
            something absurd is not how a reader meets it. They meet it as
            two ordinary terms where the big number is on the lower power,
            so that is how it is asked. */}
        <Arena dark={dark} col={pal.warm}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:800,
            color:pal.ink,lineHeight:1.35,marginBottom:"0.3rem"}}>
            But what if the big number is not on top?
          </div>
          <div style={{borderLeft:`4px solid ${pal.warm}`,paddingLeft:"0.9rem",
            marginBottom:"0.85rem"}}>
            <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.65}}>
              Take <b style={{color:TXT(pal.warmT, dark),fontWeight:800}}>x³ − 500x²</b>. Far
              out to the right, which of the two terms is the bigger one?
            </div>
          </div>
          <div style={{display:"grid",gap:"0.5rem",marginBottom:"0.3rem",
            gridTemplateColumns:"repeat(auto-fit,minmax(min(260px,100%),1fr))"}}>
            {endDeal.map((o,pos)=>{
              const picked = endAns===o
              const solved = endAns===0
              const {style} = optStyle({dark, i:pos,
                isCorrectPick: picked && o===0,
                isWrongPick: picked && o!==0,
                dimmed: solved && o!==0, locked: solved})
              return (
                <motion.button key={o} {...optAnim(pos, picked && o!==0, solved && o!==0)}
                  onClick={()=>{ if(endAns===0) return
                    setEndAns(o); tally.mark("endbig", o===0)
                    playSound(o===0?"discover":"wrong") }}
                  style={style}>
                  {/* ✓ and ✗, like every other question in the chapter.
                      This one printed a bare letter whatever happened, so
                      the one card the reader had got right looked the same
                      as the ones they had not touched. */}
                  <span style={{flexShrink:0,fontFamily:"'DM Mono',monospace",fontWeight:800,
                    fontSize:"1.03rem",opacity:(picked||solved)?1:0.75}}>
                    {picked && o===0 ? "✓" : picked ? "✗" : "ABC"[pos]}
                  </span>
                  <span style={{minWidth:0}}>{END_OPTS[o].t}</span>
                </motion.button>
              )
            })}
          </div>
          {endAns!==null && endAns!==0 && (
            <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
              style={{marginTop:"0.7rem",padding:"0.9rem 1rem",borderRadius:12,
                border:"2px solid #A32D2D",
                background:dark?"rgba(163,45,45,0.15)":"rgba(163,45,45,0.1)"}}>
              <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.7}}>{END_OPTS[endAns].why}</div>
              <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.7,marginTop:"0.5rem"}}>
                Card is still open. Go again.
              </div>
            </motion.div>
          )}
          {endAns===0 && (
            <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
              style={{marginTop:"0.7rem",padding:"0.95rem 1rem",borderRadius:12,
                border:`2px solid ${pal.sage}`,
                background:dark?`${pal.sage}18`:`${pal.sage}0d`}}>
              <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.7}}>
                Factor it the same way and the answer is written down:{" "}
                <b style={{fontFamily:"'DM Mono',monospace",color:TXT(pal.sage, dark)}}>
                x³ − 500x² = x³(1 − 500/x)</b>. The 500 sits over a growing x, so it shrinks
                like any other number does. A coefficient buys a head start. A power keeps
                on earning.
              </div>
            </motion.div>
          )}
        </Arena>

        {/* NOTHING BELOW AN OPEN QUESTION. What comes after the question
            waits for it, and what was already open stays open. */}
        {endAns===0 && (<>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.85rem",
          color:pal.ink,fontWeight:800,marginBottom:"0.3rem",letterSpacing:"-0.015em"}}>
          So, two questions in order
        </div>
        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.7,marginBottom:"0.85rem"}}>
          Those two survivors are two questions, and asking them in this order settles any
          polynomial you will ever meet.
        </div>

        <div style={{display:"grid",
          gridTemplateColumns:"repeat(auto-fit,minmax(min(225px, 100%), 1fr))",
          gap:"0.65rem",marginBottom:"0.9rem"}}>
          <div style={{borderRadius:12,padding:"1rem 1.05rem",
            border:`2px solid ${pal.warm}`,background:dark?`${pal.warm}14`:`${pal.warm}09`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
              letterSpacing:"0.1em",textTransform:"uppercase",color:TXT(pal.warm, dark),
              marginBottom:"0.3rem"}}>First</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:800,
              color:pal.ink,lineHeight:1.25,marginBottom:"0.4rem"}}>
              Is the leading sign <span style={{color:TXT(pal.warm, dark)}}>plus or minus</span>?
            </div>
            <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.6}}>
              That fixes the <b style={{fontWeight:800}}>right-hand end</b>, on its own. Plus and
              it rises, minus and it falls.
            </div>
          </div>
          <div style={{borderRadius:12,padding:"1rem 1.05rem",
            border:`2px solid ${pal.sage}`,background:dark?`${pal.sage}14`:`${pal.sage}09`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
              letterSpacing:"0.1em",textTransform:"uppercase",color:TXT(pal.sage, dark),
              marginBottom:"0.3rem"}}>Then</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:800,
              color:pal.ink,lineHeight:1.25,marginBottom:"0.4rem"}}>
              Is the degree <span style={{color:TXT(pal.sage, dark)}}>even or odd</span>?
            </div>
            <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.6}}>
              Even, and the <b style={{fontWeight:800}}>left end copies</b> the right, because an
              even power erases the minus on x. Odd, and it does the{" "}
              <b style={{fontWeight:800}}>opposite</b>, because an odd power keeps it.
            </div>
          </div>
        </div>

        <div style={{borderLeft:`5px solid ${pal.sand}`,paddingLeft:"1.1rem",
          marginBottom:"1rem"}}>
          <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.7,fontWeight:600}}>
            Two questions, and you never have to remember a single case. Work out the right end,
            then copy it or mirror it. That is end behaviour, start to finish.
          </div>
        </div>
        <LevelBadge dark={dark} label="Degree + leading sign → end behaviour"/>
        <Next dark={dark} onClick={next} label="Spend a degree on a root →"/>
        </>)}
      </motion.div>
    )}
  </>
}

function PolySlide3({next, dark}) {
  const tally = useSlideTallies()
  const pal = P(dark)
  const deal = useDeal(3)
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
  const [mcqNote, setMcqNote] = useState("")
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
    // Locks on the RIGHT answer only. The guard used to be "answered at
    // all", and the wrong pick was wiped after 900ms, which is what
    // unlocked it. Keeping the wrong pick on screen without changing the
    // guard would have locked the reader out of their own question, so
    // the two go together: the mistake and its reading stay up, and the
    // next pick replaces them.
    if(mcqAns===0) return
    setMcqAns(i)
    tally.mark("mcq", i===0)
    if(i===0) {
      playSound("discover")
      setMcqReaction(randomVariant(CORRECT_LINES, mcqCorrectRef))
      // No auto-advance: the ContinueButton below moves to phase 3.
    } else {
      playSound("wrong")
      setMcqReaction(randomVariant(POLY_WRONG_LINES, mcqWrongRef))
      // Option 1 asks for arithmetic that is not needed; option 2 invents
      // a rule about roots sitting between roots. Different mistakes.
      setMcqNote(i===1
        ? "You can work out p(1.5), and it is 0.375, but you did not have to. Count instead: how many linear factors does a cubic have room for, and how many have you already pulled out of this one?"
        : "There is no rule that says a number between two roots is a root. Between 1 and 2 lie infinitely many numbers and only the two ends are roots. Count the factors a cubic can afford instead.")
      
    }
  }

  const lastResult = lastVal!==null ? poly(lastVal) : null
  const lastIsRoot = lastResult!==null && Math.abs(lastResult)<0.001


  // Every wrong answer on this slide used to draw a line from one shared
  // pool, so it said the same thing whatever had been missed. Pi now
  // arrives with the hint for the question actually in front of the
  // reader.

  return <>
    {/* TWO OF THE EIGHT SLIDES IN THIS CHAPTER HAD NO COACH INTRODUCTION,
        so the voice that opens every other slide in the app simply went
        missing on these and came back on the next one, which reads as
        broken rather than as quiet by design. The line points at the move
        and stops there: what the slide settles is the slide’s job. */}
    <SlideIntro dark={dark} beats={[
      { mood:"exploring", eyebrow:"Coach Pi",
        text:"One cubic, and one zero is enough to open it. Find that first zero and the rest falls out." },
    ]}/>
    {/* THE SLIDE WAS FOUR GOOD CARDS WITH NOTHING BETWEEN THEM. What a root
        is, why anyone hunts for one, how you find one, and then the rule:
        four labelled boxes in a row, each one asserting something true, and
        no sentence anywhere saying THEREFORE. Simone: "lo noto come un
        miscuglio di diversi concetti che però sono buttati lì, senza un vero
        filo logico ... si sta perdendo l'unicità e l'armonia delle slide che
        esponevano i concetti in modo chiaro e logico, che ogni passaggio
        aveva un senso."
        He is right, and the order was the cause. The two consequences, the
        ladder and the cap, were stated BEFORE the rule they both follow
        from, so neither could be argued for; they had to be asserted. The
        chain runs forwards now:
            this cubic crosses three times     (the object in front of you)
          → those crossings are its roots      (the name)
          → a root hands you a factor          (the rule, which is the engine)
          → so: a ladder down, and a hard cap  (both now consequences)
          → but no formula hands you a root    (the gap)
          → so you test, and here is the first (into the hunt)
        Every stretch below opens with the word that ties it to the one
        above. */}
    <motion.div initial={{opacity:0,y:-10}} animate={{opacity:1,y:0}} transition={{duration:0.4}}>
      <SlideEyebrow dark={dark} color={pal.warm}>Roots & Factoring</SlideEyebrow>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.68rem,6.9vw,2.16rem)",fontWeight:800,letterSpacing:"-0.015em",
        color:pal.ink,lineHeight:1.25,marginBottom:"0.9rem"}}>
        A root is <em style={{color:pal.warmT}}>one degree</em>
        <br/>you get to spend.
      </div>
      {/* THE THREAD: this slide opens from what the last one left behind. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.24rem,4vw,1.34rem)",
        fontWeight:500,color:pal.ink,lineHeight:1.6,
        marginTop:"0.75rem",marginBottom:"1rem",
        padding:"0.85rem 1rem",borderRadius:14,
        borderLeft:`5px solid ${pal.sand}`,
        background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>
        You just watched one end climb and the other fall. A curve that does that has no choice:
        somewhere in between it had to cross. Those crossings are what this slide is for, and
        every one you catch hands a degree back to you.
      </div>
    </motion.div>

    {/* 1 · THE OBJECT, AND THE NAME ─────────────────────────────────── */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.12}}
      className="kaus-cardx" style={{borderRadius:16,padding:"1.15rem 1.2rem",marginBottom:"0.8rem",
        border:`2px solid ${pal.warm}`,background:dark?`${pal.warm}14`:`${pal.warm}09`}}>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.5rem,6.4vw,2.2rem)",
        color:TXT(pal.warm, dark),fontWeight:800,lineHeight:1.25,letterSpacing:"-0.02em",
        textAlign:"center",marginBottom:"0.7rem"}}>
        p(x) = x³ − 6x² + 11x − 6
      </div>
      {/* THE SCANNER IS GONE. It let the reader drag a marker along the
          curve and read heights off it, which teaches that a curve has
          values and not that a root is worth something; and it handed over
          the three answers the hunt further down exists to find. Simone:
          "è ANCHE inutile, perchè non funzionale a ciò che si vuole
          insegnare". What the definition needs is one picture: the curve,
          and the three places it touches the line. */}
      <div style={{borderRadius:12,padding:"0.5rem 0.55rem 0.2rem",
        background:dark?"rgba(255,255,255,0.03)":"rgba(255,255,255,0.6)",
        border:`1.5px solid ${pal.warm}44`}}>
        <RootPlot dark={dark} poly={poly} xMin={-0.4} xMax={4.4} yMax={5}
          accent={pal.warm} showCurve lit={[1,2,3]}/>
      </div>
      <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.7,marginTop:"0.75rem"}}>
        It meets the axis <b style={{fontWeight:800}}>three times</b>. Those three inputs are
        the ones that send the whole expression to <b style={{color:TXT(pal.warm, dark),
        fontWeight:800}}>zero</b>, and a number that does that is called a{" "}
        <b style={{color:TXT(pal.warm, dark),fontWeight:800}}>root</b>. p(r) = 0 and{" "}
        <i>the curve meets the axis at r</i> are the same sentence twice.
      </div>
      {/* THE ARITHMETIC THE READER HAS ALREADY DONE AND NOBODY SETTLED.
          Slide one promised "at most n crossings". This slide says a cubic
          "holds three roots and not one more". A reader who is paying any
          attention is now holding the obvious question: which of the two is
          it, and what happens to the missing crossing? The answer is a
          doubled root, and it costs a paragraph. Leaving it out is worse
          than untidy: it is the project telling a careful reader that their
          own careful reading was wrong. _TEACHING_STANDARD rule 13.

          The sentence above also used to read "the curve crosses at r", which
          is the one case this paragraph is about and is false there. */}
      {/* TWENTY SIX LINES IN ONE BLOCK, measured at 390px, which is a
          screen and a half of unbroken type and the longest single
          paragraph in the project. The argument inside it has four steps
          and they are now four paragraphs: the question the last slide
          left, the answer, the example, and what the picture below is
          about. Nothing was cut except the connective tissue, and the
          third step hands over to CrossOrTouch instead of describing it,
          which is the figure sitting immediately underneath. */}
      <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75,marginTop:"0.7rem"}}>
        The last slide promised <b style={{fontWeight:800}}>at most</b> as many crossings as
        the degree, and here are three crossings on a degree of three. So where would a
        missing one ever go?
      </div>
      <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75,marginTop:"0.6rem"}}>
        <b style={{color:TXT(pal.warm, dark),fontWeight:800}}>A number is allowed to be a
        root twice over.</b> Take x²(x − 1): one degree goes on the 1 and two of them go on
        the single number 0, so the curve has only two places to show for three.
      </div>
      <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75,marginTop:"0.6rem"}}>
        At a doubled root the curve comes down to the axis, touches, and turns back the way
        it came, without ever reaching the other side.
      </div>
      <div style={{borderRadius:14,padding:"0.85rem 0.6rem 0.5rem",margin:"0.75rem 0 0.2rem",
        border:`1.5px solid ${pal.bdr}`,background:dark?"rgba(255,255,255,0.03)":"#fff"}}>
        <CrossOrTouch dark={dark}/>
      </div>
      {/* A SUMMARY OF THE DRAWING DIRECTLY ABOVE IT. The figure is two
          curves, one crossing and one touching, each labelled with what it
          was charged, and this sentence said that again in words. The
          paragraph before it already defines a root. */}
      <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75,marginTop:"0.55rem"}}>
        {/* "THE CHAPTER STRAIGHT AFTER THIS ONE" WAS WRONG BY NINE CHAPTERS.
            Polynomials is 4 and Complex Numbers is 13. It is adjacent only
            inside the Algebra terrain, whose chapters are 1, 2, 3, 4 and 13,
            and a reader going in numbered order meets Function Analysis next.
            The terrain is named, because that is the reading on which it is
            true and "terrain" is the word the home page uses for it. */}
        And there is one more thing a degree can be spent on, which is worth knowing is
        coming: a root that is nowhere on this line at all.{" "}
        <b style={{fontWeight:800}}>x³ + x has degree three and crosses once</b>, and the
        other two degrees have gone somewhere that no amount of looking at this picture
        will find. Where they went is Complex Numbers, the next chapter on the Algebra
        terrain.
      </div>
    </motion.div>

    {/* 5 · AND SO, THE HUNT ─────────────────────────────────────────── */}
    <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",fontWeight:800,
      color:pal.ink,lineHeight:1.3,marginBottom:"0.35rem",letterSpacing:"-0.015em"}}>
      So: try one, and spend the three.
    </div>
    <div style={{fontSize:"1.3rem",fontWeight:600,color:pal.ink,lineHeight:1.7,
      marginBottom:"0.9rem"}}>
      {/* THE CANDIDATE LIST IS NAMED BY WHAT SHORTENS IT, NOT BY WHERE
          THAT HAPPENS. "The next slide cuts the list down to a dozen" did
          two things wrong at once: it pointed at a position, and the dozen
          IS the punchline of the slide it was pointing at, which opens on
          infinitely many rationals and ends on twelve of them. Naming the
          theorem keeps the promise and leaves the count to be earned. */}
      {/* Four statements ran together: the count, the theorem that narrows
          the hunt, why the roots are being handed over, and what to watch.
          The last one is an instruction, and an instruction at the tail of
          a paragraph is an instruction nobody follows. */}
      {/* AND IT NAMED THE NEXT SLIDE. "Which numbers are even worth trying
          is what the rational root theorem settles, and it cuts an endless
          list down to one you could work through by hand" is the whole of
          the page after this one, announced here with its name on it. The
          button at the foot of this slide already says where the reader is
          going. What is left is the count, which this page needs. */}
      <div>This cubic has degree 3, so it holds three roots and not one more. Which numbers
        are worth trying is a different question, and not this one: here they are handed to
        you, because what is being practised is the <b style={{fontWeight:800}}>spending</b>,
        not the guessing.</div>
      {/* "Watch the degree drain away as each one lands" closed this, and
          the counter beside the hunt below drains it in front of the
          reader. The comment two lines up says an instruction at the tail
          of a paragraph is an instruction nobody follows, and this was one.
          The handed-to-you line then joined the sentence above it, since
          both were about what this page is NOT asking. */}
    </div>

    {/* PHASE 0 USED TO UNMOUNT when the hunt opened, so pressing "Find the
        other two roots" deleted the worked check for x = 1 from above the
        reader’s eye and dragged the rest of the page up with it. That check
        is the model for every test that follows, so it stays on screen; only
        its button goes once it has been used. */}
    <>
      <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}} transition={{delay:0.45}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",
          color:pal.ink,fontWeight:700,marginBottom:"0.6rem",lineHeight:1.45}}>
          Verify it: try x = 1.
        </div>
        <div style={{background:dark?"rgba(45,90,78,0.12)":"rgba(45,90,78,0.11)",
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
          <div style={{marginTop:"0.7rem",fontSize:"1.3rem",color:pal.ink,lineHeight:1.75}}>
            So <strong style={{color:pal.sageT}}>(x−1)</strong> divides p(x) exactly.
            Dividing it out: p(x) = (x−1)(x²−5x+6).
            Now find the two roots of <strong style={{color:pal.sageT}}>x²−5x+6</strong> →
          </div>
        </div>
      </motion.div>
    </>

    {/* THE HUNT IS OPEN ON ARRIVAL. It used to sit behind "Find the other
        two roots", four hundred and fifty words down, under the whole
        theory of roots and factors and the Abel-Ruffini gap. Simone, on
        exactly this: "non si può fare che non ho ancora toccato il
        playground grafico e già sotto ho tantissime scritte". The curve is
        drawn, one root is checked for the reader as the model, and the
        other two are theirs to find. The theory arrives underneath once
        they are found, which is where it means something: three degrees
        spent, nothing left to hunt. */}
    {(
      <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}>
        {/* Already found */}
        <div style={{display:"flex",gap:"0.5rem",marginBottom:"0.8rem",alignItems:"center"}}>
          <div style={{padding:"0.4rem 0.8rem",borderRadius:6,
            background:dark?"rgba(45,90,78,0.22)":"rgba(45,90,78,0.1)",
            border:`2px solid ${pal.sage}`,fontFamily:"'Fraunces',serif",
            fontSize:"1.3rem",color:pal.sageT,fontWeight:800}}>
            x=1 ✓
          </div>
          {Array.from(found).sort().map(r=>(
            <motion.div key={r}
              initial={{scale:0.7,opacity:0}} animate={{scale:1,opacity:1}}
              transition={{type:"spring",stiffness:320}}
              style={{padding:"0.4rem 0.8rem",borderRadius:6,
                background:dark?"rgba(45,90,78,0.22)":"rgba(45,90,78,0.1)",
                border:`2px solid ${pal.sage}`,fontFamily:"'Fraunces',serif",
                fontSize:"1.3rem",color:pal.sageT,fontWeight:800}}>
              x={r} ✓
            </motion.div>
          ))}
          {[...Array(2-found.size)].map((_,i)=>(
            <div key={i} style={{padding:"0.4rem 0.9rem",borderRadius:6,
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
          background:found.size>=2?(dark?"rgba(45,90,78,0.16)":"rgba(45,90,78,0.11)")
            :(dark?"rgba(255,255,255,0.03)":"rgba(0,0,0,0.02)")}}>
          <div className="kaus-nowrap-wide" style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.6rem,7.7vw,2rem)",fontWeight:800,
            lineHeight:1.3,letterSpacing:"-0.015em",color:pal.ink}}>
            p(x) = <span style={{color:pal.sageT}}>(x−1)</span>
            {[0,1].map(k=>{
              const r = Array.from(found).sort()[k]
              return <motion.span key={k} {...(r!==undefined?{initial:{scale:1.35},animate:{scale:1},
                transition:{type:"spring",stiffness:420,damping:17}}:{})}
                style={{display:"inline-block",color:TXT(r!==undefined?pal.sageT:pal.ink2, dark),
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
              style={{padding:"0.7rem",borderRadius:12,cursor:"pointer",textAlign:"center",transition:"border-color 0.2s,background 0.2s",
                border:`2px solid ${isFound?pal.sage:isTested?"#A32D2D55":pal.bdr}`,
                background:isFound?dark?"rgba(45,90,78,0.25)":"rgba(45,90,78,0.1)":
                  isTested?dark?"rgba(163,45,45,0.11)":"rgba(163,45,45,0.04)":"transparent",
                fontFamily:"'Fraunces',serif",fontSize:"1.4rem",
                color:TXT(isFound?pal.sageT:isTested?pal.ink2:pal.ink, dark),fontWeight:isFound?700:400}}>
              {v}
            </motion.button>
          })}
        </div>

        {lastVal!==null&&!lastIsRoot&&(
          <motion.div key={lastVal}
            initial={{opacity:0,y:4}} animate={{opacity:1,y:0}}
            style={{textAlign:"center",padding:"0.5rem",borderRadius:9,
              background:dark?"rgba(163,45,45,0.1)":"rgba(163,45,45,0.11)",
              border:"1.5px solid #A32D2D44",fontFamily:"'Fraunces',serif",
              fontSize:"1.4rem",fontWeight:700,color:TXT("#A32D2D", dark)}}>
            {/* The candidate is substituted in BOTH places. Left as a
                literal x² in the first, a tap on 4 prints "x²−5·4+6 = 2", an
                equation whose own left-hand side does not equal its
                right. */}
            {lastVal}²−5·{lastVal}+6 = {num(lastVal**2-5*lastVal+6, {dp:0})} ≠ 0
          </motion.div>
        )}

        {/* The same hunt in pictures, empty until the learner acts: each
            candidate tapped plants its own point, the two that are roots
            land on the axis and light up beside the x = 1 already proved
            above, and only once both are found does the curve sweep through
            every point that was planted. Drawn any earlier it would put
            three crossings on screen directly above the four buttons asking
            for two of them. The points are deliberately unlabelled: the
            readout above prints the QUADRATIC’s value at that x while the
            plot is of the whole cubic, and two different numbers for one tap
            would confuse a picture whose only question is on the line or off
            it. */}
        <div style={{borderRadius:12,marginBottom:"0.75rem",padding:"0.7rem 0.75rem 0.8rem",
          border:`1.5px solid ${found.size>=2?pal.sage:pal.bdr}`,transition:"border-color 0.4s",
          background:dark?"rgba(255,255,255,0.02)":"rgba(0,0,0,0.015)"}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
            letterSpacing:"0.1em",textTransform:"uppercase",marginBottom:"0.45rem",
            color:TXT(found.size>=2?pal.sageT:pal.ink2, dark)}}>
            {found.size>=2?"and that was the cubic all along":"what your taps are drawing"}
          </div>
          <RootPlot dark={dark} poly={poly} xMin={-0.8} xMax={5.6} yMax={8}
            accent={pal.warm} showCurve={found.size>=2}
            lit={[1,...Array.from(found)]}
            probes={Array.from(tested).filter(v=>!found.has(v))}/>
          <div style={{marginTop:"0.5rem",fontSize:"1.2rem",color:pal.ink,lineHeight:1.65}}>
            {found.size>=2
              ? <>It crosses the axis at each of your{" "}
                  <b style={{color:pal.sageT}}>three green points</b> and meets it nowhere else in
                  this window. Between them it barely leaves the line, which is why the arithmetic
                  settled this and eyesight could not have.</>
              : <>Every value you try plants a point at its own height. A root is a point that lands{" "}
                  <b style={{color:pal.sageT}}>on the line itself</b>, not near it.</>}
          </div>
        </div>
        {/* NO "WHAT THAT MEANS" PRESS. Simone: "fai cliccare dei tasti come
            continue per poi far ricomparire una nuova cosa sulla stessa
            slide ... a questo punto allora li fai apparire direttamente
            sotto dopo aver finito". Finding the second root IS finishing,
            so what it means arrives underneath on its own. */}
      </motion.div>
    )}

    {/* THE CLOSING "WHY" CARD IS GONE. "Why this one rule carries the
        chapter" arrived after the hunt was finished and the cubic was in
        pieces, which is the one moment a reader has stopped wanting to know
        why. Simone: "penso che non abbia proprio senso spiegare l'argomento
        in questo modo". Its two halves, the ladder and the cap, now open the
        slide, where they answer a question that is still alive. */}


    {/* The theory of roots and factors, which used to open the slide. */}
    {found.size>=2&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",fontWeight:800,
        color:pal.ink,lineHeight:1.3,marginBottom:"0.5rem",letterSpacing:"-0.015em",
        marginTop:"1.9rem"}}>
        Three roots, three degrees, nothing left.
      </div>
      <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.7,marginBottom:"0.8rem"}}>
        That is what a root is for, and it is worth saying exactly why it
        worked, because it is the reason this chapter exists.
      </div>
    {/* 2 · WHAT A ROOT IS WORTH ─────────────────────────────────────── */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.2}}
      style={{marginBottom:"0.8rem"}}>
      <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.7,marginBottom:"0.6rem"}}>
        On its own that is just a name. Here is what makes it worth hunting.
      </div>
      <div className="kaus-cardx" style={{borderRadius:16,padding:"1.15rem 1.2rem",
        border:`2px solid ${pal.sage}`,background:dark?`${pal.sage}16`:`${pal.sage}0b`}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
          letterSpacing:"0.14em",textTransform:"uppercase",color:TXT(pal.sage, dark),
          marginBottom:"0.5rem"}}>One root buys you one factor</div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.35rem,5.8vw,1.95rem)",
          fontWeight:800,color:TXT(pal.sage, dark),textAlign:"center",lineHeight:1.3,
          letterSpacing:"-0.02em",marginBottom:"0.7rem"}}>
          p(r) = 0 &nbsp;⟹&nbsp; p(x) = (x−r)·Q(x)
        </div>
        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.7,marginBottom:"0.6rem"}}>
          Find a root and the polynomial <b style={{fontWeight:800}}>splits</b>. The factor
          (x−r) comes out whole, with nothing left over, and what stays behind is{" "}
          <b style={{fontWeight:800}}>Q(x)</b>, a polynomial <b style={{fontWeight:800}}>one
          degree shorter</b> than the one you started with.
        </div>
        {/* This was a grey dashed box inside a sage card: a second surface
            for two lines, in the one colour on the slide that belongs to
            nothing. An aside is an aside; it gets an indent and the card’s
            own hue, not a container. */}
        {/* THE IOU IS PAID HERE NOW, r405. For two rounds this read "that
            arrow is the one thing you are asked to take on trust. It is
            paid off in full by the remainder theorem, in three lines." The
            remainder theorem is five screens further on, and the chapter's
            order has a real argument behind it: the reader substitutes
            dozens of candidates first, and that slide then reveals the
            substituting was secretly dividing. So the order stays and the
            debt goes instead, because the slide was already promising the
            argument and already saying how long it is. Those are the three
            lines, and nothing more: only x = r is used, so the general
            statement that the remainder is p(a) for ANY a, and the quotient
            falling out of the same working, are still the later slide's to
            make. */}
        <div style={{borderLeft:`3px solid ${pal.sage}`,paddingLeft:"0.85rem",
          marginTop:"0.35rem"}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",fontWeight:800,
            letterSpacing:"0.12em",textTransform:"uppercase",color:TXT(pal.sage, dark),
            marginBottom:"0.45rem"}}>
            and the arrow is not asking for trust
          </div>
          <div style={{display:"flex",flexDirection:"column",gap:"0.4rem"}}>
            {[
              <>Divide p(x) by (x−r), whatever r is. Any division leaves a quotient and a
              remainder: <b style={{fontWeight:800}}>p(x) = (x−r)·Q(x) + R</b>, and R is a
              plain number, because a remainder has to be smaller in degree than what you
              divided by and (x−r) is degree one.</>,
              <>Now put x = r. The first term carries (r−r), so it vanishes whatever Q turns
              out to be, and the line collapses to <b style={{fontWeight:800}}>p(r) = R</b>.</>,
              <>So if r is a root, p(r) = 0 makes R = 0, and the division leaves nothing
              behind: <b style={{fontWeight:800}}>p(x) = (x−r)·Q(x)</b>, exactly the arrow
              above. ∎</>,
            ].map((t,i)=>(
              <div key={i} style={{display:"flex",gap:"0.6rem",alignItems:"flex-start"}}>
                <div style={{flexShrink:0,fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",
                  fontWeight:800,color:TXT(pal.sage, dark),lineHeight:1.6}}>{i+1}</div>
                <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.6,minWidth:0}}>{t}</div>
              </div>
            ))}
          </div>
          <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.6,marginTop:"0.5rem"}}>
            Nowhere did the division have to be carried out. Choosing the one value of x that
            kills the term you do not want is the whole move, and it is worth more than the
            rule it just proved.
          </div>
        </div>
      </div>
    </motion.div>

    {/* 3 · THE TWO CONSEQUENCES, NOW THAT THERE IS SOMETHING TO FOLLOW FROM */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.28}}
      style={{marginBottom:"0.8rem"}}>
      <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.7,marginBottom:"0.6rem"}}>
        <b style={{fontWeight:800}}>Two things follow from that arrow</b>, and between them
        they are the whole reason this chapter exists.
      </div>
      <div style={{display:"grid",
        gridTemplateColumns:"repeat(auto-fit,minmax(min(230px, 100%), 1fr))",gap:"0.6rem"}}>
        <div style={{borderRadius:12,padding:"0.95rem 1rem",
          border:`2px solid ${pal.sage}`,background:dark?`${pal.sage}14`:`${pal.sage}09`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"max(12.4px, 0.78rem)",fontWeight:800,
            letterSpacing:"0.12em",textTransform:"uppercase",color:TXT(pal.sage, dark),
            marginBottom:"0.2rem"}}>Because Q is shorter</div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:800,
            color:TXT(pal.sage, dark),lineHeight:1.25,marginBottom:"0.35rem"}}>
            it is a ladder down
          </div>
          <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.6}}>
            A cubic you cannot solve becomes a quadratic you can. Find one more and the
            quadratic becomes a line. There is no other general way down.
          </div>
        </div>
        <div style={{borderRadius:12,padding:"0.95rem 1rem",
          border:`2px solid ${pal.sand}`,background:dark?`${pal.sand}14`:`${pal.sand}09`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"max(12.4px, 0.78rem)",fontWeight:800,
            letterSpacing:"0.12em",textTransform:"uppercase",color:TXT(pal.sand, dark),
            marginBottom:"0.2rem"}}>Because each one costs a degree</div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:800,
            color:TXT(pal.sand, dark),lineHeight:1.25,marginBottom:"0.35rem"}}>
            it caps the count
          </div>
          <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.6}}>
            A degree-n polynomial has only n degrees to give, so it has{" "}
            <b style={{fontWeight:800}}>at most n roots</b>. Once you have spent them all you
            never have to wonder whether one got away.
          </div>
        </div>
      </div>
    </motion.div>

    {/* 4 · THE GAP ──────────────────────────────────────────────────── */}
    {/* THE BLACK SLAB IS GONE. Simone: "uno sfondo nero come questo ... mi
        fa schifo ... rendi più chiara anche la grafica, nel senso di più
        pulita." It was a two-tone card, a near-black header with cream
        type sitting on a sand body, inside a chapter whose every other
        surface is warm paper. It read as a foreign object, and the two
        tones plus the two filled name chips put four separate backgrounds
        inside one card.
        One surface now, the same sand-ruled card as the two above it, so
        the stretch reads as the third member of a family instead of an
        interruption. The weight comes from type size and from the line
        being short, which is where weight should come from. */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.36}}
      className="kaus-cardx" style={{borderRadius:12,padding:"1.1rem 1.15rem",marginBottom:"0.9rem",
        border:`2px solid ${pal.warm}`,borderLeftWidth:5,
        background:dark?`${pal.warm}12`:`${pal.warm}08`}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
        letterSpacing:"0.12em",textTransform:"uppercase",
        color:TXT(pal.warm, dark),marginBottom:"0.4rem"}}>So how do you get the first one?</div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.6rem,6.4vw,2rem)",
        fontWeight:800,color:pal.ink,lineHeight:1.25,letterSpacing:"-0.02em",
        marginBottom:"0.65rem"}}>
        There is no formula.{" "}
        <span style={{color:TXT(pal.warm, dark)}}>Not a missing one. None.</span>
      </div>
      <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.7,marginBottom:"0.6rem"}}>
        The quadratic formula stops at degree 2. There are uglier ones for 3 and 4. From{" "}
        <b style={{fontWeight:800}}>degree five upward no such formula exists at all</b>,
        and that is not for want of looking.
      </div>
      {/* The two names were filled chips, which is a third surface for two
          words and a year. A hairline above them does the same job and adds
          nothing to look at. */}
      <div style={{borderTop:`1px dashed ${pal.bdr}`,paddingTop:"0.55rem",
        marginBottom:"0.6rem",fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
        fontWeight:700,letterSpacing:"0.02em",color:TXT(pal.warm, dark)}}>
        Abel, 1824 · Galois, 1832
      </div>
      <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.7}}>
        They did not fail to find it. They <b style={{fontWeight:800}}>proved nobody ever
        will</b>. So the only way in is to try numbers and see which ones come out zero,
        which sounds crude until you remember what one hit is worth.
      </div>
    </motion.div>
    </motion.div>}

    {/* Phase 2, the MCQ: phase>=2, so it stays appended below the root hunt
        above */}
    {found.size>=2&&(
      <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}>
      <Arena dark={dark} col={pal.warm}>
        {/* Promising it tells the reader the hunt is already over. */}
        <ChallengeIntro dark={dark} accent={pal.warm} topic="What the factors rule out" flavour="predict"
          answered={mcqAns!==null}
          /* THE ONLY QUESTION IN THE CHAPTER THAT DID NOT SPLIT INTO A
             SET-UP AND AN ASK, and the reason was in the markup, not the
             words: a line break stood where the sentence break should be,
             and the ask itself was wrapped in a coloured span, so the
             splitter saw neither whitespace after the full stop nor the
             question mark it looks for, and handed the whole thing back as
             one ask with no bubble. Plain prose with a full stop, and the
             split happens the way it does on every other card; the ask
             gets its weight and its rule from the card, not a span. */
          question={<QPrompt dark={dark} col={pal.warm}>
            Three roots, three factors, and you never once tested{" "}
            <span style={{color:pal.sageT}}>x = 1.5</span>. What do you already know about p(1.5)?
          </QPrompt>}/>
        <div style={OPT_GRID}>
        {deal.map((o,p)=>{ const opt=[
          "It cannot be zero: three factors have spent all three degrees, and there are none left to give",
          "Nothing yet. Only working out p(1.5) can settle it",
          "It is zero as well, since 1.5 sits between two roots",
        ][o]
          const sel=mcqAns===o, right=o===0
          const isCorrectPick=sel&&right, isWrongPick=sel&&!right
          const solvedQ=mcqAns===0
          const dimmed=solvedQ&&!sel
          const {hue,hueT,style}=optStyle({dark,i:p,isCorrectPick,isWrongPick,dimmed,locked:solvedQ})
          return <motion.button key={o} {...optAnim(p,isWrongPick,dimmed)}
            whileHover={!solvedQ?{y:-3,scale:1.02,boxShadow:`0 10px 24px ${hue}3d`}:{}}
            whileTap={!solvedQ?{scale:0.975}:{}} onClick={()=>pickMcq(o)}
            style={style}>
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",width:"clamp(30px, 8.4vw, 36px)",height:"clamp(30px, 8.4vw, 36px)",flexShrink:0,
              fontWeight:800,display:"flex",alignItems:"center",justifyContent:"center",borderRadius:12,
              background:isCorrectPick?pal.sageF:isWrongPick?"#A32D2D":`${hue}1f`,
              border:`1.5px solid ${isCorrectPick?pal.sage:isWrongPick?"#A32D2D":`${hue}80`}`,
              color:TXT((isCorrectPick||isWrongPick)?"#fff":hueT, dark)}}>
              {isCorrectPick?"✓":isWrongPick?"✗":String.fromCharCode(65+p)}
            </span>
            <span style={{minWidth:0}}>{opt}</span>
          </motion.button>
        })}
        </div>
        {/* The hint points at the degree count without spending it. */}
        <HintButton dark={dark} accent={pal.warm}
          tip={<>A cubic has three degrees to spend, and you have just watched all three go.</>}
          hint={[
            <>A root is a factor. Count the factors you have already pulled out, and count the degrees a cubic has to give.</>,
            <>A fourth factor (x − 1.5) would make the product degree <strong>4</strong>, and p is degree 3.</>,
          ]}/>
        <AnimatePresence>
          {mcqAns!==null&&(
            <CoachReaction dark={dark} solved={mcqAns===0} reaction={mcqReaction} wrongNote={mcqNote}
              takeaway={mcqAns===0 ? <>Roots and factors are the same information in two costumes, and a degree is a budget. Once it is spent, the factored form rules out every number you never tested.</> : undefined}
              explanation={mcqAns===0
                ? <>
                    <ExSteps dark={dark} accent={pal.warm} steps={[
                      <>Each root r is a factor <strong>(x−r)</strong>, so three roots hand you three linear factors and p is <strong>(x−1)(x−2)(x−3)</strong>.</>,
                      <>If 1.5 were a root too, <strong>(x−1.5)</strong> would have to divide p as well, and the product of four linear factors has degree <strong>4</strong>.</>,
                      <>p has degree <strong>3</strong>. There is no fourth degree to pay for a fourth factor, so p(1.5) cannot be zero. It is in fact 0.5 × (−0.5) × (−1.5) = <strong>0.375</strong>, but you did not need the arithmetic.</>,
                    ]}/>
                    <ExNote dark={dark} accent={pal.warm} label="Which is what the factored form is worth">
                      One form of p answers questions about three numbers. The other answers questions
                      about <strong>every</strong> number, including the ones you never tried.
                    </ExNote>
                  </>
                : "Nothing is shown before you commit. Reading the reasoning for an answer you have not chosen is reading, not thinking."}/>
          )}
        </AnimatePresence>
        {mcqAns===0&&<ContinueButton dark={dark} done={phase>=3} onClick={()=>setPhase(3)} color={pal.sage} label="Put it to work"/>}
      </Arena>
      </motion.div>
    )}

    {/* Phase 3: factored form reveal */}
    {phase>=3&&(
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}>
        <div style={{borderRadius:12,overflow:"hidden",marginBottom:"0.9rem",
          boxShadow:dark?"0 4px 20px rgba(45,90,78,0.3)":"0 4px 16px rgba(45,90,78,0.15)"}}>
          <div style={{background:pal.sageF,padding:"0.85rem 1rem"}}>
            <motion.div initial={{scale:0.7,opacity:0}} animate={{scale:1,opacity:1}}
              transition={{type:"spring",stiffness:320,damping:16,delay:0.1}}
              style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.68rem,6.9vw,2.15rem)",letterSpacing:"-0.02em",
                color:"#fff",fontWeight:800,textAlign:"center"}}>
              p(x) = (x−1)(x−2)(x−3)
            </motion.div>
          </div>
          <div style={{background:dark?"rgba(45,90,78,0.12)":"rgba(45,90,78,0.11)",
            padding:"0.85rem 1rem",borderRight: `2px solid ${pal.sage}`, borderBottom: `2px solid ${pal.sage}`, borderLeft: `2px solid ${pal.sage}`,borderTop:"none"}}>
            {/* Only the check stays, which is what this card is for. The
                line about roots and factors being the same information in
                two forms is word for word the takeaway the MCQ two blocks up
                already delivers as its point. */}
            <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.85}}>
              Each root became a factor. Multiply out: (x−1)(x−2)(x−3) = x³−6x²+11x−6. ✓
            </div>
          </div>
        </div>
        <LevelBadge dark={dark} label="Root at x=r → factor (x−r) → polynomial fully split"/>
        <Next dark={dark} onClick={next} label="Which numbers are even worth trying →"/>
      </motion.div>
    )}
  </>
}

function PolySlide4({next, dark}) {
  // The two coefficients the theorem reads, named by the reader before the
  // derivation starts; see the note on that card.
  const [coeffPick, setCoeffPick] = useState([])
  const [coeffWrong, setCoeffWrong] = useState(null)
  const coeffDone = coeffPick.length===2
  const tally = useSlideTallies()
  const pal = P(dark)
  const later = useTimers()   // deferred un-pick, cleared on unmount
  // Phase 1 is gone: the briefing and the list-building used to be two
  // separate pages and are one page now, so 0 covers both. 2 opens the
  // hunt, 3 the reveal.
  const [phase, setPhase] = useState(0) // 0=read and build the list  2=hunt  3=done
  // THE DERIVATION ARRIVES IN THREE PARTS, NOT ALL AT ONCE. Picking the
  // second coefficient used to open what p and q are, where the two
  // conditions come from and the whole candidate list together, which is
  // the heap this project is written against. 0=what p and q are
  // 1=why they are not free  2=the list itself.
  const [derive, setDerive] = useState(0)
  // THE SWEEP. How many of the twelve have been tried; −1 before the run
  // starts. One state, driven by a timer, so the tiles cannot disagree with
  // the verdict underneath them.
  const [sweepN, setSweepN] = useState(-1)

  const poly = x => 2*x**3 - 3*x**2 - 11*x + 6
  const candidates = [1,-1,2,-2,3,-3,6,-6,0.5,-0.5,1.5,-1.5]
  // The same twelve in numeric order. The sweep walks the number line, and
  // a grid in the order the list happened to be written reads as scattered.
  const SWEEP = [...candidates].sort((a,b)=>a-b)
  // Twelve tiles, one notation. Four of them used to be set as "1/2" and
  // the other two as "³⁄₂", two ways of writing a fraction side by side in
  // the same grid, and the superscript pair rendered smaller than every
  // whole number beside them. The slash form matches the line that reads
  // the roots back out at the end of the slide.
  const labels = {
    "1":"1","-1":"−1","2":"2","-2":"−2","3":"3","-3":"−3",
    "6":"6","-6":"−6","0.5":"1/2","-0.5":"−1/2","1.5":"3/2","-1.5":"−3/2"
  }

  // THE CANDIDATE LIST, ASSEMBLED FROM WHAT HAS ACTUALLY BEEN TAPPED.
  // Sorted by value so the row reads as a number line rather than as the
  // order the reader happened to tap in, and de-duplicated because 2/1 and
  // 2/2 would otherwise both appear as separate entries for 1.
  const sweepDone = sweepN >= SWEEP.length
  function runSweep() {
    if (sweepN >= 0 && !sweepDone) return   // already running
    setSweepN(0)
    playSound("tick")
    // One step every 260ms. `later` is the chapter’s own timer helper and
    // clears on unmount, so a reader who leaves mid-run leaves nothing
    // behind firing into a dead component.
    for (let k=1; k<=SWEEP.length; k++) {
      later(()=>{
        setSweepN(k)
        const v = SWEEP[k-1]
        if (Math.abs(poly(v)) < 0.001) playSound("discover")
        if (k === SWEEP.length) {
          tally.mark("sweep", true)
          coachSay("correct","Three zeros out of twelve tries, and the theorem promised there was nothing outside that list.")
        }
      }, k*260)
    }
  }

  // The divisor taps went with the quiz: tapP, tapQ, their found sets and
  // their flash timers all existed to score ten presses that decided
  // nothing. The two rows are worked arithmetic on the page now.
  useEffect(()=>{
    if(phase===0) return piPresence("reading", 6000)
    if(phase===2) return piPresence("exploring", 7000)
    return ()=>piSilence()
  },[phase])

  // testCandidate and its tested/testedVals state went with the tap grid:
  // the sweep below is driven by one counter and reads p(x) straight off the
  // polynomial, so there is nothing to record.

  return <>
    {/* The second of the two introductions this chapter was missing. See
        the note on the first, in PolySlide3. */}
    <SlideIntro dark={dark} beats={[
      { mood:"challenge", eyebrow:"Coach Pi",
        text:"Infinitely many numbers could be a root. By the end of this slide you will be down to twelve." },  /* KEPT ON PURPOSE: this names the SIZE of the win and not the method, which is a dare rather than a trailer. */
    ]}/>
    <motion.div initial={{opacity:0,y:-10}} animate={{opacity:1,y:0}} transition={{duration:0.4}}>
      <SlideEyebrow dark={dark} color={pal.sand}>Rational Root Theorem</SlideEyebrow>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.68rem,6.9vw,2.16rem)",fontWeight:800,letterSpacing:"-0.015em",
        color:pal.ink,lineHeight:1.25,marginBottom:"0.6rem"}}>
        There are infinitely many rationals.
        <br/><em style={{color:pal.sandT}}>The theorem gives you 12.</em>
      </div>
    </motion.div>

    {/* THE SLIDE WAS A BRIEFING, A BUTTON, AND THEN A DIFFERENT PAGE. Press
        "Build the candidate list" and the whole explanation was deleted and
        replaced by a tapping game, so the reasons were gone exactly when the
        reader started using them. Simone: "la mia visione di slide era tutta
        unita e organizzata bene, senza esagerare con troppi contenuti ma
        comunque una bella organizzazione interna che mi presentasse tutto."
        So it is one page: the problem, what p and q actually are, where the
        two conditions come from, and then the list built on the same page
        with the conditions still above it.

        The briefing also never said what p and q WERE. It showed two boxes
        reading "p divides the constant term" and "q divides the leading
        coefficient" with no statement anywhere that p and q are the top and
        the bottom of the fraction being hunted, and no reason for either
        condition. Both are here now, and the reason is three lines. */}

    {/* 1 · THE PROBLEM ─────────────────────────────────────────────────── */}
    <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}} transition={{delay:0.12,duration:0.4}}
      className="kaus-cardx" style={{borderRadius:16,padding:"1.15rem 1.2rem",marginBottom:"0.75rem",
        border:`2px solid ${pal.sand}`,background:dark?`${pal.sand}16`:`${pal.sand}0b`}}>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.5rem,6.6vw,2.2rem)",fontWeight:800,
        color:TXT(pal.sand, dark),textAlign:"center",lineHeight:1.25,letterSpacing:"-0.02em",
        marginBottom:"0.45rem"}}>
        2x³ − 3x² − 11x + 6
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:800,
        color:pal.ink,textAlign:"center",lineHeight:1.35,marginBottom:"0.7rem"}}>
        Find every rational root.
      </div>
      {/* THE THREAD: this slide opens from what the last one left behind. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.24rem,4vw,1.34rem)",
        fontWeight:500,color:pal.ink,lineHeight:1.6,
        marginTop:"0.75rem",marginBottom:"1rem",
        padding:"0.85rem 1rem",borderRadius:14,
        borderLeft:`5px solid ${pal.sand}`,
        background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>
        On the last slide the three roots were handed to you, because what was being
        practised was the spending, not the guessing. Nobody hands them to you twice.
      </div>
      <div style={{fontSize:"1.3rem",lineHeight:1.72,color:pal.ink}}>
        You cannot test them one at a time. Between any two fractions there is another
        fraction, so the list{" "}
        <b className="kaus-nowrap" style={{color:TXT("#A32D2D", dark),fontWeight:800}}>1/3, 1/4, 17/5, −8/3 …</b>{" "}
        never ends. A search that never ends is not a method.
      </div>
    </motion.div>

    {/* 1b · THE TWO NUMBERS THE THEOREM READS */}
    {/* THE SLIDE WENT STRAIGHT TO p AND q AND NEVER SAID WHAT THE
        POLYNOMIAL CONTRIBUTES. A reader who has not been shown which two
        numbers of 2x³ − 3x² − 11x + 6 the theorem is about to read cannot
        follow a word of the argument below, because the argument’s whole
        conclusion is “p divides THAT one and q divides THAT one”. Both are
        named on the chapter’s first slide; this points at them on the
        polynomial actually in front of the reader, and says what the
        other two numbers do, which is nothing. */}
    <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}} transition={{delay:0.15,duration:0.4}}
      className="kaus-cardx" style={{borderRadius:16,padding:"1.1rem 1.15rem",marginBottom:"0.75rem",
        background:pal.card,border:`1.5px solid ${pal.bdr}`,borderLeft:`5px solid ${pal.sage}`}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
        letterSpacing:"0.14em",textTransform:"uppercase",color:TXT(pal.sage, dark),
        marginBottom:"0.45rem"}}>Two numbers do all the work</div>
      <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.7,marginBottom:"0.7rem"}}>
        Before any letters: a polynomial hands the theorem exactly two of its numbers, and
        you can point at both of them.
      </div>
      <div style={{textAlign:"center",fontFamily:"'Fraunces',serif",
        fontSize:"clamp(1.5rem,6.6vw,2.2rem)",fontWeight:800,color:pal.ink2,
        lineHeight:1.3,letterSpacing:"-0.02em",marginBottom:"0.7rem",overflowWrap:"anywhere"}}>
        <span style={{color:TXT(pal.warm, dark)}}>2</span>x³ − 3x² − 11x +{" "}
        <span style={{color:TXT(pal.sand, dark)}}>6</span>
      </div>
      {/* SIX HUNDRED WORDS AND NOTHING TO DO UNTIL THE BOTTOM. This slide
          derives the rational root theorem in full and builds the list of
          twelve candidates for the reader, and the first thing they can act
          on is the hunt at the very end. Its own first claim is that you can
          point at the two numbers the theorem reads, so pointing at them is
          the first act: four coefficients, two of them irrelevant, and the
          reader picks. Everything below is unchanged and arrives once the
          two ends have been named. */}
      {!coeffDone&&<div style={{marginBottom:"0.7rem"}}>
        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.7,marginBottom:"0.5rem"}}>
          Two of those four numbers are the ones it reads. Tap them.
        </div>
        <div style={{display:"flex",gap:"0.4rem",flexWrap:"wrap"}}>
          {["2","−3","−11","6"].map(c=>{
            const want=c==="2"||c==="6"
            const got=coeffPick.includes(c), wrong=coeffWrong===c
            return(
              <motion.button key={c}
                onClick={()=>{ if(want){ setCoeffPick(l=>l.includes(c)?l:[...l,c]); setCoeffWrong(null); playSound("discover") }
                               else { setCoeffWrong(c); playSound("wrong") } }}
                animate={wrong?{x:[0,-6,6,-4,4,0]}:{x:0}}
                transition={{x:{duration:0.4}}}
                whileHover={{y:-1}} whileTap={{scale:0.95}}
                aria-label={`The coefficient ${c==="−3"?"minus 3":c==="−11"?"minus 11":c}`}
                style={{padding:"0.5rem 1rem",borderRadius:9,cursor:"pointer",
                  fontFamily:"'DM Mono',monospace",fontSize:"1.4rem",fontWeight:800,
                  border:`2px solid ${got?TXT(pal.sage, dark):wrong?"#A32D2D":pal.bdr}`,
                  background:got?(dark?`${pal.sage}24`:`${pal.sage}12`)
                    :wrong?(dark?"rgba(163,45,45,0.2)":"rgba(163,45,45,0.1)")
                    :(dark?"rgba(255,255,255,0.05)":"#fff"),
                  color:TXT(got?pal.sage:wrong?"#A32D2D":pal.ink, dark)}}>{c}</motion.button>
            )
          })}
        </div>
        {coeffWrong&&<div style={{marginTop:"0.45rem",fontSize:"1.2rem",color:pal.ink,
          lineHeight:1.6}}>
          Not that one. {coeffWrong==="−3"?"−3 sits on x², in the middle of the polynomial."
            :"−11 sits on x, in the middle of the polynomial."} The theorem reads the two ENDS:
          the number on the biggest power, and the piece with no x on it.
        </div>}
        {coeffPick.length===1&&!coeffWrong&&<div style={{marginTop:"0.45rem",fontSize:"1.2rem",
          color:pal.ink2,lineHeight:1.6}}>One of the two. Now the other end.</div>}
      </div>}
      {coeffDone&&<div style={{display:"grid",gap:"0.5rem",
        gridTemplateColumns:"repeat(auto-fit,minmax(min(180px, 100%), 1fr))"}}>
        {[[pal.warm, pal.warmT, "leading coefficient", "2", "the number on the biggest power, x³"],
          [pal.sand, pal.sandT, "constant term", "6", "the piece with no x on it"]
        ].map(([c,ct,name,val,body])=>(
          <div key={name} style={{minWidth:0,borderRadius:12,padding:"0.65rem 0.8rem",
            border:`2px solid ${c}`,background:dark?`${c}1c`:`${c}10`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
              letterSpacing:"0.1em",textTransform:"uppercase",color:TXT(ct, dark)}}>{name}</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",fontWeight:800,
              color:TXT(ct, dark),lineHeight:1.15}}>{val}</div>
            <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.55}}>{body}</div>
          </div>
        ))}
      </div>}
      {coeffDone&&<div style={{marginTop:"0.7rem",fontSize:"1.2rem",color:pal.ink,lineHeight:1.68}}>
        The −3 and the −11 in the middle never come into it. Whatever they were, the list of
        candidates would come out the same, and the reason why is the first surprising thing
        on this slide.
      </div>}
    </motion.div>

    {/* Everything from here waits for the two ends to be named. */}
    {coeffDone&&<>
    {/* 2 · WHAT p AND q ARE ────────────────────────────────────────────── */}
    <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}} transition={{delay:0.18,duration:0.4}}
      className="kaus-cardx" style={{borderRadius:16,padding:"1.1rem 1.15rem",marginBottom:"0.75rem",
        background:pal.card,border:`1.5px solid ${pal.bdr}`,borderLeft:`5px solid ${pal.ink2}`}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
        letterSpacing:"0.14em",textTransform:"uppercase",color:pal.ink2,
        marginBottom:"0.4rem"}}>First, what <Sym>p</Sym> and <Sym>q</Sym> are</div>
      <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.7,marginBottom:"0.7rem"}}>
        A rational number is one whole number over another. Write the root you are hunting as{" "}
        <b style={{fontWeight:800}}>p/q</b> in lowest terms, and that is all those two letters
        mean: <b style={{color:TXT(pal.sand, dark),fontWeight:800}}>p is the top</b>,{" "}
        <b style={{color:TXT(pal.warm, dark),fontWeight:800}}>q is the bottom</b>, and they
        share no common factor. Nothing has been assumed yet.
      </div>
      <div style={{display:"flex",justifyContent:"center",alignItems:"center",gap:"0.9rem",
        flexWrap:"wrap"}}>
        <div style={{textAlign:"center"}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"2rem",fontWeight:800,
            color:TXT(pal.sand, dark),lineHeight:1.1}}>p</div>
          <div style={{width:54,height:3,borderRadius:2,background:pal.ink,margin:"0.25rem auto"}}/>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"2rem",fontWeight:800,
            color:TXT(pal.warm, dark),lineHeight:1.1}}>q</div>
        </div>
        <div style={{fontSize:"1.2rem",color:pal.ink2,lineHeight:1.6,maxWidth:260}}>
          For example 3/2: here p is 3 and q is 2. For a whole number like −2, p is −2 and q
          is 1. Every rational has this shape.
        </div>
      </div>
      {/* THE BRIDGE THE SLIDE WAS MISSING. p and q belong to the ANSWER;
          the 2 and the 6 belong to the QUESTION. A reader who does not
          hold those apart reads the next card as nonsense, because it
          appears to pull p out of the polynomial, which is not where p
          comes from. */}
      <div style={{marginTop:"0.8rem",padding:"0.75rem 0.9rem",borderRadius:12,
        background:dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.03)",
        fontSize:"1.2rem",color:pal.ink,lineHeight:1.68}}>
        So p and q are not read off the polynomial. They are the two halves of an answer
        nobody has found yet. The polynomial supplies the{" "}
        <b style={{color:TXT(pal.warm, dark),fontWeight:800}}>2</b> and the{" "}
        <b style={{color:TXT(pal.sand, dark),fontWeight:800}}>6</b> from the card above, and
        the next card is the argument that ties the unknown halves to those two known numbers.
      </div>
    </motion.div>

    <ContinueButton dark={dark} done={derive>=1} step={1} of={4} onClick={()=>setDerive(1)}
      color={pal.sage} label="Where those two conditions come from"/>

    {derive>=1&&(
      <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}>
    {/* 3 · WHERE THE TWO CONDITIONS COME FROM ──────────────────────────── */}
    <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}} transition={{delay:0.05,duration:0.4}}
      className="kaus-cardx" style={{borderRadius:16,padding:"1.1rem 1.15rem",marginBottom:"0.75rem",
        background:pal.card,border:`1.5px solid ${pal.sage}55`,borderLeft:`5px solid ${pal.sage}`}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
        letterSpacing:"0.14em",textTransform:"uppercase",color:TXT(pal.sage, dark),
        marginBottom:"0.4rem"}}>Why <Sym>p</Sym> and <Sym>q</Sym> cannot be anything</div>
      <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.7,marginBottom:"0.65rem"}}>
        Put x = p/q into the polynomial, set it to zero, and multiply the whole line by q³ to
        clear the denominators. One equation in whole numbers falls out.
      </div>
      <div style={{textAlign:"center",padding:"0.3rem 0 0.6rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.2rem,5.2vw,1.65rem)",
          fontWeight:800,color:pal.ink,lineHeight:1.4,letterSpacing:"-0.015em"}}>
          2p³ − 3p²q − 11pq² + <span style={{color:TXT(pal.sand, dark)}}>6q³</span> = 0
        </div>
      </div>
      <div style={{display:"flex",flexDirection:"column",gap:"0.55rem"}}>
        <div style={{padding:"0.8rem 0.9rem",borderRadius:12,
          background:dark?`${pal.sand}1c`:`${pal.sand}10`,border:`1.5px solid ${pal.sand}66`}}>
          <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.65}}>
            Every term except <b style={{fontWeight:800}}>6q³</b> has a p in it, so p divides
            that one too. But p shares no factor with q, so it cannot be hiding in the q³. It
            has to divide the <b style={{color:TXT(pal.sand, dark),fontWeight:800}}>6</b>, which
            is the constant term.
          </div>
        </div>
        <div style={{padding:"0.8rem 0.9rem",borderRadius:12,
          background:dark?`${pal.warm}1c`:`${pal.warm}10`,border:`1.5px solid ${pal.warm}66`}}>
          <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.65}}>
            Every term except <b style={{fontWeight:800}}>2p³</b> has a q in it, so q divides
            that one too, and by the same argument it cannot be hiding in the p³. It has to
            divide the <b style={{color:TXT(pal.warm, dark),fontWeight:800}}>2</b>, which is the
            leading coefficient.
          </div>
        </div>
      </div>
      <div style={{marginTop:"0.75rem",fontSize:"1.3rem",color:pal.ink,lineHeight:1.7,
        fontWeight:600}}>
        That is the rational root theorem, in full. Two conditions, both
        forced, with nothing to memorise once you have seen where they come from.
      </div>
    </motion.div>
      </motion.div>
    )}

    {derive>=1&&<ContinueButton dark={dark} done={derive>=2} step={2} of={4} onClick={()=>setDerive(2)}
      color={pal.sand} label="The twelve candidates, built here"/>}

    {derive>=2&&(
      <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}>
    {/* 4 · THE LIST, BUILT ON THE SAME PAGE ───────────────────────────── */}
    {/* A WALL OF NUMBERS IS NOT A PRESENTATION. This used to print two
        rows of six tiles, 1 to 6 for the top AND 1 to 6 for the bottom,
        each failing tile carrying a remainder in a notation nobody had
        introduced, and then twelve signed fractions in one heap
        underneath. Simone: "un'intera lista di numeri così può confondere
        l'utente." Asking whether 5 goes into 2 is not a step in anyone's
        reasoning, and a heap of twelve shows none of the structure that
        produced it. So: each division is stated as a fact with its pairs,
        only the numbers that survive are set as chips, and the candidates
        are built in the two rows that made them, over 1 and over 2, with
        the repeats marked where they collapse. The ± is said once at the
        end instead of doubling the heap. */}
    <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",fontWeight:800,
      color:pal.ink,lineHeight:1.3,marginBottom:"0.3rem",letterSpacing:"-0.015em"}}>
      So the list is short, and here it is.
    </div>
    <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.7,marginBottom:"0.9rem"}}>
      Two divisions settle it. Which whole numbers go into{" "}
      <b style={{color:TXT(pal.sand, dark),fontWeight:800}}>6</b> for the top, and which go
      into <b style={{color:TXT(pal.warm, dark),fontWeight:800}}>2</b> for the bottom.
    </div>

    <div style={{borderRadius:16,padding:"1.1rem 1rem",marginBottom:"0.9rem",
      background:pal.card,border:`2px solid ${pal.bdr}`}}>
      {[
        {hue:pal.sand, role:"top", letter:"p", n:6,
         pairs:"6 = 1 × 6 = 2 × 3", divs:[1,2,3,6],
         aside:"4 and 5 leave a remainder, so they are not on the list."},
        {hue:pal.warm, role:"bottom", letter:"q", n:2,
         pairs:"2 = 1 × 2", divs:[1,2],
         aside:"Nothing else goes into 2 at all."},
      ].map(({hue,role,letter,n,pairs,divs,aside},ri)=>(
        <div key={role} style={{marginTop:ri?"0.9rem":0,
          paddingTop:ri?"0.9rem":0,
          borderTop:ri?`1.5px dashed ${pal.bdr}`:"none"}}>
          {/* The letter keeps its own case. This slide has just spent a card
              saying that p is the top of the fraction and q the bottom, both
              lowercase, and the house uppercase was painting the eyebrow TOP
              · P · GOES INTO 6. A capital P is not the same symbol: it is
              what this chapter calls the polynomial, p(x). */}
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
            letterSpacing:"0.12em",textTransform:"uppercase",color:TXT(hue, dark),
            marginBottom:"0.35rem"}}>{role} ·{" "}
            <span style={{textTransform:"none"}}>{letter}</span>{" "}· goes into {n}</div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:800,
            color:pal.ink,marginBottom:"0.45rem"}}>{pairs}</div>
          <div style={{display:"flex",gap:"0.35rem",flexWrap:"wrap",marginBottom:"0.35rem"}}>
            {divs.map(v=>(
              <span key={v} style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",
                fontWeight:800,minWidth:46,textAlign:"center",padding:"0.35rem 0.6rem",
                borderRadius:12,color:TXT(hue, dark),border:`2px solid ${hue}`,
                background:dark?`${hue}22`:`${hue}12`}}>{v}</span>
            ))}
          </div>
          <div style={{fontSize:"1.12rem",color:pal.ink2,lineHeight:1.55}}>{aside}</div>
        </div>
      ))}

      {/* THE LIST, in the two rows that made it. Each top over 1, then each
          top over 2, so the reader can see where every candidate came from
          and watch two of them collapse onto numbers already there. */}
      <div style={{marginTop:"1rem",paddingTop:"0.9rem",
        borderTop:`1.5px dashed ${pal.bdr}`}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
          letterSpacing:"0.12em",textTransform:"uppercase",color:pal.ink2,
          marginBottom:"0.5rem"}}>every top over every bottom</div>
        {[{q:1, items:[["1",false],["2",false],["3",false],["6",false]]},
          {q:2, items:[["1/2",false],["2/2",true],["3/2",false],["6/2",true]]}].map(({q,items})=>(
          <div key={q} style={{display:"flex",alignItems:"center",gap:"0.45rem",
            flexWrap:"wrap",marginBottom:"0.45rem"}}>
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700,
              color:pal.ink2,minWidth:62}}>over {q}</span>
            {/* A REPEAT IS NOT A MISTAKE. These two were struck through and
                greyed, which reads as "wrong" and made them hard to read at
                the same time. They are full-strength numbers that happen to
                be on the list already, so they stay legible and say so. */}
            {items.map(([t,dup])=>(
              <span key={t+q} style={{display:"inline-flex",alignItems:"baseline",
                gap:"0.3rem",fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
                fontWeight:800,padding:"0.3rem 0.55rem",borderRadius:6,
                color:dup?pal.ink2:TXT(pal.sage, dark),
                background:dup?"transparent":(dark?`${pal.sage}20`:`${pal.sage}12`),
                border:`1.5px ${dup?"dashed":"solid"} ${dup?pal.bdr:`${pal.sage}55`}`}}>
                {t}{dup && <span style={{fontSize:"max(12.4px, 0.78rem)",fontWeight:700,
                  letterSpacing:"0.06em",textTransform:"uppercase",
                  opacity:0.85}}>again</span>}
              </span>
            ))}
          </div>
        ))}
        <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.68,marginTop:"0.6rem"}}>
          <b style={{fontWeight:800}}>2/2 and 6/2 are just 1 and 3 again</b>, so the second
          row only adds two new numbers. Six distinct fractions in all, and each of them can
          be positive or negative, which makes{" "}
          <b style={{color:TXT(pal.sage, dark),fontWeight:800}}>twelve candidates</b>. An
          infinity of fractions, cut to twelve by two divisions.
        </div>
      </div>
    </div>
      </motion.div>
    )}

    {/* Gated on the stage before it in the ladder, which is derive 2 (the
        candidate list). NOT on phase>=1: this slide's phase goes 0, then 2
        for the hunt and 3 for the proof, so a band waiting for phase 1
        would never arrive at all and the hunt would be unreachable. */}
    {derive>=2&&<ContinueButton dark={dark} done={phase>=2} step={3} of={4} onClick={()=>setPhase(2)}
      color={pal.sand} label="Now use the list"/>}

    {/* phase>=2 so the hunt stays appended below forever, even once the
        phase 3 reveal is shown */}
    {phase>=2&&(
      <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}>

        {/* The polynomial, as an anchor */}
        <div style={{textAlign:"center",fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
          color:pal.sandT,fontWeight:700,marginBottom:"0.7rem",padding:"0.7rem",
          borderRadius:12,background:dark?"rgba(168,137,62,0.12)":"rgba(168,137,62,0.11)",
          border:`2px solid ${pal.sand}`,
          boxShadow:dark?`0 4px 20px ${pal.sand}33`:`0 4px 16px ${pal.sand}22`}}>
          p(x) = 2x³ − 3x² − 11x + 6
        </div>

        {/* List summary, compact */}
        <div style={{display:"flex",alignItems:"center",gap:"0.5rem",
          marginBottom:"0.8rem",flexWrap:"wrap"}}>
          <div style={{padding:"0.35rem 0.75rem",borderRadius:6,
            background:dark?`${pal.sand}20`:`${pal.sand}12`,
            border:`1.5px solid ${pal.sand}`,
            fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
            color:pal.sandT,fontWeight:800}}>p ∈ {"{1,2,3,6}"}</div>
          <div style={{color:pal.ink2,fontSize:"1.2rem"}}>÷</div>
          <div style={{padding:"0.35rem 0.75rem",borderRadius:6,
            background:dark?`${pal.warm}20`:`${pal.warm}12`,
            border:`1.5px solid ${pal.warm}`,
            fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
            color:pal.warmT,fontWeight:800}}>q ∈ {"{1,2}"}</div>
          <div style={{color:pal.ink2,fontSize:"1.2rem"}}>=</div>
          <div style={{padding:"0.35rem 0.75rem",borderRadius:6,
            background:dark?"rgba(45,90,78,0.2)":"rgba(45,90,78,0.1)",
            border:`1.5px solid ${pal.sage}`,
            fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
            color:pal.sageT,fontWeight:800}}>12 candidates</div>
        </div>

        {/* TWELVE TILES AND "TAP THEM ALL" IS NOT A LESSON. The reader
            pressed numbers in whatever order they fell and a value appeared;
            nothing was decided by them and nothing was learned from the
            order. Simone: "mi sembra troppo a casaccio e né insegna né
            coinvolge l'utente, a questo punto era meglio se glielo
            presentavi tu in modo bello". So the slide runs the search
            itself, in numeric order, one candidate every quarter second,
            with p(x) landing under each as it is tried. What the reader is
            being shown is the SHAPE of the search: twelve substitutions, in
            order, nine of them refusing and three of them not, and then it
            is over. That is the thing the theorem buys and it is visible
            only when the twelve are swept rather than poked. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",fontWeight:800,
          color:pal.ink,lineHeight:1.4,marginBottom:"0.4rem"}}>
          Every rational root <em style={{color:pal.sageT}}>must</em> be one of these twelve.
        </div>
        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.7,marginBottom:"0.9rem"}}>
          So the entire search is <b style={{fontWeight:800}}>twelve substitutions</b>. Run it
          and watch: whatever does not come back{" "}
          <b style={{color:TXT(pal.sage, dark),fontWeight:800}}>zero</b> here{" "}
          <b style={{fontWeight:800}}>does not exist</b> as a rational root of this cubic.
        </div>

        {/* The run control. One press, and the reader watches rather than
            pokes. It stays afterwards as a replay. */}
        <motion.button whileHover={{y:-2,boxShadow:`0 8px 24px ${pal.sage}55`}} whileTap={{scale:0.97}}
          data-hold="" onClick={runSweep}
          style={{width:"100%",padding:"0.85rem",marginBottom:"0.85rem",
            background:sweepDone?"transparent":pal.sageF,
            border:sweepDone?`1.5px solid ${pal.sage}`:"none",borderRadius:12,
            color:sweepDone?TXT(pal.sage, dark):"#fff",
            fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
            letterSpacing:"0.08em",textTransform:"uppercase",cursor:"pointer",
            boxShadow:sweepDone?"none":`0 6px 20px ${pal.sage}44`}}>
          {sweepN<0 ? "▶ Run all twelve" : sweepDone ? "↺ Run it again" : "running…"}
        </motion.button>

        {/* The twelve, in numeric order, so the sweep reads as a walk along
            the number line instead of as a scattered grid. */}
        <div style={{display:"grid",gridTemplateColumns:"repeat(3,1fr)",
          gap:"0.45rem",marginBottom:"0.9rem"}}>
          {SWEEP.map((v,i)=>{
            const tried = i < sweepN
            const live  = i === sweepN
            const isRoot = tried && Math.abs(poly(v))<0.001
            const pv = poly(v)
            return <motion.div key={String(v)}
              animate={live?{scale:[1,1.08,1]}:isRoot?{scale:[1,1.14,1]}:{scale:1}}
              transition={{type:"spring",stiffness:320,damping:18}}
              style={{padding:"0.6rem 0.4rem",borderRadius:12,textAlign:"center",
                border:`2px solid ${isRoot?pal.sage:live?pal.sand:tried?"#A32D2D44":pal.bdr}`,
                background:isRoot?(dark?`${pal.sage}2c`:`${pal.sage}16`)
                  :live?(dark?`${pal.sand}26`:`${pal.sand}14`)
                  :tried?(dark?"rgba(163,45,45,0.1)":"rgba(163,45,45,0.07)")
                  :(dark?"rgba(255,255,255,0.03)":"rgba(0,0,0,0.02)"),
                boxShadow:isRoot?`0 0 16px ${pal.sage}55`:"none",
                opacity:tried&&!isRoot?0.72:1,
                transition:"border-color 0.2s, background 0.2s, opacity 0.3s"}}>
              <div style={{fontFamily:"'Fraunces',serif",
                fontSize:isRoot?"1.55rem":"1.45rem",lineHeight:1.2,
                fontWeight:isRoot?800:600,
                color:TXT(isRoot?pal.sage:tried?pal.ink2:pal.ink, dark)}}>
                {labels[String(v)]}
              </div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
                marginTop:"0.2rem",lineHeight:1.3,
                color:isRoot?TXT(pal.sage, dark):tried?TXT("#A32D2D", dark):pal.ink2,
                opacity:tried||live?1:0.45}}>
                {isRoot ? "zero ✓" : tried ? `p = ${num(pv,{dp:0,signed:true})}` : live ? "…" : "p(x) ?"}
              </div>
            </motion.div>
          })}
        </div>

        {/* The verdict, and the point of the whole slide. */}
        {sweepDone && (
          <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}
            className="kaus-cardx" style={{borderRadius:16,padding:"1.1rem 1.15rem",marginBottom:"0.4rem",
              border:`2px solid ${pal.sage}`,
              background:dark?`${pal.sage}18`:`${pal.sage}0c`}}>
            <div style={{display:"flex",gap:"0.5rem",flexWrap:"wrap",marginBottom:"0.7rem"}}>
              {[0.5,-2,3].map(r=>(
                <div key={r} style={{padding:"0.45rem 0.95rem",borderRadius:12,
                  background:dark?`${pal.sage}2c`:`${pal.sage}18`,
                  border:`2px solid ${pal.sage}`,fontFamily:"'Fraunces',serif",
                  fontSize:"1.4rem",color:TXT(pal.sage, dark),fontWeight:800}}>
                  x = {labels[String(r)]}
                </div>
              ))}
            </div>
            <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.7}}>
              <b style={{fontWeight:800}}>Three came back zero. Nine did not.</b> And because
              the theorem fixed the list before you started, there is nowhere else to look:
              that is <b style={{color:TXT(pal.sage, dark),fontWeight:800}}>every rational
              root this cubic has</b>, settled in twelve lines of arithmetic.
            </div>
          </motion.div>
        )}
        {sweepDone&&<ContinueButton dark={dark} done={phase>=3} step={4} of={4} onClick={()=>setPhase(3)} color={pal.sage}
          label="Why it is guaranteed"/>}
      </motion.div>
    )}

    {phase>=3&&(
      <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}>
        <div style={{borderRadius:12,overflow:"hidden",marginBottom:"0.9rem",
          boxShadow:dark?"0 4px 20px rgba(45,90,78,0.3)":"0 4px 16px rgba(45,90,78,0.15)"}}>
          <div style={{background:pal.sageF,padding:"0.8rem 1rem"}}>
            <motion.div initial={{scale:0.6,opacity:0}} animate={{scale:1,opacity:1}}
              transition={{type:"spring",stiffness:280,damping:14}}
              style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.68rem,6.9vw,2.15rem)",letterSpacing:"-0.02em",
                color:"#fff",fontWeight:800,textAlign:"center"}}>
              x = 1/2,  x = −2,  x = 3 ✓
            </motion.div>
          </div>
          <div style={{background:dark?"rgba(45,90,78,0.12)":"rgba(45,90,78,0.11)",
            padding:"0.85rem 1rem",borderRight: `2px solid ${pal.sage}`, borderBottom: `2px solid ${pal.sage}`, borderLeft: `2px solid ${pal.sage}`,borderTop:"none"}}>
            <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.85}}>
              All three roots were in the 12 candidates, and the theorem{" "}
              <em>guarantees</em> that: if a rational root exists, it is on the list.
              <strong style={{color:pal.sageT}}> No guessing. No infinite search.</strong>
            </div>
          </div>
        </div>

        {/* Payoff: why it is guaranteed, once it is proved on a real case */}
        <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}
          style={{background:dark?"rgba(168,137,62,0.1)":"rgba(168,137,62,0.11)",
            borderRadius:12,padding:"0.9rem 1rem",marginBottom:"0.9rem",
            border:`1.5px solid ${pal.sand}55`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",
            color:pal.sandT,fontWeight:800,textTransform:"uppercase",letterSpacing:"0.08em",marginBottom:"0.45rem"}}>
            why it’s guaranteed
          </div>
          {/* A lead line, then a card per half, colour matched to the p and
              q lists built by hand above. As six flat lines in one block the
              two halves of the argument, what p is forced to do and what q
              is forced to do, run together. */}
          <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.8,marginBottom:"0.75rem"}}>
            Plug p/q into the polynomial and multiply everything by q³ to clear the fractions.
            Now look at what each term is forced to carry.
          </div>
          <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(215px, 100%), 1fr))",gap:"0.6rem"}}>
            <div style={{borderRadius:12,padding:"0.85rem 0.95rem",
              border:`2px solid ${pal.sand}`,background:dark?`${pal.sand}12`:`${pal.sand}08`}}>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",fontWeight:800,
                color:pal.sandT,lineHeight:1.2,marginBottom:"0.3rem"}}>p divides the constant</div>
              <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.6}}>
                Every term except the constant one now carries a factor of{" "}
                <b style={{color:pal.sandT}}>p</b>. For the sum to reach zero, p has to divide{" "}
                a₀q³ too. And p/q is in lowest terms, so{" "}
                <b style={{color:pal.sandT}}>p shares no factor with q³</b>: the only way left is
                for p to divide a₀ itself.
              </div>
            </div>
            <div style={{borderRadius:12,padding:"0.85rem 0.95rem",
              border:`2px solid ${pal.warm}`,background:dark?`${pal.warm}12`:`${pal.warm}08`}}>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",fontWeight:800,
                color:pal.warmT,lineHeight:1.2,marginBottom:"0.3rem"}}>q divides the lead</div>
              <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.6}}>
                Every term except the leading one carries a factor of{" "}
                <b style={{color:pal.warmT}}>q</b>, by exactly the same argument, so the leading
                coefficient must be divisible by q.
              </div>
            </div>
          </div>
          <div style={{marginTop:"0.85rem",fontSize:"1.3rem",color:pal.ink,lineHeight:1.8}}>
            No exceptions, and that is what makes the theorem worth having. Note which way the
            guarantee points: <b style={{color:pal.sandT}}>every rational root is on the list</b>,
            not every number on the list is a root. Most of your 12 were not.
          </div>
          <div style={{marginTop:"0.6rem",fontSize:"1.3rem",fontWeight:600,color:pal.ink,lineHeight:1.8}}>
            The negative result is the sharper half. Tap all twelve, find nothing, and you have
            not failed: you have <b style={{color:pal.ink}}>proved</b> this polynomial has no
            rational root at all, and that any real root it does have is irrational.
          </div>
        </motion.div>

        <LevelBadge dark={dark} label="RRT: factors of constant ÷ factors of lead = all candidates"/>
        <Next dark={dark} onClick={next} label="What the coefficients already knew →"/>
      </motion.div>
    )}
    </>}
  </>
}

// ── PolySlide5: Vieta, read the roots off the coefficients ────────────────────

// The bridge between slides, the same device Limits and Function use: a
// slide ends by saying what the next one does and why it is the next thing.
// THE "NEXT UP" BLOCK IS GONE FROM EVERY SLIDE IN THIS CHAPTER.
// Each one previewed the slide after it: what tool was coming, what would
// go wrong next, what was still waiting. Simone, on the same blocks in
// Function: a slide is not a trailer for the next slide, and a reader who
// has just finished a piece of work should be left holding that piece of
// work, not told what they have not seen yet. The component went with the
// last usage; the "Continue" button says where the reader is going, which
// is all the hand-off anybody needed.

function PolySlide5({next, dark}) {
  const tally = useSlideTallies()
  const pal = P(dark)
  const deal = useDeal(3)        // the Vieta spot, phase 1
  const deal2 = useDeal(4)       // the b and c readout later on
  // Phase 0: the numbers themselves, no hints, just a polynomial and its
  //          roots
  // Phase 1: verify on a second polynomial of the reader’s choice, integer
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
  // The selector opens with one of the four already selected, so there is
  // no state saying whether the READER chose it. The cue pill above the
  // buttons needs exactly that, to stop asking once they have.
  const [poly1Picked, setPoly1Picked] = useState(false)
  const [revealed1, setRevealed1] = useState(false)
  const p1 = poly1Options[poly1Idx]

  // Phase 2, the Root Lab: dial two roots and watch the polynomial build
  // itself live. The dials are a free, always-live, untargeted drag, and
  // reaching the confidence-check MCQ only requires having moved each of
  // them at least once. Landing on the exact target is a bonus payoff line,
  // never a requirement: gating advancement on a position or a tolerance is
  // what the standard forbids.
  // Seeded apart, not both at 0: at 0 and 0 the two dots, the span and the
  // midpoint tick all land on the same pixel and the reader sees one marker
  // with nothing between it. −3 and 1 open with a visible span, a midpoint
  // at −1, and b = 2, c = −3, which is neither of the bonus targets.
  const [r1, setR1] = useState(-3)
  const [r2, setR2] = useState(1)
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
  const [mcq2Note, setMcq2Note] = useState("")
  const mcq2CorrectRef = sharedCorrectMsgRef, mcq2WrongRef = sharedWrongMsgRef
  // A TARGET USED TO LIVE HERE. The lab printed "bonus target: x² + x − 12"
  // beside the dials, turned the live quadratic green and ticked it when
  // the reader landed on that one pair. It worked against the only thing
  // the lab exists to say, which is that b = −(r₁+r₂) and c = r₁·r₂
  // HOWEVER you turn the dials: singling out one pair as the thing to reach
  // says the opposite, that one pair is the point and the rest is wandering.
  // A playground with a goal in it is not a playground.
  const labB = -(r1+r2)
  const labC = r1*r2
  const bothTouched = r1Touched && r2Touched

  // Phase 3: predict from coefficients, 3 rounds, no sliders
  const predict3 = [
    {b:-11, c:28, sum:11, prod:28, label:"x²−11x+28"},
    {b:-9,  c:18, sum:9,  prod:18, label:"x²−9x+18"},
    {b:-13, c:40, sum:13, prod:40, label:"x²−13x+40"},
  ]
  const [p3answers, setP3Answers] = useState([{},{},{}])
  // The same test the "all done" card runs, named once so the Vieta-at-any-
  // degree card below it can wait for the same moment instead of standing
  // open while the three challenges are still unanswered.
  const predict3AllDone = (() => {
    const challenges = [
      {fields:[{key:"b",check:(v)=>Number(v)===-7},{key:"c",check:(v)=>Number(v)===10}]},
      {fields:[{key:"c",check:(v)=>Number(v)===12},{key:"r",check:(v)=>Number(v)===4}]},
      {fields:[{key:"r1",check:(v)=>Number(v)===-4||Number(v)===-5},
               {key:"r2",check:(v)=>(Number(v)===-4||Number(v)===-5)&&Number(v)!==Number(p3answers[2]?.r1??0)}]},
    ]
    return predict3.every((_,i)=>challenges[i].fields.every(f=>f.check(p3answers[i]?.[f.key]??'')))
  })()

  useEffect(()=>{
    if(phase===0) return piPresence("exploring", 5000)
    if(phase===1) return piPresence("thinking_aloud", 6000)
    if(phase===2) return piPresence("reading", 5000)
    return ()=>piSilence()
  },[phase])

  const [noticedReaction, setNoticedReaction] = useState("")
  const [noticedNote, setNoticedNote] = useState("")
  const noticedCorrectRef = sharedCorrectMsgRef, noticedWrongRef = sharedWrongMsgRef

  function pickNoticed(i) {
    // Locks on the RIGHT answer only. The guard used to be "answered at
    // all", and the wrong pick was wiped after 900ms, which is what
    // unlocked it. Keeping the wrong pick on screen without changing the
    // guard would have locked the reader out of their own question, so
    // the two go together: the mistake and its reading stay up, and the
    // next pick replaces them.
    if(noticed===1) return
    setNoticed(i)
    tally.mark("noticed", i===1)
    if(i===1) {
      playSound("discover")
      setNoticedReaction(randomVariant(CORRECT_LINES, noticedCorrectRef))
      // No auto-advance: the ContinueButton below moves to phase 1.
    } else {
      playSound("wrong")
      setNoticedReaction(randomVariant(POLY_WRONG_LINES, noticedWrongRef))
      // Two wrong options, two different mistakes, so two different notes.
      // One shared note telling both readers the same thing is the shrug
      // this chapter does not give anywhere else.
      // THE FIRST NOTE WAS AN EXPERIMENT WRITTEN OUT AS A SENTENCE.
      // It asks the reader to try two quadratics and compare what came out,
      // and it said so in one run of five clauses, which measured fourteen
      // lines at twenty characters a line inside the note. The two tries are
      // the whole argument, so they are set as two tries: the quadratic in
      // mono, its roots under it, and the reading of the pair below both.
      setNoticedNote(i===0
        ? <>
            <div>Size is not the relationship. Here is the same b twice, with c bigger
              than |b| in both, and two different answers.</div>
            {[
              {q:"x² − 7x + 12", r:"roots 3 and 4, one apart"},
              {q:"x² − 7x + 10", r:"roots 2 and 5, three apart"},
            // pal.red AND pal.redT DO NOT EXIST IN THIS MODULE. This note is
            // the wrong-answer panel, and the wrong-answer red in this file is
            // the literal #A32D2D, used sixty-three times; `pal.red` resolved
            // to undefined, so the rule between the two tries was never drawn
            // and the two quadratics were set in body ink. Found by
            // rendercheck the first time it was run over the whole tree
            // rather than over an empty argument list.
            ].map((t,k)=>(
              <div key={t.q} style={{marginTop:"0.5rem",paddingTop:k?"0.5rem":0,
                borderTop:k?`1px solid #A32D2D2e`:"none"}}>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.05rem",fontWeight:700,
                  color:TXT("#A32D2D", dark),letterSpacing:"0.02em"}}>{t.q}</div>
                <div style={{marginTop:"0.12rem"}}>{t.r}</div>
              </div>
            ))}
            <div style={{marginTop:"0.6rem"}}>Which is bigger never told you how far apart they
              sit. Add the roots and multiply them instead, and compare each with a
              coefficient.</div>
          </>
        : "The arithmetic is right and the sign is not. b is −5, and 2 + 3 is +5, so the sum matches b with its sign turned over, not b itself. The product does land on c untouched. Expand (x−2)(x−3) and watch where that one minus comes from.")
    }
  }

  function pickMcq2(i) {
    // Locks on the RIGHT answer only. The guard used to be "answered at
    // all", and the wrong pick was wiped after 900ms, which is what
    // unlocked it. Keeping the wrong pick on screen without changing the
    // guard would have locked the reader out of their own question, so
    // the two go together: the mistake and its reading stay up, and the
    // next pick replaces them.
    if(mcqAns2===0) return
    setMcqAns2(i)
    tally.mark("mcq2", i===0)
    if(i===0) {
      playSound("discover")
      setMcq2Reaction(randomVariant(CORRECT_LINES, mcq2CorrectRef))
      // No auto-advance: the ContinueButton below moves to phase 3.
    } else {
      playSound("wrong")
      setMcq2Reaction(randomVariant(POLY_WRONG_LINES, mcq2WrongRef))
      // Three wrong options, three different mistakes, so three different
      // notes. One shared note sends every reader back to the same place
      // whichever way they went wrong, which is the shrug this chapter
      // gives nowhere else.
      setMcq2Note(i===1
        ? "The product settles that they match, and it is the sum that settles which. Two negatives add to something negative, but the sum here is −b = +7. So they are not both negative."
        : i===2
        ? "One of each would make the product negative, because a positive times a negative is negative. The product here is c = 12, which is positive, so they cannot be on opposite sides of zero."
        : "The two numbers above settle it without the roots. The product is 12, positive, so the two roots share a sign; the sum is 7, positive, so that shared sign is positive. Neither step needed to know what the roots are.")
    }
  }


  // Every wrong answer on this slide used to draw a line from one shared
  // pool, so it said the same thing whatever had been missed. Pi now
  // arrives with the hint for the question actually in front of the
  // reader.

  return <>
    {/* The coach line is one sentence. */}
    <SlideIntro dark={dark} beats={[
      { mood:"exploring", eyebrow:"Coach Pi",
        text:"The roots are hiding inside the coefficients. Go and get them." },
    ]}/>
    <motion.div initial={{opacity:0,y:-10}} animate={{opacity:1,y:0}} transition={{duration:0.4}}>
      <SlideEyebrow dark={dark} color={pal.sage}>Vieta’s Formulas</SlideEyebrow>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.68rem,6.9vw,2.16rem)",fontWeight:800,letterSpacing:"-0.015em",
        color:pal.ink,lineHeight:1.25,marginBottom:"0.7rem"}}>
        Something strange is hiding
        <br/><em style={{color:pal.sageT}}>inside these coefficients.</em>
      </div>
      {/* THE THREAD: this slide opens from what the last one left behind. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.24rem,4vw,1.34rem)",
        fontWeight:500,color:pal.ink,lineHeight:1.6,
        marginTop:"0.75rem",marginBottom:"1rem",
        padding:"0.85rem 1rem",borderRadius:14,
        borderLeft:`5px solid ${pal.sand}`,
        background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>
        You can now build a shortlist of candidate roots and test your way through it. This slide
        runs the other way round: the coefficients have been carrying the answer the whole time.
        Quadratic Equations showed you that much on a parabola, by dragging two roots about and
        watching b and c write themselves. The question here is how far up the degrees it goes.
      </div>
    </motion.div>

    {/* Phase 0: show the polynomial and its roots and let the reader notice.
        phase>=0 is always true, so this stays appended once answered */}
    {phase>=0&&(<>
      <motion.div initial={{opacity:0,x:-16}} animate={{opacity:1,x:0}} transition={{delay:0.2,duration:0.5}}
        style={{borderLeft:`4px solid ${pal.sage}`,paddingLeft:"0.9rem",marginBottom:"0.9rem"}}>
        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.8}}>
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
        className="kaus-cardx" style={{background:dark?"#1a1510":"#faf7f2",borderRadius:12,
          padding:"1.2rem 1.4rem",marginBottom:"0.9rem",
          border:`1.5px solid ${pal.bdr}`,
          boxShadow:dark?"0 4px 24px rgba(0,0,0,0.4)":"0 4px 20px rgba(0,0,0,0.08)"}}>

        {/* The quadratic is the object here, so it is the hero. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.75rem,7.2vw,2.3rem)",
          fontWeight:800,textAlign:"center",color:pal.ink,marginBottom:"1rem",
          letterSpacing:"-0.02em",lineHeight:1.2}}>
          x² − <span style={{color:pal.sageT}}>5</span>x + <span style={{color:pal.warmT}}>6</span>
        </div>

        {/* minmax(0, 1fr) and not a bare 1fr: a 1fr track will not go
            below the widest unbreakable thing in it, and "X COEFFICIENT"
            set in uppercase mono is wider than a third of 320, so the row
            pushed the page sideways on the narrowest phones. With the
            floor at 0 the track shrinks and the two-word label wraps. */}
        <div style={{display:"grid",gridTemplateColumns:"repeat(3, minmax(0, 1fr))",
          gap:"0.5rem",marginBottom:"0.9rem"}}>
          {[
            {label:"leading", val:"a = 1",  col:pal.ink2},
            {label:"x coefficient", val:"b = −5", col:pal.sage},
            {label:"constant",  val:"c = 6",  col:pal.warm},
          ].map(({label,val,col})=>(
            <div key={label} style={{textAlign:"center",padding:"0.6rem 0.3rem",
              borderRadius:9,background:dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.03)",
              border:`1px solid ${pal.bdr}`}}>
              {/* The fluid size bottomed out at 0.68rem, under eleven
                  pixels, so that "X COEFFICIENT" could hold one line in a
                  third of a phone. It is allowed to wrap now instead: the
                  label box reserves the two lines in all three cells, so
                  the values still share a baseline and nothing on the
                  screen is set smaller than it deserves. */}
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
                lineHeight:1.25,minHeight:"2.5em",display:"flex",alignItems:"center",
                justifyContent:"center",
                color:pal.ink2,marginBottom:"0.2rem",textTransform:"uppercase"}}>{label}</div>
              {/* "b = −5" broke after the equals in a third of a phone,
                  which turns one reading into two. The value is six
                  characters: it holds one line or it is not worth printing. */}
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.03rem,4.4vw,1.4rem)",
                whiteSpace:"nowrap",
                color:TXT(col, dark),fontWeight:800}}>{val}</div>
            </div>
          ))}
        </div>

        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"0.7rem"}}>
          {[
            {label:"root 1", val:"r₁ = 2", col:pal.sage},
            {label:"root 2", val:"r₂ = 3", col:pal.sage},
          ].map(({label,val,col})=>(
            <div key={label} style={{textAlign:"center",padding:"0.8rem 0.5rem",
              borderRadius:12,background:dark?`${col}14`:`${col}09`,
              border:`2px solid ${col}55`}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
                color:pal.ink2,marginBottom:"0.2rem",textTransform:"uppercase"}}>{label}</div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"2rem",
                color:TXT(col, dark),fontWeight:800}}>{val}</div>
            </div>
          ))}
        </div>
      </motion.div>

      <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}} transition={{delay:0.6}}>
      <Arena dark={dark} col={pal.sage}>
        {/* Flavour `quick`: two bits of arithmetic on 2 and 3, and no rule
            named yet for the learner to apply. */}
        <ChallengeIntro dark={dark} accent={pal.sage} topic="Roots against coefficients" flavour="quick"
          answered={noticed!==null}
          question={<QPrompt dark={dark} col={pal.sage}>
            Put the roots <span style={{color:pal.sageT}}>2</span> and{" "}
            <span style={{color:pal.sageT}}>3</span> next to the coefficients{" "}
            <span style={{color:pal.sageT}}>b = −5</span> and{" "}
            <span style={{color:pal.warmT}}>c = 6</span>. What do you notice?
          </QPrompt>}/>
        <div style={OPT_GRID}>
        {deal.map((o,p)=>{ const opt=[
          /* The third option used to read "the roots are both positive,
             which explains why all coefficients are positive or negative",
             which says nothing: every coefficient is positive or negative,
             so there is nothing there to be right or wrong about, and a
             reader eliminates it without doing any mathematics. It is the
             sign-flip trap now, which is the actual mistake people make
             here and the one thing the right answer has to get past. */
          "c = 6 is bigger than b = −5, so the roots must be close together",
          "2+3=5 which matches −b, and 2×3=6 which matches c exactly",
          "2+3=5 matches b and 2×3=6 matches c, so the sum IS b and the product IS c",
        ][o]
          const sel=noticed===o, right=o===1
          const isCorrectPick=sel&&right, isWrongPick=sel&&!right
          const solvedQ=noticed===1
          const dimmed=solvedQ&&!sel
          const {hue,hueT,style}=optStyle({dark,i:p,isCorrectPick,isWrongPick,dimmed,locked:solvedQ})
          return <motion.button key={o} {...optAnim(p,isWrongPick,dimmed)}
            whileHover={!solvedQ?{y:-3,scale:1.02,boxShadow:`0 10px 24px ${hue}3d`}:{}}
            whileTap={!solvedQ?{scale:0.975}:{}} onClick={()=>pickNoticed(o)}
            style={style}>
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",width:"clamp(30px, 8.4vw, 36px)",height:"clamp(30px, 8.4vw, 36px)",flexShrink:0,
              fontWeight:800,display:"flex",alignItems:"center",justifyContent:"center",borderRadius:12,
              background:isCorrectPick?pal.sageF:isWrongPick?"#A32D2D":`${hue}1f`,
              border:`1.5px solid ${isCorrectPick?pal.sage:isWrongPick?"#A32D2D":`${hue}80`}`,
              color:TXT((isCorrectPick||isWrongPick)?"#fff":hueT, dark)}}>
              {isCorrectPick?"✓":isWrongPick?"✗":String.fromCharCode(65+p)}
            </span>
            <span style={{minWidth:0}}>{opt}</span>
          </motion.button>
        })}
        </div>
        {/* The hint points at the arithmetic to try and stops there.
            Telling the reader to expand (x−2)(x−3) hands over the
            explanation’s own argument before the question. */}
        <HintButton dark={dark} accent={pal.sage}
          tip={<>Five numbers are on the screen, two roots and three coefficients. Some of them are made out of the others.</>}
          hint={[
            <>Do the two easiest things you can do to 2 and 3, and write both results down.</>,
            <>Now hunt for each result among <strong>b = −5</strong> and <strong>c = 6</strong>, signs included.</>,
          ]}/>
        <AnimatePresence>
          {noticed!==null&&(
            <CoachReaction dark={dark} solved={noticed===1} reaction={noticedReaction} wrongNote={noticedNote}
              takeaway={noticed===1 ? <>The roots are already sitting inside the coefficients, as their sum and their product. You do not have to solve anything to read them out.</> : undefined}
              explanation={noticed===1
                ? <>
                    <ExFacts dark={dark} accent={pal.sage} items={[
                      { term:"2 + 3 = 5", read:"is −b, so with b at −5 the sum turns up with its sign flipped." },
                      { term:"2 × 3 = 6", read:"is c, the product landing on the constant term untouched.", color:pal.warmT },
                    ]}/>
                    <ExNote dark={dark} accent={pal.sage} label="Why it is not a coincidence">
                      Expanding <strong>(x−2)(x−3)</strong> builds the middle coefficient out of the sum and the
                      constant out of the product. The pattern was assembled by the multiplication itself.
                    </ExNote>
                  </>
                : "Nothing is shown before you commit. Reading the reasoning for an answer you have not chosen is reading, not thinking."}/>
          )}
        </AnimatePresence>
        {noticed===1&&<ContinueButton dark={dark} done={phase>=1} onClick={()=>setPhase(1)} color={pal.sage} label="Why it happens"/>}
      </Arena>
      </motion.div>
    </>)}

    {/* Phase 1: check a second polynomial, integer roots only, reader’s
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
        <CuePill dark={dark} col={pal.sage} style={{marginTop:"0.5rem"}}
          done={poly1Picked} doneLabel="Second case up">Pick another</CuePill>
      </motion.div>

      {/* Polynomial selector: 4 buttons, not sliders */}
      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"0.5rem",marginBottom:"0.9rem"}}>
        {poly1Options.map((p,i)=>(
          i===0 ? null : // skip the one already used in phase 0
          <motion.button key={i} whileHover={poly1Idx!==i?{scale:1.03,y:-1}:{}} whileTap={{scale:0.97}}
            onClick={()=>{ setPoly1Idx(i); setRevealed1(false); setPoly1Picked(true) }}
            style={{padding:"0.8rem",borderRadius:12,cursor:"pointer",transition:"border-color 0.2s,background 0.2s",
              border:`2px solid ${poly1Idx===i?pal.sage:pal.bdr}`,
              background:poly1Idx===i?dark?"rgba(45,90,78,0.18)":"rgba(45,90,78,0.1)":dark?"rgba(255,255,255,0.03)":"rgba(0,0,0,0.02)",
              fontFamily:"'Fraunces',serif",fontSize:"1.4rem",
              color:TXT(poly1Idx===i?pal.sageT:pal.ink, dark),fontWeight:poly1Idx===i?800:600}}>
            {p.label}
          </motion.button>
        ))}
      </div>

      {/* Show selected polynomial cleanly */}
      <motion.div key={poly1Idx}
        initial={{opacity:0,y:4}} animate={{opacity:1,y:0}}
        className="kaus-cardx" style={{background:dark?"#1a1510":"#faf7f2",borderRadius:12,
          padding:"1rem 1.2rem",marginBottom:"0.8rem",
          border:`1.5px solid ${pal.bdr}`}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.75rem,7.2vw,2.3rem)",letterSpacing:"-0.02em",
          fontWeight:800,textAlign:"center",color:pal.ink,marginBottom:"0.7rem",lineHeight:1.25}}>
          {/* All four cases are written x² − Bx + C with B and C positive,
              which the four option labels above already print that way, so
              the signs are literal here rather than computed. */}
          x² − <span style={{color:pal.sageT}}>{num(-p1.b)}</span>x + <span style={{color:pal.warmT}}>{num(p1.c)}</span>
        </div>

        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"0.5rem",marginBottom:"0.7rem"}}>
          {[{label:"b",val:p1.b,col:pal.sage},{label:"c",val:p1.c,col:pal.warm}].map(({label,val,col})=>(
            <div key={label} style={{textAlign:"center",padding:"0.5rem",borderRadius:6,
              border:`1.5px solid ${col}44`,background:dark?`${col}10`:`${col}07`}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",color:pal.ink2,textTransform:"uppercase"}}>{label} =</div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",color:TXT(col, dark),fontWeight:800}}>{num(val)}</div>
            </div>
          ))}
        </div>

        {!revealed1&&(
          <motion.button whileHover={{ y:-2, boxShadow:`0 6px 18px ${pal.sage}44` }} whileTap={{scale:0.97}} onClick={()=>setRevealed1(true)}
            style={{width:"100%",padding:"0.75rem",background:pal.sageF,border:"none",
              borderRadius:12,color:"#fff",fontSize:"1.12rem",fontWeight:700,cursor:"pointer",transition:"box-shadow 0.2s"}}>
            Show me the roots →
          </motion.button>
        )}

        {revealed1&&(
          <motion.div initial={{opacity:0,y:4}} animate={{opacity:1,y:0}}>
            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"0.5rem",marginBottom:"0.7rem"}}>
              {[{label:"r₁",val:p1.r1},{label:"r₂",val:p1.r2}].map(({label,val})=>(
                <div key={label} style={{textAlign:"center",padding:"0.6rem",borderRadius:9,
                  background:dark?"rgba(45,90,78,0.14)":"rgba(45,90,78,0.11)",
                  border:`2px solid ${pal.sage}55`}}>
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",color:pal.ink2}}>{label} =</div>
                  <div style={{fontFamily:"'Fraunces',serif",fontSize:"2rem",color:pal.sageT,fontWeight:800}}>{num(val)}</div>
                </div>
              ))}
            </div>

            {/* Now check: show sum and product with the coefficients */}
            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"0.5rem"}}>
              {[
                {left:`${num(p1.r1)}+${num(p1.r2)}=${num(p1.r1+p1.r2)}`, right:`−b = ${num(-p1.b)}`, match:p1.r1+p1.r2===-p1.b, col:pal.sage, label:"sum"},
                {left:`${num(p1.r1)}×${num(p1.r2)}=${num(p1.r1*p1.r2)}`, right:`c = ${num(p1.c)}`, match:p1.r1*p1.r2===p1.c, col:pal.warm, label:"product"},
              ].map(({left,right,match,col,label})=>(
                <motion.div key={label}
                  initial={{scale:0.9,opacity:0}} animate={{scale:1,opacity:1}}
                  transition={{type:"spring",stiffness:260}}
                  style={{padding:"0.6rem 0.5rem",borderRadius:12,textAlign:"center",
                    background:dark?`${col}15`:`${col}09`,
                    border:`2px solid ${match?col:pal.bdr}`}}>
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",color:pal.ink,fontWeight:700,marginBottom:"0.25rem"}}>{left}</div>
                  <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",
                    color:TXT(match?col:"#A32D2D", dark),fontWeight:800}}>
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
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",color:pal.ink,
            fontWeight:800,marginBottom:"0.55rem",lineHeight:1.4,letterSpacing:"-0.015em"}}>
            It holds again.
            <br/><span style={{color:pal.sageT}}>There’s a reason.</span>
          </div>
          <BigSeam dark={dark} done={phase>=2} color={pal.sageF} onClick={()=>setPhase(2)}
            label="Show me why it always works"/>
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
          <CuePill dark={dark} col={pal.sage} glyph="↔" kind="drag"
            done={r1Touched&&r2Touched} doneLabel="Both moved">Drag both</CuePill>
          <span style={{fontSize:"1.2rem",color:pal.ink2}}>
            any two you like
          </span>
        </div>
      </motion.div>

      <div style={{background:dark?"#1a1510":"#faf7f2",borderRadius:12,
        border:`2px solid ${pal.bdr}`,padding:"1.1rem",marginBottom:"0.9rem",
        boxShadow:dark?"0 4px 24px rgba(0,0,0,0.4)":"0 4px 20px rgba(0,0,0,0.08)"}}>

        <div style={{marginBottom:"0.9rem"}}>
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"baseline",
            fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,
            color:pal.ink2,marginBottom:"0.35rem"}}>
            <span>r₁ · first root</span>
            <motion.span key={r1} initial={{scale:1.3}} animate={{scale:1}}
              transition={{type:"spring",stiffness:420,damping:17}}
              style={{display:"inline-block",color:pal.sageT,fontWeight:800,
                fontFamily:"'Fraunces',serif",fontSize:"1.7rem"}}>{num(r1)}</motion.span>
          </div>
          <FancyRange value={r1} min={-6} max={6} step={1} color={pal.sage} dark={dark}
            ariaLabel="first root r1" valueText={`r1 = ${r1}`}
            onChange={e=>{ setR1(Number(e.target.value)); setR1Touched(true) }}/>
        </div>

        <div style={{marginBottom:"1rem"}}>
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"baseline",
            fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,
            color:pal.ink2,marginBottom:"0.35rem"}}>
            <span>r₂ · second root</span>
            <motion.span key={r2} initial={{scale:1.3}} animate={{scale:1}}
              transition={{type:"spring",stiffness:420,damping:17}}
              style={{display:"inline-block",color:pal.warmT,fontWeight:800,
                fontFamily:"'Fraunces',serif",fontSize:"1.7rem"}}>{num(r2)}</motion.span>
          </div>
          <FancyRange value={r2} min={-6} max={6} step={1} color={pal.warm} dark={dark}
            ariaLabel="second root r2" valueText={`r2 = ${r2}`}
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
        {/* The cards below print the sum and the product. This line is
            where the sum stops being arithmetic: the midpoint tick sits
            exactly halfway between the two roots and is half the sum, so
            dragging a root drags the tick, and b following it is something
            watched rather than asserted. */}
        <svg role="img" aria-label={`A number line from minus 6 to 6. Two dots sit on it, at ${say(r1,0)} and at ${say(r2,0)}, with the span between them drawn, and a tick marks the middle of that span at ${say((r1+r2)/2)}, which is half their sum.`}
          viewBox="0 0 280 62" width="100%" style={{display:"block",marginBottom:"0.8rem"}}>
          <line x1={10} y1={30} x2={270} y2={30} stroke={dark?"#3a3028":"#c8c0b4"} strokeWidth={1.5}/>
          {[-6,-4,-2,0,2,4,6].map(t=>(
            <line key={t} x1={10+(t+6)*(260/12)} y1={26} x2={10+(t+6)*(260/12)} y2={34}
              stroke={dark?"#3a3028":"#c8c0b4"} strokeWidth={1}/>
          ))}
          <text x={10} y={56} fontSize={12.4} fontFamily="DM Mono" fontWeight="bold" fill={pal.ink2}>−6</text>
          <text x={10+6*(260/12)-7} y={56} fontSize={12.4} fontFamily="DM Mono" fontWeight="bold" fill={pal.ink2}>0</text>
          <text x={256} y={56} fontSize={12.4} fontFamily="DM Mono" fontWeight="bold" fill={pal.ink2}>6</text>
          {/* the span between the roots, and its midpoint = (r₁+r₂)/2 */}
          {/* Every animated attribute also carries the current value
              statically. Supplied ONLY through `animate`, x1/x2/cx/x are
              missing from the element until framer’s first commit, SVG reads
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
            animate={{attrX:10+((r1+r2)/2+6)*(260/12)}}
            transition={{type:"spring",stiffness:300,damping:24}}
            y={8} fontSize={12.4} textAnchor="middle" fontFamily="DM Mono"
            /* A HUE IS A FILL, NOT A TEXT COLOUR: pal.sand as type measures
               2.9:1 on this card in the light theme, under the 4.5:1 every
               HTML label in the chapter already clears through TXT. The two
               dots below keep the raw hue, which is what a fill is for. */
            fill={TXT(pal.sand, dark)} fontWeight="bold">midpoint {num((r1+r2)/2, {dp:1})}</motion.text>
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
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",color:pal.ink2}}>
                {lhs} <span style={{opacity:0.7}}>{tag}</span>
              </div>
              <motion.div key={val} initial={{scale:1.35}} animate={{scale:1}}
                transition={{type:"spring",stiffness:420,damping:17}}
                style={{fontFamily:"'DM Mono',monospace",fontSize:"2rem",fontWeight:800,
                  color:TXT(col, dark),lineHeight:1.15}}>
                {num(val)}
              </motion.div>
              <div style={{fontSize:"1.03rem",color:pal.ink2,lineHeight:1.4}}>{sub}</div>
            </div>
          ))}
        </div>

        {/* Live factored form */}
        <div style={{textAlign:"center",fontFamily:"'Fraunces',serif",fontSize:"1.5rem",
          fontWeight:700,color:pal.ink2,marginBottom:"0.5rem"}}>
          {factoredPair(r1, r2)}
        </div>

        {/* Live expanded form, recomputed on every drag */}
        <motion.div key={`${r1}-${r2}`} initial={{opacity:0,y:4}} animate={{opacity:1,y:0}}
          style={{textAlign:"center",fontFamily:"'Fraunces',serif",fontSize:"clamp(1.75rem,7.2vw,2.3rem)",fontWeight:800,
            letterSpacing:"-0.02em",lineHeight:1.25,
            color:pal.ink,padding:"0.8rem",borderRadius:12,
            background:dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.03)"}}>
          {monicQuadratic(labB, labC)}
        </motion.div>
      </div>

      {/* Reaching the confidence-check MCQ only requires having moved BOTH
          dials at least once, never a position or tolerance gate. There is
          no position worth reaching: the relationship the lab is showing
          holds at every one of them. */}
      <AnimatePresence>
        {bothTouched&&(
          <motion.div initial={{opacity:0,y:8,scale:0.97}} animate={{opacity:1,y:0,scale:1}}
            transition={{type:"spring",stiffness:280,damping:18}}>
            <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.9rem",
              background:dark?"rgba(45,90,78,0.14)":"rgba(45,90,78,0.11)",
              border:`2px solid ${pal.sage}`}}>
              {/* The observation, the rule at hero size, and the reason it
                  cannot fail, as three beats rather than one paragraph
                  repeated across both branches. */}
              <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.8,marginBottom:"0.5rem"}}>
                <>With r₁={r1}, r₂={r2}: b={labB}, c={labC}.</>
              </div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:800,
                color:pal.sageT,lineHeight:1.45,marginBottom:"0.5rem"}}>
                b = −(r₁+r₂) &nbsp;·&nbsp; c = r₁·r₂
              </div>
              <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.8}}>
                However you turn those dials. And the minus is not a convention:{" "}
                <b style={{color:pal.sageT}}>(x−r₁)(x−r₂) = x² − (r₁+r₂)x + r₁r₂</b>, because each
                bracket hands over its root with a minus, so the two minuses add in the x term and
                cancel each other in the constant. Nothing to memorise, just the expansion.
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
            <div className="kaus-cardx" style={{borderRadius:16,padding:"1.1rem 1.2rem",marginBottom:"1rem",
              border:`2px solid ${pal.sand}`,background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
                letterSpacing:"0.1em",textTransform:"uppercase",color:pal.sandT,marginBottom:"0.5rem"}}>
                What if the x² has a number in front?
              </div>
              <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.8,marginBottom:"0.7rem"}}>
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
              <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(200px, 100%), 1fr))",gap:"0.6rem"}}>
                {[
                  {col:pal.sage,eq:"r₁ + r₂ = −b/a",lbl:"sum"},
                  {col:pal.warm,eq:"r₁ · r₂ = c/a",lbl:"product"},
                ].map(({col,eq,lbl},i)=>(
                  <div key={i} style={{borderRadius:12,padding:"0.8rem 0.9rem",textAlign:"center",
                    border:`2px solid ${col}`,background:dark?`${col}12`:`${col}08`}}>
                    <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
                      letterSpacing:"0.07em",textTransform:"uppercase",color:TXT(col, dark),marginBottom:"0.25rem"}}>{lbl}</div>
                    <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",fontWeight:800,
                      color:TXT(col, dark),lineHeight:1.25}}>{eq}</div>
                  </div>
                ))}
              </div>
              <div style={{marginTop:"0.85rem",fontSize:"1.3rem",color:pal.ink,lineHeight:1.8}}>
                Match coefficients and it falls out: b = −a(r₁+r₂) and c = a·r₁r₂. Divide each by
                a and you have the general form. The monic version you dialled in is just this one
                with <b style={{color:pal.warmT}}>a = 1</b>.
              </div>
              <div style={{marginTop:"0.7rem",fontSize:"1.3rem",color:pal.ink,lineHeight:1.8}}>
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
            {/* The question used to read "sum 7 and product 12, what are b
                and c", which is the two relations printed above it with two
                numbers put in. The claim this block makes is that Vieta
                answers questions about the roots WITHOUT finding them, so
                the question is one of those: the signs of the roots, which
                neither relation states and neither option list prints. */}
            <ChallengeIntro dark={dark} accent={pal.sage} topic="What the two numbers already settle" flavour="predict"
              answered={mcqAns2!==null}
              question={<QPrompt dark={dark} col={pal.sage}>
                <span style={{color:pal.sageT}}>x² − 7x + 12</span> has two real roots, and you are
                not going to find them. What are their <span style={{color:pal.warmT}}>signs</span>?
              </QPrompt>}/>
            <div style={OPT_GRID}>
            {deal2.map((o,p)=>{ const opt=[
              "Both positive",
              "Both negative",
              "One positive and one negative",
              "No way to tell without solving",
            ][o]
              const sel=mcqAns2===o, right=o===0
              const isCorrectPick=sel&&right, isWrongPick=sel&&!right
              const solvedQ=mcqAns2===0
              const dimmed=solvedQ&&!sel
              const {hue,hueT,style}=optStyle({dark,i:p,isCorrectPick,isWrongPick,dimmed,locked:solvedQ})
              return <motion.button key={o} {...optAnim(p,isWrongPick,dimmed)}
                whileHover={!solvedQ?{y:-3,scale:1.02,boxShadow:`0 10px 24px ${hue}3d`}:{}}
                whileTap={!solvedQ?{scale:0.975}:{}} onClick={()=>pickMcq2(o)}
                style={style}>
                <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",width:"clamp(30px, 8.4vw, 36px)",height:"clamp(30px, 8.4vw, 36px)",flexShrink:0,
                  fontWeight:800,display:"flex",alignItems:"center",justifyContent:"center",borderRadius:12,
                  background:isCorrectPick?pal.sageF:isWrongPick?"#A32D2D":`${hue}1f`,
                  border:`1.5px solid ${isCorrectPick?pal.sage:isWrongPick?"#A32D2D":`${hue}80`}`,
                  color:TXT((isCorrectPick||isWrongPick)?"#fff":hueT, dark)}}>
                  {isCorrectPick?"✓":isWrongPick?"✗":String.fromCharCode(65+p)}
                </span>
                <span style={{minWidth:0}}>{opt}</span>
              </motion.button>
            })}
            </div>
            {/* The hint names which relation to take first, and stops. */}
            <HintButton dark={dark} accent={pal.sage}
              tip={<>One of the two relations decides this almost on its own, and the other one finishes it.</>}
              hint={[
                <>Read the sum and the product straight off the coefficients first: monic, so sum = −b and product = c.</>,
                <>Take the product on its own. Its sign alone rules out one of the three arrangements, and the sum decides between what is left.</>,
              ]}/>
            <AnimatePresence>
              {mcqAns2!==null&&(
                <CoachReaction dark={dark} solved={mcqAns2===0} reaction={mcq2Reaction} wrongNote={mcq2Note}
                  takeaway={mcqAns2===0 ? <>Sum and product are enough to settle the signs of the roots. A question about the roots, answered off the coefficients, with the roots never found.</> : undefined}
                  explanation={mcqAns2===0
                    ? <>
                        <ExSteps dark={dark} accent={pal.sage} steps={[
                          <>Monic, so the sum is <strong>−b = 7</strong> and the product is <strong>c = 12</strong>.</>,
                          <>The product is <strong>positive</strong>, and two numbers of opposite sign always multiply to something negative. So the roots share a sign.</>,
                          <>They share a sign and they add to <strong>+7</strong>. Two negatives cannot add to a positive, so both roots are <strong>positive</strong>.</>,
                        ]}/>
                        <ExNote dark={dark} accent={pal.sage} label="Notice what you did not do">
                          You never found out that the roots are <strong>3 and 4</strong>. You did not need
                          to. Two coefficients settled the question, and the roots themselves stayed
                          none of your business.
                        </ExNote>
                      </>
                    : "Nothing is shown before you commit. Reading the reasoning for an answer you have not chosen is reading, not thinking."}/>
              )}
            </AnimatePresence>
            {mcqAns2===0&&<ContinueButton dark={dark} done={phase>=3} onClick={()=>setPhase(3)} color={pal.sage} label="Try predicting it"/>}
            </Arena>
          </motion.div>
        )}
      </AnimatePresence>
    </>)}

    {/* Phase 3: predict sum and product, 3 clean rounds, no sliders */}
    {phase===3&&(<>
      <motion.div initial={{opacity:0,y:-8}} animate={{opacity:1,y:0}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",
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
            // The guard against the same root twice reads the sibling’s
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
        // flipping back to wrong because a sibling’s value changed.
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
              style={{borderRadius:12,overflow:"hidden",marginBottom:"0.6rem",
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
                        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",
                          color:TXT(ok?pal.sageT:pal.ink2, dark),fontWeight:800,marginBottom:"0.4rem"}}>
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
                              value={val} width="3.5rem" label={`${f.key}, in row ${i + 1}`}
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
                                    `${f.label} ${num(Number(val))}. The formula worked backwards.`,
                                    `${num(Number(val))}. Straight off the formula, no solving needed.`,
                                    `${f.label} ${num(Number(val))}. Vieta again, pointed the other way.`,
                                  ]
                                  coachSay("correct", okMsgs[(i*2+fi) % okMsgs.length])
                                  // Freeze this field’s correctness: a later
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
                              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",
                                fontWeight:700,color:TXT("#A32D2D", dark)}}>try again</span>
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
                        style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
                          color:pal.ink2,lineHeight:1.7,
                          padding:"0.5rem 0.7rem",borderRadius:6,
                          background:dark?"rgba(168,137,62,0.1)":"rgba(168,137,62,0.11)",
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
                          borderRadius:6,padding:"0.3rem 0.7rem",cursor:"pointer",
                          fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",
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
          style={{padding:"0.85rem 1rem",borderRadius:12,
            background:dark?"rgba(45,90,78,0.18)":"rgba(45,90,78,0.1)",
            border:`2px solid ${pal.sage}`,marginBottom:"0.9rem"}}>
          <div style={{marginBottom:"0.6rem"}}>
            <Coach mood="correct" message="All three. And the last one ran backwards: a sum and a product in, the two numbers out." size={36} showBubble={true} autoSpeak dark={dark}/>
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:700,
            color:pal.ink,lineHeight:1.55}}>
            Coefficients → roots. Roots → coefficients.<br/>
            <span style={{color:pal.sageT}}>Same information, written two ways.</span>
          </div>
        </motion.div>
      )}

      {/* THE WHOLE SLIDE LIVED ON QUADRATICS, which is the one case the
          reader already owns from Quadratic Equations, where the same
          relation is built by dragging two roots. In the polynomials
          chapter the new step is the one the parabola cannot take: a
          degree above two. Verified on this chapter's own cubic, the one
          factored on the roots slide: (x−1)(x−2)(x−3) = x³ − 6x² + 11x − 6.
          Sum 1+2+3 = 6 = −(−6). Pairs 1·2 + 1·3 + 2·3 = 11. Product
          1·2·3 = 6 = −(−6), and the sign alternates with the degree
          because each bracket contributes one minus. */}
      {predict3AllDone&&(
      <motion.div initial={{opacity:0,y:10}} animate={{opacity:1,y:0}}
        className="kaus-cardx" style={{borderRadius:16,padding:"1.1rem 1.2rem",marginBottom:"0.9rem",
          border:`2px solid ${pal.warm}`,background:dark?`${pal.warm}12`:`${pal.warm}08`}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
          letterSpacing:"0.1em",textTransform:"uppercase",color:pal.warmT,marginBottom:"0.5rem"}}>
          now take it past the parabola
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:700,
          color:pal.ink,lineHeight:1.4,marginBottom:"0.75rem"}}>
          Nothing above used the fact that there were only{" "}
          <span style={{color:pal.warmT}}>two</span> brackets.
        </div>
        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.85,marginBottom:"0.7rem"}}>
          Expanding is what built the pattern, and three brackets expand the same way. Take the
          cubic you factored earlier in this chapter, where the roots came out 1, 2 and 3:
        </div>
        <div style={{textAlign:"center",fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",
          fontWeight:800,color:pal.warmT,lineHeight:1.7,marginBottom:"0.7rem",
          overflowWrap:"anywhere"}}>
          x³ − 6x² + 11x − 6
          <div style={{fontFamily:"'Inter',sans-serif",fontSize:"1.12rem",fontWeight:600,color:pal.ink}}>
            1+2+3 = 6, and −6 is sitting on the x²
          </div>
          <div style={{fontFamily:"'Inter',sans-serif",fontSize:"1.12rem",fontWeight:600,color:pal.ink}}>
            1·2 + 1·3 + 2·3 = 11, and 11 is sitting on the x
          </div>
          <div style={{fontFamily:"'Inter',sans-serif",fontSize:"1.12rem",fontWeight:600,color:pal.ink}}>
            1·2·3 = 6, and −6 is the constant
          </div>
        </div>
        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.85}}>
          One relation per coefficient, reading down the degrees: the roots one at a time, then
          two at a time, then all of them. The signs alternate because every bracket hands over
          its root with a minus in front, so an odd number of them leaves the sign flipped. That
          is the whole of Vieta at any degree, and it is the only way anybody says anything about
          the roots of a quintic, where no formula for them exists at all.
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
        <LevelBadge dark={dark} label="Vieta: r₁+r₂=−b/a · r₁·r₂=c/a"/>
        <Next dark={dark} onClick={next} label="An equation in disguise →"/>
      </>)}
    </>)}
  </>
}

function Poly_S6({next, dark}) {
  // The card stating the whole test is asked for, not delivered with the
  // two cards that show the two kinds of asymptote.
  const [tested, setTested] = useState(false)
  // On a 320px phone this frame lands on a card narrow enough that its
  // labels fell under the 11.5px readability floor. figPx asks for a size
  // ON SCREEN, so figPx's own max(base, ...) holds every wider reading
  // exactly where it was and only the narrow phone grows the type; every
  // label in the figure grows by the same factor, so the hierarchy the
  // drawing already had is the hierarchy it keeps.
  const figRef = useRef(null), figK = useFigK(figRef)
  const tally = useSlideTallies()
  const pal = P(dark)
  const [b2, setB2] = useState(1)
  // Whether b has been moved at all, which is the only thing the drag cue
  // can honestly tick on now that the track opens with walls already up.
  const [bMoved, setBMoved] = useState(false)
  const [phase, setPhase] = useState(0)
  const [mcqAns, setMcqAns] = useState(null)
  const [mcqReaction, setMcqReaction] = useState("")
  const [mcqNote, setMcqNote] = useState("")
  const mcqCorrectRef = useRef(-1), mcqWrongRef = useRef(-1)
  const dealWall = useDeal(3)

  const W=300, H=150, cx=W/2, cy=H/2
  // At 320 this 300-unit frame lands on a 218px card, a scale of 0.73, and
  // 14.8 units arrived at 10.8px. figPx asks for a size on screen, so the
  // axis numbers and the asymptote label grow together on the narrow phone
  // and every wider reading keeps the 14.8 it already had.
  const AXFS = figPx(11.8, figK, 14.8)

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

  // THE TRACK OPENS WHERE THE WALLS ARE. It used to open at b = −2, where
  // x² + 2 never reaches zero: a playground about vertical asymptotes
  // sitting on the one stretch of its own track that has none, under a
  // readout saying "no real solution" and a caption calling the curve
  // unbroken. b = 1 puts the pair of walls at x = ±1 on screen from the
  // first frame, and every stop that matters is still one drag away: the
  // collision into a single wall at b = 0, their disappearance to the left
  // of it, the curve lying on its own asymptote at b = −1, and the pair
  // widening to ±2 at the right-hand end.
  //
  // b = 0 is kept and named for what it is, the one instant where the two
  // zeros of x² − b sit on top of each other before splitting into the pair
  // at ±√b.
  const twoWalls = b2>0
  const oneWall  = b2===0
  const hasVA = b2>=0
  // Two decimals on every reading printed "x = ±1.00" and "x = ±2.00"
  // for the two values a reader is most likely to stop on, which reads as
  // a measurement rather than as an exact answer. The irrational ones
  // still need their decimals, so the tail is dropped only when there is
  // nothing in it.
  const vaX = twoWalls ? num(Math.sqrt(b2), {dp:2}) : null
  const wallXs = twoWalls ? [Math.sqrt(b2), -Math.sqrt(b2)] : oneWall ? [0] : []

  function pickMcq(i) {
    // Locks on the RIGHT answer only. The guard used to be "answered at
    // all", and the wrong pick was wiped after 900ms, which is what
    // unlocked it. Keeping the wrong pick on screen without changing the
    // guard would have locked the reader out of their own question, so
    // the two go together: the mistake and its reading stay up, and the
    // next pick replaces them.
    if(mcqAns===0) return
    setMcqAns(i)
    tally.mark("mcq", i===0)
    if(i===0) {
      playSound("discover")
      setMcqReaction(randomVariant(CORRECT_LINES, mcqCorrectRef))
      // No auto-advance: the ContinueButton below moves to phase 1.
    } else {
      playSound("wrong")
      setMcqReaction(randomVariant(POLY_WRONG_LINES, mcqWrongRef))
      setMcqNote(i===1
        ? "Cancel it and see: (x−2)/(x−2) is just 1 everywhere except at x = 2, where it is undefined. One point is missing from a flat line. That is a hole, not a wall."
        : "Cancel it and see: (x−2)²/(x−2) is x − 2, which walks straight through zero at x = 2 without anything going wrong. The top had one factor more than it needed, so there is not even a hole left, only a missing point.")
      
    }
  }


  // Every wrong answer on this slide used to draw a line from one shared
  // pool, so it said the same thing whatever had been missed. Pi now
  // arrives with the hint for the question actually in front of the
  // reader.

  return <>
    {/* The coach line is one sentence. */}
    <SlideIntro dark={dark} beats={[
      { mood:"exploring", eyebrow:"Coach Pi",
        text:"Push the denominator to zero and watch the graph tear in half." },
    ]}/>
    <motion.div initial={{opacity:0,y:-10}} animate={{opacity:1,y:0}} transition={{duration:0.4}}>
      <SlideEyebrow dark={dark} color={pal.warm}>Rational Functions & Asymptotes</SlideEyebrow>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.68rem,6.9vw,2.16rem)",fontWeight:800,letterSpacing:"-0.015em",
        color:pal.ink,lineHeight:1.25,marginBottom:"0.6rem"}}>
        Make the denominator zero.
        <br/><em style={{color:pal.warmT}}>Watch the graph explode.</em>
      </div>
      {/* THE THREAD: this slide opens from what the last one left behind. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.24rem,4vw,1.34rem)",
        fontWeight:500,color:pal.ink,lineHeight:1.6,
        marginTop:"0.75rem",marginBottom:"1rem",
        padding:"0.85rem 1rem",borderRadius:14,
        borderLeft:`5px solid ${pal.sand}`,
        background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>
        One substitution just turned something that was not a polynomial into one. This slide does
        you the opposite favour: it puts a polynomial <em>underneath</em> another, and that single
        move breaks the one thing every curve so far could be trusted to do, which is exist everywhere.
      </div>
    </motion.div>
    {/* THREE THINGS IN ONE UNBROKEN BLOCK. The 1/x intuition, the function
        itself, the drag cue and the paragraph about the red walls all ran
        down a single left rule as fifteen unheaded lines, with the cue pill
        stranded mid-paragraph and a sentence fragment hanging off it. Three
        stretches, three headings, as the rest of the chapter does it. */}
    <motion.div initial={{opacity:0,x:-16}} animate={{opacity:1,x:0}} transition={{delay:0.2,duration:0.5}}
      style={{borderLeft:`4px solid ${pal.warm}`,paddingLeft:"0.9rem",marginBottom:"0.8rem"}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
        letterSpacing:"0.12em",textTransform:"uppercase",color:TXT(pal.warmT, dark),
        marginBottom:"0.3rem"}}>Why a zero on the bottom is different</div>
      <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.78}}>
        Think about <strong style={{color:pal.warmT}}>1/x</strong>: as x→0 it explodes to ±∞,
        because dividing by something tiny gives something huge. Dividing by exactly zero is
        undefined, so the function <b style={{fontWeight:800}}>simply does not exist there</b>.
      </div>
    </motion.div>

    <div style={{borderRadius:12,padding:"0.9rem 1rem",marginBottom:"0.8rem",
      border:`2px solid ${pal.warm}`,background:dark?`${pal.warm}14`:`${pal.warm}09`}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
        letterSpacing:"0.12em",textTransform:"uppercase",color:TXT(pal.warmT, dark),
        marginBottom:"0.3rem"}}>The one you will be driving</div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.6rem,6.6vw,2.15rem)",
        fontWeight:800,color:pal.warmT,lineHeight:1.25,letterSpacing:"-0.02em",
        marginBottom:"0.35rem"}}>
        f(x) = (x²+1)/(x²−<span style={{color:TXT("#A32D2D", dark)}}>b</span>)
      </div>
      <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.65,marginBottom:"0.55rem"}}>
        The bottom dies wherever <b style={{fontFamily:"'DM Mono',monospace",
        fontWeight:800}}>x² = b</b>, so b is what decides whether there is anywhere it dies
        at all.
      </div>
      {/* The cue asked for the walls to be raised and ticked on hasVA, which
          is true the moment the track opens on a b that has them. What is
          left to ask for is the drag itself, since moving b is what shows
          the walls belong to the denominator rather than to the picture, so
          that is what this ticks on. */}
      <CuePill dark={dark} col="#A32D2D" glyph="→" kind="drag"
        done={bMoved} doneLabel="Walls moved">Drag <Sym>b</Sym></CuePill>
    </div>

    {/* What dragging the slider proves: the walls are not a feature of the
        picture, they are wherever the denominator happens to die, and they
        move when it moves. */}
    <div style={{borderLeft:`4px solid #A32D2D`,paddingLeft:"0.9rem",marginBottom:"0.8rem"}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
        letterSpacing:"0.12em",textTransform:"uppercase",color:TXT("#A32D2D", dark),
        marginBottom:"0.3rem"}}>What to watch</div>
      <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75}}>
        The <b style={{color:TXT("#A32D2D", dark)}}>red walls</b> are not painted on. They sit
        exactly at the x that kills the bottom of the fraction, and they{" "}
        <b style={{fontWeight:800}}>slide as soon as you change b</b>.
      </div>
      {/* THE SLIDE IS TITLED “RATIONAL FUNCTIONS & ASYMPTOTES” AND THE WORD
          NEVER APPEARS IN THE BODY. The reader works the whole playground
          calling them red walls and leaves without the name on the title,
          nor the name of the flat line the curve hugs. */}
      <div style={{marginTop:"0.55rem",fontSize:"1.2rem",color:pal.ink,lineHeight:1.7}}>
        Those walls have a name: each one is a{" "}
        <b style={{color:TXT("#A32D2D", dark)}}>vertical asymptote</b>, a line the curve runs
        along without ever touching. The flat line it settles onto far out to either side, here
        y = 1, is a <b style={{color:TXT("#A32D2D", dark)}}>horizontal asymptote</b>, and it is
        the one line on this picture that never moves.
      </div>
    </div>

    <motion.div initial={{opacity:0,scale:0.97}} animate={{opacity:1,scale:1}} transition={{delay:0.35,duration:0.4}}>
    {/* Denominator slider */}
    <div style={{background:dark?"#1a1510":"#faf7f2",borderRadius:12,
      border:`2px solid ${hasVA?"#A32D2D44":pal.bdr}`,
      padding:"1rem",marginBottom:"0.9rem",transition:"border-color 0.3s",
      boxShadow:dark?"0 4px 24px rgba(0,0,0,0.4)":"0 4px 20px rgba(0,0,0,0.08)"}}>

      <div style={{marginBottom:"0.8rem"}}>
        {/* THE EQUATION AND ITS VERDICT WERE COLLIDING. A nowrap flex row
            312px wide holding a 137px equation and a 176px verdict chip
            with no gap between them: the two ran out of room, both wrapped
            internally, and "solve x² + 2 = 0" broke across two lines with
            the chip pressed against it. At 360 it was 106 + 141 in 247px,
            the same thing a little worse. The row wraps now, with a real
            gap, so the verdict drops under the equation instead of into
            it. */}
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",
          flexWrap:"wrap",gap:"0.4rem 0.7rem",
          fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,marginBottom:"0.45rem"}}>
          <span style={{color:pal.ink2,whiteSpace:"nowrap"}}>solve x² {b2<0?"+":"−"} {Math.abs(b2)} = 0</span>
          <motion.span key={twoWalls?vaX:oneWall?"zero":"none"}
            initial={{scale:0.85,opacity:0.6}} animate={{scale:1,opacity:1}}
            transition={{type:"spring",stiffness:340,damping:16}}
            style={{color:"#fff",background:hasVA?"#A32D2D":pal.sageF,borderRadius:6,fontWeight:800,
            fontSize:"1.3rem",padding:"0.18rem 0.65rem",whiteSpace:"nowrap"}}>
            {twoWalls?`x = ±${vaX}`:oneWall?"x = 0, twice over":"no real solution"}
          </motion.span>
        </div>
        {/* The question below is about three fixed functions with no b in
            them, so moving this slider does not invalidate an answer and
            must not clear one. The equality guard stays because FancyRange
            fires on every pointer move. */}
        <FancyRange value={b2} min={-4} max={4} step={1} color="#A32D2D" dark={dark}
          ariaLabel="the coefficient b" valueText={`b = ${b2}`}
          onChange={e=>{ const v=Number(e.target.value); if(v===b2) return; setB2(v); setBMoved(true) }}/>
        {/* At 360 these two end labels are 123px each in a 247px row and
            meet with nothing between them, so they read as one string. */}
        <div style={{display:"flex",justifyContent:"space-between",flexWrap:"wrap",
          gap:"0.2rem 0.8rem",
          fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",color:pal.ink2,marginTop:"0.15rem"}}>
          <span className="kaus-nowrap-wide" style={{fontWeight:700}}>b=−4 no walls</span>
          <span className="kaus-nowrap-wide" style={{fontWeight:700}}>b=4 two walls</span>
        </div>
      </div>

      {/* b is dragged and the walls appear, move apart, or vanish. A reader
          who cannot see the picture hears the value of b from the control
          and needs the consequence from here: how many vertical walls there
          are now and where they stand, with the horizontal asymptote named
          because it is the one line that never moves. */}
      <svg ref={figRef} role="img" aria-label={`A rational curve against a numbered frame. It levels off at y = 1 going both ways.${
          twoWalls ? ` Two vertical walls, at x = ${say(Number(vaX))} and x = minus ${say(Number(vaX))}, with the curve shooting away on either side of each.`
          : oneWall ? " One vertical wall at x = 0, where the two roots have collapsed onto each other."
          : " No vertical wall anywhere: the bottom never reaches zero, so the curve crosses the whole frame unbroken."}`}
        viewBox={`0 0 ${W} ${H}`} width="100%"
        style={{display:"block",borderRadius:6,
          background:dark?"#0e0c08":"#f5f0e8"}}>
        {/* This slide asks for two specific values to be read off the
            picture: the horizontal asymptote at y=1 and the vertical ones at
            x=±√b. Neither is readable without a numbered frame. The mapping
            is W/2 + x·(W/9) across and cy − y·14 down, so x runs 33.3 px per
            unit and y only 14, and one scale for both would put the y
            numbers in the wrong places entirely. */}
        <Axes ox={cx} oy={cy} W={W} H={H} sx={W/9} sy={14} dark={dark} fontSize={AXFS} minPx={28} part="lines"/>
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
        <text x={6} y={cy-1*14-6} fontSize={AXFS} fontWeight="bold" fontFamily="DM Mono" fill={TXT(pal.sage, dark)} opacity={0.95}>y=1</text>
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
        {/* The numbers go on last: an SVG has no z-index, so drawn
            where the axes are they end up under the curve. */}
        <Axes ox={cx} oy={cy} W={W} H={H} sx={W/9} sy={14} dark={dark} fontSize={AXFS} minPx={28} part="labels"/>
      </svg>
      {/* At b = −1 the note below says everything this line says and more,
          so this one stands down rather than sitting above it as a weaker
          preamble. */}
      {!hasVA&&b2!==-1&&(
        <div style={{textAlign:"center",fontSize:"1.2rem",color:pal.ink2,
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
          style={{marginTop:"0.6rem",padding:"0.75rem 0.95rem",borderRadius:12,
            background:dark?`${pal.sage}1e`:`${pal.sage}10`,border:`2px solid ${pal.sage}`}}>
          {/* This sentence is the card’s claim, not a category label, so it
              is set at claim size rather than at 0.9rem in the eyebrow slot
              the module reserves for labels. */}
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:800,
            color:pal.sageT,lineHeight:1.3,letterSpacing:"-0.01em",
            marginBottom:"0.35rem"}}>
            The curve is sitting on its own asymptote.
          </div>
          <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.65}}>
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
          style={{marginTop:"0.6rem",padding:"0.75rem 0.95rem",borderRadius:12,
            background:dark?`${pal.sand}1e`:`${pal.sand}10`,border:`2px solid ${pal.sand}`}}>
          {/* Same as the b = −1 card above: this is the observation the
              stop exists to make, so it reads as one. */}
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:800,
            color:pal.sandT,lineHeight:1.3,letterSpacing:"-0.01em",
            marginBottom:"0.35rem"}}>
            One wall, not two.
          </div>
          <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.65}}>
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
        {/* The slide used to close by asking the reader to explain the tear
            they had just watched appear, which the drag and the readout had
            already explained, so that question was removed and the Arena was
            left empty: a slide that asks nothing.
            This asks the one thing the slider cannot answer. Dragging b
            shows WHERE the walls stand; it never shows that a zero on top
            can cancel one, nor that cancelling is not enough on its own.
            (x−2)/(x−2)² has a zero on top at the wall and keeps the wall,
            and no amount of dragging produces that case. */}
        <ChallengeIntro dark={dark} accent={pal.warm} topic="When a wall is not a wall" flavour="predict"
          answered={mcqAns!==null}
          question={<QPrompt dark={dark} col={pal.warm}>
            A zero on the bottom is what builds a wall. Here are three functions whose{" "}
            <span style={{color:pal.warmT}}>top is also zero</span> at x = 2. Which of them still
            has a wall there?
          </QPrompt>}/>
        <div style={OPT_GRID}>
        {dealWall.map((o,p)=>{ const opt=[
          "(x−2)/(x−2)² : the bottom carries the factor twice and the top only once",
          "(x−2)/(x−2) : top and bottom carry it once each",
          "(x−2)²/(x−2) : the top carries it twice and the bottom once",
        ][o]
          const sel=mcqAns===o, right=o===0
          const isCorrectPick=sel&&right, isWrongPick=sel&&!right
          const solvedQ=mcqAns===0
          const dimmed=solvedQ&&!sel
          const {hue,hueT,style}=optStyle({dark,i:p,isCorrectPick,isWrongPick,dimmed,locked:solvedQ})
          return <motion.button key={o} {...optAnim(p,isWrongPick,dimmed)}
            whileHover={!solvedQ?{y:-3,scale:1.02,boxShadow:`0 10px 24px ${hue}3d`}:{}}
            whileTap={!solvedQ?{scale:0.975}:{}} onClick={()=>pickMcq(o)}
            style={style}>
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",width:"clamp(30px, 8.4vw, 36px)",height:"clamp(30px, 8.4vw, 36px)",flexShrink:0,
              fontWeight:800,display:"flex",alignItems:"center",justifyContent:"center",borderRadius:12,
              background:isCorrectPick?pal.sageF:isWrongPick?"#A32D2D":`${hue}1f`,
              border:`1.5px solid ${isCorrectPick?pal.sage:isWrongPick?"#A32D2D":`${hue}80`}`,
              color:TXT((isCorrectPick||isWrongPick)?"#fff":hueT, dark)}}>
              {isCorrectPick?"✓":isWrongPick?"✗":String.fromCharCode(65+p)}
            </span>
            <span style={{minWidth:0}}>{opt}</span>
          </motion.button>
        })}
        </div>
        {/* "Every wall you have made" counted drags the reader need not have
            done: the track opens with its walls already up. The fact the tip
            is pointing at is about the function on the slider, so it is
            stated about that instead. */}
        <HintButton dark={dark} accent={pal.warm}
          tip={<>Every wall on the slider above comes from a bottom that reaches zero while the top, x²+1, stays well clear of it. These three have a zero on top sitting exactly on the wall.</>}
          hint={[
            <>Cancel the common factor in each one, on paper, and then look at what is left underneath.</>,
            <>Count how many times (x−2) divides the top, and how many times it divides the bottom. Only the comparison matters.</>,
          ]}/>
        <AnimatePresence>
          {mcqAns!==null&&(
            <CoachReaction dark={dark} solved={mcqAns===0} reaction={mcqReaction} wrongNote={mcqNote}
              takeaway={mcqAns===0 ? <>A zero on top does not remove a wall. It cancels as much of it as it can reach, and whatever is left of the bottom is still a wall.</> : undefined}
              explanation={mcqAns===0
                ? <>
                    <ExFormula dark={dark} accent={pal.warm} formula="(x−2)/(x−2)² = 1/(x−2)"
                      caption={<>One factor cancels, one survives, and what survives still sends the graph to ±∞.</>}/>
                    <ExNote dark={dark} accent={pal.sage} label="The other two">
                      (x−2)/(x−2) cancels completely and leaves 1, so x = 2 is a{" "}
                      <strong>hole</strong>: one missing point on an otherwise flat line.
                      (x−2)²/(x−2) leaves (x−2), a straight line that would have crossed zero at
                      x = 2, except that x = 2 is the point that has been removed, so there is a hole
                      sitting exactly where the crossing should be. Only the first one has anything left underneath.
                    </ExNote>
                    <ExNote dark={dark} accent={pal.warm} label="So the real rule">
                      Not “does the top vanish too”, but <strong>how many times</strong> each of
                      them carries the factor. Bottom deeper than top and the wall stands; otherwise
                      it is a hole.
                    </ExNote>
                  </>
                : "Nothing is shown before you commit. Reading the reasoning for an answer you have not chosen is reading, not thinking."}/>
          )}
        </AnimatePresence>
        {mcqAns===0&&<ContinueButton dark={dark} done={phase>=1} onClick={()=>setPhase(1)} color={pal.warm} label="Where this shows up"/>}
      </Arena>
      </motion.div>
    )}

    {phase>=1&&(
      <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}>
        {/* Two different asymptotes, two cards, each in the colour of the
            line that draws it in the graph above: red for the vertical
            walls, sage for the y=1 level-off. */}
        {/* A HARD 1fr 1fr HOLDS TWO COLUMNS AT EVERY WIDTH, and these two
            cells hold sentences: on a phone that is 124px of text, twelve
            characters a line, fifteen lines tall. Two across where there is
            room, one where there is not. */}
        <div style={{display:"grid",
          gridTemplateColumns:"repeat(auto-fit,minmax(min(190px, 100%),1fr))",
          gap:"0.6rem",marginBottom:"0.9rem"}}>
          {[
            {col:"#A32D2D",title:"Vertical asymptote",
             body:<>at every zero of the denominator that the numerator cannot <b>fully</b> cancel.
               Count how many times the factor divides each: if the bottom wins, the graph shoots
               to ±∞.</>},
            {col:pal.sage,title:"Horizontal asymptote",
             body:<>whenever the bottom grows at least as fast as the top. Compare the two degrees
               and the table below reads off which line it settles on.</>},
          ].map(({col,title,body},i)=>(
            <div key={i} style={{borderRadius:12,padding:"0.8rem 0.9rem",
              border:`2px solid ${col}`,background:dark?`${col}16`:`${col}0b`}}>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:800,
                color:TXT(col, dark),lineHeight:1.35,marginBottom:"0.3rem"}}>{title}</div>
              <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.6}}>{body}</div>
            </div>
          ))}
        </div>

        {/* ONE PRESS, ONE THING. The two asymptote cards and the card
            that states the whole test used to arrive together, so the
            test was on screen before either kind of asymptote had been
            read. It waits. */}
        <ContinueButton dark={dark} done={tested} onClick={()=>setTested(true)}
          color={pal.sand} label="The full test, both directions"/>

        {tested&&<>
        {/* Both halves of the test, stated in full. A vertical rule that
            names every zero of the denominator and stops is false when the
            numerator vanishes there too, which is a hole rather than a wall,
            and the module’s own practice set checks the numerator before
            declaring an asymptote. A horizontal rule covering only the
            equal-degree case leaves a reader with nothing to say about
            (x+3)/(x²−4) or x²/(x+1), so all three cases go in as the one
            comparison they are. Verified: for p/q, deg p < deg q gives
            y = 0, equal degrees give the ratio of leading coefficients, and
            a numerator of higher degree has no horizontal asymptote at
            all. */}
        <div className="kaus-cardx" style={{borderRadius:16,padding:"1.1rem 1.2rem",marginBottom:"0.9rem",
          border:`2px solid ${pal.sand}`,background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
            letterSpacing:"0.1em",textTransform:"uppercase",color:pal.sandT,marginBottom:"0.5rem"}}>
            The full test, both directions
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:700,
            color:pal.ink,lineHeight:1.4,marginBottom:"0.55rem"}}>
            A wall needs the bottom to die <span style={{color:TXT("#A32D2D", dark)}}>alone</span>.
          </div>
          <div style={{marginBottom:"0.9rem"}}>
            <ExBeats dark={dark} accent={pal.sand} beats={[
              {k:"If the top dies there too", read:<>Cancel the factor on both sides and look at
                what is left underneath. If nothing of it survives you get a{" "}
                <b style={{color:pal.sandT}}>hole</b>, a single missing point, not a wall.</>},
              {k:"So check the numerator first", read:<>Always, before calling it an
                asymptote.</>},
              {k:"On this one", read:<>In <b style={{color:pal.warmT}}>(x+3)/(x²−4)</b> the bottom
                dies at x = ±2 while the top is 5 and 1, so both are genuine walls.</>},
            ]}/>
          </div>
          {/* The horizontal half: the three rows below are the three ways
              the race between the degrees can end, not three rules. */}
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:700,
            color:pal.ink,lineHeight:1.4,marginBottom:"0.35rem"}}>
            Sideways, the fraction stops <span style={{color:pal.sageT}}>behaving like a fraction</span>.
          </div>
          <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.8,marginBottom:"0.6rem"}}>
            Far enough out, every term except the leading one is noise, so the whole thing behaves
            like one power over another. Race those two powers. <strong style={{color:pal.sageT}}>The three rows below are not three
            rules, they are the three ways that race can end</strong>.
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
              <div key={i} className="kaus-sidelabel" style={{display:"flex",gap:"0.75rem",alignItems:"flex-start",
                borderRadius:12,padding:"0.7rem 0.9rem",
                border:`1.5px solid ${col}`,background:dark?`${col}12`:`${col}08`}}>
                <div style={{flexShrink:0,minWidth:118}}>
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:800,
                    color:pal.ink2}}>{cmp}</div>
                  <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:800,
                    color:TXT(col, dark),lineHeight:1.25}}>{res}</div>
                </div>
                <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.6}}>{body}</div>
              </div>
            ))}
          </div>
          <div style={{marginTop:"0.85rem",fontSize:"1.3rem",color:pal.ink,lineHeight:1.8}}>
            Reach for the degree comparison before sketching anything. Two numbers, no algebra,
            and the far ends of the graph are already decided.
          </div>
        </div>
        </>}

        <LevelBadge dark={dark} label="Denom = 0 with live numerator → wall · degree comparison → horizontal"/>
        <Next dark={dark} onClick={next} label="The remainder, without dividing →"/>
      </motion.div>
    )}
  </>
}

// ── Poly_S7: Remainder Theorem, find the divisor yourself ─────────────────────
function Poly_S7({next, dark}) {
  const tally = useSlideTallies()
  const pal = P(dark)
  const deal = useDeal(3)
  const [xTest, setXTest] = useState(1)
  const [xTried, setXTried] = useState({})
  const [phase, setPhase] = useState(0) // 0=explore  1=found  3=theorem  4=why  5=any a  6=quotient
  const [foundRoot, setFoundRoot] = useState(null)
  const [mcqAns, setMcqAns] = useState(null)
  const [mcqReaction, setMcqReaction] = useState("")
  const [mcqNote, setMcqNote] = useState("")
  const mcqCorrectRef = useRef(-1), mcqWrongRef = useRef(-1)

  // p(x) = x³ − 2x² − x + 2 = (x−2)(x+1)(x−1), roots: −1, 1, 2
  const poly = x => x**3 - 2*x**2 - x + 2
  // The candidate list lives here alone: both the grid and the crossing
  // counter read it from this constant, and how many crossings there are is
  // derived rather than typed. Written out a second time for the plot, it
  // becomes a second thing to forget to edit.
  // ZERO WAS MISSING FROM THE ROW, and a reader counting along −3, −2,
  // −1, then 1 sees the gap. The line above promises that every root this
  // cubic has is somewhere in this range, so a number inside the range
  // that cannot be tapped undercuts the promise for no reason: p(0) = 2,
  // so it costs nothing to offer and it fills the 3-column grid exactly.
  const CANDS = [-3,-2,-1,0,1,2,3,4,5]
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
    // Locks on the RIGHT answer only. The guard used to be "answered at
    // all", and the wrong pick was wiped after 900ms, which is what
    // unlocked it. Keeping the wrong pick on screen without changing the
    // guard would have locked the reader out of their own question, so
    // the two go together: the mistake and its reading stay up, and the
    // next pick replaces them.
    if(mcqAns===1) return
    setMcqAns(i)
    tally.mark("mcq", i===1)
    if(i===1) {
      playSound("discover")
      setMcqReaction(randomVariant(CORRECT_LINES, mcqCorrectRef))
      // No auto-advance: the ContinueButton below moves to phase 3.
    } else {
      playSound("wrong")
      setMcqReaction(randomVariant(POLY_WRONG_LINES, mcqWrongRef))
      setMcqNote(i===0
        ? "True, and it is half the answer. p(a) = 0 does say the graph touches down at a. The other half is what that buys you: the division comes out exact, so (x−a) is a factor and the polynomial you are left with has one degree less. That is the half you can work with."
        : "Nothing about a zero remainder says there are no more roots. x³ − 6x² + 11x − 6 has remainder zero at x = 1 and still has 2 and 3 waiting in the quotient. What it caps the count at is the degree, and each root found spends one of them.")
      
    }
  }


  // Every wrong answer on this slide used to draw a line from one shared
  // pool, so it said the same thing whatever had been missed. Pi now
  // arrives with the hint for the question actually in front of the
  // reader.

  return <>
    {/* The coach line is one sentence. */}
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:"One evaluation, and you know whether (x−a) is a factor." },
    ]}/>
    <motion.div initial={{opacity:0,y:-10}} animate={{opacity:1,y:0}} transition={{duration:0.4}}>
      <SlideEyebrow dark={dark} color={pal.sage}>Remainder & Factor Theorem</SlideEyebrow>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.68rem,6.9vw,2.16rem)",fontWeight:800,letterSpacing:"-0.015em",
        color:pal.ink,lineHeight:1.25,marginBottom:"0.6rem"}}>
        {/* A HEADING PROMISES WHAT THE OPENING STATE DELIVERS. "Here’s why"
            promised the argument, and the argument lives in the proof card
            that opens after a root is found and the question about it is
            answered: beats that stack on the page, which is how every slide
            in this chapter is built, so the reveal stays and the promise
            moves. What the untapped page actually offers is the claim and a
            row of values to try, so that is what the second line says. */}
        For the remainder alone, long division is never necessary.
        <br/><em style={{color:pal.sageT}}>Test a value, and the remainder is what comes back.</em>
      </div>
      {/* THE THREAD: this slide opens from what the last one left behind. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.24rem,4vw,1.34rem)",
        fontWeight:500,color:pal.ink,lineHeight:1.6,
        marginTop:"0.75rem",marginBottom:"1rem",
        padding:"0.85rem 1rem",borderRadius:14,
        borderLeft:`5px solid ${pal.sand}`,
        background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>
        No denominators on this slide, you are back on solid ground. Ever since the candidate list,
        you have been testing roots by substituting them in one at a time. That substitution was
        doing more work than anybody told you.
      </div>
    </motion.div>

    <motion.div initial={{opacity:0,x:-16}} animate={{opacity:1,x:0}} transition={{delay:0.2,duration:0.5}}
      style={{borderLeft:`4px solid ${pal.sage}`,paddingLeft:"0.9rem",marginBottom:"0.9rem"}}>
      {/* The claim IS the slide, at hero size; the direction to tap values
          until a root lands shrinks to a pill on the controls below. */}
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
        letterSpacing:"0.1em",textTransform:"uppercase",color:pal.sageT,marginBottom:"0.35rem"}}>
        the claim
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.85rem",
        color:pal.sageT,fontWeight:800,marginBottom:"0.45rem",lineHeight:1.35,
        letterSpacing:"-0.015em"}}>
        p(x) ÷ (x−a) leaves remainder p(a).
      </div>
      {/* The gloss belongs to the claim, not to the button. Sitting beside
          the pill it read as a caption on the pill, which is a different
          sentence. */}
      <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.6,marginBottom:"0.5rem"}}>
        No long division. Just evaluate.
      </div>
      <CuePill dark={dark} col={pal.sage} done={phase>=1} doneLabel="Root found">Find a root</CuePill>
    </motion.div>

    <motion.div initial={{opacity:0,scale:0.97}} animate={{opacity:1,scale:1}} transition={{delay:0.35,duration:0.4}}>
    {/* Slider + result */}
    <div style={{background:dark?"#1a1510":"#faf7f2",borderRadius:12,
      border:`2px solid ${resCol}44`,padding:"1rem",
      marginBottom:"0.9rem",transition:"border-color 0.4s",
      boxShadow:dark?"0 4px 24px rgba(0,0,0,0.4)":"0 4px 20px rgba(0,0,0,0.08)"}}>
      {/* The polynomial is the hero, and an instruction to tap and read p(x)
          is redundant with the buttons' own faces, so only the search range
          survives. */}
      {/* The polynomial is the hero of this card, so it holds one line:
          at a flat 2.15rem it needed 297px in 276 and broke after the x. */}
      <div className="kaus-nowrap-wide"
        style={{textAlign:"center",fontFamily:"'Fraunces',serif",
        fontSize:"clamp(1.4rem,7.8vw,2.15rem)",
        fontWeight:800,color:pal.ink,marginBottom:"0.6rem",lineHeight:1.25,
        letterSpacing:"-0.02em"}}>
        p(x) = x³ − 2x² − x + 2
      </div>
      <div style={{textAlign:"center",fontSize:"1.2rem",color:pal.ink2,
        marginBottom:"0.7rem",lineHeight:1.6}}>
        every root it has is somewhere in here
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
                // CANDS runs from −3, so a raw ${v} gives "p(-1)" here and
                // "(x−-1)" in the factor, which is not a factor anybody
                // writes. The factor of a negative root is (x + |r|).
                coachSay("correct",`p(${num(v)}) = 0, so ${factorOf(v)} divides cleanly.`)
              }
            }}
            style={{padding:"0.6rem 0.3rem",borderRadius:12,cursor:"pointer",transition:"border-color 0.2s,background 0.2s",
              textAlign:"center",
              border:`2px solid ${isRoot&&tried?pal.sage:tried?"#A32D2D44":pal.bdr}`,
              background:isRoot&&tried
                ?dark?"rgba(45,90,78,0.25)":"rgba(45,90,78,0.12)"
                :tried?dark?"rgba(163,45,45,0.11)":"rgba(163,45,45,0.04)"
                :dark?"rgba(255,255,255,0.03)":"rgba(0,0,0,0.02)",
              boxShadow:isRoot&&tried?`0 0 12px ${pal.sage}55`:"none"}}>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",
              color:TXT(isRoot&&tried?pal.sageT:pal.ink, dark),fontWeight:700}}>{num(v)}</div>
            {tried&&(
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",
                color:TXT(isRoot?pal.sageT:"#A32D2D", dark),marginTop:"0.15rem",fontWeight:800}}>
                {isRoot?"root ✓":`p = ${num(pv, {dp:0, signed:true})}`}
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
      {/* THE WINDOW WAS TOO SHORT FOR THE NUMBERS IT IS HOLDING. At yMax 9
          the p axis carried a single number per side, 5 and −5, while the
          remainders over these nine candidates run −40, −12, 0, 2, 0, 0, 8,
          30, 72: four of the six non-roots left the frame as chevrons, so
          "its height is the remainder" was true of almost nothing on screen.
          At 12 the axis numbers 5 and 10, −12 and 8 and 2 all sit inside the
          frame, and only the three biggest, p(−3), p(4) and p(5), still run
          off it, which is what the dashed stem and its printed value are
          for. Opening it as far as 72 is the wrong trade: p(0) = 2 would
          then land two pixels off the axis and read as a root. */}
      <RootPlot dark={dark} poly={poly} xMin={-3.5} xMax={5.5} yMax={12}
        accent={pal.sageT} showCurve={phase>=1}
        lit={litRoots}
        probes={Object.keys(xTried).map(Number).filter(v=>Math.abs(poly(v))>=0.001)}
        stem={xTried[xTest]!==undefined?xTest:null}
        stemLabel={xTried[xTest]!==undefined
          ? `p(${num(xTest)}) = ${num(Math.round(poly(xTest)), {dp:0, signed:true})}`
          : null}/>
      <div style={{display:"flex",alignItems:"center",gap:"0.6rem",flexWrap:"wrap",
        marginTop:"0.6rem"}}>
        {phase>=1&&(
          <span style={{flexShrink:0,fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
            fontWeight:800,letterSpacing:"0.06em",textTransform:"uppercase",
            borderRadius:20,padding:"0.3rem 0.8rem",
            color:TXT(litRoots.length===rootsHere.length?"#fff":pal.sageT, dark),
            background:litRoots.length===rootsHere.length?pal.sageF
              :(dark?`${pal.sageF}22`:`${pal.sageF}12`),
            border:`1.5px solid ${pal.sage}`}}>
            {litRoots.length===rootsHere.length?"all three lit"
              :`${litRoots.length} of ${rootsHere.length} crossings lit`}
          </span>
        )}
        <span style={{flex:"1 1 200px",fontSize:"1.2rem",color:pal.ink,lineHeight:1.65}}>
          {litRoots.length===rootsHere.length
            ? <>Three crossings on a cubic, which is every root it is permitted to own. Nothing you
                tap from here can be a fourth.</>
            : phase>=1
              ? <>A crossing is a bar with <b style={{color:pal.sageT}}>no height left</b>: nothing
                  over, so that (x−a) goes in exactly.{" "}
                  {rootsHere.length-litRoots.length===1
                    ? "One more number up there does the same."
                    : `${rootsHere.length-litRoots.length} more numbers up there do the same.`}</>
              /* "THE ONE VALUE THAT RAISES NO BAR" WAS FALSE ARITHMETIC.
                 x³ − 2x² − x + 2 is (x+1)(x−1)(x−2), so three of the nine
                 numbers above raise no bar, which is also what the counter
                 beside this line counts up to. The hunt is for values,
                 plural, and the degree is what caps how many there can be. */
              : <>Each tap raises a bar, and its height is the{" "}
                  <b style={{color:pal.sageT}}>remainder</b> the claim above promises. You are
                  hunting the values that raise no bar at all, and a cubic is allowed three
                  of them.</>}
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
          answered={mcqAns!==null}
          question={<QPrompt dark={dark} col={pal.sage}>
            You found <span style={{color:pal.sageT}}>p(a) = 0</span>, so the remainder is{" "}
            <span style={{color:pal.sageT}}>zero</span>. What does that make{" "}
            <span style={{color:pal.warmT}}>(x−a)</span>?
          </QPrompt>}/>
        <div style={OPT_GRID}>
        {deal.map((o,p)=>{ const opt=[
          "It means you found a value where p(x)=0, which is useful for graphing",
          "(x−a) divides p(x) with no remainder, so it’s an exact factor",
          "It means the polynomial has no more roots after this",
        ][o]
          const sel=mcqAns===o, right=o===1
          const isCorrectPick=sel&&right, isWrongPick=sel&&!right
          const solvedQ=mcqAns===1
          const dimmed=solvedQ&&!sel
          const {hue,hueT,style}=optStyle({dark,i:p,isCorrectPick,isWrongPick,dimmed,locked:solvedQ})
          return <motion.button key={o} {...optAnim(p,isWrongPick,dimmed)}
            whileHover={!solvedQ?{y:-3,scale:1.02,boxShadow:`0 10px 24px ${hue}3d`}:{}}
            whileTap={!solvedQ?{scale:0.975}:{}} onClick={()=>pickMcq(o)}
            style={style}>
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",width:"clamp(30px, 8.4vw, 36px)",height:"clamp(30px, 8.4vw, 36px)",flexShrink:0,
              fontWeight:800,display:"flex",alignItems:"center",justifyContent:"center",borderRadius:12,
              background:isCorrectPick?pal.sageF:isWrongPick?"#A32D2D":`${hue}1f`,
              border:`1.5px solid ${isCorrectPick?pal.sage:isWrongPick?"#A32D2D":`${hue}80`}`,
              color:TXT((isCorrectPick||isWrongPick)?"#fff":hueT, dark)}}>
              {isCorrectPick?"✓":isWrongPick?"✗":String.fromCharCode(65+p)}
            </span>
            <span style={{minWidth:0}}>{opt}</span>
          </motion.button>
        })}
        </div>
        {/* The hint names what to compare the options against, rather than
            restating the question. */}
        <HintButton dark={dark} accent={pal.sage}
          tip={<>The question is about (x−a), the bracket, and not about a, the number.</>}
          hint={[
            <>Think about what “remainder zero” would mean for ordinary numbers: 12 divided by 4 leaves nothing, so 4 is a <strong>factor</strong> of 12.</>,
            <>Only one option says the same thing about polynomials. The others describe something you also learned, but not from the remainder.</>,
          ]}/>
        <AnimatePresence>
          {mcqAns!==null&&(
            <CoachReaction dark={dark} solved={mcqAns===1} reaction={mcqReaction} wrongNote={mcqNote}
              takeaway={mcqAns===1 ? <>One evaluation settles whether (x−a) is a factor. Testing a divisor never requires performing the division.</> : undefined}
              explanation={mcqAns===1
                ? <>
                    <ExFormula dark={dark} accent={pal.sage} formula="p(a) = 0  ⟺  (x−a) | p(x)"
                      caption={<>The factor theorem, which is the remainder theorem read at the one value where the remainder happens to vanish.</>}/>
                    {/* Options are shuffled on every mount, so a label
                        naming a position, or "the option above", is wrong
                        as often as it is right. This one names the answer
                        by what it says. */}
                    <ExNote dark={dark} accent={pal.sage} label="On the one that was nearly right">
                      “A value where p(x) = 0” is true, and it is worth having for a sketch. It just
                      does not hand you a <strong>factor</strong> you can divide out.
                    </ExNote>
                  </>
                : "Nothing is shown before you commit. Reading the reasoning for an answer you have not chosen is reading, not thinking."}/>
          )}
        </AnimatePresence>
        {mcqAns===1&&<ContinueButton dark={dark} done={phase>=3} step={1} of={4} onClick={()=>setPhase(3)} color={pal.sage} label="The theorem itself"/>}
      </Arena>
      </motion.div>
    )}

    {phase>=3&&(
      <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}>
        <div style={{padding:"0.85rem 1rem",borderRadius:12,marginBottom:"0.9rem",
          background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.11)",
          border:`1.5px solid ${pal.sage}`}}>
          {/* The theorem itself is the hero, and it now arrives on its own: the
              worked example, the remainder for any a, and the quotient hiding in
              that working each wait for a press of their own below. */}
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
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
          <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.85}}>
            {(()=>{
              const quo = {
                "1":  <>x²−x−2 = (x−2)(x+1)</>,
                "-1": <>x²−3x+2 = (x−1)(x−2)</>,
                "2":  <>x²−1 = (x−1)(x+1)</>,
              }[String(foundRoot)]
              const fac = foundRoot<0 ? `x+${-foundRoot}` : `x−${foundRoot}`
              return <>Once you know ({fac}) is a factor, divide it out and the cubic drops to{" "}
                {quo}. Pair this with the rational root theorem and you can factor any polynomial
                with rational roots, systematically.</>
            })()}
          </div>
        </div>

        <ContinueButton dark={dark} done={phase>=4} step={2} of={4} onClick={()=>setPhase(4)} color={pal.warm} label="Why it had to be a factor"/>
      </motion.div>
    )}

    {phase>=4&&(
      <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}>
        {/* Payoff: why it had to work, using the actual root just found */}
        <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.05}}
          style={{background:dark?"rgba(200,96,42,0.1)":"rgba(200,96,42,0.11)",
            borderRadius:12,padding:"0.9rem 1rem",marginBottom:"0.9rem",
            border:`1.5px solid ${pal.warm}55`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",
            color:pal.warmT,fontWeight:800,textTransform:"uppercase",letterSpacing:"0.08em",marginBottom:"0.45rem"}}>
            why it had to be this way
          </div>
          {/* THE PROOF WAS ONE PARAGRAPH AND IT MEASURED TWENTY-FIVE LINES.
              Three moves and a moral, run together with a <br/><br/> in the
              middle doing the work of a paragraph break. The three moves are
              the proof, in the order that makes it one, so they are numbered;
              the moral is the thing worth keeping afterwards, so it goes
              under its own name below a hairline.

              What makes this proof worth meeting is not that it works but
              that Q never appears in the answer: the quotient of a division
              nobody performed is multiplied by zero and stops mattering. It
              is also the exact move the partial fractions slide runs at the
              end of the chapter, so naming it here is what lets a reader
              recognise it there. */}
          {(()=>{
            // THE SAME TRAP AS THE COACH LINE ABOVE, three lines further on.
            // `rootFactor` was built carefully, with a real minus sign and
            // the bracket of a negative root written (x + 1); every other
            // place in these three steps then interpolated the raw number,
            // so on a negative root the reader got "Plug in x=-1", "p(-1)"
            // twice, and a collapse written "(-1−(-1))": three hyphens
            // where the rest of the app prints U+2212, and an expression
            // nobody writes that way. `num` is the module's own formatter
            // and it carries the right glyph; the collapse is now the
            // factor with the number put into it, so a negative root reads
            // (−1 + 1) and a positive one (2 − 2).
            const r = num(foundRoot)
            const rootFactor = foundRoot<0 ? `x+${-foundRoot}` : `x−${foundRoot}`
            const rootMinusRoot = foundRoot<0 ? `${r}+${-foundRoot}` : `${r}−${foundRoot}`
            return <StepChain dark={dark} col={pal.warm} bare
              steps={[
                <>Dividing by ({rootFactor}) always leaves{" "}
                  <strong style={{color:pal.warmT}}>p(x) = ({rootFactor})·Q(x) + R</strong>, where R
                  has to be a plain number, because its degree can’t reach the degree-1
                  divisor.</>,
                <>Plug in x = {r}: the first term collapses to
                  ({rootMinusRoot})·Q({r}) = 0, leaving{" "}
                  <strong style={{color:pal.warmT}}>p({r}) = R</strong>.</>,
                <>You tested p({r}) and got 0, which is the theorem showing up, not a
                  coincidence.</>,
              ]}
              coda={{k:"The move worth keeping", read:<>Notice what you never had to know:{" "}
                <strong style={{color:pal.warmT}}>Q</strong>. Whatever that quotient turns out to
                be, it is standing next to a zero, so it cannot affect the answer. That is how one
                substitution hands you the remainder of a division you never carried out: choose
                the value of x that kills the term you do not want.</>}}/>
          })()}
        </motion.div>

        <ContinueButton dark={dark} done={phase>=5} step={3} of={4} onClick={()=>setPhase(5)} color={pal.sand} label="When the remainder is not zero"/>
      </motion.div>
    )}

    {phase>=5&&(
      <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}>
        {/* The slide is titled so that long division is never necessary, and
            every use of the theorem above it has remainder zero, so the
            general statement that makes the title true goes here: the
            remainder is p(a) for ANY a, root or not. It costs three lines
            and it is the version that gets used. Verified on this slide’s
            own polynomial: p(3) = 27 − 18 − 3 + 2 = 8, so x³−2x²−x+2
            divided by (x−3) leaves remainder 8. */}
        <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.05}}
          className="kaus-cardx" style={{borderRadius:16,padding:"1.1rem 1.2rem",marginBottom:"0.9rem",
            border:`2px solid ${pal.sand}`,background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
            letterSpacing:"0.1em",textTransform:"uppercase",color:pal.sandT,marginBottom:"0.5rem"}}>
            You do not need a root for this
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:700,
            color:pal.ink,lineHeight:1.4,marginBottom:"0.75rem"}}>
            Zero remainder is just the <span style={{color:pal.sandT}}>lucky case</span>. The
            theorem hands you the remainder for every a.
          </div>
          <div style={{textAlign:"center",padding:"0.2rem 0 0.6rem"}}>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",fontWeight:800,
              color:pal.ink,lineHeight:1.45,letterSpacing:"-0.015em"}}>
              p(x) ÷ (x−<span style={{color:pal.warmT}}>3</span>) leaves{" "}
              <span style={{color:pal.warmT}}>p(3)</span> = 27 − 18 − 3 + 2 ={" "}
              <span style={{color:pal.sandT}}>8</span>
            </div>
          </div>
          <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.8}}>
            No division anywhere. Four multiplications and three additions replaced the
            whole long-division layout, which is what the title of this slide meant: you are
            never obliged to divide, because <b style={{color:pal.sandT}}>evaluating is
            dividing</b>, told backwards.
          </div>
          <div style={{marginTop:"0.65rem",fontSize:"1.3rem",fontWeight:600,color:pal.ink,lineHeight:1.8}}>
            Reach for it any time a question asks only for the remainder, and whenever you want
            to test a candidate root cheaply: a single evaluation settles it.
          </div>
        </motion.div>

        <ContinueButton dark={dark} done={phase>=6} step={4} of={4} onClick={()=>setPhase(6)} color={pal.sage} label="Where the quotient was hiding"/>
      </motion.div>
    )}

    {phase>=6&&(
      <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}>
        {/* THE CHAPTER ASKED THE READER TO DIVIDE AND NEVER SHOWED HOW.
            Two slides say "divide the factor out and the cubic drops to
            x²−x−2", the pool asks for a quotient by name and for synthetic
            division by name, and the mechanics appeared nowhere. It does
            not need a method of its own: the running total that evaluates
            p(a) already holds the quotient, which is the whole content of
            synthetic division. Verified on this slide's own polynomial,
            p(x) = x³−2x²−x+2 at a = 3: carry 1; 1·3 = 3, −2+3 = 1; 1·3 = 3,
            −1+3 = 2; 2·3 = 6, 2+6 = 8. Quotient x²+x+2, remainder 8, and
            (x−3)(x²+x+2) + 8 = x³−2x²−x+2. */}
        <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.05}}
          className="kaus-cardx" style={{borderRadius:16,padding:"1.1rem 1.2rem",marginBottom:"0.9rem",
            border:`2px solid ${pal.sage}`,background:dark?`${pal.sage}12`:`${pal.sage}08`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
            letterSpacing:"0.1em",textTransform:"uppercase",color:TXT(pal.sageT, dark),
            marginBottom:"0.5rem"}}>
            and the quotient was in your working all along
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:700,
            color:pal.ink,lineHeight:1.4,marginBottom:"0.75rem"}}>
            You threw away three numbers on the way to that 8. They are the{" "}
            <span style={{color:TXT(pal.sageT, dark)}}>quotient</span>.
          </div>
          <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.85,marginBottom:"0.7rem"}}>
            Run p(3) by accumulating instead of all at once, one coefficient at a time:
          </div>
          {/* The four moves were one paragraph, which is the shape this
              project does not use for a chain of consequence: each line
              below is caused by the one above it, so it is a StepChain. */}
          <div style={{marginBottom:"0.75rem"}}>
            <StepChain dark={dark} col={pal.sage} label="1  −2  −1  2" verdict="at a = 3"
              steps={[
                <>Carry the leading <strong>1</strong> down. Nothing has happened yet.</>,
                <>Multiply it by 3 and add the next coefficient: 3 + (−2) = <strong>1</strong>.</>,
                <>Multiply that by 3 and add the next: 3 + (−1) = <strong>2</strong>.</>,
                <>Multiply that by 3 and add the last: 6 + 2 = <strong>8</strong>.</>,
              ]}/>
          </div>
          <div style={{textAlign:"center",fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",
            fontWeight:800,color:TXT(pal.sageT, dark),lineHeight:1.6,marginBottom:"0.7rem",
            overflowWrap:"anywhere"}}>
            1 &nbsp; 1 &nbsp; 2 &nbsp;│&nbsp; 8
            <div style={{fontFamily:"'Inter',sans-serif",fontSize:"1.03rem",fontWeight:600,
              color:pal.ink2,marginTop:"0.25rem"}}>x² + x + 2, and then the remainder</div>
          </div>
          <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.85}}>
            The last number is the remainder you already had. The ones before it are the
            coefficients of the quotient, one degree down, in order. Laid out in a row like that
            the method has a name, <b style={{color:TXT(pal.sageT, dark)}}>synthetic division</b>,
            and it is not a second technique: it is the same multiply-and-add, with the working
            kept instead of binned.
          </div>
        </motion.div>

        <LevelBadge dark={dark} label="Remainder = p(a) · p(a)=0 → (x−a) is a factor · the running total is the quotient"/>
        <Next dark={dark} onClick={next} label="How your phone fakes a sine →"/>
      </motion.div>
    )}

  </>
}

// ── Poly_S8: Partial Fractions, split it to integrate it ──────────────────────

// Fraction display: numerator over denominator with a horizontal bar
// Takes the theme because the colour it is handed may be a fill hue, and
// which text colour that becomes depends on the surface.
function Frac({num, den, color, size="1.1rem", dark=false}) {
  return (
    <span style={{display:"inline-flex",flexDirection:"column",
      alignItems:"center",verticalAlign:"middle",
      margin:"0 0.15em",lineHeight:1.15,color:TXT(color||"inherit", dark)}}>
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
  // The one mcq step on this slide offers four options; the typed-answer
  // steps have no list to deal.
  const deal = useDeal(4)
  const [step, setStep] = useState(0)
  const [picks, setPicks] = useState({})
  const [finished, setFinished] = useState(false)
  // The two cards after the result are asked for, not delivered with it.
  const [extra, setExtra] = useState(0)
  const [reactions, setReactions] = useState({}) // step → Coach reaction line
  const [s8Notes, setS8Notes] = useState({})
  const s8CorrectRef = useRef(-1), s8WrongRef = useRef(-1)

  const steps = [
    {
      type:"mcq",
      // A QUESTION THE EYEBROW DOES NOT ANSWER. This step used to ask
      // "what’s the move?" with "use partial fractions" among the options,
      // on a slide whose eyebrow reads PARTIAL FRACTIONS in small caps an
      // inch above it: the chrome handed over the answer before the reader
      // reached the options. The move is named for free, so the step asks
      // the thing the chrome cannot say, which is what the split actually
      // looks like once you commit to it.
      //
      // The set-up sentence is also the Coach Pi line, because the trio
      // above the options speaks whatever stands before the ask. It used
      // to read "No formula applies directly", which is the card two
      // inches higher saying "matches nothing on the list of integrals you
      // know" a second time in Pi’s voice. It now carries the one fact the
      // reader needs to answer and nothing the card has already said.
      //
      // Brackets around the product stay wherever it is written out:
      // "1/(x−1)(x+1)" parses, by the precedence everyone is taught, as
      // (1/(x−1))·(x+1), which is a different function from the one the
      // slide is about.
      // AND THE SET-UP MUST NOT COUNT THE PIECES EITHER. "One fraction over
      // each factor: something over (x−1), plus something over (x+1)" sat in
      // Pi’s bubble directly above an option offering a constant on each
      // plus a third piece over (x−1)(x+1), and killed that option before
      // the reader had read it. The set-up now says only where the
      // denominators come from, which is the fact the question needs, and
      // how many pieces there are is left for the options to disagree about.
      question:"The bottom is already factored, and the split rewrites 1/[(x−1)(x+1)] as a sum of pieces with those factors underneath. What does that sum look like?",
      opts:[
        "An unknown constant on each, one number per factor",
        "The original top kept on each, so 1/(x−1) + 1/(x+1)",
        "An unknown linear expression on each, ax+b over one and cx+d over the other",
        "A constant on each, plus a third piece over (x−1)(x+1) for what is left over",
      ],
      correct:0,
      // One note per wrong option. A reader who kept the 1 on both tops was
      // not over-parametrising, and a note about too many unknowns tells
      // them nothing about what they actually did.
      notes:[
        null,
        "Add those two back up: (x+1) + (x−1) over (x−1)(x+1) is 2x/(x²−1), not 1/(x²−1). Neither top can be 1, and the point of the unknowns is that you do not get to guess them.",
        "A linear top over a linear bottom is not a finished piece: divide ax+b by x−1 and a constant falls off the front, leaving a plain number over the factor anyway. Clearing the denominators also leaves four unknowns against three powers of x, so nothing would pin them down.",
        "That third piece is the fraction you started with, so it takes you back to where you began. Two constants already carry enough freedom to match both sides of the identity.",
      ],
      topic:"The shape of the split",
      // Flavour and bridge are per-step data, threaded into the banner
      // below, since one call site renders whichever step is current.
      flavour:"work",
      bridge:<>You know how to integrate one linear factor underneath. <b style={{color:pal.sandT,fontWeight:800}}>Getting back to that case means one piece per factor</b>, and the only thing left to choose is what sits above each one.</>,
      tip:"Count the unknowns you are allowed. Clearing the denominators gives one equation per power of x, and that is the budget.",
      hint:"A piece is finished when its top is simpler than the factor underneath it, and under a single linear factor the only thing simpler is a plain number. So each top is one unknown constant: A over (x−1) plus B over (x+1).",
      // `ask` is the on-demand hint behind the bulb and names the move;
      // `hint` is the wrong-pick correction; `reveal` is the short line
      // pinned to the accumulated-reveals list; and the worked reasoning on
      // a correct pick lives in `explain`.
      ask:["The piece underneath each top is linear. Ask what the biggest numerator is that still leaves a proper fraction over it.","Clear the denominators and count: an identity in x gives you one equation per power, so only so many unknowns can ever be determined."],
      reveal:"Shape of the split: A/(x−1) + B/(x+1), one constant per factor.",
      explain:(dark)=>(<>
        <ExSteps dark={dark} accent={P(dark).sand} steps={[
          <>The only antiderivative in reach is <strong>∫1/(x−a)dx = ln|x−a|</strong>, which needs a single linear factor underneath and a plain number on top.</>,
          <>So the shape is forced: <strong>1/[(x−1)(x+1)] = A/(x−1) + B/(x+1)</strong>, one unknown constant per factor. Anything of higher degree on top stops the piece being a proper fraction, and anything lower leaves nothing to solve for.</>,
        ]}/>
      </>),
      keep:<>A fraction with a factored denominator splits into one piece per factor, and a linear factor carries a single unknown constant above it. The shape is decided before any solving starts.</>,
    },
    {
      type:"num",
      question:"Multiply both sides by (x−1)(x+1): 1 = A(x+1) + B(x−1). Set x=1, and the moment (x−1)=0 the whole B-term dies. Solve what’s left for A:",
      placeholder:"A =",
      accept:v=>Math.abs(v-0.5)<0.01,
      // The two slips this step invites, named apart: stopping at the
      // left-hand side, and dividing the wrong way round.
      slip:v=>Math.abs(v-1)<0.01
        ? "That is the 2A, not the A. The line at x = 1 reads 2A = 1, so there is one division still to do."
        : Math.abs(v-2)<0.01
        ? "That is 2 divided by 1. The 2 is multiplying A, so it moves to the other side underneath, not on top."
        : "Put x = 1 into the identity first and write down the one line that survives, before solving anything. It should have a single unknown in it.",
      topic:"Killing the B term",
      flavour:"quick",
      bridge:"Both unknowns are in one line. Choosing x is what lets you ask about them one at a time.",
      tip:"x = 1 is the root of (x−1), the factor A sits above. So what A depends on is the OTHER bracket, read at that value.",
      hint:"Put x = 1 into the identity and look at B’s bracket: it becomes (1−1). Whatever B is, it is now being multiplied by zero, so the whole line collapses to 2A = 1.",
      ask:["Write the line out with x = 1 already in it: 1 = A(1+1) + B(0).","One equation, one unknown, and one division between you and the answer."],
      reveal:"At x=1: 2A = 1 → A = 1/2",
      explain:(dark)=>(<>
        <ExFormula dark={dark} accent={P(dark).warm} formula="2A = 1  →  A = 1/2"
          caption={<>At x = 1 the identity reads A(1+1) + B(0) = 1, so the B term is not there any more. You did not solve for B. You picked an x that made it stop existing.</>}/>
      </>),
      keep:<>Substituting a root of one factor deletes every term containing it. That turns a system in A and B into two independent one-line solves.</>,
    },
    {
      type:"num",
      question:"Same trick, opposite target: set x=−1 so the A-term dies instead. Solve for B:",
      placeholder:"B =",
      accept:v=>Math.abs(v+0.5)<0.01,
      // Almost every wrong answer here is the right size with the wrong
      // sign, so that one is named on its own.
      slip:v=>Math.abs(v-0.5)<0.01
        ? "Right size, wrong sign. The bracket left standing at x = −1 is (−1−1), which is −2, not 2."
        : Math.abs(v+1)<0.01
        ? "That is the −2B, not the B. The line reads −2B = 1, so there is one division left."
        : "Put x = −1 into the identity and write down the single line that survives, bracket and sign included, before dividing.",
      topic:"Killing the A term",
      flavour:"last",
      bridge:"Same move aimed at the other factor, and the bracket that survives is not the one that survived last time.",
      tip:"The move is the one you just made, pointed at the other factor.",
      hint:"Same move, other target: at x = −1 it is A’s bracket that goes to zero. What is left standing is B times (−1−1), so the line reads −2B = 1, minus sign and all.",
      ask:["Put x = −1 in and see which of the two brackets collapses this time.","Keep the sign on the one that survives: at x = −1 it is (−1−1), not (1+1)."],
      reveal:"At x=−1: −2B = 1 → B = −1/2",
      explain:(dark)=>(<>
        <ExFormula dark={dark} accent={P(dark).sage} formula="−2B = 1  →  B = −1/2"
          caption={<>At x = −1 the surviving bracket is (−1−1) = −2, which is where the minus sign on B comes from.</>}/>
        <ExNote dark={dark} accent={P(dark).sage} label="What you have now">
          Together the two solves give <strong>(1/2)/(x−1) − (1/2)/(x+1)</strong>, and each half is a
          plain number over a single linear factor, which is as far down as a fraction goes.
        </ExNote>
      </>),
      keep:<>One substitution per distinct root recovers one unknown. With distinct linear factors that is the job, and you never solve a system. A repeated factor gives up only its highest power this way, and the rest has to be chased with another value of x.</>,
    },
  ]

  const [reveals, setReveals] = useState([])
  const [numVal, setNumVal] = useState("")
  const [nums, setNums] = useState({})

  useEffect(()=>{ setNumVal("") }, [step])

  useEffect(()=>{
    if(!finished) return piPresence("reading", 5000)
    return ()=>piSilence()
  },[finished])

  // BOTH HANDLERS TAKE THE STEP THEY BELONG TO. They used to read the
  // current `step` out of scope, which was safe only while exactly one step
  // was on screen. The steps stack now, so an answer has to be recorded
  // against the question that asked it.
  function pick(k, i) {
    // Locks on the right answer only, like every other slide in this file.
    if(picks[k]===steps[k].correct) return
    const right = steps[k].correct===i
    tally.mark("step"+k, right)
    setPicks(p=>({...p,[k]:i}))
    if(right) {
      playSound("discover")
      setReactions(r=>({...r,[k]:randomVariant(CORRECT_LINES, s8CorrectRef)}))
      setReveals(r=>[...r, steps[k].reveal])
      // No auto-advance: the ContinueButton in the feedback panel below
      // moves to the next step, or reveals the finished summary, only on a
      // click.
    } else {
      playSound("wrong")
      setReactions(r=>({...r,[k]:randomVariant(POLY_WRONG_LINES, s8WrongRef)}))
      setS8Notes(n=>({...n,[k]:(steps[k].notes||[])[i]||null}))
    }
  }

  function submitNum(k) {
    if(picks[k]!==undefined) return
    const v = parseFloat(String(numVal).replace(",","."))
    const okNum = !isNaN(v) && steps[k].accept(v)
    tally.mark("step"+k, okNum)
    if(okNum) {
      setPicks(p=>({...p,[k]:0}))
      // The typed number is kept per step: one shared `numVal` printed the
      // CURRENT box’s contents next to every earlier step’s tick once the
      // steps started stacking.
      setNums(n=>({...n,[k]:v}))
      setNumVal("")
      playSound("discover")
      setReactions(r=>({...r,[k]:randomVariant(CORRECT_LINES, s8CorrectRef)}))
      setReveals(r=>[...r, steps[k].reveal])
      // No auto-advance: the ContinueButton below moves forward.
    } else {
      playSound("wrong")
      setReactions(r=>({...r,[k]:randomVariant(POLY_TYPED_WRONG_LINES, s8WrongRef)}))
      // A typed number says more about the slip than a tapped option does,
      // so the note is chosen from the number itself.
      setS8Notes(n=>({...n,[k]:steps[k].slip ? steps[k].slip(isNaN(v) ? NaN : v) : null}))
    }
  }


  // Every wrong answer on this slide used to draw a line from one shared
  // pool, so it said the same thing whatever had been missed. Pi now
  // arrives with the hint for the question actually in front of the
  // reader.

  return <>
    {/* The coach line is one sentence. */}
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:"Undo the addition that built this fraction and every piece integrates." },
    ]}/>
    <motion.div initial={{opacity:0,y:-10}} animate={{opacity:1,y:0}} transition={{duration:0.4}}>
      <SlideEyebrow dark={dark} color={pal.sand}>Partial Fractions</SlideEyebrow>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.68rem,6.9vw,2.16rem)",fontWeight:800,letterSpacing:"-0.015em",
        color:pal.ink,lineHeight:1.25,marginBottom:"0.6rem"}}>
        You can’t integrate this.
        <br/><em style={{color:pal.sandT}}>Until you take it apart.</em>
      </div>
      {/* THE THREAD: this slide opens from what the last one left behind. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.24rem,4vw,1.34rem)",
        fontWeight:500,color:pal.ink,lineHeight:1.6,
        marginTop:"0.75rem",marginBottom:"1rem",
        padding:"0.85rem 1rem",borderRadius:14,
        borderLeft:`5px solid ${pal.sand}`,
        background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>
        {/* THE COUNT WAS WRONG TWICE. It read "four pages ago", was corrected
             to "five", and the slide it points at is neither: Rational
             Functions & Asymptotes is slide 6 in the build order and this
             card is on slide 9, so it is THREE pages back. A relative
             reference like this breaks every time a slide moves, which is
             how it has now been wrong in two different directions. */}
        A polynomial underneath tore a graph in half three pages ago, and breaking one into brackets
        is the oldest move in this chapter. Put the two together and a fraction nobody can total up
        comes apart into pieces that anybody can.
      </div>
    </motion.div>

    {/* THIRTY SECONDS ON THE INTEGRAL SIGN, BECAUSE THE WHOLE SLIDE RESTS ON IT.
        The headline said "you can't integrate this" and the next line printed
        an antiderivative, on slide ten of chapter four. Integrals are chapter
        22 and logarithms chapter 10, so every piece of the reason this
        technique is worth having was written in symbols the reader has not
        met. The technique really is for integration and pretending otherwise
        would be a worse lie, so the sign is supplied instead, in the smallest
        form that makes the rest of the slide readable. */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.15,duration:0.4}}
      className="kaus-cardx" style={{borderRadius:16,padding:"1rem 1.1rem",marginBottom:"0.9rem",
        background:dark?`${pal.sand}0e`:`${pal.sand}0a`,
        border:`2px dashed ${pal.sand}66`}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
        letterSpacing:"0.12em",textTransform:"uppercase",color:TXT(pal.sand, dark),
        marginBottom:"0.5rem"}}>
        Thirty seconds on the ∫ sign
      </div>
      {/* HALF THE LENGTH, AND NOTHING LOST. This was 140 words. Three of its
          sentences were apologising for the chapter order rather than
          teaching anything: that integrals come later, that logarithms come
          later, that none of it matters here. The block directly below
          already prints the easy shape, the hard one and the move between
          them, so saying it twice was the redundancy. What survives is the
          smallest thing that makes the rest of the slide readable, which is
          what this block was for. */}
      <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.8}}>
        ∫ reads <strong>total this up</strong>: it hands back an expression whose rate of
        change is the one you fed in. Only a short list of shapes can be totalled directly.
        A single bracket underneath is on that list, and{" "}
        <strong>two brackets multiplied together is not</strong>.
      </div>
    </motion.div>

    <motion.div initial={{opacity:0,x:-16}} animate={{opacity:1,x:0}} transition={{delay:0.2,duration:0.5}}
      style={{borderLeft:`4px solid ${pal.sand}`,paddingLeft:"0.9rem",marginBottom:"0.9rem"}}>
      {/* The integral that works, the one that does not, and the move, as
          three beats at readable size. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",fontWeight:700,
        color:pal.ink,lineHeight:1.5,marginBottom:"0.4rem"}}>
        ∫1/(x−a)dx = ln|x−a|
      </div>
      <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75,marginBottom:"0.4rem"}}>
        {/* "No formula at all" was false, and the slide disproved it four
            lines later by producing one. What is true is that nothing on the
            standard list of integrals has this shape, which is the actual
            difficulty and the reason the move below is worth making. */}
        Clean and direct. But <>∫ <Frac num="1" den="(x−1)(x+1)" size="1.18rem"/> dx</> matches
        nothing on that short list.
      </div>
      {/* The decomposition is the answer to step 0. Before it is answered
          this line says what the difficulty IS; after it, what the move is. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:800,
        color:pal.sandT,lineHeight:1.45}}>
        {picks[0]===0
          ? "So reverse the addition: split it back into integrable pieces."
          : "So the first decision is not how to integrate it. It is what to turn it into."}
      </div>
    </motion.div>

    {/* Equation + key insight about the trick. Gated on step 0, which asks
        what the move is: printed above the question, this panel answers it. */}
    {picks[0]===0&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.35,duration:0.4}}>
      <div className="kaus-cardx" style={{background:pal.sandF,padding:"0.9rem 1.1rem",borderRadius:"12px 12px 0 0",
        fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:"#fff",
        textAlign:"center",fontWeight:700,letterSpacing:"0.01em",
        boxShadow:`0 6px 24px ${pal.sand}33`}}>
        <span style={{display:"flex",alignItems:"center",justifyContent:"center",
          gap:"0.6rem",flexWrap:"wrap"}}>
          <Frac num="1" den="(x−1)(x+1)" color="#fff" size="clamp(1.36rem,5.5vw,1.6rem)"/>
          <span style={{color:"rgba(255,255,255,0.85)",fontSize:"1.7rem"}}>=</span>
          <Frac num="A" den="x−1" color="rgba(255,255,255,0.9)" size="clamp(1.36rem,5.5vw,1.6rem)"/>
          <span style={{color:"rgba(255,255,255,0.85)",fontSize:"1.7rem"}}>+</span>
          <Frac num="B" den="x+1" color="rgba(255,255,255,0.9)" size="clamp(1.36rem,5.5vw,1.6rem)"/>
        </span>
      </div>
      <div style={{background:dark?"rgba(168,137,62,0.12)":"rgba(168,137,62,0.11)",
        padding:"0.7rem 1rem",borderRadius:"0 0 12px 12px",marginBottom:"0.9rem",
        borderRight: `1.5px solid ${pal.sand}`, borderBottom: `1.5px solid ${pal.sand}`, borderLeft: `1.5px solid ${pal.sand}`,borderTop:"none"}}>
        {/* The multiplication, the trick, and its two instances, as a lead
            plus two colour matched cards. */}
        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.8,marginBottom:"0.55rem"}}>
          Multiply both sides by (x−1)(x+1) → <strong>1 = A(x+1) + B(x−1)</strong>.
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:800,
          color:pal.sandT,lineHeight:1.45,marginBottom:"0.55rem"}}>
          The same move as the remainder theorem: choose x so one term vanishes.
        </div>
        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"0.55rem"}}>
          {[
            {col:pal.warm,head:"Set x = 1",body:"B(1−1) = 0, so B disappears and A is alone"},
            {col:pal.sage,head:"Set x = −1",body:"A(−1+1) = 0, so only B remains"},
          ].map(({col,head,body},i)=>(
            <div key={i} style={{borderRadius:12,padding:"0.7rem 0.8rem",
              border:`2px solid ${col}`,background:dark?`${col}16`:`${col}0b`}}>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:800,
                color:TXT(col, dark),lineHeight:1.3,marginBottom:"0.25rem"}}>{head}</div>
              <div style={{fontSize:"1.12rem",color:pal.ink,lineHeight:1.55}}>{body}</div>
            </div>
          ))}
        </div>
      </div>
    </motion.div>}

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
              padding:"0.65rem 0.9rem",borderRadius:12,
              background:dark?`${rc}20`:`${rc}10`,
              border:`2px solid ${rc}`,
              boxShadow:dark?`0 2px 12px ${rc}33`:`0 2px 10px ${rc}22`}}>
            <span style={{color:TXT(rcT, dark),fontWeight:700,fontSize:"1.2rem"}}>✓</span>
            <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
              color:pal.ink,fontWeight:700,lineHeight:1.5}}>{r}</span>
          </motion.div>
          )
        })}
      </div>
    )}

    {/* The current question: an MCQ for the strategy step, direct numeric
        solving for A and B. Gated on `finished` rather than `allDone`, so
        the last step’s own feedback panel and Continue button get their
        moment on screen before the wrap-up card appears, instead of swapping
        in on the same render the correct answer lands. */}
    {/* ONE STEP AT A TIME, AND THE PREVIOUS ONE THROWN AWAY. This block was
        keyed on `step`, so pressing Next replaced the question, the reader’s
        answer and its explanation with the next question: 1222px out of the
        page above them in a single frame, which is the largest drop left in
        the chapter. Every other slide in this module stacks. This one does
        now too: the finished steps stay, each with what it asked, what was
        answered and why, and the new one opens underneath. */}
    {steps.slice(0, step+1).map((_, i) => (
      <motion.div key={i} initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}>
        {/* The label names the move and the coach carries the pointer that
            helps on this step. A label such as "Step 2 of 3" says where the
            reader is, not what is being asked. */}
      <Arena dark={dark} col={pal.sand}>
        <ChallengeIntro dark={dark} accent={pal.sand} topic={steps[i].topic}
          flavour={steps[i].flavour}          answered={picks[i]!==undefined}
          question={<QPrompt dark={dark} col={pal.sand}>{steps[i].question}</QPrompt>}/>
        {steps[i].type==="mcq" ? <div style={OPT_GRID}>{deal.map((o,p)=>{ const opt=steps[i].opts[o]
          const sel=picks[i]===o, right=o===steps[i].correct
          const isCorrectPick=sel&&right, isWrongPick=sel&&!right
          const solvedQ=picks[i]===steps[i].correct
          const dimmed=solvedQ&&!sel
          const {hue,hueT,style}=optStyle({dark,i:p,isCorrectPick,isWrongPick,dimmed,locked:solvedQ})
          return <motion.button key={o} {...optAnim(p,isWrongPick,dimmed)}
            whileHover={!solvedQ?{y:-3,scale:1.02,boxShadow:`0 10px 24px ${hue}3d`}:{}}
            whileTap={!solvedQ?{scale:0.975}:{}} onClick={()=>pick(i,o)}
            style={style}>
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",width:"clamp(30px, 8.4vw, 36px)",height:"clamp(30px, 8.4vw, 36px)",flexShrink:0,
              fontWeight:800,display:"flex",alignItems:"center",justifyContent:"center",borderRadius:12,
              background:isCorrectPick?pal.sageF:isWrongPick?"#A32D2D":`${hue}1f`,
              border:`1.5px solid ${isCorrectPick?pal.sage:isWrongPick?"#A32D2D":`${hue}80`}`,
              color:TXT((isCorrectPick||isWrongPick)?"#fff":hueT, dark)}}>
              {isCorrectPick?"✓":isWrongPick?"✗":String.fromCharCode(65+p)}
            </span>
            <span style={{minWidth:0}}>{opt}</span>
          </motion.button>
        })}</div> : (
          <div style={{display:"flex",alignItems:"center",gap:"0.7rem",
            padding:"0.9rem 1rem",borderRadius:12,
            background:dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.03)",
            border:`1.5px solid ${pal.bdr}`}}>
            <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",
              color:pal.sandT,fontWeight:800}}>{steps[i].placeholder}</span>
            {picks[i]!==undefined ? (
              <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",fontWeight:800,color:pal.sageT}}>
                {nums[i]} ✓
              </span>
            ) : (<>
              <NumInput value={numVal}
                onChange={v=>{
                  setNumVal(v)
                  setReactions(r=>{ const n={...r}; delete n[i]; return n })
                }}
                onEnter={()=>submitNum(i)} placeholder="?" width="4.5rem"
                label="Your answer, as a number"/>
              <motion.button whileHover={{y:-2}} whileTap={{scale:0.96}} onClick={()=>submitNum(i)}
                style={{background:pal.sandF,border:"none",borderRadius:9,padding:"0.6rem 1.2rem",
                  color:"#fff",fontSize:"1.2rem",fontWeight:700,cursor:"pointer"}}>
                Check
              </motion.button>
            </>)}
          </div>
        )}

        {/* `ask` is the on-demand hint for each of the three steps, and it
            names a move rather than running the arithmetic. `tip` is the
            step’s own framing, which used to be said over the question by a
            second voice and now opens the hint as its first beat. */}
        <HintButton dark={dark} accent={pal.sand} tip={steps[i].tip} hint={steps[i].ask}/>

        {/* The coach reacts INSIDE the feedback box on every answer, right
            or wrong, for the MCQ step and the numeric steps alike. */}
        <AnimatePresence>
          {steps[i].type==="mcq" ? (
            picks[i]!==undefined && (
              <CoachReaction dark={dark} solved={picks[i]===steps[i].correct} reaction={reactions[i]} wrongNote={s8Notes[i]}
                takeaway={picks[i]===steps[i].correct ? steps[i].keep : undefined}
                explanation={picks[i]===steps[i].correct ? steps[i].explain(dark) : steps[i].hint}/>
            )
          ) : (
            reactions[i] && (
              <CoachReaction dark={dark} solved={picks[i]!==undefined} reaction={reactions[i]} wrongNote={s8Notes[i]}
                takeaway={picks[i]!==undefined ? steps[i].keep : undefined}
                explanation={picks[i]!==undefined ? steps[i].explain(dark) : steps[i].hint}/>
            )
          )}
        </AnimatePresence>

        {/* Manual Continue, never an auto-advance */}
        {/* A WRONG PICK ALSO SET picks[i], so the way on appeared under a
            question that was still wrong and still open. The step has to be
            SOLVED. For the numeric steps picks[k] is only ever written on a
            correct answer, so the same test serves both. */}
        {(steps[i].type!=="mcq" ? picks[i]!==undefined : picks[i]===steps[i].correct) && (
          i < steps.length-1
            /* A BAND THAT SAYS "NEXT" SAYS NOTHING. Every other band in the
               project carries the name of what is coming, which is what
               makes pressing it a decision rather than a shrug, and every
               step here already has a topic. */
            ? <ContinueButton dark={dark} done={step>i} onClick={()=>setStep(s=>s+1)} color={pal.sand} label={steps[i+1].topic}/>
            : <ContinueButton dark={dark} done={finished} onClick={()=>setFinished(true)} color={pal.sage} label="The full picture"/>
        )}
      </Arena>
      </motion.div>
    ))}

    {finished&&(
      <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}>
        <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.9rem",
          background:dark?"rgba(45,90,78,0.12)":"rgba(45,90,78,0.11)",
          border:`2px solid ${pal.sage}`,
          boxShadow:dark?"0 4px 20px rgba(45,90,78,0.3)":"0 4px 16px rgba(45,90,78,0.15)"}}>
          <motion.div initial={{scale:0.8,opacity:0}} animate={{scale:1,opacity:1}}
            transition={{type:"spring",stiffness:260}}
            style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
              color:pal.sageT,fontWeight:700,marginBottom:"0.7rem"}}>
            <span style={{display:"flex",alignItems:"center",
              justifyContent:"center",gap:"0.6rem"}}>
              <Frac num="1" den="2(x−1)" color={pal.sage} size="clamp(1.42rem,5.8vw,1.7rem)"/>
              <span style={{color:pal.ink,fontSize:"1.7rem"}}>−</span>
              <Frac num="1" den="2(x+1)" color={pal.sage} size="clamp(1.42rem,5.8vw,1.7rem)"/>
            </span>
          </motion.div>
          <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.85,marginBottom:"0.5rem"}}>
            Each piece integrates:
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",textAlign:"center",
            color:pal.sageT,fontWeight:800,marginBottom:"0.6rem",lineHeight:1.45}}>
            <Frac num="1" den="2" size="1.25rem"/> ln|x−1| −{" "}
            <Frac num="1" den="2" size="1.25rem"/> ln|x+1| + C
          </div>
          <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.85}}>
            {/* "any rational function" overpromised: the split is only as
                good as the factorisation of the bottom, and saying so turns
                the sentence into the chapter’s own payoff rather than a
                slogan. */}
            <strong style={{color:pal.sageT}}>Partial fractions</strong> turn a rational
            function into a sum of pieces as simple as a fraction gets, as far down as you can
            factor the bottom. The splitting points are the roots of that denominator, which
            is why everything else in this chapter had to come first.
          </div>
        </div>

        {/* ONE PRESS, ONE THING. Finishing the split used to put the
            result, the rule for setting one up on your own and the card
            that closes the chapter on screen together. The badge and the
            way into practice stay where they are, because this is the
            chapter's last slide and they are the only way forward. */}
        <ContinueButton dark={dark} done={extra>=1} step={1} of={2} onClick={()=>setExtra(1)}
          color={pal.sand} label="Setting one up on your own"/>

        {extra>=1&&<>
        {/* The setup rule, which is the part that is genuinely hard to
            guess. With one clean case run on the slide, two distinct linear
            factors and a constant on top, nothing here transfers off that
            example. All three standard forms are below, plus the degree
            precondition that gets forgotten on a first attempt. */}
        <div className="kaus-cardx" style={{borderRadius:16,padding:"1.1rem 1.2rem",marginBottom:"0.9rem",
          border:`2px solid ${pal.sand}`,background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
            letterSpacing:"0.1em",textTransform:"uppercase",color:pal.sandT,marginBottom:"0.5rem"}}>
            Setting one up on your own
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:700,
            color:pal.ink,lineHeight:1.4,marginBottom:"0.75rem"}}>
            First, a gate: the top must have{" "}
            <span style={{color:TXT("#A32D2D", dark)}}>lower degree</span> than the bottom.
          </div>
          {/* The gate and the one rule that decides every numerator, above
              the three shapes, which are that rule met three times. */}
          {/* THE GATE, THE RULE AND THE EXCEPTION WERE ONE PARAGRAPH. Three
              separate things a reader has to act on, run together over eight
              lines. Three lines now, each doing one job. */}
          <div style={{fontSize:"1.26rem",color:pal.ink,lineHeight:1.72,marginBottom:"0.6rem"}}>
            If it does not, divide first and split whatever is left over. Skipping this is the
            usual reason a setup refuses to solve.
          </div>
          <div style={{fontSize:"1.26rem",color:pal.ink,lineHeight:1.72,marginBottom:"0.6rem"}}>
            Past the gate it is one piece per factor, and a single rule decides every numerator:
            it sits <b style={{color:pal.sandT}}>one degree below the factor it came from</b>,
            not below the power that factor is raised to.
          </div>
          <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.68,marginBottom:"0.9rem",
            padding:"0.7rem 0.9rem",borderRadius:12,
            borderLeft:`4px solid ${pal.sand}`,
            background:dark?`${pal.sand}12`:`${pal.sand}08`}}>
            The repeated case is where that distinction shows: B sits over (x − a)² and is still
            a plain constant, because the factor underneath it is only linear.
          </div>
          <div style={{display:"flex",flexDirection:"column",gap:"0.5rem"}}>
            {[
              {col:pal.sage,f:"(x − a)",p:"A / (x − a)",
               body:<>A distinct linear factor gets a single constant on top, and the cover-up trick finds it in one substitution.</>},
              {col:pal.warm,f:"(x − a)²",p:"A/(x − a) + B/(x − a)²",
               body:<>A repeated factor needs one piece at <b style={{color:pal.warmT}}>every</b> power up to its multiplicity, or the sum cannot reproduce the original.</>},
              {col:"#7b5ea7",f:"x² + bx + c",p:"(Ax + B) / (x² + bx + c)",
               body:<>A quadratic that will not factor over the reals gets a <b style={{color:TXT("#7b5ea7", dark)}}>linear</b> numerator, not a constant. One degree lower than its denominator, same as everywhere else.</>},
            ].map(({col,f,p,body},i)=>(
              <div key={i} style={{borderRadius:12,padding:"0.8rem 0.9rem",
                border:`1.5px solid ${col}`,background:dark?`${col}12`:`${col}08`}}>
                <div style={{display:"flex",alignItems:"baseline",gap:"0.6rem",flexWrap:"wrap",
                  marginBottom:"0.3rem"}}>
                  <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:800,
                    color:pal.ink2}}>{f}</span>
                  <span style={{color:pal.ink2,fontSize:"1.12rem"}}>→</span>
                  <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:800,
                    color:TXT(col, dark)}}>{p}</span>
                </div>
                <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.6}}>{body}</div>
              </div>
            ))}
          </div>
          <div style={{marginTop:"0.9rem",fontSize:"1.3rem",color:pal.ink,lineHeight:1.8}}>
            Reach for the whole technique whenever a rational function has to be worked on one
            piece at a time, which is most of what anybody ever does with one.
          </div>
        </div>
        </>}

        {extra>=1&&<ContinueButton dark={dark} done={extra>=2} step={2} of={2} onClick={()=>setExtra(2)}
          color={pal.sage} label="Ten slides, one move"/>}

        {extra>=2&&<>
        {/* EIGHT SLIDES AND THE CHAPTER JUST STOPPED. The other two
            chapters in this course close on something: inequalities on a
            recap the reader can reopen card by card, systems on four
            fields running the same two moves. This one ended on the last
            technique and a button, which leaves the best thing about the
            chapter unsaid, because it is the only thing none of the eight
            slides could say on its own. Every answer in it came out of the
            way the polynomial was WRITTEN rather than out of solving it,
            and that is worth one block at the end rather than nothing. */}
        <div className="kaus-cardx" style={{borderRadius:16,padding:"1.2rem 1.25rem",marginBottom:"1rem",
          border:`2.5px solid ${pal.sage}`,
          background:dark?`${pal.sage}16`:`${pal.sage}0b`,
          boxShadow:dark?`0 8px 28px ${pal.sage}22`:`0 6px 22px ${pal.sage}18`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
            letterSpacing:"0.12em",textTransform:"uppercase",color:pal.sageT,
            marginBottom:"0.55rem"}}>
            {/* THE COUNT WAS WRONG. This card is the LAST of ten slides (the
                 build order in buildSlides is not the order the functions are
                 defined in, which is how "eight" survived), and the seven
                 readings it lists below run across the whole chapter. */}
            Ten slides, one move
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",fontWeight:700,
            color:pal.ink,lineHeight:1.4,marginBottom:"0.8rem"}}>
            You hardly solved anything in this chapter.{" "}
            <span style={{color:pal.sageT}}>You read.</span>
          </div>
          <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.85}}>
            Where the ends go came off the <b style={{color:pal.warmT}}>top term</b>. How many
            roots there can be came off the <b style={{color:pal.warmT}}>degree</b>. Which
            fractions were even worth testing came off the{" "}
            <b style={{color:pal.warmT}}>first and last coefficients</b>. The sum and product of
            the roots were already sitting in <b style={{color:pal.warmT}}>b and c</b>. The walls
            came off the <b style={{color:pal.warmT}}>denominator</b>. The remainder of a long
            division you never performed came off{" "}
            <b style={{color:pal.warmT}}>one substitution</b>. And the split that made this
            integral possible came off the <b style={{color:pal.warmT}}>factored bottom</b>.
          </div>
          <div style={{marginTop:"0.75rem",fontSize:"1.3rem",color:pal.ink,lineHeight:1.85}}>
            There was arithmetic in there, and never much of it, because the reading is what made
            the little that was left worth doing. A polynomial writes its own answer down. The
            whole chapter was learning where to look.
          </div>
        </div>
        </>}

        <LevelBadge dark={dark} label="Partial fractions: split → integrate each piece"/>
        <motion.button onClick={()=>onGoToPractice?.()}
          whileHover={{y:-2}} whileTap={{scale:0.97}}
          style={{display:"block",width:"100%",padding:"0.95rem",
            background:pal.warmF,border:"none",borderRadius:12,color:"#fff",
            fontSize:"1.12rem",fontWeight:700,cursor:"pointer",
            boxShadow:`0 6px 24px ${pal.warm}44`}}>
          Go to Practice →
        </motion.button>
      </motion.div>
    )}
  </>
}


// ── THE AUXILIARY UNKNOWN ────────────────────────────────────────────────
// Simone, after I bolted a worked substitution onto the definition card on
// the first slide: "non ha senso presentare l'incognita ausiliaria così a
// random ... se non c'è una slide in questo modulo in cui la tratti bene
// l'incognita ausiliaria, falla, perchè è interessante e importante da
// vedere, non solo come una lettera messa lì per potenze superiori a 2, ma
// ha tanti modi per essere usata se si ha un pò di creatività."
//
// He is right twice over. One example dropped into a card about what the
// word "polynomial" means teaches the move as a patch for an awkward case,
// which is the smallest and least interesting thing it is. And the reason
// it is worth a slide is exactly the reason it could not live in that
// card: what makes substitution worth knowing is the RANGE of it, and a
// range needs room. A shift that kills a term, a sum and its reciprocal, a
// whole bracket renamed at once: none of those are "a letter for powers
// above 2", and none of them fit in a footnote.
//
// Where it sits: after Vieta, which closes the run of slides about solving
// a polynomial, and before rational functions, which opens the run about
// polynomials turning up inside other things. This slide is the hinge: it
// is the one that says things which are not polynomials become them.
function PolySlideSub({next, dark}) {
  const tally = useSlideTallies()
  const pal = P(dark)
  const deal = useDeal(4)
  const [step, setStep] = useState(0)      // the worked x⁴ − 5x² + 4
  const [ans, setAns] = useState(null)
  const [opened, setOpened] = useState(null)
  const solved = ans === 0

  // The worked example, one line at a time, so the rename is watched
  // happening rather than presented finished.
  const WORK = [
    { t:<>x⁴ − 5x² + 4 = 0</>, cue:"Name the repeat",
      say:"Two powers of x and nothing else, and one of them is the square of the other: x⁴ is (x²)²." },
    { t:<>put <b style={{color:TXT(pal.warm,dark)}}>t = x²</b></>, cue:"Rewrite it in t",
      say:"Give the repeated thing a name. Nothing about the equation changes, only what you are calling the unknown." },
    { t:<>t² − 5t + 4 = 0</>, cue:"Solve the quadratic",
      say:"And now it is a quadratic, which you can already solve four different ways." },
    { t:<>(t − 1)(t − 4) = 0 → t = 1 or t = 4</>, cue:"Two values for t, but t was never the question",
      say:"Neither of these is a root. t is the letter you invented, and the question was asked about x." },
    // THE ± IS NEW HERE AND IT IS THE STEP A FIRST-TIMER GETS WRONG: they
    // write x = 2 and quietly lose half the roots. The sign is named, and
    // so is the reason there are two.
    { t:<>x² = 1 → x = ±1  ·  x² = 4 → x = ±2</>, cue:"Undo the rename",
      say:"Back to x, and each t hands back two of them. Two numbers square to 4, namely 2 and −2, and ± is shorthand for taking both. Degree four, four roots, and the count comes out right." },
  ]

  // The gallery. Every entry is a different KIND of rename, which is the
  // whole argument of the slide: the move is not about powers.
  const KINDS = [
    { k:"a power of a power", col:pal.sage,
      eq:<>x⁶ − 7x³ − 8 = 0</>, put:<>t = x³</>,
      gives:<>t² − 7t − 8</>,
      note:<>The test is never “is there a big power”. It is whether the equation uses{" "}
        <b>two powers of the same thing</b>, one the square of the other.</> },
    { k:"a root", col:pal.warm,
      eq:<>x − 5√x + 6 = 0</>, put:<>t = √x</>,
      gives:<>t² − 5t + 6</>,
      note:<>Here x itself is the square: x = (√x)². And this one owes a check, because{" "}
        <b style={{color:TXT(pal.warm,dark)}}>√x is never negative</b>, so a negative t is
        thrown away rather than squared back.</> },
    { k:"an exponential", col:pal.sand,
      eq:<>4ˣ − 5·2ˣ + 4 = 0</>, put:<>t = 2ˣ</>,
      gives:<>t² − 5t + 4</>,
      note:<>4ˣ is (2ˣ)², so the same shape is hiding in an equation with no polynomial
        anywhere in it. t = 2ˣ is always <b>positive</b>, which again decides what you may
        take back.</> },
    { k:"a whole bracket", col:pal.sage,
      eq:<>(x²+x)² − 8(x²+x) + 12 = 0</>, put:<>t = x² + x</>,
      gives:<>t² − 8t + 12</>,
      note:<>The renamed thing does not have to be a power of x. It can be any expression
        the equation keeps repeating, and spotting the repeat is what the question is really asking.</> },
    { k:"a sum and its reciprocal", col:pal.warm,
      eq:<>x² + 1/x² − 3(x + 1/x) + 2 = 0</>, put:<>t = x + 1/x</>,
      gives:<>t² − 3t + 0</>,
      note:<>The prettiest one. t² = x² + 2 + 1/x², so x² + 1/x² is <b>t² − 2</b>: the
        substitution pays for itself by turning the awkward pair into one letter.</> },
    { k:"a shift of the axis", col:pal.sand,
      eq:<>x³ + 6x² + 9x + 4 = 0</>, put:<>x = y − 2</>,
      gives:<>y³ − 3y + 2</>,
      note:<>Not a rename, a move: slide the whole picture sideways and the x² term vanishes.
        This is the first step of the cubic formula, and it is a substitution.</> },
  ]

  return <>
    <SlideIntro dark={dark} beats={[
      { mood:"thinking", eyebrow:"Coach Pi",
        text:"Some equations are a polynomial wearing a disguise. Learning to see through one is worth more than another formula." },
    ]}/>

    <motion.div initial={{opacity:0,y:-10}} animate={{opacity:1,y:0}} transition={{duration:0.4}}>
      <SlideEyebrow dark={dark} color={pal.warm}>The auxiliary unknown</SlideEyebrow>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"2rem",fontWeight:800,
        letterSpacing:"-0.015em",color:pal.ink,lineHeight:1.26,marginBottom:"0.6rem"}}>
        You already know how to solve this.<br/>
        <span style={{color:TXT(pal.warmT, dark)}}>It just is not written that way yet.</span>
      </div>
      <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.78,marginBottom:"1rem"}}>
        Everything in this chapter so far has run on a polynomial in x. The move on this slide
        costs one line and hands you equations that were never polynomials at all.
      </div>
    </motion.div>

    {/* 1 · THE WORKED CASE, a line at a time */}
    <div style={{borderRadius:16,padding:"1rem 1.05rem",marginBottom:"1.1rem",
      border:`2px solid ${pal.warm}`,background:dark?`${pal.warm}12`:`${pal.warm}08`}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
        letterSpacing:"0.1em",textTransform:"uppercase",color:TXT(pal.warmT, dark),
        marginBottom:"0.6rem"}}>watch one go through</div>
      <div style={{display:"flex",flexDirection:"column",gap:"0.5rem"}}>
        {WORK.slice(0, step+1).map((w,i)=>(
          <motion.div key={i} initial={i===step&&step>0?{opacity:0,y:8}:false}
            animate={{opacity:1,y:0}} transition={{duration:0.28}}
            style={{paddingLeft:"0.85rem",borderLeft:`3px solid ${i===step?pal.warm:`${pal.warm}44`}`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",fontWeight:800,
              color:pal.ink,lineHeight:1.5}}>{w.t}</div>
            <div style={{fontSize:"1.2rem",color:pal.ink2,lineHeight:1.62,marginTop:"0.15rem"}}>
              {w.say}
            </div>
          </motion.div>
        ))}
      </div>
    </div>

    {/* The seam sits OUTSIDE the panel, the way every other seam in this
        chapter does: a control painted inside a painted box reads as part
        of the box rather than as the way on. It names the line it is about
        to add, and once the working is finished it stays, marked done,
        instead of vanishing and leaving the reader to wonder whether a
        press was missed. */}
    <ContinueButton dark={dark} color={pal.warm}
      done={step >= WORK.length-1}
      label={step < WORK.length-1 ? WORK[step+1].cue : "All four roots, and never a quartic solved"}
      onClick={()=>setStep(s=>Math.min(s+1, WORK.length-1))}/>

    {/* 2 · WHAT ACTUALLY HAPPENED, once the working is finished */}
    {step >= WORK.length-1 && (
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}
        style={{borderRadius:16,padding:"1rem 1.05rem",marginBottom:"1.1rem",
          borderLeft:`5px solid ${pal.sage}`,background:dark?`${pal.sage}14`:`${pal.sage}0a`}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
          letterSpacing:"0.1em",textTransform:"uppercase",color:TXT(pal.sageT, dark),
          marginBottom:"0.45rem"}}>what the move actually is</div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",fontWeight:800,
          color:pal.ink,lineHeight:1.35,marginBottom:"0.6rem"}}>
          Nothing was solved that you could not solve before.
        </div>
        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.78}}>
          The equation did not change. What changed is <b>which thing you agreed to call the
          unknown</b>, and the awkwardness went into the name. Spot a repeated expression, give
          it a letter, and whatever is left is usually a shape you have already been taught.
        </div>
      </motion.div>
    )}

    {/* 3 · THE QUESTION: the skill is recognising the pattern */}
    {step >= WORK.length-1 && (<>
      <ChallengeIntro dark={dark} accent={pal.sand} topic="Spotting the disguise" flavour="trap"
        answered={solved}
        question={<div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:700,
          color:pal.ink,lineHeight:1.4,marginBottom:"1rem"}}>
          Which one of these is a <span style={{color:pal.sandT}}>quadratic in disguise</span>?
        </div>}/>
      <div style={OPT_GRID}>
      {deal.map((o,p)=>{
        const opt=["x⁸ − 6x⁴ + 5 = 0","x³ − 6x + 5 = 0","x⁴ − 6x³ + 5 = 0","x⁵ − 6x² + 5 = 0"][o]
        const sel=ans===o, right=o===0
        const isCorrectPick=sel&&right, isWrongPick=sel&&!right
        const dimmed=solved&&!sel
        const {hue,hueT,style}=optStyle({dark,i:p,isCorrectPick,isWrongPick,dimmed,locked:solved})
        return <motion.button key={o} {...optAnim(p,isWrongPick,dimmed)}
          whileHover={!solved?{y:-3,scale:1.02,boxShadow:`0 10px 24px ${hue}3d`}:{}}
          whileTap={!solved?{scale:0.975}:{}}
          onClick={()=>{ if(solved) return; setAns(o); tally.mark("spot", o===0); playSound(o===0?"correct":"wrong")
          coachSay(o===0?"correct":"wrong", o===0
            ? "One exponent exactly double the other. That is the whole disguise, and you saw through it."
            : "Check the two exponents against each other: the disguise only works when one is exactly twice the other.") }}
          style={style}>
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",width:"clamp(30px, 8.4vw, 36px)",height:"clamp(30px, 8.4vw, 36px)",flexShrink:0,
            fontWeight:800,display:"flex",alignItems:"center",justifyContent:"center",borderRadius:12,
            background:isCorrectPick?pal.sageF:isWrongPick?"#A32D2D":`${hue}1f`,
            border:`1.5px solid ${isCorrectPick?pal.sage:isWrongPick?"#A32D2D":`${hue}80`}`,
            color:TXT((isCorrectPick||isWrongPick)?"#fff":hueT, dark)}}>
            {isCorrectPick?"✓":isWrongPick?"✗":String.fromCharCode(65+p)}
          </span>
          <span style={{minWidth:0,fontFamily:"'DM Mono',monospace",fontWeight:700}}>{opt}</span>
        </motion.button>
      })}
      </div>
      <HintButton dark={dark} accent={pal.sand}
        tip="Two powers of x, and ask whether the bigger one is the square of the smaller."
        hint="Write each pair of exponents down: 8 and 4, 3 and 1, 4 and 3, 5 and 2. You want the one where doubling the smaller gives the bigger exactly."/>

      {ans!==null && !solved && (
        <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
          className="kaus-cardx" style={{marginTop:"0.9rem",padding:"1rem 1.1rem",borderRadius:12,
            border:"2px solid #A32D2D",
            background:dark?"rgba(163,45,45,0.15)":"rgba(163,45,45,0.1)"}}>
          <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.72}}>
            {ans===1
              ? <>x³ − 6x + 5 has exponents 3 and 1, and 1 doubled is 2, not 3. It is an
                ordinary cubic, and the rational root theorem two slides back is what opens
                it: x = 1 works.</>
              : ans===2
              ? <>Exponents 4 and 3. Doubling 3 gives 6, so there is no t whose square is x⁴
                while t itself is x³. Consecutive powers never make this shape.</>
              : <>Exponents 5 and 2. Doubling 2 gives 4, one short of 5. Close enough to be
                worth checking, which is exactly why the check is worth doing.</>}
          </div>
          <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75,marginTop:"0.5rem"}}>
            Card is still open. Go again.
          </div>
        </motion.div>
      )}
    </>)}

    {/* 4 · THE GALLERY: the reason this is a slide and not a footnote */}
    {solved && (<>
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}>
        <div style={{margin:"1.5rem 0 0.4rem"}}>
          <SlideEyebrow dark={dark} color={pal.sage}>And it is not about powers</SlideEyebrow>
        </div>
        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.78,marginBottom:"0.9rem"}}>
          A letter standing in for x² is the smallest thing this move does. Six of them, each
          renaming something different. <b>Open one</b> and read what it turned into.
        </div>
        <div style={{display:"flex",flexDirection:"column",gap:"0.5rem",marginBottom:"1rem"}}>
          {KINDS.map((k,i)=>{
            const open = opened===i
            return (
              <div key={k.k} style={{borderRadius:12,overflow:"hidden",
                border:`2px solid ${open?k.col:`${k.col}66`}`,
                background:dark?`${k.col}10`:`${k.col}08`}}>
                <button onClick={()=>setOpened(open?null:i)} data-hold=""
                  aria-expanded={open}
                  style={{width:"100%",textAlign:"left",cursor:"pointer",border:"none",
                    background:"transparent",padding:"0.7rem 0.85rem",
                    display:"flex",alignItems:"center",gap:"0.7rem"}}>
                  <span aria-hidden="true" style={{flexShrink:0,fontFamily:"'DM Mono',monospace",
                    fontSize:"1.03rem",fontWeight:800,color:TXT(k.col, dark)}}>{open?"−":"+"}</span>
                  <span style={{minWidth:0,flex:1}}>
                    <span style={{display:"block",fontFamily:"'DM Mono',monospace",
                      fontSize:"0.93rem",fontWeight:800,letterSpacing:"0.08em",
                      textTransform:"uppercase",color:TXT(k.col, dark)}}>{k.k}</span>
                    <span style={{display:"block",fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
                      fontWeight:700,color:pal.ink,lineHeight:1.3,marginTop:"0.1rem"}}>{k.eq}</span>
                  </span>
                </button>
                {open && (
                  <motion.div initial={{opacity:0,y:-4}} animate={{opacity:1,y:0}}
                    style={{padding:"0 0.85rem 0.8rem 2.2rem"}}>
                    <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:800,
                      color:TXT(k.col, dark),lineHeight:1.7,marginBottom:"0.35rem"}}>
                      put {k.put} → {k.gives}
                    </div>
                    <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.7}}>{k.note}</div>
                  </motion.div>
                )}
              </div>
            )
          })}
        </div>
      </motion.div>

      {/* 5 · THE TWO DEBTS, which is what stops this being a trick */}
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}
        style={{borderRadius:16,padding:"1rem 1.05rem",marginBottom:"1rem",
          border:`2px solid ${pal.sand}`,background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
          letterSpacing:"0.1em",textTransform:"uppercase",color:TXT(pal.sandT, dark),
          marginBottom:"0.5rem"}}>what a substitution asks back</div>
        <div style={{display:"grid",gap:"0.55rem",
          gridTemplateColumns:"repeat(auto-fit,minmax(min(235px, 100%), 1fr))"}}>
          <div style={{borderRadius:12,padding:"0.75rem 0.85rem",
            border:`2px solid ${pal.warm}`,background:dark?`${pal.warm}12`:`${pal.warm}08`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:800,
              color:TXT(pal.warmT, dark),marginBottom:"0.25rem"}}>the new letter has a range</div>
            <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.65}}>
              √x is never negative and 2ˣ is never zero. A t outside the range is not a
              solution you missed, it is one that never existed.
            </div>
          </div>
          <div style={{borderRadius:12,padding:"0.75rem 0.85rem",
            border:`2px solid ${pal.sage}`,background:dark?`${pal.sage}12`:`${pal.sage}08`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:800,
              color:TXT(pal.sageT, dark),marginBottom:"0.25rem"}}>you have to come back</div>
            <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.65}}>
              t is not the answer to anything that was asked. Each t goes back through the
              rename, and one t can hand you two x, or none at all.
            </div>
          </div>
        </div>
        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75,marginTop:"0.7rem"}}>
          Both debts are the same debt: the letter you invented is yours, and the question was
          never about it.
        </div>
      </motion.div>

      <LevelBadge dark={dark} label="rename the repeat · solve · and come back"/>
      <Next dark={dark} onClick={next} label="When the bottom hits zero →"/>
    </>)}
  </>
}

function buildSlides(dark) {
  const pal = P(dark)
  return [
    // THE ORDER CHANGED. The Taylor slide used to be first, which asked the
    // reader to care about a polynomial shadowing sine before the word
    // polynomial had been used. It is the best thing in the chapter and it
    // reads as the payoff, so it now sits second from last, after roots,
    // factors and division have all been spent.
    { accent:pal.warm, content:({next,dark,onGoToPractice})=><PolySlide0 next={next} dark={dark}/> },
    { accent:pal.sage, content:({next,dark})=><PolySlide2 next={next} dark={dark}/> },
    { accent:pal.warm, content:({next,dark})=><PolySlide3 next={next} dark={dark}/> },
    { accent:pal.sand, content:({next,dark})=><PolySlide4 next={next} dark={dark}/> },
    { accent:pal.sage, content:({next,dark})=><PolySlide5 next={next} dark={dark}/> },
    { accent:pal.warm, content:({next,dark})=><PolySlideSub next={next} dark={dark}/> },
    { accent:pal.warm, content:({next,dark})=><Poly_S6 next={next} dark={dark}/> },
    { accent:pal.sage, content:({next,dark})=><Poly_S7 next={next} dark={dark}/> },
    { accent:pal.warm, content:({next,dark})=><PolySlide1 next={next} dark={dark}/> },
    { accent:pal.sand, content:({next,dark,onGoToPractice})=><Poly_S8 next={next} dark={dark} onGoToPractice={onGoToPractice}/> },
  ]
}

// CROSS OR TOUCH, DRAWN.
//
// The paragraph beside this says, in words, that a simple root sends the
// curve straight through the axis and a doubled one brings it down, touches
// and turns it back the way it came. That is a picture being described and
// not drawn, which is this project's standing reason to draw one. It also
// breaks the longest unbroken read in the chapter, 2819px of it, which is
// the second reason.
//
// Two panels, the same axis, nothing on them but the two shapes and the
// count of degrees each root was charged. No numbers inside the figure.
function CrossOrTouch({ dark }) {
  const pal = P(dark)
  // Raw viewBox numbers shrink with the figure, so these labels fell under the
  // readability floor on a 320px phone. figPx asks for a size ON SCREEN and holds
  // it below the reference width, leaving 390 and wider exactly as they were.
  const ref = useRef(null), k = useFigK(ref)
  // A band for the drawing and a band for the words, so a label can never
  // end up under a curve: the first version put "crosses" straight through
  // the falling branch.
  const W = 330, H = 148, AY = 62
  // A CENTRED LABEL CAN LEAVE THE BOX once the type stops shrinking with the
  // figure: "charged twice" under the right panel is thirteen mono characters,
  // which at the narrow-phone size is 160 viewBox units against a box of 330,
  // and centring it on 253 put its last letter outside. Mono has one advance
  // width, so the half-width is known and the centre can simply be clamped
  // inside the box. Nothing moves at the reference width, where it fits.
  const labS = figPx(13.4, k, 16), capS = figPx(12.6, k, 15)
  const mid = (x, text, size) => {
    const half = text.length * size * 0.62 / 2
    return Math.max(half + 3, Math.min(W - half - 3, x))
  }
  const panel = (x0, path, label, charge, col) => (
    <g>
      <line x1={x0+8} y1={AY} x2={x0+142} y2={AY} stroke={pal.ink2} strokeWidth={1.5} opacity={0.5}/>
      <path d={path} fill="none" stroke={FILL(col)} strokeWidth={3} strokeLinecap="round"/>
      <circle cx={x0+75} cy={AY} r={6} fill={FILL(col)} stroke={dark?"#0e0c08":"#fdf8f0"} strokeWidth={2}/>
      <text x={mid(x0+75, label, labS)} y={120} textAnchor="middle" fontFamily="'DM Mono',monospace"
        fontSize={labS} fontWeight={700} fill={TXT(col, dark)}>{label}</text>
      <text x={mid(x0+75, charge, capS)} y={139} textAnchor="middle" fontFamily="'DM Mono',monospace"
        fontSize={capS} fill={pal.ink2}>{charge}</text>
    </g>
  )
  return (
    <svg ref={ref} viewBox={`0 0 ${W} ${H}`} style={{width:"100%",display:"block"}} role="img"
      aria-label="Two curves meeting the same axis. The first goes straight through it, the root charged once. The second comes down, touches and turns back the way it came, the root charged twice.">
      {panel(10, "M18,16 C50,16 62,62 85,62 C108,62 120,100 152,100", "crosses", "charged once", pal.warm)}
      {panel(178, "M186,16 C212,16 234,62 253,62 C272,62 294,16 320,16", "touches", "charged twice", pal.sage)}
    </svg>
  )
}

export default function PolynomialsModule({sent,mode,darkMode,onComplete,onGoToPractice,startSlide,onSlideChange}){
  // Re-entering the chapter starts the slide tallies from nothing.
  useEffect(()=>{ resetTally() },[])
  const pal=P(darkMode)
  // `sent` is set when the reader was aimed at a specific slide from outside
  // the chapter, by a panel that knows exactly which slide dismantles the
  // belief it is about. Module skips its own Learn/Practice intro for such a
  // visit, so opening this component’s OWN landing page with the same two
  // choices would ask the reader where they want to go straight after
  // sending them somewhere.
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
  // the render below keeps each of those mounted for good, hidden with CSS
  // `display` when it is not the current one, so a slide’s internal state,
  // the answered questions, the revealed phases and hints and the dialled
  // sliders, sits untouched until the reader comes back. Giving the visible
  // slide’s subtree a `key={slide}` inside AnimatePresence instead unmounts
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
  // A SAVED RESUME POSITION CAN OUTLIVE THE CHAPTER IT POINTS INTO. The
  // index and the chapter’s length are both written to localStorage when the
  // reader leaves, and neither is revalidated when they come back; every
  // slide added or removed since then makes the stored pair a little more
  // wrong. Left alone, an index past the end matches no slide in the render
  // below, so the chapter paints as an empty page under a counter reading
  // "10 / 9", with nothing on it and no way forward.
  useEffect(()=>{ if(slide > slides.length-1) setSlide(Math.max(0, slides.length-1)) },
    [slide, slides.length])
  useEffect(()=>{ if(view==="landing"||view==="practice")return; onSlideChange?.(slide, slides.length) }, [slide, view])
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

  if(view==="landing") return (
    <motion.div initial={{opacity:0,y:16}} animate={{opacity:1,y:0}} style={{maxWidth:720,margin:"0 auto",padding:"1rem"}}>

      <div className="kaus-mast" style={{display:"flex",alignItems:"center",gap:"1rem",flexWrap:"wrap",marginBottom:"1.15rem",paddingTop:"0.3rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.75rem,7.2vw,2.3rem)",fontWeight:500}}>
          <span style={{color:pal.warmT}}>aₙ</span><span style={{color:pal.ink}}>xⁿ+...+</span>
          <span style={{color:pal.sageT}}>a₁</span><span style={{color:pal.ink}}>x+</span>
          <span style={{color:pal.sandT}}>a₀</span>
        </div>
        {/* The chapter landing carries one flourish beside its own big symbol: a curve, an arc, a row of dots, drawn at 0.6 opacity next to a heading that already names the subject. It illustrates the title rather than adding to it, and every one of the twenty-one chapters has the same one, so none of them is announced. */}
        <svg aria-hidden="true" focusable="false" width="140" height="88" viewBox="0 0 140 88" style={{flexShrink:0,opacity:0.6}}>
          <motion.path d="M 8 20 C 35 20, 35 68, 62 68 C 89 68, 89 12, 116 12 C 128 12, 132 30, 132 44"
            fill="none" stroke={pal.warm} strokeWidth={3.5} strokeLinecap="round"
            initial={{pathLength:0,opacity:0}} animate={{pathLength:1,opacity:1}}
            transition={{duration:1.3,ease:"easeInOut",delay:0.25}}/>
        </svg>
      </div>

      <ChapterTitle dark={darkMode} pal={pal}
        title={<>Add and multiply.<br/>Nothing else.</>}
        blurb={<>Every curve on a screen is secretly made of the same thing. <strong style={{color:pal.warmT}}>Powers of x, scaled and added, and nothing else allowed</strong>: with only that you can imitate any smooth curve closely enough that nobody can tell. The degree is a budget, buying so many bends and so many crossings, and the chapter is about how it gets spent.</>}/>


<ChapterDoors n={4} dark={darkMode} pal={pal}
        /* THE DOOR LISTED THE CHAPTER IN AN ORDER THE CHAPTER DOES NOT RUN
           IN: roots before the ends, Taylor before the remainder theorem. The
           one line a reader gets before going in now walks the same path they
           will. */
        learnDesc={"How a degree gets spent: the two ends of the curve, the roots, a shortlist of candidates, Vieta, asymptotes, the remainder theorem, and the series your phone computes sine with."}
        practiceDesc={"Every answer is followed by why, including the ones you got right."}
        onLearn={()=>setView("learn")} onPractice={()=>onGoToPractice?.()}/>

      
    </motion.div>
  )

  

  function goPrevOrExit(){
    stopSpeaking(); piSilence()
    if(slide>0){
      setSlide(s=>Math.max(s-1,0))
      scrollPageToTop()
    }else{
      setView("landing")
    }
  }

  return <div>
    <div style={{display:"flex",alignItems:"center",gap:"1rem",maxWidth:720,margin:"0 auto",marginBottom:"1rem"}}>
      <motion.button whileHover={{scale:1.03,x:-2,boxShadow:`0 4px 14px ${pal.warm}38`}} whileTap={{scale:0.97}}
        onClick={goPrevOrExit}
        style={{background:`${pal.warm}14`,border:`1.5px solid ${pal.warm}50`,borderRadius:12,
          padding:"0.5rem 1rem",color:pal.ink,fontSize:"0.93rem",fontWeight:600,
          fontFamily:"'DM Mono',monospace",letterSpacing:"0.1em",
          textTransform:"uppercase",cursor:"pointer",minHeight:40,
          display:"flex",alignItems:"center",gap:"0.4rem",
          boxShadow:`0 2px 8px ${pal.warm}14`,transition:"box-shadow 0.2s"}}>
        ← Previous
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
    {/* See the `visited` note near this component’s useState calls. Every
        slide ever reached stays mounted here permanently, with display:none
        when it is not the current one, instead of being swapped for a fresh
        instance on every navigation, so Previous returns to exactly how that
        slide was left. Framer Motion still plays each slide’s enter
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
              className="kaus-slidepad" style={{background:pal.card,borderRight: `1px solid ${pal.bdr}`, borderBottom: `1px solid ${pal.bdr}`, borderLeft: `1px solid ${pal.bdr}`,
                borderTop:`3px solid ${s.accent}`,borderRadius:16,
                padding:"2.2rem clamp(1.15rem, 4.8vw, 2.4rem)",
                boxShadow:darkMode?"0 8px 48px rgba(0,0,0,0.5)":"0 8px 48px rgba(0,0,0,0.08)"}}>
              <SlideScope id={"m4s"+i}>{s.content({next:goNext,onGoToPractice:goToPractice,onComplete,dark:darkMode})}</SlideScope>
              <SlideAside n={4} i={i} dark={darkMode} />
            </motion.div>
          </div>
        )
      })}
    </div>
  </div>
}
