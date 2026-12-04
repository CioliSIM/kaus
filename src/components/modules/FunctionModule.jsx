import {L as tr, markItalian } from "../lang"
import { useState, useEffect, useRef, createContext, useContext } from "react"
import { scrollPageToTop } from "../pageTop"
import { motion } from "framer-motion"
import { coachSay, piPresence, piSilence } from "../CoachOverlay"
import { useCoachCompanion, CoachTakeover } from "../CoachCompanion"
import Coach, { stopSpeaking, SpeakThis } from "../Coach"
import { CoachGuide } from "../CoachCompanion"
import { askText, splitAsk, Given } from "../AskBlock"
import { litText, figHalo, whiteOn } from "../textSafe"
import { noteRep } from "../trainingLog"
import { sliderKeys, sliderAria, say } from "../sliderA11y"
import { Seam, neg, useFigK, figPx } from "../slideKit"
import { ChapterTitle, ChapterDoors } from "../ChapterLanding"
import SlideAside from "../SlideAside"
import { sharedAudioCtx } from "../audio"

// ── Sound feedback ──────────────────────────────────────────────────────────
// One AudioContext is created on first use and reused. Browsers cap live
// contexts per document (WebKit at four to six) and this module fires a sound
// dozens of times in one Learn pass, so a context per call reaches the cap,
// the constructor throws, the bare catch swallows it, and every sound in the
// module stays silent for the rest of the session with nothing in the
// console. resume() covers the autoplay policy suspending the context.
// The context is shared with every other sound in the app. See audio.js:
// each file solving the cap on its own is what put the application past it.
function audioCtx() { return sharedAudioCtx() }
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
      ref.current?.scrollIntoView({behavior:"instant",block:"nearest"})
    }, 80)
    return () => clearTimeout(t)
  }, deps)
  return <div ref={ref}/>
}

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
// THE HEADLINE IN TWO VOICES.
// Most of these headlines are two sentences and the second one is the turn.
// Set in one ink at one weight the pair reads as a label and gets skimmed,
// which is how a slide loses its opening line. Splitting at the sentence
// boundary puts the break exactly where the sentence already changes
// direction, and the colour change is the beat that makes the second half
// get read. A headline of one sentence, or one built from elements rather
// than a string, is left alone: there is nothing to split.
function twoTone(children, col, dark) {
  if (typeof children !== "string") return children
  const m = children.match(/^(.+?[.?!])\s+(.+)$/)
  if (!m || m[1].length < 8 || m[2].length < 8) return children
  return <>{m[1]}<br/><span style={{ color: TXT(col, dark) }}>{m[2]}</span></>
}
const SectionTitle=({children,dark=false,eyebrow,accent,center})=>{const pal=P(dark);const ac=accent||pal.warm;return<div style={{marginBottom:"1.2rem"}}>{eyebrow&&<div className="kaus-eyebrow" style={{display:"flex",alignItems:"center",gap:"0.55rem",marginBottom:"1.3rem",justifyContent:center?"center":"flex-start"}}><div style={{width:20,height:3,borderRadius:2,background:ac,flexShrink:0}}/><div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,color:TXT(ac, dark),textTransform:"uppercase",letterSpacing:"0.15em"}}>{eyebrow}</div></div>}<h2 style={{fontFamily:"'Fraunces',serif",fontSize:"2rem",fontWeight:800,color:pal.ink,lineHeight:1.25,letterSpacing:"-0.015em",margin:0,textAlign:center?"center":"left"}}>{twoTone(children, ac, dark)}</h2></div>}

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

// Reads its own slide’s tally and says one true thing about it. Every
// branch is a fact about what just happened; none of them is praise for its
// own sake.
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

// ── Coach Pi reaction pools and anti-repeat picker, ported from
// QuadraticModule.jsx: every discrete question below computes one of these
// once per answer and shows it both as the visible feedback header AND as the
// embedded Coach’s spoken line, so the reaction is on screen even when speech
// does not fire. A coach line is one short sentence, and the reasoning panel
// underneath carries the explanation. ──────────
const FN_CORRECT_LINES = [
  "That is the machine doing exactly what it says it does.",
  "You are reading the rule now rather than guessing at it.",
  "In it goes, the rule runs, out it comes, and nothing else ever happens in between.",
  "Not luck. You read the function properly.",
  "That is the shape of it. The same rule as before, just dressed differently.",
  "And you memorised nothing to get there.",
  "You followed the rule where it leads, not where it looks like it leads.",
  "Got it. A function keeps its promise or it is not a function.",
  "Yes. One input, one output, no exceptions, and the definition stops there.",
  "Right. You asked what goes in and what is allowed to come out, which is most of this chapter.",
  "Correct, and the graph was a picture of that rule rather than a separate fact about it.",
  "Yes. A function is a promise about behaviour, and you held it to the promise.",
]
// The same, in Italian.
const FN_CORRECT_LINES_IT = [
  markItalian("È la macchina che fa esattamente quello che dice di fare."),
  markItalian("Adesso stai leggendo la regola invece di tirare a indovinare."),
  markItalian("Dentro va, la regola gira, fuori esce, e nel mezzo non succede mai nient'altro."),
  markItalian("Non è fortuna. Hai letto la funzione come si deve."),
  markItalian("È proprio questa la forma. La stessa regola di prima, solo vestita diversamente."),
  markItalian("E non hai dovuto memorizzare niente per arrivarci."),
  markItalian("Hai seguito la regola dove porta, non dove sembra portare."),
  markItalian("Esatto. Una funzione mantiene la sua promessa, altrimenti non è una funzione."),
  markItalian("Sì. Un ingresso, un'uscita, nessuna eccezione, e la definizione finisce lì."),
  markItalian("Giusto. Ti sei chiesto che cosa entra e che cosa può uscire, che è quasi tutto questo capitolo."),
  markItalian("Corretto, e il grafico era un ritratto di quella regola, non un fatto separato su di essa."),
  markItalian("Sì. Una funzione è una promessa sul comportamento, e tu l'hai tenuta a quella promessa."),
]
// Shared across every wrong pick in the module, so every line here has to
// be true of every question in it. Lines about a refused input, about the
// order two operations happen in, or about mixing up inputs and outputs are
// false of most of these questions and now live on the slides that are
// actually about those things.
// A SHARED LINE MAY ASK, NEVER DIAGNOSE. This pool is drawn from at random on
// every wrong pick in the module, so no line in it can know which question it
// landed on. Lines that asserted what the reader had just done were therefore
// bluffing on most of the questions they reached, and a line that asserted how
// many options the card held was false wherever a question has fewer. A line
// may ask, or name something worth checking; the sentence that says what
// actually went wrong is the per-question note, written for its own question,
// and it is the only thing allowed to diagnose.
const FN_WRONG_LINES = [
  "No. A function is a rule and not a shape, and the rule is written down in front of you. The graph is only its portrait.",
  "Not it. Take one number, put it in, and carry it all the way out. The machine never improvises.",
  "No. What a function looks like it does and what it says it does can differ, and the written rule always wins.",
  "No. Feed it the plainest number you can find and watch what comes out. Functions are honest, they are just not always obvious.",
  "Not that one. Go back to what is written and read it once more. Most misses in this chapter are a rule read too quickly.",
  "No. Ask yourself which of the two is the input and which is the output, because half the misses here are that pair read the wrong way round.",
  "Close. Work the brackets from the inside out, because the machine nearest the number runs first.",
  "Not it. Ask what inputs are allowed at all before you ask what comes out. A function is as much about what it refuses as about what it does.",
  "No. One input giving two outputs would not be a function at all. Check your answer against that one rule.",
  "Not that. Say the rule in words, then do the words. Half of this chapter is translation.",
]
// The same, in Italian.
const FN_WRONG_LINES_IT = [
  markItalian("No. Una funzione è una regola e non una forma, e la regola è scritta lì davanti a te. Il grafico è solo il suo ritratto."),
  markItalian("Non è questa. Prendi un numero, mettilo dentro e portalo fino all'uscita. La macchina non improvvisa mai."),
  markItalian("No. Quello che una funzione sembra fare e quello che dice di fare possono essere diversi, e vince sempre la regola scritta."),
  markItalian("No. Dalle il numero più semplice che trovi e guarda che cosa esce. Le funzioni non barano, solo che non sempre sono ovvie."),
  markItalian("Non quella. Torna a quello che c'è scritto e rileggilo. La maggior parte degli errori in questo capitolo è una regola letta troppo in fretta."),
  markItalian("No. Chiediti quale dei due è l'ingresso e quale l'uscita, perché metà degli errori qui sono quella coppia letta al contrario."),
  markItalian("Ci sei quasi. Lavora le parentesi dall'interno verso l'esterno, perché la macchina più vicina al numero gira per prima."),
  markItalian("Non è questa. Chiediti quali ingressi sono ammessi prima di chiederti che cosa esce. Una funzione riguarda quello che rifiuta tanto quanto quello che fa."),
  markItalian("No. Un ingresso che desse due uscite non sarebbe affatto una funzione. Controlla la tua risposta con quell'unica regola."),
  markItalian("Non quella. Di' la regola a parole, poi fai quello che dicono le parole. Metà di questo capitolo è traduzione."),
]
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

// ── Per-slide narration that never blocks: Pi has one short line about
// the slide’s topic but never speaks on mount. It waits silently for the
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
  // other’s line, and the box on screen appears, dies mid sentence, and comes
  // back.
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

// The staging band the other modules use. A slide that opens in parts needs
// a control the full width of the column that says what is coming and that
// puts the join at the top of the screen when pressed, so the part that
// opens is read from its first line.
function ContinueButton({ dark, onClick, label=tr("Keep going", "Continua"), color, done, step, of }) {
  const pal = P(dark)
  return <Seam dark={dark} accent={color || pal.warm} done={done} onClick={onClick}
    step={step} of={of} label={String(label).replace(/\s*→\s*$/, "")}/>
}

function Next({ dark, onClick, label }) {
  const pal = P(dark)
  return (
    <motion.button data-kaus-next="" data-hold="" onClick={() => { onClick && onClick(); scrollPageToTop() }}
      whileHover={{ y:-2, boxShadow:"0 6px 20px rgba(200,96,42,0.3)" }}
      whileTap={{ scale:0.96 }}
      style={{ display:"block", margin:"0.5rem auto 0", padding:"0.65rem 2rem",
               background:pal.warmF, border:"none", borderRadius:12,
               color:"#fff", fontSize:"1.03rem", fontWeight:600, cursor:"pointer" }}>
      {label || "Continue →"}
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

// A live quantity, big enough to watch, popping on every change, and
// colour-matched to the marker it names in the picture beside it.
function LiveStat({dark,col,label,value,sub}){
  const pal = P(dark)
  return <div style={{borderRadius:12,padding:"0.6rem 0.7rem",textAlign:"center",
    border:`2px solid ${col}`,background:dark?`${col}14`:`${col}0a`}}>
    <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",color:pal.ink2}}>{label}</div>
    <motion.div key={String(value)} initial={{scale:1.3}} animate={{scale:1}}
      transition={{type:"spring",stiffness:420,damping:17}}
      // The numeral is what decides how wide this card has to be, and these
      // readouts run to four decimals: "7.0010" at a fixed 1.85rem is 107px
      // of glyph in a card that also carries 26px of padding and border, so
      // three of them side by side need 415px and a phone has 390. Measured
      // driving both sliders to their ends, the row pushed the document 66px
      // wide and the third card, one of the two sides being compared, was
      // cut off the screen. The numeral now scales with the viewport between
      // a readable floor and the size it always had.
      style={{fontFamily:"'DM Mono',monospace",fontSize:"clamp(1.2rem, 5.4vw, 1.85rem)",fontWeight:800,
        color:TXT(col, dark),lineHeight:1.15}}>{neg(value)}</motion.div>
    {sub&&<div style={{fontSize:"1.03rem",color:pal.ink2,lineHeight:1.35}}>{sub}</div>}
  </div>
}

// Four hues that identify the four option slots in a challenge, so A, B, C
// and D are told apart by colour and not only by a letter. They are
// deliberately NOT the palette’s sage or the wrong-answer red: those two mean
// "correct" and "incorrect" everywhere in this app, and an option must not
// look like it is already giving the answer away before it is picked.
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
  // Numbered boxes make an argument look like an assembly manual, and a
  // number tells the reader nothing the order of the lines does not already
  // tell them. The steps hang off one accent rail, each arriving under the
  // one before it, and the final line, where the answer lands, carries the
  // weight.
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

// THE ⚠️ COLUMN WENT, the same one that was taking 37px off every line in
// Complex. These notes sit four boxes deep, inside the explanation panel
// inside the question card inside a slide panel, so the glyph and its gap
// left the words wrapping in a 197px column on a 430px screen, three or
// four words to a line. Combinatorics and Systems put the accent bar in
// absolute position, where it costs the text nothing. A warning triangle
// was never carrying meaning the label was not already carrying.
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

// ── THE CARTESIAN FRAME ───────────────────────────────
// A curve on two grey threads is a PICTURE of a curve; the same curve on a
// numbered frame is a curve that can be READ.
//
// Copied verbatim from QuadraticModule (this project’s convention: every
// module owns its own copy). Nothing here is adapted:
//   - the axis lines are recessive ink, never an accent colour
//   - the numbers wear a text token, not the curve’s colour, so the eye still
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
// `part`: an SVG has no z-index, so a figure that draws its axes first and
// its curves second ends with the curve painted across the numbers.
// Splitting the component lets a caller lay the rules and ticks down early,
// where they belong, and come back for the numbers once the drawing is
// finished. `bg` is the panel colour the numbers are outlined in, so a line
// that crosses one passes behind it instead of through it.
// `hideY` withholds individual y numbers while drawing all the others. One
// plot in this chapter has a y label sitting exactly on its own "limit = ?"
// line, so printing it would answer the question; the old fix was to draw no
// numbers at all until the reader had committed, which left the only
// unlabelled graph in the chapter and made the thing it is about unreadable.
// 12.2 rather than 11.5. The number is in VIEWBOX units and these plots are
// drawn in a box a little wider than the card they land in, so 11.5 arrived
// on the page at 11.2px, just under the floor this project holds figure type
// to. Measured across the chapters, the scale sits near 0.97, so 12.2 lands
// at about 11.8.
function Axes({ ox, oy, W, H, sx, sy, dark, xLabel = "x", yLabel = "y", minPx = 26, fontSize = 12.2, part = "all", bg, hideY }) {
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
  // its labels out of the viewBox. Rather than drop the numbers or fake the
  // origin, which would print lies, they move to the roomy side of the axis.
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
      {nums && showY && ys.filter(v => !(hideY && hideY.includes(v))).map(v => (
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

// ── THE CHALLENGE ARENA ───────────────────────────────
// This module hand-rolls its questions inside seven different slides rather
// than routing them all through MCQ, so the arena is factored into four small
// pieces every one of them can drop in: the panel itself, the question card,
// the status rail, and one option button that knows its own hue. See
// _EXPLANATION_STANDARD.md.
function Arena({dark, col, children, style}) {
  return (
    <div className="kaus-challenge" style={{position:"relative",overflow:"hidden",borderRadius:20,
      border:`2px solid ${col}4d`,padding:"1.25rem clamp(0.8rem, 3.6vw, 1.35rem) 1.35rem",marginTop:"1.2rem",
      background:dark?`linear-gradient(150deg, ${col}16, rgba(0,0,0,0.18) 62%)`
        :`linear-gradient(150deg, ${col}0f, rgba(255,255,255,0.7) 62%)`,
      boxShadow:dark?`0 10px 34px ${col}22`:`0 10px 30px ${col}1a`,...style}}>
      <div aria-hidden="true" style={{position:"absolute",top:-70,right:-60,width:200,height:200,
        borderRadius:"50%",background:col,opacity:dark?0.14:0.09,filter:"blur(60px)",pointerEvents:"none"}}/>
      <div style={{position:"relative"}}>{children}</div>
    </div>
  )
}

// A QUESTION IS A QUESTION AND A SET OF ANSWERS. EVERYTHING ELSE WENT.
//
// What used to stand between the figure above and the options: a coach
// bubble captioned "before you answer", a filled banner carrying an icon
// and a flavour headline, a pill repeating the topic, an eyebrow reading
// "The question", a SECOND coach reading the question underneath it, a hint
// button above the options, and a rule saying "Pick one of 4". Seven pieces
// of furniture, and by the time the reader had scrolled past them the
// figure the question is ABOUT was off the top of the screen.
//
// Combinatorics carries the ask and the answers and nothing else, and this
// is that card: Pi small on the left, and Pi READS the question, which
// costs no height at all because the line he says is the line already on
// the card. The hand-over becomes Pi’s bubble rather than a block of its
// own, and `coachTip` moved down to ride in with the hint, under the
// options, where a reader who is stuck goes looking for it.
function QCard({given, dark, col, children, bridge}) {
  const pal = P(dark)
  // SPLIT ONLY WHERE THERE IS SOMETHING TO SPLIT. The prompts in this
  // chapter were written as one block, so splitAsk finds its boundary at
  // the first colon and hands back a two-word fragment: "New machines:"
  // went into Pi’s bubble on its own and the hand-over written for that
  // question never reached the screen at all. A set-up has to be a
  // sentence to be worth a bubble; anything shorter and the whole prompt
  // stays as the ask and the hand-over takes the bubble, which is what it
  // was written for.
  const split = splitAsk(children, col)
  const setupIsReal = !!split.setup && askText(split.setup).trim().length >= 30
  const setup = setupIsReal ? split.setup : (bridge || null)
  const ask = setupIsReal ? split.ask : children
  const spoken = [typeof setup === "string" ? setup : "", askText(children)]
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

// `where it went`, the block Systems, Inequalities and Complex put under a
// wrong pick. This chapter had nothing of the kind: a wrong answer was
// handed the slide’s Takeaway and a one-line statement of the right answer,
// which is the lesson the question exists to earn, given away on the first
// wrong click. The takeaway and the working are gated on being right now,
// and a wrong pick gets the one sentence that says where ITS answer went.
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

// `PickRail` lived here. It drew the "Pick one of 4" rule above every question in this
// chapter. A question is the ask and the answers now, the way
// Combinatorics has it.

function OptGrid({children}) {
  return <div style={{display:"grid",gap:"0.65rem",
    gridTemplateColumns:"repeat(auto-fit,minmax(min(255px, 100%), 1fr))"}}>{children}</div>
}

// `mark` is null, "correct" or "wrong"; `dim` fades the options you did not
// pick once a pick has landed; `shake` is the wrong-answer wobble.
function OptBtn({dark, i, mark=null, dim=false, shake=false, disabled=false, onClick, children}) {
  const pal = P(dark)
  const hue = OPT_HUES(dark)[i%4]
          const hueT = OPT_HUES_T(dark)[i % 4]
  let bg=dark?"rgba(255,255,255,0.03)":"#fff", brd=`${hue}55`, txt=pal.ink, fw=600, sh="none"
  if (mark==="correct") { bg=dark?"rgba(45,90,78,0.24)":"rgba(45,90,78,0.1)"; brd="#2D5A4E"; txt=pal.sage; fw=800; sh="0 6px 20px rgba(45,90,78,0.28)" }
  if (mark==="wrong")   { bg=dark?"rgba(163,45,45,0.22)":"rgba(163,45,45,0.11)"; brd="#A32D2D"; txt="#A32D2D"; sh="0 6px 20px rgba(163,45,45,0.22)" }
  return (
    <motion.button
      initial={{opacity:0,y:14,scale:0.97}}
      animate={shake?{opacity:1,y:0,scale:1,x:[0,-7,7,-5,5,0]}:{opacity:dim?0.55:1,y:0,scale:1,x:0}}
      transition={shake?{x:{duration:0.42}}:{delay:0.06+i*0.07,type:"spring",stiffness:290,damping:22}}
      whileHover={disabled?{}:{y:-3,scale:1.02,boxShadow:`0 10px 24px ${hue}3d`}}
      whileTap={disabled?{}:{scale:0.975}}
      onClick={()=>{ if(!disabled) onClick?.() }}
      style={{padding:"0.95rem clamp(0.62rem, 2.9vw, 1.05rem)",borderRadius:16,border:`2px solid ${brd}`,
        textAlign:"left",fontSize:"1.3rem",lineHeight:1.4,fontFamily:"inherit",
        cursor:disabled?"default":"pointer",background:bg,color:TXT(txt, dark),fontWeight:fw,
        display:"flex",alignItems:"center",gap:"0.8rem",width:"100%",boxShadow:sh}}>
      <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",width:"clamp(30px, 8.4vw, 36px)",height:"clamp(30px, 8.4vw, 36px)",flexShrink:0,
        fontWeight:800,display:"flex",alignItems:"center",justifyContent:"center",borderRadius:12,
        background:mark==="correct"?"#2D5A4E":mark==="wrong"?"#A32D2D":`${hue}1f`,
        border:`1.5px solid ${mark==="correct"?"#2D5A4E":mark==="wrong"?"#A32D2D":`${hue}80`}`,
        color:TXT(mark?"#fff":hueT, dark)}}>
        {mark==="correct"?"✓":mark==="wrong"?"✗":String.fromCharCode(65+i)}
      </span>
      <span style={{minWidth:0}}>{children}</span>
    </motion.button>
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
// `CHALLENGE_FLAVOURS` lived here: the icon and headline each question
// wore above itself. The banner that read them is gone.

// `ChallengeHead` lived here. It drew the filled banner with its icon, flavour headline and topic pill above every question in this
// chapter. A question is the ask and the answers now, the way
// Combinatorics has it.

// `CoachBridge` lived here. It drew the "before you answer" bubble above every question in this
// chapter. A question is the ask and the answers now, the way
// Combinatorics has it.

// A labelled "why" header separates the explanation from the coach’s reaction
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
// Option order. Nineteen of the twenty-two chapters route their questions
// through a shared MCQ that deals the options in a random order and maps the
// answer through it. This module builds its question cards out of the kit by
// hand, one list per slide, so each list has to be dealt explicitly or the
// position of the answer is the same for every reader and every retry, which
// is a cue the author never intended to give.
//
// The deal moves the position on screen and nothing else: `o` is still the
// index in the source array, so `ans`, `ok` and `right` go on comparing source
// indices and no slide’s state logic changes, while `p` is where the option
// landed and is what drives the A/B/C/D letter and the hue.
function useDeal(n) {
  return useState(() => {
    const idx = Array.from({length:n}, (_,i)=>i)
    for (let i=n-1; i>0; i--) { const j=Math.floor(Math.random()*(i+1)); [idx[i],idx[j]]=[idx[j],idx[i]] }
    return idx
  })[0]
}

const MCQ_EXPLAIN_CSS = `.mcq-explain strong { font-family:'DM Mono',monospace; font-weight:800; color:color-mix(in srgb, currentColor 26%, var(--emph, #2d5a4e)); }`
function ReasoningHeader({ dark }) {
  const pal = P(dark)
  return (
    <div style={{display:"flex",alignItems:"center",gap:"0.4rem",marginBottom:"0.55rem"}}>
      {tr(<><span style={{fontSize:"1.12rem"}}>📐</span>
      <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
        letterSpacing:"0.12em",textTransform:"uppercase",color:pal.sageT}}>How it follows</span></>, <><span style={{fontSize:"1.12rem"}}>📐</span><span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
        letterSpacing:"0.12em",textTransform:"uppercase",color:pal.sageT}}>Come ne segue</span></>)}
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

// One component backs two shapes, because they are the same shape: a slide’s
// load-bearing idea gets a hero card plus a line on WHEN to reach for it, and
// a playground says what it lets the reader change, what to watch, and what
// it proves.
function KeyIdea({dark,col,kicker,children,reach,reachLabel=tr("When you reach for it", "Quando ti serve")}){
  const pal=P(dark)
  const c=col||pal.sand
  return <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}
    transition={{type:"spring",stiffness:230,damping:24}}
    className="kaus-cardx" style={{borderRadius:16,padding:"1.1rem 1.2rem",marginBottom:"1.2rem",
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
      <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
        lineHeight:1.65}}>{reach}</span>
    </div></>}
  </motion.div>
}

// Three chips under a playground saying what the reader changes, what to
// watch, and what it proves. The third is what stops a control being a toy,
// so it carries the accent colour and heavier weight.


function LevelBadge({ dark, label }) {
  const pal = P(dark)
  return (
    <motion.div initial={{opacity:0,scale:0.7,y:6}} animate={{opacity:1,scale:1,y:0}}
      transition={{type:"spring",stiffness:340,damping:18}}
      style={{display:"inline-flex",alignItems:"center",gap:"0.5rem",
        background:pal.sageF,color:"#fff",borderRadius:20,
        padding:"0.45rem 1.05rem",fontSize:"1.03rem",fontWeight:700,
        fontFamily:"'DM Mono',monospace",marginTop:"0.8rem",marginRight:"0.6rem",
        boxShadow:`0 3px 12px ${pal.sage}55`}}>
      {label}
    </motion.div>
  )
}

// Custom drag-based single-value control, in place of a native <input
// type="range">. Horizontal track, big draggable knob (13px radius),
// quantized to `step`.
function DragSlider({ dark, value, onChange, onCommit, min=0, max=10, step=1, color, disabled, ariaLabel, valueText }) {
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
    <div ref={trackRef}
      {...sliderKeys({value, min, max, step: step, onChange: onChange, disabled: disabled})}
      {...sliderAria({value, min, max, label: ariaLabel, valueText, disabled: disabled})}
      onKeyUp={e=>{ if(/^(Arrow|Page|Home|End)/.test(e.key)) onCommit?.() }} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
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

// THE SEVEN "NEXT UP" PARAGRAPHS ARE GONE. Every slide ended with one:
// two or three lines recapping what had just happened and then announcing
// what the following slide would do, printed directly above a button that
// already said where it went ("Now chain two of them", "Can a machine run
// backwards?"). Simone, on the same habit at the top of a slide: "non
// voglio che ci sia il riassunto nelle slide di cio che e successo prima,
// l'idea che avevo di connessione tra le slide non e questa, questa e
// inutile." The connection between two slides is that the second one needs
// what the first one built, which the reader feels by using it, not by
// being told it is about to happen.
function Fn_S1({next, dark}) {
  const pal = P(dark)
  const tally = useSlideTallies()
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
      setup: tr("You pick an x. The machine gives back exactly one number. Say which one before you look.", "Scegli una x. La macchina restituisce esattamente un numero. Di' quale prima di guardare."),
      xOptions: [-2, 0, 1, 3],
      col: pal.warm,
      pill: tr("Every input the machine accepts gives exactly one output", "Ogni ingresso che la macchina accetta dà esattamente un'uscita"),
      ledger: tr("Whatever x you chose, one number came back and only one. Hand it the same x tomorrow and the same number comes back, because the law inside it has not moved.", "Qualunque x tu abbia scelto, è tornato un numero e uno solo. Dalle la stessa x domani e torna lo stesso numero, perché la legge che ha dentro non si è mossa."),
    },
    {
      setup: tr("Same machine. Does x = −3 give the same as x = 3?", "Stessa macchina. x = −3 dà lo stesso risultato di x = 3?"),
      predictOptions: ["f(−3) = f(3), symmetric",tr("f(−3) ≠ f(3), different results", "f(−3) ≠ f(3), risultati diversi")],
      correctPred: 0, // f(-3)=8, f(3)=8, equal (even function)
      reveal: () => tr(`f(−3) = ${f(-3)} and f(3) = ${f(3)}, the same number both times. The squaring throws the sign away before anything else happens, so this machine cannot tell −3 from 3.`, `f(−3) = ${f(-3)} e f(3) = ${f(3)}, lo stesso numero tutte e due le volte. Il quadrato butta via il segno prima che succeda qualunque altra cosa, quindi questa macchina non sa distinguere −3 da 3.`),
      coachRight: tr("Flip the input across zero and the output does not even notice.", "Rifletti l'ingresso rispetto allo zero e l'uscita non se ne accorge nemmeno."), coachWrong: tr("Work f(−3) out yourself: the squaring comes first, so the minus sign is gone before the −1 arrives.", "Calcola tu f(−3): il quadrato viene prima, quindi il segno meno se n'è andato prima che arrivi il −1."),
      col: pal.sage,
      pill: tr("f(−3) = f(3), so this f is symmetric around zero", "f(−3) = f(3), quindi questa f è simmetrica rispetto allo zero"),
      ledger: tr("f(−3) = 8 and f(3) = 8, the same number both times. The squaring throws the sign away before anything else happens, so this machine cannot tell −3 from 3.", "f(−3) = 8 e f(3) = 8, lo stesso numero tutte e due le volte. Il quadrato butta via il segno prima che succeda qualunque altra cosa, quindi questa macchina non sa distinguere −3 da 3."),
    },
    // This one aims at an output where the symmetry the learner has just been
    // handed gives the WRONG prediction, so it has something of its own to
    // find. Asking which x values give 8 would be hollow: the card above has
    // already printed f(-3) = 8 and f(3) = 8, so the answer would be on
    // screen before the question is asked. The three-way answer ("two, one,
    // or none") that the closing card asserts is then something the learner
    // has watched happen.
    {
      setup: tr("Round 2 found a mirror pair for the output 8. How many inputs land on −1?", "Il secondo giro ha trovato una coppia speculare per l'uscita 8. Quanti ingressi cadono su −1?"),
      predictOptions: [tr("Two x values, ±1", "Due valori di x, ±1"),tr("Exactly one: x = 0", "Esattamente uno: x = 0"),tr("No x gives −1", "Nessuna x dà −1"),tr("Infinitely many", "Infiniti")],
      correctPred: 1, // x²−1 = −1 → x² = 0 → x = 0, the one input that is its own mirror
      reveal: () => tr(`Only x = 0 lands on −1. Every other input arrives with a partner on the far side of zero, and zero is its own mirror, so it turns up on its own. Nothing at all reaches −5: this machine never goes that low.`, `Solo x = 0 cade su −1. Ogni altro ingresso arriva con un compagno dall'altra parte dello zero, e lo zero è lo specchio di se stesso, quindi si presenta da solo. Niente arriva a −5: questa macchina non scende mai così in basso.`),
      coachRight: tr("Zero is the one input that mirrors onto itself, so it turns up alone.", "Lo zero è l'unico ingresso che si riflette su se stesso, quindi si presenta da solo."), coachWrong: tr("Solve x²−1 = −1, so x² = 0. How many numbers square to give you zero?", "Risolvi x²−1 = −1, quindi x² = 0. Quanti numeri hanno quadrato zero?"),
      col: pal.sand,
      pill: tr("0 is its own mirror, so −1 has exactly one input", "0 è lo specchio di se stesso, quindi −1 ha esattamente un ingresso"),
      ledger: tr("Only x = 0 lands on −1. Every other input arrives with a partner on the far side of zero, and zero is its own mirror, so it turns up alone. Nothing at all reaches −5.", "Solo x = 0 cade su −1. Ogni altro ingresso arriva con un compagno dall'altra parte dello zero, e lo zero è lo specchio di se stesso, quindi si presenta da solo. Niente arriva a −5."),
    },
  ]

  const [pickedXArr, setPickedXArr] = useState([null,null,null])
  const [xChosenArr, setXChosenArr] = useState([false,false,false])
  const [predictionArr, setPredictionArr] = useState([null,null,null])
  const [revealedArr, setRevealedArr] = useState([false,false,false])
  const [openFind, setOpenFind] = useState([false,false,false])
  const [reactionArr, setReactionArr] = useState(["","",""])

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
    coachSay("idle",tr("Square it first, then the minus one lands. In that order.", "Prima eleva al quadrato, poi arriva il meno uno. In quest'ordine."))
  }

  function predictValue(i, val) {
    if (predictionArr[i]!==null) return
    const xv = pickedXArr[i]
    const fxv = f(xv)
    const isRight = val === fxv
    setAt(setPredictionArr, i, val)
    setAt(setRevealedArr, i, true)
    setAt(setReactionArr, i, isRight
      ? tr(`f(${neg(xv)}) really is ${neg(fxv)}. Come back tomorrow, hand it ${neg(xv)} again, and it will still be ${neg(fxv)}: the law inside it has not moved.`, `f(${neg(xv)}) vale davvero ${neg(fxv)}. Torna domani, dalle di nuovo ${neg(xv)}, e sarà ancora ${neg(fxv)}: la legge che ha dentro non si è mossa.`)
      : tr(`Not ${val}. Walk it through once more in the right order: ${xv}² comes to ${xv*xv}, and only then does the 1 come off.`, `Non ${val}. Rifallo una volta nell'ordine giusto: ${xv}² fa ${xv*xv}, e solo dopo si toglie l'1.`))
    tally.mark("value"+i, isRight, true)
    playSound(isRight?"correct":"wrong")
  }

  function predictOption(i, idx) {
    if (predictionArr[i]!==null) return
    const r = rounds[i]
    const isRight = idx === r.correctPred
    setAt(setPredictionArr, i, idx)
    setAt(setRevealedArr, i, true)
    setAt(setReactionArr, i, isRight ? r.coachRight : r.coachWrong)
    tally.mark("pred"+i, isRight, true)
    playSound(isRight?"correct":"wrong")
  }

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
        text:tr("The machine squares first and subtracts second, and it never changes its mind about the order.", "La macchina prima eleva al quadrato e poi sottrae, e non cambia mai idea sull'ordine.") },
    ]}/>
    <motion.div initial={{opacity:0,y:-6}} animate={{opacity:1,y:0}} transition={{duration:0.4}}>
      {/* The title says what the three rounds actually ask of the reader. A
          stage direction such as "then dig deeper" names nothing. */}
      <SectionTitle dark={dark} eyebrow={tr("Functions · The Core Idea", "Funzioni · L'idea centrale")} accent={pal.warm}>{tr(<>Pick an x. Commit to f(x) before the machine answers.</>, <>Scegli una x. Impegnati su f(x) prima che la macchina risponda.</>)}</SectionTitle>
      {/* THE SLIDE USED TO OPEN ON A SUMMARY OF THE ONE BEFORE IT, in grey
          italic, as every slide in this chapter did. Simone: "non voglio che
          ci sia il riassunto nelle slide di cio che e successo prima."
          It opens on its own thing now, in the chapter's own voice rather
          than in an aside. */}
    </motion.div>

    <motion.div initial={{opacity:0,x:-16}} animate={{opacity:1,x:0}} transition={{delay:0.2,duration:0.5}}
      className="kaus-cardx" style={{borderLeft:`4px solid ${pal.warm}`,background:dark?"rgba(200,96,42,0.1)":"rgba(200,96,42,0.11)",
        borderRadius:"0 14px 14px 0",padding:"1rem 1.25rem",marginBottom:"1.1rem",
        boxShadow:dark?"0 2px 12px rgba(0,0,0,0.2)":"0 2px 12px rgba(0,0,0,0.045)"}}>
      {/* THIS BLOCK USED TO RESTATE THE DEFINITION the slide before has
          just had the reader discover with their own hands ("one accepted
          input → exactly one output, always"), and then list three
          industries that use functions. Simone: a page that says again what
          the last page proved, and then names things, is a textbook filling
          space. A tutor sitting with one student would not repeat the
          definition here; they would move to the next thing the student
          cannot yet do, which is <i>run</i> a rule confidently, and point
          at the exact place where almost everybody slips. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:700,
        color:pal.ink,lineHeight:1.4,letterSpacing:"-0.01em",marginBottom:"0.5rem"}}>{tr(<>
        The same thing, written in <span style={{color:pal.warmT}}>mathematics</span>.
      </>, <>La stessa cosa, scritta in <span style={{color:pal.warmT}}>matematica</span>.</>)}</div>
      <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75}}>{tr(<>
        It starts with a number that you choose. Nothing in the function decides it and nothing
        in the problem decides it, you do, and that is why it is called the{" "}
        <b style={{color:pal.warmT}}>independent variable</b>. Mathematics calls it{" "}
        <b style={{fontFamily:"'DM Mono',monospace",color:pal.warmT}}>x</b>.
      </>, <>Si comincia con un numero che scegli tu. Niente nella funzione lo decide e niente nel problema lo decide, lo decidi tu, ed è per questo che si chiama <b style={{color:pal.warmT}}>variabile indipendente</b>. La matematica la chiama <b style={{fontFamily:"'DM Mono',monospace",color:pal.warmT}}>x</b>.</>)}</div>
      <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.78,marginTop:"0.6rem"}}>{tr(<>
        The function then goes to work on it with its own operations, the same ones every time,
        and hands back a second number. That one is the{" "}
        <b style={{color:TXT(pal.sage, dark)}}>dependent variable</b>, written{" "}
        <b style={{fontFamily:"'DM Mono',monospace",color:TXT(pal.sage, dark)}}>y</b>, and the
        name says it: it depends on the x you chose. Move your x and y moves with it.
      </>, <>Poi la funzione ci applica le sue operazioni, le stesse ogni volta, e restituisce un secondo numero. Questo è la <b style={{color:TXT(pal.sage, dark)}}>variabile dipendente</b>, scritta <b style={{fontFamily:"'DM Mono',monospace",color:TXT(pal.sage, dark)}}>y</b>, e il nome lo dice: dipende dalla x che hai scelto. Muovi la tua x e la y si muove con lei.</>)}</div>
      {/* THE TWO NAMES, IN ONE PICTURE. Four paragraphs in a row would be a
          wall again, and the thing they describe is a left-to-right journey
          with a box in the middle, which is a drawing waiting to happen. */}
      {/* THE JOURNEY, DOWN THE PAGE RATHER THAN ACROSS IT. Side by side,
          three cells inside a card inside a slide leave about 85px each at
          320, which broke "the one you choose" into "cho / ose". Stacked,
          every line has the whole width and the arrows still read. */}
      <div style={{margin:"0.9rem 0 0.2rem"}}>
        {[
          {lab:"x", note:tr("the one you choose", "quella che scegli tu"), c:pal.warm},
          {lab:"x² − 1", note:tr("the rule, the same operations every time", "la regola, le stesse operazioni ogni volta"), mid:true},
          {lab:"y", note:tr("the one that comes back", "quella che torna indietro"), c:pal.sage},
        ].map((cell,ci)=>(
          <div key={cell.lab}>
            {ci>0 && (
              <div aria-hidden="true" style={{textAlign:"center",fontSize:"1.2rem",
                lineHeight:1,color:pal.ink2,opacity:0.6,margin:"0.18rem 0"}}>↓</div>
            )}
            <div style={{display:"flex",alignItems:"center",gap:"0.75rem",
              borderRadius:12,padding:"0.55rem 0.8rem",
              border:`2px solid ${cell.mid?pal.bdr:cell.c}`,
              background:cell.mid?(dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.028)")
                                 :(dark?`${cell.c}18`:`${cell.c}0c`)}}>
              <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:800,
                color:cell.mid?pal.ink:TXT(cell.c, dark),lineHeight:1.2,
                flexShrink:0,minWidth:"4.6rem"}}>{cell.lab}</span>
              <span style={{fontSize:"1.2rem",color:pal.ink2,lineHeight:1.5,minWidth:0}}>
                {cell.note}
              </span>
            </div>
          </div>
        ))}
      </div>

    </motion.div>

    {/* THE SECOND NAME GETS ITS OWN CARD. As the fourth paragraph of the
        card above it made that card 1795px of unbroken reading, which is the
        wall this chapter keeps growing back. It is also a separate thing to
        understand, so it reads better standing on its own. */}
    <div className="kaus-cardx" style={{borderRadius:16,padding:"0.95rem 1.1rem",
      marginBottom:"1.1rem",borderLeft:`5px solid ${pal.sage}`,
      background:dark?`${pal.sage}14`:`${pal.sage}0a`}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
        letterSpacing:"0.1em",textTransform:"uppercase",color:pal.ink2,
        marginBottom:"0.3rem"}}>{tr(<>Why y has a second name</>, <>Perché y ha un secondo nome</>)}</div>
      <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.78}}>{tr(<>
        Since y is whatever f makes out of your x, it is also written{" "}
        <b style={{fontFamily:"'DM Mono',monospace",color:pal.warmT}}>f(x)</b>, said out loud as{" "}
        <i>f of x</i>. The same number, named twice: once for what it is, once for where it came
        from. That is all{" "}
        <b style={{fontFamily:"'DM Mono',monospace"}}>y = f(x)</b> has ever meant.
      </>, <>Siccome y è qualunque cosa f costruisca con la tua x, si scrive anche <b style={{fontFamily:"'DM Mono',monospace",color:pal.warmT}}>f(x)</b>, che si legge <i>f di x</i>. Lo stesso numero, chiamato due volte: una per quello che è, una per da dove viene. È tutto quello che <b style={{fontFamily:"'DM Mono',monospace"}}>y = f(x)</b> ha mai voluto dire.</>)}</div>
    </div>

    {/* WHAT "EXACTLY ONE" RULES OUT, WHICH THIS CHAPTER PROMISED AND NEVER
        SHOWED. The chapter door says in its own words that a circle does not
        clear the bar, and that the failure is the first interesting thing
        about circles. Inside, the bar was stated three times and nothing was
        ever held against it: the only failure the reader meets is one y with
        two x, on the inverse slide, which is the other way round and does
        not break the definition at all. Two sentences, no figure, and the
        promise is kept. */}
    <div className="kaus-cardx" style={{borderRadius:16,padding:"0.95rem 1.1rem",
      marginBottom:"1.1rem",borderLeft:`5px solid ${pal.warm}`,
      background:dark?`${pal.warm}14`:`${pal.warm}0a`}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
        letterSpacing:"0.1em",textTransform:"uppercase",color:pal.ink2,
        marginBottom:"0.3rem"}}>{tr(<>What exactly one rules out</>, <>Che cosa esclude esattamente uno</>)}</div>
      <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.78}}>{tr(<>
        Hand a circle an x and it answers <b style={{color:pal.warmT}}>twice</b>, once with the
        top of the circle and once with the bottom. Nothing is wrong with a circle. It is simply
        not a function of x, and no machine of this kind can draw one, which is why a circle has
        to be written some other way. Parametric Equations is where that other way gets built.
      </>, <>Dai una x a una circonferenza e risponde <b style={{color:pal.warmT}}>due volte</b>, una con la parte alta della circonferenza e una con la parte bassa. Una circonferenza non ha niente di sbagliato. Semplicemente non è una funzione di x, e nessuna macchina di questo tipo può disegnarla, ed è per questo che una circonferenza va scritta in un altro modo. Le Equazioni parametriche sono il posto in cui si costruisce quell'altro modo.</>)}</div>
    </div>
    {/* THE READING OF x² − 1 IS GONE, and the sign trap under it with it.
        Simone, having already said that a block spent on how to read one
        formula was the wrong thing entirely: "questa parte la puoi
        eliminare totalmente." The explanation stops where it stops, on
        y = f(x), and the reader meets x² − 1 by working it three times in
        the questions directly below, which is where reading a rule is
        actually learned. */}

    {/* A progress strip stood here. Every round the reader answers stays
        mounted and visible below, so the page already says how far along
        they are, in the only way that carries any information: the rounds
        themselves. Simone, on the one in Inequalities: "non ha senso, lo
        si sa gia". */}

    {/* Every round answered stays mounted and visible below forever, and only
        the round the reader has not finished yet is interactive. A round can
        be manually tucked into a small pill once its own reveal has been read
        (never automatic, never on a timer) so three stacked full cards do not
        crowd the screen; the pill re-opens on click. */}
    {/* ── WHAT YOU HAVE SETTLED, AND THE ONE QUESTION THAT IS LIVE ──────────
        THREE FULL CARDS USED TO STACK HERE, each one keeping its question,
        its answer, its reveal and a button reading "Got it, tuck this away"
        that the reader had to press to shrink it. Simone: "devi organizzare
        meglio come lo mostri, perche e fastidioso anche il tuck this away,
        se vuoi mostrare come funzionano le varie funzioni ci sono modi
        molto piu chiari e carini."
        He is right twice over. The button was a cute instruction where no
        instruction was needed, and three stacked cards made this the
        tallest page in the chapter, most of it questions already answered.
        So: one card at a time, and what each question established drops into
        a short ledger above it. The ledger lines open again on a tap for
        anybody who wants the working back, and nothing has to be dismissed
        by hand. */}
    {[0,1,2].filter(i=>revealedArr[i] && (i<round || allDone)).length>0 && (
      <div style={{marginBottom:"1.1rem"}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
          letterSpacing:"0.1em",textTransform:"uppercase",color:pal.ink2,
          marginBottom:"0.45rem"}}>{tr(<>What you have settled</>, <>Che cosa hai stabilito</>)}</div>
        {[0,1,2].filter(i=>revealedArr[i] && (i<round || allDone)).map(i=>{
          const r=rounds[i], open=openFind[i]
          return (
            <motion.div key={i} initial={{opacity:0,y:-4}} animate={{opacity:1,y:0}}
              style={{marginBottom:"0.4rem"}}>
              <button onClick={()=>setOpenFind(a=>a.map((v,ix)=>ix===i?!v:v))}
                aria-expanded={open}
                style={{display:"flex",alignItems:"center",gap:"0.6rem",width:"100%",
                  textAlign:"left",cursor:"pointer",border:"none",minHeight:48,
                  padding:"0.6rem 0.85rem",borderRadius:12,
                  background:dark?`${r.col}18`:`${r.col}0e`,
                  borderLeft:`4px solid ${r.col}`}}>
                <span aria-hidden="true" style={{fontSize:"1.2rem",flexShrink:0,
                  color:TXT(r.col, dark)}}>✓</span>
                <span style={{flex:1,fontFamily:"'Fraunces',serif",fontSize:"1.22rem",
                  color:pal.ink,lineHeight:1.45}}>{r.pill}</span>
                <span aria-hidden="true" style={{flexShrink:0,fontSize:"1.03rem",
                  color:pal.ink2,opacity:0.75}}>{open?"▴":"▾"}</span>
              </button>
              {open && (
                <motion.div initial={{opacity:0,height:0}} animate={{opacity:1,height:"auto"}}
                  style={{overflow:"hidden",fontSize:"1.25rem",color:pal.ink,lineHeight:1.7,
                    padding:"0.6rem 0.9rem 0.2rem 1.5rem"}}>
                  {r.ledger}
                </motion.div>
              )}
            </motion.div>
          )
        })}
      </div>
    )}

    {!allDone && (() => {
      const i = round
      const r = rounds[i]
      const pickedXi = pickedXArr[i]
      const xChoseni = xChosenArr[i]
      const predictioni = predictionArr[i]
      const revealedi = revealedArr[i]
      const reactioni = reactionArr[i]
      const fxi = pickedXi !== null ? f(pickedXi) : null

      return (
        <motion.div key={i} initial={{opacity:0,x:20}} animate={{opacity:1,x:0}}
          transition={{duration:0.35,type:"spring",stiffness:280}}
          style={{background:dark?"#1a1510":"#faf7f2",border:`2px solid ${r.col}44`,
            borderRadius:16,padding:"1.1rem",marginBottom:"1rem",
            boxShadow:dark?"0 4px 18px rgba(0,0,0,0.28)":"0 4px 18px rgba(200,96,42,0.11)"}}>

          {/* The object the whole slide is about is the hero here, rather
              than a 1.3rem line above a taller label. */}
          <div style={{textAlign:"center",fontFamily:"'Fraunces',serif",fontSize:"clamp(1.75rem,7.2vw,2.3rem)",
            fontWeight:700,letterSpacing:"-0.02em",lineHeight:1.2,
            color:pal.ink,marginBottom:"0.55rem"}}>
            f(x) = x² <span style={{color:TXT(r.col, dark)}}>− 1</span>
          </div>

          <div style={{textAlign:"center",marginBottom:"0.9rem"}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",
              color:TXT(r.col, dark),fontWeight:800,letterSpacing:"0.12em",
              textTransform:"uppercase",marginBottom:"0.35rem"}}>{tr(<>
              question {i+1} of 3
            </>, <>domanda {i+1} di 3</>)}</div>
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
                  <ActionPill dark={dark} col={r.col} icon="▸" axis="x">{tr(<>Pick an x</>, <>Scegli una x</>)}</ActionPill>
                  <div style={{display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:"0.4rem"}}>
                    {r.xOptions.map(v=>(
                      <motion.button key={v} whileTap={{scale:0.9}} whileHover={{y:-2}}
                        onClick={()=>chooseX(i,v)}
                        style={{padding:"0.7rem 0.3rem",borderRadius:12,
                          border:`1.5px solid ${pal.bdr}`,
                          background:dark?"rgba(255,255,255,0.05)":"rgba(0,0,0,0.03)",
                          fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
                          cursor:"pointer",fontWeight:600}}>
                        {neg(v)}
                      </motion.button>
                    ))}
                  </div>
                </motion.div>
              )}

              {xChoseni && !revealedi && (
                <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}>
                  <div style={{textAlign:"center",marginBottom:"0.7rem"}}>
                    {tr(<><span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",color:pal.ink2}}>you picked </span>
                    <span style={{fontFamily:"'DM Mono',monospace",fontSize:"2rem",color:pal.warmT,fontWeight:800}}>x = {neg(pickedXi)}</span></>, <><span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",color:pal.ink2}}>hai scelto </span><span style={{fontFamily:"'DM Mono',monospace",fontSize:"2rem",color:pal.warmT,fontWeight:800}}>x = {neg(pickedXi)}</span></>)}
                  </div>
                  <div style={{textAlign:"center",marginBottom:"0.7rem"}}>
                    <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:600,color:pal.ink,marginBottom:"0.2rem"}}>{tr(<>
                      What does the machine output?
                    </>, <>Che cosa restituisce la macchina?</>)}</div>
                    <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.5rem",color:pal.warmT,fontWeight:800}}>
                      f({neg(pickedXi)}) = ?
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
                        {neg(val)}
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
                      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",color:pal.ink2,marginBottom:"0.15rem"}}>{tr(<>your guess</>, <>la tua ipotesi</>)}</div>
                      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"2rem",
                        color:TXT(predictioni===fxi?pal.sageT:"#A32D2D", dark),fontWeight:800}}>{neg(predictioni)}</div>
                    </div>
                    <div style={{fontSize:"1.5rem",textAlign:"center"}}>{predictioni===fxi?"✓":"✗"}</div>
                    <div style={{textAlign:"center",borderRadius:12,padding:"0.7rem",
                      background:dark?"rgba(45,90,78,0.18)":"rgba(45,90,78,0.1)",
                      border:`2px solid ${pal.sage}`}}>
                      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",color:pal.sageT,marginBottom:"0.15rem"}}>f({neg(pickedXi)})</div>
                      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"2rem",color:pal.sageT,fontWeight:800}}>{fxi}</div>
                    </div>
                  </div>
                  {predictioni!==fxi&&<div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",
                    color:pal.ink2,textAlign:"center",marginBottom:"0.5rem"}}>
                    {pickedXi<0?`(${pickedXi})`:pickedXi}² − 1 = {pickedXi*pickedXi} − 1 = {fxi}
                  </div>}
                  <div style={{marginBottom:"0.7rem"}}>
                    <div style={{marginBottom:"0.6rem"}}><Coach mood={predictioni===fxi?"correct":"wrong"} message={reactioni} size={36} showBubble={true} autoSpeak dark={dark}/></div>
                    <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.7}}>{tr(<>
                      One input, one output. Whatever x you chose, the machine gives exactly one answer.
                    </>, <>Un ingresso, un'uscita. Qualunque x tu abbia scelto, la macchina dà esattamente una risposta.</>)}</div>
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
                    <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",color:pal.ink2,marginBottom:"0.3rem"}}>
                      x = {neg(xv)}
                    </div>
                    <div style={{fontFamily:"'DM Mono',monospace",fontSize:"2rem",color:TXT(col, dark),fontWeight:800}}>
                      {revealedi ? neg(f(xv)) : "?"}
                    </div>
                  </div>
                ))}
              </div>

              {!revealedi && (
                <div style={{display:"flex",flexDirection:"column",gap:"0.4rem"}}>
                  {r.predictOptions.map((opt,oi)=>(
                    <motion.button key={oi} whileHover={{y:-2,borderColor:pal.warm}} whileTap={{scale:0.97}}
                      onClick={()=>predictOption(i,oi)}
                      style={{padding:"0.8rem 1.05rem",borderRadius:12,border:`1.5px solid ${pal.bdr}`,
                        textAlign:"left",fontSize:"1.3rem",cursor:"pointer",
                        background:dark?"rgba(255,255,255,0.05)":"rgba(0,0,0,0.03)",
                        color:pal.ink,transition:"border-color 0.15s"}}>{opt}</motion.button>
                  ))}
                </div>
              )}

              {revealedi && (
                <motion.div initial={{opacity:0,y:-4}} animate={{opacity:1,y:0}}
                  style={{padding:"0.8rem 1rem",borderRadius:12,marginTop:"0.3rem",
                    background:predictioni===r.correctPred?"rgba(45,90,78,0.12)":"rgba(163,45,45,0.1)",
                    border:`2px solid ${predictioni===r.correctPred?pal.sage:"#A32D2D"}`}}>
                  <div style={{marginBottom:"0.6rem"}}><Coach mood={predictioni===r.correctPred?"correct":"wrong"} message={reactioni} size={36} showBubble={true} autoSpeak dark={dark}/></div>
                  <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.7}}>{r.reveal()}</div>
                </motion.div>
              )}
            </>
          )}

          {/* ── i === 2: one output, two inputs, so a function need not be
              injective ── */}
          {i===2 && (
            <>
              <div style={{textAlign:"center",marginBottom:"0.8rem"}}>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",color:pal.ink2,marginBottom:"0.3rem"}}>{tr(<>
                  you know f(x) = −1. which x?
                </>, <>sai che f(x) = −1. quale x?</>)}</div>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.75rem,7.2vw,2.3rem)",fontWeight:700,
                  letterSpacing:"-0.02em",color:pal.warmT}}>
                  f(?) = −1
                </div>
              </div>

              {!revealedi && (
                <div style={{display:"flex",flexDirection:"column",gap:"0.4rem"}}>
                  {r.predictOptions.map((opt,oi)=>(
                    <motion.button key={oi} whileHover={{y:-2,borderColor:pal.warm}} whileTap={{scale:0.97}}
                      onClick={()=>predictOption(i,oi)}
                      style={{padding:"0.8rem 1.05rem",borderRadius:12,border:`1.5px solid ${pal.bdr}`,
                        textAlign:"left",fontSize:"1.3rem",cursor:"pointer",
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
                  <motion.div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(150px, 100%), 1fr))",
                    gap:"0.5rem",marginBottom:"0.8rem"}}>
                    {[
                      {c:pal.sage, xs:tr("x = 3 and x = −3", "x = 3 e x = −3"), out:"8", note:tr("two inputs", "due ingressi")},
                      {c:pal.warm, xs:"x = 0, alone",     out:"−1", note:tr("exactly one", "esattamente uno")},
                      {c:"#A32D2D", xs:tr("no x at all", "nessuna x"),     out:"−5", note:tr("none, the machine never goes that low", "nessuno, la macchina non scende mai così in basso")},
                    ].map(({c,xs,out,note},ci)=>(
                      <motion.div key={out} initial={{scale:0.8,opacity:0}} animate={{scale:1,opacity:1}}
                        transition={{type:"spring",stiffness:340,delay:0.1+ci*0.16}}
                        style={{textAlign:"center",padding:"0.6rem 0.7rem",borderRadius:12,
                          background:dark?`${c}1e`:`${c}0e`,border:`2px solid ${c}`}}>
                        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",color:pal.ink2,lineHeight:1.35}}>{xs}</div>
                        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.7rem",color:TXT(c, dark),fontWeight:800}}>→ {out}</div>
                        <div style={{fontSize:"1.12rem",color:pal.ink,fontWeight:700,lineHeight:1.4}}>{note}</div>
                      </motion.div>
                    ))}
                  </motion.div>
                  <div style={{padding:"0.8rem 1rem",borderRadius:12,
                    background:predictioni===r.correctPred?"rgba(45,90,78,0.12)":"rgba(163,45,45,0.1)",
                    border:`2px solid ${predictioni===r.correctPred?pal.sage:"#A32D2D"}`}}>
                    <div style={{marginBottom:"0.6rem"}}><Coach mood={predictioni===r.correctPred?"correct":"wrong"} message={reactioni} size={36} showBubble={true} autoSpeak dark={dark}/></div>
                    <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.7}}>{r.reveal()}</div>
                  </div>
                </motion.div>
              )}
            </>
          )}

          {revealedi && (
            <motion.button initial={{opacity:0,y:6}} animate={{opacity:1,y:0}} transition={{delay:0.3}}
              onClick={nextRound}
              whileHover={{y:-1}} whileTap={{scale:0.97}}
              style={{marginTop:"1rem",width:"100%",minHeight:48,padding:"0.7rem",
                border:`2px solid ${pal.warm}`,borderRadius:12,background:"transparent",
                color:pal.warmT,fontSize:"1.12rem",fontWeight:700,cursor:"pointer"}}>
              {i<2 ? tr("Next question →", "Domanda successiva →") : tr("That is the three of them →", "Ecco tutte e tre →")}
            </motion.button>
          )}
        </motion.div>
      )
    })()}

    {allDone && (
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.2}}>
        <ScrollTo deps={[allDone]}/>
        {/* The three rounds are a sequence of surprises, and the idea they
            collectively establish is the ASYMMETRY: the definition constrains
            inputs only, so forward is always single-valued and backward need
            not be. Naming it is what stops a reader finishing the slide with
            three observations and no idea, and it is the whole reason the
            inverse slide later has anything to be difficult about. */}
        <KeyIdea dark={dark} col={pal.warm} kicker={tr("What the three questions were building", "Che cosa stavano costruendo le tre domande")}
          reach={<>{tr(<>Any time you want to run a function backwards, or ask which input gave you this answer. Look for the case where two inputs share one output first, because that is the exact place where running backwards falls over.</>, <>Ogni volta che vuoi far girare una funzione al contrario, o chiederti quale ingresso ti ha dato questa risposta. Cerca prima il caso in cui due ingressi condividono un'uscita, perché è esattamente il punto in cui girare al contrario cade.</>)}</>}>{tr(<>
          Put the three answers next to each other and they are all saying one thing. A function
          only ever makes its promise about <span style={{color:pal.warmT}}>the way in</span>.
          Hand it an x and you get exactly one answer back, every time, no exceptions.
          </>, <>Metti le tre risposte una accanto all'altra e dicono tutte una cosa sola. Una funzione fa la sua promessa solo sulla <span style={{color:pal.warmT}}>strada d'ingresso</span>. Dalle una x e ottieni esattamente una risposta, ogni volta, senza eccezioni.</>)}{/* A FORWARD CARD AND A BACKWARD CARD STOOD HERE, restating the
              one-answer promise and then counting the inputs behind 8, −1
              and −5 all over again. Simone: "gonfia troppo la slide e con
              concetti non importanti per l'insegnamento." The reader has
              already answered those three questions; the line below says
              the one thing worth carrying out of them. */}
          <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.7,
            fontWeight:400,marginTop:"0.7rem"}}>{tr(<>
            Keep hold of that, because it is the thing that will matter most later: this
            machine sent <b>two different inputs to the same output</b>, and nothing about
            being a function stopped it.
          </>, <>Tienilo a mente, perché è la cosa che conterà di più più avanti: questa macchina ha mandato <b>due ingressi diversi nella stessa uscita</b>, e il fatto di essere una funzione non l'ha fermata.</>)}</div>
        </KeyIdea>
        <SlideVerdict dark={dark}/>
        <LevelBadge dark={dark} label={tr("f(x): one input → one output", "f(x): un ingresso → un'uscita")}/>
        <Next dark={dark} onClick={next} label={tr("Now chain two of them →", "Ora collegane due in catena →")}/>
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
  // The three parts after the prediction, each asked for: 1=why the order
  // reads backwards  2=the rule itself  3=a question on two new machines.
  const [stage, setStage] = useState(0)
  const [ans, setAns] = useState(null)
  const ok = ans === 2
  const deal = useDeal(4)
  const [orderReaction, setOrderReaction] = useState("")
  const [orderRight, setOrderRight] = useState(true)
  const [reaction, setReaction] = useState("")
  const correctMsgRef = useRef(-1)
  const wrongMsgRef = useRef(-1)
  // The hand-over from this slide’s playground to its question.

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
      ? tr(`At x=${x} they land on the same number, ${mine}. That won’t last as x moves.`, `In x=${x} cadono sullo stesso numero, ${mine}. Non durerà quando x si muove.`)
      : won
        ? tr(`${mineLbl} does come out bigger here: ${mine} beats ${other}. Move x and that can flip.`, `${mineLbl} qui viene davvero più grande: ${mine} batte ${other}. Muovi x e può ribaltarsi.`)
        : tr(`${otherLbl} is the bigger one at x=${x}: ${other} versus ${mine}. Order changes the outcome.`, `${otherLbl} è il più grande in x=${x}: ${other} contro ${mine}. L'ordine cambia il risultato.`))
  }


  // A wrong pick here used to draw a line from a generic pool ("Natural
  // place to guess from. Look again."), which says nothing about the
  // question that was just missed. Pi now arrives with the hint for
  // THIS one.
  const pi = useCoachCompanion({ dark, wrongThreshold: 1 })

  return <>
    <CoachTakeover {...pi.takeoverProps}/>
    <SlideIntro dark={dark} beats={[
      { mood:"exploring", eyebrow:"Coach Pi",
        text:tr("Two machines, two orders, eight inputs on the slider. On seven of them the order changes the answer.", "Due macchine, due ordini, otto ingressi sullo slider. Su sette di loro l'ordine cambia la risposta.") },
    ]}/>

    <motion.div initial={{opacity:0,y:-6}} animate={{opacity:1,y:0}} transition={{duration:0.4}}>
      <SectionTitle dark={dark} eyebrow={tr("Function Composition", "Composizione di funzioni")} accent={pal.sage}>{tr(<>f then g, or g then f? Predict which gives the bigger result.</>, <>Prima f e poi g, o prima g e poi f? Prevedi quale dà il risultato più grande.</>)}</SectionTitle>
      {/* THE THREAD. A chapter is one argument, not nine topics sharing a
          folder: every slide opens by picking up what the last one left in
          the reader's hands. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
        fontWeight:400,color:pal.ink,lineHeight:1.8,marginTop:"0.75rem",marginBottom:"0.95rem"}}>{tr(<>
        You chose an x, the machine worked on it, and a y came back. Nothing in that deal says
        the y is the end of the line: it is a number like any other, so it can be the x of a
        second machine. Nobody had to invent anything for that to work, and the two of them
        wired together behave like one bigger machine. There is one thing about doing it which
        catches everybody the first time, and you are better off catching it yourself, so go
        and move the x below.
      </>, <>Hai scelto una x, la macchina ci ha lavorato sopra ed è tornata una y. Niente in quel patto dice che la y sia il capolinea: è un numero come un altro, quindi può essere la x di una seconda macchina. Nessuno ha dovuto inventare niente perché funzioni, e le due collegate insieme si comportano come un'unica macchina più grande. C'è una cosa, nel farlo, che frega tutti la prima volta, ed è meglio che te ne accorga da solo, quindi vai a muovere la x qui sotto.</>)}</div>
    </motion.div>

    <motion.div initial={{opacity:0,x:-16}} animate={{opacity:1,x:0}} transition={{delay:0.2,duration:0.5}}
      className="kaus-cardx" style={{borderLeft:`4px solid ${pal.sage}`,background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.11)",
        borderRadius:"0 14px 14px 0",padding:"1rem 1.25rem",marginBottom:"1.1rem",
        boxShadow:dark?"0 2px 12px rgba(0,0,0,0.2)":"0 2px 12px rgba(0,0,0,0.045)"}}>
      {/* The two functions are the objects this slide is about, so they get
          hero size, and the instruction sits on a pill under the controls
          rather than closing the paragraph. */}
      <div style={{textAlign:"center",fontFamily:"'Fraunces',serif",
        fontSize:"clamp(1.4rem,5.9vw,2.15rem)",
        fontWeight:700,letterSpacing:"-0.02em",lineHeight:1.35,color:pal.ink,marginBottom:"0.5rem"}}>
        {/* NOT a middle dot between them. At this size, on a maths slide,
            "f(x) = x+3 · g(x) = x²" reads as a product of two things. */}
        {/* Each function holds one line. Without the nowrap the second one
            broke after its equals sign and "x²" sat alone underneath, which
            on a slide about two machines reads as a third machine. */}
        <span className="kaus-nowrap-wide" style={{color:pal.warmT}}>f(x) = x+3</span>
        <span style={{color:pal.ink2,fontSize:"1.12rem",padding:"0 0.55rem",opacity:0.5}}>│</span>
        <span className="kaus-nowrap-wide" style={{color:pal.sageT}}>g(x) = x²</span>
      </div>
      <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.8}}>{tr(<>
        Wired together like that, the pair has a name,{" "}
        <b style={{color:TXT(pal.sage, dark)}}>composition</b>, and a way of being written.
      </>, <>Collegata così, la coppia ha un nome, <b style={{color:TXT(pal.sage, dark)}}>composizione</b>, e un modo di essere scritta.</>)}</div>
      {/* THE ORDER, DRAWN. It used to be a paragraph arguing that f∘g reads
          backwards; the reader can simply be shown which of the two is
          holding the x. The argument for WHY still exists, and it now sits
          under the slider where it explains something that has happened. */}
      <div style={{display:"flex",flexDirection:"column",alignItems:"center",gap:"0.3rem",
        marginTop:"0.75rem"}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.75rem",fontWeight:800,
          color:pal.ink,letterSpacing:"-0.01em"}}>
          f<span style={{color:pal.ink2,opacity:0.55}}>(</span>
          <span style={{color:TXT(pal.sage, dark),
            borderBottom:`3px solid ${pal.sage}`,paddingBottom:2}}>g(x)</span>
          <span style={{color:pal.ink2,opacity:0.55}}>)</span>
        </div>
        {/* A sentence, so it is set as one. In uppercase mono it read as a
            label shouting at the formula above it. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.22rem",fontWeight:600,
          color:TXT(pal.sage, dark),lineHeight:1.5,textAlign:"center"}}>{tr(<>
          This one is holding the x, so this one runs first.
        </>, <>Questa tiene la x, quindi questa gira per prima.</>)}</div>
      </div>
    </motion.div>


    {/* What moving x is for here. "The two orders disagree" is not true of
        every x on this slider: at one of the eight they land on the same
        number, so the strip below has a branch for that case. Saying there is
        one such x turns the slider into a hunt without saying which. */}

    {/* x slider */}
    <div style={{background:dark?"#1a1510":"#faf7f2",borderRadius:16,
      padding:"0.9rem 1rem",marginBottom:"0.8rem",border:`1.5px solid ${pal.bdr}`,
      boxShadow:dark?"0 3px 14px rgba(0,0,0,0.22)":"0 3px 14px rgba(0,0,0,0.05)"}}>
      <div style={{display:"flex",alignItems:"center",gap:"0.8rem",marginBottom:"0.5rem"}}>
        <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,color:pal.ink}}>x =</span>
        <div style={{flex:1}}>
          <DragSlider dark={dark} value={x} min={-3} max={4} step={1} color={pal.sand}
            ariaLabel={tr("x, the input", "x, l'ingresso")} valueText={`x = ${x}`}
            onChange={v=>{setX(v);setPredicted(null);setRevealed(false);playSound("tick")}}/>
        </div>
        <motion.span key={x} initial={{scale:1.25}} animate={{scale:1}}
          transition={{type:"spring",stiffness:420,damping:17}}
          style={{display:"inline-block",fontFamily:"'DM Mono',monospace",fontSize:"2rem",
            fontWeight:800,color:pal.sandT,minWidth:34,textAlign:"right"}}>{neg(x)}</motion.span>
      </div>
      <div style={{display:"flex",gap:"1rem",justifyContent:"center"}}>
        {/* THE TWO NUMBERS USED TO BE LABELLED WITH THE RULE RATHER THAN THE
            CALL: "f(x)=x+3" over a 6, on a slide whose question is about
            what happens to a 3. Writing f(3) and g(3) makes each number say
            what it is, and it is the same width. */}
        {[{lbl:`f(${neg(x)})`,val:f(x),col:pal.warm},{lbl:`g(${neg(x)})`,val:g(x),col:pal.sage}].map(({lbl,val,col})=>(
          <div key={lbl} style={{textAlign:"center"}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",color:TXT(col, dark)}}>{lbl}</div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.5rem",color:TXT(col, dark),fontWeight:800}}>{neg(val)}</div>
          </div>
        ))}
      </div>
    </div>

    {/* Prediction step */}
    {!revealed && (
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}>
        <div style={{fontSize:"1.3rem",color:pal.ink,fontWeight:700,marginBottom:"0.4rem",
          textAlign:"center",lineHeight:1.5}}>{tr(<>
          With x={x}: which order gives the <em>larger</em> result?
        </>, <>Con x={x}: quale ordine dà il risultato <em>più grande</em>?</>)}</div>
        <ActionPill dark={dark} col={pal.sage} icon="▸" axis="x">{tr(<>Pick an order</>, <>Scegli un ordine</>)}</ActionPill>
        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"0.5rem"}}>
          {[{id:"fog",label:"f∘g",sub:tr("g first, then f", "prima g, poi f"),col:pal.sage},
            {id:"gof",label:"g∘f",sub:tr("f first, then g", "prima f, poi g"),col:pal.warm}].map(({id,label,sub,col})=>(
            <motion.button key={id} whileTap={{scale:0.96}} whileHover={{y:-2,boxShadow:`0 6px 16px ${col}33`}}
              onClick={() => predictOrder(id)}
              style={{padding:"0.9rem 0.6rem",borderRadius:12,border:`2px solid ${col}55`,
                background:dark?`${col}12`:`${col}08`,cursor:"pointer",textAlign:"center",transition:"box-shadow 0.15s"}}>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",color:TXT(col, dark),fontWeight:700}}>{label}</div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",color:pal.ink2,marginTop:"0.2rem"}}>{sub}</div>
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
              <div key={id} style={{borderRadius:12,padding:"0.8rem",
                border:`2px solid ${isPredicted?(isWinner||fog_val===gof_val?pal.sage:"#A32D2D"):pal.bdr}`,
                background:isPredicted?(isWinner||fog_val===gof_val?dark?"rgba(45,90,78,0.18)":"rgba(45,90,78,0.1)":dark?"rgba(163,45,45,0.12)":"rgba(163,45,45,0.11)"):pal.bg2}}>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:TXT(col, dark),
                  fontWeight:700,marginBottom:"0.5rem",display:"flex",justifyContent:"space-between"}}>
                  {label}
                  {isPredicted && <span style={{fontSize:"1.03rem"}}>{tr(<>← your pick</>, <>← la tua scelta</>)}</span>}
                </div>
                {steps.map((s,i)=>(
                  <div key={i} style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
                    color:TXT(i===1?col:pal.ink2, dark),fontWeight:i===1?700:400,marginBottom:"0.2rem"}}>
                    {s.l} = {s.v}
                  </div>
                ))}
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"2rem",
                  color:TXT(col, dark),fontWeight:800,lineHeight:1.05,marginTop:"0.3rem"}}>
                  {id==="fog"?fog_val:gof_val}
                  {isWinner && fog_val!==gof_val && <span style={{fontSize:"0.93rem",marginLeft:"0.4rem"}}>▲</span>}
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
              background:dark?"rgba(163,45,45,0.14)":"rgba(163,45,45,0.11)"}}>
            <span style={{color:pal.sageT}}>{fog_val}</span>
            <span style={{color:TXT("#A32D2D", dark)}}>{"  ≠  "}</span>
            <span style={{color:pal.warmT}}>{gof_val}</span>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,
              color:pal.ink2,marginTop:"0.2rem"}}>{tr(<>
              f∘g({x}) versus g∘f({x})
            </>, <>f∘g({x}) contro g∘f({x})</>)}</div>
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
              background:dark?"rgba(45,90,78,0.16)":"rgba(45,90,78,0.11)"}}>
            <span style={{color:pal.sageT}}>{fog_val}</span>
            <span style={{color:pal.ink2}}>{"  =  "}</span>
            <span style={{color:pal.sageT}}>{gof_val}</span>
            <div style={{fontSize:"1.3rem",fontWeight:400,fontFamily:"'Fraunces',serif",
              color:pal.ink,marginTop:"0.3rem",lineHeight:1.6}}>{tr(<>
              You found the one x where the order stops mattering. Solving x²+3 = (x+3)²
              collapses to 6x = −6, so <strong style={{color:pal.warmT}}>there is exactly one such x and never a second</strong>.
              Everywhere else on this slider the two disagree.
            </>, <>Hai trovato l'unica x in cui l'ordine smette di contare. Risolvere x²+3 = (x+3)² si riduce a 6x = −6, quindi <strong style={{color:pal.warmT}}>c'è esattamente una x così e mai una seconda</strong>. Ovunque altrove su questo slider le due non vanno d'accordo.</>)}</div>
          </motion.div>
        )}

        <div style={{marginBottom:"0.9rem",
          padding:"0.6rem 0.9rem",borderRadius:12,
          background:dark?"rgba(168,137,62,0.11)":"rgba(168,137,62,0.11)"}}>
          <Coach mood={orderRight?"correct":"wrong"} message={orderReaction} size={36} showBubble={true} autoSpeak dark={dark}/>
        </div>

        {/* ONE PRESS, ONE THING. Answering the prediction used to open the
            two columns, the derivation of the order, the rule and a fresh
            question together, which is four things nobody asked for under
            one slider move. Each now waits its turn. */}
        <ContinueButton dark={dark} done={stage>=1} step={1} of={3} onClick={()=>setStage(1)}
          color={pal.sage} label={tr("Why f∘g runs right to left", "Perché f∘g si legge da destra a sinistra")}/>

        {stage>=1&&(<>
        {/* The right-to-left reading of f∘g is the single most common slip in
            this whole topic, and it is not a convention to memorise: f∘g is
            shorthand for f(g(x)), and inside parentheses the inner thing has to
            be evaluated first, which is a rule the reader has used since
            arithmetic. Deriving the order instead of asserting it is what makes
            it stick, and the two facts about what composition does and does not
            obey are the substance beside it. */}
        <KeyIdea dark={dark} col={pal.sage} kicker={tr("Why the order reads backwards", "Perché l'ordine si legge al contrario")}
          reach={<>{tr(<>Every time you meet a ∘, or one set of brackets sitting inside another. Find the machine closest to the number and run that one first.</>, <>Ogni volta che incontri un ∘, o una coppia di parentesi dentro un'altra. Trova la macchina più vicina al numero e falla girare per prima.</>)}</>}>{tr(<>
          You have just run g first, twice, without anybody telling you to. So here is why the
          writing agrees with you.{" "}
          <span style={{fontFamily:"'DM Mono',monospace",color:pal.sageT}}>f∘g</span> is only a
          short way of writing{" "}
          <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",color:pal.sageT}}>f(g(x))</span>,
          and written out like that you already know what to do, because{" "}
          <span style={{color:pal.sageT}}>whatever sits inside the brackets gets worked out
          first</span>. Nothing to learn by heart: it is the rule you have been using since you
          first met 2·(3+4).
          </>, <>Hai appena fatto girare prima g, due volte, senza che nessuno te lo dicesse. Quindi ecco perché la scrittura ti dà ragione. <span style={{fontFamily:"'DM Mono',monospace",color:pal.sageT}}>f∘g</span> è solo un modo breve di scrivere <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",color:pal.sageT}}>f(g(x))</span>, e scritto così sai già che cosa fare, perché <span style={{color:pal.sageT}}>quello che sta dentro le parentesi si calcola per primo</span>. Niente da imparare a memoria: è la regola che usi da quando hai incontrato per la prima volta 2·(3+4).</>)}{/* TWO RULE CARDS USED TO SIT HERE, ABOVE THE SLIDER THAT PRODUCES
              THEM. One of them said so out loud: "on all but one setting of the
              slider BELOW the two cards disagree by a lot", a card pointing
              down at evidence the reader has not reached, which is the house
              rule about questions and teaching broken the other way round. The
              "order matters" card is now underneath the slider, where it is the
              name of what the reader has just watched. The associativity card
              went altogether: it was a third claim competing with the one this
              slide is about, argued by pushing symbols around. */}
        </KeyIdea>
        </>)}

        {stage>=1&&<ContinueButton dark={dark} done={stage>=2} step={2} of={3} onClick={()=>setStage(2)}
          color={pal.sage} label={tr("So, the rule", "Quindi, la regola")}/>}

        {stage>=2&&(<>
        {/* A NOTE ABOUT THE DOMAIN OF A COMPOSITION STOOD HERE: that g's
            output has to be something f will accept, with √x after a machine
            that can go negative. Simone: "che e inutile." It is a third
            claim competing with the one this slide exists for, and the
            reader has not met a machine that refuses anything since the
            first page. */}

        {/* THE RULE, WHERE IT IS EARNED. This card used to sit above the
            slider, asserting that the two orders disagree and then pointing
            downwards at the thing that would show it. Here it is the name of
            what the reader has already watched happen. */}
        <div style={{borderRadius:12,padding:"0.85rem 0.95rem",marginBottom:"1.1rem",
          borderLeft:"5px solid #A32D2D",
          border:"2px solid #A32D2D",borderLeftWidth:5,
          background:dark?"rgba(163,45,45,0.14)":"rgba(163,45,45,0.08)"}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
            letterSpacing:"0.1em",textTransform:"uppercase",color:TXT("#A32D2D", dark),
            marginBottom:"0.15rem"}}>{tr(<>So, the rule</>, <>Quindi, la regola</>)}</div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.4rem",fontWeight:800,
            color:TXT("#A32D2D", dark),marginBottom:"0.35rem"}}>f∘g ≠ g∘f</div>
          <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.6}}>
            {tr(<><b style={{fontWeight:800}}>Socks then shoes</b> is not{" "}
            <b style={{fontWeight:800}}>shoes then socks</b>, and squaring and then adding 3 is
            not adding 3 and then squaring. You have just pulled the two orders apart with your
            own hands, on machine after machine. The only thing missing was somebody giving it
            a name.
          </>, <><b style={{fontWeight:800}}>Prima i calzini e poi le scarpe</b> non è <b style={{fontWeight:800}}>prima le scarpe e poi i calzini</b>, ed elevare al quadrato e poi sommare 3 non è sommare 3 e poi elevare al quadrato. Hai appena separato i due ordini con le tue mani, una macchina dopo l'altra. Mancava solo qualcuno che desse loro un nome.</>)}</div>
        </div>
        </>)}

        {stage>=2&&<ContinueButton dark={dark} done={stage>=3} step={3} of={3} onClick={()=>setStage(3)}
          color={pal.sage} label={tr("Now one with two new machines", "Ora una con due macchine nuove")}/>}

        {stage>=3&&(<>
        {/* The prompt marks the two machines and the input in the colours
            they wear on this slide, rather than being a bare monospace line
            with nothing marked as given or asked. There is no "apply g first"
            note handing over half the work: the hint and the card above both
            cover it properly. */}
        <Arena dark={dark} col={pal.sage}>
        {/* `trap`: option B is g∘f(3) = 7, the answer that comes of reading the
            circle left to right. The coachTip names what the order does to the +1
            rather than announcing that both orders are on the list. */}
        {/* The tip names why the four options are hard to separate. Walking
            both orders in words would do the entire calculation the question
            asks for, out loud, before the options are read. */}
        <QCard dark={dark} col={pal.sage}>{tr(<>
          New machines:{" "}
          <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",color:pal.warmT,fontWeight:800}}>f(x) = 2x</span>{" "}and{" "}
          <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",color:pal.sageT,fontWeight:800}}>g(x) = x+1</span>.
          <br/>
          What is{" "}
          <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontSize:"1.7rem",fontWeight:800,color:pal.sandT}}>(f∘g)(3)</span>?
        </>, <>Macchine nuove: <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",color:pal.warmT,fontWeight:800}}>f(x) = 2x</span> e <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",color:pal.sageT,fontWeight:800}}>g(x) = x+1</span>.<br/>Quanto fa <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontSize:"1.7rem",fontWeight:800,color:pal.sandT}}>(f∘g)(3)</span>?</>)}</QCard>
        <OptGrid>{deal.map((o,p)=>{
          const opt=["5","7","8","6"][o]; const sel=ans===o; const right=o===2
          return <OptBtn key={o} dark={dark} i={p}
            mark={sel?(right?"correct":"wrong"):null}
            dim={ok&&!sel}
            shake={sel&&!right}
            disabled={ok}
            onClick={()=>{if(ok)return
              tally.mark("mcq", right)
              if(right){pi.clearWrong();setAns(o);playSound("correct");setReaction(randomVariant(tr(FN_CORRECT_LINES, FN_CORRECT_LINES_IT),correctMsgRef))}
              else {playSound("wrong");setAns(o);setReaction(randomVariant(tr(FN_WRONG_LINES, FN_WRONG_LINES_IT),wrongMsgRef));pi.bumpWrong(tr("Rewrite the circle as nested brackets first: f∘g means f(g(3)), so the machine next to the 3 runs first.", "Riscrivi prima il pallino come parentesi annidate: f∘g vuol dire f(g(3)), quindi gira per prima la macchina vicina al 3."))}}}>
            {opt}
          </OptBtn>
        })}</OptGrid>
        <HintButton dark={dark} accent={pal.sage} onOpen={()=>tally.hint("mcq")} hint={[
          <>{tr(<>Same two machines, same 3, opposite orders. Which one touches the 3 first decides everything.</>, <>Stesse due macchine, stesso 3, ordini opposti. Quale tocca per prima il 3 decide tutto.</>)}</>,
          <>{tr(<>The small circle is not a multiplication sign. Work out which of the two machines sits closest to the <strong>3</strong>, because that is the one that runs first.</>, <>Il pallino non è un segno di moltiplicazione. Trova quale delle due macchine sta più vicina al <strong>3</strong>, perché è quella che gira per prima.</>)}</>,
          <>{tr(<>Then evaluate that inner machine on its own, and feed whatever comes out of it into the outer one.</>, <>Poi calcola da sola quella macchina interna, e dai quello che ne esce in pasto a quella esterna.</>)}</>,
        ]}/>
        {ans!==null&&<motion.div initial={{opacity:0,y:ok?-4:4}} animate={{opacity:1,y:0}}
          className="kaus-ansx kaus-cardx" style={{marginTop:"1rem",padding:"1.05rem 1.2rem",borderRadius:12,
            background:ok?"rgba(45,90,78,0.12)":"rgba(163,45,45,0.1)",
            border:`2px solid ${ok?pal.sage:"#A32D2D"}`,
            display:"flex",flexDirection:"column",gap:"0.7rem",
            boxShadow:ok?"0 6px 22px rgba(45,90,78,0.18)":"0 6px 22px rgba(163,45,45,0.15)"}}>
          <Coach mood={ok?"correct":"wrong"} message={reaction||(ok?tr("Correct", "Corretto"):tr("Not quite", "Non proprio"))} size={36} showBubble={true} autoSpeak dark={dark}/>
          {ok ? <>
          <Takeaway dark={dark}>{tr(<>
            Rewrite every ∘ as nested brackets before you compute. The notation is the only
            hard part; the arithmetic never is.
          </>, <>Riscrivi ogni ∘ come parentesi annidate prima di calcolare. La notazione è l'unica parte difficile; l'aritmetica non lo è mai.</>)}</Takeaway>
          {/* The explanation is built from the kit: two ordered moves, then
              the aside that names what the other order would have given. See
              _EXPLANATION_STANDARD.md. */}
          <Reasoning dark={dark}>
            <ExSteps dark={dark} accent={pal.sage} steps={[
              <>{tr(<>Inner bracket first: <strong style={{color:pal.sageT}}>g(3) = 4</strong>.</>, <>Prima la parentesi interna: <strong style={{color:pal.sageT}}>g(3) = 4</strong>.</>)}</>,
              <>{tr(<>Feed that into the outer machine: <strong style={{color:pal.warmT}}>f(4) = 8</strong>.</>, <>Dai quello alla macchina esterna: <strong style={{color:pal.warmT}}>f(4) = 8</strong>.</>)}</>,
            ]}/>
            <ExNote dark={dark} accent={pal.sand} label={tr("Run it the other way and it is not the same", "Fallo girare nell'altro verso e non è lo stesso")}>{tr(<>
              g∘f does f first, so f(3) = 6 and then g(6) = <strong style={{color:TXT("#A32D2D", dark)}}>7</strong>. Same two machines, same input, different answer.
            </>, <>g∘f fa prima f, quindi f(3) = 6 e poi g(6) = <strong style={{color:TXT("#A32D2D", dark)}}>7</strong>. Stesse due macchine, stesso ingresso, risposta diversa.</>)}</ExNote>
          </Reasoning>
          </> : <>
          <WrongNote dark={dark}>
            {ans===0
              ? <>{tr(<>5 is 3 + 2, which is neither machine run on the other. f doubles and g adds one: no route through the pair adds 2 to the 3.</>, <>5 è 3 + 2, che non è nessuna delle due macchine fatta girare sull'altra. f raddoppia e g aggiunge uno: nessun percorso attraverso la coppia aggiunge 2 al 3.</>)}</>
              : ans===1
              ? <>{tr(<>7 is the other order. That is g∘f: f first gives 6, then g adds one. The machine written closest to the 3 is the one that runs first, and here that is g.</>, <>7 è l'altro ordine. Questo è g∘f: prima f dà 6, poi g aggiunge uno. La macchina scritta più vicina al 3 è quella che gira per prima, e qui è g.</>)}</>
              : <>{tr(<>6 is f(3) on its own, with g never run. f∘g has two machines in it, so the 3 has to pass through both.</>, <>6 è f(3) da sola, senza mai far girare g. f∘g ha dentro due macchine, quindi il 3 deve passare per entrambe.</>)}</>}
          </WrongNote>
          <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75}}>{tr(<>
            Card is still open. Go again.
          </>, <>La scheda è ancora aperta. Riprova.</>)}</div>
          </>}
        </motion.div>}
        </Arena>
        </>)}
        {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
          <SlideVerdict dark={dark}/>
          <LevelBadge dark={dark} label="f∘g ≠ g∘f"/>
          <Next dark={dark} onClick={next} label={tr("Four shapes you will meet everywhere →", "Quattro forme che incontrerai dappertutto →")}/>
        </motion.div>}
      </motion.div>
    )}
  </>
}

const FN_S3_WRONG_HINTS = {
  linear:      [opt=>tr(`${opt} would have to turn somewhere. This graph holds one direction the whole way.`, `${opt} dovrebbe girare da qualche parte. Questo grafico tiene una sola direzione per tutto il tragitto.`),
                opt=>tr(`The slope is constant the whole way, which rules out ${opt.toLowerCase()}.`, `La pendenza è costante per tutto il tragitto, il che esclude ${opt.toLowerCase()}.`),
                opt=>tr(`No curve, no fold, just a straight climb.`, `Niente curva, niente piega, solo una salita dritta.`)],
  quadratic:   [opt=>tr(`${opt} doesn’t have that symmetric U-shape.`, `${opt} non ha quella forma a U simmetrica.`),
                opt=>tr(`Both sides curve the same way, and ${opt.toLowerCase()} doesn’t.`, `Entrambi i lati si curvano nello stesso verso, e ${opt.toLowerCase()} no.`),
                opt=>tr(`This one bends smoothly into a bowl.`, `Questa si piega dolcemente a forma di ciotola.`)],
  exponential: [opt=>tr(`Each step here multiplies the last one. ${opt} adds a bigger and bigger amount instead, which is a different machine.`, `Qui ogni passo moltiplica il precedente. ${opt} invece aggiunge una quantità sempre più grande, che è un'altra macchina.`),
                opt=>tr(`It barely moves, then rockets up. Not how ${opt.toLowerCase()} behaves.`, `Si muove appena, poi schizza in alto. Non è così che si comporta ${opt.toLowerCase()}.`),
                opt=>tr(`It multiplies every step instead of adding.`, `Moltiplica a ogni passo invece di sommare.`)],
  absolute:    [opt=>tr(`See that sharp corner at the bottom? ${opt} has no fold.`, `Vedi quell'angolo appuntito in basso? ${opt} non ha pieghe.`),
                opt=>tr(`Two straight lines meeting in a V. ${opt} won’t make a point.`, `Due rette che si incontrano a V. ${opt} non fa una punta.`),
                opt=>tr(`No smooth curve, just a hard crease in the middle.`, `Nessuna curva liscia, solo una piega netta nel mezzo.`)],
}

// ── The scanning dot ────────────────────────────────────────────────────────
// THE ANIMATION USED TO LIVE ON THE SLIDE. `scanX` was a state on Fn_S3 and
// an interval pushed it 33 times a second, so every tick re-rendered the
// whole slide: the board, the four option buttons, the arena, the question,
// Pi and the feedback panel, all of it, for as long as the reader had not
// finished naming the four graphs. Measured on this slide: frames of 100 to
// 300ms and long tasks up to 771ms on a button press, against zero janky
// presses in Combinatorics on the same machine with the same probe. The
// reader feels that as a button that does not answer.
//
// The dot depends on `scanX` and nothing else depends on it, so the state
// belongs here. The interval now re-renders one <g> of six SVG nodes, and
// the slide around it is untouched between presses.
function ScanMarker({ fn, col, OX, OY, SX, SY, W, H, dark, running, fs = 13 }) {
  const [scanX, setScanX] = useState(-4)
  useEffect(() => {
    if (!running) return
    const interval = setInterval(() => {
      setScanX(x => { const next = x + 0.08; return next > 4 ? -4 : next })
    }, 30)
    return () => clearInterval(interval)
  }, [running])
  const dotY = fn(scanX)
  const dotSx = OX + scanX*SX
  const dotSy = OY - dotY*SY
  if (dotSx<5||dotSx>W-5||dotSy<5||dotSy>H-5) return null
  // Which side of the dot the curve is NOT on. A rising curve leaves the
  // space above-left free and fills above-right; a falling one does the
  // opposite. An outline cannot settle this on its own: it pads each glyph
  // by a few pixels and a 3px line crossing between two digits goes through
  // the gap in the middle.
  const rise = fn(scanX+0.25) - fn(scanX-0.25)
  // Which side of the x axis the dot is on. Below it, the only room ABOVE
  // the dot is the row the axis numbers live in.
  const below = dotSy > OY
  // THE TWO READINGS SAY WHICH IS WHICH, AND SIGN THEMSELVES LIKE THE AXES.
  // Two bare numbers on one frame are two numbers: nothing on the figure
  // said one was the x being scanned and the other the height above it. And
  // a toFixed minus is an ASCII hyphen, while every tick label on these same
  // axes prints a true minus, so the readings and the numbers they are meant
  // to be checked against were punctuated differently.
  const fmt = v => v.toFixed(1).replace("-", "−")
  // Both labels are about 8 monospace characters, so each one is held far
  // enough from its edge to stay inside the viewBox: a centred or
  // right-anchored reading that used to fit as "−1.7" would otherwise run
  // off the frame at the ends of the sweep. The width is read off the size
  // the label is actually drawn at, because on a narrow phone that size
  // grows to clear the readability floor and a fixed 62 would then be a
  // guard against a label narrower than the one on the screen.
  const LBL_W = fs * 4.8
  const yAnchor = below ? (rise>=0?"start":"end") : (rise>=0?"end":"start")
  const yRawX = dotSx + (below ? (rise>=0?11:-11) : (rise>=0?-10:10))
  return <>
    {/* Vertical drop line */}
    <line x1={dotSx} y1={OY} x2={dotSx} y2={dotSy}
      stroke={col} strokeWidth={1} opacity={0.35} strokeDasharray="3,3"/>
    <circle cx={dotSx} cy={dotSy} r={5} fill={col} stroke="#fff" strokeWidth={1.5}/>
    {/* The x reading goes to the floor of the box, which the dot cannot
        reach, because on the axis row it spent most of the scan hidden
        under whichever axis number it was passing. The dashed drop line is
        what ties it back to the dot. */}
    <text x={Math.max(LBL_W/2+2,Math.min(W-LBL_W/2-2,dotSx))} y={H-7} fontSize={fs} fontFamily="DM Mono"
      fill={col} textAnchor="middle" fontWeight="bold">
      {`x = ${fmt(scanX)}`}
    </text>
    {/* The height reading sits beside the dot, on the curve the dot is
        riding, so it takes the panel as an outline and the curve passes
        behind it. */}
    {/* Under the axis, a reading parked above the dot lands on an x tick
        label and reads as a second x value next to the real one on the
        floor. It flips to the other free quadrant there: below the dot, and
        across to whichever side the curve has left empty on that side of
        it. */}
    <text {...figHalo(dark?"#0e0c09":"#faf7f2")}
      x={yAnchor==="start"
        ? Math.max(4,Math.min(W-LBL_W-4,yRawX))
        : Math.max(LBL_W+4,Math.min(W-4,yRawX))}
      y={Math.max(13,Math.min(H-26,below?dotSy+17:dotSy-13))}
      textAnchor={yAnchor}
      fontSize={fs} fontFamily="DM Mono" fill={col} fontWeight="bold">
      {`y = ${fmt(dotY)}`}
    </text>
  </>
}

function Fn_S3({next, dark}) {
  const tally = useSlideTallies()
  const pal = P(dark)
  const [active, setActive] = useState(0)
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
  // The hand-over from this slide’s classifier to its question.

  useEffect(()=>{ return piPresence("reading", 5000) },[])

  const ok = ans === 2
  const deal = useDeal(4)

  // `shape` is what the curve LOOKS like, and deliberately not what it is
  // called: the task on this slide is to name the family from the shape, so
  // a label saying "a parabola" would hand over the answer that the four
  // option buttons are there to take. A reader working without the picture
  // gets the same evidence a reader looking at it gets, and makes the same
  // call.
  const graphs = [
    {name:"linear",      fn:x=>0.8*x+0.5,         col:pal.warm,
     shape:tr("a perfectly straight line, climbing steadily from bottom left to top right, never bending anywhere", "una retta perfettamente dritta, che sale regolare dal basso a sinistra all'alto a destra, senza mai piegarsi")},
    {name:"quadratic",   fn:x=>x*x*0.35-0.8,      col:pal.sage,
     shape:tr("a smooth curve that comes down from the upper left, flattens into a rounded lowest point below the origin, and rises again to the upper right, the two sides mirroring each other", "una curva liscia che scende dall'alto a sinistra, si appiattisce in un punto più basso arrotondato sotto l'origine e risale verso l'alto a destra, con i due lati uno lo specchio dell'altro")},
    {name:"exponential", fn:x=>Math.pow(1.7,x)*0.4, col:pal.sand,
     shape:tr("a curve that runs almost flat and low across the left of the frame, barely lifting, then turns upward and climbs more and more steeply towards the right", "una curva che corre quasi piatta e bassa sulla parte sinistra della griglia, alzandosi appena, poi gira verso l'alto e sale sempre più ripida verso destra")},
    {name:"absolute",    fn:x=>Math.abs(x)*0.7-0.5, col:"#7b5ea7",
     shape:tr("two straight pieces meeting at a sharp corner below the origin, one falling to it from the upper left and one rising from it to the upper right, with no rounding at the join", "due tratti dritti che si incontrano in un angolo appuntito sotto l'origine, uno che ci scende dall'alto a sinistra e uno che ne risale verso l'alto a destra, senza nessun arrotondamento nel punto di giunzione")},
  ]

  const options = [
    {id:"linear",      eq:"f(x) = x",   label:tr("Linear", "Lineare"),         col:pal.warm},
    {id:"quadratic",   eq:"f(x) = x²",  label:tr("Quadratic", "Quadratica"),      col:pal.sage},
    {id:"exponential", eq:"f(x) = aˣ",  label:tr("Exponential", "Esponenziale"),    col:pal.sand},
    {id:"absolute",    eq:"f(x) = |x|", label:tr("Absolute value", "Valore assoluto"), col:"#7b5ea7"},
  ]

  const allDone = confirmed.every(Boolean)

  // The scan animation lives inside ScanMarker, with its own state, so a
  // tick repaints the dot and not the slide. It stops when the board does:
  // every visited slide stays mounted for the rest of the session, and an
  // unconditional loop would go on ticking for as long as the module is
  // open.

  function guess(optId) {
    if (confirmed[active]) return // already solved and locked in
    const isRight = graphs[active].name === optId
    tally.mark("graph"+active, isRight)
    if (isRight) {
      playSound("discover")
      const line = [tr("Yep, straight as an arrow.", "Sì, dritta come una freccia."),tr("That’s the parabola alright.", "Quella è proprio la parabola."),tr("Whoa, that one takes off.", "Wow, quella decolla."),tr("There’s your V.", "Ecco la tua V.")][active]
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

  // THE NEW GRAPH WAS DRAWN WHERE THE READER COULD NOT SEE IT. "Next graph"
  // sits UNDER the figure, so pressing it swapped the curve for a new one
  // several hundred pixels above the reader's finger and left them looking
  // at the same button, now reading "Finish this one first" and disabled.
  // Simone: "quando ho premuto il tasto show me the next graph non ci e
  // stato alcuno scroll up per farmi passare al grafico b e farmelo vedere,
  // ma mi ha fatto rimanere davanti a questo tasto Finish this one first."
  // Every control that changes what is on the figure now brings the figure
  // back under the reader's eyes.
  const figRef = useRef(null)
  function pickGraph(i) {
    if (confirmed[i]) return
    // Clearing the reaction used to unmount the whole bubble above the
    // controls, and a 226px hole opening above the reader’s finger reads as
    // being thrown up the page. The bubble keeps its place and says what the
    // new graph is instead, which is also the one thing worth saying here.
    setActive(i)
    setReaction(tr(`Graph ${["A","B","C","D"][i]}. Which family is this one?`, `Grafico ${["A","B","C","D"][i]}. A quale famiglia appartiene?`))
    setReactionOk(null)
  }
  // Done as an effect on `active` rather than inside the handler: the figure
  // is keyed on `active`, so at the moment the handler runs the node the ref
  // points at is the OLD one, and scrolling to it lands nowhere useful. The
  // effect fires after the new figure has mounted, and the first render is
  // skipped so arriving on the slide does not move the page.
  // IT HAS TO BE RE-ASSERTED, NOT SET ONCE. The app runs a shared anchor
  // that keeps re-positioning the page for up to two and a half seconds
  // after any press, so a single scrollIntoView fired here is simply undone
  // a few frames later by the loop still running from the answer the reader
  // gave a moment ago. This holds its ground for a second, the same way that
  // anchor does, and stands down the instant the reader scrolls themselves.
  // THE READOUT UNDER THE SCANNING DOT IS THE SMALLEST TYPE ON THE SLIDE.
  // At 320 this 300-unit frame lands on a 250px card and 13 units arrived at
  // 10.8px. figPx asks for a size on screen, so the 390 reading is untouched
  // and only the narrow phone grows it. ScanMarker is drawn inside the svg
  // but is its own component, so the size is handed to it.
  const scanRef = useRef(null), scanK = useFigK(scanRef)
  const firstFig = useRef(true)
  useEffect(() => {
    if (firstFig.current) { firstFig.current = false; return }
    // The shared pin in Module.jsx holds the pressed control at a fixed
    // height for 75 frames and stands down on a wheel, a touch or a key.
    // Re-asserting a scroll against it for a second works and leaves the page
    // visibly juddering, so instead it is told, in its own language, that the
    // reader is moving now. Then one scroll is enough, with a single
    // late repeat in case the press landed mid-frame.
    try { window.dispatchEvent(new WheelEvent("wheel", {deltaY: 240, bubbles: true})) } catch {}
    const go = () => { try { figRef.current?.scrollIntoView({behavior:"instant",block:"start"}) } catch {} }
    const t1 = setTimeout(go, 50)
    const t2 = setTimeout(go, 260)
    return () => { clearTimeout(t1); clearTimeout(t2) }
  }, [active])

  // The frame has to hold its own curves. The quadratic reaches 4.8 and the
  // linear 3.7, so y drawn at 0.85 of the x scale in a 130px-tall box gives a
  // visible band of only about ±2.3: all four polylines are cut off partway
  // across, and the scanning dot, hidden whenever it leaves the box, vanishes
  // for most of every sweep. The box is taller, y has its own scale rather
  // than borrowing x’s, and the origin sits low enough that every curve and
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


  // A wrong pick here used to draw a line from a generic pool ("Natural
  // place to guess from. Look again."), which says nothing about the
  // question that was just missed. Pi now arrives with the hint for
  // THIS one.
  const pi = useCoachCompanion({ dark, wrongThreshold: 1 })

  return <>
    <CoachTakeover {...pi.takeoverProps}/>
    {/* The line points at the one feature that separates the four, rather
        than welcoming the reader to the slide. */}
    <SlideIntro dark={dark} beats={[
      { mood:"challenge", eyebrow:"Coach Pi",
        text:tr("You can tell these apart without calculating anything, which is the only reason anybody can read a graph at a glance.", "Si possono distinguere senza calcolare niente, ed è l'unico motivo per cui qualcuno riesce a leggere un grafico a colpo d'occhio.") },
    ]}/>
    <motion.div initial={{opacity:0,y:-6}} animate={{opacity:1,y:0}} transition={{duration:0.4}}>
      {/* THE BIGGEST TYPE ON THE SLIDE SAID WHAT THE GAME COSTS, NOT WHAT
          THE SLIDE IS ABOUT. "Name the curve. Wrong guesses cost you." is a
          rule of play; the idea, that four shapes cover most of what gets
          measured and each betrays itself by one feature, was in smaller
          text underneath. A reader arriving at a slide should learn in one
          line what it is FOR, and be asked to do something second. */}
      <SectionTitle dark={dark} eyebrow={tr("Function Families", "Famiglie di funzioni")} accent={pal.warm}>{tr(<>Four shapes, and each one gives itself away.</>, <>Quattro forme, e ognuna si tradisce da sola.</>)}</SectionTitle>
      {/* THE THREAD. A chapter is one argument, not nine topics sharing a
          folder: every slide opens by picking up what the last one left in
          the reader's hands. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
        fontWeight:400,color:pal.ink,lineHeight:1.8,marginTop:"0.75rem",marginBottom:"0.95rem"}}>{tr(<>
        Chaining two machines was done with both rules written out in front of you. Here you
        get the opposite situation: somebody hands you a graph, in a report or crossing a
        screen, and nobody tells you what made it. The rule is the thing you are supposed to
        work out, and you can get most of the way there by looking.
      </>, <>Collegare due macchine si faceva con entrambe le regole scritte davanti a te. Qui hai la situazione opposta: qualcuno ti dà un grafico, in un rapporto o su uno schermo, e nessuno ti dice che cosa l'ha prodotto. La regola è la cosa che dovresti ricavare, e puoi arrivarci quasi tutta solo guardando.</>)}</div>
    </motion.div>

    <motion.div initial={{opacity:0,x:-16}} animate={{opacity:1,x:0}} transition={{delay:0.2,duration:0.5}}
      className="kaus-cardx" style={{borderLeft:`4px solid ${pal.warm}`,background:dark?"rgba(200,96,42,0.1)":"rgba(200,96,42,0.11)",
        borderRadius:"0 14px 14px 0",padding:"1rem 1.25rem",marginBottom:"1.1rem",
        boxShadow:dark?"0 2px 12px rgba(0,0,0,0.2)":"0 2px 12px rgba(0,0,0,0.045)"}}>
      {/* Stage directions for buttons that are already visible below live on
          a pill, not in this paragraph. */}
      {/* "Every curve belongs to one of four families" is simply false (sine,
          log, 1/x), and a claim the learner can break in one thought costs
          the slide its authority on the sentence after it. This names why
          these four are worth knowing first instead. */}
      <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.8,fontWeight:600}}>
        {/* The bold used to sit on "wrong guesses cost you", which is a rule
            of play. Bold goes on the claim, and the claim is that each of
            these four betrays itself by exactly one feature. */}{tr(<>
        Four families cover most of what physics, biology and economics ever actually measure,
        and{" "}
        <b style={{color:TXT(pal.warm, dark)}}>each one gives itself away by a single feature</b>:
        a corner, a bend, a takeoff, or nothing at all. Find the feature first, then answer.
      </>, <>Quattro famiglie coprono la maggior parte di quello che la fisica, la biologia e l'economia misurano davvero, e <b style={{color:TXT(pal.warm, dark)}}>ognuna si tradisce con un solo dettaglio</b>: un angolo, una curva, un decollo, oppure niente di niente. Trova prima il dettaglio, poi rispondi.</>)}</div>
    </motion.div>

    <ActionPill dark={dark} col={pal.warm} icon="▸" axis="x">{tr(<>Name the curve</>, <>Dai un nome alla curva</>)}</ActionPill>

    {/* Score row */}
    <div style={{display:"flex",gap:"0.4rem",marginBottom:"0.8rem"}}>
      {/* These read as a progress bar and are also the only way back to an
          earlier curve, which made them a control a keyboard could not
          reach at all. They keep their look and take the role, a stop in the
          tab order, Enter and Space, and a name saying which curve they go
          to and whether it is already settled. */}
      {graphs.map((g,i) => (
        <motion.div key={i}
          role="button" tabIndex={0}
          aria-label={tr(`Curve ${i+1} of ${graphs.length}${confirmed[i]?", already named":i===active?", the one you are on":""}`, `Curva ${i+1} di ${graphs.length}${confirmed[i]?", già riconosciuta":i===active?", quella su cui sei":""}`)}
          aria-current={i===active?"true":undefined}
          onKeyDown={e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();e.stopPropagation();pickGraph(i)}}}
          animate={{
            background: confirmed[i] ? pal.sage : i===active ? pal.warm : pal.bdr,
            scale: i===active ? 1.05 : 1
          }}
          onClick={() => pickGraph(i)}
          style={{flex:1,height:"0.4rem",borderRadius:2,cursor:confirmed[i]?"default":"pointer",
            outlineOffset:3,transition:"background 0.3s"}}/>
      ))}
    </div>

    {/* Main graph: full width, large, the current challenge */}
    {!allDone && (
      <motion.div ref={figRef} key={active} initial={{opacity:0,scale:0.97}} animate={{opacity:1,scale:1}}
        transition={{duration:0.3}}
        style={{scrollMarginTop:"4.5rem",
          background:dark?"#0e0c09":"#faf7f2",borderRadius:16,overflow:"hidden",
          border:`2px solid ${graphs[active].col}`,marginBottom:"0.8rem",
          boxShadow:`0 4px 18px ${graphs[active].col}33`,transition:"box-shadow 0.3s"}}>

        <div style={{padding:"0.6rem 1rem",display:"flex",justifyContent:"space-between",
          alignItems:"center",background:dark?`${graphs[active].col}22`:`${graphs[active].col}0f`}}>
          {tr(<><span style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",
            color:TXT(graphs[active].col, dark),fontWeight:700}}>
            Graph {["A","B","C","D"][active]}
          </span></>, <><span style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",
            color:TXT(graphs[active].col, dark),fontWeight:700}}>Grafico {["A","B","C","D"][active]}</span></>)}
          {scores[active]>0 && (
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,
              color:TXT("#A32D2D", dark)}}>{tr(<>{scores[active]} wrong</>, <>{scores[active]} sbagliata</>)}</span>
          )}
        </div>

        {/* The header above says which graph this is and how many wrong
            guesses it has cost; the four buttons below are the answer. The
            frame gives the shape and nothing else, which is exactly what a
            reader looking at it has to work from. */}
        <svg ref={scanRef} role="img" aria-label={tr(`Graph ${["A","B","C","D"][active]} on a numbered frame: ${graphs[active].shape}.`, `Grafico ${["A","B","C","D"][active]} su una griglia numerata: ${graphs[active].shape}.`)}
          viewBox={`0 0 ${W} ${H}`} width="100%" style={{display:"block"}}>
          {/* A numbered frame rather than two unlabelled hairlines, so the
              scanning dot’s live (x, y) readout can be checked against the
              axis instead of taken on trust. */}
          <Axes ox={OX} oy={OY} W={W} H={H} sx={SX} sy={SY} dark={dark} part="lines"/>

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
            return <ScanMarker fn={shown.fn} col={shown.col} running={!allDone} fs={figPx(11.8, scanK, 13)}
              OX={OX} OY={OY} SX={SX} SY={SY} W={W} H={H} dark={dark}/>
          })()}

          {/* The numbers go on last: an SVG has no z-index, so drawn
              where the axes are they end up under the curve. */}
          <Axes ox={OX} oy={OY} W={W} H={H} sx={SX} sy={SY} dark={dark} bg={dark?"#0e0c09":"#faf7f2"} part="labels"/>
        </svg>

      </motion.div>
    )}

    {/* TWO OF THE FOUR NAMES ARE WRITTEN IN NOTATION THE READER HAS NEVER
        BEEN GIVEN. The bars are the first in the chapter and aˣ is the
        first power with a letter in the exponent, so two of the four
        options were unreadable rather than hard. This says what the marks
        mean and nothing about what the curves look like, which is what the
        reader is here to work out. */}
    {/* A GLOSS ON |x| AND aˣ STOOD HERE, explaining both notations before
        the reader had any reason to care about either. Simone: "toglila".
        What the question is actually about is the curve on the screen. */}

    {/* Option buttons */}
    {!allDone && (
      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"0.5rem",marginBottom:"0.8rem"}}>
        {options.map(({id,eq,label,col}) => {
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
              style={{padding:"0.75rem 0.8rem",borderRadius:12,
                border:`1.5px solid ${alreadyUsed?`${pal.sage}55`:isWrong?"#A32D2D":`${col}5e`}`,
                background: alreadyUsed
                  ? dark?"rgba(45,90,78,0.15)":"rgba(45,90,78,0.11)"
                  : isWrong
                  ? dark?"rgba(163,45,45,0.25)":"rgba(163,45,45,0.12)"
                  : dark?`${col}1c`:`${col}12`,
                cursor:alreadyUsed?"default":"pointer",
                opacity:alreadyUsed?0.5:1,
                textAlign:"left",transition:"background 0.15s"}}>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
                color:TXT(alreadyUsed?pal.sageT:isWrong?"#A32D2D":col, dark),
                fontWeight:800,marginBottom:"0.15rem"}}>
                {alreadyUsed?"✓ ":""}{label}
              </div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:700,
                color:TXT(alreadyUsed?pal.sageT:pal.ink, dark)}}>{eq}</div>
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
        style={{marginBottom:"0.8rem",padding:"0.8rem 1rem",borderRadius:12,
          background:reactionOk===null?(dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.02)")
            :reactionOk?"rgba(45,90,78,0.12)":"rgba(163,45,45,0.1)",
          border:`2px solid ${reactionOk===null?pal.bdr:reactionOk?pal.sage:"#A32D2D"}`}}>
        <Coach mood={reactionOk===null?"idle":reactionOk?"correct":"wrong"} message={reaction}
          size={36} showBubble={true} autoSpeak dark={dark}/>
      </motion.div>
    )}

    {/* THE BUTTON USED TO DELETE ITSELF ON PRESS. It was gated on
        confirmed[active], and pressing it moves `active` to a graph that is
        not yet confirmed, so the control vanished the instant it was used
        and took its own height out of the page above the reader. It stays
        for as long as any graph is unconfirmed, and simply goes quiet while
        the newly selected one is still being worked. */}
    {!allDone && confirmed.some(v=>!v) && (
      <motion.button initial={{opacity:0}} animate={{opacity:1}} data-hold=""
        whileHover={confirmed[active]?{y:-1}:{}} whileTap={confirmed[active]?{scale:0.97}:{}}
        disabled={!confirmed[active]}
        onClick={()=>{ const ni=confirmed.findIndex(v=>!v); if(ni!==-1) pickGraph(ni) }}
        style={{display:"block",width:"100%",padding:"0.6rem",marginBottom:"0.8rem",
          background:"transparent",
          border:`1.5px ${confirmed[active]?"solid":"dashed"} ${confirmed[active]?pal.sage:pal.bdr}`,
          borderRadius:9,
          color:confirmed[active]?pal.sageT:pal.ink2,
          fontSize:"1.12rem",fontWeight:700,
          cursor:confirmed[active]?"pointer":"default"}}>
        {confirmed[active] ? tr("Next graph →", "Grafico successivo →") : tr("Finish this one first", "Prima finisci questo")}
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
              fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",color:TXT(g.col, dark),fontWeight:700}}>
            {["A","B","C","D"][i]} = {options.find(o=>o.id===g.name)?.eq} ✓
          </motion.div>
        ))}
      </div>
    )}

    {/* MCQ after all done */}
    {allDone && (
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
        <div style={{padding:"0.8rem 1rem",borderRadius:12,marginBottom:"0.8rem",
          background:dark?"rgba(45,90,78,0.12)":"rgba(45,90,78,0.11)",
          border:`2px solid ${pal.sage}`}}>
          {/* The hand-over: it says what the silhouette method can and cannot
              do, which is the reason the next card exists. Reciting the four
              silhouettes back here would contradict the card directly
              beneath, which opens "Do not look at the shape". */}
          <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.8}}>{tr(<>
            All four named from their outlines. That only ever works on a shape you have
            already been shown once, and <strong style={{color:pal.warmT}}>most data arrives as a column of numbers with no
            picture attached</strong>.
          </>, <>Tutte e quattro riconosciute dalla sagoma. Funziona solo su una forma che ti è già stata mostrata una volta, e <strong style={{color:pal.warmT}}>la maggior parte dei dati arriva come una colonna di numeri senza nessun disegno</strong>.</>)}</div>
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
        {/* WHAT STOOD HERE AND WHY IT IS GONE. A card teaching how to tell
            the families apart from a table of numbers (first differences,
            second differences, ratios) and then the growth hierarchy,
            linear much less than polynomial much less than exponential,
            with the proof that an exponential overtakes every polynomial.
            Simone: "stai cercando di classificare le funzioni senza forma a
            chi va piu velocemente all'infinito, ma non e il tuo compito, non
            qui, e inutile, stiamo spiegando le diverse funzioni, al massimo
            puoi approfondire i domini, l'insieme immagine dei vari tipi di
            funzioni e spiegare che le funzioni non esistono per ogni x."
            He is right: who wins at infinity is a question nobody on this
            slide has asked, and it was being answered with machinery the
            reader has not been given. What a slide about the families owes
            them is what each family will take and what it can give back. */}
        <KeyIdea dark={dark} col={pal.warm} kicker={tr("Where each family lives", "Dove vive ogni famiglia")}>{tr(<>
          A function is not only its rule. It also carries the numbers it is willing to{" "}
          <b style={{color:pal.warmT}}>accept</b>, which is its domain, and the numbers it can
          ever <b style={{color:TXT(pal.sage, dark)}}>hand back</b>, which is its range. Those
          two belong to the function as much as the formula does, and the four families differ
          in them.
          </>, <>Una funzione non è solo la sua regola. Si porta dietro anche i numeri che è disposta ad <b style={{color:pal.warmT}}>accettare</b>, cioè il suo dominio, e i numeri che può mai <b style={{color:TXT(pal.sage, dark)}}>restituire</b>, cioè la sua immagine. Quei due appartengono alla funzione tanto quanto la formula, e le quattro famiglie si distinguono anche lì.</>)}<div style={{marginTop:"0.85rem"}}>
            {[
              {c:pal.sage,  name:"x",  takes:tr("any number at all", "qualunque numero"), gives:tr("any number at all", "qualunque numero")},
              {c:pal.sand,  name:"x²", takes:tr("any number at all", "qualunque numero"), gives:tr("zero and up, never below", "da zero in su, mai sotto")},
              {c:pal.warm,  name:"|x|",takes:tr("any number at all", "qualunque numero"), gives:tr("zero and up, never below", "da zero in su, mai sotto")},
              {c:"#7b5ea7", name:"2ˣ", takes:tr("any number at all", "qualunque numero"), gives:tr("above zero, and never zero itself", "sopra lo zero, e mai lo zero stesso")},
            ].map(({c,name,takes,gives})=>(
              <div key={name} style={{display:"flex",alignItems:"flex-start",gap:"0.7rem",
                padding:"0.5rem 0.75rem",borderRadius:10,marginBottom:"0.35rem",
                border:`1.5px solid ${c}66`,background:dark?`${c}12`:`${c}08`}}>
                {tr(<><span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.4rem",fontWeight:800,
                  color:TXT(c, dark),minWidth:"3rem",flexShrink:0}}>{name}</span>
                <span style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.5,minWidth:0}}>
                  takes {takes}, gives back {gives}
                </span></>, <><span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.4rem",fontWeight:800,
                  color:TXT(c, dark),minWidth:"3rem",flexShrink:0}}>{name}</span><span style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.5,minWidth:0}}>prende {takes}, restituisce {gives}</span></>)}
              </div>
            ))}
          </div>
          <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75,
            fontWeight:400,marginTop:"0.8rem"}}>{tr(<>
            All four take anything you hand over, and three of them refuse to produce certain
            answers. Plenty of functions do the opposite and refuse the{" "}
            <b style={{color:pal.warmT}}>input</b> instead, and a domain stops being a
            formality the moment one of them does.
          </>, <>Tutte e quattro prendono qualunque cosa gli dai, e tre di loro si rifiutano di produrre certe risposte. Molte funzioni fanno il contrario e rifiutano invece l'<b style={{color:pal.warmT}}>ingresso</b>, e un dominio smette di essere una formalità appena una di loro lo fa.</>)}</div>
          {/* THE TWO EXAMPLES WERE INSIDE THAT PARAGRAPH, and so was the
              point they exist to make. Three ideas in one block of eleven
              lines: the two examples are two lines now, and the point gets
              the sentence it deserves. */}
          <div style={{display:"grid",gap:"0.5rem",marginTop:"0.7rem",
            gridTemplateColumns:"repeat(auto-fit,minmax(min(240px,100%),1fr))"}}>
            {[["√x",tr("nothing to give for a negative x, because no number times itself comes out negative", "niente da dare per una x negativa, perché nessun numero moltiplicato per se stesso viene negativo")],
              ["1/(x − 2)",tr("nothing to give at x = 2, because nothing can be divided by zero", "niente da dare in x = 2, perché non si può dividere niente per zero")]].map(([f,why])=>(
              <div key={f} style={{borderRadius:12,padding:"0.75rem 0.9rem",
                border:`2px solid ${pal.warm}55`,
                background:dark?`${pal.warm}12`:`${pal.warm}08`}}>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",fontWeight:800,
                  color:TXT(pal.warmT, dark),marginBottom:"0.25rem"}}>{f}</div>
                <div style={{fontSize:"1.14rem",color:pal.ink,lineHeight:1.6}}>{why}</div>
              </div>
            ))}
          </div>
          <div style={{fontSize:"1.24rem",color:pal.ink,lineHeight:1.7,marginTop:"0.7rem"}}>{tr(<>
            Those x are not in the domain at all, and that is stronger than it sounds: it is not
            that the answer is hard to find, it is that there is <b>no answer to find</b>.
          </>, <>Quelle x non sono proprio nel dominio, e questo è più forte di quanto sembri: non è che la risposta sia difficile da trovare, è che <b>non c'è nessuna risposta da trovare</b>.</>)}</div>
        </KeyIdea>

        {/* The topic label names the subject of this question, and the prompt
            gives visual weight to the machine and the target. */}
        <Arena dark={dark} col={pal.warm}>
        {/* `predict`: the 1 to 1024 ladder that settles this is only revealed
            in the explanation below, so the pick genuinely comes before the
            reveal. */}
        {/* The tip names what is actually being tested. Carrying the
            reasoning that settles the question would steer straight at one
            option and repeat what the hint below already says. */}
        <QCard dark={dark} col={pal.warm}>{tr(<>
          Three of these four will take <b>any</b> number you hand them.
          <br/>
          <b style={{color:pal.warmT}}>One of them refuses an input.</b> Which one?
        </>, <>Tre di queste quattro prendono <b>qualunque</b> numero gli dai.<br/><b style={{color:pal.warmT}}>Una di loro rifiuta un ingresso.</b> Quale?</>)}</QCard>
        <OptGrid>{deal.map((o,p)=>{
          const opt=["f(x) = x² − 5","f(x) = 2ˣ","f(x) = 1/(x − 3)","f(x) = |x| + 1"][o]; const sel=ans===o; const right=o===2
          return <OptBtn key={o} dark={dark} i={p}
            mark={sel?(right?"correct":"wrong"):null}
            dim={ok&&!sel}
            shake={sel&&!right}
            disabled={ok}
            onClick={()=>{if(ok)return
              tally.mark("mcq", right)
              if(right){pi.clearWrong();setAns(o);playSound("correct");setMcqReaction(randomVariant(tr(FN_CORRECT_LINES, FN_CORRECT_LINES_IT),mcqCorrectRef))}
              else {playSound("wrong");setAns(o);setMcqReaction(randomVariant(tr(FN_WRONG_LINES, FN_WRONG_LINES_IT),mcqWrongRef));pi.bumpWrong(tr("Try each one on an awkward number. Which of the four has an x where the arithmetic simply cannot be carried out?", "Prova ciascuna su un numero scomodo. Quale delle quattro ha una x in cui l'aritmetica semplicemente non si può svolgere?"))}}}>
            {opt}
          </OptBtn>
        })}</OptGrid>
        <HintButton dark={dark} accent={pal.warm} onOpen={()=>tally.hint("mcq")} hint={[
          <>{tr(<>Take each one in turn and ask whether there is an x where the arithmetic cannot be carried out at all, not merely where the answer is ugly.</>, <>Prendile una alla volta e chiediti se c'è una x in cui l'aritmetica non si può svolgere affatto, non solo dove la risposta è brutta.</>)}</>,
          <>{tr(<>Squaring, doubling and taking the size off a number work on anything you hand them, negatives included.</>, <>Elevare al quadrato, raddoppiare e togliere il segno a un numero funzionano su qualunque cosa, negativi compresi.</>)}</>,
          <>{tr(<>There are only two ways arithmetic ever stops dead: a square root of a negative, and a division by <strong>zero</strong>. Look for either.</>, <>L'aritmetica si blocca del tutto solo in due modi: una radice quadrata di un negativo, e una divisione per <strong>zero</strong>. Cerca una delle due.</>)}</>,
        ]}/>
        {ans!==null&&<motion.div initial={{opacity:0,y:ok?-4:4}} animate={{opacity:1,y:0}}
          className="kaus-ansx kaus-cardx" style={{marginTop:"1rem",padding:"1.05rem 1.2rem",borderRadius:12,
            background:ok?"rgba(45,90,78,0.12)":"rgba(163,45,45,0.1)",
            border:`2px solid ${ok?pal.sage:"#A32D2D"}`,
            display:"flex",flexDirection:"column",gap:"0.7rem",
            boxShadow:ok?"0 6px 22px rgba(45,90,78,0.18)":"0 6px 22px rgba(163,45,45,0.15)"}}>
          <ScrollTo deps={[ans]}/>
          <Coach mood={ok?"correct":"wrong"} message={mcqReaction||(ok?tr("Correct", "Corretto"):tr("Not quite", "Non proprio"))} size={36} showBubble={true} autoSpeak dark={dark}/>
          {ok ? <>
          {/* The generalisable line, leading the block. */}
          <Takeaway dark={dark}>{tr(<>
            Before you use a function, ask what it refuses. The rule tells you how to work out
            an answer; the domain tells you which x you are allowed to ask about at all.
          </>, <>Prima di usare una funzione, chiediti che cosa rifiuta. La regola ti dice come calcolare una risposta; il dominio ti dice di quali x ti è permesso chiedere.</>)}</Takeaway>
          <Reasoning dark={dark}>
            <>
              <ExFormula dark={dark} accent={pal.sage} formula="x = 3  →  1 / 0"
                caption={<>{tr(<>Nothing can be divided by zero, so there is no answer here to find.</>, <>Non si può dividere niente per zero, quindi qui non c'è nessuna risposta da trovare.</>)}</>}/>
              <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(78px,100%),1fr))",
                gap:"0.3rem",margin:"0.75rem 0",textAlign:"center"}}>
                {[["x = 2","−1"],["x = 2.9","−10"],["x = 3","none"],["x = 3.1","10"],["x = 4","1"]].map(([xx,vv])=>(
                  <div key={xx} style={{padding:"0.4rem 0.2rem",borderRadius:8,
                    background:vv==="none"?(dark?"rgba(163,45,45,0.26)":"rgba(163,45,45,0.12)")
                      :(dark?"rgba(255,255,255,0.05)":"rgba(0,0,0,0.04)"),
                    border:`1px solid ${vv==="none"?"#A32D2D":pal.bdr}`,
                    fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",
                    color:TXT(vv==="none"?"#A32D2D":pal.ink, dark)}}>
                    {xx}<br/><b>{vv}</b>
                  </div>
                ))}
              </div>
              <ExNote dark={dark} accent={pal.sand} label={tr("Every other number is fine", "Ogni altro numero va bene")}>{tr(<>
                The hole is one single point. Walk up to 3 from either side and the machine
                answers perfectly well, and it answers with bigger and bigger numbers. At 3
                itself it has nothing at all, which is why x = 3 is not in the domain.
              </>, <>Il buco è un singolo punto. Avvicinati a 3 da una parte o dall'altra e la macchina risponde benissimo, e risponde con numeri sempre più grandi. In 3 stesso non ha proprio niente, ed è per questo che x = 3 non è nel dominio.</>)}</ExNote>
            </>
          </Reasoning>
          </> : <>
          <WrongNote dark={dark}>
            {ans===0
              ? <>{tr(<>Squaring takes anything you hand it, negatives included, since a negative times a negative comes out positive. The −5 only drags every answer down by five, and dragging answers down never refuses an input.</>, <>Elevare al quadrato prende qualunque cosa, negativi compresi, perché un negativo per un negativo viene positivo. Il −5 abbassa solo ogni risposta di cinque, e abbassare le risposte non rifiuta mai un ingresso.</>)}</>
              : ans===1
              ? <>{tr(<>2ˣ works for every exponent there is, negative and fractional ones too. What it never does is hand back zero or anything below it, and that is a restriction on what comes OUT, not on what you are allowed to put in.</>, <>2ˣ funziona per ogni esponente che esista, anche negativi e frazionari. Quello che non fa mai è restituire zero o qualcosa di più basso, e quella è una restrizione su quello che ESCE, non su quello che ti è permesso mettere dentro.</>)}</>
              : <>{tr(<>The two bars take the sign off whatever arrives, so nothing is ever turned away, and the +1 just lifts every answer by one. Both of those are things done to the number, not conditions on it.</>, <>Le due sbarre tolgono il segno a qualunque cosa arrivi, quindi niente viene mai respinto, e il +1 alza solo ogni risposta di uno. Sono entrambe cose fatte al numero, non condizioni su di esso.</>)}</>}
          </WrongNote>
          <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75}}>{tr(<>
            Card is still open. Go again.
          </>, <>La scheda è ancora aperta. Riprova.</>)}</div>
          </>}
        </motion.div>}
        </Arena>
      </motion.div>
    )}

    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label={tr("Four families · what each one takes and gives back", "Quattro famiglie · che cosa prende e che cosa restituisce ciascuna")}/>
      <Next dark={dark} onClick={next} label={tr("Can a machine run backwards? →", "Una macchina può girare al contrario? →")}/>
    </motion.div>}

    {/* The pill that stood here read "Hover to preview". Most of the people
        who reach this slide are holding a phone, where there is no hover, so
        it was an instruction nobody could follow sitting under the one that
        matters ("Name the curve", above). The ghost preview is still there
        for a mouse, where the card lifting under the cursor announces it. */}
  </>
}

// THE HORIZONTAL LINE TEST, FOUND RATHER THAN RECITED.
// This slide used to open with three finished rows of the shape "y = 8 <- x
// = 3 and x = -3, TWO", which is the answer to a counting the reader did on
// slide two, handed back to them as a fact. Two faults in one: it is a recap
// where a recap teaches nothing, and it left the reader with 3470px of
// unbroken reading before the first thing they could touch, the longest
// stretch in the chapter.
// Here the reader slides one horizontal line up and down the same curve they
// counted on, and the dots appear and vanish under it. Two above the vertex,
// exactly one at it, none below. That is the whole of injective and
// surjective, discovered in one gesture, and it is where the two cards under
// it get their names from.
function HLineCount({ dark }) {
  const pal = P(dark)
  // Raw viewBox numbers shrink with the figure, so these labels fell under the
  // readability floor on a 320px phone. figPx asks for a size ON SCREEN and holds
  // it below the reference width, leaving 390 and wider exactly as they were.
  const ref = useRef(null), k = useFigK(ref)
  const [y, setY] = useState(8)
  // x^2 - 1 = y has two roots above the vertex, one at it, none under it.
  const n = y > -1 ? 2 : y === -1 ? 1 : 0
  const col = n === 1 ? pal.sage : "#A32D2D"
  const colT = n === 1 ? pal.sageT : "#A32D2D"
  const W = 300, H = 178, SX = 42, SY = 11.5, X0 = 150, Y0 = 129
  const px = v => X0 + v * SX
  const py = v => Y0 - v * SY
  const pts = []
  for (let v = -3.4; v <= 3.41; v += 0.1) {
    const sy = py(v*v - 1)
    if (sy > 8) pts.push(`${px(v).toFixed(1)},${sy.toFixed(1)}`)
  }
  const roots = n === 2 ? [-Math.sqrt(y+1), Math.sqrt(y+1)] : n === 1 ? [0] : []
  const verdict = n === 2 ? tr("two x behind it", "due x dietro") : n === 1 ? tr("one x behind it", "una x dietro") : tr("no x at all", "nessuna x")
  return (
    <div>
      <svg ref={ref} viewBox={`0 0 ${W} ${H}`} style={{width:"100%",display:"block"}} role="img"
        aria-label={tr(`The curve x squared minus one, with a horizontal line at y equals ${y}. It meets the curve in ${n === 0 ? "no points" : n === 1 ? "one point" : "two points"}.`, `La curva x al quadrato meno uno, con una retta orizzontale a y uguale a ${y}. Incontra la curva in ${n === 0 ? "nessun punto" : n === 1 ? "un punto" : "due punti"}.`)}>
        <line x1={10} y1={Y0} x2={290} y2={Y0} stroke={pal.ink2} strokeWidth={1.2} opacity={0.35}/>
        <line x1={X0} y1={8} x2={X0} y2={170} stroke={pal.ink2} strokeWidth={1.2} opacity={0.35}/>
        <polyline points={pts.join(" ")} fill="none" stroke={pal.warm} strokeWidth={3}
          strokeLinecap="round" strokeLinejoin="round"/>
        <line x1={10} y1={py(y)} x2={290} y2={py(y)} stroke={col} strokeWidth={2.5}
          strokeDasharray="7 5" strokeLinecap="round"/>
        {roots.map(r => (
          <circle key={r} cx={px(r)} cy={py(y)} r={6.5} fill={col}
            stroke={dark ? "#0e0c08" : "#fdf8f0"} strokeWidth={2.2}/>
        ))}
        <text x={16} y={172} fontFamily="'DM Mono',monospace" fontSize={figPx(12.4, k, 13)}
          fill={TXT(pal.warmT, dark)}>x&#178; &#8722; 1</text>
      </svg>
      <div style={{marginTop:"0.5rem"}}>
        <DragSlider dark={dark} value={y} onChange={v=>{ setY(v); playSound("tick") }}
          min={-2} max={9} step={1} color={pal.sage}
          ariaLabel={tr("Height of the horizontal line", "Altezza della retta orizzontale")}
          valueText={tr(`y equals ${y}, ${n} crossings`, `y uguale a ${y}, ${n} intersezioni`)}/>
      </div>
      <div style={{marginTop:"0.5rem",textAlign:"center",lineHeight:1.3}}>
        <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",
          fontWeight:800,color:pal.ink2}}>y = {neg(y)}</span>
        <span aria-hidden="true" style={{color:pal.ink2,opacity:0.6,
          margin:"0 0.5rem"}}>&#8594;</span>
        <span style={{fontFamily:"'Fraunces',serif",fontWeight:800,
          fontSize:"clamp(1.35rem,5.4vw,1.7rem)",color:TXT(colT, dark)}}>{verdict}</span>
      </div>
    </div>
  )
}

function Fn_S4({next, dark}) {
  const tally = useSlideTallies()
  const pal = P(dark)
  const [x, setX] = useState(3)
  const [tests, setTests] = useState([])       // [{y, result}]
  const [invPick, setInvPick] = useState(null)    // which option user picked
  // Dealt once per mount, like every other option list in the app. Each option
  // carries its own `correct` flag and every comparison here reads that flag
  // rather than a position, so shuffling the array is the whole fix: the right
  // answer stops being the one written first and therefore shown first.
  const [invOptions] = useState(() => {
    // Each wrong option carries its own reading. Three formulas that fail in
    // three different ways were answering to one shared line, which could only
    // re-ask the question.
    const opts = [
      {label:"(x − 1) / 2", correct:true},
      {label:"(x + 1) / 2", correct:false,
        note:tr("Isolating x in y = 2x + 1 takes the 1 off, it does not add it. Check it against the pair you have: f(1) = 3, so f⁻¹(3) has to be 1, and this one gives (3 + 1)/2 = 2.", "Isolare x in y = 2x + 1 toglie l'1, non lo aggiunge. Controllalo con la coppia che hai: f(1) = 3, quindi f⁻¹(3) deve fare 1, e questa dà (3 + 1)/2 = 2.")},
      {label:"2x − 1",      correct:false,
        note:tr("That is f with one sign changed, not f rearranged: it still multiplies by 2 where it should divide. Check it: f(1) = 3, so f⁻¹(3) has to be 1, and this one gives 2·3 − 1 = 5.", "Questa è f con un segno cambiato, non f rigirata: moltiplica ancora per 2 dove dovrebbe dividere. Controllala: f(1) = 3, quindi f⁻¹(3) deve fare 1, e questa dà 2·3 − 1 = 5.")},
      {label:"x / 2 + 1",  correct:false,
        note:tr("Both pieces are there and both are in the wrong place: isolating x divides the whole of y − 1, not y on its own. Check it: f(1) = 3, so f⁻¹(3) has to be 1, and this one gives 3/2 + 1 = 2.5.", "Ci sono entrambi i pezzi e sono entrambi nel posto sbagliato: isolare x divide tutto y − 1, non y da solo. Controllala: f(1) = 3, quindi f⁻¹(3) deve fare 1, e questa dà 3/2 + 1 = 2,5.")},
    ]
    for (let i=opts.length-1; i>0; i--) { const j=Math.floor(Math.random()*(i+1)); [opts[i],opts[j]]=[opts[j],opts[i]] }
    return opts
  })
  const [invGuessResult, setInvGuessResult] = useState(null)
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
  // The hand-over from this slide’s mirror picture to its question.

  useEffect(()=>{ return piPresence("reading", 5000) },[])

  const ok = ans === 1
  const deal = useDeal(4)

  const f    = v => 2*v + 1
  const finv = v => (v - 1) / 2

  // The "reverse machine": the reader feeds y values and sees what finv
  // produces.
  // A FREE-TEXT BOX WAS ASKING THE QUESTION. The reader typed a y into a
  // number field and pressed "Run it backwards", and the slide then printed
  // an instruction further down telling them which numbers to type: 3, 7,
  // 11. That is a question whose answer the page supplies, in a form the
  // chapter does not use anywhere else. Four chips do the same job: the
  // reader picks a y, the reverse machine answers, and nothing has to be
  // typed or guessed at.
  // The four y’s are chosen so BOTH of each pair’s dots land inside the
  // plate below: at this scale the frame holds about |y| ≤ 5, and 7 and 11
  // put their points off the top where they say nothing. −1 is kept
  // deliberately: f(−1) = −1, so that pair sits ON the diagonal and the
  // mirror leaves it exactly where it is.
  const Y_CHIPS = [3, 5, 1, -1]
  function tryReverse(y) {
    if (tests.some(t => t.y === y)) return
    setTests(t => [...t.slice(-4), {y, result: finv(y)}])
    playSound("tick")
    if (tests.length >= 2) coachSay("idle",tr("The inverse is whatever x hands that y back to you.", "L'inversa è qualunque x ti restituisca quella y."))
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

  // The effect that used to open the mirror plate on `done` went with the
  // toggle: there is nothing left to open. The small plate at the top is on
  // from the first paint and the full frame is on from `done`.

  return <>
    {/* The line hands over the method, which is the thing the reverse machine
        is about to make the reader rediscover. */}
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:tr("Undo the last thing that happened first.", "Disfa per prima l'ultima cosa che è successa.") },
      ]}/>
    <motion.div initial={{opacity:0,y:-6}} animate={{opacity:1,y:0}} transition={{duration:0.4}}>
      <SectionTitle dark={dark} eyebrow={tr("Inverse Functions", "Funzioni inverse")} accent={pal.sage}>{tr(<>f goes forward. Can you build the machine that goes back?</>, <>f va in avanti. Sai costruire la macchina che torna indietro?</>)}</SectionTitle>
      {/* THE THREAD. A chapter is one argument, not nine topics sharing a
          folder: every slide opens by picking up what the last one left in
          the reader's hands. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
        fontWeight:400,color:pal.ink,lineHeight:1.8,marginTop:"0.75rem",marginBottom:"0.95rem"}}>{tr(<>
        Up to now you have always been the one holding the x: you chose it, you handed it over,
        and the machine gave you back a y. Now turn the whole thing round. Somebody hands{" "}
        <b>you</b> a y and asks which x produced it.
      </>, <>Finora sei sempre stato tu a tenere la x: l'hai scelta, l'hai data, e la macchina ti ha restituito una y. Ora gira tutto al contrario. Qualcuno dà <b>a te</b> una y e ti chiede quale x l'ha prodotta.</>)}</div>
    </motion.div>

    {/* THE PROPERTY COMES BEFORE THE MACHINE, AND SAYING IT IN HALF WAS
        WORSE THAN NOT SAYING IT. The first version of this block claimed
        that being one-to-one is "exactly the property that lets a function
        be run backwards", which is false: a function is invertible when it
        is injective AND surjective, that is, bijective. Simone: "una
        funzione e invertibile quando e sia iniettiva che suriettiva, di
        conseguenza quando e biunivoca, solo che non abbiamo ancora spiegato
        tutto questo, e poi questo blocco di testo e enorme e brutto."
        Both halves of that are fixed here. The mathematics is whole, and it
        is built out of the one thing the reader already owns: on slide two
        they counted, by hand, how many inputs land on 8, on −1 and on −5,
        and those three counts ARE the two ways a reverse machine can fail
        plus the one case where it works. So the counting is shown, the two
        failures are named where each one appears, and the prose between
        them is four short sentences instead of four paragraphs. */}
    <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.8,marginBottom:"0.9rem"}}>{tr(<>
      To go backwards you need one thing: for every y handed to you,{" "}
      <b style={{color:pal.warmT}}>exactly one</b> x waiting behind it. Here is the curve you
      were counting on three slides ago. Take any y you like and see how many x it finds.
    </>, <>Per tornare indietro ti serve una cosa: per ogni y che ti viene data, <b style={{color:pal.warmT}}>esattamente una</b> x che aspetta dietro. Ecco la curva su cui contavi tre slide fa. Prendi una y qualsiasi e guarda quante x trova.</>)}</div>

    <div style={{borderRadius:16,padding:"1rem 1.05rem",marginBottom:"0.9rem",
      border:`2px solid ${pal.warm}`,background:dark?`${pal.warm}12`:`${pal.warm}08`}}>
      <HLineCount dark={dark}/>
    </div>

    <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.8,marginBottom:"0.9rem"}}>{tr(<>
      Two is too many to choose between. None is nothing to hand back. A reverse machine can
      live with neither, and this one does both. Each failure has a name of its own.
    </>, <>Due sono troppe per sceglierne una. Nessuna è niente da restituire. Una macchina al contrario non può convivere con nessuno dei due casi, e questa li fa tutti e due. Ogni fallimento ha un nome tutto suo.</>)}</div>

    {/* THE TWO FAILURES ARE TWO PICTURES. "Two x behind one y" and "a y
        with none" were being held in the reader's head from a sentence,
        and both are two columns of dots with arrows between them: the
        oldest drawing in the subject and the quickest to read. Nothing new
        is claimed here, it is the sentence above, drawn. */}
    <svg viewBox="0 0 330 128" role="img"
      aria-label={tr("Two small diagrams. On the left, two inputs both sending their arrow to the same output, which is the failure called not injective. On the right, three outputs and only two arrows, so one output is never produced at all, which is the failure called not surjective.", "Due piccoli diagrammi. A sinistra, due ingressi che mandano entrambi la loro freccia alla stessa uscita, il fallimento che si chiama non iniettiva. A destra, tre uscite e solo due frecce, quindi un'uscita non viene mai prodotta, il fallimento che si chiama non suriettiva.")}
      style={{width:"100%",maxWidth:360,display:"block",margin:"0 auto 0.8rem"}}>
      {[0,1].map(half=>{
        const ox = half*172
        const col = half===0 ? pal.warm : pal.sage
        const outs = half===0 ? [44,86] : [34,66,98]
        return <g key={half}>
          <text x={ox+74} y={14} textAnchor="middle" fontSize={15} fontWeight={800}
            fontFamily="'DM Mono',monospace" fill={pal.ink2}>
            {half===0 ? tr("two x, one y", "due x, una y") : tr("a y with none", "una y senza nessuna")}
          </text>
          {[0,1].map(i=>(
            <circle key={i} cx={ox+24} cy={44+i*42} r={7} fill={pal.ink2}/>
          ))}
          {outs.map((cy,i)=>{
            const empty = half===1 && i===2
            return <circle key={i} cx={ox+118} cy={cy} r={7}
              fill={empty ? "none" : pal.ink2}
              stroke={empty ? col : "none"} strokeWidth={2.5}/>
          })}
          {half===0 ? <>
            <line x1={ox+32} y1={44} x2={ox+110} y2={44} stroke={col} strokeWidth={2.5}/>
            <line x1={ox+32} y1={86} x2={ox+110} y2={48} stroke={col} strokeWidth={2.5}/>
          </> : <>
            <line x1={ox+32} y1={44} x2={ox+110} y2={34} stroke={col} strokeWidth={2.5}/>
            <line x1={ox+32} y1={86} x2={ox+110} y2={66} stroke={col} strokeWidth={2.5}/>
          </>}
          <text x={ox+74} y={122} textAnchor="middle" fontSize={15} fontWeight={700}
            fontFamily="'DM Mono',monospace" fill={TXT(col, dark)}>
            {half===0 ? tr("which x was it?", "quale x era?") : tr("never produced", "mai prodotta")}
          </text>
        </g>
      })}
    </svg>

    <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(200px,100%),1fr))",
      gap:"0.5rem",marginBottom:"0.8rem"}}>
      {[
        {name:tr("Injective", "Iniettiva"), c:pal.warm, body:<>{tr(<>No two inputs ever share an output, so you can never be handed a y with <b>two</b> x behind it.</>, <>Due ingressi non condividono mai un'uscita, quindi non ti può mai capitare una y con <b>due</b> x dietro.</>)}</>},
        {name:tr("Surjective", "Suriettiva"), c:pal.sage, body:<>{tr(<>Every y you could ask for really is produced by some x, so you can never be handed one with <b>none</b>.</>, <>Ogni y che potresti chiedere viene davvero prodotta da qualche x, quindi non te ne può mai capitare una con <b>nessuna</b>.</>)}</>},
      ].map(({name,c,body})=>(
        <div key={name} style={{borderRadius:12,padding:"0.72rem 0.85rem",
          border:`2px solid ${c}`,background:dark?`${c}14`:`${c}09`}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.35rem",fontWeight:800,
            color:TXT(c, dark),marginBottom:"0.15rem"}}>{name}</div>
          <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.6}}>{body}</div>
        </div>
      ))}
    </div>

    {/* FIVE SENTENCES IN ONE FLAT BLOCK, AND THE BEST TWO WERE BURIED IN IT.
        The paragraph defined bijective and then checked 2x + 1 against both
        halves, in running prose, so the two checks read as more of the same
        sentence rather than as the answers to the two cards directly above.
        They are the answers to those cards, and they are what the reader
        should be able to do afterwards. The definition takes the hero line
        and the two checks become two chips wearing the same two colours as
        Injective and Surjective, so the eye carries each one straight back
        to the failure it rules out. _TEACHING_STANDARD rule 5, and rule 1:
        the load-bearing idea gets weight rather than a clause. */}
    <div style={{fontSize:"1.44rem",fontFamily:"'Fraunces',serif",fontWeight:600,
      color:pal.ink,lineHeight:1.52,marginBottom:"0.65rem"}}>{tr(<>
      Both at once has a name: <b style={{color:TXT(pal.sand, dark),fontWeight:800}}>bijective</b>.
      That is the one kind of function, and the only kind, you can turn round.
    </>, <>Entrambe insieme ha un nome: <b style={{color:TXT(pal.sand, dark),fontWeight:800}}>biiettiva</b>. È l'unico tipo di funzione, e il solo, che puoi far girare al contrario.</>)}</div>
    <div style={{fontSize:"1.2rem",color:pal.ink2,lineHeight:1.65,marginBottom:"0.6rem"}}>
      {tr(<><b style={{fontFamily:"'DM Mono',monospace",color:pal.warmT}}>2x + 1</b> is both, and each
      half takes one line to check.
    </>, <><b style={{fontFamily:"'DM Mono',monospace",color:pal.warmT}}>2x + 1</b> è entrambe, e ogni metà si controlla in una riga.</>)}</div>
    <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(200px,100%),1fr))",
      gap:"0.5rem",marginBottom:"0.75rem"}}>
      {[
        {c:pal.warm, k:tr("never two", "mai due"),
         body:<>{tr(<>Double two different numbers and they stay different. Add one and they stay
           different. So no y ever has a second x behind it.</>, <>Raddoppia due numeri diversi e restano diversi. Aggiungi uno e restano diversi. Quindi nessuna y ha mai una seconda x dietro.</>)}</>},
        {c:pal.sage, k:tr("never none", "mai nessuna"),
         body:<>{tr(<>Name any y you like and <b style={{fontFamily:"'DM Mono',monospace"}}>(y − 1)/2</b> is
           an x that produces it. So no y is ever left without one.</>, <>Scegli una y qualsiasi e <b style={{fontFamily:"'DM Mono',monospace"}}>(y − 1)/2</b> è una x che la produce. Quindi nessuna y resta mai senza.</>)}</>},
      ].map(({c,k,body})=>(
        <div key={k} style={{borderRadius:12,padding:"0.7rem 0.85rem",
          borderLeft:`4px solid ${c}`,background:dark?`${c}10`:`${c}08`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
            letterSpacing:"0.08em",textTransform:"uppercase",color:TXT(c, dark),
            marginBottom:"0.2rem"}}>{k}</div>
          <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.6}}>{body}</div>
        </div>
      ))}
    </div>
    <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.8,marginBottom:"1.1rem"}}>{tr(<>
      Exactly one x, every time. A reverse machine asks for nothing else.
    </>, <>Esattamente una x, ogni volta. Una macchina al contrario non chiede nient'altro.</>)}</div>

    <motion.div initial={{opacity:0,x:-16}} animate={{opacity:1,x:0}} transition={{delay:0.2,duration:0.5}}
      className="kaus-cardx" style={{borderLeft:`4px solid ${pal.sage}`,background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.11)",
        borderRadius:"0 14px 14px 0",padding:"1rem 1.25rem",marginBottom:"1.1rem",
        boxShadow:dark?"0 2px 12px rgba(0,0,0,0.2)":"0 2px 12px rgba(0,0,0,0.045)"}}>
      {/* The equation is the hero, and the two closing sentences sit on a
          pill over the input box they refer to. */}
      <div style={{textAlign:"center",fontFamily:"'Fraunces',serif",fontSize:"clamp(1.75rem,7.2vw,2.3rem)",
        fontWeight:700,letterSpacing:"-0.02em",lineHeight:1.25,color:pal.warmT,marginBottom:"0.5rem"}}>
        f(x) = 2x + 1
      </div>
      {/* THE NOTATION TRAP WAS SITTING IN THE MIDDLE OF A PARAGRAPH. Reading
          f⁻¹ as a power is the one mistake this notation reliably causes, and
          it was the third sentence of four, set in the same ink at the same
          size as everything around it. It is the sentence worth stopping on,
          so it stops on its own. _TEACHING_STANDARD rule 5. */}
      <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.8,marginBottom:"0.6rem"}}>{tr(<>
        So the reverse machine is allowed to exist. It is called{" "}
        <strong style={{color:pal.sageT}}>the inverse</strong> and written{" "}
        <b style={{fontFamily:"'DM Mono',monospace",color:pal.sageT}}>f⁻¹</b>, said out loud as{" "}
        <i>f inverse</i>.
      </>, <>Quindi la macchina al contrario può esistere. Si chiama <strong style={{color:pal.sageT}}>l'inversa</strong> e si scrive <b style={{fontFamily:"'DM Mono',monospace",color:pal.sageT}}>f⁻¹</b>, che si legge <i>f inversa</i>.</>)}</div>
      <div style={{borderRadius:10,padding:"0.6rem 0.8rem",marginBottom:"0.6rem",
        border:`1.5px dashed ${pal.warm}88`,background:dark?`${pal.warm}12`:`${pal.warm}0a`,
        fontSize:"1.2rem",color:pal.ink,lineHeight:1.65}}>
        {tr(<><b style={{color:pal.warmT}}>That small −1 is not a power.</b> It is the mark for the
        machine that undoes this one, and nothing is being raised to anything.
        </>, <><b style={{color:pal.warmT}}>Quel piccolo −1 non è una potenza.</b> È il segno della macchina che disfa questa, e niente viene elevato a niente.</>)}{/* AND THE REASON IT IS THAT MARK AND NOT ANOTHER. "Not a power" tells
            the reader what to stop doing and leaves the notation looking like
            a trap somebody set. It is not one: the exponent −1 has meant the
            undoer since long before functions, and saying so turns a thing to
            memorise into a thing that follows. _TEACHING_STANDARD rule 13. */}
        {tr(<>{" "}Nor is it a cruel choice: <b style={{fontFamily:"'DM Mono',monospace"}}>3⁻¹</b>{" "}
        is already the thing that undoes multiplying by 3, since 3 × 3⁻¹ puts you back
        at 1. <b style={{color:pal.warmT}}>The −1 has always been the mark of the
        undoer.</b> Here the undoer is a machine instead of a number.
      </>, <>{" "}E non è nemmeno una scelta crudele: <b style={{fontFamily:"'DM Mono',monospace"}}>3⁻¹</b> è già la cosa che disfa la moltiplicazione per 3, visto che 3 × 3⁻¹ ti riporta a 1. <b style={{color:pal.warmT}}>Il −1 è sempre stato il segno di quello che disfa.</b> Qui chi disfa è una macchina invece di un numero.</>)}</div>
      <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.8}}>{tr(<>
        Inside it the two variables have swapped jobs, so what you choose now is a{" "}
        <b>y</b> and what comes back is the <b>x</b> behind it.
      </>, <>Dentro di lei le due variabili si sono scambiate il lavoro, quindi quello che scegli adesso è una <b>y</b> e quello che torna è la <b>x</b> dietro di lei.</>)}</div>
    </motion.div>

    {/* Reverse machine tester */}
    <motion.div initial={{opacity:0,y:10}} animate={{opacity:1,y:0}} transition={{delay:0.4,duration:0.5}}
      style={{background:dark?"#1a1510":"#faf7f2",border:`2px solid ${pal.sage}44`,
        borderRadius:16,padding:"1.1rem",marginBottom:"1rem",
        boxShadow:dark?"0 4px 18px rgba(0,0,0,0.28)":"0 4px 18px rgba(45,90,78,0.11)"}}>

      <div style={{display:"flex",alignItems:"center",justifyContent:"center",
        gap:"0.8rem",marginBottom:"0.9rem",flexWrap:"wrap"}}>
        <div style={{textAlign:"center",padding:"0.6rem 0.9rem",borderRadius:12,
          background:dark?"rgba(200,96,42,0.15)":"rgba(200,96,42,0.11)",
          border:`2px solid ${pal.warm}44`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",color:pal.warmT,marginBottom:"0.2rem"}}>
            f(x)
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",color:pal.warmT,fontWeight:700}}>
            2x + 1
          </div>
        </div>
        <div style={{fontSize:"1.7rem",color:pal.ink2}}>⟷</div>
        <div style={{textAlign:"center",padding:"0.6rem 0.9rem",borderRadius:12,
          background:dark?"rgba(45,90,78,0.15)":"rgba(45,90,78,0.11)",
          border:`2px solid ${pal.sage}44`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",color:pal.sageT,marginBottom:"0.2rem"}}>
            f⁻¹(y)
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",color:pal.sageT,fontWeight:700}}>
            ?
          </div>
        </div>
      </div>

      {/* What probing the reverse machine is for. */}

      <ActionPill dark={dark} col={pal.sage} icon="→" axis="x">{tr(<>Press a y and watch which x comes back</>, <>Premi una y e guarda quale x torna</>)}</ActionPill>

      {/* A nowrap button next to a flex:1 input cannot fit on a phone: the
          input refuses to go under its content width and the button refuses
          to shrink, so the row ran 115px past the screen. Wrapping puts the
          button on its own line instead. */}
      <div style={{display:"flex",gap:"0.45rem",marginBottom:"0.7rem",flexWrap:"wrap",
        alignItems:"center"}}>
        {/* The pill above already carries the instruction; a second label in
            different words beside the chips was two instructions for one
            press. This says what the chips ARE. */}
        {tr(<><span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
          letterSpacing:"0.1em",textTransform:"uppercase",color:pal.ink2,
          marginRight:"0.15rem"}}>y values</span></>, <><span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
          letterSpacing:"0.1em",textTransform:"uppercase",color:pal.ink2,
          marginRight:"0.15rem"}}>valori di y</span></>)}
        {Y_CHIPS.map(y=>{
          const used = tests.some(t=>t.y===y)
          return (
            <motion.button key={y} whileHover={used?{}:{y:-2,scale:1.05}}
              whileTap={used?{}:{scale:0.93}} disabled={used}
              onClick={()=>tryReverse(y)}
              style={{padding:"0.5rem 1.05rem",borderRadius:12,
                border:`2px solid ${used?pal.bdr:pal.sage}`,
                background:used?"transparent":(dark?`${pal.sage}22`:`${pal.sage}12`),
                color:TXT(used?pal.ink2:pal.sage, dark),
                fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:800,
                cursor:used?"default":"pointer",opacity:used?0.5:1}}>
              {used ? "✓ " : ""}y = {neg(y)}
            </motion.button>
          )
        })}
      </div>

      {/* THE PICTURE OF AN INVERSE IS A REFLECTION, and this slide drew
          nothing at all until it was over: the mirror frame lived at the
          bottom, inside the solved branch, behind a second toggle. On the
          one topic that IS a picture. This plate is here from the first
          paint. It shows f and the dashed diagonal straight away, and every
          y the reader sends back drops two dots: the pair on f in warm, and
          the same pair with its coordinates swapped in sage. After three
          chips the sage dots have drawn the reflection themselves, which is
          the answer to the question at the bottom of the slide, arrived at
          rather than told. */}
      <svg role="img" viewBox={`0 0 ${W} ${H}`} width="100%"
        aria-label={tr(`A numbered square frame. The line f of x equals two x plus one is drawn through it, with a faint dashed diagonal marked y equals x. ${tests.length} pair${tests.length===1?"":"s"} tested so far, each marked once on f and once with its coordinates swapped, on the opposite side of the diagonal.`, `Una griglia quadrata numerata. La retta f di x uguale a due x più uno la attraversa, con una diagonale tratteggiata tenue segnata y uguale a x. ${tests.length===1?"1 coppia provata":`${tests.length} coppie provate`} finora, ognuna segnata una volta su f e una volta con le coordinate scambiate, dall'altra parte della diagonale.`)}
        style={{display:"block",maxWidth:252,margin:"0 auto 0.75rem"}}>
        <Axes ox={cxW} oy={cyH} W={W} H={H} sx={sc} sy={sc} dark={dark} part="lines"/>
        <polyline points={diagpts} fill="none"
          stroke={dark?"#2a2620":"#ddd5c8"} strokeWidth={1.5} strokeDasharray="5,4"/>
        <polyline points={fpts.join(" ")} fill="none"
          stroke={pal.warm} strokeWidth={2.5} strokeLinecap="round"/>
        {/* THE LABEL SAT IN THE TOP RIGHT CORNER, which on this frame is
            about x = 6, and f has left the top of the box by x = 2: the
            nearest line to it was the dashed y = x mirror, on the one slide
            whose whole job is to keep f and its reflection apart. It rides
            its own line instead, on the left of it, which is the side the
            mirror is never on (f = 2x+1 is above y = x everywhere here, so
            at any height f gets there first). */}
        <text x={cxW+1.25*sc-9} y={cyH-3.5*sc+5} fontSize={15} fontFamily="DM Mono"
          fill={TXT(pal.warm, dark)} textAnchor="end" fontWeight="bold">f</text>
        {tests.map(({y,result},i)=>{
          const ax = cxW + result*sc, ay = cyH - y*sc          // the pair on f
          const bx = cxW + y*sc,      by = cyH - result*sc     // the same pair, swapped
          const inside = v => v > 6 && v < W-6
          return (
            <g key={`${y}-${i}`}>
              {/* A ring in the page colour: a warm dot sitting on the warm
                  line is invisible without one. */}
              {inside(ax) && inside(ay) && (
                <motion.circle initial={{r:0}} animate={{r:5}}
                  transition={{type:"spring",stiffness:320,damping:18}}
                  cx={ax} cy={ay} fill={pal.warm}
                  stroke={dark?"#15110b":"#fffdf8"} strokeWidth={2}/>
              )}
              {inside(bx) && inside(by) && (<>
                <line x1={ax} y1={ay} x2={bx} y2={by} stroke={pal.sage}
                  strokeWidth={1} strokeDasharray="3,3" opacity={0.55}/>
                <motion.circle initial={{r:0}} animate={{r:5}}
                  transition={{type:"spring",stiffness:320,damping:18,delay:0.12}}
                  cx={bx} cy={by} fill={pal.sage}
                  stroke={dark?"#15110b":"#fffdf8"} strokeWidth={2}/>
              </>)}
            </g>
          )
        })}
        <Axes ox={cxW} oy={cyH} W={W} H={H} sx={sc} sy={sc} dark={dark} part="labels"/>
      </svg>

      {tests.length > 0 && (
        <div style={{display:"flex",flexDirection:"column",gap:"0.3rem",marginBottom:"0.7rem"}}>
          {tests.map(({y,result},i)=>(
            <motion.div key={i} initial={{opacity:0,x:-8}} animate={{opacity:1,x:0}}
              style={{display:"flex",alignItems:"center",gap:"0.7rem",padding:"0.35rem 0.7rem",
                borderRadius:6,background:dark?"rgba(45,90,78,0.12)":"rgba(45,90,78,0.11)",
                border:`1px solid ${pal.sage}33`}}>
              {tr(<><span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",color:pal.ink2}}>
                y={neg(y)}
              </span>
              <span style={{color:pal.ink2,fontSize:"1.12rem"}}>→</span>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",
                color:pal.sageT,fontWeight:800}}>
                f⁻¹({neg(y)}) = {neg(result)}
              </span>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
                color:pal.ink2,marginLeft:"auto"}}>
                check: f({neg(result)}) = {neg(Math.round(f(result)*1e9)/1e9)} {Math.abs(f(result)-y)<1e-9?"✓":""}
              </span></>, <><span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",color:pal.ink2}}>y={neg(y)}</span><span style={{color:pal.ink2,fontSize:"1.12rem"}}>→</span><span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",
                color:pal.sageT,fontWeight:800}}>f⁻¹({neg(y)}) = {neg(result)}</span><span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
                color:pal.ink2,marginLeft:"auto"}}>verifica: f({neg(result)}) = {neg(Math.round(f(result)*1e9)/1e9)} {Math.abs(f(result)-y)<1e-9?"✓":""}</span></>)}
            </motion.div>
          ))}
        </div>
      )}

      {/* No prompt card here. The heading below already asks which formula
          matches the data, and a second card asking "See the pattern in the
          results?" would be two prompts for one decision. */}
    </motion.div>

    {/* AND IT WAS UNDER THE WAY ON. The line says what the two sends are
        for, and it was rendered after the block that carries the way on, so
        a reader who had done the work met the way on and then one more
        sentence underneath it, out of order and after the slide had already
        offered to end. It sits with the tester it is about, where it is read
        before the sending rather than after the leaving. The comment below
        is why it is always rendered and not only while it is unmet. */}
    {/* THE GOAL USED TO DISAPPEAR ON THE WAY TO BEING MET. It was rendered
        only while fewer than two had been sent, so the second send deleted
        the sentence saying what the second send was for, and a reader
        scrolling back found nothing. It stays, and says it is done. */}
    <motion.div initial={{opacity:0}} animate={{opacity:1}} transition={{delay:1.5}}
      style={{textAlign:"center",fontSize:"1.12rem",fontWeight:500,
        color:tests.length>=2?pal.ink2:pal.ink}}>
      {tests.length >= 2
        ? tr("✓ Two sent back, and the pattern is in front of you.", "✓ Due rimandate indietro, e lo schema è davanti a te.")
        : tr("Send two of them back and the pattern shows itself.", "Rimandane indietro due e lo schema si fa vedere.")}
    </motion.div>

    {/* Formula choice, appearing after 2 probes */}
    {tests.length >= 2 && !done && (
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.2}}>
        <div style={{fontSize:"1.3rem",color:pal.ink,fontWeight:700,
          marginBottom:"0.4rem",lineHeight:1.5,textAlign:"center"}}>{tr(<>
          Which formula matches these two?
        </>, <>Quale formula corrisponde a queste due?</>)}</div>
        <div style={{padding:"0.8rem 1rem",borderRadius:12,marginBottom:"0.7rem",
          background:dark?"rgba(168,137,62,0.11)":"rgba(168,137,62,0.11)",
          border:`1.5px solid ${pal.sand}44`}}>
          <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.85}}>
            <div style={{display:"flex",flexDirection:"column",gap:"0.3rem",marginBottom:"0.5rem"}}>
              <div style={{display:"flex",alignItems:"center",gap:"0.5rem",
                padding:"0.4rem 0.7rem",borderRadius:6,
                background:dark?"rgba(200,96,42,0.1)":"rgba(200,96,42,0.11)",
                border:`1px solid ${pal.warm}44`}}>
                {tr(<><span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:700,color:pal.warmT}}>f(1) = 3</span>
                <span style={{color:pal.ink2,fontSize:"1.12rem"}}>→ reverse:</span>
                <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",color:pal.sageT,fontWeight:800}}>f⁻¹(3) = 1</span></>, <><span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:700,color:pal.warmT}}>f(1) = 3</span><span style={{color:pal.ink2,fontSize:"1.12rem"}}>→ al contrario:</span><span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",color:pal.sageT,fontWeight:800}}>f⁻¹(3) = 1</span></>)}
              </div>
              <div style={{display:"flex",alignItems:"center",gap:"0.5rem",
                padding:"0.4rem 0.7rem",borderRadius:6,
                background:dark?"rgba(200,96,42,0.1)":"rgba(200,96,42,0.11)",
                border:`1px solid ${pal.warm}44`}}>
                {tr(<><span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:700,color:pal.warmT}}>f(3) = 7</span>
                <span style={{color:pal.ink2,fontSize:"1.12rem"}}>→ reverse:</span>
                <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",color:pal.sageT,fontWeight:800}}>f⁻¹(7) = 3</span></>, <><span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:700,color:pal.warmT}}>f(3) = 7</span><span style={{color:pal.ink2,fontSize:"1.12rem"}}>→ al contrario:</span><span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",color:pal.sageT,fontWeight:800}}>f⁻¹(7) = 3</span></>)}
              </div>
            </div>
            {tr(<><strong style={{color:pal.warmT}}>Isolate x</strong> in y = 2x + 1, the way you
            just did, and see which of these four falls out. If you would rather check than
            derive, use the pair above: f⁻¹(3) has to come back as 1.
          </>, <><strong style={{color:pal.warmT}}>Isola x</strong> in y = 2x + 1, come hai appena fatto, e guarda quale di queste quattro viene fuori. Se preferisci controllare invece di ricavare, usa la coppia qui sopra: f⁻¹(3) deve tornare 1.</>)}</div>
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
                    setInvReaction(randomVariant(tr(FN_CORRECT_LINES, FN_CORRECT_LINES_IT),invCorrectRef))
                    playSound("discover")
                  } else {
                    setInvGuessResult("wrong")
                    setInvReaction(randomVariant(tr(FN_WRONG_LINES, FN_WRONG_LINES_IT),invWrongRef))
                    playSound("wrong")
                    // The wrong pick and its reading stay until another option is chosen.
                  }
                }}
                style={{padding:"0.8rem 1rem",borderRadius:12,border:"none",
                  textAlign:"left",cursor:show&&invOptions&&invOptions[invPick]?.correct?"default":"pointer",
                  fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
                  fontWeight:sel?700:400,
                  background:sel?(show?(isRight?pal.sageF:"#A32D2D"):pal.warmF)
                              :dark?"rgba(255,255,255,0.06)":"rgba(0,0,0,0.04)",
                  color:TXT(sel?"#fff":pal.ink, dark),transition:"background 0.15s"}}>
                f⁻¹(x) = {label}
              </motion.button>
            )
          })}
        </div>

        {invGuessResult==="correct" && (
          <motion.div initial={{opacity:0,y:-4}} animate={{opacity:1,y:0}}
            className="kaus-cardx" style={{padding:"1rem 1.1rem",borderRadius:12,
              background:dark?"rgba(45,90,78,0.12)":"rgba(45,90,78,0.11)",
              border:`2px solid ${pal.sage}`,marginBottom:"0.6rem"}}>
            <div style={{marginBottom:"0.6rem"}}>
              <Coach mood="correct" message={invReaction || "f⁻¹(x) = (x−1)/2 ✓"} size={36} showBubble={true} autoSpeak dark={dark}/>
            </div>
            <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.85}}>{tr(<>
              f(x) = 2x+1 does two things: <strong style={{color:pal.warmT}}>multiplies by 2</strong>, then <strong style={{color:pal.warmT}}>adds 1</strong>.
              To undo it, you reverse the order and reverse each operation:
              first <strong style={{color:pal.sageT}}>subtract 1</strong>, then <strong style={{color:pal.sageT}}>divide by 2</strong>.
              No formula to memorise: undo each step, backwards.
            </>, <>f(x) = 2x+1 fa due cose: <strong style={{color:pal.warmT}}>moltiplica per 2</strong>, poi <strong style={{color:pal.warmT}}>aggiunge 1</strong>. Per disfarla inverti l'ordine e inverti ogni operazione: prima <strong style={{color:pal.sageT}}>sottrai 1</strong>, poi <strong style={{color:pal.sageT}}>dividi per 2</strong>. Nessuna formula da memorizzare: disfa ogni passo, all'indietro.</>)}</div>
            <div style={{marginTop:"0.7rem",display:"flex",gap:"0.6rem",
              alignItems:"center",flexWrap:"wrap"}}>
              {tr(<><span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",color:pal.ink2}}>verify:</span></>, <><span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",color:pal.ink2}}>verifica:</span></>)}
              {[1,3,5].map(xv=>(
                <span key={xv} style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,
                  color:pal.sageT}}>
                  f⁻¹(f({neg(xv)})) = f⁻¹({neg(2*xv+1)}) = {neg(xv)} ✓
                </span>
              ))}
            </div>
          </motion.div>
        )}

        {invGuessResult==="wrong" && (
          <div style={{marginTop:"0.3rem"}}>
            <div style={{marginBottom:"0.55rem"}}><Coach mood="wrong" message={invReaction} size={36} showBubble={true} autoSpeak dark={dark}/></div>
            {invPick!==null && invOptions[invPick].note && (
              <div style={{marginBottom:"0.55rem"}}>
                <WrongNote dark={dark}>{invOptions[invPick].note}</WrongNote>
              </div>
            )}
            <div style={{fontSize:"1.2rem",color:TXT("#A32D2D", dark),lineHeight:1.6}}>{tr(<>
              f(1)=3, so f⁻¹(3) should give back 1. Which formula does that?
            </>, <>f(1)=3, quindi f⁻¹(3) deve restituire 1. Quale formula lo fa?</>)}</div>
          </div>
        )}
      </motion.div>
    )}

    {/* After finding inverse: verify + graph */}
    {done && (
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}>
        <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.9rem",
          background:dark?"rgba(45,90,78,0.12)":"rgba(45,90,78,0.11)",
          border:`2px solid ${pal.sage}`}}>
          <div style={{textAlign:"center",fontFamily:"'Fraunces',serif",fontSize:"clamp(1.75rem,7.2vw,2.3rem)",
            letterSpacing:"-0.02em",color:pal.sageT,fontWeight:800,lineHeight:1.25,marginBottom:"0.35rem"}}>
            f⁻¹(x) = (x−1)/2
          </div>
          <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.7}}>{tr(<>
            Pick any x, apply f, then f⁻¹, and you land back where you started. Every time.
          </>, <>Scegli una x qualsiasi, applica f, poi f⁻¹, e torni al punto di partenza. Ogni volta.</>)}</div>
        </div>

        {/* WHAT STOOD HERE: a card defining the inverse as "whatever machine
            closes the round trip" with f⁻¹(f(x)) = x and f(f⁻¹(y)) = y, a
            "how to build one" that taught undoing each step in reverse order
            with the socks-and-shoes image, a repeat of the existence
            condition, the √9 story, and a reach line about logarithms.
            Simone: "tutta questa roba e inutile, e invece sul how to build
            it, l'hai reso complicatissimo, devi solo dire che dalla forma
            classica della funzione in cui si ha la y isolata in funzione
            della x, si devono invertire le posizioni e isolare la x
            stavolta, quindi fare proprio l'inverso, e cosi la si ottiene."
            He is right, and his method is also the one that generalises:
            undoing step by step works on a chain of operations and stops
            working the moment x appears twice, whereas isolating x is just
            algebra and always applies. */}
        <div className="kaus-cardx" style={{borderRadius:16,padding:"1rem 1.1rem",
          marginBottom:"1.1rem",border:`2px solid ${pal.sage}`,
          background:dark?`${pal.sage}12`:`${pal.sage}09`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
            letterSpacing:"0.1em",textTransform:"uppercase",color:TXT(pal.sage, dark),
            marginBottom:"0.4rem"}}>{tr(<>How you actually build one</>, <>Come se ne costruisce davvero una</>)}</div>
          <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.8}}>{tr(<>
            A function is normally written with the y on its own and the x buried inside:{" "}
            <b style={{fontFamily:"'DM Mono',monospace"}}>y = 2x + 1</b>. The inverse is that
            same relationship with the two jobs swapped, so do exactly that.{" "}
            <b style={{color:TXT(pal.sage, dark)}}>Isolate the x instead.</b></>, <>Di solito una funzione si scrive con la y da sola e la x sepolta dentro: <b style={{fontFamily:"'DM Mono',monospace"}}>y = 2x + 1</b>. L'inversa è quella stessa relazione con i due ruoli scambiati, quindi fai esattamente questo. <b style={{color:TXT(pal.sage, dark)}}>Isola invece la x.</b></>)}
          </div>
          <div style={{display:"flex",flexDirection:"column",gap:"0.3rem",margin:"0.8rem 0 0.2rem"}}>
            {["y = 2x + 1","y − 1 = 2x","(y − 1) / 2 = x"].map((line,li)=>(
              <div key={line} style={{display:"flex",alignItems:"center",gap:"0.6rem",
                padding:"0.5rem 0.8rem",borderRadius:10,
                border:`2px solid ${li===2?pal.sage:pal.bdr}`,
                background:li===2?(dark?`${pal.sage}1e`:`${pal.sage}0e`)
                                 :(dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.028)")}}>
                <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.4rem",fontWeight:800,
                  color:li===2?TXT(pal.sage, dark):pal.ink}}>{line}</span>
              </div>
            ))}
          </div>
          <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.8,marginTop:"0.7rem"}}>{tr(<>
            And there it is. Hand that last line a y and it gives back the x it came from, which
            is the one job{" "}
            <b style={{fontFamily:"'DM Mono',monospace",color:pal.sageT}}>f⁻¹</b> exists for. No new
            technique, no rule to remember: the same algebra you have always used, pointed at
            the other letter.
          </>, <>Ed eccola. Dai a quell'ultima riga una y e ti restituisce la x da cui veniva, che è l'unico lavoro per cui esiste <b style={{fontFamily:"'DM Mono',monospace",color:pal.sageT}}>f⁻¹</b>. Nessuna tecnica nuova, nessuna regola da ricordare: la stessa algebra di sempre, puntata sull'altra lettera.</>)}</div>
        </div>

        {/* A WHOLE SECOND HALF STOOD HERE: a slider that walked x through f
            and then through f⁻¹ to land back on x, a live f⁻¹(f(3)) = 3
            strip, the two curves drawn together, and a question asking which
            line they are mirrored across. Simone: "non mi piace, mi sembra
            inutile ed e solo ridondante, toglila." He is right. The reader
            has just built the inverse by isolating x, which is the thing
            this slide is for, and watching a number go out and come back
            says the same thing a third time. The mirror in y = x is a fact
            about the picture rather than about the function, and it was
            costing a question and nine hundred pixels. */}
        <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
          <SlideVerdict dark={dark}/>
          <LevelBadge dark={dark} label={tr("isolate x, and you have f⁻¹", "isola x, e hai f⁻¹")}/>
          <Next dark={dark} onClick={next} label={tr("Push one of them around →", "Spingine una in giro →")}/>
        </motion.div>

      </motion.div>
    )}

  </>
}

function Fn_S5({next, dark}) {
  const figRef = useRef(null), figK = useFigK(figRef)
  const tally = useSlideTallies()
  const pal = P(dark)
  // h OPENS AT ITS NEUTRAL VALUE, and every lever on this slide now does.
  // Starting it at 1 was meant to pull the solid curve off the x² ghost
  // so that both could be seen, but it pulled a lever on the reader’s
  // behalf: the vertex opened at (1, 0), the headline read 1(x−1)²+0, and
  // both of those say "moves left/right", which is the answer the question
  // below asks for. At rest the curve IS x²; the ghost coming out from under
  // it is what the first drag buys.
  const [h, setH] = useState(0)
  const [k, setK] = useState(0)
  const [a, setA] = useState(1)
  const [discovered, setDiscovered] = useState(new Set())
  const [ans, setAns] = useState(null)
  const [paramReaction, setParamReaction] = useState({h:"",k:"",a:""})
  const [paramOk, setParamOk] = useState({h:null,k:null,a:null})
  const [paramPick, setParamPick] = useState({h:null,k:null,a:null})
  // Every question on this slide aliases ONE shared anti-repeat pair, so two
  // adjacent questions cannot land on the same reaction line. A pair per
  // question only ever stops one question repeating itself, never two
  // siblings colliding by chance.
  const correctMsgRef = useRef(-1)
  const wrongMsgRef = useRef(-1)
  const [reaction, setReaction] = useState("")
  const mcqCorrectRef = correctMsgRef
  const mcqWrongRef = wrongMsgRef
  // The hand-over from the "inside acts backwards" panel to its test.

  useEffect(()=>{ return piPresence("reading", 5000) },[])

  const ok = ans === 1
  const deal = useDeal(4)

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

  const EFFECTS={h:tr("moves left/right", "sposta a sinistra/destra"),k:tr("moves up/down", "sposta su/giù"),a:tr("stretches or flips", "allunga o capovolge")}
  const EFFECT_OPTS=[EFFECTS.h, EFFECTS.k, EFFECTS.a]
  // Six wrong combinations, six different things to say. The shared pool line
  // above the note can only ask; what names the slip is written per lever and
  // per wrong effect, keyed [the lever being asked about][the effect picked].
  const PARAM_NOTES={
    h:{ k:tr("The vertex travelled sideways, not up. h sits INSIDE the bracket, right next to the x, so it acts on the input before the squaring ever happens. Up and down is the one added outside.", "Il vertice è andato di lato, non in alto. h sta DENTRO la parentesi, proprio accanto alla x, quindi agisce sull'ingresso prima che avvenga il quadrato. Su e giù è quello aggiunto fuori."),
        a:tr("The width never changed while you dragged it. A stretch shows as the arms closing in or opening out, and both arms stayed exactly as wide apart as they were.", "La larghezza non è cambiata mentre trascinavi. Un allungamento si vede come i bracci che si stringono o si aprono, e tutti e due i bracci sono rimasti distanti esattamente quanto prima.") },
    k:{ h:tr("The vertex went straight up and down. k is added AFTER the squaring, so it lifts every point by the same amount and no input is touched at all.", "Il vertice è andato dritto su e giù. k si aggiunge DOPO il quadrato, quindi alza ogni punto della stessa quantità e non tocca nessun ingresso."),
        a:tr("Adding the same number to every output cannot change the shape, because the gaps between the outputs stay exactly what they were. Only their common height moved.", "Aggiungere lo stesso numero a ogni uscita non può cambiare la forma, perché gli spazi tra le uscite restano esattamente quelli di prima. Si è mossa solo la loro altezza comune.") },
    a:{ h:tr("The vertex stayed where it was while the arms moved. a multiplies the output, so it scales the heights rather than shifting any input sideways.", "Il vertice è rimasto dov'era mentre i bracci si muovevano. a moltiplica l'uscita, quindi scala le altezze invece di spostare di lato un ingresso."),
        k:tr("Multiplying leaves zero at zero, so the lowest point does not travel. What changes is how fast the curve climbs away from it.", "Moltiplicare lascia lo zero a zero, quindi il punto più basso non si sposta. Quello che cambia è quanto in fretta la curva si allontana salendo.") },
  }
  const PARAM_KEY={[EFFECTS.h]:"h",[EFFECTS.k]:"k",[EFFECTS.a]:"a"}
  const effDeal = useDeal(3)

  function predict(param, guess) {
    const correct = guess===EFFECTS[param]
    playSound(correct?"discover":"wrong")
    setParamOk(p=>({...p,[param]:correct}))
    // Which effect was picked, so the note below can answer THAT reading
    // rather than wrong-in-general.
    setParamPick(p=>({...p,[param]:PARAM_KEY[guess]}))
    setParamReaction(p=>({...p,[param]: correct
      ? randomVariant(tr(FN_CORRECT_LINES, FN_CORRECT_LINES_IT), correctMsgRef)
      : randomVariant(tr(FN_WRONG_LINES, FN_WRONG_LINES_IT), wrongMsgRef)}))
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
  // The question after the summary is asked for, not delivered with it.
  const [asked, setAsked] = useState(false)

  return <>
    {/* THE HOOK USED TO BE THE PARAGRAPH BELOW IT, IN THE SAME WORDS: two
        levers behave, one does not. The paragraph is the better telling,
        because it carries the thread from the last slide and ends on the
        instruction, so the one line nobody can skip now spends itself on
        the move instead of on the verdict. */}
    <SlideIntro dark={dark} beats={[
      { mood:"exploring", eyebrow:"Coach Pi",
        text:tr("Move one lever at a time and watch which letter in the equation answers.", "Muovi una leva alla volta e guarda quale lettera dell'equazione risponde.") },
    ]}/>
    <motion.div initial={{opacity:0,y:-6}} animate={{opacity:1,y:0}} transition={{duration:0.4}}>
      {/* The title asks the question the three levers answer. A stage
          direction followed by a promise to explain later teaches nothing,
          and the instruction is already a pill on the sliders themselves. */}
      <SectionTitle dark={dark} eyebrow={tr("Transformations", "Trasformazioni")} accent={pal.warm}>{tr(<>Which lever moves it, which lifts it, which reshapes it?</>, <>Quale leva la sposta, quale la alza, quale la rimodella?</>)}</SectionTitle>
      {/* THE THREAD. A chapter is one argument, not nine topics sharing a
          folder: every slide opens by picking up what the last one left in
          the reader's hands. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
        fontWeight:400,color:pal.ink,lineHeight:1.8,marginTop:"0.75rem",marginBottom:"0.95rem"}}>{tr(<>
        Whether a machine could be run backwards turned on the shape of its curve and nothing
        else. So it is worth knowing what you are allowed to do to a shape. Take a parabola and
        start pushing it about: shove it as hard as you like and it slides, it lifts, it gets
        wider and narrower, and it never once stops being a parabola. There are three levers on
        it below, one job each. Two of them do exactly what you would expect. Go and find the
        one that does not.
      </>, <>Se una macchina potesse girare al contrario dipendeva dalla forma della sua curva e da nient'altro. Quindi vale la pena sapere che cosa ti è permesso fare a una forma. Prendi una parabola e comincia a spingerla in giro: spingila forte quanto vuoi e scivola, si alza, diventa più larga e più stretta, e non smette mai di essere una parabola. Qui sotto ci sono tre leve, ognuna con un compito. Due fanno esattamente quello che ti aspetteresti. Vai a trovare quella che non lo fa.</>)}</div>
    </motion.div>

    <motion.div initial={{opacity:0,x:-16}} animate={{opacity:1,x:0}} transition={{delay:0.2,duration:0.5}}
      className="kaus-cardx" style={{borderLeft:`4px solid ${pal.warm}`,background:dark?"rgba(200,96,42,0.1)":"rgba(200,96,42,0.11)",
        borderRadius:"0 14px 14px 0",padding:"1rem 1.25rem",marginBottom:"1.1rem",
        boxShadow:dark?"0 2px 12px rgba(0,0,0,0.2)":"0 2px 12px rgba(0,0,0,0.045)"}}>
      {/* The equation is the hero, the instruction is a pill on the levers
          themselves, and the one real sentence stays; the rest were stage
          directions. */}
      <div style={{textAlign:"center",fontFamily:"'Fraunces',serif",fontSize:"clamp(1.75rem,7.2vw,2.3rem)",
        fontWeight:700,letterSpacing:"-0.02em",lineHeight:1.25,color:pal.ink,marginBottom:"0.45rem"}}>
        f(x) = <span style={{color:pal.sandT}}>a</span>(x−<span style={{color:pal.warmT}}>h</span>)²+<span style={{color:pal.sageT}}>k</span>
      </div>
      <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75,textAlign:"center"}}>{tr(<>
        Three levers. Each one does exactly one thing to the shape.
      </>, <>Tre leve. Ognuna fa esattamente una cosa alla forma.</>)}</div>
    </motion.div>

    {/* What the three levers are for. The claim they really share is that
        none of them can stop it being a parabola: "without ever changing its
        shape" is exactly what the a lever does change, and the slide’s own
        locked label for a reads "stretches or flips". */}

    {/* Graph + sliders */}
    <div style={{background:dark?"#1a1510":"#faf7f2",borderRadius:16,
      padding:"1rem",marginBottom:"0.8rem",border:`1.5px solid ${pal.bdr}`,
      boxShadow:dark?"0 3px 14px rgba(0,0,0,0.22)":"0 3px 14px rgba(0,0,0,0.05)"}}>
      <div style={{textAlign:"center",fontFamily:"'Fraunces',serif",fontSize:"clamp(1.75rem,7.2vw,2.3rem)",
        fontWeight:700,letterSpacing:"-0.02em",lineHeight:1.25,color:pal.ink,marginBottom:"0.7rem"}}>
        {/* THE SIGN BELONGS TO THE NUMBER, not to the template around it.
            Written as a(x−h)²+k with h and k dropped in raw, a negative h
            printed "(x−−3)" and a negative k printed ")²-3": a double sign
            where the reader should see a plus, and a hyphen beside the real
            minus in the same line. Each number carries its own sign now, in
            its own colour, which is how the hero equation in the quadratic
            chapter is already built. */}
        <motion.span key={`a${a}`} initial={{scale:1.3}} animate={{scale:1}}
          transition={{type:"spring",stiffness:420,damping:17}}
          style={{display:"inline-block",color:pal.sandT,fontWeight:800}}>{neg(a)}</motion.span>
        (x{" "}
        <motion.span key={`h${h}`} initial={{scale:1.3}} animate={{scale:1}}
          transition={{type:"spring",stiffness:420,damping:17}}
          style={{display:"inline-block",color:pal.warmT,fontWeight:800}}>{h>=0?`− ${h}`:`+ ${Math.abs(h)}`}</motion.span>
        )²{" "}
        <motion.span key={`k${k}`} initial={{scale:1.3}} animate={{scale:1}}
          transition={{type:"spring",stiffness:420,damping:17}}
          style={{display:"inline-block",color:pal.sageT,fontWeight:800}}>{k>=0?`+ ${k}`:`− ${Math.abs(k)}`}</motion.span>
      </div>
      {/* STAYS, MARKED SPENT. A pill that disappears the moment it is
          obeyed takes the only statement of what the controls are for with
          it, and a reader coming back up the page finds nothing. */}
      {(hMoved||kMoved||aMoved) ? (
        <ActionPill dark={dark} col={pal.sage} icon="✓" axis="x">{tr(<>Levers in your hands</>, <>Le leve in mano a te</>)}</ActionPill>
      ) : (
        <ActionPill dark={dark} col={pal.warm} icon="↔" axis="x">{tr(<>Drag a lever</>, <>Trascina una leva</>)}</ActionPill>
      )}

      {/* a, h, k, the order they are read in a(x−h)²+k directly above.
          They used to be listed h, k, a, so the live formula and the row of
          levers driving it disagreed about which lever was which. */}
      {[
        // Half steps: at whole numbers every reachable |a| is 1 or more, so
        // the "stretches" half of this lever’s own label never happened.
        {param:"a",val:a,set:setA,min:-2,max:3,step:0.5,col:pal.sand},
        {param:"h",val:h,set:setH,min:-3,max:3,col:pal.warm},
        {param:"k",val:k,set:setK,min:-3,max:3,col:pal.sage},
      ].map(({param,val,set,min,max,step=1,col})=>{
        const isFound = discovered.has(param)
        return (
        <div key={param} style={{marginBottom:"0.7rem",display:"flex",alignItems:"center",gap:"0.7rem",
          flexWrap:"wrap",
          padding:"0.35rem 0.5rem",borderRadius:12,
          background:isFound?(dark?`${col}16`:`${col}0a`):"transparent",
          transition:"background 0.4s"}}>
          <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",color:TXT(col, dark),fontWeight:800,minWidth:22}}>
            {param}
          </span>
          <div className="kaus-lever-track" style={{flex:1}}>
            <DragSlider dark={dark} value={val} min={min} max={max} step={step} color={col}
              ariaLabel={tr(`the parameter ${param}`, `il parametro ${param}`)} valueText={`${param} = ${val}`}
              onChange={v=>{set(v);playSound("tick")}}/>
          </div>
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.5rem",fontWeight:800,color:TXT(col, dark),minWidth:28,textAlign:"right"}}>
            {neg(val)}
          </span>
          <motion.span className="kaus-lever-note" key={isFound?`${param}-found`:`${param}-locked`}
            initial={isFound?{scale:0.5,opacity:0}:false}
            animate={{scale:1,opacity:1}}
            transition={{type:"spring",stiffness:420,damping:15}}
            style={{fontFamily:"'DM Mono',monospace",fontSize:isFound?"0.92rem":"0.92rem",
              fontWeight:isFound?800:600,textAlign:"center",minWidth:112,flexShrink:0,
              color:TXT(isFound?"#fff":pal.ink2, dark),
              padding:isFound?"0.22rem 0.55rem":0,borderRadius:20,
              background:isFound?col:"transparent"}}>
            {isFound?`✓ ${EFFECTS[param]}`:"🔒 ???"}
          </motion.span>
        </div>
      )})}

      {/* Three levers, one curve. The reader hears which lever they moved
          and to what from the control; what they cannot hear is the thing
          the slide is about, which is that h and k only CARRY the curve
          while a is the only one that changes its shape. The description
          therefore names the position first, as an address, and the shape
          second, as the one property an address cannot touch. */}
      <svg ref={figRef} role="img" aria-label={tr(`A parabola on a numbered plane, its turning point at ${say(h,0)}, ${say(k,0)}, ${
          a === 0 ? "flattened completely into a horizontal line, no longer a parabola at all" : a === 1 ? "the same shape it started as" : a === -1 ? "turned upside down, the same width it started as"
          : `${a < 0 ? "turned upside down and " : ""}${Math.abs(a) > 1 ? "pinched narrower" : "opened out wider"}`
        }.`, `Una parabola su un piano numerato, con il vertice in ${say(h,0)}, ${say(k,0)}, ${a === 0 ? "schiacciata del tutto in una retta orizzontale, non più una parabola" : a === 1 ? "la stessa forma da cui è partita" : a === -1 ? "capovolta, con la stessa larghezza da cui è partita"
          : `${a < 0 ? "capovolta e " : ""}${Math.abs(a) > 1 ? "resa più stretta" : "allargata"}`}.`)}
        viewBox={`0 0 ${W} ${H}`} width="100%" style={{display:"block",maxWidth:440,margin:"0 auto"}}>
        {/* THE REFERENCE CURVE IS A WIDE PALE BAND, NOT A HAIRLINE DASH. At
            rest a = 1, h = 0 and k = 0, so the solid curve IS x² and a dashed
            hairline on exactly the same path disappears underneath it: the
            legend then names a curve that cannot be seen and the figure
            promises a comparison while showing one line. Wider and paler
            under the solid stroke it reads as a halo while the two coincide,
            and the first drag leaves it behind. It goes on before the rules,
            so a 9-unit band cannot rub out the axis it crosses. */}
        <polyline points={ghost.join(" ")} fill="none" stroke={dark?"#3a332b":"#ddd5c8"} strokeWidth={9} strokeLinecap="round"/>
        {/* h and k are a position on the plane, so the plane is numbered. y
            is plotted at 0.5 of the x scale and the y ticks are told that
            scale, otherwise the vertex would read as the wrong k. */}
        <Axes ox={cx} oy={cy} W={W} H={H} sx={sc} sy={sc*0.5} dark={dark} part="lines"/>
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
        {/* The legend names the band, which is what the eye can find, and no
            longer a dash pattern the reference curve has stopped using. */}
        {/* AND IT SAT ON THE BAND IT NAMES. At the top left the ghost
            parabola is climbing out of the frame, so the legend had a
            nine-unit grey stroke drawn through its own words. The band
            only ever occupies the two upper corners, since it is y = x²
            about the middle, so the bottom left is clear at every width. */}
        <text x={6} y={H-8} fontSize={figPx(12.2, figK, 13)} fontFamily="DM Mono" fontWeight="bold" fill={dark?"#5a5048":"#726e69"}>{tr("pale band = x²", "banda chiara = x²")}</text>
        {/* The numbers go on last: an SVG has no z-index, so drawn
            where the axes are they end up under the curve. */}
        <Axes ox={cx} oy={cy} W={W} H={H} sx={sc} sy={sc*0.5} dark={dark} part="labels"/>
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
        {/* The ask is in the present tense and claims nothing about what the
            reader has done. "You moved h. What did it do?" was a report, and
            a report is wrong for anyone who arrived here with the lever
            already off zero, or who nudged a different one. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:600,color:pal.ink,marginBottom:"0.45rem"}}>{tr(<>
          What does <strong style={{color:TXT({h:pal.warmT,k:pal.sageT,a:pal.sandT}[param], dark)}}>{param}</strong> do to the curve?
          </>, <>Che cosa fa <strong style={{color:TXT({h:pal.warmT,k:pal.sageT,a:pal.sandT}[param], dark)}}>{param}</strong> alla curva?</>)}{discovered.size < 2 && <span style={{fontSize:"1.12rem",color:pal.ink2,marginLeft:"0.4rem"}}>
            {tr(<>({2-discovered.size} more lever{discovered.size===1?"":"s"} to explore)</>, discovered.size===1 ? <>(ancora 1 leva da esplorare)</> : <>(ancora {2-discovered.size} leve da esplorare)</>)}
          </span>}
        </div>
        <div style={{display:"flex",gap:"0.4rem",flexWrap:"wrap"}}>
          {/* Dealt: rendered in source order the correct button is 1 for h,
              2 for k and 3 for a, so getting the first one right hands the
              reader a positional rule for the other two. */}
          {effDeal.map(i=>EFFECT_OPTS[i]).map(opt=>(
            <motion.button key={opt} whileHover={{scale:1.05,y:-1,borderColor:pal.warm}} whileTap={{scale:0.94}}
              onClick={()=>predict(param,opt)}
              style={{padding:"0.45rem 0.9rem",borderRadius:6,border:`1.5px solid ${pal.bdr}`,
                background:dark?"rgba(255,255,255,0.05)":"rgba(0,0,0,0.04)",
                color:pal.ink,fontSize:"1.2rem",cursor:"pointer",transition:"border-color 0.15s"}}>
              {opt}
            </motion.button>
          ))}
        </div>
        {paramReaction[param] && (
          <motion.div initial={{opacity:0,y:4}} animate={{opacity:1,y:0}}
            style={{marginTop:"0.6rem",
              padding:"0.5rem 0.7rem",borderRadius:9,
              background:paramOk[param]?"rgba(45,90,78,0.1)":"rgba(163,45,45,0.11)"}}>
            <Coach mood={paramOk[param]?"correct":"wrong"} message={paramReaction[param]} size={36} showBubble={true} autoSpeak dark={dark}/>
            {paramOk[param]===false && paramPick[param] && PARAM_NOTES[param][paramPick[param]] && (
              <div style={{marginTop:"0.5rem"}}>
                <WrongNote dark={dark}>{PARAM_NOTES[param][paramPick[param]]}</WrongNote>
              </div>
            )}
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
            the table keeps all four rows, the per-lever recap is the table’s
            own third column instead of a repeat of it, and the two claims are
            a lead line and a closing line with their load-bearing words
            marked. */}
        <div className="kaus-cardx" style={{padding:"1rem 1.1rem",borderRadius:12,marginBottom:"0.9rem",
          background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.11)",
          border:`1.5px solid ${pal.sage}44`}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:700,
            color:pal.ink,lineHeight:1.45,marginBottom:"0.7rem"}}>{tr(<>
            What you were pulling on is called a{" "}
            <span style={{color:pal.sageT}}>transformation</span>: it moves a curve without
            changing what kind of curve it is.
          </>, <>Quello che stavi tirando si chiama <span style={{color:pal.sageT}}>trasformazione</span>: sposta una curva senza cambiare che tipo di curva è.</>)}</div>
          {/* A FOURTH ROW STOOD HERE, f(b·x), squeezing the curve sideways by
              1/b. There is no b lever on this slide, so the reader was handed
              a transformation they had never touched, in the one place where
              everything else on the list is something they had just done with
              their own hand. The three rows also said "translates
              horizontally" and "translates vertically", which is the word a
              textbook uses for the thing the reader has been watching. */}
          <div style={{display:"flex",flexDirection:"column",gap:"0.35rem",marginBottom:"0.75rem"}}>
            {[
              {k:"h", formula:"f(x−h)", does:tr("slides it sideways", "la fa scivolare di lato"), c:pal.warm},
              {k:"k", formula:"f(x)+k", does:tr("lifts it or drops it", "la alza o la abbassa"), c:pal.sage},
              {k:"a", formula:"a·f(x)", does:tr("stretches it tall or squashes it flat, and turns it upside down when a is negative", "la allunga in altezza o la schiaccia, e la capovolge quando a è negativo"), c:pal.sand},
            ].map(({k,formula,does,c})=>(
              <div key={k} style={{display:"flex",alignItems:"center",gap:"0.75rem",
                padding:"0.5rem 0.8rem",borderRadius:9,
                background:dark?`${c}14`:`${c}09`,border:`1.5px solid ${c}55`}}>
                <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",fontWeight:800,
                  color:TXT(c, dark),width:22,flexShrink:0}}>{k}</span>
                <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",fontWeight:700,
                  color:TXT(c, dark),width:96,flexShrink:0}}>{formula}</span>
                <span style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.5}}>{does}</span>
              </div>
            ))}
          </div>
          <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.7}}>{tr(<>
            Any function at all can be shifted, stretched or flipped like this, which is why the
            parabola in a physics problem, in an economics model and on an engineering drawing
            all look so alike. They are not similar curves.{" "}
            <b style={{color:pal.sageT}}>They are the same x², wearing different numbers.</b></>, <>Qualunque funzione si può traslare, allungare o capovolgere così, ed è per questo che la parabola di un problema di fisica, quella di un modello economico e quella di un disegno tecnico si somigliano tanto. Non sono curve simili. <b style={{color:pal.sageT}}>Sono la stessa x², con addosso numeri diversi.</b></>)}
          </div>
        </div>

        {/* Calling h’s behaviour "counterintuitive" is an admission rather
            than an explanation, and it guarantees the reader re-derives it
            wrong under pressure later. It is not counterintuitive once you
            ask what the machine receives: to hand f the same input after
            subtracting h, you have to feed in a LARGER x, so every feature
            moves right. That single question also covers the general rule,
            outside acts on outputs and behaves, inside acts on inputs and
            inverts, which is the thing worth carrying past this one
            parabola. */}
        <KeyIdea dark={dark} col={pal.warm} kicker={tr("Inside acts backwards, and here is why", "Dentro agisce al contrario, ed ecco perché")}
          >{tr(<>
          The way through this is to ask what the machine{" "}
          <span style={{color:pal.warmT}}>actually receives</span>, instead of reading the sign
          you wrote.
          </>, <>Il modo per venirne a capo è chiedersi che cosa <span style={{color:pal.warmT}}>riceve davvero</span> la macchina, invece di leggere il segno che hai scritto.</>)}{/* A PARAGRAPH STOOD HERE walking through f(x−h) from the
              machine's point of view. Simone: "e solo un'aggiunta inutile e
              poi e troppo lungo il blocco." The two cards below say the same
              thing in a form that can be taken in at a glance. */}
          <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(215px, 100%), 1fr))",gap:"0.5rem"}}>
            {[
              {c:pal.sage, head:tr("Outside the brackets", "Fuori dalle parentesi"), eg:"f(x) + k,  a·f(x)",
                body:<>{tr(<>Acts on what comes out, so it behaves exactly as written. Plus 2 really does mean up 2.</>, <>Agisce su quello che esce, quindi si comporta esattamente come è scritto. Più 2 vuol dire davvero su di 2.</>)}</>},
              {c:pal.warm, head:tr("Inside the brackets", "Dentro le parentesi"), eg:"f(x − h)",
                body:<>{tr(<>Acts on what goes in, so it <b style={{color:pal.warmT}}>runs backwards</b>. Minus h moves the curve h to the right, which is the opposite of what the sign looks like.</>, <>Agisce su quello che entra, quindi <b style={{color:pal.warmT}}>va al contrario</b>. Meno h sposta la curva di h verso destra, che è l'opposto di quello che sembra dire il segno.</>)}</>},
            ].map(({c,head,eg,body})=>(
              <div key={head} style={{borderRadius:12,padding:"0.72rem 0.85rem",
                border:`2px solid ${c}`,background:dark?`${c}14`:`${c}09`}}>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
                  letterSpacing:"0.07em",textTransform:"uppercase",color:TXT(c, dark)}}>{head}</div>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:800,
                  color:TXT(c, dark),margin:"0.15rem 0 0.3rem"}}>{eg}</div>
                <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.6}}>{body}</div>
              </div>
            ))}
          </div>
        </KeyIdea>

        {/* The label names the subject and the prompt marks the setting and
            the asked-for thing. No sub-line hands over the method; the hint
            carries it. */}
        {/* ONE THING AT A TIME. Finding the third lever used to put this
            summary and the question that catches everyone on screen in the
            same instant, so the card naming what the reader had just
            discovered was read with a question already waiting underneath
            it. The question is asked for. */}
        <ContinueButton dark={dark} done={asked} onClick={()=>setAsked(true)}
          color={pal.warm} label={tr("The lever that catches everyone", "La leva che frega tutti")}/>

        {asked&&<Arena dark={dark} col={pal.warm}>
        {/* `trap`: option A is x = −2, the minus in the bracket read straight
            off. The coachTip gives the reason the sign is not a direction
            rather than pointing at that option and calling it popular. */}
        {/* The tip names the trap and stops there. A second sentence telling
            the reader to solve the bracket would be the hint, in the hint’s
            own words, sitting above the hint button. */}
        <QCard dark={dark} col={pal.warm}>{tr(<>
          The lever that catches everyone. Set{" "}
          <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontSize:"1.5rem",fontWeight:800,color:pal.warmT}}>h = 2</span>,
          so the curve is{" "}
          <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontSize:"1.5rem",fontWeight:800,color:pal.ink}}>(x−2)²</span>.
          <br/>
          <b style={{color:pal.warmT}}>Where does the vertex, the lowest point of the curve, land?</b></>, <>La leva che frega tutti. Metti <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontSize:"1.5rem",fontWeight:800,color:pal.warmT}}>h = 2</span>, così la curva è <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontSize:"1.5rem",fontWeight:800,color:pal.ink}}>(x−2)²</span>.<br/><b style={{color:pal.warmT}}>Dove finisce il vertice, il punto più basso della curva?</b></>)}
        </QCard>
        <OptGrid>{deal.map((o,p)=>{
          const opt=["x = −2","x = 2","x = 0","x = 4"][o]; const sel=ans===o,right=o===1
          return <OptBtn key={o} dark={dark} i={p}
            mark={sel?(right?"correct":"wrong"):null}
            dim={ok&&!sel}
            shake={sel&&!right}
            disabled={ok}
            onClick={()=>{if(ok)return
              tally.mark("mcq", right)
              if(right){setAns(o);playSound("correct");setReaction(randomVariant(tr(FN_CORRECT_LINES, FN_CORRECT_LINES_IT),mcqCorrectRef))}
              else{playSound("wrong");setAns(o);setReaction(randomVariant(tr(FN_WRONG_LINES, FN_WRONG_LINES_IT),mcqWrongRef))}}}>
            {opt}
          </OptBtn>
        })}</OptGrid>
        <HintButton dark={dark} accent={pal.warm} onOpen={()=>tally.hint("mcq")} hint={[
          <>{tr(<>The sign inside the bracket is not a direction of travel. It catches everybody once.</>, <>Il segno dentro la parentesi non è una direzione di marcia. Frega tutti una volta.</>)}</>,
          <>{tr(<>A square sits at its lowest exactly where it is <strong>zero</strong>, and a square is zero only when the thing inside it is.</>, <>Un quadrato sta al minimo esattamente dove vale <strong>zero</strong>, e un quadrato è zero solo quando lo è quello che ha dentro.</>)}</>,
          <>{tr(<>So solve the bracket rather than reading a direction off the sign in front of the 2.</>, <>Quindi risolvi la parentesi invece di leggere una direzione dal segno davanti al 2.</>)}</>,
        ]}/>
        {ans!==null&&<motion.div initial={{opacity:0,y:ok?-4:4}} animate={{opacity:1,y:0}}
          className="kaus-ansx kaus-cardx" style={{marginTop:"1rem",padding:"1.05rem 1.2rem",borderRadius:12,
            background:ok?"rgba(45,90,78,0.12)":"rgba(163,45,45,0.1)",
            border:`2px solid ${ok?pal.sage:"#A32D2D"}`,
            display:"flex",flexDirection:"column",gap:"0.7rem",
            boxShadow:ok?"0 6px 22px rgba(45,90,78,0.18)":"0 6px 22px rgba(163,45,45,0.15)"}}>
          <ScrollTo deps={[ans]}/>
          <Coach mood={ok?"correct":"wrong"} message={reaction||(ok?tr("Correct", "Corretto"):tr("Not quite", "Non proprio"))} size={36} showBubble={true} autoSpeak dark={dark}/>
          {ok ? <>
          <Takeaway dark={dark}>{tr(<>
            To read any shift off a formula, solve for the x that makes the bracket zero.
            That works for every function, not just squares.
          </>, <>Per leggere qualunque traslazione da una formula, trova la x che rende zero la parentesi. Funziona per ogni funzione, non solo per i quadrati.</>)}</Takeaway>
          <Reasoning dark={dark}>
            <ExSteps dark={dark} accent={pal.warm} steps={[
              <>{tr(<>(x−2)² is zero exactly when <strong style={{color:pal.warmT}}>x = 2</strong>, so the vertex lands at 2: to the <strong style={{color:pal.sageT}}>right</strong>, not the left.</>, <>(x−2)² vale zero esattamente quando <strong style={{color:pal.warmT}}>x = 2</strong>, quindi il vertice finisce in 2: a <strong style={{color:pal.sageT}}>destra</strong>, non a sinistra.</>)}</>,
              <>{tr(<>The machine is handed x−2, so you have to feed it a bigger x to give it the same input it used to get.</>, <>Alla macchina arriva x−2, quindi devi darle una x più grande perché riceva lo stesso ingresso di prima.</>)}</>,
            ]}/>
            <ExNote dark={dark} accent={pal.sand} label={tr("Go and watch it happen", "Vai a vederlo succedere")}>{tr(<>
              Set h = 2 on the lever above and the dot moves the “wrong” way, exactly as the bracket said it would.
            </>, <>Metti h = 2 sulla leva qui sopra e il punto si sposta dalla parte “sbagliata”, esattamente come diceva la parentesi.</>)}</ExNote>
          </Reasoning>
          </> : <>
          <WrongNote dark={dark}>
            {ans===0
              ? <>{tr(<>This is the one the slide is named after. The minus sign is not a direction: it is part of the input the machine receives. Ask instead which x makes the bracket zero, because that is where a square sits lowest, and x − 2 is zero at x = 2.</>, <>È questa quella da cui prende il nome la slide. Il segno meno non è una direzione: è parte dell'ingresso che riceve la macchina. Chiediti invece quale x rende zero la parentesi, perché è lì che un quadrato sta al minimo, e x − 2 vale zero in x = 2.</>)}</>
              : ans===2
              ? <>{tr(<>x = 0 is where the vertex sat BEFORE the shift, when the formula was plain x². The bracket now reads x − 2, so the lowest point has moved off zero.</>, <>x = 0 è il punto in cui stava il vertice PRIMA della traslazione, quando la formula era solo x². Ora la parentesi dice x − 2, quindi il punto più basso si è spostato dallo zero.</>)}</>
              : <>{tr(<>x = 4 would need the bracket to be zero at 4, which means x − 4. The 2 in the formula carries the shift on its own, not half of it: check it by putting x = 4 into (x−2)² and you get 4, not 0.</>, <>x = 4 vorrebbe che la parentesi valesse zero in 4, cioè x − 4. Il 2 nella formula porta da solo tutta la traslazione, non la metà: controllalo mettendo x = 4 in (x−2)² e ottieni 4, non 0.</>)}</>}
          </WrongNote>
          <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75}}>{tr(<>
            Card is still open. Go again.
          </>, <>La scheda è ancora aperta. Riprova.</>)}</div>
          </>}
        </motion.div>}
        </Arena>}
        {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
          <SlideVerdict dark={dark}/>
          <LevelBadge dark={dark} label={tr("a(x−h)²+k mapped", "a(x−h)²+k, la mappa")}/>
          <Next dark={dark} onClick={next} label={tr("The one input it refuses →", "L'unico ingresso che rifiuta →")}/>
        </motion.div>}
      </motion.div>
    )}

  </>
}

// ── S6: THE PROPERTIES SLIDE, WHICH REPLACED A LIMITS SLIDE ────────────────
// This slide used to teach a limit: (x²−9)/(x−3) with a hole at 3 and two
// sliders walking in from either side. Simone: "piuttosto che parlare dei
// limiti, concetto che si vedra direttamente in quel chapter, perche non
// dedichi una slide alle proprieta per bene delle funzioni, quindi funzione
// pari, funzione dispari, simmetria rispetto a cosa, asintoti, iperboli,
// tutte queste cose, ma non in maniera complicata, ma lineare, logica e come
// cose che sono un must da sapere riguardo alle funzioni."
//
// He was right about something I could have checked and had not. The skills
// map gives chapter five six skills: composition, domain, range,
// inverse-functions, piecewise-functions and EVEN-ODD-FUNCTIONS. Its
// practice bank carries two questions on even and odd functions, and no
// slide in the chapter had ever taught them. Limits are chapter seven's and
// the bank for this chapter has not one question about them. So the chapter
// was spending a slide on somebody else's subject while one of its own went
// untaught.
//
// Both halves here are built on something the reader already did: f(−3) and
// f(3) both came back as 8 on slide two, which is evenness without the name,
// and 1/(x−2) refusing x = 2 was the domain example on slide four.
function Fn_S6({next, dark}) {
  const pal = P(dark)
  const tally = useSlideTallies()
  const [fam, setFam] = useState("sq")
  const [xv, setXv] = useState(2)
  const [seen, setSeen] = useState(() => new Set(["sq"]))
  const [ans, setAns] = useState(null)
  const [reaction, setReaction] = useState("")
  const deal = useDeal(4)
  const correctMsgRef = useRef(-1)
  const wrongMsgRef = useRef(-1)
  const ok = ans === 2

  useEffect(()=>{ return piPresence("reading", 5000) },[])

  const FAMS = {
    sq: { label:"x²", f:x=>x*x,           xmax:3,   ymin:-1,  ymax:9.5, verdict:tr("same", "uguale") },
    cu: { label:"x³", f:x=>x*x*x,         xmax:2.2, ymin:-10, ymax:10,  verdict:tr("opposite", "opposta") },
    ex: { label:"2ˣ", f:x=>Math.pow(2,x), xmax:3,   ymin:-1,  ymax:8.5, verdict:tr("neither", "né uguale né opposta") },
  }
  const F = FAMS[fam]
  const W=300, H=190
  const SX=(W-26)/(2*F.xmax), SY=(H-24)/(F.ymax-F.ymin)
  const OX=W/2, OY=12+F.ymax*SY
  const px = x => OX + x*SX
  const py = y => OY - y*SY
  function curve(){
    const pts=[]
    for(let t=-F.xmax;t<=F.xmax+1e-9;t+=F.xmax/90){
      const y=F.f(t); const sy=py(y)
      if(sy>-6&&sy<H+6) pts.push(`${px(t).toFixed(1)},${sy.toFixed(1)}`)
    }
    return pts.join(" ")
  }
  const yPos = F.f(xv), yNeg = F.f(-xv)
  // THE PAIR CARDS PRINTED f(-2) WITH A HYPHEN. Every other label in the
  // chapter goes through neg() and gets the real minus sign; on a slide whose
  // whole subject is what the sign does to the answer, the short thin one was
  // the wrong glyph in the one place it is being looked at.
  const fmt = v => neg(Math.abs(v)>=100 ? v.toFixed(0) : (Math.round(v*100)/100).toString())
  const allSeen = seen.size===3
  // What follows the three machines, each asked for: 1=the lines a curve
  // never reaches  2=the question.
  const [part, setPart] = useState(0)

  function pickFam(k){
    setFam(k); setXv(Math.min(2, FAMS[k].xmax))
    setSeen(p=>{ const n=new Set(p); n.add(k); return n })
    playSound("tick")
  }

  return <>
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:tr("Put the same number in on both sides of zero and compare what comes back.", "Metti lo stesso numero da entrambe le parti dello zero e confronta quello che torna.") },
    ]}/>

    <motion.div initial={{opacity:0,y:-6}} animate={{opacity:1,y:0}} transition={{duration:0.4}}>
      <SectionTitle dark={dark} eyebrow={tr("Function properties", "Proprietà delle funzioni")} accent={pal.sage}>{tr(<>Symmetry, and the lines a curve never reaches.</>, <>La simmetria, e le rette che una curva non raggiunge mai.</>)}</SectionTitle>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
        fontWeight:400,color:pal.ink,lineHeight:1.8,marginTop:"0.75rem",marginBottom:"0.95rem"}}>{tr(<>
        You found the first of these yourself and nobody named it. On{" "}
        <b style={{fontFamily:"'DM Mono',monospace"}}>x² − 1</b>, 3 and −3 came back as the same
        answer. Try the same trick on three different machines and watch what the pair does.
      </>, <>La prima di queste l'hai trovata da solo e nessuno le ha dato un nome. Su <b style={{fontFamily:"'DM Mono',monospace"}}>x² − 1</b>, 3 e −3 sono tornati con la stessa risposta. Prova lo stesso trucco su tre macchine diverse e guarda che cosa fa la coppia.</>)}</div>
    </motion.div>

    {/* ── the mirror pair ───────────────────────────────────────────────── */}
    <div style={{background:dark?"#1a1510":"#faf7f2",borderRadius:16,
      padding:"0.9rem 1rem",marginBottom:"0.9rem",border:`1.5px solid ${pal.bdr}`}}>
      <div style={{display:"flex",gap:"0.4rem",marginBottom:"0.8rem"}}>
        {Object.entries(FAMS).map(([k,v])=>(
          <motion.button key={k} whileTap={{scale:0.94}} onClick={()=>pickFam(k)}
            aria-pressed={fam===k}
            style={{flex:1,minHeight:48,borderRadius:12,cursor:"pointer",
              border:`2px solid ${fam===k?pal.sage:pal.bdr}`,
              background:fam===k?(dark?`${pal.sage}22`:`${pal.sage}12`)
                :(dark?"rgba(255,255,255,0.04)":"#fff"),
              fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:800,
              color:TXT(fam===k?pal.sage:pal.ink2, dark)}}>
            f(x) = {v.label}
          </motion.button>
        ))}
      </div>

      <svg viewBox={`0 0 ${W} ${H}`} width="100%" focusable="false" role="img"
        aria-label={tr(`The curve f of x equals ${F.label}, with the points at x = ${fmt(-xv)} and x = ${fmt(xv)} marked. They sit at ${fmt(yNeg)} and ${fmt(yPos)}.`, `La curva f di x uguale a ${F.label}, con segnati i punti in x = ${fmt(-xv)} e x = ${fmt(xv)}. Stanno a ${fmt(yNeg)} e ${fmt(yPos)}.`)}
        style={{display:"block",marginBottom:"0.6rem"}}>
        <Axes ox={OX} oy={OY} W={W} H={H} sx={SX} sy={SY} dark={dark} part="lines"/>
        <polyline points={curve()} fill="none" stroke={pal.sage} strokeWidth={2.4}
          strokeLinecap="round" strokeLinejoin="round"/>
        {/* the fold line, which is the y-axis, drawn so it reads as a claim */}
        <path d={`M ${OX} 4 L ${OX} ${H-4}`} stroke={pal.warm} strokeWidth={1.6}
          strokeDasharray="5 4" opacity={0.75}/>
        {[[-xv,yNeg,pal.warm],[xv,yPos,pal.sand]].map(([t,y,c],idx)=>{
          const cy=py(y)
          if(cy<-4||cy>H+4) return null
          return (
            <g key={idx}>
              <path d={`M ${px(t)} ${OY} L ${px(t)} ${cy}`} stroke={c} strokeWidth={1.4}
                strokeDasharray="3 3" opacity={0.6}/>
              <circle cx={px(t)} cy={cy} r={5.4} fill={c}
                stroke={dark?"#17140f":"#fffdf7"} strokeWidth={2}/>
            </g>
          )
        })}
      </svg>

      <ActionPill dark={dark} col={pal.sage} icon="↔" axis="x">{tr(<>Move x and compare the pair</>, <>Muovi x e confronta la coppia</>)}</ActionPill>
      <div style={{display:"flex",alignItems:"center",gap:"0.8rem",marginBottom:"0.8rem"}}>
        <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,color:pal.ink}}>x =</span>
        <div style={{flex:1}}>
          <DragSlider dark={dark} value={xv} min={0.2} max={F.xmax} step={0.1} color={pal.sage}
            ariaLabel={tr("x, the input", "x, l'ingresso")} valueText={`x = ${fmt(xv)}`}
            onChange={v=>{setXv(v);playSound("tick")}}/>
        </div>
      </div>

      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(96px,100%),1fr))",gap:"0.4rem"}}>
        {[
          {lab:`f(${fmt(-xv)})`, val:fmt(yNeg), c:pal.warm},
          {lab:`f(${fmt(xv)})`,  val:fmt(yPos), c:pal.sand},
          {lab:tr("the pair is", "la coppia è"), val:F.verdict, c:pal.sage},
        ].map(({lab,val,c})=>(
          <div key={lab} style={{textAlign:"center",borderRadius:10,padding:"0.5rem 0.3rem",
            border:`2px solid ${c}`,background:dark?`${c}14`:`${c}09`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",color:pal.ink2,lineHeight:1.3}}>{lab}</div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.4rem",fontWeight:800,
              color:TXT(c, dark),lineHeight:1.25}}>{val}</div>
          </div>
        ))}
      </div>
      {!allSeen && (
        <div style={{fontSize:"1.2rem",color:pal.ink2,lineHeight:1.6,marginTop:"0.6rem",textAlign:"center"}}>{tr(<>
          Three machines up there. Try all three.
        </>, <>Lassù ci sono tre macchine. Provale tutte e tre.</>)}</div>
      )}
    </div>

    {allSeen && <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}>
      <ScrollTo deps={[allSeen]}/>
      <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.8,marginBottom:"0.85rem"}}>{tr(<>
        Three machines, three different answers, and the first two have names you will meet
        everywhere.
      </>, <>Tre macchine, tre risposte diverse, e le prime due hanno nomi che incontrerai dappertutto.</>)}</div>

      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(200px,100%),1fr))",
        gap:"0.5rem",marginBottom:"0.9rem"}}>
        {[
          {name:tr("Even", "Pari"), c:pal.warm, eq:"f(−x) = f(x)",
            body:<>{tr(<>The pair comes back equal, like x². Fold the picture along the y-axis and the two halves land exactly on each other.</>, <>La coppia torna uguale, come per x². Piega il disegno lungo l'asse y e le due metà cadono esattamente una sull'altra.</>)}</>},
          {name:tr("Odd", "Dispari"), c:pal.sand, eq:"f(−x) = −f(x)",
            body:<>{tr(<>The pair comes back opposite, like x³. Spin the picture half a turn about the origin and it lands on itself.</>, <>La coppia torna opposta, come per x³. Fai fare al disegno mezzo giro attorno all'origine e cade su se stesso.</>)}</>},
        ].map(({name,c,eq,body})=>(
          <div key={name} style={{borderRadius:12,padding:"0.72rem 0.85rem",
            border:`2px solid ${c}`,background:dark?`${c}14`:`${c}09`}}>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.35rem",fontWeight:800,
              color:TXT(c, dark)}}>{name}</div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",fontWeight:800,
              color:TXT(c, dark),margin:"0.1rem 0 0.3rem"}}>{eq}</div>
            <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.6}}>{body}</div>
          </div>
        ))}
      </div>

      <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.8,marginBottom:"1.1rem"}}>{tr(<>
        And 2ˣ is neither, which is the ordinary case: most functions have no symmetry at all.
        Being even or odd is worth spotting precisely because it is rare, and because it halves
        the work. Know one side of an even curve and you know the other.
      </>, <>E 2ˣ non è né l'una né l'altra, che è il caso normale: la maggior parte delle funzioni non ha nessuna simmetria. Essere pari o dispari vale la pena notarlo proprio perché è raro, e perché dimezza il lavoro. Conosci un lato di una curva pari e conosci anche l'altro.</>)}</div>

      {/* ONE PRESS, ONE THING. Seeing the third machine used to open the
          two names, the lines a curve never reaches and a fresh question
          at once. Even and odd are the reward for the three machines; the
          rest is asked for. */}
      <ContinueButton dark={dark} done={part>=1} step={1} of={2} onClick={()=>setPart(1)}
        color={pal.warm} label={tr("The lines a curve never reaches", "Le rette che una curva non raggiunge mai")}/>

      {part>=1&&(<>
      {/* ── part two: the lines it never reaches ───────────────────────── */}
      <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.8,marginBottom:"0.85rem"}}>{tr(<>
        The second property you have half met too. You found that{" "}
        <b style={{fontFamily:"'DM Mono',monospace"}}>1/(x − 2)</b> has nothing to give at
        x = 2. Here is what the curve does around that hole.
      </>, <>Anche la seconda proprietà l'hai già incontrata a metà. Hai scoperto che <b style={{fontFamily:"'DM Mono',monospace"}}>1/(x − 2)</b> non ha niente da dare in x = 2. Ecco che cosa fa la curva attorno a quel buco.</>)}</div>

      <div style={{background:dark?"#1a1510":"#faf7f2",borderRadius:16,
        padding:"0.9rem 1rem",marginBottom:"0.9rem",border:`1.5px solid ${pal.bdr}`}}>
        <svg viewBox="0 0 300 200" width="100%" focusable="false" role="img"
          aria-label={tr("The curve of one over x minus two, in two branches either side of a dashed vertical line at x = 2. Each branch climbs along that line without touching it, and flattens onto the horizontal axis far out.", "La curva di uno su x meno due, in due rami da una parte e dall'altra di una retta verticale tratteggiata in x = 2. Ogni ramo sale lungo quella retta senza toccarla, e si appiattisce sull'asse orizzontale lontano.")}
          style={{display:"block"}}>
          <Axes ox={60} oy={100} W={300} H={200} sx={30} sy={22} dark={dark} part="lines"/>
          {[[-1.2,1.74],[2.26,7.2]].map(([a,b],bi)=>{
            const pts=[]
            for(let t=a;t<=b;t+=0.02){
              const y=1/(t-2); const sy=100-y*22
              if(sy>4&&sy<196) pts.push(`${(60+t*30).toFixed(1)},${sy.toFixed(1)}`)
            }
            return <polyline key={bi} points={pts.join(" ")} fill="none" stroke={pal.warm}
              strokeWidth={2.4} strokeLinecap="round"/>
          })}
          <path d="M 120 6 L 120 194" stroke={TXT("#A32D2D", dark)} strokeWidth={1.8}
            strokeDasharray="6 4" opacity={0.85}/>
          <text x={124} y={18} fontSize={12.5} fontFamily="'DM Mono',monospace"
            fill={TXT("#A32D2D", dark)}>x = 2</text>
          <text x={196} y={94} fontSize={12.5} fontFamily="'DM Mono',monospace"
            fill={pal.ink2}>y = 0</text>
        </svg>
      </div>

      {/* TWO OBSERVATIONS, A DEFINITION AND TWO NAMES, IN ONE PARAGRAPH. The
          two walks are what the reader is meant to DO with the picture above,
          so they lead; the word that names what they saw comes after it, and
          the two names it brings are a line of their own rather than the tail
          of a sentence. */}
      <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.8,marginBottom:"0.6rem"}}>{tr(<>
        Walk x towards 2 and the answers grow with no ceiling, so the curve runs up the dashed
        line for ever and never touches it. Walk x far out the other way and the answers shrink
        towards zero and never arrive there either.
      </>, <>Avvicina x a 2 e le risposte crescono senza un tetto, quindi la curva corre su per la retta tratteggiata per sempre e non la tocca mai. Porta x lontano dall'altra parte e le risposte si rimpiccioliscono verso zero e non ci arrivano mai nemmeno loro.</>)}</div>
      <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.8,marginBottom:"0.9rem"}}>{tr(<>
        A line a curve approaches and never reaches is an{" "}
        <b style={{color:TXT("#A32D2D", dark)}}>asymptote</b>. This curve has two, the vertical
        one at the x its domain refuses and the horizontal one it flattens onto far from home,
        and the two branches together are a <b style={{color:pal.warmT}}>hyperbola</b>.
      </>, <>Una retta a cui una curva si avvicina senza mai raggiungerla è un <b style={{color:TXT("#A32D2D", dark)}}>asintoto</b>. Questa curva ne ha due, quello verticale nella x che il suo dominio rifiuta e quello orizzontale su cui si appiattisce lontano da casa, e i due rami insieme sono un'<b style={{color:pal.warmT}}>iperbole</b>.</>)}</div>

      {/* Polynomials already drove a curve up a vertical line, by putting a
          polynomial underneath another one and dragging the bottom onto a
          zero. Naming the debt costs a line and buys the difference: there
          it was something a fraction does, here it is a property any
          function can be asked about. */}
      <div style={{fontSize:"1.25rem",color:pal.ink,lineHeight:1.8,marginBottom:"0.9rem"}}>{tr(<>
        You have watched this happen once already, in Polynomials, where putting a polynomial
        underneath another one blew the graph apart wherever the bottom hit zero. The difference
        is what you do with it now: that was a thing fractions do, and this is a question you can
        put to any function at all.
      </>, <>L'hai già visto succedere una volta, nei Polinomi, dove mettere un polinomio sotto un altro faceva esplodere il grafico ovunque il denominatore arrivasse a zero. La differenza è che cosa ci fai adesso: quella era una cosa che fanno le frazioni, e questa è una domanda che puoi fare a qualunque funzione.</>)}</div>
      </>)}

      {part>=1&&<ContinueButton dark={dark} done={part>=2} step={2} of={2} onClick={()=>setPart(2)}
        color={pal.sage} label={tr("Now say which one this is", "Ora di' quale è questa")}/>}

      {part>=2&&(<>
      {/* ── the question ─────────────────────────────────────────────────── */}
      <Arena dark={dark} col={pal.sage}>
      <QCard dark={dark} col={pal.sage}>
        {tr(<><span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontSize:"1.5rem",fontWeight:800,color:pal.sageT}}>f(x) = x³ + 2</span>
        <br/>
        <b style={{color:pal.sageT}}>Even, odd, or neither?</b></>, <><span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontSize:"1.5rem",fontWeight:800,color:pal.sageT}}>f(x) = x³ + 2</span><br/><b style={{color:pal.sageT}}>Pari, dispari, o nessuna delle due?</b></>)}
      </QCard>
      <OptGrid>{deal.map((o,pi2)=>{
        const opt=[tr("Even", "Pari"),tr("Odd", "Dispari"),tr("Neither", "Nessuna delle due"),tr("Both at once", "Entrambe insieme")][o]; const sel=ans===o, right=o===2
        return <OptBtn key={o} dark={dark} i={pi2}
          mark={sel?(right?"correct":"wrong"):null}
          dim={ok&&!sel}
          shake={sel&&!right}
          disabled={ok}
          onClick={()=>{if(ok)return
            tally.mark("mcq", right)
            if(right){setAns(o);playSound("correct");setReaction(randomVariant(tr(FN_CORRECT_LINES, FN_CORRECT_LINES_IT),correctMsgRef))}
            else{playSound("wrong");setAns(o);setReaction(randomVariant(tr(FN_WRONG_LINES, FN_WRONG_LINES_IT),wrongMsgRef))}}}>
          {opt}
        </OptBtn>
      })}</OptGrid>
      <HintButton dark={dark} accent={pal.sage} onOpen={()=>tally.hint("mcq")} hint={[
        <>{tr(<>Do not look at the picture. Put −x in where the x is and see what comes back.</>, <>Non guardare il disegno. Metti −x al posto della x e guarda che cosa torna.</>)}</>,
        <>{tr(<>f(−x) = (−x)³ + 2, and (−x)³ is −x³. So f(−x) = −x³ + 2.</>, <>f(−x) = (−x)³ + 2, e (−x)³ è −x³. Quindi f(−x) = −x³ + 2.</>)}</>,
        <>{tr(<>Now compare that with f(x) = x³ + 2 and with −f(x) = −x³ − 2. Does it match either of them?</>, <>Ora confrontalo con f(x) = x³ + 2 e con −f(x) = −x³ − 2. Coincide con una delle due?</>)}</>,
      ]}/>
      {ans!==null&&<motion.div initial={{opacity:0,y:ok?-4:4}} animate={{opacity:1,y:0}}
        className="kaus-ansx kaus-cardx" style={{marginTop:"1rem",padding:"1.05rem 1.2rem",borderRadius:12,
          background:ok?"rgba(45,90,78,0.12)":"rgba(163,45,45,0.1)",
          border:`2px solid ${ok?pal.sage:"#A32D2D"}`,
          display:"flex",flexDirection:"column",gap:"0.7rem",
          boxShadow:ok?"0 6px 22px rgba(45,90,78,0.18)":"0 6px 22px rgba(163,45,45,0.15)"}}>
        <ScrollTo deps={[ans]}/>
        <Coach mood={ok?"correct":"wrong"} message={reaction||(ok?tr("Correct", "Corretto"):tr("Not quite", "Non proprio"))} size={36} showBubble={true} autoSpeak dark={dark}/>
        {ok ? <>
        <Takeaway dark={dark}>{tr(<>
          Symmetry is settled by substitution, never by eye. Put −x in, and compare what comes
          back with f(x) and with −f(x).
        </>, <>La simmetria si decide sostituendo, mai a occhio. Metti dentro −x, e confronta quello che torna con f(x) e con −f(x).</>)}</Takeaway>
        <Reasoning dark={dark}>
          <ExFormula dark={dark} accent={pal.sage} formula="f(−x) = −x³ + 2"
            caption={<>{tr(<>Compare that with f(x) = x³ + 2 and with −f(x) = −x³ − 2. It is neither.</>, <>Confrontalo con f(x) = x³ + 2 e con −f(x) = −x³ − 2. Non è nessuna delle due.</>)}</>}/>
          <ExNote dark={dark} accent={pal.sand} label={tr("The 2 is what breaks it", "È il 2 a romperla")}>{tr(<>
            x³ on its own is odd. Adding 2 lifts every point of the curve two units up, so the
            centre of the spin is no longer the origin, and a half turn about the origin no
            longer lands the curve on itself.
          </>, <>x³ da sola è dispari. Aggiungere 2 alza ogni punto della curva di due unità, quindi il centro della rotazione non è più l'origine, e mezzo giro attorno all'origine non fa più cadere la curva su se stessa.</>)}</ExNote>
        </Reasoning>
        </> : <>
        <WrongNote dark={dark}>
          {ans===0
            ? <>{tr(<>Even would need f(−x) to come back equal to f(x). It comes back as −x³ + 2, and x³ + 2 is not the same thing: at x = 1 one is 3 and the other is 1.</>, <>Pari vorrebbe che f(−x) tornasse uguale a f(x). Torna come −x³ + 2, e x³ + 2 non è la stessa cosa: in x = 1 una vale 3 e l'altra 1.</>)}</>
            : ans===1
            ? <>{tr(<>Odd would need f(−x) = −f(x), that is −x³ − 2. What you get is −x³ + 2. The cube behaves; the 2 does not flip with it.</>, <>Dispari vorrebbe f(−x) = −f(x), cioè −x³ − 2. Quello che ottieni è −x³ + 2. Il cubo si comporta bene; il 2 non si capovolge con lui.</>)}</>
            : <>{tr(<>Only one function is both even and odd at once, and it is f(x) = 0. Everything else is at most one of the two, and this one is neither.</>, <>Una sola funzione è insieme pari e dispari, ed è f(x) = 0. Tutte le altre sono al più una delle due, e questa non è nessuna delle due.</>)}</>}
        </WrongNote>
        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75}}>{tr(<>
          Card is still open. Go again.
        </>, <>La scheda è ancora aperta. Riprova.</>)}</div>
        </>}
      </motion.div>}
      </Arena>
      </>)}

      {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
        <SlideVerdict dark={dark}/>
        <LevelBadge dark={dark} label={tr("even · odd · asymptote · hyperbola", "pari · dispari · asintoto · iperbole")}/>
        <Next dark={dark} onClick={next} label={tr("Two rules, one seam →", "Due regole, una cucitura →")}/>
      </motion.div>}
    </motion.div>}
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
  const [crossNote, setCrossNote] = useState(null)
  // One anti-repeat pair for the crossing prediction, which is the only
  // question left on this slide.
  const crossCorrectRef = useRef(-1)
  const crossWrongRef = useRef(-1)
  const later = useTimers()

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
    // `final`: the key is abandoned 500ms later when crossCount moves on,
    // so a wrong prediction has to be recorded as it happens or it is lost.
    tally.mark("cross"+crossCount, correct, true)
    setLastCorrect(correct)
    // Which side the wrong pick belongs to, so the note can name it. Picking
    // the rule you are LEAVING and picking the rule you are entering are not
    // the same mistake, and a pooled line cannot tell them apart.
    setCrossNote(correct ? null : (going==="right"
      ? tr("x + 2 is the rule for x below zero, which is the side you are leaving. Crossing to the right hands the input to the piece that owns x from zero upward, and that piece squares it.", "x + 2 è la regola per x sotto lo zero, che è il lato che stai lasciando. Passando a destra l'ingresso va al pezzo che copre le x da zero in su, e quel pezzo lo eleva al quadrato.")
      : tr("Squaring is the rule for x from zero upward, which is the side you are leaving. Crossing to the left hands the input to the piece that owns the negative numbers, and that piece adds 2.", "Elevare al quadrato è la regola per x da zero in su, che è il lato che stai lasciando. Passando a sinistra l'ingresso va al pezzo che copre i numeri negativi, e quel pezzo aggiunge 2.")))
    playSound(correct?"correct":"wrong")
      // The note above already names the side a wrong pick came from, so Pi
      // only speaks on a right one and does not correct twice over.
      if(correct) coachSay("correct",tr("Right piece for the right side. You took the border seriously, which is the only hard part of a piecewise rule.", "Il pezzo giusto per il lato giusto. Hai preso sul serio il confine, che è l'unica parte difficile di una regola a tratti."))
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
        text:tr("One function, two rules, and a messy border between them.", "Una funzione, due regole, e un confine disordinato tra loro.") },
    ]}/>

    <motion.div initial={{opacity:0,y:-6}} animate={{opacity:1,y:0}} transition={{duration:0.4}}>
      {/* Same correction as the families slide: "predict the rule before
          you cross" is the instruction, and the thing being taught is that
          one function can be made of two rules with a seam between them.
          The instruction already lives on the slider’s own pill. */}
      <SectionTitle dark={dark} eyebrow={tr("Piecewise Functions", "Funzioni definite a tratti")} accent={pal.sand}>{tr(<>One function. Two rules. A seam where they meet.</>, <>Una funzione. Due regole. Una cucitura dove si incontrano.</>)}</SectionTitle>
      {/* THE THREAD. A chapter is one argument, not nine topics sharing a
          folder: every slide opens by picking up what the last one left in
          the reader's hands. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
        fontWeight:400,color:pal.ink,lineHeight:1.8,marginTop:"0.75rem",marginBottom:"0.95rem"}}>{tr(<>
        Symmetry and the lines a curve never reaches were both read off a single rule running
        the whole length of the line, and every function in this chapter has been built that
        way. Some are not: two rules instead of one, each in charge of its own stretch. Nothing
        about that is broken, somebody did it on purpose, and your phone bill and your tax band
        are both written this way. What makes it interesting is
        the <b style={{color:pal.sandT}}>seam</b>, the place where one rule hands over to the
        other, because that is the only spot where anything can go wrong.
      </>, <>La simmetria e le rette che una curva non raggiunge mai si leggevano entrambe da un'unica regola che correva per tutta la retta, e ogni funzione di questo capitolo è stata costruita così. Alcune no: due regole invece di una, ognuna responsabile del suo tratto. Non c'è niente di rotto, qualcuno l'ha fatto apposta, e la tua bolletta del telefono e il tuo scaglione delle tasse sono scritti così. Quello che la rende interessante è la <b style={{color:pal.sandT}}>cucitura</b>, il punto in cui una regola passa la mano all'altra, perché è l'unico posto in cui qualcosa può andare storto.</>)}</div>
    </motion.div>

    <motion.div initial={{opacity:0,x:-16}} animate={{opacity:1,x:0}} transition={{delay:0.2,duration:0.5}}
      className="kaus-cardx" style={{borderLeft:`4px solid ${pal.sand}`,background:dark?"rgba(168,137,62,0.1)":"rgba(168,137,62,0.11)",
        borderRadius:"0 14px 14px 0",padding:"1rem 1.25rem",marginBottom:"1.1rem",
        boxShadow:dark?"0 2px 12px rgba(0,0,0,0.2)":"0 2px 12px rgba(0,0,0,0.045)"}}>
      {/* The piecewise definition itself is the object, at hero size, and the
          two lines of stage direction became a pill on the slider that
          carries out the crossing. */}
      {/* A PIECEWISE FUNCTION IS A COLUMN OF CASES, AND IT HAS TO LOOK
          LIKE ONE. The two lines were centred text with an invisible
          "f(x) = " in front of the second to fake an indent, which cannot
          work: centring measures each line from the middle, so the second
          case landed wherever its own width put it instead of underneath
          the first. The brace that would normally hold the cases together
          was missing too, so the reader saw two unrelated lines.
          A two-column grid puts "f(x) =" beside the pair and stacks the
          cases flush under one another, with a real brace down the join
          and the conditions in their own column so they line up as well. */}
      <div style={{display:"flex",alignItems:"center",justifyContent:"center",
        gap:"0.5rem",fontFamily:"'Fraunces',serif",color:pal.ink}}>
        <div style={{fontSize:"2rem",fontWeight:700,letterSpacing:"-0.02em"}}>f(x) =</div>
        <div style={{display:"flex",alignItems:"stretch",gap:"0.5rem"}}>
          <div style={{width:3,borderRadius:2,background:pal.bdr,flexShrink:0}}/>
          <div style={{display:"grid",gridTemplateColumns:"auto auto",
            columnGap:"0.6rem",rowGap:"0.1rem",alignItems:"baseline"}}>
            <div style={{fontSize:"2rem",fontWeight:700,letterSpacing:"-0.02em",
              color:pal.warmT}}>x+2</div>
            <div style={{fontSize:"1.2rem",color:pal.ink2}}>if x&lt;0</div>
            <div style={{fontSize:"2rem",fontWeight:700,letterSpacing:"-0.02em",
              color:pal.sageT}}>x²</div>
            <div style={{fontSize:"1.2rem",color:pal.ink2}}>if x≥0</div>
          </div>
        </div>
      </div>
    </motion.div>

    <div style={{background:dark?"#1a1510":"#faf7f2",borderRadius:20,
      padding:"1rem",marginBottom:"0.8rem",border:`1.5px solid ${pal.bdr}`,
      boxShadow:dark?"0 3px 14px rgba(0,0,0,0.22)":"0 3px 14px rgba(0,0,0,0.05)"}}>

      {/* HOW THE THING ACTUALLY WORKS, SAID ONCE. The slide showed the two
          rules lighting up and never said in words what the machine does
          before it does any arithmetic. Simone: "lo devi presentare un po'
          meglio come lavori." */}
      <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.8,marginBottom:"0.8rem"}}>{tr(<>
        Only one of the two rules is ever in force. Before it calculates anything the machine
        looks at where your x is, picks the rule that owns that stretch, and uses that one
        alone. The other might as well not exist.
      </>, <>È in vigore sempre una sola delle due regole. Prima di calcolare qualunque cosa, la macchina guarda dove sta la tua x, sceglie la regola che copre quel tratto e usa solo quella. L'altra è come se non esistesse.</>)}</div>

      {/* Active rule display */}
      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"0.6rem",marginBottom:"0.8rem"}}>
        {[{rule:"x + 2",cond:"x < 0",col:pal.warm,active:isLeft},
          {rule:"x²",   cond:"x ≥ 0",col:pal.sage,active:!isLeft}].map(({rule,cond,col,active})=>(
          <motion.div key={cond} animate={{scale:active?1.04:1,borderColor:active?col:pal.bdr+"88"}}
            style={{borderRadius:12,padding:"0.7rem",textAlign:"center",
              border:`2px solid ${active?col:pal.bdr+"88"}`,
              background:active?dark?`${col}18`:`${col}0c`:pal.bg2,transition:"background 0.3s"}}>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",
              color:TXT(active?col:pal.ink2, dark),fontWeight:active?800:500,lineHeight:1.1}}>{rule}</div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",color:pal.ink2,marginTop:"0.2rem"}}>
              {cond}{active&&<span style={{color:TXT(col, dark),fontWeight:800}}>{tr(<> ← now</>, <> ← ora</>)}</span>}
            </div>
          </motion.div>
        ))}
      </div>

      {/* Crossing prediction */}
      {pendingX!==null&&(
        <motion.div initial={{opacity:0,scale:0.95}} animate={{opacity:1,scale:1}}
          style={{padding:"0.8rem",borderRadius:12,marginBottom:"0.8rem",
            background:dark?"rgba(168,137,62,0.15)":"rgba(168,137,62,0.11)",
            border:`2px solid ${pal.sand}`}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,color:pal.ink,marginBottom:"0.5rem",textAlign:"center"}}>{tr(<>
            Crossing to x = </>, <>Passando a x = </>)}{neg(pendingX)}{tr(<>. What reading does the graph hand back there?
          </>, <>. Che valore ti restituisce lì il grafico?</>)}</div>
          <div style={{display:"flex",gap:"0.5rem"}}>
            {/* The two candidate values rather than the two rule names: the
                rule names are printed in the definition above and in the two
                live cards, so picking one of those was reading, not working
                anything out. Picking a value needs the condition AND the
                rule. */}
            {[{k:"x+2",v:pendingX+2},{k:"x²",v:pendingX*pendingX}].map(({k:r,v})=>(
              <motion.button key={r} whileHover={{scale:1.04,y:-1,boxShadow:`0 4px 12px ${pal.sand}33`}} whileTap={{scale:0.94}}
                onClick={()=>predictCross(r)}
                style={{flex:1,padding:"0.8rem",borderRadius:12,border:`1.5px solid ${pal.sand}`,
                  fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
                  background:dark?"rgba(168,137,62,0.11)":"rgba(168,137,62,0.11)",
                  cursor:"pointer",fontWeight:600,transition:"box-shadow 0.15s"}}>
                {Number(v.toFixed(2))}
              </motion.button>
            ))}
          </div>
        </motion.div>
      )}

      {lastCorrect!==null&&pendingX===null&&(
        <motion.div initial={{opacity:0,x:-4}} animate={{opacity:1,x:0}}
          style={{padding:"0.5rem 0.8rem",borderRadius:6,marginBottom:"0.6rem",
            background:lastCorrect?"rgba(45,90,78,0.1)":"rgba(163,45,45,0.1)"}}>
          <Coach mood={lastCorrect?"correct":"wrong"} message={crossReaction} size={36} showBubble={true} autoSpeak dark={dark}/>
          {lastCorrect===false && crossNote && (
            <div style={{marginTop:"0.5rem"}}><WrongNote dark={dark}>{crossNote}</WrongNote></div>
          )}
        </motion.div>
      )}

      <div style={{display:"flex",alignItems:"center",gap:"0.8rem",marginBottom:"0.8rem"}}>
        <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,color:pal.ink}}>x=</span>
        <div style={{flex:1}}>
          <DragSlider dark={dark} value={pendingX??x} min={-4} max={4} step={0.5} color={col}
            ariaLabel={tr("x, the input", "x, l'ingresso")} valueText={`x = ${pendingX??x}`}
            onChange={v=>handleSlide(v)}/>
        </div>
        <motion.span key={x} initial={{scale:1.25}} animate={{scale:1}}
          transition={{type:"spring",stiffness:420,damping:17}}
          style={{display:"inline-block",fontFamily:"'DM Mono',monospace",fontSize:"2rem",
            fontWeight:800,color:TXT(col, dark),minWidth:44,textAlign:"right"}}>{neg(x)}</motion.span>
      </div>
      {crossCount<1&&pendingX===null&&(
        <>
          {/* What crossing zero settles. */}
          <ActionPill dark={dark} col={pal.sand} icon="↔" axis="x">{tr(<>Cross zero</>, <>Attraversa lo zero</>)}</ActionPill>
        </>
      )}

      <div style={{display:"grid",gridTemplateColumns:"1fr auto 1fr",gap:"0.5rem",alignItems:"center",marginBottom:"0.8rem"}}>
        <div style={{textAlign:"center",background:pal.bg2,borderRadius:12,padding:"0.6rem",border:`1.5px solid ${pal.bdr}`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",color:pal.ink2}}>x</div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.7rem",color:pal.ink,fontWeight:800}}>{neg(x)}</div>
        </div>
        <motion.div key={isLeft} initial={{scale:0.7}} animate={{scale:1}}
          style={{textAlign:"center",fontSize:"1.12rem",color:TXT(col, dark),fontFamily:"DM Mono,monospace",fontWeight:800}}>
          →{isLeft?"x+2":"x²"}→
        </motion.div>
        <motion.div key={result} initial={{scale:0.8,opacity:0}} animate={{scale:1,opacity:1}}
          transition={{type:"spring",stiffness:320}}
          style={{textAlign:"center",borderRadius:12,padding:"0.6rem",
            border:`2px solid ${col}`,background:dark?`${col}18`:`${col}0a`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",color:TXT(col, dark)}}>f({neg(x)})</div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.7rem",color:TXT(col, dark),fontWeight:800}}>
            {neg(Math.round(result*100)/100)}
          </div>
        </motion.div>
      </div>

      {/* The slide’s real subject is the size of the break at x=0, so the two
          one-sided values and the distance between them sit under the graph
          in the colours of their own branches, and once read they stay there
          for the rest of the slide. Without them the
          graph shows two curves and the MCQ later asserts a jump in prose,
          with nothing on screen to point at. */}
      {/* Three fixed columns put each of these labels in about 110px on a
          phone, where "approaching 0 from the left" wraps to four lines and
          the row reads as debris. They stack instead. */}
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(172px,100%),1fr))",
        gap:"0.5rem",marginBottom:"0.8rem"}}>
        {/* THESE THREE ARE NOT A LIVE READOUT, they are three fixed numbers.
            Printed at rest they handed a reader who had crossed nothing the
            left limit, the size of the break and f(0): the jump this slide
            exists to make happen was already reported above the slider, and
            the crossing question hands back one of these very values. The
            labels stay, because they say what is about to be measured, and
            the numbers arrive on the first crossing. */}
        {[
          {k:"l", c:pal.warm,  lab:tr("approaching 0 from the left", "avvicinandosi a 0 da sinistra"), v:"2", live:isLeft},
          {k:"g", c:"#A32D2D", lab:tr("the break at x=0", "la rottura in x=0"),            v:"2", live:false},
          {k:"r", c:pal.sage,  lab:"f(0) itself",                 v:"0", live:!isLeft},
        ].map(({k,c,lab,v,live})=>(
          <div key={k} style={{borderRadius:12,padding:"0.55rem 0.4rem",textAlign:"center",
            border:`2px solid ${c}`,background:live?(dark?`${c}30`:`${c}1c`):(dark?`${c}12`:`${c}08`),
            boxShadow:live?`0 0 0 3px ${c}33`:"none",transition:"background 0.2s,box-shadow 0.2s"}}>
            {/* The label is what tells the reader WHICH of the three
                quantities the number under it is, so it carries the concept
                and not a caption, and it is sized for that rather than for a
                caption. */}
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",color:pal.ink2,lineHeight:1.35}}>{lab}</div>
            {/* MEASURED AT 320: this frame gives a formula 178px, and the
          longest one in the app, "n(n−1)···(n−k+1)", is 203 at 1.7rem, so
          it ran out through a frame with overflow hidden. The size
          follows the width and is back at 1.7rem by 315, so nothing but
          the narrowest phone sees a smaller one. */}
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"clamp(1.15rem,5.4vw,1.7rem)",fontWeight:800,
              color:TXT(crossCount>=1?c:pal.ink2, dark),lineHeight:1.2}}>{crossCount>=1?v:"?"}</div>
          </div>
        ))}
      </div>

      {/* Two rules meeting at x = 0 and not agreeing there. A reader who
          cannot see the break needs to be told which side of the seam the
          marker is on, because that is what decides which rule is running,
          and how big the step across the seam is, because that number IS
          the discontinuity. */}
      <svg role="img" aria-label={tr(`Two pieces of a curve meeting at x = 0 and not joining: the left piece arrives at 2 and the right piece starts at 0, a step of 2. The marker sits at x = ${say(pendingX??x,1)}, on the ${(pendingX??x) < 0 ? "left piece, where the rule is x plus 2" : "right piece, where the rule is x squared"}, reading ${say(f(pendingX??x))}.`, `Due pezzi di una curva che si incontrano in x = 0 senza unirsi: il pezzo di sinistra arriva a 2 e quello di destra parte da 0, un gradino di 2. Il segnalino sta in x = ${say(pendingX??x,1)}, sul ${(pendingX??x) < 0 ? "pezzo di sinistra, dove la regola è x più 2" : "pezzo di destra, dove la regola è x al quadrato"}, e legge ${say(f(pendingX??x))}.`)}
        viewBox={`0 0 ${W} ${H}`} width="100%" style={{display:"block",maxWidth:330,margin:"0 auto"}}>
        {/* The size of the jump at the seam is a number (2, not "some gap"),
            and a numbered frame is what turns it into one. The y ticks are
            told the separate y scale so they never print a lie. The sand
            dashed line below stays: it is the seam marker, not an axis, and
            it happens to sit over x=0. */}
        <Axes ox={cx} oy={cy} W={W} H={H} sx={sc} sy={ySc} dark={dark} part="lines"/>
        <line x1={cx} y1={0} x2={cx} y2={H} stroke={pal.sand} strokeWidth={1.5} strokeDasharray="4,3" opacity={0.5}/>
        {lPts.length>1&&<polyline points={lPts.join(" ")} fill="none" stroke={pal.warm} strokeWidth={2.5} strokeLinecap="round"/>}
        {rPts.length>1&&<polyline points={rPts.join(" ")} fill="none" stroke={pal.sage} strokeWidth={2.5} strokeLinecap="round"/>}
        <circle cx={cx} cy={cy-2*ySc} r={4} fill={dark?"#1a1510":"#faf7f2"} stroke={pal.warm} strokeWidth={1.5}/>
        <circle cx={cx} cy={cy} r={4} fill={pal.sage} stroke={pal.sage} strokeWidth={1}/>
        {csx>0&&csx<W&&csy>0&&csy<H&&
          <motion.circle key={x} cx={csx} cy={csy} r={6} fill={col} stroke="#fff" strokeWidth={2}
            initial={{scale:0.6}} animate={{scale:1}} transition={{type:"spring",stiffness:400}}/>}
        {/* The numbers go on last: an SVG has no z-index, so drawn
            where the axes are they end up under the curve. */}
        <Axes ox={cx} oy={cy} W={W} H={H} sx={sc} sy={ySc} dark={dark} part="labels"/>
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
            puts the definition’s own shape first and buries that sentence at
            the end of the paragraph under it. */}
        <KeyIdea dark={dark} col={pal.sand} kicker={tr("The test, in one line", "Il test, in una riga")}
          reach={<>{tr(<>Every function written in cases. Check the seams and nothing else: inside a piece the curve is doing whatever its own formula does, and a formula does not break on its own.</>, <>Ogni funzione scritta per casi. Controlla le cuciture e nient'altro: dentro un pezzo la curva fa quello che fa la sua formula, e una formula non si rompe da sola.</>)}</>}>{tr(<>
          Where the curve is <span style={{color:pal.sandT}}>heading</span> and where it
          actually <span style={{color:pal.sandT}}>is</span> have to be the same place. That is
          the whole of it, and it is three numbers that have to agree:
          </>, <>Dove la curva è <span style={{color:pal.sandT}}>diretta</span> e dove <span style={{color:pal.sandT}}>sta</span> davvero devono essere lo stesso posto. È tutto qui, e sono tre numeri che devono andare d'accordo:</>)}<div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:700,
            color:pal.sandT,lineHeight:1.45,margin:"0.5rem 0"}}>{tr(<>
            where the left piece is heading = where the right piece is heading = the value at
            the seam itself
          </>, <>dove è diretto il pezzo di sinistra = dove è diretto il pezzo di destra = il valore nella cucitura stessa</>)}</div>
          <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.7,fontWeight:400}}>
            {tr(<><strong style={{color:pal.sageT}}>Three numbers, one claim: they are all the same number</strong>. When they
            are, the curve runs through the seam without a break and is called{" "}
            <b style={{color:pal.sandT}}>continuous</b> there. When they are not, as here, there
            is a jump at that one x and the function is{" "}
            <b style={{color:TXT("#A32D2D", dark)}}>discontinuous</b> at it.
          </>, <><strong style={{color:pal.sageT}}>Tre numeri, un'affermazione: sono tutti lo stesso numero</strong>. Quando lo sono, la curva attraversa la cucitura senza interruzioni e lì si dice <b style={{color:pal.sandT}}>continua</b>. Quando non lo sono, come qui, c'è un salto in quella x e la funzione è <b style={{color:TXT("#A32D2D", dark)}}>discontinua</b> lì.</>)}</div>
          <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(178px, 100%), 1fr))",
            gap:"0.5rem",marginTop:"0.85rem"}}>
            {[
              {c:pal.warm, head:tr("From the left", "Da sinistra"), v:"2", body:tr("where x+2 is heading as x reaches 0", "dove è diretto x+2 quando x arriva a 0")},
              {c:pal.sage, head:tr("From the right", "Da destra"), v:"0", body:tr("where x² is heading as x reaches 0", "dove è diretto x² quando x arriva a 0")},
              {c:"#A32D2D", head:tr("f(0) itself", "f(0) stesso"), v:"0", body:tr("the x≥0 piece owns the seam", "il punto di giunzione appartiene al pezzo x≥0")},
            ].map(({c,head,v,body})=>(
              <div key={head} style={{borderRadius:12,padding:"0.66rem 0.8rem",textAlign:"center",
                border:`2px solid ${c}`,background:dark?`${c}14`:`${c}09`}}>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
                  letterSpacing:"0.06em",textTransform:"uppercase",color:TXT(c, dark)}}>{head}</div>
                {/* MEASURED AT 320: this frame gives a formula 178px, and the
          longest one in the app, "n(n−1)···(n−k+1)", is 203 at 1.7rem, so
          it ran out through a frame with overflow hidden. The size
          follows the width and is back at 1.7rem by 315, so nothing but
          the narrowest phone sees a smaller one. */}
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"clamp(1.15rem,5.4vw,1.7rem)",fontWeight:800,
                  color:TXT(c, dark),lineHeight:1.2}}>{v}</div>
                <div style={{fontSize:"1.2rem",color:pal.ink2,lineHeight:1.45}}>{body}</div>
              </div>
            ))}
          </div>
        </KeyIdea>

        {/* The topic label names this question rather than the whole slide,
            and the prompt asks for the verdict and the reason for it. Handing
            over both one-sided values before asking leaves nothing to decide,
            and they are already on the cards above and in the live
            readouts. */}
        {/* The slide closed on a question applying the continuity test at the
            seam, with the three readings already on the cards above and the
            criterion stated one card up. The reading ends when the reading is
            finished; Practice is where it is tested. */}
        <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
          <SlideVerdict dark={dark}/>
          <LevelBadge dark={dark} label={tr("Jump discontinuity", "Discontinuità di salto")}/>
          <Next dark={dark} onClick={next} label={tr("Build one yourself →", "Costruiscine una da solo →")}/>
        </motion.div>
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
  const deal = useDeal(4)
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
  // The hand-over from the circuit just run to the one question that asks
  // whether it closed by luck or by structure.

  const fogVal = v => 2*v + 7      // (f∘g)(v), f(x)=2x+1, g(x)=x+3
  const fogInv = v => (v - 7) / 2
  const mid = startVal!==null ? fogVal(startVal) : null
  const back = mid!==null ? fogInv(mid) : null

  // ── The composition broken into its three atomic moves. Built
  // forward, the machine is [g’s move, f’s first move, f’s second move]. Its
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
      setFwdReaction(randomVariant(tr(FN_CORRECT_LINES, FN_CORRECT_LINES_IT), fwdCorrectRef))
      playSound("discover")
    } else {
      setFwdResult("wrong")
      setFwdReaction(randomVariant(tr(FN_WRONG_LINES, FN_WRONG_LINES_IT), fwdWrongRef))
      playSound("wrong")
      const xv=2
      setFwdWrong({x:xv, got:seqApply(fwdSeq,FWD_OPS,xv), want:fogVal(xv)})
      // The failing order and the number it produced stay on screen. Removing a
      // chip is how the reader clears them, so the diagnosis outlives the attempt.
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
      setInvReaction(randomVariant(tr(FN_CORRECT_LINES, FN_CORRECT_LINES_IT), invCorrectRef))
      playSound("discover")
    } else {
      setInvResult("wrong")
      setInvReaction(randomVariant(tr(FN_WRONG_LINES, FN_WRONG_LINES_IT), invWrongRef))
      playSound("wrong")
      setInvWrong({got:back1, want:startVal})
      // Same rule as the forward builder: the failed order and the number it
      // returned stay until a chip is taken back out.
    }
  }, [invSeq, startVal])

  function advance() {
    playSound("tick")
    coachSay("idle", step===0
      ? tr("That is the composition, start to finish. Now build the machine that undoes it.", "Questa è la composizione, dall'inizio alla fine. Ora costruisci la macchina che la disfa.")
      : tr("That is the undo, in the only order that works. Now see whether it survives numbers you did not build it on.", "Questo è il disfare, nell'unico ordine che funziona. Ora guarda se regge su numeri su cui non l'hai costruito."))
    setStep(s=>s+1)
  }

  function runCircuit() {
    if (startVal===null) return
    setRan(true)
    playSound("discover")
    coachSay("correct", tr("That one makes the whole round trip and lands back on itself.", "Quello fa tutto il giro e torna su se stesso."))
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
              style={{padding:"0.6rem 1.05rem",borderRadius:12,cursor:disabled?"default":"pointer",
                border:`1.5px solid ${placed?col:pal.bdr}`,
                background:placed?(dark?`${col}20`:`${col}10`):dark?"rgba(255,255,255,0.05)":"rgba(0,0,0,0.03)",
                opacity:placed?0.4:1,
                fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:700,
                color:TXT(placed?col:pal.ink, dark),transition:"opacity 0.2s"}}>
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
        padding:"0.9rem 0.7rem",background:dark?"#1a1510":"#faf7f2",borderRadius:12,
        border:`1.5px solid ${pal.bdr}`,marginBottom:"0.9rem"}}>
        <motion.div key={`start-${start}`} initial={{scale:0.75,opacity:0}} animate={{scale:1,opacity:1}}
          style={{padding:"0.5rem 0.8rem",borderRadius:12,background:pal.bg2,border:`1.5px solid ${pal.bdr}`,
            fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,fontWeight:700}}>
          {neg(start)}
        </motion.div>
        {[0,1,2].map(i=>{
          const id = seq[i]
          const op = id ? ops.find(o=>o.id===id) : null
          if (op && running!==null) running = op.fn(running)
          return (
            <div key={i} style={{display:"flex",alignItems:"center",gap:"0.3rem"}}>
              <span style={{color:pal.ink2,fontSize:"1.12rem"}}>→</span>
              <motion.div animate={{opacity:op?1:0.35}}
                style={{padding:"0.45rem 0.65rem",borderRadius:9,
                  border:`1.5px dashed ${op?col:pal.bdr}`,
                  background:op?(dark?`${col}1c`:`${col}0d`):"transparent",
                  fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700,
                  color:TXT(op?col:pal.ink2, dark),minWidth:42,textAlign:"center"}}>
                {op?op.label:"?"}
              </motion.div>
              <span style={{color:pal.ink2,fontSize:"1.12rem"}}>=</span>
              <motion.div key={`${i}-${op?running:"x"}`} initial={{scale:0.7,opacity:0}} animate={{scale:1,opacity:1}}
                style={{padding:"0.45rem 0.65rem",borderRadius:9,
                  background:op?(dark?`${col}22`:`${col}12`):pal.bg2,
                  border:`1.5px solid ${op?col:pal.bdr}`,
                  fontFamily:"'Fraunces',serif",fontSize:"1.12rem",fontWeight:700,
                  color:TXT(op?col:pal.ink2, dark),minWidth:38,textAlign:"center"}}>
                {op&&running!==null?neg(running):"?"}
              </motion.div>
            </div>
          )
        })}
      </div>
    )
  }

  return <>
    <SlideIntro dark={dark} beats={[
      { mood:"exploring", eyebrow:"Coach Pi",
        text:tr("Compose it, invert it, and see if you land back where you started.", "Componila, invertila, e guarda se torni al punto di partenza.") },
    ]}/>

    <motion.div initial={{opacity:0,y:-6}} animate={{opacity:1,y:0}} transition={{duration:0.4}}>
      <SectionTitle dark={dark} eyebrow={tr("Putting It Together", "Mettere tutto insieme")} accent={pal.sand}>{tr(<>Build the composition. Then build the machine that undoes it.</>, <>Costruisci la composizione. Poi costruisci la macchina che la disfa.</>)}</SectionTitle>
      {/* THE THREAD. A chapter is one argument, not nine topics sharing a
          folder: every slide opens by picking up what the last one left in
          the reader's hands. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
        fontWeight:400,color:pal.ink,lineHeight:1.8,marginTop:"0.75rem",marginBottom:"0.95rem"}}>{tr(<>
        Everything in one place. Two machines chained into one, and then the single machine
        that undoes the pair. Build both, and then throw any number you like at them: it goes
        out, gets scrambled past recognition, and comes home exactly as it left. Nobody is
        going to tell you which order to undo them in, and you already know enough to work
        that out.
      </>, <>Tutto in un posto solo. Due macchine collegate in una, e poi l'unica macchina che disfa la coppia. Costruiscile entrambe, e poi tirale addosso qualunque numero: esce, viene rimescolato fino a diventare irriconoscibile, e torna a casa esattamente com'era partito. Nessuno ti dirà in che ordine disfarle, e ne sai già abbastanza per ricavarlo.</>)}</div>
    </motion.div>

    <motion.div initial={{opacity:0,x:-16}} animate={{opacity:1,x:0}} transition={{delay:0.2,duration:0.5}}
      className="kaus-cardx" style={{borderLeft:`4px solid ${pal.sand}`,background:dark?"rgba(168,137,62,0.1)":"rgba(168,137,62,0.11)",
        borderRadius:"0 14px 14px 0",padding:"1rem 1.25rem",marginBottom:"1.1rem",
        boxShadow:dark?"0 2px 12px rgba(0,0,0,0.2)":"0 2px 12px rgba(0,0,0,0.045)"}}>
      {/* The two functions are the hero, and the "tap the three moves in the
          right order" stage direction is a pill sitting on the tray of moves
          it refers to. */}
      <div style={{textAlign:"center",fontFamily:"'Fraunces',serif",
        fontSize:"clamp(1.3rem,5.6vw,2rem)",
        fontWeight:700,letterSpacing:"-0.02em",lineHeight:1.35,color:pal.ink,marginBottom:"0.45rem"}}>
        {/* The twin of g below: the slide compares the two, so neither may
            break after its equals sign. */}
        <span className="kaus-nowrap-wide" style={{color:pal.warmT}}>f(x) = 2x+1</span>
        {/* AND THE LINE NEEDS SOMEWHERE TO BREAK. Both halves are nowrap on
            purpose, and JSX drops the newline between two elements, so at
            320 the whole line was one unbreakable run 364px wide and the
            page scrolled sideways. These two spaces are the only break
            opportunity the line has, and they put the break at the divider,
            which is where it belongs. */}
        {" "}<span className="kaus-pairbar" style={{color:pal.ink2,fontSize:"1.12rem",padding:"0 0.55rem",opacity:0.5}}>│</span>{" "}
        {/* At phone width this broke after the equals sign, which puts the
            name of the function on one line and what it does on the next. */}
        <span className="kaus-nowrap-wide" style={{color:pal.sageT}}>g(x) = x+3</span>
      </div>
      <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.8,textAlign:"center"}}>{tr(<>
        Composing them chains two machines into one.
      </>, <>Comporle collega due macchine in una.</>)}</div>
    </motion.div>

    {/* THE THREE STEPS STACK, they do not replace each other. Each one is
        a part of the same build, and the reader needs the forward order
        still in front of them while they work out the reverse: swapping it
        off the screen is the one arrangement that makes the second tray
        harder than it is. The progress strip went with the swap. Three
        finished trays sitting on the page say how far along you are
        better than three dots can, and Combinatorics has no such strip on
        any slide.
        Each step card carries its own instruction ("Tap in running order",
        "Tap the undo order") attached to the tray it refers to. */}

    {/* STEP 0: build the composition by tapping moves into order, with the
        tracer confirming live */}
    {(
      <motion.div initial={{opacity:0,x:12}} animate={{opacity:1,x:0}}
        className="kaus-cardx" style={{background:pal.bg2,border:`2px solid ${pal.warm}`,borderRadius:12,
          padding:"1.1rem 1.2rem",marginBottom:"0.9rem"}}>
        {/* NO UPPERCASE ON THIS ONE. The kicker style capitalises its text,
            which turned f, g and x into F, G and X on the one slide that
            spends itself insisting they are three different things. */}
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",color:pal.warmT,
          fontWeight:800,letterSpacing:"0.08em",marginBottom:"0.6rem"}}>{tr(<>
          Build (f∘g)(x), one move at a time
        </>, <>Costruisci (f∘g)(x), una mossa alla volta</>)}</div>

        <div style={{display:"flex",alignItems:"center",gap:"0.8rem",marginBottom:"0.8rem"}}>
          {tr(<><span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,color:pal.ink}}>test x =</span></>, <><span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,color:pal.ink}}>prova x =</span></>)}
          <div style={{flex:1}}>
            <DragSlider dark={dark} value={fwdTestX} min={-2} max={4} step={1} color={pal.warm}
              ariaLabel={tr("the x being tested", "la x che stai provando")} valueText={`x = ${fwdTestX}`}
              onChange={v=>setFwdTestX(v)}/>
          </div>
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.7rem",fontWeight:800,color:pal.warmT,minWidth:30,textAlign:"right"}}>{neg(fwdTestX)}</span>
        </div>

        <Pipeline ops={FWD_OPS} seq={fwdSeq} start={fwdTestX} col={pal.warm}/>

        {/* What ordering the moves settles. The stage direction that would
            sit here is a pill with a motion cue instead, which also keeps
            this block above the 1.15rem body floor. */}
        <ActionPill dark={dark} col={pal.warm} icon="▸" axis="x">{tr(<>Tap in running order</>, <>Tocca in ordine di esecuzione</>)}</ActionPill>
        <ChipRow ops={FWD_OPS} order={fwdPoolOrder} seq={fwdSeq} onToggle={toggleFwd}
          disabled={fwdResult==="correct"} col={pal.warm}/>

        {fwdResult==="wrong" && fwdWrong && (
          <motion.div initial={{opacity:0,y:4}} animate={{opacity:1,y:0}}
            style={{padding:"0.7rem 0.9rem",borderRadius:12,marginBottom:"0.6rem",
              background:"rgba(163,45,45,0.1)",border:"2px solid #A32D2D"}}>
            <div style={{marginBottom:"0.6rem"}}><Coach mood="wrong" message={fwdReaction} size={36} showBubble={true} autoSpeak dark={dark}/></div>
            <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.65}}>{tr(<>
              At x={fwdWrong.x} that order gives {fwdWrong.got}, but (f∘g)({fwdWrong.x}) should be {fwdWrong.want}.
              Order matters here. Tap a tile to take it back out and try another order.
            </>, <>In x={fwdWrong.x} quell'ordine dà {fwdWrong.got}, ma (f∘g)({fwdWrong.x}) dovrebbe fare {fwdWrong.want}. Qui l'ordine conta. Tocca una tessera per toglierla e prova un altro ordine.</>)}</div>
          </motion.div>
        )}

        {fwdResult==="correct" && (
          <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
            style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.9rem",
              background:dark?"rgba(200,96,42,0.14)":"rgba(200,96,42,0.11)",border:`2px solid ${pal.warm}`}}>
            <div style={{marginBottom:"0.6rem"}}><Coach mood="correct" message={fwdReaction} size={36} showBubble={true} autoSpeak dark={dark}/></div>
            {/* The payoff of step 0, the sentence that says what the order
                the learner just found actually built, so it is set above the
                reading baseline and not under it. */}
            <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75}}>
              {tr(<><strong style={{color:pal.warmT}}>(f∘g)(x) = 2x + 7.</strong> g runs first, since it is the
              one directly touching x, then f’s own two moves run on whatever g handed back.
            </>, <><strong style={{color:pal.warmT}}>(f∘g)(x) = 2x + 7.</strong> g gira per prima, visto che è quella che tocca direttamente x, poi le due mosse di f girano su quello che g ha restituito.</>)}</div>
          </motion.div>
        )}

        {fwdResult==="correct" && (
          <motion.button initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
            whileHover={{y:-2}} whileTap={{scale:0.97}} onClick={advance}
            style={{padding:"0.6rem 1.3rem",background:pal.warmF,border:"none",
              borderRadius:9,color:"#fff",fontSize:"1.03rem",fontWeight:700,cursor:"pointer"}}>{tr(<>
            Now build the machine that undoes it →
          </>, <>Ora costruisci la macchina che la disfa →</>)}</motion.button>
        )}
      </motion.div>
    )}

    {step>=1 && (
      <motion.div initial={{opacity:0,x:-8}} animate={{opacity:1,x:0}}
        style={{display:"flex",gap:"0.5rem",marginBottom:"0.6rem",padding:"0.6rem 0.9rem",
          borderRadius:12,background:dark?"rgba(200,96,42,0.1)":"rgba(200,96,42,0.11)",
          border:`1.5px solid ${pal.warm}44`}}>
        <span style={{color:pal.warmT,fontWeight:700,flexShrink:0}}>✓</span>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:700,color:pal.ink}}>{tr(<>
          (f∘g)(x) = 2x + 7, with g first, then f’s two moves.
        </>, <>(f∘g)(x) = 2x + 7, con prima g, poi le due mosse di f.</>)}</div>
      </motion.div>
    )}

    {/* STEP 1: build the inverse pipeline; the reversed order is discovered
        by failing forward-order attempts */}
    {step>=1 && (
      <motion.div initial={{opacity:0,x:12}} animate={{opacity:1,x:0}}
        className="kaus-cardx" style={{background:pal.bg2,border:`2px solid ${pal.sage}`,borderRadius:12,
          padding:"1.1rem 1.2rem",marginBottom:"0.9rem"}}>
        <ScrollTo deps={[step]}/>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",color:pal.sageT,
          fontWeight:800,textTransform:"uppercase",letterSpacing:"0.1em",marginBottom:"0.5rem"}}>{tr(<>
          Build (f∘g)⁻¹(x)
        </>, <>Costruisci (f∘g)⁻¹(x)</>)}</div>
        <div style={{fontFamily:"'Fraunces',serif",fontStyle:"italic",fontSize:"1.3rem",
          color:pal.ink,lineHeight:1.6,marginBottom:"0.9rem"}}>{tr(<>
          Socks on, then shoes. Taking them off again: same order, or the other way around?
        </>, <>Prima i calzini, poi le scarpe. Per toglierli: stesso ordine, o al contrario?</>)}</div>

        {startVal===null ? (
          <>
            <div style={{fontSize:"1.12rem",color:pal.ink,fontWeight:700,marginBottom:"0.6rem"}}>{tr(<>
              Pick a number to send through the machine you just built:
            </>, <>Scegli un numero da mandare nella macchina che hai appena costruito:</>)}</div>
            <div style={{display:"flex",gap:"0.5rem",flexWrap:"wrap"}}>
              {[3,5,-2,8].map(v=>(
                <motion.button key={v} whileTap={{scale:0.92}} whileHover={{y:-2}}
                  onClick={()=>{setStartVal(v);playSound("tick")}}
                  style={{padding:"0.6rem 1.1rem",borderRadius:12,border:`1.5px solid ${pal.bdr}`,
                    background:dark?"rgba(255,255,255,0.05)":"rgba(0,0,0,0.03)",
                    fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
                    cursor:"pointer",fontWeight:600}}>
                  {v}
                </motion.button>
              ))}
            </div>
          </>
        ) : (
          <>
            <div style={{textAlign:"center",fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
              color:pal.ink,lineHeight:1.6,marginBottom:"0.5rem"}}>
              {tr(<><b style={{color:pal.warmT,fontFamily:"'DM Mono',monospace"}}>{startVal}</b> goes in,
              (f∘g) runs, and it lands on{" "}
              <b style={{color:pal.warmT,fontFamily:"'DM Mono',monospace"}}>{mid}</b>. Now bring it back.
            </>, <><b style={{color:pal.warmT,fontFamily:"'DM Mono',monospace"}}>{startVal}</b> entra, (f∘g) gira, e finisce su <b style={{color:pal.warmT,fontFamily:"'DM Mono',monospace"}}>{mid}</b>. Ora riportalo indietro.</>)}</div>
            <Pipeline ops={INV_OPS} seq={invSeq} start={mid} col={pal.sage}/>
            <ActionPill dark={dark} col={pal.sage} icon="↺" axis="x">{tr(<>Tap the undo order</>, <>Tocca l'ordine per disfare</>)}</ActionPill>
            <ChipRow ops={INV_OPS} order={invPoolOrder} seq={invSeq} onToggle={toggleInv}
              disabled={invResult==="correct"} col={pal.sage}/>

            {invResult==="wrong" && invWrong && (
              <motion.div initial={{opacity:0,y:4}} animate={{opacity:1,y:0}}
                style={{padding:"0.7rem 0.9rem",borderRadius:12,marginBottom:"0.6rem",
                  background:"rgba(163,45,45,0.1)",border:"2px solid #A32D2D"}}>
                <div style={{marginBottom:"0.6rem"}}><Coach mood="wrong" message={invReaction} size={36} showBubble={true} autoSpeak dark={dark}/></div>
                <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.65}}>{tr(<>
                  Starting from {mid}, that order lands on {invWrong.got}, not back at {startVal}.
                  Try flipping the order.
                </>, <>Partendo da {mid}, quell'ordine finisce su {invWrong.got}, non di nuovo su {startVal}. Prova a invertire l'ordine.</>)}</div>
              </motion.div>
            )}

            {invResult==="correct" && (
              <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
                style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.9rem",
                  background:dark?"rgba(45,90,78,0.14)":"rgba(45,90,78,0.11)",border:`2px solid ${pal.sage}`}}>
                <div style={{marginBottom:"0.6rem"}}><Coach mood="correct" message={invReaction} size={36} showBubble={true} autoSpeak dark={dark}/></div>
                <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.75}}>
                  {tr(<><strong style={{color:pal.sageT}}>(f∘g)⁻¹(x) = (x − 7) / 2.</strong> The order you needed
                  is the forward pipeline run backwards, with every move flipped: undo +1 first (the
                  last thing (f∘g) did), then undo ×2, then undo +3. That is why the shoes come off before the socks.
                </>, <><strong style={{color:pal.sageT}}>(f∘g)⁻¹(x) = (x − 7) / 2.</strong> L'ordine che ti serviva è la catena in avanti fatta girare all'indietro, con ogni mossa capovolta: prima disfa +1 (l'ultima cosa che ha fatto (f∘g)), poi disfa ×2, poi disfa +3. È per questo che le scarpe si tolgono prima dei calzini.</>)}</div>
              </motion.div>
            )}

            {invResult==="correct" && (
              <motion.button initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
                whileHover={{y:-2}} whileTap={{scale:0.97}} onClick={advance}
                style={{padding:"0.6rem 1.3rem",background:pal.sageF,border:"none",
                  borderRadius:9,color:"#fff",fontSize:"1.03rem",fontWeight:700,cursor:"pointer"}}>{tr(<>
                Now prove it holds for any number →
              </>, <>Ora dimostra che vale per qualunque numero →</>)}</motion.button>
            )}
          </>
        )}
      </motion.div>
    )}

    {step>=2 && (
      <motion.div initial={{opacity:0,x:-8}} animate={{opacity:1,x:0}}
        style={{display:"flex",gap:"0.5rem",marginBottom:"0.9rem",padding:"0.6rem 0.9rem",
          borderRadius:12,background:dark?"rgba(45,90,78,0.12)":"rgba(45,90,78,0.11)",
          border:`1.5px solid ${pal.sage}44`}}>
        <span style={{color:pal.sageT,fontWeight:700,flexShrink:0}}>✓</span>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:700,color:pal.ink}}>{tr(<>
          (f∘g)⁻¹(x) = (x − 7) / 2, so undo +1, then undo ×2, then undo +3.
        </>, <>(f∘g)⁻¹(x) = (x − 7) / 2, quindi disfa +1, poi disfa ×2, poi disfa +3.</>)}</div>
      </motion.div>
    )}

    {/* The identity this whole slide acts out, written down. Physically
        reversing a pipeline and being told "that is why the shoes come off
        before the socks" transfers nothing to a composition the reader has
        not personally dragged. The identity is short, it is exactly the
        content of what they just did, and it closes the circle back to the
        composition slide: the order reverses here for the same reason f∘g ≠
        g∘f there. */}
    {step>=2 && ans!==null && (
      <KeyIdea dark={dark} col={pal.sage} kicker={tr("The rule you just built by hand", "La regola che hai appena costruito a mano")}
        reach={<>{tr(<>Undoing anything with more than one step: solving an equation, reversing a chain of unit conversions, decoding something that was encoded in stages.</>, <>Disfare qualunque cosa con più di un passo: risolvere un'equazione, invertire una catena di conversioni di unità, decodificare qualcosa che è stato codificato a tappe.</>)}</>}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"2rem",fontWeight:800,
          color:pal.sageT,lineHeight:1.35,letterSpacing:"-0.01em",marginBottom:"0.5rem"}}>
          (f∘g)⁻¹ = g⁻¹ ∘ f⁻¹
        </div>
        <ExBeats dark={dark} accent={pal.sage} beats={[
          {k:tr("The order flips", "L'ordine si capovolge"), read:<>{tr(<>Look at the right-hand side: f and g have{" "}
            <b style={{color:pal.sageT}}>swapped places</b>. Undo the last thing that happened
            first, and work backwards to the first thing. That is the socks and shoes rule
            written in symbols, and it is the same order-sensitivity that made f∘g ≠ g∘f where
            the two machines were first chained.</>, <>Guarda il secondo membro: f e g si sono <b style={{color:pal.sageT}}>scambiate di posto</b>. Disfa per prima l'ultima cosa che è successa, e procedi all'indietro fino alla prima. È la regola dei calzini e delle scarpe scritta in simboli, ed è la stessa sensibilità all'ordine che rendeva f∘g ≠ g∘f quando le due macchine sono state collegate per la prima volta.</>)}</>},
          {k:tr("Check it rather than take it", "Controllalo invece di prenderlo per buono"), read:<>{tr(<>(g⁻¹∘f⁻¹)((f∘g)(x)) =
            g⁻¹(f⁻¹(f(g(x)))). The inner f⁻¹ meets f and cancels, leaving g⁻¹(g(x)), and that
            cancels too, leaving x.</>, <>(g⁻¹∘f⁻¹)((f∘g)(x)) = g⁻¹(f⁻¹(f(g(x)))). La f⁻¹ interna incontra f e si cancella, lasciando g⁻¹(g(x)), e si cancella anche quella, lasciando x.</>)}</>},
          {k:tr("So nothing was chosen here", "Quindi qui non si è scelto niente"), read:<>{tr(<>The reversed order is the only one that lets
            each inverse meet its own machine.</>, <>L'ordine invertito è l'unico che lascia incontrare a ogni inversa la propria macchina.</>)}</>},
        ]}/>
        <div style={{fontSize:"1.3rem",fontWeight:500,color:pal.ink,lineHeight:1.7,
          marginTop:"0.6rem"}}>{tr(<>
          Here g added 3, then f doubled and added 1, so the inverse subtracts 1, halves, and only
          then subtracts 3. <strong style={{color:pal.warmT}}>Walk the chain backwards, undo every move on the way, and the number comes home</strong>.
        </>, <>Qui g aggiungeva 3, poi f raddoppiava e aggiungeva 1, quindi l'inversa sottrae 1, dimezza, e solo dopo sottrae 3. <strong style={{color:pal.warmT}}>Percorri la catena all'indietro, disfa ogni mossa strada facendo, e il numero torna a casa</strong>.</>)}</div>
      </KeyIdea>
    )}

    {/* STEP 2: interactive proof. Pick any number, watch the circuit close,
        then one real check */}
    {step>=2 && (
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}>
        <ScrollTo deps={[step]}/>
        <div style={{fontSize:"1.2rem",color:pal.ink,fontWeight:700,marginBottom:"0.6rem"}}>{tr(<>
          You proved it for {startVal}. Does a different number survive the round trip too?
        </>, <>L'hai dimostrato per {startVal}. Anche un numero diverso sopravvive al giro completo?</>)}</div>
        <div style={{display:"flex",gap:"0.5rem",marginBottom:"0.9rem",flexWrap:"wrap"}}>
          {[3,5,-2,8].map(v=>(
            <motion.button key={v} whileTap={{scale:0.92}} whileHover={{y:-2}}
              onClick={()=>{setStartVal(v);setRan(false);playSound("tick")}}
              style={{padding:"0.6rem 1.1rem",borderRadius:12,border:`1.5px solid ${startVal===v?pal.sand:pal.bdr}`,
                background:startVal===v?(dark?`${pal.sand}22`:`${pal.sand}12`):dark?"rgba(255,255,255,0.05)":"rgba(0,0,0,0.03)",
                fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:TXT(startVal===v?pal.sandT:pal.ink, dark),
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
                color:TXT(lit?col:pal.bdr, dark),fontWeight:lit&&i%2===0?700:400}}>
              {label}
            </motion.span>
          ))}
        </div>

        {startVal!==null && !ran && (
          <motion.button whileHover={{y:-2}} whileTap={{scale:0.96}} onClick={runCircuit}
            style={{display:"block",margin:"0 auto 0.9rem",padding:"0.65rem 1.6rem",background:pal.sandF,
              border:"none",borderRadius:12,color:"#fff",fontSize:"1.03rem",fontWeight:700,cursor:"pointer"}}>
            Run it →
          </motion.button>
        )}

        {ran && (
          <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
            style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"1rem",
              background:dark?"rgba(45,90,78,0.12)":"rgba(45,90,78,0.11)",
              border:`2px solid ${pal.sage}`}}>
            <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.8}}>{tr(<>
              (f∘g)({startVal}) = {mid}. Then (f∘g)⁻¹({mid}) = {back}</>, <>(f∘g)({startVal}) = {mid}. Poi (f∘g)⁻¹({mid}) = {back}</>)}
              {back===startVal ? tr(", right back where it started.", ", di nuovo dove era partito.") : "."}
              {tr(<>{" "}Try a different number above: it always lands back on itself, because the
              inverse was built, step by step, specifically to reverse everything (f∘g) does.
            </>, <>{" "}Prova un numero diverso qui sopra: torna sempre su se stesso, perché l'inversa è stata costruita, passo dopo passo, apposta per invertire tutto quello che fa (f∘g).</>)}</div>
          </motion.div>
        )}

        {ran && (
          <>
            {/* The label names the subject, the prompt marks the composed
                expression, and Pi points at what the reader just watched
                rather than announcing a test. */}
            <Arena dark={dark} col={pal.warm}>
            {/* `last`: the closing question of the closing slide, and the
                module’s final challenge before Practice. */}
            {/* The tip names the decision. Saying the inverse is built to
                undo the composed pair rules out one option and points at
                another before the options have been read, and a reverse-order
                clause after it answers a question this one does not ask. */}
            <QCard dark={dark} col={pal.warm}>{tr(<>
              You ran <span style={{fontFamily:"'DM Mono',monospace",fontWeight:800,color:pal.warmT}}>f∘g</span>{" "}
              first and its inverse second, and the circuit closed.
              <br/>
              Run them the <b style={{color:pal.warmT}}>other way round</b>:{" "}
              <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontSize:"1.5rem",fontWeight:800,color:pal.warmT}}>(f∘g)((f∘g)⁻¹(x))</span>{" "}
              <b style={{color:pal.warmT}}>equals what?</b></>, <>Hai fatto girare prima <span style={{fontFamily:"'DM Mono',monospace",fontWeight:800,color:pal.warmT}}>f∘g</span> e poi la sua inversa, e il circuito si è chiuso.<br/>Falle girare <b style={{color:pal.warmT}}>al contrario</b>: <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontSize:"1.5rem",fontWeight:800,color:pal.warmT}}>(f∘g)((f∘g)⁻¹(x))</span> <b style={{color:pal.warmT}}>a che cosa è uguale?</b></>)}
            </QCard>
            <OptGrid>{deal.map((o,p)=>{
              const opt=["x","0","f(x)",tr("depends on x", "dipende da x")][o]; const sel=ans===o,right=o===0
              return <OptBtn key={o} dark={dark} i={p}
                mark={sel?(right?"correct":"wrong"):null}
                dim={ok&&!sel}
                shake={sel&&!right}
                disabled={ok}
                onClick={()=>{if(ok)return
                  tally.mark("mcq", right)
                  if(right){setAns(o);playSound("correct");setReaction(randomVariant(tr(FN_CORRECT_LINES, FN_CORRECT_LINES_IT),mcqCorrectRef))}
                  else{playSound("wrong");setAns(o);setReaction(randomVariant(tr(FN_WRONG_LINES, FN_WRONG_LINES_IT),mcqWrongRef))}}}>
                {opt}
              </OptBtn>
            })}</OptGrid>
            <HintButton dark={dark} accent={pal.warm} onOpen={()=>tally.hint("mcq")} hint={[
              <>{tr(<>You have not run this direction. Ask what the inverse hands to f∘g, and what f∘g was built to do with it.</>, <>Questa direzione non l'hai fatta girare. Chiediti che cosa passa l'inversa a f∘g, e che cosa f∘g è stata costruita per farne.</>)}</>,
              <>{tr(<>Call whatever (f∘g)⁻¹ hands back from x by a name, say u. Then the question is just: what is (f∘g)(u)?</>, <>Dai un nome a quello che (f∘g)⁻¹ restituisce da x, diciamo u. Allora la domanda è solo: quanto fa (f∘g)(u)?</>)}</>,
              <>{tr(<>By the definition of the inverse, u is the number f∘g sends to x. So feeding u to f∘g gets you back to x.</>, <>Per la definizione di inversa, u è il numero che f∘g manda in x. Quindi dare u a f∘g ti riporta a x.</>)}</>,
            ]}/>
            {/* This MCQ carries the same inline feedback panel and
                Coach-in-box treatment as every other MCQ in the module. */}
            {ans!==null && <motion.div initial={{opacity:0,y:ok?-4:4}} animate={{opacity:1,y:0}}
              className="kaus-ansx kaus-cardx" style={{marginTop:"1rem",padding:"1.05rem 1.2rem",borderRadius:12,
                background:ok?"rgba(45,90,78,0.12)":"rgba(163,45,45,0.1)",
                border:`2px solid ${ok?pal.sage:"#A32D2D"}`,
                display:"flex",flexDirection:"column",gap:"0.7rem",
                boxShadow:ok?"0 6px 22px rgba(45,90,78,0.18)":"0 6px 22px rgba(163,45,45,0.15)"}}>
              <Coach mood={ok?"correct":"wrong"} message={reaction||(ok?tr("Correct", "Corretto"):tr("Not quite", "Non proprio"))} size={36} showBubble={true} autoSpeak dark={dark}/>
              {ok ? <>
              <Takeaway dark={dark}>{tr(<>
                A function and its inverse, run one after the other, hand you back the number you started with, whichever of the two goes first. That
                round trip is not a property of an inverse, it is the whole definition of one.
              </>, <>Una funzione e la sua inversa, fatte girare una dopo l'altra, ti restituiscono il numero da cui sei partito, qualunque delle due vada per prima. Quel giro completo non è una proprietà dell'inversa, è tutta la sua definizione.</>)}</Takeaway>
              <Reasoning dark={dark}>
                <ExFormula dark={dark} accent={pal.sage} formula="(f∘g)((f∘g)⁻¹(x)) = x"
                  caption={<>{tr(<>Call u the number the inverse hands back from x. By definition u is the one that f∘g sends to x, so running f∘g on u returns x. The round trip closes in both directions, and that two-sidedness is what an inverse is, not an accident of these numbers.</>, <>Chiama u il numero che l'inversa restituisce da x. Per definizione u è quello che f∘g manda in x, quindi far girare f∘g su u restituisce x. Il giro si chiude in entrambe le direzioni, e quel doppio verso è quello che un'inversa è, non un caso di questi numeri.</>)}</>}/>
              </Reasoning>
              </> : <>
              <WrongNote dark={dark}>
                {ans===1
                  ? <>{tr(<>0 would mean the pair destroys whatever you put in, and an inverse is built to do the opposite of that. Try it on the machines you had: run (f∘g)⁻¹ on 8, then run f∘g on whatever comes back.</>, <>0 vorrebbe dire che la coppia distrugge qualunque cosa ci metti dentro, e un'inversa è costruita per fare l'opposto. Provalo sulle macchine che avevi: fai girare (f∘g)⁻¹ su 8, poi fai girare f∘g su quello che torna.</>)}</>
                  : ans===2
                  ? <>{tr(<>f(x) would be true if only g had been undone, leaving f still to run. But (f∘g)⁻¹ is the inverse of the PAIR, not of g alone, so there is nothing of f left outstanding.</>, <>f(x) sarebbe vero se fosse stata disfatta solo g, lasciando ancora f da far girare. Ma (f∘g)⁻¹ è l'inversa della COPPIA, non della sola g, quindi di f non resta niente in sospeso.</>)}</>
                  : <>{tr(<>It does not depend on x, and that is the point worth having. Name the middle number: call u whatever (f∘g)⁻¹ hands back from x. By definition u is the input f∘g sends to x, so f∘g run on u gives x back, whatever x was.</>, <>Non dipende da x, ed è questa la cosa che vale la pena avere. Dai un nome al numero di mezzo: chiama u quello che (f∘g)⁻¹ restituisce da x. Per definizione u è l'ingresso che f∘g manda in x, quindi f∘g fatta girare su u restituisce x, qualunque fosse x.</>)}</>}
              </WrongNote>
              <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75}}>{tr(<>
                Card is still open. Go again.
              </>, <>La scheda è ancora aperta. Riprova.</>)}</div>
              </>}
            </motion.div>}
            </Arena>
          </>
        )}
      </motion.div>
    )}

    {done&&(
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}
        style={{background:dark?"rgba(200,96,42,0.12)":"rgba(200,96,42,0.11)",
          border:`2px solid ${pal.warm}`,borderRadius:16,padding:"1.4rem",textAlign:"center",marginTop:"0.6rem"}}>
        <ScrollTo deps={[done]}/>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:800,
          color:pal.ink,marginBottom:"0.5rem",letterSpacing:"-0.01em"}}>{tr(<>
          Function Analysis, complete.
        </>, <>Studio di funzione, completato.</>)}</div>
        <div style={{fontSize:"1.2rem",color:pal.ink,marginBottom:"1rem",lineHeight:1.7}}>{tr(<>
          You opened this chapter in front of a vending machine. You are closing it having
          built a machine, chained it to another, and worked out the one machine that undoes
          the pair.
        </>, <>Hai aperto questo capitolo davanti a un distributore automatico. Lo chiudi dopo aver costruito una macchina, averla collegata a un'altra, e aver ricavato l'unica macchina che disfa la coppia.</>)}</div>
        <SlideVerdict dark={dark}/>
        <LevelBadge dark={dark} label={tr("✓ Function Analysis", "✓ Studio di funzione")}/>
        <motion.button onClick={()=>onGoToPractice?.()}
          whileHover={{y:-2}} whileTap={{scale:0.97}}
          className="kaus-cardx" style={{marginTop:"1rem",padding:"0.85rem 2.4rem",background:pal.warmF,border:"none",
            borderRadius:12,color:"#fff",fontSize:"1.12rem",fontWeight:700,cursor:"pointer",
            display:"block",margin:"1rem auto 0"}}>{tr(<>
          Go to Practice →
        </>, <>Vai alla pratica →</>)}</motion.button>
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
// module’s first screen, the one that has to say what a function is,
// unreadable on the device most of it is read on; and the type cannot simply
// be made bigger inside a 600-wide box, because labels there already collide
// and already ran off the right edge. So the SVG keeps only what is genuinely
// a drawing (three stations, two pipes, the numbered tie-points) at a viewBox
// shrunk to that content, and every word that used to hang off a leader line
// is HTML, which wraps, scales with the reader’s own type size, and cannot be
// clipped by a viewBox. The leader lines survive as ①②③ badges: the tie
// between a station and its chip is carried by a number rather than by a
// hairline, which is the one form of pointing that still works when the chips
// wrap under the plate on a phone.
// ── SLIDE 0 ─────────────────────────────────────────────────────────────
//
// THIS SLIDE WAS A BLUEPRINT AND A GLOSSARY, AND IT IS NEITHER NOW.
//
// What was here: a plate labelled FIG. 1 · f(x) MACHINE with three boxed
// stations, three numbered chips naming the input, the rule and the output,
// a sentence saying "one input in, exactly one output out", a card holding
// three more cards (domain, range, vertical line test) and a four-row list
// titled "Four things this chapter does to this machine". Simone: "una
// function e una cosa interessantissima che ha mille modi e metafore e
// esempi interessanti con cui puo essere spiegata e introdotta, e tu mi
// presenti questo schifo ... e inutile, la devi togliere tutta".
//
// He is right, and the fault is not the drawing. It is that the slide
// NAMED five things and EXPLAINED none, and the first thing a reader met in
// this project was a labelled diagram, which is exactly what a textbook
// does. The deeper instruction, which this slide is the first answer to:
// "ti soffermi piu sulla quantita che qualita ... non spiegare come un
// libro di testo, ma parlare nel linguaggio piu comodo, chiaro e facile
// possibile per far capire agli utenti i concetti".
//
// So: one idea, explained properly, in the plainest words there are, with
// the reader deciding twice. The idea is not "input, rule, output". It is
// that a function is a question you can TRUST, because it has exactly one
// answer, and that is worth feeling before it is worth naming. The domain,
// the range and the vertical line test are not here at all: two of them are
// names for things on this page and are said in one line of prose where the
// reader meets them, and the test is the reader's own exercise, run on
// everyday questions, before the word exists.
// ── THE VENDING MACHINE, DRAWN ─────────────────────────────────────────────
// The chapter used to open on four paragraphs stacked on top of each other,
// the vending machine among them, and Simone was blunt about it: "hai
// raggruppato tutto il testo all'inizio e hai creato un blocco testuale
// enorme che nessuno ha voglia di leggere... devi spezzare nel senso che fai
// l'esempio della vending machine e magari c'e un'animazione o un grafico di
// una vending machine in cui ogni prodotto ha il suo numero, codice o cmq
// simile."
//
// So the example is not described any more, it is on the screen and the
// reader presses it. Eight products behind glass, each with its own code,
// and whatever code you press is what drops into the tray. Press the same
// code twice and the same thing drops twice, which is the entire idea of the
// chapter arriving in the reader's hands before a single word of definition.
// It is deliberately NOT the discovery the two machines below make: those
// are about trusting a rule you cannot see. This one is just the scene, made
// real, and it is what breaks the opening into pieces a person will read.
function VendingMachine({ dark, onPressed }) {
  const pal = P(dark)
  const ITEMS = [
    { code:"A1", icon:"🥤" }, { code:"A2", icon:"🍪" }, { code:"A3", icon:"🍬" }, { code:"A4", icon:"🧃" },
    { code:"B1", icon:"🥨" }, { code:"B2", icon:"🍩" }, { code:"B3", icon:"🍏" }, { code:"B4", icon:"🍫" },
  ]
  const [out, setOut] = useState(null)
  const [again, setAgain] = useState(false)
  const [drops, setDrops] = useState(0)

  const press = it => {
    setAgain(!!out && out.code === it.code)
    setOut(it)
    setDrops(d => d + 1)
    try { playSound("tick") } catch {}
    onPressed && onPressed(it.code)
  }

  const glass = dark ? "rgba(255,255,255,0.035)" : "rgba(26,24,20,0.035)"

  return (
    <div style={{borderRadius:18,border:`2px solid ${pal.bdr}`,overflow:"hidden",
      background:pal.card, marginBottom:"1.1rem"}}>

      {/* The top of the cabinet. No words on it: a thin bar and a coin slot
          are enough to say what the thing is, and a label would be a caption
          telling the reader what they can already see. */}
      <div style={{display:"flex",alignItems:"center",justifyContent:"flex-end",
        padding:"0.5rem 0.9rem",borderBottom:`2px solid ${pal.bdr}`,
        background:dark?"rgba(255,255,255,0.045)":"rgba(26,24,20,0.05)"}}>
        <span aria-hidden="true" style={{width:34,height:7,borderRadius:99,
          background:dark?"rgba(255,255,255,0.22)":"rgba(26,24,20,0.28)"}}/>
      </div>

      {/* the glass front */}
      <div style={{padding:"0.85rem 0.8rem 0.95rem",background:glass}}>
        <div style={{display:"grid",gridTemplateColumns:"repeat(4, 1fr)",gap:"0.4rem"}}>
          {ITEMS.map(it => {
            const isOut = out && out.code === it.code
            return (
              <motion.button key={it.code} onClick={()=>press(it)}
                whileHover={{y:-2}} whileTap={{scale:0.94}}
                aria-label={tr(`Press ${it.code}`, `Premi ${it.code}`)}
                style={{cursor:"pointer",borderRadius:11,padding:"0.5rem 0.2rem 0.38rem",
                  minHeight:48,
                  border:`2px solid ${isOut?pal.warm:pal.bdr}`,
                  background: isOut ? (dark?`${pal.warm}22`:`${pal.warm}12`)
                                    : (dark?"rgba(255,255,255,0.04)":"#fff"),
                  display:"flex",flexDirection:"column",alignItems:"center",gap:"0.12rem"}}>
                <span aria-hidden="true" style={{fontSize:"1.55rem",lineHeight:1}}>{it.icon}</span>
                <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
                  letterSpacing:"0.04em",color:TXT(isOut?pal.warm:pal.ink2, dark)}}>{it.code}</span>
              </motion.button>
            )
          })}
        </div>
      </div>

      {/* the tray */}
      <div style={{borderTop:`2px solid ${pal.bdr}`,padding:"0.8rem 0.9rem",
        background: dark ? "rgba(0,0,0,0.22)" : "rgba(26,24,20,0.055)"}}>
        <div style={{display:"flex",alignItems:"center",gap:"0.7rem",minHeight:"2.6rem"}}>
          {tr(<><span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
            letterSpacing:"0.08em",textTransform:"uppercase",color:pal.ink2,flexShrink:0}}>Tray</span></>, <><span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
            letterSpacing:"0.08em",textTransform:"uppercase",color:pal.ink2,flexShrink:0}}>Vassoio</span></>)}
          {out ? (
            <motion.span key={drops} initial={{y:-26,opacity:0}} animate={{y:0,opacity:1}}
              transition={{type:"spring",stiffness:420,damping:22}}
              style={{display:"flex",alignItems:"center",gap:"0.55rem"}}>
              <span aria-hidden="true" style={{fontSize:"1.8rem",lineHeight:1}}>{out.icon}</span>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",fontWeight:800,
                color:TXT(pal.warm, dark)}}>{out.code}</span>
            </motion.span>
          ) : (
            <span style={{fontSize:"1.2rem",color:pal.ink2,opacity:0.8}}>{tr(<>empty</>, <>vuoto</>)}</span>
          )}
        </div>
        <div role="status" aria-live="polite"
          style={{fontFamily:"'Fraunces',serif",fontSize:"1.25rem",color:pal.ink,
            lineHeight:1.65,marginTop:"0.5rem"}}>
          {!out
            ? <>{tr(<>Find a code and press it.</>, <>Trova un codice e premilo.</>)}</>
            : again
            ? <>{tr(<>Same code, same thing in the tray. It was never going to be anything else.</>, <>Stesso codice, stessa cosa nel vassoio. Non poteva essere nient'altro.</>)}</>
            : <>{tr(<>You pressed <b style={{color:pal.warmT}}>{out.code}</b>, and{" "}
               <b style={{color:pal.warmT}}>{out.code}</b> is what came out. Press it again and
               see what you get.</>, <>Hai premuto <b style={{color:pal.warmT}}>{out.code}</b>, ed è uscito <b style={{color:pal.warmT}}>{out.code}</b>. Premilo di nuovo e guarda che cosa ottieni.</>)}</>}
        </div>
      </div>
    </div>
  )
}

// ── THE MACHINE ─────────────────────────────────────────────────────────────
// SIMONE, ABOUT WHAT THIS REPLACES: "mi fa proprio schifo questa
// presentazione di function ... sarebbe più figo un'animazione o playground
// figo con tipo una scatola in mezzo, da sinistra entrano valori di x e da
// destra escono valori di y, e da lì è chiaro e semplice definire una
// funzione realmente."
// He is right, and it is the better lesson as well as the better page: the
// defining property of a function is not a sentence, it is something you
// catch a machine DOING. So: a box in the middle, numbers you throw in from
// the left, answers that come out on the right, and a log that keeps every
// press. Throw the same number in twice and the honest machine hands back
// the same answer twice — which is the whole definition, discovered rather
// than announced. The jammed machine beside it does not, and that is why
// nobody can build anything on it.
// The four-question sorting list that used to follow ("how tall are you",
// "what is your phone number") is gone with it: same point, made by reading
// instead of by doing, four times over.
function TheMachine({ dark, onProved }) {
  const pal = P(dark)
  const [log, setLog] = useState([])            // {x, y, dup}
  const [flight, setFlight] = useState(null)    // {x, y, stage}
  const [pulse, setPulse] = useState(0)
  const [proved, setProved] = useState(false)
  const INPUTS = [1, 3, 5, 10]
  const f = x => 2 * x + 1

  const send = x => {
    if (flight) return
    try { playSound("tick") } catch {}
    setFlight({ x, y: null, stage: "in" })
  }
  // NOTHING IMPURE INSIDE A STATE UPDATER. The first version of this drew
  // the answer inside setFlight and appended to the log inside setLog, which
  // React is free to run twice: every press landed in the log twice over and
  // the very first feed came back marked "same as last time", because its
  // own duplicate was already sitting there. Both handlers read the current
  // state, work out the one new value, and call each setter once.
  const arrived = () => {
    if (!flight || flight.stage !== "in") return
    setFlight({ ...flight, y: f(flight.x), stage: "out" })
    setPulse(p => p + 1)
  }
  const delivered = () => {
    if (!flight || flight.stage !== "out") return
    const fl = flight
    const dup = log.some(e => e.x === fl.x)
    setLog(L => [...L, { x: fl.x, y: fl.y, dup }].slice(-5))
    if (dup) { setProved(true); onProved && onProved() }
    setFlight(null)
  }

  const repeated = [...log].reverse().find(e => e.dup)
  const col = pal.sage
  const colT = TXT(pal.sage, dark)

  return (
    <div style={{borderRadius:16,border:`2px solid ${col}`,overflow:"hidden",
      background:dark ? `${col}0e` : `${col}07`, marginBottom:"1.1rem"}}>

      {/* THE SECOND MACHINE IS GONE, AND WITH IT THE TWO TABS.
          This playground used to hold two of them side by side, an honest
          one and a jammed one that answered differently to the same number,
          so the reader had to pick a tab before anything could happen and
          then work out which of two things they were looking at. Simone:
          "al momento voglio un playground solo con la funzione che e tale,
          non me ne frega niente che esistono pure quelle non funzionanti,
          quindi organizzala in modo piu bello e chiaro, senza confonderlo
          distinguendo in honest one e jammed one." One machine, its rule on
          the front of it, numbers going in on the left and coming out on
          the right. */}
      {/* the belt */}
      <div style={{position:"relative",height:124,padding:"0 0.6rem",
        display:"grid",gridTemplateColumns:"1fr 1.25fr 1fr",alignItems:"center"}}>
        <div style={{textAlign:"center",fontFamily:"'DM Mono',monospace",
          fontSize:"0.93rem",fontWeight:800,letterSpacing:"0.1em",
          textTransform:"uppercase",color:pal.ink2}}>in</div>

        <motion.div key={pulse} animate={{scale:[1,1.06,1]}} transition={{duration:0.3}}
          style={{height:84,borderRadius:14,border:`2.5px solid ${col}`,
            background: dark ? "#14110d" : "#fff",
            display:"flex",flexDirection:"column",alignItems:"center",
            justifyContent:"center",gap:"0.1rem",
            boxShadow: dark ? `0 6px 20px ${col}33` : `0 5px 16px ${col}22`}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.6rem",fontWeight:800,
            color:colT,lineHeight:1.1}}>f</div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,
            color:pal.ink2}}>2x + 1</div>
        </motion.div>

        <div style={{textAlign:"center",fontFamily:"'DM Mono',monospace",
          fontSize:"0.93rem",fontWeight:800,letterSpacing:"0.1em",
          textTransform:"uppercase",color:pal.ink2}}>{tr(<>out</>, <>esce</>)}</div>

        {/* the number travelling through it */}
        {flight && (
          <motion.div
            initial={{ left: "8%", opacity: 0, scale: 0.7 }}
            animate={ flight.stage === "in"
              ? { left: "44%", opacity: 1, scale: 1 }
              : { left: "88%", opacity: [1, 1, 0], scale: 1 } }
            transition={{ duration: flight.stage === "in" ? 0.42 : 0.52, ease: "easeInOut" }}
            onAnimationComplete={ flight.stage === "in" ? arrived : delivered }
            style={{position:"absolute",top:"50%",translate:"-50% -50%",
              minWidth:48,padding:"0.3rem 0.6rem",borderRadius:10,textAlign:"center",
              background: flight.stage === "in" ? pal.warm : col, color:"#fff",
              fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:800,
              pointerEvents:"none",zIndex:3}}>
            {flight.stage === "in" ? flight.x : flight.y}
          </motion.div>
        )}
      </div>

      {/* what to send in */}
      <div style={{padding:"0 0.9rem 0.9rem"}}>
        <div style={{display:"flex",gap:"0.45rem",flexWrap:"wrap",justifyContent:"center",
          marginBottom:"0.8rem"}}>
          {INPUTS.map(v => (
            <motion.button key={v} whileTap={{scale:0.94}} onClick={()=>send(v)}
              disabled={!!flight}
              aria-label={tr(`send ${v} into the machine`, `manda ${v} nella macchina`)}
              style={{minWidth:58,minHeight:48,borderRadius:12,cursor: flight?"default":"pointer",
                border:`2px solid ${pal.warm}`, opacity: flight ? 0.5 : 1,
                background: dark ? `${pal.warm}16` : `${pal.warm}0c`,
                fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",fontWeight:800,
                color: TXT(pal.warm, dark)}}>
              {v}
            </motion.button>
          ))}
        </div>

        {/* the log: this is where the point is actually made */}
        <div style={{minHeight: log.length ? "3.4rem" : 0}}>
          {log.length === 0 ? null : (
            <div style={{display:"flex",flexDirection:"column",gap:"0.25rem"}}>
              {log.map((e,i) => (
                <motion.div key={i} initial={{opacity:0,x:-6}} animate={{opacity:1,x:0}}
                  style={{display:"flex",alignItems:"baseline",gap:"0.5rem",
                    fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",
                    fontWeight: e.dup ? 800 : 600,
                    color: e.dup ? colT : pal.ink2}}>
                  <span>{e.x}</span><span aria-hidden="true">→</span><span>{e.y}</span>
                  {e.dup && (
                    <span style={{fontFamily:"'Inter',sans-serif",fontSize:"1.03rem",
                      fontWeight:700}}>{tr(<>✓ same as last time</>, <>✓ come l'ultima volta</>)}</span>
                  )}
                </motion.div>
              ))}
            </div>
          )}
        </div>

        {/* the one line that changes as the reader works it out */}
        <div role="status" aria-live="polite"
          style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.65,marginTop:"0.5rem",
            minHeight:"3.3em"}}>
          {log.length === 0
            ? <>{tr(<>Send a number in and watch what comes back out. Then send the same one again.</>, <>Manda dentro un numero e guarda che cosa torna fuori. Poi manda di nuovo lo stesso.</>)}</>
            : repeated
            ? <>{tr(<>Same number in, same number out, and it will do that for ever. That, and nothing
                more, is what the word <b style={{color:colT}}>function</b> means.</>, <>Stesso numero dentro, stesso numero fuori, e lo farà per sempre. Questo, e niente di più, è quello che vuol dire la parola <b style={{color:colT}}>funzione</b>.</>)}</>
            : <>{tr(<>Now send the <b>same number</b> in again.</>, <>Ora manda di nuovo dentro lo <b>stesso numero</b>.</>)}</>}
        </div>
      </div>
    </div>
  )
}

function Fn_S0({next, dark}) {
  const pal = P(dark)
  // Set the moment the reader has thrown the same number into the honest
  // machine twice and seen the same answer come back. That is the discovery
  // the whole slide turns on, so it is what opens the rest of the page.
  const [proved, setProved] = useState(false)
  // The reading after the machine is proved comes in three sittings:
  // 1=why it is worth a chapter, with the dots and the curve  2=the one
  // kind of question a function cannot take.
  const [read, setRead] = useState(0)
  const [pressed, setPressed] = useState(false)

  return <>
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:tr("Press a code, then press the same one again. The whole slide comes out of what happens.", "Premi un codice, poi premi di nuovo lo stesso. Tutta la slide viene da quello che succede.") },
    ]}/>

    <motion.div initial={{opacity:0,y:-6}} animate={{opacity:1,y:0}}>
      <SectionTitle dark={dark} eyebrow={tr("Start here", "Comincia da qui")} accent={pal.warm}>{tr(<>
        What even is a function?
      </>, <>Ma che cos'è una funzione?</>)}</SectionTitle>
    </motion.div>

    {/* THE OPENING, REWRITTEN IN SIMONE'S VOICE (round 110), AND THEN BROKEN
        UP (round 111).
        What stood here first was mine and he said so: "You have used a
        hundred of these today and never called one a function. Press B4 and
        a bar comes out... the interesting part is not the chocolate." It
        tells the reader a fact ABOUT themselves, from outside, and closes on
        a clever turn instead of on the explanation.
        What replaced it was in his voice and still wrong, because I stacked
        all four paragraphs of it before the first thing the reader could
        touch: "hai raggruppato tutto il testo all'inizio e hai creato un
        blocco testuale enorme che nessuno ha voglia di leggere."
        So the scene is drawn and pressed rather than described, and the
        words arrive in short pieces between the things that break them up:
        one paragraph, the machine, the sentence that names it, the rule
        inside it, then the two machines. */}
    <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.35rem",color:pal.ink,
      lineHeight:1.82,marginBottom:"1rem"}}>{tr(<>
      Imagine you are standing in front of a vending machine and you want the chocolate bar.
      You find the code printed under it and you press that code. Go on, press one.
    </>, <>Immagina di stare davanti a un distributore automatico e di volere la barretta di cioccolato. Trovi il codice stampato sotto e premi quel codice. Dai, premine uno.</>)}</div>

    <VendingMachine dark={dark} onPressed={()=>setPressed(true)}/>

    {pressed&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.42rem",fontWeight:700,color:pal.ink,
        lineHeight:1.58,marginBottom:"0.9rem"}}>{tr(<>
        That is a function. You have been using one all along, you have just never been shown it
        this way.
      </>, <>Quella è una funzione. Ne hai sempre usata una, solo che nessuno te l'aveva mai mostrata così.</>)}</div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
        lineHeight:1.85,marginBottom:"1rem"}}>{tr(<>
        A function is exactly that machine: whatever you put into it, it hands you back the one
        thing that belongs to it, and never a second thing.
      </>, <>Una funzione è esattamente quella macchina: qualunque cosa ci metti dentro, ti restituisce l'unica cosa che le appartiene, e mai una seconda.</>)}</div>

      {/* The rule inside the box, set apart from the prose rather than left
          as the third sentence of a paragraph. It is the part people skim
          and it is the part that makes the machine precise. */}
      <div className="kaus-cardx" style={{borderRadius:16,padding:"0.95rem 1.1rem",
        marginBottom:"1rem",borderLeft:`5px solid ${pal.warm}`,
        background:dark?`${pal.warm}14`:`${pal.warm}0b`}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
          letterSpacing:"0.1em",textTransform:"uppercase",color:pal.ink2,marginBottom:"0.3rem"}}>{tr(<>
          What makes it that precise
        </>, <>Che cosa la rende così precisa</>)}</div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
          lineHeight:1.8}}>{tr(<>
          Inside the machine there is a <b style={{color:pal.warmT}}>mathematical law</b>: a rule
          that takes whatever you hand it and does something fixed to it. You decide what goes
          in. The law decides what comes out, and it decides it the same way every single time.
        </>, <>Dentro la macchina c'è una <b style={{color:pal.warmT}}>legge matematica</b>: una regola che prende qualunque cosa le dai e ci fa sopra qualcosa di fisso. Tu decidi che cosa entra. La legge decide che cosa esce, e lo decide nello stesso modo ogni singola volta.</>)}</div>
      </div>

      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
        lineHeight:1.85,marginBottom:"1.1rem"}}>{tr(<>
        Here is one that takes numbers instead of coins. Send something in, see what comes
        back, and then send the same thing again.
      </>, <>Eccone una che prende numeri invece di monete. Manda dentro qualcosa, guarda che cosa torna, e poi manda di nuovo la stessa cosa.</>)}</div>
    </motion.div>}

    {pressed&&<TheMachine dark={dark} onProved={()=>setProved(true)}/>}

    {proved&&<>
    {/* WHAT STOOD HERE, AND WHY IT IS GONE. A second machine, Celsius to
        Fahrenheit, with three buttons on it, directly after the reader had
        just finished working a machine with their own hands. Simone:
        "questo del celsius e inutile, piuttosto renderei piu forte la
        spiegazione su cosa e una funzione e cosa fa". He is right. A second
        example is not a second explanation: it spends the reader's
        attention on a new story and leaves the idea exactly as understood
        as it was. The notation now lands on the machine they have in front
        of them, and the room it frees goes to the thing the slide was
        actually missing, which is why any of this matters at all. */}
    <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
      lineHeight:1.85,marginBottom:"1.1rem"}}>{tr(<>
      Mathematics calls that machine <b style={{color:pal.warmT}}>f</b> and writes one press of
      it as <b style={{fontFamily:"'DM Mono',monospace",color:pal.warmT}}>f(3) = 7</b>, said out
      loud as <i>f of 3 equals 7</i>. The brackets mean{" "}
      <i>hand it a 3 and see what comes back</i>. That is all they have ever meant.
    </>, <>La matematica chiama quella macchina <b style={{color:pal.warmT}}>f</b> e scrive una pressione come <b style={{fontFamily:"'DM Mono',monospace",color:pal.warmT}}>f(3) = 7</b>, che si legge <i>f di 3 uguale 7</i>. Le parentesi vogliono dire <i>dalle un 3 e guarda che cosa torna</i>. È tutto quello che hanno mai voluto dire.</>)}</div>

    {/* THE COLLISION NOBODY WARNS ABOUT. f(3) is the first thing in
        mathematics where brackets do not mean multiply, and the reader has
        spent several years being trained that they do. _TEACHING_STANDARD
        rule 13: the question the reader is holding at this exact moment is
        not what the brackets mean, which the line above answers, it is why
        this looks exactly like the multiplication they already know. Naming
        the collision is what stops it quietly costing them a fortnight. */}
    <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
      lineHeight:1.85,marginBottom:"1.1rem"}}>{tr(<>
      One thing about that line out loud, because it catches nearly everybody:{" "}
      <b style={{color:pal.warmT}}>f(3) is not f times 3.</b> You have read{" "}
      <b style={{fontFamily:"'DM Mono',monospace"}}>2(3)</b> as six for years, so the eye
      arrives at those brackets expecting a multiplication and finds something else
      entirely. Nothing here is being multiplied. The brackets are holding what you
      handed over, and the letter in front of them is the name of the machine you
      handed it to. Mathematics borrowed a mark that was already taken, which is
      nobody’s fault and still worth two seconds of suspicion the first few times
      you meet it.
    </>, <>Una cosa su quella riga letta ad alta voce, perché frega quasi tutti: <b style={{color:pal.warmT}}>f(3) non è f per 3.</b> Per anni hai letto <b style={{fontFamily:"'DM Mono',monospace"}}>2(3)</b> come sei, quindi l'occhio arriva a quelle parentesi aspettandosi una moltiplicazione e trova tutt'altro. Qui non si moltiplica niente. Le parentesi tengono quello che hai dato, e la lettera davanti è il nome della macchina a cui l'hai dato. La matematica ha preso in prestito un segno che era già occupato, il che non è colpa di nessuno e vale comunque due secondi di sospetto le prime volte che lo incontri.</>)}</div>


    {/* ONE PRESS, ONE THING. Proving the machine used to open the whole
        second half of the chapter's first slide at once: six paragraphs,
        the dots-and-curve figure and the pair of questions a function
        cannot take. Read in three sittings instead. */}
    <ContinueButton dark={dark} done={read>=1} step={1} of={2} onClick={()=>setRead(1)}
      color={pal.sage} label={tr("So why is this worth a whole chapter?", "Allora perché vale un capitolo intero?")}/>

    {read>=1&&<>
    {/* ── WHY ANY OF THIS MATTERS ──────────────────────────────────────────
        The slide used to go straight from the notation to the restriction,
        so a reader finished it knowing what a function is and with no idea
        why anybody would want one. Simone, on what has to come after the
        reader has felt the thing: "poi gli dici a cosa serve una funzione e
        perche e indispensabile... e un concetto diffusissimo nella realta e
        moltissime cose possono essere associate a funzioni e quindi
        sottostare a leggi matematiche che vale la pena analizzare e studiare
        per comprenderle realmente." */}
    <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:800,
      color:pal.ink,lineHeight:1.5,marginBottom:"0.5rem"}}>{tr(<>
      So why is this worth a whole chapter?
    </>, <>Allora perché vale un capitolo intero?</>)}</div>
    <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
      lineHeight:1.85,marginBottom:"1rem"}}>{tr(<>
      Because almost nothing you want to know is a single number. A car’s speed right now is a
      number, and a second later it is a different one. What you actually want is the rule
      underneath all of them, the one that answers for any moment you care to name. That rule
      is a function, and once you have it you can stop measuring.
    </>, <>Perché quasi niente di quello che vuoi sapere è un numero solo. La velocità di un'auto in questo momento è un numero, e un secondo dopo è un altro. Quello che vuoi davvero è la regola sotto a tutti, quella che risponde per qualunque istante tu voglia nominare. Quella regola è una funzione, e una volta che ce l'hai puoi smettere di misurare.</>)}</div>

    {/* THE DOTS AND THE CURVE. The paragraph above turns on the difference
        between the moments somebody happened to watch and the rule that was
        running between them, which is a thing to see rather than a thing to
        be told twice. The dots sit exactly on the curve because they are
        computed from it: y = 70 - 40 sin(pi x / 150), sampled every 5 units
        for the path and at five of those x for the dots. */}
    <div className="kaus-cardx" style={{borderRadius:16,padding:"0.95rem 1rem",marginBottom:"1rem",
      border:`1.5px solid ${pal.bdr}`,background:pal.card}}>
      <svg viewBox="-3 -4 306 164" width="100%" focusable="false" role="img"
        aria-label={tr("Five measured dots, with one smooth curve running through every one of them and carrying on in between.", "Cinque punti misurati, con un'unica curva liscia che passa per ognuno e continua anche nel mezzo.")}
        style={{display:"block"}}>
        <path d="M 0 70 L 5 65.82 L 10 61.68 L 15 57.64 L 20 53.73 L 25 50 L 30 46.49 L 35 43.23 L 40 40.27 L 45 37.64 L 50 35.36 L 55 33.46 L 60 31.96 L 65 30.87 L 70 30.22 L 75 30 L 80 30.22 L 85 30.87 L 90 31.96 L 95 33.46 L 100 35.36 L 105 37.64 L 110 40.27 L 115 43.23 L 120 46.49 L 125 50 L 130 53.73 L 135 57.64 L 140 61.68 L 145 65.82 L 150 70 L 155 74.18 L 160 78.32 L 165 82.36 L 170 86.27 L 175 90 L 180 93.51 L 185 96.77 L 190 99.73 L 195 102.36 L 200 104.64 L 205 106.54 L 210 108.04 L 215 109.13 L 220 109.78 L 225 110 L 230 109.78 L 235 109.13 L 240 108.04 L 245 106.54 L 250 104.64 L 255 102.36 L 260 99.73 L 265 96.77 L 270 93.51 L 275 90 L 280 86.27 L 285 82.36 L 290 78.32 L 295 74.18 L 300 70"
          fill="none" stroke={pal.sage} strokeWidth={2.4} strokeLinecap="round" opacity={0.9}/>
        {[[10,61.68],[80,30.22],[150,70],[220,109.78],[290,78.32]].map(([cx,cy],i)=>(
          <circle key={i} cx={cx} cy={cy} r={5.4} fill={pal.warm}
            stroke={dark?"#17140f":"#fffdf7"} strokeWidth={2}/>
        ))}
        {/* A legend that points at the two things rather than naming them in
            a line of its own: the dot is drawn, the curve is drawn, and the
            words sit beside their own mark. */}
        <circle cx={7} cy={133} r={5.4} fill={pal.warm}/>
        <text x={21} y={137.5} fontSize={12.5} fontFamily="'DM Mono',monospace" fill={TXT(pal.warm, dark)}>{tr(<>
          the moments somebody measured
        </>, <>gli istanti che qualcuno ha misurato</>)}</text>
        <path d="M 1 151 L 14 151" stroke={pal.sage} strokeWidth={2.4} strokeLinecap="round"/>
        <text x={21} y={155.5} fontSize={12.5} fontFamily="'DM Mono',monospace" fill={TXT(pal.sage, dark)}>{tr(<>
          the rule running the whole time
        </>, <>la regola che gira tutto il tempo</>)}</text>
      </svg>
    </div>

    <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
      lineHeight:1.85,marginBottom:"0.85rem"}}>{tr(<>
      And that is what makes it indispensable. A handful of measurements only ever tells you
      about the moments somebody happened to watch. A function tells you about all of them at
      once, the ones nobody was there for included.
    </>, <>Ed è questo che la rende indispensabile. Una manciata di misure ti dice solo degli istanti che qualcuno si è trovato a guardare. Una funzione ti dice di tutti insieme, compresi quelli in cui non c'era nessuno.</>)}</div>

    {/* THREE BEATS STOOD HERE, naming what a function lets you ask: for a
        value nobody measured, for where it turns, for which input gave an
        answer. Simone: "le puoi levare perche aggiungono solo scritte ma in
        modo inutile." He is right. Each one is a promise about a later slide
        dressed as an insight, and the paragraph above and the one below
        already carry the claim between them. */}
    <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
      lineHeight:1.85,marginBottom:"1.1rem"}}>{tr(<>
      That is why so much of the world ends up written this way. The moment something is a
      function it is sitting under a mathematical law, and a law is something you can take
      apart, study and rely on. Everything in this chapter is you doing exactly that.
    </>, <>Ecco perché tanta parte del mondo finisce scritta così. Appena qualcosa è una funzione, sta sotto una legge matematica, e una legge è qualcosa che puoi smontare, studiare e su cui puoi contare. Tutto in questo capitolo sei tu che fai esattamente questo.</>)}</div>

    </>}

    {read>=1&&<ContinueButton dark={dark} done={read>=2} step={2} of={2} onClick={()=>setRead(2)}
      color={pal.warm} label={tr("What it refuses to answer", "A che cosa si rifiuta di rispondere")}/>}

    {read>=2&&<>
    {/* A FOUR-QUESTION SORTING LIST USED TO STAND HERE — how tall are you,
        what is your phone number, what is 7 squared, which number squares to
        49, each to be filed as "one answer" or "more than one". Simone:
        "mi chiedi delle cose e poi mi dici una o due risposte a caso, tutta
        quella parte." He is right: the machine above already made that
        judgement something the reader DID, with their hands, twice. Saying
        it again four times in a list is the same lesson served cold.
        What survives is the one case that is worth keeping, because it comes
        back two chapters later as the inverse problem, and it is now a
        question about the machine the reader has just been feeding. */}
    <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:800,
      color:pal.ink,lineHeight:1.5,marginBottom:"0.4rem"}}>{tr(<>
      And here is the one kind of question it cannot take.
    </>, <>Ed ecco l'unico tipo di domanda che non può prendere.</>)}</div>
    <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
      lineHeight:1.85,marginBottom:"0.85rem"}}>{tr(<>
      Here are two questions with exactly the same two numbers in them. Read them both, and
      count the answers.
    </>, <>Ecco due domande con dentro esattamente gli stessi due numeri. Leggile entrambe, e conta le risposte.</>)}</div>

    {/* TWO CELLS RATHER THAN A SEVENTH PARAGRAPH. The whole point is a
        comparison, and a comparison put side by side is read in a second
        and argued with for longer than one written out in a line of prose. */}
    <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(210px, 100%), 1fr))",
      gap:"0.5rem",marginBottom:"0.9rem"}}>
      {[
        {c:pal.sage, q:tr("What is 7 squared?", "Quanto fa 7 al quadrato?"), a:"49", body:<>{tr(<>One answer, today, tomorrow and in
          ten years, and never a second one. A machine can take this.</>, <>Una risposta, oggi, domani e tra dieci anni, e mai una seconda. Una macchina può prendere questa.</>)}</>},
        {c:"#A32D2D", q:tr("Which number squares to 49?", "Quale numero al quadrato fa 49?"), a:tr("7 and −7", "7 e −7"), body:<>{tr(<>Two answers, and
          both of them completely correct. A machine jams on this.</>, <>Due risposte, ed entrambe perfettamente corrette. Su questa una macchina si inceppa.</>)}</>},
      ].map(({c,q,a,body})=>(
        <div key={q} style={{borderRadius:12,padding:"0.75rem 0.9rem",
          border:`2px solid ${c}`,background:dark?`${c}14`:`${c}09`}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.25rem",fontWeight:700,
            color:pal.ink,lineHeight:1.45}}>{q}</div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.6rem",fontWeight:800,
            color:TXT(c, dark),margin:"0.2rem 0 0.3rem"}}>{a}</div>
          <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.6}}>{body}</div>
        </div>
      ))}
    </div>

    <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
      lineHeight:1.85,marginBottom:"0.9rem"}}>{tr(<>
      The second one has two things to give back and no way of choosing between them, so it
      jams. And notice that none of the arithmetic changed between the two cards. Only the
      direction did, and that was enough.
    </>, <>La seconda ha due cose da restituire e nessun modo di scegliere tra loro, quindi si inceppa. E nota che tra le due schede l'aritmetica non è cambiata per niente. È cambiata solo la direzione, ed è bastato.</>)}</div>

    {(
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}>
        {/* The two words, in one sentence of prose, where the reader has just
            used both of them. They were two cards in a glossary before. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
          lineHeight:1.85,marginBottom:"0.9rem"}}>{tr(<>
          So that one restriction, one answer and never two, is the whole of what a function
          promises you, and everything in this chapter is built on top of it. Two words come
          with it, and you have already used both of them without being told their names. The{" "}
          <b style={{color:pal.warmT}}>domain</b> is everything the machine will accept from
          you. The <b style={{color:TXT(pal.sage, dark)}}>range</b> is everything it ever
          actually hands back.
        </>, <>Quindi quell'unica restrizione, una risposta e mai due, è tutto quello che una funzione ti promette, e tutto in questo capitolo è costruito sopra di essa. Con lei vengono due parole, e le hai già usate entrambe senza che nessuno ti dicesse come si chiamano. Il <b style={{color:pal.warmT}}>dominio</b> è tutto quello che la macchina accetta da te. L'<b style={{color:TXT(pal.sage, dark)}}>immagine</b> è tutto quello che restituisce davvero.</>)}</div>

        {/* THE CIRCLE CARD IS GONE. It drew x² + y² = 9, stood the reader at
            x = 0 and found two heights there, which is the same judgement the
            two question cards above have just made with 7 and −7, in the same
            words, one screen earlier. Simone: "era gia tutto chiaro prima e
            questa non aggiunge niente." A second worked instance of a thing
            the reader has already settled is not reinforcement, it is the
            slide refusing to move on. The vertical line test is not lost: it
            is what the reader DID, twice, and it comes back as a real
            question on the families slide. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:600,
          color:pal.ink,lineHeight:1.75,marginBottom:"0.6rem"}}>{tr(<>
          Everything ahead of you is one of these machines, with you at the controls. Nothing
          in this chapter arrives as a rule you are asked to accept. You work the machine
          first, and the rule turns out to be the name of what you have just done.
        </>, <>Tutto quello che ti aspetta è una di queste macchine, con te ai comandi. Niente in questo capitolo arriva come una regola che ti si chiede di accettare. Prima fai funzionare la macchina, e la regola si rivela il nome di quello che hai appena fatto.</>)}</div>

        <Next dark={dark} onClick={next} label={tr("One rule, three rounds →", "Una regola, tre giri →")}/>
      </motion.div>
    )}
    </>}
    </>}
  </>
}

function buildSlides(dark) {
  const pal = P(dark)

  // Every slide below is a component defined outside this function, so
  // nothing here needs local copies of SectionTitle or CC: the two that
  // used to sit here shadowed the module-level versions for a scope that
  // never rendered either of them.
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
  // the chapter (the beliefs panel’s "Take it apart", which knows exactly
  // which slide dismantles the belief). Module skips its own Learn and
  // Practice intro for such a visit, so opening a landing page here offering
  // the same two choices again would mean being sent somewhere and then asked
  // where to go.
  const pal=P(darkMode);const[view,setView]=useState(mode==="practice"?"practice":(sent?"learn":"landing"));const[slide,setSlide]=useState(startSlide||0);const slides=buildSlides(darkMode)
  // A SAVED RESUME POSITION CAN OUTLIVE THE CHAPTER IT POINTS INTO. The
  // index and the chapter’s length are both written to localStorage when the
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
  // `visited` tracks every slide index the reader has reached in this Learn
  // session, and the render below keeps every visited slide mounted forever
  // afterwards (just hidden via CSS `display` when it is not the current
  // one), so its internal state sits there untouched until the reader scrolls
  // back to it. Giving the visible slide’s whole subtree a `key={slide}`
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
  // reader’s first interaction and never gates content, so this wrapper only
  // needs to keep Pi quiet between slide transitions. Auto-speaking a
  // scripted line over the corner overlay the instant a slide mounts is the
  // blocking, speaks-on-mount pattern the standard bans.
  useEffect(()=>{
    piSilence(); stopSpeaking()
  },[])
  function goNext(){if(slide===slides.length-1){onComplete?.();return}stopSpeaking();const nextSlide=Math.min(slide+1,slides.length-1);setSlide(nextSlide);setVisited(v=>v.has(nextSlide)?v:new Set(v).add(nextSlide));scrollPageToTop()}
  function goToPractice(){onComplete?.();onGoToPractice?.()}
  function goPrevOrExit(){ stopSpeaking(); piSilence(); if(slide>0){setSlide(s=>Math.max(s-1,0));scrollPageToTop()}else{setView("landing")} }
  if(view==="landing")return<motion.div initial={{opacity:0,y:16}} animate={{opacity:1,y:0}} style={{maxWidth:720,margin:"0 auto",padding:"1rem"}}>
    <div className="kaus-mast" style={{display:"flex",alignItems:"center",gap:"1rem",flexWrap:"wrap",marginBottom:"1.15rem",paddingTop:"0.3rem"}}>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.9rem,8vw,2.6rem)",fontWeight:500}}>
        <span style={{color:pal.warmT}}>f</span><span style={{color:pal.ink}}>(</span>
        <span style={{color:pal.sageT}}>x</span><span style={{color:pal.ink}}>)=</span>
        <span style={{color:pal.sandT}}>y</span>
      </div>
      {/* The chapter landing carries one flourish beside its own big symbol: a curve, an arc, a row of dots, drawn at 0.6 opacity next to a heading that already names the subject. It illustrates the title rather than adding to it, and every one of the twenty-one chapters has the same one, so none of them is announced. */}
      <svg aria-hidden="true" focusable="false" width="150" height="88" viewBox="0 0 150 88" style={{flexShrink:0,opacity:0.6}}>
        <motion.path d="M 8 66 C 40 8, 70 84, 100 30 S 142 12, 142 12" fill="none" stroke={pal.warm} strokeWidth={3.5} strokeLinecap="round"
          initial={{pathLength:0,opacity:0}} animate={{pathLength:1,opacity:1}} transition={{duration:1.3,ease:"easeInOut",delay:0.25}}/>
      </svg>
    </div>
    <ChapterTitle dark={darkMode} pal={pal}
      title={<>{tr(<>A machine that never<br/>changes its mind.</>, <>Una macchina che non<br/>cambia mai idea.</>)}</>}
      blurb={<>{tr(<><strong style={{color:pal.sageT}}>A rule that gives exactly one answer for each thing you hand it, and never two.</strong> Nearly every law in physics clears that bar. A circle does not, and that failure is the first interesting thing about circles, because it is the reason they need a completely different kind of description.</>, <><strong style={{color:pal.sageT}}>Una regola che dà esattamente una risposta per ogni cosa che le dai, e mai due.</strong> Quasi ogni legge della fisica supera questa soglia. Una circonferenza no, e quel fallimento è la prima cosa interessante delle circonferenze, perché è il motivo per cui hanno bisogno di un tipo di descrizione completamente diverso.</>)}</>}/>
<ChapterDoors n={5} dark={darkMode} pal={pal}
      learnDesc={tr("What a function will take, what it hands back and what it refuses: composition, families, inverses, transformations, symmetry and asymptotes, and rules written in cases.", "Che cosa prende una funzione, che cosa restituisce e che cosa rifiuta: composizione, famiglie, inverse, trasformazioni, simmetria e asintoti, e regole scritte per casi.")}
      practiceDesc={tr("Nothing is timed, so the only pressure is the one you bring.", "Niente è a tempo, quindi l'unica pressione è quella che porti tu.")}
      onLearn={()=>setView("learn")} onPractice={()=>onGoToPractice?.()}/>

    
  </motion.div>
  
  return<div><style>{RANGE_CSS}</style><div style={{display:"flex",alignItems:"center",gap:"1rem",maxWidth:720,margin:"0 auto",marginBottom:"1rem"}}>
        <motion.button whileHover={{x:-2,scale:1.03}} whileTap={{scale:0.96}}
          onClick={goPrevOrExit}
          style={{background:`${pal.warm}14`,border:`1.5px solid ${pal.warm}50`,borderRadius:12,
            padding:"0.5rem 1rem",color:pal.ink,fontSize:"0.93rem",fontWeight:600,
            fontFamily:"'DM Mono',monospace",letterSpacing:"0.1em",
            textTransform:"uppercase",cursor:"pointer",minHeight:40,
            display:"flex",alignItems:"center",gap:"0.4rem",
            boxShadow:`0 2px 8px ${pal.warm}14`,transition:"background 0.15s"}}>{tr(<>
          ← Previous
        </>, <>← Precedente</>)}</motion.button>
        {/* NOTHING BETWEEN THE TWO. There was a progress bar here, and
            before that a hairline doing nothing. Simone: "non mi piace
            proprio la linea colorata che hai messo a sinistra di 4 / 10 per
            far vedere a che punto siamo, non ha senso, lo si sa già con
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
  {/* Every slide the reader has ever reached stays mounted here permanently
      (display:none when it is not the current one) instead of being swapped
      for a fresh instance on every navigation, so Previous genuinely returns
      to exactly how that slide was left. See the `visited` note near the top
      of this component. Framer Motion still plays each slide’s own enter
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
            className="kaus-slidepad" style={{background:pal.card,borderRight: `1px solid ${pal.bdr}`, borderBottom: `1px solid ${pal.bdr}`, borderLeft: `1px solid ${pal.bdr}`,borderTop:`3px solid ${s.accent}`,borderRadius:16,padding:"2.2rem clamp(1.15rem, 4.8vw, 2.4rem)",boxShadow:darkMode?"0 8px 48px rgba(0,0,0,0.5)":"0 8px 48px rgba(0,0,0,0.08)"}}>
            <SlideScope id={"m5s"+i}>{s.content({next:goNext,dark:darkMode,onGoToPractice:goToPractice,onComplete})}</SlideScope>
            <SlideAside n={5} i={i} dark={darkMode} />
          </motion.div>
        </div>
      )
    })}
  </div></div>
}
