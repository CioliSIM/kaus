import {L as tr, markItalian } from "../lang"
import React, { useState, useEffect, useRef, createContext, useContext } from "react"
import { scrollPageToTop } from "../pageTop"
import Frac from "../Frac"
import { motion } from "framer-motion"
// piPresence/piSilence are the AMBIENT channel. coachSay is the reactive
// one: a line fired at the moment the reader does something, which is the
// only channel that can react to a choice. This module used to import the
// ambient pair alone, so Pi narrated and never answered.
import { piPresence, piSilence } from "../CoachOverlay"
import { noteRep } from "../trainingLog"
import { stopSpeaking, SpeakThis } from "../Coach"
import Coach from "../Coach"
import { CoachGuide, useCoachCompanion, CoachTakeover } from "../CoachCompanion"
import { askText, splitAsk, Given } from "../AskBlock"
import { litText, figHalo, whiteOn, axisLabel } from "../textSafe"
import { sliderKeys, sliderAria, say } from "../sliderA11y"
import { Seam, useFigK, figPx, neg } from "../slideKit"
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

// Custom drag-based control for a single continuous value, in place of a
// native <input type="range">. Dragging the knob along the track IS the value
// being taught, as in x approaching a, so this is used wherever a slide has
// the reader move a variable toward a target.
function NumberDrag({dark, value, onChange, min, max, step=0.01, color, leftLabel, rightLabel, inverted=false, disabled=false, ariaLabel, valueText}) {
  const trackRef = useRef(null)
  const [dragging, setDragging] = useState(false)
  // The knob is 32px wide and centred on its position, so at either end half
  // of it hangs outside the track and lands on the end label: at the start
  // the lower bound was simply hidden under it. Both the knob and the reading
  // of a pointer run over an inset range instead, one knob radius in from
  // each end, so the knob always sits inside its own track and the two still
  // agree about where a given x is.
  const KNOB = 32, R = KNOB/2
  function valAt(clientX) {
    const rect = trackRef.current.getBoundingClientRect()
    const span = Math.max(1, rect.width - KNOB)
    const t = Math.min(1, Math.max(0, (clientX-rect.left-R)/span))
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
      {leftLabel!=null && <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",color:TXT(inverted?"rgba(255,255,255,0.9)":color, dark),whiteSpace:"nowrap",fontWeight:700}}>{leftLabel}</span>}
      <div ref={trackRef}
      {...sliderKeys({value, min, max, step: step, onChange: onChange, disabled: disabled})}
      {...sliderAria({value, min, max, label: ariaLabel, valueText, disabled: disabled})}
        onPointerDown={down} onPointerMove={move} onPointerUp={up}
        style={{position:"relative",flex:1,height:42,borderRadius:12,touchAction:"none",
          cursor:disabled?"default":"pointer",background:trackBg,border:`1.5px solid ${trackBdr}`}}>
        <div style={{position:"absolute",left:0,top:0,bottom:0,
          width:`calc(${pct}% + ${(R - pct*KNOB/100).toFixed(2)}px)`,
          borderRadius:"14px 0 0 14px",background:fillBg}}/>
        <motion.div animate={{left:`calc(${pct}% + ${(R - pct*KNOB/100).toFixed(2)}px)`}}
          transition={dragging?{duration:0}:{type:"spring",stiffness:420}}
          style={{position:"absolute",top:"50%",width:KNOB,height:KNOB,borderRadius:"50%",boxSizing:"border-box",background:knobBg,
            border:knobBdr,boxShadow:"0 3px 10px rgba(0,0,0,0.32)",transform:"translate(-50%,-50%)",pointerEvents:"none"}}/>
      </div>
      {rightLabel!=null && <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",color:TXT(inverted?"rgba(255,255,255,0.9)":color, dark),whiteSpace:"nowrap",fontWeight:700}}>{rightLabel}</span>}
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
// The context is shared with every other sound in the app. See audio.js:
// each file solving the cap on its own is what put the application past it.
function audioCtx() { return sharedAudioCtx() }
function playSound(t){try{const c=audioCtx();if(!c)return;const o=c.createOscillator(),g=c.createGain();o.connect(g);g.connect(c.destination);if(t==="discover"){o.frequency.value=523;g.gain.setValueAtTime(0.18,c.currentTime);g.gain.exponentialRampToValueAtTime(0.001,c.currentTime+0.4)}else{o.frequency.value=200;g.gain.setValueAtTime(0.12,c.currentTime);g.gain.exponentialRampToValueAtTime(0.001,c.currentTime+0.25)};o.start();o.stop(c.currentTime+0.5);o.onended=()=>{try{o.disconnect();g.disconnect()}catch{}}}catch(e){}}

// Anti-repeat picker for coach reaction lines. The caller passes a ref,
// useRef(-1), local to its own call site, so the same sentence never lands
// twice in a row at that spot. The other modules carry the same picker.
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

// Coach Pi’s reaction lines for every discrete question in this module: warm
// and varied on a correct pick, encouraging and never scolding on a wrong
// one. A coach line is one short sentence. It carries no explanation of why
// the compliment is deserved, because that is already on screen in the
// reasoning panel right below.
// One pool serves every MCQ in the module, so every line here has to be
// true of every one of them. Lines about which side you are approaching
// from, about evaluating AT the point, or about factoring are false on the
// slides that ask about x → ∞, about which of four moves to use, about
// which axis ε lives on, and about a limit nothing factors.
const CORRECT_LINES = [
  "Approaching and never arriving. Four words, and the subject is in them.",
  "That is the zoom-in instinct, and it is the one that pays.",
  "You are trusting the limit over the raw formula now, which is the harder habit and the right one.",
  "Read, not guessed, and on this subject that is the difference.",
  "That is exactly the close call limits were invented to settle.",
  "You just did in your head what ε and δ do formally on paper.",
  "Yes. What the function does AT the point and what it heads TOWARDS are different questions, and you answered the one asked.",
  "Correct. You asked where the values are heading, which is all a limit ever reports.",
  "Right. You looked at the behaviour rather than at the value, which is the move.",
  "That one. Limits are how calculus gets away with dividing by something that is almost zero.",
  "Yes, and the answer did not depend on reaching anything, which is the part that takes getting used to.",
  "Got it. Two hundred years of argument about whether that was legal, and it is.",
]
// The same, in Italian.
const CORRECT_LINES_IT = [
  markItalian("Avvicinarsi e non arrivare mai. Quattro parole, e la materia sta tutta lì."),
  markItalian("È l'istinto di ingrandire, ed è quello che ripaga."),
  markItalian("Adesso ti fidi del limite più che della formula nuda, che è l'abitudine più difficile e quella giusta."),
  markItalian("Letto, non indovinato, e in questa materia è tutta la differenza."),
  markItalian("È esattamente il caso dubbio che i limiti sono stati inventati per risolvere."),
  markItalian("Hai appena fatto a mente quello che ε e δ fanno formalmente sulla carta."),
  markItalian("Sì. Che cosa fa la funzione NEL punto e verso che cosa si DIRIGE sono domande diverse, e hai risposto a quella che ti è stata fatta."),
  markItalian("Corretto. Ti sei chiesto dove sono diretti i valori, che è tutto quello che un limite riporta."),
  markItalian("Giusto. Hai guardato il comportamento invece del valore, che è la mossa."),
  markItalian("Quella. I limiti sono il modo in cui l'analisi se la cava dividendo per qualcosa che è quasi zero."),
  markItalian("Sì, e la risposta non dipendeva dall'arrivare da qualche parte, che è la parte a cui bisogna abituarsi."),
  markItalian("Esatto. Duecento anni di discussioni su se fosse lecito, e lo è."),
]
// A SHARED LINE MAY ASK, NEVER DIAGNOSE. This pool is drawn from at random on
// every wrong pick in the module, so no line in it can know which question it
// landed on. Lines that asserted what the reader had just done were therefore
// bluffing on most of the questions they reached, and a line that asserted how
// many options the card held was false wherever a question has fewer. A line
// may ask, or name something worth checking; the sentence that says what
// actually went wrong is the per-question note, written for its own question,
// and it is the only thing allowed to diagnose.
const WRONG_LINES = [
  "Not that one. Go back to what is written and read it again. This chapter punishes speed more than any other.",
  "Close. Something already on this slide rules that one out.",
  "No. Say in words what the object in front of you actually is, then pick again.",
  "Not it. Ask what the function approaches, not what it reaches. Those are not the same question.",
  "No. Try it from the left and from the right separately. They do not always agree, and when they disagree, that is the answer.",
  "Not it. Substituting straight in is the first thing to try and the first thing to go wrong here.",
  "No. Does the function being undefined there actually stop the values from heading somewhere.",
  "Close. Factor it first, and whatever cancels was never the problem.",
  "Not that. A limit can exist exactly where the value does not, and this question is about one of the two.",
  "No. Ask what happens as the input gets close, not what happens when it lands. Nothing ever lands in this chapter.",
]
// The same, in Italian.
const WRONG_LINES_IT = [
  markItalian("Non quella. Torna a quello che c'è scritto e rileggilo. Questo capitolo punisce la fretta più di qualunque altro."),
  markItalian("Ci sei quasi. Qualcosa che c'è già in questa slide esclude quella."),
  markItalian("No. Di' a parole che cos'è davvero l'oggetto davanti a te, poi scegli di nuovo."),
  markItalian("Non è questa. Chiediti a che cosa si avvicina la funzione, non che cosa raggiunge. Non sono la stessa domanda."),
  markItalian("No. Provala da sinistra e da destra separatamente. Non sempre vanno d'accordo, e quando non vanno d'accordo, quella è la risposta."),
  markItalian("Non è questa. Sostituire direttamente è la prima cosa da provare e la prima che qui va storta."),
  markItalian("No. Il fatto che la funzione lì non sia definita impedisce davvero ai valori di dirigersi da qualche parte?"),
  markItalian("Ci sei quasi. Prima scomponi, e qualunque cosa si semplifichi non è mai stata il problema."),
  markItalian("Non quella. Un limite può esistere esattamente dove il valore non esiste, e questa domanda riguarda una delle due cose."),
  markItalian("No. Chiediti che cosa succede quando l'ingresso si avvicina, non quando arriva. In questo capitolo niente arriva mai."),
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
  return <div className="kaus-eyebrow" style={{display:"flex",alignItems:"center",justifyContent:center?"center":"flex-start",
    gap:"0.55rem",marginBottom:"1.3rem"}}>
    <div style={{width:20,height:3,borderRadius:2,background:col,flexShrink:0}}/>
    <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
      color:TXT(col, dark),textTransform:"uppercase",letterSpacing:"0.14em"}}>{children}</div>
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
// `CHALLENGE_FLAVOURS` lived here: the icon and headline each question
// wore above itself. The banner that read them is gone.

// `ChallengeBanner` lived here. It drew the filled banner with its icon, flavour headline and topic pill above every question in
// this chapter. A question is the ask and the answers now, the way
// Combinatorics has it.

// `CoachBridge` lived here. It drew the "before you answer" bubble above every question in
// this chapter. A question is the ask and the answers now, the way
// Combinatorics has it.

// Nothing here renders a read of the question whose content is that the
// options are options: a line like that earns none of the reader’s attention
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
const MCQ_EXPLAIN_CSS=`.mcq-explain strong { font-family:'DM Mono',monospace; font-weight:800; color:color-mix(in srgb, currentColor 26%, var(--emph, #2d5a4e)); }`
function ExplainPanel({children,dark,col,takeaway}){
  const pal=P(dark)
  return<div className="mcq-explain">
    <style>{MCQ_EXPLAIN_CSS}</style>
    {takeaway&&(
      <motion.div initial={{opacity:0,y:10}} animate={{opacity:1,y:0}}
        transition={{delay:0.3,duration:0.4,ease:"easeOut"}}
        style={{marginBottom:"1.1rem",borderRadius:16,overflow:"hidden",
          border:`2px solid ${pal.sand}`,
          background:dark?`${pal.sand}1e`:`${pal.sand}10`,
          boxShadow:dark?`0 10px 30px ${pal.sand}26`:`0 8px 24px ${pal.sand}1f`}}>
        {/* THE SAME BLOCK AS THE OTHER TWENTY ONE CHAPTERS. It was a quiet
            card under a small "The point" label, which read as a footnote to
            the slide rather than its conclusion. The band fill is the hue's
            F-surface, the only version of it that carries white type at
            4.5:1. */}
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
    <div style={{display:"flex",alignItems:"center",gap:"0.4rem",marginBottom:"0.55rem"}}>
      {tr(<><span style={{fontSize:"1.12rem"}}>📐</span>
      <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
        letterSpacing:"0.12em",textTransform:"uppercase",color:TXT(col, dark)||pal.sageT}}>How it follows</span></>, <><span style={{fontSize:"1.12rem"}}>📐</span><span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
        letterSpacing:"0.12em",textTransform:"uppercase",color:TXT(col, dark)||pal.sageT}}>Come ne segue</span></>)}
    </div>
    <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.75}}>{children}</div>
  </div>
}

// Two shapes that turn out to be one: a slide’s load-bearing idea with a line
// on WHEN you reach for it, and a playground that states what it lets you
// change, what to watch and what it proves. One component backs both.
function KeyIdea({dark,col,kicker,children,reach,reachLabel=tr("When you reach for it", "Quando ti serve")}){
  const pal=P(dark)
  const c=col||pal.sand
  return <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}
    transition={{type:"spring",stiffness:230,damping:24}}
    className="kaus-cardx" style={{borderRadius:16,padding:"1.1rem 1.2rem",marginBottom:"0.9rem",
      border:`2px solid ${c}`,background:dark?`${c}14`:`${c}0a`}}>
    {kicker&&<div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
      letterSpacing:"0.12em",textTransform:"uppercase",color:TXT(c, dark),marginBottom:"0.5rem"}}>{kicker}</div>}
    <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:700,
      color:pal.ink,lineHeight:1.45}}>{children}</div>
    {/* The label beside the note costs 118px of a 400px screen and the note
        is left wrapping two or three words a line against a tall empty
        column. Below 620px the label becomes a kicker above its own text,
        which is the reading order anyway. A media query cannot live in an
        inline style, so the row carries a class. */}
    {reach&&<><style>{`
      .ki-reach { display:flex; gap:0.7rem; align-items:flex-start; }
      .ki-reach > :first-child { flex-shrink:0; max-width:118px; padding-top:0.22rem; }
      .ki-reach > :last-child { min-width:0; }
      @media (max-width:620px) {
        .ki-reach { display:block; }
        .ki-reach > :first-child { max-width:none; padding-top:0; display:block; margin-bottom:0.3rem; }
      }
    `}</style>
    <div className="ki-reach" style={{marginTop:"0.85rem",paddingTop:"0.7rem",borderTop:`1.5px dashed ${c}55`}}>
      <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
        letterSpacing:"0.06em",textTransform:"uppercase",color:TXT(c, dark),
        lineHeight:1.3}}>{reachLabel}</span>
      {/* A `reach` note may arrive as several beats. Two of these ran to
          fourteen rendered lines on a phone, which is a paragraph standing
          where a one-line instruction was promised, so each sentence that is
          doing its own job gets its own line. */}
      <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
        lineHeight:1.65,display:"block"}}>
        {(Array.isArray(reach)?reach:[reach]).map((r,i)=>(
          <span key={i} className="kaus-prose"
            style={{display:"block",marginTop:i?"0.45rem":0}}>{r}</span>
        ))}
      </span>
    </div></>}
  </motion.div>
}

// The same contract in its compact form: three chips under a playground
// saying what you change, what to watch, and what it proves. The third is
// what stops a control being a toy, so it wears the accent colour and the
// heavier weight.

// Per-slide narration that never blocks: Pi has one short line about the
// slide’s topic and never speaks on mount. It waits silently for the reader’s
// first interaction on the slide, a pointerdown or scroll caught by a
// one-shot window listener, then speaks once and gets out of the way. It
// never gates the content below it. The other modules carry the same
// component.

// ── ZENO'S ARROW: THE SAME PROBLEM, ALL THE WAY DOWN ────────────────────
//
// An earlier version drew one track with the halfway marks crowding toward
// the target. It showed THAT the marks never run out; it did not show WHY,
// and why is the whole of Zeno.
//
// The reason is that the thing left over is never a smaller kind of
// problem. It is the same problem again. Cross half the flight and what
// remains is a flight, with its own halfway point, and halving that leaves
// a flight again. So the picture breaks the track at the halfway mark and
// redraws the remainder underneath at full width, over and over. Every row
// is a copy of the one above it, and the eye runs out of page long before
// the mathematics runs out of rows.
//
// The arrow keeps one constant real speed through all of it, which is why
// the rows flash past faster and faster: each row is half the distance of
// the one above, so it takes half the time. Infinitely many rows, and the
// clock that counts them adds up to something finite. That is the answer
// Zeno was owed, drawn rather than asserted.
// Labels were set in viewBox units against a 680-unit width, which on a
// 430px phone renders at about 0.57 scale: a 14-unit label arrived as 8px,
// below anything readable. The sizes below are chosen so the smallest one
// lands at 11px at phone width.
function ZenoCascade({ dark, pal }) {
  // At 320 this 680-unit frame lands on a 223px card, a scale of 0.33, and
  // type set at 33 units arrived at 10.8px. figPx asks for a size on screen,
  // so the 390 reading is untouched and only the narrow phone grows the type.
  const figRef = useRef(null), figK = useFigK(figRef)
  const ROWS = 6
  const [t, setT] = useState(0)
  useEffect(() => {
    const still = typeof window !== "undefined" && window.matchMedia &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    if (still) { setT(1); return }
    let raf = 0, start = null
    const FLY = 7000, HOLD = 2200
    const step = now => {
      if (start === null) start = now
      const e = now - start
      if (e < FLY) setT(e / FLY)
      else if (e < FLY + HOLD) setT(1)
      else { start = now; setT(0) }
      raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [])

  const W = 680
  // THE BOX HAS TO HOLD THE WORDS. Once the type stopped shrinking on a
  // 320px phone, "still to go" grew to 243 units inside a 248-unit box and
  // sat on the dashed border at both ends. The gutter only needs 118 for its
  // longest label, so it gives 26 units back and the frame gives 24 more:
  // each half-box is 273 units now and the words stand clear of the dashes.
  const X0 = 124, X1 = W - 10
  // The two header readings stay where they were, off the old right edge,
  // so widening the boxes does not push them against the frame.
  const HX = W - 34
  // TOP is where the first row sits, and the two header readings are
  // written above it. At the readable type size their glyph bands met the
  // first row's, so the header moved up and the stack moved down.
  // ROW_H WAS 46 AND THE ×2 HAD NOWHERE TO STAND.
  // The boxes are 22 units tall, so a pitch of 46 leaves a 24-unit gap
  // between one row and the next, and type set at 33 units needs 31 of
  // them: the ×2 was printed across the tail of "still to go" in the row
  // above it. At 62 the gap is 40 and the label sits in clear air.
  const ROW_H = 62, TOP = 56
  const H = TOP + ROWS * ROW_H + 108
  const rowY = i => TOP + i * ROW_H + 15
  const mid = (X0 + X1) / 2

  // Row i is the magnified view of everything still unflown after i
  // halvings: the real interval [1 − 2⁻ⁱ, 1], drawn at full width whatever
  // its real length. The arrow crosses the left half of it and the right
  // half becomes the row below.
  const rowStart = i => 1 - Math.pow(0.5, i)
  const rowEnd   = i => 1 - Math.pow(0.5, i + 1)
  const active = Math.min(ROWS - 1, Math.max(0, Math.floor(-Math.log2(Math.max(1e-9, 1 - t)))))
  const reached = i => t >= rowStart(i)
  // Plain fractions. The precomposed glyphs for a sixteenth and a
  // thirty-second are not in the face and came out as "1-16".
  const FRACS = ["1", "1/2", "1/4", "1/8", "1/16", "1/32"]

  // Where the arrow sits inside the row it is currently flying.
  const localX = i => {
    const lo = rowStart(i), span = Math.pow(0.5, i)
    const f = Math.max(0, Math.min(0.5, (t - lo) / span))
    return X0 + f * (X1 - X0)
  }

  return (
    <svg ref={figRef} role="img" viewBox={`0 0 ${W} ${H}`} style={{ width:"100%", height:"auto", display:"block" }}
      aria-label={tr("The arrow’s flight, drawn as a stack of rows. Each row is the part of the journey still to go, magnified to full width, and it always has its own halfway point, so the stack never ends.", "Il volo della freccia, disegnato come una pila di righe. Ogni riga è la parte di viaggio che resta, ingrandita a tutta larghezza, e ha sempre il suo punto di metà, quindi la pila non finisce mai.")}>
      {Array.from({ length: ROWS }, (_, i) => {
        const y = rowY(i)
        const on = reached(i)
        const here = on && t < rowEnd(i) + 1e-9 && active === i
        const done = t >= rowEnd(i)
        const dim = on ? 1 : 0.28
        return (
          <g key={i} opacity={dim}>
            {/* WHAT THIS ROW IS. Right-aligned at X0 − 16 these ran off the
                left of the viewBox and lost their first letters: "whole
                flight" rendered as "ole flight". Shortening the strings was
                tried and was not enough, because the gutter is 134 units and
                the longest label needs more. They are left-aligned in the
                gutter now, so the frame cannot clip them whatever they say. */}
            {/* THE WHOLE FIGURE WAS DRAWN TOO SMALL TO READ. The box is 680
                units wide and lands on a card about 306px across, so every
                size in here was multiplied by 0.45: type set at 19 arrived at
                8.6px. The sizes below are the ones that clear the 11.5px
                floor at that scale, and the gutter label loses the words it
                does not need to carry, because "left: 1/16" at the new size
                does not fit the 134-unit gutter and "1/16" does. */}
            <text x={8} y={y + 5} textAnchor="start" fontFamily="'DM Mono',monospace"
              fontSize={figPx(11.8, figK, 33)} fill={pal.ink2}>
              {i === 0 ? tr("whole", "intero") : FRACS[i]}
            </text>

            {/* the half the arrow crosses in this row */}
            <rect x={X0} y={y - 11} width={mid - X0} height={22} rx={6}
              fill={pal.warm} opacity={done ? 0.3 : 0.12}
              stroke={pal.warm} strokeWidth={done ? 2 : 1}/>
            {/* the half that is about to become the row below */}
            <rect x={mid} y={y - 11} width={X1 - mid} height={22} rx={6}
              fill="none" stroke={pal.sand} strokeWidth={2} strokeDasharray="5,4"/>
            <text x={(mid + X1) / 2} y={y + 5} textAnchor="middle" fontFamily="'DM Mono',monospace"
              fontSize={figPx(11.8, figK, 33)} fontWeight="bold" fill={TXT(pal.sandT, dark)}>{tr(<>
              still to go
            </>, <>ancora da fare</>)}</text>

            {/* the magnifying drop: this row’s leftover, blown up to the
                full width of the next one. The ×2 is the honest label. */}
            {i < ROWS - 1 && (
              <g opacity={reached(i + 1) ? 1 : 0.45}>
                <path d={`M ${mid + 4} ${y + 13} L ${X0 + 8} ${y + ROW_H - 13}`}
                  stroke={pal.sand} strokeWidth={1.6} strokeDasharray="4,4" fill="none"/>
                <path d={`M ${X1 - 4} ${y + 13} L ${X1 - 4} ${y + ROW_H - 13}`}
                  stroke={pal.sand} strokeWidth={1.6} strokeDasharray="4,4" fill="none"/>
                {/* CENTRED IN THE CLEAR BAND BETWEEN THE TWO BOXES. The
                    boxes are 22 tall on a pitch of 62, so the band they
                    leave clear runs y + 11 to y + 51, and a baseline at
                    y + ROW_H − 22 drops the glyph band into the middle of
                    it, under "still to go" rather than across it. */}
                <text x={X1 - 26} y={y + ROW_H - 22} textAnchor="end"
                  fontFamily="'DM Mono',monospace" fontSize={figPx(11.8, figK, 33)} fontWeight="bold"
                  fill={TXT(pal.sandT, dark)}>×2</text>
              </g>
            )}

            {/* the arrow, drawn only in the row it is actually in */}
            {here && (
              <g transform={`translate(${localX(i)}, ${y})`}>
                <line x1={-26} y1={0} x2={-4} y2={0} stroke={pal.warm} strokeWidth={3.5} strokeLinecap="round"/>
                <path d="M -4 -7 L 9 0 L -4 7 Z" fill={pal.warm}/>
              </g>
            )}
            {/* the halfway mark of THIS row, which is the whole point: a
                leftover is never too small to have one */}
            <line x1={mid} y1={y - 15} x2={mid} y2={y + 15}
              stroke={done ? pal.sand : (dark ? "#5f574c" : "#b5aca1")} strokeWidth={2.5}/>
          </g>
        )
      })}

      {/* and it does not stop here, it stops because the page does */}
      <text x={(X0 + X1) / 2} y={TOP + ROWS * ROW_H + 8} textAnchor="middle"
        fontFamily="'DM Mono',monospace" fontSize={figPx(10, figK, 28)} fontWeight="bold"
        fill={pal.ink2} opacity={t > 0.96 ? 1 : 0.4}>⋮</text>
      {/* centred on the BOX, not on the rows: at the readable size this
          line is 577 units wide and centring it on the rows pushed its last
          letter past the right edge of the frame. */}
      {/* Two lines, because at a size that is readable on the narrowest
          phone the single line is wider than the frame. */}
      <text x={W / 2} y={TOP + ROWS * ROW_H + 46} textAnchor="middle"
        fontFamily="'DM Mono',monospace" fontSize={figPx(11.8, figK, 33)} fill={pal.ink2}>{tr(<>
        the rows run out,
      </>, <>le righe finiscono,</>)}</text>
      <text x={W / 2} y={TOP + ROWS * ROW_H + 88} textAnchor="middle"
        fontFamily="'DM Mono',monospace" fontSize={figPx(11.8, figK, 33)} fill={pal.ink2}>{tr(<>
        the halving does not
      </>, <>il dimezzare no</>)}</text>

      {/* the counter that runs away while the arrow keeps one speed. Left
          aligned for the same reason the row labels are: right-aligned at
          X0 − 16 this one rendered as "d: constant". */}
      <text x={8} y={TOP - 26} textAnchor="start" fontFamily="'DM Mono',monospace"
        fontSize={figPx(11.8, figK, 33)} fill={pal.ink2}>{tr(<>speed: constant</>, <>velocità: costante</>)}</text>
      <text x={HX} y={TOP - 26} textAnchor="end" fontFamily="'DM Mono',monospace"
        fontSize={figPx(11.8, figK, 33)} fontWeight="bold" fill={TXT(pal.sandT, dark)}>
        {t >= 1 ? "halvings: ∞" : `halvings: ${active}`}
      </text>
    </svg>
  )
}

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
  // other’s line, and the box on screen appears, dies mid sentence, and comes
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

// A slide does not close with a box restating the explanation. By the time a
// reader reaches the foot of a slide they have had Pi’s reaction, THE POINT
// at heading size, the working underneath it and often an aside, so a fourth
// restating, and a fifth in symbols on the badge, is texture rather than
// content. The slot carries the hand-off instead: what the next slide picks
// up, and why this one deliberately leaves it unfinished. One component here
// rather than eight hand-built boxes, so the shape is the same everywhere and
// the words are not.
// `where it went`, the block Systems, Inequalities, Complex and Function
// put under a wrong pick.
function WrongNote({ dark, children }) {
  const pal = P(dark)
  if (!children) return null
  return (
    <motion.div initial={{opacity:0,y:4}} animate={{opacity:1,y:0}}
      style={{position:"relative", borderRadius:12, overflow:"hidden",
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

// THE "NEXT UP" BLOCK IS GONE FROM EVERY SLIDE IN THIS CHAPTER.
// Each one previewed the slide after it: what tool was coming, what would
// go wrong next, what was still waiting. Simone, on the same blocks in
// Function: a slide is not a trailer for the next slide, and a reader who
// has just finished a piece of work should be left holding that piece of
// work, not told what they have not seen yet. The component went with the
// last usage; the "Continue" button says where the reader is going, which
// is all the hand-off anybody needed.

function LevelBadge({dark,label}){const pal=P(dark);return<div style={{background:dark?"rgba(45,90,78,0.15)":"rgba(45,90,78,0.11)",border:`1.5px solid ${pal.sage}`,borderRadius:12,padding:"0.6rem 1rem",marginBottom:"0.8rem",fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",color:pal.sageT,fontWeight:700,textAlign:"center"}}>{label}</div>}

function Next({dark,onClick,label}){const pal=P(dark);return<motion.button data-kaus-next="" data-hold="" whileHover={{y:-2}} whileTap={{scale:0.97}} onClick={() => { onClick && onClick(); scrollPageToTop() }} style={{width:"100%",padding:"0.9rem",background:pal.sageF,border:"none",borderRadius:12,color:"#fff",fontSize:"1.12rem",fontWeight:700,cursor:"pointer",boxShadow:`0 6px 20px ${pal.sage}44`}}>{label || "Continue →"}</motion.button>}

// ── THE CARTESIAN FRAME ───────────────────────────────
// A curve on two grey threads is a PICTURE of a curve; the same curve on a
// numbered frame is a curve you can READ.
//
// Every module owns its own copy of this frame, and nothing here is adapted:
//   - the axis lines are recessive ink, never an accent colour
//   - the numbers wear a text token, not the curve’s colour, so the eye still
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
  // there is none: the y labels are right-aligned, so an origin 10px from the
  // left clips their leading digit, and an x axis close to the floor pushes
  // its labels out of the viewBox. Rather than dropping the numbers, which
  // are the half that was missing in the first place, or faking the origin,
  // which would print lies, they move to the roomy side of the axis.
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

// An instruction is overhead, so it gets the smallest shape that still works:
// two or three words on a pill, with a looping motion cue carrying the
// direction, instead of a sentence explaining which control to touch.
function ActionPill({dark,col,icon="↔",children,center=true,axis="x"}){
  const pal=P(dark)
  const c=col||pal.sand
  const anim = axis==="y" ? {y:[0,4,0]} : axis==="in" ? {scale:[1,0.78,1]} : {x:[0,5,0]}
  return <div style={{display:"flex",justifyContent:center?"center":"flex-start",marginBottom:"0.75rem"}}>
    <div style={{display:"inline-flex",alignItems:"center",gap:"0.5rem",
      fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
      letterSpacing:"0.08em",textTransform:"uppercase",color:TXT(c, dark),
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
  return <div style={{borderRadius:12,padding:"0.6rem 0.7rem",textAlign:"center",minWidth:0,
    overflowWrap:"anywhere",border:`2px solid ${col}`,background:dark?`${col}14`:`${col}0a`}}>
    {/* THE LABEL AND THE NUMERAL BOTH HAVE TO SURVIVE A THREE-CARD ROW.
        Three of these side by side on a 390px phone leave 104px of card, and
        26px of that is padding and border. Measured there, the 1.12rem label
        "|f(x) - 3|" needed 107px and broke after the minus, and the 1.9rem
        numeral "0.0400" broke INSIDE the number, which overflowWrap below
        permits: a four-decimal readout split across two lines is unreadable
        as a quantity, which is the one job it has. Both now scale with the
        viewport down to a floor and keep the size they always had on a wide
        screen. The numeral additionally refuses to break at all, since it has
        no word boundary worth breaking at. The label keeps its wrap, because
        "epsilon you demand" is two words and SHOULD go on two lines. */}
    <div style={{fontFamily:"'DM Mono',monospace",fontSize:"clamp(0.95rem, 3.4vw, 1.12rem)",
      color:pal.ink2}}>{label}</div>
    <motion.div key={String(value)} initial={{scale:1.3}} animate={{scale:1}}
      transition={{type:"spring",stiffness:420,damping:17}}
      style={{fontFamily:"'DM Mono',monospace",fontSize:"clamp(1.2rem, 5.4vw, 1.9rem)",fontWeight:800,
        whiteSpace:"nowrap",color:TXT(col, dark),lineHeight:1.15}}>{value}</motion.div>
    {sub&&<div style={{fontSize:"1.12rem",color:pal.ink2,lineHeight:1.4}}>{sub}</div>}
  </div>
}

// The closed hint button carries a slow looping pulse-ring, the cue that
// reads as "there is something here", plus a periodic wiggle on the bulb, and
// the reveal gets a gradient header, a spring-in bulb pop and a soft shadow,
// so asking for the hint reads as a small reward rather than a plain expand.

// Four hues that identify the four option slots in a challenge, so A, B, C
// and D are told apart by colour and not only by a letter. They are
// deliberately NOT the palette’s sage or the wrong-answer red: those two mean
// "correct" and "incorrect" everywhere in this app, and an option must not
// look like it is already telling you the answer before you have picked it.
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

// No numbered boxes: the numeral carries nothing the order of the lines does
// not already carry, and numbering makes every argument look like an assembly
// manual. One accent rail with a dot per step instead, and the final line,
// where the answer lands, takes the weight.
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
    {caption&&<div style={{padding:"0.8rem 1rem",fontSize:"1.3rem",color:pal.ink2,lineHeight:1.6,
      background:dark?"rgba(0,0,0,0.18)":"rgba(255,255,255,0.55)"}}>{caption}</div>}
  </motion.div>
}

// THE ⚠️ COLUMN WENT, the same one that was squeezing Complex and Function.
// These notes sit four boxes deep, inside the explanation panel inside the
// question card inside a slide panel, so the glyph and its gap left the
// words wrapping in a 199px column on a 430px screen. Combinatorics and
// Systems put the accent bar in absolute position, where it costs the text
// nothing, and a warning triangle was never carrying meaning the label was
// not already carrying.
export function ExNote({dark,children,accent,label=tr("Watch out", "Attenzione")}){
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
// The keyed version, for a slide whose commit is not an MCQ: several
// questions on one slide stay apart, and `final` is for a call that cannot
// be taken again, which reports what happened rather than waiting for a
// correct answer that cannot come.
function useSlideTallies(){
  const ctx = useContext(SlideCtx)
  const st = useRef({})
  const slot = (k) => st.current[k] || (st.current[k] = { t:0, h:false, d:false })
  const hint = (k) => { slot(k).h = true }
  const mark = (k, ok, final) => {
    const e = slot(k)
    if (e.d) return
    e.t += 1
    if (ok || final){ e.d = true; record(ctx, { firstTry: ok && e.t === 1, usedHint: e.h, tries: e.t }) }
  }
  return { mark, hint }
}
// Reads its own slide’s tally and says one true thing about it. Every branch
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
function MCQInner({given, onHintOpen, q,options,correct,explanation,takeaway,hint,dark,onAnswer,topic=tr("Check the idea", "Controlla l'idea"),flavour,bridge,accent,coachTip,wrongNote,wrongNotes,correctMsgRef:sharedCorrectRef,wrongMsgRef:sharedWrongRef}){
  const pal=P(dark)
  const col=accent||pal.sand
  const[sel,setSel]=useState(null)
  const[shuffled]=useState(()=>{const idx=options.map((_,i)=>i);for(let i=idx.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[idx[i],idx[j]]=[idx[j],idx[i]]};return idx})
  const newCorrect=shuffled.indexOf(correct)
  const ok=sel===newCorrect
  // Pi’s reaction is computed once per pick and reused as both the visible
  // header text and the embedded Coach’s spoken message.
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
  // A prompt that carries its own set-up is split: the set-up becomes Pi’s
  // line and the question stays as the ask. A prompt that is one bare
  // question has no set-up of its own, and the hand-over written for it is
  // exactly what Pi should be saying at that moment, so the bridge takes
  // the bubble instead. `coachTip`, the rule that applies or the trap, now
  // rides in with the hint under the options.
  const _split = splitAsk(q, col)
  const _setupReal = !!_split.setup && askText(_split.setup).trim().length >= 30
  const setup = _setupReal ? _split.setup : (bridge || null)
  const ask = _setupReal ? _split.ask : q
  const spoken = [typeof setup === "string" ? setup : "", askText(q)]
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
  function choose(i){
    if(ok)return
    setSel(i)
    const right=i===newCorrect
    playSound(right?"discover":"wrong")
    setReaction(right?randomVariant(tr(CORRECT_LINES, CORRECT_LINES_IT),correctMsgRef):randomVariant(tr(WRONG_LINES, WRONG_LINES_IT),wrongMsgRef))
    onAnswer(right)
  }
  // The challenge is a self-contained arena: its own bordered, tinted panel
  // with a corner glow, the question in a card of its own at 1.55rem, and the
  // options in a responsive grid with one hue per letter, dealt in one at a
  // time.
  return<div className="kaus-challenge" style={{position:"relative",overflow:"hidden",borderRadius:20,
    border:`2px solid ${col}4d`,padding:"1.25rem clamp(0.8rem, 3.6vw, 1.35rem) 1.35rem",marginTop:"1.2rem",
    background:dark?`linear-gradient(150deg, ${col}16, rgba(0,0,0,0.18) 62%)`
      :`linear-gradient(150deg, ${col}0f, rgba(255,255,255,0.7) 62%)`,
    boxShadow:dark?`0 10px 34px ${col}22`:`0 10px 30px ${col}1a`}}>
    <div aria-hidden="true" style={{position:"absolute",top:-70,right:-60,width:200,height:200,
      borderRadius:"50%",background:col,opacity:dark?0.14:0.09,filter:"blur(60px)",pointerEvents:"none"}}/>
    {/* A QUESTION IS A QUESTION AND A SET OF ANSWERS. EVERYTHING ELSE WENT.
        What stood between the figure above and the options: a coach bubble
        captioned "before you answer", a filled banner with an icon and a
        flavour headline, a pill repeating the topic, an eyebrow reading
        "The question", a SECOND coach reading the question underneath it,
        a hint button above the options, and a rule saying "Pick one of 4".
        Seven pieces of furniture, and by the time the reader had scrolled
        past them the figure the question is ABOUT was off the top of the
        screen. Combinatorics carries the ask and the answers and nothing
        else, and this is that card: Pi small on the left reading the
        question, the hand-over as his bubble, and the hint under the
        options with `coachTip` riding in beside it. */}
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
    {/* `minmax(min(255px, 100%), 1fr)` has a hard 255px floor, so a grid with less
        than that to work with overflows its own track rather than shrinking.
        Inside the arena’s 1.35rem padding that happens on any phone narrower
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
          const hueT=OPT_HUES_T(dark)[i%4]
        const isSelected=sel===i
        const isCorrectPick=isSelected&&ok
        const isWrongPick=isSelected&&!ok
        const dimmed=ok&&!isSelected   // Dim only once the question is solved. Fading the alternatives after a wrong pick makes them look disabled exactly when the reader should be trying another one.
        let bg=dark?"rgba(255,255,255,0.03)":"#fff",brd=`${hue}55`,txt=pal.ink,fw=600,sh="none"
        if(isCorrectPick){bg=dark?"rgba(45,90,78,0.24)":"rgba(45,90,78,0.1)";brd="#2D5A4E";txt=pal.sage;fw=800;sh="0 6px 20px rgba(45,90,78,0.28)"}
        if(isWrongPick){bg=dark?"rgba(163,45,45,0.22)":"rgba(163,45,45,0.11)";brd="#A32D2D";txt="#A32D2D";sh="0 6px 20px rgba(163,45,45,0.22)"}
        return<motion.button key={i}
          initial={{opacity:0,y:14,scale:0.97}}
          animate={isWrongPick?{opacity:1,y:0,scale:1,x:[0,-7,7,-5,5,0]}:{opacity:dimmed?0.55:1,y:0,scale:1,x:0}}
          transition={isWrongPick?{x:{duration:0.42}}:{delay:0.06+i*0.07,type:"spring",stiffness:290,damping:22}}
          whileHover={!ok?{y:-3,scale:1.02,boxShadow:`0 10px 24px ${hue}3d`}:{}} whileTap={!ok?{scale:0.975}:{}}
          onClick={()=>choose(i)}
          style={{padding:"0.95rem clamp(0.62rem, 2.9vw, 1.05rem)",borderRadius:16,border:`2px solid ${brd}`,textAlign:"left",
            fontFamily:"'Fraunces',serif",fontSize:"1.3rem",lineHeight:1.4,cursor:ok?"default":"pointer",
            background:bg,color:TXT(txt, dark),fontWeight:fw,display:"flex",alignItems:"center",gap:"0.8rem",
            width:"100%",boxShadow:sh}}>
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",width:"clamp(30px, 8.4vw, 36px)",height:"clamp(30px, 8.4vw, 36px)",flexShrink:0,
            fontWeight:800,display:"flex",alignItems:"center",justifyContent:"center",borderRadius:12,
            background:isCorrectPick?"#2D5A4E":isWrongPick?"#A32D2D":`${hue}1f`,
            border:`1.5px solid ${isCorrectPick?"#2D5A4E":isWrongPick?"#A32D2D":`${hue}80`}`,
            color:TXT((isCorrectPick||isWrongPick)?"#fff":hueT, dark)}}>
            {isCorrectPick?"✓":isWrongPick?"✗":String.fromCharCode(65+i)}
          </span>
          <span style={{minWidth:0}}>{opt}</span>
        </motion.button>
      })}
    </div>
    {(hint||coachTip)&&<div style={{position:"relative",marginTop:"0.85rem"}}>
      <HintButton dark={dark} accent={col} onOpen={onHintOpen}
        hint={hint} tip={coachTip}/>
    </div>}
    {sel!==null&&<motion.div initial={{opacity:0,y:ok?-4:4}} animate={{opacity:1,y:0}}
      transition={{type:ok?"spring":"tween",stiffness:350,duration:0.35}}
      className="kaus-ansx kaus-cardx" style={{position:"relative",marginTop:"1rem",padding:"1.05rem 1.2rem",borderRadius:12,
        background:ok?(dark?"rgba(45,90,78,0.15)":"rgba(45,90,78,0.11)"):(dark?"rgba(163,45,45,0.15)":"rgba(163,45,45,0.11)"),
        border:`2px solid ${ok?"#2D5A4E":"#A32D2D"}`,
        boxShadow:ok?"0 6px 22px rgba(45,90,78,0.18)":"0 6px 22px rgba(163,45,45,0.15)"}}>
      <div style={{marginBottom:"0.7rem"}}>
        <Coach mood={ok?"correct":"wrong"} message={reaction||(ok?tr("Correct", "Corretto"):tr("Not quite", "Non proprio"))} size={36} showBubble={true} autoSpeak dark={dark}/>
      </div>
      {/* THE WORKING AND THE TAKEAWAY WAIT FOR A CORRECT PICK. They used
          to show on a wrong one as well, on the argument that the reader
          who got it wrong is the one who needs the point most. In practice
          it hands over the answer and the lesson on the first wrong click,
          and the question stops being a question: there is nothing left to
          go back and work out. A wrong pick gets the one sentence that
          says where THAT answer went, and the card stays open. Same shape
          as Systems, Inequalities and Combinatorics. */}
      {ok ? (
        <ExplainPanel dark={dark} col={pal.sage} takeaway={takeaway}>{explanation}</ExplainPanel>
      ) : (
        <>
          {/* `sel` is the position ON SCREEN after the deal, so it has to be
              mapped back through the order before it can index a
              source-ordered list. */}
          <WrongNote dark={dark}>
            {(wrongNotes && sel!==null && wrongNotes[shuffled[sel]]) || wrongNote}
          </WrongNote>
          <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75,marginTop:"0.6rem"}}>{tr(<>
            Card is still open. Go again.
          </>, <>La scheda è ancora aperta. Riprova.</>)}</div>
        </>
      )}
    </motion.div>}
  </div>
}

// ── Small helper used only by Lim_S0's zoom hero: draws the same line-with-a-
// hole near a target point, but cropped to a shrinking window around it, so
// each successive pane reads as "the same view, zoomed in further" rather
// than three unrelated pictures. ──────────────────────────────────────────
// The pane draws itself from `accent` and two literal backgrounds, so it
// takes no palette argument.
function ZoomPane({dark, halfWidth, size, accent, pulse, step=0}) {
  const W = 100, H = 100
  // A gentle straight run through the target, deliberately NOT the
  // (x²-4)/(x-2) example S1 explores in depth, so nothing here previews it.
  // THE THREE PANES USED TO BE THE SAME DRAWING.
  //
  // The old code plotted x over ±halfWidth·k and scaled by 34/halfWidth, so
  // halfWidth cancelled out of both coordinates and all three panes emitted
  // byte-identical point lists. Only the container shrank. Meanwhile the
  // captions claimed the curve straightens and the hole comes to fill the
  // window, neither of which the drawing did: it was already straight in
  // the first pane and the circle held the same tenth of the viewBox in all
  // three. A figure on the opening slide was asserting the whole idea of
  // the module and showing none of it.
  //
  // Now the pane really is a window onto one fixed curve. Writing the
  // position in the window as u = x/halfWidth, a curve y = m·x + c·x² maps
  // to m·u + c·halfWidth·u² in pixels: the straight part keeps the same
  // apparent slope at every zoom, exactly as a real zoom does, and the bend
  // carries a factor of halfWidth, so it flattens as the crop tightens.
  // That is the whole claim of the slide, drawn.
  const L = 50            // the target height, fixed as the zoom tightens
  const S = 34            // half the drawable width, in viewBox units
  const BEND = 0.075      // curvature of the real curve, in maths units
  // The hole grows as the crop tightens, because it is a fixed feature of
  // the curve seen through a narrower window.
  const r = Math.min(16, 5 * Math.pow(9 / halfWidth, 0.55))
  // Where each arm has to stop so it never runs underneath the hole.
  const inner = r / S + 0.07
  const seg = (fromU, toU) => {
    const pts = []
    for (let i = 0; i <= 14; i++) {
      const u = fromU + (toU - fromU) * (i / 14)
      const y = L - S * (0.6 * u + BEND * halfWidth * u * u)
      pts.push(`${(W / 2 + u * S).toFixed(1)},${y.toFixed(1)}`)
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
      {/* Three panes of one dive, and the three captions under them are
          about speedometers, smooth curves and arrows: not one of them says
          what is actually drawn. Each pane names its own crop and the one
          detail that survives every crop, the hollow circle, because the
          whole slide is the difference between approached and reached and
          that circle is where the difference lives. */}
      <svg role="img" aria-label={
          step===0
            ? tr("A round window on a curve that dips and then climbs away to the upper right, with a small hollow circle sitting on it at the centre: one point of the curve is missing. This is the widest view.", "Una finestra rotonda su una curva che scende e poi risale verso l'alto a destra, con un piccolo cerchietto vuoto sopra al centro: manca un punto della curva. È la vista più ampia.")
            : step===1
            ? tr("The same missing point, in a window cropped several times tighter. The bend has mostly gone and the curve now looks almost straight, while the hollow circle has grown as the crop closed in.", "Lo stesso punto mancante, in una finestra ritagliata parecchie volte più stretta. La curvatura è quasi sparita e la curva ora sembra quasi dritta, mentre il cerchietto vuoto è cresciuto man mano che il ritaglio si stringeva.")
            : tr("Tighter again. The curve is indistinguishable from a straight line and the hollow circle is large in the frame. The curve arrives at it from both sides and the circle is still empty: nothing has been reached.", "Ancora più stretta. La curva non si distingue più da una retta e il cerchietto vuoto è grande nell'inquadratura. La curva ci arriva da entrambe le parti e il cerchietto è ancora vuoto: non si è raggiunto niente.")}
        viewBox={`0 0 ${W} ${H}`} width="100%" height="100%" style={{ display: "block" }}>
        {/* faint crosshair on the target, present at every zoom level */}
        <line x1={W / 2} y1={0} x2={W / 2} y2={H} stroke={accent} strokeWidth={0.6} strokeDasharray="3,3" opacity={0.35} />
        <line x1={0} y1={L} x2={W} y2={L} stroke={accent} strokeWidth={0.6} strokeDasharray="3,3" opacity={0.35} />
        {/* the run approaching from the left and from the right, never
            touching the middle */}
        <polyline points={seg(-0.97, -inner)} fill="none" stroke={accent} strokeWidth={3.4} strokeLinecap="round" />
        <polyline points={seg(inner, 0.97)} fill="none" stroke={accent} strokeWidth={3.4} strokeLinecap="round" />
        {/* the open circle: approached is not the same as reached */}
        <motion.circle cx={W / 2} cy={L} r={r} fill={dark ? "#12100c" : "#fdfcf7"} stroke={accent} strokeWidth={2.6}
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
  // THE SLIDE IS CALLED "ZOOM IN, THEN ZOOM IN AGAIN", AND NOBODY COULD.
  // It drew three fixed panes of a dive somebody else had already taken,
  // and ended on a promise that every rule ahead gets derived by moving
  // something. Measured across the chapters, this was one of three that
  // opened with nothing on the slide to move. One window now, and the
  // reader takes the dive: the straight part keeps its slope, the bend
  // flattens, and the hole opens wider the tighter the crop, which is the
  // entire claim of the module happening under their own hand.
  // Logarithmic, because a linear zoom spends four fifths of its travel in
  // the first two percent of the interesting range.
  const [zoom, setZoom] = useState(0)          // 0 far out, 100 right in
  const HW_FAR = 12, HW_NEAR = 0.3
  const hw = HW_FAR * Math.pow(HW_NEAR / HW_FAR, zoom / 100)
  const stage = hw > 5 ? 0 : hw > 1.5 ? 1 : 2
  const STAGES = [
    { icon:"🚗", label:tr("A speedometer’s instant reading", "La lettura istantanea di un tachimetro"), half:9,
      caption:tr("From far out, “how fast right now” is not a question you can answer. All you can clock is speed over a stretch of road.", "Da lontano, “quanto vai veloce adesso” non è una domanda a cui si possa rispondere. Puoi cronometrare solo la velocità su un tratto di strada.") },
    { icon:"🔍", label:tr("Zooming into any smooth curve", "Ingrandire una curva liscia qualsiasi"), half:3,
      caption:tr("Zoom in and the wandering stops mattering. Every smooth curve starts looking straight, given a tight enough crop.", "Ingrandisci e il vagare smette di contare. Ogni curva liscia comincia a sembrare dritta, con un ritaglio abbastanza stretto.") },
    { icon:"🎯", label:tr("An arrow closing on a target", "Una freccia che si avvicina al bersaglio"), half:0.7,
      caption:tr("Close enough and the target fills the frame. Closer and arrived are still two different claims.", "Abbastanza vicino e il bersaglio riempie l'inquadratura. Più vicino e arrivato restano ancora due affermazioni diverse.") },
  ]
  return <>
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:tr("A limit asks where a function is heading, not where it lands.", "Un limite chiede dove è diretta una funzione, non dove arriva.") },
    ]}/>

    <motion.div initial={{opacity:0,y:-6}} animate={{opacity:1,y:0}}>
      <SlideEyebrow dark={dark} color={pal.sand} center>{tr(<>Zoom in, then zoom in again</>, <>Ingrandisci, poi ingrandisci ancora</>)}</SlideEyebrow>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.75rem,7.2vw,2.3rem)",fontWeight:800,letterSpacing:"-0.015em",
        color:pal.warmT,lineHeight:1.2,marginBottom:"1.1rem",textAlign:"center"}}>{tr(<>
        What does “approaching” even mean?
      </>, <>Che cosa vuol dire davvero “avvicinarsi”?</>)}</div>
    </motion.div>

    {/* The zoom itself: three panes of the SAME point, each a tighter crop
        than the last, connected by a receding line so the eye reads it as
        one continuous dive rather than three separate pictures. */}
    <div style={{display:"flex",flexDirection:"column",alignItems:"center",
      gap:"0.9rem",marginBottom:"0.9rem"}}>
      <ZoomPane dark={dark} halfWidth={hw} step={stage} size={196}
        accent={[pal.sand,pal.sage,pal.warm][stage]} pulse={stage===2}/>

      <div style={{display:"flex",alignItems:"center",gap:"0.9rem",
        width:"100%",maxWidth:340}}>
        <label htmlFor="lim-zoom" style={{fontFamily:"'DM Mono',monospace",fontSize:"max(12.4px, 0.78rem)",
          fontWeight:800,letterSpacing:"0.1em",textTransform:"uppercase",color:pal.ink2,
          whiteSpace:"nowrap"}}>{tr(<>
          zoom in
        </>, <>ingrandisci</>)}</label>
        <input id="lim-zoom" type="range" min={0} max={100} step={1} value={zoom}
          onChange={e=>setZoom(Number(e.target.value))}
          aria-label={tr("How far into the curve you are looking", "Quanto in profondità stai guardando nella curva")}
          aria-valuetext={`${hw.toFixed(2)} wide`}
          style={{height:44,flex:1,minWidth:0,accentColor:TXT(pal.warm,dark),cursor:"pointer"}}/>
      </div>

      <div role="status" aria-live="polite"
        style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.6,textAlign:"center",
          maxWidth:"44ch",minHeight:"3.2em"}}>
        {zoom===0
          ? <>{tr(<>Take it in. The curve bends, and there is a hole in it you can barely see.
              Now crop in on that hole.</>, <>Guardala tutta. La curva si piega, e c'è un buco che si vede appena. Ora ritaglia su quel buco.</>)}</>
          : stage===0
            ? <>{tr(<>Still bending. From out here the hole is a speck and the curve is clearly
                not a line.</>, <>Si piega ancora. Da qui il buco è un puntino e la curva chiaramente non è una retta.</>)}</>
            : stage===1
              ? <>{tr(<>The bend is going. Same curve, same hole, tighter window, and nothing
                  about the curve has changed except how much of it you are looking at.</>, <>La curvatura se ne sta andando. Stessa curva, stesso buco, finestra più stretta, e della curva non è cambiato niente tranne quanta ne stai guardando.</>)}</>
              : <>{tr(<>Straight, near enough, and the hole is wide open.{" "}
                  <strong style={{color:pal.warmT}}>Keep going and it never fills in.</strong>{" "}
                  That gap, which you cannot close by looking harder, is the whole subject.</>, <>Dritta, quasi, e il buco è spalancato. <strong style={{color:pal.warmT}}>Continua e non si riempie mai.</strong> Quello spazio, che non puoi chiudere guardando più attentamente, è tutta la materia.</>)}</>}
      </div>
    </div>

    {/* Each stage’s grounding and its slice of the idea.

        THE STAIRCASE IS GONE. Each of these three rows used to be indented
        1.1rem further than the one above it, to echo the zoom. Two things
        wrong with that. The three analogies are peers, one idea told three
        ways, and a stepped indent is the notation for a hierarchy, so the
        page was saying something about them that is not true. And the
        third row paid 2.2rem of its line width for it on a 430px screen,
        which is where the wrapping was already tightest. The dive is drawn
        by the panes above, which shrink from 128px to 72px, and carried
        here by the three hues; it does not need saying a third time at the
        cost of the text. */}
    <div style={{display:"flex",flexDirection:"column",gap:"0.6rem",marginBottom:"1.1rem"}}>
      {STAGES.map((s,i)=>(
        <motion.div key={s.label} initial={{opacity:0,x:-12}} animate={{opacity:1,x:0}}
          transition={{delay:0.45+i*0.15}}
          style={{display:"flex",alignItems:"flex-start",gap:"0.8rem",
            paddingLeft:"0.85rem",
            // The row you are standing in is the lit one. Without this the
            // list is three equal claims beside a window that is showing
            // exactly one of them.
            opacity: zoom>0 && stage!==i ? 0.45 : 1,
            transition:"opacity 0.25s",
            borderLeft:`4px solid ${[pal.sand,pal.sage,pal.warm][i]}`}}>
          {/* An emoji was the only thing telling these three rows apart.
              Each one now carries the hue of the zoom pane it belongs to,
              so the list reads as the same dive the panes above drew. */}
          <div style={{fontSize:"1.5rem",flexShrink:0,marginTop:"0.05rem"}}>{s.icon}</div>
          <div>
            <div style={{fontSize:"1.3rem",color:TXT([pal.sand,pal.sage,pal.warm][i], dark),
              fontWeight:800,marginBottom:"0.15rem"}}>{s.label}</div>
            <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.6}}>{s.caption}</div>
          </div>
        </motion.div>
      ))}
    </div>

    {/* THE HERO CARD THAT USED TO SIT HERE WAS SLIDE 1's HERO CARD. Both
        slides printed lim f(x) = L over x → a inside a big accent panel,
        and both asked the same question in their title: "What does
        approaching even mean?" here, "Getting infinitely close without ever
        arriving" there. Two covers for one chapter. The notation belongs on
        the slide that then spends four thousand pixels using it, so this
        one keeps the zoom and the one idea that is its own. */}
    <div style={{textAlign:"center",fontFamily:"'Fraunces',serif",fontSize:"1.5rem",
      fontWeight:800,color:pal.ink,lineHeight:1.4,marginBottom:"1.2rem"}}>{tr(<>
      However far you zoom, the open circle never fills in.
      <br/><span style={{color:pal.warmT}}>Arbitrarily close, without arriving.</span></>, <>Per quanto ingrandisci, il cerchietto vuoto non si riempie mai.<br/><span style={{color:pal.warmT}}>Vicino quanto vuoi, senza arrivare.</span></>)}
    </div>

    {/* WHY ANY OF THIS IS NECESSARY, SAID ONCE, PROPERLY. The row above
        names the speedometer in nine words and moves on. The reason a
        reader should care is that the question the needle answers is
        strictly impossible to answer, and nobody has ever told them. Four
        sentences buy the whole chapter its motive, and they belong here,
        straight after the hole that refuses to close. */}
    <motion.div initial={{opacity:0}} animate={{opacity:1}} transition={{delay:0.9}}
      style={{marginBottom:"1.2rem"}}>
      {/* THE CARD ABOVE ALREADY SET THE SPEEDOMETER UP ("from far out, how
          fast right now is not a question you can answer"), and this opened
          by setting it up again for two sentences before getting to the
          part the card cannot carry, which is the 0 ÷ 0. Two paragraphs
          became one by starting where the card stopped. */}
      <p style={{fontSize:"1.3rem",lineHeight:1.68,color:pal.ink,margin:0}}>{tr(<>
        Take the speedometer again. It is not merely hard, it is impossible as asked: speed is
        distance divided by
        time, but at a single instant no distance has passed and no time has passed either,
        so the honest answer is{" "}
        <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",color:pal.warmT,fontWeight:700}}>0 ÷ 0</span>,
        which tells you nothing at all. What the needle really shows is the speed over a
        stretch so short that making it shorter stops changing the answer: the instant is
        never reached, it is approached until the difference stops mattering to anyone. That
        manoeuvre has a name, and it is the only genuinely new idea in this chapter.
      </>, <>Riprendi il tachimetro. Non è solo difficile, è impossibile così come è chiesto: la velocità è distanza divisa per tempo, ma in un singolo istante non è passata nessuna distanza e non è passato nessun tempo, quindi quello che ottieni davvero è <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",color:pal.warmT,fontWeight:700}}>0 ÷ 0</span>, che non dice proprio niente. Quello che mostra davvero la lancetta è la velocità su un tratto così breve che accorciarlo ancora non cambia più la risposta: l'istante non viene mai raggiunto, ci si avvicina finché la differenza smette di contare per chiunque. Quella manovra ha un nome, ed è l'unica idea davvero nuova di questo capitolo.</>)}</p>
    </motion.div>

    {/* The load-bearing idea of this whole module is that the equals sign
        in lim f(x) = L is NOT the equals sign of f(2) = 4: it is shorthand
        for a promise about a gap that can be forced below any margin.
        Saying that here, before a single technique, is what makes every
        later slide (one-sided limits, squeeze, the formal definition) read
        as one subject rather than a bag of tricks. */}
    <KeyIdea dark={dark} col={pal.sand} kicker={tr("The idea the whole chapter hangs on", "L'idea su cui si regge tutto il capitolo")}
      reach={<>{tr(<>Any time a quantity is described as <i>approaching</i>, <i>in the long run</i>, <i>instantaneous</i>, or <i>in the limit</i>. None of those are statements about a single value.</>, <>Ogni volta che una quantità viene descritta come <i>che si avvicina</i>, <i>a lungo andare</i>, <i>istantanea</i>, o <i>al limite</i>. Nessuna di queste è un'affermazione su un singolo valore.</>)}</>}>{tr(<>
      That <span style={{color:pal.warmT}}>=</span> is not the equals sign of{" "}</>, <>Quell'<span style={{color:pal.warmT}}>=</span> non è il segno uguale di{" "}</>)}
      {/* The whole sentence turns on this equals sign NOT being the one in a
          limit, so the equation has to arrive whole rather than split over a
          line end. */}
      <span className="kaus-nowrap" style={{fontFamily:"'DM Mono',monospace",color:pal.ink2}}>f(2) = 4</span>.
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
        lineHeight:1.7,fontWeight:400,marginTop:"0.5rem"}}>
        {/* "Name a margin, any margin, and |f(x) − L| can be forced under
            it by keeping x close enough to a" used to sit here. That IS the
            ε-δ definition, and the last slide of the chapter spends itself
            arriving at it. The first slide names the shape of the promise
            and leaves the promise itself to be earned. */}{tr(<>
        It is shorthand for a promise about a <b style={{color:pal.sandT}}>gap</b>: not that f
        reaches L, but that the distance{" "}
        <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",color:pal.warmT,fontWeight:700}}>|f(x) − L|</span>{" "}
        can be made as small as anyone insists on.
        Every limit has an <b style={{color:pal.sandT}}>inequality</b> underneath it, never an equation.
      </>, <>È un'abbreviazione per una promessa su uno <b style={{color:pal.sandT}}>scarto</b>: non che f raggiunge L, ma che la distanza <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",color:pal.warmT,fontWeight:700}}>|f(x) − L|</span> si può rendere piccola quanto chiunque pretenda. Sotto ogni limite c'è una <b style={{color:pal.sandT}}>disequazione</b>, mai un'equazione.</>)}</div>
    </KeyIdea>

    {/* THE "WHERE THIS ZOOM GOES NEXT" LIST AND THE CLOSING LINE ARE
        GONE. Three numbered rows naming the next three slides, the four
        moves, one-sided limits, the formal definition, and then "Every
        rule ahead gets derived, not announced: you move something, the
        number moves with it, and the formula is the name of what you just
        watched." A contents page, followed by the page praising its own
        method. Neither makes the reader understand one more thing about
        approaching, which is all this screen is for. */}
    <Next dark={dark} onClick={next} label={tr("What a limit actually claims →", "Che cosa afferma davvero un limite →")}/>
  </>
}

// ── S1: What is a limit ───────────────────────────────────────────────────────
function Lim_S1({next, dark}) {
  const figRef = useRef(null), figK = useFigK(figRef)
  const pal = P(dark)
  const [s1Ok, setS1Ok] = useState(false)
  // phase was the gate on the playground and is gone; what used to be
  // phase >= 1 is simply on the page.

  const [x, setX] = useState(2.5)
  const [side, setSide] = useState("right")

  useEffect(()=>{ return piPresence("exploring",8000) },[])

  const fx = x === 2 ? null : (x*x - 4)/(x - 2)

  return <>
    {/* One line of intro on the slide that introduces the subject, and it
        carries the actual instruction for reading the graph below. */}
    <SlideIntro dark={dark} beats={[
      { mood:"exploring", eyebrow:"Coach Pi",
        text:tr("Watch the two gap readouts, not the dot: they are what ‘approaching’ actually means.", "Guarda le due letture dello scarto, non il punto: sono quello che vuol dire davvero ‘avvicinarsi’.") },
    ]}/>
    {/* Hero */}
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={pal.sand}>{tr(<>The Limit</>, <>Il limite</>)}</SlideEyebrow>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(2.05rem,8.6vw,2.88rem)",fontWeight:800,letterSpacing:"-0.015em",
        color:pal.warmT,lineHeight:1.14,marginBottom:"0.7rem"}}>{tr(<>
        Getting infinitely close<br/>without ever arriving.
      </>, <>Avvicinarsi infinitamente<br/>senza mai arrivare.</>)}</div>
      {/* THE THREAD: opens from what the last slide left behind. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.24rem,4vw,1.34rem)",
        fontWeight:500,color:pal.ink,lineHeight:1.6,
        marginTop:"0.75rem",marginBottom:"1rem",
        padding:"0.85rem 1rem",borderRadius:14,
        borderLeft:`5px solid ${pal.sand}`,
        background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>{tr(<>
        You zoomed until the curve was indistinguishable from a straight line, and the hole was
        still sitting there, exactly as open as when you started. Good. <b style={{color:pal.sandT,fontWeight:800}}>That stubborn
        little gap is the entire subject</b>, and a limit is a claim about that gap and nothing
        else.
      </>, <>Hai ingrandito finché la curva non si distingueva più da una retta, e il buco era ancora lì, aperto esattamente come all'inizio. Bene. <b style={{color:pal.sandT,fontWeight:800}}>Quel piccolo spazio testardo è tutta la materia</b>, e un limite è un'affermazione su quello spazio e su nient'altro.</>)}</div>
      {/* THIS PARAGRAPH WAS THE CARD BELOW IT, IN PROSE. "Not what f(a)
          equals. Not whether f(a) even exists. Just one question: where is
          f(x) heading?" is row three of the lim card ("f(a) can be
          undefined. Doesn’t matter.") and rows one and two of it, read out
          a screen early. The card has the notation beside each row, so it
          is the one that stays. */}
      {/* THE CHAPTER NEVER ONCE MENTIONED SEQUENCES, where the reader has
          already answered this question for 0.9, 0.99, 0.999 and been right
          about a destination the list never reaches. Said here, because it
          is the same claim and because what makes a function harder is worth
          naming: a list has one way in and a function has a whole line of
          them. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
        color:pal.ink,lineHeight:1.8,marginBottom:"0.9rem"}}>{tr(<>
        You have met that claim before. In Sequences, 0.9, 0.99, 0.999 never arrived at 1
        and left nobody in doubt about where it was going. A function is the same claim with more
        room in it: a list only approaches along itself, while x can walk up to a from anywhere
        on the line, and the claim has to hold however it comes.
      </>, <>Hai già incontrato questa affermazione. Nelle Successioni, 0,9, 0,99, 0,999 non arrivavano mai a 1 e non lasciavano nessun dubbio su dove andassero. Una funzione è la stessa affermazione con più spazio: una lista si avvicina solo lungo se stessa, mentre x può arrivare ad a da qualunque punto della retta, e l'affermazione deve valere comunque arrivi.</>)}</div>
    </motion.div>

    {/* Formula, given visual weight */}
    <motion.div initial={{opacity:0,scale:0.96,y:8}} animate={{opacity:1,scale:1,y:0}}
      transition={{delay:0.18,duration:0.45,type:"spring",stiffness:220}}
      style={{borderRadius:16,overflow:"hidden",marginBottom:"1rem",
        boxShadow:dark?"0 6px 32px rgba(200,96,42,0.35)":"0 6px 28px rgba(200,96,42,0.15)"}}>
      <div className="kaus-cardx" style={{background:pal.warmF,padding:"1.1rem 1.4rem",textAlign:"center"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.82rem,7.6vw,2.45rem)",
          color:"#fff",fontWeight:800,letterSpacing:"-0.01em",lineHeight:1.15}}>
          lim f(x) = L
        </div>
        {/* Same as on S0: the point the limit is taken at is part of the
            notation, not a caption under it. */}
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",fontWeight:700,
          color:"rgba(255,255,255,0.92)",marginTop:"0.25rem",letterSpacing:"0.06em"}}>x → a</div>
      </div>
      <div className="kaus-cardx" style={{background:dark?"rgba(200,96,42,0.1)":"rgba(200,96,42,0.11)",
        padding:"0.9rem 1.3rem",borderRight: `1.5px solid ${pal.warm}`, borderBottom: `1.5px solid ${pal.warm}`, borderLeft: `1.5px solid ${pal.warm}`,borderTop:"none",
        display:"flex",flexDirection:"column",gap:"0.5rem"}}>
        {[
          {icon:"→", text:tr("As x gets arbitrarily close to a…", "Quando x si avvicina quanto vuoi ad a…"), col:pal.warm},
          {icon:"=", text:tr("f(x) approaches L.", "f(x) si avvicina a L."), col:pal.sand},
          {icon:"✗", text:tr("f(a) can be undefined. Doesn’t matter.", "f(a) può non essere definita. Non importa."), col:pal.ink2},
        ].map(({icon,text,col})=>(
          <div key={icon} style={{display:"flex",gap:"0.9rem",alignItems:"center"}}>
            <div style={{width:28,height:28,borderRadius:"50%",flexShrink:0,
              background:dark?"rgba(255,255,255,0.08)":"rgba(0,0,0,0.06)",
              display:"flex",alignItems:"center",justifyContent:"center",
              fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",color:TXT(col, dark),fontWeight:700}}>
              {icon}
            </div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
              color:TXT(col===pal.ink2?pal.ink2:pal.ink, dark),lineHeight:1.5}}>
              {text}
            </div>
          </div>
        ))}
      </div>
    </motion.div>

    {/* THE ONLY LIVE THING ON THE SLIDE USED TO SIT FIVE HUNDRED WORDS
        DOWN, under the hero, two hundred words of Zeno, the worked
        factoring and the key idea. By the time the reader could drag x
        towards 2, three separate cards had already told them the answer is
        4 and why. So the drag comes first: meet a function with a hole in
        it, walk x in from either side, watch both gaps shrink without ever
        closing. The algebra that explains it, and the man who first asked
        the question, both now follow the thing they are about. */}
    <div style={{marginTop:"0.3rem",marginBottom:"0.5rem"}}>
      <SlideEyebrow dark={dark} color={pal.warm}>{tr(<>Walk x towards 2 yourself</>, <>Porta tu x verso 2</>)}</SlideEyebrow>
    </div>
    <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
      lineHeight:1.75,marginBottom:"0.7rem"}}>{tr(<>
      This function has <b style={{color:pal.warmT}}>no value at all at x = 2</b>: substitute 2 and
      both the top and the bottom come out 0.
      </>, <>Questa funzione <b style={{color:pal.warmT}}>non ha nessun valore in x = 2</b>: sostituisci 2 e sia il numeratore sia il denominatore vengono 0.</>)}{/* "Pick a side, move x in towards 2, and watch the two gaps
          underneath" closed this paragraph, and the same instruction is
          already on the slide three times: Pi says it at the top, the pill
          on the control says "Drag x towards 2", and the line under the
          readouts says "Push x closer and watch both gaps fall together".
          The paragraph keeps the fact (0/0 at the point) and leaves the
          stage directions to the control that takes them. */}
    </div>
    {(
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}
        style={{marginBottom:"0.9rem"}}>
        {/* A playground has to say what it proves, or it is a toy. These
            three chips are the contract for the drag below. */}
        {/* Graph of f(x) = x+2 with a hole at x=2, live dot driven by
            the slider */}
        {(()=>{
          const W=340, H=220
          const toSx = x => 40 + (x/4)*260        // x in [0,4] → screen
          const toSy = y => H-20 - (y/8)*(H-40)   // y in [0,8] → screen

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
              fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",color:pal.ink,fontWeight:700}}>
              f(x) = (x²−4)/(x−2)
            </div>
            {/* The bar above gives the algebra, cancelled and conditioned.
                The picture gives the thing the algebra hides behind a
                bracket: the line is complete everywhere and there is one
                hollow dot where x = 2 should be, and that dot is the whole
                of the "[x ≠ 2]". */}
            <svg ref={figRef} role="img" aria-label={tr("A straight line climbing across a numbered frame, unbroken except at x = 2, where a small hollow circle sits exactly on it. The line arrives at that circle from both sides and carries on past it, but the point itself is not filled in.", "Una retta che sale attraverso una griglia numerata, senza interruzioni tranne in x = 2, dove c'è un piccolo cerchietto vuoto proprio sopra. La retta arriva a quel cerchietto da entrambe le parti e prosegue oltre, ma il punto stesso non è riempito.")}
              viewBox={`0 0 ${W} ${H}`} width="100%" style={{display:"block"}}>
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
              {/* X axis labels, skipping 2 to avoid clutter. The axis runs
                  at the height of their own glyphs, so each one is painted
                  with the panel's colour UNDER it and the rule passes behind
                  the number instead of through it, which is what figHalo is
                  for everywhere else in this project. */}
              {[1,3,4].map(xv=>(
                <text key={xv} {...figHalo(dark?"#12100e":"#fdfcf8")}
                  x={toSx(xv)} y={H-11} fontSize={figPx(12.2, figK, 12)}
                  fontFamily="DM Mono" fill={dark?"#8a7a68":"#7a6f60"} textAnchor="middle">
                  {xv}
                </text>
              ))}
              {/* Y axis labels */}
              {[2,4,6].map(yv=>(
                <text key={yv} x={38} y={toSy(yv)+4} fontSize={figPx(12.2, figK, 12)}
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
              <text x={toSx(2)+18} y={toSy(4)-7} fontSize={figPx(12.2, figK, 14)}
                fontFamily="DM Mono" fill={TXT(pal.sand, dark)} fontWeight={700}>
                lim = 4
              </text>
              {/* x=2 label, below the axis and centered */}
              <text {...figHalo(dark?"#12100e":"#fdfcf8")}
                x={toSx(2)} y={H-11} fontSize={figPx(12.2, figK, 12)}
                fontFamily="DM Mono" fill={TXT(pal.sand, dark)} fontWeight={700} textAnchor="middle">{tr(<>
                2 (hole)
              </>, <>2 (buco)</>)}</text>
              {/* DIRECTION LABELS. The comment here used to say "well clear
                  of the curves" and they were not: each sat just above its
                  own branch, which rises left to right, so the branch ran
                  through the label's right half. Both are under their branch
                  now, in the band between two grid lines, which is the only
                  clear air this frame has: y = 0.8 for the left one, below
                  the 2 line, and y = 2.9 for the right one, between the 2
                  and the 4. Checked with ux/halocheck.mjs at 320, where the
                  type is at its largest. */}
              <text x={toSx(0.55)} y={toSy(0.8)} fontSize={figPx(12.2, figK, 14)}
                fontFamily="Fraunces,serif" fill={TXT(pal.warm, dark)} fontWeight={700}>
                x→2⁻
              </text>
              <text x={toSx(2.9)} y={toSy(2.9)} fontSize={figPx(12.2, figK, 14)}
                fontFamily="Fraunces,serif" fill={TXT(pal.sage, dark)} fontWeight={700}>
                x→2⁺
              </text>
            </svg>

            {/* Caption */}
            <div style={{padding:"0.8rem 1rem",borderTop:`1px solid ${pal.bdr}`,
              display:"flex",gap:"1.5rem",flexWrap:"wrap"}}>
              <div style={{display:"flex",alignItems:"center",gap:"0.5rem"}}>
                <div style={{width:24,height:3,borderRadius:2,background:pal.warm}}/>
                {tr(<><span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",color:pal.warmT,fontWeight:700}}>
                  approaching from left
                </span></>, <><span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",color:pal.warmT,fontWeight:700}}>avvicinandosi da sinistra</span></>)}
              </div>
              <div style={{display:"flex",alignItems:"center",gap:"0.5rem"}}>
                <div style={{width:24,height:3,borderRadius:2,background:pal.sage}}/>
                {tr(<><span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",color:pal.sageT,fontWeight:700}}>
                  approaching from right
                </span></>, <><span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",color:pal.sageT,fontWeight:700}}>avvicinandosi da destra</span></>)}
              </div>
              <div style={{display:"flex",alignItems:"center",gap:"0.5rem"}}>
                <div style={{width:12,height:12,borderRadius:"50%",
                  border:`2px solid ${pal.sand}`,background:"transparent"}}/>
                {tr(<><span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",color:pal.sandT,fontWeight:700}}>
                  hole: f(2) undefined
                </span></>, <><span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",color:pal.sandT,fontWeight:700}}>buco: f(2) non definita</span></>)}
              </div>
            </div>

            {/* Interactive control: drag x, toggle the side of approach */}
            <div style={{padding:"0.7rem 1rem 0.9rem",borderTop:`1px solid ${pal.bdr}`}}>
              <div style={{display:"flex",gap:"0.5rem",marginBottom:"0.6rem"}}>
                {[{key:"left",label:"x → 2⁻",preset:1.5,col:pal.warm},
                  {key:"right",label:"x → 2⁺",preset:2.5,col:pal.sage}].map(({key,label,preset,col})=>(
                  <motion.button key={key} whileHover={side!==key?{scale:1.04,y:-1}:{}} whileTap={{scale:0.96}}
                    onClick={()=>{setSide(key);setX(preset)}}
                    style={{flex:1,padding:"0.45rem 0.6rem",borderRadius:6,
                      border:`1.5px solid ${col}`,cursor:"pointer",
                      background:side===key?col:"transparent",
                      color:TXT(side===key?"#fff":col, dark),
                      boxShadow:side===key?`0 2px 10px ${col}44`:"none",
                      transition:"background 0.2s,box-shadow 0.2s",
                      fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700}}>
                    {label}
                  </motion.button>
                ))}
              </div>
              <ActionPill dark={dark} col={dotCol} icon="→" axis="x">{tr(<>Drag x towards 2</>, <>Trascina x verso 2</>)}</ActionPill>
              <NumberDrag dark={dark} value={x} onChange={setX}
                ariaLabel={tr("x, moving towards 2", "x, che si muove verso 2")} valueText={`x = ${x.toFixed(2)}`}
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
                fontFamily:"'Fraunces',serif",fontSize:"1.5rem",color:TXT(dotCol, dark),fontWeight:700}}>
                f({x.toFixed(2)}) ={" "}
                <motion.span key={fx.toFixed(4)} initial={{scale:1.25}} animate={{scale:1}}
                  transition={{type:"spring",stiffness:420,damping:17}}
                  style={{display:"inline-block",fontFamily:"'DM Mono',monospace",
                    fontSize:"2rem",fontWeight:800}}>
                  {fx.toFixed(4)}
                </motion.span>
              </div>
              <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"0.6rem"}}>
                <LiveStat dark={dark} col={dotCol} label={<>|x − 2|</>}
                  value={dist.toFixed(2)} sub={tr("how far the dot still is", "quanto dista ancora il punto")}/>
                <LiveStat dark={dark} col={pal.sand} label={<>|f(x) − 4|</>}
                  value={Math.abs(fx-4).toFixed(2)} sub={tr("how far the output still is from 4", "quanto dista ancora l'uscita da 4")}/>
              </div>
              <div style={{textAlign:"center",marginTop:"0.5rem",fontFamily:"'Fraunces',serif",
                fontSize:"1.2rem",color:pal.ink,lineHeight:1.6}}>
                {dist < 0.12
                  ? <>{tr(<>Both gaps are almost gone, and neither one ever hits zero.</>, <>Entrambi gli scarti sono quasi spariti, e nessuno dei due arriva mai a zero.</>)}</>
                  : <>{tr(<>Push x closer and watch both gaps fall together.</>, <>Avvicina ancora x e guarda i due scarti scendere insieme.</>)}</>}
              </div>
            </div>
          </div>
        })()}
      </motion.div>
    )}

    {/* Example + playground */}
    {/* This card is now the debrief of the drag above rather than its
        preface: the reader has already seen the line, the hole and the two
        gaps closing on 4, and these three steps say why the algebra lands
        on the same number. */}
    <div style={{marginTop:"1.9rem",marginBottom:"0.5rem"}}>
      <SlideEyebrow dark={dark} color={pal.sage}>{tr(<>Why the algebra says 4 too</>, <>Perché anche l'algebra dice 4</>)}</SlideEyebrow>
    </div>
    {/* THE READING STAYS. This block used to vanish the moment the reader
        pressed "Watch the limit happen": four beats of set-up, the
        function, where it fails, the factoring and the destination, swapped
        off the screen exactly when the playground below starts asking them
        to use it. Only the button goes now. */}
    {(
      <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}} transition={{delay:0.5}}>
        {/* Four beats (the function, the failure at the point, the
            factoring, the destination), with the equation at hero size and
            one card per beat, so each one is read instead of skimmed. As one
            paragraph they are skimmed as one. */}
        <div className="kaus-cardx" style={{padding:"1rem 1.1rem",borderRadius:12,marginBottom:"0.7rem",
          background:dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.02)",
          border:`1px solid ${pal.bdr}`}}>
          <div style={{textAlign:"center",fontFamily:"'Fraunces',serif",fontSize:"clamp(1.75rem,7.2vw,2.3rem)",
            fontWeight:700,color:pal.ink,letterSpacing:"-0.02em",lineHeight:1.25,marginBottom:"0.85rem"}}>
            f(x) = <span style={{color:pal.warmT}}>(x²−4)</span>/<span style={{color:pal.sageT}}>(x−2)</span>
          </div>
          <div style={{display:"flex",flexDirection:"column",gap:"0.45rem"}}>
            {[
              // THE TAGS WENT THROUGH AN UPPERCASE TRANSFORM AND TWO OF THEM
              // CARRIED THE VARIABLE, so they printed "AT X = 2" and
              // "SO AS X → 2": x is lowercase everywhere else in the chapter
              // and a capital X is a different symbol. "Factor it" shows
              // what these tags are, the name of a step, so the other two
              // name their step without spelling the variable.
              {tag:tr("Substitute 2", "Sostituisci 2"), body:<>{tr(<>0/0. <strong style={{color:TXT("#A32D2D", dark)}}>Undefined.</strong></>, <>0/0. <strong style={{color:TXT("#A32D2D", dark)}}>Non definito.</strong></>)}</>, col:"#A32D2D"},
              {tag:tr("Factor it", "Scomponi"), body:<>{tr(<>(x+2)(x−2)/(x−2) = <strong style={{color:pal.sageT}}>x+2</strong>, for every x except 2.</>, <>(x+2)(x−2)/(x−2) = <strong style={{color:pal.sageT}}>x+2</strong>, per ogni x tranne 2.</>)}</>, col:pal.sage},
              {tag:tr("Closing in on 2", "Avvicinandosi a 2"), body:<>f(x) → <strong style={{color:pal.warmT}}>4</strong>.</>, col:pal.warm},
            ].map(({tag,body,col})=>(
              <div key={tag} style={{display:"flex",gap:"0.8rem",alignItems:"baseline",
                padding:"0.5rem 0.8rem",borderRadius:12,borderLeft:`4px solid ${col}`,
                flexWrap:"wrap",
                background:dark?`${col}12`:`${col}08`}}>
                {/* The tag keeps 92px of a 400px screen. Below 620px it
                    becomes a kicker on its own line so the sentence beside
                    it stops wrapping three words at a time. */}
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
                  color:TXT(col, dark),textTransform:"uppercase",letterSpacing:"0.06em",
                  flexShrink:0,minWidth:"min(92px, 100%)"}}>{tag}</div>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.6}}>{body}</div>
              </div>
            ))}
          </div>
          <div style={{marginTop:"0.7rem",fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
            color:pal.ink,lineHeight:1.7,textAlign:"center"}}>{tr(<>
            A hole in the graph. The limit is perfectly defined.
          </>, <>Un buco nel grafico. Il limite è perfettamente definito.</>)}</div>
        </div>
        {/* "WATCH THE LIMIT HAPPEN" HID THE ONLY LIVE THING ON THE SLIDE.
            The whole playground, the question and the verdict sat behind one
            unlabelled press, so a reader who scrolled past it met four
            hundred words of reading and nothing to do. The chapter’s rule is
            that only a question gates anything; a playground gates nothing.
            It is open. */}
      </motion.div>
    )}

    {/* The thing worth writing down is not the cancellation but WHY
        cancelling is honest here: two functions that agree everywhere except
        at one point have the same limit there, because the limit never
        consults that point. That single sentence is what makes the factoring
        move, the conjugate move and every removable hole in this module
        obvious instead of memorised. */}
    <KeyIdea dark={dark} col={pal.sage} kicker={tr("Why cancelling is allowed", "Perché semplificare è permesso")}
      reach={<>{tr(<>Every time substitution hands you <b style={{color:pal.sageT}}>0/0</b>. That form is not an answer, it is a note saying <i>this expression is disguised at this one point</i>.</>, <>Ogni volta che la sostituzione ti dà <b style={{color:pal.sageT}}>0/0</b>. Quella forma non è una risposta, è un biglietto che dice <i>questa espressione è travestita in questo punto</i>.</>)}</>}>{tr(<>
      Two functions that agree <span style={{color:pal.sageT}}>everywhere except at a</span> have the
      same limit at a.
      </>, <>Due funzioni che coincidono <span style={{color:pal.sageT}}>ovunque tranne che in a</span> hanno lo stesso limite in a.</>)}<div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
        lineHeight:1.7,fontWeight:400,marginTop:"0.5rem"}}>{tr(<>
        The limit reads only the values <b style={{color:pal.warmT}}>around</b> a, so a disagreement
        exactly at a is invisible to it. That is the licence for writing{" "}</>, <>Il limite legge solo i valori <b style={{color:pal.warmT}}>attorno</b> ad a, quindi una differenza esattamente in a per lui è invisibile. È questo il permesso per scrivere{" "}</>)}
        {/* Twenty-two monospace characters at the sentence's own 1.3rem come
            to 275px in a 272px column, so the cancellation broke in half at
            the equals sign: the one line on the slide whose point is that the
            two sides are the same expression. */}
        {tr(<><span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",color:pal.sageT,fontWeight:700,
          fontSize:"clamp(1.08rem, 4.4vw, 1.3rem)"}}>(x+2)(x−2)/(x−2) = x+2</span>{" "}
        inside a limit: the two sides genuinely are equal at every x the limit looks at.
      </>, <><span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",color:pal.sageT,fontWeight:700,
          fontSize:"clamp(1.08rem, 4.4vw, 1.3rem)"}}>(x+2)(x−2)/(x−2) = x+2</span> dentro un limite: i due lati sono davvero uguali in ogni x che il limite guarda.</>)}</div>
    </KeyIdea>

    {/* The one value the slider will not let the reader stand on is the
        one the slide is about. Asking for it is not a repeat of the
        cancelling, it is the distinction the cancelling was for. */}
    {(
      <MCQ dark={dark}
        topic={tr("Filling the hole in by hand", "Riempire il buco a mano")}
        accent={pal.sage}
        flavour="predict"
        coachTip={tr("The question is about what happens near 2, and the only thing that has changed is at 2.", "La domanda riguarda che cosa succede vicino a 2, e l'unica cosa che è cambiata è in 2.")}
        q={<>
          {/* TWO STATEMENTS, TWO LINES. Run together they needed 468px in
              266 and wrapped wherever the words ran out, which put half of
              one statement under the other. */}
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"clamp(1.05rem,3.4vw,1.5rem)",fontWeight:800,
            color:pal.sageT,lineHeight:1.35,marginBottom:"0.45rem"}}>
            <div className="kaus-nowrap-wide">{tr(<>g(x) = f(x) for x ≠ 2</>, <>g(x) = f(x) per x ≠ 2</>)}</div>
            <div className="kaus-nowrap-wide">g(2) = 7</div>
          </div>
          {/* THE QUESTION USED TO SHRINK ITSELF. The card that holds an ask
              already sizes it; a wrapper written at 1.3rem here overrode
              that and made the one line a reader has to act on smaller than
              the prose above it. It inherits now. */}
          <div style={{fontWeight:700,color:pal.ink,lineHeight:1.5}}>{tr(<>
            The hole has been filled in, with 7. What is{" "}
            <b style={{color:pal.sageT}}>lim<sub style={{fontSize:"0.7em"}}>x→2</sub> g(x)</b> now?
          </>, <>Il buco è stato riempito, con 7. Quanto fa adesso <b style={{color:pal.sageT}}>lim<sub style={{fontSize:"0.7em"}}>x→2</sub> g(x)</b>?</>)}</div>
        </>}
        options={[
          tr("4, exactly as before", "4, esattamente come prima"),
          tr("7, the value that was just written in", "7, il valore che è appena stato scritto"),
          tr("Undefined, because g disagrees with its own approach", "Non definito, perché g non è d'accordo con il proprio avvicinamento"),
          tr("There is no limit: g jumps at 2", "Non c'è limite: g salta in 2"),
        ]}
        correct={0}
        wrongNotes={[
          null,
          tr("7 is the value somebody wrote in, and the limit never reads the value at the point. Cover x = 2 with your thumb and read what the curve is heading towards from both sides: it is still 4.", "7 è il valore che qualcuno ha scritto, e il limite non legge mai il valore nel punto. Copri x = 2 con il pollice e leggi verso che cosa è diretta la curva da entrambe le parti: è ancora 4."),
          tr("Undefined is what you get when you ask for g(2), and that is a different question. The limit asks where the neighbours are going, and the neighbours were not touched.", "Non definito è quello che ottieni chiedendo g(2), ed è un'altra domanda. Il limite chiede dove vanno i vicini, e i vicini non sono stati toccati."),
          tr("A jump needs the two sides to head for different numbers. Both sides here still head for 4; only the single point at x = 2 was changed, and one point cannot make a jump.", "Un salto vuole che i due lati vadano verso numeri diversi. Qui entrambi i lati vanno ancora verso 4; è stato cambiato solo il singolo punto in x = 2, e un punto solo non può fare un salto."),
        ]}
        explanation={<>
          {/* The failure has a name, continuity, and naming it is worth more
              to the reader than being told which slide it lands on. */}{tr(<>
          Every x the limit looks at is an x other than 2, and at every one of those g and f are
          the same function, so the two gaps you just watched fall are the same two gaps. The
          approach has not moved: the limit is still <strong>4</strong>. What has changed is that
          g now HAS a value at 2, and it is the wrong one, 7 against an approach of 4. That is a
          function with a limit, a value, and a disagreement between them, which is the exact
          failure continuity is defined to rule out. Filling the hole correctly, g(2) = 4, is the only choice
          out of infinitely many that repairs it.
        </>, <>Ogni x che il limite guarda è una x diversa da 2, e in ognuna di quelle g e f sono la stessa funzione, quindi i due scarti che hai appena visto scendere sono gli stessi due scarti. L'avvicinamento non si è mosso: il limite è ancora <strong>4</strong>. Quello che è cambiato è che g ora HA un valore in 2, ed è quello sbagliato, 7 contro un avvicinamento a 4. È una funzione con un limite, un valore e un disaccordo tra i due, che è esattamente il fallimento che la continuità è definita per escludere. Riempire il buco nel modo giusto, g(2) = 4, è l'unica scelta su infinite che lo ripara.</>)}</>}
        takeaway={<>{tr(<>The limit is decided by the neighbours of a point and never by the point. You can set the value there to anything you like, or leave it undefined, and the limit does not move.</>, <>Il limite è deciso dai vicini di un punto e mai dal punto. Puoi mettere lì il valore che vuoi, o lasciarlo non definito, e il limite non si muove.</>)}</>}
        hint={tr("Write down which x’s the limit actually looks at. Is 2 one of them? Then ask whether g and f differ at any of the x’s that are on that list.", "Scrivi quali x guarda davvero il limite. 2 è una di loro? Poi chiediti se g e f differiscono in qualcuna delle x di quella lista.")}
        onAnswer={v=>{if(v){setS1Ok(true)}}}
      />
    )}

    {s1Ok && (
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
        <SlideVerdict dark={dark}/>
        <LevelBadge dark={dark} label={tr("lim f(x) = L : the approach, not the arrival", "lim f(x) = L : l'avvicinamento, non l'arrivo")}/>
        <Next dark={dark} onClick={next} label={tr("Four moves, and how to pick one →", "Quattro mosse, e come sceglierne una →")}/>
      </motion.div>
    )}
  </>
}

// ── Lim_S1B: Zeno ───────────────────────────────────────────────────────────
//
// A SLIDE OF ITS OWN, because it is an idea of its own. It was the tail of
// the limit slide, after the notation, the slider, the algebra and the
// licence to cancel: 3,781 characters and thirty-four framed things on one
// screen, against the 680 and the twelve that Quadratics runs. Simone:
// "invece di soffermarsi su una cosa alla volta e comprenderla portandola
// fino in fondo, qui fai comparire 5000 cose da leggere e l'utente si
// perde".
//
// Nothing is cut and nothing is new. The argument keeps the place it had
// earned, AFTER the reader has walked x up to 2 themselves, because it is
// far better as "the objection you have just answered" than as a preface.
// It simply gets its own screen to be read on.
// The staging band the other chapters use: full column width, says what is
// coming, and puts the join at the top of the screen when pressed.
function ContinueButton({ dark, onClick, label=tr("Keep going", "Continua"), color, done, step, of }) {
  const pal = P(dark)
  return <Seam dark={dark} accent={color || pal.warm} done={done} onClick={onClick}
    step={step} of={of} label={String(label).replace(/\s*→\s*$/, "")}/>
}

function Lim_S1B({next, dark}) {
  const pal=P(dark)
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  return<>
    <SlideIntro dark={dark} beats={[
      {mood:"thinking",eyebrow:"Coach Pi",
       text:tr("Zeno used this to argue that crossing a room is impossible. He was wrong, and it took twenty-four centuries to say where.", "Zenone usava questo per sostenere che attraversare una stanza è impossibile. Si sbagliava, e ci sono voluti ventiquattro secoli per dire dove.")},
    ]}/>
    {/* ZENO CAME FIRST AND NOW COMES LAST. Two hundred and fifty words of
        fifth-century BC philosophy, before the reader had touched anything,
        was the single largest reason this slide asked for five hundred words
        of reading before its first control. It reads better here anyway: the
        halving cascade is the same unreachable approach the reader has just
        walked with the slider, and it is more striking as "the argument you
        have just answered" than as an introduction to a word. */}
    <div style={{marginTop:"2.1rem",marginBottom:"0.5rem"}}>
      <SlideEyebrow dark={dark} color={pal.sand}>{tr(<>Twenty-four centuries earlier</>, <>Ventiquattro secoli prima</>)}</SlideEyebrow>
    </div>
    <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
      lineHeight:1.75,marginBottom:"0.7rem"}}>{tr(<>
      Moving towards a point you never reach was the first thing anybody noticed about infinity,
      and it was raised as an objection: it cannot be done, so motion is impossible.
    </>, <>Muoversi verso un punto che non raggiungi mai è stata la prima cosa che qualcuno abbia notato sull'infinito, ed è stata sollevata come obiezione: non si può fare, quindi il movimento è impossibile.</>)}</div>
    {/* Zeno, given his due */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.35,duration:0.4}}
      style={{borderRadius:16,overflow:"hidden",marginBottom:"1rem",
        boxShadow:dark?"0 4px 20px rgba(0,0,0,0.35)":"0 4px 16px rgba(0,0,0,0.08)"}}>
      <div style={{background:dark?"#1c1006":"#fff3e0",
        padding:"0.75rem 1.2rem",borderBottom:`2px solid ${pal.sand}33`,
        display:"flex",alignItems:"baseline",gap:"0.7rem",flexWrap:"wrap"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:700,
          color:pal.ink}}>{tr(<>
          Zeno of Elea, around 450 BC
        </>, <>Zenone di Elea, intorno al 450 a.C.</>)}</div>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
          color:pal.sandT,fontWeight:700,textTransform:"uppercase",letterSpacing:"0.07em"}}>{tr(<>
          the first exact question about infinity
        </>, <>la prima domanda esatta sull'infinito</>)}</div>
      </div>
      <div className="kaus-cardx" style={{background:dark?"#140e04":"#fffbf4",
        padding:"1.2rem 1.3rem",borderRight: `1.5px solid ${pal.sand}`, borderBottom: `1.5px solid ${pal.sand}`, borderLeft: `1.5px solid ${pal.sand}`,borderTop:"none",
        display:"flex",flexDirection:"column",gap:"1rem"}}>

        <ZenoCascade dark={dark} pal={pal}/>

        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
          color:pal.ink,lineHeight:1.75}}>{tr(<>
          To reach the target the arrow must first cross <b style={{fontWeight:800}}>half the
          distance</b>. Then half of what is left. Then half of that, and the rows above run
          out before the halving does.
        </>, <>Per raggiungere il bersaglio la freccia deve prima percorrere <b style={{fontWeight:800}}>metà della distanza</b>. Poi metà di quello che resta. Poi metà di quello, e le righe qui sopra finiscono prima che finisca il dimezzare.</>)}</div>

        {/* ZENO WAS FIVE CARDS AND IS THREE. The card that used to sit here
            explained why the list of halvings can have no end, which is the
            one thing the cascade above draws: each row is the row above at
            half the size, and the stack stops because the page does. The
            closing line under the last card said the same as the "great
            argument" card in different words. Both go; two hundred words of
            this slide’s five hundred were Zeno. */}

        {/* THE HONOUR IS IN TAKING THE ARGUMENT SERIOUSLY.
            The old card ended on "which would be news to the arrow", which
            is a joke at the expense of the man who found the problem. He
            was not confused about whether arrows land. He had noticed that
            nobody could say HOW, and the reason nobody could is that the
            missing idea would not exist for another twenty-two centuries. */}
        <div className="kaus-cardx" style={{padding:"0.95rem 1.1rem",borderRadius:12,
          borderLeft:`4px solid ${pal.sand}`,
          background:dark?`${pal.sand}16`:`${pal.sand}0b`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
            letterSpacing:"0.12em",textTransform:"uppercase",color:pal.sandT,
            marginBottom:"0.45rem"}}>{tr(<>
            why it is a great argument, not a silly one
          </>, <>perché è un grande argomento, non uno sciocco</>)}</div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
            color:pal.ink,lineHeight:1.8}}>{tr(<>
            The reasoning is <strong>valid</strong>: infinitely many stages cannot be finished,
            this journey has infinitely many stages, so it is never finished. The arrow lands
            anyway, so a premise is false. Zeno found the broken part without being able to
            name it.
          </>, <>Il ragionamento è <strong>valido</strong>: infinite tappe non si possono completare, questo viaggio ha infinite tappe, quindi non si completa mai. La freccia arriva lo stesso, quindi una premessa è falsa. Zenone ha trovato il pezzo rotto senza riuscire a dargli un nome.</>)}</div>
        </div>

        <div className="kaus-cardx" style={{padding:"0.95rem 1.1rem",borderRadius:12,
          borderLeft:`4px solid ${pal.warm}`,
          background:dark?`${pal.warm}16`:`${pal.warm}0b`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
            letterSpacing:"0.12em",textTransform:"uppercase",color:pal.warmT,
            marginBottom:"0.45rem"}}>{tr(<>
            what had to be invented to answer him
          </>, <>che cosa si è dovuto inventare per rispondergli</>)}</div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
            color:pal.ink,lineHeight:1.8}}>
            {/* "It is the first one." stood here alone, and the thing it was
                the first OF sat on the previous card, in the middle of a
                sentence: the premise that infinitely many stages cannot be
                finished. A pronoun reaching across a card boundary for an
                unnumbered item is not a sentence anybody can read once. */}{tr(<>
            The false premise is the first one, that infinitely many stages cannot be
            finished. They can, as long as they shrink fast
            enough, and these halve every time. Adding them is not a long sum, it is a{" "}
            <strong style={{color:pal.warmT}}>limit</strong>, with an exact value.
          </>, <>La premessa falsa è la prima, che infinite tappe non si possano completare. Si può, purché si riducano abbastanza in fretta, e queste si dimezzano ogni volta. Sommarle non è una somma lunga, è un <strong style={{color:pal.warmT}}>limite</strong>, con un valore esatto.</>)}</div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.5rem",fontWeight:800,
            color:TXT(pal.warmT, dark),textAlign:"center",margin:"0.8rem 0 0.5rem",
            lineHeight:1.3}}>
            <Frac num="1" den="2" size="0.78em"/> + <Frac num="1" den="4" size="0.78em"/> + <Frac num="1" den="8" size="0.78em"/> + … = 1
          </div>
          {/* THE ONE CLAIM ZENO DENIES, ASSERTED. “Exactly 1” is the whole
              disagreement, and the reader is told it rather than shown it.
              The running totals make it visible in four numbers, and the
              pattern in them is the reason: what is missing is always
              exactly the next piece, so the sum can never overshoot and can
              never stop closing. */}
          <div style={{margin:"0.3rem 0 0.55rem",padding:"0.6rem 0.75rem",borderRadius:12,
            background:dark?"rgba(0,0,0,0.2)":"rgba(255,255,255,0.65)",
            fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",color:pal.ink,
            lineHeight:1.75,textAlign:"center"}}>
            0.5 · 0.75 · 0.875 · 0.9375 · 0.96875 …
          </div>
          <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.7}}>{tr(<>
            Look at what is still missing at each step: 0.5, then 0.25, then 0.125. The gap is
            always <b style={{color:pal.warmT}}>exactly the next piece you are about to add</b>,
            which is why the total can never overshoot 1 and can never stop closing on it.
            Not nearly 1. Exactly 1, and saying what that means took until the 1800s.
          </>, <>Guarda che cosa manca ancora a ogni passo: 0,5, poi 0,25, poi 0,125. Lo spazio è sempre <b style={{color:pal.warmT}}>esattamente il prossimo pezzo che stai per aggiungere</b>, ed è per questo che il totale non può mai superare 1 e non può mai smettere di avvicinarglisi. Non quasi 1. Esattamente 1, e dire che cosa vuol dire ha richiesto fino all'Ottocento.</>)}</div>
        </div>

      </div>
    </motion.div>

    <LevelBadge dark={dark} label={tr("approached, never reached: the oldest objection, and the answer to it", "avvicinato, mai raggiunto: l'obiezione più antica, e la risposta")}/>
    <Next dark={dark} onClick={next} label={tr("Back to the limit itself →", "Torniamo al limite stesso →")}/>
  </>
}

// ── THE TOOLKIT SLIDE HAD NO PICTURE IN IT ─────────────────────────────────
// Four moves, four worked chains, 281 words of argument and 8,500px of
// scroll, and nothing drawn anywhere: on the figure-free count this was the
// second worst slide in the project. Two of the four moves have something to
// SEE, and these are them. The other two are algebra, and a picture of them
// would be decoration.

// 1 ── The hole. Walk x up to 2 and the value walks up to 4; land on 2
// exactly and the function has nothing there at all. That is the sentence
// "a limit never looks at x = a itself", as a thing the reader does.
function FigHole({dark,col}){
  const pal=P(dark)
  const ref=useRef(null), k=useFigK(ref)
  const[x,setX]=useState(0.6)
  const W=360,H=186
  const bg=dark?"#15120e":"#fffdf8"
  const lab=axisLabel(dark)
  const acc=TXT(col,dark)
  const X0=-0.5, X1=4.5, Y0=0.5, Y1=7
  const px=v=>34+((v-X0)/(X1-X0))*(W-50)
  const py=v=>H-34-((v-Y0)/(Y1-Y0))*(H-58)
  const at=Math.abs(x-2)<1e-9
  const fx=x+2
  return<div style={{marginTop:"0.9rem",borderRadius:12,overflow:"hidden",
    border:`1.5px solid ${col}45`,background:bg}}>
    <div style={{padding:"0.45rem 0.8rem",borderBottom:`1px solid ${col}28`,
      background:dark?`${col}18`:`${col}0c`,fontFamily:"'DM Mono',monospace",
      fontSize:"0.93rem",fontWeight:800,letterSpacing:"0.08em",
      textTransform:"uppercase",color:acc}}>{tr(<>drag x towards 2</>, <>trascina x verso 2</>)}</div>
    <div style={{padding:"0.6rem 0.8rem 0.8rem"}}>
      <svg ref={ref} viewBox={`0 0 ${W} ${H}`} role="img"
        aria-label={tr(`The graph of (x squared minus four) over (x minus two). It is the straight line y = x + 2 with a single point missing at x = 2, where the value would be 4. ${at?"x is sitting exactly on 2, where the function is undefined.":`x is at ${x.toFixed(2)} and the value is ${fx.toFixed(2)}.`}`, `Il grafico di (x al quadrato meno quattro) su (x meno due). È la retta y = x + 2 con un solo punto mancante in x = 2, dove il valore sarebbe 4. ${at?"x sta esattamente su 2, dove la funzione non è definita.":`x è in ${x.toFixed(2).replace(".", ",")} e il valore è ${fx.toFixed(2).replace(".", ",")}.`}`)}
        style={{width:"100%",display:"block"}}>
        <line x1={px(X0)} y1={py(Y0)} x2={px(X1)} y2={py(Y0)} stroke={lab} strokeWidth={1.2} opacity={0.6}/>
        <line x1={px(0)} y1={py(Y0)} x2={px(0)} y2={py(Y1)} stroke={lab} strokeWidth={1.2} opacity={0.6}/>
        {[1,2,3,4].map(t=><g key={t}>
          <line x1={px(t)} y1={py(Y0)} x2={px(t)} y2={py(Y0)+5} stroke={lab} strokeWidth={1.2} opacity={0.6}/>
          <text x={px(t)} y={py(Y0)+18} fontSize={figPx(12,k,12)} textAnchor="middle"
            fontFamily="'DM Mono',monospace" fill={lab} {...figHalo(bg)}>{t}</text>
        </g>)}
        {[2,4,6].map(t=><text key={t} x={px(0)-7} y={py(t)+4} fontSize={figPx(12,k,12)} textAnchor="end"
          fontFamily="'DM Mono',monospace" fill={lab} {...figHalo(bg)}>{t}</text>)}
        <line x1={px(2)} y1={py(Y0)} x2={px(2)} y2={py(4)} stroke={lab} strokeWidth={1}
          strokeDasharray="3 4" opacity={0.7}/>
        <line x1={px(X0)} y1={py(X0+2)} x2={px(X1)} y2={py(X1+2)} stroke={col}
          strokeWidth={2.4} vectorEffect="non-scaling-stroke"/>
        {/* the puncture, drawn over the line it sits on */}
        <circle cx={px(2)} cy={py(4)} r={6} fill={bg} stroke={col} strokeWidth={2.4}/>
        {!at&&<>
          <line x1={px(x)} y1={py(Y0)} x2={px(x)} y2={py(fx)} stroke={acc} strokeWidth={1}
            strokeDasharray="3 4" opacity={0.8}/>
          <line x1={px(0)} y1={py(fx)} x2={px(x)} y2={py(fx)} stroke={acc} strokeWidth={1}
            strokeDasharray="3 4" opacity={0.8}/>
          <circle cx={px(x)} cy={py(fx)} r={6.5} fill={acc}/>
        </>}
        <text x={W-6} y={20} fontSize={figPx(14,k,14)} fontWeight={800} textAnchor="end"
          fontFamily="'DM Mono',monospace" fill={at?"#b02800":acc} {...figHalo(bg)}>
          {at?"f(2) = 0/0" : `f(${x.toFixed(2)}) = ${fx.toFixed(2)}`}
        </text>
        <text x={W-6} y={40} fontSize={figPx(12,k,12)} fontWeight={700} textAnchor="end"
          fontFamily="'DM Mono',monospace" fill={lab} {...figHalo(bg)}>
          {at?tr("nothing is defined here", "qui non è definito niente") : tr("on the line, as always", "sulla retta, come sempre")}
        </text>
      </svg>
      <div style={{marginTop:"0.5rem"}}>
        <NumberDrag dark={dark} value={x} onChange={setX} min={0} max={4} step={0.01}
          color={col} leftLabel="0" rightLabel="4" ariaLabel="x"
          valueText={Math.abs(x-2)<1e-9?tr("x is exactly 2, where the function is undefined", "x è esattamente 2, dove la funzione non è definita"):`x is ${x.toFixed(2)}`}/>
      </div>
      <div style={{marginTop:"0.5rem",fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
        color:pal.ink,lineHeight:1.62}}>{tr(<>
        Every x on either side sits on the line. Land on 2 itself and there is nothing there to
        read, which is the one value a limit never asks about.
      </>, <>Ogni x da una parte e dall'altra sta sulla retta. Atterra su 2 stesso e non c'è niente da leggere, che è l'unico valore di cui un limite non chiede mai.</>)}</div>
    </div>
  </div>
}

// 2 ── The race. ∞/∞ is not a number, and the only way to see that it settles
// is to watch the window widen until the curve pins itself to 5/2.
function FigRace({dark,col}){
  const pal=P(dark)
  const ref=useRef(null), k=useFigK(ref)
  const[zoom,setZoom]=useState(0)
  const W=360,H=176
  const bg=dark?"#15120e":"#fffdf8"
  const lab=axisLabel(dark)
  const acc=TXT(col,dark)
  // A WINDOW THE READER CAN SAY OUT LOUD. The raw geometric sweep landed on
  // values like 1004.8, which reads as a measurement error rather than a
  // choice; the ends still sit exactly on the 4 and the 1000 the labels name.
  const XMraw=4*Math.pow(250,zoom)
  const XM=XMraw>=100?Math.round(XMraw/50)*50:XMraw>=20?Math.round(XMraw/5)*5:Math.round(XMraw)
  const f=v=>(5*v*v*v-v)/(2*v*v*v+7)
  const Y0=0, Y1=4
  const px=v=>36+(v/XM)*(W-52)
  const py=v=>H-30-((v-Y0)/(Y1-Y0))*(H-52)
  const pts=Array.from({length:170},(_,i)=>{
    const v=XM*(i+0.6)/170
    return `${i?"L":"M"} ${px(v).toFixed(1)},${py(Math.max(Y0,Math.min(Y1,f(v)))).toFixed(1)}`
  }).join(" ")
  const end=f(XM)
  return<div style={{marginTop:"0.9rem",borderRadius:12,overflow:"hidden",
    border:`1.5px solid ${col}45`,background:bg}}>
    <div style={{padding:"0.45rem 0.8rem",borderBottom:`1px solid ${col}28`,
      background:dark?`${col}18`:`${col}0c`,fontFamily:"'DM Mono',monospace",
      fontSize:"0.93rem",fontWeight:800,letterSpacing:"0.08em",
      textTransform:"uppercase",color:acc}}>{tr(<>drag: let x run</>, <>trascina: lascia correre x</>)}</div>
    <div style={{padding:"0.6rem 0.8rem 0.8rem"}}>
      <svg ref={ref} viewBox={`0 0 ${W} ${H}`} role="img"
        aria-label={tr(`The graph of (5x cubed minus x) over (2x cubed plus seven). With x running out to ${XM}, the curve has settled to ${end.toFixed(4)}, against the dashed line at 2.5 that it is heading for.`, `Il grafico di (5x al cubo meno x) su (2x al cubo più sette). Con x arrivata fino a ${XM}, la curva si è assestata su ${end.toFixed(4).replace(".", ",")}, contro la linea tratteggiata a 2,5 verso cui è diretta.`)}
        style={{width:"100%",display:"block"}}>
        <line x1={px(0)} y1={py(Y0)} x2={px(XM)} y2={py(Y0)} stroke={lab} strokeWidth={1.2} opacity={0.6}/>
        <line x1={px(0)} y1={py(Y0)} x2={px(0)} y2={py(Y1)} stroke={lab} strokeWidth={1.2} opacity={0.6}/>
        {[1,2,3].map(t=><text key={t} x={px(0)-7} y={py(t)+4} fontSize={figPx(12,k,12)} textAnchor="end"
          fontFamily="'DM Mono',monospace" fill={lab} {...figHalo(bg)}>{t}</text>)}
        <line x1={px(0)} y1={py(2.5)} x2={px(XM)} y2={py(2.5)} stroke={col} strokeWidth={1.4}
          strokeDasharray="5 5" opacity={0.85}/>
        {/* Beside the axis this label crowded the tick numbers. */}
        <text x={px(XM)-4} y={py(2.5)-8} fontSize={figPx(12.5,k,12.5)} fontWeight={800} textAnchor="end"
          fontFamily="'DM Mono',monospace" fill={acc} {...figHalo(bg)}>5/2</text>
        <path d={pts} fill="none" stroke={acc} strokeWidth={2.4} vectorEffect="non-scaling-stroke"/>
        <text x={W-6} y={H-10} fontSize={figPx(12,k,12)} fontWeight={700} textAnchor="end"
          fontFamily="'DM Mono',monospace" fill={lab} {...figHalo(bg)}>x up to {XM}</text>
        <text x={W-6} y={20} fontSize={figPx(14,k,14)} fontWeight={800} textAnchor="end"
          fontFamily="'DM Mono',monospace" fill={acc} {...figHalo(bg)}>f = {end.toFixed(4)}</text>
      </svg>
      <div style={{marginTop:"0.5rem"}}>
        <NumberDrag dark={dark} value={zoom} onChange={setZoom} min={0} max={1} step={0.01}
          color={col} leftLabel="x→4" rightLabel="x→1000" ariaLabel={tr("how far x runs", "fin dove corre x")}
          valueText={tr(`x runs out to ${XM}`, `x corre fino a ${XM}`)}/>
      </div>
      <div style={{marginTop:"0.5rem",fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
        color:pal.ink,lineHeight:1.62}}>{tr(<>
        Top and bottom both run away to infinity, and the ratio between them walks calmly to 5/2
        and stays there. Nothing was assumed away: the small terms were driven to nothing.
      </>, <>Numeratore e denominatore scappano entrambi all'infinito, e il rapporto tra loro cammina tranquillo fino a 5/2 e resta lì. Niente è stato eliminato per ipotesi: i termini piccoli sono stati portati a niente.</>)}</div>
    </div>
  </div>
}

function Lim_S2({next, dark}) {
  const pal = P(dark)
  // The first card opens on arrival. Collapsed, every row showed a label, a
  // symptom pill and one line of "when to use it", and the actual argument
  // sat behind a tap with nothing promising it was there, so the whole slide
  // read as four recipes to memorise. One card open is the promise: the
  // reader can see that a move comes with a reason, and goes looking for the
  // other three.

  const [ans, setAns] = useState(null)
  // The three diagnoses that open the four moves; see the note on that card.
  const [diag, setDiag] = useState({})
  const diagDone = diag.a==="a number" && diag.b==="0/0" && diag.c==="∞/∞"
  const ok = ans

  // Pi had nothing to say on the slide that teaches the four moves of the
  // whole chapter. Now a wrong diagnosis gets a real hand on the first
  // miss, because the question is a diagnosis and a second blind guess
  // teaches nothing.
  const pi = useCoachCompanion({
    dark,
    wrongThreshold: 1,
    enabled: !ans,
  })

  // openMove and its `picked` state went with the accordion. The coach
  // lines the four cards carried are spoken once each as the reader reaches
  // them instead of on a tap that no longer exists.

  useEffect(()=>{ return piPresence("exploring",7000) },[])

  // Each `why` as a single five-to-seven line paragraph is flat, uniform
  // text, and that is where this slide’s real content gets buried. Each one
  // is split into the sentence that carries the argument, `lead`, rendered as
  // a hero line in the technique’s own colour, and the sentences that support
  // it, `rest`, demoted underneath. Same words, readable at a glance.
  const techniques = [
    {key:"sub",    label:tr("Direct substitution", "Sostituzione diretta"),  col:pal.warm,
     // Not "if f(a) is defined, you are done", which the continuity slide
     // spends a whole playground disproving: a function can have f(a)
     // defined, have a limit, and still not be heading where it sits. What
     // substitution licenses is the formula evaluating, so that is what this
     // says.
     trigger:tr("no symptom yet", "ancora nessun sintomo"),
     effect:{from:"f(x)", to:"f(a)", verb:tr("read it off", "leggilo e basta")},
     // The failing example is the one the very next card solves, which makes
     // the list read as a chain, substitution refusing and factoring taking
     // over, rather than as two unrelated demonstrations. An example whose
     // limit does not exist at all would leave "try next" pointing at
     // nothing.
     steps:[
       {t:"lim(x→3) x² + 1",       r:"= 3² + 1 = 10 ✓"},
       {t:"lim(x→2) (x²−4)/(x−2)", r:tr("= 0/0 ✗  (try next)", "= 0/0 ✗  (prova la successiva)")},
     ],
     lead:tr("For an ordinary, unbroken function, where f sits at a and where f is heading as x→a are the same place.", "Per una funzione normale, senza interruzioni, dove sta f in a e dove è diretta f quando x→a sono lo stesso posto."),
     rest:[
       tr("It only breaks when substitution hands you something like 0/0, which is f telling you it is not unbroken there.", "Si rompe solo quando la sostituzione ti dà qualcosa come 0/0, che è f che ti dice che lì non è senza interruzioni."),
     ]},
    {key:"factor", label:tr("Factoring", "Scomposizione"),            col:pal.sage, fig:"hole",
     trigger:tr("0/0, polynomials only", "0/0, solo polinomi"),
     effect:{from:"(x²−4)/(x−2)", to:"x + 2", verb:tr("cancel the shared factor", "semplifica il fattore comune")},
     piLine:tr("The factor you cancel is the thing that was broken. Nothing else in that line had anything wrong with it.", "Il fattore che semplifichi è la cosa che era rotta. Nient'altro in quella riga aveva qualcosa che non andava."),
     steps:[
       {t:"lim(x→2) (x²−4)/(x−2)",          r:"= (x+2)(x−2)/(x−2)"},
       {t:"cancel (x−2):",                    r:"= lim(x→2) x+2 = 4 ✓"},
     ],
     lead:tr("A limit only ever asks what happens as x approaches 2, it never looks at x=2 itself.", "Un limite chiede solo che cosa succede quando x si avvicina a 2, non guarda mai x=2 stesso."),
     rest:[
       tr("For every OTHER value of x, (x−2)/(x−2) really does equal 1, no trick involved, so (x+2)(x−2)/(x−2) really does equal x+2 everywhere the limit is watching. The 0/0 was never the function breaking, it was a removable disguise over a perfectly good value.", "Per ogni ALTRO valore di x, (x−2)/(x−2) vale davvero 1, senza trucchi, quindi (x+2)(x−2)/(x−2) vale davvero x+2 ovunque il limite stia guardando. Lo 0/0 non è mai stato la funzione che si rompe, era un travestimento rimovibile sopra un valore perfettamente buono."),
     ]},
    {key:"conj",   label:tr("Conjugate", "Coniugato"),            col:pal.sand,
     trigger:tr("0/0 with a root in it", "0/0 con dentro una radice"),
     effect:{from:"√(x+1) − 1", to:"x", verb:tr("multiply by a disguised 1", "moltiplica per un 1 travestito")},
     steps:[
       {t:"lim(x→0) (√(x+1) − 1) / x",      r:"× (√(x+1)+1)/(√(x+1)+1)"},
       {t:"numerator: (x+1) − 1 = x",         r:"→ x / (x·(√(x+1)+1))"},
       {t:"cancel x:",                         r:"= 1/(√1+1) = 1/2 ✓"},
     ],
     lead:tr("(√(x+1)+1)/(√(x+1)+1) is just a disguised version of 1, so multiplying by it can’t change the limit’s value.", "(√(x+1)+1)/(√(x+1)+1) è solo una versione travestita di 1, quindi moltiplicare per esso non può cambiare il valore del limite."),
     rest:[
       tr("It is chosen deliberately: (a−1)(a+1)=a²−1 is the identity that erases square roots, so pairing √(x+1)−1 with its conjugate turns the numerator into the plain polynomial x, and from there you cancel exactly as in factoring.", "È scelto apposta: (a−1)(a+1)=a²−1 è l'identità che cancella le radici quadrate, quindi accoppiare √(x+1)−1 con il suo coniugato trasforma il numeratore nel semplice polinomio x, e da lì semplifichi esattamente come nella scomposizione."),
     ]},
    // A DIFFERENT EXAMPLE FROM THE ONE THE INFINITY SLIDE USES. This entry
    // used to run (3x²+2x)/(x²−1) with the divide-by-x² move spelled out,
    // which is the same rule, the same expression and the same divisor the
    // later slide opens with and derives in full. Here it is one worked case
    // of a symptom in a taxonomy; there it is the slide's subject. Two
    // different fractions, and this entry says plainly that the real
    // treatment is still to come.
    {key:"inf",    label:tr("Limits at infinity", "Limiti all'infinito"),   col:"#7b5ea7", fig:"race",
     trigger:"x → ∞, or ∞/∞",
     effect:{from:"(5x³−x)/(2x³+7)", to:"(5 − 1/x²)/(2 + 7/x³)", verb:tr("divide top and bottom by x³", "dividi numeratore e denominatore per x³")},
     piLine:tr("Infinity over infinity is not a number, it is a race. Dividing by the fastest term tells you who wins.", "Infinito su infinito non è un numero, è una gara. Dividere per il termine più veloce ti dice chi vince."),
     steps:[
       {t:"lim(x→∞) (5x³−x) / (2x³+7)",     r:tr("÷ x³ top and bottom", "÷ x³ sopra e sotto")},
       {t:"= (5 − 1/x²) / (2 + 7/x³)",       r:"as x→∞: 1/x²→0, 7/x³→0"},
       {t:"result:",                           r:"= 5/2 ✓"},
     ],
     lead:tr("Dividing top and bottom by the same thing (x³) never changes the fraction’s value, it just rewrites it.", "Dividere numeratore e denominatore per la stessa cosa (x³) non cambia mai il valore della frazione, la riscrive soltanto."),
     rest:[
       tr("Once written this way, 1/x² and 7/x³ are ordinary fractions with an exploding denominator, so as x→∞ they are driven down to 0 rather than assumed away, and 5 and 2, the only terms that never depended on x, are what survives. Races where the degrees differ are taken up properly later on.", "Scritti così, 1/x² e 7/x³ sono frazioni normali con un denominatore che esplode, quindi quando x→∞ vengono portati a 0 invece di essere eliminati per ipotesi, e 5 e 2, gli unici termini che non hanno mai dipeso da x, sono quello che sopravvive. Le gare in cui i gradi sono diversi si affrontano come si deve più avanti."),
     ]},
  ]

  return <>
    <CoachTakeover {...pi.takeoverProps}/>
    <SlideIntro dark={dark} beats={[
      { mood:"exploring", eyebrow:"Coach Pi",
        text:tr("0/0 is not a failure. It is a question: both halves are heading to zero, and the answer is whichever gets there faster.", "0/0 non è un fallimento. È una domanda: entrambe le metà vanno verso zero, e la risposta è chi ci arriva più in fretta.") },
    ]}/>
    {/* A route: one beat at a time, the way on says where it goes, and
        nothing the reader has not reached yet sits below them. */}
    {/* THE SLIDE WAS A ROUTE AND IS NOW A PAGE. It ran through `Path`, the
        shared component that shows one beat at a time and takes the
        previous one off the screen when you press the way on. Simone,
        pointing at Combinatorics: "fai cliccare dei tasti come continue per
        poi far ricomparire una nuova cosa sulla stessa slide con sopra
        delle scritte, non e bello ne ordinato ... a questo punto allora li
        fai apparire direttamente sotto dopo aver finito". Combinatorics
        stacks: a slide is one page that grows downward and the only
        Continue is the one that leaves it. So the beats are stretches of
        one page now, and the way-on labels, which were the only words the
        route contributed, became the eyebrows of the stretches they used
        to introduce. `Path` itself is untouched and still in use by eleven
        other chapters. */}
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={pal.sand}>{tr(<>The Solving Toolkit</>, <>La cassetta degli attrezzi</>)}</SlideEyebrow>
      {/* THE SAME CLAIM OPENED THIS SLIDE THREE TIMES. "Most limits look
          hard, almost none of them are", then the heading "four moves, and
          most limits fall to one of them", then a lead saying working one
          out is a much smaller job than it looks. The heading makes the
          claim and the lead says what the four moves cost you, which is one
          substitution. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
        color:pal.ink,marginBottom:"0.5rem"}}>{tr(<>
        Nobody picks a method here.
      </>, <>Qui nessuno sceglie un metodo.</>)}</div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.98rem,8.3vw,2.76rem)",fontWeight:800,letterSpacing:"-0.015em",
        color:pal.warmT,lineHeight:1.18,marginBottom:"0.5rem"}}>{tr(<>
        Four moves, and most limits fall to one of them.
      </>, <>Quattro mosse, e la maggior parte dei limiti cede a una di loro.</>)}</div>
      {/* THE THREAD: opens from what the last slide left behind. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.24rem,4vw,1.34rem)",
        fontWeight:500,color:pal.ink,lineHeight:1.6,
        marginTop:"0.75rem",marginBottom:"1rem",
        padding:"0.85rem 1rem",borderRadius:14,
        borderLeft:`5px solid ${pal.sand}`,
        background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>{tr(<>
        You can say what a limit means now. Working one out is a different job, and a smaller
        one: you substitute once, and <b style={{color:pal.sandT,fontWeight:800}}>the way it fails tells you which of the four it
        wanted</b>.
      </>, <>Adesso sai dire che cosa vuol dire un limite. Calcolarne uno è un altro lavoro, e più piccolo: sostituisci una volta, e <b style={{color:pal.sandT,fontWeight:800}}>il modo in cui fallisce ti dice quale delle quattro voleva</b>.</>)}</div>
    </motion.div>

    {/* THE SLIDE'S REAL SUBJECT, WHICH USED TO BE A CLAUSE IN A PARAGRAPH.
        "Try them in order, the first one that works is your answer" is a
        procedure, and a procedure handed to a reader who does not know what
        the four moves are FOR turns them into four recipes to memorise.
        Nobody tries them in order in practice: you substitute once, and the
        way substitution fails names the move. That is a diagnosis, it is one
        idea instead of four, and it is what the list below is sorted by, so
        it is drawn before the list rather than described after it. */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.16,duration:0.4}}
      className="kaus-cardx" style={{border:`2px solid ${pal.sage}`,borderRadius:12,padding:"0.95rem 1.1rem",
        background:dark?"rgba(74,128,112,0.10)":"rgba(45,90,78,0.11)",marginBottom:"0.9rem"}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
        letterSpacing:"0.12em",textTransform:"uppercase",color:pal.sageT,marginBottom:"0.5rem"}}>{tr(<>
        You never guess which move
      </>, <>Non indovini mai quale mossa</>)}</div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,
        color:pal.ink,lineHeight:1.5,marginBottom:"0.75rem"}}>{tr(<>
        Substitute once. What comes back is a symptom, and the symptom names the move.
      </>, <>Sostituisci una volta. Quello che torna è un sintomo, e il sintomo dà il nome alla mossa.</>)}</div>
      {/* THE MORAL OF A STORY THE READER HAS NOT HEARD YET. Two paragraphs
          sat here, and both are said again further down where they are
          earned: "each move rewrites f into something that agrees with it
          everywhere the limit is looking" is the KeyIdea at the foot of the
          slide, which arrives AFTER the four moves and can therefore mean
          something; the justification for it, that a limit never evaluates
          a, is made concretely with numbers inside the factoring block; and
          the reason substitution goes first is the substitution block's own
          "why this actually works". Spending all three here cost the reader
          seventy words of abstraction before a single move had been shown.
          What is left is the one sentence this card exists to say, above
          the table that acts on it. */}
      {/* 170px, not 210: at 210 the three symptoms fall 2 + 1 and the
          diagnosis stops reading as one row of three choices. */}
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(170px,100%),1fr))",
        gap:"0.5rem"}}>
        {[
          {sym:"a number",      col:pal.warm, say:tr("A number, and f unbroken at a. That is the limit.", "Un numero, e f senza interruzioni in a. Questo è il limite."), pick:"sub"},
          {sym:"0/0",           col:pal.sage, say:tr("Rewrite. Factor, or conjugate if a root is in the way.", "Riscrivi. Scomponi, o usa il coniugato se c'è di mezzo una radice."), pick:"factor"},
          {sym:"∞/∞",           col:"#7b5ea7",say:tr("Divide by the fastest-growing term.", "Dividi per il termine che cresce più in fretta."),      pick:"inf"},
        ].map(({sym,col,say})=>(
          /* These were buttons that scrolled an accordion open. The four
             moves are open now, so the tiles are what they always read as:
             a colour key. The hue on each symptom is the hue of the card it
             sends you to, which is the mapping the reader needs and the one
             a tap was being asked to carry. */
          <div key={sym}
            style={{textAlign:"left",borderRadius:12,padding:"0.6rem 0.75rem",
              borderLeft:`5px solid ${col}`,border:`1.5px solid ${col}`,borderLeftWidth:5,
              background:dark?`${col}14`:`${col}09`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:800,
              color:TXT(col, dark),marginBottom:"0.2rem"}}>{sym==="a number"?tr(sym, "un numero"):sym}</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
              lineHeight:1.5}}>{say}</div>
          </div>
        ))}
      </div>
    </motion.div>

    {/* THE HEAVIEST PAGE IN THE CHAPTER, AND NOTHING TO DO ON IT. Four
        complete moves, each with its worked lines, its figure and its "why
        this actually works", all rendered at once: eight hundred and
        seventy painted words on arrival, which is Simone's complaint about
        the quadratic playground in its purest form. The diagnosis above is
        the whole skill of this slide and it takes three taps to use, so it
        is used here, on three limits the reader has not seen. The four
        moves then arrive underneath, by themselves, as the answer to what
        they have just diagnosed. */}
    {/* THE CARD ABOVE IS ALREADY HEADED "YOU NEVER GUESS WHICH MOVE" and
        says, under it, to substitute once and read the symptom. This card's
        own heading repeated that instruction almost word for word before
        asking for it. It names the exercise instead. */}
    <div className="kaus-cardx" style={{borderRadius:12,padding:"0.95rem 1.1rem",marginBottom:"0.9rem",
      border:`2px solid ${pal.warm}`,background:dark?`${pal.warm}12`:`${pal.warm}08`}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
        letterSpacing:"0.1em",textTransform:"uppercase",color:pal.warmT,
        marginBottom:"0.45rem"}}>{tr(<>three of them, in your head</>, <>tre di loro, a mente</>)}</div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
        lineHeight:1.7,marginBottom:"0.7rem"}}>{tr(<>
        Put the number in and say what comes back. That is the diagnosis, and it decides
        everything that follows.
      </>, <>Metti dentro il numero e di' che cosa torna. Quella è la diagnosi, e decide tutto quello che segue.</>)}</div>
      <div style={{display:"flex",flexDirection:"column",gap:"0.55rem"}}>
        {/* THREE ROWS, THREE IDENTICAL SETS OF BUTTONS. A reader moving by
            tab hears "a number, zero over zero, infinity over infinity"
            three times over with nothing saying which limit is being
            answered: the expression is directly above each row, which
            settles it on screen and nowhere else. `say` is that expression
            in words, and it names the row's group of buttons. */}
        {[
          {ex:<>{tr(<>lim<sub style={{fontSize:"0.68em"}}>x→3</sub> (x²+1)/(x−1)</>, <>lim<sub style={{fontSize:"0.68em"}}>x→3</sub> (x²+1)/(x−1)</>)}</>, key:"a", ans:"a number",
           say:tr("the limit of x squared plus 1, over x minus 1, as x goes to 3", "il limite di x al quadrato più 1, su x meno 1, per x che va a 3"),
           why:tr("3 gives 10/2 = 5. Nothing broke, so that is the limit: no rewrite needed.", "3 dà 10/2 = 5. Non si è rotto niente, quindi quello è il limite: non serve riscrivere.")},
          {ex:<>{tr(<>lim<sub style={{fontSize:"0.68em"}}>x→2</sub> (x²−4)/(x−2)</>, <>lim<sub style={{fontSize:"0.68em"}}>x→2</sub> (x²−4)/(x−2)</>)}</>, key:"b", ans:"0/0",
           say:tr("the limit of x squared minus 4, over x minus 2, as x goes to 2", "il limite di x al quadrato meno 4, su x meno 2, per x che va a 2"),
           why:tr("Both top and bottom hit 0 at x = 2. That is not an answer, it is the signal to rewrite.", "Numeratore e denominatore arrivano entrambi a 0 in x = 2. Non è una risposta, è il segnale per riscrivere.")},
          {ex:<>{tr(<>lim<sub style={{fontSize:"0.68em"}}>x→∞</sub> (5x³−x)/(2x³+7)</>, <>lim<sub style={{fontSize:"0.68em"}}>x→∞</sub> (5x³−x)/(2x³+7)</>)}</>, key:"c", ans:"∞/∞",
           say:tr("the limit of 5x cubed minus x, over 2x cubed plus 7, as x grows without bound", "il limite di 5x al cubo meno x, su 2x al cubo più 7, per x che cresce senza limiti"),
           why:tr("Top and bottom both run away. The ratio can still settle, and the move is to divide by the fastest-growing term.", "Numeratore e denominatore scappano via entrambi. Il rapporto può comunque assestarsi, e la mossa è dividere per il termine che cresce più in fretta.")},
        ].map(({ex,key,ans,say,why})=>{
          const mine=diag[key], settled=mine===ans
          const col=ans==="a number"?pal.warm:ans==="0/0"?pal.sage:"#7b5ea7"
          return(
            <div key={key} style={{borderRadius:12,padding:"0.7rem 0.9rem",
              border:`1.5px solid ${settled?col:pal.bdr}`,
              background:settled?(dark?`${col}14`:`${col}09`):(dark?"rgba(255,255,255,0.03)":"rgba(0,0,0,0.02)"),
              transition:"border-color 0.3s,background 0.3s"}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.4rem",fontWeight:800,
                color:TXT(settled?col:pal.ink, dark),marginBottom:"0.45rem"}}>{ex}</div>
              {settled ? (
                <motion.div initial={{opacity:0,y:4}} animate={{opacity:1,y:0}}
                  style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
                    lineHeight:1.6}}>
                  <b style={{fontFamily:"'DM Mono',monospace",color:TXT(col, dark)}}>{ans==="a number"?tr(ans, "un numero"):ans}</b>, {why}
                </motion.div>
              ) : (
                <div role="group" aria-label={say}
                  style={{display:"flex",gap:"0.35rem",flexWrap:"wrap"}}>
                  {["a number","0/0","∞/∞"].map(o=>{
                    const wrong=mine===o
                    return(
                      <motion.button key={o}
                        onClick={()=>{setDiag(d=>({...d,[key]:o}));playSound(o===ans?"discover":"wrong")}}
                        // "0/0" and "∞/∞" are symbols, and a screen reader
                        // gets nothing usable out of either, so each option
                        // carries the words.
                        aria-label={o==="0/0"?tr("zero over zero", "zero su zero"):o==="∞/∞"?tr("infinity over infinity", "infinito su infinito"):o==="a number"?tr(o, "un numero"):o}
                        animate={wrong?{x:[0,-6,6,-4,4,0]}:{x:0}}
                        transition={{x:{duration:0.4}}}
                        whileHover={{y:-1}} whileTap={{scale:0.96}}
                        style={{padding:"0.4rem 0.85rem",borderRadius:9,cursor:"pointer",
                          fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:800,
                          border:`1.5px solid ${wrong?"#A32D2D":pal.bdr}`,
                          background:wrong?(dark?"rgba(163,45,45,0.2)":"rgba(163,45,45,0.1)")
                            :(dark?"rgba(255,255,255,0.05)":"#fff"),
                          color:TXT(wrong?"#A32D2D":pal.ink, dark)}}>{o==="a number"?tr(o, "un numero"):o}</motion.button>
                    )
                  })}
                </div>
              )}
            </div>
          )
        })}
      </div>
      {!diagDone&&<div style={{marginTop:"0.7rem",fontFamily:"'Fraunces',serif",
        fontSize:"1.2rem",color:pal.ink2,lineHeight:1.6}}>{tr(<>
        Call all three and the four moves open underneath, worked lines and all.
      </>, <>Dille tutte e tre e sotto si aprono le quattro mosse, con i passaggi svolti.</>)}</div>}
    </div>

    {/* THE SAME SENTENCE WAS PRINTED TWICE, FOUR PIXELS APART: the eyebrow
        said "tap each move and see why it works" and the pill under it said
        "tap a move to see why it works". Neither is needed any more, because
        nothing is behind a tap: the four moves are open. A card that hides
        its own worked example and its own reason behind "▸ 2 worked lines,
        and why it works" is a slide teaching nothing until it is poked, and
        this chapter’s longest slide was four of them in a row. */}
    {diagDone&&<>
    <div style={{marginTop:"1.9rem",marginBottom:"0.6rem"}}>
      <SlideEyebrow dark={dark} color={pal.sand}>{tr(<>The four moves, and why each one is allowed</>, <>Le quattro mosse, e perché ognuna è permessa</>)}</SlideEyebrow>
    </div>

    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.2,duration:0.4}}
      style={{marginBottom:"0.9rem",display:"flex",flexDirection:"column",gap:"0.45rem"}}>
      {techniques.map(({key,label,col,trigger,steps,lead,rest,effect,piLine,fig},i)=>(
        <motion.div key={key}
          initial={{opacity:0,x:-12}} animate={{opacity:1,x:0}}
          transition={{delay:0.3+i*0.07,duration:0.3}}
          style={{textAlign:"left",borderRadius:12,
            border:`2px solid ${col}`,
            background:dark?`${col}14`:`${col}09`,
            boxShadow:dark?"none":`0 2px 12px ${col}18`,
            padding:0,overflow:"hidden"}}>
          <div style={{padding:"0.75rem 1rem",display:"flex",
            alignItems:"center",gap:"0.8rem"}}>
            <div style={{width:4,alignSelf:"stretch",borderRadius:2,
              background:col,flexShrink:0}}/>
            <div style={{flex:1,minWidth:0}}>
              <div style={{display:"flex",alignItems:"center",gap:"0.55rem",
                flexWrap:"wrap",marginBottom:"0.12rem"}}>
                <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",
                  color:TXT(col, dark),fontWeight:800}}>
                  {label}
                </span>
                {/* The symptom that sends you here, in the move’s own
                    colour, so the list can be read as a decision table by
                    glance instead of by sentence. */}
                {/* The symptom is the concept this card teaches, and the
                    question below asks the reader to read one back, so it is
                    not set at 0.8rem, the smallest text in the list it is
                    supposed to let you scan. */}
                <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
                  letterSpacing:"0.05em",color:TXT(col, dark),
                  border:`1.5px solid ${col}88`,borderRadius:20,padding:"0.18rem 0.6rem"}}>
                  {trigger}
                </span>
              </div>
              {/* A row that says only WHEN to reach for a move teaches
                  nothing about the move. The before -> after says what it
                  does to the expression, which is the one thing that
                  separates the four from each other, and it is readable
                  without opening anything. */}
              {effect&&(
                <div style={{display:"flex",alignItems:"center",gap:"0.5rem",flexWrap:"wrap",
                  marginTop:"0.45rem"}}>
                  <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",
                    color:pal.ink,fontWeight:700}}>{effect.from}</span>
                  <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",
                    color:TXT(col, dark),fontWeight:800}}>→</span>
                  <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",
                    color:TXT(col, dark),fontWeight:800}}>{effect.to}</span>
                  <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.12rem",
                    color:pal.ink2,fontStyle:"italic"}}>{effect.verb}</span>
                </div>
              )}
              {/* Without this the expansion is invisible and the four
                  arguments underneath go unread. */}

            </div>
          </div>
          {/* THREE TINTS AND FOUR BORDERS AROUND ONE SENTENCE. Simone:
                "rendi più chiara anche la grafica, nel senso di più
                pulita." Measured on the live page, a sentence in the "why
                this works" box sat inside five nested painted surfaces:
                the slide card, this move card, this body panel, the why
                box, and the bullet. Combinatorics, the module Simone
                approves of, never goes past three.
                The body carried a tint of the same hue the card is already
                tinted with, which buys nothing but another edge, so it is
                a plain area under a hairline now. */}
          {(
            <motion.div initial={{opacity:0}} animate={{opacity:1}}
              style={{padding:"0.9rem 1rem 1rem 1.4rem",
                borderTop:`1px solid ${col}33`}}>
              <div style={{display:"flex",flexDirection:"column",gap:"0.35rem"}}>
                {/* TWO COLUMNS WITH A NOWRAP RIGHT-HAND SIDE overflowed the
                    card by 66px at 360, cutting "= 3² + 1 = 10 ✓" off at the
                    edge. It never showed while these cards were collapsed;
                    opening them exposed it. The pair stacks on a narrow
                    screen, with the result left-aligned under its own line
                    rather than pushed off the page. */}
                {steps.map(({t,r},si)=>(
                  <div key={si} style={{display:"flex",flexWrap:"wrap",
                    justifyContent:"space-between",
                    gap:"0.15rem 1rem",alignItems:"baseline",
                    paddingLeft:"0.8rem",
                    borderLeft:`2px solid ${col}44`}}>
                    <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
                      color:pal.ink,lineHeight:1.6,minWidth:0,
                      overflowWrap:"anywhere"}}>{t}</div>
                    <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
                      color:TXT(col, dark),fontWeight:700,lineHeight:1.6,
                      minWidth:0,overflowWrap:"anywhere"}}>{r}</div>
                  </div>
                ))}
              </div>
              {/* The thing the move does, drawn, between the worked chain
                  and the argument for why it is allowed. */}
              {fig==="hole"&&<FigHole dark={dark} col={col}/>}
              {fig==="race"&&<FigRace dark={dark} col={col}/>}
              {lead&&(
                <div style={{marginTop:"0.9rem",paddingLeft:"0.9rem",
                  borderLeft:`3px solid ${col}`}}>
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
                    color:TXT(col, dark),fontWeight:700,textTransform:"uppercase",letterSpacing:"0.1em",
                    marginBottom:"0.4rem"}}>{tr(<>Why this actually works</>, <>Perché funziona davvero</>)}</div>
                  {/* The argument sentence is the hero; the two sentences
                      that back it up are demoted a size and a shade, so the
                      block has relief instead of being a uniform wall. */}
                  <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,
                    color:pal.ink,lineHeight:1.55,marginBottom:"0.55rem"}}>{lead}</div>
                  {rest.map((r,ri)=>(
                    <div key={ri} style={{display:"flex",gap:"0.6rem",alignItems:"flex-start",
                      marginTop:ri?"0.45rem":0}}>
                      <div style={{width:6,height:6,borderRadius:"50%",background:col,
                        flexShrink:0,marginTop:"0.62rem",opacity:0.8}}/>
                      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
                        color:pal.ink2,lineHeight:1.7}}>{r}</div>
                    </div>
                  ))}
                </div>
              )}
              {/* The line the card used to speak on being tapped. The tap is
                  gone, so it is spoken as the card comes into view, which is
                  when the reader is reading it anyway. */}
              {piLine && (
                <div style={{marginTop:"0.75rem"}}>
                  <Coach mood="exploring" message={piLine} size={34} showBubble
                    autoSpeak speakOnVisible dark={dark}/>
                </div>
              )}
            </motion.div>
          )}
        </motion.div>
      ))}
    </motion.div>

    {/* The eyebrow said "One rule behind all four" and the card eight
        pixels below it said "ONE RULE BEHIND ALL FOUR". One of them goes. */}
    <div style={{marginTop:"1.9rem"}}/>
    {/* Four moves presented as four separate recipes is a procedure to
        memorise, and the two results that make all four legal, the limit laws
        and the rewrite principle, would otherwise appear nowhere on screen.
        They are one idea, so they get one card: every move rewrites f into
        something that agrees with it where the limit looks and whose pieces
        have limits already known, and the laws below combine those pieces.
        Nothing to memorise; the symptom picks the rewrite. */}
    {/* "NO FIFTH REWRITE" HAD ITS MIDDLE WORD SHOUTED. One word in capitals
        inside a sentence reads as an uppercase transform left on a span, and
        the word carries no emphasis the sentence needs. */}
    <KeyIdea dark={dark} col={pal.sage} kicker={tr("One rule behind all four", "Una sola regola dietro tutte e quattro")}
      reach={<>{tr(<>There is no fifth rewrite waiting to be remembered. The two tools still ahead, L’Hôpital and the squeeze, do not rewrite f at all.</>, <>Non c'è una quinta riscrittura che aspetta di essere ricordata. I due strumenti che restano, de l'Hôpital e il confronto, non riscrivono affatto f.</>)}</>}>{tr(<>
      Every move here does the same job:{" "}
      <span style={{color:pal.sageT}}>rewrite f into something that agrees with it everywhere the limit is looking</span>,
      and whose pieces each have a limit you already know.
      </>, <>Ogni mossa qui ha lo stesso scopo: <span style={{color:pal.sageT}}>riscrivere f in qualcosa che coincide con lei ovunque il limite stia guardando</span>, e i cui pezzi hanno ciascuno un limite che conosci già.</>)}<div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
        lineHeight:1.7,fontWeight:400,marginTop:"0.5rem",marginBottom:"0.9rem"}}>
        {/* THREE CARDS UNDER A PROMISE OF FOUR. The row below is the sum,
            the product and the quotient; subtraction is a sum with a minus
            sign in it and has never had a card of its own here. So the
            sentence names the subject instead of counting it. */}{tr(<>
        The rewrite is the creative part. Combining the pieces afterwards is mechanical,
        because limits pass straight through arithmetic:
      </>, <>La riscrittura è la parte creativa. Combinare i pezzi dopo è meccanico, perché i limiti passano dritti attraverso l'aritmetica:</>)}</div>
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(196px, 100%), 1fr))",gap:"0.5rem"}}>
        {/* EACH ONE BROKE WITH A LONE "g" ON THE SECOND LINE, three times in
            a row, which inverts what the row says for as long as it takes to
            read the next line. Split at the = so each side is whole. */}
        {[
          {lhs:<>{tr(<>lim (f + g)</>, <>lim (f + g)</>)}</>, rhs:<>{tr(<>= lim f + lim g</>, <>= lim f + lim g</>)}</>, note:tr("sums split", "le somme si separano"), c:pal.warm},
          {lhs:<>{tr(<>lim (f · g)</>, <>lim (f · g)</>)}</>, rhs:<>{tr(<>= lim f · lim g</>, <>= lim f · lim g</>)}</>, note:tr("products split", "i prodotti si separano"), c:pal.sage},
          {lhs:<>{tr(<>lim (f / g)</>, <>lim (f / g)</>)}</>, rhs:<>{tr(<>= lim f / lim g</>, <>= lim f / lim g</>)}</>, note:tr("only if lim g ≠ 0", "solo se lim g ≠ 0"), c:pal.sand},
        ].map(({lhs,rhs,note,c})=>(
          <div key={note} style={{borderRadius:12,padding:"0.62rem 0.75rem",textAlign:"center",
            border:`1.5px solid ${c}`,background:dark?`${c}12`:`${c}08`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:800,
              color:TXT(c, dark),lineHeight:1.4}}>
              <span style={{display:"block",whiteSpace:"nowrap"}}>{lhs}</span>
              <span style={{display:"block",whiteSpace:"nowrap"}}>{rhs}</span>
            </div>
            {/* "only if lim g ≠ 0" is the hypothesis of the quotient law and
                the reason 0/0 stops you, which the paragraph right below
                leans on, so it is not set as a caption at 0.88rem. */}
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",color:pal.ink2,
              fontWeight:700,marginTop:"0.24rem"}}>{note}</div>
          </div>
        ))}
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
        lineHeight:1.7,fontWeight:400,marginTop:"0.7rem"}}>{tr(<>
        Each law needs both pieces to have limits of their own. That single condition is
        why <b style={{color:pal.warmT}}>0/0</b> stops you: the quotient law has nothing to say
        when the bottom heads for 0, so you rewrite until it does.
      </>, <>Ogni regola vuole che entrambi i pezzi abbiano un limite proprio. Quella sola condizione è il motivo per cui <b style={{color:pal.warmT}}>0/0</b> ti ferma: la regola del quoziente non ha niente da dire quando il denominatore va verso 0, quindi riscrivi finché non ce l'ha.</>)}</div>
    </KeyIdea>

    {/* The prompt marks the given expression and the asked-for thing, the
        label names the subject instead of defaulting, Pi carries a real
        diagnostic, and the explanation ends on a transferable line rather
        than on this one example’s answer. */}
    </>}

    {/* Flavour `prove`: the slide prints a symptom pill on each of the
        four moves, and naming the pill was a lookup. This asks the reader to
        say WHY the two 0/0s need different rewrites, which no pill states. */}
    {/* The tip names why the four are hard to separate, without
        substituting and announcing 0/0 or pointing at the numerator, which
        between them leave nothing to decide and repeat the hint in substance.
        The four options are kept parallel in length: one running to nine
        words beside three of one or two makes the correct answer the longest
        box on screen before anybody reads it. */}
    <MCQ dark={dark} topic={tr("Reading the symptom", "Leggere il sintomo")} accent={pal.sand}
      flavour="prove"
      coachTip={tr("Both expressions show the same symptom, so the symptom is not what separates them. Something else does.", "Le due espressioni mostrano lo stesso sintomo, quindi il sintomo non è ciò che le separa. Le separa qualcos'altro.")}
      q={<>{tr(<>Two 0/0s, and one rewrite that works on only one of them.{" "}
        <span style={{fontFamily:"'DM Mono',monospace",fontSize:"2rem",fontWeight:800,color:pal.warmT,
          display:"inline-block",padding:"0 0.15em"}}>lim<sub style={{fontSize:"0.68em"}}>x→0</sub> (√(x+4) − 2)/x</span>{" "}
        gives 0/0, and so does lim<sub style={{fontSize:"0.68em"}}>x→2</sub> (x²−4)/(x−2).
        Both get rewritten, and only one of them can be factored.{" "}
        <b style={{color:pal.sandT}}>What makes factoring useless on this one?</b></>, <>Due 0/0, e una riscrittura che funziona solo su uno dei due. <span style={{fontFamily:"'DM Mono',monospace",fontSize:"2rem",fontWeight:800,color:pal.warmT,
          display:"inline-block",padding:"0 0.15em"}}>lim<sub style={{fontSize:"0.68em"}}>x→0</sub> (√(x+4) − 2)/x</span> dà 0/0, e così lim<sub style={{fontSize:"0.68em"}}>x→2</sub> (x²−4)/(x−2). Vanno riscritti entrambi, e solo uno si può scomporre. <b style={{color:pal.sandT}}>Che cosa rende inutile la scomposizione su questo?</b></>)}</>}
      hint={[
        <>{tr(<>Factoring works by finding the same bracket on the top and on the bottom and cancelling it. Ask what the bottom of this one actually is.</>, <>La scomposizione funziona trovando la stessa parentesi sopra e sotto e semplificandola. Chiediti che cos'è davvero il denominatore di questo.</>)}</>,
        <>{tr(<>The bottom is x. So the question is whether the top can be written as x times something, and a square root is not a polynomial at all.</>, <>Il denominatore è x. Quindi la domanda è se il numeratore si può scrivere come x per qualcosa, e una radice quadrata non è affatto un polinomio.</>)}</>,
      ]}
      options={[
        tr("The numerator is not a polynomial, so there is no bracket to cancel against x", "Il numeratore non è un polinomio, quindi non c'è nessuna parentesi da semplificare con x"),
        tr("The point is 0 rather than 2, and factoring only works away from the origin", "Il punto è 0 invece di 2, e la scomposizione funziona solo lontano dall'origine"),
        tr("The degree of the numerator is too low for it to factor", "Il grado del numeratore è troppo basso perché si scomponga"),
        tr("The numerator is negative near 0, and factoring needs positive terms", "Il numeratore è negativo vicino a 0, e la scomposizione vuole termini positivi"),
      ]}
      correct={0}
      wrongNotes={[
        null,
        tr("Where the point sits makes no difference to whether a numerator factors. Move the same square root to x = 9 and it still will not factor, while x²−4 factors at every point there is.", "Dove sta il punto non fa nessuna differenza sul fatto che un numeratore si scomponga. Sposta la stessa radice quadrata in x = 9 e continua a non scomporsi, mentre x²−4 si scompone in ogni punto che esista."),
        tr("Degree is not what stops it. x²−4 has degree 2 and factors; √(x+4)−2 has no degree at all, because a square root is not a polynomial.", "Non è il grado a fermarla. x²−4 ha grado 2 e si scompone; √(x+4)−2 non ha proprio grado, perché una radice quadrata non è un polinomio."),
        tr("Sign has nothing to do with it either, and the numerator is not negative near 0: √4 − 2 is exactly 0, which is what makes it a 0/0 in the first place.", "Nemmeno il segno c'entra, e il numeratore non è negativo vicino a 0: √4 − 2 è esattamente 0, ed è questo che lo rende uno 0/0."),
      ]}
      explanation={<ExSteps dark={dark} accent={pal.sand} steps={[
        <>{tr(<>Factoring cancels a shared bracket. On (x²−4)/(x−2) the top is (x−2)(x+2) and the bottom is (x−2), so the shared bracket is there to be found.</>, <>La scomposizione semplifica una parentesi comune. Su (x²−4)/(x−2) il numeratore è (x−2)(x+2) e il denominatore è (x−2), quindi la parentesi comune c'è da trovare.</>)}</>,
        <>{tr(<>Here the bottom is <strong>x</strong> and the top is √(x+4) − 2, which is not a polynomial, so there is nothing to write it as x times.</>, <>Qui il denominatore è <strong>x</strong> e il numeratore è √(x+4) − 2, che non è un polinomio, quindi non c'è niente da scrivere come x per qualcosa.</>)}</>,
        <>{tr(<>The root is both the obstacle and the signal: multiply by <strong>(√(x+4)+2)</strong> and the top becomes (x+4) − 4 = x, which cancels. The limit is <strong>1/4</strong>.</>, <>La radice è insieme l'ostacolo e il segnale: moltiplica per <strong>(√(x+4)+2)</strong> e il numeratore diventa (x+4) − 4 = x, che si semplifica. Il limite è <strong>1/4</strong>.</>)}</>,
      ]}/>}
      takeaway={<>{tr(<>0/0 says “rewrite”. Which rewrite is decided by what is physically in the way, and a root in the way is what the conjugate exists for.</>, <>0/0 dice “riscrivi”. Quale riscrittura lo decide quello che fisicamente sta in mezzo, e una radice in mezzo è ciò per cui esiste il coniugato.</>)}</>}
      onAnswer={v=>{if(v){pi.clearWrong();setAns(true)}else{pi.bumpWrong(tr("Ask what factoring actually does: it finds the same bracket top and bottom and cancels it. Then look at what the top of this one is made of, and whether brackets are available there at all.", "Chiediti che cosa fa davvero la scomposizione: trova la stessa parentesi sopra e sotto e la semplifica. Poi guarda di che cosa è fatto il numeratore di questo, e se lì ci sono parentesi disponibili."))}}}
    />

    {ok&&(
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
        <SlideVerdict dark={dark}/>
        <LevelBadge dark={dark} label={tr("Substitute first. The way it fails names the move.", "Prima sostituisci. Il modo in cui fallisce dà il nome alla mossa.")}/>
        <Next dark={dark} onClick={next} label={tr("Two ways into the same point →", "Due strade verso lo stesso punto →")}/>
      </motion.div>
    )}
  </>
}

// ── S3: One-sided limits ──────────────────────────────────────────────────────
function Lim_S3({next, dark}) {
  const figRef = useRef(null), figK = useFigK(figRef)
  const pal = P(dark)
  const [x, setX] = useState(0.5)
  const [ans, setAns] = useState(null)
  const ok = ans

  // Pi used to watch this question in silence. A missed answer now gets a
  // real hand on the first miss, because a second blind guess teaches
  // nothing.
  const pi = useCoachCompanion({
    dark,
    wrongThreshold: 1,
    enabled: !ans,
  })

  useEffect(()=>{ return piPresence("exploring",7000) },[])

  // |x|/x = sign function: 1 for x>0, -1 for x<0, undefined at 0. The graph
  // and the readouts below each build their own values inline, so nothing is
  // precomputed here.

  return <>
    <CoachTakeover {...pi.takeoverProps}/>
    {/* Pi’s one line here is the thing that makes the criterion below
        make sense, not a welcome. */}
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:tr("Left and right are the only two ways onto a point, so a limit has to survive both.", "Sinistra e destra sono le uniche due strade per arrivare a un punto, quindi un limite deve sopravvivere a entrambe.") },
    ]}/>
    {/* A route: one beat at a time, the way on says where it goes, and
        nothing the reader has not reached yet sits below them. */}
    {/* THE SLIDE WAS A ROUTE AND IS NOW A PAGE. It ran through `Path`, the
        shared component that shows one beat at a time and takes the
        previous one off the screen when you press the way on. Simone,
        pointing at Combinatorics: "fai cliccare dei tasti come continue per
        poi far ricomparire una nuova cosa sulla stessa slide con sopra
        delle scritte, non e bello ne ordinato ... a questo punto allora li
        fai apparire direttamente sotto dopo aver finito". Combinatorics
        stacks: a slide is one page that grows downward and the only
        Continue is the one that leaves it. So the beats are stretches of
        one page now, and the way-on labels, which were the only words the
        route contributed, became the eyebrows of the stretches they used
        to introduce. `Path` itself is untouched and still in use by eleven
        other chapters. */}
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={pal.sand}>{tr(<>One-Sided Limits</>, <>Limiti unilaterali</>)}</SlideEyebrow>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
        color:pal.ink,marginBottom:"0.5rem"}}>{tr(<>
        There are exactly two ways to walk into a point on a line.
      </>, <>Ci sono esattamente due modi per arrivare a un punto su una retta.</>)}</div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.98rem,8.3vw,2.76rem)",fontWeight:800,letterSpacing:"-0.015em",
        color:pal.warmT,lineHeight:1.18,marginBottom:"0.5rem"}}>{tr(<>
        Sometimes you get two different answers.
      </>, <>A volte ottieni due risposte diverse.</>)}</div>
      {/* THE THREAD: this slide opens from what the last one left behind,
          so the chapter reads as one argument rather than nine topics. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.24rem,4vw,1.34rem)",
        fontWeight:500,color:pal.ink,lineHeight:1.6,
        marginTop:"0.75rem",marginBottom:"1rem",
        padding:"0.85rem 1rem",borderRadius:14,
        borderLeft:`5px solid ${pal.sand}`,
        background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>{tr(<>
        Substituting quietly assumed there was <i>one</i> place the function was heading. On a
        line there are <b style={{color:pal.sandT,fontWeight:800}}>two ways to walk into a point</b>, and most of the time nobody
        notices because the two agree. Here is what happens when they do not.
      </>, <>Sostituire supponeva in silenzio che ci fosse <i>un</i> solo posto verso cui era diretta la funzione. Su una retta ci sono <b style={{color:pal.sandT,fontWeight:800}}>due modi per arrivare a un punto</b>, e quasi sempre nessuno se ne accorge perché i due vanno d'accordo. Ecco che cosa succede quando non vanno d'accordo.</>)}</div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
        color:pal.ink,lineHeight:1.7,marginBottom:"0.9rem"}}>{tr(<>
        When they disagree, the two-sided limit does not exist.
        The function <strong style={{color:TXT("#A32D2D", dark)}}>jumps</strong>, and no single number can name a jump.
      </>, <>Quando non vanno d'accordo, il limite bilaterale non esiste. La funzione <strong style={{color:TXT("#A32D2D", dark)}}>salta</strong>, e nessun numero singolo può dare un nome a un salto.</>)}</div>
    </motion.div>

    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.2,duration:0.4}}
      style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"0.6rem",marginBottom:"0.9rem"}}>
      {[
        {label:tr("Left-hand limit", "Limite sinistro"),notation:"lim f(x) (x→a⁻)",
         desc:tr("Walking in from below a.", "Arrivando da sotto a."),col:pal.warm},
        {label:tr("Right-hand limit", "Limite destro"),notation:"lim f(x) (x→a⁺)",
         desc:tr("Walking in from above a.", "Arrivando da sopra a."),col:pal.sage},
      ].map(({label,notation,desc,col})=>(
        <div key={label} style={{borderRadius:12,overflow:"hidden",
          boxShadow:dark?`0 3px 14px ${col}33`:`0 3px 10px ${col}22`}}>
          <div style={{background:whiteOn(col),padding:"0.65rem 0.9rem"}}>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
              color:"#fff",fontWeight:700}}>{label}</div>
          </div>
          <div style={{background:dark?`${col}15`:`${col}08`,
            padding:"0.7rem 0.9rem",borderRight: `1.5px solid ${col}`, borderBottom: `1.5px solid ${col}`, borderLeft: `1.5px solid ${col}`,borderTop:"none"}}>
            {/* Each card exists to attach a name to a piece of notation, so
                the notation is not the smallest text on the card at 0.85rem,
                under the sentence that merely glosses it. */}
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",
              color:TXT(col, dark),fontWeight:800,marginBottom:"0.34rem"}}>{notation}</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
              color:pal.ink,lineHeight:1.5}}>{desc}</div>
          </div>
        </div>
      ))}
    </motion.div>

    {/* THE RULE CAME BEFORE THE EVIDENCE. The criterion card below,
        "left = right or there is no limit", used to sit here, 900px
        above the drag demo that makes it obvious. A reader met the rule
        as an assertion and only later met the thing that forces it. The
        demo runs first now: you pull the two readouts towards x = 0,
        watch the gap of 2 refuse to close, and the card underneath is
        the name of what just happened. */}
    <div style={{marginTop:"1.9rem",marginBottom:"0.5rem"}}>
      <SlideEyebrow dark={dark} color={pal.warm}>{tr(<>Both routes into the same point</>, <>Entrambe le strade verso lo stesso punto</>)}</SlideEyebrow>
    </div>
    {/* Graph of |x|/x: the jump is the whole point */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.35,duration:0.4}}
      style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",
        border:`2px solid ${pal.bdr}`,
        boxShadow:dark?"0 4px 20px rgba(0,0,0,0.35)":"0 4px 16px rgba(0,0,0,0.08)"}}>
      <div style={{background:dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.02)",
        padding:"0.95rem 1rem",borderBottom:`1px solid ${pal.bdr}`,
        textAlign:"center"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.75rem,7.2vw,2.3rem)",fontWeight:700,
          color:pal.ink,letterSpacing:"-0.02em",lineHeight:1.2}}>
          f(x) = |x|/x
        </div>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",color:pal.ink2,
          marginTop:"0.2rem",letterSpacing:"0.04em"}}>{tr(<>the sign function</>, <>la funzione segno</>)}</div>
      </div>
      {(()=>{
        const W=320, H=180
        const sx = v => 20 + ((v+1.5)/3)*( W-40)
        const sy = v => H/2 - v*(H/2-20)
        const dotX = sx(x)
        const dotY = x<0 ? sy(-1) : x>0 ? sy(1) : H/2
        const col = x<0 ? pal.warm : x>0 ? pal.sage : "#A32D2D"

        return <div style={{position:"relative"}}>
          <svg ref={figRef} role="img" aria-label={tr(`The graph of the absolute value of x over x: a flat line at minus 1 for every negative x, a flat line at 1 for every positive x, and nothing at all at x = 0. The marker sits at x = ${say(x)}, ${
              x < 0 ? "on the lower line, reading minus 1" : x > 0 ? "on the upper line, reading 1" : "exactly on the gap, where the function has no value"
            }. The two lines never meet, so the step between them stays 2 however close the marker gets.`, `Il grafico del valore assoluto di x su x: una retta orizzontale a meno 1 per ogni x negativa, una retta orizzontale a 1 per ogni x positiva, e niente di niente in x = 0. Il segnalino sta in x = ${say(x)}, ${x < 0 ? "sulla retta in basso, che legge meno 1" : x > 0 ? "sulla retta in alto, che legge 1" : "esattamente nello spazio vuoto, dove la funzione non ha valore"}. Le due rette non si incontrano mai, quindi il gradino tra loro resta 2 per quanto il segnalino si avvicini.`)}
            viewBox={`0 0 ${W} ${H}`} width="100%" style={{display:"block"}}>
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
                <text x={sx(v)} y={H/2+16} fontSize={figPx(12.2, figK, 12)} fontFamily="DM Mono"
                  fill={dark?"#8a7a68":"#7a6f60"} textAnchor="middle">{neg(v)}</text>
              </g>
            ))}
            {[-1,1].map(v=>(
              <g key={v}>
                <line x1={sx(0)-4} y1={sy(v)} x2={sx(0)+4} y2={sy(v)}
                  stroke={dark?"#5a4a38":"#9a8a78"} strokeWidth={1.5}/>
                <text x={sx(0)-10} y={sy(v)+4} fontSize={figPx(12.2, figK, 12)} fontFamily="DM Mono"
                  fill={dark?"#8a7a68":"#7a6f60"} textAnchor="end">{neg(v)}</text>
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
            {/* 7px INSIDE each circle centre, not outside: outside makes
                the span 2.2 units beside a label reading 2, and runs the
                dashes straight through both hollow markers. */}
            <line x1={sx(0)} y1={sy(-1)-7} x2={sx(0)} y2={sy(1)+7}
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
            <text x={sx(-0.95)} y={sy(-1)-9} fontSize={figPx(12.2, figK, 14)} fontFamily="Fraunces,serif"
              fill={TXT(pal.warm, dark)} fontWeight={700}>f(x) = −1</text>
            <text x={sx(0.3)} y={sy(1)-9} fontSize={figPx(12.2, figK, 14)} fontFamily="Fraunces,serif"
              fill={TXT(pal.sage, dark)} fontWeight={700}>f(x) = +1</text>
            {/* OFF THE AXIS. Centred on sy(0) this box was drawn straight
                across the x axis and over its tick numbers, so "gap = 2"
                and the label "1" shared the same pixels. It sits in the
                empty upper left of the plot instead, where the curve is
                flat at −1 and nothing else is drawn. */}
            <rect x={6} y={10} width={76} height={24} rx={5}
              fill={dark?"rgba(163,45,45,0.9)":"rgba(255,255,255,0.94)"}
              stroke="#A32D2D" strokeWidth={1}/>
            <text x={11} y={27} fontSize={figPx(12.2, figK, 14)} fontFamily="DM Mono"
              fill={dark?"#fff":"#A32D2D"} fontWeight={700}>{tr(<>gap = 2</>, <>salto = 2</>)}</text>
          </svg>
          {/* Slider inside the card */}
          <div style={{padding:"0.7rem 1rem 0.9rem",
            borderTop:`1px solid ${pal.bdr}`}}>
            {/* What this drag is actually for. */}
            <ActionPill dark={dark} col={col} icon="↔" axis="x">{tr(<>Drag across 0</>, <>Trascina oltre lo 0</>)}</ActionPill>
            <NumberDrag dark={dark} value={x} onChange={setX} min={-1} max={1} step={0.01}
              ariaLabel={tr("x, crossing zero", "x, che attraversa lo zero")} valueText={`x = ${x.toFixed(2)}`}
              color={x<0?pal.warm:pal.sage} leftLabel="x→0⁻" rightLabel="x→0⁺"/>
            {/* Both answers stay permanently on screen in the colours of
                their own branches in the graph, and the one currently being
                stood on lights up. A readout that narrates which side you are
                on tells the disagreement between the two sides rather than
                showing it side by side. The gap between them is the third
                card and never moves, because it is the whole point of the
                slide. */}
            {/* A FIXED 3-UP ROW CRUSHED EVERY LABEL. At 430px each column was
                about 110px wide, so "from the left", "they differ by" and
                "from the right" all broke one word per line. The row only
                stays three across where three fit. */}
            <div style={{display:"grid",gap:"0.5rem",marginTop:"0.7rem",
              gridTemplateColumns:"repeat(auto-fit,minmax(min(140px,100%),1fr))"}}>
              {[
                {side:"left", col:pal.warm, lab:tr("from the left", "da sinistra"), val:"−1", live:x<0},
                {side:"gap",  col:"#A32D2D", lab:tr("they differ by", "differiscono di"), val:"2", live:false},
                {side:"right",col:pal.sage, lab:tr("from the right", "da destra"), val:"+1", live:x>0},
              ].map(({side,col:c,lab,val,live})=>(
                <div key={side} style={{borderRadius:12,padding:"0.55rem 0.4rem",textAlign:"center",
                  border:`2px solid ${c}`,background:live?(dark?`${c}30`:`${c}1c`):(dark?`${c}12`:`${c}08`),
                  boxShadow:live?`0 0 0 3px ${c}33`:"none",transition:"background 0.2s,box-shadow 0.2s"}}>
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",color:pal.ink2,lineHeight:1.35}}>{lab}</div>
                  {/* MEASURED AT 320: this frame gives a formula 178px, and the
          longest one in the app, "n(n−1)···(n−k+1)", is 203 at 1.7rem, so
          it ran out through a frame with overflow hidden. The size
          follows the width and is back at 1.7rem by 315, so nothing but
          the narrowest phone sees a smaller one. */}
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"clamp(1.15rem,5.4vw,1.7rem)",fontWeight:800,color:TXT(c, dark),lineHeight:1.2}}>{val}</div>
                </div>
              ))}
            </div>
            {/* The two distances sit in the same sentence: the input gap
                under the reader’s control falls towards nothing while the
                output gap refuses to move at all, which is the whole
                difference between this slide and S1. With only the side being
                stood on live, the card above would be asking for the claim
                that the gap of 2 never shrinks to be taken on trust. */}
            <div style={{textAlign:"center",marginTop:"0.55rem",
              fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,
              color:TXT(x===0?"#A32D2D":col, dark),lineHeight:1.6}}>
              {x===0
                ? <>{tr(<>x = 0 is undefined, and the two sides never meet.</>, <>x = 0 non è definito, e i due lati non si incontrano mai.</>)}</>
                : <>{tr(<>You are <strong style={{fontFamily:"'DM Mono',monospace"}}>{Math.abs(x).toFixed(2)}</strong> away
                    from the jump, and the two sides are still <strong style={{fontFamily:"'DM Mono',monospace"}}>2</strong> apart.
                    Closing the first gap does nothing to the second.</>, <>Sei a <strong style={{fontFamily:"'DM Mono',monospace"}}>{Math.abs(x).toFixed(2).replace(".", ",")}</strong> dal salto, e i due lati distano ancora <strong style={{fontFamily:"'DM Mono',monospace"}}>2</strong>. Chiudere il primo spazio non fa niente al secondo.</>)}</>}
            </div>
          </div>
        </div>
      })()}
    </motion.div>
    <div style={{padding:"0.7rem 1rem",borderRadius:12,marginBottom:"0.9rem",textAlign:"center",
      background:dark?"rgba(163,45,45,0.15)":"rgba(163,45,45,0.11)",
      border:"2px solid #A32D2D"}}>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
        color:TXT("#A32D2D", dark),fontWeight:700}}>{tr(<>
        −1 ≠ +1, so the jump is real. The two-sided limit does not exist at x = 0.
      </>, <>−1 ≠ +1, quindi il salto è reale. Il limite bilaterale non esiste in x = 0.</>)}</div>
    </div>

    {/* The criterion is not an extra rule bolted onto the definition: it
        follows from the definition, because "close to a" is a two-sided
        window by construction. Asserted in a single bold line with no reason
        given it is one more thing to memorise; giving the reason turns it
        into a fact the reader could have predicted. */}
    {/* THE KICKER CLAIMED A VIEWING NOBODY HAS DONE. "The criterion you
        just watched" is read with the slider still untouched, and the
        slider is what the watching was supposed to be. The gap of 2 is
        drawn, labelled and read out whatever the slider says, so the
        kicker points at the jump itself. */}
    <KeyIdea dark={dark} col={pal.warm} kicker={tr("So, the criterion underneath the jump", "Quindi, il criterio sotto il salto")}
      reach={[
        <>{tr(<>Any piecewise function, any absolute value, any function defined by cases: check the
          seams first.</>, <>Qualunque funzione a tratti, qualunque valore assoluto, qualunque funzione definita per casi: controlla prima le cuciture.</>)}</>,
        <>{tr(<>When each piece is a polynomial or another function already known to be continuous,
          the seams are the only places anything can go wrong.</>, <>Quando ogni pezzo è un polinomio o un'altra funzione già nota come continua, le cuciture sono gli unici posti in cui qualcosa può andare storto.</>)}</>,
      ]}>
      {tr(<><span style={{color:pal.warmT}}>lim f = L</span> at a means every route into a ends at L,
      and on a line there are exactly <span style={{color:pal.warmT}}>two routes</span>.
      </>, <><span style={{color:pal.warmT}}>lim f = L</span> in a vuol dire che ogni strada verso a finisce in L, e su una retta le strade sono esattamente <span style={{color:pal.warmT}}>due</span>.</>)}<div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
        lineHeight:1.7,fontWeight:400,marginTop:"0.5rem"}}>
        {/* The δ window that used to be quoted here belongs to the formal
            definition five slides on, where δ is actually defined. Quoting
            it as the reason, before the reader has met it, explains a thing
            they have just seen with a thing they have not. */}{tr(<>
        Checking left and right is not a shortcut, it is checking{" "}
        <b style={{color:pal.warmT,fontWeight:800}}>all of them</b>: get close to a and you are
        on one side or the other, so one L has to serve both routes or there is no single
        place f is heading.
      </>, <>Controllare sinistra e destra non è una scorciatoia, è controllarle <b style={{color:pal.warmT,fontWeight:800}}>tutte</b>: avvicinati ad a e sei da una parte o dall'altra, quindi un solo L deve servire entrambe le strade, altrimenti non c'è un unico posto verso cui è diretta f.</>)}</div>
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(196px, 100%), 1fr))",gap:"0.5rem",marginTop:"0.9rem"}}>
        {[
          {c:pal.sage, head:tr("left = right", "sinistro = destro"), body:<>{tr(<>the two-sided limit exists, and equals that shared value</>, <>il limite bilaterale esiste, ed è uguale a quel valore comune</>)}</>},
          // Pointing at the slide that names the worse break is furniture.
          // The reader can carry "it has a name of its own" and cannot carry
          // a slide number.
          {c:"#A32D2D", head:tr("left ≠ right", "sinistro ≠ destro"), body:<>{tr(<><b style={{fontWeight:800}}>no limit at
            all</b>. If both sides are finite that is a <b style={{fontWeight:800}}>jump</b>, and
            no single number can name a jump. If a side runs off to ±∞, or settles nowhere, it is
            a worse break, with a name of its own among the ways continuity fails</>, <><b style={{fontWeight:800}}>nessun limite</b>. Se entrambi i lati sono finiti è un <b style={{fontWeight:800}}>salto</b>, e nessun numero singolo può dare un nome a un salto. Se un lato scappa a ±∞, o non si assesta da nessuna parte, è una rottura peggiore, con un nome tutto suo tra i modi in cui la continuità si rompe</>)}</>},
        ].map(({c,head,body})=>(
          <div key={head} style={{borderRadius:12,padding:"0.7rem 0.8rem",
            border:`2px solid ${c}`,background:dark?`${c}14`:`${c}09`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:800,
              color:TXT(c, dark),marginBottom:"0.22rem"}}>{head}</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.55}}>{body}</div>
          </div>
        ))}
      </div>
    </KeyIdea>

    {/* THE CARD ABOVE PRINTED THE ANSWER. The question asked what has to
        be true for a two-sided limit to exist, and the criterion card a
        screen up says “left = right, the two-sided limit exists, and
        equals that shared value”, with the paragraph over it spelling out
        why. Scrolling up was the whole solution. The explanation is what
        an untapped reader is there for and stays, so the question moves on
        to the first thing the criterion is for: using it on a seam, where
        two rules meet and a value has been written in that neither of them
        heads for. */}
    {/* Flavour `trap`: f(3) is the number the eye goes to and the one
        number the criterion never reads. */}
    {/* The tip says which three things are lying on the table and leaves
        which of them the test consults, because that is the answer. It
        does not say to evaluate each rule either, because that is the hint
        directly under it. */}
    <MCQ dark={dark} topic={tr("The existence criterion", "Il criterio di esistenza")} accent={pal.warm}
      flavour="trap"
      coachTip={tr("A seam has two rules meeting at it and a value written in at it. Not all three of those are part of the test.", "Una cucitura ha due regole che si incontrano lì e un valore scritto lì. Non tutte e tre queste cose fanno parte del test.")}
      q={<>{tr(<>Take f(x) = 2x for x &lt; 3, f(3) = 10, and f(x) = x + 3 for x &gt; 3.{" "}
        <b style={{color:pal.warmT}}>What is</b>{" "}
        <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.85rem",fontWeight:800,color:pal.warmT,
          display:"inline-block",padding:"0 0.15em"}}>lim<sub style={{fontSize:"0.68em"}}>x→3</sub> f(x)</span>?</>, <>Prendi f(x) = 2x per x {"<"} 3, f(3) = 10, e f(x) = x + 3 per x {">"} 3. <b style={{color:pal.warmT}}>Quanto fa</b> <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.85rem",fontWeight:800,color:pal.warmT,
          display:"inline-block",padding:"0 0.15em"}}>lim<sub style={{fontSize:"0.68em"}}>x→3</sub> f(x)</span>?</>)}</>}
      hint={[
        <>{tr(<>Ask each rule where it is heading at <strong>x = 3</strong>, one side at a time, and write the two numbers down.</>, <>Chiedi a ciascuna regola dove è diretta in <strong>x = 3</strong>, un lato alla volta, e scrivi i due numeri.</>)}</>,
        <>{tr(<>Then compare those two numbers with each other, and with nothing else.</>, <>Poi confronta quei due numeri tra loro, e con nient'altro.</>)}</>,
      ]}
      options={[tr("10, the value f actually takes at 3", "10, il valore che f assume davvero in 3"),tr("6, the number both rules head for", "6, il numero verso cui vanno entrambe le regole"),tr("No limit: neither side agrees with f(3)", "Nessun limite: nessuno dei due lati va d'accordo con f(3)"),tr("No limit: the two sides are given by different rules", "Nessun limite: i due lati sono dati da regole diverse")]}
      correct={1}
      wrongNotes={[
        tr("f(3) is the one number the criterion never reads. Cover the point with your thumb and ask what each rule is heading for as x closes in on 3.", "f(3) è l'unico numero che il criterio non legge mai. Copri il punto con il pollice e chiedi verso che cosa è diretta ciascuna regola quando x si avvicina a 3."),
        null,
        tr("Agreeing with f(3) is what continuity asks for, not what a limit asks for. The two approaches only have to agree with each other, and both of them arrive at 6.", "Andare d'accordo con f(3) è quello che chiede la continuità, non quello che chiede un limite. I due avvicinamenti devono solo andare d'accordo tra loro, e arrivano entrambi a 6."),
        tr("Two rules are not two answers. 2x heads for 6 from the left and x + 3 heads for 6 from the right, so this seam is a seam and not a jump.", "Due regole non sono due risposte. 2x va verso 6 da sinistra e x + 3 va verso 6 da destra, quindi questa cucitura è una cucitura e non un salto."),
      ]}
      explanation={<ExFacts dark={dark} accent={pal.warm} items={[
        {term:tr("From the left", "Da sinistra"), read:tr("2x climbs to 6 as x closes in on 3 from below.", "2x sale fino a 6 quando x si avvicina a 3 da sotto.")},
        {term:tr("From the right", "Da destra"), read:tr("x + 3 falls to 6 as x closes in on 3 from above.", "x + 3 scende fino a 6 quando x si avvicina a 3 da sopra.")},
        {term:tr("Both routes land on 6", "Entrambe le strade arrivano a 6"), read:tr("so the two-sided limit exists and is 6, and the test is passed.", "quindi il limite bilaterale esiste e vale 6, e il test è superato."), color:pal.sageT},
        {term:"f(3) = 10", read:tr("is never consulted. Move it anywhere you like and the limit stays where it is.", "non viene mai consultato. Spostalo dove vuoi e il limite resta dov'è.")},
      ]}/>}
      takeaway={<>{tr(<>Both approaches land on 6, so the limit is 6. The value written in at the seam, f(3) = 10, is no part of the comparison.</>, <>Entrambi gli avvicinamenti arrivano a 6, quindi il limite è 6. Il valore scritto nella cucitura, f(3) = 10, non fa parte del confronto.</>)}</>}
      onAnswer={v=>{if(v){pi.clearWrong();setAns(true)}else{pi.bumpWrong(tr("Take the two rules one at a time. What is 2x heading for as x climbs to 3, and what is x + 3 heading for as x comes down to 3? Those two numbers are the whole test.", "Prendi le due regole una alla volta. Verso che cosa va 2x quando x sale fino a 3, e verso che cosa va x + 3 quando x scende fino a 3? Quei due numeri sono tutto il test."))}}}
    />

    {ok&&(
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
        <SlideVerdict dark={dark}/>
        <LevelBadge dark={dark} label={tr("Two-sided limit = left limit = right limit", "Limite bilaterale = limite sinistro = limite destro")}/>
        <Next dark={dark} onClick={next} label={tr("When the pen never lifts →", "Quando la penna non si alza mai →")}/>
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

// THREE OF THE FOUR BREAKS HAD NO PICTURE. Only the asymptote was drawn,
// on the argument that the other shapes appear at full size elsewhere in
// the module; but "elsewhere" is four slides back and two slides on, and a
// taxonomy whose entries look different is read by shape, not by reading
// four paragraphs. Each of the three is the same 208x72 frame as the
// asymptote, so the row scans as one set.
function BreakSketch({ kind, col, dark }) {
  const W = 208, H = 72
  const axis = dark ? "#5f574c" : "#b5aca1"
  const mid = W/2
  // CENTRED, NOT FLUSH LEFT. The sketch is 208px wide and the card that
  // holds it is 320 on a phone, so left-aligned it sat against the left edge
  // with a third of the row empty beside it and nothing in that space,
  // which reads as a drawing that did not finish rather than as a layout.
  const frame = {display:"block", maxWidth:W, margin:"0 auto", borderRadius:12,
    background: dark ? "rgba(0,0,0,0.32)" : "rgba(255,255,255,0.7)"}
  const LABEL = {
    hole: tr("A sketch of a removable break: one straight run of curve with a single open circle punched out of it, and the rest of the line continuing level on both sides.", "Lo schizzo di una rottura eliminabile: un unico tratto di curva con un solo cerchietto vuoto bucato dentro, e il resto della linea che prosegue in piano da entrambe le parti."),
    jump: tr("A sketch of a jump: a flat run of curve at one height ending in an open circle, and a second flat run at a lower height starting in another open circle directly below it.", "Lo schizzo di un salto: un tratto piatto di curva a una certa altezza che finisce in un cerchietto vuoto, e un secondo tratto piatto più in basso che parte da un altro cerchietto vuoto proprio sotto."),
    wild: tr("A sketch of an essential break: a wave that oscillates faster and faster as it approaches a dashed vertical line, never settling on any height.", "Lo schizzo di una rottura essenziale: un'onda che oscilla sempre più in fretta avvicinandosi a una retta verticale tratteggiata, senza mai assestarsi su nessuna altezza."),
  }[kind]
  return (
    <svg role="img" aria-label={LABEL} viewBox={`0 0 ${W} ${H}`} width="100%" style={frame}>
      <line x1={8} y1={H-10} x2={W-8} y2={H-10} stroke={axis} strokeWidth={1.2}/>
      {kind === "hole" && (<>
        <motion.path d={`M 12 ${H-24} L ${mid-8} ${H-40}`} fill="none" stroke={col}
          strokeWidth={2.8} strokeLinecap="round"
          initial={{pathLength:0}} animate={{pathLength:1}} transition={{duration:0.6}}/>
        <motion.path d={`M ${mid+8} ${H-46} L ${W-12} ${H-60}`} fill="none" stroke={col}
          strokeWidth={2.8} strokeLinecap="round"
          initial={{pathLength:0}} animate={{pathLength:1}} transition={{duration:0.6,delay:0.2}}/>
        <circle cx={mid} cy={H-43} r={5} fill={dark?"#15110b":"#fffdf8"}
          stroke={col} strokeWidth={2.4}/>
      </>)}
      {kind === "jump" && (<>
        <motion.path d={`M 12 ${H-52} L ${mid-6} ${H-52}`} fill="none" stroke={col}
          strokeWidth={2.8} strokeLinecap="round"
          initial={{pathLength:0}} animate={{pathLength:1}} transition={{duration:0.6}}/>
        <motion.path d={`M ${mid+6} ${H-24} L ${W-12} ${H-24}`} fill="none" stroke={col}
          strokeWidth={2.8} strokeLinecap="round"
          initial={{pathLength:0}} animate={{pathLength:1}} transition={{duration:0.6,delay:0.2}}/>
        <circle cx={mid-6} cy={H-52} r={4.5} fill={dark?"#15110b":"#fffdf8"}
          stroke={col} strokeWidth={2.2}/>
        <circle cx={mid+6} cy={H-24} r={4.5} fill={dark?"#15110b":"#fffdf8"}
          stroke={col} strokeWidth={2.2}/>
        <line x1={mid} y1={H-50} x2={mid} y2={H-26} stroke={col} strokeWidth={1.3}
          strokeDasharray="3,3" opacity={0.8}/>
      </>)}
      {kind === "wild" && (<>
        <line x1={mid+58} y1={6} x2={mid+58} y2={H-6} stroke={col} strokeWidth={1.4}
          strokeDasharray="4,4" opacity={0.85}/>
        {/* The wobble tightens towards the dashed line: each half-period is
            shorter than the one before it, which is the whole of what
            "no side settles" looks like. */}
        <motion.path
          d={(() => {
            const x0 = mid+58, pts = []
            for (let k = 0; k <= 160; k++) {
              const u = k/160                  // 0 far away -> 1 at the line
              const x = 12 + (x0-14)*u
              const d = 1 - u                  // distance to the line
              const y = (H-36) - 24*Math.sin(1/Math.max(d, 0.045))
              pts.push(`${x.toFixed(1)} ${y.toFixed(1)}`)
            }
            return "M " + pts.join(" L ")
          })()}
          fill="none" stroke={col} strokeWidth={2.2} strokeLinecap="round"
          initial={{pathLength:0}} animate={{pathLength:1}} transition={{duration:1.1}}/>
      </>)}
    </svg>
  )
}

function AsymptoteSketch({col, dark}) {
  const W = 208, H = 72
  return (
    // The comment above says why this one is drawn and the hole and the jump
    // are not: it is the only shape the module never shows at full size. So
    // it is the only one of the three a reader can get nowhere else, and it
    // says what the two arms DO rather than naming the word asymptote, which
    // the card beside it already carries.
    <svg role="img" aria-label={tr("A sketch of an infinite break: a dashed vertical line down the middle, with one arm of a curve climbing away off the top of the frame as it nears the line from the left, and the other plunging away off the bottom as it leaves the line on the right. Neither arm ever touches the dashed line.", "Lo schizzo di una rottura infinita: una retta verticale tratteggiata nel mezzo, con un braccio di curva che sale e esce dall'alto della griglia avvicinandosi alla retta da sinistra, e l'altro che precipita e esce dal basso lasciando la retta a destra. Nessuno dei due bracci tocca mai la retta tratteggiata.")}
      viewBox={`0 0 ${W} ${H}`} width="100%"
      style={{display:"block",maxWidth:W,margin:"0 auto",borderRadius:12,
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

  // Pi used to watch this question in silence. A missed answer now gets a
  // real hand on the first miss, because a second blind guess teaches
  // nothing.
  const pi = useCoachCompanion({
    dark,
    wrongThreshold: 1,
    enabled: !ans,
  })
  // State for the pen test below. It is a commit like any other, so it
  // records: without that the slide verdict counts only the MCQ and can
  // say "nothing on this slide was new to you" to a reader who has just
  // called all three cases wrong.
  const penTally = useSlideTallies()
  const [penCase, setPenCase] = useState(0)
  const [penGuess, setPenGuess] = useState(null)

  useEffect(()=>{ return piPresence("exploring",7000) },[])

  return <>
    <CoachTakeover {...pi.takeoverProps}/>
    {/* Pi names the distinction the pen test is about to make, which is
        usable the moment it is read. Pointing at a list the reader has not
        reached, and handing over the punchline of the KeyIdea card further
        down, would spoil both. */}
    <SlideIntro dark={dark} beats={[
      { mood:"thinking", eyebrow:"Coach Pi",
        text:tr("A function can be defined at a point, have a limit there, and still break at it.", "Una funzione può essere definita in un punto, avere lì un limite, e rompersi comunque in quel punto.") },
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={pal.sand}>{tr(<>Continuity</>, <>Continuità</>)}</SlideEyebrow>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
        color:pal.ink,marginBottom:"0.5rem"}}>{tr(<>
        You can draw it without lifting your pen.
      </>, <>La puoi disegnare senza staccare la penna.</>)}</div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.98rem,8.3vw,2.76rem)",fontWeight:800,letterSpacing:"-0.015em",
        color:pal.warmT,lineHeight:1.18,marginBottom:"0.5rem"}}>{tr(<>
        That hand-wave has an exact definition underneath it.
      </>, <>Sotto quel gesto vago c'è una definizione esatta.</>)}</div>
      {/* THE THREAD: this slide opens from what the last one left behind,
          so the chapter reads as one argument rather than nine topics. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.24rem,4vw,1.34rem)",
        fontWeight:500,color:pal.ink,lineHeight:1.6,
        marginTop:"0.75rem",marginBottom:"1rem",
        padding:"0.85rem 1rem",borderRadius:14,
        borderLeft:`5px solid ${pal.sand}`,
        background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>{tr(<>
        You have now checked the two routes into a point. One thing has still never been checked
        on any of these slides: <b style={{color:pal.sandT,fontWeight:800}}>whether the function is actually <i>sitting</i> where it is
        heading</b>. The hole at x = 2 was exactly that failure, and it has a name.
      </>, <>Ora hai controllato le due strade verso un punto. Una cosa non è mai stata controllata in nessuna di queste slide: <b style={{color:pal.sandT,fontWeight:800}}>se la funzione <i>sta</i> davvero dove è diretta</b>. Il buco in x = 2 era esattamente quel fallimento, e ha un nome.</>)}</div>
      {/* The load-bearing idea is one sentence, and every one of the
          three conditions is a way for that sentence to fail, so the sentence
          leads. Opening on "three things have to line up" is the definition’s
          shape rather than the idea’s: it hands the reader a checklist before
          saying what the checklist is checking, and three items is three
          things to forget. The boxes below are what the sentence looks like
          broken apart, and the card further down shows how the single
          equation contains all three. */}
      {/* THE INTRO PROMISED THREE FAILURES AND THREE LIFTS. The pen test
          below runs three functions, and the first of them is x²/2 with no
          exceptions anywhere, which is continuous and lifts nothing, so "the
          three ways that sentence can fail, and each one lifts the pen"
          contradicted the card further down that counts two lifts out of the
          three. The link between failing and lifting is the thing the line is
          for, and stating it without a count is both true on arrival and no
          longer an answer to the pen test’s own question. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
        color:pal.ink,lineHeight:1.7,marginBottom:"0.9rem"}}>
        {tr(<><strong style={{color:pal.sageT}}>Where f is heading and where f actually is have to be the same place</strong>.
        That is all of it. Below are three functions that differ only at x = 2, and the pen
        lifts exactly where that sentence fails.
      </>, <><strong style={{color:pal.sageT}}>Dove è diretta f e dove sta davvero f devono essere lo stesso posto</strong>. È tutto qui. Qui sotto ci sono tre funzioni che differiscono solo in x = 2, e la penna si stacca proprio dove quella frase smette di valere.</>)}</div>
    </motion.div>

    {/* THE RULE BOX USED TO OPEN THIS SLIDE. "f is continuous at a if
        and only if all three hold" arrived at about 650px, before the
        pen had lifted once, so three conditions were three things to
        memorise. The pen test runs first now: the reader calls it on
        three functions that differ only at x = 2, watches two of them
        lift, and the conditions below are the names of the two failures
        they have just seen plus the one that did not happen. */}
    {/* ── The pen test ────────────────────────────────────────────────────
        The learner calls the pen BEFORE it draws, on three functions that are
        identical everywhere except at x = 2. The third is the one nobody
        predicts: every value present, the limit present, and the pen still
        lifts, which is condition 3 earning its place. Without it this is the
        only slide in the module with nothing to do on it, and the slide’s own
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
        {rule:<>{tr(<>f(x) = x²/2 for every x, with no exceptions anywhere.</>, <>f(x) = x²/2 per ogni x, senza eccezioni da nessuna parte.</>)}</>,
         lifts:false, value:2, name:tr("Continuous at x = 2", "Continua in x = 2"),
         verdict:<>{tr(<>f(2) is <b style={{color:pal.sageT}}>2</b>, the limit is <b style={{color:pal.sageT}}>2</b>, and the equation holds. There is nothing for the pen to jump over.</>, <>f(2) vale <b style={{color:pal.sageT}}>2</b>, il limite è <b style={{color:pal.sageT}}>2</b>, e l'uguaglianza vale. Non c'è niente da scavalcare per la penna.</>)}</>},
        {rule:<>{tr(<>The same curve, except that f(2) was never defined.</>, <>La stessa curva, tranne che f(2) non è mai stata definita.</>)}</>,
         lifts:true, value:null, name:tr("Condition 1 gives way", "Cede la condizione 1"),
         verdict:<>{tr(<>The limit is still <b style={{color:pal.sageT}}>2</b>. There is nothing at x = 2 for it to equal, so the right-hand side of the equation is missing and the pen has to hop the gap.</>, <>Il limite è ancora <b style={{color:pal.sageT}}>2</b>. In x = 2 non c'è niente a cui possa essere uguale, quindi il secondo membro dell'uguaglianza manca e la penna deve saltare il buco.</>)}</>},
        {rule:<>{tr(<>The same curve once more, except that f(2) has been defined to be 3.2.</>, <>La stessa curva ancora una volta, tranne che f(2) è stata definita uguale a 3,2.</>)}</>,
         lifts:true, value:3.2, name:tr("Condition 3 gives way", "Cede la condizione 3"),
         verdict:<>{tr(<>Both sides exist this time: f(2) is <b style={{color:pal.warmT}}>3.2</b> and the limit is <b style={{color:pal.sageT}}>2</b>. Nothing is missing, and the pen still lifts, because where f is heading and where f actually is are two different places.</>, <>Questa volta esistono entrambi i lati: f(2) vale <b style={{color:pal.warmT}}>3,2</b> e il limite è <b style={{color:pal.sageT}}>2</b>. Non manca niente, e la penna si stacca lo stesso, perché dove è diretta f e dove sta davvero f sono due posti diversi.</>)}</>},
      ]
      const C = CASES[penCase]
      const guessRight = penGuess!==null && penGuess===C.lifts
      const last = penCase===CASES.length-1
      return <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}
        transition={{delay:0.26,duration:0.4}}
        style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",
          border:`2px solid ${pal.sand}`,background:dark?"#171208":"#fffcf3",
          boxShadow:dark?`0 6px 26px ${pal.sand}22`:`0 6px 22px ${pal.sand}1f`}}>
        <div style={{background:pal.sandF,padding:"0.75rem 1.1rem",display:"flex",
          alignItems:"center",justifyContent:"space-between",gap:"0.6rem",flexWrap:"wrap"}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:"#fff",fontWeight:700}}>{tr(<>
            Will the pen lift at x = 2?
          </>, <>La penna si staccherà in x = 2?</>)}</div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
            letterSpacing:"0.1em",color:"#fff",
            // A chip washed with WHITE over a coloured header lifts the header
            // under its own type: 0.22 of white over the sand surface came out at
            // rgb(157,138,94), where white reads 3.37:1. The chip is wanted, the
            // lifting is not, so the wash darkens instead. The border is what says
            // "chip" in the first place, and a deepened lozenge holds white at 7:1.
            background:"rgba(0,0,0,0.18)",
            border:"1.5px solid rgba(255,255,255,0.6)",borderRadius:20,padding:"0.2rem 0.65rem"}}>
            {penCase+1} of {CASES.length}
          </div>
        </div>
        <div className="kaus-cardx" style={{padding:"0.9rem 1.1rem 1.05rem"}}>
          <div style={{borderRadius:12,padding:"0.75rem 0.95rem",marginBottom:"0.85rem",
            border:`1.5px solid ${pal.warm}66`,background:dark?`${pal.warm}14`:`${pal.warm}09`,
            fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.6}}>
            {C.rule}
          </div>
          {penGuess===null ? <>
            <ActionPill dark={dark} col={pal.sand} icon="✋" axis="y">{tr(<>Call it before it draws</>, <>Dillo prima che disegni</>)}</ActionPill>
            <div style={{display:"flex",gap:"0.6rem",flexWrap:"wrap"}}>
              {[{lab:tr("The pen lifts", "La penna si stacca"),v:true,c:"#A32D2D"},
                {lab:tr("It draws straight through", "La attraversa dritta"),v:false,c:pal.sage}].map(({lab,v,c})=>(
                <motion.button key={lab} whileHover={{y:-2}} whileTap={{scale:0.96}}
                  onClick={()=>{setPenGuess(v);penTally.mark("pen"+penCase, v===C.lifts, true);playSound(v===C.lifts?"discover":"wrong")}}
                  style={{flex:"1 1 150px",padding:"0.8rem 0.7rem",borderRadius:12,
                    border:`2px solid ${c}`,background:dark?`${c}1c`:`${c}0d`,color:TXT(c, dark),
                    fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:800,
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
              {/* The reader is asked to call whether the pen lifts before
                  the verdict appears, so the label gives the drawing and
                  not the verdict: what is actually on the paper at x = 2,
                  a point, a gap, or a point somewhere other than where the
                  curve is heading. That is the evidence; lifting or not is
                  the call. */}
              <svg role="img" aria-label={tr(`A curve rising across a numbered frame. ${
                  C.value===null?"At x = 2 the curve has a hollow circle and nothing is drawn there at all."
                  :Math.abs(C.value-2)<0.01?"At x = 2 the curve runs straight through a filled dot sitting on it, with no break."
                  :`At x = 2 the curve has a hollow circle where it is heading, and a separate filled dot is drawn well above it, at height ${say(C.value)}.`}`, `Una curva che sale attraverso una griglia numerata. ${C.value===null?"In x = 2 la curva ha un cerchietto vuoto e lì non è disegnato proprio niente."
                  :Math.abs(C.value-2)<0.01?"In x = 2 la curva passa dritta per un punto pieno che sta sopra, senza interruzioni."
                  :`In x = 2 la curva ha un cerchietto vuoto dove è diretta, e un punto pieno separato è disegnato molto più in alto, ad altezza ${say(C.value)}.`}`)}
                viewBox={`0 0 ${W} ${H}`} width="100%" style={{display:"block"}}>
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
                      fontWeight={700} textAnchor="middle">{tr(<>pen lifts</>, <>la penna si stacca</>)}</text>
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
                  background:guessRight?(dark?"rgba(45,90,78,0.16)":"rgba(45,90,78,0.11)")
                    :(dark?"rgba(163,45,45,0.16)":"rgba(163,45,45,0.11)")}}>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
                  letterSpacing:"0.12em",textTransform:"uppercase",
                  color:TXT(guessRight?pal.sageT:"#A32D2D", dark),marginBottom:"0.35rem"}}>
                  {guessRight?tr("You called it", "Ci avevi preso"):tr("Not what you called", "Non quello che avevi detto")}
                </div>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,
                  color:pal.ink,lineHeight:1.45,marginBottom:"0.35rem"}}>{C.name}</div>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
                  lineHeight:1.7}}>{C.verdict}</div>
              </motion.div>
              {!last ? (
                <motion.button initial={{opacity:0}} animate={{opacity:1}}
                  transition={{delay:C.lifts?2.3:2.0}}
                  whileHover={{y:-2}} whileTap={{scale:0.97}}
                  onClick={()=>{setPenCase(c=>c+1);setPenGuess(null)}}
                  style={{width:"100%",marginTop:"0.7rem",padding:"0.75rem",background:pal.sandF,
                    border:"none",borderRadius:12,color:"#fff",fontFamily:"'DM Mono',monospace",
                    fontSize:"1.12rem",fontWeight:800,letterSpacing:"0.04em",cursor:"pointer"}}>{tr(<>
                  Change one thing, try again →
                </>, <>Cambia una cosa, riprova →</>)}</motion.button>
              ) : (
                <motion.div initial={{opacity:0}} animate={{opacity:1}} transition={{delay:2.3}}
                  style={{marginTop:"0.7rem",fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
                    color:pal.ink,lineHeight:1.7}}>
                  {/* This line ends on the question the taxonomy card
                      exists to answer, so the hand-over is a question rather
                      than a table of contents. Ending on "there is a third"
                      would announce the card as a list still to come. */}{tr(<>
                  Three functions agreeing everywhere but one point, and only the first can be
                  drawn in one stroke. Two different conditions gave way, which does not yet
                  tell you whether the pen lifted in two different ways.
                </>, <>Tre funzioni che coincidono ovunque tranne che in un punto, e solo la prima si può disegnare in un tratto. Hanno ceduto due condizioni diverse, il che non ti dice ancora se la penna si è staccata in due modi diversi.</>)}</motion.div>
              )}
            </motion.div>
          )}
        </div>
      </motion.div>
    })()}

    {/* Three conditions, drawn */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.2,duration:0.4}}
      style={{borderRadius:12,overflow:"hidden",marginBottom:"0.9rem",
        boxShadow:dark?"0 4px 24px rgba(0,0,0,0.4)":"0 4px 20px rgba(0,0,0,0.1)"}}>
      <div className="kaus-cardx" style={{background:pal.warmF,padding:"0.85rem 1.2rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:"#fff",fontWeight:700}}>{tr(<>
          f is continuous at a if and only if all three hold:
        </>, <>f è continua in a se e solo se valgono tutte e tre:</>)}</div>
      </div>
      <div style={{background:dark?"rgba(200,96,42,0.11)":"rgba(200,96,42,0.04)",
        borderRight: `1.5px solid ${pal.warm}`, borderBottom: `1.5px solid ${pal.warm}`, borderLeft: `1.5px solid ${pal.warm}`,borderTop:"none"}}>
        {[
          {n:"1",cond:tr("f(a) is defined", "f(a) è definita"),why:tr("There is actually something there at that point.", "In quel punto c'è davvero qualcosa."),col:pal.warm},
          {n:"2",cond:tr("lim(x→a) f(x) exists", "lim(x→a) f(x) esiste"),why:tr("Both one-sided limits exist and agree.", "Entrambi i limiti unilaterali esistono e coincidono."),col:pal.sage},
          {n:"3",cond:"lim(x→a) f(x) = f(a)",why:tr("Where it is heading and where it sits are the same number. No gap, no jump.", "Dove è diretta e dove sta sono lo stesso numero. Nessuno spazio, nessun salto."),col:pal.sand},
        ].map(({n,cond,why,col},i)=>(
          <div key={n} style={{padding:"0.8rem 1.2rem",
            borderBottom:i<2?`1px solid ${pal.bdr}`:"none",
            display:"flex",gap:"1rem",alignItems:"flex-start"}}>
            <div style={{width:28,height:28,borderRadius:"50%",background:whiteOn(col),
              color:"#fff",fontSize:"1.12rem",fontWeight:700,flexShrink:0,
              display:"flex",alignItems:"center",justifyContent:"center",
              fontFamily:"'DM Mono',monospace"}}>{n}</div>
            <div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
                color:TXT(col, dark),fontWeight:700,marginBottom:"0.2rem"}}>{cond}</div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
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
    <KeyIdea dark={dark} col={pal.sage} kicker={tr("Where the three went", "Dove sono finite le tre")}
      reach={<>{tr(<>It is the licence for direct substitution. Polynomials, sines, cosines and exponentials are continuous everywhere, which is the entire reason move number one works on them.</>, <>È il permesso per la sostituzione diretta. Polinomi, seni, coseni ed esponenziali sono continui ovunque, ed è tutto il motivo per cui la mossa numero uno funziona su di loro.</>)}</>}>
      {/* The equation is the card, so it holds one line: at a flat 2.15rem
          it needed 339px in 272 and broke after the equals sign. */}
      <div className="kaus-nowrap-wide"
        style={{fontFamily:"'DM Mono',monospace",fontSize:"clamp(1.3rem,6.9vw,2.15rem)",
        fontWeight:800,color:pal.sageT,lineHeight:1.25,letterSpacing:"-0.01em",marginBottom:"0.55rem"}}>
        {/* The subscript rides at 0.55em of a clamped parent, and at 320 the
            parent is 22px, so the subscript landed at 12.1px, under the prose
            floor. max() holds it at 12.5 on the narrow phone and leaves every
            wider reading exactly as it was. */}{tr(<>
        lim<sub style={{fontSize:"max(12.5px, 0.55em)"}}>x→a</sub> f(x) = f(a)
      </>, <>lim<sub style={{fontSize:"max(12.5px, 0.55em)"}}>x→a</sub> f(x) = f(a)</>)}</div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
        lineHeight:1.7,fontWeight:400}}>{tr(<>
        Writing it down is already all three conditions: a{" "}
        <b style={{color:pal.sageT}}>left side that exists</b> is 2, a{" "}
        <b style={{color:pal.sageT}}>right side that exists</b> is 1, the equals sign is 3.{" "}
        <b style={{color:pal.warmT}}>An equation cannot be true if one of its sides is not
        there.</b></>, <>Scriverla è già tutte e tre le condizioni: un <b style={{color:pal.sageT}}>primo membro che esiste</b> è la 2, un <b style={{color:pal.sageT}}>secondo membro che esiste</b> è la 1, il segno uguale è la 3. <b style={{color:pal.warmT}}>Un'uguaglianza non può essere vera se uno dei suoi membri non c'è.</b></>)}
      </div>
    </KeyIdea>

    {/* A route: the way on names where it goes, one beat fills the
        screen, and nothing waits below the fold. */}
    {/* THE SLIDE WAS A ROUTE AND IS NOW A PAGE. It ran through `Path`, the
        shared component that shows one beat at a time and takes the
        previous one off the screen when you press the way on. Simone,
        pointing at Combinatorics: "fai cliccare dei tasti come continue per
        poi far ricomparire una nuova cosa sulla stessa slide con sopra
        delle scritte, non e bello ne ordinato ... a questo punto allora li
        fai apparire direttamente sotto dopo aver finito". Combinatorics
        stacks: a slide is one page that grows downward and the only
        Continue is the one that leaves it. So the beats are stretches of
        one page now, and the way-on labels, which were the only words the
        route contributed, became the eyebrows of the stretches they used
        to introduce. `Path` itself is untouched and still in use by eleven
        other chapters. */}

    <LevelBadge dark={dark} label={tr("Continuity: f(a) defined, limit exists, they agree", "Continuità: f(a) definita, il limite esiste, coincidono")}/>
    <Next dark={dark} onClick={next} label={tr("The four ways it can break →", "I quattro modi in cui può rompersi →")}/>
  </>
}

// ── Lim_S4B: the four ways continuity breaks ────────────────────────────────
//
// A TAXONOMY IS NOT A DEFINITION, and the slide that defines continuity was
// carrying both: the three conditions, the pen-lift animation, the four
// named failures and the question that tests them. Measured at 430px before
// the split: 3,100 characters and twenty-seven framed things on one screen,
// against the 680 and the twelve that Quadratics runs. A reader who has just
// met "where it is heading and where it sits are the same place" is in no
// state to absorb four ways that can fail in the same breath.
//
// Nothing is cut and nothing is new. The four cards, the question that names
// one of them and the verdict that closes it travel together, because that
// question is the taxonomy's own test and belongs with it.
function Lim_S4B({next, dark}) {
  const pal = P(dark)
  const [ans, setAns] = useState(null)
  const ok = ans
  // The same hand the definition slide gives: one miss and the coach says
  // something, which is the shape every question in this chapter uses.
  const pi = useCoachCompanion({
    dark,
    wrongThreshold: 1,
    enabled: !ans,
  })
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  return<>
    <SlideIntro dark={dark} beats={[
      {mood:"challenge",eyebrow:"Coach Pi",
       text:tr("A limit can only fail in so many ways. Four, as it turns out, and you have already watched three of them happen.", "Un limite può non esistere solo in un certo numero di modi. Quattro, a quanto pare, e ne hai già visti succedere tre.")},
    ]}/>
    <div style={{marginTop:"1.9rem",marginBottom:"0.5rem"}}>
      {/* THE EYEBROW COUNTED THREE AND THE CARD BELOW NAMES FOUR. Essential,
          the row that says a side need not settle at all, is as named as the
          other three, so the heading counts it. */}
      <SlideEyebrow dark={dark} color={pal.warm}>{tr(<>Name the four ways it can break</>, <>Dai un nome ai quattro modi in cui può rompersi</>)}</SlideEyebrow>
    </div>
    {/* ── Naming the four breaks ───────────────────────────────────────────
        The animation cannot sort: it draws two lifts, and the learner has no
        reason yet to suspect they are the SAME failure, nor which question
        would tell them. That is this card’s job. It names the one quantity
        that separates the three, the pair of one-sided limits, untouched by
        either of the pen test’s changes; it puts the three verdicts in the
        symbols of that quantity; and it points each row back at where it was
        already drawn. Only the asymptote, which the module draws nowhere
        else, still carries a picture, and that one draws itself: a 74x46
        thumbnail of the hole or the jump would restate, smaller, a graph the
        learner has just watched at full size and in motion. The per-row
        "condition n fails" tag sits inside the prose at reading size rather
        than at 0.9rem while carrying a concept. */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3,duration:0.4}}
      style={{marginBottom:"0.9rem"}}>
      {/* THE CARD OPENED ON TWO LIFTS NOBODY HAD SEEN. The pen test above
          opens on case 1 of 3, which is x²/2 everywhere and does not lift,
          so a reader who has tapped nothing has watched zero lifts, not two.
          The same sentence in the present tense is a true statement about
          the three cases whether or not they have been called. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
        fontWeight:700,marginBottom:"0.35rem"}}>{tr(<>
        Two of the three cases lift the pen, and both lifts are the same break.
      </>, <>Due dei tre casi staccano la penna, ed entrambi gli stacchi sono la stessa rottura.</>)}</div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
        lineHeight:1.7,marginBottom:"0.7rem"}}>{tr(<>
        The value at a changes twice over those three cases and the break does not follow it.
        So the break is read off the two one-sided limits,{" "}<b style={{color:pal.sandT}}>L⁻</b> and{" "}
        <b style={{color:pal.sandT}}>L⁺</b>, and once you ask what that pair can do, the list writes itself.
      </>, <>Il valore in a cambia due volte in quei tre casi e la rottura non lo segue. Quindi la rottura si legge dai due limiti unilaterali, <b style={{color:pal.sandT}}>L⁻</b> e <b style={{color:pal.sandT}}>L⁺</b>, e appena ti chiedi che cosa può fare quella coppia, la lista si scrive da sola.</>)}</div>
      <div style={{display:"flex",flexDirection:"column",gap:"0.45rem"}}>
        {[
          {type:tr("Removable: a hole", "Eliminabile: un buco"),test:tr("L⁻ = L⁺, finite", "L⁻ = L⁺, finiti"),col:pal.warm, kind:"hole",
           body:<>{tr(<>The limit came through as an <b style={{fontWeight:800}}>honest number</b>, so
             there is something to define f(a) to be. Moving{" "}
             <b style={{fontWeight:800}}>that one point</b> repairs the whole function, which is
             why both of the lifting cases land here.</>, <>Il limite è arrivato come un <b style={{fontWeight:800}}>numero vero e proprio</b>, quindi c'è qualcosa a cui definire f(a). Spostare <b style={{fontWeight:800}}>quel solo punto</b> ripara tutta la funzione, ed è per questo che entrambi i casi di stacco finiscono qui.</>)}</>},
          // THE ROW CREDITED THE READER WITH A DRAWING AND DATED IT BY SLIDE.
          // The |x|/x slider sits untouched on the one-sided limits page, so
          // nobody has drawn anything, and "a slide back" is furniture rather
          // than an idea. Naming the function does both jobs at once.
          {type:tr("Jump: a step", "Salto: un gradino"),test:tr("L⁻ ≠ L⁺, both finite", "L⁻ ≠ L⁺, entrambi finiti"),col:pal.sage, kind:"jump",
           body:<>{tr(<><b style={{fontWeight:800}}>No redefinition helps</b>: whichever value you
             hand f(a), the other side still disagrees. This is the shape of |x|/x at 0, where
             the <b style={{fontWeight:800}}>gap of 2</b> will not close however near you get.</>, <><b style={{fontWeight:800}}>Nessuna ridefinizione aiuta</b>: qualunque valore dai a f(a), l'altro lato continua a non essere d'accordo. È la forma di |x|/x in 0, dove lo <b style={{fontWeight:800}}>spazio di 2</b> non si chiude per quanto ti avvicini.</>)}</>},
          {type:tr("Infinite: an asymptote", "Infinita: un asintoto"),test:tr("L⁻ or L⁺ = ±∞", "L⁻ o L⁺ = ±∞"),col:"#A32D2D",
           body:<>{tr(<>Worse: the limit is not a number at all, so there is nothing f(a) could be
             set to. The one you have not drawn.</>, <>Peggio: il limite non è affatto un numero, quindi non c'è niente a cui si possa porre f(a). Quella che non hai disegnato.</>)}</>,
           sketch:true},
          {type:tr("Essential: no side settles", "Essenziale: nessun lato si assesta"),test:tr("L⁻ or L⁺ does not exist", "L⁻ o L⁺ non esiste"),col:"#6030c0",
           kind:"wild",
           body:<>{tr(<>The fourth case, and the one the list above quietly assumed away:{" "}
             <b style={{fontWeight:800}}>a side need not reach anything at all</b>, finite or
             infinite. sin(1/x) near 0 runs through every value between −1 and 1{" "}
             <b style={{fontWeight:800}}>forever, faster and faster</b>, so there is no L⁻ to
             compare. Nothing to repair, nothing to jump between.</>, <>Il quarto caso, quello che la lista qui sopra escludeva in silenzio: <b style={{fontWeight:800}}>un lato può non arrivare proprio a niente</b>, né finito né infinito. sin(1/x) vicino a 0 passa per ogni valore tra −1 e 1 <b style={{fontWeight:800}}>per sempre, sempre più in fretta</b>, quindi non c'è nessun L⁻ da confrontare. Niente da riparare, niente tra cui saltare.</>)}</>},
        ].map(({type,test,body,col,sketch,kind},i)=>(
          <motion.div key={type}
            initial={{opacity:0,x:-10}} animate={{opacity:1,x:0}}
            transition={{delay:0.35+i*0.07,duration:0.3}}
            style={{padding:"0.75rem 0.9rem",borderRadius:12,
              border:`1.5px solid ${col}44`,background:dark?`${col}12`:`${col}08`}}>
            <div style={{display:"flex",flexWrap:"wrap",alignItems:"baseline",gap:"0.5rem",
              marginBottom:"0.25rem"}}>
              <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
                color:TXT(col, dark),fontWeight:700}}>{type}</span>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:800,
                color:TXT(col, dark),background:dark?`${col}1f`:`${col}12`,
                border:`1px solid ${col}55`,borderRadius:6,padding:"0.1rem 0.45rem"}}>{test}</span>
            </div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
              color:pal.ink,lineHeight:1.6}}>{body}</div>
            <div style={{marginTop:"0.55rem"}}>
              {sketch
                ? <AsymptoteSketch col={col} dark={dark}/>
                : <BreakSketch kind={kind} col={col} dark={dark}/>}
            </div>
          </motion.div>
        ))}
      </div>
    </motion.div>

    {/* The MCQ lives inside the second gate: its three named failures,
        removable, jump and infinite, are defined only in the card above it. */}
    {/* Flavour `prove`: the slide makes a claim, that one equation
        contains all three conditions, and this asks the learner to test it on
        a real function rather than accept it. */}
    {/* The asked-for thing is the last, emphasised line of the prompt,
        rather than trailing off unmarked after the emphasis has gone to
        "x = 1". */}
    {/* The tip does not say that which failure you have is read off the limit
        rather than off the value that went missing: that is, word for word, the
        argument the card above makes. */}
    <MCQ dark={dark} topic={tr("Which side of the equation breaks", "Quale membro dell'uguaglianza si rompe")} accent={pal.sage}
      flavour="prove"
      coachTip={tr("Deciding it breaks is only half the answer, since three of these also say how.", "Decidere che si rompe è solo metà della risposta, visto che tre di queste dicono anche come.")}
      q={<>{tr(<>Test the equation on{" "}</>, <>Prova l'uguaglianza su{" "}</>)}
        {/* NINETEEN MONO CHARACTERS DO NOT FIT A PHONE AT 1.98rem: they need
            about 361px and the question card gives 243, so this formula came
            apart into THREE lines, which is a strange thing to do to the one
            expression the whole slide is about. It now scales with the
            viewport and refuses to break.
            THE FLOOR WAS STILL TOO HIGH FOR THE NARROWEST PHONE, and
            the card is not what gives this line its width. The question
            sits in a column that starts 69px in, beside the badge, so at
            320 the expression has 157px and not the 226 the card itself
            has. Measured there: 1.3rem is 233 and 1.15rem is 211, both of
            them out through the card's edge. 0.85rem fits, and nothing
            changes from 483 up, where the preferred value reaches the cap.

            AND THE FLOOR IS NOT WHAT DECIDES THIS. clamp returns the
            PREFERRED value whenever it falls between the two ends, so
            5.2vw was handing back 16.6px at 320 however low the floor
            went: the expression stayed at 185px in a 157px column
            through two attempts at lowering the minimum. 4.1vw is the
            term that had to come down. */}
        {tr(<><span style={{fontFamily:"'DM Mono',monospace",fontSize:"clamp(0.8rem, 4.1vw, 1.98rem)",
          fontWeight:800,color:pal.warmT,whiteSpace:"nowrap",
          display:"inline-block",padding:"0 0.15em"}}>f(x) = (x²−1)/(x−1)</span>{" "}
        at x = 1.{" "}
        <b style={{color:pal.sageT}}>Is it continuous there, and if not, which failure is it?</b></>, <><span style={{fontFamily:"'DM Mono',monospace",fontSize:"clamp(0.8rem, 4.1vw, 1.98rem)",
          fontWeight:800,color:pal.warmT,whiteSpace:"nowrap",
          display:"inline-block",padding:"0 0.15em"}}>f(x) = (x²−1)/(x−1)</span> in x = 1. <b style={{color:pal.sageT}}>È continua lì, e se no, quale fallimento è?</b></>)}</>}
      hint={[
        <>{tr(<>Work out the right side first: what is <strong>f(1)</strong>?</>, <>Calcola prima il secondo membro: quanto fa <strong>f(1)</strong>?</>)}</>,
        // The move has a name and a trigger, which is more use to a stuck
        // reader than being told which slide it was on.
        <>{tr(<>Then the left side, with the move a top that factors always asks for.</>, <>Poi il primo membro, con la mossa che chiede sempre un numeratore che si scompone.</>)}</>,
        <>{tr(<>Put the two results side by side and ask what a graph would have to look like to produce that pair.</>, <>Metti i due risultati uno accanto all'altro e chiediti che aspetto dovrebbe avere un grafico per produrre quella coppia.</>)}</>,
      ]}
      options={[tr("Yes: f is continuous at x = 1", "Sì: f è continua in x = 1"),tr("No: f(1) is undefined (removable discontinuity)", "No: f(1) non è definita (discontinuità eliminabile)"),tr("No: the two sides disagree (jump discontinuity)", "No: i due lati non vanno d'accordo (discontinuità di salto)"),tr("No: f blows up at 1 (infinite discontinuity)", "No: f esplode in 1 (discontinuità infinita)")]}
      correct={1}
      wrongNotes={[
        tr("Continuity needs f(1) to exist first, and here the formula gives 0/0 at x = 1. Nothing is defined there, so the pen has to lift.", "La continuità vuole prima di tutto che f(1) esista, e qui la formula dà 0/0 in x = 1. Lì non è definito niente, quindi la penna deve staccarsi."),
        null,
        tr("A jump needs the two sides to head for different numbers. Approach 1 from the left and from the right and both give 2, so the sides agree. What is missing is the value at the point.", "Un salto vuole che i due lati vadano verso numeri diversi. Avvicinati a 1 da sinistra e da destra ed entrambi danno 2, quindi i lati vanno d'accordo. Quello che manca è il valore nel punto."),
        tr("Blowing up means the values run off to infinity near the point. Cancel the bracket and you get x + 1, which is perfectly tame at 1: it walks calmly to 2 from both sides.", "Esplodere vuol dire che i valori scappano all'infinito vicino al punto. Semplifica la parentesi e ottieni x + 1, che è perfettamente tranquilla in 1: cammina calma fino a 2 da entrambe le parti."),
      ]}
      explanation={<>
        <ExFacts dark={dark} accent={pal.sage} items={[
          {term:"f(1)", read:tr("does not exist, being 0/0, so condition 1 fails on its own.", "non esiste, essendo 0/0, quindi la condizione 1 non è soddisfatta già da sola."), color:TXT("#A32D2D", dark)},
          {term:"lim f(x)", read:tr("exists and equals 2, since (x+1)(x−1)/(x−1) = x+1.", "esiste e vale 2, perché (x+1)(x−1)/(x−1) = x+1."), color:pal.sageT},
        ]}/>
        <ExNote dark={dark} accent={pal.warm} label={tr("Which failure that makes it", "Che fallimento è allora")}>
          {/* A named failure of continuity is undone by writing one
              number down, and the name says so outright. Without the last two
              sentences "removable" goes back to being a label nobody
              unpacks. */}{tr(<>
          One side exists, the other does not, so the graph has a hole rather than a jump or an asymptote. Define f(1) = 2 and the equation holds. One number, written in by hand, and the discontinuity is gone. Removable means exactly that, and it is the only failure on this slide that lets you get away with it.
        </>, <>Un membro esiste, l'altro no, quindi il grafico ha un buco e non un salto o un asintoto. Definisci f(1) = 2 e l'uguaglianza vale. Un numero, scritto a mano, e la discontinuità sparisce. Eliminabile vuol dire esattamente questo, ed è l'unico fallimento di questa slide che ti permette di cavartela così.</>)}</ExNote>
      </>}
      takeaway={<>{tr(<>A discontinuity where the limit still exists is removable: you can always redefine that one point and repair it.</>, <>Una discontinuità in cui il limite esiste comunque è eliminabile: puoi sempre ridefinire quel solo punto e ripararla.</>)}</>}
      onAnswer={v=>{if(v){pi.clearWrong();setAns(true)}else{pi.bumpWrong(tr("f(1) comes out 0/0, so it is not defined. But the limit is fine, it is 2. A hole you could fill with a single number has its own name.", "f(1) viene 0/0, quindi non è definita. Ma il limite va bene, è 2. Un buco che potresti riempire con un solo numero ha un nome tutto suo."))}}}
    />

    {ok&&(
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
        <SlideVerdict dark={dark}/>
        <LevelBadge dark={dark} label={tr("Continuity: f(a) defined, limit exists, they agree", "Continuità: f(a) definita, il limite esiste, coincidono")}/>
        <Next dark={dark} onClick={next} label={tr("The 0/0 shortcut, and its small print →", "La scorciatoia per 0/0, e le sue clausole in piccolo →")}/>
      </motion.div>
    )}
  </>
}

// ── S5: L'Hôpital’s rule ──────────────────────────────────────────────────────
function Lim_S5({next, dark}) {
  const figRef = useRef(null), figK = useFigK(figRef)
  const pal = P(dark)
  const formTally = useSlideTallies()
  // State for the "does the rule apply" check below.
  const [formGuess, setFormGuess] = useState(null)

  useEffect(()=>{ return piPresence("exploring",7000) },[])

  return <>
    <SlideIntro dark={dark} beats={[
      { mood:"thinking", eyebrow:"Coach Pi",
        // The headline under this builds to somebody saying "just
        // differentiate the top and the bottom separately", and the body's
        // point is that the CONDITION on that move is what everybody drops.
        // The beat named the move and then cleared it of suspicion, which
        // spent the headline's reveal and argued against the body at the
        // same time.
        text:tr("This one is a theorem with a doorman on it. Walk past him and it will hand you a confident wrong answer.", "Questo è un teorema con un buttafuori all'ingresso. Passagli davanti e ti darà una risposta sicura e sbagliata.") },
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={pal.sand}>{tr(<>L’Hôpital’s Rule</>, <>Il teorema di de l'Hôpital</>)}</SlideEyebrow>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
        color:pal.ink,marginBottom:"0.5rem"}}>{tr(<>
        You get 0/0. Everything breaks down. Then someone says:
      </>, <>Ottieni 0/0. Si blocca tutto. Poi qualcuno dice:</>)}</div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.98rem,8.3vw,2.76rem)",fontWeight:800,letterSpacing:"-0.015em",
        color:pal.warmT,lineHeight:1.18,marginBottom:"0.7rem"}}>{tr(<>
        Just differentiate the top and bottom separately.
      </>, <>Deriva semplicemente numeratore e denominatore separatamente.</>)}</div>
      {/* THE THREAD: this slide opens from what the last one left behind,
          so the chapter reads as one argument rather than nine topics. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.24rem,4vw,1.34rem)",
        fontWeight:500,color:pal.ink,lineHeight:1.6,
        marginTop:"0.75rem",marginBottom:"1rem",
        padding:"0.85rem 1rem",borderRadius:14,
        borderLeft:`5px solid ${pal.sand}`,
        background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>{tr(<>
        0/0 turned up in the toolkit and you rewrote your way out of it by hand, factoring it
        or multiplying by the conjugate. There is <b style={{color:pal.sandT,fontWeight:800}}>a move that skips the rewriting
        entirely</b>.
      </>, <>0/0 è comparso nella cassetta degli attrezzi e ne sei uscito riscrivendo a mano, scomponendo o moltiplicando per il coniugato. C'è <b style={{color:pal.sandT,fontWeight:800}}>una mossa che salta del tutto la riscrittura</b>.</>)}</div>
    </motion.div>

    {/* This line names both ends, the trick in the headline and the one
        condition the rule turns on. "It works every single time the
        conditions are met" would point back over a whole card to a quotation,
        and the conditions would be ones the reader has not been shown. */}
    <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}} transition={{delay:0.25,duration:0.35}}
      style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
        color:pal.ink,lineHeight:1.7,marginBottom:"0.9rem"}}>
      {/* THE TWO OPENINGS WERE ONE CASE MADE TWICE. The thread above ended
          "it looks so much like cheating that the condition attached to it
          is the thing everybody drops", and this line answered with "it is
          not a trick ... the part everybody gets wrong". The charge and the
          answer belong in one place, which is here, under the rule. */}{tr(<>
      It looks like cheating and it is a theorem, exact rather than an approximation. The part
      everybody gets wrong needs no derivatives at all to understand: it turns on{" "}
      <b style={{color:pal.warmT}}>one condition about the form you started with</b>, and that
      condition is the thing everybody drops.
    </>, <>Sembra un imbroglio ed è un teorema, esatto e non un'approssimazione. La parte che tutti sbagliano non richiede nessuna derivata per essere capita: gira su <b style={{color:pal.warmT}}>una condizione sulla forma da cui sei partito</b>, e quella condizione è la cosa che tutti dimenticano.</>)}</motion.div>

    {/* The rule, given full visual weight */}
    <motion.div
      initial={{opacity:0,scale:0.97,y:8}} animate={{opacity:1,scale:1,y:0}}
      transition={{delay:0.15,duration:0.45,type:"spring",stiffness:200}}
      style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",
        boxShadow:dark?"0 6px 32px rgba(200,96,42,0.4)":"0 6px 28px rgba(200,96,42,0.18)"}}>
      <div className="kaus-cardx" style={{background:pal.warmF,padding:"0.9rem 1.2rem",
        display:"flex",alignItems:"center",gap:"0.8rem"}}>
        <div style={{width:40,height:40,borderRadius:"50%",
          background:"rgba(255,255,255,0.2)",flexShrink:0,
          display:"flex",alignItems:"center",justifyContent:"center",
          fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:"#fff",fontWeight:700}}>★</div>
        <div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
            color:"#fff",textTransform:"uppercase",letterSpacing:"0.08em"}}>{tr(<>
            L’Hôpital’s Rule (1696)
          </>, <>Il teorema di de l'Hôpital (1696)</>)}</div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:"rgba(255,255,255,0.9)"}}>
            {/* The same two facts, arranged so the joke is the
                arrangement. No claim added. The last sentence had lost its
                full stop, which read as a line that had been cut off rather
                than as the punchline it is. */}{tr(<>
            discovered by Johann Bernoulli. Named after a marquis. Two different people.
          </>, <>scoperto da Johann Bernoulli. Porta il nome di un marchese. Due persone diverse.</>)}</div>
        </div>
      </div>
      <div className="kaus-cardx" style={{background:dark?"#1e0e04":"#fff8f0",padding:"1.2rem 1.3rem",
        borderBottom:`2px solid ${pal.warm}33`,textAlign:"center"}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",
          color:pal.ink2,fontWeight:700,letterSpacing:"0.05em",
          marginBottom:"0.45rem"}}>{tr(<>
          If lim f/g = 0/0 or ∞/∞
        </>, <>Se lim f/g = 0/0 oppure ∞/∞</>)}</div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.75rem,7.2vw,2.3rem)",
          color:pal.warmT,fontWeight:800,lineHeight:1.25,letterSpacing:"-0.02em"}}>{tr(<>
          lim f/g = lim <span style={{color:pal.sageT}}>f′/g′</span></>, <>lim f/g = lim <span style={{color:pal.sageT}}>f′/g′</span></>)}
        </div>
      </div>
    </motion.div>

    {/* THE ONE DECISION ON THIS SLIDE USED TO BE SIX HUNDRED WORDS IN,
        after the primer, the rule, the four claims and a fully worked
        example. The reader was walked through everything and then asked
        one question at the end, which is a lecture with a quiz stapled to
        it. The rule's one condition is the thing to get right, so the
        check comes straight after the rule and before the worked example:
        decide whether this one qualifies, watch the rule hand back a
        confidently wrong number if you wave it through, and only then see
        it done properly on a case that does qualify. */}
    {/* Third in the chain, not a second door standing open beside the
        first: pressing this at lhStep 0 used to skip the justification and
        the worked example and land on the misfire demo alone. */}
    <div style={{marginTop:"1.9rem",marginBottom:"0.5rem"}}>
      <SlideEyebrow dark={dark} color={pal.sage}>{tr(<>When the rule does not apply at all</>, <>Quando la regola non si applica affatto</>)}</SlideEyebrow>
    </div>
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
        fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:"#fff",fontWeight:700}}>{tr(<>
        One where you have to check first
      </>, <>Una in cui devi prima controllare</>)}</div>
      <div className="kaus-cardx" style={{padding:"0.95rem 1.1rem 1.1rem"}}>
        <div style={{textAlign:"center",fontFamily:"'DM Mono',monospace",fontSize:"1.7rem",
          fontWeight:800,color:pal.ink,lineHeight:1.35,marginBottom:"0.8rem"}}>{tr(<>
          lim<sub style={{fontSize:"0.55em"}}>x→0</sub> (x+1)/(x+2)
        </>, <>lim<sub style={{fontSize:"0.55em"}}>x→0</sub> (x+1)/(x+2)</>)}</div>
        {formGuess===null ? <>
          <ActionPill dark={dark} col="#A32D2D" icon="⚖" axis="y">{tr(<>Decide, then look</>, <>Decidi, poi guarda</>)}</ActionPill>
          <div style={{display:"flex",gap:"0.6rem",flexWrap:"wrap"}}>
            {[{lab:tr("Differentiate top and bottom", "Deriva numeratore e denominatore"),v:true},
              {lab:tr("The rule has no business here", "Qui la regola non ha niente da fare"),v:false}].map(({lab,v})=>(
              <motion.button key={lab} whileHover={{y:-2}} whileTap={{scale:0.96}}
                onClick={()=>{setFormGuess(v);formTally.mark("form",v===false,true);playSound(v?"wrong":"discover")}}
                style={{flex:"1 1 160px",padding:"0.8rem 0.7rem",borderRadius:12,
                  border:`2px solid ${v?pal.warm:pal.sage}`,
                  background:dark?(v?`${pal.warm}1c`:`${pal.sage}1c`):(v?`${pal.warm}0d`:`${pal.sage}0d`),
                  color:TXT(v?pal.warmT:pal.sageT, dark),fontFamily:"'DM Mono',monospace",
                  fontSize:"1.12rem",fontWeight:800,cursor:"pointer"}}>
                {lab}
              </motion.button>
            ))}
          </div>
        </> : (
          <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}>
            <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(200px, 100%), 1fr))",
              gap:"0.6rem",marginBottom:"0.8rem"}}>
              {[
                {c:"#A32D2D", head:tr("Run the rule anyway", "Applica comunque la regola"),
                 line:"d/dx(x+1) = 1, d/dx(x+2) = 1", res:"→ 1"},
                {c:pal.sage, head:tr("Just substitute", "Sostituisci e basta"),
                 line:"(0+1)/(0+2)", res:"→ 1/2"},
              ].map(({c,head,line,res})=>(
                <div key={head} style={{borderRadius:12,padding:"0.75rem 0.85rem",
                  border:`2px solid ${c}`,background:dark?`${c}18`:`${c}0b`}}>
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
                    letterSpacing:"0.1em",textTransform:"uppercase",color:TXT(c, dark),
                    marginBottom:"0.3rem"}}>{head}</div>
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
                    color:pal.ink2,lineHeight:1.45}}>{line}</div>
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:"2rem",fontWeight:800,
                    color:TXT(c, dark),lineHeight:1.3}}>{res}</div>
                </div>
              ))}
            </div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
              lineHeight:1.7,marginBottom:"0.7rem"}}>
              {formGuess
                ? <>{tr(<>You waved it through, and it answered <b style={{color:TXT("#A32D2D", dark)}}>1</b> without
                    hesitating. Substitution gives <b style={{color:pal.sageT}}>1/2</b>, and substitution
                    is right.</>, <>L'hai lasciata passare, e ha risposto <b style={{color:TXT("#A32D2D", dark)}}>1</b> senza esitare. La sostituzione dà <b style={{color:pal.sageT}}>1/2</b>, e la sostituzione ha ragione.</>)}</>
                : <>{tr(<>You held it back, and the two columns show why. Running it returns{" "}
                    <b style={{color:TXT("#A32D2D", dark)}}>1</b>, while the true value is{" "}
                    <b style={{color:pal.sageT}}>1/2</b>.</>, <>L'hai fermata, e le due colonne mostrano perché. Applicarla restituisce <b style={{color:TXT("#A32D2D", dark)}}>1</b>, mentre il valore vero è <b style={{color:pal.sageT}}>1/2</b>.</>)}</>}
            </div>
            <div style={{borderRadius:12,padding:"0.8rem 1rem",
              borderLeft:`5px solid ${pal.sand}`,background:dark?`${pal.sand}18`:`${pal.sand}0c`,
              fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.7}}>{tr(<>
              Nothing broke. The rule was never switched on: 1/2 is a perfectly ordinary value, so
              there was no indeterminacy to rescue and the two tangent slopes it compares are
              answering a question nobody asked. <strong style={{color:pal.warmT}}>Check the form, every time, before the rule</strong>.
            </>, <>Non si è rotto niente. La regola non è mai stata accesa: 1/2 è un valore del tutto normale, quindi non c'era nessuna indeterminazione da salvare e le due pendenze delle tangenti che confronta rispondono a una domanda che nessuno ha fatto. <strong style={{color:pal.warmT}}>Controlla la forma, ogni volta, prima della regola</strong>.</>)}</div>
          </motion.div>
        )}
      </div>
    </motion.div>

    {/* THESE FOUR CLAIMS USED TO BE WELDED TO THE BOTTOM OF THE RULE CARD,
        which is how the reader met the two licensed forms and the two
        skipped conditions as assertions, before having any reason to care
        which form was in front of them. They are the debrief of the check
        above: having just been handed a wrong number by a rule applied to
        1/2, the reader now reads why the form mattered. Same four cards,
        now a card of their own rather than a third storey on the rule. */}
    <div style={{marginTop:"1.9rem",marginBottom:"0.5rem"}}>
      <SlideEyebrow dark={dark} color={pal.warm}>{tr(<>What that check was really testing</>, <>Che cosa stava davvero controllando quel controllo</>)}</SlideEyebrow>
    </div>
    <div className="kaus-cardx" style={{background:dark?"rgba(200,96,42,0.11)":"rgba(200,96,42,0.04)",
        padding:"1rem 1.2rem",borderRadius:16,border:`1.5px solid ${pal.warm}`,
        marginBottom:"0.9rem",
        fontSize:"1.3rem",color:pal.ink,lineHeight:1.85}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:700,
          color:pal.ink,lineHeight:1.6,marginBottom:"0.6rem"}}>{tr(<>
          Near the point, the ratio is a race between two speeds.
        </>, <>Vicino al punto, il rapporto è una gara tra due velocità.</>)}</div>
        <div style={{display:"flex",flexDirection:"column",gap:"0.45rem"}}>
          {/* FOUR CLAIMS, FOUR COLOURS, NO HEADINGS. Every other card of
              this shape in the chapter carries a kicker; these four did not,
              so the reader had to read all four to find out what each one
              was for. */}
          {[
            {c:pal.warm, k:tr("Why the ratio is a race", "Perché il rapporto è una gara"),
             t:tr("Both f and g are heading to 0, so their ratio depends entirely on how fast each one gets there.", "Sia f sia g vanno verso 0, quindi il loro rapporto dipende interamente da quanto in fretta ci arriva ciascuna.")},
            {c:pal.sage, k:tr("What the derivative is measuring", "Che cosa sta misurando la derivata"),
             t:tr("The derivative is exactly that speed, so f′/g′ compares the two speeds directly.", "La derivata è esattamente quella velocità, quindi f′/g′ confronta direttamente le due velocità.")},
            {c:"#A32D2D", k:tr("The two forms it is licensed for", "Le due forme per cui è autorizzato"),
             t:tr("Only valid for 0/0 or ∞/∞. Apply it to any other form and you get wrong answers.", "Vale solo per 0/0 o ∞/∞. Applicala a qualunque altra forma e ottieni risposte sbagliate.")},
            {c:pal.sand, k:tr("The two conditions people skip", "Le due condizioni che la gente salta"),
             t:<>{tr(<>g′ must not be zero on the approach, or the new fraction is as broken as the
               old one. And the rule only{" "}
               <b style={{fontWeight:800}}>transfers an answer that exists</b>: if lim f′/g′
               itself has no limit, you have learned nothing about lim f/g, not that it fails.</>, <>g′ non deve essere zero lungo l'avvicinamento, altrimenti la nuova frazione è rotta quanto la vecchia. E la regola <b style={{fontWeight:800}}>trasferisce solo una risposta che esiste</b>: se lim f′/g′ non ha limite, non hai imparato niente su lim f/g, nemmeno che non esiste.</>)}</>},
          ].map(({c,k,t})=>(
            <div key={k} style={{padding:"0.55rem 0.8rem",borderRadius:12,
              borderLeft:`4px solid ${c}`,background:dark?`${c}12`:`${c}08`}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"max(12.4px, 0.78rem)",fontWeight:800,
                letterSpacing:"0.1em",textTransform:"uppercase",color:TXT(c, dark),
                marginBottom:"0.2rem"}}>{k}</div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.65}}>{t}</div>
            </div>
          ))}
        </div>
      </div>

    {/* THE SLIDE ENDED TWICE. The badge and the way on were printed, and
        then printed again directly underneath with a different promise on
        the button, so the foot of the slide offered two doors to the same
        place and said two different things about it. One badge, one door,
        and the door says where it goes. */}
    <LevelBadge dark={dark} label={tr("L’Hôpital: only for 0/0 and ∞/∞, and only with the doorman", "de l'Hôpital: solo per 0/0 e ∞/∞, e solo con il buttafuori")}/>
    <Next dark={dark} onClick={next} label={tr("Thirty seconds on the derivative →", "Trenta secondi sulla derivata →")}/>
  </>
}

// ── Lim_S5B: L'Hôpital, run all the way through ─────────────────────────────
//
// THE RULE AND THE WORKING ARE TWO DIFFERENT READINGS. The slide before this
// one says what the rule is, which two forms license it and which two
// conditions everybody drops, and then argues from tangent lines that it is
// not cheating. That is as much as one screen can hold: measured at 430px it
// came to 3,573 characters and twenty-seven framed things, the longest slide
// in the chapter and the second longest in the app.
//
// This is the part a reader does rather than reads: one limit taken all the
// way to an answer, the caveat about what establishes what, and the picture
// of the two curves lying on top of each other. Nothing is cut and nothing
// is added; it gets the screen the working needs.
function Lim_S5A({next, dark}) {
  // THE LABELS IN THE DRAWING BELOW WERE RAW viewBox UNITS. The box is 330
  // wide and the card gives it 218 on a 320px phone, so 16 rendered at
  // 10.6 and 15 at 9.9, both under the project's 11.5 floor for text
  // inside a figure. figPx with the figure's own measured scale puts them
  // on the floor there and leaves them exactly as they were anywhere the
  // figure is drawn at its own size or larger.
  const lhRef = useRef(null), lhK = useFigK(lhRef)
  const pal = P(dark)
  // THE REASON IT IS ALLOWED IS NOT A FOOTNOTE. The thirty seconds on
  // derivatives and the argument for why differentiating the top and the
  // bottom is not cheating are two different things to understand, and
  // they were arriving on one screen together.
  const [whyAllowed, setWhyAllowed] = useState(false)
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  return<>
    <SlideIntro dark={dark} beats={[
      { mood:"thinking", eyebrow:"Coach Pi",
        text:tr("Thirty seconds of derivatives, and then the reason the rule cannot be cheating.", "Trenta secondi di derivate, e poi il motivo per cui la regola non può essere un imbroglio.") },
    ]}/>
    {/* THE SLIDE HAD NO NAME, ONLY A CARD HEADER FIFTY-FIVE CHARACTERS LONG
        set in uppercase mono, which wraps to three lines of capitals and
        stops being a label. Every slide of the chapters this project holds up
        as right opens the same way, a short eyebrow and then one serif line
        that says the point, and this one is a split child that got neither.
        The line is the coach's own beat on this slide, which is where the
        slide says what it is for. */}
    <SlideEyebrow dark={dark} color={pal.sand}>{tr(<>Thirty seconds on derivatives</>, <>Trenta secondi sulle derivate</>)}</SlideEyebrow>
    <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.42rem,5.6vw,1.72rem)",fontWeight:800,
      color:pal.ink,lineHeight:1.25,margin:"0.4rem 0 1rem"}}>{tr(<>
      Two of them, and then <span style={{color:pal.sandT}}>the reason the rule cannot be cheating.</span></>, <>Due cose, e poi <span style={{color:pal.sandT}}>il motivo per cui la regola non può essere un imbroglio.</span></>)}
    </div>
    {/* Quick derivative primer, assuming none are known */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.15,duration:0.4}}
      style={{borderRadius:12,overflow:"hidden",marginBottom:"0.9rem",
        border:`1.5px solid ${pal.bdr}`}}>
      <div style={{background:dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.03)",
        padding:"0.6rem 1rem",borderBottom:`1px solid ${pal.bdr}`}}>
        {tr(<><span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
          color:pal.ink2,fontWeight:700,textTransform:"uppercase",letterSpacing:"0.07em"}}>
          what a derivative is
        </span></>, <><span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
          color:pal.ink2,fontWeight:700,textTransform:"uppercase",letterSpacing:"0.07em"}}>che cos'è una derivata</span></>)}
      </div>
      <div className="kaus-cardx" style={{padding:"0.9rem 1.2rem",fontSize:"1.3rem",color:pal.ink,lineHeight:1.85,
        fontFamily:"'Fraunces',serif"}}>{tr(<>
        The <strong style={{color:pal.warmT}}>derivative f′(x)</strong> measures how fast f(x) is changing at x:
        the slope of the curve at that exact point.
        <br/><br/></>, <>La <strong style={{color:pal.warmT}}>derivata f′(x)</strong> misura quanto in fretta cambia f(x) in x: la pendenza della curva in quel punto esatto.<br/><br/></>)}
{/* FOUR DERIVATIVE FORMULAS IN A ROW, UNDER "a few rules you need
            here", was the worst thing on this slide: four identically shaped
            cards handing over results with no reason for any of them, on a
            chapter that is supposed to refuse exactly that. Two of them,
            d/dx cos and d/dx of a constant, are never used on this slide at
            all. What the reader needs here is not a table, it is the one
            idea the rule rests on, and that idea is a picture: f′ at a point
            IS the slope of the line that just touches the curve there. So
            there is one sketch, one formula, and the one other derivative
            this slide actually spends. */}
        {/* THE SKETCH IS 150px WIDE IN A ROW THAT WRAPS. On a phone the
            sentence drops below it and the drawing is left sitting against
            the left edge with 45 per cent of the row empty beside it, which
            reads as a picture that did not finish loading. Centred, so the
            wrapped layout looks like a decision. */}
        <div style={{display:"flex",gap:"0.9rem",alignItems:"center",flexWrap:"wrap",
          justifyContent:"center",
          marginTop:"0.8rem",padding:"0.8rem 0.9rem",borderRadius:12,
          background:dark?`${pal.warm}14`:`${pal.warm}0a`,
          border:`1.5px solid ${pal.warm}55`}}>
          {/* role="img" and aria-hidden on the same element is a contradiction:
              the role says announce me, the hidden says do not. This sketch is
              decoration beside a sentence that already says what it shows, so
              the role goes and the hiding stays. */}
          <svg width="150" height="104" viewBox="0 0 150 104" aria-hidden="true"
            focusable="false" style={{flexShrink:0}}>
            <line x1="10" y1="92" x2="142" y2="92" stroke={pal.bdr} strokeWidth="1.5"/>
            <line x1="18" y1="8" x2="18" y2="98" stroke={pal.bdr} strokeWidth="1.5"/>
            {/* the curve */}
            <path d="M 20 88 Q 62 86 86 54 Q 104 30 138 16" fill="none"
              stroke={pal.warm} strokeWidth="3" strokeLinecap="round"/>
            {/* the tangent at the marked point */}
            <line x1="56" y1="96" x2="122" y2="30" stroke={pal.sage} strokeWidth="2.5"
              strokeDasharray="5 4" strokeLinecap="round"/>
            <circle cx="89" cy="63" r="5" fill={pal.sage}/>
            {/* The dashed tangent ran straight through the word at y=58.
                The label drops under the line, into the empty wedge between
                the tangent and the axis, where nothing crosses it. */}
            <text x="97" y="78" fontSize="13" fontWeight="800" fill={TXT(pal.sage, dark)}
              fontFamily="'DM Mono',monospace">{tr(<>slope</>, <>pendenza</>)}</text>
          </svg>
          <div style={{flex:"1 1 150px",minWidth:0,fontSize:"1.3rem",color:pal.ink,
            lineHeight:1.65,fontFamily:"'Fraunces',serif"}}>
            {/* "f′ is how fast f is moving at that exact x" closed this
                caption, and the sentence two lines above it opens "the
                derivative f′(x) measures how fast f(x) is changing at x".
                The caption keeps what only the picture can say. */}{tr(<>
            Put a straight line against the curve so it just touches at one point. Its{" "}
            <b style={{color:TXT(pal.sage, dark),fontWeight:800}}>slope</b> is f′ there, and
            nothing else is needed.
          </>, <>Appoggia una retta alla curva in modo che la tocchi appena in un punto. La sua <b style={{color:TXT(pal.sage, dark),fontWeight:800}}>pendenza</b> è f′ lì, e non serve nient'altro.</>)}</div>
        </div>
        <div style={{display:"flex",gap:"0.5rem",flexWrap:"wrap",marginTop:"0.6rem"}}>
          {[
            // The second caption stopped before its object: "the only other
            // one this slide spends" spends nothing. It is a derivative, and
            // saying so finishes the sentence.
            ["d/dx xⁿ = n·xⁿ⁻¹", tr("so x² moves at 2x", "quindi x² si muove a 2x"), pal.warm],
            [tr("d/dx sin x = cos x", "d/dx sin x = cos x"), tr("sin x is the height of a point going round a circle; Trigonometry builds it", "sin x è l'altezza di un punto che gira attorno a una circonferenza; la Trigonometria lo costruisce"), pal.sage],
          ].map(([rule,desc,col])=>(
            <div key={rule} style={{flex:"1 1 190px",minWidth:0,
              padding:"0.6rem 0.8rem",borderRadius:12,
              borderLeft:`4px solid ${col}`,border:`1.5px solid ${col}44`,borderLeftWidth:4,
              background:dark?`${col}12`:`${col}08`}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",
                color:TXT(col, dark),fontWeight:800,lineHeight:1.35}}>{rule}</div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
                color:pal.ink2,lineHeight:1.5,marginTop:"0.2rem"}}>{desc}</div>
            </div>
          ))}
        </div>
      </div>
    </motion.div>

    {/* A route: the way on names where it goes, one beat fills the
        screen, and nothing waits below the fold. */}
    {/* THE SLIDE WAS A ROUTE AND IS NOW A PAGE. It ran through `Path`, the
        shared component that shows one beat at a time and takes the
        previous one off the screen when you press the way on. Simone,
        pointing at Combinatorics: "fai cliccare dei tasti come continue per
        poi far ricomparire una nuova cosa sulla stessa slide con sopra
        delle scritte, non e bello ne ordinato ... a questo punto allora li
        fai apparire direttamente sotto dopo aver finito". Combinatorics
        stacks: a slide is one page that grows downward and the only
        Continue is the one that leaves it. So the beats are stretches of
        one page now, and the way-on labels, which were the only words the
        route contributed, became the eyebrows of the stretches they used
        to introduce. `Path` itself is untouched and still in use by eleven
        other chapters. */}
    {/* "A race between two speeds" is a good image and still leaves the
        rule looking like magic to accept. The actual argument is two lines
        long and makes the rule inevitable: if f and g both vanish at a and
        are differentiable there, then near a each one is its own tangent
        line, both tangent lines pass through zero at a, and the common factor
        (x-a) cancels, leaving f'(a)/g'(a). Stated for the clean case
        (g'(a) != 0); the general theorem is proved from the mean value
        theorem, a later subject, so this card claims the intuition only. */}
    <ContinueButton dark={dark} color={pal.sage} done={whyAllowed}
      onClick={()=>setWhyAllowed(true)} label={tr("One zoom, and the 0/0 disappears", "Un ingrandimento, e lo 0/0 sparisce")}/>
    {whyAllowed && <>
    <KeyIdea dark={dark} col={pal.sage} kicker={tr("Why differentiating both is not cheating", "Perché derivarle entrambe non è un imbroglio")}
      reach={<>{tr(<>The moment substitution returns 0/0 or ∞/∞ and no factoring or conjugate is available: a sine or an exponential tangled up with a polynomial, like sin x over x or eˣ−1 over x.</>, <>Nel momento in cui la sostituzione restituisce 0/0 o ∞/∞ e non ci sono né scomposizione né coniugato disponibili: un seno o un esponenziale aggrovigliato con un polinomio, come sin x su x o eˣ−1 su x.</>)}</>}>{tr(<>
      Zoom far enough into a and every differentiable function <span style={{color:pal.sageT}}>becomes its
      own tangent line</span>.
      </>, <>Ingrandisci abbastanza su a e ogni funzione derivabile <span style={{color:pal.sageT}}>diventa la propria retta tangente</span>.</>)}<div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
        lineHeight:1.7,fontWeight:400,marginTop:"0.5rem",marginBottom:"0.6rem"}}>{tr(<>
        If f(a) = g(a) = 0, both of those tangent lines{" "}
        <b style={{fontWeight:800}}>pass through zero at a</b>, so near a the fraction is a
        ratio of <b style={{color:pal.sageT,fontWeight:800}}>two straight lines through the
        same point</b>:
      </>, <>Se f(a) = g(a) = 0, entrambe quelle rette tangenti <b style={{fontWeight:800}}>passano per lo zero in a</b>, quindi vicino ad a la frazione è un rapporto di <b style={{color:pal.sageT,fontWeight:800}}>due rette che passano per lo stesso punto</b>:</>)}</div>
      {/* THE ARGUMENT IS A PICTURE AND THE SLIDE DREW THE ALGEBRA INSTEAD.
          Two curves through the same zero, each straight once you are close
          enough, and at any x nearby the two heights stand in the ratio of
          the two slopes. That is the whole of why differentiating both is
          allowed, and it is one drawing. */}
      <svg ref={lhRef} viewBox="0 0 330 150" role="img"
        aria-label={tr("Two curves crossing the axis at the same point a. Close to a each one lies along its own straight tangent, and at a point just to the right of a the two heights are marked: the taller one is f, the shorter is g. Their ratio is the ratio of the two slopes.", "Due curve che attraversano l'asse nello stesso punto a. Vicino ad a ciascuna giace lungo la propria tangente dritta, e in un punto appena a destra di a sono segnate le due altezze: la più alta è f, la più bassa è g. Il loro rapporto è il rapporto delle due pendenze.")}
        style={{width:"100%",display:"block",marginBottom:"0.85rem"}}>
        <line x1="14" y1="104" x2="318" y2="104" stroke={pal.bdr} strokeWidth="1.5"/>
        {/* the two curves, both through (70,104) */}
        <path d="M 22 128 Q 60 110 70 104 Q 110 84 300 14" fill="none"
          stroke={pal.warm} strokeWidth="3" strokeLinecap="round"/>
        <path d="M 22 116 Q 58 108 70 104 Q 120 96 300 66" fill="none"
          stroke={pal.sand} strokeWidth="3" strokeLinecap="round"/>
        {/* their tangents at a, dashed, both through the same zero */}
        <line x1="34" y1="122" x2="300" y2="18" stroke={pal.warm} strokeWidth="1.5"
          strokeDasharray="5 4" opacity="0.75"/>
        <line x1="34" y1="110" x2="300" y2="64" stroke={pal.sand} strokeWidth="1.5"
          strokeDasharray="5 4" opacity="0.75"/>
        {/* the shared zero */}
        <circle cx="70" cy="104" r="5" fill={pal.ink}/>
        <text x="70" y="124" textAnchor="middle" fontSize={figPx(16, lhK, 16)} fontWeight="800"
          fontFamily="'DM Mono',monospace" fill={pal.ink2}>a</text>
        {/* one x nearby, and the two heights there */}
        <line x1="210" y1="104" x2="210" y2="52" stroke={pal.warm} strokeWidth="3"/>
        <line x1="222" y1="104" x2="222" y2="85" stroke={pal.sand} strokeWidth="3"/>
        <text x="196" y="46" textAnchor="middle" fontSize={figPx(16, lhK, 16)} fontWeight="800"
          fontFamily="'DM Mono',monospace" fill={TXT(pal.warm, dark)}>f</text>
        <text x="240" y="84" textAnchor="middle" fontSize={figPx(16, lhK, 16)} fontWeight="800"
          fontFamily="'DM Mono',monospace" fill={TXT(pal.sand, dark)}>g</text>
      </svg>
      {/* "one x, two heights" IS A SENTENCE, NOT A MARK, AND IT CAME OUT
          OF THE DRAWING. Inside the svg it had to be written in viewBox
          units, and the size that lands it on the 11.5px floor at 320 is
          22.8 of the 330 units the box has: eighteen characters at that
          size are 247 units centred on 216, so the caption ran out of the
          box and the svg's own viewport cut it. A label pinned to a part
          of the drawing has to live in the drawing; a line that describes
          the whole of it does not, and out here it is ordinary text that
          wraps, scales and cannot be clipped. */}
      <div style={{textAlign:"center",marginTop:"-0.45rem",marginBottom:"0.85rem",
        fontFamily:"'DM Mono',monospace",fontSize:"max(12.4px, 0.88rem)",fontWeight:700,
        color:pal.ink2}}>{tr(<>one x, two heights</>, <>una x, due altezze</>)}</div>
      <div style={{textAlign:"center",padding:"0.9rem 0.7rem",borderRadius:12,
        background:dark?`${pal.sage}16`:`${pal.sage}0b`,border:`1.5px solid ${pal.sage}66`}}>
        {/* The approximation needs 535px on one line and the card has 248,
            so it broke into three ragged pieces. It breaks after the ≈ now,
            which is where a reader would break it. */}
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"clamp(0.95rem,4.1vw,1.5rem)",
          fontWeight:800,color:pal.ink,lineHeight:1.45}}>
          <div className="kaus-nowrap-wide">f(x)/g(x) ≈</div>
          <div className="kaus-nowrap-wide">
            <span style={{color:pal.warmT}}>f′(a)·(x−a)</span> / <span style={{color:pal.sandT}}>g′(a)·(x−a)</span>
          </div>
        </div>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.4rem",fontWeight:800,
          color:pal.sageT,marginTop:"0.35rem"}}>
          = f′(a) / g′(a)
        </div>
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
        lineHeight:1.7,fontWeight:400,marginTop:"0.75rem"}}>{tr(<>
        The <b style={{color:pal.warmT}}>(x−a)</b> cancels, exactly as it did in the factoring move,
        and what is left is the ratio of the two slopes. The 0/0 was never a wall: it was the
        shared factor (x−a) hiding in both the top and the bottom.
      </>, <>Il <b style={{color:pal.warmT}}>(x−a)</b> si semplifica, esattamente come nella mossa della scomposizione, e quello che resta è il rapporto delle due pendenze. Lo 0/0 non è mai stato un muro: era il fattore comune (x−a) nascosto sia sopra sia sotto.</>)}</div>
      <div style={{marginTop:"0.75rem",padding:"0.7rem 0.9rem",borderRadius:12,
        border:`2px solid #A32D2D`,background:dark?"rgba(163,45,45,0.14)":"rgba(163,45,45,0.11)"}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
          letterSpacing:"0.1em",textTransform:"uppercase",color:TXT("#A32D2D", dark),marginBottom:"0.25rem"}}>{tr(<>
          The trap everyone falls into once
        </>, <>La trappola in cui tutti cadono una volta</>)}</div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
          lineHeight:1.65,fontWeight:400}}>{tr(<>
          Differentiate the top and the bottom separately, and keep them in a fraction.
          There is a separate rule for differentiating a fraction as one object, and it looks{" "}
          <b style={{color:TXT("#A32D2D", dark)}}>nothing</b> like this one: if you have met it already, do not reach for it here.
        </>, <>Deriva numeratore e denominatore separatamente, e tienili in una frazione. C'è una regola diversa per derivare una frazione come oggetto unico, e non assomiglia <b style={{color:TXT("#A32D2D", dark)}}>per niente</b> a questa: se l'hai già incontrata, qui non usarla.</>)}</div>
      </div>
    </KeyIdea>
    </>}
    <Next dark={dark} onClick={next} label={tr("Run one all the way through →", "Svolgine uno fino in fondo →")}/>
  </>
}

function Lim_S5B({next, dark}) {
  // THE FIGURE REF TRAVELS WITH THE FIGURE. The worked example ends on a
  // drawing of y = x and y = sin x lying on top of each other, and that svg
  // is measured by useFigK so its labels scale: moving the block without
  // its ref left `figRef is not defined` and the chapter refused to open.
  // Caught by allslides, which loads every slide and reports page errors,
  // and NOT by the build or by scopecheck: a missing identifier inside JSX
  // is a runtime fault, so after every split the chapter gets walked.
  const figRef = useRef(null), figK = useFigK(figRef)
  const pal = P(dark)
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  return<>
    <SlideIntro dark={dark} beats={[
      {mood:"challenge",eyebrow:"Coach Pi",
       text:tr("One example, every step out loud, and then the honest part: the one thing it still does not prove.", "Un esempio, ogni passo ad alta voce, e poi, per correttezza, l'unica cosa che non dimostra ancora.")},
    ]}/>
    <div style={{marginTop:"1.9rem",marginBottom:"0.5rem"}}>
      <SlideEyebrow dark={dark} color={pal.sage}>{tr(<>Work one all the way through</>, <>Svolgine uno fino in fondo</>)}</SlideEyebrow>
    </div>
    {/* AND THEN SAY WHAT THE SLIDE IS FOR. The eyebrow is an instruction and
        the next thing on the screen was a card header naming the example, so
        the slide had a label and no claim: a reader could not tell from the
        top that the point of it is the caveat at the foot, that the rule
        CONFIRMS this limit and does not establish it. The line is that
        caveat, said once at the top in the slide's own words. */}
    <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.42rem,5.6vw,1.72rem)",fontWeight:800,
      color:pal.ink,lineHeight:1.25,margin:"0.4rem 0 1rem"}}>{tr(<>
      Every step, and then <span style={{color:pal.sageT}}>the one thing it does not prove.</span></>, <>Ogni passo, e poi <span style={{color:pal.sageT}}>l'unica cosa che non dimostra.</span></>)}
    </div>
    {/* Flavour `work`: sin x over x is done for the learner line by line
        just above; this is the same two lines with the trig swapped. */}
    {/* The tip names the trap, which here is a memorised answer belonging
        to a different limit, rather than walking the derivative of the
        numerator and repeating the third hint in substance. The tip is the
        frame, the hint is the move. */}
    {/* The slide closed on a question asking the reader to run, alone, the
        move the slide had just walked through. The reading ends when the
        reading is finished; Practice is where it is tested. */}

    {/* Worked example */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3,duration:0.4}}
      style={{borderRadius:12,overflow:"hidden",marginBottom:"0.9rem"}}>
      <div style={{background:dark?"#1a1208":"#fff8ee",padding:"0.6rem 1rem",
        borderBottom:`2px solid ${pal.sand}33`}}>
        {tr(<><span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
          color:pal.sandT,fontWeight:700,letterSpacing:"0.07em"}}>
          Worked example: lim(x→0) sin(x)/x
        </span></>, <><span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
          color:pal.sandT,fontWeight:700,letterSpacing:"0.07em"}}>Esempio svolto: lim(x→0) sin(x)/x</span></>)}
      </div>
      <div className="kaus-cardx" style={{background:dark?"#120e04":"#fffcf5",
        padding:"1rem 1.2rem",fontFamily:"'Fraunces',serif",
        fontSize:"1.3rem",color:pal.ink,lineHeight:2.1}}>
        <div style={{display:"flex",flexDirection:"column",gap:"0.35rem",
          paddingLeft:"1rem",borderLeft:`3px solid ${pal.sand}44`}}>
          <div>{tr(<>At x=0: sin(0)/0 = <strong style={{color:TXT("#A32D2D", dark)}}>0/0</strong>, indeterminate. L’Hôpital applies.</>, <>In x=0: sin(0)/0 = <strong style={{color:TXT("#A32D2D", dark)}}>0/0</strong>, indeterminata. De l'Hôpital si applica.</>)}</div>
          <div>{tr(<>Differentiate top: d/dx sin(x) = <strong style={{color:pal.warmT}}>cos(x)</strong></>, <>Deriva il numeratore: d/dx sin(x) = <strong style={{color:pal.warmT}}>cos(x)</strong></>)}</div>
          <div>{tr(<>Differentiate bottom: d/dx x = <strong style={{color:pal.sageT}}>1</strong></>, <>Deriva il denominatore: d/dx x = <strong style={{color:pal.sageT}}>1</strong></>)}</div>
          {/* The answer the whole worked example is for steps UP from the
              1.16rem block around it. At 1.15rem it renders a hair smaller
              than the working above it, the same fault S1's hero paragraph
              avoids. */}
          <div>{tr(<>New limit: lim(x→0) cos(x)/1 = <strong style={{color:pal.sandT,fontSize:"1.7rem"}}>1</strong></>, <>Nuovo limite: lim(x→0) cos(x)/1 = <strong style={{color:pal.sandT,fontSize:"1.7rem"}}>1</strong></>)}</div>
          <div style={{marginTop:"0.5rem",fontSize:"1.12rem",lineHeight:1.6}}>{tr(<>
            One honest caveat, because this chapter is about what establishes what:{" "}
            d/dx sin x = cos x is itself proved from lim(x→0) sin(x)/x = 1. So here L’Hôpital{" "}
            <strong>confirms</strong> the answer, it does not establish it.
          </>, <>Un'avvertenza doverosa, perché questo capitolo parla di che cosa stabilisce che cosa: d/dx sin x = cos x si dimostra a sua volta a partire da lim(x→0) sin(x)/x = 1. Quindi qui de l'Hôpital <strong>conferma</strong> la risposta, non la stabilisce.</>)}</div>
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
            <svg ref={figRef} role="img" aria-label={tr("Two curves plotted together on a small frame either side of zero: a thick pale straight line, y = x, and a thinner line, y = sin x, drawn over it. The two run together through the middle of the window and only begin to part at its outer edges, which is why the ratio is 1 only in the limit. A dot marks the origin they both pass through.", "Due curve disegnate insieme su una piccola griglia da una parte e dall'altra dello zero: una retta spessa e chiara, y = x, e una linea più sottile, y = sin x, disegnata sopra. Le due corrono insieme nel mezzo della finestra e cominciano a separarsi solo ai bordi esterni, ed è per questo che il rapporto è 1 solo al limite. Un punto segna l'origine per cui passano entrambe.")}
              viewBox={`0 0 ${W} ${H}`} width="100%" style={{display:"block"}}>
              <line x1={10} y1={py(0)} x2={W-10} y2={py(0)} stroke={dark?"#4a4038":"#c4bfb8"} strokeWidth={1}/>
              <line x1={px(0)} y1={8} x2={px(0)} y2={H-8} stroke={dark?"#4a4038":"#c4bfb8"} strokeWidth={1}/>
              <path d={path(v=>v)} fill="none" stroke={pal.sage} strokeWidth={4} strokeLinecap="round" opacity={0.55}/>
              <path d={path(Math.sin)} fill="none" stroke={pal.warm} strokeWidth={2.4} strokeLinecap="round"/>
              {/* Filled: the hollow ring is this module’s glyph for a point
                  that does not exist, and both curves pass through 0 fine. */}
              <circle cx={px(0)} cy={py(0)} r={5} fill={pal.sand} stroke="#fff" strokeWidth={2}/>
              {/* THE TOP RIGHT IS WHERE THE CURVES GO. Both climb from the
                  bottom left to the top right, so a label parked in that
                  corner has the thick sage line drawn straight through it.
                  It was already so at 390 and worse once the type grew to
                  clear the readability floor. The top left is the one
                  quadrant both curves leave empty, because either side of
                  zero they sit below the axis there. */}
              <text x={14} y={22} fontSize={figPx(12.2, figK, 14)} fontFamily="DM Mono"
                fill={TXT(pal.sage, dark)} fontWeight="bold">y = x</text>
              <text x={14} y={40} fontSize={figPx(12.2, figK, 14)} fontFamily="DM Mono"
                fill={TXT(pal.warm, dark)} fontWeight="bold">y = sin x</text>
            </svg>
            <div style={{textAlign:"center",fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
              color:pal.ink,lineHeight:1.6,marginTop:"0.3rem"}}>{tr(<>
              This close to 0, the two curves lie on top of each other.
              That overlap <strong style={{color:pal.sandT}}>is</strong> the ratio 1.
            </>, <>Così vicino a 0, le due curve stanno una sopra l'altra. Quella sovrapposizione <strong style={{color:pal.sandT}}>è</strong> il rapporto 1.</>)}</div>
          </div>
        })()}
      </div>
    </motion.div>

    {/* NOT GATED, AND THE GATE WAS A DEAD END. This block held the badge
        and the only way off the slide behind `formGuess!==null`, and the
        question that used to set `formGuess` was removed from this slide in
        an earlier round ("the reading ends when the reading is finished;
        Practice is where it is tested"), leaving nothing in the file that
        ever calls setFormGuess. So a reader who reached limits slide 9 had
        no badge, no verdict and no way on: only Previous and the chapter
        rail. Found by handson, which reported this as the one slide in the
        project with nothing on it to work at all. */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label={tr("L’Hôpital: 0/0 or ∞/∞ → differentiate top and bottom", "de l'Hôpital: 0/0 o ∞/∞ → deriva numeratore e denominatore")}/>
      <Next dark={dark} onClick={next} label={tr("Cornering a function you cannot hold →", "Mettere all'angolo una funzione che non riesci a tenere →")}/>
    </motion.div>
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
  const figRef = useRef(null), figK = useFigK(figRef)
  const pal = P(dark)
  const [ans, setAns] = useState(null)
  const ok = ans

  // Pi used to watch this question in silence. A missed answer now gets a
  // real hand on the first miss, because a second blind guess teaches
  // nothing.
  const pi = useCoachCompanion({
    dark,
    wrongThreshold: 1,
    enabled: !ans,
  })
  // The prediction is a commit and is recorded, for the same reason the
  // pen test on S4 is.
  const predTally = useSlideTallies()
  const [predicted, setPredicted] = useState(null)
  const [dragX, setDragX] = useState(1.3)

  useEffect(()=>{ return piPresence("exploring",7000) },[])

  const W=SQ_W, H=SQ_H

  // Live values driven by the drag control below: the reader moves x.
  const toScreenX = v => W/2 + v*(W/3)
  const toScreenY = v => H/2 - v*(H/3)
  const dragG = Math.abs(dragX)
  const dragH = -Math.abs(dragX)
  // null, not 0: 1/x is undefined at 0, so f has no value there. Printing
  // 0.00 would assert the one thing this module keeps saying is false.
  const dragF = dragX===0 ? null : dragX*Math.sin(1/dragX)
  const nearZero = Math.abs(dragX) < 0.08

  return <>
    <CoachTakeover {...pi.takeoverProps}/>
    {/* Pi’s line names where the cage comes from, which is the part
        students actually get stuck on. */}
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:tr("A cage almost always comes from one bounded factor, and here that factor is the sine.", "Una gabbia viene quasi sempre da un solo fattore limitato, e qui quel fattore è il seno.") },
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={pal.sand}>{tr(<>The Squeeze Theorem</>, <>Il teorema del confronto</>)}</SlideEyebrow>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
        color:pal.ink,marginBottom:"0.5rem"}}>{tr(<>
        Some functions wobble so hard near a point that you cannot get a grip on them at all.
      </>, <>Alcune funzioni oscillano così forte vicino a un punto che non riesci proprio ad afferrarle.</>)}</div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.98rem,8.3vw,2.76rem)",fontWeight:800,letterSpacing:"-0.015em",
        color:pal.warmT,lineHeight:1.18,marginBottom:"0.5rem"}}>{tr(<>
        So you corner them instead.
      </>, <>Allora le metti all'angolo.</>)}</div>
      {/* THE THREAD: this slide opens from what the last one left behind,
          so the chapter reads as one argument rather than nine topics. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.24rem,4vw,1.34rem)",
        fontWeight:500,color:pal.ink,lineHeight:1.6,
        marginTop:"0.75rem",marginBottom:"1rem",
        padding:"0.85rem 1rem",borderRadius:14,
        borderLeft:`5px solid ${pal.sand}`,
        background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>{tr(<>
        Every method so far has needed the function to behave: substitute it, rewrite it,
        differentiate it. Some functions do none of that. <b style={{color:pal.sandT,fontWeight:800}}>They oscillate infinitely fast
        right where you want to look</b>, and there is nothing to take hold of.
      </>, <>Ogni metodo finora aveva bisogno che la funzione si comportasse bene: sostituirla, riscriverla, derivarla. Alcune funzioni non fanno niente di tutto questo. <b style={{color:pal.sandT,fontWeight:800}}>Oscillano infinitamente in fretta proprio dove vuoi guardare</b>, e non c'è niente a cui aggrapparsi.</>)}</div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
        color:pal.ink,lineHeight:1.7,marginBottom:"0.9rem"}}>{tr(<>
        Build a cage of two simpler functions around the wild one.
        If the cage closes, the wild function has nowhere left to go.
      </>, <>Costruisci una gabbia di due funzioni più semplici attorno a quella selvaggia. Se la gabbia si chiude, la funzione selvaggia non ha più nessun posto dove andare.</>)}</div>
    </motion.div>

    {/* The theorem */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.2,duration:0.4}}
      style={{borderRadius:12,overflow:"hidden",marginBottom:"0.9rem",
        border:`2px solid ${pal.sand}44`}}>
      <div className="kaus-cardx" style={{background:dark?"rgba(168,137,62,0.15)":"rgba(168,137,62,0.11)",
        padding:"0.9rem 1.2rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
          color:pal.sandT,fontWeight:700,marginBottom:"0.5rem"}}>{tr(<>The Squeeze Theorem</>, <>Il teorema del confronto</>)}</div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
          color:pal.ink,lineHeight:1.85}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",fontWeight:700,
            color:pal.ink,lineHeight:1.4,letterSpacing:"-0.015em",marginBottom:"0.4rem"}}>
            <span style={{color:pal.warmT}}>g(x)</span> ≤ <span style={{color:pal.sandT}}>f(x)</span> ≤ <span style={{color:pal.sageT}}>h(x)</span>
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.65}}>{tr(<>
            near a, with <strong style={{color:pal.sageT}}>lim g = lim h = L</strong>,
            forces <strong style={{color:pal.sandT}}>lim f = L</strong>.
          </>, <>vicino ad a, con <strong style={{color:pal.sageT}}>lim g = lim h = L</strong>, costringe <strong style={{color:pal.sandT}}>lim f = L</strong>.</>)}</div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.7,marginTop:"0.4rem"}}>{tr(<>
            f is trapped between g and h. If the trap closes to L, f has no escape.
          </>, <>f è intrappolata tra g e h. Se la trappola si chiude su L, f non ha scampo.</>)}</div>
          {/* THE THEOREM'S CLAIM IS LITERALLY A PICTURE AND WAS A SENTENCE.
              The slide’s only drawing is the live cage, which does not mount
              until the prediction below is answered, so the statement sat
              1200px above anything that showed what it meant. This is the
              same claim as a shape: two walls pinching shut and a curve that
              cannot get out between them. */}
          <svg ref={figRef} width="100%" height="118" viewBox="0 0 300 118" role="img"
            aria-label={tr("Two boundary curves closing together towards one value, with a wobbling curve trapped between them.", "Due curve di confine che si chiudono insieme verso un solo valore, con una curva che oscilla intrappolata tra loro.")}
            style={{marginTop:"0.8rem",display:"block"}}>
            <line x1="8" y1="59" x2="292" y2="59" stroke={pal.bdr} strokeWidth="1.5"/>
            {/* the upper wall, coming down */}
            <path d="M 12 10 Q 150 22 262 56" fill="none" stroke={pal.sage}
              strokeWidth="3" strokeLinecap="round"/>
            {/* the lower wall, coming up */}
            <path d="M 12 108 Q 150 96 262 62" fill="none" stroke={pal.warm}
              strokeWidth="3" strokeLinecap="round"/>
            {/* the wild one, wobbling inside and pinched to nothing */}
            <path d="M 14 36 L 30 86 L 46 26 L 62 92 L 80 30 L 98 86 L 118 38
                     L 138 80 L 158 44 L 178 74 L 198 48 L 216 70 L 234 53
                     L 250 64 L 262 59"
              fill="none" stroke={pal.sand} strokeWidth="2.5" strokeLinecap="round"/>
            <circle cx="262" cy="59" r="5" fill={pal.sand}/>
            <text x="272" y="56" fontSize={figPx(12.2, figK, 13)} fontWeight="800"
              fill={TXT(pal.sand, dark)} fontFamily="'DM Mono',monospace">L</text>
          </svg>
          <div style={{display:"flex",gap:"0.9rem",flexWrap:"wrap",marginTop:"0.35rem"}}>
            {[[tr("g, the floor", "g, il pavimento"),pal.warm],[tr("f, the wild one", "f, quella selvaggia"),pal.sand],[tr("h, the ceiling", "h, il soffitto"),pal.sage]].map(([t,c])=>(
              <span key={t} style={{display:"inline-flex",alignItems:"center",gap:"0.35rem",
                fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
                color:TXT(c, dark)}}>
                <span aria-hidden="true" style={{width:16,height:3,borderRadius:2,background:c}}/>
                {t}
              </span>
            ))}
          </div>
        </div>
      </div>
    </motion.div>


    {/* Visual: x*sin(1/x) squeezed between +/-|x|. The reader predicts
        first, then drags x. */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3,duration:0.4}}
      style={{background:dark?"#1a1510":"#faf7f2",
        border:`2px solid ${pal.warm}44`,borderRadius:16,padding:"1rem",marginBottom:"0.9rem"}}>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
        marginBottom:"0.8rem",lineHeight:1.7}}>{tr(<>
        f(x) = x·sin(1/x) oscillates wildly near 0, yet it is always between{" "}
        <strong style={{color:pal.warmT}}>−|x|</strong> and <strong style={{color:pal.sageT}}>+|x|</strong>.
      </>, <>f(x) = x·sin(1/x) oscilla selvaggiamente vicino a 0, eppure sta sempre tra <strong style={{color:pal.warmT}}>−|x|</strong> e <strong style={{color:pal.sageT}}>+|x|</strong>.</>)}</div>

      {predicted===null ? (
        <div style={{padding:"0.9rem 1rem",borderRadius:12,
          background:dark?"rgba(168,137,62,0.12)":"rgba(168,137,62,0.11)",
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
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
              letterSpacing:"0.12em",textTransform:"uppercase",color:pal.sandT,
              marginBottom:"0.35rem"}}>{tr(<>Predict first</>, <>Prima prevedi</>)}</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"2rem",fontWeight:700,
              color:pal.ink,letterSpacing:"-0.02em",lineHeight:1.25}}>{tr(<>
              f(x) = <span style={{color:pal.sandT}}>x</span>·sin(1/<span style={{color:pal.sandT}}>x</span>)
            </>, <>f(x) = <span style={{color:pal.sandT}}>x</span>·sin(1/<span style={{color:pal.sandT}}>x</span>)</>)}</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
              lineHeight:1.65,marginTop:"0.5rem"}}>{tr(<>
              As x shrinks towards 0, does f <b style={{color:pal.sandT}}>settle at 0</b>?
            </>, <>Quando x si riduce verso 0, f <b style={{color:pal.sandT}}>si assesta su 0</b>?</>)}</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:600,color:pal.ink,
              lineHeight:1.65,marginTop:"0.3rem"}}>{tr(<>
              And sin(1/x) on its own oscillates forever and settles nowhere.
            </>, <>E sin(1/x) da sola oscilla per sempre e non si assesta da nessuna parte.</>)}</div>
          </div>
          <div style={{display:"flex",gap:"0.6rem",flexWrap:"wrap"}}>
            <motion.button whileHover={{y:-2}} whileTap={{scale:0.96}}
              onClick={()=>{setPredicted(true);predTally.mark("predict", true, true)}}
              style={{flex:"1 1 150px",padding:"0.7rem 0.6rem",borderRadius:12,
                border:`2px solid ${pal.sage}`,
                background:"transparent",color:pal.sageT,fontFamily:"'DM Mono',monospace",
                fontWeight:700,fontSize:"1.12rem",cursor:"pointer"}}>{tr(<>
              Yes, f(x) → 0 anyway
            </>, <>Sì, f(x) → 0 comunque</>)}</motion.button>
            <motion.button whileHover={{y:-2}} whileTap={{scale:0.96}}
              onClick={()=>{setPredicted(false);predTally.mark("predict", false, true)}}
              style={{flex:"1 1 150px",padding:"0.7rem 0.6rem",borderRadius:12,
                border:`2px solid ${pal.warm}`,
                background:"transparent",color:pal.warmT,fontFamily:"'DM Mono',monospace",
                fontWeight:700,fontSize:"1.12rem",cursor:"pointer"}}>{tr(<>
              No, it keeps wobbling
            </>, <>No, continua a oscillare</>)}</motion.button>
          </div>
        </div>
      ) : (
        <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}>
          {/* WHAT WAS ASKED, AND WHAT YOU SAID, STAY ON THE PAGE. Committing
              used to swap the whole asking panel out for this playground, so
              the function, the question and the reader's own call all left
              at once, and the note that sin(1/x) settles nowhere, which is
              the fact the playground is about, went with them. */}
          <div style={{display:"flex",flexWrap:"wrap",alignItems:"baseline",gap:"0.3rem 0.7rem",
            padding:"0.6rem 0.8rem",borderRadius:12,marginBottom:"0.8rem",
            borderLeft:`4px solid ${predicted?pal.sage:pal.warm}`,
            background:dark?`${pal.sand}12`:`${pal.sand}0a`}}>
            {tr(<><span style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,
              color:pal.ink}}>f(x) = x·sin(1/x)</span>
            <span style={{fontSize:"1.2rem",color:pal.ink2}}>
              does it settle at 0? You called it:{" "}
              <b style={{color:TXT(predicted?pal.sage:pal.warm, dark)}}>
                {predicted ? "yes" : "no"}</b>
            </span></>, <><span style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,
              color:pal.ink}}>f(x) = x·sin(1/x)</span><span style={{fontSize:"1.2rem",color:pal.ink2}}>si assesta su 0? Hai detto: <b style={{color:TXT(predicted?pal.sage:pal.warm, dark)}}>{predicted ? "yes" : "no"}</b></span></>)}
            {/* "sin(1/x) on its own oscillates forever and settles nowhere"
                is printed word for word in the card the reader called this
                from, a few centimetres up the page. The strip's job is to
                hold what they called, not to re-argue the set-up. */}
          </div>
          {/* The SVG fills the card rather than being capped at 320px
              inside a much wider one, which makes the one visual that shows
              the cage look like an afterthought. The shaded cage region
              itself, upper bound down to lower bound, is drawn too, so the
              metaphor in the text above, building a cage of two simpler
              functions, is something you can SEE closing in rather than two
              dashed lines to compare by eye. */}
          {/* The text above calls it a cage of two simpler functions. The
              picture is the cage closing, and the one measurement that
              matters is how much room is left between the two walls at the
              reader’s current x: that gap is what goes to nothing. */}
          <svg role="img" aria-label={tr(`A numbered frame with two dashed curves forming a wedge that pinches shut at the origin: an upper wall at plus the size of x and a lower wall at minus it, with the space between them shaded. A third curve wanders inside the shaded wedge, never leaving it. At x equals ${say(dragX)} the wedge is ${say(dragG-dragH)} tall and the wandering curve ${dragF===null ? "has no value at all, since the formula divides by x" : `sits at ${say(dragF)} inside it`}.`, `Una griglia numerata con due curve tratteggiate che formano un cuneo che si chiude nell'origine: una parete superiore a più la grandezza di x e una inferiore a meno, con lo spazio tra loro ombreggiato. Una terza curva vaga dentro il cuneo ombreggiato, senza mai uscirne. In x uguale a ${say(dragX)} il cuneo è alto ${say(dragG-dragH)} e la curva vagante ${dragF===null ? "non ha nessun valore, visto che la formula divide per x" : `sta a ${say(dragF)} lì dentro`}.`)}
            viewBox={`0 0 ${W} ${H}`} width="100%" style={{display:"block"}}>
            {/* The cage closes on a number, so the frame carries numbers.
                With +/-0.5 and +/-1 on both axes the gap between +|x| and
                -|x| at a given x is visibly 2|x|, which is the squeeze
                argument drawn; two bare hairlines show none of that. Mapping
                here is x to W/3 px per unit, y to H/3 px per unit. */}
            <Axes ox={W/2} oy={H/2} W={W} H={H} sx={W/3} sy={H/3} dark={dark} part="lines"/>
            {SQ_CAGE&&<polygon points={SQ_CAGE} fill={pal.sand} opacity={dark?0.14:0.1}/>}
            {SQ_UPPER_D&&<path d={SQ_UPPER_D} fill="none" stroke={pal.sage} strokeWidth={2} strokeDasharray="5,3"/>}
            {SQ_LOWER_D&&<path d={SQ_LOWER_D} fill="none" stroke={pal.warm} strokeWidth={2} strokeDasharray="5,3"/>}
            {SQ_F_D&&<path d={SQ_F_D} fill="none" stroke={pal.sand} strokeWidth={2}/>}
            {/* The module’s hole glyph, not a filled marker: a filled sand
                dot here is built exactly like the live value marker below
                it and reads as f(0) = 0. */}
            <circle cx={W/2} cy={H/2} r={7} fill={dark?"#1a1510":"#faf7f2"} stroke={pal.sand} strokeWidth={2.5}/>
            <text x={W-56} y={22} fontSize={14} fontFamily="DM Mono" fill={TXT(pal.sage, dark)} fontWeight="bold">+|x|</text>
            <text x={W-56} y={H-8} fontSize={14} fontFamily="DM Mono" fill={TXT(pal.warm, dark)} fontWeight="bold">−|x|</text>
            <text x={W/2+10} y={H/2-12} fontSize={14} fontFamily="DM Mono" fill={TXT(pal.sand, dark)} fontWeight="bold">f(x)</text>
            {/* The cage at the x the student is currently dragging to */}
            <line x1={toScreenX(dragX)} y1={toScreenY(dragG)} x2={toScreenX(dragX)} y2={toScreenY(dragH)}
              stroke={pal.ink2} strokeWidth={1.5} strokeDasharray="3,3" opacity={0.6}/>
            <circle cx={toScreenX(dragX)} cy={toScreenY(dragG)} r={5} fill={pal.sage} stroke="#fff" strokeWidth={2}/>
            <circle cx={toScreenX(dragX)} cy={toScreenY(dragH)} r={5} fill={pal.warm} stroke="#fff" strokeWidth={2}/>
            {/* At x = 0 there is no f to mark: the hole glyph at the
                origin is the whole statement, and a live marker drawn there
                too would say f(0) exists after all. */}
            {dragF!==null&&<motion.circle initial={{cx:toScreenX(dragX),cy:toScreenY(dragF)}} cx={toScreenX(dragX)} cy={toScreenY(dragF)} r={8}
              fill={pal.sand} stroke="#fff" strokeWidth={2.5}
              animate={{cx:toScreenX(dragX), cy:toScreenY(dragF)}}
              transition={{type:"spring",stiffness:340,damping:28}}/>}
            {/* The numbers go on last: an SVG has no z-index, so drawn
                where the axes are they end up under the curve. */}
            <Axes ox={W/2} oy={H/2} W={W} H={H} sx={W/3} sy={H/3} dark={dark} part="labels"/>
          </svg>

          <div style={{margin:"0.8rem 0 0.2rem"}}>
            {/* The point of the drag, in three chips. */}
            <ActionPill dark={dark} col={pal.sand} icon="→" axis="in">{tr(<>Drag x towards 0</>, <>Trascina x verso 0</>)}</ActionPill>
            <NumberDrag dark={dark} value={dragX} onChange={setDragX} min={-1.5} max={1.5} step={0.01}
              ariaLabel={tr("x, moving towards zero", "x, che si muove verso zero")} valueText={`x = ${dragX.toFixed(2)}`}
              color={pal.sand} leftLabel="−1.5" rightLabel="+1.5"/>
          </div>

          {/* What this slide teaches is that the cage width goes to 0, so
              that number is the hero readout, live, with the three trapped
              values under it in the colours of their own curves in the graph
              above. Buried in one small grey monospace line it is something
              the reader is told rather than watches. */}
          <div style={{textAlign:"center",marginTop:"0.7rem",marginBottom:"0.6rem"}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
              color:pal.ink2,letterSpacing:"0.06em",textTransform:"uppercase",fontWeight:700}}>{tr(<>
              cage width
            </>, <>larghezza della gabbia</>)}</div>
            <motion.div key={(dragG-dragH).toFixed(2)} initial={{scale:1.25}} animate={{scale:1}}
              transition={{type:"spring",stiffness:420,damping:17}}
              style={{fontFamily:"'DM Mono',monospace",fontSize:"clamp(1.9rem,8vw,2.6rem)",fontWeight:800,
                color:TXT(nearZero?pal.sageT:pal.sandT, dark),lineHeight:1.15}}>
              {(dragG-dragH).toFixed(2)}
            </motion.div>
          </div>
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:"0.5rem",marginBottom:"0.6rem"}}>
            {[
              {k:"lo", c:pal.warm, lab:"−|x|", v:dragH.toFixed(2)},
              {k:"f",  c:pal.sand, lab:"f(x)", v:dragF===null ? "·" : dragF.toFixed(2)},
              {k:"hi", c:pal.sage, lab:"+|x|", v:dragG.toFixed(2)},
            ].map(({k,c,lab,v})=>(
              <div key={k} style={{borderRadius:12,padding:"0.5rem 0.3rem",textAlign:"center",
                border:`2px solid ${c}`,background:dark?`${c}14`:`${c}0a`}}>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",color:pal.ink2}}>{lab}</div>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.4rem",fontWeight:800,color:TXT(c, dark)}}>{v}</div>
              </div>
            ))}
          </div>

          <div style={{textAlign:"center",fontFamily:"'Fraunces',serif",
            fontSize:"1.3rem",color:pal.sandT,fontWeight:700,lineHeight:1.65}}>
            {!nearZero
              ? <>{tr(<>Keep going. The cage closes on f from both sides at once.</>, <>Continua. La gabbia si chiude su f da entrambe le parti insieme.</>)}</>
              : predicted
                ? dragF===null
                  ? <>{tr(<>Exactly as you predicted, and with nothing in the middle to predict it from: the cage has shut to 0.00, f has no value here at all, and the limit is 0 regardless.</>, <>Esattamente come avevi previsto, e senza niente nel mezzo da cui prevederlo: la gabbia si è chiusa a 0,00, f qui non ha proprio valore, e il limite è 0 lo stesso.</>)}</>
                  : <>{tr(<>Exactly as you predicted: the cage is </>, <>Esattamente come avevi previsto: la gabbia è larga </>)}{(dragG-dragH).toFixed(2)}{tr(<> wide and f had nowhere to go but 0.</>, <> e f non aveva nessun posto dove andare se non 0.</>)}</>
                : dragF===null
                  ? <>{tr(<>The cage has shut to 0.00. f has no value here at all, and the limit is 0 anyway. That is the point.</>, <>La gabbia si è chiusa a 0,00. f qui non ha proprio valore, e il limite è 0 comunque. È questo il punto.</>)}</>
                  : <>{tr(<>The cage closed to </>, <>La gabbia si è chiusa a </>)}{(dragG-dragH).toFixed(2)}{tr(<> anyway, so f was trapped down to 0 while still oscillating.</>, <> comunque, quindi f è stata intrappolata fino a 0 mentre continuava a oscillare.</>)}</>}
          </div>
        </motion.div>
      )}
    </motion.div>

    {/* THE ARGUMENT NOW FOLLOWS THE PREDICTION. This card proves the
        theorem and shows where a cage comes from, and it used to sit between
        the statement and the one question on the slide, so three hundred and
        thirty words were read before the reader was asked whether a function
        that oscillates infinitely fast can settle at all. That question
        needs no proof to have an opinion about, and the proof reads better
        once the reader has watched the cage close with their own hand. It
        still comes before the x²·sin(1/x²) question below, which does depend
        on the sine bound this card supplies. */}
    {/* Two holes closed here. The theorem stated and never argued reads
        as one more thing to accept; its proof is one sentence long in the
        inequality language this module has been building since S0, and that
        sentence is far more memorable than the statement. And the slide’s own
        question asks the reader to squeeze x^2*sin(1/x^2), which needs the
        step "a sine is never outside [-1, 1], so multiplying it by x^2 gives
        a cage of +/-x^2". That step is assumed by the graph and otherwise
        stated nowhere on screen; it is the second half of this card. */}
    <KeyIdea dark={dark} col={pal.sage} kicker={tr("Why the cage argument is airtight", "Perché l'argomento della gabbia è a prova di bomba")}
      reach={[
        <>{tr(<>Whenever the expression contains a factor that wobbles but never grows: sin, cos, or
          anything you can bound between two numbers.</>, <>Ogni volta che l'espressione contiene un fattore che oscilla ma non cresce mai: sin, cos, o qualunque cosa tu possa limitare tra due numeri.</>)}</>,
        <>{tr(<>Squeeze is the only one of these tools that copes with a function having no limit of
          its own.</>, <>Il confronto è l'unico di questi strumenti che si arrangia con una funzione che non ha un limite proprio.</>)}</>,
      ]}>{tr(<>
      If f is caught between two numbers that are <span style={{color:pal.sageT}}>both within a margin
      of L</span>, then f is within that margin of L too.
      </>, <>Se f è presa tra due numeri che stanno <span style={{color:pal.sageT}}>entrambi entro un margine da L</span>, allora anche f sta entro quel margine da L.</>)}<div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
        lineHeight:1.7,fontWeight:400,marginTop:"0.5rem"}}>{tr(<>
        The proof ends there. Pick any margin: past some point g and h are inside it, and f
        has been between them all along, so f is inside too. Note what never happened.{" "}
        <b style={{color:pal.warmT}}>f was never evaluated, factored or differentiated.</b> It is
        pinned by its neighbours.
      </>, <>La dimostrazione finisce lì. Scegli un margine qualsiasi: da un certo punto in poi g e h ci stanno dentro, e f è sempre stata tra loro, quindi ci sta dentro anche f. Nota che cosa non è mai successo. <b style={{color:pal.warmT}}>f non è mai stata calcolata, scomposta o derivata.</b> È inchiodata dai suoi vicini.</>)}</div>
      <div style={{marginTop:"0.95rem",padding:"0.85rem 1rem",borderRadius:12,
        border:`2px solid ${pal.sand}`,background:dark?`${pal.sand}16`:`${pal.sand}0b`}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
          letterSpacing:"0.1em",textTransform:"uppercase",color:pal.sandT,marginBottom:"0.35rem"}}>{tr(<>
          Where a cage comes from
        </>, <>Da dove viene una gabbia</>)}</div>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.4rem",fontWeight:800,
          color:pal.ink,lineHeight:1.4,marginBottom:"0.45rem"}}>{tr(<>
          −1 ≤ sin(anything) ≤ 1
        </>, <>−1 ≤ sin(qualunque cosa) ≤ 1</>)}</div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
          lineHeight:1.7,fontWeight:400}}>{tr(<>
          Multiply that bound by whatever sits in front of the sine and the cage builds itself.
          A factor of <b style={{color:pal.warmT}}>x</b> gives the cage <b style={{color:pal.warmT}}>±|x|</b>,
          a factor of <b style={{color:pal.sageT}}>x²</b> gives <b style={{color:pal.sageT}}>±x²</b>.
          The wild part cannot escape, because a sine has nowhere to escape to.
        </>, <>Moltiplica quel limite per qualunque cosa stia davanti al seno e la gabbia si costruisce da sola. Un fattore <b style={{color:pal.warmT}}>x</b> dà la gabbia <b style={{color:pal.warmT}}>±|x|</b>, un fattore <b style={{color:pal.sageT}}>x²</b> dà <b style={{color:pal.sageT}}>±x²</b>. La parte selvaggia non può scappare, perché un seno non ha nessun posto dove scappare.</>)}</div>
      </div>
    </KeyIdea>

    {/* Flavour `listen`: the "where a cage comes from" card already said
        what a factor of x squared does to the bound. This checks it came
        back. */}
    {/* The tip names the mode of reasoning, which is the thing that is
        actually strange about squeeze, rather than spelling out the bound on
        the sine and saying the rest is multiplying through, which is hints
        one and two in order with the first step already taken. */}
    <MCQ dark={dark} topic={tr("Building the cage", "Costruire la gabbia")} accent={pal.sand}
      flavour="listen"
      coachTip={tr("You cannot evaluate it at 0, so whatever you claim has to come from outside. That is the only way a squeeze ever works.", "Non puoi calcolarla in 0, quindi qualunque cosa affermi deve venire da fuori. È l'unico modo in cui un confronto funziona.")}
      q={<>{tr(<>A wilder one: the sine now oscillates infinitely fast.{" "}
        <span style={{fontFamily:"'DM Mono',monospace",fontSize:"2rem",fontWeight:800,color:pal.warmT,
          display:"inline-block",padding:"0 0.15em"}}>lim<sub style={{fontSize:"0.68em"}}>x→0</sub> x²·sin(1/x²)</span>{" "}
        <b style={{color:pal.sandT}}>ends up where?</b></>, <>Una più selvaggia: ora il seno oscilla infinitamente in fretta. <span style={{fontFamily:"'DM Mono',monospace",fontSize:"2rem",fontWeight:800,color:pal.warmT,
          display:"inline-block",padding:"0 0.15em"}}>lim<sub style={{fontSize:"0.68em"}}>x→0</sub> x²·sin(1/x²)</span> <b style={{color:pal.sandT}}>dove va a finire?</b></>)}</>}
      hint={[
        <>{tr(<>Only one of the two factors can ever be pinned between fixed numbers. Find it, and say what those numbers are.</>, <>Solo uno dei due fattori si può inchiodare tra numeri fissi. Trovalo, e di' quali sono quei numeri.</>)}</>,
        <>{tr(<>Then multiply the whole inequality through by the other factor, checking its sign so the inequalities keep their direction.</>, <>Poi moltiplica tutta la disuguaglianza per l'altro fattore, controllandone il segno perché le disuguaglianze mantengano il verso.</>)}</>,
        <>{tr(<>Now ask the only remaining question: where do both bounds go as x→0?</>, <>Ora fai l'unica domanda che resta: dove vanno entrambi i limiti quando x→0?</>)}</>,
      ]}
      options={["0","1","∞",tr("undefined", "non definito")]}
      correct={0}
      wrongNotes={[
        null,
        tr("1 would need x² to settle at 1 as x goes to 0, and it goes to 0. The sine is bounded between −1 and 1 and the x² in front of it is being crushed, so the product is crushed with it.", "1 vorrebbe che x² si assestasse su 1 quando x va a 0, e invece va a 0. Il seno è limitato tra −1 e 1 e l'x² davanti viene schiacciato, quindi il prodotto viene schiacciato con lui."),
        tr("Nothing here can run off. The sine never leaves the band between −1 and 1, so the whole thing is trapped between −x² and +x², and both of those go to 0.", "Qui niente può scappare. Il seno non lascia mai la fascia tra −1 e 1, quindi tutto è intrappolato tra −x² e +x², ed entrambi vanno a 0."),
        tr("sin(1/x²) on its own has no limit at 0, and that is the one that catches people. Multiplied by x² it is pinned between −x² and x², and two walls closing on 0 leave it nowhere else to go.", "sin(1/x²) da sola non ha limite in 0, ed è quella che frega la gente. Moltiplicata per x² è inchiodata tra −x² e x², e due pareti che si chiudono su 0 non le lasciano nessun altro posto dove andare."),
      ]}
      explanation={<>
        <ExFormula dark={dark} accent={pal.sand} formula="−x² ≤ x²·sin(1/x²) ≤ x²"
          caption={<>{tr(<>The cage, built because |sin| never exceeds 1. Both walls head to <strong>0</strong> as x→0, so it shuts completely and f has nowhere else to be.</>, <>La gabbia, costruita perché |sin| non supera mai 1. Entrambe le pareti vanno a <strong>0</strong> quando x→0, quindi si chiude del tutto e f non ha nessun altro posto dove stare.</>)}</>}/>
        <ExNote dark={dark} accent={pal.warm} label={tr("What you never needed", "Che cosa non ti è mai servito")}>{tr(<>
          sin(1/x²) itself has no limit at 0 at all, and the argument never needed it to.
        </>, <>sin(1/x²) stessa non ha proprio limite in 0, e l'argomento non ne ha mai avuto bisogno.</>)}</ExNote>
      </>}
      takeaway={<>{tr(<>Squeeze is the tool for when part of an expression has no limit of its own. Bound it, multiply through, and let the walls do the work.</>, <>Il confronto è lo strumento per quando una parte di un'espressione non ha un limite proprio. Limitala, moltiplica, e lascia lavorare le pareti.</>)}</>}
      onAnswer={v=>{if(v){pi.clearWrong();setAns(true)}else{pi.bumpWrong(tr("Do not try to follow the sine. Cage it: −x² ≤ x²·sin(1/x²) ≤ x², then ask where both walls end up.", "Non cercare di seguire il seno. Mettilo in gabbia: −x² ≤ x²·sin(1/x²) ≤ x², poi chiediti dove finiscono entrambe le pareti."))}}}
    />

    {ok&&(
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
        <SlideVerdict dark={dark}/>
        <LevelBadge dark={dark} label={tr("Squeeze: g ≤ f ≤ h, lim g = lim h = L → lim f = L", "Confronto: g ≤ f ≤ h, lim g = lim h = L → lim f = L")}/>
        <Next dark={dark} onClick={next} label={tr("Which infinity grows faster →", "Quale infinito cresce più in fretta →")}/>
      </motion.div>
    )}
  </>
}

// ── S7: Limits at infinity ─────────────────────────────────────────────────────
// One size for the three stages of the infinity calculation on S7, and for
// the result quoted at the end of them. The longest stage is twenty-four
// monospace characters, which does not fit a phone at 1.3rem, so the size
// follows the viewport down to a floor well above the reading minimum.
// MEASURED AT 320, the narrowest width the project supports: the row
// wraps there and gives the formula 194px, and the longest of the three,
// "lim(x→∞) (3x²+2x)/(x²−1)", is 24 monospace characters, so the floor
// has to be 194/24 of an em. At 1.05rem it was 242 and ran 24px out
// through a panel with overflow hidden, which took the end off the limit
// the slide is working. 0.84rem fits it, and nothing changes from 390 up,
// where the preferred 4.3vw has already overtaken the floor.
const STEP_FML = "clamp(0.84rem, 4.3vw, 1.3rem)"

// THE STANDING PROMISE, DRAWN. "However large a number anybody cares to name,
// x gets past it and stays past it" is a claim about every number at once,
// which is exactly the kind of claim prose is worst at and a line with an
// open end is best at. It is also the slide's only anchor in its first
// 2800px: everything above the worked example was reading.
function PastAnyNumber({ dark }) {
  const pal = P(dark)
  // Raw viewBox numbers shrink with the figure, so these labels fell under the
  // readability floor on a 320px phone. figPx asks for a size ON SCREEN and
  // holds it below the reference width, leaving 390 and wider exactly as they were.
  const ref = useRef(null), k = useFigK(ref)
  const Y = 52
  const capS = figPx(13.2, k, 15)
  const cap = (text, size, x) => {
    const half = text.length * size * 0.6 / 2
    return Math.max(half + 3, Math.min(320 - half - 3, x))
  }
  return (
    <svg ref={ref} viewBox="0 0 320 110" style={{width:"100%",display:"block"}} role="img"
      aria-label={tr("A number line with no end. Whatever number is marked on it, x is further along, and the line carries on past both.", "Una retta numerica senza fine. Qualunque numero ci sia segnato, x è più avanti, e la retta prosegue oltre entrambi.")}>
      <defs>
        <marker id="kaus-inf-arrow" viewBox="0 0 10 10" refX="8" refY="5"
          markerWidth="7" markerHeight="7" orient="auto">
          <path d="M0,1 L9,5 L0,9 z" fill={pal.ink2}/>
        </marker>
      </defs>
      <line x1={12} y1={Y} x2={300} y2={Y} stroke={pal.ink2} strokeWidth={2}
        opacity={0.6} markerEnd="url(#kaus-inf-arrow)"/>
      <line x1={95} y1={Y-9} x2={95} y2={Y+9} stroke={TXT(pal.sage, dark)} strokeWidth={2.5}/>
      {/* THE TWO CAPTIONS ARE ON SEPARATE LINES NOW. They shared one, and
          r279 had already had to shorten the second one to keep them apart at
          390. Once the type stopped shrinking with the figure, nineteen mono
          characters came to 229 viewBox units against a box of 320 and the
          two ran straight through each other. One line each, and the first is
          clamped so that a long caption cannot leave the box while still
          sitting as near its own mark as the room allows. */}
      <text x={cap(tr("any number you name", "qualunque numero tu nomini"), capS, 95)} y={Y+27} textAnchor="middle" fontFamily="'DM Mono',monospace"
        fontSize={capS} fontWeight={700} fill={TXT(pal.sage, dark)}>{tr(<>any number you name</>, <>qualunque numero tu nomini</>)}</text>
      <circle cx={228} cy={Y} r={7} fill={pal.warm}
        stroke={dark?"#0e0c08":"#fdf8f0"} strokeWidth={2.2}/>
      <text x={228} y={Y-16} textAnchor="middle" fontFamily="'DM Mono',monospace"
        fontSize={figPx(15, k, 17)} fontWeight={800} fill={TXT(pal.warmT, dark)}>x</text>
      <text x={314} y={Y+48} textAnchor="end" fontFamily="'DM Mono',monospace"
        fontSize={capS} fill={pal.ink2}>{tr(<>still going</>, <>va ancora avanti</>)}</text>
    </svg>
  )
}

function Lim_S7({next, dark}) {
  const pal = P(dark)
  const [x, setX] = useState(5)
  const [ans, setAns] = useState(null)
  const ok = ans

  // Pi used to watch this question in silence. A missed answer now gets a
  // real hand on the first miss, because a second blind guess teaches
  // nothing.
  const pi = useCoachCompanion({
    dark,
    wrongThreshold: 1,
    enabled: !ans,
  })

  useEffect(()=>{ return piPresence("exploring",7000) },[])

  // f(x) = (3x²+2x)/(x²-1)
  const fx = (3*x*x + 2*x) / (x*x - 1)

  return <>
    <CoachTakeover {...pi.takeoverProps}/>
    {/* Pi’s line is the actual reading instruction for the algebra
        below. */}
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:tr("Compare the top and bottom degrees before you divide anything: that comparison already knows the answer.", "Confronta i gradi di numeratore e denominatore prima di dividere qualunque cosa: quel confronto conosce già la risposta.") },
    ]}/>
    {/* A route: one beat at a time, the way on says where it goes, and
        nothing the reader has not reached yet sits below them. */}
    {/* THE SLIDE WAS A ROUTE AND IS NOW A PAGE. It ran through `Path`, the
        shared component that shows one beat at a time and takes the
        previous one off the screen when you press the way on. Simone,
        pointing at Combinatorics: "fai cliccare dei tasti come continue per
        poi far ricomparire una nuova cosa sulla stessa slide con sopra
        delle scritte, non e bello ne ordinato ... a questo punto allora li
        fai apparire direttamente sotto dopo aver finito". Combinatorics
        stacks: a slide is one page that grows downward and the only
        Continue is the one that leaves it. So the beats are stretches of
        one page now, and the way-on labels, which were the only words the
        route contributed, became the eyebrows of the stretches they used
        to introduce. `Path` itself is untouched and still in use by eleven
        other chapters. */}
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={pal.sand}>{tr(<>Limits At Infinity</>, <>Limiti all'infinito</>)}</SlideEyebrow>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
        color:pal.ink,marginBottom:"0.5rem"}}>{tr(<>
        Not all infinities grow at the same speed.
      </>, <>Non tutti gli infiniti crescono alla stessa velocità.</>)}</div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.98rem,8.3vw,2.76rem)",fontWeight:800,letterSpacing:"-0.015em",
        color:pal.warmT,lineHeight:1.18,marginBottom:"0.5rem"}}>{tr(<>
        The fastest one wins. Every time.
      </>, <>Vince il più veloce. Ogni volta.</>)}</div>
      {/* THE THREAD: opens from what the last slide left behind. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.24rem,4vw,1.34rem)",
        fontWeight:500,color:pal.ink,lineHeight:1.6,
        marginTop:"0.75rem",marginBottom:"1rem",
        padding:"0.85rem 1rem",borderRadius:14,
        borderLeft:`5px solid ${pal.sand}`,
        background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>{tr(<>
        Every limit so far has closed in on a <i>place</i>: x walks towards 2, towards 0,
        towards the hole. Now <b style={{color:pal.sandT,fontWeight:800}}>let x refuse to stop and walk off the end of the line
        instead</b>.
      </>, <>Ogni limite finora si chiudeva su un <i>posto</i>: x cammina verso 2, verso 0, verso il buco. Ora <b style={{color:pal.sandT,fontWeight:800}}>lascia che x si rifiuti di fermarsi e cammini invece oltre la fine della retta</b>.</>)}</div>
      {/* THE ARROW CHANGED JOBS AND NOBODY SAID SO. Eight slides of x → 2,
          where the arrow points at a number and the reader has watched the
          gap |x − 2| shrink on a slider. Then x → ∞, same arrow, and the
          reader quite reasonably reads it as a journey to a place at the end
          of the line. That reading is the source of nearly every wrong thing
          anybody believes about infinity, and it costs one paragraph to head
          off. _TEACHING_STANDARD rule 13: the question being held here is not
          which term grows fastest, it is what on earth x is walking towards. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
        color:pal.ink,lineHeight:1.75,marginBottom:"0.7rem"}}>{tr(<>
        Before any of that, the thing about the arrow. The same symbol has quietly changed
        jobs.
      </>, <>Prima di tutto, la cosa della freccia. Lo stesso simbolo ha cambiato lavoro in silenzio.</>)}</div>

      <div style={{display:"grid",gap:"0.5rem",marginBottom:"0.75rem",
        gridTemplateColumns:"repeat(auto-fit,minmax(min(200px,100%),1fr))"}}>
        {[
          {sym:"x \u2192 2", c:pal.sage, ct:pal.sageT,
           head:tr("points at a number", "punta a un numero"),
           body:tr("You have spent this chapter watching the distance still to go shrink on a slider.", "Hai passato questo capitolo a guardare la distanza che resta ridursi su uno slider.")},
          {sym:"x \u2192 \u221e", c:pal.warm, ct:pal.warmT,
           head:tr("points at nothing", "punta a niente"),
           body:tr("No number sits at the end of the line, so there is no gap to measure and nothing for x to close in on.", "Alla fine della retta non c'è nessun numero, quindi non c'è nessuno scarto da misurare e niente a cui x possa avvicinarsi.")},
        ].map(({sym,c,ct,head,body})=>(
          <div key={sym} style={{minWidth:0,borderRadius:12,padding:"0.75rem 0.9rem",
            border:`2px solid ${c}`,background:dark?`${c}14`:`${c}09`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.5rem",fontWeight:800,
              color:TXT(ct, dark),lineHeight:1.2}}>{sym}</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:800,
              color:TXT(ct, dark),lineHeight:1.3,margin:"0.15rem 0 0.2rem"}}>{head}</div>
            <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.6}}>{body}</div>
          </div>
        ))}
      </div>

      {/* "Infinity is not a destination here, it is a direction" stood at
          heading size above this, after the card beside it had already said
          "points at nothing" and "no number sits at the end of the line, so
          there is nothing for x to close in on". The slogan was the third
          telling and the only one that says nothing new; the promise below
          is the one that can be checked. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.3rem,4.4vw,1.45rem)",
        color:pal.ink,lineHeight:1.7,marginBottom:"0.9rem"}}>
        {tr(<><b style={{fontFamily:"'DM Mono',monospace"}}>x → ∞</b> is shorthand for a standing
        promise: however large a number anybody cares to name, <b style={{color:pal.sandT,fontWeight:800}}>x gets past
        it and stays past it</b>.
      </>, <><b style={{fontFamily:"'DM Mono',monospace"}}>x → ∞</b> è l'abbreviazione di una promessa permanente: per quanto grande sia un numero che qualcuno voglia nominare, <b style={{color:pal.sandT,fontWeight:800}}>x lo supera e resta oltre</b>.</>)}</div>
      <div style={{borderRadius:14,padding:"0.85rem 0.9rem",marginBottom:"0.9rem",
        border:`2px solid ${pal.bdr}`,
        background:dark?"rgba(255,255,255,0.03)":"rgba(255,255,255,0.6)"}}>
        <PastAnyNumber dark={dark}/>
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
        color:pal.ink,lineHeight:1.7,marginBottom:"0.9rem"}}>{tr(<>
        When x→∞, smaller terms become noise.
      </>, <>Quando x→∞, i termini più piccoli diventano rumore.</>)}</div>
    </motion.div>

    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.2,duration:0.4}}
      style={{borderRadius:12,overflow:"hidden",marginBottom:"0.9rem",
        boxShadow:dark?"0 4px 24px rgba(0,0,0,0.4)":"0 4px 20px rgba(0,0,0,0.1)"}}>
      <div className="kaus-cardx" style={{background:pal.warmF,padding:"0.85rem 1.2rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:"#fff",fontWeight:700}}>{tr(<>
          The trick: divide everything by the highest power of x.
        </>, <>Il trucco: dividi tutto per la potenza più alta di x.</>)}</div>
      </div>
      {/* Four beats (the example, the division, the vanishing, the
          moral), one bordered row each with its stage named in its own
          colour, so the reader can see where the algebra stops and the
          conclusion starts. Five flat lines separated by <br/> show none of
          that. */}
      <div className="kaus-cardx" style={{background:dark?"rgba(200,96,42,0.11)":"rgba(200,96,42,0.04)",
        padding:"1rem 1.2rem",borderRight: `1.5px solid ${pal.warm}`, borderBottom: `1.5px solid ${pal.warm}`, borderLeft: `1.5px solid ${pal.warm}`,borderTop:"none"}}>
        {[
          // One size for all three stages of the calculation, shrinking with
          // the viewport so the longest of them stays on a single line.
          // SAME UPPERCASE TAGS, SAME TWO OFFENDERS: "DIVIDE BY X²" and
          // "LET X GROW" capitalised the variable. "Start" names its stage
          // and spells nothing, so these two do the same.
          {tag:tr("Start", "Inizio"), col:pal.ink2,
            body:<span style={{fontFamily:"'DM Mono',monospace",fontSize:STEP_FML,fontWeight:800,
              whiteSpace:"nowrap",color:pal.ink}}>{tr(<>lim(x→∞) (3x²+2x)/(x²−1)</>, <>lim(x→∞) (3x²+2x)/(x²−1)</>)}</span>},
          {tag:tr("Divide through", "Dividi tutto"), col:pal.sage,
            body:<span style={{fontFamily:"'DM Mono',monospace",fontSize:STEP_FML,fontWeight:800,
              whiteSpace:"nowrap",color:pal.sageT}}>(3 + 2/x) / (1 − 1/x²)</span>},
          {tag:tr("Out at infinity", "Laggiù all'infinito"), col:pal.sand,
            body:<>{tr(<>2/x → 0 and 1/x² → 0, leaving <b style={{color:pal.warmT,fontFamily:"'DM Mono',monospace",fontSize:STEP_FML,whiteSpace:"nowrap"}}>3/1 = 3</b></>, <>2/x → 0 e 1/x² → 0, e resta <b style={{color:pal.warmT,fontFamily:"'DM Mono',monospace",fontSize:STEP_FML,whiteSpace:"nowrap"}}>3/1 = 3</b></>)}</>},
        // A 112px label column beside a monospace formula leaves the
        // formula about 190px on a 360px screen, and
        // "lim(x→∞) (3x²+2x)/(x²−1)" needs more than that: measured, it ran
        // 63px past the edge of a panel with overflow hidden, so the
        // right-hand end of the limit was simply not there. The row wraps
        // now, so the label keeps its width only while there is room for it.
        // Wrapping the row was not enough on its own: the formula then had
        // the full width and still broke in half, mid-expression, which is a
        // poor thing to do to the three stages of one calculation. FML below
        // scales the formulas with the viewport instead, so each stage stays
        // on one line and all three stay the same size as each other.
        ].map(({tag,col,body})=>(
          <div key={tag} style={{display:"flex",gap:"0.85rem",alignItems:"baseline",
            flexWrap:"wrap",
            padding:"0.55rem 0.8rem",borderRadius:12,borderLeft:`4px solid ${col}`,
            background:dark?`${col}12`:`${col}08`,marginBottom:"0.45rem"}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
              color:TXT(col, dark),textTransform:"uppercase",letterSpacing:"0.06em",
              flexShrink:0,minWidth:"min(112px, 100%)"}}>{tag}</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
              lineHeight:1.6,flex:"1 1 180px",minWidth:0,
              overflowWrap:"anywhere"}}>{body}</div>
          </div>
        ))}
        {/* The chain's last row already prints "2/x → 0 and 1/x² → 0,
            leaving 3/1 = 3", so a line under it saying the lower-order terms
            stop mattering is the arithmetic repeated in words, and the
            heading of the slide says it a third time. */}
      </div>
    </motion.div>

    {/* A WAY ON IN THE MIDDLE OF A SLIDE IS A TRAPDOOR. The badge and the
        button stood here with the driveable version of the move still to
        come underneath them, so a reader who took the door never met the
        part of the slide that lets them run it themselves. The badge moves
        to the foot, where the slide actually ends. */}
    <div style={{marginTop:"1.9rem",marginBottom:"0.5rem"}}>
      <SlideEyebrow dark={dark} color={pal.sage}>{tr(<>Drive the two growth rates yourself</>, <>Guida tu le due velocità di crescita</>)}</SlideEyebrow>
    </div>
    {/* S7 playground */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.35,duration:0.4}}
      style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",
        boxShadow:dark?"0 4px 24px rgba(0,0,0,0.4)":"0 4px 20px rgba(0,0,0,0.1)"}}>

      {/* Header with slider */}
      <div className="kaus-cardx" style={{background:pal.warmF,padding:"0.9rem 1.2rem"}}>
        <div style={{textAlign:"center",marginBottom:"0.35rem"}}>
          <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",
            color:"#fff",fontWeight:700}}>x = </span>
          <motion.span key={x} initial={{scale:1.25}} animate={{scale:1}}
            transition={{type:"spring",stiffness:420,damping:17}}
            style={{display:"inline-block",fontFamily:"'DM Mono',monospace",
              fontSize:"2rem",fontWeight:800,color:"#fff"}}>{x}</motion.span>
        </div>
        <div style={{display:"flex",justifyContent:"center",marginBottom:"0.5rem"}}>
          <div style={{display:"inline-flex",alignItems:"center",gap:"0.45rem",
            fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
            letterSpacing:"0.08em",textTransform:"uppercase",color:"#fff",
            // White over the warm surface, same as the chip on slide 5: it came out
            // at rgb(186,113,75) and the label on it read 3.78:1. Darkened instead.
            background:"rgba(0,0,0,0.18)",border:"1.5px solid rgba(255,255,255,0.55)",
            borderRadius:20,padding:"0.32rem 0.85rem"}}>
            <motion.span animate={{x:[0,5,0]}} transition={{duration:1.5,repeat:Infinity,ease:"easeInOut"}}
              style={{display:"inline-block"}}>→</motion.span>{tr(<>
            Push x towards 200
          </>, <>Spingi x verso 200</>)}</div>
        </div>
        {/* The track starts past the pole. This fraction has its vertical
            asymptote at x = 1, since x^2 - 1 = 0 there, so a drag starting at
            1 prints "Infinity" as the result, "Infinity" as the distance to
            the limit, and a paragraph explaining that Infinity "is not yet
            3". The slide is about a limit at infinity and has no business
            visiting the pole. */}
        <NumberDrag dark={dark} value={x} onChange={setX} min={2} max={200} step={1}
          ariaLabel={tr("x, pushed towards infinity", "x, spinta verso l'infinito")} valueText={`x = ${x}`}
          color={pal.warm} inverted leftLabel="2" rightLabel="200"/>
      </div>

      {/* The formula, with live substitution */}
      <div className="kaus-cardx" style={{background:dark?"#1a1208":"#fff8ee",
        padding:"1.2rem 1.4rem",borderBottom:`2px solid ${pal.warm}33`}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
          color:pal.ink2,marginBottom:"0.5rem"}}>{tr(<>Divide top and bottom by x² = {x*x}:</>, <>Dividi numeratore e denominatore per x² = {x*x}:</>)}</div>

        {/* Fraction display */}
        <div style={{display:"flex",alignItems:"center",gap:"1rem",flexWrap:"wrap"}}>
          {/* Before */}
          <div style={{textAlign:"center"}}>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
              color:pal.ink,fontWeight:700,borderBottom:`2px solid ${pal.ink}`,
              paddingBottom:"0.3rem",marginBottom:"0.3rem"}}>
              3x² + 2x
            </div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
              color:pal.ink,fontWeight:700}}>x² − 1</div>
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",color:pal.ink2}}>=</div>
          {/* After */}
          <div style={{textAlign:"center"}}>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
              color:pal.ink,fontWeight:700,borderBottom:`2px solid ${pal.ink}`,
              paddingBottom:"0.3rem",marginBottom:"0.3rem"}}>
              <span style={{color:pal.warmT}}>3</span>
              {" + "}
              <span style={{color:pal.sageT,
                opacity:Math.max(0.1, Math.min(1, 4/x))}}>
                2/{x}
              </span>
            </div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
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
            style={{fontFamily:"'DM Mono',monospace",fontSize:"clamp(1.75rem,7.2vw,2.3rem)",
              color:pal.warmT,fontWeight:800}}>{tr(fx.toFixed(3), (fx).toFixed(3).replace(".", ","))}</motion.div>
        </div>

        {/* The slide’s whole promise is that this fraction approaches 3,
            so the distance to 3 lives here and keeps recomputing while the
            reader drags, instead of being announced once at the end. */}
        {/* Three fixed columns give each reading about 95px on a phone, and
            "distance to the limit" under a four-figure number needs more, so
            the third card was cut off inside a panel that clips. */}
        <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(7.5rem, 100%),1fr))",gap:"0.6rem",marginTop:"0.9rem"}}>
          <LiveStat dark={dark} col={pal.sage} label="2/x" value={tr((2/x).toFixed(3), ((2/x)).toFixed(3).replace(".", ","))} sub={tr("dying", "muore")}/>
          <LiveStat dark={dark} col={pal.sand} label="1/x²" value={(1/(x*x)).toFixed(4)} sub={tr("dying faster", "muore più in fretta")}/>
          <LiveStat dark={dark} col={pal.warm} label={<>|f(x) − 3|</>} value={tr(Math.abs(fx-3).toFixed(3), (Math.abs(fx-3)).toFixed(3).replace(".", ","))} sub={tr("distance to the limit", "distanza dal limite")}/>
        </div>
      </div>

      {/* What’s happening */}
      <div className="kaus-cardx" style={{background:dark?"rgba(200,96,42,0.11)":"rgba(200,96,42,0.04)",
        padding:"1rem 1.2rem",borderRight: `1.5px solid ${pal.warm}`, borderBottom: `1.5px solid ${pal.warm}`, borderLeft: `1.5px solid ${pal.warm}`,borderTop:"none"}}>
        <motion.div key={x<10?"a":x<50?"b":x<120?"c":"d"}
          initial={{opacity:0,y:4}} animate={{opacity:1,y:0}}>
          {x < 10 ? (
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
              color:pal.ink,lineHeight:1.8}}>
              {tr(<><strong style={{color:pal.sageT}}>2/{x}</strong> and <strong style={{color:pal.sandT}}>1/{x*x}</strong> are still large enough to matter.
              The result is <strong style={{color:pal.warmT}}>{tr(fx.toFixed(3), (fx).toFixed(3).replace(".", ","))}</strong>, not yet 3.
            </>, <><strong style={{color:pal.sageT}}>2/{x}</strong> e <strong style={{color:pal.sandT}}>1/{x*x}</strong> sono ancora abbastanza grandi da contare. Il risultato è <strong style={{color:pal.warmT}}>{fx.toFixed(3).replace(".", ",")}</strong>, non ancora 3.</>)}</div>
          ) : x < 50 ? (
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
              color:pal.ink,lineHeight:1.8}}>
              {tr(<><strong style={{color:pal.sageT}}>2/{x} = {(2/x).toFixed(3)}</strong> is fading out of the formula above.
              Result: <strong style={{color:pal.warmT}}>{fx.toFixed(4)}</strong>.
            </>, <><strong style={{color:pal.sageT}}>2/{x} = {(2/x).toFixed(3).replace(".", ",")}</strong> sta sparendo dalla formula qui sopra. Risultato: <strong style={{color:pal.warmT}}>{fx.toFixed(4).replace(".", ",")}</strong>.</>)}</div>
          ) : x < 120 ? (
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
              color:pal.ink,lineHeight:1.8}}>{tr(<>
              The coloured terms are nearly invisible now.
              The fraction is collapsing to{" "}
              <strong style={{color:pal.warmT}}>3 / 1</strong>.
            </>, <>I termini colorati ora sono quasi invisibili. La frazione sta crollando a <strong style={{color:pal.warmT}}>3 / 1</strong>.</>)}</div>
          ) : (
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
              color:pal.ink,lineHeight:1.8}}>{tr(<>
              The extra terms have <strong style={{color:pal.sageT}}>vanished</strong>.
              What’s left is <strong style={{color:pal.warmT,fontSize:"1.3rem"}}>3/1 = 3</strong>: the limit.
            </>, <>I termini in più sono <strong style={{color:pal.sageT}}>spariti</strong>. Quello che resta è <strong style={{color:pal.warmT,fontSize:"1.3rem"}}>3/1 = 3</strong>: il limite.</>)}</div>
          )}
        </motion.div>
      </div>
    </motion.div>

    {/* The rule in one line, and the question that tests it, are a slide of
        their own now: this one ends with the division done by hand. */}
    <LevelBadge dark={dark} label={tr("at infinity: divide by the highest power, and read the leading terms", "all'infinito: dividi per la potenza più alta, e leggi i termini direttivi")}/>
    <Next dark={dark} onClick={next} label={tr("Now stop dividing →", "Ora smetti di dividere →")}/>
  </>
}

// ── Lim_S7A: the rule the division was evidence for ─────────────────────────
// SPLIT OUT OF Lim_S7, which arrived at 5,622px with the arrow, the move, a
// driveable version of the move, the rule and the question all on one
// screen. The worked division stays where it was; this is the sentence it
// was evidence for, and the question that spends it.
function Lim_S7A({next, dark}) {
  const pal = P(dark)
  const pi = useCoachCompanion({ dark, wrongThreshold: 1 })
  const [ans, setAns] = useState(null)
  const ok = ans
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  return <>
    <SlideIntro dark={dark} beats={[
      {mood:"thinking",eyebrow:"Coach Pi",
       text:tr("Stop dividing. Two powers, one on top and one underneath, settle the whole thing before you touch any algebra.", "Smetti di dividere. Due potenze, una sopra e una sotto, decidono tutto prima che tu tocchi l'algebra.")},
    ]}/>
    <CoachTakeover {...pi.takeoverProps}/>
    {/* THE SLIDE HAD AN EYEBROW AND NO NAME. Every slide in this project
        opens with the mono eyebrow and then a serif line that makes the
        claim, and this split child went out with the eyebrow alone: the
        next serif text on it is the three-case table, so the chapter's
        list of names read "p < q 0 a negative power of x, which dies".
        The claim was already in the card below, in its kicker. */}
    <div style={{marginTop:"1.9rem",marginBottom:"0.5rem"}}>
      <SlideEyebrow dark={dark} color={pal.sage}>{tr(<>Now stop dividing</>, <>Ora smetti di dividere</>)}</SlideEyebrow>
    </div>
    <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.4rem,5.5vw,1.7rem)",
      fontWeight:800,color:pal.ink,lineHeight:1.25,margin:"0.35rem 0 1rem"}}>{tr(<>
      Two powers settle it, <span style={{color:pal.sageT}}>before you divide anything.</span></>, <>Due potenze lo decidono, <span style={{color:pal.sageT}}>prima che tu divida qualunque cosa.</span></>)}
    </div>
    {/* The question below is a rational limit at infinity, and the recap
        after the answer names the rule that solves it, the ratio of leading
        coefficients when the degrees match. The slide only ever shows one
        worked division, so that rule has to be taught before it is used.
        Rather than three separate cases to memorise, this card gives the one
        reframing they all come from: throw away everything except the leading
        terms, and the surviving power of x decides the outcome on its own.
        The three cases below are that one line, read three ways. */}
    <KeyIdea dark={dark} col={pal.sage} kicker={tr("The whole rule, in one line", "Tutta la regola, in una riga")}
      reach={<>{tr(<>Any ratio of polynomials heading to infinity. You can answer it by looking, without dividing anything, and the division is then just the written justification.</>, <>Qualunque rapporto di polinomi diretto all'infinito. Puoi rispondere guardando, senza dividere niente, e la divisione è poi solo la giustificazione scritta.</>)}</>}>{tr(<>
      At infinity only the leading terms are left, so the entire question is{" "}
      <span style={{color:pal.sageT}}>what x<sup>p−q</sup> does</span>.
      </>, <>All'infinito restano solo i termini direttivi, quindi tutta la domanda è <span style={{color:pal.sageT}}>che cosa fa x<sup>p−q</sup></span>.</>)}<div style={{textAlign:"center",padding:"0.9rem 0.7rem",borderRadius:12,marginTop:"0.6rem",
        background:dark?`${pal.sage}16`:`${pal.sage}0b`,border:`1.5px solid ${pal.sage}66`}}>
        {/* BEFORE AND AFTER, ON TWO LINES. Run together they need 479px and
            the card has 248, so the arrow ended up stranded and the result
            started halfway through a bracket. */}
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"clamp(1.1rem,5vw,1.5rem)",
          fontWeight:800,color:pal.ink,lineHeight:1.45}}>
          <div className="kaus-nowrap-wide">
            (<span style={{color:pal.warmT}}>a</span>x<sup>p</sup> + …) / (<span style={{color:pal.sandT}}>b</span>x<sup>q</sup> + …)
          </div>
          <div className="kaus-nowrap-wide" style={{color:pal.sageT}}>
            →&nbsp;(<span style={{color:pal.warmT}}>a</span>/<span style={{color:pal.sandT}}>b</span>)·x<sup>p−q</sup>
          </div>
        </div>
        {/* FOUR LETTERS WITH NO ADDRESSES. The three cases under this line
            are unusable to a reader who cannot say which number of a
            written fraction is p and which is a, and nothing above said.
            One worked reading, on a fraction small enough to hold. */}
        <div style={{marginTop:"0.65rem",paddingTop:"0.6rem",
          borderTop:`1.5px dashed ${pal.sage}55`,textAlign:"left",
          fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.65}}>{tr(<>
          Read them off the fraction. In{" "}
          <b style={{fontFamily:"'DM Mono',monospace"}}>(3x² + 2x) / (x² − 1)</b>,{" "}
          <b style={{color:pal.warmT}}>p</b> is the highest power on top, 2, and{" "}
          <b style={{color:pal.sandT}}>q</b> the highest power underneath, also 2.{" "}
          <b style={{color:pal.warmT}}>a</b> and <b style={{color:pal.sandT}}>b</b> are the
          numbers sitting on those two powers, 3 and 1. Everything else in the fraction is
          the “…”, and at infinity it is nothing.
        </>, <>Leggili dalla frazione. In <b style={{fontFamily:"'DM Mono',monospace"}}>(3x² + 2x) / (x² − 1)</b>, <b style={{color:pal.warmT}}>p</b> è la potenza più alta sopra, 2, e <b style={{color:pal.sandT}}>q</b> la potenza più alta sotto, anche lei 2. <b style={{color:pal.warmT}}>a</b> e <b style={{color:pal.sandT}}>b</b> sono i numeri che stanno su quelle due potenze, 3 e 1. Tutto il resto della frazione è il “…”, e all'infinito è niente.</>)}</div>
      </div>
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(178px, 100%), 1fr))",
        gap:"0.5rem",marginTop:"0.7rem"}}>
        {[
          {c:pal.warm, head:"p < q", res:"0", body:<>{tr(<>a negative power of x, which dies. The bottom outgrows the top.</>, <>una potenza negativa di x, che muore. Il denominatore cresce più del numeratore.</>)}</>},
          {c:pal.sage, head:"p = q", res:"a / b", body:<>{tr(<>x⁰ = 1, so only the leading coefficients are left.</>, <>x⁰ = 1, quindi restano solo i coefficienti direttivi.</>)}</>},
          {c:"#7b5ea7", head:"p > q", res:"±∞", body:<>{tr(<>a positive power of x, which explodes. No finite limit.</>, <>una potenza positiva di x, che esplode. Nessun limite finito.</>)}</>},
        ].map(({c,head,res,body})=>(
          <div key={head} style={{borderRadius:12,padding:"0.7rem 0.8rem",
            border:`2px solid ${c}`,background:dark?`${c}14`:`${c}09`}}>
            <div style={{display:"flex",alignItems:"center",gap:"0.6rem"}}>
              {/* THE THREE CASES ARE A RACE AND THE CARDS ONLY NAMED IT.
                  Which of the two degrees is the taller is the whole
                  decision, so each card carries its own pair of bars: the
                  top of the fraction against the bottom of it. */}
              {/* Measured at the first draft: nine against sixteen, inside
                  a glyph thirty-four pixels tall, is a difference nobody
                  sees. Seven against twenty-two reads at a glance. */}
              <svg viewBox="0 0 44 56" role="img"
                aria-label={head === "p < q" ? tr("a short bar over a tall bar: the bottom outgrows the top", "una barra corta su una barra alta: il denominatore cresce più del numeratore")
                  : head === "p = q" ? tr("two bars of the same height: neither outgrows the other", "due barre della stessa altezza: nessuno dei due cresce più dell'altro")
                  : tr("a tall bar over a short bar: the top outgrows the bottom", "una barra alta su una barra corta: il numeratore cresce più del denominatore")}
                style={{width:36,height:46,flexShrink:0}}>
                {(()=>{
                  const topH = head === "p < q" ? 7 : head === "p = q" ? 15 : 22
                  const botH = head === "p < q" ? 22 : head === "p = q" ? 15 : 7
                  return <>
                    <rect x={5} y={25-topH} width={34} height={topH} rx={2} fill={c}/>
                    <line x1={2} y1={28} x2={42} y2={28} stroke={pal.ink2} strokeWidth={1.5}/>
                    <rect x={5} y={31} width={34} height={botH} rx={2} fill={c} opacity={0.45}/>
                  </>
                })()}
              </svg>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:800,
                letterSpacing:"0.06em",color:TXT(c, dark)}}>{head}</div>
            </div>
            {/* MEASURED AT 320: this frame gives a formula 178px, and the
          longest one in the app, "n(n−1)···(n−k+1)", is 203 at 1.7rem, so
          it ran out through a frame with overflow hidden. The size
          follows the width and is back at 1.7rem by 315, so nothing but
          the narrowest phone sees a smaller one. */}
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"clamp(1.15rem,5.4vw,1.7rem)",fontWeight:800,
              color:TXT(c, dark),lineHeight:1.25,margin:"0.1rem 0 0.25rem"}}>{res}</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.55}}>{body}</div>
          </div>
        ))}
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
        lineHeight:1.7,fontWeight:400,marginTop:"0.7rem"}}>{tr(<>
        So the example above was settled before any dividing happened: p = q, and a/b = 3.
      </>, <>Quindi l'esempio qui sopra era deciso prima di qualunque divisione: p = q, e a/b = 3.</>)}</div>
    </KeyIdea>

    {/* Flavour `trap`: the three wrong options are the answers to the
        other two cases and to the wrong coefficient, so none of them looks
        out of place until the case is settled. */}
    {/* The tip names the trap rather than throwing away the -2x and the 7
        on the reader’s behalf, which is hint one word for word and the only
        step the question contains. */}
    <MCQ dark={dark} topic={tr("Comparing degrees", "Confrontare i gradi")} accent={pal.sage}
      flavour="trap"
      coachTip={tr("Answer this one by eye, because the risk is not arithmetic. It is deciding too fast which term on each line counts.", "Rispondi a questa a occhio, perché il rischio non è l'aritmetica. È decidere troppo in fretta quale termine conta su ogni riga.")}
      q={<>{tr(<><span style={{fontFamily:"'DM Mono',monospace",fontSize:"2rem",fontWeight:800,color:pal.warmT,
          display:"inline-block",padding:"0 0.15em"}}>lim<sub style={{fontSize:"0.68em"}}>x→∞</sub> (5x³ − 2x)/(x³ + 7)</span>{" "}
        is 5. Change <b style={{color:pal.sageT}}>exactly one character</b> of the bottom line and
        make the limit <b style={{color:pal.sageT}}>0</b> instead. Which change does it?</>, <><span style={{fontFamily:"'DM Mono',monospace",fontSize:"2rem",fontWeight:800,color:pal.warmT,
          display:"inline-block",padding:"0 0.15em"}}>lim<sub style={{fontSize:"0.68em"}}>x→∞</sub> (5x³ − 2x)/(x³ + 7)</span> vale 5. Cambia <b style={{color:pal.sageT}}>esattamente un carattere</b> della riga sotto e fai invece valere il limite <b style={{color:pal.sageT}}>0</b>. Quale cambiamento lo fa?</>)}</>}
      hint={[
        <>{tr(<>A limit of 0 is the p &lt; q case, so the change has to move a degree rather than a coefficient.</>, <>Un limite 0 è il caso p {"<"} q, quindi il cambiamento deve spostare un grado e non un coefficiente.</>)}</>,
        <>{tr(<>Only one of the four touches a power of x on the bottom line at all.</>, <>Solo una delle quattro tocca una potenza di x nella riga sotto.</>)}</>,
      ]}
      options={["x³ → x⁴","7 → 70","x³ → 5x³","+7 → −7"]}
      correct={0}
      wrongNotes={[
        null,
        tr("Changing 7 to 70 changes a constant that is already irrelevant: against x³ as x runs to infinity, 7 and 70 are the same nothing. The limit stays 5.", "Cambiare 7 in 70 cambia una costante che è già irrilevante: contro x³ quando x corre all'infinito, 7 e 70 sono lo stesso niente. Il limite resta 5."),
        tr("x³ → 5x³ makes the bottom 5x³ + 7, so the ratio settles at 5/5 = 1. Closer, and still not 0: you need the bottom to outgrow the top, not to match it.", "x³ → 5x³ rende il denominatore 5x³ + 7, quindi il rapporto si assesta su 5/5 = 1. Più vicino, ma ancora non 0: devi far crescere il denominatore più del numeratore, non pareggiarlo."),
        tr("The sign of a constant cannot matter out at infinity any more than its size can. +7 or −7, the limit is still 5.", "Il segno di una costante non può contare all'infinito più della sua grandezza. +7 o −7, il limite è ancora 5."),
      ]}
      explanation={<ExSteps dark={dark} accent={pal.sage} steps={[
        <>{tr(<>x³ → x⁴ makes the bottom degree 4 against a top of 3, which is the p &lt; q case: the limit is <strong>0</strong>.</>, <>x³ → x⁴ rende il grado sotto 4 contro un grado sopra 3, che è il caso p {"<"} q: il limite è <strong>0</strong>.</>)}</>,
        <>{tr(<>7 → 70 and +7 → −7 both change a constant, and a constant is swallowed by x³, so the limit stays <strong>5</strong>.</>, <>7 → 70 e +7 → −7 cambiano entrambi una costante, e una costante viene inghiottita da x³, quindi il limite resta <strong>5</strong>.</>)}</>,
        <>{tr(<>x³ → 5x³ leaves the degrees equal and changes b to 5, so the limit becomes 5/5 = <strong>1</strong>, which is not 0 either.</>, <>x³ → 5x³ lascia i gradi uguali e cambia b in 5, quindi il limite diventa 5/5 = <strong>1</strong>, che non è nemmeno lui 0.</>)}</>,
      ]}/>}
      takeaway={<>{tr(<>At infinity the degrees decide the case and the coefficients only speak once the degrees have tied. Nothing you do to a constant term can change a limit at infinity.</>, <>All'infinito i gradi decidono il caso e i coefficienti parlano solo quando i gradi sono pari. Niente di quello che fai a un termine costante può cambiare un limite all'infinito.</>)}</>}
      onAnswer={v=>{if(v){pi.clearWrong();setAns(true)}else{pi.bumpWrong(tr("Three of these four leave both degrees exactly where they are, and a limit at infinity never hears a constant. Find the one that touches a power of x.", "Tre di queste quattro lasciano entrambi i gradi esattamente dove sono, e un limite all'infinito non sente mai una costante. Trova quella che tocca una potenza di x."))}}}
    />

    {ok&&(
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
        <SlideVerdict dark={dark}/>
        <LevelBadge dark={dark} label={tr("lim(x→∞) rational: ratio of leading coefficients", "lim(x→∞) razionale: rapporto dei coefficienti direttivi")}/>
        <Next dark={dark} onClick={next} label={tr("How fast each kind grows →", "Quanto in fretta cresce ogni tipo →")}/>
      </motion.div>
    )}
  </>
}

// ── Lim_S7B: how fast the four classes grow ─────────────────────────────────
//
// A LADDER IS NOT A METHOD. The limits-at-infinity slide was carrying both:
// what the arrow means when it points at nothing, the divide-by-the-highest-
// power move, a driveable version of that move, the rule in one line, the
// question that tests it, AND this four-rung comparison of log against
// powers against exponentials against the factorial. Measured at 430px:
// 2,968 characters, twenty-seven framed things, 5,871px of scroll.
//
// The ladder is the one part a reader does not compute, they look at it. It
// takes the screen it needs, right after the move it justifies, and nothing
// in it is cut or changed.
function Lim_S7B({next, dark}) {
  const pal = P(dark)
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  return<>
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:tr("Four ways of growing, and at infinity the rightmost one always wins.", "Quattro modi di crescere, e all'infinito vince sempre quello più a destra.") },
    ]}/>
    {/* THE ONE SLIDE IN THE CHAPTER WITH NO NAME ON IT. Every other slide
        opens with an eyebrow and a heading; this one opened on a 1.3rem
        line inside the first card, so in the chapter's own index it had no
        title at all and a reader arriving on it had nothing to hold. */}
    <SlideEyebrow dark={dark} color={pal.sand}>{tr(<>The growth ladder</>, <>La scala della crescita</>)}</SlideEyebrow>
    <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.42rem,5.6vw,1.72rem)",fontWeight:800,
      color:pal.ink,lineHeight:1.25,margin:"0.4rem 0 1rem"}}>{tr(<>
      Four ways of growing, and <span style={{color:pal.sandT}}>one of them always wins.</span></>, <>Quattro modi di crescere, e <span style={{color:pal.sandT}}>uno vince sempre.</span></>)}
    </div>
    {/* Growth hierarchy */}
    <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}} transition={{delay:0.3,duration:0.35}}
      style={{marginBottom:"0.9rem"}}>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
        fontWeight:700,marginBottom:"0.6rem"}}>{tr(<>
        How fast these grow, slowest first:
      </>, <>Quanto in fretta crescono, dal più lento:</>)}</div>
      {/* THE SIGN BETWEEN THE FOUR IS NOT “LESS THAN” AND NOBODY SAID SO,
          and two of the four are written in notation from chapters the
          reader may not have reached: log arrives in chapter 10 and the
          factorial in chapter 11. The row is the punchline of the slide,
          so it gets one line of reading first. */}
      <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.65,marginBottom:"0.5rem"}}>{tr(<>
        The <b style={{color:pal.ink}}>≪</b> between them is not “less than”: it reads{" "}
        <b style={{color:pal.ink}}>grows much slower than</b>, and at infinity much slower means
        the ratio dies to zero. x! is the factorial, 20! = 20×19×…×1, and log x is the
        chapter-ten function that grows slower than any power at all.
      </>, <>Il <b style={{color:pal.ink}}>≪</b> tra loro non è “minore di”: si legge <b style={{color:pal.ink}}>cresce molto più lentamente di</b>, e all'infinito molto più lentamente vuol dire che il rapporto muore a zero. x! è il fattoriale, 20! = 20×19×…×1, e log x è la funzione del capitolo dieci che cresce più lentamente di qualunque potenza.</>)}</div>
      <div style={{display:"flex",gap:"0.4rem",flexWrap:"wrap",alignItems:"center"}}>
        {["log x","xⁿ (n > 0)","aˣ (a > 1)","x!"].map((t,i,arr)=>(
          <React.Fragment key={t}>
            <div style={{padding:"0.4rem 0.9rem",borderRadius:9,
              background:dark?`rgba(${i===0?'200,96,42':i===1?'45,90,78':i===2?'168,137,62':'123,94,167'},0.18)`:
                `rgba(${i===0?'200,96,42':i===1?'45,90,78':i===2?'168,137,62':'123,94,167'},0.09)`,
              border:`1.5px solid rgba(${i===0?'200,96,42':i===1?'45,90,78':i===2?'168,137,62':'123,94,167'},0.4)`,
              fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
              color:TXT(i===0?pal.warmT:i===1?pal.sageT:i===2?pal.sandT:"#7b5ea7", dark),fontWeight:700}}>
              {t}
            </div>
            {i<arr.length-1&&<span style={{color:pal.ink2,fontSize:"1.3rem",fontWeight:700}}>≪</span>}
          </React.Fragment>
        ))}
      </div>
      {/* All four evaluated at the same modest x = 20, with each bar as
          long as the number has digits, so the gap between the classes is
          something to look at rather than take on trust. "The rightmost one
          always wins" is otherwise a claim with nothing on screen winning
          anything. */}
      {/* THE KEY CAME AFTER THE CHART. "each bar as long as its value has
          digits" was in the paragraph underneath, so the reader met four
          bars of unexplained length first and learned what they measured
          afterwards. A chart is read in the structure that produced it. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink2,
        marginTop:"0.7rem",marginBottom:"0.35rem",lineHeight:1.6}}>{tr(<>
        All four at the same x = 20, each bar drawn as long as its value has digits.
      </>, <>Tutte e quattro con la stessa x = 20, ogni barra lunga quanto le cifre del suo valore.</>)}</div>
      <div style={{display:"flex",flexDirection:"column",gap:"0.4rem"}}>
        {[
          {t:"log x", digits:1,  val:"≈ 3",              col:pal.warm},
          {t:"x²",    digits:3,  val:"400",              col:pal.sage},
          {t:"2ˣ",    digits:7,  val:"1 048 576",        col:pal.sand},
          {t:"x!",    digits:19, val:"≈ 2.4 × 10¹⁸",     col:"#7b5ea7"},
        ].map(({t,digits,val,col})=>(
          <div key={t} style={{display:"flex",alignItems:"center",gap:"0.7rem"}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:800,
              color:TXT(col, dark),minWidth:52,flexShrink:0}}>{t}</div>
            <div style={{flex:1,height:16,borderRadius:6,overflow:"hidden",
              background:dark?"rgba(255,255,255,0.05)":"rgba(0,0,0,0.04)"}}>
              <motion.div initial={{width:0}} animate={{width:`${(digits/19)*100}%`}}
                transition={{duration:0.7,ease:"easeOut"}}
                style={{height:"100%",background:col,borderRadius:6}}/>
            </div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,
              color:TXT(col, dark),minWidth:118,textAlign:"right",flexShrink:0}}>{val}</div>
          </div>
        ))}
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
        marginTop:"0.5rem",lineHeight:1.65}}>
        {/* Deadpan about an enormous number, and the number is already
            on screen. Stating the ordering the bars have just drawn is the
            one thing the picture does not need said. */}{tr(<>
        The first needs{" "}
        <b style={{color:pal.ink,fontWeight:800}}>one digit</b>. The last needs{" "}
        <b style={{color:pal.ink,fontWeight:800}}>nineteen</b>. And 20 is{" "}
        <b style={{color:pal.ink,fontWeight:800}}>not a large number</b>. At a limit to ∞, with
        n &gt; 0 and a &gt; 1, the rightmost class always wins.
      </>, <>La prima ha bisogno di <b style={{color:pal.ink,fontWeight:800}}>una cifra</b>. L'ultima ne vuole <b style={{color:pal.ink,fontWeight:800}}>diciannove</b>. E 20 <b style={{color:pal.ink,fontWeight:800}}>non è un numero grande</b>. In un limite a ∞, con n {">"} 0 e a {">"} 1, vince sempre la classe più a destra.</>)}</div>
    </motion.div>
    <LevelBadge dark={dark} label={tr("log x much less than xⁿ much less than aˣ much less than x!", "log x molto minore di xⁿ molto minore di aˣ molto minore di x!")}/>
    <Next dark={dark} onClick={next} label={tr("And now, say it precisely →", "E ora, dillo con precisione →")}/>
  </>
}

function Lim_S8({next, dark, onGoToPractice}) {
  const figRef = useRef(null), figK = useFigK(figRef)
  const pal = P(dark)
  const [epsilon, setEpsilon] = useState(0.5)
  const [ans, setAns] = useState(null)
  const ok = ans

  // Pi used to watch this question in silence. A missed answer now gets a
  // real hand on the first miss, because a second blind guess teaches
  // nothing.
  const pi = useCoachCompanion({
    dark,
    wrongThreshold: 1,
    enabled: !ans,
  })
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
    <CoachTakeover {...pi.takeoverProps}/>
    <SlideIntro dark={dark} beats={[
      { mood:"challenge", eyebrow:"Coach Pi",
        text:tr("Name any tolerance you like. Finding the window that answers it is the part that is actually work.", "Nomina una tolleranza qualsiasi. Trovare la finestra che le risponde è la parte che è davvero lavoro.") },
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={pal.sand}>{tr(<>The Formal Definition</>, <>La definizione formale</>)}</SlideEyebrow>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
        color:pal.ink,marginBottom:"0.5rem"}}>{tr(<>
        For 200 years, mathematicians used limits without defining them.
      </>, <>Per 200 anni, i matematici hanno usato i limiti senza definirli.</>)}</div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.98rem,8.3vw,2.76rem)",fontWeight:800,letterSpacing:"-0.015em",
        color:pal.warmT,lineHeight:1.18,marginBottom:"0.7rem"}}>{tr(<>
        Weierstrass finally made it airtight.
      </>, <>Weierstrass alla fine l'ha resa a prova di bomba.</>)}</div>
      {/* THE THREAD: this slide opens from what the last one left behind,
          so the chapter reads as one argument rather than nine topics. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.24rem,4vw,1.34rem)",
        fontWeight:500,color:pal.ink,lineHeight:1.6,
        marginTop:"0.75rem",marginBottom:"1rem",
        padding:"0.85rem 1rem",borderRadius:14,
        borderLeft:`5px solid ${pal.sand}`,
        background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>
        {/* THE HEADING ABOVE ALREADY SAYS IT. "For 200 years, mathematicians
            used limits without defining them. Weierstrass finally made it
            airtight" and "Newton and Leibniz did not say either, and for two
            hundred years the most powerful idea in mathematics ran on a
            phrase nobody could pin down. It gets pinned here" are one
            sentence told twice, one under the other. What is only here is
            the charge against the eight slides the reader has just read. */}{tr(<>
        Eight slides of <i>as close as you like</i>, and <b style={{color:pal.sandT,fontWeight:800}}>not once has anybody
        said how close that is</b>.
      </>, <>Otto slide di <i>vicino quanto vuoi</i>, e <b style={{color:pal.sandT,fontWeight:800}}>nessuno ha mai detto quanto vicino</b>.</>)}</div>
    </motion.div>


    {/* A route: the way on names where it goes, one beat fills the
        screen, and nothing waits below the fold. */}
    {/* THE SLIDE WAS A ROUTE AND IS NOW A PAGE. It ran through `Path`, the
        shared component that shows one beat at a time and takes the
        previous one off the screen when you press the way on. Simone,
        pointing at Combinatorics: "fai cliccare dei tasti come continue per
        poi far ricomparire una nuova cosa sulla stessa slide con sopra
        delle scritte, non e bello ne ordinato ... a questo punto allora li
        fai apparire direttamente sotto dopo aver finito". Combinatorics
        stacks: a slide is one page that grows downward and the only
        Continue is the one that leaves it. So the beats are stretches of
        one page now, and the way-on labels, which were the only words the
        route contributed, became the eyebrows of the stretches they used
        to introduce. `Path` itself is untouched and still in use by eleven
        other chapters. */}
    {/* THE PLAYGROUND WAS THE LAST THING ON A 5700px SLIDE, below the
        symbolic definition and below the card explaining the order of
        the quantifiers. It is the only place on the slide where the
        reader sets a tolerance, hunts for a window, and fails to find
        one; doing that first is what makes the symbols underneath read
        as a transcript of what they just did rather than as notation to
        decode. So it runs here, straight after the demand-and-answer
        dialogue, and the definition follows it. */}
    {/* The eyebrow here read "Make the demand yourself, then try to answer
        it", and the playground's own header, four lines below, reads "You
        name ε. Then you have to answer it." One instruction, twice, in two
        type styles. The header is on the control, so the header stays. */}
    <div style={{marginTop:"1.9rem"}}/>
    {/* epsilon-delta playground: an SVG graph showing the windows */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3,duration:0.4}}
      style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",
        boxShadow:dark?"0 4px 24px rgba(0,0,0,0.4)":"0 4px 20px rgba(0,0,0,0.1)"}}>

      <div className="kaus-cardx" style={{background:pal.sandF,padding:"0.85rem 1.2rem",textAlign:"center"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:"#fff",fontWeight:700}}>{tr(<>
          You name ε. Then you have to answer it.
        </>, <>Tu nomini ε. Poi devi risponderle.</>)}</div>
      </div>

      {(()=>{
        const W=300, H=220
        // f(x) = x+2, limit at x=2 is L=4
        const a=2, L=4
        // Map: x in [0,4] → screen, y in [2,6] → screen
        const sx = v => 40 + (v/4)*(W-50)
        const sy = v => H-30 - ((v-2)/4)*(H-50)
        // `delta` is the learner’s offer, read from the component above
        // rather than recomputed from ε here.

        return <div>
          {/* Two bands and whether one fits inside the other: that is the
              whole of the epsilon-delta picture, and it is exactly what a
              reader who cannot see it needs told. The verdict comes last
              and in the same words the slide uses, because the verdict is
              what the reader is trying to produce by narrowing delta. */}
          <svg ref={figRef} role="img" aria-label={tr(`The line y = x plus 2 near x = 2, where it reaches 4. A horizontal band of height ${say(epsilon)} either side of 4 is the target, and a vertical band of width ${say(userDelta)} either side of 2 is your offer. Inside your band the line runs from ${say(L-userDelta)} to ${say(L+userDelta)}, so it ${holds ? "stays inside the target band: this delta works" : "breaks out of the target band: this delta is too wide"}.`, `La retta y = x più 2 vicino a x = 2, dove arriva a 4. Una fascia orizzontale di altezza ${say(epsilon)} da una parte e dall'altra di 4 è il bersaglio, e una fascia verticale di larghezza ${say(userDelta)} da una parte e dall'altra di 2 è la tua offerta. Dentro la tua fascia la retta va da ${say(L-userDelta)} a ${say(L+userDelta)}, quindi ${holds ? "resta dentro la fascia bersaglio: questo delta funziona" : "esce dalla fascia bersaglio: questo delta è troppo largo"}.`)}
            viewBox={`0 0 ${W} ${H}`} width="100%" style={{display:"block"}}>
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
            {/* Axis labels. The x sat on the number row at the right end,
                printing over the "4"; above the axis it has the corner to
                itself, which is where the shared Axes puts its own. */}
            <text x={W-8} y={sy(2)-7} fontSize={figPx(12.2, figK, 13)} fontFamily="DM Mono"
              fill={dark?"#8a7a68":"#7a6f60"} textAnchor="end" fontWeight="bold">x</text>
            <text x={44} y={16} fontSize={figPx(12.2, figK, 13)} fontFamily="DM Mono"
              fill={dark?"#8a7a68":"#7a6f60"} fontWeight="bold">f(x)</text>

            {/* Tick marks */}
            {[1,2,3,4].map(v=>(
              <g key={v}>
                <line x1={sx(v)} y1={sy(2)-4} x2={sx(v)} y2={sy(2)+4}
                  stroke={dark?"#5a4a38":"#9a8a78"} strokeWidth={1}/>
                <text x={sx(v)} y={sy(2)+17} fontSize={figPx(12.2, figK, 12)} fontFamily="DM Mono"
                  fill={v===2?"#A32D2D":dark?"#8a7a68":"#7a6f60"} textAnchor="middle"
                  fontWeight={v===2?700:600}>{v}</text>
              </g>
            ))}
            {[3,4,5].map(v=>(
              <g key={v}>
                <line x1={36} y1={sy(v)} x2={44} y2={sy(v)}
                  stroke={dark?"#5a4a38":"#9a8a78"} strokeWidth={1}/>
                <text x={32} y={sy(v)+4} fontSize={figPx(12.2, figK, 12)} fontFamily="DM Mono"
                  fill={v===4?"#A32D2D":dark?"#8a7a68":"#7a6f60"} textAnchor="end"
                  fontWeight={v===4?700:600}>{v}</text>
              </g>
            ))}

            {/* f(x) = x+2 line */}
            <line x1={sx(0.5)} y1={sy(2.5)} x2={sx(3.8)} y2={sy(5.8)}
              stroke={pal.warm} strokeWidth={2.5}/>
            {/* UNDER THE LINE AND WELL INSIDE THE FRAME. Started at sx(3.2),
                the label ran about 68 units wide in a box 300 wide, so it
                reached the right edge of the plot, and the line, still
                climbing through that corner, crossed the second x and struck
                it through. Down here the line clears the tallest glyph by 7
                units at the label’s left end and climbs away from it, the
                label ends more than a hundred units short of the frame, and
                it sits clear of the δ arrow and its readout below. */}
            <text x={sx(1.05)} y={sy(2.6)} fontSize={14} fontFamily="Fraunces,serif"
              fill={TXT(pal.warm, dark)} fontWeight={700}>f(x)=x+2</text>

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
            {/* One-sided, from L up to L+ε: head to head across the whole
                band draws 2ε and labels it ε, on the slide whose entire task
                is judging whether δ is small enough for THIS ε. */}
            <line x1={26} y1={sy(L)} x2={26} y2={sy(L+epsilon)}
              stroke="#A32D2D" strokeWidth={2}/>
            <polygon points={`26,${sy(L+epsilon)} 22,${sy(L+epsilon)+8} 30,${sy(L+epsilon)+8}`}
              fill="#A32D2D"/>
            {/* The y numbers are end-anchored at x=32 and this glyph was
                centred on 19, so ε and the 4 it stands beside were touching.
                It keeps the height of the arrow it names and steps to the
                left of them instead, where the box has 24px nobody uses. */}
            <text x={11} y={(sy(L)+sy(L+epsilon))/2} fontSize={17} fontFamily="DM Mono"
              fill="#A32D2D" fontWeight={700} textAnchor="middle"
              dominantBaseline="middle">ε</text>

            {/* The delta arrow used to run along y = H-16, which is the line
                the x axis numbers sit on, and it is drawn after them, so it
                struck 1, 2 and 3 straight through. There is no room for it
                below them in a 220-tall box, and there is plenty just inside
                the band it measures, so it moves above the axis. */}
            {/* One-sided, from a out to a+δ, for the same reason as ε. */}
            <line x1={sx(a)} y1={sy(2)-12} x2={sx(a+delta)} y2={sy(2)-12}
              stroke={pal.sage} strokeWidth={2}/>
            <polygon points={`${sx(a+delta)},${sy(2)-12} ${sx(a+delta)-8},${sy(2)-16} ${sx(a+delta)-8},${sy(2)-8}`}
              fill={pal.sage}/>
            {/* δ was centred on a, which is exactly where the "2" under the
                x axis sits: the tick ended up 68% inside the letter. It rides
                above the arrow now, inside the band, where nothing else is
                drawn this low. */}
            <text x={(sx(a)+sx(a+delta))/2} y={sy(2)-19} fontSize={17} fontFamily="DM Mono"
              fill={TXT(pal.sage, dark)} fontWeight={700} textAnchor="middle">δ</text>

            {/* THE CALLOUT CAME OUT OF THE PLOT. A 100×36 box drawn inside
                the frame at the right edge, two lines of prose over the
                shaded band, the δ arrow and the dashed guides. What it said
                is already said twice on this slide, by the ε card below the
                figure and by the readout beside the slider, so the picture
                keeps the band and loses the paragraph. */}

            {/* No "how close x must be to 2" box sits in this corner. It
                would say in two lines what the delta arrow below, the delta
                readout under the graph and the definition card above all
                already say, and leaving the corner clear keeps it for the
                decisive point of the picture, the witness drawn below. */}

            {/* Limit point */}
            <circle cx={sx(a)} cy={sy(L)} r={7}
              fill={pal.sand} stroke="#fff" strokeWidth={2.5}/>
            {/* CLEAR ABOVE THE DOT, OUTSIDE BOTH SETS OF GUIDES. Two wrong
                places came before this one. At sy(L)+22 the label sat 22
                units below the point it names, level with f(x) = 3.5, on the
                lower dashed ε edge at the opening ε, with the line crossing
                it on the way up. Then it moved up and left to sy(L)-9, which
                put the left dashed δ boundary at the opening δ straight
                through the "l" of "limit". End-anchored 31 units right of the
                point and 35 above it, the glyphs sit between the two δ
                boundaries (96 and 234 at δ = 1.10), ten units above the upper
                dashed ε edge (ε = 0.50), and a good fifteen clear of the
                line, which does not reach this height until x = 211. */}
            <text x={sx(a)+31} y={sy(L)-35} fontSize={14} fontFamily="Fraunces,serif"
              textAnchor="end" fill={TXT(pal.sand, dark)} fontWeight={700}>{tr(<>limit (2, 4)</>, <>limite (2, 4)</>)}</text>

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
            <ActionPill dark={dark} col="#A32D2D" icon="→" axis="in">{tr(<>Demand, then answer</>, <>Richiesta, poi risposta</>)}</ActionPill>
            <div style={{display:"flex",alignItems:"center",gap:"0.8rem",marginBottom:"0.55rem"}}>
              <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",
                color:TXT("#A32D2D", dark),fontWeight:800,width:38,flexShrink:0}}>ε =</span>
              <div style={{flex:1}}>
                <NumberDrag dark={dark} value={epsilon}
                  ariaLabel={tr("epsilon, the height demanded", "epsilon, l'altezza richiesta")} valueText={tr(`epsilon = ${epsilon.toFixed(2)}`, `epsilon = ${epsilon.toFixed(2).replace(".", ",")}`)}
                  onChange={v=>{setEpsilon(v);setTested(false)}}
                  min={0.05} max={1.5} step={0.05} color="#A32D2D"/>
              </div>
            </div>
            <div style={{display:"flex",alignItems:"center",gap:"0.8rem",marginBottom:"0.7rem"}}>
              <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",
                color:pal.sageT,fontWeight:800,width:38,flexShrink:0}}>δ =</span>
              <div style={{flex:1}}>
                <NumberDrag dark={dark} value={userDelta}
                  ariaLabel={tr("delta, the width you are allowed", "delta, la larghezza che ti è permessa")} valueText={tr(`delta = ${userDelta.toFixed(2)}`, `delta = ${userDelta.toFixed(2).replace(".", ",")}`)}
                  onChange={v=>{setUserDelta(v);setTested(false)}}
                  min={0.05} max={1.5} step={0.05} color={pal.sage}/>
              </div>
            </div>
            {/* Both quantities sit side by side in the colours of their
                own bands. */}
            <div style={{display:"grid",gridTemplateColumns:"1fr auto 1fr",gap:"0.6rem",
              alignItems:"center",marginBottom:"0.7rem"}}>
              <LiveStat dark={dark} col="#A32D2D" label={tr("ε you demand", "ε che chiedi")}
                value={epsilon.toFixed(2)} sub={tr("red band, on the output", "fascia rossa, sull'uscita")}/>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",color:pal.ink2}}>→</div>
              <LiveStat dark={dark} col={pal.sage} label={tr("δ you offer", "δ che offri")}
                value={userDelta.toFixed(2)} sub={tr("sage band, on the input", "fascia salvia, sull'ingresso")}/>
            </div>
            {!tested ? (
              <motion.button whileHover={{y:-2}} whileTap={{scale:0.97}}
                onClick={()=>{setTested(true);playSound(holds?"discover":"wrong")}}
                style={{width:"100%",padding:"0.8rem",borderRadius:12,border:"none",
                  background:pal.sandF,color:"#fff",fontFamily:"'DM Mono',monospace",
                  fontSize:"1.12rem",fontWeight:800,letterSpacing:"0.04em",cursor:"pointer",
                  boxShadow:`0 5px 18px ${pal.sand}44`}}>{tr(<>
                Test my δ against that ε →
              </>, <>Prova il mio δ contro quell'ε →</>)}</motion.button>
            ) : (
              <motion.div initial={{opacity:0,y:5}} animate={{opacity:1,y:0}}
                style={{borderRadius:12,padding:"0.85rem 1rem",
                  border:`2px solid ${holds?pal.sage:"#A32D2D"}`,
                  background:holds?(dark?"rgba(45,90,78,0.16)":"rgba(45,90,78,0.11)")
                    :(dark?"rgba(163,45,45,0.16)":"rgba(163,45,45,0.11)")}}>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
                  letterSpacing:"0.12em",textTransform:"uppercase",
                  color:TXT(holds?pal.sageT:"#A32D2D", dark),marginBottom:"0.35rem"}}>
                  {holds?tr("Your δ holds", "Il tuo δ regge"):tr("Your δ leaks", "Il tuo δ perde")}
                </div>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
                  lineHeight:1.7}}>
                  {holds
                    ? <>{tr(<>The edge of your window sits at x ={" "}
                        <b style={{fontFamily:"'DM Mono',monospace",color:pal.sageT}}>{(2+userDelta).toFixed(2)}</b>,
                        where f is <b style={{fontFamily:"'DM Mono',monospace",color:pal.sageT}}>{(4+userDelta).toFixed(2)}</b>:
                        but the window stops just short of that edge, because the definition says
                        0 &lt; |x − 2| &lt; δ and excludes it. Every x the window does admit is nearer
                        than that, so every output is strictly nearer than </>, <>Il bordo della tua finestra sta in x = <b style={{fontFamily:"'DM Mono',monospace",color:pal.sageT}}>{(2+userDelta).toFixed(2).replace(".", ",")}</b>, dove f vale <b style={{fontFamily:"'DM Mono',monospace",color:pal.sageT}}>{(4+userDelta).toFixed(2).replace(".", ",")}</b>: ma la finestra si ferma appena prima di quel bordo, perché la definizione dice 0 {"<"} |x − 2| {"<"} δ e lo esclude. Ogni x che la finestra ammette è più vicina di così, quindi ogni uscita dista strettamente meno di </>)}{userDelta.toFixed(2)}{tr(<> to 4,
                        and </>, <> da 4, e </>)}{userDelta.toFixed(2)}{tr(<> is at most the </>, <> è al più il </>)}{epsilon.toFixed(2)}{tr(<> you demanded.
                        The worst case settled the lot.</>, <> che hai chiesto. Il caso peggiore ha deciso tutto.</>)}</>
                    : <>{tr(<>The edge of your window sits at x ={" "}
                        <b style={{fontFamily:"'DM Mono',monospace",color:TXT("#A32D2D", dark)}}>{(2+userDelta).toFixed(2)}</b>,
                        where f is <b style={{fontFamily:"'DM Mono',monospace",color:TXT("#A32D2D", dark)}}>{(4+userDelta).toFixed(2)}</b>:
                        a distance of </>, <>Il bordo della tua finestra sta in x = <b style={{fontFamily:"'DM Mono',monospace",color:TXT("#A32D2D", dark)}}>{(2+userDelta).toFixed(2).replace(".", ",")}</b>, dove f vale <b style={{fontFamily:"'DM Mono',monospace",color:TXT("#A32D2D", dark)}}>{(4+userDelta).toFixed(2).replace(".", ",")}</b>: una distanza di </>)}{userDelta.toFixed(2)}{tr(<> from 4, and you only allowed </>, <> da 4, e tu avevi permesso solo </>)}{epsilon.toFixed(2)}{tr(<>.
                        The red stub above the band is the overshoot. Narrow δ until it is gone.</>, <>. Il moncherino rosso sopra la fascia è lo sforamento. Restringi δ finché non sparisce.</>)}</>}
                </div>
                {holds && (
                  <div style={{marginTop:"0.5rem",fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
                    color:pal.ink,lineHeight:1.65}}>{tr(<>
                    Now tighten ε and find a new δ. You will not run out of them, and not running
                    out is the entire content of the definition.
                  </>, <>Ora stringi ε e trova un nuovo δ. Non li finirai mai, e non finirli mai è tutto il contenuto della definizione.</>)}</div>
                )}
              </motion.div>
            )}
          </div>
        </div>
      })()}
    </motion.div>

    {/* The definition */}
    <motion.div
      initial={{opacity:0,scale:0.97,y:8}} animate={{opacity:1,scale:1,y:0}}
      transition={{delay:0.15,duration:0.45,type:"spring",stiffness:200}}
      style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",
        boxShadow:dark?"0 6px 32px rgba(168,137,62,0.35)":"0 6px 28px rgba(168,137,62,0.15)"}}>
      <div className="kaus-cardx" style={{background:pal.sandF,padding:"0.9rem 1.2rem",
        display:"flex",alignItems:"center",gap:"0.8rem"}}>
        <div style={{width:40,height:40,borderRadius:"50%",
          background:"rgba(255,255,255,0.2)",flexShrink:0,
          display:"flex",alignItems:"center",justifyContent:"center",
          fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:"#fff",fontWeight:700}}>★</div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:"#fff",fontWeight:700}}>{tr(<>
          The ε-δ Definition (Weierstrass, 1850s)
        </>, <>La definizione ε-δ (Weierstrass, anni 1850)</>)}</div>
      </div>
      {/* This is the object the entire module has been building toward,
          so it is not set in body text at 1.16rem separated by <br/>s with
          the implication marked only by a <strong>. The quantifier line keeps
          its wording; the implication is lifted to hero size in the two
          colours the bands in the playground below already wear. */}
      <div className="kaus-cardx" style={{background:dark?"#1a1208":"#fff8ee",
        padding:"1.1rem 1.3rem",borderBottom:`2px solid ${pal.sand}33`}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink2,
          lineHeight:1.7,marginBottom:"0.5rem"}}>{tr(<>
          lim(x→a) f(x) = L means:
        </>, <>lim(x→a) f(x) = L vuol dire:</>)}</div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
          fontWeight:700,lineHeight:1.6,marginBottom:"0.7rem"}}>{tr(<>
          For every <span style={{color:TXT("#A32D2D", dark)}}>ε &gt; 0</span>{" "}
          there exists <span style={{color:pal.sageT}}>δ &gt; 0</span> such that:
        </>, <>Per ogni <span style={{color:TXT("#A32D2D", dark)}}>ε {">"} 0</span> esiste <span style={{color:pal.sageT}}>δ {">"} 0</span> tale che:</>)}</div>
        <div style={{textAlign:"center",fontFamily:"'Fraunces',serif",
          fontSize:"clamp(1.35rem, 5.6vw, 2.25rem)",fontWeight:800,letterSpacing:"-0.015em",
          color:pal.ink,lineHeight:1.35}}>{tr(<>
          if 0 &lt; |x−a| &lt; <span style={{color:pal.sageT}}>δ</span>{" "}
          then |f(x)−L| &lt; <span style={{color:TXT("#A32D2D", dark)}}>ε</span></>, <>se 0 {"<"} |x−a| {"<"} <span style={{color:pal.sageT}}>δ</span> allora |f(x)−L| {"<"} <span style={{color:TXT("#A32D2D", dark)}}>ε</span></>)}
        </div>
      </div>
      {/* "In plain English" carries four beats: the promise, what
          epsilon is, what delta is, and the conclusion. Every sentence is
          kept, split into a lead line, one card per letter in that letter’s
          own colour (the same red and sage as the bands in the playground
          below, so a reader can match card to band without reading either),
          and the conclusion on its own. */}
      <div className="kaus-cardx" style={{background:dark?"rgba(168,137,62,0.11)":"rgba(168,137,62,0.04)",
        padding:"0.95rem 1.2rem",borderRight: `1.5px solid ${pal.sand}`, borderBottom: `1.5px solid ${pal.sand}`, borderLeft: `1.5px solid ${pal.sand}`,borderTop:"none"}}>
        {/* THE SAME SENTENCE, FOR THE SECOND TIME IN 80 PIXELS. "If I can
            answer any tolerance you name, however small, the limit is real"
            is directly above, and the two pills below say the same thing a
            third time in two words each. The pills survive because they are
            the shortest form and they carry the two letters; the paragraph
            goes. */}
        <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(196px, 100%), 1fr))",gap:"0.5rem"}}>
          {[
            {c:"#A32D2D", sym:"ε", role:tr("the challenge", "la sfida"), quote:tr("get within this of L", "arriva entro questa distanza da L")},
            {c:pal.sage,  sym:"δ", role:tr("the response", "la risposta"),  quote:tr("stay within this of a", "resta entro questa distanza da a")},
          ].map(({c,sym,role,quote})=>(
            <div key={sym} style={{borderRadius:12,padding:"0.7rem 0.85rem",
              border:`2px solid ${c}`,background:dark?`${c}16`:`${c}0a`}}>
              <div style={{display:"flex",alignItems:"baseline",gap:"0.5rem",marginBottom:"0.2rem"}}>
                <span style={{fontFamily:"'DM Mono',monospace",fontSize:"2rem",
                  fontWeight:800,color:TXT(c, dark),lineHeight:1.1}}>{sym}</span>
                <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
                  fontWeight:700,color:TXT(c, dark)}}>{tr("is", "è")} {role}</span>
              </div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
                lineHeight:1.55}}>“{quote}”</div>
            </div>
          ))}
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
          lineHeight:1.7,marginTop:"0.7rem"}}>{tr(<>
          If a response always exists, the limit is <b style={{color:pal.sandT}}>L</b>.
        </>, <>Se una risposta esiste sempre, il limite è <b style={{color:pal.sandT}}>L</b>.</>)}</div>
      </div>
    </motion.div>



    {/* The two cards on what makes the definition a proof obligation, and
        the final question that spends them, are a slide of their own. */}
    <Next dark={dark} onClick={next} label={tr("What makes it a proof obligation →", "Che cosa ne fa un obbligo di dimostrazione →")}/>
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

// ── Lim_S8A: what "arbitrarily close" actually means ────────────────────────
//
// THE DIALOGUE AND THE PLAYGROUND ARE TWO SCREENS. The formal-definition
// slide opened with two hundred years of history, then the demand-and-answer
// conversation, then named ε and δ, and only then handed the reader the
// sliders: 3,210 characters and thirty-four framed things before the first
// thing to do. The conversation is the idea and the sliders are the practice
// of it, so the conversation gets the screen where it is read and the
// playground opens the one after.
//
// Nothing is cut. This is the same dialogue, in the same order, ending on
// the same line that hands over to the symbols.
function Lim_S8B({next, dark, onGoToPractice}) {
  const pal = P(dark)
  const a=2, L=4
  // The module's last question and its answered state came here with it.
  const pi = useCoachCompanion({ dark, wrongThreshold: 1 })
  const [ans, setAns] = useState(null)
  const ok = ans
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  return <>
    <SlideIntro dark={dark} beats={[
      {mood:"challenge",eyebrow:"Coach Pi",
       text:tr("Swap two words in the definition and it quietly starts meaning something else. That is where the real work hides.", "Scambia due parole nella definizione e comincia in silenzio a voler dire un'altra cosa. È lì che si nasconde il vero lavoro.")},
    ]}/>
    <CoachTakeover {...pi.takeoverProps}/>
    <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
      letterSpacing:"0.1em",textTransform:"uppercase",color:TXT(pal.warm, dark),marginBottom:"0.3rem"}}>{tr(<>
      What makes it a proof obligation
    </>, <>Che cosa ne fa un obbligo di dimostrazione</>)}</div>
    {/* The definition’s single most important feature is the ORDER of the
        two quantifiers, and printing it and immediately softening it into "in
        plain English" leaves that invisible. Every intuitive limit argument
        in the eight slides before this one is hand-waving precisely because
        it has no order; this is what replaces the hand-waving with a proof
        obligation. It is also where the module’s opening claim lands: the
        definition contains no equation about f at a, only three
        inequalities. */}
    <KeyIdea dark={dark} col={pal.warm} kicker={tr("The part that makes it rigorous", "La parte che la rende rigorosa")}
      reach={<>{tr(<>When an argument about approaching needs to be defended rather than believed: proving a limit, disproving one, or explaining why a plausible-looking claim about infinity is false.</>, <>Quando un ragionamento sull'avvicinarsi va difeso invece che creduto: dimostrare un limite, confutarne uno, o spiegare perché un'affermazione plausibile sull'infinito è falsa.</>)}</>}>
      {tr(<><span style={{color:pal.warmT}}>δ is chosen after ε, and is allowed to depend on it.</span></>, <><span style={{color:pal.warmT}}>δ si sceglie dopo ε, e può dipendere da lui.</span></>)}
      {/* THE WHOLE SLIDE TURNS ON TWO WORD ORDERS, AND THEY WERE IN THE SAME
          PARAGRAPH, three lines apart, which is the one arrangement that
          makes them hard to compare. Stacked, the eye does the comparison
          before the reader has finished the first line. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
        lineHeight:1.7,fontWeight:400,marginTop:"0.5rem"}}>{tr(<>
        Reverse those two and the statement becomes something else entirely.
      </>, <>Inverti quelle due cose e l'affermazione diventa tutt'altro.</>)}</div>
      <div style={{display:"flex",flexDirection:"column",gap:"0.55rem",marginTop:"0.6rem"}}>
        {[
          {col:TXT("#A32D2D", dark), rail:"#A32D2D",
           claim:<>{tr(<>There is a δ that works for every ε</>, <>C'è un δ che funziona per ogni ε</>)}</>,
           verdict:<>{tr(<><b style={{fontWeight:800}}>Impossible</b> for a function that actually
             moves: it demands one single width good for every tolerance at once.</>, <><b style={{fontWeight:800}}>Impossibile</b> per una funzione che si muove davvero: chiede un'unica larghezza buona per ogni tolleranza insieme.</>)}</>},
          {col:pal.sageT, rail:pal.sage,
           claim:<>{tr(<>For every ε there is a δ</>, <>Per ogni ε c'è un δ</>)}</>,
           verdict:<>{tr(<>A promise you can keep, because <b style={{fontWeight:800}}>you get to
             see the demand before you answer it</b>.</>, <>Una promessa che puoi mantenere, perché <b style={{fontWeight:800}}>vedi la richiesta prima di risponderle</b>.</>)}</>},
        ].map(({col,rail,claim,verdict},i)=>(
          <div key={i} style={{borderLeft:`4px solid ${rail}`,paddingLeft:"0.8rem",minWidth:0}}>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:800,
              fontStyle:"italic",color:col,lineHeight:1.45}}>{claim}</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
              lineHeight:1.65,marginTop:"0.15rem"}}>{verdict}</div>
          </div>
        ))}
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
        lineHeight:1.7,fontWeight:400,marginTop:"0.6rem"}}>{tr(<>
        That single ordering is the difference between a proof and a feeling.
      </>, <>Quel solo ordine è la differenza tra una dimostrazione e una sensazione.</>)}</div>
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(210px, 100%), 1fr))",
        gap:"0.5rem",marginTop:"0.9rem"}}>
        {[
          {c:pal.sand, head:tr("Not one equation in sight", "Nemmeno un'equazione in vista"),
            /* The definition is printed in full one card above this one,
               so copying its three inequalities out again was the same
               line twice. What this card is for is the observation about
               them, which the definition cannot make about itself. */
            body:<>{tr(<>Three inequalities and not a single equation, which is the only shape{" "}
              <i>approaching</i> could ever have had.</>, <>Tre disuguaglianze e nemmeno un'equazione, che è l'unica forma che <i>avvicinarsi</i> poteva mai avere.</>)}</>},
          {c:pal.sage, head:tr("The 0 < in front is doing work", "Lo 0 < davanti conta"),
            // Naming the slides it held on is a count of the deck. The claim
            // is about every limit in the chapter, which is what the reader
            // can actually check.
            body:<>{tr(<>It excludes x = a itself, which is why f(a) has been irrelevant to every limit in this chapter. The definition was built to ignore it.</>, <>Esclude x = a stesso, ed è per questo che f(a) è stata irrilevante per ogni limite di questo capitolo. La definizione è stata costruita per ignorarla.</>)}</>},
        ].map(({c,head,body})=>(
          <div key={head} style={{borderRadius:12,padding:"0.72rem 0.85rem",
            border:`2px solid ${c}`,background:dark?`${c}14`:`${c}09`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
              letterSpacing:"0.06em",textTransform:"uppercase",color:TXT(c, dark),marginBottom:"0.3rem"}}>{head}</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.6}}>{body}</div>
          </div>
        ))}
      </div>
    </KeyIdea>

    {/* THREE LESSONS WERE INSIDE ONE CARD, and the card measured 1846px: the
        order of the two quantifiers, what the definition does and does not
        contain, and what δ actually comes out as. Each is worth having and
        none of them is a footnote to the others, so the third one stands on
        its own. Simone: you can say fewer things, but say them well, and
        alternate them with cards, graphs and animations. A reader gets a
        breath between the proof obligation and the arithmetic. */}
    <KeyIdea dark={dark} col={pal.sage} kicker={tr("And what δ actually comes out as", "E che cosa viene davvero fuori come δ")}>
      {/* Two worked cases were a semicolon apart inside the paragraph, so
          the thing they exist to show, that δ depends on how fast f moves,
          had to be inferred from two half-sentences. One line each, and the
          ε/3 at the end is visibly the consequence of the 3x. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink2,
        lineHeight:1.7,fontWeight:400,marginTop:"0.75rem"}}>{tr(<>
        The widest δ that survives depends entirely on f.
      </>, <>Il δ più largo che sopravvive dipende interamente da f.</>)}</div>
      <div style={{display:"flex",flexDirection:"column",gap:"0.35rem",marginTop:"0.5rem"}}>
        {[
          {f:"f(x) = x+2", t:<>{tr(<>the output gap |f(x)−4| is literally the input gap |x−2|,
            so δ = ε is honest.</>, <>lo scarto in uscita |f(x)−4| è letteralmente lo scarto in ingresso |x−2|, quindi δ = ε funziona.</>)}</>},
          {f:"f(x) = 3x", t:<>{tr(<>the outputs move three times as fast, so the honest answer
            is <b className="kaus-nowrap" style={{color:pal.sageT}}>δ = ε/3</b>.</>, <>le uscite si muovono tre volte più in fretta, quindi la risposta giusta è <b className="kaus-nowrap" style={{color:pal.sageT}}>δ = ε/3</b>.</>)}</>},
        ].map(({f,t})=>(
          <div key={f} style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
            lineHeight:1.65,minWidth:0}}>
            <b style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:800,
              color:pal.warmT,whiteSpace:"nowrap"}}>{f}</b>{": "}{t}
          </div>
        ))}
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink2,
        lineHeight:1.7,fontWeight:400,marginTop:"0.5rem"}}>{tr(<>
        Finding that number for a given f is the work.
      </>, <>Trovare quel numero per una data f è il lavoro.</>)}</div>
    </KeyIdea>
    {/* Flavour `last`: the final question of the module, on the
        definition every earlier slide has been leaning on. */}
    {/* THE QUESTION AND THE TIP BOTH BILLED THE READER FOR A SESSION THEY
        HAD NOT HAD. The playground above opens at ε = 0.50 and δ = 1.10
        with nothing tested, so “the playground you just used” and “you have
        just watched one δ fail” are both false on arrival. The playground is
        still where the answer is found, so the question points at it and the
        tip says what to do with it. */}
    <MCQ dark={dark} topic={tr("Why the order of the two cannot be swapped", "Perché l'ordine dei due non si può scambiare")} accent="#A32D2D"
      flavour="last"
      coachTip={tr("Fix a δ, then tighten ε until it fails. Ask what that says about any claim to have found a single best δ.", "Fissa un δ, poi stringi ε finché non funziona più. Chiediti che cosa dice questo di chiunque affermi di aver trovato un unico δ migliore di tutti.")}
      q={<>{tr(<>Somebody says they have found <b style={{color:pal.sageT}}>one δ</b> that answers{" "}
        <b style={{color:TXT("#A32D2D", dark)}}>every ε at once</b> for f(x) = x + 2.{" "}
        <b style={{color:TXT("#A32D2D", dark)}}>What, in the playground above, disproves it?</b></>, <>Qualcuno dice di aver trovato <b style={{color:pal.sageT}}>un δ</b> che risponde a <b style={{color:TXT("#A32D2D", dark)}}>ogni ε insieme</b> per f(x) = x + 2. <b style={{color:TXT("#A32D2D", dark)}}>Che cosa, nel laboratorio qui sopra, lo smentisce?</b></>)}</>}
      hint={[
        <>{tr(<>Take their δ, whatever number it is, and ask what the window is still letting through at its own edge.</>, <>Prendi il suo δ, qualunque numero sia, e chiediti che cosa la finestra lascia ancora passare al proprio bordo.</>)}</>,
        <>{tr(<>Then you get to name an ε. Name one smaller than that, and their δ is already leaking.</>, <>Poi tocca a te nominare un ε. Nominane uno più piccolo di quello, e il suo δ sta già perdendo.</>)}</>,
      ]}
      options={[
        tr("Whatever δ they name, an ε smaller than its overshoot is available", "Qualunque δ nomini, è disponibile un ε più piccolo del suo sforamento"),
        tr("Nothing does: f is continuous, so one δ really is enough", "Niente: f è continua, quindi un solo δ basta davvero"),
        tr("f(2) exists, and the definition excludes x = 2", "f(2) esiste, e la definizione esclude x = 2"),
        tr("The δ slider has a smallest step, so δ cannot reach 0", "Lo slider di δ ha un passo minimo, quindi δ non può arrivare a 0"),
      ]}
      correct={0}
      wrongNotes={[
        null,
        tr("f being continuous is why a δ exists for EACH ε, and that is not the same as one δ serving them all. Shrink ε and watch the band they named stop fitting.", "Che f sia continua è il motivo per cui esiste un δ per OGNI ε, e non è la stessa cosa di un solo δ che li serve tutti. Restringi ε e guarda la fascia che ha nominato smettere di andare bene."),
        tr("The definition does exclude x = a, and that is not the issue here: the claim is about one δ covering every ε, and it fails for a reason that has nothing to do with the point itself.", "La definizione esclude davvero x = a, e qui non è quello il problema: l'affermazione riguarda un solo δ che copre ogni ε, e cade per un motivo che non ha niente a che fare con il punto stesso."),
        tr("The slider is a limitation of the playground, not of the mathematics. The claim would still be false with a slider of infinite precision, because ε can always be made smaller than whatever δ allows.", "Lo slider è un limite del laboratorio, non della matematica. L'affermazione sarebbe falsa anche con uno slider di precisione infinita, perché ε si può sempre rendere più piccolo di qualunque cosa δ permetta."),
      ]}
      explanation={<>
        <ExFacts dark={dark} accent={"#A32D2D"} items={[
          {term:tr("The order", "L'ordine"), read:tr("is ε first, then δ. The sceptic picks ε knowing nothing, and the prover answers it knowing ε.", "è prima ε, poi δ. Lo scettico sceglie ε senza sapere niente, e chi dimostra gli risponde conoscendo ε."), color:TXT("#A32D2D", dark)},
          {term:tr("A fixed δ", "Un δ fisso"), read:tr("lets through outputs up to δ away from 4, since here |f(x) − 4| = |x − 2|. Name ε = δ/2 and it leaks.", "lascia passare uscite fino a δ da 4, visto che qui |f(x) − 4| = |x − 2|. Nomina ε = δ/2 e perde."), color:pal.sageT},
          {term:tr("Which is why", "Ecco perché"), read:tr("δ = ε is not one window but a rule that manufactures a window for whatever ε arrives.", "δ = ε non è una finestra ma una regola che fabbrica una finestra per qualunque ε arrivi.")},
        ]}/>
        <ExNote dark={dark} accent={pal.sand} label={tr("Who speaks first", "Chi parla per primo")}>{tr(<>
          The sceptic names ε, the prover answers with δ, never the other way round. Swap the
          order and you have written down a different, much stronger, and here false claim.
        </>, <>Lo scettico nomina ε, chi dimostra risponde con δ, mai al contrario. Scambia l'ordine e hai scritto un'altra affermazione, molto più forte, e qui falsa.</>)}</ExNote>
      </>}
      takeaway={<>{tr(<>ε is the demand and δ is the response, in that order. A proof is never one window, it is a rule that produces a window for any demand that is made.</>, <>ε è la richiesta e δ la risposta, in quest'ordine. Una dimostrazione non è mai una finestra sola, è una regola che produce una finestra per qualunque richiesta venga fatta.</>)}</>}
      onAnswer={v=>{if(v){pi.clearWrong();setAns(true)}else{pi.bumpWrong(tr("Take their δ as a fixed number and work out the worst output it still admits. Then remember whose turn it is to choose ε, and that nothing stops you choosing one smaller than that.", "Prendi il suo δ come numero fisso e calcola l'uscita peggiore che ammette ancora. Poi ricorda a chi tocca scegliere ε, e che niente ti impedisce di sceglierne uno più piccolo di così."))}}}
    />

    {ok&&(
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
        <SlideVerdict dark={dark}/>
        <LevelBadge dark={dark} label={tr("ε-δ: for every ε>0 there exists δ>0 such that…", "ε-δ: per ogni ε>0 esiste δ>0 tale che…")}/>
        <motion.button onClick={()=>onGoToPractice?.()}
          whileHover={{y:-2}} whileTap={{scale:0.97}}
          style={{display:"block",width:"100%",padding:"0.95rem",background:pal.warmF,border:"none",
            borderRadius:12,color:"#fff",fontSize:"1.12rem",fontWeight:700,cursor:"pointer",
            boxShadow:`0 6px 24px ${pal.warm}44`}}>{tr(<>
          Go to Practice →
        </>, <>Vai alla pratica →</>)}</motion.button>
      </motion.div>
    )}
  </>
}

function Lim_S8A({next, dark}) {
  const pal = P(dark)
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  return<>
    <SlideIntro dark={dark} beats={[
      { mood:"thinking", eyebrow:"Coach Pi",
        text:tr("Eight slides of as close as you like, and nobody has said how close that is.", "Otto slide di vicino quanto vuoi, e nessuno ha detto quanto vicino.") },
    ]}/>
    {/* THE SLIDE'S NAME WAS A CARD HEADER, so the chapter's hardest slide
        opened with no name of its own at the top of it. The eyebrow is that
        same header, moved up to where every other slide in the project keeps
        it, and the card it was on now starts on the conversation it holds.
        The line under it is the slide's own closing sentence, "the demand and
        the window are all of it", said once at the top as well, because that
        pair is what the reader is being asked to carry out of here. */}
    <SlideEyebrow dark={dark} color={pal.sand}>{tr(<>What arbitrarily close actually means</>, <>Che cosa vuol dire davvero vicino quanto vuoi</>)}</SlideEyebrow>
    <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.42rem,5.6vw,1.72rem)",fontWeight:800,
      color:pal.ink,lineHeight:1.25,margin:"0.4rem 0 1rem"}}>{tr(<>
      A demand, and <span style={{color:pal.sandT}}>a window for every demand.</span></>, <>Una richiesta, e <span style={{color:pal.sandT}}>una finestra per ogni richiesta.</span></>)}
    </div>
    {/* Build epsilon and delta from scratch, with no symbols yet */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.18,duration:0.4}}
      style={{borderRadius:12,overflow:"hidden",marginBottom:"0.9rem",
        boxShadow:dark?"0 4px 20px rgba(0,0,0,0.3)":"0 4px 16px rgba(0,0,0,0.08)"}}>
      {/* This is literally a conversation, so it is drawn as one:
          challenges on one side in the epsilon colour, responses on the other
          in the delta colour. Eight flat lines of dialogue separated by <br/>
          is uniform texture, and it buries the one thing this slide is for.
          Every sentence is preserved, and the roles are visible before a word
          is read. */}
      <div className="kaus-cardx" style={{background:dark?"#140e04":"#fffcf5",padding:"1rem 1.2rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
          lineHeight:1.6,fontWeight:700,marginBottom:"0.85rem"}}>{tr(<>
          Say I claim: as x approaches 2, f(x) approaches 4. You’re skeptical.
        </>, <>Diciamo che io affermo: quando x si avvicina a 2, f(x) si avvicina a 4. Tu sei scettico.</>)}</div>
        <div style={{display:"flex",flexDirection:"column",gap:"0.5rem"}}>
          {[
            {who:tr("You demand", "Tu chiedi"), c:"#A32D2D", side:"left",
              t:<>{tr(<><i>Prove f(x) stays <b style={{color:TXT("#A32D2D", dark)}}>within 0.1</b> of 4.</i></>, <><i>Dimostra che f(x) resta <b style={{color:TXT("#A32D2D", dark)}}>entro 0,1</b> da 4.</i></>)}</>},
            {who:tr("I answer", "Rispondo io"), c:pal.sage, side:"right",
              t:<>{tr(<>“Keep x <b style={{color:pal.sageT}}>within 0.1</b> of 2, and it does.” ✓</>, <>“Tieni x <b style={{color:pal.sageT}}>entro 0,1</b> da 2, e ci resta.” ✓</>)}</>},
            {who:tr("You push", "Tu insisti"), c:"#A32D2D", side:"left",
              t:<>{tr(<>“Then <b style={{color:TXT("#A32D2D", dark)}}>within 0.001</b> of 4.”</>, <>“Allora <b style={{color:TXT("#A32D2D", dark)}}>entro 0,001</b> da 4.”</>)}</>},
            {who:tr("I answer", "Rispondo io"), c:pal.sage, side:"right",
              t:<>{tr(<>I find a tighter window. ✓ You push harder again. I always find a window.</>, <>Trovo una finestra più stretta. ✓ Insisti ancora di più. Trovo sempre una finestra.</>)}</>},
          ].map(({who,c,side,t},i)=>(
            <motion.div key={i} initial={{opacity:0,x:side==="left"?-12:12}} animate={{opacity:1,x:0}}
              transition={{delay:0.25+i*0.12,type:"spring",stiffness:260}}
              style={{display:"flex",justifyContent:side==="left"?"flex-start":"flex-end"}}>
              <div style={{maxWidth:"86%",borderRadius:12,padding:"0.7rem 0.95rem",
                border:`2px solid ${c}`,background:dark?`${c}18`:`${c}0b`,
                borderBottomLeftRadius:side==="left"?4:13,
                borderBottomRightRadius:side==="left"?13:4}}>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
                  letterSpacing:"0.1em",textTransform:"uppercase",color:TXT(c, dark),marginBottom:"0.2rem"}}>{who}</div>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.6}}>{t}</div>
              </div>
            </motion.div>
          ))}
        </div>
        <div style={{marginTop:"0.95rem",padding:"0.85rem 1rem",borderRadius:12,
          borderLeft:`5px solid ${pal.warm}`,background:dark?`${pal.warm}18`:`${pal.warm}0c`}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:700,
            color:pal.ink,lineHeight:1.5}}>{tr(<>
            If I can answer <span style={{color:pal.warmT}}>ANY</span> tolerance you name,
            however small, the limit is real.
          </>, <>Se riesco a rispondere a <span style={{color:pal.warmT}}>QUALUNQUE</span> tolleranza tu nomini, per quanto piccola, il limite è reale.</>)}</div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:600,color:pal.ink,
            lineHeight:1.7,marginTop:"0.5rem"}}>{tr(<>
            Mathematicians named your tolerance <b style={{color:TXT("#A32D2D", dark)}}>ε (epsilon)</b>{" "}
            and my window <b style={{color:pal.sageT}}>δ (delta)</b>, and that is the whole of the notation.
          </>, <>I matematici hanno chiamato la tua tolleranza <b style={{color:TXT("#A32D2D", dark)}}>ε (epsilon)</b> e la mia finestra <b style={{color:pal.sageT}}>δ (delta)</b>, ed è tutta la notazione.</>)}</div>
          {/* AND WHY THOSE TWO LETTERS. "Nothing more than that" is true and
              still leaves the reader suspecting the notation of being chosen
              to look difficult. The usual account is that both letters were
              picked as mnemonics in French, which turns the one remaining
              arbitrary-looking thing on the slide into a thing that follows.
              _TEACHING_STANDARD rule 13. */}
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.22rem",color:pal.ink,
            lineHeight:1.7,marginTop:"0.5rem",opacity:0.95}}>{tr(<>
            Both are usually put down to Cauchy writing in French:{" "}
            <b style={{color:TXT("#A32D2D", dark)}}>ε</b> for <i>erreur</i>, the error you are
            allowed to leave in the output, and <b style={{color:pal.sageT}}>δ</b> for{" "}
            <i>différence</i>, the difference in x you are allowed to keep. Two initials, doing
            exactly what initials do.
          </>, <>Di solito si attribuiscono entrambe a Cauchy, che scriveva in francese: <b style={{color:TXT("#A32D2D", dark)}}>ε</b> per <i>erreur</i>, l'errore che ti è permesso lasciare nell'uscita, e <b style={{color:pal.sageT}}>δ</b> per <i>différence</i>, la differenza in x che ti è permesso tenere. Due iniziali, che fanno esattamente quello che fanno le iniziali.</>)}</div>
        </div>
      </div>
    </motion.div>

    {/* THE LINE CREDITED THE READER WITH A SESSION THEY HAVE NOT HAD. The
        dialogue above is prose: there is nothing in it to press, so nobody has
        played either part by the time they reach this line. Naming the two
        parts says the same thing about the card above without billing anyone
        for it. */}
    <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}} transition={{delay:0.3,duration:0.35}}
      style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
        color:pal.ink,lineHeight:1.7,marginBottom:"0.9rem"}}>{tr(<>
      Those two parts, the demand and the window, are all of it. Here it is in symbols:
    </>, <>Quelle due parti, la richiesta e la finestra, sono tutto. Eccole in simboli:</>)}</motion.div>
    <Next dark={dark} onClick={next} label={tr("Now put numbers on it →", "Ora mettici dei numeri →")}/>
  </>
}

function buildSlides(dark){
  const pal=P(dark)
  return[
    {accent:pal.warm,content:({next,dark})=><Lim_S0 next={next} dark={dark}/>},
    {accent:pal.warm,content:({next,dark})=><Lim_S1 next={next} dark={dark}/>},
    {accent:pal.sand,content:({next,dark})=><Lim_S1B next={next} dark={dark}/>},
    {accent:pal.sage,content:({next,dark})=><Lim_S2 next={next} dark={dark}/>},
    {accent:pal.warm,content:({next,dark})=><Lim_S3 next={next} dark={dark}/>},
    {accent:pal.sage,content:({next,dark})=><Lim_S4 next={next} dark={dark}/>},
    {accent:pal.warm,content:({next,dark})=><Lim_S4B next={next} dark={dark}/>},
    {accent:pal.sand,content:({next,dark})=><Lim_S5 next={next} dark={dark}/>},
    {accent:pal.sage,content:({next,dark})=><Lim_S5A next={next} dark={dark}/>},
    {accent:pal.sage,content:({next,dark})=><Lim_S5B next={next} dark={dark}/>},
    {accent:pal.warm,content:({next,dark})=><Lim_S6 next={next} dark={dark}/>},
    {accent:pal.sage,content:({next,dark})=><Lim_S7 next={next} dark={dark}/>},
    {accent:pal.sage,content:({next,dark})=><Lim_S7A next={next} dark={dark}/>},
    {accent:pal.sand,content:({next,dark})=><Lim_S7B next={next} dark={dark}/>},
    {accent:pal.sand,content:({next,dark})=><Lim_S8A next={next} dark={dark}/>},
    {accent:pal.sand,content:({next,dark})=><Lim_S8 next={next} dark={dark}/>},
    {accent:pal.warm,content:({next,dark,onGoToPractice})=><Lim_S8B next={next} dark={dark} onGoToPractice={onGoToPractice}/>},
  ]
}

export default function LimitsModule({sent,mode,darkMode,onComplete,onGoToPractice,startSlide,onSlideChange}){
  // Re-entering the chapter starts the slide tallies from nothing.
  useEffect(()=>{ resetTally() },[])
  const pal=P(darkMode)
  // `sent` is set when the reader was aimed at a specific slide from outside
  // the chapter, by the beliefs panel’s "Take it apart", which knows exactly
  // which slide dismantles the belief. Module has already skipped its own
  // Learn/Practice intro for such a visit, so this component must not open
  // its OWN landing page offering the same two choices again: being sent
  // somewhere and then asked where you want to go is not a deep link.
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
  // Giving the visible slide’s whole subtree a `key={slide}` inside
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
  {/* The chapter landing carries one flourish beside its own big symbol: a curve, an arc, a row of dots, drawn at 0.6 opacity next to a heading that already names the subject. It illustrates the title rather than adding to it, and every one of the twenty-one chapters has the same one, so none of them is announced. */}
  if(view==="landing")return<motion.div initial={{opacity:0,y:16}} animate={{opacity:1,y:0}} style={{maxWidth:720,margin:"0 auto",padding:"1rem"}}><div className="kaus-mast" style={{display:"flex",alignItems:"center",gap:"1rem",flexWrap:"wrap",marginBottom:"1.15rem",paddingTop:"0.3rem"}}><div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.9rem,8vw,2.6rem)",fontWeight:500}}><span style={{color:pal.ink}}>lim</span><span style={{color:pal.sandT}}> x→a</span><span style={{color:pal.ink}}> </span><span style={{color:pal.warmT}}>f(x)</span></div><svg aria-hidden="true" focusable="false" width="150" height="70" viewBox="0 0 150 70" style={{flexShrink:0,opacity:0.6}}><motion.path d="M 8 55 Q 75 -8 108 34" fill="none" stroke={pal.sage} strokeWidth={3} strokeLinecap="round" strokeDasharray="1 0" initial={{pathLength:0,opacity:0}} animate={{pathLength:1,opacity:1}} transition={{duration:1,ease:"easeInOut",delay:0.2}}/><motion.path d="M 142 8 Q 118 30 110 33" fill="none" stroke={pal.sage} strokeWidth={3} strokeLinecap="round" initial={{pathLength:0,opacity:0}} animate={{pathLength:1,opacity:1}} transition={{duration:0.6,ease:"easeInOut",delay:1.1}}/><motion.circle cx="109" cy="34" r="5" fill={pal.warm} initial={{opacity:0,scale:0.4}} animate={{opacity:1,scale:1}} transition={{delay:1.6,duration:0.4}}/><line x1="109" y1="0" x2="109" y2="62" stroke={pal.bdr} strokeWidth={1} strokeDasharray="3 3"/></svg></div><ChapterTitle dark={darkMode} pal={pal}
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              title={<>{tr(<>The mathematics of approaching.</>, <>La matematica dell'avvicinarsi.</>)}</>}
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              blurb={<>{tr(<>Zoom in on any smooth curve, then zoom in again, and the bend gives up: <strong style={{color:pal.warmT}}>what is left on the screen is a straight line</strong>. Nothing about the curve changed. Limits are how that sentence is made exact, and the rest of calculus is built on top of it.</>, <>Ingrandisci una curva liscia qualsiasi, poi ingrandisci ancora, e la curvatura si arrende: <strong style={{color:pal.warmT}}>quello che resta sullo schermo è una retta</strong>. Della curva non è cambiato niente. I limiti sono il modo in cui quella frase diventa esatta, e il resto dell'analisi è costruito sopra.</>)}</>}/>{/* The four application labels that used to stand here, and why they are gone, are in chapterOut.jsx. The block itself is below the two doors, so a reader who already knows they want in is not made to read past it. */}<ChapterDoors n={7} dark={darkMode} pal={pal}
        learnDesc={tr("What approaching actually means, and then every way there is to pin one down: one-sided limits, continuity, L’Hôpital, the squeeze, infinity, and ε-δ.", "Che cosa vuol dire davvero avvicinarsi, e poi ogni modo che c'è per inchiodarlo: limiti unilaterali, continuità, de l'Hôpital, il confronto, l'infinito, ed ε-δ.")}
        practiceDesc={tr("No clock anywhere, because rushing a limit is how you get it wrong.", "Nessun orologio da nessuna parte, perché affrettare un limite è il modo per sbagliarlo.")}
        onLearn={()=>setView("learn")} onPractice={()=>onGoToPractice?.()}/>

      </motion.div>
  
  function goPrevOrExit(){
    stopSpeaking();piSilence()
    if(slide>0){
      setSlide(s=>Math.max(s-1,0))
      scrollPageToTop()
    }else{
      setView("landing")
    }
  }
  return<div><div style={{display:"flex",alignItems:"center",gap:"1rem",maxWidth:720,margin:"0 auto",marginBottom:"1rem"}}><motion.button whileHover={{scale:1.03,x:-2}} whileTap={{scale:0.96}} onClick={goPrevOrExit} style={{background:`${pal.warm}14`,border:`1.5px solid ${pal.warm}50`,borderRadius:12,padding:"0.5rem 1rem",color:pal.ink,fontSize:"0.93rem",fontWeight:600,fontFamily:"'DM Mono',monospace",letterSpacing:"0.08em",textTransform:"uppercase",cursor:"pointer",minHeight:40,display:"flex",alignItems:"center",gap:"0.4rem",boxShadow:`0 2px 8px ${pal.warm}14`}}>{tr(<><span aria-hidden="true">←</span> Previous</>, <><span aria-hidden="true">←</span> Precedente</>)}</motion.button>{/* NOTHING BETWEEN THE TWO. There was a progress bar here, and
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
        </div></div><div style={{position:"relative",maxWidth:720,margin:"0 auto"}}>{slides.map((s,i)=>{
    if(!visited.has(i) && i!==slide) return null
    // The slide card’s horizontal padding is fluid, floored at 1rem and still
    // 2.4rem from 853px up, rather than a flat 2.4rem. This container has no
    // padding of its own, so a flat 2.4rem spends 77px of a 360px phone,
    // better than a fifth of the screen, on whitespace and hands every slide
    // a 283px column. That single number is behind most of what goes wrong at
    // phone width: the MCQ option grid asks for tracks of at least 255px and
    // would have 240px to put them in, so the options are clipped by the
    // arena’s own overflow:hidden, and a 340-wide viewBox drawn into 283px
    // renders its 11.5px axis labels at 9.6px. Fluid padding leaves the
    // desktop card unchanged and grows the phone column to 328px.
    return <div key={i} style={{display:i===slide?"block":"none"}}>
      <motion.div
        initial={{opacity:0,y:24,scale:0.98}}
        animate={{opacity:1,y:0,scale:1}}
        transition={{duration:0.32,ease:[0.25,0.46,0.45,0.94]}}
        style={{background:pal.card,borderRight: `1px solid ${pal.bdr}`, borderBottom: `1px solid ${pal.bdr}`, borderLeft: `1px solid ${pal.bdr}`,borderTop:`3px solid ${s.accent}`,borderRadius:16,padding:"clamp(1.2rem,4.2vw,2.2rem) clamp(1rem,4.5vw,2.4rem)",boxShadow:darkMode?"0 8px 48px rgba(0,0,0,0.5)":"0 8px 48px rgba(0,0,0,0.08)"}}>
        <SlideScope id={"m7s"+i}>{s.content({next:goNext,onGoToPractice:goToPractice,onComplete,dark:darkMode})}</SlideScope>
        <SlideAside n={7} i={i} dark={darkMode} />
      </motion.div>
    </div>
  })}</div></div>
}
