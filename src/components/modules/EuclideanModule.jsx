import {L as tr, markItalian } from "../lang"
import { useState, useEffect, useRef, createContext, useContext } from "react"
import { scrollPageToTop } from "../pageTop"
import { motion, AnimatePresence } from "framer-motion"
// No top-level ambient coach line fires from this module: every slide
// narrates itself through its own SlideIntro. `coachSay` is used once, by
// S2's prediction buttons, to answer a call the moment it is made.
import { coachSay, piPresence, piSilence } from "../CoachOverlay"
import { noteRep } from "../trainingLog"
import { stopSpeaking, CoachRead } from "../Coach"
import Coach from "../Coach"
import { CoachGuide, useCoachCompanion, CoachTakeover } from "../CoachCompanion"
import AskBlock from "../AskBlock"
import { litText, whiteOn } from "../textSafe"
import { sliderKeys, sliderAria, say } from "../sliderA11y"
import { useFigK, figPx } from "../slideKit"
import { ChapterTitle, ChapterDoors } from "../ChapterLanding"
import SlideAside from "../SlideAside"
import { sharedAudioCtx } from "../audio"
const P=(dark)=>({ink:dark?"#e8e0d4":"#1a1814",ink2:dark?"#9e9080":"#4a4540",bg2:dark?"#181510":"#f2ede4",bdr:dark?"#2a2620":"#ddd5c8",card:dark?"#1a1714":"#ffffff",warm:dark?"#d4703a":"#c8602a", warmT:dark?"#d97f4f":"#a24c1c",sage:dark?"#4a8070":"#2d5a4e", sageT:dark?"#5b9a8a":"#2d5a4e",sand:dark?"#b89848":"#a8893e", sandT:dark?"#b89848":"#786024",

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
})

// An accent handed back as the colour it has to be when used as TEXT. The raw
// hues are fills, borders and glows; several of them measured under 4.5:1 as
// type, so every label that takes a slide's accent goes through here. Only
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

// ── playSound ─────────────────────────────────────────────────────────────────
// A fresh AudioContext per call is never closed, and one Learn pass through
// this module fires this well over forty times: four proof pieces, four
// construction moves, every pick on eight questions. Browsers cap live
// contexts per document, WebKit at four to six, and past the cap the
// constructor throws, the bare catch swallows it, and every sound in the
// module goes silent for the rest of the session with nothing in the
// console. One context, made on first use and reused, has none of that, and
// resuming it covers the autoplay policy that starts it suspended.
// The context is shared with every other sound in the app. See audio.js:
// each file solving the cap on its own is what put the application past it.
function audioCtx() { return sharedAudioCtx() }
function playSound(t){try{const c=audioCtx();if(!c)return;const o=c.createOscillator(),g=c.createGain();o.connect(g);g.connect(c.destination);if(t==="correct"){o.frequency.value=523;g.gain.setValueAtTime(0.18,c.currentTime);g.gain.exponentialRampToValueAtTime(0.001,c.currentTime+0.4)}else{o.frequency.value=200;g.gain.setValueAtTime(0.12,c.currentTime);g.gain.exponentialRampToValueAtTime(0.001,c.currentTime+0.25)};o.start();o.stop(c.currentTime+0.5);o.onended=()=>{try{o.disconnect();g.disconnect()}catch{}}}catch(e){}}

// ── Anti-repeat picker for coach lines. Pass a ref (useRef(-1)) local to
// the one call-site so the exact same line never lands twice in a row
// there. Mirrors QuadraticModule.jsx's randomVariant verbatim.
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

// Warm, varied correct-answer lines for Pi's in-box reaction: never the
// same literal sentence twice in a row at any one call-site.
// Drawn at random on every question in the chapter, so no line here may
// assume a diagram beside the question (none of the ten has one), a formula
// (three are pure prose), or that the answer is something Euclid settled:
// one of them is Bolyai and Lobachevsky in 1830 and another is Wantzel in
// 1837, and both of those are the chapter's own punchlines.
const CORRECT_LINES = [
  "Yes. And Euclid got there with no algebra at all.",
  "That’s the one, and it was reasoned rather than measured.",
  "Right. You named the rule that licenses it, which is the game here.",
  "Got it. That one step props up about nine other proofs.",
  "Yes, and it holds for every shape of that kind. Every one.",
  "That’s it. This is the bit I had to redraw four times before it stuck.",
  "Right. Seeing it was never going to be enough, and you did not stop there.",
  "Yes. That one has survived everything thrown at it since.",
  "There it is. Nothing in that needed a ruler.",
  "That’s it. Two lines of reasoning and no measurement anywhere.",
  "Correct. The drawing was a suggestion and the argument was the proof, and you used the argument.",
  "Yes. A Greek geometer would have accepted that answer without a word of explanation.",
]
// The same, in Italian.
const CORRECT_LINES_IT = [
  markItalian("Sì. Ed Euclide ci è arrivato senza un briciolo di algebra."),
  markItalian("È quella, e ci sei arrivato ragionando invece che misurando."),
  markItalian("Giusto. Hai nominato la regola che lo autorizza, che è proprio il gioco qui."),
  markItalian("Preso. Quel solo passaggio regge circa nove altre dimostrazioni."),
  markItalian("Sì, e vale per ogni figura di quel tipo. Ognuna."),
  markItalian("È così. Questo è il pezzo che ho dovuto ridisegnare quattro volte prima che mi entrasse in testa."),
  markItalian("Giusto. Vederlo non sarebbe mai bastato, e tu non ti sei fermato lì."),
  markItalian("Sì. Quello è sopravvissuto a tutto quello che gli è stato lanciato contro da allora."),
  markItalian("Eccolo. Niente lì richiedeva un righello."),
  markItalian("È così. Due righe di ragionamento e nessuna misura da nessuna parte."),
  markItalian("Corretto. Il disegno era un suggerimento e l'argomento era la dimostrazione, e tu hai usato l'argomento."),
  markItalian("Sì. Un geometra greco avrebbe accettato quella risposta senza una parola di spiegazione."),
]
// Encouraging, never-scolding wrong-answer lines: a wrong pick is a
// normal step, not a failure.
// A SHARED LINE MAY ASK, NEVER DIAGNOSE. This pool is drawn from at random on
// every wrong pick in the module, so no line in it can know which question it
// landed on. Lines that asserted what the reader had just done were therefore
// bluffing on most of the questions they reached, and a line that asserted how
// many options the card held was false wherever a question has fewer. A line
// may ask, or name something worth checking; the sentence that says what
// actually went wrong is the per-question note, written for its own question,
// and it is the only thing allowed to diagnose.
const EUCL_WRONG_LINES = [
  "No. Say which rule you used before you say which answer you want. In this chapter the rule is the answer.",
  "Not that one. Check that the rule you leaned on points the way you need it to, because the right theorem the wrong way round is a different theorem.",
  "No. Which piece of what you were given is actually doing the work. Usually one of them is, and the rest is scenery.",
  "Not it. Separate what you were told from what merely looks likely. Twenty-three centuries of this subject stand on that distinction.",
  "Not this one. Convincing is not an argument. The reason has to come from a rule you can name out loud.",
  "No. This is where going fast catches people, and it has caught better geometers than either of us.",
  "No. Name the rule that licenses each step. The step you cannot name one for is the step that broke.",
  "No. Check what you were handed against what you were asked for. Half the misses here are answers to a question nobody asked.",
  "Not that. The drawing is a suggestion, never evidence. What in the statement makes it true.",
  "Close. Which angles are equal because a rule says so, and which only look equal in this particular picture.",
]
// The same, in Italian.
const EUCL_WRONG_LINES_IT = [
  markItalian("No. Di' quale regola hai usato prima di dire quale risposta vuoi. In questo capitolo la regola è la risposta."),
  markItalian("Non quella. Controlla che la regola su cui ti sei appoggiato vada nel verso che ti serve, perché il teorema giusto letto al contrario è un altro teorema."),
  markItalian("No. Quale pezzo di quello che ti è stato dato sta davvero facendo il lavoro? Di solito uno solo, e il resto è scenografia."),
  markItalian("Non è questa. Separa quello che ti è stato detto da quello che sembra soltanto probabile. Ventitré secoli di questa materia poggiano su quella distinzione."),
  markItalian("Non questa. Convincente non è un argomento. La ragione deve venire da una regola che sai nominare ad alta voce."),
  markItalian("No. È qui che andare veloci frega la gente, e ha fregato geometri migliori di tutti e due noi."),
  markItalian("No. Nomina la regola che autorizza ogni passaggio. Il passaggio per cui non sai nominarne una è quello che si è rotto."),
  markItalian("No. Confronta quello che ti è stato dato con quello che ti è stato chiesto. Metà degli errori qui sono risposte a una domanda che nessuno ha fatto."),
  markItalian("Non quella. Il disegno è un suggerimento, mai una prova. Che cosa, nell'enunciato, lo rende vero?"),
  markItalian("Quasi. Quali angoli sono uguali perché lo dice una regola, e quali sembrano uguali solo in questo particolare disegno?"),
]

// Every question in this module opens with the same challenge banner, so
// the flavour is what keeps two in a row from looking identical: it
// declares what KIND of moment the question is. There is no pool of generic
// teases behind it. A pool is the dead spot, because a rolled line is about
// neither the question nor the postulate or theorem just shown. A challenge
// either carries a `bridge` written for that question, handing over from
// what the slide has just taught, or Pi says nothing at all.
const CHALLENGE_FLAVOURS = {
  work:    { icon:"🛠",  label:"Put it to work",          rule:"solid"  },
  quick:   { icon:"⚡",  label:"Quick one",               rule:"dotted" },
  trap:    { icon:"🪤",  label:"Mind the trap",           rule:"dashed" },
  predict: { icon:"🔮",  label:"Call it before you look", rule:"solid"  },
  listen:  { icon:"👂",  label:"Were you listening?",     rule:"dotted" },
  prove:   { icon:"🧾",  label:"Prove it",                rule:"double" },
  last:    { icon:"🏁",  label:"Last one on this",        rule:"solid"  },
}
// The same, in Italian.
const CHALLENGE_FLAVOURS_IT = {
  work:    { icon:"🛠",  label:markItalian("Mettilo all'opera"),          rule:"solid"  },
  quick:   { icon:"⚡",  label:markItalian("Una veloce"),               rule:"dotted" },
  trap:    { icon:"🪤",  label:markItalian("Occhio alla trappola"),           rule:"dashed" },
  predict: { icon:"🔮",  label:markItalian("Dillo prima di guardare"), rule:"solid"  },
  listen:  { icon:"👂",  label:markItalian("Stavi ascoltando?"),     rule:"dotted" },
  prove:   { icon:"🧾",  label:markItalian("Dimostralo"),                rule:"double" },
  last:    { icon:"🏁",  label:markItalian("L'ultima su questo"),        rule:"solid"  },
}

// The banner every question in this module opens with: an icon, the words,
// the per-question topic as a filled pill, and a rule under them. All four
// come from the flavour, so the moment announces which kind of moment it
// is, and `flavour` defaults to "work" so a call site that passes none
// still renders.
function ChallengeBanner({col,topic,dark,flavour="work"}){
  const FLAV=tr(CHALLENGE_FLAVOURS, CHALLENGE_FLAVOURS_IT)[flavour]||tr(CHALLENGE_FLAVOURS, CHALLENGE_FLAVOURS_IT).work
  return <>
    <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",
      flexWrap:"wrap",gap:"0.5rem",marginBottom:"0.7rem"}}>
      <div style={{display:"flex",alignItems:"center",gap:"0.55rem"}}>
        <span aria-hidden="true" style={{fontSize:"1.12rem",display:"inline-block",
            lineHeight:1,opacity:0.85}}>{FLAV.icon}</span>
        <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:800,
          letterSpacing:"0.1em",textTransform:"uppercase",color:TXT(col, dark)}}>{FLAV.label}</span>
      </div>
      {topic&&<span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,
        letterSpacing:"0.06em",textTransform:"uppercase",color:TXT(col, dark),
        background:"transparent",border:`1px solid ${col}55`,
        padding:"0.18rem 0.55rem",borderRadius:20}}>{topic}</span>}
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

// The scoped `.mcq-explain strong` rule below turns every <strong> already
// authored into an explanation string into a monospace run tinted in ITS OWN
// inline colour, so computed values and punchlines pop out of the prose with
// no rewriting of content. A literal <style> element is the established
// pattern here; Coach.jsx does the same for its keyframes.
//
// The block is set at reading size, because the reader earned it by
// answering. The point leads, at heading size, right or wrong (see
// `Takeaway`); the working follows under a header that says what it is
// doing; and an emphasised value keeps its monospace and picks up a coloured
// rule underneath, so it stays inside the sentence that gives it meaning
// rather than being chopped out of it by a grey pill.
function ExplainPanel({dark,children}){
  const pal=P(dark)
  return <div className="mcq-explain">
    <style>{`.mcq-explain strong { font-family:'DM Mono',monospace; font-weight:800; color:color-mix(in srgb, currentColor 26%, var(--emph, #2d5a4e)); }`}</style>
    <div style={{display:"flex",alignItems:"center",gap:"0.4rem",marginBottom:"0.55rem"}}>
      {tr(<><span style={{fontSize:"1.12rem"}}>📐</span>
      <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
        letterSpacing:"0.12em",textTransform:"uppercase",color:pal.sageT}}>How it follows</span></>, <><span style={{fontSize:"1.12rem"}}>📐</span><span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
        letterSpacing:"0.12em",textTransform:"uppercase",color:pal.sageT}}>Come ne segue</span></>)}
    </div>
    <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75}}>{children}</div>
  </div>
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

// The slide eyebrow lives here once rather than being repeated inline on
// every slide: a small coloured tick before the words is a graphic anchor
// that reads as "new section" before anything has been read, and the type is
// slightly larger and more widely tracked.
function SlideEyebrow({dark,color,children,upper=true}){
  const pal=P(dark)
  const col=color||pal.warm
  return <div className="kaus-eyebrow" style={{display:"flex",alignItems:"center",gap:"0.55rem",marginBottom:"1.3rem"}}>
    <div style={{width:20,height:3,borderRadius:2,background:col,flexShrink:0}}/>
    <div style={{fontFamily:"'DM Mono',monospace",fontSize:upper?"0.96rem":"1.07rem",fontWeight:700,
      color:TXT(col, dark),letterSpacing:upper?"0.14em":"0.08em",
      textTransform:upper?"uppercase":"none"}}>{children}</div>
  </div>
}

// Per-slide narration that never blocks: Pi has one short line about the
// slide's topic but does NOT speak on mount. It waits silently for the
// reader's first interaction (pointerdown or scroll), speaks once, then gets
// out of the way, and it never gates the content below it. Copied
// near-verbatim from QuadraticModule.jsx's SlideIntro.
function SlideIntro({ dark, beats }) {
  const [open, setOpen] = useState(false)
  const anchorRef = useRef(null)

  // Every slide the reader has visited stays mounted, hidden with
  // display:none, so Previous keeps the answers. This intro arms its
  // listener on `window`, which does not care which slide is on screen, so
  // the click that moves to the next slide is also a pointerdown for the
  // slide being left: that slide opens ITS intro while hidden, and its Coach
  // speaks with priority, which by design interrupts whatever else is
  // talking. Two guides then advance their beats against each other, each
  // killing the other's line, and the box on screen appears, dies mid
  // sentence and comes back. With eight or nine slides per module this
  // compounds.
  //
  // So an intro has to know whether it is the one on screen. A slide hidden
  // with display:none has no offsetParent, while a slide that is merely
  // scrolled past still has one, and that is exactly the distinction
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

  // And if the reader moves on while this intro is still talking, the slide
  // goes display:none but this component stays mounted, so the guide would
  // hold the voice channel and fight the next slide's intro for it. Close it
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

// Option order. The questions that run through this module's shared MCQ are
// dealt inside it; the option rows written out by hand on individual slides
// need the same deal, or the answer sits in the same position for every reader
// and every retry. Each of these lists is keyed by a string, so the deal moves
// the position on screen and nothing else: every comparison still reads the
// key, never a position.
function useDeal(n) {
  return useState(() => {
    const idx = Array.from({length:n}, (_,i)=>i)
    for (let i=n-1; i>0; i--) { const j=Math.floor(Math.random()*(i+1)); [idx[i],idx[j]]=[idx[j],idx[i]] }
    return idx
  })[0]
}

function LevelBadge({dark,label}){const pal=P(dark);return<div style={{background:dark?"rgba(45,90,78,0.15)":"rgba(45,90,78,0.11)",border:`1.5px solid ${pal.sage}`,borderRadius:12,padding:"0.6rem 1rem",marginBottom:"0.8rem",fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",color:pal.sageT,fontWeight:700,textAlign:"center"}}>{label}</div>}
function Next({dark,onClick,label}){const pal=P(dark);return<motion.button data-kaus-next="" data-hold="" whileHover={{y:-2}} whileTap={{scale:0.97}} onClick={() => { onClick && onClick(); scrollPageToTop() }} style={{width:"100%",padding:"0.9rem",background:pal.warmF,border:"none",borderRadius:12,color:"#fff",fontSize:"1.12rem",fontWeight:700,cursor:"pointer",boxShadow:`0 6px 20px ${pal.warm}44`}}>{label||"Continue →"}</motion.button>}
// The closed hint button carries a slow looping pulse-ring and a
// periodically wiggling bulb rather than sitting inert, and the reveal gets
// a gradient header, a spring-in bulb pop and a soft shadow: a small reward
// for asking rather than a plain expand.
// Four hues that identify the four option slots in a challenge, so A, B, C
// and D are told apart by colour and not only by a letter. They are
// deliberately NOT the palette's sage or the wrong-answer red: those two
// mean "correct" and "incorrect" everywhere in this app, and an option must
// not look like it is already telling you the answer before you have picked
// it.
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

// ── EXPLANATION KIT ─────────────────────────────────────────────
// `explanation` as a single paragraph gives every explanation in the project
// the same shape however different its content. These four pieces are the
// vocabulary an explanation is built from instead, and a call site picks the
// one or two that fit ITS idea, which is what keeps each explanation looking
// like itself rather than like a template. See _EXPLANATION_STANDARD.md.
//
//   ExFacts    a row of 2-4 parallel things being contrasted
//   ExSteps    an argument that has to be walked in order
//   ExNote     the aside, the trap, the "watch out"
function ExFacts({ dark, items = [], accent }) {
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

// The steps carry no numbers: numbered boxes make every argument look like
// an assembly manual, and the number tells the reader nothing the order of
// the lines is not already telling them. They hang off one accent rail
// instead, and the final line, where the answer lands, carries the weight.
function ExSteps({dark,steps=[],accent}){
  const pal=P(dark)
  const col=accent||pal.sand
  return <div style={{display:"flex",flexDirection:"column",gap:"0.15rem",marginTop:"0.2rem"}}>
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

// THE WARNING GLYPH USED TO STAND BESIDE THE TEXT, NOT ABOVE IT.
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

function ExNote({dark,children,accent,label=tr("Watch out", "Attenzione")}){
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
        letterSpacing:"0.12em",textTransform:"uppercase",color:pal.ink,marginBottom:0}}>{label}</div>
    </div>
    <div className="kaus-prose" style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.62}}>{children}</div>
  </motion.div>
}

function HintButton({hint,dark,accent, onOpen}){
  const pal=P(dark)
  const[shown,setShown]=useState(false)
  if(!hint)return null
  const col=accent||pal.sand
  return <div style={{marginBottom:"0.9rem"}}>
    {!shown?
      <motion.button whileHover={{scale:1.05,y:-2}} whileTap={{scale:0.96}}
        animate={{boxShadow:[`0 0 0 0 ${col}00`,`0 0 0 7px ${col}22`,`0 0 0 0 ${col}00`]}}
        transition={{boxShadow:{duration:2.4,repeat:Infinity,ease:"easeInOut"}}}
        onClick={()=>{setShown(true);onOpen&&onOpen()}}
        style={{display:"flex",alignItems:"center",gap:"0.55rem",background:dark?`${col}14`:`${col}0a`,
          cursor:"pointer",border:`1.5px solid ${col}`,borderRadius:12,padding:"0.6rem 1.2rem",
          fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",color:pal.ink,fontWeight:700,letterSpacing:"0.04em"}}>
        <motion.span animate={{rotate:[0,-14,12,-8,0]}}
          transition={{duration:1.6,repeat:Infinity,repeatDelay:1.6}}
          style={{fontSize:"1.3rem",display:"inline-block"}}>💡</motion.span>
        {tr(<><span>Need a hint?</span></>, <><span>Ti serve un suggerimento?</span></>)}
      </motion.button>
    :
      <motion.div initial={{opacity:0,y:-8,scale:0.94}} animate={{opacity:1,y:0,scale:1}}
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
              : `linear-gradient(120deg, ${whiteOn(col, 5.6)}, ${whiteOn(col, 4.6)})`,padding:"0.7rem 1.2rem",
            display:"flex",alignItems:"center",gap:"0.6rem"}}>
            <motion.span initial={{scale:0,rotate:-30}} animate={{scale:1,rotate:0}}
              transition={{type:"spring",stiffness:420,damping:14,delay:0.08}}
              style={{fontSize:"1.2rem",display:"inline-block"}}>💡</motion.span>
            {tr(<><span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",color:"#fff",fontWeight:800,
              textTransform:"uppercase",letterSpacing:"0.11em"}}>Hint</span></>, <><span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",color:"#fff",fontWeight:800,
              textTransform:"uppercase",letterSpacing:"0.11em"}}>Suggerimento</span></>)}
          </div>
          {/* The hint payload gets as much attention as the button that
              opens it: the text sits at 1.23rem, it arrives one sentence at
              a time, and anything an author marked with strong gets the
              tinted monospace run the explanation panel already uses, so a
              named theorem or formula inside a hint reads as one. All three
              work on hints that are plain strings, so no call site has to
              change. */}
          {/* Pi hands the hint over himself, and each sentence is its own
              beat, which turns a two-sentence hint into two visible moves
              instead of one grey lump. Pi is silent here on purpose: the
              text beside him IS the delivery, and a second voice reading it
              over the challenge coach would be two Pis at once. */}
          <div className="hint-body kaus-cardx" style={{background:dark?`${col}1c`:`${col}0d`,padding:"1.1rem 1.25rem",
            borderRight: `1.5px solid ${col}`, borderBottom: `1.5px solid ${col}`, borderLeft: `1.5px solid ${col}`,borderTop:"none"}}>
            <style>{`.hint-body strong { font-family:'DM Mono',monospace; font-weight:800; color:color-mix(in srgb, currentColor 26%, var(--emph, #2d5a4e)); }`}</style>
            {/* The beats are a thread rather than digits: a hairline rail
                with a dot on each beat, the same sequence expressed by
                position instead of by notation. The last dot wears a soft
                ring, so the payoff line is marked as the landing point
                without a word. A 0.72rem numeral inside a 22px filled disc
                is too small to read comfortably and too heavy to ignore, so
                it pulls the eye off the sentence without being legible
                itself, and it carries no information either, because two or
                three sentences read top to bottom already ARE in order.

                Each marker sits in a cell exactly one line-height tall and
                centres inside it, so it lands on the first line at any type
                size rather than being nudged there by a hand-tuned margin
                that drifts whenever the type size changes. */}
            {(()=>{
              const parts=(typeof hint==="string"
                ? hint.replace(/([.!?])\s+/g,"$1\u0000").split("\u0000").filter(Boolean)
                : [hint])
              const many=parts.length>1
              const LINE="2.07rem"   // 1.23rem type at 1.68 line-height
              return <div style={{display:"flex",gap:"0.95rem",alignItems:"flex-start"}}>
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
                    return <motion.div key={i}
                      initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}
                      transition={{delay:0.24+i*0.24,type:"spring",stiffness:300,damping:24}}
                      style={{display:"flex",gap:"0.8rem",alignItems:"flex-start",
                        marginTop:i?"0.9rem":0}}>
                      {many&&<span aria-hidden="true" style={{flexShrink:0,width:12,height:LINE,
                        display:"flex",alignItems:"center",justifyContent:"center"}}>
                        <span style={{width:lastOne?11:9,height:lastOne?11:9,borderRadius:"50%",
                          background:col,display:"block",
                          boxShadow:lastOne?`0 0 0 3.5px ${col}2e`:"none"}}/>
                      </span>}
                      <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
                        lineHeight:1.68,display:"block",flex:1,minWidth:0}}>{part}</span>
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
// Optional props on the question card below:
//   `coachTip`  Pi's read of the question: the theorem that applies, the
//               trap, or what to look at first. `CoachRead` renders it
//               under the ask.
//   `takeaway`  the one generalisable line worth carrying forward, on its
//               own tinted "The point" panel above the reasoning.
//   `flavour`   which KIND of challenge this is (see CHALLENGE_FLAVOURS).
//   `bridge`    Pi's hand-over from the lesson above to this question. A
//               different job from `coachTip`: the tip is about the
//               question, the bridge is about the thing the slide has just
//               finished teaching.
// ── The slide verdict ────────────────────────────────────────────────────────
// Every question on a slide reports how it went, first try or not, hint
// opened or not, and Pi reads that back at the foot of the slide, so a slide
// no longer ends the same way whether it was walked straight through or
// fought for twenty minutes.
//
// It is deliberately NOT a score. The slide that had to be returned to gets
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
// Reads its own slide's tally and says one true thing about it. Every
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
        color:TXT("#A32D2D", dark),marginBottom:"0.3rem"}}>{tr(<>where it went</>, <>dove è andato</>)}</div>
      <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.6,
        overflowWrap:"anywhere"}}>{children}</div>
    </motion.div>
  )
}

function MCQInner({given, onHintOpen, q,options,correct,explanation,takeaway,hint,dark,onAnswer,topic=tr("Check the idea", "Controlla l'idea"),accent,coachTip,
  flavour,bridge,
  correctMsgRef:sharedCorrectRef,wrongMsgRef:sharedWrongRef,wrongNote,wrongNotes}){
  const pal=P(dark)
  const col=accent||pal.sand
  const[sel,setSel]=useState(null)
  const[shuffled]=useState(()=>{const idx=options.map((_,i)=>i);for(let i=idx.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[idx[i],idx[j]]=[idx[j],idx[i]]};return idx})
  const newCorrect=shuffled.indexOf(correct)
  const ok=sel===newCorrect
  // Pi's reaction, computed once per pick and reused as both the visible
  // header text and the embedded Coach's `message`, so it is guaranteed
  // visible in this already-guaranteed-visible feedback box whether or not
  // the corner overlay and speech pipeline are working.
  const[reaction,setReaction]=useState("")
  // Anti-repeat refs created fresh inside every instance stop only ONE
  // question repeating itself, never two sibling questions on the same slide
  // independently landing on the same line. A slide mounting several
  // questions at once passes down ONE shared ref pair; a single-question
  // slide passes nothing and keeps its own private refs.
  const localCorrectRef=useRef(-1)
  const localWrongRef=useRef(-1)
  const correctMsgRef=sharedCorrectRef||localCorrectRef
  const wrongMsgRef=sharedWrongRef||localWrongRef
  {/* The challenge is a self-contained arena rather than more page: its own
      bordered, tinted panel with a soft glow in the slide's colour, the
      question in a card of its own, and the options in a responsive grid
      with a hue per letter instead of a scrolling column. A heading, a line
      of prose and a vertical stack of full-width buttons on the lesson's own
      background read as more lesson, not as a moment. */}
  return <div className="kaus-challenge" style={{position:"relative",overflow:"hidden",borderRadius:20,
    border:`2px solid ${col}4d`,padding:"1.25rem clamp(0.8rem, 3.6vw, 1.35rem) 1.35rem",marginTop:"1.2rem",
    background:dark
      ? `linear-gradient(150deg, ${col}16, rgba(0,0,0,0.18) 62%)`
      : `linear-gradient(150deg, ${col}0f, rgba(255,255,255,0.7) 62%)`,
    boxShadow:dark?`0 10px 34px ${col}22`:`0 10px 30px ${col}1a`}}>
    <div aria-hidden="true" style={{position:"absolute",top:-70,right:-60,width:200,height:200,
      borderRadius:"50%",background:col,opacity:dark?0.14:0.09,filter:"blur(60px)",
      pointerEvents:"none"}}/>
    {/* The hand-over first: it is about the lesson just read, so it belongs
        above the banner that announces the test. */}
    <div style={{position:"relative"}}><ChallengeBanner col={col} topic={topic} dark={dark} flavour={flavour}/></div>
    {/* The question, in a card of its own, so it is never mistaken for one
        more paragraph of the lesson. Pi's read of the question sits inside
        this same card, in a block of its own: it is about the ask, so it
        belongs with the ask. */}
    <div className="kaus-cardx" style={{position:"relative",borderRadius:16,padding:"0.95rem 1.1rem",
      border:`1.5px solid ${col}45`,background:dark?"rgba(0,0,0,0.22)":"rgba(255,255,255,0.72)",
      marginBottom:"1rem"}}>
      <AskBlock lead={(sel!==null)?null:(bridge)} node={q} given={given} col={col} dark={dark}/>
      {/* Pi's read of the question, under the ask. `coachTip` is accepted
          by this component and rendered here; destructuring it without
          rendering it leaves every one of these reads written and unseen. */}
      <CoachRead tip={coachTip} answered={sel!==null} dark={dark} col={col} id="euc-mcq"/>
    </div>
    {hint&&<div style={{position:"relative"}}><HintButton hint={hint} dark={dark} accent={col} onOpen={onHintOpen}/></div>}
    <div style={{position:"relative",display:"flex",alignItems:"center",gap:"0.5rem",marginBottom:"0.55rem"}}>
      <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
        letterSpacing:"0.14em",textTransform:"uppercase",color:pal.ink2}}>
        {sel===null?tr(`Pick one of ${options.length}`, `Scegli una delle ${options.length}`):ok?tr("Solved", "Risolta"):tr("Try another", "Provane un'altra")}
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
        const isCorrectPick=isSelected&&i===newCorrect
        const isWrongPick=isSelected&&i!==newCorrect
        const dimmed=ok&&!isSelected   // Dim only once the question is solved. Fading the alternatives after a wrong pick makes them look disabled exactly when the reader should be trying another one.
        let bg=dark?"rgba(255,255,255,0.03)":"#fff",brd=`${hue}55`,txt=pal.ink,fw=600,sh="none"
        if(isCorrectPick){bg=dark?"rgba(45,90,78,0.24)":"rgba(45,90,78,0.1)";brd="#2D5A4E";txt=pal.sage;fw=800;sh="0 6px 20px rgba(45,90,78,0.28)"}
        if(isWrongPick){bg=dark?"rgba(163,45,45,0.22)":"rgba(163,45,45,0.11)";brd="#A32D2D";txt="#A32D2D";fw=800;sh="0 6px 20px rgba(163,45,45,0.22)"}
        return <motion.button key={i}
          initial={{opacity:0,y:14,scale:0.97}}
          animate={isWrongPick
            ? {opacity:1,y:0,scale:1,x:[0,-7,7,-5,5,0]}
            : {opacity:dimmed?0.55:1,y:0,scale:1,x:0}}
          transition={isWrongPick
            ? {x:{duration:0.42}}
            : {delay:0.06+i*0.07,type:"spring",stiffness:290,damping:22}}
          whileHover={!ok?{y:-3,scale:1.02,boxShadow:`0 10px 24px ${hue}3d`}:{}}
          whileTap={!ok?{scale:0.975}:{}}
          onClick={()=>{if(ok)return;setSel(i);if(i===newCorrect){playSound("correct");setReaction(randomVariant(tr(CORRECT_LINES, CORRECT_LINES_IT),correctMsgRef));onAnswer(true)}else{playSound("wrong");setReaction(randomVariant(tr(EUCL_WRONG_LINES, EUCL_WRONG_LINES_IT),wrongMsgRef));onAnswer(false)}}}
          style={{background:bg,border:`2px solid ${brd}`,borderRadius:16,padding:"0.95rem 1.05rem",
            textAlign:"left",color:TXT(txt, dark),fontSize:"1.3rem",fontWeight:fw,cursor:ok?"default":"pointer",
            display:"flex",alignItems:"center",gap:"0.8rem",width:"100%",fontFamily:"inherit",
            lineHeight:1.4,boxShadow:sh}}>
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
    {sel!==null&&<motion.div initial={{opacity:0,y:ok?-4:4}} animate={{opacity:1,y:0}}
      className="kaus-ansx kaus-cardx" style={{position:"relative",marginTop:"1rem",padding:"1.05rem 1.2rem",borderRadius:12,
        background:ok?(dark?"rgba(45,90,78,0.15)":"rgba(45,90,78,0.11)"):(dark?"rgba(163,45,45,0.15)":"rgba(163,45,45,0.11)"),
        border:`2px solid ${ok?"#2D5A4E":"#A32D2D"}`,display:"flex",flexDirection:"column",gap:"0.7rem",
        boxShadow:ok?"0 6px 22px rgba(45,90,78,0.18)":"0 6px 22px rgba(163,45,45,0.15)"}}>
      <div><Coach mood={ok?"correct":"wrong"} message={reaction||(ok?tr("That is the one", "È quella"):tr("Not quite", "Non proprio"))} size={36} showBubble={true} autoSpeak dark={dark}/></div>
      {/* `sel` is the position ON SCREEN after the deal, so it has to be mapped
          back through the order before it can index a source-ordered list. */}
      {!ok && <WrongNote dark={dark}>
        {(wrongNotes && sel!==null && wrongNotes[shuffled[sel]]) || wrongNote}
      </WrongNote>}
      <Takeaway dark={dark}>{takeaway}</Takeaway>
      <ExplainPanel dark={dark}>{explanation}</ExplainPanel>
    </motion.div>}
  </div>
}

// Custom drag-based control for a single continuous value, in place of a
// native <input type="range">. Drag horizontally along the track; snaps to
// `step`.
function DragGauge({dark,value,onChange,min=0,max=100,step=1,disabled,accent,ariaLabel,valueText}){
  const trackRef=useRef(null)
  const[dragging,setDragging]=useState(false)
  const col=accent||(dark?"#d4703a":"#c8602a")
  function valAt(clientX){
    const rect=trackRef.current.getBoundingClientRect()
    const t=Math.min(1,Math.max(0,(clientX - rect.left - 16) / Math.max(1, rect.width - 32)))
    const raw=min+t*(max-min)
    const snapped=Math.round(raw/step)*step
    return Math.round(snapped*1000)/1000
  }
  function down(e){if(disabled)return;e.currentTarget.setPointerCapture(e.pointerId);setDragging(true);onChange(valAt(e.clientX))}
  function move(e){if(dragging&&!disabled)onChange(valAt(e.clientX))}
  function up(){setDragging(false)}
  const pct=Math.min(100,Math.max(0,(value-min)/(max-min)*100))
  return(
    <div ref={trackRef}
      {...sliderKeys({value, min, max, step: step, onChange: onChange, disabled: disabled})}
      {...sliderAria({value, min, max, label: ariaLabel, valueText, disabled: disabled})} onPointerDown={down} onPointerMove={move} onPointerUp={up}
      style={{position:"relative",height:44,borderRadius:12,touchAction:"none",
        background:dark?"#1c1812":"#f2ede4",border:`1.5px solid ${dark?"#3a342c":"#ddd5c8"}`,
        cursor:disabled?"default":"pointer",opacity:disabled?0.6:1}}>
      <div style={{position:"absolute",left:0,top:0,bottom:0,width:`calc(${pct}% + ${(16 - pct*32/100).toFixed(2)}px)`,
        borderRadius:"14px 0 0 14px",background:dark?`${col}3a`:`${col}26`}}/>
      <motion.div animate={{left:`calc(${pct}% + ${(16 - pct*32/100).toFixed(2)}px)`}} transition={dragging?{duration:0}:{type:"spring",stiffness:420}}
        style={{position:"absolute",top:"50%",width:32,height:32,borderRadius:"50%",boxSizing:"border-box",
          background:col,border:"2.5px solid #fff",boxShadow:"0 3px 10px rgba(0,0,0,0.32)",
          transform:"translate(-50%,-50%)",pointerEvents:"none"}}/>
    </div>
  )
}

// ── S1: The five axioms ───────────────────────────────────────────────────────
// Every interactive element states, in one short line each: what it lets you
// change, what to watch while you change it, and what it proves. A playground
// that cannot answer the third one is a toy. Three chips, the third carrying
// the weight.

function Eucl_S1({next,dark}){
  // THE FIVE CARDS AND THEIR OPEN/CLOSED STATE LEFT WITH THEM. openWhy and
  // toggleWhy stayed behind when the postulates were split onto Eucl_S1B,
  // which is state nothing on this slide reads: dead, and the kind of dead
  // that reads as live to the next person in the file.
  const pal=P(dark)
  // No selector state, and none is wanted. The five postulates sat first
  // behind a "show me the five" button and then behind a I to V tab strip
  // that showed one card at a time, so a slide whose entire subject is the
  // five postulates handed a reader who tapped nothing exactly one of them,
  // and opening the second hid the first. All five are rendered stacked, so
  // there is no current card, no pager and nothing to remember having read.
  const[ans,setAns]=useState(null)
  const ok=ans
  // THE CHALLENGE AT THE TOP OF THIS SLIDE IS "REBUILD GEOMETRY FROM
  // ABSOLUTE ZERO", AND THE SLIDE THEN DID IT FOR YOU.
  // Measured against the other twenty one chapters, this was the worst
  // opening in the project: 774 words arrived before the reader could
  // touch anything, and the blueprint at the top, which is the one place
  // the chapter's whole claim actually happens, played itself on a timer
  // while they watched. The five postulates below are NOT gated, and that
  // decision stands: the subject of the slide is the five, and hiding them
  // behind a tap or a pager was tried twice and was worse both times. What
  // changed is the thirty seconds before them. The construction is run by
  // hand now, three presses, and the line underneath names what the three
  // presses were only once they have been made. Act, then the name.
  const[built,setBuilt]=useState(0)
  const BUILD_STEP=[tr("draw a line from A to B", "traccia una retta da A a B"),tr("swing an arc from each end", "fai girare un arco da ogni estremo"),tr("join C to both ends", "unisci C a entrambi gli estremi")]
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",8000)},[])



  // Pi watched this question in silence before. A miss now brings a real
  // hand on the first attempt, because a second blind guess teaches nothing.
  const pi = useCoachCompanion({ dark, wrongThreshold: 1 })

  return <>
    <CoachTakeover {...pi.takeoverProps}/>
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:tr("Five assumptions. Everything else in this chapter is borrowed against them.", "Cinque assunzioni. Tutto il resto di questo capitolo è preso in prestito contro di loro.") },
    ]}/>
    {/* ── Hook, compass & straightedge blueprint ─── */}
    <motion.div initial={{opacity:0}} animate={{opacity:1}} transition={{duration:0.5}}>
      <div style={{marginBottom:"1rem"}}>
        <motion.div initial={{opacity:0,y:-12}} animate={{opacity:1,y:0}} transition={{delay:0.1}}>
          <SlideEyebrow dark={dark} color={pal.warm} upper>{tr(<>300 BC · Alexandria · Euclid</>, <>300 a.C. · Alessandria · Euclide</>)}</SlideEyebrow>
        </motion.div>
        {/* THREE SENTENCES USED TO SIT INSIDE ONE HEADING, which at phone
            width wrapped into four lines and broke mid-sentence twice. The
            claim stays in the heading; the condition it is made under drops
            below it in mono, which is where this project puts a line that
            qualifies a title. */}
        <motion.div initial={{opacity:0,y:-8}} animate={{opacity:1,y:0}} transition={{delay:0.25}}
          style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.52rem,6.2vw,1.88rem)",fontWeight:800,
            color:pal.ink,lineHeight:1.22,letterSpacing:"-0.015em"}}>{tr(<>
          You have to rebuild geometry. <span style={{color:pal.warmT}}>All of it.</span></>, <>Devi ricostruire la geometria. <span style={{color:pal.warmT}}>Tutta.</span></>)}
        </motion.div>
        <motion.div initial={{opacity:0,y:-6}} animate={{opacity:1,y:0}} transition={{delay:0.35}}
          style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,
            color:pal.warmT,letterSpacing:"0.04em",marginTop:"0.45rem"}}>{tr(<>
          Starting from absolute zero.
        </>, <>Partendo dallo zero assoluto.</>)}</motion.div>
      </div>

      {/* Blueprint sheet, an aged construction drawing. The hero is a
          straightedge segment and two compass swings converging into a
          triangle, drawn stroke by stroke, rather than a big centred
          callout card. */}
      <motion.div initial={{opacity:0,scale:0.97}} animate={{opacity:1,scale:1}} transition={{delay:0.35}}
        style={{borderRadius:12,padding:"1.1rem 1rem 0.9rem",marginBottom:"1rem",position:"relative",
          background:dark
            ? `repeating-linear-gradient(0deg, #1c1812 0px, #1c1812 23px, ${pal.bdr}25 24px), repeating-linear-gradient(90deg, #1c1812 0px, #1c1812 23px, ${pal.bdr}25 24px)`
            : `repeating-linear-gradient(0deg, #fbf6ea 0px, #fbf6ea 23px, ${pal.bdr}55 24px), repeating-linear-gradient(90deg, #fbf6ea 0px, #fbf6ea 23px, ${pal.bdr}55 24px)`,
          border:`1.5px solid ${pal.sand}`,boxShadow:"0 8px 22px rgba(0,0,0,0.14)"}}>
        {/* corner ticks, like a drafting sheet */}
        <div style={{position:"absolute",top:4,left:4,width:9,height:9,
          borderTop:`2px solid ${pal.warm}`,borderLeft:`2px solid ${pal.warm}`,opacity:0.6}}/>
        <div style={{position:"absolute",top:4,right:4,width:9,height:9,
          borderTop:`2px solid ${pal.warm}`,borderRight:`2px solid ${pal.warm}`,opacity:0.6}}/>
        <div style={{position:"absolute",bottom:4,left:4,width:9,height:9,
          borderBottom:`2px solid ${pal.warm}`,borderLeft:`2px solid ${pal.warm}`,opacity:0.6}}/>
        <div style={{position:"absolute",bottom:4,right:4,width:9,height:9,
          borderBottom:`2px solid ${pal.warm}`,borderRight:`2px solid ${pal.warm}`,opacity:0.6}}/>

        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",color:pal.ink2,fontWeight:700,
          textTransform:"uppercase",letterSpacing:"0.12em",textAlign:"center",marginBottom:"0.4rem",opacity:0.8}}>{tr(<>
          Construction No. 1 · a triangle from nothing
        </>, <>Costruzione n. 1 · un triangolo dal nulla</>)}</div>

        {/* The card above calls this Construction No. 1, a triangle from
            nothing, and the caption under it draws the moral. The drawing
            itself is the sequence: a segment, two compass swings, and the
            one place they cross. A reader who gets only the title and the
            moral never learns that the apex was FOUND rather than placed,
            which is the whole of why Euclid needed a compass at all. */}
        <svg role="img" aria-label={tr("A straightedge segment drawn between two marked points A and B. Two dashed compass arcs swing up from A and from B and cross at a single place above the segment, and that crossing is marked C. Two more straight lines then join C back down to A and to B, closing a triangle. Nothing was measured anywhere.", "Un segmento tracciato con la riga tra due punti segnati A e B. Due archi di compasso tratteggiati salgono da A e da B e si incrociano in un unico punto sopra il segmento, e quell'incrocio è segnato C. Altre due rette uniscono poi C ad A e a B, chiudendo un triangolo. Non è stato misurato niente da nessuna parte.")}
          viewBox="0 0 240 150" width="100%" style={{display:"block",maxWidth:320,margin:"0 auto"}}>
          {/* the straightedge segment */}
          {built>=1 && (
          <motion.line x1={50} y1={122} x2={190} y2={122} stroke={pal.ink} strokeWidth={2.5} strokeLinecap="round"
            initial={{pathLength:0,opacity:0}} animate={{pathLength:1,opacity:1}} transition={{duration:0.6}}/>
          )}
          <circle cx={50} cy={122} r={4} fill={pal.warm}/>
          <circle cx={190} cy={122} r={4} fill={pal.warm}/>
          <text x={44} y={141} fontSize={14} fontFamily="DM Mono" fill={pal.ink2} textAnchor="middle" fontWeight="bold">A</text>
          <text x={196} y={141} fontSize={14} fontFamily="DM Mono" fill={pal.ink2} textAnchor="middle" fontWeight="bold">B</text>

          {/* the two compass swings, converging */}
          {/* Real arcs, radius 118 about A(50,122) and B(190,122), which is
              |AC| = |CB|. The quadratic curves these replace ran from a
              distance of 27.7 to a distance of 118 from their own centre, so
              no single compass opening could have drawn either one, which is
              the whole claim the picture is making. */}
          {built>=2 && (<>
          <motion.path d="M 70.5 5.8 A 118 118 0 0 1 156.9 72.1" fill="none" stroke={pal.sage} strokeWidth={2} strokeDasharray="3,3"
            initial={{pathLength:0,opacity:0}} animate={{pathLength:1,opacity:1}} transition={{duration:0.7}}/>
          <motion.path d="M 169.5 5.8 A 118 118 0 0 0 83.1 72.1" fill="none" stroke={pal.sage} strokeWidth={2} strokeDasharray="3,3"
            initial={{pathLength:0,opacity:0}} animate={{pathLength:1,opacity:1}} transition={{duration:0.7,delay:0.2}}/>
          </>)}

          {/* apex, revealed once both swings meet */}
          {built>=2 && (<>
          <motion.circle cx={120} cy={27} r={4} fill={"#7050d0"}
            initial={{scale:0}} animate={{scale:1}} transition={{delay:0.8,type:"spring",stiffness:400}}/>
          <motion.text x={120} y={15} fontSize={14} fontFamily="DM Mono" fill={"#7050d0"} textAnchor="middle" fontWeight="bold"
            initial={{opacity:0}} animate={{opacity:1}} transition={{delay:0.95}}>C</motion.text>
          </>)}

          {/* the final triangle, drawn last */}
          {built>=3 && (<>
          <motion.line x1={50} y1={122} x2={120} y2={27} stroke={pal.warm} strokeWidth={2.5} strokeLinecap="round"
            initial={{pathLength:0,opacity:0}} animate={{pathLength:1,opacity:1}} transition={{duration:0.5}}/>
          <motion.line x1={190} y1={122} x2={120} y2={27} stroke={pal.warm} strokeWidth={2.5} strokeLinecap="round"
            initial={{pathLength:0,opacity:0}} animate={{pathLength:1,opacity:1}} transition={{duration:0.5,delay:0.15}}/>
          </>)}
        </svg>

        {built<3 && (
          <div style={{display:"flex",justifyContent:"center",marginTop:"0.6rem"}}>
            <button type="button" onClick={()=>setBuilt(b=>b+1)}
              style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
                letterSpacing:"0.04em",borderRadius:999,padding:"0.62rem 1.2rem",minHeight:44,
                // whiteOn, not TXT: one moves a colour so it can be read ON
                // the page, the other walks a fill down until white clears
                // the bar on it. White on the dark theme's lifted warm read
                // 2.96.
                cursor:"pointer",color:"#fff",background:whiteOn(pal.warm),
                border:`1.5px solid ${pal.warm}`}}>
              {BUILD_STEP[built]} &rarr;
            </button>
          </div>
        )}

        <div role="status" aria-live="polite"
          style={{textAlign:"left",fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:600,
            color:pal.ink,marginTop:"0.55rem",padding:"0 0.4rem",lineHeight:1.6,minHeight:"3.2em"}}>
          {/* "and nothing else is allowed" and "and nothing else" were the same
              four words twice inside twenty-four. One of them goes, and the
              sentence says which two instruments instead. */}
          {built===0 && <>{tr(<>Two dots on a sheet. Build a triangle on them with a straightedge
            and a compass, and nothing else.</>, <>Due punti su un foglio. Costruisci un triangolo su di essi con una riga e un compasso, e nient'altro.</>)}</>}
          {built===1 && <>{tr(<>One straight line between two points. That is the first thing you
            were allowed to do, and it is about to matter that nobody measured it.</>, <>Una retta tra due punti. È la prima cosa che ti era permesso fare, e tra poco conterà che nessuno l'abbia misurata.</>)}</>}
          {built===2 && <>{tr(<>Two swings of the same compass opening, and they cross in one
            place. <b style={{color:TXT(pal.warm, dark)}}>Nobody chose that corner.</b> It
            was already there.</>, <>Due giri con la stessa apertura del compasso, e si incrociano in un punto solo. <b style={{color:TXT(pal.warm, dark)}}>Nessuno ha scelto quel vertice.</b> Era già lì.</>)}</>}
          {/* THIS LINE SAID THE SECOND ONE AGAIN. Step two already gave the
              reader "Nobody chose that corner. It was already there", and
              step three answered with "a corner appears that nobody placed".
              The third press closes the triangle, so that is what it says. */}
          {built>=3 && <>{tr(<>A closed triangle, out of two dots and two instruments.{" "}
            <b style={{color:TXT(pal.warm, dark)}}>Nothing was measured.</b></>, <>Un triangolo chiuso, da due punti e due strumenti. <b style={{color:TXT(pal.warm, dark)}}>Non è stato misurato niente.</b></>)}</>}
        </div>

        {/* The naming comes after the doing, which is the house rule of
            every chapter in this project and was the one thing this slide
            did backwards. */}
        {built>=3 && (
          <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
            style={{textAlign:"center",fontSize:"1.12rem",color:pal.ink2,marginTop:"0.5rem",
              padding:"0 0.4rem",lineHeight:1.6}}>{tr(<>
            You just used three permissions without being told their names. Euclid wrote
            down five, and you have met the first three already.
          </>, <>Hai appena usato tre permessi senza che ti dicessero come si chiamano. Euclide ne ha scritti cinque, e i primi tre li hai già incontrati.</>)}</motion.div>
        )}
      </motion.div>

      {/* Annotation strip, a spec sheet clipped to the blueprint rather
          than a grid of bordered cards. */}
      <motion.div initial={{opacity:0,y:10}} animate={{opacity:1,y:0}} transition={{delay:1}}
        style={{marginBottom:"1rem"}}>
        {/* One lead line, then the four criteria as their own rows. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.75,marginBottom:"0.7rem"}}>{tr(<>
          A triangle that <em>looks</em> right proves nothing. Euclid wanted <b style={{color:pal.sandT,fontWeight:800}}>starting rules nobody could argue with</b>, and he made every one of them pass four tests.
        </>, <>Un triangolo che <em>sembra</em> giusto non dimostra niente. Euclide voleva <b style={{color:pal.sandT,fontWeight:800}}>regole di partenza che nessuno potesse contestare</b>, e le fece passare tutte da quattro prove.</>)}</div>
        <div style={{borderTop:`1px dashed ${pal.bdr}`}}>
          {[
            {n:"01",col:pal.warm,label:tr("Undeniable", "Innegabile"),desc:tr("Say no to it and you sound absurd.", "Se dici di no, sembri assurdo.")},
            {n:"02",col:pal.sage,label:tr("Necessary", "Necessario"),desc:tr("Take it away and a theorem you need dies with it.", "Toglilo e un teorema che ti serve muore con lui.")},
            {n:"03",col:"#7050d0",label:tr("Independent", "Indipendente"),desc:tr("If the other four can prove it, it was never an axiom.", "Se gli altri quattro riescono a dimostrarlo, non è mai stato un assioma.")},
            {n:"04",col:"#c03050",label:tr("Minimal", "Minimo"),desc:tr("As few as he could manage. He undershot: his very first proof quietly assumes two circles meet, and nobody wrote down what he was using unsaid for another 2200 years.", "Il meno possibile. Ne ha messi troppo pochi: la sua primissima dimostrazione dà per scontato, in silenzio, che due circonferenze si incontrino, e nessuno ha scritto che cosa stava usando senza dirlo per altri 2200 anni.")},
          ].map((t,i)=>(
            <motion.div key={t.n} initial={{opacity:0,x:-8}} animate={{opacity:1,x:0}} transition={{delay:1.15+i*0.1}}
              style={{display:"flex",alignItems:"baseline",gap:"0.8rem",padding:"0.55rem 0.1rem",
                borderBottom:`1px dashed ${t.col}40`}}>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",color:TXT(t.col, dark),
                fontWeight:800,flexShrink:0,width:24}}>{t.n}</span>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",color:TXT(t.col, dark),
                fontWeight:800,flexShrink:0}}>{t.label}</span>
              <span style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.5}}>{t.desc}</span>
            </motion.div>
          ))}
        </div>
      </motion.div>

      {/* The core concept, stamped like a seal on the blueprint rather
          than a rectangular callout box. */}
      <motion.div initial={{opacity:0,scale:0.7,rotate:-14}} animate={{opacity:1,scale:1,rotate:-6}}
        transition={{delay:1.7,type:"spring",stiffness:200}}
        style={{width:162,height:162,borderRadius:"50%",margin:"0 auto 1.2rem",
          border:`3px double ${pal.warm}`,display:"flex",flexDirection:"column",
          alignItems:"center",justifyContent:"center",textAlign:"center",padding:"0.55rem",
          background:dark?`${pal.warm}12`:`${pal.warm}08`}}>
        <div style={{fontSize:"1.3rem",marginBottom:"0.2rem"}}>📐</div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:800,color:pal.warmT,lineHeight:1.25}}>{tr(<>
          Euclid’s Answer
        </>, <>La risposta di Euclide</>)}</div>
        {/* One run of text wrapped wherever it ran out of room, which put the
            arrow at the head of its own line, pointing at nothing, and left
            the last word against the ring. The two sides of the arrow are now
            their own rows, the arrow is locked to the row it belongs to, and
            the smaller type and the wider ring keep the whole block clear of
            the border. */}
        <div style={{maxWidth:136,fontFamily:"'DM Mono',monospace",fontSize:"max(12.4px, 0.78rem)",color:TXT(pal.warm, dark),fontWeight:800,
          textTransform:"uppercase",letterSpacing:0,marginTop:"0.28rem",lineHeight:1.35}}>
          <div style={{whiteSpace:"nowrap"}}>{tr(<>5 postulates →</>, <>5 postulati →</>)}</div>
          <div>{tr(<>hundreds of theorems</>, <>centinaia di teoremi</>)}</div>
        </div>
      </motion.div>

      {/* The "show me the five →" button stood here. It promised the five
          postulates and they are below it, so the promise was the only thing
          between the reader and the list. The five run straight on from the
          seal instead, and nothing on the way down needs a tap. */}
    </motion.div>

    {/* The five postulates the construction was standing on come next, on a
        slide of their own. This one ends where the construction ends. */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.5}}>
      <Next dark={dark} onClick={next} label={tr("The five it was standing on →", "I cinque su cui poggiava →")}/>
    </motion.div>
  </>
}

// ── S1B: the five postulates, and the one that can be swapped ────────────────
// SPLIT OUT OF S1, WHICH WAS THE TALLEST SLIDE IN THE APP at 6,713px, a
// screen and a half past the alarm and nearly four times the model chapter.
// Nothing is cut and nothing is reordered. What left is the second half of
// what that slide was doing: S1 is now the thirty seconds in which a reader
// builds an equilateral triangle with their own three presses and is told
// afterwards what the three presses were, and this is the five decisions
// that construction was standing on, with the question about which of them
// can be pulled out. One slide, one idea, carried to the end.
function Eucl_S1B({next,dark}){
  const pal=P(dark)
  const pi=useCoachCompanion({dark, wrongThreshold:1})
  const [openWhy, setOpenWhy] = useState(() => new Set([0, 4]))
  const toggleWhy = i => setOpenWhy(p => { const n = new Set(p); n.has(i) ? n.delete(i) : n.add(i); return n })
  const[ans,setAns]=useState(null)
  const ok=ans
  // FIVE DRAWINGS, FIVE MEASUREMENTS. Each is its own svg with its own
  // viewBox (four at 260, the parallel one at 250), so one shared k would
  // be wrong for the odd one out and leave its labels under the floor. The
  // sizes written below are what the drawings were made with; figPx keeps
  // them at 390 and wider and only grows them where a narrow screen would
  // otherwise push the type under 11.5px.
  const pRefs = [useRef(null), useRef(null), useRef(null), useRef(null), useRef(null)]
  const pK = [useFigK(pRefs[0]), useFigK(pRefs[1]), useFigK(pRefs[2]), useFigK(pRefs[3]), useFigK(pRefs[4])]
  const svgs=[
    // Five drawings, one per postulate, each sitting between the postulate's
    // name above it and its formal statement below. They are not decoration:
    // each one is the postulate acted out, and the caption inside it is part
    // of the drawing, which under role="img" would otherwise disappear. So
    // each label carries what is drawn and the words drawn on it.
    (col)=><svg ref={pRefs[0]} role="img" aria-label={tr("Two dots, A and B, joined by a single straight segment, captioned: exactly one straight line.", "Due punti, A e B, uniti da un unico segmento, con la didascalia: esattamente una retta.")}
      viewBox="0 0 260 100" width="100%" style={{display:"block"}}>
      <line x1={50} y1={50} x2={210} y2={50} stroke={col} strokeWidth={3} strokeLinecap="round"/>
      <circle cx={50} cy={50} r={8} fill={col}/>
      <circle cx={210} cy={50} r={8} fill={col}/>
      <text x={50} y={80} fontSize={figPx(11.8, pK[0], 14)} fontFamily="DM Mono" fill={col} textAnchor="middle" fontWeight={700}>A</text>
      <text x={210} y={80} fontSize={figPx(11.8, pK[0], 14)} fontFamily="DM Mono" fill={col} textAnchor="middle" fontWeight={700}>B</text>
      <text x={130} y={26} fontSize={figPx(11.8, pK[0], 14)} fontFamily="DM Mono" fill={col} textAnchor="middle" opacity={0.9} fontWeight="bold">{tr(<>exactly one straight line</>, <>esattamente una retta</>)}</text>
    </svg>,
    (col)=><svg ref={pRefs[1]} role="img" aria-label={tr("A short solid segment between two dots, with a faint dashed line carrying straight on past both ends to an arrowhead on each side, captioned: extends forever in both directions.", "Un breve segmento pieno tra due punti, con una linea tratteggiata tenue che prosegue dritta oltre entrambi gli estremi fino a una freccia da ogni lato, con la didascalia: si prolunga all'infinito in entrambe le direzioni.")}
      viewBox="0 0 260 90" width="100%" style={{display:"block"}}>
      <line x1={10} y1={45} x2={250} y2={45} stroke={col} strokeWidth={2.5} strokeDasharray="8,5" opacity={0.35}/>
      <line x1={70} y1={45} x2={190} y2={45} stroke={col} strokeWidth={4} strokeLinecap="round"/>
      <circle cx={70} cy={45} r={7} fill={col}/>
      <circle cx={190} cy={45} r={7} fill={col}/>
      <polygon points="8,45 20,39 20,51" fill={col} opacity={0.35}/>
      <polygon points="252,45 240,39 240,51" fill={col} opacity={0.35}/>
      {/* SVG TEXT DOES NOT WRAP, IT IS CUT. Thirty-three characters of this
          face come to 304 units in a 260-unit frame, centred, so the caption
          lost a letter off each end: "xtends forever in both direction" on
          the card whose point is that a line has no ends. Shortening the
          caption is the fix that costs nothing, since the frame cannot grow
          without taking the type under the size a label may not go under,
          and the sentence it was abbreviating is in the label above. */}
      <text x={130} y={20} fontSize={figPx(11.8, pK[1], 14)} fontFamily="DM Mono" fill={col} textAnchor="middle" opacity={0.9} fontWeight="bold">{tr(<>forever in both directions</>, <>all'infinito in entrambe le direzioni</>)}</text>
    </svg>,
    (col)=><svg ref={pRefs[2]} role="img" aria-label={tr("A circle drawn solid round a marked centre, with a dashed radius labelled r, and two fainter dashed circles round the same centre, one smaller and one larger, captioned: any centre, any radius.", "Una circonferenza piena attorno a un centro segnato, con un raggio tratteggiato etichettato r, e due circonferenze tratteggiate più tenui attorno allo stesso centro, una più piccola e una più grande, con la didascalia: qualunque centro, qualunque raggio.")}
      viewBox="0 0 260 160" width="100%" style={{display:"block"}}>
      <circle cx={130} cy={85} r={48} fill="none" stroke={col} strokeWidth={3}/>
      {/* Everything in this group sits 20px lower in a 160-tall frame: at
          cy = 65 in a 120-tall box the outer ring ran −3 to 133 and was
          sliced flat top and bottom, on the one card whose caption is "any
          radius". */}
      <circle cx={130} cy={85} r={6} fill={col}/>
      <line x1={130} y1={85} x2={174} y2={70} stroke={col} strokeWidth={2} strokeDasharray="4,3" opacity={0.7}/>
      <text x={151} y={67} fontSize={17} fontFamily="DM Mono" fill={col} fontWeight="bold">r</text>
      <circle cx={130} cy={85} r={25} fill="none" stroke={col} strokeWidth={1.5} strokeDasharray="3,4" opacity={0.3}/>
      <circle cx={130} cy={85} r={68} fill="none" stroke={col} strokeWidth={1.5} strokeDasharray="3,4" opacity={0.18}/>
      <text x={130} y={16} fontSize={figPx(11.8, pK[2], 14)} fontFamily="DM Mono" fill={col} textAnchor="middle" opacity={0.9} fontWeight="bold">{tr(<>any centre · any radius</>, <>qualunque centro · qualunque raggio</>)}</text>
    </svg>,
    (col)=><>
      <svg ref={pRefs[3]} role="img" aria-label={tr("Two right angles side by side with an equals sign between them. The left one stands square to the page, the right one is the same corner tilted over, and each carries a small square in its corner and the label 90 degrees.", "Due angoli retti affiancati con un segno di uguale in mezzo. Quello a sinistra è dritto rispetto alla pagina, quello a destra è lo stesso angolo inclinato, e ognuno porta un quadratino nell'angolo e l'etichetta 90 gradi.")}
        viewBox="0 0 260 100" width="100%" style={{display:"block"}}>
        <line x1={30} y1={78} x2={95} y2={78} stroke={col} strokeWidth={3} strokeLinecap="round"/>
        <line x1={30} y1={78} x2={30} y2={22} stroke={col} strokeWidth={3} strokeLinecap="round"/>
        <rect x={30} y={66} width={12} height={12} fill="none" stroke={col} strokeWidth={2}/>
        <text x={63} y={96} fontSize={figPx(11.8, pK[3], 14)} fontFamily="DM Mono" fill={col} textAnchor="middle" fontWeight={700}>90°</text>
        <text x={130} y={58} fontSize={28} fontFamily="DM Mono" fill={col} textAnchor="middle" opacity={0.8}>=</text>
        <line x1={168} y1={50} x2={238} y2={50} stroke={col} strokeWidth={3} strokeLinecap="round" transform="rotate(22,200,72)"/>
        <line x1={168} y1={50} x2={168} y2={100} stroke={col} strokeWidth={3} strokeLinecap="round" transform="rotate(22,200,72)"/>
        <rect x={168} y={50} width={12} height={12} fill="none" stroke={col} strokeWidth={2} transform="rotate(22,200,72)"/>
        <text x={207} y={96} fontSize={figPx(11.8, pK[3], 14)} fontFamily="DM Mono" fill={col} textAnchor="middle" fontWeight={700}>90°</text>
      </svg>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,
        color:TXT(col, dark),textAlign:"center",marginTop:"0.4rem",opacity:0.9,letterSpacing:"0.03em"}}>{tr(<>
        any location · any orientation · always exactly 90°
      </>, <>qualunque posizione · qualunque orientamento · sempre esattamente 90°</>)}</div>
    </>,
    (col)=><>
      <svg ref={pRefs[4]} role="img" aria-label={tr("A line marked l across the bottom, a point P above it, and a second line marked l prime running through P parallel to the first, so the two never meet. Two faint dashed lines also pass through P at a slant, and both of them cut across l.", "Una retta segnata l in basso, un punto P sopra di essa, e una seconda retta segnata l primo che passa per P parallela alla prima, così le due non si incontrano mai. Anche due rette tratteggiate tenui passano per P in obliquo, ed entrambe tagliano l.")}
        viewBox="0 0 250 100" width="100%" style={{display:"block"}}>
        <line x1={10} y1={80} x2={220} y2={80} stroke={col} strokeWidth={3} strokeLinecap="round"/>
        <circle cx={115} cy={28} r={8} fill={col}/>
        <text x={128} y={26} fontSize={15} fontFamily="DM Mono" fill={col} fontWeight={700}>P</text>
        <line x1={10} y1={28} x2={220} y2={28} stroke={col} strokeWidth={3} strokeLinecap="round"/>
        <text x={10} y={18} fontSize={figPx(11.8, pK[4], 13)} fontFamily="DM Mono" fill={col} fontWeight={700}>{tr(<>ℓ′  (parallel)</>, <>ℓ′ (parallela)</>)}</text>
        <text x={10} y={96} fontSize={figPx(11.8, pK[4], 13)} fontFamily="DM Mono" fill={col} fontWeight={700}>{tr(<>ℓ  (given line)</>, <>ℓ (retta data)</>)}</text>
        {/* These two dashed lines are captioned as other lines through P
            that all eventually cross ℓ, so both pass exactly through P at
            (115,28) and visibly cut ℓ (y=80) at x≈210 and x≈162, well inside
            the 250×100 viewBox. A rival line that misses P contradicts its
            own caption and hides the point of postulate V, which is that
            ℓ' is the ONE line through P that never meets ℓ. */}
        <line x1={75} y1={6} x2={237} y2={95} stroke={col} strokeWidth={1.5} strokeDasharray="6,4" opacity={0.22}/>
        <line x1={95} y1={6} x2={176} y2={95} stroke={col} strokeWidth={1.5} strokeDasharray="6,4" opacity={0.22}/>
      </svg>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,
        color:TXT(col, dark),textAlign:"center",marginTop:"0.4rem",opacity:0.9,letterSpacing:"0.03em"}}>{tr(<>
        dashed lines are other lines through P: they all eventually cross ℓ
      </>, <>le tratteggiate sono altre rette per P: prima o poi tagliano tutte ℓ</>)}</div>
    </>,
  ]

  // `why` and `practice` are functions of the card's own colour, which lets
  // the load-bearing clause of each one carry that colour and weight while
  // the support around it drops to pal.ink2. Without that, five cards of
  // completely even prose hand a skimming reader the same grey block five
  // times with nothing to catch on. Postulate V's `why` runs setup,
  // observation, two thousand years of failed attempts and the resolution,
  // which is more than one paragraph can hold, so its opening claim leads at
  // heading size and the history follows underneath as its own beat.
  const axioms=[
    {col:pal.warm, n:"I", roman:"I",
     short:tr("Connect any two points", "Unisci due punti qualsiasi"),
     full:tr("Any two points can be connected by exactly one straight line segment.", "Due punti qualsiasi si possono unire con esattamente un segmento di retta."),
     why:(col)=><>{tr(<>Pen down, pen across. The <b style={{color:TXT(col, dark),fontWeight:800}}>most primitive act in
       geometry</b>, and Euclid does not prove you can do it, he declares it. Two dots, and{" "}
       <b style={{color:TXT(col, dark),fontWeight:800}}>exactly one</b> straight path between them: not two, not
       infinitely many.{" "}
       <span style={{color:pal.ink2}}>That is why a construction gives everybody the same answer.</span></>, <>Penna giù, penna attraverso. L'<b style={{color:TXT(col, dark),fontWeight:800}}>atto più primitivo della geometria</b>, ed Euclide non dimostra che lo puoi fare, lo dichiara. Due punti, ed <b style={{color:TXT(col, dark),fontWeight:800}}>esattamente un</b> percorso dritto tra loro: non due, non infiniti. <span style={{color:pal.ink2}}>Ecco perché una costruzione dà a tutti la stessa risposta.</span></>)}</>},
    {col:pal.sage, n:"II", roman:"II",
     short:tr("Extend any line indefinitely", "Prolunga qualsiasi retta senza limite"),
     full:tr("Any line segment can be extended in either direction without limit.", "Ogni segmento si può prolungare in entrambe le direzioni senza limite."),
     why:(col)=><>{tr(<>A segment stops. <b style={{color:TXT(col, dark),fontWeight:800}}>A line does not</b>, and Euclid needs
       the truly infinite version to ask whether two lines eventually meet or run parallel forever. Parallel means
       they<b style={{color:TXT(col, dark),fontWeight:800}}> never</b> meet however far they run, so the word needs
       this postulate before it means anything at all.{" "}
       <span style={{color:pal.ink2}}>It is also the one a sphere breaks: run a line far enough there and it arrives
       back where it started.</span></>, <>Un segmento si ferma. <b style={{color:TXT(col, dark),fontWeight:800}}>Una retta no</b>, ed Euclide ha bisogno della versione davvero infinita per chiedersi se due rette prima o poi si incontrano o corrono parallele per sempre. Parallele vuol dire che<b style={{color:TXT(col, dark),fontWeight:800}}> non</b> si incontrano mai per quanto lontano vadano, quindi la parola ha bisogno di questo postulato prima di voler dire qualcosa. <span style={{color:pal.ink2}}>È anche quello che una sfera rompe: lì, se segui una retta abbastanza a lungo, torni da dove eri partito.</span></>)}</>},
    {col:"#7050d0", n:"III", roman:"III",
     short:tr("Draw any circle", "Traccia qualsiasi circonferenza"),
     full:tr("A circle can be drawn with any chosen centre and any chosen radius.", "Si può tracciare una circonferenza con qualunque centro e qualunque raggio scelti."),
     why:(col)=><>{tr(<>This one is just <b style={{color:TXT(col, dark),fontWeight:800}}>the compass</b>. Pin a point, open it
       as wide as you like, spin, and it always works, for any centre and any size. Cutting a segment in half,
       finding a midpoint, dropping a perpendicular: every one of them is{" "}
       <b style={{color:TXT(col, dark),fontWeight:800}}>two arcs and the point where they cross</b>.{" "}
       <span style={{color:pal.ink2}}>A straightedge on its own can only join points you already have, so circles
       are the only way to make a new one.</span></>, <>Questo è semplicemente <b style={{color:TXT(col, dark),fontWeight:800}}>il compasso</b>. Punta un punto, aprilo quanto vuoi, gira, e funziona sempre, per qualunque centro e qualunque dimensione. Dividere un segmento a metà, trovare un punto medio, abbassare una perpendicolare: ognuna di queste cose è <b style={{color:TXT(col, dark),fontWeight:800}}>due archi e il punto in cui si incrociano</b>. <span style={{color:pal.ink2}}>Una riga da sola può solo unire punti che hai già, quindi le circonferenze sono l'unico modo per crearne uno nuovo.</span></>)}</>},
    {col:"#c04000", n:"IV", roman:"IV",
     short:tr("All right angles are equal", "Tutti gli angoli retti sono uguali"),
     full:tr("Every right angle is congruent to every other: 90°, everywhere, always.", "Ogni angolo retto è congruente a ogni altro: 90°, ovunque, sempre."),
     why:(col)=><>{tr(<>Without this, geometry goes <b style={{color:TXT(col, dark),fontWeight:800}}>local and unstable</b>:
       a right angle carved in Athens might come out different from one drawn in Alexandria, and measurement
       would stop being universal.{" "}
       <span style={{color:pal.ink2}}>Euclid also writes the fifth postulate in terms of two right angles, so
       without this one the fifth has nothing to measure with.</span></>, <>Senza questo, la geometria diventa <b style={{color:TXT(col, dark),fontWeight:800}}>locale e instabile</b>: un angolo retto inciso ad Atene potrebbe venire diverso da uno disegnato ad Alessandria, e misurare smetterebbe di essere universale. <span style={{color:pal.ink2}}>Euclide scrive anche il quinto postulato in termini di due angoli retti, quindi senza questo il quinto non avrebbe niente con cui misurare.</span></>)}</>},
    {col:"#c03050", n:"V", roman:"V",
     short:tr("Exactly one parallel through any point", "Esattamente una parallela per ogni punto"),
     full:tr("Given a line and a point not on it, there is exactly one line through that point parallel to the given line.", "Data una retta e un punto non su di essa, esiste esattamente una retta per quel punto parallela alla retta data."),
     // The card text deliberately avoids saying the fifth postulate was
     // proved impossible in 1830. What happened around then is that
     // consistent geometries in which V is false were built; the formal
     // proof that V cannot follow from the other four came later, from
     // models. The attempt died because somebody produced the
     // counterexample, not because somebody found a contradiction.
     why:(col)=><>
       <div style={{fontSize:"1.3rem",fontWeight:700,lineHeight:1.45,color:pal.ink,marginBottom:"0.5rem"}}>{tr(<>
         This one is the odd one out. It reads like a{" "}
         <b style={{color:TXT(col, dark),fontWeight:800}}>theorem</b>, not like a starting assumption.
       </>, <>Questo è quello strano. Si legge come un <b style={{color:TXT(col, dark),fontWeight:800}}>teorema</b>, non come un'assunzione di partenza.</>)}</div>
       <div style={{fontSize:"1.3rem",lineHeight:1.8,color:pal.ink}}>{tr(<>
         Longer and fussier than the other four, and Euclid himself seems to have hesitated over it.
         For <b style={{color:TXT(col, dark),fontWeight:800,whiteSpace:"nowrap"}}>2000 years</b> people tried to squeeze it out of the
         first four.{" "}
         <span style={{color:pal.ink2}}>Around 1830 Bolyai and Lobachevsky ended the hunt by going the other
         way: they built consistent geometries in which it is false.</span></>, <>Più lungo e più pignolo degli altri quattro, e Euclide stesso sembra aver esitato. Per <b style={{color:TXT(col, dark),fontWeight:800,whiteSpace:"nowrap"}}>2000 anni</b> si è cercato di ricavarlo dai primi quattro. <span style={{color:pal.ink2}}>Intorno al 1830 Bolyai e Lobačevskij chiusero la caccia andando nella direzione opposta: costruirono geometrie coerenti in cui è falso.</span></>)}
       </div>
     </>,
     // POSTULATE V'S "WHAT IT ACTUALLY MEANS" BLOCK IS GONE, and it was the
     // clearest case of Rule 8 in the chapter. It listed the two swaps,
     // 'infinitely many' to hyperbolic and 'none' to the sphere, with what
     // each costs, and the question two screens below asks WHICH POSTULATE
     // CAN BE SWAPPED and then answers it with the same three counts in
     // ExFacts. So the card gave the answer away before the question was
     // put, and the facts were on the page twice. The question is where
     // they are earned, so they live there now. The one line that was only
     // here, that both geometries describe real situations and that general
     // relativity uses curved space, is already in the question's own stem.
    },
  ]
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  return <>
    <SlideIntro dark={dark} beats={[
      {mood:"exploring",eyebrow:"Coach Pi",
       text:tr("Everything in this chapter is built out of these few permissions, and every one of them you can check with a pen.", "Tutto in questo capitolo è costruito con questi pochi permessi, e ognuno lo puoi verificare con una penna.")},
    ]}/>
    <CoachTakeover {...pi.takeoverProps}/>
    {/* PI SAID THIS ON THE SLIDE BEFORE. The beat came over with the block
        and ran a second time, one slide later, which is the same sentence
        twice in thirty seconds. The construction slide keeps it. */}
    {/* ── One postulate at a time ── */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}>

      {/* Nothing below is a control, so this paragraph carries no stage
          direction: the five cards are simply there to be read. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
        color:pal.ink,lineHeight:1.8,marginBottom:"0.8rem"}}>{tr(<>
        Nobody handed these down. They are{" "}
        <strong style={{color:pal.warmT}}>design decisions</strong>, and every one has a reason.
      </>, <>Nessuno li ha calati dall'alto. Sono <strong style={{color:pal.warmT}}>scelte di progetto</strong>, e ognuna ha una ragione.</>)}</div>

      {/* ── All five postulate cards, stacked ── */}
      {/* The cue pill and the I to V tab strip that used to stand here are
          gone with the pager. A tab strip is an exclusive control: it can
          only ever show one of the five, so four of the five were unreadable
          without a tap and opening II hid I. The stagger on entry is
          presentation only, and every card is mounted from the first frame. */}
      {axioms.map(({col,n,short,full,why,practice},i)=>(
          <motion.div key={i}
            initial={{opacity:0,y:14}} animate={{opacity:1,y:0}}
            transition={{duration:0.35,delay:0.08*i}}
            style={{borderRadius:12,overflow:"hidden",marginBottom:"1rem",
              border:`2px solid ${col}55`,
              boxShadow:dark?`0 6px 28px ${col}22`:`0 4px 18px ${col}12`}}>

            {/* Header */}
            <div className="kaus-cardx" style={{background:dark?`${col}28`:`${col}14`,
              padding:"0.85rem 1.15rem",borderBottom:`1px solid ${col}44`,
              display:"flex",gap:"1rem",alignItems:"center"}}>
              <div style={{width:38,height:38,borderRadius:"50%",
                background:dark?`${col}40`:`${col}28`,
                border:`2px solid ${col}`,flexShrink:0,
                display:"flex",alignItems:"center",justifyContent:"center",
                fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
                color:TXT(col, dark),fontWeight:700}}>{n}</div>
              <div>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
                  color:TXT(col, dark),fontWeight:800,textTransform:"uppercase",
                  letterSpacing:"0.1em",marginBottom:"0.12rem",opacity:0.9}}>{tr(<>
                  Postulate {n}</>, <>Postulato {n}</>)}
                </div>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",
                  color:pal.ink,fontWeight:800,lineHeight:1.2,letterSpacing:"-0.01em"}}>{short}</div>
              </div>
            </div>

            {/* SVG */}
            <div style={{background:dark?"#0e0c08":"#fafaf6",
              padding:"0.8rem 1.2rem",borderBottom:`1px solid ${col}22`}}>
              {svgs[i](col)}
            </div>

            {/* Formal statement */}
            <div className="kaus-cardx" style={{padding:"0.9rem 1.15rem 0.75rem",
              borderBottom:`1px solid ${col}22`,
              background:dark?`${col}12`:`${col}07`}}>
              {/* The postulate itself is the object of the card. */}
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",
                color:TXT(col, dark),fontWeight:700,lineHeight:1.45,letterSpacing:"-0.01em"}}>{full}</div>
            </div>

            {/* Why — behind a toggle on the card it belongs to. FIVE CARDS,
                FIVE TOGGLES, ONE NAME. On the card the heading above says
                which postulate this is; by tab alone all five announced
                "why it's there" and nothing else, so the postulate's own
                number goes into the name. The visible text is untouched. */}
            <button type="button" onClick={()=>toggleWhy(i)} aria-expanded={openWhy.has(i)}
              aria-label={tr(`Why postulate ${n} is there`, `Perché c'è il postulato ${n}`)}
              style={{width:"100%",display:"flex",alignItems:"center",justifyContent:"space-between",
                gap:"0.7rem",padding:"0.8rem 1.15rem",minHeight:48,cursor:"pointer",
                background:"none",border:"none",borderBottom:`1px solid ${col}18`,
                textAlign:"left"}}>
              {tr(<><span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
                color:TXT(col, dark),fontWeight:800,textTransform:"uppercase",
                letterSpacing:"0.1em"}}>Why it’s there</span></>, <><span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
                color:TXT(col, dark),fontWeight:800,textTransform:"uppercase",
                letterSpacing:"0.1em"}}>Perché c'è</span></>)}
              <motion.span aria-hidden="true" animate={{rotate:openWhy.has(i)?180:0}}
                style={{color:TXT(col, dark),fontSize:"0.93rem",lineHeight:1}}>▾</motion.span>
            </button>
            {openWhy.has(i) && (
            <div style={{padding:"0 1.15rem 0.85rem",
              borderBottom:`1px solid ${col}18`}}>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
                color:pal.ink,lineHeight:1.85}}>{why(col)}</div>
            </div>)}

            {/* Practice */}
            {/* Roman rather than italic, with the relief doing the work.
                A wholly italic block is the same undifferentiated treatment
                the rest of the card has, only slanted, and it fights the
                coloured emphasis the text now carries. */}
            {practice && openWhy.has(i) && (
            <div className="kaus-cardx" style={{padding:"0.85rem 1.15rem 1rem",
              background:dark?`${col}08`:`${col}05`}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
                color:TXT(col, dark),fontWeight:800,textTransform:"uppercase",
                letterSpacing:"0.1em",marginBottom:"0.42rem"}}>{tr(<>What it actually means</>, <>Che cosa vuol dire davvero</>)}</div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
                color:pal.ink,lineHeight:1.8}}>{practice(col)}</div>
            </div>)}

            {/* The prev / next / "1 of 5" footer sat here. A pager belongs to
                a slide that shows one card at a time; with the five stacked,
                scrolling is the only navigation there is. */}
          </motion.div>
        ))}

      {/* The question about which of the five can be pulled out is a slide
          of its own now: this one ends with the five on the page. */}
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.5}}>
        <Next dark={dark} onClick={next} label={tr("Now pull one out →", "Ora togline uno →")}/>
      </motion.div>
    </motion.div>
  </>
}

// ── S1C: which of the five can be pulled out ─────────────────────────────────
// THE THIRD SLIDE OUT OF WHAT WAS ONE. S1 builds the triangle, S1B reads the
// five decisions it stands on, and this asks the only question worth asking
// about an axiom: what happens if you take it away. It carries its own
// weight, an ExFacts table and a four-beat note on why the sphere is not
// simply the other option, and it was the second half of a slide that had
// already spent five cards before it.
function Eucl_S1C({next,dark}){
  const pal=P(dark)
  const pi=useCoachCompanion({ dark, wrongThreshold: 1 })
  const[ans,setAns]=useState(null)
  const ok=ans
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  return <>
    <SlideIntro dark={dark} beats={[
      {mood:"thinking",eyebrow:"Coach Pi",
       text:tr("The fifth one caused two thousand years of trouble. Here is why it refuses to follow from the other four.", "Il quinto ha causato duemila anni di guai. Ecco perché si rifiuta di seguire dagli altri quattro.")},
    ]}/>
    <CoachTakeover {...pi.takeoverProps}/>
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}>
      {/* Flavour `listen`: the fifth postulate's card is the only one
          that spends its whole "why it’s there" paragraph confessing it
          never sat right with the other four, and this question asks
          whether that registered. */}
      <MCQ dark={dark} topic={tr("Which axiom can be swapped", "Quale assioma si può scambiare")} accent={pal.warm}
        flavour="listen"
        coachTip={tr("A swap only works if the other four can live with it, so ask what each one would wreck.", "Uno scambio funziona solo se gli altri quattro possono conviverci, quindi chiediti che cosa rovinerebbe ciascuno.")}
        q={<>{tr(<>Swap out <b style={{color:pal.warmT,fontWeight:800}}>one</b> postulate and you land in
          non-Euclidean geometry, the curved space general relativity is written in.{" "}
          <b style={{color:pal.sageT,fontWeight:800}}>Which one</b>?</>, <>Scambia <b style={{color:pal.warmT,fontWeight:800}}>un</b> postulato e finisci nella geometria non euclidea, lo spazio curvo in cui è scritta la relatività generale. <b style={{color:pal.sageT,fontWeight:800}}>Quale</b>?</>)}</>}
        /* Option balance. Every distractor is an ordinal and a three-word
           change, and the correct one takes the same shape: an ordinal and
           a replacement named just as briefly. An ordinal plus a nine-word
           change is a shape that can be picked without reading. What each
           count produces is the ExFacts table directly underneath. */
        options={[
          tr("The fifth (change how many parallels there are)", "Il quinto (cambiare quante parallele ci sono)"),
          tr("The first (connect points with curved lines)", "Il primo (unire i punti con linee curve)"),
          tr("The third (forbid circles)", "Il terzo (vietare le circonferenze)"),
          tr("The fourth (make right angles unequal)", "Il quarto (rendere disuguali gli angoli retti)"),
        ]}
      wrongNotes={[
        null,
        tr("Replace the first and there are no straight lines left to do geometry with, so nothing else survives either. A swap has to leave a geometry behind, not rubble.", "Sostituisci il primo e non restano rette con cui fare geometria, quindi non sopravvive nient'altro. Uno scambio deve lasciarsi dietro una geometria, non macerie."),
        tr("Forbidding circles takes the compass away, which removes constructions rather than changing the space. Curved space comes from changing how many parallels there are.", "Vietare le circonferenze toglie il compasso, il che elimina le costruzioni invece di cambiare lo spazio. Lo spazio curvo viene dal cambiare quante parallele ci sono."),
        tr("The fourth is what makes an angle mean the same thing everywhere. Break it and measurement itself goes, rather than a different geometry opening up.", "Il quarto è quello che fa sì che un angolo voglia dire la stessa cosa ovunque. Rompilo e se ne va la misura stessa, invece di aprirsi una geometria diversa."),
      ]}
        correct={0}
        explanation={<>
          <div style={{marginBottom:"0.7rem"}}>{tr(<>The <strong>fifth</strong> is the only one you can pull out
          and leave the other four standing, because it is the only one saying how MANY of something
          there are. Change the count and the whole geometry changes with it.</>, <>Il <strong>quinto</strong> è l'unico che puoi togliere lasciando in piedi gli altri quattro, perché è l'unico che dice QUANTE cose di un certo tipo ci sono. Cambia il numero e tutta la geometria cambia con lui.</>)}</div>
          <ExFacts dark={dark} accent={pal.warm} items={[
            { term:tr("Exactly one", "Esattamente una"), read:tr("is Euclid’s own choice, the flat plane everyone is taught first.", "è la scelta di Euclide stesso, il piano piatto che a tutti viene insegnato per primo.") },
            { term:tr("Infinitely many", "Infinite"), read:tr("gives hyperbolic geometry, and it costs you nothing but the fifth.", "dà la geometria iperbolica, e ti costa soltanto il quinto.") },
            { term:tr("None", "Nessuna"), read:tr("is the one answer the fifth postulate cannot buy you on its own.", "è l'unica risposta che il quinto postulato da solo non può comprarti."), color:pal.sage },
          ]}/>
          <ExNote dark={dark} accent={pal.sage} label={tr("The bit that is usually skipped", "Il pezzo che di solito si salta")}>
            {/* Thirty-eight rendered lines in one block, measured on a phone,
                with two <br/><br/> pretending to be structure. Same sentences,
                four named beats, so the argument is visible before it is read
                and the eye has somewhere to rest inside it. */}
            <ExBeats dark={dark} accent={pal.sage} beats={[
              {k:tr("How it gets filed", "Come viene archiviata"), read:<>{tr(<>Spherical geometry has no parallels at all, and school
                tends to file it next to hyperbolic as the other non-Euclidean option. It is not
                symmetric.</>, <>La geometria sferica non ha parallele affatto, e a scuola tende a essere messa accanto a quella iperbolica come l'altra opzione non euclidea. Non è simmetrica.</>)}</>},
              {k:tr("The fifth is not enough", "Il quinto non basta"), read:<>{tr(<>The first four postulates on their own already
                force at least one parallel to exist, so <strong>no parallels</strong> is
                unreachable until you also give up the second postulate, that a segment extends
                forever.</>, <>I primi quattro postulati da soli già obbligano almeno una parallela a esistere, quindi <strong>nessuna parallela</strong> è irraggiungibile finché non rinunci anche al secondo postulato, quello per cui un segmento si prolunga all'infinito.</>)}</>},
              {k:tr("And the first goes too", "E salta anche il primo"), read:<>{tr(<>On a sphere every line closes into a circle, and
                two antipodal points have infinitely many lines through them, which breaks the
                first as well.</>, <>Su una sfera ogni retta si chiude in una circonferenza, e per due punti antipodali passano infinite rette, il che rompe anche il primo.</>)}</>},
              {k:tr("What Saccheri found", "Che cosa trovò Saccheri"), read:<>{tr(<>He spent years trying to derive a contradiction from
                the hyperbolic case and could not, because there is none. The spherical case he did
                kill, and this is why.</>, <>Passò anni a cercare di ricavare una contraddizione dal caso iperbolico e non ci riuscì, perché non ce n'è nessuna. Il caso sferico invece lo uccise, ed ecco perché.</>)}</>},
            ]}/>
          </ExNote>
        </>}
        takeaway={<>{tr(<>An axiom is a choice, not a fact. Pull out the fifth and the other four stand, and you land in hyperbolic geometry. Pull harder, at the second as well, and the sphere opens up.</>, <>Un assioma è una scelta, non un fatto. Togli il quinto e gli altri quattro restano in piedi, e finisci nella geometria iperbolica. Tira più forte, anche sul secondo, e si apre la sfera.</>)}</>}
        hint={tr("Sort the five into two piles: the ones saying what you are allowed to draw, and the ones saying how many of something there can be. Only one of those piles has any room to move.", "Dividi i cinque in due mucchi: quelli che dicono che cosa ti è permesso disegnare e quelli che dicono quante cose di un certo tipo ci possono essere. Solo uno dei due mucchi ha spazio per muoversi.")}
        onAnswer={v=>{if(v){pi.clearWrong();setAns(true)}else{pi.bumpWrong(tr("Try it on one at a time instead of sorting. Rewrite the fifth as ‘two or more parallels’ and see whether anything in the other four objects. Then try rewriting the third as ‘no circles’ and watch how fast every construction in the book dies.", "Provali uno alla volta invece di dividerli. Riscrivi il quinto come 'due o più parallele' e guarda se qualcosa negli altri quattro protesta. Poi prova a riscrivere il terzo come 'niente circonferenze' e guarda quanto in fretta muore ogni costruzione del libro."))}}}
    />
      {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
        {/* THE CLOSING BOX WAS THE FOURTH TELLING. "Five postulates, each one
            picked for a reason" is Pi's opening beat ("Five assumptions.
            Everything else in this chapter is borrowed against them"), the
            seal on the blueprint ("5 postulates, hundreds of theorems") and
            the line above the cards ("design decisions, and every one has a
            reason") all over again, this time after the question has been
            answered. The takeaway under the question says the thing that is
            actually new. */}
        <SlideVerdict dark={dark}/>
        <LevelBadge dark={dark} label={tr("5 postulates · minimum foundation · axiom independence · non-Euclidean geometry", "5 postulati · fondamenta minime · indipendenza degli assiomi · geometria non euclidea")}/>
        <Next dark={dark} onClick={next} label={tr("Prove Pythagoras with your hands →", "Dimostra Pitagora con le mani →")}/>
      </motion.div>}
    </motion.div>
  </>
}

// ── S2: Pythagoras, drag-to-prove rearrangement puzzle ────────────────────────
// The player physically drags the four triangles from the "tilted square"
// arrangement into the "two squares" arrangement. The identity a²+b² = c²
// is discovered by doing the rearrangement, not by reading about it.
function Eucl_S2({next,dark}){
  const pal=P(dark)
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",8000)},[])

  // Geometry: fixed 3-4-5 right triangle, four congruent copies.
  const SC=42,PAD=18
  const a=3,b=4,S=7
  const W=S*SC+PAD*2, H=S*SC+PAD*2
  const px=v=>PAD+v*SC, py=v=>PAD+v*SC
  const toSvg=([x,y])=>[px(x),py(y)]
  const join=arr=>arr.map(p=>p.join(",")).join(" ")
  const triStroke="#c86028"
  const triFillBase=dark?"rgba(208,96,42,0.40)":"rgba(208,96,42,0.32)"
  const triFillHot=dark?"rgba(208,96,42,0.66)":"rgba(208,96,42,0.56)"

  // Arrangement A (the start: tilted square c² in the middle) and
  // arrangement B (the target: two neat corner squares a² and b²),
  // vertex-paired so each piece's path from A to B is a clean slide that
  // never crosses itself.
  const ARR_A=[
    [[0,0],[a,0],[0,b]],
    [[a,0],[a+b,0],[a+b,a]],
    [[a+b,a],[a+b,a+b],[b,a+b]],
    [[0,b],[b,a+b],[0,a+b]],
  ]
  // Each target is its own piece TRANSLATED, so every drag is a rigid slide
  // and the four of them tile exactly the part of the big square that the
  // two leftover squares do not cover:
  //   piece 0 down by a, piece 1 down by b,
  //   piece 2 left by b, piece 3 right by a.
  // A target that is not a translate of its own piece makes that piece MORPH
  // as it is dragged rather than slide, and it can land on half of a
  // leftover square, which draws a triangle across the shaded a² and breaks
  // the area bookkeeping the whole slide rests on. The two squares end up
  // side by side along the top edge, a² then b², which is also easier to
  // read than diagonally opposite corners.
  const ARR_B=[
    [[0,a],[a,a],[0,a+b]],            // slides straight down by a
    [[a,b],[a+b,b],[a+b,a+b]],        // slides straight down by b
    [[a,a],[a,a+b],[0,a+b]],          // slides left by b
    [[a,b],[a+b,a+b],[a,a+b]],        // slides right by a
  ]
  const centroid=arr=>[arr.reduce((s,p)=>s+p[0],0)/arr.length,arr.reduce((s,p)=>s+p[1],0)/arr.length]
  const cA=ARR_A.map(centroid), cB=ARR_B.map(centroid)
  const moveVec=cA.map((c,i)=>[cB[i][0]-c[0],cB[i][1]-c[1]])
  // The two leftover squares once all four pieces sit in arrangement B:
  // side by side along the top edge, a² on the left and b² on the right.
  const squareA=[[0,0],[a,0],[a,a],[0,a]]               // side a, top-left
  const squareB=[[a,0],[a+b,0],[a+b,b],[a,b]]           // side b, top-right
  // The tilted square the four pieces enclose at the start: this is c², and
  // it is the thing whose area the whole slide is following.
  const squareC=[[a,0],[a+b,a],[b,a+b],[0,b]]

  const svgRef=useRef(null)
  const[t,setT]=useState([0,0,0,0])           // per-piece slide progress 0..1
  const[placed,setPlaced]=useState([false,false,false,false])
  const[dragId,setDragId]=useState(null)
  const dragStart=useRef({x:0,y:0})
  const tRef=useRef(t)
  useEffect(()=>{tRef.current=t},[t])
  const[predicted,setPredicted]=useState(null)
  // The prediction IS this slide's question, and it reported nothing.
  const tally=useSlideTallies()

  function svgPoint(e){
    const el=svgRef.current
    if(!el)return{x:0,y:0}
    const pt=el.createSVGPoint()
    pt.x=e.clientX;pt.y=e.clientY
    const p=pt.matrixTransform(el.getScreenCTM().inverse())
    return{x:p.x,y:p.y}
  }
  function handleDown(i,e){
    if(placed[i])return
    setDragId(i)
    dragStart.current=svgPoint(e)
  }
  // The same slide, from the keyboard. Each piece travels along one fixed
  // vector, so its whole position is a single number from 0 to 1 and the
  // arrow keys own it. The pointer places a piece when it is let go past
  // 0.62 of the way; a key press has no release, so the same threshold is
  // applied as soon as a press crosses it, which is the same rule and the
  // same feel. Without this the proof cannot be assembled without a mouse,
  // and assembling it is the entire slide.
  function pieceKey(i,e){
    if(placed[i])return
    const cur=tRef.current[i] ?? 0
    let next
    if(e.key==="ArrowRight"||e.key==="ArrowUp") next=Math.min(1,cur+0.12)
    else if(e.key==="ArrowLeft"||e.key==="ArrowDown") next=Math.max(0,cur-0.12)
    else if(e.key==="Home") next=0
    else if(e.key==="End"||e.key==="Enter"||e.key===" ") next=1
    else return
    e.preventDefault(); e.stopPropagation()
    if(next>0.62){
      setT(prev=>{const nx=[...prev];nx[i]=1;return nx})
      setPlaced(prev=>{const nx=[...prev];nx[i]=true;return nx})
      playSound("correct")
    } else {
      setT(prev=>{const nx=[...prev];nx[i]=next;return nx})
    }
  }
  useEffect(()=>{
    if(dragId===null)return
    const i=dragId
    function onMove(e){
      const p=svgPoint(e)
      const dx=(p.x-dragStart.current.x)/SC, dy=(p.y-dragStart.current.y)/SC
      const[mx,my]=moveVec[i]
      const denom=mx*mx+my*my
      let proj=denom>0?(dx*mx+dy*my)/denom:0
      proj=Math.max(0,Math.min(1,proj))
      setT(prev=>{const nx=[...prev];nx[i]=proj;return nx})
    }
    function onUp(){
      setDragId(null)
      const cur=tRef.current[i]
      if(cur>0.62){
        setT(prev=>{const nx=[...prev];nx[i]=1;return nx})
        setPlaced(prev=>{const nx=[...prev];nx[i]=true;return nx})
        playSound("correct")
      }else{
        setT(prev=>{const nx=[...prev];nx[i]=0;return nx})
      }
    }
    window.addEventListener("pointermove",onMove)
    window.addEventListener("pointerup",onUp)
    return()=>{window.removeEventListener("pointermove",onMove);window.removeEventListener("pointerup",onUp)}
  },[dragId])

  const piecePts=i=>ARR_A[i].map(([x0,y0],k)=>{
    const[x1,y1]=ARR_B[i][k]
    const ti=t[i]
    return toSvg([x0+(x1-x0)*ti,y0+(y1-y0)*ti])
  })

  const allPlaced=placed.every(Boolean)
  const placedCount=placed.filter(Boolean).length
  // How far the board has travelled from arrangement A, used to fade c² out
  // exactly as fast as the pieces uncover it.
  const moved=t.reduce((s,v)=>s+v,0)/4

  return <>
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:tr("Four triangles, shuffled about, and the gaps do all the talking.", "Quattro triangoli, spostati qua e là, e sono i vuoti a parlare.") },
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={pal.sage}>{tr(<>Pythagoras</>, <>Pitagora</>)}</SlideEyebrow>
      <div style={{borderLeft:`5px solid ${pal.sage}`,paddingLeft:"1.2rem",marginBottom:"1rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.82rem",fontWeight:800,
          color:pal.ink,lineHeight:1.22,letterSpacing:"-0.015em",marginBottom:"0.6rem"}}>{tr(<>
          Don’t take the theorem’s word for it.<br/>
          <span style={{color:TXT(pal.sage, dark)}}>Drag the proof into place yourself.</span></>, <>Non fidarti del teorema sulla parola.<br/><span style={{color:TXT(pal.sage, dark)}}>Trascina tu la dimostrazione al suo posto.</span></>)}
        </div>
        {/* The setup, four triangles with a tilted square in the middle,
            is the part that teaches, so it stays. The stage directions are
            the pill under it and the dashed outlines already on the
            board. */}
        {/* THE ARGUMENT THAT THE MIDDLE SHAPE IS A SQUARE, SET AS AN
            ARGUMENT. It was 101 words in one block, and the reason it has
            to be made at all, that four equal sides alone would only give a
            rhombus, arrived in the last six of them. Three moves, three
            lines, and the instruction that follows is now the only thing in
            the imperative on the card. */}
        {/* THE THREAD: one quiet line saying where the reader has just come from.
            Every chapter wears the same shape for it, so it reads as a hand-off
            rather than as the first sentence of the lesson. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.24rem,4vw,1.34rem)",
          fontWeight:500,color:pal.ink,lineHeight:1.6,
          marginTop:"0.75rem",marginBottom:"1rem",
          padding:"0.85rem 1rem",borderRadius:14,
          borderLeft:`5px solid ${pal.sand}`,
          background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>{tr(<>
          You granted five statements and nothing else. The first thing they force is a
          theorem you have believed since you were twelve, and have almost certainly never
          seen proved.
        </>, <>Hai concesso cinque enunciati e nient'altro. La prima cosa che impongono è un teorema a cui credi da quando avevi dodici anni, e che quasi certamente non hai mai visto dimostrato.</>)}</div>
        {/* The reader has already SPENT this theorem, in Analytic Geometry
            2D, where every distance is Pythagoras wearing coordinates. That
            is the strongest reason to prove it here rather than assert it:
            it is the thing they use most and have checked least. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.25rem",
          color:pal.ink,lineHeight:1.8,marginBottom:"0.85rem"}}>{tr(<>
          Start with the one you have already been spending. Every distance you measured between
          two coordinates in Analytic Geometry 2D was this theorem with a grid drawn over it, taken
          entirely on trust.
        </>, <>Comincia da quello che stai già spendendo. Ogni distanza che hai misurato tra due coordinate in Geometria analitica 2D era questo teorema con una griglia disegnata sopra, preso interamente sulla fiducia.</>)}</div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
          color:pal.ink,lineHeight:1.8,marginBottom:"0.3rem"}}>{tr(<>
          Four identical right triangles, with a tilted square{" "}
          <strong style={{color:pal.sageT}}>c²</strong> stranded in the middle.
        </>, <>Quattro triangoli rettangoli identici, con un quadrato inclinato <strong style={{color:pal.sageT}}>c²</strong> bloccato nel mezzo.</>)}</div>
        <ExSteps dark={dark} accent={pal.sage} steps={[
          <>{tr(<>Its four sides are the four hypotenuses, so all four are c.</>, <>I suoi quattro lati sono le quattro ipotenuse, quindi valgono tutti e quattro c.</>)}</>,
          <>{tr(<>At each corner, the two acute angles of the neighbouring triangles lie alongside it on a straight line, and <b style={{color:pal.sandT,fontWeight:800}}>those two come to 90°</b>.</>, <>In ogni vertice, i due angoli acuti dei triangoli vicini gli stanno accanto su una retta, e <b style={{color:pal.sandT,fontWeight:800}}>quei due fanno 90°</b>.</>)}</>,
          <>{tr(<>So every corner is 180° − 90° = 90°: four equal sides and four right angles, which is <b style={{color:pal.sandT,fontWeight:800}}>a square of area c² and not merely a rhombus</b>.</>, <>Quindi ogni vertice vale 180° − 90° = 90°: quattro lati uguali e quattro angoli retti, cioè <b style={{color:pal.sandT,fontWeight:800}}>un quadrato di area c² e non soltanto un rombo</b>.</>)}</>,
        ]}/>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
          color:pal.ink,lineHeight:1.8,marginTop:"0.5rem"}}>{tr(<>
          Move the triangles. Watch where that area ends up.
        </>, <>Sposta i triangoli. Guarda dove va a finire quell'area.</>)}</div>
      </div>
    </motion.div>

    {!allPlaced&&(
      <div style={{textAlign:"center",marginBottom:"0.8rem"}}>
        <span style={{display:"inline-flex",alignItems:"center",gap:"0.5rem",
          fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
          letterSpacing:"0.08em",textTransform:"uppercase",color:pal.sageT,
          background:dark?`${pal.sage}22`:`${pal.sage}12`,border:`1.5px solid ${pal.sage}`,
          borderRadius:20,padding:"0.42rem 1rem"}}>
          <motion.span animate={{x:[0,5,0]}} transition={{duration:1.5,repeat:Infinity,ease:"easeInOut"}}
            style={{display:"inline-block"}}>✥</motion.span>{tr(<>
          Drag into the outlines
        </>, <>Trascina nei contorni</>)}</span>
      </div>
    )}

    {/* Predict, before you touch anything */}
    {!allPlaced&&<motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}} transition={{delay:0.15}}
      style={{borderRadius:12,padding:"0.8rem 1rem",marginBottom:"0.9rem",
        background:dark?"rgba(112,80,208,0.1)":"rgba(112,80,208,0.11)",
        border:"1.5px solid rgba(112,80,208,0.35)"}}>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
        lineHeight:1.65,marginBottom:"0.55rem"}}>{tr(<>
        Call it before you touch anything. Once both squares along the top are filled, is their combined area
        <strong style={{color:TXT("#7050d0", dark)}}> bigger</strong>, <strong style={{color:TXT("#7050d0", dark)}}>smaller</strong>,
        or <strong style={{color:TXT("#7050d0", dark)}}>exactly equal</strong> to the tilted square you started with?
      </>, <>Dillo prima di toccare qualcosa. Quando entrambi i quadrati in alto sono pieni, la loro area complessiva è<strong style={{color:TXT("#7050d0", dark)}}> più grande</strong>, <strong style={{color:TXT("#7050d0", dark)}}>più piccola</strong>, o <strong style={{color:TXT("#7050d0", dark)}}>esattamente uguale</strong> al quadrato inclinato da cui sei partito?</>)}</div>
      {/* THREE CALLS THAT DID NOT FIT. At 320 the row has 216px and the
          three buttons need 280, and flex:1 cannot shrink a button below the
          word inside it, so the page scrolled sideways. They wrap now. */}
      <div style={{display:"flex",gap:"0.4rem",flexWrap:"wrap"}}>
        {["bigger","smaller","equal"].map(opt=>(
          <motion.button key={opt} whileHover={{y:-1}} whileTap={{scale:0.96}}
            onClick={()=>{
              // `final`: the call cannot be taken again, so it has to
              // report what happened rather than wait for a correct answer
              // that can never arrive.
              if(!predicted)tally.mark("predict",opt==="equal",true)
              setPredicted(opt)
              // The call is the moment the reader has something at stake, so
              // Pi answers it then rather than after the puzzle resolves it.
              // Nothing here gives the answer away: each line sends them back
              // to the same four triangles with a reason to look.
              coachSay(opt==="equal"?"exploring":"challenge",
                opt==="equal" ? tr("Bold. You are claiming the four triangles take up the same room in both arrangements, so whatever they leave behind has to match. Go and show it.", "Coraggioso. Stai sostenendo che i quattro triangoli occupano lo stesso spazio in entrambe le disposizioni, quindi quello che lasciano libero deve coincidere. Vai a dimostrarlo.")
                : opt==="bigger" ? tr("Then some area has to come from somewhere. Keep count of the four triangles as you move them, because they are the only pieces in the box.", "Allora un po' di area deve arrivare da qualche parte. Tieni il conto dei quattro triangoli mentre li sposti, perché sono gli unici pezzi nella scatola.")
                : tr("Then some area has to vanish. Watch the four triangles while you rearrange them, and see whether any of them shrinks.", "Allora un po' di area deve sparire. Guarda i quattro triangoli mentre li ridisponi, e vedi se qualcuno si rimpicciolisce."))
            }}
            style={{flex:"1 1 92px",minWidth:0,padding:"0.45rem",
              border:`1.5px solid ${predicted===opt?"#7050d0":"rgba(112,80,208,0.3)"}`,
              borderRadius:6,cursor:"pointer",textTransform:"capitalize",
              background:predicted===opt?"#7050d0":"transparent",
              color:TXT(predicted===opt?"#fff":"#7050d0", dark),
              fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:800}}>
            {tr(opt, {bigger:"più grande",smaller:"più piccola",equal:"uguale"}[opt])}
          </motion.button>
        ))}
      </div>
    </motion.div>}

    {/* The puzzle. Inert until the call above is made: the sentence
        "call it before you touch anything" was enforcing nothing, and a
        reader who dragged first never saw the question at all. */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.2}}
      style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",
        pointerEvents:predicted?"auto":"none",opacity:predicted?1:0.55,
        transition:"opacity 0.3s",
        border:`2px solid ${pal.sage}55`,
        boxShadow:dark?`0 6px 32px ${pal.sage}22`:`0 6px 24px ${pal.sage}12`}}>

      <div style={{background:dark?"linear-gradient(135deg,#0e1a12,#1a3020)":"linear-gradient(135deg,#1a4030,#2a6048)",
        padding:"0.75rem 1.1rem",display:"flex",justifyContent:"space-between",alignItems:"center"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:"#fff",fontWeight:700}}>
          {allPlaced?tr("Solved. Look along the top edge.", "Risolto. Guarda lungo il bordo in alto."):tr("Where does the middle square go?", "Dove va il quadrato in mezzo?")}
        </div>
        <div style={{display:"flex",gap:"0.35rem"}}>
          {[0,1,2,3].map(i=>(
            <div key={i} style={{width:9,height:9,borderRadius:"50%",
              background:placed[i]?"#fff":"rgba(255,255,255,0.25)",
              border:"1.5px solid rgba(255,255,255,0.6)"}}/>
          ))}
        </div>
      </div>

      <div style={{background:dark?"#0c120e":"#f0f8f2",padding:"0.5rem",touchAction:"none"}}>
        {/* Four identical right triangles that slide out of the middle of
            the big square, leaving a² and b² behind where c² had been.
            The count is the state of the proof: nothing placed is the claim, all
            four placed is the proof. A reader who cannot see the pieces move
            needs that count and what it means, not a list of polygons. */}
        <svg role="img" aria-label={tr(`The squares on the two short sides of a 3, 4, 5 triangle, cut into four pieces, and the empty square on the long side waiting for them. ${
            placed.filter(Boolean).length === 0 ? "No piece has been moved yet."
            : placed.every(Boolean) ? "All four are in place: they fill the big square exactly, with nothing left over and no gap, which is why 9 plus 16 is 25."
            : `${placed.filter(Boolean).length} of the four are in place.`}`, `I quadrati sui due lati corti di un triangolo 3, 4, 5, tagliati in quattro pezzi, e il quadrato vuoto sul lato lungo che li aspetta. ${placed.filter(Boolean).length === 0 ? "Nessun pezzo è stato ancora spostato."
            : placed.every(Boolean) ? "Tutti e quattro sono a posto: riempiono esattamente il quadrato grande, senza niente che avanza e senza vuoti, ed ecco perché 9 più 16 fa 25."
            : `${placed.filter(Boolean).length} dei quattro sono a posto.`}`)}
          ref={svgRef} viewBox={`0 0 ${W} ${H}`} width="100%" style={{display:"block"}}>
          {/* Frame */}
          <rect x={PAD} y={PAD} width={S*SC} height={S*SC}
            fill="none" stroke={pal.ink2} strokeWidth={2} opacity={0.35}/>

          {/* c² is drawn and labelled, in the violet the payoff formula
              already wears, and it fades out in step with the pieces as
              they uncover it, so the area visibly leaves the middle on its
              way to the two squares at the top. Left as an unnamed hole in
              the background it is the one quantity the rearrangement is
              tracking and the only thing on the board with no identity,
              under an opening line promising a tilted square in the
              middle. */}
          {moved<0.99&&<g style={{pointerEvents:"none"}} opacity={1-moved}>
            <polygon points={join(squareC.map(toSvg))}
              fill={dark?"rgba(112,80,208,0.30)":"rgba(112,80,208,0.20)"}
              stroke="#7050d0" strokeWidth={2}/>
            <text x={px((a+b)/2)} y={py((a+b)/2)+10} fontSize={30} fontFamily="Fraunces,serif"
              fill="#7050d0" textAnchor="middle" fontWeight="bold">c²</text>
          </g>}

          {/* Faint target outlines for the two leftover squares */}
          <polygon points={join(squareA.map(toSvg))} fill={allPlaced?(dark?"rgba(45,90,78,0.38)":"rgba(45,90,78,0.28)"):"none"}
            stroke={pal.sage} strokeWidth={2} strokeDasharray={allPlaced?"none":"4,3"} opacity={allPlaced?1:0.5}/>
          <polygon points={join(squareB.map(toSvg))} fill={allPlaced?(dark?"rgba(168,137,62,0.38)":"rgba(168,137,62,0.28)"):"none"}
            stroke={pal.sand} strokeWidth={2} strokeDasharray={allPlaced?"none":"4,3"} opacity={allPlaced?1:0.5}/>
          {allPlaced&&<>
            <text x={(toSvg(squareA[0])[0]+toSvg(squareA[2])[0])/2} y={(toSvg(squareA[0])[1]+toSvg(squareA[2])[1])/2+6}
              fontSize={26} fontFamily="Fraunces,serif" fill={TXT(pal.sage, dark)} textAnchor="middle" fontWeight="bold">a²</text>
            <text x={(toSvg(squareB[0])[0]+toSvg(squareB[2])[0])/2} y={(toSvg(squareB[0])[1]+toSvg(squareB[2])[1])/2+6}
              fontSize={26} fontFamily="Fraunces,serif" fill={TXT(pal.sand, dark)} textAnchor="middle" fontWeight="bold">b²</text>
          </>}

          {/* Ghost outline of each piece's target position */}
          {ARR_B.map((verts,i)=>(!placed[i]&&
            <polygon key={"ghost"+i} points={join(verts.map(toSvg))}
              fill="none" stroke={triStroke} strokeWidth={1} strokeDasharray="3,3" opacity={0.3}/>
          ))}

          {/* Each unplaced, untouched piece breathes, so the board says
              "grab me" without a sentence saying it. */}
          {ARR_A.map((_,i)=>(!placed[i]&&t[i]===0&&
            <motion.polygon initial={{opacity:0.75}} key={"halo"+i} points={join(piecePts(i))}
              fill="none" stroke={triStroke} strokeWidth={2.5}
              animate={{opacity:[0.75,0,0.75]}}
              transition={{duration:1.8,repeat:Infinity,ease:"easeOut",delay:i*0.2}}
              style={{pointerEvents:"none"}}/>
          ))}

          {/* The four draggable triangles */}
          {ARR_A.map((_,i)=>(
            <polygon key={i} points={join(piecePts(i))}
              fill={dragId===i||placed[i]?triFillHot:triFillBase}
              stroke={triStroke} strokeWidth={dragId===i?2.5:1.5}
              style={{cursor:placed[i]?"default":"grab"}}
              tabIndex={placed[i]?-1:0} role="slider" onKeyDown={e=>pieceKey(i,e)}
              aria-label={tr(`piece ${i+1}, slid into place`, `pezzo ${i+1}, fatto scivolare al suo posto`)}
              aria-valuemin={0} aria-valuemax={1}
              aria-valuenow={Math.round((t[i]??0)*100)/100}
              aria-valuetext={placed[i] ? tr("in place", "a posto") : tr(`${Math.round((t[i]??0)*100)} percent of the way`, `al ${Math.round((t[i]??0)*100)} per cento del percorso`)}
              onPointerDown={e=>handleDown(i,e)}/>
          ))}
        </svg>
      </div>

      <div style={{padding:"0.6rem 1.1rem",
        background:dark?"rgba(0,0,0,0.2)":"rgba(255,255,255,0.85)",
        borderTop:`1px solid ${pal.sage}22`,
        fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,color:pal.ink2,textAlign:"center"}}>
        {allPlaced?tr("All four placed. The two squares up top tell the rest.", "Tutti e quattro piazzati. I due quadrati in alto dicono il resto."):tr(`${placedCount} of 4 placed`, `${placedCount} su 4 piazzati`)}
      </div>
    </motion.div>

    <AnimatePresence>
      {allPlaced&&<motion.div initial={{opacity:0,y:10}} animate={{opacity:1,y:0}}>
        <div className="kaus-cardx" style={{padding:"0.9rem 1.1rem",borderRadius:12,marginBottom:"0.9rem",
          background:dark?"rgba(112,80,208,0.12)":"rgba(112,80,208,0.11)",
          border:"2px solid rgba(112,80,208,0.35)",textAlign:"center"}}>
          <div style={{marginBottom:"0.5rem"}}>
            {/* The thing just proved, at hero size. */}
            <span style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.75rem,7.2vw,2.3rem)",fontWeight:800,color:TXT("#7050d0", dark),letterSpacing:"-0.02em"}}>c² = a² + b²</span>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:700,color:"rgba(112,80,208,0.85)",marginTop:"0.3rem"}}>25 = 9 + 16 ✓</div>
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.75}}>{tr(<>
            Same big square, same four triangles, both times. The leftover area had nowhere else to be.
            </>, <>Stesso quadrato grande, stessi quattro triangoli, tutte e due le volte. L'area rimasta non aveva nessun altro posto dove stare.</>)}{predicted&&(predicted==="equal"
              ?tr(" And you called it equal before a single piece moved.", " E l'avevi detto uguale prima che si muovesse un solo pezzo.")
              :tr(` You called it ${predicted}. The two squares together come to exactly the one you started with. Every time.`, ` Avevi detto ${predicted}. I due quadrati insieme fanno esattamente quello da cui eri partito. Ogni volta.`))}
          </div>
        </div>

        <div style={{marginBottom:"0.9rem"}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
            color:pal.ink2,textTransform:"uppercase",letterSpacing:"0.1em",
            fontWeight:800,marginBottom:"0.6rem"}}>{tr(<>
            Triples: the right triangles with no decimals anywhere in them
          </>, <>Terne: i triangoli rettangoli senza decimali da nessuna parte</>)}</div>
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:"0.4rem"}}>
            {[[3,4,5],[5,12,13],[8,15,17]].map(([a2,b2,c2])=>(
              <div key={a2} style={{padding:"0.65rem 0.7rem",borderRadius:12,
                background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.11)",
                border:`1.5px solid ${pal.sage}44`,textAlign:"center"}}>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",
                  color:pal.sageT,fontWeight:800,marginBottom:"0.22rem"}}>
                  {a2}²+{b2}²={c2}²
                </div>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.12rem",color:pal.ink2}}>
                  {a2*a2}+{b2*b2}={c2*c2}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Flavour `work`: the rearrangement is done, the identity is on
            the board, and this is the first time the learner has to produce
            it without four triangles to push about. The tip names the kind
            of decision instead of making it; saying the hypotenuse square
            is the one standing alone IS the answer, and ends the question
    {/* The slide closed on a question that asked the reader to use, once more and alone, what the slide had just finished teaching. The reading ends when the reading is finished; Practice is where it is tested. */}
        <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
          <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
            background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.11)",
            border:`1.5px solid ${pal.sage}`,fontSize:"1.3rem",color:pal.ink,lineHeight:1.8}}>{tr(<>
            leg² + leg² = hypotenuse². And the rearrangement does not care what a and b are.
            The gap logic is identical every single time.
          </>, <>cateto² + cateto² = ipotenusa². E la ridisposizione non si cura di quanto valgono a e b. La logica dei vuoti è identica ogni singola volta.</>)}</div>
          <SlideVerdict dark={dark}/>
          <LevelBadge dark={dark} label={tr("a²+b²=c² · rearrangement proof · hundreds of known proofs · integer triples", "a²+b²=c² · dimostrazione per ridisposizione · centinaia di dimostrazioni note · terne intere")}/>
          <Next dark={dark} onClick={next} label={tr("Four angles, one number →", "Quattro angoli, un numero →")}/>
        </motion.div>
      </motion.div>}
    </AnimatePresence>
  </>
}

// ── S3: Angles, the angle playground ─────────────────────────────────────────
function Eucl_S3({next,dark}){
  const pal=P(dark)
  const[theta,setTheta]=useState(55) // degrees, the angle of line 1
  // The locked call IS this slide's question. It reported nothing, so the
  // SlideVerdict below could never render, and `ok` was the literal true,
  // so the guard around the closing block guarded nothing.
  const callTally=useSlideTallies()
  // The gauge stays locked until the learner commits to what the
  // neighbouring angle will DO when α grows, which is the one thing neither
  // the headline nor the cards state. Handing the rules over in two cards
  // and then offering a control that redraws them asks nothing: press it and
  // the picture answers. The two rule cards sit below the playground, where
  // they read as what was just watched rather than as an instruction sheet.
  const[called,setCalled]=useState(null)
  const dealCall = useDeal(3)    // the three calls on the neighbouring angle
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",7000)},[])

  // L = 88, not 100: the lower end of the α line sits at 118 + L·sin θ, and
  // at 100 it left the 210-tall frame for every θ between 67° and 113°,
  // including the 90° the slide stops to name as the perpendicular case.
  const W=300,H=210,cx=150,cy=118
  const L=88
  const rad=theta*Math.PI/180

  // Four angles when two lines cross
  const a1=theta          // top-right
  const a2=180-theta      // top-left
  const a3=theta          // bottom-left (vertical angle = a1)
  const a4=180-theta      // bottom-right (vertical angle = a2)

  // Line endpoints
  const x1=cx+L*Math.cos(rad),   y1=cy-L*Math.sin(rad)
  const x2=cx-L*Math.cos(rad),   y2=cy+L*Math.sin(rad)
  const x3=cx+L,                  y3=cy
  const x4=cx-L,                  y4=cy

  // Every arc on this slide runs counter-clockwise on screen, which on a
  // y-down canvas is sweep-flag 0. The helper used to take an `invert`
  // parameter that no call site ever set.
  const angleArcPath=(startDeg,endDeg,r)=>{
    const s=startDeg*Math.PI/180
    const e=endDeg*Math.PI/180
    const x1=cx+r*Math.cos(s), y1=cy-r*Math.sin(s)
    const x2=cx+r*Math.cos(e), y2=cy-r*Math.sin(e)
    const large=Math.abs(endDeg-startDeg)>180?1:0
    return `M ${x1},${y1} A ${r},${r} 0 ${large},0 ${x2},${y2}`
  }

  return <>
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:tr("Turn one of those two lines and watch what the other three angles do about it. Not one of them gets a choice.", "Ruota una di quelle due rette e guarda che cosa fanno gli altri tre angoli. Nessuno di loro ha scelta.") },
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={"#7050d0"}>{tr(<>Angles</>, <>Angoli</>)}</SlideEyebrow>
      <div style={{borderLeft:"5px solid #7050d0",paddingLeft:"1.2rem",marginBottom:"1rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.82rem",fontWeight:800,
          color:pal.ink,lineHeight:1.22,letterSpacing:"-0.015em",marginBottom:"0.6rem"}}>{tr(<>
          Two lines cross. Four angles appear. Only one number matters.
        </>, <>Due rette si incrociano. Compaiono quattro angoli. Conta un solo numero.</>)}</div>
        {/* THE THREAD: one quiet line saying where the reader has just come from.
            Every chapter wears the same shape for it, so it reads as a hand-off
            rather than as the first sentence of the lesson. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.24rem,4vw,1.34rem)",
          fontWeight:500,color:pal.ink,lineHeight:1.6,
          marginTop:"0.75rem",marginBottom:"1rem",
          padding:"0.85rem 1rem",borderRadius:14,
          borderLeft:`5px solid ${pal.sand}`,
          background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>{tr(<>
          That proof leaned on corners coming to 180° and you let it through. Time to earn it.
          Two lines crossing is the smallest picture in geometry, and a surprising amount of the
          rest rests on it.
        </>, <>Quella dimostrazione si appoggiava su vertici che fanno 180° e tu l'hai lasciata passare. È ora di guadagnarselo. Due rette che si incrociano sono il disegno più piccolo della geometria, e una parte sorprendente del resto poggia lì.</>)}</div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
          color:pal.ink,lineHeight:1.8}}>{tr(<>
          Four angles, and they are nowhere near four independent numbers. Work out
          what ties them together before the gauge does it for you.
        </>, <>Quattro angoli, e sono lontanissimi dall'essere quattro numeri indipendenti. Scopri che cosa li lega prima che lo faccia l'indicatore per te.</>)}</div>
      </div>
    </motion.div>

    {/* The commitment. The gauge below stays locked until this is
        answered, so the first thing the learner does on this slide is
        produce a claim rather than receive one. */}
    <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}} transition={{delay:0.12}}
      style={{borderRadius:12,padding:"0.9rem 1.05rem",marginBottom:"0.9rem",
        background:dark?"rgba(112,80,208,0.12)":"rgba(112,80,208,0.11)",
        border:"2px solid rgba(112,80,208,0.4)"}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
        letterSpacing:"0.13em",textTransform:"uppercase",color:TXT("#7050d0", dark),marginBottom:"0.45rem"}}>{tr(<>
        Call it first
      </>, <>Dillo prima</>)}</div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.7}}>
        {/* The angle and its value are one reading, and "2000 years" below
            is a number with its unit: both were splitting at a line end. */}{tr(<>
        The picture below starts at <b style={{color:TXT("#c080f0", dark),fontWeight:800,whiteSpace:"nowrap"}}>α = 55°</b>, and the angle
        next to it reads <b style={{color:TXT("#80c0f0", dark),fontWeight:800}}>125°</b>. Now push α up towards 120°.
        <span style={{display:"block",marginTop:"0.35rem",fontSize:"1.3rem",fontWeight:800}}>
          That neighbouring angle will…
        </span></>, <>Il disegno qui sotto parte da <b style={{color:TXT("#c080f0", dark),fontWeight:800,whiteSpace:"nowrap"}}>α = 55°</b>, e l'angolo accanto segna <b style={{color:TXT("#80c0f0", dark),fontWeight:800}}>125°</b>. Ora spingi α verso 120°.<span style={{display:"block",marginTop:"0.35rem",fontSize:"1.3rem",fontWeight:800}}>Quell'angolo vicino…</span></>)}
      </div>
      <div style={{display:"flex",gap:"0.4rem",marginTop:"0.6rem",flexWrap:"wrap"}}>
        {/* Three equal full-width rows. At "1 1 8rem" the row broke two
            and one, and the first chip wrapped into "climb with" over a
            stranded "it". */}
        {dealCall.map(o=>[["up",tr("climb with it", "sale insieme")],["down",tr("drop away", "scende")],["hold",tr("hold at 125°", "resta a 125°")]][o]).map(([key,label])=>(
          <motion.button key={key} whileHover={called?{}:{y:-2}} whileTap={{scale:0.96}}
            onClick={()=>{if(!called){callTally.mark("call",key==="down",true);setCalled(key);playSound(key==="down"?"correct":"wrong")
                coachSay(key==="down"?"correct":"wrong", key==="down"
                  ? tr("It drops away, and the two of them go on sharing 180 degrees the whole time.", "Scende, e i due continuano a spartirsi 180 gradi per tutto il tempo.")
                  : tr("Push it further and watch the gauge rather than the drawing. One of the two is going the other way, and it has no say in the matter.", "Spingi ancora e guarda l'indicatore invece del disegno. Uno dei due va nella direzione opposta, e non ha voce in capitolo."))}}}
            style={{flex:"1 1 100%",padding:"0.55rem 0.8rem",borderRadius:12,cursor:called?"default":"pointer",
              border:`2px solid ${called===key?"#7050d0":"rgba(112,80,208,0.35)"}`,
              background:called===key?"#7050d0":"transparent",
              color:TXT(called===key?"#fff":"#7050d0", dark),opacity:called&&called!==key?0.45:1,
              fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:800}}>
            {label}
          </motion.button>
        ))}
      </div>
      {called&&<motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
        style={{marginTop:"0.7rem",paddingTop:"0.7rem",borderTop:"1.5px solid rgba(112,80,208,0.3)",
          fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.7}}>
        {called==="down"
          ?<>{tr(<>You called it. The two of them sit on a straight line, so their total is pinned at{" "}
            <b style={{color:TXT("#7050d0", dark),fontWeight:800}}>180°</b> and one can only grow by taking from the other.</>, <>L'avevi detto. I due stanno su una retta, quindi il loro totale è bloccato a <b style={{color:TXT("#7050d0", dark),fontWeight:800}}>180°</b> e uno può crescere solo prendendo dall'altro.</>)}</>
          :<>{tr(<>It drops. The two of them sit on a straight line, so their total is pinned at{" "}
            <b style={{color:TXT("#7050d0", dark),fontWeight:800}}>180°</b>, and nothing pinned at 180 can have both halves rise.</>, <>Scende. I due stanno su una retta, quindi il loro totale è bloccato a <b style={{color:TXT("#7050d0", dark),fontWeight:800}}>180°</b>, e niente di bloccato a 180 può avere entrambe le metà che salgono.</>)}</>}
        {tr(<><span style={{display:"block",marginTop:"0.3rem",color:pal.ink2}}>
          The gauge is unlocked. Drive α to the ends and watch which of the four numbers moves with it.
        </span></>, <><span style={{display:"block",marginTop:"0.3rem",color:pal.ink2}}>L'indicatore è sbloccato. Porta α agli estremi e guarda quale dei quattro numeri si muove con lui.</span></>)}
      </motion.div>}
    </motion.div>

    {/* The one number the slide is about, live and at hero size, with the
        instruction reduced to two words on a pill. */}
    <div style={{textAlign:"center",marginBottom:"0.9rem"}}>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.75rem,7.2vw,2.3rem)",fontWeight:800,
        color:pal.ink,lineHeight:1.15,letterSpacing:"-0.02em"}}>
        α = <motion.span key={theta} initial={{scale:1.2}} animate={{scale:1}}
          transition={{type:"spring",stiffness:420,damping:17}}
          style={{display:"inline-block",color:TXT("#c080f0", dark)}}>{theta}°</motion.span>
      </div>
      <div style={{display:"inline-flex",alignItems:"center",gap:"0.5rem",marginTop:"0.55rem",
        fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
        letterSpacing:"0.08em",textTransform:"uppercase",
        color:TXT(called?"#7050d0":pal.ink2, dark),
        background:called?(dark?"rgba(112,80,208,0.2)":"rgba(112,80,208,0.1)"):"transparent",
        border:`1.5px solid ${called?"#7050d0":pal.bdr}`,borderRadius:20,padding:"0.42rem 1rem"}}>
        {called
          ?<><motion.span animate={{x:[0,5,0]}} transition={{duration:1.5,repeat:Infinity,ease:"easeInOut"}}
              style={{display:"inline-block"}}>↔</motion.span>{tr(<>Drag α</>, <>Trascina α</>)}</>
          :<>{tr(<><span aria-hidden="true">🔒</span>Locked until you call it</>, <><span aria-hidden="true">🔒</span>Bloccato finché non lo dici</>)}</>}
      </div>
    </div>

    {/* Interactive card */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.2}}
      style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",
        boxShadow:dark?"0 8px 40px rgba(0,0,0,0.5)":"0 8px 36px rgba(0,0,0,0.12)",
        border:"2px solid rgba(112,80,208,0.4)"}}>

      {/* Header: live angle display */}
      <div style={{background:dark?"linear-gradient(135deg,#180e2a,#2c1848)":"linear-gradient(135deg,#280e4a,#401868)",
        padding:"0.8rem 1.2rem",display:"flex",justifyContent:"space-between",alignItems:"center"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:"#fff",fontWeight:700}}>{tr(<>
          Two crossing lines
        </>, <>Due rette che si incrociano</>)}</div>
        <div style={{display:"flex",gap:"1.2rem"}}>
          {[{l:"α",v:a1,col:"#c080f0"},{l:called?"180°−α":tr("its neighbour", "il suo vicino"),v:a2,col:"#80c0f0"}].map(({l,v,col})=>(
            <div key={l} style={{textAlign:"center"}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,color:"rgba(255,255,255,0.68)"}}>{l}</div>
              {/* These two numbers are read on the purple band above, not on
                  the page, so TXT is wrong here: in light mode it handed back
                  the page variants and printed them at 2.85:1 on a deep
                  violet. The literals were authored for this band and measure
                  4.90 and 6.92 against its lighter stop. */}
              <motion.div key={v}
                initial={{scale:1.2,color:col}} animate={{scale:1}}
                transition={{duration:0.2}}
                style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",color:col,fontWeight:800,lineHeight:1}}>
                {Math.round(v)}°
              </motion.div>
            </div>
          ))}
        </div>
      </div>

      {/* SVG */}
      <div style={{background:dark?"#100c1a":"#f8f4ff"}}>
        {/* Two angles sharing a straight line, which is the whole of the slide:
            one grows, the other gives way, and the pair always comes to 180. The
            description states both and their sum, because the sum is the thing
            that does not move. */}
        <svg role="img" aria-label={tr(`Two lines crossing, with the angle on one side of the straight line measuring ${say(theta,0)} degrees and the angle next to it ${say(180-theta,0)} degrees. ${called ? "Together they lie along a straight line and come to 180." : ""}`, `Due rette che si incrociano, con l'angolo da un lato della retta che misura ${say(theta,0)} gradi e l'angolo accanto ${say(180-theta,0)} gradi. ${called ? "Insieme stanno lungo una retta e fanno 180." : ""}`)}
          viewBox={`0 0 ${W} ${H}`} width="100%" style={{display:"block"}}>
          {/* The arcs keep the raw hue, which is a fill. The READINGS on them
              are type and take the text-safe partner: #80c0f0 measured 1.81:1
              on the lavender panel, and the halo cannot help a colour that is
              too pale for the surface the halo paints. */}
          {/* Angle arcs */}
          {/* top-right arc, alpha */}
          <path d={angleArcPath(0,theta,38)} fill="rgba(192,128,240,0.2)" stroke="#c080f0" strokeWidth={1.5}/>
          <text x={cx+52*Math.cos(rad/2)} y={cy-52*Math.sin(rad/2)+4}
            fontSize={19} fontFamily="DM Mono" fill={TXT("#c080f0", dark)} textAnchor="middle" fontWeight="bold"
            stroke={dark?"#100c1a":"#f8f4ff"} strokeWidth={3} paintOrder="stroke">
            {Math.round(a1)}°
          </text>
          {/* top-left arc, 180-alpha */}
          <path d={angleArcPath(theta,180,38)} fill="rgba(128,192,240,0.2)" stroke="#80c0f0" strokeWidth={1.5}/>
          <text x={cx+52*Math.cos((theta+180)/2*Math.PI/180)} y={cy-52*Math.sin((theta+180)/2*Math.PI/180)+4}
            fontSize={19} fontFamily="DM Mono" fill={TXT("#80c0f0", dark)} textAnchor="middle" fontWeight="bold"
            stroke={dark?"#100c1a":"#f8f4ff"} strokeWidth={3} paintOrder="stroke">
            {Math.round(a2)}°
          </text>
          {/* bottom-left, vertical = alpha */}
          <path d={angleArcPath(180,180+theta,32)} fill="rgba(192,128,240,0.15)" stroke="#c080f0" strokeWidth={1.5} strokeDasharray="3,3"/>
          <text x={cx+46*Math.cos((180+theta/2)*Math.PI/180)} y={cy-46*Math.sin((180+theta/2)*Math.PI/180)+4}
            fontSize={19} fontFamily="DM Mono" fill={TXT("#c080f0", dark)} textAnchor="middle" fontWeight="bold"
            stroke={dark?"#100c1a":"#f8f4ff"} strokeWidth={3} paintOrder="stroke">
            {Math.round(a3)}°
          </text>
          {/* bottom-right, vertical = 180-alpha */}
          <path d={angleArcPath(180+theta,360,32)} fill="rgba(128,192,240,0.15)" stroke="#80c0f0" strokeWidth={1.5} strokeDasharray="3,3"/>
          <text x={cx+46*Math.cos((180+theta+a2/2)*Math.PI/180)} y={cy-46*Math.sin((180+theta+a2/2)*Math.PI/180)+4}
            fontSize={19} fontFamily="DM Mono" fill={TXT("#80c0f0", dark)} textAnchor="middle" fontWeight="bold"
            stroke={dark?"#100c1a":"#f8f4ff"} strokeWidth={3} paintOrder="stroke">
            {Math.round(a4)}°
          </text>

          {/* The two lines */}
          <line x1={x2} y1={y2} x2={x1} y2={y1}
            stroke="#c080f0" strokeWidth={3} strokeLinecap="round"/>
          <line x1={x4} y1={y4} x2={x3} y2={y3}
            stroke="#80c0f0" strokeWidth={3} strokeLinecap="round"/>

          {/* Centre dot */}
          <circle cx={cx} cy={cy} r={5} fill="#fff" stroke="#7050d0" strokeWidth={2}/>

        </svg>
      {/* The legend names what the colours actually mark: the two PURPLE
          arcs are one vertical pair (both α), the two BLUE arcs are the
          other vertical pair, and any purple-plus-blue neighbour is the
          adjacent pair. The numbers below it are tinted to match those same
          arcs. */}
      {/* This legend states the 180° relation outright, so it waits until
          the learner has committed to it rather than pre-empting them. */}
      {called&&<motion.div initial={{opacity:0}} animate={{opacity:1}}
        style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,
        textAlign:"center",padding:"0.35rem 0.5rem 0.55rem",
        color:pal.ink2,lineHeight:1.6}}>
        {tr(<><span style={{color:TXT("#c080f0", dark)}}>■ {Math.round(a1)}° twice</span>
        {"  ·  "}
        <span style={{color:TXT("#80c0f0", dark)}}>■ {Math.round(a2)}° twice</span>
        {"  ·  "}
        <span>any neighbouring pair: {Math.round(a1)}+{Math.round(a2)} = 180°</span></>, <><span style={{color:TXT("#c080f0", dark)}}>■ {Math.round(a1)}° due volte</span> · <span style={{color:TXT("#80c0f0", dark)}}>■ {Math.round(a2)}° due volte</span> · <span>qualunque coppia di vicini: {Math.round(a1)}+{Math.round(a2)} = 180°</span></>)}
      </motion.div>}
      </div>

      {/* Slider */}
      <div style={{padding:"0.75rem 1.2rem",
        background:dark?"rgba(0,0,0,0.2)":"rgba(255,255,255,0.88)",
        borderTop:"1px solid rgba(112,80,208,0.1)"}}>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"baseline",
          fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,
          color:pal.ink2,marginBottom:"0.35rem"}}>
          {tr(<><span>angle α</span>
          <span style={{fontWeight:800,fontSize:"1.4rem",color:TXT("#c080f0", dark)}}>α = {theta}°</span></>, <><span>angolo α</span><span style={{fontWeight:800,fontSize:"1.4rem",color:TXT("#c080f0", dark)}}>α = {theta}°</span></>)}
        </div>
        <div style={{marginBottom:"0.5rem"}}>
          <DragGauge dark={dark} value={theta} onChange={setTheta} min={15} max={165} step={1}
            ariaLabel={tr("angle alpha, in degrees", "angolo alfa, in gradi")} valueText={tr(`alpha = ${theta} degrees`, `alfa = ${theta} gradi`)}
            accent="#7050d0" disabled={!called}/>
        </div>
        {called&&<motion.div key={theta===90?"right":"other"}
          initial={{opacity:0}} animate={{opacity:1}} transition={{duration:0.2}}
          style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.7}}>
          {theta===90
            ?<>{tr(<><strong style={{color:TXT("#7050d0", dark)}}>Special case:</strong> all four angles are 90°. The lines are perpendicular.</>, <><strong style={{color:TXT("#7050d0", dark)}}>Caso speciale:</strong> tutti e quattro gli angoli sono di 90°. Le rette sono perpendicolari.</>)}</>
            :<>{tr(<>α = {theta}°, so the supplementary angle = {180-theta}°. Check: {theta}+{180-theta} = 180°. ✓</>, <>α = {theta}°, quindi l'angolo supplementare = {180-theta}°. Verifica: {theta}+{180-theta} = 180°. ✓</>)}</>}
        </motion.div>}
      </div>
    </motion.div>

    {/* The three results arrive AFTER the drag rather than before it, and
        are introduced as the names for what the gauge was doing. Two rule
        cards above the playground would state the first two of these in
        weaker words on the same slide. */}
    {/* Gated on the call, like the legend and the closing strip above:
        the middle card states the gate's answer word for word, and the
        eyebrow claims a drag that may not have happened. */}
    {called&&<>
    <SlideEyebrow dark={dark} color={"#7050d0"} upper>{tr(<>Three names for what that crossing does</>, <>Tre nomi per quello che fa quell'incrocio</>)}</SlideEyebrow>
    {/* Three key angle theorems */}
    <div style={{display:"flex",flexDirection:"column",gap:"0.5rem",marginBottom:"0.9rem"}}>
      {[
        {col:"#7050d0",sym:tr("Vertical angles", "Angoli opposti al vertice"),desc:tr("Two lines cross, and the angles facing each other are equal. Always, and not because nobody has found an exception: each of them plus the angle between them makes a straight line, so both must be what is left over from the same 180°.", "Due rette si incrociano, e gli angoli che si guardano sono uguali. Sempre, e non perché nessuno abbia trovato un'eccezione: ognuno di loro più l'angolo in mezzo fa una retta, quindi entrambi devono essere quello che avanza dagli stessi 180°.")},
        {col:pal.warm,sym:tr("Supplementary angles", "Angoli supplementari"),desc:tr("Neighbours at a crossing come to 180°, because laid end to end they are a straight line.", "Gli angoli vicini in un incrocio fanno 180°, perché messi uno dopo l'altro sono una retta.")},
        {col:pal.sage,sym:tr("Triangle angle sum", "Somma degli angoli di un triangolo"),desc:tr("Draw the one parallel to the base through the opposite vertex, which the fifth postulate guarantees. The two angles it opens on either side are the base angles moved, and with the apex they fill a straight line: 180°. Take the fifth postulate away and that line is no longer available, which is why the sum is exactly where the trouble starts.", "Traccia per il vertice opposto l'unica parallela alla base, quella che il quinto postulato garantisce. I due angoli che apre ai lati sono gli angoli alla base spostati, e con quello al vertice riempiono una retta: 180°. Togli il quinto postulato e quella retta non c'è più, ed ecco perché la somma è proprio il punto in cui cominciano i guai.")},
      ].map(({col,sym,desc})=>(
        <div key={sym} className="eu-def" style={{padding:"0.8rem 1rem",borderRadius:12,
          background:dark?`${col}0d`:`${col}07`,border:`1.5px solid ${col}33`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",
            color:TXT(col, dark),fontWeight:800,lineHeight:1.3}}>{sym}</div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
            color:pal.ink,lineHeight:1.65}}>{desc}</div>
        </div>
      ))}
    </div>
    </>}

    {/* THE CLOSING DRILL IS GONE. One more multiple choice after the
        slide had already shown the thing, and the reader is several
        screens from where the idea was. The question now lives in
        practice, which is where a drill earns its keep. */}
    {called&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      {/* This strip says the one thing the slide otherwise never says:
          vertical angles being equal is not a second fact to memorise but a
          consequence of the relation the learner committed to at the gate.
          "Two distinct values, four angles, one number determines
          everything" would repeat the takeaway one block above and the
          headline at the top of the slide, for the third time on one
          screen. */}
      <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.11)",
        border:`1.5px solid ${pal.sage}`,fontSize:"1.3rem",color:pal.ink,lineHeight:1.8}}>{tr(<>
        Only one of those two rules is doing any work. Take a pair of opposite angles: both share
        a straight line with the{" "}
        <b style={{color:TXT("#7050d0", dark),fontWeight:800}}>same neighbour</b>, so both are 180°
        minus that one number, and they have nowhere to differ. Vertical angles are the straight
        line counted twice.
      </>, <>Solo una di quelle due regole sta lavorando. Prendi una coppia di angoli opposti: entrambi condividono una retta con lo <b style={{color:TXT("#7050d0", dark),fontWeight:800}}>stesso vicino</b>, quindi entrambi valgono 180° meno quel numero, e non hanno modo di differire. Gli angoli opposti al vertice sono la retta contata due volte.</>)}</div>
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label={tr("vertical angles equal · adjacent sum 180° · triangle sum 180°", "angoli opposti uguali · adiacenti sommano 180° · somma nel triangolo 180°")}/>
      <Next dark={dark} onClick={next} label={tr("Clones, and mere copies →", "Cloni, e semplici copie →")}/>
    </motion.div>}
  </>
}

// ── S4: Triangles, congruence and similarity ──────────────────────────────────
function Eucl_S4({next,dark}){
  const pal=P(dark)
  const[tab,setTab]=useState("congruence")
  // The closing question asks how area answers to scale, which is shown
  // live on the Similarity tab and mentioned nowhere on Congruence. It
  // waits until that tab has actually been opened.
  const[sawSim,setSawSim]=useState(false)
  const[scale,setScale]=useState(1.6)
  const[congMode,setCongMode]=useState("reflect")
  // Which set of three facts the learner commits to on the congruence tab,
  // before the criteria are named. The gate is below.
  const[pinned,setPinned]=useState(null)
  // Two tabs, one panel. The row records which of the two have been opened so
  // a reader who has read both can see that they have.
  const[seenTab,setSeenTab]=useState(()=>new Set(["congruence"]))
  const dealPin  = useDeal(4)    // the four kinds of data that might pin a triangle
  const[ans,setAns]=useState(null)
  const ok=ans
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",7000)},[])

  const W=300,H=200

  const k=scale/1.6
  const kR=Math.round(k*100)/100

  // The drawn triangle scales about its own centroid by exactly k, so every
  // label around it is true. An extra factor folded into the drawing alone
  // makes the panel print a k and a k² the shape does not have: at the
  // opening position it reads "k = 1.00" beside a shape visibly smaller than
  // the original it is supposed to equal. The triangle is small enough to
  // stay inside the frame at the gauge's maximum of k = 1.5625 without any
  // such fudge.
  const T0=[[38,150],[128,150],[98,75]]
  const SCX=88, SCY=125                          // T0 centroid, scale centre
  const Ts=T0.map(([x,y])=>[SCX+(x-SCX)*k, SCY+(y-SCY)*k])
  const polyStr=pts=>pts.map(p=>p.join(",")).join(" ")

  // Congruent copy of T0: a genuine isometry (reflect, rotate, translate),
  // so side lengths and angles never change, only position and orientation.
  const dxC=140
  const cx0=(T0[0][0]+T0[1][0]+T0[2][0])/3
  const cy0=(T0[0][1]+T0[1][1]+T0[2][1])/3
  const T2=T0.map(([x,y])=>{
    if(congMode==="reflect") return[2*cx0-x+dxC,y]          // mirror across a vertical line, then shift over
    if(congMode==="rotate") return[2*cx0-x+dxC,2*cy0-y]     // 180° turn about the centroid, then shift over
    return[x+dxC,y]                                          // pure slide
  })
  const congLabel=tr({reflect:"reflected",rotate:"rotated",translate:"translated"}, {reflect:"riflesso",rotate:"ruotato",translate:"traslato"})[congMode]

  const area0=Math.abs((T0[1][0]-T0[0][0])*(T0[2][1]-T0[0][1])-(T0[2][0]-T0[0][0])*(T0[1][1]-T0[0][1]))/2
  const areaS=Math.abs((Ts[1][0]-Ts[0][0])*(Ts[2][1]-Ts[0][1])-(Ts[2][0]-Ts[0][0])*(Ts[1][1]-Ts[0][1]))/2


  // Pi watched this question in silence before. A miss now brings a real
  // hand on the first attempt, because a second blind guess teaches nothing.
  const pi = useCoachCompanion({ dark, wrongThreshold: 1 })

  return <>
    <CoachTakeover {...pi.takeoverProps}/>
    <SlideIntro dark={dark} beats={[
      { mood:"challenge", eyebrow:"Coach Pi",
        text:tr("Congruent and similar trip up nearly everybody. One is a clone. The other is only the same shape.", "Congruente e simile fanno inciampare quasi tutti. Uno è un clone. L'altro ha solo la stessa forma.") },
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={"#c04000"}>{tr(<>Triangles</>, <>Triangoli</>)}</SlideEyebrow>
      <div style={{borderLeft:"5px solid #c04000",paddingLeft:"1.2rem",marginBottom:"1rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.82rem",fontWeight:800,
          color:pal.ink,lineHeight:1.22,letterSpacing:"-0.015em",marginBottom:"0.6rem"}}>{tr(<>
          When are two triangles the same? When are they just copies?
        </>, <>Quando due triangoli sono lo stesso? Quando sono solo copie?</>)}</div>
        {/* THE THREAD: this slide opens from what the last one left behind. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.24rem,4vw,1.34rem)",
          fontWeight:500,color:pal.ink,lineHeight:1.6,
          marginTop:"0.75rem",marginBottom:"1rem",
          padding:"0.85rem 1rem",borderRadius:14,
          borderLeft:`5px solid ${pal.sand}`,
          background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>{tr(<>
          At a crossing, angles came in pairs that had no choice but to agree. Here agreement gets
          a name. Two names, because there are two different ways for triangles to count as the
          same thing.
        </>, <>In un incrocio, gli angoli venivano a coppie che non potevano fare altro che essere d'accordo. Qui l'accordo prende un nome. Due nomi, perché ci sono due modi diversi in cui due triangoli contano come la stessa cosa.</>)}</div>
        {/* Two definitions in one paragraph read as one blur. One card
            each, in the colour each one owns for the rest of the slide. */}
        {/* Two definitions at half a phone each is 131px, five lines of
            two words. One column there. */}
        <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(196px, 100%), 1fr))",gap:"0.6rem"}}>
          {[
            {col:"#c04000",n:tr("Congruent", "Congruenti"),sym:"≅",d:tr("a clone. Same angles, same side lengths, nothing left to differ about", "un clone. Stessi angoli, stesse lunghezze dei lati, niente su cui essere diversi")},
            {col:pal.sage,n:tr("Similar", "Simili"),sym:"~",d:tr("the same shape wearing a different size. Scale one and it lands on the other", "la stessa forma con addosso una misura diversa. Ingrandiscine uno e finisce sull'altro")},
          ].map(({col,n,sym,d})=>(
            <div key={n} style={{borderRadius:12,padding:"0.7rem 0.85rem",
              border:`2px solid ${col}`,background:dark?`${col}14`:`${col}0a`}}>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:800,color:TXT(col, dark),lineHeight:1.2}}>
                {n} <span style={{fontFamily:"'DM Mono',monospace"}}>{sym}</span>
              </div>
              <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.5,marginTop:"0.25rem"}}>{d}</div>
            </div>
          ))}
        </div>
        {/* THE TWO SYMBOLS READ THEMSELVES, AND NOBODY SAYS SO. A reader
            handed ≅ and ~ in the same breath now has two squiggles to keep
            apart and will mix them up for a year. They are not arbitrary:
            one is built out of the other plus an equals sign, and saying
            that once replaces the memorising entirely.
            _TEACHING_STANDARD rule 13. */}
        <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.65,marginTop:"0.6rem"}}>{tr(<>
          Those two marks are not a pair of squiggles to be kept apart by brute force.
          The <b style={{fontFamily:"'DM Mono',monospace",color:TXT(pal.sage, dark)}}>~</b> on
          its own says <i>same shape</i>. Set it on top of an equals sign and you get{" "}
          <b style={{fontFamily:"'DM Mono',monospace",color:TXT("#c04000", dark)}}>≅</b>:{" "}
          <b style={{fontWeight:800}}>same shape and same size, in one mark</b>, which is
          precisely what a clone is. The harder-looking symbol is the easier one with its
          extra promise written underneath it.
        </>, <>Quei due segni non sono un paio di scarabocchi da tenere distinti a forza. Il <b style={{fontFamily:"'DM Mono',monospace",color:TXT(pal.sage, dark)}}>~</b> da solo dice <i>stessa forma</i>. Mettilo sopra un segno di uguale e ottieni <b style={{fontFamily:"'DM Mono',monospace",color:TXT("#c04000", dark)}}>≅</b>: <b style={{fontWeight:800}}>stessa forma e stessa misura, in un segno solo</b>, che è esattamente un clone. Il simbolo dall'aria più difficile è quello facile con la sua promessa in più scritta sotto.</>)}</div>
      </div>
    </motion.div>

    {/* THE ONE NUMBER THIS SLIDE SPENDS, AND WHAT THIS CHAPTER'S OWN PRACTICE
        ASKS OF IT. ASA works because two angles hand you the third, which
        costs a triangle's 180°, and the chapter never said where that comes
        from: it earns the straight line's 180° on the crossing slide and
        then uses the triangle's as though it were the same fact. It is not,
        and the difference is postulate V, which was granted on the first
        slide. Three questions in this chapter's bank then ask for the angle
        sum of a quadrilateral, a hexagon and a regular pentagon, and every
        one of their explanations teaches (n − 2) × 180 from scratch, after
        the answer was due. Both halves are short, and both are counted
        rather than recalled, which is the only reason they belong on screen.
        Ungated on purpose: the repair button for
        `angle-sum-is-a-number-to-recall` opens this slide, and a reader
        arriving to be helped should not have to answer a gate first. */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.18,duration:0.4}}
      className="kaus-cardx" style={{borderRadius:16,padding:"1rem 1.1rem",marginBottom:"1.1rem",
      borderLeft:`5px solid ${pal.warm}`,background:dark?`${pal.warm}14`:`${pal.warm}0a`}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
        letterSpacing:"0.1em",textTransform:"uppercase",color:pal.ink2,marginBottom:"0.35rem"}}>{tr(<>
        Where the 180° comes from
      </>, <>Da dove vengono i 180°</>)}</div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.25rem",color:pal.ink,lineHeight:1.72}}>{tr(<>
        Two angles of a triangle hand you the third, and that costs a fact: the three come
        to <b style={{color:pal.warmT}}>180°</b>. It is postulate V doing the work, and the
        picture is the whole proof.
      </>, <>Due angoli di un triangolo ti danno il terzo, e questo costa un fatto: i tre fanno <b style={{color:pal.warmT}}>180°</b>. È il postulato V a fare il lavoro, e il disegno è tutta la dimostrazione.</>)}</div>
      {/* THE ARGUMENT IS A PICTURE, so it is drawn rather than described: the
          paragraph that stood here spent four lines saying where the two base
          angles turn up again, which put this card's opening run over 1900px
          on its own. The dashed line is the single parallel postulate V
          grants, and the three wedges along it are the three angles of the
          triangle with nothing left over. */}
      <svg viewBox="0 0 330 150" width="100%" role="img" style={{display:"block",margin:"0.6rem 0 0.2rem"}}
        aria-label={tr("A triangle with a dashed line drawn through its top corner, parallel to its base. The two angles at the base turn up again at the top corner, one on each side of the triangle’s own top angle, and the three of them together fill the straight dashed line, which is why they come to 180 degrees.", "Un triangolo con una linea tratteggiata tracciata per il vertice in alto, parallela alla base. I due angoli alla base ricompaiono nel vertice in alto, uno per lato rispetto all'angolo in alto del triangolo, e tutti e tre insieme riempiono la retta tratteggiata, ed ecco perché fanno 180 gradi.")}>
        <line x1="34" y1="46" x2="296" y2="46" stroke={pal.ink2} strokeWidth="2" strokeDasharray="7,5"/>
        <polygon points="56,118 274,118 150,46" fill={dark?`${pal.warm}1e`:`${pal.warm}14`}
          stroke={pal.warm} strokeWidth="2.5"/>
        {/* the three wedges: the triangle's own top angle, and the two base
            angles reappearing against the parallel, left and right of it */}
        <path d="M 150 46 L 124 46 A 26 26 0 0 0 134 64 Z" fill={pal.sageF} opacity="0.85"/>
        <path d="M 150 46 L 176 46 A 26 26 0 0 1 166 64 Z" fill={pal.sandF} opacity="0.85"/>
        <path d="M 150 46 L 134 64 A 26 26 0 0 0 166 64 Z" fill={pal.warmF} opacity="0.85"/>
        <path d="M 56 118 L 82 118 A 26 26 0 0 0 71 101 Z" fill={pal.sageF} opacity="0.85"/>
        <path d="M 274 118 L 248 118 A 26 26 0 0 1 259 101 Z" fill={pal.sandF} opacity="0.85"/>
        <text x="121" y="40" fontSize="18" fontWeight="700" textAnchor="middle"
          fontFamily="'DM Mono',monospace" fill={TXT(pal.sage, dark)}>β</text>
        <text x="179" y="40" fontSize="18" fontWeight="700" textAnchor="middle"
          fontFamily="'DM Mono',monospace" fill={TXT(pal.sand, dark)}>γ</text>
        <text x="150" y="38" fontSize="18" fontWeight="700" textAnchor="middle"
          fontFamily="'DM Mono',monospace" fill={TXT(pal.warm, dark)}>α</text>
        {/* THE TWO BASE LABELS SAT ON THE CAPTION'S OWN BASELINE and collided
            with its first and last characters. They move up inside the
            triangle, where each one is beside the wedge it names, and the
            caption keeps the bottom line to itself. */}
        <text x="84" y="110" fontSize="18" fontWeight="700" textAnchor="middle"
          fontFamily="'DM Mono',monospace" fill={TXT(pal.sage, dark)}>β</text>
        <text x="246" y="110" fontSize="18" fontWeight="700" textAnchor="middle"
          fontFamily="'DM Mono',monospace" fill={TXT(pal.sand, dark)}>γ</text>
        <text x="150" y="141" fontSize="18" textAnchor="middle"
          fontFamily="'DM Mono',monospace" fill={pal.ink2}>{tr(<>β + α + γ fills the line</>, <>β + α + γ riempie la retta</>)}</text>
      </svg>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.25rem",color:pal.ink,lineHeight:1.72,
        marginTop:"0.55rem",paddingTop:"0.55rem",borderTop:`1px solid ${pal.bdr}`}}>{tr(<>
        And it is not only a triangle’s. One diagonal across a quadrilateral drops it into two
        triangles, sharing out every corner the shape had, so its angles come
        to <b style={{color:pal.warmT}}>2 × 180°</b>. Every diagonal from one corner of any
        polygon runs the same count: n corners give <b style={{color:pal.warmT}}>n − 2</b>{" "}
        triangles, so the total is (n − 2) × 180°. Counted, never remembered.
      </>, <>E non vale solo per un triangolo. Una diagonale attraverso un quadrilatero lo divide in due triangoli, che si spartiscono ogni angolo che la figura aveva, quindi i suoi angoli fanno <b style={{color:pal.warmT}}>2 × 180°</b>. Ogni diagonale da un vertice di qualunque poligono fa lo stesso conto: n vertici danno <b style={{color:pal.warmT}}>n − 2</b> triangoli, quindi il totale è (n − 2) × 180°. Contato, mai ricordato a memoria.</>)}</div>
    </motion.div>

    {/* Tab switcher */}
    <div style={{display:"flex",gap:"0.4rem",marginBottom:"0.8rem"}}>
      {[["congruence",tr("Congruence", "Congruenza"),"#c04000"],["similarity",tr("Similarity", "Similitudine"),pal.sage]].map(([key,label,col])=>(
        <motion.button key={key} whileHover={tab!==key?{y:-2}:{}} whileTap={{scale:0.97}}
          onClick={()=>{setTab(key);setSeenTab(p=>p.has(key)?p:new Set([...p,key]));if(key==="similarity")setSawSim(true)}}
          style={{flex:1,padding:"0.65rem",border:"none",borderRadius:12,cursor:"pointer",
            background:tab===key?col:dark?"rgba(255,255,255,0.06)":"rgba(0,0,0,0.05)",
            color:TXT(tab===key?"#fff":pal.ink2, dark),
            fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:tab===key?800:600,
            transition:"all 0.2s"}}>
          {seenTab.has(key)&&tab!==key?"✓ ":""}{label}
        </motion.button>
      ))}
    </div>

    <AnimatePresence mode="wait">
      {tab==="congruence"&&(
        <motion.div key="cong" initial={{opacity:0,x:-8}} animate={{opacity:1,x:0}}
          exit={{opacity:0}} transition={{duration:0.25}}>

          <div style={{display:"flex",gap:"0.35rem",marginBottom:"0.6rem"}}>
            {[["reflect",tr("Reflect", "Rifletti")],["rotate",tr("Rotate", "Ruota")],["translate",tr("Translate", "Trasla")]].map(([key,label])=>(
              <motion.button key={key} whileHover={congMode!==key?{y:-2}:{}} whileTap={{scale:0.97}}
                onClick={()=>setCongMode(key)}
                // minWidth 0, or the widest label sets a floor the three
                // buttons cannot go under: at 320 they ran two pixels past
                // the screen and the whole page scrolled sideways.
                style={{flex:1,minWidth:0,padding:"0.45rem 0.3rem",border:"none",borderRadius:6,cursor:"pointer",
                  background:congMode===key?"#c04000":dark?"rgba(255,255,255,0.06)":"rgba(0,0,0,0.05)",
                  color:TXT(congMode===key?"#fff":pal.ink2, dark),
                  fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
                  letterSpacing:"0.04em",transition:"all 0.2s"}}>
                {label}
              </motion.button>
            ))}
          </div>

          <div style={{borderRadius:12,overflow:"hidden",marginBottom:"0.9rem",
            border:"2px solid rgba(192,64,0,0.4)",
            boxShadow:dark?"0 6px 32px rgba(192,64,0,0.2)":"0 6px 24px rgba(192,64,0,0.12)"}}>
            <div style={{background:dark?"linear-gradient(135deg,#1c0800,#341408)":"linear-gradient(135deg,#6a1c00,#a03010)",
              padding:"0.75rem 1.2rem",fontFamily:"'Fraunces',serif",
              fontSize:"1.3rem",color:"#fff",fontWeight:700}}>{tr(<>
              Triangle 2 is Triangle 1, {congLabel}</>, <>Il triangolo 2 è il triangolo 1, {congLabel}</>)}
            </div>
            <div style={{background:dark?"#100a04":"#fef6f0"}}>
              {/* The bar above names the move. The picture is the proof of
                  what the move did NOT do: the second triangle is somewhere
                  else and facing some other way, and it is still the same
                  three sides and the same three angles. That survival is
                  the whole of congruence and only the drawing shows it. */}
              <svg role="img" aria-label={tr(`Two triangles of exactly the same size and shape on one frame. The first sits where it was drawn; the second is the same triangle ${congLabel}, so it stands ${congMode==="translate"?"shifted across to a new place, still facing the same way":congMode==="rotate"?"turned round, facing a different way":"flipped over, a mirror image of the first"}. Not one side length or angle has changed between them.`, `Due triangoli esattamente della stessa misura e forma nello stesso riquadro. Il primo sta dove è stato disegnato; il secondo è lo stesso triangolo ${congLabel}, quindi è ${congMode==="translate"?"spostato in un altro punto, sempre rivolto nello stesso verso":congMode==="rotate"?"ruotato, rivolto in un altro verso":"ribaltato, immagine speculare del primo"}. Nessuna lunghezza o angolo è cambiato tra i due.`)}
                viewBox={`0 0 ${W} ${H}`} width="100%" style={{display:"block"}}>
                {/* Triangle 1 */}
                <polygon points={polyStr(T0)}
                  fill={dark?"rgba(192,64,0,0.2)":"rgba(192,64,0,0.12)"}
                  stroke="#c04000" strokeWidth={2.5}/>
                {/* Triangle 2: a live congruent copy of Triangle 1 */}
                {/* `points` animated with no static `points` attribute
                    alongside it leaves the polygon’s geometry only inside
                    the animation target: on the first paint, and on any
                    render where framer has not yet resolved it, the element
                    carries no points at all and Triangle 2 is missing. The
                    static attribute is the same string, so the reflect,
                    rotate and translate transitions are unaffected. */}
                <motion.polygon points={polyStr(T2)} initial={{points:polyStr(T2)}} animate={{points:polyStr(T2)}} transition={{duration:0.4}}
                  fill={dark?"rgba(192,64,0,0.12)":"rgba(192,64,0,0.11)"}
                  stroke="#c04000" strokeWidth={2.5} strokeDasharray="6,4"/>
                {/* Equal marks */}
                {/* Both pairs of equal-length ticks come off their own
                    edge, from one expression. Hard-coded ticks sit
                    off-centre and float clear of the line they mark while
                    the other pair is correctly centred on theirs, and side
                    by side that reads as a drawing slip rather than as
                    "these two sides are equal". Triangle 1's base runs
                    along y = 150 with its midpoint at x = 83. */}
                {[T0,T2].map((TR,ti)=>(
                  <g key={ti}>
                    {[-5,5].map((off,i)=>(
                      <line key={i} x1={(TR[0][0]+TR[1][0])/2+off} y1={TR[0][1]-6}
                        x2={(TR[0][0]+TR[1][0])/2+off} y2={TR[0][1]+6}
                        stroke="#c04000" strokeWidth={2}/>
                    ))}
                  </g>
                ))}
                <text x={150} y={132} fontSize={22} fontFamily="DM Mono"
                  fill="#c04000" textAnchor="middle" fontWeight="bold"
                  stroke={dark?"#100a04":"#fef6f0"} strokeWidth={3} paintOrder="stroke">≅</text>
                <text x={80} y={186} fontSize={14} fontFamily="DM Mono" fontWeight="bold"
                  fill="#c04000" textAnchor="middle">{tr(<>Triangle 1</>, <>Triangolo 1</>)}</text>
                <text x={(T2[0][0]+T2[1][0]+T2[2][0])/3} y={196} fontSize={14} fontFamily="DM Mono" fontWeight="bold"
                  fill="#c04000" textAnchor="middle">{tr(<>Triangle 2</>, <>Triangolo 2</>)}</text>
              </svg>
            </div>
            <div style={{padding:"0.75rem 1.2rem",
              background:dark?"rgba(0,0,0,0.18)":"rgba(255,255,255,0.88)",
              borderTop:"1px solid rgba(192,64,0,0.15)"}}>
              {/* The substance is the list of moves: flip, rotate, slide,
                  but never scale. An instruction to try the buttons above
                  is stage direction, and the tabs are right there. */}
              {/* This paragraph does not define congruence: the card at
                  the top of the slide already does, in the same words. What
                  is left belongs to the playground, and it names the one
                  move missing from the list, which is the only reason the
                  second tab exists. The possessive here is typed with the
                  curly apostrophe every neighbouring string uses; a straight
                  one renders visibly narrower in Fraunces beside them. */}
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.8,marginBottom:"0.6rem"}}>{tr(<>
                Flip it, turn it, slide it: Triangle 2 keeps Triangle 1’s exact sides and
                angles. <strong style={{color:pal.warmT}}>One move is missing, and it is
                scaling.</strong> That absence is the whole difference between this tab and the
                next.
              </>, <>Ribaltalo, ruotalo, fallo scivolare: il triangolo 2 mantiene esattamente i lati e gli angoli del triangolo 1. <strong style={{color:pal.warmT}}>Manca una mossa, ed è l'ingrandimento.</strong> Quell'assenza è tutta la differenza tra questa scheda e la prossima.</>)}</div>
              {/* The learner sorts the four sets before the criteria are
                  named. Four finished bullets are a rule to read rather
                  than a case to produce, and they leave the tab switch
                  above looking arbitrary, since nothing on this tab would
                  say why a second one is needed. The set that fails is AAA,
                  and AAA failing IS similarity, so the answer produced here
                  is the bridge into the other tab. */}
              <div style={{borderRadius:12,padding:"0.85rem 1rem",marginBottom:"0.7rem",
                background:dark?"rgba(192,64,0,0.12)":"rgba(192,64,0,0.11)",
                border:"2px solid rgba(192,64,0,0.4)"}}>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
                  letterSpacing:"0.13em",textTransform:"uppercase",color:TXT("#c04000", dark),marginBottom:"0.45rem"}}>{tr(<>
                  Call it first
                </>, <>Dillo prima</>)}</div>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.7}}>{tr(<>
                  Somebody reads you three facts about a triangle down the phone and you
                  draw it. Three of these four sets leave you no choice at all about what
                  you draw.
                  <span style={{display:"block",marginTop:"0.35rem",fontSize:"1.3rem",fontWeight:800}}>
                    Which set still lets you draw it any size you like?
                  </span></>, <>Qualcuno ti legge al telefono tre fatti su un triangolo e tu lo disegni. Tre di questi quattro gruppi non ti lasciano nessuna scelta su che cosa disegni.<span style={{display:"block",marginTop:"0.35rem",fontSize:"1.3rem",fontWeight:800}}>Quale gruppo ti lascia ancora disegnarlo grande quanto vuoi?</span></>)}
                </div>
                <div style={{display:"grid",gap:"0.4rem",marginTop:"0.6rem",
                  gridTemplateColumns:"repeat(auto-fit,minmax(min(150px, 100%), 1fr))"}}>
                  {dealPin.map(o=>[
                    ["sss",tr("all three sides", "tutti e tre i lati")],
                    ["sas",tr("two sides and the angle between", "due lati e l'angolo compreso")],
                    ["aaa",tr("all three angles", "tutti e tre gli angoli")],
                    ["asa",tr("two angles and one side", "due angoli e un lato")],
                  ][o]).map(([key,label])=>(
                    <motion.button key={key} whileHover={pinned?{}:{y:-2}} whileTap={{scale:0.96}}
                      onClick={()=>{if(!pinned){setPinned(key);playSound(key==="aaa"?"correct":"wrong")}}}
                      style={{padding:"0.55rem 0.7rem",borderRadius:12,cursor:pinned?"default":"pointer",
                        textAlign:"left",lineHeight:1.35,
                        border:`2px solid ${pinned===key?"#c04000":"rgba(192,64,0,0.35)"}`,
                        background:pinned===key?"#c04000":"transparent",
                        color:TXT(pinned===key?"#fff":"#c04000", dark),opacity:pinned&&pinned!==key?0.45:1,
                        fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:800}}>
                      {label}
                    </motion.button>
                  ))}
                </div>
                {pinned&&<motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
                  style={{marginTop:"0.7rem",paddingTop:"0.7rem",borderTop:"1.5px solid rgba(192,64,0,0.3)",
                    fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.7}}>
                  {pinned==="aaa"
                    ?<>{tr(<>You called it. <b style={{color:pal.sageT,fontWeight:800}}>Three angles</b> settle the
                      shape and say nothing at all about the size, so they buy you a family of triangles
                      rather than one.</>, <>L'avevi detto. <b style={{color:pal.sageT,fontWeight:800}}>Tre angoli</b> fissano la forma e non dicono niente della misura, quindi ti comprano una famiglia di triangoli invece di uno solo.</>)}</>
                    :<>{tr(<>That set pins the triangle down completely. The one that does not is{" "}
                      <b style={{color:pal.sageT,fontWeight:800}}>all three angles</b>: angles settle the
                      shape and say nothing about the size.</>, <>Quel gruppo fissa il triangolo del tutto. Quello che non lo fa è <b style={{color:pal.sageT,fontWeight:800}}>tutti e tre gli angoli</b>: gli angoli fissano la forma e non dicono niente della misura.</>)}</>}
                  {tr(<><span style={{display:"block",marginTop:"0.3rem",color:pal.ink2}}>
                    Every set containing at least one length fixes the scale as well, and that is congruence.
                    The set with no length in it is the other tab.
                  </span></>, <><span style={{display:"block",marginTop:"0.3rem",color:pal.ink2}}>Ogni gruppo che contiene almeno una lunghezza fissa anche la scala, e questa è la congruenza. Il gruppo senza lunghezze è l'altra scheda.</span></>)}
                </motion.div>}
              </div>
              {pinned&&<motion.div initial={{opacity:0}} animate={{opacity:1}}
                style={{display:"flex",flexDirection:"column",gap:"0.3rem"}}>
                {/* The set of facts leads each row, in the row's own
                    colour: five rows of identical grey text differ only in
                    which three facts each one names, and that is precisely
                    the part that would otherwise carry no emphasis. The
                    last row is sage throughout because it is the one that
                    escapes congruence. */}
                {/* Each row carries the mechanism that is its own and
                    nobody else's. Three of five saying "only one triangle
                    is possible" in slightly different words repeats a
                    conclusion rather than teaching it, and the gate above
                    has already delivered the one idea: a length in the set
                    fixes the scale, angles never do. */}
                {[
                  {c:"#c04000",a:tr("SSS", "LLL"),k:tr("all three sides", "tutti e tre i lati"),t:tr("three lengths either close into a triangle or they do not. Nothing is left to negotiate.", "tre lunghezze o si chiudono in un triangolo o no. Non resta niente da negoziare.")},
                  {c:"#c04000",a:tr("SAS", "LAL"),k:tr("two sides and the angle between them", "due lati e l'angolo compreso"),t:tr("the angle decides where the second side points, and the third side is whatever it takes to close the gap.", "l'angolo decide dove punta il secondo lato, e il terzo lato è quello che serve per chiudere il buco.")},
                  {c:"#c04000",a:tr("ASA", "ALA"),k:tr("two angles and the side between them", "due angoli e il lato compreso"),t:tr("two angles hand you the third for free, since they come to 180°, and the side settles the scale.", "due angoli ti regalano il terzo, dato che fanno 180°, e il lato fissa la scala.")},
                  {c:"#c04000",a:tr("AAS", "AAL"),k:tr("two angles and a side not between them", "due angoli e un lato non compreso"),t:tr("the same three facts, read in a different order. Order was never the thing that mattered.", "gli stessi tre fatti, letti in un ordine diverso. L'ordine non è mai stato quello che contava.")},
                  {c:pal.sage,a:"AAA",k:tr("all three angles and no side", "tutti e tre gli angoli e nessun lato"),t:tr("shape fixed, scale free. That is not congruence, that is similarity.", "forma fissata, scala libera. Questa non è congruenza, è similitudine.")},
                ].map(({c,a,k,t},i)=>(
                  <div key={i} style={{display:"flex",gap:"0.7rem",alignItems:"flex-start",
                    padding:"0.45rem 0.7rem",borderRadius:6,
                    background:dark?`${c}16`:`${c}0d`}}>
                    <div style={{width:6,height:6,borderRadius:"50%",
                      background:c,flexShrink:0,marginTop:"0.45rem"}}/>
                    <span style={{flex:"1 1 0",minWidth:0,fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
                      color:pal.ink,lineHeight:1.65}}>
                      <b style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
                        color:TXT(c, dark),fontWeight:800}}>{a}</b>{" "}
                      <b style={{color:TXT(c, dark),fontWeight:800}}>{k}</b>: {t}
                    </span>
                  </div>
                ))}
                {/* The names are an abbreviation, not a new idea, so they are
                    decoded in one line rather than given a card. */}
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
                  lineHeight:1.65,marginTop:"0.35rem"}}>{tr(<>
                  Read the letters in order as the facts you were handed: S for a side, A for an
                  angle. ASA is angle, side, angle, with the side in the middle because that is
                  where it sits between them.
                </>, <>Leggi le lettere in ordine come i fatti che ti sono stati dati: L per un lato, A per un angolo. ALA è angolo, lato, angolo, con il lato in mezzo perché è lì che sta, tra i due.</>)}</div>
              </motion.div>}
            </div>
          </div>
        </motion.div>
      )}

      {tab==="similarity"&&(
        <motion.div key="sim" initial={{opacity:0,x:8}} animate={{opacity:1,x:0}}
          exit={{opacity:0}} transition={{duration:0.25}}>
          <div style={{borderRadius:12,overflow:"hidden",marginBottom:"0.9rem",
            border:`2px solid ${pal.sage}55`,
            boxShadow:dark?`0 6px 32px ${pal.sage}22`:`0 6px 24px ${pal.sage}14`}}>
            <div style={{background:dark?"linear-gradient(135deg,#0e1a12,#1a3020)":"linear-gradient(135deg,#1a4030,#2a6048)",
              padding:"0.75rem 1.2rem",fontFamily:"'Fraunces',serif",
              fontSize:"1.3rem",color:"#fff",fontWeight:700}}>{tr(<>
              Same shape, different size · k = </>, <>Stessa forma, misura diversa · k = </>)}<motion.span key={kR} initial={{opacity:0.4,scale:1.25}} animate={{opacity:1,scale:1}} transition={{duration:0.15}} style={{display:"inline-block"}}>{kR.toFixed(2)}</motion.span>
            </div>
            <div style={{background:dark?"#0c1008":"#f2f8f0"}}>
              {/* The bar above prints k and the strip below compares the
                  two areas. What only the frame carries is that the ghost
                  of the original is still there underneath, so the growth
                  is something seen against the thing it grew from, and
                  that the corners of the two still open identically. */}
              <svg role="img" aria-label={tr(`A triangle drawn solid on a frame, with the original it grew from still outlined in dashes behind it. The solid one is every length of the original multiplied by ${kR.toFixed(2)}, which is written beside it, and its three corners open at exactly the same angles as the dashed one.`, `Un triangolo pieno in un riquadro, con l'originale da cui è cresciuto ancora disegnato tratteggiato dietro. Quello pieno ha ogni lunghezza dell'originale moltiplicata per ${kR.toFixed(2).replace(".", ",")}, che è scritto accanto, e i suoi tre vertici si aprono esattamente con gli stessi angoli di quello tratteggiato.`)}
                viewBox={`0 0 ${W} ${H}`} width="100%" style={{display:"block"}}>
                {/* Ghost original */}
                <polygon points={polyStr(T0)}
                  fill="none"
                  stroke={dark?"rgba(255,255,255,0.15)":"rgba(0,0,0,0.1)"}
                  strokeWidth={2} strokeDasharray="5,4"/>
                {/* Scaled triangle */}
                <polygon points={polyStr(Ts)}
                  fill={dark?`${pal.sage}20`:`${pal.sage}12`}
                  stroke={pal.sage} strokeWidth={3}/>
                {/* k label */}
                <text x={220} y={100} fontSize={19} fontFamily="DM Mono"
                  fill={TXT(pal.sage, dark)} fontWeight="bold"
                  stroke={dark?"#0c1008":"#f2f8f0"} strokeWidth={3} paintOrder="stroke">×{kR.toFixed(2)}</text>
                {/* area comparison */}
                <text x={70} y={186} fontSize={15} fontFamily="DM Mono" fontWeight="bold"
                  fill={dark?"rgba(255,255,255,0.45)":"rgba(0,0,0,0.4)"} textAnchor="middle">{tr(<>
                  area=</>, <>area=</>)}{Math.round(area0)}
                </text>
                <text x={180} y={40} fontSize={18} fontFamily="DM Mono" fontWeight="bold"
                  fill={TXT(pal.sage, dark)} textAnchor="middle"
                  stroke={dark?"#0c1008":"#f2f8f0"} strokeWidth={3} paintOrder="stroke">{tr(<>
                  area=</>, <>area=</>)}{Math.round(areaS)} (k²={Math.round(kR*kR*100)/100})
                </text>
              </svg>
            </div>
            <div style={{padding:"0.8rem 1.2rem",
              background:dark?"rgba(0,0,0,0.18)":"rgba(255,255,255,0.88)",
              borderTop:`1px solid ${pal.sage}22`}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",
                color:pal.sageT,fontWeight:800,textTransform:"uppercase",
                letterSpacing:"0.06em",marginBottom:"0.35rem"}}>{tr(<>Scale factor k = </>, <>Fattore di scala k = </>)}<motion.span key={kR} initial={{opacity:0.4,scale:1.25}} animate={{opacity:1,scale:1}} transition={{duration:0.15}} style={{display:"inline-block"}}>{kR.toFixed(2)}</motion.span></div>
              <div style={{marginBottom:"0.5rem"}}>
                <DragGauge dark={dark} value={scale} onChange={setScale} min={0.8} max={2.5} step={0.05} accent={pal.sage}
                  ariaLabel={tr("scale factor k", "fattore di scala k")} valueText={`k = ${scale.toFixed(2)}`}/>
              </div>
              <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"0.4rem"}}>
                {[
                  {label:tr("sides scale by", "i lati scalano di"),val:`×${kR.toFixed(2)}`,col:pal.sage},
                  {label:tr("area scales by", "l'area scala di"),val:`×${Math.round(kR*kR*100)/100} (k²)`,col:"#c04000"},
                ].map(({label,val,col})=>(
                  <div key={label} style={{padding:"0.5rem 0.7rem",borderRadius:9,
                    background:dark?`${col}10`:`${col}07`,border:`1px solid ${col}33`}}>
                    <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",
                      color:TXT(col, dark),fontWeight:800,marginBottom:"0.18rem"}}>{label}</div>
                    <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",
                      color:TXT(col, dark),fontWeight:800}}>{val}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>

    {/* Flavour `trap`: "3:1" is the answer to a question about lengths, it
        is sitting right there in the wording, and it is the wrong one. That
        is a genuinely tempting distractor, not a filler option. */}
    {sawSim&&<MCQ dark={dark} topic={tr("How area answers to scale", "Come l'area risponde alla scala")} accent={"#c04000"}
      flavour="trap"
      // The tip names what makes the four options hard to separate; the
      // counting stays in the hint, where the move belongs. A tip and a hint
      // that end on the same sentence make opening the hint worth nothing.
      coachTip={tr("Most of these do something to the 3. One of them asks what kind of quantity an area is first.", "Quasi tutte fanno qualcosa al 3. Una chiede prima che tipo di grandezza sia un'area.")}
      q={<>{tr(<>Two similar triangles have their sides in ratio <b style={{color:TXT("#c04000", dark),fontWeight:800}}>3 : 1</b>.
        How do their <b style={{color:pal.sageT,fontWeight:800}}>areas</b> compare?</>, <>Due triangoli simili hanno i lati in rapporto <b style={{color:TXT("#c04000", dark),fontWeight:800}}>3 : 1</b>. Come stanno le loro <b style={{color:pal.sageT,fontWeight:800}}>aree</b>?</>)}</>}
      /* Option balance. Three distractors wearing their claim in brackets
         and a correct option breaking the pattern with a "because" clause
         make it the odd row out before any of them are read. Same four
         claims, one shape. */
      options={[
        tr("9:1 (area scales as k², and 3² = 9)", "9:1 (l'area scala come k², e 3² = 9)"),
        tr("3:1 (area scales the same as the sides)", "3:1 (l'area scala come i lati)"),
        tr("6:1 (area scales as 2k)", "6:1 (l'area scala come 2k)"),
        tr("1:1 (area is preserved in similar triangles)", "1:1 (l'area si conserva nei triangoli simili)"),
      ]}
      wrongNotes={[
        null,
        tr("Area is built out of two lengths, and both of them scale. Draw the bigger triangle on squared paper: nine copies of the small one fit inside it, not three.", "L'area è fatta di due lunghezze, e scalano entrambe. Disegna il triangolo più grande su carta a quadretti: dentro ci stanno nove copie di quello piccolo, non tre."),
        tr("Doubling the factor is not squaring it. The two lengths multiply, so the factor turns up twice over: 3 × 3.", "Raddoppiare il fattore non è elevarlo al quadrato. Le due lunghezze si moltiplicano, quindi il fattore compare due volte: 3 × 3."),
        tr("Similar means the same shape, not the same size. Only congruent triangles keep their area.", "Simili vuol dire stessa forma, non stessa misura. Solo i triangoli congruenti mantengono l'area."),
      ]}
      correct={0}
      explanation={<>
        <ExSteps dark={dark} accent={"#c04000"} steps={[
          <>{tr(<>An area is two lengths multiplied together, never one.</>, <>Un'area è due lunghezze moltiplicate tra loro, mai una sola.</>)}</>,
          <>{tr(<>In a similar figure the scaling stretches <strong>both</strong> of them, so the factor is used twice: k × k = <strong>k²</strong>.</>, <>In una figura simile l'ingrandimento allunga <strong>entrambe</strong>, quindi il fattore si usa due volte: k × k = <strong>k²</strong>.</>)}</>,
          <>{tr(<>With k = 3 the area goes up <strong>9</strong> times.</>, <>Con k = 3 l'area aumenta di <strong>9</strong> volte.</>)}</>,
        ]}/>
        <ExNote dark={dark} accent={"#c04000"} label={tr("Why 3 feels right", "Perché 3 sembra giusto")}>{tr(<>
          The number 3 is sitting in the question, so it is the easy thing to reach for. It is the answer
          for a <strong>length</strong>, and this question was never about a length.
        </>, <>Il numero 3 è lì nella domanda, quindi è la cosa più facile da afferrare. È la risposta per una <strong>lunghezza</strong>, e questa domanda non ha mai riguardato una lunghezza.</>)}</ExNote>
      </>}
      takeaway={<>{tr(<>Scaling by k multiplies length by k, area by k² and volume by k³, because each is built from that many lengths. It is why doubling a shape quadruples the paint and octuples the material.</>, <>Scalare di k moltiplica la lunghezza per k, l'area per k² e il volume per k³, perché ognuna è fatta di quel numero di lunghezze. È per questo che raddoppiare una figura quadruplica la vernice e moltiplica per otto il materiale.</>)}</>}
      hint={tr("Count how many lengths go into an area before you touch the number 3 at all. Then ask how many of those lengths the scaling gets hold of.", "Conta quante lunghezze entrano in un'area prima di toccare il numero 3. Poi chiediti di quante di quelle lunghezze si impadronisce l'ingrandimento.")}
      onAnswer={v=>{if(v){pi.clearWrong();setAns(true)}else{pi.bumpWrong(tr("The 3:1 line claims an area scales exactly the way a length does. Draw a 1 by 1 square, draw the 3 by 3 it becomes, and count what fits inside.", "La riga 3:1 sostiene che un'area scala esattamente come una lunghezza. Disegna un quadrato 1 per 1, disegna il 3 per 3 che diventa, e conta che cosa ci sta dentro."))}}}
    />}
    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      {/* No summary strip here. The takeaway one block above already says
          area scales as k² and what that does to the paint, the tiling
          version of the same sentence is the looser of the two (a 2-metre
          wall is a length, not a scaled shape), and the badge below carries
          the summary. */}
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label={tr("congruent ≅: same size · similar ~: ratio k · area scales k²", "congruenti ≅: stessa misura · simili ~: rapporto k · l'area scala k²")}/>
      <Next dark={dark} onClick={next} label={tr("One chord, seen from anywhere →", "Una corda, vista da ovunque →")}/>
    </motion.div>}
  </>
}

// ── S5: Circle theorems ───────────────────────────────────────────────────────
function Eucl_S5({next,dark}){
  const figRef = useRef(null), figK = useFigK(figRef)
  const pal=P(dark)
  const[theorem,setTheorem]=useState(0)
  const[pointAngle,setPointAngle]=useState(230) // angle of the inscribed P
  // The learner's call on what the two lines from P do as P travels, taken
  // before the gauge will move. The gate is below the toggle. Neither angle
  // in this figure can be the gate: the toggle label states the theorem, the
  // paragraph under the gauge states it again and the sand card derives it,
  // so a call on the angle at P or on the angle at O is a call on something
  // already printed above and below it. The lengths PA and PB are named
  // nowhere on the slide, and they are the reason the theorem is worth
  // anything: the triangle is a different triangle at every stop and the
  // angle at its apex refuses to notice.
  const[called,setCalled]=useState(null)
  const dealArc  = useDeal(3)    // the three calls on the two lines from P
  const[ans,setAns]=useState(null)
  const ok=ans
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",7000)},[])

  const W=300,H=240,cx=150,cy=120,r=88

  // Arc endpoints, fixed at 40° and 160°
  const A1deg=40, A2deg=160
  const A1=[cx+r*Math.cos(A1deg*Math.PI/180), cy-r*Math.sin(A1deg*Math.PI/180)]
  const A2=[cx+r*Math.cos(A2deg*Math.PI/180), cy-r*Math.sin(A2deg*Math.PI/180)]

  // Central angle
  const centralDeg=A2deg-A1deg // 120°
  // Inscribed angle = half central

  // Inscribed point P on the major arc (bottom)
  const Pdeg=pointAngle
  const Pt=[cx+r*Math.cos(Pdeg*Math.PI/180), cy-r*Math.sin(Pdeg*Math.PI/180)]

  // Both theorems on this slide say a certain angle never changes as P
  // moves, so the labels measure the angle at P from the picture's own
  // coordinates rather than printing a constant. A hard-coded 60° or 90° is
  // a number that cannot change, leaving nothing to watch; a genuinely
  // recomputed measurement that refuses to move is the whole slide.
  const angleAtP=(P,X,Y)=>{
    const u=[X[0]-P[0],X[1]-P[1]], v=[Y[0]-P[0],Y[1]-P[1]]
    const nu=Math.hypot(u[0],u[1])||1, nv=Math.hypot(v[0],v[1])||1
    return Math.acos(Math.max(-1,Math.min(1,(u[0]*v[0]+u[1]*v[1])/(nu*nv))))*180/Math.PI
  }
  const liveInscribed=angleAtP(Pt,A1,A2)
  const DiamL=[cx-r,cy], DiamR=[cx+r,cy]
  const liveSemi=angleAtP(Pt,DiamL,DiamR)

  // The live readout beside P is centred, clamped inside the frame, and
  // sits on the side of P that the letter label does not use. Placed at
  // P.x ± 14 with a start or end anchor it runs clean out of the 300-wide
  // frame at both ends of the gauge, slicing the one number this slide
  // exists to show in half at exactly the moments the learner drives the
  // gauge to its limits to test it.
  const pLabelX=(px)=>Math.min(W-32,Math.max(32,px+(px>cx?-34:34)))

  const theorems=[
    {
      label:tr("Central angle = 2 × inscribed", "Angolo al centro = 2 × alla circonferenza"),
      col:"#c04000",
      render:()=><>
        {/* Major arc: 240° the long way round, which on a screen whose y
            points down is a CLOCKWISE sweep, so both flags are 1. With 0,1
            the two flags described no arc about O at all and SVG fell back to
            the other circle of radius r through A and B, whose arc runs from
            A straight through the centre dot and out to B. */}
        <path d={`M ${A1[0]},${A1[1]} A ${r},${r} 0 1,1 ${A2[0]},${A2[1]}`}
          fill="none" stroke={pal.ink2} strokeWidth={1.5} opacity={0.3}/>
        {/* Central angle lines */}
        <line x1={cx} y1={cy} x2={A1[0]} y2={A1[1]} stroke="#c04000" strokeWidth={2.5}/>
        <line x1={cx} y1={cy} x2={A2[0]} y2={A2[1]} stroke="#c04000" strokeWidth={2.5}/>
        {/* Inscribed angle lines */}
        <line x1={Pt[0]} y1={Pt[1]} x2={A1[0]} y2={A1[1]} stroke={pal.sage} strokeWidth={2.5}/>
        <line x1={Pt[0]} y1={Pt[1]} x2={A2[0]} y2={A2[1]} stroke={pal.sage} strokeWidth={2.5}/>
        {/* Points */}
        {[[cx,cy,"O","#c04000"],[A1[0],A1[1],"A",pal.ink2],[A2[0],A2[1],"B",pal.ink2],[Pt[0],Pt[1],"P",pal.sage]].map(([x,y,l,c])=>(
          <g key={l}>
            <circle cx={x} cy={y} r={5} fill={c} stroke={dark?"#0c0808":"#fdf8f0"} strokeWidth={2}/>
            {/* THE CENTRE IS NOT LIKE THE OTHER THREE. The offset rule
                reads "right if you are right of the centre, below if you
                are below it", which for O itself is neither: it fell back
                to up-and-left, which is exactly where the central-angle
                reading sits (cy − 26), so "O" and "120°" were printed on
                top of each other. The wedge opens upward, so O's own label
                goes below the dot, where nothing else is ever drawn. */}
            <text x={l==="O"?x-14:x+(x>cx?11:-13)} y={l==="O"?y+19:y+(y>cy?16:-11)} fontSize={16}
              fontFamily="DM Mono" fill={c} fontWeight="bold"
              stroke={dark?"#0c0808":"#fdf8f0"} strokeWidth={3} paintOrder="stroke">{l}</text>
          </g>
        ))}
        {/* Angle labels */}
        {/* A number naming an angle has to stand inside it. The wedge
            opens between the rays at 40° and 160°, so straight up from O,
            centred, is the middle of it; below and to the right of O is the
            reflex angle nobody is talking about. */}
        <text x={cx} y={cy-26} fontSize={19} fontFamily="DM Mono" textAnchor="middle"
          fill="#c04000" fontWeight="bold"
          stroke={dark?"#0c0808":"#fdf8f0"} strokeWidth={3} paintOrder="stroke">{centralDeg}°</text>
        <text x={pLabelX(Pt[0])} y={Pt[1]+5} fontSize={19} fontFamily="DM Mono"
          textAnchor="middle"
          fill={TXT(pal.sage, dark)} fontWeight="bold"
          stroke={dark?"#0c0808":"#fdf8f0"} strokeWidth={3} paintOrder="stroke">{liveInscribed.toFixed(1)}°</text>
      </>,
      explain:<>
        {/* This paragraph states the theorem and stops. It used to run the
            isosceles-half argument as well, apex, base angles, 180° minus the
            apex, which is the same argument the five numbered steps in the
            sand card below give with a figure to point at. The derivation
            lives there, once. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.8,marginBottom:"0.6rem"}}>{tr(<>
          The <strong style={{color:TXT("#c04000", dark)}}>central angle</strong> at O is always exactly twice the{" "}
          <strong style={{color:pal.sageT}}>inscribed angle</strong> at P, wherever on the major arc P happens
          to be. That 2 is not an approximation and nobody measured it.
        </>, <>L'<strong style={{color:TXT("#c04000", dark)}}>angolo al centro</strong> in O è sempre esattamente il doppio dell'<strong style={{color:pal.sageT}}>angolo alla circonferenza</strong> in P, ovunque si trovi P sull'arco maggiore. Quel 2 non è un'approssimazione e nessuno l'ha misurato.</>)}</div>
        {/* THREE WORDS OF VOCABULARY THE SLIDE USES AND NEVER GIVES. A reader
            who cannot say which part of the drawing is the arc and which the
            chord cannot follow a sentence that turns on “wherever on the
            major arc”. They were a tail on the theorem, read as an aside and
            skipped; as a key beside the figure they are three things to find
            on a picture that is already on screen. */}
        <div style={{marginBottom:"0.85rem",paddingLeft:"0.85rem",
          borderLeft:`3px solid ${pal.sage}55`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
            letterSpacing:"0.12em",textTransform:"uppercase",color:pal.ink2,
            marginBottom:"0.3rem"}}>{tr(<>Three things to find above</>, <>Tre cose da trovare qui sopra</>)}</div>
          <div style={{display:"flex",flexDirection:"column",gap:"0.28rem"}}>
            {[["O", TXT("#c04000", dark), tr("the centre.", "il centro.")],
              ["AB", pal.sageT, tr("the chord, straight across.", "la corda, dritta da parte a parte.")],
              [tr("the major arc", "l'arco maggiore"), pal.sageT, tr("the rim from A round to B the long way, which is where P is free to wander.", "il bordo da A a B dalla parte lunga, che è dove P è libero di vagare.")]]
              .map(([term,col,gloss])=>(
              <div key={term} style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
                color:pal.ink,lineHeight:1.6,minWidth:0}}>
                <b style={{color:col,fontWeight:800}}>{term}</b>{" "}{gloss}
              </div>
            ))}
          </div>
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink2,lineHeight:1.7,
          marginBottom:"0.85rem"}}>
          {/* What is worth saying here is the reason to trust the number.
              An instruction to move P and watch it stay put is a third copy
              of what the gate above and the pill on the gauge both give. */}{tr(<>
          The green number on P is measured off the drawing with the same formula you
          would use on paper, not typed in as a caption.
        </>, <>Il numero verde su P è misurato dal disegno con la stessa formula che useresti su carta, non scritto a mano come didascalia.</>)}</div>

      </>,
    },
    {
      label:tr("Angles in a semicircle = 90°", "Angoli in una semicirconferenza = 90°"),
      col:"#7050d0",
      render:()=>{
        // Diameter horizontal
        const DL=[cx-r,cy], DR=[cx+r,cy]
        const Psemi=[cx+r*Math.cos(Pdeg*Math.PI/180), cy-r*Math.sin(Pdeg*Math.PI/180)]
        return <>
          <line x1={DL[0]} y1={DL[1]} x2={DR[0]} y2={DL[1]}
            stroke="#7050d0" strokeWidth={2.5}/>
          <line x1={Psemi[0]} y1={Psemi[1]} x2={DL[0]} y2={DL[1]}
            stroke={pal.warm} strokeWidth={2.5}/>
          <line x1={Psemi[0]} y1={Psemi[1]} x2={DR[0]} y2={DL[1]}
            stroke={pal.warm} strokeWidth={2.5}/>
          {/* Right angle marker at P */}
          {(()=>{
            const v1=[DL[0]-Psemi[0],DL[1]-Psemi[1]]
            const v2=[DR[0]-Psemi[0],DL[1]-Psemi[1]]
            const l1=Math.sqrt(v1[0]**2+v1[1]**2)
            const l2=Math.sqrt(v2[0]**2+v2[1]**2)
            const u1=[v1[0]/l1*14,v1[1]/l1*14]
            const u2=[v2[0]/l2*14,v2[1]/l2*14]
            const mx=Psemi[0]+u1[0]+u2[0]
            const my=Psemi[1]+u1[1]+u2[1]
            return <g>
              <line x1={Psemi[0]+u1[0]} y1={Psemi[1]+u1[1]} x2={mx} y2={my}
                stroke="#7050d0" strokeWidth={1.5}/>
              <line x1={Psemi[0]+u2[0]} y1={Psemi[1]+u2[1]} x2={mx} y2={my}
                stroke="#7050d0" strokeWidth={1.5}/>
            </g>
          })()}
          {[[DL[0],DL[1],"A","#7050d0"],[DR[0],DL[1],"B","#7050d0"],[Psemi[0],Psemi[1],"P",pal.warm],[cx,cy,"O",pal.ink2]].map(([x,y,l,c])=>(
            <g key={l}>
              <circle cx={x} cy={y} r={5} fill={c} stroke={dark?"#0c0808":"#fdf8f0"} strokeWidth={2}/>
              <text x={x+(x>cx?11:-13)} y={y+(y>cy?18:-11)} fontSize={16}
                fontFamily="DM Mono" fill={c} fontWeight="bold"
                stroke={dark?"#0c0808":"#fdf8f0"} strokeWidth={3} paintOrder="stroke">{l}</text>
            </g>
          ))}
          <text x={pLabelX(Psemi[0])} y={Psemi[1]+5} fontSize={19} fontFamily="DM Mono"
            textAnchor="middle" fill="#7050d0" fontWeight="bold"
            stroke={dark?"#0c0808":"#fdf8f0"} strokeWidth={3} paintOrder="stroke">{liveSemi.toFixed(1)}°</text>
        </>
      },
      // The load-bearing idea is that there is no second theorem here at
      // all, so it leads and the formal statement arrives as its
      // consequence. Leading with "any angle inscribed in a semicircle is a
      // right angle" and keeping the thing that makes it obvious for a
      // second paragraph is the definitional order, state then justify,
      // which is the order to avoid here.
      explain:<>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.8,marginBottom:"0.75rem"}}>{tr(<>
          Nothing new is being claimed here. Open the chord all the way out until AB is a{" "}
          <strong style={{color:TXT("#7050d0", dark)}}>diameter</strong>, and the angle at the centre is a
          straight line: 180°. Halve it, the way the inscribed angle theorem says to.
        </>, <>Qui non si sostiene niente di nuovo. Apri la corda fino in fondo finché AB è un <strong style={{color:TXT("#7050d0", dark)}}>diametro</strong>, e l'angolo al centro è una retta: 180°. Dimezzalo, come dice il teorema dell'angolo alla circonferenza.</>)}</div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink2,lineHeight:1.7}}>{tr(<>
          90°, at every P on the circle other than A and B. One theorem, pushed to its widest
          chord, and the right angle was sitting inside it the whole time.
        </>, <>90°, in ogni P sulla circonferenza diverso da A e B. Un teorema, spinto alla sua corda più larga, e l'angolo retto ci stava dentro da sempre.</>)}</div>
      </>,
    },
  ]

  const th=theorems[theorem]


  // Pi watched this question in silence before. A miss now brings a real
  // hand on the first attempt, because a second blind guess teaches nothing.
  const pi = useCoachCompanion({ dark, wrongThreshold: 1 })

  return <>
    <CoachTakeover {...pi.takeoverProps}/>
    {/* Neither the intro nor the lede gives the slide away. Opening with
        "the inscribed angle refuses to budge", or finishing the lede with
        "the relationship holds everywhere", leaves nothing to find out, and
        dragging P becomes watching a sentence redraw itself. Both pose the
        question the gate below takes a commitment on. */}
    <SlideIntro dark={dark} beats={[
      { mood:"exploring", eyebrow:"Coach Pi",
        text:tr("A chord and a point. Slide the point around the arc and something in that picture is not going to move.", "Una corda e un punto. Fai scorrere il punto lungo l'arco e qualcosa in quel disegno non si muoverà.") },
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={"#c04000"}>{tr(<>Circle Theorems</>, <>Teoremi sulla circonferenza</>)}</SlideEyebrow>
      <div style={{borderLeft:"5px solid #c04000",paddingLeft:"1.2rem",marginBottom:"1rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.82rem",fontWeight:800,
          color:pal.ink,lineHeight:1.22,letterSpacing:"-0.015em",marginBottom:"0.6rem"}}>{tr(<>
          The same chord, viewed from anywhere on the arc.
        </>, <>La stessa corda, vista da qualunque punto dell'arco.</>)}</div>
        {/* THE THREAD: one quiet line saying where the reader has just come from.
            Every chapter wears the same shape for it, so it reads as a hand-off
            rather than as the first sentence of the lesson. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.24rem,4vw,1.34rem)",
          fontWeight:500,color:pal.ink,lineHeight:1.6,
          marginTop:"0.75rem",marginBottom:"1rem",
          padding:"0.85rem 1rem",borderRadius:14,
          borderLeft:`5px solid ${pal.sand}`,
          background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>
          {/* The heading above says "the same chord, viewed from anywhere on
              the arc", Pi's line says "slide the point around the arc and
              something is not going to move", and the paragraph under this
              one asks what happens to the angle while you walk round. This
              said it a fourth time, between two of them. */}{tr(<>
          Congruence and similarity asked when two shapes match. A circle makes a stranger
          promise.
        </>, <>Congruenza e similitudine chiedevano quando due figure coincidono. Una circonferenza fa una promessa più strana.</>)}</div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.8}}>{tr(<>
          Euclid gave circles a whole book of the Elements. Two of its results fall out
          of one question: <strong style={{color:pal.sageT}}>what happens to the angle a chord appears under while you
          walk round the circle</strong>.
        </>, <>Euclide dedicò alle circonferenze un intero libro degli Elementi. Due dei suoi risultati vengono da una sola domanda: <strong style={{color:pal.sageT}}>che cosa succede all'angolo sotto cui appare una corda mentre giri attorno alla circonferenza</strong>.</>)}</div>
      </div>
    </motion.div>

    {/* Toggle */}
    <div style={{display:"flex",gap:"0.4rem",marginBottom:"0.8rem"}}>
      {theorems.map(({label,col},i)=>(
        <motion.button key={i} whileHover={theorem!==i?{y:-2}:{}} whileTap={{scale:0.97}}
          onClick={()=>setTheorem(i)}
          style={{flex:1,padding:"0.6rem 0.5rem",border:"none",borderRadius:12,cursor:"pointer",
            background:theorem===i?col:dark?"rgba(255,255,255,0.06)":"rgba(0,0,0,0.05)",
            color:TXT(theorem===i?"#fff":pal.ink2, dark),
            fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:theorem===i?800:600,
            transition:"all 0.2s",lineHeight:1.3}}>
          {label}
        </motion.button>
      ))}
    </div>

    {/* The gauge is locked until the learner says what the two lines from P
        are going to do while P walks. Neither angle can be the gate: the
        toggle label above reads "central angle = 2 × inscribed", the
        paragraph under the gauge says the same in full and the sand card
        proves it, so a call on either angle is answered three times over
        before it is asked. What nothing on the slide mentions is the sides,
        and they are what makes the live readout worth watching: triangle APB
        is rebuilt from scratch at every stop and the angle at P sits still
        through all of it. Same gate shape as S3. */}
    <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}} transition={{delay:0.08}}
      style={{borderRadius:12,padding:"0.9rem 1.05rem",marginBottom:"0.9rem",
        background:dark?`${th.col}16`:`${th.col}0a`,
        border:`2px solid ${th.col}66`}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
        letterSpacing:"0.13em",textTransform:"uppercase",color:TXT(th.col, dark),marginBottom:"0.45rem"}}>{tr(<>
        Call it first
      </>, <>Dillo prima</>)}</div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.7}}>{tr(<>
        Take a circle, mark a chord across it, and stand a point{" "}
        <b style={{color:pal.sageT,fontWeight:800}}>P</b> on the far arc looking across at the
        chord’s two ends. Join the centre{" "}
        <b style={{color:TXT("#c04000", dark),fontWeight:800}}>O</b> to those same two ends as well.
        You are about to walk P a long way round that circle, from one end of its arc
        to the other.
        <span style={{display:"block",marginTop:"0.35rem",fontSize:"1.3rem",fontWeight:800}}>
          The two lines from P out to the chord’s ends will…
        </span></>, <>Prendi una circonferenza, segna una corda che la attraversa, e metti un punto <b style={{color:pal.sageT,fontWeight:800}}>P</b> sull'arco opposto che guarda i due estremi della corda. Unisci anche il centro <b style={{color:TXT("#c04000", dark),fontWeight:800}}>O</b> a quegli stessi due estremi. Stai per far fare a P un lungo giro su quella circonferenza, da un capo all'altro del suo arco.<span style={{display:"block",marginTop:"0.35rem",fontSize:"1.3rem",fontWeight:800}}>Le due linee da P agli estremi della corda…</span></>)}
      </div>
      <div style={{display:"flex",gap:"0.4rem",marginTop:"0.6rem",flexWrap:"wrap"}}>
        {dealArc.map(o=>[["same",tr("keep the lengths they have", "mantengono le lunghezze che hanno")],["both",tr("both get longer together", "si allungano tutte e due insieme")],["trade",tr("trade: one shortens as the other grows", "si scambiano: una si accorcia mentre l'altra cresce")]][o]).map(([key,label])=>(
          <motion.button key={key} whileHover={called?{}:{y:-2}} whileTap={{scale:0.96}}
            onClick={()=>{if(!called){setCalled(key);playSound(key==="trade"?"correct":"wrong")}}}
            style={{flex:"1 1 9rem",padding:"0.55rem 0.6rem",borderRadius:12,cursor:called?"default":"pointer",
              border:`2px solid ${called===key?th.col:`${th.col}59`}`,
              background:called===key?th.col:"transparent",
              color:TXT(called===key?"#fff":th.col, dark),opacity:called&&called!==key?0.45:1,
              fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:800,lineHeight:1.35}}>
            {label}
          </motion.button>
        ))}
      </div>
      {called&&<motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
        style={{marginTop:"0.7rem",paddingTop:"0.7rem",borderTop:`1.5px solid ${th.col}4d`,
          fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.7}}>
        {/* The feedback settles the gate and hands over nothing else: it is
            a fact about the drawing, that the sides are rebuilt at every
            stop, and it names no angle. What the angle at P does is left to
            the live number the gauge drives. */}
        {called==="trade"
          ?<>{tr(<>You called it. Park P almost on top of one end of the chord and it is most of
            the way round the circle from the other, so triangle APB is a different triangle
            at every single stop.</>, <>L'avevi detto. Parcheggia P quasi sopra un estremo della corda ed è quasi dall'altra parte della circonferenza rispetto all'altro, quindi il triangolo APB è un triangolo diverso a ogni singola fermata.</>)}</>
          :<>{tr(<>They trade. Park P almost on top of one end of the chord and it is most of the
            way round the circle from the other, so triangle APB is a different triangle at
            every single stop.</>, <>Si scambiano. Parcheggia P quasi sopra un estremo della corda ed è quasi dall'altra parte della circonferenza rispetto all'altro, quindi il triangolo APB è un triangolo diverso a ogni singola fermata.</>)}</>}
        {tr(<><span style={{display:"block",marginTop:"0.3rem",color:pal.ink2}}>
          Nothing about that triangle survives the trip except its angle at P, which is the
          number to watch. Open the picture below and drive P to both ends.
        </span></>, <><span style={{display:"block",marginTop:"0.3rem",color:pal.ink2}}>Di quel triangolo non sopravvive niente al viaggio tranne l'angolo in P, che è il numero da guardare. Apri il disegno qui sotto e porta P a entrambi gli estremi.</span></>)}
      </motion.div>}
    </motion.div>

    {/* The picture is not a reward. What the call buys is the MOVEMENT:
        the gauge below is locked until the reader has committed, and the
        strip under it waits with it, because that strip is where the 120° at
        O sits still while P is driven from one end of the arc to the other,
        which is the gate settled by measurement. A single frozen frame says
        nothing about what moves and what does not, so the figure, the proof
        and the theorem toggle are all on screen from the start. */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.1}}
      style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",
        border:`2px solid ${th.col}55`,
        boxShadow:dark?`0 6px 32px ${th.col}22`:`0 6px 24px ${th.col}14`,
        transition:"border-color 0.3s,box-shadow 0.3s"}}>

      {/* SVG */}
      <div style={{background:dark?"#0c0808":"#fdf8f0"}}>
        {/* Both theorems are claims that a measured angle refuses to move, so
            the description has to be the measurement and not the claim: it
            reads the same live number the picture prints beside P, and a
            reader driving the gauge hears it stay where it is for exactly as
            long as a sighted reader watches it. The position of P is in
            there too, otherwise moving the gauge would say nothing at all. */}
        <svg role="img" aria-label={theorem===0
          ? tr(`A circle with centre O. The points A and B are pinned to the rim ${centralDeg} degrees apart, and the two orange radii from O to them open that ${centralDeg} degrees at the centre. The point P stands on the far arc at ${say(pointAngle,0)} degrees round the circle, and the two green lines from P to A and to B meet there at ${say(liveInscribed,1)} degrees, read off the drawing rather than typed in, which is half of the ${centralDeg}.`, `Una circonferenza di centro O. I punti A e B sono fissati sul bordo a ${centralDeg} gradi l'uno dall'altro, e i due raggi arancioni da O verso di loro aprono quei ${centralDeg} gradi al centro. Il punto P sta sull'arco opposto a ${say(pointAngle,0)} gradi lungo la circonferenza, e le due linee verdi da P verso A e verso B si incontrano lì a ${say(liveInscribed,1)} gradi, letti dal disegno e non scritti a mano, cioè la metà di ${centralDeg}.`)
          : tr(`A circle with centre O. A and B now sit at the two ends of a horizontal diameter, so the angle they open at the centre is the straight line itself, 180 degrees. The point P stands on the rim at ${say(pointAngle,0)} degrees round the circle, the two lines from P to A and to B meet there at ${say(liveSemi,1)} degrees, and a small square drawn in the corner marks it as a right angle.`, `Una circonferenza di centro O. A e B ora stanno ai due estremi di un diametro orizzontale, quindi l'angolo che aprono al centro è la retta stessa, 180 gradi. Il punto P sta sul bordo a ${say(pointAngle,0)} gradi lungo la circonferenza, le due linee da P verso A e verso B si incontrano lì a ${say(liveSemi,1)} gradi, e un quadratino disegnato nell'angolo lo segna come angolo retto.`)}
          viewBox={`0 0 ${W} ${H}`} width="100%" style={{display:"block"}}>
          <circle cx={cx} cy={cy} r={r} fill="none"
            stroke={dark?"rgba(255,255,255,0.15)":"rgba(0,0,0,0.12)"} strokeWidth={2}/>
          <AnimatePresence mode="wait">
            <motion.g key={theorem}
              initial={{opacity:0}} animate={{opacity:1}} transition={{duration:0.3}}>
              {th.render()}
            </motion.g>
          </AnimatePresence>
        </svg>
      </div>

      {/* Slider for point P */}
      <div style={{padding:"0.6rem 1.2rem",
        background:dark?"rgba(0,0,0,0.2)":"rgba(255,255,255,0.88)",
        borderTop:`1px solid ${th.col}22`}}>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"baseline",
          fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,
          color:pal.ink2,marginBottom:"0.3rem"}}>
          <span style={{display:"inline-flex",alignItems:"center",gap:"0.4rem",
            color:TXT(called?th.col:pal.ink2, dark)}}>
            {called
              ?<><motion.span animate={{x:[0,4,0]}} transition={{duration:1.5,repeat:Infinity,ease:"easeInOut"}}
                  style={{display:"inline-block"}}>↔</motion.span>{tr(<>Move P</>, <>Muovi P</>)}</>
              :<>{tr(<><span aria-hidden="true">🔒</span>Locked until you call it</>, <><span aria-hidden="true">🔒</span>Bloccato finché non lo dici</>)}</>}
          </span>
          <motion.span key={pointAngle} initial={{opacity:0.4,scale:1.2}} animate={{opacity:1,scale:1}}
            transition={{duration:0.15}}
            style={{display:"inline-block",fontWeight:800,fontSize:"1.2rem",color:TXT(th.col, dark)}}>P at {pointAngle}°</motion.span>
        </div>
        <DragGauge dark={dark} value={pointAngle} onChange={setPointAngle} min={190} max={350} step={2}
          ariaLabel={tr("where P sits on the arc, in degrees", "dove sta P sull'arco, in gradi")} valueText={tr(`P at ${pointAngle} degrees`, `P a ${pointAngle} gradi`)}
          accent={th.col} disabled={!called}/>

        {/* The payoff, pinned under the picture and recomputed on every
            move: P swings all the way round and the measured angle does not
            shift. Colours match the lines the numbers describe. */}
        {/* This strip prints the angle at O beside the angle at P, and the
            gate above it is a call on the first of those two, so it waits for
            the commitment exactly as S3's legend does. */}
        {called&&<div style={{marginTop:"0.65rem",display:"flex",alignItems:"center",justifyContent:"center",
          gap:"0.45rem",flexWrap:"wrap",padding:"0.6rem 0.8rem",borderRadius:12,
          background:dark?`${th.col}16`:`${th.col}0b`,border:`1.5px solid ${th.col}`}}>
          {theorem===0?<>
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",color:pal.ink2}}>at P:</span>
            <motion.span key={liveInscribed.toFixed(1)} initial={{scale:1.18}} animate={{scale:1}}
              transition={{type:"spring",stiffness:420,damping:17}}
              style={{display:"inline-block",fontFamily:"'DM Mono',monospace",fontSize:"1.4rem",
                fontWeight:800,color:pal.sageT}}>{liveInscribed.toFixed(1)}°</motion.span>
            {tr(<><span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",color:pal.ink2}}>at O:</span>
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.4rem",fontWeight:800,color:TXT("#c04000", dark)}}>{centralDeg}°</span>
            <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:700,color:TXT(th.col, dark)}}>
              ratio {(centralDeg/Math.max(0.001,liveInscribed)).toFixed(2)}, always 2
            </span></>, <><span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",color:pal.ink2}}>in O:</span><span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.4rem",fontWeight:800,color:TXT("#c04000", dark)}}>{centralDeg}°</span><span style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:700,color:TXT(th.col, dark)}}>rapporto {(centralDeg/Math.max(0.001,liveInscribed)).toFixed(2).replace(".", ",")}, sempre 2</span></>)}
          </>:<>
            {tr(<><span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",color:pal.ink2}}>angle APB =</span></>, <><span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",color:pal.ink2}}>angolo APB =</span></>)}
            <motion.span key={liveSemi.toFixed(1)} initial={{scale:1.18}} animate={{scale:1}}
              transition={{type:"spring",stiffness:420,damping:17}}
              style={{display:"inline-block",fontFamily:"'DM Mono',monospace",fontSize:"1.4rem",
                fontWeight:800,color:TXT("#7050d0", dark)}}>{liveSemi.toFixed(1)}°</motion.span>
            {tr(<><span style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:700,color:TXT(th.col, dark)}}>
              wherever P goes on the semicircle
            </span></>, <><span style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:700,color:TXT(th.col, dark)}}>ovunque vada P sulla semicirconferenza</span></>)}
          </>}
        </div>}
      </div>

      {/* Explanation */}
      <div className="kaus-cardx" style={{padding:"0.85rem 1.2rem",
        background:dark?`${th.col}0a`:`${th.col}06`,
        borderTop:`1px solid ${th.col}22`}}>
        <motion.div key={theorem} initial={{opacity:0,y:4}} animate={{opacity:1,y:0}}
          transition={{duration:0.25}}>
          {th.explain}
        </motion.div>
      </div>
    </motion.div>

    {/* The question the two theorems are for is a slide of its own now. */}
    {called && <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.4}}>
      <Next dark={dark} onClick={next} label={tr("Why two, and not three →", "Perché due, e non tre →")}/>
    </motion.div>}
  </>
}

// ── S5B: the two circle theorems, put to a question ──────────────────────────
// SPLIT OUT OF S5, which arrived at 4,996px: the live gauge, the proof in
// four numbered lines, the semicircle corollary AND the question about all
// of it, on one screen. Nothing is cut. The gauge and the proof stay where
// they were and this is what the reader does with them, which is also the
// first thing on the slide rather than the last thing after three figures.
function Eucl_S5B({next,dark}){
  const pal=P(dark)
  const pi=useCoachCompanion({ dark, wrongThreshold: 1 })
  const[ans,setAns]=useState(null)
  const ok=ans
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  return <>
    <SlideIntro dark={dark} beats={[
      {mood:"challenge",eyebrow:"Coach Pi",
       text:tr("A chord, a centre, and a point allowed to wander. Watch which of the angles flatly refuses to change.", "Una corda, un centro e un punto libero di vagare. Guarda quale degli angoli si rifiuta categoricamente di cambiare.")},
    ]}/>
    <CoachTakeover {...pi.takeoverProps}/>
    {/* Flavour `prove`: the slide makes two claims, that the factor is two
        and that P's position never enters the argument. One option offers
        "depends on where P is", so answering checks both claims hold. The
        question itself still waits for the call, because its bridge says the
        reader has watched the angle hold, which they did on the slide
        before this one: the gate that held it back until the gauge had been
        driven belongs to that slide and left with it. */}
    {<MCQ dark={dark} topic={tr("Which vertex carries the double", "Quale vertice porta il doppio")} accent={"#c04000"}
      flavour="prove"
      coachTip={tr("One vertex sits at the centre and one on the rim, so which way round?", "Un vertice sta al centro e uno sul bordo, quindi in che verso?")}
      q={<>{tr(<>A chord AB makes a <b style={{color:TXT("#c04000", dark),fontWeight:800}}>central angle of 80°</b>. What
        angle does it make at a point <b style={{color:pal.sageT,fontWeight:800}}>P</b> anywhere on the
        major arc?</>, <>Una corda AB forma un <b style={{color:TXT("#c04000", dark),fontWeight:800}}>angolo al centro di 80°</b>. Che angolo forma in un punto <b style={{color:pal.sageT,fontWeight:800}}>P</b> qualunque sull'arco maggiore?</>)}</>}
      /* Option balance. A correct option stating the theorem outright in a
         longer clause, beside two options naming their relation in brackets,
         is both the longest row and the only one that justifies itself. It
         takes the same bracketed shape as its neighbours, and the
         direction-of-travel argument stays in the ExSteps. */
      options={[
        tr("40° (half the central angle)", "40° (metà dell'angolo al centro)"),
        tr("80° (same as the central angle)", "80° (uguale all'angolo al centro)"),
        tr("160° (twice the central angle)", "160° (il doppio dell'angolo al centro)"),
        tr("Depends on where P is on the arc", "Dipende da dove sta P sull'arco"),
      ]}
      wrongNotes={[
        null,
        tr("Equal would make the centre and the rim interchangeable, and they are not. The centre sees the chord under twice the angle any point on the major arc does.", "Uguali renderebbe intercambiabili il centro e il bordo, e non lo sono. Il centro vede la corda sotto un angolo doppio rispetto a qualunque punto dell'arco maggiore."),
        tr("The doubling runs the other way round: the CENTRE is the one holding the bigger angle. Halve the 80 rather than doubling it.", "Il raddoppio va nell'altro verso: è il CENTRO ad avere l'angolo più grande. Dimezza l'80 invece di raddoppiarlo."),
        tr("That is the surprise this slide is built on: it does not depend on P at all. Walk P the whole length of the major arc and the reading never moves.", "È proprio la sorpresa su cui è costruita questa slide: non dipende affatto da P. Porta P lungo tutto l'arco maggiore e la lettura non si muove mai."),
      ]}
      correct={0}
      explanation={<>
        <ExSteps dark={dark} accent={"#c04000"} steps={[
          <>{tr(<>The centre is the vertex carrying the doubled angle, so P carries the half.</>, <>Il centro è il vertice che porta l'angolo doppio, quindi P porta la metà.</>)}</>,
          <>{tr(<>That fixes the direction of travel: 80 ÷ 2 = <strong>40°</strong>.</>, <>Questo fissa il verso del viaggio: 80 ÷ 2 = <strong>40°</strong>.</>)}</>,
        ]}/>
        <ExNote dark={dark} accent={"#c04000"} label={tr("What the argument never used", "Che cosa l'argomento non ha mai usato")}>
          <ExBeats dark={dark} accent={"#c04000"} beats={[
            {k:tr("P is free", "P è libero"), read:<>{tr(<>Nowhere did it matter <strong>where on the major arc</strong> P
              sits. Slide P the whole length of it and the angle does not twitch:{" "}
              <strong>40°</strong>, everywhere.</>, <>Da nessuna parte contava <strong>dove sull'arco maggiore</strong> sta P. Fai scorrere P lungo tutto l'arco e l'angolo non si muove di un pelo: <strong>40°</strong>, ovunque.</>)}</>},
            {k:tr("One thing does change", "Una cosa cambia"), read:<>{tr(<>Whether the dashed radius lands inside the angle at
              P or outside it, which is why the argument has the two halves added in one stretch
              and subtracted in the other, and the same answer in both.</>, <>Se il raggio tratteggiato cade dentro l'angolo in P o fuori, ed è per questo che l'argomento somma le due metà in un tratto e le sottrae nell'altro, con la stessa risposta in entrambi.</>)}</>},
          ]}/>
        </ExNote>
        <ExNote dark={dark} accent={pal.sage} label={tr("And the arc nobody mentions", "E l'arco di cui nessuno parla")}>
          <ExBeats dark={dark} accent={pal.sage} beats={[
            {k:tr("It jumps", "Salta"), read:<>{tr(<>Walk P across the chord onto the <strong>minor</strong> arc and
              the reading goes to <strong>140°</strong>.</>, <>Porta P oltre la corda sull'arco <strong>minore</strong> e la lettura passa a <strong>140°</strong>.</>)}</>},
            {k:tr("Not a different theorem", "Non è un altro teorema"), read:<>{tr(<>Take your old point on the major arc and the new
              one on the minor arc: together with A and B they are four points on one circle, and
              opposite angles of a cyclic quadrilateral add to 180°.</>, <>Prendi il tuo vecchio punto sull'arco maggiore e quello nuovo sull'arco minore: insieme ad A e B sono quattro punti su una circonferenza, e gli angoli opposti di un quadrilatero inscritto sommano a 180°.</>)}</>},
            {k:tr("So the two arcs", "Quindi i due archi"), read:<>{tr(<>Are the two halves of that sum.</>, <>Sono le due metà di quella somma.</>)}</>},
          ]}/>
        </ExNote>
      </>}
      takeaway={<>{tr(<>On the major arc the centre holds the larger angle, always. Cross to the minor arc and the inscribed angle becomes 180° minus the half instead, which is the same theorem seen from the other side of the chord.</>, <>Sull'arco maggiore è sempre il centro ad avere l'angolo più grande. Passa all'arco minore e l'angolo alla circonferenza diventa invece 180° meno la metà, che è lo stesso teorema visto dall'altra parte della corda.</>)}</>}
      hint={tr("Settle first which of the two vertices is the centre and which one sits on the circle. Then ask which of them the theorem hands the larger angle to, and 80° has only one direction it can travel.", "Stabilisci prima quale dei due vertici è il centro e quale sta sulla circonferenza. Poi chiediti a quale dei due il teorema assegna l'angolo più grande, e 80° ha un solo verso in cui può viaggiare.")}
      onAnswer={v=>{if(v){pi.clearWrong();setAns(true)}else{pi.bumpWrong(tr("160° doubled the 80°, and the 80° was already the doubled one: the theorem doubles going from the rim to the centre, not from the centre onwards. The answer about P is testable, so slide P along the arc and watch nothing move.", "160° raddoppiava gli 80°, e gli 80° erano già quello raddoppiato: il teorema raddoppia andando dal bordo al centro, non dal centro in poi. La risposta su P si può verificare, quindi fai scorrere P lungo l'arco e guarda che non si muove niente."))}}}
    />}
    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      {/* The strip carries the one thing the slide has NOT said: where
          these two theorems leave you. Restating the ExNote's conclusion,
          that the answer stays 40° at every point of the arc, repeats
          something read twenty seconds earlier. */}
      <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.11)",
        border:`1.5px solid ${pal.sage}`,fontSize:"1.3rem",color:pal.ink,lineHeight:1.8}}>{tr(<>
        Both theorems you have just watched come from the same place: the radii are all the same
        length, so <strong style={{color:pal.sageT}}>every chord drags two isosceles triangles along with it</strong>. That single fact
        is doing all the work in Euclid’s third book.
      </>, <>Entrambi i teoremi che hai appena visto vengono dallo stesso posto: i raggi sono tutti della stessa lunghezza, quindi <strong style={{color:pal.sageT}}>ogni corda si trascina dietro due triangoli isosceli</strong>. Quel solo fatto fa tutto il lavoro nel terzo libro di Euclide.</>)}</div>
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label={tr("inscribed angle = 1/2 central · semicircle angle = 90°", "angolo alla circonferenza = 1/2 angolo al centro · angolo nella semicirconferenza = 90°")}/>
      <Next dark={dark} onClick={next} label={tr("No numbers, two tools →", "Niente numeri, due strumenti →")}/>
    </motion.div>}
  </>
}

// ── S5C: why the factor is two ───────────────────────────────────────────────
// SPLIT OUT OF S5, which arrived at 4,989px with the gauge, the proof and the
// semicircle on one screen. Measured where the height was rather than guessed
// at: the proof card alone was 2,027px of it. The order the reader meets them
// in is unchanged. S5 is the evidence, a live angle that will not move however
// far P is dragged, and this is the reason, which is a different kind of thing
// and was being read in the same breath as the thing it explains.
function Eucl_S5C({next,dark}){
  const pal=P(dark)
  const figRef = useRef(null), figK = useFigK(figRef)
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  return <>
    <SlideIntro dark={dark} beats={[
      {mood:"challenge",eyebrow:"Coach Pi",
       text:tr("Dragging it around convinced you, and convincing is not proving. So here is the reason.", "Trascinarlo in giro ti ha convinto, e convincere non è dimostrare. Quindi ecco la ragione.")},
    ]}/>
    <SlideEyebrow dark={dark} color={pal.sand} upper>{tr(<>The reason, not the evidence</>, <>La ragione, non l'indizio</>)}</SlideEyebrow>
    <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.42rem,5.6vw,1.72rem)",fontWeight:800,
      color:pal.ink,lineHeight:1.25,margin:"0.4rem 0 1.1rem"}}>{tr(<>
      Dragging P proved it <span style={{color:pal.sandT}}>holds</span>. It did not say why two.
    </>, <>Trascinare P ha dimostrato che <span style={{color:pal.sandT}}>vale</span>. Non ha detto perché due.</>)}</div>
        {/* The live measurement above is excellent evidence that the
            theorem HOLDS, and evidence is not a reason: P can be dragged all
            afternoon with no idea why the factor is two rather than three.
            The proof is four lines long and rests on one fact the picture
            already shows, that every radius has the same length. Drawing the
            radius OP splits the figure into two isosceles triangles, and the
            doubling is the exterior-angle rule applied to each. */}
        <div style={{borderRadius:12,overflow:"hidden",border:`2px solid ${pal.sand}`}}>
          <div style={{background:`linear-gradient(120deg, ${pal.sandF}, ${pal.sandF}bb)`,
            padding:"0.55rem 1.05rem",fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
            fontWeight:800,letterSpacing:"0.11em",textTransform:"uppercase",color:"#fff"}}>{tr(<>
            Why it is two, and not some other number
          </>, <>Perché è due, e non un altro numero</>)}</div>
          <div style={{padding:"0.9rem 1.05rem",background:dark?`${pal.sand}12`:`${pal.sand}08`}}>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,
              color:pal.ink,lineHeight:1.45,marginBottom:"0.7rem"}}>{tr(<>
              Draw the radius to P. Every radius is the{" "}
              <b style={{color:pal.sandT,fontWeight:800}}>same length</b>, and everything follows.
            </>, <>Traccia il raggio fino a P. Ogni raggio ha la <b style={{color:pal.sandT,fontWeight:800}}>stessa lunghezza</b>, e tutto ne segue.</>)}</div>

            {/* The four numbered lines below this drawing do the reasoning,
                but all four rest on one thing being visible: the dashed
                radius that was not there a moment ago, cutting the figure
                into two triangles whose equal sides are equal only because
                they are radii. So that is what the description leads with. */}
            <svg ref={figRef} role="img" aria-label={tr("A circle with centre O, the points A and B on the rim at the upper left and upper right, and P at the bottom. Green lines run from P up to A and to B, orange radii run from O out to A and to B, and a dashed radius drawn from O straight down to P cuts the figure into two triangles, carried on upward past O to the far rim so that the angle at O is split into two parts marked two alpha and two beta. Each triangle has two sides that are radii of the same circle, so each is isosceles, and the two base angles at P are marked alpha and beta.", "Una circonferenza di centro O, i punti A e B sul bordo in alto a sinistra e in alto a destra, e P in basso. Linee verdi vanno da P su verso A e verso B, raggi arancioni vanno da O verso A e verso B, e un raggio tratteggiato tracciato da O dritto giù fino a P taglia la figura in due triangoli, e prosegue verso l'alto oltre O fino al bordo opposto così che l'angolo in O è diviso in due parti segnate due alfa e due beta. Ogni triangolo ha due lati che sono raggi della stessa circonferenza, quindi ognuno è isoscele, e i due angoli alla base in P sono segnati alfa e beta.")}
              viewBox="0 0 260 150" width="100%" style={{display:"block",maxWidth:300,margin:"0 auto 0.7rem"}}>
              <circle cx={130} cy={75} r={58} fill="none" stroke={pal.ink2} strokeWidth={1.5} opacity={0.4}/>
              {/* A top-left, B top-right, P bottom */}
              <line x1={78.5} y1={48.3} x2={130} y2={133} stroke={pal.sage} strokeWidth={2.2}/>
              <line x1={181.5} y1={48.3} x2={130} y2={133} stroke={pal.sage} strokeWidth={2.2}/>
              {/* The two radii to A and B. A and B used to sit at (72,45) and
                  (188,45), which is 65.3 from O against a radius of 58: the
                  two "isosceles" triangles were drawn with one side an eighth
                  longer than the other, on the figure whose entire argument is
                  that those sides are equal. */}
              <line x1={130} y1={75} x2={78.5} y2={48.3} stroke="#c04000" strokeWidth={2.2}/>
              <line x1={130} y1={75} x2={181.5} y2={48.3} stroke="#c04000" strokeWidth={2.2}/>
              {/* the added radius OP: the whole trick */}
              <line x1={130} y1={75} x2={130} y2={133} stroke={pal.sand} strokeWidth={2.8} strokeDasharray="6,4"/>
              {/* ...and its extension beyond O to the far rim at (130,17),
                  which is what cuts the central angle into the two EXTERIOR
                  angles step 3 is about. Without it the only angles at O a
                  reader can see are the interior ones, 180° − 2α, which is
                  the opposite of what step 3 claims. */}
              <line x1={130} y1={75} x2={130} y2={17} stroke={pal.sand} strokeWidth={2.2} strokeDasharray="6,4" opacity={0.55}/>
              <text x={116} y={64} fontSize={figPx(12.2, figK, 13)} fontFamily="DM Mono" fill={TXT(pal.sand, dark)} fontWeight="bold"
                textAnchor="middle">2α</text>
              <text x={144} y={64} fontSize={figPx(12.2, figK, 13)} fontFamily="DM Mono" fill={TXT(pal.sand, dark)} fontWeight="bold"
                textAnchor="middle">2β</text>
              {[[78.5,48.3,"A",pal.ink2],[181.5,48.3,"B",pal.ink2],[130,75,"O","#c04000"],[130,133,"P",pal.sage]].map(([x,y,l,c])=>(
                <g key={l}>
                  <circle cx={x} cy={y} r={4.5} fill={c}/>
                  {/* O sat at (139,67), which is exactly where the 2β label
                      is: the centre of the figure was the one point with no
                      readable name, on the slide whose question asks about
                      the angle at O. It moves down and to the left, into the
                      empty wedge between the dashed radius and PA. */}
                  <text x={x+(l==="A"?-14:l==="B"?9:l==="O"?-20:9)} y={y+(l==="P"?16:l==="O"?14:-8)} fontSize={15}
                    fontFamily="DM Mono" fill={c} fontWeight="bold">{l}</text>
                </g>
              ))}
              <text x={122} y={110} fontSize={figPx(12.2, figK, 13)} fontFamily="DM Mono" fill={TXT(pal.sand, dark)} fontWeight="bold"
                textAnchor="middle">α</text>
              <text x={138} y={110} fontSize={figPx(12.2, figK, 13)} fontFamily="DM Mono" fill={TXT(pal.sand, dark)} fontWeight="bold"
                textAnchor="middle">β</text>
            </svg>
            {/* The caption used to be the last line INSIDE the svg, where a
                sentence cannot wrap: it ran 280px wide in a 260px box and
                printed across the P below the circle. Out here it wraps, it
                scales with the reader's type size, and it has nothing to
                collide with. */}
            <div style={{fontFamily:"Fraunces,serif",fontSize:"1.12rem",textAlign:"center",
              color:TXT(pal.sandT, dark),marginBottom:"0.7rem",lineHeight:1.45}}>{tr(<>
              two isosceles triangles, sharing the dashed radius
            </>, <>due triangoli isosceli, che condividono il raggio tratteggiato</>)}</div>

            <div style={{display:"flex",flexDirection:"column",gap:"0.45rem",marginBottom:"0.7rem"}}>
              {[
                {n:"1",t:<>{tr(<>OA, OB and OP are all radii, so both triangles have two sides the same length, which is what <b style={{color:pal.sandT,fontWeight:800}}>isosceles</b> means.</>, <>OA, OB e OP sono tutti raggi, quindi entrambi i triangoli hanno due lati della stessa lunghezza, che è quello che vuol dire <b style={{color:pal.sandT,fontWeight:800}}>isoscele</b>.</>)}</>},
                {n:"2",t:<>{tr(<>An isosceles triangle has equal base angles, so each half of the angle at P is matched at A or at B.</>, <>Un triangolo isoscele ha gli angoli alla base uguali, quindi ogni metà dell'angolo in P trova il suo gemello in A o in B.</>)}</>},
                {n:"3",t:<>{tr(<>Extend that dashed radius through O to the far rim. On each side it cuts off the <b style={{color:TXT("#c04000", dark),fontWeight:800}}>exterior angle</b> of that triangle, which equals the two equal base angles added: exactly twice one of them, marked 2α and 2β above.</>, <>Prolunga quel raggio tratteggiato attraverso O fino al bordo opposto. Da ogni lato stacca l'<b style={{color:TXT("#c04000", dark),fontWeight:800}}>angolo esterno</b> di quel triangolo, che è uguale alla somma dei due angoli alla base uguali: esattamente il doppio di uno di loro, segnato 2α e 2β qui sopra.</>)}</>},
                {n:"4",t:<>{tr(<>Add the two halves and the whole central angle is twice the whole angle at P.</>, <>Somma le due metà e l'intero angolo al centro è il doppio dell'intero angolo in P.</>)}</>},
                {n:"5",t:<>{tr(<>Slide P far enough round and the dashed radius stops falling <i>between</i> PA and PB: it swings outside, and the two halves have to be <b style={{color:pal.sandT,fontWeight:800}}>subtracted</b> rather than added. Twice minus twice is still twice, so the factor survives, and the repair is done.</>, <>Fai girare P abbastanza e il raggio tratteggiato smette di cadere <i>tra</i> PA e PB: finisce fuori, e le due metà vanno <b style={{color:pal.sandT,fontWeight:800}}>sottratte</b> invece che sommate. Doppio meno doppio è ancora doppio, quindi il fattore sopravvive, e la riparazione è fatta.</>)}</>},
              ].map(({n,t})=>(
                <div key={n} style={{display:"flex",gap:"0.65rem",alignItems:"flex-start"}}>
                  <span style={{flexShrink:0,width:24,height:24,borderRadius:"50%",
                    background:pal.sandF,color:"#fff",fontFamily:"'DM Mono',monospace",
                    fontWeight:800,fontSize:"0.93rem",display:"flex",alignItems:"center",
                    justifyContent:"center",marginTop:"0.15rem"}}>{n}</span>
                  <span style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.6}}>{t}</span>
                </div>
              ))}
            </div>

            {/* TWO SEPARATE PAYOFFS, AND THEY WERE ONE PARAGRAPH: where the
                2 comes from, and why P’s position never enters. Run
                together, the second one arrives while the reader is still
                holding the first, and it is the more surprising of the
                two. */}
            {/* "...which is why moving it changes nothing" said more than it
                meant: taken at face value it also settles the call above
                about the angle at O, which the gate asks for. Naming the
                angle at P keeps the sentence to the claim it is making. */}
            <div style={{display:"flex",flexDirection:"column",gap:"0.45rem",
              fontSize:"1.3rem",color:pal.ink,lineHeight:1.7}}>
              <div>{tr(<>The factor of two is not a coincidence to memorise. It is{" "}
                <b style={{color:pal.sandT,fontWeight:800}}>one plus one</b>, from the two equal
                base angles an isosceles triangle is guaranteed to have.</>, <>Il fattore due non è una coincidenza da imparare a memoria. È <b style={{color:pal.sandT,fontWeight:800}}>uno più uno</b>, dai due angoli alla base uguali che un triangolo isoscele ha di sicuro.</>)}</div>
              <div>{tr(<>And P never appears in the argument by position, only by being on the
                circle. That is precisely why the angle at P comes out the same from every
                point of the arc.</>, <>E P non compare mai nell'argomento per la sua posizione, solo per il fatto di stare sulla circonferenza. È proprio per questo che l'angolo in P viene uguale da ogni punto dell'arco.</>)}</div>
            </div>
          </div>
        </div>
    <Next dark={dark} onClick={next} label={tr("Now put it to work →", "Ora mettilo all'opera →")}/>
  </>
}

// ── S6: Constructions, ruler and compass built by your own clicks ─────────────
// Nothing animates on its own. Each move is triggered by the player
// performing it, the same way a compass is actually worked, so the
// perpendicular bisector is something built rather than a video watched.
function Eucl_S6({next,dark}){
  const pal=P(dark)
  const[built,setBuilt]=useState(0) // 0..4, how many construction moves done
  const[ans,setAns]=useState(null)
  const ok=ans
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",7000)},[])

  const STEPS=4

  // Geometry
  const W=300,H=160
  const Ax=55,Ay=80, Bx=245,By=80
  const mid=(Ax+Bx)/2
  const arcR=110 // compass radius for the arcs
  const intY_above=80-Math.sqrt(arcR*arcR-(mid-Ax)*(mid-Ax))
  const intY_below=80+Math.sqrt(arcR*arcR-(mid-Ax)*(mid-Ax))

  // ±46° keeps the whole compass sweep inside the box, y from 1 to 159, and
  // still clears the two crossing points, which sit at ±30.3°, comfortably.
  // A ±80° sweep at radius 110 puts the arc endpoints at y = 80 ∓ 108, that
  // is at -28 and 188 in a viewBox only 160 tall, so both arcs come out
  // sliced flat against the top and bottom edges of the frame, which reads
  // as a drawing error rather than as a compass swing.
  const ARC_SWEEP=46
  const arcAPath=(()=>{
    const s=-ARC_SWEEP*Math.PI/180,e=ARC_SWEEP*Math.PI/180
    return `M ${Ax+arcR*Math.cos(s)} ${Ay+arcR*Math.sin(s)} A ${arcR} ${arcR} 0 0 1 ${Ax+arcR*Math.cos(e)} ${Ay+arcR*Math.sin(e)}`
  })()
  const arcBPath=(()=>{
    const s=(180+ARC_SWEEP)*Math.PI/180,e=(180-ARC_SWEEP)*Math.PI/180
    return `M ${Bx+arcR*Math.cos(s)} ${By+arcR*Math.sin(s)} A ${arcR} ${arcR} 0 0 0 ${Bx+arcR*Math.cos(e)} ${By+arcR*Math.sin(e)}`
  })()

  const stepData=[
    {
      title:tr("Draw segment AB", "Traccia il segmento AB"),
      action:tr("Draw AB →", "Traccia AB →"),
      // Written in the imperative, because this is the caption on a frame
      // where the segment has not been drawn yet. Reporting A and B as
      // already joined described a line nobody had put there.
      desc:tr("Two points, A and B, and nothing between them. Postulate I promises exactly one straight segment joins them, so lay the straight-edge across and draw it.", "Due punti, A e B, e niente in mezzo. Il postulato I promette che esattamente un segmento li unisce, quindi appoggia la riga e traccialo."),
      col:pal.warm,
    },
    {
      title:tr("Plant the compass at A, swing an arc", "Punta il compasso in A, fai girare un arco"),
      action:tr("Swing arc from A →", "Arco da A →"),
      // The compass opening is the part the proof later turns on, so it
      // stays in the only sentence on this step that teaches. The sweep
      // instruction is stage direction and lives on the button underneath,
      // which already reads "Swing arc from A".
      desc:tr("Open the compass to more than half of AB, plant the point at A, and sweep an arc above and below the line.", "Apri il compasso a più della metà di AB, punta in A e traccia un arco sopra e sotto la retta."),
      col:pal.sage,
    },
    {
      title:tr("Same width, plant at B, swing again", "Stessa apertura, punta in B, gira di nuovo"),
      action:tr("Swing arc from B →", "Arco da B →"),
      desc:tr("Without changing the compass width at all, plant it at B and sweep a second arc. Watch for where the two arcs cross.", "Senza cambiare per niente l'apertura del compasso, punta in B e traccia un secondo arco. Guarda dove si incrociano i due archi."),
      col:"#7050d0",
    },
    {
      title:tr("Connect the two crossings", "Unisci i due incroci"),
      action:tr("Draw the bisector →", "Traccia l'asse →"),
      desc:tr("A line through the two intersection points. It’s perpendicular to AB and passes through its exact midpoint, by pure geometry and no measuring.", "Una retta per i due punti di intersezione. È perpendicolare ad AB e passa esattamente per il suo punto medio, per pura geometria e senza misurare niente."),
      col:"#c04000",
    },
  ]
  const sd=stepData[Math.min(built,STEPS-1)]


  // Pi watched this question in silence before. A miss now brings a real
  // hand on the first attempt, because a second blind guess teaches nothing.
  const pi = useCoachCompanion({ dark, wrongThreshold: 1 })

  return <>
    <CoachTakeover {...pi.takeoverProps}/>
    <SlideIntro dark={dark} beats={[
      { mood:"exploring", eyebrow:"Coach Pi",
        text:tr("No markings, no protractor. Two arcs of the same width, and the answer is exact.", "Niente tacche, niente goniometro. Due archi della stessa apertura, e la risposta è esatta.") },
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={pal.sand}>{tr(<>Ruler & Compass</>, <>Riga e compasso</>)}</SlideEyebrow>
      <div style={{borderLeft:`5px solid ${pal.sand}`,paddingLeft:"1.2rem",marginBottom:"1rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.82rem",fontWeight:800,
          color:pal.ink,lineHeight:1.22,letterSpacing:"-0.015em",marginBottom:"0.6rem"}}>{tr(<>
          No numbers.<br/>
          <span style={{color:TXT(pal.sand, dark)}}>No measuring. You build it, one move at a time.</span></>, <>Niente numeri.<br/><span style={{color:TXT(pal.sand, dark)}}>Niente misure. Lo costruisci tu, una mossa alla volta.</span></>)}
        </div>
        {/* The goal stays in the paragraph; the controls instruction is
            the pill below it. */}
        {/* THE THREAD: one quiet line saying where the reader has just come from.
            Every chapter wears the same shape for it, so it reads as a hand-off
            rather than as the first sentence of the lesson. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.24rem,4vw,1.34rem)",
          fontWeight:500,color:pal.ink,lineHeight:1.6,
          marginTop:"0.75rem",marginBottom:"1rem",
          padding:"0.85rem 1rem",borderRadius:14,
          borderLeft:`5px solid ${pal.sand}`,
          background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>{tr(<>
          Every theorem so far arrived with its picture already drawn for you. Postulates I and
          III say you can draw them yourself, two tools, no numbers, no measuring.
        </>, <>Finora ogni teorema è arrivato con il disegno già fatto per te. I postulati I e III dicono che puoi disegnarli da solo, due strumenti, niente numeri, niente misure.</>)}</div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.8}}>{tr(<>
          Build the exact perpendicular bisector of AB with nothing but a
          straight-edge and a compass.
        </>, <>Costruisci l'asse esatto di AB con nient'altro che una riga e un compasso.</>)}</div>
      </div>
    </motion.div>

    {built===0&&(
      <div style={{textAlign:"center",marginBottom:"0.8rem"}}>
        <span style={{display:"inline-flex",alignItems:"center",gap:"0.5rem",
          fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
          letterSpacing:"0.08em",textTransform:"uppercase",color:pal.sandT,
          background:dark?`${pal.sand}22`:`${pal.sand}12`,border:`1.5px solid ${pal.sand}`,
          borderRadius:20,padding:"0.42rem 1rem"}}>
          <motion.span animate={{x:[0,4,0]}} transition={{duration:1.5,repeat:Infinity,ease:"easeInOut"}}
            style={{display:"inline-block"}}>›</motion.span>{tr(<>
          One move at a time
        </>, <>Una mossa alla volta</>)}</span>
      </div>
    )}

    {/* Main construction card */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.15}}
      style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",
        border:`2px solid ${sd.col}55`,
        boxShadow:dark?`0 8px 36px ${sd.col}22`:`0 6px 26px ${sd.col}14`,
        transition:"border-color 0.4s,box-shadow 0.4s"}}>

      {/* Header */}
      <div style={{
        background:dark?"linear-gradient(135deg,#14100a,#281e0c)":"linear-gradient(135deg,#5a4008,#907020)",
        padding:"0.8rem 1.2rem",display:"flex",justifyContent:"space-between",alignItems:"center"}}>
        <div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,
            color:"rgba(255,255,255,0.62)",textTransform:"uppercase",
            letterSpacing:"0.1em",marginBottom:"0.22rem"}}>{tr(<>
            Perpendicular bisector
          </>, <>Asse del segmento</>)}</div>
          <motion.div key={built} initial={{opacity:0,y:-4}} animate={{opacity:1,y:0}}
            style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",color:"#fff",fontWeight:800,lineHeight:1.2}}>
            {built>=STEPS?tr("Construction complete", "Costruzione completata"):sd.title}
          </motion.div>
        </div>
        {/* Step dots */}
        <div style={{display:"flex",gap:"0.4rem",alignItems:"center"}}>
          {stepData.map(({col},i)=>(
            <div key={i}
              style={{width:i<built?24:8,height:8,borderRadius:2,
                background:i<built?col:"rgba(255,255,255,0.2)",
                transition:"all 0.3s"}}/>
          ))}
        </div>
      </div>

      {/* SVG, revealing only what has been built so far */}
      <div style={{background:dark?"#110e06":"#fdf8f0",padding:"0.5rem"}}>
        {/* A construction is a sequence, so the description is the sequence
            so far: how many moves have been made and what the last one put
            on the board. The closing line only appears when the thing is
            finished, because that is when the picture has earned it. */}
        <svg role="img" aria-label={tr(`A ruler and compass construction on the segment A B. ${
            ["The two points A and B are marked on the board, with nothing drawn between them yet.",
             "The segment A B is drawn, joining the two marked points.",
             "One arc has been swung from A, crossing above and below the segment.",
             "A second arc is swung from B at the same opening, and the two arcs cross at one place above the segment and one below.",
             "The two crossing points are joined by a straight line, and it cuts A B exactly in half and meets it at a right angle. No measurement was taken anywhere."][Math.min(built,4)]
          }`, `Una costruzione con riga e compasso sul segmento A B. ${["I due punti A e B sono segnati sul foglio, senza ancora niente tracciato tra loro.",
             "Il segmento A B è tracciato e unisce i due punti segnati.",
             "È stato tracciato un arco da A, che attraversa sopra e sotto il segmento.",
             "Un secondo arco viene tracciato da B con la stessa apertura, e i due archi si incrociano in un punto sopra il segmento e in uno sotto.",
             "I due punti di incrocio sono uniti da una retta, che taglia A B esattamente a metà e lo incontra ad angolo retto. Non è stata presa nessuna misura da nessuna parte."][Math.min(built,4)]}`)}
          viewBox={`0 0 ${W} ${H}`} width="100%" style={{display:"block"}}>

          {/* A and B are the given, not the first move: the construction is
              asked for ON them. Gating them behind the first click left the
              frame a blank rectangle under a caption describing a segment,
              two labelled points and a postulate that were nowhere on it.
              They are drawn from the first frame; the segment joining them,
              which is the move, still waits for the click. */}
          {built>=1&&<motion.line initial={{opacity:0}} animate={{opacity:1}} transition={{duration:0.4}}
            x1={Ax} y1={Ay} x2={Bx} y2={By} stroke={pal.warm} strokeWidth={3} strokeLinecap="round"/>}
          <g>
            <circle cx={Ax} cy={Ay} r={6} fill={pal.warm}/>
            <circle cx={Bx} cy={By} r={6} fill={pal.warm}/>
            <text x={Ax} y={Ay+22} fontSize={17} fontFamily="DM Mono" fill={TXT(pal.warm, dark)} textAnchor="middle" fontWeight="bold">A</text>
            <text x={Bx} y={By+22} fontSize={17} fontFamily="DM Mono" fill={TXT(pal.warm, dark)} textAnchor="middle" fontWeight="bold">B</text>
          </g>

          {built>=2&&<motion.path key="arcA" d={arcAPath}
            initial={{opacity:0}} animate={{opacity:0.7}} transition={{duration:0.5}}
            fill="none" stroke={pal.sage} strokeWidth={2}/>}

          {built>=3&&<motion.path key="arcB" d={arcBPath}
            initial={{opacity:0}} animate={{opacity:0.7}} transition={{duration:0.5}}
            fill="none" stroke="#7050d0" strokeWidth={2}/>}

          {built>=3&&<motion.g initial={{opacity:0,scale:0.4}} animate={{opacity:1,scale:1}}
            transition={{delay:0.35,type:"spring",stiffness:340,damping:16}}>
            <circle cx={mid} cy={intY_above} r={6} fill={pal.sage}/>
            <circle cx={mid} cy={intY_below} r={6} fill={pal.sage}/>
          </motion.g>}

          {built>=4&&<motion.g initial={{opacity:0}} animate={{opacity:1}} transition={{duration:0.4}}>
            <line x1={mid} y1={intY_above-20} x2={mid} y2={intY_below+20}
              stroke="#c04000" strokeWidth={3} strokeLinecap="round"/>
            <circle cx={mid} cy={Ay} r={6} fill="#c04000" stroke={dark?"#110e06":"#fdf8f0"} strokeWidth={2.5}/>
            <text x={mid} y={Ay-16} fontSize={15} fontFamily="DM Mono" fill="#c04000" textAnchor="middle" fontWeight="bold"
              stroke={dark?"#110e06":"#fdf8f0"} strokeWidth={3} paintOrder="stroke">{tr(<>midpoint</>, <>punto medio</>)}</text>
            {/* The right-angle marker is flush with both the bisector and
                AB, and the midpoint dot is pulled in so it does not swallow
                the two inner edges. A corner marker floating clear of the
                corner it marks is worst on the one slide whose whole claim
                is that the corner is square. */}
            <rect x={mid} y={Ay-12} width={12} height={12} fill="none" stroke="#c04000" strokeWidth={2}/>
          </motion.g>}
        </svg>
      </div>

      {/* Step description + action */}
      <div style={{padding:"0.8rem 1.2rem",
        background:dark?"rgba(0,0,0,0.18)":"rgba(255,255,255,0.88)",
        borderTop:`1px solid ${sd.col}22`}}>
        <motion.div key={built} initial={{opacity:0,y:4}} animate={{opacity:1,y:0}}
          transition={{duration:0.25}}
          style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
            color:pal.ink,lineHeight:1.8,marginBottom:"0.7rem"}}>
          {built>=STEPS
            ?tr("Done. A perpendicular bisector, built with no markings and no protractor.", "Fatto. Un asse, costruito senza tacche e senza goniometro.")
            :sd.desc}
        </motion.div>

        {/* FOUR TAPS AND A CORRECT LINE, AND NO REASON. The reader finishes
            the construction able to repeat it and unable to say why it
            works, which is recall rather than geometry. The reason is two
            sentences and it is the whole content of the compass. */}
        {built>=STEPS&&<motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
          style={{borderRadius:12,padding:"0.8rem 0.95rem",marginBottom:"0.8rem",
            borderLeft:`5px solid ${pal.sage}`,
            background:dark?`${pal.sage}14`:`${pal.sage}0a`,
            fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.72}}>
          {tr(<><b style={{color:pal.sageT}}>And here is why it worked.</b> Both arcs were struck at
          the same compass width, once from A and once from B, so each crossing point sits the
          same distance from A as from B. A point equally far from both ends is exactly what a
          point of the bisector is, so two of them fix the line. The right angle is not a second
          piece of luck: the two circles are mirror images of each other in AB, so the line
          through their crossings has to meet AB square on.
        </>, <><b style={{color:pal.sageT}}>Ed ecco perché ha funzionato.</b> Entrambi gli archi sono stati tracciati con la stessa apertura del compasso, una volta da A e una da B, quindi ogni punto di incrocio sta alla stessa distanza da A e da B. Un punto ugualmente lontano da entrambi gli estremi è esattamente un punto dell'asse, quindi due di questi fissano la retta. L'angolo retto non è un secondo colpo di fortuna: le due circonferenze sono l'una l'immagine speculare dell'altra rispetto ad AB, quindi la retta per i loro incroci deve incontrare AB ad angolo retto.</>)}</motion.div>}

        <div style={{display:"flex",gap:"0.5rem",alignItems:"center",flexWrap:"wrap"}}>
          {built>0&&<motion.button whileHover={{x:-2}} whileTap={{scale:0.96}}
            onClick={()=>setBuilt(b=>Math.max(0,b-1))}
            style={{minHeight:44,padding:"0.4rem 0.9rem",borderRadius:6,border:"none",cursor:"pointer",
              background:dark?"rgba(255,255,255,0.08)":"rgba(0,0,0,0.06)",
              color:pal.ink,fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700}}>{tr(<>
            ↺ undo
          </>, <>↺ annulla</>)}</motion.button>}

          {built<STEPS
            ?<motion.button whileHover={{y:-1}} whileTap={{scale:0.96}}
                onClick={()=>{setBuilt(b=>b+1);playSound("correct")}}
                style={{minHeight:44,padding:"0.5rem 1.2rem",borderRadius:6,border:"none",cursor:"pointer",
                  background:whiteOn(sd.col),color:"#fff",fontFamily:"'DM Mono',monospace",
                  fontSize:"1.12rem",fontWeight:800}}>
                {sd.action}
              </motion.button>
            :<motion.button whileHover={{y:-1}} whileTap={{scale:0.96}}
                onClick={()=>setBuilt(0)}
                style={{padding:"0.5rem 1.2rem",borderRadius:6,cursor:"pointer",
                  background:"none",border:`1.5px solid ${pal.sand}`,color:pal.sandT,
                  fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:800}}>{tr(<>
                ↺ rebuild from scratch
              </>, <>↺ ricostruisci da zero</>)}</motion.button>}

          <div style={{marginLeft:"auto",fontFamily:"'DM Mono',monospace",
            fontSize:"1.03rem",fontWeight:700,color:pal.ink2}}>{Math.min(built,STEPS)}{tr(<> / {STEPS} moves made</>, <> / {STEPS} mosse fatte</>)}</div>
        </div>
      </div>
    </motion.div>

    {/* The argument for why two arc crossings give that exact line, rather
        than the assertion in step four's caption that they do. Four clicks
        leave a learner with no idea why two crossings should produce that
        line and not some other, and an argument that makes the result
        inevitable beats a statement of it. The argument turns on the one
        thing the construction insisted on, that the compass width was never
        touched between the two swings, and it arrives when the build is
        finished so it names what was just done rather than instructing
        ahead of it. */}
    {built>=STEPS&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}
      style={{borderRadius:12,overflow:"hidden",marginBottom:"0.9rem",
        border:`2px solid ${pal.sand}`}}>
      <div style={{background:`linear-gradient(120deg, ${pal.sandF}, ${pal.sandF}bb)`,
        padding:"0.55rem 1.05rem",fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
        fontWeight:800,letterSpacing:"0.11em",textTransform:"uppercase",color:"#fff"}}>{tr(<>
        Why two crossings give that exact line
      </>, <>Perché due incroci danno proprio quella retta</>)}</div>
      <div style={{padding:"0.9rem 1.05rem",background:dark?`${pal.sand}12`:`${pal.sand}08`}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,
          color:pal.ink,lineHeight:1.45,marginBottom:"0.7rem"}}>{tr(<>
          You never changed the compass width, and that one refusal is the entire proof.
        </>, <>Non hai mai cambiato l'apertura del compasso, e quel solo rifiuto è l'intera dimostrazione.</>)}</div>
        <ExSteps dark={dark} accent={pal.sand} steps={[
          <>{tr(<>Both arcs were swung at the <strong>same opening</strong>, so each crossing sits that
            opening away from A and the very same distance away from B.</>, <>Entrambi gli archi sono stati tracciati con la <strong>stessa apertura</strong>, quindi ogni incrocio sta a quell'apertura da A e alla stessissima distanza da B.</>)}</>,
          <>{tr(<>A point equally far from A and from B cannot lean towards either, so it has to lie on
            the line that <strong>mirrors A onto B</strong>: through the middle of AB, and square to it.</>, <>Un punto ugualmente lontano da A e da B non può pendere verso nessuno dei due, quindi deve stare sulla retta che <strong>specchia A su B</strong>: per il mezzo di AB, e perpendicolare a esso.</>)}</>,
          <>{tr(<>Two points settle a line, and you made two. So the line you drew is not merely close to
            the perpendicular bisector, it <strong>is</strong> it.</>, <>Due punti fissano una retta, e tu ne hai fatti due. Quindi la retta che hai tracciato non è solo vicina all'asse, <strong>è</strong> l'asse.</>)}</>,
        ]}/>
        <div style={{marginTop:"0.75rem",fontSize:"1.3rem",color:pal.ink,lineHeight:1.7}}>{tr(<>
          Notice what never appeared: a number. “The same opening” is a property the compass
          holds for you, which is why the result is exact rather than accurate to the width of
          a pencil line.
        </>, <>Nota che cosa non è mai comparso: un numero. "La stessa apertura" è una proprietà che il compasso tiene per te, ed è per questo che il risultato è esatto e non solo preciso entro lo spessore di una riga di matita.</>)}</div>
      </div>
    </motion.div>}

    {/* What ruler+compass can do */}
    <div style={{marginBottom:"0.9rem"}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
        color:pal.ink2,textTransform:"uppercase",letterSpacing:"0.1em",
        fontWeight:800,marginBottom:"0.6rem"}}>{tr(<>What ruler and compass can construct</>, <>Che cosa possono costruire riga e compasso</>)}</div>
      <div style={{display:"flex",flexDirection:"column",gap:"0.5rem"}}>
        {[
          {sym:tr("Bisect any angle", "Bisecare qualunque angolo"),desc:tr("Cut it into two equal halves, and never measure a thing.", "Tagliarlo in due metà uguali, senza mai misurare niente.")},
          {sym:tr("Equilateral triangle", "Triangolo equilatero"),desc:tr("Three equal sides out of one segment, compass only.", "Tre lati uguali da un solo segmento, solo con il compasso.")},
          {sym:tr("Regular hexagon", "Esagono regolare"),desc:tr("Six equal sides, because the circle’s radius is already the side length.", "Sei lati uguali, perché il raggio della circonferenza è già la lunghezza del lato.")},
          {sym:"√2, √3, √5…",desc:tr("Irrational lengths, built exactly, out of whole numbers. A decimal with no last digit, and you can put a pencil on both ends of it.", "Lunghezze irrazionali, costruite esattamente, a partire da numeri interi. Un decimale senza ultima cifra, e puoi mettere la matita su entrambi i suoi estremi.")},
        ].map(({sym,desc})=>(
          <div key={sym} className="eu-def" style={{padding:"0.7rem 1rem",borderRadius:12,
            background:dark?`${pal.sand}0d`:`${pal.sand}07`,border:`1.5px solid ${pal.sand}33`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",
              color:pal.sandT,fontWeight:800}}>{sym}</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
              color:pal.ink,lineHeight:1.6}}>{desc}</div>
          </div>
        ))}
      </div>
    </div>

    {/* Flavour `predict`: the trisection result appears nowhere on the
        slide above, so the learner is genuinely calling where the limit of
        the two tools falls before the explanation says. */}
    <MCQ dark={dark}
      topic={tr("What the tools cannot reach", "Dove gli strumenti non arrivano")} accent={pal.sand}
      /* The bridge used to say everything above had been built out of the two
         tools, which is not true of a reader looking at an empty canvas and
         0 / 4 moves. It now names the list it can actually point at, which is
         on the page whatever anybody has tapped. */
      flavour="predict"
      // The tip is permanently open beside the question, so it names the
      // shape of the decision and does none of the work. Saying that every
      // new point is a crossing, and therefore that square roots are the
      // ceiling, is the whole argument: it leaves the reader to notice only
      // which option asks for a cube root.
      coachTip={tr("Impossible here means proved impossible, not merely unsolved. Ask what each of the four is really demanding of two tools that can draw nothing but straight lines and circles.", "Impossibile qui vuol dire dimostrato impossibile, non solo irrisolto. Chiediti che cosa pretende davvero ognuno dei quattro da due strumenti che non sanno disegnare altro che rette e circonferenze.")}
      q={<>{tr(<>Which of these is <b style={{color:pal.sandT,fontWeight:800}}>impossible</b> with ruler and
        compass alone?</>, <>Quale di questi è <b style={{color:pal.sandT,fontWeight:800}}>impossibile</b> solo con riga e compasso?</>)}</>}
      /* Option balance. A correct option that answers the question inside
         its own brackets, beside three bare distractors carrying no such
         note, ends the card before the other three are read. Four bare
         constructions now; the impossibility proof and its date are in the
         ExFacts below, which is where that fact belongs. */
      options={[
        tr("Trisecting an arbitrary angle", "Trisecare un angolo qualsiasi"),
        tr("Bisecting a line segment", "Bisecare un segmento"),
        tr("Constructing an equilateral triangle", "Costruire un triangolo equilatero"),
        tr("Drawing a perpendicular from a point to a line", "Tracciare la perpendicolare da un punto a una retta"),
      ]}
      wrongNotes={[
        null,
        tr("Two arcs of the same opening, one from each end, and the line through their crossings bisects the segment. You built exactly that a moment ago.", "Due archi della stessa apertura, uno da ogni estremo, e la retta per i loro incroci biseca il segmento. L'hai costruito proprio un attimo fa."),
        tr("That is Euclid’s very first proposition: two circles of radius AB, and either crossing point is the third corner.", "È la primissima proposizione di Euclide: due circonferenze di raggio AB, e ciascuno dei due incroci è il terzo vertice."),
        tr("An arc centred on the point cuts the line twice, and the bisector of that pair drops the perpendicular. Compass only, nothing measured.", "Un arco centrato nel punto taglia la retta due volte, e l'asse di quella coppia è la perpendicolare. Solo compasso, niente misurato."),
      ]}
      correct={0}
      explanation={<>
        <ExFacts dark={dark} accent={pal.sand} items={[
          { term:tr("Bisecting", "Bisecare"), read:tr("you did yourself, a construction from this very slide.", "l'hai fatto tu stesso, una costruzione proprio di questa slide.") },
          { term:tr("Trisecting", "Trisecare"), read:tr("was proved impossible in 1837 by Pierre Wantzel, and never since disputed.", "fu dimostrato impossibile nel 1837 da Pierre Wantzel, e da allora mai messo in dubbio.") },
        ]}/>
        <ExNote dark={dark} accent={pal.sand} label={tr("Why the proof is not geometric", "Perché la dimostrazione non è geometrica")}>{tr(<>
          Ruler and compass can only ever reach lengths built from <strong>square roots</strong>. A general
          trisection demands a <strong>cube root</strong>. So it was never that trisecting is hard. It is
          that the two tools cannot spell it.
        </>, <>Riga e compasso possono raggiungere solo lunghezze costruite con <strong>radici quadrate</strong>. Una trisezione generale richiede una <strong>radice cubica</strong>. Quindi non è mai stato che trisecare sia difficile. È che i due strumenti non lo sanno scrivere.</>)}</ExNote>
      </>}
      takeaway={<>{tr(<>Impossibility here is a fact about the tools, not about the shape. Knowing what a method can never reach is worth as much as knowing what it can.</>, <>L'impossibilità qui è un fatto sugli strumenti, non sulla figura. Sapere che cosa un metodo non potrà mai raggiungere vale quanto sapere che cosa può raggiungere.</>)}</>}
      hint={tr("One of these four you built with your own hands a minute ago, so cross it straight off. Among what is left, ask how many equal parts each one is really demanding.", "Uno di questi quattro l'hai costruito con le tue mani un minuto fa, quindi cancellalo subito. Tra quelli che restano, chiediti quante parti uguali pretende davvero ognuno.")}
      onAnswer={v=>{if(v){pi.clearWrong();setAns(true)}else{pi.bumpWrong(tr("Whichever one you picked, you are claiming a straightedge and a few arcs cannot manage it. Say that out loud about bisecting a segment and see how long it survives.", "Qualunque tu abbia scelto, stai sostenendo che una riga e qualche arco non ce la fanno. Dillo ad alta voce per la bisezione di un segmento e guarda quanto regge."))}}}
    />
    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      {/* No strip here: the takeaway three centimetres above already says,
          at heading size, that impossibility is about the tool and not the
          shape. Saying it again smaller adds no second thought, it only
          makes the first one look less certain. */}
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label={tr("ruler+compass · bisect · perpendicular · trisection impossible", "riga+compasso · bisezione · perpendicolare · trisezione impossibile")}/>
      <Next dark={dark} onClick={next} label={tr("Watch the formulas prove themselves →", "Guarda le formule dimostrarsi da sole →")}/>
    </motion.div>}
  </>
}

// ── S7: Area formulas, a live cut-and-rearrange playground ────────────────────
// Every shape here responds to a slider in real time: the SVG and the
// formula's plugged-in numbers update together, so the "why" is something
// the player watches happen rather than a caption underneath a fixed picture.
function Eucl_S7({next,dark}){
  const pal=P(dark)
  const[shape,setShape]=useState("triangle")
  // One frame, one shape, so the tabs swap. What they must not do is leave a
  // reader unable to tell which of the three they have still not opened,
  // because the closing question runs on two of the three formulas.
  const[seenShape,setSeenShape]=useState(()=>new Set(["triangle"]))
  const pickShape=k=>{setShape(k);setSeenShape(p=>p.has(k)?p:new Set([...p,k]))}
  const[baseU,setBaseU]=useState(8)     // shared base, in abstract units
  const[heightU,setHeightU]=useState(6) // shared height, in abstract units
  const[rC,setRC]=useState(6)           // circle radius, in abstract units
  const WEDGES=[4,8,16,32,48]
  const[wedgeIdx,setWedgeIdx]=useState(1)
  const N=WEDGES[wedgeIdx]
  // Two calls stand between the learner and the wedge gauge, on the
  // reference shape: what the teeth do as the count climbs, then a separate
  // question about the edge those teeth leave behind. Left free, the gauge
  // moves without anything having been asked, and the prose under it walks
  // the learner from "alternating puts half the arc along the top" all the
  // way to πr², handing over the one genuinely surprising step in the
  // derivation, which is that only HALF the rim ends up along the top,
  // because alternation deals every second arc to the bottom. That prose is
  // the verdict on the two calls instead.
  const[teethCall,setTeethCall]=useState(null)
  const[rimCall,setRimCall]=useState(null)
  const dealTeeth = useDeal(3)   // the teeth call
  const dealRim   = useDeal(3)   // the rim call
  const[wedgeCall,setWedgeCall]=useState(false)   // commit unlocks the gauge
  const[ans,setAns]=useState(null)
  const ok=ans
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",7000)},[])

  const W=300,H=205
  const UNIT=13.5
  const leftX=40,baseY=182
  const rightX=leftX+baseU*UNIT
  const apexY=baseY-heightU*UNIT

  const triArea=0.5*baseU*heightU
  const parArea=baseU*heightU
  const circArea=Math.PI*rC*rC
  const fmt=v=>Number.isInteger(v)?String(v):v.toFixed(1)

  const meta={
    triangle:{col:"#7050d0",label:tr("Triangle", "Triangolo"),formula:`1/2 × ${baseU} × ${heightU} = ${fmt(triArea)}`},
    parallelogram:{col:pal.warm,label:tr("Parallelogram", "Parallelogramma"),formula:`${baseU} × ${heightU} = ${fmt(parArea)}`},
    circle:{col:"#c03050",label:tr("Circle", "Cerchio"),formula:`π × ${rC}² ≈ ${fmt(circArea)}`},
  }
  const sh=meta[shape]

  // Circle-tab geometry. Every wedge's base is the arc it was cut from, so
  // the N bases add up to 2πr and the N triangles add up to exactly πr²,
  // which is the claim the caption makes and the drawing has to honour. The
  // up-pointing wedges tile the bottom line and the down-pointing ones drop
  // into the gaps, so the strip is πr long with half a base hanging off the
  // end, and the top edge carries half the rim. The frame is wider than the
  // other two tabs because πr at r = 9 does not fit in 300.
  const R_disp=18+rC*3
  const arcLen=2*Math.PI*R_disp/N
  const zigX0=170
  const CIRC_W=360
  // Each wedge keeps the ARC it was cut from as its outer edge, which is
  // the whole reason the strip has teeth. Drawn as straight-sided
  // triangles the alternating wedges tiled perfectly and the top and
  // bottom edges came out flat at every N, so the sawtooth the gate asks
  // about was never on screen. The bulge is R(1 − cos(π/N)): 2.7px at
  // N = 8 and 0.08px at N = 48, which is exactly the claim.
  const zigWedges=Array.from({length:N},(_,i)=>{
    const k=Math.floor(i/2), bY=105+R_disp/2, tY=105-R_disp/2
    if(i%2===0){
      const x0=zigX0+k*arcLen
      return `M ${x0},${bY} A ${R_disp},${R_disp} 0 0,0 ${x0+arcLen},${bY} L ${x0+arcLen/2},${tY} Z`
    }
    const x0=zigX0+k*arcLen+arcLen/2
    return `M ${x0},${tY} A ${R_disp},${R_disp} 0 0,1 ${x0+arcLen},${tY} L ${x0+arcLen/2},${bY} Z`
  })


  // Pi watched this question in silence before. A miss now brings a real
  // hand on the first attempt, because a second blind guess teaches nothing.
  const pi = useCoachCompanion({ dark, wrongThreshold: 1 })

  return <>
    <CoachTakeover {...pi.takeoverProps}/>
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:tr("Every area formula you will ever use is a cut-and-rearrange trick in disguise.", "Ogni formula dell'area che userai mai è un trucco di taglia e ricomponi travestito.") },
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={"#7050d0"}>{tr(<>Area</>, <>Area</>)}</SlideEyebrow>
      <div style={{borderLeft:"5px solid #7050d0",paddingLeft:"1.2rem",marginBottom:"1rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.82rem",fontWeight:800,
          color:pal.ink,lineHeight:1.22,letterSpacing:"-0.015em",marginBottom:"0.6rem"}}>{tr(<>
          Nobody made these formulas up. Watch them prove themselves.
        </>, <>Nessuno si è inventato queste formule. Guardale dimostrarsi da sole.</>)}</div>
        {/* What this paragraph is really promising, that the picture and
            the numbers move together, is the one idea worth keeping; the
            instruction is the tab row underneath. */}
        {/* THE THREAD: one quiet line saying where the reader has just come from.
            Every chapter wears the same shape for it, so it reads as a hand-off
            rather than as the first sentence of the lesson. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.24rem,4vw,1.34rem)",
          fontWeight:500,color:pal.ink,lineHeight:1.6,
          marginTop:"0.75rem",marginBottom:"1rem",
          padding:"0.85rem 1rem",borderRadius:14,
          borderLeft:`5px solid ${pal.sand}`,
          background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>{tr(<>
          You can now construct a perpendicular, which is exactly what a height is. That was the
          one piece every area formula had been waiting for.
        </>, <>Ora sai costruire una perpendicolare, che è esattamente quello che è un'altezza. Era il pezzo che ogni formula dell'area stava aspettando.</>)}</div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.8}}>{tr(<>
          The picture and the numbers move together, so nothing here is left for you
          to take on faith.
        </>, <>Il disegno e i numeri si muovono insieme, quindi qui non resta niente da prendere sulla fiducia.</>)}</div>
      </div>
    </motion.div>

    {/* Three toggle buttons */}
    <div style={{display:"flex",gap:"0.4rem",marginBottom:"0.8rem"}}>
      {Object.entries(meta).map(([key,{col,label}])=>(
        <motion.button key={key} whileHover={shape!==key?{y:-2}:{}} whileTap={{scale:0.97}}
          onClick={()=>pickShape(key)}
          style={{flex:1,padding:"0.6rem 0.3rem",border:"none",borderRadius:12,cursor:"pointer",
            background:shape===key?col:dark?"rgba(255,255,255,0.06)":"rgba(0,0,0,0.05)",
            color:TXT(shape===key?"#fff":pal.ink2, dark),
            fontFamily:"'Fraunces',serif",fontSize:"clamp(1rem, 4.2vw, 1.25rem)",fontWeight:shape===key?800:600,
            transition:"all 0.2s",lineHeight:1.25}}>
          {seenShape.has(key)&&shape!==key?"✓ ":""}{label}
        </motion.button>
      ))}
    </div>

    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.1}}
      style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",
        border:`2px solid ${sh.col}55`,
        boxShadow:dark?`0 6px 32px ${sh.col}22`:`0 6px 24px ${sh.col}14`,
        transition:"border-color 0.3s,box-shadow 0.3s"}}>

      {/* Formula header: always the live, plugged-in numbers */}
      <div style={{background:dark?"rgba(0,0,0,0.35)":"rgba(0,0,0,0.06)",
        padding:"0.8rem 1.2rem",borderBottom:`1px solid ${sh.col}33`,
        display:"flex",justifyContent:"space-between",alignItems:"center"}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
          color:TXT(sh.col, dark),textTransform:"uppercase",letterSpacing:"0.08em",fontWeight:800}}>{tr(<>
          Area right now
        </>, <>L'area adesso</>)}</div>
        {/* The live formula is the hero of this card. */}
        <motion.div key={sh.formula} initial={{opacity:0.3,scale:1.14}} animate={{opacity:1,scale:1}}
          transition={{type:"spring",stiffness:420,damping:18}}
          className="kaus-nowrap-wide"
          style={{fontFamily:"'DM Mono',monospace",fontSize:"clamp(1.03rem,4.7vw,1.7rem)",
            color:TXT(sh.col, dark),fontWeight:800,letterSpacing:"-0.01em"}}>{sh.formula}</motion.div>
      </div>

      {/* SVG */}
      <div style={{background:dark?"#0e0a12":"#f8f4ff"}}>
        <AnimatePresence mode="wait">
          <motion.div key={shape} initial={{opacity:0}} animate={{opacity:1}}
            exit={{opacity:0}} transition={{duration:0.25}}>

            {/* The dashed parallelogram around the triangle is the reason
                for the half, so it belongs in the description as the thing
                the triangle fills half of, not as a dashed line somebody
                drew. The caption below the frame says which lines are
                dashed; it cannot say what they mean. */}
            {shape==="triangle"&&<svg role="img" aria-label={tr(`A triangle on a horizontal base of ${baseU} units, with a dashed vertical height of ${heightU} units dropped from its apex to the base, meeting it at a right angle marked by a small square. A dashed parallelogram is drawn around it on the same base and the same height, and the triangle fills exactly half of it.`, `Un triangolo su una base orizzontale di ${baseU} unità, con un'altezza verticale tratteggiata di ${heightU} unità calata dal vertice alla base, che la incontra ad angolo retto segnato da un quadratino. Attorno è disegnato un parallelogramma tratteggiato sulla stessa base e con la stessa altezza, e il triangolo ne riempie esattamente la metà.`)}
              viewBox={`0 0 ${W} ${H}`} width="100%" style={{display:"block"}}>
              <polygon points={`${leftX},${baseY} ${rightX},${baseY} ${leftX+(rightX-leftX)*0.55},${apexY}`}
                fill={dark?"rgba(112,80,208,0.22)":"rgba(112,80,208,0.13)"} stroke="#7050d0" strokeWidth={2.5}/>
              <polygon points={`${leftX},${baseY} ${rightX},${baseY} ${rightX+(rightX-leftX)*0.55},${apexY} ${leftX+(rightX-leftX)*0.55},${apexY}`}
                fill="none" stroke="rgba(112,80,208,0.28)" strokeWidth={1.5} strokeDasharray="5,4"/>
              <line x1={leftX+(rightX-leftX)*0.55} y1={apexY} x2={leftX+(rightX-leftX)*0.55} y2={baseY}
                stroke="#7050d0" strokeWidth={1.5} strokeDasharray="5,4" opacity={0.7}/>
              <rect x={leftX+(rightX-leftX)*0.55} y={baseY-10} width={10} height={10} fill="none" stroke="#7050d0" strokeWidth={1.5}/>
              <text x={(leftX+rightX)/2} y={baseY+20} fontSize={18} fontFamily="DM Mono" fill="#7050d0" textAnchor="middle" fontWeight="bold"
                stroke={dark?"#0e0a12":"#f8f4ff"} strokeWidth={3} paintOrder="stroke">{tr(<>base = {baseU}</>, <>base = {baseU}</>)}</text>
              <text x={leftX+(rightX-leftX)*0.55+13} y={(apexY+baseY)/2} fontSize={18} fontFamily="DM Mono" fill="#7050d0" fontWeight="bold"
                stroke={dark?"#0e0a12":"#f8f4ff"} strokeWidth={3} paintOrder="stroke">h = {heightU}</text>
            </svg>}

            {/* The shear is a move, and a move needs a before and an after
                in one sentence: which wedge is shaded, where the empty notch
                waiting for it is, and what the shape becomes once it has
                travelled. Naming the right angle matters here too, because
                the height is the perpendicular one and not the leaning side. */}
            {shape==="parallelogram"&&<svg role="img" aria-label={tr(`A parallelogram leaning to the right on a horizontal base of ${baseU} units, with a dashed vertical height of ${heightU} units meeting the base at a right angle marked by a small square. The sloping wedge at the right end is shaded solid, and an empty dashed notch of the same shape waits at the left end: slide that one wedge across and the shape becomes a rectangle ${baseU} wide and ${heightU} tall, with nothing added and nothing lost.`, `Un parallelogramma inclinato verso destra su una base orizzontale di ${baseU} unità, con un'altezza verticale tratteggiata di ${heightU} unità che incontra la base ad angolo retto segnato da un quadratino. Il cuneo obliquo all'estremità destra è ombreggiato pieno, e una tacca tratteggiata vuota della stessa forma aspetta all'estremità sinistra: fai scorrere quel solo cuneo dall'altra parte e la figura diventa un rettangolo largo ${baseU} e alto ${heightU}, senza aggiungere né perdere niente.`)}
              viewBox={`0 0 ${W} ${H}`} width="100%" style={{display:"block"}}>
              <polygon points={`${leftX},${baseY} ${rightX},${baseY} ${rightX+(rightX-leftX)*0.35},${apexY} ${leftX+(rightX-leftX)*0.35},${apexY}`}
                fill={dark?"rgba(200,96,42,0.22)":"rgba(200,96,42,0.13)"} stroke={pal.warm} strokeWidth={2.5}/>
              {/* The overhang that IS part of the parallelogram is the one
                  on the right, and it slides LEFT into the notch, which is
                  drawn empty and dashed so the move has a visible
                  destination. A solidly shaded wedge drawn at the LEFT sits
                  on the far side of the leaning left edge, so it is not a
                  piece of the shape at all, and the shear does not work
                  that way round. */}
              <polygon points={`${leftX},${baseY} ${leftX+(rightX-leftX)*0.35},${apexY} ${leftX},${apexY}`}
                fill="none" stroke={pal.warm} strokeWidth={1.5} strokeDasharray="4,3" opacity={0.75}/>
              <polygon points={`${rightX},${baseY} ${rightX+(rightX-leftX)*0.35},${apexY} ${rightX},${apexY}`}
                fill={dark?"rgba(200,96,42,0.4)":"rgba(200,96,42,0.32)"} stroke={pal.warm} strokeWidth={1.5}/>
              <line x1={leftX+(rightX-leftX)*0.35} y1={apexY} x2={leftX+(rightX-leftX)*0.35} y2={baseY}
                stroke={pal.warm} strokeWidth={1.5} strokeDasharray="5,4" opacity={0.7}/>
              <rect x={leftX+(rightX-leftX)*0.35} y={baseY-10} width={10} height={10} fill="none" stroke={pal.warm} strokeWidth={1.5}/>
              <text x={(leftX+rightX)/2} y={baseY+20} fontSize={18} fontFamily="DM Mono" fill={TXT(pal.warm, dark)} textAnchor="middle" fontWeight="bold"
                stroke={dark?"#0e0a12":"#f8f4ff"} strokeWidth={3} paintOrder="stroke">{tr(<>base = {baseU}</>, <>base = {baseU}</>)}</text>
              <text x={leftX+(rightX-leftX)*0.35+13} y={(apexY+baseY)/2} fontSize={18} fontFamily="DM Mono" fill={TXT(pal.warm, dark)} fontWeight="bold"
                stroke={dark?"#0e0a12":"#f8f4ff"} strokeWidth={3} paintOrder="stroke">h = {heightU}</text>
            </svg>}

            {/* Two drawings in one frame, and the whole argument is that
                they are the same disc. A description that only named the
                circle would hide the right half of the picture, which is
                where πr² actually comes from, so the wedge count leads and
                how straight the strip has become is said rather than
                implied: that straightening IS the limit. */}
            {shape==="circle"&&<svg role="img" aria-label={tr(`On the left, a circle of radius ${rC} units with its radius marked by a dashed line, sliced into ${N} equal wedges like a cut pie. On the right, those same ${N} wedges laid in a row with every second one turned upside down so they interlock, making a strip as tall as the radius and half the rim long, ${N<=8?"with a coarsely toothed top and bottom":N<=16?"with a top and bottom that have begun to flatten":"with a top and bottom that now read as straight lines"}.`, `A sinistra, un cerchio di raggio ${rC} unità con il raggio segnato da una linea tratteggiata, tagliato in ${N} spicchi uguali come una torta. A destra, quegli stessi ${N} spicchi messi in fila, uno sì e uno no capovolto, così si incastrano, formando una striscia alta quanto il raggio e lunga metà del bordo, ${N<=8?"con il bordo sopra e sotto a denti grossi":N<=16?"con il bordo sopra e sotto che ha cominciato ad appiattirsi":"con il bordo sopra e sotto che ormai si legge come due rette"}.`)}
              viewBox={`0 0 ${CIRC_W} ${H}`} width="100%" style={{display:"block"}}>
              <circle cx={90} cy={105} r={R_disp}
                fill={dark?"rgba(192,48,80,0.15)":"rgba(192,48,80,0.1)"} stroke="#c03050" strokeWidth={2.5}/>
              <line x1={90} y1={105} x2={90+R_disp} y2={105} stroke="#c03050" strokeWidth={2} strokeDasharray="5,4" opacity={0.8}/>
              <text x={90+R_disp*0.30} y={97} fontSize={15} fontFamily="DM Mono" fill="#c03050" textAnchor="middle" fontWeight="bold"
                stroke={dark?"#0e0a12":"#f8f4ff"} strokeWidth={3} paintOrder="stroke">r={rC}</text>
              {Array.from({length:N},(_,i)=>{
                const ang=i*2*Math.PI/N
                return <line key={i} x1={90} y1={105} x2={90+R_disp*Math.cos(ang)} y2={105-R_disp*Math.sin(ang)}
                  stroke="#c03050" strokeWidth={1} opacity={0.22}/>
              })}
              {zigWedges.map((d,i)=>(
                <path key={i} d={d}
                  fill={dark?(i%2===0?"rgba(192,48,80,0.32)":"rgba(192,48,80,0.18)"):(i%2===0?"rgba(192,48,80,0.24)":"rgba(192,48,80,0.12)")}
                  stroke="#c03050" strokeWidth={0.75}/>
              ))}
            </svg>}
          </motion.div>
        </AnimatePresence>
        {/* The caption sits out here, below the drawing, where the line
            wraps at 1.05rem and cannot collide with anything inside the
            drawing. As a 13px <text> at y = H - 4 it is below the size
            anything a learner has to read is allowed to be, and the strings
            run roughly 460 user units wide inside a 300-wide viewBox, so
            they are sliced off at BOTH edges and, centred on the base, land
            on top of the base label. */}
        <div style={{padding:"0 1rem 0.7rem",marginTop:"-0.2rem",
          fontFamily:"'Fraunces',serif",fontSize:"1.12rem",
          lineHeight:1.55,color:pal.ink2,textAlign:"center"}}>
          {shape==="triangle"&&<>{tr(<>Dashed: the parallelogram this triangle sits inside.</>, <>Tratteggiato: il parallelogramma in cui sta questo triangolo.</>)}</>}
          {shape==="parallelogram"&&<>{tr(<>Solid wedge: the piece that moves. Dashed notch: where it lands.</>, <>Cuneo pieno: il pezzo che si sposta. Tacca tratteggiata: dove atterra.</>)}</>}
          {shape==="circle"&&<>{tr(<>Left and right are the same disc, in the same {N} pieces.</>, <>A sinistra e a destra c'è lo stesso cerchio, negli stessi {N} pezzi.</>)}</>}
        </div>
      </div>

      {/* Sliders: the picture and the formula both react live */}
      <div className="kaus-cardx" style={{padding:"0.85rem 1.2rem",
        background:dark?`${sh.col}0a`:`${sh.col}06`,
        borderTop:`1px solid ${sh.col}22`}}>
        {(shape==="triangle"||shape==="parallelogram")&&<>
          <div style={{display:"flex",justifyContent:"space-between",fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,color:TXT(sh.col, dark),marginBottom:"0.3rem"}}>
            {tr(<><span>base</span><span style={{fontWeight:800,fontSize:"1.3rem"}}>{baseU}</span></>, <><span>base</span><span style={{fontWeight:800,fontSize:"1.3rem"}}>{baseU}</span></>)}
          </div>
          <div style={{marginBottom:"0.7rem"}}>
            <DragGauge dark={dark} value={baseU} onChange={setBaseU} min={4} max={12} step={1} accent={sh.col}
              ariaLabel={tr("base of the shape, in units", "base della figura, in unità")} valueText={tr(`base ${baseU}`, `base ${baseU}`)}/>
          </div>
          <div style={{display:"flex",justifyContent:"space-between",fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,color:TXT(sh.col, dark),marginBottom:"0.3rem"}}>
            {tr(<><span>height</span><span style={{fontWeight:800,fontSize:"1.3rem"}}>{heightU}</span></>, <><span>altezza</span><span style={{fontWeight:800,fontSize:"1.3rem"}}>{heightU}</span></>)}
          </div>
          <DragGauge dark={dark} value={heightU} onChange={setHeightU} min={3} max={9} step={1} accent={sh.col}
            ariaLabel={tr("height of the shape, in units", "altezza della figura, in unità")} valueText={tr(`height ${heightU}`, `altezza ${heightU}`)}/>
          <div style={{marginTop:"0.7rem",fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.75}}>
            {shape==="triangle"
              ?<>{tr(<>Take a second copy of the triangle and turn it half a turn about the midpoint of one side: the two together close into the parallelogram exactly, with no overlap and no gap. So the triangle is half of it: 1/2 × {baseU} × {heightU} = <strong style={{color:TXT(sh.col, dark)}}>{fmt(triArea)}</strong>.</>, <>Prendi una seconda copia del triangolo e ruotala di mezzo giro attorno al punto medio di un lato: insieme si chiudono esattamente nel parallelogramma, senza sovrapposizioni e senza vuoti. Quindi il triangolo ne è la metà: 1/2 × {baseU} × {heightU} = <strong style={{color:TXT(sh.col, dark)}}>{fmt(triArea)}</strong>.</>)}</>
              /* The piece that is genuinely part of the parallelogram is
                 the overhang at the RIGHT, and it travels left. Saying the
                 cut-off triangle slides from the left edge to the right runs
                 the shear backwards, and the drawing above has to agree with
                 it. */
              :<>{tr(<>Lift the overhang off the right end and drop it into the notch at the left: nothing is added and nothing is lost, so the parallelogram and the rectangle share an area, {baseU} × {heightU} = <strong style={{color:TXT(sh.col, dark)}}>{fmt(parArea)}</strong>.</>, <>Stacca la sporgenza dall'estremità destra e lasciala cadere nella tacca a sinistra: non si aggiunge niente e non si perde niente, quindi il parallelogramma e il rettangolo hanno la stessa area, {baseU} × {heightU} = <strong style={{color:TXT(sh.col, dark)}}>{fmt(parArea)}</strong>.</>)}</>}
          </div>
        </>}
        {shape==="circle"&&<>
          <div style={{display:"flex",justifyContent:"space-between",fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,color:TXT(sh.col, dark),marginBottom:"0.3rem"}}>
            {tr(<><span>radius</span><span style={{fontWeight:800,fontSize:"1.3rem"}}>{rC}</span></>, <><span>raggio</span><span style={{fontWeight:800,fontSize:"1.3rem"}}>{rC}</span></>)}
          </div>
          <div style={{marginBottom:"0.7rem"}}>
            <DragGauge dark={dark} value={rC} onChange={setRC} min={3} max={9} step={1} accent={sh.col}
              ariaLabel={tr("radius of the circle, in units", "raggio del cerchio, in unità")} valueText={tr(`radius ${rC}`, `raggio ${rC}`)}/>
          </div>
          {/* The gate: the setting is dealt (eight wedges, already laid
              out), two separate questions are put, and only a commit
              unlocks the gauge. The first asks what the teeth do, which the
              gauge is about to settle in front of the learner; "shrink but
              always keep a visible sawtooth" is the staircase intuition and
              is a wrong answer worth having. The second is the one the
              derivation turns on, and it is deliberately NOT about the
              strip's width but about where the rim went: the wedges
              interlock, so the N bases add up to the whole rim while only
              the down-pointing half of them lies along the top. Asking how
              much of the 2πr ends up on the top edge is answerable straight
              off the picture, and 2πr ("no arc was thrown away") is exactly
              how people misremember it. */}
          <div style={{marginTop:"0.9rem",borderRadius:12,padding:"0.9rem 1.05rem",
            background:dark?`${sh.col}18`:`${sh.col}0c`,
            border:`2px solid ${sh.col}66`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
              letterSpacing:"0.13em",textTransform:"uppercase",color:TXT(sh.col, dark),marginBottom:"0.45rem"}}>{tr(<>
              Call both, then commit
            </>, <>Rispondi a entrambe, poi impegnati</>)}</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.72}}>{tr(<>
              The disc on the left is cut into <b style={{color:TXT(sh.col, dark),fontWeight:800}}>{WEDGES[1]}</b> wedges
              and dealt out on the right, alternating up and down. The strip it makes has a row of teeth
              along the top, and the gauge below can take the count to 48.
            </>, <>Il cerchio a sinistra è tagliato in <b style={{color:TXT(sh.col, dark),fontWeight:800}}>{WEDGES[1]}</b> spicchi e distribuito a destra, alternando su e giù. La striscia che forma ha una fila di denti lungo il bordo superiore, e il cursore qui sotto può portare il conto fino a 48.</>)}</div>
            {[
              {k:"teeth",val:teethCall,set:setTeethCall,
               q:<>{tr(<>As the count climbs, those teeth…</>, <>Man mano che il conto sale, quei denti…</>)}</>,
               opts:dealTeeth.map(o=>[["gone",tr("get too fine to see, and the outline tightens to a rectangle", "diventano troppo fini per vederli, e il contorno si stringe in un rettangolo")],
                     ["saw",tr("shrink, but the outline keeps a visible sawtooth however far you go", "si rimpiccioliscono, ma il contorno tiene una seghettatura visibile per quanto lontano tu vada")],
                     ["same",tr("stay the same size, and you simply get more of them", "restano della stessa misura, e semplicemente ne hai di più")]][o])},
              {k:"rim",val:rimCall,set:setRimCall,
               q:<>{tr(<>And of the whole rim, all <b style={{color:TXT(sh.col, dark),fontWeight:800}}>2πr</b> of it,
                 the part left lying along the <b style={{color:TXT(sh.col, dark),fontWeight:800}}>top</b> edge is…</>, <>E di tutto il bordo, tutti i suoi <b style={{color:TXT(sh.col, dark),fontWeight:800}}>2πr</b>, la parte che resta lungo il bordo <b style={{color:TXT(sh.col, dark),fontWeight:800}}>superiore</b> è…</>)}</>,
               opts:dealRim.map(o=>[["half",tr("πr, half of it", "πr, la metà")],
                     ["whole",tr("2πr, all of it, since no arc was thrown away", "2πr, tutto, visto che nessun arco è stato buttato")],
                     ["less",tr("less and less, because the teeth eat into it", "sempre meno, perché i denti se lo mangiano")]][o])},
            ].map(({k,val,set,opts,q})=>(
              <div key={k} style={{marginTop:"0.75rem"}}>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:800,
                  color:pal.ink,lineHeight:1.6,marginBottom:"0.45rem"}}>{q}</div>
                <div style={{display:"flex",flexDirection:"column",gap:"0.4rem"}}>
                  {opts.map(([key,label])=>(
                    <motion.button key={key} whileHover={wedgeCall?{}:{x:3}} whileTap={{scale:0.98}}
                      onClick={()=>{if(!wedgeCall)set(key)}}
                      style={{textAlign:"left",padding:"0.55rem 0.8rem",borderRadius:12,
                        cursor:wedgeCall?"default":"pointer",
                        border:`2px solid ${val===key?sh.col:`${sh.col}55`}`,
                        background:val===key?sh.col:"transparent",
                        color:TXT(val===key?"#fff":sh.col, dark),
                        opacity:val&&val!==key?0.45:1,
                        fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,lineHeight:1.45}}>
                      {label}
                    </motion.button>
                  ))}
                </div>
              </div>
            ))}
            {!wedgeCall&&<motion.button whileHover={teethCall&&rimCall?{y:-2}:{}} whileTap={{scale:0.97}}
              onClick={()=>{if(teethCall&&rimCall){setWedgeCall(true);playSound(rimCall==="half"?"correct":"wrong")}}}
              disabled={!(teethCall&&rimCall)}
              style={{width:"100%",marginTop:"0.8rem",padding:"0.65rem",borderRadius:12,
                border:"none",cursor:teethCall&&rimCall?"pointer":"default",
                background:teethCall&&rimCall?sh.col:(dark?"rgba(255,255,255,0.07)":"rgba(0,0,0,0.06)"),
                color:TXT(teethCall&&rimCall?"#fff":pal.ink2, dark),
                fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:800}}>
              {teethCall&&rimCall?tr("Commit to it", "Impegnati"):tr("Answer both to unlock the gauge", "Rispondi a entrambe per sbloccare il cursore")}
            </motion.button>}
            {wedgeCall&&<motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
              style={{marginTop:"0.75rem",paddingTop:"0.7rem",borderTop:`1.5px solid ${sh.col}55`,
                fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.72}}>
              {teethCall==="gone"
                ?<>{tr(<>The teeth do go, and you said so. Each wedge is narrower at a higher count while the
                  notch beside it narrows too, so there is nothing left of the sawtooth to see.</>, <>I denti spariscono davvero, e l'avevi detto. Ogni spicchio è più stretto con un conto più alto, e anche la tacca accanto si stringe, quindi della seghettatura non resta niente da vedere.</>)}</>
                :teethCall==="saw"
                ?<>{tr(<>The sawtooth does not survive. Each wedge is narrower at a higher count and the notch
                  beside it narrows with it, so by 48 there is nothing left of it to see.</>, <>La seghettatura non sopravvive. Ogni spicchio è più stretto con un conto più alto e la tacca accanto si stringe con lui, quindi a 48 non ne resta niente da vedere.</>)}</>
                :<>{tr(<>They do not stay put. The rim is being split into more pieces, not bigger ones, so every
                  wedge is narrower than the last and by 48 the sawtooth is gone.</>, <>Non restano uguali. Il bordo viene diviso in più pezzi, non in pezzi più grandi, quindi ogni spicchio è più stretto del precedente e a 48 la seghettatura è sparita.</>)}</>}
              {tr(<><span style={{display:"block",marginTop:"0.5rem"}}>
                {rimCall==="half"
                  ?<>And you had the second one too. No arc is thrown away, which is what makes 2πr tempting,
                    but alternating deals every second arc to the bottom, so the top is left holding exactly{" "}
                    <b style={{color:TXT(sh.col, dark),fontWeight:800}}>half</b> of the rim.</>
                  :rimCall==="whole"
                  ?<>The rim does survive whole, which is the tempting part, but it does not survive on one
                    side. Alternating deals every second arc to the bottom, so the top is left holding{" "}
                    <b style={{color:TXT(sh.col, dark),fontWeight:800}}>πr</b>, not 2πr.</>
                  :<>The teeth take nothing. Cutting finer splits the same rim into more pieces without
                    spending any of it, and alternating then deals half of it down to the bottom, so the top
                    holds <b style={{color:TXT(sh.col, dark),fontWeight:800}}>πr</b> at every count.</>}
              </span>
              <span style={{display:"block",marginTop:"0.4rem",color:pal.ink2}}>
                The gauge is unlocked. Take it to 48 and watch the teeth go.
              </span></>, <><span style={{display:"block",marginTop:"0.5rem"}}>{rimCall==="half"
                  ?<>E avevi preso anche la seconda. Nessun arco viene buttato, ed è questo che rende 2πr allettante, ma alternando un arco sì e uno no finisce in basso, quindi in alto ne resta esattamente <b style={{color:TXT(sh.col, dark),fontWeight:800}}>metà</b> del bordo.</>
                  :rimCall==="whole"
                  ?<>Il bordo sopravvive intero, ed è questa la parte allettante, ma non sopravvive tutto da un lato. Alternando un arco sì e uno no finisce in basso, quindi in alto restano <b style={{color:TXT(sh.col, dark),fontWeight:800}}>πr</b>, non 2πr.</>
                  :<>I denti non tolgono niente. Tagliare più fine divide lo stesso bordo in più pezzi senza spenderne nulla, e poi alternando metà finisce in basso, quindi in alto ci sono <b style={{color:TXT(sh.col, dark),fontWeight:800}}>πr</b> a ogni conto.</>}</span><span style={{display:"block",marginTop:"0.4rem",color:pal.ink2}}>Il cursore è sbloccato. Portalo a 48 e guarda i denti sparire.</span></>)}
            </motion.div>}
          </div>
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"baseline",
            fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,color:TXT(sh.col, dark),margin:"0.85rem 0 0.3rem"}}>
            {tr(<><span>number of wedges</span>
            <span style={{fontWeight:800,fontSize:"1.3rem"}}>
              {wedgeCall?N:<span style={{fontSize:"0.93rem",letterSpacing:"0.06em",color:pal.ink2}}>🔒 locked</span>}
            </span></>, <><span>numero di spicchi</span><span style={{fontWeight:800,fontSize:"1.3rem"}}>{wedgeCall?N:<span style={{fontSize:"0.93rem",letterSpacing:"0.06em",color:pal.ink2}}>🔒 bloccato</span>}</span></>)}
          </div>
          <DragGauge dark={dark} value={wedgeIdx} onChange={setWedgeIdx} min={0} max={WEDGES.length-1} step={1}
            ariaLabel={tr("how many wedges the disc is cut into", "in quanti spicchi è tagliato il cerchio")} valueText={wedgeCall ? `${WEDGES[wedgeIdx]} wedges` : tr("locked until you commit to a call", "bloccato finché non ti impegni con una risposta")}
            accent={sh.col} disabled={!wedgeCall}/>
          {/* This text waits for the commit above, because the sentence it
              would otherwise open with ("alternating puts half the arc
              along the top") is the answer to the second question being
              asked. What is left for it is the one step neither call
              settles, and it is a step rather than a restatement: πr of rim
              along the top is a length, and a length is only an area once
              the depth under it is known. That depth is the one number on
              this tab that never moves, and the multiplication that
              actually produces πr² is stated here. */}
          {wedgeCall&&<motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}>
            <div style={{marginTop:"0.7rem",fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.75}}>{tr(<>
              At <b style={{color:TXT(sh.col, dark),fontWeight:800}}>{N}</b> wedges the top edge is{" "}</>, <>Con <b style={{color:TXT(sh.col, dark),fontWeight:800}}>{N}</b> spicchi il bordo superiore è{" "}</>)}
              {N>=32?tr("as good as straight.", "praticamente dritto."):tr("still visibly toothed, so push the count further.", "ancora visibilmente dentellato, quindi spingi il conto più in là.")}{tr(<> So take
              the <b style={{color:TXT(sh.col, dark),fontWeight:800}}>πr</b> of rim lying along it as the long side.
              For the short one, go back to a single wedge: it reaches from the rim to the centre, and no
              amount of cutting shortens that, so the strip stands{" "}
              <b style={{color:TXT(sh.col, dark),fontWeight:800}}>r</b> tall at every count.
            </>, <> Quindi prendi come lato lungo i <b style={{color:TXT(sh.col, dark),fontWeight:800}}>πr</b> di bordo che ci stanno sopra. Per quello corto, torna a un solo spicchio: va dal bordo al centro, e nessun taglio lo accorcia, quindi la striscia è alta <b style={{color:TXT(sh.col, dark),fontWeight:800}}>r</b> a ogni conto.</>)}</div>
            <div style={{marginTop:"0.55rem",padding:"0.6rem 0.85rem",borderRadius:12,
              borderLeft:`5px solid ${sh.col}`,background:dark?`${sh.col}1a`:`${sh.col}0d`,
              fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:800,color:TXT(sh.col, dark)}}>
              πr × r = πr² = π × {rC}² ≈ {fmt(circArea)}
            </div>
            <div style={{marginTop:"0.5rem",fontSize:"1.2rem",color:pal.ink,lineHeight:1.7}}>{tr(<>
              Nothing was cut away or added, so the area never left{" "}
              <b style={{color:TXT(sh.col, dark),fontWeight:800}}>{fmt(circArea)}</b> at any wedge count. That is the
              formula, arrived at by rearranging rather than by being told.
            </>, <>Non è stato tolto né aggiunto niente, quindi l'area non si è mai mossa da <b style={{color:TXT(sh.col, dark),fontWeight:800}}>{fmt(circArea)}</b> per nessun numero di spicchi. Questa è la formula, raggiunta ricomponendo invece che sentendosela dire.</>)}</div>
          </motion.div>}
        </>}
      </div>
    </motion.div>

    {/* Flavour `trap`: both of the standard slips are on the option list
        as finished answers. 84 is the triangle with its half dropped, and
        the "circle wins" line is what you get if you never square the
        radius.

        The question needs both the triangle's half and πr², and πr² is built
        on the circle tab alone. Asked before that tab is opened, the option
        list is where the reader first meets the formula. */}
    {/* This card used to call the circle tab "the one that has not been
        opened", which is false before anything is tapped: only Triangle is
        open then, so Parallelogram is just as shut. It also described the
        wedge rearrangement, which is the one thing the circle tab exists to
        show. It now says only what the tab is needed FOR. */}
    {!seenShape.has("circle")&&<div style={{padding:"0.85rem 1rem",borderRadius:12,marginBottom:"0.9rem",
      background:dark?"rgba(192,48,80,0.1)":"rgba(192,48,80,0.08)",
      border:`1.5px dashed ${"#c03050"}66`,
      fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.7}}>{tr(<>
      This question needs a circle’s area as well as a triangle’s. Open the Circle tab above
      and it appears.
    </>, <>Questa domanda richiede l'area di un cerchio oltre a quella di un triangolo. Apri la scheda Cerchio qui sopra e compare.</>)}</div>}
    {seenShape.has("circle")&&<MCQ dark={dark} topic={tr("Two formulas, one comparison", "Due formule, un confronto")} accent={"#7050d0"}
      flavour="trap"
      // The tip names the shape of the decision and does none of the work.
      // Saying the triangle carries a half and the circle squares its radius
      // before π touches it hands over both of the things the question is
      // testing, before the options have been read.
      coachTip={tr("One of them multiplies two lengths. The other squares one before π arrives. Work each one out whole before you compare them.", "Una moltiplica due lunghezze. L'altra ne eleva una al quadrato prima che arrivi π. Calcolale per intero prima di confrontarle.")}
      /* Two faults the prompt and the options have to stay clear of.
         Colour: each number wears the colour of the shape it belongs to,
         which is the only distinction the question is asking about. On this
         slide violet is the TRIANGLE tab and red is the circle, so tinting
         the circle's radius violet puts the triangle's colour on the
         circle's number and leaves the triangle's own numbers in colours
         that mean nothing here.
         Option balance: the correct option is one clause, the length of its
         neighbours. Three sentences with both sums worked and the verdict
         stated, against a three-word distractor, picks itself. Both sums are
         in the ExFacts. */
      q={<>{tr(<>A triangle has base <b style={{color:TXT("#7050d0", dark),fontWeight:800}}>12</b> and height{" "}
        <b style={{color:TXT("#7050d0", dark),fontWeight:800}}>7</b>. A circle has radius{" "}
        <b style={{color:TXT("#c03050", dark),fontWeight:800}}>3</b>. One line below gets the verdict{" "}
        <b style={{color:pal.ink,fontWeight:800}}>and the arithmetic</b> right. Which?</>, <>Un triangolo ha base <b style={{color:TXT("#7050d0", dark),fontWeight:800}}>12</b> e altezza <b style={{color:TXT("#7050d0", dark),fontWeight:800}}>7</b>. Un cerchio ha raggio <b style={{color:TXT("#c03050", dark),fontWeight:800}}>3</b>. Una sola riga qui sotto ha giusti il verdetto <b style={{color:pal.ink,fontWeight:800}}>e i conti</b>. Quale?</>)}</>}
      options={[
        tr("Triangle: 1/2×12×7=42, above π×9≈28.3", "Triangolo: 1/2×12×7=42, sopra π×9≈28,3"),
        tr("Circle: π×9≈28.3, and that beats the triangle", "Cerchio: π×9≈28,3, e batte il triangolo"),
        tr("They are equal", "Sono uguali"),
        "Triangle: 1/2×12×7=84 > 28.3",
      ]}
      wrongNotes={[
        null,
        tr("The circle is right at 28.3. The triangle comes to 42, so it is the triangle that wins.", "Il cerchio è giusto a 28,3. Il triangolo fa 42, quindi è il triangolo a vincere."),
        tr("They are not equal: 42 against 28.3. Work both out before comparing, half of 12 × 7 and π times 3 squared.", "Non sono uguali: 42 contro 28,3. Calcolali entrambi prima di confrontarli, metà di 12 × 7 e π per 3 al quadrato."),
        tr("The verdict is right and the arithmetic is not. 12 × 7 is 84, and the half still has to be taken, which leaves 42.", "Il verdetto è giusto e i conti no. 12 × 7 fa 84, e va ancora presa la metà, il che lascia 42."),
      ]}
      correct={0}
      explanation={<>
        <ExFacts dark={dark} accent={"#7050d0"} items={[
          { term:"1/2 × 12 × 7 = 42", read:tr("is the triangle, and it wins, the half being there because a triangle is half a parallelogram.", "è il triangolo, e vince, con la metà che c'è perché un triangolo è mezzo parallelogramma.") },
          { term:"π × 3² ≈ 28.3", read:tr("is the circle, and it loses, the radius being squared before π ever touches it.", "è il cerchio, e perde, con il raggio elevato al quadrato prima che π lo tocchi.") },
        ]}/>
        <ExNote dark={dark} accent={"#7050d0"} label={tr("Both slips are real", "Entrambi gli scivoloni sono reali")}>{tr(<>
          Drop the triangle’s half and you get <strong>84</strong>, which is sitting on the list waiting for you.
          Leave the circle’s radius unsquared and π × 3 gives roughly <strong>9.4</strong> instead of 28.3.
          Those are the two ways these formulas actually get misremembered.
        </>, <>Dimentica la metà del triangolo e ottieni <strong>84</strong>, che è lì nella lista ad aspettarti. Lascia il raggio del cerchio senza quadrato e π × 3 dà circa <strong>9,4</strong> invece di 28,3. Sono i due modi in cui queste formule vengono davvero ricordate male.</>)}</ExNote>
      </>}
      takeaway={<>{tr(<>The one half and the squaring are the two places these formulas are misremembered, and each has a reason: the half is the second triangle, the square is the second dimension.</>, <>La metà e il quadrato sono i due punti in cui queste formule si ricordano male, e ognuno ha una ragione: la metà è il secondo triangolo, il quadrato è la seconda dimensione.</>)}</>}
      hint={tr("Write both formulas out before a single number goes in. There are only two places these two ever break: the triangle’s half, and whether π meets the radius before or after the squaring.", "Scrivi entrambe le formule prima di metterci un solo numero. Ci sono solo due punti in cui queste due si rompono: la metà del triangolo, e se π incontra il raggio prima o dopo il quadrato.")}
      onAnswer={v=>{if(v){pi.clearWrong();setAns(true)}else{pi.bumpWrong(tr("The 84 line dropped the half, which is there because a triangle is half its parallelogram. Work out ½ × 12 × 7 on its own, then π × 3², and compare only at the end.", "La riga dell'84 ha perso la metà, che c'è perché un triangolo è metà del suo parallelogramma. Calcola ½ × 12 × 7 da solo, poi π × 3², e confronta solo alla fine."))}}}
    />}
    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.11)",
        border:`1.5px solid ${pal.sage}`,fontSize:"1.3rem",color:pal.ink,lineHeight:1.8}}>{tr(<>
        Every area formula is a rearrangement proof in disguise. Know why, and there is nothing left to memorise.
      </>, <>Ogni formula dell'area è una dimostrazione per ricomposizione travestita. Sappi il perché, e non resta niente da imparare a memoria.</>)}</div>
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label={tr("triangle: bh/2 · parallelogram: bh · circle: πr²", "triangolo: bh/2 · parallelogramma: bh · cerchio: πr²")}/>
      <Next dark={dark} onClick={next} label={tr("Where 2,300 years of this is running →", "Dove sta girando tutto questo da 2300 anni →")}/>
    </motion.div>}
  </>
}

// ── S8: Applications, guess the concept then flip to check ────────────────────
// Each card opens as a question, not an answer: which Euclidean idea is
// doing the work gets picked before the explanation ever appears.
function Eucl_S8({next,dark}){
  const tally = useSlideTallies()
  const pal=P(dark)
  const[ans,setAns]=useState(null)
  const ok=ans
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",7000)},[])

  const CARDS=[
    {col:pal.warm,icon:"🏛️",title:tr("Architecture and engineering", "Architettura e ingegneria"),
     // FIVE RENDERED LINES OF FLAT PROSE AT PHONE WIDTH, one over the rule 5
     // and 6 ceiling, and a prompt cannot buy relief with emphasis without
     // pointing at its own answer (the documented exception). So it loses the
     // words it can spare instead: "cranes" and the repeated "triangles" are
     // both carried by the card that opens underneath.
     teaser:tr("Pin a frame at the corners and a triangle holds while a square folds. Why are trusses full of them?", "Fissa un telaio negli angoli e un triangolo tiene mentre un quadrato si piega. Perché le travature reticolari ne sono piene?"),
     // The first choice is as short as its two rivals, so the guess cannot
     // be made on length alone. The reason the shape cannot flex is the body
     // text that follows the pick, in full.
     choices:[tr("SSS congruence", "Congruenza LLL"),tr("Inscribed angle theorem", "Teorema dell'angolo alla circonferenza"),tr("The parallel postulate", "Il postulato delle parallele")],
     correct:0,
     principle:tr("SSS congruence", "Congruenza LLL"),
     body:<>{tr(<>Fix three side lengths and there is <b style={{fontWeight:800}}>exactly one</b> triangle they can form.
       A hinged square has a second shape available to it, the rhombus, so it flexes. A triangle has
       <b style={{fontWeight:800}}> no second shape</b> to flex into, so it can only deform by breaking a side.
       That is why every truss, geodesic dome and bridge lattice is built from triangles rather than squares.</>, <>Fissa le lunghezze di tre lati e c'è <b style={{fontWeight:800}}>esattamente un</b> triangolo che possono formare. Un quadrato snodato ha a disposizione una seconda forma, il rombo, quindi si piega. Un triangolo non ha<b style={{fontWeight:800}}> nessuna seconda forma</b> in cui piegarsi, quindi può deformarsi solo rompendo un lato. Ecco perché ogni travatura, cupola geodetica e reticolo di ponte è costruito con triangoli invece che con quadrati.</>)}</>},
    {col:pal.sage,icon:"🖥️",title:tr("Computer graphics and games", "Computer grafica e videogiochi"),
     teaser:tr("A GPU has to decide how far apart two points are, billions of times a second. What’s it actually computing?", "Una GPU deve decidere quanto distano due punti, miliardi di volte al secondo. Che cosa sta calcolando davvero?"),
     choices:[tr("Pythagorean distance", "Distanza pitagorica"),tr("Central angle theorem", "Teorema dell'angolo al centro"),tr("Ruler-and-compass construction", "Costruzione con riga e compasso")],
     correct:0,
     principle:tr("Pythagorean distance", "Distanza pitagorica"),
     body:<>{tr(<>Straight-line distance on screen is <b style={{fontWeight:800}}>√(Δx² + Δy²)</b>, which is Pythagoras
       running billions of times per frame. The same slide’s worth of geometry does two more jobs up there:
       <b style={{fontWeight:800}}> similar triangles</b> give perspective, which is why distant things look
       smaller, and the angle between two directions drives every lighting calculation.</>, <>La distanza in linea retta sullo schermo è <b style={{fontWeight:800}}>√(Δx² + Δy²)</b>, cioè Pitagora che gira miliardi di volte per fotogramma. La geometria di questa stessa slide fa altri due lavori lassù:<b style={{fontWeight:800}}> i triangoli simili</b> danno la prospettiva, ed è per questo che le cose lontane sembrano più piccole, e l'angolo tra due direzioni guida ogni calcolo dell'illuminazione.</>)}</>},
    {col:"#7050d0",icon:"🗺️",title:tr("Navigation and GPS", "Navigazione e GPS"),
     teaser:tr("A surveyor needs the width of a river without ever crossing it. What’s the trick?", "Un topografo ha bisogno della larghezza di un fiume senza mai attraversarlo. Qual è il trucco?"),
     choices:[tr("Triangulation from two known points", "Triangolazione da due punti noti"),tr("Circle inscribed angle", "Angolo alla circonferenza"),tr("Area formulas", "Formule dell'area")],
     correct:0,
     principle:tr("Triangulation from a known baseline", "Triangolazione da una base nota"),
     body:<>{tr(<>Measure the angles from two points on your own bank to a landmark on the far one. A baseline plus
       <b style={{fontWeight:800}}> two angles</b> pins the triangle down completely, so every remaining distance
       follows without crossing anything. The reason it works is that angles are measurable
       <b style={{fontWeight:800}}> across a gap</b> and lengths are not. GPS satellites and ancient star
       navigators are both running this one idea.</>, <>Misura gli angoli da due punti sulla tua riva verso un punto di riferimento sull'altra. Una base più<b style={{fontWeight:800}}> due angoli</b> fissano il triangolo del tutto, quindi ogni distanza che resta segue senza attraversare niente. Funziona perché gli angoli si possono misurare<b style={{fontWeight:800}}> attraverso un vuoto</b> e le lunghezze no. I satelliti GPS e gli antichi navigatori che seguivano le stelle usano entrambi quest'unica idea.</>)}</>},
    {col:"#c04000",icon:"🎨",title:tr("Art and Islamic geometric patterns", "Arte e motivi geometrici islamici"),
     teaser:tr("The intricate star patterns tiling the Alhambra’s walls were drawn with only two tools. Which construction is their hidden grid?", "Gli intricati motivi a stella che ricoprono le pareti dell'Alhambra furono disegnati con due soli strumenti. Quale costruzione è la loro griglia nascosta?"),
     choices:[tr("Equilateral triangles and regular hexagons", "Triangoli equilateri ed esagoni regolari"),tr("Freehand curves", "Curve a mano libera"),tr("Random tiling, no underlying rule", "Tassellatura casuale, senza nessuna regola sotto")],
     correct:0,
     principle:tr("Ruler-and-compass symmetry", "Simmetria con riga e compasso"),
     body:(dark)=><ExBeats dark={dark} accent={"#c04000"} beats={[
       {k:tr("Three moves, every pattern", "Tre mosse, ogni motivo"), read:<>{tr(<>They all grow from the same ruler-and-compass
         moves you used earlier: equilateral triangles, regular hexagons, bisected angles.</>, <>Nascono tutti dalle stesse mosse di riga e compasso che hai usato prima: triangoli equilateri, esagoni regolari, angoli bisecati.</>)}</>},
       {k:tr("And there are only seventeen", "E ce ne sono solo diciassette"), read:<>{tr(<>Centuries afterwards, mathematicians proved
         there are exactly <b style={{fontWeight:800}}>17</b> ways a pattern can repeat
         symmetrically across a plane, and the Alhambra’s craftsmen had already found around{" "}
         <b style={{fontWeight:800}}>thirteen</b> of them, by eye and by compass alone.</>, <>Secoli dopo, i matematici dimostrarono che ci sono esattamente <b style={{fontWeight:800}}>17</b> modi in cui un motivo può ripetersi simmetricamente su un piano, e gli artigiani dell'Alhambra ne avevano già trovati circa <b style={{fontWeight:800}}>tredici</b>, a occhio e solo con il compasso.</>)}</>},
     ]}/>},
  ]

  const[revealed,setRevealed]=useState([false,false,false,false])
  // One deal per card, built once. All four cards were written with their
  // right choice first, so in source order the answer is the top row four
  // times running. `pick(i, ci)` takes the index in the card's own `choices`
  // array, so the deal moves the position on screen and nothing else.
  const [cardDeals] = useState(() => CARDS.map(c => {
    const idx = c.choices.map((_,i)=>i)
    for (let i=idx.length-1; i>0; i--) { const j=Math.floor(Math.random()*(i+1)); [idx[i],idx[j]]=[idx[j],idx[i]] }
    return idx
  }))
  const[guess,setGuess]=useState([null,null,null,null])
  const[reactions,setReactions]=useState(["","","",""])
  const guessCorrectRef=useRef(-1)
  const guessWrongRef=useRef(-1)

  function pick(i,choiceIdx){
    if(revealed[i])return
    const right=choiceIdx===CARDS[i].correct
    // `final`: pick() returns early once the card is revealed, so this
    // attempt cannot be taken again.
    tally.mark("card"+i, right, true)
    // `randomVariant` advances the anti-repeat ref, so calling it INSIDE
    // the updater makes it a side effect of rendering: React invokes an
    // updater twice under StrictMode, which walks the ref two places at once
    // and quietly defeats the "never twice in a row" guarantee the shared
    // refs exist for. Roll the line first, then hand the finished string in.
    const line=right?randomVariant(tr(CORRECT_LINES, CORRECT_LINES_IT),guessCorrectRef):randomVariant(tr(EUCL_WRONG_LINES, EUCL_WRONG_LINES_IT),guessWrongRef)
    setGuess(prev=>prev.map((v,k)=>k===i?choiceIdx:v))
    setRevealed(prev=>prev.map((v,k)=>k===i?true:v))
    setReactions(prev=>prev.map((v,k)=>k===i?line:v))
    playSound(right?"correct":"wrong")
  }


  // Pi watched this question in silence before. A miss now brings a real
  // hand on the first attempt, because a second blind guess teaches nothing.
  const pi = useCoachCompanion({ dark, wrongThreshold: 1 })

  return <>
    <CoachTakeover {...pi.takeoverProps}/>
    <SlideIntro dark={dark} beats={[
      { mood:"thinking", eyebrow:"Coach Pi",
        // This beat used to say "still quietly running your GPS and every GPU
        // on the planet", three lines above a headline that already says
        // "2,300 years old. Still everywhere." and two cards above the ones
        // that EXPLAIN what GPS borrows. It repeated the headline, spoiled
        // the cards, and named two products without saying what either of
        // them takes from Euclid. A beat that gives the answer away before
        // the guess is a beat working against its own slide.
        text:tr("Guess before you open each one. Told the answer first, the best of these is just a paragraph.", "Indovina prima di aprire ciascuna. Se ti dicono prima la risposta, la migliore di queste è solo un paragrafo.") },
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={pal.sand}>{tr(<>Euclidean Geometry in the World</>, <>La geometria euclidea nel mondo</>)}</SlideEyebrow>
      <div style={{borderLeft:`5px solid ${pal.sand}`,paddingLeft:"1.2rem",marginBottom:"1.1rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.82rem",fontWeight:800,
          color:pal.ink,lineHeight:1.22,letterSpacing:"-0.015em",marginBottom:"0.6rem"}}>{tr(<>
          2,300 years old.<br/>
          <span style={{color:TXT(pal.sand, dark)}}>Still everywhere.</span></>, <>Ha 2300 anni.<br/><span style={{color:TXT(pal.sand, dark)}}>Ed è ancora ovunque.</span></>)}
        </div>
        {/* The guess-first mechanic is worth one short line, not a
            paragraph explaining the interface. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.8}}>{tr(<>
          Four real problems. Call which Euclidean idea is doing the work before the
          card gives it away.
        </>, <>Quattro problemi reali. Di' quale idea euclidea sta facendo il lavoro prima che la scheda lo sveli.</>)}</div>
      </div>
    </motion.div>

    <div style={{display:"flex",flexDirection:"column",gap:"0.8rem",marginBottom:"1rem"}}>
      {CARDS.map(({col,icon,title,teaser,choices,correct,body,principle},i)=>(
        <motion.div key={i}
          initial={{opacity:0,x:-10}} animate={{opacity:1,x:0}}
          transition={{delay:0.07*i}}
          style={{borderRadius:12,overflow:"hidden",
            border:`2px solid ${col}44`,
            boxShadow:dark?`0 4px 20px ${col}18`:`0 3px 14px ${col}0e`}}>
          <div style={{padding:"0.7rem 1.1rem",
            background:dark?`${col}14`:`${col}09`,
            borderBottom:`1px solid ${col}33`,
            display:"flex",gap:"0.8rem",alignItems:"center"}}>
            <span style={{fontSize:"1.3rem"}}>{icon}</span>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
              color:TXT(col, dark),fontWeight:800,lineHeight:1.25}}>{title}</div>
          </div>
          <div style={{padding:"0.75rem 1.1rem",
            background:dark?"rgba(0,0,0,0.05)":"transparent"}}>
            {/* The card used to swap its question out for its answer, which
                took the problem statement and the option the reader had just
                chosen off the screen, leaving an explanation of a problem no
                longer in front of them. The teaser and the three options
                stay; the chosen one is filled, the right one is ringed, and
                the answer arrives underneath. */}
            <div>
                  <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:600,
                    color:pal.ink,lineHeight:1.65,marginBottom:"0.65rem"}}>{teaser}</div>
                  <div style={{display:"flex",flexDirection:"column",gap:"0.4rem"}}>
                    {(cardDeals[i]||[]).map(ci=>{
                      const chosen=guess[i]===ci, right=revealed[i]&&ci===correct
                      return <motion.button key={ci} whileHover={revealed[i]?{}:{x:3}} whileTap={{scale:0.98}}
                        onClick={()=>{if(!revealed[i])pick(i,ci)}}
                        style={{textAlign:"left",padding:"0.55rem 0.8rem",borderRadius:6,
                          border:`${right||chosen?2:1.5}px solid ${right?pal.sage:chosen?col:`${col}44`}`,
                          background:chosen?(dark?`${col}26`:`${col}14`):"none",
                          cursor:revealed[i]?"default":"pointer",
                          opacity:revealed[i]&&!chosen&&!right?0.5:1,
                          fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
                          color:TXT(right?pal.sage:col, dark),fontWeight:700}}>
                        {right?"✓ ":chosen?"✗ ":""}{choices[ci]}
                      </motion.button>
                    })}
                  </div>
              {revealed[i]&&<motion.div key="a" initial={{opacity:0,y:4}} animate={{opacity:1,y:0}} transition={{duration:0.25}}
                style={{marginTop:"0.7rem"}}>
                  <div style={{marginBottom:"0.5rem"}}>
                    <Coach mood={guess[i]===correct?"correct":"wrong"} message={reactions[i]||(guess[i]===correct?tr("You had it", "Ci avevi preso"):tr("Not quite", "Non proprio"))} size={36} showBubble={true} autoSpeak dark={dark}/>
                  </div>
                  <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
                    color:pal.ink,lineHeight:1.8}}>{typeof body==="function"?body(dark):body}</div>
                  {/* The named result doing the work, set apart so it is
                      the thing that survives the anecdote. */}
                  {principle&&(
                    <div style={{marginTop:"0.75rem",padding:"0.6rem 0.85rem",borderRadius:12,
                      borderLeft:`5px solid ${col}`,background:dark?`${col}18`:`${col}0d`}}>
                      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
                        letterSpacing:"0.1em",textTransform:"uppercase",color:TXT(col, dark),marginBottom:"0.2rem"}}>{tr(<>
                        The result doing the work
                      </>, <>Il risultato che fa il lavoro</>)}</div>
                      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,
                        color:pal.ink,lineHeight:1.5}}>{principle}</div>
                    </div>
                  )}
                </motion.div>}
            </div>
          </div>
        </motion.div>
      ))}
    </div>

    {/* Flavour `last`: the final question of the Learn path. It starts where
        the river card stops, so it cannot be on screen while that card is
        still an open question: its own first clause says the surveyor
        triangulated from a baseline and two angles, which is the river card's
        answer, and Pi's bridge claims the card has already named the theorem.
        Both are true the moment the river card has been called, and neither is
        true before, so the question waits for that call. */}
    {!revealed[2]&&<div style={{padding:"0.85rem 1rem",borderRadius:12,marginBottom:"0.9rem",
      background:dark?"rgba(112,80,208,0.12)":"rgba(112,80,208,0.08)",
      border:`1.5px dashed ${"#7050d0"}66`,
      fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.7}}>{tr(<>
      One question closes this chapter, and it picks up where the river card leaves off. Make the
      call on the river card above and it will appear here.
    </>, <>Una domanda chiude questo capitolo, e riprende da dove lascia la scheda del fiume. Rispondi sulla scheda del fiume qui sopra e comparirà qui.</>)}</div>}
    {revealed[2]&&<MCQ dark={dark} topic={tr("Measuring what you cannot reach", "Misurare quello che non puoi raggiungere")} accent={pal.sand}
      flavour="last"
      // The tip frames the choice: all four theorems are true, and truth is
      // not the test here. Naming the takeaway, that an angle can be taken
      // to a point nobody can reach and a length cannot, says the answer
      // before the options have been read.
      coachTip={tr("Both of these fix a triangle completely. The question is not which theorem is true, it is which of the measurements it wants you could actually take.", "Entrambi fissano un triangolo del tutto. La domanda non è quale teorema sia vero, è quale delle misure che vuole potresti davvero prendere.")}
      q={<>{tr(<>The surveyor on the near bank triangulated the river from a baseline AB and two sighted
        angles. <b style={{color:pal.sandT,fontWeight:800}}>SSS fixes a triangle just as completely
        as ASA does</b>, so why can he not use it instead?</>, <>Il topografo sulla riva vicina ha triangolato il fiume da una base AB e due angoli traguardati. <b style={{color:pal.sandT,fontWeight:800}}>LLL fissa un triangolo altrettanto completamente di ALA</b>, quindi perché non può usarlo al suo posto?</>)}</>}
      options={[
        tr("Both lengths it needs run over the water, where he cannot measure", "Entrambe le lunghezze che servono passano sopra l'acqua, dove lui non può misurare"),
        tr("SSS only works when all three sides are different lengths", "LLL funziona solo quando i tre lati hanno lunghezze tutte diverse"),
        tr("SSS fixes the shape but not the size, so it cannot give a width", "LLL fissa la forma ma non la misura, quindi non può dare una larghezza"),
        tr("He could, but it would need a fourth sighting from the far bank", "Potrebbe, ma servirebbe un quarto traguardo dalla riva opposta"),
      ]}
      wrongNotes={[
        null,
        tr("SSS holds for any three lengths that can close into a triangle, equal ones included. The obstacle is not which triangle it fixes, it is which measurements he can physically take.", "LLL vale per qualunque tre lunghezze che possano chiudersi in un triangolo, comprese quelle uguali. L'ostacolo non è quale triangolo fissa, è quali misure lui può prendere fisicamente."),
        tr("Shape without size is AAA, three angles. Three SIDES pin the size down completely, which is exactly why SSS would work if he could reach the lengths.", "Forma senza misura è AAA, tre angoli. Tre LATI fissano del tutto la misura, ed è proprio per questo che LLL funzionerebbe se lui potesse raggiungere le lunghezze."),
        tr("Reaching the far bank is the one thing he cannot do, and it is the whole reason the river is being measured from this side.", "Raggiungere la riva opposta è l'unica cosa che non può fare, ed è proprio il motivo per cui il fiume si misura da questa parte."),
      ]}
      correct={0}
      explanation={<>
        <ExSteps dark={dark} accent={pal.sand} steps={[
          <>{tr(<>SSS is a perfectly good congruence rule: three sides pin a triangle down completely, size included.</>, <>LLL è una regola di congruenza perfettamente valida: tre lati fissano un triangolo del tutto, misura compresa.</>)}</>,
          <>{tr(<>But its three sides here are AB, A-to-landmark and B-to-landmark, and two of those three cross the river.</>, <>Ma qui i suoi tre lati sono AB, A-riferimento e B-riferimento, e due di quei tre attraversano il fiume.</>)}</>,
          <>{tr(<>ASA asks for the baseline and two <strong>angles</strong>, and an angle can be taken at a point you are standing on, to a point you will never reach. That is the only reason one works and the other does not.</>, <>ALA chiede la base e due <strong>angoli</strong>, e un angolo si può prendere da un punto su cui sei in piedi verso un punto che non raggiungerai mai. È l'unica ragione per cui uno funziona e l'altro no.</>)}</>,
        ]}/>
      </>}
      takeaway={<>{tr(<>Angles can be measured across any gap and lengths cannot, so two theorems that are equally true are not equally usable. Nearly every survey, and GPS itself, is built on turning angles you can take into distances you cannot.</>, <>Gli angoli si possono misurare attraverso qualunque vuoto e le lunghezze no, quindi due teoremi ugualmente veri non sono ugualmente utilizzabili. Quasi ogni rilievo, e il GPS stesso, si basa sul trasformare angoli che puoi prendere in distanze che non puoi.</>)}</>}
      hint={tr("List the three measurements SSS would need by name, then stand on the near bank and cross out every one you cannot physically take.", "Elenca per nome le tre misure che servirebbero a LLL, poi mettiti sulla riva vicina e cancella ognuna che non puoi prendere fisicamente.")}
      onAnswer={v=>{if(v){pi.clearWrong();setAns(true)}else{pi.bumpWrong(tr("SSS is true and it does fix the size. Write down the three sides it would need here by name, then ask which of them you could reach a tape measure across.", "LLL è vero e fissa davvero la misura. Scrivi per nome i tre lati che gli servirebbero qui, poi chiediti su quali di loro riusciresti a stendere un metro."))}}}
      // This slide resolves four card guesses above this question, each
      // drawing its reaction line from the same two pools. Handing this MCQ
      // the slide's OWN shared ref pair stops the coach repeating, word for
      // word, the line it just used on the last card flipped.
      correctMsgRef={guessCorrectRef} wrongMsgRef={guessWrongRef}
    />}
    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.9rem",
        background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.11)",
        border:`1.5px solid ${pal.sage}`,fontSize:"1.3rem",color:pal.ink,lineHeight:1.8}}>
        {/* The closing strip goes back to the five postulates rather than
            naming GPS satellites and ancient navigators, which is word for
            word what the river card already says. A module should not close by
            repeating one of its own cards. The five are named as an idea and
            not as a position: no user-facing line in this file points at a
            slide by where it sits. */}
        <ExBeats dark={dark} accent={pal.sage} beats={[
          {k:tr("What you did today", "Che cosa hai fatto oggi"), read:<>{tr(<>Every result you used was built out of the five
            postulates this chapter opened with by argument alone, never by measurement. That is
            the method, and it is why the method has outlasted the list.</>, <>Ogni risultato che hai usato è stato costruito con il solo ragionamento a partire dai cinque postulati con cui si è aperto questo capitolo, mai misurando. Questo è il metodo, ed è per questo che il metodo è sopravvissuto alla lista.</>)}</>},
          {k:tr("The list was amended", "La lista è stata corretta"), read:<>{tr(<>Hilbert rewrote it in 1899 with around twenty axioms,
            because Euclid had been leaning on facts about betweenness that he never wrote
            down.</>, <>Hilbert la riscrisse nel 1899 con una ventina di assiomi, perché Euclide si era appoggiato a fatti sullo stare in mezzo che non aveva mai scritto.</>)}</>},
          {k:tr("And the method survived it", "E il metodo ne è uscito vivo"), read:<>{tr(<>The repairs were to the starting rules, never to
            the idea of starting from them.</>, <>Le riparazioni riguardavano le regole di partenza, mai l'idea di partire da esse.</>)}</>},
        ]}/>
      </div>
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label={tr("triangulation · similar triangles · Pythagorean distance · 2,300 years", "triangolazione · triangoli simili · distanza pitagorica · 2300 anni")}/>

      <Next dark={dark} onClick={next} label={tr("Finish the chapter →", "Finisci il capitolo →")}/>
    </motion.div>}
  </>
}

// ── Assembly ──────────────────────────────────────────────────────────────────
function buildSlides(dark){
  return[
    {accent:"#c8602a",content:(dark,next)=><Eucl_S1 dark={dark} next={next}/>},
    {accent:"#c8602a",content:(dark,next)=><Eucl_S1B dark={dark} next={next}/>},
    {accent:"#c8602a",content:(dark,next)=><Eucl_S1C dark={dark} next={next}/>},
    {accent:"#4a8070",content:(dark,next)=><Eucl_S2 dark={dark} next={next}/>},
    {accent:"#7050d0",content:(dark,next)=><Eucl_S3 dark={dark} next={next}/>},
    {accent:"#c04000",content:(dark,next)=><Eucl_S4 dark={dark} next={next}/>},
    {accent:"#c04000",content:(dark,next)=><Eucl_S5 dark={dark} next={next}/>},
    {accent:"#a8893e",content:(dark,next)=><Eucl_S5C dark={dark} next={next}/>},
    {accent:"#c04000",content:(dark,next)=><Eucl_S5B dark={dark} next={next}/>},
    {accent:"#a8893e",content:(dark,next)=><Eucl_S6 dark={dark} next={next}/>},
    {accent:"#7050d0",content:(dark,next)=><Eucl_S7 dark={dark} next={next}/>},
    {accent:"#a8893e",content:(dark,next)=><Eucl_S8 dark={dark} next={next}/>},
  ]
}

// ── No module-local practice mode ────────────────────────────────────────────
// There is deliberately no `PracticeMode` component and no render branch for
// view==="practice" in this file. Module.jsx mounts every chapter as
// <ModuleComponent mode="learn">, so such a branch is unreachable from the
// first render: every route into practice, in every chapter, lands in
// PracticeSession instead.
//
// A module-local practice mode is not merely inert, either. It carries its
// own question bank, its own scoring and its own coach lines, all of which
// drift away from the real practice engine where nobody can see the drift,
// and an editing pass over it is spent on rows no learner can ever be shown.

export default function EuclideanModule({sent,mode,darkMode,onComplete,onGoToPractice,startSlide,onSlideChange}){
  // Re-entering the chapter starts the slide tallies from nothing.
  useEffect(()=>{ resetTally() },[])
  const pal=P(darkMode)
  // `sent` is set when the reader was aimed at a specific slide from
  // outside the chapter (the beliefs panel's "Take it apart", which knows
  // exactly which slide dismantles the belief). Such a visit opens straight
  // into the learn view, because Module has already skipped its own
  // Learn/Practice intro for it, and being sent somewhere and then asked
  // where you want to go is not a deep link.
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
  // `visited` remembers every slide index reached this session, and the
  // render keeps each one mounted from then on, just hidden with CSS
  // `display`, so answered questions, drag positions, placed proof pieces
  // and revealed hints simply sit there untouched. Giving the visible slide
  // a `key={slide}` inside AnimatePresence instead makes React unmount its
  // whole subtree on every navigation and rebuild a fresh one, with fresh
  // useState everywhere, on the way back. A slide never reached is still not
  // mounted at all, so nothing narrates ahead of the reader.
  const[visited,setVisited]=useState(()=>new Set([startSlide||0]))
  // Tracking the current slide here covers every route into a slide,
  // including ones added later, instead of patching each navigation
  // callback. Extending `visited` only in goNext leaves any other arrival,
  // Previous or a resumed session at an index nobody walked to in THIS
  // session, pointing at an index the render guard below still counts as
  // unvisited, and the page comes back empty with only the header on it.
  useEffect(()=>{ setVisited(v=>v.has(slide)?v:new Set(v).add(slide)) },[slide])
  const slides=buildSlides(darkMode)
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
  // Each slide narrates itself via its own SlideIntro, which waits for the
  // reader's first interaction before speaking, so this top-level component
  // fires no ambient corner coach line on mount or on every "Next" click.
  useEffect(()=>{piSilence();stopSpeaking()},[])
  function goNext(){
    // THE LAST NEXT ENDS THE CHAPTER, IT DOES NOT SKIP PAST IT. See the
    // same note in the other chapters that used to jump: the closing
    // screen is the one place this chapter gets a last word, and the
    // questions are one press away on it.
    if(slide===slides.length-1){onComplete?.();return}
    stopSpeaking()
    const nextSlide=Math.min(slide+1,slides.length-1)
    setSlide(nextSlide)
    setVisited(v=>v.has(nextSlide)?v:new Set(v).add(nextSlide))
    scrollPageToTop()
  }
  function goToPractice(){onComplete?.();setView("practice")}
  function goPrevOrExit(){
    stopSpeaking();piSilence()
    if(slide>0){
      setSlide(s=>Math.max(s-1,0))
      scrollPageToTop()
    }else{
      setView("landing")
    }
  }
  if(view==="landing")return<motion.div initial={{opacity:0,y:16}} animate={{opacity:1,y:0}} style={{maxWidth:720,margin:"0 auto",padding:"1rem"}}>

    <div className="kaus-mast" style={{display:"flex",alignItems:"center",gap:"1rem",flexWrap:"wrap",marginBottom:"1.15rem",paddingTop:"0.3rem"}}>
      {/* THE LONGEST CHAPTER SYMBOL IN THE APP, AND THE ONLY ONE THAT CANNOT
          WRAP: there is no space anywhere in ∠A+∠B+∠C=180°, so at 2.3rem it
          held 307px on a 288px line and the chapter's own front door opened
          with a horizontal scrollbar at 320. It scales with the page now and
          stops growing at the size it always was. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.62rem, 7.2vw, 2.3rem)",fontWeight:500}}>
        <span style={{color:pal.warmT}}>∠A</span><span style={{color:pal.ink}}>+</span>
        <span style={{color:pal.sageT}}>∠B</span><span style={{color:pal.ink}}>+</span>
        <span style={{color:pal.sandT}}>∠C</span><span style={{color:pal.ink}}>=180°</span>
      </div>
      {/* The chapter landing carries one flourish beside its own big symbol: a curve, an arc, a row of dots, drawn at 0.6 opacity next to a heading that already names the subject. It illustrates the title rather than adding to it, and every one of the twenty-one chapters has the same one, so none of them is announced. */}
      <svg aria-hidden="true" focusable="false" width="120" height="88" viewBox="0 0 120 88" style={{flexShrink:0,opacity:0.6}}>
        <motion.path d="M 10 76 L 60 10 L 110 76 Z" fill="none" stroke={pal.warm} strokeWidth={3}
          strokeLinecap="round" strokeLinejoin="round"
          initial={{pathLength:0,opacity:0}} animate={{pathLength:1,opacity:1}}
          transition={{duration:1.3,ease:"easeInOut",delay:0.25}}/>
      </svg>
    </div>

    <ChapterTitle dark={darkMode} pal={pal}
      title={<>{tr(<>Five assumptions. Two thousand years of geometry.</>, <>Cinque assunzioni. Duemila anni di geometria.</>)}</>}
      blurb={<>{tr(<>Five statements. That is everything Euclid asked to be granted, and they are so plain nobody reasonable argues with them. <strong style={{color:pal.warmT}}>Out of those five, using logic and nothing else</strong>, came every theorem about angles, triangles and circles there is, and the reason a surveyor can measure a river he will never cross.</>, <>Cinque enunciati. È tutto quello che Euclide chiedeva di concedergli, e sono così semplici che nessuna persona ragionevole li contesta. <strong style={{color:pal.warmT}}>Da quei cinque, usando la logica e nient'altro</strong>, sono venuti tutti i teoremi su angoli, triangoli e circonferenze che esistono, e il motivo per cui un topografo può misurare un fiume che non attraverserà mai.</>)}</>}/>


<ChapterDoors n={14} dark={darkMode} pal={pal}
      learnDesc={tr("The five axioms first, then Pythagoras, angles, triangles, circle theorems, constructions, area, and where all of it turns up.", "Prima i cinque assiomi, poi Pitagora, angoli, triangoli, teoremi sulla circonferenza, costruzioni, area, e dove salta fuori tutto questo.")}
      practiceDesc={tr("A score at the end, and no timer anywhere in it.", "Un punteggio alla fine, e nessun timer da nessuna parte.")}
      onLearn={()=>setView("learn")} onPractice={()=>onGoToPractice?.()}/>

    
  </motion.div>
  
  return<div>
    <div style={{display:"flex",alignItems:"center",gap:"1rem",maxWidth:720,margin:"0 auto",marginBottom:"1rem"}}>
      <motion.button whileHover={{scale:1.03,x:-2,boxShadow:`0 4px 14px ${pal.warm}30`}} whileTap={{scale:0.96}}
        onClick={goPrevOrExit}
        style={{background:`${pal.warm}14`,border:`1.5px solid ${pal.warm}50`,borderRadius:12,
          padding:"0.5rem 1rem",color:pal.ink,fontSize:"0.93rem",fontWeight:700,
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
    <style>{`
      /* A 160px label column leaves the definition beside it about 120px on
         a phone, two words a line and eight lines deep. The two parts stack
         there instead. Declared once for the chapter. */
      .eu-def { display:grid; grid-template-columns:160px 1fr; align-items:start; gap:0.8rem; }
      .eu-def > * { min-width:0; }
      @media (max-width:560px) { .eu-def { grid-template-columns:1fr; gap:0.25rem; } }
    `}</style>
    <div style={{maxWidth:720,margin:"0 auto",padding:"0 1rem"}}>
      {/* Every slide the reader has ever reached stays mounted here
          permanently, display:none when it is not the current one, instead
          of being swapped for a fresh instance on every navigation, so
          Previous genuinely returns the slide exactly as it was left. Framer
          Motion still plays each slide's enter animation, but only on its
          first real mount: flipping `display` on an already-mounted node
          never re-triggers initial to animate, so revisiting shows it
          instantly, mid-progress, with no replayed intro or replayed
          narration. */}
      <div style={{position:"relative"}}>{slides.map((sl,i)=>{
        if(!visited.has(i) && i!==slide) return null
        return <div key={i} style={{display:i===slide?"block":"none"}}>
          <motion.div initial={{opacity:0,x:24}} animate={{opacity:1,x:0}}
            transition={{duration:0.3}}>
            <SlideScope id={"m14s"+i}>{sl.content(darkMode,goNext)}</SlideScope>
            <SlideAside n={14} i={i} dark={darkMode} />
          </motion.div>
        </div>
      })}</div>
      <div style={{height:"3rem"}}/>
    </div>
  </div>
}
