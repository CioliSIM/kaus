import {L as tr, markItalian, isIt } from "../lang"
import React,{ useState, useEffect, useRef, createContext, useContext } from "react"
import Path from "../SlidePath"
import { scrollPageToTop } from "../pageTop"
import{motion,AnimatePresence}from"framer-motion"
import{coachSay,piPresence,piSilence}from"../CoachOverlay"
import{stopSpeaking,CoachRead}from"../Coach"
import Coach from"../Coach"
import AskBlock from "../AskBlock"
import { litText, whiteOn, axisLabel, figHalo } from "../textSafe"
import { noteRep } from "../trainingLog"
import{CoachGuide,useCoachCompanion,CoachTakeover}from"../CoachCompanion"
import { Seam, neg, useFigK, figPx } from "../slideKit"
import { ChapterTitle, ChapterDoors } from "../ChapterLanding"
import SlideAside from "../SlideAside"
import { sharedAudioCtx } from "../audio"

//  Palette 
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
  blue: dark?"#4a82d4":"#1a4a9e",   // primary, deep market blue
  blue2:dark?"#2a5aaa":"#0e3070",   // darker
  gold: dark?"#d4a820":"#b88c10",   // value / return
  red:  dark?"#d44030":"#b82010",   // risk / loss
  teal: dark?"#30a090":"#1a7060",   // accent

  // Text-safe partners. The raw hues above are fills, borders and glows;
  // used as TEXT several of them measured under 4.5:1, so these are the
  // same hues taken to at least 5:1 against white and against the dark
  // card. Only type changes colour, never a surface.
  goldT: dark ? "#d4a820" : "#86650b",
  blueT: dark ? "#4e89df" : "#1a4a9e",
  tealT: dark ? "#30a090" : "#1a7060",
  redT: dark ? "#f64a38" : "#b82010",

  // The hue as a FILLED SURFACE: a third job beside the fill-and-glow hue and
  // its text-safe partner. A chip or a button that carries white type is a
  // surface, and the dark theme's hues are lifted precisely so they can be
  // read AS text against a dark page, which is what makes them too light to
  // be read ON. One value serves both themes here, because a filled button
  // is its own surface and has no reason to change with the page behind it.
  // Each is dark enough to hold white at 90% opacity, the faintest the app
  // ever sets it, so a dimmed label on a filled header stays readable too.
  goldF: "#88670c",
  redF: "#b82010",
  blueF: "#1a4a9e",
  tealF: "#1a7060",
})

// An accent handed back as the colour it has to be when used as TEXT. The raw
// hues are fills, borders and glows; several of them measured under 4.5:1 as
// type, so every label that takes a slide's accent goes through here. Only
// type changes; no surface does.
const _TXT = (() => { const m = { d: {}, l: {} }
  for (const dk of [true, false]) { const p = P(dk)
    for (const k of ["gold", "blue", "teal", "red"]) if (p[k] && p[k + "T"]) m[dk ? "d" : "l"][p[k]] = p[k + "T"] }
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

// Type on a panel that is DARK IN BOTH THEMES. The bank-statement header,
// the balance plate and the ticker tape are navy whatever the page does, so
// their labels must not be routed through TXT: that maps a hue for the page,
// and on the light page it hands back the darkened reading, which is the one
// colour these panels cannot carry. Gold came back at 3.47:1 and the pale
// blue at 3.12:1 on #0e1420 for exactly that reason. These are the two hues
// read AS text against navy, fixed, so the panel keeps its own contrast.
const ON_NAVY = { dim: "#8aa0c8", gold: "#d4a820" }

//  Helpers 
// The copy is written in English and spells its own figures with commas:
// €14,889, €134,856. Formatting the computed ones in it-IT put a dot in the
// same place, so "€525.000" sat beside "€200,000" on a finance slide, where
// a dot reads as a decimal point and turns half a million into five hundred.
function eur(n){return"€"+n.toLocaleString(isIt()?"it-IT":"en-GB",{minimumFractionDigits:0,maximumFractionDigits:0})}
const SUP_MAP={"⁰":"0","¹":"1","²":"2","³":"3","⁴":"4","⁵":"5","⁶":"6","⁷":"7","⁸":"8","⁹":"9"}
// The same table the other way round, for an exponent built at runtime: a
// value the reader drags must print as a real superscript, like the ones
// typed into the prose beside it.
const TO_SUP={"0":"⁰","1":"¹","2":"²","3":"³","4":"⁴","5":"⁵","6":"⁶","7":"⁷","8":"⁸","9":"⁹","-":"⁻","−":"⁻","n":"ⁿ","k":"ᵏ","t":"ᵗ"}
const sup=(v)=>String(v).split("").map(c=>TO_SUP[c]||c).join("")
function fixExp(text){if(typeof text!=="string")return text;return text.split(/([⁰¹²³⁴⁵⁶⁷⁸⁹]{2,})/g).map((p,i)=>/^[⁰¹²³⁴⁵⁶⁷⁸⁹]{2,}$/.test(p)?<sup key={i}>{p.split("").map(c=>SUP_MAP[c]).join("")}</sup>:p)}

// Browsers cap how many live AudioContexts one page may hold (Chrome around
// six) and none of them are ever closed here, so building a fresh one per
// call eventually makes the constructor throw, the catch swallows it, and the
// module goes silent with nothing in the console. One context is created on
// first use and reused; it is resumed on each use because a context built
// before the first user gesture starts suspended.
// The context is shared with every other sound in the app. See audio.js:
// each file solving the cap on its own is what put the application past it.
function audioCtx() { return sharedAudioCtx() }
function playSound(t){try{const c=audioCtx();if(!c)return;const o=c.createOscillator(),g=c.createGain();o.connect(g);g.connect(c.destination);if(t==="correct"){o.frequency.value=523;g.gain.setValueAtTime(0.18,c.currentTime);g.gain.exponentialRampToValueAtTime(0.001,c.currentTime+0.4)}else{o.frequency.value=200;g.gain.setValueAtTime(0.12,c.currentTime);g.gain.exponentialRampToValueAtTime(0.001,c.currentTime+0.25)};o.start();o.stop(c.currentTime+0.5);o.onended=()=>{try{o.disconnect();g.disconnect()}catch{}}}catch(e){}}

// A setTimeout that keeps no handle goes on firing after the component that
// scheduled it has gone, into a dead tree, holding its whole closure alive,
// and the module unmounts on navigation. `later` is the same call with the
// handle kept and cleared on unmount.
// `useTimers` lived here, a deferred-call helper whose only remaining caller
// was the one-shot scroll in goNext. That scroll is scrollPageToTop now, so
// the helper had no callers left.

// Anti-repeat picker for coach lines that fire from repeatable per-question
// interactions. Pass a ref (useRef(-1)) local to the one call-site so the
// exact same line never lands twice in a row for that spot.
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

// Pi's reaction pools for the MCQ feedback box: warm, varied, never a scold
// on a wrong pick. One short sentence each, so the coach says the smallest
// true thing and nothing else.
//
// THE SAME RULE AS THE WRONG POOL BELOW: a shared line may celebrate, it may
// name something true about the subject, it may never say what the reader
// just did. This pool is drawn from at random on every correct pick in the
// module, so it has no idea which question it landed on. Six lines here used
// to describe one: "the pitch and the structure were saying different
// things" is a sentence about scams, spoken after a question on correlation;
// "you asked over what period" is a sentence about rates, spoken after a
// question on an option's payoff; "the same formula with a different name on
// the box" is a sentence about the chapter, spoken as though it were a
// reading of the answer. Each was flattering and, most of the time, false.
// What a question did is the job of its own per-question note.
const CORRECT_LINES=[
  "That’s the one. Nothing in this subject is obvious, so take the win.",
  "Yes. And the arithmetic that got you there looks embarrassingly boring from the outside.",
  "Right. You worked it rather than recognised it, which is the only way through this chapter.",
  "Correct. Keep the reasoning and not the number: the number changes with every product.",
  "Yes, and people pay real money for not knowing that.",
  "That’s it. Somebody, somewhere, is still selling the other answer.",
  "Right, and I still find that slightly unreasonable.",
  "That one took me a fortnight to believe. It is true anyway.",
  "Correct. In this subject the careful answer and the comfortable one are almost never the same.",
  "Yes. Most of finance is this: one honest calculation, done before signing.",
  "Good. Half of financial mathematics is refusing to round in the direction you would like.",
  "Got it. Keep doing exactly that whenever somebody quotes you a rate.",
]
// The same, in Italian.
const CORRECT_LINES_IT=[
  markItalian("È quella. Niente in questa materia è ovvio, quindi prenditi la vittoria."),
  markItalian("Sì. E l'aritmetica che ti ci ha portato sembra imbarazzantemente noiosa vista da fuori."),
  markItalian("Giusto. L'hai calcolata invece di riconoscerla, che è l'unico modo per attraversare questo capitolo."),
  markItalian("Corretto. Tieni il ragionamento e non il numero: il numero cambia a ogni prodotto."),
  markItalian("Sì, e la gente paga soldi veri per non saperlo."),
  markItalian("È così. Qualcuno, da qualche parte, sta ancora vendendo l'altra risposta."),
  markItalian("Giusto, e io lo trovo ancora un po' irragionevole."),
  markItalian("Quella mi ci sono volute due settimane per crederla. È vera lo stesso."),
  markItalian("Corretto. In questa materia la risposta attenta e quella comoda non coincidono quasi mai."),
  markItalian("Sì. Gran parte della finanza è questo: un calcolo onesto, fatto prima di firmare."),
  markItalian("Bene. Metà della matematica finanziaria è rifiutarsi di arrotondare nel verso che ti farebbe comodo."),
  markItalian("Preso. Continua a fare esattamente così ogni volta che qualcuno ti propone un tasso."),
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
  "No. The obvious answer and the true one part company right here, and in this subject they do it constantly.",
  "Not it. Look again at which quantity the question is about: money now, money later, or the rate between the two.",
  "Wrong, and nothing in this chapter is obvious, which is exactly why somebody is always selling it to you.",
  "Not that. Work it rather than recognise it. This subject is full of answers that look right and cost money.",
  "No. Which rate belongs to which period. That one question is most of financial mathematics.",
  "Not it. Ask what is compounding here, and over how many periods. Compounding never waits for intuition to catch up.",
  "No. Name what is changing and what is being held fixed, and the formula stops being a formula.",
  "Not that. Money does not move in straight lines, so check whether anything here was treated as though it did.",
  "No. Is that rate per year or per period. The two differ by exactly the size of this question.",
  "Close. Run it for one period by hand first, where the arithmetic is small enough to argue with.",
]
// The same, in Italian.
const MCQ_WRONG_LINES_IT=[
  markItalian("No. La risposta ovvia e quella vera si separano proprio qui, e in questa materia lo fanno di continuo."),
  markItalian("Non è questa. Guarda di nuovo di quale grandezza parla la domanda: soldi adesso, soldi dopo, o il tasso tra i due."),
  markItalian("Sbagliato, e niente in questo capitolo è ovvio, ed è esattamente per questo che qualcuno te lo sta sempre vendendo."),
  markItalian("Non quella. Calcolala invece di riconoscerla. Questa materia è piena di risposte che sembrano giuste e costano soldi."),
  markItalian("No. Quale tasso appartiene a quale periodo? Quella sola domanda è gran parte della matematica finanziaria."),
  markItalian("Non è questa. Chiediti che cosa si sta capitalizzando qui, e su quanti periodi. La capitalizzazione non aspetta mai che l'intuizione la raggiunga."),
  markItalian("No. Nomina che cosa sta cambiando e che cosa resta fisso, e la formula smette di essere una formula."),
  markItalian("Non quella. I soldi non si muovono in linea retta, quindi controlla se qualcosa qui è stato trattato come se lo facessero."),
  markItalian("No. Quel tasso è annuo o per periodo? I due differiscono esattamente della grandezza di questa domanda."),
  markItalian("Quasi. Fallo prima a mano per un periodo, dove i conti sono abbastanza piccoli da poterci discutere."),
]

// A challenge declares what KIND of moment it is, a quick check, a trap, a
// prediction, the last one of the module, so consecutive questions do not
// look identical. `bridge` gives Pi a line written for THAT question,
// carrying over from what the slide has just taught. There is no
// interchangeable pool behind it: a challenge either has something worth
// saying or Pi says nothing.
const CHALLENGE_FLAVOURS={
  work:    { icon:"🛠",  label:"Put it to work",          rule:"solid"  },
  quick:   { icon:"⚡",  label:"Quick one",               rule:"dotted" },
  trap:    { icon:"🪤",  label:"Mind the trap",           rule:"dashed" },
  predict: { icon:"🔮",  label:"Call it before you look", rule:"solid"  },
  listen:  { icon:"👂",  label:"Were you listening?",     rule:"dotted" },
  prove:   { icon:"🧾",  label:"Prove it",                rule:"double" },
  last:    { icon:"🏁",  label:"Last one on this",        rule:"solid"  },
}
// The same, in Italian.
const CHALLENGE_FLAVOURS_IT={
  work:    { icon:"🛠",  label:markItalian("Mettilo all'opera"),          rule:"solid"  },
  quick:   { icon:"⚡",  label:markItalian("Una veloce"),               rule:"dotted" },
  trap:    { icon:"🪤",  label:markItalian("Occhio alla trappola"),           rule:"dashed" },
  predict: { icon:"🔮",  label:markItalian("Dillo prima di guardare"), rule:"solid"  },
  listen:  { icon:"👂",  label:markItalian("Stavi ascoltando?"),     rule:"dotted" },
  prove:   { icon:"🧾",  label:markItalian("Dimostralo"),                rule:"double" },
  last:    { icon:"🏁",  label:markItalian("L'ultima su questo"),        rule:"solid"  },
}

// The CHALLENGE banner, extracted from inside MCQ and extended with
// `flavour`: the icon, the wording and the rule under it differ per question
// instead of nine identical headers in a row.
function ChallengeHead({dark,accent,topic,flavour="work"}){
  const pal=P(dark)
  const col=accent||pal.gold
  const FLAV=tr(CHALLENGE_FLAVOURS, CHALLENGE_FLAVOURS_IT)[flavour]||tr(CHALLENGE_FLAVOURS, CHALLENGE_FLAVOURS_IT).work
  return(
    <>
      <div style={{position:"relative",display:"flex",alignItems:"center",justifyContent:"space-between",
        flexWrap:"wrap",gap:"0.5rem",marginBottom:"0.7rem"}}>
        <div style={{display:"flex",alignItems:"center",gap:"0.55rem"}}>
          <span aria-hidden="true" style={{fontSize:"1.12rem",display:"inline-block",
            lineHeight:1,opacity:0.85}}>{FLAV.icon}</span>
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:800,
            letterSpacing:"0.1em",textTransform:"uppercase",color:TXT(col, dark)}}>{FLAV.label}</span>
        </div>
        {topic&&(
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,
            letterSpacing:"0.06em",textTransform:"uppercase",color:TXT(col, dark),
            background:"transparent",border:`1px solid ${col}55`,
            padding:"0.18rem 0.55rem",borderRadius:20}}>{topic}</span>
        )}
      </div>
      {FLAV.rule==="solid"
        ? <div style={{position:"relative",height:2,width:"100%",borderRadius:2,marginBottom:"0.9rem",
            background:`linear-gradient(90deg, ${col}aa, ${col}00)`}}/>
        : <div style={{position:"relative",height:0,width:"100%",marginBottom:"0.9rem",
            borderTop:`${FLAV.rule==="double"?3:2}px ${FLAV.rule} ${col}`,opacity:0.5}}/>}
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
function CoachBridge({dark,bridge,answered,onDone}){
  if(answered||!bridge)return null
  const pal=P(dark)
  return(
    <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:500,
      color:pal.ink,lineHeight:1.5,marginBottom:"0.1rem"}}>{bridge}</div>
  )
}


// An instruction is never prose here. It is a two or three word imperative on
// a pill with a looping motion cue, so the affordance is visual.
function DoPill({dark,color,cue="↔",children,center=true}){
  const pal=P(dark)
  const col=color||pal.blue
  return(
    <div style={{display:"flex",justifyContent:center?"center":"flex-start",marginBottom:"0.8rem"}}>
      <div style={{display:"inline-flex",alignItems:"center",gap:"0.5rem",
        fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
        letterSpacing:"0.08em",textTransform:"uppercase",color:TXT(col, dark),
        background:dark?`${col}22`:`${col}12`,border:`1.5px solid ${col}`,
        borderRadius:20,padding:"0.42rem 1rem"}}>
        <motion.span animate={cue==="↕"?{y:[0,4,0]}:{x:[0,4,0]}}
          transition={{duration:1.5,repeat:Infinity,ease:"easeInOut"}}
          style={{display:"inline-block"}}>{cue}</motion.span>
        {children}
      </div>
    </div>
  )
}

// One eyebrow and heading treatment for every slide in the module, extracted
// so the same markup is not repeated inline on each: a small colored tick
// before the eyebrow as a graphic anchor that reads as a new section before
// the word does, the eyebrow widely tracked at 0.88rem, and the heading at
// 1.76rem by default, a notch heavier and tightly tracked so the extra size
// reads as considered.
function SlideEyebrow({dark,eyebrow,children,accent,size,center}){
  const pal=P(dark)
  const col=accent||pal.blue
  return(
    <>
      {eyebrow&&(
        <div className="kaus-eyebrow" style={{display:"flex",alignItems:"center",gap:"0.55rem",marginBottom:"0.62rem",
          justifyContent:center?"center":"flex-start"}}>
          <div style={{width:20,height:3,borderRadius:2,background:col,flexShrink:0}}/>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
            color:TXT(col, dark),textTransform:"uppercase",letterSpacing:"0.15em"}}>
            {eyebrow}
          </div>
        </div>
      )}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:size||"1.76rem",fontWeight:800,
        color:pal.ink,lineHeight:1.25,letterSpacing:"-0.015em",marginBottom:"1rem",
        textAlign:center?"center":"left"}}>
        {children}
      </div>
    </>
  )
}

// Per-slide narration that blocks nothing: Pi has one short line about the
// slide's topic and does not speak on mount. It waits for the first
// interaction (pointerdown or scroll), speaks once, then gets out of the way,
// and it never gates the content below it.
function SlideIntro({dark,beats}){
  const[open,setOpen]=useState(false)
  const anchorRef=useRef(null)
  // Every visited slide stays MOUNTED, hidden with display:none, so Previous
  // preserves answers, while this intro arms its listener on `window`, which
  // does not care which slide is on screen. Clicking Next is itself a
  // pointerdown, so the slide being left would open ITS intro while hidden
  // and speak with priority, interrupting whatever else is talking; two
  // guides then advance against each other and the visible box dies mid
  // sentence. A slide hidden with display:none has no offsetParent, while one
  // merely scrolled past still has one, and that is the distinction this test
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

//  Shared UI 
function Badge({dark,label}){const pal=P(dark);return(
  <div style={{background:dark?"rgba(26,74,158,0.15)":"rgba(26,74,158,0.11)",border:`1.5px solid ${pal.blue}`,borderRadius:12,padding:"0.6rem 1rem",marginBottom:"0.8rem",fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",color:pal.blueT,fontWeight:700,textAlign:"center",letterSpacing:"0.04em"}}>{label}</div>
)}

// The staging band the other modules use: full column width, says what is
// coming, and puts the join at the top of the screen when pressed.
function ContinueButton({ dark, onClick, label=tr("Keep going", "Continua"), color, done, step, of }) {
  const pal = P(dark)
  return <Seam dark={dark} accent={color || pal.blue} done={done} onClick={onClick}
    step={step} of={of} label={String(label).replace(/\s*→\s*$/, "")}/>
}

function Next({dark,onClick,label}){const pal=P(dark);return(
  <motion.button data-kaus-next="" data-hold="" whileHover={{y:-2,boxShadow:`0 8px 24px ${pal.blue}44`}} whileTap={{scale:0.97}} onClick={() => { onClick && onClick(); scrollPageToTop() }}
    style={{width:"100%",padding:"0.9rem",background:pal.blueF,border:"none",borderRadius:12,color:"#fff",fontSize:"1.2rem",fontWeight:700,cursor:"pointer",fontFamily:"'DM Mono',monospace",boxShadow:`0 6px 20px ${pal.blue}44`,letterSpacing:"0.04em"}}>
    {label||"Continue →"}
  </motion.button>
)}

// Four hues that identify the four option slots in a challenge, so A, B, C
// and D are told apart by colour and not only by a letter. They are
// deliberately NOT this module's blue or its loss red: those two mean
// "correct" and "incorrect" everywhere in this file, and an option must not
// look like it is already giving the answer away before a pick.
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
// One paragraph gives every explanation the same shape however different its
// content. These four pieces are the vocabulary an explanation is built from
// instead; a call site picks the one or two that fit ITS idea, which is what
// keeps every explanation looking like itself rather than like a template.
// See _EXPLANATION_STANDARD.md.
//
// NOTE on the palette: this module's P() is blue / blue2 / gold / red / teal.
// There is no `sand`, no `warm` and no `sage` here, so the kit's fallback
// accent is pal.gold and never the sand or warm the other modules default to.
//
//   ExFacts    a row of 2-4 parallel things being contrasted
//   ExSteps    an argument that has to be walked in order
//   ExFormula  the one expression the whole thing reduces to
//   ExNote     the aside, the trap, the "watch out"
export function ExFacts({ dark, items = [], accent }) {
  const pal = P(dark)
  // This module's palette has no `sand`: the default used to be undefined.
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
  // Numbered boxes make every argument look like an assembly manual, and the
  // number tells the reader nothing the order of the lines is not already
  // telling them. The steps hang off one accent rail, each arriving under the
  // one before it, and the last line, where the answer actually lands,
  // carries the weight.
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
  const col=accent||pal.gold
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
        color:TXT(col, dark),lineHeight:1.2,letterSpacing:"0.01em"}}>{fixExp(formula)}</div>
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

function ExNote({dark,children,accent,label=tr("Watch out", "Attenzione")}){
  const pal=P(dark)
  const col=accent||pal.gold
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

function Hint({hint,dark,accent}){const pal=P(dark);const[s,set]=useState(false);if(!hint)return null;const col=accent||pal.gold;return(
  <div style={{marginBottom:"0.9rem"}}>
    {!s?<motion.button whileHover={{scale:1.05,y:-2}} whileTap={{scale:0.96}} onClick={()=>{set(true);playSound("tick")}}
      animate={{boxShadow:[`0 0 0 0 ${col}00`,`0 0 0 7px ${col}22`,`0 0 0 0 ${col}00`]}}
      transition={{boxShadow:{duration:2.4,repeat:Infinity,ease:"easeInOut"}}}
      style={{display:"flex",alignItems:"center",gap:"0.55rem",background:dark?`${col}14`:`${col}0a`,cursor:"pointer",border:`1.5px solid ${col}`,borderRadius:12,padding:"0.6rem 1.15rem",fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",color:pal.ink,fontWeight:700,letterSpacing:"0.04em"}}>
      <motion.span animate={{rotate:[0,-14,12,-8,0]}} transition={{duration:1.6,repeat:Infinity,repeatDelay:1.6}}
        style={{fontSize:"1.2rem",display:"inline-block"}}>💡</motion.span>
      {tr(<><span>Need a hint?</span></>, <><span>Ti serve un suggerimento?</span></>)}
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
              : `linear-gradient(120deg, ${whiteOn(col, 5.6)}, ${whiteOn(col, 4.6)})`,padding:"0.65rem 1.15rem",display:"flex",alignItems:"center",gap:"0.6rem"}}>
          <motion.span initial={{scale:0,rotate:-30}} animate={{scale:1,rotate:0}}
            transition={{type:"spring",stiffness:420,damping:14,delay:0.08}}
            style={{fontSize:"1.2rem",display:"inline-block"}}>💡</motion.span>
          {tr(<><span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",color:"#fff",fontWeight:800,textTransform:"uppercase",letterSpacing:"0.11em"}}>Hint</span></>, <><span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",color:"#fff",fontWeight:800,textTransform:"uppercase",letterSpacing:"0.11em"}}>Suggerimento</span></>)}
        </div>
        {/* The hint body is the payload, not the button: it is set at
            1.23rem, a string hint arrives one sentence at a time with a
            stagger instead of as a block, and anything an author marked
            with <strong> gets the same monospace-plus-coloured-rule
            treatment the explanation panel uses, so a formula or a rate
            inside a hint reads as one. `fixExp` runs on every fragment,
            so superscripts keep working and no call site has to change. */}
        <div className="hint-body kaus-cardx" style={{background:dark?`${col}1c`:`${col}0d`,padding:"1.15rem 1.3rem",borderRight: `1.5px solid ${col}`, borderBottom: `1.5px solid ${col}`, borderLeft: `1.5px solid ${col}`,borderTop:"none"}}>
          <style>{`.hint-body strong { font-family:'DM Mono',monospace; font-weight:800; color:color-mix(in srgb, currentColor 26%, var(--emph, #2d5a4e)); }`}</style>
          {/* Pi delivers the hint directly, and each sentence is its own
              beat, so a two-sentence hint reads as two moves that can be
              made. Pi is silent here on purpose: the text beside the
              portrait IS the delivery, and a second voice over the
              challenge coach would be two Pis at once. */}
          {/* A hairline rail with a dot on each beat expresses the
              sequence by position rather than by notation. A 0.72rem
              numeral inside a 22px filled disc is too small to read
              comfortably and too heavy to ignore, so it does the worst of
              both, and it carries no information either, because two or
              three sentences read top to bottom already ARE in order. The
              last dot wears a soft ring, so the payoff line is marked as
              the landing point without a word. Each marker sits in a cell
              exactly one line-height tall and centres inside it, so it
              lands on the first line at any type size instead of being
              nudged there by a hand-tuned margin that drifts whenever the
              type size changes. */}
          {(()=>{
            const parts=(Array.isArray(hint)
              ? hint
              : typeof hint==="string"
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
                          lineHeight:1.68,display:"block",flex:1,minWidth:0}}>{fixExp(part)}</span>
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

// ── The slide verdict ────────────────────────────────────────────────────────
// Every question on a slide reports how it went, first try or not, hint
// opened or not, and Pi reads that back at the foot of the slide.
//
// It is deliberately NOT a score. The slide that took a second pass gets the
// better sentence, because it is the one that actually taught something.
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
  // `final` marks a call that cannot be taken again. A one-shot commit has
  // to report what happened, because the correct answer it would otherwise
  // wait for can never arrive.
  const mark = (ok, final) => {
    if (done.current) return
    tries.current += 1
    if (ok || final){
      done.current = true
      record(id, { firstTry: ok && tries.current === 1, usedHint: hinted.current, tries: tries.current })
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
        color:TXT("#A32D2D", dark),marginBottom:"0.3rem"}}>{tr(<>where it went</>, <>dove è andato</>)}</div>
      <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.6,
        overflowWrap:"anywhere"}}>{children}</div>
    </motion.div>
  )
}

function MCQInner({onHintOpen, q,options,correct,explanation,takeaway,hint,dark,onAnswer,topic=tr("Check the idea", "Controlla l'idea"),flavour,bridge,accent,coachTip,correctMsgRef:sharedCorrectRef,wrongMsgRef:sharedWrongRef,wrongNote,wrongNotes}){
  const pal=P(dark)
  const col=accent||pal.gold
  const[wrong,setWrong]=useState(new Set())
  const[solved,setSolved]=useState(false)
  const[lastPick,setLastPick]=useState(null)
  const[shuffled]=useState(()=>{const idx=options.map((_,i)=>i);for(let i=idx.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[idx[i],idx[j]]=[idx[j],idx[i]]};return idx})
  const nc=shuffled.indexOf(correct)
  // Pi's reaction is computed once per pick and reused as both the visible
  // header text and the exact string handed to the embedded Coach's `message`
  // prop, so what is said out loud always matches what is already on screen,
  // which never depends on speech succeeding.
  const[reaction,setReaction]=useState("")
  // The anti-repeat ref pair can come from outside. A ref created fresh
  // inside every MCQ instance only ever stops ONE question repeating itself,
  // never two siblings on the same slide independently landing on the same
  // line. A slide that mounts several questions passes down ONE shared pair
  // so every sibling draws from the same memory of what was just said; a
  // single-question slide passes nothing and keeps its own private refs.
  const localCorrectRef=useRef(-1)
  const localWrongRef=useRef(-1)
  const correctMsgRef=sharedCorrectRef||localCorrectRef
  const wrongMsgRef=sharedWrongRef||localWrongRef
  // A call site hands Pi a real `coachTip`: the rule that applies here, the
  // trap, which number goes in the exponent. There is no pooled fallback
  // behind it, because a generic tease fills the slot without connecting the
  // lesson to the question, so every call site supplies a bespoke `bridge`
  // instead. The read does not speak, so nothing has to be held back until
  // the bridge has finished talking.
  function pick(i){
    if(solved||wrong.has(i))return
    setLastPick(i)
    if(i===nc){
      setSolved(true);playSound("correct")
      setReaction(randomVariant(tr(CORRECT_LINES, CORRECT_LINES_IT),correctMsgRef))
      onAnswer?.(true)
    }else{
      setWrong(prev=>new Set([...prev,i]));playSound("wrong")
      setReaction(randomVariant(tr(MCQ_WRONG_LINES, MCQ_WRONG_LINES_IT),wrongMsgRef))
      onAnswer?.(false)
    }
  }
  // The challenge is a self-contained arena: its own bordered, tinted panel
  // with a corner glow, the question in a card of its own, and the options in
  // a responsive grid with one hue per letter, dealt in one at a time. See
  // _EXPLANATION_STANDARD.md.
  return(
    <div className="kaus-challenge" style={{position:"relative",overflow:"hidden",borderRadius:20,
      border:`2px solid ${col}4d`,padding:"1.25rem clamp(0.8rem, 3.6vw, 1.35rem) 1.35rem",marginTop:"1.2rem",
      background:dark?`linear-gradient(150deg, ${col}16, rgba(0,0,0,0.18) 62%)`
        :`linear-gradient(150deg, ${col}0f, rgba(255,255,255,0.7) 62%)`,
      boxShadow:dark?`0 10px 34px ${col}22`:`0 10px 30px ${col}1a`}}>
      <div aria-hidden="true" style={{position:"absolute",top:-70,right:-60,width:200,height:200,
        borderRadius:"50%",background:col,opacity:dark?0.14:0.09,filter:"blur(60px)",pointerEvents:"none"}}/>
      {/* A real CHALLENGE banner sits above every single question here:
          an icon, the word itself, a colored underline, so there is zero
          ambiguity that the slide has shifted from reading to being
          tested, and the topic label is a small filled tag beside it
          rather than carrying the whole weight alone. The banner is
          <ChallengeHead/>, driven by `flavour`, so the nine challenges in
          this module do not wear nine identical headers. Pi's hand-over
          from the lesson sits above it, where the thing it talks about
          still is. */}
      <ChallengeHead dark={dark} accent={col} topic={topic} flavour={flavour}/>

      <div className="kaus-cardx" style={{position:"relative",borderRadius:16,padding:"0.95rem 1.1rem",
        border:`1.5px solid ${col}45`,background:dark?"rgba(0,0,0,0.22)":"rgba(255,255,255,0.72)",
        marginBottom:"1rem"}}>
        {/* Pi sits inside this card rather than above it. A read placed
            above the question comments on something the reader has not
            reached yet; the question lands first and the read of it
            follows, as a quiet line in a block of its own rather than a
            second talking portrait. */}
        <AskBlock lead={(lastPick!==null)?null:(bridge)} node={fixExp(q)} col={col} dark={dark}/>
        {/* `coachTip` is destructured above and rendered here: Pi's read
            of the question, under the ask. */}
        <CoachRead tip={coachTip} answered={lastPick!==null} dark={dark} col={col} id="fin-mcq"/>
      </div>
      {hint&&<div style={{position:"relative"}}><Hint hint={hint} dark={dark} accent={col}/></div>}
      <div style={{position:"relative",display:"flex",alignItems:"center",gap:"0.5rem",marginBottom:"0.55rem"}}>
        <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
          letterSpacing:"0.14em",textTransform:"uppercase",color:pal.ink2}}>
          {lastPick===null?tr(`Pick one of ${options.length}`, `Scegli una delle ${options.length}`):solved?tr("Solved", "Risolto"):tr("Try another", "Provane un'altra")}
        </span>
        <span style={{flex:1,height:1,background:pal.bdr}}/>
      </div>
      <div style={{position:"relative",display:"grid",gap:"0.65rem",
        gridTemplateColumns:"repeat(auto-fit,minmax(min(255px, 100%), 1fr))"}}>
        {shuffled.map((orig,i)=>{
          const hue=OPT_HUES(dark)[i%4]
          const hueT=OPT_HUES_T(dark)[i%4]
          const isW=wrong.has(i),isC=i===nc,show=solved||isW
          const markCorrect=show&&isC,markWrong=isW
          const shaking=isW&&lastPick===i
          const dimmed=solved&&!isC   // Dim only once the question is solved. Fading the alternatives after a wrong pick makes them look disabled exactly when the reader should be trying another one.
          let bg=dark?"rgba(255,255,255,0.03)":"#fff",brd=`${hue}55`,txt=pal.ink,fw=600,sh="none"
          if(markCorrect){bg=dark?"rgba(26,74,158,0.22)":"rgba(26,74,158,0.11)";brd=pal.blue;txt=pal.blue;fw=800;sh="0 6px 20px rgba(26,74,158,0.26)"}
          else if(markWrong){bg=dark?"rgba(200,56,32,0.2)":"rgba(200,56,32,0.11)";brd="#c83820";txt="#c83820";sh="0 6px 20px rgba(200,56,32,0.2)"}
          return<motion.button key={i}
            initial={{opacity:0,y:14,scale:0.97}}
            animate={shaking?{opacity:1,y:0,scale:1,x:[0,-7,7,-5,5,0]}:{opacity:dimmed?0.55:1,y:0,scale:1,x:0}}
            transition={shaking?{x:{duration:0.42}}:{delay:0.06+i*0.07,type:"spring",stiffness:290,damping:22}}
            whileHover={solved||isW?{}:{y:-3,scale:1.02,boxShadow:`0 10px 24px ${hue}3d`}}
            whileTap={{scale:solved||isW?1:0.975}} onClick={()=>pick(i)}
            style={{textAlign:"left",padding:"0.95rem clamp(0.62rem, 2.9vw, 1.05rem)",borderRadius:16,
              border:`2px solid ${brd}`,background:bg,color:TXT(txt, dark),fontWeight:fw,
              fontSize:"1.3rem",lineHeight:1.4,cursor:solved||isW?"default":"pointer",
              fontFamily:"'Fraunces',serif",
              display:"flex",alignItems:"center",gap:"0.8rem",width:"100%",boxShadow:sh}}>
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",width:"clamp(30px, 8.4vw, 36px)",height:"clamp(30px, 8.4vw, 36px)",flexShrink:0,
              fontWeight:800,display:"flex",alignItems:"center",justifyContent:"center",borderRadius:12,
              background:markCorrect?pal.blueF:markWrong?"#c83820":`${hue}1f`,
              border:`1.5px solid ${markCorrect?pal.blue:markWrong?"#c83820":`${hue}80`}`,
              color:TXT((markCorrect||markWrong)?"#fff":hueT, dark)}}>
              {markCorrect?"✓":markWrong?"✗":String.fromCharCode(65+i)}
            </span>
            <span style={{minWidth:0}}>{fixExp(options[orig])}</span>
          </motion.button>
        })}
      </div>
      {/* Pi's reaction lives directly inside this feedback box, the one
          spot on screen guaranteed visible the instant an option is
          picked, because it is the box that pick just opened. It fires on
          every pick, right or wrong; once the correct option is picked
          the card stops accepting picks, so that panel stays. */}
      {lastPick!==null&&<motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
        className="kaus-ansx kaus-cardx" style={{position:"relative",marginTop:"1rem",padding:"1.05rem 1.2rem",borderRadius:12,
          background:solved?(dark?"rgba(26,74,158,0.12)":"rgba(26,74,158,0.11)"):(dark?"rgba(200,56,32,0.14)":"rgba(200,56,32,0.11)"),
          border:`2px solid ${solved?pal.blue:"#c83820"}`,
          boxShadow:solved?"0 6px 22px rgba(26,74,158,0.18)":"0 6px 22px rgba(200,56,32,0.15)"}}>
        <div style={{marginBottom:"0.7rem"}}>
          <Coach mood={solved?"correct":"wrong"} message={reaction||(solved?tr("That’s it.", "È quella."):tr("No, not that one.", "No, non quella."))} size={36} showBubble={true} autoSpeak dark={dark}/>
          {/* `lastPick` is the position ON SCREEN after the deal, so it is
              mapped back through the order before indexing a source-ordered
              list. */}
          {!solved && <WrongNote dark={dark}>
            {(wrongNotes && lastPick!==null && wrongNotes[shuffled[lastPick]]) || wrongNote}
          </WrongNote>}
        </div>
        {/* A labeled "why" header separates this block from the reaction
            above it, and the scoped `.mcq-explain` rule gives every
            <strong> already written into these explanations, the computed
            euro amounts, rates and conclusions, an automatic monospace
            with a coloured rule under it in ITS OWN inline color, so the
            numbers stand out of the prose around them without a single
            explanation string being rewritten. */}
        {/* The one sentence worth carrying away leads, at heading size,
            directly under Pi's reaction, and the working that explains
            where it comes from follows. A grey pill around every computed
            value cuts the sentence into pieces while telling the reader
            only that a number is a number, so the value keeps its
            monospace and gains a coloured rule underneath instead,
            staying inside the sentence that gives it its meaning. */}
        <div className="mcq-explain">
          <style>{`.mcq-explain strong { font-family:'DM Mono',monospace; font-weight:800; color:color-mix(in srgb, currentColor 26%, var(--emph, #2d5a4e)); }`}</style>
          {solved&&takeaway&&(
            <motion.div initial={{opacity:0,y:10}} animate={{opacity:1,y:0}}
              transition={{delay:0.3,duration:0.4,ease:"easeOut"}}
              style={{marginBottom:"0.9rem",borderRadius:16,overflow:"hidden",
                border:`2px solid ${pal.gold}`,
                background:dark?`${pal.gold}1e`:`${pal.gold}10`,
                boxShadow:dark?`0 10px 30px ${pal.gold}26`:`0 8px 24px ${pal.gold}1f`}}>
              <div style={{background:pal.goldF||pal.gold,padding:"0.62rem 1.1rem",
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
                  overflowWrap:"anywhere"}}>
                  {fixExp(takeaway)}
                </div>
              </div>
            </motion.div>
          )}
          <div style={{display:"flex",alignItems:"center",gap:"0.45rem",marginBottom:"0.6rem"}}>
            <span style={{fontSize:"1.12rem"}}>{solved?"📐":"↺"}</span>
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
              letterSpacing:"0.12em",textTransform:"uppercase",
              color:TXT(solved?pal.blue:"#c83820", dark)}}>{solved?tr("How it follows", "Come ne segue"):tr("Not that one", "Non quella")}</span>
          </div>
          <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75,fontFamily:"'Fraunces',serif"}}>
            {solved?fixExp(explanation):tr("Nothing is locked. Pick again.", "Niente è bloccato. Scegli di nuovo.")}
          </div>
        </div>
      </motion.div>}
    </div>
  )
}

//  Intro Slide (not numbered) 
function QF_Intro({next,dark}){
  const pal=P(dark)
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])

  // The one number the whole slide builds toward: a live-ticking balance,
  // counting up the way a dashboard total would, instead of sitting still
  // inside a static chart.
  const TARGET=149745
  // The statement is the answer to a question the slide never asked, so it
  // waits for one. `landed` also gives the SlideVerdict at the foot of the
  // slide something to read, which it never had.
  const[landed,setLanded]=useState(null)
  const introTally=useSlideTally()
  const[balance,setBalance]=useState(10000)
  // The count-up is the reveal, so it waits for the call. Run on mount it
  // printed the keyed answer, at hero size, directly above the question.
  useEffect(()=>{
    if(!landed) return
    const start=performance.now(), dur=2600, from=10000
    let raf
    function tick(now){
      const t=Math.min(1,(now-start)/dur)
      const eased=1-Math.pow(1-t,3)
      setBalance(Math.round(from+(TARGET-from)*eased))
      if(t<1) raf=requestAnimationFrame(tick)
    }
    raf=requestAnimationFrame(tick)
    return ()=>cancelAnimationFrame(raf)
  },[landed])

  // Real-world grounding, scrolling past like a market ticker tape rather
  // than sitting in a row of icon cards.
  const TICKER=[
    {sym:"IDX",text:tr("Index fund, 40yr hold", "Fondo indicizzato, 40 anni"),chg:"+7.0%",up:true},
    {sym:"MTG",text:tr("30-year mortgage payoff", "Estinzione di un mutuo trentennale"),chg:tr("amortised", "ammortizzato"),up:false},
    {sym:"BND",text:tr("Government bond pricing", "Prezzo dei titoli di Stato"),chg:tr("discounted", "attualizzato"),up:false},
    {sym:"OPT",text:tr("Options, priced to the cent", "Opzioni, prezzate al centesimo"),chg:"+/-",up:true},
    {sym:"PEN",text:tr("Retirement account growth", "Crescita del fondo pensione"),chg:"+7.0%",up:true},
  ]

  // The statement's line items: the core concept, that compounding beats
  // simple growth, delivered as itemized rows and not as a boxed callout.
  const LINES=[
    {label:tr("Opening balance", "Saldo iniziale"),value:tr("€10,000", "€10.000"),note:null},
    {label:tr("Rate applied", "Tasso applicato"),value:tr("7%/yr, compounding", "7% annuo, composto"),note:null},
    {label:tr("Term", "Durata"),value:tr("40 years", "40 anni"),note:null},
    {label:tr("vs. a savings account at 1%/yr", "contro un conto deposito all'1% annuo"),value:tr("€14,889", "€14.889"),note:"faded",dim:true},
    {label:tr("Net difference, same €10,000", "Differenza netta, stessi €10.000"),value:tr("€134,856", "€134.856"),note:"gold",gold:true},
    {label:tr("Assumption", "Ipotesi"),value:tr("7% nominal, held flat", "7% nominale, tenuto fisso"),note:tr("not a forecast", "non è una previsione")},
  ]

  return(
    <>
    <SlideIntro dark={dark} beats={[
      {mood:"idle",eyebrow:"Coach Pi",
       text:tr("One idea, that money has a time dimension, and it carries you the whole way to option pricing.", "Un'idea sola, che il denaro ha una dimensione temporale, e ti porta fino al prezzo delle opzioni.")},
    ]}/>
    <motion.div initial={{opacity:0}} animate={{opacity:1}} transition={{duration:0.5}}>

      {/* Eyebrow and hero statement, the same enlarged treatment as every
          other slide in the module, one notch bigger again because this
          is the module's opening statement. */}
      <SlideEyebrow dark={dark} accent={pal.blue} eyebrow={tr("Quantitative Finance", "Finanza quantitativa")} size="clamp(1.62rem,6.7vw,2.05rem)">{tr(<>
        You put €10,000 away and never touch it again.{" "}
        <span style={{color:pal.blueT}}>Forty years later, how much is there?</span></>, <>Metti via €10.000 e non li tocchi più. <span style={{color:pal.blueT}}>Quarant'anni dopo, quanto c'è?</span></>)}
      </SlideEyebrow>

      {/* THE STATEMENT, a bank-statement and dashboard panel. The hero is
          a live-ticking balance, and the core concept arrives as itemized
          rows on the statement, not as a separate callout card. */}
      <motion.div initial={{opacity:0,y:10}} animate={{opacity:1,y:0}} transition={{delay:0.15}}
        style={{borderRadius:12,overflow:"hidden",marginBottom:"1rem",
          border:`1.5px solid ${pal.bdr}`,
          boxShadow:dark?"0 6px 26px rgba(0,0,0,0.35)":"0 6px 26px rgba(0,0,0,0.08)"}}>

        {/* Statement header */}
        <div style={{padding:"0.6rem 1rem",background:dark?"#0c0e16":"#0e1420",
          display:"flex",alignItems:"center",justifyContent:"space-between"}}>
          {tr(<><span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",color:ON_NAVY.dim,
            letterSpacing:"0.12em",textTransform:"uppercase"}}>Growth Statement</span>
          <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",color:ON_NAVY.dim}}>40-YR PROJECTION</span></>, <><span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",color:ON_NAVY.dim,
            letterSpacing:"0.12em",textTransform:"uppercase"}}>Estratto di crescita</span><span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",color:ON_NAVY.dim}}>PROIEZIONE A 40 ANNI</span></>)}
        </div>

        {/* Live-ticking balance */}
        <div style={{padding:"1.1rem 1rem 0.8rem",textAlign:"center",
          background:dark?"#0c0e16":"#0e1420"}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",color:ON_NAVY.dim,
            letterSpacing:"0.08em",marginBottom:"0.3rem"}}>CURRENT BALANCE</div>
          {/* This balance is the hero of the opening slide, so it is set
              at 2.45rem, and the growth reading beside it is a live value
              meant to be watched climbing, so it gets real size too
              rather than reading as a footnote. */}
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.82rem,7.6vw,2.45rem)",fontWeight:800,color:"#fff",
            lineHeight:1.15,letterSpacing:"-0.02em"}}>
            {eur(balance)}
          </div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,color:ON_NAVY.gold,marginTop:"0.25rem"}}>{tr(<>
            ▲ +{Math.round((balance/10000-1)*1000)/10}% since year 0
          </>, <>▲ +{Math.round((balance/10000-1)*1000)/10}% dall'anno 0</>)}</div>
        </div>

        {/* Ticker tape: real-world grounding, scrolling past.
            `data-kaus-ticker` is for the probes. A marquee is a strip of
            text deliberately wider than its window, continuously moving
            through it, so at every instant part of it is outside the box
            and part is off the screen: ux/slideclip.mjs reported six CUT
            and six OFF-SCREEN here, all of them the thing working. The
            attribute says so in the DOM, the way `data-kaus-next` says
            which button is the way on, rather than leaving a probe to
            guess from a transform it cannot see. */}
        <div data-kaus-ticker="true"
          style={{overflow:"hidden",borderTop:`1px solid ${pal.blue}33`,borderBottom:`1px solid ${pal.blue}33`,
          background:dark?"#0a0c12":"#0a101c",padding:"0.5rem 0"}}>
          <motion.div animate={{x:["0%","-50%"]}} transition={{duration:16,ease:"linear",repeat:Infinity}}
            style={{display:"flex",gap:"1.6rem",width:"max-content"}}>
            {[...TICKER,...TICKER].map((t,i)=>(
              <div key={i} style={{display:"flex",alignItems:"center",gap:"0.5rem",flexShrink:0}}>
                <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,color:"#fff"}}>{t.sym}</span>
                <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.03rem",color:ON_NAVY.dim}}>{t.text}</span>
                <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,
                  color:t.up?ON_NAVY.gold:ON_NAVY.dim}}>{t.up?"▲":"·"} {t.chg}</span>
              </div>
            ))}
          </motion.div>
        </div>

        {/* Itemized lines: the core concept, delivered as statement rows,
            and held back until the reader has named a number of their own.
            Printed on arrival they are the whole claim of the module
            handed over before a single question. */}
        {!landed&&<div style={{background:dark?"#0f1119":"#fff",padding:"0.9rem 1rem 1rem"}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
            lineHeight:1.75,marginBottom:"0.6rem"}}>{tr(<>
            Before the statement prints, one number from you. It earns{" "}
            <strong style={{color:pal.blueT}}>7% a year</strong>, nothing goes in and nothing
            comes out. Where does it land?
          </>, <>Prima che l'estratto venga stampato, un numero da te. Rende il <strong style={{color:pal.blueT}}>7% all'anno</strong>, non entra niente e non esce niente. Dove arriva?</>)}</div>
          <div style={{display:"flex",flexDirection:"column",gap:"0.4rem"}}>
            {[["a",tr("€38,000, roughly four times the start", "€38.000, circa quattro volte la partenza")],
              ["b",tr("€75,000, roughly seven and a half times", "€75.000, circa sette volte e mezzo")],
              ["c",tr("€150,000, roughly fifteen times", "€150.000, circa quindici volte")]].map(([k,label])=>(
              <motion.button key={k} whileHover={{x:3}} whileTap={{scale:0.98}}
                onClick={()=>{setLanded(k); introTally.mark(k==="c", true)
                  playSound(k==="c"?"correct":"wrong")
                  coachSay(k==="c"?"correct":"wrong", k==="c"
                    ? tr("Fifteen times over, not four. Money that compounds does not add up, it piles up.", "Quindici volte tanto, non quattro. Il denaro che si capitalizza non si somma, si accumula.")
                    : tr("It goes further than that, and by a long way. Interest earning interest is the whole difference, and this chapter is about the size of it.", "Va oltre, e di molto. Gli interessi che fruttano interessi sono tutta la differenza, e questo capitolo parla della sua grandezza."))}}
                style={{textAlign:"left",padding:"0.6rem 0.9rem",borderRadius:12,cursor:"pointer",
                  border:`2px solid ${pal.blue}55`,background:"transparent",
                  color:TXT(pal.blue, dark),fontFamily:"'DM Mono',monospace",
                  fontSize:"1.12rem",fontWeight:700,lineHeight:1.45}}>
                {label}
              </motion.button>
            ))}
          </div>
        </div>}
        {landed&&<div style={{background:dark?"#0f1119":"#fff",padding:"0.3rem 1rem 0.5rem"}}>
          {LINES.map((l,i)=>(
            <motion.div key={l.label} initial={{opacity:0,x:-8}} animate={{opacity:1,x:0}} transition={{delay:0.5+i*0.12}}
              style={{display:"flex",justifyContent:"space-between",gap:"0.8rem",
                padding:"0.55rem 0",borderBottom:i<LINES.length-1?`1px dashed ${pal.bdr}`:"none"}}>
              {/* These rows ARE the concept of the slide, compounding
                  against simple growth, so they sit at the body floor,
                  with the difference row, the whole point of the
                  statement, taken up to hero scale so the gap reads
                  before the labels do. */}
              <span style={{fontFamily:"'Fraunces',serif",fontSize:l.gold?"1.18rem":"1.15rem",
                color:TXT(l.gold?pal.ink:pal.ink2, dark),fontStyle:l.dim?"italic":"normal",fontWeight:l.gold?700:400,
                lineHeight:1.4}}>{l.label}</span>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:l.gold?"1.5rem":"1.15rem",fontWeight:800,
                color:TXT(l.gold?pal.gold:l.dim?pal.ink2:pal.ink, dark),whiteSpace:"nowrap"}}>{l.value}</span>
            </motion.div>
          ))}
        </div>}
      </motion.div>

      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
        lineHeight:1.85,marginBottom:"1.3rem"}}>
        {/* WHAT THE TAIL OF THIS SENTENCE USED TO DO. It said "plus the eight
            ideas modern finance stacks on top of it. Nothing needed
            beforehand. Every idea here gets built from scratch", which is a
            count of the chapter's slides and a reassurance about its
            prerequisites, handed to somebody who is looking at a €120,000
            gap and wants to know where it came from. The gap is the only
            question on this screen, so the sentence ends on it. */}{tr(<>
        Same €10,000. Same 40 years. The whole gap comes from <strong style={{color:pal.blueT}}>one equation</strong>{" "}
        applied without flinching, and nobody in this picture did anything clever. One of the two
        accounts was simply left somewhere that multiplies.
      </>, <>Stessi €10.000. Stessi 40 anni. Tutto il divario viene da <strong style={{color:pal.blueT}}>un'equazione</strong> applicata senza battere ciglio, e nessuno in questo quadro ha fatto niente di furbo. Uno dei due conti è stato semplicemente lasciato in un posto che moltiplica.</>)}</div>

      <SlideVerdict dark={dark}/>
      <Next dark={dark} onClick={next} label={tr("Two euros that only look alike →", "Due euro che sembrano soltanto uguali →")}/>
    </motion.div>
    </>
  )
}

//  S1: Time Value of Money 
function QF_S1({next,dark}){
  const pal=P(dark)
  const[choice,setChoice]=useState(null)
  /* One amount makes both trips through the panel below, which is what
     turns the two results into a comparison a reader can be wrong about:
     `pred` holds that prediction and `ran` is the commitment that lets
     the arithmetic speak. Two unrelated amounts run from their defaults
     the moment the panel appears compare nothing. */
  const[amt,setAmt]=useState(1000)
  const[amtStr,setAmtStr]=useState("1000")
  const[rate,setRate]=useState(7)
  const[years,setYears]=useState(5)
  const[pred,setPred]=useState(null)
  const[ran,setRan]=useState(false)
  // The two forced calls on this slide are its questions, and neither
  // reported anything, which left a SlideVerdict below that could never
  // render.
  // Two independent questions, so two counters: one instance shares a single
  // `done` flag and would score the pair as one.
  const choiceTally=useSlideTally()
  const predTally=useSlideTally()
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",9000)},[])

  function submit(){
    const v=parseInt(amtStr.replace(/\D/g,""))
    if(!isNaN(v)&&v>0)setAmt(v)
  }

  const growth=Math.pow(1+rate/100,years)
  const fwdVal=amt*growth
  const backVal=amt/growth
  const gain=fwdVal-amt
  const loss=amt-backVal

  return<>
    <SlideIntro dark={dark} beats={[
      {mood:"idle",eyebrow:"Coach Pi",
       text:tr("A euro today can grow; a euro next year cannot. That gap is why interest rates exist.", "Un euro oggi può crescere; un euro l'anno prossimo no. Quel divario è il motivo per cui esistono i tassi di interesse.")},
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}}>
      <SlideEyebrow dark={dark} accent={pal.blue} eyebrow={tr("Time Value of Money", "Valore temporale del denaro")}>{tr(<>
        Would you rather have<br/>
        <span style={{color:pal.blueT}}>€1,000 today or €1,000 in a year?</span></>, <>Preferiresti avere<br/><span style={{color:pal.blueT}}>€1.000 oggi o €1.000 tra un anno?</span></>)}
      </SlideEyebrow>
      {/* Two dense paragraphs carrying five beats between them become one
          lead line and one card per beat, with nothing cut. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:600,color:pal.ink,
        lineHeight:1.6,marginBottom:"0.7rem"}}>{tr(<>
        Almost everyone says today. Almost nobody can say precisely why.
      </>, <>Quasi tutti dicono oggi. Quasi nessuno sa dire esattamente perché.</>)}</div>
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(196px, 100%), 1fr))",gap:"0.6rem",marginBottom:"0.9rem"}}>
        {[
          {col:pal.gold,head:tr("Not impatience", "Non è impazienza"),
           body:<>{tr(<>Money in your hand can be invested, and investment earns a return.</>, <>I soldi che hai in mano si possono investire, e un investimento rende.</>)}</>},
          {col:pal.blue,head:tr("Different quantities", "Grandezze diverse"),
           body:<>{tr(<>A euro today and a euro in a year only look alike because they share a number.</>, <>Un euro oggi e un euro tra un anno sembrano uguali solo perché condividono un numero.</>)}</>},
        ].map(({col,head,body})=>(
          <div key={head} style={{borderRadius:12,padding:"0.8rem 0.95rem",
            border:`2px solid ${col}`,background:dark?`${col}14`:`${col}08`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
              letterSpacing:"0.09em",textTransform:"uppercase",color:TXT(col, dark),marginBottom:"0.3rem"}}>{head}</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.6}}>{body}</div>
          </div>
        ))}
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
        lineHeight:1.8,marginBottom:"1rem"}}>{tr(<>
        That money has a time dimension is the single axiom under every interest rate,
        every mortgage, every bond price and every investment decision ever made.
      </>, <>Che il denaro abbia una dimensione temporale è l'unico assioma sotto ogni tasso di interesse, ogni mutuo, ogni prezzo di obbligazione e ogni decisione di investimento mai presa.</>)}</div>
    </motion.div>

    {/* THE SLIDE'S TWO FORMULAS WERE BEHIND THIS CHOICE. {!choice} /
        {choice} hid the PV/FV/r/t legend, the compounding card, the
        discounting card and both worked lines, which is everything the
        slide teaches, and the question deleted itself on top of that. The
        question stays, with the pick marked; what follows it still waits
        for it, as it should. */}
    {/* The decision */}
    {<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}
      style={{borderRadius:12,overflow:"hidden",marginBottom:"0.85rem",
        border:`2px solid ${pal.blue}45`,
        boxShadow:dark?`0 6px 24px ${pal.blue}18`:`0 4px 16px ${pal.blue}0e`}}>
      <div className="kaus-cardx" style={{padding:"0.85rem 1.1rem",
        background:dark?"linear-gradient(135deg,#0c0e16,#101828)":"linear-gradient(135deg,#f0f4fc,#c8d8f4)",
        borderBottom:`1.5px solid ${pal.blue}28`}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:700,color:pal.ink}}>{tr(<>
          Someone offers you a choice: €1,000 today, or €1,400 in five years.
          You can invest at 7% per year. Which do you take?
        </>, <>Qualcuno ti offre una scelta: €1.000 oggi, o €1.400 tra cinque anni. Puoi investire al 7% annuo. Che cosa prendi?</>)}</div>
      </div>
      <div className="kaus-cardx" style={{padding:"0.85rem 1.1rem",background:dark?"#0e1018":"#fafcff",
        display:"flex",gap:"0.5rem"}}>
        {/* Only the coloured edge is wanted here, so `border` is declared
            once in the style object below. A second `border` key is dead
            weight that reads as a deliberate reset. */}
        {/* THE MONEY ON ONE LINE, THE WHEN ON THE NEXT, ON PURPOSE. Both
            labels used to be a single monospace string, and in a half-column
            on a phone "€1,000 today" ran to two lines and "€1,400 in 5 years"
            to three, each breaking wherever the width happened to run out:
            one button two lines tall, the other three, on the one choice the
            slide asks the reader to make. The split is now deliberate and the
            same in both, so the two amounts sit on the same line as each
            other and the two timings underneath them, which is the comparison
            the question is actually about. */}
        {[
          {id:"now",amount:tr("€1,000", "€1.000"),when:tr("today", "oggi"),col:pal.gold},
          {id:"later",amount:tr("€1,400", "€1.400"),when:tr("in 5 years", "tra 5 anni"),col:pal.blue},
        ].map(({id,amount,when,col})=>(
          <motion.button key={id} whileHover={{scale:1.04,y:-2}} whileTap={{scale:0.96}}
            onClick={()=>{if(choice===null)choiceTally.mark(id==="now", true);setChoice(id)}}
            style={{flex:1,padding:"0.9rem 0.6rem",borderRadius:12,cursor:"pointer",
              background:dark?`${col}14`:`${col}09`,border:`2px solid ${col}45`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.4rem",fontWeight:800,
              whiteSpace:"nowrap",color:TXT(col, dark),lineHeight:1.2}}>{amount}</div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700,
              whiteSpace:"nowrap",color:pal.ink2,marginTop:"0.12rem"}}>{when}</div>
          </motion.button>
        ))}
      </div>
    </motion.div>}

    {choice&&<>
    {/* Verdict */}
    <motion.div initial={{opacity:0,scale:0.97}} animate={{opacity:1,scale:1}}
      style={{borderRadius:12,overflow:"hidden",marginBottom:"0.75rem",
        border:`2px solid ${pal.blue}50`}}>
      <div style={{padding:"0.75rem 1.1rem",
        background:dark?"linear-gradient(135deg,#0c0e16,#101828)":"linear-gradient(135deg,#f0f4fc,#c8d8f4)",
        borderBottom:`1.5px solid ${pal.blue}28`}}>
        {/* The verdict on the decision the reader just made is the answer
            to the slide's opening question, so it leads at heading size
            instead of being the smallest text in its own card. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:700,
          color:pal.blueT,marginBottom:"0.3rem",lineHeight:1.35}}>
          {choice==="now"?tr("✓ Correct. Take the €1,000 today.", "✓ Corretto. Prendi i €1.000 oggi."):tr("€1,000 today is actually the better deal.", "€1.000 oggi sono in realtà l'affare migliore.")}
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.78}}>{tr(<>
          At 7%, €1,000 invested today grows to{" "}
          <strong style={{color:pal.blueT}}>€1,403</strong> in five years, more than
          the €1,400 offer. The question is always: what is the alternative worth <em>today</em>?
        </>, <>Al 7%, €1.000 investiti oggi diventano <strong style={{color:pal.blueT}}>€1.403</strong> in cinque anni, più dell'offerta da €1.400. La domanda è sempre: quanto vale l'alternativa <em>oggi</em>?</>)}</div>
      </div>
      <div className="kaus-cardx" style={{padding:"0.85rem 1.1rem",background:dark?"#0e1018":"#fafcff",
        display:"flex",flexDirection:"column",gap:"0.45rem"}}>

        {/* Notation legend first */}
        <div style={{borderRadius:12,overflow:"hidden",marginBottom:"0.5rem",
          border:`1.5px solid ${pal.bdr}`}}>
          <div style={{padding:"0.45rem 0.9rem",
            background:dark?"rgba(255,255,255,0.03)":"rgba(0,0,0,0.02)",
            borderBottom:`1px solid ${pal.bdr}`,
            fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,
            color:pal.ink2,textTransform:"uppercase",letterSpacing:"0.08em"}}>{tr(<>
            Notation
          </>, <>Notazione</>)}</div>
          <div style={{padding:"0.65rem 0.9rem",background:dark?"rgba(0,0,0,0.12)":"#fff",
            display:"flex",flexDirection:"column",gap:"0.28rem"}}>
            {[
              {s:"PV",col:pal.gold, d:tr("Present Value: what money is worth today", "Valore attuale: quanto valgono i soldi oggi")},
              {s:"FV",col:pal.blue, d:tr("Future Value: what money becomes over time", "Valore futuro: che cosa diventano i soldi nel tempo")},
              {s:"r", col:pal.teal, d:tr("rate: annual return or interest rate, as a decimal", "tasso: rendimento annuo o tasso di interesse, in forma decimale")},
              {s:"t", col:pal.red,  d:tr("time: number of years", "tempo: numero di anni")},
            ].map(({s,col,d})=>(
              <div key={s} style={{display:"flex",alignItems:"center",gap:"0.65rem"}}>
                <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,
                  color:TXT(col, dark),width:24,flexShrink:0}}>{s}</span>
                <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink}}>{d}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Two operations, each rendered explicitly for full color
            control. */}
        <div style={{display:"flex",flexDirection:"column",gap:"0.55rem"}}>

          {/* Compounding */}
          <div style={{borderRadius:12,overflow:"hidden",border:`2px solid ${pal.blue}50`}}>
            <div style={{padding:"0.6rem 1rem",
              background:dark?"linear-gradient(135deg,#0c0e16,#101828)":"linear-gradient(135deg,#f0f4fc,#c8d8f4)",
              borderBottom:`1.5px solid ${pal.blue}30`,
              display:"flex",justifyContent:"space-between",alignItems:"center"}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,color:pal.blueT}}>{tr(<>Compounding</>, <>Capitalizzazione</>)}</div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.03rem",color:pal.ink2,fontStyle:"italic"}}>{tr(<>Today → Future</>, <>Oggi → Futuro</>)}</div>
            </div>
            <div style={{padding:"0.85rem 1rem",background:dark?"#0e1018":"#fff",
              display:"flex",flexDirection:"column",gap:"0.5rem"}}>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.82}}>{tr(<>
                You have money now. You want to know what it becomes after{" "}
                <strong style={{color:pal.redT}}>t</strong> years of growth at rate{" "}
                <strong style={{color:pal.tealT}}>r</strong>.
              </>, <>Hai dei soldi adesso. Vuoi sapere che cosa diventano dopo <strong style={{color:pal.redT}}>t</strong> anni di crescita al tasso <strong style={{color:pal.tealT}}>r</strong>.</>)}</div>
              {/* Formula with colored components */}
              <div style={{fontFamily:"'DM Mono',monospace",fontWeight:700,
                fontSize:"clamp(1.75rem,7.2vw,2.3rem)",lineHeight:1.1,display:"flex",alignItems:"baseline",
                flexWrap:"wrap",gap:"0.08em",padding:"0.5rem 0.8rem",borderRadius:12,
                background:dark?`${pal.blue}12`:`${pal.blue}08`}}>
                <span style={{color:pal.blueT}}>FV</span>
                <span style={{color:pal.ink2,margin:"0 0.18em",fontSize:"1.2rem"}}>=</span>
                <span style={{color:pal.goldT}}>PV</span>
                <span style={{color:pal.ink2,margin:"0 0.12em"}}>×</span>
                <span style={{color:pal.ink2}}>(1 +</span>
                <span style={{color:pal.tealT,margin:"0 0.05em"}}>r</span>
                <span style={{color:pal.ink2}}>)</span>
                <sup style={{color:pal.redT,fontSize:"0.93rem",position:"relative",top:"-0.7em",lineHeight:0}}>t</sup>
              </div>
              {/* The worked line is the proof that the formula above it
                  does what the sentence claims, so it is set at 1.2rem
                  rather than below the body floor. */}
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",
                padding:"0.4rem 0.8rem",borderRadius:9,
                background:dark?"rgba(255,255,255,0.03)":"rgba(0,0,0,0.02)",
                border:`1px solid ${pal.bdr}`}}>
                {tr(<><span style={{color:pal.goldT}}>€1,000</span>
                <span style={{color:pal.ink2}}>{" "}×{" "}</span>
                <span style={{color:pal.tealT}}>1.07</span>
                <sup style={{color:pal.redT,fontSize:"0.93rem",position:"relative",top:"-0.5em",lineHeight:0}}>5</sup>
                <span style={{color:pal.ink2}}>{" "}={" "}</span>
                <span style={{color:pal.blueT,fontWeight:700}}>€1,403</span>
                <span style={{color:pal.ink2,fontFamily:"'Fraunces',serif",
                  fontSize:"0.93rem",marginLeft:"0.5em",fontStyle:"italic"}}>in 5 years</span></>, <><span style={{color:pal.goldT}}>€1.000</span><span style={{color:pal.ink2}}> × </span><span style={{color:pal.tealT}}>1,07</span><sup style={{color:pal.redT,fontSize:"0.93rem",position:"relative",top:"-0.5em",lineHeight:0}}>5</sup><span style={{color:pal.ink2}}> = </span><span style={{color:pal.blueT,fontWeight:700}}>€1.403</span><span style={{color:pal.ink2,fontFamily:"'Fraunces',serif",
                  fontSize:"0.93rem",marginLeft:"0.5em",fontStyle:"italic"}}>tra 5 anni</span></>)}
              </div>
            </div>
          </div>

          {/* Discounting */}
          <div style={{borderRadius:12,overflow:"hidden",border:`2px solid ${pal.gold}50`}}>
            <div style={{padding:"0.6rem 1rem",
              background:dark?"linear-gradient(135deg,#16120a,#28200e)":"linear-gradient(135deg,#fdfaf0,#f4e8c0)",
              borderBottom:`1.5px solid ${pal.gold}30`,
              display:"flex",justifyContent:"space-between",alignItems:"center"}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,color:pal.goldT}}>{tr(<>Discounting</>, <>Attualizzazione</>)}</div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.03rem",color:pal.ink2,fontStyle:"italic"}}>{tr(<>Future → Today</>, <>Futuro → Oggi</>)}</div>
            </div>
            <div style={{padding:"0.85rem 1rem",background:dark?"#0e1018":"#fff",
              display:"flex",flexDirection:"column",gap:"0.5rem"}}>
              {/* Four beats, the promise, the question, the equivalence
                  and the name of the operation, split into a lead
                  question and one demoted line per beat rather than five
                  flat lines. Nothing is cut, and the wording of the
                  equivalence claim is verbatim. */}
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,
                color:pal.ink,lineHeight:1.5}}>{tr(<>
                Someone promises you €1,400 in 5 years. What is that promise worth <em>today</em>?
              </>, <>Qualcuno ti promette €1.400 tra 5 anni. Quanto vale quella promessa <em>oggi</em>?</>)}</div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:600,color:pal.ink,lineHeight:1.72}}>{tr(<>
                Not €1,400: if you had €998.18 right now and invested it at 7%,
                you would reach exactly €1,400 in 5 years.
                The two amounts are <strong style={{color:pal.goldT}}>equivalent</strong>.
              </>, <>Non €1.400: se avessi €998,18 adesso e li investissi al 7%, arriveresti esattamente a €1.400 in 5 anni. Le due somme sono <strong style={{color:pal.goldT}}>equivalenti</strong>.</>)}</div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.72}}>{tr(<>
                Discounting just converts the future number into its present-day counterpart.
              </>, <>Attualizzare converte semplicemente il numero futuro nel suo corrispondente di oggi.</>)}</div>
              {/* Formula */}
              <div style={{fontFamily:"'DM Mono',monospace",fontWeight:700,
                fontSize:"clamp(1.75rem,7.2vw,2.3rem)",lineHeight:1.1,display:"flex",alignItems:"baseline",
                flexWrap:"wrap",gap:"0.08em",padding:"0.5rem 0.8rem",borderRadius:12,
                background:dark?`${pal.gold}12`:`${pal.gold}08`}}>
                <span style={{color:pal.goldT}}>PV</span>
                <span style={{color:pal.ink2,margin:"0 0.18em",fontSize:"1.2rem"}}>=</span>
                <span style={{color:pal.blueT}}>FV</span>
                <span style={{color:pal.ink2,margin:"0 0.12em"}}>÷</span>
                <span style={{color:pal.ink2}}>(1 +</span>
                <span style={{color:pal.tealT,margin:"0 0.05em"}}>r</span>
                <span style={{color:pal.ink2}}>)</span>
                <sup style={{color:pal.redT,fontSize:"0.93rem",position:"relative",top:"-0.7em",lineHeight:0}}>t</sup>
              </div>
              {/* Same raise as the compounding worked line above. */}
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",
                padding:"0.4rem 0.8rem",borderRadius:9,
                background:dark?"rgba(255,255,255,0.03)":"rgba(0,0,0,0.02)",
                border:`1px solid ${pal.bdr}`}}>
                {tr(<><span style={{color:pal.blueT}}>€1,400</span>
                <span style={{color:pal.ink2}}>{" "}÷{" "}</span>
                <span style={{color:pal.tealT}}>1.07</span>
                <sup style={{color:pal.redT,fontSize:"0.93rem",position:"relative",top:"-0.5em",lineHeight:0}}>5</sup>
                <span style={{color:pal.ink2}}>{" "}={" "}</span>
                <span style={{color:pal.goldT,fontWeight:700}}>€998</span>
                <span style={{color:pal.ink2,fontFamily:"'Fraunces',serif",
                  fontSize:"0.93rem",marginLeft:"0.5em",fontStyle:"italic"}}>today</span></>, <><span style={{color:pal.blueT}}>€1.400</span><span style={{color:pal.ink2}}> ÷ </span><span style={{color:pal.tealT}}>1,07</span><sup style={{color:pal.redT,fontSize:"0.93rem",position:"relative",top:"-0.5em",lineHeight:0}}>5</sup><span style={{color:pal.ink2}}> = </span><span style={{color:pal.goldT,fontWeight:700}}>€998</span><span style={{color:pal.ink2,fontFamily:"'Fraunces',serif",
                  fontSize:"0.93rem",marginLeft:"0.5em",fontStyle:"italic"}}>oggi</span></>)}
              </div>
            </div>
          </div>

        </div>

        <div style={{padding:"0.6rem 0.85rem",borderRadius:12,
          background:dark?`${pal.blue}0e`:`${pal.blue}07`,borderLeft:`3px solid ${pal.blue}`,
          fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.78}}>{tr(<>
          The discount rate r is <strong style={{color:pal.blueT}}>the price of time: the return you give up by accepting
          a future payment instead of a present one</strong>. Every argument in finance is,
          underneath, an argument about what r should be.
        </>, <>Il tasso di sconto r è <strong style={{color:pal.blueT}}>il prezzo del tempo: il rendimento a cui rinunci accettando un pagamento futuro invece di uno presente</strong>. Ogni discussione in finanza è, sotto sotto, una discussione su quanto dovrebbe valere r.</>)}</div>
      </div>
    </motion.div>

    {/* The reader has to say which trip carries the money further before
        any arithmetic runs, and the setting is dealt, 1,000 euro at 7%
        for five years, rather than chosen. Result cards rendering from
        their own defaults the instant the verdict opens leave Calculate
        retyping a number already on screen, and two unrelated amounts
        leave nothing to compare. One amount makes both trips. The
        near-equal 403 and 402 euro in the two teaching cards above make
        "neither, they are inverse moves" the natural answer, so the
        reveal has something real to overturn: the gap is the growth
        factor itself, which the dials then go on demonstrating at every
        rate and every horizon. */}
    <div style={{borderRadius:12,overflow:"hidden",marginBottom:"0.85rem",
      border:`2px solid ${pal.blue}40`}}>
      <div style={{padding:"0.65rem 1rem",
        background:dark?"linear-gradient(135deg,#0c0e16,#101828)":"linear-gradient(135deg,#f0f4fc,#c8d8f4)",
        borderBottom:`1.5px solid ${pal.blue}28`,
        fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,
        color:pal.blueT}}>{tr(<>
        One amount, both directions
      </>, <>Una somma, in entrambe le direzioni</>)}</div>
      <div style={{padding:"0.9rem 1rem",background:dark?"#0e1018":"#fff",
        display:"flex",flexDirection:"column",gap:"0.65rem"}}>

        {/* The dealt setting lives with the question and leaves with it: once
            the dials are unlocked, €1,000 at 7% for five years is no longer
            what the cards are showing. */}
        {!ran&&<>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.8}}>{tr(<>
            Send the same €1,000 both ways at 7% for five years:{" "}
            <strong style={{color:pal.blueT}}>grown forward</strong>, and the promise of{" "}
            <strong style={{color:pal.goldT}}>€1,000 arriving in five years</strong> pulled back to today.
            One factor, 1.07⁵, does both journeys.
          </>, <>Manda gli stessi €1.000 in entrambi i versi al 7% per cinque anni: <strong style={{color:pal.blueT}}>fatti crescere in avanti</strong>, e la promessa di <strong style={{color:pal.goldT}}>€1.000 in arrivo tra cinque anni</strong> riportata a oggi. Un solo fattore, 1,07⁵, fa entrambi i viaggi.</>)}</div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,
            color:pal.ink,lineHeight:1.5}}>{tr(<>
            Which journey ends up <b style={{color:pal.blueT}}>further from €1,000</b>, counted in euros?
          </>, <>Quale viaggio finisce <b style={{color:pal.blueT}}>più lontano da €1.000</b>, contando in euro?</>)}</div>
          <div style={{display:"flex",flexDirection:"column",gap:"0.4rem"}}>
            {[
              {id:"fwd", t:tr("Forward. Growing adds more than discounting takes away.", "In avanti. Crescere aggiunge più di quanto attualizzare toglie.")},
              {id:"back",t:tr("Back. Discounting takes away more than growing adds.", "All'indietro. Attualizzare toglie più di quanto crescere aggiunge.")},
              {id:"same",t:tr("Neither. One multiplies by the factor and the other divides by it, so the two moves are the same size.", "Nessuno dei due. Uno moltiplica per il fattore e l'altro divide per esso, quindi le due mosse hanno la stessa grandezza.")},
            ].map(({id,t})=>(
              <motion.button key={id} whileHover={{scale:1.01,x:2}} whileTap={{scale:0.985}}
                onClick={()=>setPred(id)}
                style={{textAlign:"left",padding:"0.65rem 0.85rem",borderRadius:12,cursor:"pointer",
                  fontFamily:"'Fraunces',serif",fontSize:"1.2rem",lineHeight:1.62,color:pal.ink,
                  background:pred===id?(dark?`${pal.blue}18`:`${pal.blue}0c`):(dark?"rgba(255,255,255,0.03)":"rgba(0,0,0,0.02)"),
                  border:`2px solid ${pred===id?pal.blue:pal.bdr}`}}>
                {t}
              </motion.button>
            ))}
          </div>
          <motion.button whileHover={pred?{scale:1.02,y:-1}:{}} whileTap={pred?{scale:0.97}:{}}
            onClick={()=>{if(!pred||ran)return; predTally.mark(pred==="fwd", true); setRan(true)}}
            style={{width:"100%",padding:"0.75rem",borderRadius:12,border:"none",
              cursor:pred?"pointer":"default",opacity:pred?1:0.45,
              background:pal.blueF,color:"#fff",fontFamily:"'Fraunces',serif",
              fontSize:"1.12rem",fontWeight:700,
              boxShadow:pred?`0 4px 14px ${pal.blue}44`:"none"}}>
            {pred?tr("Commit, and run both →", "Impegnati, e falli partire entrambi →"):tr("Pick one to commit to", "Scegline una a cui impegnarti")}
          </motion.button>
        </>}

        {ran&&<motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
          style={{display:"flex",flexDirection:"column",gap:"0.65rem"}}>

          {/* The verdict on what they said, before any working */}
          <div style={{padding:"0.65rem 0.9rem",borderRadius:12,
            borderLeft:`3px solid ${pred==="fwd"?pal.teal:pal.gold}`,
            background:pred==="fwd"?(dark?`${pal.teal}12`:`${pal.teal}0a`):(dark?`${pal.gold}12`:`${pal.gold}0a`),
            fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.78}}>
            {pred==="fwd"
              ?<>{tr(<><strong style={{color:pal.tealT}}>Forward, and you called it.</strong> The margin is not arbitrary either: it is the growth factor itself.</>, <><strong style={{color:pal.tealT}}>In avanti, e l'avevi detto.</strong> Nemmeno il margine è arbitrario: è il fattore di crescita stesso.</>)}</>
              :pred==="back"
              ?<>{tr(<><strong style={{color:pal.goldT}}>Forward, in fact.</strong> Dividing takes a smaller bite than multiplying adds, and the two figures below say by exactly how much.</>, <><strong style={{color:pal.goldT}}>In avanti, in realtà.</strong> Dividere toglie un morso più piccolo di quanto moltiplicare aggiunge, e le due cifre qui sotto dicono esattamente di quanto.</>)}</>
              :<>{tr(<><strong style={{color:pal.goldT}}>Forward, by a clear margin.</strong> Multiplying and dividing by one factor undo each other, which is not the same as moving the same distance: each acts on a different amount.</>, <><strong style={{color:pal.goldT}}>In avanti, con un margine chiaro.</strong> Moltiplicare e dividere per lo stesso fattore si annullano a vicenda, il che non è lo stesso che spostarsi della stessa distanza: ognuno agisce su una somma diversa.</>)}</>}
          </div>

          {/* Both trips, side by side, from the one amount */}
          <div style={{display:"flex",gap:"0.5rem",flexWrap:"wrap"}}>
            {[
              {k:"fwd",head:tr("Forward", "In avanti"),sub:tr("today → later", "oggi → dopo"),col:pal.blue,op:"×",
               val:fwdVal,foot:tr(`+${eur(Math.round(gain))} added`, `+${eur(Math.round(gain))} aggiunti`)},
              {k:"back",head:tr("Back", "Indietro"),sub:tr("later → today", "dopo → oggi"),col:pal.gold,op:"÷",
               val:backVal,foot:tr(`−${eur(Math.round(loss))} taken off`, `−${eur(Math.round(loss))} tolti`)},
            ].map(({k,head,sub,col,op,val,foot})=>(
              <div key={k} style={{flex:1,minWidth:148,borderRadius:12,overflow:"hidden",
                border:`1.5px solid ${col}45`}}>
                <div style={{padding:"0.4rem 0.85rem",background:dark?`${col}10`:`${col}07`,
                  borderBottom:`1px solid ${col}25`,display:"flex",flexWrap:"wrap",
                  justifyContent:"space-between",alignItems:"baseline",gap:"0.35rem"}}>
                  <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
                    fontWeight:700,color:TXT(col, dark)}}>{head}</span>
                  <span style={{fontFamily:"'Fraunces',serif",fontSize:"0.93rem",
                    color:pal.ink2,fontStyle:"italic"}}>{sub}</span>
                </div>
                {/* The two readouts the reader is told to watch while
                    turning the dials both carry the point, so the
                    substitution line and the gap sit at the body floor.
                    The gap line wears its card's colour, so the euro
                    figure and the amount it moved read as one thing. */}
                <div style={{padding:"0.65rem 0.9rem",background:dark?"rgba(0,0,0,0.12)":"#fff"}}>
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",color:pal.ink2}}>
                    {eur(amt)} {op} (1.{String(rate).padStart(2,"0")}){sup(years)} =
                  </div>
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:"2rem",
                    fontWeight:800,color:TXT(col, dark),lineHeight:1.2}}>{eur(Math.round(val))}</div>
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",
                    fontWeight:700,color:TXT(col, dark)}}>{foot}</div>
                </div>
              </div>
            ))}
          </div>

          <div style={{padding:"0.65rem 0.9rem",borderRadius:12,
            background:dark?`${pal.blue}0e`:`${pal.blue}07`,borderLeft:`3px solid ${pal.blue}`,
            fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.78}}>
            {tr(<><strong style={{color:pal.blueT}}>{eur(Math.round(gain))}</strong> ÷{" "}
            <strong style={{color:pal.goldT}}>{eur(Math.round(loss))}</strong> ={" "}
            <strong style={{color:pal.tealT}}>{(gain/loss).toFixed(3)}</strong>, and the growth factor
            (1+r)ᵗ is <strong style={{color:pal.tealT}}>{growth.toFixed(3)}</strong>. The same one.
            Both journeys move by the same share of something, and forward that something is the
            money you are holding, while back it is the smaller sum you would need today.
          </>, <><strong style={{color:pal.blueT}}>{eur(Math.round(gain))}</strong> ÷ <strong style={{color:pal.goldT}}>{eur(Math.round(loss))}</strong> = <strong style={{color:pal.tealT}}>{(gain/loss).toFixed(3).replace(".", ",")}</strong>, e il fattore di crescita (1+r)ᵗ è <strong style={{color:pal.tealT}}>{growth.toFixed(3).replace(".", ",")}</strong>. Lo stesso. Entrambi i viaggi si spostano della stessa quota di qualcosa, e in avanti quel qualcosa sono i soldi che hai in mano, mentre all'indietro è la somma più piccola che ti servirebbe oggi.</>)}</div>

          {/* Dials, now that there is a claim for them to test */}
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.72}}>{tr(<>
            Change the amount, the rate, the horizon. Both figures move, and their ratio lands on the
            factor every single time.
          </>, <>Cambia la somma, il tasso, l'orizzonte. Entrambe le cifre si muovono, e il loro rapporto finisce sul fattore ogni singola volta.</>)}</div>
          <div style={{display:"flex",gap:"0.5rem",flexWrap:"wrap",alignItems:"flex-end"}}>
            <div style={{flex:1,minWidth:130}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,
                color:pal.ink2,textTransform:"uppercase",marginBottom:"0.3rem"}}>{tr(<>Amount (€)</>, <>Somma (€)</>)}</div>
              <input value={amtStr} aria-label={tr("Amount in euros", "Somma in euro")}
                onChange={e=>setAmtStr(e.target.value.replace(/\D/g,"").slice(0,7))}
                onKeyDown={e=>{if(e.key==="Enter")submit()}}
                inputMode="numeric"
                style={{width:"100%",padding:"0.5rem 0.65rem",borderRadius:9,
                  border:`2px solid ${pal.bdr}`,background:dark?"#12141c":"#fff",
                  color:pal.ink,fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",
                  fontWeight:700,outline:"none",textAlign:"center",boxSizing:"border-box"}}/>
            </div>
            <motion.button whileHover={{scale:1.04,y:-1}} whileTap={{scale:0.95}}
              onClick={submit}
              style={{padding:"0.55rem 1.1rem",borderRadius:9,border:"none",cursor:"pointer",
                background:pal.blueF,color:"#fff",fontFamily:"'DM Mono',monospace",
                fontSize:"1.12rem",fontWeight:700,
                boxShadow:`0 4px 14px ${pal.blue}44`}}>
              Use it →
            </motion.button>
          </div>
          <div style={{display:"flex",gap:"0.5rem",flexWrap:"wrap",alignItems:"flex-end"}}>
            <div style={{flex:1}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,
                color:pal.tealT,textTransform:"uppercase",marginBottom:"0.3rem"}}>{tr(<>
                Rate <span style={{color:pal.ink2,fontWeight:400,fontSize:"0.93rem"}}>(r)</span></>, <>Tasso <span style={{color:pal.ink2,fontWeight:400,fontSize:"0.93rem"}}>(r)</span></>)}
              </div>
              {/* A selector pill row declares its border once. Writing
                  `border:"none"` and then a real border in the same style
                  object leaves the first key dead, makes the row look as
                  though it had deliberately cleared its border, and draws
                  a compiler warning. */}
              <div style={{display:"flex",gap:"0.3rem",flexWrap:"wrap"}}>
                {[4,5,7,8,10].map(r=>(
                  <motion.button key={r} whileHover={{scale:1.07,y:-1}} whileTap={{scale:0.93}} onClick={()=>setRate(r)}
                    style={{padding:"0.45rem 0.65rem",minWidth:44,borderRadius:6,cursor:"pointer",
                      fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:rate===r?700:400,
                      background:rate===r?pal.tealF:(dark?"rgba(255,255,255,0.07)":"rgba(0,0,0,0.05)"),
                      color:TXT(rate===r?"#fff":pal.ink, dark),
                      border:`1.5px solid ${rate===r?pal.teal:pal.bdr}`}}>
                    {r}%
                  </motion.button>
                ))}
              </div>
            </div>
            <div style={{flex:1}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,
                color:pal.redT,textTransform:"uppercase",marginBottom:"0.3rem"}}>{tr(<>
                Years <span style={{color:pal.ink2,fontWeight:400,fontSize:"0.93rem"}}>(t)</span></>, <>Anni <span style={{color:pal.ink2,fontWeight:400,fontSize:"0.93rem"}}>(t)</span></>)}
              </div>
              <div style={{display:"flex",gap:"0.3rem",flexWrap:"wrap"}}>
                {[3,5,10,20,30].map(y=>(
                  <motion.button key={y} whileHover={{scale:1.07,y:-1}} whileTap={{scale:0.93}} onClick={()=>setYears(y)}
                    style={{padding:"0.45rem 0.65rem",minWidth:44,borderRadius:6,cursor:"pointer",
                      fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:years===y?700:400,
                      background:years===y?pal.red:(dark?"rgba(255,255,255,0.07)":"rgba(0,0,0,0.05)"),
                      color:TXT(years===y?"#fff":pal.ink, dark),
                      border:`1.5px solid ${years===y?pal.red:pal.bdr}`}}>
                    {y}y
                  </motion.button>
                ))}
              </div>
            </div>
          </div>
        </motion.div>}

      </div>
    </div>
    </>}

    {/* The slide closed on a question that asked the reader to run, alone, the move the slide had just finished teaching. The reading ends when the reading is finished; Practice is where it is tested. */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(26,74,158,0.1)":"rgba(26,74,158,0.11)",
        border:`1.5px solid ${pal.blue}`,fontFamily:"'Fraunces',serif",
        fontSize:"1.2rem",color:pal.ink,lineHeight:1.85}}>
        {/* FOUR DEFINITIONS, TWO EQUATIONS, A CLAIM AND A SUM, ALL IN ONE
            PARAGRAPH. Eighty-five words of founding material run together,
            so the eye had nowhere to land and the one sentence worth
            remembering, that a discount rate is the price of time, arrived
            buried between an equals sign and an arithmetic check. A glossary
            is a list, so it is a list; the two equations are the chapter, so
            they are set as equations; and the claim gets the line it earns. */}
        {/* A FOUR-ENTRY GLOSSARY USED TO STAND HERE — FV, PV, t, r, each
            with its meaning — followed by the two equations as finished
            objects. Four letters to learn and two formulas to hold, which
            is exactly the shape of the thing Simone wants rooted out of
            this project: information passed across, rather than a reason
            understood. Nothing is removed below; the same four letters and
            the same two equations are here. They simply arrive in the order
            a curious person would ask for them: what actually happens to
            the money, what that means you multiply by, and only then the
            shorthand. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,
          color:pal.ink,lineHeight:1.4,marginBottom:"0.6rem"}}>{tr(<>
          Where that comes from, so it never has to be remembered.
        </>, <>Da dove viene, così non va mai ricordato a memoria.</>)}</div>
        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.72,marginBottom:"0.6rem"}}>{tr(<>
          A euro invested at 7% is worth 1.07 euro a year later. That is one multiplication, by{" "}
          <b style={{color:pal.blueT}}>1.07</b>. Leave it a second year and the same thing
          happens to the new amount, so you multiply by 1.07 again. Nothing else is going on.
          After t years you have multiplied by <b style={{color:pal.blueT}}>(1 + r)</b> exactly{" "}
          <b style={{color:pal.blueT}}>t times</b>, and writing that down is the first of the two
          formulas above.
        </>, <>Un euro investito al 7% vale 1,07 euro un anno dopo. È una moltiplicazione, per <b style={{color:pal.blueT}}>1,07</b>. Lascialo un secondo anno e succede la stessa cosa alla nuova somma, quindi moltiplichi di nuovo per 1,07. Non succede nient'altro. Dopo t anni hai moltiplicato per <b style={{color:pal.blueT}}>(1 + r)</b> esattamente <b style={{color:pal.blueT}}>t volte</b>, e scriverlo è la prima delle due formule qui sopra.</>)}</div>
        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.72,marginBottom:"0.3rem"}}>{tr(<>
          The second is not a second formula. If going forwards means multiplying by (1 + r) t
          times, then going backwards means dividing by it t times, which is how you answer{" "}
          <i>what is a sum promised in five years worth to me today</i>. One statement, read in
          two directions.
        </>, <>La seconda non è una seconda formula. Se andare avanti vuol dire moltiplicare per (1 + r) t volte, allora andare indietro vuol dire dividere per esso t volte, ed è così che rispondi a <i>quanto vale per me oggi una somma promessa tra cinque anni</i>. Un'affermazione, letta in due direzioni.</>)}</div>
        <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.65,marginTop:"0.8rem"}}>{tr(<>
          On the choice above, 1000 × 1.07⁵ = 1,403, so the two offers are very nearly a coin
          flip. Bonds, mortgages and options are all one of these two equations wearing a
          different name.
        </>, <>Nella scelta qui sopra, 1000 × 1,07⁵ = 1.403, quindi le due offerte sono quasi un testa o croce. Obbligazioni, mutui e opzioni sono tutti una di queste due equazioni con un altro nome.</>)}</div>
      </div>
      <Badge dark={dark} label={tr("time value of money · PV · FV · discount rate · compounding · discounting", "valore temporale del denaro · VA · VF · tasso di sconto · capitalizzazione · attualizzazione")}/>
      <SlideVerdict dark={dark}/>
      <Next dark={dark} onClick={next} label={tr("Interest that earns interest →", "Interessi che fruttano interessi →")}/>
    </motion.div>
  </>
}

//  S2: Compound Interest 
// Hoisted out of the JSX below so the button list and the response panel read
// the same two entries, instead of the responses living inside a map that
// never renders them.
// The question used to ask WHICH balance the bank charges interest on, and the
// two stat cards above it answer that in almost the same words, "interest
// charged on the whole balance" against "on the original €1,000 only", with the
// heading answering it a third time. The question moves on to what year 2
// actually pays, which nothing ungated on the slide prints.
// The two labels used to gloss their own amounts, "the same as in year 1"
// against "a little more than in year 1", which hands a reader the direction
// to pick before any arithmetic happens. Bare amounts leave the choice to
// the computation, and the glosses are still there in the responses, where
// they belong.
const Y2_CHOICES=[
  {id:"orig",label:"€70",
   response:"That is simple interest: the €70 from year 1 sits idle and earns nothing. Year 2 pays €74.90, because the 7% is charged on the whole €1,070."},
  {id:"all",label:"€74.90",
   response:"Exactly. 7% of €1,070 is €74.90. The extra €4.90 is your year-1 interest earning interest, and nothing else on this slide is doing any work."},
]
// The same, in Italian.
const Y2_CHOICES_IT=[
  {id:"orig",label:"€70",
   response:markItalian("Questo è l'interesse semplice: i €70 del primo anno restano fermi e non fruttano niente. Il secondo anno paga €74,90, perché il 7% si applica a tutti i €1.070.")},
  {id:"all",label:"€74.90",
   response:markItalian("Esatto. Il 7% di €1.070 è €74,90. I €4,90 in più sono gli interessi del primo anno che fruttano interessi, e nient'altro in questa slide sta lavorando.")},
]

function QF_S2({next,dark}){
  const pal=P(dark)
  const[phase,setPhase]=useState(0)
  // The six parts after the opening question, each asked for: 1=what the
  // four numbers mean  2=the years one at a time  3=the formula  4=adding
  // interest more often than once a year  5=the chart  6=the question.
  const[stage,setStage]=useState(0)
  const[picked,setPicked]=useState(null)
  const[rate,setRate]=useState(7)
  const[years,setYears]=useState(30)
  const[principal,setPrincipal]=useState(1000)
  const[principalStr,setPrincipalStr]=useState("1000")
  const[ans,setAns]=useState(null)
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",9000)},[])

  function submit(){const v=parseInt(principalStr.replace(/\D/g,""));if(!isNaN(v)&&v>=100)setPrincipal(v)}

  const yData=Array.from({length:Math.min(years,40)+1},(_,i)=>({
    y:i,
    comp:principal*Math.pow(1+rate/100,i),
    simp:principal*(1+rate/100*i),
    intThisYear:i===0?0:principal*Math.pow(1+rate/100,i)-principal*Math.pow(1+rate/100,i-1),
  }))
  yData.forEach(d=>{d.intOnInt=d.y===0?0:Math.max(0,d.intThisYear-(principal*rate/100))})

  const maxC=yData[yData.length-1].comp
  const finalC=yData[yData.length-1].comp
  const finalS=yData[yData.length-1].simp
  const keyRows=[...new Set([0,1,2,5,10,20,30,years])].filter(y=>y<=years).sort((a,b)=>a-b)


  // Pi watched this question in silence before. A miss now brings a real
  // hand on the first attempt, because a second blind guess teaches nothing.
  const pi = useCoachCompanion({ dark, wrongThreshold: 1 })

  return<>
    <CoachTakeover {...pi.takeoverProps}/>
    <SlideIntro dark={dark} beats={[
      {mood:"idle",eyebrow:"Coach Pi",
       text:tr("The trick is not the rate, it is never touching the interest you already earned.", "Il trucco non è il tasso, è non toccare mai gli interessi che hai già guadagnato.")},
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}}>
      {/* "Einstein called compound interest the eighth wonder of the world"
          is a quote Einstein never said: it has no source earlier than
          mid-century advertising copy, and the earliest printings credit
          nobody at all. Handing a learner a fabricated authority on a slide
          about spotting financial nonsense was the wrong way round. The line
          is better without the borrowed name, and the myth itself is the
          more interesting fact. */}
      <SlideEyebrow dark={dark} accent={pal.blue} eyebrow={tr("Compound Interest", "Interesse composto")}>{tr(<>
        Your interest<br/>
        <span style={{color:pal.blueT}}>earns interest of its own.</span></>, <>I tuoi interessi<br/><span style={{color:pal.blueT}}>fruttano interessi a loro volta.</span></>)}
      </SlideEyebrow>
      {/* THE THREAD: one quiet line saying where the reader has just come
          from. Every chapter wears the same shape for it, so it reads as a
          hand-off rather than as the first sentence of the lesson. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.24rem,4vw,1.34rem)",
        fontWeight:500,color:pal.ink,lineHeight:1.6,
        marginTop:"0.75rem",marginBottom:"1rem",
        padding:"0.85rem 1rem",borderRadius:14,
        borderLeft:`5px solid ${pal.sand}`,
        background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>{tr(<>
        A euro today and a euro in a year are different quantities: that is the axiom you just
        bought. <b style={{color:pal.sandT,fontWeight:800}}>Now leave it running and watch what it does unsupervised.</b></>, <>Un euro oggi e un euro tra un anno sono grandezze diverse: è l'assioma che hai appena comprato. <b style={{color:pal.sandT,fontWeight:800}}>Ora lascialo andare e guarda che cosa fa senza sorveglianza.</b></>)}
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:600,color:pal.ink,
        lineHeight:1.6,marginBottom:"0.7rem"}}>{tr(<>
        That one sentence is the whole mechanism, and over a lifetime it does <b style={{color:pal.sandT,fontWeight:800}}>more work than most of the clever trades anybody will try to sell you</b>.
      </>, <>Quella sola frase è tutto il meccanismo, e nell'arco di una vita fa <b style={{color:pal.sandT,fontWeight:800}}>più lavoro della maggior parte delle operazioni furbe che chiunque proverà a venderti</b>.</>)}</div>
      <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.75,marginBottom:"0.7rem",
        borderLeft:`3px solid ${pal.gold}`,paddingLeft:"0.8rem"}}>{tr(<>
        You have seen this one pinned on Einstein, the eighth wonder of the world.{" "}
        <strong style={{color:pal.goldT,fontWeight:800}}>He never said it.</strong>{" "}
        It shows up in 1920s American advertising with no author, and his name was glued on
        later. Finance attracts invented authority. The arithmetic below needs none of it.
      </>, <>L'hai vista attribuita a Einstein, l'ottava meraviglia del mondo. <strong style={{color:pal.goldT,fontWeight:800}}>Lui non l'ha mai detto.</strong> Compare nella pubblicità americana degli anni Venti senza autore, e il suo nome è stato incollato dopo. La finanza attira autorità inventate. I conti qui sotto non ne hanno bisogno.</>)}</div>
      {/* The two numbers that make the point are the hero here, side by
          side, with the gap between them named underneath, rather than
          buried mid-paragraph. */}
      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"0.6rem",marginBottom:"0.5rem"}}>
        {/* Both figures are BALANCES after 30 years, so each heading
            names the quantity. A caption describing how the interest is
            worked out instead makes "3,100 euro / interest on the
            original 1,000 euro only" read as a claim that 3,100 of
            interest was earned, when the interest is 2,100. The figures
            themselves are right and agree with the 4,512 euro gap below. */}
        {[
          {col:pal.blue,head:tr("Compound balance, 30 yr", "Saldo composto, 30 anni"),val:"€7,612",sub:tr("interest charged on the whole balance", "interessi calcolati sull'intero saldo")},
          {col:pal.gold,head:tr("Simple balance, 30 yr", "Saldo semplice, 30 anni"),val:"€3,100",sub:tr("interest charged on the original €1,000 only", "interessi calcolati solo sui €1.000 iniziali")},
        ].map(({col,head,val,sub})=>(
          <div key={head} style={{borderRadius:12,padding:"0.75rem 0.9rem",textAlign:"center",
            border:`2px solid ${col}`,background:dark?`${col}14`:`${col}08`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
              letterSpacing:"0.08em",textTransform:"uppercase",color:TXT(col, dark)}}>{head}</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"2rem",fontWeight:800,
              color:TXT(col, dark),lineHeight:1.25}}>{val}</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink2,lineHeight:1.4}}>{sub}</div>
          </div>
        ))}
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
        lineHeight:1.8,marginBottom:"1rem"}}>{tr(<>
        Same €1,000, same 7%, same 30 years. The €4,512 between them came from one
        decision: letting the interest stay in the account and work.
      </>, <>Stessi €1.000, stesso 7%, stessi 30 anni. I €4.512 di differenza sono venuti da una decisione: lasciare gli interessi nel conto a lavorare.</>)}</div>
    </motion.div>

    {/* THE QUESTION STAYS, instead of being swapped out for the answer.
        Written {phase===0}, answering unmounted the question and the
        reader's own pick, and what arrived was the definition of compound
        interest, which is the thing the question is about. */}
    {<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}>
      {/* The stem used to carry the whole calculation: the €1,070 balance,
          the rate it is charged at and the fact that it is charged on all
          of it leave nothing to work out but 7% of a number already
          printed. It names the deposit, the rate and the one decision the
          slide is about, and stops there. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
        lineHeight:1.9,marginBottom:"0.9rem"}}>{tr(<>
        You invest €1,000 at 7% per year and leave the interest in the account.
        How much interest does year 2 pay?
      </>, <>Investi €1.000 al 7% annuo e lasci gli interessi nel conto. Quanti interessi paga il secondo anno?</>)}</div>
      <div style={{display:"flex",flexDirection:"column",gap:"0.4rem",marginBottom:"0.9rem"}}>
        {/* The choice is recorded and its own response is shown in the
            phase>=1 block below, before the insight box. Both buttons
            running `setPhase(1)` with the `response` written for each
            choice never rendered moves the slide on exactly as if a wrong
            pick were right, and leaves two written lines no reader can
            reach. The wording is the author's. */}
        {tr(Y2_CHOICES, Y2_CHOICES_IT).map(({id,label})=>(
          <motion.button key={id} whileHover={{scale:1.02,x:4}} whileTap={{scale:0.97}}
            onClick={()=>{setPicked(id);setPhase(1)}}
            style={{padding:"0.8rem 1rem",borderRadius:12,cursor:"pointer",
              textAlign:"left",fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
              background:dark?`${pal.blue}0e`:`${pal.blue}07`,
              color:pal.ink,border:`1.5px solid ${pal.blue}35`,lineHeight:1.6}}>
            {label}
          </motion.button>
        ))}
      </div>
    </motion.div>}

    {phase>=1&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}>

      {/* The answer the reader actually chose, in the module's own feedback
          idiom: teal strip when the running total was picked, red when the
          original deposit was. */}
      {picked&&(()=>{
        const chosen=tr(Y2_CHOICES, Y2_CHOICES_IT).find(c=>c.id===picked)
        const right=picked==="all"
        const col=right?pal.teal:pal.red
        // `border` is written BEFORE `borderLeft` below on purpose: in a
        // React style object the shorthand resets every side, so the reverse
        // order silently throws the 4px accent edge away.
        return(
          <div style={{padding:"0.75rem 1rem",borderRadius:12,marginBottom:"0.85rem",
            background:dark?`${col}12`:`${col}08`,
            borderTop: `1.5px solid ${col}35`, borderRight: `1.5px solid ${col}35`, borderBottom: `1.5px solid ${col}35`,borderLeft:`4px solid ${col}`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
              letterSpacing:"0.1em",textTransform:"uppercase",color:TXT(col, dark),marginBottom:"0.25rem"}}>
              {right?tr("That is the one", "È quella"):tr("Not the one", "Non è quella")}
            </div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.85}}>
              {chosen.response}
            </div>
          </div>
        )
      })()}


      {/* ONE PRESS, ONE THING. Answering the opening question used to put
          six things on the screen together: this verdict, the insight box,
          the year-by-year table, the formula, the card about compounding
          more often than once a year, and the chart you can pull about.
          Each waits for the reader to ask for it. */}
      <ContinueButton dark={dark} done={stage>=1} step={1} of={6} onClick={()=>setStage(1)}
        color={pal.blue} label={tr("What those four numbers mean", "Che cosa vogliono dire quei quattro numeri")}/>

      {stage>=1&&<>
      {/* The key insight box */}
      <div style={{padding:"0.8rem 1rem",borderRadius:12,marginBottom:"0.85rem",
        background:dark?"linear-gradient(135deg,#0c0e16,#101828)":"linear-gradient(135deg,#f0f4fc,#c8d8f4)",
        border:`2px solid ${pal.blue}45`}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.88}}>{tr(<>
          With compound interest, the bank calculates interest on{" "}
          <strong style={{color:pal.blueT}}>the entire running total</strong>: principal plus
          every euro of interest ever earned. Your interest earns interest.
          That interest earns interest. Every year the base grows, and the growth grows with it.
        </>, <>Con l'interesse composto, la banca calcola gli interessi sull'<strong style={{color:pal.blueT}}>intero totale corrente</strong>: capitale più ogni euro di interessi mai guadagnato. I tuoi interessi fruttano interessi. Quegli interessi fruttano interessi. Ogni anno la base cresce, e la crescita cresce con lei.</>)}</div>
      </div>
      </>}

      {stage>=1&&<ContinueButton dark={dark} done={stage>=2} step={2} of={6} onClick={()=>setStage(2)}
        color={pal.blue} label={tr("The years, one at a time", "Gli anni, uno alla volta")}/>}

      {stage>=2&&<>
      {/* Year-by-year table */}
      <div style={{borderRadius:12,overflow:"hidden",marginBottom:"0.75rem",
        border:`2px solid ${pal.blue}40`}}>
        <div style={{padding:"0.6rem 1rem",
          background:dark?"linear-gradient(135deg,#0c0e16,#101828)":"linear-gradient(135deg,#f0f4fc,#c8d8f4)",
          borderBottom:`1.5px solid ${pal.blue}25`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,color:pal.blueT,marginBottom:"0.2rem"}}>
            {eur(principal)}{tr(<> at {rate}%, year by year
          </>, <> al {rate}%, anno per anno</>)}</div>
          <div style={{display:"flex",flexDirection:"column",gap:"0.28rem",marginTop:"0.4rem"}}>
            {[
              {col:pal.ink,  label:tr("Balance", "Saldo"),     note:tr("total in the account at end of year", "totale nel conto a fine anno")},
              {col:pal.blue, label:tr("Interest", "Interessi"),     note:tr("new interest earned this year", "nuovi interessi guadagnati quest'anno")},
              {col:pal.gold, label:tr("On interest", "Sugli interessi"),  note:tr("portion earned on prior interest, not original principal", "quota guadagnata sugli interessi precedenti, non sul capitale iniziale")},
            ].map(({col,label,note})=>(
              <div key={label} style={{display:"flex",alignItems:"center",gap:"0.55rem"}}>
                <div style={{width:12,height:12,borderRadius:2,background:col,flexShrink:0}}/>
                <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,
                  color:TXT(col, dark),minWidth:90}}>{label}</span>
                <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.03rem",
                  color:pal.ink2,fontStyle:"italic"}}>{note}</span>
              </div>
            ))}
          </div>
        </div>
        <div style={{background:dark?"#0e1018":"#fff"}}>
          {keyRows.map((y,rowIdx)=>{
            const d=yData[y]
            const isStart=y===0
            const stripeBg=rowIdx%2===0
              ?(dark?"rgba(255,255,255,0.02)":"rgba(0,0,0,0.015)")
              :"transparent"
            return<div key={y} style={{display:"grid",
              gridTemplateColumns:"clamp(42px,13vw,60px) 1fr 1fr 1fr",
              padding:"0.7rem clamp(0.5rem,2.6vw,1rem)",borderBottom:`1px solid ${pal.bdr}30`,
              background:stripeBg}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",
                fontWeight:700,color:TXT(isStart?pal.ink2:pal.ink, dark)}}>
                {isStart?tr("Start", "Inizio"):y}
              </div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"clamp(0.95rem,3.6vw,1.25rem)",
                fontWeight:700,color:pal.ink}}>
                {eur(Math.round(d.comp))}
              </div>
              {/* The gold column IS the lesson of the slide, interest
                  earned on interest, so both interest columns sit at the
                  body floor instead of carrying the smallest number in
                  their own row. */}
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"clamp(0.95rem,3.6vw,1.25rem)",
                fontWeight:isStart?400:700,color:TXT(isStart?pal.ink2:pal.blue, dark)}}>
                {isStart?"·":"+"+eur(Math.round(d.intThisYear))}
              </div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"clamp(0.95rem,3.6vw,1.25rem)",
                fontWeight:isStart?400:700,color:TXT(isStart?pal.ink2:pal.gold, dark)}}>
                {isStart?"·":d.intOnInt<0.5?"·":"+"+eur(Math.round(d.intOnInt))}
              </div>
            </div>
          })}
        </div>
      </div>
      </>}

      {stage>=2&&<ContinueButton dark={dark} done={stage>=3} step={3} of={6} onClick={()=>setStage(3)}
        color={pal.blue} label={tr("The formula it all adds up to", "La formula a cui tutto si riduce")}/>}

      {stage>=3&&<>
      {/* The formula, colored, with the legend beside it. */}
      <div style={{borderRadius:12,overflow:"hidden",marginBottom:"0.75rem",
        border:`2px solid ${pal.blue}40`}}>
        <div style={{padding:"0.55rem 1rem",background:dark?`${pal.blue}12`:`${pal.blue}08`,
          borderBottom:`1px solid ${pal.blue}25`,fontFamily:"'DM Mono',monospace",
          fontSize:"0.93rem",fontWeight:700,color:pal.blueT,textTransform:"uppercase",letterSpacing:"0.07em"}}>{tr(<>
          The formula
        </>, <>La formula</>)}</div>
        <div className="kaus-cardx" style={{padding:"1rem 1.1rem",background:dark?"rgba(0,0,0,0.15)":"#fff",
          display:"flex",gap:"2rem",alignItems:"center",flexWrap:"wrap"}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontWeight:700,
            fontSize:"2rem",lineHeight:1,whiteSpace:"nowrap",flexShrink:0}}>
            <span style={{color:pal.blueT}}>A</span>
            <span style={{color:pal.ink2,margin:"0 0.15em",fontSize:"1.7rem"}}>=</span>
            <span style={{color:pal.goldT}}>P</span>
            <span style={{color:pal.ink2,margin:"0 0.1em",fontSize:"1.5rem"}}>·</span>
            <span style={{color:pal.ink2,fontSize:"2rem"}}>(1+</span>
            <span style={{color:pal.tealT,fontSize:"2rem"}}>r</span>
            <span style={{color:pal.ink2,fontSize:"2rem"}}>)</span>
            <sup style={{color:pal.redT,fontSize:"1.2rem",position:"relative",top:"-0.9em",lineHeight:0}}>t</sup>
          </div>
          <div style={{display:"flex",flexDirection:"column",gap:"0.28rem",flex:1,minWidth:180}}>
            {[
              {s:"A",col:pal.blue, d:tr("final amount", "somma finale")},
              {s:"P",col:pal.gold, d:tr("principal invested", "capitale investito")},
              {s:"r",col:pal.teal, d:tr("annual rate (0.07 for 7%)", "tasso annuo (0,07 per il 7%)")},
              {s:"t",col:pal.red,  d:tr("years, living in the exponent", "anni, che vivono nell'esponente")},
            ].map(({s,col,d})=>(
              <div key={s} style={{display:"flex",alignItems:"center",gap:"0.6rem"}}>
                <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",
                  fontWeight:700,color:TXT(col, dark),width:18,flexShrink:0}}>{s}</span>
                <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink2}}>{d}</span>
              </div>
            ))}
          </div>
        </div>
        {/* THE SAME EQUATION UNDER NEW LETTERS. The last slide wrote this as
            FV = PV(1+r)^t and this one writes A = P(1+r)^t, which is one
            equation and two naming habits. Saying so costs a line and saves
            the reader from learning it twice. */}
        <div style={{padding:"0.65rem 1rem",borderTop:`1.5px solid ${pal.bdr}`,
          fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.7}}>{tr(<>
          You have met this equation already, under other letters: P is the present value and
          A the future one. Finance renames it depending on who is asking, and the arithmetic
          never changes.
        </>, <>Questa equazione l'hai già incontrata, con altre lettere: P è il valore attuale e A quello futuro. La finanza la rinomina a seconda di chi chiede, e i conti non cambiano mai.</>)}</div>
      </div>
      </>}

      {stage>=3&&<ContinueButton dark={dark} done={stage>=4} step={4} of={6} onClick={()=>setStage(4)}
        color={pal.teal} label={tr("Nothing says once a year", "Niente dice una volta all'anno")}/>}

      {stage>=4&&<>
      {/* A(1+r) to the t compounds once a year because a bank chose to;
          nothing in the mathematics requires it. Ask what happens as the
          compounding gets more and more frequent and the answer is a
          number that has nothing to do with banking and everything to do
          with growth: e. The table below is a real computation of (1+1/n)
          to the n at n = 1, 2, 12, 365 and in the limit, on 1 euro at
          100% for one year, which is the cleanest possible statement of
          where e comes from. The continuous 30-year figure below matches
          the 7,612 euro annual figure this slide opens with. */}
      <div className="kaus-cardx" style={{borderRadius:12,padding:"1rem 1.15rem",marginBottom:"0.85rem",
        border:`2px solid ${pal.teal}`,background:dark?`${pal.teal}12`:`${pal.teal}07`}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
          letterSpacing:"0.1em",textTransform:"uppercase",color:pal.tealT,marginBottom:"0.45rem"}}>{tr(<>
          Past the textbook: where this formula is actually going
        </>, <>Oltre il libro di testo: dove sta davvero andando questa formula</>)}</div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:800,
          color:pal.ink,lineHeight:1.35,marginBottom:"0.7rem"}}>{tr(<>
          Nothing says interest has to be added <span style={{color:pal.tealT}}>once a year</span>.
          So what if you add it more often?
        </>, <>Niente dice che gli interessi vadano aggiunti <span style={{color:pal.tealT}}>una volta all'anno</span>. E se li aggiungi più spesso?</>)}</div>
        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75,marginBottom:"0.75rem"}}>{tr(<>
          Split the year into n pieces and pay r/n each time, and the formula becomes{" "}
          <b style={{color:pal.tealT}}>A = P(1 + r/n)<sup>nt</sup></b>. Each piece is smaller, but there are
          more of them, so it is not obvious whether you come out ahead. Take the cleanest possible
          case, <b style={{color:pal.goldT}}>€1 at 100% for one year</b>, and watch:
        </>, <>Dividi l'anno in n parti e paga r/n ogni volta, e la formula diventa <b style={{color:pal.tealT}}>A = P(1 + r/n)<sup>nt</sup></b>. Ogni pezzo è più piccolo, ma ce ne sono di più, quindi non è ovvio se ne esci avanti. Prendi il caso più pulito possibile, <b style={{color:pal.goldT}}>€1 al 100% per un anno</b>, e guarda:</>)}</div>
        <div style={{borderRadius:12,overflow:"hidden",marginBottom:"0.75rem",
          border:`1.5px solid ${pal.teal}55`}}>
          {/* THREE FIXED COLUMNS RAN 18px OFF A 247px ROW, and the column
              that lost was the one carrying the number the table exists
              for. The row wraps at phone width and the type follows the
              viewport. */}
          {[
            {n:tr("once a year", "una volta all'anno"),f:"(1 + 1)¹",v:"€2.000000",hi:false},
            {n:tr("twice a year", "due volte all'anno"),f:"(1 + 1/2)²",v:"€2.250000",hi:false},
            {n:tr("monthly", "ogni mese"),f:"(1 + 1/12)¹²",v:"€2.613035",hi:false},
            {n:tr("daily", "ogni giorno"),f:"(1 + 1/365)³⁶⁵",v:"€2.714567",hi:false},
            {n:tr("every instant", "a ogni istante"),f:tr("limit as n → ∞", "limite per n → ∞"),v:"€2.718281…",hi:true},
          ].map(({n,f,v,hi},i)=>(
            <div key={n} style={{display:"grid",
              gridTemplateColumns:"repeat(auto-fit,minmax(min(96px,100%),auto))",
              gap:"0.2rem 0.5rem",alignItems:"baseline",padding:"0.5rem 0.6rem",
              borderBottom:i<4?`1px solid ${pal.bdr}55`:"none",
              background:hi?(dark?`${pal.teal}20`:`${pal.teal}12`):(dark?"rgba(0,0,0,0.15)":"rgba(255,255,255,0.6)")}}>
              <span style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1rem,3.8vw,1.18rem)",
                color:TXT(hi?pal.teal:pal.ink2, dark),fontWeight:hi?800:500}}>{n}</span>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"clamp(1rem,3.8vw,1.22rem)",color:pal.ink2}}>{fixExp(f)}</span>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:hi?"clamp(1.02rem,3.9vw,1.25rem)":"clamp(0.95rem,3.6vw,1.1rem)",
                fontWeight:800,color:TXT(hi?pal.teal:pal.ink, dark)}}>{v}</span>
            </div>
          ))}
        </div>
        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75,marginBottom:"0.7rem"}}>{tr(<>
          It does not run away. It <b style={{color:pal.tealT}}>converges</b>, and the number it
          converges on is <b style={{color:pal.tealT}}>2.718281828…</b>, which is{" "}
          <b style={{color:pal.tealT}}>e</b>. That is not a coincidence and it is not a finance
          fact: this limit is the <em>definition</em> of e. The constant at the heart of calculus
          was first met by people asking exactly the question you just asked, about money.
        </>, <>Non scappa via. <b style={{color:pal.tealT}}>Converge</b>, e il numero a cui converge è <b style={{color:pal.tealT}}>2,718281828…</b>, cioè <b style={{color:pal.tealT}}>e</b>. Non è una coincidenza e non è un fatto di finanza: questo limite è la <em>definizione</em> di e. La costante al cuore dell'analisi fu incontrata per la prima volta da persone che facevano esattamente la domanda che hai appena fatto tu, sui soldi.</>)}</div>
        <div style={{textAlign:"center",fontFamily:"'Fraunces',serif",fontSize:"clamp(1.75rem,7.2vw,2.3rem)",
          fontWeight:800,color:pal.tealT,lineHeight:1.3,letterSpacing:"-0.02em",
          marginBottom:"0.55rem"}}>
          A = P·e<sup style={{fontSize:"0.58em"}}>rt</sup>
        </div>
        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.72,marginBottom:"0.65rem"}}>{tr(<>
          Continuous compounding, and the ceiling that all the others are climbing towards. Your
          €1,000 at 7% for 30 years reaches <b style={{color:pal.blueT}}>€7,612</b> compounded
          annually and <b style={{color:pal.tealT}}>€8,166</b> compounded continuously. Every
          compounding frequency a bank could ever offer lands between those two.
        </>, <>La capitalizzazione continua, e il tetto a cui tutte le altre si avvicinano. I tuoi €1.000 al 7% per 30 anni arrivano a <b style={{color:pal.blueT}}>€7.612</b> con capitalizzazione annuale e a <b style={{color:pal.tealT}}>€8.166</b> con capitalizzazione continua. Ogni frequenza di capitalizzazione che una banca potrebbe mai offrire cade tra quelle due.</>)}</div>
        <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(215px, 100%), 1fr))",gap:"0.6rem"}}>
          <div style={{borderRadius:12,padding:"0.8rem 0.95rem",
            border:`1.5px solid ${pal.blue}66`,background:dark?`${pal.blue}12`:`${pal.blue}08`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:800,
              color:pal.blueT,marginBottom:"0.25rem"}}>{tr(<>Why it matters here</>, <>Perché conta qui</>)}</div>
            {/* The second sentence named a thing the reader has not met and
                a page they have not reached. The card's job is to say why
                e^rt matters, and it does that without the promise. */}
            <div className="kaus-prose" style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.6}}>{tr(<>
              Bonds, options and anything priced by a model use e<sup>rt</sup>, not (1+r)ᵗ. Every
              pricing model you will ever meet is written in it.
            </>, <>Obbligazioni, opzioni e tutto ciò che ha un prezzo calcolato da un modello usano e<sup>rt</sup>, non (1+r)ᵗ. Ogni modello di prezzo che incontrerai è scritto così.</>)}</div>
          </div>
          <div style={{borderRadius:12,padding:"0.8rem 0.95rem",
            border:`1.5px solid ${pal.gold}66`,background:dark?`${pal.gold}12`:`${pal.gold}08`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:800,
              color:pal.goldT,marginBottom:"0.25rem"}}>{tr(<>Why it matters everywhere</>, <>Perché conta ovunque</>)}</div>
            <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.6}}>
              {tr(<><strong style={{color:pal.blueT}}>Anything whose growth is proportional to its own size follows e<sup>rt</sup></strong>: populations,
              radioactivity, an epidemic in its first week. Compound interest is the discrete
              cousin of all of them.
            </>, <><strong style={{color:pal.blueT}}>Qualunque cosa cresca in proporzione alla propria grandezza segue e<sup>rt</sup></strong>: le popolazioni, la radioattività, un'epidemia nella sua prima settimana. L'interesse composto è il cugino discreto di tutte queste.</>)}</div>
          </div>
        </div>
      </div>
      </>}

      {stage>=4&&<ContinueButton dark={dark} done={stage>=5} step={5} of={6} onClick={()=>setStage(5)}
        color={pal.blue} label={tr("Compound against simple, on a chart", "Composto contro semplice, su un grafico")}/>}

      {stage>=5&&<>
      {/* Compound vs simple playground */}
      <div style={{borderRadius:12,overflow:"hidden",marginBottom:"0.85rem",
        border:`1.5px solid ${pal.bdr}`}}>
        <div style={{padding:"0.55rem 1rem",
          background:dark?"rgba(255,255,255,0.03)":"rgba(0,0,0,0.02)",
          borderBottom:`1px solid ${pal.bdr}`,
          fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,
          color:pal.ink2,textTransform:"uppercase",letterSpacing:"0.07em"}}>{tr(<>
          Compound vs simple
        </>, <>Composto contro semplice</>)}</div>
        <div style={{padding:"0.7rem 1rem 0",background:dark?"#0e1018":"#fff"}}>
          <DoPill dark={dark} color={pal.blue} cue="→" center={false}>{tr(<>Change rate or term</>, <>Cambia tasso o durata</>)}</DoPill>
        </div>
        <div style={{padding:"0.85rem 1rem",background:dark?"#0e1018":"#fff",
          display:"flex",flexDirection:"column",gap:"0.55rem"}}>
          <div style={{display:"flex",gap:"0.5rem",flexWrap:"wrap",alignItems:"flex-end"}}>
            <div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,
                color:pal.blueT,textTransform:"uppercase",marginBottom:"0.3rem"}}>{tr(<>Principal (€)</>, <>Capitale (€)</>)}</div>
              <div style={{display:"flex",gap:"0.3rem"}}>
                <input value={principalStr} aria-label={tr("Principal in euros", "Capitale in euro")}
                  onChange={e=>setPrincipalStr(e.target.value.replace(/\D/g,"").slice(0,7))}
                  onKeyDown={e=>{if(e.key==="Enter")submit()}}
                  inputMode="numeric"
                  style={{width:85,padding:"0.4rem 0.55rem",borderRadius:6,
                    border:`1.5px solid ${pal.blue}45`,background:dark?"#12141c":"#fff",
                    color:pal.ink,fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
                    fontWeight:700,outline:"none",textAlign:"center"}}/>
                <motion.button whileHover={{scale:1.06}} whileTap={{scale:0.93}} onClick={submit}
                  style={{padding:"0.4rem 0.7rem",borderRadius:6,border:"none",cursor:"pointer",
                    background:pal.blueF,color:"#fff",fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700}}>→</motion.button>
              </div>
            </div>
            <div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,
                color:pal.blueT,textTransform:"uppercase",marginBottom:"0.3rem"}}>{tr(<>Rate</>, <>Tasso</>)}</div>
              <div style={{display:"flex",gap:"0.25rem",flexWrap:"wrap"}}>
                {[4,5,7,10,15].map(r=>(
                  <motion.button key={r} whileHover={{scale:1.07,y:-1}} whileTap={{scale:0.93}} onClick={()=>setRate(r)}
                    style={{padding:"0.38rem 0.52rem",minWidth:44,borderRadius:6,cursor:"pointer",
                      fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:rate===r?700:400,
                      background:rate===r?pal.blueF:(dark?"rgba(255,255,255,0.07)":"rgba(0,0,0,0.05)"),
                      color:TXT(rate===r?"#fff":pal.ink, dark),border:`1.5px solid ${rate===r?pal.blue:pal.bdr}`}}>
                    {r}%
                  </motion.button>
                ))}
              </div>
            </div>
            <div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,
                color:pal.blueT,textTransform:"uppercase",marginBottom:"0.3rem"}}>{tr(<>Years</>, <>Anni</>)}</div>
              {/* WRAPS, SO THE BUTTONS KEEP THEIR 44px. A fixed flex row
                  shrinks its children before it breaks, so on a 390px phone
                  the minWidth above was overruled and these came out 38
                  wide. Wrapping is the only way a row can honour a minimum
                  width, and there are four of them, so it rarely has to. */}
              <div style={{display:"flex",gap:"0.25rem",flexWrap:"wrap"}}>
                {[10,20,30,40].map(y=>(
                  <motion.button key={y} whileHover={{scale:1.07,y:-1}} whileTap={{scale:0.93}} onClick={()=>setYears(y)}
                    style={{padding:"0.38rem 0.52rem",minWidth:44,borderRadius:6,cursor:"pointer",
                      fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:years===y?700:400,
                      background:years===y?pal.blueF:(dark?"rgba(255,255,255,0.07)":"rgba(0,0,0,0.05)"),
                      color:TXT(years===y?"#fff":pal.ink, dark),border:`1.5px solid ${years===y?pal.blue:pal.bdr}`}}>
                    {y}y
                  </motion.button>
                ))}
              </div>
            </div>
          </div>
          {/* The chart draws what compounding actually IS, a curve
              bending away from a straight line, with the widening gap
              shaded and measured live as the rate, term and principal
              change. Two end totals alone leave the shape of the claim
              invisible. Colours match the bars below: blue compound, gold
              simple. */}
          <div style={{borderRadius:12,overflow:"hidden",border:`1.5px solid ${pal.bdr}`,
            background:dark?"#0a0c14":"#f8f9fc",marginBottom:"0.2rem"}}>
            {/* The two end totals are printed beside this chart. What the
                chart alone holds is the SHAPE of the difference: one line
                straight, one bending away from it, and a shaded wedge
                between them that is not there at the start and widens the
                whole way. The wedge is the interest earning interest, and
                it is the only thing on the slide that makes compounding a
                picture rather than a pair of numbers. */}
            <svg role="img" aria-label={tr(`A chart over ${years} years starting from ${principal} euro at ${rate} per cent. A straight gold line climbs steadily: that is simple interest. A blue curve leaves the same starting point, keeps pace at first and then bends away upward, ending at ${Math.round(principal*Math.pow(1+rate/100,years))} euro against the straight line’s ${Math.round(principal*(1+rate/100*years))}. The space between the two is shaded, starting at nothing and widening every year.`, `Un grafico su ${years} anni che parte da ${principal} euro al ${rate} per cento. Una linea dorata dritta sale costante: è l'interesse semplice. Una curva blu lascia lo stesso punto di partenza, all'inizio tiene il passo e poi si piega verso l'alto, finendo a ${Math.round(principal*Math.pow(1+rate/100,years))} euro contro i ${Math.round(principal*(1+rate/100*years))} della linea dritta. Lo spazio tra le due è ombreggiato, parte da niente e si allarga ogni anno.`)}
              viewBox="0 0 360 182" style={{width:"100%",display:"block"}}>
              {(()=>{
                // X0 = 82, not 42: the y-axis maximum is right-anchored at
                // X0 − 6, and at 42 a six-glyph label already started at
                // x = −7 and lost its euro sign off the left edge.
                const X0=82,X1=348,Y0=16,Y1=140
                const px=t=>X0+(t/years)*(X1-X0)
                const py=v=>Y1-(v/maxC)*(Y1-Y0)
                const N=48
                const cPts=[],sPts=[]
                for(let i=0;i<=N;i++){
                  const t=i/N*years
                  cPts.push(`${px(t).toFixed(1)},${py(principal*Math.pow(1+rate/100,t)).toFixed(1)}`)
                  sPts.push(`${px(t).toFixed(1)},${py(principal*(1+rate/100*t)).toFixed(1)}`)
                }
                const gapPoly=[...cPts,...sPts.slice().reverse()].join(" ")
                return<>
                  <line x1={X0} y1={Y1} x2={X1} y2={Y1}
                    stroke={dark?"rgba(255,255,255,0.2)":"rgba(0,0,0,0.2)"} strokeWidth="1.5"/>
                  <line x1={X0} y1={Y0} x2={X0} y2={Y1}
                    stroke={dark?"rgba(255,255,255,0.2)":"rgba(0,0,0,0.2)"} strokeWidth="1.5"/>
                  <polygon points={gapPoly} fill={pal.blue} opacity="0.16"/>
                  <polyline points={sPts.join(" ")} fill="none" stroke={pal.gold}
                    strokeWidth="2.6" strokeLinecap="round"/>
                  <polyline points={cPts.join(" ")} fill="none" stroke={pal.blue}
                    strokeWidth="3.2" strokeLinecap="round"/>
                  <circle cx={px(years)} cy={py(finalC)} r="5" fill={pal.blue}
                    stroke={dark?"#0a0c14":"#f8f9fc"} strokeWidth="2"/>
                  <circle cx={px(years)} cy={py(finalS)} r="5" fill={pal.gold}
                    stroke={dark?"#0a0c14":"#f8f9fc"} strokeWidth="2"/>
                  {/* the gap, bracketed and named at the right edge */}
                  <line x1={px(years)-2} y1={py(finalC)} x2={px(years)-2} y2={py(finalS)}
                    stroke={pal.blue} strokeWidth="2" strokeDasharray="4,3" opacity="0.9"/>
                  <text x={X0+6} y={Y0+12} fontSize="13" fontFamily="monospace"
                    fill={TXT(pal.blue, dark)} fontWeight="700">{tr(<>compound, a curve</>, <>composto, una curva</>)}</text>
                  <text x={X0+6} y={Y0+28} fontSize="13" fontFamily="monospace"
                    fill={TXT(pal.gold, dark)} fontWeight="700">{tr(<>simple, a straight line</>, <>semplice, una retta</>)}</text>
                  <text x={X1} y={Y1+16} fontSize="12" fontFamily="monospace" textAnchor="end"
                    fill={dark?"rgba(255,255,255,0.5)":"rgba(0,0,0,0.45)"}>{tr(<>{years} years</>, <>{years} anni</>)}</text>
                  <text x={X0} y={Y1+16} fontSize="12" fontFamily="monospace"
                    fill={dark?"rgba(255,255,255,0.5)":"rgba(0,0,0,0.45)"}>{tr(<>year 0</>, <>anno 0</>)}</text>
                  <text x={X0-6} y={Y0+5} fontSize="12" fontFamily="monospace" textAnchor="end"
                    fill={dark?"rgba(255,255,255,0.5)":"rgba(0,0,0,0.45)"}>{eur(Math.round(maxC))}</text>
                  <text x={(px(years)+X0)/2} y={Y1+30} fontSize="14" fontFamily="monospace"
                    textAnchor="middle" fill={TXT(pal.blue, dark)} fontWeight="700">{tr(<>
                    the shaded gap = </>, <>il divario ombreggiato = </>)}{eur(Math.round(finalC-finalS))}
                  </text>
                </>
              })()}
            </svg>
          </div>
          {[
            {label:tr("Compound", "Composto"),val:finalC,col:pal.blue,formula:`${eur(principal)} × (1.${String(rate).padStart(2,"0")})${sup(years)}`},
            {label:tr("Simple", "Semplice"),val:finalS,col:pal.gold,formula:`${eur(principal)} × (1 + ${rate/100} × ${years})`},
          ].map(({label,val,col,formula})=>(
            <div key={label}>
              {/* These two totals are the whole output of the playground,
                  and the figure is the live value watched while rate and
                  term change, so both the name and the euro figure get
                  live-value size rather than sitting smaller than the
                  axis labels in the chart above them. */}
              <div style={{display:"flex",justifyContent:"space-between",alignItems:"baseline",marginBottom:"0.2rem"}}>
                <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,color:TXT(col, dark)}}>{label}</span>
                <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.4rem",color:TXT(col, dark),fontWeight:800}}>{eur(Math.round(val))}</span>
              </div>
              <div style={{height:28,borderRadius:6,overflow:"hidden",
                background:dark?"rgba(255,255,255,0.05)":"rgba(0,0,0,0.04)"}}>
                <motion.div initial={{width:0}} animate={{width:`${(val/maxC)*100}%`}}
                  transition={{duration:0.7,ease:"easeOut"}}
                  style={{height:"100%",background:col,opacity:0.78,borderRadius:6}}/>
              </div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",color:pal.ink2,marginTop:"0.18rem"}}>{formula}</div>
            </div>
          ))}
          <div style={{padding:"0.55rem 0.85rem",borderRadius:9,
            background:dark?`${pal.blue}0e`:`${pal.blue}07`,borderLeft:`3px solid ${pal.blue}`,
            fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.75}}>{tr(<>
            Compound earns{" "}
            <strong style={{color:pal.blueT}}>{eur(Math.round(finalC-finalS))} more</strong>,{" "}</>, <>Il composto rende <strong style={{color:pal.blueT}}>{eur(Math.round(finalC-finalS))} in più</strong>,{" "}</>)}
            {((finalC-finalS)/(finalS-principal)*100).toFixed(0)}{tr(<>% more interest than simple,
            from nothing but reinvesting.
          </>, <>% di interessi in più rispetto al semplice, solo reinvestendo.</>)}</div>
        </div>
      </div>
      </>}

      {stage>=5&&<ContinueButton dark={dark} done={stage>=6} step={6} of={6} onClick={()=>setStage(6)}
        color={pal.blue} label={tr("Now one with the rate and the term moved", "Ora uno con il tasso e la durata spostati")}/>}
    </motion.div>}

    {/* The three givens are chips, the asked-for thing is its own emphasised
        line, and the `coachTip` names the structural difference between the three
        options rather than cheering. The tip names the trap the option list is
        built from and the hint keeps the move, that repeating a multiplication is
        not the same as multiplying once, so the two do not say the same thing
        twice. */}
    {stage>=6&&<MCQ dark={dark} topic={tr("Rate in the base, time in the exponent", "Il tasso nella base, il tempo nell'esponente")}
      accent={pal.blue} flavour="trap"
      coachTip={tr("Four ways to combine a rate and a term, all of them plausible. Only one is what a bank does each year.", "Quattro modi di combinare un tasso e una durata, tutti plausibili. Solo uno è quello che fa una banca ogni anno.")}
      q={<>
        <div style={{display:"flex",flexWrap:"wrap",gap:"0.45rem",marginBottom:"0.55rem"}}>
          {[tr("P = €8,000", "P = €8.000"),tr("r = 9% per year", "r = 9% annuo"),tr("t = 15 years", "t = 15 anni")].map(t=>(
            <span key={t} style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
              fontWeight:700,color:pal.ink2,padding:"0.3rem 0.75rem",borderRadius:999,
              border:`1.5px solid ${pal.bdr}`,background:pal.card}}>{t}</span>
          ))}
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,
          color:pal.ink,lineHeight:1.5}}>{tr(<>
          Compounded annually, what is the <b style={{color:pal.blueT}}>final amount</b>?
        </>, <>Con capitalizzazione annuale, qual è la <b style={{color:pal.blueT}}>somma finale</b>?</>)}</div>
      </>}
      /* All three options name the operation in the same shape. Only the
         correct one spelling out its arithmetic makes it stand out as the
         one that has been worked; the substitution is the first line of
         the explanation. */
      options={[
        tr(`${eur(Math.round(8000*Math.pow(1.09,15)))}, compounding annually for fifteen years`, `${eur(Math.round(8000*Math.pow(1.09,15)))}, capitalizzando ogni anno per quindici anni`),
        tr(`${eur(Math.round(8000*(1+0.09*15)))}, using simple interest`, `${eur(Math.round(8000*(1+0.09*15)))}, con l'interesse semplice`),
        tr(`${eur(Math.round(8000*1.09*15))}, multiplying by rate and years`, `${eur(Math.round(8000*1.09*15))}, moltiplicando per tasso e anni`),
      ]}
      wrongNotes={[
        null,
        tr("Simple interest pays only on the original 8,000, year after year. Compounding pays on everything sitting in the account, the interest already earned included.", "L'interesse semplice paga solo sugli 8.000 iniziali, anno dopo anno. La capitalizzazione paga su tutto quello che sta nel conto, compresi gli interessi già guadagnati."),
        tr("That multiplies by the rate once and then by 15, which is neither simple nor compound. The years belong in the exponent, not beside it.", "Quello moltiplica una volta per il tasso e poi per 15, che non è né semplice né composto. Gli anni vanno nell'esponente, non accanto."),
      ]}
      correct={0}
      explanation={<ExSteps dark={dark} accent={pal.blue} steps={[
        <>{tr(<>Time goes upstairs: A = P(1+r)ᵗ = 8000 × 1.09¹⁵ ≈ <strong>{eur(Math.round(8000*Math.pow(1.09,15)))}</strong>.</>, <>Il tempo va al piano di sopra: A = P(1+r)ᵗ = 8000 × 1,09¹⁵ ≈ <strong>{eur(Math.round(8000*Math.pow(1.09,15)))}</strong>.</>)}</>,
        <>{tr(<>Simple interest would have given only <strong>{eur(Math.round(8000*(1+0.09*15)))}</strong>, so the gap of <strong>{eur(Math.round(8000*Math.pow(1.09,15)-8000*(1+0.09*15)))}</strong> is purely interest earned on interest.</>, <>L'interesse semplice avrebbe dato solo <strong>{eur(Math.round(8000*(1+0.09*15)))}</strong>, quindi il divario di <strong>{eur(Math.round(8000*Math.pow(1.09,15)-8000*(1+0.09*15)))}</strong> è puro interesse guadagnato sugli interessi.</>)}</>,
        <>{tr(<>That gap is larger than the original deposit: over fifteen years the compounding contributed more than the money you put in.</>, <>Quel divario è più grande del deposito iniziale: in quindici anni la capitalizzazione ha contribuito più dei soldi che hai messo.</>)}</>,
      ]}/>}
      takeaway={tr("Time lives in the exponent. A rate only ever lives in the base. That single structural fact is why doubling the years beats doubling the rate, and why every long-horizon decision in finance is secretly a decision about t.", "Il tempo vive nell'esponente. Un tasso vive solo nella base. Quel solo fatto strutturale è il motivo per cui raddoppiare gli anni batte raddoppiare il tasso, e per cui ogni decisione a lungo orizzonte in finanza è in segreto una decisione su t.")}
      hint={tr("Build the growth factor for a single year first, then ask what fifteen years of that does to it. Repeating a multiplication fifteen times is a different operation from multiplying by fifteen.", "Costruisci prima il fattore di crescita per un solo anno, poi chiediti che cosa gli fanno quindici anni di quello. Ripetere una moltiplicazione quindici volte è un'operazione diversa dal moltiplicare per quindici.")}
      onAnswer={v=>{if(v){pi.clearWrong();setAns(true)}else{pi.bumpWrong(tr("Two of these three pay the 9% on the original 8000 every year and never on the interest it earned. Ask of your answer whether year fifteen earns anything on years one to fourteen.", "Due di queste tre pagano il 9% sugli 8000 iniziali ogni anno e mai sugli interessi che hanno fruttato. Chiedi alla tua risposta se il quindicesimo anno guadagna qualcosa sugli anni dall'uno al quattordici."))}}}
    />}

    {ans&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(26,74,158,0.1)":"rgba(26,74,158,0.11)",
        border:`1.5px solid ${pal.blue}`,fontFamily:"'Fraunces',serif",
        fontSize:"1.2rem",color:pal.ink,lineHeight:1.85}}>{tr(<>
        A = P(1+r)ᵗ. Each year the entire balance earns interest, prior interest included.
        t sits in the exponent and not in front of it, and that is why time wins.
      </>, <>A = P(1+r)ᵗ. Ogni anno l'intero saldo frutta interessi, compresi quelli precedenti. t sta nell'esponente e non davanti, ed è per questo che il tempo vince.</>)}</div>
      <Badge dark={dark} label={tr("compound interest · A = P(1+r)ᵗ · exponential growth · simple vs compound", "interesse composto · A = P(1+r)ᵗ · crescita esponenziale · semplice contro composto")}/>
      <SlideVerdict dark={dark}/>
      <Next dark={dark} onClick={next} label={tr("Doubling time, in your head →", "Il tempo di raddoppio, a mente →")}/>
    </motion.div>}
  </>
}

//  S3: The Rule of 72 
function QF_S3({next,dark}){
  const pal=P(dark)
  const[guessYears,setGuessYears]=useState("")
  const[guessSubmitted,setGuessSubmitted]=useState(false)
  const[revealed,setRevealed]=useState(false)
  // The playground used to open on 6%, the rate the guess card asks about, so
  // the guess was answered three times over before anybody touched it. It opens
  // on 8% instead: a rate the clean-division chips already print as 9y, so the
  // readout gives nothing away, and the one rate where the shortcut is almost
  // exact, which is the right place to start a sweep that ends in drift.
  const[playRate,setPlayRate]=useState(8)
  const[ans,setAns]=useState(null)
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",9000)},[])

  // 5%, because the slide works out 6% twice in prose and in the chips, and
  // never works out 5% anywhere.
  const exact5=Math.log(2)/Math.log(1.05)
  const playExact=Math.log(2)/Math.log(1+playRate/100)
  const play72=72/playRate


  // Pi watched this question in silence before. A miss now brings a real
  // hand on the first attempt, because a second blind guess teaches nothing.
  const pi = useCoachCompanion({ dark, wrongThreshold: 1 })

  return<>
    <CoachTakeover {...pi.takeoverProps}/>
    <SlideIntro dark={dark} beats={[
      {mood:"idle",eyebrow:"Coach Pi",
       text:tr("There is a shortcut on this slide that I still use, and it does not need a calculator.", "C'è una scorciatoia in questa slide che uso ancora, e non serve una calcolatrice.")},
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}}>
      <SlideEyebrow dark={dark} accent={pal.blue} eyebrow={tr("The Rule of 72", "La regola del 72")}>{tr(<>
        Nobody taught me this one,<br/>
        <span style={{color:pal.blueT}}>and I am still annoyed about it.</span></>, <>Nessuno me l'ha insegnata,<br/><span style={{color:pal.blueT}}>e la cosa mi infastidisce ancora.</span></>)}
      </SlideEyebrow>
      {/* The whole slide is about one number, so 72 is the hero, with the
          division it stands for written beside it, and the two paragraphs
          become a lead line plus one chip per claim. The question card
          directly below asks itself, so nothing here announces it. */}
      {/* THE THREAD: one quiet line saying where the reader has just come
          from. Every chapter wears the same shape for it, so it reads as a
          hand-off rather than as the first sentence of the lesson. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.24rem,4vw,1.34rem)",
        fontWeight:500,color:pal.ink,lineHeight:1.6,
        marginTop:"0.75rem",marginBottom:"1rem",
        padding:"0.85rem 1rem",borderRadius:14,
        borderLeft:`5px solid ${pal.sand}`,
        background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>{tr(<>
        Compounding needed a formula and something to compute it with. It also answers to <b style={{color:pal.sandT,fontWeight:800}}>one division you can do in a queue</b>, and nobody mentions it.
      </>, <>La capitalizzazione richiedeva una formula e qualcosa con cui calcolarla. Risponde anche a <b style={{color:pal.sandT,fontWeight:800}}>una divisione che puoi fare in fila alla cassa</b>, e nessuno lo dice.</>)}</div>
      {/* FIVE SENTENCES FOR ONE CLAIM, before anything happens: Pi says
          "there is a shortcut on this slide that I still use, and it does
          not need a calculator", the heading says nobody taught it, the
          hand-off says "one division you can do in a queue", this line said
          it again, and the three chips under the formula say "no
          calculator, no formula, one number divided by the rate". The chips
          sit on the formula, so the chips keep it. */}
      <div style={{textAlign:"center",marginBottom:"0.7rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.9rem,8vw,2.6rem)",fontWeight:800,
          color:pal.ink,lineHeight:1.15,letterSpacing:"-0.02em"}}>
          {tr(<><span style={{color:pal.blueT}}>72</span> ÷ rate = years to double
        </>, <><span style={{color:pal.blueT}}>72</span> ÷ tasso = anni per raddoppiare</>)}</div>
      </div>
      <div style={{display:"flex",flexWrap:"wrap",gap:"0.45rem",justifyContent:"center",marginBottom:"0.9rem"}}>
        {[tr("No calculator", "Niente calcolatrice"),tr("No formula", "Niente formula"),tr("One number divided by the rate", "Un numero diviso per il tasso")].map(t=>(
          <span key={t} style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,
            color:pal.blueT,padding:"0.35rem 0.85rem",borderRadius:999,
            border:`1.5px solid ${pal.blue}55`,background:dark?`${pal.blue}12`:`${pal.blue}08`}}>{t}</span>
        ))}
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
        lineHeight:1.8,marginBottom:"1rem"}}>{tr(<>
        And why it works is where the real mathematics begins.
      </>, <>E il perché funziona è dove comincia la vera matematica.</>)}</div>
    </motion.div>

    {/* Guess. The rate asked here must be one no card below works out: 6% is
        printed as 69.3 ÷ 6 = 11.55 in the derivation and as 6% → 12y in the
        clean-division row, so asking about 6% handed the answer over twice
        before the reader could commit to anything. */}
    <div style={{borderRadius:12,overflow:"hidden",marginBottom:"0.85rem",
      border:`2px solid ${pal.blue}45`,
      boxShadow:dark?`0 6px 24px ${pal.blue}18`:`0 4px 16px ${pal.blue}0e`}}>
      <div style={{padding:"0.75rem 1.1rem",
        background:dark?"linear-gradient(135deg,#0c0e16,#101828)":"linear-gradient(135deg,#f0f4fc,#c8d8f4)",
        borderBottom:`1.5px solid ${pal.blue}28`}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:700,color:pal.ink}}>{tr(<>
          At 5% annual return, how many years to double?
        </>, <>Con un rendimento annuo del 5%, quanti anni per raddoppiare?</>)}</div>
      </div>
      <div className="kaus-cardx" style={{padding:"0.85rem 1.1rem",background:dark?"#0e1018":"#fafcff"}}>
        {!guessSubmitted&&<>
          <div style={{display:"flex",gap:"0.5rem",alignItems:"center",marginBottom:"0.2rem"}}>
            <input value={guessYears} aria-label={tr("Your guess, in years", "La tua stima, in anni")}
              onChange={e=>setGuessYears(e.target.value.replace(/\D/g,"").slice(0,2))}
              onKeyDown={e=>{if(e.key==="Enter"&&guessYears)setGuessSubmitted(true)}}
              inputMode="numeric" placeholder="?"
              style={{width:72,padding:"0.5rem",borderRadius:12,
                border:`2px solid ${pal.blue}50`,background:dark?"#12141c":"#fff",
                color:pal.ink,fontFamily:"'DM Mono',monospace",fontSize:"1.7rem",
                fontWeight:700,outline:"none",textAlign:"center"}}/>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink2}}>{tr(<>years</>, <>anni</>)}</div>
            <motion.button whileHover={{scale:1.06,y:-1}} whileTap={{scale:0.93}}
              onClick={()=>{if(guessYears)setGuessSubmitted(true)}}
              /* A bare arrow gives no idea what committing the guess
                 does, so the label says it. */
              style={{padding:"0.5rem 1.1rem",borderRadius:12,border:"none",cursor:"pointer",
                background:pal.blueF,color:"#fff",fontFamily:"'DM Mono',monospace",
                fontSize:"1.03rem",fontWeight:700}}>{tr(<>Lock in my guess →</>, <>Blocca la mia stima →</>)}</motion.button>
          </div>
        </>}
        {guessSubmitted&&(()=>{
          const g=parseInt(guessYears), close=Math.abs(g-exact5)<=2
          return<>
            <motion.div initial={{opacity:0,scale:0.97}} animate={{opacity:1,scale:1}}
              style={{padding:"0.75rem 0.9rem",borderRadius:12,marginBottom:"0.65rem",
                background:close?(dark?`${pal.blue}18`:`${pal.blue}0c`):(dark?`${pal.gold}12`:`${pal.gold}08`),
                border:`1.5px solid ${close?pal.blue:pal.gold}50`}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,
                color:TXT(close?pal.blue:pal.gold, dark),marginBottom:"0.2rem"}}>
                {/* The miss headline had 11.9 typed into it, which is now the
                    wrong rate's answer. It reads off the same constant the
                    line below it does, so the two can never disagree. */}
                {close?tr("Sharp instinct.", "Istinto preciso."):tr(`The exact answer is ${exact5.toFixed(1)} years.`, `La risposta esatta è ${exact5.toFixed(1).replace(".", ",")} anni.`)}
              </div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.75}}>
                {close
                  ?tr(`You said ${g}. Exact: ${exact5.toFixed(1)} years. There is a mental shortcut that gets you there in one second.`, `Hai detto ${g}. Esatto: ${exact5.toFixed(1).replace(".", ",")} anni. C'è una scorciatoia mentale che ti ci porta in un secondo.`)
                  :tr(`You said ${g}. Exact: ${exact5.toFixed(1)} years. There is a mental shortcut that gets you there in one second, and a single constant is doing all the work in it.`, `Hai detto ${g}. Esatto: ${exact5.toFixed(1).replace(".", ",")} anni. C'è una scorciatoia mentale che ti ci porta in un secondo, e una sola costante fa tutto il lavoro.`)}
              </div>
            </motion.div>
            {/* A CONTINUE IS NOT A QUESTION. The page says in ungated prose
                "and why it works is where the real mathematics begins", and
                then put the exponential argument and the ln(2) derivation
                behind this. It stays as a way of marking where you are, and
                the derivation below no longer waits for it. */}
            {!revealed&&<motion.button whileHover={{scale:1.03,y:-1}} whileTap={{scale:0.96}}
              onClick={()=>setRevealed(true)}
              style={{width:"100%",padding:"0.7rem",borderRadius:12,border:"none",cursor:"pointer",
                background:pal.blueF,color:"#fff",fontFamily:"'DM Mono',monospace",
                fontSize:"1.03rem",fontWeight:700}}>{tr(<>
              show me the mathematics →
            </>, <>fammi vedere la matematica →</>)}</motion.button>}
          </>
        })()}
      </div>
    </div>

    {/* The derivation */}
    {<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}
      style={{display:"flex",flexDirection:"column",gap:"0.6rem",marginBottom:"0.85rem"}}>

      {/* Why does doubling take a specific time? */}
      <div style={{borderRadius:12,overflow:"hidden",border:`2px solid ${pal.blue}45`}}>
        <div style={{padding:"0.6rem 1rem",
          background:dark?"linear-gradient(135deg,#0c0e16,#101828)":"linear-gradient(135deg,#f0f4fc,#c8d8f4)",
          borderBottom:`1.5px solid ${pal.blue}28`,
          fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:700,color:pal.blueT,lineHeight:1.4}}>{tr(<>
          Why does doubling take a precise, predictable amount of time?
        </>, <>Perché raddoppiare richiede un tempo preciso e prevedibile?</>)}</div>
        <div style={{padding:"0.85rem 1rem",background:dark?"#0e1018":"#fafcff"}}>
          {/* The setup, the property, a worked instance and the
              conclusion, carried by a lead line with the property stated
              at heading size, the instance as its own evidence line, and
              the conclusion on a tinted strip, rather than six flat
              uniform lines. */}
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.8,
            marginBottom:"0.55rem"}}>{tr(<>
            Each year, your money grows by the same percentage. That percentage is always applied
            to the <em>current</em> total, which itself grows every year.
          </>, <>Ogni anno, i tuoi soldi crescono della stessa percentuale. Quella percentuale si applica sempre al totale <em>attuale</em>, che a sua volta cresce ogni anno.</>)}</div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:700,color:pal.ink,
            lineHeight:1.5,marginBottom:"0.55rem"}}>{tr(<>
            This creates an exponential curve, and exponential curves{" "}
            <span style={{color:pal.blueT}}>always take the same amount of time to double</span>,
            regardless of where they start.
          </>, <>Questo crea una curva esponenziale, e le curve esponenziali <span style={{color:pal.blueT}}>impiegano sempre lo stesso tempo a raddoppiare</span>, ovunque partano.</>)}</div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",color:pal.ink,
            padding:"0.5rem 0.8rem",borderRadius:9,marginBottom:"0.55rem",
            background:dark?`${pal.blue}12`:`${pal.blue}08`,border:`1.5px solid ${pal.blue}35`}}>{tr(<>
            €100 at 7% doubles in the same time as €1,000,000 at 7%.
          </>, <>€100 al 7% raddoppiano nello stesso tempo di €1.000.000 al 7%.</>)}</div>
          {/* The line above it, €100 at 7% doubling in the same time as a
              million at 7%, IS "the starting amount is irrelevant, only the
              rate matters", in numbers the reader can check. */}
        </div>
      </div>


    </motion.div>}

    {/* The challenge is gated on the reveal. The tip reads the option list rather
        than summarising the section above and the ExNote below, which both
        already make the 72 against 69.3 point. */}
    {guessSubmitted&&revealed&&<MCQ dark={dark} topic={tr("Doubling time in your head", "Il tempo di raddoppio a mente")}
      accent={pal.gold} flavour="quick"
      coachTip={tr("Higher rate, shorter wait, always. Hold each option against that before you divide anything.", "Tasso più alto, attesa più breve, sempre. Confronta ogni opzione con questo prima di dividere qualsiasi cosa.")}
      q={<>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"2rem",fontWeight:800,
          color:pal.goldT,lineHeight:1.2,marginBottom:"0.4rem"}}>{tr(<>16% per year</>, <>16% annuo</>)}</div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,
          color:pal.ink,lineHeight:1.5}}>{tr(<>
          No calculator. How long until the fund <b style={{color:pal.goldT}}>doubles</b>?
        </>, <>Niente calcolatrice. Quanto ci vuole perché il fondo <b style={{color:pal.goldT}}>raddoppi</b>?</>)}</div>
      </>}
      /* All three options name only the operation; the division is the
         ExFormula below. An option that shows its arithmetic while the
         others do not reads as the worked one. */
      options={[
        tr("4.5 years, dividing the constant by the rate", "4,5 anni, dividendo la costante per il tasso"),
        tr("16 years, the same as the interest rate percentage", "16 anni, come la percentuale del tasso di interesse"),
        tr("9 years, dividing the constant by half the rate", "9 anni, dividendo la costante per metà del tasso"),
      ]}
      wrongNotes={[
        null,
        tr("Rate and doubling time move AGAINST each other: a higher rate doubles the money sooner. The two happen to read the same near 8.5% and nowhere else.", "Tasso e tempo di raddoppio vanno in direzioni OPPOSTE: un tasso più alto raddoppia i soldi prima. I due si leggono uguali vicino all'8,5% e da nessun'altra parte."),
        tr("72 ÷ 8 is the doubling time for 8 per cent, not for 16. The rate goes into the division whole.", "72 ÷ 8 è il tempo di raddoppio per l'8 per cento, non per il 16. Il tasso entra intero nella divisione."),
      ]}
      correct={0}
      explanation={<>
        <ExFormula dark={dark} accent={pal.gold} formula="72 ÷ 16 = 4.5 years"
          caption={<>{tr(<>The exact answer is ln(2)/ln(1.16) = 4.67 years, so the shortcut lands two months early on a four-and-a-half-year wait.</>, <>La risposta esatta è ln(2)/ln(1,16) = 4,67 anni, quindi la scorciatoia arriva due mesi prima su un'attesa di quattro anni e mezzo.</>)}</>}/>
        <ExNote dark={dark} accent={pal.teal} label={tr("Why 72 and not the honest 69.3", "Perché 72 e non l'onesto 69,3")}>{tr(<>
          69.3 ÷ 16 = 4.33, which is further from 4.67 than 4.5 is. Rounding the constant up compensates for the ln(1+r) ≈ r approximation: two errors pointing opposite ways, and somebody noticed. 72 also lands on a clean half here, which never hurt a shortcut.
        </>, <>69,3 ÷ 16 = 4,33, che è più lontano da 4,67 di quanto lo sia 4,5. Arrotondare la costante per eccesso compensa l'approssimazione ln(1+r) ≈ r: due errori che puntano in versi opposti, e qualcuno se n'è accorto. Qui 72 cade anche su una mezza unità pulita, il che non ha mai fatto male a una scorciatoia.</>)}</ExNote>
      </>}
      takeaway={tr("Doubling time falls as the rate rises, so the two move against each other. They cross once, near 8.5%, where the years and the rate happen to read the same, and everywhere else an answer that matches them has confused a division for a coincidence.", "Il tempo di raddoppio scende quando il tasso sale, quindi i due vanno in direzioni opposte. Si incrociano una volta, vicino all'8,5%, dove gli anni e il tasso si leggono per caso uguali, e altrove una risposta che li fa coincidere ha scambiato una divisione per una coincidenza.")}
      hint={tr("Estimate before you calculate. Money growing at 16% a year is up roughly a sixth annually, so doubling should land in a handful of years rather than a decade and a half. That alone strikes one option off the list.", "Stima prima di calcolare. Il denaro che cresce del 16% all'anno sale di circa un sesto all'anno, quindi il raddoppio dovrebbe arrivare in una manciata di anni, non in quindici. Questo da solo cancella un'opzione dalla lista.")}
      onAnswer={v=>{if(v){pi.clearWrong();setAns(true)}else{pi.bumpWrong(tr("16 years because the rate is 16 is a coincidence mistaken for a method. At 24% the same reasoning would give you 24 years, when the real wait is a little over three.", "16 anni perché il tasso è 16 è una coincidenza scambiata per un metodo. Al 24% lo stesso ragionamento ti darebbe 24 anni, quando l'attesa vera è poco più di tre."))}}}
    />}

    {ans&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(26,74,158,0.1)":"rgba(26,74,158,0.11)",
        border:`1.5px solid ${pal.blue}`,fontFamily:"'Fraunces',serif",
        fontSize:"1.2rem",color:pal.ink,lineHeight:1.85}}>
        {/* JSX eats the newline before a bold run, so the full stop and the
            bold text need the space written in or they render joined. */}{tr(<>
        t = ln(2)/ln(1+r). Approximation: ln(1+r)≈r gives t≈69.3/rate%.{" "}
        <strong style={{color:pal.blueT}}>Round to 72 for exact integer division at common rates</strong>: under 1% off around
        6% to 10%, drifting either side of that.
      </>, <>t = ln(2)/ln(1+r). Approssimazione: ln(1+r)≈r dà t≈69,3/tasso%. <strong style={{color:pal.blueT}}>Arrotonda a 72 per una divisione intera esatta ai tassi comuni</strong>: sotto l'1% di errore tra il 6% e il 10% circa, e si allontana da entrambi i lati.</>)}</div>
      <Badge dark={dark} label={tr("rule of 72 · natural logarithm · Taylor approximation · doubling time", "regola del 72 · logaritmo naturale · approssimazione di Taylor · tempo di raddoppio")}/>
      <SlideVerdict dark={dark}/>
      <Next dark={dark} onClick={next} label={tr("Where the 72 comes from →", "Da dove viene il 72 →")}/>
    </motion.div>}
  </>
}

//  S4: Mortgages & Annuities 
// ── Halving the rate, and watching the product land ─────────────────────────
// THE ROW USED TO BE THREE FIXED CHIPS AND A "?" THAT NEVER ANSWERED.
// The slide's whole claim is that rate times doubling-time is nearly
// constant and settling on something, and it asked the reader to believe
// three printed products and then take 69.3 from the algebra underneath.
// Halving is one press now, the numbers are computed rather than typed
// (t = ln2 / ln(1+r), product = 100r·t), and the reader is the one who
// keeps halving until it stops moving. Nothing here is rounded into
// agreement: 85.5, 77.7, 73.6, 71.5, 70.4 is the real sequence, falling.
function HalveChain({ dark }){
  const pal = P(dark)
  const [n, setN] = useState(3)
  const [landed, setLanded] = useState(false)
  const rows = Array.from({ length: n }, (_, i) => {
    const r = 0.5 / Math.pow(2, i)
    const t = Math.log(2) / Math.log(1 + r)
    return { pct: r * 100, t, prod: r * 100 * t }
  })
  const chip = (strong) => ({
    padding:"0.4rem 0.7rem", borderRadius:9,
    border:`${strong?2:1.5}px solid ${strong?pal.gold:pal.gold+"45"}`,
    background: strong ? (dark?`${pal.gold}20`:`${pal.gold}14`) : (dark?`${pal.gold}12`:`${pal.gold}08`),
    fontFamily:"'DM Mono',monospace", fontSize:strong?"1.2rem":"1.12rem",
    fontWeight:strong?800:700, color:strong?pal.goldT:pal.ink,
  })
  return <div>
    <div style={{ display:"flex", flexWrap:"wrap", gap:"0.4rem", alignItems:"center" }}>
      {rows.map((r, i) => (
        <React.Fragment key={i}>
          <motion.div initial={i > 2 ? { opacity:0, scale:0.8 } : false}
            animate={{ opacity:1, scale:1 }} style={chip(false)}>
            {/* +toFixed trims its own zeros, so 12.5 does not print as
                12.50 beside 6.25 and 3.125. */}
            {+r.pct.toFixed(3)}% × {r.t.toFixed(1)}y
            {" = "}<span style={{ color:pal.goldT }}>{r.prod.toFixed(1)}</span>
          </motion.div>
          <span aria-hidden="true" style={{ color:pal.ink2, fontFamily:"'DM Mono',monospace" }}>→</span>
        </React.Fragment>
      ))}
      {landed
        ? <motion.div initial={{ opacity:0, scale:0.8 }} animate={{ opacity:1, scale:1 }}
            style={chip(true)}>69.3</motion.div>
        : <motion.button type="button" whileTap={{ scale:0.95 }}
            onClick={() => { if (n < 5) setN(n + 1); else setLanded(true) }}
            style={{ ...chip(true), cursor:"pointer", minHeight:44 }}>
            {n < 5 ? tr("halve it again", "dimezzalo ancora") : tr("so where does it land?", "quindi dove arriva?")}
          </motion.button>}
    </div>
    {landed && <div style={{ marginTop:"0.5rem", fontFamily:"'Fraunces',serif",
      fontSize:"1.2rem", color:pal.ink2, lineHeight:1.7 }}>{tr(<>
      It never stops falling and it never gets past 69.3. Keep halving for ever and that is
      the number you are left with.
    </>, <>Non smette mai di scendere e non va mai oltre 69,3. Continua a dimezzare per sempre ed è quello il numero che ti resta.</>)}</div>}
  </div>
}

function QF_S3B({next, dark}) {
  const pal=P(dark)
  const[playRate,setPlayRate]=useState(8)
  const playExact=Math.log(2)/Math.log(1+playRate/100)
  const play72=72/playRate
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  return <>
    <SlideIntro dark={dark} beats={[
      {mood:"exploring",eyebrow:"Coach Pi",
       text:tr("Bankers divided by 72 for centuries before anybody checked where the 72 came from. It holds up, and here is why.", "I banchieri hanno diviso per 72 per secoli prima che qualcuno controllasse da dove veniva il 72. Regge, ed ecco perché.")},
    ]}/>
    <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
      letterSpacing:"0.1em",textTransform:"uppercase",color:TXT(pal.gold, dark),marginBottom:"0.3rem"}}>{tr(<>
      Where the 72 comes from
    </>, <>Da dove viene il 72</>)}</div>
      {/* The shortcut: intuition, not formula. */}
      <div style={{borderRadius:12,overflow:"hidden",border:`2px solid ${pal.gold}45`}}>
        <div style={{padding:"0.6rem 1rem",
          background:dark?`${pal.gold}12`:`${pal.gold}08`,
          borderBottom:`1.5px solid ${pal.gold}28`,
          fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:700,color:pal.goldT,lineHeight:1.4}}>{tr(<>
          So how do you find the doubling time without a calculator?
        </>, <>Quindi come trovi il tempo di raddoppio senza calcolatrice?</>)}</div>
        <div style={{padding:"0.85rem 1rem",background:dark?"rgba(0,0,0,0.12)":"#fff",
          display:"flex",flexDirection:"column",gap:"0.5rem"}}>
          {/* The sequence is three genuine halvings, each one checked,
              and the product is shown shrinking towards something rather
              than asserted constant: 85, then 78, then 74, so the reader
              reaches the next paragraph already asking what it is
              settling on. Doubling at 10% takes 7.3 years, not 10, and a
              10-year figure would contradict the 69.3 the next paragraph
              derives, since 69.3 divided by 10 is 6.9. */}
          {/* The three rates and the three times were spelled out here AND
              printed in the chips underneath, so the reader read the same
              six numbers twice and the chips became decoration. The
              sentence keeps the anchor and the pattern; the figures belong
              to the row that multiplies them. */}
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.92}}>{tr(<>
            Start from what you know: at 100% a year your money doubles in exactly 1 year.
            Now halve the rate, and keep halving it. Each halving very nearly{" "}
            <strong style={{color:pal.goldT}}>doubles the time</strong>, which means the two
            of them multiply out to almost the same number every time. Watch it:
          </>, <>Parti da quello che sai: al 100% all'anno i tuoi soldi raddoppiano esattamente in 1 anno. Ora dimezza il tasso, e continua a dimezzarlo. Ogni dimezzamento quasi <strong style={{color:pal.goldT}}>raddoppia il tempo</strong>, il che vuol dire che i due moltiplicati danno quasi lo stesso numero ogni volta. Guarda:</>)}</div>
          <HalveChain dark={dark}/>
          {/* The constant 69.3 is derived here rather than handed over
              with the door closed on the reason: the derivation is two
              lines long. A hero line, a short derivation and a worked
              figure replace five flat lines. */}
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:700,
            color:pal.ink,lineHeight:1.5}}>{tr(<>
            So doubling time is <strong style={{color:pal.goldT}}>that number ÷ rate</strong>, and
            the number those products are closing in on is not arbitrary.
          </>, <>Quindi il tempo di raddoppio è <strong style={{color:pal.goldT}}>quel numero ÷ tasso</strong>, e il numero a cui si stanno avvicinando quei prodotti non è arbitrario.</>)}</div>
          {/* Three algebraic moves, and the sentence after them is the
              reason they were worth reading. Run together they looked like
              a formula someone was reciting; on the rail the reader can see
              it is three short steps and that they could have taken them
              themselves. */}
          <ExSteps dark={dark} accent={pal.gold} steps={[
            <>{tr(<>Doubling means (1+r)ᵗ = 2, so t = ln2 ÷ ln(1+r).</>, <>Raddoppiare vuol dire (1+r)ᵗ = 2, quindi t = ln2 ÷ ln(1+r).</>)}</>,
            <>{tr(<>For the smallish rates real investments pay, ln(1+r) is very nearly just r,
              which leaves <strong style={{color:pal.goldT}}>t ≈ ln2 ÷ r</strong>.</>, <>Per i tassi piuttosto piccoli che pagano gli investimenti veri, ln(1+r) è quasi esattamente r, il che lascia <strong style={{color:pal.goldT}}>t ≈ ln2 ÷ r</strong>.</>)}</>,
            <>{tr(<>And ln2 = 0.693, so in percentage terms the constant is{" "}
              <strong style={{color:pal.goldT}}>69.3</strong>.</>, <>E ln2 = 0,693, quindi in termini percentuali la costante è <strong style={{color:pal.goldT}}>69,3</strong>.</>)}</>,
          ]}/>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.8}}>{tr(<>
            That is the derivation, and it is worth knowing: it tells you the rule is
            an approximation, and exactly which approximation.
          </>, <>Questa è la derivazione, e vale la pena saperla: ti dice che la regola è un'approssimazione, ed esattamente quale.</>)}</div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.8}}>{tr(<>
            At 6%: 69.3 ÷ 6 = 11.55 years, against an exact 11.9. Close enough to do while
            someone is still talking.
          </>, <>Al 6%: 69,3 ÷ 6 = 11,55 anni, contro gli 11,9 esatti. Abbastanza vicino da farlo mentre qualcuno sta ancora parlando.</>)}</div>
        </div>
      </div>

      {/* ORDER SWAPPED, AND THE RUN IS WHY. The reader guessed a doubling
          time, then met 3662px of unbroken reading before the next thing they
          could touch: the derivation, then the 72-against-69.3 refinement,
          then the sweep that proves the whole claim. The sweep is the
          evidence, so it now comes straight after the derivation lands on
          69.3, and the refinement reads as the consequence of what the sweep
          has just shown rather than as a detour before it. 72 is not
          introduced late by this: the slide's own headline formula is
          72 / rate. */}
      {/* Try it: any rate. */}
      <div style={{borderRadius:12,overflow:"hidden",border:`2px solid ${pal.blue}45`}}>
        <div style={{padding:"0.6rem 1rem",
          background:dark?`${pal.blue}12`:`${pal.blue}08`,
          borderBottom:`1.5px solid ${pal.blue}28`,
          fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:700,color:pal.blueT,lineHeight:1.4}}>{tr(<>
          Try it yourself
        </>, <>Prova tu</>)}</div>
        <div style={{padding:"0.85rem 1rem",background:dark?"rgba(0,0,0,0.12)":"#fff",
          display:"flex",flexDirection:"column",gap:"0.55rem"}}>
          <DoPill dark={dark} color={pal.blue} cue="↓" center={false}>{tr(<>Pick a rate</>, <>Scegli un tasso</>)}</DoPill>
          {/* Sweeping the whole row of rates is what shows WHERE the
              approximation holds, which is the only thing that says when
              it can be trusted. Two bars and no stated purpose leave that
              to be inferred. */}
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.65}}>{tr(<>
            Sweep the whole row and watch the <b style={{color:pal.blueT}}>gap between the two
            bars</b>. It proves where the shortcut is safe: the two lines sit almost on top of each
            other across the rates real investments pay, and only pull apart at the extremes, which
            is exactly where nobody needs a mental shortcut anyway.
          </>, <>Scorri tutta la fila e guarda il <b style={{color:pal.blueT}}>divario tra le due barre</b>. Dimostra dove la scorciatoia è sicura: le due linee stanno quasi una sopra l'altra per i tassi che pagano gli investimenti veri, e si separano solo agli estremi, che è esattamente dove nessuno ha bisogno di una scorciatoia mentale.</>)}</div>
          {/* 44px MINIMUM ON EACH ONE, and the row wraps rather than
              shrinking them. "2%" is three characters, so padding alone left
              a 34px target on a phone against a floor of 40 that every other
              control in the project clears. The row already wrapped, so the
              only thing a wider button costs is a third line. */}
          <div style={{display:"flex",gap:"0.3rem",flexWrap:"wrap"}}>
            {[2,3,4,5,6,7,8,9,10,12,15,18,24].map(r=>(
              <motion.button key={r} whileHover={{scale:1.1,y:-2,boxShadow:`0 4px 12px ${pal.blue}35`}} whileTap={{scale:0.93}} onClick={()=>setPlayRate(r)}
                style={{padding:"0.35rem 0.6rem",minWidth:44,borderRadius:6,cursor:"pointer",
                  fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:playRate===r?700:400,
                  background:playRate===r?pal.blueF:(dark?"rgba(255,255,255,0.07)":"rgba(0,0,0,0.05)"),
                  color:TXT(playRate===r?"#fff":pal.ink, dark),border:`1.5px solid ${playRate===r?pal.blue:pal.bdr}`,
                  transition:"background 0.15s,border-color 0.15s"}}>
                {r}%
              </motion.button>
            ))}
          </div>

          {/* Result: animated readout with a bar comparison. */}
          <AnimatePresence mode="wait">
            <motion.div key={playRate}
              initial={{opacity:0,y:6,scale:0.98}} animate={{opacity:1,y:0,scale:1}} exit={{opacity:0}}
              transition={{duration:0.25}}
              style={{borderRadius:12,overflow:"hidden",border:`1.5px solid ${pal.blue}40`}}>
              <div style={{padding:"0.75rem 0.9rem",background:dark?`${pal.blue}10`:`${pal.blue}07`,
                display:"flex",alignItems:"baseline",gap:"0.6rem",flexWrap:"wrap"}}>
                {tr(<><span style={{fontSize:"1.3rem"}}>⏱️</span>
                <span style={{fontFamily:"'DM Mono',monospace",fontSize:"2rem",fontWeight:700,color:pal.blueT,lineHeight:1}}>
                  {play72.toFixed(1)}
                </span>
                <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink2}}>years to double at {playRate}%</span></>, <><span style={{fontSize:"1.3rem"}}>⏱️</span><span style={{fontFamily:"'DM Mono',monospace",fontSize:"2rem",fontWeight:700,color:pal.blueT,lineHeight:1}}>{play72.toFixed(1).replace(".", ",")}</span><span style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink2}}>anni per raddoppiare al {playRate}%</span></>)}
              </div>
              <div style={{padding:"0.7rem 0.9rem",background:dark?"rgba(0,0,0,0.15)":"#fff",
                display:"flex",flexDirection:"column",gap:"0.4rem"}}>
                {[
                  {label:tr("Rule of 72", "Regola del 72"),sub:`72 ÷ ${playRate}`,val:play72,col:pal.blue},
                  {label:tr("Exact", "Esatto"),sub:`ln(2)/ln(1.${String(playRate).padStart(2,"0")})`,val:playExact,col:pal.teal},
                ].map(({label,sub,val,col})=>(
                  <div key={label} style={{display:"flex",alignItems:"center",
                    gap:"clamp(0.3rem,1.8vw,0.55rem)"}}>
                    {/* This row is the whole point of the rate sweep, how
                        far the shortcut sits from the truth, so neither
                        its name nor its figure goes under 1rem. */}
                    {/* 92px held "Exact" and not "Rule of 72", which needs
                        108 at this size: the shortcut's row stood two lines
                        tall beside a one-line row, on the pair the slide
                        exists to set against each other. The name column now
                        fits the longer name and the figure column, which only
                        ever holds six characters and a y, gives back what it
                        takes, so the bars keep their width. */}
                    {/* AND AT 320 THE TWO FIXED COLUMNS WERE WIDER THAN
                        THE ROW. 108 and 84 is 192 before the gaps, where
                        this card has about 180 to give on the narrowest
                        phone, so the bar was squeezed to nothing and
                        "9.00y" printed 12px out past the card. Both
                        columns and their type scale with the viewport and
                        are back at full size by 390; the bar keeps
                        whatever is left, which at 320 is a hint rather
                        than a measure, and the two figures, which are the
                        point of the row, stay whole. */}
                    <div style={{width:"clamp(88px,28vw,108px)",flexShrink:0,whiteSpace:"nowrap",
                      fontFamily:"'DM Mono',monospace",fontSize:"clamp(0.88rem,4.6vw,1.12rem)",
                      fontWeight:700,
                      color:TXT(col, dark)}}>{label}</div>
                    <div style={{flex:1,height:9,borderRadius:6,background:dark?"rgba(255,255,255,0.07)":"rgba(0,0,0,0.06)",overflow:"hidden"}}>
                      {/* Scaled to 36, the row's own maximum, not to a
                          constant 30: at 2% both bars were over 30 and
                          clamped to full width, so the biggest gap in the
                          row showed as no gap. */}
                      <motion.div initial={{width:0}} animate={{width:`${Math.min(100,(val/36)*100)}%`}}
                        transition={{duration:0.5,ease:"easeOut"}}
                        style={{height:"100%",borderRadius:6,background:col}}/>
                    </div>
                    <div style={{width:"clamp(54px,17vw,84px)",flexShrink:0,textAlign:"right",
                      whiteSpace:"nowrap",
                      fontFamily:"'DM Mono',monospace",fontSize:"clamp(0.95rem,4.9vw,1.2rem)",
                      fontWeight:800,
                      color:TXT(col, dark)}}>{val.toFixed(2)}{tr("y", " a")}</div>
                  </div>
                ))}
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,marginTop:"0.15rem"}}>{tr(<>
                  error: <strong style={{color:pal.goldT}}>{Math.abs(play72-playExact).toFixed(2)} years</strong>,{" "}
                  <strong style={{color:pal.goldT}}>{(Math.abs(play72-playExact)/playExact*100).toFixed(1)}% off</strong></>, <>errore: <strong style={{color:pal.goldT}}>{Math.abs(play72-playExact).toFixed(2).replace(".", ",")} anni</strong>, <strong style={{color:pal.goldT}}>{(Math.abs(play72-playExact)/playExact*100).toFixed(1).replace(".", ",")}% di scarto</strong></>)}
                  {(() => {const rel=Math.abs(play72-playExact)/playExact
                    return rel<0.02?tr(", remarkably tight", ", notevolmente preciso"):rel<0.05?tr(", still a good mental estimate", ", ancora una buona stima mentale"):tr(", and this is where the shortcut starts to drift", ", ed è qui che la scorciatoia comincia a perdere precisione")})()}
                </div>
              </div>
            </motion.div>
          </AnimatePresence>
        </div>
      </div>

      {/* Why 72 specifically */}
      <div style={{borderRadius:12,overflow:"hidden",border:`2px solid ${pal.teal}45`}}>
        <div style={{padding:"0.6rem 1rem",
          background:dark?`${pal.teal}10`:`${pal.teal}07`,
          borderBottom:`1.5px solid ${pal.teal}28`,
          fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:700,color:pal.tealT,lineHeight:1.4}}>{tr(<>
          Then why 72, not 69?
        </>, <>E allora perché 72, e non 69?</>)}</div>
        <div style={{padding:"0.85rem 1rem",background:dark?"rgba(0,0,0,0.12)":"#fff",
          display:"flex",flexDirection:"column",gap:"0.5rem"}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.92}}>{tr(<>
            Because 72 is a far more useful number than 69.3 in your head.{" "}
            <strong style={{color:pal.goldT}}>72 divides evenly by 2, 3, 4, 6, 8, 9 and 12</strong>, exactly the rates
            people actually encounter. At each of those rates, you get a clean whole number instantly:
          </>, <>Perché 72 è un numero molto più comodo di 69,3 a mente. <strong style={{color:pal.goldT}}>72 è divisibile per 2, 3, 4, 6, 8, 9 e 12</strong>, esattamente i tassi che si incontrano davvero. A ognuno di quei tassi, ottieni subito un numero intero pulito:</>)}</div>
          <div style={{display:"flex",flexWrap:"wrap",gap:"0.35rem"}}>
            {[[2,36],[3,24],[4,18],[6,12],[8,9],[9,8],[12,6]].map(([r,y])=>(
              <div key={r} style={{padding:"0.35rem 0.75rem",borderRadius:6,
                background:dark?`${pal.teal}14`:`${pal.teal}09`,
                border:`1.5px solid ${pal.teal}35`,
                fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700,color:pal.tealT}}>
                {r}% → {y}y
              </div>
            ))}
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.88}}>{tr(<>
            And the rounding buys more than convenience: the small change from 69.3 to 72
            actually <em>corrects</em> for a slight inaccuracy in the approximation itself, so
            the two imprecisions cancel. Over the range anyone actually quotes, above about 4%,
            72 is genuinely more accurate than 69.3. Below that the correction is overpaying and
            plain 69.3 wins again.
          </>, <>E l'arrotondamento compra più della comodità: il piccolo cambio da 69,3 a 72 in realtà <em>corregge</em> una leggera imprecisione dell'approssimazione stessa, così le due imprecisioni si annullano. Nell'intervallo che chiunque propone davvero, sopra il 4% circa, 72 è davvero più preciso di 69,3. Sotto, la correzione esagera e il semplice 69,3 torna a vincere.</>)}</div>
        </div>
      </div>
    <Next dark={dark} onClick={next} label={tr("What a mortgage actually does →", "Che cosa fa davvero un mutuo →")}/>
  </>
}

function QF_S4({next,dark}){
  const pal=P(dark)
  const[step,setStep]=useState(0)
  const[showTable,setShowTable]=useState(false)
  const[pickYear,setPickYear]=useState(1)
  const[ans,setAns]=useState(null)
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",9000)},[])

  const loan=200000, rate=3.5, years=25
  const r=rate/100/12, n=years*12
  const pmt=loan*r*Math.pow(1+r,n)/(Math.pow(1+r,n)-1)
  const totalPaid=pmt*n
  const totalInterest=totalPaid-loan
  const m1Int=Math.round(loan*r)
  const m1Princ=Math.round(pmt-loan*r)

  function amort(){
    let bal=loan,rows=[]
    for(let y=1;y<=years;y++){
      let yP=0,yI=0
      for(let m=0;m<12;m++){
        const im=bal*r, pm=Math.min(pmt-im,bal)
        yI+=im; yP+=pm; bal=Math.max(0,bal-pm)
      }
      rows.push({year:y,principal:yP,interest:yI,balance:Math.max(0,bal)})
    }
    return rows
  }
  const amortData=amort()


  // Pi watched this question in silence before. A miss now brings a real
  // hand on the first attempt, because a second blind guess teaches nothing.
  const pi = useCoachCompanion({ dark, wrongThreshold: 1 })

  return<>
    <CoachTakeover {...pi.takeoverProps}/>
    <SlideIntro dark={dark} beats={[
      {mood:"idle",eyebrow:"Coach Pi",
       /* One line, which says something the reader can use on the first
          panel, rather than a stage direction plus a promise about what
          the slide is going to do. */
       text:tr("Every payment pays the interest first; whatever survives that is the only part that touches the debt.", "Ogni rata paga prima gli interessi; quello che sopravvive è l'unica parte che tocca il debito.")},
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}}>
      <SlideEyebrow dark={dark} accent={pal.blue} eyebrow={tr("Mortgages & Annuities", "Mutui e rendite")}>{tr(<>
        Most people sign a mortgage<br/>
        <span style={{color:pal.blueT}}>without doing this calculation.</span></>, <>La maggior parte delle persone firma un mutuo<br/><span style={{color:pal.blueT}}>senza fare questo calcolo.</span></>)}
      </SlideEyebrow>
      {/* The three terms of the deal are the thing worth showing, so they
          are chips, and the question the slide answers leads, instead of
          two lines telling the reader what the slide is about to do. */}
      <div style={{display:"flex",flexWrap:"wrap",gap:"0.45rem",marginBottom:"0.6rem"}}>
        {[tr("Borrow €200,000", "Prendi in prestito €200.000"),tr("3.5% per year", "3,5% annuo"),tr("25 years", "25 anni")].map(t=>(
          <span key={t} style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,
            color:pal.blueT,padding:"0.35rem 0.8rem",borderRadius:999,
            border:`1.5px solid ${pal.blue}55`,background:dark?`${pal.blue}12`:`${pal.blue}08`}}>{t}</span>
        ))}
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:600,color:pal.ink,
        lineHeight:1.6,marginBottom:"1.1rem"}}>{tr(<>
        Doubling time is compounding working for you. A mortgage is the identical arithmetic
        pointed the other way: <b style={{color:pal.sandT,fontWeight:800}}>the bank’s money growing every month, and your payment trying to outrun it</b>.
      </>, <>Il tempo di raddoppio è la capitalizzazione che lavora per te. Un mutuo è la stessa identica aritmetica puntata dall'altra parte: <b style={{color:pal.sandT,fontWeight:800}}>i soldi della banca che crescono ogni mese, e la tua rata che cerca di superarli</b>.</>)}</div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:600,color:pal.ink,
        lineHeight:1.6,marginBottom:"1.1rem"}}>{tr(<>
        What has to happen, month by month, for that debt to reach exactly zero?
      </>, <>Che cosa deve succedere, mese per mese, perché quel debito arrivi esattamente a zero?</>)}</div>
    </motion.div>

    {/* STEP 0: month 1, shown as a question. */}
    <div style={{borderRadius:12,overflow:"hidden",marginBottom:"0.6rem",
      border:`2px solid ${pal.blue}${step>=1?"70":"35"}`}}>
      <div style={{padding:"0.7rem 1rem",
        background:dark?"linear-gradient(135deg,#0c0e16,#101828)":"linear-gradient(135deg,#f0f4fc,#c8d8f4)",
        borderBottom:`1.5px solid ${pal.blue}28`,
        display:"flex",alignItems:"center",gap:"0.7rem"}}>
        <div style={{width:26,height:26,borderRadius:"50%",
          background:step>=1?pal.blue:"transparent",
          border:`2px solid ${pal.blue}`,flexShrink:0,
          display:"flex",alignItems:"center",justifyContent:"center"}}>
          <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
            fontWeight:700,color:TXT(step>=1?"#fff":pal.blue, dark)}}>1</span>
        </div>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,color:pal.blueT}}>{tr(<>
          Month 1: what actually happens?
        </>, <>Mese 1: che cosa succede davvero?</>)}</div>
      </div>
      <div style={{padding:"0.85rem 1rem",background:dark?"#0e1018":"#fafcff"}}>
        {/* Pointing at a slide by number tells a reader nothing, and tells
            them something wrong the moment they arrive from anywhere else, so
            the nominal-against-effective gap is named for what it is. */}
        {/* Two colons in one sentence and a capital A mid-sentence are
            what is left of an earlier join: the charging-interest clause and
            the nominal-rate definition are two statements, so they are
            punctuated as two. */}
        {/* THE GAP IS THE POINT OF THE SLIDE, AND IT WAS A CLAUSE. Two
            rates, 3.5 and 3.56, sat four words apart inside a 76-word
            paragraph, which is the one place a reader will never compare
            them. Side by side, the gap is visible before the sentence
            under them names it. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.88,marginBottom:"0.5rem"}}>{tr(<>
          You owe €200,000 from day one, and the bank starts charging interest at once.
          A mortgage rate is quoted <em>nominally</em>, which is not the rate you pay.
        </>, <>Devi €200.000 dal primo giorno, e la banca comincia subito a farti pagare gli interessi. Il tasso di un mutuo è indicato come <em>nominale</em>, che non è il tasso che paghi.</>)}</div>
        <div style={{display:"grid",gap:"0.5rem",marginBottom:"0.55rem",
          gridTemplateColumns:"repeat(auto-fit, minmax(min(215px, 100%), 1fr))"}}>
          {[
            {lab:tr("Quoted", "Dichiarato"), big:tr("3.5%", "3,5%"), col:pal.teal, colT:pal.tealT,
             sub:tr("a year, which the bank splits into 3.5 ÷ 12 = 0.292% a month", "all'anno, che la banca divide in 3,5 ÷ 12 = 0,292% al mese")},
            {lab:tr("Actually charged", "Quello davvero addebitato"), big:tr("3.56%", "3,56%"), col:pal.red, colT:pal.redT,
             sub:tr("because each month is charged on top of the last: 1.00292¹² − 1", "perché ogni mese si addebita sopra il precedente: 1,00292¹² − 1")},
          ].map(({lab,big,col,colT,sub})=>(
            <div key={lab} style={{borderRadius:12,padding:"0.6rem 0.8rem",minWidth:0,
              border:`1.5px solid ${col}33`,borderLeft:`4px solid ${col}`,
              background:dark?`${col}0d`:`${col}07`}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
                letterSpacing:"0.1em",textTransform:"uppercase",color:colT,
                marginBottom:"0.15rem"}}>{lab}</div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.5rem",fontWeight:800,
                color:colT,lineHeight:1.3}}>{big}</div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.12rem",color:pal.ink2,
                lineHeight:1.6,marginTop:"0.2rem"}}>{sub}</div>
            </div>
          ))}
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.88,marginBottom:"0.65rem"}}>{tr(<>
          Hold onto that gap. A quoted rate and a charged rate are not the same number,
          and some lenders are counting on nobody checking. On €200,000 it comes to{" "}
          <strong style={{color:pal.redT}}>€583.33 in month 1</strong>.
        </>, <>Tieni a mente quel divario. Un tasso dichiarato e un tasso addebitato non sono lo stesso numero, e alcuni finanziatori contano sul fatto che nessuno controlli. Su €200.000 fa <strong style={{color:pal.redT}}>€583,33 nel mese 1</strong>.</>)}</div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.88,marginBottom:"0.5rem"}}>{tr(<>
          Your monthly payment covers the interest first, and whatever is left over is the
          only part that reduces what you owe. So of the <strong>€{Math.round(pmt)}</strong>{" "}
          you pay in month 1:
        </>, <>La tua rata mensile copre prima gli interessi, e quello che avanza è l'unica parte che riduce quanto devi. Quindi dei <strong>€{Math.round(pmt)}</strong> che paghi nel mese 1:</>)}</div>
        {/* The sentence used to end "only €418 goes towards the house, the
            rest, €583, goes straight to the bank", which is a proportion
            delivered as two numbers. It is a length. */}
        <SplitBar dark={dark} pal={pal} parts={[
          {label:tr("to the house", "alla casa"), v:m1Princ, show:eur(m1Princ), col:pal.teal},
          {label:tr("to the bank", "alla banca"), v:m1Int, show:eur(m1Int), col:pal.red},
        ]}/>
        {step===0&&<motion.button whileHover={{scale:1.02,y:-1}} whileTap={{scale:0.97}}
          onClick={()=>setStep(1)}
          style={{width:"100%",padding:"0.75rem",borderRadius:12,border:"none",cursor:"pointer",
            background:pal.blueF,color:"#fff",fontFamily:"'Fraunces',serif",
            fontSize:"1.12rem",fontWeight:700,boxShadow:`0 4px 14px ${pal.blue}44`}}>{tr(<>
          Now month 2: how does it change? →
        </>, <>Ora il mese 2: come cambia? →</>)}</motion.button>}
      </div>
    </div>

    {/* STEP 1: the pattern. */}
    {step>=1&&<motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}>
    <div style={{borderRadius:12,overflow:"hidden",marginBottom:"0.6rem",
      border:`2px solid ${pal.gold}${step>=2?"70":"35"}`}}>
      <div style={{padding:"0.7rem 1rem",
        background:dark?`${pal.gold}12`:`${pal.gold}08`,
        borderBottom:`1.5px solid ${pal.gold}28`,
        display:"flex",alignItems:"center",gap:"0.7rem"}}>
        <div style={{width:26,height:26,borderRadius:"50%",
          background:step>=2?pal.gold:"transparent",
          border:`2px solid ${pal.gold}`,flexShrink:0,
          display:"flex",alignItems:"center",justifyContent:"center"}}>
          <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
            fontWeight:700,color:TXT(step>=2?"#fff":pal.gold, dark)}}>2</span>
        </div>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,color:pal.goldT}}>{tr(<>
          Month 2: the debt is slightly smaller
        </>, <>Mese 2: il debito è un po' più piccolo</>)}</div>
      </div>
      <div style={{padding:"0.85rem 1rem",background:dark?"rgba(0,0,0,0.12)":"#fff"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.88,marginBottom:"0.65rem"}}>{tr(<>
          After month 1 you owe <strong style={{color:pal.goldT}}>{eur(200000-m1Princ)}</strong> instead of €200,000.
          The interest this month is slightly less: 0.292% of a smaller number.
          And so a tiny bit more of your payment goes towards the house.
        </>, <>Dopo il mese 1 devi <strong style={{color:pal.goldT}}>{eur(200000-m1Princ)}</strong> invece di €200.000. Gli interessi di questo mese sono un po' meno: lo 0,292% di un numero più piccolo. E così un pezzetto in più della tua rata va alla casa.</>)}</div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.88,marginBottom:"0.7rem"}}>{tr(<>
          This repeats for 300 months. Each month the debt falls a little.
          Each month the interest charge falls a little.
          Each month <strong style={{color:pal.blueT}}>a little more of your fixed payment reduces what you owe</strong>.
          By month 300, the debt reaches exactly zero.
        </>, <>Questo si ripete per 300 mesi. Ogni mese il debito scende un po'. Ogni mese gli interessi scendono un po'. Ogni mese <strong style={{color:pal.blueT}}>un po' di più della tua rata fissa riduce quanto devi</strong>. Al mese 300, il debito arriva esattamente a zero.</>)}</div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.82,
          padding:"0.6rem 0.85rem",borderRadius:9,
          background:dark?`${pal.gold}0c`:`${pal.gold}08`,border:`1.5px solid ${pal.gold}30`,
          marginBottom:"0.7rem"}}>{tr(<>
          The question is: what fixed monthly payment makes all of this work out to exactly zero after 300 months?
          There is only one answer.
        </>, <>La domanda è: quale rata mensile fissa fa tornare tutto esattamente a zero dopo 300 mesi? C'è una sola risposta.</>)}</div>
        {step===1&&<motion.button whileHover={{scale:1.02,y:-1}} whileTap={{scale:0.97}}
          onClick={()=>setStep(2)}
          style={{width:"100%",padding:"0.75rem",borderRadius:12,border:"none",cursor:"pointer",
            background:pal.goldF,color:"#fff",fontFamily:"'Fraunces',serif",
            fontSize:"1.12rem",fontWeight:700}}>{tr(<>
          Show me the answer →
        </>, <>Mostrami la risposta →</>)}</motion.button>}
      </div>
    </div>
    </motion.div>}

    {/* STEP 2: the result. */}
    {step>=2&&<motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}>
    <div style={{borderRadius:12,overflow:"hidden",marginBottom:"0.85rem",
      border:`2px solid ${pal.red}45`}}>
      <div style={{padding:"0.7rem 1rem",
        background:dark?"rgba(180,30,30,0.12)":"rgba(180,30,30,0.11)",
        borderBottom:`1.5px solid rgba(180,30,30,0.28)`,
        display:"flex",alignItems:"center",gap:"0.7rem"}}>
        <div style={{width:26,height:26,borderRadius:"50%",
          background:pal.redF,border:`2px solid ${pal.red}`,flexShrink:0,
          display:"flex",alignItems:"center",justifyContent:"center"}}>
          <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
            fontWeight:700,color:"#fff"}}>3</span>
        </div>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,color:pal.redT}}>{tr(<>
          The answer, and why it is surprising
        </>, <>La risposta, e perché sorprende</>)}</div>
      </div>
      <div style={{padding:"0.85rem 1rem",background:dark?"rgba(0,0,0,0.15)":"#fff",
        display:"flex",flexDirection:"column",gap:"0.55rem"}}>
        {/* The annuity formula is the load-bearing object of this slide,
            so it is drawn here at hero size, where the claim that solving
            the 300-month equation gives exactly one number is made, with
            the three symbols coloured to match the result cards under it.
            Making that claim without the equation on screen leaves it to
            the one-line recap at the foot of the slide, after the
            challenge. Same formula as the recap; nothing new is asserted. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.88}}>{tr(<>
          Each payment is discounted back on its own, so the loan is that stack added up:{" "}
          <strong>L = PMT[(1+r)⁻¹ + (1+r)⁻² + … + (1+r)⁻³⁰⁰]</strong>. The bracket is a geometric
          series with ratio 1/(1+r), so it sums to <strong>(1 − (1+r)⁻ⁿ)/r</strong>. Multiply top
          and bottom by (1+r)ⁿ and solve for PMT, and exactly one number comes out:
        </>, <>Ogni rata viene attualizzata per conto suo, quindi il prestito è quella pila sommata: <strong>L = PMT[(1+r)⁻¹ + (1+r)⁻² + … + (1+r)⁻³⁰⁰]</strong>. La parentesi è una serie geometrica di ragione 1/(1+r), quindi la somma è <strong>(1 − (1+r)⁻ⁿ)/r</strong>. Moltiplica sopra e sotto per (1+r)ⁿ e risolvi per PMT, e viene fuori esattamente un numero:</>)}</div>
        <div style={{textAlign:"center",padding:"0.75rem 0.8rem",borderRadius:12,
          background:dark?`${pal.blue}12`:`${pal.blue}08`,border:`1.5px solid ${pal.blue}45`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"clamp(1.75rem,7.2vw,2.3rem)",fontWeight:800,
            color:pal.ink,lineHeight:1.25,letterSpacing:"-0.01em"}}>
            <span style={{color:pal.blueT}}>PMT</span> = L·r(1+r)ⁿ ÷ ((1+r)ⁿ − 1)
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:600,color:pal.ink,
            marginTop:"0.4rem",lineHeight:1.5}}>{tr(<>
            L = €200,000 borrowed, r = 0.292% per month, n = 300 months.
          </>, <>L = €200.000 presi in prestito, r = 0,292% al mese, n = 300 mesi.</>)}</div>
        </div>

        {/* The three results */}
        {[
          {label:tr("Monthly payment", "Rata mensile"),val:eur(Math.round(pmt)),col:pal.blue,
           note:tr("the unique PMT that zeros the debt after exactly 300 months", "l'unica PMT che azzera il debito dopo esattamente 300 mesi")},
          {label:tr("Total you repay", "Totale che restituisci"),val:eur(Math.round(totalPaid)),col:pal.gold,
           note:tr(`${eur(Math.round(pmt))} × 300 months`, `${eur(Math.round(pmt))} × 300 mesi`)},
          {label:tr("Of which: interest", "Di cui: interessi"),val:eur(Math.round(totalInterest)),col:pal.red,
           note:tr(`${(totalInterest/loan*100).toFixed(0)}% of the loan, paid to the bank rather than towards the house`, `${(totalInterest/loan*100).toFixed(0)}% del prestito, pagato alla banca invece che alla casa`)},
        ].map(({label,val,col,note})=>(
          <div key={label} style={{display:"flex",justifyContent:"space-between",
            alignItems:"center",gap:"0.5rem",flexWrap:"wrap",
            padding:"0.65rem 0.9rem",borderRadius:12,
            background:dark?`${col}0c`:`${col}07`,
            // In a React style object the `border` shorthand resets all four
            // sides, so it is written before `borderLeft` here. The reverse
            // order quietly discards the 4px coloured left edge these three
            // result cards are drawn with.
            borderTop: `1.5px solid ${col}35`, borderRight: `1.5px solid ${col}35`, borderBottom: `1.5px solid ${col}35`,borderLeft:`4px solid ${col}`}}>
            <div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,
                color:TXT(col, dark),textTransform:"uppercase",marginBottom:"0.15rem"}}>{label}</div>
              {/* The note says what the euro figure beside it means, so
                  it sits at the body floor rather than at 1.0rem under a
                  1.7rem number. */}
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
                color:pal.ink2,lineHeight:1.5}}>{note}</div>
            </div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.7rem",
              fontWeight:700,color:TXT(col, dark),flexShrink:0}}>{val}</div>
          </div>
        ))}

        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.88,
          padding:"0.65rem 0.85rem",borderRadius:9,
          background:dark?`${pal.red}0c`:`${pal.red}07`,borderLeft:`3px solid ${pal.red}`}}>{tr(<>
          You borrow €200,000. You pay back €300,374, <strong style={{color:pal.redT}}>half the loan again,
          just in interest</strong>, just for the right to pay over 25 years instead of today.
          This is compound interest working against you.
        </>, <>Prendi in prestito €200.000. Ne restituisci €300.374, <strong style={{color:pal.redT}}>metà del prestito in più, solo di interessi</strong>, solo per il diritto di pagare in 25 anni invece che oggi. È l'interesse composto che lavora contro di te.</>)}</div>
      </div>
    </div>
    </motion.div>}

    {step>=2&&<>
    {/* Why button. */}
    {!showTable&&<motion.button whileHover={{scale:1.01}} whileTap={{scale:0.98}}
      onClick={()=>setShowTable(true)}
      style={{width:"100%",padding:"0.6rem 1rem",borderRadius:12,
        border:`1.5px solid ${pal.blue}45`,background:"none",cursor:"pointer",
        fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,
        color:pal.blueT,marginBottom:"0.6rem",textAlign:"left"}}>{tr(<>
      show where your money goes each year →
    </>, <>mostra dove vanno i tuoi soldi ogni anno →</>)}</motion.button>}

    {showTable&&<motion.div initial={{opacity:0,y:-4}} animate={{opacity:1,y:0}}
      style={{borderRadius:12,overflow:"hidden",marginBottom:"0.65rem",
        border:`1.5px solid ${pal.bdr}`}}>
      <div style={{padding:"0.5rem 0.9rem",
        background:dark?"rgba(255,255,255,0.03)":"rgba(0,0,0,0.02)",
        borderBottom:`1px solid ${pal.bdr}`,
        display:"flex",gap:"1.2rem",flexWrap:"wrap",alignItems:"center"}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,color:pal.ink2}}>{tr(<>
          Year-by-year breakdown
        </>, <>Dettaglio anno per anno</>)}</div>
        {/* "Remaining" was a third swatch for a series the chart does not
            draw: it is a number under the chips now, and a legend entry
            with no colour in the picture sends the eye looking for one. */}
        {[{col:pal.blue,label:tr("Principal", "Capitale")},{col:pal.red,label:tr("Interest", "Interessi")}].map(({col,label})=>(
          <div key={label} style={{display:"flex",alignItems:"center",gap:"0.3rem"}}>
            <div style={{width:9,height:9,borderRadius:2,background:col}}/>
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",color:TXT(col, dark),fontWeight:700}}>{label}</span>
          </div>
        ))}
      </div>
      {/* THE PICTURE FIRST, THEN ONE YEAR'S NUMBERS ON PURPOSE. */}
      <div style={{padding:"0.8rem 0.9rem 0.6rem",background:dark?"rgba(0,0,0,0.12)":"#fff"}}>
        <AmortBars dark={dark} pal={pal} rows={amortData} pick={pickYear} setPick={setPickYear}/>
        <div style={{display:"flex",flexWrap:"wrap",gap:"0.35rem",marginTop:"0.6rem"}}>
          {/* Six chips reading "year 15" each ran to three rows on a
              phone. The word is said once, on the row. */}
          {tr(<><span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:800,
            letterSpacing:"0.1em",textTransform:"uppercase",color:pal.ink2,
            alignSelf:"center",marginRight:"0.15rem"}}>Year</span></>, <><span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:800,
            letterSpacing:"0.1em",textTransform:"uppercase",color:pal.ink2,
            alignSelf:"center",marginRight:"0.15rem"}}>Anno</span></>)}
          {[1,5,10,15,20,25].map(v=>(
            <motion.button key={v} type="button" whileTap={{scale:0.95}}
              onClick={()=>setPickYear(v)} aria-pressed={pickYear===v}
              aria-label={tr(`Year ${v}`, `Anno ${v}`)}
              style={{minHeight:44,minWidth:44,padding:"0.35rem 0.75rem",borderRadius:999,cursor:"pointer",
                fontFamily:"'DM Mono',monospace",fontSize:"1.05rem",fontWeight:800,
                color:pickYear===v?TXT(pal.blue,dark):pal.ink2,
                border:`1.5px solid ${pickYear===v?pal.blue:pal.bdr}`,
                background:pickYear===v?(dark?`${pal.blue}18`:`${pal.blue}0c`):"transparent"}}>
              {v}
            </motion.button>
          ))}
        </div>
        <div style={{marginTop:"0.6rem",fontFamily:"'DM Mono',monospace",fontSize:"1.08rem",
          fontWeight:700,color:pal.ink,lineHeight:1.9}}>
          <div>{tr(<>off the debt: <span style={{color:pal.blueT}}>{eur(Math.round(amortData[pickYear-1].principal))}</span></>, <>tolto dal debito: <span style={{color:pal.blueT}}>{eur(Math.round(amortData[pickYear-1].principal))}</span></>)}</div>
          <div>{tr(<>interest: <span style={{color:pal.redT}}>{eur(Math.round(amortData[pickYear-1].interest))}</span></>, <>interessi: <span style={{color:pal.redT}}>{eur(Math.round(amortData[pickYear-1].interest))}</span></>)}</div>
          <div>{tr(<>still owed: </>, <>ancora dovuto: </>)}{eur(Math.round(amortData[pickYear-1].balance))}</div>
        </div>
        {/* The crossover is the one fact a reader takes away from this
            chart, and it is computed rather than quoted so it stays true
            if the loan on this slide ever changes. */}
        <div style={{marginTop:"0.55rem",fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
          color:pal.ink2,lineHeight:1.7}}>{tr(<>
          The two halves cross in year{" "}
          <strong style={{color:pal.ink}}>{amortData.findIndex(x=>x.principal>x.interest)+1}</strong>:
          before that, most of what you pay is rent on the money.
        </>, <>Le due metà si incrociano nell'anno <strong style={{color:pal.ink}}>{amortData.findIndex(x=>x.principal>x.interest)+1}</strong>: prima di allora, la maggior parte di quello che paghi è l'affitto dei soldi.</>)}</div>
      </div>
    </motion.div>}
    </>}

    {step>=2&&<MCQ dark={dark} topic={tr("What an early overpayment buys", "Che cosa compra un pagamento anticipato")}
      accent={pal.blue} flavour="listen"
      coachTip={tr("This is the compounding from slide two, run on one small lump instead of on a whole balance.", "È la capitalizzazione della slide due, fatta girare su una piccola somma invece che su un intero saldo.")}
      q={<>
        <div style={{display:"flex",flexWrap:"wrap",gap:"0.45rem",marginBottom:"0.55rem"}}>
          {[tr("25-year term", "Durata 25 anni"),"3.5% annual",tr("fixed monthly payment", "rata mensile fissa")].map(t=>(
            <span key={t} style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
              fontWeight:700,color:pal.ink2,padding:"0.3rem 0.75rem",borderRadius:999,
              border:`1.5px solid ${pal.bdr}`,background:pal.card}}>{t}</span>
          ))}
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,
          color:pal.ink,lineHeight:1.5}}>{tr(<>
          You come into €200 and put it straight onto the principal. In month 1 it saves you far
          more interest than the same €200 paid in month 240.{" "}
          <b style={{color:pal.blueT}}>What decides the gap?</b></>, <>Ti arrivano €200 e li metti subito sul capitale. Nel mese 1 ti fanno risparmiare molti più interessi degli stessi €200 pagati nel mese 240. <b style={{color:pal.blueT}}>Che cosa decide la differenza?</b></>)}
        </div>
      </>}
      /* All three options are one clause, and none of them carries its
         arithmetic: the two compound factors are the ExSteps below, which is
         where working belongs. */
      options={[
        tr("How many months of interest that €200 is spared: 299 of them against 60.", "Quanti mesi di interessi vengono risparmiati a quei €200: 299 contro 60."),
        tr("The size of the balance it comes off, since interest is charged on the balance.", "La grandezza del saldo da cui vengono tolti, visto che gli interessi si calcolano sul saldo."),
        tr("The rate, which is at its steepest in the first years of a mortgage.", "Il tasso, che è al suo punto più ripido nei primi anni di un mutuo."),
      ]}
      wrongNotes={[
        null,
        tr("The balance really is bigger early on, and that is not what this €200 is doing. It comes off the debt outright, and what it saves is the interest it would have drawn for every month still to run.", "Il saldo all'inizio è davvero più grande, e non è quello che sta facendo questi €200. Vengono tolti dal debito e basta, e quello che risparmiano sono gli interessi che avrebbero generato per ogni mese ancora da pagare."),
        tr("The rate never moves on a fixed mortgage. What moves is how much of each payment the interest eats, and that follows the balance down.", "In un mutuo a tasso fisso il tasso non si muove mai. Quello che si muove è quanto di ogni rata si mangiano gli interessi, e questo segue il saldo verso il basso."),
      ]}
      correct={0}
      explanation={<>
        <ExSteps dark={dark} accent={pal.blue} steps={[
          <>{tr(<>€200 taken off the principal is €200 the bank never charges interest on again, for every month that remains. Nothing else about the loan has to change for that to be worth something.</>, <>€200 tolti dal capitale sono €200 su cui la banca non addebiterà mai più interessi, per ogni mese che resta. Nient'altro del prestito deve cambiare perché questo valga qualcosa.</>)}</>,
          <>{tr(<>At 3.5% a year the debt grows by a factor of 1.00292 a month. With 299 months left, the €200 escapes <strong>1.00292<sup>299</sup> = 2.39</strong> times its own size, so the saving is 200 × 1.39 ≈ <strong>€278</strong>.</>, <>Al 3,5% annuo il debito cresce di un fattore 1,00292 al mese. Con 299 mesi rimasti, i €200 sfuggono a <strong>1,00292<sup>299</sup> = 2,39</strong> volte la loro grandezza, quindi il risparmio è 200 × 1,39 ≈ <strong>€278</strong>.</>)}</>,
          <>{tr(<>With 60 months left it escapes only <strong>1.00292<sup>60</sup> = 1.19</strong>, so the saving is 200 × 0.19 ≈ <strong>€38</strong>. Same €200, same rate, same payment, and seven times the saving bought by timing alone.</>, <>Con 60 mesi rimasti sfuggono solo a <strong>1,00292<sup>60</sup> = 1,19</strong>, quindi il risparmio è 200 × 0,19 ≈ <strong>€38</strong>. Stessi €200, stesso tasso, stessa rata, e sette volte il risparmio comprato solo dal momento.</>)}</>,
        ]}/>
        <ExNote dark={dark} accent={pal.gold} label={tr("Why the balance does not come into it", "Perché il saldo non c'entra")}>{tr(<>
          The €200 you removed compounds on its own account. What the rest of the debt is doing
          alongside it changes nothing: subtract 200 from a balance of 200,000 or from 40,000 and
          the interest you avoid on that 200 is identical.
        </>, <>I €200 che hai tolto si capitalizzano per conto loro. Quello che fa il resto del debito accanto non cambia niente: togli 200 da un saldo di 200.000 o da uno di 40.000 e gli interessi che eviti su quei 200 sono identici.</>)}</ExNote>
      </>}
      takeaway={tr("Every payment is the same size, but its composition shifts continuously, because interest is charged on what is left rather than on what you borrowed. Money you put in early keeps earning its keep for every month still to run, which is why the gap between early and late is a compounding one and not a proportional one.", "Ogni rata ha la stessa grandezza, ma la sua composizione cambia di continuo, perché gli interessi si calcolano su quello che resta invece che su quello che hai preso in prestito. I soldi che metti presto continuano a guadagnarsi il pane per ogni mese che resta, ed è per questo che la differenza tra presto e tardi è di capitalizzazione e non proporzionale.")}
      /* THE HINT WAS THE OPTION. It asked for "how many months of interest
         that one lump has just been let off", and the right option reads
         "How many months of interest that €200 is spared": a reader who
         opened the hint could match the clause instead of thinking. It
         names the move now, which is to follow the €200 on its own to the
         end of the term, and leaves the reader to say what it saves. */
      hint={tr("Forget the rest of the mortgage and follow only the €200. Put the two cases side by side and ask what that one lump is let off paying in each.", "Dimentica il resto del mutuo e segui solo i €200. Metti i due casi uno accanto all'altro e chiediti che cosa evita di pagare quella sola somma in ciascuno.")}
      onAnswer={v=>{if(v){pi.clearWrong();setAns(true)}else{pi.bumpWrong(tr("Take the €200 out of the mortgage entirely and let it compound at 3.5% on its own, once for 299 months and once for 60. That difference is the answer, on its own.", "Togli del tutto i €200 dal mutuo e lasciali capitalizzare da soli al 3,5%, una volta per 299 mesi e una per 60. Quella differenza è la risposta, da sola."))}}}
    />}

    {ans&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(26,74,158,0.1)":"rgba(26,74,158,0.11)",
        border:`1.5px solid ${pal.blue}`,fontFamily:"'Fraunces',serif",
        fontSize:"1.2rem",color:pal.ink,lineHeight:1.85}}>{tr(<>
        PMT = L·r·(1+r)ⁿ/((1+r)ⁿ−1). One fixed payment, 300 times,
        debt reaches exactly zero. Total interest equals roughly half the original loan.
      </>, <>PMT = L·r·(1+r)ⁿ/((1+r)ⁿ−1). Una rata fissa, 300 volte, il debito arriva esattamente a zero. Gli interessi totali sono circa la metà del prestito iniziale.</>)}</div>
      <Badge dark={dark} label={tr("annuity formula · mortgage · amortisation · interest vs principal", "formula della rendita · mutuo · ammortamento · interessi contro capitale")}/>
      <SlideVerdict dark={dark}/>
      <Next dark={dark} onClick={next} label={tr("What ten years early is worth →", "Quanto valgono dieci anni di anticipo →")}/>
    </motion.div>}
  </>
}


// ── Where the payment goes, drawn ───────────────────────────────────────────
// THIS WAS A TWENTY-FIVE ROW TABLE with four currency columns, a hundred
// numbers on a phone, and a comment above it calling itself "the drawn
// referent for the whole slide". A table is not a drawing. The slide's
// claim is a shape: the interest half of a fixed payment shrinking year
// after year while the other half grows into it, crossing somewhere in the
// middle. That shape is now the picture, every bar the same height because
// the payment never changes, and only the boundary moves.
// The numbers did not go anywhere. Six chips put any one year's three
// figures under the chart, which is one year's row read on purpose rather
// than twenty-five rows scrolled past.
// ── One quantity, split in two, drawn ───────────────────────────────────────
// Twice in this chapter a sentence hands the reader a split and expects
// them to feel the proportion from the digits: "if you pay €1,001, only
// €418 goes towards the house", and "€24,000 of that difference comes from
// extra contributions, the remaining €256,968 is pure time". A ratio is a
// length. One bar, two colours, the figures on their own segments, and the
// proportion arrives before the arithmetic does.
function SplitBar({ dark, pal, parts, note }){
  const total = parts.reduce((a, p) => a + p.v, 0) || 1
  return <div style={{ margin:"0.1rem 0 0.75rem" }}>
    {/* Drawn as one svg rather than as two divs: it is a figure, it says
        so to a screen reader, and the rounded ends belong to the bar
        instead of to a clipping box. */}
    <svg viewBox="0 0 300 26" preserveAspectRatio="none" role="img"
      aria-label={parts.map(p => tr(`${p.label}, ${p.show}, ${Math.round(p.v / total * 100)} per cent`, `${p.label}, ${p.show}, ${Math.round(p.v / total * 100)} per cento`)).join("; ")}
      style={{ width:"100%", height:26, display:"block" }}>
      <defs>
        <clipPath id={`sb-${parts.map(p=>Math.round(p.v)).join("-")}`}>
          <rect x="0" y="0" width="300" height="26" rx="8"/>
        </clipPath>
      </defs>
      <g clipPath={`url(#sb-${parts.map(p=>Math.round(p.v)).join("-")})`}>
        {parts.map((p, i, arr) => {
          const x = arr.slice(0, i).reduce((a, q) => a + q.v, 0) / total * 300
          return <rect key={i} x={x} y="0" width={p.v / total * 300} height="26" fill={p.col}/>
        })}
      </g>
      <rect x="0.75" y="0.75" width="298.5" height="24.5" rx="7.5" fill="none"
        stroke={pal.bdr} strokeWidth="1.5"/>
    </svg>
    <div style={{ display:"flex", flexWrap:"wrap", gap:"0.5rem 1.1rem", marginTop:"0.45rem" }}>
      {parts.map((p, i) => (
        <span key={i} style={{ display:"flex", alignItems:"center", gap:"0.4rem",
          fontFamily:"'DM Mono',monospace", fontSize:"1.02rem", fontWeight:700, color:pal.ink }}>
          <span aria-hidden="true" style={{ width:12, height:12, borderRadius:3, background:p.col }}/>
          {p.label} <strong style={{ color:TXT(p.col, dark) }}>{p.show}</strong>
        </span>
      ))}
    </div>
    {note && <div style={{ marginTop:"0.4rem", fontFamily:"'Fraunces',serif", fontSize:"1.15rem",
      color:pal.ink2, lineHeight:1.6 }}>{note}</div>}
  </div>
}

function AmortBars({ dark, pal, rows, pick, setPick }){
  const W = 330, H = 150, PADL = 6, PADB = 20
  const n = rows.length
  const bw = (W - PADL * 2) / n
  const top = Math.max(...rows.map(r => r.principal + r.interest))
  const y = v => (H - PADB) * (1 - v / top)
  const cur = rows[pick - 1]
  return <svg viewBox={`0 0 ${W} ${H}`} role="img"
    style={{ width:"100%", display:"block" }}
    aria-label={tr(`A bar for each of the ${n} years, every bar the same height because the payment never changes. The lower part of each bar is what the payment took off the debt and the upper part is interest. In year 1 the interest part is much the larger of the two; by the last year it is a sliver. Year ${pick} is highlighted: ${Math.round(cur.principal)} euro off the debt, ${Math.round(cur.interest)} euro of interest.`, `Una barra per ognuno dei ${n} anni, tutte della stessa altezza perché la rata non cambia mai. La parte bassa di ogni barra è quello che la rata ha tolto dal debito e la parte alta sono gli interessi. Nell'anno 1 la parte di interessi è di gran lunga la più grande delle due; nell'ultimo anno è una striscia sottile. È evidenziato l'anno ${pick}: ${Math.round(cur.principal)} euro tolti dal debito, ${Math.round(cur.interest)} euro di interessi.`)}>
    {rows.map((r, i) => {
      const x = PADL + i * bw
      const tot = r.principal + r.interest
      const yTop = y(tot), yCut = y(r.principal)
      const on = pick === i + 1
      /* Every bar stays at full strength. Fading twenty-four of them to
         pick one out turns a chart into a spotlight, and the shape across
         all twenty-five is the thing worth seeing. The ring is enough. */
      return <g key={i}>
        <rect x={x + 0.6} y={yCut} width={bw - 1.2} height={(H - PADB) - yCut}
          fill={pal.blue} rx={1}/>
        <rect x={x + 0.6} y={yTop} width={bw - 1.2} height={yCut - yTop}
          fill={pal.red} rx={1}/>
        {on && <rect x={x - 0.4} y={yTop - 3} width={bw + 0.8} height={(H - PADB) - yTop + 3}
          fill="none" stroke={pal.ink} strokeWidth={1.5} rx={2}/>}
      </g>
    })}
    <line x1={PADL} y1={H - PADB} x2={W - PADL} y2={H - PADB} stroke={pal.bdr} strokeWidth={1}/>
    {[1, 5, 10, 15, 20, 25].filter(v => v <= n).map(v => (
      <text key={v} x={PADL + (v - 0.5) * bw} y={H - 6} textAnchor="middle"
        fontSize={16} fontFamily="'DM Mono',monospace" fill={pal.ink2}>{v}</text>
    ))}
  </svg>
}

function QF_S5({next,dark}){
  const pal=P(dark)
  const[revealed,setRevealed]=useState(false)
  const[ans,setAns]=useState(null)
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",9000)},[])

  function fvA(pmt,r,y){const mr=r/100/12,n=y*12;return pmt*((Math.pow(1+mr,n)-1)/mr)}

  const at25=fvA(200,7,40), at35=fvA(200,7,30), at45=fvA(200,7,20)
  const maxV=at25
  const needed35=at25*(7/100/12)/(Math.pow(1+7/100/12,30*12)-1)


  // Pi watched this question in silence before. A miss now brings a real
  // hand on the first attempt, because a second blind guess teaches nothing.
  const pi = useCoachCompanion({ dark, wrongThreshold: 1 })

  return<>
    <CoachTakeover {...pi.takeoverProps}/>
    <SlideIntro dark={dark} beats={[
      {mood:"idle",eyebrow:"Coach Pi",
       text:tr("Same contribution, same rate, same retirement age: only the start date differs.", "Stesso versamento, stesso tasso, stessa età della pensione: cambia solo la data di partenza.")},
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}}>
      <SlideEyebrow dark={dark} accent={pal.blue} eyebrow={tr("The Cost of Waiting", "Il costo dell'attesa")}>{tr(<>
        The most expensive decision<br/>
        <span style={{color:pal.blueT}}>is usually the one not made.</span></>, <>La decisione più costosa<br/><span style={{color:pal.blueT}}>di solito è quella che non si prende.</span></>)}
      </SlideEyebrow>
      {/* THE THREAD: one quiet line saying where the reader has just come
          from. Every chapter wears the same shape for it, so it reads as a
          hand-off rather than as the first sentence of the lesson. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.24rem,4vw,1.34rem)",
        fontWeight:500,color:pal.ink,lineHeight:1.6,
        marginTop:"0.75rem",marginBottom:"1rem",
        padding:"0.85rem 1rem",borderRadius:14,
        borderLeft:`5px solid ${pal.sand}`,
        background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>{tr(<>
        A mortgage showed you what compounding costs when you owe. Here is what it costs when you
        do nothing at all.
      </>, <>Un mutuo ti ha mostrato quanto costa la capitalizzazione quando sei in debito. Ecco quanto costa quando non fai proprio niente.</>)}</div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
        lineHeight:1.92,marginBottom:"0.75rem"}}>{tr(<>
        Three people each invest €200 a month into the same fund, at the same 7% annual return.
        They all stop at 65. The only variable is when they started.
      </>, <>Tre persone investono ciascuna €200 al mese nello stesso fondo, con lo stesso rendimento annuo del 7%. Smettono tutte a 65 anni. L'unica variabile è quando hanno cominciato.</>)}</div>
      {/* The three start ages are the variable, so they are chips in
          their own colours, and the question the slide answers leads,
          rather than asking the reader to estimate something with no
          control to estimate it on while the bars sit below already. */}
      <div style={{display:"flex",flexWrap:"wrap",gap:"0.45rem",marginBottom:"0.6rem"}}>
        {[{a:tr("Starts at 25", "Comincia a 25 anni"),c:pal.blue},{a:tr("Starts at 35", "Comincia a 35 anni"),c:pal.gold},{a:tr("Starts at 45", "Comincia a 45 anni"),c:pal.teal}].map(({a,c})=>(
          <span key={a} style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,
            color:TXT(c, dark),padding:"0.35rem 0.8rem",borderRadius:999,
            border:`1.5px solid ${c}66`,background:dark?`${c}12`:`${c}08`}}>{a}</span>
        ))}
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:600,color:pal.ink,
        lineHeight:1.6,marginBottom:"1rem"}}>{tr(<>
        How much do <span style={{color:pal.blueT}}>10 extra years</span> actually buy?
      </>, <>Quanto comprano davvero <span style={{color:pal.blueT}}>10 anni in più</span>?</>)}</div>
    </motion.div>

    <div style={{borderRadius:12,overflow:"hidden",marginBottom:"0.85rem",
      border:`2px solid ${pal.blue}45`,
      boxShadow:dark?`0 6px 24px ${pal.blue}18`:`0 4px 16px ${pal.blue}0e`}}>
      <div style={{padding:"0.7rem 1.1rem",
        background:dark?"linear-gradient(135deg,#0c0e16,#101828)":"linear-gradient(135deg,#f0f4fc,#c8d8f4)",
        borderBottom:`1.5px solid ${pal.blue}28`,
        fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,color:pal.blueT}}>{tr(<>
        €200/month at 7%, result at age 65
      </>, <>€200 al mese al 7%, risultato a 65 anni</>)}</div>
      <div className="kaus-cardx" style={{padding:"1rem 1.1rem",background:dark?"#0e1018":"#fafcff",
        display:"flex",flexDirection:"column",gap:"1rem"}}>
        {[
          {age:25,fv:at25,col:pal.blue,inv:96000},
          {age:35,fv:at35,col:pal.gold,inv:72000},
          {age:45,fv:at45,col:pal.teal,inv:48000},
        ].map(({age,fv,col,inv})=>(
          <div key={age}>
            <div style={{display:"flex",justifyContent:"space-between",alignItems:"baseline",marginBottom:"0.3rem"}}>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:700,color:pal.ink}}>{tr(<>
                Starts at <strong style={{color:TXT(col, dark)}}>{age}</strong>
                <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",color:pal.ink2,fontWeight:400,marginLeft:"0.5rem"}}>
                  ({65-age} years)
                </span></>, <>Comincia a <strong style={{color:TXT(col, dark)}}>{age}</strong><span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",color:pal.ink2,fontWeight:400,marginLeft:"0.5rem"}}>({65-age} anni)</span></>)}
              </div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.4rem",fontWeight:700,color:TXT(col, dark)}}>
                {eur(Math.round(fv/1000)*1000)}
              </div>
            </div>
            <div style={{height:26,borderRadius:6,overflow:"hidden",
              background:dark?"rgba(255,255,255,0.05)":"rgba(0,0,0,0.04)"}}>
              <motion.div initial={{width:0}} animate={{width:`${(fv/maxV)*100}%`}}
                transition={{duration:0.9,ease:"easeOut",delay:(age-25)/10*0.15}}
                style={{height:"100%",background:col,opacity:0.78,borderRadius:6}}/>
            </div>
            {/* The split between what each saver put in and what time
                added is the entire argument of the slide, so neither half
                sits at 0.86rem under a 1.4rem total. */}
            <div style={{display:"flex",gap:"1.1rem",marginTop:"0.28rem",flexWrap:"wrap"}}>
              {tr(<><span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",color:pal.ink2}}>invested: {eur(inv)}</span>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",color:TXT(col, dark),fontWeight:700}}>growth: {eur(Math.round(fv-inv))}</span></>, <><span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",color:pal.ink2}}>investito: {eur(inv)}</span><span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",color:TXT(col, dark),fontWeight:700}}>crescita: {eur(Math.round(fv-inv))}</span></>)}
            </div>
          </div>
        ))}
      </div>
    </div>

    {/* THE ANNUITY FORMULA WAS BEHIND THIS. "Why is the gap so large?" is
        a Continue dressed as a question, and behind it sat the
        decomposition and FV = PMT × ((1+r)ⁿ − 1)/r. The explanation is on
        the page; the button stays as a marker. */}
    {!revealed&&<motion.button whileHover={{scale:1.02,y:-1}} whileTap={{scale:0.97}}
      onClick={()=>setRevealed(true)}
      style={{width:"100%",padding:"0.85rem",borderRadius:12,cursor:"pointer",
        background:dark?`${pal.blue}12`:`${pal.blue}08`,
        border:`2px dashed ${pal.blue}50`,marginBottom:"0.85rem",
        fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:700,color:pal.blueT}}>{tr(<>
      Why is the gap so large? →
    </>, <>Perché il divario è così grande? →</>)}</motion.button>}

    {<motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
      style={{display:"flex",flexDirection:"column",gap:"0.5rem",marginBottom:"0.85rem"}}>
      <div style={{borderRadius:12,overflow:"hidden",border:`2px solid ${pal.blue}45`}}>
        <div style={{padding:"0.6rem 1rem",
          background:dark?"linear-gradient(135deg,#0c0e16,#101828)":"linear-gradient(135deg,#f0f4fc,#c8d8f4)",
          borderBottom:`1.5px solid ${pal.blue}28`,
          fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,color:pal.blueT}}>{tr(<>
          The gap is not about the extra payments
        </>, <>Il divario non riguarda i versamenti in più</>)}</div>
        <div style={{padding:"0.85rem 1rem",background:dark?"#0e1018":"#fafcff",
          display:"flex",flexDirection:"column",gap:"0.45rem"}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.9}}>{tr(<>
            Starting at 25 rather than 35 puts in €24,000 more, ten years of €200 a month. The
            whole gap at 65 is <strong style={{color:pal.blueT}}>{eur(Math.round(at25-at35))}</strong>,
            and this is how little of it those extra payments are:
          </>, <>Cominciare a 25 anni invece che a 35 mette dentro €24.000 in più, dieci anni di €200 al mese. L'intero divario a 65 anni è <strong style={{color:pal.blueT}}>{eur(Math.round(at25-at35))}</strong>, ed ecco quanto poco ne fanno quei versamenti in più:</>)}</div>
          {/* THE SENTENCE WAS THE RATIO READ OUT: 24,000 against 256,968.
              The point of the slide is how lopsided that is, and a reader
              who has to divide two six-figure numbers to feel it has been
              handed arithmetic instead of the point. */}
          <SplitBar dark={dark} pal={pal} parts={[
            {label:tr("the extra payments", "i versamenti in più"), v:24000, show:"€24,000", col:pal.teal},
            {label:tr("pure time", "puro tempo"), v:Math.round(at25-at35-24000), show:eur(Math.round(at25-at35-24000)), col:pal.blue},
          ]} note={<>{tr(<>Ten extra years of compounding, applied to every euro ever paid in.</>, <>Dieci anni in più di capitalizzazione, applicati a ogni euro mai versato.</>)}</>}/>
          {/* Formula with explanation */}
          <div style={{borderRadius:12,overflow:"hidden",border:`1.5px solid ${pal.blue}35`}}>
            <div style={{padding:"0.5rem 0.85rem",
              background:dark?`${pal.blue}12`:`${pal.blue}08`,
              borderBottom:`1px solid ${pal.blue}25`,
              fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,color:pal.blueT}}>{tr(<>
              Future value of regular contributions
            </>, <>Valore futuro di versamenti periodici</>)}</div>
            <div style={{padding:"0.75rem 0.9rem",background:dark?"rgba(0,0,0,0.15)":"#fff",
              display:"flex",flexDirection:"column",gap:"0.45rem"}}>
              {/* A wrapping flex row with a gap between every token is the
                  wrong container for a formula: the gap opened a space
                  between the closing bracket and its exponent, and the line
                  could break at any token, so it came apart as "(1+r) ⁿ"
                  over two lines. Inline text in the mono face, like the
                  payment formula elsewhere in the chapter, keeps the
                  exponent on its bracket, and the one nowrap group means the
                  only place a narrow screen can break is after the ×. */}
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"clamp(1.3rem,6.4vw,2rem)",
                fontWeight:800,lineHeight:1.35,letterSpacing:"-0.01em"}}>
                <span style={{color:pal.blueT}}>FV</span>
                <span style={{color:pal.ink2,fontSize:"0.58em"}}> = </span>
                <span style={{color:pal.goldT}}>PMT</span>
                <span style={{color:pal.ink2}}> × </span>
                <span style={{whiteSpace:"nowrap"}}>
                  <span style={{color:pal.ink2}}>((1+</span>
                  <span style={{color:pal.tealT}}>r</span>
                  <span style={{color:pal.ink2}}>)</span>
                  <span style={{color:pal.redT}}>ⁿ</span>
                  <span style={{color:pal.ink2}}> − 1) / </span>
                  <span style={{color:pal.tealT}}>r</span>
                </span>
              </div>
              <div style={{display:"flex",flexDirection:"column",gap:"0.22rem"}}>
                {[
                  {s:"FV", col:pal.blue, d:tr("the total at retirement, what you want to know", "il totale alla pensione, quello che vuoi sapere")},
                  {s:"PMT",col:pal.gold, d:tr("monthly contribution, €200 in this example", "versamento mensile, €200 in questo esempio")},
                  {s:"r",  col:pal.teal, d:tr("monthly rate: 7% annual = 0.07÷12 per month", "tasso mensile: 7% annuo = 0,07÷12 al mese")},
                  {s:"n",  col:pal.red,  d:tr("total months, living in the exponent", "mesi totali, che vivono nell'esponente")},
                ].map(({s,col,d})=>(
                  <div key={s} style={{display:"flex",alignItems:"center",gap:"0.55rem"}}>
                    <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",
                      fontWeight:700,color:TXT(col, dark),width:34,flexShrink:0}}>{s}</span>
                    <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink2}}>{d}</span>
                  </div>
                ))}
              </div>
              {/* Where the bracket comes from. The quiz below turns on PMT
                  sitting outside it and n sitting in the exponent, which is
                  not something a reader can weigh while the bracket is still
                  an unexplained shape. */}
              {/* TWO PARAGRAPHS FOR A THREE-STEP DERIVATION. Where the
                  bracket comes from, what kind of sum it is, and what it
                  closes to are three moves in order, and prose hides the
                  order. On the rail each step is one line and the reader
                  can see there are only three of them. */}
              <ExSteps dark={dark} accent={pal.blue} steps={[
                <>{tr(<>Each payment compounds on its own for however long it has left, so
                  FV = PMT·[(1+r)ⁿ⁻¹ + … + (1+r) + 1].</>, <>Ogni versamento si capitalizza per conto suo per il tempo che gli resta, quindi VF = PMT·[(1+r)ⁿ⁻¹ + … + (1+r) + 1].</>)}</>,
                <>{tr(<>That bracket is a geometric sum, the one Sequences closed by writing the run
                  out twice, sliding the second copy along by a term and subtracting, so that
                  everything in the middle cancels.</>, <>Quella parentesi è una somma geometrica, quella che Successioni ha chiuso scrivendo la sequenza due volte, facendo scorrere la seconda copia di un termine e sottraendo, così che tutto quello che sta nel mezzo si cancella.</>)}</>,
                <>{tr(<>With 1+r as the multiplier it closes to{" "}
                  <b style={{color:TXT(pal.blue, dark)}}>((1+r)ⁿ − 1)/r</b>, and PMT came out
                  front because every payment is the same size.</>, <>Con 1+r come moltiplicatore si chiude in <b style={{color:TXT(pal.blue, dark)}}>((1+r)ⁿ − 1)/r</b>, e PMT è uscito davanti perché ogni versamento ha la stessa grandezza.</>)}</>,
              ]}/>
              <div style={{padding:"0.5rem 0.75rem",borderRadius:9,
                background:dark?`${pal.red}0e`:`${pal.red}07`,borderLeft:`3px solid ${pal.red}`}}>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.78}}>
                  {tr(<><strong style={{color:pal.redT}}>n is in the exponent.</strong>{" "}
                  Adding 10 years to n does not add 10 years of returns.
                  It multiplies every return that came before.
                  That is why starting at 25 instead of 35 does not give you 33% more:
                  it gives you <strong style={{color:pal.blueT}}>115% more</strong>.
                </>, <><strong style={{color:pal.redT}}>n sta nell'esponente.</strong> Aggiungere 10 anni a n non aggiunge 10 anni di rendimenti. Moltiplica ogni rendimento venuto prima. È per questo che cominciare a 25 invece che a 35 non ti dà il 33% in più: ti dà il <strong style={{color:pal.blueT}}>115% in più</strong>.</>)}</div>
              </div>
            </div>
          </div>
        </div>
      </div>
      <div style={{borderRadius:12,overflow:"hidden",border:`1.5px solid ${pal.red}40`}}>
        <div style={{padding:"0.55rem 1rem",background:dark?"rgba(212,64,48,0.1)":"rgba(212,64,48,0.11)",
          borderBottom:`1px solid rgba(212,64,48,0.25)`,
          fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,color:pal.redT}}>{tr(<>
          The cost of catching up
        </>, <>Il costo di recuperare</>)}</div>
        <div style={{padding:"0.8rem 1rem",background:dark?"rgba(0,0,0,0.12)":"#fff"}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.9,
            marginBottom:"0.5rem"}}>{tr(<>
            To reach the same amount at 65, someone starting at 35 needs{" "}
            <strong style={{color:pal.redT}}>{eur(Math.round(needed35))}/month</strong> for the
            thirty years left, and here is what that month is made of:
          </>, <>Per arrivare alla stessa somma a 65 anni, chi comincia a 35 ha bisogno di <strong style={{color:pal.redT}}>{eur(Math.round(needed35))} al mese</strong> per i trent'anni che restano, ed ecco di che cosa è fatto quel mese:</>)}</div>
          {/* "More than double" is a ratio, and the bar is the ratio. What
              the sentence cannot show is that the second part of it buys
              nothing: it is the fee for having waited. */}
          <SplitBar dark={dark} pal={pal} parts={[
            {label:tr("the payment they would have made anyway", "il versamento che avrebbe fatto comunque"), v:200, show:"€200", col:pal.teal},
            {label:tr("the price of the ten years", "il prezzo dei dieci anni"), v:Math.round(needed35-200),
             show:eur(Math.round(needed35-200)), col:pal.red},
          ]} note={<>{tr(<>Ten years of waiting costs ten years of contributions, and then this, every
            month, until they stop.</>, <>Dieci anni di attesa costano dieci anni di versamenti, e poi questo, ogni mese, finché non smette.</>)}</>}/>
        </div>
      </div>
    </motion.div>}

    {/* The two investors are bordered cards, in the colours the slide already
        uses, and the question is its own line underneath, rather than one run-on
        line carrying two people, four numbers and the question. */}
    {revealed&&<MCQ dark={dark} topic={tr("Time against amount", "Tempo contro somma")}
      accent={pal.gold} flavour="predict"
      coachTip={tr("Anna pays €126,000, Pedro €180,000. Neither the totals nor the monthly figures settle it, which should bother you.", "Anna versa €126.000, Pedro €180.000. Né i totali né le cifre mensili decidono la questione, e la cosa dovrebbe infastidirti.")}
      q={<>
        <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(150px, 100%), 1fr))",
          gap:"0.5rem",marginBottom:"0.6rem"}}>
          {[
            {n:"Anna",c:pal.blue,l:[tr("€300 / month", "€300 al mese"),tr("starts at 30", "comincia a 30 anni"),tr("35 years of paying", "35 anni di versamenti")]},
            {n:"Pedro",c:pal.gold,l:[tr("€600 / month", "€600 al mese"),tr("starts at 40", "comincia a 40 anni"),tr("25 years of paying", "25 anni di versamenti")]},
          ].map(({n,c,l})=>(
            <div key={n} style={{borderRadius:12,padding:"0.6rem 0.75rem",
              border:`2px solid ${c}`,background:dark?`${c}14`:`${c}09`}}>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:800,
                color:TXT(c, dark),lineHeight:1.2,marginBottom:"0.2rem"}}>{n}</div>
              {l.map(t=>(
                <div key={t} style={{fontFamily:"'DM Mono',monospace",fontSize:"1.85rem",
                  color:pal.ink2,lineHeight:1.5}}>{t}</div>
              ))}
            </div>
          ))}
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,
          color:pal.ink,lineHeight:1.5}}>{tr(<>
          Same 7% fund, both stop at 65. Who ends up with{" "}
          <b style={{color:pal.goldT}}>more</b>?
        </>, <>Stesso fondo al 7%, smettono entrambi a 65 anni. Chi finisce con <b style={{color:pal.goldT}}>di più</b>?</>)}</div>
      </>}
      /* All three options name a claim in the same shape. The correct one
         carrying both computed totals and stating the moral can be picked
         without reading the question; both totals are step 1 and step 2
         of the explanation. */
      options={[
        tr("Anna: ten extra years of compounding outweigh double the monthly amount.", "Anna: dieci anni in più di capitalizzazione pesano più del doppio della cifra mensile."),
        tr("Pedro: double the monthly amount more than compensates for starting late.", "Pedro: il doppio della cifra mensile compensa ampiamente la partenza in ritardo."),
        tr("They are roughly equal, more time balancing more money.", "Sono più o meno pari, più tempo che bilancia più soldi."),
      ]}
      wrongNotes={[
        null,
        tr("Doubling the cheque doubles the result and stops there. The extra years multiply it, because the number of periods sits in the exponent.", "Raddoppiare l'assegno raddoppia il risultato e si ferma lì. Gli anni in più lo moltiplicano, perché il numero di periodi sta nell'esponente."),
        tr("They are not close. Run both sums and Anna finishes well ahead: at 7 per cent a decade beats a doubling by a wide margin.", "Non sono vicini. Fai entrambe le somme e Anna finisce nettamente avanti: al 7 per cento un decennio batte un raddoppio con ampio margine."),
      ]}
      correct={0}
      explanation={<ExSteps dark={dark} accent={pal.gold} steps={[
        <>{tr(<>Anna: FV = 300×((1.00583)⁴²⁰−1)/0.00583 ≈ <strong>{eur(Math.round(fvA(300,7,35)/1000)*1000)}</strong>.</>, <>Anna: VF = 300×((1,00583)⁴²⁰−1)/0,00583 ≈ <strong>{eur(Math.round(fvA(300,7,35)/1000)*1000)}</strong>.</>)}</>,
        <>{tr(<>Pedro: 600×((1.00583)³⁰⁰−1)/0.00583 ≈ <strong>{eur(Math.round(fvA(600,7,25)/1000)*1000)}</strong>. Anna wins while paying in less every month AND less in total.</>, <>Pedro: 600×((1,00583)³⁰⁰−1)/0,00583 ≈ <strong>{eur(Math.round(fvA(600,7,25)/1000)*1000)}</strong>. Anna vince versando meno ogni mese E meno in totale.</>)}</>,
        <>{tr(<>That only feels wrong until you look at where each quantity sits: <strong>PMT</strong> multiplies from outside, and <strong>n</strong> sits in the exponent.</>, <>Sembra sbagliato solo finché non guardi dove sta ogni grandezza: <strong>PMT</strong> moltiplica da fuori, e <strong>n</strong> sta nell'esponente.</>)}</>,
      ]}/>}
      takeaway={tr("Doubling the contribution doubles the result, and nothing more. Adding years multiplies it, because n lives in the exponent. So a doubling loses to a decade, and it takes a far bigger cheque than that to buy the years back.", "Raddoppiare il versamento raddoppia il risultato, e niente di più. Aggiungere anni lo moltiplica, perché n vive nell'esponente. Quindi un raddoppio perde contro un decennio, e serve un assegno molto più grande di così per ricomprare gli anni.")}
      // PMT multiplies the whole bracket from outside, so a doubled payment
      // buys exactly double and nothing else. That collapses the contest into
      // one question, and the question is answerable without a calculator,
      // which running two annuity formulas by hand would not be.
      hint={tr("PMT sits outside the bracket, so doubling it doubles the ending and does nothing more than that. n sits in the exponent. So the whole contest comes down to one question: does an extra ten years multiply by more than two?", "PMT sta fuori dalla parentesi, quindi raddoppiarlo raddoppia il risultato finale e non fa niente di più. n sta nell'esponente. Quindi tutta la gara si riduce a una domanda: dieci anni in più moltiplicano per più di due?")}
      onAnswer={v=>{if(v){pi.clearWrong();setAns(true)}else{pi.bumpWrong(tr("Anna’s first euro compounds for 35 years, Pedro’s for 25. At 7% those ten years are worth nearly a doubling on their own, before any of the rest arrives.", "Il primo euro di Anna si capitalizza per 35 anni, quello di Pedro per 25. Al 7% quei dieci anni valgono quasi un raddoppio da soli, prima che arrivi tutto il resto."))}}}
    />}

    {ans&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(26,74,158,0.1)":"rgba(26,74,158,0.11)",
        border:`1.5px solid ${pal.blue}`,fontFamily:"'Fraunces',serif",
        fontSize:"1.2rem",color:pal.ink,lineHeight:1.85}}>{tr(<>
        FV = PMT × ((1+r)ⁿ−1)/r. n in the exponent means time multiplies rather than adds.
        Starting earlier almost always beats paying in more.
      </>, <>VF = PMT × ((1+r)ⁿ−1)/r. n nell'esponente vuol dire che il tempo moltiplica invece di sommare. Cominciare prima batte quasi sempre versare di più.</>)}</div>
      <Badge dark={dark} label={tr("annuity FV · cost of waiting · time vs amount · pension mathematics", "VF di una rendita · costo dell'attesa · tempo contro somma · matematica delle pensioni")}/>
      <SlideVerdict dark={dark}/>
      <Next dark={dark} onClick={next} label={tr("Why the average lies →", "Perché la media mente →")}/>
    </motion.div>}
  </>
}

//  S6: Volatility & Normal Distribution 
/* Both funds' years are chosen so their sigma comes out exact, 2% and
   30%, and neither figure is typed in anywhere: fundStats reads the
   average and the sigma off the same chips the reader is looking at, so a
   label cannot drift from its own data. Population sigma, the spread of
   the five numbers shown, since those five ARE the series here. */
function fundStats(ys){
  const mean=ys.reduce((a,b)=>a+b,0)/ys.length
  const sd=Math.sqrt(ys.reduce((a,b)=>a+(b-mean)**2,0)/ys.length)
  return{mean,sd}
}
const fmtPct=n=>Number(n.toFixed(1)).toString()
const signedPct=n=>(n<0?"−":"+")+Math.abs(n)+"%"
const S6_FUNDS=[
  {label:"Fund A",hue:"teal",lead:"quietly averages",years:[11,9,13,7,10]},
  {label:"Fund B",hue:"red", lead:"also averages",  years:[49,-29,37,-17,10]},
]
// The same, in Italian.
const S6_FUNDS_IT=[
  {label:markItalian("Fondo A"),hue:"teal",lead:markItalian("media tranquilla:"),years:[11,9,13,7,10]},
  {label:markItalian("Fondo B"),hue:"red", lead:markItalian("anche lui in media:"),  years:[49,-29,37,-17,10]},
]

function QF_S6A({next, dark}) {
  const pal=P(dark)
  const pi = useCoachCompanion({ dark, wrongThreshold: 1 })
  // The call the reader makes about the two funds belongs to this slide now.
  const[dragPick,setDragPick]=useState(null)
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  return <>
    <CoachTakeover {...pi.takeoverProps}/>
    <SlideIntro dark={dark} beats={[
      {mood:"idle",eyebrow:"Coach Pi",
       text:tr("Average return is half the story; the other half is how much it moves.", "Il rendimento medio è metà della storia; l'altra metà è quanto si muove.")},
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}}>
      <SlideEyebrow dark={dark} accent={pal.blue} eyebrow={tr("Volatility & Risk", "Volatilità e rischio")}>{tr(<>
        Average return alone<br/>
        <span style={{color:pal.blueT}}>tells you almost nothing.</span></>, <>Il rendimento medio da solo<br/><span style={{color:pal.blueT}}>non ti dice quasi niente.</span></>)}
      </SlideEyebrow>
      {/* THE THREAD: one quiet line saying where the reader has just come
          from. Every chapter wears the same shape for it, so it reads as a
          hand-off rather than as the first sentence of the lesson. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.24rem,4vw,1.34rem)",
        fontWeight:500,color:pal.ink,lineHeight:1.6,
        marginTop:"0.75rem",marginBottom:"1rem",
        padding:"0.85rem 1rem",borderRadius:14,
        borderLeft:`5px solid ${pal.sand}`,
        background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>{tr(<>
        Every slide so far has assumed a steady 7% a year. No fund in history has ever done that.
      </>, <>Finora ogni slide ha dato per scontato un 7% costante all'anno. Nessun fondo nella storia l'ha mai fatto.</>)}</div>
      {/* "A fund that averages 10% per year sounds good, and that number
          alone can be deeply misleading" stood here, under a heading that
          reads "Average return alone tells you almost nothing" and above a
          question that hands the reader two funds averaging 10% and asks
          what they are worth. Three statements of one claim before the
          first thing to do. The question is the one that proves it. */}
      {/* THE SLIDE'S WHOLE POINT, ASKED IN FORTY WORDS, FIRST. Three
          hundred words came before the first thing a reader could touch
          here: what an average return is, two fund cards with their sigmas
          already printed on them, five years of returns each, and the
          definition of volatility. The point of all of it is that two funds
          with the same average can leave you with different money, and that
          is a question with three plausible answers, so it is asked before
          anything is explained. Everything below is then the reason for the
          answer the reader just gave. */}
      <div className="kaus-cardx" style={{borderRadius:12,padding:"0.95rem 1.1rem",marginBottom:"0.9rem",
        border:`2px solid ${pal.blue}`,background:dark?`${pal.blue}12`:`${pal.blue}08`}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
          letterSpacing:"0.1em",textTransform:"uppercase",color:pal.blueT,
          marginBottom:"0.45rem"}}>{tr(<>call it before you read on</>, <>dillo prima di leggere oltre</>)}</div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
          lineHeight:1.7,marginBottom:"0.3rem"}}>{tr(<>
          Two funds, two years each. The first returns{" "}
          <b style={{color:pal.tealT}}>+10% then +10%</b>. The second returns{" "}
          <b style={{color:pal.redT}}>+49% then −29%</b>. Both average exactly 10% a year.
        </>, <>Due fondi, due anni ciascuno. Il primo rende <b style={{color:pal.tealT}}>+10% e poi +10%</b>. Il secondo rende <b style={{color:pal.redT}}>+49% e poi −29%</b>. Entrambi fanno una media esatta del 10% all'anno.</>)}</div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:800,
          color:pal.ink,lineHeight:1.45,marginBottom:"0.6rem"}}>{tr(<>
          You put €100 in each. What are they worth after the two years?
        </>, <>Metti €100 in ciascuno. Quanto valgono dopo i due anni?</>)}</div>
        {dragPick===null ? (
          <div style={{display:"flex",flexDirection:"column",gap:"0.45rem"}}>
            {[
              {k:"same",t:tr("€121 each. Same average, same money.", "€121 ciascuno. Stessa media, stessi soldi.")},
              {k:"less",t:tr("€121 and about €106. The steady one wins.", "€121 e circa €106. Vince quello costante.")},
              {k:"more",t:tr("€121 and about €130. The swings pay off.", "€121 e circa €130. Le oscillazioni ripagano.")},
            ].map(({k,t})=>(
              <motion.button key={k} whileHover={{y:-2}} whileTap={{scale:0.97}}
                onClick={()=>{setDragPick(k)
                  if(k==="less"){pi.clearWrong()}else{pi.bumpWrong(tr("Do the two years one after the other rather than averaging them: €100 × 1.49, and then that amount × 0.71.", "Fai i due anni uno dopo l'altro invece di farne la media: €100 × 1,49, e poi quella somma × 0,71."))}
                }}
                style={{width:"100%",textAlign:"left",padding:"0.65rem 0.9rem",borderRadius:12,
                  boxSizing:"border-box",cursor:"pointer",border:`2px solid ${pal.blue}66`,
                  background:dark?"rgba(255,255,255,0.04)":"#fff",
                  fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:600,
                  color:pal.ink,lineHeight:1.6}}>{t}</motion.button>
            ))}
          </div>
        ) : (
          <motion.div initial={{opacity:0,y:4}} animate={{opacity:1,y:0}}
            style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.7,padding:"0.7rem 0.9rem",
              borderRadius:12,borderLeft:`4px solid ${dragPick==="less"?pal.teal:pal.red}`,
              background:dark?(dragPick==="less"?`${pal.teal}14`:`${pal.red}14`)
                :(dragPick==="less"?`${pal.teal}0b`:`${pal.red}0b`)}}>
            {/* TWO EQUATIONS ON ONE LINE WITH A MIDDOT BETWEEN THEM BROKE
                BADLY AT 390: the line wrapped after the separator, so the
                middot ended the first line on its own and the second fund's
                arithmetic began the next one with nothing in front of it.
                A wrapping row with a gap separates them without a character
                that can be orphaned, and they still sit side by side wherever
                there is room. */}
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:800,
              color:pal.ink,marginBottom:"0.35rem",display:"flex",flexWrap:"wrap",
              columnGap:"1.3rem",rowGap:"0.1rem"}}>
              <span>1.10 × 1.10 = 1.21</span><span>1.49 × 0.71 = 1.058</span>
            </div>
            {dragPick==="less"
              ? <>{tr(<>€121 against €105.80. The averages are identical and the money is not, because
                  the 29% comes off a bigger number than the 49% went onto. Years multiply, they
                  do not add.</>, <>€121 contro €105,80. Le medie sono identiche e i soldi no, perché il 29% viene tolto da un numero più grande di quello a cui è stato aggiunto il 49%. Gli anni si moltiplicano, non si sommano.</>)}</>
              : dragPick==="same"
              ? <>{tr(<>They are not the same: €121 against €105.80. An average adds the years up and
                  divides, but your money goes through them one after the other, so the years
                  multiply. The 29% comes off a bigger number than the 49% went onto.</>, <>Non sono uguali: €121 contro €105,80. Una media somma gli anni e divide, ma i tuoi soldi li attraversano uno dopo l'altro, quindi gli anni si moltiplicano. Il 29% viene tolto da un numero più grande di quello a cui è stato aggiunto il 49%.</>)}</>
              : <>{tr(<>The other way round: €121 against €105.80. The swings cost you, because the
                  29% comes off a bigger number than the 49% went onto. A bigger swing is not a
                  bigger return.</>, <>Al contrario: €121 contro €105,80. Le oscillazioni ti costano, perché il 29% viene tolto da un numero più grande di quello a cui è stato aggiunto il 49%. Un'oscillazione più grande non è un rendimento più grande.</>)}</>}
          </motion.div>
        )}
      </div>
    </motion.div>
    <Next dark={dark} onClick={next} label={tr("Measure the swings →", "Misura le oscillazioni →")}/>
  </>
}

function QF_S6({next,dark}){
  // The question about the ratio is asked for, not delivered with the card
  // that defines it.
  const[asked,setAsked]=useState(false)
  const bellRef = useRef(null), bellK = useFigK(bellRef)
  const pal=P(dark)
  const[step,setStep]=useState(0)
  // The volatility-drag call at the top of the slide; see its note.
  const[dragPick,setDragPick]=useState(null)
  const[sigma,setSigma]=useState(10)
  const[ans,setAns]=useState(null)
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",9000)},[])

  function pdf(x,s=sigma){return Math.exp(-0.5*(x/s)**2)/(s*Math.sqrt(2*Math.PI))}
  const xs=Array.from({length:200},(_,i)=>-4*sigma+i*(8*sigma/199))
  const maxPDF=pdf(0)
  // The sample runs −4σ to +4σ, so the span is 8σ, not 4σ: with 4σ the
  // projection sent −4σ to x = −200 and +4σ to x = 600 in a 400-wide box
  // and half of every curve was clipped away, tails first.
  function cp(x){const y=pdf(x);return{x:(x/(8*sigma)+0.5)*400,y:130-y/maxPDF*110}}
  const pathD=xs.map(cp).map((p,i)=>(i===0?`M ${p.x.toFixed(1)},${p.y.toFixed(1)}`:`L ${p.x.toFixed(1)},${p.y.toFixed(1)}`)).join(" ")
  function fill(lo,hi){
    const pts=xs.filter(x=>x>=lo&&x<=hi).map(cp)
    if(pts.length<2)return""
    return`M ${pts[0].x.toFixed(1)},130 ${pts.map(p=>`L ${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ")} L ${pts[pts.length-1].x.toFixed(1)},130 Z`
  }


  // Pi watched this question in silence before. A miss now brings a real
  // hand on the first attempt, because a second blind guess teaches nothing.
  const pi = useCoachCompanion({ dark, wrongThreshold: 1 })

  return<>
    <CoachTakeover {...pi.takeoverProps}/>
    <SlideIntro dark={dark} beats={[
      {mood:"idle",eyebrow:"Coach Pi",
       text:tr("Two funds, the same average, and one of them would have ruined you. There is a number that tells them apart.", "Due fondi, la stessa media, e uno dei due ti avrebbe rovinato. C'è un numero che li distingue.")},
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}}>
      {/* TWO SLIDES WORE THE SAME HAT. The hook and the two funds were
          split onto a slide of their own and the eyebrow and the headline
          were copied rather than divided, so a reader met "Volatility &
          Risk / Average return alone tells you almost nothing" twice in a
          row and had no way to tell the two screens apart. This one is
          about the measurement, so it says so. */}
      <SlideEyebrow dark={dark} accent={pal.blue} eyebrow={tr("Measuring the swings", "Misurare le oscillazioni")}>{tr(<>
        One number for<br/>
        <span style={{color:pal.blueT}}>how much it moves.</span></>, <>Un numero per<br/><span style={{color:pal.blueT}}>quanto si muove.</span></>)}
      </SlideEyebrow>

      {/* A lead line, the two funds as contrasted bordered cards in the
          colours they wear for the rest of the slide, the withdrawal
          scenario as its own consequence strip, and sigma at hero size
          instead of 1.3rem inside a sentence. Three consecutive five-line
          paragraphs of flat text run all four beats, what an average is,
          the two funds, the withdrawal scenario and the name of the
          quantity, together before anything is on screen. Every sentence
          is the author's and nothing is cut. */}
      {/* The two funds and the question about them are a slide of their
          own now; this one starts from the answer. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:600,color:pal.ink,
        lineHeight:1.8,marginBottom:"0.75rem"}}>{tr(<>
        The <strong style={{color:pal.blueT}}>average annual return</strong> is the yearly
        percentages added up and divided by the count. Notice what it is not: the rate your money
        actually grew at. Here are two funds whose last five years average 10% a year,
        and that is the only thing they share.
      </>, <>Il <strong style={{color:pal.blueT}}>rendimento medio annuo</strong> sono le percentuali annuali sommate e divise per il loro numero. Nota che cosa non è: il tasso a cui i tuoi soldi sono davvero cresciuti. Ecco due fondi i cui ultimi cinque anni fanno una media del 10% all'anno, ed è l'unica cosa che hanno in comune.</>)}</div>

      {/* TWO CARDS DESCRIBING THE TWO FUNDS STOOD HERE, and the panel a
          screen below prints both funds in full, every year of them, side
          by side with their sigmas. One set of facts, two structures, and
          the cards were the version without the numbers. What they had
          that the panel does not is the human half of it, so that line
          moved down onto the panel and the cards went. */}
      <div style={{padding:"0.75rem 0.95rem",borderRadius:12,marginBottom:"0.85rem",
        background:dark?`${pal.red}0e`:`${pal.red}07`,borderLeft:`3px solid ${pal.red}`}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.78}}>{tr(<>
          You need your money back this year, and Fund B is in one of its 29% years. You withdraw at a
          loss. Years of growth, gone. Fund A? You withdraw at a small gain, as usual.{" "}
          <strong style={{color:pal.redT}}>Same average return, completely different outcome.</strong></>, <>Ti servono i soldi indietro quest'anno, e il Fondo B è in uno dei suoi anni a −29%. Ritiri in perdita. Anni di crescita, spariti. Il Fondo A? Ritiri con un piccolo guadagno, come al solito. <strong style={{color:pal.redT}}>Stesso rendimento medio, esito completamente diverso.</strong></>)}
        </div>
      </div>

      <div style={{textAlign:"center",marginBottom:"0.4rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.9rem,8vw,2.6rem)",fontWeight:800,
          color:pal.blueT,lineHeight:1.1}}>σ</div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:700,
          color:pal.ink,lineHeight:1.5,marginTop:"0.25rem"}}>
          {tr(<><strong style={{color:pal.blueT}}>Volatility</strong>: how much an investment oscillates
          above and below its average from year to year.
        </>, <><strong style={{color:pal.blueT}}>Volatilità</strong>: quanto un investimento oscilla sopra e sotto la sua media da un anno all'altro.</>)}</div>
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:600,color:pal.ink,
        lineHeight:1.75,marginBottom:"1rem",textAlign:"center"}}>{tr(<>
        In quantitative finance it is one of the most important symbols in the entire field.
      </>, <>Nella finanza quantitativa è uno dei simboli più importanti dell'intero campo.</>)}</div>
    </motion.div>

    {/* STEP 0: sigma, the measure of swings. */}
    <div style={{borderRadius:12,overflow:"hidden",marginBottom:"0.6rem",
      border:`2px solid ${pal.blue}${step>=1?"70":"40"}`}}>
      <div style={{padding:"0.75rem 1rem",
        background:dark?"linear-gradient(135deg,#0c0e16,#101828)":"linear-gradient(135deg,#f0f4fc,#c8d8f4)",
        borderBottom:`1.5px solid ${pal.blue}28`,
        fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,color:pal.blueT}}>{tr(<>
        Measuring the swings: σ (sigma)
      </>, <>Misurare le oscillazioni: σ (sigma)</>)}</div>
      <div style={{padding:"0.9rem 1rem",background:dark?"#0e1018":"#fafcff",
        display:"flex",flexDirection:"column",gap:"0.6rem"}}>

        {/* The definition of sigma is two inches above this, so "a large
            sigma means wild swings" is that definition again. What is left
            is the thing to watch for in the two columns. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.88}}>{tr(<>
          The two funds below share an average and share nothing else. One is boring and you
          always know where you stand; the other is exciting to watch and terrifying to live
          with.
        </>, <>I due fondi qui sotto hanno in comune una media e nient'altro. Uno è noioso e sai sempre dove ti trovi; l'altro è emozionante da guardare e terrificante da viverci dentro.</>)}</div>

        {/* Visual comparison: same average, different sigma. */}
        <div style={{borderRadius:12,overflow:"hidden",border:`1.5px solid ${pal.bdr}`}}>
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",
            borderBottom:`1px solid ${pal.bdr}`}}>
            {/* The slide's load-bearing claim is that both funds average
                10%, so Fund B's five years sum to exactly 50. A reader
                who adds them up, the natural thing to do when told the
                two average the same, catches the slide out otherwise. The
                sigma figures beside them are read off those same years
                rather than asserted: see S6_FUNDS. */}
            {tr(S6_FUNDS, S6_FUNDS_IT).map(({label,hue,lead,years})=>{
              const c=pal[hue]
              const{mean,sd}=fundStats(years)
              return<div key={label} style={{padding:"0.75rem 0.9rem",
                background:dark?`${c}0c`:`${c}07`,
                borderRight:label==="Fund A"?`1px solid ${pal.bdr}`:"none"}}>
                {/* The five yearly returns ARE the evidence that the two
                    sigma figures are measured rather than asserted, so
                    they sit at the caption floor, along with the sigma
                    label and the fund name above them. */}
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",
                  fontWeight:700,color:TXT(c, dark),marginBottom:"0.3rem"}}>{label}</div>
                <div style={{display:"flex",alignItems:"baseline",gap:"0.3rem",marginBottom:"0.35rem"}}>
                  <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",color:pal.ink2}}>σ =</span>
                  <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.7rem",
                    fontWeight:800,color:TXT(c, dark)}}>{fmtPct(sd)}%</span>
                </div>
                <div style={{display:"flex",gap:"0.3rem",flexWrap:"wrap"}}>
                  {years.map((y,i)=>(
                    <div key={i} style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
                      fontWeight:700,padding:"0.18rem 0.45rem",borderRadius:6,
                      color:TXT(y<0?pal.red:pal.teal, dark),
                      background:y<0?(dark?"rgba(180,30,30,0.12)":"rgba(180,30,30,0.11)"):(dark?"rgba(30,150,100,0.12)":"rgba(30,150,100,0.11)")}}>
                      {signedPct(y)}
                    </div>
                  ))}
                </div>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink2,
                  marginTop:"0.4rem"}}>
                  {lead} <strong style={{color:TXT(c, dark)}}>{fmtPct(mean)}%</strong>
                </div>
              </div>
            })}
          </div>
          <div style={{padding:"0.55rem 0.9rem",
            background:dark?"rgba(255,255,255,0.02)":"rgba(0,0,0,0.02)",
            fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,fontStyle:"italic"}}>{tr(<>
            Every figure here comes out of those five years: <strong style={{color:pal.goldT}}>the same average on both sides, and a σ
            fifteen times larger on the right</strong>. That ratio is what decides whether a retiree can hold the fund.
          </>, <>Ogni cifra qui viene da quei cinque anni: <strong style={{color:pal.goldT}}>la stessa media da entrambe le parti, e una σ quindici volte più grande a destra</strong>. Quel rapporto è quello che decide se un pensionato può tenere il fondo.</>)}</div>
        </div>

        {/* THE SYMBOL'S DEFINITION WAS BEHIND THIS. The slide has already
            called σ one of the most important symbols in the field; the
            formula should not need a click. The control stays as a marker
            of where the reader is. */}
        {step===0&&<motion.button whileHover={{scale:1.02,y:-1}} whileTap={{scale:0.97}}
          onClick={()=>setStep(1)}
          style={{width:"100%",padding:"0.75rem",borderRadius:12,border:"none",cursor:"pointer",
            background:pal.blueF,color:"#fff",fontFamily:"'Fraunces',serif",
            fontSize:"1.12rem",fontWeight:700,boxShadow:`0 4px 14px ${pal.blue}44`}}>{tr(<>
          What does σ look like mathematically? →
        </>, <>Come appare σ dal punto di vista matematico? →</>)}</motion.button>}
      </div>
    </div>

    {/* STEP 1: the distribution. */}
    {<motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}>
    <div style={{borderRadius:12,overflow:"hidden",marginBottom:"0.6rem",
      border:`2px solid ${pal.blue}${step>=2?"70":"40"}`}}>
      <div style={{padding:"0.75rem 1.1rem",
        background:dark?"linear-gradient(135deg,#0c0e16,#101828)":"linear-gradient(135deg,#f0f4fc,#c8d8f4)",
        borderBottom:`1.5px solid ${pal.blue}28`,
        display:"flex",justifyContent:"space-between",alignItems:"center",flexWrap:"wrap",gap:"0.5rem"}}>
        <div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,color:pal.blueT}}>{tr(<>
            Returns spread around the average, σ = {sigma}%
          </>, <>Rendimenti sparsi attorno alla media, σ = {sigma}%</>)}</div>
          {/* What sweeping sigma demonstrates is that the curve's centre
              never moves, only its width does, which is precisely why two
              funds can share an average return and be nothing alike to
              live with. A playground has to say what it PROVES, not
              merely what to do with it. */}
          {/* THE WHOLE ARGUMENT IS A COMPARISON OF TWO NUMBERS, AND IT WAS
              READ OUT. 1.058 against 1.21 is the entire slide, and both of
              them were inside a 93-word sentence with the arithmetic that
              produced them. Side by side, the reader sees the gap before
              reading a word, and the line underneath only has to say why it
              is there. */}
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
            lineHeight:1.6,marginTop:"0.2rem",maxWidth:"34ch"}}>{tr(<>
            Watch the <b style={{color:pal.blueT}}>peak stay put</b> while the tails spread. The
            average of the yearly figures never moves, which is how €121 and €105.80 came out of
            the same 10%.
          </>, <>Guarda il <b style={{color:pal.blueT}}>picco che resta fermo</b> mentre le code si allargano. La media delle cifre annuali non si muove mai, ed è così che €121 e €105,80 sono usciti dallo stesso 10%.</>)}</div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
            lineHeight:1.6,marginTop:"0.6rem",maxWidth:"34ch"}}>{tr(<>
            A loss has to be undone before anything grows again, so the wider the tails, the
            further the money falls behind its own average.
          </>, <>Una perdita va recuperata prima che qualcosa cresca di nuovo, quindi più sono larghe le code, più i soldi restano indietro rispetto alla loro stessa media.</>)}</div>
        </div>
        {/* 2% and 30% are both in the row because Fund A and Fund B are
            the two funds this slide argues about, so both of their sigma
            values have to be reachable. The row keeps five buttons and
            its width.
            AND IT WRAPS, because five of them do not fit a phone. At
            1.03rem the five come to about 267px and this card gives 180
            at 320, so the row ran out of the card and the last one, 30%,
            was cut 23px in: the reader could not even see the value the
            slide's own argument ends on. Wrapped, the five stay five and
            nothing is lost but one line of height. */}
        <div style={{display:"flex",gap:"0.3rem",flexWrap:"wrap"}}>
          {[2,5,10,20,30].map(s=>(
            <motion.button key={s} whileHover={{scale:1.07,y:-1}} whileTap={{scale:0.93}} onClick={()=>setSigma(s)}
              style={{padding:"0.38rem 0.65rem",minWidth:44,borderRadius:6,cursor:"pointer",
                fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:sigma===s?700:400,
                background:sigma===s?pal.blueF:(dark?"rgba(255,255,255,0.07)":"rgba(0,0,0,0.05)"),
                color:TXT(sigma===s?"#fff":pal.ink, dark),
                border:`1.5px solid ${sigma===s?pal.blue:pal.bdr}`}}>
              {s}%
            </motion.button>
          ))}
        </div>
      </div>
      <div className="kaus-cardx" style={{padding:"0.9rem 1.1rem",background:dark?"#0e1018":"#fafcff",
        display:"flex",flexDirection:"column",gap:"0.65rem"}}>

        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.82}}>
          {/* FOUR SENTENCES DESCRIBING THE DRAWING ABOVE THEM: a peak in the
              middle, flat tails at the sides, extreme years rare. The curve
              shows every one of those, and the slider above it already says
              "watch the peak stay put while the tails spread". What prose
              can add is the reading, so only the reading is left. */}{tr(<>
          Returns cluster around the average rather than arriving anywhere at all.{" "}
          <strong style={{color:pal.goldT}}>The wider the curve, the higher the σ, the more often you get surprised</strong>.
        </>, <>I rendimenti si raggruppano attorno alla media invece di arrivare dappertutto. <strong style={{color:pal.goldT}}>Più la curva è larga, più alta è σ, più spesso resti sorpreso</strong>.</>)}</div>

        {/* THE QUESTION A SCEPTICAL READER IS ALREADY ASKING. The slide
            asserts that returns cluster on a bell curve and then reads three
            precise probabilities off it, the last of which is where
            retirements get ruined. A reader who has lived through 2008, or
            heard of it, is entitled to ask whether the drawing is actually
            true. It is not, in exactly the place that matters, and this
            chapter says so about everything else it assumes (the 3% note on
            the Sharpe slide, the Enron note on the scams slide). Saying it
            here costs nothing and is what earns the rest of the page.
            _TEACHING_STANDARD rule 13. */}
        <div style={{borderRadius:12,padding:"0.75rem 0.9rem",
          border:`1.5px dashed ${pal.goldT}77`,
          background:dark?"rgba(190,140,40,0.1)":"rgba(190,140,40,0.05)"}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"max(12.4px, 0.88rem)",fontWeight:800,
            letterSpacing:"0.1em",textTransform:"uppercase",color:pal.goldT,
            marginBottom:"0.35rem"}}>{tr(<>
            The one thing this curve gets wrong
          </>, <>L'unica cosa che questa curva sbaglia</>)}</div>
          <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.75}}>{tr(<>
            Do real returns actually behave like this? Nearly, and not in the part that
            matters. A true bell curve makes a day like October 1987
            so unlikely that it should not have happened once in the lifetime of the universe,
            and markets have managed several of them in one human lifetime.
          </>, <>I rendimenti veri si comportano davvero così? Quasi, e non nella parte che conta. Una vera curva a campana rende un giorno come l'ottobre 1987 così improbabile che non sarebbe dovuto succedere nemmeno una volta nella vita dell'universo, e i mercati ne hanno messi insieme diversi nell'arco di una sola vita umana.</>)}</div>
          {/* Sixteen lines in one block: the question and the verdict. */}
          <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.75,marginTop:"0.45rem"}}>
            {tr(<><strong style={{color:pal.goldT}}>Real returns have fatter tails than this
            drawing.</strong> The quiet middle is about right. The far edges are visited far
            more often than the curve admits.
          </>, <><strong style={{color:pal.goldT}}>I rendimenti veri hanno code più grasse di questo disegno.</strong> La parte tranquilla in mezzo è più o meno giusta. I bordi lontani vengono visitati molto più spesso di quanto la curva ammetta.</>)}</div>
          <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.75,marginTop:"0.45rem"}}>{tr(<>
            Keep the curve anyway, because it is the right picture for an ordinary year and
            everything below is built on it. Just hold the edges loosely: every model in this
            chapter, Black-Scholes included, inherits this one assumption, and the people who
            forgot that it was an assumption are the subject of most of the famous stories.
          </>, <>Tieni comunque la curva, perché è il disegno giusto per un anno normale e tutto quello che segue è costruito su di essa. Solo, tieni i bordi con leggerezza: ogni modello di questo capitolo, Black-Scholes compreso, eredita quest'unica ipotesi, e le persone che hanno dimenticato che era un'ipotesi sono il soggetto della maggior parte delle storie famose.</>)}</div>
        </div>

        {/* Chart */}
        <div style={{position:"relative",height:160,borderRadius:12,overflow:"hidden",
          background:dark?"rgba(255,255,255,0.02)":"rgba(0,0,0,0.015)",
          border:`1.5px solid ${pal.bdr}`}}>
          {/* The paragraph above explains what the curve means. What the
              drawing carries is the current width: the reader is moving
              sigma, and the one thing to watch is the bell going from
              narrow and tall to broad and flat, with the one-sigma and
              two-sigma bands moving out with it. */}
          <svg role="img" aria-label={tr(`A bell curve of annual returns, centred on the average. With sigma at ${sigma} per cent the bell is ${sigma<=6?"narrow and tall, bunched tightly around the middle":sigma<=14?"moderately wide, with noticeable room either side of the middle":"broad and flat, spread far either side of the middle"}. A dashed line marks the centre, two more mark one sigma out on each side, and the band within one sigma is shaded darker than the band out to two sigma.`, `Una curva a campana dei rendimenti annui, centrata sulla media. Con sigma al ${sigma} per cento la campana è ${sigma<=6?"stretta e alta, raccolta stretta attorno al centro":sigma<=14?"moderatamente larga, con un certo spazio da entrambi i lati del centro":"larga e piatta, sparsa lontano da entrambi i lati del centro"}. Una linea tratteggiata segna il centro, altre due segnano una sigma da ciascun lato, e la fascia entro una sigma è ombreggiata più scura della fascia fino a due sigma.`)}
            ref={bellRef} viewBox="0 0 400 160" style={{width:"100%",height:"100%"}}>
            <path d={fill(-2*sigma,2*sigma)} fill={pal.blue} opacity="0.10"/>
            <path d={fill(-sigma,sigma)} fill={pal.blue} opacity="0.22"/>
            <path d={pathD} fill="none" stroke={pal.blue} strokeWidth="2.5" vectorEffect="non-scaling-stroke"/>
            <line x1="200" y1="10" x2="200" y2="140" stroke={pal.blue} strokeWidth="1.5"
              strokeDasharray="5,4" opacity="0.4"/>
            {/* σ markers */}
            {[-1,1].map(side=>{
              const px=cp(side*sigma);
              return<line key={side} x1={px.x.toFixed(1)} y1="10"
                x2={px.x.toFixed(1)} y2="140"
                stroke={pal.gold} strokeWidth="1" strokeDasharray="3,3" opacity="0.5"/>
            })}
            {[-2,2].map(side=>{
              const px=cp(side*sigma);
              return<line key={side} x1={px.x.toFixed(1)} y1="10"
                x2={px.x.toFixed(1)} y2="140"
                stroke={pal.red} strokeWidth="1" strokeDasharray="2,4" opacity="0.4"/>
            })}
            {/* The three readings live inside the viewBox so they track the
                lines they name. As absolutely positioned HTML they sat at 4%
                and 96% of the container, which is where 10 ± 4σ would be,
                and the SVG letterboxes on a wide container while the chips
                did not, so they could drift off the curve entirely. */}
            {/* 15 units on a 400-wide box lands at 9.3px on a phone, so the
                three readings ask for their size in screen pixels. At that
                size they are wide enough to run off the box at a large sigma
                and to sit on top of one another at a small one, so each is
                pulled inside the frame and the outer two stand down when
                they would collide with the average. */}
            {(() => {
              const fs = figPx(12.2, bellK, 15)
              const w = t => 0.62 * fs * String(t).length
              const mid = { x: 200, t: "average: 10%", col: pal.blueT }
              const put = p => Math.max(w(p.t) / 2 + 3, Math.min(400 - w(p.t) / 2 - 3, p.x))
              const outer = [
                { x: cp(-2 * sigma).x, t: neg(`${10 - 2 * sigma}%`), col: pal.redT },
                { x: cp(2 * sigma).x, t: `${10 + 2 * sigma}%`, col: pal.tealT },
              ].map(p => ({ ...p, x: put(p) }))
                .filter(p => Math.abs(p.x - mid.x) > (w(p.t) + w(mid.t)) / 2 + 6)
              return [mid, ...outer].map(p => (
                <text key={p.t} x={p.x} y={154} textAnchor="middle"
                  fontFamily="DM Mono" fontSize={fs} fontWeight={800} fill={p.col}
                  stroke={dark ? "#0e1018" : "#fafcff"} strokeWidth={4} paintOrder="stroke">{p.t}</text>
              ))
            })()}
          </svg>
          {/* Axis labels */}
          {/* The curve is centred on 10, the average both funds on this
              slide share, so sigma = 2 and sigma = 30 redraw Fund A and
              Fund B themselves. A centre of 7 bands a mean that belongs
              to no fund on the page. */}
        </div>

        {/* The 68-27-5 split explained as lived experience */}
        <div style={{display:"flex",flexDirection:"column",gap:"0.4rem"}}>
          {[
            {col:pal.blue, pct:"68%", icon:"📅",
             desc:tr(`In ${Math.round(20*0.68)} out of 20 years, returns land between ${neg(10-sigma)}% and ${10+sigma}%.`, `In ${Math.round(20*0.68)} anni su 20, i rendimenti cadono tra ${neg(10-sigma)}% e ${10+sigma}%.`),
             sub:tr("This is a typical year.", "Questo è un anno tipico.")},
            {col:pal.gold, pct:"27%", icon:"📉",
             desc:tr(`In ${Math.round(20*0.27)} out of 20 years, returns land between ${neg(10-2*sigma)}% and ${neg(10-sigma)}%, or ${10+sigma}% and ${10+2*sigma}%.`, `In ${Math.round(20*0.27)} anni su 20, i rendimenti cadono tra ${neg(10-2*sigma)}% e ${neg(10-sigma)}%, o tra ${10+sigma}% e ${10+2*sigma}%.`),
             sub:tr("Notable, but not catastrophic.", "Notevole, ma non catastrofico.")},
            {col:pal.red,  pct:"5%",  icon:"⚡",
             desc:tr(`In ${Math.round(20*0.05)} out of 20 years, returns go beyond ${neg(10-2*sigma)}% or ${10+2*sigma}%.`, `In ${Math.round(20*0.05)} anni su 20, i rendimenti vanno oltre ${neg(10-2*sigma)}% o ${10+2*sigma}%.`),
             sub:tr("Crash or euphoria. This is where retirements get ruined.", "Crollo o euforia. È qui che le pensioni si rovinano.")},
          ].map(({col,pct,icon,desc,sub})=>(
            <div key={pct} style={{display:"flex",gap:"0.75rem",padding:"0.6rem 0.9rem",
              borderRadius:12,background:dark?`${col}0c`:`${col}07`,
              border:`1.5px solid ${col}30`,alignItems:"flex-start"}}>
              <div style={{fontSize:"1.3rem",flexShrink:0}}>{icon}</div>
              <div>
                <div style={{display:"flex",alignItems:"baseline",gap:"0.4rem",marginBottom:"0.15rem"}}>
                  {tr(<><span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",
                    fontWeight:700,color:TXT(col, dark)}}>{pct}</span>
                  <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
                    color:pal.ink2}}>of years</span></>, <><span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",
                    fontWeight:700,color:TXT(col, dark)}}>{pct}</span><span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
                    color:pal.ink2}}>degli anni</span></>)}
                </div>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
                  color:pal.ink,lineHeight:1.72}}>{desc}</div>
                {/* That retirements get ruined here is the consequence
                    the whole 68-27-5 split exists to deliver, so it is
                    not the smallest line in its row. */}
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",
                  color:TXT(col, dark),fontWeight:700,marginTop:"0.22rem"}}>{sub}</div>
              </div>
            </div>
          ))}
        </div>

        {step===1&&<motion.button whileHover={{scale:1.02,y:-1}} whileTap={{scale:0.97}}
          onClick={()=>setStep(2)}
          style={{width:"100%",padding:"0.75rem",borderRadius:12,border:"none",cursor:"pointer",
            background:pal.goldF,color:"#fff",fontFamily:"'Fraunces',serif",
            fontSize:"1.12rem",fontWeight:700}}>{tr(<>
          So how do I use this to pick the right fund? →
        </>, <>Quindi come lo uso per scegliere il fondo giusto? →</>)}</motion.button>}
      </div>
    </div>
    </motion.div>}

    {/* STEP 2: Sharpe, the revelation. */}
    {step>=2&&<motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}>
    <div style={{borderRadius:12,overflow:"hidden",marginBottom:"0.85rem",
      border:`2px solid ${pal.gold}55`}}>
      <div style={{padding:"0.75rem 1rem",
        background:dark?`${pal.gold}14`:`${pal.gold}09`,
        borderBottom:`1.5px solid ${pal.gold}30`,
        fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,color:pal.goldT}}>{tr(<>
        The Sharpe Ratio, the number that settles the argument
      </>, <>L'indice di Sharpe, il numero che chiude la discussione</>)}</div>
      <div style={{padding:"0.9rem 1rem",background:dark?"rgba(0,0,0,0.12)":"#fff",
        display:"flex",flexDirection:"column",gap:"0.65rem"}}>

        {/* Three different pairs of funds appear on this slide with three
            different sets of figures, so each pair has its own pair of
            letters and the prose says so out loud. Reusing "Fund A" and
            "Fund B" throughout leaves a reader carrying "Fund A is the
            quiet one" down the page meeting a Fund A with sigma = 40%. */}
        {/* The setup: a real tension. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.88}}>{tr(<>
          Two more funds pitch to you, and to keep them apart from the pair above
          call them Fund C and Fund D. Fund C returned 15% last year. Fund D returned 9%.
          You are about to choose Fund C, obviously, when their risk manager
          shows you the σ figures. <strong style={{color:pal.goldT}}>Fund C’s σ was 40%. Fund D’s was 6%</strong>.
        </>, <>Altri due fondi ti fanno la loro proposta, e per tenerli separati dalla coppia di sopra chiamali Fondo C e Fondo D. Il Fondo C ha reso il 15% l'anno scorso. Il Fondo D il 9%. Stai per scegliere il Fondo C, ovviamente, quando il loro responsabile del rischio ti mostra le cifre di σ. <strong style={{color:pal.goldT}}>La σ del Fondo C era del 40%. Quella del Fondo D del 6%</strong>.</>)}</div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.88}}>{tr(<>
          Suddenly the choice is not obvious. Fund C swings wildly.
          In a bad year it could be down 25%, 40%, even more.
          Fund D is almost as predictable as a bank deposit, but with a 9% return.{" "}
          <strong style={{color:pal.blueT}}>How do you compare them fairly?</strong></>, <>All'improvviso la scelta non è ovvia. Il Fondo C oscilla selvaggiamente. In un anno brutto potrebbe perdere il 25%, il 40%, anche di più. Il Fondo D è prevedibile quasi quanto un deposito in banca, ma con un rendimento del 9%. <strong style={{color:pal.blueT}}>Come li confronti in modo equo?</strong></>)}
        </div>

        {/* The insight */}
        <div style={{padding:"0.75rem 0.95rem",borderRadius:12,
          background:dark?`${pal.gold}0e`:`${pal.gold}07`,borderLeft:`3px solid ${pal.gold}`}}>
          <ExBeats dark={dark} accent={pal.gold} beats={[
            {k:tr("The free part of any return", "La parte gratuita di ogni rendimento"), read:<>{tr(<>Whatever a government bond is paying at the
              time, you can have that without taking any market risk. Call it the risk-free rate
              r_f.</>, <>Qualunque cosa stia pagando un titolo di Stato in quel momento, puoi averla senza prenderti nessun rischio di mercato. Chiamalo tasso privo di rischio r_f.</>)}</>},
            {k:tr("So measure what is left", "Quindi misura quello che resta"), read:<>{tr(<>What matters is not the raw return: it is how
              much <em>extra</em> return you earn above r_f, for each unit of volatility you
              accept. That ratio is the Sharpe Ratio.</>, <>Quello che conta non è il rendimento grezzo: è quanto rendimento <em>in più</em> guadagni sopra r_f, per ogni unità di volatilità che accetti. Quel rapporto è l'indice di Sharpe.</>)}</>},
            {k:tr("About the 3% below", "Sul 3% qui sotto"), read:<>{tr(<>It is a number for the worked example and not a fact
              about the world: German government bonds paid less than nothing for years at a
              time in the 2010s, and r_f is whatever bonds happen to pay when you are asked.</>, <>È un numero per l'esempio svolto e non un fatto sul mondo: i titoli di Stato tedeschi hanno pagato meno di zero per anni negli anni 2010, e r_f è quello che i titoli di Stato pagano quando te lo chiedono.</>)}</>},
          ]}/>
        </div>

        {/* The formula, clean and earned. */}
        <div style={{borderRadius:12,overflow:"hidden",border:`1.5px solid ${pal.gold}40`}}>
          <div style={{padding:"0.5rem 0.9rem",background:dark?`${pal.gold}12`:`${pal.gold}08`,
            borderBottom:`1px solid ${pal.gold}25`,
            fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,color:pal.goldT}}>{tr(<>
            Sharpe Ratio
          </>, <>Indice di Sharpe</>)}</div>
          <div className="kaus-cardx" style={{padding:"1.1rem 1.1rem",background:dark?"rgba(0,0,0,0.15)":"#fff",
            display:"flex",flexDirection:"column",gap:"1rem"}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontWeight:700,fontSize:"clamp(2rem,8.4vw,2.8rem)",
              letterSpacing:"0.03em",lineHeight:1}}>
              <span style={{color:pal.goldT}}>S</span>
              <span style={{color:pal.ink2,margin:"0 0.2em"}}>=</span>
              <span style={{color:pal.ink2}}>(</span>
              <span style={{color:pal.blueT}}>r</span>
              <span style={{color:pal.ink2}}> − </span>
              <span style={{color:pal.tealT}}>r<sub style={{fontSize:"0.6em"}}>f</sub></span>
              <span style={{color:pal.ink2}}>) ÷ </span>
              <span style={{color:pal.redT}}>σ</span>
            </div>
            <div style={{display:"flex",flexDirection:"column",gap:"0.6rem"}}>
              {[
                {sym:"r",   col:pal.blue, name:tr("your fund’s return", "il rendimento del tuo fondo"),
                 why:tr("the raw annual return, 12% say", "il rendimento annuo grezzo, diciamo 12%")},
                {sym:"r_f", col:pal.teal, name:tr("the risk-free rate", "il tasso privo di rischio"),
                 why:tr("what you would earn doing nothing, a government bond. You only get credit for what you earn above it. 3% in the worked example below; whatever bonds pay, in life.", "quello che guadagneresti non facendo niente, un titolo di Stato. Ti viene riconosciuto solo quello che guadagni sopra di esso. 3% nell'esempio svolto qui sotto; quello che pagano i titoli di Stato, nella vita.")},
                {sym:"σ",   col:pal.red,  name:tr("volatility of the fund", "volatilità del fondo"),
                 why:tr("the denominator: the more risk you take, the harder it is to score well", "il denominatore: più rischio ti prendi, più è difficile avere un buon punteggio")},
                {sym:"S",   col:pal.gold, name:tr("the Sharpe Ratio", "l'indice di Sharpe"),
                 why:tr("extra return earned per unit of risk. Higher is always better.", "rendimento in più guadagnato per unità di rischio. Più alto è sempre meglio.")},
              ].map(({sym,col,name,why})=>(
                <div key={sym} style={{display:"flex",gap:"1rem",alignItems:"flex-start",
                  padding:"0.75rem 0.9rem",borderRadius:12,
                  background:dark?`${col}0e`:`${col}09`,border:`1.5px solid ${col}35`}}>
                  <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.7rem",
                    fontWeight:700,color:TXT(col, dark),width:44,flexShrink:0,lineHeight:1.1}}>{sym}</span>
                  <div>
                    <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",
                      fontWeight:700,color:pal.ink,marginBottom:"0.2rem"}}>{name}</div>
                    <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
                      color:pal.ink2,lineHeight:1.72}}>{why}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* The verdict */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.82}}>{tr(<>
          Now price both funds. Risk-free rate = 3%:
        </>, <>Ora valuta entrambi i fondi. Tasso privo di rischio = 3%:</>)}</div>
        <div style={{display:"flex",gap:"0.5rem",flexWrap:"wrap"}}>
          {[
            {name:tr("Fund C", "Fondo C"),ret:15,sig:40,col:pal.red,
             verdict:tr("For every 1% of volatility you accept, you earn only 0.3% extra above risk-free.", "Per ogni 1% di volatilità che accetti, guadagni solo lo 0,3% in più rispetto al privo di rischio.")},
            {name:tr("Fund D", "Fondo D"),ret:9, sig:6, col:pal.teal,
             verdict:tr("For every 1% of volatility you accept, you earn 1.0% extra. Good, by the scale below.", "Per ogni 1% di volatilità che accetti, guadagni l'1,0% in più. Buono, secondo la scala qui sotto.")},
          ].map(({name,ret,sig,col,verdict})=>{
            const s=((ret-3)/sig).toFixed(2)
            // Read off the same three chips the slide prints below, rather
            // than a fourth cut-off of 0.8 that appears nowhere in the prose.
            const sv=parseFloat(s)
            const band=sv>=2?"✓ exceptional":sv>=1?"✓ good":sv>=0.5?"· modest":tr("✗ poorly compensated", "✗ compensato male")
            const bandCol=sv>=1?pal.teal:sv>=0.5?pal.blue:pal.red
            return<div key={name} style={{flex:1,minWidth:160,borderRadius:12,overflow:"hidden",
              border:`2px solid ${col}50`}}>
              <div style={{padding:"0.5rem 0.9rem",
                background:dark?`${col}14`:`${col}08`,
                borderBottom:`1.5px solid ${col}30`,
                fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700,color:TXT(col, dark)}}>
                {name}
              </div>
              <div style={{padding:"0.7rem 0.9rem",
                background:dark?"rgba(0,0,0,0.15)":"#fff",
                display:"flex",flexDirection:"column",gap:"0.3rem"}}>
                {/* The substitution that earns the Sharpe figure, and the
                    verdict on it, sit at the floor rather than under
                    0.9rem beside a 2rem number. */}
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",color:pal.ink2}}>
                  ({ret}% − 3%) ÷ {sig}% =
                </div>
                <div style={{display:"flex",alignItems:"baseline",gap:"0.55rem"}}>
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:"clamp(1.75rem,7.2vw,2.3rem)",fontWeight:800,color:TXT(col, dark)}}>
                    {s}
                  </div>
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:800,
                    color:TXT(bandCol, dark)}}>
                    {band}
                  </div>
                </div>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
                  color:pal.ink,lineHeight:1.72}}>{verdict}</div>
              </div>
            </div>
          })}
        </div>

        <div style={{padding:"0.75rem 0.95rem",borderRadius:12,
          background:dark?`${pal.blue}0e`:`${pal.blue}07`,
          border:`2px solid ${pal.blue}35`}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.88,marginBottom:"0.3rem"}}>
            {tr(<><strong style={{color:pal.blueT}}>Fund D wins, despite returning 6% less.</strong>{" "}
            It is the better investment for anyone who cannot afford a catastrophic year.
            This is why Sharpe, not raw return, is the standard metric in professional finance.
          </>, <><strong style={{color:pal.blueT}}>Vince il Fondo D, nonostante renda il 6% in meno.</strong> È l'investimento migliore per chiunque non possa permettersi un anno catastrofico. È per questo che Sharpe, e non il rendimento grezzo, è la misura standard nella finanza professionale.</>)}</div>
          {/* This is the only calibration there is for a number the whole
              slide asks the reader to compute, so it is three chips in
              the three colours the module already uses for good, neutral
              and bad, not a 0.88rem mono run-on. */}
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
            letterSpacing:"0.1em",textTransform:"uppercase",color:pal.ink2,marginBottom:"0.35rem"}}>{tr(<>
            What counts as a good Sharpe
          </>, <>Che cosa conta come un buon Sharpe</>)}</div>
          <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(135px, 100%),1fr))",gap:"0.4rem"}}>
            {[
              {v:"≥ 2.0",l:tr("exceptional", "eccezionale"),c:pal.teal},
              {v:"≥ 1.0",l:tr("good", "buono"),c:pal.blue},
              {v:"≤ 0.5",l:tr("poorly compensated", "compensato male"),c:pal.red},
            ].map(({v,l,c})=>(
              <div key={v} style={{borderRadius:12,padding:"0.5rem 0.65rem",textAlign:"center",
                border:`1.5px solid ${c}66`,background:dark?`${c}12`:`${c}08`}}>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",fontWeight:800,color:TXT(c, dark)}}>{v}</div>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.12rem",color:pal.ink2,lineHeight:1.35}}>{l}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
    </motion.div>}

    {/* Two bordered cards, then the question, rather than two funds and
        five numbers running together in one sentence. And the question is
        asked for: it used to arrive in the same press as the card that
        defines the ratio. */}
    {step>=2&&<ContinueButton dark={dark} done={asked} onClick={()=>setAsked(true)}
      color={pal.blue} label={tr("Work one out for two funds", "Calcolane uno per due fondi")}/>}

    {asked&&<MCQ dark={dark} topic={tr("Return per unit of risk", "Rendimento per unità di rischio")}
      accent={pal.blue} flavour="prove"
      coachTip={tr("Take the risk-free 3% off first. Only what is left is what the volatility actually bought.", "Togli prima il 3% privo di rischio. Solo quello che resta è ciò che la volatilità ha davvero comprato.")}
      q={<>
        <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(150px, 100%), 1fr))",
          gap:"0.5rem",marginBottom:"0.55rem"}}>
          {[
            {n:"Fund E",c:pal.red,l:["return 12%","σ = 20%"]},
            {n:"Fund F",c:pal.teal,l:["return 8%","σ = 6%"]},
          ].map(({n,c,l})=>(
            <div key={n} style={{borderRadius:12,padding:"0.6rem 0.75rem",
              border:`2px solid ${c}`,background:dark?`${c}14`:`${c}09`}}>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:800,
                color:TXT(c, dark),lineHeight:1.2,marginBottom:"0.2rem"}}>{n}</div>
              {l.map(t=>(
                <div key={t} style={{fontFamily:"'DM Mono',monospace",fontSize:"1.85rem",
                  color:pal.ink2,lineHeight:1.5}}>{t}</div>
              ))}
            </div>
          ))}
        </div>
        <div style={{display:"flex",flexWrap:"wrap",gap:"0.45rem",marginBottom:"0.5rem"}}>
          {tr(<><span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,
            color:pal.ink2,padding:"0.3rem 0.75rem",borderRadius:999,
            border:`1.5px solid ${pal.bdr}`,background:pal.card}}>risk-free rate = 3%</span></>, <><span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,
            color:pal.ink2,padding:"0.3rem 0.75rem",borderRadius:999,
            border:`1.5px solid ${pal.bdr}`,background:pal.card}}>tasso privo di rischio = 3%</span></>)}
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,
          color:pal.ink,lineHeight:1.5}}>{tr(<>
          Which is the <b style={{color:pal.blueT}}>better investment</b>, and on what grounds?
        </>, <>Qual è l'<b style={{color:pal.blueT}}>investimento migliore</b>, e per quale ragione?</>)}</div>
      </>}
      /* The three options are parallel, each naming a ground for the
         choice. The correct one running to three clauses, carrying both
         Sharpe figures and doing the comparison, gives itself away on
         shape; both computations are the ExFacts pair in the explanation. */
      options={[
        tr("F: more return above the risk-free rate per point of volatility.", "F: più rendimento sopra il tasso privo di rischio per ogni punto di volatilità."),
        tr("E: 12% beats 8%. Return is what compounds, not the Sharpe ratio.", "E: 12% batte 8%. È il rendimento che si capitalizza, non l'indice di Sharpe."),
        tr("E: the higher volatility means more upside potential over time.", "E: la volatilità più alta vuol dire più potenziale di guadagno nel tempo."),
      ]}
      wrongNotes={[
        null,
        tr("The headline return says nothing about what was risked to earn it. Per point of volatility F pays about 0.83 and E about 0.45.", "Il rendimento in vetrina non dice niente di quello che si è rischiato per ottenerlo. Per punto di volatilità F paga circa 0,83 ed E circa 0,45."),
        tr("Volatility is symmetric: it widens the downside exactly as much as the upside. An investment is not made better by being able to go further wrong.", "La volatilità è simmetrica: allarga il ribasso esattamente quanto il rialzo. Un investimento non diventa migliore perché può andare più storto."),
      ]}
      correct={0}
      explanation={<>
        <ExFacts dark={dark} accent={pal.blue} items={[
          {term:"Sharpe(E)", read:tr("is (12−3)/20 = 0.45, four extra points of headline return bought with more than three times the volatility.", "vale (12−3)/20 = 0,45, quattro punti in più di rendimento in vetrina comprati con più del triplo della volatilità."), color:pal.redT},
          {term:"Sharpe(F)", read:tr("is (8−3)/6 = 0.83, nearly twice the excess return per unit of risk.", "vale (8−3)/6 = 0,83, quasi il doppio del rendimento in eccesso per unità di rischio."), color:pal.tealT},
        ]}/>
        <ExNote dark={dark} accent={pal.gold} label={tr("What E is actually selling you", "Che cosa ti sta vendendo davvero E")}>{tr(<>
          Swings of −20% or worse in bad years, compensated at only 0.45 points for every point of risk you carry. That is a bad exchange rate however good the headline number looks.
        </>, <>Oscillazioni di −20% o peggio negli anni brutti, compensate con solo 0,45 punti per ogni punto di rischio che porti. È un pessimo tasso di cambio, per quanto bello sembri il numero in vetrina.</>)}</ExNote>
      </>}
      takeaway={tr("A higher return is not the same as a better investment. What you are being paid for is risk, so the number worth comparing is return per unit of risk rather than return on its own.", "Un rendimento più alto non è la stessa cosa di un investimento migliore. Quello per cui vieni pagato è il rischio, quindi il numero che vale la pena confrontare è il rendimento per unità di rischio, non il rendimento da solo.")}
      // What makes the comparison obvious is that the first three points of
      // each return were free, so nobody took any risk to earn them and only
      // what is left was bought with volatility. Stating that beats restating
      // the procedure, which is what the formula already says.
      hint={tr("Three of those percentage points were free to both funds, so neither of them was paid for with risk. Take that off first, then ask what each fund charged you in volatility for the rest.", "Tre di quei punti percentuali erano gratis per entrambi i fondi, quindi nessuno dei due li ha pagati con il rischio. Toglili prima, poi chiediti quanto ti ha fatto pagare ciascun fondo in volatilità per il resto.")}
      onAnswer={v=>{if(v){pi.clearWrong();setAns(true)}else{pi.bumpWrong(tr("Picking E buys four extra points of return with fourteen extra points of volatility. Decide whether that is a trade you would make.", "Scegliere E compra quattro punti in più di rendimento con quattordici punti in più di volatilità. Decidi se è uno scambio che faresti."))}}}
    />}

    {ans&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(26,74,158,0.1)":"rgba(26,74,158,0.11)",
        border:`1.5px solid ${pal.blue}`,fontFamily:"'Fraunces',serif",
        fontSize:"1.2rem",color:pal.ink,lineHeight:1.85}}>{tr(<>
        σ measures the typical swing of returns around the average.
        Sharpe = (r − risk-free) ÷ σ measures excess return per unit of risk.{" "}
        <strong style={{color:pal.goldT}}>A fund returning less can be the better investment if its σ is low enough</strong>.
      </>, <>σ misura l'oscillazione tipica dei rendimenti attorno alla media. Sharpe = (r − privo di rischio) ÷ σ misura il rendimento in eccesso per unità di rischio. <strong style={{color:pal.goldT}}>Un fondo che rende meno può essere l'investimento migliore se la sua σ è abbastanza bassa</strong>.</>)}</div>
      <Badge dark={dark} label={tr("σ · volatility · standard deviation · Sharpe ratio · risk-adjusted return", "σ · volatilità · deviazione standard · indice di Sharpe · rendimento corretto per il rischio")}/>
      <SlideVerdict dark={dark}/>
      <Next dark={dark} onClick={next} label={tr("Why two is safer than one →", "Perché due è più sicuro di uno →")}/>
    </motion.div>}
  </>
}


// ── WHAT ρ LOOKS LIKE ──────────────────────────────────────────────────────
// The opening beat of this slide explained the three correlation cases in
// 291 words of prose with nothing to look at: the single worst figure-free
// stretch in the chapter, and correlation is the most visual idea in it. Two
// paths on one chart say "they move together" in a second, so the prose below
// keeps only what a picture cannot say.
//
// One fixed set of standard normals, drawn once. Changing ρ must move the
// RELATIONSHIP between the two paths and nothing else, so the noise cannot be
// redrawn on each render or the reader sees two new companies every time.
const CORR_Z = (() => {
  let s = 20240917 >>> 0
  const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296 }
  const g = () => { const u = Math.max(1e-9, rnd()), v = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v) }
  const n = 46
  return { a: Array.from({ length: n }, g), b: Array.from({ length: n }, g) }
})()

// TWO HOLDINGS THAT SWING THE SAME AMOUNT, which is the whole reason this
// figure is legible. The first version drew the chapter's asset pair, 10%
// against 25%, and at ρ = −1 the two paths ARE exact mirrors, scaled two and
// a half times: on screen one line was a near-flat squiggle beside a large
// one and the mirroring could not be seen at all. Equal swings make ρ the
// only thing the picture is showing, and the 50/50 mix is then a true
// average, with σ = s·√((1+ρ)/2) exactly: 10%, 7.1%, 0 at the three cases.
// The asymmetric pair belongs to the efficient frontier further down, which
// is where the slide needs it.
function CorrPaths({dark,rho}){
  const pal=P(dark)
  const ref=useRef(null), k=useFigK(ref)
  const W=400,H=150
  const n=CORR_Z.a.length
  const bg=dark?"#0e1018":"#fafcff"
  const lab=axisLabel(dark)
  const s=0.10
  const mid=84, span=62, left=16, right=W-16
  const q=Math.sqrt(Math.max(0,1-rho*rho))
  const paths=(()=>{
    let A=0,B=0
    const pa=[],pb=[],pm=[]
    for(let i=0;i<n;i++){
      A+=s*CORR_Z.a[i]/4.6
      B+=s*(rho*CORR_Z.a[i]+q*CORR_Z.b[i])/4.6
      pa.push(A); pb.push(B); pm.push((A+B)/2)
    }
    return {pa,pb,pm}
  })()
  const X=i=>left+(i/(n-1))*(right-left)
  const Y=v=>mid-Math.max(-1.2,Math.min(1.2,v/0.24))*span
  const d=arr=>arr.map((v,i)=>`${i?"L":"M"} ${X(i).toFixed(1)},${Y(v).toFixed(1)}`).join(" ")
  const volMix=s*Math.sqrt((1+rho)/2)
  const verdict=rho>=0.999
    ? tr("The mix swings exactly as much as each of them. The second holding bought nothing.", "Il mix oscilla esattamente quanto ciascuno dei due. Il secondo titolo non ha comprato niente.")
    : rho<=-0.999
    ? tr("The mix is a flat line. Two risky holdings, and the pair of them together risk nothing.", "Il mix è una linea piatta. Due titoli rischiosi, e insieme non rischiano niente.")
    /* "That is the Nobel result, on screen" closed this readout, and the
       card two screens down states the result with its date, its name and
       the condition on it. The readout says what the three lines are
       doing, which is the one thing the card cannot. */
    : tr("The mix swings less than either of them on its own.", "Il mix oscilla meno di ciascuno dei due da solo.")
  return<div style={{borderRadius:12,overflow:"hidden",border:`1.5px solid ${pal.blue}45`,
    background:bg,marginBottom:"0.2rem"}}>
    <svg ref={ref} viewBox={`0 0 ${W} ${H}`} role="img"
      aria-label={tr(`Two holdings of equal volatility followed over the same stretch of time, with the correlation at ${rho<0?`minus ${Math.abs(rho)}`:String(rho)}. ${rho>=0.999?"The two paths lie exactly on top of each other.":rho<=-0.999?"The two paths are exact mirror images, one rising wherever the other falls.":"The two paths wander with no relation to each other."} The fifty-fifty mix of them swings ${(volMix*100).toFixed(1)} per cent, against 10 per cent for each holding alone.`, `Due titoli con la stessa volatilità seguiti nello stesso periodo, con la correlazione a ${rho<0?`minus ${Math.abs(rho)}`:String(rho)}. ${rho>=0.999?"I due percorsi stanno esattamente uno sopra l'altro.":rho<=-0.999?"I due percorsi sono l'uno l'immagine speculare dell'altro, uno sale dove l'altro scende.":"I due percorsi vagano senza nessun legame tra loro."} Il mix metà e metà oscilla del ${(volMix*100).toFixed(1).replace(".", ",")} per cento, contro il 10 per cento di ciascun titolo da solo.`)}
      style={{width:"100%",display:"block"}}>
      <line x1={left} y1={mid} x2={right} y2={mid} stroke={lab} strokeWidth={1} strokeDasharray="3 5" opacity={0.45}/>
      {/* AT ρ = 1 ALL THREE LINES COINCIDE, and whichever is drawn last is
          the only one anyone can see: the figure said "there is one line"
          where it meant "the three are the same line". The mix goes
          underneath as the wide band, and the second holding is dashed, so a
          coincidence shows as the two of them reading through each other. */}
      <path d={d(paths.pm)} fill="none" stroke={pal.teal} strokeWidth={4.2} vectorEffect="non-scaling-stroke" opacity={0.9}/>
      <path d={d(paths.pa)} fill="none" stroke={pal.gold} strokeWidth={2} vectorEffect="non-scaling-stroke"/>
      <path d={d(paths.pb)} fill="none" stroke={pal.red} strokeWidth={2} strokeDasharray="7 5" vectorEffect="non-scaling-stroke"/>
      <text x={left} y={H-8} fontSize={figPx(12,k,12)} fontWeight={700}
        fontFamily="'DM Mono',monospace" fill={lab} {...figHalo(bg)}>{tr(<>time →</>, <>tempo →</>)}</text>
      {/* At ρ = ±1 the paths run down into the bottom right, which is where
          this label was sitting. */}
      <text x={right} y={20} fontSize={figPx(13,k,13)} fontWeight={800} textAnchor="end"
        fontFamily="'DM Mono',monospace" fill={TXT(pal.blueT,dark)} {...figHalo(bg)}>ρ = {neg(rho)}</text>
    </svg>
    {/* THE LEGEND IS NOWRAP, SO IT HAS TO FIT. Each entry is a swatch and
        a phrase held on one line, and at 1.03rem "one holding · swings
        10%" wants 260px where a 320px phone gives this card about 204:
        every one of the three ran out past the card's edge. The clamp
        takes it to 12.5px there, which is the project's floor for prose
        and still over it, and leaves the full size from 390 up. */}
    <div style={{display:"flex",flexWrap:"wrap",gap:"0.3rem 0.9rem",
      padding:"0.5rem clamp(0.55rem,2.5vw,0.8rem) 0.6rem",
      borderTop:`1px solid ${pal.blue}22`,fontFamily:"'DM Mono',monospace",
      fontSize:"clamp(12.4px,3.3vw,1.03rem)",fontWeight:700}}>
      {[[tr("one holding", "un titolo"),pal.gold,pal.goldT,tr("swings 10%", "oscilla del 10%")],
        [tr("the other", "l'altro"),pal.red,pal.redT,tr("swings 10%", "oscilla del 10%")],
        [tr("50/50 mix", "mix 50/50"),pal.teal,pal.tealT,tr(`swings ${(volMix*100).toFixed(1)}%`, `oscilla del ${(volMix*100).toFixed(1).replace(".", ",")}%`)]].map(([t,c,ct,v],i)=>(
        <span key={t} style={{color:TXT(ct,dark),whiteSpace:"nowrap"}}>
          <span style={{display:"inline-block",width:16,height:i===2?4:3,borderRadius:2,
            marginRight:6,verticalAlign:"middle",
            background:i===1?`repeating-linear-gradient(90deg,${c} 0 5px,transparent 5px 8px)`:c}}/>{t} · {v}
        </span>
      ))}
    </div>
    <div style={{padding:"0 0.8rem 0.7rem",fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
      color:rho<0.999?TXT(pal.tealT,dark):pal.ink2,lineHeight:1.6,fontWeight:rho<0.999?700:400}}>
      {verdict}
    </div>
  </div>
}

function QF_S7({next,dark}){
  // The 50/50 volatility call: this slide's one commitment, and the thing
  // that makes its SlideVerdict able to render at all.
  const pal=P(dark)
  // `step` used to drive two buttons here. Every reveal on this slide is
  // each card sits in its own beat of the route, so each is at full strength.
  const[rho,setRho]=useState(0)
  const[volCall,setVolCall]=useState(null)
  const volTally=useSlideTally()
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",9000)},[])

  const r1=0.08, r2=0.12, s1=0.10, s2=0.25
  const weights=Array.from({length:21},(_,i)=>i/20)
  function portRet(w){return w*r1+(1-w)*r2}
  function portVol(w){return Math.sqrt(w**2*s1**2+(1-w)**2*s2**2+2*w*(1-w)*rho*s1*s2)}
  const frontier=weights.map(w=>({ret:portRet(w),vol:portVol(w),w}))
  const minVol=frontier.reduce((a,b)=>a.vol<b.vol?a:b)

  function toSVG(vol,ret){
    const x=30+(vol/0.30)*340
    const y=140-((ret-0.05)/0.12)*120
    return{x,y}
  }
  const fPath=frontier.map((p,i)=>{const{x,y}=toSVG(p.vol,p.ret);return(i===0?`M ${x.toFixed(1)},${y.toFixed(1)}`:`L ${x.toFixed(1)},${y.toFixed(1)}`)}).join(" ")
  const mv=toSVG(minVol.vol,minVol.ret)
  const pA=toSVG(s1,r1), pB=toSVG(s2,r2)

  const rhoColor=rho<0?pal.teal:rho===0?pal.gold:pal.red
  const rhoDesc=rho===-1?tr("Perfect negative: assets always move in opposite directions", "Negativa perfetta: i titoli si muovono sempre in direzioni opposte"):
    rho===-0.5?tr("Negative: they tend to move opposite, partially cancelling", "Negativa: tendono a muoversi in direzioni opposte, annullandosi in parte"):
    rho===0?tr("Uncorrelated: one of them tells you nothing at all about the other", "Nulla: uno dei due non ti dice niente sull'altro"):
    rho===0.5?tr("Positive: they tend to move together", "Positiva: tendono a muoversi insieme"):
    tr("Perfect positive: assets always move in the same direction", "Positiva perfetta: i titoli si muovono sempre nella stessa direzione")

  return<>
    <SlideIntro dark={dark} beats={[
      {mood:"idle",eyebrow:"Coach Pi",
       /* PI WAS THE THIRD TELLING. The readout under the figure says the
          mix swings less than either holding, and the Markowitz card says
          it again with the Nobel on it. He points at the control instead:
          the whole slide turns on one number, and it is not a return. */
       text:tr("One number decides whether holding both helps at all, and it is neither of their returns.", "Un numero solo decide se tenerli entrambi serve a qualcosa, e non è nessuno dei loro rendimenti.")},
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}}>
      <SlideEyebrow dark={dark} accent={pal.blue} eyebrow={tr("Portfolio Theory", "Teoria del portafoglio")}>{tr(<>
        Everybody quotes the eggs and the basket.<br/>
        <span style={{color:pal.blueT}}>Nobody does the arithmetic.</span></>, <>Tutti citano le uova e il paniere.<br/><span style={{color:pal.blueT}}>Nessuno fa i conti.</span></>)}
      </SlideEyebrow>
      {/* A lead line, the one-company and ten-company cases as contrasted
          cards, the diversification result as its own hero claim, and rho
          at hero size instead of 1.2rem inside the last sentence. Three
          uniform five-to-six line paragraphs and a box carry six beats
          before anything is on screen. */}
      {/* THE THREAD: one quiet line saying where the reader has just come
          from. Every chapter wears the same shape for it, so it reads as a
          hand-off rather than as the first sentence of the lesson. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.24rem,4vw,1.34rem)",
        fontWeight:500,color:pal.ink,lineHeight:1.6,
        marginTop:"0.75rem",marginBottom:"1rem",
        padding:"0.85rem 1rem",borderRadius:14,
        borderLeft:`5px solid ${pal.sand}`,
        background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>{tr(<>
        Volatility told you how hard one fund wobbles. Put two of them side by side and the wobbles
        can cancel each other out, which is diversification, and <b style={{color:pal.sandT,fontWeight:800}}>it is arithmetic rather than folklore</b>.
      </>, <>La volatilità ti ha detto quanto oscilla un fondo. Mettine due uno accanto all'altro e le oscillazioni possono annullarsi a vicenda, che è la diversificazione, ed <b style={{color:pal.sandT,fontWeight:800}}>è aritmetica, non folclore</b>.</>)}</div>
      {/* FOUR INTRODUCTIONS FOR ONE WORD, AND NOTHING ON SCREEN YET.
          Before the first thing a reader could touch, this slide printed a
          big ρ with "Correlation: how two investments move relative to each
          other", then "it is why diversification is not just common sense
          advice but a precise mathematical tool", then a panel headed
          "First: what is correlation?", and then a paragraph opening "one
          concept does all the work here, and it is correlation". The same
          sentence four times, in four type sizes. Simone, about exactly this
          habit: "dai solo tante informazioni a caso". The word is met once
          now, inside the panel, a line above the picture of the thing. */}
    </motion.div>

    {/* A route: the way on names where it goes, one beat fills the
        screen, and nothing waits below the fold. */}
    <Path stack dark={dark} col={pal.teal} beats={[
      {node:<>
    {/* STEP 0: correlation explained before anything else. */}
    <div style={{borderRadius:12,overflow:"hidden",marginBottom:"0.6rem",
      border:`2px solid ${pal.blue}70`}}>
      <div style={{padding:"0.7rem 1rem",
        background:dark?"linear-gradient(135deg,#0c0e16,#101828)":"linear-gradient(135deg,#f0f4fc,#c8d8f4)",
        borderBottom:`1.5px solid ${pal.blue}28`,
        fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,color:pal.blueT}}>{tr(<>
        First: what is correlation?
      </>, <>Prima: che cos'è la correlazione?</>)}</div>
      <div style={{padding:"0.9rem 1rem",background:dark?"#0e1018":"#fafcff",
        display:"flex",flexDirection:"column",gap:"0.6rem"}}>

        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.88}}>
          {tr(<><strong style={{color:pal.blueT}}>Correlation</strong> answers one question about two
          investments: do they rise and fall together, do they move against each other, or do
          they ignore each other entirely? That is{" "}
          <strong style={{color:pal.blueT}}>ρ</strong> (rho), and it runs from{" "}
          <strong style={{color:pal.redT}}>+1</strong> to <strong style={{color:pal.tealT}}>−1</strong>.
          Move it and watch the two paths below.
        </>, <>La <strong style={{color:pal.blueT}}>correlazione</strong> risponde a una domanda su due investimenti: salgono e scendono insieme, si muovono uno contro l'altro, o si ignorano del tutto? È <strong style={{color:pal.blueT}}>ρ</strong> (rho), e va da <strong style={{color:pal.redT}}>+1</strong> a <strong style={{color:pal.tealT}}>−1</strong>. Spostala e guarda i due percorsi qui sotto.</>)}</div>

        {/* The picture of the thing, before the three cases describe it.
            Driven by the same rho the efficient frontier below reads, so
            setting a case here is the setting the reader arrives with. */}
        <CorrPaths dark={dark} rho={rho}/>
        <div style={{display:"flex",justifyContent:"center",marginBottom:"0.1rem"}}>
          <DoPill dark={dark} color={pal.blue} cue="↓" center={false}>{tr(<>Tap a case</>, <>Tocca un caso</>)}</DoPill>
        </div>

        {/* Three values with richer explanation */}
        <div style={{display:"flex",flexDirection:"column",gap:"0.4rem"}}>
          {[
            // WHAT THE CHART NOW SHOWS IS NOT WRITTEN OUT AGAIN. Each of
            // these used to open by describing the shape of the two paths,
            // which is the one thing the figure above says instantly. What
            // is left is the consequence, which no picture can carry.
            {rho:"+1", val:1, col:pal.red,  title:tr("Perfect positive correlation", "Correlazione positiva perfetta"),
             what:tr("Locked proportion: a 3% day in one is a 3% day in the other, or 3% against 1.5% if one swings twice as hard. Either way the second holding tells you nothing the first did not, so holding both buys you nothing.", "Proporzione bloccata: un giorno al 3% per uno è un giorno al 3% per l'altro, o 3% contro 1,5% se uno oscilla il doppio. In entrambi i casi il secondo titolo non ti dice niente che il primo non dicesse già, quindi tenerli entrambi non ti compra niente."),
             eg:tr("Think of two oil companies drilling in the same region: they are hit by the same price swings, the same geopolitical events, the same demand cycles. Owning both is no different from owning more of one.", "Pensa a due compagnie petrolifere che trivellano nella stessa regione: subiscono le stesse oscillazioni di prezzo, gli stessi eventi geopolitici, gli stessi cicli di domanda. Possederle entrambe non è diverso dal possedere di più una sola.")},
            {rho:"0",  val:0, col:pal.gold, title:tr("No correlation, completely independent", "Nessuna correlazione, del tutto indipendenti"),
             what:tr("Different forces entirely. On a bad day for one, the other might be up, down or flat, and which it turns out to be tells you nothing.", "Forze del tutto diverse. In un giorno brutto per uno, l'altro potrebbe essere su, giù o piatto, e quale dei tre non ti dice niente."),
             eg:tr("Think of a bakery and a satellite company: what could possibly link bread prices to orbital launches? Nothing. Their fortunes are entirely separate.", "Pensa a un panificio e a un'azienda di satelliti: che cosa potrebbe mai legare il prezzo del pane ai lanci in orbita? Niente. Le loro sorti sono del tutto separate.")},
            {rho:"−1", val:-1, col:pal.teal, title:tr("Perfect negative correlation", "Correlazione negativa perfetta"),
             what:tr("Mirror images, so the movements cancel and a portfolio holding both barely moves at all.", "Immagini speculari, quindi i movimenti si annullano e un portafoglio che li contiene entrambi quasi non si muove."),
             eg:tr("Think of a raincoat company and a sunscreen brand: when it rains, one thrives and the other suffers. Their bad days are each other’s best days.", "Pensa a un'azienda di impermeabili e a una marca di creme solari: quando piove, una prospera e l'altra soffre. I giorni brutti dell'una sono i giorni migliori dell'altra.")},
          ].map(({rho:r,val,col,title,what,eg})=>(
            <div key={r} style={{borderRadius:12,overflow:"hidden",
              border:`1.5px solid ${rho===val?col:col+"40"}`,
              boxShadow:rho===val?(dark?`0 0 0 1px ${col}, 0 6px 18px ${col}30`:`0 0 0 1px ${col}, 0 4px 14px ${col}22`):"none",
              transition:"border-color 0.2s, box-shadow 0.2s"}}>
              <div role="button" tabIndex={0} aria-pressed={rho===val}
                onClick={()=>setRho(val)}
                onKeyDown={e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();setRho(val)}}}
                style={{display:"flex",alignItems:"center",gap:"0.75rem",
                padding:"0.55rem 0.9rem",cursor:"pointer",
                background:dark?`${col}${rho===val?"26":"14"}`:`${col}${rho===val?"16":"09"}`,
                borderBottom:`1px solid ${col}28`}}>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.4rem",fontWeight:700,
                  color:TXT(col, dark),flexShrink:0,width:34,lineHeight:1}}>{r}</div>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",
                  fontWeight:700,color:TXT(col, dark)}}>{title}</div>
              </div>
              <div style={{padding:"0.65rem 0.9rem",background:dark?"rgba(0,0,0,0.12)":"#fff",
                display:"flex",flexDirection:"column",gap:"0.3rem"}}>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
                  color:pal.ink,lineHeight:1.8}}>{what}</div>
                <div style={{marginTop:"0.35rem",padding:"0.45rem 0.7rem",
                  borderRadius:6,background:dark?`${col}18`:`${col}12`,
                  borderLeft:`3px solid ${col}`}}>
                  <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
                    color:TXT(dark?pal.ink:pal.ink, dark),lineHeight:1.72}}>{eg}</div>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* THE MARKOWITZ RESULT MOVED DOWN ONE BEAT, AND IT WAS ALWAYS
            ITS BEAT. The way on out of this card is labelled "what
            correlation buys you" and the thing correlation buys, that two
            risky holdings can combine into something safer than the safer
            of them, was printed above that button rather than behind it.
            Measured: the card arrived at 3,194px and the slide at 4,874,
            past the height alarm with nothing yet pressed. */}

      </div>
    </div>

      </>},
      {cue:tr("What correlation buys you", "Che cosa ti compra la correlazione"), node:<>
        {/* WHAT DIVERSIFICATION BUYS, AFTER THE READER HAS SEEN WHY. The
            one-company and ten-company cards stood here and said, in
            general terms, what the three tappable correlation cases above
            had already shown with numbers, and what the airlines-and-oil
            example below says again with a real pair. Three tellings of one
            point; the cases and the real pair are the two that earn their
            place, so the generic pair is gone. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink2,
        lineHeight:1.78,marginBottom:"0.5rem"}}>{tr(<>
        Here is what surprised even mathematicians when Markowitz proved it in 1952, the result that
        earned him the Nobel Prize in 1990:
      </>, <>Ecco che cosa sorprese perfino i matematici quando Markowitz lo dimostrò nel 1952, il risultato che gli valse il premio Nobel nel 1990:</>)}</div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:700,color:pal.ink,
        lineHeight:1.45,marginBottom:"0.5rem",padding:"0.7rem 0.95rem",borderRadius:12,
        background:dark?`${pal.blue}12`:`${pal.blue}08`,borderLeft:`4px solid ${pal.blue}`}}>{tr(<>
        Two individually risky investments can combine into a portfolio that is{" "}
        <span style={{color:pal.blueT}}>less risky than the safer of the two</span>, provided they
        do not move too closely together.
        </>, <>Due investimenti rischiosi presi singolarmente possono combinarsi in un portafoglio <span style={{color:pal.blueT}}>meno rischioso del più sicuro dei due</span>, purché non si muovano troppo insieme.</>)}<div style={{marginTop:"0.55rem",paddingTop:"0.5rem",borderTop:`1px solid ${pal.blue}44`,
          fontSize:"1.22rem",fontWeight:400,lineHeight:1.62}}>{tr(<>
          How closely is too closely is the question, and it has a number.
        </>, <>Quanto è troppo è la domanda, e ha un numero.</>)}</div>
      </div>

        {/* The real example, expanded. */}
        <div style={{padding:"0.75rem 0.95rem",borderRadius:12,
          background:dark?`${pal.blue}0e`:`${pal.blue}07`,borderLeft:`3px solid ${pal.blue}`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,
            color:pal.blueT,marginBottom:"0.3rem"}}>{tr(<>Real example: airlines vs oil companies</>, <>Esempio reale: compagnie aeree contro compagnie petrolifere</>)}</div>
          {/* One event, two opposite consequences. Said as a paragraph the
              reader has to hold both halves in their head to see that they
              are mirror images; side by side the mirroring is the picture. */}
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
            lineHeight:1.7,marginBottom:"0.6rem"}}>{tr(<>
            The oil price spikes. One event, and it reaches the two of them from opposite ends.
          </>, <>Il prezzo del petrolio schizza in alto. Un evento solo, e li raggiunge entrambi da estremi opposti.</>)}</div>
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"0.5rem",
            marginBottom:"0.55rem"}}>
            {[[tr("Airlines", "Compagnie aeree"), tr("fuel costs up, profits down", "costi del carburante su, profitti giù"), "\u2193"],
              [tr("Oil companies", "Compagnie petrolifere"), tr("selling higher, profits up", "vendono più caro, profitti su"), "\u2191"]].map(([who, what, arrow]) => (
              <div key={who} style={{padding:"0.55rem 0.7rem",borderRadius:9,
                background:dark?`${pal.blue}14`:`${pal.blue}0b`}}>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:700,
                  color:pal.ink,display:"flex",alignItems:"baseline",gap:"0.35rem"}}>
                  <span style={{color:pal.blueT}}>{arrow}</span>{who}
                </div>
                <div style={{fontSize:"1.03rem",color:pal.ink2,lineHeight:1.45}}>{what}</div>
              </div>
            ))}
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.7}}>{tr(<>
            Hold both and you take neither the full crash nor the full boom. They cancel.
          </>, <>Tienili entrambi e non ti prendi né il crollo pieno né il boom pieno. Si annullano.</>)}</div>
        </div>
    {/* STEP 1: the diversification insight. This block used to sit OUTSIDE
        the corrStep >= 2 fragment, which was empty, so the button offering
        it revealed nothing at all. */}
    <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}>
    <div style={{borderRadius:12,overflow:"hidden",marginBottom:"0.6rem",
      border:`2px solid ${pal.gold}70`}}>
      <div style={{padding:"0.7rem 1rem",
        background:dark?`${pal.gold}12`:`${pal.gold}08`,
        borderBottom:`1.5px solid ${pal.gold}28`,
        fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,color:pal.goldT}}>{tr(<>
        Why low correlation reduces risk
      </>, <>Perché una bassa correlazione riduce il rischio</>)}</div>
      <div style={{padding:"0.85rem 1rem",background:dark?"rgba(0,0,0,0.12)":"#fff",
        display:"flex",flexDirection:"column",gap:"0.55rem"}}>
        <ExBeats dark={dark} accent={pal.gold} beats={[
          {k:tr("Why the mix is calmer", "Perché il mix è più calmo"), read:<>{tr(<>If two assets move far enough out of step, the bad
            days of one are cushioned by the good days of the other. Move far enough and the mix
            is <strong style={{color:pal.goldT}}>less volatile than either component alone</strong>,
            which for this pair needs ρ under 0.4, the ratio of the smaller swing to the
            larger.</>, <>Se due titoli si muovono abbastanza fuori passo, i giorni brutti dell'uno sono attutiti dai giorni buoni dell'altro. Vai abbastanza in là e il mix è <strong style={{color:pal.goldT}}>meno volatile di ciascuno dei due da solo</strong>, il che per questa coppia richiede ρ sotto 0,4, il rapporto tra l'oscillazione più piccola e quella più grande.</>)}</>},
          {k:tr("And what it costs", "E quanto costa"), read:<>{tr(<>At a fixed 50/50 the expected return does not move at
            all, whatever ρ does. What you pay for the lowest-volatility mix is the return of
            whichever asset you ended up holding less of.</>, <>Con un 50/50 fisso il rendimento atteso non si muove per niente, qualunque cosa faccia ρ. Quello che paghi per il mix con la volatilità più bassa è il rendimento del titolo che hai finito per tenere di meno.</>)}</>},
        ]}/>
        {/* THREE VALUES OF ρ AND WHAT EACH ONE BUYS. Written as a sentence
            apiece inside one block it measured fourteen lines; as three cells
            the whole range is one glance, which is what a reader needs from
            a number that runs from −1 to +1. */}
        <div style={{padding:"0.6rem 0.85rem",borderRadius:12,
          background:dark?`${pal.gold}0e`:`${pal.gold}08`,borderLeft:`3px solid ${pal.gold}`}}>
          <div className="kaus-prose" style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
            color:pal.ink,lineHeight:1.82}}>
            {tr(<><strong style={{color:pal.goldT}}>The lower the correlation, the greater the benefit.</strong></>, <><strong style={{color:pal.goldT}}>Più bassa è la correlazione, più grande è il beneficio.</strong></>)}
          </div>
          <div style={{display:"grid",gap:"0.45rem",marginTop:"0.55rem",
            gridTemplateColumns:"repeat(auto-fit,minmax(min(175px, 100%),1fr))"}}>
            {[
              {r:"ρ = 0", v:<>{tr(<>You still reduce risk significantly.</>, <>Riduci comunque il rischio in modo significativo.</>)}</>},
              {r:"ρ = −1", v:<>{tr(<>One particular mix eliminates risk entirely: weight them in
                inverse proportion to their swings and the two cancel perfectly. Any other mix
                leaves the difference behind.</>, <>Un mix particolare elimina del tutto il rischio: pesali in proporzione inversa alle loro oscillazioni e i due si annullano alla perfezione. Qualunque altro mix lascia dietro la differenza.</>)}</>},
              {r:"ρ = +1", v:<>{tr(<>Diversification does nothing, because they always move
                together.</>, <>La diversificazione non fa niente, perché si muovono sempre insieme.</>)}</>},
            ].map(({r,v})=>(
              <div key={r} style={{minWidth:0,padding:"0.5rem 0.65rem",borderRadius:10,
                border:`1.5px solid ${pal.gold}55`,background:dark?`${pal.gold}12`:`${pal.gold}09`}}>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
                  color:pal.goldT,marginBottom:"0.2rem"}}>{r}</div>
                <div className="kaus-prose" style={{fontFamily:"'Fraunces',serif",
                  fontSize:"1.2rem",color:pal.ink,lineHeight:1.5}}>{v}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
    </motion.div>
      </>},
      {cue:tr("Put real numbers on it", "Mettici numeri veri"), node:<>
    {/* STEP 2: concrete numbers, no abstract chart. The step button above
        used to sit OUTSIDE the corrStep >= 1 block, so at corrStep 0 two
        step buttons stood stacked on screen and pressing the lower one
        jumped straight to 3 and removed the first for good. */}
    <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}>
    <div style={{borderRadius:12,overflow:"hidden",marginBottom:"0.85rem",
      border:`2px solid ${pal.blue}50`}}>
      <div style={{padding:"0.75rem 1rem",
        background:dark?"linear-gradient(135deg,#0c0e16,#101828)":"linear-gradient(135deg,#f0f4fc,#c8d8f4)",
        borderBottom:`1.5px solid ${pal.blue}28`,
        fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,color:pal.blueT}}>{tr(<>
        What actually happens when you combine assets
      </>, <>Che cosa succede davvero quando combini dei titoli</>)}</div>
      <div style={{padding:"0.9rem 1rem",background:dark?"#0e1018":"#fafcff",
        display:"flex",flexDirection:"column",gap:"0.65rem"}}>

        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.88}}>{tr(<>
          Take two assets. Asset A: 8% return, 10% volatility. Asset B: 12% return, 25% volatility.
          You invest 50% in each. What is the portfolio volatility?
        </>, <>Prendi due titoli. Titolo A: rendimento 8%, volatilità 10%. Titolo B: rendimento 12%, volatilità 25%. Investi il 50% in ciascuno. Qual è la volatilità del portafoglio?</>)}</div>

        {/* The naive guess, taken as a guess. The card used to state the
            17.5% and refute it in the next sentence, which is the slide's
            own answer handed over before anything was asked, on the one
            slide in the module that otherwise commits the reader to
            nothing. */}
        <div style={{borderRadius:12,overflow:"hidden",border:`1.5px solid ${pal.gold}40`}}>
          <div style={{padding:"0.5rem 0.9rem",background:dark?`${pal.gold}12`:`${pal.gold}08`,
            borderBottom:`1px solid ${pal.gold}25`,
            fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,color:pal.goldT}}>
            {volCall?tr("Most people guess: the average", "Quasi tutti tirano a indovinare: la media"):tr("Call it before you read on", "Dillo prima di leggere oltre")}
          </div>
          <div style={{padding:"0.7rem 0.9rem",background:dark?"rgba(0,0,0,0.12)":"#fff"}}>
            {!volCall&&<div style={{display:"flex",flexDirection:"column",gap:"0.4rem"}}>
              {[["17.5",tr("17.5%, the average of the two", "17,5%, la media dei due")],
                ["13.5",tr("13.5%, less than the average", "13,5%, meno della media")],
                ["7.5",tr("7.5%, less than either asset on its own", "7,5%, meno di ciascun titolo da solo")],
                ["dep",tr("It depends on a number you have not been given for these two", "Dipende da un numero che non ti è stato dato per questi due")]].map(([k,label])=>(
                <motion.button key={k} whileHover={{x:3}} whileTap={{scale:0.98}}
                  onClick={()=>{setVolCall(k);volTally.mark(k==="dep", true)
                    playSound(k==="dep"?"correct":"wrong")
                  coachSay(k==="dep"?"correct":"wrong", k==="dep"
                    ? tr("Exactly. Two volatilities on their own simply do not fix the answer.", "Esatto. Due volatilità da sole semplicemente non fissano la risposta.")
                    : tr("That number cannot be worked out from the two volatilities alone. Something about how the two move together is still missing.", "Quel numero non si ricava dalle due volatilità da sole. Manca ancora qualcosa su come si muovono insieme i due."))}}
                  style={{textAlign:"left",padding:"0.55rem 0.85rem",borderRadius:12,cursor:"pointer",
                    border:`2px solid ${pal.gold}55`,background:"transparent",
                    color:TXT(pal.gold, dark),fontFamily:"'DM Mono',monospace",
                    fontSize:"1.12rem",fontWeight:700,lineHeight:1.45}}>
                  {label}
                </motion.button>
              ))}
            </div>}
            {volCall&&<div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.8,marginBottom:"0.4rem"}}>{tr(<>
              50% of 10% + 50% of 25% = <strong style={{color:pal.goldT}}>17.5% volatility</strong>.
              Intuitive, and wrong, and the three readings below are all reachable from the same
              two assets. </>, <>50% di 10% + 50% di 25% = <strong style={{color:pal.goldT}}>volatilità del 17,5%</strong>. Intuitivo, e sbagliato, e le tre letture qui sotto si possono ottenere tutte dagli stessi due titoli. </>)}{volCall==="dep"
                ?<>{tr(<>You called it: the missing ingredient is how the two move together.</>, <>L'avevi detto: l'ingrediente che manca è come si muovono insieme i due.</>)}</>
                :<>{tr(<>The answer you picked is one of the three, and which one you get is settled by a
                  number nobody had given you yet.</>, <>La risposta che hai scelto è una delle tre, e quale ottieni lo decide un numero che nessuno ti aveva ancora dato.</>)}</>}
            </div>}
          </div>
        </div>

        {/* The three scenarios side by side */}
        {volCall&&<div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.8}}>{tr(<>
          Here is what correlation actually does to the portfolio:
        </>, <>Ecco che cosa fa davvero la correlazione al portafoglio:</>)}</div>}

        <div style={{display:"flex",flexDirection:"column",gap:"0.4rem"}}>
          {[
            {rho:"+1", col:pal.red,  vol:"17.5%", verdict:tr("No benefit at all.", "Nessun beneficio."),
             explain:tr("They always move together. The risks add up exactly as you would expect. Diversification did nothing.", "Si muovono sempre insieme. I rischi si sommano esattamente come ti aspetteresti. La diversificazione non ha fatto niente.")},
            {rho:"0",  col:pal.gold, vol:"13.5%", verdict:tr("Risk drops 4 points, for free.", "Il rischio scende di 4 punti, gratis."),
             explain:tr("Because their movements are independent, bad days for one are not necessarily bad days for the other. The combined portfolio is significantly calmer than the simple average.", "Siccome i loro movimenti sono indipendenti, i giorni brutti dell'uno non sono per forza giorni brutti per l'altro. Il portafoglio combinato è nettamente più calmo della semplice media.")},
            // A 7.5% volatility is a balanced fund rather than a government
            // bond, so the card does not claim it is nearly as stable as one.
            // The stronger and honest point is that 50/50 is not even the
            // best available here: at rho = -1 there is a mix that cancels
            // the swings outright, and the frontier below finds it.
            {rho:"−1", col:pal.teal, vol:"7.5%",  verdict:tr("Risk down by more than half.", "Rischio giù di più della metà."),
             explain:tr("When one falls, the other rises, and at a 50/50 split most of the movement cancels. It is not even the best split available: at ρ = −1 there is one mix of these two assets whose swings cancel almost exactly, and the frontier below will find it for you.", "Quando uno scende, l'altro sale, e con una divisione 50/50 gran parte del movimento si annulla. Non è nemmeno la divisione migliore disponibile: con ρ = −1 c'è un mix di questi due titoli le cui oscillazioni si annullano quasi esattamente, e la frontiera qui sotto te lo troverà.")},
          ].map(({rho,col,vol,verdict,explain})=>(
            <div key={rho} style={{borderRadius:12,overflow:"hidden",border:`2px solid ${col}45`}}>
              <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",
                padding:"0.55rem 0.9rem",background:dark?`${col}14`:`${col}09`,
                borderBottom:`1.5px solid ${col}28`,flexWrap:"wrap",gap:"0.5rem"}}>
                <div style={{display:"flex",alignItems:"center",gap:"0.6rem"}}>
                  <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",
                    fontWeight:700,color:TXT(col, dark)}}>ρ = {rho}</span>
                  <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
                    color:pal.ink,fontStyle:"italic"}}>{verdict}</span>
                </div>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.5rem",
                  fontWeight:700,color:TXT(col, dark)}}>{vol}</div>
              </div>
              <div style={{padding:"0.65rem 0.9rem",background:dark?"rgba(0,0,0,0.12)":"#fff"}}>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
                  color:pal.ink,lineHeight:1.8}}>{explain}</div>
              </div>
            </div>
          ))}
        </div>

        {/* The portfolio volatility expression is the load-bearing object
            of the slide, so it is drawn here at hero size while the three
            numbers above are still on screen, with the cross-term in the
            colour of the rho buttons that drive it. The three rho cards
            assert three different volatilities for the same 50/50 split,
            and without this the expression first appears inside the
            challenge's own hint at the foot of the slide. Same expression
            the frontier below already computes in portVol(); nothing new
            is claimed. */}
        <div style={{borderRadius:12,padding:"0.9rem 1rem",
          border:`2px solid ${pal.blue}55`,background:dark?`${pal.blue}12`:`${pal.blue}08`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
            letterSpacing:"0.09em",textTransform:"uppercase",color:pal.blueT,marginBottom:"0.4rem"}}>{tr(<>
            Where those three numbers come from
          </>, <>Da dove vengono quei tre numeri</>)}</div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
            lineHeight:1.75,marginBottom:"0.5rem"}}>{tr(<>
            The portfolio is wA + (1−w)B. Variance of a sum carries a third piece on top of
            the two parts: it is Var X + Var Y + 2·Cov(X, Y). And ρ is <em>defined</em> so that
            Cov(A, B) = ρσ<sub>A</sub>σ<sub>B</sub>. Substitute both and the third piece is forced:
          </>, <>Il portafoglio è wA + (1−w)B. La varianza di una somma porta un terzo pezzo oltre alle due parti: è Var X + Var Y + 2·Cov(X, Y). E ρ è <em>definito</em> in modo che Cov(A, B) = ρσ<sub>A</sub>σ<sub>B</sub>. Sostituisci entrambi e il terzo pezzo è obbligato:</>)}</div>
          {/* MEASURED AT 320: this frame gives a formula 178px, and the
          longest one in the app, "n(n−1)···(n−k+1)", is 203 at 1.7rem, so
          it ran out through a frame with overflow hidden. The size
          follows the width and is back at 1.7rem by 315, so nothing but
          the narrowest phone sees a smaller one. */}
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"clamp(1.15rem,5.4vw,1.7rem)",fontWeight:800,
            color:pal.ink,lineHeight:1.4,marginBottom:"0.5rem"}}>
            σ²<sub>p</sub> = w²σ²<sub>A</sub> + (1−w)²σ²<sub>B</sub> +{" "}
            <span style={{color:pal.tealT}}>2w(1−w)ρσ<sub>A</sub>σ<sub>B</sub></span>
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.7}}>{tr(<>
            Risk adds as <strong style={{color:pal.blueT}}>variance</strong>, not as volatility, and
            the variance carries a third piece the two assets do not have on their own. That{" "}
            <strong style={{color:pal.tealT}}>cross-term</strong> takes its sign straight from ρ, so
            it adds at ρ = +1, vanishes at ρ = 0 and subtracts at ρ = −1. Take the square root at
            the end and you have the portfolio’s volatility.
          </>, <>Il rischio si somma come <strong style={{color:pal.blueT}}>varianza</strong>, non come volatilità, e la varianza porta un terzo pezzo che i due titoli da soli non hanno. Quel <strong style={{color:pal.tealT}}>termine misto</strong> prende il segno direttamente da ρ, quindi si aggiunge con ρ = +1, sparisce con ρ = 0 e si sottrae con ρ = −1. Fai la radice quadrata alla fine e hai la volatilità del portafoglio.</>)}</div>
        </div>

        {/* The key takeaway. */}
        <div style={{padding:"0.75rem 0.95rem",borderRadius:12,
          background:dark?`${pal.blue}0e`:`${pal.blue}07`,borderLeft:`3px solid ${pal.blue}`}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.85}}>{tr(<>
            Same two assets. Same 50/50 split. Same expected return of 10%.
            The only thing that changed was correlation, and volatility went from 17.5% to 7.5%.
            <strong style={{color:pal.blueT}}> That is the mathematics of diversification.</strong></>, <>Stessi due titoli. Stessa divisione 50/50. Stesso rendimento atteso del 10%. L'unica cosa che è cambiata è la correlazione, e la volatilità è passata dal 17,5% al 7,5%.<strong style={{color:pal.blueT}}> Questa è la matematica della diversificazione.</strong></>)}
          </div>
        </div>

        {/* What this means in practice */}
        <div style={{borderRadius:12,overflow:"hidden",border:`1.5px solid ${pal.blue}35`}}>
          <div style={{padding:"0.6rem 0.9rem",
            background:dark?`${pal.blue}12`:`${pal.blue}08`,
            borderBottom:`1px solid ${pal.blue}25`,
            fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700,color:pal.blueT}}>{tr(<>
            Where this actually bites
          </>, <>Dove morde davvero</>)}</div>
          <div style={{padding:"0.9rem 1rem",background:dark?"rgba(0,0,0,0.15)":"#fff",
            display:"flex",flexDirection:"column",gap:"0.55rem"}}>

            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.88}}>{tr(<>
              Markowitz showed something that no one had proven before:
              you can take two volatile, risky assets and, by combining them,
              in the right proportion, build a portfolio that is{" "}
              <strong style={{color:pal.blueT}}>less risky than either one alone</strong>.
              Not just a little less. Sometimes dramatically less.
            </>, <>Markowitz mostrò una cosa che nessuno aveva dimostrato prima: puoi prendere due titoli volatili e rischiosi e, combinandoli nella proporzione giusta, costruire un portafoglio <strong style={{color:pal.blueT}}>meno rischioso di ciascuno dei due da solo</strong>. Non solo un po' meno. A volte molto meno.</>)}</div>

            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.88}}>{tr(<>
              This overturned how people thought about investing.
              Before Markowitz, the advice was “pick good stocks.”
              After Markowitz, the question became: “how do these assets
              move relative to each other?”, because the relationship between assets
              matters as much as the assets themselves.
            </>, <>Questo rovesciò il modo in cui si pensava all'investimento. Prima di Markowitz, il consiglio era "scegli buone azioni". Dopo Markowitz, la domanda diventò: "come si muovono questi titoli l'uno rispetto all'altro?", perché il rapporto tra i titoli conta quanto i titoli stessi.</>)}</div>

            <div style={{padding:"0.7rem 0.9rem",borderRadius:12,
              background:dark?`${pal.gold}0e`:`${pal.gold}08`,borderLeft:`3px solid ${pal.gold}`}}>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.85}}>
                {/* The strange claim leads here, and is said twice
                    because it earns the repetition. An opening such as
                    "the practical consequence" is a label rather than an
                    idea, and buries the claim in the middle of the
                    paragraph. */}{tr(<>
                Twenty poorly-correlated assets can come out less volatile than any single
                asset inside the basket. Less volatile than every single thing in it. You keep
                the returns of the individual investments and carry a fraction of the individual
                risk, which is why no serious fund manager buys anything without first asking how
                it moves against what they already hold.
              </>, <>Venti titoli poco correlati possono risultare meno volatili di qualunque singolo titolo nel paniere. Meno volatili di ogni singola cosa che contengono. Ti tieni i rendimenti dei singoli investimenti e porti una frazione del rischio individuale, ed è per questo che nessun gestore serio compra qualcosa senza prima chiedersi come si muove rispetto a ciò che ha già.</>)}</div>
            </div>

          </div>
        </div>

        {/* Interactive: the efficient frontier. */}
        <div style={{borderRadius:12,overflow:"hidden",border:`2px solid ${pal.blue}45`}}>
          <div style={{padding:"0.7rem 1rem",
            background:dark?"linear-gradient(135deg,#0c0e16,#101828)":"linear-gradient(135deg,#f0f4fc,#c8d8f4)",
            borderBottom:`1.5px solid ${pal.blue}28`,
            display:"flex",justifyContent:"space-between",alignItems:"center",flexWrap:"wrap",gap:"0.5rem"}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:700,color:pal.blueT}}>{tr(<>
              The efficient frontier
            </>, <>La frontiera efficiente</>)}</div>
            <DoPill dark={dark} color={pal.blue} cue="→" center={false}>Set ρ</DoPill>
            <div style={{display:"flex",gap:"0.3rem"}}>
              {[-1,-0.5,0,0.5,1].map(rv=>(
                <motion.button key={rv} whileHover={{scale:1.1,y:-2,boxShadow:`0 4px 12px ${pal.blue}35`}} whileTap={{scale:0.93}} onClick={()=>setRho(rv)}
                  style={{padding:"0.35rem 0.6rem",minWidth:44,borderRadius:6,cursor:"pointer",
                    fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:rho===rv?700:400,
                    background:rho===rv?pal.blueF:(dark?"rgba(255,255,255,0.07)":"rgba(0,0,0,0.05)"),
                    color:TXT(rho===rv?"#fff":pal.ink, dark),border:`1.5px solid ${rho===rv?pal.blue:pal.bdr}`,
                    boxShadow:rho===rv?`0 2px 10px ${pal.blue}45`:"none",transition:"background 0.15s,border-color 0.15s"}}>
                  ρ={rv}
                </motion.button>
              ))}
            </div>
          </div>
          <div style={{padding:"0.9rem 1rem",background:dark?"#0e1018":"#fafcff",
            display:"flex",flexDirection:"column",gap:"0.6rem"}}>
            <AnimatePresence mode="wait">
              <motion.div key={rho} initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}} transition={{duration:0.2}}
                style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:700,color:TXT(rhoColor, dark)}}>{rhoDesc}</motion.div>
            </AnimatePresence>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.7}}>
              {/* JSX eats the newline before a bold run, so the space ahead of
                  it is written in rather than left to the line break. */}{tr(<>
              Each point on the curve is a different mix of Asset A (8% return, 10% vol) and Asset B (12% return, 25% vol).{" "}
              <strong style={{color:pal.blueT}}>Lower ρ bows the frontier further left</strong>, towards less risk for the same return.
            </>, <>Ogni punto della curva è un mix diverso del Titolo A (rendimento 8%, vol 10%) e del Titolo B (rendimento 12%, vol 25%). <strong style={{color:pal.blueT}}>Un ρ più basso piega la frontiera più a sinistra</strong>, verso meno rischio a parità di rendimento.</>)}</div>
            <div style={{position:"relative",height:170,borderRadius:12,overflow:"hidden",
              background:dark?"rgba(255,255,255,0.02)":"rgba(0,0,0,0.015)",
              border:`1.5px solid ${pal.bdr}`,
              boxShadow:dark?`inset 0 0 0 1px rgba(255,255,255,0.02)`:"none"}}>
              {/* A risk axis with ticks at 10, 20 and 30 per cent turns
                  the bow into a number that can be read off, and the
                  gridlines start at the axis instead of running off the
                  left edge. This chart's whole claim is that a lower rho
                  pushes the curve LEFT, and three floating gridlines with
                  no axes and no scale let that be seen but never
                  measured. */}
              {/* The claim beside this chart is that a lower correlation
                  pushes the curve LEFT, into less risk for the same
                  return. That is a comparison between two positions of one
                  curve, so the label says where the curve is standing now
                  and how far it bows, which is what moving rho changes. */}
              <svg role="img" aria-label={tr(`A chart with risk along the bottom, ticked at 10, 20 and 30 per cent, and return up the side. The mix of the two assets traces a curve that bows out to the left of the straight line between them, and with the correlation at ${rho<0?`minus ${Math.abs(rho)}`:String(rho)} it bows ${rho<=-0.6?"far to the left: the mix is markedly less risky than either asset on its own":rho<0?"noticeably to the left":rho===0?"gently to the left":rho<1?"only slightly to the left":"not at all, lying flat along the straight line"}.`, `Un grafico con il rischio in basso, segnato a 10, 20 e 30 per cento, e il rendimento sul lato. Il mix dei due titoli traccia una curva che si piega a sinistra della retta tra i due, e con la correlazione a ${rho<0?`minus ${Math.abs(rho)}`:String(rho)} si piega ${rho<=-0.6?"molto a sinistra: il mix è nettamente meno rischioso di ciascun titolo da solo":rho<0?"sensibilmente a sinistra":rho===0?"leggermente a sinistra":rho<1?"appena a sinistra":"per niente, e resta piatta lungo la retta"}.`)}
                viewBox="0 0 400 160" style={{width:"100%",height:"100%"}}>
                {[40,80,120].map(gy=>(
                  <line key={gy} x1="30" y1={gy} x2="390" y2={gy} stroke={pal.bdr} strokeWidth="1" strokeDasharray="3,4" opacity="0.5"/>
                ))}
                <line x1="30" y1="14" x2="30" y2="140" stroke={pal.ink2} strokeWidth="1.2" opacity="0.55"/>
                <line x1="30" y1="140" x2="390" y2="140" stroke={pal.ink2} strokeWidth="1.2" opacity="0.55"/>
                {[0.10,0.20,0.30].map(v=>{
                  const tx=30+(v/0.30)*340
                  return<g key={v}>
                    <line x1={tx} y1="140" x2={tx} y2="145" stroke={pal.ink2} strokeWidth="1.2" opacity="0.55"/>
                    {/* 12px floor for axis numbers. */}
                    <text x={tx} y="156" textAnchor="middle" fontSize="12" fontFamily="monospace"
                      fill={pal.ink2}>{v*100}%</text>
                  </g>
                })}
                <motion.path key={rho} d={fPath} fill="none" stroke={pal.blue} strokeWidth="2.5" vectorEffect="non-scaling-stroke"
                  initial={{opacity:0}} animate={{opacity:1}} transition={{duration:0.3}}/>
                <circle cx={pA.x} cy={pA.y} r="5" fill={pal.gold} stroke={dark?"#0e1018":"#fafcff"} strokeWidth="1.5"/>
                <circle cx={pB.x} cy={pB.y} r="5" fill={pal.red} stroke={dark?"#0e1018":"#fafcff"} strokeWidth="1.5"/>
                <motion.circle key={"mv"+rho} cx={mv.x} cy={mv.y} r="6" fill={pal.teal} stroke={dark?"#0e1018":"#fafcff"} strokeWidth="2"
                  initial={{r:2,opacity:0}} animate={{r:6,opacity:1}} transition={{type:"spring",stiffness:300,damping:15}}/>
                <text x={pA.x+9} y={pA.y-8} fontFamily="'DM Mono',monospace" fontSize="15"
                  fontWeight="800" fill={pal.goldT}>A</text>
                <text x={pB.x+9} y={pB.y-8} fontFamily="'DM Mono',monospace" fontSize="15"
                  fontWeight="800" fill={pal.redT}>B</text>
              </svg>
              {/* The two asset markers and both axis names carry meaning
                  on the one chart whose whole reading is which way the
                  curve moved relative to A and B, so none of them sits
                  under the 12px floor. */}
              <div style={{position:"absolute",bottom:6,left:10,fontFamily:"'DM Mono',monospace",
                fontSize:"1.03rem",fontWeight:700,color:pal.ink2}}>{tr(<>risk (σ) →</>, <>rischio (σ) →</>)}</div>
              <div style={{position:"absolute",top:6,left:10,fontFamily:"'DM Mono',monospace",
                fontSize:"1.03rem",fontWeight:700,color:pal.ink2}}>{tr(<>↑ return</>, <>↑ rendimento</>)}</div>
            </div>
            <AnimatePresence mode="wait">
              <motion.div key={"stat"+rho} initial={{opacity:0,y:4}} animate={{opacity:1,y:0}} exit={{opacity:0}} transition={{duration:0.2}}
                style={{display:"flex",alignItems:"center",gap:"0.6rem",padding:"0.55rem 0.8rem",borderRadius:12,
                  background:dark?`${pal.teal}12`:`${pal.teal}08`,border:`1.5px solid ${pal.teal}40`}}>
                <span style={{fontSize:"1.2rem"}}>🎯</span>
                {/* This is the live readout the rho buttons exist to
                    move, so it is not left at 0.9rem. */}
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",color:pal.ink,lineHeight:1.6}}>
                  {tr(<><strong style={{color:pal.tealT}}>Minimum-risk mix</strong> at ρ={rho}: </>, <><strong style={{color:pal.tealT}}>Mix a rischio minimo</strong> con ρ={rho}: </>)}{Math.round(minVol.w*100)}% A / {Math.round((1-minVol.w)*100)}{tr(<>% B{" "}
                  → volatility </>, <>% B → volatilità </>)}{(minVol.vol*100).toFixed(1)}{tr(<>%, return </>, <>%, rendimento </>)}{(minVol.ret*100).toFixed(1)}%.
                </div>
              </motion.div>
            </AnimatePresence>
          </div>
        </div>

      </div>
    </div>
    </motion.div>
      </>},
    ]}/>
    {/* The slide closed on a question that asked the reader to run, alone, the move the slide had just finished teaching. The reading ends when the reading is finished; Practice is where it is tested. */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      {/* This read "the negative cross-term subtracts from total risk",
          and the 2w(1−w)ρ term is POSITIVE for every ρ > 0, which is the
          ordinary case the slide has just spent three cards on: the
          expression above says so itself, adding at ρ = +1 and subtracting
          only at ρ = −1. What a ρ below 1 does is hold that term under the
          value it would take at ρ = 1, and that is what pulls the mix under
          the weighted average of the two volatilities. */}
      <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(26,74,158,0.1)":"rgba(26,74,158,0.11)",
        border:`1.5px solid ${pal.blue}`,fontFamily:"'Fraunces',serif",
        fontSize:"1.2rem",color:pal.ink,lineHeight:1.85}}>{tr(<>
        Correlation ρ measures how assets move together. When ρ is below 1, combining assets
        lowers risk: <strong style={{color:pal.blueT}}>the cross-term stays under the value it would
        take at ρ = 1, so the mix ends up less volatile than the weighted average of the two
        volatilities</strong>.
        The efficient frontier shows all optimal risk/return combinations.
      </>, <>La correlazione ρ misura come si muovono insieme i titoli. Quando ρ è sotto 1, combinare i titoli abbassa il rischio: <strong style={{color:pal.blueT}}>il termine misto resta sotto il valore che avrebbe con ρ = 1, quindi il mix finisce meno volatile della media pesata delle due volatilità</strong>. La frontiera efficiente mostra tutte le combinazioni ottimali di rischio e rendimento.</>)}</div>
      <Badge dark={dark} label={tr("correlation · diversification · portfolio variance · efficient frontier · Markowitz", "correlazione · diversificazione · varianza del portafoglio · frontiera efficiente · Markowitz")}/>
      <SlideVerdict dark={dark}/>
      <Next dark={dark} onClick={next} label={tr("What a guarantee costs →", "Quanto costa una garanzia →")}/>
    </motion.div>
  </>
}


function QF_S8({next,dark}){
  const payRef = useRef(null), payK = useFigK(payRef)
  const curveRef = useRef(null), curveK = useFigK(curveRef)
  const pal=P(dark)
  const[step,setStep]=useState(0)
  // NO "OPEN" BUTTONS. Simone, on exactly this shape: "fai cliccare dei
  // tasti come continue per poi far ricomparire una nuova cosa sulla stessa
  // slide ... a questo punto allora li fai apparire direttamente sotto dopo
  // aver finito". So nothing here is behind a press: the calculator appears
  // once both exercise decisions above it have been made, and the pricing
  // panel appears once the calculator has been moved. Each one is below the
  // thing that earns it, and nothing ever closes again.
  const[calcTouched,setCalcTouched]=useState(false)
  // The two exercise decisions on the first panel; see the note there.
  const[exPick,setExPick]=useState({})
  const[S,setS]=useState(100)
  const[K,setK]=useState(100)
  const[T,setT]=useState(1)
  const[r,setR]=useState(0.05)
  const[sigma,setSigma]=useState(0.20)
  const[ans,setAns]=useState(null)
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",9000)},[])

  // Black-Scholes call price
  function normCDF(x){
    const a1=0.254829592,a2=-0.284496736,a3=1.421413741,a4=-1.453152027,a5=1.061405429,p=0.3275911
    const sign=x<0?-1:1;x=Math.abs(x)/Math.sqrt(2)
    const t=1/(1+p*x)
    const y=1-(((((a5*t+a4)*t)+a3)*t+a2)*t+a1)*t*Math.exp(-x*x)
    return 0.5*(1+sign*y)
  }
  function bsCall(S,K,T,r,sig){
    if(T<=0)return Math.max(S-K,0)
    const d1=(Math.log(S/K)+(r+sig**2/2)*T)/(sig*Math.sqrt(T))
    const d2=d1-sig*Math.sqrt(T)
    return S*normCDF(d1)-K*Math.exp(-r*T)*normCDF(d2)
  }

  const callPrice=bsCall(S,K,T,r,sigma)

  // The payoff diagram below is drawn with fixed coordinates rather than
  // sampled from a price series, so no sampled array is computed here.


  // Pi watched this question in silence before. A miss now brings a real
  // hand on the first attempt, because a second blind guess teaches nothing.
  const pi = useCoachCompanion({ dark, wrongThreshold: 1 })

  return<>
    <CoachTakeover {...pi.takeoverProps}/>
    <SlideIntro dark={dark} beats={[
      {mood:"idle",eyebrow:"Coach Pi",
       text:tr("A portfolio that cannot lose money can only earn the risk-free rate, and that one idea prices every option.", "Un portafoglio che non può perdere soldi può solo rendere il tasso privo di rischio, e quest'unica idea dà il prezzo a ogni opzione.")},
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}}>
      <SlideEyebrow dark={dark} accent={pal.blue} eyebrow={tr("Options & Black-Scholes", "Opzioni e Black-Scholes")}>{tr(<>
        What is a guarantee worth?<br/>
        <span style={{color:pal.blueT}}>That question earned a Nobel Prize.</span></>, <>Quanto vale una garanzia?<br/><span style={{color:pal.blueT}}>Quella domanda ha vinto un premio Nobel.</span></>)}
      </SlideEyebrow>
      {/* THE THREAD: one quiet line saying where the reader has just come
          from. Every chapter wears the same shape for it, so it reads as a
          hand-off rather than as the first sentence of the lesson. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.24rem,4vw,1.34rem)",
        fontWeight:500,color:pal.ink,lineHeight:1.6,
        marginTop:"0.75rem",marginBottom:"1rem",
        padding:"0.85rem 1rem",borderRadius:14,
        borderLeft:`5px solid ${pal.sand}`,
        background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>{tr(<>
        Correlation let you shrink a risk by spreading it. An option does something different: <b style={{color:pal.sandT,fontWeight:800}}>it hands the risk to somebody else for a fee</b>. All that remains is what the fee should be.
      </>, <>La correlazione ti ha permesso di ridurre un rischio distribuendolo. Un'opzione fa una cosa diversa: <b style={{color:pal.sandT,fontWeight:800}}>passa il rischio a qualcun altro in cambio di un compenso</b>. Resta solo da capire quanto debba essere il compenso.</>)}</div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
        lineHeight:1.92,marginBottom:"0.75rem"}}>{tr(<>
        Pay a small fee today for the right, not the obligation, to buy a stock at today’s price
        one year from now. It has risen, you use the right. It has fallen, you walk away.{" "}
        <strong style={{color:pal.goldT}}>Your loss is the fee, nothing more</strong>.
      </>, <>Paga oggi un piccolo compenso per il diritto, non l'obbligo, di comprare un'azione al prezzo di oggi tra un anno. È salita, usi il diritto. È scesa, te ne vai. <strong style={{color:pal.goldT}}>La tua perdita è il compenso, niente di più</strong>.</>)}</div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
        lineHeight:1.92,marginBottom:"1rem"}}>{tr(<>
        This instrument is called an <strong style={{color:pal.blueT}}>option</strong>.
        For decades, nobody knew how to price it fairly.
        In 1973, Black, Scholes and Merton solved it,
        using a partial differential equation borrowed from physics.
      </>, <>Questo strumento si chiama <strong style={{color:pal.blueT}}>opzione</strong>. Per decenni nessuno ha saputo dargli un prezzo equo. Nel 1973 Black, Scholes e Merton ci riuscirono, usando un'equazione alle derivate parziali presa in prestito dalla fisica.</>)}</div>
    </motion.div>

    {/* Step-by-step reveal */}
    {[
      {label:tr("What a call option is", "Che cos'è un'opzione call"),content:<>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.88,marginBottom:"0.55rem"}}>{tr(<>
          A call option on a €100 stock, strike €100, one year out: you pay a premium now for the
          right to buy at €100 then.
        </>, <>Un'opzione call su un'azione da €100, prezzo di esercizio €100, a un anno: paghi un premio adesso per il diritto di comprare a €100 allora.</>)}</div>
        {/* THE TWO CASES WERE READ OUT TO THE READER, and they are the one
            thing on this slide anybody can decide for themselves: you hold
            the right to buy at 100, the stock is at 120, do you use it? The
            whole shape of an option, flat on one side and climbing on the
            other, falls out of answering that twice. So the two lines are
            two decisions now, and the payoff diagram below is the answer to
            both of them, everywhere at once. */}
        <div style={{display:"flex",flexDirection:"column",gap:"0.45rem",marginBottom:"0.6rem"}}>
          {[
            {at:"at €120", ok:"use", col:pal.teal,
             then:tr("Exercise: buy at 100, sell at 120, keep €20 less the premium.", "Eserciti: compri a 100, vendi a 120, ti tieni €20 meno il premio.")},
            {at:"at €80", ok:"walk", col:pal.red,
             then:tr("Walk away. Nobody has to buy at 100 what costs 80, so the premium is lost in full.", "Te ne vai. Nessuno è obbligato a comprare a 100 quello che costa 80, quindi il premio è perso per intero.")},
          ].map(({at,ok,col,then})=>{
            const mine=exPick[at], settled=mine===ok
            return(
              <div key={at} style={{borderRadius:12,padding:"0.6rem 0.8rem",
                border:`1.5px solid ${settled?col:pal.bdr}`,
                background:settled?(dark?`${col}14`:`${col}09`)
                  :(dark?"rgba(255,255,255,0.03)":"rgba(0,0,0,0.02)")}}>
                <div style={{display:"flex",alignItems:"baseline",gap:"0.6rem",
                  marginBottom:settled?"0.3rem":"0.45rem"}}>
                  <span style={{fontFamily:"'DM Mono',monospace",fontWeight:800,color:pal.blueT,
                    flexShrink:0,minWidth:"4.4rem",fontSize:"1.2rem"}}>{at}</span>
                  <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
                    lineHeight:1.5}}>
                    {settled?then:tr("the year is up. Do you use your right to buy at €100?", "l'anno è finito. Usi il tuo diritto di comprare a €100?")}
                  </span>
                </div>
                {/* TWO DECISIONS, THE SAME TWO BUTTONS. The price is printed
                    at the head of each row, which is what makes the question
                    answerable at all; by tab alone both rows were "buy at
                    100, walk away" with no price attached. The row of
                    buttons takes the price as its name. */}
                {!settled&&<div role="group" aria-label={tr(`with the stock ${at}`, `con l'azione ${at}`)}
                  style={{display:"flex",gap:"0.4rem",flexWrap:"wrap"}}>
                  {[{k:"use",l:tr("Buy at 100", "Compra a 100")},{k:"walk",l:tr("Walk away", "Vattene")}].map(({k,l})=>{
                    const wrong=mine===k
                    return(
                      <motion.button key={k}
                        onClick={()=>{setExPick(r=>({...r,[at]:k}))
                          if(k===ok){pi.clearWrong()}else{pi.bumpWrong(tr("Compare the two prices. Would you pay €100 for something you could buy for €80 on the open market?", "Confronta i due prezzi. Pagheresti €100 per qualcosa che potresti comprare a €80 sul mercato?"))}
                        }}
                        animate={wrong?{x:[0,-6,6,-4,4,0]}:{x:0}}
                        transition={{x:{duration:0.4}}}
                        whileHover={{y:-1}} whileTap={{scale:0.96}}
                        style={{padding:"0.4rem 0.85rem",borderRadius:9,cursor:"pointer",
                          fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
                          border:`1.5px solid ${wrong?pal.red:pal.bdr}`,
                          background:wrong?(dark?`${pal.red}22`:`${pal.red}11`)
                            :(dark?"rgba(255,255,255,0.05)":"#fff"),
                          color:TXT(wrong?pal.red:pal.ink, dark)}}>{l}</motion.button>
                    )
                  })}
                </div>}
              </div>
            )
          })}
        </div>
        {/* Payoff diagram. */}
        <div style={{borderRadius:12,overflow:"hidden",border:`1.5px solid ${pal.bdr}`,
          background:dark?"#080c14":"#f8f9fc"}}>
          {/* The two lines above say what happens at 120 and at 80. The
              diagram says what happens everywhere else, and the shape is
              the whole idea of an option: flat and losing exactly the
              premium across the entire left half, then a hinge at the
              strike and a straight climb from there on. A hinge is not
              something a pair of examples can show. */}
          {/* THE SENTENCES CAME OUT OF THE DRAWING.
              This box is 420 units wide and gets about 254px on a phone, a
              scale of 0.60, so every label was printed at between 9.1 and
              10.0px: three-line captions inside the two bands, and an axis
              name across the top. Raising the numbers does not rescue them,
              because "the option expires unexercised" needs 220 units at a
              readable size and the band it sat in is 169 wide. So the
              drawing keeps the one word that names each band and the
              sentences moved out underneath it as text, where they are
              1.1rem and read like the sentences they are. The axis names
              went with them: a figure is allowed to say what its two
              directions mean in words. */}
          <svg ref={payRef} role="img" aria-label={tr("A payoff diagram with the share price along the bottom and your payoff up the side. Across the whole left half, below the strike, the payoff line lies flat along zero: the option expires worthless, and the premium paid is not shown on this axis. At the strike the line hinges upward and climbs in a straight slant, rising without limit after that.", "Un diagramma del profitto con il prezzo dell'azione in basso e il tuo profitto sul lato. In tutta la metà sinistra, sotto il prezzo di esercizio, la linea del profitto sta piatta sullo zero: l'opzione scade senza valore, e il premio pagato non è mostrato su questo asse. Al prezzo di esercizio la linea si piega verso l'alto e sale in obliquo, senza limite da lì in poi.")}
            viewBox="0 0 420 196" style={{width:"100%",display:"block"}}>

            {/* Grid. */}
            <line x1="60" y1="16" x2="60" y2="161"
              stroke={dark?"rgba(255,255,255,0.2)":"rgba(0,0,0,0.2)"} strokeWidth="1.5"/>
            <line x1="60" y1="161" x2="405" y2="161"
              stroke={dark?"rgba(255,255,255,0.2)":"rgba(0,0,0,0.2)"} strokeWidth="1.5"/>

            {/* Break-even zone, LEFT side. A payoff of zero is not a loss,
                and the axis is labelled "your payoff": the loss is the
                premium, which the two lines above already name. */}
            <rect x="61" y="17" width="169" height="143" fill={pal.red} opacity="0.06"/>
            <text x="145" y="100" textAnchor="middle" fontSize={figPx(12.6, payK, 16.5)}
              fontFamily="monospace" fill={TXT(pal.red, dark)} opacity="0.75"
              fontWeight="700">{tr(<>worthless</>, <>senza valore</>)}</text>

            {/* The band is labelled "pays off" and not "profit": the axis is
                the payoff and the premium is deliberately not on it, so with
                S = K = 100 at the slide's own defaults the holder is still
                down until €110.45, a quarter of the way into this band.
                Anchored near the top because the rising payoff line runs
                through the middle and would cross a centred label. */}
            <rect x="230" y="17" width="175" height="143" fill={pal.teal} opacity="0.06"/>
            <text x="310" y="38" textAnchor="middle" fontSize={figPx(12.6, payK, 16.5)}
              fontFamily="monospace" fill={TXT(pal.teal, dark)} opacity="0.75"
              fontWeight="700">{tr(<>pays off</>, <>rende</>)}</text>

            {/* Strike price vertical */}
            <line x1="230" y1="16" x2="230" y2="161"
              stroke={pal.blue} strokeWidth="2" strokeDasharray="6,4" opacity="0.7"/>
            <text x="230" y="180" textAnchor="middle" fontSize={figPx(12.6, payK, 16.5)}
              fontFamily="monospace" fill={TXT(pal.blue, dark)} fontWeight="700">K = €100</text>

            {/* Zero payoff line, flat, red. */}
            <line x1="61" y1="161" x2="230" y2="161"
              stroke={pal.red} strokeWidth="3" strokeLinecap="round"/>

            {/* Rising payoff line, teal. */}
            <line x1="230" y1="161" x2="400" y2="51"
              stroke={pal.teal} strokeWidth="3" strokeLinecap="round"/>

            {/* Shaded profit area */}
            <path d="M 230,161 L 400,51 L 400,161 Z" fill={pal.teal} opacity="0.12"/>

            {/* The two ends of the price axis. Anchored inside the frame so
                the wider type cannot hang off either edge. */}
            <text x="63" y="180" fontSize={figPx(11.8, payK, 15)} fontFamily="monospace"
              fill={dark?"rgba(255,255,255,0.5)":"rgba(0,0,0,0.45)"}>€60</text>
            <text x="403" y="180" textAnchor="end" fontSize={figPx(11.8, payK, 15)}
              fontFamily="monospace"
              fill={dark?"rgba(255,255,255,0.5)":"rgba(0,0,0,0.45)"}>€140</text>

          </svg>

          {/* What the two bands mean, in words, at a size that is read. */}
          <div style={{padding:"0.1rem 0.85rem 0.7rem",display:"flex",
            flexDirection:"column",gap:"0.35rem"}}>
            {/* THE BELOW/ABOVE SPLIT WAS ON THIS SLIDE FOUR TIMES: the two
                chips above the figure, the words inside the figure, two
                caption rows here, and the two columns underneath. The
                captions were the only one of the four that carried neither a
                number nor a reason, so they are gone and the colour key
                stays where the colours are, inside the drawing. */}
            {/* This names the two axes of the figure above it, so it is not
                a disabled control and has no business being dimmed twice:
                ink2 at 0.75 measured 3.95:1. The smaller size and the
                tracking already mark it as the quiet line. */}
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
              letterSpacing:"0.05em",color:pal.ink2,marginTop:"0.1rem"}}>{tr(<>
              across: the stock price at expiry · up: your payoff
            </>, <>in orizzontale: il prezzo dell'azione alla scadenza · in verticale: il tuo profitto</>)}</div>
          </div>
        </div>

        {/* Two-column explanation. A 140px floor still fits both columns
            side by side on a phone, which leaves each paragraph about three
            words a line and a tall empty block under the shorter one. The
            floor is wide enough now that the row wraps to one column below
            roughly 500px and each paragraph gets the full width. */}
        <div style={{display:"flex",gap:"0.4rem",flexWrap:"wrap"}}>
          <div style={{flex:1,minWidth:240,padding:"0.65rem 0.85rem",borderRadius:12,
            background:dark?`${pal.red}0e`:`${pal.red}08`,border:`1.5px solid ${pal.red}35`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700,
              color:pal.redT,marginBottom:"0.25rem"}}>{tr(<>Stock below €100</>, <>Azione sotto €100</>)}</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.72}}>{tr(<>
              You do not exercise the option. Why would you buy at €100 when the market price is lower?
              You walk away. Your only loss is the premium you paid upfront, nothing more.
            </>, <>Non eserciti l'opzione. Perché compreresti a €100 quando il prezzo di mercato è più basso? Te ne vai. La tua unica perdita è il premio che hai pagato all'inizio, niente di più.</>)}</div>
          </div>
          <div style={{flex:1,minWidth:240,padding:"0.65rem 0.85rem",borderRadius:12,
            background:dark?`${pal.teal}0e`:`${pal.teal}08`,border:`1.5px solid ${pal.teal}35`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700,
              color:pal.tealT,marginBottom:"0.25rem"}}>{tr(<>Stock above €100</>, <>Azione sopra €100</>)}</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.72}}>
              {/* The €120 line above nets the premium off and this card did
                  not, so the same trade paid two different amounts depending
                  on which card you read. Both net it off now. */}{tr(<>
              You exercise. You buy at €100, immediately sell at the market price.
              The difference is yours, less the premium: €30 at €130, €50 at €150, each one
              minus the fee you paid upfront.{" "}
              <strong style={{color:pal.goldT}}>No ceiling: the profit grows with the stock</strong>.
            </>, <>Eserciti. Compri a €100, rivendi subito al prezzo di mercato. La differenza è tua, meno il premio: €30 a €130, €50 a €150, ognuno meno il compenso pagato all'inizio. <strong style={{color:pal.goldT}}>Nessun tetto: il profitto cresce con l'azione</strong>.</>)}</div>
          </div>
        </div>
        <div style={{padding:"0.65rem 0.9rem",borderRadius:9,
          background:dark?`${pal.blue}0e`:`${pal.blue}07`,borderLeft:`3px solid ${pal.blue}`}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.82}}>{tr(<>
            This asymmetry (<strong style={{color:pal.redT}}>capped downside</strong>,{" "}
            <strong style={{color:pal.tealT}}>unlimited upside</strong>) is the entire
            point of an option. The premium is the price of that asymmetry,
            and that is the number Black, Scholes and Merton went after.
          </>, <>Questa asimmetria (<strong style={{color:pal.redT}}>perdita limitata</strong>, <strong style={{color:pal.tealT}}>guadagno illimitato</strong>) è tutto il senso di un'opzione. Il premio è il prezzo di quell'asimmetria, ed è il numero a cui hanno dato la caccia Black, Scholes e Merton.</>)}</div>
        </div>
      </>},
      // THE INSTRUMENT USED TO BE THE THIRD PANEL, behind seven hundred
      // words. A reader met what a call option is, then the whole of
      // Black-Scholes, N(d1), N(d2) and all, and only then found the five
      // sliders that make the price move. That is the formula before the
      // experience, which is the one order this project says it does not
      // use. The calculator is second now: what an option is, then play
      // with it until volatility visibly costs money, and the formula
      // after, as the account of what you just watched.
      {label:tr("Live calculator", "Calcolatore dal vivo"),
       teaser:tr("Move the stock price and watch the premium follow.", "Muovi il prezzo dell'azione e guarda il premio seguirlo."),content:<>

        {/* Context before controls */}
        {/* An instruction to change the inputs is one question plus a
            pill on the controls themselves, not two lines of prose. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:600,color:pal.ink,
          lineHeight:1.55,marginBottom:"0.5rem"}}>{tr(<>
          Which input moves the price most?
        </>, <>Quale dato muove di più il prezzo?</>)}</div>
        <DoPill dark={dark} color={pal.blue} cue="↓" center={false}>{tr(<>Change an input</>, <>Cambia un dato</>)}</DoPill>

        {/* Inputs, one per row, with a plain-language label. */}
        <div style={{display:"flex",flexDirection:"column",gap:"0.55rem",marginBottom:"0.8rem"}}>
          {[
            {label:tr("Stock price (S)", "Prezzo dell'azione (S)"),hint:tr("current market price of the stock", "prezzo di mercato attuale dell'azione"),
             col:pal.blue, val:S, set:setS, opts:[80,90,100,110,120], fmt:v=>`€${v}`},
            {label:tr("Strike price (K)", "Prezzo di esercizio (K)"),hint:tr("the price you have the right to buy at", "il prezzo a cui hai il diritto di comprare"),
             col:pal.gold, val:K, set:setK, opts:[80,90,100,110,120], fmt:v=>`€${v}`},
            {label:tr("Time to expiry (T)", "Tempo alla scadenza (T)"),hint:tr("how long until the option expires", "quanto manca alla scadenza dell'opzione"),
             col:pal.teal, val:T, set:setT, opts:[0.25,0.5,1,2], fmt:v=>v===0.25?"3 months":v===0.5?"6 months":v===1?"1 year":"2 years"},
            {label:tr("Volatility (σ)", "Volatilità (σ)"),hint:tr("how wildly the stock typically swings", "quanto oscilla di solito l'azione"),
             col:pal.red,  val:sigma, set:setSigma, opts:[0.10,0.20,0.30,0.50], fmt:v=>`${(v*100).toFixed(0)}%`},
            // The panel above names five inputs and says five numbers in, one
            // fair price out, so r is a live dial here rather than a constant
            // held by a setter nothing calls. Turning it is also the only way
            // to find out how little it matters next to sigma, and its legend
            // entry carries the same blue2 as the other rows rather than
            // being the one grey one.
            {label:tr("Risk-free rate (r)", "Tasso privo di rischio (r)"),hint:tr("what a government bond pays over the same period", "quanto paga un titolo di Stato nello stesso periodo"),
             col:pal.blue2, val:r, set:setR, opts:[0,0.02,0.05,0.08], fmt:v=>`${(v*100).toFixed(0)}%`},
          ].map(({label,hint,col,val,set,opts,fmt})=>(
            <div key={label} style={{borderRadius:12,overflow:"hidden",border:`1.5px solid ${col}35`}}>
              <div style={{padding:"0.45rem 0.85rem",
                background:dark?`${col}12`:`${col}08`,
                borderBottom:`1px solid ${col}25`}}>
                {/* The plain-language line under each dial is what tells
                    the reader what they are turning, so it is not the
                    smallest text in the calculator. */}
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",
                  fontWeight:700,color:TXT(col, dark)}}>{label}</div>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
                  color:pal.ink2,lineHeight:1.45}}>{hint}</div>
              </div>
              <div style={{padding:"0.5rem 0.85rem",background:dark?"rgba(0,0,0,0.15)":"#fff",
                display:"flex",gap:"0.35rem",flexWrap:"wrap"}}>
                {opts.map(o=>(
                  <motion.button key={o} whileHover={{scale:1.07,y:-1}} whileTap={{scale:0.93}}
                    onClick={()=>{setCalcTouched(true);set(o)}}
                    style={{padding:"0.45rem 0.85rem",borderRadius:6,
                      cursor:"pointer",fontFamily:"'DM Mono',monospace",
                      fontSize:"1.03rem",fontWeight:val===o?700:400,
                      // The selected chip is white on the dial's own hue, and
                      // on gold that measured 3.09:1. whiteOn walks the FILL
                      // down until the label clears the bar; the unselected
                      // chips and the dial's colour everywhere else are
                      // untouched.
                      background:val===o?(dark?col:whiteOn(col)):(dark?"rgba(255,255,255,0.07)":"rgba(0,0,0,0.05)"),
                      color:TXT(val===o?"#fff":pal.ink, dark),
                      border:`1.5px solid ${val===o?col:pal.bdr}`}}>
                    {fmt(o)}
                  </motion.button>
                ))}
              </div>
            </div>
          ))}
        </div>

        {/* Result */}
        <div style={{borderRadius:12,overflow:"hidden",border:`2px solid ${pal.blue}55`,
          marginBottom:"0.6rem"}}>
          <div style={{padding:"0.55rem 1rem",
            background:dark?"linear-gradient(135deg,#0c0e16,#101828)":"linear-gradient(135deg,#f0f4fc,#c8d8f4)",
            borderBottom:`1.5px solid ${pal.blue}28`,
            fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,color:pal.blueT}}>{tr(<>
            Black-Scholes fair price, call option
          </>, <>Prezzo equo Black-Scholes, opzione call</>)}</div>
          <div className="kaus-cardx" style={{padding:"0.9rem 1.1rem",
            background:dark?"#0e1018":"#fff",
            display:"flex",justifyContent:"space-between",alignItems:"center",gap:"1rem",flexWrap:"wrap"}}>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink2,lineHeight:1.7}}>{tr(<>
              The right to buy at <strong style={{color:pal.goldT}}>€{K}</strong> a stock
              trading at <strong style={{color:pal.blueT}}>€{S}</strong>,
              expiring in{" "}
              <strong style={{color:pal.tealT}}>{T===0.25?"3 months":T===0.5?"6 months":T===1?"1 year":"2 years"}</strong>,
              with <strong style={{color:pal.redT}}>{(sigma*100).toFixed(0)}% volatility</strong>{" "}
              while cash earns <strong style={{color:pal.blue2}}>{(r*100).toFixed(0)}%</strong>:
            </>, <>Il diritto di comprare a <strong style={{color:pal.goldT}}>€{K}</strong> un'azione quotata <strong style={{color:pal.blueT}}>€{S}</strong>, con scadenza tra <strong style={{color:pal.tealT}}>{T===0.25?"3 months":T===0.5?"6 months":T===1?"1 year":"2 years"}</strong>, con <strong style={{color:pal.redT}}>volatilità del {(sigma*100).toFixed(0)}%</strong> mentre la liquidità rende il <strong style={{color:pal.blue2}}>{(r*100).toFixed(0)}%</strong>:</>)}</div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"clamp(1.9rem,8vw,2.6rem)",fontWeight:800,
              color:pal.blueT,flexShrink:0}}>
              €{callPrice.toFixed(2)}
            </div>
          </div>
          {/* The formula lives here, under the price it produces,
              recomputing as the dials move: d1 and d2 shift, the two N()
              weights shift with them, and the euro figure above is
              visibly their difference. The slide deliberately withholds
              the formula earlier, and printing it once, dead, in the
              recap strip after the challenge makes the payoff arrive as
              reading material. Each symbol wears the colour its own dial
              wears. Same formula as the recap and the same numbers bsCall
              already computes. */}
          <div style={{padding:"0.8rem 1.1rem",background:dark?"rgba(0,0,0,0.2)":"#f7f9fd",
            borderTop:`1.5px solid ${pal.blue}28`}}>
            {/* MEASURED AT 320: this frame gives a formula 178px, and the
          longest one in the app, "n(n−1)···(n−k+1)", is 203 at 1.7rem, so
          it ran out through a frame with overflow hidden. The size
          follows the width and is back at 1.7rem by 315, so nothing but
          the narrowest phone sees a smaller one. */}
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"clamp(1.15rem,5.4vw,1.7rem)",fontWeight:800,
              color:pal.ink,lineHeight:1.4,marginBottom:"0.45rem"}}>
              C = <span style={{color:pal.blueT}}>S</span>·N(d₁) −{" "}
              <span style={{color:pal.goldT}}>K</span>·e<sup>−<span style={{color:pal.blue2}}>r</span><span style={{color:pal.tealT}}>T</span></sup>·N(d₂)
            </div>
            {(()=>{
              const d1=(Math.log(S/K)+(r+sigma**2/2)*T)/(sigma*Math.sqrt(T))
              const d2=d1-sigma*Math.sqrt(T)
              return <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",
                color:pal.ink2,lineHeight:1.75}}>
                d₁ = <strong style={{color:pal.blueT}}>{neg(d1.toFixed(3))}</strong>, so N(d₁) ={" "}
                <strong style={{color:pal.blueT}}>{normCDF(d1).toFixed(3)}</strong>{" · "}
                d₂ = <strong style={{color:pal.goldT}}>{neg(d2.toFixed(3))}</strong>, so N(d₂) ={" "}
                <strong style={{color:pal.goldT}}>{normCDF(d2).toFixed(3)}</strong>
              </div>
            })()}
            {/* WHERE THOSE TWO NUMBERS COME FROM, DRAWN. The bell curve is
                the one object on this slide that was described in words and
                never shown, on the half of the slide that carries no figure
                at all. The two scores cut it in the same order every time,
                because d₂ is d₁ minus σ√T and that is never negative, so the
                gold share is nested inside the blue one and the strip
                between them IS σ√T wide. Both cuts are live: turn any dial
                above and they slide. */}
            {(()=>{
              const d1=(Math.log(S/K)+(r+sigma**2/2)*T)/(sigma*Math.sqrt(T))
              const d2=d1-sigma*Math.sqrt(T)
              const W=360, H=136, base=H-30, top=16
              const LO=-3.2, HI=3.2
              const sx=v=>((Math.max(LO,Math.min(HI,v))-LO)/(HI-LO))*(W-28)+14
              const peak=1/Math.sqrt(2*Math.PI)
              const sy=v=>base-(v/peak)*(base-top)
              const phi=x=>Math.exp(-x*x/2)/Math.sqrt(2*Math.PI)
              const pts=[]
              for(let x=LO;x<=HI+1e-9;x+=0.08) pts.push(`${sx(x).toFixed(1)},${sy(phi(x)).toFixed(1)}`)
              const area=(a,b)=>{
                const lo=Math.max(LO,Math.min(a,b)), hi=Math.min(HI,Math.max(a,b))
                if(hi<=lo) return ""
                const seg=[`${sx(lo).toFixed(1)},${base}`]
                for(let x=lo;x<=hi+1e-9;x+=0.06) seg.push(`${sx(x).toFixed(1)},${sy(phi(x)).toFixed(1)}`)
                seg.push(`${sx(hi).toFixed(1)},${base}`)
                return seg.join(" ")
              }
              const fs=figPx(12.4, curveK, 15.5)
              // THE TWO CUTS SIT σ√T APART, which at the opening dials is 0.2 of
              // a score and about nine pixels of axis, so the two labels
              // printed on top of each other and read as one word. When they
              // are closer than the pair needs, each label steps aside from
              // the midpoint and a short leader says which cut it belongs to.
              const px1=sx(d1), px2=sx(d2), mid=(px1+px2)/2, tight=Math.abs(px1-px2)<30
              const lx=x=>!tight ? sx(x) : (x===d2 ? mid-15 : mid+15)
              const cut=(x,col,label)=>(<g key={label}>
                <line x1={sx(x)} y1={sy(phi(x))} x2={sx(x)} y2={base}
                  stroke={col} strokeWidth={2}/>
                <circle cx={sx(x)} cy={sy(phi(x))} r={3.4} fill={col}/>
                {tight && <line x1={sx(x)} y1={base} x2={lx(x)} y2={base+6}
                  stroke={col} strokeWidth={1.2} opacity={0.8}/>}
                <text x={lx(x)} y={base+17} textAnchor="middle" fontSize={fs}
                  fontFamily="'DM Mono',monospace" fontWeight="bold"
                  fill={TXT(col, dark)}>{label}</text>
              </g>)
              return <svg ref={curveRef} role="img" viewBox={`0 0 ${W} ${H}`}
                width="100%" style={{display:"block",maxWidth:400,margin:"0.6rem auto 0.1rem"}}
                aria-label={tr(`A bell curve with two cuts. The share of it to the left of d two is ${normCDF(d2).toFixed(3)}, and to the left of d one is ${normCDF(d1).toFixed(3)}. The strip between the two cuts is the part of the curve the hedge covers and the strike does not.`, `Una curva a campana con due tagli. La quota a sinistra di d due è ${normCDF(d2).toFixed(3).replace(".", ",")}, e a sinistra di d uno è ${normCDF(d1).toFixed(3).replace(".", ",")}. La striscia tra i due tagli è la parte della curva che la copertura copre e il prezzo di esercizio no.`)}>
                <polygon points={area(LO,d2)} fill={pal.gold} opacity={dark?0.34:0.26}/>
                <polygon points={area(d2,d1)} fill={pal.blue} opacity={dark?0.34:0.24}/>
                <polyline points={pts.join(" ")} fill="none" stroke={pal.ink2}
                  strokeWidth={1.8} strokeLinejoin="round"/>
                <line x1={14} y1={base} x2={W-14} y2={base} stroke={pal.ink2}
                  strokeWidth={1.4} opacity={0.6}/>
                {cut(d2, pal.gold, "d₂")}
                {cut(d1, pal.blue, "d₁")}
              </svg>
            })()}
            <div style={{display:"flex",flexWrap:"wrap",gap:"0.3rem 1rem",
              justifyContent:"center",marginBottom:"0.35rem"}}>
              {[[pal.gold, pal.goldT, "N(d₂)", tr("the chance the strike gets paid", "la probabilità che il prezzo di esercizio venga pagato")],
                [pal.blue, pal.blueT, "N(d₁)", tr("both shares together: the hedge", "le due quote insieme: la copertura")]].map(([c,ct,sym,says])=>(
                <span key={sym} style={{display:"inline-flex",alignItems:"baseline",gap:"0.4rem"}}>
                  <span style={{width:11,height:11,borderRadius:2,background:c,opacity:0.6,
                    transform:"translateY(1px)"}}/>
                  <b style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",color:ct}}>{sym}</b>
                  <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.12rem",color:pal.ink2}}>{says}</span>
                </span>
              ))}
            </div>
            {/* THREE THINGS IN THAT LINE HAD NO NAME. The five dials get a
                careful legend above and then C, N and the two d numbers
                arrive unannounced, so a reader is shown “d₁ = 0.350, so
                N(d₁) = 0.637” with no way to ask where either came from.
                The formulas for d₁ and d₂ are printed because they are the
                only place the five inputs are visibly doing the work. */}
            {/* THE SECOND GLOSSARY ON THIS SLIDE, AND IT WAS PROSE. The five
                dials already get a legend; then C, d₁, d₂ and N arrive in a
                76-word paragraph, so a reader who wanted to know what N does
                had to read about C and the two d formulas first to find out.
                Three rows, the symbol at the head of each, and the two
                formulas kept where they belong, under the symbols they
                define. */}
            <div style={{marginTop:"0.5rem",padding:"0.7rem 0.85rem",borderRadius:12,
              background:dark?"rgba(255,255,255,0.045)":"rgba(0,0,0,0.03)",
              fontSize:"1.2rem",color:pal.ink,lineHeight:1.6}}>
              {[["C",pal.blueT,<>{tr(<>the fair price of the call, the thing being computed.</>, <>il prezzo equo della call, la cosa che si sta calcolando.</>)}</>],
                ["d₁, d₂",pal.goldT,<>{tr(<>not new inputs. Two scores built from the five dials above:{" "}
                  <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",
                    color:pal.ink2}}>d₁ = [ln(S/K) + (r + σ²/2)T] / (σ√T)</span> and{" "}
                  <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",
                    color:pal.ink2}}>d₂ = d₁ − σ√T</span>.</>, <>non sono dati nuovi. Due punteggi costruiti con le cinque manopole qui sopra: <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",
                    color:pal.ink2}}>d₁ = [ln(S/K) + (r + σ²/2)T] / (σ√T)</span> e <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",
                    color:pal.ink2}}>d₂ = d₁ − σ√T</span>.</>)}</>],
                ["N(·)",pal.blueT,<>{tr(<>the bell curve read as a running total: the share of outcomes
                  that land below a score. Both readings are shaded underneath.</>, <>la curva a campana letta come totale progressivo: la quota di esiti che cadono sotto un punteggio. Entrambe le letture sono ombreggiate qui sotto.</>)}</>],
              ].map(([sym,col,body],i)=>(
                <div key={i} style={{display:"flex",gap:"0.75rem",alignItems:"baseline",
                  marginBottom:i<2?"0.5rem":0}}>
                  <b style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:800,
                    color:col,flexShrink:0,minWidth:"3.4rem"}}>{sym}</b>
                  <span style={{minWidth:0}}>{body}</span>
                </div>
              ))}
            </div>
            {/* THE FORMULA IS TWO TERMS SUBTRACTED, AND THE PARAGRAPH SAID SO
                IN 84 WORDS. The whole point of the line is that the two Ns
                are not the same kind of thing, which is impossible to see
                when both live inside the same block of prose. One row per
                term, each ending on what its N actually is, and the
                risk-neutral remark left to land on its own. */}
            <div style={{display:"flex",flexDirection:"column",gap:"0.45rem",marginTop:"0.55rem"}}>
              {[
                {term:<>S·N(d₁)</>, col:pal.blue, colT:pal.blueT,
                 what:tr("the stock you might end up holding", "l'azione che potresti finire per tenere"),
                 twist:<>{tr(<>N(d₁) is <strong style={{color:pal.blueT}}>not a probability</strong>.
                   It is the hedge ratio: how much stock the seller must hold right now
                   to stay level.</>, <>N(d₁) <strong style={{color:pal.blueT}}>non è una probabilità</strong>. È il rapporto di copertura: quanta azione il venditore deve tenere adesso per restare in pari.</>)}</>},
                {term:<>K·e<sup>−rT</sup>·N(d₂)</>, col:pal.gold, colT:pal.goldT,
                 what:tr("the discounted strike you might end up paying", "il prezzo di esercizio attualizzato che potresti finire per pagare"),
                 twist:<>{tr(<>N(d₂) <strong style={{color:pal.goldT}}>is</strong> a probability:
                   the chance you end up paying it.</>, <>N(d₂) <strong style={{color:pal.goldT}}>è</strong> una probabilità: la probabilità che tu finisca per pagarlo.</>)}</>},
              ].map(({term,col,colT,what,twist},i)=>(
                <div key={i} style={{borderRadius:12,padding:"0.6rem 0.8rem",minWidth:0,
                  background:dark?`${col}0d`:`${col}08`,border:`1px solid ${col}2e`,
                  borderLeft:`4px solid ${col}`}}>
                  <div style={{display:"flex",flexWrap:"wrap",alignItems:"baseline",
                    gap:"0.2rem 0.6rem",marginBottom:"0.25rem"}}>
                    <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",
                      fontWeight:800,color:colT,lineHeight:1.3}}>{term}</span>
                    <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
                      color:pal.ink,lineHeight:1.5}}>{what}</span>
                  </div>
                  <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
                    color:pal.ink2,lineHeight:1.65}}>{twist}</div>
                </div>
              ))}
            </div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
              lineHeight:1.7,marginTop:"0.55rem"}}>{tr(<>
              Both are read inside the risk-neutral world the hedge argument builds,
              which is why the stock’s own expected return never appears here and the
              price still comes out right. Turn any dial and both numbers move.
            </>, <>Entrambe si leggono dentro il mondo neutrale al rischio costruito dall'argomento della copertura, ed è per questo che il rendimento atteso dell'azione stessa qui non compare mai e il prezzo viene comunque giusto. Gira una manopola qualsiasi e si muovono entrambi i numeri.</>)}</div>
          </div>
        </div>

        {/* Three experiments to try */}
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,
          color:pal.ink2,textTransform:"uppercase",letterSpacing:"0.07em",marginBottom:"0.4rem"}}>{tr(<>
          Try these experiments:
        </>, <>Prova questi esperimenti:</>)}</div>
        <div style={{display:"flex",flexDirection:"column",gap:"0.35rem"}}>
          {/* These cards used to print the figures the dials produce, €6.80 to
              €21.79 and €1.86 and six cents, so the calculator above had
              nothing left to show. Each one now names the dial to turn and the
              thing to keep an eye on while it turns, and the euro figure is
              the calculator's to give. */}
          {[
            {icon:"📈", col:pal.red,
             action:tr("Raise σ from 10% to 50%", "Alza σ dal 10% al 50%"),
             result:tr("Watch how far the price travels on that one dial, and keep the distance in mind: the other three sweeps are measured against it.", "Guarda quanta strada fa il prezzo su quella sola manopola, e tieni a mente la distanza: le altre tre prove si misurano contro di essa.")},
            {icon:"⏳", col:pal.teal,
             action:tr("Change T from 3 months to 2 years", "Cambia T da 3 mesi a 2 anni"),
             result:tr("It climbs, and the climb flattens: doubling the time left does not double the price. Try three months to six, then a year to two, and compare the two jumps.", "Sale, e la salita si appiattisce: raddoppiare il tempo rimasto non raddoppia il prezzo. Prova da tre mesi a sei, poi da un anno a due, e confronta i due salti.")},
            {icon:"📉", col:pal.gold,
             action:tr("Set S = €80 with K = €100", "Metti S = €80 con K = €100"),
             result:tr("Then pull T back from a year to three months and watch what is left. Far below strike the option is nearly worthless, and the little that remains is the chance of a twenty-euro climb before expiry, which is exactly what shortening the time takes away.", "Poi riporta T da un anno a tre mesi e guarda che cosa resta. Molto sotto il prezzo di esercizio l'opzione non vale quasi niente, e quel poco che resta è la probabilità di una salita di venti euro prima della scadenza, che è esattamente quello che accorciare il tempo porta via.")},
            {icon:"🏦", col:pal.blue2,
             action:tr("Now sweep r from 0% to 8%, everything else untouched", "Ora fai scorrere r dallo 0% all'8%, lasciando tutto il resto com'è"),
             result:tr("The price climbs, but hold the size of that climb against what the σ and the T sweeps did to the same figure. Of the five inputs r is the feeblest, which is why professional arguments about an option’s price are usually arguments about volatility.", "Il prezzo sale, ma confronta l'ampiezza di quella salita con quello che le prove su σ e su T hanno fatto alla stessa cifra. Dei cinque dati r è il più debole, ed è per questo che le discussioni professionali sul prezzo di un'opzione di solito sono discussioni sulla volatilità.")},
          ].map(({icon,col,action,result})=>(
            <div key={action} style={{display:"flex",gap:"0.75rem",alignItems:"flex-start",
              padding:"0.6rem 0.85rem",borderRadius:12,
              background:dark?`${col}0c`:`${col}08`,border:`1.5px solid ${col}30`}}>
              <span style={{fontSize:"1.3rem",flexShrink:0}}>{icon}</span>
              <div>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",
                  fontWeight:700,color:TXT(col, dark),marginBottom:"0.18rem"}}>{action}</div>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
                  color:pal.ink,lineHeight:1.7}}>{result}</div>
              </div>
            </div>
          ))}
        </div>

      </>},
      {label:tr("How Black-Scholes prices it", "Come Black-Scholes le dà un prezzo"),
       teaser:tr("The five inputs, and the one everybody expects to be in there and is not.", "I cinque dati, e quello che tutti si aspettano di trovarci e che non c'è."),content:<>

        {/* The problem first */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.92,marginBottom:"0.6rem"}}>{tr(<>
          Before 1973 options were priced by feel. The three of them asked one question
          instead: <strong style={{color:pal.blueT}}>what if a portfolio could be built that copies the option’s payoff exactly?</strong>{" "}
          Then the option has to cost what that portfolio costs to build, or somebody pockets
          the difference risk-free.
        </>, <>Prima del 1973 le opzioni si prezzavano a sensazione. I tre si fecero invece una domanda: <strong style={{color:pal.blueT}}>e se si potesse costruire un portafoglio che copia esattamente il profitto dell'opzione?</strong> Allora l'opzione deve costare quanto costa costruire quel portafoglio, oppure qualcuno intasca la differenza senza rischio.</>)}</div>

        {/* The key insight */}
        <div style={{padding:"0.7rem 0.9rem",borderRadius:12,marginBottom:"0.6rem",
          background:dark?`${pal.gold}0e`:`${pal.gold}08`,borderLeft:`3px solid ${pal.gold}`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,
            color:pal.goldT,marginBottom:"0.3rem"}}>{tr(<>The key insight</>, <>L'intuizione chiave</>)}</div>
          {/* THREE IDEALISATIONS, NAMED AS THREE. The paragraph said "every
              one of those three is false" with the three buried in a
              subordinate clause, so the reader had to go back and count
              them. They are the honest limits of the most famous formula in
              finance and they deserve to be seen. */}
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.7}}>{tr(<>
            Every second, as the stock price moves, you adjust how much stock you hold, just
            enough to stay perfectly hedged against the option. Inside the model that leaves no
            risk at all, and the model is assuming three things:
          </>, <>Ogni secondo, mentre il prezzo dell'azione si muove, aggiusti quanta azione tieni, quel tanto che basta per restare perfettamente coperto rispetto all'opzione. Dentro il modello questo non lascia nessun rischio, e il modello assume tre cose:</>)}</div>
          <div style={{display:"flex",flexWrap:"wrap",gap:"0.4rem",margin:"0.55rem 0"}}>
            {[tr("the rebalancing never stops", "il ribilanciamento non si ferma mai"),tr("there are no trading costs", "non ci sono costi di transazione"),tr("the price never jumps", "il prezzo non salta mai")].map(t=>(
              <span key={t} style={{display:"inline-block",borderRadius:999,
                padding:"0.28rem 0.75rem",fontSize:"1.03rem",color:pal.ink,
                border:`1.5px solid ${pal.red}55`,
                background:dark?"rgba(200,56,32,0.12)":"rgba(200,56,32,0.08)"}}>{t}</span>
            ))}
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.7}}>{tr(<>
            All three are false in a real market, which is why the formula tells you what to
            charge and never what will happen.{" "}
            <strong style={{color:pal.blueT}}>A portfolio with no risk must earn exactly the risk-free rate</strong>,
            and that one constraint pins the option price down to a single number.
          </>, <>Tutte e tre sono false in un mercato vero, ed è per questo che la formula ti dice quanto far pagare e mai che cosa succederà. <strong style={{color:pal.blueT}}>Un portafoglio senza rischio deve rendere esattamente il tasso privo di rischio</strong>, e quel solo vincolo inchioda il prezzo dell'opzione a un unico numero.</>)}</div>
        </div>

        {/* What the formula outputs, not the formula itself. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.92,marginBottom:"0.6rem"}}>{tr(<>
          What comes out of that constraint is a formula taking five inputs, named one by one
          below, that returns the only price at which nobody can make a guaranteed profit.{" "}
          <strong style={{color:pal.goldT}}>Five numbers in. One fair price out</strong>.
        </>, <>Da quel vincolo esce una formula con cinque dati, elencati uno per uno qui sotto, che restituisce l'unico prezzo al quale nessuno può fare un profitto garantito. <strong style={{color:pal.goldT}}>Entrano cinque numeri. Esce un prezzo equo</strong>.</>)}</div>

        {/* The five inputs, visual rather than formula-first. */}
        <div style={{display:"flex",flexDirection:"column",gap:"0.35rem",marginBottom:"0.6rem"}}>
          {[
            {sym:"S", col:pal.blue,  name:tr("Current stock price", "Prezzo attuale dell'azione"),
             why:tr("the higher the stock already is relative to the strike, the more valuable the call", "più l'azione è già alta rispetto al prezzo di esercizio, più vale la call")},
            {sym:"K", col:pal.gold,  name:tr("Strike price", "Prezzo di esercizio"),
             why:tr("the price you have the right to buy at, and the place the payoff diagram above bends", "il prezzo a cui hai il diritto di comprare, e il punto in cui si piega il diagramma del profitto qui sopra")},
            {sym:"T", col:pal.teal,  name:tr("Time to expiry", "Tempo alla scadenza"),
             why:tr("more time = more chances for the stock to rise = more valuable option", "più tempo = più occasioni per l'azione di salire = opzione che vale di più")},
            {sym:"r", col:pal.blue2,  name:tr("Risk-free rate", "Tasso privo di rischio"),
             why:tr("the strike is paid in the future, so it is the discounted strike you are really handing over", "il prezzo di esercizio si paga in futuro, quindi quello che consegni davvero è il prezzo di esercizio attualizzato")},
            {sym:"σ", col:pal.red,   name:tr("Volatility", "Volatilità"),
             why:tr("how wildly the stock swings between now and expiry: a wilder stock has more chance of a big move, so options on it are worth more", "quanto oscilla selvaggiamente l'azione da adesso alla scadenza: un'azione più selvaggia ha più probabilità di un grosso movimento, quindi le opzioni su di essa valgono di più")},
          ].map(({sym,col,name,why})=>(
            <div key={sym} style={{display:"flex",gap:"0.85rem",alignItems:"flex-start",
              padding:"0.55rem 0.85rem",borderRadius:9,
              background:dark?`${col}0d`:`${col}08`,border:`1px solid ${col}28`}}>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",
                fontWeight:700,color:TXT(col, dark),width:24,flexShrink:0,lineHeight:1.1}}>{sym}</span>
              <div>
                {/* Each of the five inputs is named once on this slide,
                    so the name does not sit at 0.95rem. */}
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",
                  fontWeight:700,color:pal.ink,marginBottom:"0.15rem"}}>{name}</div>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
                  color:pal.ink2,lineHeight:1.7}}>{why}</div>
              </div>
            </div>
          ))}
        </div>

        {/* THE ONE UNSOLVABLE PROBLEM. The paragraph ran 83 words and held
            two separate moves inside it: the fifth input cannot be looked
            up, and the whole industry that grew out of running the formula
            the other way. Forwards and backwards are a pair, so they are
            shown as a pair, and the last line lands on what the answer
            actually means rather than on how famous it is. */}
        <div style={{padding:"0.7rem 0.9rem",borderRadius:12,
          background:dark?`${pal.red}0e`:`${pal.red}08`,borderLeft:`3px solid ${pal.red}`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,
            color:pal.redT,marginBottom:"0.3rem"}}>{tr(<>The one problem</>, <>L'unico problema</>)}</div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.82}}>{tr(<>
            Four of the five inputs you can look up this morning. The fifth,{" "}
            <strong style={{color:pal.redT}}>σ, next year’s volatility,</strong> has not
            happened yet, so every honest price on earth starts with a guess at it.
          </>, <>Quattro dei cinque dati li puoi cercare stamattina. Il quinto, <strong style={{color:pal.redT}}>σ, la volatilità dell'anno prossimo,</strong> non è ancora successo, quindi ogni prezzo onesto sulla terra comincia con una stima di esso.</>)}</div>
          <div style={{display:"grid",gap:"0.5rem",margin:"0.7rem 0 0.65rem",
            gridTemplateColumns:"repeat(auto-fit, minmax(min(230px, 100%), 1fr))"}}>
            {[
              {dir:tr("Forwards", "In avanti"),col:pal.blue,colT:pal.blueT,
               from:tr("the σ you guess", "la σ che stimi"), to:tr("the price", "il prezzo"),
               note:tr("what the formula was written to do", "quello per cui è stata scritta la formula")},
              {dir:tr("Backwards", "All'indietro"),col:pal.red,colT:pal.redT,
               from:tr("the price you see", "il prezzo che vedi"), to:tr("the σ", "la σ"),
               note:tr("what every options desk does instead", "quello che fa invece ogni desk di opzioni")},
            ].map(({dir,col,colT,from,to,note})=>(
              <div key={dir} style={{borderRadius:12,padding:"0.6rem 0.8rem",minWidth:0,
                background:pal.card,border:`1.5px solid ${col}40`,borderLeft:`4px solid ${col}`}}>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
                  letterSpacing:"0.1em",textTransform:"uppercase",color:colT,
                  marginBottom:"0.28rem"}}>{dir}</div>
                {/* The in and the out are stacked rather than joined by an
                    arrow on one line: at phone width that line wrapped and
                    left the output stranded on its own. */}
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,
                  color:pal.ink,lineHeight:1.5,overflowWrap:"anywhere"}}>{from}</div>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,
                  color:colT,lineHeight:1.5,marginBottom:"0.22rem",
                  overflowWrap:"anywhere"}}>↓ {to}</div>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.12rem",
                  color:pal.ink2,lineHeight:1.6}}>{note}</div>
              </div>
            ))}
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.82}}>{tr(<>
            The number that comes back has a name:{" "}
            <strong style={{color:pal.redT}}>implied volatility</strong>. It is not a
            forecast of what the stock will do. It is a reading of how much the
            market is braced for.
          </>, <>Il numero che torna indietro ha un nome: <strong style={{color:pal.redT}}>volatilità implicita</strong>. Non è una previsione di che cosa farà l'azione. È una lettura di quanto il mercato si sta preparando al peggio.</>)}</div>
        </div>

      </>},
    // NOT ALL THREE OPEN, AND NOT A LOCKED CHAIN EITHER. This was a
    // sequential accordion where only the next panel could be opened, so a
    // reader who tapped nothing saw two paragraphs and three locked rows;
    // that was fixed by rendering all three in full, which left the slide
    // arriving with thirteen hundred painted words, the single heaviest
    // page in the project. Simone, on the quadratic playground: "non si può
    // fare che non ho ancora toccato il playground grafico e già sotto ho
    // tantissime scritte". So the first panel, the one with the two
    // exercise decisions in it, is open on arrival, and the other two are
    // their own headed rows that open in place, in any order, and never
    // close again. A table of contents that is also the way in.
    ].map(({label,content,teaser},i)=>{
      const earned = i===0 ? true
        : i===1 ? Object.keys(exPick).length>=2
        : calcTouched
      const done=earned
      return<div key={i} style={{marginBottom:"0.5rem"}}>
        {done&&<motion.div initial={{opacity:0}} animate={{opacity:1}}
          style={{borderRadius:12,overflow:"hidden",border:`1.5px solid ${pal.blue}40`}}>
          <div style={{padding:"0.5rem 0.9rem",
            background:dark?`${pal.blue}10`:`${pal.blue}07`,
            borderBottom:`1px solid ${pal.blue}25`,
            display:"flex",gap:"0.6rem",alignItems:"center"}}>
            <div style={{width:20,height:20,borderRadius:"50%",background:pal.blueF,
              display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0}}>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,color:"#fff"}}>{i+1}</span>
            </div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:700,color:pal.blueT}}>{label}</div>
          </div>
          <div style={{padding:"0.85rem 1rem",background:dark?"rgba(0,0,0,0.12)":"#fff"}}>{content}</div>
        </motion.div>}
        {/* TWO LINES FOR ONE LOCKED PANEL: a title announcing that
            something opens next, and under it the sentence saying what
            opens it. The second line says both, so the first was the
            announcement of an announcement. */}
        {!earned&&<div style={{textAlign:"center",padding:"0.85rem 1rem",borderRadius:12,
          background:dark?`${pal.blue}10`:`${pal.blue}08`,border:`2px dashed ${pal.blue}77`}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:700,
            color:pal.ink,lineHeight:1.55}}>
            {i===1
              ? tr("Call the two cases above, at €120 and at €80, and the calculator opens here.", "Rispondi sui due casi qui sopra, a €120 e a €80, e il calcolatore si apre qui.")
              : tr("Move one input in the calculator and the pricing panel opens here.", "Muovi un dato nel calcolatore e il pannello del prezzo si apre qui.")}
          </div>
        </div>}
      </div>
    })}

    {/* This is the conceptual heart of the whole options slide, so the
        prompt names the asymmetry it turns on rather than asking a bare
        "why". */}
    <MCQ dark={dark} topic={tr("Why volatility has a price", "Perché la volatilità ha un prezzo")}
      // The bridge opened by saying what the question's own hero line says
      // one line below it, so the reader met the same sentence twice in a
      // row. A bridge points at where the answer lives; it does not restate
      // the question.
      accent={pal.blue} flavour="trap"
      coachTip={tr("The expected return is nowhere in the formula. That still surprises people who have used it for years.", "Il rendimento atteso non compare da nessuna parte nella formula. Sorprende ancora persone che la usano da anni.")}
      q={<>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.85rem",fontWeight:800,
          color:pal.blueT,lineHeight:1.25,marginBottom:"0.4rem"}}>{tr(<>σ ↑ &nbsp;⟹&nbsp; call price ↑</>, <>σ ↑  ⟹  prezzo della call ↑</>)}</div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,
          color:pal.ink,lineHeight:1.5}}>{tr(<>
          A wilder stock makes the option <b style={{color:pal.blueT}}>more</b> expensive, not
          riskier to own. Why?
        </>, <>Un'azione più selvaggia rende l'opzione <b style={{color:pal.blueT}}>più</b> cara, non più rischiosa da possedere. Perché?</>)}</div>
      </>}
      /* The correct option is the same shape as the other two. Running to
         two clauses and carrying the whole argument, including the words
         "capped at zero" the payoff diagram has just made the reader's
         own, gives it away; the three-step argument is the ExSteps below. */
      options={[
        tr("Higher σ widens the range of endings, and only the upside half of that range pays.", "Una σ più alta allarga la gamma degli esiti finali, e paga solo la metà al rialzo di quella gamma."),
        tr("Higher σ increases the expected return of the stock, which directly raises the option value.", "Una σ più alta aumenta il rendimento atteso dell'azione, il che alza direttamente il valore dell'opzione."),
        tr("Higher σ reduces the discount factor, making the strike price cheaper in present value.", "Una σ più alta riduce il fattore di sconto, rendendo il prezzo di esercizio più economico in valore attuale."),
      ]}
      wrongNotes={[
        null,
        tr("Volatility is spread, not drift. Black-Scholes prices the option without using the stock’s expected return anywhere in it.", "La volatilità è dispersione, non deriva. Black-Scholes dà un prezzo all'opzione senza usare da nessuna parte il rendimento atteso dell'azione."),
        tr("The discount factor is built out of the risk-free rate and the time to expiry, and σ is nowhere inside it.", "Il fattore di sconto è fatto con il tasso privo di rischio e il tempo alla scadenza, e σ lì dentro non c'è."),
      ]}
      correct={0}
      explanation={<>
        <ExSteps dark={dark} accent={pal.blue} steps={[
          <>{tr(<>The payoff is <strong>bent</strong>: flat at zero below the strike, rising in a straight line above it.</>, <>Il profitto è <strong>piegato</strong>: piatto sullo zero sotto il prezzo di esercizio, in salita lineare sopra.</>)}</>,
          <>{tr(<>Widen the spread of outcomes and the upside reaches further into territory that pays more and more.</>, <>Allarga la dispersione degli esiti e il rialzo arriva più lontano, in un territorio che paga sempre di più.</>)}</>,
          <>{tr(<>The same widening on the downside reaches into territory that pays exactly the same nothing it already paid, so extra spread buys upside and costs no extra downside. The option is worth more.</>, <>Lo stesso allargamento al ribasso arriva in un territorio che paga esattamente lo stesso niente che pagava già, quindi la dispersione in più compra rialzo e non costa ribasso in più. L'opzione vale di più.</>)}</>,
        ]}/>
        <ExNote dark={dark} accent={pal.gold} label={tr("Why the expected-return answer fails for a subtle reason", "Perché la risposta sul rendimento atteso fallisce per una ragione sottile")}>{tr(<>
          It names a real effect on the STOCK, but Black-Scholes prices by no-arbitrage rather than by expected return, so the stock’s drift never enters the formula at all.
        </>, <>Nomina un effetto reale sull'AZIONE, ma Black-Scholes dà il prezzo per assenza di arbitraggio e non per rendimento atteso, quindi la deriva dell'azione non entra mai nella formula.</>)}</ExNote>
      </>}
      takeaway={tr("Volatility only has a price because the payoff is asymmetric. Give a holder something with a floor under it and uncertainty stops being a cost and becomes an asset, which is the idea behind every option, insurance contract and limited-liability company.", "La volatilità ha un prezzo solo perché il profitto è asimmetrico. Dai a qualcuno qualcosa con un pavimento sotto e l'incertezza smette di essere un costo e diventa un bene, che è l'idea dietro ogni opzione, ogni contratto di assicurazione e ogni società a responsabilità limitata.")}
      hint={tr("Picture the payoff line, not the formula: flat at zero below the strike, rising steadily above it. Now widen the range of possible endings and ask what the extra width is worth on each side of that bend. The two sides do not give the same answer.", "Immagina la linea del profitto, non la formula: piatta sullo zero sotto il prezzo di esercizio, in salita costante sopra. Ora allarga la gamma dei possibili esiti e chiediti quanto vale la larghezza in più da ciascun lato di quella piega. I due lati non danno la stessa risposta.")}
      onAnswer={v=>{if(v){pi.clearWrong();setAns(true)}else{pi.bumpWrong(tr("Strike at 100: ask what the call pays if the stock lands at 60, then at 40. Nothing, both times, and that is the half of the widening you are not charged for.", "Prezzo di esercizio a 100: chiediti quanto paga la call se l'azione finisce a 60, poi a 40. Niente, tutte e due le volte, ed è la metà dell'allargamento che non ti fanno pagare."))}}}
    />

    {ans&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(26,74,158,0.1)":"rgba(26,74,158,0.11)",
        border:`1.5px solid ${pal.blue}`,fontFamily:"'Fraunces',serif",
        fontSize:"1.2rem",color:pal.ink,lineHeight:1.85}}>{tr(<>
        C = S·N(d₁) − K·e<sup>−rT</sup>·N(d₂). Options are priced by no-arbitrage, not expectation.{" "}
        <strong style={{color:pal.goldT}}>Higher σ raises option value because of asymmetric payoffs</strong>: upside unlimited, downside capped.
      </>, <>C = S·N(d₁) − K·e<sup>−rT</sup>·N(d₂). Le opzioni si prezzano per assenza di arbitraggio, non per aspettativa. <strong style={{color:pal.goldT}}>Una σ più alta alza il valore dell'opzione a causa del profitto asimmetrico</strong>: rialzo illimitato, ribasso limitato.</>)}</div>
      <Badge dark={dark} label={tr("options · Black-Scholes · call price · implied volatility · no-arbitrage", "opzioni · Black-Scholes · prezzo della call · volatilità implicita · assenza di arbitraggio")}/>
      <SlideVerdict dark={dark}/>
      <Next dark={dark} onClick={next} label={tr("How the arithmetic catches a fraud →", "Come l'aritmetica smaschera una frode →")}/>
    </motion.div>}
  </>
}

//  S9: Mathematical Scams 
function QF_S9({next,dark}){
  const pal=P(dark)
  const[revealed,setRevealed]=useState({})
  const[ponziY,setPonziY]=useState(1)
  const[ans,setAns]=useState(null)
  const ok=ans
  // The Ponzi commitment: the guess is taken before the dial appears.
  const[ponziGuess,setPonziGuess]=useState(null)
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",9000)},[])

  function ponzi(y){let inv=100;for(let i=1;i<y;i++)inv+=Math.ceil(inv*0.20);return inv}
  // The yardstick the count is measured against, so the number on screen
  // means something without the reader having to hold a population figure in
  // their head. Figures are order-of-magnitude and labelled as such.
  const YARDSTICKS=[
    {n:1500,        label:tr("a village", "un villaggio")},
    {n:60000,       label:tr("a small town", "una piccola città")},
    {n:2800000,     label:tr("the city of Rome", "la città di Roma")},
    {n:59000000,    label:tr("the population of Italy", "la popolazione dell'Italia")},
    {n:450000000,   label:tr("the European Union", "l'Unione europea")},
    {n:6000000000,  label:tr("every adult alive on Earth", "ogni adulto vivo sulla Terra")},
  ]
  function yardstick(n){
    const hit=YARDSTICKS.filter(y=>n>=y.n).pop()
    return hit?tr(`already more people than ${hit.label}`, `già più persone di ${hit.label}`):tr(`still smaller than ${YARDSTICKS[0].label}`, `ancora meno di ${YARDSTICKS[0].label}`)
  }
  // A count in the billions printed to the last digit is false precision
  // about a model, and unreadable at phone width. Exact while a crowd is
  // still countable, rounded once it stops being one.
  function crowd(n){
    if(n>=1e9)return tr(`${(n/1e9).toFixed(1)} billion`, `${(n/1e9).toFixed(1).replace(".", ",")} miliardi`)
    if(n>=1e6)return tr(`${(n/1e6).toFixed(1)} million`, `${(n/1e6).toFixed(1).replace(".", ",")} milioni`)
    return n.toLocaleString(isIt()?"it-IT":"en-GB")
  }


  // Pi watched this question in silence before. A miss now brings a real
  // hand on the first attempt, because a second blind guess teaches nothing.
  const pi = useCoachCompanion({ dark, wrongThreshold: 1 })

  return<>
    <CoachTakeover {...pi.takeoverProps}/>
    <SlideIntro dark={dark} beats={[
      {mood:"challenge",eyebrow:"Coach Pi",
       text:tr("Everything you just learned doubles as a lie detector: three scams, one calculation each.", "Tutto quello che hai appena imparato funziona anche come macchina della verità: tre truffe, un calcolo ciascuna.")},
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}}>
      <SlideEyebrow dark={dark} accent={pal.blue} eyebrow={tr("Mathematical Scams", "Truffe matematiche")}>{tr(<>
        A great many financial frauds<br/>
        <span style={{color:pal.redT}}>come apart under a single calculation.</span></>, <>Moltissime frodi finanziarie<br/><span style={{color:pal.redT}}>cadono a pezzi con un solo calcolo.</span></>)}
      </SlideEyebrow>
      {/* The story leads, the tell, the one thing worth remembering, is
          set apart at heading size in the red this slide uses for fraud,
          and the filter claim keeps its own line, rather than the tell
          sitting buried in the middle of five flat lines. */}
      {/* THE THREAD: a quiet hand-off from the slide before, kept out of the
          paragraph below so neither of them reads as a wall. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.24rem,4vw,1.34rem)",
        fontWeight:500,color:pal.ink,lineHeight:1.6,
        marginTop:"0.75rem",marginBottom:"1rem",
        padding:"0.85rem 1rem",borderRadius:14,
        borderLeft:`5px solid ${pal.sand}`,
        background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>{tr(<>
        Every slide in this chapter put an honest price on something. Run the same arithmetic backwards and it is <b style={{color:pal.sandT,fontWeight:800}}>the quickest way to catch somebody who did not</b>.
      </>, <>Ogni slide di questo capitolo ha messo un prezzo onesto su qualcosa. Fai girare la stessa aritmetica al contrario ed è <b style={{color:pal.sandT,fontWeight:800}}>il modo più rapido per beccare qualcuno che non l'ha fatto</b>.</>)}</div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
        lineHeight:1.8,marginBottom:"0.55rem"}}>{tr(<>
        Bernie Madoff’s fund reported $65 billion that was not there. The arithmetic was caught
        early: <strong style={{color:pal.redT}}>a quant ran his numbers through a simple model, saw
        something impossible, and took it to the regulator in 1999</strong>. Nothing happened, for
        nine more years. What ended it was not the proof but the 2008 crash, when more investors
        asked for their money back than new ones were putting in.
      </>, <>Il fondo di Bernie Madoff dichiarava 65 miliardi di dollari che non c'erano. L'aritmetica l'aveva beccato presto: <strong style={{color:pal.redT}}>un analista quantitativo fece passare i suoi numeri in un modello semplice, vide qualcosa di impossibile, e lo portò all'autorità di vigilanza nel 1999</strong>. Non successe niente, per altri nove anni. A chiudere la faccenda non fu la prova ma il crollo del 2008, quando più investitori chiesero indietro i loro soldi di quanti nuovi ne stessero versando.</>)}</div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:700,color:pal.ink,
        lineHeight:1.45,marginBottom:"0.55rem",padding:"0.7rem 0.95rem",borderRadius:12,
        background:dark?`${pal.red}12`:`${pal.red}08`,borderLeft:`4px solid ${pal.red}`}}>{tr(<>
        Real returns are volatile. Madoff’s never were, and{" "}
        <span style={{color:pal.redT}}>a line that smooth is a line somebody drew.</span></>, <>I rendimenti veri sono volatili. Quelli di Madoff non lo furono mai, e <span style={{color:pal.redT}}>una linea così liscia è una linea che qualcuno ha disegnato.</span></>)}
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
        lineHeight:1.8,marginBottom:"1.1rem"}}>
        {/* The opening line already says the chapter doubles as a filter,
            and this said it again before the caveat that is actually
            worth the room. */}{tr(<>
        Each of the three below fails a test you can now run yourself. None of them catches a
        fraud that invents its numbers outright, as Enron and Wirecard did:{" "}
        <strong style={{color:pal.blueT}}>what they catch is the pitch</strong>.
      </>, <>Ognuna delle tre qui sotto non supera una prova che ora sai fare da solo. Nessuna di loro becca una frode che si inventa i numeri di sana pianta, come fecero Enron e Wirecard: <strong style={{color:pal.blueT}}>quello che beccano è la proposta</strong>.</>)}</div>
    </motion.div>

    {/* A route: the way on names where it goes, one beat fills the
        screen, and nothing waits below the fold. */}
    <Path stack dark={dark} col={pal.red} beats={[
      {node:<>
    {/* CARD 1: Ponzi. */}
    <motion.div layout style={{borderRadius:16,overflow:"hidden",marginBottom:"0.65rem",
      border:`2px solid ${revealed.ponzi?pal.red+"70":pal.red+"30"}`,transition:"border 0.4s"}}>
      <div className="kaus-cardx" style={{padding:"0.9rem 1.1rem",
        background:dark?"linear-gradient(135deg,#1a0604,#2a0a08)":"linear-gradient(135deg,#fff4f2,#ffe0da)"}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,
          color:pal.redT,textTransform:"uppercase",letterSpacing:"0.1em",marginBottom:"0.4rem"}}>{tr(<>
          Scam 1
        </>, <>Truffa 1</>)}</div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,
          color:pal.ink,marginBottom:"0.6rem"}}>{tr(<>The Ponzi Scheme</>, <>Lo schema Ponzi</>)}</div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.88}}>{tr(<>
          The pitch: “Guaranteed 20% per year.” And it works, at first: the returns are
          real, they just come out of the new investors’ money rather than out of any
          investment. While new money arrives the scheme holds. The moment it slows it does
          not risk collapse, it <em>has</em> to collapse.
        </>, <>La proposta: "Il 20% all'anno garantito." E funziona, all'inizio: i rendimenti sono veri, solo che vengono dai soldi dei nuovi investitori invece che da un investimento. Finché arrivano soldi nuovi lo schema regge. Nel momento in cui rallenta non rischia di crollare, <em>deve</em> crollare.</>)}</div>
      </div>

      {/* Built around what the reader can actually be wrong about. The
          dial reaches a century, each count is measured against a
          population the reader knows, and nothing is revealed until a
          commitment is taken: the guess comes first, the instrument
          second. The naive answer, about 20 years, is the claim worth
          overturning.

          100 investors growing at 20% a year are 360 by year 8 and 3,200
          by year 20, so a dial stopping at 8 cannot support a verdict
          calling 360 people impossible to sustain, nor a reveal claiming
          more investors than there are people on Earth. The population
          bound is not reached until roughly year 100. */}
      <div className="kaus-cardx" style={{padding:"0.85rem 1.1rem",
        background:dark?"rgba(192,64,48,0.11)":"rgba(192,64,48,0.04)",
        borderTop:`1px solid rgba(192,64,48,0.18)`,
        borderBottom:revealed.ponzi?`1px solid rgba(192,64,48,0.18)`:"none"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
          lineHeight:1.75,marginBottom:"0.65rem"}}>{tr(<>
          Start with 100 investors. To keep paying 20%, the scheme must recruit
          20% more people every year, for ever.
        </>, <>Parti con 100 investitori. Per continuare a pagare il 20%, lo schema deve reclutare il 20% di persone in più ogni anno, per sempre.</>)}</div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,
          color:pal.ink,lineHeight:1.55,marginBottom:"0.6rem"}}>{tr(<>
          Commit before you look: how long until it needs{" "}
          <span style={{color:pal.redT}}>more investors than there are adults on Earth</span>?
        </>, <>Impegnati prima di guardare: quanto ci vuole prima che abbia bisogno di <span style={{color:pal.redT}}>più investitori di quanti adulti ci siano sulla Terra</span>?</>)}</div>
        <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(150px, 100%), 1fr))",
          gap:"0.4rem",marginBottom:"0.7rem"}}>
          {[
            {id:"20",  label:tr("About 20 years", "Circa 20 anni")},
            {id:"50",  label:tr("About 50 years", "Circa 50 anni")},
            {id:"100", label:tr("About 100 years", "Circa 100 anni")},
          ].map(({id,label})=>{
            const picked=ponziGuess===id
            const right=id==="100"
            const col=!ponziGuess?pal.red:right?pal.teal:picked?pal.red:pal.ink2
            return(
              <motion.button key={id} whileHover={ponziGuess?{}:{scale:1.03,y:-2}} whileTap={{scale:0.96}}
                onClick={()=>{if(!ponziGuess){setPonziGuess(id);setPonziY(20)}}}
                style={{padding:"0.65rem 0.8rem",borderRadius:12,cursor:ponziGuess?"default":"pointer",
                  border:`2px solid ${ponziGuess&&(right||picked)?col:col+"45"}`,
                  background:ponziGuess&&right?(dark?`${pal.teal}1c`:`${pal.teal}10`)
                    :(dark?"rgba(255,255,255,0.04)":"rgba(255,255,255,0.7)"),
                  opacity:ponziGuess&&!right&&!picked?0.5:1,
                  fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:700,color:TXT(col, dark)}}>
                {ponziGuess&&right?"✓ ":ponziGuess&&picked?"✗ ":""}{label}
              </motion.button>
            )
          })}
        </div>

        {ponziGuess&&<motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
            lineHeight:1.8,marginBottom:"0.6rem"}}>
            {/* THE WRONG BRANCH USED TO TEACH MORE THAN THE RIGHT ONE. A
                reader who missed it was told that the rule of 72 drifts at
                a rate this high and that the real figure is 3.8 years and
                98 in all; a reader who called it got "close to a century"
                and never heard it. Answering correctly must not cost you
                the sharper fact, so both branches now carry it and only
                the verdict in front of it differs. */}
            {ponziGuess==="100"
              ?<>{tr(<>Right, and the route there is the interesting part. Twenty per cent doubles the
                crowd every <strong style={{color:pal.redT}}>72 ÷ 20 ≈ 3.6 years</strong>, and
                going from 100 people to six billion takes 26 doublings. The rule of 72 drifts at
                a rate this high, so a doubling is really 3.8 years and the whole climb about 98.
                Walk the dial and watch where the time actually goes.</>, <>Giusto, e la strada per arrivarci è la parte interessante. Il venti per cento raddoppia la folla ogni <strong style={{color:pal.redT}}>72 ÷ 20 ≈ 3,6 anni</strong>, e passare da 100 persone a sei miliardi richiede 26 raddoppi. La regola del 72 perde precisione a un tasso così alto, quindi un raddoppio è in realtà di 3,8 anni e l'intera salita di circa 98. Fai scorrere il cursore e guarda dove va davvero il tempo.</>)}</>
              :<>{tr(<>No, and the direction of the error is the point: exponential growth is slow to
                start, so it looks survivable for a lifetime. Twenty per cent doubles the crowd
                every <strong style={{color:pal.redT}}>72 ÷ 20 ≈ 3.6 years</strong>, and going from
                100 people to six billion takes 26 doublings. At 20% a doubling is 3.8 years, not
                the 3.6 the rule of 72 promises, because 20% is high enough for the shortcut to
                drift: 26 × 3.8 is about 98 years. Walk the dial
                and watch where the time actually goes.</>, <>No, e il verso dell'errore è il punto: la crescita esponenziale parte piano, quindi sembra sopportabile per una vita intera. Il venti per cento raddoppia la folla ogni <strong style={{color:pal.redT}}>72 ÷ 20 ≈ 3,6 anni</strong>, e passare da 100 persone a sei miliardi richiede 26 raddoppi. Al 20% un raddoppio è di 3,8 anni, non dei 3,6 promessi dalla regola del 72, perché il 20% è abbastanza alto da far perdere precisione alla scorciatoia: 26 × 3,8 fa circa 98 anni. Fai scorrere il cursore e guarda dove va davvero il tempo.</>)}</>}
          </div>
          <div style={{display:"flex",gap:"0.3rem",flexWrap:"wrap",marginBottom:"0.6rem"}}>
            {[1,10,20,40,60,80,100].map(y=>(
              <motion.button key={y} whileHover={{scale:1.07,y:-1}} whileTap={{scale:0.93}} onClick={()=>setPonziY(y)}
                style={{padding:"0.4rem 0.7rem",borderRadius:6,cursor:"pointer",
                  fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:ponziY===y?700:400,
                  background:ponziY===y?pal.red:(dark?"rgba(255,255,255,0.07)":"rgba(0,0,0,0.05)"),
                  color:TXT(ponziY===y?"#fff":pal.ink, dark),
                  border:`1.5px solid ${ponziY===y?pal.red:pal.bdr}`}}>{tr(<>
                Year {y}</>, <>Anno {y}</>)}
              </motion.button>
            ))}
          </div>
          <div style={{borderRadius:12,overflow:"hidden",border:`1.5px solid ${pal.red}40`}}>
            <div style={{padding:"0.65rem 0.9rem",
              background:dark?"rgba(192,64,48,0.14)":"rgba(192,64,48,0.11)",
              borderBottom:`1px solid ${pal.red}28`}}>
              <AnimatePresence mode="wait">
                <motion.div key={ponziY} initial={{opacity:0,y:5}} animate={{opacity:1,y:0}} exit={{opacity:0}}
                  transition={{duration:0.22}}
                  style={{fontFamily:"'DM Mono',monospace",fontSize:"1.4rem",fontWeight:800,color:pal.redT}}>{tr(<>
                  Year {ponziY}: </>, <>Anno {ponziY}: </>)}{crowd(ponzi(ponziY))}{tr(<> investors
                </>, <> investitori</>)}</motion.div>
              </AnimatePresence>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.12rem",color:pal.ink2,
                fontStyle:"italic",marginTop:"0.15rem"}}>
                {yardstick(ponzi(ponziY))}
              </div>
            </div>
            <div style={{padding:"0.65rem 0.9rem",background:dark?"rgba(0,0,0,0.15)":"#fff"}}>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.8}}>
                {ponziY<=10
                  ?tr("A decade in and nothing looks wrong at all. Fewer than a hundred new names a year is an ordinary sales job, which is exactly why these schemes run so long before anybody asks a question.", "Dopo un decennio non sembra esserci niente di strano. Meno di cento nomi nuovi all'anno è un normale lavoro commerciale, ed è proprio per questo che questi schemi durano così a lungo prima che qualcuno faccia una domanda.")
                  :ponziY<=20
                  ?tr("Still an ordinary business from the outside. But the yearly recruitment target has climbed past five hundred people, and every one of them joins the list that has to be paid next year.", "Da fuori è ancora un'attività normale. Ma l'obiettivo annuale di reclutamento ha superato le cinquecento persone, e ognuna di loro entra nella lista di chi va pagato l'anno prossimo.")
                  :ponziY<=40
                  ?tr("It now needs a small town, and twenty thousand fresh names every year. No salesforce on Earth has ever grown at twenty per cent for four decades.", "Ora ha bisogno di una piccola città, e di ventimila nomi nuovi ogni anno. Nessuna rete di vendita sulla Terra è mai cresciuta del venti per cento per quattro decenni.")
                  :ponziY<=60
                  ?tr("Past any real market. The scheme has to find 790,000 fresh names in this year alone, and 948,000 the next: every year’s target is 20% bigger than the one that has already exhausted the salesforce.", "Oltre qualunque mercato reale. Lo schema deve trovare 790.000 nomi nuovi solo quest'anno, e 948.000 il prossimo: l'obiettivo di ogni anno è il 20% più grande di quello che ha già sfinito la rete di vendita.")
                  :ponziY<=80
                  ?tr("Larger than any country in Europe, and every single one of these people was promised 20% a year.", "Più grande di qualunque paese d'Europa, e a ognuna di queste persone è stato promesso il 20% all'anno.")
                  :tr("The scheme has run out of planet. Nothing in the mathematics stops the curve here; the world simply ends first.", "Lo schema ha finito il pianeta. Niente nella matematica ferma la curva qui; semplicemente il mondo finisce prima.")}
              </div>
            </div>
          </div>
        </motion.div>}
      </div>

      {!revealed.ponzi&&<motion.button whileHover={{scale:1.01}} whileTap={{scale:0.97}}
        onClick={()=>setRevealed(r=>({...r,ponzi:true}))}
        style={{width:"100%",padding:"0.85rem",border:"none",cursor:"pointer",
          background:dark?"rgba(192,64,48,0.10)":"rgba(192,64,48,0.11)",
          fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:700,color:pal.redT}}>{tr(<>
        Why does this always end the same way? ↓
      </>, <>Perché finisce sempre allo stesso modo? ↓</>)}</motion.button>}

      {revealed.ponzi&&<motion.div initial={{opacity:0,y:-6}} animate={{opacity:1,y:0}}
        className="kaus-cardx" style={{padding:"0.85rem 1.1rem",background:dark?"#0e0604":"#fff",
          display:"flex",flexDirection:"column",gap:"0.5rem"}}>
        {/* Ninety-four years is longer than a career, so running out of
            people does not explain why every one of these has collapsed
            inside a decade or two. The binding constraint is the money,
            and naming it correctly is what makes the collapse inevitable
            rather than merely eventual. */}
        {/* Seventy-eight words of prose carrying one comparison of two rates.
            The comparison is the argument, so it is drawn as the comparison
            it is and the prose around it only has to say what follows. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.8}}>{tr(<>
          Running out of people takes about 98 years, and no scheme has lasted a tenth of that.
          The ceiling is the money, and it arrives much sooner.
        </>, <>Finire le persone richiede circa 98 anni, e nessuno schema è durato un decimo di quel tempo. Il tetto sono i soldi, e arriva molto prima.</>)}</div>
        <div style={{display:"grid",gridTemplateColumns:"1fr auto",gap:"0.3rem 0.9rem",
          alignItems:"baseline",padding:"0.6rem 0.9rem",borderRadius:12,
          background:dark?`${pal.red}0d`:`${pal.red}08`}}>
          {tr(<><span style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink}}>
            what the scheme must pull in
          </span>
          <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:800,
            color:pal.redT}}>+20% a year</span>
          <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink2}}>
            what the economy it feeds on does
          </span>
          <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:800,
            color:pal.ink2}}>+2 to 3%</span></>, <><span style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink}}>quello che lo schema deve raccogliere</span><span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:800,
            color:pal.redT}}>+20% all'anno</span><span style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink2}}>quello che fa l'economia di cui si nutre</span><span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:800,
            color:pal.ink2}}>+2-3%</span></>)}
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.8}}>{tr(<>
          That gap doubles every four years, so <strong style={{color:pal.redT}}>the money owed always outruns the money that
          exists</strong>. Nothing has to go wrong: the first quarter where new money falls short of the
          promises due, it freezes, and whoever joined late loses everything.
        </>, <>Quel divario raddoppia ogni quattro anni, quindi <strong style={{color:pal.redT}}>i soldi dovuti superano sempre i soldi che esistono</strong>. Non deve andare storto niente: il primo trimestre in cui i soldi nuovi non bastano per le promesse in scadenza, si blocca, e chi è entrato tardi perde tutto.</>)}</div>
      </motion.div>}
    </motion.div>

      </>},
      {cue:tr("The second one, and it is legal", "La seconda, ed è legale"), node:<>
    {/* CARD 2: Lottery. It used to sit OUTSIDE the scamStep >= 2 fragment,
        which was empty, so the button offering it revealed nothing. */}
    <motion.div layout style={{borderRadius:16,overflow:"hidden",marginBottom:"0.65rem",
      border:`2px solid ${revealed.lottery?pal.gold+"70":pal.gold+"30"}`,transition:"border 0.4s"}}>
      <div className="kaus-cardx" style={{padding:"0.9rem 1.1rem",
        background:dark?"linear-gradient(135deg,#1a1202,#2a1e06)":"linear-gradient(135deg,#fffbf0,#fff3c0)"}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,
          color:pal.goldT,textTransform:"uppercase",letterSpacing:"0.1em",marginBottom:"0.4rem"}}>{tr(<>
          Scam 2
        </>, <>Truffa 2</>)}</div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,
          color:pal.ink,marginBottom:"0.6rem"}}>{tr(<>The Lottery</>, <>La lotteria</>)}</div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.88}}>{tr(<>
          A lottery ticket costs €2. The jackpot is €10,000,000.
          Odds: 1 in 15,000,000. The calculation takes five seconds:
        </>, <>Un biglietto della lotteria costa €2. Il jackpot è €10.000.000. Probabilità: 1 su 15.000.000. Il calcolo richiede cinque secondi:</>)}</div>
        <div style={{margin:"0.65rem 0",padding:"0.7rem 0.9rem",borderRadius:12,
          background:dark?"rgba(0,0,0,0.2)":"rgba(0,0,0,0.04)",
          border:`1px solid ${pal.bdr}`,fontFamily:"'DM Mono',monospace",
          fontSize:"1.2rem",fontWeight:700,color:pal.ink}}>
          (1/15,000,000) × €10,000,000 − €2 ={" "}
          <span style={{color:pal.redT}}>−€1.33</span>
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.88}}>{tr(<>
          The expected value of a ticket is −€1.33, and at this jackpot size that holds for every draw.
          The lottery is not a game of chance: it is a tax on innumeracy.
        </>, <>Il valore atteso di un biglietto è −€1,33, e con un jackpot di questa grandezza vale per ogni estrazione. La lotteria non è un gioco d'azzardo: è una tassa sull'analfabetismo numerico.</>)}</div>
      </div>

      {!revealed.lottery&&<motion.button whileHover={{scale:1.01}} whileTap={{scale:0.97}}
        onClick={()=>setRevealed(r=>({...r,lottery:true}))}
        style={{width:"100%",padding:"0.85rem",border:"none",cursor:"pointer",
          background:dark?`${pal.gold}10`:`${pal.gold}08`,
          fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:700,color:pal.goldT}}>{tr(<>
        Is there ever a rational reason to play? ↓
      </>, <>C'è mai una ragione razionale per giocare? ↓</>)}</motion.button>}

      {revealed.lottery&&<motion.div initial={{opacity:0,y:-6}} animate={{opacity:1,y:0}}
        className="kaus-cardx" style={{padding:"0.85rem 1.1rem",background:dark?"#100e04":"#fff",
          display:"flex",flexDirection:"column",gap:"0.5rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.88}}>
          {/* JSX eats the newline before a bold run, so the comma and the bold
              text need the space written in or they render joined. */}{tr(<>
          Mathematically, once the jackpot exceeds €30 million (ticket price × odds),{" "}
          <strong style={{color:pal.goldT}}>the expected value turns positive</strong>. This has happened in large rollovers.
          But three things destroy the argument in practice:
        </>, <>Matematicamente, quando il jackpot supera i €30 milioni (prezzo del biglietto × probabilità), <strong style={{color:pal.goldT}}>il valore atteso diventa positivo</strong>. È successo con grandi jackpot accumulati. Ma in pratica tre cose distruggono l'argomento:</>)}</div>
        <div style={{display:"flex",flexDirection:"column",gap:"0.35rem"}}>
          {[
            {n:"1",t:tr("Taxes take 30 to 50% of any prize before you see it.", "Le tasse si prendono dal 30 al 50% di qualunque premio prima che tu lo veda.")},
            {n:"2",t:tr("Multiple winners split the jackpot, reducing each share unpredictably.", "Più vincitori si dividono il jackpot, riducendo ogni quota in modo imprevedibile.")},
            {n:"3",t:tr("Even with positive EV, you would need to buy millions of tickets to realise it. The variance is so enormous that a single ticket is still a near-certain loss.", "Anche con valore atteso positivo, dovresti comprare milioni di biglietti per realizzarlo. La varianza è così enorme che un singolo biglietto è comunque una perdita quasi certa.")},
          ].map(({n,t})=>(
            <div key={n} style={{display:"flex",gap:"0.75rem",alignItems:"flex-start",
              padding:"0.55rem 0.8rem",borderRadius:9,
              background:dark?`${pal.gold}0c`:`${pal.gold}08`,
              border:`1px solid ${pal.gold}28`}}>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
                fontWeight:700,color:pal.goldT,flexShrink:0}}>{n}</span>
              <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
                color:pal.ink,lineHeight:1.75}}>{t}</span>
            </div>
          ))}
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.82,
          padding:"0.65rem 0.85rem",borderRadius:9,
          background:dark?`${pal.gold}0d`:`${pal.gold}08`,borderLeft:`3px solid ${pal.gold}`}}>
          {/* The figures are the ones this card has just worked out: a 2
              euro ticket returning 0.67 on average keeps 67 cents of
              every euro, and a European single-zero wheel takes 1/37, or
              2.7 cents. The comparison is stronger with the honest
              figures than with flattering ones. */}{tr(<>
          The ticket above keeps <strong style={{color:pal.goldT}}>67 cents of every euro</strong>{" "}
          you hand over, and a generous national lottery still keeps around 50.
          No casino game comes close: a European roulette wheel takes 2.7 cents per euro,
          and blackjack played well takes under 1.
          If you enjoy a ticket occasionally, treat it as entertainment.
          Never treat it as investing.
        </>, <>Il biglietto qui sopra si tiene <strong style={{color:pal.goldT}}>67 centesimi di ogni euro</strong> che consegni, e anche una lotteria nazionale generosa se ne tiene circa 50. Nessun gioco da casinò ci si avvicina: una roulette europea prende 2,7 centesimi per euro, e il blackjack giocato bene meno di 1. Se ti piace un biglietto ogni tanto, trattalo come un divertimento. Mai come un investimento.</>)}</div>
      </motion.div>}
    </motion.div>

    {/* CARD 3: the fee trap. */}
    <motion.div layout style={{borderRadius:16,overflow:"hidden",marginBottom:"0.85rem",
      border:`2px solid ${revealed.payday?pal.red+"70":pal.red+"30"}`,transition:"border 0.4s"}}>
      <div className="kaus-cardx" style={{padding:"0.9rem 1.1rem",
        background:dark?"linear-gradient(135deg,#1a0604,#2a0a08)":"linear-gradient(135deg,#fff4f2,#ffe0da)"}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,
          color:pal.redT,textTransform:"uppercase",letterSpacing:"0.1em",marginBottom:"0.4rem"}}>{tr(<>
          Scam 3
        </>, <>Truffa 3</>)}</div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,
          color:pal.ink,marginBottom:"0.6rem"}}>{tr(<>The Fund Fee That Eats Half Your Wealth</>, <>La commissione del fondo che si mangia metà della tua ricchezza</>)}</div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.88}}>{tr(<>
          You put €10,000 into a fund tracking the market at 7% a year. It charges a 2% annual
          fee, taken quietly out of your returns.{" "}
          <strong style={{color:pal.redT}}>Two per cent. It sounds like nothing</strong>, and you
          walk away thinking you are doing fine.
        </>, <>Metti €10.000 in un fondo che segue il mercato al 7% all'anno. Fa pagare una commissione annua del 2%, presa in silenzio dai tuoi rendimenti. <strong style={{color:pal.redT}}>Il due per cento. Sembra niente</strong>, e te ne vai pensando che stai andando bene.</>)}</div>
        <div style={{margin:"0.65rem 0",display:"flex",gap:"0.4rem",flexWrap:"wrap"}}>
          {[
            {label:tr("Without fee", "Senza commissione"),rate:"7% / year",time:tr("after 30 years", "dopo 30 anni"),result:"€76,123",col:pal.teal},
            {label:tr("With 2% fee", "Con commissione del 2%"),rate:"5% / year",time:tr("after 30 years", "dopo 30 anni"),result:"€43,219",col:pal.red},
          ].map(({label,rate,time,result,col})=>(
            <div key={label} style={{flex:1,minWidth:140,borderRadius:12,overflow:"hidden",
              border:`2px solid ${col}45`}}>
              <div style={{padding:"0.5rem 0.85rem",background:dark?`${col}14`:`${col}09`,
                borderBottom:`1px solid ${col}28`,fontFamily:"'DM Mono',monospace",
                fontSize:"1.03rem",fontWeight:700,color:TXT(col, dark)}}>{label}</div>
              <div style={{padding:"0.65rem 0.85rem",background:dark?"rgba(0,0,0,0.15)":"#fff",
                display:"flex",flexDirection:"column",gap:"0.15rem"}}>
                {/* The effective rate is the whole mechanism of this
                    card, 7% becoming 5%, so it is not left at 0.88rem. */}
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:700,color:TXT(col, dark)}}>{rate}</div>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink2}}>{time}</div>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.7rem",
                  fontWeight:700,color:TXT(col, dark),marginTop:"0.1rem"}}>{result}</div>
              </div>
            </div>
          ))}
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.88}}>{tr(<>
          That 2% fee did not cost you 2%. It cost you{" "}
          <strong style={{color:pal.redT}}>€32,904, or 43% of your final wealth</strong>.
          Nearly half of everything you would have had, gone.
          Silently. Legally. Every single year.
        </>, <>Quella commissione del 2% non ti è costata il 2%. Ti è costata <strong style={{color:pal.redT}}>€32.904, cioè il 43% della tua ricchezza finale</strong>. Quasi metà di tutto quello che avresti avuto, sparita. In silenzio. Legalmente. Ogni singolo anno.</>)}</div>
      </div>

      {!revealed.payday&&<motion.button whileHover={{scale:1.01}} whileTap={{scale:0.97}}
        onClick={()=>setRevealed(r=>({...r,payday:true}))}
        style={{width:"100%",padding:"0.85rem",border:"none",cursor:"pointer",
          background:dark?"rgba(192,64,48,0.10)":"rgba(192,64,48,0.11)",
          fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:700,color:pal.redT}}>{tr(<>
        Why does a small percentage destroy so much? ↓
      </>, <>Perché una piccola percentuale distrugge così tanto? ↓</>)}</motion.button>}

      {revealed.payday&&<motion.div initial={{opacity:0,y:-6}} animate={{opacity:1,y:0}}
        className="kaus-cardx" style={{padding:"0.85rem 1.1rem",background:dark?"#0e0604":"#fff",
          display:"flex",flexDirection:"column",gap:"0.5rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.88}}>{tr(<>
          Because the fee compounds. Every year it is deducted not from your original €10,000
          but from your growing balance, which means <strong style={{color:pal.redT}}>it takes more euros each year than the last</strong>.
          Over 30 years, the compounding of the fee works against you with exactly the same
          force that compounding of returns works for you.
        </>, <>Perché la commissione si capitalizza. Ogni anno viene tolta non dai tuoi €10.000 iniziali ma dal tuo saldo che cresce, il che vuol dire che <strong style={{color:pal.redT}}>ogni anno si prende più euro dell'anno prima</strong>. In 30 anni, la capitalizzazione della commissione lavora contro di te con esattamente la stessa forza con cui la capitalizzazione dei rendimenti lavora per te.</>)}</div>
        <div style={{padding:"0.65rem 0.9rem",borderRadius:12,
          background:dark?`${pal.red}0d`:`${pal.red}08`,borderLeft:`3px solid ${pal.red}`}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.82}}>
            {tr(<><strong style={{color:pal.redT}}>The rule of thumb:</strong>{" "}
            subtract your fund’s annual fee from the expected return.
            A market index returning 7% with a 2% fee is a 5% fund.
            A low-cost index fund charging 0.1% gives you 6.9%.
            Over 30 years, that 1.9% difference is the difference between
            €43,000 and €74,000. The mathematics is not subtle.
          </>, <><strong style={{color:pal.redT}}>La regola pratica:</strong> togli la commissione annua del tuo fondo dal rendimento atteso. Un indice di mercato che rende il 7% con una commissione del 2% è un fondo al 5%. Un fondo indicizzato a basso costo con lo 0,1% ti dà il 6,9%. In 30 anni, quell'1,9% di differenza è la differenza tra €43.000 e €74.000. La matematica non è sottile.</>)}</div>
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.82}}>{tr(<>
          This is the most widespread financial scam of all, <strong style={{color:pal.redT}}>not illegal and fully disclosed</strong>,
          accepted by millions, because the fee sounds small and the cost
          only becomes visible three decades later.
        </>, <>Questa è la truffa finanziaria più diffusa di tutte, <strong style={{color:pal.redT}}>non illegale e dichiarata per intero</strong>, accettata da milioni di persone, perché la commissione suona piccola e il costo diventa visibile solo tre decenni dopo.</>)}</div>
      </motion.div>}
    </motion.div>


    {/* The closing question of the whole module, and the one with the
        most real-world use, so the trap the lender is relying on is named
        explicitly in the explanation. */}
    <MCQ dark={dark} topic={tr("Monthly rate to true annual cost", "Dal tasso mensile al vero costo annuo")}
      accent={pal.red} flavour="last"
      coachTip={tr("Multiply 5% by twelve and you have assumed the balance never changes. Does it?", "Moltiplica il 5% per dodici e hai dato per scontato che il saldo non cambi mai. È così?")}
      q={<>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"2rem",fontWeight:800,
          color:pal.redT,lineHeight:1.2,marginBottom:"0.4rem"}}>{tr(<>“Only 5% a month”</>, <>"Solo il 5% al mese"</>)}</div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,
          color:pal.ink,lineHeight:1.5}}>{tr(<>
          What is this loan <b style={{color:pal.redT}}>actually</b> costing you per year?
        </>, <>Quanto ti costa <b style={{color:pal.redT}}>davvero</b> questo prestito all'anno?</>)}</div>
      </>}
      options={[
        tr("About 79.6% effective, compounding the monthly rate", "Circa il 79,6% effettivo, capitalizzando il tasso mensile"),
        tr("60%, from the simple 5% × 12 months", "Il 60%, dal semplice 5% × 12 mesi"),
        tr("About 71%, compounding across eleven months rather than twelve", "Circa il 71%, capitalizzando su undici mesi invece che dodici"),
      ]}
      wrongNotes={[
        null,
        tr("That is the number on the poster, and the poster is the lender’s own understatement of the loan.", "Quello è il numero sul cartellone, e il cartellone è la sottostima del prestito fatta dal finanziatore stesso."),
        tr("A year holds twelve charges, not eleven. The exponent counts the periods, and the first month is one of them.", "Un anno contiene dodici addebiti, non undici. L'esponente conta i periodi, e il primo mese è uno di loro."),
      ]}
      correct={0}
      explanation={<ExSteps dark={dark} accent={pal.red} steps={[
        <>{tr(<>Effective annual rate = (1 + monthly rate)¹² − 1 = 1.05¹² − 1 ≈ <strong>79.6%</strong>. The “60% APR” on the poster is the same loan quoted as 5 × 12, which is the understatement itself.</>, <>Tasso annuo effettivo = (1 + tasso mensile)¹² − 1 = 1,05¹² − 1 ≈ <strong>79,6%</strong>. Il "60% TAN" sul cartellone è lo stesso prestito indicato come 5 × 12, che è proprio la sottostima.</>)}</>,
        <>{tr(<>The <strong>60%</strong> answer is the one the lender is counting on: multiplying the monthly rate by twelve ignores that each month’s interest joins the balance and starts earning too.</>, <>La risposta del <strong>60%</strong> è quella su cui conta il finanziatore: moltiplicare il tasso mensile per dodici ignora che gli interessi di ogni mese si aggiungono al saldo e cominciano a fruttare anche loro.</>)}</>,
        <>{tr(<>That understatement of nearly twenty points is not an accounting subtlety, it is the pitch. And 79.6% is still predatory.</>, <>Quella sottostima di quasi venti punti non è una finezza contabile, è la proposta commerciale. E il 79,6% è comunque da strozzini.</>)}</>,
      ]}/>}
      takeaway={tr("A rate quoted per month, per week or per day is never annualised by multiplying. Raise one plus the rate to the number of periods and subtract one, and do it before signing anything.", "Un tasso indicato al mese, alla settimana o al giorno non si annualizza mai moltiplicando. Eleva uno più il tasso al numero di periodi e togli uno, e fallo prima di firmare qualunque cosa.")}
      hint={tr("Ask what happens to the balance at the very end of each month, before the next month’s interest is worked out. Whatever that answer is, it decides which operation the twelve belongs to.", "Chiediti che cosa succede al saldo alla fine di ogni mese, prima che vengano calcolati gli interessi del mese dopo. Qualunque sia la risposta, decide a quale operazione appartiene il dodici.")}
      onAnswer={v=>{if(v){pi.clearWrong();setAns(true)}else{pi.bumpWrong(tr("60% is the lender’s number, and it assumes the balance you owe in December is the one you owed in January. It is not.", "Il 60% è il numero del finanziatore, e dà per scontato che il saldo che devi a dicembre sia quello che dovevi a gennaio. Non lo è."))}}}
    />
      </>},
    ]}/>

    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(26,74,158,0.1)":"rgba(26,74,158,0.11)",
        border:`1.5px solid ${pal.blue}`,fontFamily:"'Fraunces',serif",
        fontSize:"1.2rem",color:pal.ink,lineHeight:1.85}}>
        {/* Three different frauds in one eighteen-line block, each with its
            own arithmetic. One beat each, named by the fraud, so a reader
            can carry away the one that applies to them.
            Two fixes made here at the same time: the sentence ran into the
            next one with no space after the full stop, and the exponent was
            written with a caret while the same formula a few blocks above is
            already set as (1 + monthly rate)¹². One slide, one notation. */}
        <ExBeats dark={dark} accent={pal.blue} beats={[
          {k:"Ponzis", read:<>{tr(<>They collapse because exponential investor demand outpaces any real
            economy.</>, <>Crollano perché la domanda esponenziale di investitori supera qualunque economia reale.</>)}</>},
          {k:"Lotteries", read:<>{tr(<>They lose because on an ordinary draw the expected value is
            negative, and the rare rollover that turns it positive takes it back through tax,
            through shared jackpots and through the fact that one ticket is not a long run.</>, <>Perdono perché in un'estrazione normale il valore atteso è negativo, e il raro jackpot accumulato che lo rende positivo se lo riprende con le tasse, con i jackpot divisi e con il fatto che un biglietto non è il lungo periodo.</>)}</>},
          {k:tr("Hidden rates", "Tassi nascosti"), read:<>{tr(<>One formula exposes them, and getting its name right: the
            number that matters is the APY, (1+r)ⁿ − 1, while the APR a lender advertises is only
            r × n, which is the understatement itself.</>, <>Una formula li smaschera, a patto di chiamarla col nome giusto: il numero che conta è il tasso effettivo, (1+r)ⁿ − 1, mentre il TAN che un finanziatore pubblicizza è solo r × n, che è proprio la sottostima.</>)}</>},
        ]}/>
        <div className="kaus-prose" style={{marginTop:"0.7rem",paddingTop:"0.6rem",
          borderTop:`1px solid ${pal.blue}40`}}>
          {tr(<><strong style={{color:pal.goldT}}>Arithmetic is still the cheapest protection anybody has against being robbed politely</strong>.
        </>, <><strong style={{color:pal.goldT}}>L'aritmetica è ancora la protezione più economica che chiunque abbia contro chi lo deruba con gentilezza</strong>.</>)}</div>
      </div>
      <Badge dark={dark} label={tr("Ponzi · expected value · APR · compound interest · financial fraud", "Ponzi · valore atteso · TAN · interesse composto · frode finanziaria")}/>
      <SlideVerdict dark={dark}/>
      <Next dark={dark} onClick={next} label={tr("Finish the chapter →", "Finisci il capitolo →")}/>
    </motion.div>}
  </>
}






//  Module Wrapper 
export default function FinancialMathModule({sent,mode,darkMode,onComplete,onGoToPractice,startSlide,onSlideChange}){
  // Re-entering the chapter starts the slide tallies from nothing.
  useEffect(()=>{ resetTally() },[])
  const pal=P(darkMode)
  // `sent` is set when the reader was aimed at a specific slide from outside
  // the chapter, by something that already knows which slide dismantles the
  // belief it came from. Opening a landing page offering the same two choices
  // again would mean being sent somewhere and then asked where to go, so a
  // sent visit skips it.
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
  // render below keeps each visited slide mounted forever afterwards, merely
  // hidden with CSS `display` when it is not the current one. Swapping in a
  // different slide component on every navigation unmounts the old subtree
  // and destroys every local useState, so Previous brings a slide back with
  // every answered question and every playground drag reset. Kept mounted,
  // its internal state simply sits there untouched. A slide never reached
  // stays unmounted, so nothing narrates or plays a sound ahead of the
  // reader.
  const[visited,setVisited]=useState(()=>new Set([startSlide||0]))
  // `visited` has to be extended here and not only in goNext. Previous, and
  // resuming a saved session at an index nobody walked to in THIS session,
  // both move `slide` to an index the render guard below would otherwise
  // treat as unvisited, and the page comes back empty with only the header on
  // it. Tracking the current slide covers every route in, including ones
  // added later, instead of patching each navigation callback.
  useEffect(()=>{ setVisited(v=>v.has(slide)?v:new Set(v).add(slide)) },[slide])
  const SLIDES=[QF_Intro,QF_S1,QF_S2,QF_S3,QF_S3B,QF_S4,QF_S5,QF_S6A,QF_S6,QF_S7,QF_S8,QF_S9]
  // A SAVED RESUME POSITION CAN OUTLIVE THE CHAPTER IT POINTS INTO. The
  // index and the chapter's length are both written to localStorage when the
  // reader leaves, and neither is revalidated when they come back; every
  // slide added or removed since then makes the stored pair a little more
  // wrong. Left alone, an index past the end matches no slide in the render
  // below, so the chapter paints as an empty page under a counter reading
  // "10 / 9", with nothing on it and no way forward.
  useEffect(()=>{ if(slide > SLIDES.length-1) setSlide(Math.max(0, SLIDES.length-1)) },
    [slide, SLIDES.length])

  useEffect(()=>{ if(view==="landing"||view==="practice")return; onSlideChange?.(slide, SLIDES.length) }, [slide, view])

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
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.75rem,7.2vw,2.3rem)",fontWeight:500}}>
          <span style={{color:pal.blueT}}>A</span><span style={{color:pal.ink}}>=</span>
          <span style={{color:pal.goldT}}>P</span><span style={{color:pal.ink}}>(1+</span>
          <span style={{color:pal.tealT}}>r/n</span><span style={{color:pal.ink}}>)</span>
          <span style={{color:pal.ink}}>ⁿᵗ</span>
        </div>
        {/* The chapter landing carries one flourish beside its own big symbol: a curve, an arc, a row of dots, drawn at 0.6 opacity next to a heading that already names the subject. It illustrates the title rather than adding to it, and every one of the twenty-one chapters has the same one, so none of them is announced. */}
        <svg aria-hidden="true" focusable="false" width="140" height="80" viewBox="0 0 140 80" style={{flexShrink:0,opacity:0.6}}>
          <motion.path d="M 6 70 Q 60 68 90 42 T 134 8" fill="none" stroke={pal.gold} strokeWidth={3.5}
            strokeLinecap="round"
            initial={{pathLength:0,opacity:0}} animate={{pathLength:1,opacity:1}}
            transition={{duration:1.3,ease:"easeInOut",delay:0.25}}/>
        </svg>
      </div>

      <ChapterTitle dark={darkMode} pal={pal}
        title={<>{tr(<>The mathematics of money.</>, <>La matematica del denaro.</>)}</>}
        /* THE LIST NAMED BONDS, WHICH NOTHING IN HERE PRICES: a bond is a
           line on the opening statement and a stand-in for the risk-free
           rate on the portfolio slide, and that is all. A reader who comes
           in for bond pricing leaves without it. The sentence loses one
           word and gains the two things the chapter really does. */
        blurb={<>{tr(<>A thousand euros now and a thousand euros in ten years are not the same amount of money,
        and refusing to pretend otherwise is the whole of finance. <strong style={{color:pal.blueT}}>Interest, mortgages,
        portfolios and option prices all fall out of that one sentence</strong>, and so does the arithmetic
        that caught Madoff. Built from the first euro up, so nothing is assumed.</>, <>Mille euro adesso e mille euro tra dieci anni non sono la stessa somma di denaro, e rifiutarsi di fingere il contrario è tutta la finanza. <strong style={{color:pal.blueT}}>Interessi, mutui, portafogli e prezzi delle opzioni vengono tutti da quella sola frase</strong>, e così l'aritmetica che ha beccato Madoff. Costruita dal primo euro in su, quindi niente è dato per scontato.</>)}</>}/>


<ChapterDoors n={16} dark={darkMode} pal={pal} learnCol={pal.blue} practiceCol={pal.teal}
        /* THE DOOR PROMISED BONDS, WHICH THIS CHAPTER NEVER TEACHES: they are
           one line on the opening statement and nothing more. And it left out
           the slide that closes the chapter, where the same arithmetic is run
           backwards to catch a pitch. A door has to list what is behind it. */
        learnDesc={tr("What a euro tomorrow is worth today, and then everything built on that one answer: compounding, the rule of 72, mortgages, volatility, portfolios, the price of an option, and the scams that fail one calculation.", "Quanto vale oggi un euro di domani, e poi tutto quello che si costruisce su quella sola risposta: capitalizzazione, la regola del 72, mutui, volatilità, portafogli, il prezzo di un'opzione, e le truffe che non superano un calcolo.")}
        practiceDesc={tr("A percentage at the end that remembers your best run.", "Una percentuale alla fine che si ricorda la tua serie migliore.")}
        onLearn={()=>setView("learn")} onPractice={()=>onGoToPractice?.()}/>

      
    </motion.div>
  )

  

  const isIntro=slide===0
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
    <div style={{maxWidth:720,margin:"0 auto",padding:"0 1rem"}}>
      <div style={{display:"flex",alignItems:"center",gap:"1rem",marginBottom:"1rem"}}>
        <motion.button whileHover={{scale:1.03,x:-2,boxShadow:`0 4px 14px ${pal.gold}35`}} whileTap={{scale:0.96}}
          onClick={goPrevOrExit}
          style={{background:`${pal.gold}14`,border:`1.5px solid ${pal.gold}50`,borderRadius:12,
            padding:"0.5rem 1.05rem",color:pal.ink,fontSize:"0.93rem",fontWeight:600,
            fontFamily:"'DM Mono',monospace",letterSpacing:"0.08em",textTransform:"uppercase",
            cursor:"pointer",minHeight:40,display:"flex",alignItems:"center",gap:"0.4rem",
            boxShadow:`0 2px 8px ${pal.gold}18`}}>
          {tr(<><span aria-hidden="true">←</span> Previous
        </>, <><span aria-hidden="true">←</span> Precedente</>)}</motion.button>
        {!isIntro&&<>
          <div style={{flex:1,minWidth:0}}/>
        <div style={{display:"flex",alignItems:"baseline",gap:"0.25rem",flexShrink:0,
          fontFamily:"'DM Mono',monospace"}}>
          <span style={{fontSize:"1.2rem",fontWeight:800,color:pal.goldT,
            letterSpacing:"-0.01em"}}>{slide}</span>
          <span style={{fontSize:"0.93rem",fontWeight:700,color:pal.ink2}}>/ {SLIDES.length-1}</span>
        </div>
        </>}
      </div>
      {/* Every slide the reader has ever reached stays mounted here
          permanently, with display:none when it is not the current one,
          instead of being swapped for a fresh instance on every
          navigation, so Previous returns to exactly how that slide was
          left. Framer Motion still plays each slide's enter animation,
          but only the one time it first mounts: flipping `display` on an
          already-mounted node never re-triggers initial to animate, so
          revisiting a slide shows it instantly, mid-progress, with no
          replayed intro or narration. */}
      <div style={{position:"relative"}}>
        {SLIDES.map((S,i)=>{
          if(!visited.has(i) && i!==slide) return null
          return(
            <div key={i} style={{display:i===slide?"block":"none"}}>
              <motion.div
                initial={{opacity:0,y:24,scale:0.98}}
                animate={{opacity:1,y:0,scale:1}}
                transition={{duration:0.32,ease:[0.25,0.46,0.45,0.94]}}>
                <SlideScope id={"m16s"+i}><S next={goNext} dark={darkMode}/></SlideScope>
                <SlideAside n={16} i={i} dark={darkMode} />
              </motion.div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
