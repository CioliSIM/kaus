import {L as tr, markItalian } from "../lang"
// The proof parts and techniques show as tags; in Italian they read in Italian.
const PART_IT={Setup:"Impostazione",Argument:"Argomento",Conclusion:"Conclusione",Claim:"Affermazione",Proof:"Dimostrazione","QED / ∎":"CVD / ∎",Induction:"Induzione",Contradiction:"Assurdo",Cases:"Casi"}
const partName=p=>typeof p==="string"&&PART_IT[p]?tr(p, PART_IT[p]):p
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
// The same, in Italian.
const CORRECT_LINES_IT=[
  markItalian("Sì. Ogni riga lì viene da quella sopra, e non le si chiede nient'altro."),
  markItalian("Niente agitato a mezz'aria in quel passaggio. Regge perché la logica non gli lascia nessun altro posto dove andare."),
  markItalian("Quella puoi verificarla invece di fidarti. È lo scopo dell'esercizio."),
  markItalian("Giusto, e 'probabilmente' lì non sarebbe sopravvissuto. Non ci hai fatto ricorso."),
  markItalian("Un anello a tenuta stagna. Una dimostrazione è tanti di questi in fila e nient'altro."),
  markItalian("Sì, e quel passaggio reggerebbe anche con qualcuno che ti contesta dall'altra parte del tavolo."),
  markItalian("Corretto. Hai chiesto che cosa autorizza il passaggio invece di chiederti se sembra ragionevole."),
  markItalian("Sì. Chiude tutti i casi in una volta, che è l'unica cosa a cui serve una dimostrazione."),
  markItalian("Giusto. Un esempio l'avrebbe suggerito. Quell'argomento lo stabilisce."),
  markItalian("Quella. Hai tenuto separato quello che ti è stato dato da quello che stavi cercando di mostrare."),
  markItalian("Corretto, e nessuno deve crederti sulla parola per nessuna parte."),
  markItalian("Sì. La dimostrazione è l'unico posto della matematica in cui essere convinti non basta, e tu sei andato oltre il convinto."),
]
// Written for the broken-proof exhibit, where the answer is a step number
// rather than a link in an argument the reader is building.
const BROKEN_CORRECT=[
  "That is the one. The line that does not follow was the most ordinary-looking line on the board.",
  "Found it. Everything under that line is scrap, and nothing above it was ever in trouble.",
  "Yes. That step is legal most of the time, which is exactly how it gets through.",
  "Right. One line that only holds under a condition nobody checked, and the whole proof goes with it.",
]
// The same, in Italian.
const BROKEN_CORRECT_IT=[
  markItalian("È quella. La riga che non segue era la riga dall'aria più normale della lavagna."),
  markItalian("Trovata. Tutto sotto quella riga è da buttare, e niente sopra è mai stato nei guai."),
  markItalian("Sì. Quel passaggio è lecito quasi sempre, ed è esattamente così che passa inosservato."),
  markItalian("Giusto. Una riga che vale solo sotto una condizione che nessuno ha controllato, e tutta la dimostrazione se ne va con lei."),
]
const BROKEN_WRONG=[
  "Not that one. That line is honest algebra. Look for the one whose operation is only legal sometimes.",
  "No. Check each operation against what step 1 told you about a and b.",
  "Not it. Every line up to the break is fine, so ask which one quietly needed a condition to hold.",
  "No. Read each step as an instruction and ask when that instruction is allowed to fail.",
]
// The same, in Italian.
const BROKEN_WRONG_IT=[
  markItalian("Non quella. Quella riga è algebra corretta. Cerca quella la cui operazione è lecita solo a volte."),
  markItalian("No. Confronta ogni operazione con quello che il passo 1 ti ha detto su a e b."),
  markItalian("Non è questa. Ogni riga fino alla rottura è a posto, quindi chiediti quale aveva bisogno, in silenzio, di una condizione per valere."),
  markItalian("No. Leggi ogni passaggio come un'istruzione e chiediti quando quell'istruzione può fallire."),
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
// The same, in Italian.
const TECH_CORRECT_IT=[
  markItalian("Forma giusta, strumento giusto."),
  markItalian("È quello che chiedeva la prima riga dell'affermazione."),
  markItalian("Sì. È la forma dell'affermazione a scegliere la tecnica, e tu l'hai lasciata fare."),
  markItalian("Giusto. Scegliere lo strumento prima di scrivere qualsiasi cosa è gran parte del lavoro."),
  markItalian("Quella. Leggi che cosa ti è dato e che cosa devi escludere, e il metodo si presenta da solo."),
]
const TECH_WRONG=[
  "Not the usual one for this shape. Read what the claim hands you on its very first line.",
  "That tool fits a different shape of claim. Ask what you are given and what you are asked to rule out.",
  "Not it. Is the claim about every case, about one case, or about something being impossible. Three claims, three tools.",
  "No. That technique would get there eventually, and the claim is offering you a shorter road.",
  "Not that. Say the claim back as if then, and the shape it wants becomes obvious.",
]
// The same, in Italian.
const TECH_WRONG_IT=[
  markItalian("Non è quella solita per questa forma. Leggi che cosa ti dà l'affermazione nella sua primissima riga."),
  markItalian("Quello strumento va bene per un'altra forma di affermazione. Chiediti che cosa ti è dato e che cosa ti si chiede di escludere."),
  markItalian("Non è questa. L'affermazione riguarda ogni caso, un caso solo, o qualcosa di impossibile? Tre affermazioni, tre strumenti."),
  markItalian("No. Quella tecnica ci arriverebbe prima o poi, e l'affermazione ti sta offrendo una strada più corta."),
  markItalian("Non quella. Ripeti l'affermazione nella forma se... allora, e la forma che vuole diventa ovvia."),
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
// The same, in Italian.
const WRONG_LINES_IT=[
  markItalian("No. Controlla prima di tutto su che cosa poggia davvero la tua risposta."),
  markItalian("Quasi, e il quasi è proprio l'unica cosa che una dimostrazione non accetta. È anche ciò che dà valore a una dimostrazione."),
  markItalian("Non è questa. Un buco è esattamente ciò che questo strumento è fatto per beccare, quindi vai a trovare che cosa manca."),
  markItalian("No, e non ti costa niente. Rileggi che cosa è stato davvero stabilito."),
  markItalian("Individuare un salto è tutta l'abilità qui. Guarda un passaggio prima di dove hai guardato."),
  markItalian("No. Chiediti che cosa puoi dare per scontato a questo punto, e che cosa non ancora."),
  markItalian("No. Quel passaggio è vero in generale, o solo per l'esempio che hai davanti?"),
  markItalian("Non è questa. Nomina la regola o la riga precedente su cui poggia ogni passaggio. Quello che non sai nominare è quello che si è rotto."),
  markItalian("No. Controlla se stai dando per scontato proprio ciò che ti è stato chiesto di mostrare, e parti dall'altro capo."),
  markItalian("Quasi. Separa l'affermazione dalla sua inversa, perché ti è stata data solo una delle due."),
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
// The same, in Italian.
const CHALLENGE_FLAVOURS_IT={
  work:    { icon:"🛠",  label:markItalian("Mettilo all'opera"),          rule:"solid"  },
  quick:   { icon:"⚡",  label:markItalian("Una veloce"),               rule:"dotted" },
  trap:    { icon:"🪤",  label:markItalian("Occhio alla trappola"),           rule:"dashed" },
  predict: { icon:"🔮",  label:markItalian("Dillo prima di guardare"), rule:"solid"  },
  listen:  { icon:"👂",  label:markItalian("Stavi ascoltando?"),     rule:"dotted" },
  prove:   { icon:"🧾",  label:markItalian("Dimostralo"),                rule:"double" },
  last:    { icon:"🏁",  label:markItalian("L'ultima su questo"),        rule:"solid"  },
  // Nothing is being put to work in a DecisionProof: there is no finished
  // argument waiting to be applied. The reader assembles one, a move at a
  // time, and the banner should say so before the first move rather than
  // after the last.
  build:   { icon:"🧩",  label:markItalian("Costruisci la dimostrazione"),         rule:"double" },
}

function ChallengeHead({dark,accent,topic,flavour="work"}){
  const pal=P(dark)
  const col=accent||pal.gold
  const FLAV=tr(CHALLENGE_FLAVOURS, CHALLENGE_FLAVOURS_IT)[flavour]||tr(CHALLENGE_FLAVOURS, CHALLENGE_FLAVOURS_IT).work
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

export function ExNote({dark,children,accent,label=tr("Watch out", "Attenzione")}){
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
              : `linear-gradient(120deg, ${whiteOn(col, 5.6)}, ${whiteOn(col, 4.6)})`,padding:"0.7rem 1.2rem",display:"flex",alignItems:"center",gap:"0.6rem"}}>
          <motion.span initial={{scale:0,rotate:-30}} animate={{scale:1,rotate:0}}
            transition={{type:"spring",stiffness:420,damping:14,delay:0.08}}
            style={{fontSize:"1.2rem",display:"inline-block"}}>💡</motion.span>
          {tr(<><span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",color:"#fff",fontWeight:800,textTransform:"uppercase",letterSpacing:"0.11em"}}>Hint</span></>, <><span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",color:"#fff",fontWeight:800,textTransform:"uppercase",letterSpacing:"0.11em"}}>Suggerimento</span></>)}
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
                          {partName(part)}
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
        color:TXT("#A32D2D", dark),marginBottom:"0.3rem"}}>{tr(<>where it went</>, <>dove è andato</>)}</div>
      <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.6,
        overflowWrap:"anywhere"}}>{children}</div>
    </motion.div>
  )
}

function MCQInner({given, onHintOpen, q,options,correct,explanation,takeaway,hint,dark,onAnswer,topic=tr("Check the idea", "Controlla l'idea"),accent,flavour,bridge,coachTip,correctMsgRef:sharedCorrectRef,wrongMsgRef:sharedWrongRef,wrongNote,wrongNotes}){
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
    if(i===nc){setSolved(true);playSound("correct");setReaction(randomVariant(tr(CORRECT_LINES, CORRECT_LINES_IT),correctMsgRef));onAnswer?.(true)}
    else{setWrong(prev=>new Set([...prev,i]));playSound("wrong");setReaction(randomVariant(tr(WRONG_LINES, WRONG_LINES_IT),wrongMsgRef));onAnswer?.(false)}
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
          {solved?tr("Solved", "Risolto"):wrong.size>0?tr("Try another", "Provane un'altra"):tr(`Pick one of ${options.length}`, `Scegli una delle ${options.length}`)}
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
          <Coach mood={solved?"correct":"wrong"} message={reaction||(solved?tr("That one holds.", "Quella regge."):tr("Not that link.", "Non quell'anello."))} size={36} showBubble={true} autoSpeak dark={dark}/>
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
            <div className="mcq-explain" style={{marginTop:takeaway?"1rem":0}}>
              <style>{`.mcq-explain strong { font-family:'DM Mono',monospace; font-weight:800; color:color-mix(in srgb, currentColor 26%, var(--emph, #2d5a4e)); }`}</style>
              <div style={{display:"flex",alignItems:"center",gap:"0.4rem",marginBottom:"0.55rem"}}>
                {tr(<><span style={{fontSize:"1.12rem"}}>📐</span>
                <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
                  letterSpacing:"0.12em",textTransform:"uppercase",color:pal.tealT}}>How it follows</span></>, <><span style={{fontSize:"1.12rem"}}>📐</span><span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
                  letterSpacing:"0.12em",textTransform:"uppercase",color:pal.tealT}}>Come ne segue</span></>)}
              </div>
              <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75,fontFamily:"'Fraunces',serif"}}>
                {explanation}
              </div>
            </div>
          </>
        ):(
          <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.75,fontFamily:"'Fraunces',serif"}}>{tr(<>
            Card is still open. Go again.
          </>, <>La scheda è ancora aperta. Riprova.</>)}</div>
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
          color:TXT(pc, dark),textTransform:"uppercase",letterSpacing:"0.06em"}}>{partName(phase)}</div>}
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
    if(src===step.correct){playSound("correct");setOkReaction(randomVariant(tr(CORRECT_LINES, CORRECT_LINES_IT),correctMsgRef));setBadReaction("");setLastBad(null);setIdx(i=>i+1);setWrong(new Set())}
    else{playSound("wrong");setBadReaction(randomVariant(tr(WRONG_LINES, WRONG_LINES_IT),wrongMsgRef));setLastBad(src);setWrong(w=>new Set([...w,src]))}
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
                {partName(step.phase)}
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
                <Coach mood="wrong" message={badReaction||tr("Not that one. Look at the step before it.", "Non quello. Guarda il passaggio prima.")} size={36} showBubble={true} autoSpeak dark={dark}/>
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
          {baseOK?"✓ ":""}{tr(<>Base case proven (n=1 holds)
        </>, <>Caso base dimostrato (n=1 vale)</>)}</motion.button>
        <motion.button whileHover={{scale:1.02,y:-1}} whileTap={{scale:0.97}}
          animate={pulse(pal.blue)} transition={pulseT}
          onClick={()=>{setStepOK(v=>!v);reset()}}
          style={{flex:"1 1 190px",minWidth:0,padding:"0.7rem 0.8rem",borderRadius:9,cursor:"pointer",
            border:`2px solid ${pal.blue}`,
            background:stepOK?(dark?`${pal.blue}22`:`${pal.blue}14`):"none",
            color:pal.blueT,fontFamily:"'DM Mono',monospace",fontWeight:700,fontSize:"1.12rem"}}>
          {stepOK?"✓ ":""}{tr(<>Inductive step proven (k ⟹ k+1)
        </>, <>Passo induttivo dimostrato (k ⟹ k+1)</>)}</motion.button>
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
              the narrowest one. */}{tr(<>
          Push the first domino →
        </>, <>Spingi la prima tessera →</>)}</motion.button>
        {outcome&&<motion.div initial={{opacity:0}} animate={{opacity:1}}
          style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
            lineHeight:1.6,flex:1,minWidth:220}}>
          {outcome==="none"&&tr("Nothing happens: with no proven base case there is nothing to knock over in the first place.", "Non succede niente: senza un caso base dimostrato non c'è niente da far cadere fin dall'inizio.")}
          {outcome==="stuck"&&tr("Domino 1 falls, which is all the base case buys you. You never proved a falling domino knocks over the next one, so the chain stops cold at n=1, forever.", "Cade la tessera 1, che è tutto quello che ti garantisce il caso base. Non hai mai dimostrato che una tessera che cade butta giù la successiva, quindi la catena si ferma di colpo a n=1, per sempre.")}
          {outcome==="all"&&tr("Both pieces are in place, and the chain never stops. Every domino, all the way out, because each one is guaranteed to knock over the next.", "Entrambi i pezzi sono a posto, e la catena non si ferma mai. Ogni tessera, fino in fondo, perché ognuna di sicuro butta giù la successiva.")}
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
    {icon:"🔷",label:tr("√2 is irrational", "√2 è irrazionale"),x:18,y:22,rot:-4,
      how:<>{tr(<>Suppose it were a fraction in lowest terms. The algebra then forces the top
        and the bottom to be <b>both even</b>, which is not lowest terms. Only the
        supposition could have been wrong.</>, <>Supponi che sia una frazione ridotta ai minimi termini. L'algebra allora obbliga numeratore e denominatore a essere <b>entrambi pari</b>, che non è ridotta ai minimi termini. Solo la supposizione poteva essere sbagliata.</>)}</>},
    {icon:"♾️",label:tr("No largest prime exists", "Non esiste un primo più grande di tutti"),x:50,y:20,rot:2,
      how:<>{tr(<>Suppose you had the complete list. Multiply every prime on it together and
        add one. Nothing on the list divides that number, so <b>whatever does is a prime
        nobody wrote down</b>.</>, <>Supponi di avere la lista completa. Moltiplica tra loro tutti i primi della lista e aggiungi uno. Niente nella lista divide quel numero, quindi <b>qualunque cosa lo divida è un primo che nessuno ha scritto</b>.</>)}</>},
    {icon:"🔢",label:tr("Even + even is always even", "Pari più pari è sempre pari"),x:82,y:22,rot:5,
      how:<>{tr(<>Two even numbers are two twos, each times something whole. Take the two
        outside the bracket and what is left inside is still whole, so the total is{" "}
        <b>twice a whole number</b>, which is what even means.</>, <>Due numeri pari sono due due, ciascuno per qualcosa di intero. Porta il due fuori dalla parentesi e quello che resta dentro è ancora intero, quindi il totale è <b>il doppio di un numero intero</b>, che è il significato di pari.</>)}</>},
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
       text:tr("Every proof in here, you build yourself.", "Ogni dimostrazione qui dentro la costruisci tu.")},
    ]}/>

    <motion.div initial={{opacity:0,y:12}} animate={{opacity:1,y:0}}>
      <div className="kaus-eyebrow" style={{display:"flex",alignItems:"center",gap:"0.55rem",marginBottom:"1.3rem"}}>
        <div style={{width:"20px",height:"3px",borderRadius:"2px",background:pal.blue,flexShrink:0}}/>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,
          color:pal.blueT,textTransform:"uppercase",letterSpacing:"0.15em"}}>{tr(<>
          Mathematical Proofs
        </>, <>Dimostrazioni matematiche</>)}</div>
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.75rem,7.2vw,2.3rem)",fontWeight:800,
        color:pal.ink,lineHeight:1.2,letterSpacing:"-0.02em",marginBottom:"1rem"}}>
        {/* "Mathematics is the only subject where certainty is possible" is
            a boast, and an absolute one. The four cards under it do something
            better than boast: they set a physicist's best law against a
            theorem, provisional against permanent. The headline now names
            those two objects instead of ranking the subjects. */}{tr(<>
        A physicist&rsquo;s best law is the one nothing has broken yet.<br/>
        <span style={{color:pal.blueT}}>Nothing in here is waiting to be broken.</span></>, <>La legge migliore di un fisico è quella che niente ha ancora rotto.<br/><span style={{color:pal.blueT}}>Niente qui dentro aspetta di essere rotto.</span></>)}
      </div>

      {/* Four separate beats (physics is provisional, mathematics is
          permanent, what a proof actually is, and the case-board framing),
          one per card, so the contrast that matters, guess against proof,
          is readable at a glance instead of reconstructed from a run-on
          paragraph. Nothing on this slide is set under 1.15rem. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,
        color:pal.ink,lineHeight:1.5,marginBottom:"0.85rem"}}>{tr(<>
        Physics has its best guesses. Mathematics has proof.
      </>, <>La fisica ha le sue ipotesi migliori. La matematica ha la dimostrazione.</>)}</div>
      <div style={{display:"flex",gap:"0.5rem",flexWrap:"wrap",marginBottom:"0.9rem"}}>
        {[
          {tag:tr("Physics", "Fisica"),col:pal.red,icon:"🔬",
           t:tr("Even the best theory is a successful guess. One new experiment can overturn it.", "Anche la teoria migliore è un'ipotesi riuscita. Un nuovo esperimento può rovesciarla.")},
          {tag:tr("Mathematics", "Matematica"),col:pal.teal,icon:"🔒",
           t:tr("Once something is proven, it is proven forever, true across every universe that could possibly exist.", "Una volta dimostrata, una cosa è dimostrata per sempre, vera in ogni universo che possa mai esistere.")},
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
        fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.7}}>{tr(<>
        That permanence comes from one thing: <strong style={{color:pal.blueT}}>a proof</strong>,
        a chain of logical steps so tight the conclusion has no choice but to be true.
      </>, <>Quella permanenza viene da una cosa sola: <strong style={{color:pal.blueT}}>una dimostrazione</strong>, una catena di passaggi logici così stretta che la conclusione non ha altra scelta che essere vera.</>)}</div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
        lineHeight:1.7,marginBottom:"1rem"}}>{tr(<>
        It is detective work. Every claim on the board below is already a closed case,
        and the string shows you exactly how it was closed.
      </>, <>È un lavoro da investigatore. Ogni affermazione sulla bacheca qui sotto è già un caso chiuso, e il filo ti mostra esattamente come è stato chiuso.</>)}</div>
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
          aria-label={tr(`Open the case: ${e.label}`, `Apri il caso: ${e.label}`)}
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
          color:pal.blueT,letterSpacing:"0.12em",marginBottom:"0.3rem"}}>{tr("THE VERDICT", "IL VERDETTO")}</div>
        {/* The one mathematical object on this slide, at hero size. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"2rem",color:pal.ink,fontWeight:800,lineHeight:1.15}}>
          <span style={{color:pal.blueT}}>P</span> ⟹ <span style={{color:pal.tealT}}>Q</span>
        </div>
        {/* This line is what P ⟹ Q MEANS, the one concept on the intro's
            verdict card, so it is not set at caption size under the symbol
            above it. */}
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:600,color:pal.ink2,
          marginTop:"0.4rem",letterSpacing:"0.01em",lineHeight:1.45}}>{tr(<>
          hypothesis holds → conclusion has no choice
        </>, <>l'ipotesi vale → la conclusione non ha scelta</>)}</div>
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
            marginBottom:"0.35rem"}}>{tr(<>
            How it was closed
          </>, <>Come è stato chiuso</>)}</div>
          <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.65}}>
            {(EVIDENCE.find(x=>x.label===openCase)||{}).how}
          </div>
        </motion.div>
      ) : (
        <div style={{textAlign:"center",fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",
          color:pal.ink2,letterSpacing:"0.04em",paddingTop:"0.6rem"}}>{tr(<>
          press a case to open it
        </>, <>premi su un caso per aprirlo</>)}</div>
      )}
    </motion.div>

    {/* The board's three claims are not the three the module ends on: only
        the prime one is in both. Promising all three here was a promise two
        thirds of it never keeps. */}
    <motion.div initial={{opacity:0}} animate={{opacity:1}} transition={{delay:1.1}}
      style={{textAlign:"center",fontSize:"1.3rem",color:pal.ink2,lineHeight:1.65,marginBottom:"1.2rem"}}>{tr(<>
      Three closed cases, one shared verdict: <strong style={{color:pal.blueT}}>proven, forever</strong>.
      One of the three comes back at the end as yours to close.
    </>, <>Tre casi chiusi, un verdetto comune: <strong style={{color:pal.blueT}}>dimostrato, per sempre</strong>. Uno dei tre torna alla fine, tocca a te chiuderlo.</>)}</motion.div>

    {/* The board says three cases are closed. A fourth claim, sounding much
        like them, is one no proof could ever start on, and saying which is
        the whole subject of the next slide. Asked here, before any of it. */}
    <MCQ dark={dark}
      topic={tr("What a proof can get hold of", "Su che cosa può fare presa una dimostrazione")}
      flavour="predict"
      coachTip={tr("A proof has to know exactly who the claim is about and exactly what it promises. One of these never says.", "Una dimostrazione deve sapere esattamente di chi parla l'affermazione ed esattamente che cosa promette. Una di queste non lo dice mai.")}
      q={tr("Three of these are settled by proof. Which one could a proof never even start on?", "Tre di queste si decidono con una dimostrazione. Quale non potrebbe mai essere nemmeno cominciata da una dimostrazione?")}
      options={[
        tr("Most large numbers have lots of prime factors.", "La maggior parte dei numeri grandi ha molti fattori primi."),
        tr("Every integer above 1 has a prime factor.", "Ogni intero maggiore di 1 ha un fattore primo."),
        tr("The square of an odd number is odd.", "Il quadrato di un numero dispari è dispari."),
        tr("No perfect square ends in a 7.", "Nessun quadrato perfetto finisce per 7."),
      ]}
      wrongNotes={[
        null,
        tr("That one is sharp: name an integer above 1 with no prime factor and it falls. It has a proof, and it is the first half of the fundamental theorem.", "Quella è precisa: nomina un intero maggiore di 1 senza fattori primi e cade. Ha una dimostrazione, ed è la prima metà del teorema fondamentale."),
        tr("Sharp and provable. Write the odd number as 2k+1, square it, and look at what comes out. One even square of an odd number would kill it.", "Precisa e dimostrabile. Scrivi il numero dispari come 2k+1, elevalo al quadrato, e guarda che cosa viene. Un solo quadrato pari di un numero dispari la ucciderebbe."),
        tr("Sharp as well: one perfect square ending in 7 would settle it, and squaring the ten possible last digits proves it in a line.", "Precisa anche lei: un solo quadrato perfetto che finisce per 7 la deciderebbe, ed elevare al quadrato le dieci possibili ultime cifre la dimostra in una riga."),
      ]}
      correct={0}
      explanation={<>
        <ExFacts dark={dark} accent={pal.gold} items={[
          { term:tr("Most, lots, large", "La maggior parte, molti, grandi"), read:tr("name no number and no threshold, so there is nothing to assume at the start and nothing to have reached at the end.", "non nominano nessun numero e nessuna soglia, quindi non c'è niente da assumere all'inizio e niente da raggiungere alla fine.") },
          { term:tr("The other three", "Le altre tre"), read:tr("each say exactly who they are about and exactly what is promised, which is what gives a proof its first and last line.", "dicono ciascuna esattamente di chi parlano ed esattamente che cosa promettono, ed è questo che dà a una dimostrazione la sua prima e la sua ultima riga.") },
        ]}/>
      </>}
      takeaway={<>{tr(<>Before a proof can begin, the claim has to be sharp enough to fail. A sentence that cannot be wrong cannot be proved either.</>, <>Prima che una dimostrazione possa cominciare, l'affermazione deve essere abbastanza precisa da poter fallire. Una frase che non può essere sbagliata non può nemmeno essere dimostrata.</>)}</>}
      hint={tr("Try writing the first line of a proof of each one. For three of them you can say ‘let n be…’ and mean it. For the fourth, ask what you would be allowed to assume.", "Prova a scrivere la prima riga di una dimostrazione di ciascuna. Per tre di loro puoi dire 'sia n…' e intenderlo davvero. Per la quarta, chiediti che cosa potresti dare per scontato.")}
      onAnswer={v=>{if(v){setAns(true)}}}
    />

    {/* A FANNED STACK OF THREE CASE FILES STOOD HERE, READING "build a proof
        yourself", "spot the flaw in a broken argument" and "choose the right
        technique". That is the chapter's own table of contents, announced
        before the reader has done any of it, and the three slides that do
        those things introduce themselves perfectly well when they arrive. */}

    {ans&&<>
    <SlideVerdict dark={dark}/>
    <Next dark={dark} onClick={next} label={tr("Turn a word into something you can compute with →", "Trasforma una parola in qualcosa con cui calcolare →")}/>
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
    {label:tr("Step 1", "Passo 1"),op:"Given",
     text:tr("Let a = b, with a and b non-zero.", "Sia a = b, con a e b diversi da zero."),
     explain:tr("Two names, one non-zero number. Nothing has happened yet and nothing can be wrong yet. The non-zero clause is doing real work: it is what lets the last line divide 2b = b by b, and it is exactly what a − b fails to inherit.", "Due nomi, un numero diverso da zero. Non è ancora successo niente e niente può essere ancora sbagliato. La clausola diverso da zero non è decorativa: è quella che permette all'ultima riga di dividere 2b = b per b, ed è esattamente quello che a − b non eredita."),
     bad:false},
    {label:tr("Step 2", "Passo 2"),op:tr("Multiply both sides by a", "Moltiplica entrambi i lati per a"),
     text:"a · a = a · b  →  a² = ab.",
     explain:tr("Both sides hit with the same a. Two equal things stay equal when you multiply them both by the same number, so this line is as safe as the one above it.", "Entrambi i lati colpiti dalla stessa a. Due cose uguali restano uguali quando le moltiplichi entrambe per lo stesso numero, quindi questa riga è sicura quanto quella sopra."),
     bad:false},
    {label:tr("Step 3", "Passo 3"),op:tr("Subtract b² from both sides", "Sottrai b² da entrambi i lati"),
     text:"a² − b² = ab − b².",
     explain:tr("The same b² taken off both sides, which holds for the same reason the multiplication did. Still nothing to object to.", "Lo stesso b² tolto da entrambi i lati, che vale per la stessa ragione della moltiplicazione. Ancora niente da obiettare."),
     bad:false},
    {label:tr("Step 4", "Passo 4"),op:tr("Factor both sides", "Scomponi entrambi i lati"),
     text:"(a − b)(a + b) = b(a − b).",
     explain:tr("Difference of squares on the left, a b pulled out on the right, and nothing changed value. Before reading on, look hard at the factor now sitting on both sides.", "Differenza di quadrati a sinistra, b raccolto a destra, e niente ha cambiato valore. Prima di andare avanti, guarda bene il fattore che ora sta su entrambi i lati."),
     bad:false},
    {label:tr("Step 5", "Passo 5"),op:tr("Divide both sides by (a − b)", "Dividi entrambi i lati per (a − b)"),
     text:"a + b = b.",
     explain:tr("Cancel (a − b) from both sides. Except step 1 said a = b, so a − b is zero, and this line quietly divides by zero. There is no number system in which that means anything. One move, and every line under it is scrap.", "Semplifica (a − b) da entrambi i lati. Solo che il passo 1 diceva a = b, quindi a − b vale zero, e questa riga divide in silenzio per zero. Non c'è nessun sistema numerico in cui questo voglia dire qualcosa. Una mossa, e ogni riga sotto è da buttare."),
     bad:true},
    {label:tr("Step 6", "Passo 6"),op:"Substitute a = b",
     text:"b + b = b  →  2b = b  →  2 = 1.",
     explain:tr("With a = b this reads 2b = b, so 2 = 1. Absurd, and yet it follows perfectly from step 5. That is the thing worth taking away: the ridiculous line is almost never where the crime happened.", "Con a = b questa si legge 2b = b, quindi 2 = 1. Assurdo, eppure segue perfettamente dal passo 5. È questa la cosa da portarsi via: la riga ridicola non è quasi mai quella dove è stato commesso il crimine."),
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
        fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,color:pal.redT}}>{tr(<>
        A “proof” that 1 = 2
      </>, <>Una "dimostrazione" che 1 = 2</>)}</div>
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
            color:pal.ink,lineHeight:1.6,marginTop:"0.4rem"}}>{tr(<>
            Six steps below get here. Exactly one of them is not legal.
          </>, <>Sei passaggi qui sotto arrivano qui. Esattamente uno non è lecito.</>)}</div>
          <div style={{display:"inline-flex",alignItems:"center",gap:"0.5rem",marginTop:"0.65rem",
            fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
            letterSpacing:"0.08em",textTransform:"uppercase",color:pal.redT,
            background:dark?`${pal.red}22`:`${pal.red}12`,border:`1.5px solid ${pal.red}`,
            borderRadius:20,padding:"0.42rem 1rem"}}>
            <motion.span animate={{scale:[1,1.18,1]}} transition={{duration:1.6,repeat:Infinity,ease:"easeInOut"}}
              style={{display:"inline-block"}}>🔍</motion.span>{tr(<>
            Find the illegal step
          </>, <>Trova il passaggio illecito</>)}</div>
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
                    fontWeight:800,color:pal.redT,letterSpacing:"0.03em"}}>{tr(<>⚠ illegal</>, <>⚠ illecito</>)}</span>}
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
              color:pal.ink,lineHeight:1.6,marginBottom:"0.3rem"}}>{tr(<>
              Which step is the illegal one?
            </>, <>Qual è il passaggio illecito?</>)}</div>
            {/* The gold prompt card is this arena's ask, so Pi's written read
                belongs inside it rather than below the whole exhibit. */}
            {/* This render is what makes `coachTip` visible. Destructured
                without it, every one of these reads is written and never
                seen. */}
            <CoachRead tip={coachTip} answered={guessed!==null} dark={dark} col={pal.gold} id="proof-broken"/>
            <div style={{display:"flex",gap:"0.35rem",flexWrap:"wrap"}}>
              {steps.map((s,i)=>(
                <motion.button key={i} whileHover={{scale:1.05,y:-1,background:dark?"rgba(212,168,32,0.12)":"rgba(212,168,32,0.11)"}} whileTap={{scale:0.94}}
                  onClick={()=>{setGuessed(i);setReaction(i===4?randomVariant(tr(BROKEN_CORRECT, BROKEN_CORRECT_IT),correctMsgRef):randomVariant(tr(BROKEN_WRONG, BROKEN_WRONG_IT),wrongMsgRef))}}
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
                <Coach mood={guessed===4?"correct":"wrong"} message={reaction||(guessed===4?tr("That is the one.", "È quello."):tr("No, and that is a reasonable place to look.", "No, ed è un posto ragionevole dove guardare."))} size={36} showBubble={true} autoSpeak dark={dark}/>
              </div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
                color:pal.ink,lineHeight:1.75}}>
                {guessed===4
                  ?tr("Step 5 is the illegal move. See the full annotation below.", "Il passo 5 è la mossa illecita. Guarda la spiegazione completa qui sotto.")
                  /* The step's own annotation used to be quoted here and
                     then printed again, word for word, in the full
                     annotation one button away. Naming the step is enough:
                     the reason is waiting right below it. */
                  :<>{tr(<>Step {guessed+1} is valid algebra. The illegal move is Step 5, and here is why.</>, <>Il passo {guessed+1} è algebra valida. La mossa illecita è il passo 5, ed ecco perché.</>)}</>}
              </div>
            </div>
            <motion.button whileHover={{scale:1.02,y:-1}} whileTap={{scale:0.97}}
              onClick={()=>setShowSolution(true)}
              style={{width:"100%",padding:"0.7rem",borderRadius:12,border:"none",
                cursor:"pointer",background:pal.redF,color:"#fff",
                fontFamily:"'Fraunces',serif",fontSize:"1.12rem",fontWeight:700}}>{tr(<>
              Show the full explanation →
            </>, <>Mostra la spiegazione completa →</>)}</motion.button>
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
                {tr(<><strong style={{color:pal.redT}}>This is why a proof justifies every operation</strong>,
                and why “it looks right” is never enough. The illegal line was the one that
                looked the most ordinary.
              </>, <><strong style={{color:pal.redT}}>Ecco perché una dimostrazione giustifica ogni operazione</strong>, e perché "sembra giusto" non basta mai. La riga illecita era quella dall'aria più normale.</>)}</div>
            </div>
            {onDone&&<motion.button whileHover={{scale:1.02,y:-1}} whileTap={{scale:0.97}}
              onClick={onDone}
              style={{width:"100%",padding:"0.75rem",borderRadius:12,border:"none",
                cursor:"pointer",background:pal.blueF,color:"#fff",
                fontFamily:"'Fraunces',serif",fontSize:"1.12rem",fontWeight:700,
                boxShadow:`0 4px 14px ${pal.blue}44`}}>{tr(<>
              Continue →
            </>, <>Continua →</>)}</motion.button>}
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
    {label:tr("Define", "Definisci"),phase:"Setup",
     prompt:tr("a and b are ‘any two even numbers.’ By definition, a number is even if it equals 2 times some integer. How should you write a and b so the argument works for every even pair at once, not just one example?", "a e b sono 'due numeri pari qualsiasi.' Per definizione, un numero è pari se è uguale a 2 per un intero. Come dovresti scrivere a e b perché l'argomento funzioni per ogni coppia di pari insieme, non solo per un esempio?"),
     options:[tr("a = 2m and b = 2n, where m and n are integers.", "a = 2m e b = 2n, dove m e n sono interi."),
              tr("a = 2 and b = 2, since both must be even.", "a = 2 e b = 2, visto che devono essere entrambi pari."),
              tr("a = m and b = n, for any two numbers m and n.", "a = m e b = n, per due numeri qualsiasi m e n.")],
     correct:0,
     wrongNotes:[
      null,
      tr("That picks one even pair out of all of them. The argument has to hold for every even pair at once, which is what a letter does and a single number cannot.", "Quello sceglie una coppia di pari tra tutte. L'argomento deve valere per ogni coppia di pari insieme, che è quello che fa una lettera e un singolo numero non può fare."),
      tr("That says a and b are numbers, which was never in doubt. Nothing in it says EVEN, and the whole claim rests on what being even forces.", "Quello dice che a e b sono numeri, cosa mai messa in dubbio. Niente lì dice PARI, e tutta l'affermazione poggia su quello che l'essere pari impone."),
     ],
     // The encoding leads and the definition of even follows it: the encoding
     // is the whole move, and what makes it a move is that m is not a number.
     text:<>{tr(<>Write <strong>a = 2m</strong> and <strong>b = 2n</strong>, with m and n integers. The trick happens in one line: m is not some number, it is any of them, so those two expressions have already caught every even pair there will ever be.</>, <>Scrivi <strong>a = 2m</strong> e <strong>b = 2n</strong>, con m e n interi. Il trucco avviene in una riga: m non è un numero qualunque, è uno qualsiasi di loro, quindi quelle due espressioni hanno già catturato ogni coppia di pari che esisterà mai.</>)}</>},
    {label:tr("Compute", "Calcola"),phase:"Argument",
     prompt:tr("Add them: a + b = 2m + 2n. What’s the useful next move, to get this into the shape ‘even number’ actually means?", "Sommali: a + b = 2m + 2n. Qual è la mossa utile successiva, per portarlo nella forma che 'numero pari' vuol dire davvero?"),
     options:[tr("Factor out the 2: a + b = 2(m + n).", "Raccogli il 2: a + b = 2(m + n)."),
              tr("Divide both sides by 2 to simplify.", "Dividi entrambi i lati per 2 per semplificare."),
              tr("Substitute m = n, since they’re both just integers.", "Sostituisci m = n, visto che sono entrambi solo interi.")],
     correct:0,
     wrongNotes:[
      null,
      tr("Dividing leaves m + n, which is an integer and no longer the sum you are proving anything about. You want a + b to LOOK even, not to disappear.", "Dividere lascia m + n, che è un intero e non è più la somma su cui stai dimostrando qualcosa. Vuoi che a + b SEMBRI pari, non che sparisca."),
      tr("m and n are independent, and setting them equal quietly narrows the claim to pairs of equal evens. A proof may never add a condition nobody gave it.", "m e n sono indipendenti, e porli uguali restringe in silenzio l'affermazione alle coppie di pari uguali. Una dimostrazione non può mai aggiungere una condizione che nessuno le ha dato."),
     ],
     text:<>{tr(<>Add them: a + b = 2m + 2n, then pull the 2 out front: <strong>a + b = 2(m + n)</strong>. You are not tidying up here, you are steering it into the shape the word even is written in.</>, <>Sommali: a + b = 2m + 2n, poi porta il 2 davanti: <strong>a + b = 2(m + n)</strong>. Non stai mettendo in ordine, la stai guidando nella forma in cui è scritta la parola pari.</>)}</>},
    {label:tr("Conclude", "Concludi"),phase:"Conclusion",
     prompt:tr("m and n are integers, so m + n is too. What does that let you conclude about a + b?", "m e n sono interi, quindi lo è anche m + n. Che cosa ti permette di concludere su a + b?"),
     options:[tr("a + b equals 2 times an integer, exactly the definition of even.", "a + b è uguale a 2 per un intero, esattamente la definizione di pari."),
              tr("a + b is odd, since 2(m+n) always has a leftover +n term.", "a + b è dispari, perché 2(m+n) ha sempre un termine +n che avanza."),
              tr("Nothing yet; this would still need to be checked for specific m and n.", "Niente ancora; andrebbe comunque verificato per m e n specifici.")],
     correct:0,
     wrongNotes:[
      null,
      tr("There is no leftover: the 2 came out of both terms, so nothing sits outside the bracket. Odd is 2 times an integer PLUS ONE, and there is no plus one here.", "Non avanza niente: il 2 è uscito da entrambi i termini, quindi fuori dalla parentesi non c'è niente. Dispari è 2 per un intero PIÙ UNO, e qui non c'è nessun più uno."),
      tr("There is nothing left to check. m + n is an integer whatever m and n were, so this line already covers every even pair at once.", "Non resta niente da verificare. m + n è un intero qualunque fossero m e n, quindi questa riga copre già ogni coppia di pari insieme."),
     ],
     text:tr("m + n is an integer, because integers added to integers are. So a + b is 2 times an integer, which is what even means, and it is done. Every even pair there is, and you never checked a single one of them.", "m + n è un intero, perché interi sommati a interi lo sono. Quindi a + b è 2 per un intero, che è il significato di pari, ed è fatta. Ogni coppia di pari che esiste, e non ne hai controllata nemmeno una.")},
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
       text:tr("You can press these all day. Only one of them will ever decide anything.", "Puoi premere questi tutto il giorno. Solo uno deciderà mai qualcosa.")},
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}}>
      <div className="kaus-eyebrow" style={{display:"flex",alignItems:"center",gap:"0.55rem",marginBottom:"1.3rem"}}>
        <div style={{width:"20px",height:"3px",borderRadius:"2px",background:pal.blue,flexShrink:0}}/>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,
          color:pal.blueT,textTransform:"uppercase",letterSpacing:"0.15em"}}>{tr(<>
          What is a proof?
        </>, <>Che cos'è una dimostrazione?</>)}</div>
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.75rem,7.2vw,2.3rem)",fontWeight:800,
        color:pal.ink,lineHeight:1.2,letterSpacing:"-0.02em",marginBottom:"1rem"}}>{tr(<>
        One example proves nothing.<br/>
        <span style={{color:pal.blueT}}>One counterexample destroys everything.</span></>, <>Un esempio non dimostra niente.<br/><span style={{color:pal.blueT}}>Un controesempio distrugge tutto.</span></>)}
      </div>
      {/* THE THREAD: this slide opens from what the last one left behind. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.24rem,4vw,1.34rem)",
        fontWeight:500,color:pal.ink,lineHeight:1.6,
        marginTop:"0.75rem",marginBottom:"1rem",
        padding:"0.85rem 1rem",borderRadius:14,
        borderLeft:`5px solid ${pal.sand}`,
        background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>{tr(<>
        A chain so tight the conclusion has no choice: that was the promise. The quickest way to feel why is to watch <b style={{color:pal.sandT,fontWeight:800}}>a pile of agreeable examples fail to be a chain at all</b>.
      </>, <>Una catena così stretta che la conclusione non ha scelta: questa era la promessa. Il modo più veloce per sentire perché è guardare <b style={{color:pal.sandT,fontWeight:800}}>una pila di esempi favorevoli che non riesce affatto a essere una catena</b>.</>)}</div>

      {/* The claim is the hero object and the evidence is DRAWN: four
          confirmations in teal, then 9 arriving in red with its own
          factorisation underneath. The asymmetry the slide is about, that ten
          ticks lose to one cross, is visible without reading a word. */}
      <div style={{textAlign:"center",padding:"1rem 0.9rem 0.9rem",borderRadius:12,
        marginBottom:"0.9rem",border:`2px solid ${pal.blue}45`,
        background:dark?`${pal.blue}0c`:`${pal.blue}06`}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
          letterSpacing:"0.12em",textTransform:"uppercase",color:pal.blueT,marginBottom:"0.5rem"}}>{tr(<>
          The claim
        </>, <>L'affermazione</>)}</div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.75rem,7.2vw,2.3rem)",fontWeight:700,
          color:pal.ink,lineHeight:1.25,letterSpacing:"-0.015em",marginBottom:"0.9rem"}}>{tr(<>
          All odd numbers are prime
        </>, <>Tutti i numeri dispari sono primi</>)}</div>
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
                aria-label={tried?`${n}: ${ok?tr("prime", "primo"):tr("not prime, ", "non primo, ")+why}`:tr(`Test ${n}`, `Prova ${n}`)}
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
            ? tr("Test them. Tap an odd number and see whether it is prime.", "Mettili alla prova. Tocca un numero dispari e guarda se è primo.")
            : tr(`${oddTried.length} tested, all prime so far. Keep going, or decide the claim is safe.`, `${oddTried.length} provati, finora tutti primi. Vai avanti, o decidi che l'affermazione è al sicuro.`)}
        </div>}
        {oddDead&&<motion.div initial={{opacity:0,y:4}} animate={{opacity:1,y:0}}
          style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,
            color:pal.redT,marginTop:"0.8rem",lineHeight:1.5}}>
          {oddTried.length>1
            ? tr(`${oddTried.length-1} confirmation${oddTried.length>2?"s":""}, then one that is not prime. The claim is dead, forever.`, `${oddTried.length-1} ${oddTried.length>2?"conferme":"conferma"}, poi uno che non è primo. L'affermazione è morta, per sempre.`)
            : tr("One number that is not prime, and the claim is dead, forever.", "Un numero che non è primo, e l'affermazione è morta, per sempre.")}
        </motion.div>}
      </div>

      {oddDead&&<>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
        lineHeight:1.75,marginBottom:"1rem",padding:"0.75rem 1rem",borderRadius:12,
        background:dark?`${pal.blue}0e`:`${pal.blue}07`,borderLeft:`3px solid ${pal.blue}`}}>{tr(<>
        The first rule of mathematical thinking:
        <strong style={{color:pal.blueT}}> no number of confirming examples proves a universal
        claim.</strong> A single counterexample disproves one instantly. Check ten more odd
        primes if you like: it changes nothing either way.
      </>, <>La prima regola del pensiero matematico:<strong style={{color:pal.blueT}}> nessun numero di esempi favorevoli dimostra un'affermazione universale.</strong> Un solo controesempio ne smentisce una all'istante. Controlla altri dieci primi dispari se vuoi: non cambia niente, in nessuna direzione.</>)}</div>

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
          fontSize:"1.12rem",fontWeight:800,letterSpacing:"0.06em",color:pal.goldT}}>{tr(<>
          Why the asymmetry exists at all
        </>, <>Perché esiste proprio questa asimmetria</>)}</div>
        <div style={{padding:"1rem",background:dark?"rgba(0,0,0,0.15)":"#fff"}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:700,
            color:pal.ink,lineHeight:1.45,marginBottom:"0.85rem"}}>{tr(<>
            It is not about examples. It is about{" "}
            <span style={{color:pal.goldT}}>which word the claim starts with</span>.
          </>, <>Non riguarda gli esempi. Riguarda <span style={{color:pal.goldT}}>la parola con cui comincia l'affermazione</span>.</>)}</div>
          <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(230px, 100%), 1fr))",gap:"0.55rem"}}>
            {[
              {q:tr("every", "ogni"),sym:"∀",col:pal.blue,
               head:tr("Every x has the property", "Ogni x ha la proprietà"),
               prove:<>{tr(<>needs an <b style={{color:pal.blueT}}>argument</b> covering all x</>, <>ha bisogno di un <b style={{color:pal.blueT}}>argomento</b> che copra tutte le x</>)}</>,
               kill:<>{tr(<>one example <b style={{color:pal.blueT}}>kills</b> it</>, <>un esempio la <b style={{color:pal.blueT}}>uccide</b></>)}</>},
              {q:tr("some", "qualche"),sym:"∃",col:pal.teal,
               head:tr("Some x has the property", "Qualche x ha la proprietà"),
               prove:<>{tr(<>one example <b style={{color:pal.tealT}}>proves</b> it outright</>, <>un esempio la <b style={{color:pal.tealT}}>dimostra</b> e basta</>)}</>,
               kill:<>{tr(<>needs an <b style={{color:pal.tealT}}>argument</b> to kill it</>, <>ha bisogno di un <b style={{color:pal.tealT}}>argomento</b> per ucciderla</>)}</>},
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
            color:pal.ink,lineHeight:1.72}}>{tr(<>
            The two rows are mirror images, because <b style={{color:pal.goldT}}>disproving an
            “every” claim is proving a “some” claim</b>: the number you found is exactly the
            witness that some odd number is not prime. The example did not become worthless, it changed jobs.
          </>, <>Le due righe sono immagini speculari, perché <b style={{color:pal.goldT}}>smentire un'affermazione con "ogni" è dimostrare un'affermazione con "qualche"</b>: il numero che hai trovato è esattamente il testimone che qualche numero dispari non è primo. L'esempio non è diventato inutile, ha cambiato lavoro.</>)}</div>
          <div style={{marginTop:"0.5rem",fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
            fontWeight:600,color:pal.ink,lineHeight:1.7}}>{tr(<>
            So before you decide whether to hunt for examples, read the first word of the claim.
            It tells you whether an example would be a proof or only a rumour.
          </>, <>Quindi prima di decidere se andare a caccia di esempi, leggi la prima parola dell'affermazione. Ti dice se un esempio sarebbe una dimostrazione o solo una voce di corridoio.</>)}</div>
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
        fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,color:pal.blueT}}>{tr(<>
        What a proof actually is
      </>, <>Che cos'è davvero una dimostrazione</>)}</div>
      <div style={{padding:"0.9rem 1rem",background:dark?"#0e0c18":"#fafaff",
        display:"flex",flexDirection:"column",gap:"0.55rem"}}>
        {/* The module's own definition of its subject, so the definition is
            the hero and the three clauses that actually bite (nothing on
            faith, nothing on intuition, every step challengeable) are chips
            rather than an afterthought at the end of five uniform lines. The
            word `axiom` keeps the blue it wears everywhere else here. */}
        <div style={{textAlign:"center",padding:"0.3rem 0 0.2rem"}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
            letterSpacing:"0.12em",textTransform:"uppercase",color:pal.blueT,marginBottom:"0.5rem"}}>{tr(<>
            Definition
          </>, <>Definizione</>)}</div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",fontWeight:700,
            color:pal.ink,lineHeight:1.4,letterSpacing:"-0.01em"}}>{tr(<>
            A finite chain of statements where each one is{" "}
            <span style={{color:pal.blueT,fontWeight:800}}>forced</span> by the ones before it,
            starting from <span style={{color:pal.blueT,fontWeight:800}}>axioms</span>.
          </>, <>Una catena finita di enunciati in cui ognuno è <span style={{color:pal.blueT,fontWeight:800}}>obbligato</span> da quelli prima, partendo dagli <span style={{color:pal.blueT,fontWeight:800}}>assiomi</span>.</>)}</div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:600,color:pal.ink,
            lineHeight:1.65,marginTop:"0.45rem"}}>{tr(<>
            Axioms are the statements a field agrees to accept without proof. Everything
            else has to be earned from them.
          </>, <>Gli assiomi sono gli enunciati che una disciplina sceglie di accettare senza dimostrazione. Tutto il resto va guadagnato a partire da loro.</>)}</div>
        </div>
        <div style={{display:"flex",gap:"0.4rem",flexWrap:"wrap"}}>
          {[
            {icon:"🚫",t:<>{tr(<>Nothing is taken on <b style={{color:pal.blueT}}>faith</b></>, <>Niente è preso per <b style={{color:pal.blueT}}>fede</b></>)}</>},
            {icon:"🧊",t:<>{tr(<>Nothing rests on <b style={{color:pal.blueT}}>intuition</b></>, <>Niente poggia sull'<b style={{color:pal.blueT}}>intuizione</b></>)}</>},
            {icon:"⚖️",t:<>{tr(<>Every step can be <b style={{color:pal.blueT}}>challenged</b></>, <>Ogni passaggio può essere <b style={{color:pal.blueT}}>contestato</b></>)}</>},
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
          fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.72}}>{tr(<>
          Those two sit awkwardly together, and that is worth facing now rather than later:{" "}
          <b style={{color:pal.blueT}}>axioms are accepted without proof</b>, and the chip
          above says nothing is taken on faith. Both are right, because a proof never claims
          its conclusion is <i>true</i>. It claims the conclusion{" "}
          <b style={{color:pal.blueT}}>follows</b>.
          </>, <>Quelle due stanno scomode insieme, e vale la pena affrontarlo adesso invece che dopo: <b style={{color:pal.blueT}}>gli assiomi si accettano senza dimostrazione</b>, e il riquadro qui sopra dice che niente è preso per fede. Hanno ragione entrambe, perché una dimostrazione non sostiene mai che la sua conclusione sia <i>vera</i>. Sostiene che la conclusione <b style={{color:pal.blueT}}>segue</b>.</>)}{/* THE SHAPE OF A THEOREM, DRAWN. The sentence said every theorem
              in mathematics reads "if these axioms, then this, and that
              conditional is what gets proved" — a conditional is two boxes
              and an arrow, and which part carries the proof is the whole
              point being made. Said as a line of prose it was the fourth
              clause of a long paragraph; here the arrow is the thing the
              eye lands on. */}
          <div style={{display:"flex",alignItems:"center",justifyContent:"center",
            flexWrap:"wrap",gap:"0.45rem",marginTop:"0.7rem",marginBottom:"0.35rem"}}>
            {tr(<><span style={{padding:"0.45rem 0.8rem",borderRadius:10,
              border:`1.5px solid ${pal.blue}66`,background:dark?`${pal.blue}14`:`${pal.blue}0a`,
              fontFamily:"'DM Mono',monospace",fontSize:"1.08rem",fontWeight:700,
              color:pal.ink}}>if these axioms</span>
            <span aria-hidden="true" style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",
              fontWeight:800,color:pal.blueT}}>→</span>
            <span style={{padding:"0.45rem 0.8rem",borderRadius:10,
              border:`1.5px solid ${pal.blue}66`,background:dark?`${pal.blue}14`:`${pal.blue}0a`,
              fontFamily:"'DM Mono',monospace",fontSize:"1.08rem",fontWeight:700,
              color:pal.ink}}>then this</span></>, <><span style={{padding:"0.45rem 0.8rem",borderRadius:10,
              border:`1.5px solid ${pal.blue}66`,background:dark?`${pal.blue}14`:`${pal.blue}0a`,
              fontFamily:"'DM Mono',monospace",fontSize:"1.08rem",fontWeight:700,
              color:pal.ink}}>se questi assiomi</span><span aria-hidden="true" style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",
              fontWeight:800,color:pal.blueT}}>→</span><span style={{padding:"0.45rem 0.8rem",borderRadius:10,
              border:`1.5px solid ${pal.blue}66`,background:dark?`${pal.blue}14`:`${pal.blue}0a`,
              fontFamily:"'DM Mono',monospace",fontSize:"1.08rem",fontWeight:700,
              color:pal.ink}}>allora questo</span></>)}
          </div>
          <div style={{textAlign:"center",fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
            color:pal.ink2,lineHeight:1.6,marginBottom:"0.3rem"}}>{tr(<>
            Every theorem in mathematics is that sentence, and it is the arrow that gets
            proved beyond argument, never the box on the right.
          </>, <>Ogni teorema della matematica è quella frase, ed è la freccia a essere dimostrata al di là di ogni discussione, mai il riquadro a destra.</>)}</div>
          <div style={{marginTop:"0.45rem"}}>{tr(<>
            So an axiom is not something anybody believes on faith, it is something somebody{" "}
            <b style={{color:pal.blueT}}>declares</b>, out loud, where you can see it and
            object to it. You have already watched that go the other way: in Euclidean
            Geometry, swapping the fifth postulate for a different one did not break anything.
            It built a second geometry, just as valid, and the universe turned out to run on
            that one.
          </>, <>Quindi un assioma non è qualcosa a cui qualcuno crede per fede, è qualcosa che qualcuno <b style={{color:pal.blueT}}>dichiara</b>, ad alta voce, dove puoi vederlo e contestarlo. L'hai già visto andare nell'altra direzione: in Geometria euclidea, sostituire il quinto postulato con un altro non ha rotto niente. Ha costruito una seconda geometria, altrettanto valida, e l'universo si è rivelato funzionare su quella.</>)}</div>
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
            fontSize:"1.03rem",fontWeight:700}}>{tr(<>✓ Show me what a proof looks like</>, <>✓ Fammi vedere com'è fatta una dimostrazione</>)}</div>
        ) : (
          <motion.button whileHover={{scale:1.02,y:-1}} whileTap={{scale:0.97}}
            onClick={()=>setStep(1)}
            style={{width:"100%",padding:"0.75rem",borderRadius:12,border:"none",cursor:"pointer",
              background:pal.blueF,color:"#fff",fontFamily:"'Fraunces',serif",
              fontSize:"1.12rem",fontWeight:700,boxShadow:`0 4px 14px ${pal.blue}44`}}>{tr(<>
            Show me what a proof looks like →
          </>, <>Fammi vedere com'è fatta una dimostrazione →</>)}</motion.button>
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
        fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,color:pal.tealT}}>{tr(<>
        Your first proof, built step by step
      </>, <>La tua prima dimostrazione, costruita passo per passo</>)}</div>
      <div style={{padding:"0.9rem 1rem",background:dark?"rgba(0,0,0,0.12)":"#fff",
        display:"flex",flexDirection:"column",gap:"0.45rem"}}>
        {/* The claim is the object this block is about, so it is the hero;
            the doubt it has to answer is one line; and the stage direction is
            a pill on the control itself. */}
        <div style={{textAlign:"center",marginBottom:"0.4rem"}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
            letterSpacing:"0.12em",textTransform:"uppercase",color:pal.tealT,marginBottom:"0.4rem"}}>{tr(<>
            Claim
          </>, <>Affermazione</>)}</div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.75rem,7.2vw,2.3rem)",fontWeight:700,
            color:pal.ink,lineHeight:1.25,letterSpacing:"-0.015em"}}>{tr(<>
            even + even = <span style={{color:pal.tealT,fontWeight:800}}>even</span></>, <>pari + pari = <span style={{color:pal.tealT,fontWeight:800}}>pari</span></>)}
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:600,
            color:pal.ink,lineHeight:1.6,marginTop:"0.5rem",textAlign:"left"}}>{tr(<>
            You have seen it a thousand times. But how do you know it holds for
            <em> every</em> pair, including two numbers with billions of digits?
          </>, <>L'hai vista mille volte. Ma come fai a sapere che vale per<em> ogni</em> coppia, compresi due numeri con miliardi di cifre?</>)}</div>
          <div style={{display:"inline-flex",alignItems:"center",gap:"0.5rem",marginTop:"0.7rem",
            fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
            letterSpacing:"0.08em",textTransform:"uppercase",color:pal.tealT,
            background:dark?`${pal.teal}22`:`${pal.teal}12`,border:`1.5px solid ${pal.teal}`,
            borderRadius:20,padding:"0.42rem 1rem"}}>
            <motion.span animate={{x:[0,4,0]}} transition={{duration:1.5,repeat:Infinity,ease:"easeInOut"}}
              style={{display:"inline-block"}}>▸</motion.span>{tr(<>
            Pick each move
          </>, <>Scegli ogni mossa</>)}</div>
        </div>
        {/* The slide has just shown that four confirmations lose to one 9;
            the hand-over says so and points the reader at the one thing
            examples cannot do. */}
        <DecisionProof dark={dark} pal={pal} steps={evenSumSteps} accent={pal.teal}
          flavour="build" topic={tr("Your first proof", "La tua prima dimostrazione")}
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
              answer is behind it. */}{tr(<>
          See a proof break down →
            </>, <>Guarda una dimostrazione crollare →</>)}</motion.button>}
          </>}/>
      </div>
    </div>
    </motion.div>}

    {/* Step 2: a broken proof, interactive reveal plus challenge */}
    {step>=2&&<motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}>
    {/* `trap` is literal here: the exhibit is rigged, and saying so up front
        turns reading six steps into hunting through them. */}
    <BrokenProof dark={dark} onDone={()=>setStep(3)}
      flavour="trap" topic={tr("The illegal step", "Il passaggio illecito")}
      coachTip={tr("Five of the six lines are ordinary school algebra. The illegal one is ordinary too, which is why it has to be checked against what step 1 said rather than against how it looks.", "Cinque delle sei righe sono normale algebra scolastica. Anche quella illecita è normale, ed è per questo che va confrontata con quello che diceva il passo 1 invece che con il suo aspetto.")}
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
      topic={tr("Evidence vs proof", "Indizi contro dimostrazione")}
      flavour="last"
      coachTip={tr("All three are true. Two of them lean on something you would still have to prove; only one finishes itself as you read it.", "Sono vere tutte e tre. Due si appoggiano a qualcosa che andrebbe ancora dimostrato; solo una si chiude da sola mentre la leggi.")}
      q={tr("Which of these three is a proof that every multiple of 6 is even?", "Quale di queste tre è una dimostrazione che ogni multiplo di 6 è pari?")}
      options={[
        tr('Let n be any integer. Then 6n = 2·(3n). Since 3n is an integer, 6n is divisible by 2, so it is even. This covers every multiple of 6.', "Sia n un intero qualsiasi. Allora 6n = 2·(3n). Siccome 3n è un intero, 6n è divisibile per 2, quindi è pari. Questo copre ogni multiplo di 6."),
        tr('I checked: 6, 12, 18, 24, 30, 36, 42, 48, 54, 60. All even. The pattern is clear.', "Ho controllato: 6, 12, 18, 24, 30, 36, 42, 48, 54, 60. Tutti pari. Lo schema è chiaro."),
        tr('Multiples of 6 end in 2, 4, 6, 8, or 0, and numbers ending in those digits are always even.', "I multipli di 6 finiscono per 2, 4, 6, 8 o 0, e i numeri che finiscono con quelle cifre sono sempre pari."),
      ]}
      wrongNotes={[
        null,
        tr("Ten cases out of infinitely many. However many more you add, the next multiple of 6 is still untested, and a proof has to cover all of them at once.", "Dieci casi su infiniti. Per quanti ne aggiungi, il prossimo multiplo di 6 è ancora non provato, e una dimostrazione deve coprirli tutti insieme."),
        tr("The conclusion is right and the first claim is the unproved one: why DO multiples of 6 end in exactly those digits? That is the part carrying the weight, and it was assumed.", "La conclusione è giusta e la prima affermazione è quella non dimostrata: perché i multipli di 6 finiscono PROPRIO con quelle cifre? È quella la parte che regge il peso, ed è stata data per scontata."),
      ]}
      correct={0}
      explanation={<>
        <ExFormula dark={dark} accent={pal.gold} formula="6n = 2·(3n)"
          caption={<>{tr(<>3n is an integer, so the whole thing is 2 times an integer, which is the
            definition of even. One line, and it has already covered every multiple of 6.</>, <>3n è un intero, quindi il tutto è 2 per un intero, che è la definizione di pari. Una riga, e ha già coperto ogni multiplo di 6.</>)}</>}/>
        <ExFacts dark={dark} accent={pal.gold} items={[
          { term:tr("Ten numbers", "Dieci numeri"), read:tr("check ten of infinitely many cases. The claim starts with EVERY, and an every-claim is a promise about cases nobody can finish listing, which is why one letter closes it and a thousand numbers cannot.", "controllano dieci casi su infiniti. L'affermazione comincia con OGNI, e un'affermazione con ogni è una promessa su casi che nessuno può finire di elencare, ed è per questo che una lettera la chiude e mille numeri no.") },
          { term:tr("Last digits", "Le ultime cifre"), read:tr("are correct but unfinished, because why multiples of 6 end in 2, 4, 6, 8, 0 is as much work as the original question.", "sono corrette ma incomplete, perché capire perché i multipli di 6 finiscono per 2, 4, 6, 8, 0 è tanto lavoro quanto la domanda di partenza.") },
        ]}/>
      </>}
      takeaway={<>{tr(<>A letter standing for “any one of them” is what turns a check into a proof, because the argument never touches a specific value and so cannot run out of them.</>, <>Una lettera che sta per "uno qualsiasi di loro" è ciò che trasforma una verifica in una dimostrazione, perché l'argomento non tocca mai un valore specifico e quindi non può restarne senza.</>)}</>}
      hint={tr("One of these checks ten numbers and stops. One quotes a fact about last digits that nobody here has proved. One argues about a multiple of 6 it never has to name. Ask which of the three leaves nothing owing.", "Una di queste controlla dieci numeri e si ferma. Una cita un fatto sulle ultime cifre che nessuno qui ha dimostrato. Una ragiona su un multiplo di 6 che non deve mai nominare. Chiediti quale delle tre non lascia niente in sospeso.")}
      onAnswer={v=>{if(v){pi.clearWrong();setAns(true)}else{pi.bumpWrong(tr("Ask what the claim promises: it says EVERY multiple of 6. So the argument has to hold for a multiple of 6 you have never seen. Write one down without choosing it, 6n, and see what you can say about it.", "Chiediti che cosa promette l'affermazione: dice OGNI multiplo di 6. Quindi l'argomento deve valere per un multiplo di 6 che non hai mai visto. Scrivine uno senza sceglierlo, 6n, e guarda che cosa puoi dire su di lui."))}}}
    />}

    {step>=3&&ans&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(68,51,204,0.1)":"rgba(68,51,204,0.11)",
        border:`1.5px solid ${pal.blue}`,fontFamily:"'Fraunces',serif",
        fontSize:"1.3rem",color:pal.ink,lineHeight:1.72}}>
        {/* The load-bearing fragment of the closing recap carries the
            slide's accent and real weight, so a reader skimming gets the
            point from the highlights alone. */}{tr(<>
        A proof is a chain where each link is <strong style={{color:pal.blueT}}>forced</strong> by
        the last. No examples, no intuition, no authority, just logic.{" "}
        <span style={{fontWeight:700}}>One broken link destroys the whole chain.</span>{" "}
        One valid chain proves the claim for <strong style={{color:pal.blueT}}>every case that
        will ever exist</strong>.
      </>, <>Una dimostrazione è una catena in cui ogni anello è <strong style={{color:pal.blueT}}>obbligato</strong> dal precedente. Niente esempi, niente intuizione, niente autorità, solo logica. <span style={{fontWeight:700}}>Un anello rotto distrugge tutta la catena.</span> Una catena valida dimostra l'affermazione per <strong style={{color:pal.blueT}}>ogni caso che esisterà mai</strong>.</>)}</div>
      <Badge dark={dark} label={tr("proof · axiom · counterexample · logical necessity · universal claim", "dimostrazione · assioma · controesempio · necessità logica · affermazione universale")}/>
      <SlideVerdict dark={dark}/>
      <Next dark={dark} onClick={next} label={tr("The language built for it →", "Il linguaggio costruito apposta →")}/>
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
        ? tr("Three circles down the left, and three lines running from them to the right. All three arrive at the same single large circle: one target serving every one of them.", "Tre cerchi lungo il lato sinistro, e tre linee che vanno da loro verso destra. Tutte e tre arrivano allo stesso unico cerchio grande: un bersaglio che serve tutti loro.")
        : tr("Three circles down the left, and three lines running straight across to the right. Each one arrives at its own separate circle, in its own colour: three targets, one for each.", "Tre cerchi lungo il lato sinistro, e tre linee che vanno dritte verso destra. Ognuna arriva al proprio cerchio separato, del proprio colore: tre bersagli, uno per ciascuno.")}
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
    {group:tr("how much is being claimed", "quanto si sta affermando"),
     why:tr("Every theorem opens by saying how far it reaches. These two settle that, and nothing else on the line can.", "Ogni teorema si apre dicendo fin dove arriva. Questi due lo stabiliscono, e niente altro nella riga può farlo."),
     items:[
      {sym:"∀x",read:tr("for all x", "per ogni x"),
       meaning:tr("Every object in the set satisfies this. No exceptions allowed.", "Ogni oggetto dell'insieme soddisfa questa cosa. Nessuna eccezione ammessa."),
       ex:tr('∀n ∈ ℤ: n² ≥ 0   (every integer, squared, is non-negative)', "∀n ∈ ℤ: n² ≥ 0   (ogni intero, al quadrato, è non negativo)"),
       use:tr("The most common opener of a theorem.", "L'apertura più comune di un teorema.")},
      {sym:"∃x",read:tr("there exists an x", "esiste una x"),
       meaning:tr("At least one object satisfies it, and you never have to say which.", "Almeno un oggetto la soddisfa, e non devi mai dire quale."),
       ex:'∃x ∈ ℝ: x² = 2   (namely √2)'},
     ]},
    {group:tr("how conditions are built", "come si costruiscono le condizioni"),
     why:tr("The hypothesis of a theorem is rarely one condition. These three join them together, and deny them.", "L'ipotesi di un teorema è raramente una condizione sola. Questi tre le uniscono, e le negano."),
     items:[
      {sym:"∧",read:tr("and", "e"),
       meaning:tr("Both conditions hold at once.", "Entrambe le condizioni valgono insieme."),
       ex:tr('x > 0 ∧ x < 1   (x strictly between 0 and 1, both bounds binding)', "x > 0 ∧ x < 1   (x strettamente tra 0 e 1, entrambi i limiti vincolanti)")},
      {sym:"∨",read:tr("or", "o"),
       meaning:tr("At least one holds, possibly both. Mathematical or is inclusive.", "Ne vale almeno una, forse entrambe. L'o matematico è inclusivo."),
       ex:tr('n is even ∨ n is odd   (every integer satisfies at least one)', "n è pari ∨ n è dispari   (ogni intero ne soddisfa almeno una)")},
      {sym:"¬P",read:tr("not P", "non P"),
       meaning:tr("P is false.", "P è falsa."),
       ex:tr('¬(n is prime)   (for n ≥ 2: n is composite)', "¬(n è primo)   (per n ≥ 2: n è composto)")},
     ]},
    {group:tr("what follows from what", "che cosa segue da che cosa"),
     why:tr("A proof is a chain. These three say which way each link points, and where the chain is allowed to stop.", "Una dimostrazione è una catena. Questi tre dicono verso dove punta ogni anello, e dove la catena può fermarsi."),
     items:[
      {sym:"P ⟹ Q",read:tr("P implies Q", "P implica Q"),
       meaning:tr("Whenever P is true, Q must be too. P is the hypothesis, Q the conclusion.", "Ogni volta che P è vera, deve esserlo anche Q. P è l'ipotesi, Q la conclusione."),
       ex:tr('x divisible by 4 ⟹ x even   (a factor of 4 forces a factor of 2)', "x divisibile per 4 ⟹ x pari   (un fattore 4 obbliga un fattore 2)"),
       use:tr("The backbone of every proof: you are given P and have to earn Q.", "La spina dorsale di ogni dimostrazione: ti viene dato P e devi guadagnarti Q.")},
      {sym:"P ⟺ Q",read:tr("P if and only if Q", "P se e solo se Q"),
       meaning:tr("Each one forces the other, in both directions.", "Ognuna obbliga l'altra, in entrambe le direzioni."),
       ex:tr('n even ⟺ n² even   (either fact hands you the other)', "n pari ⟺ n² pari   (ciascuno dei due fatti ti dà l'altro)"),
       use:tr("Costs two proofs, one per direction. Never assume the second is free.", "Costa due dimostrazioni, una per direzione. Non dare mai per scontato che la seconda sia gratis.")},
      {sym:"∴",read:tr("therefore", "quindi"),
       meaning:tr("What follows is forced by what came before.", "Quello che segue è obbligato da quello che è venuto prima."),
       ex:tr('a = 2m, b = 2n  ∴  a+b = 2(m+n), which is even', "a = 2m, b = 2n  ∴  a+b = 2(m+n), che è pari"),
       use:tr("Marks the moment the proof lands. Nothing new may enter after it.", "Segna il momento in cui la dimostrazione arriva in fondo. Dopo non può entrare niente di nuovo.")},
     ]},
  ]

  // The two negation equivalences, each with its cell left open. `ans` is
  // the quantifier the negation leaves behind; the reader supplies it.
  const negRows=[
    {from:"¬(∀x: P(x))",cell:"∃",col:pal.blue,
     read:tr("To deny that every x works, you only have to produce one x that fails.", "Per negare che ogni x funzioni, devi solo trovare una x per cui non vale."),
     eg:<>{tr(<>“all odd numbers are prime” is denied by the single number <b style={{color:pal.blueT}}>9</b>.</>, <>"tutti i numeri dispari sono primi" è smentita dal solo numero <b style={{color:pal.blueT}}>9</b>.</>)}</>},
    {from:"¬(∃x: P(x))",cell:"∀",col:pal.teal,
     read:tr("To deny that some x works, you have to rule out every single x.", "Per negare che qualche x funzioni, devi escludere ogni singola x."),
     eg:<>{tr(<>“<b style={{color:pal.tealT}}>no</b> fraction squares to 2” has to rule out every fraction at once, which is why its proof argues about an unnamed a/b and never about a particular one.</>, <>"<b style={{color:pal.tealT}}>nessuna</b> frazione al quadrato fa 2" deve escludere ogni frazione insieme, ed è per questo che la sua dimostrazione ragiona su un a/b senza nome e mai su uno in particolare.</>)}</>},
  ]
  // The contrapositive question. Index 1 is the only rewrite that is the same
  // claim; the converse and the inverse are each a different statement. The
  // inverse is on the board because reaching for it instead of the
  // contrapositive is the exact slip this question exists to catch.
  const cpRows=[
    {t:tr("If n is even, then n is divisible by 4.", "Se n è pari, allora n è divisibile per 4."),sym:"Q ⟹ P",tag:tr("Converse", "Inversa"),col:pal.red,ok:false,
     verdict:tr("A different claim, and a false one: n = 6 is even and not divisible by 4.", "Un'affermazione diversa, e falsa: n = 6 è pari e non è divisibile per 4.")},
    {t:tr("If n is not even, then n is not divisible by 4.", "Se n non è pari, allora n non è divisibile per 4."),sym:"¬Q ⟹ ¬P",tag:tr("Contrapositive", "Contronominale"),col:pal.teal,ok:true,
     verdict:tr("The same statement wearing different clothes. Prove either one and you have proved both.", "La stessa affermazione con un altro vestito. Dimostrane una e le hai dimostrate entrambe.")},
    {t:tr("If n is not divisible by 4, then n is not even.", "Se n non è divisibile per 4, allora n non è pari."),sym:"¬P ⟹ ¬Q",tag:tr("Inverse", "Contraria"),col:pal.red,ok:false,
     verdict:tr("The converse in disguise, and false for the same n = 6. Negating both sides is not the flip.", "L'inversa travestita, e falsa per lo stesso n = 6. Negare entrambi i lati non è il ribaltamento.")},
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
       text:tr("Ordinary words hide questions nobody answered. These eight symbols cannot.", "Le parole normali nascondono domande a cui nessuno ha risposto. Questi otto simboli non possono.")},
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}}>
      <div className="kaus-eyebrow" style={{display:"flex",alignItems:"center",gap:"0.55rem",marginBottom:"1.3rem"}}>
        <div style={{width:"20px",height:"3px",borderRadius:"2px",background:pal.blue,flexShrink:0}}/>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,
          color:pal.blueT,textTransform:"uppercase",letterSpacing:"0.15em"}}>{tr(<>
          The language of proof
        </>, <>Il linguaggio della dimostrazione</>)}</div>
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.75rem,7.2vw,2.3rem)",fontWeight:800,
        color:pal.ink,lineHeight:1.2,letterSpacing:"-0.02em",marginBottom:"1rem"}}>
        {/* The slide puts the same claim side by side in two languages, one
            vague and one exact. "Built for one purpose: precision" is a
            textbook sentence about that; this one is the thing itself. */}{tr(<>
        The same claim, written twice.<br/>
        <span style={{color:pal.blueT}}>Only one of them can be argued with.</span></>, <>La stessa affermazione, scritta due volte.<br/><span style={{color:pal.blueT}}>Solo con una delle due si può discutere.</span></>)}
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
        background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>{tr(<>
        You brought down a claim with a single number. That worked only because the claim said exactly what it meant, and <b style={{color:pal.sandT,fontWeight:800}}>ordinary language almost never does</b>.
      </>, <>Hai abbattuto un'affermazione con un solo numero. Ha funzionato solo perché l'affermazione diceva esattamente quello che intendeva, e <b style={{color:pal.sandT,fontWeight:800}}>il linguaggio normale non lo fa quasi mai</b>.</>)}</div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,
        color:pal.ink,lineHeight:1.5,marginBottom:"0.8rem"}}>{tr(<>
        A proof cannot survive a word that means two things.
      </>, <>Una dimostrazione non sopravvive a una parola che vuol dire due cose.</>)}</div>
      <div style={{display:"flex",gap:"0.5rem",flexWrap:"wrap",marginBottom:"0.9rem"}}>
        {[
          {tag:tr("Ordinary words", "Parole normali"),col:pal.red,ok:false,
           lines:[[tr("Some numbers are large.", "Alcuni numeri sono grandi."),tr("how large?", "quanto grandi?")],[tr("Most primes are odd.", "La maggior parte dei primi è dispari."),tr("how many is most?", "quanti sono la maggior parte?")]],
           foot:tr('“some”, “most”, “usually”, “often”: each one hides a question nobody answered.', "\"alcuni\", \"la maggior parte\", \"di solito\", \"spesso\": ognuna nasconde una domanda a cui nessuno ha risposto.")},
          {tag:tr("Mathematical language", "Linguaggio matematico"),col:pal.teal,ok:true,
           lines:[["∀n ∈ ℤ: n² ≥ 0",tr("every integer, no exception", "ogni intero, nessuna eccezione")],["∃x ∈ ℝ: x² = 2",tr("at least one such x", "almeno una x così")]],
           foot:tr("Each symbol carries exactly one meaning, and there are surprisingly few of them.", "Ogni simbolo porta esattamente un significato, e sono sorprendentemente pochi.")},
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
        fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,color:pal.goldT}}>{tr(<>
        Reading claims precisely
      </>, <>Leggere le affermazioni con precisione</>)}</div>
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
              lineHeight:1.65}}>{tr(<>
              Both lines use the same pieces, ∀ and ∃ over a friendship between x and y.
              They differ only in which quantifier is written first.
            </>, <>Entrambe le righe usano gli stessi pezzi, ∀ e ∃ su un'amicizia tra x e y. Differiscono solo per quale quantificatore viene scritto per primo.</>)}</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,
              color:pal.ink,lineHeight:1.55,marginTop:"0.35rem"}}>{tr(<>
              Only one of them claims{" "}
              <span style={{color:pal.purT}}>a single person is everybody’s best friend</span>.
              Which one?
            </>, <>Solo una sostiene che <span style={{color:pal.purT}}>una sola persona è il migliore amico di tutti</span>. Quale?</>)}</div>
          </div>
          <div style={{display:"flex",gap:"0.5rem",flexWrap:"wrap",padding:"0 1rem 0.9rem"}}>
            {[
              {sym:"∀x, ∃y",kind:"each",col:pal.teal,
               says:tr("For every person, there exists a best friend.", "Per ogni persona, esiste un migliore amico."),
               gloss:tr("Each x picks its own y, and y is allowed to depend on x.", "Ogni x sceglie la propria y, e la y può dipendere da x.")},
              {sym:"∃y, ∀x",kind:"one",col:pal.pur,
               says:tr("There exists one person who is everyone’s best friend.", "Esiste una persona che è il migliore amico di tutti."),
               gloss:tr("One y is fixed before x is even mentioned, so it must serve all of them.", "Una y è fissata prima ancora che si nomini x, quindi deve andare bene per tutti.")},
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
                      {right?tr("this one", "questa"):tr("not this one", "non questa")}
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
            {k:tr("Whatever is written first is fixed first", "Quello che è scritto per primo è fissato per primo"), read:<>{tr(<>Put ∃y first and that y is
              chosen before x exists, so it has to work for all of them.</>, <>Metti ∃y per primo e quella y viene scelta prima che x esista, quindi deve funzionare per tutte.</>)}</>},
            {k:tr("So the order is not word order", "Quindi l'ordine non è l'ordine delle parole"), read:<>
              {tr(<><b style={{color:pal.goldT}}>It is dependency</b>, and that is the difference
              between a claim everybody believes and a claim that is almost certainly
              false.</>, <><b style={{color:pal.goldT}}>È dipendenza</b>, ed è la differenza tra un'affermazione a cui tutti credono e una quasi certamente falsa.</>)}</>},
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
        fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,color:pal.blueT}}>{tr(<>
        The symbols every proof is written with
      </>, <>I simboli con cui è scritta ogni dimostrazione</>)}</div>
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
          <div style={{marginBottom:"0.55rem"}}>{tr(<>
            Three marks turn up in the examples below before they get cards of their own.
          </>, <>Tre segni compaiono negli esempi qui sotto prima di avere una scheda tutta loro.</>)}</div>
          {/* A GLOSSARY OF SYMBOLS IS THE ONE THING THAT MUST NEVER BE A
              PARAGRAPH. The reader is here to find out what a mark means,
              which is a lookup, and a lookup inside running prose is the
              slowest shape there is. Each mark now stands at the head of its
              own line at a size you can tell ℤ from ℝ at. */}
          {[["∈",tr("reads “is in”, and says which collection the letter is drawn from.", "si legge \"appartiene a\", e dice da quale insieme viene presa la lettera.")],
            ["ℤ",tr("the whole numbers, negatives included.", "i numeri interi, negativi compresi.")],
            ["ℝ",tr("every number on the line, fractions and √2 and π with them.", "ogni numero della retta, frazioni, √2 e π compresi.")]].map(([sym,read])=>(
            <div key={sym} style={{display:"flex",gap:"0.75rem",alignItems:"baseline",
              marginBottom:"0.4rem"}}>
              <b style={{fontFamily:"'DM Mono',monospace",fontSize:"1.5rem",fontWeight:800,
                color:pal.blueT,lineHeight:1.1,minWidth:"1.6rem",flexShrink:0,
                textAlign:"center"}}>{sym}</b>
              <span style={{minWidth:0}}>{read}</span>
            </div>
          ))}
          <div style={{marginTop:"0.55rem",paddingTop:"0.55rem",
            borderTop:`1px dashed ${pal.blue}3a`}}>{tr(<>
            The colon reads “it holds that”, so{" "}
            <b style={{fontFamily:"'DM Mono',monospace",color:pal.blueT}}>∀n ∈ ℤ: n² ≥ 0</b>{" "}
            is read straight across as a sentence.
          </>, <>I due punti si leggono "vale che", quindi <b style={{fontFamily:"'DM Mono',monospace",color:pal.blueT}}>∀n ∈ ℤ: n² ≥ 0</b> si legge di fila come una frase.</>)}</div>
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
            fontSize:"1.3rem",color:pal.ink,fontStyle:"italic",lineHeight:1.55}}>{tr(<>
            Every prime greater than 2 is odd.
          </>, <>Ogni primo maggiore di 2 è dispari.</>)}</div>
          <div style={{padding:"0.6rem 0.85rem",background:dark?"rgba(0,0,0,0.12)":"#fff"}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.4rem",fontWeight:800,
              color:pal.blueT,marginBottom:"0.3rem",lineHeight:1.3}}>{tr(<>
              ∀p: (p is prime ∧ p &gt; 2) ⟹ p is odd
            </>, <>∀p: (p è primo ∧ p {">"} 2) ⟹ p è dispari</>)}</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
              fontWeight:600,color:pal.ink,lineHeight:1.6}}>{tr(<>
              Three of them in one line: ∀ sets the range, ∧ builds the hypothesis out of two
              conditions, ⟹ carries it to the conclusion. This is what the symbols are for.
            </>, <>Tre in una riga: ∀ fissa l'ambito, ∧ costruisce l'ipotesi con due condizioni, ⟹ la porta alla conclusione. È a questo che servono i simboli.</>)}</div>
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
        fontSize:"1.12rem",fontWeight:800,letterSpacing:"0.06em",color:pal.purT}}>{tr(<>
        Negation: the move that makes contradiction possible
      </>, <>La negazione: la mossa che rende possibile l'assurdo</>)}</div>
      <div style={{padding:"1rem",background:dark?"rgba(0,0,0,0.15)":"#fff"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:700,
          color:pal.ink,lineHeight:1.45,marginBottom:"0.4rem"}}>{tr(<>
          Every proof by contradiction starts by negating the thing you want.
        </>, <>Ogni dimostrazione per assurdo comincia negando ciò che vuoi.</>)}</div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:600,color:pal.ink,
          lineHeight:1.68,marginBottom:"0.9rem"}}>{tr(<>
          Get it wrong and you spend the rest of the proof attacking a claim nobody made. Both
          equivalences below are missing the same piece.{" "}
          <b style={{color:pal.purT}}>Fill it in</b>, then answer the question underneath.
        </>, <>Sbagliala e passi il resto della dimostrazione ad attaccare un'affermazione che nessuno ha fatto. Alle due equivalenze qui sotto manca lo stesso pezzo. <b style={{color:pal.purT}}>Completale</b>, poi rispondi alla domanda sotto.</>)}</div>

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
                    {right?tr("✓ that is the one", "✓ è quello"):tr(`✗ ¬ leaves ${cell}, not ${chosen}`, `✗ ¬ lascia ${cell}, non ${chosen}`)}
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
            color:pal.ink,lineHeight:1.5,marginBottom:"0.15rem"}}>{tr(<>
            Now the same flip on an arrow. Take{" "}
            <span style={{color:pal.blueT,fontFamily:"'DM Mono',monospace"}}>P ⟹ Q</span>:
          </>, <>Ora lo stesso ribaltamento su una freccia. Prendi <span style={{color:pal.blueT,fontFamily:"'DM Mono',monospace"}}>P ⟹ Q</span>:</>)}</div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:700,
            color:pal.ink,lineHeight:1.5,marginBottom:"0.45rem"}}>{tr(<>
            If n is divisible by 4, then n is even.
          </>, <>Se n è divisibile per 4, allora n è pari.</>)}</div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,
            color:pal.ink,lineHeight:1.55,marginBottom:"0.5rem"}}>{tr(<>
            Which rewrite is the <span style={{color:pal.purT}}>same claim</span>, not a new one?
          </>, <>Quale riscrittura è la <span style={{color:pal.purT}}>stessa affermazione</span>, e non una nuova?</>)}</div>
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
                      {tag}{picked?tr(" · your pick", " · la tua scelta"):""}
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
          {negReady?tr("Commit to it", "Impegnati"):tr("Both cells and the arrow first", "Prima entrambe le caselle e la freccia")}
        </motion.button>}

        {negDone&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}
          transition={{delay:0.4}} style={{marginTop:"0.9rem",padding:"0.85rem 1rem",
          borderRadius:12,background:dark?`${pal.gold}10`:`${pal.gold}08`,
          borderLeft:`4px solid ${pal.gold}`}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
            lineHeight:1.72}}>{tr(<>
            ¬ walks through the quantifier and flips it, so{" "}
            <b style={{color:pal.goldT}}>a claim that something does not exist becomes a claim
            that something does</b>. That is why contradiction works: “no fraction
            squares to 2” gives you nothing to hold, while its negation hands you the fraction
            itself, ready to be taken apart. You do exactly that when the proof by contradiction
            arrives, which is what makes the negation worth learning here rather than there.
          </>, <>¬ attraversa il quantificatore e lo ribalta, quindi <b style={{color:pal.goldT}}>un'affermazione che qualcosa non esiste diventa un'affermazione che qualcosa esiste</b>. È per questo che l'assurdo funziona: "nessuna frazione al quadrato fa 2" non ti dà niente in mano, mentre la sua negazione ti dà la frazione stessa, pronta per essere smontata. Lo fai esattamente quando arriva la dimostrazione per assurdo, ed è per questo che la negazione vale la pena impararla qui e non là.</>)}</div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
            lineHeight:1.7,marginTop:"0.5rem"}}>{tr(<>
            The arrow version earns its keep the same way: when the hypothesis you are handed is
            awkward and its negation is clean, prove the contrapositive and keep the result.
            And it is the same result, not a related one: P ⟹ Q and ¬Q ⟹ ¬P both say exactly
            this, that there is no case where P holds and Q fails. One statement, two ways in.
          </>, <>La versione con la freccia si guadagna il pane allo stesso modo: quando l'ipotesi che ti danno è scomoda e la sua negazione è pulita, dimostra la contronominale e tieni il risultato. Ed è lo stesso risultato, non uno imparentato: P ⟹ Q e ¬Q ⟹ ¬P dicono entrambe esattamente questo, che non c'è nessun caso in cui P vale e Q no. Un'affermazione, due porte d'ingresso.</>)}</div>
          {/* The rule was stated and justified and then never used, which is
              how a rule becomes something to recite. This is the smallest
              honest case where the swap decides the proof, and it is not a
              detour: it is the lemma the contradiction slide leans on twice,
              so the reader meets it here and spends it there. */}
          <div style={{marginTop:"0.75rem",paddingTop:"0.7rem",borderTop:`1px solid ${pal.gold}44`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
              letterSpacing:"0.08em",textTransform:"uppercase",color:pal.goldT,
              marginBottom:"0.4rem"}}>{tr(<>
              Spend it once, right now
            </>, <>Spendila una volta, subito</>)}</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
              lineHeight:1.72}}>{tr(<>
              Try to prove <b style={{color:pal.goldT}}>if n² is even then n is even</b> the way
              it is written. You are handed n² = 2k and asked to say something about n, which
              means taking a square root and hoping it lands on a whole number. Nothing to grip.
            </>, <>Prova a dimostrare <b style={{color:pal.goldT}}>se n² è pari allora n è pari</b> così come è scritta. Ti viene dato n² = 2k e ti si chiede di dire qualcosa su n, il che vuol dire fare una radice quadrata e sperare che venga un numero intero. Niente su cui fare presa.</>)}</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
              lineHeight:1.72,marginTop:"0.45rem"}}>{tr(<>
              Now flip it. <b style={{color:pal.goldT}}>If n is odd then n² is odd</b> hands you
              n = 2k+1, and squaring is something you can actually do: n² = 4k² + 4k + 1 =
              2(2k² + 2k) + 1, odd. Three lines, no hoping. And by the rule above that is not a
              weaker result or a cousin of the one you wanted. It is the one you wanted.
            </>, <>Ora ribaltala. <b style={{color:pal.goldT}}>Se n è dispari allora n² è dispari</b> ti dà n = 2k+1, ed elevare al quadrato è una cosa che sai davvero fare: n² = 4k² + 4k + 1 = 2(2k² + 2k) + 1, dispari. Tre righe, nessuna speranza. E per la regola qui sopra non è un risultato più debole o un cugino di quello che volevi. È proprio quello che volevi.</>)}</div>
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
            color:TXT(pal.redT, dark)}}>{tr(<>
            the two wrong ones have names
          </>, <>le due sbagliate hanno un nome</>)}</div>
          <div style={{padding:"0.85rem 1rem",background:dark?"rgba(0,0,0,0.12)":"#fff"}}>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
              lineHeight:1.7,marginBottom:"0.6rem"}}>{tr(<>
              An argument that looks valid and is not is called a{" "}
              <b style={{color:TXT(pal.redT, dark)}}>fallacy</b>. The two rewrites you just ruled
              out are the two famous ones, and both are the same mistake: reading an arrow
              backwards.
            </>, <>Un argomento che sembra valido e non lo è si chiama <b style={{color:TXT(pal.redT, dark)}}>fallacia</b>. Le due riscritture che hai appena escluso sono le due famose, e sono entrambe lo stesso errore: leggere una freccia al contrario.</>)}</div>
            <div style={{display:"grid",gap:"0.5rem",
              gridTemplateColumns:"repeat(auto-fit,minmax(min(225px,100%),1fr))"}}>
              {[
                {n:tr("Affirming the consequent", "Affermazione del conseguente"),sym:"Q ⟹ P",
                 b:<>{tr(<>The converse. “If it rains the game is off. The game was off, so it
                   rained.” A flooded pitch calls it off just as well.</>, <>L'inversa. "Se piove la partita è sospesa. La partita è stata sospesa, quindi ha piovuto." Un campo allagato la sospende altrettanto bene.</>)}</>},
                {n:tr("Denying the antecedent", "Negazione dell'antecedente"),sym:"¬P ⟹ ¬Q",
                 b:<>{tr(<>The inverse. “It did not rain, so the game was on.” Same error, read from
                   the other end.</>, <>La contraria. "Non ha piovuto, quindi si è giocato." Lo stesso errore, letto dall'altro capo.</>)}</>},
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
                marginBottom:"0.35rem"}}>{tr(<>and the two ends of the arrow have names too</>, <>e anche i due capi della freccia hanno un nome</>)}</div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
                lineHeight:1.72}}>{tr(<>
                In <b style={{color:pal.tealT,fontFamily:"'DM Mono',monospace"}}>P ⟹ Q</b>, P is{" "}
                <b style={{color:pal.tealT}}>sufficient</b> for Q: having P is enough, and
                nothing else has to be checked. Q is{" "}
                <b style={{color:pal.tealT}}>necessary</b> for P: without Q there is no way P
                can hold, which is the contrapositive again. Rain is sufficient for wet ground.
                It is not necessary, because a burst pipe does it too.
              </>, <>In <b style={{color:pal.tealT,fontFamily:"'DM Mono',monospace"}}>P ⟹ Q</b>, P è <b style={{color:pal.tealT}}>sufficiente</b> per Q: avere P basta, e non c'è nient'altro da controllare. Q è <b style={{color:pal.tealT}}>necessaria</b> per P: senza Q non c'è modo che P valga, che è di nuovo la contronominale. La pioggia è sufficiente per avere il terreno bagnato. Non è necessaria, perché ci riesce anche un tubo rotto.</>)}</div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink2,
                lineHeight:1.72,marginTop:"0.45rem"}}>{tr(<>
                When each is both, you are no longer looking at an arrow. You are looking at{" "}
                <b style={{color:pal.tealT,fontFamily:"'DM Mono',monospace"}}>P ⟺ Q</b>.
              </>, <>Quando ciascuna è entrambe le cose, non stai più guardando una freccia. Stai guardando <b style={{color:pal.tealT,fontFamily:"'DM Mono',monospace"}}>P ⟺ Q</b>.</>)}</div>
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
        fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,color:pal.tealT}}>{tr(<>
        Anatomy of a proof, the standard structure
      </>, <>Anatomia di una dimostrazione, la struttura standard</>)}</div>
      <div style={{padding:"0.9rem 1rem",background:dark?"rgba(0,0,0,0.12)":"#fff",
        display:"flex",flexDirection:"column",gap:"0.45rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:700,color:pal.ink,
          lineHeight:1.55,marginBottom:"0.3rem"}}>{tr(<>
          Six parts, always in this order. You will see this skeleton in every proof you ever read.
        </>, <>Sei parti, sempre in quest'ordine. Vedrai questo scheletro in ogni dimostrazione che leggerai.</>)}</div>
        {[
          {part:"Claim",col:pal.blue,
           text:tr("Say exactly what you are about to prove. Any wobble here poisons every line under it.", "Di' esattamente che cosa stai per dimostrare. Qualunque incertezza qui avvelena ogni riga sotto."),
           ex:tr("Theorem: for all integers n, n² + n is even.", "Teorema: per ogni intero n, n² + n è pari.")},
          {part:"Proof",col:pal.teal,
           text:tr("Write ‘Proof.’ One word, and the reader knows what follows is an argument and not a chat about one.", "Scrivi 'Dimostrazione.' Una parola, e chi legge sa che quello che segue è un argomento e non una chiacchierata su un argomento."),
           ex:tr("Proof.", "Dimostrazione.")},
          {part:"Setup",col:pal.gold,
           text:tr("Bring out the objects you are going to reason about. Name them. Say what you are assuming.", "Tira fuori gli oggetti su cui ragionerai. Dagli un nome. Di' che cosa stai assumendo."),
           ex:tr("Let n be any integer.", "Sia n un intero qualsiasi.")},
          {part:"Argument",col:pal.pur,
           text:tr("The chain itself. Every link forced by the one above it, by a rule of logic or something already known.", "La catena vera e propria. Ogni anello obbligato da quello sopra, da una regola della logica o da qualcosa di già noto."),
           ex:tr("n² + n = n(n+1). One of n, n+1 must be even (consecutive integers). So their product is even.", "n² + n = n(n+1). Uno tra n e n+1 deve essere pari (interi consecutivi). Quindi il loro prodotto è pari.")},
          {part:"Conclusion",col:pal.teal,
           text:tr("Say what you have shown, and say it in the words of the claim you started with.", "Di' che cosa hai mostrato, e dillo con le parole dell'affermazione da cui sei partito."),
           ex:tr("Therefore n² + n is even for any integer n.", "Quindi n² + n è pari per ogni intero n.")},
          {part:"QED / ∎",col:pal.teal,
           text:tr("Mark the end. Quod Erat Demonstrandum, what was to be demonstrated. The chain is closed.", "Segna la fine. Quod Erat Demonstrandum, ciò che si doveva dimostrare. La catena è chiusa."),
           ex:"∎"},
        ].map(({part,col,text,ex})=>(
          <div key={part} style={{display:"flex",gap:"0.85rem",alignItems:"flex-start",
            padding:"0.6rem 0.85rem",borderRadius:12,
            background:dark?`${col}0d`:`${col}08`,border:`1.5px solid ${col}35`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:800,
              color:TXT(col, dark),flexShrink:0,width:86}}>{partName(part)}</div>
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
      topic={tr("Precision in a claim", "Precisione in un'affermazione")}
      flavour="listen"
      coachTip={tr("Unprovable comes in more than one flavour. Only one of them is being false. Both are on this list.", "Non dimostrabile ha più di un gusto. Solo uno di questi è essere falsa. Nella lista ci sono entrambi.")}
      q={tr('Which statement is precisely formed and could begin a valid proof?', "Quale enunciato è formato con precisione e potrebbe aprire una dimostrazione valida?")}
      options={[
        tr('∀n ∈ ℤ: n(n+1) is even; a statement about every integer without exception.', "∀n ∈ ℤ: n(n+1) è pari; un enunciato su ogni intero senza eccezioni."),
        tr('Most large numbers have lots of prime factors, a clear mathematical observation.', "La maggior parte dei numeri grandi ha molti fattori primi, una chiara osservazione matematica."),
        tr('If you square a number it gets bigger, obviously true and worth proving.', "Se elevi un numero al quadrato diventa più grande, ovviamente vero e degno di essere dimostrato."),
      ]}
      wrongNotes={[
        null,
        tr("How large is large, and how many is lots? Nothing here could be shown to be false, which is exactly why nothing here could be shown to be true.", "Quanto è grande grande, e quanti sono molti? Niente qui potrebbe essere mostrato falso, ed è esattamente per questo che niente qui potrebbe essere mostrato vero."),
        tr("Square 0.5 and you get 0.25. The claim never says which numbers it ranges over, and that is the first thing a provable claim has to settle.", "Eleva 0,5 al quadrato e ottieni 0,25. L'affermazione non dice mai su quali numeri spazia, ed è la prima cosa che un'affermazione dimostrabile deve stabilire."),
      ]}
      correct={0}
      explanation={<>{tr(<>
        The ∀n ∈ ℤ statement names its quantifier and its universe. <strong>∀n ∈ ℤ</strong> fixes exactly which
        objects are being talked about, and “n(n+1) is even” is either true or false for each one,
        so a proof has something it can close. The claim about large numbers rests on <strong>most</strong> and{" "}
        <strong>lots</strong>, neither of which is a quantity, so there is nothing there to prove or
        to disprove.
        </>, <>L'enunciato con ∀n ∈ ℤ nomina il suo quantificatore e il suo universo. <strong>∀n ∈ ℤ</strong> fissa esattamente di quali oggetti si parla, e "n(n+1) è pari" è vero o falso per ciascuno, quindi una dimostrazione ha qualcosa da chiudere. L'affermazione sui numeri grandi poggia su <strong>la maggior parte</strong> e <strong>molti</strong>, nessuno dei quali è una quantità, quindi non c'è niente da dimostrare né da smentire.</>)}<ExNote dark={dark} accent={pal.gold} label={tr("The squaring claim fails for a second reason", "L'affermazione sul quadrato fallisce per una seconda ragione")}>{tr(<>
          It is false. At <strong>x = 0.5</strong>, squaring makes the number smaller, so the claim
          fails before informality is even the problem.
        </>, <>È falsa. Con <strong>x = 0,5</strong>, elevare al quadrato rende il numero più piccolo, quindi l'affermazione fallisce prima ancora che il problema sia l'imprecisione.</>)}</ExNote>
      </>}
      takeaway={<>{tr(<>A claim is provable only once you can say which objects it ranges over and what would count as a single failure. If you cannot name a counterexample’s shape, the claim is not yet mathematics.</>, <>Un'affermazione è dimostrabile solo quando sai dire su quali oggetti spazia e che cosa conterebbe come un singolo fallimento. Se non sai dire che forma avrebbe un controesempio, l'affermazione non è ancora matematica.</>)}</>}
      hint={tr("A provable claim names its universe and leaves exactly one way to fail. So try building a counterexample to each of these. Where you cannot even say what one would look like, there is nothing there to prove.", "Un'affermazione dimostrabile nomina il suo universo e lascia esattamente un modo di fallire. Quindi prova a costruire un controesempio per ciascuna. Dove non sai nemmeno dire come sarebbe fatto, lì non c'è niente da dimostrare.")}
      onAnswer={v=>{if(v){pi.clearWrong();setAns(true)}else{pi.bumpWrong(tr("The squaring claim is the tempting one, because it sounds definite. Put x = 0.5 into it.", "L'affermazione sul quadrato è quella allettante, perché sembra decisa. Mettici x = 0,5."))}}}
    />}

    {ans&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(68,51,204,0.1)":"rgba(68,51,204,0.11)",
        border:`1.5px solid ${pal.blue}`,fontFamily:"'Fraunces',serif",
        fontSize:"1.3rem",color:pal.ink,lineHeight:1.72}}>{tr(<>
        ∀, ∃, ∧, ∨, ⟹, ⟺, ¬, ∴: eight symbols that eliminate ambiguity entirely, and the
        rule you filled in yourself,{" "}
        <strong style={{color:pal.purT}}>¬ crossing a quantifier</strong>, is the one every
        contradiction proof opens with. Every proof follows the same structure: claim, setup,
        argument, conclusion, QED.{" "}
        <span style={{fontWeight:700}}>Precision is not pedantry, it is the only way to be
        certain.</span></>, <>∀, ∃, ∧, ∨, ⟹, ⟺, ¬, ∴: otto simboli che eliminano del tutto l'ambiguità, e la regola che hai completato tu, <strong style={{color:pal.purT}}>¬ che attraversa un quantificatore</strong>, è quella con cui si apre ogni dimostrazione per assurdo. Ogni dimostrazione segue la stessa struttura: affermazione, impostazione, argomento, conclusione, CVD. <span style={{fontWeight:700}}>La precisione non è pedanteria, è l'unico modo per essere certi.</span></>)}
      </div>
      <Badge dark={dark} label={tr("∀ ∃ ∧ ∨ ⟹ ⟺ ¬ ∴ · quantifier · implication · proof structure", "∀ ∃ ∧ ∨ ⟹ ⟺ ¬ ∴ · quantificatore · implicazione · struttura della dimostrazione")}/>
      <SlideVerdict dark={dark}/>
      <Next dark={dark} onClick={next} label={tr("Assume, compute, conclude →", "Assumi, calcola, concludi →")}/>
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
    {label:tr("The claim", "L'affermazione"),phase:"Setup",
     prompt:tr("Before writing a single line: what will a direct proof of ‘if n is odd, then n² is odd’ actually require you to do?", "Prima di scrivere una sola riga: che cosa ti chiederà davvero di fare una dimostrazione diretta di 'se n è dispari, allora n² è dispari'?"),
     options:[tr("Assume n is odd, then derive that n² must be odd as a consequence.", "Assumere che n sia dispari, poi ricavare come conseguenza che n² deve essere dispari."),
              tr("Try several odd values of n and confirm n² comes out odd each time.", "Provare diversi valori dispari di n e confermare che n² viene dispari ogni volta."),
              tr("Assume n² is odd and work backwards to show n was odd.", "Assumere che n² sia dispari e andare all'indietro per mostrare che n era dispari.")],
     correct:0,
     wrongNotes:[
      null,
      tr("Examples can only ever disprove. However many odd n come out right, the next one is still untested, and the claim is about all of them.", "Gli esempi possono solo smentire. Per quanti n dispari vengano giusti, il prossimo è ancora non provato, e l'affermazione li riguarda tutti."),
      tr("That is the CONVERSE, which is a different claim. A direct proof starts from what you were handed, and here you were handed that n is odd.", "Quella è l'INVERSA, che è un'altra affermazione. Una dimostrazione diretta parte da quello che ti è stato dato, e qui ti è stato dato che n è dispari."),
     ],
     text:tr("Theorem: if n is odd, then n² is odd. Take the hypothesis as given, walk forward one forced step at a time, and keep going until n² being odd falls out the far end.", "Teorema: se n è dispari, allora n² è dispari. Prendi l'ipotesi come data, cammina in avanti un passo obbligato alla volta, e continua finché dall'altro capo non viene fuori che n² è dispari."),
     note:tr("This needs to hold for every possible odd number, not just the ones we try. That rules out checking examples.", "Questo deve valere per ogni possibile numero dispari, non solo per quelli che proviamo. Questo esclude il controllare esempi.")},
    {label:tr("Encode the hypothesis", "Codifica l'ipotesi"),phase:"Setup",
     prompt:tr("‘n is odd’ is a word. To compute with it, you need it as algebra. How do you write it?", "'n è dispari' è una parola. Per calcolarci sopra, ti serve come algebra. Come la scrivi?"),
     options:["n = 2k","n = 2k + 1","n = k + 1"],
     correct:1,
     wrongNotes:[
      tr("That is the definition of EVEN. An odd number is one more than an even one.", "Quella è la definizione di PARI. Un numero dispari è uno in più di un pari."),
      null,
      tr("k + 1 is any integer at all, since k is. Nothing in it forces n to be odd.", "k + 1 è un intero qualsiasi, dato che lo è k. Niente lì obbliga n a essere dispari."),
     ],
     text:tr("Assume n is odd. By definition: n = 2k + 1, for some integer k.", "Assumi che n sia dispari. Per definizione: n = 2k + 1, per qualche intero k."),
     note:tr("The integer k can be anything: k=0 gives n=1, k=1 gives n=3, k=5 gives n=11. One expression covers them all.", "L'intero k può essere qualunque: k=0 dà n=1, k=1 dà n=3, k=5 dà n=11. Un'espressione li copre tutti.")},
    {label:tr("Square both sides", "Eleva al quadrato entrambi i lati"),phase:"Argument",
     prompt:tr("We want to know about n². Now that n = 2k+1, what’s the immediate next move?", "Vogliamo sapere qualcosa su n². Ora che n = 2k+1, qual è la mossa immediata successiva?"),
     options:[tr("Add 1 to both sides of n = 2k+1.", "Aggiungi 1 a entrambi i lati di n = 2k+1."),tr("Square both sides: n² = (2k+1)².", "Eleva al quadrato entrambi i lati: n² = (2k+1)²."),tr("Divide both sides by 2.", "Dividi entrambi i lati per 2.")],
     correct:1,
     wrongNotes:[
      tr("That gives n + 1, and the claim is about n². Whatever the move is, it has to produce the square.", "Questo dà n + 1, e l'affermazione riguarda n². Qualunque sia la mossa, deve produrre il quadrato."),
      null,
      tr("2k + 1 does not halve evenly, which is exactly what makes n odd. And the claim is about n², so halving walks away from it.", "2k + 1 non si dimezza esattamente, ed è proprio questo che rende n dispari. E l'affermazione riguarda n², quindi dimezzare se ne allontana."),
     ],
     text:"n² = (2k + 1)²",
     note:tr("Nothing happened here. n is 2k+1, so n² is (2k+1)². Same object, different clothes.", "Qui non è successo niente. n è 2k+1, quindi n² è (2k+1)². Stesso oggetto, scritto in un altro modo.")},
    {label:tr("Expand", "Sviluppa"),phase:"Argument",
     prompt:tr("Expand (2k+1)² correctly using the distributive law:", "Sviluppa correttamente (2k+1)² usando la proprietà distributiva:"),
     options:["4k² + 4k + 1","4k² + 2k + 1","2k² + 4k + 1"],
     correct:0,
     wrongNotes:[
      null,
      tr("The middle term was counted once. (2k+1)² is (2k+1)(2k+1), and the cross term turns up twice, so it comes to 4k.", "Il termine centrale è stato contato una volta. (2k+1)² è (2k+1)(2k+1), e il termine misto compare due volte, quindi fa 4k."),
      tr("The first term is (2k)², which is 4k². The 2 gets squared as well as the k.", "Il primo termine è (2k)², che fa 4k². Va al quadrato anche il 2, oltre alla k."),
     ],
     text:"n² = 4k² + 4k + 1",
     note:"(2k+1)² = (2k+1)(2k+1) = 4k² + 2k + 2k + 1 = 4k² + 4k + 1."},
    {label:tr("Regroup", "Raggruppa"),phase:"Argument",
     prompt:tr("To show n² is odd, we need the form 2·(integer) + 1. How should 4k² + 4k + 1 be regrouped?", "Per mostrare che n² è dispari, ci serve la forma 2·(intero) + 1. Come va raggruppato 4k² + 4k + 1?"),
     options:["2(2k² + 2k) + 1","4(k² + k) + 1","2(k² + 2k) + 1"],
     correct:0,
     wrongNotes:[
      null,
      tr("The arithmetic is right and the SHAPE is wrong. Odd means 2 times an integer plus one, so the factor outside the bracket has to be exactly 2.", "I conti sono giusti e la FORMA è sbagliata. Dispari vuol dire 2 per un intero più uno, quindi il fattore fuori dalla parentesi deve essere esattamente 2."),
      tr("Multiply it back out: 2k² + 4k + 1, which is not what you started with. Both terms inside the bracket have to survive the check.", "Rimoltiplica: 2k² + 4k + 1, che non è quello da cui sei partito. Entrambi i termini dentro la parentesi devono superare la verifica."),
     ],
     text:"n² = 2(2k² + 2k) + 1",
     note:tr("Pull a 2 out of the first two terms: 4k² + 4k = 2(2k² + 2k). You are not simplifying, you are dressing n² up as the definition of odd.", "Porta fuori un 2 dai primi due termini: 4k² + 4k = 2(2k² + 2k). Non stai semplificando, stai vestendo n² da definizione di dispari.")},
    {label:tr("Name the integer", "Dai un nome all'intero"),phase:"Argument",
     prompt:tr("Is 2k² + 2k guaranteed to be an integer, for every integer k?", "2k² + 2k è di sicuro un intero, per ogni intero k?"),
     options:[tr("Yes, sums and products of integers are always integers.", "Sì, somme e prodotti di interi sono sempre interi."),tr("Only when k is even.", "Solo quando k è pari."),tr("No, only when k > 0.", "No, solo quando k > 0.")],
     correct:0,
     wrongNotes:[
      null,
      tr("k² and 2k are integers whatever k is. Nothing in either of them asks k to be even.", "k² e 2k sono interi qualunque sia k. Niente in nessuno dei due chiede a k di essere pari."),
      tr("Negative integers are integers too, and squaring them or doubling them keeps them that way.", "Anche gli interi negativi sono interi, e elevarli al quadrato o raddoppiarli li lascia tali."),
     ],
     text:tr("Let m = 2k² + 2k. Since k is an integer, m is also an integer.", "Sia m = 2k² + 2k. Siccome k è un intero, anche m è un intero."),
     note:tr("2k² + 2k is a perfectly good integer, just a polynomial in k. Calling it m makes the final line readable.", "2k² + 2k è un intero più che valido, solo un polinomio in k. Chiamarlo m rende leggibile l'ultima riga.")},
    {label:tr("Conclude", "Concludi"),phase:"Conclusion",
     prompt:tr("We’ve reached n² = 2m + 1, where m is an integer. What does this let you conclude?", "Siamo arrivati a n² = 2m + 1, dove m è un intero. Che cosa ti permette di concludere?"),
     options:[tr("n² is odd, since this matches the definition of odd exactly.", "n² è dispari, perché corrisponde esattamente alla definizione di dispari."),
              tr("n² is even, since 2m is always even.", "n² è pari, perché 2m è sempre pari."),
              tr("Nothing yet, we’d still need to check specific values.", "Niente ancora, dovremmo comunque controllare valori specifici.")],
     correct:0,
     wrongNotes:[
      null,
      tr("2m on its own is even, and there is a +1 standing beside it. That one is what makes the whole thing odd.", "2m da solo è pari, e accanto c'è un +1. È quello a rendere dispari il tutto."),
      tr("There is nothing left to check. k stood for any integer from the first line onward, so every odd n was carried the whole way through.", "Non resta niente da controllare. k stava per un intero qualsiasi dalla prima riga in poi, quindi ogni n dispari è stato portato fino in fondo."),
     ],
     text:tr("n² = 2m + 1  →  n² is odd by definition.", "n² = 2m + 1  →  n² è dispari per definizione."),
     note:tr("We did not assume n² was odd; we derived it from n = 2k+1 alone, and the proof is finished.", "Non abbiamo assunto che n² fosse dispari; l'abbiamo ricavato solo da n = 2k+1, e la dimostrazione è finita.")},
  ]


  // Pi watched this question in silence before. A miss now brings a real
  // hand on the first attempt, because a second blind guess teaches nothing.
  const pi = useCoachCompanion({ dark, wrongThreshold: 1 })

  return<>
    <CoachTakeover {...pi.takeoverProps}/>
    <SlideIntro dark={dark} beats={[
      {mood:"idle",eyebrow:"Coach Pi",
       text:tr("Seven moves from n = 2k+1 to n squared being odd, and you make every one of them.", "Sette mosse da n = 2k+1 a n al quadrato dispari, e le fai tutte tu.")},
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}}>
      <div className="kaus-eyebrow" style={{display:"flex",alignItems:"center",gap:"0.55rem",marginBottom:"1.3rem"}}>
        <div style={{width:"20px",height:"3px",borderRadius:"2px",background:pal.blue,flexShrink:0}}/>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,
          color:pal.blueT,textTransform:"uppercase",letterSpacing:"0.15em"}}>{tr(<>
          Direct proof
        </>, <>Dimostrazione diretta</>)}</div>
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.75rem,7.2vw,2.3rem)",fontWeight:800,
        color:pal.ink,lineHeight:1.2,letterSpacing:"-0.02em",marginBottom:"1rem"}}>
        {/* Three words in a row is a slogan, not a headline, and "the most
            natural way to prove" is a ranking nobody asked for. The slide's
            own point, made in its three beats, is that a direct proof needs
            no tricks and that the one hard part is the first line. */}{tr(<>
        No tricks anywhere in this one.<br/>
        <span style={{color:pal.blueT}}>The whole skill is the first line.</span></>, <>Nessun trucco da nessuna parte in questa.<br/><span style={{color:pal.blueT}}>Tutta l'abilità sta nella prima riga.</span></>)}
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
        background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>{tr(<>
        Your claims now say precisely one thing each. Time to prove one, and the plainest route
        is also the one you will use most.
      </>, <>Ora le tue affermazioni dicono ciascuna esattamente una cosa. È ora di dimostrarne una, e la via più semplice è anche quella che userai di più.</>)}</div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,
        color:pal.ink,lineHeight:1.5,marginBottom:"0.45rem"}}>{tr(<>
        You take the hypothesis you are given and follow logical steps forward
        until the conclusion falls out.
      </>, <>Prendi l'ipotesi che ti è data e segui passaggi logici in avanti finché la conclusione non viene fuori.</>)}</div>
      {/* "No tricks, no clever detours, just a straight line of reasoning"
          stood here, under a headline that already reads "No tricks
          anywhere in this one" and a line that already says the steps go
          forward until the conclusion falls out. Three sentences, one
          fact. */}

      <div style={{textAlign:"center",padding:"1rem 0.9rem",borderRadius:12,marginBottom:"0.9rem",
        border:`2px solid ${pal.blue}45`,background:dark?`${pal.blue}0c`:`${pal.blue}06`}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
          letterSpacing:"0.12em",textTransform:"uppercase",color:pal.blueT,marginBottom:"0.55rem"}}>{tr(<>
          The one skill that matters
        </>, <>L'unica abilità che conta</>)}</div>
        <div style={{display:"flex",alignItems:"center",justifyContent:"center",
          gap:"0.85rem",flexWrap:"wrap"}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",fontStyle:"italic",
            color:pal.ink2,fontWeight:600}}>{tr(<>“n is even”</>, <>"n è pari"</>)}</div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.7rem",
            fontWeight:800,color:pal.blueT}}>→</div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"clamp(1.75rem,7.2vw,2.3rem)",fontWeight:800,
            color:pal.blueT,lineHeight:1.1}}>n = 2k</div>
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
          lineHeight:1.65,marginTop:"0.6rem"}}>{tr(<>
          A description you can only nod at becomes a tool you can compute with.
        </>, <>Una descrizione a cui puoi solo annuire diventa uno strumento con cui puoi calcolare.</>)}</div>
      </div>

      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
        lineHeight:1.7,marginBottom:"1.1rem"}}>
        {tr(<><i>n is a multiple of 3</i> becomes n = 3m, the same way. Once the hypothesis lives in
        algebra, the algebra usually carries you the rest of the way.
      </>, <><i>n è un multiplo di 3</i> diventa n = 3m, allo stesso modo. Una volta che l'ipotesi vive nell'algebra, di solito è l'algebra a portarti per il resto della strada.</>)}</div>
    </motion.div>

    {/* Step 0: the recipe */}
    <div style={{borderRadius:12,overflow:"hidden",marginBottom:"0.6rem",
      border:`2px solid ${pal.blue}${step>=1?"70":"40"}`}}>
      <div style={{padding:"0.75rem 1rem",
        background:dark?"linear-gradient(135deg,#0a0818,#12102a)":"linear-gradient(135deg,#f0eeff,#dcd8ff)",
        borderBottom:`1.5px solid ${pal.blue}28`,
        fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,color:pal.blueT}}>{tr(<>
        What a direct proof is made of
      </>, <>Di che cosa è fatta una dimostrazione diretta</>)}</div>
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
          {[{t:"Assume P",c:pal.pur},{t:tr("one forced line at a time", "una riga obbligata alla volta"),c:pal.gold},{t:tr("Q falls out", "Q viene fuori"),c:pal.teal}].map(({t,c},k)=>(
            <span key={k} style={{display:"flex",alignItems:"center",gap:"0.5rem"}}>
              {k>0&&<span style={{color:pal.ink2,fontSize:"1.3rem"}}>&rarr;</span>}
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:800,
                color:TXT(c, dark),padding:"0.4rem 0.8rem",borderRadius:999,
                border:`1.5px solid ${c}55`,background:dark?`${c}14`:`${c}0a`}}>{t}</span>
            </span>
          ))}
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.7}}>{tr(<>
          The last arrow is the one people get wrong. You never <i>state</i> Q.{" "}
          <b style={{color:pal.tealT}}>You keep going until what is in front of you already matches
          the definition of Q</b>, and then write Q.E.D. so nobody wonders whether more is coming.
        </>, <>L'ultima freccia è quella che si sbaglia. Non <i>enunci</i> mai Q. <b style={{color:pal.tealT}}>Vai avanti finché quello che hai davanti corrisponde già alla definizione di Q</b>, e poi scrivi C.V.D. così nessuno si chiede se arriva altro.</>)}</div>
        {/* STAYS, MARKED SPENT. This used to be {step===0&&…}, so the control
            vanished the instant it was pressed and a reader coming back up
            the page found a silent gap where the way on had been. */}
        {step>0 ? (
          <div style={{width:"100%",padding:"0.7rem",borderRadius:12,boxSizing:"border-box",
            border:`2px solid ${pal.blue}`,background:dark?`${pal.blue}18`:`${pal.blue}0c`,
            color:TXT(pal.blue, dark),fontFamily:"'Fraunces',serif",textAlign:"center",
            fontSize:"1.03rem",fontWeight:700,marginTop:"0.2rem"}}>{tr(<>✓ Build a proof together</>, <>✓ Costruiamo insieme una dimostrazione</>)}</div>
        ) : (
          <motion.button whileHover={{scale:1.02,y:-1}} whileTap={{scale:0.97}}
            onClick={()=>setStep(1)}
            style={{width:"100%",padding:"0.75rem",borderRadius:12,border:"none",cursor:"pointer",
              background:pal.blueF,color:"#fff",fontFamily:"'Fraunces',serif",
              fontSize:"1.12rem",fontWeight:700,boxShadow:`0 4px 14px ${pal.blue}44`,marginTop:"0.2rem"}}>{tr(<>
            Build a proof together →
          </>, <>Costruiamo insieme una dimostrazione →</>)}</motion.button>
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
        fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,color:pal.tealT}}>{tr(<>
        You make every move
      </>, <>Ogni mossa la fai tu</>)}</div>
      <div style={{padding:"0.9rem 1rem",background:dark?"rgba(0,0,0,0.12)":"#fff",
        display:"flex",flexDirection:"column",gap:"0.4rem"}}>
        {/* No lines explaining how the widget behaves: it already shows a
            wrong pick greying out and a right one locking in. The theorem
            takes that space, and the instruction is two words on a pill. */}
        <div style={{textAlign:"center",marginBottom:"0.35rem"}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
            letterSpacing:"0.12em",textTransform:"uppercase",color:pal.tealT,marginBottom:"0.4rem"}}>{tr(<>
            Theorem
          </>, <>Teorema</>)}</div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.75rem,7.2vw,2.3rem)",fontWeight:700,
            color:pal.ink,lineHeight:1.25,letterSpacing:"-0.015em"}}>{tr(<>
            n odd <span style={{color:pal.tealT,fontWeight:800}}>⟹</span> n² odd
          </>, <>n dispari <span style={{color:pal.tealT,fontWeight:800}}>⟹</span> n² dispari</>)}</div>
          <div style={{display:"inline-flex",alignItems:"center",gap:"0.5rem",marginTop:"0.65rem",
            fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
            letterSpacing:"0.08em",textTransform:"uppercase",color:pal.tealT,
            background:dark?`${pal.teal}22`:`${pal.teal}12`,border:`1.5px solid ${pal.teal}`,
            borderRadius:20,padding:"0.42rem 1rem"}}>
            <motion.span animate={{x:[0,4,0]}} transition={{duration:1.5,repeat:Infinity,ease:"easeInOut"}}
              style={{display:"inline-block"}}>▸</motion.span>{tr(<>
            Pick each move
          </>, <>Scegli ogni mossa</>)}</div>
        </div>
        {/* The six-part skeleton was named one slide ago; this is the first
            time the reader has to fill it in. */}
        <DecisionProof dark={dark} pal={pal} steps={buildSteps} accent={pal.teal}
          flavour="build" topic={tr("Direct proof", "Dimostrazione diretta")}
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
        fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,color:pal.goldT}}>{tr(<>
        The most important skill in direct proof: translating words into mathematics
      </>, <>L'abilità più importante nella dimostrazione diretta: tradurre le parole in matematica</>)}</div>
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
          {tr(<><i>n is even</i> is a <span style={{color:pal.ink2}}>description</span>.{" "}
          “n = 2k” is a <span style={{color:pal.goldT}}>tool</span>.
        </>, <><i>n è pari</i> è una <span style={{color:pal.ink2}}>descrizione</span>. "n = 2k" è uno <span style={{color:pal.goldT}}>strumento</span>.</>)}</div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:600,color:pal.ink,
          lineHeight:1.7,marginTop:"-0.25rem"}}>{tr(<>
          Not because equations are nicer, but because they are the only form you can compute with.
        </>, <>Non perché le equazioni siano più carine, ma perché sono l'unica forma con cui puoi calcolare.</>)}</div>

        <div style={{borderRadius:12,padding:"0.9rem 1.05rem",
          border:`2px solid ${pal.blue}45`,background:dark?`${pal.blue}0e`:`${pal.blue}07`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
            letterSpacing:"0.1em",textTransform:"uppercase",color:pal.blueT,marginBottom:"0.45rem"}}>{tr(<>
            What is really going on
          </>, <>Che cosa sta succedendo davvero</>)}</div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.75}}>{tr(<>
            Every definition below is an <b style={{color:pal.blueT}}>∃ claim in disguise</b>.{" "}
            <i>n is even</i> means there exists an integer k with n = 2k. So the translation
            is never invention: you are told such a k exists, and you simply{" "}
            <b style={{color:pal.blueT}}>give it a name</b> so the algebra can hold onto it.
          </>, <>Ogni definizione qui sotto è un'<b style={{color:pal.blueT}}>affermazione ∃ travestita</b>. <i>n è pari</i> vuol dire che esiste un intero k con n = 2k. Quindi la traduzione non è mai un'invenzione: ti viene detto che un tale k esiste, e tu gli <b style={{color:pal.blueT}}>dai semplicemente un nome</b> così l'algebra ci si può aggrappare.</>)}</div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:600,color:pal.ink,
            lineHeight:1.7,marginTop:"0.45rem"}}>{tr(<>
            That is why this works on a definition you have never met. Find the hidden “there
            exists”, name the thing, and you have your first line.
          </>, <>È per questo che funziona anche su una definizione che non hai mai incontrato. Trova il "esiste" nascosto, dai un nome alla cosa, e hai la tua prima riga.</>)}</div>
        </div>

        {[
          {word:tr("n is even", "n è pari"),tag:tr("EVEN", "PARI"),col:pal.teal,
           algebra:"n = 2k",
           where:tr("k is any integer", "k è un intero qualsiasi"),
           why:tr("Even means 2 divides n with no remainder, so n is literally 2 multiplied by something whole. Every even number has this form, no exceptions.", "Pari vuol dire che 2 divide n senza resto, quindi n è letteralmente 2 moltiplicato per qualcosa di intero. Ogni numero pari ha questa forma, senza eccezioni."),
           eg:"4 = 2·2,  18 = 2·9,  100 = 2·50"},
          {word:tr("n is odd", "n è dispari"),tag:tr("ODD", "DISPARI"),col:pal.pur,
           algebra:"n = 2k + 1",
           where:tr("k is any integer", "k è un intero qualsiasi"),
           why:tr("Every odd number sits exactly one step above a multiple of 2. The +1 is what makes it odd; without it, you would have an even number.", "Ogni numero dispari sta esattamente un gradino sopra un multiplo di 2. Il +1 è ciò che lo rende dispari; senza, avresti un numero pari."),
           eg:"1 = 2·0+1,  3 = 2·1+1,  7 = 2·3+1,  99 = 2·49+1"},
          {word:tr("n is a multiple of m", "n è un multiplo di m"),tag:tr("MULTIPLE", "MULTIPLO"),col:pal.blue,
           algebra:"n = mk",
           where:tr("k is any integer", "k è un intero qualsiasi"),
           why:tr("A multiple of m is a number m divides evenly. Writing n = mk makes this literal: n contains m as a factor exactly k times.", "Un multiplo di m è un numero che m divide esattamente. Scrivere n = mk lo rende letterale: n contiene m come fattore esattamente k volte."),
           eg:tr("Multiples of 6:  12 = 6·2,  18 = 6·3,  60 = 6·10", "Multipli di 6:  12 = 6·2,  18 = 6·3,  60 = 6·10")},
          {word:tr("a divides b  (written a|b)", "a divide b  (si scrive a|b)"),tag:tr("DIVIDES", "DIVIDE"),col:pal.gold,
           algebra:"b = ak",
           where:tr("k is some integer", "k è un qualche intero"),
           why:tr("a|b means b splits into groups of a with nothing left over. b = ak makes this literal: b is exactly k copies of a.", "a|b vuol dire che b si divide in gruppi da a senza che avanzi niente. b = ak lo rende letterale: b è esattamente k copie di a."),
           eg:tr("6|18  because  18 = 6·3     |     4|100  because  100 = 4·25", "6|18  perché  18 = 6·3     |     4|100  perché  100 = 4·25")},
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
                color:pal.ink2,fontStyle:"italic",flexBasis:"100%",marginTop:"-0.1rem"}}>{tr(<>
                where {where}</>, <>dove {where}</>)}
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
      topic={tr("Opening a direct proof", "Aprire una dimostrazione diretta")}
      flavour="last"
      coachTip={tr("One of these is not a proof of anything and one is a proof by a different technique. Sort them that way before you pick.", "Una di queste non è una dimostrazione di niente e una è una dimostrazione con un'altra tecnica. Smistale così prima di scegliere.")}
      q={tr("To prove ‘if m and n are odd, then mn is odd’ by direct proof, what should be the first step?", "Per dimostrare 'se m e n sono dispari, allora mn è dispari' con una dimostrazione diretta, quale dovrebbe essere il primo passo?")}
      options={[
        tr("Write m = 2j+1 and n = 2k+1 for integers j and k, then compute mn = (2j+1)(2k+1).", "Scrivi m = 2j+1 e n = 2k+1 con j e k interi, poi calcola mn = (2j+1)(2k+1)."),
        tr("Check several examples: 3×5=15, 7×9=63, 11×13=143. All odd. The pattern is clear.", "Controlla diversi esempi: 3×5=15, 7×9=63, 11×13=143. Tutti dispari. Lo schema è chiaro."),
        tr("Assume mn is even and derive a contradiction.", "Assumi che mn sia pari e ricava una contraddizione."),
      ]}
      wrongNotes={[
        null,
        tr("Three cases, and the claim is about every odd pair there is. An example can disprove a claim and can never prove one.", "Tre casi, e l'affermazione riguarda ogni coppia di dispari che esista. Un esempio può smentire un'affermazione e non può mai dimostrarla."),
        tr("That is a proof by contradiction, and this asks for a direct one. It may well work; it is simply not the method on the table.", "Quella è una dimostrazione per assurdo, e qui se ne chiede una diretta. Potrebbe anche funzionare; semplicemente non è il metodo sul tavolo."),
      ]}
      correct={0}
      explanation={<>
        <ExSteps dark={dark} accent={pal.gold} steps={[
          <>{tr(<>Encode both hypotheses, each with its own letter: <strong>m = 2j+1</strong> and{" "}
            <strong>n = 2k+1</strong>. Two separate odd numbers hide two separate integers, and one
            shared letter would have quietly assumed m = n.</>, <>Codifica entrambe le ipotesi, ciascuna con la sua lettera: <strong>m = 2j+1</strong> e <strong>n = 2k+1</strong>. Due numeri dispari separati nascondono due interi separati, e una lettera in comune avrebbe assunto in silenzio che m = n.</>)}</>,
          <>{tr(<>Compute: mn = <strong>4jk+2j+2k+1</strong>.</>, <>Calcola: mn = <strong>4jk+2j+2k+1</strong>.</>)}</>,
          <>{tr(<>Regroup into the shape you are aiming at: <strong>2(2jk+j+k)+1</strong>, two times an
            integer plus one, which is the definition of odd.</>, <>Raggruppa nella forma a cui miri: <strong>2(2jk+j+k)+1</strong>, due per un intero più uno, che è la definizione di dispari.</>)}</>,
        ]}/>
        <div style={{marginTop:"0.7rem"}}>{tr(<>
          The option that checks examples is evidence. The one that assumes mn is even is contradiction, a different technique entirely.
        </>, <>L'opzione che controlla esempi è un indizio. Quella che assume mn pari è l'assurdo, un'altra tecnica del tutto.</>)}</div>
      </>}
      takeaway={<>{tr(<>Each hypothesis gets its own fresh letter. Sharing a letter between two independent objects quietly adds an assumption nobody gave you, and it is the most common way a first proof breaks.</>, <>Ogni ipotesi ha la sua lettera nuova. Condividere una lettera tra due oggetti indipendenti aggiunge in silenzio un'ipotesi che nessuno ti ha dato, ed è il modo più comune in cui si rompe una prima dimostrazione.</>)}</>}
      hint={tr("m odd and n odd are two independent facts about two independent numbers. Count how many separate letters an honest encoding needs before you read the options.", "m dispari e n dispari sono due fatti indipendenti su due numeri indipendenti. Conta quante lettere separate servono a una codifica corretta prima di leggere le opzioni.")}
      onAnswer={v=>{if(v){pi.clearWrong();setAns(true)}else{pi.bumpWrong(tr("Check what 3×5 = 15 actually establishes. It establishes that 3×5 is odd, and leaves infinitely many pairs untouched.", "Controlla che cosa stabilisce davvero 3×5 = 15. Stabilisce che 3×5 è dispari, e lascia intatte infinite coppie."))}}}
    />}

    {ans&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(68,51,204,0.1)":"rgba(68,51,204,0.11)",
        border:`1.5px solid ${pal.blue}`,fontFamily:"'Fraunces',serif",
        fontSize:"1.3rem",color:pal.ink,lineHeight:1.72}}>{tr(<>
        Direct proof: assume the hypothesis, <strong style={{color:pal.blueT}}>encode it
        algebraically</strong>, manipulate to the conclusion. The central skill is translation,
        and every definition you translate is a hidden{" "}
        <strong style={{color:pal.blueT}}>∃</strong> whose witness you are simply naming.{" "}
        <span style={{fontWeight:700}}>Once n = 2k+1, the algebra leads you where you need to
        go.</span></>, <>Dimostrazione diretta: assumi l'ipotesi, <strong style={{color:pal.blueT}}>codificala algebricamente</strong>, manipola fino alla conclusione. L'abilità centrale è la traduzione, e ogni definizione che traduci è un <strong style={{color:pal.blueT}}>∃</strong> nascosto il cui testimone stai solo nominando. <span style={{fontWeight:700}}>Una volta che n = 2k+1, l'algebra ti porta dove devi andare.</span></>)}
      </div>
      <Badge dark={dark} label={tr("direct proof · hypothesis · algebraic encoding · conclude", "dimostrazione diretta · ipotesi · codifica algebrica · concludi")}/>
      <SlideVerdict dark={dark}/>
      <Next dark={dark} onClick={next} label={tr("Assume the opposite, watch it break →", "Assumi il contrario, guardalo rompersi →")}/>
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
    {label:tr("Claim", "Affermazione"),phase:"Setup",
     prompt:tr("√2 is irrational. What does that actually mean?", "√2 è irrazionale. Che cosa vuol dire davvero?"),
     options:[tr("It cannot be written as a fraction a/b of integers with b not zero, no matter how you choose a and b.", "Non si può scrivere come frazione a/b di interi con b diverso da zero, comunque si scelgano a e b."),
              tr("It’s simply a very large number.", "È semplicemente un numero molto grande."),
              tr("It cannot be computed to any decimal places at all.", "Non si può calcolare per nessuna cifra decimale.")],
     correct:0,
     wrongNotes:[
      null,
      tr("√2 is about 1.414, which is not large at all. Irrational is about what it cannot be WRITTEN as, never about size.", "√2 vale circa 1,414, che non è affatto grande. Irrazionale riguarda quello come cui non si può SCRIVERE, mai la grandezza."),
      tr("It can be computed to as many places as you like, and that is the point: the digits never fall into a repeat, because no fraction is behind them.", "Si può calcolare con tutte le cifre che vuoi, ed è proprio questo il punto: le cifre non cadono mai in una ripetizione, perché dietro non c'è nessuna frazione."),
     ],
     text:tr("√2 is irrational.", "√2 è irrazionale."),
     note:tr("√2 cannot be written as a fraction a/b where a and b are integers, b is not zero, and the two share no common factor.", "√2 non si può scrivere come frazione a/b dove a e b sono interi, b non è zero, e i due non hanno fattori in comune.")},
    {label:tr("Assume opposite", "Assumi il contrario"),phase:"Setup",
     prompt:tr("A proof by contradiction always opens the same way. What should you assume instead of the claim?", "Una dimostrazione per assurdo si apre sempre allo stesso modo. Che cosa dovresti assumere al posto dell'affermazione?"),
     options:[tr("Assume √2 IS rational, for the sake of contradiction.", "Assumi che √2 SIA razionale, per arrivare a un assurdo."),
              tr("Assume √2 = 1.5, to make the arithmetic simple.", "Assumi √2 = 1,5, per semplificare i conti."),
              tr("List every rational number and check whether any equals √2.", "Elenca ogni numero razionale e controlla se qualcuno è uguale a √2.")],
     correct:0,
     wrongNotes:[
      null,
      tr("Picking one value proves something about 1.5 and nothing about √2. The assumption has to be the claim’s opposite, in full generality.", "Scegliere un valore dimostra qualcosa su 1,5 e niente su √2. L'ipotesi deve essere il contrario dell'affermazione, in piena generalità."),
      tr("There are infinitely many rationals, so that list never ends. Contradiction exists precisely so you never have to walk it.", "I razionali sono infiniti, quindi quella lista non finisce mai. L'assurdo esiste proprio perché tu non debba mai percorrerla."),
     ],
     text:tr("Suppose for contradiction that √2 IS rational.", "Supponi per assurdo che √2 SIA razionale."),
     note:tr("Nobody is asking you to believe it. You assume the opposite on purpose, hand it a rope, and wait.", "Nessuno ti chiede di crederci. Assumi il contrario apposta, gli dai abbastanza corda, e aspetti.")},
    {label:tr("Write it", "Scrivilo"),phase:"Setup",
     prompt:tr("If √2 is rational, how must you be able to write it, to set up the strongest possible assumption?", "Se √2 è razionale, come devi poterlo scrivere, per impostare l'ipotesi più forte possibile?"),
     options:[tr("As a/b, where a and b are integers with no common factors (fully reduced).", "Come a/b, dove a e b sono interi senza fattori in comune (ridotta ai minimi termini)."),
              tr("As a/b, for any integers a and b, possibly sharing factors.", "Come a/b, per interi qualsiasi a e b, che magari hanno fattori in comune."),
              tr("As a whole number.", "Come numero intero.")],
     correct:0,
     wrongNotes:[
      null,
      tr("Allowing common factors is legal and buys nothing. The contradiction at the end is exactly that a and b share one, so cancelling first is what sets the trap.", "Ammettere fattori comuni è lecito e non porta a niente. La contraddizione alla fine è proprio che a e b ne hanno uno in comune, quindi semplificare prima è ciò che prepara la trappola."),
      tr("Rational includes fractions, and assuming a whole number assumes far more than you were given. The assumption has to be as weak as the claim allows.", "Razionale comprende le frazioni, e assumere un numero intero assume molto più di quello che ti è stato dato. L'ipotesi deve essere la più debole che l'affermazione permette."),
     ],
     text:tr("Then √2 = a/b, where a, b are integers with no common factors (fully reduced fraction).", "Allora √2 = a/b, dove a, b sono interi senza fattori in comune (frazione ridotta ai minimi termini)."),
     note:tr("Every rational really can be written fully reduced, and here is why it costs nothing: keep cancelling common factors and the numerator is a positive integer getting smaller each time, so it cannot go on forever. And it is the trap: you set it here, and it does not spring until the very last line.", "Ogni razionale si può davvero scrivere ridotto ai minimi termini, ed ecco perché non costa niente: continua a semplificare i fattori comuni e il numeratore è un intero positivo che diventa più piccolo ogni volta, quindi non può andare avanti per sempre. Ed è la trappola: la prepari qui, e non scatta fino all'ultimissima riga.")},
    {label:tr("Square both sides", "Eleva al quadrato entrambi i lati"),phase:"Argument",
     prompt:tr("Square both sides of √2 = a/b to eliminate the root. What do you get?", "Eleva al quadrato entrambi i lati di √2 = a/b per eliminare la radice. Che cosa ottieni?"),
     options:["2 = a²/b², so a² = 2b².","2 = a/b², so a = 2b².","4 = a²/b², so a² = 4b²."],
     correct:0,
     wrongNotes:[
      null,
      tr("Only the bottom got squared. Squaring a/b squares both parts of it: a² over b².", "È stato elevato al quadrato solo il denominatore. Elevare al quadrato a/b eleva entrambe le parti: a² su b²."),
      tr("The left side is (√2)², and squaring a square root gives 2. The 4 came from squaring the 2 rather than the root.", "Il lato sinistro è (√2)², ed elevare al quadrato una radice quadrata dà 2. Il 4 è venuto dall'elevare al quadrato il 2 invece della radice."),
     ],
     text:"2 = a²/b², so a² = 2b².",
     note:tr("The root is gone. What is left is a plain sentence about two whole numbers, and whole numbers you can push around.", "La radice è sparita. Quello che resta è una semplice frase su due numeri interi, e i numeri interi li puoi spostare come vuoi.")},
    {label:tr("Conclude about a", "Concludi su a"),phase:"Argument",
     prompt:tr("a² = 2b² means a² is even. What must be true of a itself?", "a² = 2b² vuol dire che a² è pari. Che cosa deve valere per a stesso?"),
     options:[tr("a must be even too.", "Anche a deve essere pari."),tr("a must be odd.", "a deve essere dispari."),tr("a’s parity can’t be determined from this.", "La parità di a non si può determinare da qui.")],
     correct:0,
     wrongNotes:[
      null,
      tr("An odd number squared is odd, so an odd a could never produce an even a². Try it: 3² is 9.", "Un numero dispari al quadrato è dispari, quindi una a dispari non potrebbe mai produrre una a² pari. Prova: 3² fa 9."),
      tr("It can be determined. a² is even, and only an even number squares to an even one.", "Si può determinare. a² è pari, e solo un numero pari al quadrato dà un pari."),
     ],
     text:tr("a² is even (it equals 2b²). So a must be even. Write a = 2k.", "a² è pari (è uguale a 2b²). Quindi a deve essere pari. Scrivi a = 2k."),
     note:tr("If a were odd, a² would be odd; you proved that yourself in the direct-proof slide. So a² even forces a even.", "Se a fosse dispari, a² sarebbe dispari; l'hai dimostrato tu stesso nella slide sulla dimostrazione diretta. Quindi a² pari obbliga a pari.")},
    {label:tr("Substitute", "Sostituisci"),phase:"Argument",
     prompt:tr("Substitute a = 2k into a² = 2b² and simplify. What do you get?", "Sostituisci a = 2k in a² = 2b² e semplifica. Che cosa ottieni?"),
     options:["b² = 2k²","b² = 4k²","b = 2k²"],
     correct:0,
     wrongNotes:[
      null,
      tr("The 2 on the right was never divided out. (2k)² is 4k², and that equals 2b², so b² comes to 2k².", "Il 2 a destra non è mai stato diviso via. (2k)² fa 4k², che è uguale a 2b², quindi b² viene 2k²."),
      tr("A square went missing. The equation is about b², and taking a root here is both unnecessary and wrong.", "È sparito un quadrato. L'equazione riguarda b², e fare una radice qui è sia inutile sia sbagliato."),
     ],
     text:"(2k)² = 2b², so 4k² = 2b², so b² = 2k².",
     note:tr("One substitution, and the same equation is now talking about b instead of a. Watch what it says about it.", "Una sostituzione, e la stessa equazione ora parla di b invece che di a. Guarda che cosa dice su di lui.")},
    {label:tr("Conclude about b", "Concludi su b"),phase:"Argument",
     prompt:tr("b² = 2k² means b² is even too. By the same reasoning as before, what follows?", "b² = 2k² vuol dire che anche b² è pari. Con lo stesso ragionamento di prima, che cosa segue?"),
     options:[tr("b must be even as well.", "Anche b deve essere pari."),tr("b must be odd.", "b deve essere dispari."),tr("Nothing, b’s parity is unrelated to a’s.", "Niente, la parità di b non c'entra con quella di a.")],
     correct:0,
     wrongNotes:[
      null,
      tr("Same step as the one you ran for a, and it went the other way then. An even square forces an even root.", "Stesso passaggio di quello che hai fatto per a, e allora è andato nell'altro verso. Un quadrato pari obbliga una radice pari."),
      tr("It is not about a at all. b² is even on its own evidence, and that alone forces b to be even.", "Non riguarda affatto a. b² è pari per conto suo, e questo da solo obbliga b a essere pari."),
     ],
     text:tr("b² is even. So b is also even.", "b² è pari. Quindi anche b è pari."),
     note:tr("Exactly the argument you just ran on a, reused without a word of new work.", "Esattamente l'argomento che hai appena fatto su a, riusato senza una parola di lavoro nuovo.")},
    {label:tr("⚡ Contradiction", "⚡ Contraddizione"),phase:"Argument",
     prompt:tr("a and b are both even. Why is that fatal to the assumption?", "a e b sono entrambi pari. Perché questo è fatale per l'ipotesi?"),
     options:[tr("Both share the factor 2, but we assumed a/b had no common factors at all.", "Hanno in comune il fattore 2, ma avevamo assunto che a/b non avesse nessun fattore comune."),
              tr("Even numbers can’t be squared.", "I numeri pari non si possono elevare al quadrato."),
              tr("It means a/b actually equals 1, which is false.", "Vuol dire che a/b in realtà vale 1, il che è falso.")],
     correct:0,
     wrongNotes:[
      null,
      tr("They can be squared, and nothing in the proof says otherwise. The clash is with the assumption that a/b was already fully reduced.", "Si possono elevare al quadrato, e niente nella dimostrazione dice il contrario. Lo scontro è con l'ipotesi che a/b fosse già ridotta ai minimi termini."),
      tr("Sharing a factor of 2 says nothing about what the ratio equals. What it contradicts is the word reduced.", "Avere in comune un fattore 2 non dice niente su quanto valga il rapporto. Quello che contraddice è la parola ridotta."),
     ],
     text:tr("Both a and b are even; they share the factor 2. But we assumed they had no common factors. ↯", "Sia a sia b sono pari; hanno in comune il fattore 2. Ma avevamo assunto che non avessero fattori comuni. ↯"),
     note:tr("↯ is the symbol for a contradiction. And notice where this one came from: not from outside, but from the assumption eating itself.", "↯ è il simbolo di una contraddizione. E nota da dove è venuta questa: non da fuori, ma dall'ipotesi che ha divorato se stessa.")},
    {label:tr("Conclude", "Concludi"),phase:"Conclusion",
     prompt:tr("Assuming √2 is rational led to an impossible situation. What must you conclude?", "Assumere che √2 sia razionale ha portato a una situazione impossibile. Che cosa devi concludere?"),
     options:[tr("√2 is irrational, the assumption must have been false.", "√2 è irrazionale, l'ipotesi doveva essere falsa."),
              tr("√2 = a/b after all, contradiction or not.", "√2 = a/b comunque, contraddizione o no."),
              tr("The proof is inconclusive and needs a different approach.", "La dimostrazione non è conclusiva e serve un altro approccio.")],
     correct:0,
     wrongNotes:[
      null,
      tr("A contradiction is not something to live alongside. One of the assumptions has to go, and only one was ever made.", "Una contraddizione non è qualcosa con cui si può convivere. Una delle ipotesi deve cadere, e ne è stata fatta una sola."),
      tr("It is as conclusive as proofs get. Every line after the assumption was forced, so the only thing that can be wrong is the assumption itself.", "È conclusiva quanto lo può essere una dimostrazione. Ogni riga dopo l'ipotesi era obbligata, quindi l'unica cosa che può essere sbagliata è l'ipotesi stessa."),
     ],
     text:tr("Therefore √2 is irrational. ∎", "Quindi √2 è irrazionale. ∎"),
     note:tr("Exactly one line in that chain was chosen rather than forced, and it was the assumption. So the assumption is what breaks. √2 is not a fraction, and nobody is ever going to find one.", "Esattamente una riga in quella catena è stata scelta invece che obbligata, ed era l'ipotesi. Quindi è l'ipotesi a rompersi. √2 non è una frazione, e nessuno ne troverà mai una.")},
  ]


  // Pi watched this question in silence before. A miss now brings a real
  // hand on the first attempt, because a second blind guess teaches nothing.
  const pi = useCoachCompanion({ dark, wrongThreshold: 1 })

  return<>
    <CoachTakeover {...pi.takeoverProps}/>
    <SlideIntro dark={dark} beats={[
      {mood:"exploring",eyebrow:"Coach Pi",
       text:tr("We break an assumption on purpose and watch it collapse.", "Rompiamo un'ipotesi apposta e la guardiamo crollare.")},
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}}>
      <div className="kaus-eyebrow" style={{display:"flex",alignItems:"center",gap:"0.55rem",marginBottom:"1.3rem"}}>
        <div style={{width:"20px",height:"3px",borderRadius:"2px",background:pal.blue,flexShrink:0}}/>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,
          color:pal.blueT,textTransform:"uppercase",letterSpacing:"0.15em"}}>{tr(<>
          Proof by contradiction
        </>, <>Dimostrazione per assurdo</>)}</div>
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.75rem,7.2vw,2.3rem)",fontWeight:800,
        color:pal.ink,lineHeight:1.2,letterSpacing:"-0.02em",marginBottom:"1rem"}}>{tr(<>
        To prove something is true,<br/>
        <span style={{color:pal.redT}}>assume it is false. Then watch reality break.</span></>, <>Per dimostrare che qualcosa è vero,<br/><span style={{color:pal.redT}}>assumi che sia falso. Poi guarda la realtà rompersi.</span></>)}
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
        background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>{tr(<>
        A direct proof walks forward from the hypothesis. Some claims hand you nothing to walk
        from: “no fraction equals √2” gives you no fraction to pick up. <b style={{color:pal.sandT,fontWeight:800}}>So you start from the opposite instead.</b></>, <>Una dimostrazione diretta cammina in avanti dall'ipotesi. Alcune affermazioni non ti danno niente da cui camminare: "nessuna frazione è uguale a √2" non ti dà nessuna frazione da prendere in mano. <b style={{color:pal.sandT,fontWeight:800}}>Quindi parti invece dal contrario.</b></>)}
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,
        color:pal.ink,lineHeight:1.5,marginBottom:"0.45rem"}}>{tr(<>
        Instead of proving P is true, assume P is false and show that assumption
        leads somewhere logically impossible.
      </>, <>Invece di dimostrare che P è vera, assumi che P sia falsa e mostra che quell'ipotesi porta da qualche parte di logicamente impossibile.</>)}</div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:600,color:pal.ink,
        lineHeight:1.65,marginBottom:"0.95rem"}}>{tr(<>
        Contradictions cannot exist, so the assumption was wrong, so P must be true.
      </>, <>Le contraddizioni non possono esistere, quindi l'ipotesi era sbagliata, quindi P deve essere vera.</>)}</div>

      <div style={{textAlign:"center",padding:"1.05rem 0.9rem",borderRadius:12,marginBottom:"0.9rem",
        border:`2px solid ${pal.pur}50`,background:dark?`${pal.pur}12`:`${pal.pur}07`}}>
        {/* "What IT proved" had no antecedent: nothing on the page had yet
            named a proof. This card points at the proof waiting under the
            control below, which is where √2 actually gets run. It used to
            point at "where this slide ends up", which names a slide and was
            not true of the ending either: the ending is the recap. */}
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
          letterSpacing:"0.12em",textTransform:"uppercase",color:pal.purT,marginBottom:"0.5rem"}}>{tr(<>
          The most famous one, and the proof waiting below
        </>, <>La più famosa, e la dimostrazione che aspetta qui sotto</>)}</div>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"clamp(1.9rem,8vw,2.6rem)",fontWeight:800,
          color:pal.purT,lineHeight:1.15}}>
          √2 ≠ a/b
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
          lineHeight:1.65,marginTop:"0.5rem"}}>{tr(<>
          For no integers a and b. Not a hard fraction to find: no fraction at all.
        </>, <>Per nessuna coppia di interi a e b. Non una frazione difficile da trovare: nessuna frazione del tutto.</>)}</div>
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
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.7}}>{tr(<>
          This was not a technical nuisance when it was found. It broke something the Greeks
          believed about what numbers were, and the proof below is why they could not argue
          with it.
        </>, <>Quando fu trovata non era un fastidio tecnico. Ruppe qualcosa che i Greci credevano su che cosa fossero i numeri, e la dimostrazione qui sotto è il motivo per cui non poterono contestarla.</>)}</div>
      </div>
    </motion.div>

    {/* The first decision on the slide, before a word of technique. */}
    <div style={{borderRadius:12,overflow:"hidden",marginBottom:"0.6rem",
      border:`2px solid ${pal.pur}55`}}>
      <div style={{padding:"0.75rem 1rem",background:dark?`${pal.pur}12`:`${pal.pur}08`,
        borderBottom:`1.5px solid ${pal.pur}30`,
        fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,color:pal.purT}}>{tr(<>
        Before any technique: where would you start?
      </>, <>Prima di qualunque tecnica: da dove cominceresti?</>)}</div>
      <div style={{padding:"0.9rem 1rem",background:dark?"rgba(0,0,0,0.12)":"#fff"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:700,
          color:pal.ink,lineHeight:1.5,marginBottom:"0.3rem"}}>{tr(<>
          No fraction squares to exactly 2.
        </>, <>Nessuna frazione al quadrato fa esattamente 2.</>)}</div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
          lineHeight:1.7,marginBottom:"0.75rem"}}>{tr(<>
          That is the claim. There are infinitely many fractions, so you cannot look at them
          one at a time. Pick the opening move.
        </>, <>Questa è l'affermazione. Le frazioni sono infinite, quindi non puoi guardarle una alla volta. Scegli la mossa d'apertura.</>)}</div>
        <div style={{display:"flex",flexDirection:"column",gap:"0.5rem"}}>
          {[
            {t:tr("Test fractions, finer and finer, until one of them squares to 2", "Prova frazioni, sempre più fini, finché una al quadrato fa 2"),
             ok:false,col:pal.red,
             note:<>{tr(<>A search can run forever and prove nothing: 1.414², 1.4142², 1.41421² all
               land near 2 and none of them lands on it, and “I did not find one” is not
               “there is not one”. Infinitely many candidates cannot be ruled out one by one.</>, <>Una ricerca può andare avanti per sempre e non dimostrare niente: 1,414², 1,4142², 1,41421² arrivano tutti vicino a 2 e nessuno ci arriva sopra, e "non l'ho trovato" non è "non c'è". Infiniti candidati non si escludono uno per uno.</>)}</>},
            {t:tr("Suppose some fraction does square to 2, and see what that forces", "Supponi che una frazione al quadrato faccia 2, e guarda che cosa ne segue"),
             ok:true,col:pal.teal,
             note:<>{tr(<>This is the move. The claim says no such thing exists, so it hands a direct
               proof <b>nothing to hold</b>: no object, no equation, no first line. Assuming the
               thing exists produces it out of thin air, with every property the claim said it
               would have, and now there is something to work on.</>, <>È questa la mossa. L'affermazione dice che una cosa così non esiste, quindi a una dimostrazione diretta non dà <b>niente su cui fare presa</b>: nessun oggetto, nessuna equazione, nessuna prima riga. Assumere che la cosa esista la produce dal nulla, con ogni proprietà che l'affermazione diceva avrebbe avuto, e ora c'è qualcosa su cui lavorare.</>)}</>},
            {t:tr("Find the largest fraction whose square is still below 2", "Trova la frazione più grande il cui quadrato sta ancora sotto 2"),
             ok:false,col:pal.red,
             note:<>{tr(<>There is no largest one, and even if there were, this answers a question
               nobody asked. The claim is about <b>every</b> fraction, so the proof has to be
               about an unnamed one, not a particular one.</>, <>Non ce n'è una più grande, e anche se ci fosse, questo risponde a una domanda che nessuno ha fatto. L'affermazione riguarda <b>ogni</b> frazione, quindi la dimostrazione deve riguardarne una senza nome, non una in particolare.</>)}</>},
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
                    {ok?tr("the opening move", "la mossa d'apertura"):tr("not this one", "non questa")}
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
        fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,color:pal.redT}}>{tr(<>
        How contradiction works, the logic
      </>, <>Come funziona l'assurdo, la logica</>)}</div>
      <div style={{padding:"0.9rem 1rem",background:dark?"rgba(0,0,0,0.12)":"#fff",
        display:"flex",flexDirection:"column",gap:"0.55rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.72}}>{tr(<>
          In logic: if a statement P leads to a contradiction, then P must be false.
          This is called <em>reductio ad absurdum</em>, <i>reduction to the absurd</i>,
          and it is the oldest proof technique anyone still uses by name.
        </>, <>In logica: se un enunciato P porta a una contraddizione, allora P deve essere falso. Si chiama <em>reductio ad absurdum</em>, <i>riduzione all'assurdo</i>, ed è la tecnica di dimostrazione più antica che si usi ancora chiamandola per nome.</>)}</div>
        <div style={{display:"flex",flexDirection:"column",gap:"0.35rem"}}>
          {[
            {label:tr("You want to prove", "Vuoi dimostrare"),col:pal.blue,t:tr("Q is true", "Q è vera")},
            {label:tr("Assume instead", "Assumi invece"),col:pal.red,t:tr("¬Q (Q is false)", "¬Q (Q è falsa)")},
            {label:tr("Derive", "Ricava"),col:pal.gold,t:tr("a contradiction, something that cannot be true", "una contraddizione, qualcosa che non può essere vero")},
            {label:tr("Conclude", "Concludi"),col:pal.teal,t:tr("since ¬Q leads to absurdity, Q must be true ∎", "siccome ¬Q porta all'assurdo, Q deve essere vera ∎")},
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
            fontSize:"1.12rem",fontWeight:800,letterSpacing:"0.06em",color:pal.goldT}}>{tr(<>
            When contradiction is the natural move
          </>, <>Quando l'assurdo è la mossa naturale</>)}</div>
          <div style={{padding:"1rem",background:dark?"rgba(0,0,0,0.15)":"#fff"}}>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:700,
              color:pal.ink,lineHeight:1.45,marginBottom:"0.75rem"}}>{tr(<>
              Reach for it when the claim says{" "}
              <span style={{color:pal.goldT}}>no such thing exists</span>.
            </>, <>Usalo quando l'affermazione dice che <span style={{color:pal.goldT}}>una cosa così non esiste</span>.</>)}</div>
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
              lineHeight:1.75,marginBottom:"0.85rem"}}>{tr(<>
              A claim of non-existence gives a direct proof <b style={{color:pal.goldT}}>nothing to
              hold</b>: no object, so no equation, so no first line.
            </>, <>Un'affermazione di non esistenza non dà a una dimostrazione diretta <b style={{color:pal.goldT}}>niente su cui fare presa</b>: nessun oggetto, quindi nessuna equazione, quindi nessuna prima riga.</>)}</div>
            <div style={{display:"flex",flexDirection:"column",gap:"0.45rem"}}>
              {[
                {claim:tr("√2 is irrational", "√2 è irrazionale"),neg:tr("suppose √2 = a/b, fully reduced", "supponi √2 = a/b, ridotta ai minimi termini"),
                 got:tr("two integers and a shared-factor rule to break", "due interi e una regola sui fattori comuni da rompere")},
                {claim:tr("There are infinitely many primes", "Ci sono infiniti numeri primi"),neg:tr("suppose the list p₁ … pₙ is all of them", "supponi che la lista p₁ … pₙ li contenga tutti"),
                 got:tr("a finite list you can multiply together", "una lista finita che puoi moltiplicare")},
                {claim:tr("No rational number squares to 3", "Nessun numero razionale al quadrato fa 3"),neg:tr("suppose some a/b does", "supponi che un a/b lo faccia"),
                 got:tr("an equation a² = 3b² to chase", "un'equazione a² = 3b² da inseguire")},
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
                    lineHeight:1.6,marginTop:"0.25rem"}}>{tr(<>
                    now you own: {got}</>, <>ora ti appartiene: {got}</>)}
                  </div>
                </motion.div>
              ))}
            </div>
            <div style={{marginTop:"0.85rem",fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
              color:pal.ink,lineHeight:1.72}}>{tr(<>
              Same pattern every time, and it is the negation rule from the language slide doing
              the work: <b style={{color:pal.tealT}}>¬(∃x: P(x))</b> is what you are proving, so{" "}
              <b style={{color:pal.tealT}}>∃x: P(x)</b> is what you assume, and the x it gives you
              is your first line.
            </>, <>Ogni volta lo stesso schema, ed è la regola della negazione della slide sul linguaggio a fare la differenza: <b style={{color:pal.tealT}}>¬(∃x: P(x))</b> è quello che stai dimostrando, quindi <b style={{color:pal.tealT}}>∃x: P(x)</b> è quello che assumi, e la x che ti dà è la tua prima riga.</>)}</div>
            <div style={{marginTop:"0.5rem"}}>
              <ExBeats dark={dark} accent={pal.blue} beats={[
                {k:tr("One warning worth carrying", "Un avvertimento che vale la pena portarsi dietro"), read:<>{tr(<>A contradiction proof can close a question
                  without ever handing you the object the question was about.</>, <>Una dimostrazione per assurdo può chiudere una domanda senza mai darti l'oggetto di cui parlava la domanda.</>)}</>},
                {k:tr("Which half it settles", "Quale metà decide"), read:<>{tr(<><strong style={{color:pal.blueT}}><i>no such
                  thing exists</i> gets settled; <i>here is one, and here is how to build it</i>{" "}
                  does not</strong>, which is why mathematicians reach for a direct proof when one
                  is available.</>, <><strong style={{color:pal.blueT}}><i>una cosa così non esiste</i> viene deciso; <i>eccone una, ed ecco come costruirla</i> no</strong>, ed è per questo che i matematici usano una dimostrazione diretta quando ce n'è una disponibile.</>)}</>},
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
            fontSize:"1.03rem",fontWeight:700,marginTop:"0.3rem"}}>{tr(<>✓ Run the proof that broke Greek mathematics</>, <>✓ Fai girare la dimostrazione che ruppe la matematica greca</>)}</div>
        ) : (
          <motion.button whileHover={{scale:1.02,y:-1}} whileTap={{scale:0.97}}
            onClick={()=>setStep(1)}
            style={{width:"100%",padding:"0.75rem",borderRadius:12,border:"none",cursor:"pointer",
              background:pal.redF,color:"#fff",fontFamily:"'Fraunces',serif",
              fontSize:"1.12rem",fontWeight:700,marginTop:"0.3rem"}}>{tr(<>
            Run the proof that broke Greek mathematics →
          </>, <>Fai girare la dimostrazione che ruppe la matematica greca →</>)}</motion.button>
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
        fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,color:pal.purT}}>{tr(<>
        Proving √2 is irrational
      </>, <>Dimostrare che √2 è irrazionale</>)}</div>
      <div style={{padding:"0.9rem 1rem",background:dark?"rgba(0,0,0,0.12)":"#fff",
        display:"flex",flexDirection:"column",gap:"0.35rem"}}>
        {/* The claim being attacked, plus a two word pill, rather than two
            lines of stage direction. */}
        <div style={{textAlign:"center",marginBottom:"0.35rem"}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:700,
            color:pal.ink,lineHeight:1.4}}>{tr(<>
            Suppose <span style={{color:pal.purT,fontWeight:800}}>√2 = a/b</span>. Watch what breaks.
          </>, <>Supponi <span style={{color:pal.purT,fontWeight:800}}>√2 = a/b</span>. Guarda che cosa si rompe.</>)}</div>
          <div style={{display:"inline-flex",alignItems:"center",gap:"0.5rem",marginTop:"0.6rem",
            fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
            letterSpacing:"0.08em",textTransform:"uppercase",color:pal.purT,
            background:dark?`${pal.pur}22`:`${pal.pur}12`,border:`1.5px solid ${pal.pur}`,
            borderRadius:20,padding:"0.42rem 1rem"}}>
            <motion.span animate={{x:[0,4,0]}} transition={{duration:1.5,repeat:Infinity,ease:"easeInOut"}}
              style={{display:"inline-block"}}>▸</motion.span>{tr(<>
            Pick each move
          </>, <>Scegli ogni mossa</>)}</div>
        </div>
        {/* `prove` because the slide has already asserted √2 ≠ a/b as a
            finished result; this is the reader checking it rather than taking
            it on trust. */}
        <DecisionProof dark={dark} pal={pal} steps={sqrtSteps} accent={pal.pur}
          flavour="prove" topic={tr("√2 is irrational", "√2 è irrazionale")}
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
        fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,color:pal.blueT}}>{tr(<>
        Why this result was devastating
      </>, <>Perché questo risultato fu devastante</>)}</div>
      <div style={{padding:"0.9rem 1rem",background:dark?"#0e0c18":"#fafaff",
        display:"flex",flexDirection:"column",gap:"0.55rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.72}}>{tr(<>
          The Pythagorean school believed that all of reality could be described
          by ratios of whole numbers. “All is number,” Pythagoras said,
          and by “number” he meant integers and their ratios.
        </>, <>La scuola pitagorica credeva che tutta la realtà si potesse descrivere con rapporti di numeri interi. "Tutto è numero," diceva Pitagora, e per "numero" intendeva gli interi e i loro rapporti.</>)}</div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.72}}>{tr(<>
          √2 appears naturally: it is the diagonal of a unit square, a physical length
          that exists in the world and can be measured with a ruler.
          But this proof shows it cannot be expressed as any fraction.{" "}
          <strong style={{color:pal.goldT}}>It is a number that fits nowhere in their entire worldview</strong>.
        </>, <>√2 compare in modo naturale: è la diagonale di un quadrato unitario, una lunghezza fisica che esiste nel mondo e si può misurare con un righello. Ma questa dimostrazione mostra che non si può esprimere come nessuna frazione. <strong style={{color:pal.goldT}}>È un numero che non trova posto da nessuna parte in tutta la loro visione del mondo</strong>.</>)}</div>
        {/* Hero line, three short verdicts as chips, and the concession that
            makes the point land kept underneath at supporting weight, so the
            sentence carrying the whole slide is not the last four words of
            five uniform lines. */}
        <div style={{padding:"1rem 1.05rem",borderRadius:12,
          background:dark?`${pal.teal}0e`:`${pal.teal}08`,borderLeft:`4px solid ${pal.teal}`}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",fontWeight:700,
            color:pal.ink,lineHeight:1.4,marginBottom:"0.65rem"}}>{tr(<>
            It left <span style={{color:pal.tealT}}>no escape</span>.
          </>, <>Non lasciò <span style={{color:pal.tealT}}>nessuna via d'uscita</span>.</>)}</div>
          <div style={{display:"flex",gap:"0.4rem",flexWrap:"wrap",marginBottom:"0.7rem"}}>
            {[tr("You cannot argue with it", "Non puoi contestarla"),tr("You cannot find the flaw", "Non puoi trovare il difetto"),tr("You can only accept it", "Puoi solo accettarla")].map((t,i)=>(
              <motion.span key={i} initial={{opacity:0,scale:0.9}} animate={{opacity:1,scale:1}}
                transition={{delay:0.12+i*0.1,type:"spring",stiffness:300}}
                style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
                  padding:"0.4rem 0.85rem",borderRadius:999,fontWeight:600,
                  border:`1.5px solid ${pal.teal}55`,background:dark?`${pal.teal}12`:`${pal.teal}0a`}}>
                {t}
              </motion.span>
            ))}
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.72}}>{tr(<>
            If you accept the rules of logic, you must accept the conclusion, even when it
            destroys your entire philosophy of mathematics.
            <strong style={{color:pal.tealT}}> That is what proof does.</strong></>, <>Se accetti le regole della logica, devi accettare la conclusione, anche quando distrugge tutta la tua filosofia della matematica.<strong style={{color:pal.tealT}}> È questo che fa una dimostrazione.</strong></>)}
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
      topic={tr("Where the argument actually bites", "Dove l'argomento morde davvero")}
      flavour="listen"
      coachTip={tr("Every step you committed is still on the screen above. One of them produced a second conclusion out of the first, and that is the one to re-run.", "Ogni passaggio a cui ti sei impegnato è ancora sullo schermo qui sopra. Uno di loro ha prodotto una seconda conclusione dalla prima, ed è quello da rifare.")}
      q={tr("Take the same nine steps and put √4 where √2 was. Every line survives until one of them stops being forced. Which?", "Prendi gli stessi nove passaggi e metti √4 dove c'era √2. Ogni riga sopravvive finché una non smette di essere obbligata. Quale?")}
      options={[
        tr("a² = 4b² still makes a even, but it no longer makes b even, so the reduced fraction is never contradicted.", "a² = 4b² rende ancora pari a, ma non rende più pari b, quindi la frazione ridotta non viene mai contraddetta."),
        tr("√4 is a whole number, so it cannot be written as a fraction in lowest terms and the proof never opens.", "√4 è un numero intero, quindi non si può scrivere come frazione ai minimi termini e la dimostrazione non si apre mai."),
        tr("a² = 4b² is no longer an equation between integers, so squaring both sides stops being legal.", "a² = 4b² non è più un'equazione tra interi, quindi elevare al quadrato entrambi i lati smette di essere lecito."),
      ]}
      wrongNotes={[
        null,
        tr("2 is 2/1, a fraction in lowest terms. The proof opens perfectly well on √4, and what gives way is further down.", "2 è 2/1, una frazione ai minimi termini. La dimostrazione si apre benissimo su √4, e quello che cede sta più in basso."),
        tr("It is still an equation between integers: a and b are whole numbers and squaring them is still legal. Every line stays legal, and one of them stops being forced.", "È ancora un'equazione tra interi: a e b sono numeri interi ed elevarli al quadrato è ancora lecito. Ogni riga resta lecita, e una smette di essere obbligata."),
      ]}
      correct={0}
      explanation={<>
        <ExSteps dark={dark} accent={pal.gold} steps={[
          <>{tr(<>With 2: <strong>a² = 2b²</strong> makes a even, so a = 2k and <strong>4k² = 2b²</strong>,
            which is <strong>b² = 2k²</strong>. Dividing by the 2 left one behind on the other side,
            and that is what makes b even too.</>, <>Con 2: <strong>a² = 2b²</strong> rende pari a, quindi a = 2k e <strong>4k² = 2b²</strong>, cioè <strong>b² = 2k²</strong>. Dividere per il 2 ne ha lasciato uno dall'altra parte, ed è questo che rende pari anche b.</>)}</>,
          <>{tr(<>With 4: <strong>a² = 4b²</strong> makes a even, so a = 2k and <strong>4k² = 4b²</strong>,
            which is <strong>k² = b²</strong>. Nothing is left over, and b is free to be odd.</>, <>Con 4: <strong>a² = 4b²</strong> rende pari a, quindi a = 2k e <strong>4k² = 4b²</strong>, cioè <strong>k² = b²</strong>. Non avanza niente, e b è libero di essere dispari.</>)}</>,
          <>{tr(<>So the contradiction never arrives, which is exactly right: <strong>√4 = 2/1</strong> is
            a reduced fraction and nothing should have ruled it out.</>, <>Quindi la contraddizione non arriva mai, ed è esattamente giusto così: <strong>√4 = 2/1</strong> è una frazione ridotta e niente avrebbe dovuto escluderla.</>)}</>,
        ]}/>
        <ExNote dark={dark} accent={pal.gold} label={tr("What the proof was really about", "Di che cosa parlava davvero la dimostrazione")}>{tr(<>
          Not square roots. The prime <strong>2</strong>. The same nine lines close on √3 and on
          √5 and say nothing whatever about √4 or √9.
        </>, <>Non di radici quadrate. Del primo <strong>2</strong>. Le stesse nove righe si chiudono su √3 e su √5 e non dicono assolutamente niente su √4 o √9.</>)}</ExNote>
      </>}
      takeaway={<>{tr(<>A proof that works is worth re-running on a case where it must break, because the line that gives way is the line carrying the real hypothesis. Here it is the step that turns “a is even” into “b is even”, and it needs the multiplier to be prime.</>, <>Una dimostrazione che funziona vale la pena rifarla su un caso in cui deve rompersi, perché la riga che cede è la riga che porta la vera ipotesi. Qui è il passaggio che trasforma "a è pari" in "b è pari", e ha bisogno che il moltiplicatore sia primo.</>)}</>}
      hint={tr("Go to the turning point: a² = 2b² forces a even, you substitute a = 2k, and a factor of 2 lands back on the b side. Do that substitution again with a 4 in place of the 2 and see what is left on each side.", "Vai al punto di svolta: a² = 2b² obbliga a pari, sostituisci a = 2k, e un fattore 2 torna dalla parte di b. Rifai quella sostituzione con un 4 al posto del 2 e guarda che cosa resta da ciascun lato.")}
      onAnswer={v=>{if(v){pi.clearWrong();setAns(true)}else{pi.bumpWrong(tr("√4 = 2/1 is a perfectly reduced fraction, so the proof is right to fail here. The question is which single line lets it.", "√4 = 2/1 è una frazione perfettamente ridotta, quindi la dimostrazione ha ragione a fallire qui. La domanda è quale singola riga glielo permette."))}}}
    />}

    {ans&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(68,51,204,0.1)":"rgba(68,51,204,0.11)",
        border:`1.5px solid ${pal.blue}`,fontFamily:"'Fraunces',serif",
        fontSize:"1.3rem",color:pal.ink,lineHeight:1.72}}>{tr(<>
        Proof by contradiction: assume ¬Q, derive an impossibility (↯), conclude Q. Reach for it
        when the claim says <strong style={{color:pal.purT}}>no such thing exists</strong>, because
        negating it is what puts the object in your hands in the first place.{" "}
        <span style={{fontWeight:700}}>The assumption is never a belief, it is bait.</span></>, <>Dimostrazione per assurdo: assumi ¬Q, ricava un'impossibilità (↯), concludi Q. Usala quando l'affermazione dice che <strong style={{color:pal.purT}}>una cosa così non esiste</strong>, perché negarla è ciò che ti mette l'oggetto in mano fin dall'inizio. <span style={{fontWeight:700}}>L'ipotesi non è mai una convinzione, è un'esca.</span></>)}
      </div>
      <Badge dark={dark} label={tr("contradiction · reductio ad absurdum · ¬Q · ↯ · irrational numbers", "assurdo · reductio ad absurdum · ¬Q · ↯ · numeri irrazionali")}/>
      <SlideVerdict dark={dark}/>
      <Next dark={dark} onClick={next} label={tr("Two steps, infinite conclusions →", "Due passi, conclusioni infinite →")}/>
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
// The same, in Italian.
const NEST_CASES_IT = [
  { claim:"1 + 2 + … + n", nests:true,
    why:markItalian("Il caso (k+1) è il caso k con un termine attaccato in fondo.") },
  { claim:markItalian("√2 è irrazionale"), nests:false,
    why:markItalian("Non c'è nessuna n lì dentro. Niente da cui fare un passo, niente verso cui farlo.") },
  { claim:markItalian("una successione definita per ricorrenza"), nests:true,
    why:markItalian("Ogni termine è costruito con quello prima, che è il passo, servito già pronto.") },
  { claim:markItalian("non esiste un primo più grande di tutti"), nests:false,
    why:markItalian("Qui niente cresce di uno. L'affermazione li riguarda tutti insieme.") },
  { claim:markItalian("n oggetti, ciascuno costruito con n−1"), nests:true,
    why:markItalian("Il caso n−1 sta dentro il caso n, per costruzione.") },
  { claim:markItalian("|n| ≥ 0 per ogni n"), nests:false,
    why:markItalian("Un argomento per segno, non uno per passo. Niente si annida.") },
]
function NestSort({ dark }){
  const pal = P(dark)
  const [said, setSaid] = useState({})
  const done = Object.keys(said).length
  return <div style={{ marginTop:"0.2rem" }}>
    <div style={{ display:"flex", alignItems:"baseline", gap:"0.6rem", flexWrap:"wrap",
      marginBottom:"0.5rem" }}>
      <div style={{ fontFamily:"'DM Mono',monospace", fontSize:"1.03rem", fontWeight:800,
        letterSpacing:"0.06em", textTransform:"uppercase", color:pal.purT }}>{tr(<>
        Your call, one at a time
      </>, <>La tua risposta, una alla volta</>)}</div>
      <div style={{ fontFamily:"'DM Mono',monospace", fontSize:"0.95rem", fontWeight:700,
        color:pal.ink2 }}>{done} of {tr(NEST_CASES, NEST_CASES_IT).length}</div>
    </div>
    <div style={{ display:"flex", flexDirection:"column", gap:"0.45rem" }}>
      {tr(NEST_CASES, NEST_CASES_IT).map((c, i) => {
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
                  {v ? tr("it nests", "si annida") : tr("it does not", "non si annida")}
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
                {right ? tr("yes", "sì") : tr("not quite", "non proprio")}{tr(", it ", ", ")}{c.nests ? tr("nests", "si annida") : tr("does not nest", "non si annida")}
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
    {label:tr("Base case", "Caso base"),phase:"Setup",
     prompt:tr("Check the base case yourself: does the formula hold at n = 1?", "Verifica tu il caso base: la formula vale per n = 1?"),
     options:[tr("Yes, left side = 1, right side = 1(1+1)/2 = 1. They match.", "Sì, lato sinistro = 1, lato destro = 1(1+1)/2 = 1. Coincidono."),
              tr("No, the two sides give different values at n=1.", "No, i due lati danno valori diversi per n=1."),
              tr("The formula only starts making sense at n=2.", "La formula comincia ad avere senso solo da n=2.")],
     correct:0,
     wrongNotes:[
      null,
      tr("Work both sides out: the left is just 1, and 1(1+1)/2 is 2/2, which is 1 as well.", "Calcola entrambi i lati: il sinistro è solo 1, e 1(1+1)/2 fa 2/2, che è anche lui 1."),
      tr("The formula is stated from n = 1, and it holds there. A base case that gets skipped is exactly how a false formula slips through.", "La formula è enunciata da n = 1, e lì vale. Un caso base saltato è esattamente il modo in cui passa una formula falsa."),
     ],
     text:tr("n = 1: the left side is just 1. The right side is 1(1+1)/2 = 1. ✓", "n = 1: il lato sinistro è solo 1. Il lato destro è 1(1+1)/2 = 1. ✓")},
    {label:tr("Assume (IH)", "Assumi (IpI)"),phase:"Setup",
     prompt:tr("State the inductive hypothesis precisely: what do you actually get to assume for n = k?", "Enuncia con precisione l'ipotesi induttiva: che cosa puoi davvero assumere per n = k?"),
     options:[tr("The formula holds for every n simultaneously.", "La formula vale per ogni n contemporaneamente."),
              tr("1 + 2 + ... + k = k(k+1)/2, for an arbitrary k.", "1 + 2 + ... + k = k(k+1)/2, per un k arbitrario."),
              tr("k itself must be even.", "k stesso deve essere pari.")],
     correct:1,
     wrongNotes:[
      tr("That is the thing being proved, so assuming it proves nothing at all. The hypothesis is about ONE arbitrary k.", "Quella è la cosa da dimostrare, quindi assumerla non dimostra niente. L'ipotesi riguarda UN k arbitrario."),
      null,
      tr("Nothing in the claim mentions parity. The hypothesis is the formula at k, and k is any positive integer.", "Niente nell'affermazione parla di parità. L'ipotesi è la formula in k, e k è un intero positivo qualsiasi."),
     ],
     text:<>{tr(<>Suppose the formula holds for n = k: <strong>1 + 2 + ... + k = k(k+1)/2.</strong>{" "}
       This is the inductive hypothesis. We do not prove it, we assume it for a k we never pin down, and that is the point: what gets proved is that ANY k hands the claim on to k+1.</>, <>Supponi che la formula valga per n = k: <strong>1 + 2 + ... + k = k(k+1)/2.</strong> Questa è l'ipotesi induttiva. Non la dimostriamo, la assumiamo per un k che non fissiamo mai, ed è proprio questo il punto: quello che si dimostra è che QUALUNQUE k passa l'affermazione a k+1.</>)}</>},
    {label:tr("Prove n = k+1", "Dimostra n = k+1"),phase:"Argument",
     prompt:tr("Using the IH, what’s the first move to reach the k+1 case?", "Usando l'IpI, qual è la prima mossa per arrivare al caso k+1?"),
     options:[tr("Add the new term (k+1) to both sides of the k-case sum.", "Aggiungi il nuovo termine (k+1) a entrambi i lati della somma del caso k."),
              tr("Multiply both sides of the IH by (k+1).", "Moltiplica entrambi i lati dell'IpI per (k+1)."),
              tr("Replace k with k+1 everywhere and assume the equation still holds.", "Sostituisci k con k+1 ovunque e assumi che l'equazione valga ancora.")],
     correct:0,
     wrongNotes:[
      null,
      tr("Multiplying changes what the sum IS. Going from k to k+1 means one more term is added on the end, not that everything gets scaled.", "Moltiplicare cambia che cosa È la somma. Passare da k a k+1 vuol dire aggiungere un termine in fondo, non riscalare tutto."),
      tr("That assumes the k+1 case, which is the very thing the step has to derive. The argument would be proving itself.", "Quello assume il caso k+1, che è proprio ciò che il passo deve ricavare. L'argomento dimostrerebbe se stesso."),
     ],
     text:<>{tr(<>Goal: show that <strong>1 + 2 + ... + k + (k+1) = (k+1)(k+2)/2</strong>.
       </>, <>Obiettivo: mostrare che <strong>1 + 2 + ... + k + (k+1) = (k+1)(k+2)/2</strong>.</>)}<div style={{display:"flex",flexDirection:"column",gap:"0.05rem",marginTop:"0.5rem"}}>
         {[
           {expr:"[1+2+...+k] + (k+1)",note:tr("split off the new term", "separa il nuovo termine")},
           {expr:"= k(k+1)/2 + (k+1)",note:tr("substitute using the inductive hypothesis, the one place IH is used", "sostituisci usando l'ipotesi induttiva, l'unico punto in cui si usa l'IpI")},
           {expr:"= (k(k+1) + 2(k+1)) / 2",note:tr("common denominator, so the two pieces combine", "denominatore comune, così i due pezzi si combinano")},
           {expr:"= (k+1)(k+2) / 2  ✓",note:tr("factor (k+1) out, exactly the target formula", "raccogli (k+1), esattamente la formula obiettivo")},
         ].map((s,i)=>(
           <div key={i} style={{padding:"0.28rem 0",borderTop:i>0?`1px dashed ${pal.blue}25`:"none"}}>
             <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:800,color:pal.ink}}>{s.expr}</div>
             <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontStyle:"italic",color:pal.ink2,lineHeight:1.6}}>{s.note}</div>
           </div>
         ))}
       </div></>},
    {label:tr("Conclude", "Concludi"),phase:"Conclusion",
     prompt:tr("The base case holds, and k true forces k+1 true. What can you now conclude?", "Il caso base vale, e k vero obbliga k+1 vero. Che cosa puoi concludere ora?"),
     options:[tr("It holds for all positive integers n, by induction.", "Vale per tutti gli interi positivi n, per induzione."),
              tr("It holds only up to whatever n we’ve explicitly checked.", "Vale solo fino al n che abbiamo controllato esplicitamente."),
              tr("We would still need to verify several more values to be sure.", "Dovremmo verificare ancora diversi valori per esserne sicuri.")],
     correct:0,
     wrongNotes:[
      null,
      tr("The checking stopped at 1, and the step carries it from each n to the next for ever. That chain is what induction is for.", "Il controllo si è fermato a 1, e il passo lo porta da ogni n al successivo per sempre. A questo serve l'induzione: a quella catena."),
      tr("Every further value is already reached: 1 is proved, and the step takes 1 to 2, 2 to 3, and on with no end.", "Ogni valore successivo è già raggiunto: 1 è dimostrato, e il passo porta 1 a 2, 2 a 3, e così via senza fine."),
     ],
     // What makes induction startling is that a machine was built and one
     // case was checked, so that is what the closing line says, rather than
     // restating the two parts in the order the definition lists them.
     text:tr("n = 1 is standing, and the inductive step is a machine that turns any standing case into the next one. Push the 1 into it and it never stops. It holds for every positive integer n, and you verified exactly one of them.", "n = 1 è in piedi, e il passo induttivo è una macchina che trasforma ogni caso in piedi nel successivo. Mettici dentro l'1 e non si ferma mai. Vale per ogni intero positivo n, e ne hai verificato esattamente uno.")},
  ]


  // Pi watched this question in silence before. A miss now brings a real
  // hand on the first attempt, because a second blind guess teaches nothing.
  const pi = useCoachCompanion({ dark, wrongThreshold: 1 })

  return<>
    <CoachTakeover {...pi.takeoverProps}/>
    <SlideIntro dark={dark} beats={[
      {mood:"thinking",eyebrow:"Coach Pi",
       text:tr("Two small steps, and infinitely many cases go down at once.", "Due piccoli passi, e infiniti casi cadono insieme.")},
      {mood:"thinking",eyebrow:"Coach Pi",
       text:tr("It feels illegal until you count. n = 1000 is the base case plus the step, 999 times. No case is ever reached by an infinite argument.", "Sembra illegale finché non conti. n = 1000 è il caso base più il passo, 999 volte. Nessun caso viene mai raggiunto con un argomento infinito.")},
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}}>
      <div className="kaus-eyebrow" style={{display:"flex",alignItems:"center",gap:"0.55rem",marginBottom:"1.3rem"}}>
        <div style={{width:"20px",height:"3px",borderRadius:"2px",background:pal.blue,flexShrink:0}}/>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,
          color:pal.blueT,textTransform:"uppercase",letterSpacing:"0.15em"}}>{tr(<>
          Mathematical induction
        </>, <>Induzione matematica</>)}</div>
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.75rem,7.2vw,2.3rem)",fontWeight:800,
        color:pal.ink,lineHeight:1.2,letterSpacing:"-0.02em",marginBottom:"1rem"}}>{tr(<>
        Two steps. Infinite conclusions.<br/>
        <span style={{color:pal.blueT}}>The domino argument.</span></>, <>Due passi. Conclusioni infinite.<br/><span style={{color:pal.blueT}}>L'argomento delle tessere del domino.</span></>)}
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
        background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>{tr(<>
        Contradiction settled a claim about one object, √2. Here is the tool for a claim about
        infinitely many of them at once.
      </>, <>L'assurdo ha deciso un'affermazione su un oggetto solo, √2. Ecco lo strumento per un'affermazione su infiniti oggetti insieme.</>)}</div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,
        color:pal.ink,lineHeight:1.5,marginBottom:"0.45rem"}}>{tr(<>
        An infinite row of dominoes falls if you can show two things: the first one falls,
        and any fallen domino knocks over the next.
      </>, <>Una fila infinita di tessere del domino cade se sai mostrare due cose: che la prima cade, e che ogni tessera caduta butta giù la successiva.</>)}</div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:600,color:pal.ink,
        lineHeight:1.7,marginBottom:"1.1rem"}}>
        {/* "TWO STEPS" WAS ON SCREEN FOUR TIMES BEFORE THE DOMINOES MOVED:
            in the subhead, in "the domino argument", here, and again as the
            heading of the card below. The one job this line has that none of
            the others do is carrying the argument from falling dominoes over
            to statements about integers, so that is all it says now. */}{tr(<>
        Induction is that argument, moved off the dominoes and onto statements about integers.
      </>, <>L'induzione è quell'argomento, spostato dalle tessere del domino agli enunciati sugli interi.</>)}</div>
    </motion.div>

    {/* Step 0: the two steps */}
    <div style={{borderRadius:12,overflow:"hidden",marginBottom:"0.6rem",
      border:`2px solid ${pal.blue}${step>=1?"70":"40"}`}}>
      <div style={{padding:"0.75rem 1rem",
        background:dark?"linear-gradient(135deg,#0a0818,#12102a)":"linear-gradient(135deg,#f0eeff,#dcd8ff)",
        borderBottom:`1.5px solid ${pal.blue}28`,
        fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,color:pal.blueT}}>{tr(<>
        The two steps of induction
      </>, <>I due passi dell'induzione</>)}</div>
      <div style={{padding:"0.9rem 1rem",background:dark?"#0e0c18":"#fafaff",
        display:"flex",flexDirection:"column",gap:"0.5rem"}}>
        {/* flex:"1 1 180px" with minWidth:0, not minWidth:180: a flex item
            whose floor is wider than the column it sits in pushes past the
            frame instead of wrapping, which is how this row ran 9px off the
            side at 360. */}
        <div style={{display:"flex",gap:"0.4rem",flexWrap:"wrap"}}>
          {[
            {n:tr("Step 1", "Passo 1"),label:tr("Base case", "Caso base"),col:pal.teal,
             what:tr("Prove the statement for the smallest n the claim actually covers, which is often n = 1 but not always.", "Dimostra l'enunciato per il più piccolo n che l'affermazione copre davvero, che spesso è n = 1 ma non sempre."),
             domino:tr("Push the first domino.", "Spingi la prima tessera.")},
            {n:tr("Step 2", "Passo 2"),label:tr("Inductive step", "Passo induttivo"),col:pal.blue,
             what:tr("Assume the statement is true for some arbitrary n = k. Then prove it is true for n = k+1.", "Assumi che l'enunciato sia vero per un certo n = k arbitrario. Poi dimostra che è vero per n = k+1."),
             domino:tr("Show each domino knocks over the next.", "Mostra che ogni tessera butta giù la successiva.")},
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
            color:pal.ink,lineHeight:1.5}}>{tr(<>
            Skip one gate on purpose. How far does the chain get?
          </>, <>Salta apposta un cancello. Fin dove arriva la catena?</>)}</div>
          <div style={{display:"inline-flex",alignItems:"center",gap:"0.5rem",marginTop:"0.55rem",
            fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
            letterSpacing:"0.08em",textTransform:"uppercase",color:pal.goldT,
            background:dark?`${pal.gold}22`:`${pal.gold}12`,border:`1.5px solid ${pal.gold}`,
            borderRadius:20,padding:"0.42rem 1rem"}}>
            <motion.span animate={{scale:[1,1.2,1]}} transition={{duration:1.5,repeat:Infinity,ease:"easeInOut"}}
              style={{display:"inline-block"}}>⚡</motion.span>{tr(<>
            Try to break it
          </>, <>Prova a romperlo</>)}</div>
        </div>
        <DominoRow dark={dark} pal={pal} onProven={()=>setDominoDone(true)} onInteract={()=>setDominoTried(true)}/>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.72,
          padding:"0.7rem 0.9rem",borderRadius:9,
          background:dark?`${pal.gold}0e`:`${pal.gold}08`,borderLeft:`3px solid ${pal.gold}`}}>{tr(<>
          The <strong style={{color:pal.goldT}}>inductive hypothesis</strong> looks like cheating
          and is not. You assume it for <em>one</em> k, then show that forces k+1. The base case
          starts the cascade.
        </>, <>L'<strong style={{color:pal.goldT}}>ipotesi induttiva</strong> sembra un imbroglio e non lo è. La assumi per <em>un</em> k, poi mostri che questo obbliga k+1. Il caso base fa partire la cascata.</>)}</div>

        {step===0&&(dominoTried
          ?<motion.button initial={{opacity:0}} animate={{opacity:1}}
            whileHover={{scale:1.02,y:-1}} whileTap={{scale:0.97}}
            onClick={()=>setStep(1)}
            style={{width:"100%",padding:"0.75rem",borderRadius:12,border:"none",cursor:"pointer",
              background:pal.blueF,color:"#fff",fontFamily:"'Fraunces',serif",
              fontSize:"1.12rem",fontWeight:700,boxShadow:`0 4px 14px ${pal.blue}44`}}>
            {dominoDone?tr("Prove the Gauss formula together →", "Dimostriamo insieme la formula di Gauss →"):tr("Continue anyway →", "Continua comunque →")}
          </motion.button>
          :<div style={{textAlign:"center",fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
            color:pal.ink2,padding:"0.4rem"}}>{tr(<>
            Push the chain with any combination of gates, whenever you’re ready.
          </>, <>Spingi la catena con qualunque combinazione di cancelli, quando sei pronto.</>)}</div>)}
      </div>
    </div>

    {/* Step 1: the visualisation, then the proof */}
    {step>=1&&<motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}>
    <div style={{borderRadius:12,overflow:"hidden",marginBottom:"0.6rem",
      border:`2px solid ${pal.teal}${step>=2?"70":"40"}`}}>
      <div style={{padding:"0.75rem 1rem",
        background:dark?`${pal.teal}10`:`${pal.teal}07`,
        borderBottom:`1.5px solid ${pal.teal}28`,
        fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,color:pal.tealT}}>{tr(<>
        The Gauss sum
      </>, <>La somma di Gauss</>)}</div>
      <div style={{padding:"0.9rem 1rem",background:dark?"rgba(0,0,0,0.12)":"#fff",
        display:"flex",flexDirection:"column",gap:"0.55rem"}}>
        {/* The claim is the hero, with the live n inside it and a spring pop
            on every change, and the instruction is two words on a pill above
            the selector, so the claim is not a small line in a card header
            while the stage direction sits at body size below it. */}
        <div style={{textAlign:"center",marginBottom:"0.15rem"}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
            letterSpacing:"0.12em",textTransform:"uppercase",color:pal.tealT,marginBottom:"0.4rem"}}>{tr(<>
            Claim
          </>, <>Affermazione</>)}</div>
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
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.7}}>{tr(<>
          Gauss allegedly did this in seconds as a schoolboy, not by adding, but by noticing
          a shortcut.
        </>, <>Si dice che Gauss l'abbia fatto in pochi secondi da scolaro, non sommando, ma notando una scorciatoia.</>)}</div>

        {/* n selector */}
        <div style={{display:"flex",gap:"0.5rem",flexWrap:"wrap",alignItems:"center",marginBottom:"0.2rem"}}>
          {tr(<><span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
            letterSpacing:"0.08em",textTransform:"uppercase",color:pal.tealT,
            background:dark?`${pal.teal}22`:`${pal.teal}12`,border:`1.5px solid ${pal.teal}`,
            borderRadius:20,padding:"0.35rem 0.85rem"}}>
            Pick an n
          </span></>, <><span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
            letterSpacing:"0.08em",textTransform:"uppercase",color:pal.tealT,
            background:dark?`${pal.teal}22`:`${pal.teal}12`,border:`1.5px solid ${pal.teal}`,
            borderRadius:20,padding:"0.35rem 0.85rem"}}>Scegli un n</span></>)}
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

        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink2,lineHeight:1.65}}>{tr(<>
          Here is the sequence 1 to {n}, one number per column:
        </>, <>Ecco la successione da 1 a {n}, un numero per colonna:</>)}</div>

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
              letterSpacing:"0.12em",textTransform:"uppercase",color:pal.blueT,marginBottom:"0.35rem"}}>{tr(<>
              Before you look
            </>, <>Prima di guardare</>)}</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:700,
              color:pal.ink,lineHeight:1.6,marginBottom:"0.65rem"}}>{tr(<>
              Write the same row backwards underneath, so 1 lands under {n} and {n} lands under 1.
              What happens to the <span style={{color:pal.blueT}}>column totals</span>?
            </>, <>Scrivi la stessa fila al contrario sotto, così 1 finisce sotto {n} e {n} finisce sotto 1. Che cosa succede ai <span style={{color:pal.blueT}}>totali delle colonne</span>?</>)}</div>
            <div style={{display:"flex",flexDirection:"column",gap:"0.4rem"}}>
              {dealMirror.map(oi=>{
                const opt=[tr("They are all different: the columns have nothing in common.", "Sono tutti diversi: le colonne non hanno niente in comune."),
                  tr("Every column gives the same total, n + 1.", "Ogni colonna dà lo stesso totale, n + 1."),
                  tr("They climb by one as you move right, just as the top row does.", "Salgono di uno andando verso destra, proprio come la fila sopra.")][oi]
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
                color:pal.ink2,lineHeight:1.65}}>{tr(<>
              Do two of them by hand first: the leftmost column is 1 and {n}, the rightmost is {n} and 1.
            </>, <>Fanne prima due a mano: la colonna più a sinistra è 1 e {n}, quella più a destra è {n} e 1.</>)}</motion.div>}
          </div>
          :<motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
            transition={{delay:n*0.06+0.45}}
            style={{padding:"0.8rem 0.95rem",borderRadius:9,
              background:dark?`${pal.gold}0e`:`${pal.gold}08`,borderLeft:`3px solid ${pal.gold}`}}>
            {/* The pairing argument is four moves and it was one block.
                Numbered, the reader can check each number against the grid
                above before taking the next one. */}
            <StepChain dark={dark} col={pal.gold} bare steps={[
              <>{tr(<>Exactly: every column adds to{" "}
                <strong style={{color:pal.goldT}}>n + 1 = {n+1}</strong>, and it has to, because
                moving one column right adds 1 to the top row and takes 1 off the bottom row.</>, <>Esatto: ogni colonna somma <strong style={{color:pal.goldT}}>n + 1 = {n+1}</strong>, e deve farlo, perché spostarsi di una colonna a destra aggiunge 1 alla fila sopra e toglie 1 alla fila sotto.</>)}</>,
              <>{tr(<>There are <strong>{n}</strong> columns, so the two rows together add up to{" "}
                <strong style={{color:pal.blueT}}>{n} × {n+1} = {n*(n+1)}</strong>.</>, <>Ci sono <strong>{n}</strong> colonne, quindi le due file insieme fanno <strong style={{color:pal.blueT}}>{n} × {n+1} = {n*(n+1)}</strong>.</>)}</>,
              <>{tr(<>But you wrote the same list <em>twice</em>, once forward and once backward, so
                that total is exactly double the sum you actually want.</>, <>Ma hai scritto la stessa lista <em>due volte</em>, una in avanti e una all'indietro, quindi quel totale è esattamente il doppio della somma che vuoi davvero.</>)}</>,
              <>{tr(<>Divide by 2:{" "}
                <strong style={{color:pal.tealT}}>{n}×{n+1}/2 = {gaussSum(n)}</strong>.</>, <>Dividi per 2: <strong style={{color:pal.tealT}}>{n}×{n+1}/2 = {gaussSum(n)}</strong>.</>)}</>,
            ]}/>
            <div className="kaus-prose" style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
              color:pal.ink,lineHeight:1.75,marginTop:"0.6rem"}}>{tr(<>
              Try a different n above: the same shortcut always works.
            </>, <>Prova un altro n qui sopra: la stessa scorciatoia funziona sempre.</>)}</div>
          </motion.div>}

        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:600,color:pal.ink,lineHeight:1.65}}>{tr(<>
          It works for every n you try. Now prove it for ALL n, not just the ones you check:
        </>, <>Funziona per ogni n che provi. Ora dimostralo per TUTTI gli n, non solo per quelli che controlli:</>)}</div>

        {/* The proof: the reader makes every move */}
        {/* The hand-over goes from the fold-it-in-half picture above to the
            thing that picture cannot do on its own. */}
        <DecisionProof dark={dark} pal={pal} steps={gaussSteps} accent={pal.teal}
          flavour="build" topic={tr("Gauss by induction", "Gauss per induzione")}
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
        fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,color:pal.blueT}}>{tr(<>
        The moment of insight, what the inductive step really does
      </>, <>Il momento dell'intuizione, che cosa fa davvero il passo induttivo</>)}</div>
      <div style={{padding:"0.9rem 1rem",background:dark?"#0e0c18":"#fafaff",
        display:"flex",flexDirection:"column",gap:"0.55rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.72}}>
          {/* This names the second of the two steps of induction. It must
              not say "step 2": the four-step wizard directly above has its
              own step 2, the hypothesis, and step 3, the substitution. */}{tr(<>
          Notice what happened when you proved the k+1 case. You <em>used</em> the inductive
          hypothesis inside the inductive step: you substituted k(k+1)/2 for the sum.
          This is not circular reasoning. It is more like a chain:
        </>, <>Nota che cosa è successo quando hai dimostrato il caso k+1. Hai <em>usato</em> l'ipotesi induttiva dentro il passo induttivo: hai sostituito la somma con k(k+1)/2. Non è un ragionamento circolare. È più simile a una catena:</>)}</div>
        <div style={{padding:"0.75rem 0.9rem",borderRadius:9,
          background:dark?`${pal.teal}0e`:`${pal.teal}08`,borderLeft:`3px solid ${pal.teal}`,
          fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:700,
          color:pal.ink,lineHeight:1.7}}>
          {tr(<>{"Base case → k=1 is true"}
          {"  ⟹ k=2 is true  ⟹ k=3 is true  ⟹  … ⟹  all k are true"}</>, <>Caso base → k=1 è vero ⟹ k=2 è vero ⟹ k=3 è vero ⟹ … ⟹ tutti i k sono veri</>)}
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
      topic={tr("What the step is worth alone", "Quanto vale il passo da solo")}
      flavour="listen"
      coachTip={tr("Nothing here turns on whether the formula is true. It turns on what a chain of implications is worth with nothing holding its first link.", "Qui niente dipende dal fatto che la formula sia vera. Dipende da quanto vale una catena di implicazioni senza niente che ne tenga il primo anello.")}
      q={tr("You prove the inductive step for every k ≥ 1 and never check a base case. Which of these would that argument carry just as happily?", "Dimostri il passo induttivo per ogni k ≥ 1 e non controlli mai un caso base. Quale di queste quell'argomento porterebbe avanti altrettanto volentieri?")}
      options={[
        tr("1 + 2 + … + n = n(n+1)/2 + 7, for every n ≥ 1.", "1 + 2 + … + n = n(n+1)/2 + 7, per ogni n ≥ 1."),
        tr("Nothing at all: with no base case there is no k to assume.", "Niente di niente: senza un caso base non c'è nessun k da assumere."),
        tr("The real formula, but only from n = 2 upward.", "La formula vera, ma solo da n = 2 in su."),
      ]}
      wrongNotes={[
        null,
        tr("The step is a conditional: IF it holds at k THEN it holds at k+1. That can be proved entirely on its own, which is precisely what makes a missing base case dangerous.", "Il passo è un condizionale: SE vale in k ALLORA vale in k+1. Si può dimostrare del tutto per conto suo, ed è proprio questo che rende pericoloso un caso base mancante."),
        tr("Shifting where it starts exposes nothing, because the formula is true from n = 2 as well. What a missing base case lets through is a formula that is never true anywhere.", "Spostare il punto di partenza non smaschera niente, perché la formula è vera anche da n = 2. Quello che un caso base mancante lascia passare è una formula che non è mai vera da nessuna parte."),
      ]}
      correct={0}
      explanation={<>
        <ExSteps dark={dark} accent={pal.gold} steps={[
          <>{tr(<>Assume the k case of the bent formula: <strong>1 + … + k = k(k+1)/2 + 7</strong>.</>, <>Assumi il caso k della formula storta: <strong>1 + … + k = k(k+1)/2 + 7</strong>.</>)}</>,
          <>{tr(<>Add k+1 to both sides: <strong>1 + … + (k+1) = k(k+1)/2 + (k+1) + 7</strong>, and
            k(k+1)/2 + (k+1) = <strong>(k+1)(k+2)/2</strong>, so the right side is
            (k+1)(k+2)/2 + 7.</>, <>Aggiungi k+1 a entrambi i lati: <strong>1 + … + (k+1) = k(k+1)/2 + (k+1) + 7</strong>, e k(k+1)/2 + (k+1) = <strong>(k+1)(k+2)/2</strong>, quindi il lato destro è (k+1)(k+2)/2 + 7.</>)}</>,
          <>{tr(<>That is the k+1 case, word for word. The step is valid for every k ≥ 1, and the
            statement is false for every n: at n = 1 it claims <strong>1 = 8</strong>.</>, <>È il caso k+1, parola per parola. Il passo è valido per ogni k ≥ 1, e l'enunciato è falso per ogni n: per n = 1 sostiene che <strong>1 = 8</strong>.</>)}</>,
        ]}/>
        <ExNote dark={dark} accent={pal.gold} label={tr("Why nothing is salvaged by starting later", "Perché partire più tardi non salva niente")}>{tr(<>
          The 7 never cancels, so no starting point rescues it. An inductive step is a promise
          about <strong>pairs</strong> of cases and never about any single one.
        </>, <>Il 7 non si semplifica mai, quindi nessun punto di partenza lo salva. Un passo induttivo è una promessa su <strong>coppie</strong> di casi e mai su un caso singolo.</>)}</ExNote>
      </>}
      takeaway={<>{tr(<>Add any constant you like to a correct formula and its inductive step survives untouched, because the constant appears on both sides of the step and cancels. Only the base case can tell the two formulas apart, which is why it is not a formality.</>, <>Aggiungi una costante qualsiasi a una formula corretta e il suo passo induttivo sopravvive intatto, perché la costante compare da entrambi i lati del passo e si semplifica. Solo il caso base sa distinguere le due formule, ed è per questo che non è una formalità.</>)}</>}
      hint={tr("The step only ever says ‘if k, then k+1’. Ask whether a statement that is false for every single n could still satisfy a promise of that shape.", "Il passo dice solo 'se k, allora k+1'. Chiediti se un enunciato falso per ogni singolo n potrebbe comunque soddisfare una promessa di quella forma.")}
      onAnswer={v=>{if(v){pi.clearWrong();setAns(true)}else{pi.bumpWrong(tr("Take the formula the slide just proved and add a constant to the right-hand side. Run the step on that and see whether anything objects.", "Prendi la formula che la slide ha appena dimostrato e aggiungi una costante al lato destro. Fai il passo su quella e guarda se qualcosa protesta."))}}}
    />}

    {ans&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(68,51,204,0.1)":"rgba(68,51,204,0.11)",
        border:`1.5px solid ${pal.blue}`,fontFamily:"'Fraunces',serif",
        fontSize:"1.3rem",color:pal.ink,lineHeight:1.72}}>{tr(<>
        Mathematical induction: <strong style={{color:pal.tealT}}>base case</strong> (the claim at
        wherever it starts) plus <strong style={{color:pal.blueT}}>inductive step</strong> (k true
        ⟹ k+1 true) gives the claim for every n. Reach for it when the k+1 case{" "}
        <strong style={{color:pal.tealT}}>contains</strong> the k case.{" "}
        <span style={{fontWeight:700}}>Two finite steps, infinitely many conclusions.</span></>, <>Induzione matematica: <strong style={{color:pal.tealT}}>caso base</strong> (l'affermazione nel punto da cui parte) più <strong style={{color:pal.blueT}}>passo induttivo</strong> (k vero ⟹ k+1 vero) dà l'affermazione per ogni n. Usala quando il caso k+1 <strong style={{color:pal.tealT}}>contiene</strong> il caso k. <span style={{fontWeight:700}}>Due passi finiti, infinite conclusioni.</span></>)}
      </div>
      <Badge dark={dark} label={tr("induction · base case · inductive hypothesis · domino argument · ∀n", "induzione · caso base · ipotesi induttiva · argomento del domino · ∀n")}/>
      <SlideVerdict dark={dark}/>
      <Next dark={dark} onClick={next} label={tr("When to reach for it →", "Quando usarla →")}/>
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
       text:tr("Induction is not the move for every claim. Here is how to spot the ones where it is the obvious one.", "L'induzione non è la mossa giusta per ogni affermazione. Ecco come riconoscere quelle per cui è la mossa ovvia.")},
    ]}/>
    <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
      letterSpacing:"0.1em",textTransform:"uppercase",color:TXT(pal.pur, dark),marginBottom:"0.3rem"}}>{tr(<>
      When to reach for it
    </>, <>Quando usarla</>)}</div>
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
            fontSize:"1.12rem",fontWeight:800,letterSpacing:"0.06em",color:pal.purT}}>{tr(<>
            When induction is the natural move
          </>, <>Quando l'induzione è la mossa naturale</>)}</div>
          <div style={{padding:"1rem",background:dark?"rgba(0,0,0,0.15)":"#fff"}}>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:700,
              color:pal.ink,lineHeight:1.45,marginBottom:"0.7rem"}}>{tr(<>
              Reach for it when the case <span className="kaus-nowrap" style={{color:pal.purT}}>n + 1</span>{" "}
              literally contains the case <span style={{color:pal.purT}}>n</span>.
            </>, <>Usala quando il caso <span className="kaus-nowrap" style={{color:pal.purT}}>n + 1</span> contiene letteralmente il caso <span style={{color:pal.purT}}>n</span>.</>)}</div>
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
              lineHeight:1.75,marginBottom:"0.8rem"}}>{tr(<>
              The boxed part is the case you are allowed to assume, sitting inside the case you
              are proving, which is what gives the step something to push against. That is a
              harder test to pass than <i>the claim mentions n</i>: where nothing nests, there
              is nothing to substitute and nothing for induction to do.
            </>, <>La parte nel riquadro è il caso che puoi assumere, che sta dentro il caso che stai dimostrando, ed è questo che dà al passo qualcosa contro cui spingere. È una prova più difficile da superare di <i>l'affermazione nomina n</i>: dove niente si annida, non c'è niente da sostituire e niente da fare per l'induzione.</>)}</div>
            <NestSort dark={dark}/>

            <div style={{marginTop:"0.85rem",padding:"0.8rem 1rem",borderRadius:12,
              background:dark?`${pal.teal}10`:`${pal.teal}08`,borderLeft:`4px solid ${pal.teal}`}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
                letterSpacing:"0.1em",textTransform:"uppercase",color:pal.tealT,marginBottom:"0.35rem"}}>{tr(<>
                And the base case is not always 1
              </>, <>E il caso base non è sempre 1</>)}</div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.72}}>{tr(<>
                The base case is wherever the claim <b style={{color:pal.tealT}}>starts</b>. In a claim
                that reads <i>for all n ≥ 5</i>, the first domino is n = 5. Checking n = 1 proves
                nothing: the claim never mentioned it.
              </>, <>Il caso base è il punto in cui l'affermazione <b style={{color:pal.tealT}}>comincia</b>. In un'affermazione che dice <i>per ogni n ≥ 5</i>, la prima tessera è n = 5. Controllare n = 1 non dimostra niente: l'affermazione non lo nominava nemmeno.</>)}</div>
              <div style={{display:"flex",gap:"0.45rem",flexWrap:"wrap",marginTop:"0.6rem"}}>
                {[
                  {claim:tr("for all n ≥ 1", "per ogni n ≥ 1"),base:tr("check n = 1", "verifica n = 1")},
                  {claim:tr("for all n ≥ 5", "per ogni n ≥ 5"),base:tr("check n = 5", "verifica n = 5")},
                  {claim:tr("for all n ≥ 0", "per ogni n ≥ 0"),base:tr("check n = 0", "verifica n = 0")},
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
    <Next dark={dark} onClick={next} label={tr("Split it, then conquer each →", "Dividi, poi conquista ciascuno →")}/>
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
    {label:tr("Case 1: n ≥ 0", "Caso 1: n ≥ 0"),phase:"Argument",
     prompt:tr("Case 1 is n ≥ 0. By the definition of absolute value, |n| = n here. What does that immediately tell you about |n|?", "Il caso 1 è n ≥ 0. Per definizione di valore assoluto, qui |n| = n. Che cosa ti dice subito su |n|?"),
     options:[tr("|n| = n ≥ 0, by definition and by the case assumption itself.", "|n| = n ≥ 0, per definizione e per l'ipotesi del caso stesso."),
              tr("|n| could still be negative, the definition doesn’t settle it.", "|n| potrebbe ancora essere negativo, la definizione non lo decide."),
              tr("|n| = −n in this case, same as the other one.", "|n| = −n in questo caso, come nell'altro.")],
     correct:0,
     wrongNotes:[
      null,
      tr("In this case |n| IS n, and the case itself says n ≥ 0. There is nowhere for a negative to come from.", "In questo caso |n| È n, e il caso stesso dice n ≥ 0. Non c'è nessun posto da cui possa venire un negativo."),
      tr("That is the other case. For n ≥ 0 the definition hands back n untouched.", "Questo è l'altro caso. Per n ≥ 0 la definizione restituisce n intatto."),
     ],
     text:tr("Case 1: n ≥ 0. Then |n| = n ≥ 0 by definition and assumption.", "Caso 1: n ≥ 0. Allora |n| = n ≥ 0 per definizione e per ipotesi.")},
    {label:tr("Case 2: n < 0", "Caso 2: n < 0"),phase:"Argument",
     prompt:tr("Case 2 is n < 0, so |n| = −n by definition. If n is negative, what sign does −n have?", "Il caso 2 è n < 0, quindi |n| = −n per definizione. Se n è negativo, che segno ha −n?"),
     options:[tr("−n is positive, multiplying a negative number by −1 flips its sign.", "−n è positivo, moltiplicare un numero negativo per −1 ne cambia il segno."),
              tr("−n is still negative, since it’s just n with a minus sign in front.", "−n è ancora negativo, visto che è solo n con un meno davanti."),
              tr("−n’s sign can’t be determined without a specific value of n.", "Il segno di −n non si può determinare senza un valore specifico di n.")],
     correct:0,
     wrongNotes:[
      null,
      tr("n is already negative here, so the minus turns it up rather than down. Try n = −3: −n is 3.", "Qui n è già negativo, quindi il meno lo fa salire invece che scendere. Prova n = −3: −n vale 3."),
      tr("It can be determined: n < 0 is given, and multiplying anything negative by −1 makes it positive.", "Si può determinare: n < 0 è dato, e moltiplicare qualunque cosa negativa per −1 la rende positiva."),
     ],
     text:tr("Case 2: n < 0. Then |n| = −n. Since n < 0, multiplying by −1 gives −n > 0. So |n| > 0 ≥ 0.", "Caso 2: n < 0. Allora |n| = −n. Siccome n < 0, moltiplicare per −1 dà −n > 0. Quindi |n| > 0 ≥ 0.")},
    {label:tr("Conclude", "Concludi"),phase:"Conclusion",
     prompt:tr("Every real number is either n ≥ 0 or n < 0, no third option. Both cases just gave |n| ≥ 0. What can you conclude?", "Ogni numero reale è o n ≥ 0 o n < 0, nessuna terza possibilità. Entrambi i casi hanno appena dato |n| ≥ 0. Che cosa puoi concludere?"),
     options:[tr("|n| ≥ 0 for all real n, the cases are exhaustive, so there’s nowhere left to hide.", "|n| ≥ 0 per ogni n reale, i casi sono esaustivi, quindi non resta nessun posto dove nascondersi."),
              tr("|n| ≥ 0 only for the case n ≥ 0, the other case needs separate handling later.", "|n| ≥ 0 solo per il caso n ≥ 0, l'altro caso va trattato separatamente più avanti."),
              tr("Nothing yet, a few more specific values should be checked first.", "Niente ancora, prima andrebbero controllati alcuni valori specifici.")],
     correct:0,
     wrongNotes:[
      null,
      tr("The other case was handled in the step before this one, and it landed on |n| ≥ 0 as well. Both branches are in.", "L'altro caso è stato trattato nel passaggio prima di questo, ed è arrivato anche lui a |n| ≥ 0. Ci sono entrambi i rami."),
      tr("The two cases cover every real number between them, so there is no value left anywhere to check.", "I due casi insieme coprono ogni numero reale, quindi non resta nessun valore da controllare da nessuna parte."),
     ],
     text:tr("Every real number is either Case 1 or Case 2, and there is no third place to stand. Both gave |n| ≥ 0, so |n| ≥ 0 for all real n. ∎ And that is why an absolute value can never come out negative.", "Ogni numero reale è o caso 1 o caso 2, e non c'è un terzo posto in cui stare. Entrambi hanno dato |n| ≥ 0, quindi |n| ≥ 0 per ogni n reale. ∎ Ed è per questo che un valore assoluto non può mai venire negativo.")},
  ]


  // Pi watched this question in silence before. A miss now brings a real
  // hand on the first attempt, because a second blind guess teaches nothing.
  const pi = useCoachCompanion({ dark, wrongThreshold: 1 })

  return<>
    <CoachTakeover {...pi.takeoverProps}/>
    <SlideIntro dark={dark} beats={[
      {mood:"idle",eyebrow:"Coach Pi",
       text:tr("No single argument covers n≥0 and n<0 at once. So stop trying and split them.", "Nessun argomento unico copre n≥0 e n<0 insieme. Quindi smetti di provarci e dividili.")},
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}}>
      <div className="kaus-eyebrow" style={{display:"flex",alignItems:"center",gap:"0.55rem",marginBottom:"1.3rem"}}>
        <div style={{width:"20px",height:"3px",borderRadius:"2px",background:pal.blue,flexShrink:0}}/>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,
          color:pal.blueT,textTransform:"uppercase",letterSpacing:"0.15em"}}>{tr(<>
          Proof by cases
        </>, <>Dimostrazione per casi</>)}</div>
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.75rem,7.2vw,2.3rem)",fontWeight:800,
        color:pal.ink,lineHeight:1.2,letterSpacing:"-0.02em",marginBottom:"1rem"}}>
        {/* "Split reality into cases and conquer each" is grand and vague,
            and divide-and-conquer is a borrowed phrase. The two things the
            slide then tests are that the cases leave no gap and that they do
            not overlap, so the headline points at the first of them. */}{tr(<>
        One argument will not cover it.<br/>
        <span style={{color:pal.blueT}}>So cover it with several, and leave no gap.</span></>, <>Un argomento solo non basta.<br/><span style={{color:pal.blueT}}>Quindi coprilo con più argomenti, senza lasciare buchi.</span></>)}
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
        background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>{tr(<>
        Induction needs cases that lean on each other, each one knocking over the next. When they refuse to line up like that, <b style={{color:pal.sandT,fontWeight:800}}>you stop stacking them and start sorting them</b>.
      </>, <>L'induzione ha bisogno di casi che si appoggiano l'uno all'altro, ognuno che butta giù il successivo. Quando si rifiutano di mettersi in fila così, <b style={{color:pal.sandT,fontWeight:800}}>smetti di impilarli e cominci a smistarli</b>.</>)}</div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,
        color:pal.ink,lineHeight:1.5,marginBottom:"0.45rem"}}>{tr(<>
        Some claims are true for different reasons depending on the situation.
      </>, <>Alcune affermazioni sono vere per ragioni diverse a seconda della situazione.</>)}</div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:600,color:pal.ink,
        lineHeight:1.7,marginBottom:"0.9rem"}}>{tr(<>
        A number is even or odd. A value is positive, negative or zero. When the argument
        itself changes with the case, you prove each case separately, and <strong style={{color:pal.blueT}}>together they
        cover everything</strong>.
      </>, <>Un numero è pari o dispari. Un valore è positivo, negativo o zero. Quando l'argomento stesso cambia con il caso, dimostri ogni caso separatamente, e <strong style={{color:pal.blueT}}>insieme coprono tutto</strong>.</>)}</div>
      <div style={{display:"flex",gap:"0.5rem",flexWrap:"wrap",marginBottom:"0.6rem"}}>
        {[
          {word:tr("Exhaustive", "Esaustivi"),col:pal.blue,t:tr("The cases cover every possibility. Nothing falls outside them.", "I casi coprono ogni possibilità. Niente resta fuori.")},
          {word:tr("Mutually exclusive", "Mutuamente esclusivi"),col:pal.pur,t:tr("The cases do not overlap. Nothing is counted in two of them.", "I casi non si sovrappongono. Niente viene contato in due di loro.")},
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
        lineHeight:1.7,marginBottom:"0.9rem"}}>{tr(<>
        Miss either requirement and the proof has a gap.
      </>, <>Manca uno dei due requisiti e la dimostrazione ha un buco.</>)}</div>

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
          fontSize:"1.12rem",fontWeight:800,letterSpacing:"0.06em",color:pal.purT}}>{tr(<>
          Why would this one need cases at all?
        </>, <>Perché questa dovrebbe aver bisogno dei casi?</>)}</div>
        <div style={{padding:"1rem",background:dark?"rgba(0,0,0,0.15)":"#fff"}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:800,
            color:pal.ink,lineHeight:1.45,marginBottom:"0.3rem"}}>{tr(<>
            |n| ≥ 0, for every integer n.
          </>, <>|n| ≥ 0, per ogni intero n.</>)}</div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
            lineHeight:1.7,marginBottom:"0.7rem"}}>{tr(<>
            True, and nobody doubts it. What stops one line of algebra from settling it?
          </>, <>Vero, e nessuno ne dubita. Che cosa impedisce a una sola riga di algebra di deciderlo?</>)}</div>
          <div style={{display:"flex",flexDirection:"column",gap:"0.5rem"}}>
            {[
              {k:"pos",ok:false,col:pal.red,
               t:tr("Nothing. |n| is defined to be positive, so there is nothing to prove.", "Niente. |n| è definito come positivo, quindi non c'è niente da dimostrare."),
               note:<>{tr(<>|n| is not defined as “positive”: it is defined by a fork, n when n ≥ 0 and
                 −n otherwise. And it is not positive either, since |0| = 0. Writing down what
                 the symbol means is the whole first step, and the definition is in two pieces.</>, <>|n| non è definito come "positivo": è definito da un bivio, n quando n ≥ 0 e −n altrimenti. E non è nemmeno positivo, visto che |0| = 0. Scrivere che cosa vuol dire il simbolo è tutto il primo passo, e la definizione è in due pezzi.</>)}</>},
              {k:"fork",ok:true,col:pal.teal,
               t:tr("Its definition is in two pieces: n when n ≥ 0, −n otherwise. No single expression covers both.", "La sua definizione è in due pezzi: n quando n ≥ 0, −n altrimenti. Nessuna espressione unica li copre entrambi."),
               note:<>{tr(<>Exactly. The fork is in the definition, so it spreads into any proof that
                 touches it: you cannot write one expression for |n| and push it forward,
                 because there is no one expression. Two pieces in, two cases out.</>, <>Esatto. Il bivio sta nella definizione, quindi si propaga in ogni dimostrazione che la tocca: non puoi scrivere un'espressione per |n| e portarla avanti, perché un'espressione unica non c'è. Entrano due pezzi, escono due casi.</>)}</>},
              {k:"infinite",ok:false,col:pal.red,
               t:tr("There are infinitely many integers, so you cannot check them one at a time.", "Gli interi sono infiniti, quindi non puoi controllarli uno alla volta."),
               note:<>{tr(<>True of almost every claim in this chapter, and it is not what is special
                 here: a direct proof never checks cases one at a time anyway, it argues about an
                 unnamed n. What blocks that here is that |n| itself has no single formula.</>, <>Vero per quasi ogni affermazione di questo capitolo, e non è quello che c'è di speciale qui: una dimostrazione diretta non controlla mai i casi uno alla volta, ragiona su un n senza nome. Quello che lo blocca qui è che |n| stesso non ha una formula unica.</>)}</>},
            ].map(({k,ok,col,t,note})=>{
              const decided=casePick!==null, mine=casePick===k
              return(
                <div key={k}>
                  <motion.button disabled={decided}
                    onClick={()=>{if(casePick===null){setCasePick(k)
                      if(ok){pi.clearWrong()}else{pi.bumpWrong(tr("Write down what |n| means, in full. How many expressions did that take?", "Scrivi per intero che cosa vuol dire |n|. Quante espressioni ti ci sono volute?"))}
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
          fontSize:"1.12rem",fontWeight:800,letterSpacing:"0.06em",color:pal.goldT}}>{tr(<>
          When cases are the natural move
        </>, <>Quando i casi sono la mossa naturale</>)}</div>
        <div style={{padding:"1rem",background:dark?"rgba(0,0,0,0.15)":"#fff"}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:700,
            color:pal.ink,lineHeight:1.45,marginBottom:"0.7rem"}}>{tr(<>
            Reach for them when a <span style={{color:pal.goldT}}>definition</span> in the claim
            already forks.
          </>, <>Usali quando una <span style={{color:pal.goldT}}>definizione</span> nell'affermazione ha già un bivio.</>)}</div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
            lineHeight:1.75,marginBottom:"0.75rem"}}>{tr(<>
            A fork in a definition spreads into every proof that touches it, because no single
            expression covers both branches. Read the definition before hunting for cleverness:
            if it gives one formula under one condition and a{" "}
            <b style={{color:pal.goldT}}>different formula otherwise</b>, your proof needs cases.
          </>, <>Un bivio in una definizione si propaga in ogni dimostrazione che la tocca, perché nessuna espressione unica copre entrambi i rami. Leggi la definizione prima di cercare furbizie: se dà una formula sotto una condizione e una <b style={{color:pal.goldT}}>formula diversa altrimenti</b>, la tua dimostrazione ha bisogno dei casi.</>)}</div>
          <div style={{display:"flex",flexDirection:"column",gap:"0.4rem"}}>
            {[
              {def:"|n|",fork:tr("n if n ≥ 0, else −n", "n se n ≥ 0, altrimenti −n")},
              {def:tr("an integer’s parity", "la parità di un intero"),fork:tr("2k if even, 2k+1 if odd", "2k se pari, 2k+1 se dispari")},
              {def:tr("a piecewise function", "una funzione definita a tratti"),fork:tr("one formula per interval", "una formula per intervallo")},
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
            color:pal.ink,lineHeight:1.7}}>{tr(<>
            The flip side is worth knowing too: <strong style={{color:pal.goldT}}>cases are always available and rarely elegant</strong>. If you
            find yourself writing a fourth one, that is usually a sign a single argument exists
            and you have not found it yet.
          </>, <>Vale la pena conoscere anche il rovescio: <strong style={{color:pal.goldT}}>i casi sono sempre disponibili e raramente eleganti</strong>. Se ti ritrovi a scriverne un quarto, di solito è il segno che esiste un argomento unico e non l'hai ancora trovato.</>)}</div>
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
        fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,color:pal.blueT}}>{tr(<>
        Proof by cases, the structure
      </>, <>Dimostrazione per casi, la struttura</>)}</div>
      <div style={{padding:"0.9rem 1rem",background:dark?"#0e0c18":"#fafaff",
        display:"flex",flexDirection:"column",gap:"0.4rem"}}>
        {[
          {label:tr("Identify the cases", "Individua i casi"),col:pal.gold,
           // The three examples that used to close this line, even or odd,
           // positive or zero or negative, rational or irrational, are the
           // same three the slide opens with a few inches above. The
           // question is the part worth carrying.
           desc:tr("What are the possibilities that cover everything and overlap nowhere?", "Quali sono le possibilità che coprono tutto e non si sovrappongono da nessuna parte?")},
          {label:tr("State them", "Enunciali"),col:pal.gold,
           desc:tr("Write ‘Case 1: …, Case 2: …’ and make it obvious the cases leave nothing out and nothing counted twice.", "Scrivi 'Caso 1: …, Caso 2: …' e rendi evidente che i casi non lasciano fuori niente e non contano niente due volte.")},
          {label:tr("Prove each case", "Dimostra ogni caso"),col:pal.blue,
           desc:tr("Inside a case, use whatever technique fits: direct, contradiction, induction. The cases do not have to agree on method.", "Dentro un caso, usa la tecnica che va bene: diretta, per assurdo, per induzione. I casi non devono essere d'accordo sul metodo.")},
          {label:tr("Conclude", "Concludi"),col:pal.teal,
           desc:tr("Every situation is one of the cases, and every case lands on the conclusion, so the claim holds everywhere.", "Ogni situazione è uno dei casi, e ogni caso arriva alla conclusione, quindi l'affermazione vale ovunque.")},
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
            fontSize:"1.03rem",fontWeight:700,marginTop:"0.2rem"}}>{tr(<>✓ See a complete proof by cases</>, <>✓ Guarda una dimostrazione per casi completa</>)}</div>
        ) : (
          <motion.button whileHover={{scale:1.02,y:-1}} whileTap={{scale:0.97}}
            onClick={()=>setStep(1)}
            style={{width:"100%",padding:"0.75rem",borderRadius:12,border:"none",cursor:"pointer",
              background:pal.blueF,color:"#fff",fontFamily:"'Fraunces',serif",
              fontSize:"1.12rem",fontWeight:700,boxShadow:`0 4px 14px ${pal.blue}44`,marginTop:"0.2rem"}}>{tr(<>
            See a complete proof by cases →
          </>, <>Guarda una dimostrazione per casi completa →</>)}</motion.button>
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
        fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,color:pal.tealT}}>{tr(<>
        A complete proof by cases
      </>, <>Una dimostrazione per casi completa</>)}</div>
      <div style={{padding:"0.9rem 1rem",background:dark?"rgba(0,0,0,0.12)":"#fff",
        display:"flex",flexDirection:"column",gap:"0.45rem"}}>
        {/* The claim is the hero, the split is named in four words, the stage
            direction is a pill. */}
        <div style={{textAlign:"center",marginBottom:"0.3rem"}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
            letterSpacing:"0.12em",textTransform:"uppercase",color:pal.tealT,marginBottom:"0.4rem"}}>{tr(<>
            Claim
          </>, <>Affermazione</>)}</div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.75rem,7.2vw,2.3rem)",fontWeight:700,
            color:pal.ink,lineHeight:1.25,letterSpacing:"-0.015em"}}>{tr(<>
            n² + n is <span style={{color:pal.tealT,fontWeight:800}}>even</span>, for every integer n
          </>, <>n² + n è <span style={{color:pal.tealT,fontWeight:800}}>pari</span>, per ogni intero n</>)}</div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:700,
            color:pal.ink2,marginTop:"0.35rem"}}>{tr(<>
            split: n even | n odd
          </>, <>dividi: n pari | n dispari</>)}</div>
          <div style={{display:"inline-flex",alignItems:"center",gap:"0.5rem",marginTop:"0.6rem",
            fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
            letterSpacing:"0.08em",textTransform:"uppercase",color:pal.tealT,
            background:dark?`${pal.teal}22`:`${pal.teal}12`,border:`1.5px solid ${pal.teal}`,
            borderRadius:20,padding:"0.42rem 1rem"}}>
            <motion.span animate={{x:[0,4,0]}} transition={{duration:1.5,repeat:Infinity,ease:"easeInOut"}}
              style={{display:"inline-block"}}>▸</motion.span>{tr(<>
            Pick each move
          </>, <>Scegli ogni mossa</>)}</div>
        </div>
        {/* Every integer is even or odd and there is no third option: that is
            the licence for splitting a proof, and the hand-over says so
            before the first decision. */}
        <DecisionProof dark={dark} pal={pal} accent={pal.teal}
          flavour="build" topic={tr("Split and cover", "Dividi e copri")}
          correctMsgRef={sharedCorrectRef} wrongMsgRef={sharedWrongRef} steps={[
          {label:tr("Claim", "Affermazione"),phase:"Setup",
           prompt:tr("n is either even or odd, those are the only two possibilities. What does that suggest as a strategy?", "n è pari o dispari, queste sono le uniche due possibilità. Che strategia suggerisce?"),
           options:[tr("Prove the even case and the odd case separately, together they cover every n.", "Dimostrare separatamente il caso pari e il caso dispari, insieme coprono ogni n."),
                    tr("Use induction on n.", "Usare l'induzione su n."),
                    tr("Assume n²+n is odd and search for a contradiction.", "Assumere che n²+n sia dispari e cercare una contraddizione.")],
           correct:0,
           wrongNotes:[
            null,
            tr("Induction climbs from one n to the next, and this claim has no chain in it: n² + n at 7 does not lean on what happened at 6. It also covers the negative integers, which a ladder starting at 1 never reaches.", "L'induzione sale da un n al successivo, e questa affermazione non ha nessuna catena dentro: n² + n in 7 non si appoggia su quello che è successo in 6. Copre anche gli interi negativi, che una scala che parte da 1 non raggiunge mai."),
            tr("That is a legal route and it is not the one the prompt handed you. The sentence says every integer is even or odd with no third option, and that is a licence to SPLIT rather than to negate.", "È una strada lecita e non è quella che ti ha indicato la domanda. La frase dice che ogni intero è pari o dispari senza terza possibilità, ed è un permesso di DIVIDERE più che di negare."),
           ],
           text:tr("For all integers n: n² + n is even.", "Per ogni intero n: n² + n è pari.")},
          {label:tr("Case 1: n even", "Caso 1: n pari"),phase:"Argument",
           prompt:tr("Write n = 2k. Compute n² + n and check its form:", "Scrivi n = 2k. Calcola n² + n e controllane la forma:"),
           options:[tr("4k² + 2k = 2(2k² + k): even.", "4k² + 2k = 2(2k² + k): pari."),tr("4k² + 2k = 2k² + k: odd.", "4k² + 2k = 2k² + k: dispari."),tr("This case can’t be simplified further.", "Questo caso non si può semplificare oltre.")],
           correct:0,
           wrongNotes:[
            null,
            tr("The 2 was removed rather than taken out. Factoring leaves it standing in front: 2(2k² + k), and the bracket is still multiplied by it.", "Il 2 è stato tolto invece che raccolto. Raccogliere lo lascia in piedi davanti: 2(2k² + k), e la parentesi è ancora moltiplicata per lui."),
            tr("It simplifies in one move. Both terms carry a factor of 2, so the 2 comes out front and what is left inside the bracket is an integer.", "Si semplifica in una mossa. Entrambi i termini hanno un fattore 2, quindi il 2 va davanti e quello che resta dentro la parentesi è un intero."),
           ],
           text:tr("n = 2k. Then n² + n = (2k)² + 2k = 4k² + 2k = 2(2k² + k). This is 2 times an integer, so n² + n is even. ✓", "n = 2k. Allora n² + n = (2k)² + 2k = 4k² + 2k = 2(2k² + k). Questo è 2 per un intero, quindi n² + n è pari. ✓")},
          {label:tr("Case 2: n odd", "Caso 2: n dispari"),phase:"Argument",
           prompt:tr("Write n = 2k + 1. Compute n² + n:", "Scrivi n = 2k + 1. Calcola n² + n:"),
           options:[tr("4k²+6k+2 = 2(2k²+3k+1): even.", "4k²+6k+2 = 2(2k²+3k+1): pari."),tr("4k²+6k+1: odd.", "4k²+6k+1: dispari."),tr("The odd case always fails.", "Il caso dispari fallisce sempre.")],
           correct:0,
           wrongNotes:[
            null,
            tr("One unit went missing. (2k+1)² contributes a +1 and the +(2k+1) contributes another, so the constants come to 2 rather than to 1.", "È sparita un'unità. (2k+1)² contribuisce con un +1 e +(2k+1) con un altro, quindi le costanti fanno 2 e non 1."),
            tr("It does not fail: it is the half the proof needs. Work it through and the constants add to 2, which makes this case come out even as well.", "Non fallisce: è la metà che serve alla dimostrazione. Fai i conti e le costanti sommano a 2, il che fa venire pari anche questo caso."),
           ],
           text:tr("n = 2k+1. Then n²+n = (2k+1)²+(2k+1) = 4k²+4k+1+2k+1 = 4k²+6k+2 = 2(2k²+3k+1). Even. ✓", "n = 2k+1. Allora n²+n = (2k+1)²+(2k+1) = 4k²+4k+1+2k+1 = 4k²+6k+2 = 2(2k²+3k+1). Pari. ✓")},
          {label:tr("Conclude", "Concludi"),phase:"Conclusion",
           prompt:tr("Every integer is even or odd, no third option. What does covering both cases prove?", "Ogni intero è pari o dispari, nessuna terza possibilità. Che cosa dimostra aver coperto entrambi i casi?"),
           options:[tr("n²+n is even for every integer n.", "n²+n è pari per ogni intero n."),tr("n²+n is even only for even n.", "n²+n è pari solo per n pari."),tr("We’d still need a case for negative n.", "Servirebbe ancora un caso per n negativo.")],
           correct:0,
           wrongNotes:[
            null,
            tr("The odd case was just worked through and came out even as well. Only would mean that half had failed, and it did not.", "Il caso dispari è appena stato svolto ed è venuto pari anche lui. Solo vorrebbe dire che quella metà è fallita, e non è così."),
            tr("k stood for any integer from the first line, negatives included: −7 arrives as 2k+1 with k = −4, and the odd case already covers it.", "k stava per un intero qualsiasi dalla prima riga, negativi compresi: −7 arriva come 2k+1 con k = −4, e il caso dispari lo copre già."),
           ],
           text:tr("Every integer is either even or odd; we have covered all cases. In both, n²+n is even. Therefore n²+n is even for all integers n.", "Ogni intero è pari o dispari; abbiamo coperto tutti i casi. In entrambi, n²+n è pari. Quindi n²+n è pari per ogni intero n.")},
        ]} onAllDone={<>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
            lineHeight:1.72,padding:"0.75rem 0.9rem",borderRadius:9,marginTop:"0.2rem",
            background:dark?`${pal.blue}0e`:`${pal.blue}07`,borderLeft:`3px solid ${pal.blue}`}}>{tr(<>
            There is also a cleaner proof: n² + n = n(n+1), and <strong style={{color:pal.blueT}}>consecutive integers always
            include one even number</strong>, so their product is always even. That is a direct
            proof which avoids cases entirely, and it is worth looking for one before you
            commit to a split: n(n+1) is two facts, while the split above was two proofs.
          </>, <>C'è anche una dimostrazione più pulita: n² + n = n(n+1), e <strong style={{color:pal.blueT}}>due interi consecutivi comprendono sempre un numero pari</strong>, quindi il loro prodotto è sempre pari. È una dimostrazione diretta che evita del tutto i casi, e vale la pena cercarne una prima di impegnarsi in una divisione: n(n+1) sono due fatti, mentre la divisione qui sopra erano due dimostrazioni.</>)}</div>
          {step===1&&<motion.button whileHover={{scale:1.02,y:-1}} whileTap={{scale:0.97}}
            onClick={()=>setStep(2)}
            style={{width:"100%",padding:"0.75rem",borderRadius:12,border:"none",cursor:"pointer",
              background:pal.tealF,color:"#fff",fontFamily:"'Fraunces',serif",
              fontSize:"1.12rem",fontWeight:700,marginTop:"0.3rem"}}>
            {/* Names the act, not the topic behind it. */}{tr(<>
            See when cases are the only way →
          </>, <>Guarda quando i casi sono l'unica strada →</>)}</motion.button>}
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
        fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,color:pal.goldT}}>{tr(<>
        The unavoidable case split
      </>, <>La divisione in casi inevitabile</>)}</div>
      <div style={{padding:"0.9rem 1rem",background:dark?"rgba(0,0,0,0.12)":"#fff",
        display:"flex",flexDirection:"column",gap:"0.5rem"}}>
        {/* The definition that FORCES the split is drawn, one branch per
            case, each in the colour that case keeps for the rest of the
            block, with the claim as the hero above them, so the reader does
            not have to reconstruct the fork from inside a sentence. */}
        <div style={{textAlign:"center",marginBottom:"0.15rem"}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
            letterSpacing:"0.12em",textTransform:"uppercase",color:pal.goldT,marginBottom:"0.4rem"}}>{tr(<>
            Claim
          </>, <>Affermazione</>)}</div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.75rem,7.2vw,2.3rem)",fontWeight:700,
            color:pal.ink,lineHeight:1.25,letterSpacing:"-0.015em"}}>{tr(<>
            |n| <span style={{color:pal.goldT,fontWeight:800}}>≥ 0</span> for all real n
          </>, <>|n| <span style={{color:pal.goldT,fontWeight:800}}>≥ 0</span> per ogni n reale</>)}</div>
        </div>
        <div style={{display:"flex",gap:"0.5rem",flexWrap:"wrap"}}>
          {[
            {tag:tr("Case 1", "Caso 1"),cond:"n ≥ 0",def:"|n| = n",col:pal.teal},
            {tag:tr("Case 2", "Caso 2"),cond:"n < 0",def:"|n| = −n",col:pal.pur},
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
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.72}}>{tr(<>
          That split in the definition forces a split in any proof about |n|. There is no single
          algebraic form for |n| that works for both signs, so <strong style={{color:pal.goldT}}>cases here are not a choice,
          they are a necessity</strong>.
        </>, <>Quel bivio nella definizione impone un bivio in ogni dimostrazione su |n|. Non c'è nessuna forma algebrica unica per |n| che vada bene per entrambi i segni, quindi <strong style={{color:pal.goldT}}>qui i casi non sono una scelta, sono una necessità</strong>.</>)}</div>

        <div style={{display:"flex",gap:"0.45rem",flexWrap:"wrap",alignItems:"center"}}>
          {tr(<><span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
            letterSpacing:"0.08em",textTransform:"uppercase",color:pal.goldT,
            background:dark?`${pal.gold}22`:`${pal.gold}12`,border:`1.5px solid ${pal.gold}`,
            borderRadius:20,padding:"0.35rem 0.85rem"}}>
            Route a value
          </span></>, <><span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
            letterSpacing:"0.08em",textTransform:"uppercase",color:pal.goldT,
            background:dark?`${pal.gold}22`:`${pal.gold}12`,border:`1.5px solid ${pal.gold}`,
            borderRadius:20,padding:"0.35rem 0.85rem"}}>Instrada un valore</span></>)}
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
              color:pal.ink,lineHeight:1.6,marginBottom:"0.55rem"}}>{tr(<>
              Which branch of the definition does <span style={{color:pal.goldT}}>n = {pickedN}</span>{" "}
              go down?
            </>, <>Per quale ramo della definizione passa <span style={{color:pal.goldT}}>n = {pickedN}</span>?</>)}</div>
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
                    {missed?"✗ ":""}{tr(<>Case {k} · {def}</>, <>Caso {k} · {def}</>)}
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
            {tr(<><span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
              letterSpacing:"0.06em",textTransform:"uppercase",color:TXT(cCol, dark)}}>
              Case {pickedN>=0?"1 · n ≥ 0":"2 · n < 0"}
            </span>
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.5rem",fontWeight:800,
              color:TXT(cCol, dark)}}>
              |{pickedN}| = {pickedN>=0?"n":"−n"} = {Math.abs(pickedN)} ≥ 0
            </span></>, <><span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
              letterSpacing:"0.06em",textTransform:"uppercase",color:TXT(cCol, dark)}}>Caso {pickedN>=0?"1 · n ≥ 0":"2 · n < 0"}</span><span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.5rem",fontWeight:800,
              color:TXT(cCol, dark)}}>|{pickedN}| = {pickedN>=0?"n":"−n"} = {Math.abs(pickedN)} ≥ 0</span></>)}
          </motion.div>
        })()}

        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:700,
          color:pal.ink,lineHeight:1.55,marginTop:"0.15rem"}}>{tr(<>
          Now prove it for every real n at once, one case at a time.
        </>, <>Ora dimostralo per ogni n reale insieme, un caso alla volta.</>)}</div>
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
      topic={tr("Choosing the split", "Scegliere la divisione")}
      flavour="last"
      coachTip={tr("A bad split does not give a wrong answer, it gives a proof with a hole. That is why one of these waves through.", "Una divisione sbagliata non dà una risposta sbagliata, dà una dimostrazione con un buco. È per questo che una di queste passa senza problemi.")}
      q={tr("You want to prove: ‘for all integers n, n² − n is always even.’ Which case split actually works, using only what you’ve seen so far?", "Vuoi dimostrare: 'per ogni intero n, n² − n è sempre pari.' Quale divisione in casi funziona davvero, usando solo quello che hai visto finora?")}
      options={[
        tr("Split into n even and n odd, the same two cases used for n²+n.", "Dividi in n pari e n dispari, gli stessi due casi usati per n²+n."),
        tr("Split into n positive and n negative, since sign is what decides evenness.", "Dividi in n positivo e n negativo, visto che è il segno a decidere la parità."),
        tr("No cases needed, just try n = 1, 2, 3 and read the pattern off them.", "Niente casi, prova solo n = 1, 2, 3 e leggine lo schema."),
      ]}
      wrongNotes={[
        null,
        tr("Sign has nothing to do with being even: −4 and 4 are both even. The conclusion is about divisibility by 2, so that is what the split has to be about.", "Il segno non c'entra niente con l'essere pari: −4 e 4 sono entrambi pari. La conclusione riguarda la divisibilità per 2, quindi è su quella che deve basarsi la divisione."),
        tr("Three values out of infinitely many. Reading a pattern off them is how a claim gets guessed, not how it gets proved.", "Tre valori su infiniti. Leggerci uno schema è il modo in cui un'affermazione si indovina, non il modo in cui si dimostra."),
      ]}
      correct={0}
      explanation={<>{tr(<>
        n²−n splits exactly the way n²+n did, and both halves land on a multiple of 2.
        </>, <>n²−n si divide esattamente come n²+n, ed entrambe le metà finiscono su un multiplo di 2.</>)}<ExFacts dark={dark} accent={pal.gold} items={[
          { term:tr("n even", "n pari"), read:<>{tr(<>means n = 2k, so n²−n = <strong>2k(2k−1)</strong>.</>, <>vuol dire n = 2k, quindi n²−n = <strong>2k(2k−1)</strong>.</>)}</> },
          { term:tr("n odd", "n dispari"), read:<>{tr(<>means n = 2k+1, so n²−n = <strong>(2k+1)(2k)</strong>.</>, <>vuol dire n = 2k+1, quindi n²−n = <strong>(2k+1)(2k)</strong>.</>)}</> },
        ]}/>
        <ExNote dark={dark} accent={pal.gold} label={tr("Why the sign split fails both tests", "Perché la divisione per segno non supera nessuna delle due prove")}>{tr(<>
          A split has to cover every integer and let no integer land twice. <strong>0</strong> is
          neither positive nor negative, so the coverage breaks, and evenness never mentions sign
          at all, so the split is not even about the right feature. The three examples are evidence,
          which the first slide already buried.
        </>, <>Una divisione deve coprire ogni intero e non far cadere nessun intero due volte. <strong>0</strong> non è né positivo né negativo, quindi la copertura si rompe, e la parità non nomina mai il segno, quindi la divisione non riguarda nemmeno la caratteristica giusta. I tre esempi sono indizi, che la prima slide ha già seppellito.</>)}</ExNote>
      </>}
      takeaway={<>{tr(<>Do not split on whatever feature catches your eye. Split on the feature the conclusion is actually defined in terms of, which here is divisibility by 2, so parity is the split that works. A case split is one route, never the only one: n² − n is n(n−1), two consecutive integers, and one of any two consecutive integers is even, which settles it with no cases at all.</>, <>Non dividere sulla caratteristica che ti salta all'occhio. Dividi sulla caratteristica in termini della quale è definita la conclusione, che qui è la divisibilità per 2, quindi la divisione che funziona è la parità. Una divisione in casi è una strada, mai l'unica: n² − n è n(n−1), due interi consecutivi, e tra due interi consecutivi uno è pari, il che chiude la questione senza nessun caso.</>)}</>}
      hint={tr("Test a split with two questions: does every integer land in one of them, and can any integer land in two of them? Then the one that actually decides it. What is the word even defined in terms of?", "Metti alla prova una divisione con due domande: ogni intero finisce in uno dei casi, e qualche intero può finire in due? Poi quella che decide davvero. In termini di che cosa è definita la parola pari?")}
      onAnswer={v=>{if(v){pi.clearWrong();setAns(true)}else{pi.bumpWrong(tr("If you split on sign, say where n = 0 goes. That split also sorts integers by something the word even never mentions.", "Se dividi per segno, di' dove va n = 0. Quella divisione smista anche gli interi secondo qualcosa che la parola pari non nomina mai."))}}}
    />}

    {ans&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(68,51,204,0.1)":"rgba(68,51,204,0.11)",
        border:`1.5px solid ${pal.blue}`,fontFamily:"'Fraunces',serif",
        fontSize:"1.3rem",color:pal.ink,lineHeight:1.72}}>{tr(<>
        Proof by cases: split into <strong style={{color:pal.blueT}}>exhaustive</strong> and{" "}
        <strong style={{color:pal.purT}}>mutually exclusive</strong> cases, prove each separately.
        Reach for it when a <strong style={{color:pal.goldT}}>definition itself forks</strong>, the
        way |n| does, because then no single expression can cover both branches.{" "}
        <span style={{fontWeight:700}}>Always available, rarely elegant.</span></>, <>Dimostrazione per casi: dividi in casi <strong style={{color:pal.blueT}}>esaustivi</strong> e <strong style={{color:pal.purT}}>mutuamente esclusivi</strong>, dimostra ciascuno separatamente. Usala quando una <strong style={{color:pal.goldT}}>definizione stessa ha un bivio</strong>, come |n|, perché allora nessuna espressione unica può coprire entrambi i rami. <span style={{fontWeight:700}}>Sempre disponibile, raramente elegante.</span></>)}
      </div>
      <Badge dark={dark} label={tr("proof by cases · exhaustive · mutually exclusive · case split", "dimostrazione per casi · esaustivi · mutuamente esclusivi · divisione in casi")}/>
      <SlideVerdict dark={dark}/>
      <Next dark={dark} onClick={next} label={tr("What no proof can reach →", "Dove nessuna dimostrazione arriva →")}/>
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
       text:tr("Everything so far was what proof can do. This one is the other half.", "Finora era tutto quello che una dimostrazione sa fare. Questa è l'altra metà.")},
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}}>
      <div className="kaus-eyebrow" style={{display:"flex",alignItems:"center",gap:"0.55rem",marginBottom:"1.3rem"}}>
        <div style={{width:"20px",height:"3px",borderRadius:"2px",background:pal.blue,flexShrink:0}}/>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,
          color:pal.blueT,textTransform:"uppercase",letterSpacing:"0.15em"}}>{tr(<>
          What cannot be proven
        </>, <>Che cosa non si può dimostrare</>)}</div>
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.75rem,7.2vw,2.3rem)",fontWeight:800,
        color:pal.ink,lineHeight:1.2,letterSpacing:"-0.02em",marginBottom:"1rem"}}>
        {/* THE AGE, NOT THE YEAR, is the checkable number here. Goedel was
            born in April 1906, announced the result at Koenigsberg in
            September 1930 and saw it printed in 1931, so "in 1931, a
            24-year-old" is true for four months of that year and false for
            the other eight, and a reader who looks it up finds "25" in most
            places. The age now hangs on the finding, which is unambiguous,
            and the year is still on the card below, where it belongs. */}{tr(<>
        At twenty-four, a mathematician<br/>
        <span style={{color:pal.blueT}}>broke the dream of perfect mathematics.</span></>, <>A ventiquattro anni, un matematico<br/><span style={{color:pal.blueT}}>ruppe il sogno della matematica perfetta.</span></>)}
      </div>
      {/* THE THREAD: this slide opens from what the last one left behind. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.24rem,4vw,1.34rem)",
        fontWeight:500,color:pal.ink,lineHeight:1.6,
        marginTop:"0.75rem",marginBottom:"1rem",
        padding:"0.85rem 1rem",borderRadius:14,
        borderLeft:`5px solid ${pal.sand}`,
        background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>{tr(<>
        Four techniques, and between them they look like they cover everything. <b style={{color:pal.sandT,fontWeight:800}}>For thirty years the best mathematicians alive assumed they did.</b></>, <>Quattro tecniche, e insieme sembrano coprire tutto. <b style={{color:pal.sandT,fontWeight:800}}>Per trent'anni i migliori matematici viventi hanno dato per scontato che lo facessero.</b></>)}
      </div>
      {/* Two cards, before and after, with the verdict pinned under them at
          body weight, so the collision that makes this slide worth reading is
          not two flat paragraphs. */}
      <div style={{display:"flex",gap:"0.5rem",flexWrap:"wrap",marginBottom:"0.85rem"}}>
        {[
          {tag:tr("The dream", "Il sogno"),col:pal.gold,icon:"🏗️",
           t:tr("Given enough axioms and enough time, every true statement could eventually be proven. Mathematics was a puzzle waiting to be finished.", "Dati abbastanza assiomi e abbastanza tempo, ogni enunciato vero si sarebbe potuto prima o poi dimostrare. La matematica era un puzzle in attesa di essere finito.")},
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
          {tag:tr("And then, 1931", "E poi, 1931"),col:pal.pur,icon:"💥",
           t:<>{tr(<>One paper settled it, and the answer was not the one anybody wanted:{" "}
             <strong>any consistent system big enough to do arithmetic holds true statements it
             cannot prove</strong>. Consistent is doing real work in that sentence. A system that
             contradicts itself proves every statement there is, and proving everything was never
             what anybody meant by finishing mathematics.</>, <>Un solo articolo chiuse la questione, e la risposta non era quella che chiunque voleva: <strong>ogni sistema coerente abbastanza grande da fare aritmetica contiene enunciati veri che non può dimostrare</strong>. In quella frase coerente non è una parola di troppo. Un sistema che contraddice se stesso dimostra ogni enunciato che esiste, e dimostrare tutto non è mai stato quello che si intendeva con finire la matematica.</>)}</>},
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
        background:dark?`${pal.blue}0e`:`${pal.blue}07`,borderLeft:`3px solid ${pal.blue}`}}>{tr(<>
        The incompleteness is not a gap waiting to be filled. It is the nature of
        mathematics itself.
      </>, <>L'incompletezza non è un buco in attesa di essere riempito. È la natura stessa della matematica.</>)}</div>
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
        fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,color:pal.goldT}}>{tr(<>
        Place your bet first
      </>, <>Prima fai la tua scommessa</>)}</div>
      <div style={{padding:"0.9rem 1rem",background:dark?"rgba(0,0,0,0.12)":"#fff",
        display:"flex",flexDirection:"column",gap:"0.6rem"}}>
        <div style={{textAlign:"center",padding:"1rem 0.9rem",borderRadius:12,
          border:`2px solid ${pal.gold}50`,background:dark?`${pal.gold}0e`:`${pal.gold}07`}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",fontWeight:700,
            color:pal.ink,lineHeight:1.4,fontStyle:"italic"}}>{tr(<>
            Can axioms be chosen so complete that{" "}
            <span style={{color:pal.goldT,fontStyle:"normal",fontWeight:800}}>every</span>{" "}
            true statement can eventually be proven?
          </>, <>Si possono scegliere assiomi così completi che <span style={{color:pal.goldT,fontStyle:"normal",fontWeight:800}}>ogni</span> enunciato vero si possa prima o poi dimostrare?</>)}</div>
        </div>
        <div style={{display:"flex",gap:"0.5rem",flexWrap:"wrap"}}>
          {[
            {k:"yes",label:tr("Yes", "Sì"),sub:tr("the right axioms exist, somebody just has to find them", "gli assiomi giusti esistono, qualcuno deve solo trovarli"),col:pal.teal},
            {k:"no",label:"No",sub:tr("something true will always sit outside every finite list of axioms", "qualcosa di vero resterà sempre fuori da ogni lista finita di assiomi"),col:pal.pur},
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
                    color:pal.ink2,marginLeft:"0.5rem"}}>{tr(<>your bet</>, <>la tua scommessa</>)}</span>}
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
              ? <>{tr(<>You are in excellent company: that was the settled view of nearly every
                  mathematician alive, and the programme built on it ran for thirty years.
                  It is also wrong, and the proof came from inside the machinery.</>, <>Sei in ottima compagnia: era l'opinione consolidata di quasi ogni matematico vivente, e il programma costruito su di essa è andato avanti per trent'anni. È anche sbagliata, e la dimostrazione è venuta da dentro il meccanismo.</>)}</>
              : <>{tr(<>That is the right answer, and almost nobody alive at the time held it.</>, <>È la risposta giusta, e all'epoca quasi nessuno la sosteneva.</>)}</>}
          </div>
        <div style={{display:"flex",gap:"0.5rem",flexWrap:"wrap"}}>
          {[
            {who:tr("Hilbert, and almost everyone", "Hilbert, e quasi tutti"),col:pal.teal,verdict:tr("Yes", "Sì"),
             t:tr("It is only a matter of finding the right axioms and enough patience.", "È solo questione di trovare gli assiomi giusti e avere abbastanza pazienza.")},
            {who:"Gödel, 1931",col:pal.pur,verdict:"No",
             t:tr("And not as an opinion. He proved it, using the very machinery this chapter has been teaching.", "E non come opinione. Lo dimostrò, usando proprio il meccanismo che questo capitolo ti ha insegnato.")},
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
            what the panel actually contains. */}{tr(<>
        Why a proof cannot justify everything
      </>, <>Perché una dimostrazione non può giustificare tutto</>)}</div>
      <div style={{padding:"0.9rem 1rem",background:dark?"#0e0c18":"#fafaff",
        display:"flex",flexDirection:"column",gap:"0.55rem"}}>
        {/* The regress is drawn rather than asserted: justify any step and
            you are asked to justify the justification, and a finite proof
            cannot survive that forever. That reason is the whole idea, so it
            is not left as a subordinate clause under a paragraph claiming
            axioms simply have to exist. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:700,
          color:pal.ink,lineHeight:1.45,marginBottom:"0.55rem"}}>{tr(<>
          Why any proof at all has to start somewhere.
        </>, <>Perché qualunque dimostrazione deve partire da qualche parte.</>)}</div>
        <div style={{display:"flex",alignItems:"center",gap:"0.4rem",flexWrap:"wrap",
          padding:"0.85rem 0.95rem",borderRadius:12,marginBottom:"0.15rem",
          border:`2px solid ${pal.blue}45`,background:dark?`${pal.blue}0c`:`${pal.blue}06`}}>
          {[
            {t:tr("a step", "un passaggio"),sub:tr("why?", "perché?")},
            {t:tr("what justifies it", "che cosa lo giustifica"),sub:tr("why that?", "perché quello?")},
            {t:tr("what justifies that", "che cosa giustifica quello"),sub:tr("why THAT?", "perché QUELLO?")},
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
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.75}}>{tr(<>
          A proof is <b style={{color:pal.blueT}}>finite</b>, so the chain stops somewhere. What
          it stops on is accepted without proof, and those are the{" "}
          <strong style={{color:pal.blueT}}>axioms</strong>. Not obvious truths. Just where a
          field agrees to plant its feet.
        </>, <>Una dimostrazione è <b style={{color:pal.blueT}}>finita</b>, quindi la catena si ferma da qualche parte. Quello su cui si ferma viene accettato senza dimostrazione, e sono gli <strong style={{color:pal.blueT}}>assiomi</strong>. Non verità ovvie. Solo il punto in cui un campo si accorda a piantare i piedi.</>)}</div>
        <div style={{display:"flex",flexDirection:"column",gap:"0.3rem"}}>
          {[
            {ex:tr("For any two distinct points, there is exactly one straight line through them. (Hilbert’s axioms for plane geometry)", "Per due punti distinti qualsiasi, passa esattamente una retta. (Gli assiomi di Hilbert per la geometria piana)")},
            {ex:tr("Every whole number has a next one, and no two share it. (Peano’s arithmetic)", "Ogni numero intero ha un successivo, e nessuna coppia lo condivide. (L'aritmetica di Peano)")},
            {ex:tr("If a claim holds for 0 and survives every step, it holds for all of them. (Peano’s induction)", "Se un'affermazione vale per 0 e sopravvive a ogni passo, vale per tutti. (L'induzione di Peano)")},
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
            marginBottom:"0.3rem"}}>{tr(<>Which truths get to be axioms is a choice</>, <>Quali verità diventano assiomi è una scelta</>)}</div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.7}}>
            {tr(<><b>a + b = b + a feels axiomatic and is not</b>: from Peano’s axioms, with addition
            defined recursively on top of them, it is a theorem, proved by induction. Pick a
            different starting set and the roles trade places. A proof is always a proof{" "}
            <i>from</i> somewhere.
          </>, <><b>a + b = b + a sembra un assioma e non lo è</b>: dagli assiomi di Peano, con l'addizione definita ricorsivamente sopra di essi, è un teorema, dimostrato per induzione. Scegli un altro insieme di partenza e i ruoli si scambiano. Una dimostrazione è sempre una dimostrazione <i>a partire da</i> qualche parte.</>)}</div>
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.7}}>{tr(<>
          From a small set of axioms, all of mathematics is built by proof, which is why the
          bet you just made was the one that mattered: it is a bet about whether that building
          can ever be finished.
        </>, <>Da un piccolo insieme di assiomi, tutta la matematica si costruisce con le dimostrazioni, ed è per questo che la scommessa che hai appena fatto era quella che contava: è una scommessa sul fatto che quella costruzione possa mai essere finita.</>)}</div>
        {/* STAYS, MARKED SPENT. This used to be {step===0&&…}, so the control
            vanished the instant it was pressed. */}
        {step>0 ? (
          <div style={{width:"100%",padding:"0.7rem",borderRadius:12,boxSizing:"border-box",
            border:`2px solid ${pal.blue}`,background:dark?`${pal.blue}18`:`${pal.blue}0c`,
            color:TXT(pal.blue, dark),fontFamily:"'Fraunces',serif",textAlign:"center",
            fontSize:"1.03rem",fontWeight:700,marginTop:"0.2rem"}}>{tr(<>✓ Show how Gödel proved it</>, <>✓ Mostrami come lo dimostrò Gödel</>)}</div>
        ) : (
          <motion.button whileHover={{scale:1.02,y:-1}} whileTap={{scale:0.97}}
            onClick={()=>setStep(1)}
            style={{width:"100%",padding:"0.75rem",borderRadius:12,border:"none",cursor:"pointer",
              background:pal.blueF,color:"#fff",fontFamily:"'Fraunces',serif",
              fontSize:"1.12rem",fontWeight:700,boxShadow:`0 4px 14px ${pal.blue}44`,marginTop:"0.2rem"}}>{tr(<>
            Show how Gödel proved it →
          </>, <>Mostrami come lo dimostrò Gödel →</>)}</motion.button>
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
        fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,color:pal.purT}}>{tr(<>
        Gödel’s idea, the self-referential sentence
      </>, <>L'idea di Gödel, la frase che parla di sé</>)}</div>
      <div style={{padding:"0.9rem 1rem",background:dark?"rgba(0,0,0,0.12)":"#fff",
        display:"flex",flexDirection:"column",gap:"0.55rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.72}}>{tr(<>
          Gödel’s genius was in how he got arithmetic to talk about itself. He gave every
          statement and every proof a number, so that claims about proofs became claims about
          numbers, which arithmetic can already make. With that in place he could build one
          statement that, translated into plain English, says exactly this:
        </>, <>Il genio di Gödel stava nel modo in cui fece parlare l'aritmetica di se stessa. Diede a ogni enunciato e a ogni dimostrazione un numero, così le affermazioni sulle dimostrazioni diventarono affermazioni sui numeri, che l'aritmetica sa già fare. Con questo in mano poté costruire un enunciato che, tradotto in parole semplici, dice esattamente questo:</>)}</div>
        {/* This sentence is the object the whole slide turns on, so it is the
            hero and not one notch above the paragraph describing it. */}
        <div className="kaus-cardx" style={{padding:"1.3rem 1.1rem",borderRadius:12,
          background:dark?`${pal.pur}14`:`${pal.pur}08`,
          border:`2px solid ${pal.pur}50`,textAlign:"center"}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"2rem",fontWeight:700,
            color:pal.purT,fontStyle:"italic",lineHeight:1.35,letterSpacing:"-0.015em"}}>{tr(<>
            “This statement cannot be proven in this system.”
          </>, <>"Questo enunciato non si può dimostrare in questo sistema."</>)}</div>
        </div>
        {/* The fork is the mechanic, so it gets a question and a pill rather
            than a sentence explaining which buttons to press. */}
        <div style={{textAlign:"center"}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,
            color:pal.ink,lineHeight:1.5}}>{tr(<>
            So is it true, or false?
          </>, <>Quindi è vero, o falso?</>)}</div>
          <div style={{display:"inline-flex",alignItems:"center",gap:"0.5rem",marginTop:"0.5rem",
            fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
            letterSpacing:"0.08em",textTransform:"uppercase",color:pal.purT,
            background:dark?`${pal.pur}22`:`${pal.pur}12`,border:`1.5px solid ${pal.pur}`,
            borderRadius:20,padding:"0.42rem 1rem"}}>
            <motion.span animate={{rotate:[0,14,-14,0]}} transition={{duration:1.8,repeat:Infinity,ease:"easeInOut"}}
              style={{display:"inline-block"}}>⑂</motion.span>{tr(<>
            Try both branches
          </>, <>Prova entrambi i rami</>)}</div>
        </div>
        <div style={{display:"flex",gap:"0.4rem",flexWrap:"wrap"}}>
          {[
            {key:"provable",label:tr("Try: assume it IS provable", "Prova: assumi che SIA dimostrabile"),col:pal.red},
            {key:"not",label:tr("Try: assume it is NOT provable", "Prova: assumi che NON sia dimostrabile"),col:pal.teal},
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
          <ForkArm dark={dark} col={pal.red} label={tr("If provable", "Se è dimostrabile")} verdict={tr("Inconsistent", "Incoerente")}
            beats={[
              <>{tr(<>Then what it claims is false, so it can be proven after all.</>, <>Allora quello che afferma è falso, quindi dopotutto si può dimostrare.</>)}</>,
              <>{tr(<>That alone would only make the system <strong>unsound</strong>, which is bad enough.</>, <>Questo da solo renderebbe il sistema soltanto <strong>non corretto</strong>, il che è già abbastanza grave.</>)}</>,
              <>{tr(<>Gödel closes it harder: a system that can do arithmetic can also talk about its
                own proofs, so from a proof of G it can build a proof that G is provable, which
                is exactly ¬G.</>, <>Gödel la chiude più forte: un sistema che sa fare aritmetica sa anche parlare delle proprie dimostrazioni, quindi da una dimostrazione di G può costruire una dimostrazione che G è dimostrabile, che è esattamente ¬G.</>)}</>,
              <>{tr(<>It would then prove G and ¬G both.</>, <>Dimostrerebbe allora sia G sia ¬G.</>)}</>,
            ]}/>
        </motion.div>}
        {branch.not&&<motion.div initial={{opacity:0,y:4}} animate={{opacity:1,y:0}}>
          <ForkArm dark={dark} col={pal.teal} label={tr("If not provable", "Se non è dimostrabile")} verdict={tr("Incomplete", "Incompleto")}
            beats={[
              <>{tr(<>Then it correctly claims it cannot be proven, so it is <strong>true</strong>.</>, <>Allora afferma correttamente di non poter essere dimostrato, quindi è <strong>vero</strong>.</>)}</>,
              <>{tr(<>A true statement the system cannot reach is precisely what incomplete means.</>, <>Un enunciato vero che il sistema non riesce a raggiungere è esattamente il significato di incompleto.</>)}</>,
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
            background:dark?`${pal.blue}0e`:`${pal.blue}07`,borderLeft:`3px solid ${pal.blue}`}}>{tr(<>
            You just tried both branches and neither one is safe: provable breaks consistency,
            unprovable breaks completeness.
          </>, <>Hai appena provato entrambi i rami e nessuno è sicuro: dimostrabile rompe la coerenza, non dimostrabile rompe la completezza.</>)}</div>
          <div style={{marginTop:"0.7rem",padding:"0.85rem 0.95rem 0.95rem",borderRadius:12,
            background:dark?`${pal.blue}14`:`${pal.blue}0a`,border:`2px solid ${pal.blue}45`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:800,
              letterSpacing:"0.1em",textTransform:"uppercase",color:pal.blueT,marginBottom:"0.45rem"}}>{tr(<>
              Gödel’s First Incompleteness Theorem
            </>, <>Il primo teorema di incompletezza di Gödel</>)}</div>
            <div className="kaus-prose" style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
              color:pal.ink,lineHeight:1.68}}>{tr(<>
              Any consistent formal system that can do basic arithmetic and whose axioms a
              machine could list must be incomplete.
            </>, <>Ogni sistema formale coerente che sa fare l'aritmetica di base e i cui assiomi una macchina potrebbe elencare dev'essere incompleto.</>)}</div>
            <div style={{marginTop:"0.5rem",paddingTop:"0.5rem",borderTop:`1.5px solid ${pal.blue}2e`,
              fontFamily:"'Fraunces',serif",fontSize:"1.22rem",color:pal.ink,lineHeight:1.6}}>{tr(<>
              There will always exist true statements that cannot be proven within it.
            </>, <>Esisteranno sempre enunciati veri che non si possono dimostrare al suo interno.</>)}</div>
          </div>
        </motion.div>}
        {step===1&&bothBranches&&<motion.button whileHover={{scale:1.02,y:-1}} whileTap={{scale:0.97}}
          onClick={()=>setStep(2)}
          style={{width:"100%",padding:"0.75rem",borderRadius:12,border:"none",cursor:"pointer",
            background:pal.purF,color:"#fff",fontFamily:"'Fraunces',serif",
            fontSize:"1.12rem",fontWeight:700,marginTop:"0.3rem"}}>
          {/* Names the act, not the topic behind it. */}{tr(<>
          Show what this means for you →
        </>, <>Mostrami che cosa vuol dire per te →</>)}</motion.button>}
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
        fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,color:pal.tealT}}>{tr(<>
        What Gödel means, and what he does not mean
      </>, <>Che cosa vuol dire Gödel, e che cosa non vuol dire</>)}</div>
      <div style={{padding:"0.9rem 1rem",background:dark?"rgba(0,0,0,0.12)":"#fff",
        display:"flex",flexDirection:"column",gap:"0.5rem"}}>
        <div style={{display:"flex",gap:"0.4rem",flexWrap:"wrap"}}>
          {[
            {label:tr("He does NOT mean", "NON vuol dire"),col:pal.red,
             items:[tr("Mathematics is unreliable", "La matematica è inaffidabile"),tr("Proofs are worthless", "Le dimostrazioni non valgono niente"),tr("Anything can be true or false", "Qualunque cosa può essere vera o falsa"),tr("You cannot trust what has been proven", "Non puoi fidarti di quello che è stato dimostrato")]},
            {label:tr("He DOES mean", "VUOL dire"),col:pal.teal,
             items:[tr("No axiom system a machine could write down can prove everything", "Nessun sistema di assiomi che una macchina potrebbe scrivere può dimostrare tutto"),tr("Some true statements will forever resist proof", "Alcuni enunciati veri resisteranno per sempre alla dimostrazione"),tr("Mathematical truth is larger than formal proof", "La verità matematica è più grande della dimostrazione formale"),tr("The search can never end, mathematics is inexhaustible", "La ricerca non può mai finire, la matematica è inesauribile")]},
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
          background:dark?`${pal.teal}0e`:`${pal.teal}08`,borderLeft:`3px solid ${pal.teal}`}}>{tr(<>
          Every proof you have learned to build in this module is still perfectly valid.
          Gödel does not make proofs less powerful; <strong style={{color:pal.goldT}}>he makes the mathematical universe
          larger than any single formal system</strong>. That is not a limitation. It is a wonder.
        </>, <>Ogni dimostrazione che hai imparato a costruire in questo modulo è ancora perfettamente valida. Gödel non rende le dimostrazioni meno potenti; <strong style={{color:pal.goldT}}>rende l'universo matematico più grande di qualunque singolo sistema formale</strong>. Non è un limite. È una meraviglia.</>)}</div>
      </div>
    </div>
    </motion.div>}

    {/* `trap` is earned here: the reader has just been told, twice, that such
        a system must be incomplete, and the reflex is to carry that verdict
        over to a system the theorem was never about. The familiar sentence
        is the trap. */}
    {step>=2&&<MCQ dark={dark}
      topic={tr("The clause that is not fine print", "La clausola che non è una nota a piè di pagina")}
      flavour="trap"
      coachTip={tr("Nothing here turns on whether the statements are true. It turns on what a proof is allowed to start from.", "Qui niente dipende dal fatto che gli enunciati siano veri. Dipende da che cosa può prendere come punto di partenza una dimostrazione.")}
      q={tr("Take as your axioms every true statement about the whole numbers, all of them. No machine could ever write that list down. What does dropping that one condition leave the system free to be?", "Prendi come assiomi ogni enunciato vero sui numeri interi, tutti. Nessuna macchina potrebbe mai scrivere quella lista. Che cosa lascia libero di essere il sistema, togliere quella sola condizione?")}
      options={[
        tr("Consistent and complete at once, with Gödel’s theorem simply not reaching it.", "Coerente e completo insieme, con il teorema di Gödel che semplicemente non lo raggiunge."),
        tr("Still incomplete, because Gödel’s sentence can be built inside any system whatsoever.", "Ancora incompleto, perché la frase di Gödel si può costruire dentro qualunque sistema."),
        tr("Inconsistent, because a list that long is certain to contradict itself somewhere.", "Incoerente, perché una lista così lunga di sicuro si contraddice da qualche parte."),
      ]}
      wrongNotes={[
        null,
        tr("Gödel’s construction needs the axioms to be listable by a machine. Hand it a list no machine could ever write out and the construction has nothing to build on.", "La costruzione di Gödel ha bisogno che gli assiomi siano elencabili da una macchina. Dagli una lista che nessuna macchina potrebbe mai scrivere e la costruzione non ha niente su cui costruire."),
        tr("Every statement on that list is TRUE, and true statements cannot contradict one another. The system comes out consistent and complete, and useless.", "Ogni enunciato di quella lista è VERO, e gli enunciati veri non possono contraddirsi a vicenda. Il sistema viene fuori coerente e completo, e inutile."),
      ]}
      correct={0}
      explanation={<>
        <ExFacts dark={dark} accent={pal.gold} items={[
          { term:tr("Consistent", "Coerente"), read:tr("because every axiom on the list is true, and true statements cannot contradict each other.", "perché ogni assioma della lista è vero, e gli enunciati veri non possono contraddirsi a vicenda.") },
          { term:tr("Complete", "Completo"), read:tr("because every truth about the whole numbers is already an axiom, so every one of them has a one-line proof.", "perché ogni verità sui numeri interi è già un assioma, quindi ognuna ha una dimostrazione di una riga.") },
          { term:tr("Not listable", "Non elencabile"), read:tr("and that is the condition that has gone. No machine can enumerate the true statements, so nothing here contradicts Gödel.", "ed è quella la condizione che è caduta. Nessuna macchina può enumerare gli enunciati veri, quindi niente qui contraddice Gödel.") },
        ]}/>
        <div style={{marginTop:"0.7rem"}}>{tr(<>
          Gödel’s construction needs a system whose rules a machine can check, because that is what
          lets him write a sentence <em>inside</em> the system that talks about the system’s own
          proofs. Take the checkable rules away and there is no sentence left to build.
          </>, <>La costruzione di Gödel ha bisogno di un sistema le cui regole una macchina sappia controllare, perché è questo che gli permette di scrivere una frase <em>dentro</em> il sistema che parla delle dimostrazioni del sistema stesso. Togli le regole controllabili e non resta nessuna frase da costruire.</>)}<div style={{marginTop:"0.55rem",fontSize:"1.2rem",color:pal.ink,lineHeight:1.7}}>{tr(<>
            Which is why the theorem is not really a limit on truth. It is a limit on what you can
            get out of a finite set of rules you are able to write down, and that is the only kind
            of mathematics anyone can actually do.
          </>, <>Ed è per questo che il teorema non è davvero un limite alla verità. È un limite a quello che puoi ottenere da un insieme finito di regole che sei in grado di scrivere, che è l'unico tipo di matematica che chiunque possa davvero fare.</>)}</div>
        </div>
      </>}
      takeaway={<>{tr(<>Truth and provability are two different properties, and this is the only place in mathematics where the difference has teeth. A system can have all the truths and still be useless, because having them is not the same as being able to find them.</>, <>Verità e dimostrabilità sono due proprietà diverse, e questo è l'unico posto della matematica in cui la differenza ha i denti. Un sistema può avere tutte le verità ed essere comunque inutile, perché averle non è la stessa cosa che riuscire a trovarle.</>)}</>}
      hint={tr("The theorem has three conditions and you have just been told which one fails here. Strike it, then ask what is left standing in the way of the system being both things at once.", "Il teorema ha tre condizioni e ti è appena stato detto quale qui non vale. Cancellala, poi chiediti che cosa resta in piedi a impedire che il sistema sia entrambe le cose insieme.")}
      onAnswer={v=>{if(v){pi.clearWrong();setAns(true)}else{pi.bumpWrong(tr("Count the conditions. Consistent, capable of arithmetic, axioms a machine could list. This system fails the third, so the theorem has nothing to say about it.", "Conta le condizioni. Coerente, capace di aritmetica, assiomi che una macchina potrebbe elencare. Questo sistema non rispetta la terza, quindi il teorema non ha niente da dire su di lui."))}}}
    />}

    {ans&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(68,51,204,0.1)":"rgba(68,51,204,0.11)",
        border:`1.5px solid ${pal.blue}`,fontFamily:"'Fraunces',serif",
        fontSize:"1.3rem",color:pal.ink,lineHeight:1.72}}>{tr(<>
        Gödel proved that <strong style={{color:pal.purT}}>proof itself has limits</strong>. Every
        formal system that can do arithmetic, and whose axioms a machine could list, contains statements
        that are <strong style={{color:pal.tealT}}>true but unprovable inside it</strong>, so such a system
        can be consistent or complete, never both.{" "}
        <span style={{fontWeight:700}}>Mathematics is not a puzzle to be completed, it is an
        infinite territory to be explored.</span></>, <>Gödel dimostrò che <strong style={{color:pal.purT}}>la dimostrazione stessa ha dei limiti</strong>. Ogni sistema formale che sa fare aritmetica, e i cui assiomi una macchina potrebbe elencare, contiene enunciati <strong style={{color:pal.tealT}}>veri ma non dimostrabili al suo interno</strong>, quindi un sistema così può essere coerente o completo, mai entrambe le cose. <span style={{fontWeight:700}}>La matematica non è un puzzle da completare, è un territorio infinito da esplorare.</span></>)}
      </div>
      <Badge dark={dark} label={tr("Gödel · incompleteness · axioms · formal system · self-reference", "Gödel · incompletezza · assiomi · sistema formale · autoriferimento")}/>
      <SlideVerdict dark={dark}/>
      <Next dark={dark} onClick={next} label={tr("Now you prove it →", "Ora dimostralo tu →")}/>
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
    {id:"A",label:tr("Challenge A", "Sfida A"),
     claim:tr("For any integer n, n(n+3) is always even.", "Per ogni intero n, n(n+3) è sempre pari."),
     technique:tr("Direct proof", "Dimostrazione diretta"),
     flavour:"predict",
     // THE SET-UP AND THE FIRST ASK ARE ONE BLOCK NOW. Simone: "voglio che
     // la compatti alla domanda e che la scrivi come la stessa, cosi
     // organizzi anche meglio lo spazio."
     hint:tr("Look at what the expression is already factored into. The two factors are not consecutive, so ask what the gap between them is and whether that is enough.", "Guarda in che cosa è già scomposta l'espressione. I due fattori non sono consecutivi, quindi chiediti qual è la distanza tra loro e se basta."),
     guided:[
       {label:tr("Setup", "Impostazione"),phase:"Setup",
        prompt:tr("This claim turns up already factored, and that is it telling you something about itself. Before any reasoning happens: how should a direct proof of a for-all claim formally open?", "Questa affermazione arriva già scomposta, ed è lei a dirti qualcosa su se stessa. Prima di qualunque ragionamento: come dovrebbe aprirsi formalmente una dimostrazione diretta di un'affermazione per ogni?"),
        options:[tr("Take n = 4, so n(n+3) = 28, which is even.", "Prendi n = 4, quindi n(n+3) = 28, che è pari."),
                 tr("n(n+3) is even, as this proof will now show.", "n(n+3) è pari, come questa dimostrazione ora mostrerà."),
                 tr("Let n be any integer.", "Sia n un intero qualsiasi.")],
        correct:2,
       wrongNotes:[
        tr("One value, and the claim is about every integer there is. An example can open an illustration and never a proof.", "Un valore, e l'affermazione riguarda ogni intero che esiste. Un esempio può aprire un'illustrazione e mai una dimostrazione."),
        tr("That announces the conclusion before anything supports it. A proof opens by naming what it is GIVEN, not what it intends to reach.", "Quello annuncia la conclusione prima che qualcosa la sostenga. Una dimostrazione si apre nominando quello che le è DATO, non quello a cui intende arrivare."),
        null,
       ],
        text:tr("Let n be any integer.", "Sia n un intero qualsiasi.")},
       {label:tr("Observe", "Osserva"),phase:"Argument",
        prompt:tr("What’s the key structural fact about n(n+3) that you should notice first?", "Qual è il fatto strutturale chiave su n(n+3) che dovresti notare per primo?"),
        options:[tr("n(n+3) is always positive for n>0.", "n(n+3) è sempre positivo per n>0."),
                 tr("n(n+3) is the product of two integers three apart.", "n(n+3) è il prodotto di due interi a distanza tre."),
                 tr("n(n+3) equals n²+3n, so expand it and simplify.", "n(n+3) è uguale a n²+3n, quindi sviluppalo e semplifica.")],
        correct:1,
       wrongNotes:[
        tr("True, and it says nothing about being even. The claim also covers negative n, which this would leave out entirely.", "Vero, e non dice niente sull'essere pari. L'affermazione copre anche gli n negativi, che questo lascerebbe del tutto fuori."),
        null,
        tr("Expanding is legal and it hides the thing doing the work. As a product you can ask about each factor’s parity; as a sum you cannot.", "Sviluppare è lecito e nasconde la cosa decisiva. Come prodotto puoi chiederti la parità di ciascun fattore; come somma no."),
       ],
        text:tr("n(n+3) is the product of two integers that differ by 3.", "n(n+3) è il prodotto di due interi che differiscono di 3.")},
       {label:tr("Key fact", "Fatto chiave"),phase:"Argument",
        prompt:tr("Two integers three apart. What guarantees one of them is even?", "Due interi a distanza tre. Che cosa garantisce che uno dei due sia pari?"),
        options:[tr("Three is a factor of one of them, and every multiple of 3 is even.", "Il 3 è un fattore di uno dei due, e ogni multiplo di 3 è pari."),
                 tr("Adding 3 to an integer never changes whether it is even, so both have the same parity.", "Aggiungere 3 a un intero non cambia mai se è pari, quindi entrambi hanno la stessa parità."),
                 tr("Adding an odd number flips parity, so n and n+3 are never both even and never both odd.", "Aggiungere un numero dispari cambia la parità, quindi n e n+3 non sono mai entrambi pari e mai entrambi dispari.")],
        correct:2,
       wrongNotes:[
        tr("6 is a multiple of 3 and 9 is a multiple of 3. Being a multiple of 3 says nothing at all about being even.", "6 è un multiplo di 3 e anche 9. Essere un multiplo di 3 non dice niente sull'essere pari."),
        tr("It always changes it. 4 is even and 7 is odd, which is exactly why n and n+3 can never share a parity.", "La cambia sempre. 4 è pari e 7 è dispari, ed è esattamente per questo che n e n+3 non possono mai avere la stessa parità."),
        null,
       ],
        text:tr("Adding an odd number flips parity, so exactly one of n and n+3 is even.", "Aggiungere un numero dispari cambia la parità, quindi esattamente uno tra n e n+3 è pari.")},
       {label:tr("Conclude", "Concludi"),phase:"Conclusion",
        prompt:tr("How do you close the proof, in the language a mathematician would actually write?", "Come chiudi la dimostrazione, nel linguaggio che scriverebbe davvero un matematico?"),
        options:[tr("Checking n=1,2,3,4 all give even results, so the claim holds.", "Controllare n=1,2,3,4 dà sempre risultati pari, quindi l'affermazione vale."),
                 tr("A product that contains an even factor is itself even. Therefore n(n+3) is even for every integer n.", "Un prodotto che contiene un fattore pari è pari a sua volta. Quindi n(n+3) è pari per ogni intero n."),
                 tr("n(n+3) is even, obviously, since it always has been in every case tried.", "n(n+3) è pari, ovviamente, visto che lo è sempre stato in ogni caso provato.")],
        correct:1,
       wrongNotes:[
        tr("Four values out of infinitely many. The argument above already covered all of them, and finishing on examples throws that away.", "Quattro valori su infiniti. L'argomento qui sopra li aveva già coperti tutti, e finire con degli esempi lo butta via."),
        null,
        tr("Obvious is not a step. Every line here was forced, so the closing line should name the fact that forces it.", "Ovvio non è un passaggio. Ogni riga qui era obbligata, quindi la riga di chiusura deve nominare il fatto che la obbliga."),
       ],
        text:tr("A product containing an even factor is even. Therefore n(n+3) is even for all integers n. ∎", "Un prodotto che contiene un fattore pari è pari. Quindi n(n+3) è pari per ogni intero n. ∎")},
     ],
     fun:tr("Nothing in that argument cared about the 3 in particular, only that it was odd: n(n+k) is even for every odd k. For an even k the parity never flips, so n(n+k) is even exactly when n is, and the whole fact turns out to be one line about parity wearing a product as a disguise.", "Niente in quell'argomento si curava del 3 in particolare, solo del fatto che fosse dispari: n(n+k) è pari per ogni k dispari. Per un k pari la parità non cambia mai, quindi n(n+k) è pari esattamente quando lo è n, e tutto il fatto si rivela una riga sulla parità travestita da prodotto.")},
    {id:"B",label:tr("Challenge B", "Sfida B"),
     claim:tr("There is no largest prime number.", "Non esiste un numero primo più grande di tutti."),
     technique:tr("Proof by contradiction", "Dimostrazione per assurdo"),
     flavour:"quick",
     // THE SET-UP AND THE FIRST ASK ARE ONE BLOCK NOW. Simone: "voglio che
     // la compatti alla domanda e che la scrivi come la stessa, cosi
     // organizzi anche meglio lo spazio."
     hint:tr("Assume there is a largest prime. Call the complete list p₁, p₂, …, pₙ. Now construct a new number from this list.", "Assumi che esista un primo più grande di tutti. Chiama la lista completa p₁, p₂, …, pₙ. Ora costruisci un nuovo numero a partire da questa lista."),
     guided:[
       {label:tr("Assume opposite", "Assumi il contrario"),phase:"Setup",
        prompt:tr("A claim that something does not exist gives you nothing to work with until you do one particular thing to it. A proof by contradiction always opens the same formal way: which phrasing correctly sets it up?", "Un'affermazione che qualcosa non esiste non ti dà niente su cui lavorare finché non le fai una cosa in particolare. Una dimostrazione per assurdo si apre sempre nello stesso modo formale: quale formulazione la imposta correttamente?"),
        options:[tr("List every prime you can find and check whether the list ever ends.", "Elenca ogni primo che riesci a trovare e controlla se la lista finisce mai."),
                 tr("Assume there are infinitely many primes, then try to verify it with examples.", "Assumi che i primi siano infiniti, poi prova a verificarlo con degli esempi."),
                 tr("Suppose, for contradiction, that there are only finitely many primes: p₁, p₂, …, pₙ.", "Supponi, per assurdo, che ci siano solo un numero finito di primi: p₁, p₂, …, pₙ.")],
        correct:2,
       wrongNotes:[
        tr("The list never ends, which is the thing being proved, and no amount of listing could ever show it.", "La lista non finisce mai, che è proprio ciò che si sta dimostrando, e nessuna quantità di elenchi potrebbe mai mostrarlo."),
        tr("Contradiction assumes the OPPOSITE of the claim. Assuming the claim and then checking it is not an argument at all.", "L'assurdo assume il CONTRARIO dell'affermazione. Assumere l'affermazione e poi verificarla non è affatto un argomento."),
        null,
       ],
        text:tr("Suppose there are finitely many primes: p₁, p₂, …, pₙ.", "Supponi che ci siano un numero finito di primi: p₁, p₂, …, pₙ.")},
       {label:tr("Construct", "Costruisci"),phase:"Argument",
        prompt:tr("You have a complete (assumed) list of every prime. What’s Euclid’s move?", "Hai una lista (che assumi) completa di tutti i primi. Qual è la mossa di Euclide?"),
        options:[tr("Multiply every prime in the list together and add 1: N = (p₁×p₂×…×pₙ) + 1.", "Moltiplica tra loro tutti i primi della lista e aggiungi 1: N = (p₁×p₂×…×pₙ) + 1."),
                 tr("Add every prime in the list together: N = p₁+p₂+…+pₙ.", "Somma tutti i primi della lista: N = p₁+p₂+…+pₙ."),
                 tr("Take the largest prime pₙ and add 1 to it: N = pₙ+1.", "Prendi il primo più grande pₙ e aggiungici 1: N = pₙ+1.")],
        correct:0,
       wrongNotes:[
        null,
        tr("A sum gives you no control over divisibility. It is the PRODUCT that makes every prime on the list divide it exactly.", "Una somma non ti dà nessun controllo sulla divisibilità. È il PRODOTTO a fare in modo che ogni primo della lista lo divida esattamente."),
        tr("pₙ + 1 need not avoid the other primes on the list. Take 7 + 1 = 8, which 2 divides.", "pₙ + 1 non evita per forza gli altri primi della lista. Prendi 7 + 1 = 8, che il 2 divide."),
       ],
        text:tr("Let N = (p₁ × p₂ × ... × pₙ) + 1.", "Sia N = (p₁ × p₂ × ... × pₙ) + 1.")},
       {label:tr("Analyse", "Analizza"),phase:"Argument",
        prompt:tr("Why can’t any prime pᵢ from your list divide N?", "Perché nessun primo pᵢ della tua lista può dividere N?"),
        options:[tr("N is bigger than every pᵢ, and bigger numbers can’t be divided by smaller ones.", "N è più grande di ogni pᵢ, e i numeri più grandi non si possono dividere per quelli più piccoli."),
                 tr("Dividing N by any pᵢ always leaves a remainder of 1, by the way N was built.", "Dividere N per qualunque pᵢ lascia sempre resto 1, per come è stato costruito N."),
                 tr("N might be prime itself, so it has no divisors at all.", "N potrebbe essere primo a sua volta, quindi non ha nessun divisore.")],
        correct:1,
       wrongNotes:[
        tr("Bigger numbers are divided by smaller ones constantly: 10 by 2. Size is not what rules the divisors out.", "I numeri più grandi si dividono di continuo per quelli più piccoli: 10 per 2. Non è la grandezza a escludere i divisori."),
        null,
        tr("It might be prime, and that is a separate branch rather than the reason. A prime also has divisors, 1 and itself.", "Potrebbe essere primo, ed è un ramo separato, non la ragione. Anche un primo ha divisori, 1 e se stesso."),
       ],
        text:tr("N is not divisible by any pᵢ (dividing leaves remainder 1). So N has no prime factors in our list.", "N non è divisibile per nessun pᵢ (dividere lascia resto 1). Quindi N non ha fattori primi nella nostra lista.")},
       {label:tr("Contradiction", "Contraddizione"),phase:"Argument",
        prompt:tr("What contradiction have you just found?", "Quale contraddizione hai appena trovato?"),
        options:[tr("Every integer greater than 1 has a prime factor, but N has no prime factor in our supposedly complete list.", "Ogni intero maggiore di 1 ha un fattore primo, ma N non ha nessun fattore primo nella nostra lista che doveva essere completa."),
                 tr("N turns out to be negative, which is impossible for a product of primes.", "N si rivela negativo, il che è impossibile per un prodotto di primi."),
                 tr("N equals one of the primes already in the list, so the list has a repeat.", "N è uguale a uno dei primi già nella lista, quindi la lista ha una ripetizione.")],
        correct:0,
       wrongNotes:[
        null,
        tr("N is a product of positive numbers with one added, so it is positive and large.", "N è un prodotto di numeri positivi più uno, quindi è positivo e grande."),
        tr("N is bigger than every prime on the list, since it is all of them multiplied together and then one more.", "N è più grande di ogni primo della lista, visto che è tutti loro moltiplicati insieme e poi uno in più."),
       ],
        text:tr("N must have a prime factor (every integer > 1 does). That prime is not in our complete list: contradiction. ↯", "N deve avere un fattore primo (ogni intero > 1 ce l'ha). Quel primo non è nella nostra lista completa: contraddizione. ↯")},
       {label:tr("Conclude", "Concludi"),phase:"Conclusion",
        prompt:tr("What does this contradiction force you to conclude?", "Che cosa ti obbliga a concludere questa contraddizione?"),
        options:[tr("N must not really be an integer.", "N non deve essere davvero un intero."),
                 tr("The list was just incomplete by accident, a bigger list would work.", "La lista era incompleta per caso, una lista più grande funzionerebbe."),
                 tr("The assumption of a finite, complete list of primes must be false, so there are infinitely many primes.", "L'ipotesi di una lista finita e completa di primi dev'essere falsa, quindi i primi sono infiniti.")],
        correct:2,
       wrongNotes:[
        tr("N was built out of integers by multiplying and adding, so an integer is exactly what it is. The clash is elsewhere.", "N è stato costruito con interi moltiplicando e sommando, quindi è esattamente un intero. Lo scontro è altrove."),
        tr("The list was assumed COMPLETE, and the argument works against any finite list whatever. There is no bigger one that escapes it.", "La lista era assunta COMPLETA, e l'argomento funziona contro qualunque lista finita. Non ce n'è una più grande che gli sfugga."),
        null,
       ],
        text:tr("Therefore there is no largest prime: infinitely many primes exist. ∎ (Euclid, c. 300 BC)", "Quindi non esiste un primo più grande di tutti: i primi sono infiniti. ∎ (Euclide, circa 300 a.C.)")},
     ],
     fun:tr("Euclid built this number, (p₁ × … × pₙ) + 1, around 300 BC, though he wrote it forwards rather than by contradiction: hand him any finite list of primes and he produces a prime that is not on it. Over 2,300 years and millions of pages of mathematics later, nobody has found a way to improve it.", "Euclide costruì questo numero, (p₁ × … × pₙ) + 1, intorno al 300 a.C., anche se lo scrisse in avanti e non per assurdo: dagli una lista finita qualsiasi di primi e lui produce un primo che non c'è. Più di 2300 anni e milioni di pagine di matematica dopo, nessuno ha trovato un modo per migliorarla.")},
    {id:"C",label:tr("Challenge C", "Sfida C"),
     claim:tr("For all n ≥ 1: 1 + 3 + 5 + … + (2n−1) = n²", "Per ogni n ≥ 1: 1 + 3 + 5 + … + (2n−1) = n²"),
     technique:tr("Mathematical induction", "Induzione matematica"),
     flavour:"listen",
     // THE SET-UP AND THE FIRST ASK ARE ONE BLOCK NOW. Simone: "voglio che
     // la compatti alla domanda e che la scrivi come la stessa, cosi
     // organizzi anche meglio lo spazio."
     hint:tr("The left side is the sum of the first n odd numbers. Base case: n=1. Inductive step: assume it holds for k, prove k+1.", "Il lato sinistro è la somma dei primi n numeri dispari. Caso base: n=1. Passo induttivo: assumi che valga per k, dimostra k+1."),
     guided:[
       {label:tr("Base case", "Caso base"),phase:"Setup",
        prompt:tr("This is a claim indexed by n whose k+1 case has the k case sitting inside it. Every induction proof opens the same way, with two named parts: what is the first one here?", "È un'affermazione indicizzata da n il cui caso k+1 contiene il caso k. Ogni dimostrazione per induzione si apre allo stesso modo, con due parti con un nome: qual è la prima qui?"),
        options:[tr("n=0: check that an empty sum equals 0² = 0.", "n=0: controlla che una somma vuota sia uguale a 0² = 0."),
                 tr("n=1: the left side is just 1, and the right side is 1² = 1; they match.", "n=1: il lato sinistro è solo 1, e il lato destro è 1² = 1; coincidono."),
                 tr("Check several small values like n=1,2,3 to be safe.", "Controlla diversi valori piccoli come n=1,2,3 per sicurezza.")],
        correct:1,
       wrongNotes:[
        tr("The claim is stated from n ≥ 1, so the base case is the first value it actually covers.", "L'affermazione è enunciata da n ≥ 1, quindi il caso base è il primo valore che copre davvero."),
        null,
        tr("A base case is ONE value, and the inductive step carries it from there. Checking more is not wrong, it is just not the named part.", "Un caso base è UN valore, e il passo induttivo lo porta avanti da lì. Controllarne di più non è sbagliato, solo che non è la parte con un nome."),
       ],
        text:tr("n=1: left side = 1. Right side = 1² = 1. ✓", "n=1: lato sinistro = 1. Lato destro = 1² = 1. ✓")},
       {label:tr("Inductive hyp.", "Ipotesi induttiva"),phase:"Setup",
        prompt:tr("What’s the second named part: the assumption you formally state before arguing anything?", "Qual è la seconda parte con un nome: l'ipotesi che enunci formalmente prima di argomentare qualsiasi cosa?"),
        options:[tr("Assume the formula holds for every n at once.", "Assumi che la formula valga per ogni n insieme."),
                 tr("Assume the next odd number after 2k−1 is k+1.", "Assumi che il numero dispari dopo 2k−1 sia k+1."),
                 tr("Assume the formula holds for one particular value n=k: 1+3+…+(2k−1) = k².", "Assumi che la formula valga per un valore particolare n=k: 1+3+…+(2k−1) = k².")],
        correct:2,
       wrongNotes:[
        tr("That is the claim itself, so assuming it leaves nothing to prove.", "Quella è l'affermazione stessa, quindi assumerla non lascia niente da dimostrare."),
        tr("The next odd number after 2k−1 is 2k+1. k+1 is not generally odd at all.", "Il numero dispari dopo 2k−1 è 2k+1. k+1 in generale non è affatto dispari."),
        null,
       ],
        text:tr("Assume: 1+3+…+(2k−1) = k² for some k ≥ 1.", "Assumi: 1+3+…+(2k−1) = k² per un certo k ≥ 1.")},
       {label:tr("Prove n=k+1", "Dimostra n=k+1"),phase:"Argument",
        prompt:tr("Using that assumption, what do you need to show for n=k+1?", "Usando quell'ipotesi, che cosa devi mostrare per n=k+1?"),
        options:[tr("Add the next odd number, 2(k+1)−1 = 2k+1, to both sides and show the total equals (k+1)².", "Aggiungi il prossimo numero dispari, 2(k+1)−1 = 2k+1, a entrambi i lati e mostra che il totale è uguale a (k+1)²."),
                 tr("Multiply both sides of the assumption by (k+1).", "Moltiplica entrambi i lati dell'ipotesi per (k+1)."),
                 tr("Just substitute k+1 for k everywhere and assume the equation still holds.", "Sostituisci semplicemente k+1 a k ovunque e assumi che l'equazione valga ancora.")],
        correct:0,
       wrongNotes:[
        null,
        tr("The sum grows by ADDING its next term, not by scaling everything already inside it.", "La somma cresce AGGIUNGENDO il suo prossimo termine, non riscalando tutto quello che c'è già dentro."),
        tr("That assumes the k+1 case, which is precisely what the step has to show. The argument would be proving itself.", "Quello assume il caso k+1, che è esattamente quello che il passo deve mostrare. L'argomento dimostrerebbe se stesso."),
       ],
        text:"1+3+...+(2k−1)+(2(k+1)−1) = k² + (2k+1) = (k+1)². ✓"},
       {label:tr("Conclude", "Concludi"),phase:"Conclusion",
        prompt:tr("How do the base case and inductive step combine into a full, formally-stated proof?", "Come si combinano il caso base e il passo induttivo in una dimostrazione completa, enunciata formalmente?"),
        options:[tr("Since it worked for n=1 and n=k+1, it must work for all n by pattern-matching.", "Siccome ha funzionato per n=1 e n=k+1, deve funzionare per ogni n per somiglianza di schema."),
                 tr("The base case anchors n=1, and the inductive step shows k true forces k+1 true, so by induction, it holds for every n≥1.", "Il caso base fissa n=1, e il passo induttivo mostra che k vero obbliga k+1 vero, quindi per induzione vale per ogni n≥1."),
                 tr("You’d need to check every value of n individually to be fully sure.", "Dovresti controllare ogni valore di n uno per uno per esserne del tutto sicuro.")],
        correct:1,
       wrongNotes:[
        tr("Pattern-matching is not what carries it. The step is a conditional, and the base case is what sets it running.", "Non è la somiglianza di schema a portarla avanti. Il passo è un condizionale, ed è il caso base a farlo partire."),
        null,
        tr("That is the work induction exists to avoid, and it could never finish.", "È proprio il lavoro che l'induzione esiste per evitare, e non potrebbe mai finire."),
       ],
        text:tr("By induction, 1+3+…+(2n−1) = n² for all n ≥ 1. ∎", "Per induzione, 1+3+…+(2n−1) = n² per ogni n ≥ 1. ∎")},
     ],
     fun:tr("You can see this one, not just prove it: 1, then 1+3=4, then 1+3+5=9, then 1+3+5+7=16. Each odd number is exactly the L-shaped border that grows one square into the next. The Pythagoreans noticed this by staring at dots on the ground 2,500 years ago, more than a thousand years before anyone wrote a line of algebra.", "Questa la puoi vedere, non solo dimostrare: 1, poi 1+3=4, poi 1+3+5=9, poi 1+3+5+7=16. Ogni numero dispari è esattamente il bordo a forma di L che fa crescere un quadrato nel successivo. I pitagorici lo notarono fissando dei punti per terra 2500 anni fa, più di mille anni prima che qualcuno scrivesse una riga di algebra.")},
  ]

  const sel=chosen!==null?challenges.find(c=>c.id===chosen):null
  const solvedCount=Object.keys(revealed).length
  const correctGuessCount=Object.values(guessResults).filter(Boolean).length

  useEffect(()=>{
    if(solvedCount===3&&!celebrated){
      setCelebrated(true)
      coachSay("celebrate",
        correctGuessCount===3?tr("Three for three, and the three were different animals: one built forwards, one assumed the opposite, one climbed a ladder. Picking the right one is most of the difficulty and you did it cold.", "Tre su tre, e i tre erano animali diversi: una costruita in avanti, una che assumeva il contrario, una che saliva una scala. Scegliere quella giusta è gran parte della difficoltà e l'hai fatto a freddo."):
        correctGuessCount>=1?tr("Three closed. Notice what decided each one: a claim that arrived already factored wanted nothing but the factoring, a claim that something cannot exist wanted contradiction, a claim whose k+1 case has its k case inside it wanted induction. The shape chose the tool, not the topic.", "Tre chiuse. Nota che cosa ha deciso ciascuna: un'affermazione arrivata già scomposta voleva solo la scomposizione, un'affermazione che qualcosa non può esistere voleva l'assurdo, un'affermazione il cui caso k+1 contiene il caso k voleva l'induzione. È stata la forma a scegliere lo strumento, non l'argomento."):
        tr("Three closed. The technique was the part you guessed at, and that is the part worth collecting: a claim that hands you its own structure on line one, a claim that nothing exists, a claim about all n whose cases nest. Each of those has a usual answer.", "Tre chiuse. La tecnica era la parte che hai tirato a indovinare, ed è proprio quella che vale la pena collezionare: un'affermazione che ti dà la propria struttura alla prima riga, un'affermazione che niente esiste, un'affermazione su tutti gli n i cui casi si annidano. Ognuna di queste ha una risposta abituale."))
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
      setGuidedOk(randomVariant(tr(CORRECT_LINES, CORRECT_LINES_IT),guidedCorrectRef));setGuidedBad("");setLastGuidedBad(null)
      setProgress(p=>({...p,[sel.id]:(p[sel.id]||0)+1}));setWrongIdxs(new Set())
    }
    else{
      setGuidedBad(randomVariant(tr(WRONG_LINES, WRONG_LINES_IT),guidedWrongRef))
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
       text:tr("You pick the technique this time, and I’m just watching.", "Questa volta la tecnica la scegli tu, e io sto solo a guardare.")},
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}}>
      <div className="kaus-eyebrow" style={{display:"flex",alignItems:"center",gap:"0.55rem",marginBottom:"1.3rem"}}>
        <div style={{width:"20px",height:"3px",borderRadius:"2px",background:pal.blue,flexShrink:0}}/>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,
          color:pal.blueT,textTransform:"uppercase",letterSpacing:"0.15em"}}>{tr(<>
          Now you prove it
        </>, <>Ora dimostralo tu</>)}</div>
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.75rem,7.2vw,2.3rem)",fontWeight:800,
        color:pal.ink,lineHeight:1.2,letterSpacing:"-0.02em",marginBottom:"1rem"}}>{tr(<>
        Three claims. No scaffolding.<br/>
        <span style={{color:pal.blueT}}>You choose the technique.</span></>, <>Tre affermazioni. Nessuna impalcatura.<br/><span style={{color:pal.blueT}}>Scegli tu la tecnica.</span></>)}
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
        lineHeight:1.72,marginBottom:"0.9rem"}}>{tr(<>
        Three claims wait below, and no label on any of them says which technique it wants: the
        compass below is the only help there is.
        <strong style={{color:pal.blueT}}> Read the shape, then commit before you open it.</strong>{" "}
        Being wrong costs nothing, and it shows you exactly where the instinct is still soft.
      </>, <>Tre affermazioni aspettano qui sotto, e nessuna etichetta su nessuna di loro dice quale tecnica vuole: la bussola qui sotto è l'unico aiuto che c'è.<strong style={{color:pal.blueT}}> Leggi la forma, poi impegnati prima di aprirla.</strong> Sbagliare non costa niente, e ti mostra esattamente dove l'istinto è ancora molle.</>)}</div>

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
              fontSize:"clamp(12.4px, 3.3vw, 1.15rem)",fontWeight:800,overflowWrap:"anywhere",
              color:TXT(col, dark)}}>
              {partName(part)}
            </div>
          ))}
        </div>
        <div style={{padding:"0.7rem 0.9rem",background:dark?"rgba(0,0,0,0.15)":"#fff",
          fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.65}}>{tr(<>
          Every proof has these three parts, in this order. Each decision below is tagged with
          its part, so <strong style={{color:pal.blueT}}>you pick up the shape as well as the
          reasoning</strong>.
        </>, <>Ogni dimostrazione ha queste tre parti, in quest'ordine. Ogni decisione qui sotto è etichettata con la sua parte, così <strong style={{color:pal.blueT}}>impari la forma oltre al ragionamento</strong>.</>)}</div>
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
          {tr(<><span style={{fontSize:"1.3rem"}}>🧭</span>
          <span style={{minWidth:0}}>
            <span style={{display:"block",fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
              fontWeight:800,textTransform:"uppercase",letterSpacing:"0.1em",
              color:TXT(pal.gold, dark)}}>If you want the map</span>
            <span style={{display:"block",fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
              color:pal.ink,lineHeight:1.55,marginTop:"0.15rem"}}>
              Which shape of claim calls for which technique, all five in one place. Try reading
              the three claims first.
            </span>
          </span></>, <><span style={{fontSize:"1.3rem"}}>🧭</span><span style={{minWidth:0}}><span style={{display:"block",fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
              fontWeight:800,textTransform:"uppercase",letterSpacing:"0.1em",
              color:TXT(pal.gold, dark)}}>Se vuoi la mappa</span><span style={{display:"block",fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
              color:pal.ink,lineHeight:1.55,marginTop:"0.15rem"}}>Quale forma di affermazione chiede quale tecnica, tutte e cinque in un posto. Prova prima a leggere le tre affermazioni.</span></span></>)}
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
          {tr(<><span style={{fontSize:"1.3rem"}}>🧭</span>
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",color:"#fff",
            fontWeight:800,textTransform:"uppercase",letterSpacing:"0.11em"}}>
            How to choose, before you guess
          </span></>, <><span style={{fontSize:"1.3rem"}}>🧭</span><span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",color:"#fff",
            fontWeight:800,textTransform:"uppercase",letterSpacing:"0.11em"}}>Come scegliere, prima di tirare a indovinare</span></>)}
        </div>
        <div style={{padding:"1.1rem",background:dark?"rgba(0,0,0,0.15)":"#fff"}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",fontWeight:700,
            color:pal.ink,lineHeight:1.35,marginBottom:"0.45rem",letterSpacing:"-0.01em"}}>
            {/* The list under this line has five rows, because two of them
                are the same technique run on two shapes of claim, so the
                count did not survive being read. The point was never the
                count. */}{tr(<>
            You are not choosing between techniques.{" "}
            <span style={{color:pal.goldT}}>You are reading the shape of the claim.</span></>, <>Non stai scegliendo tra tecniche. <span style={{color:pal.goldT}}>Stai leggendo la forma dell'affermazione.</span></>)}
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:600,color:pal.ink,
            lineHeight:1.7,marginBottom:"0.9rem"}}>{tr(<>
            Each technique exists because one shape of claim makes it the obvious move. Learn the
            shapes and the choice stops being a guess.
          </>, <>Ogni tecnica esiste perché una forma di affermazione la rende la mossa ovvia. Impara le forme e la scelta smette di essere un tiro a indovinare.</>)}</div>

          <div style={{display:"flex",flexDirection:"column",gap:"0.5rem"}}>
            {[
              {shape:tr('“for every n …”', "\"per ogni n …\""),col:pal.teal,tech:"Induction",
               why:<>{tr(<>if the n+1 case <b style={{color:pal.tealT}}>contains</b> the n case, the hypothesis is already inside what you are proving</>, <>se il caso n+1 <b style={{color:pal.tealT}}>contiene</b> il caso n, l'ipotesi è già dentro ciò che stai dimostrando</>)}</>},
              {shape:tr('“no such thing exists”', "\"una cosa così non esiste\""),col:pal.pur,tech:"Contradiction",
               why:<>{tr(<>there is no object to compute with, so <b style={{color:pal.purT}}>negate it</b> and the object appears</>, <>non c'è nessun oggetto con cui calcolare, quindi <b style={{color:pal.purT}}>negala</b> e l'oggetto compare</>)}</>},
              {shape:tr('“if P then Q”, P easy to encode', "\"se P allora Q\", P facile da codificare"),col:pal.blue,tech:tr("Direct proof", "Dimostrazione diretta"),
               why:<>{tr(<>write P in algebra and <b style={{color:pal.blueT}}>push forward</b> until Q falls out</>, <>scrivi P in algebra e <b style={{color:pal.blueT}}>spingi in avanti</b> finché non viene fuori Q</>)}</>},
              {shape:tr('“if P then Q”, but ¬Q is easier', "\"se P allora Q\", ma ¬Q è più facile"),col:pal.blue,tech:tr("Direct proof of the contrapositive", "Dimostrazione diretta della contronominale"),
               why:<>{tr(<>prove <b style={{color:pal.blueT}}>¬Q ⟹ ¬P</b> instead: same claim, easier starting material</>, <>dimostra invece <b style={{color:pal.blueT}}>¬Q ⟹ ¬P</b>: stessa affermazione, materiale di partenza più facile</>)}</>},
              {shape:tr("a definition in it forks", "una definizione al suo interno ha un bivio"),col:pal.gold,tech:"Cases",
               why:<>{tr(<>no single expression covers both branches, so <b style={{color:pal.goldT}}>split and cover</b> every one</>, <>nessuna espressione unica copre entrambi i rami, quindi <b style={{color:pal.goldT}}>dividi e copri</b> ciascuno</>)}</>},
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
                    color:TXT(col, dark),letterSpacing:"0.02em"}}>{partName(tech)}</span>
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
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.75}}>{tr(<>
              These overlap on purpose, and more than one usually works. The question is never
              “which is legal”, it is{" "}
              <b style={{color:pal.blueT}}>which one hands you something to hold on line one</b>.
              After that it is the ordinary work of whichever technique does that.
            </>, <>Queste si sovrappongono apposta, e di solito ne funziona più di una. La domanda non è mai "quale è lecita", è <b style={{color:pal.blueT}}>quale ti dà qualcosa su cui fare presa alla prima riga</b>. Dopo è il lavoro normale della tecnica che lo fa.</>)}</div>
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
        {tr(<>{solvedCount}/3 solved</>, <>{solvedCount}/3 risolte</>)}{solvedCount>0?` · instinct ${correctGuessCount}/${solvedCount}`:""}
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
                color:pal.ink,lineHeight:1.55}}>{tr(<>
                Which technique fits this claim? Commit before you see anything.
              </>, <>Quale tecnica va bene per questa affermazione? Impegnati prima di vedere qualsiasi cosa.</>)}</div>
              <div style={{display:"flex",gap:"0.4rem",flexWrap:"wrap"}}>
                {/* ALL FIVE, because the compass directly above this card
                    teaches five shapes and a reader who follows it to
                    "Cases" or to the contrapositive could not say so. A
                    pick that is not the most natural one is already
                    handled kindly below, so widening the list costs
                    nothing and stops the slide contradicting itself. */}
                {[tr("Direct proof", "Dimostrazione diretta"),tr("Direct proof of the contrapositive", "Dimostrazione diretta della contronominale"),tr("Proof by contradiction", "Dimostrazione per assurdo"),
                  tr("Mathematical induction", "Induzione matematica"),tr("Proof by cases", "Dimostrazione per casi")].map(t=>(
                  <motion.button key={t} whileHover={{scale:1.03,y:-1,background:dark?"rgba(68,51,204,0.12)":"rgba(68,51,204,0.11)"}} whileTap={{scale:0.95}}
                    onClick={()=>{
                      const right=t===ch.technique
                      setTechniqueBy(m=>({...m,[ch.id]:t}))
                      setProgress(p=>({...p,[ch.id]:0}));setWrongIdxs(new Set());setGuidedOk("");setGuidedBad("")
                      setGuessResults(g=>({...g,[ch.id]:right}))
                      setTechReaction(right?randomVariant(tr(TECH_CORRECT, TECH_CORRECT_IT),techCorrectRef):randomVariant(tr(TECH_WRONG, TECH_WRONG_IT),techWrongRef))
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
                  <Coach mood={technique===sel.technique?"correct":"wrong"} message={techReaction||(technique===sel.technique?tr("Good instinct.", "Buon istinto."):tr("Interesting choice.", "Scelta interessante."))} size={36} showBubble={true} autoSpeak dark={dark}/>
                </div>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.65}}>
                  {technique===sel.technique
                    ?<>{tr(<>That is indeed the right technique for this claim.</>, <>È davvero la tecnica giusta per questa affermazione.</>)}</>
                    :<>{tr(<>The most natural technique here is <strong style={{color:pal.blueT}}>{sel.technique}</strong>, though yours may also work. See why below.</>, <>La tecnica più naturale qui è <strong style={{color:pal.blueT}}>{sel.technique}</strong>, anche se la tua potrebbe funzionare. Guarda perché qui sotto.</>)}</>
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
                      style={{display:"inline-block"}}>▸</motion.span>{tr(<>
                    Build it yourself
                  </>, <>Costruiscila tu</>)}</div>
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
                          {partName(step.phase)}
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
                          <Coach mood="wrong" message={guidedBad||tr("Not that one. Look at the step before it.", "Non quello. Guarda il passaggio prima.")} size={36} showBubble={true} autoSpeak dark={dark}/>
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
                  {tr(<>{sel.technique}, built by you, step by step
                </>, <>{sel.technique}, costruita da te, passo per passo</>)}</div>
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
        textTransform:"uppercase",letterSpacing:"0.08em"}}>{tr(<>
        🎁 Bonus, for the curious
      </>, <>🎁 Bonus, per i curiosi</>)}</div>
      <div style={{padding:"0.9rem 1rem",background:dark?"rgba(0,0,0,0.12)":"#fff",
        fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.75}}>{tr(<>
        Here is one nobody has ever proved. Take any positive whole number. If it’s even, halve it.
        If it’s odd, triple it and add 1. Repeat. The <strong style={{color:pal.purT}}>Collatz conjecture</strong>{" "}
        claims you always land on 1. Every number anyone has tried, by hand or by supercomputer,
        does. Nobody has proved it always happens, and nobody has found one where it fails.
        The three techniques you just used are the ones still being thrown at it.
      </>, <>Eccone una che nessuno ha mai dimostrato. Prendi un numero intero positivo qualsiasi. Se è pari, dimezzalo. Se è dispari, triplicalo e aggiungi 1. Ripeti. La <strong style={{color:pal.purT}}>congettura di Collatz</strong> sostiene che arrivi sempre a 1. Ogni numero che qualcuno abbia provato, a mano o con un supercomputer, ci arriva. Nessuno ha dimostrato che succeda sempre, e nessuno ne ha trovato uno per cui non vale. Le tre tecniche che hai appena usato sono quelle che le si stanno ancora lanciando contro.</>)}</div>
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
      topic={tr("Reading the shape", "Leggere la forma")}
      flavour="last"
      coachTip={tr("All three techniques are on the table. Ask which one the claim actually hands something to.", "Tutte e tre le tecniche sono sul tavolo. Chiediti a quale l'affermazione dà davvero qualcosa.")}
      q={<>{tr(<>For every integer n ≥ 1: <b>2<sup>n</sup> &gt; n</b>. Which technique does the shape of that claim call for?</>, <>Per ogni intero n ≥ 1: <b>2<sup>n</sup> {">"} n</b>. Quale tecnica chiede la forma di questa affermazione?</>)}</>}
      options={[
        tr("Induction: it is indexed by n, and the n+1 case has the n case sitting inside it.", "Induzione: è indicizzata da n, e il caso n+1 contiene il caso n."),
        tr("Contradiction: assume some n breaks it, and derive something impossible.", "Assurdo: assumi che qualche n la rompa, e ricava qualcosa di impossibile."),
        tr("A direct proof: the claim hands you algebra, and you compute your way to the inequality.", "Una dimostrazione diretta: l'affermazione ti dà dell'algebra, e calcoli fino alla disuguaglianza."),
      ]}
      wrongNotes={[
        null,
        tr("Contradiction is what a claim that NOTHING EXISTS asks for, because negating it is the only way to get an object in your hands. This one claims an inequality holds everywhere, and negating it hands you a single n with no structure attached to it.", "L'assurdo è quello che chiede un'affermazione che NIENTE ESISTE, perché negarla è l'unico modo per avere un oggetto in mano. Questa sostiene che una disuguaglianza vale ovunque, e negarla ti dà un singolo n senza nessuna struttura attaccata."),
        tr("A direct proof needs a hypothesis to encode, and the only thing given here is the range n ≥ 1, which is not an object you can compute with. Write the claim one step up and the giveaway appears: 2ⁿ⁺¹ is 2·2ⁿ, so the case you want contains the case you have.", "Una dimostrazione diretta ha bisogno di un'ipotesi da codificare, e qui l'unica cosa data è l'intervallo n ≥ 1, che non è un oggetto con cui calcolare. Scrivi l'affermazione un passo più su e l'indizio compare: 2ⁿ⁺¹ è 2·2ⁿ, quindi il caso che vuoi contiene il caso che hai."),
      ]}
      correct={0}
      explanation={<>{tr(<>
        2<sup>n+1</sup> = 2·2<sup>n</sup>, so the n+1 case is the n case doubled, and a claim that
        carries its own previous case inside it is asking for induction. Choosing is reading, not
        recalling: you look at the claim and ask what shape it has.
        </>, <>2<sup>n+1</sup> = 2·2<sup>n</sup>, quindi il caso n+1 è il caso n raddoppiato, e un'affermazione che porta dentro di sé il proprio caso precedente sta chiedendo l'induzione. Scegliere è leggere, non ricordare: guardi l'affermazione e ti chiedi che forma ha.</>)}<ExFacts dark={dark} accent={pal.gold} items={[
          { term:tr("Indexed by n", "Indicizzata da n"), read:tr("wants induction, because the k+1 case contains the k case inside it.", "vuole l'induzione, perché il caso k+1 contiene il caso k.") },
          { term:tr("Nothing exists", "Niente esiste"), read:tr("wants contradiction, because negating it is the only way to get an object in your hands.", "vuole l'assurdo, perché negarla è l'unico modo per avere un oggetto in mano.") },
          { term:tr("Encodes in algebra", "Si codifica in algebra"), read:tr("wants a direct proof, because the hypothesis already hands you something to compute with.", "vuole una dimostrazione diretta, perché l'ipotesi ti dà già qualcosa con cui calcolare.") },
        ]}/>
        <div style={{marginTop:"0.7rem"}}>{tr(<>
          Memorising pairs fails on the first unfamiliar claim, and trying everything is what you do
          when you have not read the claim yet.
        </>, <>Imparare a memoria le coppie fallisce alla prima affermazione sconosciuta, e provare tutto è quello che fai quando non hai ancora letto l'affermazione.</>)}</div>
      </>}
      takeaway={<>{tr(<>The first line of a proof is decided by the claim, not by you. Find what the claim hands you to hold, and the technique is whichever one accepts it.</>, <>La prima riga di una dimostrazione la decide l'affermazione, non tu. Trova che cosa ti dà in mano l'affermazione, e la tecnica è quella che la accetta.</>)}</>}
      hint={tr("Write the claim out at n+1 and look at it for a moment. If the thing you are trying to prove contains the thing you already have, one technique is built for exactly that.", "Scrivi l'affermazione per n+1 e guardala un momento. Se la cosa che stai cercando di dimostrare contiene quella che hai già, c'è una tecnica costruita esattamente per questo.")}
      onAnswer={v=>{if(v){pi.clearWrong();setAns(true)}else{pi.bumpWrong(tr("Write 2ⁿ⁺¹ as 2·2ⁿ and look at what is standing on the right. The claim is holding its own previous case out to you.", "Scrivi 2ⁿ⁺¹ come 2·2ⁿ e guarda che cosa sta a destra. L'affermazione ti sta porgendo il proprio caso precedente."))}}}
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
            letterSpacing:"0.12em",textTransform:"uppercase",color:pal.blueT,marginBottom:"0.3rem"}}>{tr(<>
            Your instinct today
          </>, <>Il tuo istinto oggi</>)}</div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.75rem,7.2vw,2.3rem)",fontWeight:800,
            color:pal.blueT,lineHeight:1.15}}>
            {correctGuessCount} <span style={{color:pal.ink2,fontSize:"1.7rem"}}>/ 3</span>
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink2,
            lineHeight:1.6,marginTop:"0.25rem"}}>{tr(<>
            and that number climbs with every proof you read or write
          </>, <>e quel numero sale con ogni dimostrazione che leggi o scrivi</>)}</div>
        </div>
        <div className="kaus-cardx" style={{padding:"0.95rem 1.1rem",background:dark?"rgba(0,0,0,0.15)":"#fff"}}>
          <div style={{display:"flex",gap:"0.4rem",flexWrap:"wrap",marginBottom:"0.8rem"}}>
            {[
              {icon:"🔎",t:tr("What a proof is", "Che cos'è una dimostrazione")},
              {icon:"∀",t:tr("How to read its language", "Come leggerne il linguaggio")},
              {icon:"🧭",t:tr("How to choose a technique", "Come scegliere una tecnica")},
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
            color:pal.ink,lineHeight:1.6}}>{tr(<>
            More than that, you have felt what{" "}
            <span style={{color:pal.blueT}}>mathematical certainty</span> feels like: the moment a
            chain of logic closes and leaves no doubt.
          </>, <>Più di questo, hai sentito che cosa si prova con la <span style={{color:pal.blueT}}>certezza matematica</span>: il momento in cui una catena di logica si chiude e non lascia nessun dubbio.</>)}</div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:600,color:pal.ink,
            lineHeight:1.7,marginTop:"0.4rem"}}>{tr(<>
            That feeling does not diminish. Mathematics has given you a way to know things forever.
          </>, <>Quella sensazione non si attenua. La matematica ti ha dato un modo per sapere le cose per sempre.</>)}</div>
        </div>
      </div>
      <Badge dark={dark} label={tr("direct · contradiction · induction · technique selection · mathematical proof", "diretta · per assurdo · induzione · scelta della tecnica · dimostrazione matematica")}/>
      <SlideVerdict dark={dark}/>
      <Next dark={dark} onClick={next} label={tr("Finish the chapter →", "Finisci il capitolo →")}/>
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
        title={<>{tr(<>Learn to prove.</>, <>Impara a dimostrare.</>)}</>}
        blurb={<>{tr(<>Reading a proof and building one are different sports, and school only ever
        drilled the first. What a proof actually is, the language it runs on, four
        techniques that cover most of mathematics, and then the place where proof
        itself runs out. <strong style={{color:pal.goldT}}>By the end you prove claims you have never seen before</strong>.</>, <>Leggere una dimostrazione e costruirne una sono sport diversi, e la scuola ha allenato solo il primo. Che cos'è davvero una dimostrazione, il linguaggio su cui gira, quattro tecniche che coprono gran parte della matematica, e poi il punto in cui la dimostrazione stessa finisce. <strong style={{color:pal.goldT}}>Alla fine dimostri affermazioni che non hai mai visto prima</strong>.</>)}</>}/>


<ChapterDoors n={19} dark={darkMode} pal={pal} learnCol={pal.blue} practiceCol={pal.teal}
        learnDesc={tr("What a proof even is, the language it runs on, four techniques that cover most of mathematics, and three claims you close with nobody telling you how.", "Che cos'è una dimostrazione, il linguaggio su cui gira, quattro tecniche che coprono gran parte della matematica, e tre affermazioni che chiudi senza che nessuno ti dica come.")}
        practiceDesc={tr("No clock, so take as long as a proof deserves.", "Niente orologio, quindi prenditi il tempo che una dimostrazione merita.")}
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
          {tr(<><span aria-hidden="true">←</span> Previous
        </>, <><span aria-hidden="true">←</span> Precedente</>)}</motion.button>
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
