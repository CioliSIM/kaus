import {L as tr, markItalian } from "../lang"
import { useState, useEffect, useLayoutEffect, useRef, createContext, useContext, Fragment } from "react"
import { scrollPageToTop, glide } from "../pageTop"
import { motion, AnimatePresence } from "framer-motion"
// No axios import: this module makes no network call. Every question in it is
// graded client-side.
import { coachSay, piPresence, piSilence, claimCoachOverlay, releaseCoachOverlay } from "../CoachOverlay"
import Coach, { stopSpeaking, SpeakThis } from "../Coach"
// THE STUCK SHEET IS GONE FROM THIS CHAPTER. A wrong answer used to
// summon a bottom sheet with one sentence in it, over the options it was
// talking about; that sentence is now inside the question card, under
// Pi's own reaction, as `wrongNote`. With nothing left to open the sheet,
// the companion that owned it and the takeover it rendered came out too
// rather than staying mounted on nine slides doing nothing.
import { CoachGuide } from "../CoachCompanion"
import { askText, splitAsk } from "../AskBlock"
import { litText, quietText, whiteOn, mutedText, axisLabel } from "../textSafe"
import { noteRep } from "../trainingLog"
import { sliderKeys, sliderAria } from "../sliderA11y"
import { useFigK, figPx, Upshot, Hi } from "../slideKit"
import { ChapterTitle, ChapterDoors } from "../ChapterLanding"
import SlideAside from "../SlideAside"
import { sharedAudioCtx } from "../audio"

// Exponents are written as real superscript characters, never as a caret, so a
// value built at runtime reads the same as one typed into the prose.
const TO_SUP={"0":"⁰","1":"¹","2":"²","3":"³","4":"⁴","5":"⁵","6":"⁶","7":"⁷","8":"⁸","9":"⁹","-":"⁻","−":"⁻","n":"ⁿ","k":"ᵏ","x":"ˣ","(":"⁽",")":"⁾","+":"⁺"}
const sup=(v)=>String(v).split("").map(c=>TO_SUP[c]||c).join("")

const P=(dark)=>({ink:dark?"#e8e0d4":"#1a1814",ink2:dark?"#9e9080":"#4a4540",bg2:dark?"#181510":"#f2ede4",bdr:dark?"#2a2620":"#ddd5c8",card:dark?"#1a1714":"#ffffff",warm:dark?"#d4703a":"#c8602a", warmT:dark?"#d97f4f":"#a24c1c",sage:dark?"#4a8070":"#2d5a4e", sageT:dark?"#5b9a8a":"#2d5a4e",sand:dark?"#b89848":"#a8893e", sandT:dark?"#b89848":"#786024",viol:"#6030c0",gold:"#c89020",
  // Text-safe partners. The raw hues above are fills, borders and glows;
  // used as TEXT several of them measured under 4.5:1, so these are the
  // same hues taken to at least 5:1 against white and against the dark
  // card. Only type changes colour, never a surface.
  violT: dark ? "#be6eff" : "#6030c0",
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
})

// An accent handed back as the colour it has to be when used as TEXT. The raw
// hues are fills, borders and glows; several of them measured under 4.5:1 as
// type, so every label that takes a slide's accent goes through here. Only
// type changes; no surface does.
const _TXT = (() => { const m = { d: {}, l: {} }
  for (const dk of [true, false]) { const p = P(dk)
    for (const k of ["warm", "sage", "sand", "viol", "gold"]) if (p[k] && p[k + "T"]) m[dk ? "d" : "l"][p[k]] = p[k + "T"] }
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
// The same hue again, as a SURFACE that can carry white type. A block whose
// job is to be the loudest thing on screen has to be filled, and the fill
// cannot be the hue that was tuned to be read AS text on a light page.
const _FILL = (() => { const m = {}
  for (const dk of [true, false]) { const p = P(dk)
    for (const k of ["warm", "sage", "sand", "viol", "gold"]) if (p[k] && p[k + "F"]) m[p[k]] = p[k + "F"] }
  return m })()
const FILL = (c) => _FILL[c] || c
// Multi-digit unicode superscript exponents (e.g. "10¹²⁰") render with digits
// at inconsistent heights in most fonts, because the single-digit superscript
// codepoints come from different Unicode blocks. Any run of 2+ superscript
// digits is split out into a real <sup> with normal digits, which every font
// aligns correctly. Single superscript digits are left alone: they render
// fine.
const SUP_MAP={"⁰":"0","¹":"1","²":"2","³":"3","⁴":"4","⁵":"5","⁶":"6","⁷":"7","⁸":"8","⁹":"9"}
function fixExp(text){if(typeof text!=="string")return text;return text.split(/([⁰¹²³⁴⁵⁶⁷⁸⁹]{2,})/g).map((p,i)=>/^[⁰¹²³⁴⁵⁶⁷⁸⁹]{2,}$/.test(p)?<sup key={i}>{p.split("").map(c=>SUP_MAP[c]).join("")}</sup>:p)}
// ── playSound ────────────────────────────────────────────────────────────────
// One AudioContext, created on first use and reused. Building a new one per
// call and never closing it does not survive a Learn pass through this
// module, which fires the sound dozens of times: browsers cap live contexts
// per document (WebKit at four to six), so past the cap the constructor
// throws, the bare catch swallows it, and every sound in the module stays
// silent for the rest of the session with nothing in the console.
// The context is shared with every other sound in the app. See audio.js:
// each file solving the cap on its own is what put the application past it.
function audioCtx() { return sharedAudioCtx() }
// `tick` is the one the drag bars use, and it is the same note and the
// same length as the tick in Quadratics, because a control that behaves
// the same should sound the same.
function playSound(t){try{const c=audioCtx();if(!c)return;const o=c.createOscillator(),g=c.createGain();o.connect(g);g.connect(c.destination);if(t==="tick"){o.frequency.value=440;g.gain.setValueAtTime(0.08,c.currentTime);g.gain.exponentialRampToValueAtTime(0.001,c.currentTime+0.06);o.start();o.stop(c.currentTime+0.1);o.onended=()=>{try{o.disconnect();g.disconnect()}catch{}};return}if(t==="correct"){o.frequency.value=523;g.gain.setValueAtTime(0.18,c.currentTime);g.gain.exponentialRampToValueAtTime(0.001,c.currentTime+0.4)}else{o.frequency.value=200;g.gain.setValueAtTime(0.12,c.currentTime);g.gain.exponentialRampToValueAtTime(0.001,c.currentTime+0.25)};o.start();o.stop(c.currentTime+0.5);o.onended=()=>{try{o.disconnect();g.disconnect()}catch{}}}catch(e){}}

// ── deferred UI steps ────────────────────────────────────────────────────────
// Four setTimeout calls in this module schedule work (a focus, a coach line,
// a scroll). With no handle stored, a component unmounted inside the delay
// goes on firing into a dead tree and holds its closure alive, and the whole
// module unmounts on navigation. `later` is the same call with the handle
// kept and cleared on unmount. The same helper lives in SystemsModule.jsx.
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

// Anti-repeat picker for coach reaction lines. Each call site passes a ref of
// its own (useRef(-1)) so the exact same line never lands twice in a row
// there. The same helper lives in QuadraticModule.jsx.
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

// Shared pool for every MCQ's own inline feedback. A small animated Coach
// reacts inside the feedback box itself, the one spot on screen guaranteed
// visible the instant an answer lands, rather than through the corner
// CoachOverlay avatar and its bus. It fires on every answer, right or wrong.
const CORRECT_LINES = [
  "Yes. You found the structure before you found the number.",
  "The order question came first, the formula second. That is the only hard part of this subject.",
  "You went at the shape of it rather than the size of it. That is the move.",
  "Right. You named the object being counted before you reached for a formula.",
  "Right lens. The arithmetic here was never the problem, choosing the lens was.",
  "Counting problems collapse the second the pattern shows up. That one just collapsed.",
  "That one went at the structure rather than at the arithmetic.",
  "Yes. Nothing was listed out, and listing out is what this chapter exists to avoid.",
  "Correct. You decided whether two arrangements were the same thing, and everything else followed.",
  "Right. Counting is easy once you know exactly what counts as one.",
  "Yes. You went at the question rather than at the arithmetic, and that is the order.",
  "Got it. You settled what one arrangement is, and the counting followed from that.",
]
// The same, in Italian.
const CORRECT_LINES_IT = [
  markItalian("Sì. Hai trovato la struttura prima di trovare il numero."),
  markItalian("Prima la domanda sull'ordine, poi la formula. È l'unica parte difficile di questa materia."),
  markItalian("Sei andato alla forma della cosa invece che alla sua grandezza. È questa la mossa."),
  markItalian("Giusto. Hai dato un nome all'oggetto che stavi contando prima di prendere una formula."),
  markItalian("La lente giusta. L'aritmetica qui non è mai stata il problema, scegliere la lente sì."),
  markItalian("I problemi di conteggio crollano nel momento in cui compare lo schema. Questo è appena crollato."),
  markItalian("Quella è andata alla struttura invece che all'aritmetica."),
  markItalian("Sì. Non hai elencato niente, ed elencare è proprio quello che questo capitolo esiste per evitare."),
  markItalian("Corretto. Hai deciso se due disposizioni fossero la stessa cosa, e tutto il resto è venuto da lì."),
  markItalian("Giusto. Contare è facile una volta che sai esattamente che cosa conta come uno."),
  markItalian("Sì. Sei andato alla domanda invece che all'aritmetica, ed è quello l'ordine."),
  markItalian("Esatto. Hai stabilito che cos'è una disposizione, e il conteggio è venuto da lì."),
]
// Drawn at random on every wrong answer in the chapter, so none of these may
// assume the question turned on order or on repetition: two of them do not.
// What every counting question here has is a thing being counted and a risk
// of counting it twice or never.
// A SHARED LINE MAY ASK, NEVER DIAGNOSE. This pool is drawn from at random on
// every wrong pick in the module, so no line in it can know which question it
// landed on. Lines that asserted what the reader had just done were therefore
// bluffing on most of the questions they reached, and a line that asserted how
// many options the card held was false wherever a question has fewer. A line
// may ask, or name something worth checking; the sentence that says what
// actually went wrong is the per-question note, written for its own question,
// and it is the only thing allowed to diagnose.
const MCQ_WRONG_LINES = [
  "Not that one. Name the thing you are counting, in full and out loud. Almost every counting mistake ever made was a mistake about what counts as one.",
  "Close, and close is interesting here. Counting fails in exactly two ways: something counted twice, or something counted that was never there.",
  "No. A wrong answer in this chapter is nearly always the right method aimed at the wrong object, which is why naming the object comes first.",
  "Not it. Write down what one single outcome looks like, on paper, and count those. Every formula here is a shortcut for exactly that.",
  "No. Check whether your count makes a distinction the question never asked for, or refuses one it did.",
  "No. Read what is actually being counted. In this subject it is almost never the thing it looks like at first.",
  "Not that. Does the order matter here. Settle that before anything else, because it changes what you are counting.",
  "No. Try it with three objects, where you can draw every arrangement and check by eye. Everybody does this, including the people who write the books.",
  "Close. Are repeats allowed. Those are two completely different worlds, and the question has already told you which one you are standing in.",
  "Not it. Do the choices stack up or stand as alternatives. One of those multiplies and the other adds, and that is most of combinatorics.",
]
// The same, in Italian.
const MCQ_WRONG_LINES_IT = [
  markItalian("Non quella. Di' la cosa che stai contando, per intero e ad alta voce. Quasi ogni errore di conteggio mai fatto è stato un errore su che cosa conta come uno."),
  markItalian("Ci sei quasi, e qui quasi è interessante. Il conteggio fallisce esattamente in due modi: qualcosa contato due volte, o qualcosa contato che non c'è mai stato."),
  markItalian("No. Una risposta sbagliata in questo capitolo è quasi sempre il metodo giusto puntato sull'oggetto sbagliato, ed è per questo che dare un nome all'oggetto viene prima."),
  markItalian("Non è questa. Scrivi su carta come appare un singolo risultato, e conta quelli. Ogni formula qui è una scorciatoia esattamente per questo."),
  markItalian("No. Controlla se il tuo conteggio fa una distinzione che la domanda non ha mai chiesto, o ne rifiuta una che ha chiesto."),
  markItalian("No. Leggi che cosa si sta contando davvero. In questa materia non è quasi mai la cosa che sembra a prima vista."),
  markItalian("Non quella. Qui l'ordine conta? Decidilo prima di tutto, perché cambia che cosa stai contando."),
  markItalian("No. Provala con tre oggetti, dove puoi disegnare ogni disposizione e controllare a occhio. Lo fanno tutti, comprese le persone che scrivono i libri."),
  markItalian("Ci sei quasi. Le ripetizioni sono ammesse? Sono due mondi completamente diversi, e la domanda ti ha già detto in quale stai."),
  markItalian("Non è questa. Le scelte si accumulano o sono alternative? Una delle due moltiplica e l'altra somma, ed è quasi tutto il calcolo combinatorio."),
]

// ── the challenge system ─────────────────────────────────────────────────────
// THE FLAVOUR BANNERS ARE GONE. "Quick one", "Mind the trap", "Call it
// before you look": seven ways of announcing that a question is about to
// happen, above a question that announces itself. Every call site still
// passes `flavour`, and it is still worth having in the source as a note on
// what KIND of question each one is, but nothing is drawn from it. What a
// question needs on screen is the question.

// Per-slide narration that never blocks: Pi has one short line about the
// slide's topic but does not speak on mount. It waits silently for the
// reader's own first move (a tap or drag anywhere, or a scroll) and only then
// speaks once, out of the way, and it never gates the content below it. The
// same component lives in QuadraticModule.jsx and takes {dark, beats}.
function SlideIntro({ dark, beats }) {
  const [open, setOpen] = useState(false)
  // The guide bar is drawn through a portal into document.body, so hiding
  // the slide it belongs to does not hide the bar: only closing it does,
  // and closing it plays a spring that keeps the leaving slide's bar on
  // screen for about half a second over the slide that replaced it, next
  // to an ambient figure that has already come back. Unmounting the guide
  // takes the portal with it in the same commit, so the bar belonging to
  // a slide the reader has left is gone the moment they have left it.
  const [live, setLive] = useState(true)
  const anchorRef = useRef(null)
  const releaseTimer = useRef(null)
  useEffect(() => () => { if (releaseTimer.current) clearTimeout(releaseTimer.current) }, [])

  // Every slide the reader has visited stays mounted, hidden with
  // display:none, so Previous keeps the answers on it. A listener armed on
  // `window` does not care which slide is on screen, so the click on Next is
  // a pointerdown that opens the LEAVING slide's intro while it is hidden,
  // and its Coach speaks with priority, which by design interrupts whatever
  // else is talking. Two guides then advance their beats against each other,
  // each killing the other's line, and the box on screen appears, dies mid
  // sentence and comes back.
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
  // THE CORNER IS CLAIMED ON ARRIVAL, NOT WHEN THE BAR OPENS. The bar
  // waits 260ms after the slide settles before it opens, and the claim
  // used to be gated on that opening, so for those 260 milliseconds the
  // ambient figure in the bottom-right corner was still free and still
  // carrying whatever the previous slide had left in it. That is the
  // flash reported on the binomial slide: a coach on the right for an
  // instant, then nothing, then the bar in the middle. The claim moves
  // to the moment this slide is the one on screen, which is before
  // anything is painted in that corner.
  // BEFORE THE FRAME, NOT AFTER IT. This ran as a plain effect, which
  // React schedules after the browser has painted. Mounting one of these
  // slides is several hundred milliseconds of work, so the first paint of
  // the new slide carried the previous slide's corner figure with it, and
  // the claim only landed on the frame after that. The reader saw the
  // figure arrive with the new slide and then be taken away, which is the
  // reported flash. A layout effect runs after the DOM is in place and
  // before that paint, so on a slide being reached for the first time the
  // corner is already claimed when the slide first appears. Coming back to
  // a slide with Previous flips an ancestor's display without rendering
  // this component at all, so the frame loop below is still the only thing
  // that can notice that, and it stays.
  const claimedRef = useRef(false)
  useLayoutEffect(() => {
    let taken = false
    let openTimer = null
    function take() {
      if (taken || !onScreen()) return
      taken = true
      setLive(true)
      if (!claimedRef.current) { claimedRef.current = true; claimCoachOverlay() }
      openTimer = setTimeout(() => setOpen(true), 260)
    }
    // A FRAME, NOT A FIFTH OF A SECOND. This watched for the slide
    // becoming current on a 200ms interval, which is also how long the
    // ambient figure in the corner went on standing there after the new
    // slide had arrived: long enough to read as something appearing and
    // then being taken away. A slide becoming visible is a style change
    // on an ancestor, so no render of this component is guaranteed and
    // there is nothing to hang a layout effect on; the next animation
    // frame is the earliest moment this can be noticed at all. The loop
    // stops the moment it fires.
    let raf = 0
    const tick = () => { take(); if (!taken) raf = requestAnimationFrame(tick) }
    tick()
    return () => {
      if (raf) cancelAnimationFrame(raf)
      if (openTimer) clearTimeout(openTimer)
      if (claimedRef.current) { claimedRef.current = false; releaseCoachOverlay() }
    }
  }, [])

  // If the reader moves on while this intro is still talking, the slide goes
  // display:none but this component stays mounted, so the guide would hold
  // the voice channel and fight the next slide's intro for it. It closes.
  // Leaving the slide closes the bar AND gives the corner back. Both have
  // to happen: the claim above is held from arrival, so without this it
  // would outlive the slide that made it and the ambient figure would
  // never come back.
  useEffect(() => {
    // Checked every 400ms, which is how long the corner stayed empty after
    // moving to a slide that has no guide of its own: long enough to read
    // as the ambient figure arriving late rather than never having left.
    // One offsetParent read is cheap enough to do more often than that.
    const t = setInterval(() => {
      if (onScreen()) return
      setOpen(false)
      setLive(false)
      if (releaseTimer.current) { clearTimeout(releaseTimer.current); releaseTimer.current = null }
      if (claimedRef.current) { claimedRef.current = false; releaseCoachOverlay() }
    }, 120)
    return () => clearInterval(t)
  }, [])

  return (<>
    <span ref={anchorRef} aria-hidden="true" style={{ display:"block", height:0 }}/>
    {live && <CoachGuide open={open} dark={dark} beats={beats} onDone={() => {
      setOpen(false)
      // THE CORNER COMES BACK AFTER THE BAR HAS GONE, NOT WITH IT.
      // The bar fades out on a spring that takes about four tenths of a
      // second. Handing the channel back in the same instant the bar is
      // told to close puts the ambient figure on screen underneath a bar
      // that is still there, which is the one thing the claim exists to
      // prevent. Measured at 440ms for the bar to leave; the hand-back
      // waits that out. Leaving the slide is the other exit and does not
      // come through here: there the bar is unmounted outright, so the
      // release is immediate.
      if (releaseTimer.current) clearTimeout(releaseTimer.current)
      releaseTimer.current = setTimeout(() => {
        if (claimedRef.current) { claimedRef.current = false; releaseCoachOverlay() }
      }, 460)
    }}/>}
  </>)
}

// ── Sym ─────────────────────────────────────────────────────────────────────
// One lowercase mathematical symbol inside a label the house style sets in
// uppercase. Every eyebrow, pill and card heading in this project is
// uppercased, which is right for words and wrong for a letter that IS a
// number: the chapter teaches that n is the number being counted, and the label then shows it in
// capitals, where it is a different symbol or an English word.
// The style stays; the letter is exempted.
const Sym = ({children}) => <span style={{textTransform:"none"}}>{children}</span>

function LevelBadge({dark,label}){const pal=P(dark);return<div style={{background:dark?"rgba(96,48,192,0.15)":"rgba(96,48,192,0.11)",border:`1.5px solid ${pal.viol}`,borderRadius:12,padding:"0.6rem 1rem",marginBottom:"0.8rem",fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",color:pal.violT,fontWeight:700,textAlign:"center"}}>{label}</div>}
// The dashed "you have not done the thing yet" card. Slides 2 and 10 each
// grew one of these by hand after ending at rest in white space, with the
// one action standing between the reader and the end of the slide several
// screens back up and nothing at the bottom saying so. Three more slides
// had the same shape and no card, so it is a component.
function StillToDo({dark,title,children,col}){
  const pal=P(dark)
  const c=col||pal.viol
  return<div className="kaus-cardx" style={{textAlign:"left",padding:"1rem 1.1rem",borderRadius:12,
    marginBottom:"0.7rem",background:dark?`${c}12`:`${c}0b`,
    border:`2px dashed ${c}88`}}>
    <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:800,
      color:pal.ink,lineHeight:1.4,marginBottom:"0.25rem"}}>{title}</div>
    <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.7}}>{children}</div>
  </div>
}

function Next({dark,onClick,label}){const pal=P(dark);return<motion.button data-kaus-next="" data-hold="" whileHover={{y:-2,boxShadow:`0 8px 24px ${pal.viol}44`}} whileTap={{scale:0.97}} onClick={() => { onClick && onClick(); scrollPageToTop() }} style={{width:"100%",padding:"0.9rem",background:pal.violF,border:"none",borderRadius:12,color:"#fff",fontSize:"1.12rem",fontWeight:700,cursor:"pointer",boxShadow:`0 6px 20px ${pal.viol}44`}}>{label||"Continue →"}</motion.button>}
// Four hues that identify the four option slots in a challenge, so A, B, C
// and D are told apart by colour and not only by a letter. They are
// deliberately NOT the palette's sage or the wrong-answer red: those two
// mean "correct" and "incorrect" everywhere in this app, and an option must
// not look like it is already giving the answer away before it is picked.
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
// One paragraph per explanation gives every explanation in the module the
// same shape however different its content. These four pieces are the
// vocabulary an explanation is built from instead; a call site picks the one
// or two that fit ITS idea. See _EXPLANATION_STANDARD.md.
//
//   ExFacts    a row of 2-4 parallel things being contrasted (ordered vs not)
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
  const col=accent||pal.viol
  // The steps hang off one accent rail, each arriving under the one before
  // it, and the final line, where the answer lands, carries the weight.
  // Numbered boxes make an argument look like an assembly manual, and the
  // digit tells the reader nothing the order of the lines has not said.
  return<div className="ex-steps" style={{display:"flex",flexDirection:"column",gap:"0.15rem",marginTop:"0.2rem","--emph":col}}>
    {steps.map((st,i)=>{
      const last=i===steps.length-1
      return<motion.div key={i} initial={{opacity:0,x:-8}} animate={{opacity:1,x:0}}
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
    })}
  </div>
}

export function ExFormula({dark,formula,caption,accent}){
  const pal=P(dark)
  const col=accent||pal.viol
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

// A SIDE NOTE IS NOT A WARNING. This block carried a yellow hazard sign in
// a column of its own, which cost it about forty pixels of the line width
// on a phone and told the reader, every time, that something dangerous was
// about to be said. Usually nothing was: these notes explain why a wrong
// option is tempting, or where a number came from. The label already says
// which of those it is, so the label is the whole header now, on its own
// line, with the full width underneath it.
export // BEATS WITH THEIR OWN NAMES.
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

function ExNote({dark,children,accent,label=tr("Watch out", "Attenzione")}){
  const pal=P(dark)
  const col=accent||pal.warm
  return<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.22}}
    style={{marginTop:"0.85rem",position:"relative",overflow:"hidden",
      borderRadius:12,padding:"0.75rem 1rem 0.85rem 1.15rem",
      border:`1px solid ${col}33`,
      background:dark?`${col}16`:`${col}0d`}}>
    <span aria-hidden="true" style={{position:"absolute",left:0,top:0,bottom:0,width:5,
      background:col}}/>
    <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
      letterSpacing:"0.12em",textTransform:"uppercase",color:TXT(col, dark),
      marginBottom:"0.35rem"}}>{label}</div>
    <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.6}}>{children}</div>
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
        // So: BackPill's shape exactly, which is the app's one pressable
        // capsule. Tinted fill, hairline border in the same hue, small caps
        // in mono, a glyph that nudges on a slow loop, a soft shadow in the
        // accent. Auto width, a notch larger than the back pill, and the
        // label says what the press gives you rather than describing the
        // reader's state.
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



// Pi reads the question, and that is the only line Pi says here. Everything
// else that used to be spoken or captioned around a question has gone: see
// the note on MCQInner below.

// The scoped rule below turns every <strong> already written into an
// explanation string into a monospace tinted value in ITS OWN inline colour,
// so computed values and punchlines pop out of the prose with no rewriting of
// the explanation content. The value keeps its monospace and takes a coloured
// rule underneath rather than a grey block around it: a block cuts the
// sentence into pieces and says only that the number is a number, while the
// words either side, which are what give it meaning, end up visually demoted.
//
// An optional `takeaway` carries the one generalisable line worth taking to
// the next question. It sits ABOVE the working, at heading size, on its own
// tinted strip, because underneath everything is the one place a reader stops
// reading.
//
// Two blocks in this file render this markup, here and the
// inclusion-exclusion predict panel, and they share the rule from here so
// they cannot drift apart.
const MCQ_EXPLAIN_CSS=`.mcq-explain strong { font-family:'DM Mono',monospace; font-weight:800; color:color-mix(in srgb, currentColor 26%, var(--emph, #2d5a4e)); }
.mcq-explain > :first-child { margin-top: 0 !important; }`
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
          letterSpacing:"0.16em",textTransform:"uppercase",color:"rgba(255,255,255,0.97)"}}>{tr(<>
          the one thing to keep
        </>, <>l'unica cosa da tenere</>)}</div>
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
function ExplainPanel({children,dark}){
  const pal=P(dark)
  return<div className="mcq-explain" style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75}}>
    <style>{MCQ_EXPLAIN_CSS}</style>
    {children}
  </div>
}
// The upshot of a playground, and the marked phrase inside it, are shared:
// see Upshot and Hi in ../slideKit, together with the note on the component
// they replaced.
// ── FormulaChooser ── ──────────────────────────────────────────────────────
// THIS WAS A THREE-BY-THREE TABLE. Four formulas in four cells, with "order
// matters / order irrelevant" across the top and "no repetition / with
// repetition" down the side, under a heading that said two questions pick
// the formula for you. The heading was right and the table contradicted it:
// a table is a thing you look up, and looking up is the exact habit the two
// questions exist to replace. Nobody remembers a grid of four symbols, and
// nobody who remembers it knows which cell they are in.
//
// So the reader answers the two questions. Both answers are a tap, the grid
// lights the cell they just chose, and the formula arrives with a concrete
// count beside it: eight runners, three places, 336. The method is the
// interaction rather than the caption above it, which is the only way a
// decision procedure is ever learned.
// `corner` IS WHAT TIES THIS TO THE MAP ABOVE IT. The grid and this
// chooser ask the same two questions, and the line introducing the
// chooser promises the corner it lands on, so the result has to name
// one. Without it the two are a map and an unrelated wizard sitting
// under each other, which is the duplication a reader would notice
// before they noticed the system.
const CHOOSER_CELLS = {
  "order-once":  { f:"P(n,k) = n! / (n−k)!", col:"viol", corner:"top left",
    ex:"8 runners, 3 medals", val:"P(8,3) = 336",
    why:<>Each place takes one runner out of the pool, so the stages fall: 8 × 7 × 6.</> },
  "order-again": { f:"nᵏ", col:"warm", corner:"top right",
    ex:"a 3 symbol code, 8 symbols", val:"8³ = 512",
    why:<>Nothing leaves the pool, so every one of the k slots still has all n choices.</> },
  "any-once":    { f:"C(n,k) = n! / (k! · (n−k)!)", col:"gold", corner:"bottom left",
    ex:"3 toppings from 8", val:"C(8,3) = 56",
    why:<>Count the ordered ones and divide by k!, because each selection was counted once per ordering.</> },
  "any-again":   { f:"C(n+k−1, n−1)", col:"sage", corner:"bottom right",
    ex:"3 scoops, 8 flavours", val:"C(10,7) = 120",
    why:<>Stars and bars: k scoops and n−1 dividers in one row of n+k−1 places, and you choose which places are dividers.</> },
}
// The same, in Italian.
const CHOOSER_CELLS_IT = {
  "order-once":  { f:"P(n,k) = n! / (n−k)!", col:"viol", corner:markItalian("in alto a sinistra"),
    ex:markItalian("8 corridori, 3 medaglie"), val:"P(8,3) = 336",
    why:<>Ogni posto toglie un corridore dal gruppo, quindi le fasi scendono: 8 × 7 × 6.</> },
  "order-again": { f:"nᵏ", col:"warm", corner:markItalian("in alto a destra"),
    ex:markItalian("un codice di 3 simboli, 8 simboli"), val:"8³ = 512",
    why:<>Niente lascia il gruppo, quindi ognuno dei k posti ha ancora tutte le n scelte.</> },
  "any-once":    { f:"C(n,k) = n! / (k! · (n−k)!)", col:"gold", corner:markItalian("in basso a sinistra"),
    ex:markItalian("3 ingredienti su 8"), val:"C(8,3) = 56",
    why:<>Conta quelle ordinate e dividi per k!, perché ogni scelta è stata contata una volta per ogni ordinamento.</> },
  "any-again":   { f:"C(n+k−1, n−1)", col:"sage", corner:markItalian("in basso a destra"),
    ex:markItalian("3 palline di gelato, 8 gusti"), val:"C(10,7) = 120",
    why:<>Stelle e barre: k palline e n−1 separatori in una fila di n+k−1 posti, e scegli quali posti sono separatori.</> },
}
// A pick in the chooser. The unselected state carries its own hue as a tint
// and a border, not white-on-grey: before anything is chosen the reader
// should be able to see that these four buttons are two pairs, and a pair of
// colourless rectangles says nothing at all.
function ChooserPick({dark,active,label,sub,col,onClick}){
  const pal=P(dark)
  const c=pal[col]||pal.viol
  const f=FILL(c)
  return<motion.button whileHover={{y:-2}} whileTap={{scale:0.97}} onClick={onClick}
    // flex-basis rather than 0, with the row allowed to wrap: at 320 the
    // two buttons shared 219 pixels and "order is irrelevant" lost its
    // last letters inside a 55-pixel box. A basis of 118 keeps them side
    // by side at every width that can hold them, which is 360 up, and
    // stacks them below that instead of shrinking the words.
    style={{flex:"1 1 118px",minWidth:0,textAlign:"left",cursor:"pointer",
      borderRadius:12,padding:"0.65rem 0.8rem",
      border:`2px solid ${active?f:`${c}66`}`,
      background:active?f:(dark?`${c}18`:`${c}0e`),
      boxShadow:active?`0 7px 20px ${c}4d`:"none",
      transition:"background 0.18s, border-color 0.18s, box-shadow 0.18s"}}>
    <div style={{display:"flex",alignItems:"center",gap:"0.4rem"}}>
      <span aria-hidden="true" style={{width:14,height:14,borderRadius:"50%",flexShrink:0,
        border:`2px solid ${active?"rgba(255,255,255,0.9)":`${c}99`}`,
        background:active?"#fff":"transparent"}}/>
      <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
        color:active?"#fff":TXT(c, dark),lineHeight:1.25}}>{label}</span>
    </div>
    <div style={{fontSize:"1.03rem",lineHeight:1.35,marginTop:"0.22rem",
      color:active?"rgba(255,255,255,0.92)":pal.ink2}}>{sub}</div>
  </motion.button>
}
// THE CHOOSER WAS A WHITE BOX IN A COLOURED CHAPTER. A pale surface, a grey
// hairline, two grey captions and four white buttons, sitting under a shelf
// of six violet, warm and gold formula cards: the one thing on the slide the
// reader is supposed to operate looked like the one thing that had not been
// designed. It is the slide's own colour now, with a filled band naming what
// it is, the two questions numbered in discs rather than with "1 ·" in mono,
// and the answers readable as a pair of chips once they are given, so the
// path taken to a formula stays visible beside the formula it produced.
function FormulaChooser({dark}){
  const pal=P(dark)
  const [ord,setOrd]=useState(null)      // "order" | "any"
  const [rep,setRep]=useState(null)      // "once"  | "again"
  const key = ord && rep ? `${ord}-${rep}` : null
  const cell = key ? tr(CHOOSER_CELLS, CHOOSER_CELLS_IT)[key] : null
  const c = cell ? pal[cell.col] : pal.viol
  const Q = ({n,text,children}) => (
    <div>
      <div style={{display:"flex",alignItems:"flex-start",gap:"0.6rem",marginBottom:"0.5rem"}}>
        <span style={{flexShrink:0,width:26,height:26,borderRadius:"50%",
          background:FILL(pal.viol),color:"#fff",display:"flex",alignItems:"center",
          justifyContent:"center",fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
          fontWeight:800}}>{n}</span>
        <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:700,
          color:pal.ink,lineHeight:1.35}}>{text}</span>
      </div>
      <div style={{display:"flex",flexWrap:"wrap",gap:"0.5rem",paddingLeft:"2.1rem"}}>{children}</div>
    </div>
  )
  return<div style={{borderRadius:16,overflow:"hidden",marginTop:"0.35rem",
    border:`2px solid ${pal.viol}`,
    background:dark?`${pal.viol}16`:`${pal.viol}0b`,
    boxShadow:dark?`0 10px 30px ${pal.viol}26`:`0 8px 24px ${pal.viol}1f`}}>
    <div style={{background:FILL(pal.viol),padding:"0.7rem 1.1rem 0.8rem"}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
        letterSpacing:"0.14em",textTransform:"uppercase",
        color:"rgba(255,255,255,0.9)",marginBottom:"0.3rem"}}>{tr(<>
        which formula
      </>, <>quale formula</>)}</div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.28rem,4.4vw,1.44rem)",
        fontWeight:800,color:"#fff",lineHeight:1.3}}>{tr(<>
        Two questions pick it for you.
      </>, <>Due domande la scelgono per te.</>)}</div>
    </div>
    <div className="kaus-cardx" style={{padding:"1rem 1.1rem 1.1rem",display:"flex",flexDirection:"column",gap:"1rem"}}>
      <Q n="1" text={tr("Does swapping two picks change the outcome?", "Scambiare due scelte cambia il risultato?")}>
        <ChooserPick dark={dark} col="viol" active={ord==="order"} onClick={()=>setOrd("order")}
          label={tr("Yes", "Sì")} sub={tr("order matters", "l'ordine conta")}/>
        <ChooserPick dark={dark} col="gold" active={ord==="any"} onClick={()=>setOrd("any")}
          label="No" sub={tr("order is irrelevant", "l'ordine è irrilevante")}/>
      </Q>
      <Q n="2" text={tr("Can the same thing be picked twice?", "La stessa cosa si può scegliere due volte?")}>
        <ChooserPick dark={dark} col="sage" active={rep==="once"} onClick={()=>setRep("once")}
          label="No" sub={tr("each one once", "ognuna una volta")}/>
        <ChooserPick dark={dark} col="warm" active={rep==="again"} onClick={()=>setRep("again")}
          label={tr("Yes", "Sì")} sub={tr("repeats allowed", "ripetizioni ammesse")}/>
      </Q>
      <AnimatePresence mode="wait">
        {cell
          ?<motion.div key={key} initial={{opacity:0,y:10}} animate={{opacity:1,y:0}}
            exit={{opacity:0,y:-6}} transition={{duration:0.25}}>
            {/* The two answers, carried over as chips, so the formula never
                appears without the path that produced it. */}
            <div style={{display:"flex",flexWrap:"wrap",gap:"0.35rem",marginBottom:"0.6rem"}}>
              {[[ord==="order"?tr("order matters", "l'ordine conta"):tr("order irrelevant", "l'ordine è irrilevante"), ord==="order"?pal.viol:pal.gold],
                [rep==="once"?tr("each one once", "ognuna una volta"):tr("repeats allowed", "ripetizioni ammesse"), rep==="once"?pal.sage:pal.warm]]
                .map(([t,hue])=>(
                <span key={t} style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
                  fontWeight:700,color:TXT(hue, dark),padding:"0.22rem 0.6rem",borderRadius:999,
                  background:dark?`${hue}1e`:`${hue}14`,border:`1.5px solid ${hue}66`}}>{t}</span>
              ))}
            </div>
            <div style={{borderRadius:12,overflow:"hidden",border:`2px solid ${c}`,
              boxShadow:`0 8px 26px ${c}33`}}>
              <div style={{background:FILL(c),padding:"0.85rem 1rem",textAlign:"center"}}>
                <div style={{fontFamily:"'DM Mono',monospace",
                  fontSize:"clamp(1.24rem,4.8vw,1.5rem)",fontWeight:800,color:"#fff",
                  lineHeight:1.25}}>{cell.f}</div>
              </div>
              <div style={{padding:"0.8rem 1rem 0.9rem",
                background:dark?"rgba(0,0,0,0.2)":"rgba(255,255,255,0.86)"}}>
                <div style={{display:"flex",alignItems:"baseline",gap:"0.5rem",flexWrap:"wrap",
                  marginBottom:"0.45rem"}}>
                  <span style={{fontSize:"1.12rem",color:pal.ink2}}>{cell.ex}</span>
                  <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",
                    fontWeight:800,color:TXT(c, dark)}}>{cell.val}</span>
                </div>
                <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.55,
                  marginBottom:"0.5rem"}}>{cell.why}</div>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700,
                  color:TXT(c, dark),borderTop:`1px solid ${c}44`,paddingTop:"0.45rem"}}>{tr(<>
                  ↑ the {cell.corner} corner of the grid above
                </>, <>↑ l'angolo {cell.corner} della griglia qui sopra</>)}</div>
              </div>
            </div>
          </motion.div>
          :<motion.div key="empty" initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}}
            style={{borderRadius:12,padding:"0.95rem 1rem",textAlign:"center",
              border:`1.5px dashed ${pal.viol}66`,
              background:dark?`${pal.viol}10`:`${pal.viol}08`,
              fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink2,
              lineHeight:1.5}}>
            {ord||rep ? tr("One more answer and the formula is picked.", "Ancora una risposta e la formula è scelta.")
              : tr("Answer the two questions and the formula picks itself.", "Rispondi alle due domande e la formula si sceglie da sola.")}
          </motion.div>}
      </AnimatePresence>
      <div style={{fontSize:"1.12rem",color:pal.ink2,lineHeight:1.5,textAlign:"center"}}>{tr(<>
        For picking k things out of n there is no fifth formula hiding anywhere.
      </>, <>Per scegliere k cose su n non c'è nessuna quinta formula nascosta da nessuna parte.</>)}</div>
    </div>
  </div>
}
// THERE USED TO BE A SLIDE VERDICT BELOW THIS, a row of dots and a line at
// the foot of every slide reporting how the slide's one question had gone.
// It was honest and it was well drawn and it still said nothing the reader
// did not already know two seconds earlier, when the answer turned green.
// One question per slide gives it nothing to count, so it was a scoreboard
// for a score of one. The tally itself stays: it is what tells a question
// whether its hint was opened, and it costs nothing to keep.
// ── the per-slide tally ────────────────────────────────────────────────────
// What is left of the slide verdict: the counting, with nothing reading it
// back. A question records whether it landed first time and whether its
// hint was opened, and the hint flag is the part still in use.
//
// The slide a question belongs to arrives through context, so a question
// buried three helper components deep still lands in the right tally with
// nothing threading an id down to it by hand.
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




// Every question goes through this wrapper, so the slide it sits on knows how
// it went. The card itself is untouched: this only watches.
function MCQ(props){
  const tally = useSlideTally(props.slide)
  const outer = props.onAnswer
  return <MCQInner {...props} onHintOpen={tally.onHint}
    onAnswer={(ok)=>{ tally.mark(ok); outer && outer(ok) }}/>
}
function MCQInner({given, onHintOpen, q,options,correct,explanation,takeaway,hint,wrongNote,wrongNotes,dark,onAnswer,topic=tr("Check the idea", "Controlla l'idea"),flavour,bridge,accent,coachTip,correctMsgRef:sharedCorrectRef,wrongMsgRef:sharedWrongRef}){
  const pal=P(dark)
  const col=accent||pal.viol
  const[sel,setSel]=useState(null)
  const[shuffled]=useState(()=>{const idx=options.map((_,i)=>i);for(let i=idx.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[idx[i],idx[j]]=[idx[j],idx[i]]};return idx})
  const newCorrect=shuffled.indexOf(correct)
  const ok=sel===newCorrect
  // Pi's reaction, computed once per pick and reused as BOTH the visible
  // header text and the message handed to the embedded Coach, so whatever is
  // said out loud (if speech succeeds) always matches what is already on
  // screen (which never depends on speech succeeding).
  const[reaction,setReaction]=useState("")
  // A slide mounting several questions can hand down ONE shared anti-repeat
  // ref pair, so two adjacent questions never land on the same reaction line.
  // A ref born fresh inside each instance only ever stops ONE question from
  // repeating itself. A single-question slide passes nothing and keeps these
  // private refs.
  const localCorrectRef=useRef(-1)
  const localWrongRef=useRef(-1)
  const correctMsgRef=sharedCorrectRef||localCorrectRef
  const wrongMsgRef=sharedWrongRef||localWrongRef
  // A challenge either has something worth saying about itself (`coachTip`,
  // the rule that applies, the trap, what to look at first; or `bridge`,
  // about the lesson it comes out of) or Pi stays quiet. Nothing gates the
  // read of the question on the hand-over finishing.
  //
  // The challenge is a self-contained arena rather than a flat card on the
  // same background as the lesson above it: its own bordered, tinted panel
  // with a soft glow in the slide's colour, so the reader can SEE where the
  // reading stops and the test starts without reading a word. The question
  // sits in a card of its own at 1.55rem, and the options are a responsive
  // grid rather than a column, each letter with its own hue, dealing
  // themselves in one at a time.
  // A QUESTION IS A QUESTION AND A SET OF ANSWERS. EVERYTHING ELSE WENT.
  //
  // What used to stand between the figure above and the options: a coach
  // bubble captioned "before you answer", a banner with an icon and a
  // flavour headline, a pill repeating the topic, an eyebrow reading "The
  // question", a second coach bubble reading the prompt back, a hint button
  // and a rule saying "Pick one of 3". Six pieces of furniture, three
  // hundred pixels, and by the time the reader had scrolled past them the
  // graph the question is ABOUT was off the top of the screen. A question
  // you cannot see the subject of is not a question, it is a memory test.
  //
  // So the card holds the ask and the answers, and nothing else is allowed
  // above them. Pi is in it, small, to the left of the prompt, and Pi now
  // READS THE QUESTION: that was always the idea behind a coach asking you
  // something, and it costs no space at all because the line Pi says is the
  // line already on the card. The hint moves under the options, quiet, for
  // the reader who wants it. `coachTip` is no longer a second bubble
  // talking over the first; it goes into the hint, where a reader who is
  // stuck will actually meet it.
  return<div style={{position:"relative",overflow:"hidden",borderRadius:20,marginTop:"1.2rem",
    border:`2px solid ${col}4d`,padding:"1.1rem clamp(0.8rem, 3.6vw, 1.25rem) 1.2rem",
    background:dark?`linear-gradient(150deg, ${col}16, rgba(0,0,0,0.18) 62%)`
      :`linear-gradient(150deg, ${col}0f, rgba(255,255,255,0.7) 62%)`,
    boxShadow:dark?`0 10px 34px ${col}22`:`0 10px 30px ${col}1a`}}>
    <div aria-hidden="true" style={{position:"absolute",top:-70,right:-60,width:200,height:200,
      borderRadius:"50%",background:col,opacity:dark?0.14:0.09,filter:"blur(60px)",pointerEvents:"none"}}/>
    {/* PI SAYS THE SET-UP, AND IT LOOKS LIKE PI SAYING IT.
        A question is a situation followed by the thing being asked. Those
        two were rendered as one block with a small grey line on top, so the
        situation read as a caption: the smallest, palest type on the card,
        floating above the question with nothing to say whose words it was,
        while Pi stood beside it as decoration. It is a speech bubble now,
        with the tail pointing at the sprite, and the ask gets the card to
        itself underneath. The voice still carries the whole prompt, set-up
        and ask together, because that is the one line Pi has to say. */}
    {(() => {
      const { setup, ask } = splitAsk(q, col)
      // THE SPEAKING COACH HAS TO BE A VISIBLE ONE. It was parked in a 0x0
      // box with overflow hidden so that the sprite in the bubble could be a
      // second, silent copy; `speakOnVisible` watches for the element coming
      // into view and a box with no area never does, so Pi stopped reading
      // the question out at all. Traced with a fake speech engine: four
      // cancels and not one utterance of the prompt. There is one sprite
      // now and it is the one that talks.
      const piSprite = (size) => (
        <span style={{display:"inline-flex",flexDirection:"column",alignItems:"center",gap:"0.1rem"}}>
          <Coach mood="challenge" message={askText(q)} size={size} showBubble={false}
            autoSpeak speakOnVisible dark={dark}/>
          <SpeakThis text={askText(q)} mood="challenge" dark={dark} size={15}/>
        </span>
      )
      return <div style={{position:"relative",marginBottom:"1rem"}}>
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
        {/* Anything the question hands the reader to work with sits between
            the set-up and the ask, which is where they would look for it:
            after being told the situation and before being asked about it.
            A question whose subject is a picture has to carry that picture
            itself rather than point at one further up the page. */}
        {given&&<div style={{marginBottom:"0.75rem"}}>{given}</div>}
        {/* A prompt with no set-up to put in a bubble still needs the sprite,
            because the sprite is what speaks. It stands beside the ask. */}
        <div style={{display:"flex",gap:"0.6rem",alignItems:"flex-start"}}>
          {!setup&&<span style={{flexShrink:0,marginTop:"0.1rem"}}>{piSprite(38)}</span>}
          <div style={{flex:1,minWidth:0,fontFamily:"'Fraunces',serif",
            fontSize:"clamp(1.42rem,3.2vw,1.8rem)",
            fontWeight:800,color:pal.ink,lineHeight:1.32,letterSpacing:"-0.012em",
            paddingLeft:"0.8rem",borderLeft:`4px solid ${col}`}}>{ask}</div>
        </div>
      </div>
    })()}
    {/* Four short answers stacked one per row is four screens of scrolling
        on a phone for sixteen characters of content, and by the fourth one
        the question is gone off the top. Options that are short go two
        across; prose options keep the full width they need. */}
    <div style={{position:"relative",display:"grid",gap:"0.6rem",
      gridTemplateColumns:`repeat(auto-fit,minmax(min(${
        options.every(o=>typeof o==="string"&&o.length<=16)?"140px":"255px"}, 100%), 1fr))`}}>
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
          onClick={()=>{
            if(ok)return
            setSel(i)
            const right=i===newCorrect
            setReaction(right?randomVariant(tr(CORRECT_LINES, CORRECT_LINES_IT),correctMsgRef):randomVariant(tr(MCQ_WRONG_LINES, MCQ_WRONG_LINES_IT),wrongMsgRef))
            if(right){playSound("correct");onAnswer(true)}else{playSound("wrong");onAnswer(false)}
          }}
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
    {/* The hint lives under the options, where a reader who is stuck goes
        looking for it, instead of above them where it is one more thing to
        read past. `coachTip`, which used to be a second bubble talking over
        the first, rides in with it: a reader who opens the hint wants
        everything there is, and a reader who does not is not interrupted. */}
    {(hint||coachTip)&&<div style={{position:"relative",marginTop:"0.85rem"}}>
      <HintButton dark={dark} accent={col} onOpen={onHintOpen}
        hint={hint} tip={coachTip}/>
    </div>}
    {sel!==null&&<motion.div initial={{opacity:0,y:ok?-4:4}} animate={{opacity:1,y:0}}
      className="kaus-ansx kaus-cardx" style={{position:"relative",marginTop:"1rem",padding:"1.05rem 1.2rem",borderRadius:12,background:ok?"rgba(45,90,78,0.12)":"rgba(163,45,45,0.1)",
        border:`2px solid ${ok?"#2D5A4E":"#A32D2D"}`,
        boxShadow:ok?"0 6px 22px rgba(45,90,78,0.18)":"0 6px 22px rgba(163,45,45,0.15)"}}>
      <div style={{marginBottom:"0.7rem"}}>
        <Coach mood={ok?"correct":"wrong"} message={reaction||(ok?tr("Right", "Giusto"):tr("Not quite", "Non proprio"))} size={36} showBubble={true} autoSpeak dark={dark}/>
      </div>
      {/* The working leads and the point closes. A wrong pick here is not
          final, because the card stays live and invites another go, so
          nothing in here is shown until the question is settled. */}
      {ok
        ?<div style={{display:"flex",flexDirection:"column",gap:"0.9rem"}}>
          <ExplainPanel dark={dark}>{explanation}</ExplainPanel>
          <Takeaway dark={dark} col={col}>{takeaway}</Takeaway>
        </div>
        :<div>
          {/* A WRONG PICK USED TO SUMMON A BOTTOM SHEET. Pi walked in over
              the page, covering the options, carrying one sentence about
              what had gone wrong, and the reader had to dismiss him to get
              back to the question he was talking about. The sentence was
              always the useful part and the sheet was always in the way, so
              the sentence stays here, in the card, directly under Pi's own
              reaction and directly above the options it refers to. */}
          {(wrongNote||wrongNotes)&&<div style={{marginBottom:"0.7rem",position:"relative",
            borderRadius:12,overflow:"hidden",
            background:dark?"rgba(0,0,0,0.22)":"rgba(255,255,255,0.72)",
            border:"1.5px solid rgba(163,45,45,0.35)",
            padding:"0.7rem 0.95rem 0.75rem 1.15rem"}}>
            <span aria-hidden="true" style={{position:"absolute",left:0,top:0,bottom:0,
              width:5,background:"#A32D2D"}}/>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
              letterSpacing:"0.13em",textTransform:"uppercase",
              color:TXT("#A32D2D", dark),marginBottom:"0.3rem"}}>{tr(<>where it went</>, <>dove è andato</>)}</div>
            {/* Per-option diagnosis. `wrongNotes` is indexed in SOURCE order,
                so the screen index has to go back through `shuffled` before it
                can be used; a missing entry falls back to the single note. */}
            <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.6}}>
              {(wrongNotes && sel!==null && wrongNotes[shuffled[sel]]) || wrongNote}
            </div>
          </div>}
          <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.75}}>{tr(<>Card is still open. Go again.</>, <>La scheda è ancora aperta. Riprova.</>)}</div>
        </div>}
    </motion.div>}
  </div>
}
// Every question in this module is an MCQ. There is no numeric-entry
// component here, so nothing in this file reads a typed answer or checks one
// against a backend.

// THE KNOB USED TO TELEPORT. The value a slider reports is snapped to a whole
// step, the knob was drawn from that snapped value, and the animation between
// two snapped positions was switched off for the duration of the drag: so the
// finger moved smoothly across the track and the knob jumped from one step to
// the next behind it, which on a range of eight steps is eight visible jumps
// in forty pixels. It read as a control that was not quite listening.
//
// The knob follows the pointer exactly while the drag lasts, and the number it
// reports is still the snapped one; when the finger lifts, the knob springs the
// last few pixels onto its step. The steps themselves are drawn on the track as
// ticks, so the discreteness is something the reader can see rather than
// something they have to feel through the knob.
//
// `onChange` also fires only when the snapped value actually changes. A pointer
// move used to re-render the whole playground forty times a second to hand it
// back the number it already had.
// ── RangeSlider ──────────────────────────────────────────────────────────
//
// Built on the drag bar from Quadratics, because that one is better and
// there is no reason for two controls in one app to disagree about how a
// slider works. What came across:
//
//   THE VALUE RIDES IN THE KNOB. A number printed somewhere above the
//   track makes the reader look away from the thing they are moving to
//   find out what it now says. In the knob it is under the thumb.
//
//   THE WHOLE TRACK CARRIES THE COLOUR, as a tint in the value's own hue
//   with a matching border, rather than a grey channel with a coloured
//   dot in it. The bar reads as belonging to the quantity it sets.
//
//   IT TICKS, once per whole unit of change, never per pixel of movement.
//   The ear then confirms what the eye sees: this control moves in steps,
//   and here is one of them going past.
//
//   THE AFFORDANCE IS ON THE CONTROL. Until the bar has been dragged
//   once, a chevron drifts on the track and a ring breathes around the
//   knob. Both stop on first touch.
//
// The knob position comes from the snapped value and from nothing else,
// so there is no position on this track that is not a whole number.
function RangeSlider({value,min,max,step=1,onChange,color,dark,ariaLabel,valueText}){
  const trackRef=useRef(null)
  const[dragging,setDragging]=useState(false)
  const lastTick=useRef(value)
  const KNOB=46, H=52
  function valAt(clientX){
    if(!trackRef.current)return value
    const rect=trackRef.current.getBoundingClientRect()
    const t=Math.min(1,Math.max(0,(clientX-rect.left-KNOB/2)/Math.max(1,rect.width-KNOB)))
    const snapped=Math.round((min+t*(max-min))/step)*step
    return Math.min(max,Math.max(min,snapped))
  }
  function fire(v){
    if(v!==lastTick.current){ lastTick.current=v; try{playSound("tick")}catch{} }
    if(v!==value)onChange(v)
  }
  const pct=max>min?Math.max(0,Math.min(100,(value-min)/(max-min)*100)):0
  // The knob never hangs off either end: its centre runs from half a knob
  // in to half a knob short of the far edge.
  const at=p=>`calc(${p}% + ${((50-p)*KNOB/100).toFixed(2)}px)`
  const steps=Math.round((max-min)/step)
  const ticks=steps>0&&steps<=20?Array.from({length:steps+1},(_,i)=>i*100/steps):[]
  // sliderKeys SUPPLIES AN onKeyDown, so a second one written after the
  // spread silently replaces it and the control stops answering the
  // keyboard altogether. The two are composed instead: the library's
  // handler runs, and the affordance is dismissed alongside it.
  const keys=sliderKeys({value, min, max, step: step, onChange: fire, disabled: undefined})
  const onKeyDown=e=>{ keys.onKeyDown?.(e) }
  return <div style={{width:"100%"}}>
    <div ref={trackRef}
      {...keys}
      onKeyDown={onKeyDown}
      {...sliderAria({value, min, max, label: ariaLabel, valueText, disabled: undefined})}
      onPointerDown={e=>{
        e.currentTarget.setPointerCapture(e.pointerId)
        setDragging(true); fire(valAt(e.clientX))
      }}
      onPointerMove={e=>{if(dragging)fire(valAt(e.clientX))}}
      onPointerUp={()=>setDragging(false)}
      onPointerCancel={()=>setDragging(false)}
      style={{position:"relative",width:"100%",height:H,borderRadius:H/2,
        touchAction:"none",cursor:dragging?"grabbing":"grab",
        background:dark?`linear-gradient(90deg, ${color}38, ${color}1c)`
                       :`linear-gradient(90deg, ${color}2c, ${color}14)`,
        border:`2px solid ${color}80`,
        boxShadow:"inset 0 3px 10px rgba(0,0,0,0.18)"}}>
      {ticks.map((t,i)=>(
        <span key={i} aria-hidden="true" style={{position:"absolute",top:"50%",left:at(t),
          width:2,height:9,marginTop:-4.5,borderRadius:1,transform:"translateX(-50%)",
          background:dark?"rgba(255,255,255,0.26)":"rgba(0,0,0,0.16)",pointerEvents:"none"}}/>
      ))}
      {/* THERE IS NO BREATHING RING HERE ANY MORE. The control used to
          draw a pulsing circle around the knob and a drifting chevron on
          the track until it had been touched. Two things were wrong with
          it. The ring was a fixed-width box centred on the knob's own
          percentage offset, so at the ends of the track it sat visibly
          off the knob rather than around it. And a bar this size, in the
          quantity's own colour, with the number printed inside the
          thumb, does not need to be advertised: it already looks like
          something you push. */}
      <motion.div animate={{left:at(pct)}}
        transition={{duration:0.12,ease:[0.22,0.61,0.36,1]}}
        style={{position:"absolute",top:(H-KNOB)/2,width:KNOB,height:KNOB,
          borderRadius:KNOB/2,boxSizing:"border-box",
          transform:"translateX(-50%)",
          background:FILL(color),border:`2px solid ${dark?"#1a1510":"#ffffff"}`,
          boxShadow:`0 4px 14px ${color}88`,
          display:"flex",alignItems:"center",justifyContent:"center",
          pointerEvents:"none"}}>
        <span style={{color:"#fff",fontFamily:"'DM Mono',monospace",fontWeight:800,
          fontSize:value>=1000?"0.92rem":value>=100?"1.05rem":"1.2rem"}}>{value}</span>
      </motion.div>
    </div>
  </div>
}

// ── S0: Module intro ──────────────────────────────────────────────────────────
// The concept hook, with no UI-mechanic instructions: the slide introduces
// the idea before the reader has met any of the interactive controls. It is
// built around a single puzzle board that keeps reshuffling itself, the same
// four tiles cycling through the module's three real-world settings, with
// the core idea and the coming attractions anchored onto that board instead
// of living in separate card rows. No numbers are computed here; that
// discovery belongs to the slides ahead.
function COMB_S0({next,dark}){
  const pal=P(dark)
  // THE THREE SUBJECT CHIPS ARE GONE. 🔐 Password security, 🃏 Card games,
  // 🎵 A playlist order sat above the board as three buttons, and pressing
  // one swapped the glyphs on the four tiles: A 7 q $ became ♠ ♥ ♦ ♣ became
  // 1 2 3 4. Nothing else changed — not the count, not the claim, not a
  // single word on the page — which makes it the exact thing Simone ruled
  // out: a control that looks like it does something and does not. And the
  // three settings were never explained anyway, only named. They are now one
  // sentence in the paragraph below, where naming them costs two lines and
  // teaches more than three buttons did.
  const TILES=["♠","♥","♦","♣"]
  const [order,setOrder]=useState([0,1,2,3])
  // THE WAY OUT OF THE SLIDE IS BEHIND THE QUESTION, like every other slide
  // in the module. This one shipped with the exit button and the closing
  // line standing open under an unanswered question, so a reader could walk
  // past the first thing the chapter asks them to do.
  const [ans,setAns]=useState(false)
  useEffect(()=>{
    // The permutation is drawn here and handed to the updater already
    // finished. Calling Math.random() INSIDE a state updater is unsafe:
    // React is free to call an updater more than once for a single dispatch,
    // so the tile order that reaches the screen need not be the one that tick
    // produced. It starts from the identity each tick rather than
    // re-shuffling whatever is on screen.
    const shuffleTimer=setInterval(()=>{
      const arr=[0,1,2,3]
      for(let i=arr.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[arr[i],arr[j]]=[arr[j],arr[i]]}
      setOrder(arr)
    },1500)
    return ()=>{clearInterval(shuffleTimer)}
  },[])
  return<>
    <SlideIntro dark={dark} beats={[
      {mood:"exploring",eyebrow:"Coach Pi",
       text:tr("Watch the tiles down there. Every reshuffle is a different thing, and the subject starts there.", "Guarda le tessere laggiù. Ogni rimescolamento è una cosa diversa, e la materia comincia da lì.")},
    ]}/>

    {/* THIS SLIDE USED TO BE CUT IN TWO. A route is the right tool for a
        slide whose parts are a sequence, where meeting the third before the
        first would be meeting it unprepared. This one is not that: the
        board, the product, the one-formula claim and the line about not
        listing are four facings of the same statement, and a reader who has
        met the third and wants the first back should be able to scroll up
        and find it rather than walk backwards through a carousel. One
        column, read top to bottom. */}
    <motion.div initial={{opacity:0,y:-6}} animate={{opacity:1,y:0}}>
      <div className="kaus-eyebrow" style={{display:"flex",alignItems:"center",justifyContent:"center",gap:"0.55rem",marginBottom:"1.3rem"}}>
        <div style={{width:"20px",height:"3px",borderRadius:"2px",background:pal.viol,flexShrink:0}}/>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,letterSpacing:"0.2em",
          textTransform:"uppercase",color:pal.violT}}>{tr(<>
          Combinatorics
        </>, <>Calcolo combinatorio</>)}</div>
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.82rem",fontWeight:800,letterSpacing:"-0.015em",
        color:pal.ink,lineHeight:1.25,marginBottom:"1.2rem",textAlign:"center"}}>{tr(<>
        You make hundreds of choices a day and count none of them.<br/>
        <span style={{color:pal.violT}}>Here is how to count the ways it could have gone instead.</span></>, <>Fai centinaia di scelte al giorno e non ne conti nessuna.<br/><span style={{color:pal.violT}}>Ecco come contare i modi in cui sarebbe potuta andare invece.</span></>)}
      </div>
    </motion.div>

    {/* The puzzle board, the hero visual. Same four tiles, endlessly
        reshuffling, cycling through the module's three real-world
        settings instead of sitting in three separate example cards. */}
    <motion.div initial={{opacity:0,scale:0.94}} animate={{opacity:1,scale:1}} transition={{delay:0.1}}
      className="kaus-cardx" style={{borderRadius:20,padding:"1.3rem 1.2rem",marginBottom:"1.1rem",textAlign:"center",
        background:dark?`linear-gradient(135deg, ${pal.viol}20 0%, #1a1510 70%)`:`linear-gradient(135deg, ${pal.viol}14 0%, #fffdf8 70%)`,
        border:`2px solid ${pal.viol}55`}}>

      <div style={{display:"flex",justifyContent:"center",gap:"0.6rem",marginBottom:"1rem",flexWrap:"wrap"}}>
        {order.map(origIdx=>(
          <motion.div key={origIdx} layout
            transition={{type:"spring",stiffness:350,damping:26}}
            initial={{opacity:0,scale:0.6}} animate={{opacity:1,scale:1}}
            // The tiles hold letters and digits, and nothing set their colour,
            // so they inherited black and vanished on the dark card.
            style={{width:"3.6rem",height:"3.6rem",borderRadius:12,display:"flex",
              alignItems:"center",justifyContent:"center",fontSize:"1.5rem",fontWeight:700,
              background:pal.card,color:pal.ink,border:`2px solid ${pal.viol}`,
              boxShadow:dark?"0 4px 14px rgba(0,0,0,0.4)":"0 4px 12px rgba(0,0,0,0.12)"}}>
            {TILES[origIdx]}
          </motion.div>
        ))}
      </div>

      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontStyle:"italic",
        color:pal.ink,lineHeight:1.6}}>{tr(<>
        Same four tiles. Swap any two, and it’s already a different arrangement.
      </>, <>Le stesse quattro tessere. Scambiane due qualsiasi, ed è già una disposizione diversa.</>)}</div>
    </motion.div>

    {/* EVERYTHING THAT STOOD HERE WAS THE CHAPTER, DELIVERED BEFORE THE
        CHAPTER. In order: the product n₁ × n₂ × … × n_k at hero size with
        "a choice made in k stages, with n_i options at stage i" under it;
        then a card titled "All of it, in one sentence" carrying three
        worked cases — order counts, order ignored, identical items, each
        with its own six-item instance and divisor; then MISSISSIPPI, with
        39,916,800 ÷ 1,152 = 34,650 set in display type. All of that on the
        FIRST screen, before a single question, to a reader who has not yet
        counted anything at all.
        Simone: "ti soffermi più sulla quantità che qualità… non spiegare
        come un libro di testo, ma parlare nel linguaggio più comodo, chiaro
        e facile possibile." Permutations, combinations and repeated letters
        each get their own slide further on, with a playground each. What
        slide zero owes the reader is not the summary of those slides, it is
        the reason anyone bothers: the list gets impossibly long almost
        immediately, and there is a way to get the number without it. That
        is what the paragraphs below say, with one count the reader can feel
        in their own hands. */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}
      style={{marginBottom:"1.3rem"}}>
      {/* FOUR PARAGRAPHS RAN HERE and Simone's objection applies: a screen
          of prose to open a chapter is the dullest thing the project can
          do. The part that actually lands: how violently the count runs
          away — is a table of three numbers, not a sentence, so it is a
          table of three numbers now. The tile counts deliberately avoid 4:
          the question at the foot of this slide asks for the number of
          orders of four tiles, and printing 24 up here would answer it. */}
      <p style={{fontSize:"1.3rem",lineHeight:1.68,color:pal.ink,margin:"0 0 0.9rem"}}>{tr(<>
        The whole subject is one honest question:{" "}
        <strong style={{color:pal.violT}}>how many different ways could this have come
        out?</strong> With four tiles you could answer it with a pen, by writing out every
        order and crossing off the repeats. Watch what happens to that plan.
      </>, <>Tutta la materia è una sola domanda, molto semplice: <strong style={{color:pal.violT}}>in quanti modi diversi sarebbe potuta andare?</strong> Con quattro tessere potresti rispondere con una penna, scrivendo ogni ordine e cancellando le ripetizioni. Guarda che cosa succede a quel piano.</>)}</p>
      <div style={{display:"flex",flexDirection:"column",gap:"0.55rem",margin:"0 0 0.9rem"}}>
        {[
          {n:tr("5 tiles", "5 tessere"),  orders:"120",           col:pal.sage, time:tr("a couple of minutes with a pen", "un paio di minuti con una penna")},
          {n:tr("10 tiles", "10 tessere"), orders:tr("3,628,800", "3.628.800"),     col:pal.sand, time:tr("six weeks, one a second, never sleeping", "sei settimane, una al secondo, senza mai dormire")},
          {n:tr("13 tiles", "13 tessere"), orders:tr("6,227,020,800", "6.227.020.800"), col:"#A32D2D", time:tr("about two hundred years", "circa duecento anni")},
        ].map(({n,orders,col,time},i)=>(
          <motion.div key={i} initial={{opacity:0,x:-8}} animate={{opacity:1,x:0}}
            transition={{delay:0.25+i*0.13}}
            style={{display:"grid",gridTemplateColumns:"auto 1fr",columnGap:"0.8rem",
              rowGap:"0.1rem",alignItems:"baseline",
              borderLeft:`4px solid ${col}`,paddingLeft:"0.85rem"}}>
            {tr(<><span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
              color:pal.ink2,whiteSpace:"nowrap"}}>{n}</span>
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.4rem",fontWeight:800,
              color:TXT(col, dark),overflowWrap:"anywhere"}}>{orders}</span>
            <span/>
            <span style={{fontSize:"1.12rem",color:pal.ink,lineHeight:1.5}}>
              to write them all out: {time}
            </span></>, <><span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
              color:pal.ink2,whiteSpace:"nowrap"}}>{n}</span><span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.4rem",fontWeight:800,
              color:TXT(col, dark),overflowWrap:"anywhere"}}>{orders}</span><span/><span style={{fontSize:"1.12rem",color:pal.ink,lineHeight:1.5}}>per scriverle tutte: {time}</span></>)}
          </motion.div>
        ))}
      </div>
      <p className="kaus-prose" style={{fontSize:"1.3rem",lineHeight:1.68,color:pal.ink,
        margin:"0 0 0.7rem"}}>{tr(<>
        The list stopped being an option somewhere around the sixth tile, and nobody warned you.
      </>, <>La lista ha smesso di essere un'opzione verso la sesta tessera, e nessuno ti ha avvisato.</>)}</p>
      <ExBeats dark={dark} accent={pal.viol} beats={[
        {k:tr("So listing is not a method", "Quindi elencare non è un metodo"), read:<>{tr(<>It is what you do while the numbers are still
          tiny.</>, <>È quello che fai finché i numeri sono ancora minuscoli.</>)}</>},
        {k:tr("What this chapter does instead", "Che cosa fa invece questo capitolo"), read:<>{tr(<>It gets the exact total <em>without</em> ever
          writing the list, and it rests on one habit you already have: break the choice into
          steps, see how many options each step leaves, and multiply.</>, <>Trova il totale esatto <em>senza</em> mai scrivere la lista, e si regge su un'abitudine che hai già: spezza la scelta in passi, guarda quante opzioni lascia ogni passo, e moltiplica.</>)}</>},
      ]}/>
      <div style={{height:"0.9rem"}}/>
      <p style={{fontSize:"1.2rem",lineHeight:1.65,color:pal.ink2,margin:0}}>{tr(<>
        And the tiles are not a toy: four characters of a password, four cards in a hand, four
        songs you are putting in order. <b style={{color:pal.sandT,fontWeight:800}}>The counting never cares what the things are, only how many choices there were.</b></>, <>E le tessere non sono un giocattolo: quattro caratteri di una password, quattro carte in una mano, quattro canzoni che stai mettendo in ordine. <b style={{color:pal.sandT,fontWeight:800}}>Il conteggio non si preoccupa mai di che cosa sono le cose, solo di quante scelte c'erano.</b></>)}
      </p>
    </motion.div>

    <div>
    {/* The board above has been cycling through orders since the slide
        opened, so the first thing the module asks is about something the
        reader has already been watching. Everything the answer needs is on
        screen: four tiles, all different, all four always used. */}
    {/* The question used to point at the board further up the page, which
        on a slide that scrolls is a question about something the reader
        cannot see while answering it. It carries its own four tiles now. */}
    <MCQ dark={dark} topic={tr("Before any of it has a name", "Prima che niente di tutto questo abbia un nome")} accent={pal.viol} flavour="predict"
      given={<div style={{display:"flex",gap:"0.45rem",flexWrap:"wrap"}}>
        {["♠","♥","♦","♣"].map(t=>(
          <span key={t} style={{width:"2.7rem",height:"2.7rem",borderRadius:12,
            display:"inline-flex",alignItems:"center",justifyContent:"center",
            fontSize:"1.4rem",fontWeight:700,background:pal.card,color:pal.ink,
            border:`2px solid ${pal.viol}`}}>{t}</span>
        ))}
      </div>}
      coachTip={tr("Stop trying to picture the orders. Every position is one choice, and the choices multiply.", "Smetti di cercare di immaginare gli ordini. Ogni posizione è una scelta, e le scelte si moltiplicano.")}
      q={<>{tr(<>Four different tiles are laid in a row, and all four are always used.
        {" "}
        How many different orders can that row be in?</>, <>Quattro tessere diverse vengono messe in fila, e si usano sempre tutte e quattro. In quanti ordini diversi può stare quella fila?</>)}</>}
      options={["24","16","12","4"]}
      wrongNotes={[
        null,
        tr("16 is 4 × 4. The row has four places to fill, not two, and the pool loses a tile at every one of them: 4 × 3 × 2 × 1.", "16 è 4 × 4. La fila ha quattro posti da riempire, non due, e il gruppo perde una tessera a ognuno: 4 × 3 × 2 × 1."),
        tr("12 is 4 × 3, which fills the first two places and stops. Two places are still empty and the two remaining tiles still have to go somewhere.", "12 è 4 × 3, che riempie i primi due posti e si ferma. Due posti sono ancora vuoti e le due tessere rimaste devono pur andare da qualche parte."),
        tr("4 is how many ways there are to fill the FIRST place. The question is about the whole row, so that number is where the count starts rather than where it ends.", "4 è in quanti modi si può riempire il PRIMO posto. La domanda riguarda tutta la fila, quindi quel numero è il punto in cui il conteggio comincia, non quello in cui finisce."),
      ]}
      correct={0}
      explanation={<>
        <ExFormula dark={dark} accent={pal.viol} formula="4 × 3 × 2 × 1 = 24"
          caption={<>{tr(<>One factor per position, and each position has one fewer tile left to choose from.</>, <>Un fattore per posizione, e ogni posizione ha una tessera in meno tra cui scegliere.</>)}</>}/>
        <ExNote dark={dark} accent={pal.viol} label={tr("Where the four factors came from", "Da dove vengono i quattro fattori")}>
          <ExBeats dark={dark} accent={pal.viol} beats={[
            {k:tr("Count what is still free", "Conta quello che è ancora libero"), read:<>{tr(<>The leftmost position is open to all{" "}
              <strong>4</strong> tiles. Whichever one goes there is now spent, so the next
              position has <strong>3</strong>, then <strong>2</strong>, and the last position has
              no choice left at all. Nothing was memorised to get that.</>, <>La posizione più a sinistra è aperta a tutte e <strong>4</strong> le tessere. Quella che ci va è ormai spesa, quindi la posizione successiva ne ha <strong>3</strong>, poi <strong>2</strong>, e l'ultima posizione non ha più nessuna scelta. Per arrivarci non si è memorizzato niente.</>)}</>},
            {k:tr("And what the other answers count", "E che cosa contano le altre risposte"), read:<>{tr(<><strong>16</strong> is 4², which would
              let a tile be used twice. <strong>12</strong> is 4 × 3, which stops after two
              positions. <strong>4</strong> counts the tiles rather than the orders.</>, <><strong>16</strong> è 4², che permetterebbe di usare una tessera due volte. <strong>12</strong> è 4 × 3, che si ferma dopo due posizioni. <strong>4</strong> conta le tessere, non gli ordini.</>)}</>},
          ]}/>
        </ExNote>
      </>}
      takeaway={<>{tr(<>Four choices, then three, then two, then one. You never pictured the twenty-four orders: you counted what was still free at each step, and that is the move everything after this is built on.</>, <>Quattro scelte, poi tre, poi due, poi una. Non hai mai immaginato i ventiquattro ordini: hai contato quello che era ancora libero a ogni passo, ed è la mossa su cui è costruito tutto quello che viene dopo.</>)}</>}
      hint={tr("Fill the four positions left to right, and at each one count how many tiles are still unused. The count drops by one every time you put a tile down.", "Riempi le quattro posizioni da sinistra a destra, e a ognuna conta quante tessere non sono ancora usate. Il conto scende di uno ogni volta che metti giù una tessera.")}
      wrongNote={tr("Count position by position rather than trying to see the whole board at once: four tiles can go first, and whichever does is then gone for the second position.", "Conta posizione per posizione invece di cercare di vedere tutto il tavolo in una volta: quattro tessere possono andare per prime, e quella che ci va poi non c'è più per la seconda posizione.")}
      onAnswer={v=>{if(v)setAns(true)}}
      />

    {/* THERE USED TO BE THREE PROMISE TAGS HERE, an emoji and a line each,
        wrapped into a centred row with arrows between them, telling the
        reader what they would be able to do by the end of the chapter.
        Wrapped on a phone the arrows fell between rows and pointed at
        nothing, and a list of things that have not happened yet is exactly
        the kind of content every other slide in this module spent its
        rewrite removing. */}
    {ans&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      {/* The closing slogan is gone with the rest. A page that has just
          made the reader count four positions does not need to tell them
          that it makes readers count things. */}
      <Next dark={dark} onClick={next} label={tr("Stages multiply →", "Le fasi si moltiplicano →")}/>
    </motion.div>}
    </div>
  </>
}

function COMB_S1({next,dark}){
  const treeRef = useRef(null), treeK = useFigK(treeRef)
  const pal=P(dark)
  const SHIRTS=["#c04030","#3060c0","#308050","#c08030"]
  const PANTS=["#2a2a3a","#5a4030","#3a5a3a"]
  const SHOES=["#1a1a1a","#8a6040","#c0c0b0"]
  const[shirt,setShirt]=useState(null)
  const[pant,setPant]=useState(null)
  const[shoe,setShoe]=useState(null)
  const[ans,setAns]=useState(null)
  const ok=ans
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",8000)},[])

  const chosen=shirt!==null&&pant!==null&&shoe!==null
  const partialCount=(shirt!==null?1:SHIRTS.length)*(pant!==null?1:PANTS.length)*(shoe!==null?1:SHOES.length)

  function reset(){setShirt(null);setPant(null);setShoe(null)}

  return<>
    {/* THE COACH USED TO OPEN EVERY SLIDE, and on this one he opened it by
        saying what the slide was about to show. Seven of the eleven did
        that: a line arriving before the reader has touched anything,
        carrying the finding the playground exists to produce. Four are
        left, and each of them does something the slide cannot do for
        itself: name what the chapter is, frame a decision without taking
        it, or hand over the one rule you need in order to operate the
        thing in front of you. */}
    {/* FOUR BEATS FOR ONE PRINCIPLE. The builder, the tree under it, the
        word that decides the operator and the password that shows what the
        product does when it runs are four readings of a single statement, and
        a reader on the fourth who wants the first back should scroll, not walk
        backwards through a carousel. One column. */}
    <>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>

      <div style={{display:"flex",alignItems:"center",gap:"0.55rem",marginBottom:"1.1rem"}}>
        <div style={{width:"20px",height:"3px",borderRadius:"2px",background:pal.viol,flexShrink:0}}/>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,
          color:pal.violT,textTransform:"uppercase",letterSpacing:"0.12em"}}>{tr(<>
          The Multiplication Principle
        </>, <>Il principio di moltiplicazione</>)}</div>
      </div>

      {/* The three counts ARE the slide, so they carry hero size, and
          each wears the colour it keeps in the live product strip below.
          The structural point is one line and the stage direction a two
          word pill, rather than a five line bridge paragraph narrating
          the exercise. */}
      <div className={tr("kaus-nowrap-wide", "")} style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.6rem,7.8vw,2.3rem)",fontWeight:800,letterSpacing:"-0.02em",
        color:pal.ink,lineHeight:1.2,marginBottom:"0.55rem",textAlign:"center"}}>
        {tr(<><span style={{color:pal.warmT}}>4</span> shirts{" · "}
        <span style={{color:pal.sageT}}>3</span> pants{" · "}
        <span style={{color:pal.sandT}}>3</span> shoes
      </>, <><span style={{whiteSpace:"nowrap"}}><span style={{color:pal.warmT}}>4</span> magliette ·</span> <span style={{whiteSpace:"nowrap"}}><span style={{color:pal.sageT}}>3</span> pantaloni ·</span> <span style={{whiteSpace:"nowrap"}}><span style={{color:pal.sandT}}>3</span> paia di scarpe</span></>)}</div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:700,
        color:pal.violT,lineHeight:1.4,marginBottom:"0.7rem",textAlign:"center"}}>{tr(<>
        So how many outfits is that? Not shirts. Outfits.
      </>, <>Quindi quanti abbinamenti fanno? Non magliette. Abbinamenti.</>)}</div>
      {/* THE THREAD: one quiet line saying where the reader has just come from.
          Every chapter wears the same shape for it, so it reads as a hand-off
          rather than as the first sentence of the lesson. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.24rem,4vw,1.34rem)",
        fontWeight:500,color:pal.ink,lineHeight:1.6,
        marginTop:"0.75rem",marginBottom:"1rem",
        padding:"0.85rem 1rem",borderRadius:14,
        borderLeft:`5px solid ${pal.sand}`,
        background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>{tr(<>
        On the last slide you filled four positions out of a pool that shrank by one each time.{" "}
        <b style={{color:pal.sandT,fontWeight:800}}>Nothing shrinks here: picking a shirt does not use up a pair of shoes.</b></>, <>Nell'ultima slide hai riempito quattro posizioni da un gruppo che si riduceva di uno ogni volta. <b style={{color:pal.sandT,fontWeight:800}}>Qui non si riduce niente: scegliere una maglietta non consuma un paio di scarpe.</b></>)}
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
        lineHeight:1.75,marginBottom:"0.9rem"}}>{tr(<>
        Every shirt pairs with every pair of pants, and every one of those with every pair of shoes.
      </>, <>Ogni maglietta va con ogni paio di pantaloni, e ognuno di quelli con ogni paio di scarpe.</>)}</div>

      <div style={{textAlign:"center",marginBottom:"1rem"}}>
        <span style={{display:"inline-flex",alignItems:"center",gap:"0.5rem",
          fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
          letterSpacing:"0.08em",textTransform:"uppercase",color:pal.violT,
          background:dark?`${pal.viol}22`:`${pal.viol}12`,border:`1.5px solid ${pal.viol}`,
          borderRadius:20,padding:"0.42rem 1rem"}}>
          <motion.span animate={{y:[0,4,0]}} transition={{duration:1.5,repeat:Infinity,ease:"easeInOut"}}
            style={{display:"inline-block"}}>↓</motion.span>{tr(<>
          Tap a shirt
        </>, <>Tocca una maglietta</>)}</span>
      </div>

      {/* THERE USED TO BE THREE CARDS HERE READING "CHANGE", "WATCH" AND
          "IT PROVES", and they stood between the reader and a thing they had
          not yet touched. See the note on Upshot: the idea they carried is
          below the builder now. */}

    </motion.div>

    {/* The outfit builder, and the tree under it, are the explanation.
        They are no longer held behind an answer: nothing is asked on this
        slide until both of them have been seen. */}
    <div style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",
      border:`2px solid ${pal.viol}55`,
      boxShadow:dark?`0 8px 32px ${pal.viol}22`:`0 6px 24px ${pal.viol}12`}}>

      {/* Header */}
      <div style={{background:dark?"linear-gradient(135deg,#1a0e30,#2a1848)":"linear-gradient(135deg,#3a1890,#6030c0)",
        padding:"0.7rem 1.2rem",display:"flex",flexWrap:"wrap",gap:"0.15rem 0.85rem",justifyContent:"space-between",alignItems:"center"}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",color:"rgba(255,255,255,0.6)"}}>{tr(<>
          outfit builder
        </>, <>costruttore di abbinamenti</>)}</div>
        <motion.div key={partialCount} initial={{scale:1.3,opacity:0}} animate={{scale:1,opacity:1}}
          style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",color:"#fff",fontWeight:700,
            textShadow:chosen?"0 0 16px rgba(255,255,200,0.6)":"none"}}>
          {chosen?tr("1 outfit selected", "1 abbinamento selezionato"):`${partialCount} possible`}
        </motion.div>
      </div>

      {/* Clothes picker */}
      <div style={{padding:"0.9rem 1rem",background:dark?"#0e0818":"#f8f4ff"}}>
        {[
          {label:tr("Shirt", "Maglietta"),items:SHIRTS,sel:shirt,setSel:setShirt,choices:SHIRTS.length,tint:pal.warm},
          {label:tr("Pants", "Pantaloni"),items:PANTS,sel:pant,setSel:setPant,choices:PANTS.length,tint:pal.sage},
          {label:tr("Shoes", "Scarpe"),items:SHOES,sel:shoe,setSel:setShoe,choices:SHOES.length,tint:pal.sand},
        ].map(({label,items,sel,setSel,choices,tint},gi)=>(
          <div key={label} style={{marginBottom:gi<2?"0.85rem":0}}>
            {/* Each row is tinted with the exact colour its count wears
                in the live product strip below, so a number can be traced
                back to its row without reading either label. */}
            <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:"0.4rem"}}>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",
                color:TXT(tint, dark),fontWeight:700}}>{label}</span>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
                color:TXT(sel!==null?tint:pal.ink2, dark),fontWeight:sel!==null?700:400}}>
                {sel!==null?tr(`1 of ${choices} chosen`, `1 su ${choices} scelto`):`${choices} choices`}
              </span>
            </div>
            <div style={{display:"flex",gap:"0.5rem"}}>
              {items.map((col,i)=>(
                <div key={i} style={{position:"relative",flexShrink:0}}>
                  {/* The affordance is a pulsing ring on the very first
                      row, not a sentence telling the reader to tap
                      something. */}
                  {/* THE BREATHING HALOES ARE GONE, here and on the drag
                      bars. Four coloured squares under a pill reading
                      "tap a shirt" do not need a ring pulsing around
                      each of them as well, and the rings were staggered
                      by index so the row flickered in sequence. The pill
                      says what to do; the swatches look like swatches. */}
                  {/* A SWATCH IS A COLOUR AND NOTHING ELSE, so it had no name
                      at all: a screen reader read ten of these as "button".
                      There is nothing to put inside them without spoiling
                      the row, so the name is said instead, with the slot it
                      belongs to and which of the row it is, and the chosen
                      one reports itself as pressed. */}
                  <motion.button whileHover={{scale:1.08,y:-2}} whileTap={{scale:0.95}}
                    onClick={()=>setSel(sel===i?null:i)}
                    aria-label={tr(`${label}, choice ${i+1} of ${choices}`, `${label}, scelta ${i+1} di ${choices}`)}
                    aria-pressed={sel===i}
                    style={{width:44,height:44,borderRadius:12,border:"none",
                      background:col,cursor:"pointer",display:"block",
                      boxShadow:sel===i?`0 0 0 3px #fff, 0 0 0 5px ${tint}`:"0 2px 8px rgba(0,0,0,0.2)",
                      transition:"box-shadow 0.15s",opacity:sel!==null&&sel!==i?0.35:1}}/>
                </div>
              ))}
              {sel!==null&&<motion.button initial={{opacity:0,x:-8}} animate={{opacity:1,x:0}}
                onClick={()=>setSel(null)}
                aria-label={tr(`Clear the ${label.toLowerCase()} choice`, `Cancella la scelta ${label.toLowerCase()}`)}
                style={{background:"none",border:`1px solid ${pal.viol}44`,borderRadius:6,
                  padding:"0 0.6rem",cursor:"pointer",fontFamily:"'DM Mono',monospace",
                  fontSize:"0.93rem",color:pal.ink2}}>×</motion.button>}
            </div>
          </div>
        ))}
      </div>

      {/* Multiplication display */}
      <div style={{padding:"0.75rem 1.2rem",background:dark?"rgba(0,0,0,0.2)":"rgba(96,48,192,0.11)",
        borderTop:`1px solid ${pal.viol}22`}}>
        {/* This product is the mathematical object the slide teaches, so
            it is the biggest thing in the builder, with every factor
            popping on change and colour matched to its own picker row. */}
        <div style={{display:"flex",alignItems:"baseline",gap:"0.45rem",justifyContent:"center",
          flexWrap:"wrap",fontFamily:"'DM Mono',monospace",fontSize:"clamp(1.75rem,7.2vw,2.3rem)",fontWeight:800}}>
          {[
            {n:shirt!==null?1:SHIRTS.length,col:pal.warm,label:tr("shirts", "magliette")},
            {n:pant!==null?1:PANTS.length,col:pal.sage,label:tr("pants", "pantaloni")},
            {n:shoe!==null?1:SHOES.length,col:pal.sand,label:tr("shoes", "scarpe")},
          ].map(({n,col,label},i)=>(
            <span key={label} style={{display:"flex",alignItems:"baseline",gap:"0.3rem"}}>
              {i>0&&<span style={{color:pal.ink2,fontWeight:400}}>×</span>}
              <motion.span key={n} initial={{scale:1.35}} animate={{scale:1}}
                transition={{type:"spring",stiffness:420,damping:17}}
                style={{display:"inline-block",color:TXT(col, dark)}}>{n}</motion.span>
              <span style={{fontSize:"1.03rem",color:TXT(col, dark),fontWeight:600}}>{label}</span>
            </span>
          ))}
          <span style={{color:pal.ink2,fontWeight:400}}>=</span>
          <motion.span key={partialCount} initial={{scale:1.45}} animate={{scale:1}}
            transition={{type:"spring",stiffness:420,damping:17}}
            style={{display:"inline-block",color:pal.violT,fontSize:"clamp(1.9rem,8vw,2.6rem)"}}>
            {partialCount}
          </motion.span>
        </div>
        {/* The caption reads the live count rather than guessing which
            rows are open, so it is true in all eight states and names
            what the number above it means. Branching on the shirt first
            prints "Each pair of pants still leads to 3 shoes" with a
            shirt and a pair of shoes locked and the pants open, while the
            shoes are plainly pinned to one. */}
        <div style={{textAlign:"center",marginTop:"0.45rem",fontFamily:"'Fraunces',serif",
          fontSize:"1.2rem",color:pal.ink,lineHeight:1.55}}>
          {chosen?tr("One specific path through the tree.", "Un percorso preciso lungo l'albero.")
            :(shirt!==null||pant!==null||shoe!==null)
              ?tr(`${partialCount} outfits still fit what you have locked in.`, `${partialCount} abbinamenti vanno ancora bene con quello che hai bloccato.`)
              :tr("Nothing ruled out yet. Lock a row and watch what it costs.", "Ancora niente escluso. Blocca una riga e guarda quanto costa.")}
        </div>
        {(shirt!==null||pant!==null||shoe!==null)&&
          <div style={{textAlign:"center",marginTop:"0.4rem"}}>
            <motion.button whileHover={{scale:1.05,borderColor:pal.viol,color:pal.violT}} whileTap={{scale:0.97}} onClick={reset}
              style={{background:"none",border:`1px solid ${pal.viol}44`,borderRadius:6,
                padding:"0.25rem 0.75rem",cursor:"pointer",fontFamily:"'DM Mono',monospace",
                fontSize:"0.93rem",color:pal.ink2}}>{tr(<>
              reset
            </>, <>azzera</>)}</motion.button>
          </div>}
      </div>
    </div>

    <Upshot dark={dark} accent={pal.viol} label={tr("what the lock does", "che cosa fa il blocco")}>{tr(<>
      Lock any row and its factor drops to 1 while the other two stay exactly
      where they were. That is what it means for stages to{" "}</>, <>Blocca una riga qualsiasi e il suo fattore scende a 1 mentre gli altri due restano esattamente dov'erano. È questo che vuol dire per le fasi{" "}</>)}
      <Hi dark={dark} accent={pal.viol}>{tr(<>multiply</>, <>moltiplicarsi</>)}</Hi>{tr(<>: pinning one of them
      divides the total, and changes nothing downstream.
    </>, <>: fissarne una divide il totale, e non cambia niente più avanti.</>)}</Upshot>

    {/* Key insight: tree metaphor, two columns. */}
    <div style={{borderRadius:12,overflow:"hidden",marginBottom:"0.9rem",
      border:`1.5px solid ${pal.viol}30`}}>
      <div style={{background:dark?"rgba(96,48,192,0.14)":"rgba(96,48,192,0.11)",
        padding:"0.5rem 1rem",borderBottom:`1px solid ${pal.viol}20`}}>
        {tr(<><span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,
          color:pal.violT,letterSpacing:"0.08em",textTransform:"uppercase"}}>Why it works</span></>, <><span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,
          color:pal.violT,letterSpacing:"0.08em",textTransform:"uppercase"}}>Perché funziona</span></>)}
      </div>
      {/* The tree used to sit in a narrow side column beside the prose,
          which left it about 230px wide: at that size the thirty-six leaves
          are a smudge and the point of drawing them is lost. It leads now,
          at the full width of the card, and the sentences follow it. */}
      <div style={{padding:"0.9rem 1rem",display:"flex",flexDirection:"column",
        gap:"0.7rem",
        background:dark?"rgba(0,0,0,0.12)":"rgba(255,255,255,0.6)"}}>
        {/* The tree, drawn.
            This was six lines of ASCII art: "+-- 3 pants" indented under
            "4 shirts", with a trailing "..." standing in for everything it
            could not show. The comment above it already said "mini SVG",
            which is what it should always have been, because the whole
            claim of the slide is that the leaves multiply, and a list of
            three indented strings cannot show 36 of anything.
            Drawn, it can: one root, four shirt branches, twelve pant
            branches, and a comb of thirty-six leaves the reader can count
            along the bottom. Nothing is implied by an ellipsis. */}
        <svg role="img" viewBox="0 0 288 136" style={{width:"100%",height:"auto",display:"block"}}
          aria-label={tr("A tree. One root splits into four branches for the shirts, each of those into three for the pants, making twelve, and each of those into three for the shoes, making thirty-six leaves along the bottom row.", "Un albero. Una radice si divide in quattro rami per le magliette, ognuno di quelli in tre per i pantaloni, il che fa dodici, e ognuno di quelli in tre per le scarpe, il che fa trentasei foglie nella fila in basso.")}>
          {(() => {
            // The row counts sit in a gutter on the left, so the tree starts
            // clear of them: at x=30 the leftmost leaf landed on top of the 36.
            const rootX=148, yR=12, y1=50, y2=88, y3=122
            const shirtX=i=>46+i*68                      // 4 across
            const pantX=(i,j)=>shirtX(i)-20+j*20         // 3 under each shirt
            const shoeX=(i,j,k)=>pantX(i,j)-6+k*6        // 3 under each pant
            const thin=dark?"rgba(255,255,255,0.22)":"rgba(0,0,0,0.18)"
            const edges=[], nodes=[]
            for(let i=0;i<4;i++){
              edges.push(<line key={`r${i}`} x1={rootX} y1={yR+4} x2={shirtX(i)} y2={y1-4}
                stroke={pal.warm} strokeWidth={1.4} strokeOpacity={0.75}/>)
              nodes.push(<circle key={`s${i}`} cx={shirtX(i)} cy={y1} r={4.2} fill={pal.warm}/>)
              for(let j=0;j<3;j++){
                edges.push(<line key={`p${i}${j}`} x1={shirtX(i)} y1={y1+4} x2={pantX(i,j)} y2={y2-3}
                  stroke={pal.sage} strokeWidth={1.1} strokeOpacity={0.7}/>)
                nodes.push(<circle key={`pn${i}${j}`} cx={pantX(i,j)} cy={y2} r={3} fill={pal.sage}/>)
                for(let k=0;k<3;k++){
                  edges.push(<line key={`h${i}${j}${k}`} x1={pantX(i,j)} y1={y2+3} x2={shoeX(i,j,k)} y2={y3-2}
                    stroke={thin} strokeWidth={0.8}/>)
                  nodes.push(<circle key={`hn${i}${j}${k}`} cx={shoeX(i,j,k)} cy={y3} r={1.9} fill={pal.sand}/>)
                }
              }
            }
            return <>
              {edges}
              <circle cx={rootX} cy={yR} r={4.6} fill={dark?"#efe9df":"#2b2620"}/>
              {nodes}
              {/* 8 user units in a 288-wide viewBox renders at about 9px on a
                  phone, under the project’s floor. These three numbers are the
                  only thing in the drawing that says how many branches a row
                  has, so they are the last thing that should be squinted at.
                  Raised to 10 in an earlier pass, which measured 11.3px and
                  was still under it; 11.5 units lands at 12.9px. */}
              <text x="1" y={y1+4} fontSize="15.5" fontWeight="700" fill={pal.warmT}
                fontFamily="'DM Mono',monospace">4</text>
              <text x="1" y={y2+3} fontSize="15.5" fontWeight="700" fill={pal.sageT}
                fontFamily="'DM Mono',monospace">12</text>
              <text x="1" y={y3+3} fontSize="15.5" fontWeight="700" fill={pal.sandT}
                fontFamily="'DM Mono',monospace">36</text>
            </>
          })()}
        </svg>
        {/* Every factor matches its picker row. Painting the 3 for shoes
            violet here while the live strip above paints it sand puts two
            colours on one quantity on a single slide. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.8}}>{tr(<>
          Think of it as a <strong style={{color:pal.violT}}>decision tree</strong>.
          The first choice branches into 4. Each branch splits into 3 (pants).
          Each of those into 3 more (shoes).<br/>
          Total leaves:{" "}
          <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",color:pal.warmT,fontWeight:700}}>4</span>
          {" × "}
          <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",color:pal.sageT,fontWeight:700}}>3</span>
          {" × "}
          <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",color:pal.sandT,fontWeight:700}}>3</span>
          {" = "}
          <strong style={{color:pal.violT,fontSize:"1.4rem"}}>36</strong>.
        </>, <>Pensalo come un <strong style={{color:pal.violT}}>albero delle decisioni</strong>. La prima scelta si ramifica in 4. Ogni ramo si divide in 3 (pantaloni). Ognuno di quelli in altri 3 (scarpe).<br/>Foglie totali: <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",color:pal.warmT,fontWeight:700}}>4</span> × <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",color:pal.sageT,fontWeight:700}}>3</span> × <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",color:pal.sandT,fontWeight:700}}>3</span> = <strong style={{color:pal.violT,fontSize:"1.4rem"}}>36</strong>.</>)}</div>
      </div>
    </div>

    {/* The English word between the stages decides the operator, and it
        is taught here before it is asked for. The question below offers
        3×5×4 against 3+5+4, so naming the rule only in the badge that
        appears on success asks for a rule the slide has not taught. */}
    <div style={{marginBottom:"0.9rem"}}>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:800,color:pal.ink,
        lineHeight:1.35,marginBottom:"0.7rem",textAlign:"center"}}>{tr(<>
        One word decides <span style={{color:pal.violT}}>×</span> or{" "}
        <span style={{color:pal.sageT}}>+</span>.
      </>, <>Una parola decide <span style={{color:pal.violT}}>×</span> o <span style={{color:pal.sageT}}>+</span>.</>)}</div>
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(240px, 100%), 1fr))",gap:"0.7rem"}}>
        <div style={{borderRadius:12,padding:"0.95rem 1.05rem",
          border:`2px solid ${pal.viol}`,background:dark?`${pal.viol}16`:`${pal.viol}0a`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
            letterSpacing:"0.08em",textTransform:"uppercase",color:pal.violT,marginBottom:"0.3rem"}}>{tr(<>
            “and” · stages
          </>, <>“e” · fasi</>)}</div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",fontWeight:800,
            color:pal.violT,lineHeight:1.2,marginBottom:"0.3rem"}}>{tr(<>multiply</>, <>moltiplica</>)}</div>
          <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.6}}>{tr(<>
            A shirt <i>and</i> pants <i>and</i> shoes. You take one from each, so the
            possibilities stack on top of each other.
          </>, <>Una maglietta <i>e</i> dei pantaloni <i>e</i> delle scarpe. Ne prendi una di ogni tipo, quindi le possibilità si accumulano una sull'altra.</>)}</div>
        </div>
        <div style={{borderRadius:12,padding:"0.95rem 1.05rem",
          border:`2px solid ${pal.sage}`,background:dark?`${pal.sage}16`:`${pal.sage}0a`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
            letterSpacing:"0.08em",textTransform:"uppercase",color:pal.sageT,marginBottom:"0.3rem"}}>{tr(<>
            “or” · alternatives
          </>, <>“o” · alternative</>)}</div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",fontWeight:800,
            color:pal.sageT,lineHeight:1.2,marginBottom:"0.3rem"}}>{tr(<>add</>, <>somma</>)}</div>
          <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.6}}>{tr(<>
            A shirt <i>or</i> a jacket, never both. The two sets do not overlap, so
            you are pooling them, not stacking them.
          </>, <>Una maglietta <i>o</i> una giacca, mai tutte e due. I due insiemi non si sovrappongono, quindi li stai mettendo insieme, non impilando.</>)}</div>
        </div>
      </div>

      {/* The case that breaks the naive reading. A product is not a law
          of nature, it is what you get when the later count is the same
          down every earlier branch. Naming the hypothesis is what makes
          the rule usable outside the neat exercises.

          THIS USED TO BE A SINGLE 312-CHARACTER PARAGRAPH carrying three
          separate moves: the scenario, what goes wrong, and the rule that
          follows. Read at speed it is one grey block and the rule, which is
          the part worth keeping, arrives last and smallest. The failure is
          drawn now, because two branches with different numbers of leaves is
          a thing to SEE rather than a thing to be told, and the rule stands
          on its own line underneath it. */}
      <div style={{marginTop:"0.7rem",borderRadius:12,padding:"0.9rem 1.05rem",
        border:`2px dashed ${pal.warm}`,background:dark?`${pal.warm}12`:`${pal.warm}08`}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
          letterSpacing:"0.08em",textTransform:"uppercase",color:pal.warmT,marginBottom:"0.45rem"}}>{tr(<>
          Where the product quietly fails
        </>, <>Dove il prodotto fallisce in silenzio</>)}</div>
        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.65,marginBottom:"0.6rem"}}>{tr(<>
          Say the white shoes clash with two of the shirts.
        </>, <>Diciamo che le scarpe bianche stonano con due delle magliette.</>)}</div>
        {/* Two shirts, and the shoe row under them is not the same size.
            The crossed leaf is the whole argument. */}
        {/* THE TWO LABELS WERE 9.3px AND 10.4px ON A PHONE, which is the
            size at which a word stops being read and starts being a grey
            smudge, and these two words are the argument. They ask for their
            size in screen pixels now, and the box grew from 78 units to 96
            so the bigger type has somewhere to sit instead of being cropped
            by its own frame. */}
        <svg ref={treeRef} role="img" viewBox="0 0 230 96" style={{width:"100%",height:"auto",display:"block",
          marginBottom:"0.55rem"}}
          aria-label={tr("Two shirt branches. The left one splits into three shoes, the right one into only two, because one pair clashes.", "Due rami di magliette. Quello di sinistra si divide in tre paia di scarpe, quello di destra solo in due, perché un paio stona.")}>
          {(() => {
            const dim = dark ? "rgba(255,255,255,0.3)" : "rgba(0,0,0,0.26)"
            const ok = [[30, 3], [150, 2]]
            const out = []
            ok.forEach(([cx, k], gi) => {
              out.push(<circle key={`p${gi}`} cx={cx + 20} cy={24} r={5.5} fill={pal.warm}/>)
              out.push(<text key={`l${gi}`} x={cx + 20} y={12} fontSize={figPx(12.2, treeK, 8.5)} textAnchor="middle"
                fill={TXT(pal.warm, dark)} fontFamily="'DM Mono',monospace" fontWeight="700">
                {gi === 0 ? tr("shirt A", "maglietta A") : tr("shirt B", "maglietta B")}</text>)
              for (let i = 0; i < 3; i++) {
                const x = cx + i * 20, dead = (gi === 1 && i === 2)
                out.push(<line key={`e${gi}${i}`} x1={cx + 20} y1={30} x2={x} y2={60}
                  stroke={dead ? "#A32D2D" : dim} strokeWidth={dead ? 1.4 : 1.2}
                  strokeDasharray={dead ? "3 3" : undefined}/>)
                out.push(<circle key={`n${gi}${i}`} cx={x} cy={64} r={4.5}
                  fill={dead ? "none" : pal.sand}
                  stroke={dead ? "#A32D2D" : "none"} strokeWidth={1.4}/>)
                if (dead) out.push(<g key="x" stroke="#A32D2D" strokeWidth={1.6}>
                  <line x1={x - 3.4} y1={60.6} x2={x + 3.4} y2={67.4}/>
                  <line x1={x + 3.4} y1={60.6} x2={x - 3.4} y2={67.4}/></g>)
              }
              out.push(<text key={`c${gi}`} x={cx + 20} y={88} fontSize={figPx(12.2, treeK, 9.5)} textAnchor="middle"
                fill={TXT(gi === 0 ? pal.sand : pal.warm, dark)}
                fontFamily="'DM Mono',monospace" fontWeight="800">{tr(<>{k} shoes</>, <>{k} paia di scarpe</>)}</text>)
            })
            return out
          })()}
        </svg>
        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.65,marginBottom:"0.7rem"}}>{tr(<>
          One branch carries 3, the other 2, so{" "}
          <b style={{color:pal.warmT,fontWeight:800}}>there is no single number to
          multiply by</b>.
        </>, <>Un ramo porta 3, l'altro 2, quindi <b style={{color:pal.warmT,fontWeight:800}}>non c'è un solo numero per cui moltiplicare</b>.</>)}</div>
        <div style={{borderTop:`1px solid ${pal.warm}45`,paddingTop:"0.6rem",
          fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,
          color:pal.ink,lineHeight:1.5}}>{tr(<>
          The product needs the later count to be the same down every earlier branch.
          That is the hypothesis, and it is the first thing to check.
        </>, <>Il prodotto vuole che il conteggio successivo sia lo stesso lungo ogni ramo precedente. È questa l'ipotesi, ed è la prima cosa da controllare.</>)}</div>
      </div>
    </div>

    {/* The password aside, which is the same rule with every stage the
        same size, has a slide of its own now. */}

    </>
    {/* Nothing below the builder until a whole outfit has been locked in.
        The three factors collapsing to 1 is the observation the rest of the
        slide reads off, and it has not happened yet.

        And the reader is TOLD that, here, at the bottom where they run out
        of page. Without this the slide simply ended in white space and the
        one thing standing between them and the end of it was three taps
        several screens back up. */}
    {!chosen&&<div className="kaus-cardx" style={{textAlign:"left",padding:"1rem 1.1rem",borderRadius:12,
      marginBottom:"0.7rem",background:dark?`${pal.viol}12`:`${pal.viol}0b`,
      border:`2px dashed ${pal.viol}88`}}>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:800,
        color:pal.ink,lineHeight:1.4,marginBottom:"0.25rem"}}>{tr(<>
        No outfit locked in yet.
      </>, <>Nessun abbinamento ancora bloccato.</>)}</div>
      <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.7}}>{tr(<>
        The wardrobe is back up this slide. Pick a shirt, a pair of pants and some shoes and
        watch the product fall to 1 × 1 × 1. The card under the builder says why the rows you
        have not touched never notice.
      </>, <>Il guardaroba è di nuovo qui sopra in questa slide. Scegli una maglietta, un paio di pantaloni e delle scarpe e guarda il prodotto scendere a 1 × 1 × 1. La scheda sotto il costruttore dice perché le righe che non hai toccato non se ne accorgono mai.</>)}</div>
    </div>}

    {chosen&&<motion.div initial={{opacity:0,y:12}} animate={{opacity:1,y:0}}
      transition={{duration:0.4,ease:"easeOut"}}>
    {/* After the builder and the tree, never before them. A question that
        greets the reader on arrival is asked of somebody who has not been
        shown anything yet, and the playground sitting behind it was the
        explanation they were being kept from.
        Placed here it cannot ask for 36, which the builder and the tree
        between them print four times. It asks what the product does when
        the wardrobe changes, which neither of them shows. */}
    <MCQ dark={dark} topic={tr("Change the wardrobe", "Cambia il guardaroba")} accent={pal.viol} flavour="prove"
      coachTip={tr("Two numbers moved, one up and one down, and both of them are factors.", "Si sono mossi due numeri, uno in su e uno in giù, e sono entrambi fattori.")}
      q={<>{tr(<>A fifth shirt arrives and one pair of pants wears out, so the wardrobe is now{" "}
        <b style={{color:pal.warmT,fontWeight:800}}>5</b> shirts,{" "}
        <b style={{color:pal.sageT,fontWeight:800}}>2</b> pants and{" "}
        <b style={{color:pal.sandT,fontWeight:800}}>3</b> pairs of shoes.
        {" "}
        More outfits than before, fewer, or the same?</>, <>Arriva una quinta maglietta e un paio di pantaloni si consuma, quindi ora il guardaroba ha <b style={{color:pal.warmT,fontWeight:800}}>5</b> magliette, <b style={{color:pal.sageT,fontWeight:800}}>2</b> paia di pantaloni e <b style={{color:pal.sandT,fontWeight:800}}>3</b> paia di scarpe. Più abbinamenti di prima, meno, o gli stessi?</>)}</>}
      options={[tr("Fewer: 30", "Meno: 30"),tr("The same: ten garments either way", "Gli stessi: dieci capi in entrambi i casi"),tr("More: 45", "Di più: 45"),tr("More, because five shirts beat four", "Di più, perché cinque magliette battono quattro")]}
      wrongNotes={[
        null,
        tr("A sum would say that, and the count is a product. 4 × 3 × 3 is 36 and 5 × 2 × 3 is 30: the same ten garments, spread differently across the stages.", "Lo direbbe una somma, e il conteggio è un prodotto. 4 × 3 × 3 fa 36 e 5 × 2 × 3 fa 30: gli stessi dieci capi, distribuiti diversamente tra le fasi."),
        tr("45 is 5 × 3 × 3, which still has three pairs of pants in it. The pair that wore out has to come out of the middle factor.", "45 è 5 × 3 × 3, che contiene ancora tre paia di pantaloni. Il paio che si è consumato deve uscire dal fattore centrale."),
        tr("The extra shirt multiplies, and so does the lost pair of pants. One stage gained a quarter and another lost a third, and a third is the bigger move of the two.", "La maglietta in più moltiplica, e così il paio di pantaloni perso. Una fase ha guadagnato un quarto e un'altra ha perso un terzo, e un terzo è il movimento più grande dei due."),
      ]}
      correct={0}
      explanation={<>
        <ExFormula dark={dark} accent={pal.viol} formula="5 × 2 × 3 = 30, against 4 × 3 × 3 = 36"
          caption={<>{tr(<>One shirt more and one pair of pants fewer, and six outfits have gone.</>, <>Una maglietta in più e un paio di pantaloni in meno, e sei abbinamenti se ne sono andati.</>)}</>}/>
        <ExNote dark={dark} accent={pal.viol} label={tr("Why 'the same' is the one to sit with", "Perché vale la pena fermarsi su ‘gli stessi’")}>{tr(<>
          Added up the wardrobe is unchanged: 5+2+3 and 4+3+3 are both ten garments on the same
          rail. But outfits are not garments. Pants were the stage you cut, so every shirt and
          every pair of shoes lost a partner with it. <strong>45</strong> is the other near miss:
          the fifth shirt counted, the lost pants forgotten.
        </>, <>Sommato, il guardaroba non è cambiato: 5+2+3 e 4+3+3 sono entrambi dieci capi sulla stessa stampella. Ma gli abbinamenti non sono capi. I pantaloni erano la fase che hai tagliato, quindi ogni maglietta e ogni paio di scarpe ha perso un compagno con lei. <strong>45</strong> è l'altro quasi colpo: la quinta maglietta contata, i pantaloni persi dimenticati.</>)}</ExNote>
      </>}
      takeaway={<>{tr(<>The same ten garments make 36 outfits or 30, depending only on how they are spread across the stages. A sum cannot see that difference. That is why the count is a product and not a sum.</>, <>Gli stessi dieci capi fanno 36 abbinamenti o 30, a seconda solo di come sono distribuiti tra le fasi. Una somma non vede quella differenza. Ecco perché il conteggio è un prodotto e non una somma.</>)}</>}
      hint={tr("Work out the new product and put it beside 36. Then count the garments in each wardrobe, and notice that those two counts do not tell the same story.", "Calcola il nuovo prodotto e mettilo accanto a 36. Poi conta i capi in ciascun guardaroba, e nota che quei due conteggi non raccontano la stessa storia.")}
      wrongNote={tr("Multiply the three new numbers out before deciding. The shirt stage goes from 4 to 5, the pants stage from 3 to 2, and the second of those is the bigger move.", "Moltiplica i tre numeri nuovi prima di decidere. La fase delle magliette va da 4 a 5, quella dei pantaloni da 3 a 2, e la seconda delle due è il movimento più grande.")}
      onAnswer={v=>{if(v)setAns(true)}}/>
    </motion.div>}
    {/* The three counts are the hero of the prompt, in the same colours
        the builder used for its three rows, and the asked-for thing is
        the last emphasised line, rather than one flat run-on line in
        which the counts, the setting and the question all read
        identically. The topic label names the subject instead of
        defaulting to "Check the idea", and the hand-over opens with the
        rule that settles it rather than a generic tease. */}
    {/* First question of the module, so the flavour is a plain
        put-it-to-work, and the hand-over names the two things this slide
        built: the product forming a row at a time in the builder, and the
    {/* The slide closed on a question. The builder above had already assembled the product a row at a time, and the one word that picks the operator had just been named. The reading ends when the reading is finished, and Practice is where it is tested. */}
    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      {/* The principle is restated with the condition it rests on, which
          is the part worth carrying forward, rather than as a slogan pair
          the cards above already make. */}
      <div className="kaus-cardx" style={{padding:"1rem 1.1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.11)",
        border:`1.5px solid ${pal.sage}`}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:800,
          color:pal.ink,lineHeight:1.4,marginBottom:"0.35rem"}}>{tr(<>
          You now own the engine of everything that follows.
        </>, <>Ora hai in mano il motore di tutto quello che segue.</>)}</div>
        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75}}>{tr(<>
          Every count ahead starts as a product over stages. What changes from one
          named formula to the next is only{" "}
          <b style={{color:pal.sageT,fontWeight:800}}>what you afterwards refuse to
          tell apart</b>, and therefore what you divide by.
        </>, <>Ogni conteggio che ti aspetta comincia come un prodotto sulle fasi. Quello che cambia da una formula con un nome alla successiva è solo <b style={{color:pal.sageT,fontWeight:800}}>che cosa ti rifiuti poi di distinguere</b>, e quindi per che cosa dividi.</>)}</div>
      </div>
      <LevelBadge dark={dark} label={tr("n₁×n₂×…×nₖ · and multiplies, or adds · same count down every branch · tree of possibilities", "n₁×n₂×…×nₖ · e moltiplica, o somma · stesso conteggio lungo ogni ramo · albero delle possibilità")}/>
      <Next dark={dark} onClick={next} label={tr("The same rule, out in the world →", "La stessa regola, fuori nel mondo →")}/>
    </motion.div>}
  </>
}

// -- S2: Factorials & Notation

// ── The counting map ─────────────────────────────────────────────────
//
// WHERE THIS USED TO LIVE, AND WHY IT MOVED. The four corners sat on the
// FACTORIALS slide, the third of eleven. At that point a reader has met
// exactly one of the four: n!. The map handed them P(n,k), nᵏ, C(n,k) and
// C(n+k−1, n−1), each with its worked instance and its phrase to hold it by,
// plus a decision procedure for choosing between them, before any of the four
// had been taught. Simone, on this habit across the project: "invece di dire
// inutili cose come quello che ci sara nel capitolo ... alla fine ti confonde
// solo e distrae l'attenzione dalla logica dell'argomento".
//
// It is a good map. A map is for after the walk. It sits at the foot of the
// stars-and-bars slide now, which is where the fourth corner is finally met,
// so every cell in it names something the reader has already built.
function CountingMap({dark}){
  const pal=P(dark)
  // A SET, NOT ONE KEY. The four corners and the extra below them shared one
  // openSymbol, so opening the combinations corner closed the permutations
  // corner and took its detail panel off the page. A map exists to be read
  // two cells at a time.
  const[openSymbol,setOpenSymbol]=useState(()=>new Set())
  const toggleSymbol=k=>setOpenSymbol(p=>{const n=new Set(p); n.has(k)?n.delete(k):n.add(k); return n})

  const CELLS={
    "order-once":{
      symbol:"P(n,k) = n! / (n−k)!", name:tr("Permutations", "Disposizioni"), col:pal.viol,
      divisor:tr("divide by 1", "dividi per 1"),
      how:tr("Take k of the n and put them in named places. Each place spends one, so the factors fall: n, then n−1, and so on for k of them. Nothing is blurred, so nothing is divided back out.", "Prendi k degli n e mettili in posti con un nome. Ogni posto ne spende uno, quindi i fattori scendono: n, poi n−1, e così via per k di loro. Niente è confuso, quindi niente viene diviso via."),
      eg:tr("8 runners, 3 medals: 8 × 7 × 6 = 336 podiums.", "8 corridori, 3 medaglie: 8 × 7 × 6 = 336 podi."),
      hold:tr("the pool shrinks and the places have names", "il gruppo si riduce e i posti hanno un nome"),
    },
    "order-again":{
      symbol:"nᵏ", name:tr("Permutations with repetition", "Disposizioni con ripetizione"), col:pal.warm,
      divisor:tr("divide by 1", "dividi per 1"),
      how:tr("k places again, but nothing is ever used up: every place still sees all n. The factors are all the same, so the product is n multiplied by itself k times.", "Di nuovo k posti, ma niente viene mai consumato: ogni posto vede ancora tutti gli n. I fattori sono tutti uguali, quindi il prodotto è n moltiplicato per se stesso k volte."),
      eg:tr("A 4 digit PIN: 10⁴ = 10,000.", "Un PIN di 4 cifre: 10⁴ = 10.000."),
      hold:tr("nothing is ever used up", "niente viene mai consumato"),
    },
    "any-once":{
      symbol:"C(n,k) = n! / (k! · (n−k)!)", name:tr("Combinations", "Combinazioni"), col:pal.gold,
      divisor:tr("divide by k!", "dividi per k!"),
      how:tr("The same ordered count as the corner above, and then the order is handed back. The k you chose can be arranged among themselves in k! ways and all of those were one selection, so each selection was counted k! times.", "Lo stesso conteggio ordinato dell'angolo qui sopra, e poi l'ordine viene restituito. I k che hai scelto si possono disporre tra loro in k! modi e tutti quelli erano una sola scelta, quindi ogni scelta è stata contata k! volte."),
      eg:tr("5 cards from 52: C(52,5) = 2,598,960 hands.", "5 carte da 52: C(52,5) = 2.598.960 mani."),
      hold:tr("count them ordered, then divide the order back out", "contale ordinate, poi dividi via l'ordine"),
    },
    // THIS CELL SAID "nothing left to divide", AND THAT CONTRADICTED
    // TWO OTHER PLACES IN THE CHAPTER: the three cases on the opening
    // slide, where identical items are exactly the case you divide for,
    // and the closing summary, which says stars and bars divided out
    // the identical stars. Both of those are right. Choosing where the
    // fences go and dividing a row of n+k−1 symbols by the shuffles of
    // its two kinds are the same count written two ways, so the cell
    // carries the divisor like the other three and says underneath why
    // the short form works.
    "any-again":{
      symbol:"C(n+k−1, n−1)", name:tr("Combinations with repetition", "Combinazioni con ripetizione"), col:pal.sage,
      divisor:tr("divide by k! · (n−1)!", "dividi per k! · (n−1)!"),
      how:tr("Handing k identical things to n named categories is a row of k stars and n−1 fences. Arrange all n+k−1 symbols and you have counted every row many times over, because the stars are alike and so are the fences, which is why the two factorials come back out. Shorter: the row is settled the moment you say which places hold the fences, so just choose those.", "Dare k cose identiche a n categorie con un nome è una fila di k stelle e n−1 barre. Disponi tutti gli n+k−1 simboli e hai contato ogni fila molte volte, perché le stelle sono uguali tra loro e così le barre, ed è per questo che i due fattoriali escono di nuovo. Più breve: la fila è decisa nel momento in cui dici quali posti hanno le barre, quindi scegli solo quelli."),
      eg:tr("5 scoops from 3 flavours: C(7,2) = 21.", "5 palline da 3 gusti: C(7,2) = 21."),
      hold:tr("k stars, n−1 fences, choose the fences", "k stelle, n−1 barre, scegli le barre"),
    },
  }
  const EXTRAS=[
    {key:"fact", symbol:"n!", name:tr("Factorial", "Fattoriale"), col:pal.viol,
     where:tr("the top-left corner with k pushed all the way up to n", "l'angolo in alto a sinistra con k spinto fino a n"),
     how:tr("Every object placed, every place named, nothing repeating and nothing left over. P(n,n) = n!/0! = n!, which is the same cell with k = n.", "Ogni oggetto messo, ogni posto con un nome, niente che si ripete e niente che avanza. P(n,n) = n!/0! = n!, che è la stessa casella con k = n."),
     eg:tr("8 books on a shelf: 8! = 40,320.", "8 libri su uno scaffale: 8! = 40.320."),
     hold:tr("a chain that empties the set", "una catena che svuota l'insieme")},
    // THE BINOMIAL THEOREM USED TO SIT HERE, with its formula, its
    // derivation and its 2ⁿ corollary, seven slides before the slide whose
    // hero line is "Expand (a+b)⁴ without multiplying it out four times",
    // and handed to a reader who has not met C(n,k) yet. The map keeps the
    // one extra that genuinely belongs to it: n! is a corner of the grid
    // with k pushed to n, which is a fact about the map itself.
  ]
  return<>
    {/* The map. See CELLS above for why it is a map and not a list. */}
    <div style={{marginBottom:"0.9rem"}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700,
        color:pal.violT,textTransform:"uppercase",letterSpacing:"0.08em",marginBottom:"0.4rem"}}>{tr(<>
        The four corners
      </>, <>I quattro angoli</>)}</div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:800,
        letterSpacing:"-0.015em",color:pal.ink,lineHeight:1.3,marginBottom:"0.45rem"}}>{tr(<>
        The four of them differ in one place only.
      </>, <>I quattro differiscono in un solo punto.</>)}</div>
      <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.65,marginBottom:"0.7rem"}}>{tr(<>
        Every one of them is the same sentence: multiply the stages, then{" "}
        <strong style={{color:pal.violT}}>divide by whatever you refused to tell apart</strong>.
        What changes from corner to corner is only that divisor, and along the top row there is
        nothing to divide by at all. The two axes are the two things that decide it.
      </>, <>Ognuno di loro è la stessa frase: moltiplica le fasi, poi <strong style={{color:pal.violT}}>dividi per quello che ti sei rifiutato di distinguere</strong>. Quello che cambia da un angolo all'altro è solo quel divisore, e lungo la riga in alto non c'è proprio niente per cui dividere. I due assi sono le due cose che lo decidono.</>)}</div>

      {/* The two questions as axes. Column heads first, then two rows,
          each row labelled on the left. At 430px the label column takes
          about 70px and leaves each cell room for its symbol. */}
      <div style={{display:"grid",gridTemplateColumns:"minmax(62px,0.62fr) 1fr 1fr",
        gap:"0.35rem",marginBottom:"0.55rem"}}>
        <div/>
        {[tr("cannot repeat", "non può ripetersi"),tr("can repeat", "può ripetersi")].map(h=>(
          <div key={h} style={{fontFamily:"'DM Mono',monospace",fontSize:"max(12.4px, 0.78rem)",
            fontWeight:800,letterSpacing:"0.06em",textTransform:"uppercase",
            color:pal.ink2,textAlign:"center",lineHeight:1.25,alignSelf:"end",
            paddingBottom:"0.15rem"}}>{h}</div>
        ))}
        {[["order",tr("order matters", "l'ordine conta"),["order-once","order-again"]],
          ["any",tr("order ignored", "l'ordine è ignorato"),["any-once","any-again"]]].map(([rk,rlabel,keys])=>(
          <Fragment key={rk}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"max(12.4px, 0.78rem)",fontWeight:800,
              letterSpacing:"0.06em",textTransform:"uppercase",color:pal.ink2,
              lineHeight:1.25,alignSelf:"center"}}>{rlabel}</div>
            {keys.map(k=>{
              const c=CELLS[k], on=openSymbol.has(k)
              return<motion.button key={k} whileHover={on?{}:{y:-2}} whileTap={{scale:0.97}}
                onClick={()=>toggleSymbol(k)}
                aria-pressed={on}
                style={{cursor:"pointer",textAlign:"center",borderRadius:12,
                  padding:"0.6rem 0.4rem 0.65rem",minWidth:0,
                  border:`2px solid ${on?c.col:c.col+"55"}`,
                  background:on?(dark?`${c.col}28`:`${c.col}16`):(dark?`${c.col}12`:`${c.col}09`),
                  boxShadow:on?`0 6px 18px ${c.col}3d`:"none",
                  transition:"background 0.18s, border-color 0.18s, box-shadow 0.18s"}}>
                {/* THE CORNER'S NAME, NOT ITS FORMULA. The faces used to
                    print C(n,k), nᵏ and C(n+k−1, n−1) at full size, which
                    are the payoffs of three slides the reader has not
                    reached. The map's job here is the two questions and
                    the four corners they pick out; each formula is in the
                    detail panel, one tap away, for a reader who chooses to
                    look ahead. */}
                <div style={{fontFamily:"'Fraunces',serif",
                  fontSize:"clamp(1rem,3.8vw,1.18rem)",fontWeight:800,
                  color:TXT(c.col, dark),lineHeight:1.25,wordBreak:"break-word"}}>{c.name}</div>
                {/* No uppercase. This caption carries n and k, and the
                    transform turned "divide by k! · (n−1)!" into
                    "DIVIDE BY K! · (N−1)!" under a cell whose formula is
                    written with a lowercase n. */}
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"max(12.4px, 0.78rem)",fontWeight:700,
                  letterSpacing:"0.03em",color:pal.ink2,
                  marginTop:"0.25rem",lineHeight:1.25}}>{on?c.divisor:tr("tap to open", "tocca per aprire")}</div>
              </motion.button>
            })}
          </Fragment>
        ))}
      </div>

      {/* One detail panel for the whole grid, underneath it. Expanding
          inside a cell would make the two cells of a row different
          heights and squeeze the formula into a column 150px wide; down
          here it has the page. */}
      <>
        {Object.keys(CELLS).filter(k=>openSymbol.has(k)).map(k=>{
          const c=CELLS[k]
          return<motion.div key={k} initial={{opacity:0,y:-6}} animate={{opacity:1,y:0}}
            transition={{duration:0.2}}
            style={{borderRadius:12,overflow:"hidden",marginBottom:"0.55rem",
              border:`2px solid ${c.col}`}}>
            <div style={{background:FILL(c.col),padding:"0.6rem 0.9rem"}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"max(12.4px, 0.78rem)",fontWeight:800,
                letterSpacing:"0.12em",textTransform:"uppercase",
                color:"rgba(255,255,255,0.9)"}}>{c.name}</div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"clamp(1.1rem,4.2vw,1.26rem)",
                fontWeight:800,color:"#fff",lineHeight:1.3,marginTop:"0.1rem"}}>{c.symbol}</div>
            </div>
            <div style={{padding:"0.75rem 0.9rem 0.85rem",
              background:dark?"rgba(0,0,0,0.18)":"rgba(255,255,255,0.86)"}}>
              <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.68,
                marginBottom:"0.5rem"}}>{c.how}</div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,
                color:TXT(c.col, dark),background:dark?`${c.col}1e`:`${c.col}12`,
                border:`1.5px solid ${c.col}55`,borderRadius:9,
                padding:"0.35rem 0.6rem",display:"inline-block",
                marginBottom:"0.5rem"}}>{c.eg}</div>
              {/* The phrase to walk away with. One per cell, deliberately
                  shorter than the explanation above it. */}
              <div style={{display:"flex",gap:"0.5rem",alignItems:"baseline"}}>
                {tr(<><span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
                  letterSpacing:"0.1em",textTransform:"uppercase",color:pal.ink2,
                  flexShrink:0}}>hold it by</span>
                <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:700,
                  color:pal.ink,lineHeight:1.45}}>{c.hold}</span></>, <><span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
                  letterSpacing:"0.1em",textTransform:"uppercase",color:pal.ink2,
                  flexShrink:0}}>tienila per</span><span style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:700,
                  color:pal.ink,lineHeight:1.45}}>{c.hold}</span></>)}
              </div>
            </div>
          </motion.div>
        })}
      </>
      {!Object.keys(CELLS).some(k=>openSymbol.has(k))&&<div style={{fontSize:"1.12rem",color:pal.ink2,lineHeight:1.55,
        marginBottom:"0.55rem",textAlign:"center"}}>{tr(<>
        Tap a corner to see what lives there. They stay open, so two can be read side by side.
      </>, <>Tocca un angolo per vedere che cosa ci vive. Restano aperti, quindi se ne possono leggere due uno accanto all'altro.</>)}</div>}

      {/* The two that are not cells, and the line saying what they are
          instead. A reader who meets n! and the binomial theorem in the
          same list as the four will look for their corner and not find
          one. */}
      <div style={{display:"flex",flexDirection:"column",gap:"0.5rem"}}>
        {EXTRAS.map(({key,symbol,name,col,where,how,eg,hold})=>{
          const on=openSymbol.has(key)
          return<motion.div key={key} layout style={{borderRadius:12,overflow:"hidden",
            border:`1.5px solid ${on?col:col+"35"}`}}>
            <motion.div layout onClick={()=>toggleSymbol(key)}
              role="button" tabIndex={0} aria-expanded={on}
              aria-label={tr(`${name}: open what it is for`, `${name}: apri a che cosa serve`)}
              onKeyDown={e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();e.stopPropagation();toggleSymbol(key)}}}
              whileHover={{scale:1.006}} whileTap={{scale:0.995}}
              style={{cursor:"pointer",padding:"0.6rem 0.9rem 0.7rem",
                background:on?(dark?`${col}22`:`${col}11`):(dark?`${col}14`:`${col}09`)}}>
              <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",
                gap:"0.6rem",marginBottom:"0.22rem"}}>
                <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
                  color:TXT(col, dark),fontWeight:800,textTransform:"uppercase",
                  letterSpacing:"0.11em",minWidth:0}}>{name}</span>
                <motion.span animate={{rotate:on?90:0}} transition={{duration:0.2}}
                  style={{color:TXT(col, dark),fontSize:"1.2rem",flexShrink:0,
                    lineHeight:1}}>›</motion.span>
              </div>
              <div style={{fontFamily:"'DM Mono',monospace",
                fontSize:"clamp(1.14rem,4.2vw,1.3rem)",fontWeight:800,color:TXT(col, dark),
                lineHeight:1.3}}>{symbol}</div>
              <div style={{fontSize:"1.12rem",color:pal.ink2,lineHeight:1.5,
                marginTop:"0.2rem"}}>{where}</div>
            </motion.div>
            <AnimatePresence>
              {on&&<motion.div initial={{height:0,opacity:0}} animate={{height:"auto",opacity:1}}
                exit={{height:0,opacity:0}} style={{overflow:"hidden"}}>
                <div style={{padding:"0.65rem 0.9rem 0.75rem",
                  background:dark?"rgba(0,0,0,0.12)":"rgba(255,255,255,0.7)"}}>
                  <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.68,
                    marginBottom:"0.45rem"}}>{how}</div>
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,
                    color:TXT(col, dark),background:dark?`${col}1e`:`${col}12`,
                    border:`1.5px solid ${col}55`,borderRadius:9,
                    padding:"0.35rem 0.6rem",display:"inline-block",
                    marginBottom:"0.45rem"}}>{eg}</div>
                  <div style={{display:"flex",gap:"0.5rem",alignItems:"baseline"}}>
                    {tr(<><span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
                      fontWeight:800,letterSpacing:"0.1em",textTransform:"uppercase",
                      color:pal.ink2,flexShrink:0}}>hold it by</span>
                    <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
                      fontWeight:700,color:pal.ink,lineHeight:1.45}}>{hold}</span></>, <><span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
                      fontWeight:800,letterSpacing:"0.1em",textTransform:"uppercase",
                      color:pal.ink2,flexShrink:0}}>tienila per</span><span style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
                      fontWeight:700,color:pal.ink,lineHeight:1.45}}>{hold}</span></>)}
                  </div>
                </div>
              </motion.div>}
            </AnimatePresence>
          </motion.div>
        })}

        {/* The map above shows where the four live. This walks the reader
            to one of them by asking the two questions out loud, which is
            the move they will have to make on their own in a problem. */}
        <div style={{fontSize:"1.2rem",color:pal.ink2,lineHeight:1.6,
          marginTop:"0.3rem"}}>{tr(<>
          And the same two questions, asked one at a time, with the corner they
          land on at the end.
        </>, <>E le stesse due domande, fatte una alla volta, con l'angolo su cui cadono alla fine.</>)}</div>
        {/* The decision procedure, as a procedure. See FormulaChooser. */}
        <FormulaChooser dark={dark}/>

      </div>
    </div>
  </>
}

function COMB_S1B({next, dark}) {
  const pal=P(dark)
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  return <>
    <SlideIntro dark={dark} beats={[
      {mood:"exploring",eyebrow:"Coach Pi",
       text:tr("Your password lives or dies by the rule you just met. Slots, and what each slot is allowed to hold.", "La tua password vive o muore per la regola che hai appena incontrato. Posti, e che cosa può contenere ogni posto.")},
    ]}/>
    <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
      letterSpacing:"0.09em",textTransform:"uppercase",color:pal.goldT,marginBottom:"0.3rem"}}>{tr(<>
      The same rule, out in the world
    </>, <>La stessa regola, fuori nel mondo</>)}</div>
    {/* Real-world aside: passwords. Four rungs show the explosion instead
        of asserting it: each added block of characters squares the count,
        and the bar (drawn on a log scale, so its length IS the exponent)
        plus the cracking time make the jump from instant to longer than
        the universe visible.

        IT USED TO OPEN ON "94 symbols per character" AND NOTHING ELSE.
        Four rows of large numbers with cracking times beside them, which
        is an arresting thing to look at and says nothing about where the
        numbers came from or why it is in a counting chapter at all. The
        panel is in fact the purest example on the slide of the rule
        directly above it: a password is stages, the stages do not
        interfere, so the count is a product. Three things were missing
        and are now here: what 94 is, that the count IS the product of
        the slide, and what the bar is drawing, since a bar whose length
        is an exponent looks like a bar whose length is the number. */}
    <div style={{borderRadius:12,padding:"0.9rem 1rem",marginBottom:"0.9rem",
      background:dark?"rgba(200,144,32,0.11)":"rgba(200,144,32,0.11)",
      border:`1.5px solid ${pal.gold}35`}}>
      <div style={{display:"flex",gap:"0.6rem",alignItems:"center",marginBottom:"0.7rem"}}>
        {tr(<><span style={{fontSize:"1.4rem"}}>🔐</span>
        <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,color:pal.ink}}>
          A password is that same rule, with every stage the same size.
        </span></>, <><span style={{fontSize:"1.4rem"}}>🔐</span><span style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,color:pal.ink}}>Una password è quella stessa regola, con ogni fase della stessa grandezza.</span></>)}
      </div>

      {/* THE 94 IS AN ADDITION, AND IT WAS BURIED IN A CLAUSE. Where the
          number comes from is the interesting part of this card, and it was
          four counts read out mid-sentence. Shown as the sum it is, it costs
          one line and answers a question the reader was about to have. */}
      <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.65,marginBottom:"0.55rem"}}>{tr(<>
        A password is a row of slots, and every slot can hold any character a keyboard types.
      </>, <>Una password è una fila di posti, e ogni posto può contenere qualunque carattere scriva una tastiera.</>)}</div>
      <div style={{display:"flex",flexWrap:"wrap",alignItems:"center",gap:"0.4rem",
        marginBottom:"0.6rem"}}>
        {[["26",tr("small letters", "lettere minuscole")],["26",tr("capitals", "maiuscole")],["10",tr("digits", "cifre")],["32",tr("marks", "simboli")]].map(([n,what],i)=>(
          <span key={what} style={{display:"inline-flex",alignItems:"center",gap:"0.4rem"}}>
            {i>0 && <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
              color:pal.ink2,padding:"0 0.1rem"}}>+</span>}
            <span style={{display:"inline-flex",alignItems:"baseline",gap:"0.35rem",
              borderRadius:999,padding:"0.26rem 0.68rem",
              border:`1.5px solid ${pal.gold}55`,
              background:dark?"rgba(200,144,32,0.14)":"rgba(200,144,32,0.12)"}}>
              <b style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
                color:TXT(pal.gold, dark)}}>{n}</b>
              <span style={{fontSize:"1.03rem",color:pal.ink}}>{what}</span>
            </span>
          </span>
        ))}
        <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",color:pal.ink2,
          padding:"0 0.1rem"}}>=</span>
        <b style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:800,
          color:TXT(pal.gold, dark)}}>94</b>
      </div>
      <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.65,marginBottom:"0.6rem"}}>{tr(<>
        What goes in one slot takes nothing away from the next, so every slot still faces all
        94:{" "}
        <span className="kaus-nowrap" style={{fontFamily:"'DM Mono',monospace",fontWeight:800,
          color:TXT(pal.gold, dark)}}>94 × 94 × … × 94</span>, one factor per slot. That total
        is how many passwords exist, which is how many a guesser has to get through.
      </>, <>Quello che va in un posto non toglie niente al successivo, quindi ogni posto ha ancora davanti tutti i 94: <span className="kaus-nowrap" style={{fontFamily:"'DM Mono',monospace",fontWeight:800,
          color:TXT(pal.gold, dark)}}>94 × 94 × … × 94</span>, un fattore per posto. Quel totale è quante password esistono, cioè quante ne deve attraversare chi tira a indovinare.</>)}</div>

      {[
        {len:4, exp:7.9,  cnt:<>≈ 7.8 × 10<sup>7</sup></>,  time:tr("cracked instantly", "craccata all'istante")},
        {len:8, exp:15.8, cnt:<>≈ 6.1 × 10<sup>15</sup></>, time:tr("about 1.7 hours", "circa 1,7 ore")},
        {len:12,exp:23.7, cnt:<>≈ 4.8 × 10<sup>23</sup></>, time:tr("about 15,000 years", "circa 15.000 anni")},
        // Every other rung writes its exponent as a real <sup>. The unicode
        // superscript pair for 12 takes its two digits from different Unicode
        // blocks, which sets them at visibly different heights in most fonts,
        // so this rung carries the same typography as the three above it.
        {len:16,exp:31.6, cnt:<>≈ 3.7 × 10<sup>31</sup></>, time:<>{tr(<>1.2 × 10<sup>12</sup> years</>, <>1,2 × 10<sup>12</sup> anni</>)}</>},
      ].map(({len,exp,cnt,time},i)=>(
        <motion.div key={len} initial={{opacity:0,x:-8}} animate={{opacity:1,x:0}}
          transition={{delay:0.08*i,type:"spring",stiffness:280}}
          style={{marginBottom:i<3?"0.5rem":0}}>
          <div style={{display:"flex",alignItems:"center",gap:"0.6rem",marginBottom:"0.15rem"}}>
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:800,
              color:pal.goldT,minWidth:"3.2rem"}}>94<sup>{len}</sup></span>
            <div style={{flex:1,height:12,borderRadius:6,background:dark?"rgba(255,255,255,0.07)":"rgba(0,0,0,0.06)",overflow:"hidden"}}>
              <motion.div initial={{width:0}} animate={{width:`${exp/31.6*100}%`}}
                transition={{delay:0.12*i+0.1,duration:0.55,ease:"easeOut"}}
                style={{height:"100%",borderRadius:6,background:i===3?pal.viol:pal.gold}}/>
            </div>
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700,
              color:pal.ink,minWidth:"6.2rem",textAlign:"right"}}>{cnt}</span>
          </div>
          <div style={{fontSize:"1.03rem",color:TXT(i===3?pal.viol:pal.ink2, dark),fontWeight:i===3?700:400,
            paddingLeft:"3.8rem",lineHeight:1.45}}>{tr(<>
            at a trillion guesses a second: {time}</>, <>a mille miliardi di tentativi al secondo: {time}</>)}
          </div>
        </motion.div>
      ))}

      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
        lineHeight:1.75,marginTop:"0.8rem",borderTop:`1px solid ${pal.gold}35`,paddingTop:"0.7rem"}}>{tr(<>
        Doubling the length did not double the work, it{" "}
        <strong style={{color:pal.violT}}>squared</strong> it. Eight more slots is
        eight more factors of 94, and 94<sup>16</sup> is 94<sup>8</sup> multiplied by
        itself. That last row is roughly 85 times the age of the universe.
      </>, <>Raddoppiare la lunghezza non ha raddoppiato il lavoro, l'ha <strong style={{color:pal.violT}}>elevato al quadrato</strong>. Otto posti in più sono otto fattori 94 in più, e 94<sup>16</sup> è 94<sup>8</sup> moltiplicato per se stesso. Quell'ultima riga è circa 85 volte l'età dell'universo.</>)}</div>
      {/* The bars are the one thing on this panel that could be
          misread, because they are the only part not drawn to scale.
          At true scale the first three would be invisible. */}
      <div style={{fontSize:"1.12rem",color:pal.ink,lineHeight:1.5,marginTop:"0.45rem"}}>{tr(<>
        The bars measure how many digits each total has, not the total. Drawn
        honestly the first three would be too short to see at all, which is the
        point being made.
      </>, <>Le barre misurano quante cifre ha ogni totale, non il totale. Disegnate in scala, le prime tre sarebbero troppo corte per vedersi, che è proprio il punto.</>)}</div>
    </div>
    <Next dark={dark} onClick={next} label={tr("The falling chain, named →", "La catena che scende, con un nome →")}/>
  </>
}

function COMB_S2({next,dark}){
  const pal=P(dark)
  // Not 5: the closing question asks which chain 5! stands for, and at
  // n = 5 the visualizer above prints "5 x 4 x 3 x 2 x 1 = 120" in its
  // factor pills, in its header and in its hero line. The slider still
  // reaches 5.
  const[n,setN]=useState(6)
  const[ans,setAns]=useState(null)
  // The affordance for the one control on this slide is a pulse on the
  // control itself, alive until the first drag, rather than a paragraph.
  const[slid,setSlid]=useState(false)
  const ok=ans
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",8000)},[])

  function fact(x){let r=1;for(let i=2;i<=x;i++)r*=i;return r}
  const fval=fact(n)
  const steps=Array.from({length:n},(_,i)=>n-i)

  // THE SHELF IS A MAP, NOT A GLOSSARY.
  //
  // It used to be six collapsible cards in a column, each holding a
  // symbol, a restatement of the symbol and an example. Everything in it
  // was true and none of it was memorable: six pieces of notation read
  // once, in an order with no meaning, is six things to forget by
  // tomorrow. What makes these rememberable is that they are not six
  // things. Four of them are the same sentence with a different divisor,
  // and which one you need is settled by two yes-or-no questions the
  // reader has already been asked twice in this chapter: does order
  // matter, and can a thing come back.
  //
  // So the four sit in the grid those two questions make, at fixed
  // positions, and a reader who wants one goes to its corner rather than
  // down a list. The remaining two are not cells and are not pretending
  // to be: the factorial is the top-left corner with k pushed all the way
  // to n, and the binomial theorem is the bottom-left cell turning up as
  // a coefficient. Each entry carries the divisor that makes it what it
  // is, one instance small enough to keep, and a short phrase to hold it
  // by.

  return<>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}}>
      <div className="kaus-eyebrow" style={{display:"flex",alignItems:"center",gap:"0.55rem",marginBottom:"1.3rem"}}>
        <div style={{width:"20px",height:"3px",borderRadius:"2px",background:pal.viol,flexShrink:0}}/>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700,
          color:pal.violT,textTransform:"uppercase",letterSpacing:"0.1em"}}>{tr(<>
          Factorials & Notation
        </>, <>Fattoriali e notazione</>)}</div>
      </div>
      {/* "8!" is the object this slide is about, so it is the biggest
          thing on screen rather than a phrase inside a title line. The
          scene, the listing time, the count and the notation are each
          their own card instead of four beats in one paragraph, and the
          pill under the cards replaces three lines of stage directions
          for one slider. */}
      <div style={{textAlign:"center",marginBottom:"0.7rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.9rem,8vw,2.6rem)",fontWeight:800,
          letterSpacing:"-0.02em",color:pal.ink,lineHeight:1.15}}>
          <span style={{color:pal.violT}}>8!</span> = {tr("40,320", "40.320")}
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:700,
          color:pal.ink,marginTop:"0.4rem",lineHeight:1.4}}>{tr(<>
          Two characters hold every finish order of eight runners.
        </>, <>Due caratteri contengono ogni ordine d'arrivo di otto corridori.</>)}</div>
      </div>

      {/* THE THREAD: this slide opens from what the last one left behind. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.24rem,4vw,1.34rem)",
        fontWeight:500,color:pal.ink,lineHeight:1.6,
        marginTop:"0.75rem",marginBottom:"1rem",
        padding:"0.85rem 1rem",borderRadius:14,
        borderLeft:`5px solid ${pal.sand}`,
        background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>{tr(<>
        Shirts, pants, shoes were three stages with three different counts. Line eight runners up instead and <b style={{color:pal.sandT,fontWeight:800}}>every stage draws on the same pool, one shorter each time.</b> That particular product shows up so relentlessly that it was given a character of its own.
      </>, <>Magliette, pantaloni, scarpe erano tre fasi con tre conteggi diversi. Metti invece in fila otto corridori e <b style={{color:pal.sandT,fontWeight:800}}>ogni fase pesca dallo stesso gruppo, uno in meno ogni volta.</b> Quel prodotto particolare compare così di continuo che gli è stato dato un carattere tutto suo.</>)}</div>


      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"0.55rem",marginBottom:"0.9rem"}}>
        {[
          {icon:"🏃", big:"8", sub:tr("runners at the blocks", "corridori ai blocchi")},
          {icon:"🏁", big:tr("40,320", "40.320"), sub:tr("possible finish orders", "ordini d'arrivo possibili")},
          {icon:"✍️", big:"11 h", sub:tr("to write all 40,320 out, one a second", "per scriverli tutti e 40.320, uno al secondo")},
          {icon:"🔤", big:"8!", sub:tr('read “eight factorial”', "si legge “otto fattoriale”")},
        ].map(({icon,big,sub},i)=>(
          <motion.div key={i} initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}
            transition={{delay:i*0.08,type:"spring",stiffness:280}}
            style={{borderRadius:12,padding:"0.7rem 0.8rem",textAlign:"center",
              border:`1.5px solid ${pal.viol}35`,background:dark?`${pal.viol}12`:`${pal.viol}08`}}>
            <div style={{fontSize:"1.3rem",marginBottom:"0.15rem"}}>{icon}</div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.4rem",fontWeight:800,
              color:pal.violT,lineHeight:1.2}}>{big}</div>
            <div style={{fontSize:"1.12rem",color:pal.ink2,lineHeight:1.4}}>{sub}</div>
          </motion.div>
        ))}
      </div>

      <div style={{textAlign:"center",marginBottom:"1rem"}}>
        <span style={{display:"inline-flex",alignItems:"center",gap:"0.5rem",
          fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
          letterSpacing:"0.08em",textTransform:"uppercase",color:pal.violT,
          background:dark?`${pal.viol}22`:`${pal.viol}12`,border:`1.5px solid ${pal.viol}`,
          borderRadius:20,padding:"0.42rem 1rem"}}>
          <motion.span animate={{x:[0,5,0]}} transition={{duration:1.5,repeat:Infinity,ease:"easeInOut"}}
            style={{display:"inline-block"}}>↔</motion.span>{tr(<>
          Add runners
        </>, <>Aggiungi corridori</>)}</span>
      </div>
    </motion.div>

    {/* A route from the runners on. The playground, the definition, the
        0! argument and the shelf used to stand in one column: beat 0 alone
        measured 3239px, which is three and a half screens before the way
        on even appears. */}
    {/* ONE COLUMN. The runners, the name the falling chain goes by, the one
        case the chain cannot reach and the shelf of every symbol are a single
        subject seen from four sides, and the shelf in particular is a thing to
        come back to, which a beat of a carousel is not. */}
    <>
    {/* Factorial visualizer: runners playground. */}
    <div style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",
      border:`2px solid ${pal.viol}55`,
      boxShadow:dark?`0 8px 32px ${pal.viol}22`:`0 6px 24px ${pal.viol}12`}}>

      {/* Header: n! = result, animated on change */}
      <div style={{background:dark?"linear-gradient(135deg,#1a0e30,#2a1848)":"linear-gradient(135deg,#3a1890,#6030c0)",
        padding:"0.75rem 1.2rem",
        display:"flex",justifyContent:"space-between",alignItems:"center"}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",
          color:"rgba(255,255,255,0.72)"}}>{tr(<>
          ways to arrange {n} runners
        </>, <>modi di disporre {n} corridori</>)}</div>
        <motion.div key={`${n}-result`}
          initial={{scale:1.4,opacity:0}} animate={{scale:1,opacity:1}}
          transition={{type:"spring",stiffness:420,damping:17}}
          style={{fontFamily:"'DM Mono',monospace",fontSize:"2rem",
            color:"#fff",fontWeight:800,letterSpacing:"-0.02em",
            textShadow:"0 0 20px rgba(200,160,255,0.5)"}}>
          {fval.toLocaleString(tr("en-GB", "it-IT"))}
        </motion.div>
      </div>

      <div style={{padding:"1rem 1rem 0.85rem",background:dark?"#0e0818":"#f8f4ff"}}>

        {/* Runner chips: one coloured block each, n of them. */}
        <div style={{marginBottom:"0.9rem"}}>
          {/* The header above prints the total at 2rem. Asking the question
              again here, forty pixels under its own answer, is not a
              question. The line names the pieces instead. */}
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",
            color:pal.ink2,marginBottom:"0.45rem",letterSpacing:"0.04em"}}>
            {tr(<>{n} runners, and every one of them has to finish somewhere.
          </>, <>{n} corridori, e ognuno deve arrivare da qualche parte.</>)}</div>
          <div style={{display:"flex",gap:"0.35rem",flexWrap:"wrap"}}>
            {Array.from({length:n},(_,i)=>{
              const RCOLS=["#c04030","#3060c0","#308050","#c08030",
                           "#7030c0","#208080","#a04060","#406080"]
              return(
                <motion.div key={`runner-${n}-${i}`}
                  initial={{scale:0,opacity:0}} animate={{scale:1,opacity:1}}
                  transition={{type:"spring",stiffness:400,damping:20,delay:i*0.04}}
                  style={{width:40,height:48,borderRadius:9,
                    background:whiteOn(RCOLS[i]),
                    display:"flex",flexDirection:"column",
                    alignItems:"center",justifyContent:"center",gap:2}}>
                  <span style={{fontSize:"1.03rem",lineHeight:1}}>🏃</span>
                  <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
                    color:"#fff",fontWeight:700}}>{i+1}</span>
                </motion.div>
              )
            })}
          </div>
        </div>

        {/* The multiplication chain: factors as coloured pills. */}
        <div style={{marginBottom:"0.85rem"}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",
            color:pal.ink2,marginBottom:"0.45rem",letterSpacing:"0.04em"}}>{tr(<>
            choices shrink at each position:
          </>, <>le scelte si riducono a ogni posizione:</>)}</div>
          <div style={{display:"flex",alignItems:"center",flexWrap:"wrap",gap:"0.25rem"}}>
            {steps.map((v,i)=>{
              // The ladder walks the spectrum so the pills read as a sequence,
              // and two things were wrong with the walk. The numeral took the
              // pill's own hue at 45% lightness, which is fine at the violet
              // end and 1.73:1 at the yellow-green end, where a bright hue at
              // 45% is simply a light colour. And `${col}15` appended two hex
              // digits to an hsl() string, which is not a colour at all, so
              // the wash and the border behind the numeral were never drawn.
              // The hue and the saturation still walk; only the lightness of
              // the NUMERAL stops where its own hue stops clearing 4.5:1 on
              // the lavender card, measured hue by hue. The swatch keeps the
              // bright value, with its alpha written the way hsl() takes one.
              const hue=260-i*22, sat=55+i*5
              // Measured again on the page rather than by eye: the card behind
              // these pills is the lavender #f8f4ff, and each pill washes its
              // own hue over it at 8%, so every step has its own background
              // and its own answer. Six of the eight numerals were sitting
              // between 4.32 and 4.53 against that wash, which is at or under
              // the 4.5 a 16.8px numeral needs, and the two the probe could
              // see at once (steps 4 and 5) came out at 4.33 and 4.34. The
              // three violet steps were already clear and are untouched; the
              // rest drop one or two points of lightness and now run 4.63 to
              // 4.86. The swatch and the border keep the bright hue.
              const inkL=[45,45,45,32,27,26,26,25][Math.min(i,7)]
              const ink=`hsl(${hue},${sat}%,${dark?55:inkL}%)`
              const wash=(a)=>`hsl(${hue} ${sat}% ${dark?55:45}% / ${a}%)`
              return(
                <span key={i} style={{display:"flex",alignItems:"center",gap:"0.25rem"}}>
                  {i>0&&<span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
                    color:pal.ink2,opacity:0.5}}>×</span>}
                  <motion.div key={`${n}-${i}`}
                    initial={{y:-12,opacity:0}} animate={{y:0,opacity:1}}
                    transition={{delay:i*0.06,type:"spring",stiffness:300,damping:22}}
                    style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
                      fontWeight:700,color:ink,
                      background:wash(dark?13:8),
                      padding:"0.2rem 0.5rem",borderRadius:6,
                      border:`1.5px solid ${wash(25)}`,
                      minWidth:28,textAlign:"center"}}>
                    {v}
                  </motion.div>
                </span>
              )
            })}
            <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
              color:pal.ink2,margin:"0 0.15rem"}}>=</span>
            <motion.div key={`eq-${fval}`}
              initial={{scale:1.35,opacity:0}} animate={{scale:1,opacity:1}}
              transition={{delay:steps.length*0.06+0.05,type:"spring",stiffness:280,damping:18}}
              style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",
                fontWeight:700,color:pal.violT,
                background:dark?"rgba(96,48,192,0.2)":"rgba(96,48,192,0.1)",
                padding:"0.25rem 0.6rem",borderRadius:6,
                border:`2px solid ${pal.viol}50`,
                boxShadow:`0 0 12px ${pal.viol}30`}}>
              {fval.toLocaleString(tr("en-GB", "it-IT"))}
            </motion.div>
          </div>
        </div>

        {/* Slider. THE NUMBER USED TO BE PRINTED THREE TIMES on this row:
            once as the "n =" label's companion on the right, once in the
            control, and once more in the chain below. It rides in the
            knob now, which is where the thumb is, and the breathing ring
            the row used to draw around the whole bar is gone because the
            control carries the number itself. */}
        <div style={{display:"flex",alignItems:"center",gap:"0.8rem",marginBottom:"0.6rem"}}>
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",fontWeight:800,
            color:pal.violT,flexShrink:0,width:24,textAlign:"center"}}>n</span>
          <div style={{flex:1,minWidth:0}}>
            <RangeSlider value={n} min={1} max={8} step={1}
              ariaLabel={tr("n, how many there are to choose from", "n, quanti ce ne sono tra cui scegliere")} valueText={`n = ${n}`}
              onChange={v=>{setN(v);setSlid(true)}} color={pal.viol} dark={dark}/>
          </div>
        </div>

        {/* Growth bar, logarithmic so small values stay visible. */}
        <div style={{marginBottom:"0.7rem"}}>
          <div style={{display:"flex",justifyContent:"space-between",
            fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
            color:pal.ink2,marginBottom:"0.3rem"}}>
            <span>{n}! = {fval.toLocaleString(tr("en-GB", "it-IT"))}</span>
            <span style={{color:TXT(n>=7?pal.viol:pal.ink2, dark)}}>
              {n<=2?tr("just getting started", "si comincia appena"):n<=4?tr("growing fast", "cresce in fretta"):n<=6?tr("already enormous", "già enorme"):tr("feel the explosion", "senti l'esplosione")}
            </span>
          </div>
          <div style={{height:10,borderRadius:6,
            background:dark?"rgba(255,255,255,0.07)":"rgba(0,0,0,0.06)",
            overflow:"hidden"}}>
            <motion.div
              animate={{
                width:`${Math.max(3, Math.log(fval+1)/Math.log(40321)*100)}%`,
                background:n<=2?pal.sage:n<=4?pal.warm:n<=6?`hsl(30,80%,50%)`:pal.viol
              }}
              transition={{type:"spring",stiffness:90,damping:18}}
              style={{height:"100%",borderRadius:6}}/>
          </div>
          {/* Scale markers */}
          <div style={{display:"flex",justifyContent:"space-between",
            fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
            color:axisLabel(dark),marginTop:"0.2rem"}}>
            {/* Eight evenly spaced ticks with only the two ends named.
                The row used to map over the eight factorial VALUES and
                print none of them, which reads as a labelled scale. */}
            {["1!","","","","","","","8!"].map((t,i)=>(
              <span key={i}>{t}</span>
            ))}
          </div>
        </div>

        {/* THERE USED TO BE A "CHANGE / WATCH / IT PROVES" GRID HERE, and on
            this slide of all of them it did the most damage: the chain of
            factors is the whole discovery, and the grid announced it before
            the slider had been touched. See the note on Upshot. */}

        {/* Context sentence: one vivid line per n. */}
        <motion.div key={n} initial={{opacity:0,x:6}} animate={{opacity:1,x:0}}
          transition={{duration:0.2}}
          style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
            color:pal.ink,lineHeight:1.6,
            padding:"0.55rem 0.8rem",borderRadius:9,
            background:dark?"rgba(96,48,192,0.11)":"rgba(96,48,192,0.11)",
            borderLeft:`3px solid ${pal.viol}60`}}>
          {n===1&&tr("One runner, one outcome. Where everything starts.", "Un corridore, un risultato. Dove comincia tutto.")}
          {n===2&&tr("Alice then Bob, or Bob then Alice. Just 2 ways.", "Alice poi Bob, o Bob poi Alice. Solo 2 modi.")}
          {n===3&&tr("6 orderings. You could still list them in a minute.", "6 ordinamenti. Potresti ancora elencarli in un minuto.")}
          {n===4&&tr("24 orderings. Listing them already feels like work.", "24 ordinamenti. Elencarli sembra già un lavoro.")}
          {n===5&&tr("120 orderings: two full minutes at one a second.", "120 ordinamenti: due minuti interi a uno al secondo.")}
          {n===6&&tr("720. Twelve minutes of writing, and it is only six runners.", "720. Dodici minuti di scrittura, e sono solo sei corridori.")}
          {n===7&&tr("5,040. Nearly an hour and a half. Nobody lists these, they calculate.", "5.040. Quasi un'ora e mezza. Nessuno li elenca, si calcolano.")}
          {n===8&&tr("40,320. Eleven hours of writing, or two characters.", "40.320. Undici ore di scrittura, o due caratteri.")}
        </motion.div>

      </div>
    </div>

    <Upshot dark={dark} accent={pal.viol} label={tr("why the chain falls away", "perché la catena scende")}>
      {/* "That falling chain is the whole of a factorial" closed this, and
          the card under it already explains the fall: "the factors step
          down because a thing already placed cannot be placed again". */}
      {/* THE CHAPTER CALLS IT THE MULTIPLICATION PRINCIPLE, once, on the
          slide that teaches it, and this was the only place that called it
          the product rule. Two names for one thing inside one chapter is
          already a cost; and "the product rule" is the name a different
          rule carries in Derivatives, so a reader who meets both ends up
          with one phrase pointing at two unrelated things. The chapter's
          own name for it, every time. */}{tr(<>
      Nothing new is happening here. It is the multiplication principle again, one stage per
      place in the line, with each stage{" "}</>, <>Qui non succede niente di nuovo. È di nuovo il principio di moltiplicazione, una fase per ogni posto nella fila, con ogni fase{" "}</>)}
      <Hi dark={dark} accent={pal.viol}>{tr(<>one option shorter</>, <>con un'opzione in meno</>)}</Hi>{tr(<> than the one before it.
    </>, <> di quella prima.</>)}</Upshot>


    {/* Playground label. The definition is the hero line and its meaning
        the one supporting sentence, with no "what you just explored"
        throat clearing and no closing flourish. */}
    <div style={{marginBottom:"0.9rem",padding:"0.8rem 1rem",borderRadius:12,textAlign:"center",
      background:dark?"rgba(255,255,255,0.03)":"rgba(0,0,0,0.03)",
      border:`1px solid ${dark?"rgba(255,255,255,0.08)":"rgba(0,0,0,0.07)"}`}}>
      <div className="kaus-nowrap-wide" style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.6rem,7.9vw,2.3rem)",fontWeight:700,
        color:pal.violT,letterSpacing:"-0.02em",lineHeight:1.2}}>
        n! = n × (n−1) × … × 1
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
        lineHeight:1.65,marginTop:"0.5rem",fontWeight:600}}>{tr(<>
        The number of ways to arrange n distinct things in a line.
      </>, <>Il numero di modi di disporre n cose distinte in fila.</>)}</div>
      {/* A student's notes need two things beyond what n! counts: why the
          factors step down, and what the symbol buys later. Without the
          second, the dictionary below looks like six unrelated formulas
          instead of one factorial used five ways. */}
      <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.7,marginTop:"0.45rem"}}>{tr(<>
        The factors step down because a thing already placed{" "}
        <b style={{color:pal.violT,fontWeight:800}}>cannot be placed again</b>.
      </>, <>I fattori scendono perché una cosa già messa <b style={{color:pal.violT,fontWeight:800}}>non si può mettere di nuovo</b>.</>)}</div>
      <div style={{marginTop:"0.75rem",paddingTop:"0.7rem",
        borderTop:`1px solid ${pal.viol}33`,fontSize:"1.3rem",color:pal.ink,lineHeight:1.7,textAlign:"left"}}>
        {tr(<><b style={{color:pal.violT,fontWeight:800}}>Reach for it</b> whenever a
        problem says “in order”, “in a row”, “ranked” or “shuffled”. And it is
        rarely the final answer on its own: far more often a factorial is the thing you{" "}
        <i>divide by</i>, to cancel an order you never wanted counted in the first place.
      </>, <><b style={{color:pal.violT,fontWeight:800}}>Usalo</b> ogni volta che un problema dice “in ordine”, “in fila”, “in classifica” o “mescolato”. E raramente è la risposta finale da solo: molto più spesso un fattoriale è la cosa per cui <i>dividi</i>, per cancellare un ordine che non volevi contare fin dall'inizio.</>)}</div>
    </div>

    {/* 0! = 1 is forced, not a convention, and the forcing argument is
        short enough to show. It matters immediately: P(n,n) = n!/0! is
        only n! because of this.

        THE ARGUMENT USED TO BE THREE CHIPS ON A WRAPPING ROW with arrows
        between them, which on a phone wrapped to three stacked chips and
        put the arrows down the left margin pointing at nothing, and then a
        nine-line paragraph underneath carrying three separate ideas in one
        breath: the forcing, the English reading, and what it buys you
        later. A derivation is the one thing in a module that should look
        like a derivation, so it is a column now, one line per step, with
        the step named beside it and the conclusion filled in gold; and the
        three ideas in the paragraph are three things on the page instead
        of one.

        AND IT IS THE SLIDE'S OWN COLOUR. The whole panel was built in
        gold, on a violet slide, next to a violet factorial visualiser and
        above a violet question. Gold is used in this module for the thing
        the reader is being asked to act on, a cell to add or a parent to
        read off, and this panel asks for nothing: it is the chapter's own
        accent that belongs on it. */}
    <div className="kaus-cardx" style={{marginBottom:"0.9rem",borderRadius:16,padding:"1.1rem 1.1rem 1.2rem",
      border:`2px solid ${pal.viol}`,background:dark?`${pal.viol}14`:`${pal.viol}0b`}}>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.34rem,4.6vw,1.5rem)",
        fontWeight:800,color:pal.ink,lineHeight:1.32,marginBottom:"0.85rem"}}>
        {/* "0! = 1" is three symbols making one claim and it was breaking
            across two lines mid-claim. */}{tr(<>
        Nobody decided that <span className="kaus-nowrap" style={{color:pal.violT}}>0! = 1</span>. It was forced.
      </>, <>Nessuno ha deciso che <span className="kaus-nowrap" style={{color:pal.violT}}>0! = 1</span>. È stato imposto.</>)}</div>
      <div style={{display:"flex",flexDirection:"column",alignItems:"stretch",gap:0,
        marginBottom:"0.9rem"}}>
        {[
          {t:"n! = n × (n−1)!", why:tr("the rule", "la regola")},
          {t:"1! = 1 × 0!",        why:<>at <Sym>n</Sym> = 1</>},
          {t:"0! = 1",              why:tr("forced", "imposto")},
        ].map(({t,why},i)=>(
          <div key={i}>
            {i>0&&<div aria-hidden="true" style={{display:"flex",justifyContent:"center",
              color:`${pal.viol}aa`,fontSize:"1.12rem",lineHeight:1,padding:"0.3rem 0"}}>↓</div>}
            <div style={{display:"flex",alignItems:"center",gap:"0.7rem",
              padding:"0.55rem 0.85rem",borderRadius:12,
              background:i===2?pal.violF:pal.card,
              border:`1.5px solid ${i===2?pal.violF:pal.bdr}`,
              boxShadow:i===2?`0 6px 20px ${pal.viol}44`:"none"}}>
              <span style={{flex:1,minWidth:0,fontFamily:"'DM Mono',monospace",
                fontSize:"clamp(1.18rem,4.4vw,1.34rem)",fontWeight:i===2?800:700,
                color:i===2?"#fff":pal.ink}}>{t}</span>
              <span style={{flexShrink:0,fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
                fontWeight:700,letterSpacing:"0.1em",textTransform:"uppercase",
                color:i===2?"rgba(255,255,255,0.9)":pal.ink2}}>{why}</span>
            </div>
          </div>
        ))}
      </div>
      <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.65,marginBottom:"0.8rem"}}>{tr(<>
        The recurrence already held for every other n. At n = 1 it leaves 0! no room.
      </>, <>La ricorrenza valeva già per ogni altro n. Con n = 1 non lascia a 0! nessuno spazio.</>)}</div>
      {/* The English reading, which is the sentence people actually
          remember, stands on its own instead of being the middle clause of
          a paragraph. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:600,
        color:pal.ink,lineHeight:1.5,paddingLeft:"0.8rem",
        borderLeft:`4px solid ${pal.viol}`,marginBottom:"0.9rem"}}>{tr(<>
        And it reads correctly in English: there is exactly{" "}
        <span style={{color:pal.violT,fontWeight:800}}>one</span> way to arrange nothing,
        namely do nothing.
      </>, <>E si legge bene anche in italiano: c'è esattamente <span style={{color:pal.violT,fontWeight:800}}>un</span> modo di disporre il niente, cioè non fare niente.</>)}</div>
      {/* What it buys, as the two identities themselves rather than as a
          sentence describing them. */}
      {/* A full line, not a fragment finished by the pills under it. The
          two C pills went with it: C(n,k) has not been defined at this
          point in the chapter. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,
        color:pal.ink,lineHeight:1.6,marginBottom:"0.45rem"}}>{tr(<>
        That one convention is what keeps the formulas from needing a special case:
      </>, <>Quella sola convenzione è quello che evita alle formule di aver bisogno di un caso speciale:</>)}</div>
      <div style={{display:"flex",flexWrap:"wrap",gap:"0.45rem"}}>
        {["P(n,n) = n! / 0! = n!"].map(t=>(
          <span key={t} style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
            fontWeight:700,color:TXT(pal.viol, dark),padding:"0.3rem 0.65rem",
            borderRadius:999,background:dark?`${pal.viol}1e`:`${pal.viol}14`,
            border:`1.5px solid ${pal.viol}55`}}>{t}</span>
        ))}
      </div>
    </div>

    {/* The counting map stood here. It is at the foot of the
        stars-and-bars slide now; see CountingMap for why. */}

    </>
    {/* Nothing below the runners until the runners have been moved. The
        falling chain is the thing being named, and it is not visible until
        the slider has produced it at least once. */}
    {!slid&&<StillToDo dark={dark} title={tr("The runner count has not moved yet.", "Il numero di corridori non si è ancora mosso.")}>{tr(<>
      The dial is further up this slide. Push n past six and watch the chain gain a factor each
      time. The rest of the slide opens once it has moved.
    </>, <>La manopola è più su in questa slide. Porta n oltre sei e guarda la catena guadagnare un fattore ogni volta. Il resto della slide si apre appena si è mossa.</>)}</StillToDo>}

    {slid&&<motion.div initial={{opacity:0,y:12}} animate={{opacity:1,y:0}}
      transition={{duration:0.4,ease:"easeOut"}}>
    {/* The prompt names what is actually being tested rather than asking
        for 5! as a bare line of arithmetic recall. The three wrong
        options are three real misreadings of the symbol, and the topic
        label says so instead of falling back to "Check the idea". */}
    {/* Flavour "trap": all three distractors are genuine misreadings of the
        symbol rather than arithmetic slips, and 5×4×3 is the answer to the
        question this module asks on the NEXT slide. */}
    {/* The tip names where the chain starts and where it stops. Not all
        four numbers can be reached from a 5: 720 cannot. */}
    <MCQ dark={dark} topic={tr("Reading the symbol", "Leggere il simbolo")} flavour="trap"
      coachTip={tr("Two of these are the 5-chain stopped at different points. The other two are not chains from 5 at all. Sort them into those two piles first.", "Due di queste sono la catena del 5 fermata in punti diversi. Le altre due non sono affatto catene dal 5. Dividile prima in quei due mucchi.")}
      q={<>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.75rem,7.2vw,2.3rem)",fontWeight:800,
          color:pal.violT,lineHeight:1.2,marginBottom:"0.4rem",textAlign:"center"}}>5!</div>
        <div style={{fontSize:"1.3rem",fontWeight:700,color:pal.ink,lineHeight:1.5,textAlign:"center"}}>{tr(<>
          Which chain does this symbol stand for, and where does it{" "}
          <b style={{color:pal.violT}}>stop</b>?
        </>, <>Quale catena rappresenta questo simbolo, e dove si <b style={{color:pal.violT}}>ferma</b>?</>)}</div>
      </>}
      options={[tr("120, from 5×4×3×2×1", "120, da 5×4×3×2×1"),tr("25, from 5²", "25, da 5²"),tr("60, from 5×4×3", "60, da 5×4×3"),tr("720, which is 6!", "720, cioè 6!")]}
      wrongNotes={[
        null,
        tr("Squaring stops after two factors. A factorial runs the chain all the way down to 1, so there are five factors here and not two.", "Il quadrato si ferma dopo due fattori. Un fattoriale porta la catena fino a 1, quindi qui i fattori sono cinque e non due."),
        tr("That chain stopped three steps in. A factorial does not stop while there is anything left to multiply by, so it carries on: × 2 × 1.", "Quella catena si è fermata dopo tre passi. Un fattoriale non si ferma finché c'è ancora qualcosa per cui moltiplicare, quindi continua: × 2 × 1."),
        tr("That is one factor too many. 6! is the chain that starts at 6, and this one starts at 5.", "Questo è un fattore di troppo. 6! è la catena che comincia da 6, e questa comincia da 5."),
      ]}
      correct={0}
      explanation={<>
        <ExFacts dark={dark} accent={pal.viol} items={[
          {term:"5×4×3×2×1", read:<>{tr(<>runs to the end, emptying the set: <strong>120</strong>.</>, <>arriva fino in fondo, svuotando l'insieme: <strong>120</strong>.</>)}</>, color:pal.sageT},
          {term:"5×4×3", read:tr("stops after three, which is a different question: three medals from five runners.", "si ferma dopo tre, che è un'altra domanda: tre medaglie per cinque corridori.")},
          {term:"5²", read:tr("removes nothing, since the same five are reused every time.", "non toglie niente, visto che gli stessi cinque vengono riusati ogni volta.")},
        ]}/>
      </>}
      takeaway={<>{tr(<>A factorial is a chain that empties the set. If your chain still has options left over, you were counting something else.</>, <>Un fattoriale è una catena che svuota l'insieme. Se alla tua catena restano ancora opzioni, stavi contando qualcos'altro.</>)}</>}
      hint={tr("Line the five up and fill one position at a time. At each position ask one thing: how many are still free to stand there? Stop at the position where that question has only one answer left.", "Metti in fila i cinque e riempi una posizione alla volta. A ogni posizione chiediti una cosa: quanti sono ancora liberi di stare lì? Fermati alla posizione in cui quella domanda ha una sola risposta.")}
      wrongNote={tr("The chain runs all the way down to 1, not just a few steps. Multiply 5 by 4 by 3 by 2 by 1 and see what you get.", "La catena arriva fino a 1, non solo per qualche passo. Moltiplica 5 per 4 per 3 per 2 per 1 e guarda che cosa ottieni.")}
      onAnswer={v=>{if(v)setAns(true)}}
    />
    </motion.div>}
    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      {/* The growth fact says what it costs: brute force here is not
          slow, it is permanently impossible, which is the reason the
          whole subject exists. */}
      <div className="kaus-cardx" style={{padding:"1rem 1.1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.11)",
        border:`1.5px solid ${pal.sage}`}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:800,
          color:pal.ink,lineHeight:1.4,marginBottom:"0.35rem"}}>{tr(<>
          n! outruns 2ⁿ, 10ⁿ and every other fixed base, permanently.
        </>, <>n! supera 2ⁿ, 10ⁿ e qualunque altra base fissa, per sempre.</>)}</div>
        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75}}>{tr(<>
          Pick any base you like, 2, 10, a million: past some n, n! is bigger and
          stays bigger, because each new step multiplies by n and the exponential
          only ever multiplies by its one fixed number. 20! already passes{" "}
          <strong>2 × 10<sup>18</sup></strong>, more than the seconds since the Big
          Bang, and that is why there is{" "}
          <b style={{color:pal.sageT,fontWeight:800}}>no computer, ever, that can list
          the cases</b>. Counting the structure is not a shortcut, it is the only
          method there is.
        </>, <>Scegli la base che vuoi, 2, 10, un milione: oltre un certo n, n! è più grande e resta più grande, perché ogni nuovo passo moltiplica per n e l'esponenziale moltiplica sempre e solo per il suo numero fisso. 20! supera già <strong>2 × 10<sup>18</sup></strong>, più dei secondi passati dal Big Bang, ed è per questo che <b style={{color:pal.sageT,fontWeight:800}}>non esiste e non esisterà mai un computer che possa elencare i casi</b>. Contare la struttura non è una scorciatoia, è l'unico metodo che c'è.</>)}</div>
      </div>
      <LevelBadge dark={dark} label={tr("n! = n×(n−1)×…×1 · 0! = 1 is forced, not chosen · n! is usually a divisor, not an answer", "n! = n×(n−1)×…×1 · 0! = 1 è imposto, non scelto · n! di solito è un divisore, non una risposta")}/>
      <Next dark={dark} onClick={next} label={tr("Eight runners, three medals →", "Otto corridori, tre medaglie →")}/>
    </motion.div>}
  </>
}


// -- S3: Permutations (order matters)
function COMB_S3({next,dark}){
  const pal=P(dark)
  const RUNNERS=["Alice","Bob","Carlos","Diana","Eve","Felix","Grace","Hamid"]
  const COLS=["#c04030","#3060c0","#308050","#c08030","#7030c0","#305080","#a04060","#408060"]
  const[podium,setPodium]=useState([null,null,null])
  const[ans,setAns]=useState(null)
  const ok=ans
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",8000)},[])

  const placed=podium.filter(x=>x!==null).length
  // `nextSlot` is the index of the first empty slot, not the COUNT of filled
  // ones. The two part company as soon as the gold slot is freed after all
  // three are filled: the count says 2, so the pulsing pick ring and the
  // "Pick bronze" caption both point at bronze, which is occupied, while the
  // genuinely empty gold slot sits unmarked. The first hole is what the next
  // tap actually fills, so that is what the UI follows.
  const nextSlot=podium.findIndex(x=>x===null)

  function pickRunner(runnerIdx){
    if(podium.includes(runnerIdx))return
    const p=[...podium]
    const slot=p.findIndex(x=>x===null)
    if(slot===-1)return
    p[slot]=runnerIdx
    setPodium(p)
  }
  function removeFromPodium(pos){const p=[...podium];p[pos]=null;setPodium(p)}
  function reset(){setPodium([null,null,null])}



  return<>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}}>
      <div className="kaus-eyebrow" style={{display:"flex",alignItems:"center",gap:"0.55rem",marginBottom:"1.3rem"}}>
        <div style={{width:"20px",height:"3px",borderRadius:"2px",background:pal.viol,flexShrink:0}}/>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700,
          color:pal.violT,textTransform:"uppercase",letterSpacing:"0.1em"}}>{tr(<>
          Permutations: P(n,k)
        </>, <>Disposizioni: P(n,k)</>)}</div>
      </div>

      {/* The shrinking product is the object, so it is the hero. The
          scene survives as the one contrast card that carries the idea,
          the arithmetic is the hero line, and the stage direction is the
          pill, in place of three paragraphs and a closing instruction. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",fontWeight:800,
        letterSpacing:"-0.015em",color:pal.ink,lineHeight:1.25,marginBottom:"0.7rem",textAlign:"center"}}>{tr(<>
        8 runners, 3 medals.<br/>
        <span style={{color:pal.violT}}>Ask the order question first.</span></>, <>8 corridori, 3 medaglie.<br/><span style={{color:pal.violT}}>Fai prima la domanda sull'ordine.</span></>)}
      </div>

      {/* THE THREAD: this slide opens from what the last one left behind. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.24rem,4vw,1.34rem)",
        fontWeight:500,color:pal.ink,lineHeight:1.6,
        marginTop:"0.75rem",marginBottom:"1rem",
        padding:"0.85rem 1rem",borderRadius:14,
        borderLeft:`5px solid ${pal.sand}`,
        background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>{tr(<>
        8! counted the whole finish, all the way down to who came eighth. Nobody hands out eight medals. <b style={{color:pal.sandT,fontWeight:800}}>Stop that falling product early and what is left is exactly the count you wanted.</b></>, <>8! contava tutto l'arrivo, fino a chi è arrivato ottavo. Nessuno dà otto medaglie. <b style={{color:pal.sandT,fontWeight:800}}>Ferma prima quel prodotto che scende e quello che resta è esattamente il conteggio che volevi.</b></>)}
      </div>


      {/* The one claim this slide rests on, drawn rather than described:
          the same two athletes, two different outcomes. */}
      <div style={{display:"grid",gridTemplateColumns:"1fr auto 1fr",gap:"0.5rem",
        alignItems:"center",marginBottom:"0.8rem"}}>
        {[["🥇 Alice","🥈 Bob"],["🥇 Bob","🥈 Alice"]].map((pair,i)=>([
          i===1&&<div key="vs" style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",
            fontWeight:800,color:pal.warmT,textAlign:"center"}}>≠</div>,
          <div key={i} style={{borderRadius:12,padding:"0.6rem 0.5rem",textAlign:"center",
            border:`1.5px solid ${pal.viol}44`,background:dark?`${pal.viol}10`:`${pal.viol}07`}}>
            {/* These two cards are the drawn referent for the slide's one
                claim, that swapping two athletes gives a different
                result, so the names are set no smaller than the sentence
                describing them. */}
            {pair.map(p=>(
              <div key={p} style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",
                fontWeight:700,color:pal.ink,lineHeight:1.6}}>{p}</div>
            ))}
          </div>,
        ]))}
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
        lineHeight:1.75,marginBottom:"0.8rem"}}>{tr(<>
        Same two athletes. Two different afternoons. When position matters, every
        rearrangement is its own thing, and that is a{" "}
        <strong style={{color:pal.violT}}>permutation</strong>.
      </>, <>Gli stessi due atleti. Due pomeriggi diversi. Quando la posizione conta, ogni riordinamento è una cosa a sé, e quella è una <strong style={{color:pal.violT}}>disposizione</strong>.</>)}</div>

      {/* The product used to be finished here, above the podium that
          exists to build it, and 336 then appeared four more times on the
          same slide. The hero says what the three stages are; the podium
          counts them out. */}
      <div style={{textAlign:"center",marginBottom:"0.5rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.75rem,7.2vw,2.3rem)",fontWeight:800,
          letterSpacing:"-0.02em",color:pal.ink,lineHeight:1.2}}>
          8 × 7 × 6
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink2,
          marginTop:"0.35rem",lineHeight:1.6}}>{tr(<>
          8 for gold, then 7 left for silver, then 6 for bronze.
        </>, <>8 per l'oro, poi 7 rimasti per l'argento, poi 6 per il bronzo.</>)}</div>
      </div>

      <div style={{textAlign:"center",marginBottom:"1rem"}}>
        <span style={{display:"inline-flex",alignItems:"center",gap:"0.5rem",
          fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
          letterSpacing:"0.08em",textTransform:"uppercase",color:pal.violT,
          background:dark?`${pal.viol}22`:`${pal.viol}12`,border:`1.5px solid ${pal.viol}`,
          borderRadius:20,padding:"0.42rem 1rem"}}>
          <motion.span animate={{y:[0,4,0]}} transition={{duration:1.5,repeat:Infinity,ease:"easeInOut"}}
            style={{display:"inline-block"}}>↓</motion.span>{tr(<>
          Fill the podium
        </>, <>Riempi il podio</>)}</span>
      </div>
    </motion.div>

    {/* A route from the podium on. The playground, the formula and the
        two forms used to stand in one column with the question under them,
        which is three screens of scrolling before the first question and no
        way to tell where you are in it. */}
    {/* NOTHING BELOW THE PODIUM UNTIL THE PODIUM IS FULL. The formula and
        the two ways of writing it are read off the shrinking product the
        podium prints, and the question underneath them asks about three
        named places; a reader who has filled no slot has seen none of
        that happen. */}
    {/* ONE COLUMN. The podium, the formula it produces and the two ways of
        writing that formula are one argument, and the second and third are
        only readable with the shrinking product still above them. */}
    <>
    {/* Podium playground */}
    <div style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",
      border:`2px solid ${pal.viol}55`,
      boxShadow:dark?`0 8px 32px ${pal.viol}22`:`0 6px 24px ${pal.viol}12`}}>

      <div style={{background:dark?"linear-gradient(135deg,#1a0e30,#2a1848)":"linear-gradient(135deg,#3a1890,#6030c0)",
        padding:"0.7rem 1.2rem",display:"flex",flexWrap:"wrap",gap:"0.15rem 0.85rem",justifyContent:"space-between",alignItems:"center"}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",
          color:"rgba(255,255,255,0.72)"}}>{tr(<>8 runners · 3 medals</>, <>8 corridori · 3 medaglie</>)}</div>
        <motion.div key={`${placed}-${nextSlot}`} initial={{scale:1.25,opacity:0}} animate={{scale:1,opacity:1}}
          style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",color:"#fff",fontWeight:700}}>
          {nextSlot===-1?tr("podium set ✓", "podio completo ✓"):
           tr(`${8-placed} left for ${["gold","silver","bronze"][nextSlot]}`, `${8-placed} rimasti per ${["l'oro","l'argento","il bronzo"][nextSlot]}`)}
        </motion.div>
      </div>

      <div style={{padding:"0.75rem 0.85rem",background:dark?"#0e0818":"#f8f4ff"}}>

        {/* Three medal columns, each showing the pool of available
            runners. */}
        <div style={{display:"flex",gap:"0.5rem",marginBottom:"0.5rem"}}>
          {[
            {pos:0,label:tr("🥇 GOLD", "🥇 ORO"),  col:"#c8a020"},
            {pos:1,label:tr("🥈 SILVER", "🥈 ARGENTO"),col:"#909090"},
            {pos:2,label:tr("🥉 BRONZE", "🥉 BRONZO"),col:"#a06030"},
          ].map(({pos,label,col})=>{
            const filled=podium[pos]!==null
            const isNext=nextSlot===pos
            // A runner standing in ANY other slot is out of this slot's
            // pool, wherever that slot sits. Counting only runners not
            // placed in an EARLIER slot gives 8, 7, 6 while the podium fills
            // left to right and then claims 8 runners are available for gold
            // with two of them visibly on the podium. This reading gives the
            // same 8, 7, 6 going forwards and is honest in every state.
            const availableHere=RUNNERS.map((_,i)=>i)
              .filter(i=>!podium.some((x,j)=>x===i&&j!==pos))
            const choiceCount=availableHere.length

            return<div key={pos} style={{flex:1,display:"flex",flexDirection:"column",
              alignItems:"stretch",gap:"0.3rem"}}>
              {/* Medal label */}
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
                color:TXT(col, dark),fontWeight:700,textAlign:"center"}}>{label}</div>

              {/* Slot */}
              {/* A SLOT YOU CAN ONLY EMPTY WITH A MOUSE. The runners go onto
                  the podium with buttons, so a keyboard can fill it; taking
                  one back off was a bare onClick, which means a wrong
                  placement was permanent for anybody not using a pointer.
                  It is a button when it holds something and nothing at all
                  when it is empty. */}
              <motion.div layout
                role={filled?"button":undefined} tabIndex={filled?0:undefined}
                aria-label={filled?tr(`Take the runner back off the ${label} slot`, `Togli il corridore dal posto ${label}`):undefined}
                onKeyDown={filled?(e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();e.stopPropagation();removeFromPodium(pos)}}):undefined}
                onClick={()=>filled&&removeFromPodium(pos)}
                style={{height:68,borderRadius:12,
                  border:`2px ${filled?"solid":"dashed"} ${filled?COLS[podium[pos]]:col}${filled?"":"55"}`,
                  background:filled?`${COLS[podium[pos]]}22`:(isNext?`${col}08`:"transparent"),
                  display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",
                  cursor:filled?"pointer":"default",transition:"all 0.25s"}}>
                {filled?<>
                  <motion.div initial={{scale:0}} animate={{scale:1}}
                    transition={{type:"spring",stiffness:400,damping:20}}
                    style={{width:20,height:20,borderRadius:"50%",
                      background:COLS[podium[pos]],marginBottom:"0.2rem"}}/>
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",
                    color:TXT(COLS[podium[pos]], dark),fontWeight:700}}>
                    {RUNNERS[podium[pos]].split(" ")[0]}
                  </div>
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
                    color:pal.ink2,marginTop:"0.1rem"}}>{tr(<>tap to remove</>, <>tocca per togliere</>)}</div>
                </>:<motion.div
                  animate={isNext?{scale:[1,1.12,1]}:{}}
                  transition={{duration:1.4,repeat:Infinity,ease:"easeInOut"}}
                  // "waiting" is the slot telling you it is not its turn,
                  // and at 0.35 of the medal's own hue it read 1.66:1. The
                  // slot that IS next keeps the hue and the pulse; the ones
                  // behind it take the off-state grey at full strength.
                  style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700,
                  color:isNext?TXT(col, dark):mutedText(dark),textAlign:"center",lineHeight:1.4}}>
                  {isNext?tr("← pick", "← scegli"):tr("waiting", "in attesa")}
                </motion.div>}
              </motion.div>

              {/* Choice counter: the key animation. */}
              <div style={{textAlign:"center",padding:"0.2rem 0",
                borderRadius:6,
                background:filled?(dark?"rgba(0,0,0,0.15)":"rgba(0,0,0,0.05)"):`${col}${isNext?"18":"08"}`,
                border:`1px solid ${col}${isNext?"40":"18"}`,
                transition:"all 0.3s"}}>
                <motion.div key={choiceCount}
                  initial={{scale:1.5,color:"#ffffff"}} animate={{scale:1,color:TXT(filled?pal.ink2:col, dark)}}
                  transition={{type:"spring",stiffness:300,damping:20}}
                  style={{fontFamily:"'DM Mono',monospace",fontWeight:800,
                    fontSize:filled?"1rem":"1.7rem",
                    textDecoration:filled?"line-through":"none"}}>
                  {filled?"1":choiceCount}
                </motion.div>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
                  color:filled?mutedText(dark):TXT(col, dark),marginTop:"0.05rem"}}>
                  {filled?tr("chosen", "scelto"):isNext?tr("choices", "scelte"):
                   pos>nextSlot?tr("will shrink", "si ridurrà"):tr("choices", "scelte")}
                </div>
              </div>

              {/* Mini runner dots, visible for the next slot to fill. */}
              {isNext&&!filled&&<div style={{display:"flex",flexWrap:"wrap",
                gap:6,justifyContent:"center",padding:"0.2rem 0"}}>
                {availableHere.map(i=>(
                  // A COLOURED DOT WITH A TAB STOP AND NO WAY TO PRESS IT.
                  // These carry a tab stop, so a keyboard reader lands on
                  // each of the eight and finds nothing: no name, no role,
                  // and no key that does what the tap does. The runner's
                  // name is the one thing the colour is standing in for, so
                  // that is what it says now.
                  // A 24px DOT IS A 24px TARGET, and the floor is 44. The
                  // dot keeps the size it needs to sit in this row; the
                  // pressable box around it is 44 square with a negative
                  // margin, so the row is laid out exactly as before and a
                  // finger no longer has to be surgical. Same treatment the
                  // speaker controls got.
                  <motion.button key={i} type="button"
                    initial={{scale:0,opacity:0}} animate={{scale:1,opacity:1}}
                    whileHover={{scale:1.15}} whileTap={{scale:0.9}}
                    transition={{delay:i*0.03,type:"spring",stiffness:400}}
                    aria-label={tr(`Put ${RUNNERS[i]} on the podium`, `Metti ${RUNNERS[i]} sul podio`)}
                    style={{width:44,height:44,margin:-10,padding:0,border:"none",
                      background:"none",cursor:"pointer",borderRadius:"50%",
                      display:"inline-flex",alignItems:"center",justifyContent:"center",
                      flexShrink:0}}
                    onClick={()=>pickRunner(i)}>
                    <span aria-hidden="true" style={{width:24,height:24,borderRadius:"50%",
                      background:COLS[i],display:"block"}}/>
                  </motion.button>
                ))}
              </div>}

            </div>
          })}
        </div>

        {/* Multiplication row */}
        <div style={{display:"flex",alignItems:"center",gap:"0.4rem",justifyContent:"center",
          padding:"0.5rem 0",borderTop:`1px solid ${pal.viol}18`,
          fontFamily:"'DM Mono',monospace",fontWeight:700}}>
          {[8,7,6].map((ch,i)=>(
            <span key={i} style={{display:"flex",alignItems:"center",gap:"0.35rem"}}>
              {i>0&&<span style={{fontSize:"1.12rem",color:pal.ink2,fontWeight:400}}>×</span>}
              <motion.div key={podium[i]!==null?"filled":"empty"}
                initial={{scale:1.3}} animate={{scale:1}}
                style={{fontFamily:"'DM Mono',monospace",
                  fontSize:podium[i]!==null?"1.2rem":"2rem",
                  color:TXT(podium[i]!==null?pal.ink2:pal.viol, dark),
                  fontWeight:700,
                  textDecoration:podium[i]!==null?"line-through":"none",
                  transition:"all 0.3s"}}>
                {ch}
              </motion.div>
            </span>
          ))}
          {/* The total waits for a full podium. Printed from the start it
              is the answer to the thing the podium is for, and it made the
              header's own counter a question mark over its own answer. */}
          <span style={{fontSize:"1.3rem",color:pal.ink2,fontWeight:400}}>=</span>
          <span style={{fontSize:"clamp(1.75rem,7.2vw,2.3rem)",color:pal.violT,fontWeight:800}}>
            {nextSlot===-1?"336":"?"}</span>
        </div>

        {/* THERE USED TO BE A "CHANGE / WATCH / IT PROVES" GRID HERE. See the
            note on Upshot: the claim it gave away, that the counter falls by
            exactly one each time, is below the podium now, after the reader
            has filled it and seen the counter fall. */}
      </div>

      {/* Runner picker: full names. */}
      <div style={{padding:"0.6rem 0.9rem 0.75rem",
        background:dark?"rgba(0,0,0,0.18)":"rgba(0,0,0,0.04)",
        borderTop:`1px solid ${pal.viol}18`}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700,
          color:pal.ink2,marginBottom:"0.42rem"}}>
          {nextSlot===-1?tr("Podium set. Tap a slot to free it.", "Podio completo. Tocca un posto per liberarlo."):
           tr(`Pick ${["gold 🥇","silver 🥈","bronze 🥉"][nextSlot]}`, `Scegli ${["l'oro 🥇","l'argento 🥈","il bronzo 🥉"][nextSlot]}`)}
        </div>
        <div style={{display:"flex",flexWrap:"wrap",gap:"0.35rem"}}>
          {RUNNERS.map((name,i)=>{
            const isPlaced=podium.includes(i)
            return<motion.button key={i}
              layout
              whileHover={!isPlaced&&placed<3?{scale:1.06,y:-2}:{}}
              whileTap={!isPlaced&&placed<3?{scale:0.95}:{}}
              onClick={()=>!isPlaced&&placed<3&&pickRunner(i)}
              initial={false}
              animate={{
                opacity:isPlaced?0.28:1,
                scale:isPlaced?0.9:1,
              }}
              transition={{type:"spring",stiffness:300,damping:20}}
              style={{display:"flex",alignItems:"center",gap:"0.38rem",
                minHeight:44,
                padding:"0.32rem 0.7rem",borderRadius:6,border:"none",
                background:isPlaced?`${COLS[i]}10`:`${COLS[i]}20`,
                cursor:isPlaced||placed>=3?"default":"pointer"}}>
              <motion.div
                animate={{scale:isPlaced?0.7:1}}
                style={{width:10,height:10,borderRadius:"50%",
                  background:COLS[i],flexShrink:0}}/>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",
                color:TXT(COLS[i], dark),fontWeight:700,
                textDecoration:isPlaced?"line-through":"none"}}>
                {name.split(" ")[0]}
              </span>
            </motion.button>
          })}
        </div>
        {placed>0&&<motion.button initial={{opacity:0,y:4}} animate={{opacity:1,y:0}}
          whileHover={{scale:1.05,borderColor:pal.viol,color:pal.violT}} whileTap={{scale:0.95}}
          onClick={reset}
          style={{marginTop:"0.45rem",background:"none",
            border:`1px solid ${pal.viol}33`,borderRadius:6,
            padding:"0.22rem 0.65rem",cursor:"pointer",
            fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",color:pal.ink2}}>{tr(<>
          reset
        </>, <>azzera</>)}</motion.button>}
      </div>
    </div>

    <Upshot dark={dark} accent={pal.viol} label={tr("why it reads 8 × 7 × 6", "perché si legge 8 × 7 × 6")}>{tr(<>
      Place a name and it costs the next step exactly one choice, never two,
      because only that one runner leaves the pool. Which is why the product
      reads{" "}</>, <>Metti un nome e costa al passo successivo esattamente una scelta, mai due, perché lascia il gruppo solo quel corridore. Ed è per questo che il prodotto si legge{" "}</>)}<Hi dark={dark} accent={pal.viol}>8 × 7 × 6</Hi>{tr(<> and not
      8 × 8 × 8.
    </>, <> e non 8 × 8 × 8.</>)}</Upshot>

    {/* UNGATED. The definition of P(n,k), its anatomy, the 8!/5!
        verification and the two-jobs card used to wait until three runners
        had been placed, so at rest the slide ended at the Upshot with the
        formula it exists to teach nowhere on the page. The playground is
        still the place the product is FELT; it is not the price of reading
        the slide. */}
    <>
    {/* Formula anatomy */}
    <div style={{borderRadius:12,overflow:"hidden",marginBottom:"0.9rem",
      border:`1.5px solid ${pal.viol}35`}}>
      {/* The slide's load-bearing formula is the hero, and it carries the
          line a student actually needs, which is when to reach for it. At
          1.05rem monospace in a header strip it sits smaller than the
          captions under it. */}
      <div className="kaus-cardx" style={{background:dark?"rgba(96,48,192,0.14)":"rgba(96,48,192,0.11)",
        padding:"0.9rem 1.1rem",borderBottom:`1px solid ${pal.viol}20`,textAlign:"center"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.75rem,7.2vw,2.3rem)",letterSpacing:"-0.02em",
          color:pal.violT,fontWeight:800,lineHeight:1.2}}>
          P(n,k) = n! / (n−k)!
        </div>
        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.65,marginTop:"0.45rem",textAlign:"left"}}>
          {tr(<><b style={{color:pal.violT,fontWeight:800}}>Reach for it</b> when you take
          k things out of n and the <i>positions</i> they land in are part of the
          answer: podiums, rankings, passwords with no repeats, seating a row.
        </>, <><b style={{color:pal.violT,fontWeight:800}}>Usala</b> quando prendi k cose su n e le <i>posizioni</i> in cui finiscono fanno parte della risposta: podi, classifiche, password senza ripetizioni, far sedere una fila.</>)}</div>
      </div>
      {/* Visual fraction breakdown */}
      {/* Two rows, not one: the fraction, numerator over denominator, on
          one line, its value on the next under a centred equals, with
          real spaces in the product so it can wrap. All five pieces in
          one nowrap flex row push past the card's right edge, because the
          shrinking product alone, set in monospace with no breakable
          character in it, is wider than a phone. The three glosses sit at
          a readable size rather than 0.95rem at opacity 0.85.

          The denominator takes pal.warmT rather than a hard-coded
          #a05010, which comes out at 3.2:1 on the dark background and
          fails outright at the larger gloss size; pal.warmT is the same
          orange chosen per theme and clears 5:1. */}
      <div className="kaus-cardx" style={{padding:"0.85rem 1.1rem",borderBottom:`1px solid ${pal.viol}15`}}>
        <div style={{display:"flex",alignItems:"flex-start",gap:"0.75rem",
          justifyContent:"center",flexWrap:"wrap",marginBottom:"0.4rem"}}>
          {/* Numerator */}
          <div style={{textAlign:"center"}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.5rem",
              color:pal.violT,fontWeight:800,lineHeight:1.2}}>n!</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.12rem",
              color:pal.violT,fontStyle:"italic",lineHeight:1.35}}>{tr(<>all arrangements</>, <>tutte le disposizioni</>)}</div>
          </div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.5rem",
            color:pal.ink2,lineHeight:1.2}}>÷</div>
          {/* Denominator */}
          <div style={{textAlign:"center"}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.5rem",
              color:pal.warmT,fontWeight:800,lineHeight:1.2}}>(n−k)!</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.12rem",
              color:pal.warmT,fontStyle:"italic",lineHeight:1.35}}>{tr(<>unchosen runners</>, <>corridori non scelti</>)}</div>
          </div>
        </div>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",
          color:pal.ink2,textAlign:"center",lineHeight:1.2,marginBottom:"0.15rem"}}>=</div>
        {/* Result */}
        <div style={{textAlign:"center",marginBottom:"0.7rem"}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",
            color:pal.sageT,fontWeight:800,lineHeight:1.3,wordBreak:"break-word"}}>
            n × (n−1) × … × (n−k+1)
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.12rem",
            color:pal.sageT,fontStyle:"italic",lineHeight:1.35}}>{tr(<>k shrinking choices</>, <>k scelte che si riducono</>)}</div>
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
          color:pal.ink,lineHeight:1.8}}>
          {/* The row directly above is labelled "all arrangements",
              "unchosen runners" and "k shrinking choices", so the first
              two sentences here were those labels read aloud. The line
              that was doing work is the one tying the quotient back to
              the podium. */}{tr(<>
          Dividing by <strong style={{color:pal.warmT}}>(n−k)!</strong> erases the orderings
          of the runners you never picked, and what is left is exactly the shrinking product
          the podium above counted out: <strong style={{color:pal.sageT}}>8 × 7 × 6</strong>.
        </>, <>Dividere per <strong style={{color:pal.warmT}}>(n−k)!</strong> cancella gli ordinamenti dei corridori che non hai mai scelto, e quello che resta è esattamente il prodotto che scende contato dal podio qui sopra: <strong style={{color:pal.sageT}}>8 × 7 × 6</strong>.</>)}</div>
      </div>
      {/* Concrete verification */}
      <div style={{padding:"0.75rem 1.1rem",
        background:dark?"rgba(0,0,0,0.1)":"rgba(96,48,192,0.04)"}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,
          color:pal.ink2,marginBottom:"0.3rem",letterSpacing:"0.04em"}}>
          {tr("VERIFY WITH P(8,3):", "VERIFICA CON P(8,3):")}
        </div>
        {/* IT HAS TO BE A TRUE SENTENCE READ LEFT TO RIGHT. This line
            was "8! = 40,320 ÷ 5! = 120 = 336", four clauses meant to be
            read as two labelled values either side of a division sign
            and a result. Read the way anyone reads a line of mono type,
            it says that 40,320 divided by 5! is 120 and that 120 is 336,
            which is two false statements in a chapter about being exact.
            The same three numbers, as one chain that is true at every
            equals sign. */}
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"clamp(1.2rem,4.6vw,1.5rem)",
          fontWeight:700,color:pal.violT,lineHeight:1.7}}>
          8! / 5!{"  "}
          <span style={{color:pal.ink2}}>=</span>{"  "}
          {tr("40,320", "40.320")} / 120{"  "}
          <span style={{color:pal.ink2}}>=</span>{"  "}
          <span style={{color:pal.sageT,fontWeight:700}}>336</span>
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
          color:pal.ink,lineHeight:1.75,marginTop:"0.35rem"}}>
          {/* The paragraph above this card already says that n! counts
              every ordering and that dividing by (n−k)! erases the ones
              nobody sees. This card is the CHECK, so it keeps the one thing
              only the numbers can say: which of them is the 120. */}{tr(<>
          The <strong style={{color:pal.sageT}}>120</strong> is the five non-medallists
          rearranging among themselves, which no podium can tell apart.
        </>, <>Il <strong style={{color:pal.sageT}}>120</strong> sono i cinque senza medaglia che si riordinano tra loro, cosa che nessun podio sa distinguere.</>)}</div>
      </div>
    </div>

    {/* Which form is for which job. Nobody who counts for a living writes
        the factorial form to compute, because grinding 8! divided by 5!
        by hand is slower, uglier and overflows a calculator long before
        the answer does; they write it to cancel things in algebra. This
        is also the first cash-in on the spine set up by the intro slide:
        the product divided by a distinction refused. */}
    <div className="kaus-cardx" style={{borderRadius:16,padding:"1.05rem 1.15rem",marginBottom:"0.9rem",
      border:`2px solid ${pal.sage}`,background:dark?`${pal.sage}14`:`${pal.sage}0a`}}>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:800,color:pal.ink,
        lineHeight:1.35,marginBottom:"0.8rem"}}>{tr(<>
        One formula, <span style={{color:pal.sageT}}>two jobs</span>. Never use the wrong one.
      </>, <>Una formula, <span style={{color:pal.sageT}}>due lavori</span>. Non usare mai quella sbagliata.</>)}</div>
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(235px, 100%), 1fr))",gap:"0.7rem"}}>
        <div style={{borderRadius:12,padding:"0.85rem 0.95rem",background:pal.card,
          border:`1.5px solid ${pal.viol}66`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
            letterSpacing:"0.07em",textTransform:"uppercase",color:pal.violT,marginBottom:"0.3rem"}}>{tr(<>
            To actually compute
          </>, <>Per calcolare davvero</>)}</div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:800,
            color:pal.violT,lineHeight:1.35,marginBottom:"0.3rem"}}>{tr(<>
            n × (n−1) × … <span style={{color:pal.ink2}}>(k factors)</span></>, <>n × (n−1) × … <span style={{color:pal.ink2}}>(k fattori)</span></>)}
          </div>
          {/* This card's body carries the idea of the card, so it sits at
              the 1.15rem body floor; under it, the one line that says
              what the symbol MEANS reads smaller than the label naming
              it. */}
          <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.6}}>
            {tr(<><strong style={{color:pal.warmT}}>Count off k factors and stop</strong>. P(8,3) is three factors. The
            factorial form asks you to build 40,320 and then throw most of it away,
            and P(100,3) would overflow your calculator before the answer did.
          </>, <><strong style={{color:pal.warmT}}>Conta k fattori e fermati</strong>. P(8,3) sono tre fattori. La forma con i fattoriali ti chiede di costruire 40.320 e poi buttarne via quasi tutto, e P(100,3) manderebbe in tilt la calcolatrice prima della risposta.</>)}</div>
        </div>
        <div style={{borderRadius:12,padding:"0.85rem 0.95rem",background:pal.card,
          border:`1.5px solid ${pal.sage}66`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
            letterSpacing:"0.07em",textTransform:"uppercase",color:pal.sageT,marginBottom:"0.3rem"}}>{tr(<>
            To reason and cancel
          </>, <>Per ragionare e semplificare</>)}</div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:800,
            color:pal.sageT,lineHeight:1.35,marginBottom:"0.3rem"}}>
            n! / (n−k)!
          </div>
          <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.6}}>{tr(<>
            This is the form that talks to the rest of the chapter. It says out
            loud what you did: <strong style={{color:pal.sageT}}>arrange all n, then refuse to distinguish the
            orderings of the n−k losers</strong>. Everything in the rest of the chapter is
            another refusal of that kind.
          </>, <>È la forma che parla al resto del capitolo. Dice ad alta voce che cosa hai fatto: <strong style={{color:pal.sageT}}>disponi tutti gli n, poi rifiutati di distinguere gli ordinamenti degli n−k perdenti</strong>. Tutto il resto del capitolo è un altro rifiuto di quel tipo.</>)}</div>
        </div>
      </div>
      <div style={{marginTop:"0.75rem",fontSize:"1.3rem",color:pal.ink,lineHeight:1.7}}>{tr(<>
        Same number both ways. The point of the factorial form is not arithmetic,
        it is that it <b style={{color:pal.sageT,fontWeight:800}}>names the
        distinction you threw away</b>.
      </>, <>Stesso numero in entrambi i modi. Il senso della forma con i fattoriali non è l'aritmetica, è che <b style={{color:pal.sageT,fontWeight:800}}>dà un nome alla distinzione che hai buttato via</b>.</>)}</div>
    </div>

    {/* The givens, the constraint and the asked-for thing are three
        separate beats rather than one run-on sentence at uniform weight,
        and the topic label names the subject. */}
    {/* Flavour "prove": the two-jobs card above claims you should count
        off k factors and stop rather than build n! and discard most of
        it, and this question is the smallest case where that shortcut can
        be checked against the same number. The explanation's ExNote makes
        exactly that comparison, so the flavour is not decoration. */}
    {/* Every option states its own arithmetic in the same neutral voice,
        and the reason a wrong one is wrong lives where it belongs, in the
        explanation underneath. An option carrying its own confession
        ("wrong formula, order matters here") makes the question
        answerable with no mathematics at all: pick the only option that
        is not apologising. Every option list in this file follows the
        same rule. */}
    <MCQ dark={dark} topic={tr("Slots that are not alike", "Posti che non sono uguali")} flavour="prove"
      coachTip={tr("The three spots have names. That one fact decides the whole thing.", "I tre posti hanno un nome. Quel solo fatto decide tutto.")}
      q={<>
        <div className="kaus-nowrap-wide" style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1rem,4.4vw,2rem)",fontWeight:800,
          color:pal.violT,lineHeight:1.2,marginBottom:"0.45rem",textAlign:"center"}}>{tr(<>
          5 friends, 3 spots in the frame
        </>, <>5 amici, 3 posti nell'inquadratura</>)}</div>
        <div style={{display:"flex",flexWrap:"wrap",gap:"0.45rem",justifyContent:"center",
          marginBottom:"0.55rem"}}>
          {[tr("left", "sinistra"),tr("centre", "centro"),tr("right", "destra")].map(t=>(
            <span key={t} style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,
              color:pal.ink2,padding:"0.28rem 0.7rem",borderRadius:999,
              border:`1.5px solid ${pal.bdr}`,background:pal.card}}>{t}</span>
          ))}
        </div>
        <div style={{fontSize:"1.3rem",fontWeight:700,color:pal.ink,lineHeight:1.5,textAlign:"center"}}>{tr(<>
          Swapping two of them makes a <b style={{color:pal.violT}}>different photo</b>.
          So how many different photos is that?
        </>, <>Scambiarne due fa una <b style={{color:pal.violT}}>foto diversa</b>. Quindi quante foto diverse sono?</>)}</div>
    </>}
      options={[
        tr("60, from 5×4×3", "60, da 5×4×3"),
        tr("20, from 5×4", "20, da 5×4"),
        tr("125, from 5³", "125, da 5³"),
        tr("15, from 5×3", "15, da 5×3"),
      ]}
      wrongNotes={[
        null,
        tr("Two factors for three slots. The right-hand spot is still empty and three friends are still free to take it.", "Due fattori per tre posti. Il posto a destra è ancora vuoto e tre amici sono ancora liberi di prenderlo."),
        tr("5³ lets the same friend stand in two spots at once. Once someone is in the frame they are out of the pool, so the factors fall away: 5, then 4, then 3.", "5³ lascia lo stesso amico in due posti insieme. Una volta che qualcuno è nell'inquadratura esce dal gruppo, quindi i fattori scendono: 5, poi 4, poi 3."),
        tr("That multiplies the pool by the number of slots, which counts nothing in particular. The slots are stages, so each one contributes a factor of its own.", "Quello moltiplica il gruppo per il numero di posti, che non conta niente di particolare. I posti sono fasi, quindi ognuno contribuisce con un fattore tutto suo."),
      ]}
      correct={0}
      explanation={<>
        <ExSteps dark={dark} accent={pal.viol} steps={[
          <>{tr(<>The leftmost spot is open to all <strong>5</strong> friends.</>, <>Il posto più a sinistra è aperto a tutti e <strong>5</strong> gli amici.</>)}</>,
          <>{tr(<>The centre has <strong>4</strong>, because one friend is already standing in the frame.</>, <>Il centro ne ha <strong>4</strong>, perché un amico sta già nell'inquadratura.</>)}</>,
          <>{tr(<>The right has <strong>3</strong>, and the frame is full. Three positions that are not interchangeable, so this is P(5,3) = <strong>5 × 4 × 3 = 60</strong>.</>, <>La destra ne ha <strong>3</strong>, e l'inquadratura è piena. Tre posizioni che non sono intercambiabili, quindi questo è P(5,3) = <strong>5 × 4 × 3 = 60</strong>.</>)}</>,
        ]}/>
        <ExNote dark={dark} accent={pal.viol} label={tr("Notice what you did not do", "Nota che cosa non hai fatto")}>{tr(<>
          You never built <strong>5! = 120</strong> and divided by <strong>2! = 2</strong>, even though
          that lands on the same 60. Three slots, three factors, stop.
        </>, <>Non hai mai costruito <strong>5! = 120</strong> per poi dividere per <strong>2! = 2</strong>, anche se si arriva allo stesso 60. Tre posti, tre fattori, stop.</>)}</ExNote>
      </>}
      takeaway={<>{tr(<>Once the slots have names, swapping two people makes a different thing. So the count is one factor per slot, losing one from the pool each time. Three slots, three factors.</>, <>Una volta che i posti hanno un nome, scambiare due persone fa una cosa diversa. Quindi il conteggio è un fattore per posto, perdendone uno dal gruppo ogni volta. Tre posti, tre fattori.</>)}</>}
      hint={tr("Fill the spots left to right, and at each one count who is still standing free. Three spots, three factors, stop. The pull is to keep the chain running all the way down to 1, and that is a different question.", "Riempi i posti da sinistra a destra, e a ognuno conta chi è ancora libero. Tre posti, tre fattori, stop. La tentazione è far scendere la catena fino a 1, e quella è un'altra domanda.")}
      wrongNote={tr("Left, centre and right are different places, so swapping two friends gives a different photo. Order counts, which means the count is 5 × 4 × 3 and nothing is divided back out of it.", "Sinistra, centro e destra sono posti diversi, quindi scambiare due amici dà una foto diversa. L'ordine conta, il che vuol dire che il conteggio è 5 × 4 × 3 e non si divide via niente.")}
      onAnswer={v=>{if(v)setAns(true)}}
    />
    </>
    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.11)",
        border:`1.5px solid ${pal.sage}`,fontSize:"1.3rem",color:pal.ink,lineHeight:1.85}}>{tr(<>
        Order matters, so each slot narrows the next: 8, then 7, then 6.
        Their product <strong style={{color:pal.sageT}}>336</strong> is exactly how many
        distinct podiums exist, which is P(8,3) = 8! ÷ 5!.
      </>, <>L'ordine conta, quindi ogni posto restringe il successivo: 8, poi 7, poi 6. Il loro prodotto <strong style={{color:pal.sageT}}>336</strong> è esattamente quanti podi distinti esistono, cioè P(8,3) = 8! ÷ 5!.</>)}</div>
      <LevelBadge dark={dark} label={tr("order matters → permutation · P(n,k)=n!/(n-k)! · shrinking product", "l'ordine conta → disposizione · P(n,k)=n!/(n-k)! · prodotto che scende")}/>
      <Next dark={dark} onClick={next} label={tr("Same three, any order →", "Gli stessi tre, in qualunque ordine →")}/>
    </motion.div>}
    </>
  </>
}


// -- S4: Combinations (order doesn't matter)
function COMB_S4({next,dark}){
  const pal=P(dark)
  // The phases of this playground accumulate instead of swapping:
  // `guessLocked` and `revealStarted` below are append-only booleans, so
  // nothing the reader typed or picked ever disappears. Each step's card
  // stays mounted and visible once it has appeared, and the next step is
  // appended under it rather than replacing it.
  const[revealStarted,setRevealStarted]=useState(false)
  // The leftover-pairs count below used to be asserted; see its note.
  const[leftPick,setLeftPick]=useState(null)
  const[guess,setGuess]=useState("")
  const[guessLocked,setGuessLocked]=useState(false)
  const[shown,setShown]=useState(0)  // how many orderings revealed, 0..6
  // The locked answer is this slide's commitment, and it goes through the
  // tally like any other question so the hint flag is recorded the same way.
  const guessTally=useSlideTally()
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",8000)},[])

  const RUNNERS=["Alice","Bob","Carlos","Diana","Eve"]
  const RCOLS=["#c04030","#3060c0","#308050","#c08030","#7030c0"]
  const ABBR=["A","B","C","D","E"]

  // The 6 orderings of the first three runners, indexed 0, 1 and 2
  const SIX=[[0,1,2],[0,2,1],[1,0,2],[1,2,0],[2,0,1],[2,1,0]]

  // THREE OF THESE AND TWO ARROWS HAVE TO FIT ACROSS A PHONE. They did
  // not: at 0.75rem of side padding and a 1.06rem name, a row came to
  // roughly 390px inside a card about 360px wide, and because the card
  // clips its overflow the third runner was simply cut in half. Six rows
  // of "Carlo" and "Alic" down the middle of the slide whose whole point
  // is that the six rows are the same three people. The pill is a notch
  // smaller here and the row below is allowed to wrap, so the worst case
  // is a second line rather than a severed name.
  // A SPENT CONTROL IS STRUCK THROUGH, NOT ERASED. These four readouts
  // marked a used slot with grey at 40 to 50 percent alpha, which
  // measured between 1.4:1 and 1.6:1 on the panel behind them: the line
  // through the figure was visible and the figure itself was not. On
  // these slides the spent values are the teaching, since what the
  // reader is meant to notice is WHICH number has gone and what is left
  // in its place. The strike-through already says "used", so the ink
  // stays at full strength.
  function RunnerPill({idx}){
    return<div style={{display:"flex",alignItems:"center",gap:"0.3rem",
      padding:"0.32rem 0.52rem",borderRadius:6,
      background:dark?`${RCOLS[idx]}20`:`${RCOLS[idx]}14`,
      border:`1.5px solid ${RCOLS[idx]}55`,flexShrink:0}}>
      <div style={{width:18,height:18,borderRadius:"50%",background:RCOLS[idx],
        display:"flex",alignItems:"center",justifyContent:"center",
        fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",color:"#fff",fontWeight:700}}>
        {ABBR[idx]}
      </div>
      <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",
        color:TXT(RCOLS[idx], dark),fontWeight:700}}>
        {RUNNERS[idx].split(" ")[0]}
      </span>
    </div>
  }

  const allRevealed = shown === 6
  // The team starts empty, so the reveal stays locked until a team of three
  // is actually standing. Seeded with [0,1,2], the step that asks for any 3
  // runners arrives with three already tapped and the reveal button live
  // before anything has been touched, and the one commitment this playground
  // takes is pre-made, which is not a commitment.
  const[pickedTeam,setPickedTeam]=useState([]) // indices of chosen 3 from 5

  return<>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}}>
      <div className="kaus-eyebrow" style={{display:"flex",alignItems:"center",gap:"0.55rem",marginBottom:"1.3rem"}}>
        <div style={{width:"20px",height:"3px",borderRadius:"2px",background:pal.viol,flexShrink:0}}/>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700,
          color:pal.violT,textTransform:"uppercase",letterSpacing:"0.1em"}}>{tr(<>
          Combinations: C(n,k)
        </>, <>Combinazioni: C(n,k)</>)}</div>
      </div>

      {/* The slide's hinge is that the same group written two ways is ONE
          thing, so the pizza is drawn as two identical toppings lists
          joined by an equals sign rather than claimed in a paragraph. The
          reveal below announces itself and needs no closing instruction
          to watch it. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",fontWeight:800,
        letterSpacing:"-0.015em",color:pal.ink,lineHeight:1.25,marginBottom:"0.7rem",textAlign:"center"}}>{tr(<>
        Same three things, any order.<br/>
        <span style={{color:pal.violT}}>Still one choice.</span></>, <>Le stesse tre cose, in qualunque ordine.<br/><span style={{color:pal.violT}}>Sempre una scelta sola.</span></>)}
      </div>

      {/* THE THREAD: this slide opens from what the last one left behind. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.24rem,4vw,1.34rem)",
        fontWeight:500,color:pal.ink,lineHeight:1.6,
        marginTop:"0.75rem",marginBottom:"1rem",
        padding:"0.85rem 1rem",borderRadius:14,
        borderLeft:`5px solid ${pal.sand}`,
        background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>{tr(<>
        The podium cared who came first, and 336 was the right answer there. Plenty of choices do not care at all: <b style={{color:pal.sandT,fontWeight:800}}>three toppings arrive on the pizza together.</b> Same three things, and suddenly 336 counts far too much.
      </>, <>Al podio importava chi arrivava primo, e lì 336 era la risposta giusta. Molte scelte invece non se ne curano affatto: <b style={{color:pal.sandT,fontWeight:800}}>tre ingredienti arrivano sulla pizza insieme.</b> Le stesse tre cose, e all'improvviso 336 conta decisamente troppo.</>)}</div>


      <div style={{display:"grid",gridTemplateColumns:"1fr auto 1fr",gap:"0.5rem",
        alignItems:"center",marginBottom:"0.8rem"}}>
        {/* THE THREE TOPPINGS WERE LABELLED WITH EMOJI THAT ARE NOT THEM:
              a wedge of hard cheese for mozzarella, a bone with meat on it
              for pepperoni, a generic sprig for basil. Unicode has no
              mozzarella and no salami, so the honest fix is to pick
              toppings the glyphs actually are. Nothing in the counting
              depends on which three they are. */}
          {[["🍄 mushroom","🫒 olive","🫑 pepper"],["🫑 pepper","🍄 mushroom","🫒 olive"]].map((list,i)=>([
          i===1&&<div key="eq" style={{fontFamily:"'DM Mono',monospace",fontSize:"1.4rem",
            fontWeight:800,color:pal.sageT,textAlign:"center"}}>=</div>,
          <div key={i} style={{borderRadius:12,padding:"0.6rem 0.5rem",textAlign:"center",
            border:`1.5px solid ${pal.viol}44`,background:dark?`${pal.viol}10`:`${pal.viol}07`}}>
            {/* The two topping lists either side of the equals sign are
                what make "same group, any order" visible, so they are not
                the smallest type on the slide. */}
            {list.map(t=>(
              <div key={t} style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",
                fontWeight:700,color:pal.ink,lineHeight:1.65}}>{t}</div>
            ))}
          </div>,
        ]))}
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
        lineHeight:1.75,marginBottom:"1rem",textAlign:"center"}}>{tr(<>
        Only the group matters, never the order, and that is a{" "}
        <strong style={{color:pal.violT}}>combination</strong>.
      </>, <>Conta solo il gruppo, mai l'ordine, e quella è una <strong style={{color:pal.violT}}>combinazione</strong>.</>)}</div>
    </motion.div>

    {/* PLAYGROUND: 3 steps, appended one below another, never swapped
        out. */}
    <div style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",
      border:`2px solid ${pal.viol}55`,
      boxShadow:dark?`0 8px 32px ${pal.viol}22`:`0 6px 24px ${pal.viol}12`}}>

      <div style={{background:dark?"linear-gradient(135deg,#1a0e30,#2a1848)":"linear-gradient(135deg,#3a1890,#6030c0)",
        padding:"0.65rem 1.2rem",display:"flex",flexWrap:"wrap",gap:"0.15rem 0.85rem",justifyContent:"space-between",alignItems:"center"}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",
          color:"rgba(255,255,255,0.72)"}}>
          {!guessLocked?tr("make your guess", "fai la tua ipotesi"):!revealStarted?tr("pick your team", "scegli la tua squadra"):
           shown<6?tr("reveal every ordering", "mostra ogni ordinamento"):tr("all orderings revealed", "tutti gli ordinamenti mostrati")}
        </div>
        {/* NO TXT() ON A VIOLET FILL. TXT deepens a hue until it reads on
            white paper, and this sits on the header's violet gradient, so
            the mint green came out as a dark green on dark violet and
            measured 2.06:1: the counter telling the reader how far
            through the six they are was the least readable thing on the
            slide at the moment it mattered. The light green goes on
            untouched (6.3:1 at the pale end of the gradient), and the
            unfinished state is white at 80% rather than 60%. */}
        {revealStarted&&<div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,
          color:allRevealed?"#9dffc8":"rgba(255,255,255,0.86)"}}>
          {shown}/6 {allRevealed?"✓":""}
        </div>}
      </div>

      {/* Step 1, the guess. Always mounted; once locked it stays visible
          as a recap instead of being replaced by the next step. */}
      <motion.div initial={{opacity:0}} animate={{opacity:1}}
        className="kaus-cardx" style={{padding:"1rem 1.1rem",background:dark?"#0e0818":"#f8f4ff"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
          color:pal.ink,lineHeight:1.8,marginBottom:"0.5rem"}}>{tr(<>
          Pick <strong style={{color:pal.violT}}>3 of these 5</strong> for a relay team.
          Who runs which leg does not matter yet.
        </>, <>Scegli <strong style={{color:pal.violT}}>3 di questi 5</strong> per una staffetta. Chi corre quale frazione per ora non importa.</>)}</div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:700,
          color:pal.violT,lineHeight:1.4,marginBottom:"0.5rem"}}>{tr(<>
          Naming a first, a second and a third leg gives 5 × 4 × 3 = 60 line-ups.
        </>, <>Nominare una prima, una seconda e una terza frazione dà 5 × 4 × 3 = 60 formazioni.</>)}</div>
        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.65,marginBottom:"0.9rem"}}>{tr(<>
          Those 60 are not 60 different teams: the same three runners turn up in
          several of them. <b style={{color:pal.violT,fontWeight:800}}>In how many?</b></>, <>Quelle 60 non sono 60 squadre diverse: gli stessi tre corridori compaiono in più di una. <b style={{color:pal.violT,fontWeight:800}}>In quante?</b></>)}
        </div>
        <div style={{display:"flex",gap:"0.4rem",flexWrap:"wrap",marginBottom:"1rem"}}>
          {RUNNERS.map((name,i)=>(
            <div key={i} style={{display:"flex",alignItems:"center",gap:"0.35rem",
              padding:"0.35rem 0.7rem",borderRadius:6,
              background:dark?`${RCOLS[i]}20`:`${RCOLS[i]}14`,
              border:`1.5px solid ${RCOLS[i]}55`}}>
              <div style={{width:24,height:24,borderRadius:"50%",background:whiteOn(RCOLS[i]),
                display:"flex",alignItems:"center",justifyContent:"center",
                fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",color:"#fff",fontWeight:700}}>
                {ABBR[i]}
              </div>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",
                color:TXT(RCOLS[i], dark),fontWeight:700}}>{name}</span>
            </div>
          ))}
        </div>
        {/* THIS USED TO BE A TEXT BOX ASKING THE READER TO GUESS HOW MANY
            TEAMS THERE ARE. Two things were wrong with it. A number typed
            into a box is not an answer anyone can be taught by: there is no
            wrong option to recognise, nothing to compare against, and the
            reader who types 12 learns only that 12 is not it. And the
            question itself asked for the end of the argument before any of
            the argument had happened, so the only honest way to answer was
            to already know the formula.

            It asks the one new thing instead, the thing the playground
            below is about to show: how many of the 60 line-ups are the same
            team wearing a different order. That is 3!, it is six, and it is
            countable in your head. Everything else on the slide follows
            from it by division. */}
        <div style={{display:"grid",gap:"0.5rem",
          gridTemplateColumns:"repeat(auto-fit,minmax(min(130px, 100%), 1fr))"}}>
          {[3,6,9,60].map((v,i)=>{
            const hue=OPT_HUES(dark)[i%4], hueT=OPT_HUES_T(dark)[i%4]
            const picked=guessLocked&&Number(guess)===v
            const right=v===6
            return<motion.button key={v} whileHover={!guessLocked?{y:-2}:{}}
              whileTap={!guessLocked?{scale:0.97}:{}}
              onClick={()=>{if(guessLocked)return
                setGuess(String(v)); setGuessLocked(true)
                record(guessTally.id,{firstTry:v===6,tries:1})}}
              disabled={guessLocked}
              style={{borderRadius:12,padding:"0.7rem 0.8rem",cursor:guessLocked?"default":"pointer",
                textAlign:"left",display:"flex",alignItems:"center",gap:"0.6rem",
                border:`2px solid ${guessLocked?(picked?(right?"#2D5A4E":"#A32D2D"):`${pal.bdr}`):`${hue}80`}`,
                background:guessLocked
                  ?(picked?(right?"rgba(45,90,78,0.14)":"rgba(163,45,45,0.12)")
                    :(right?"rgba(45,90,78,0.08)":"transparent"))
                  :(dark?`${hue}1a`:`${hue}10`),
                opacity:guessLocked&&!picked&&!right?0.5:1,
                transition:"background 0.18s, border-color 0.18s, opacity 0.18s"}}>
              <span style={{width:30,height:30,borderRadius:9,flexShrink:0,display:"flex",
                alignItems:"center",justifyContent:"center",
                fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
                background:guessLocked&&(picked||right)
                  ?(right?"#2D5A4E":"#A32D2D"):`${hue}26`,
                border:`1.5px solid ${guessLocked&&(picked||right)?"transparent":`${hue}80`}`,
                color:guessLocked&&(picked||right)?"#fff":TXT(hueT, dark)}}>
                {guessLocked?(right?"✓":picked?"✗":String.fromCharCode(65+i)):String.fromCharCode(65+i)}
              </span>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:800,
                color:pal.ink}}>{v}</span>
            </motion.button>
          })}
        </div>
        {/* A WRONG PICK USED TO GET A CROSS AND NOTHING ELSE. Three, nine
            and sixty are three different readings of the question and each
            one has a short answer, so the cross is no longer the whole
            reply. */}
        {guessLocked&&Number(guess)!==6&&(
          <div style={{marginTop:"0.8rem",borderRadius:12,overflow:"hidden",position:"relative",
            background:dark?"rgba(0,0,0,0.22)":"rgba(255,255,255,0.72)",
            border:"1.5px solid rgba(163,45,45,0.35)",
            padding:"0.7rem 0.95rem 0.75rem 1.15rem"}}>
            <span aria-hidden="true" style={{position:"absolute",left:0,top:0,bottom:0,
              width:5,background:"#A32D2D"}}/>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
              letterSpacing:"0.13em",textTransform:"uppercase",
              color:TXT("#A32D2D", dark),marginBottom:"0.3rem"}}>{tr(<>where it went</>, <>dove è andato</>)}</div>
            <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.6}}>
              {Number(guess)===3
                ? tr("Three is how many runners are in the team, not how many orders they can run in. Write the orders out: ABC, ACB, BAC, BCA, CAB, CBA.", "Tre è quanti corridori ci sono nella squadra, non in quanti ordini possono correre. Scrivi gli ordini: ABC, ACB, BAC, BCA, CAB, CBA.")
                : Number(guess)===9
                ? tr("Nine is 3 × 3, which pairs each runner with each leg and lets the same runner take two legs at once. An ordering spends a runner per leg: 3 × 2 × 1.", "Nove è 3 × 3, che abbina ogni corridore a ogni frazione e lascia allo stesso corridore due frazioni insieme. Un ordinamento spende un corridore per frazione: 3 × 2 × 1.")
                : tr("Sixty is every line-up there is, which is where the question starts rather than where it ends. It asks how many of those sixty are the SAME three runners in a different order.", "Sessanta sono tutte le formazioni possibili: da lì la domanda comincia, non lì finisce. Chiede quante di quelle sessanta sono gli STESSI tre corridori in un ordine diverso.")}
            </div>
          </div>
        )}
      </motion.div>

      {/* Step 2, pick a team. Appended below step 1 once guessLocked, and
          it too stays mounted, frozen rather than hidden, once orderings
          start. */}
      {guessLocked&&<motion.div initial={{opacity:0,y:10}} animate={{opacity:1,y:0}}
        className="kaus-cardx" style={{padding:"1rem 1.1rem",borderTop:`1px solid ${pal.viol}20`,background:dark?"#0e0818":"#f8f4ff"}}>
        <div style={{display:"flex",alignItems:"baseline",justifyContent:"space-between",
          flexWrap:"wrap",gap:"0.5rem",marginBottom:"0.85rem"}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
            color:pal.ink,lineHeight:1.75}}>{tr(<>
            Now go and count them. Build one team: tap any three of the five.
          </>, <>Ora vai a contarli. Costruisci una squadra: tocca tre qualsiasi dei cinque.</>)}</div>
          {tr(<><span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
            letterSpacing:"0.05em",whiteSpace:"nowrap",
            color:TXT(pickedTeam.length===3?"#fff":pal.viol, dark),
            background:pickedTeam.length===3?pal.violF:(dark?`${pal.violF}22`:`${pal.violF}12`),
            border:`1.5px solid ${pal.viol}`,borderRadius:999,padding:"0.22rem 0.75rem"}}>
            {pickedTeam.length} of 3 picked
          </span></>, <><span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
            letterSpacing:"0.05em",whiteSpace:"nowrap",
            color:TXT(pickedTeam.length===3?"#fff":pal.viol, dark),
            background:pickedTeam.length===3?pal.violF:(dark?`${pal.violF}22`:`${pal.violF}12`),
            border:`1.5px solid ${pal.viol}`,borderRadius:999,padding:"0.22rem 0.75rem"}}>{pickedTeam.length} di 3 scelti</span></>)}
        </div>
        <div style={{display:"flex",gap:"0.4rem",flexWrap:"wrap",marginBottom:"0.9rem"}}>
          {RUNNERS.map((name,i)=>{
            const sel=pickedTeam.includes(i)
            const full=pickedTeam.length===3&&!sel
            return<motion.button key={i} whileHover={!full&&!sel&&!revealStarted?{scale:1.06,y:-1}:{}} whileTap={!revealStarted?{scale:0.93}:{}}
              onClick={()=>{
                if(revealStarted)return
                if(sel) setPickedTeam(t=>t.filter(x=>x!==i))
                else if(!full) setPickedTeam(t=>[...t,i])
              }}
              style={{display:"flex",alignItems:"center",gap:"0.35rem",
                padding:"0.4rem 0.8rem",borderRadius:9,border:"none",
                cursor:revealStarted?"default":full?"default":"pointer",
                background:sel?(dark?`${RCOLS[i]}35`:`${RCOLS[i]}20`):(dark?"rgba(255,255,255,0.05)":"rgba(0,0,0,0.04)"),
                boxShadow:sel?`0 0 0 2px ${RCOLS[i]}`:"none",
                opacity:revealStarted?(sel?1:0.35):full?0.3:1,transition:"all 0.15s"}}>
              <div style={{width:26,height:26,borderRadius:"50%",
                background:sel?RCOLS[i]:"rgba(128,128,128,0.25)",
                display:"flex",alignItems:"center",justifyContent:"center",
                fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
                color:TXT(sel?"#fff":"rgba(128,128,128,0.7)", dark),fontWeight:700}}>
                {ABBR[i]}
              </div>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",
                color:TXT(sel?RCOLS[i]:pal.ink2, dark),fontWeight:sel?700:400}}>{name}</span>
            </motion.button>
          })}
        </div>
        {pickedTeam.length===3&&<motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
            color:pal.ink,lineHeight:1.75,marginBottom:"0.65rem"}}>{tr(<>
            Your team:{" "}</>, <>La tua squadra:{" "}</>)}
            {pickedTeam.map((idx,i)=>(
              <span key={idx}>
                {i>0&&<span style={{color:pal.ink2}}>, </span>}
                <strong style={{color:TXT(RCOLS[idx], dark)}}>{RUNNERS[idx]}</strong>
              </span>
            ))}.{" "}
            {!revealStarted&&<>{tr(<>How many ways can you write these 3 names?</>, <>In quanti modi puoi scrivere questi 3 nomi?</>)}</>}
          </div>
          {!revealStarted
            ? <motion.button whileHover={{scale:1.03,y:-2}} whileTap={{scale:0.97}}
                onClick={()=>{setRevealStarted(true);setShown(1)}}
                style={{width:"100%",padding:"0.58rem",borderRadius:12,border:"none",
                  cursor:"pointer",background:pal.violF,color:"#fff",
                  fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,
                  boxShadow:`0 4px 14px ${pal.viol}44`}}>{tr(<>
                show me all the orderings
              </>, <>mostrami tutti gli ordinamenti</>)}</motion.button>
            : <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",color:pal.sageT,fontWeight:700}}>{tr(<>
                team locked in ✓
              </>, <>squadra bloccata ✓</>)}</div>}
        </motion.div>}
      </motion.div>}

      {/* Step 3, reveal orderings. Appended below step 2 once started. */}
      {revealStarted&&<motion.div initial={{opacity:0,y:10}} animate={{opacity:1,y:0}}
        style={{padding:"0.9rem 1rem",borderTop:`1px solid ${pal.viol}20`,background:dark?"#0e0818":"#f8f4ff"}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
            color:pal.ink,lineHeight:1.6,marginBottom:"0.65rem"}}>{tr(<>
            Every row below is <strong style={{color:pal.violT}}>the same group</strong>.
          </>, <>Ogni riga qui sotto è <strong style={{color:pal.violT}}>lo stesso gruppo</strong>.</>)}</div>
          <div style={{display:"flex",flexDirection:"column",gap:"0.38rem",marginBottom:"0.8rem"}}>
            {SIX.map((perm,i)=>{
              const visible=i<shown
              const mapped=perm.map(j=>pickedTeam[j])
              return<motion.div key={i}
                initial={{opacity:0,x:-14}} animate={{opacity:visible?1:0.1,x:0}}
                transition={{delay:visible?0.04:0,duration:0.25}}>
                <div style={{display:"flex",alignItems:"center",gap:"0.4rem"}}>
                  <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",
                    color:TXT(visible?pal.viol:pal.bdr, dark),fontWeight:700,minWidth:18,
                    flexShrink:0,opacity:visible?1:0.25}}>{i+1}.</span>
                  {visible
                    ? <div style={{display:"flex",gap:"0.3rem",alignItems:"center",
                        flexWrap:"wrap",minWidth:0,rowGap:"0.3rem"}}>
                        {mapped.map((idx,j)=>(
                          <span key={j} style={{display:"flex",alignItems:"center",gap:"0.3rem"}}>
                            {j>0&&<span style={{color:pal.ink2,fontSize:"0.93rem"}}>{">"}</span>}
                            <RunnerPill idx={idx}/>
                          </span>
                        ))}
                      </div>
                    : <div style={{height:32,flex:1,borderRadius:6,
                        background:dark?"rgba(255,255,255,0.03)":"rgba(0,0,0,0.04)",
                        border:`1.5px dashed ${pal.viol}20`}}/>
                  }
                </div>
              </motion.div>
            })}
          </div>
          {!allRevealed
            ? <motion.button whileHover={{scale:1.03,y:-2}} whileTap={{scale:0.97}}
                onClick={()=>setShown(s=>Math.min(6,s+1))}
                style={{width:"100%",padding:"0.58rem",borderRadius:12,border:"none",
                  cursor:"pointer",background:pal.violF,color:"#fff",
                  fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,
                  boxShadow:`0 4px 14px ${pal.viol}44`}}>{tr(<>
                reveal next ordering
              </>, <>mostra l'ordinamento successivo</>)}</motion.button>
            : <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
                style={{padding:"0.8rem 1rem",borderRadius:12,
                  background:dark?"rgba(96,48,192,0.18)":"rgba(96,48,192,0.1)",
                  border:`2px solid ${pal.viol}50`}}>
                {/* The division that is the whole lesson of this slide
                    arrives at hero size, colour keyed to the two
                    quantities it comes from, instead of buried
                    mid-paragraph. */}
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
                  fontWeight:700,color:pal.violT,marginBottom:"0.5rem",textAlign:"center"}}>{tr(<>
                  6 orderings. One group.
                </>, <>6 ordinamenti. Un gruppo.</>)}</div>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"clamp(1.75rem,7.2vw,2.3rem)",fontWeight:800,
                  textAlign:"center",lineHeight:1.2,marginBottom:"0.5rem"}}>
                  <span style={{color:pal.warmT}}>60</span>
                  <span style={{color:pal.ink2}}> ÷ </span>
                  <span style={{color:pal.sandT}}>6</span>
                  <span style={{color:pal.ink2}}> = </span>
                  <span style={{color:pal.violT}}>10</span>
                </div>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
                  color:pal.ink,lineHeight:1.75}}>{tr(<>
                  Ordered, there would be 5 × 4 × 3 = <strong style={{color:pal.warmT}}>60</strong> ways
                  to name a first, a second and a third runner, and every team of 3
                  hides exactly <strong style={{color:pal.sandT}}>3! = 6</strong> of them.
                  So there are <strong style={{color:pal.violT}}>10</strong> distinct teams.
                  </>, <>Con l'ordine, ci sarebbero 5 × 4 × 3 = <strong style={{color:pal.warmT}}>60</strong> modi di nominare un primo, un secondo e un terzo corridore, e ogni squadra di 3 ne nasconde esattamente <strong style={{color:pal.sandT}}>3! = 6</strong>. Quindi ci sono <strong style={{color:pal.violT}}>10</strong> squadre distinte.</>)}{guess&&<span>{" "}
                  {Number(guess)===6
                    ? tr("You called the 6 before you saw it, which is the only part of this that had to be worked out.", "Hai detto 6 prima di vederlo, che è l'unica parte di tutto questo che andava ragionata.")
                    : tr(`You called ${guess}. The six rows above are the ones that count, and dividing by that six is the whole of C(n,k).`, `Hai detto ${guess}. Le sei righe qui sopra sono quelle che contano, e dividere per quel sei è tutto C(n,k).`)}</span>}
                </div>
                {/* THE INSTINCT NOBODY NAMES. Shown six duplicate rows and
                    told to get rid of them, almost everybody's first thought
                    is to TAKE THEM AWAY, because that is what removing
                    things means everywhere else. The slide does the division
                    in front of them and never says why the other move is
                    wrong, so the reader either trusts it or quietly files it
                    as a rule. It is two sentences to settle, it settles it
                    for good, and it is the difference between watching the
                    arithmetic and agreeing with it. */}
                <div style={{marginTop:"0.75rem",paddingTop:"0.65rem",
                  borderTop:`1.5px dashed ${pal.viol}55`,
                  fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
                  color:pal.ink,lineHeight:1.72}}>
                  {tr(<><b style={{color:pal.violT}}>And if your hand went to subtract, that is the
                  right instinct in the wrong place.</b> Subtracting would be the move if the
                  duplicates were a separate pile sitting next to the real ones. They are not:
                  they are spread evenly through the sixty, six to a team, every team alike.
                  When the overcounting is the same size everywhere, you undo it by sharing
                  out, not by taking away, and that is all the division is.
                </>, <><b style={{color:pal.violT}}>E se la tua mano è andata a sottrarre, è l'istinto giusto nel posto sbagliato.</b> Sottrarre sarebbe la mossa se i doppioni fossero un mucchio separato accanto a quelli veri. Non lo sono: sono sparsi in modo uniforme tra i sessanta, sei per squadra, ogni squadra uguale. Quando il conteggio in eccesso è della stessa grandezza dappertutto, lo disfi dividendo, non togliendo, ed è tutto quello che fa la divisione.</>)}</div>
              </motion.div>
          }
        </motion.div>}
    </div>

    {/* THE PLAYGROUND GETS THE SCREEN TO ITSELF. These cards used to open
        the moment the first answer was given, so a reader who had just
        picked 6 and had not built a single team was already looking at
        C(n,k), at what it is for, at the shortcut for computing it and at
        the closing summary, with the thing they were meant to be doing
        scrolled off the top. The gate is the end of the toy now: the six
        orderings have to have been walked through before anything below
        them exists. */}
    {/* UNGATED, for the same reason. At rest this slide was a figure, one
        sentence and a question: C(n,k) itself, what it is for, the k! and
        (n−k)! in the denominator and the closing summary were all behind
        walking the toy to its end. */}
    <>
    <div style={{borderRadius:12,overflow:"hidden",marginBottom:"0.85rem",
      border:`1.5px solid ${pal.viol}38`}}>
      {/* The single most used formula in the chapter is at hero size,
          with the line a student's notes actually need, which is when to
          reach for it. */}
      <div className="kaus-cardx" style={{background:dark?"rgba(96,48,192,0.14)":"rgba(96,48,192,0.11)",
        padding:"0.9rem 1.1rem",borderBottom:`1px solid ${pal.viol}20`,textAlign:"center"}}>
        <div className="kaus-nowrap-wide" style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.5rem,7.1vw,2.3rem)",letterSpacing:"-0.02em",
          color:pal.violT,fontWeight:800,lineHeight:1.2}}>C(n,k) = n! / (k! · (n−k)!)</div>
        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.65,marginTop:"0.45rem",textAlign:"left"}}>
          {tr(<><b style={{color:pal.violT,fontWeight:800}}>Reach for it</b> when you pull
          k things out of n and the only thing that matters is{" "}
          <i>which ones</i>: committees, hands of cards, lottery tickets, subsets,
          which questions you answered on an exam.
        </>, <><b style={{color:pal.violT,fontWeight:800}}>Usala</b> quando prendi k cose su n e l'unica cosa che conta è <i>quali</i>: commissioni, mani di carte, schedine del lotto, sottoinsiemi, a quali domande hai risposto in un compito.</>)}</div>
        {/* THE NOTATION THE REST OF THE WORLD USES FOR THIS OBJECT, AND THE
            CHAPTER NEVER SHOWS IT. Everything here is written C(n,k), which
            is clear and is not what the reader will meet anywhere else: a
            textbook, the binomial theorem, a probability paper and a
            calculator key all use the stacked bracket, and the word for it
            out loud is "n choose k". A reader who finishes this chapter and
            then opens a book does not recognise the thing they have just
            spent an hour learning. One line fixes that, and the spoken name
            is worth more than the symbol, because "choose" is exactly what
            the formula does. _TEACHING_STANDARD rule 13. */}
        <div style={{fontSize:"1.25rem",color:pal.ink,lineHeight:1.72,marginTop:"0.6rem",
          paddingTop:"0.55rem",borderTop:`1.5px dashed ${pal.viol}55`,textAlign:"left"}}>
          {/* TWENTY LINES IN ONE BLOCK, and it is an aside about names. Two
              paragraphs now, and the last sentence is gone: it pointed
              forward to a bracket raised to a power, which is the binomial
              slide further on, and an anticipation is the first thing to
              cut when a right paragraph is too long. */}{tr(<>
          One thing before you meet this anywhere else. Outside this chapter it is almost
          never printed <b style={{fontFamily:"'DM Mono',monospace"}}>C(n,k)</b>:{" "}
          <b style={{color:pal.violT}}>it is stacked in a tall bracket, n over k with no line
          between them</b>, and your calculator has it on a key marked nCr. Same number, three
          costumes, and the tall one is not a fraction. Said out loud it is{" "}
          <b style={{color:pal.violT}}>n choose k</b>, which is the best name any of this has,
          because choosing is precisely what it counts.
        </>, <>Una cosa prima di incontrarla altrove. Fuori da questo capitolo non è quasi mai stampata <b style={{fontFamily:"'DM Mono',monospace"}}>C(n,k)</b>: <b style={{color:pal.violT}}>è impilata in una parentesi alta, n sopra k senza una linea in mezzo</b>, e la tua calcolatrice ce l'ha su un tasto segnato nCr. Stesso numero, tre scritture, e quello alto non è una frazione. Letta ad alta voce è <b style={{color:pal.violT}}>n su k</b>, ed è il nome del coefficiente binomiale, che conta esattamente i modi di scegliere.</>)}</div>
        {/* Two blocks, both about how this symbol is written and said, with
            a gap between them that promised a change of subject that never
            came. One paragraph. */}
      </div>
      <div className="kaus-cardx" style={{padding:"0.85rem 1.1rem",borderBottom:`1px solid ${pal.viol}14`}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:800,
          color:pal.ink,lineHeight:1.35,marginBottom:"0.35rem"}}>{tr(<>
          Each factorial underneath throws one kind of difference away.
        </>, <>Ogni fattoriale al denominatore butta via un tipo di differenza.</>)}</div>
        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.85}}>
          {tr(<><span style={{color:pal.violT,fontWeight:700}}>k!</span> in the denominator erases
          the orderings of the group you keep, every way of writing the same three names.
          <span style={{color:TXT("#a05010", dark),fontWeight:700}}> (n−k)!</span> erases the
          arrangements of the runners you never picked.{" "}
          <strong style={{color:pal.violT}}>What survives is the count of distinct
          groups</strong>, which is the one thing the question asked for.
        </>, <><span style={{color:pal.violT,fontWeight:700}}>k!</span> al denominatore cancella gli ordinamenti del gruppo che tieni, ogni modo di scrivere gli stessi tre nomi.<span style={{color:TXT("#a05010", dark),fontWeight:700}}> (n−k)!</span> cancella le disposizioni dei corridori che non hai mai scelto. <strong style={{color:pal.violT}}>Quello che sopravvive è il numero di gruppi distinti</strong>, che è l'unica cosa che chiedeva la domanda.</>)}</div>
        {/* The factorial form is unusable in practice: C(52,5) by
            factorials means building 52! first, which no calculator will
            do, while the shrinking product over k! is five
            multiplications and one division. The identity C(n,k)=C(n,n−k)
            below then says to always take the smaller k, and together
            those two make every combination on the slide computable by
            hand. */}
        <div style={{marginTop:"0.8rem",borderRadius:12,padding:"0.85rem 0.95rem",
          border:`2px solid ${pal.sage}`,background:dark?`${pal.sage}14`:`${pal.sage}0a`}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:800,
            color:pal.ink,lineHeight:1.35,marginBottom:"0.4rem"}}>{tr(<>
            Nobody computes it that way.
          </>, <>Nessuno la calcola così.</>)}</div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",fontWeight:800,
            color:pal.sageT,lineHeight:1.5,marginBottom:"0.4rem",wordBreak:"break-word"}}>
            C(52,5) = (52×51×50×49×48) / 5!
          </div>
          {/* This card's body carries the idea of the card, so it sits at
              the 1.15rem body floor; under it, the one line that says
              what the symbol MEANS reads smaller than the label naming
              it. */}
          <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.65}}>{tr(<>
            Take <b style={{color:pal.sageT,fontWeight:800}}>k factors down from n</b>,
            divide by k!, done. Five factors gets you 2,598,960. The
            factorial form would have you build 52! first, which overflows every
            pocket calculator ever made while the answer itself fits in seven
            digits.
          </>, <>Prendi <b style={{color:pal.sageT,fontWeight:800}}>k fattori scendendo da n</b>, dividi per k!, fatto. Cinque fattori ti danno 2.598.960. La forma con i fattoriali ti farebbe costruire prima 52!, che manda in tilt ogni calcolatrice tascabile mai fatta mentre la risposta sta in sette cifre.</>)}</div>
        </div>
      </div>
      {/* The substitution spells 3! out as 6, and the guess above asks for
          that number with 6 on the option list. The form of the expression
          is the teaching and stays; the arithmetic waits for the guess. */}
      <div style={{padding:"0.7rem 1.1rem",
        background:dark?"rgba(0,0,0,0.1)":"rgba(96,48,192,0.04)"}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",fontWeight:700,
          color:pal.violT,lineHeight:1.8}}>
          C(5,3) = 5! / (3! · 2!){guessLocked?<> = 120 / (6 · 2) ={" "}
            <span style={{fontWeight:800,fontSize:"1.7rem"}}>10</span></>:null}
        </div>
      </div>
    </div>

    {/* THE SYMMETRY WAS THE LAST THING ON THE SLIDE AND THE ONLY THING
        NOBODY WAS ASKED ABOUT. A hundred and fifty words announcing
        C(n,k) = C(n, n−k), picturing it and then showing it off on C(20,18),
        all after the slide's final question. It is also the one identity
        here a reader can see for themselves in one step: pick 3 of 5 and you
        have chosen the 2 you left behind. So the reader is asked for the
        count of leftover groups first, and the identity is what their own
        answer turns out to mean. */}
    {leftPick===null ? (
      <div className="kaus-cardx" style={{borderRadius:12,padding:"0.95rem 1.1rem",marginBottom:"0.9rem",
        border:`2px solid ${pal.gold}`,background:dark?`${pal.gold}12`:`${pal.gold}08`}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
          letterSpacing:"0.1em",textTransform:"uppercase",color:pal.goldT,
          marginBottom:"0.4rem"}}>{tr(<>one more, before the card</>, <>ancora una, prima della scheda</>)}</div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:800,
          color:pal.ink,lineHeight:1.45,marginBottom:"0.3rem"}}>{tr(<>
          Picking 3 of the 5 runners leaves 2 behind. So how many different{" "}
          <span style={{color:pal.goldT}}>groups of 2 left behind</span> are there?
        </>, <>Scegliere 3 dei 5 corridori ne lascia indietro 2. Quindi quanti <span style={{color:pal.goldT}}>gruppi di 2 lasciati indietro</span> diversi ci sono?</>)}</div>
        <div style={{fontSize:"1.2rem",color:pal.ink2,lineHeight:1.6,marginBottom:"0.6rem"}}>{tr(<>
          No formula needed. Think about what happens to the leftovers as you run through the
          groups of 3.
        </>, <>Non serve nessuna formula. Pensa a che cosa succede agli avanzi mentre passi in rassegna i gruppi di 3.</>)}</div>
        <div style={{display:"flex",gap:"0.4rem",flexWrap:"wrap"}}>
          {[{v:10,l:"10"},{v:20,l:"20"},{v:5,l:"5"},{v:60,l:"60"}].map(({v,l})=>(
            <motion.button key={v} whileHover={{y:-2}} whileTap={{scale:0.96}}
              onClick={()=>{setLeftPick(v);playSound(v===10?"discover":"wrong")}}
              style={{padding:"0.55rem 1.1rem",borderRadius:12,cursor:"pointer",
                border:`2px solid ${pal.gold}`,background:dark?`${pal.gold}16`:`${pal.gold}0b`,
                fontFamily:"'DM Mono',monospace",fontSize:"1.4rem",fontWeight:800,
                color:TXT(pal.gold, dark)}}>{l}</motion.button>
          ))}
        </div>
      </div>
    ) : (
      <motion.div initial={{opacity:0,y:4}} animate={{opacity:1,y:0}}
        style={{borderRadius:12,padding:"0.85rem 1.05rem",marginBottom:"0.9rem",
          borderLeft:`4px solid ${leftPick===10?pal.sage:pal.gold}`,
          background:dark?(leftPick===10?`${pal.sage}14`:`${pal.gold}14`)
            :(leftPick===10?`${pal.sage}0b`:`${pal.gold}0b`),
          fontSize:"1.3rem",color:pal.ink,lineHeight:1.72}}>
        {leftPick===10
          ? <>{tr(<>Ten, the same as the groups of 3, and it cannot be anything else: every group of 3
              leaves exactly one group of 2, and every group of 2 is left by exactly one group
              of 3. That pairing is the identity below.</>, <>Dieci, come i gruppi di 3, e non può essere altro: ogni gruppo di 3 lascia esattamente un gruppo di 2, e ogni gruppo di 2 è lasciato da esattamente un gruppo di 3. Quell'abbinamento è l'identità qui sotto.</>)}</>
          : leftPick===5
          ? <>{tr(<>Five is the number of runners, not the number of pairs. Every group of 3 leaves
              exactly one pair behind, and there are ten groups of 3, so there are{" "}
              <b style={{color:pal.goldT}}>ten</b> pairs: the two counts are the same number by
              that pairing, which is the identity below.</>, <>Cinque è il numero di corridori, non di coppie. Ogni gruppo di 3 lascia indietro esattamente una coppia, e ci sono dieci gruppi di 3, quindi ci sono <b style={{color:pal.goldT}}>dieci</b> coppie: i due conteggi sono lo stesso numero per via di quell'abbinamento, che è l'identità qui sotto.</>)}</>
          : <>{tr(<>Not quite. Each group of 3 leaves exactly one group of 2, and no two different
              groups of 3 leave the same pair, so the two counts match exactly:{" "}
              <b style={{color:pal.goldT}}>ten</b> each. That pairing is the identity below.</>, <>Non proprio. Ogni gruppo di 3 lascia esattamente un gruppo di 2, e nessun due gruppi di 3 diversi lasciano la stessa coppia, quindi i due conteggi coincidono esattamente: <b style={{color:pal.goldT}}>dieci</b> ciascuno. Quell'abbinamento è l'identità qui sotto.</>)}</>}
      </motion.div>
    )}

    {/* The summary, the rule badge and the way out all wait on the locked
        guess above. The guess IS this slide’s question, and a Continue
        sitting there live while it is unanswered tells the reader the
        question was decoration. */}
    {guessLocked&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      {/* The slide's one-line summary, tied back to the spine promised on
          the intro slide. */}
      <div className="kaus-cardx" style={{padding:"1rem 1.1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.11)",
        border:`1.5px solid ${pal.sage}`}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:800,
          color:pal.ink,lineHeight:1.4,marginBottom:"0.35rem"}}>{tr(<>
          That is the spine, cashed in for the first time.
        </>, <>È la spina dorsale, incassata per la prima volta.</>)}</div>
        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75}}>{tr(<>
          Multiply the stages, then divide by the distinction you refuse to make.
          P(5,3) = 60 becomes </>, <>Moltiplica le fasi, poi dividi per la distinzione che ti rifiuti di fare. P(5,3) = 60 diventa </>)}{guessLocked?"C(5,3) = 10":"C(5,3)"}{tr(<> the moment the{" "}
          <b style={{color:pal.sageT,fontWeight:800}}>orderings of one team</b> stop being
          told apart. Same pool, same product, a fraction of the count.
        </>, <> nel momento in cui gli <b style={{color:pal.sageT,fontWeight:800}}>ordinamenti di una squadra</b> smettono di essere distinti. Stesso gruppo, stesso prodotto, una frazione del conteggio.</>)}</div>
      </div>
      <LevelBadge dark={dark} label={tr("C=P÷k! · divide out what you refuse to distinguish · take k factors, not n! · C(n,k)=C(n,n−k)", "C=P÷k! · dividi via quello che ti rifiuti di distinguere · prendi k fattori, non n! · C(n,k)=C(n,n−k)")}/>
      <Next dark={dark} onClick={next} label={tr("Picking is also leaving behind →", "Scegliere è anche lasciare indietro →")}/>
    </motion.div>}
    </>
  </>
}


// -- S5: Repetitions
function COMB_S4B({next, dark}) {
  const pal=P(dark)
  const ABBR=["A","B","C","D","E"]
  const RCOLS=["#c04030","#3060c0","#308050","#c08030","#7030c0"]
  // THE GUESS WAS MADE ON THE SLIDE BEFORE. This card showed the two counts
  // bare until the reader had committed to a number and then filled the 10
  // in; by the time they are here the commitment is behind them, so the
  // numbers are on the page from the first frame.
  const guessLocked = true
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  return <>
    <SlideIntro dark={dark} beats={[
      {mood:"thinking",eyebrow:"Coach Pi",
       text:tr("Choosing who comes is the same as choosing who stays home. That one sentence halves your work for ever.", "Scegliere chi viene è lo stesso che scegliere chi resta a casa. Quella sola frase ti dimezza il lavoro per sempre.")},
    ]}/>
    <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
      letterSpacing:"0.09em",textTransform:"uppercase",color:pal.goldT,marginBottom:"0.3rem"}}>{tr(<>
      Picking is also leaving behind
    </>, <>Scegliere è anche lasciare indietro</>)}</div>
    <div style={{borderRadius:12,overflow:"hidden",marginBottom:"0.9rem",
      border:`1.5px solid ${pal.gold}50`}}>
      {/* An identity worth its own card is announced no smaller than the
          prose explaining it. */}
      <div className="kaus-cardx" style={{background:dark?"rgba(200,144,32,0.13)":"rgba(200,144,32,0.11)",
        padding:"0.85rem 1.1rem",borderBottom:`1px solid ${pal.gold}25`,textAlign:"center"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"2rem",letterSpacing:"-0.02em",
          color:pal.goldT,fontWeight:800,lineHeight:1.2}}>C(n,k) = C(n, n−k)</div>
      </div>
      <div className="kaus-cardx" style={{padding:"0.85rem 1.1rem"}}>
        {/* This card makes one claim, and the two panels below it are
            that claim's picture, rather than restating the whole slide
            before reaching its own point. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
          color:pal.ink,lineHeight:1.85,marginBottom:"0.65rem"}}>{tr(<>
          Every group of 3 you pick leaves exactly one group of 2 behind.
          Choosing who is in is the same act as choosing who is out, so
          C(5,3) and C(5,2) are the same number</>, <>Ogni gruppo di 3 che scegli lascia indietro esattamente un gruppo di 2. Scegliere chi entra è lo stesso gesto di scegliere chi resta fuori, quindi C(5,3) e C(5,2) sono lo stesso numero</>)}{guessLocked?", 10":""}.
        </div>
        <div style={{display:"grid",gridTemplateColumns:"1fr auto 1fr",
          gap:"0.5rem",alignItems:"center"}}>
          <div style={{padding:"0.5rem 0.7rem",borderRadius:9,
            background:dark?"rgba(96,48,192,0.12)":"rgba(96,48,192,0.11)",
            border:`1px solid ${pal.viol}30`,textAlign:"center"}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700,
              color:pal.violT,marginBottom:"0.25rem"}}>{tr(<>3 runners IN</>, <>3 corridori DENTRO</>)}</div>
            <div style={{display:"flex",gap:4,justifyContent:"center",marginBottom:"0.2rem"}}>
              {[0,1,2].map(i=><div key={i} style={{width:24,height:24,borderRadius:"50%",
                background:whiteOn(RCOLS[i]),display:"flex",alignItems:"center",justifyContent:"center",
                fontSize:"0.93rem",color:"#fff",fontWeight:700}}>{ABBR[i]}</div>)}
            </div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",
              color:pal.violT,fontWeight:800}}>C(5,3){guessLocked?" = 10":""}</div>
          </div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",
            color:pal.ink2,textAlign:"center"}}>≡</div>
          <div style={{padding:"0.5rem 0.7rem",borderRadius:9,
            background:dark?"rgba(200,144,32,0.1)":"rgba(200,144,32,0.11)",
            border:`1px solid ${pal.gold}35`,textAlign:"center"}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700,
              color:pal.goldT,marginBottom:"0.25rem"}}>{tr(<>2 runners OUT</>, <>2 corridori FUORI</>)}</div>
            <div style={{display:"flex",gap:4,justifyContent:"center",marginBottom:"0.2rem"}}>
              {[3,4].map((ri,j)=><div key={ri} style={{width:24,height:24,borderRadius:"50%",
                background:whiteOn(RCOLS[ri]),display:"flex",alignItems:"center",justifyContent:"center",
                fontSize:"0.93rem",color:"#fff",fontWeight:700}}>{ABBR[ri]}</div>)}
            </div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",
              color:pal.goldT,fontWeight:800}}>C(5,2){guessLocked?" = 10":""}</div>
          </div>
        </div>
        {/* An identity with no stated use is trivia. This one has a very
            concrete use that a school book almost never mentions. */}
        <div style={{marginTop:"0.8rem",borderLeft:`5px solid ${pal.gold}`,paddingLeft:"1rem"}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:800,
            color:pal.ink,lineHeight:1.4,marginBottom:"0.25rem"}}>{tr(<>
            Use it to cut your own work in half.
          </>, <>Usala per dimezzarti il lavoro.</>)}</div>
          <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.7}}>{tr(<>
            C(20,18) looks brutal. It is{" "}
            <b className="kaus-nowrap" style={{color:pal.goldT,fontWeight:800}}>C(20,2) = 190</b>, which is
            one multiplication. Whenever k is more than half of n, flip it and
            count the ones you leave out instead.
          </>, <>C(20,18) sembra brutale. È <b className="kaus-nowrap" style={{color:pal.goldT,fontWeight:800}}>C(20,2) = 190</b>, che è una moltiplicazione. Ogni volta che k è più della metà di n, giralo e conta invece quelli che lasci fuori.</>)}</div>
        </div>
      </div>
    </div>
    <Next dark={dark} onClick={next} label={tr("When repeats are allowed →", "Quando le ripetizioni sono ammesse →")}/>
  </>
}

function COMB_S5({next,dark}){
  const pal=P(dark)
  const[digits,setDigits]=useState([null,null,null,null])
  // Opens WITHOUT repetition. The playground used to be gated behind the
  // two-part call above it; now that it is open at rest, starting in the
  // repeats-allowed mode printed 10,000, which is the answer to part one
  // of that call. Part two asks about this mode as a ratio, not a total.
  const[allowRepeat,setAllowRepeat]=useState(false)
  // These three pieces of state are the gate on everything below. The reader
  // names the size of the repeats-allowed space, then makes a SECOND and
  // genuinely separable call about what banning repeats leaves standing (the
  // count and the ratio are independent guesses: 10,000 can be right while
  // the ban still looks free), and only once both are committed do the
  // toggle, the builder and either total exist. Printing both totals above
  // the builder leaves it nothing to do but redraw numbers already handed
  // over, and a playground that can only confirm is a decoration.
  const[guess,setGuess]=useState("")
  const[ratioPick,setRatioPick]=useState(null)
  const[committed,setCommitted]=useState(false)
  // The two-part call is the commitment, so it is what opens the closing
  // block and what the verdict reads. `ok` used to be the literal true.
  const callTally=useSlideTally()
  const ok=committed
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",8000)},[])

  const DIGIT_COLS=["#c04030","#c07020","#a0a020","#40a030","#20a080",
                    "#2080c0","#4040c0","#8030c0","#c030a0","#808080"]

  // count filled digits
  const filled = digits.filter(d=>d!==null).length
  // available digits depend on allowRepeat
  const usedDigits = new Set(digits.filter(d=>d!==null))
  // `nextSlot` is the first empty slot, and a slot's pool is whatever is not
  // standing in a DIFFERENT slot. Reading either off `filled`, the COUNT of
  // full slots, holds only while the password fills left to right: free the
  // first slot with three digits still standing and that slot claims "10
  // left" while three of the ten are struck through in the picker below, the
  // cue pulses over an occupied box, and the label offers character 4 while
  // the next tap fills character 1. Read this way all sixteen states hold.
  // BOTH MODES HAVE TO BE PLAYED, NOT JUST OFFERED. The two option cards
  // above the keypad read as a setting rather than as two things to do, so a
  // reader could fill one password, never touch the switch, and walk out of
  // the slide having seen half of what it exists to compare. A mode counts
  // as played when a whole password has been built in it, which is the point
  // at which the shrinking pool has either happened in front of you or
  // visibly not happened.
  const [playedRepeat,setPlayedRepeat]=useState(false)
  const [playedNoRepeat,setPlayedNoRepeat]=useState(false)
  // The 2ⁿ count at the foot of the slide is the reader's to call; see the
  // note on that card.
  const[subsetPick,setSubsetPick]=useState(null)
  const bothPlayed = playedRepeat && playedNoRepeat
  const nextSlot = digits.findIndex(d=>d===null)
  const choicesAt = pos => allowRepeat ? 10 : 10-digits.filter((d,j)=>d!==null&&j!==pos).length

  function pickDigit(val){
    if(!allowRepeat && usedDigits.has(val)) return
    const d=[...digits]
    const slot=d.findIndex(x=>x===null)
    if(slot===-1) return
    d[slot]=val
    setDigits(d)
  }
  useEffect(()=>{
    if(digits.some(d=>d===null)) return
    if(allowRepeat) setPlayedRepeat(true); else setPlayedNoRepeat(true)
  },[digits,allowRepeat])
  function removeDigit(pos){const d=[...digits];d[pos]=null;setDigits(d)}
  function reset(){setDigits([null,null,null,null])}

  const withRepeat = Math.pow(10,4)      // 10,000
  const withoutRepeat = 10*9*8*7         // 5,040
  const currentTotal = allowRepeat ? withRepeat : withoutRepeat

  // The second call. Four honest-sounding answers to what banning repeats
  // costs, spread either side of the truth, so a reader who has never
  // multiplied 10×9×8×7 has to decide how much three small subtractions
  // compound. 5,040 / 10,000 = 50.4%, so the right one is index 2.
  const RATIOS=[
    {label:tr("nearly all of them", "quasi tutte"),  gloss:tr("about 9 in 10 survive", "ne sopravvivono circa 9 su 10")},
    {label:tr("most of them", "la maggior parte"),        gloss:tr("about 3 in 4 survive", "ne sopravvivono circa 3 su 4")},
    {label:tr("about half", "circa la metà"),          gloss:tr("roughly 1 in 2 survives", "ne sopravvive circa 1 su 2")},
    {label:tr("almost none", "quasi nessuna"),         gloss:tr("about 1 in 10 survives", "ne sopravvive circa 1 su 10")},
  ]
  // The four numbers worth telling apart on the first call: the right one,
  // the no-repeats product the second call is about, the count with a slot
  // forgotten, and the four slots added instead of multiplied.
  // 5,040 used to sit here, which is the other mode's total and the number
  // the playground below deliberately withholds: printed as an option it
  // undid the gate. 6,561 = 9⁴ is what you get from reading the rule as
  // "no digit repeats the one before it", which is a real misreading.
  const TOTALS=[1000, 10000, 6561, 40]
  const RATIO_OK=2
  const canCommit = guess.trim()!=="" && ratioPick!==null
  function commitCall(){
    if(!canCommit||committed)return
    setCommitted(true)
    record(callTally.id,{firstTry:Number(guess)===withRepeat&&ratioPick===RATIO_OK,tries:1})
  }

  return<>
    {/* The scene, with no size for the gap: saying it nearly doubles how
        many passwords exist answers the second question the slide asks
        before the question is put. */}
    <SlideIntro dark={dark} beats={[
      {mood:"exploring",eyebrow:"Coach Pi",
       text:tr("Go slot by slot, and at each one ask what is still available. The arithmetic follows from that.", "Vai posto per posto, e a ognuno chiediti che cosa è ancora disponibile. L'aritmetica viene da lì.")},
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}}>
      <div className="kaus-eyebrow" style={{display:"flex",alignItems:"center",gap:"0.55rem",marginBottom:"1.3rem"}}>
        <div style={{width:"20px",height:"3px",borderRadius:"2px",background:pal.viol,flexShrink:0}}/>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700,
          color:pal.violT,textTransform:"uppercase",letterSpacing:"0.1em"}}>{tr(<>
          The Repetition Rule
        </>, <>La regola delle ripetizioni</>)}</div>
      </div>
      {/* The scene stays, and the two numbers are what the reader has to
          call. Two colour-keyed cards printing 10,000 and 5,040 at 2.1rem
          with bars drawn to scale, then a line asserting the gap, leave
          the builder below nothing to show and nothing downstream able to
          be wrong about anything.

          A SLIDE DOES NOT OPEN ON A QUESTION. The hero line here was
          "Can a digit repeat?" set at 2.2rem, which is the slide asking
          something before the slide has said anything, and the reader
          meets the chapter's hardest distinction as a riddle rather than
          as an idea. It opens on the claim now, and the two readings are
          named in the language the last slide built: stages, and whether
          the pool they draw from survives being drawn from. No count
          appears here. Naming the shape of the two products is the
          teaching; working out what the two products come to is what the
          reader is about to be asked for, and the one must not hand over
          the other. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.7rem,5.6vw,2.1rem)",
        fontWeight:800,letterSpacing:"-0.02em",color:pal.violT,lineHeight:1.22,
        marginBottom:"0.55rem",textAlign:"center"}}>{tr(<>
        Two counting problems hide in one sentence.
      </>, <>In una frase si nascondono due problemi di conteggio.</>)}</div>
      {/* THE THREAD: one quiet line saying where the reader has just come from.
          Every chapter wears the same shape for it, so it reads as a hand-off
          rather than as the first sentence of the lesson. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.24rem,4vw,1.34rem)",
        fontWeight:500,color:pal.ink,lineHeight:1.6,
        marginTop:"0.75rem",marginBottom:"1rem",
        padding:"0.85rem 1rem",borderRadius:14,
        borderLeft:`5px solid ${pal.sand}`,
        background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>{tr(<>
        Everything so far has quietly assumed that using a thing uses it up: a medal spends a
        runner, a topping spends a slot. <b style={{color:pal.sandT,fontWeight:800}}>One line in the rules can switch that off.</b></>, <>Tutto finora supponeva in silenzio che usare una cosa la consumasse: una medaglia spende un corridore, un ingrediente spende un posto. <b style={{color:pal.sandT,fontWeight:800}}>Una riga nelle regole può spegnere questa cosa.</b></>)}
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
        lineHeight:1.7,marginBottom:"0.85rem"}}>
        {/* The heading says "two counting problems hide in one sentence"
            and the hand-off above says one line in the rules switches it,
            so the second half of this sentence was the third telling before
            the reader has seen a single digit. */}{tr(<>
        A 4 digit password, digits 0 to 9: the rules{" "}
        <b style={{color:pal.sandT,fontWeight:800}}>either let a digit come back or they do not</b>.
      </>, <>Una password di 4 cifre, cifre da 0 a 9: le regole <b style={{color:pal.sandT,fontWeight:800}}>o lasciano tornare una cifra o non la lasciano tornare</b>.</>)}</div>
      {/* THE TWO SHAPES USED TO BE EXPLAINED HERE, BEFORE A SINGLE
          PASSWORD HAD BEEN BUILT. "The pool is whole again at every slot"
          and "every stage is one smaller than the stage before it" are
          the two sentences this slide exists to earn, and they were being
          handed over in the set-up, which leaves the reader's call a
          formality and the keypad a device for confirming a conclusion
          they were given. They are the summary now, and they arrive at
          the foot of the slide, after both modes have been played, where
          they say what the reader has just watched happen. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
        lineHeight:1.7,marginBottom:"0.9rem"}}>{tr(<>
        Same digits, same length, same sentence in English. Call both totals
        before anything counts them for you.
      </>, <>Stesse cifre, stessa lunghezza, stessa frase in italiano. Di' entrambi i totali prima che qualcosa li conti per te.</>)}</div>
    </motion.div>

    {/* ── THE CALL ─────────────────────────────────────────────────────────
        The commitment: a first claim, a second and separately-wrong-able
        question, one commit that locks both, and only then a verdict and
        the instrument. Every panel below this one, including the toggle,
        is gated on it. */}
    <div style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",
      border:`2px solid ${committed?pal.sage:pal.viol}55`,
      boxShadow:dark?`0 8px 32px ${committed?pal.sage:pal.viol}22`:`0 6px 24px ${committed?pal.sage:pal.viol}12`,
      transition:"border-color 0.3s,box-shadow 0.3s"}}>
      <div style={{background:dark?"linear-gradient(135deg,#1a0e30,#2a1848)":"linear-gradient(135deg,#3a1890,#6030c0)",
        padding:"0.7rem 1.1rem",display:"flex",justifyContent:"space-between",
        alignItems:"center",flexWrap:"wrap",gap:"0.4rem"}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:800,
          letterSpacing:"0.08em",textTransform:"uppercase",color:"#fff"}}>{tr(<>
          Call it first
        </>, <>Dillo prima</>)}</div>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
          color:TXT(committed?"#9fe8c0":"rgba(255,255,255,0.72)", dark)}}>
          {committed?"locked ✓":tr(`${(guess.trim()!==""?1:0)+(ratioPick!==null?1:0)} of 2 answered`, `${(guess.trim()!==""?1:0)+(ratioPick!==null?1:0)} di 2 risposte`)}
        </div>
      </div>

      <div className="kaus-cardx" style={{padding:"1rem 1.1rem",background:dark?"#0e0818":"#f8f4ff"}}>
        {/* HOW TO TURN THE SENTENCE INTO ARITHMETIC, said once, before
            either call. Both questions below are about a password, and a
            reader who has not met the move will read "how many passwords"
            as an invitation to imagine passwords rather than to count
            slots. It says the move, not the answer: it works for both
            calls and gives away neither. It used to arrive in a Coach Pi
            bubble with an avatar and a tail, which made one instruction
            look like a second voice; it is a line of the card now. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:500,
          color:pal.ink2,lineHeight:1.6,marginBottom:"1.1rem",paddingLeft:"0.75rem",
          borderLeft:`3px solid ${pal.viol}55`}}>{tr(<>
          Multiply the four numbers, do not add them. Every slot is a stage, and
          stages compound.
        </>, <>Moltiplica i quattro numeri, non sommarli. Ogni posto è una fase, e le fasi si accumulano.</>)}</div>

        {/* Call 1: the size of the easy case. */}
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:800,
          letterSpacing:"0.05em",color:pal.violT,marginBottom:"0.25rem"}}>
          ① REPEATS ALLOWED
        </div>
        {/* EACH CALL SAYS WHAT IT IS IN COUNTING TERMS BEFORE IT ASKS.
            "1234 is fine and so is 7777" is the rule stated in examples,
            which tells a reader what is legal and nothing about how to
            count it. The line underneath puts the same rule in the words
            the last slide used, so the reader is applying something they
            already hold rather than guessing at a new situation. It
            names the SHAPE of the product and never evaluates it. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,
          color:pal.ink,lineHeight:1.5,marginBottom:"0.35rem"}}>{tr(<>
          1234 is fine and so is 7777. How many passwords is that?
        </>, <>1234 va bene e anche 7777. Quante password sono?</>)}</div>
        <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.6,
          marginBottom:"0.6rem",paddingLeft:"0.7rem",
          borderLeft:`3px solid ${pal.viol}55`}}>{tr(<>
          Four stages, and nothing a stage takes is withdrawn from the ones after
          it. So the four factors are identical, and the only question is what
          that one factor is.
        </>, <>Quattro fasi, e niente di quello che prende una fase viene tolto a quelle dopo. Quindi i quattro fattori sono identici, e l'unica domanda è quale sia quel fattore.</>)}</div>
        {/* THIS WAS A TEXT BOX. A reader who types 10000 and a reader who
            types 1000 get the same silence, and the four numbers worth
            telling apart here are precisely the four mistakes: one slot
            forgotten, repeats banned by accident, and the slots added
            instead of multiplied. They are options now, coloured like
            every other set of options in the chapter. */}
        <div style={{display:"grid",gap:"0.5rem",marginBottom:"1.1rem",
          gridTemplateColumns:"repeat(auto-fit,minmax(min(150px, 100%), 1fr))"}}>
          {TOTALS.map((v,i)=>{
            const hue=OPT_HUES(dark)[i%4], hueT=OPT_HUES_T(dark)[i%4]
            const sel=guess===String(v)
            return<motion.button key={v}
              whileHover={!committed&&!sel?{y:-2}:{}} whileTap={!committed?{scale:0.97}:{}}
              onClick={()=>{if(!committed)setGuess(String(v))}}
              style={{textAlign:"left",display:"flex",alignItems:"center",gap:"0.6rem",
                padding:"0.6rem 0.8rem",borderRadius:12,
                cursor:committed?"default":"pointer",
                border:`2px solid ${sel?hue:`${hue}66`}`,
                background:sel?(dark?`${hue}30`:`${hue}1c`):(dark?`${hue}12`:`${hue}0a`),
                boxShadow:sel?`0 5px 16px ${hue}3d`:"none",
                opacity:committed&&!sel?0.4:1,
                transition:"opacity 0.3s, background 0.18s, border-color 0.18s"}}>
              <span style={{width:28,height:28,borderRadius:9,flexShrink:0,display:"flex",
                alignItems:"center",justifyContent:"center",
                fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
                background:`${hue}26`,border:`1.5px solid ${hue}80`,color:hueT}}>
                {String.fromCharCode(65+i)}
              </span>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:800,
                color:pal.ink}}>{v.toLocaleString(tr("en-GB", "it-IT"))}</span>
            </motion.button>
          })}
        </div>

        {/* Call 2, the genuinely hard one, and the reason neither total
            is printed before it is asked. */}
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:800,
          letterSpacing:"0.05em",color:pal.goldT,marginBottom:"0.25rem",
          paddingTop:"0.9rem",borderTop:`1px solid ${pal.viol}20`}}>
          ② NOW BAN REPEATS
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,
          color:pal.ink,lineHeight:1.5,marginBottom:"0.35rem"}}>{tr(<>
          7777 is out, all four digits must differ. How many of the ones you just
          counted survive that?
        </>, <>7777 è fuori, tutte e quattro le cifre devono essere diverse. Quante di quelle che hai appena contato sopravvivono?</>)}</div>
        <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.6,
          marginBottom:"0.65rem",paddingLeft:"0.7rem",
          borderLeft:`3px solid ${pal.gold}66`}}>{tr(<>
          Same four stages, but now each one spends a digit and hands the rest on.
          The factors step down one at a time. You are not being asked for the new
          product: you are being asked{" "}
          <strong style={{color:pal.goldT,fontWeight:800}}>how much of the old one is left</strong>{" "}
          once four factors step down instead of standing still.
        </>, <>Stesse quattro fasi, ma ora ognuna spende una cifra e passa le altre avanti. I fattori scendono uno alla volta. Non ti si chiede il nuovo prodotto: ti si chiede <strong style={{color:pal.goldT,fontWeight:800}}>quanto resta di quello vecchio</strong> quando quattro fattori scendono invece di restare fermi.</>)}</div>
        {/* These four were outlines on the page background, one hue for all
            of them and nothing but a border until you pressed one, while
            every other option row in the chapter carries a letter and a hue
            of its own. They match now. */}
        <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(240px, 100%), 1fr))",
          gap:"0.5rem"}}>
          {RATIOS.map(({label,gloss},i)=>{
            const sel=ratioPick===i
            const hue=OPT_HUES(dark)[i%4], hueT=OPT_HUES_T(dark)[i%4]
            return<motion.button key={label}
              whileHover={!committed&&!sel?{y:-2}:{}} whileTap={!committed?{scale:0.97}:{}}
              onClick={()=>{if(!committed)setRatioPick(i)}}
              style={{textAlign:"left",padding:"0.6rem 0.8rem",borderRadius:12,
                cursor:committed?"default":"pointer",
                display:"flex",alignItems:"flex-start",gap:"0.6rem",
                border:`2px solid ${sel?hue:`${hue}66`}`,
                background:sel?(dark?`${hue}30`:`${hue}1c`):(dark?`${hue}12`:`${hue}0a`),
                boxShadow:sel?`0 5px 16px ${hue}3d`:"none",
                opacity:committed&&!sel?0.4:1,
                transition:"opacity 0.3s, background 0.18s, border-color 0.18s"}}>
              <span style={{width:28,height:28,borderRadius:9,flexShrink:0,display:"flex",
                alignItems:"center",justifyContent:"center",marginTop:"0.1rem",
                fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
                background:`${hue}26`,border:`1.5px solid ${hue}80`,color:hueT}}>
                {String.fromCharCode(65+i)}
              </span>
              <span style={{minWidth:0}}>
                <span style={{display:"block",fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
                  fontWeight:800,color:pal.ink}}>{label}</span>
                <span style={{display:"block",fontFamily:"'Fraunces',serif",fontSize:"1.12rem",
                  fontStyle:"italic",color:pal.ink2,marginTop:"0.1rem",lineHeight:1.4}}>{gloss}</span>
              </span>
            </motion.button>
          })}
        </div>

        {/* The hint the panel never had. Two calls and a commit button, and
            a reader who could not make the second one had nowhere to go but
            a coin flip. */}
        {!committed&&<div style={{marginTop:"0.9rem"}}>
          <HintButton dark={dark} accent={pal.viol}
            hint={[
              <>{tr(<>The two counts differ in one thing only: whether a digit, once used, is still
                available at the next slot.</>, <>I due conteggi differiscono per una sola cosa: se una cifra, una volta usata, è ancora disponibile al posto successivo.</>)}</>,
              <>{tr(<>Ten digits, four slots. With repeats every slot still has all ten, so the count
                is 10 × 10 × 10 × 10. With repeats banned each slot spends a digit for the ones
                after it: 10 × 9 × 8 × 7. The second product is smaller, and the question is by
                how much.</>, <>Dieci cifre, quattro posti. Con le ripetizioni ogni posto ha ancora tutte e dieci, quindi il conteggio è 10 × 10 × 10 × 10. Con le ripetizioni vietate ogni posto spende una cifra per quelli dopo: 10 × 9 × 8 × 7. Il secondo prodotto è più piccolo, e la domanda è di quanto.</>)}</>,
            ]}/>
        </div>}

        {!committed&&<motion.button
          whileHover={canCommit?{scale:1.02,y:-2}:{}} whileTap={canCommit?{scale:0.98}:{}}
          onClick={commitCall}
          disabled={!canCommit}
          style={{width:"100%",marginTop:"0.5rem",padding:"0.65rem",borderRadius:12,
            border:"none",cursor:canCommit?"pointer":"default",
            background:canCommit?pal.violF:"rgba(128,128,128,0.2)",
            color:canCommit?"#fff":quietText(dark),
            fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:800,
            letterSpacing:"0.04em",
            boxShadow:canCommit?`0 4px 14px ${pal.viol}44`:"none"}}>
          {canCommit?tr("Commit to both", "Decidi entrambe"):tr("answer both to commit", "rispondi a entrambe per decidere")}
        </motion.button>}
      </div>

      {/* The verdict. Appended, never swapping the calls out: the reader can
          still see what they said while they read what it was worth. */}
      {committed&&<motion.div initial={{opacity:0,y:10}} animate={{opacity:1,y:0}}
        className="kaus-cardx" style={{padding:"1rem 1.1rem",borderTop:`1px solid ${pal.sage}44`,
          background:dark?"rgba(45,90,78,0.12)":"rgba(45,90,78,0.11)"}}>
        <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(190px, 100%), 1fr))",
          gap:"0.55rem",marginBottom:"0.8rem"}}>
          {[
            {col:pal.viol, chain:"10 × 10 × 10 × 10", tot:withRepeat,
             cap:tr("every slot keeps all ten", "ogni posto tiene tutte e dieci")},
            {col:pal.gold, chain:"10 × 9 × 8 × 7", tot:withoutRepeat,
             cap:tr("each pick takes one off the table", "ogni scelta ne toglie una dal tavolo")},
          ].map(({col,chain,tot,cap},i)=>(
            <motion.div key={chain} initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}
              transition={{delay:0.1+i*0.12}}
              style={{borderRadius:12,padding:"0.7rem 0.8rem",
                border:`2px solid ${col}`,background:dark?`${col}14`:`${col}09`}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",color:pal.ink2}}>
                {chain} =
              </div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"2rem",fontWeight:800,
                color:TXT(col, dark),lineHeight:1.15}}>{tot.toLocaleString(tr("en-GB", "it-IT"))}</div>
              {/* This caption says what the live total above it counts.
                  Without it the 2.1rem number has no unit, so it sits at
                  the body floor. */}
              <div style={{fontSize:"1.3rem",color:pal.ink2,marginTop:"0.2rem",lineHeight:1.45}}>{cap}</div>
            </motion.div>
          ))}
        </div>

        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:700,
          color:pal.ink,lineHeight:1.6,marginBottom:"0.55rem"}}>
          {/* Echoed with its thousands separator, the way the option the
              reader pressed was written. It printed the raw string, so a
              reader who had just chosen the button marked "10,000" was
              told back "You said 10000", which reads as a different
              number badly typed. */}{tr(<>
          You said <span style={{fontFamily:"'DM Mono',monospace",color:pal.violT,
            fontWeight:800}}>{Number.isFinite(Number(guess))?Number(guess).toLocaleString(tr("en-GB", "it-IT")):guess}</span>, then{" "}
          <span style={{fontFamily:"'DM Mono',monospace",color:pal.goldT,
            fontWeight:800}}>{RATIOS[ratioPick].label}</span>.
        </>, <>Hai detto <span style={{fontFamily:"'DM Mono',monospace",color:pal.violT,
            fontWeight:800}}>{Number.isFinite(Number(guess))?Number(guess).toLocaleString(tr("en-GB", "it-IT")):guess}</span>, poi <span style={{fontFamily:"'DM Mono',monospace",color:pal.goldT,
            fontWeight:800}}>{RATIOS[ratioPick].label}</span>.</>)}</div>
        {/* The guess is read as a NUMBER, not as the raw string, so a
            learner who types 010 is not told they are wrong about 10. */}
        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75,marginBottom:"0.55rem"}}>
          {/* THREE WRONG NUMBERS, THREE DIFFERENT MISTAKES, and high-or-low
              could not tell them apart: 6,561 and 40 are both "low" and
              they come from nothing like each other. The comment on TOTALS
              above names each one, so the verdict can too, with the
              directional line kept underneath for a typed number. */}
          {Number(guess)===withRepeat
            ? <>{tr(<>Exactly right on the first. Four slots, ten digits each, nothing ever removed:{" "}
                <b style={{color:pal.violT,fontWeight:800}}>10⁴</b>.</>, <>Esatto sulla prima. Quattro posti, dieci cifre ciascuno, niente mai tolto: <b style={{color:pal.violT,fontWeight:800}}>10⁴</b>.</>)}</>
            : Number(guess)===1000
              ? <>{tr(<>1,000 is <b style={{color:pal.violT,fontWeight:800}}>10³</b>, which is three
                  slots. The lock has four dials, so there is one more factor of ten to put in:{" "}
                  <b style={{color:pal.violT,fontWeight:800}}>10⁴ = 10,000</b>.</>, <>1.000 è <b style={{color:pal.violT,fontWeight:800}}>10³</b>, cioè tre posti. Il lucchetto ha quattro rotelle, quindi c'è un altro fattore dieci da mettere: <b style={{color:pal.violT,fontWeight:800}}>10⁴ = 10.000</b>.</>)}</>
            : Number(guess)===6561
              ? <>{tr(<>6,561 is <b style={{color:pal.violT,fontWeight:800}}>9⁴</b>, the count you get
                  if each slot has to avoid one digit. Nothing is banned in this first call: every
                  slot still sees all ten, which is{" "}
                  <b style={{color:pal.violT,fontWeight:800}}>10⁴ = 10,000</b>.</>, <>6.561 è <b style={{color:pal.violT,fontWeight:800}}>9⁴</b>, il conteggio che ottieni se ogni posto deve evitare una cifra. In questa prima risposta non è vietato niente: ogni posto vede ancora tutte e dieci, cioè <b style={{color:pal.violT,fontWeight:800}}>10⁴ = 10.000</b>.</>)}</>
            : Number(guess)===40
              ? <>{tr(<>40 is the four slots ADDED, ten and ten and ten and ten. Stages multiply
                  instead: each of the ten first digits can be followed by any of ten, and twice
                  more after that, so <b style={{color:pal.violT,fontWeight:800}}>10⁴ = 10,000</b>.</>, <>40 sono i quattro posti SOMMATI, dieci più dieci più dieci più dieci. Le fasi invece si moltiplicano: ognuna delle dieci prime cifre può essere seguita da una qualsiasi delle dieci, e altre due volte dopo, quindi <b style={{color:pal.violT,fontWeight:800}}>10⁴ = 10.000</b>.</>)}</>
            : Number(guess)>withRepeat
              ? <>{tr(<>The first is high. Ten digits in each of four slots is{" "}
                  <b style={{color:pal.violT,fontWeight:800}}>10⁴ = 10,000</b>, and nothing in
                  the rules adds a fifth slot or an eleventh digit.</>, <>La prima è troppo alta. Dieci cifre in ciascuno dei quattro posti fa <b style={{color:pal.violT,fontWeight:800}}>10⁴ = 10.000</b>, e niente nelle regole aggiunge un quinto posto o un'undicesima cifra.</>)}</>
              : <>{tr(<>The first is low. Every slot keeps all ten digits however the others went,
                  so the product never drops below{" "}
                  <b style={{color:pal.violT,fontWeight:800}}>10⁴ = 10,000</b>.</>, <>La prima è troppo bassa. Ogni posto tiene tutte e dieci le cifre comunque siano andati gli altri, quindi il prodotto non scende mai sotto <b style={{color:pal.violT,fontWeight:800}}>10⁴ = 10.000</b>.</>)}</>}
        </div>
        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75}}>
          {ratioPick===RATIO_OK
            ? <>{tr(<>And the second is the one most people miss:{" "}
                <b style={{color:pal.goldT,fontWeight:800}}>5,040 out of 10,000</b>, 50.4%, about
                half gone. The first slot loses nothing, but each later one is short by whatever
                the earlier ones took, so three small cuts multiply into a halving.</>, <>E la seconda è quella che quasi tutti sbagliano: <b style={{color:pal.goldT,fontWeight:800}}>5.040 su 10.000</b>, il 50,4%, circa metà sparita. Il primo posto non perde niente, ma ognuno dei successivi è corto di quanto hanno preso quelli prima, quindi tre piccoli tagli si moltiplicano in un dimezzamento.</>)}</>
            : ratioPick===0
              ? <>{tr(<>Nearly all of them would mean the ban costs about one digit in ten, once.
                  It costs something at three of the four slots and the costs multiply:
                  9/10 × 8/10 × 7/10 is almost exactly a half, so{" "}
                  <b style={{color:pal.goldT,fontWeight:800}}>5,040 out of 10,000</b> survive.</>, <>Quasi tutte vorrebbe dire che il divieto costa circa una cifra su dieci, una volta. Costa qualcosa in tre dei quattro posti e i costi si moltiplicano: 9/10 × 8/10 × 7/10 è quasi esattamente un mezzo, quindi ne sopravvivono <b style={{color:pal.goldT,fontWeight:800}}>5.040 su 10.000</b>.</>)}</>
            : ratioPick===1
              ? <>{tr(<>Most of them is the right instinct and not enough of it. Three in four would
                  be a loss of a quarter, and the three cuts compound past that:
                  9/10 × 8/10 × 7/10 leaves{" "}
                  <b style={{color:pal.goldT,fontWeight:800}}>5,040 out of 10,000</b>, about a half.</>, <>La maggior parte è l'istinto giusto e non abbastanza. Tre su quattro sarebbe una perdita di un quarto, e i tre tagli si accumulano oltre: 9/10 × 8/10 × 7/10 lascia <b style={{color:pal.goldT,fontWeight:800}}>5.040 su 10.000</b>, circa la metà.</>)}</>
            : ratioPick<RATIO_OK
              ? <>{tr(<>The second is too gentle. Each of those cuts looks tiny on its own: ten
                  becomes nine, then eight, then seven, but they multiply rather than add, and
                  together they leave{" "}
                  <b style={{color:pal.goldT,fontWeight:800}}>5,040 out of 10,000</b>. Half the
                  space is gone.</>, <>La seconda è troppo ottimista. Ognuno di quei tagli sembra minuscolo da solo: dieci diventa nove, poi otto, poi sette, ma si moltiplicano invece di sommarsi, e insieme lasciano <b style={{color:pal.goldT,fontWeight:800}}>5.040 su 10.000</b>. Metà dello spazio è sparito.</>)}</>
              : <>{tr(<>The second is too harsh. The first slot loses nothing at all and the worst-hit
                  slot still keeps seven of its ten, so the ban is expensive but not ruinous:{" "}
                  <b style={{color:pal.goldT,fontWeight:800}}>5,040 out of 10,000</b> survive,
                  just over half.</>, <>La seconda è troppo dura. Il primo posto non perde proprio niente e il posto più colpito tiene ancora sette delle sue dieci, quindi il divieto è costoso ma non rovinoso: ne sopravvivono <b style={{color:pal.goldT,fontWeight:800}}>5.040 su 10.000</b>, poco più della metà.</>)}</>}
        </div>
        <div style={{marginTop:"0.75rem",paddingTop:"0.7rem",borderTop:`1px solid ${pal.sage}44`,
          fontSize:"1.3rem",color:pal.ink,lineHeight:1.7}}>{tr(<>
          Now build one and watch where the cuts land. Flip the rule, fill the four
          slots, and every pick you make reports what it left for the slots after it.
        </>, <>Ora costruiscine una e guarda dove cadono i tagli. Gira la regola, riempi i quattro posti, e ogni scelta che fai riferisce che cosa ha lasciato ai posti dopo.</>)}</div>
      </motion.div>}
    </div>

    {/* UNGATED. The toggle and the playground under it used to appear only
        once the call had been committed, which left the slide at rest as two
        prose cards and a question about a thing that was not on the page.
        Each option is its own bordered card and the label splits into a name
        and the formula it stands for, rather than one long
        “Without repetition: P(n,k)” string inside a hard two-column grid
        whose 0.98rem monospace labels already wrap at phone width, and
        auto-fit stacks the two below roughly 400px. */}
    <motion.div initial={{opacity:0,y:10}} animate={{opacity:1,y:0}}
      style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(190px, 100%), 1fr))",
      gap:"0.5rem",marginBottom:"0.75rem"}}>
      {/* `fg`/`fgSub` exist because the two fills are not equally dark.
          White on the violet fill is 7.8:1, but white on the gold one is
          2.8:1 and an alpha-0.7 caption on it is worse again. The gold
          option takes near-black text instead, and both captions clear
          5:1 against the fill they sit on, in either theme. */}
      {[
        {val:true, label:tr("With repetition", "Con ripetizione"),    f:"nᵏ",     sub:tr("each element can be reused", "ogni elemento si può riusare"),
         col:pal.viol, fg:"#ffffff", fgSub:"rgba(255,255,255,0.80)"},
        {val:false,label:tr("Without repetition", "Senza ripetizione"), f:"P(n,k)", sub:tr("each element used at most once", "ogni elemento usato al più una volta"),
         col:pal.gold, fg:"#1f1705", fgSub:"rgba(20,14,0,0.82)"},
      ].map(({val,label,f,sub,col,fg,fgSub})=>{
        const on=allowRepeat===val
        return<motion.button key={String(val)}
          whileHover={!on?{scale:1.02,y:-2}:{}}
          whileTap={{scale:0.98}}
          onClick={()=>{
            setAllowRepeat(val);reset()
            // This single switch is the slide's whole subject, and flipping
            // it used to change the number in silence.
            coachSay(val?"exploring":"thinking", val
              ? tr("Repetition allowed, so every slot is a fresh full choice and the pool never shrinks. That is why the count is a clean power.", "Ripetizioni ammesse, quindi ogni posto è una scelta nuova e completa e il gruppo non si riduce mai. Ecco perché il conteggio è una potenza pulita.")
              : tr("No repetition, so each slot you fill takes an option away from the next one. The pool shrinks by one every time, and the product does too.", "Nessuna ripetizione, quindi ogni posto che riempi toglie un'opzione al successivo. Il gruppo si riduce di uno ogni volta, e così il prodotto."))
          }}
          style={{padding:"0.6rem 0.8rem",borderRadius:12,textAlign:"left",cursor:"pointer",
            border:`2px solid ${on?col:col+"33"}`,
            background:on?col:(dark?"rgba(255,255,255,0.03)":"rgba(0,0,0,0.03)"),
            transition:"background 0.2s,border-color 0.2s"}}>
          <div style={{display:"flex",alignItems:"baseline",justifyContent:"space-between",
            gap:"0.5rem",flexWrap:"wrap"}}>
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:800,
              color:TXT(on?fg:pal.ink, dark)}}>
              {label}{(val?playedRepeat:playedNoRepeat)?" \u2713":""}
            </span>
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:800,
              color:TXT(on?fg:col, dark)}}>
              {fixExp(f)}
            </span>
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.12rem",fontStyle:"italic",
            color:TXT(on?fgSub:pal.ink2, dark),
            marginTop:"0.15rem",lineHeight:1.4}}>{sub}</div>
        </motion.button>
      })}
    </motion.div>

    {/* password playground */}
    <div style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",
      border:`2px solid ${allowRepeat?pal.viol:pal.gold}55`,
      boxShadow:dark?`0 8px 32px ${allowRepeat?pal.viol:pal.gold}22`:`0 6px 24px ${allowRepeat?pal.viol:pal.gold}12`,
      transition:"border-color 0.3s,box-shadow 0.3s"}}>

      <div style={{background:dark?"linear-gradient(135deg,#1a0e30,#2a1848)":"linear-gradient(135deg,#3a1890,#6030c0)",
        padding:"0.7rem 1.2rem",display:"flex",flexWrap:"wrap",gap:"0.15rem 0.85rem",justifyContent:"space-between",alignItems:"center"}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
          color:"rgba(255,255,255,0.75)"}}>
          {allowRepeat?tr("every slot keeps all ten", "ogni posto tiene tutte e dieci"):tr("a digit used is a digit gone", "una cifra usata è una cifra persa")}
        </div>
        {/* The total waits for the call above, or for four filled slots.
            Printed at rest it was the answer to the question three tiles
            up, which is the one thing this panel must not hand over. */}
        <motion.div key={`${currentTotal}-${committed}`} initial={{scale:1.3,opacity:0}} animate={{scale:1,opacity:1}}
          transition={{type:"spring",stiffness:420,damping:17}}
          style={{fontFamily:"'DM Mono',monospace",fontSize:"1.5rem",color:"#fff",fontWeight:800}}>
          <span style={{whiteSpace:"nowrap"}}>{(committed||digits.every(d=>d!==null&&d!==undefined))
            ? `${currentTotal.toLocaleString(tr("en-GB", "it-IT"))} passwords`
            : "? passwords"}</span>
        </motion.div>
      </div>

      <div style={{padding:"0.9rem 1rem",background:dark?"#0e0818":"#f8f4ff"}}>
        {/* Password display: 4 slots. */}
        <div style={{display:"flex",gap:"0.5rem",justifyContent:"center",marginBottom:"0.85rem"}}>
          {[0,1,2,3].map(pos=>{
            const val=digits[pos]
            const choices=choicesAt(pos)
            return<div key={pos} style={{flex:1,display:"flex",flexDirection:"column",
              alignItems:"center",gap:"0.3rem"}}>
              {/* Same as the podium slot: filled by buttons, emptied only by
                  a click. A digit you cannot take back out is a password you
                  cannot correct. */}
              <motion.div layout
                role={val!==null?"button":undefined} tabIndex={val!==null?0:undefined}
                aria-label={val!==null?tr(`Take the ${val} back out of slot ${pos+1}`, `Togli il ${val} dal posto ${pos+1}`):undefined}
                onKeyDown={val!==null?(e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();e.stopPropagation();removeDigit(pos)}}):undefined}
                onClick={()=>val!==null&&removeDigit(pos)}
                style={{width:"100%",height:60,borderRadius:12,
                  border:`2px ${val!==null?"solid":"dashed"} ${val!==null?DIGIT_COLS[val]:pal.viol+"44"}`,
                  background:val!==null?`${DIGIT_COLS[val]}22`:"transparent",
                  display:"flex",alignItems:"center",justifyContent:"center",
                  cursor:val!==null?"pointer":"default",transition:"all 0.2s"}}>
                {val!==null
                  ? <motion.div initial={{scale:0}} animate={{scale:1}}
                      transition={{type:"spring",stiffness:400,damping:18}}>
                      <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.7rem",
                        fontWeight:700,color:TXT(DIGIT_COLS[val], dark)}}>{val}</span>
                    </motion.div>
                  : <motion.span
                      animate={nextSlot===pos?{opacity:[0.45,1,0.45]}:{}}
                      transition={{duration:1.5,repeat:Infinity,ease:"easeInOut"}}
                      style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700,
                      color:pal.violT,opacity:0.4}}>
                      {nextSlot===pos?tr("tap →", "tocca →"):"_"}
                    </motion.span>}
              </motion.div>
              {/* AT REST THESE READ "10 left" FOUR TIMES, six pixels above a
                  chain reading 10 × 9 × 8 × 7, in a mode captioned "a digit
                  used is a digit gone". Both lines were true separately, the
                  counter being the live pool for its own slot and the chain
                  being the problem's structure, and together on one screen
                  they contradicted each other, with the first factor handed
                  over four times before the question above had been answered.
                  Before the first tap each slot is named rather than counted;
                  the pool is worth printing from the moment one is gone. */}
              <motion.div key={`${pos}-${allowRepeat}-${JSON.stringify(digits)}`}
                initial={{scale:1.3}} animate={{scale:1}}
                style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",
                  fontWeight:700,color:TXT(val!==null?pal.ink2:allowRepeat?pal.viol:pal.gold, dark),
                  textDecoration:val!==null?"line-through":"none"}}>
                {val!==null?tr("chosen", "scelta"):filled===0?tr(["1st","2nd","3rd","4th"][pos], ["1ª","2ª","3ª","4ª"][pos]):tr(`${choices} left`, `ne restano ${choices}`)}
              </motion.div>
            </div>
          })}
        </div>

        {/* Digit picker */}
        <div style={{marginBottom:"0.6rem"}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700,
            color:TXT(allowRepeat?pal.viol:pal.gold, dark),marginBottom:"0.4rem"}}>
            {nextSlot===-1?tr("Password full. Tap a slot to free it.", "Password completa. Tocca un posto per liberarlo."):
             tr(`Pick digit ${nextSlot+1} of 4`, `Scegli la cifra ${nextSlot+1} di 4`)}
          </div>
          {/* TWO ROWS OF BARE DIGITS ON ONE SLIDE. These ten build the
              password; the four further down answer how many subsets
              {a, b, c} has, and 3, 6, 8 and 9 appear in both. Each row is
              named after the line printed above it, which is what tells
              them apart on screen. */}
          <div role="group" aria-label={nextSlot===-1?tr("the password is full", "la password è completa"):tr(`the digit for slot ${nextSlot+1} of 4`, `la cifra per il posto ${nextSlot+1} di 4`)}
            style={{display:"flex",gap:"0.3rem",flexWrap:"wrap"}}>
            {[0,1,2,3,4,5,6,7,8,9].map(v=>{
              const used=!allowRepeat&&usedDigits.has(v)
              return<motion.button key={v}
                whileHover={!used&&filled<4?{scale:1.12,y:-3}:{}}
                whileTap={!used&&filled<4?{scale:0.92}:{}}
                onClick={()=>filled<4&&pickDigit(v)}
                animate={{opacity:used?0.2:1,scale:used?0.9:1}}
                transition={{type:"spring",stiffness:300}}
                style={{width:44,height:44,borderRadius:12,border:"none",
                  cursor:used||filled>=4?"default":"pointer",
                  background:used?`${DIGIT_COLS[v]}15`:`${DIGIT_COLS[v]}25`,
                  fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
                  fontWeight:700,color:TXT(DIGIT_COLS[v], dark),
                  textDecoration:used?"line-through":"none"}}>
                {v}
              </motion.button>
            })}
          </div>
        </div>

        {/* The chain is the problem's chain rather than a live tally:
            position i has 10 minus i choices when repeats are banned,
            whatever is currently typed, and that is what multiplies out
            to the total printed at the end of the row. Counting the slots
            filled BEFORE each position instead reads 10 × 10 × 10 × 10 =
            5,040 with nothing typed at all, contradicting its own total
            and the shrinking-choices caption in the header. Striking a
            factor marks the position as pinned; the live pool for a slot
            is the counter underneath that slot. */}
        <div style={{display:"flex",alignItems:"center",gap:"0.4rem",
          padding:"0.5rem 0",borderTop:`1px solid ${pal.viol}18`,
          fontFamily:"'DM Mono',monospace",flexWrap:"wrap"}}>
          {[0,1,2,3].map(pos=>{
            const choices=allowRepeat?10:10-pos
            const done=digits[pos]!==null
            return<span key={pos} style={{display:"flex",alignItems:"center",gap:"0.3rem"}}>
              {pos>0&&<span style={{color:pal.ink2}}>×</span>}
              <motion.span key={`${pos}-${done}`} initial={{scale:1.25}} animate={{scale:1}}
                style={{fontFamily:"'DM Mono',monospace",fontSize:done?"1.1rem":"1.9rem",
                  fontWeight:800,
                  color:TXT(done?pal.ink2:allowRepeat?pal.viol:pal.gold, dark),
                  textDecoration:done?"line-through":"none"}}>
                {choices}
              </motion.span>
            </span>
          })}
          <span style={{color:pal.ink2}}>= </span>
          {/* The same condition as the header above. Gating one and not
              the other left the card printing in one line the number it
              was hiding in the other. */}
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"2rem",fontWeight:800,
            color:TXT(allowRepeat?pal.viol:pal.gold, dark)}}>
            {(committed||digits.every(d=>d!==null&&d!==undefined))
              ? currentTotal.toLocaleString(tr("en-GB", "it-IT")) : "?"}
          </span>
        </div>
      </div>

      {filled>0&&<div style={{padding:"0.35rem 1rem",textAlign:"right",
        background:dark?"rgba(0,0,0,0.15)":"rgba(0,0,0,0.04)",
        borderTop:`1px solid ${pal.viol}12`}}>
        <motion.button whileHover={{scale:1.05,color:pal.violT}} whileTap={{scale:0.95}}
          onClick={reset} style={{background:"none",border:"none",cursor:"pointer",
          fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",color:pal.ink2}}>{tr(<>
          reset ×
        </>, <>azzera ×</>)}</motion.button>
      </div>}
    </div>

    {/* THE WAY FROM THE FIRST MODE TO THE SECOND, said out loud. The two
        option cards above the keypad are a switch, and a switch does not
        ask to be used: a reader could build one password, never flip it,
        and leave the slide having seen one half of the only comparison it
        makes. One password in, this says what is left to do and does it in
        one press. */}
    {committed&&!bothPlayed&&(playedRepeat||playedNoRepeat)&&
      <motion.button initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}
        whileHover={{y:-2}} whileTap={{scale:0.985}}
        onClick={()=>{
          const to=!playedRepeat
          setAllowRepeat(to);reset()
          coachSay(to?"exploring":"thinking", to
            ? tr("Now with repeats allowed. Watch the slot counts refuse to move.", "Ora con le ripetizioni ammesse. Guarda i conteggi dei posti rifiutarsi di muoversi.")
            : tr("Now with repeats banned. Watch every digit you place cost the next slot one option.", "Ora con le ripetizioni vietate. Guarda ogni cifra che metti costare al posto successivo un'opzione."))
        }}
        className="kaus-cardx" style={{width:"100%",marginBottom:"0.9rem",padding:"0.85rem 1.1rem",borderRadius:12,
          border:"none",cursor:"pointer",textAlign:"left",
          background:playedRepeat?pal.goldF:pal.violF,
          boxShadow:`0 6px 20px ${playedRepeat?pal.gold:pal.viol}4d`,
          display:"flex",alignItems:"center",gap:"0.9rem"}}>
        {tr(<><span style={{flex:1,minWidth:0}}>
          <span style={{display:"block",fontFamily:"'DM Mono',monospace",fontSize:"max(12.4px, 0.78rem)",
            fontWeight:800,letterSpacing:"0.14em",textTransform:"uppercase",
            color:"rgba(255,255,255,0.9)",marginBottom:"0.2rem"}}>one of two done</span>
          <span style={{display:"block",fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
            fontWeight:700,color:"#fff",lineHeight:1.35}}>
            {playedRepeat?"Now ban repeats and build another one":
              "Now allow repeats and build another one"}</span>
        </span>
        <span aria-hidden="true" style={{flexShrink:0,fontFamily:"'DM Mono',monospace",
          fontSize:"1.5rem",fontWeight:700,color:"#fff"}}>→</span></>, <><span style={{flex:1,minWidth:0}}><span style={{display:"block",fontFamily:"'DM Mono',monospace",fontSize:"max(12.4px, 0.78rem)",
            fontWeight:800,letterSpacing:"0.14em",textTransform:"uppercase",
            color:"rgba(255,255,255,0.9)",marginBottom:"0.2rem"}}>una delle due fatta</span><span style={{display:"block",fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
            fontWeight:700,color:"#fff",lineHeight:1.35}}>{playedRepeat?"Ora vieta le ripetizioni e costruiscine un'altra":
              "Ora ammetti le ripetizioni e costruiscine un'altra"}</span></span><span aria-hidden="true" style={{flexShrink:0,fontFamily:"'DM Mono',monospace",
          fontSize:"1.5rem",fontWeight:700,color:"#fff"}}>→</span></>)}
      </motion.button>}

    {/* GATED ON HAVING PLAYED BOTH MODES, not merely on having made the
        call. These two cards print both totals as worked examples, so
        open too early they hand over the comparison the switch exists to
        make. */}
    {bothPlayed&&<div style={{borderRadius:12,overflow:"hidden",marginBottom:"0.9rem",
      border:`1.5px solid ${pal.viol}30`}}>
      {/* The heading names the actual question the two cards answer,
          rather than describing the layout as two formulas side by side. */}
      <div style={{background:dark?"rgba(96,48,192,0.14)":"rgba(96,48,192,0.11)",
        padding:"0.7rem 1.1rem",borderBottom:`1px solid ${pal.viol}20`}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:800,
          color:pal.ink,lineHeight:1.35}}>{tr(<>
          Does a used option go <span style={{color:pal.violT}}>back in the pool</span>?
        </>, <>Un'opzione usata torna <span style={{color:pal.violT}}>nel gruppo</span>?</>)}</div>
        {/* The card's job is the move from this one password to any n and
            any k, so that is what it says, rather than printing the same
            pair of totals a third time on one slide. */}
        {/* At the body floor, like every other card body on this slide. */}
        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.55,marginTop:"0.15rem"}}>{tr(<>
          Answer it and the formula is already chosen, whatever n and k happen to be.
        </>, <>Rispondi e la formula è già scelta, qualunque siano n e k.</>)}</div>
      </div>
      {/* auto-fit stacks the two panels rather than crushing them. A hard
          1fr 1fr puts P(n,k) = n!/(n-k)! at 1.35rem into a column about
          150px wide on a phone, and the formula overflows the card it is
          in. */}
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(210px, 100%), 1fr))",
        gap:"0.6rem",padding:"0.85rem"}}>
        {[
          {label:tr("With repetition", "Con ripetizione"),formula:"nᵏ",ex:"10⁴ = 10,000",
           why:tr("Each slot is independent, so n full choices every time.", "Ogni posto è indipendente, quindi n scelte complete ogni volta."),
           col:pal.viol},
          {label:tr("Without repetition", "Senza ripetizione"),formula:"P(n,k) = n!/(n−k)!",ex:"P(10,4) = 5,040",
           why:tr("Each pick removes one option, so choices shrink.", "Ogni scelta toglie un'opzione, quindi le scelte si riducono."),
           col:pal.gold},
        ].map(({label,formula,ex,why,col},i)=>(
          <div key={i} style={{padding:"0.8rem 0.9rem",borderRadius:12,
            border:`1px solid ${col}2e`,background:dark?`${col}0d`:`${col}07`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",
              color:TXT(col, dark),fontWeight:700,marginBottom:"0.3rem",textTransform:"uppercase",
              letterSpacing:"0.05em"}}>{label}</div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",
              color:TXT(col, dark),fontWeight:800,marginBottom:"0.25rem",
              wordBreak:"break-word"}}>{fixExp(formula)}</div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
              color:pal.ink2,marginBottom:"0.3rem"}}>{ex}</div>
            <div style={{fontSize:"1.2rem",
              color:pal.ink,lineHeight:1.65}}>{why}</div>
          </div>
        ))}
      </div>
    </div>}

    {/* n to the k with n = 2 is the subset count, and the in-or-out
        argument makes that obvious rather than derived. Presented only as
        passwords, with 2 to the n appearing later as an algebraic
        by-product of the binomial theorem, the row-sum result reads as a
        coincidence; taught here, it lands later as a confirmation of
        something the reader already knows. */}
    {/* Gated with the rest of the body. This card opens by setting n = 2
        so that the power starts counting subsets, and every place that
        power is named on this slide sits behind the call, so ungated it
        would be the first thing an uncommitted reader met and would
        arrive undefined. */}

    {/* The constraint is the entire point of the slide, so it is its own
        emphasised beat rather than part of one flat line with the given
        set and the question. */}
    {/* Flavour "quick": the prompt is one line and one pill, and the
        whole thing is settled by the slide's own question. */}
    {/* The tip frames the decision without taking it: it says the four
        numbers are all real answers to neighbouring questions and points
        at what chooses between them. Walking the reader from the first
        letter going back on the table to the second slot seeing five is
        the first step of the working, with the prompt's own pill already
    {/* THE CLOSING DRILL IS GONE. One more multiple choice after the
        slide had already shown the thing, and the reader is several
        screens from where the idea was. The question now lives in
        practice, which is where a drill earns its keep. */}
    {!bothPlayed&&<StillToDo dark={dark}
      title={playedRepeat||playedNoRepeat?tr("One of the two rules is still untried.", "Una delle due regole non è ancora stata provata.")
             :tr("Neither rule has been tried yet.", "Nessuna delle due regole è ancora stata provata.")}>{tr(<>
      The keypad is back up this slide, with a switch over it. Build a password under each
      rule and watch what the second one costs you. The rest of the slide opens once both have
      been built.
    </>, <>Il tastierino è di nuovo più su in questa slide, con un interruttore sopra. Costruisci una password con ciascuna regola e guarda quanto ti costa la seconda. Il resto della slide si apre quando le hai costruite entrambe.</>)}</StillToDo>}

    {ok&&bothPlayed&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      {/* The two shapes, in the vocabulary of the multiplication
          principle and with no numbers in them. They were in the set-up
          once; see the note up there for why they are down here. */}
      <div style={{display:"grid",gap:"0.5rem",marginBottom:"0.85rem",
        gridTemplateColumns:"repeat(auto-fit,minmax(min(230px, 100%), 1fr))"}}>
        {[
          {tag:tr("a digit may come back", "una cifra può tornare"),hue:pal.viol,
           line:<>{tr(<>The pool is whole again at every slot. Nothing you spend is
             gone, so all four stages are the <b style={{color:TXT(pal.viol, dark),
             fontWeight:800}}>same size</b>.</>, <>Il gruppo è di nuovo intero a ogni posto. Niente di quello che spendi è perso, quindi tutte e quattro le fasi sono della <b style={{color:TXT(pal.viol, dark),
             fontWeight:800}}>stessa grandezza</b>.</>)}</>},
          {tag:tr("a digit may not come back", "una cifra non può tornare"),hue:pal.gold,
           line:<>{tr(<>Each slot spends one and the next slot draws from what is
             left, so every stage is <b style={{color:TXT(pal.gold, dark),
             fontWeight:800}}>one smaller</b> than the stage before it.</>, <>Ogni posto ne spende una e il posto successivo pesca da quello che resta, quindi ogni fase è <b style={{color:TXT(pal.gold, dark),
             fontWeight:800}}>più piccola di uno</b> di quella prima.</>)}</>},
        ].map(({tag,hue,line})=>(
          <div key={tag} style={{borderRadius:12,padding:"0.7rem 0.85rem",
            background:dark?`${hue}14`:`${hue}0a`,border:`1.5px solid ${hue}66`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
              letterSpacing:"0.08em",textTransform:"uppercase",color:TXT(hue, dark),
              marginBottom:"0.3rem"}}>{tag}</div>
            <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.6}}>{line}</div>
          </div>
        ))}
      </div>
      <div className="kaus-cardx" style={{padding:"1rem 1.1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.11)",
        border:`1.5px solid ${pal.sage}`}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:800,
          color:pal.ink,lineHeight:1.4,marginBottom:"0.35rem"}}>{tr(<>
          Ask “can it repeat?” before you write anything.
        </>, <>Chiediti “può ripetersi?” prima di scrivere qualunque cosa.</>)}</div>
        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75}}>{tr(<>
          Together with “does order matter?”, that is both questions from the
          reference grid, and the two of them{" "}
          <b style={{color:pal.sageT,fontWeight:800}}>fully determine</b> which of the
          four formulas you need. Answer them first and there is nothing left to
          decide.
        </>, <>Insieme a “l'ordine conta?”, sono entrambe le domande della griglia di riferimento, e loro due <b style={{color:pal.sageT,fontWeight:800}}>determinano del tutto</b> quale delle quattro formule ti serve. Rispondi prima a quelle e non resta niente da decidere.</>)}</div>
      </div>
      <LevelBadge dark={dark} label={tr("repeats allowed: nᵏ · repeats banned: P(n,k) · 2ⁿ subsets, in or out · ask can it repeat, first", "ripetizioni ammesse: nᵏ · ripetizioni vietate: P(n,k) · 2ⁿ sottoinsiemi, dentro o fuori · chiediti prima se può ripetersi")}/>
      <Next dark={dark} onClick={next} label={tr("In, or out →", "Dentro, o fuori →")}/>
    </motion.div>}
  </>
}

// -- S5B: every subset is a row of yes or no  (2ⁿ)
//
// WHY THIS IS ITS OWN SLIDE NOW. It was the second half of the repetition
// slide, ungated, sitting between the keypad and the note that said the
// keypad still had to be played. That slide was then two teachings, two
// questions and thirteen framed panels, and Simone named exactly what that
// does to a reader: "non c'e un percorso lineare per procedere a leggere e
// comprendere, sono solo tantissime informazioni condensate in una slide".
// Measured against the chapter he holds up as the good one: Quadratics runs
// 680 characters and one panel per slide, that slide ran 2,665 characters
// and seven. Nothing here is new and nothing was cut; it is the same
// argument, standing on its own, where it can be read to the end before
// anything else is asked.
//
// It also belongs after the repetition rule rather than inside it: in or out
// is nᵏ with n = 2, so it only means anything once nᵏ has been earned.
function COMB_S5B({next,dark}){
  const pal=P(dark)
  const[subsetPick,setSubsetPick]=useState(null)
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",8000)},[])
  return<>
    <SlideIntro dark={dark} beats={[
      {mood:"idle",eyebrow:"Coach Pi",
       text:tr("Two options at every stage. You have just counted that; this is what it is called when the two options are in and out.", "Due opzioni a ogni fase. L'hai appena contato; ecco come si chiama quando le due opzioni sono dentro e fuori.")},
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}}>
      <div className="kaus-eyebrow" style={{display:"flex",alignItems:"center",gap:"0.55rem",marginBottom:"1.3rem"}}>
        <div style={{width:"20px",height:"3px",borderRadius:"2px",background:pal.viol,flexShrink:0}}/>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700,
          color:pal.violT,textTransform:"uppercase",letterSpacing:"0.1em"}}>
          {tr("In Or Out", "Dentro o fuori")}
        </div>
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.7rem,5.6vw,2.1rem)",
        fontWeight:800,letterSpacing:"-0.02em",color:pal.violT,lineHeight:1.22,
        marginBottom:"0.55rem",textAlign:"center"}}>{tr(<>
        Two options at every stage, and the stages are the things themselves.
      </>, <>Due opzioni a ogni fase, e le fasi sono le cose stesse.</>)}</div>
      <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.72,marginBottom:"1.1rem"}}>{tr(<>
        You have just counted four slots with ten options each. Keep the shape and
        change the numbers: let the stages be the things in a set, and let the two
        options at each stage be <strong style={{color:pal.violT,fontWeight:800}}>in</strong>{" "}
        or <strong style={{color:pal.violT,fontWeight:800}}>out</strong>.
      </>, <>Hai appena contato quattro posti con dieci opzioni ciascuno. Tieni la forma e cambia i numeri: le fasi siano le cose di un insieme, e le due opzioni a ogni fase siano <strong style={{color:pal.violT,fontWeight:800}}>dentro</strong> o <strong style={{color:pal.violT,fontWeight:800}}>fuori</strong>.</>)}</div>
    </motion.div>
    {/* TWO LETTERS COLLIDED AND THE ARGUMENT WAS ONE PARAGRAPH. The
        panel opened "set n = 2, and nᵏ starts counting subsets" and
        then wrote the answer as 2ⁿ, so n meant the number of options in
        one sentence and the number of elements in the next, which is
        the single most confusing thing a counting chapter can do. The
        swap is gone: this is two options at each of n stages, said once
        and never renamed. And the argument is no longer asserted, it is
        shown on a set small enough to write out in full, because eight
        rows of yes and no ARE the proof and they fit on the screen.
        Violet, too: it was built in sage on a violet slide. */}
    {/* UNGATED. The 2ⁿ argument, the eight written-out subsets and the
        result were behind having played both modes of the playground, and
        none of it answers anything the slide asks. */}
    <div className="kaus-cardx" style={{borderRadius:16,padding:"1.1rem 1.2rem",marginBottom:"0.9rem",
      border:`2px solid ${pal.viol}`,background:dark?`${pal.viol}14`:`${pal.viol}0a`}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
        letterSpacing:"0.09em",textTransform:"uppercase",color:pal.violT,marginBottom:"0.3rem"}}>{tr(<>
        the most reused count there is
      </>, <>il conteggio più riusato che ci sia</>)}</div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:800,color:pal.ink,
        lineHeight:1.35,marginBottom:"0.55rem"}}>{tr(<>
        Every subset is a row of <span style={{color:pal.violT}}>yes or no</span>.
      </>, <>Ogni sottoinsieme è una fila di <span style={{color:pal.violT}}>sì o no</span>.</>)}</div>
      {/* THE LAST IDEA ON THE SLIDE WAS THE ONLY ONE NOBODY WAS ASKED
          ABOUT. Two hundred words arrived after the final question: the
          yes-or-no reading of a subset, the eight rows written out, the 2ⁿ
          result and three uses of it, all told. The count is one line of the
          multiplication principle the reader has been running all slide, so
          they can call it, and the eight rows are far better as the check on
          their own answer than as an illustration of a sentence. */}
      <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.72,marginBottom:"0.6rem"}}>{tr(<>
        Take the three letters a, b, c. To name a subset you go along them once and
        answer{" "}
        <strong style={{color:pal.violT,fontWeight:800}}>one question per letter: in, or out</strong>.
        Three letters, three answers, two ways to answer each.
      </>, <>Prendi le tre lettere a, b, c. Per nominare un sottoinsieme le percorri una volta e rispondi a <strong style={{color:pal.violT,fontWeight:800}}>una domanda per lettera: dentro, o fuori</strong>. Tre lettere, tre risposte, due modi di rispondere a ciascuna.</>)}</div>
      {subsetPick===null ? (
        <div style={{marginBottom:"0.7rem"}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:800,
            color:pal.ink,lineHeight:1.4,marginBottom:"0.5rem"}}>{tr(<>
            So how many subsets does {"{a, b, c}"} have? Count the empty one and the whole one.
          </>, <>Quindi quanti sottoinsiemi ha {"{"}a, b, c{"}"}? Conta quello vuoto e quello intero.</>)}</div>
          <div role="group" aria-label={tr("how many subsets {a, b, c} has", "quanti sottoinsiemi ha {a, b, c}")}
            style={{display:"flex",gap:"0.4rem",flexWrap:"wrap"}}>
            {[6,8,9,3].map(v=>(
              <motion.button key={v} whileHover={{y:-2}} whileTap={{scale:0.96}}
                onClick={()=>{setSubsetPick(v);playSound(v===8?"discover":"wrong")}}
                style={{padding:"0.55rem 1.1rem",borderRadius:12,cursor:"pointer",
                  border:`2px solid ${pal.viol}`,background:dark?`${pal.viol}14`:`${pal.viol}09`,
                  fontFamily:"'DM Mono',monospace",fontSize:"1.4rem",fontWeight:800,
                  color:TXT(pal.viol, dark)}}>{v}</motion.button>
            ))}
          </div>
        </div>
      ) : (
        <motion.div initial={{opacity:0,y:4}} animate={{opacity:1,y:0}}
          style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.72,marginBottom:"0.7rem",
            padding:"0.7rem 0.9rem",borderRadius:12,
            borderLeft:`4px solid ${subsetPick===8?pal.sage:pal.gold}`,
            background:dark?(subsetPick===8?`${pal.sage}14`:`${pal.gold}14`)
              :(subsetPick===8?`${pal.sage}0b`:`${pal.gold}0b`)}}>
          {subsetPick===8
            ? <>{tr(<>Eight, and it is the same product as every other count on this slide: three
                stages, two choices each, <b style={{color:pal.violT}}>2 × 2 × 2 = 8</b>. Here
                are all eight, so you can check that none is missing and none is written twice.</>, <>Otto, ed è lo stesso prodotto di ogni altro conteggio di questa slide: tre fasi, due scelte ciascuna, <b style={{color:pal.violT}}>2 × 2 × 2 = 8</b>. Eccoli tutti e otto, così puoi controllare che non ne manchi nessuno e che nessuno sia scritto due volte.</>)}</>
            : subsetPick===6
            ? <>{tr(<>Six is 3 × 2, which counts something else: ordered pairs of distinct letters.
                Here each letter is one yes-or-no, so the stages are three and the choices two:{" "}
                <b style={{color:pal.violT}}>2 × 2 × 2 = 8</b>. The two you are missing are the
                empty subset and the whole set.</>, <>Sei è 3 × 2, che conta un'altra cosa: coppie ordinate di lettere distinte. Qui ogni lettera è un sì o un no, quindi le fasi sono tre e le scelte due: <b style={{color:pal.violT}}>2 × 2 × 2 = 8</b>. I due che ti mancano sono il sottoinsieme vuoto e l'insieme intero.</>)}</>
            : subsetPick===9
            ? <>{tr(<>Nine is 3², three choices at each of two stages, and that is the wrong shape:
                the stages here are the three letters, and each one has two answers, so it is{" "}
                <b style={{color:pal.violT}}>2 × 2 × 2 = 8</b>.</>, <>Nove è 3², tre scelte a ciascuna di due fasi, ed è la forma sbagliata: qui le fasi sono le tre lettere, e ognuna ha due risposte, quindi è <b style={{color:pal.violT}}>2 × 2 × 2 = 8</b>.</>)}</>
            : <>{tr(<>Three counts the subsets with exactly one letter in them. Every row of yes and
                no is a subset, including all-no and all-yes, so the count is{" "}
                <b style={{color:pal.violT}}>2 × 2 × 2 = 8</b>.</>, <>Tre conta i sottoinsiemi con dentro esattamente una lettera. Ogni fila di sì e no è un sottoinsieme, compresi tutti no e tutti sì, quindi il conteggio è <b style={{color:pal.violT}}>2 × 2 × 2 = 8</b>.</>)}</>}
        </motion.div>
      )}
      {/* The eight, written out. A reader can check in ten seconds that
          none is missing and none is written twice, which is the part
          the sentence above can only claim. It waits for their own count. */}
      {subsetPick!==null&&<div style={{display:"grid",gap:"0.35rem",marginBottom:"0.7rem",
        gridTemplateColumns:"repeat(auto-fit,minmax(min(118px, 100%), 1fr))"}}>
        {[["✗✗✗","{ }"],["✓✗✗","{a}"],["✗✓✗","{b}"],["✗✗✓","{c}"],
          ["✓✓✗","{a,b}"],["✓✗✓","{a,c}"],["✗✓✓","{b,c}"],["✓✓✓","{a,b,c}"]].map(([pat,set])=>(
          <div key={set} style={{display:"flex",alignItems:"baseline",gap:"0.45rem",
            borderRadius:9,padding:"0.35rem 0.55rem",background:pal.card,
            border:`1.5px solid ${pal.viol}44`}}>
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
              color:TXT(pal.viol, dark),letterSpacing:"0.06em"}}>{pat}</span>
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",
              color:pal.ink}}>{set}</span>
          </div>
        ))}
      </div>}
      <div style={{textAlign:"center",marginBottom:"0.7rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.9rem,8vw,2.6rem)",fontWeight:800,
          color:pal.violT,letterSpacing:"-0.02em",lineHeight:1.15}}>
          2<sup>n</sup>
        </div>
        <div style={{fontSize:"1.3rem",color:pal.ink2,lineHeight:1.6,marginTop:"0.3rem"}}>{tr(<>
          n elements, one yes-or-no each, so this many subsets
        </>, <>n elementi, un sì o no ciascuno, quindi questi sottoinsiemi</>)}</div>
      </div>
      <div style={{display:"flex",flexWrap:"wrap",gap:"0.5rem"}}>
        {[
          {t:tr("a pizza with 8 optional toppings", "una pizza con 8 ingredienti facoltativi"),v:"2⁸ = 256 pizzas"},
          {t:tr("which of 10 friends show up", "quali di 10 amici si presentano"),v:tr("2¹⁰ = 1,024 guest lists", "2¹⁰ = 1.024 liste di invitati")},
          {t:tr("an n-bit number", "un numero di n bit"),v:tr("2ⁿ values", "2ⁿ valori")},
        ].map(({t,v},i)=>(
          <div key={i} style={{flex:"1 1 200px",borderRadius:12,padding:"0.6rem 0.8rem",
            background:pal.card,border:`1.5px solid ${pal.viol}55`}}>
            {/* The situation each count belongs to sits at the body
                floor, so the numbers do not arrive without their meaning. */}
            <div style={{fontSize:"1.3rem",color:pal.ink2,lineHeight:1.45}}>{t}</div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:800,
              color:pal.violT,marginTop:"0.2rem"}}>{v}</div>
          </div>
        ))}
      </div>
      <div style={{marginTop:"0.75rem",paddingTop:"0.7rem",borderTop:`1px solid ${pal.viol}44`,
        fontSize:"1.3rem",color:pal.ink,lineHeight:1.7}}>{tr(<>
        Hold on to this. Any time a list of counts adds up to{" "}
        <b style={{color:pal.violT,fontWeight:800}}>2ⁿ</b>, the thing being listed is
        the subsets of an n-set, sorted somehow. It is never a coincidence.
      </>, <>Tienilo stretto. Ogni volta che una lista di conteggi somma a <b style={{color:pal.violT,fontWeight:800}}>2ⁿ</b>, la cosa elencata sono i sottoinsiemi di un insieme di n elementi, ordinati in qualche modo. Non è mai una coincidenza.</>)}</div>
    </div>

    <Next dark={dark} onClick={next} label={tr("Sharing identical things out →", "Spartire cose identiche →")}/>
  </>
}

// -- S6: Stars and Bars
function COMB_S6({next,dark}){
  // ONE NAME PER THING, ACROSS THE WHOLE SLIDE. The teaching above
  // calls them fences standing in places; the playground controls said
  // "divider" and the question and its explanation said "dividers" and
  // "slots". Three words for two things, on the one slide in the
  // chapter whose subject is reading a problem carefully. Fence and
  // place everywhere now, and the boxes are boxes rather than bins.
  const pal=P(dark)
  // The opening bar positions draw the same split as the hero picture two
  // inches above, 2 then 1 then 2; [2,5] reads 2 + 2 + 1 and contradicts the
  // diagram this playground is the live version of.
  //
  // THERE USED TO BE A `found` SET HERE, remembering every distinct
  // placement the reader passed through so that C(7,2) = 21 could be
  // emptied by hand. That was the collection task this playground no
  // longer sets, and once the four orders replaced it nothing read the
  // set any more: it was still being written on every press and the
  // flag computed from it, `allFound`, was referenced nowhere. Both are
  // gone, and so is the four-order task that briefly replaced them.
  const[bars,setBars]=useState([2,4])  // 2 bars in 0..6; 5 stars + 2 bars
  const[showInsight,setShowInsight]=useState(false)
  // Latched, not recomputed: the question appears once the four orders
  // have been built and then STAYS. Gating it on `!targetNamed` meant the
  // correct answer unmounted the card before its own explanation could
  // paint.
  const[askShown,setAskShown]=useState(false)
  // The header used to print the denominator from the first frame. It is the
  // slide's whole answer, so it waits until the reader has either exhausted
  // the splits by hand or committed to a number for them.
  const[targetNamed,setTargetNamed]=useState(false)
  // The second question, the one that runs the picture backwards from
  // the algebra to the row of stars. The slide is not finished until
  // both of them have landed.
  const[eqDone,setEqDone]=useState(false)
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",8000)},[])

  // 5 scoops, 3 flavors → 2 bars split 5 stars into 3 groups
  // 7 total slots (5 stars + 2 bars)
  const FLAVORS=["🍫 Chocolate","🍦 Vanilla","🍓 Strawberry"]
  const FCOLS=["#6b3520","#c8a040","#d04060"]
  // The same three, lifted for the violet header fill. See the note at
  // the header for why a second set exists.
  const FCOLS_ON_FILL=["#eec0a4","#f2dc9a","#ffb8c8"]

  const b1=Math.min(bars[0],bars[1])
  const b2=Math.max(bars[0],bars[1])
  // stars per flavour
  const s1=b1
  const s2=b2-b1-1
  const s3=5-(s1+s2)
  const scoops=[s1,s2,s3]

  // the 7-slot sequence
  const seq=[]
  for(let i=0;i<7;i++){
    if(i===b1||i===b2) seq.push("bar")
    else seq.push("star")
  }

  // THE PLAYGROUND NEEDED SOMETHING TO BE FOR. It used to say "find a
  // split you have not made yet" and count up to 21, which is a
  // collection task: the reader shoves the fences about until a counter
  // stops complaining, and nothing in that asks them to understand
  // anything. The understanding this slide is after is the
  // correspondence running BACKWARDS: given an order, where do the
  // fences have to stand? So the playground sets four orders and asks
  // for the row that means each one. The last two have an empty flavour
  // in them on purpose, because a fence against the end of the row, and
  // NO TARGET, NO QUOTA, NO SCORE. This playground has been a
  // collect-all-21 and then a build-these-four, and both were the same
  // mistake wearing different clothes: a task bolted onto a toy, which
  // the reader completes without the toy having told them anything. The
  // thing worth noticing here cannot be scored, because it is that
  // NOTHING STRUCTURAL CHANGES however you drag the fences. Five stars,
  // two fences, seven places, always. Only which two places hold a
  // fence is ever different, and that is the whole reason the count is
  // a choice of two from seven. So the playground reports exactly that,
  // live, and asks for nothing.
  const[moves,setMoves]=useState(0)
  function moveBar(bi,delta){
    const nb=[...bars]
    nb[bi]=Math.max(0,Math.min(6,nb[bi]+delta))
    if(bi===0&&nb[0]>=bars[1]) nb[0]=bars[1]-1
    if(bi===1&&nb[1]<=bars[0]) nb[1]=bars[0]+1
    if(nb[0]===bars[0]&&nb[1]===bars[1]) return
    setBars(nb)
    setMoves(m=>m+1)
  }
  // Two fences moved is enough to have seen the point. It is not a
  // target: nothing names a split to reach and nothing is counted up.
  useEffect(()=>{ if(moves>=2) setAskShown(true) },[moves])


  return<>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}}>
      <div className="kaus-eyebrow" style={{display:"flex",alignItems:"center",gap:"0.55rem",marginBottom:"1.3rem"}}>
        <div style={{width:"20px",height:"3px",borderRadius:"2px",background:pal.viol,flexShrink:0}}/>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700,
          color:pal.violT,textTransform:"uppercase",letterSpacing:"0.1em"}}>{tr(<>
          Stars and Bars
        </>, <>Stelle e barre</>)}</div>
      </div>
      {/* FOUR QUESTIONS, IN THIS ORDER: what kind of problem is this,
          what is the trick, why is it allowed, and how do I actually do
          it. The version before this one answered the middle two at
          length and the outer two not at all, so a reader could finish
          it without knowing what stars and bars is for or how to use
          it.
          
          AND IT HAS TO BE SHORTER THAN WHAT IT REPLACED, not longer.
          The first attempt at this rewrite answered all four questions
          and came to 394 words against the old 259, which fixed the
          confusion by making the wall of text taller. Everything below
          is carried by the pictures: four example cards, three rows
          written both ways, three numbered steps. Prose appears only
          where no picture can do the job, and no sentence restates
          another. */}

      {/* 1 · WHAT KIND OF PROBLEM, named by its shape, with the three
          conditions as chips rather than as a sentence. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.6rem,5.2vw,1.95rem)",
        fontWeight:800,letterSpacing:"-0.02em",color:pal.violT,lineHeight:1.24,
        marginBottom:"0.45rem"}}>{tr(<>
        How many ways can identical things be shared out among named boxes?
      </>, <>In quanti modi si possono spartire cose identiche tra scatole con un nome?</>)}</div>
      {/* THE THREAD: one quiet line saying where the reader has just come from.
          Every chapter wears the same shape for it, so it reads as a hand-off
          rather than as the first sentence of the lesson. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.24rem,4vw,1.34rem)",
        fontWeight:500,color:pal.ink,lineHeight:1.6,
        marginTop:"0.75rem",marginBottom:"1rem",
        padding:"0.85rem 1rem",borderRadius:14,
        borderLeft:`5px solid ${pal.sand}`,
        background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>{tr(<>
        Repetition let you use the same thing twice. Here the things cannot even be told apart:
        five identical scoops, three named tubs.
      </>, <>La ripetizione ti lasciava usare la stessa cosa due volte. Qui le cose non si possono nemmeno distinguere: cinque palline di gelato identiche, tre vaschette con un nome.</>)}</div>
      {/* THE RECOGNITION TEST WAS GIVEN TWICE ON ONE SLIDE.
          Here, as "you are looking at one when all three of these hold"
          over three chips reading things are alike / boxes have names /
          a box may be empty; and again five hundred lines down, under
          "How to recognise one of these", as the same three conditions
          written out properly with worked examples beside them. The
          second one is the better one and it is in the right place,
          after the counting has been built. Up here the reader has just
          met the situation and has nothing to apply a test to, so the
          chips were a checklist arriving before the thing it checks.
          One line is left: what the question actually is. */}
      <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.7,marginBottom:"0.55rem"}}>{tr(<>
        That is the only question stars and bars answers.
      </>, <>È l'unica domanda a cui rispondono stelle e barre.</>)}</div>
      <div style={{display:"grid",gap:"0.4rem",marginBottom:"0.7rem",
        gridTemplateColumns:"repeat(auto-fit,minmax(min(165px, 100%), 1fr))"}}>
        {[["🍨","5 scoops","3 flavours"],
          ["💶",tr("€10 of budget", "10 € di budget"),"4 departments"],
          ["🍬",tr("7 identical sweets", "7 caramelle identiche"),"3 children"],
          ["🔢",tr("a total of 4", "un totale di 4"),tr("the variables x, y, z", "le variabili x, y, z")]].map(([icon,a,b])=>(
          <div key={a} style={{borderRadius:12,padding:"0.55rem 0.7rem",
            background:dark?`${pal.viol}14`:`${pal.viol}09`,
            border:`1.5px solid ${pal.viol}44`}}>
            <div style={{fontSize:"1.2rem",marginBottom:"0.1rem"}}>{icon}</div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
              color:TXT(pal.viol, dark),lineHeight:1.35}}>{a}</div>
            <div style={{fontSize:"1.12rem",color:pal.ink2,lineHeight:1.4}}>{tr(<>into {b}</>, <>in {b}</>)}</div>
          </div>
        ))}
      </div>
      <div style={{fontSize:"1.2rem",color:pal.ink2,lineHeight:1.65,marginBottom:"0.95rem"}}>{tr(<>
        Four problems, one shape. Nothing so far counts them: one chocolate swapped
        for another is not a new order.
      </>, <>Quattro problemi, una forma. Niente finora li conta: una pallina al cioccolato scambiata con un'altra non è un nuovo ordine.</>)}</div>

      {/* 2 · THE TRICK, shown on three instances rather than described. */}
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
        letterSpacing:"0.1em",textTransform:"uppercase",color:pal.violT,
        marginBottom:"0.4rem"}}>{tr(<>
        the trick · write the order as one row
      </>, <>il trucco · scrivi l'ordine come una sola fila</>)}</div>
      {/* THE METHOD IS CALLED STARS AND BARS AND THIS SLIDE SAYS FENCE.
          A reader who meets the textbook name later, or who has met it
          already, needs to be told once that the bars are these, or the
          name and the lesson come apart. Once, in half a line. */}
      <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.68,marginBottom:"0.6rem"}}>{tr(<>
        One <b style={{color:pal.violT,fontWeight:800}}>star</b> per scoop, one{" "}
        <b style={{color:pal.violT,fontWeight:800}}>fence</b> at each border between
        flavours. Three flavours have two borders, so every row has two fences. The
        textbooks call the fences bars, which is where the name comes from.
      </>, <>Una <b style={{color:pal.violT,fontWeight:800}}>stella</b> per pallina, una <b style={{color:pal.violT,fontWeight:800}}>barra</b> a ogni confine tra gusti. Tre gusti hanno due confini, quindi ogni fila ha due barre. Da qui viene il nome del metodo.</>)}</div>
      <div style={{borderRadius:12,overflow:"hidden",marginBottom:"0.8rem",
        border:`2px solid ${pal.viol}55`}}>
        {[[[2,1,2],tr("the ordinary case", "il caso normale")],
          [[0,2,3],tr("no chocolate · fence hard left", "niente cioccolato · barra tutta a sinistra")],
          [[5,0,0],tr("all chocolate · two fences touching", "tutto cioccolato · due barre attaccate")]].map(([sp,note],i)=>(
          <div key={i} style={{display:"flex",alignItems:"center",gap:"0.7rem",flexWrap:"wrap",
            padding:"0.6rem 0.85rem",
            background:i%2?(dark?"rgba(255,255,255,0.03)":"rgba(255,255,255,0.75)")
                          :(dark?`${pal.viol}12`:`${pal.viol}08`)}}>
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:800,
              color:pal.ink,flexShrink:0,width:62}}>
              {sp[0]}+{sp[1]}+{sp[2]}
            </span>
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.5rem",fontWeight:800,
              letterSpacing:"0.06em",flexShrink:0}}>
              <span style={{color:TXT(FCOLS[0], dark)}}>{"★".repeat(sp[0])}</span>
              <span style={{color:pal.violT}}>|</span>
              <span style={{color:TXT(FCOLS[1], dark)}}>{"★".repeat(sp[1])}</span>
              <span style={{color:pal.violT}}>|</span>
              <span style={{color:TXT(FCOLS[2], dark)}}>{"★".repeat(sp[2])}</span>
            </span>
            <span style={{fontSize:"1.12rem",color:pal.ink2,lineHeight:1.4,minWidth:0}}>{note}</span>
          </div>
        ))}
      </div>

      {/* 3 · WHY IT IS ALLOWED, in one sentence. */}
      <div style={{borderLeft:`5px solid ${pal.viol}`,paddingLeft:"1.05rem",
        marginBottom:"0.95rem",fontSize:"1.3rem",color:pal.ink,lineHeight:1.7}}>{tr(<>
        Each order is one row and each row is one order, so the two piles are the{" "}
        <b style={{color:pal.violT,fontWeight:800}}>same size</b>. Count the rows
        instead: they are far easier.
      </>, <>Ogni ordine è una fila e ogni fila è un ordine, quindi i due mucchi hanno la <b style={{color:pal.violT,fontWeight:800}}>stessa grandezza</b>. Conta invece le file: sono molto più facili.</>)}</div>

      {/* 4 · HOW TO DO IT. The part a reader carries into a problem that
          has nothing to do with ice cream. */}
      <div style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",
        border:`2px solid ${pal.viol}`}}>
        <div style={{background:FILL(pal.viol),padding:"0.6rem 1rem"}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
            letterSpacing:"0.12em",textTransform:"uppercase",
            color:"rgba(255,255,255,0.9)"}}>{tr(<>how to use it</>, <>come si usa</>)}</div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:800,
            color:"#fff",lineHeight:1.3}}>{tr(<>Three steps, every time.</>, <>Tre passi, ogni volta.</>)}</div>
        </div>
        <div style={{padding:"0.75rem 1rem 0.85rem",
          background:dark?"rgba(0,0,0,0.18)":"rgba(255,255,255,0.86)"}}>
          {[[tr("Count the things. That many stars.", "Conta le cose. Altrettante stelle."),
             <>{tr(<>5 scoops → <b style={{color:pal.violT}}>k = 5</b></>, <>5 palline → <b style={{color:pal.violT}}>k = 5</b></>)}</>],
            [tr("Count the boxes, take one off. That many fences.", "Conta le scatole, togline una. Altrettante barre."),
             <>{tr(<>3 flavours → <b className="kaus-nowrap" style={{color:pal.violT}}>n − 1 = 2</b></>, <>3 gusti → <b className="kaus-nowrap" style={{color:pal.violT}}>n − 1 = 2</b></>)}</>],
            [tr("Choose which places in the row hold the fences.", "Scegli quali posti della fila hanno le barre."),
             <>{tr(<>5 + 2 = <b style={{color:pal.violT}}>7</b> places, choose{" "}
               <b style={{color:pal.violT}}>2</b></>, <>5 + 2 = <b style={{color:pal.violT}}>7</b> posti, scegline <b style={{color:pal.violT}}>2</b></>)}</>]].map(([what,worked],i)=>(
            <div key={i} style={{display:"flex",gap:"0.6rem",alignItems:"flex-start",
              marginBottom:i<2?"0.5rem":"0.6rem"}}>
              <span style={{flexShrink:0,width:25,height:25,borderRadius:"50%",
                background:FILL(pal.viol),color:"#fff",display:"flex",alignItems:"center",
                justifyContent:"center",fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
                fontWeight:800,marginTop:"0.1rem"}}>{i+1}</span>
              <div style={{minWidth:0}}>
                <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.5}}>{what}</div>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
                  color:pal.ink,marginTop:"0.1rem"}}>{worked}</div>
              </div>
            </div>
          ))}
          <div style={{borderTop:`1px solid ${pal.viol}44`,paddingTop:"0.55rem",
            fontFamily:"'DM Mono',monospace",fontSize:"clamp(1.12rem,4.4vw,1.3rem)",
            fontWeight:800,color:TXT(pal.viol, dark),textAlign:"center"}}>
            C(k + n − 1, n − 1)
          </div>
          <div style={{fontSize:"1.12rem",color:pal.ink2,lineHeight:1.45,textAlign:"center",
            marginTop:"0.15rem"}}>{tr(<>
            k things, n boxes
          </>, <>k cose, n scatole</>)}</div>
        </div>
      </div>

      {/* The one case every reader doubts, said before they meet it. */}
      <div style={{borderRadius:12,padding:"0.7rem 0.9rem",marginBottom:"0.9rem",
        background:dark?`${pal.gold}14`:`${pal.gold}0a`,border:`1.5px solid ${pal.gold}66`}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
          letterSpacing:"0.08em",textTransform:"uppercase",color:TXT(pal.gold, dark),
          marginBottom:"0.25rem"}}>{tr(<>the empty box</>, <>la scatola vuota</>)}</div>
        <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.65}}>{tr(<>
          A box that gets nothing is a fence with nothing on one side: two fences
          touching, or one hard against an end. Those rows are legal and already
          counted.
        </>, <>Una scatola che non riceve niente è una barra con niente da una parte: due barre attaccate, o una appoggiata a un'estremità. Quelle file sono lecite e già contate.</>)}</div>
      </div>
    </motion.div>


    {/* THESE THREE WERE THREE BEATS OF A ROUTE. The playground, the formula
        it comes to and the same picture written as an equation are one
        argument told once, and a reader who has reached the algebra and
        wants to look again at the row of stars that produced it should find
        it by scrolling, not by walking back through a carousel. One column.
        The route earned its keep on slides whose parts are a sequence; this
        is a single thing seen from three sides. */}
    <>
    {/* Playground */}
    <div style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",
      border:`2px solid ${pal.viol}55`,
      boxShadow:dark?`0 8px 32px ${pal.viol}22`:`0 6px 24px ${pal.viol}12`}}>

      <div style={{background:dark?"linear-gradient(135deg,#1a0e30,#2a1848)":"linear-gradient(135deg,#3a1890,#6030c0)",
        padding:"0.7rem 1.2rem",display:"flex",flexWrap:"wrap",gap:"0.15rem 0.85rem",justifyContent:"space-between",alignItems:"center"}}>
        <div>
          {/* The header reports the STRUCTURE, which is the thing that
              never changes, instead of a score for a task nobody set. */}
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",
            color:"rgba(255,255,255,0.78)"}}>{tr(<>
            fences standing in places
          </>, <>barre che stanno in dei posti</>)}</div>
          <motion.div key={`${b1}-${b2}`} initial={{scale:1.2,opacity:0}} animate={{scale:1,opacity:1}}
            transition={{type:"spring",stiffness:420,damping:18}}
            style={{fontFamily:"'DM Mono',monospace",fontSize:"1.5rem",fontWeight:800,
              color:"#fff",lineHeight:1.2}}>
            {tr(<>{b1+1} and {b2+1} <span style={{fontSize:"1.03rem",fontWeight:400,
              color:"rgba(255,255,255,0.78)"}}>of 7</span></>, <>{b1+1} e {b2+1} <span style={{fontSize:"1.03rem",fontWeight:400,
              color:"rgba(255,255,255,0.78)"}}>su 7</span></>)}
          </motion.div>
        </div>
        {/* FCOLS ARE PAPER COLOURS AND THIS IS A VIOLET FILL. The three
            counts were painted in the flavour hues used everywhere else
            on the slide, which are chosen to be read on white: the
            chocolate brown measured under 2:1 against this header and
            the number was effectively invisible. These are the same
            three hues lifted until they read on the fill, and they are
            used nowhere else. */}
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.4rem",color:"#fff",fontWeight:800}}>
          {scoops.map((s,i)=>(
            <span key={i}>{i>0&&" + "}<span style={{color:FCOLS_ON_FILL[i]}}>{s}</span></span>
          ))} = 5 ★
        </div>
      </div>

      <div className="kaus-cardx" style={{padding:"1rem 1.1rem",background:dark?"#0e0818":"#f8f4ff"}}>

        {/* The row of stars and bars */}
        <div style={{marginBottom:"1rem"}}>
          {/* NOTHING TO ACHIEVE HERE. One line saying what the two
              controls do, and then the row. The reader is not being set
              a task; they are being shown a thing that does not change.  */}
          <div style={{textAlign:"center",marginBottom:"0.7rem",
            fontSize:"1.2rem",color:pal.ink,lineHeight:1.6}}>{tr(<>
            Slide the two fences anywhere you like. Watch what changes, and
            watch what does not.
          </>, <>Fai scivolare le due barre dove vuoi. Guarda che cosa cambia, e che cosa no.</>)}</div>
          <div style={{display:"flex",gap:5,alignItems:"center",justifyContent:"center",
            marginBottom:"0.6rem"}}>
            {seq.map((type,i)=>(
              <motion.div key={i} layout transition={{type:"spring",stiffness:400,damping:30}}>
                {type==="bar"
                  ? <div style={{width:10,height:44,background:pal.violF,borderRadius:2,
                      display:"flex",alignItems:"center",justifyContent:"center"}}>
                      <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
                        color:"rgba(255,255,255,0.9)",fontWeight:700,
                        writingMode:"vertical-rl"}}>|</span>
                    </div>
                  : <motion.div
                      style={{width:34,height:44,borderRadius:9,
                        background:i<b1?`${FCOLS[0]}30`:i<b2?`${FCOLS[1]}30`:`${FCOLS[2]}30`,
                        border:`2px solid ${i<b1?FCOLS[0]:i<b2?FCOLS[1]:FCOLS[2]}50`,
                        display:"flex",alignItems:"center",justifyContent:"center",
                        fontSize:"1.3rem"}}>
                      ★
                    </motion.div>
                }
              </motion.div>
            ))}
          </div>

          {/* Bar controls. TWO HARD COLUMNS CUT THE SECOND ONE IN HALF on
              a 360px screen: "fence 2" plus its two arrows needs about
              150px and a hard 1fr gave it roughly 120, and the card clips
              its overflow, so the right-hand arrow was simply gone. They
              fold to one column when there is not room for two. */}
          <div style={{display:"grid",
            gridTemplateColumns:"repeat(auto-fit,minmax(min(150px, 100%), 1fr))",
            gap:"0.5rem"}}>
            {[0,1].map(bi=>(
              <div key={bi} style={{display:"flex",alignItems:"center",gap:"0.4rem",
                padding:"0.4rem 0.65rem",borderRadius:9,
                background:dark?"rgba(96,48,192,0.12)":"rgba(96,48,192,0.11)",
                border:`1px solid ${pal.viol}25`}}>
                {tr(<><span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",
                  color:pal.violT,fontWeight:700}}>fence {bi+1}</span></>, <><span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",
                  color:pal.violT,fontWeight:700}}>barra {bi+1}</span></>)}
                <div style={{display:"flex",gap:3,flex:1,justifyContent:"flex-end"}}>
                  {["←","→"].map((dir,di)=>(
                    <motion.button key={dir} whileHover={{scale:1.12,boxShadow:`0 3px 10px ${pal.viol}55`}} whileTap={{scale:0.9}}
                      onClick={()=>moveBar(bi,di===0?-1:1)}
                      // THE ONLY FOUR CONTROLS ON THE SLIDE WERE NAMELESS.
                      // The glyph inside is aria-hidden, correctly, since an
                      // arrow read out tells nobody anything, but nothing
                      // replaced it: a screen reader met four buttons with no
                      // name at all on the one playground this slide has.
                      aria-label={tr(`Move fence ${bi+1} ${di===0?"left":"right"}`, `Sposta la barra ${bi+1} ${di===0?"left":"right"}`)}
                      // 28 by 28 is the smallest control in the application
                      // and it is a pair of arrows somebody has to press
                      // repeatedly to move a fence. The drawn square stays
                      // 28 (a bigger one would make the row of fences a row
                      // of blocks); the TARGET is 44 on both axes, taken out
                      // of the padding around it, which costs nothing because
                      // the row has the space.
                      style={{width:28,height:28,minWidth:44,minHeight:44,
                        padding:0,borderRadius:6,border:"none",
                        backgroundColor:"transparent",color:"#fff",cursor:"pointer",
                        display:"grid",placeItems:"center",
                        fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700}}>
                      <span aria-hidden="true" style={{width:28,height:28,borderRadius:6,
                        background:pal.violF,display:"grid",placeItems:"center"}}>{dir}</span>
                    </motion.button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Gelato cones, live update. */}
        <div style={{display:"flex",gap:"0.5rem",marginBottom:"0.75rem"}}>
          {FLAVORS.map((name,i)=>(
            <motion.div key={i} layout
              style={{flex:1,borderRadius:12,overflow:"hidden",
                border:`1.5px solid ${FCOLS[i]}50`,
                background:dark?`${FCOLS[i]}10`:`${FCOLS[i]}07`}}>
              {/* THREE CARDS IN A ROW HAVE A THIRD OF THE WIDTH EACH:
                  measured, sixty-eight pixels of inner width at 360 for a
                  header reading "🍓 Strawberry". The size used to be fluid
                  down to 0.68rem, under eleven pixels, to hold that on one
                  line. It takes two lines instead now, with the same two
                  lines reserved in all three cards so the scoop counts
                  under them stay level. */}
              <div style={{padding:"0.4rem 0.15rem",
                background:dark?`${FCOLS[i]}22`:`${FCOLS[i]}14`,
                borderBottom:`1px solid ${FCOLS[i]}30`,textAlign:"center"}}>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"max(12.4px, 0.78rem)",
                  lineHeight:1.25,minHeight:"2.5em",display:"flex",alignItems:"center",
                  justifyContent:"center",overflowWrap:"anywhere",
                  color:TXT(FCOLS[i], dark),fontWeight:700}}>{name}</div>
              </div>
              <div style={{padding:"0.5rem",textAlign:"center"}}>
                <motion.div key={scoops[i]} initial={{scale:1.5}} animate={{scale:1}}
                  transition={{type:"spring",stiffness:300}}
                  style={{fontFamily:"'DM Mono',monospace",fontSize:"1.7rem",
                    color:TXT(FCOLS[i], dark),fontWeight:700,lineHeight:1}}>
                  {scoops[i]}
                </motion.div>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.03rem",
                  color:TXT(FCOLS[i], dark)}}>
                  {scoops[i]===1?tr("scoop", "pallina"):tr("scoops", "palline")}
                </div>
                <div style={{display:"flex",flexWrap:"wrap",gap:2,
                  justifyContent:"center",marginTop:"0.3rem"}}>
                  {Array.from({length:scoops[i]}).map((_,j)=>(
                    <div key={j} style={{width:10,height:10,borderRadius:"50%",
                      background:FCOLS[i],opacity:0.7}}/>
                  ))}
                </div>
              </div>
            </motion.div>
          ))}
        </div>

        {/* WHAT THE FOUR ORDERS WERE FOR, said once they are done, and
            said BEFORE the question rather than after it. The panel that
            used to sit in this slot fired only on finding all 21 splits,
            which almost nobody did and which was a collection prize
            rather than an idea; it could sit below the question because
            it was a reward. This one is the reading of the playground
            the question is then asked about, so it goes between the two.
            Underneath it arrived after its own conclusion had already
            been examined. */}
        {askShown&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}
          style={{marginBottom:"0.7rem",borderRadius:12,padding:"0.8rem 0.95rem",
            border:`2px solid ${pal.viol}`,background:dark?`${pal.viol}18`:`${pal.viol}0c`}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:800,
            color:pal.ink,lineHeight:1.4,marginBottom:"0.3rem"}}>{tr(<>
            One of these changed while you dragged. The other did not.
          </>, <>Uno di questi è cambiato mentre trascinavi. L'altro no.</>)}</div>
          <div style={{display:"grid",gap:"0.4rem",marginBottom:"0.5rem",
            gridTemplateColumns:"repeat(auto-fit,minmax(min(150px, 100%), 1fr))"}}>
            {[[tr("what changed", "che cosa è cambiato"),tr("the split, 2+1+2 or 5+0+0 or anything else", "la divisione, 2+1+2 o 5+0+0 o qualunque altra"),pal.gold],
              [tr("what did not", "che cosa no"),tr("five stars, two fences, seven places", "cinque stelle, due barre, sette posti"),pal.viol]].map(([h,t,c])=>(
              <div key={h} style={{borderRadius:12,padding:"0.55rem 0.7rem",
                background:dark?`${c}18`:`${c}0c`,border:`1.5px solid ${c}66`}}>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"max(12.4px, 0.78rem)",fontWeight:800,
                  letterSpacing:"0.08em",textTransform:"uppercase",color:TXT(c, dark),
                  marginBottom:"0.2rem"}}>{h}</div>
                <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.5}}>{t}</div>
              </div>
            ))}
          </div>
          <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.68}}>{tr(<>
            So an order is never a thing you build out of scoops. It is a choice of{" "}
            <b style={{color:pal.violT,fontWeight:800}}>which two of the seven places
            hold a fence</b>, and nothing else. Count those choices and you have
            counted the orders.
          </>, <>Quindi un ordine non è mai una cosa che costruisci con le palline. È una scelta di <b style={{color:pal.violT,fontWeight:800}}>quali due dei sette posti hanno una barra</b>, e nient'altro. Conta quelle scelte e hai contato gli ordini.</>)}</div>
        </motion.div>}

        {askShown&&
          <MCQ dark={dark} topic={tr("Call the total", "Di' il totale")} accent={pal.viol} flavour="predict"
            coachTip={tr("Stop thinking about scoops. Count what you have actually been moving, and count the places you can put it.", "Smetti di pensare alle palline. Conta quello che hai davvero spostato, e conta i posti in cui puoi metterlo.")}
            q={<>{tr(<>Nothing on this row ever moved except the two fences, and there are seven
              places for them to stand in.
              {" "}
              How many different placements of the two fences are there in all?</>, <>In questa fila non si è mai mosso niente tranne le due barre, e ci sono sette posti in cui possono stare. Quante sistemazioni diverse delle due barre ci sono in tutto?</>)}</>}
            options={["21","42","49","10"]}
            wrongNotes={[
              null,
              tr("42 is 7 × 6, which places the fences one after the other and so counts every placement twice, once in each order. The two fences are identical.", "42 è 7 × 6, che mette le barre una dopo l'altra e quindi conta ogni sistemazione due volte, una in ciascun ordine. Le due barre sono identiche."),
              tr("7² allows both fences to stand in the same place. They need two different places out of the seven.", "7² lascia entrambe le barre nello stesso posto. Hanno bisogno di due posti diversi su sette."),
              tr("Far too few for a choice of two out of seven. Even placing them in order gives 7 × 6 = 42, and halving that for the identical pair still leaves 21.", "Decisamente troppo poche per una scelta di due su sette. Anche metterle in ordine dà 7 × 6 = 42, e dimezzarlo per la coppia identica lascia comunque 21."),
            ]}
            correct={0}
            explanation={<>
              <ExFormula dark={dark} accent={pal.viol} formula="C(7,2) = (7 × 6) / 2 = 21"
                caption={<>{tr(<>Two fences chosen out of seven places, and the two fences are interchangeable.</>, <>Due barre scelte su sette posti, e le due barre sono intercambiabili.</>)}</>}/>
              <ExNote dark={dark} accent={pal.viol} label={tr("Why the other three", "Perché le altre tre")}>
                {tr(<><strong>42</strong> is 7 × 6, which is the same count with the two fences treated
                as telling apart: swapping them gives the same scoop order, so it double counts.
                <strong> 49</strong> is 7², which would let both fences stand in one place and
                counts each pair twice on top of that. <strong>10</strong> counts the five scoops
                instead of the seven places, and the scoops were never the thing moving.
              </>, <><strong>42</strong> è 7 × 6, che è lo stesso conteggio con le due barre trattate come distinguibili: scambiarle dà lo stesso ordine di palline, quindi conta due volte.<strong> 49</strong> è 7², che lascerebbe entrambe le barre in un posto e in più conta ogni coppia due volte. <strong>10</strong> conta le cinque palline invece dei sette posti, e le palline non erano mai la cosa che si muoveva.</>)}</ExNote>
            </>}
            takeaway={<>{tr(<>Once you see that only the fences move, the ice cream has gone and what is left is choosing 2 places out of 7.</>, <>Appena vedi che si muovono solo le barre, il gelato è sparito e quello che resta è scegliere 2 posti su 7.</>)}</>}
            hint={tr("You have seven positions in a row and two identical markers to put into two of them. Does it matter which marker goes where?", "Hai sette posizioni in fila e due segnalini identici da mettere in due di esse. Importa quale segnalino va dove?")}
            wrongNote={tr("Count the places, not the scoops: there are seven places in the row and you are standing two fences in two of them. Then ask whether the two fences are telling apart.", "Conta i posti, non le palline: nella fila ci sono sette posti e stai mettendo due barre in due di essi. Poi chiediti se le due barre sono distinguibili.")}
      onAnswer={v=>{if(v){setTargetNamed(true)}}}/>}

        {/* NOT BEFORE THE QUESTION IT ANSWERS. The label reads "why is
            the answer C(7,2)?" and the question directly above it asks
            for that number, with 21 among the options. It used to show
            as soon as the playground had been used, so the reader could
            read the answer off the control they were about to be tested
            with. It waits for the answer now. */}
        {targetNamed&&<motion.button whileHover={{scale:1.02}} whileTap={{scale:0.98}}
          onClick={()=>setShowInsight(v=>!v)}
          style={{width:"100%",padding:"0.52rem",borderRadius:9,border:"none",
            background:dark?"rgba(96,48,192,0.15)":"rgba(96,48,192,0.11)",
            cursor:"pointer",
            fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
            fontWeight:700,color:pal.violT}}>
          {showInsight?"hide":tr("why is the answer C(7,2)?  →", "perché la risposta è C(7,2)?  →")}
        </motion.button>}
        <AnimatePresence>
          {showInsight&&<motion.div initial={{height:0,opacity:0}}
            animate={{height:"auto",opacity:1}} exit={{height:0,opacity:0}}
            style={{overflow:"hidden"}}>
            <div style={{padding:"0.75rem 0.9rem 0",fontFamily:"'Fraunces',serif",
              fontSize:"1.2rem",color:pal.ink,lineHeight:1.8}}>{tr(<>
              You have 5 stars and 2 bars, so 7 symbols in a row.
              The stars are identical and the bars are identical,
              so you only need to choose <strong style={{color:pal.violT}}>which 2 of the 7 positions</strong> the bars occupy.
              That is exactly C(7,2) = 21.
              The general formula is <strong style={{color:pal.violT}}>C(n+k−1, n−1)</strong>,
              where n = flavours, the boxes, and k = scoops, the stars.
              Here: C(3+5−1, 3−1) = C(7,2) = 21. ✓</>, <>Hai 5 stelle e 2 barre, quindi 7 simboli in fila. Le stelle sono identiche e le barre sono identiche, quindi devi solo scegliere <strong style={{color:pal.violT}}>quali 2 delle 7 posizioni</strong> occupano le barre. È esattamente C(7,2) = 21. La formula generale è <strong style={{color:pal.violT}}>C(n+k−1, n−1)</strong>, dove n = gusti, le scatole, e k = palline, le stelle. Qui: C(3+5−1, 3−1) = C(7,2) = 21. ✓</>)}</div>
          </motion.div>}
        </AnimatePresence>
      </div>
    </div>


    {/* Formula. The letters say what they say in the rest of the module:
        k stars, n-1 bars. Using n for the scoops and k for the flavours
        puts this slide at odds with the reference dictionary on the
        factorial slide and with P(n,k), C(n,k) and the power form
        everywhere else, and makes the two spellings of the formula
        disagree by a whole binomial. Every number on this slide is the
        same either way. */}


    {/* The equation half of this slide, the dictionary from scoops to
        x + y + z, has a slide of its own now. */}

    </>

    {/* ...and it waits for the first question, so the two never stand on
        the page together asking to be answered in either order. */}
    {targetNamed&&<>
    {/* THE ALGEBRA HALF OF THIS SLIDE HAD NOTHING TO DO IN IT. It drew the
        translation, scoops on one side and an equation on the other, said
        "one picture, two problems", and moved on: the reader looks at a
        correspondence being asserted and leaves without ever having used
        it. The translation is the skill the slide claims to teach, so it is
        asked for. Everything needed is in the question, and the four
        answers are the four ways the translation goes wrong: the right row
        length with the wrong thing chosen from it, a row that was never
        lengthened, and stars treated as if they could be told apart. */}
    {/* THE QUESTION CARRIES THE TRANSLATION. It used to be the bare
        line of algebra and "how many solutions is that", which asks a
        reader who has just been shown the ice cream picture to make the
        leap to an equation silently and in their head. The leap is the
        thing this slide taught, so the question says it out loud and
        asks for the count, which is the part actually being tested and
        the part the four options disagree about. */}
    <MCQ dark={dark} topic={tr("Turning an equation into a row", "Trasformare un'equazione in una fila")} accent={pal.viol} flavour="work"
      coachTip={tr("Nothing here is being arranged. The only decision in the whole problem is which places in the row hold the bars.", "Qui non si sta disponendo niente. L'unica decisione in tutto il problema è quali posti della fila hanno le barre.")}
      q={<>{tr(<>An exam asks for the whole-number solutions of{" "}
        <b style={{color:pal.violT,fontWeight:800}}>x + y + z = 4</b>, and zero is allowed
        for any of them.
        {" "}
        One solution is one way of handing out 4 identical units to three named
        variables, so x, y and z are the{" "}
        <b style={{color:pal.violT,fontWeight:800}}>boxes</b> and the 4 is the{" "}
        <b style={{color:pal.violT,fontWeight:800}}>stars</b>.
        {" "}
        How many solutions is that?</>, <>Un compito chiede le soluzioni intere di <b style={{color:pal.violT,fontWeight:800}}>x + y + z = 4</b>, e lo zero è ammesso per ciascuna. Una soluzione è un modo di dare 4 unità identiche a tre variabili con un nome, quindi x, y e z sono le <b style={{color:pal.violT,fontWeight:800}}>scatole</b> e il 4 sono le <b style={{color:pal.violT,fontWeight:800}}>stelle</b>. Quante soluzioni sono?</>)}</>}
      options={["15","35","6","81"]}
      wrongNotes={[
        null,
        tr("35 is C(7,3), which is the count for a longer row or an extra bar. Here there are 4 stars and 2 bars, so the row is 6 long and 2 of those places are bars.", "35 è C(7,3), che è il conteggio per una fila più lunga o una barra in più. Qui ci sono 4 stelle e 2 barre, quindi la fila è lunga 6 e 2 di quei posti sono barre."),
        tr("Too few by a long way: the solutions with a 4 in one place come to 3 on their own, and the ones shaped 3, 1, 0 come to 6 more. Count the row of 6 places instead.", "Troppo poche di molto: le soluzioni con un 4 in un posto sono già 3 da sole, e quelle della forma 3, 1, 0 ne fanno altre 6. Conta invece la fila di 6 posti."),
        tr("3⁴ gives each of the four units a free choice of variable, which treats the units as different from one another. They are identical, so sending the first unit to x and the second to y is the same solution as the other way round.", "3⁴ dà a ciascuna delle quattro unità una libera scelta di variabile, il che tratta le unità come diverse tra loro. Sono identiche, quindi mandare la prima unità a x e la seconda a y è la stessa soluzione del contrario."),
      ]}
      correct={0}
      explanation={<>
        <ExFormula dark={dark} accent={pal.viol} formula="C(4 + 3 − 1, 3 − 1) = C(6,2) = 15"
          caption={<>{tr(<>Four stars, three boxes, so two fences: a row of six symbols, and you
            choose which two of the six are bars.</>, <>Quattro stelle, tre scatole, quindi due barre: una fila di sei simboli, e scegli quali due dei sei sono barre.</>)}</>}/>
        <ExNote dark={dark} accent={pal.viol} label={tr("Where the other three come from", "Da dove vengono le altre tre")}>
          {tr(<><strong>35</strong> is C(7,3): three bars instead of two, which is the fence-post
          mistake, three boxes need two fences. <strong>6</strong> is C(4,2), which chooses two
          positions out of the stars alone and forgets that the bars take up room in the row
          too. <strong>81</strong> is 3⁴, which sends each star to a box independently and so
          counts the four stars as four different objects; they are identical, and that is the
          whole reason this is not a plain product.
        </>, <><strong>35</strong> è C(7,3): tre barre invece di due, che è l'errore dei pali del recinto, tre scatole vogliono due barre. <strong>6</strong> è C(4,2), che sceglie due posizioni solo tra le stelle e dimentica che anche le barre occupano posto nella fila. <strong>81</strong> è 3⁴, che manda ogni stella in una scatola in modo indipendente e quindi conta le quattro stelle come quattro oggetti diversi; sono identiche, ed è tutto il motivo per cui questo non è un semplice prodotto.</>)}</ExNote>
      </>}
      takeaway={<>{tr(<>x + y + z = 4 is four identical units handed out to three named containers.
        Once you can see the variables as the boxes and the total as the stars, there is nothing
        left to solve: it is the row you already know how to count.</>, <>x + y + z = 4 sono quattro unità identiche date a tre contenitori con un nome. Appena vedi le variabili come le scatole e il totale come le stelle, non resta niente da risolvere: è la fila che sai già contare.</>)}</>}
      hint={tr("Count the stars, then count the fences: every star, plus one fence fewer than there are variables. Four stars and two bars sit in six places.", "Conta le stelle, poi conta le barre: ogni stella, più una barra in meno di quante sono le variabili. Quattro stelle e due barre stanno in sei posti.")}
      wrongNote={tr("Count the symbols in the row before choosing anything: four stars plus two fences is six places, and three boxes need two fences, not three.", "Conta i simboli nella fila prima di scegliere qualunque cosa: quattro stelle più due barre fanno sei posti, e tre scatole vogliono due barre, non tre.")}
      onAnswer={v=>{if(v){setEqDone(true)}}}/>
    </>}

    {/* The givens, the constraint and the asked-for thing are separate
        beats in this prompt. */}
    {/* Flavour "work": the slide has just drawn the scoop order and the
        exam equation as one picture, and the question is the first chance
    {/* The slide closed on a question. The slide had just drawn the scoop order and the equation as one picture, so the question only asked for that same translation a second time. The reading ends when the reading is finished, and Practice is where it is tested. */}
    {/* The way out of the slide waits for the question, which is the
        slide's one piece of work now that the route is gone. */}
    {!(targetNamed&&eqDone)&&<StillToDo dark={dark} col={pal.gold} title={tr("Neither fence has moved yet.", "Nessuna delle due barre si è ancora mossa.")}>{tr(<>
      The row of stars and bars is back up this slide. Slide either one and watch which part of
      the row refuses to change however you push them. The rest of the slide opens once it has.
    </>, <>La fila di stelle e barre è di nuovo più su in questa slide. Fai scivolare l'una o l'altra e guarda quale parte della fila si rifiuta di cambiare per quanto le spingi. Il resto della slide si apre appena l'hai fatto.</>)}</StillToDo>}

    {targetNamed&&eqDone&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div className="kaus-cardx" style={{padding:"1rem 1.1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.11)",
        border:`1.5px solid ${pal.sage}`}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:800,
          color:pal.ink,lineHeight:1.4,marginBottom:"0.35rem"}}>{tr(<>
          A distribution turned into a choice.
        </>, <>Una distribuzione trasformata in una scelta.</>)}</div>
        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75}}>{tr(<>
          None of this was new counting. You found an{" "}
          <b style={{color:pal.sageT,fontWeight:800}}>encoding</b> that turns two
          different-looking problems into the same row of symbols. Finding the encoding is the
          skill. You already have every formula this needs.
        </>, <>Niente di tutto questo era un conteggio nuovo. Hai trovato una <b style={{color:pal.sageT,fontWeight:800}}>codifica</b> che trasforma due problemi dall'aspetto diverso nella stessa fila di simboli. Trovare la codifica è l'abilità. Hai già ogni formula che serve.</>)}</div>
      </div>
      {/* THE FOUR CORNERS, NOW THAT ALL FOUR HAVE BEEN MET. */}
      <CountingMap dark={dark}/>
      <LevelBadge dark={dark} label={tr("C(n+k-1,n-1) · stars are identical, boxes are named · n-1 fences, not n · at least one each → C(k-1,n-1)", "C(n+k-1,n-1) · le stelle sono identiche, le scatole hanno un nome · n-1 barre, non n · almeno una ciascuna → C(k-1,n-1)")}/>
      <Next dark={dark} onClick={next} label={tr("The formula the fences give →", "La formula che danno le barre →")}/>
    </motion.div>}
  </>
}

// -- S7: Double counting, and the k! between P(n,k) and C(n,k)
function COMB_S6C({next, dark}) {
  const pal=P(dark)
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  return <>
    <SlideIntro dark={dark} beats={[
      {mood:"thinking",eyebrow:"Coach Pi",
       text:tr("Once the fences are the only thing you get to choose, the count writes itself.", "Una volta che le barre sono l'unica cosa che puoi scegliere, il conteggio si scrive da solo.")},
    ]}/>
    <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
      letterSpacing:"0.09em",textTransform:"uppercase",color:pal.violT,marginBottom:"0.3rem"}}>{tr(<>
      The formula the fences give
    </>, <>La formula che danno le barre</>)}</div>
    <div className="kaus-cardx" style={{borderRadius:12,padding:"0.9rem 1.1rem",marginBottom:"0.9rem",
      background:dark?"rgba(96,48,192,0.11)":"rgba(96,48,192,0.11)",
      border:`1.5px solid ${pal.viol}28`}}>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.75rem,7.2vw,2.3rem)",letterSpacing:"-0.02em",
        color:pal.violT,fontWeight:800,marginBottom:"0.25rem",textAlign:"center",lineHeight:1.2}}>
        C(n+k−1, n−1)
      </div>
      {/* The formula's one-line gloss is the recognition cue for the
          whole slide, so it reads as one, and it names which three
          conditions have to hold before the formula may be used. */}
      <div style={{fontSize:"1.2rem",color:pal.ink,fontWeight:700,
        marginBottom:"0.6rem",textAlign:"center",lineHeight:1.5}}>
        {tr(<><b style={{color:pal.violT}}>Identical</b> things into{" "}
        <b style={{color:pal.violT}}>named</b> boxes, and a box is allowed to be{" "}
        <b style={{color:pal.violT}}>empty</b>.
      </>, <>Cose <b style={{color:pal.violT}}>identiche</b> in scatole <b style={{color:pal.violT}}>con un nome</b>, e una scatola può restare <b style={{color:pal.violT}}>vuota</b>.</>)}</div>
      <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.82}}>
        {/* The gloss directly above already says "identical things into
            named boxes, and a box is allowed to be empty", so this sentence
            opened by saying it a second time. It carries the part the gloss
            cannot: why the count comes out as a choice. */}{tr(<>
        Every way of sharing them out is one row of k stars and n−1 fences,
        so <strong style={{color:pal.violT}}>the only thing you choose is where the fences go</strong>.
      </>, <>Ogni modo di spartirle è una fila di k stelle e n−1 barre, quindi <strong style={{color:pal.violT}}>l'unica cosa che scegli è dove vanno le barre</strong>.</>)}</div>
      {/* A natural objection a textbook leaves unanswered, and answering
          it is what makes the formula memorable instead of memorised. Why
          n-1 and not n? Because the fences go BETWEEN the boxes, and n
          fields in a row need n-1 fences. The reconstruction line names
          the five scoops as the stars: saying "draw three stars and two
          bars" and then counting 7 positions is 5 symbols counted as 7. */}
      <div style={{marginTop:"0.7rem",borderLeft:`5px solid ${pal.gold}`,paddingLeft:"1rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:800,
          color:pal.ink,lineHeight:1.4,marginBottom:"0.2rem"}}>{tr(<>
          Why n−1 fences and not n?
        </>, <>Perché n−1 barre e non n?</>)}</div>
        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.7}}>{tr(<>
          Because a fence goes <b style={{color:pal.goldT,fontWeight:800}}>between two
          boxes</b>, not around one. Three boxes in a row need two fences.
        </>, <>Perché una barra va <b style={{color:pal.goldT,fontWeight:800}}>tra due scatole</b>, non attorno a una. Tre scatole in fila vogliono due barre.</>)}</div>
      </div>
      {/* FOUR CHIPS USED TO SIT HERE under the heading "Where it shows
          up": 💰 budget allocation, 🔢 solutions of x₁+x₂+x₃ = k, 📐
          polynomial expansions, 🎲 dice probabilities. Four names, no
          explanation, and the second of them is the subject of the panel
          immediately below, so it was announcing what the reader was about
          to be taught. One sentence that says what the whole family of
          problems has in common is worth more than four labels, because it
          is the thing a reader needs in an exam: not a list to recognise,
          but a shape to spot. */}
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,
        letterSpacing:"0.08em",textTransform:"uppercase",color:pal.violT,
        marginTop:"0.9rem",marginBottom:"0.45rem"}}>{tr(<>
        How to recognise one of these
      </>, <>Come riconoscerne uno</>)}</div>
      {/* THE TEST AND ITS EXAMPLES WERE ONE BLOCK. The test is three
          conditions that all have to hold, so they are shown as three, and
          the examples go underneath where they can be checked against
          them. */}
      <div className="kaus-prose" style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.65}}>{tr(<>
        You are looking at stars and bars whenever all three of these hold.
      </>, <>Hai davanti stelle e barre ogni volta che valgono tutte e tre queste cose.</>)}</div>
      <div style={{display:"grid",gap:"0.4rem",marginTop:"0.5rem",
        gridTemplateColumns:"repeat(auto-fit,minmax(min(165px, 100%),1fr))"}}>
        {[
          <>{tr(<>A <b style={{fontWeight:800}}>fixed total</b> is being shared out.</>, <>Si sta spartendo un <b style={{fontWeight:800}}>totale fisso</b>.</>)}</>,
          <>{tr(<>It goes to <b style={{fontWeight:800}}>named slots</b>, and the things being shared
            are interchangeable.</>, <>Va in <b style={{fontWeight:800}}>posti con un nome</b>, e le cose spartite sono intercambiabili.</>)}</>,
          <>{tr(<>A slot is allowed to come away with nothing.</>, <>Un posto può restare senza niente.</>)}</>,
        ].map((t,i)=>(
          <div key={i} style={{minWidth:0,padding:"0.5rem 0.65rem",borderRadius:10,
            border:`1.5px solid ${pal.viol}45`,background:dark?`${pal.viol}12`:`${pal.viol}08`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"max(12.4px, 0.88rem)",fontWeight:800,
              letterSpacing:"0.1em",color:pal.violT,marginBottom:"0.2rem"}}>{i+1}</div>
            <div className="kaus-prose" style={{fontSize:"1.2rem",color:pal.ink,
              lineHeight:1.5}}>{t}</div>
          </div>
        ))}
      </div>
      <div className="kaus-prose" style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.65,
        marginTop:"0.55rem"}}>{tr(<>
        Five million euros split between four departments in whole millions is this question. So
        is handing out eight identical sweets to three children. The words change every time; the
        stars and the fences do not.
      </>, <>Cinque milioni di euro divisi tra quattro reparti in milioni interi è questa domanda. Lo è anche dare otto caramelle identiche a tre bambini. Le parole cambiano ogni volta; le stelle e le barre no.</>)}</div>
    </div>
    <Next dark={dark} onClick={next} label={tr("The same count, in algebra →", "Lo stesso conteggio, in algebra →")}/>
  </>
}

function COMB_S6B({next, dark}) {
  const pal=P(dark)
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  return <>
    <SlideIntro dark={dark} beats={[
      {mood:"exploring",eyebrow:"Coach Pi",
       text:tr("The same count turns up wearing an equation. Same fences underneath, different clothes.", "Lo stesso conteggio compare con addosso un'equazione. Sotto, le stesse barre in un'altra veste.")},
    ]}/>
    <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
      letterSpacing:"0.09em",textTransform:"uppercase",color:pal.violT,marginBottom:"0.3rem"}}>{tr(<>
      The same count, in algebra
    </>, <>Lo stesso conteggio, in algebra</>)}</div>
    {/* THE EQUATION CASE, TAUGHT AS A PROCEDURE RATHER THAN AS A
        RESEMBLANCE, AND NOT ON THE QUESTION'S OWN NUMBERS.
        The panel used to say that an equation is a scoop problem
        wearing algebra, draw the two side by side, and stop. That
        tells a reader the two are alike and leaves them with no idea
        what to do when an exam hands them x + y + z = 12. What they
        need is the dictionary, in the order they will use it, and then
        the three steps run on a real instance.
        Two things were still wrong after that. It ran on x + y + z = 4,
        which is the exact equation the question underneath asks about,
        so the question was answered before it was asked. And it ran
        long, in small type, for a panel sitting between a playground
        and a question. It now runs on four variables and a total of 5,
        which shares no number with the question, and says about half
        as much. It is also in the chapter's own violet: it was built
        in sage, which belongs to no other part of this slide. */}
    <div style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",
      border:`2px solid ${pal.viol}`}}>
      <div style={{background:FILL(pal.viol),padding:"0.7rem 1.1rem"}}>
        {/* THE SLIDE'S NAME, SAID AGAIN TWO LINES UNDER ITSELF. The bar at
            the top of the slide reads THE SAME COUNT, IN ALGEBRA and this one
            read THE SAME THING IN ALGEBRA, the same words in the same case in
            the same font, with forty pixels between them. The card keeps the
            line that says what is actually coming. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.3rem,4.6vw,1.46rem)",
          fontWeight:800,color:"#fff",lineHeight:1.3}}>{tr(<>
          Whole-number solutions of an equation.
        </>, <>Soluzioni intere di un'equazione.</>)}</div>
      </div>
      <div style={{padding:"0.9rem 1.05rem 1rem",
        background:dark?"rgba(0,0,0,0.18)":"rgba(255,255,255,0.86)"}}>
        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.72,marginBottom:"0.7rem"}}>{tr(<>
          An exam will not mention scoops. It asks for the whole-number solutions
          of{" "}
          <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontWeight:800,
            color:TXT(pal.viol, dark)}}>a + b + c + d = 5</span>, zero allowed.
          </>, <>Un compito non parlerà di palline di gelato. Chiede le soluzioni intere di <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontWeight:800,
            color:TXT(pal.viol, dark)}}>a + b + c + d = 5</span>, zero ammesso.</>)}{/* "Same question, other words" closed this, one block under
              "the words change every time; the stars and the fences do
              not". */}
        </div>

        {/* TWO COLUMNS, NOT THREE. A naming column, a value column and a
            meaning column is three text blocks across a phone, and at
            this type size every one of them wrapped: "the variables"
            broke in half and ran into the "a, b, c, d" beside it. The
            naming column was also saying what the value already shows,
            so it is gone and the algebra itself is the left column. */}
        <div style={{borderRadius:12,overflow:"hidden",marginBottom:"0.75rem",
          border:`1.5px solid ${pal.viol}55`}}>
          <div style={{display:"grid",gridTemplateColumns:"minmax(0,1.12fr) minmax(0,1fr)",
            gap:"0.6rem",padding:"0.4rem 0.75rem",background:FILL(pal.viol)}}>
            {["algebra",tr("the row", "la fila")].map(t=>(
              <span key={t} style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
                fontWeight:800,letterSpacing:"0.07em",textTransform:"uppercase",
                color:"rgba(255,255,255,0.92)"}}>{t}</span>
            ))}
          </div>
          {[["a, b, c, d",tr("the boxes · n = 4", "le scatole · n = 4")],
            ["5",tr("the stars · k = 5", "le stelle · k = 5")],
            [tr("a may be 0", "a può essere 0"),tr("a box may get nothing", "una scatola può non ricevere niente")]].map(([a,b],i)=>(
            <div key={a} style={{display:"grid",
              gridTemplateColumns:"minmax(0,1.12fr) minmax(0,1fr)",
              gap:"0.6rem",alignItems:"baseline",padding:"0.5rem 0.75rem",
              background:i%2?(dark?"rgba(255,255,255,0.03)":"rgba(255,255,255,0.7)")
                            :(dark?`${pal.viol}12`:`${pal.viol}08`)}}>
              {/* The algebra cell holds a line that must not break: at
                  360px "a, b, c, d" split after the comma and left a
                  lone d on the next row. It keeps its full size on a
                  normal phone and steps down only where the column
                  genuinely cannot hold it. */}
              <span style={{fontFamily:"'DM Mono',monospace",
                fontSize:"clamp(1.06rem,4.6vw,1.2rem)",fontWeight:800,
                color:TXT(pal.viol, dark),lineHeight:1.4}}>{a}</span>
              <span style={{fontSize:"clamp(1.14rem,4.6vw,1.2rem)",color:pal.ink,
                lineHeight:1.45}}>{b}</span>
            </div>
          ))}
        </div>

        {/* And then the recipe, run. Not described: run. */}
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",color:pal.ink,
          lineHeight:1.95,marginBottom:"0.6rem"}}>{tr(<>
          5 stars, 4 boxes → 3 fences<br/>
          5 + 3 = 8 places, choose 3<br/>
          <span style={{fontWeight:800,color:TXT(pal.viol, dark)}}>C(8,3) = 56 solutions</span></>, <>5 stelle, 4 scatole → 3 barre<br/>5 + 3 = 8 posti, scegline 3<br/><span style={{fontWeight:800,color:TXT(pal.viol, dark)}}>C(8,3) = 56 soluzioni</span></>)}
        </div>
        <div style={{fontSize:"1.2rem",color:pal.ink2,lineHeight:1.6,marginBottom:"0.8rem"}}>{tr(<>
          One of the fifty-six is{" "}
          <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",color:pal.ink}}>★★|★|★★|</span>:
          a = 2, b = 1, c = 2, d = 0.
        </>, <>Una delle cinquantasei è <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",color:pal.ink}}>★★|★|★★|</span>: a = 2, b = 1, c = 2, d = 0.</>)}</div>

        {/* The variant every real problem actually asks, and the trick
            that reduces it to the one just learned instead of being a
            fifth formula. */}
        <div style={{paddingTop:"0.75rem",borderTop:`1px solid ${pal.viol}44`}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:800,
            color:pal.ink,lineHeight:1.4,marginBottom:"0.25rem"}}>{tr(<>
            And when every box must get at least one?
          </>, <>E quando ogni scatola deve ricevere almeno uno?</>)}</div>
          <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.7}}>{tr(<>
            Hand one to each box first. The{" "}
            <b style={{color:TXT(pal.viol, dark),fontWeight:800}}>k − n</b> left over are the
            problem you already know. Here: give out 4, one star remains,{" "}
            <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontWeight:800,
              color:TXT(pal.viol, dark)}}>C(4,3) = 4</span>. No new formula.
          </>, <>Dai prima uno a ogni scatola. I <b style={{color:TXT(pal.viol, dark),fontWeight:800}}>k − n</b> che avanzano sono il problema che conosci già. Qui: ne dai 4, resta una stella, <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontWeight:800,
              color:TXT(pal.viol, dark)}}>C(4,3) = 4</span>. Nessuna formula nuova.</>)}</div>
          {/* THE HAND-OUT, DRAWN IN THE SAME ROW THE SLIDE HAS BEEN USING.
              "Hand one to each box first" is a move on the row of stars and
              fences: four of the five stars are spoken for before anything
              is chosen, and the one left over is the whole remaining
              problem. Spent stars go pale, the free one keeps its colour,
              and the fences stay where they always were. */}
          <svg viewBox="0 0 330 82" role="img"
            aria-label={tr("The row of five stars and three fences, with four of the stars faded because one has been handed to each box in advance. One star is left at full strength, and placing that one is all that is left to decide.", "La fila di cinque stelle e tre barre, con quattro stelle sbiadite perché una è stata data in anticipo a ogni scatola. Una stella resta piena, e sistemare quella è tutto quello che resta da decidere.")}
            style={{width:"100%",maxWidth:330,display:"block",margin:"0.6rem auto 0"}}>
            {["s","f","s","f","s","f","s","s"].map((kind,i)=>{
              const x = 18 + i*38
              const free = i === 7
              /* The fences were taller than the stars were wide, so the
                 row read as three bars with specks between them. */
              if (kind === "f") return <rect key={i} x={x+13} y={18} width={5} height={32} rx={2}
                fill={pal.ink2}/>
              return <text key={i} x={x+16} y={48} textAnchor="middle" fontSize={31}
                fontWeight={800} fontFamily="'DM Mono',monospace"
                fill={free ? TXT(pal.viol, dark) : pal.ink2}
                opacity={free ? 1 : 0.38}>★</text>
            })}
            {/* One caption, centred. Two of them, one under each end of the
                row, ran into each other in the middle. */}
            {/* 16 units in a 330-unit box is 10.3px on a 320px phone,
                under the project's 11.5 floor for text inside a figure.
                18 lands it on the floor and the line, 29 characters,
                still ends 8 units inside the box at either end. */}
            <text x={165} y={76} textAnchor="middle" fontSize={18} fontWeight={700}
              fontFamily="'DM Mono',monospace" fill={pal.ink2}>{tr(<>
              four paid out, one still free
            </>, <>quattro pagate, una ancora libera</>)}</text>
          </svg>
        </div>
      </div>
    </div>
    <Next dark={dark} onClick={next} label={tr("The same pile, counted twice →", "Lo stesso mucchio, contato due volte →")}/>
  </>
}

function COMB_S7({next,dark}){
  const pal=P(dark)
  const[n,setN]=useState(5)
  const[k,setK]=useState(3)
  // Set the first time either slider is dragged: the slide says nothing
  // until the two counts have actually been made to move.
  const[moved,setMoved]=useState(false)
  const[showList,setShowList]=useState(false)
  const[ans,setAns]=useState(null)
  const ok=ans
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",8000)},[])

  function fact(x){let r=1;for(let i=2;i<=x;i++)r*=i;return r}
  function D(n,k){return fact(n)/fact(n-k)}   // ordered picks, printed as P(n,k)
  function C(n,k){return fact(n)/(fact(k)*fact(n-k))}

  const dispVal = k<=n ? D(n,k) : 0
  const combVal = k<=n ? C(n,k) : 0

  // Tiny example: n=4 letters A B C D, k=2 → list all D(4,2)=12
  const ITEMS=["A","B","C","D","E","F"]
  const COLS=["#c04030","#3060c0","#308050","#c08030","#7030c0","#208080"]
  const allDisp=[]
  if(n<=6&&k<=3){
    const pool=ITEMS.slice(0,n)
    function gen(cur,remaining){
      if(cur.length===k){allDisp.push([...cur]);return}
      for(const item of remaining){
        gen([...cur,item],remaining.filter(x=>x!==item))
      }
    }
    gen([],pool)
  }



  return<>
    {/* ONE COLUMN. The sliders, the repetition variant and the method behind
        the relation all answer the same question, and the method in particular
        refers back to the two numbers the sliders print. */}
    <>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}}>
      <div className="kaus-eyebrow" style={{display:"flex",alignItems:"center",gap:"0.55rem",marginBottom:"1.3rem"}}>
        <div style={{width:"20px",height:"3px",borderRadius:"2px",background:pal.viol,flexShrink:0}}/>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700,
          color:pal.violT,textTransform:"uppercase",letterSpacing:"0.1em"}}>{tr(<>
          Double counting
        </>, <>Doppio conteggio</>)}</div>
      </div>
      {/* THE FORMULA USED TO BE THE FIRST THING ON THE SLIDE, at 2.3rem,
          with three labelled cards under it: WHERE IT SITS, SAME AS P(n,k),
          THE KEY LINK. Three facts to file away about an object the reader
          had not yet been given a reason to want, and the formula itself,
          n!/(n−k)! — handed over whole, which is precisely the expression
          every student carries around without ever knowing why there is a
          factorial on the bottom.
          Simone's rule: ask why the thing exists before taking what it
          says. So the case comes first, in situations the reader has
          already counted; the falling chain is written out as they would
          actually count it; and the factorial form arrives last, as a
          shorthand for cancelling the part of the chain nobody used. The
          naming note stays, shrunk to the one line it deserves, and
          D = C × k! is left to the panel further down that actually argues
          for it. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:700,
        color:pal.ink,lineHeight:1.35,marginBottom:"0.8rem",textAlign:"center"}}>{tr(<>
        The line-ups and the teams were the same pile, counted twice.
      </>, <>Le formazioni e le squadre erano lo stesso mucchio, contato due volte.</>)}</div>

      {/* THREE PARAGRAPHS OF THE SAME SIZE STOOD HERE, 1503px of them, with
          nothing to look at until the sliders. Two of the three were doing
          one job. The first re-told the relay page, 60 line-ups swept into
          10 teams, which is the summary Simone has said twice he does not
          want, and the second opened by naming the six the first had just
          arrived at. The slide's own point is the six and where it comes
          from, so it starts there, and "the same pile counted twice" is the
          heading above and the argument below, which is twice already. */}
      <p style={{fontSize:"1.3rem",lineHeight:1.68,color:pal.ink,margin:"0 0 0.85rem"}}>{tr(<>
        The six you divided by on the relay page did not come from the five runners, and it did
        not come from the relay. It is <b style={{color:pal.sandT,fontWeight:800}}>3!, the number
        of ways to order the three you took</b>.
      </>, <>Il sei per cui hai diviso nella pagina della staffetta non veniva dai cinque corridori, e non veniva dalla staffetta. È <b style={{color:pal.sandT,fontWeight:800}}>3!, il numero di modi di ordinare i tre che hai preso</b>.</>)}</p>
      <p style={{fontSize:"1.3rem",lineHeight:1.68,color:pal.ink,margin:"0 0 0.85rem"}}>
        {tr(<><b style={{color:pal.sandT,fontWeight:800}}>Which means it would be the same six whether you were picking from five runners or from five hundred.</b> The sliders below are there to let you refuse to believe that.
      </>, <><b style={{color:pal.sandT,fontWeight:800}}>Il che vuol dire che sarebbe lo stesso sei sia scegliendo tra cinque corridori sia tra cinquecento.</b> Gli slider qui sotto sono lì per lasciarti rifiutare di crederci.</>)}</p>
      <div style={{textAlign:"center",fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",
        fontWeight:800,color:pal.violT,lineHeight:1.5,margin:"0 0 0.9rem",
        overflowWrap:"anywhere"}}>
        P(n,k) = C(n,k) × k!
        <div style={{fontFamily:"'Inter',sans-serif",fontSize:"1.03rem",fontWeight:600,
          color:pal.ink2,marginTop:"0.3rem"}}>{tr(<>ordered picks · unordered teams · orderings of each team</>, <>scelte ordinate · squadre non ordinate · ordinamenti di ogni squadra</>)}</div>
      </div>
      <p style={{fontSize:"1.3rem",lineHeight:1.68,color:pal.ink,margin:"0 0 0.9rem"}}>{tr(<>
        Nobody proved that line. It holds because <b style={{color:pal.sandT,fontWeight:800}}>both sides are counting the same pile</b>: on the
        left you fill the slots one at a time, on the right you choose the team first and then
        line it up. Two honest counts of one collection have no way of disagreeing, and that is
        the whole argument.
      </>, <>Nessuno ha dimostrato quella riga. Vale perché <b style={{color:pal.sandT,fontWeight:800}}>entrambi i lati contano lo stesso mucchio</b>: a sinistra riempi i posti uno alla volta, a destra scegli prima la squadra e poi la metti in fila. Due conteggi corretti della stessa raccolta non hanno modo di non andare d'accordo, ed è tutto il ragionamento.</>)}</p>
      <p style={{fontSize:"1.2rem",lineHeight:1.65,color:pal.ink2,margin:"0 0 0.9rem"}}>{tr(<>
        One aside on names, so a textbook cannot throw you: Italian books write{" "}
        <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace"}}>D(n,k)</span>, for{" "}
        <i>disposizioni</i>, where this chapter writes{" "}
        <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace"}}>P(n,k)</span>. Same object, same formula.
      </>, <>Una nota sui nomi, così un libro non ti spiazza: i libri italiani scrivono spesso <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace"}}>D(n,k)</span>, per <i>disposizioni</i>, dove questo capitolo scrive <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace"}}>P(n,k)</span>. Stesso oggetto, stessa formula.</>)}</p>
    </motion.div>

    {/* Interactive explorer */}
    <div style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",
      border:`2px solid ${pal.viol}55`,
      boxShadow:dark?`0 8px 32px ${pal.viol}22`:`0 6px 24px ${pal.viol}12`}}>

      <div style={{background:dark?"linear-gradient(135deg,#1a0e30,#2a1848)":"linear-gradient(135deg,#3a1890,#6030c0)",
        padding:"0.75rem 1.2rem",display:"flex",justifyContent:"space-between",alignItems:"center"}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",color:"rgba(255,255,255,0.72)"}}>{tr(<>
          P({n},{k}), ordered selections
        </>, <>P({n},{k}), scelte ordinate</>)}</div>
        <motion.div key={`${n}-${k}`} initial={{scale:1.35,opacity:0}} animate={{scale:1,opacity:1}}
          transition={{type:"spring",stiffness:280,damping:20}}
          style={{fontFamily:"'DM Mono',monospace",fontSize:"1.5rem",color:"#fff",fontWeight:700,
            letterSpacing:"-0.02em"}}>
          {k<=n?dispVal.toLocaleString(tr("en-GB", "it-IT")):"·"}
        </motion.div>
      </div>

      <div style={{padding:"0.9rem 1rem",background:dark?"#0e0818":"#f8f4ff"}}>

        {/* Sliders */}
        {[
          {label:tr("n · total objects", "n · oggetti totali"),val:n,set:v=>{setN(v);if(k>v)setK(v)},min:2,max:6,col:pal.warm},
          {label:tr(`k · how many to arrange (max ${n})`, `k · quanti disporre (max ${n})`),val:k,set:setK,min:1,max:n,col:pal.sage},
        ].map(({label,val,set,col,min,max})=>(
          <div key={label} style={{marginBottom:"0.55rem"}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",
              fontWeight:700,color:TXT(col, dark),marginBottom:"0.25rem"}}>{label}</div>
            <RangeSlider value={val} min={min} max={max} step={1} onChange={v=>{set(v);setMoved(true)}} color={col} dark={dark}
              ariaLabel={label} valueText={`${label} = ${val}`}/>
          </div>
        ))}

        {/* The three-way comparison. The columns fold to one on a narrow
            screen and the two supporting lines are legible sizes. Three
            hard 1fr columns put a whole formula, a label and a caption
            into about 90px each on a phone, so n!/(k!·(n-k)!) breaks
            across three lines at 0.85rem and the captions sit under the
            readable floor. */}
        <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(155px, 100%), 1fr))",
          gap:"0.45rem",marginBottom:"0.8rem"}}>
          {[
            {label:tr("Ordered P(n,k)", "Ordinate P(n,k)"),formula:`n!/(n−k)!`,val:dispVal,col:pal.viol,
             sub:tr("ordered, no repetition", "ordinate, senza ripetizione")},
            {label:tr("Combinations C(n,k)", "Combinazioni C(n,k)"),formula:`n!/(k!·(n−k)!)`,val:combVal,col:pal.sage,
             sub:tr("unordered", "non ordinate")},
            {label:tr("k! orderings each", "k! ordinamenti ciascuna"),formula:`k! = ${fact(k)}`,val:fact(k),col:pal.warm,
             sub:"D = C × k!"},
          ].map(({label,formula,val,col,sub})=>(
            <div key={label} style={{padding:"0.55rem 0.65rem",borderRadius:12,textAlign:"center",
              background:dark?`${col}12`:`${col}08`,border:`1.5px solid ${col}35`}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",
                color:TXT(col, dark),fontWeight:700,marginBottom:"0.15rem",lineHeight:1.3}}>{label}</div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",
                color:pal.ink2,marginBottom:"0.25rem"}}>{fixExp(formula)}</div>
              <motion.div key={val} initial={{scale:1.3}} animate={{scale:1}}
                transition={{type:"spring",stiffness:420,damping:17}}
                style={{fontFamily:"'DM Mono',monospace",fontSize:"2rem",
                  fontWeight:800,color:TXT(col, dark),lineHeight:1.1}}>{val.toLocaleString(tr("en-GB", "it-IT"))}</motion.div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.12rem",
                color:pal.ink2,marginTop:"0.2rem",fontStyle:"italic"}}>{sub}</div>
            </div>
          ))}
        </div>

        {/* Equation D = C × k! */}
        <div style={{padding:"0.55rem 0.9rem",borderRadius:9,marginBottom:"0.75rem",
          background:dark?"rgba(96,48,192,0.12)":"rgba(96,48,192,0.11)",
          border:`1.5px solid ${pal.viol}30`,textAlign:"center"}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.4rem",color:pal.violT,fontWeight:800}}>
            D({n},{k}) = <span style={{color:pal.sageT}}>C({n},{k})</span> × <span style={{color:pal.warmT}}>{k}!</span>
            {" = "}<span style={{color:pal.sageT}}>{combVal}</span> × <span style={{color:pal.warmT}}>{fact(k)}</span>
            {" = "}{dispVal.toLocaleString(tr("en-GB", "it-IT"))}
          </div>
        </div>

        {/* THERE USED TO BE A "CHANGE / WATCH / IT PROVES" GRID HERE. See the
            note on Upshot: the one claim in it, that the ratio is k! whatever
            n does, now sits under the sliders instead of over them, where it
            reads as the thing the reader just watched happen. */}

        {/* List every arrangement for small cases. */}
        {n<=6&&k<=3&&<div>
          <motion.button whileHover={{scale:1.015,background:dark?"rgba(96,48,192,0.18)":"rgba(96,48,192,0.12)"}} whileTap={{scale:0.96}}
            onClick={()=>setShowList(v=>!v)}
            style={{width:"100%",padding:"0.45rem",borderRadius:6,border:"none",
              cursor:"pointer",background:dark?"rgba(96,48,192,0.1)":"rgba(96,48,192,0.11)",
              fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,color:pal.violT}}>
            {showList?tr(`hide all ${dispVal} arrangements`, `nascondi tutte le ${dispVal} disposizioni`):tr(`list all ${dispVal} arrangements →`, `elenca tutte le ${dispVal} disposizioni →`)}
          </motion.button>
          <AnimatePresence>
            {showList&&<motion.div initial={{height:0,opacity:0}}
              animate={{height:"auto",opacity:1}} exit={{height:0,opacity:0}}
              style={{overflow:"hidden"}}>
              <div style={{paddingTop:"0.6rem",display:"flex",flexWrap:"wrap",gap:"0.3rem"}}>
                {allDisp.map((perm,i)=>(
                  <div key={i} style={{display:"flex",gap:"0.2rem",
                    padding:"0.25rem 0.4rem",borderRadius:6,
                    background:dark?"rgba(96,48,192,0.12)":"rgba(96,48,192,0.11)",
                    border:`1px solid ${pal.viol}25`}}>
                    {perm.map((item,j)=>(
                      <span key={j} style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",
                        fontWeight:700,color:TXT(COLS[ITEMS.indexOf(item)], dark)}}>
                        {item}
                      </span>
                    ))}
                  </div>
                ))}
              </div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
                color:pal.ink2,fontStyle:"italic",marginTop:"0.4rem"}}>
                {tr(<>{allDisp.length} arrangements: <span style={{color:pal.sageT,fontWeight:700}}>{combVal} groups</span>
                {" × "}<span style={{color:pal.warmT,fontWeight:700}}>{fact(k)} orderings</span> each
              </>, <>{allDisp.length} disposizioni: <span style={{color:pal.sageT,fontWeight:700}}>{combVal} gruppi</span> × <span style={{color:pal.warmT,fontWeight:700}}>{fact(k)} ordinamenti</span> ciascuno</>)}</div>
            </motion.div>}
          </AnimatePresence>
        </div>}
      </div>
    </div>

    <Upshot dark={dark} accent={pal.viol} label={tr("why the ratio holds", "perché il rapporto regge")}>{tr(<>
      Move the </>, <>Muovi lo slider </>)}<Hi dark={dark} accent={pal.viol}>n</Hi>{tr(<> slider and both numbers go anywhere you
      like, while the ratio between them refuses to follow: it stays at k!, whatever the pool
      is. That is the claim. k! corrects for ordering the k you took, and the size of the
      pool has no say in it at all.
    </>, <> e i due numeri vanno dove vuoi, mentre il rapporto tra loro si rifiuta di seguirli: resta a k!, qualunque sia il gruppo. È questa l'affermazione. k! corregge per l'ordine dei k che hai preso, e la grandezza del gruppo non ha voce in capitolo.</>)}</Upshot>

    {/* With repetition variant */}
    <div className="kaus-cardx" style={{borderRadius:12,padding:"0.85rem 1.1rem",marginBottom:"0.9rem",
      background:dark?"rgba(96,48,192,0.11)":"rgba(96,48,192,0.11)",
      border:`1.5px solid ${pal.viol}28`}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,
        color:pal.violT,marginBottom:"0.35rem",letterSpacing:"0.06em",textTransform:"uppercase"}}>{tr(<>
        Arrangements with repetition
      </>, <>Disposizioni con ripetizione</>)}</div>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"2rem",fontWeight:800,
        color:pal.violT,marginBottom:"0.5rem"}}>
        nᵏ
      </div>
      {/* THREE SEPARATE MOVES USED TO RUN TOGETHER IN ONE SENTENCE HERE:
          why the formula is n to the k, what the thing is called, and how it
          differs from the formula directly above it. The one that matters is
          the last, and it arrived last and smallest. It is the closing line
          on its own rule now, and the naming is a quiet aside rather than a
          clause inside the argument. */}
      <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.7,marginBottom:"0.55rem"}}>{tr(<>
        Pick the same element as often as you like and nothing ever leaves the pool,
        so every one of the k slots still has all{" "}
        <b style={{color:pal.violT,fontWeight:800}}>n</b> choices.
      </>, <>Scegli lo stesso elemento quante volte vuoi e niente lascia mai il gruppo, quindi ognuno dei k posti ha ancora tutte le <b style={{color:pal.violT,fontWeight:800}}>n</b> scelte.</>)}</div>
      {/* A BLOCK THAT SAYS OUT LOUD WHY IT IS FILLER. "It is here only so
          all four cases can be read against each other" was the slide
          admitting that this paragraph is not carrying the argument, and
          the four cases are read against each other on the slide before
          this one now. What survives is the one thing a reader needs here:
          that this count and the one above it already have two names. */}
      <div className="kaus-prose" style={{fontSize:"1.12rem",color:pal.ink2,lineHeight:1.55,
        marginBottom:"0.6rem"}}>{tr(<>
        The same count you met as permutations with repetition, wearing a second name.
      </>, <>Lo stesso conteggio che hai incontrato come disposizioni con ripetizione, con un secondo nome.</>)}</div>
      <div style={{borderTop:`1px solid ${pal.viol}3d`,paddingTop:"0.6rem",
        fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,
        color:pal.ink,lineHeight:1.5}}>{tr(<>
        The only thing separating this from P(n,k) = n!/(n−k)! is whether a pick
        takes its option away.
      </>, <>L'unica cosa che separa questo da P(n,k) = n!/(n−k)! è se una scelta toglie la sua opzione.</>)}</div>
    </div>

    {/* THIS CARD WAS GOLD ON A VIOLET SLIDE. Every slide in this chapter
        declares the same accent, and a card painted in a hue that appears
        nowhere else on its own slide reads as having wandered in from
        another chapter: the reader looks for the connection the colour is
        promising and there is none. The route above it was sand for the
        same reason and is violet now too.

        D = C × k! is an instance of a METHOD, not a relation to memorise:
        count one collection two different ways and set the answers equal.
        Named, it becomes reusable, and it is the move behind
        C(n,k)=C(n,n−k) two slides back and behind the triangle's addition
        rule later. School books almost never name it. */}
    <div className="kaus-cardx" style={{borderRadius:16,padding:"1.1rem 1.2rem",marginBottom:"0.9rem",
      border:`2px solid ${pal.viol}`,background:dark?`${pal.viol}14`:`${pal.viol}09`}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
        letterSpacing:"0.09em",textTransform:"uppercase",color:pal.violT,marginBottom:"0.3rem"}}>{tr(<>
        The method hiding behind that relation
      </>, <>Il metodo nascosto dietro quella relazione</>)}</div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:800,color:pal.ink,
        lineHeight:1.3,marginBottom:"0.65rem"}}>{tr(<>
        Count one thing <span style={{color:pal.violT}}>two ways</span>, then set them equal.
      </>, <>Conta una cosa <span style={{color:pal.violT}}>in due modi</span>, poi poni i due uguali.</>)}</div>
      <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75,marginBottom:"0.8rem"}}>{tr(<>
        P(n,k) = C(n,k) × k! was never derived. Count the ordered selections directly, or group
        them into unordered teams and order each team. Same pile, two counts, so they agree.
        That technique has a name: <b style={{color:pal.violT,fontWeight:800}}>double counting</b>.
      </>, <>P(n,k) = C(n,k) × k! non è mai stata ricavata. Conta direttamente le scelte ordinate, o raggruppale in squadre non ordinate e ordina ogni squadra. Stesso mucchio, due conteggi, quindi vanno d'accordo. Quella tecnica ha un nome: <b style={{color:pal.violT,fontWeight:800}}>doppio conteggio</b>.</>)}</div>
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(215px, 100%), 1fr))",gap:"0.6rem"}}>
        {[
          {h:tr("You have already used it", "L'hai già usato"),b:<>{tr(<>C(n,k) = C(n,n−k) was the same move: count the subsets by who is in, or by who is out.</>, <>C(n,k) = C(n,n−k) era la stessa mossa: conta i sottoinsiemi da chi è dentro, o da chi è fuori.</>)}</>},
          /* "count one set two different ways and set the two counts
             equal" is the heading of the block this card sits in, and the
             paragraph above it. Third telling, removed. */
          {h:tr("You will use it again", "Lo userai ancora"),b:<>{tr(<>Most identities involving C(n,k) are proved exactly this way.</>, <>La maggior parte delle identità con C(n,k) si dimostra esattamente così.</>)}</>},
        ].map(({h,b},i)=>(
          <div key={i} style={{borderRadius:12,padding:"0.75rem 0.85rem",background:pal.card,
            border:`1.5px solid ${pal.viol}66`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
              letterSpacing:"0.06em",textTransform:"uppercase",color:pal.violT,marginBottom:"0.25rem"}}>{h}</div>
            {/* This card's body carries the idea of the card, so it sits
                at the 1.15rem body floor; under it, the one line that
                says what the symbol MEANS reads smaller than the label
                naming it. */}
            <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.6}}>{b}</div>
          </div>
        ))}
      </div>
    </div>
    </>

    {/* Nothing below the sliders until the sliders have been moved. The two
        numbers and their ratio are the whole observation, and they say
        nothing at all while they are sitting on the values they loaded
        with. */}
    {!moved&&<StillToDo dark={dark} title={tr("Neither slider has moved yet.", "Nessuno dei due slider si è ancora mosso.")}>{tr(<>
      The two of them are back up this slide. Move n and watch both counts take off while the
      ratio between them stays exactly where it was. Then move k and watch what that one does
      change.
    </>, <>Sono di nuovo entrambi più su in questa slide. Muovi n e guarda entrambi i conteggi decollare mentre il rapporto tra loro resta esattamente dov'era. Poi muovi k e guarda che cosa cambia quello.</>)}</StillToDo>}

    {moved&&<motion.div initial={{opacity:0,y:12}} animate={{opacity:1,y:0}}
      transition={{duration:0.4,ease:"easeOut"}}>
    {/* The constraint that decides the whole question is its own beat
        rather than buried at the end of a run-on sentence. */}
    {/* Flavour "listen": nothing new is applied here. The two questions
        that pick the cell were stated on the repetition slide and
        restated on this one, and the lock is only there to find out
        whether they stuck. */}
    <MCQ dark={dark} topic={tr("Order plus no repeats", "Ordine e niente ripetizioni")} flavour="listen"
      coachTip={tr("Does order matter, and can a digit repeat? The pill has already answered one of those.", "L'ordine conta, e una cifra può ripetersi? L'etichetta ha già risposto a una delle due.")}
      q={<>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.85rem",fontWeight:800,
          color:pal.ink,lineHeight:1.25,marginBottom:"0.45rem",textAlign:"center"}}>{tr(<>
          A lock with <span style={{color:pal.violT}}>4 dials</span>, each showing 0 to 9
        </>, <>Un lucchetto con <span style={{color:pal.violT}}>4 rotelle</span>, ognuna da 0 a 9</>)}</div>
        <div style={{textAlign:"center",marginBottom:"0.5rem"}}>
          {tr(<><span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.85rem",fontWeight:800,
            letterSpacing:"0.05em",textTransform:"uppercase",color:"#fff",background:pal.violF,
            padding:"0.3rem 0.85rem",borderRadius:999}}>no digit may repeat</span></>, <><span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.85rem",fontWeight:800,
            letterSpacing:"0.05em",textTransform:"uppercase",color:"#fff",background:pal.violF,
            padding:"0.3rem 0.85rem",borderRadius:999}}>nessuna cifra può ripetersi</span></>)}
        </div>
        <div style={{fontSize:"1.3rem",fontWeight:700,color:pal.ink,lineHeight:1.5,textAlign:"center"}}>{tr(<>
          How many <b style={{color:pal.violT}}>codes</b> exist?
        </>, <>Quanti <b style={{color:pal.violT}}>codici</b> esistono?</>)}</div>
      </>}
      options={[
        tr("5,040, from P(10,4) = 10×9×8×7", "5.040, da P(10,4) = 10×9×8×7"),
        tr("10,000, from 10⁴", "10.000, da 10⁴"),
        tr("210, from C(10,4)", "210, da C(10,4)"),
        tr("40, from 10×4", "40, da 10×4"),
      ]}
      wrongNotes={[
        null,
        tr("That is the count WITH repeats allowed, and the question forbids them. Every dial you set takes its digit out of the pool: 10 × 9 × 8 × 7.", "Questo è il conteggio CON le ripetizioni ammesse, e la domanda le vieta. Ogni rotella che imposti toglie la sua cifra dal gruppo: 10 × 9 × 8 × 7."),
        tr("C(10,4) counts WHICH four digits turn up and not the order they turn up in. The dials sit in a row, so 1234 and 4321 are two different codes.", "C(10,4) conta QUALI quattro cifre compaiono e non l'ordine in cui compaiono. Le rotelle stanno in fila, quindi 1234 e 4321 sono due codici diversi."),
        tr("That multiplies the digits available by the number of dials. The dials are stages, so each one contributes a factor of its own rather than being counted once.", "Quello moltiplica le cifre disponibili per il numero di rotelle. Le rotelle sono fasi, quindi ognuna contribuisce con un fattore suo invece di essere contata una volta."),
      ]}
      correct={0}
      explanation={<>
        <ExFacts dark={dark} accent={pal.viol} items={[
          {term:tr("Order?", "Ordine?"), read:tr("yes, it matters: 1234 and 4321 open different locks, so they are different codes.", "sì, conta: 1234 e 4321 aprono lucchetti diversi, quindi sono codici diversi.")},
          {term:tr("Repeats?", "Ripetizioni?"), read:tr("no, by the rule: a digit used is a digit gone, so the pool shrinks at every dial.", "no, per la regola: una cifra usata è una cifra persa, quindi il gruppo si riduce a ogni rotella.")},
        ]}/>
        <ExFormula dark={dark} accent={pal.viol} formula="P(10,4) = 10×9×8×7 = 5,040"
          caption={<>{tr(<>Those two answers put you in the top-left cell of the grid. Two of the other options are the cells next door: <strong>10⁴</strong> if repeats were allowed, <strong>C(10,4)</strong> if the dials were an unordered bag. <strong>40</strong> is not a cell at all, it is 10 × 4, and no reading of the question produces it.</>, <>Quelle due risposte ti mettono nella casella in alto a sinistra della griglia. Due delle altre opzioni sono le caselle accanto: <strong>10⁴</strong> se le ripetizioni fossero ammesse, <strong>C(10,4)</strong> se le rotelle fossero un sacchetto senza ordine. <strong>40</strong> non è proprio una casella, è 10 × 4, e nessuna lettura della domanda lo produce.</>)}</>}/>
      </>}
      takeaway={<>{tr(<>Answer “does order matter” and “can it repeat” before you compute anything. Those two answers pick the cell, and the cell picks the formula.</>, <>Rispondi a “l'ordine conta” e “può ripetersi” prima di calcolare qualunque cosa. Quelle due risposte scelgono la casella, e la casella sceglie la formula.</>)}</>}
      hint={tr("Does 1234 open the same lock as 4321? And once a digit is set, is it still on the table at the next dial? Answer those two and the formula picks itself.", "1234 apre lo stesso lucchetto di 4321? E una volta impostata una cifra, è ancora sul tavolo alla rotella successiva? Rispondi a queste due e la formula si sceglie da sola.")}
      wrongNote={tr("Order matters on a lock, and each dial used removes one digit from the pool. So 10 choices, then 9, then 8, then 7.", "Su un lucchetto l'ordine conta, e ogni rotella usata toglie una cifra dal gruppo. Quindi 10 scelte, poi 9, poi 8, poi 7.")}
      onAnswer={v=>{if(v)setAns(true)}}
    />
    </motion.div>}
    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div className="kaus-cardx" style={{padding:"1rem 1.1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.11)",
        border:`1.5px solid ${pal.sage}`}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:800,
          color:pal.ink,lineHeight:1.4,marginBottom:"0.35rem"}}>{tr(<>
          Four cells, and no fifth way to pick k things from n.
        </>, <>Quattro caselle, e nessun quinto modo di scegliere k cose su n.</>)}</div>
        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75}}>{tr(<>
          P(n,k) = n!/(n−k)! = C(n,k) × k! for ordered picks with no repeats, and nᵏ
          when repeats are allowed. Every counting question you will meet is one of
          these four, or a problem you must first{" "}
          <b style={{color:pal.sageT,fontWeight:800}}>re-encode</b> into one of them.
        </>, <>P(n,k) = n!/(n−k)! = C(n,k) × k! per scelte ordinate senza ripetizioni, e nᵏ quando le ripetizioni sono ammesse. Ogni domanda di conteggio che incontrerai è una di queste quattro, o un problema che devi prima <b style={{color:pal.sageT,fontWeight:800}}>ricodificare</b> in una di loro.</>)}</div>
      </div>
      <LevelBadge dark={dark} label={tr("P=C×k! by double counting · the ratio is k! whatever n is · with repetition: nᵏ · two questions pick the cell", "P=C×k! per doppio conteggio · il rapporto è k! qualunque sia n · con ripetizione: nᵏ · due domande scelgono la casella")}/>
      <Next dark={dark} onClick={next} label={tr("Two groups that overlap →", "Due gruppi che si sovrappongono →")}/>
    </motion.div>}
  </>
}

// -- S7b: Inclusion-Exclusion
function COMB_S_IE({next,dark}){
  // On a 320px phone this frame lands on a card narrow enough that its
  // labels fell under the 11.5px readability floor. figPx asks for a size
  // ON SCREEN, so figPx's own max(base, ...) holds every wider reading
  // exactly where it was and only the narrow phone grows the type; every
  // label in the figure grows by the same factor, so the hierarchy the
  // drawing already had is the hierarchy it keeps.
  const figRef = useRef(null), figK = useFigK(figRef)
  const pal=P(dark)
  // Not 18 / 15 / 8: the closing question used to ask for 18 + 15 − 8 and
  // the playground printed exactly that sum, worked out, before anything
  // was dragged.
  // The hook directly above these sliders says 18 like cats and 15 like
  // dogs. Opening at 14 and 11 handed the reader a different scenario from
  // the one they had just read, so "that is not 33" could not be checked on
  // screen. The closing question runs on 22/19/7, so nothing is pre-computed
  // by starting where the hook starts.
  const[sizeA,setSizeA]=useState(18)
  // Which route the reader takes to "at least one six"; see the note below.
  const[comp,setComp]=useState(null)
  const[sizeB,setSizeB]=useState(15)
  const[overlap,setOverlap]=useState(5)
  const[guess,setGuess]=useState("")
  const[guessLocked,setGuessLocked]=useState(false)
  const[ans,setAns]=useState(null)
  const ok=ans
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",8000)},[])

  const maxOverlap=Math.min(sizeA,sizeB)
  const clampedOverlap=Math.min(overlap,maxOverlap)
  const onlyA=sizeA-clampedOverlap
  const onlyB=sizeB-clampedOverlap
  const naive=sizeA+sizeB
  const union=sizeA+sizeB-clampedOverlap

  // Schematic Venn: the radius grows with the set size and the two circles
  // slide together as the overlap slider rises. Not geometrically exact,
  // just a continuous proxy for more overlap meaning more double counting.
  const rA=42+sizeA*1.35
  const rB=42+sizeB*1.35
  const overlapFrac=maxOverlap>0?clampedOverlap/maxOverlap:0
  const maxSep=rA+rB-6
  const minSep=Math.abs(rA-rB)+10
  const sep=maxSep-(maxSep-minSep)*overlapFrac
  const cx1=150-sep/2, cx2=150+sep/2, cy=98

  // This "predict" widget is a discrete question of its own, with a
  // correct/wrong-styled feedback panel distinct from the shared MCQ
  // component, so it gets its own Coach reaction. This slide is the one
  // place in the module that mounts TWO questions answered in sequence, the
  // predict widget and then the closing MCQ, so they share one anti-repeat
  // ref pair: a private ref stops a question repeating ITSELF but never
  // stops the two of them landing on the identical line back to back.
  const[predictReaction,setPredictReaction]=useState("")
  const sharedCorrectMsgRef=useRef(-1)
  const sharedWrongMsgRef=useRef(-1)
  // `v` arrives from the option that was pressed, because setGuess has not
  // committed by the time this runs and reading `guess` here would read the
  // previous answer.
  function lockGuess(v){
    const val=v!==undefined?String(v):guess
    if(!String(val).trim())return
    setGuessLocked(true)
    const right=Number(val)===34
    setPredictReaction(right?randomVariant(tr(CORRECT_LINES, CORRECT_LINES_IT),sharedCorrectMsgRef):randomVariant(tr(MCQ_WRONG_LINES, MCQ_WRONG_LINES_IT),sharedWrongMsgRef))
  }
  const guessNum=Number(guess)



  return<>
    {/* THE THREE BEATS OF THIS SLIDE ARE ONE ARGUMENT. The two circles, the
        prediction that follows them and the formula all three cases obey were
        three screens of a carousel, and the formula is only readable with the
        overlap still in view. A route is for a sequence whose later parts
        would be met unprepared; this is one idea stated, tested and then
        named. One column. */}
    <>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}}>
      <div className="kaus-eyebrow" style={{display:"flex",alignItems:"center",gap:"0.55rem",marginBottom:"1.3rem"}}>
        <div style={{width:"20px",height:"3px",borderRadius:"2px",background:pal.viol,flexShrink:0}}/>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700,
          color:pal.violT,textTransform:"uppercase",letterSpacing:"0.1em"}}>{tr(<>
          Inclusion-Exclusion
        </>, <>Inclusione-esclusione</>)}</div>
      </div>
      <div style={{borderLeft:`5px solid ${pal.viol}`,paddingLeft:"1.2rem",marginBottom:"0.9rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.82rem",fontWeight:800,letterSpacing:"-0.015em",
          color:pal.ink,lineHeight:1.2,marginBottom:"0.5rem"}}>{tr(<>
          Two overlapping groups.<br/>
          <span style={{color:pal.violT}}>Add carelessly and you count people twice.</span></>, <>Due gruppi che si sovrappongono.<br/><span style={{color:pal.violT}}>Somma senza attenzione e conti delle persone due volte.</span></>)}
        </div>
        {/* The closing line is a pill, and the sentence that stays is the
            one that actually carries the idea, rather than a stage
            direction for three sliders. */}
        {/* THE THREAD: one quiet line saying where the reader has just come from.
            Every chapter wears the same shape for it, so it reads as a hand-off
            rather than as the first sentence of the lesson. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.24rem,4vw,1.34rem)",
          fontWeight:500,color:pal.ink,lineHeight:1.6,
          marginTop:"0.75rem",marginBottom:"1rem",
          padding:"0.85rem 1rem",borderRadius:14,
          borderLeft:`5px solid ${pal.sand}`,
          background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>{tr(<>
          Every count so far has been one clean choice at a time, with nothing counted twice by
          accident. Real questions overlap.
        </>, <>Ogni conteggio finora era una scelta pulita alla volta, senza niente contato due volte per sbaglio. Le domande vere si sovrappongono.</>)}</div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.8}}>{tr(<>
          18 students like cats, 15 like dogs, and that is not 33 animal lovers: the ones who like
          both sit in each circle, so a plain sum counts them twice.
        </>, <>A 18 studenti piacciono i gatti, a 15 i cani, e non fanno 33 amanti degli animali: quelli a cui piacciono entrambi stanno in tutti e due i cerchi, quindi una semplice somma li conta due volte.</>)}</div>
        <div style={{marginTop:"0.8rem"}}>
          <span style={{display:"inline-flex",alignItems:"center",gap:"0.5rem",
            fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
            letterSpacing:"0.08em",textTransform:"uppercase",color:pal.goldT,
            background:dark?`${pal.gold}22`:`${pal.gold}12`,border:`1.5px solid ${pal.gold}`,
            borderRadius:20,padding:"0.42rem 1rem"}}>
            <motion.span animate={{x:[0,5,0]}} transition={{duration:1.5,repeat:Infinity,ease:"easeInOut"}}
              style={{display:"inline-block"}}>↔</motion.span>{tr(<>
            Grow the overlap
          </>, <>Allarga la sovrapposizione</>)}</span>
        </div>
      </div>
    </motion.div>

    {/* Venn playground */}
    <div style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",
      border:`2px solid ${pal.viol}55`,
      boxShadow:dark?`0 8px 32px ${pal.viol}22`:`0 6px 24px ${pal.viol}12`}}>

      <div style={{background:dark?"linear-gradient(135deg,#1a0e30,#2a1848)":"linear-gradient(135deg,#3a1890,#6030c0)",
        padding:"0.7rem 1.2rem",display:"flex",flexWrap:"wrap",gap:"0.15rem 0.85rem",justifyContent:"space-between",alignItems:"center"}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",color:"rgba(255,255,255,0.72)"}}>{tr(<>
          |A ∪ B|, like at least one
        </>, <>|A ∪ B|, piace almeno uno</>)}</div>
        <motion.div key={union} initial={{scale:1.3,opacity:0}} animate={{scale:1,opacity:1}}
          transition={{type:"spring",stiffness:420,damping:17}}
          style={{fontFamily:"'DM Mono',monospace",fontSize:"2rem",color:"#fff",fontWeight:800}}>
          {union}
        </motion.div>
      </div>

      <div className="kaus-cardx" style={{padding:"1rem 1.1rem",background:dark?"#0e0818":"#f8f4ff"}}>

        {[
          {label:tr("|A| · like cats", "|A| · piacciono i gatti"),val:sizeA,set:v=>{setSizeA(v);setOverlap(o=>Math.min(o,v,sizeB))},min:5,max:25,col:pal.warm},
          {label:tr("|B| · like dogs", "|B| · piacciono i cani"),val:sizeB,set:v=>{setSizeB(v);setOverlap(o=>Math.min(o,sizeA,v))},min:5,max:25,col:pal.sage},
          {label:tr(`|A∩B| · like both (max ${maxOverlap})`, `|A∩B| · piacciono entrambi (max ${maxOverlap})`),val:clampedOverlap,set:setOverlap,min:0,max:maxOverlap,col:pal.gold},
        ].map(({label,val,set,col,min,max})=>(
          <div key={label} style={{marginBottom:"0.6rem"}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",
              fontWeight:700,color:TXT(col, dark),marginBottom:"0.25rem"}}>{label}</div>
            <RangeSlider value={val} min={min} max={max} step={1} onChange={set} color={col} dark={dark}
              ariaLabel={label} valueText={`${label} = ${val}`}/>
          </div>
        ))}

        {/* Venn diagram */}
        <div style={{display:"flex",justifyContent:"center",margin:"0.6rem 0 0.8rem"}}>
          {/* Two circles and the piece they share. The reader sets the
              three sizes and the picture answers with the one number
              inclusion-exclusion exists for: how many there are altogether,
              which is never the two sizes added. Saying the overlap twice,
              once as its own size and once as what the sum double counts,
              is the whole argument in one sentence. */}
          <svg ref={figRef} role="img" aria-label={tr(`Two overlapping circles. The left holds ${sizeA}, the right holds ${sizeB}, and ${overlap} ${overlap===1?"is":"are"} in both. Adding the two would count ${overlap===1?"that one":`those ${overlap}`} twice, so the total is ${sizeA}+${sizeB}−${overlap}, which is ${sizeA+sizeB-overlap}.`, `Due cerchi che si sovrappongono. Quello di sinistra contiene ${sizeA}, quello di destra ${sizeB}, e ${overlap} ${overlap===1?"sta":"stanno"} in entrambi. Sommare i due conterebbe ${overlap===1?"quello":`quei ${overlap}`} due volte, quindi il totale è ${sizeA}+${sizeB}−${overlap}, cioè ${sizeA+sizeB-overlap}.`)}
            viewBox="0 0 300 205" width="100%" style={{maxWidth:340,display:"block"}}>
            <circle cx={cx1} cy={cy} r={rA} fill={pal.warm} fillOpacity={dark?0.3:0.22} stroke={pal.warm} strokeWidth="2"/>
            <circle cx={cx2} cy={cy} r={rB} fill={pal.sage} fillOpacity={dark?0.3:0.22} stroke={pal.sage} strokeWidth="2"/>
            <text x={cx1-rA*0.55} y={Math.max(16,cy-rA-10)} textAnchor="middle"
              fontFamily="'DM Mono',monospace" fontSize={figPx(12.6, figK, 15)} fontWeight="700" fill={TXT(pal.warm, dark)}>A</text>
            <text x={cx2+rB*0.55} y={Math.max(16,cy-rB-10)} textAnchor="middle"
              fontFamily="'DM Mono',monospace" fontSize={figPx(12.6, figK, 15)} fontWeight="700" fill={TXT(pal.sage, dark)}>B</text>
            <motion.g key={`onlyA-${onlyA}`} initial={{opacity:0,scale:0.7}} animate={{opacity:1,scale:1}}
              transition={{type:"spring",stiffness:320,damping:20}}>
              <text x={((cx1-rA)+(cx2-rB))/2} y={cy+6} textAnchor="middle"
                fontFamily="'DM Mono',monospace" fontSize={figPx(20.2, figK, 24)} fontWeight="700" fill={TXT(pal.warm, dark)}>{onlyA}</text>
            </motion.g>
            <motion.g key={`ovl-${clampedOverlap}`} initial={{opacity:0,scale:0.7}} animate={{opacity:1,scale:1}}
              transition={{type:"spring",stiffness:320,damping:20}}>
              <text x={(cx1+cx2)/2} y={cy+6} textAnchor="middle"
                fontFamily="'DM Mono',monospace" fontSize={figPx(20.2, figK, 24)} fontWeight="700" fill={TXT(pal.gold, dark)}>{clampedOverlap}</text>
            </motion.g>
            <motion.g key={`onlyB-${onlyB}`} initial={{opacity:0,scale:0.7}} animate={{opacity:1,scale:1}}
              transition={{type:"spring",stiffness:320,damping:20}}>
              <text x={((cx1+rA)+(cx2+rB))/2} y={cy+6} textAnchor="middle"
                fontFamily="'DM Mono',monospace" fontSize={figPx(20.2, figK, 24)} fontWeight="700" fill={TXT(pal.sage, dark)}>{onlyB}</text>
            </motion.g>
            {clampedOverlap>0&&(()=>{const capY=Math.min(199,cy+Math.max(rA,rB)+15);return<>
              <line x1={(cx1+cx2)/2} y1={cy+14} x2={(cx1+cx2)/2} y2={capY-12}
                stroke={pal.gold} strokeWidth={1} opacity="0.55"/>
              <text x={(cx1+cx2)/2} y={capY} textAnchor="middle"
                fontFamily="'DM Mono',monospace" fontSize={figPx(11.8, figK, 14)} fontWeight="700" fill={TXT(pal.gold, dark)} opacity="0.95">{tr(<>
                counted twice
              </>, <>contati due volte</>)}</text>
            </>})()}
          </svg>
        </div>

        {/* Naive versus corrected comparison. The columns fold on a
            narrow screen; three hard columns crush "Naive: |A|+|B|" into
            a three-line label. */}
        <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(150px, 100%), 1fr))",
          gap:"0.45rem",marginBottom:"0.7rem"}}>
          {[
            {label:tr("Naive: |A|+|B|", "Ingenua: |A|+|B|"),val:naive,col:pal.ink2,sub:tr("before any fix", "prima di qualunque correzione")},
            {label:tr("Counted twice", "Contati due volte"),val:clampedOverlap,col:pal.gold,sub:tr("in both circles", "in entrambi i cerchi")},
            // THE THIRD CHIP IS THE ANSWER, AND IT WAS THE ONE LEFT
            // STRANDED: two fit on the first row and this one sat alone in
            // the left half of the second with an empty half beside it. It
            // spans the row now, which is also the order the argument runs
            // in: two inputs above, the corrected count under them.
            {label:tr("Actual |A∪B|", "|A∪B| vero"),val:union,col:pal.viol,sub:tr("subtract once", "sottrai una volta"),wide:true},
          ].map(({label,val,col,sub,wide})=>(
            <div key={label} style={{padding:"0.55rem 0.5rem",borderRadius:12,textAlign:"center",
              gridColumn:wide?"1 / -1":"auto",
              background:dark?`${col}14`:`${col}0a`,border:`1.5px solid ${col}38`}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",color:TXT(col, dark),fontWeight:700,
                marginBottom:"0.15rem",lineHeight:1.3}}>{label}</div>
              <motion.div key={val} initial={{scale:1.3}} animate={{scale:1}}
                transition={{type:"spring",stiffness:420,damping:17}}
                style={{fontFamily:"'DM Mono',monospace",fontSize:"2rem",fontWeight:800,color:TXT(col, dark)}}>{val}</motion.div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.12rem",color:pal.ink2,
                fontStyle:"italic",marginTop:"0.15rem"}}>{sub}</div>
            </div>
          ))}
        </div>

        <div style={{padding:"0.55rem 0.9rem",borderRadius:9,
          background:dark?"rgba(96,48,192,0.14)":"rgba(96,48,192,0.11)",
          border:`1.5px solid ${pal.viol}32`,textAlign:"center"}}>
          <div className="kaus-nowrap-wide"
            style={{fontFamily:"'DM Mono',monospace",fontSize:"clamp(0.95rem,4.3vw,1.4rem)",
            color:pal.violT,fontWeight:800}}>
            |A∪B| = <span style={{color:pal.warmT}}>{sizeA}</span> + <span style={{color:pal.sageT}}>{sizeB}</span>
            {" − "}<span style={{color:pal.goldT}}>{clampedOverlap}</span> = {union}
          </div>
        </div>
      </div>
    </div>

    {/* Predict: a fresh scenario, with no sliders to lean on. */}
    <div style={{borderRadius:12,overflow:"hidden",marginBottom:"0.9rem",border:`1.5px solid ${pal.gold}45`}}>
      <div style={{background:dark?"rgba(200,144,32,0.14)":"rgba(200,144,32,0.11)",
        padding:"0.6rem 1rem",borderBottom:`1px solid ${pal.gold}25`}}>
        <span style={{display:"flex",alignItems:"center",gap:"0.5rem",fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
          color:pal.goldT,letterSpacing:"0.08em",textTransform:"uppercase"}}>
          <motion.span initial={{scale:0,rotate:-20}} animate={{scale:1,rotate:0}}
            transition={{type:"spring",stiffness:380,damping:16}}
            style={{fontSize:"1.2rem",display:"inline-block"}}>🎯</motion.span>{tr(<>
          Predict first
        </>, <>Prima prevedi</>)}</span>
      </div>
      <div className="kaus-cardx" style={{padding:"0.9rem 1.1rem",background:dark?"rgba(0,0,0,0.1)":"rgba(255,255,255,0.6)"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:600,color:pal.ink,lineHeight:1.7,marginBottom:"0.7rem"}}>{tr(<>
          40 moviegoers: 22 liked the action film, 19 liked the comedy, 7 liked both.
          How many liked <strong style={{color:pal.goldT}}>at least one</strong>?
        </>, <>40 spettatori: a 22 è piaciuto il film d'azione, a 19 la commedia, a 7 entrambi. A quanti è piaciuto <strong style={{color:pal.goldT}}>almeno uno</strong>?</>)}</div>
        {/* THE LAST TYPE-A-NUMBER BOX IN THE CHAPTER. The four answers here
            are the four things a reader can do with 22, 19 and 7: get it
            right, add without subtracting, subtract twice, or count only the
            overlap. A box swallows all four into the same silence. */}
        <div style={{display:"grid",gap:"0.5rem",
          gridTemplateColumns:"repeat(auto-fit,minmax(min(140px, 100%), 1fr))"}}>
          {[34,41,27,7].map((v,i)=>{
            const hue=OPT_HUES(dark)[i%4], hueT=OPT_HUES_T(dark)[i%4]
            const picked=guessLocked&&guessNum===v
            const right=v===34
            return<motion.button key={v}
              whileHover={!guessLocked?{y:-2}:{}} whileTap={!guessLocked?{scale:0.97}:{}}
              onClick={()=>{if(guessLocked)return; setGuess(String(v)); lockGuess(String(v))}}
              disabled={guessLocked}
              style={{borderRadius:12,padding:"0.65rem 0.8rem",textAlign:"left",
                cursor:guessLocked?"default":"pointer",
                display:"flex",alignItems:"center",gap:"0.6rem",
                border:`2px solid ${guessLocked?(picked?(right?"#2D5A4E":"#A32D2D"):pal.bdr):`${hue}66`}`,
                background:guessLocked
                  ?(picked?(right?"rgba(45,90,78,0.14)":"rgba(163,45,45,0.12)")
                    :(right?"rgba(45,90,78,0.08)":"transparent"))
                  :(dark?`${hue}12`:`${hue}0a`),
                opacity:guessLocked&&!picked&&!right?0.45:1,
                transition:"opacity 0.3s, background 0.18s, border-color 0.18s"}}>
              <span style={{width:28,height:28,borderRadius:9,flexShrink:0,display:"flex",
                alignItems:"center",justifyContent:"center",
                fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
                background:guessLocked&&(picked||right)?(right?"#2D5A4E":"#A32D2D"):`${hue}26`,
                border:`1.5px solid ${guessLocked&&(picked||right)?"transparent":`${hue}80`}`,
                color:guessLocked&&(picked||right)?"#fff":hueT}}>
                {guessLocked?(right?"\u2713":picked?"\u2717":String.fromCharCode(65+i)):String.fromCharCode(65+i)}
              </span>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:800,
                color:pal.ink}}>{v}</span>
            </motion.button>
          })}
        </div>
        {guessLocked&&<motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
          style={{marginTop:"0.7rem",padding:"0.7rem 0.9rem",borderRadius:9,
            background:guessNum===34?(dark?"rgba(45,90,78,0.15)":"rgba(45,90,78,0.11)"):(dark?"rgba(200,96,42,0.12)":"rgba(200,96,42,0.11)"),
            border:`1.5px solid ${guessNum===34?pal.sage:pal.warm}`}}>
          <div style={{marginBottom:"0.6rem"}}>
            <Coach mood={guessNum===34?"correct":"wrong"} message={predictReaction||(guessNum===34?tr("Correct", "Corretto"):tr("Not quite", "Non proprio"))} size={36} showBubble={true} autoSpeak dark={dark}/>
          </div>
          {/* Same explanation treatment as the shared question card: it
              shares MCQ_EXPLAIN_CSS, so every <strong> already written
              here keeps its own colour and picks up the underline rule,
              under the same header. */}
          <div className="mcq-explain">
            <style>{MCQ_EXPLAIN_CSS}</style>
            <div style={{display:"flex",alignItems:"center",gap:"0.4rem",marginBottom:"0.55rem"}}>
              {tr(<><span style={{fontSize:"1.12rem"}}>📐</span>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
                letterSpacing:"0.12em",textTransform:"uppercase",color:pal.sageT}}>How it follows</span></>, <><span style={{fontSize:"1.12rem"}}>📐</span><span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
                letterSpacing:"0.12em",textTransform:"uppercase",color:pal.sageT}}>Come ne segue</span></>)}
            </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.75}}>{tr(<>
            22 + 19 − 7 = <strong style={{color:pal.goldT}}>34</strong> liked at least one.{" "}</>, <>22 + 19 − 7 = <strong style={{color:pal.goldT}}>34</strong> hanno apprezzato almeno uno.{" "}</>)}
            {guessNum===34
              ? tr("Exactly right, the overlap habit is sticking.", "Esatto, l'abitudine della sovrapposizione sta attecchendo.")
              : guessNum===41
                ? tr("You added 22+19 without subtracting the 7 who’d be double-counted.", "Hai sommato 22+19 senza sottrarre i 7 che verrebbero contati due volte.")
                : tr("The fix is always the same: add, then subtract the overlap once.", "La correzione è sempre la stessa: somma, poi sottrai una volta la sovrapposizione.")}
          </div>
          </div>
        </motion.div>}
      </div>
    </div>

    {/* Formula card */}
    <div style={{borderRadius:12,overflow:"hidden",marginBottom:"0.9rem",border:`1.5px solid ${pal.viol}38`}}>
      <div style={{background:dark?"rgba(96,48,192,0.14)":"rgba(96,48,192,0.11)",
        padding:"0.65rem 1.1rem",borderBottom:`1px solid ${pal.viol}20`}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.7rem",color:pal.violT,fontWeight:800}}>
          |A∪B| = |A| + |B| − |A∩B|
        </div>
        {/* FOUR MARKS AND NOT ONE OF THEM INTRODUCED. The sliders above
            gloss them sideways, “like cats” and “like both”, which tells
            the reader what the example is and not what the notation says.
            The bars also meant distance when they last appeared, in the
            Limits chapter, so they cannot be left to be guessed. */}
        <div style={{marginTop:"0.5rem",fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
          color:pal.ink,lineHeight:1.65}}>{tr(<>
          Read it in words. The bars around a group mean <b style={{color:pal.violT}}>how many
          are in it</b>, ∪ is <b style={{color:pal.violT}}>in at least one of the two</b>, and
          ∩ is <b style={{color:pal.violT}}>in both</b>. So the line says: the size of
          “at least one” is the two sizes added, minus the size of “both”.
        </>, <>Leggila a parole. Le sbarre attorno a un gruppo vogliono dire <b style={{color:pal.violT}}>quanti ce ne sono dentro</b>, ∪ è <b style={{color:pal.violT}}>in almeno uno dei due</b>, e ∩ è <b style={{color:pal.violT}}>in entrambi</b>. Quindi la riga dice: la grandezza di “almeno uno” sono le due grandezze sommate, meno la grandezza di “entrambi”.</>)}</div>
      </div>
      <div className="kaus-cardx" style={{padding:"0.85rem 1.1rem",borderBottom:`1px solid ${pal.viol}14`}}>
        {/* The two phrases below are the recognition cue, what actually
            triggers this slide in a real problem. Stated and explained
            without one, a student can follow every word and still not
            know when this slide applies. */}
        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.85}}>{tr(<>
          Add the two groups and everyone standing in both circles gets counted once for A and once
          again for B. Subtract the overlap once and each person is counted exactly once.
        </>, <>Somma i due gruppi e chiunque stia in entrambi i cerchi viene contato una volta per A e un'altra per B. Sottrai una volta la sovrapposizione e ognuno viene contato esattamente una volta.</>)}</div>
        <div style={{marginTop:"0.75rem",paddingTop:"0.7rem",borderTop:`1px solid ${pal.viol}22`,
          fontSize:"1.3rem",color:pal.ink,lineHeight:1.7,textAlign:"left"}}>
          {tr(<><b style={{color:pal.violT,fontWeight:800}}>Reach for it</b> the moment a
          question says <i>at least one</i>, or joins two conditions with{" "}
          <i>or</i> when something can satisfy both. Those are the exact words that
          mean your categories are not disjoint, and a plain sum will be wrong.
        </>, <><b style={{color:pal.violT,fontWeight:800}}>Usala</b> nel momento in cui una domanda dice <i>almeno uno</i>, o unisce due condizioni con <i>o</i> quando qualcosa può soddisfarle entrambe. Sono esattamente le parole che vogliono dire che le tue categorie non sono disgiunte, e una semplice somma sarà sbagliata.</>)}</div>
      </div>
      {/* The move an experienced counter makes first is the opposite of
          the correction above, and it is almost never taught alongside
          it: when "at least one" has many overlapping cases, count the
          ONE case where nothing happens and subtract from the total. It
          is the same idea, counting each thing exactly once, arrived at
          from the cheap side, and it is why "at least one" and "none"
          always travel together. */}
      <div className="kaus-cardx" style={{padding:"0.9rem 1.1rem",borderBottom:`1px solid ${pal.viol}14`,
        background:dark?`${pal.gold}12`:`${pal.gold}08`}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:800,
          color:pal.ink,lineHeight:1.35,marginBottom:"0.5rem"}}>{tr(<>
          The move before the formula: count the{" "}
          <span style={{color:pal.goldT}}>opposite</span>.
        </>, <>La mossa prima della formula: conta il <span style={{color:pal.goldT}}>contrario</span>.</>)}</div>
        <div style={{display:"flex",flexWrap:"wrap",alignItems:"center",gap:"0.5rem",
          marginBottom:"0.55rem"}}>
          {tr(<><span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:800,
            color:pal.goldT,padding:"0.4rem 0.8rem",borderRadius:12,background:pal.card,
            border:`1.5px solid ${pal.gold}`}}>
            at least one = everything − none
          </span></>, <><span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:800,
            color:pal.goldT,padding:"0.4rem 0.8rem",borderRadius:12,background:pal.card,
            border:`1.5px solid ${pal.gold}`}}>almeno uno = tutto − nessuno</span></>)}
        </div>
        {/* THE ONE MOVE ON THIS CARD IS A CHOICE, AND IT WAS MADE FOR THE
            READER. "At least one six in four rolls" has two routes, one of
            them four overlapping cases long and the other a single count,
            and the card named the winner in the same sentence it named the
            problem. It is asked now: the reader picks a route, and the
            comparison is the answer to their pick. */}
        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.7,marginBottom:"0.6rem"}}>{tr(<>
          Roll a die four times. You want <b style={{color:pal.goldT}}>at least one six</b>.
          Two routes are open, and only one of them is short.
        </>, <>Lancia un dado quattro volte. Vuoi <b style={{color:pal.goldT}}>almeno un sei</b>. Le strade sono due, e solo una è breve.</>)}</div>
        {comp===null ? (
          <div style={{display:"flex",flexDirection:"column",gap:"0.45rem"}}>
            {[
              {k:"cases",t:tr("Count the ways a six can appear: on the first roll, or the second, or the third, or the fourth", "Conta i modi in cui può comparire un sei: al primo lancio, o al secondo, o al terzo, o al quarto")},
              {k:"none",t:tr("Count the rolls with no six at all, and subtract that from everything", "Conta i lanci senza nessun sei, e sottrai quelli da tutto")},
            ].map(({k,t})=>(
              <motion.button key={k} whileHover={{y:-2}} whileTap={{scale:0.97}}
                onClick={()=>{setComp(k);playSound(k==="none"?"discover":"wrong")}}
                style={{width:"100%",textAlign:"left",padding:"0.65rem 0.9rem",borderRadius:12,
                  boxSizing:"border-box",cursor:"pointer",
                  border:`2px solid ${pal.gold}`,background:dark?`${pal.gold}12`:`${pal.gold}08`,
                  fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:600,
                  color:pal.ink,lineHeight:1.6}}>{t}</motion.button>
            ))}
          </div>
        ) : (
          <motion.div initial={{opacity:0,y:4}} animate={{opacity:1,y:0}}
            style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.7,padding:"0.7rem 0.9rem",
              borderRadius:12,borderLeft:`4px solid ${comp==="none"?pal.sage:pal.gold}`,
              background:dark?(comp==="none"?`${pal.sage}14`:`${pal.gold}14`)
                :(comp==="none"?`${pal.sage}0b`:`${pal.gold}0b`)}}>
            {comp==="none"
              ? <>{tr(<>That is the short one. “No six at all” is a single count, 5⁴ out of 6⁴, and
                  everything else has at least one six. The other route splits into four cases
                  that overlap wherever two sixes land, so it needs the whole of
                  inclusion-exclusion to avoid double counting.</>, <>Quella è la breve. “Nessun sei” è un solo conteggio, 5⁴ su 6⁴, e tutto il resto ha almeno un sei. L'altra strada si divide in quattro casi che si sovrappongono ovunque escano due sei, quindi serve tutta l'inclusione-esclusione per non contare due volte.</>)}</>
              : <>{tr(<>That route is legal and it is long: the four cases overlap wherever two sixes
                  land, so it needs every pair, every triple and the quadruple subtracted and
                  added back. The other route is one count, 5⁴ out of 6⁴ with no six at all, and
                  everything else has at least one.</>, <>Quella strada è lecita ed è lunga: i quattro casi si sovrappongono ovunque escano due sei, quindi servono ogni coppia, ogni terna e la quaterna sottratte e risommate. L'altra strada è un solo conteggio, 5⁴ su 6⁴ senza nessun sei, e tutto il resto ha almeno un sei.</>)}</>}
            <div style={{marginTop:"0.5rem"}}>
              {tr(<><strong style={{color:pal.violT,fontWeight:800}}>When the overlaps outnumber the
              cases, flip to the complement and a long inclusion-exclusion becomes one
              subtraction.</strong></>, <><strong style={{color:pal.violT,fontWeight:800}}>Quando le sovrapposizioni sono più dei casi, passa al complementare e una lunga inclusione-esclusione diventa una sottrazione.</strong></>)}
            </div>
          </motion.div>
        )}
      </div>
      {/* THE THREE-SET VERSION USED TO STAND HERE, between the lesson and
          the question, which asks about two sets. A generalisation nobody
          has asked for, arriving in the one gap where the reader is about
          to be tested on the case they just learned, is a distraction at
          the worst possible moment. It is below the question now. */}
    </div>
    </>

    {guessLocked&&<motion.div initial={{opacity:0,y:12}} animate={{opacity:1,y:0}}
      transition={{duration:0.4,ease:"easeOut"}}>
    {/* The three givens and the question are separate beats, and the
        decoy number, the class of 30 that the answer never uses, no
        longer looks as important as the three that matter. The shared ref
        pair from the predict widget above is passed in unchanged. */}
    {/* Flavour "trap": the formula is run backwards here, which is where
        the + and the − change places and where the mistake actually lives.
        Forwards, it is the move the sliders above have just performed. */}
    <MCQ dark={dark} topic={tr("The formula, backwards", "La formula, al contrario")} flavour="trap"
      coachTip={tr("Do not reach for a new rule. This is the formula you already have, read backwards.", "Non cercare una regola nuova. È la formula che hai già, letta al contrario.")}
      q={<>
        <div style={{fontSize:"1.3rem",color:pal.ink2,lineHeight:1.5,marginBottom:"0.5rem",textAlign:"center"}}>{tr(<>
          A class of 30 students
        </>, <>Una classe di 30 studenti</>)}</div>
        <div style={{display:"flex",flexWrap:"wrap",gap:"0.5rem",justifyContent:"center",
          marginBottom:"0.6rem"}}>
          {[{n:"18",t:tr("play soccer", "giocano a calcio"),c:pal.warm},{n:"15",t:tr("play basketball", "giocano a basket"),c:pal.sage},
            {n:"28",t:tr("play at least one", "giocano ad almeno uno"),c:pal.gold}].map(({n,t,c})=>(
            <span key={t} style={{display:"inline-flex",alignItems:"baseline",gap:"0.4rem",
              padding:"0.35rem 0.8rem",borderRadius:999,background:pal.card,
              border:`1.5px solid ${c}`}}>
              <b style={{fontFamily:"'DM Mono',monospace",fontSize:"1.85rem",color:TXT(c, dark),fontWeight:800}}>{n}</b>
              {/* These chips are the given data of the question, so the
                  words naming each number sit at the body floor. */}
              <span style={{fontSize:"1.3rem",color:pal.ink2}}>{t}</span>
            </span>
          ))}
        </div>
        <div style={{fontSize:"1.3rem",fontWeight:700,color:pal.ink,lineHeight:1.5,textAlign:"center"}}>{tr(<>
          How many play <b style={{color:pal.violT}}>both</b>?
        </>, <>Quanti giocano a <b style={{color:pal.violT}}>entrambi</b>?</>)}</div>
      </>}
      options={[
        tr("5, from 18+15−28", "5, da 18+15−28"),
        tr("33, from 18+15", "33, da 18+15"),
        tr("10, from 28−18", "10, da 28−18"),
        tr("Cannot be worked out without being told the overlap", "Non si può ricavare senza sapere la sovrapposizione"),
      ]}
      wrongNotes={[
        null,
        tr("Adding the two counts pays for everyone who plays both twice over. 33 is already more than the 28 who play at least one, which is the clue that something has been counted twice.", "Sommare i due conteggi paga due volte chiunque giochi a entrambi. 33 è già più dei 28 che giocano ad almeno uno, che è l'indizio che qualcosa è stato contato due volte."),
        tr("28 − 18 is the number who play basketball and NOT soccer, which is a different group. Take that away from the 15 basketball players and the overlap comes out.", "28 − 18 è il numero di chi gioca a basket e NON a calcio, che è un altro gruppo. Toglilo dai 15 giocatori di basket e viene fuori la sovrapposizione."),
        tr("The formula has four quantities in it and three of them are already on the screen. Being told three is the same as being told the fourth.", "La formula ha dentro quattro quantità e tre sono già sullo schermo. Saperne tre è lo stesso che sapere la quarta."),
      ]}
      correct={0}
      explanation={<>
        <ExSteps dark={dark} accent={pal.viol} steps={[
          <>{tr(<>The one formula, with the unknown left in it: 28 = 18 + 15 − |both|.</>, <>L'unica formula, con dentro l'incognita: 28 = 18 + 15 − |entrambi|.</>)}</>,
          <>{tr(<>18 + 15 = <strong>33</strong>, so 28 = 33 − |both|, which puts |both| = 33 − 28 = <strong>5</strong>.</>, <>18 + 15 = <strong>33</strong>, quindi 28 = 33 − |entrambi|, il che dà |entrambi| = 33 − 28 = <strong>5</strong>.</>)}</>,
          <>{tr(<>The check is the forward direction you have been dragging: 18 + 15 − 5 = 28. ✓</>, <>La verifica è il verso in avanti che hai trascinato: 18 + 15 − 5 = 28. ✓</>)}</>,
        ]}/>
        <ExNote dark={dark} accent={pal.viol} label={tr("What the gap actually is", "Che cos'è davvero lo scarto")}>
          <ExBeats dark={dark} accent={pal.viol} beats={[
            {k:tr("Where the 5 comes from", "Da dove viene il 5"), read:<>{tr(<>33 is what you would get if nobody played both,
              and 28 is what actually happens, so the gap between them IS the double count.</>, <>33 è quello che otterresti se nessuno giocasse a entrambi, e 28 è quello che succede davvero, quindi lo scarto tra loro È il doppio conteggio.</>)}</>},
            {k:tr("So the overlap is never a gift", "Quindi la sovrapposizione non è mai un regalo"), read:<>{tr(<>It is the difference between the naive sum
              and the truth.</>, <>È la differenza tra la somma ingenua e la verità.</>)}</>},
            {k:tr("And the 30 still pays once", "E il 30 paga comunque una volta"), read:<>{tr(<>It played no part again, though it hands you
              one extra fact: <strong>30 − 28 = 2</strong> students play neither sport.</>, <>Di nuovo non ha avuto nessun ruolo, anche se ti dà un fatto in più: <strong>30 − 28 = 2</strong> studenti non giocano a nessuno dei due sport.</>)}</>},
          ]}/>
        </ExNote>
      </>}
      takeaway={<>{tr(<>The formula has four quantities in it and any three of them give the fourth. Run it backwards and the overlap, which looks like something you must be told, turns out to be something you can derive.</>, <>La formula ha dentro quattro quantità e tre qualsiasi danno la quarta. Usala al contrario e la sovrapposizione, che sembra una cosa che ti deve essere detta, si rivela una cosa che puoi ricavare.</>)}</>}
      hint={tr("Write |A∪B| = |A| + |B| − |A∩B| with numbers in three of the four slots, and the fourth is one subtraction away.", "Scrivi |A∪B| = |A| + |B| − |A∩B| con dei numeri in tre dei quattro posti, e il quarto è a una sottrazione di distanza.")}
      wrongNote={tr("Write the formula out with the unknown still in it: 28 = 18 + 15 − (both). Everything but one number is now on the page, so work out what 18 + 15 comes to and compare it with 28.", "Scrivi la formula con dentro l'incognita: 28 = 18 + 15 − (entrambi). Ora sulla pagina c'è tutto tranne un numero, quindi calcola quanto fa 18 + 15 e confrontalo con 28.")}
      onAnswer={v=>{if(v)setAns(true)}}
      correctMsgRef={sharedCorrectMsgRef} wrongMsgRef={sharedWrongMsgRef}
    />
    </motion.div>}
    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div className="kaus-cardx" style={{padding:"1rem 1.1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.11)",
        border:`1.5px solid ${pal.sage}`}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:800,
          color:pal.ink,lineHeight:1.4,marginBottom:"0.35rem"}}>{tr(<>
          One rule, and it is the rule you have been using all module.
        </>, <>Una regola, ed è la regola che hai usato per tutto il modulo.</>)}</div>
        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75}}>{tr(<>
          Count everything, then{" "}
          <b style={{color:pal.sageT,fontWeight:800}}>correct for what you counted more
          than once</b>. Combinations divided by k!. Stars and bars divided out the
          identical stars. Here you subtract the overlap. Different arithmetic, one
          discipline: every object must end up counted exactly once.
        </>, <>Conta tutto, poi <b style={{color:pal.sageT,fontWeight:800}}>correggi quello che hai contato più di una volta</b>. Le combinazioni dividevano per k!. Stelle e barre dividevano via le stelle identiche. Qui sottrai la sovrapposizione. Aritmetica diversa, una sola disciplina: ogni oggetto deve finire contato esattamente una volta.</>)}</div>
      </div>
      {/* And now the three-set version, once the two-set one has been used
          to answer something. */}
      <div style={{padding:"0.75rem 1.1rem",borderRadius:12,marginBottom:"0.8rem",
        border:`1.5px solid ${pal.viol}45`,
        background:dark?"rgba(0,0,0,0.1)":"rgba(96,48,192,0.04)"}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,color:pal.ink2,
          marginBottom:"0.3rem",letterSpacing:"0.06em"}}>WITH THREE SETS:</div>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:700,color:pal.violT,
          lineHeight:1.7,overflowWrap:"anywhere"}}>
          |A∪B∪C| = |A|+|B|+|C| − |A∩B| − |A∩C| − |B∩C| + |A∩B∩C|
        </div>
        <div className="kaus-prose" style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
          color:pal.ink,lineHeight:1.7,marginTop:"0.35rem"}}>{tr(<>
          Subtracting each pair removes the triple-overlap people three times over, so adding it
          back once makes the count exact again.
        </>, <>Sottrarre ogni coppia toglie tre volte le persone della sovrapposizione tripla, quindi risommarla una volta rende di nuovo esatto il conteggio.</>)}</div>
      </div>
      <LevelBadge dark={dark} label={tr("|A∪B|=|A|+|B|-|A∩B| · at least one, or → overlap possible · at least one = all − none · 3 sets: +|A∩B∩C|", "|A∪B|=|A|+|B|-|A∩B| · almeno uno, o → sovrapposizione possibile · almeno uno = tutto − nessuno · 3 insiemi: +|A∩B∩C|")}/>
      <Next dark={dark} onClick={next} label={tr("Expanding without multiplying →", "Sviluppare senza moltiplicare →")}/>
    </motion.div>}
  </>
}

function COMB_S8({next,dark}){
  const pal=P(dark)
  const[n,setN]=useState(4)
  const[a,setA]=useState(2)
  const[b,setB]=useState(3)
  const[showProof,setShowProof]=useState(false)
  const[buildK,setBuildK]=useState(1)
  // ONCE BUILT, IT STAYS BUILT. The rest of this slide used to be gated
  // on the LIVE state of the row, and the row is reset by the n picker
  // directly above it. So a reader who finished row 4, read down, then
  // went back up and pressed 6 to see a bigger triangle watched the
  // question, the summary and the way out of the slide all disappear,
  // with nothing on screen saying why or how to get them back. Pressing
  // a control must not take the exit away. The triangle keeps using the
  // live value for its own glow; everything underneath uses this latch.
  const[builtOnce,setBuiltOnce]=useState(false)
  const[ans,setAns]=useState(null)
  const ok=ans
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",9000)},[])
  useEffect(()=>{setBuildK(1)},[n])

  function comb(n,k){if(k<0||k>n)return 0;let r=1;for(let i=0;i<k;i++){r*=(n-i);r/=(i+1)}return Math.round(r)}

  // Compute all terms of (a+b)^n
  const terms=Array.from({length:n+1},(_,k)=>{
    const coeff=comb(n,k)
    const aExp=n-k
    const bExp=k
    const val=coeff*Math.pow(a,aExp)*Math.pow(b,bExp)
    return{k,coeff,aExp,bExp,val}
  })
  const total=terms.reduce((s,t)=>s+t.val,0)

  // Triangle row for the current n, and the row above it. Every interior
  // cell of row n is built by tapping it, which reveals it as the sum of its
  // two parents in row n-1. Edges are always 1 and need no building.
  const tartRow=Array.from({length:n+1},(_,k)=>comb(n,k))
  const prevRow=n>0?Array.from({length:n},(_,k)=>comb(n-1,k)):[1]
  // One pitch for both rows of the triangle, so centring staggers them, and
  // the widest row still fits across a phone. n reaches 6, which is seven
  // cells, so the size has to come from n rather than from a fixed guess:
  // the row fills the width it has and no more.
  const PASCAL_GAP="6px"
  const PASCAL_CELL=`min(52px, calc((100% - ${n*6}px) / ${n+1}))`
  const isRowComplete=n<=1||buildK>=n
  useEffect(()=>{if(isRowComplete)setBuiltOnce(true)},[isRowComplete])



  return<>
    <SlideIntro dark={dark} beats={[
      {mood:"exploring",eyebrow:"Coach Pi",
       // "ANY POWER AT ALL" IS CONTRADICTED BY THIS CHAPTER'S OWN LAST
       // SLIDE, which expands (1+x) to the power of a half and gets an
       // infinite series out of it. The triangle does whole powers, which is
       // already a good enough thing to promise.
       /* The heading says "expand (a+b)^4 without multiplying it out four
          times" and the line under the triangle says nobody has to multiply
          the brackets out. Pi said it a third time, first. He says the thing
          the slide spends two cards proving instead. */
       text:tr("Every coefficient in that bracket is a count of something. Work out what it counts and you never learn a row by heart again.", "Ogni coefficiente in quella parentesi è un conteggio di qualcosa. Capisci che cosa conta e non imparerai più a memoria una riga.")},
    ]}/>
    {/* ONE COLUMN. The triangle, the reason a cell is the two above it and
        the places the coefficients turn up are one subject, and the argument
        in the middle is about the cells the builder has just drawn. */}
    <>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}}>
      <div className="kaus-eyebrow" style={{display:"flex",alignItems:"center",gap:"0.55rem",marginBottom:"1.3rem"}}>
        <div style={{width:"20px",height:"3px",borderRadius:"2px",background:pal.gold,flexShrink:0}}/>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700,
          color:pal.goldT,textTransform:"uppercase",letterSpacing:"0.1em"}}>{tr(<>
          Binomial Theorem
        </>, <>Teorema del binomio</>)}</div>
      </div>
      {/* The theorem is the hero and each remaining beat is its own card,
          rather than a <strong> inside a five sentence paragraph that
          also carries the motivation, the not-a-coincidence claim, the
          bracket argument and a closing flourish. The bracket argument is
          kept word for word, since it is the proof. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:700,
        color:pal.ink,lineHeight:1.35,marginBottom:"0.6rem",textAlign:"center"}}>{tr(<>
        Expand (a+b)⁴ without multiplying it out four times.
      </>, <>Sviluppa (a+b)⁴ senza moltiplicarlo quattro volte.</>)}</div>

      {/* THE THREAD: this slide opens from what the last one left behind. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.24rem,4vw,1.34rem)",
        fontWeight:500,color:pal.ink,lineHeight:1.6,
        marginTop:"0.75rem",marginBottom:"1rem",
        padding:"0.85rem 1rem",borderRadius:14,
        borderLeft:`5px solid ${pal.sand}`,
        background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>{tr(<>
        You have been computing C(n,k) since the pizza toppings. Here is the last place anybody expects to meet it: <b style={{color:pal.sandT,fontWeight:800}}>inside a bracket raised to a power</b>.
      </>, <>Calcoli C(n,k) dagli ingredienti della pizza. Ecco l'ultimo posto in cui qualcuno si aspetta di incontrarlo: <b style={{color:pal.sandT,fontWeight:800}}>dentro una parentesi elevata a una potenza</b>.</>)}</div>

      {/* The theorem is the slide, so it does not arrive in three ragged
          pieces: at a flat 2rem it needs 568px against 320 of card. */}
      <div className="kaus-nowrap-wide"
        style={{fontFamily:"'DM Mono',monospace",fontSize:"clamp(1rem,4.5vw,2rem)",
        fontWeight:800,color:pal.goldT,lineHeight:1.25,marginBottom:"0.85rem",
        textAlign:"center",letterSpacing:"-0.01em"}}>
        (a+b)ⁿ = Σₖ C(n,k) · aⁿ⁻ᵏ · bᵏ
      </div>
      {/* THE THEOREM IS WRITTEN IN A SYMBOL THE CHAPTER NEVER INTRODUCES.
          Σ arrives here, with its index underneath and no bounds, in the
          one line this slide exists to deliver, and comes back lower down
          as “Σ = ? = (2+3)⁴”. Four lines of reading, on n = 4, which is
          the case the slide is already expanding. */}
      <div style={{borderRadius:12,padding:"0.7rem 0.9rem",marginBottom:"0.85rem",
        border:`1.5px dashed ${pal.gold}77`,
        background:dark?"rgba(0,0,0,0.18)":"rgba(255,255,255,0.62)",
        fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.68}}>
        {tr(<><b style={{color:pal.goldT}}>Σₖ</b> is an instruction, not a quantity: write the thing
        after it once for every value of k, then add the lot. Here k runs 0, 1, 2 up to n, so for
        n = 4 the one line above unpacks into five terms, k = 0 giving a⁴ and k = 4 giving b⁴,
        which is exactly the row the expansion below prints.
      </>, <><b style={{color:pal.goldT}}>Σₖ</b> è un'istruzione, non una quantità: scrivi la cosa che segue una volta per ogni valore di k, poi somma tutto. Qui k va 0, 1, 2 fino a n, quindi per n = 4 quella sola riga si apre in cinque termini, k = 0 che dà a⁴ e k = 4 che dà b⁴, che è esattamente la riga che stampa lo sviluppo qui sotto.</>)}</div>

      <div style={{display:"flex",flexDirection:"column",gap:"0.5rem",marginBottom:"0.9rem"}}>
        {[
          {tag:tr("THE COEFFICIENTS ARE OLD FRIENDS", "I COEFFICIENTI SONO VECCHI AMICI"), col:pal.viol,
           body:<>{tr(<>Every coefficient here is C(n,k), the same count you have been
             using for combinations all module.</>, <>Ogni coefficiente qui è C(n,k), lo stesso conteggio che hai usato per le combinazioni in tutto il modulo.</>)}</>},
          {tag:tr("AND THAT IS NO COINCIDENCE", "E NON È UNA COINCIDENZA"), col:pal.gold,
           body:<>{tr(<>When you expand (a+b)(a+b)···(a+b), the coefficient of aⁿ⁻ᵏbᵏ counts
             how many ways you can pick b from exactly k of the n brackets, which is C(n,k).</>, <>Quando sviluppi (a+b)(a+b)···(a+b), il coefficiente di aⁿ⁻ᵏbᵏ conta in quanti modi puoi prendere b esattamente da k delle n parentesi, cioè C(n,k).</>)}</>},
        ].map(({tag,col,body},i)=>(
          <motion.div key={tag} initial={{opacity:0,x:-8}} animate={{opacity:1,x:0}}
            transition={{delay:i*0.1,type:"spring",stiffness:280}}
            style={{borderRadius:12,padding:"0.7rem 0.9rem",
              border:`1.5px solid ${col}`,background:dark?`${col}12`:`${col}08`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
              letterSpacing:"0.08em",color:TXT(col, dark),marginBottom:"0.25rem"}}>{tag}</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.7}}>{body}</div>
          </motion.div>
        ))}
      </div>
    </motion.div>

    {/* Main playground */}
    <div style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",
      border:`2px solid ${pal.viol}55`,
      boxShadow:dark?`0 8px 32px ${pal.viol}22`:`0 6px 24px ${pal.viol}14`}}>

      {/* Header: n picker. */}
      <div className="kaus-cardx" style={{background:dark?"linear-gradient(135deg,#1a0e30,#2a1848)":"linear-gradient(135deg,#3a1890,#6030c0)",
        padding:"0.85rem 1.2rem"}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700,
          color:"rgba(255,255,255,0.72)",marginBottom:"0.45rem",letterSpacing:"0.04em"}}>{tr(<>
          choose n, the exponent
        </>, <>scegli n, l'esponente</>)}</div>
        <div style={{display:"flex",gap:"0.4rem"}}>
          {[1,2,3,4,5,6].map(i=>(
            <motion.button key={i} whileHover={n!==i?{scale:1.06,background:"rgba(255,255,255,0.22)"}:{}} whileTap={{scale:0.88}}
              onClick={()=>setN(i)}
              style={{flex:1,height:42,borderRadius:9,border:"none",
                cursor:"pointer",fontFamily:"'DM Mono',monospace",
                fontSize:"1.2rem",fontWeight:700,
                background:n===i?"rgba(255,255,255,0.92)":"rgba(255,255,255,0.13)",
                color:TXT(n===i?pal.viol:"rgba(255,255,255,0.7)", dark),
                boxShadow:n===i?`0 2px 12px rgba(0,0,0,0.3)`:"none",
                transition:"all 0.15s"}}>
              {i}
            </motion.button>
          ))}
        </div>
      </div>

      <div className="kaus-cardx" style={{padding:"1.1rem 1.2rem 1rem",background:dark?"#0e0818":"#f8f4ff"}}>

        {/* Expansion, big and readable. */}
        <div style={{marginBottom:"1.1rem"}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700,
            color:pal.violT,marginBottom:"0.6rem",letterSpacing:"0.04em"}}>{tr(<>
            (a+b){"⁰¹²³⁴⁵⁶"[n]} expanded:
          </>, <>(a+b){"⁰¹²³⁴⁵⁶"[n]} sviluppato:</>)}</div>
          <div style={{display:"flex",flexWrap:"wrap",alignItems:"baseline",
            gap:"0.2rem",rowGap:"0.5rem",padding:"0.75rem 0.9rem",
            borderRadius:12,
            background:dark?"rgba(255,255,255,0.04)":"rgba(96,48,192,0.11)",
            border:`2px solid ${pal.viol}30`}}>
            {tartRow.map((coeff,k)=>{
              const aExp=n-k, bExp=k
              const SUPCHAR={"0":"⁰","1":"¹","2":"²","3":"³","4":"⁴","5":"⁵","6":"⁶"}
              const aStr=aExp===0?"":(aExp===1?"a":`a${SUPCHAR[aExp]}`)
              const bStr=bExp===0?"":(bExp===1?"b":`b${SUPCHAR[bExp]}`)
              const showCoeff=coeff!==1||(aExp===0&&bExp===0)
              return(
                <span key={k} style={{display:"flex",alignItems:"baseline",gap:"0.05rem"}}>
                  {k>0&&<span style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",
                    color:pal.ink2,margin:"0 0.2rem",fontWeight:300,opacity:0.5}}>+</span>}
                  <motion.span key={`${n}-${k}`}
                    initial={{scale:1.5,opacity:0}} animate={{scale:1,opacity:1}}
                    transition={{delay:k*0.08,type:"spring",stiffness:260,damping:18}}
                    style={{display:"inline-flex",alignItems:"baseline",
                      fontFamily:"'Fraunces',serif",fontSize:"1.7rem",fontWeight:700}}>
                    {/* The coefficient waits for its own cell in the
                        builder below. Printed from the start it handed over
                        the answer to the exercise two inches under it; the
                        shape of the term, which is the thing being taught,
                        is here either way. */}
                    {showCoeff&&<span style={{color:(isRowComplete||k===0||k===n||k<buildK)?pal.violT:pal.ink2,
                      opacity:(isRowComplete||k===0||k===n||k<buildK)?1:0.55}}>
                      {(isRowComplete||k===0||k===n||k<buildK)?coeff:"?"}</span>}
                    {aStr&&<span style={{color:pal.warmT}}>{aStr}</span>}
                    {bStr&&<span style={{color:pal.sageT}}>{bStr}</span>}
                  </motion.span>
                </span>
              )
            })}
          </div>
        </div>

        {/* Legend */}
        <div style={{display:"flex",gap:"1rem",marginBottom:"1rem",flexWrap:"wrap"}}>
          {[
            {col:pal.viol, label:tr("coefficient C(n,k)", "coefficiente C(n,k)")},
            {col:pal.warm, label:tr("a, the first term", "a, il primo termine")},
            {col:pal.sage, label:tr("b, the second term", "b, il secondo termine")},
          ].map(({col,label})=>(
            <div key={label} style={{display:"flex",alignItems:"center",gap:"0.4rem"}}>
              <div style={{width:12,height:12,borderRadius:"50%",background:col,flexShrink:0}}/>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",
                color:pal.ink,fontWeight:600}}>{label}</span>
            </div>
          ))}
        </div>

        {/* Build-your-own triangle row: a construction, not a finished
            display. Edges are given, because they are always 1; every
            interior cell has to be tapped to reveal, and its value is the
            sum of the two cells above it. */}
        <div style={{marginBottom:"1rem",padding:"0.8rem 0.9rem",borderRadius:12,
          background:dark?"rgba(96,48,192,0.12)":"rgba(96,48,192,0.11)",
          border:`1.5px solid ${pal.viol}40`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",
            color:pal.violT,fontWeight:700,marginBottom:"0.5rem",letterSpacing:"0.04em"}}>
            {isRowComplete?tr(`Row ${n} of Tartaglia’s triangle, complete`, `Riga ${n} del triangolo di Tartaglia, completa`):tr(`Row ${n}: tap the glowing cell`, `Riga ${n}: tocca la casella che brilla`)}
          </div>

          {/* The two rows used to run on different pitches, 34px cells with
              a 0.3rem gap above 52px cells with a 0.5rem gap, each centred
              on its own. Centring alone staggers a row of n over a row of
              n+1 only when the pitch is the same, so the picture lost the
              one property the caption asks the reader to use: that each new
              cell sits between the two it sums. The five cells of row 4 also
              came to more than a phone is wide and the last one wrapped onto
              a line of its own. One pitch now, and it follows the width. */}
          {n>0&&<>
            <div style={{display:"flex",gap:PASCAL_GAP,flexWrap:"nowrap",justifyContent:"center",
              marginBottom:"0.35rem"}}>
              {prevRow.map((v,k)=>{
                const isParent=!isRowComplete&&(k===buildK-1||k===buildK)
                // Same tile as the row below: one triangle, not a label
                // strip over a row of boxes.
                return<div key={k} style={{width:PASCAL_CELL,flexShrink:0,aspectRatio:"1 / 1",borderRadius:12,
                  background:isParent?(dark?`${pal.gold}30`:`${pal.gold}20`):(dark?`${pal.viol}16`:`${pal.viol}0d`),
                  border:`2px solid ${isParent?pal.gold:pal.viol+"30"}`,
                  display:"flex",alignItems:"center",justifyContent:"center",transition:"all 0.2s"}}>
                  <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,
                    color:TXT(isParent?pal.gold:pal.viol, dark)}}>{v}</span>
                </div>
              })}
            </div>
            <div style={{textAlign:"center",fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",
              color:pal.ink2,marginBottom:"0.6rem",letterSpacing:"0.03em"}}>{tr(<>
              ↑ row {n-1}: every new cell sums the two above it
            </>, <>↑ riga {n-1}: ogni nuova casella somma le due sopra</>)}</div>
          </>}

          <div style={{display:"flex",gap:PASCAL_GAP,flexWrap:"nowrap",justifyContent:"center"}}>
            {Array.from({length:n+1},(_,k)=>{
              const isEdge=k===0||k===n
              const revealed=isEdge||k<buildK
              const isNext=!isEdge&&k===buildK&&!isRowComplete
              const val=comb(n,k)
              return<div key={`${n}-${k}`} style={{width:PASCAL_CELL,flexShrink:0,
                display:"flex",flexDirection:"column",alignItems:"center",gap:"0.25rem"}}>
                {/* ONLY THE NEXT CELL IS A CONTROL. The tap gesture puts a
                    tab stop on every cell of the triangle, so a keyboard
                    reader walked a hundred-odd divs that said nothing and
                    did nothing. The one cell that can be filled is a button
                    with a name and a key; the rest are the drawing.

                    AND THIS NOTE WAS ON THE SCREEN. Written with // inside
                    JSX children it is not a comment at all, it is text, so
                    five copies of it printed inside the triangle, one per
                    cell, in the middle of the chapter's last playground. */}
                <motion.div layout
                  onClick={()=>{if(isNext)setBuildK(bk=>bk+1)}}
                  role={isNext?"button":undefined}
                  tabIndex={isNext?0:-1}
                  aria-label={isNext?tr(`Fill the next cell of row ${n}`, `Riempi la casella successiva della riga ${n}`):undefined}
                  onKeyDown={isNext?(e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();e.stopPropagation();setBuildK(bk=>bk+1)}}):undefined}
                  whileHover={isNext?{scale:1.08,y:-2}:{}} whileTap={isNext?{scale:0.94}:{}}
                  initial={{scale:0}} animate={{scale:1}}
                  transition={{type:"spring",stiffness:300,damping:18}}
                  style={{width:"100%",aspectRatio:"1 / 1",flexShrink:0,borderRadius:12,cursor:isNext?"pointer":"default",
                    background:revealed?(dark?`${pal.viol}30`:`${pal.viol}18`):isNext?(dark?`${pal.gold}22`:`${pal.gold}14`):(dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.04)"),
                    border:`2px solid ${revealed?pal.viol+"60":isNext?pal.gold:pal.bdr}`,
                    display:"flex",alignItems:"center",justifyContent:"center",transition:"background 0.2s,border-color 0.2s"}}>
                  {revealed
                    ? <motion.span key={`v-${n}-${k}`} initial={{scale:1.3}} animate={{scale:1}}
                        style={{fontFamily:"'DM Mono',monospace",fontSize:"1.4rem",fontWeight:700,color:pal.violT}}>{val}</motion.span>
                    : isNext
                      ? <motion.span animate={{scale:[1,1.2,1],opacity:[0.75,1,0.75]}}
                          transition={{duration:1.4,repeat:Infinity,ease:"easeInOut"}}
                          style={{display:"inline-block",fontFamily:"'DM Mono',monospace",fontSize:"1.5rem",fontWeight:800,color:pal.goldT}}>?</motion.span>
                      : /* A cell waiting to be filled. At 0.3 it read as a
                           smudge rather than a slot, and the shape of the
                           triangle depends on seeing the slots. */
                        <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",color:pal.ink2,opacity:0.65}}>·</span>}
                </motion.div>
                {/* 0.8rem is the project's floor for body-sized type; the
                    caption stays on it and is allowed to be a little wider
                    than its cell rather than shrinking under it. */}
                {/* A caption wider than its cell, set nowrap, six pixels
                    from the next one: at n = 6 the captions collided. The
                    row index alone fits, and the heading above the row says
                    what the numbers under the cells are. */}
                <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
                  whiteSpace:"nowrap",color:pal.ink2}}>k={k}</span>
              </div>
            })}
          </div>

          {/* The caption asks for the addition and the tap is what checks
              it. Printing the sum before the tap writes the answer under
              the one cell the learner was asked to build, so pressing the
              control only makes the picture agree with the caption and
              nothing is learned. The two parents are already lit in gold
              directly above. */}
          {!isRowComplete&&n>0&&<div style={{textAlign:"center",marginTop:"0.6rem",
            fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.5}}>{tr(<>
            Add the two <b style={{color:pal.goldT,fontWeight:800}}>gold</b> cells above,
            then tap the glowing one to check.
          </>, <>Somma le due caselle <b style={{color:pal.goldT,fontWeight:800}}>dorate</b> sopra, poi tocca quella che brilla per controllare.</>)}</div>}

          {isRowComplete&&<div style={{textAlign:"center",fontFamily:"'DM Mono',monospace",
            fontSize:"1.12rem",fontWeight:700,color:pal.violT,marginTop:"0.55rem"}}>{tr(<>
            sum = </>, <>somma = </>)}{tartRow.reduce((s,v)=>s+v,0)} = 2{"⁰¹²³⁴⁵⁶"[n]||n}
            {tr(<>{"  ·  "}every row sums to a power of 2
          </>, <>· ogni riga somma a una potenza di 2</>)}</div>}
        </div>

        {/* Insight */}
        <div style={{padding:"0.8rem 1rem",borderRadius:12,marginBottom:"0.7rem",
          background:dark?"rgba(96,48,192,0.12)":"rgba(96,48,192,0.11)",
          border:`1.5px solid ${pal.viol}40`}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.85}}>{tr(<>
            Row n of the triangle, read left to right, is the list of{" "}
            <span style={{color:pal.violT,fontWeight:700}}>coefficients</span> for (a+b)ⁿ.
            Adding pairs of cells and counting brackets by hand are two ways of producing
            the same row, which is why nobody has to multiply the brackets out.
          </>, <>La riga n del triangolo, letta da sinistra a destra, è la lista dei <span style={{color:pal.violT,fontWeight:700}}>coefficienti</span> di (a+b)ⁿ. Sommare coppie di caselle e contare a mano le parentesi sono due modi di produrre la stessa riga, ed è per questo che nessuno deve moltiplicare le parentesi.</>)}</div>
        </div>


        {/* Numeric verification: plug real numbers into a and b. */}
        <div style={{marginBottom:"1rem",padding:"0.8rem 0.9rem",borderRadius:12,
          background:dark?"rgba(200,144,32,0.1)":"rgba(200,144,32,0.11)",
          border:`1.5px solid ${pal.gold}40`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",
            color:pal.goldT,fontWeight:700,marginBottom:"0.6rem",letterSpacing:"0.04em"}}>{tr(<>
            plug in real numbers and verify the theorem
          </>, <>metti dentro numeri veri e verifica il teorema</>)}</div>
          {[
            // a = b = 1 made "plug in real numbers" a line of 1s raised
            // to powers, and 16 = (1+1)⁴ checks nothing the eye can follow.
            {label:"a",val:a,set:setA,col:pal.warm},
            {label:"b",val:b,set:setB,col:pal.sage},
          ].map(({label,val,set,col})=>(
            <div key={label} style={{marginBottom:"0.5rem"}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",
                fontWeight:700,color:TXT(col, dark),marginBottom:"0.25rem"}}>{label}</div>
              <RangeSlider value={val} min={1} max={5} step={1} onChange={set} color={col} dark={dark}
                ariaLabel={label} valueText={`${label} = ${val}`}/>
            </div>
          ))}
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
            color:pal.ink2,marginTop:"0.5rem",lineHeight:1.8,wordBreak:"break-word"}}>
            {/* A factor raised to nothing is dropped, and a factor raised
                to one loses its exponent, which is how it would be
                written by hand. Printing a factor with exponent 0 as the
                bare base makes the first and last terms read 1·2^2·3 when
                they mean 1·2²·3⁰ = 4; with a and b both left at 1 nothing
                shows, but moving either slider puts the line at odds with
                the sum directly beneath it. */}
            {/* The coefficients here follow the builder exactly as the
                expansion above does. Printed in full they handed back the
                four the reader is being asked to add two cells to find. */}
            {terms.map((t,i)=>{
              const pw=(base,e)=>e===0?"":e===1?`·${base}`:`·${base}${sup(e)}`
              const known=isRowComplete||i===0||i===n||i<buildK
              return<span key={i}>{i>0&&<span style={{color:pal.ink2}}> + </span>}
                <span style={{opacity:known?1:0.55}}>{known?t.coeff:"?"}</span>{pw(a,t.aExp)}{pw(b,t.bExp)}</span>
            })}
          </div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.5rem",
            color:pal.goldT,fontWeight:800,marginTop:"0.5rem"}}>
            {/* The check is that the two sides agree, so the number is
                worth printing once. It read "Σ = 10,000 = (5+5)⁴ =
                10,000", which puts the same figure at both ends of the
                line and makes a verification look like a typo. */}
            Σ = {isRowComplete?total.toLocaleString(tr("en-GB", "it-IT")):"?"}{"  "}
            <span style={{color:pal.ink2,fontWeight:400}}>=</span>{"  "}
            ({a}+{b}){sup(n)}{"  "}
            {isRowComplete&&<span style={{color:pal.sageT}}>✓</span>}
          </div>
        </div>

        {/* Worked example */}
        <motion.button whileHover={{scale:1.02}} whileTap={{scale:0.97}}
          onClick={()=>setShowProof(v=>!v)}
          style={{width:"100%",padding:"0.55rem",borderRadius:12,borderRight: "none", borderBottom: "none", borderLeft: "none",
            background:"none",cursor:"pointer",fontFamily:"'DM Mono',monospace",
            fontSize:"1.12rem",fontWeight:700,color:pal.violT,
            borderTop:`1px solid ${pal.viol}20`}}>
          {showProof?"hide":tr("worked example: coefficient of a²b² in (a+b)⁴ →", "esempio svolto: coefficiente di a²b² in (a+b)⁴ →")}
        </motion.button>
        <AnimatePresence>
          {showProof&&<motion.div initial={{height:0,opacity:0}}
            animate={{height:"auto",opacity:1}} exit={{height:0,opacity:0}}
            style={{overflow:"hidden"}}>
            <div style={{paddingTop:"0.8rem",fontFamily:"'Fraunces',serif",
              fontSize:"1.2rem",color:pal.ink,lineHeight:1.9}}>{tr(<>
              (a+b)⁴ = (a+b)(a+b)(a+b)(a+b), four brackets.<br/>
              To get <span style={{color:pal.warmT,fontWeight:700}}>a²</span>
              <span style={{color:pal.sageT,fontWeight:700}}>b²</span>, pick{" "}
              <span style={{color:pal.sageT,fontWeight:700}}>b</span> from exactly{" "}
              <strong style={{color:pal.violT}}>2</strong> of the 4 brackets.<br/>
              How many ways? <strong style={{color:pal.violT,fontSize:"1.3rem"}}>C(4,2) = 6</strong>.{" "}
              The builder is already on row 4. Confirm it there: the middle coefficient is 6. ✓
            </>, <>(a+b)⁴ = (a+b)(a+b)(a+b)(a+b), quattro parentesi.<br/>Per ottenere <span style={{color:pal.warmT,fontWeight:700}}>a²</span><span style={{color:pal.sageT,fontWeight:700}}>b²</span>, prendi <span style={{color:pal.sageT,fontWeight:700}}>b</span> esattamente da <strong style={{color:pal.violT}}>2</strong> delle 4 parentesi.<br/>In quanti modi? <strong style={{color:pal.violT,fontSize:"1.3rem"}}>C(4,2) = 6</strong>. Il costruttore è già sulla riga 4. Verificalo lì: il coefficiente centrale è 6. ✓</>)}</div>
          </motion.div>}
        </AnimatePresence>
      </div>
    </div>


    {/* AND NOTHING UNDER THE BUILDER UNTIL THE ROW IS BUILT. The
        comment further down claimed this already, and it was only ever
        true of the question: the argument for why a cell is the sum of
        the two above it, and the page of places the coefficients turn
        up, both sat open above it. So a reader who had not yet tapped
        a cell scrolled through the whole explanation, reached the
        bottom, and found nothing there and no hint that the one thing
        standing between them and the end of the slide was four taps
        several screens back up. */}
    {!builtOnce&&<div className="kaus-cardx" style={{textAlign:"left",padding:"1rem 1.1rem",borderRadius:12,
      marginBottom:"0.7rem",background:dark?`${pal.gold}12`:`${pal.gold}0b`,
      border:`2px dashed ${pal.gold}88`}}>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:800,
        color:pal.ink,lineHeight:1.4,marginBottom:"0.25rem"}}>{tr(<>
        The row is still unfinished.
      </>, <>La riga non è ancora finita.</>)}</div>
      <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.7}}>{tr(<>
        The builder is further up this slide, with one cell glowing. Add the two gold cells
        over it, tap to check, and keep going to the end of the row. The question that closes
        the slide waits on a finished row.
      </>, <>Il costruttore è più su in questa slide, con una casella che brilla. Somma le due caselle dorate sopra, tocca per controllare, e continua fino alla fine della riga. La domanda che chiude la slide aspetta una riga finita.</>)}</div>
    </div>}

    {/* UNGATED. The proof of the addition rule, and the section on where
        the coefficients turn up, used to wait until a row of the triangle
        had been built. The question below is still gated, which is the
        house pattern; the derivation is not a reward. */}
    <>
    </>
    </>

    {/* The question, on the same latch as everything else below the
        builder: built once, and it stays. */}
    {builtOnce&&<motion.div initial={{opacity:0,y:12}} animate={{opacity:1,y:0}}
      transition={{duration:0.4,ease:"easeOut"}}>
    {/* The term being asked about is the whole question, so it is the
        hero of its own prompt, and the hand-over gives the translation
        step rather than a tease. */}
    {/* Flavour "predict": the triangle builder is a few inches up the page and
        row 5 is one tap away, so the honest version of this question is to name
        the coefficient first and only then scroll up and check. The explanation's
        cross-check against 1 5 10 10 5 1 is exactly that look. */}
    <MCQ dark={dark} topic={tr("Reading k off a term", "Leggere k da un termine")} flavour="predict"
      coachTip={tr("These exponents count brackets, not places in a row.", "Questi esponenti contano parentesi, non posti in una fila.")}
      accent={pal.gold}
      q={<>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.75rem,7.2vw,2.3rem)",fontWeight:800,
          color:pal.ink,lineHeight:1.2,marginBottom:"0.45rem",textAlign:"center"}}>
          {tr(<><span style={{color:pal.warmT}}>a²</span><span style={{color:pal.sageT}}>b³</span>{" "}
          <span style={{color:pal.ink2,fontSize:"1.4rem"}}>inside</span>{" "}
          (a+b)<sup>5</sup></>, <><span style={{color:pal.warmT}}>a²</span><span style={{color:pal.sageT}}>b³</span> <span style={{color:pal.ink2,fontSize:"1.4rem"}}>dentro</span> (a+b)<sup>5</sup></>)}
        </div>
        <div style={{fontSize:"1.3rem",fontWeight:700,color:pal.ink,lineHeight:1.5,textAlign:"center"}}>{tr(<>
          What is its <b style={{color:pal.goldT}}>coefficient</b>?
        </>, <>Qual è il suo <b style={{color:pal.goldT}}>coefficiente</b>?</>)}</div>
      </>}
      options={[
        tr("10, from C(5,3)", "10, da C(5,3)"),
        tr("5, from C(5,1)", "5, da C(5,1)"),
        tr("6, from C(4,2)", "6, da C(4,2)"),
        tr("1, from C(5,0)", "1, da C(5,0)"),
      ]}
      wrongNotes={[
        null,
        tr("The 1 in there is not the exponent on b. b turns up three times, so the brackets that hand over a b are three of the five: C(5,3).", "L'1 lì dentro non è l'esponente di b. b compare tre volte, quindi le parentesi che danno una b sono tre delle cinque: C(5,3)."),
        tr("C(4,2) is the count for (a+b)⁴. The power here is 5, so there are five brackets to choose from and not four.", "C(4,2) è il conteggio per (a+b)⁴. Qui la potenza è 5, quindi le parentesi tra cui scegliere sono cinque e non quattro."),
        tr("C(5,0) is the coefficient of the term with no b in it at all, which is a⁵. The term asked for carries three of them.", "C(5,0) è il coefficiente del termine senza nessuna b, cioè a⁵. Il termine chiesto ne porta tre."),
      ]}
      correct={0}
      explanation={<>
        <ExSteps dark={dark} accent={pal.gold} steps={[
          <>{tr(<>Five brackets are multiplied out, and each one hands over either an a or a b, never both. A term with <strong>b³</strong> means exactly three of them handed over a b.</>, <>Si moltiplicano cinque parentesi, e ognuna dà o una a o una b, mai entrambe. Un termine con <strong>b³</strong> vuol dire che esattamente tre di loro hanno dato una b.</>)}</>,
          <>{tr(<>So k = 3, and the coefficient is the number of ways to choose which three brackets those were: <strong>C(5,3) = 10</strong>.</>, <>Quindi k = 3, e il coefficiente è il numero di modi di scegliere quali tre parentesi erano: <strong>C(5,3) = 10</strong>.</>)}</>,
        ]}/>
        <ExNote dark={dark} accent={pal.gold} label={tr("Cross-check it", "Controlla incrociando")}>{tr(<>
          Row 5 of the triangle reads <strong>1 5 10 10 5 1</strong>. Counting from k = 0, the entry
          at k = 3 is that same 10.
        </>, <>La riga 5 del triangolo dice <strong>1 5 10 10 5 1</strong>. Contando da k = 0, la voce a k = 3 è lo stesso 10.</>)}</ExNote>
      </>}
      takeaway={<>{tr(<>The exponent on b IS the k. Every coefficient in a binomial expansion is answering “which brackets gave me the b”, which is a plain combination and nothing more.</>, <>L'esponente di b È la k. Ogni coefficiente di uno sviluppo binomiale risponde a “quali parentesi mi hanno dato la b”, che è una semplice combinazione e niente di più.</>)}</>}
      hint={tr("Five brackets, and each one hands over an a or a b, never both. For the term to come out as b³, how many of them handed over a b? That number is the k, and all that is left is choosing which brackets they were.", "Cinque parentesi, e ognuna dà una a o una b, mai entrambe. Perché il termine venga b³, quante di loro hanno dato una b? Quel numero è la k, e resta solo da scegliere quali parentesi erano.")}
      wrongNote={tr("The exponent of b is 3, so you are choosing which 3 of the 5 brackets hand over a b. That count is C(5,3).", "L'esponente di b è 3, quindi stai scegliendo quali 3 delle 5 parentesi danno una b. Quel conteggio è C(5,3).")}
      onAnswer={v=>{if(v)setAns(true)}}
    />
    </motion.div>}
    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      {/* The row-sum is the subset count from the repetition slide, and
          read that way there is nothing left to prove. Stated only as an
          algebraic consequence of setting a = b = 1, it arrives as a
          trick. */}
      <div className="kaus-cardx" style={{padding:"1rem 1.1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.11)",
        border:`1.5px solid ${pal.sage}`}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:800,
          color:pal.ink,lineHeight:1.4,marginBottom:"0.35rem"}}>{tr(<>
          Why every row adds to a power of 2, twice over.
        </>, <>Perché ogni riga somma a una potenza di 2, in due modi.</>)}</div>
        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75,marginBottom:"0.5rem"}}>
          {tr(<><b style={{color:pal.sageT,fontWeight:800}}>By algebra:</b> set a = b = 1 and
          the theorem reads (1+1)ⁿ = 2ⁿ, with the left side being the row’s sum.
        </>, <><b style={{color:pal.sageT,fontWeight:800}}>Con l'algebra:</b> poni a = b = 1 e il teorema dice (1+1)ⁿ = 2ⁿ, con il lato sinistro che è la somma della riga.</>)}</div>
        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75}}>
          {tr(<><b style={{color:pal.sageT,fontWeight:800}}>By counting:</b> row n lists
          C(n,0), C(n,1), … C(n,n), which is every subset of an n-element set sorted
          by size. You already know there are{" "}
          <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontWeight:800,color:pal.sageT}}>2ⁿ</span>{" "}
          of those, one per in-or-out answer. Sorting them by size cannot change how
          many there are, so the row must add to 2ⁿ. No manipulation required.
        </>, <><b style={{color:pal.sageT,fontWeight:800}}>Contando:</b> la riga n elenca C(n,0), C(n,1), … C(n,n), cioè ogni sottoinsieme di un insieme di n elementi ordinato per grandezza. Sai già che ce ne sono <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontWeight:800,color:pal.sageT}}>2ⁿ</span>, uno per ogni risposta dentro o fuori. Ordinarli per grandezza non può cambiare quanti sono, quindi la riga deve sommare a 2ⁿ. Nessuna manipolazione richiesta.</>)}</div>
      </div>
      <LevelBadge dark={dark} label={tr("(a+b)ⁿ=ΣC(n,k)aⁿ⁻ᵏbᵏ · the exponent on b is k · C(n,k)=C(n−1,k−1)+C(n−1,k) · row sum = 2ⁿ subsets", "(a+b)ⁿ=ΣC(n,k)aⁿ⁻ᵏbᵏ · l'esponente di b è k · C(n,k)=C(n−1,k−1)+C(n−1,k) · somma della riga = 2ⁿ sottoinsiemi")}/>
      <Next dark={dark} onClick={next} label={tr("Why the triangle is a proof →", "Perché il triangolo è una dimostrazione →")}/>
    </motion.div>}
  </>
}

function COMB_S8B({next, dark}) {
  const pal=P(dark)
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  return <>
    <SlideIntro dark={dark} beats={[
      {mood:"thinking",eyebrow:"Coach Pi",
       text:tr("Point at one person and ask whether they are in or out. The whole triangle falls out of that single question.", "Indica una persona e chiedi se è dentro o fuori. Tutto il triangolo viene fuori da quella sola domanda.")},
    ]}/>
    <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
      letterSpacing:"0.09em",textTransform:"uppercase",color:pal.goldT,marginBottom:"0.3rem"}}>{tr(<>
      Why the triangle is a proof
    </>, <>Perché il triangolo è una dimostrazione</>)}</div>
    {/* Why a cell is the sum of the two above it, forced by one of
        the oldest arguments in the subject: pick any single element
        and split the groups by whether they contain it. Watching the
        build happen without that leaves it a pattern someone noticed;
        with it the triangle is a proof, and it is the same
        double-counting move named two slides back. */}
    <div style={{padding:"0.95rem 1.05rem",borderRadius:12,marginBottom:"0.7rem",
      background:dark?`${pal.gold}14`:`${pal.gold}09`,border:`2px solid ${pal.gold}`}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
        letterSpacing:"0.09em",textTransform:"uppercase",color:pal.goldT,marginBottom:"0.3rem"}}>{tr(<>
        Why a cell is the sum of the two above it
      </>, <>Perché una casella è la somma delle due sopra</>)}</div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:800,
        color:pal.ink,lineHeight:1.35,marginBottom:"0.55rem"}}>{tr(<>
        Point at one person and ask: are they in, or out?
      </>, <>Indica una persona e chiedi: è dentro, o fuori?</>)}</div>
      <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75,marginBottom:"0.6rem"}}>{tr(<>
        Choosing k people from n. Pick one out and call her Ada. Every group either{" "}
        <b style={{color:pal.goldT,fontWeight:800}}>has Ada</b>, so the other k−1 come from
        n−1, or <b style={{color:pal.goldT,fontWeight:800}}>does not</b>, so all k come from
        n−1. Nothing is in both piles and nothing is missing.
      </>, <>Scegliere k persone su n. Prendine una e chiamala Ada. Ogni gruppo o <b style={{color:pal.goldT,fontWeight:800}}>contiene Ada</b>, quindi gli altri k−1 vengono da n−1, o <b style={{color:pal.goldT,fontWeight:800}}>non la contiene</b>, quindi tutti i k vengono da n−1. Niente sta in entrambi i mucchi e non manca niente.</>)}</div>
      <div style={{textAlign:"center",fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",
        fontWeight:800,color:pal.goldT,lineHeight:1.5,wordBreak:"break-word",
        padding:"0.5rem 0.6rem",borderRadius:12,background:pal.card,
        border:`1.5px solid ${pal.gold}66`}}>
        C(n,k) = C(n−1, k−1) + C(n−1, k)
      </div>
      <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.7,marginTop:"0.6rem"}}>{tr(<>
        That is exactly the triangle’s rule, and notice there was no algebra in
        it. <strong style={{color:pal.warmT}}>You counted one collection two ways and the identity fell out</strong>, the
        same move that gave you D = C × k!.
      </>, <>È esattamente la regola del triangolo, e nota che non c'era nessuna algebra. <strong style={{color:pal.warmT}}>Hai contato una raccolta in due modi e l'identità è venuta fuori</strong>, la stessa mossa che ti ha dato D = C × k!.</>)}</div>
    </div>


    {/* Real applications */}
    <div className="kaus-cardx" style={{borderRadius:12,padding:"0.85rem 1.1rem",marginBottom:"0.9rem",
      background:dark?"rgba(200,144,32,0.11)":"rgba(200,144,32,0.11)",
      border:`1.5px solid ${pal.gold}30`}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700,
        color:pal.goldT,marginBottom:"0.5rem",letterSpacing:"0.05em",textTransform:"uppercase"}}>{tr(<>
        Where it appears
      </>, <>Dove compare</>)}</div>
      <div style={{display:"flex",flexDirection:"column",gap:"0.45rem"}}>
        {[
          {icon:"📊",text:<>{tr(<>Probability: for n independent trials that each succeed with the same probability p, P(X=k) = C(n,k)·pᵏ·(1−p)ⁿ⁻ᵏ. <b style={{color:pal.sandT,fontWeight:800}}>The binomial distribution IS the theorem applied to (p+(1−p))ⁿ = 1.</b></>, <>Probabilità: per n prove indipendenti che riescono ciascuna con la stessa probabilità p, P(X=k) = C(n,k)·pᵏ·(1−p)ⁿ⁻ᵏ. <b style={{color:pal.sandT,fontWeight:800}}>La distribuzione binomiale È il teorema applicato a (p+(1−p))ⁿ = 1.</b></>)}</>},
          /* The sentence next to this one sets every exponent as a real
             superscript, so a caret here read as a typo. There is no
             superscript alpha to use, which is what <sup> is for. */
          {icon:"📐",text:<>{tr(<>Newton generalised this to non-integer exponents: for |x| &lt; 1, (1+x)<sup>α</sup> = Σ C(α,k)xᵏ, an infinite series now rather than n+1 terms, and that is where the Taylor expansion of √(1+x) comes from.</>, <>Newton l'ha generalizzato a esponenti non interi: per |x| {"<"} 1, (1+x)<sup>α</sup> = Σ C(α,k)xᵏ, ora una serie infinita invece di n+1 termini, ed è da lì che viene lo sviluppo di Taylor di √(1+x).</>)}</>},
          {icon:"💻",text:<>{tr(<>Cryptography and error-correcting codes use finite-field versions of the binomial theorem. <b style={{color:pal.sandT,fontWeight:800}}>Every QR code you scan relies on it.</b></>, <>La crittografia e i codici a correzione d'errore usano versioni del teorema del binomio su campi finiti. <b style={{color:pal.sandT,fontWeight:800}}>Ogni codice QR che scansioni si appoggia su di esso.</b></>)}</>},
        ].map(({icon,text})=>(
          <div key={icon} style={{display:"flex",gap:"0.65rem",alignItems:"flex-start"}}>
            <span style={{fontSize:"1.12rem",flexShrink:0,marginTop:"0.1rem"}}>{icon}</span>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
              color:pal.ink,lineHeight:1.7}}>{text}</div>
          </div>
        ))}
      </div>
    </div>
    <Next dark={dark} onClick={next} label={tr("Five counting wonders →", "Cinque meraviglie del conteggio →")}/>
  </>
}

function COMB_S9({next,dark}){
  const pal=P(dark)
  const[openCard,setOpenCard]=useState(()=>new Set())
  // THE CLOSING QUESTION USED TO BE ON SCREEN FROM THE START, under five
  // cards nobody had opened yet. This slide is a menu, and a menu whose last
  // item is a test the reader can take without having read any of it is not
  // a menu, it is a page with a quiz at the bottom. Nothing below the five
  // exists until all five have been opened, and the header says how many are
  // left so the requirement is visible rather than mysterious.
  const[opened,setOpened]=useState(()=>new Set())
  const[tartRow,setTartRow]=useState(4)
  const[catalanN,setCatalanN]=useState(4)
  const[bDayPeople,setBDayPeople]=useState(23)
  const[derangeN,setDerangeN]=useState(4)
  const[ans,setAns]=useState(null)
  const ok=ans
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",8000)},[])

  // Triangle rows 0..7
  function tartRow_(n){
    const row=[1]
    for(let k=1;k<=n;k++) row.push(row[k-1]*(n-k+1)/k)
    return row
  }
  const TART_ROWS=Array.from({length:tartRow+1},(_,i)=>tartRow_(i))
  const curRow=TART_ROWS[tartRow]

  // Birthday paradox probability for p people
  function bdayProb(p){
    let prob=1
    for(let i=0;i<p;i++) prob*=(365-i)/365
    return 1-prob
  }
  const bdayPct=Math.round(bdayProb(bDayPeople)*1000)/10

  // Derangements: D_n = n! * sum((-1)^k / k!, k=0..n). The subscript is not
  // decoration: a one-argument D(n) would read as a two-argument count with its
  // k left off, which is how the Italian D(n,k) for disposizioni is written.
  function factorial(n){let r=1;for(let i=2;i<=n;i++)r*=i;return r}
  function derangements(n){
    if(n===0) return 1
    if(n===1) return 0
    return (n-1)*(derangements(n-1)+derangements(n-2))
  }
  const dn=derangements(derangeN)
  const fn=factorial(derangeN)
  const derangePct=Math.round(dn/fn*1000)/10

  const CARDS=[
    {
      key:"tartaglia",
      asks:false,
      title:tr("Tartaglia’s Triangle", "Triangolo di Tartaglia"),
      subtitle:tr("binomial coefficients in an infinite grid", "coefficienti binomiali in una griglia infinita"),
      emoji:"🔺",
      col:pal.viol,
      teaser:tr("Every number is the sum of the two above. Simple rule, half of mathematics hidden inside.", "Ogni numero è la somma dei due sopra. Una regola semplice, metà della matematica nascosta dentro."),
    },
    {
      key:"catalan",
      asks:true,
      title:tr("Catalan Numbers", "Numeri di Catalan"),
      subtitle:tr("the hidden pattern in parentheses, paths and trees", "lo schema nascosto in parentesi, percorsi e alberi"),
      emoji:"🌿",
      col:pal.sage,
      teaser:tr("How many ways can you fully parenthesise 4 numbers? How many paths cross a grid without going above the diagonal? The same sequence answers both.", "In quanti modi puoi mettere completamente tra parentesi 4 numeri? Quanti percorsi attraversano una griglia senza salire sopra la diagonale? La stessa successione risponde a entrambe."),
    },
    {
      key:"birthday",
      asks:false,
      title:tr("The Birthday Paradox", "Il paradosso del compleanno"),
      subtitle:tr("why 23 people is enough for even odds", "perché 23 persone bastano per una probabilità pari"),
      emoji:"🎂",
      col:pal.gold,
      teaser:tr("In a room of just 23 people, there’s already better than a 50% chance two share a birthday.", "In una stanza di appena 23 persone, c'è già più del 50% di probabilità che due compiano gli anni lo stesso giorno."),
    },
    {
      key:"derange",
      asks:true,
      title:tr("Derangements", "Dismutazioni"),
      subtitle:tr("how many permutations have no fixed point", "quante permutazioni non hanno punti fissi"),
      emoji:"🔄",
      col:pal.warm,
      teaser:tr("Four letters, four envelopes. How many ways can you deliver them so every letter goes to the wrong address?", "Quattro lettere, quattro buste. In quanti modi puoi consegnarle in modo che ogni lettera vada all'indirizzo sbagliato?"),
    },
    {
      key:"wonders",
      asks:false,
      title:tr("Combinatorics in the Real World", "Il calcolo combinatorio nel mondo reale"),
      subtitle:tr("DNA, Sudoku and chess: three impossible numbers", "DNA, Sudoku e scacchi: tre numeri impossibili"),
      emoji:"🌍",
      col:pal.sand,
      // The exponent is three billion, so it is set as one. Written
      // "4³ billion" it reads as 4³ = 64 and then a billion, off by roughly
      // a billion orders of magnitude, which deflates the one number the
      // card exists to show.
      teaser:<>{tr(<>Your DNA is one sequence out of 4<sup style={{whiteSpace:"nowrap"}}>3 billion</sup>. A Sudoku grid is one of
        6.67 × 10<sup>21</sup> valid solutions. Chess has more possible games than atoms in the universe.</>, <>Il tuo DNA è una sequenza su 4<sup style={{whiteSpace:"nowrap"}}>3 miliardi</sup>. Una griglia di Sudoku è una di 6,67 × 10<sup>21</sup> soluzioni valide. Gli scacchi hanno più partite possibili degli atomi nell'universo.</>)}</>,
    },
  ]
  // ONE IS ENOUGH. These five are curiosities: a reader who wants all of
  // them can have all of them, and a reader who has had enough after the
  // first should be able to leave. Requiring all five turned an invitation
  // into a chore, and it was the only gate in the chapter standing in
  // front of content nobody is being taught. So the closing question
  // arrives as soon as ONE card has been opened, and nothing announces
  // that it has: no counter to finish, no line promising that the
  // question is waiting behind the fifth. It is simply there, below
  // everything, when the reader scrolls past the cards they wanted.
  const anyOpened = opened.size>=1

  // OPENING A CARD USED TO THROW THE READER PAST IT. Only one card is
  // open at a time, so tapping a card below the open one collapses that
  // one first: several hundred pixels vanish from ABOVE the tap, the
  // page slides up under the finger, and the card that just opened ends
  // up somewhere off screen with its body already scrolled past. From
  // the reader's side the tap scrolled them into the middle of
  // something. The card being opened is brought to the top of the view
  // instead, after the collapse and the expansion have both been laid
  // out, so the thing you asked for is the thing you are looking at.
  const cardRefs = useRef({})
  // THE CARDS ACCUMULATE. Only one was open at a time, so reading the
  // fourth wonder closed the third, and the scroll correction below existed
  // only to cope with the page jumping as something above collapsed. With
  // nothing collapsing, the correction is a single scroll to the card the
  // reader asked for, and only when it opens below the fold.
  function openCardAt(key){
    const closing = openCard.has(key)
    setOpenCard(p=>{const n=new Set(p); closing?n.delete(key):n.add(key); return n})
    if(closing) return
    setOpened(o=>o.has(key)?o:new Set(o).add(key))
    requestAnimationFrame(()=>requestAnimationFrame(()=>{
      const el = cardRefs.current[key]
      if(!el||typeof el.getBoundingClientRect!=="function") return
      const top = el.getBoundingClientRect().top
      if(top < 60 || top > window.innerHeight - 140){
        window.scrollTo({top:Math.max(0, window.scrollY + top - 86),behavior:glide()})
      }
    }))
  }



  return<>
    <SlideIntro dark={dark} beats={[
      {mood:"idle",eyebrow:"Coach Pi",
       text:tr("All five of these are counting. Carefully, but only counting.", "Tutte e cinque queste sono conteggio. Con attenzione, ma solo conteggio.")},
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}}>
      <div className="kaus-eyebrow" style={{display:"flex",alignItems:"center",gap:"0.55rem",marginBottom:"1.3rem"}}>
        <div style={{width:"20px",height:"3px",borderRadius:"2px",background:pal.gold,flexShrink:0}}/>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700,
          color:pal.goldT,textTransform:"uppercase",letterSpacing:"0.1em"}}>{tr(<>
          The Wonders
        </>, <>Le meraviglie</>)}</div>
      </div>
      <div style={{borderLeft:`5px solid ${pal.gold}`,paddingLeft:"1.2rem",marginBottom:"1rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.82rem",fontWeight:800,letterSpacing:"-0.015em",
          color:pal.ink,lineHeight:1.2,marginBottom:"0.4rem"}}>
        {/* "BONUS: YOU ALREADY UNDERSTAND THEM" tells the reader what they
            understand, which is not something a heading can know, and the
            line under it then said the same thing again. The heading makes
            the claim about the five results instead. */}{tr(<>
          Five results that look like magic.<br/>
          <span style={{color:pal.goldT}}>Every one of them is a count.</span></>, <>Cinque risultati che sembrano magia.<br/><span style={{color:pal.goldT}}>Ognuno di loro è un conteggio.</span></>)}
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.85}}>{tr(<>
          Open one and the trick stops being a trick: underneath each is something you have
          already spent this chapter doing.
        </>, <>Aprine uno e il trucco smette di essere un trucco: sotto ciascuno c'è qualcosa che hai già passato questo capitolo a fare.</>)}</div>
        {/* NO COUNTER AND NO PROMISE. "3 of 5 opened" and "open all five
            and the last question arrives" between them made five
            optional curiosities look like a checklist with a reward at
            the end. Open the ones you want. */}
        <div style={{fontSize:"1.2rem",color:pal.ink2,lineHeight:1.6,marginTop:"0.5rem"}}>{tr(<>
          Open whichever ones you want.
        </>, <>Apri quelli che vuoi.</>)}</div>
      </div>
    </motion.div>

    {/* Cards */}
    {CARDS.map(({key,title,subtitle,emoji,col,teaser,asks},ci)=>(
      <motion.div key={key} layout ref={el=>{cardRefs.current[key]=el}}
        style={{marginBottom:"0.8rem",scrollMarginTop:86}}>
        <motion.div layout onClick={()=>openCardAt(key)}
          role="button" tabIndex={0} aria-expanded={openCard.has(key)}
          aria-label={tr(`${title}: open it`, `${title}: aprila`)}
          onKeyDown={e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();e.stopPropagation();openCardAt(key)}}}
          whileHover={{scale:1.008,borderColor:col}} whileTap={{scale:0.995}}
          /* A CLOSED CARD USED TO BE A HAIRLINE ON THE PAGE BACKGROUND, its
             border at 19% alpha and no surface of its own, so five of them
             in a column read as one block of text with arrows in it rather
             than as five things you can open. Closed, it now has its own
             tinted surface and a border you can see; opened, it lifts. */
          style={{borderRadius:12,overflow:"hidden",cursor:"pointer",
            border:`2px solid ${openCard.has(key)?col:col+"66"}`,
            background:dark?`${col}10`:`${col}08`,
            boxShadow:openCard.has(key)
              ?(dark?`0 8px 28px ${col}40`:`0 6px 20px ${col}22`)
              :(dark?"none":`0 2px 8px ${col}14`),
            transition:"border-color 0.25s,box-shadow 0.25s"}}>

          {/* FIVE CARDS IN A COLUMN HAVE TO LOOK LIKE FIVE THINGS. They
              shared one layout, one type size and one grey for the
              teaser, so the column read as a list of paragraphs with
              arrows beside them. Each one now opens with a band in its
              own colour carrying a numbered disc, the emoji and the
              subtitle, and the teaser sits underneath against a rule in
              the same colour with room around it. The word that tells
              the reader what to do is on the card, not in a caption
              somewhere above the five. */}
          <div style={{background:openCard.has(key)?FILL(col):(dark?`${col}1c`:`${col}12`),
            padding:"0.6rem 0.95rem",display:"flex",alignItems:"center",gap:"0.6rem",
            transition:"background 0.25s"}}>
            <span style={{flexShrink:0,width:30,height:30,borderRadius:"50%",
              display:"flex",alignItems:"center",justifyContent:"center",fontSize:"1.12rem",
              background:openCard.has(key)?"rgba(255,255,255,0.22)":(dark?`${col}2e`:`${col}1f`)}}>
              {emoji}
            </span>
            <div style={{flex:1,minWidth:0}}>
              <div style={{fontFamily:"'Fraunces',serif",
                fontSize:"clamp(1.24rem,4.4vw,1.38rem)",fontWeight:800,
                color:openCard.has(key)?"#fff":pal.ink,lineHeight:1.25}}>{title}</div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,
                letterSpacing:"0.03em",lineHeight:1.35,
                color:openCard.has(key)?"rgba(255,255,255,0.88)":TXT(col, dark)}}>{subtitle}</div>
            </div>
            <motion.div animate={{rotate:openCard.has(key)?90:0}} transition={{duration:0.2}}
              style={{fontFamily:"'DM Mono',monospace",fontSize:"1.4rem",fontWeight:800,
                color:openCard.has(key)?"#fff":TXT(col, dark),flexShrink:0}}>›</motion.div>
          </div>
          <div style={{padding:"0.75rem 0.95rem 0.8rem",
            background:openCard.has(key)?(dark?`${col}12`:`${col}0a`):"transparent"}}>
            <div style={{borderLeft:`3px solid ${col}66`,paddingLeft:"0.8rem",
              fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
              color:pal.ink,lineHeight:1.65}}>{fixExp(teaser)}</div>
            {/* "tap for the answer" only fits the cards whose teaser
                asks something. Three of the five state a fact instead,
                and promising an answer to a question nobody asked is
                the small kind of imprecision that adds up. The flag
                lives on the card rather than being sniffed out of the
                teaser: the first version tested the text and got two of
                them backwards, because a teaser written as JSX is not a
                string and the test quietly fell through to its empty
                case. */}
            {!openCard.has(key)&&<div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
              fontWeight:800,letterSpacing:"0.08em",textTransform:"uppercase",
              color:TXT(col, dark),marginTop:"0.5rem",paddingLeft:"0.8rem"}}>
              {asks ? tr("tap for the answer ›", "tocca per la risposta ›") : tr("tap to see why ›", "tocca per vedere perché ›")}
            </div>}
          </div>

          <AnimatePresence>
            {openCard.has(key)&&<motion.div initial={{height:0,opacity:0}}
              animate={{height:"auto",opacity:1}} exit={{height:0,opacity:0}}
              style={{overflow:"hidden"}}>
              <div onClick={e=>e.stopPropagation()} className="kaus-cardx" style={{borderTop:`1px solid ${col}20`,
                padding:"0.9rem 1.1rem",
                background:dark?`${col}09`:`${col}05`}}>

                {/* TARTAGLIA */}
                {key==="tartaglia"&&<>
                  <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
                    color:pal.ink,lineHeight:1.8,marginBottom:"0.85rem"}}>
                    {tr(<><strong style={{color:pal.sageT}}>Every cell is the sum of the two above it</strong>. That one rule generates, row by row,
                    all binomial coefficients, the Fibonacci numbers hidden in the diagonals,
                    and a power of 2 in every row sum.
                  </>, <><strong style={{color:pal.sageT}}>Ogni casella è la somma delle due sopra</strong>. Quella sola regola genera, riga dopo riga, tutti i coefficienti binomiali, i numeri di Fibonacci nascosti nelle diagonali, e una potenza di 2 nella somma di ogni riga.</>)}</div>
                  {/* Row slider */}
                  <div style={{display:"flex",alignItems:"center",gap:"0.6rem",marginBottom:"0.75rem"}}>
                    {tr(<><span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700,color:pal.violT}}>row n=</span></>, <><span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700,color:pal.violT}}>riga n=</span></>)}
                    {[0,1,2,3,4,5,6,7].map(i=>(
                      <motion.button key={i} whileHover={tartRow!==i?{scale:1.12,y:-1}:{}} whileTap={{scale:0.9}}
                        onClick={()=>setTartRow(i)}
                        style={{width:30,height:30,borderRadius:6,border:"none",
                          cursor:"pointer",fontFamily:"'DM Mono',monospace",
                          fontSize:"0.93rem",fontWeight:700,
                          background:tartRow===i?pal.violF:`${pal.violF}18`,
                          color:TXT(tartRow===i?"#fff":pal.viol, dark)}}>
                        {i}
                      </motion.button>
                    ))}
                  </div>
                  {/* Triangle display */}
                  <div style={{display:"flex",flexDirection:"column",gap:"4px",marginBottom:"0.75rem"}}>
                    {TART_ROWS.map((row,ri)=>(
                      <div key={ri} style={{display:"flex",justifyContent:"center",gap:4}}>
                        {row.map((v,ki)=>(
                          <motion.div key={ki}
                            animate={{background:ri===tartRow?pal.viol:`${pal.viol}${ri===TART_ROWS.length-1?"40":"18"}`,
                              scale:ri===tartRow?1.12:1}}
                            style={{minWidth:ri===tartRow?34:26,height:ri===tartRow?34:26,
                              borderRadius:6,display:"flex",alignItems:"center",
                              justifyContent:"center"}}>
                            <span style={{fontFamily:"'DM Mono',monospace",
                              fontSize:ri===tartRow?"1rem":"0.85rem",fontWeight:ri===tartRow?800:500,
                              color:TXT(ri===tartRow?"#fff":(dark?"rgba(255,255,255,0.5)":"rgba(0,0,0,0.4)"), dark)}}>
                              {v}
                            </span>
                          </motion.div>
                        ))}
                      </div>
                    ))}
                  </div>
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",
                    color:pal.violT,fontWeight:800}}>{tr(<>
                    Row {tartRow}: sum = </>, <>Riga {tartRow}: somma = </>)}{curRow.reduce((a,b)=>a+b,0)} = 2{sup(tartRow)} ✓
                  </div>
                </>}

                              {/* CATALAN */}
                {key==="catalan"&&<>
                  <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
                    color:pal.ink,lineHeight:1.8,marginBottom:"0.8rem"}}>{tr(<>
                    The Catalan numbers count an astonishing variety of things that seem unrelated:
                    valid bracket sequences, triangulations of a polygon, binary trees, grid paths that never cross the diagonal.
                    C_1=1, C_2=2, C_3=5, C_4=14, C_5=42. <strong style={{color:pal.warmT}}>One formula, C_n = C(2n,n)/(n+1),
                    with endlessly many interpretations</strong>.
                  </>, <>I numeri di Catalan contano una varietà sorprendente di cose che sembrano scollegate: sequenze di parentesi valide, triangolazioni di un poligono, alberi binari, percorsi su una griglia che non attraversano mai la diagonale. C_1=1, C_2=2, C_3=5, C_4=14, C_5=42. <strong style={{color:pal.warmT}}>Una formula, C_n = C(2n,n)/(n+1), con infinite interpretazioni</strong>.</>)}</div>
                  {/* THE DERIVATION WAS A PARAGRAPH OF ALGEBRA SET AS PROSE:
                      reflect the bad paths, write both counts with factorials
                      over the same (2n)!, move one factor across, read off the
                      difference. Eight lines, and a reader following it has to
                      hold three expressions in their head with nothing on the
                      page to look at. The idea is one sentence and the
                      arithmetic is two lines of mathematics, so it is set as
                      one sentence and two lines of mathematics. */}
                  <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
                    color:pal.ink,lineHeight:1.8,marginBottom:"0.6rem"}}>{tr(<>
                    The n+1 underneath is not a correction somebody bolted on. It is{" "}
                    <strong style={{color:pal.warmT}}>everything minus the bad ones</strong>,
                    again: count every path, then take off the ones that cross the diagonal.
                  </>, <>L'n+1 al denominatore non è una correzione attaccata da qualcuno. È di nuovo <strong style={{color:pal.warmT}}>tutto meno quelli cattivi</strong>: conta ogni percorso, poi togli quelli che attraversano la diagonale.</>)}</div>
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
                    fontWeight:700,color:pal.ink,lineHeight:1.9,marginBottom:"0.6rem",
                    padding:"0.7rem 0.9rem",borderRadius:12,
                    borderLeft:`4px solid ${pal.warm}`,
                    background:dark?`${pal.warm}12`:`${pal.warm}08`,
                    overflowWrap:"anywhere"}}>
                    <div>{tr(<>every path &nbsp;=&nbsp; C(2n, n)</>, <>ogni percorso  =  C(2n, n)</>)}</div>
                    <div>{tr(<>bad paths &nbsp;=&nbsp; C(2n, n+1)</>, <>percorsi cattivi  =  C(2n, n+1)</>)}</div>
                    <div style={{color:TXT(pal.warmT, dark)}}>{tr(<>difference &nbsp;=&nbsp; C(2n, n) / (n+1)</>, <>differenza  =  C(2n, n) / (n+1)</>)}</div>
                  </div>
                  <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
                    color:pal.ink,lineHeight:1.8,marginBottom:"0.8rem"}}>{tr(<>
                    Every bad path can be folded over at its first crossing into a path with one
                    more up-step than right, which is what makes the second count exact. The
                    division is what is left when you subtract it.
                  </>, <>Ogni percorso cattivo si può ripiegare al suo primo attraversamento in un percorso con un passo in su in più che a destra, ed è quello che rende esatto il secondo conteggio. La divisione è quello che resta quando lo sottrai.</>)}</div>
                  <div style={{display:"flex",gap:"0.4rem",marginBottom:"0.75rem",flexWrap:"wrap"}}>
                    {[1,2,3,4,5,6].map(i=>(
                      <motion.button key={i} whileHover={catalanN!==i?{scale:1.1,y:-1}:{}} whileTap={{scale:0.9}}
                        onClick={()=>setCatalanN(i)}
                        style={{flex:1,minWidth:36,height:36,borderRadius:6,border:"none",
                          cursor:"pointer",fontFamily:"'DM Mono',monospace",
                          fontSize:"0.93rem",fontWeight:catalanN===i?700:400,
                          background:catalanN===i?pal.sageF:`${pal.sageF}18`,
                          color:TXT(catalanN===i?"#fff":pal.sageT, dark)}}>
                        {i}
                      </motion.button>
                    ))}
                  </div>
                  {[1,2,3,4,5,6].filter(i=>catalanN===i).map(i=>{
                    const catalans=[0,1,2,5,14,42,132]
                    const examples=[
                      // Cₙ counts the bracketings of n+1 numbers, which
                      // every other line here says, so C₁ is a bracketing
                      // of two numbers. "The trivial one: (a)" is one
                      // number and breaks the pattern the sequence shows.
                      "",tr("1 way to bracket two numbers: (a·b)", "1 modo di mettere tra parentesi due numeri: (a·b)"),
                      tr("2 ways: (a·b)·c or a·(b·c)", "2 modi: (a·b)·c oppure a·(b·c)"),
                      tr("5 ways to parenthesise 4 numbers", "5 modi di mettere tra parentesi 4 numeri"),
                      tr("14 ways to parenthesise 5 numbers", "14 modi di mettere tra parentesi 5 numeri"),
                      tr("42 ways to parenthesise 6 numbers", "42 modi di mettere tra parentesi 6 numeri"),
                      tr("132 ways for seven numbers. You would not want to list them.", "132 modi per sette numeri. Non vorresti elencarli."),
                    ]
                    return<div key={i}>
                      <div style={{padding:"0.55rem 0.75rem",borderRadius:9,marginBottom:"0.4rem",
                        background:dark?`${pal.sage}18`:`${pal.sage}10`,
                        border:`1.5px solid ${pal.sage}40`}}>
                        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700,color:pal.sageT,marginBottom:"0.2rem"}}>
                          C_{i} = C(2×{i},{i}) / ({i}+1) = C({2*i},{i}) / {i+1}
                        </div>
                        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.7rem",
                          fontWeight:700,color:pal.sageT,lineHeight:1}}>{catalans[i]}</div>
                      </div>
                      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
                        color:pal.ink,lineHeight:1.65}}>{examples[i]}</div>
                    </div>
                  })}
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
                    color:pal.sageT,fontWeight:700,marginTop:"0.55rem"}}>{tr(<>
                    C_n = C(2n,n)/(n+1), one formula found in triangles, trees and paths.
                  </>, <>C_n = C(2n,n)/(n+1), una formula che si trova in triangoli, alberi e percorsi.</>)}</div>
                </>}

                {/* WONDERS */}
                {key==="wonders"&&<>
                  <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
                    color:pal.ink,lineHeight:1.82,marginBottom:"0.8rem"}}>{tr(<>
                    Three numbers that defy intuition, each a direct consequence of the counting tools you now have.
                  </>, <>Tre numeri che sfidano l'intuizione, ognuno conseguenza diretta degli strumenti di conteggio che ora hai.</>)}</div>
                  <div style={{display:"flex",flexDirection:"column",gap:"0.55rem"}}>
                    {[
                      {emoji:"🧬",label:tr("DNA", "DNA"),formula:<>4<sup>3,000,000,000</sup></>,
                       text:<>{tr(<>Your genome is about 3 billion base pairs, each one of 4 bases. Every person who
                         has ever lived is one unique sequence in a space of 4<sup style={{whiteSpace:"nowrap"}}>3 billion</sup> possibilities,
                         a number with 1.8 billion digits.</>, <>Il tuo genoma è fatto di circa 3 miliardi di coppie di basi, ognuna una di 4 basi. Ogni persona mai vissuta è una sequenza unica in uno spazio di 4<sup style={{whiteSpace:"nowrap"}}>3 miliardi</sup> possibilità, un numero con 1,8 miliardi di cifre.</>)}</>,col:pal.warm},
                      {emoji:"🔢",label:tr("Sudoku", "Sudoku"),formula:"6.67 × 10²¹",
                       text:tr("Valid 9×9 Sudoku solutions number 6,670,903,752,021,072,936,960. The rules collapse 9⁸¹ ≈ 10⁷⁷ random grids down to this, and combinatorics tells you the size of both spaces.", "Le soluzioni valide del Sudoku 9×9 sono 6.670.903.752.021.072.936.960. Le regole riducono 9⁸¹ ≈ 10⁷⁷ griglie casuali a queste, e il calcolo combinatorio ti dice la grandezza di entrambi gli spazi."),col:pal.sage},
                      {emoji:"♟️",label:tr("Chess", "Scacchi"),formula:"10¹²⁰",
                       text:tr("The Shannon number: estimated possible chess games. After White’s first move and Black’s first, there are already 400 positions. After 3 moves each: about 121 million games, though far fewer distinct positions, since different move orders arrive at the same board. No computer will ever play every game.", "Il numero di Shannon: le partite a scacchi possibili stimate. Dopo la prima mossa del Bianco e la prima del Nero, ci sono già 400 posizioni. Dopo 3 mosse ciascuno: circa 121 milioni di partite, anche se molte meno posizioni distinte, perché ordini di mosse diversi arrivano alla stessa scacchiera. Nessun computer giocherà mai ogni partita."),col:pal.viol},
                    ].map(({emoji,label,formula,text,col})=>(
                      <div key={label} style={{padding:"0.6rem 0.8rem",borderRadius:12,
                        background:dark?`${col}10`:`${col}07`,
                        border:`1px solid ${col}30`,
                        display:"flex",gap:"0.65rem",alignItems:"flex-start"}}>
                        <span style={{fontSize:"1.2rem",flexShrink:0}}>{emoji}</span>
                        <div>
                          <div style={{display:"flex",alignItems:"baseline",gap:"0.5rem",marginBottom:"0.2rem"}}>
                            <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",
                              fontWeight:700,color:TXT(col, dark),textTransform:"uppercase",letterSpacing:"0.06em"}}>{label}</span>
                            <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.4rem",
                              fontWeight:800,color:TXT(col, dark)}}>{fixExp(formula)}</span>
                          </div>
                          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
                            color:pal.ink,lineHeight:1.65}}>{fixExp(text)}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                </>}

                {/* BIRTHDAY PARADOX */}
                {key==="birthday"&&<>
                  {/* The mechanism, pairs rather than people, and the
                      climb are both drawn: the live pair count sits
                      beside the probability, the bar fills as the odds
                      rise, and the 50% line is marked so the crossing at
                      23 is a visible event rather than a sentence. */}
                  <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
                    color:pal.ink,lineHeight:1.8,marginBottom:"0.8rem"}}>{tr(<>
                    You are not checking one person against one fixed date, you are checking
                    every <em>pair</em> of people against each other, and the pairs grow far
                    faster than the people do. Count the ways everyone <em>differs</em>,
                    P(365, 23) over 365²³, which is 49.3%, and{" "}
                    <strong style={{color:pal.goldT}}>at least one match is everything minus
                    none</strong>: 50.7%.
                  </>, <>Non stai confrontando una persona con una data fissa, stai confrontando ogni <em>coppia</em> di persone tra loro, e le coppie crescono molto più in fretta delle persone. Conta i modi in cui sono tutti <em>diversi</em>, P(365, 23) su 365²³, che fa il 49,3%, e <strong style={{color:pal.goldT}}>almeno una coincidenza è tutto meno nessuna</strong>: 50,7%.</>)}</div>
                  {/* THE TWO CAVEATS WERE BURIED INSIDE THAT PARAGRAPH, which
                      ran to eight hundred characters and carried four separate
                      points. They are two short lines of their own now. */}
                  <div style={{fontSize:"1.16rem",color:pal.ink,lineHeight:1.7,
                    marginBottom:"0.8rem"}}>{tr(<>
                    It is a probability only because the 365 days are being treated as equally
                    likely and the people as independent: no leap days, no twins. And 253/365,
                    the answer most people reach for, adds one probability per pair as though
                    two pairs could not match at once.
                  </>, <>È una probabilità solo perché i 365 giorni sono trattati come ugualmente probabili e le persone come indipendenti: niente anni bisestili, niente gemelli. E 253/365, la risposta che quasi tutti prendono, somma una probabilità per coppia come se due coppie non potessero coincidere insieme.</>)}</div>
                  {/* people slider */}
                  {/* The three labels around this control take the 1rem
                      floor. This one is a two-item space-between row with
                      a 1.5rem number opposite it, so it takes the size
                      with no layout consequence; the tile grid and the
                      axis below it needed a real pass. */}
                  <div style={{marginBottom:"0.75rem"}}>
                    <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
                      fontWeight:700,color:pal.goldT,marginBottom:"0.3rem"}}>{tr(<>
                      people in the room
                    </>, <>persone nella stanza</>)}</div>
                    <RangeSlider value={bDayPeople} min={2} max={60} step={1} onChange={setBDayPeople} color={pal.gold} dark={dark}
                      ariaLabel={tr("people in the room", "persone nella stanza")} valueText={tr(`${bDayPeople} people`, `${bDayPeople} persone`)}/>
                  </div>

                  {/* The two quantities side by side, colour matched:
                      people in gold (the slider), pairs in violet (the
                      real driver). */}
                  {/* auto-fit stacks the pair below roughly 400px, and
                      each tile then becomes a wide row, number above and
                      label on one or two lines, which is also the
                      arrangement that lets the two numbers be compared at
                      a glance rather than squinted at. This card sits two
                      containers deep, the accordion body inside the
                      slide's own padding, so a hard 1fr 1fr gives each
                      tile about 120px of usable width on a phone and
                      "chance at least two share a birthday" breaks into
                      five ragged lines. */}
                  <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(175px, 100%), 1fr))",
                    gap:"0.55rem",marginBottom:"0.55rem"}}>
                    {[
                      {col:pal.viol, val:(bDayPeople*(bDayPeople-1)/2).toLocaleString(tr("en-GB", "it-IT")),
                       lbl:tr(`C(${bDayPeople},2) pairs to check`, `C(${bDayPeople},2) coppie da controllare`)},
                      {col:pal.gold, val:`${bdayPct}%`,
                       lbl:tr("chance at least two share a birthday", "probabilità che almeno due compiano gli anni lo stesso giorno")},
                    ].map(({col,val,lbl})=>(
                      <div key={lbl} style={{padding:"0.7rem 0.75rem",borderRadius:12,textAlign:"center",
                        background:dark?`${col}18`:`${col}0c`,border:`1.5px solid ${col}`}}>
                        <motion.div key={val} initial={{scale:1.25}} animate={{scale:1}}
                          transition={{type:"spring",stiffness:420,damping:17}}
                          style={{fontFamily:"'DM Mono',monospace",fontSize:"2rem",
                            fontWeight:800,color:TXT(col, dark),lineHeight:1.1}}>{val}</motion.div>
                        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.12rem",
                          color:pal.ink2,marginTop:"0.2rem",lineHeight:1.4}}>{lbl}</div>
                      </div>
                    ))}
                  </div>

                  {/* The climb itself, with the 50% line marked so the
                      tipping point at 23 is something the bar is WATCHED
                      crossing. */}
                  <div style={{position:"relative",height:16,borderRadius:6,marginBottom:"0.5rem",
                    background:dark?"rgba(255,255,255,0.07)":"rgba(0,0,0,0.06)",overflow:"hidden"}}>
                    <motion.div animate={{width:`${bdayPct}%`}}
                      transition={{type:"spring",stiffness:120,damping:20}}
                      style={{height:"100%",borderRadius:6,
                        background:bdayPct>=50?pal.gold:pal.warm}}/>
                    <div style={{position:"absolute",left:"50%",top:0,bottom:0,width:2,
                      background:pal.viol,opacity:0.85}}/>
                  </div>
                  {/* The axis ticks are three strings of four characters
                      in a space-between row, so the size goes up at no
                      layout cost, and the 50% tick is the one the bar is
                      being watched against. */}
                  <div style={{display:"flex",justifyContent:"space-between",
                    fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",color:pal.ink2,marginBottom:"0.5rem"}}>
                    <span>0%</span><span style={{color:pal.violT,fontWeight:700}}>50%</span><span>100%</span>
                  </div>

                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
                    color:pal.goldT,fontWeight:700}}>
                    {bDayPeople<23?tr(`At ${bDayPeople} people it is still under half.`, `Con ${bDayPeople} persone è ancora sotto la metà.`)
                      :bDayPeople===23?tr("23 people, the classic tipping point, just past 50%.", "23 persone, il classico punto di svolta, appena oltre il 50%.")
                      :bDayPeople<50?tr(`Past 23 it climbs fast: already ${bdayPct}%.`, `Oltre 23 sale in fretta: già il ${bdayPct}%.`)
                      :tr("At 50 people and beyond, a shared birthday is nearly certain.", "Da 50 persone in su, un compleanno in comune è quasi certo.")}
                  </div>
                </>}

                                {/* DERANGEMENTS */}
                {key==="derange"&&<>
                  {/* The definition, the formula as a real object, and
                      the limit as the headline it deserves, plus the one
                      line saying what it is FOR. Five flat lines carrying
                      all of it at identical weight put the most striking
                      fact on the slide, that the ratio is essentially
                      constant, in the fourth clause of a paragraph. */}
                  {/* THE DEFINITION AND THE NOTATION CLASH WERE ONE PARAGRAPH.
                      A reader meeting the word for the first time had to take
                      the definition, the picture and a disambiguation from a
                      different slide in one breath. Definition first, on its
                      own; the notation note after it, where somebody who is
                      confused between the two symbols will look. */}
                  <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75,marginBottom:"0.6rem"}}>{tr(<>
                    A <em>derangement</em> of n objects is a permutation in which{" "}
                    <strong style={{color:pal.warmT}}>no element</strong> ends up in its
                    original position. Every letter in the wrong envelope, every guest handed
                    somebody else’s coat.
                  </>, <>Una <em>dismutazione</em> di n oggetti è una permutazione in cui <strong style={{color:pal.warmT}}>nessun elemento</strong> finisce nella sua posizione originale. Ogni lettera nella busta sbagliata, ogni ospite che riceve il cappotto di qualcun altro.</>)}</div>
                  <div style={{fontSize:"1.16rem",color:pal.ink,lineHeight:1.65,marginBottom:"0.7rem",
                    padding:"0.7rem 0.9rem",borderRadius:12,
                    borderLeft:`4px solid ${pal.warm}`,
                    background:dark?`${pal.warm}12`:`${pal.warm}08`}}>{tr(<>
                    Written <strong style={{color:pal.warmT}}>D<sub>n</sub></strong>, with the n
                    as a subscript and no second argument. That is what tells it apart from the{" "}
                    <strong>D(n, k)</strong> of the arrangements slide: that one picks k out of n
                    and orders them, while a derangement permutes the whole set, so there is
                    nothing for a second argument to count.
                  </>, <>Si scrive <strong style={{color:pal.warmT}}>D<sub>n</sub></strong>, con la n come indice e nessun secondo argomento. È questo che la distingue dalla <strong>D(n, k)</strong> della slide sulle disposizioni: quella sceglie k su n e li ordina, mentre una dismutazione permuta tutto l'insieme, quindi non c'è niente da contare per un secondo argomento.</>)}</div>
                  <div style={{textAlign:"center",padding:"0.7rem 0.8rem",borderRadius:12,
                    marginBottom:"0.7rem",background:dark?`${pal.warm}14`:`${pal.warm}09`,
                    border:`1.5px solid ${pal.warm}66`}}>
                    <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.4rem",fontWeight:800,
                      color:pal.warmT,lineHeight:1.4,wordBreak:"break-word"}}>
                      D<sub>n</sub> = n! · Σ (−1)<sup>k</sup> / k!{"  "}(k = 0…n)
                    </div>
                    {/* This line is the only place the derangement
                        formula is connected back to inclusion-exclusion,
                        so it sits at the body floor. */}
                    <div style={{fontSize:"1.3rem",color:pal.ink2,lineHeight:1.5,marginTop:"0.25rem"}}>{tr(<>
                      inclusion-exclusion again: strike out every permutation that fixes
                      something, then put back what you struck twice
                    </>, <>di nuovo inclusione-esclusione: cancella ogni permutazione che fissa qualcosa, poi rimetti quello che hai cancellato due volte</>)}</div>
                  </div>
                  <div style={{borderLeft:`5px solid ${pal.viol}`,paddingLeft:"1rem",marginBottom:"0.8rem"}}>
                    <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:800,
                      color:pal.ink,lineHeight:1.35,marginBottom:"0.2rem"}}>{tr(<>
                      The startling part: the fraction barely moves.
                    </>, <>La parte sorprendente: la frazione si muove appena.</>)}</div>
                    <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.7}}>{tr(<>
                      D<sub>n</sub>/n! →{" "}
                      <b style={{color:pal.violT,fontWeight:800}}>1/e ≈ 36.8%</b>, and it is
                      already there by n = 5. Hand out a hundred coats at random or a
                      million, and the chance that nobody gets their own is the same
                      number. That is why this shows up far outside puzzles: it is the
                      baseline for “how often does a random shuffle leave nothing in
                      place”.
                    </>, <>D<sub>n</sub>/n! → <b style={{color:pal.violT,fontWeight:800}}>1/e ≈ 36,8%</b>, e ci arriva già per n = 5. Distribuisci a caso cento cappotti o un milione, e la probabilità che nessuno riceva il proprio è lo stesso numero. È per questo che compare ben oltre gli indovinelli: è il riferimento per “quanto spesso un mescolamento casuale non lascia niente al suo posto”.</>)}</div>
                  </div>
                  {/* n selector */}
                  <div style={{display:"flex",gap:"0.4rem",marginBottom:"0.75rem"}}>
                    {[2,3,4,5,6,7,8].map(i=>(
                      <motion.button key={i} whileHover={derangeN!==i?{scale:1.12,y:-1}:{}} whileTap={{scale:0.9}}
                        onClick={()=>setDerangeN(i)}
                        style={{flex:1,height:30,borderRadius:6,border:"none",
                          cursor:"pointer",fontFamily:"'DM Mono',monospace",
                          fontSize:"0.93rem",fontWeight:700,
                          background:derangeN===i?pal.warmF:`${pal.warmF}18`,
                          color:TXT(derangeN===i?"#fff":pal.warmT, dark)}}>
                        {i}
                      </motion.button>
                    ))}
                  </div>
                  {/* Three hard columns inside an accordion inside a
                      phone-width card; these fold. */}
                  <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(145px, 100%), 1fr))",
                    gap:"0.5rem",marginBottom:"0.5rem"}}>
                    {[
                      {label:tr("total permutations", "permutazioni totali"),val:`${derangeN}! = ${fn}`,col:pal.ink2},
                      {label:"derangements D"+"₂₃₄₅₆₇₈"[derangeN-2],val:String(dn),col:pal.warm},
                      {label:tr("ratio D/n!", "rapporto D/n!"),val:`${derangePct}%`,col:pal.viol},
                    ].map(({label,val,col})=>(
                      <div key={label} style={{padding:"0.5rem 0.6rem",borderRadius:9,
                        background:dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.04)",
                        border:`1px solid ${pal.viol}15`}}>
                        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
                          color:pal.ink2,marginBottom:"0.2rem",lineHeight:1.35}}>{label}</div>
                        <motion.div key={val} initial={{scale:1.25}} animate={{scale:1}}
                          transition={{type:"spring",stiffness:420,damping:17}}
                          style={{fontFamily:"'DM Mono',monospace",fontSize:"1.4rem",
                            fontWeight:800,color:TXT(col, dark)}}>{val}</motion.div>
                      </div>
                    ))}
                  </div>
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
                    color:pal.violT,fontWeight:700}}>{tr(<>
                    1/e ≈ 36.79% is the limit as n → ∞, and already at n=8 you are at {Math.round(derangements(8)/factorial(8)*1000)/10}%.
                  </>, <>1/e ≈ 36,79% è il limite per n → ∞, e già con n=8 sei al {Math.round(derangements(8)/factorial(8)*1000)/10}%.</>)}</div>
                  <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
                    lineHeight:1.8,marginTop:"0.7rem"}}>{tr(<>
                    And e is not a coincidence here, it is inclusion-exclusion, run over the n
                    ways a letter can land in its own envelope. Subtract the
                    arrangements fixing letter 1, then letter 2, and so on; add back the ones you
                    double-subtracted; keep alternating. What falls out is{" "}
                    <strong style={{color:pal.violT}}>Dₙ/n! = 1 − 1/1! + 1/2! − 1/3! + … ± 1/n!</strong>,
                    and that alternating sum is the series for e<sup>x</sup> from Sequences
                    evaluated at x = −1. The envelopes never knew about e. The cancellation did.
                  </>, <>Ed e qui non è una coincidenza, è inclusione-esclusione, fatta sugli n modi in cui una lettera può finire nella propria busta. Sottrai le disposizioni che fissano la lettera 1, poi la lettera 2, e così via; risomma quelle che hai sottratto due volte; continua ad alternare. Quello che viene fuori è <strong style={{color:pal.violT}}>Dₙ/n! = 1 − 1/1! + 1/2! − 1/3! + … ± 1/n!</strong>, e quella somma a segni alterni è la serie di e<sup>x</sup> delle Successioni calcolata in x = −1. Le buste non hanno mai saputo niente di e. Lo sapeva la cancellazione.</>)}</div>
                </>}

              </div>
            </motion.div>}
          </AnimatePresence>
        </motion.div>
      </motion.div>
    ))}

    {anyOpened&&<>
    {/* The definition of a derangement is restated here, always visible,
        whatever the reader has opened, because it otherwise lives only
        inside one of five accordion cards that starts collapsed. The
        closing question is answerable by reasoning about six
        permutations, with the formula demoted to a cross-check in the
        explanation, rather than asking for an alternating sum to be
        ground out. */}
    <div className="kaus-cardx" style={{borderRadius:12,padding:"0.95rem 1.1rem",marginBottom:"0.2rem",
      border:`2px solid ${pal.warm}`,background:dark?`${pal.warm}12`:`${pal.warm}08`}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
        letterSpacing:"0.09em",textTransform:"uppercase",color:pal.warmT,marginBottom:"0.25rem"}}>{tr(<>
        One word you need for the question below
      </>, <>Una parola che ti serve per la domanda qui sotto</>)}</div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:800,color:pal.ink,
        lineHeight:1.35,marginBottom:"0.3rem"}}>{tr(<>
        A <span style={{color:pal.warmT}}>derangement</span> is a shuffle that moves
        absolutely everything.
      </>, <>Una <span style={{color:pal.warmT}}>dismutazione</span> è un mescolamento che sposta assolutamente tutto.</>)}</div>
      <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.7}}>{tr(<>
        Not one item may land back where it started. With three items labelled 1, 2, 3
        in slots 1, 2, 3, the shuffle{" "}
        <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontWeight:700,color:pal.warmT}}>[1, 3, 2]</span>{" "}
        does not count, because the 1 never moved.
      </>, <>Nemmeno un oggetto può tornare dove era partito. Con tre oggetti etichettati 1, 2, 3 nei posti 1, 2, 3, il mescolamento <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontWeight:700,color:pal.warmT}}>[1, 3, 2]</span> non vale, perché l'1 non si è mai mosso.</>)}</div>
    </div>

    <MCQ dark={dark} topic={tr("Shuffles that move everything", "Mescolamenti che spostano tutto")} flavour="last"
      accent={pal.warm}
      coachTip={tr("Everything moves at once. Not one at a time. That one word changes the whole count.", "Si muove tutto insieme. Non uno alla volta. Quella sola parola cambia tutto il conteggio.")}
      q={<>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"2rem",fontWeight:800,
          color:pal.warmT,lineHeight:1.2,marginBottom:"0.4rem",textAlign:"center"}}>{tr(<>
          3 items, 3 slots
        </>, <>3 oggetti, 3 posti</>)}</div>
        <div style={{fontSize:"1.3rem",fontWeight:700,color:pal.ink,lineHeight:1.5,textAlign:"center"}}>{tr(<>
          Of the 6 possible shuffles, how many leave{" "}
          <b style={{color:pal.warmT}}>nothing</b> in its original slot?
        </>, <>Dei 6 mescolamenti possibili, quanti non lasciano <b style={{color:pal.warmT}}>niente</b> nel suo posto originale?</>)}</div>
      </>}
      options={[
        tr("2, from D₃ = 3!·(1 − 1 + 1/2! − 1/3!)", "2, da D₃ = 3!·(1 − 1 + 1/2! − 1/3!)"),
        tr("6, which is 3!, every shuffle there is", "6, cioè 3!, tutti i mescolamenti che ci sono"),
        tr("3, one shuffle per item", "3, un mescolamento per oggetto"),
        tr("0, if nothing can avoid its own slot", "0, se niente può evitare il proprio posto"),
      ]}
      wrongNotes={[
        null,
        tr("3! counts every shuffle there is, and four of those six leave at least one item at home. Leaving everything exactly where it was is one of them.", "3! conta tutti i mescolamenti che ci sono, e quattro di quei sei lasciano almeno un oggetto a casa. Lasciare tutto esattamente dov'era è uno di loro."),
        tr("That counts one thing per item rather than one thing per arrangement. List the six shuffles and strike out every one with something still at home: two survive.", "Quello conta una cosa per oggetto invece di una cosa per disposizione. Elenca i sei mescolamenti e cancella ognuno che ha ancora qualcosa a casa: ne sopravvivono due."),
        tr("They can. Move each item one place along the cycle and nothing is where it started, and going round the other way works too. Those two are the answer.", "Possono. Sposta ogni oggetto di un posto lungo il ciclo e niente sta dove era partito, e funziona anche girando nell'altro verso. Quei due sono la risposta."),
      ]}
      correct={0}
      explanation={<>
        {/* At the body floor, inside the explanation. */}
        <div style={{fontSize:"1.3rem",color:pal.ink2,lineHeight:1.55,marginBottom:"0.5rem"}}>{tr(<>
          All <strong>3! = 6</strong> shuffles written out, sorted by what stays put:
        </>, <>Tutti i <strong>3! = 6</strong> mescolamenti scritti, ordinati per quello che resta fermo:</>)}</div>
        <ExFacts dark={dark} accent={pal.warm} items={[
          {term:"123", read:tr("leaves all three in place, nothing moved at all.", "lascia tutti e tre al loro posto, non si è mosso niente.")},
          {term:"132 · 213 · 321", read:tr("each leave one behind, keeping exactly one item in its own slot.", "ognuno ne lascia indietro uno, tenendo esattamente un oggetto nel proprio posto.")},
          {term:"231 · 312", read:<>{tr(<>move everything, the only two that qualify, so the answer is <strong>2</strong>.</>, <>spostano tutto, gli unici due che valgono, quindi la risposta è <strong>2</strong>.</>)}</>, color:pal.sageT},
        ]}/>
        <ExNote dark={dark} accent={pal.warm} label={tr("The formula agrees", "La formula è d'accordo")}>{tr(<>
          D₃ = 3!(1 − 1 + 1/2 − 1/6) = 6 × 1/3 = <strong>2</strong>. And <strong>2/6 = 33%</strong>, which
          is within four points of the 36.8% every larger n settles on. Three items. It has more or
          less finished converging before it has started.
        </>, <>D₃ = 3!(1 − 1 + 1/2 − 1/6) = 6 × 1/3 = <strong>2</strong>. E <strong>2/6 = 33%</strong>, che sta entro quattro punti dal 36,8% su cui si assesta ogni n più grande. Tre oggetti. Ha più o meno finito di convergere prima di cominciare.</>)}</ExNote>
      </>}
      takeaway={<>{tr(<>When n is small, listing beats any formula, and it is the only way to be sure the formula you half-remember is the right one. Formulas are for when listing stops being possible.</>, <>Quando n è piccolo, elencare batte qualunque formula, ed è l'unico modo per essere sicuri che la formula che ricordi a metà sia quella giusta. Le formule sono per quando elencare smette di essere possibile.</>)}</>}
      hint={tr("Six shuffles. Write them out. That is the hint. Cross out any that leaves even one item where it started, and count what is still standing.", "Sei mescolamenti. Scrivili. È questo il suggerimento. Cancella ognuno che lascia anche un solo oggetto dove era partito, e conta quello che resta in piedi.")}
      wrongNote={tr("Write out all 6 shuffles of three items if you have to. Most of them leave at least one thing where it started, and only the two full rotations do not.", "Scrivi tutti e 6 i mescolamenti di tre oggetti se serve. Quasi tutti lasciano almeno una cosa dove era partita, e solo le due rotazioni complete no.")}
      onAnswer={v=>{if(v)setAns(true)}}
    />
    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      {/* The closing line of the module names the toolkit the five topics
          share, which is the last thing a strong student should write
          down. */}
      <div className="kaus-cardx" style={{padding:"1rem 1.1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(96,48,192,0.1)":"rgba(96,48,192,0.11)",
        border:`1.5px solid ${pal.sage}`}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:800,
          color:pal.ink,lineHeight:1.4,marginBottom:"0.4rem"}}>{tr(<>
          Eleven slides, and still one idea.
        </>, <>Undici slide, e ancora un'idea sola.</>)}</div>
        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75,marginBottom:"0.6rem"}}>
          {tr(<><strong style={{color:pal.warmT}}>Multiply the stages, then correct for the distinctions you refused to
          make</strong>. Combinations divided by k!. Stars and bars divided out identical
          stars. Inclusion-exclusion subtracted the overlap. Derangements subtracted
          the shuffles that fixed something, then added back what got subtracted
          twice.
        </>, <><strong style={{color:pal.warmT}}>Moltiplica le fasi, poi correggi per le distinzioni che ti sei rifiutato di fare</strong>. Le combinazioni dividevano per k!. Stelle e barre dividevano via le stelle identiche. L'inclusione-esclusione sottraeva la sovrapposizione. Le dismutazioni sottraevano i mescolamenti che fissavano qualcosa, poi risommavano quello che era stato sottratto due volte.</>)}</div>
        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75}}>
          {/* It named three of the five cards and then called them
              five. Either all five or none of them, and naming them is
              worth more than the number. */}{tr(<>
          Tartaglia, Catalan, the birthday paradox, derangements and the three
          impossible numbers are not five more formulas to hold. They are what
          happens when you point that{" "}
          <b style={{color:pal.sageT,fontWeight:800}}>one discipline</b>, every object
          counted exactly once, at a harder question.
        </>, <>Tartaglia, Catalan, il paradosso del compleanno, le dismutazioni e i tre numeri impossibili non sono altre cinque formule da tenere. Sono quello che succede quando punti quell'<b style={{color:pal.sageT,fontWeight:800}}>unica disciplina</b>, ogni oggetto contato esattamente una volta, su una domanda più difficile.</>)}</div>
      </div>
      <LevelBadge dark={dark} label={tr("Tartaglia · Catalan numbers · birthday paradox · derangements → 1/e · count each object exactly once", "Tartaglia · numeri di Catalan · paradosso del compleanno · dismutazioni → 1/e · conta ogni oggetto esattamente una volta")}/>
      <Next dark={dark} onClick={next} label={tr("Finish the chapter →", "Finisci il capitolo →")}/>
    </motion.div>}
    </>}
  </>
}
// ── no practice mode in this file ────────────────────────────────────────────
// `view` is seeded from the `mode` prop, so it can hold "practice", but
// Module.jsx mounts every chapter as <ModuleComponent mode="learn"> and no
// branch here renders a practice view, so such a mount falls through to the
// learn render. The only practice that runs is PracticeSession; a second
// question bank, scoring and set of coach lines in this file would drift away
// from it with nobody able to see the drift.



// -- buildSlides
function buildSlides(){
    return[
    {accent:"#6030c0",content:(dark,next)=><COMB_S0 dark={dark} next={next}/>},
    {accent:"#6030c0",content:(dark,next)=><COMB_S1 dark={dark} next={next}/>},
    {accent:"#6030c0",content:(dark,next)=><COMB_S1B dark={dark} next={next}/>},
    {accent:"#6030c0",content:(dark,next)=><COMB_S2 dark={dark} next={next}/>},
    {accent:"#6030c0",content:(dark,next)=><COMB_S3 dark={dark} next={next}/>},
    {accent:"#6030c0",content:(dark,next)=><COMB_S4 dark={dark} next={next}/>},
    {accent:"#6030c0",content:(dark,next)=><COMB_S4B dark={dark} next={next}/>},
    {accent:"#6030c0",content:(dark,next)=><COMB_S5 dark={dark} next={next}/>},
    {accent:"#6030c0",content:(dark,next)=><COMB_S5B dark={dark} next={next}/>},
    {accent:"#6030c0",content:(dark,next)=><COMB_S6 dark={dark} next={next}/>},
    {accent:"#6030c0",content:(dark,next)=><COMB_S6C dark={dark} next={next}/>},
    {accent:"#6030c0",content:(dark,next)=><COMB_S6B dark={dark} next={next}/>},
    {accent:"#6030c0",content:(dark,next)=><COMB_S7 dark={dark} next={next}/>},
    {accent:"#6030c0",content:(dark,next)=><COMB_S_IE dark={dark} next={next}/>},
    {accent:"#6030c0",content:(dark,next)=><COMB_S8 dark={dark} next={next}/>},
    {accent:"#6030c0",content:(dark,next)=><COMB_S8B dark={dark} next={next}/>},
    {accent:"#6030c0",content:(dark,next)=><COMB_S9 dark={dark} next={next}/>},
  ]
}

// -- Export
export default function CombinatoricsModule({sent,mode,darkMode,onComplete,onGoToPractice,startSlide,onSlideChange}){
  // Re-entering the chapter starts the slide tallies from nothing.
  useEffect(()=>{ resetTally() },[])
  const pal=P(darkMode)
  // `sent` is set when the reader was aimed at a specific slide from outside
  // the chapter (the beliefs panel's "Take it apart", which knows which
  // slide dismantles the belief). Such a visit opens straight into Learn:
  // Module has already skipped its own Learn/Practice intro for it, and a
  // landing page here would offer the same two choices over again. Being
  // sent somewhere and then asked where to go is not a deep link.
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
  // `visited` tracks every slide index reached in this Learn session, and
  // the render below keeps each of those mounted for good, hidden with CSS
  // `display` when it is not the current one. A slide's internal state,
  // answered questions, revealed hints and drag positions, then sits
  // untouched until the reader scrolls back to it. Giving the visible
  // slide's subtree a `key={slide}` inside AnimatePresence instead unmounts
  // it on leaving and builds a brand new one, fresh useState everywhere, on
  // returning, so Previous brings a slide back as if it had never been seen.
  // A slide never reached is still not mounted at all, so nothing narrates
  // or plays a sound ahead of the reader.
  const[visited,setVisited]=useState(()=>new Set([startSlide||0]))
  // Tracking the current slide here covers every route into a slide at once,
  // including ones added later, instead of patching each navigation
  // callback. Extending `visited` only in goNext leaves Previous, and
  // resuming a saved session at an index nobody walked to in THIS session,
  // moving `slide` to an index the render guard below still counts as
  // unvisited, and the page comes back empty with only the header on it.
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
  // Three setTimeout calls in this component (the opening coach line, and
  // the scroll-plus-narrate after Next and after Previous) go through
  // `later`, so their handles are cleared on unmount. Without that,
  // navigating away inside the delay leaves them firing into a dead tree and
  // speaking over whatever screen the reader has moved to.
  const later=useTimers()
  useEffect(()=>{ if(view==="landing"||view==="practice")return; onSlideChange?.(slide, slides.length) }, [slide, view])
  const MSGS=[
    tr("Every number in this chapter answers one question: how many ways could this have gone?", "Ogni numero di questo capitolo risponde a una domanda: in quanti modi sarebbe potuta andare?"),
    tr("Independent choices multiply. They never, ever add.", "Le scelte indipendenti si moltiplicano. Mai, mai si sommano."),
    tr("Factorials grow so fast it is almost rude.", "I fattoriali crescono così in fretta che è quasi maleducato."),
    tr("Swap two people in line and you have genuinely made something different.", "Scambia due persone in fila e hai fatto davvero qualcosa di diverso."),
    tr("Combinations are permutations that stopped caring who is first.", "Le combinazioni sono disposizioni che hanno smesso di curarsi di chi è primo."),
    tr("One line in the rules decides whether the pool refills, and that line decides everything.", "Una riga nelle regole decide se il gruppo si riempie di nuovo, e quella riga decide tutto."),
    tr("Stars and bars is just handing out identical candy.", "Stelle e barre è solo distribuire caramelle identiche."),
    tr("Pick who is in, then decide their order. No new ideas here.", "Scegli chi c'è, poi decidi il loro ordine. Qui non ci sono idee nuove."),
    tr("Count the shared region twice and you have cheated yourself.", "Conta due volte la zona in comune e hai imbrogliato te stesso."),
    tr("Every binomial expansion is Tartaglia’s triangle in an algebra costume.", "Ogni sviluppo binomiale è il triangolo di Tartaglia vestito da algebra."),
    tr("A triangle full of secrets, a paradox that fools everyone, and letters in the wrong envelopes.", "Un triangolo pieno di segreti, un paradosso che inganna tutti, e lettere nelle buste sbagliate."),
  ]
  // THE ARRIVAL LINE IS FOR THE SLIDE YOU ARRIVED ON. This said MSGS[0]
  // whatever slide the chapter opened at, so a reader sent straight to
  // slide seven by the beliefs panel ("take it apart") was greeted with
  // the line that opens the chapter. The seven slides without a
  // SlideIntro of their own rely on this channel, so the line they get
  // has to be their own. Empty deps on purpose: this is the arrival, and
  // every later move goes through goNext.
  // AND IT IS FOR THE SLIDE, NOT FOR THE DOOR. A chapter's landing page is
  // deliberately coach-free in this app, which is what CoachOverlay's own
  // comment says, and twenty-one chapters have a silent one. This fired on
  // mount whatever was on screen, so this chapter alone met the reader with
  // Pi talking over the Learn card. It waits for Learn now.
  useEffect(()=>{
    if(view!=="learn")return
    piSilence();stopSpeaking()
    later(()=>{coachSay("exploring",MSGS[slide]||MSGS[0])},800)
  },[view])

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
    later(()=>{
      coachSay("exploring",MSGS[next])
    },80)
  }

  if(view==="landing")return(
    <motion.div initial={{opacity:0,y:16}} animate={{opacity:1,y:0}}
      style={{maxWidth:720,margin:"0 auto",padding:"1rem"}}>

      <div className="kaus-mast" style={{display:"flex",alignItems:"center",gap:"1rem",flexWrap:"wrap",marginBottom:"1.15rem",paddingTop:"0.3rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.9rem,8vw,2.6rem)",fontWeight:500}}>
          <span style={{color:pal.violT}}>n</span><span style={{color:pal.ink}}>C</span><span style={{color:pal.sageT}}>r</span>
        </div>
        {/* The chapter landing carries one flourish beside its own big symbol: a curve, an arc, a row of dots, drawn at 0.6 opacity next to a heading that already names the subject. It illustrates the title rather than adding to it, and every one of the twenty-one chapters has the same one, so none of them is announced. */}
        <svg aria-hidden="true" focusable="false" width="150" height="88" viewBox="0 0 150 88" style={{flexShrink:0,opacity:0.6}}>
          {[0,1,2,3,4,5].map(i=>{
            const cx=14+i*24, cy=44-Math.abs(i-2.5)*4
            return <motion.circle key={i} cx={cx} cy={cy} r={i%2===0?5.5:4}
              fill={i%2===0?pal.viol:pal.sage}
              initial={{opacity:0,scale:0}} animate={{opacity:1,scale:1}}
              transition={{duration:0.4,delay:0.3+i*0.09,type:"spring",stiffness:260}}/>
          })}
        </svg>
      </div>

      <ChapterTitle dark={darkMode} pal={pal}
        title={<>{tr(<>The mathematics of counting the uncountable.</>, <>La matematica del contare l'incontabile.</>)}</>}
        blurb={<>{tr(<>Ten books on a shelf. Ten. At one arrangement a second you would be there six
        weeks, and <strong style={{color:pal.warmT}}>nobody has to line them up to know that</strong>. That is the whole
        trade in here: counting what could never be written out, and being exactly right about it.</>, <>Dieci libri su uno scaffale. Dieci. A una disposizione al secondo ci staresti sei settimane, e <strong style={{color:pal.warmT}}>nessuno deve metterli in fila per saperlo</strong>. È tutto lo scambio che c'è qui dentro: contare quello che non si potrebbe mai scrivere, e avere esattamente ragione.</>)}</>}/>


<ChapterDoors n={11} dark={darkMode} pal={pal}
        /* Out of order: Tartaglia and the binomial come last in here, not
           before inclusion-exclusion, and stars and bars sits in the middle
           rather than at the end. */
        learnDesc={tr("The multiplication principle first, and then what is built on it: permutations, combinations, stars and bars, counting one pile twice, inclusion-exclusion and the binomial theorem.", "Prima il principio di moltiplicazione, e poi quello che ci si costruisce sopra: disposizioni, combinazioni, stelle e barre, contare un mucchio due volte, inclusione-esclusione e il teorema del binomio.")}
        practiceDesc={tr("Take as long as you want; nothing here is counting seconds.", "Prenditi tutto il tempo che vuoi; qui niente conta i secondi.")}
        onLearn={()=>setView("learn")} onPractice={()=>onGoToPractice?.()}/>

      
    </motion.div>
  )

  

  function goPrevOrExit(){
    stopSpeaking();piSilence()
    if(slide>0){
      setSlide(s=>Math.max(s-1,0))
      scrollPageToTop()
    }else{
      setView("landing")
    }
  }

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
          permanently, display:none when it is not the current one,
          instead of being swapped for a fresh instance on every
          navigation, so Previous returns a slide exactly as it was left.
          Framer Motion still plays each slide's own enter animation, but
          only the one time it first mounts: flipping `display` on an
          already-mounted node never re-triggers initial into animate, so
          revisiting a slide shows it instantly, mid-progress, with no
          replayed intro or coach narration. AnimatePresence is absent
          here because nothing unmounts. */}
      <div style={{position:"relative",maxWidth:720,margin:"0 auto",padding:"0 1rem"}}>
        {slides.map((s,i)=>{
          if(!visited.has(i) && i!==slide) return null
          return(
            <div key={i} style={{display:i===slide?"block":"none"}}>
              <motion.div
                initial={{opacity:0,x:24}} animate={{opacity:1,x:0}}
                transition={{duration:0.3}}>
                <SlideScope id={"m11s"+i}>{s.content(darkMode,goNext)}</SlideScope>
                <SlideAside n={11} i={i} dark={darkMode} />
              </motion.div>
            </div>
          )
        })}
        <div style={{height:"3rem"}}/>
      </div>
    </div>
  )
}
