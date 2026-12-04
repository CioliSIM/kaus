import {L as tr, markItalian } from "../lang"
import { useState, useEffect, useRef, useId, createContext, useContext } from "react"
import { scrollPageToTop } from "../pageTop"
import Path from "../SlidePath"
import { motion, AnimatePresence } from "framer-motion"
// `useId` supplies the SVG gradient and filter ids further down, which must
// be unique per mount because every visited slide stays mounted at once.
import { piPresence, piSilence } from "../CoachOverlay"
import { noteRep } from "../trainingLog"
import { stopSpeaking, CoachRead } from "../Coach"
import { CoachGuide, useCoachCompanion, CoachTakeover } from "../CoachCompanion"
import Coach from "../Coach"
import AskBlock from "../AskBlock"
import { checkNumeric } from "../checkNumeric"
import { litText, quietText, figHalo, whiteOn, axisLabel, mutedText } from "../textSafe"
import { sliderKeys, sliderAria, say } from "../sliderA11y"
import { useFigK, figPx, neg } from "../slideKit"
import { ChapterTitle, ChapterDoors } from "../ChapterLanding"
import SlideAside from "../SlideAside"
import { sharedAudioCtx } from "../audio"
// The pale green playground panel this chapter's 2D figures sit on. A
// label drawn on it gets the panel's own colour as an outline, so the axis
// rule and the dashed guides pass behind the glyphs.
const G2=(dark)=>figHalo(dark?"#0c100e":"#f2faf5")

// The "two planes" comparison table: a nowrap label column beside a
// sentence leaves the sentence 148px on a phone, ten lines of two words.
// The label sits above the sentence there.
const G3_PAIR_CSS = `
  .g3-pair { display:grid; grid-template-columns:auto 1fr; }
  .g3-pair > * { min-width:0; }
  @media (max-width:620px) {
    .g3-pair { grid-template-columns:1fr; }
    .g3-pair > :first-child { white-space:normal !important;
      flex-direction:row !important; gap:0.5rem !important; align-items:baseline !important;
      border-right:none !important; }
  }
`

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
// Browsers cap how many live AudioContexts a page may hold, six in Chrome,
// and past the cap the constructor throws straight into the empty catch
// below, so sound stops for the rest of the session with nothing in the
// console. One lazily-created context, resumed if the autoplay policy
// suspended it, never reaches that cap.
// The context is shared with every other sound in the app. See audio.js:
// each file solving the cap on its own is what put the application past it.
function audioCtx() { return sharedAudioCtx() }
function playSound(t){try{const c=audioCtx();if(!c)return;const o=c.createOscillator(),g=c.createGain();o.connect(g);g.connect(c.destination);if(t==="correct"){o.frequency.value=523;g.gain.setValueAtTime(0.18,c.currentTime);g.gain.exponentialRampToValueAtTime(0.001,c.currentTime+0.4)}else{o.frequency.value=200;g.gain.setValueAtTime(0.12,c.currentTime);g.gain.exponentialRampToValueAtTime(0.001,c.currentTime+0.25)};o.start();o.stop(c.currentTime+0.5);o.onended=()=>{try{o.disconnect();g.disconnect()}catch{}}}catch(e){}}

// The two navigation handlers in the exported component schedule a
// window.scrollTo 80ms after a slide change. A handle that is not kept lets
// the timer fire into whatever replaced the module when the reader leaves
// inside that window. `later` is setTimeout with the handle kept and cleared
// on unmount, the same contract as useTimers in SystemsModule.jsx.
// `useTimers` lived here, a deferred-call helper whose only remaining caller
// was the one-shot scroll in goNext. That scroll is scrollPageToTop now, so
// the helper had no callers left.
// Custom drag-based gauge, used instead of a native <input type="range">
// everywhere in this module. Drag anywhere on the track, or click, to set a
// single continuous value; it snaps to `step`. An instruction belongs on the
// control itself, so `pulse` breathes a halo around the knob until the first
// touch, which lets a slide drop its separate "drag this" sentence and keep
// the affordance.
function DragGauge({value,onChange,min=0,max=100,step=1,dark,accent,disabled,trackBg,trackBorder,pulse,ariaLabel,valueText}){
  const trackRef=useRef(null)
  const[dragging,setDragging]=useState(false)
  const[touched,setTouched]=useState(false)
  const acc=accent||(dark?"#d4703a":"#c8602a")
  const bg=trackBg||(dark?"#1c1812":"#f2ede4")
  const bdr=trackBorder||(dark?"#3a342c":"#ddd5c8")
  function valAt(clientX){
    const rect=trackRef.current.getBoundingClientRect()
    const t=Math.min(1,Math.max(0,(clientX - rect.left - 13) / Math.max(1, rect.width - 26)))
    const raw=min+t*(max-min)
    const snapped=Math.round(raw/step)*step
    return Math.min(max,Math.max(min,Math.round(snapped*100)/100))
  }
  function down(e){if(disabled)return;e.currentTarget.setPointerCapture(e.pointerId);setDragging(true);setTouched(true);onChange(valAt(e.clientX))}
  function move(e){if(dragging&&!disabled)onChange(valAt(e.clientX))}
  function up(){setDragging(false)}
  const pct=(value-min)/(max-min)*100
  return<div ref={trackRef}
      {...sliderKeys({value, min, max, step: step, onChange: onChange, disabled: disabled})}
      {...sliderAria({value, min, max, label: ariaLabel, valueText, disabled: disabled})} onPointerDown={down} onPointerMove={move} onPointerUp={up}
    style={{position:"relative",height:38,borderRadius:12,touchAction:"none",background:bg,border:`1.5px solid ${bdr}`,cursor:disabled?"default":"pointer",opacity:disabled?0.6:1}}>
    <div style={{position:"absolute",left:0,top:0,bottom:0,width:`calc(${pct}% + ${(13 - pct*26/100).toFixed(2)}px)`,borderRadius:"12px 0 0 12px",background:`${acc}30`}}/>
    {pulse&&!touched&&!disabled&&<motion.div animate={{left:`calc(${pct}% + ${(13 - pct*26/100).toFixed(2)}px)`}} transition={dragging?{duration:0}:{type:"spring",stiffness:420}}
      style={{position:"absolute",top:"50%",width:26,height:26,borderRadius:"50%",boxSizing:"border-box",transform:"translate(-50%,-50%)",pointerEvents:"none"}}>
      <motion.div animate={{scale:[1,2,1],opacity:[0.7,0,0.7]}}
        transition={{duration:1.8,repeat:Infinity,ease:"easeOut"}}
        style={{width:"100%",height:"100%",borderRadius:"50%",border:`2.5px solid ${acc}`}}/>
    </motion.div>}
    <motion.div animate={{left:`calc(${pct}% + ${(13 - pct*26/100).toFixed(2)}px)`}} transition={dragging?{duration:0}:{type:"spring",stiffness:420}}
      style={{position:"absolute",top:"50%",width:26,height:26,borderRadius:"50%",boxSizing:"border-box",background:acc,border:"2.5px solid #fff",boxShadow:"0 3px 10px rgba(0,0,0,0.32)",transform:"translate(-50%,-50%)",pointerEvents:"none"}}/>
  </div>
}

// The standing replacement for a sentence telling the reader which thing to
// touch: two or three words, a moving arrow, one pill.
function DoPill({dark,col,icon="↔",children,center}){
  return<div style={{display:"flex",justifyContent:center?"center":"flex-start"}}>
    <div style={{display:"inline-flex",alignItems:"center",gap:"0.5rem",
      fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
      letterSpacing:"0.08em",textTransform:"uppercase",color:TXT(col, dark),
      background:dark?`${col}22`:`${col}12`,border:`1.5px solid ${col}`,
      borderRadius:20,padding:"0.4rem 1rem"}}>
      <motion.span animate={(icon==="↕"||icon==="↓")?{y:[0,4,0]}:{x:[0,4,0]}}
        transition={{duration:1.5,repeat:Infinity,ease:"easeInOut"}}
        style={{display:"inline-block"}}>{icon}</motion.span>
      {children}
    </div>
  </div>
}

// Every slide here is about one object. Hero puts that object where the eye
// lands first, at 2.2rem, with the live part in its own colour.
// `fit` is for a hero that is an EQUATION rather than a sentence: a sentence
// may wrap, an equation may not, and at a flat 2.3rem the longest of them
// needed 486px against 320 of column. Pass the vw at which it holds one line.
function Hero({dark,children,sub,subCol,fit}){
  const pal=P(dark)
  return<div style={{textAlign:"center",marginBottom:"1rem"}}>
    <div className={fit?"kaus-nowrap-wide":undefined}
      style={{fontFamily:"'Fraunces',serif",
      fontSize:fit?`clamp(1.2rem,${fit}vw,2.3rem)`:"2.3rem",fontWeight:800,
      color:pal.ink,lineHeight:1.24,letterSpacing:"-0.02em"}}>{children}</div>
    {sub&&<div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.4rem",fontWeight:800,
      color:TXT(subCol||pal.ink2, dark),marginTop:"0.32rem"}}>{sub}</div>}
  </div>
}
function LevelBadge({dark,label}){const pal=P(dark);return<div style={{background:dark?"rgba(45,90,78,0.15)":"rgba(45,90,78,0.11)",border:`1.5px solid ${pal.sage}`,borderRadius:12,padding:"0.6rem 1rem",marginBottom:"0.8rem",fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",color:pal.sageT,fontWeight:700,textAlign:"center"}}>{label}</div>}
function Next({dark,onClick,label}){const pal=P(dark);return<motion.button data-kaus-next="" data-hold="" whileHover={{y:-2}} whileTap={{scale:0.97}} onClick={() => { onClick && onClick(); scrollPageToTop() }} style={{width:"100%",padding:"0.9rem",background:pal.warmF,border:"none",borderRadius:12,color:"#fff",fontSize:"1.12rem",fontWeight:700,cursor:"pointer",boxShadow:`0 6px 20px ${pal.warm}44`}}>{label||"Continue →"}</motion.button>}
// Anti-repeat picker for Coach Pi's inline reaction lines. Pass a ref created
// with useRef(-1) local to one call site, so the same line never lands twice
// in a row at that spot. Same helper as QuadraticModule.jsx.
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
// One sentence each, nothing the reader does not need.
const CORRECT_LINES=[
  "Right, and once you can see it the number stops being a surprise.",
  "Three coordinates, one idea, no extra machinery.",
  "Yes, and this is the exact step I refused to believe for about a week.",
  "That’s the geometry talking. The numbers only agreed with it.",
  "Yes. Space stops being frightening the moment you start pointing at things.",
  "Right. You never needed a perfect drawing, only a correct one.",
  "Yes. Nothing in space is harder than this, only longer.",
  "Correct. The third coordinate behaves exactly like the first two, which is the relief of this chapter.",
  "That one. You thought about the object rather than about the drawing of the object.",
  "Yes, and the same reasoning runs in four dimensions, where nobody can draw anything at all.",
  "Got it. A plane needs one fact about direction and one about position, and you used both.",
  "Right. Flat problems are three dimensional problems with one coordinate asleep.",
]
// The same, in Italian.
const CORRECT_LINES_IT=[
  markItalian("Giusto, e una volta che lo vedi il numero smette di essere una sorpresa."),
  markItalian("Tre coordinate, un'idea, nessun macchinario in più."),
  markItalian("Sì, ed è esattamente il passaggio a cui mi sono rifiutato di credere per circa una settimana."),
  markItalian("È la geometria che parla. I numeri si sono solo trovati d'accordo."),
  markItalian("Sì. Lo spazio smette di fare paura nel momento in cui cominci a indicare le cose."),
  markItalian("Giusto. Non ti serviva mai un disegno perfetto, solo uno corretto."),
  markItalian("Sì. Niente nello spazio è più difficile di questo, solo più lungo."),
  markItalian("Corretto. La terza coordinata si comporta esattamente come le prime due, che è il sollievo di questo capitolo."),
  markItalian("Quella. Hai pensato all'oggetto invece che al disegno dell'oggetto."),
  markItalian("Sì, e lo stesso ragionamento funziona in quattro dimensioni, dove nessuno sa disegnare niente."),
  markItalian("Esatto. Un piano ha bisogno di un fatto sulla direzione e di uno sulla posizione, e li hai usati entrambi."),
  markItalian("Giusto. I problemi piatti sono problemi tridimensionali con una coordinata addormentata."),
]
// A SHARED LINE MAY ASK, NEVER DIAGNOSE. This pool is drawn from at random on
// every wrong pick in the module, so no line in it can know which question it
// landed on. Lines that asserted what the reader had just done were therefore
// bluffing on most of the questions they reached, and a line that asserted how
// many options the card held was false wherever a question has fewer. A line
// may ask, or name something worth checking; the sentence that says what
// actually went wrong is the per-question note, written for its own question,
// and it is the only thing allowed to diagnose.
const G3D_WRONG_LINES=[
  "No. Ask what each arrow is actually doing before you combine them. An arrow carries a direction and a length, and those answer different questions.",
  "Not this one. Go back to what the slide showed, because it disagrees with you.",
  "No. The familiar move is the one everybody reaches for first, mine included. Check which one this question actually needs.",
  "No. Every one of these is settled by a short computation rather than by which option looks most like the slide.",
  "Not it. Three dimensions give a sign one more place to hide than two do.",
  "Close. Check that each piece is doing the job you think it is, then read them again before you pick.",
  "No. Is the answer a number, a direction or a point. Those are three different shapes of answer and only one is wanted.",
  "Close. Name the operation you used and say what it hands back. Half the misses here are a right computation answering a different question.",
  "Not that. Check the z coordinate on its own. It is the one that gets left behind.",
  "No. Say what the object is, a point, a line or a plane, before deciding what it does. Space is forgiving if you name things.",
]
// The same, in Italian.
const G3D_WRONG_LINES_IT=[
  markItalian("No. Chiediti che cosa sta facendo davvero ogni freccia prima di combinarle. Una freccia porta una direzione e una lunghezza, e rispondono a domande diverse."),
  markItalian("Non questa. Torna a quello che mostrava la slide, perché non è d'accordo con te."),
  markItalian("No. La mossa familiare è quella a cui tutti ricorrono per prima, io compreso. Controlla quale serve davvero a questa domanda."),
  markItalian("No. Ognuna di queste si decide con un calcolo breve, non guardando quale opzione somiglia di più alla slide."),
  markItalian("Non è questa. Tre dimensioni danno a un segno un posto in più dove nascondersi rispetto a due."),
  markItalian("Quasi. Controlla che ogni pezzo stia facendo il lavoro che pensi, poi rileggili prima di scegliere."),
  markItalian("No. La risposta è un numero, una direzione o un punto? Sono tre forme diverse di risposta e se ne vuole una sola."),
  markItalian("Quasi. Nomina l'operazione che hai usato e di' che cosa restituisce. Metà degli errori qui sono un calcolo giusto che risponde a un'altra domanda."),
  markItalian("Non quella. Controlla la coordinata z da sola. È quella che resta indietro."),
  markItalian("No. Di' che cos'è l'oggetto, un punto, una retta o un piano, prima di decidere che cosa fa. Lo spazio perdona, se dai un nome alle cose."),
]
// A challenge declares what KIND of moment it is: a quick check, a trap, a
// prediction, the last one on this idea. Consecutive questions then do not
// look identical. The companion to this table is `bridge`, a line written for
// one specific question, carrying over from what the slide has just taught.
// There is no generic pool behind it: a challenge either has something worth
// saying at that moment or Pi stays quiet.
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

// The banner every question in this module opens with: an icon, the words for
// this flavour, the per-question topic as a filled pill, and a rule under it
// whose weight also comes from the flavour, so two questions in a row are
// told apart before a word has been read. It marks the moment the slide stops
// explaining and starts asking. `flavour` defaults to "work", so a call site
// that passes none still gets a valid shape.
function ChallengeBanner({col,topic,dark,flavour="work"}){
  const pal=P(dark)
  const c=col||pal.sand
  const FLAV=tr(CHALLENGE_FLAVOURS, CHALLENGE_FLAVOURS_IT)[flavour]||tr(CHALLENGE_FLAVOURS, CHALLENGE_FLAVOURS_IT).work
  return <>
    <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",
      flexWrap:"wrap",gap:"0.5rem",marginBottom:"0.7rem"}}>
      <div style={{display:"flex",alignItems:"center",gap:"0.55rem"}}>
        <span aria-hidden="true" style={{fontSize:"1.12rem",display:"inline-block",
            lineHeight:1,opacity:0.85}}>{FLAV.icon}</span>
        <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:800,
          letterSpacing:"0.1em",textTransform:"uppercase",color:TXT(c, dark)}}>{FLAV.label}</span>
      </div>
      {topic&&<span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,
        letterSpacing:"0.06em",textTransform:"uppercase",color:TXT(dark?"#14110d":"#fff", dark),
        // White on the raw accent measured 3.33:1 on the sand pill. whiteOn
        // walks the FILL down until white clears the bar, which is what the
        // Olympiad copy of this banner already did; in dark mode the label is
        // near-black on the bright accent and the fill is right as it is.
        background:dark?c:whiteOn(c),padding:"0.22rem 0.6rem",borderRadius:20}}>{topic}</span>}
    </div>
    {FLAV.rule==="solid"
      ? <div style={{height:2,width:"100%",borderRadius:2,marginBottom:"0.9rem",
          background:`linear-gradient(90deg, ${c}aa, ${c}00)`}}/>
      : <div style={{height:0,width:"100%",marginBottom:"0.9rem",
          borderTop:`${FLAV.rule==="double"?3:2}px ${FLAV.rule} ${c}`,opacity:0.5}}/>}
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

// `.mcq-explain strong` restyles every <strong> already authored into the
// explanation strings: monospace, and a coloured rule underneath in the
// value's own inline colour rather than a block behind it. A block around a
// number cuts the sentence into pieces and says only that the number is a
// number, while the words either side that give it its meaning are visually
// demoted; an underline leaves the value inside its sentence. A literal
// <style> element is the established pattern here, as in Coach.jsx. The body
// is 1.3rem, because this block is earned by answering and should not be the
// smallest type on the screen, and the header reads "How it follows" because
// Takeaway states the point itself above it.
function ExplainPanel({dark,children}){
  const pal=P(dark)
  return <div className="mcq-explain" style={{marginTop:"0.95rem"}}>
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

// Every interactive element states, in one short line each, what it lets the
// reader change, what to watch while they change it, and what it proves. A
// playground that cannot answer the third one is a toy. Three chips, the
// third carrying the weight.
// `onDark`: this component is dropped onto a slide's own panel, and one of
// those panels is the lamp playground, painted #140e26. The inks here come
// from the theme, and the light theme's ink is near-black, so on that panel
// the chip that carries the point of the control was black type on navy and
// could not be read at all. A chip told where it is standing picks the
// surface's inks instead of the page's.

// The one eyebrow every slide uses, instead of repeating the same inline div:
// a small coloured tick before the words, which reads as "new section" before
// anything has been read, and larger, more widely tracked type.
function SlideEyebrow({dark,color,children}){
  const pal=P(dark)
  const col=color||pal.warm
  return <div className="kaus-eyebrow" style={{display:"flex",alignItems:"center",gap:"0.55rem",marginBottom:"1.3rem"}}>
    <div style={{width:20,height:3,borderRadius:2,background:col,flexShrink:0}}/>
    <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700,
      color:TXT(col, dark),textTransform:"uppercase",letterSpacing:"0.14em"}}>{children}</div>
  </div>
}

// Per-slide narration that never blocks: Pi has one short line about the
// slide's topic and does not speak on mount. It waits for the reader's first
// interaction (pointerdown or scroll), speaks once, then gets out of the way,
// and it never gates the content below it. Same shape as QuadraticModule.jsx.
function SlideIntro({dark,beats}){
  const[open,setOpen]=useState(false)
  const anchorRef=useRef(null)
  // Every visited slide stays MOUNTED, hidden with display:none, so Previous
  // preserves the reader's answers. This intro arms a listener on `window`,
  // which does not care which slide is on screen, and clicking Next is itself
  // a pointerdown: without a guard the slide being left opens ITS intro while
  // hidden, and its Coach speaks with priority, interrupting whatever else
  // is talking. A slide hidden with display:none has no offsetParent; one
  // merely scrolled past still has one. That is the distinction this guard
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
// look like it is already giving the answer away before it has been picked.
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
// `explanation` as one paragraph gives every explanation in the project the
// same shape however different its content. These four pieces are the
// vocabulary an explanation is built from instead: a call site picks the one
// or two that fit ITS idea, which is what keeps each explanation looking like
// itself rather than like a template.
//
//   ExFacts    a row of 2-4 parallel things being contrasted
//   ExSteps    an argument that has to be walked in order
//   ExFormula  the one expression the whole thing reduces to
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

// An accent rail with a dot on each step, not numbered boxes: the order of
// the lines already carries the sequence, and the final line, where the
// answer lands, is the one that carries the weight.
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

function ExFormula({dark,formula,caption,accent}){
  const pal=P(dark)
  const col=accent||pal.sand
  return <motion.div initial={{opacity:0,scale:0.96}} animate={{opacity:1,scale:1}}
    transition={{delay:0.18,type:"spring",stiffness:280,damping:22}}
    style={{marginTop:"0.75rem",borderRadius:12,overflow:"hidden",border:`1.5px solid ${col}59`}}>
    <div style={{background:dark?`${col}20`:`${col}12`,padding:"0.85rem 1rem",textAlign:"center"}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.7rem",fontWeight:800,
        color:TXT(col, dark),lineHeight:1.2,letterSpacing:"0.01em"}}>{formula}</div>
    </div>
    {caption&&<div style={{padding:"0.7rem 1rem",fontSize:"1.3rem",color:pal.ink2,lineHeight:1.6,
      background:dark?"rgba(0,0,0,0.18)":"rgba(255,255,255,0.55)"}}>{caption}</div>}
  </motion.div>
}

// THE WARNING GLYPH USED TO STAND BESIDE THE TEXT, NOT ABOVE IT.
// A 1.3rem emoji plus its 0.7rem gutter is about 31px, and this note is
// usually three or four cards deep by the time it renders, so the body came
// out at 117px on a phone: ten characters a line, which is a column of word
// fragments rather than a paragraph. Three modules already set the mark as an
// absolute bar with the label on its own row; this is that shape, so every
// note in the project now reads the same and the text gets the full width.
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
          {/* The hint payload carries the weight here, not the button: the
              text is set at 1.23rem, it arrives one sentence at a time, and
              anything an author marked with strong gets the monospace and
              coloured underline the explanation panel already uses, so a
              formula inside a hint reads as a formula. None of that requires
              a call site to change. */}
          {/* Pi hands the hint over himself, which turns a two-sentence hint
              into visible moves instead of one grey lump. He is silent here
              on purpose: the text beside him IS the delivery, and a second
              voice reading it over the challenge coach would be two Pis at
              once. */}
          <div className="hint-body kaus-cardx" style={{background:dark?`${col}1c`:`${col}0d`,padding:"1.1rem 1.25rem",
            borderRight: `1.5px solid ${col}`, borderBottom: `1.5px solid ${col}`, borderLeft: `1.5px solid ${col}`,borderTop:"none"}}>
            <style>{`.hint-body strong { font-family:'DM Mono',monospace; font-weight:800; color:color-mix(in srgb, currentColor 26%, var(--emph, #2d5a4e)); }`}</style>
            {/* No digits on the beats. A 0.72rem numeral inside a 22px filled
                disc is too small to read comfortably and too heavy to ignore,
                and it carries no information either, because two or three
                sentences read top to bottom already ARE in order.

                What stands in its place is a thread: a hairline rail with a
                dot on each beat, the same sequence expressed by position
                instead of by notation. The last dot wears a soft ring, so the
                payoff line is marked as the landing point without a word.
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
// ── The slide verdict ────────────────────────────────────────────────────────
// Every question on a slide reports how it went, first try or not, hint
// opened or not, and Pi reads that back at the foot of the slide, so a slide
// does not end the same way whether the reader walked straight through it or
// fought it for twenty minutes.
//
// It is deliberately NOT a score. The slide that had to be come back to gets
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

function MCQInner({given, onHintOpen, q,options,correct,explanation,takeaway,hint,dark,onAnswer,topic=tr("Check the idea", "Controlla l'idea"),flavour="work",bridge,accent,coachTip,
  correctMsgRef:sharedCorrectRef,wrongMsgRef:sharedWrongRef,wrongNote,wrongNotes}){
  const pal=P(dark)
  const col=accent||pal.sand
  const[sel,setSel]=useState(null)
  // Pi's reaction, computed once per pick and reused as both the visible
  // header text and the embedded Coach's `message`.
  const[reaction,setReaction]=useState("")
  // A slide mounting several questions at once passes down ONE shared ref
  // pair, so two sibling questions never independently land on the same
  // reaction line. A single-question slide passes nothing and keeps its own
  // private refs.
  const localCorrectRef=useRef(-1)
  const localWrongRef=useRef(-1)
  const correctMsgRef=sharedCorrectRef||localCorrectRef
  const wrongMsgRef=sharedWrongRef||localWrongRef
  // A call site hands Pi a real `coachTip`, the rule that applies, the trap,
  // what to look at first, and it is rendered under the ask further down.
  // Nothing about the question is withheld from the reader while it speaks.
  const[shuffled]=useState(()=>{const idx=options.map((_,i)=>i);for(let i=idx.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[idx[i],idx[j]]=[idx[j],idx[i]]};return idx})
  const newCorrect=shuffled.indexOf(correct)
  const ok=sel===newCorrect
  {/* The challenge is a self-contained arena rather than more page: its own
      bordered, tinted panel with a soft glow in the slide's colour, the
      question in a card of its own, and the options in a responsive grid
      with a hue per letter instead of a scrolling column of full-width
      buttons. */}
  return <div className="kaus-challenge" style={{position:"relative",overflow:"hidden",borderRadius:20,
    border:`2px solid ${col}4d`,padding:"1.25rem clamp(0.8rem, 3.6vw, 1.35rem) 1.35rem",marginTop:"1.2rem",
    background:dark
      ? `linear-gradient(150deg, ${col}16, rgba(0,0,0,0.18) 62%)`
      : `linear-gradient(150deg, ${col}0f, rgba(255,255,255,0.7) 62%)`,
    boxShadow:dark?`0 10px 34px ${col}22`:`0 10px 30px ${col}1a`}}>
    <div aria-hidden="true" style={{position:"absolute",top:-70,right:-60,width:200,height:200,
      borderRadius:"50%",background:col,opacity:dark?0.14:0.09,filter:"blur(60px)",
      pointerEvents:"none"}}/>
    {/* The hand-over from the lesson, ABOVE the banner: it is about what the
        slide has just finished teaching, not about the question. */}
    <div style={{position:"relative"}}><ChallengeBanner col={col} topic={topic} dark={dark} flavour={flavour}/></div>
    {/* The question, in a card of its own, so it is never mistaken for one
        more paragraph of the lesson. Pi's read of the question lives inside
        that card, in a block of its own, not as a second portrait below. */}
    <div className="kaus-cardx" style={{position:"relative",borderRadius:16,padding:"0.95rem 1.1rem",
      border:`1.5px solid ${col}45`,background:dark?"rgba(0,0,0,0.22)":"rgba(255,255,255,0.72)",
      marginBottom:"1rem"}}>
      <AskBlock lead={(sel!==null)?null:(bridge)} node={q} given={given} col={col} dark={dark}/>
      {/* Pi's read of the question, under the ask. `coachTip` is destructured
          above and rendered here; without this every read written into the
          banks would be written and never seen. */}
      <CoachRead tip={coachTip} answered={sel!==null} dark={dark} col={col} id="g3d-mcq"/>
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
          onClick={()=>{if(ok)return;setSel(i);if(i===newCorrect){playSound("correct");setReaction(randomVariant(tr(CORRECT_LINES, CORRECT_LINES_IT),correctMsgRef));onAnswer(true)}else{playSound("wrong");setReaction(randomVariant(tr(G3D_WRONG_LINES, G3D_WRONG_LINES_IT),wrongMsgRef));onAnswer(false)}}}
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
        border:`2px solid ${ok?"#2D5A4E":"#A32D2D"}`,
        boxShadow:ok?"0 6px 22px rgba(45,90,78,0.18)":"0 6px 22px rgba(163,45,45,0.15)"}}>
      <div style={{marginBottom:"0.7rem"}}><Coach mood={ok?"correct":"wrong"} message={reaction||(ok?tr("That’s it.", "È quella."):tr("Not that one.", "Non quella."))} size={36} showBubble={true} autoSpeak dark={dark}/></div>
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
// Every question goes through here, so the slide it sits on knows how it
// went. The card itself is untouched: this only watches.
function NumQ(props){
  const tally = useSlideTally(props.slide)
  const outer = props.onAnswer
  return <NumQInner {...props} onHintOpen={tally.onHint}
    onAnswer={(ok)=>{ tally.mark(ok); outer && outer(ok) }}/>
}
function NumQInner({given, onHintOpen, q,answer,explanation,takeaway,hint,dark,onAnswer,topic=tr("Put it to work", "Mettila al lavoro"),flavour="work",bridge,accent,coachTip,
  correctMsgRef:sharedCorrectRef,wrongMsgRef:sharedWrongRef}){
  const pal=P(dark)
  const col=accent||pal.sand
  const[val,setVal]=useState("")
  const[res,setRes]=useState(null)
  const[reaction,setReaction]=useState("")
  const localCorrectRef=useRef(-1)
  const localWrongRef=useRef(-1)
  const correctMsgRef=sharedCorrectRef||localCorrectRef
  const wrongMsgRef=sharedWrongRef||localWrongRef
  // A call site hands Pi a real `coachTip`, the rule that applies, the trap,
  // what to look at first, and it is rendered under the ask further down.
  // Nothing about the question is withheld from the reader while it speaks.
  async function check(){if(!val.trim())return;try{const ok2=checkNumeric(val,answer);setRes(ok2);setReaction(ok2?randomVariant(tr(CORRECT_LINES, CORRECT_LINES_IT),correctMsgRef):randomVariant(tr(G3D_WRONG_LINES, G3D_WRONG_LINES_IT),wrongMsgRef));onAnswer?.(ok2)}catch{setRes(false);setReaction(randomVariant(tr(G3D_WRONG_LINES, G3D_WRONG_LINES_IT),wrongMsgRef))}}
  {/* The challenge is a self-contained arena rather than more page: its own
      bordered, tinted panel with a soft glow in the slide's colour, the
      question in a card of its own, and one typed answer with a Check button
      under it. */}
  return <div className="kaus-challenge" style={{position:"relative",overflow:"hidden",borderRadius:20,
    border:`2px solid ${col}4d`,padding:"1.25rem clamp(0.8rem, 3.6vw, 1.35rem) 1.35rem",marginTop:"1.2rem",
    background:dark
      ? `linear-gradient(150deg, ${col}16, rgba(0,0,0,0.18) 62%)`
      : `linear-gradient(150deg, ${col}0f, rgba(255,255,255,0.7) 62%)`,
    boxShadow:dark?`0 10px 34px ${col}22`:`0 10px 30px ${col}1a`}}>
    <div aria-hidden="true" style={{position:"absolute",top:-70,right:-60,width:200,height:200,
      borderRadius:"50%",background:col,opacity:dark?0.14:0.09,filter:"blur(60px)",
      pointerEvents:"none"}}/>
    {/* The hand-over from the lesson, ABOVE the banner. */}
    <div style={{position:"relative"}}><ChallengeBanner col={col} topic={topic} dark={dark} flavour={flavour}/></div>
    {/* The question, in a card of its own, so it is never mistaken for one
        more paragraph of the lesson. Pi's read of the question lives inside
        that card, in a block of its own. */}
    <div className="kaus-cardx" style={{position:"relative",borderRadius:16,padding:"0.95rem 1.1rem",
      border:`1.5px solid ${col}45`,background:dark?"rgba(0,0,0,0.22)":"rgba(255,255,255,0.72)",
      marginBottom:"1rem"}}>
      <AskBlock lead={(res!==null)?null:(bridge)} node={q} given={given} col={col} dark={dark}/>
      {/* Pi's read of the question, under the ask. `coachTip` is destructured
          above and rendered here; without this every read written into the
          banks would be written and never seen. */}
      <CoachRead tip={coachTip} answered={res!==null} dark={dark} col={col} id="g3d-numq"/>
    </div>
    {hint&&<div style={{position:"relative"}}><HintButton hint={hint} dark={dark} accent={col} onOpen={onHintOpen}/></div>}
    <div style={{position:"relative",display:"flex",alignItems:"center",gap:"0.5rem",marginBottom:"0.55rem"}}>
      <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
        letterSpacing:"0.14em",textTransform:"uppercase",color:pal.ink2}}>
        {res===true?tr("Solved", "Risolto"):res===false?tr("Try another", "Provane un'altra"):tr("Type your answer", "Scrivi la tua risposta")}
      </span>
      <span style={{flex:1,height:1,background:pal.bdr}}/>
    </div>
    <div style={{position:"relative",display:"flex",flexWrap:"wrap",gap:"0.6rem"}}>
      <input value={val} onChange={e=>{setVal(e.target.value);setRes(null)}}
        aria-label={tr("Type your answer", "Scrivi la tua risposta")}
        onKeyDown={e=>e.key==="Enter"&&check()}  placeholder={tr("Your answer", "La tua risposta")}
        style={{flex:"1 1 170px",minWidth:0,padding:"0.75rem 1.1rem",borderRadius:12,
          border:`2px solid ${res===true?"#2D5A4E":res===false?"#A32D2D":pal.bdr}`,
          background:pal.card,color:pal.ink,fontSize:"1.2rem",fontFamily:"'DM Mono',monospace",outline:"none"}}/>
      <motion.button whileHover={{scale:1.04,boxShadow:`0 6px 18px ${col}33`}} whileTap={{scale:0.97}}
        onClick={check}
        style={{background:whiteOn(col),border:"none",borderRadius:12,padding:"0.75rem 1.5rem",color:"#fff",
          fontSize:"1.12rem",fontWeight:700,cursor:"pointer"}}>{tr(<>Check</>, <>Verifica</>)}</motion.button>
    </div>
    <AnimatePresence>{res!==null&&<motion.div initial={{opacity:0,y:5}} animate={{opacity:1,y:0}}
      className="kaus-ansx kaus-cardx" style={{position:"relative",marginTop:"1rem",padding:"1.05rem 1.2rem",borderRadius:12,
        background:res?(dark?"rgba(45,90,78,0.15)":"rgba(45,90,78,0.11)"):(dark?"rgba(163,45,45,0.15)":"rgba(163,45,45,0.11)"),
        border:`2px solid ${res?"#2D5A4E":"#A32D2D"}`,
        boxShadow:res?"0 6px 22px rgba(45,90,78,0.18)":"0 6px 22px rgba(163,45,45,0.15)"}}>
      <div style={{marginBottom:"0.7rem"}}><Coach mood={res?"correct":"wrong"} message={reaction||(res?tr("That’s it.", "È quella."):tr("Not that one.", "Non quella."))} size={36} showBubble={true} autoSpeak dark={dark}/></div>
      <Takeaway dark={dark}>{takeaway}</Takeaway>
      <ExplainPanel dark={dark}>{explanation}</ExplainPanel>
    </motion.div>}</AnimatePresence>
  </div>
}

// Takes the theme because the label is type: the hue it is handed is a fill
// colour, and which text colour that becomes depends on the surface.
const sectionLabel=(col,text,dark)=>(
  <div style={{display:"flex",alignItems:"center",gap:"0.6rem",marginBottom:"0.65rem"}}>
    <div style={{width:3,height:18,borderRadius:2,background:col,flexShrink:0}}/>
    <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,color:TXT(col, dark),textTransform:"uppercase",letterSpacing:"0.12em"}}>{text}</div>
  </div>
)

// Tap-to-reveal fact strip: the same content, earned one tap at a time
// rather than set down in front of the reader all at once.
function FactAccordion({dark,pal,label,labelCol,items}){
  // A SET, NOT ONE INDEX. These cards were an exclusive accordion, so
  // opening the next one unmounted the one just read. Rule: nothing on
  // the page disappears once it has been shown.
  //
  // And they START open. Closed by default, the stack was a column of
  // coloured headers over the words "Tap one open", which put real teaching
  // behind a tap for no gain: these are not answers to anything. The header
  // still folds a card away for a reader who wants the list compact.
  const[open,setOpen]=useState(()=>new Set(items.map((_,i)=>i)))
  const toggleOpen=k=>setOpen(p=>{const n=new Set(p); n.has(k)?n.delete(k):n.add(k); return n})
  return<div style={{marginBottom:"0.9rem"}}>
    {sectionLabel(labelCol||pal.sage,label,dark)}
    <div style={{display:"flex",flexDirection:"column",gap:"0.5rem"}}>
      {items.map((it,i)=>{
        const isOpen=open.has(i)
        // A CARD THAT FOLDS IS A BUTTON, AND IT SAID SO NOWHERE. The tap
        // gesture puts a tab stop on this div, so a keyboard reader lands on
        // each card and finds no role, no state and no key that opens it.
        // It is a disclosure: it says which it is, whether it is open, and
        // it answers Enter and Space like anything else that folds.
        return<motion.div key={it.sym} layout onClick={()=>toggleOpen(i)}
          role="button" tabIndex={0} aria-expanded={isOpen}
          onKeyDown={e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();e.stopPropagation();toggleOpen(i)}}}
          whileHover={{scale:isOpen?1:1.008}} whileTap={{scale:0.99}}
          style={{borderRadius:12,overflow:"hidden",cursor:"pointer",
            border:`1.5px solid ${it.col}${isOpen?"70":"2c"}`,
            background:dark?`${it.col}0c`:`${it.col}07`,
            transition:"border-color 0.2s"}}>
          <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:"0.6rem",padding:"0.72rem 1rem"}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",color:TXT(it.col, dark),fontWeight:700,lineHeight:1.4}}>{it.sym}</div>
            <motion.span animate={{rotate:isOpen?180:0}} transition={{duration:0.2}}
              style={{color:TXT(it.col, dark),fontSize:"0.93rem",flexShrink:0}}>▾</motion.span>
          </div>
          <AnimatePresence initial={false}>
            {isOpen&&<motion.div initial={{height:0,opacity:0}} animate={{height:"auto",opacity:1}} exit={{height:0,opacity:0}} transition={{duration:0.22}}>
              <div style={{padding:"0 1rem 0.85rem",fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.7}}>{it.desc}</div>
            </motion.div>}
          </AnimatePresence>
        </motion.div>
      })}
    </div>
    {open.size===0&&<div style={{fontFamily:"'Fraunces',serif",fontSize:"1.12rem",color:pal.ink2,fontStyle:"italic",marginTop:"0.45rem"}}>{tr(<>All folded away. Tap a header to read one again.</>, <>Tutto ripiegato. Tocca un'intestazione per rileggerne una.</>)}</div>}
  </div>
}

// -- S0: module-level intro, concept only, no UI-mechanic instructions yet.
// It fills the gap between the coach-free landing page and G3D_S1's
// playground, so the chapter does not open on a control to drag.
function G3D_S0({next,dark}){
  const pal=P(dark)
  // This module is about space itself, so the intro is told as a pop-up book:
  // a flat paper net lies on the table, then folds itself into a cube. The
  // core concept, x,y,z as one triple naming one point, rides on the cover
  // face. The three faces that fold up around it used to carry 🎮 Video
  // games, 🛰️ GPS & satellites and 🦾 Robot arms, three words each on a
  // 78px square in the middle of a folding animation: unreadable while they
  // move, and unexplained once they stop. They are plain coloured paper now,
  // and the one example worth having is told in sentences underneath, where
  // there is room to say what it actually means.
  const[folded,setFolded]=useState(false)
  const[tabsOut,setTabsOut]=useState(false)
  // THE SLIDE SAID "EVERY IDEA STARTS WITH YOU DRAGGING SOMETHING" AND
  // THEN HAD NOTHING TO DRAG. Seventy nine words, a folding cube that
  // folds itself, a list of the three things the next eight slides cover,
  // and one button that only turned the page. The list is gone, and the
  // claim in the headline, that a point in space takes three numbers, is
  // the reader's to test: x and y are pinned, the height is theirs. At
  // zero the dot sits on the floor and two numbers were enough. Lift it
  // and no pair of numbers on that floor can reach it any more.
  const[hz,setHz]=useState(0)
  useEffect(()=>{
    const t1=setTimeout(()=>setFolded(true),550)
    const t2=setTimeout(()=>setTabsOut(true),1750)
    return()=>{clearTimeout(t1);clearTimeout(t2)}
  },[])

  const S=78, half=S/2
  const FACES=[
    {key:"top",   flat:{x:0,y:-S}, fold:`rotateX(90deg) translateZ(${half}px)`, delay:0.05,
     bg:dark?"rgba(45,90,78,0.22)":"rgba(45,90,78,0.1)", bdr:pal.sage,
     icon:null, label:null},
    {key:"left",  flat:{x:-S,y:0}, fold:`rotateY(-90deg) translateZ(${half}px)`, delay:0.15,
     bg:dark?"rgba(112,80,208,0.2)":"rgba(112,80,208,0.11)", bdr:"#7050d0",
     icon:null, label:null},
    {key:"right", flat:{x:S,y:0},  fold:`rotateY(90deg) translateZ(${half}px)`,  delay:0.25,
     bg:dark?"rgba(200,96,42,0.22)":"rgba(200,96,42,0.1)", bdr:pal.warm,
     icon:null, label:null},
    {key:"front", flat:{x:0,y:0},  fold:`translateZ(${half}px)`, delay:0,
     bg:dark?"linear-gradient(135deg,#241c14,#1a1510)":"linear-gradient(135deg,#fffdf8,#f5ecd8)",
     bdr:pal.sand, icon:null, label:null},
  ]

  return<>
    <SlideIntro dark={dark} beats={[{mood:"exploring",eyebrow:"Coach Pi",text:tr("Keep an eye on that flat paper. It does not stay flat.", "Tieni d'occhio quel foglio piatto. Non resta piatto.")}]}/>

    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}}>
      <SlideEyebrow dark={dark} color={pal.warm}>{tr(<>Two numbers, then three</>, <>Due numeri, poi tre</>)}</SlideEyebrow>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.82rem",fontWeight:800,color:pal.ink,lineHeight:1.22,letterSpacing:"-0.015em",marginBottom:"0.45rem"}}>{tr(<>
        Everything in space is three numbers in a row.<br/>
        <span style={{color:TXT(pal.warm, dark)}}>Everything.</span></>, <>Tutto nello spazio è tre numeri in fila.<br/><span style={{color:TXT(pal.warm, dark)}}>Tutto.</span></>)}
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink2,lineHeight:1.6,marginBottom:"0.4rem"}}>{tr(<>
        That flat page underneath? Give it a second.
      </>, <>Quel foglio piatto lì sotto? Dagli un secondo.</>)}</div>
    </motion.div>

    {/* ── The pop-up: a flat net folding itself into a cube ────────────────── */}
    <div style={{display:"flex",justifyContent:"center",margin:"0.4rem 0 0.5rem",
      perspective:900}}>
      <motion.div initial={{rotateX:62,rotateY:0}} animate={{rotateX:folded?-14:62,rotateY:folded?-30:0}}
        transition={{duration:1.3,ease:[0.34,1.1,0.4,1]}}
        style={{position:"relative",width:S*3,height:S*3,transformStyle:"preserve-3d"}}>
        {FACES.map(f=>(
          <div key={f.key} style={{position:"absolute",left:"50%",top:"50%",
            width:S,height:S,marginLeft:-half,marginTop:-half,
            borderRadius:6,border:`1.5px solid ${f.bdr}`,background:f.bg,
            display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",
            boxShadow:dark?"0 3px 16px rgba(0,0,0,0.45)":"0 3px 14px rgba(0,0,0,0.14)",
            transformStyle:"preserve-3d",
            transform:folded
              ?f.fold
              :`translate(${f.flat.x}px, ${f.flat.y}px)`,
            transition:`transform 1.05s cubic-bezier(0.34,1.1,0.4,1) ${f.delay}s`}}>
            {f.key==="front"
              ?<>
                {/* The three letters carry their axis colours; the commas between
                    them carried none, so the triple read as "x y z" on the dark card. */}
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.5rem",fontWeight:700,letterSpacing:"0.02em",color:pal.ink2}}>
                  <span style={{color:pal.warmT}}>x</span>{","}<span style={{color:pal.sageT}}>y</span>{","}<span style={{color:TXT("#7050d0", dark)}}>z</span>
                </div>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",color:pal.ink2,marginTop:"0.15rem",letterSpacing:"0.03em",textAlign:"center",padding:"0 4px"}}>{tr(<>
                  one point
                </>, <>un punto</>)}</div>
              </>
              :null}
          </div>
        ))}
      </motion.div>
    </div>

    <AnimatePresence>
      {folded&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.9}}
        style={{textAlign:"center",fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
          lineHeight:1.75,marginBottom:"1rem",padding:"0 0.5rem"}}>
        {tr(<><strong style={{color:pal.warmT}}>x</strong>: left/right &nbsp;·&nbsp;
        <strong style={{color:pal.sageT}}>y</strong>: front/back &nbsp;·&nbsp;
        <strong style={{color:TXT("#7050d0", dark)}}>z</strong>: up/down.
        <br/>Three numbers pin down one exact point, anywhere in the room.
      </>, <><strong style={{color:pal.warmT}}>x</strong>: sinistra/destra  · <strong style={{color:pal.sageT}}>y</strong>: avanti/indietro  · <strong style={{color:TXT("#7050d0", dark)}}>z</strong>: su/giù.<br/>Tre numeri fissano un punto esatto, ovunque nella stanza.</>)}</motion.div>}
    </AnimatePresence>

    {/* WHY THE THIRD NUMBER IS NOT A TECHNICALITY. The slide can show that
        a point off the floor needs a z, and the drag below does exactly that,
        but showing it does not make the reader care. One case where the
        third number is the difference between fine and catastrophic does,
        and it takes four sentences. */}
    <AnimatePresence>
      {folded&&<motion.div initial={{opacity:0}} animate={{opacity:1}} transition={{delay:1.1}}
        style={{marginBottom:"1.1rem"}}>
        <p style={{fontSize:"1.3rem",lineHeight:1.68,color:pal.ink,margin:"0 0 0.9rem"}}>{tr(<>
          It is easy to treat that third number as a technicality. It is not. Picture two
          aircraft on a controller&rsquo;s screen, and the two blips are sitting on top of each
          other, same spot on the map, exactly. On flat coordinates that is a collision. <b style={{color:pal.sandT,fontWeight:800}}>In the air it is a completely ordinary Tuesday</b>, because one of them is three thousand feet above the other.
        </>, <>È facile trattare quel terzo numero come un dettaglio tecnico. Non lo è. Immagina due aerei sullo schermo di un controllore, con i due puntini uno sopra l'altro, stesso punto sulla mappa, esattamente. In coordinate piatte è una collisione. <b style={{color:pal.sandT,fontWeight:800}}>In aria è un martedì del tutto normale</b>, perché uno dei due sta mille metri sopra l'altro.</>)}</p>
        <p style={{fontSize:"1.3rem",lineHeight:1.68,color:pal.ink,margin:0}}>{tr(<>
          Same two numbers, two totally different situations, and nothing on the map can tell
          them apart. That is what the third number is for: <b style={{color:pal.sandT,fontWeight:800}}>the world has a direction that a sheet of paper does not</b>, and the moment anything leaves the ground, a pair of
          numbers stops being able to describe where it is.
        </>, <>Stessi due numeri, due situazioni del tutto diverse, e niente sulla mappa riesce a distinguerle. È a questo che serve il terzo numero: <b style={{color:pal.sandT,fontWeight:800}}>il mondo ha una direzione che un foglio di carta non ha</b>, e nel momento in cui qualcosa si stacca da terra, una coppia di numeri non riesce più a dire dove si trova.</>)}</p>
      </motion.div>}
    </AnimatePresence>

    {/* THE BOOKMARK TABS ARE GONE. Three of them, listing distance,
        vectors and planes: the contents page of a chapter the reader had
        not started. Every one of those slides introduces itself when it
        arrives. What stands here instead is the sentence above, put in the
        reader's hand. */}
    {tabsOut && (() => {
      // A plain isometric room. x runs down-right, y down-left, z straight
      // up, and the floor is the flat page the headline keeps calling out.
      // THE Z AXIS AND ITS LABEL WERE BOTH OFF THE TOP OF THE FRAME. With
      // the origin at 62 and the axis 4.5 units long, its tip landed at
      // y = −28 and the letter z at y = −36, so the purple line ran off the
      // edge and the only one of the three axes this slide exists to
      // introduce was the one with no name on it. The frame is taller now
      // and the origin has moved down to match: floor, dot, all three
      // labels and the full height of z are inside it.
      const k = 20, ox = 120, oy = 104
      const px = (x,y) => ox + (x - y) * 0.866 * k
      const py = (x,y,z) => oy + (x + y) * 0.5 * k - z * k
      const PX = 2, PY = 3
      const up = hz > 0
      return (
        <motion.div initial={{opacity:0,y:10}} animate={{opacity:1,y:0}} transition={{delay:0.3}}
          style={{marginBottom:"0.9rem"}}>
          <div style={{textAlign:"center",fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
            fontWeight:700,color:pal.ink,lineHeight:1.4,marginBottom:"0.6rem"}}>{tr(<>
            The floor holds two of the numbers. Take the dot off the floor.
          </>, <>Il pavimento contiene due dei numeri. Stacca il punto dal pavimento.</>)}</div>

          <svg viewBox="0 0 240 220" width="100%" role="img"
            style={{display:"block",maxWidth:330,margin:"0 auto"}}
            aria-label={up
              ? tr(`A flat floor drawn in perspective with a dot hovering ${hz} units above it, joined to its own shadow on the floor by an upright line.`, `Un pavimento piatto disegnato in prospettiva con un punto sospeso ${hz} unità sopra, unito alla propria ombra sul pavimento da una linea verticale.`)
              : tr("A flat floor drawn in perspective with a dot resting on it.", "Un pavimento piatto disegnato in prospettiva con un punto appoggiato sopra.")}>
            {/* the floor, four by four */}
            {[0,1,2,3,4].map(v => (
              <g key={"f"+v}>
                <line x1={px(v,0)} y1={py(v,0,0)} x2={px(v,4)} y2={py(v,4,0)}
                  stroke={pal.bdr} strokeWidth={v===0||v===4?1.6:1}/>
                <line x1={px(0,v)} y1={py(0,v,0)} x2={px(4,v)} y2={py(4,v,0)}
                  stroke={pal.bdr} strokeWidth={v===0||v===4?1.6:1}/>
              </g>
            ))}
            {/* the two axes the floor can hold */}
            <line x1={px(0,0)} y1={py(0,0,0)} x2={px(4.5,0)} y2={py(4.5,0,0)}
              stroke={pal.warm} strokeWidth={2.4} strokeLinecap="round"/>
            <text x={px(4.9,0)} y={py(4.9,0,0)+4} fontSize={12} fontFamily="DM Mono"
              fontWeight={700} fill={TXT(pal.warm, dark)} textAnchor="middle">x</text>
            <line x1={px(0,0)} y1={py(0,0,0)} x2={px(0,4.5)} y2={py(0,4.5,0)}
              stroke={pal.sage} strokeWidth={2.4} strokeLinecap="round"/>
            <text x={px(0,4.9)} y={py(0,4.9,0)+4} fontSize={12} fontFamily="DM Mono"
              fontWeight={700} fill={TXT(pal.sage, dark)} textAnchor="middle">y</text>
            {/* the one it cannot */}
            <line x1={px(0,0)} y1={py(0,0,0)} x2={px(0,0)} y2={py(0,0,4)}
              stroke={"#7050d0"} strokeWidth={2.4} strokeLinecap="round"/>
            <text x={px(0,0)} y={py(0,0,4.45)} fontSize={12} fontFamily="DM Mono"
              fontWeight={700} fill={TXT("#7050d0", dark)} textAnchor="middle">z</text>

            {/* the shadow, the rope, the dot */}
            <circle cx={px(PX,PY)} cy={py(PX,PY,0)} r={4}
              fill={pal.ink2} opacity={0.35}/>
            {up && (
              <line x1={px(PX,PY)} y1={py(PX,PY,0)} x2={px(PX,PY)} y2={py(PX,PY,hz)}
                stroke={"#7050d0"} strokeWidth={2} strokeDasharray="4,3" opacity={0.8}/>
            )}
            {/* `cy` is animated and nothing says where it starts, so on the
                first render framer writes the attribute as the string
                "undefined" and the browser refuses it with
                  <circle> attribute cy: Expected length, "undefined"
                on the console, every time this slide opens. The dot is drawn
                in the right place a frame later, which is why it went
                unnoticed. It is given its real starting value, and framer is
                told not to animate into the first frame. */}
            <motion.circle animate={{ cy: py(PX,PY,hz) }}
              initial={false}
              transition={{ type:"spring", stiffness:220, damping:22 }}
              cx={px(PX,PY)} cy={py(PX,PY,hz)} r={7.5} fill={TXT("#7050d0", dark)}
              stroke={dark ? "#0f0e0c" : "#ffffff"} strokeWidth={2.5}/>
          </svg>

          <div style={{display:"flex",alignItems:"center",gap:"0.7rem",
            maxWidth:330,margin:"0.6rem auto 0"}}>
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:800,
              color:TXT("#7050d0", dark),flexShrink:0}}>z</span>
            <div style={{flex:1}}>
              <DragGauge value={hz} onChange={setHz} min={0} max={4} step={0.5} dark={dark}
                accent={"#7050d0"} pulse
                ariaLabel={tr("how high above the floor the dot sits", "quanto sta in alto il punto sopra il pavimento")}
                valueText={`z = ${hz}`}/>
            </div>
            {/* whiteOn darkens the hue until white type on it clears the
                contrast bar, which is what every other value chip in this
                module sits on. The raw #7050d0 measured 5.6:1, which passes,
                but the chips should not each be their own decision. */}
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:700,
              color:"#fff",background:whiteOn("#7050d0"),minWidth:44,textAlign:"center",
              padding:"0.15rem 0",borderRadius:6}}>{hz}</span>
          </div>

          <div style={{textAlign:"center",fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",
            fontWeight:800,color:pal.ink,marginTop:"0.6rem"}}>
            ( <span style={{color:TXT(pal.warm, dark)}}>2</span>,{" "}
            <span style={{color:TXT(pal.sage, dark)}}>3</span>,{" "}
            <span style={{color:TXT("#7050d0", dark)}}>{hz}</span> )
          </div>

          <motion.div key={up ? "up" : "down"} initial={{opacity:0,y:4}} animate={{opacity:1,y:0}}
            style={{textAlign:"center",fontSize:"1.2rem",color:pal.ink,lineHeight:1.6,
              marginTop:"0.4rem",maxWidth:"46ch",marginLeft:"auto",marginRight:"auto"}}>
            {up
              ? <>{tr(<>The dot has left the paper, and nothing written on that paper can reach it. Only the{" "}
                <b style={{color:TXT("#7050d0", dark)}}>third number</b> says how far up it has gone.</>, <>Il punto ha lasciato il foglio, e niente di scritto su quel foglio può raggiungerlo. Solo il <b style={{color:TXT("#7050d0", dark)}}>terzo numero</b> dice quanto è salito.</>)}</>
              : <>{tr(<>Flat on the floor, two numbers were enough to say where it is.</>, <>Appoggiato sul pavimento, due numeri bastavano per dire dov'è.</>)}</>}
          </motion.div>
        </motion.div>
      )
    })()}

    {/* The closing slogan ("Nothing gets explained at you here. Every idea
        starts with you dragging something.") is gone: the reader has just
        dragged the dot off the floor, and a page that compliments its own
        method directly afterwards is spending the reader's attention on
        itself. */}
    <Next dark={dark} onClick={next} label={tr("Your phone, in three numbers →", "Il tuo telefono, in tre numeri →")}/>
  </>
}

// -- S1: 3D Coordinates
function G3D_S1({next,dark}){
  const figRef = useRef(null), figK = useFigK(figRef)
  const pal=P(dark)
  const[bx,setBx]=useState(4),[by,setBy]=useState(3),[bz,setBz]=useState(3)
  const[why,setWhy]=useState(null)
  const whyTally=useSlideTally()
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",8000)},[])

  const ax=1,ay=1,az=0
  const dx=bx-ax,dy2=by-ay,dz=bz-az
  const dist=Math.sqrt(dx*dx+dy2*dy2+dz*dz)
  // The three squares under the root print from the same exact values d is
  // computed from. Rounding them to whole numbers puts a rounded sum next to
  // an unrounded answer: at B.x=3.5 the square really is 6.25, not 6. A
  // square of a 0.5 step is exact to two decimals, so trimming the trailing
  // zeros is the whole fix and the card can never disagree with the number
  // beside it.
  const sq=v=>Number((v*v).toFixed(2)).toString()
  const mid=[(ax+bx)/2,(ay+by)/2,(az+bz)/2]
  const W=300,H=280
  const iso=(x,y,z)=>[W/2+(x-y)*22,200-(x+y)*10-z*16]
  const O=iso(0,0,0),AxE=iso(4.5,0,0),AyE=iso(0,4.5,0),AzE=iso(0,0,4.5)
  const PA=iso(ax,ay,az),PB=iso(bx,by,bz),PM=iso(mid[0],mid[1],mid[2])
  const floorB=iso(bx,by,0),corner=iso(bx,ay,0)
  // With B at the far right (B.x=5, B.y=1) the Δy and Δz labels reach x=254
  // inside a 300-wide viewBox and are sliced off at the edge, exactly when
  // the reader is watching what those two legs do. Each label flips to the
  // inner side of its own leg as soon as that leg reaches the right-hand
  // third of the picture.
  const dyFlip=(corner[0]+floorB[0])/2>218
  const dzFlip=PB[0]>226
  const gridLines=[]
  for(let i=-2;i<=4;i++){gridLines.push([iso(i,-2,0),iso(i,4,0)]);gridLines.push([iso(-2,i,0),iso(4,i,0)])}

  // This slide's diagram is built entirely from plain <line> and <circle>, so
  // it carries no Arrow helper of its own; S2, S4, S5 and S6 each keep one
  // and use it.

  return<>
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:tr("Everything you already know about measuring distance survives the move into space. Exactly one thing gets added.", "Tutto quello che sai già sul misurare le distanze sopravvive al passaggio nello spazio. Si aggiunge esattamente una cosa.") },
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}}>
      <SlideEyebrow dark={dark} color={pal.warm}>{tr(<>Analytic Geometry · 3D</>, <>Geometria analitica · 3D</>)}</SlideEyebrow>
      <div style={{borderLeft:`5px solid ${pal.warm}`,paddingLeft:"1.2rem",marginBottom:"0.9rem"}}>
        {/* THIS SLIDE OPENED ON THE SLIDE BEFORE IT. Its heading said that
            three numbers pin a point in space, which is the whole of slide
            0, and its hand-off then retold slide 0's two aircraft back to
            the reader. Two pages running at the same hook, and the thing
            this page is actually about, measuring a distance nobody can lay
            a ruler along, was left to a clause at the bottom. The heading
            is the question now, and the list of four industries went with
            the recap: naming GPS, air traffic control, surgical robots and
            game engines in a row tells a reader nothing they did not
            already suspect. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.82rem",fontWeight:800,color:pal.ink,lineHeight:1.22,letterSpacing:"-0.015em",marginBottom:"0.6rem"}}>{tr(<>
          How far apart are two things<br/>
          <span style={{color:TXT(pal.warm, dark)}}>you cannot put a ruler between?</span></>, <>Quanto distano due cose<br/><span style={{color:TXT(pal.warm, dark)}}>tra cui non puoi mettere un righello?</span></>)}
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.9,
          marginTop:"0.7rem"}}>{tr(<>
          Two aircraft, two sets of three numbers, and a controller who has to know whether they
          are about to meet. Nobody is going out there with a tape measure, so the distance has
          to come out of the six numbers and nothing else.
        </>, <>Due aerei, due terne di numeri, e un controllore che deve sapere se stanno per incontrarsi. Nessuno andrà lassù con un metro a nastro, quindi la distanza deve uscire dai sei numeri e da nient'altro.</>)}</div>
        {/* Fifteen lines in one block, with a double break doing the work of
            a paragraph. Two blocks now, so the gap is real. */}
        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.72,marginTop:"0.6rem"}}>
          {/* "SINCE CHAPTER NINE" NAMES A NUMBER THE READER CANNOT CHECK.
              The home page lists the chapters discipline by discipline
              (CHAPTER_ORDER in skillChapters.js), so the ninth chapter a
              reader actually passes is Logarithms, and Analytic Geometry 2D
              is the thirteenth. Everywhere else in the project a chapter is
              referred to by its name, which is true in any order. */}{tr(<>
          On flat ground that is √(Δx²+Δy²), and Analytic Geometry 2D built it out of
          Pythagoras. Add the
          third coordinate and a third square turns up under the root. Where that square comes
          from is the one thing on this slide worth asking about.
        </>, <>Su un terreno piatto è √(Δx²+Δy²), e Geometria analitica 2D l'ha costruita con Pitagora. Aggiungi la terza coordinata e sotto la radice compare un terzo quadrato. Da dove venga quel quadrato è l'unica cosa su cui vale la pena farsi domande in questa slide.</>)}</div>
      </div>
      {/* The distance formula is the object of this slide, so it leads at
          hero size with each squared term already wearing the colour of the
          leg that draws it in the graph, and the live d in purple beside
          it. */}
      <Hero dark={dark} fit={8.7}
        sub={<>d = {dist.toFixed(2)}</>} subCol={"#7050d0"}>
        d = √( <span style={{color:pal.warmT}}>Δx²</span> + <span style={{color:pal.sageT}}>Δy²</span> + <span style={{color:TXT("#7050d0", dark)}}>Δz²</span> )
      </Hero>

      <div style={{borderRadius:12,overflow:"hidden",marginBottom:"0.9rem",border:`1.5px solid ${pal.warm}30`}}>
        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr"}}>
          {/* The arrow and the letter under it are the same axis, so they are
              the same colour. The arrow carried no colour at all, which meant
              it inherited black: readable on cream, invisible on the dark
              card, and it is the half of the pair that says which way the
              axis points. Violet is written as a literal here rather than
              taken from the palette, so it brings its own text colour for
              each surface; the other two go through TXT as usual. */}
          {[{col:pal.warm,sym:"→",label:"x",desc:tr("left/right", "sinistra/destra")},{col:pal.sage,sym:"↙",label:"y",desc:tr("front/back", "avanti/indietro")},{col:"#7050d0",tc:dark?"#a98cf0":"#5a28b8",sym:"↑",label:"z",desc:tr("up/down", "su/giù")}].map(({col,tc,sym,label,desc},i)=>(
            <div key={label} style={{padding:"0.65rem 0.5rem",textAlign:"center",background:dark?`${col}09`:`${col}06`,borderRight:i<2?`1px solid ${col}22`:"none"}}>
              <div style={{fontSize:"1.3rem",marginBottom:"0.1rem",lineHeight:1,color:TXT(tc||TXT(col, dark), dark)}}>{sym}</div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",color:TXT(tc||TXT(col, dark), dark),fontWeight:700,marginBottom:"0.1rem"}}>{label}</div>
              {/* "left/right", "front/back" and "up/down" are the entire
                  meaning of the three letters above them, not a caption on a
                  decorative glyph, so they are set at body size. */}
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.12rem",color:pal.ink2,lineHeight:1.35}}>{desc}</div>
            </div>
          ))}
        </div>
        {/* The squared form of the slide's own hero formula, the version the
            three legs in the picture actually add up to, at 1.18rem rather
            than shrunk under the 2.2rem hero. */}
        <div style={{padding:"0.55rem 1rem",textAlign:"center",background:dark?"rgba(0,0,0,0.14)":"rgba(0,0,0,0.03)",borderTop:`1px solid ${pal.warm}18`}}>
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",fontWeight:800}}>
            <span style={{color:pal.warmT}}>Δx²</span><span style={{color:pal.ink2}}> + </span>
            <span style={{color:pal.sageT}}>Δy²</span><span style={{color:pal.ink2}}> + </span>
            <span style={{color:TXT("#7050d0", dark)}}>Δz²</span><span style={{color:pal.ink2}}> = d²</span>
          </span>
        </div>
      </div>
    </motion.div>

    <div style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",border:`2px solid ${pal.warm}55`,boxShadow:dark?`0 8px 32px ${pal.warm}22`:`0 6px 24px ${pal.warm}12`}}>
      <div style={{background:dark?"linear-gradient(135deg,#1c0a04,#341408)":"linear-gradient(135deg,#7a2800,#c04020)",padding:"0.7rem 1.1rem",display:"flex",justifyContent:"space-between",alignItems:"center"}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",color:"rgba(255,255,255,0.6)"}}>{tr(<>A=(1,1,0) fixed</>, <>A=(1,1,0) fisso</>)}</div>
        <motion.div key={dist.toFixed(2)} initial={{scale:1.2}} animate={{scale:1}} style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",color:"#fff",fontWeight:700}}>d = {dist.toFixed(2)}</motion.div>
      </div>
      <div style={{background:dark?"#0e0c08":"#faf8f4"}}>
        {/* The cards beside the drawing already print d, the midpoint and the
            three squares under the root. What only the drawing has is the
            SHAPE of the journey: three legs at right angles making a
            staircase, and one dashed line cutting the corner. Said that way
            the formula stops being three numbers added and becomes what the
            picture shows it to be, Pythagoras taken twice. */}
        <svg ref={figRef} role="img" aria-label={tr(`A three-dimensional grid drawn in perspective, x running to the right, y back into the picture and z straight up. A sits fixed at 1, 1, 0 and B sits at ${bx}, ${by}, ${bz}. Three coloured legs climb from A to B as a staircase: ${say(dx,1)} along x, then ${say(dy2,1)} along y across the floor, then ${say(dz,1)} straight up. A dashed line cuts the corner from A straight to B, the distance ${dist.toFixed(2)}, with a dot halfway along it marking the midpoint.`, `Una griglia tridimensionale disegnata in prospettiva, con x verso destra, y verso il fondo dell'immagine e z dritta in alto. A sta fisso in 1, 1, 0 e B sta in ${bx}, ${by}, ${bz}. Tre segmenti colorati salgono da A a B come una scala: ${say(dx,1)} lungo x, poi ${say(dy2,1)} lungo y sul pavimento, poi ${say(dz,1)} dritto in su. Una linea tratteggiata taglia l'angolo da A dritta a B, la distanza ${dist.toFixed(2).replace(".", ",")}, con un punto a metà che segna il punto medio.`)}
          viewBox={`0 0 ${W} ${H}`} width="100%" style={{display:"block"}}>
          {gridLines.map(([[x1,y1],[x2,y2]],i)=><line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke="rgba(128,128,128,0.11)" strokeWidth={1}/>)}
          {[[O,AxE,pal.warm,6,4,"x"],[O,AyE,pal.sage,-16,4,"y"],[O,AzE,"#7050d0",5,-5,"z"]].map(([p1,p2,col,dx,dy,l],i)=><g key={i}><line x1={p1[0]} y1={p1[1]} x2={p2[0]} y2={p2[1]} stroke={col} strokeWidth={1.8} opacity={0.35}/><text x={p2[0]+dx} y={p2[1]+dy} fontSize={figPx(12.2, figK, 12)} fontFamily="DM Mono" fill={TXT(col, dark)} fontWeight={700}>{l}</text></g>)}
          <circle cx={O[0]} cy={O[1]} r={5} fill={dark?"rgba(255,255,255,0.4)":"rgba(0,0,0,0.28)"}/>
          {/* Δx leg, orange */}
          <line x1={PA[0]} y1={PA[1]} x2={corner[0]} y2={corner[1]} stroke={pal.warm} strokeWidth={4} strokeLinecap="round" opacity={0.9}/>
          {/* Δy leg, sage */}
          <line x1={corner[0]} y1={corner[1]} x2={floorB[0]} y2={floorB[1]} stroke={pal.sage} strokeWidth={4} strokeLinecap="round" opacity={0.9}/>
          {/* Δz leg, purple */}
          <line x1={floorB[0]} y1={floorB[1]} x2={PB[0]} y2={PB[1]} stroke="#7050d0" strokeWidth={4} strokeLinecap="round" opacity={0.9}/>
          {/* Floor ghost lines */}
          <line x1={PA[0]} y1={PA[1]} x2={floorB[0]} y2={floorB[1]} stroke={dark?"rgba(255,255,255,0.12)":"rgba(0,0,0,0.08)"} strokeWidth={1.5} strokeDasharray="5,3"/>
          <line x1={floorB[0]} y1={floorB[1]} x2={PB[0]} y2={PB[1]} stroke="#7050d0" strokeWidth={1} strokeDasharray="3,3" opacity={0.25}/>
          {/* Distance line */}
          <line x1={PA[0]} y1={PA[1]} x2={PB[0]} y2={PB[1]} stroke={dark?"rgba(255,255,255,0.6)":"rgba(0,0,0,0.45)"} strokeWidth={2} strokeDasharray="8,4"/>
          {/* Midpoint */}
          <circle cx={PM[0]} cy={PM[1]} r={5} fill={dark?"rgba(255,255,255,0.35)":"rgba(0,0,0,0.25)"} stroke={dark?"#0e0c08":"#faf8f4"} strokeWidth={1.5}/>
          {/* Point A */}
          <circle cx={PA[0]} cy={PA[1]} r={11} fill={pal.warm} opacity={0.12}/>
          <circle cx={PA[0]} cy={PA[1]} r={7} fill={pal.warm} stroke={dark?"#0e0c08":"#faf8f4"} strokeWidth={2.5}/>
          <text x={PA[0]-18} y={PA[1]+5} fontSize={15} fontFamily="DM Mono" fill={TXT(pal.warm, dark)} fontWeight={700} textAnchor="end">A</text>
          {/* Point B */}
          <circle cx={PB[0]} cy={PB[1]} r={11} fill="#7050d0" opacity={0.12}/>
          <circle cx={PB[0]} cy={PB[1]} r={7} fill="#7050d0" stroke={dark?"#0e0c08":"#faf8f4"} strokeWidth={2.5}/>
          <text x={PB[0]+14} y={PB[1]+5} fontSize={15} fontFamily="DM Mono" fill="#7050d0" fontWeight={700}>B</text>

          {/* The three leg lengths and the distance go on after the points.
              Written where the legs are drawn, A's own dot was painted over
              the "Δ" of "Δx" and the row read "A ●x=3.0"; each one now
              carries the panel's colour as an outline as well, so the
              dashed ghost lines pass behind them. */}
          <text {...figHalo(dark?"#0e0c08":"#faf8f4")} x={(PA[0]+corner[0])/2+10} y={(PA[1]+corner[1])/2+20} fontSize={15} fontFamily="DM Mono" fill={TXT(pal.warm, dark)} fontWeight={700} textAnchor="middle">Δx={dx.toFixed(1)}</text>
          <text {...figHalo(dark?"#0e0c08":"#faf8f4")} x={(corner[0]+floorB[0])/2+(dyFlip?-18:18)} y={(corner[1]+floorB[1])/2+5} fontSize={15} fontFamily="DM Mono" fill={TXT(pal.sage, dark)} fontWeight={700} textAnchor={dyFlip?"end":"start"}>Δy={dy2.toFixed(1)}</text>
          <text {...figHalo(dark?"#0e0c08":"#faf8f4")} x={PB[0]+(dzFlip?-16:16)} y={(floorB[1]+PB[1])/2+5} fontSize={15} fontFamily="DM Mono" fill="#7050d0" fontWeight={700} textAnchor={dzFlip?"end":"start"}>Δz={dz.toFixed(1)}</text>
          <text {...figHalo(dark?"#0e0c08":"#faf8f4")} x={(PA[0]+PB[0])/2-30} y={(PA[1]+PB[1])/2+4} fontSize={15} fontFamily="DM Mono" fontWeight={700} fill={axisLabel(dark)} textAnchor="end">d</text>
        </svg>
      </div>
      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",borderTop:`1px solid ${pal.warm}22`}}>
        <div style={{padding:"0.5rem 0.9rem",background:dark?"rgba(112,80,208,0.11)":"rgba(112,80,208,0.11)"}}>
          {/* "average of A and B" is the definition of the midpoint, the one
              piece of mathematics in this pair of cards. Both labels go up
              together so the pair stays balanced. */}
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",color:TXT("#7050d0", dark),fontWeight:700,marginBottom:"0.1rem"}}>{tr(<>distance</>, <>distanza</>)}</div>
          <motion.div key={dist.toFixed(2)} initial={{scale:1.12}} animate={{scale:1}} style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",color:TXT("#7050d0", dark),fontWeight:700}}>
            √({sq(dx)}+{sq(dy2)}+{sq(dz)}) = {dist.toFixed(2)}
          </motion.div>
        </div>
        <div style={{padding:"0.5rem 0.9rem",background:dark?`${pal.sage}12`:`${pal.sage}08`,borderLeft:`1px solid ${pal.bdr}`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",color:pal.sageT,fontWeight:700,marginBottom:"0.1rem",lineHeight:1.3}}>{tr(<>midpoint M · average of A and B</>, <>punto medio M · media di A e B</>)}</div>
          <motion.div key={mid.join()} initial={{scale:1.12}} animate={{scale:1}} style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",color:pal.sageT,fontWeight:700}}>
            ({mid[0].toFixed(1)}, {mid[1].toFixed(1)}, {mid[2].toFixed(1)})
          </motion.div>
        </div>
      </div>
      <div style={{padding:"0.65rem 1rem",background:dark?"rgba(0,0,0,0.18)":"rgba(0,0,0,0.04)",borderTop:`1px solid ${pal.warm}18`}}>
        {[{label:"B.x",val:bx,set:setBx,col:pal.warm},{label:"B.y",val:by,set:setBy,col:pal.sage},{label:"B.z",val:bz,set:setBz,col:"#7050d0"}].map(({label,val,set,col})=>(
          <div key={label} style={{display:"flex",gap:"0.55rem",alignItems:"center",marginBottom:"0.35rem"}}>
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",color:TXT(col, dark),fontWeight:700,minWidth:38}}>{label}</span>
            <div style={{flex:1}}><DragGauge value={val} onChange={set} min={1} max={5} step={0.5} dark={dark} accent={col} pulse={label==="B.x"}
                      ariaLabel={label} valueText={`${label} = ${val}`}/></div>
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:700,color:"#fff",background:whiteOn(col),minWidth:42,textAlign:"center",padding:"0.15rem 0",borderRadius:6}}>{val}</span>
          </div>
        ))}
        <div style={{marginTop:"0.5rem"}}>
          <DoPill dark={dark} col={pal.warm}>{tr(<>Move B</>, <>Sposta B</>)}</DoPill>
        </div>
        {/* Three gauges need a line saying what moving them settles. */}
      </div>
    </div>

    {/* ── The intro says the flat formula is applied twice and the picture
        draws three legs, but the middle step, the diagonal across the floor,
        is only a faint dashed ghost with no name. Without it the formula
        looks like a rule with three terms for no reason. Spelled out, the
        third term stops being an extra and becomes the same theorem applied a
        second time, which is also why the pattern keeps going in four
        dimensions and beyond. */}
    <div style={{marginBottom:"0.9rem"}}>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,
        color:pal.ink,lineHeight:1.45,marginBottom:"0.6rem"}}>{tr(<>
        Flat distance squares two gaps. This one squares{" "}
        <span style={{color:pal.warmT}}>three</span>. Call it before you read on:
      </>, <>La distanza piatta eleva al quadrato due scarti. Questa ne eleva <span style={{color:pal.warmT}}>tre</span>. Dillo prima di leggere oltre:</>)}</div>
      {/* Both options stay on the page. They used to unmount the moment one
          was pressed, which took away the sentence the reader had just
          committed to at the exact moment the answer arrived. */}
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(190px, 100%), 1fr))",gap:"0.5rem"}}>
          {[{k:"new",t:tr("The third square is a new rule that only 3D needs", "Il terzo quadrato è una regola nuova che serve solo in 3D")},
            {k:"twice",t:tr("The third square is the same theorem used a second time", "Il terzo quadrato è lo stesso teorema usato una seconda volta")}].map(({k,t})=>(
            <motion.button key={k} whileHover={why?{}:{y:-2,scale:1.02}} whileTap={{scale:0.97}}
              onClick={()=>{if(!why){setWhy(k);whyTally.mark(k==="twice", true)}}}
              style={{padding:"0.75rem 0.85rem",borderRadius:12,cursor:why?"default":"pointer",
                border:`2px solid ${why===k?pal.warm:why&&k==="twice"?pal.sage:pal.warm+(why?"55":"")}`,
                background:why===k?(dark?`${pal.warm}30`:`${pal.warm}1c`):dark?`${pal.warm}20`:`${pal.warm}12`,
                opacity:why&&why!==k&&k!=="twice"?0.5:1,
                color:pal.ink,fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:700,
                lineHeight:1.4,textAlign:"left"}}>
              {why?(k==="twice"?"✓ ":why===k?"✗ ":""):""}{t}</motion.button>
          ))}
        </div>
      {why!==null&&<div style={{marginTop:"0.6rem",fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.65}}>
          {why==="twice"
            ?<>{tr(<>You called it the same theorem twice. Here is the hidden middle step that makes that true.</>, <>L'hai detto lo stesso teorema due volte. Ecco il passaggio nascosto in mezzo che lo rende vero.</>)}</>
            :<>{tr(<>You called it a new rule. It is not: there is a hidden middle step, and it is Pythagoras again.</>, <>L'hai detta una regola nuova. Non lo è: c'è un passaggio nascosto in mezzo, ed è di nuovo Pitagora.</>)}</>}
        </div>}
    </div>

    {why!==null && <div style={{borderRadius:16,overflow:"hidden",marginBottom:"0.95rem",
      border:`2px solid ${pal.warm}`,
      boxShadow:dark?`0 8px 30px ${pal.warm}22`:`0 6px 22px ${pal.warm}18`}}>
      <div style={{padding:"0.8rem 1.1rem",background:dark?`${pal.warm}16`:`${pal.warm}0b`}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
          letterSpacing:"0.12em",textTransform:"uppercase",color:pal.warmT,marginBottom:"0.4rem"}}>{tr(<>
          Why there are three terms and not some other number
        </>, <>Perché ci sono tre termini e non un altro numero</>)}</div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",fontWeight:800,
          color:pal.ink,lineHeight:1.32}}>{tr(<>
          There is a hidden step in the middle, and it is Pythagoras again.
        </>, <>C'è un passaggio nascosto in mezzo, ed è di nuovo Pitagora.</>)}</div>
      </div>
      <div className="kaus-cardx" style={{padding:"0.9rem 1.1rem",background:dark?"rgba(0,0,0,0.16)":"rgba(255,255,255,0.96)"}}>
        <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(215px, 100%), 1fr))",gap:"0.5rem",
          marginBottom:"0.8rem"}}>
          {[
            {col:pal.sage,h:tr("first, across the floor", "prima, sul pavimento"),eq:"f² = Δx² + Δy²",
             b:<>{tr(<>The dashed ghost line in the picture. Ignore height for a moment and you have an ordinary 2D problem.</>, <>La linea fantasma tratteggiata nel disegno. Ignora per un momento l'altezza e hai un normale problema in 2D.</>)}</>},
            {col:"#7050d0",h:tr("then, straight up", "poi, dritto in su"),eq:"d² = f² + Δz²",
             b:<>{tr(<>That floor diagonal and the vertical rise meet at a right angle, so Pythagoras applies a second time.</>, <>Quella diagonale sul pavimento e la salita verticale si incontrano ad angolo retto, quindi Pitagora si applica una seconda volta.</>)}</>},
          ].map(({col,h,eq,b})=>(
            <div key={h} style={{borderRadius:12,padding:"0.75rem 0.9rem",
              border:`2px solid ${col}`,background:dark?`${col}12`:`${col}08`}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
                letterSpacing:"0.06em",textTransform:"uppercase",color:TXT(col, dark),marginBottom:"0.3rem"}}>{h}</div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",fontWeight:800,
                color:TXT(col, dark),marginBottom:"0.3rem"}}>{eq}</div>
              <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.6}}>{b}</div>
            </div>
          ))}
        </div>
        <div style={{textAlign:"center",padding:"0.75rem 0.9rem",borderRadius:12,marginBottom:"0.75rem",
          background:dark?`${pal.warm}14`:`${pal.warm}09`,border:`1.5px solid ${pal.warm}`}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink2,marginBottom:"0.25rem"}}>{tr(<>
            substitute the first into the second
          </>, <>sostituisci la prima nella seconda</>)}</div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",fontWeight:800,
            color:pal.ink,lineHeight:1.35}}>
            d² = <span style={{color:pal.warmT}}>Δx²</span> + <span style={{color:pal.sageT}}>Δy²</span> + <span style={{color:TXT("#7050d0", dark)}}>Δz²</span>
          </div>
        </div>
        <div style={{fontSize:"1.2rem",fontWeight:600,color:pal.ink,lineHeight:1.7}}>{tr(<>
          So the third term is not a rule bolted on for 3D:{" "}
          <strong style={{color:pal.sageT}}>it is the same theorem, used twice</strong>. And it
          never stops. A fourth coordinate adds a fourth square, which is how distance works in
          the thousand-dimensional space a language model lives in.
        </>, <>Quindi il terzo termine non è una regola avvitata sopra per il 3D: <strong style={{color:pal.sageT}}>è lo stesso teorema, usato due volte</strong>. E non si ferma mai. Una quarta coordinata aggiunge un quarto quadrato, ed è così che funziona la distanza nello spazio a mille dimensioni in cui vive un modello linguistico.</>)}</div>
      </div>
    </div>}

    {/* The two points lead as their own line, the asked-for quantity is
        named, and Pi points at the one observation that makes it
        arithmetic-free. */}
    {/* Flavour "work": the slide has just built the formula out of two
        applications of the right-triangle theorem, and this is the first time
        the reader runs it. The bridge carries over that exact argument rather
        than teasing a question the reader has not seen. */}
    {/* The slide closed on a question that asked the reader to run, alone, the move the slide had just finished teaching. The reading ends when the reading is finished; Practice is where it is tested. */}
    {why!==null && <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.11)",border:`1.5px solid ${pal.sage}`,fontSize:"1.3rem",color:pal.ink,lineHeight:1.85}}>
        {tr(<><b style={{color:pal.sageT}}>The midpoint needed no formula.</b> Halfway along the segment
        means halfway along in each direction on its own: average the xs, average the ys, average
        the zs. Everything here works one axis at a time. Distance is the one thing that has to
        mix them.
      </>, <><b style={{color:pal.sageT}}>Il punto medio non aveva bisogno di formule.</b> A metà del segmento vuol dire a metà in ogni direzione per conto suo: fai la media delle x, delle y, delle z. Tutto qui funziona un asse alla volta. La distanza è l'unica cosa che deve mescolarli.</>)}</div>
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label={tr("d=√(Δx²+Δy²+Δz²) · Pythagoras twice · midpoint=average · GPS · robotics", "d=√(Δx²+Δy²+Δz²) · Pitagora due volte · punto medio=media · GPS · robotica")}/>
      <Next dark={dark} onClick={next} label={tr("A move, not a place →", "Una mossa, non un posto →")}/>
    </motion.div>}
  </>
}

// -- S2: Vectors
function G3D_S2({next,dark}){
  const figR2 = useRef(null), figK2 = useFigK(figR2)
  const pal=P(dark)
  const[phase,setPhase]=useState(0)
  const[show3D,setShow3D]=useState(false)
  const[ans,setAns]=useState(null)
  const ok=ans
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",7000)},[])

  // a used to be (3,0): a second component of zero draws nothing, so the
  // first caption had to excuse itself, and the Dy and |a| labels for a leg
  // of no length could only sit on the x axis beside its own name. a=(3,1)
  // is two steps that both exist, and the labels go where the leg is.
  const ax=3,ay=1,bx=1,by=3,sx=ax+bx,sy=ay+by
  const dot=ax*bx+ay*by,magA=Math.sqrt(10),magB=Math.sqrt(10)
  const angle=Math.round(Math.acos(dot/(magA*magB))*180/Math.PI)
  const projX=(dot/(magA*magA))*ax,projY=(dot/(magA*magA))*ay

  const ox=80,oy=170,sc=32
  const px=v=>ox+v*sc,py=v=>oy-v*sc

  function Arrow({x1,y1,x2,y2,col,w,op}){
    const dx=x2-x1,dy=y2-y1,l=Math.sqrt(dx*dx+dy*dy)||1,ux=dx/l,uy=dy/l,s=11
    const lx=x2-ux*s*.65,ly=y2-uy*s*.65
    return<><line x1={x1} y1={y1} x2={lx} y2={ly} stroke={col} strokeWidth={w||3.5} strokeLinecap="round" opacity={op||1}/>
      <polygon points={`${x2},${y2} ${x2-(ux-uy*.42)*s},${y2-(uy+ux*.42)*s} ${x2-(ux+uy*.42)*s},${y2-(uy-ux*.42)*s}`} fill={col} opacity={op||1}/></>
  }

  const W2=300,H2=220
  const isoS=(x,y,z)=>[W2/2+(x-y)*22,190-(x+y)*10-z*18]
  const PO=isoS(0,0,0),PA3=isoS(3,1,0),PB3=isoS(1,3,2),PS3=isoS(4,4,2)

  const stepColors=[pal.warm,pal.sage,pal.sage,"#7050d0"]
  const stepLabels=[tr("1 · Vector a", "1 · Vettore a"),tr("2 · Vector b", "2 · Vettore b"),tr("3 · Tip to tail", "3 · Punta e coda"),tr("4 · Dot product", "4 · Prodotto scalare")]


  // Pi watched this question in silence before. A miss now brings a real
  // hand on the first attempt, because a second blind guess teaches nothing.
  const pi = useCoachCompanion({ dark, wrongThreshold: 1 })

  return<>
    <CoachTakeover {...pi.takeoverProps}/>
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:tr("Four things get built on this one slide, and the fourth is the one every GPU in the world runs.", "In questa sola slide si costruiscono quattro cose, e la quarta è quella che ogni GPU del mondo esegue di continuo.") },
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}}>
      <SlideEyebrow dark={dark} color={pal.sage}>{tr(<>Vectors</>, <>Vettori</>)}</SlideEyebrow>
      <div style={{borderLeft:`5px solid ${pal.sage}`,paddingLeft:"1.2rem",marginBottom:"0.9rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.82rem",fontWeight:800,color:pal.ink,lineHeight:1.22,letterSpacing:"-0.015em",marginBottom:"0.6rem"}}>{tr(<>
          A vector is not a point.<br/>
          <span style={{color:TXT(pal.sage, dark)}}>It’s a move.</span></>, <>Un vettore non è un punto.<br/><span style={{color:TXT(pal.sage, dark)}}>È una mossa.</span></>)}
        </div>
        {/* THE THREAD: a quiet hand-off from the slide before, kept out of the
            paragraph below so neither of them reads as a wall. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.24rem,4vw,1.34rem)",
          fontWeight:500,color:pal.ink,lineHeight:1.6,
          marginTop:"0.75rem",marginBottom:"1rem",
          padding:"0.85rem 1rem",borderRadius:14,
          borderLeft:`5px solid ${pal.sand}`,
          background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>{tr(<>
          A distance squeezes a number out of two points and the points then vanish. Keep the gap and throw the positions away instead.
        </>, <>Una distanza spreme un numero da due punti e poi i punti spariscono. Tieni invece lo scarto e butta via le posizioni.</>)}</div>
        {/* THE SAME DEFINITION WAS BUILT FROM SCRATCH IN TWO CHAPTERS.
            Analytic Geometry 2D has a vectors slide of its own, with this
            same arrow and this same "a direction and a magnitude, not a
            position", and this page opened as though the idea were new, on
            a two-component example at that. One line, so the reader is
            told what is being extended rather than taught it twice. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.9}}>{tr(<>
          Analytic Geometry 2D made this arrow on the flat page. Nothing here contradicts a word
          of it, and that is the useful part: a third number joins the row and every rule you had
          carries over untouched. Watch for the one operation that could not exist in 2D, two
          slides from now.
        </>, <>Geometria analitica 2D ha costruito questa freccia sulla pagina piatta. Qui niente contraddice una sola parola, ed è questa la parte utile: un terzo numero si unisce alla fila e ogni regola che avevi passa intatta. Tieni d'occhio l'unica operazione che in 2D non poteva esistere, tra due slide.</>)}</div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.9}}>
          {/* The example is b, the green arrow in the picture below, so the
              sentence and the arrow are the same object. A vector that
              appears nowhere else on the slide sends the reader hunting
              through two arrows that are nearly it. */}
          {tr(<><strong style={{color:pal.sageT}}>(1, 3)</strong> is not <em>where</em> you are, it is{" "}
          <em>how</em> to get somewhere: one right, three up, starting anywhere. A vector is a
          relationship, not a position, which is why it is the same green arrow wherever you
          begin drawing it.
        </>, <><strong style={{color:pal.sageT}}>(1, 3)</strong> non è <em>dove</em> sei, è <em>come</em> arrivare da qualche parte: uno a destra, tre su, partendo da dove vuoi. Un vettore è una relazione, non una posizione, ed è per questo che è la stessa freccia verde ovunque cominci a disegnarla.</>)}</div>
      </div>
    </motion.div>

    {/* The two operations are cards, each in the colour of the arrow that
        draws it in the graph, and the instruction is a pill, instead of one
        paragraph carrying the definition, the point about relationships, both
        operations and a line of stage directions for the tabs below. */}
    <div style={{display:"flex",flexDirection:"column",gap:"0.45rem",marginBottom:"0.8rem"}}>
      {/* Three questions in this module, here, on the dot-product slide and
          in the closing challenge, require computing a·b from components.
          Both operations state how they are actually computed, permanently on
          screen, before any question asks for it, rather than only inside a
          collapsed accordion and one phase of the player. */}
      {[
        {col:pal.sage,tag:"a + b",eq:"(a₁+b₁, a₂+b₂, a₃+b₃)",
         text:<>{tr(<>chains two moves into one. <b style={{color:pal.sageT}}>Add component by component</b>, and the answer is another vector.</>, <>concatena due mosse in una. <b style={{color:pal.sageT}}>Somma componente per componente</b>, e la risposta è un altro vettore.</>)}</>},
        {col:"#7050d0",tag:"a · b",eq:"a₁b₁ + a₂b₂ + a₃b₃",
         text:<>{tr(<>measures how much two moves agree. <b style={{color:TXT("#7050d0", dark)}}>Multiply matching components and add them up</b>, and the answer is a single number, not a vector.</>, <>misura quanto due mosse sono d'accordo. <b style={{color:TXT("#7050d0", dark)}}>Moltiplica le componenti corrispondenti e sommale</b>, e la risposta è un numero solo, non un vettore.</>)}</>},
      ].map(({col,tag,eq,text})=>(
        <div key={tag} style={{padding:"0.65rem 0.95rem",borderRadius:12,
          background:dark?`${col}12`:`${col}08`,border:`1.5px solid ${col}55`}}>
          <div style={{display:"flex",gap:"0.9rem",alignItems:"baseline",flexWrap:"wrap",
            marginBottom:"0.3rem"}}>
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.4rem",
              fontWeight:800,color:TXT(col, dark),flexShrink:0}}>{tag}</span>
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",
              fontWeight:700,color:TXT(col, dark),opacity:0.92}}>= {eq}</span>
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
            color:pal.ink,lineHeight:1.66}}>{text}</div>
        </div>
      ))}
    </div>

    <div style={{marginBottom:"0.7rem"}}>
      <DoPill dark={dark} col={stepColors[phase]} icon="→">{tr(<>Build it in four</>, <>Costruiscilo in quattro</>)}</DoPill>
    </div>

    <div style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",border:`2px solid ${stepColors[phase]}55`,boxShadow:dark?`0 8px 32px ${stepColors[phase]}22`:`0 6px 24px ${stepColors[phase]}12`,transition:"border-color 0.3s,box-shadow 0.3s"}}>
      {/* FOUR NAMES DO NOT FIT ACROSS A PHONE. Four tabs on a 316px panel
          are 79px each, 72 of it usable, and these names run from 107px
          ("1 · Vector a") to 134 ("4 · Dot product"), so every tab wrapped
          and none of them wrapped the same way: "1 ·" over "Vector a" beside
          "3 · Tip" over "to tail". Shrinking the type cannot buy 60px, and
          the names are what the reader is choosing between, so the row folds
          to two tabs by two instead and keeps every word. The 1px gap on a
          grey ground draws the dividers, which a per-button right border
          cannot do once there are two rows. */}
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(150px,100%),1fr))",
        gap:1,background:"rgba(128,128,128,0.14)"}}>
        {stepLabels.map((lbl,n)=>(
          <motion.button key={n} whileHover={phase===n?{}:{backgroundColor:dark?"rgba(255,255,255,0.08)":"rgba(0,0,0,0.09)"}} whileTap={{scale:0.96}} onClick={()=>{setPhase(n);setShow3D(false)}}
            style={{padding:"0.52rem 0.2rem",border:"none",cursor:"pointer",fontSize:"0.93rem",fontFamily:"'DM Mono',monospace",fontWeight:700,lineHeight:1.3,textAlign:"center",whiteSpace:"nowrap",background:phase===n?whiteOn(stepColors[n]):(dark?"rgba(0,0,0,0.25)":"rgba(0,0,0,0.05)"),color:TXT(phase===n?"#fff":(dark?"rgba(255,255,255,0.72)":pal.ink2), dark),transition:"all 0.18s"}}>{lbl}</motion.button>
        ))}
      </div>

      <div style={{background:dark?"#0c100e":"#f2faf5"}}>
        <AnimatePresence mode="wait">
          <motion.div key={show3D?"3d":"2d"} initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}} transition={{duration:0.22}}>
            {/* Two views of the same pair of vectors, flat and in
                perspective, and a button swaps between them. The point of
                the swap is that nothing about a + b changes when the third
                axis appears, so each view says what it shows and the 3D one
                says it is the same two arrows. */}
            {show3D?<svg ref={figR2} role="img" aria-label={tr("The same two arrows drawn in perspective on a three-dimensional grid, with the x, y and z axes shown. Arrow a leaves the origin and arrow b leaves it too, each broken into its steps along the axes by faint legs, and a third arrow runs from the origin to the far corner of the parallelogram they span, marked a + b. A tag in the corner reads 3D view.", "Le stesse due frecce disegnate in prospettiva su una griglia tridimensionale, con gli assi x, y e z. La freccia a parte dall'origine e anche la freccia b, ognuna scomposta nei suoi passi lungo gli assi da segmenti tenui, e una terza freccia va dall'origine al vertice opposto del parallelogramma che formano, segnata a + b. Un'etichetta nell'angolo dice vista 3D.")}
              viewBox={`0 0 ${W2} 200`} width="100%" style={{display:"block"}}>
              {/* 3D iso view */}
              {Array.from({length:7},(_,i)=>i-1).flatMap(i=>[[isoS(i,-1,0),isoS(i,5,0)],[isoS(-1,i,0),isoS(5,i,0)]]).map(([p1,p2],i)=><line key={i} x1={p1[0]} y1={p1[1]} x2={p2[0]} y2={p2[1]} stroke="rgba(45,90,78,0.11)" strokeWidth={1}/>)}
              {/* These three axis names sit at 13px, the floor for a label
                  that carries meaning, and this is the one view where the
                  third axis is the whole point of looking. */}
              {[[PO,isoS(4.5,0,0),pal.warm,6,4,"x"],[PO,isoS(0,4.5,0),pal.sage,-16,4,"y"],[PO,isoS(0,0,4),"#7050d0",5,-6,"z"]].map(([p1,p2,col,dx,dy,l],i)=><g key={i}><line x1={p1[0]} y1={p1[1]} x2={p2[0]} y2={p2[1]} stroke={col} strokeWidth={1.8} opacity={0.35}/><text x={p2[0]+dx} y={p2[1]+dy} fontSize={15} fontFamily="DM Mono" fill={TXT(col, dark)} fontWeight={700}>{l}</text></g>)}
              <circle cx={PO[0]} cy={PO[1]} r={5} fill={dark?"rgba(255,255,255,0.4)":"rgba(0,0,0,0.28)"}/>
              {/* a = (3,1,0), so its staircase is an x step and a y step, in
                  the colours the other arrow's legs use for the same two
                  axes. Drawn as a single warm segment it would run straight
                  down the arrow and take the y step apart from nothing. */}
              <line x1={PO[0]} y1={PO[1]} x2={isoS(3,0,0)[0]} y2={isoS(3,0,0)[1]} stroke={pal.warm} strokeWidth={2.5} strokeLinecap="round" opacity={0.65}/>
              <line x1={isoS(3,0,0)[0]} y1={isoS(3,0,0)[1]} x2={PA3[0]} y2={PA3[1]} stroke={pal.sage} strokeWidth={2.5} strokeLinecap="round" opacity={0.65}/>
              <Arrow x1={PO[0]} y1={PO[1]} x2={PA3[0]} y2={PA3[1]} col={pal.warm} w={4}/>
              <text x={PA3[0]+12} y={PA3[1]-6} fontSize={14} fontFamily="DM Mono" fill={TXT(pal.warm, dark)} fontWeight={700}>a</text>
              {/* b = (1,3,2), so its staircase is three legs. Drawn as two,
                  the purple segment ran straight from (0,3,0) to b and hid
                  b's x step inside a leg coloured for z, which is the one
                  thing these faint legs exist to take apart. */}
              <line x1={PO[0]} y1={PO[1]} x2={isoS(1,0,0)[0]} y2={isoS(1,0,0)[1]} stroke={pal.warm} strokeWidth={2.5} strokeLinecap="round" opacity={0.65}/>
              <line x1={isoS(1,0,0)[0]} y1={isoS(1,0,0)[1]} x2={isoS(1,3,0)[0]} y2={isoS(1,3,0)[1]} stroke={pal.sage} strokeWidth={2.5} strokeLinecap="round" opacity={0.65}/>
              <line x1={isoS(1,3,0)[0]} y1={isoS(1,3,0)[1]} x2={PB3[0]} y2={PB3[1]} stroke="#7050d0" strokeWidth={2.5} strokeLinecap="round" opacity={0.65}/>
              <Arrow x1={PO[0]} y1={PO[1]} x2={PB3[0]} y2={PB3[1]} col={pal.sage} w={4}/>
              <text x={PB3[0]-20} y={PB3[1]-8} fontSize={14} fontFamily="DM Mono" fill={TXT(pal.sage, dark)} fontWeight={700} textAnchor="end">b</text>
              {/* sum */}
              <polygon points={`${PO[0]},${PO[1]} ${PA3[0]},${PA3[1]} ${PS3[0]},${PS3[1]} ${PB3[0]},${PB3[1]}`} fill="#7050d0" opacity={0.07}/>
              <Arrow x1={PO[0]} y1={PO[1]} x2={PS3[0]} y2={PS3[1]} col="#7050d0" w={4.5}/>
              <text x={PS3[0]} y={PS3[1]-14} fontSize={15} fontFamily="DM Mono" fill="#7050d0" fontWeight={700} textAnchor="middle">a+b</text>
              <rect x={8} y={8} width={62} height={20} rx={5} fill={dark?"rgba(112,80,208,0.2)":"rgba(112,80,208,0.12)"}/>
              <text x={39} y={22} fontSize={figPx(12.2, figK2, 12)} fontFamily="DM Mono" fill="#7050d0" textAnchor="middle" fontWeight={700}>{tr(<>3D view</>, <>vista 3D</>)}</text>
            </svg>:<svg ref={figR2} role="img" aria-label={tr(`A flat numbered grid. ${
                phase===0?`One arrow, a, leaves the origin, and its two steps are marked with dashed legs: ${ax} across and ${ay} up, length about 3.16.`
                :phase===1?`Arrow a is drawn, and a second arrow b leaves the origin as well, with its own dashed legs marked ${bx} across and ${by} up, length about 3.16.`
                :phase===2?`Arrows a and b are drawn from the origin, and a copy of b is laid starting at the tip of a, so the two run nose to tail. Its far end sits at ${sx}, ${sy}, with nothing yet drawn from the origin to it.`
                :`Arrows a and b leave the origin side by side, with the angle between them marked.`}`, `Una griglia piatta numerata. ${phase===0?`Una freccia, a, parte dall'origine, e i suoi due passi sono segnati con segmenti tratteggiati: ${ax} di lato e ${ay} in su, lunghezza circa 3,16.`
                :phase===1?`La freccia a è disegnata, e una seconda freccia b parte anche lei dall'origine, con i suoi segmenti tratteggiati segnati ${bx} di lato e ${by} in su, lunghezza circa 3,16.`
                :phase===2?`Le frecce a e b sono disegnate dall'origine, e una copia di b è messa a partire dalla punta di a, così le due vanno punta contro coda. Il suo estremo sta in ${sx}, ${sy}, senza ancora niente disegnato dall'origine fino a lì.`
                :`Le frecce a e b partono dall'origine una accanto all'altra, con l'angolo tra loro segnato.`}`)}
              viewBox={`0 0 300 ${H2}`} width="100%" style={{display:"block"}}>
              {[-1,1,2,3,4,5].map(v=>[<line key={`h${v}`} x1={12} y1={py(v)} x2={290} y2={py(v)} stroke="rgba(45,90,78,0.11)" strokeWidth={1}/>,<line key={`v${v}`} x1={px(v)} y1={8} x2={px(v)} y2={H2-8} stroke="rgba(45,90,78,0.11)" strokeWidth={1}/>])}
              <line x1={10} y1={oy} x2={290} y2={oy} stroke="rgba(45,90,78,0.18)" strokeWidth={1.5}/>
              <line x1={ox} y1={8} x2={ox} y2={H2-8} stroke="rgba(45,90,78,0.18)" strokeWidth={1.5}/>
              <text x={285} y={oy-6} fontSize={figPx(12.2, figK2, 12)} fontFamily="DM Mono" fill={TXT(pal.sage, dark)} textAnchor="end">x</text>
              <text x={ox+5} y={16} fontSize={figPx(12.2, figK2, 12)} fontFamily="DM Mono" fill={TXT(pal.sage, dark)}>y</text>
              <circle cx={ox} cy={oy} r={5} fill={dark?"rgba(255,255,255,0.42)":"rgba(0,0,0,0.28)"}/>
              {/* Phase 0+: a. The arrow's own name used to sit up and left of
                  its midpoint, which was empty air while a lay flat along the
                  axis. With a tilted that spot belongs to the angle wedge and
                  its reading, so the name goes under the arrowhead. */}
              {phase>=0&&<>{phase===0&&<><line x1={ox} y1={oy} x2={px(ax)} y2={oy} stroke={pal.warm} strokeWidth={2} strokeDasharray="4,3" opacity={0.5}/><line x1={px(ax)} y1={oy} x2={px(ax)} y2={py(ay)} stroke={pal.warm} strokeWidth={2} strokeDasharray="4,3" opacity={0.5}/><text {...G2(dark)} x={(ox+px(ax))/2} y={oy+20} fontSize={figPx(12.2, figK2, 12)} fontFamily="DM Mono" fill={TXT(pal.warm, dark)} fontWeight={700} textAnchor="middle">Δx=3</text><text {...G2(dark)} x={px(ax)+13} y={(oy+py(ay))/2+4} fontSize={figPx(12.2, figK2, 12)} fontFamily="DM Mono" fill={TXT(pal.warm, dark)} fontWeight={700}>Δy=1</text><text {...G2(dark)} x={px(ax)+13} y={py(ay)-10} fontSize={figPx(12.2, figK2, 13)} fontFamily="DM Mono" fill={TXT(pal.warm, dark)} opacity={0.8}>|a|≈3.16</text></>}
              <Arrow x1={ox} y1={oy} x2={px(ax)} y2={py(ay)} col={pal.warm} w={4}/>
              <text x={px(ax)-8} y={py(ay)+22} fontSize={figPx(12.2, figK2, 16)} fontFamily="DM Mono" fill={TXT(pal.warm, dark)} fontWeight={700} textAnchor="end">a</text></>}
              {/* Phase 1+: b */}
              {phase>=1&&<>{phase===1&&<><line x1={ox} y1={oy} x2={px(bx)} y2={oy} stroke={pal.sage} strokeWidth={2} strokeDasharray="4,3" opacity={0.5}/><line x1={px(bx)} y1={oy} x2={px(bx)} y2={py(by)} stroke={pal.sage} strokeWidth={2} strokeDasharray="4,3" opacity={0.5}/><text x={(ox+px(bx))/2} y={oy+20} fontSize={figPx(12.2, figK2, 12)} fontFamily="DM Mono" fill={TXT(pal.sage, dark)} fontWeight={700} textAnchor="middle">Δx=1</text>
              {(()=>{const dax=px(bx)-ox,day=py(by)-oy,dl=Math.sqrt(dax*dax+day*day)||1,px2=-day/dl,py2=dax/dl;return<text x={(ox+px(bx))/2+px2*26} y={(oy+py(by))/2+py2*26} fontSize={figPx(12.2, figK2, 12)} fontFamily="DM Mono" fill={TXT(pal.sage, dark)} fontWeight={700} textAnchor="middle">Δy=3</text>})()}
              <text x={px(bx)+10} y={py(by)-10} fontSize={figPx(12.2, figK2, 13)} fontFamily="DM Mono" fill={TXT(pal.sage, dark)} opacity={0.8}>|b|≈3.16</text></>}
              <Arrow x1={ox} y1={oy} x2={px(bx)} y2={py(by)} col={pal.sage} w={4}/>
              <text x={px(bx)+10} y={py(by)+4} fontSize={figPx(12.2, figK2, 16)} fontFamily="DM Mono" fill={TXT(pal.sage, dark)} fontWeight={700}>b</text></>}
              {/* Phase 2: tip-to-tail */}
              {phase>=2&&<><circle cx={px(ax)} cy={py(ay)} r={8} fill={pal.warm} stroke={dark?"#0c100e":"#f2faf5"} strokeWidth={2.5}/>
              <rect x={px(ax)-82} y={py(ay)-30} width={74} height={22} rx={5} fill={dark?"rgba(200,96,42,0.22)":"rgba(200,96,42,0.14)"}/>
              <text x={px(ax)-45} y={py(ay)-14} fontSize={figPx(12.2, figK2, 12)} fontFamily="DM Mono" fill={TXT(pal.warm, dark)} textAnchor="middle" fontWeight={700}>{tr(<>tip of a</>, <>punta di a</>)}</text>
              <Arrow x1={px(ax)} y1={py(ay)} x2={px(sx)} y2={py(sy)} col={pal.sage} w={3.5} op={0.9}/>
              <text x={(px(ax)+px(sx))/2-14} y={(py(ay)+py(sy))/2-14} fontSize={figPx(12.2, figK2, 14)} fontFamily="DM Mono" fill={TXT(pal.sage, dark)} fontWeight={700} textAnchor="end">b</text></>}
              {/* Phase 3: sum + angle + projection */}
              {phase>=3&&<><polygon points={`${ox},${oy} ${px(ax)},${py(ay)} ${px(sx)},${py(sy)} ${px(bx)},${py(by)}`} fill="#7050d0" opacity={0.07}/>
              <line x1={px(bx)} y1={py(by)} x2={px(sx)} y2={py(sy)} stroke={pal.warm} strokeWidth={1.5} strokeDasharray="5,3" opacity={0.3}/>
              <line x1={px(ax)} y1={py(ay)} x2={px(sx)} y2={py(sy)} stroke={pal.sage} strokeWidth={1.5} strokeDasharray="5,3" opacity={0.3}/>
              <Arrow x1={ox} y1={oy} x2={px(sx)} y2={py(sy)} col="#7050d0" w={4.5}/>
              <text x={px(sx)} y={py(sy)-18} fontSize={figPx(12.2, figK2, 13)} fontFamily="DM Mono" fill="#7050d0" fontWeight={700} textAnchor="middle">a+b=({sx},{sy})</text>
              {(()=>{const a1=Math.atan2(ay,ax),a2=Math.atan2(by,bx),r=40,pts=Array.from({length:22},(_,i)=>{const a=a1+(a2-a1)*i/21;return`${(ox+r*Math.cos(a)).toFixed(1)},${(oy-r*Math.sin(a)).toFixed(1)}`}).join(" "),mid=(a1+a2)/2;return<><polyline points={pts} fill="none" stroke={dark?"rgba(255,255,255,0.5)":"rgba(0,0,0,0.35)"} strokeWidth={1.8}/><text x={ox+(r+14)*Math.cos(mid)} y={oy-(r+14)*Math.sin(mid)+4} fontSize={figPx(12.2, figK2, 12)} fontFamily="DM Mono" fontWeight={700} fill={dark?"rgba(255,255,255,0.65)":"rgba(0,0,0,0.5)"} textAnchor="middle">{angle}°</text></>})()}
              <line x1={px(bx)} y1={py(by)} x2={px(projX)} y2={py(projY)} stroke={dark?"rgba(255,255,255,0.28)":"rgba(0,0,0,0.18)"} strokeWidth={1.5} strokeDasharray="4,3"/>
              <circle cx={px(projX)} cy={py(projY)} r={4} fill={dark?"rgba(255,255,255,0.45)":"rgba(0,0,0,0.32)"}/>
              <rect x={8} y={H2-50} width={120} height={42} rx={8} fill={dark?"rgba(45,90,78,0.22)":"rgba(45,90,78,0.12)"} stroke={pal.sage} strokeWidth={1.5}/>
              <text x={68} y={H2-30} fontSize={figPx(12.2, figK2, 14)} fontFamily="DM Mono" fill={TXT(pal.sage, dark)} textAnchor="middle" fontWeight={700}>a · b = {dot}</text>
              <text x={68} y={H2-13} fontSize={figPx(12.2, figK2, 13)} fontFamily="DM Mono" fill={TXT(pal.sage, dark)} textAnchor="middle" opacity={0.85}>{tr(<>θ = {angle}° (acute)</>, <>θ = {angle}° (acuto)</>)}</text></>}
              <rect x={8} y={8} width={58} height={20} rx={5} fill={dark?"rgba(45,90,78,0.2)":"rgba(45,90,78,0.12)"}/>
              <text x={37} y={22} fontSize={figPx(12.2, figK2, 12)} fontFamily="DM Mono" fill={TXT(pal.sage, dark)} fontWeight={700} textAnchor="middle">{tr(<>2D view</>, <>vista 2D</>)}</text>
            </svg>}
          </motion.div>
        </AnimatePresence>
      </div>

      <div style={{padding:"0.75rem 1.1rem",minHeight:90,background:dark?"rgba(0,0,0,0.2)":"rgba(0,0,0,0.04)",borderTop:`1px solid ${stepColors[phase]}25`}}>
        {/* The phase-3 readout is driven from sx/sy and dot, so it can never
            disagree with the a+b=({sx},{sy}) label on the arrow in the SVG
            above it. With a=(3,1) and b=(1,3) the sum is (4,4). */}
        {/* Each of the five headline strips below is at body size, not under
            it. They are not captions: they carry the step's claim, and the
            last one carries the three live results this four-step build
            exists to produce (a+b, a·b and θ). */}
        {/* The four captions STACK. They used to swap, so the reader could
            never see what a was while reading what a·b came to, and the
            build did not accumulate into anything. The figure above can
            only draw one state at a time, but the reasoning does not have
            to vanish with it: every step reached stays on the page, and the
            one the picture is showing is the one with the rail. */}
        <div style={{display:"flex",flexDirection:"column",gap:"0.6rem"}}>
          {[
            {k:0,col:pal.warm,colT:pal.warmT,head:"a=(3,1) · Δx=3, Δy=1",
             body:<>{tr(<>One arrow, two independent steps: 3 right, 1 up. The dashed legs are those two steps drawn separately, and the arrow is where they land you. Length |a|=√(3²+1²)=√10≈3.16.</>, <>Una freccia, due passi indipendenti: 3 a destra, 1 in su. I segmenti tratteggiati sono quei due passi disegnati separati, e la freccia mostra dove ti portano. Lunghezza |a|=√(3²+1²)=√10≈3,16.</>)}</>},
            {k:1,col:pal.sage,colT:pal.sageT,head:tr("b=(1,3) · mainly upward", "b=(1,3) · soprattutto verso l'alto"),
             body:<>{tr(<>Same length as a, √10 again, and a completely different direction: b goes mostly up, so Δy dominates where a’s Δx did. The angle between them: {angle}°.</>, <>Stessa lunghezza di a, di nuovo √10, e una direzione del tutto diversa: b va soprattutto in su, quindi domina Δy dove in a dominava Δx. L'angolo tra loro: {angle}°.</>)}</>},
            {k:2,col:pal.sage,colT:pal.sageT,head:tr("tip to tail: place b’s tail at a’s tip", "punta e coda: metti la coda di b sulla punta di a"),
             body:<>{tr(<>Walk a, then keep going along b. Where you stop is a+b. Swap the order and you land in the same place: a+b = b+a.</>, <>Percorri a, poi continua lungo b. Dove ti fermi è a+b. Scambia l'ordine e arrivi nello stesso posto: a+b = b+a.</>)}</>},
            {k:3,col:"#7050d0",colT:TXT("#7050d0", dark),head:`a+b=(${sx},${sy}) · a·b=${dot} · θ=${angle}°`,
             body:<>{tr(<>The purple arrow is the diagonal of the parallelogram. a·b=(3)(1)+(1)(3)=<strong>6</strong>, and positive means the angle is acute. The dashed drop is b’s shadow on a.</>, <>La freccia viola è la diagonale del parallelogramma. a·b=(3)(1)+(1)(3)=<strong>6</strong>, e positivo vuol dire che l'angolo è acuto. La caduta tratteggiata è l'ombra di b su a.</>)}</>},
          ].filter(s=>s.k<=phase).map(s=>(
            <motion.div key={s.k} initial={{opacity:0,y:5}} animate={{opacity:1,y:0}} transition={{duration:0.22}}
              style={{borderLeft:`3px solid ${s.k===phase&&!show3D?s.col:`${s.col}33`}`,paddingLeft:"0.75rem",
                opacity:s.k===phase||show3D?1:0.85}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",color:s.colT,fontWeight:700,marginBottom:"0.25rem"}}>{s.head}</div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.7}}>{s.body}</div>
            </motion.div>
          ))}
          {show3D&&<motion.div initial={{opacity:0,y:5}} animate={{opacity:1,y:0}} transition={{duration:0.22}}
            style={{borderLeft:`3px solid ${"#7050d0"}`,paddingLeft:"0.75rem"}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",color:TXT("#7050d0", dark),fontWeight:700,marginBottom:"0.25rem"}}>{tr(<>same vectors, now in 3D</>, <>gli stessi vettori, ora in 3D</>)}</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.7}}>{tr(<>a=(3,1,<strong style={{color:TXT("#7050d0", dark)}}>0</strong>) lies on the floor. b=(1,3,<strong style={{color:TXT("#7050d0", dark)}}>2</strong>) climbs. Add each component and a+b=(4,4,2). The dot product does not flinch either: a·b=(3)(1)+(1)(3)+(0)(2)=6.</>, <>a=(3,1,<strong style={{color:TXT("#7050d0", dark)}}>0</strong>) sta sul pavimento. b=(1,3,<strong style={{color:TXT("#7050d0", dark)}}>2</strong>) sale. Somma ogni componente e a+b=(4,4,2). Neanche il prodotto scalare batte ciglio: a·b=(3)(1)+(1)(3)+(0)(2)=6.</>)}</div>
          </motion.div>}
          {phase>=3&&<div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.sageT,fontWeight:600,lineHeight:1.7}}>{tr(<>
            In 3D you add a third component. Nothing else changes.
          </>, <>In 3D aggiungi una terza componente. Non cambia nient'altro.</>)}</div>}
        </div>
      </div>

      <div style={{display:"flex",gap:"0.5rem",padding:"0.5rem 1rem",background:dark?"rgba(0,0,0,0.18)":"rgba(0,0,0,0.04)",borderTop:"1px solid rgba(128,128,128,0.1)"}}>
        {!show3D&&<>
          <motion.button whileHover={{x:-2}} whileTap={{scale:0.97}} onClick={()=>setPhase(p=>Math.max(0,p-1))} disabled={phase===0}
            style={{padding:"0.38rem 0.9rem",border:`1.5px solid ${pal.sage}55`,borderRadius:6,background:"none",cursor:phase===0?"default":"pointer",color:phase===0?quietText(dark):TXT(pal.sageT, dark),fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700}}>{tr(<>← back</>, <>← indietro</>)}</motion.button>
          {phase<3?<motion.button
            whileHover={{scale:1.03,y:-2}}
            whileTap={{scale:0.96}}
            onClick={()=>setPhase(p=>p+1)}
            style={{flex:1,padding:"0.52rem",border:"none",borderRadius:12,
              background:`linear-gradient(135deg,${stepColors[Math.min(phase+1,3)]},${stepColors[Math.min(phase+1,3)]}dd)`,
              cursor:"pointer",color:"#fff",fontFamily:"'DM Mono',monospace",
              fontSize:"0.93rem",fontWeight:700,letterSpacing:"0.02em",
              boxShadow:`0 4px 14px ${stepColors[Math.min(phase+1,3)]}44`,
              transition:"box-shadow 0.2s"}}>
            {phase===0?"add b →":phase===1?tr("tip-to-tail →", "punta e coda →"):tr("show sum & dot →", "mostra somma e prodotto →")}</motion.button>
          :<motion.button whileHover={{scale:1.02}} whileTap={{scale:0.97}} onClick={()=>setShow3D(true)}
            style={{flex:1,padding:"0.38rem",border:"none",borderRadius:6,background:"linear-gradient(135deg,#4030a0,#7050d0)",cursor:"pointer",color:"#fff",fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,boxShadow:"0 4px 14px rgba(112,80,208,0.4)"}}>{tr(<>✦ now see it in 3D →</>, <>✦ ora guardalo in 3D →</>)}</motion.button>}
        </>}
        {show3D&&<><motion.button whileHover={{x:-2}} whileTap={{scale:0.97}} onClick={()=>setShow3D(false)}
          style={{padding:"0.38rem 0.9rem",border:"1.5px solid rgba(112,80,208,0.4)",borderRadius:6,background:"none",cursor:"pointer",color:TXT("#7050d0", dark),fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700}}>{tr(<>← back to 2D</>, <>← torna al 2D</>)}</motion.button>
        <div style={{flex:1,display:"flex",alignItems:"center",paddingLeft:"0.5rem",fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink2,fontStyle:"italic"}}>{tr(<>same logic · one extra component</>, <>stessa logica · una componente in più</>)}</div></>}
      </div>
      {/* Four tabs and a 3D switch need a line saying what walking through
          them establishes. */}
      <div style={{padding:"0.15rem 1.1rem 0.8rem",background:dark?"rgba(0,0,0,0.18)":"rgba(0,0,0,0.04)"}}>
      </div>
    </div>

    {/* The first two cards here used to repeat the two operation cards at the
        top of the slide, formula and all: same rule, same sentence about what
        comes back. They keep only what those cards do not already say, so
        this is where the slide goes further rather than where it starts
        again. The cross product is new here either way. The a·b entry also
        named GPU lighting and similarity search, which are the first two
        application cards of the closing slide, and the a×b entry derived the
        parallelogram area that the cross-product slide is built to derive.
        Each operation says here what it hands back, and nothing more. */}
    {/* FIVE, NOT THREE. The chapter went on to use two more operations it
        had never shown: t·d carries the whole of the line slide, and a − b
        is the third side of the triangle the law of cosines is applied to.
        A reader who has been given add, dot and cross has no rule for
        either, and both are one line. */}
    <FactAccordion dark={dark} pal={pal} label={tr("The operations", "Le operazioni")} labelCol={pal.sage} items={[
      {col:pal.warm,sym:"a + b",desc:tr("One slot at a time, and the slots never mix, which is why the rule reads the same in two dimensions or in two hundred.", "Un posto alla volta, e i posti non si mescolano mai, ed è per questo che la regola si legge uguale in due dimensioni come in duecento.")},
      {col:pal.warm,sym:"a − b",desc:tr("Slot by slot again, and on the picture it is the move from the tip of b to the tip of a: put them tail to tail and a − b is the arrow closing the triangle.", "Di nuovo posto per posto, e sul disegno è la mossa dalla punta di b alla punta di a: mettile coda contro coda e a − b è la freccia che chiude il triangolo.")},
      {col:pal.sand,sym:"t·a = (t·a₁, t·a₂, t·a₃)",desc:tr("A plain number times a vector stretches it and leaves its direction alone. 2·a is twice as long the same way, and −1·a is the same length backwards.", "Un semplice numero per un vettore lo allunga e lascia stare la sua direzione. 2·a è lungo il doppio nello stesso verso, e −1·a è della stessa lunghezza all'indietro.")},
      {col:pal.sage,sym:"a · b",desc:tr("The one number it hands back is about the angle. Zero means square on, as long as neither arrow has collapsed to a point.", "L'unico numero che restituisce riguarda l'angolo. Zero vuol dire ad angolo retto, purché nessuna delle due frecce si sia ridotta a un punto.")},
      {col:"#7050d0",sym:"a × b = (a₂b₃−a₃b₂, a₃b₁−a₁b₃, a₁b₂−a₂b₁)",desc:tr("Hands back a whole new vector instead, perpendicular to both of them, and the only one of the three operations that two dimensions have no room for.", "Restituisce invece un vettore del tutto nuovo, perpendicolare a entrambi, ed è l'unica delle tre operazioni per cui due dimensioni non hanno spazio.")},
    ]}/>

    {/* The two vectors lead instead of carrying no weight inside a fragment,
        and the question names what it is really testing. */}
    {/* The bridge counts the component form that is on screen two cards up,
        a₁b₁ + a₂b₂ + a₃b₃: three products and two additions, which is the
        count the takeaway gives as well. Four and three counted no form on
        this slide. */}
    {/* Flavour "trap": "unit vectors always dot to 1" is a genuinely attractive
        wrong answer, not a filler option. */}
    {/* The coach tip was the bridge again in fewer words, down to counting
        the same form and asking for the same thing first. It takes the job
        the bridge leaves open instead: every option here names a reason, so
        the number has to exist before one of them can be picked. */}
    <MCQ dark={dark}
      topic={tr("Dot product from components", "Prodotto scalare dalle componenti")}
      flavour="trap"
      accent={pal.sage}
      coachTip={tr("Every option names a reason, so work the number out first and then go looking for the line that matches it.", "Ogni opzione nomina una ragione, quindi calcola prima il numero e poi vai a cercare la riga che gli corrisponde.")}
      q={<>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.2rem,6.3vw,1.85rem)",fontWeight:800,
          color:pal.sageT,lineHeight:1.25,marginBottom:"0.5rem"}}>a = (1, 0, 0)&nbsp;&nbsp;&nbsp;b = (0, 1, 0)</div>
        {/* The two chips used to read "a is the x axis" and "b is the y
            axis", which hands over the correct option, "0 : perpendicular",
            to anybody who knows the axes meet at a right angle. The point of
            the question is to run the component form instead. */}
        <div style={{fontSize:"1.3rem",fontWeight:700,color:pal.ink,lineHeight:1.5}}>{tr(<>
          What is <b style={{color:pal.sageT}}>a · b</b>?
        </>, <>Quanto fa <b style={{color:pal.sageT}}>a · b</b>?</>)}</div>
      </>}
      options={/* Every option names a reason in three or four words. The
          correct one must not also carry the finished multiplication: that
          makes it the longest line on the grid and pickable on shape without
          reading a value. The hint going in names the component form and the
          ExSteps coming out runs exactly that arithmetic. */
        ["0 : perpendicular",tr("1 : unit vectors always dot to 1", "1 : i versori danno sempre 1"),tr("2 : sum of components", "2 : somma delle componenti"),"√2 : diagonal"]}
      wrongNotes={[
        null,
        tr("Unit length is a fact about each arrow on its own, and a dot product is about the pair. Two arrows of length 1 can dot to anything from −1 to 1. Run it position by position: (1)(0) + (0)(1) + (0)(0).", "La lunghezza unitaria è un fatto su ciascuna freccia da sola, e un prodotto scalare riguarda la coppia. Due frecce di lunghezza 1 possono dare qualunque cosa da −1 a 1. Fallo posto per posto: (1)(0) + (0)(1) + (0)(0)."),
        tr("That is the components added up, not multiplied off against each other. The dot product pairs them first: a₁b₁ + a₂b₂ + a₃b₃.", "Quelle sono le componenti sommate, non moltiplicate tra loro. Il prodotto scalare prima le accoppia: a₁b₁ + a₂b₂ + a₃b₃."),
        tr("√2 is the LENGTH of a + b, the diagonal of the square the two arrows open. A dot product is not a length: it is one number, and it is allowed to be negative.", "√2 è la LUNGHEZZA di a + b, la diagonale del quadrato che le due frecce aprono. Un prodotto scalare non è una lunghezza: è un numero, e può essere negativo."),
      ]}
      correct={0}
      explanation={<>
        <ExSteps dark={dark} accent={pal.sage} steps={[
          <>{tr(<>Line the two triples up and multiply position by position: <strong>(1)(0) + (0)(1) + (0)(0)</strong>.</>, <>Allinea le due terne e moltiplica posto per posto: <strong>(1)(0) + (0)(1) + (0)(0)</strong>.</>)}</>,
          <>{tr(<>Every product carries a zero, so the sum is <strong>0</strong> without any thought about angles.</>, <>Ogni prodotto contiene uno zero, quindi la somma è <strong>0</strong> senza pensare agli angoli.</>)}</>,
        ]}/>
        <ExNote dark={dark} accent={pal.sage} label={tr("Two roads, one answer", "Due strade, una risposta")}>
          <ExBeats dark={dark} accent={pal.sage} beats={[
            {k:tr("Why both roads land on 0", "Perché entrambe le strade arrivano a 0"), read:<>{tr(<>These two vectors are the x and y axes, which
              meet at a right angle, and <strong>cos(90°) = 0</strong>.</>, <>Questi due vettori sono gli assi x e y, che si incontrano ad angolo retto, e <strong>cos(90°) = 0</strong>.</>)}</>},
            {k:tr("What they agree about", "Su che cosa sono d'accordo"), read:<>{tr(<>The dashed drop on the picture: that shadow has
              length |b|cos θ, and a·b is |a| times it.</>, <>La caduta tratteggiata nel disegno: quell'ombra ha lunghezza |b|cos θ, e a·b è |a| volte quella.</>)}</>},
            {k:tr("And not only here", "E non solo qui"), read:<>{tr(<>The two forms have to give the same number at every
              angle, not just at this one, and the reason is one triangle.</>, <>Le due forme devono dare lo stesso numero a ogni angolo, non solo a questo, e la ragione è un triangolo.</>)}</>},
          ]}/>
        </ExNote>
      </>}
      takeaway={<>{tr(<>For two arrows that have a length, a dot product of zero is the algebraic test for perpendicular, and it is the cheapest test in all of geometry: three multiplications, two additions, no square roots, no angles, no trigonometry anywhere.</>, <>Per due frecce che hanno una lunghezza, un prodotto scalare uguale a zero è il test algebrico della perpendicolarità, ed è il test più economico di tutta la geometria: tre moltiplicazioni, due addizioni, niente radici quadrate, niente angoli, niente trigonometria da nessuna parte.</>)}</>}
      hint={<>{tr(<>Use the component form, not the angle form: <strong>a₁b₁ + a₂b₂ + a₃b₃</strong>. Then line the two triples up slot by slot and look at what each of the three products is actually made of.</>, <>Usa la forma con le componenti, non quella con l'angolo: <strong>a₁b₁ + a₂b₂ + a₃b₃</strong>. Poi allinea le due terne posto per posto e guarda di che cosa è fatto davvero ciascuno dei tre prodotti.</>)}</>}
      onAnswer={v=>{if(v){pi.clearWrong();setAns(true)}else{pi.bumpWrong(tr("Pair the components up slot by slot and look at what each product is made of before you add anything. Every one of the three has a zero in it.", "Accoppia le componenti posto per posto e guarda di che cosa è fatto ogni prodotto prima di sommare qualcosa. Ciascuno dei tre contiene uno zero."))}}}/>
    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.11)",border:`1.5px solid ${pal.sage}`,fontSize:"1.3rem",color:pal.ink,lineHeight:1.85}}>
        {/* THIS BLOCK USED TO REPEAT THE TAKEAWAY. It opened, in bold, with
            "For two arrows that have a length, dot product zero means
            perpendicular", which is the first clause of the takeaway on the
            question card directly above it, shortened. A reader who has just
            answered correctly is told nothing by being told again. The one
            thing the slide had not said is the SIGN, and it is also the
            belief negative-dot-means-a-small-angle in the file, so saying it
            here closes that and hands the next slide its subject: the
            brightness on S3 is max(0, cos) precisely because the number goes
            negative once the lamp is behind. */}
        <div className="kaus-prose">
          {tr(<><b style={{color:pal.sageT}}>Zero is a crossing, not a special case.</b> The dot
          product stays positive while the two lean the same way and turns negative once they
          lean apart, so it passes through zero exactly at the right angle.
        </>, <><b style={{color:pal.sageT}}>Zero è un attraversamento, non un caso speciale.</b> Il prodotto scalare resta positivo finché le due pendono dalla stessa parte e diventa negativo quando si allontanano, quindi passa per zero esattamente all'angolo retto.</>)}</div>
        {/* A LIST OF THREE USES AND A TRAILER CAME OUT OF HERE. The three,
            a renderer finding a shadow edge, a physics engine splitting a
            force and a search engine judging two things unrelated, are the
            three the next slide teaches properly, one card each: naming
            them here spends the surprise and teaches none of them. The
            beat under it said, out loud, that the next slide would do one
            of them in full. */}
      </div>
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label={tr("vector=displacement · tip-to-tail · a·b=|a||b|cosθ · zero=perpendicular", "vettore=spostamento · punta e coda · a·b=|a||b|cosθ · zero=perpendicolari")}/>
      <Next dark={dark} onClick={next} label={tr("The angle between two directions →", "L'angolo tra due direzioni →")}/>
    </motion.div>}
  </>
}

// -- S3: Dot product, the GPU's secret weapon
function G3D_S3({next,dark}){
  const pal=P(dark)
  const[lightAngle,setLightAngle]=useState(30)
  // The call the reader commits to before touching the lamp, read back by
  // the strip below the hero.
  const[call,setCall]=useState(null)
  const[ans,setAns]=useState(null)
  const ok=ans
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",7000)},[])

  // The three SVG ids below (sg, lg, glow) come from useId rather than being
  // hardcoded. This module keeps every visited slide MOUNTED, so a
  // document-wide id that generic is one collision away from every
  // url(#glow) on the page resolving to somebody else's filter.
  const uid=useId()
  const ID={sg:`sg-${uid}`,lg:`lg-${uid}`,glow:`glow-${uid}`}

  const rad=lightAngle*Math.PI/180
  const brightness=Math.max(0,Math.cos(rad))

  // The N and L arrows stand 30 above the top of the sphere, which at cy=95
  // put their names at y=5 in a 200-tall box: the glyph tops were cut off by
  // the panel. Fifteen more of sky, and the sphere down by the same fifteen,
  // leaves the composition and the ground clearance exactly as they were.
  const W=300,H=215,cx=150,cy=110,R=62,orbitR=80
  const lsx=cx+orbitR*Math.sin(rad)
  const lsy=cy-orbitR*Math.cos(rad)
  const ldx=cx-lsx,ldy=cy-lsy,ll=Math.sqrt(ldx*ldx+ldy*ldy)
  const Lx=ldx/ll,Ly=ldy/ll
  const br=brightness
  const litColor=`rgb(${Math.round(30+br*225)},${Math.round(50+br*200)},${Math.round(80+br*175)})`

  // Brightness percentage for display
  const pct=Math.round(brightness*100)


  // Pi watched this question in silence before. A miss now brings a real
  // hand on the first attempt, because a second blind guess teaches nothing.
  const pi = useCoachCompanion({ dark, wrongThreshold: 1 })

  return<>
    <CoachTakeover {...pi.takeoverProps}/>
    <SlideIntro dark={dark} beats={[
      { mood:"exploring", eyebrow:"Coach Pi",
        text:tr("The slider below is a lamp. Watch the meter, not the hand: it does something at the quarter turn that nobody predicts.", "Il cursore qui sotto è una lampada. Guarda l'indicatore, non la mano: al quarto di giro fa qualcosa che nessuno si aspetta.") },
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}}>
      <SlideEyebrow dark={dark} color={"#7050d0"}>{tr(<>Dot Product</>, <>Prodotto scalare</>)}</SlideEyebrow>
      <div style={{borderLeft:"5px solid #7050d0",paddingLeft:"1.2rem",marginBottom:"0.9rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.82rem",fontWeight:800,
          color:pal.ink,lineHeight:1.22,letterSpacing:"-0.015em",marginBottom:"0.65rem"}}>{tr(<>
          Hold your hand under a lamp and turn it. The brightness tracks one thing only: the
          angle between the surface and the light.
        </>, <>Tieni la mano sotto una lampada e girala. La luminosità segue una cosa sola: l'angolo tra la superficie e la luce.</>)}</div>
        {/* THE THREAD: a quiet hand-off from the slide before, kept out of the
            hero above so the headline stays a headline. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.24rem,4vw,1.34rem)",
          fontWeight:500,color:pal.ink,lineHeight:1.6,
          marginTop:"0.75rem",marginBottom:"1rem",
          padding:"0.85rem 1rem",borderRadius:14,
          borderLeft:`5px solid ${pal.sand}`,
          background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>{tr(<>
          The dot product turned up on the last slide as a formula with nothing to do. This is what
          it is for.
        </>, <>Il prodotto scalare è comparso nella slide precedente come una formula senza niente da fare. Ecco a che cosa serve.</>)}</div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.8}}>{tr(<>
          That’s it. That’s the dot product.
        </>, <>Tutto qui. Questo è il prodotto scalare.</>)}</div>
      </div>
    </motion.div>

    {/* Three beats, one hero and one pill, instead of one paragraph carrying
        the definition of the normal, the aligned case, the perpendicular
        case, the formula and a stage direction. The live cosine is gold, the
        same gold as the lamp and the brightness bar it drives. */}
    <div style={{display:"flex",flexDirection:"column",gap:"0.45rem",marginBottom:"0.9rem"}}>
      {[
        // Two readings of L are available, towards the lamp and the way the
        // light travels; they differ by a sign, and the 0°=bright gauge, the
        // sign panel and the question at the bottom all assume the first.
        // Saying which one, once, here, is what makes every sign below
        // checkable.
        {n:"①",text:<>{tr(<>Your hand has a direction it faces, and mathematicians call it the <em>normal</em>, <strong style={{color:TXT("#7050d0", dark)}}>N</strong>. <strong style={{color:TXT("#c09030", dark)}}>L</strong> points from the hand out <em>towards</em> the lamp, not the way the light travels: turn that round and every sign below flips.</>, <>La tua mano ha una direzione verso cui è rivolta, e i matematici la chiamano <em>normale</em>, <strong style={{color:TXT("#7050d0", dark)}}>N</strong>. <strong style={{color:TXT("#c09030", dark)}}>L</strong> punta dalla mano <em>verso</em> la lampada, non nel verso in cui viaggia la luce: girala e ogni segno qui sotto si inverte.</>)}</>},
        // This list keeps only what the lamp cannot show: what the two
        // letters mean, and how far the formula reaches. Align them and
        // brightness is maximum, perpendicular and there is none, is the
        // verdict on a call taken first, in the strip below the hero. As a
        // beat standing above the lamp it would hand the reader the result
        // the lamp exists to produce.
        {n:"②",text:tr("Every surface in every 3D game, film and simulation runs this for every pixel, every frame. One dot product, billions of times a second.", "Ogni superficie in ogni videogioco, film e simulazione in 3D esegue questo calcolo per ogni pixel, a ogni fotogramma. Un prodotto scalare, miliardi di volte al secondo.")},
      ].map(({n,text},i)=>(
        <div key={i} style={{display:"flex",gap:"0.6rem",alignItems:"flex-start"}}>
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",
            color:TXT("#7050d0", dark),fontWeight:700,flexShrink:0,lineHeight:1.65}}>{n}</span>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
            color:pal.ink,lineHeight:1.72}}>{text}</div>
        </div>
      ))}
    </div>

    <Hero dark={dark} fit={7.0}
      sub={<>{tr(<>with L and N both set to length 1: L · N = cos({lightAngle}°) = </>, <>con L e N entrambi di lunghezza 1: L · N = cos({lightAngle}°) = </>)}{Math.cos(rad).toFixed(3)}</>} subCol={"#c09030"}>{tr(<>
      brightness = max( <span style={{color:TXT("#c09030", dark)}}>L</span> · <span style={{color:TXT("#7050d0", dark)}}>N</span> , 0 )
    </>, <>luminosità = max( <span style={{color:TXT("#c09030", dark)}}>L</span> · <span style={{color:TXT("#7050d0", dark)}}>N</span> , 0 )</>)}</Hero>


    {/* A route: the way on names where it goes, one beat fills the
        screen, and nothing waits below the fold. */}
    <Path stack dark={dark} col={pal.sage} beats={[
      {node:<>
    {/* ── Playground ── */}
    <div style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",
      border:"2px solid rgba(112,80,208,0.55)",
      boxShadow:"0 12px 40px rgba(112,80,208,0.2), 0 4px 16px rgba(0,0,0,0.35)"}}>

      {/* SVG, just three things: sphere, sun, brightness */}
      <div style={{background:"linear-gradient(180deg,#12092a 0%,#1a1230 100%)"}}>
        {/* Everything on this slide outside the frame is the cosine: the
            hero, the meter, the sign panel. The picture is the reason to
            believe it, so the description follows the light rather than the
            arithmetic: where the lamp has gone, where the bright patch went
            with it, and how far the two arrows at the top of the ball have
            opened. The dark side past 90 degrees is named as something seen,
            because that is the one place the formula alone would mislead. */}
        <svg role="img" aria-label={tr(`A ball lit by one lamp against a night sky. The lamp stands ${lightAngle} degrees round from straight overhead and the bright patch on the ball has slid the same way with it, leaving the surface at the top ${pct} per cent as bright as it would be with the lamp directly above. Two arrows rise from that top point: a purple one pointing straight out of the surface and a gold one tilted ${lightAngle} degrees away from it, lying along the direction the light arrives from, with an arc between them marking that angle. ${lightAngle>90?"They have splayed open past a right angle, the lamp is below the surface it is meant to light, and the brightness is held at nothing.":lightAngle===90?"They stand exactly square to each other and the light grazes the surface without landing on it.":"They lean the same way, which is why any light lands at all."}`, `Una sfera illuminata da una lampada contro un cielo notturno. La lampada sta a ${lightAngle} gradi dalla verticale e la macchia luminosa sulla sfera si è spostata dalla stessa parte, lasciando la superficie in cima luminosa al ${pct} per cento di quanto lo sarebbe con la lampada proprio sopra. Due frecce salgono da quel punto in cima: una viola che esce dritta dalla superficie e una dorata inclinata di ${lightAngle} gradi rispetto a lei, lungo la direzione da cui arriva la luce, con un arco tra loro che segna quell'angolo. ${lightAngle>90?"Si sono aperte oltre un angolo retto, la lampada sta sotto la superficie che dovrebbe illuminare, e la luminosità è tenuta a zero.":lightAngle===90?"Stanno esattamente ad angolo retto e la luce sfiora la superficie senza posarcisi.":"Pendono dalla stessa parte, ed è per questo che un po' di luce arriva."}`)}
          viewBox={`0 0 ${W} ${H}`} width="100%" style={{display:"block"}}>
          <defs>
            <radialGradient id={ID.sg}
              cx={`${50+36*Math.sin(rad)}%`}
              cy={`${50-36*Math.cos(rad)}%`} r="62%">
              <stop offset="0%" stopColor={litColor}/>
              <stop offset="58%" stopColor={`rgb(${Math.round(30+br*60)},${Math.round(20+br*50)},${Math.round(50+br*60)})`}/>
              <stop offset="100%" stopColor="#0a0618"/>
            </radialGradient>
            <radialGradient id={ID.lg} cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#fff8d0" stopOpacity="1"/>
              <stop offset="40%" stopColor="#ffd060" stopOpacity="0.5"/>
              <stop offset="100%" stopColor="#ffaa00" stopOpacity="0"/>
            </radialGradient>
            <filter id={ID.glow} x="-50%" y="-50%" width="200%" height="200%">
              <feGaussianBlur stdDeviation="4" result="b"/>
              <feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
            </filter>
          </defs>

          {/* Background */}
          <rect x={0} y={0} width={W} height={H} fill="#12092a"/>

          {/* Orbit guide, subtle */}
          <circle cx={cx} cy={cy} r={orbitR}
            fill="none" stroke="rgba(255,255,255,0.05)" strokeWidth={1.5}
            strokeDasharray="4,6"/>

          {/* Light beam, dashed ray toward sphere */}
          <line x1={lsx} y1={lsy}
            x2={cx+(-Lx)*R*0.88} y2={cy+(-Ly)*R*0.88}
            stroke="#ffd060" strokeWidth={1.5} opacity={0.2} strokeDasharray="6,5"/>

          {/* Sphere ground shadow */}
          <ellipse cx={cx+2} cy={cy+R+6} rx={R*0.75} ry={7}
            fill="rgba(0,0,0,0.4)"/>

          {/* Sphere */}
          <circle cx={cx} cy={cy} r={R} fill={`url(#${ID.sg})`}/>
          <circle cx={cx} cy={cy} r={R} fill="none"
            stroke="rgba(255,255,255,0.05)" strokeWidth={1}/>

          {/* ── Both vectors are drawn at the top of the sphere, where the
              surface faces straight up: N is the fixed purple arrow, L is the
              gold one that swings round to follow the lamp, and the arc
              between them is the θ the gauge reports. The hero reads
              "brightness = max(L · N, 0)" and the first beat spends three
              lines pinning down which way each letter points, so a lamp, a
              ball and a percentage on their own leave the reader taking the
              number on trust. The angle between those two arrows IS
              lightAngle, exactly, because the lamp orbits the centre at that
              angle from vertical, so cos of the drawn angle is the number in
              the meter. Past 90° the two arrows visibly splay past square,
              which is the frame where the dot product goes negative and the
              clamp takes over, and that is the whole argument of the sign
              panel below made visible instead of asserted.
              The pair is drawn before the sun so that at θ = 0, where L and N
              coincide by definition, the lamp covers the overlap rather than
              fighting it. Gold is the light and only the light, purple is the
              normal and only the normal, and the arc stays neutral so neither
              hue is borrowed for a third meaning. #a890ff is #7050d0 read on
              this slide's near-black sky, the same move the module already
              makes with #80ffb0 for sage. */}
          {(()=>{
            const Tx=cx, Ty=cy-R              // the surface faces straight up
            const LEN=30, ARC=19
            const head=(x1,y1,x2,y2,col)=>{
              const ddx=x2-x1,ddy=y2-y1,l=Math.sqrt(ddx*ddx+ddy*ddy)||1
              const ux=ddx/l,uy=ddy/l,sz=9
              return<><line x1={x1} y1={y1} x2={x2-ux*sz*0.6} y2={y2-uy*sz*0.6}
                  stroke={col} strokeWidth={3} strokeLinecap="round"/>
                <polygon points={`${x2},${y2} ${x2-(ux-uy*0.45)*sz},${y2-(uy+ux*0.45)*sz} ${x2-(ux+uy*0.45)*sz},${y2-(uy-ux*0.45)*sz}`} fill={col}/></>
            }
            const nTip=[Tx,Ty-LEN]
            const lTip=[Tx+LEN*Math.sin(rad),Ty-LEN*Math.cos(rad)]
            const arcPts=Array.from({length:22},(_,i)=>{
              const a=rad*i/21
              return`${(Tx+ARC*Math.sin(a)).toFixed(1)},${(Ty-ARC*Math.cos(a)).toFixed(1)}`
            }).join(" ")
            const midA=rad/2
            const labA=[Tx+(ARC+13)*Math.sin(midA),Ty-(ARC+13)*Math.cos(midA)]
            return<g>
              {lightAngle>6&&<polyline points={arcPts} fill="none"
                stroke="rgba(255,255,255,0.5)" strokeWidth={2}/>}
              {head(Tx,Ty,lTip[0],lTip[1],"#ffd060")}
              {head(Tx,Ty,nTip[0],nTip[1],"#a890ff")}
              <circle cx={Tx} cy={Ty} r={3.5} fill="#fff" opacity={0.85}/>
              {/* The two letters used to ride their own arrow tips, and L
                  could not: the lamp orbits at 80 from the centre while the
                  arrow reaches 92, along the same bearing, so the tip is
                  twelve pixels past the lamp and the letter sat in its glow
                  at every angle under about 50°. There is no offset that
                  escapes it, radial or sideways, inside a 30px arrow.
                  So the names move to the sky, which is empty on the left at
                  every angle the slider can reach, since the lamp only ever
                  swings through the right half. Naming them in full is also
                  the better caption: the panel underneath talks about L·N,
                  and a bare letter on an arrow never said which was which. */}
              <text x={12} y={20} fontSize={14} fontFamily="DM Mono"
                fill="#a890ff" fontWeight={700}
                stroke="#12092a" strokeWidth={3} paintOrder="stroke">{tr(<>N  normal</>, <>N normale</>)}</text>
              <text x={12} y={40} fontSize={14} fontFamily="DM Mono"
                fill="#ffd060" fontWeight={700}
                stroke="#12092a" strokeWidth={3} paintOrder="stroke">{tr(<>L  light</>, <>L luce</>)}</text>
              {lightAngle>18&&<text x={labA[0]} y={labA[1]+5} fontSize={15} fontFamily="DM Mono"
                fill="rgba(255,255,255,0.75)" fontWeight={700} textAnchor="middle"
                stroke="#12092a" strokeWidth={3} paintOrder="stroke">θ</text>}
            </g>
          })()}

          {/* Sun */}
          <circle cx={lsx} cy={lsy} r={30} fill={`url(#${ID.lg})`}/>
          <circle cx={lsx} cy={lsy} r={11} fill="#ffd060" filter={`url(#${ID.glow})`}/>
          <circle cx={lsx} cy={lsy} r={7} fill="#fff8d0"/>
          {[0,45,90,135,180,225,270,315].map(a=>{
            const ar=a*Math.PI/180
            return<line key={a}
              x1={lsx+Math.cos(ar)*13} y1={lsy+Math.sin(ar)*13}
              x2={lsx+Math.cos(ar)*20} y2={lsy+Math.sin(ar)*20}
              stroke="#ffd060" strokeWidth={2.2} strokeLinecap="round" opacity={0.9}/>
          })}

          {/* Shadow label when fully dark */}
          {brightness<0.04&&<text x={cx} y={cy+5}
            fontSize={15} fontFamily="DM Mono"
            fill="rgba(255,255,255,0.45)" textAnchor="middle" fontWeight={700}>{tr(<>
            shadow
          </>, <>ombra</>)}</text>}

        </svg>
      </div>

      {/* Brightness readout, big, clear, one thing */}
      <div style={{padding:"0.8rem 1.1rem",
        background:"#140e26",
        borderTop:"1px solid rgba(112,80,208,0.25)"}}>
        <div style={{display:"flex",alignItems:"center",gap:"0.9rem"}}>
          {/* Big percentage */}
          <motion.div key={pct} initial={{scale:1.2}} animate={{scale:1}}
            style={{fontFamily:"'DM Mono',monospace",
              fontSize:"clamp(1.75rem,7.2vw,2.3rem)",fontWeight:700,lineHeight:1,
              color:br>0.6?"#ffd060":br>0.1?"#c0a050":"rgba(255,255,255,0.3)",
              textShadow:br>0.4?"0 0 20px rgba(255,208,96,0.5)":"none",
              minWidth:72,textAlign:"right"}}>
            {pct}%
          </motion.div>
          {/* Bar */}
          <div style={{flex:1}}>
            <div style={{height:18,borderRadius:9,overflow:"hidden",
              background:"rgba(255,255,255,0.07)",
              border:"1px solid rgba(255,255,255,0.12)"}}>
              <motion.div
                animate={{width:`${pct}%`}}
                transition={{type:"spring",stiffness:150,damping:18}}
                style={{height:"100%",borderRadius:9,
                  background:br>0.01
                    ?"linear-gradient(90deg,#5020a0,#9050d0,#ffd060)"
                    :"transparent",
                  boxShadow:br>0.3?"0 0 12px rgba(255,208,96,0.4)":"none"}}/>
            </div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
              color:"rgba(255,255,255,0.8)",marginTop:"0.35rem",lineHeight:1.45}}>
              {lightAngle===0?tr("Direct hit: L·N = 1.000", "Colpo diretto: L·N = 1.000"):
               lightAngle===90?tr("Edge-on: L·N = 0, the shadow edge.", "Di taglio: L·N = 0, il bordo dell'ombra."):
               lightAngle===180?tr("Behind: clamped to 0, full shadow.", "Da dietro: bloccato a 0, ombra piena."):
               br>0.6?`L·N = cos(${lightAngle}°) = ${Math.cos(rad).toFixed(3)}`:
               br>0.01?tr(`L·N = cos(${lightAngle}°) = ${Math.cos(rad).toFixed(3)}, dim.`, `L·N = cos(${lightAngle}°) = ${Math.cos(rad).toFixed(3).replace(".", ",")}, fioca.`):
               tr(`L·N = cos(${lightAngle}°) = ${neg(Math.cos(rad).toFixed(3))} → clamped to 0.`, `L·N = cos(${lightAngle}°) = ${neg(Math.cos(rad).toFixed(3).replace(".", ","))} → bloccato a 0.`)}
            </div>
          </div>
        </div>
      </div>

      {/* Slider */}
      <div style={{padding:"0.6rem 1.1rem 0.75rem",
        background:"#140e26",
        borderTop:"1px solid rgba(255,255,255,0.06)"}}>
        {/* THE LIVE ANGLE GETS ITS OWN LINE. All three used to share one
            space-between row, and on a phone the three of them come to about
            319px of monospace in 280px of panel: both end labels broke, so
            the two ends of the range read as four lines of fragments around
            the number. The reading the slider produces is the thing being
            watched here, so it leads, centred, and the two range labels sit
            under it with room to stay whole. */}
        <div style={{textAlign:"center",fontFamily:"'DM Mono',monospace",
          fontSize:"1.2rem",fontWeight:800,whiteSpace:"nowrap",
          color:"rgba(255,200,80,0.95)",marginBottom:"0.1rem"}}>θ = {lightAngle}°</div>
        <div style={{display:"flex",justifyContent:"space-between",
          fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
          color:"rgba(255,255,255,0.6)",marginBottom:"0.25rem"}}>
          {tr(<><span style={{whiteSpace:"nowrap"}}>direct (0°)</span>
          <span style={{whiteSpace:"nowrap"}}>behind (180°)</span></>, <><span style={{whiteSpace:"nowrap"}}>diretta (0°)</span><span style={{whiteSpace:"nowrap"}}>da dietro (180°)</span></>)}
        </div>
        <DragGauge value={lightAngle} onChange={setLightAngle} min={0} max={180} step={5} pulse
          ariaLabel={tr("where the lamp sits, in degrees from straight on", "dove sta la lampada, in gradi dalla posizione frontale")} valueText={tr(`${lightAngle} degrees`, `${lightAngle} gradi`)}
          dark accent="#ffd060" trackBg="#0d0a1a" trackBorder="rgba(255,255,255,0.14)"/>
        {/* Three chips: what the gauge changes, what to watch, what it
            proves. */}
      </div>
    </div>
    {/* The gate that pays for the beat left out above. The headline already
        gives the two ends of the swing in words, bright and dark, so asking
        for them again would be a question with its answer printed at the top
        of the slide. Asking why the meter STAYS at nothing was no better: the
        hero sitting right above the lamp reads max(L · N, 0), which is that
        answer, written out. What nothing on this slide states is the SHAPE of
        the fall between those two ends, and "half the angle must be half the
        light" is a reading a careful person can hold, because it is how a lamp
        feels in a room. The lamp settles it in one drag, and the two
        clauses arrive afterwards as the verdict, with the cosine values that
        make them exact rather than qualitative. */}
    <div style={{borderRadius:12,marginBottom:"0.8rem",padding:"0.8rem 1rem 0.9rem",
      border:"2px solid #c09030",
      background:dark?"rgba(192,144,48,0.14)":"rgba(192,144,48,0.11)"}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
        letterSpacing:"0.12em",textTransform:"uppercase",color:TXT("#c09030", dark),marginBottom:"0.35rem"}}>{tr(<>
        Now say why
      </>, <>Ora di' perché</>)}</div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,
        color:pal.ink,lineHeight:1.45,marginBottom:"0.7rem"}}>{tr(<>
        Straight on, all of the light lands; at the quarter turn, none of it does. Put the lamp
        halfway between those two, at 45°. <em>Does the meter read half?</em></>, <>Di fronte, arriva tutta la luce; al quarto di giro, niente. Metti la lampada a metà strada, a 45°. <em>L'indicatore segna la metà?</em></>)}
      </div>
      {/* Both options stay. They used to unmount on the tap, so the claim
          the reader had just chosen left the page as the verdict arrived. */}
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(170px, 100%), 1fr))",gap:"0.5rem"}}>
          {[{k:"cosine",t:tr("No: brightness is the cosine of the angle, and cos 45° is about 0.71, not 0.5", "No: la luminosità è il coseno dell'angolo, e cos 45° vale circa 0,71, non 0,5")},
            {k:"steady",t:tr("Yes: halfway in angle is halfway in brightness, the meter falls at a steady rate", "Sì: a metà dell'angolo corrisponde metà della luminosità, l'indicatore scende a ritmo costante")}].map(({k,t})=>(
            <motion.button key={k} whileHover={call?{}:{y:-2,scale:1.02}} whileTap={{scale:0.97}}
              onClick={()=>{if(!call)setCall(k)}}
              style={{padding:"0.75rem 0.85rem",borderRadius:12,cursor:call?"default":"pointer",
                border:`2px solid ${call&&k==="cosine"?"#2D5A4E":"#c09030"}`,
                background:call===k?(dark?"rgba(192,144,48,0.34)":"rgba(192,144,48,0.2)"):dark?"rgba(192,144,48,0.22)":"rgba(192,144,48,0.11)",
                opacity:call&&call!==k&&k!=="cosine"?0.5:1,
                color:pal.ink,fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:700,
                lineHeight:1.4,textAlign:"left"}}>
              {call?(k==="cosine"?"✓ ":call===k?"✗ ":""):""}{t}</motion.button>
          ))}
        </div>
      {call!==null&&<motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}} style={{marginTop:"0.7rem"}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
            lineHeight:1.6,marginBottom:"0.6rem"}}>
            {call==="cosine"
              ?<>{tr(<>That is it. Brightness is cos θ, and cos 45° = 0.707, so a surface tilted halfway
                to the quarter turn still catches over seventy per cent of the light. The curve is
                nearly flat at the top and steepest at the quarter turn: the first few degrees of
                tilt cost almost nothing and the last few cost everything.</>, <>È così. La luminosità è cos θ, e cos 45° = 0,707, quindi una superficie inclinata a metà strada verso il quarto di giro prende ancora più del settanta per cento della luce. La curva è quasi piatta in cima e più ripida al quarto di giro: i primi gradi di inclinazione non costano quasi niente e gli ultimi costano tutto.</>)}</>
              :<>{tr(<>Not quite. Set the lamp to 45° and the meter reads 71 per cent, not 50. Degrees
                and brightness are not the same scale, because what sits between them is a cosine,
                and a cosine leaves the top of its range slowly and crosses zero fast.</>, <>Non proprio. Metti la lampada a 45° e l'indicatore segna 71 per cento, non 50. Gradi e luminosità non sono sulla stessa scala, perché tra loro c'è un coseno, e un coseno lascia lentamente la cima del suo intervallo e attraversa lo zero in fretta.</>)}</>}
          </div>
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"0.5rem"}}>
            {[
              {col:"#c09030",head:tr("face-on · θ = 0°", "di fronte · θ = 0°"),
               text:<>{tr(<>L and N point the same way, cos 0 = <strong>1</strong>, and all of the light lands. Nothing beats it.</>, <>L e N puntano nello stesso verso, cos 0 = <strong>1</strong>, e arriva tutta la luce. Niente fa di meglio.</>)}</>},
              {col:"#7050d0",head:tr("edge-on · θ = 90°", "di taglio · θ = 90°"),
               text:<>{tr(<>L and N are square, cos 90° = <strong>0</strong>, and none of it lands. Exactly none, not merely dim.</>, <>L e N sono ad angolo retto, cos 90° = <strong>0</strong>, e non arriva niente. Esattamente niente, non solo poca.</>)}</>},
            ].map(({col,head,text})=>(
              <div key={head} style={{borderRadius:12,padding:"0.6rem 0.8rem",
                border:`2px solid ${col}`,background:dark?`${col}20`:`${col}12`}}>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
                  color:TXT(col, dark),marginBottom:"0.2rem"}}>{head}</div>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
                  color:pal.ink,lineHeight:1.5}}>{text}</div>
              </div>
            ))}
          </div>
        </motion.div>}
    </div>

    <div style={{marginBottom:"0.8rem"}}>
      <DoPill dark={dark} col={"#c09030"}>{tr(<>Move the lamp</>, <>Sposta la lampada</>)}</DoPill>
    </div>

      </>},
      {cue:tr("The three jobs one dot product does", "I tre lavori che fa un prodotto scalare"), node:<>
    {/* ── The question at the bottom of this slide needs L·N to come out
        NEGATIVE and then be clamped, so the sign is taught here as this
        slide's load-bearing idea rather than left inside a hint: nothing else
        in the module says a dot product can be negative or what a negative
        one means, and the playground clamps the display at zero and only ever
        reports "clamped". Read as a sign, the dot product stops being a
        formula and becomes a detector that needs no angle computed at
        all. */}
    <div style={{borderRadius:16,overflow:"hidden",marginBottom:"0.95rem",
      border:"2px solid #7050d0",
      boxShadow:dark?"0 8px 30px rgba(112,80,208,0.22)":"0 6px 22px rgba(112,80,208,0.16)"}}>
      <div style={{padding:"0.8rem 1.1rem",background:dark?"rgba(112,80,208,0.16)":"rgba(112,80,208,0.11)"}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
          letterSpacing:"0.12em",textTransform:"uppercase",color:TXT("#7050d0", dark),marginBottom:"0.4rem"}}>{tr(<>
          What the dot product detects
        </>, <>Che cosa rileva il prodotto scalare</>)}</div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",fontWeight:800,
          color:pal.ink,lineHeight:1.32}}>{tr(<>
          Before the number, read the sign. The sign is most of the answer.
        </>, <>Prima del numero, leggi il segno. Il segno è gran parte della risposta.</>)}</div>
      </div>
      <div className="kaus-cardx" style={{padding:"0.9rem 1.1rem",background:dark?"rgba(0,0,0,0.16)":"rgba(255,255,255,0.96)"}}>
        <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(175px, 100%), 1fr))",gap:"0.5rem",
          marginBottom:"0.8rem"}}>
          {[
            {col:pal.sage, sign:"a · b > 0",head:tr("broadly the same way", "più o meno nello stesso verso"),
             b:<>{tr(<>The angle is under 90°. For the lamp, some light lands.</>, <>L'angolo è sotto 90°. Per la lampada, un po' di luce arriva.</>)}</>},
            {col:pal.sand, sign:"a · b = 0",head:tr("exactly perpendicular", "esattamente perpendicolari"),
             b:<>{tr(<>Dead on 90°, the knife edge. For the lamp, the shadow boundary.</>, <>Proprio 90°, il filo del coltello. Per la lampada, il confine dell'ombra.</>)}</>},
            {col:"#A32D2D",sign:"a · b < 0",head:tr("broadly opposite", "più o meno opposti"),
             b:<>{tr(<>The angle is over 90°. For the lamp, it is behind the surface, so the number comes out negative and is meaningless as a brightness.</>, <>L'angolo è sopra 90°. Per la lampada, sta dietro la superficie, quindi il numero viene negativo e come luminosità non ha senso.</>)}</>},
          ].map(({col,sign,head,b})=>(
            <div key={sign} style={{borderRadius:12,padding:"0.72rem 0.9rem",
              border:`2px solid ${col}`,background:dark?`${col}12`:`${col}08`}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:800,
                color:TXT(col, dark),marginBottom:"0.25rem"}}>{sign}</div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:700,
                color:pal.ink,lineHeight:1.4,marginBottom:"0.25rem"}}>{head}</div>
              <div style={{fontSize:"1.12rem",color:pal.ink2,lineHeight:1.6}}>{b}</div>
            </div>
          ))}
        </div>
        {/* Why the multiply-and-add form and the angle form are the same
            number. Both slides lean on it, and the step is short enough that
            asserting it would be a choice rather than a necessity. */}
        <div style={{borderRadius:12,padding:"0.75rem 0.95rem",marginBottom:"0.7rem",
          borderLeft:`5px solid #7050d0`,background:dark?"rgba(112,80,208,0.1)":"rgba(112,80,208,0.07)"}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
            letterSpacing:"0.1em",textTransform:"uppercase",color:TXT("#7050d0", dark),
            marginBottom:"0.35rem"}}>{tr(<>Why the two forms are one number</>, <>Perché le due forme sono un numero solo</>)}</div>
          {/* TWENTY-TWO RENDERED LINES for a proof that is four moves long:
              name the side, measure it by the angle, measure it by the
              components, make the two agree. Run together they read as one
              assertion with algebra in it; numbered, each line is something
              a reader can check before going on to the next. */}
          <StepChain dark={dark} col="#7050d0" bare
            steps={[
              <>{tr(<>Put <b style={{color:TXT("#7050d0", dark)}}>a</b> and{" "}
                <b style={{color:TXT("#7050d0", dark)}}>b</b> tail to tail and look at the third
                side of the triangle, <b>a − b</b>.</>, <>Metti <b style={{color:TXT("#7050d0", dark)}}>a</b> e <b style={{color:TXT("#7050d0", dark)}}>b</b> coda contro coda e guarda il terzo lato del triangolo, <b>a − b</b>.</>)}</>,
              <>{tr(<>The law of cosines measures it by the angle:{" "}
                <b>|a − b|² = |a|² + |b|² − 2|a||b| cos θ</b>.</>, <>Il teorema del coseno lo misura con l'angolo: <b>|a − b|² = |a|² + |b|² − 2|a||b| cos θ</b>.</>)}</>,
              <>{tr(<>The distance formula from slide one measures the same side by components, and
                multiplying the brackets out gives{" "}
                <b>|a − b|² = |a|² + |b|² − 2(a₁b₁ + a₂b₂ + a₃b₃)</b>.</>, <>La formula della distanza della prima slide misura lo stesso lato con le componenti, e sviluppando le parentesi dà <b>|a − b|² = |a|² + |b|² − 2(a₁b₁ + a₂b₂ + a₃b₃)</b>.</>)}</>,
              <>{tr(<>Two measurements of one length have to agree, so the two subtracted terms are
                equal:{" "}
                <b style={{color:TXT("#7050d0", dark)}}>a₁b₁ + a₂b₂ + a₃b₃ = |a||b| cos θ</b>.</>, <>Due misure della stessa lunghezza devono coincidere, quindi i due termini sottratti sono uguali: <b style={{color:TXT("#7050d0", dark)}}>a₁b₁ + a₂b₂ + a₃b₃ = |a||b| cos θ</b>.</>)}</>,
            ]}
            coda={{k:tr("And it cost no assumption", "E non è costata nessuna ipotesi"), read:<>{tr(<>Nothing was assumed about θ, which is
              why the sign rules below hold at every angle.</>, <>Su θ non si è assunto niente, ed è per questo che le regole sul segno qui sotto valgono a ogni angolo.</>)}</>}}/>
        </div>
        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75,marginBottom:"0.6rem"}}>{tr(<>
          All three come from that one identity, and a length is never negative. So the sign of the
          whole thing is the sign of
          <b style={{color:TXT("#7050d0", dark)}}> cos θ</b>, and cosine changes sign at exactly 90°.
        </>, <>Tutte e tre vengono da quell'unica identità, e una lunghezza non è mai negativa. Quindi il segno del tutto è il segno di<b style={{color:TXT("#7050d0", dark)}}> cos θ</b>, e il coseno cambia segno esattamente a 90°.</>)}</div>
        <div style={{paddingTop:"0.6rem",borderTop:`1px solid ${pal.bdr}`,
          fontSize:"1.2rem",color:pal.ink,lineHeight:1.7}}>{tr(<>
          Which is what the <b style={{color:TXT("#c09030", dark)}}>max( … , 0)</b> in the brightness formula is
          for. The dot product is perfectly happy to hand back a negative number when the lamp is
          behind the surface, and light is not. The clamp throws that case away rather than
          pretending it cannot arise.
        </>, <>Ed è a questo che serve il <b style={{color:TXT("#c09030", dark)}}>max( … , 0)</b> nella formula della luminosità. Il prodotto scalare restituisce tranquillamente un numero negativo quando la lampada sta dietro la superficie, e la luce no. Il blocco butta via quel caso invece di fingere che non possa capitare.</>)}</div>
      </div>
    </div>

    {/* Three concepts, no yellow, readable colors */}
    <FactAccordion dark={dark} pal={pal} label={tr("The dot product in three roles", "Il prodotto scalare in tre ruoli")} labelCol="#7050d0" items={[
      {col:"#7050d0",sym:tr("Lighting: max(L·N, 0)", "Illuminazione: max(L·N, 0)"),
       desc:tr("The formula above. L is where the light comes from, N is the way the surface faces. The clamp is there because negative brightness is not a thing. Every GPU runs this for every visible surface pixel, every frame.", "La formula qui sopra. L è da dove viene la luce, N è verso dove è rivolta la superficie. Il blocco c'è perché una luminosità negativa non esiste. Ogni GPU lo esegue per ogni pixel di superficie visibile, a ogni fotogramma.")},
      // The example leads and the formula follows: leading with the formula
      // buries the one case that makes it obvious four clauses deep.
      {col:pal.sage,sym:tr("Projection: how much of b lies along a", "Proiezione: quanto di b sta lungo a"),
       desc:tr("Every time you split a force into a horizontal part and a vertical part, you are projecting. proj = (a·b)/|a| is that split written down, and physics, signal processing and linear systems all run on it.", "Ogni volta che dividi una forza in una parte orizzontale e una verticale, stai proiettando. proj = (a·b)/|a| è quella divisione messa per iscritto, e la fisica, l'elaborazione dei segnali e i sistemi lineari ci girano sopra.")},
      {col:"#9060c0",sym:tr("Cosine similarity (language models)", "Similarità del coseno (modelli linguistici)"),
       desc:tr("Inside a language model every word is a vector with thousands of dimensions. Two words count as similar when their dot product, once both lengths are divided out, is close to 1. Same formula, absurdly different scale.", "Dentro un modello linguistico ogni parola è un vettore con migliaia di dimensioni. Due parole contano come simili quando il loro prodotto scalare, una volta divise via entrambe le lunghezze, è vicino a 1. Stessa formula, scala assurdamente diversa.")},
    ]}/>

    {/* The two directions lead as labelled chips, the formula sits apart as
        the thing being evaluated, and the clamp is visible, because the clamp
        is the whole point of the question. */}
    {/* Flavour "prove": the sign panel above claims the clamp is the seam
        where geometry hands over to physics rather than a fudge. This
        question is the one case that claim is made for, so the reader is
        checking an argument, not just executing a formula. */}
    <MCQ dark={dark}
      topic={tr("When the lamp is behind", "Quando la lampada sta dietro")}
      flavour="prove"
      accent={"#7050d0"}
      coachTip={tr("Both vectors lie along one axis here, so only one of the three products survives.", "Qui entrambi i vettori stanno lungo un asse, quindi sopravvive solo uno dei tre prodotti.")}
      q={<>
        <div style={{display:"flex",flexWrap:"wrap",gap:"0.5rem",marginBottom:"0.6rem"}}>
          {/* The pair sits on z, the module's own up/down axis: slide one
              establishes y as front/back and z as up/down, and every picture
              since draws z vertical. The second chip says where the lamp is,
              because L in this slide points towards the lamp. Naming the
              direction light travels instead would turn the setup into the
              brightest case there is while the marked answer says shadow. */}
          {[{t:"N = (0, 0, 1)",c:"#7050d0",tc:dark?"#a584f0":"#5a28b8",s:tr("surface faces up", "la superficie è rivolta in su")},
            {t:"L = (0, 0, −1)",c:"#c09030",tc:dark?"#d8ac48":"#8a6410",s:tr("the lamp is below it", "la lampada sta sotto")}].map(({t,c,tc,s})=>(
            <span key={t} style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:800,
              // The chip carries two things: the vector and what it is for.
              // Both are type, so both go through TXT; the lighter weight is
              // enough to rank them, and the extra 0.8 opacity on top only
              // pushed the half that explains the vector under the floor.
              color:TXT(tc||TXT(c, dark), dark),padding:"0.35rem 0.8rem",borderRadius:12,
              border:`1.5px solid ${c}`,background:dark?`${c}18`:`${c}0d`}}>
              {t}<span style={{fontWeight:600}}> · {s}</span>
            </span>
          ))}
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",fontWeight:800,
          color:pal.ink,lineHeight:1.3,marginBottom:"0.45rem"}}>{tr(<>
          brightness = max( <span style={{color:TXT("#c09030", dark)}}>L</span> · <span style={{color:TXT("#7050d0", dark)}}>N</span> , 0 )
        </>, <>luminosità = max( <span style={{color:TXT("#c09030", dark)}}>L</span> · <span style={{color:TXT("#7050d0", dark)}}>N</span> , 0 )</>)}</div>
        <div style={{fontSize:"1.3rem",fontWeight:700,color:pal.ink,lineHeight:1.5}}>{tr(<>
          What does this surface <b style={{color:TXT("#7050d0", dark)}}>actually render as</b>?
        </>, <>Come viene <b style={{color:TXT("#7050d0", dark)}}>davvero resa</b> questa superficie?</>)}</div>
      </>}
      options={/* Every option is about the same length and none of them
          prints the working. An option carrying both the dot product and the
          clamp ends the question before the grid has been read. The hint asks
          for the components, the ExSteps below runs them and the ExFormula
          states max(-1,0)=0. */
        [
        tr("0 : full shadow", "0 : ombra piena"),
        tr("1 : opposite vectors give maximum brightness", "1 : vettori opposti danno la luminosità massima"),
        "0.5 : halfway",
        tr("−1 : negative brightness", "−1 : luminosità negativa"),
      ]}
      wrongNotes={[
        null,
        tr("Opposite is the darkest case, not the brightest. cos(180°) is −1, and a surface facing straight away from the lamp catches nothing.", "Opposti è il caso più buio, non il più luminoso. cos(180°) vale −1, e una superficie rivolta dalla parte opposta alla lampada non prende niente."),
        tr("Brightness does not fall in a straight line with the angle, it follows the cosine, and the cosine of half a turn is −1 rather than a half.", "La luminosità non scende in linea retta con l'angolo, segue il coseno, e il coseno di mezzo giro è −1, non una metà."),
        tr("The dot product really is −1, so that half is right. What a surface cannot do is carry less light than none, and the max(…, 0) around it is exactly where that gets said.", "Il prodotto scalare vale davvero −1, quindi quella metà è giusta. Quello che una superficie non può fare è portare meno luce di nessuna, e il max(…, 0) attorno è esattamente dove questo viene detto."),
      ]}
      correct={0}
      explanation={<>
        <ExFormula dark={dark} accent={"#7050d0"} formula="max(−1, 0) = 0"
          caption={<>{tr(<>Full shadow. The clamp is the whole second half of this question.</>, <>Ombra piena. Il blocco è tutta la seconda metà di questa domanda.</>)}</>}/>
        <ExSteps dark={dark} accent={"#7050d0"} steps={[
          <>{tr(<>Component by component, <strong>L·N = (0)(0) + (0)(0) + (−1)(1) = −1</strong>.</>, <>Componente per componente, <strong>L·N = (0)(0) + (0)(0) + (−1)(1) = −1</strong>.</>)}</>,
          <>{tr(<>A negative dot product means the two directions point broadly opposite, so the light is arriving from <strong>behind</strong> the surface and never reaches it.</>, <>Un prodotto scalare negativo vuol dire che le due direzioni puntano più o meno in versi opposti, quindi la luce arriva da <strong>dietro</strong> la superficie e non la raggiunge mai.</>)}</>,
          <>{tr(<>Picking <strong>−1</strong> is the interesting mistake: the dot product really is −1, so the slip is not in the arithmetic, it is in stopping one step early.</>, <>Scegliere <strong>−1</strong> è l'errore interessante: il prodotto scalare vale davvero −1, quindi lo scivolone non è nei conti, è nel fermarsi un passo prima.</>)}</>,
        ]}/>
      </>}
      takeaway={<>{tr(<>A raw dot product can be negative, and the physical quantity it is standing in for often cannot. Clamping is not a fudge, it is the exact place where the geometry hands off to the physics.</>, <>Un prodotto scalare grezzo può essere negativo, e spesso la grandezza fisica che rappresenta non può. Bloccare non è un trucco, è il punto esatto in cui la geometria passa la palla alla fisica.</>)}</>}
      hint={<>{tr(<>Work the components first and leave brightness out of it: <strong>L·N = L₁N₁ + L₂N₂ + L₃N₃</strong>. Then look at what the formula wraps around that number, and ask what <strong>max(something, 0)</strong> is capable of returning and what it never is.</>, <>Calcola prima le componenti e lascia fuori la luminosità: <strong>L·N = L₁N₁ + L₂N₂ + L₃N₃</strong>. Poi guarda che cosa avvolge la formula attorno a quel numero, e chiediti che cosa è capace di restituire <strong>max(qualcosa, 0)</strong> e che cosa non restituisce mai.</>)}</>}
      onAnswer={v=>{if(v){pi.clearWrong();setAns(true)}else{pi.bumpWrong(tr("If you picked −1, the arithmetic was right and you stopped at the comma. The 1 answer is a different claim: that a lamp behind a wall lights its front face.", "Se hai scelto −1, i conti erano giusti e ti sei fermato alla virgola. La risposta 1 è un'altra affermazione: che una lampada dietro un muro illumini la sua faccia anteriore."))}}}
    />
      </>},
    ]}/>
    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.11)",
        border:`1.5px solid ${pal.sage}`,fontSize:"1.3rem",color:pal.ink,lineHeight:1.85}}>{tr(<>
        Lambert published this formula in 1760, working with a candle and a sheet of paper.
        <b style={{color:pal.sageT}}> Every shadow edge you have ever seen in a game is the set of
        points where L·N crosses zero</b>, and everything darker than that edge is where it went
        negative and got clamped.
      </>, <>Lambert pubblicò questa formula nel 1760, lavorando con una candela e un foglio di carta.<b style={{color:pal.sageT}}> Ogni bordo d'ombra che hai mai visto in un videogioco è l'insieme dei punti in cui L·N attraversa lo zero</b>, e tutto quello che è più scuro di quel bordo è la zona in cui è diventato negativo ed è stato azzerato.</>)}</div>
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label={tr("a·b=|a||b|cosθ · sign: same way / ⊥ / opposite · max(L·N,0) · projection · cosine similarity", "a·b=|a||b|cosθ · segno: stesso verso / ⊥ / opposti · max(L·N,0) · proiezione · similarità del coseno")}/>
      <Next dark={dark} onClick={next} label={tr("The arrow that rises out of the plane →", "La freccia che esce dal piano →")}/>
    </motion.div>}
  </>
}

function G3D_S4({next,dark}){
  const figRef = useRef(null), figK = useFigK(figRef)
  const pal=P(dark)
  const[theta,setTheta]=useState(65)
  const[guess,setGuess]=useState(null)
  const[ans,setAns]=useState(null)
  const ok=ans
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",7000)},[])

  const W=300,H=250
  const iso=(x,y,z)=>[W/2+(x-y)*24,200-(x+y)*11-z*13]
  const rad=theta*Math.PI/180
  const bx3=Math.cos(rad)*3,by3=Math.sin(rad)*3
  const crossMag=Math.abs(Math.sin(rad))
  const crossZ=crossMag*9
  const area=(crossMag*9).toFixed(2)

  const O=iso(0,0,0),A=iso(3,0,0),B=iso(bx3,by3,0)
  const AB=iso(3+bx3,by3,0),CROSS=iso(0,0,crossZ)
  const AxE=iso(4.5,0,0),AyE=iso(0,4,0),AzE=iso(0,0,10)

  function Arrow({x1,y1,x2,y2,col,w,op}){
    const dx=x2-x1,dy=y2-y1,l=Math.sqrt(dx*dx+dy*dy)||1,ux=dx/l,uy=dy/l,s=11
    const lx=x2-ux*s*.65,ly=y2-uy*s*.65
    return<><line x1={x1} y1={y1} x2={lx} y2={ly} stroke={col} strokeWidth={w||3.5} strokeLinecap="round" opacity={op||1}/>
      <polygon points={`${x2},${y2} ${x2-(ux-uy*.42)*s},${y2-(uy+ux*.42)*s} ${x2-(ux+uy*.42)*s},${y2-(uy-ux*.42)*s}`} fill={col} opacity={op||1}/></>
  }

  const gridLines=[]
  for(let i=-1;i<=5;i++){gridLines.push([iso(i,-1,0),iso(i,4,0)]);gridLines.push([iso(-1,i,0),iso(4,i,0)])}

  const dax=A[0]-O[0],day=A[1]-O[1],dal=Math.sqrt(dax*dax+day*day)||1
  const dcx=CROSS[0]-O[0],dcy=CROSS[1]-O[1],dcl=Math.sqrt(dcx*dcx+dcy*dcy)||1
  const sq=9
  const sq1=[O[0]+dax/dal*sq,O[1]+day/dal*sq]
  const sq2=[sq1[0]+dcx/dcl*sq,sq1[1]+dcy/dcl*sq]
  const sq3=[O[0]+dcx/dcl*sq,O[1]+dcy/dcl*sq]


  // Pi watched this question in silence before. A miss now brings a real
  // hand on the first attempt, because a second blind guess teaches nothing.
  const pi = useCoachCompanion({ dark, wrongThreshold: 1 })

  return<>
    <CoachTakeover {...pi.takeoverProps}/>
    <SlideIntro dark={dark} beats={[{mood:"idle",eyebrow:"Coach Pi",text:tr("This is the one that hands you back an arrow instead of a number.", "Questo è quello che ti restituisce una freccia invece di un numero.")}]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}}>
      <SlideEyebrow dark={dark} color={"#c04000"}>{tr(<>Cross Product</>, <>Prodotto vettoriale</>)}</SlideEyebrow>
      <div style={{borderLeft:"5px solid #c04000",paddingLeft:"1.2rem",marginBottom:"0.9rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.82rem",fontWeight:800,color:pal.ink,lineHeight:1.22,letterSpacing:"-0.015em",marginBottom:"0.6rem"}}>{tr(<>
          Two vectors lie in a plane, and a third one rises out of it.
        </>, <>Due vettori stanno in un piano, e un terzo ne esce.</>)}</div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.9}}>{tr(<>
          The dot product gave you a <em>number</em>. The cross product gives you a{" "}
          <em>vector</em>, always perpendicular to both inputs: if{" "}
          <strong style={{color:pal.warmT}}>a</strong> and <strong style={{color:pal.sageT}}>b</strong> lie
          flat on the floor, <strong style={{color:TXT("#7050d0", dark)}}>a×b</strong> points straight up.
        </>, <>Il prodotto scalare ti dava un <em>numero</em>. Il prodotto vettoriale ti dà un <em>vettore</em>, sempre perpendicolare a entrambi i dati: se <strong style={{color:pal.warmT}}>a</strong> e <strong style={{color:pal.sageT}}>b</strong> stanno piatti sul pavimento, <strong style={{color:TXT("#7050d0", dark)}}>a×b</strong> punta dritto in su.</>)}</div>
        {/* "ALWAYS PERPENDICULAR TO BOTH" IS THE STRANGEST SENTENCE IN THE
            CHAPTER AND IT WAS STATED FLAT. Multiplying two things and getting
            back something at right angles to both of them is not what
            multiplication does anywhere else a reader has been, and the
            honest reaction is that somebody has decided this. Nobody decided
            it: once you ask for a direction that the PAIR fixes and that
            does not take sides between them, there is nowhere else for it to
            go. Saying that costs three lines and turns the slide's claim
            from a rule into a consequence. The genuinely arbitrary piece,
            which of the two ends of that line to take, is the right-hand
            rule further down, and the reader is told plainly that it is the
            one arbitrary thing here rather than left to suspect it of
            everything. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
          lineHeight:1.9,marginTop:"0.7rem"}}>
          {tr(<><b style={{color:TXT("#c04000", dark)}}>And if that sounds invented, it is worth a
          second.</b> Nothing else you multiply behaves like this. But ask for a direction that
          belongs to the <i>pair</i> and favours neither one: any direction lying in their own
          plane leans towards one of them, so every candidate inside the plane is out. What is
          left is the one line that leaves the plane, and there is exactly one.{" "}
          <b style={{color:TXT("#c04000", dark)}}>Perpendicular is not a choice somebody made,
          it is the only thing still standing.</b></>, <><b style={{color:TXT("#c04000", dark)}}>E se ti sembra inventato, vale la pena fermarsi un secondo.</b> Nient'altro che moltiplichi si comporta così. Ma chiedi una direzione che appartenga alla <i>coppia</i> e non favorisca nessuno dei due: qualunque direzione che stia nel loro piano pende verso uno dei due, quindi ogni candidato dentro il piano è escluso. Quello che resta è l'unica retta che esce dal piano, e ce n'è esattamente una. <b style={{color:TXT("#c04000", dark)}}>Perpendicolare non è una scelta fatta da qualcuno, è l'unica cosa rimasta in piedi.</b></>)}
        </div>
      </div>
    </motion.div>

    {/* The magnitude formula leads, with the live area under it in the colour
        of the parallelogram it measures. The "parallel gives none,
        perpendicular gives the maximum" clauses are the pair of end-cards
        below, and dragging is a pill. */}
    <Hero dark={dark} sub={<>= {area}</>} subCol={"#c04000"}>{tr(<>
      | <span style={{color:pal.warmT}}>a</span> × <span style={{color:pal.sageT}}>b</span> | = |a||b| sin<span style={{color:pal.sandT}}>θ</span></>, <>| <span style={{color:pal.warmT}}>a</span> × <span style={{color:pal.sageT}}>b</span> | = |a||b| sin<span style={{color:pal.sandT}}>θ</span></>)}
    </Hero>


    <div style={{marginBottom:"0.8rem"}}>
      <DoPill dark={dark} col={"#c04000"}>{tr(<>Rotate b</>, <>Ruota b</>)}</DoPill>
    </div>

    {/* A route: the way on names where it goes, one beat fills the
        screen, and nothing waits below the fold. */}
    <Path stack dark={dark} col={pal.sage} beats={[
      {node:<>
    <div style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",border:"2px solid rgba(192,64,0,0.45)",boxShadow:dark?"0 8px 32px rgba(192,64,0,0.18)":"0 6px 24px rgba(192,64,0,0.1)"}}>
      <div style={{background:dark?"linear-gradient(135deg,#1c0800,#341408)":"linear-gradient(135deg,#6a1c00,#a03010)",padding:"0.6rem 1.1rem",display:"flex",justifyContent:"space-between",alignItems:"center"}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",color:"rgba(255,255,255,0.6)"}}>{tr(<>a=(3,0,0) fixed</>, <>a=(3,0,0) fisso</>)}</div>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",color:"#fff",fontWeight:700}}>θ={theta}°</div>
      </div>
      <div style={{background:dark?"#100a06":"#fdf8f4"}}>
        {/* The one thing the cards below cannot show is that the number they
            print is an AREA on the floor and that the arrow is standing on
            it. So the description puts the parallelogram and the rising
            arrow in the same breath, and at the two ends of the gauge it
            says what has collapsed rather than quoting a zero. */}
        <svg ref={figRef} role="img" aria-label={tr(`Two arrows lying flat on the floor of a three-dimensional grid, both leaving the origin: an orange one, a, running three units along x, and a green one, b, the same length turned ${theta} degrees away from it with an arc drawn between them. ${crossMag>0.03?`The parallelogram they span is shaded in between and covers ${area} square units of floor, and a purple arrow, a cross b, rises straight up out of it, growing and shrinking with that area, with a small square marking that it stands square to a.`:`They lie along one another, so the parallelogram between them has flattened to a line with no area, and no purple arrow rises at all: a cross b is nothing.`}`, `Due frecce piatte sul pavimento di una griglia tridimensionale, entrambe in partenza dall'origine: una arancione, a, lunga tre unità lungo x, e una verde, b, della stessa lunghezza ruotata di ${theta} gradi rispetto a lei con un arco tracciato tra le due. ${crossMag>0.03?`Il parallelogramma che formano è ombreggiato in mezzo e copre ${area} unità quadrate di pavimento, e una freccia viola, a vettor b, esce dritta in su, crescendo e calando con quell'area, con un quadratino che segna che sta ad angolo retto con a.`:`Stanno una sull'altra, quindi il parallelogramma tra loro si è schiacciato in un segmento senza area, e non sale nessuna freccia viola: a vettor b è nullo.`}`)}
          viewBox={`0 0 ${W} ${H}`} width="100%" style={{display:"block"}}>
          {gridLines.map(([[x1,y1],[x2,y2]],i)=><line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke="rgba(128,128,128,0.055)" strokeWidth={1}/>)}
          {[[O,AxE,pal.warm],[O,AyE,pal.sage],[O,AzE,"#7050d0"]].map(([p1,p2,col],i)=><line key={i} x1={p1[0]} y1={p1[1]} x2={p2[0]} y2={p2[1]} stroke={col} strokeWidth={1.8} opacity={0.32}/>)}
          <circle cx={O[0]} cy={O[1]} r={5} fill={dark?"rgba(255,255,255,0.4)":"rgba(0,0,0,0.28)"}/>
          {crossMag>0.03&&<polygon points={`${O[0]},${O[1]} ${A[0]},${A[1]} ${AB[0]},${AB[1]} ${B[0]},${B[1]}`} fill="#c04000" opacity={0.05+crossMag*0.12}/>}
          {crossMag>0.03&&<><line x1={A[0]} y1={A[1]} x2={AB[0]} y2={AB[1]} stroke={pal.sage} strokeWidth={1.5} strokeDasharray="5,3" opacity={0.28}/><line x1={B[0]} y1={B[1]} x2={AB[0]} y2={AB[1]} stroke={pal.warm} strokeWidth={1.5} strokeDasharray="5,3" opacity={0.28}/></>}
          {/* The slide is built around θ: the readout names it, the formula
              uses it, the slider sets it, so something on screen has to draw
              it or θ is a number with no referent and the growing
              parallelogram looks unrelated to it. The arc is the real angle,
              a genuine arc in the z=0 plane from a's direction to b's, run
              through the same iso projection, and it wears pal.sand, which
              means "the angle" and nothing else on this slide. */}
          {(()=>{
            const arcR=1.35
            const pts=Array.from({length:26},(_,i)=>{
              const ang=rad*i/25
              const p=iso(arcR*Math.cos(ang),arcR*Math.sin(ang),0)
              return`${p[0].toFixed(1)},${p[1].toFixed(1)}`
            }).join(" ")
            const lp=iso(1.95*Math.cos(rad/2),1.95*Math.sin(rad/2),0)
            return<>
              <polyline points={pts} fill="none" stroke={pal.sand} strokeWidth={2.2} opacity={0.9}/>
              <text x={lp[0]} y={lp[1]+5} fontSize={figPx(12.2, figK, 15)} fontFamily="DM Mono"
                fill={TXT(pal.sand, dark)} fontWeight={700} textAnchor="middle">{theta}°</text>
            </>
          })()}
          <Arrow x1={O[0]} y1={O[1]} x2={B[0]} y2={B[1]} col={pal.sage} w={4}/>
          <Arrow x1={O[0]} y1={O[1]} x2={A[0]} y2={A[1]} col={pal.warm} w={4}/>
          {crossMag>0.03&&<>
            <line x1={O[0]} y1={O[1]} x2={iso(0,0,9.6)[0]} y2={iso(0,0,9.6)[1]} stroke="#7050d0" strokeWidth={1} strokeDasharray="3,4" opacity={0.2}/>
            <Arrow x1={O[0]} y1={O[1]} x2={CROSS[0]} y2={CROSS[1]} col="#7050d0" w={crossMag>0.5?5:4} op={0.35+crossMag*0.65}/>
            {crossMag>0.28&&<polyline points={`${sq1[0]},${sq1[1]} ${sq2[0]},${sq2[1]} ${sq3[0]},${sq3[1]}`} fill="none" stroke="#7050d0" strokeWidth={1.5} opacity={0.5}/>}
          </>}
          <text x={A[0]+12} y={A[1]+5} fontSize={figPx(12.2, figK, 15)} fontFamily="DM Mono" fill={TXT(pal.warm, dark)} fontWeight={700}>a</text>
          <text x={CROSS[0]+12} y={CROSS[1]+4} fontSize={figPx(12.2, figK, 13)} fontFamily="DM Mono" fill="#7050d0" fontWeight={700} opacity={crossMag>0.1?1:0.15}>a×b</text>
          {/* Ticks on the z axis, so "the arrow’s length IS the area" is a
              claim the reader can check against the number in the card
              rather than one they have to take. */}
          {[3,6,9].map(v=>{const p=iso(0,0,v);return<g key={v}>
            <line x1={p[0]-4} y1={p[1]} x2={p[0]+4} y2={p[1]} stroke="#7050d0" strokeWidth={1.4} opacity={0.4}/>
            <text {...figHalo(dark?"#100a06":"#fdf8f4")} x={p[0]-8} y={p[1]+4} fontSize={figPx(12.2, figK, 11)} fontFamily="DM Mono"
              fill={TXT("#7050d0", dark)} opacity={0.65} textAnchor="end">{v}</text>
          </g>})}
          <text x={B[0]+(B[0]>O[0]?14:-38)} y={B[1]+(B[1]<O[1]?-8:14)} fontSize={figPx(12.2, figK, 15)} fontFamily="DM Mono" fill={pal.sage} fontWeight={700}>b</text>
          {[[AxE,7,5,"x",pal.warm],[AyE,-18,5,"y",pal.sage],[AzE,6,-5,"z","#7050d0"]].map(([pt,dx,dy,l,col],i)=><text key={i} x={pt[0]+dx} y={pt[1]+dy} fontSize={figPx(12.2, figK, 12)} fontFamily="DM Mono" fill={TXT(col, dark)} fontWeight={700}>{l}</text>)}
        </svg>
      </div>
      {/* Area and |a×b| are one object, with a gradient seam running orange
          to purple and an = sitting on it, and they flash together on every
          change because they can never disagree; the line underneath says
          what the join means. Split into three equal cells, two of them print
          the same number under two different headings and the one identity
          this slide exists to demonstrate reads as a duplicated column. The
          angle keeps its own cell. */}
      <div style={{borderTop:"1px solid rgba(192,64,0,0.2)",padding:"0.5rem 0.6rem 0.55rem",
        background:dark?"rgba(0,0,0,0.18)":"rgba(0,0,0,0.025)"}}>
        <div style={{display:"flex",alignItems:"stretch",gap:"0.45rem"}}>
          <div style={{flex:"0 0 76px",borderRadius:12,padding:"0.4rem 0.25rem",textAlign:"center",
            background:dark?`${pal.sand}14`:`${pal.sand}0d`,border:`1.5px solid ${pal.sand}55`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",color:pal.sandT,fontWeight:700,marginBottom:"0.06rem"}}>{tr(<>angle θ</>, <>angolo θ</>)}</div>
            <motion.div key={theta} initial={{scale:1.18}} animate={{scale:1}}
              style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",color:pal.sandT,fontWeight:800}}>{theta}°</motion.div>
          </div>
          <motion.div key={area}
            initial={{boxShadow:"0 0 0 3px rgba(192,64,0,0.5)"}}
            animate={{boxShadow:"0 0 0 3px rgba(192,64,0,0)"}}
            transition={{duration:0.55}}
            style={{flex:1,borderRadius:12,padding:1.5,
              background:"linear-gradient(90deg,#c04000,#7050d0)"}}>
            <div style={{position:"relative",borderRadius:9.5,display:"grid",gridTemplateColumns:"1fr 1fr",
              background:dark?"#140d08":"#fffaf6"}}>
              {[{col:"#c04000",label:tr("area", "area")},{col:"#7050d0",label:tr("|a×b|", "|a×b|")}].map(({col,label})=>(
                <div key={label} style={{padding:"0.4rem 0.2rem",textAlign:"center"}}>
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",color:TXT(col, dark),fontWeight:700,opacity:0.85,marginBottom:"0.06rem"}}>{label}</div>
                  <motion.div key={area} initial={{scale:1.18}} animate={{scale:1}}
                    style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",color:TXT(col, dark),fontWeight:800}}>{area}</motion.div>
                </div>
              ))}
              {/* The centring lives on a plain wrapper: framer builds its own
                  transform from scale and would drop a translate(-50%,-50%)
                  written into the animated element's style. */}
              <div style={{position:"absolute",left:"50%",top:"50%",transform:"translate(-50%,-50%)"}}>
                <motion.div key={area} initial={{scale:1.35}} animate={{scale:1}}
                  style={{width:24,height:24,borderRadius:12,display:"flex",alignItems:"center",justifyContent:"center",
                    background:"linear-gradient(90deg,#c04000,#7050d0)",
                    fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,color:"#fff",
                    boxShadow:dark?"0 0 0 2.5px #140d08":"0 0 0 2.5px #fffaf6"}}>=</motion.div>
              </div>
            </div>
          </motion.div>
        </div>
        {/* THE CLAIM AND ITS PROOF WERE ONE PARAGRAPH. The two cells above
            are showing the reader a coincidence; the first line says it is
            not one, the second says why, and run together the why arrives
            after the eye has already left. The claim now carries ink and a
            little more size, because it is the point of the whole panel. */}
        <div style={{marginTop:"0.42rem",padding:"0 0.15rem",display:"flex",
          flexDirection:"column",gap:"0.3rem"}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
            lineHeight:1.55}}>{tr(<>
            One number under two names. The length of that arrow is not close to the
            area of the patch below it, it <em>is</em> that area, which is why the two
            cells can only ever move together.
          </>, <>Un numero con due nomi. La lunghezza di quella freccia non è vicina all'area della zona sotto di lei, <em>è</em> quell'area, ed è per questo che le due caselle possono solo muoversi insieme.</>)}</div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.12rem",color:pal.ink,
            lineHeight:1.6}}>{tr(<>
            And it has to be. A parallelogram’s area is base times height: the base is{" "}
            <b style={{color:pal.sandT}}>|a|</b>, and the height is not |b| but the part of
            b standing square to a, which is <b style={{color:pal.sandT}}>|b|·sinθ</b>.
          </>, <>E deve esserlo. L'area di un parallelogramma è base per altezza: la base è <b style={{color:pal.sandT}}>|a|</b>, e l'altezza non è |b| ma la parte di b che sta ad angolo retto con a, cioè <b style={{color:pal.sandT}}>|b|·sinθ</b>.</>)}</div>
        </div>
      </div>
      <div style={{padding:"0.65rem 1rem",background:dark?"rgba(0,0,0,0.2)":"rgba(0,0,0,0.04)",borderTop:"1px solid rgba(192,64,0,0.1)"}}>
        <div style={{display:"flex",justifyContent:"space-between",fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",color:TXT("#c04000", dark),marginBottom:"0.22rem"}}>{tr(<><span>0° parallel</span><span style={{fontWeight:800,fontSize:"1.2rem",color:pal.sandT}}>θ={theta}°</span><span>180°</span></>, <><span>0° paralleli</span><span style={{fontWeight:800,fontSize:"1.2rem",color:pal.sandT}}>θ={theta}°</span><span>180°</span></>)}</div>
        <DragGauge value={theta} onChange={setTheta} min={0} max={180} step={3} dark={dark} accent="#c04000" pulse
          ariaLabel={tr("angle between the two vectors, in degrees", "angolo tra i due vettori, in gradi")} valueText={tr(`${theta} degrees`, `${theta} gradi`)}/>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,marginTop:"0.3rem",lineHeight:1.5}}>
          {theta===0?tr("Lined up. No parallelogram, nothing to measure.", "Allineati. Nessun parallelogramma, niente da misurare."):theta===90?tr("90°. Biggest parallelogram there is, biggest cross product. ✓", "90°. Il parallelogramma più grande che ci sia, il prodotto vettoriale più grande. ✓"):theta===180?tr("Pointing opposite ways, and it collapses to nothing again.", "Puntano in versi opposti, e si riduce di nuovo a niente."):theta<90?tr(`sin(${theta}°)=${Math.sin(rad).toFixed(3)}, growing.`, `sin(${theta}°)=${Math.sin(rad).toFixed(3).replace(".", ",")}, in crescita.`):tr(`sin(${theta}°)=${Math.sin(rad).toFixed(3)}, shrinking.`, `sin(${theta}°)=${Math.sin(rad).toFixed(3).replace(".", ",")}, in calo.`)}
        </div>
        {/* Three chips: what the slider changes, what to watch, what it
            proves. */}
      </div>
    </div>

    <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(190px,100%),1fr))",gap:"0.5rem",marginBottom:"0.9rem"}}>
      {[{col:"#c04000",label:tr("magnitude", "modulo"),val:"|a×b|=|a||b|sinθ",desc:tr("area of the parallelogram", "area del parallelogramma")},{col:"#7050d0",label:tr("direction", "direzione"),val:tr("right-hand rule", "regola della mano destra"),desc:tr("⊥ to both a and b", "⊥ sia ad a sia a b")}].map(({col,label,val,desc})=>(
        <div key={label} style={{borderRadius:12,padding:"0.75rem 0.95rem",background:dark?`${col}0d`:`${col}08`,border:`1.5px solid ${col}35`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",color:TXT(col, dark),fontWeight:700,textTransform:"uppercase",marginBottom:"0.2rem"}}>{label}</div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",color:TXT(col, dark),fontWeight:700,marginBottom:"0.18rem"}}>{val}</div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink2,lineHeight:1.5}}>{desc}</div>
        </div>
      ))}
    </div>

    {/* THE SIX PRODUCTS, WHICH THE CHAPTER ASKS THE READER TO ACCEPT WHOLE.
        This slide does two excellent things: it shows that leaving the plane
        is forced, and it shows that the length IS the area. It never touches
        the component formula, which is the thing the reader actually has to
        write down, and which looks like six products in an order somebody
        rolled dice for. A reader at this point is holding two questions: why
        that pattern, and how am I supposed to remember it.

        There is a clean answer and it is already in their hands. Each slot is
        ad − bc on the two coordinates the slot leaves out, which Systems
        taught them as the determinant and showed them was an AREA. So the
        cross product is the triple of shadow areas on the three coordinate
        planes, which also explains why its length comes out as an area at
        all. Nothing to memorise after that. _TEACHING_STANDARD rule 13. */}
    <div style={{borderRadius:12,marginBottom:"0.9rem",padding:"0.8rem 0.95rem",
      border:`1.5px dashed ${TXT("#7050d0", dark)}66`,
      background:dark?"rgba(112,80,208,0.1)":"rgba(112,80,208,0.045)"}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",fontWeight:800,
        letterSpacing:"0.1em",textTransform:"uppercase",color:TXT("#7050d0", dark),
        marginBottom:"0.35rem"}}>{tr(<>
        Those six products in the formula
      </>, <>Quei sei prodotti nella formula</>)}</div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.25rem",color:pal.ink,
        lineHeight:1.72}}>{tr(<>
        Written out, <b style={{fontFamily:"'DM Mono',monospace"}}>a × b = (a₂b₃−a₃b₂,
        a₃b₁−a₁b₃, a₁b₂−a₂b₁)</b> looks like six products in an order somebody drew out of a
        hat, and it is the one part of this slide you have to put on paper.{" "}
        <b style={{color:TXT("#7050d0", dark)}}>It is the same thing three times, and you
        already own it.</b> Each slot ignores its own coordinate and crosses the other two:
        </>, <>Scritto per esteso, <b style={{fontFamily:"'DM Mono',monospace"}}>a × b = (a₂b₃−a₃b₂, a₃b₁−a₁b₃, a₁b₂−a₂b₁)</b> sembra sei prodotti in un ordine che sembra estratto a sorte, ed è l'unica parte di questa slide che devi mettere su carta. <b style={{color:TXT("#7050d0", dark)}}>È la stessa cosa tre volte, e ce l'hai già.</b> Ogni posto ignora la propria coordinata e incrocia le altre due:</>)}{/* THREE SLOTS, THREE WALLS. The paragraph under these lines says
            each slot is the area of the shadow the two arrows cast on one
            of the three coordinate planes, which is three little pictures
            and was three clauses. Each line keeps its own wall beside it,
            with the patch on it, so "flatten the pair against the far
            wall" is a thing the reader has already seen by the time they
            read it. */}
        <div style={{marginTop:"0.45rem",display:"flex",flexDirection:"column",gap:"0.3rem"}}>
          {[{k:"slot x",f:tr("forget the x’s", "dimentica le x"),v:"a₂b₃ − a₃b₂",w:"yz"},
            {k:"slot y",f:tr("forget the y’s", "dimentica le y"),v:"a₃b₁ − a₁b₃",w:"zx"},
            {k:"slot z",f:tr("forget the z’s", "dimentica le z"),v:"a₁b₂ − a₂b₁",w:"xy"}].map(({k,f,v,w})=>(
            /* No wrapping on the ROW: the mono line is wider than a phone
               leaves beside a glyph, so a wrapping row put the whole line
               underneath its own wall. The text column wraps inside itself
               instead and the wall stays at its left. A {comment} in this
               position is not a JSX child, it is an empty object literal
               sitting in front of the element. */
            <div key={k} style={{display:"flex",alignItems:"flex-start",gap:"0.6rem"}}>
              <svg viewBox="0 0 40 40" role="img"
                aria-label={tr(`the ${w} wall, with the patch the two arrows cast on it`, `la parete ${w}, con la zona che le due frecce ci proiettano sopra`)}
                style={{width:34,height:34,flexShrink:0}}>
                <rect x="3" y="3" width="34" height="34" rx="4" fill="none"
                  stroke={pal.bdr} strokeWidth="1.6"/>
                <polygon points="10,28 17,13 32,13 25,28" fill={`${"#7050d0"}33`}
                  stroke={"#7050d0"} strokeWidth="1.6"/>
              </svg>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.08rem",
                color:pal.ink,minWidth:0,flex:"1 1 0",lineHeight:1.5}}>
                {k}: {f} → {v}
              </span>
            </div>
          ))}
        </div>
        <div style={{marginTop:"0.5rem"}}>{tr(<>
          Every line is <b style={{fontFamily:"'DM Mono',monospace"}}>ad − bc</b> on a pair of
          coordinates, which is the determinant Systems of Equations spent a slide on, and that
          slide’s whole point was that <b style={{color:TXT("#7050d0", dark)}}>ad − bc is an
          area</b>. So each slot is the area of the shadow the two arrows cast on one of the
          three coordinate planes: flatten the pair against the far wall, measure the patch,
          write it down, and do it for all three walls.
        </>, <>Ogni riga è <b style={{fontFamily:"'DM Mono',monospace"}}>ad − bc</b> su una coppia di coordinate, cioè il determinante a cui Sistemi di equazioni ha dedicato una slide, e il senso di quella slide era che <b style={{color:TXT("#7050d0", dark)}}>ad − bc è un'area</b>. Quindi ogni posto è l'area dell'ombra che le due frecce proiettano su uno dei tre piani coordinati: schiaccia la coppia contro la parete in fondo, misura la zona, scrivila, e fallo per tutte e tre le pareti.</>)}</div>
        <div style={{marginTop:"0.5rem"}}>{tr(<>
          Which is why the length of the whole thing came out as an area and not as something
          else, and why the middle line looks back to front. It is not: read the three in the
          cyclic order x, y, z, x and each line takes the next two in turn, so the y slot gets
          z then x. <b style={{color:TXT("#7050d0", dark)}}>Nothing here is left to
          memorise.</b></>, <>Ed è per questo che la lunghezza del tutto è venuta un'area e non qualcos'altro, e che la riga in mezzo sembra al contrario. Non lo è: leggi le tre nell'ordine ciclico x, y, z, x e ogni riga prende le due successive a turno, quindi il posto della y prende z e poi x. <b style={{color:TXT("#7050d0", dark)}}>Qui non resta niente da imparare a memoria.</b></>)}
        </div>
      </div>
    </div>
    {/* These two end-cards are the verdict on the drag below, not an
        announcement above it: stating that parallel gives nothing and
        perpendicular gives the maximum before the gauge is touched leaves the
        drag with nothing left to find. The parallel card carries a real hue,
        because in pal.ink2 it reads as a disabled brown-grey panel beside a
        hot orange one rather than as the other end of the same curve. */}
    <div style={{borderRadius:12,marginBottom:"0.8rem",padding:"0.8rem 1rem 0.9rem",
      border:"2px solid #c04000",
      background:dark?"rgba(192,64,0,0.13)":"rgba(192,64,0,0.11)"}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
        letterSpacing:"0.12em",textTransform:"uppercase",color:TXT("#c04000", dark),marginBottom:"0.35rem"}}>{tr(<>
        Now say why
      </>, <>Ora di' perché</>)}</div>
      {/* The question used to ask which function puts the peak at square on,
          and sin θ is printed three times higher up this slide: in the hero,
          in the MAGNITUDE card and in the readout under the gauge. So it asks
          about the far end of the swing instead, where sine has its other
          zero. Nothing on the slide states what happens there, "opposite is
          as far apart as two arrows get" is a reading a careful person can
          hold, and the gauge settles it in one drag. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,
        color:pal.ink,lineHeight:1.45,marginBottom:"0.7rem"}}>{tr(<>
        Take θ the whole way to 180°, where the two arrows point opposite ways, as far apart as
        the gauge can put them. <em>What is the shaded area doing by the time you get there?</em></>, <>Porta θ fino a 180°, dove le due frecce puntano in versi opposti, lontane quanto l'indicatore le può mettere. <em>Che cosa sta facendo l'area ombreggiata quando ci arrivi?</em></>)}
      </div>
      {/* Both options stay, as on the lighting slide. */}
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(170px, 100%), 1fr))",gap:"0.5rem"}}>
          {[{k:"parallel",t:tr("Nothing is left of it: two arrows along one line span no parallelogram, the same way round or opposite", "Non ne resta niente: due frecce lungo una retta non formano nessun parallelogramma, nello stesso verso o opposte")},
            {k:"perp",t:tr("It is as big as it gets: the two are as far apart as they can be, so the spread between them is widest", "È più grande che mai: le due sono lontane quanto possono, quindi l'apertura tra loro è massima")}].map(({k,t})=>(
            <motion.button key={k} whileHover={guess?{}:{y:-2,scale:1.02}} whileTap={{scale:0.97}}
              onClick={()=>{if(!guess)setGuess(k)}}
              style={{padding:"0.75rem 0.85rem",borderRadius:12,cursor:guess?"default":"pointer",
                border:`2px solid ${guess&&k==="parallel"?"#2D5A4E":"#c04000"}`,
                background:guess===k?(dark?"rgba(192,64,0,0.34)":"rgba(192,64,0,0.2)"):dark?"rgba(192,64,0,0.2)":"rgba(192,64,0,0.1)",
                opacity:guess&&guess!==k&&k!=="parallel"?0.5:1,
                color:pal.ink,fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:700,
                lineHeight:1.4,textAlign:"left"}}>
              {guess?(k==="parallel"?"✓ ":guess===k?"✗ ":""):""}{t}</motion.button>
          ))}
        </div>
      {guess!==null&&<motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}} style={{marginTop:"0.7rem"}}>
          {/* Two fixed columns, and "perpendicular · your call" in monospace
              would not fit one: a 1fr track cannot go under its own
              min-content, so the pair pushed the page 36px sideways at 320.
              They stack wherever a column would fall under 170px. */}
          <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(170px,100%),1fr))",gap:"0.5rem",marginBottom:"0.6rem"}}>
            {[
              {col:pal.sage,head:tr("along one line", "lungo una retta"),text:tr("nothing between them, so no parallelogram and no cross product, at 0° and at 180° alike", "niente tra loro, quindi nessun parallelogramma e nessun prodotto vettoriale, a 0° come a 180°"),picked:guess==="parallel"},
              {col:"#c04000",head:tr("perpendicular", "perpendicolari"),text:tr("biggest parallelogram, biggest cross product", "il parallelogramma più grande, il prodotto vettoriale più grande"),picked:guess==="perp"},
            ].map(({col,head,text,picked})=>(
              <div key={head} style={{borderRadius:12,padding:"0.6rem 0.8rem",minWidth:0,
                border:`2px solid ${col}`,background:dark?`${col}20`:`${col}12`,
                boxShadow:picked?`0 0 0 2.5px ${col}66`:"none"}}>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
                  color:TXT(col, dark),marginBottom:"0.2rem"}}>{head}{picked?tr(" · your call", " · la tua risposta"):""}</div>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
                  color:pal.ink,lineHeight:1.5}}>{text}</div>
              </div>
            ))}
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.6}}>
            {guess==="parallel"
              ?<>{tr(<>Right. sin 180° = 0, exactly as sin 0° is, so the area is gone at both ends of the
                swing. Far apart in angle is the dot product’s business, and that is at its most
                negative here; the cross product asks how much of a plane the pair opens up, and
                two arrows along one line open up none of it.</>, <>Giusto. sin 180° = 0, esattamente come sin 0°, quindi l'area sparisce a entrambi gli estremi dell'oscillazione. Lontani come angolo è affare del prodotto scalare, che qui è al suo valore più negativo; il prodotto vettoriale chiede quanto piano apre la coppia, e due frecce lungo una retta non ne aprono per niente.</>)}</>
              :<>{tr(<>Not this one. Opposite really is as far apart as two directions get, but the area
                measures the plane the pair opens up, and arrows lying along one line open up none
                of it whichever way round they point. sin 180° = 0, exactly as sin 0° is.</>, <>Non questa. Opposti è davvero il massimo della distanza tra due direzioni, ma l'area misura il piano che la coppia apre, e frecce che stanno lungo una retta non ne aprono per niente, in qualunque verso puntino. sin 180° = 0, esattamente come sin 0°.</>)}</>}
          </div>
        </motion.div>}
    </div>

      </>},
      {cue:tr("How this and the dot product are one measurement", "Come questo e il prodotto scalare sono un'unica misura"), node:<>
    {/* ── Dot and cross are one measurement split in two: both are built from
        |a||b| and the angle, one takes the cosine and one takes the sine.
        Taught as two separate machines on two separate slides, the two "zero"
        cases look arbitrary; together, that single observation explains every
        fact the module states about either of them and turns "which one
        applies" from a recalled rule into a question about what is being
        detected. The identity below is (a·b)² + |a×b|² = |a|²|b|²(cos²θ +
        sin²θ) = |a|²|b|². */}
    <div style={{borderRadius:16,overflow:"hidden",marginBottom:"0.95rem",
      border:`2px solid ${pal.sand}`,
      boxShadow:dark?`0 8px 30px ${pal.sand}22`:`0 6px 22px ${pal.sand}18`}}>
      <div style={{padding:"0.8rem 1.1rem",background:dark?`${pal.sand}16`:`${pal.sand}0b`}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
          letterSpacing:"0.12em",textTransform:"uppercase",color:pal.sandT,marginBottom:"0.4rem"}}>{tr(<>
          Dot and cross are not two tools
        </>, <>Scalare e vettoriale non sono due strumenti</>)}</div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",fontWeight:800,
          color:pal.ink,lineHeight:1.32}}>{tr(<>
          They are one measurement, split into its cosine half and its sine half.
        </>, <>Sono un'unica misura, divisa nella sua metà coseno e nella sua metà seno.</>)}</div>
      </div>
      <div className="kaus-cardx" style={{padding:"0.9rem 1.1rem",background:dark?"rgba(0,0,0,0.16)":"rgba(255,255,255,0.96)"}}>
        <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(230px, 100%), 1fr))",gap:"0.5rem",
          marginBottom:"0.8rem"}}>
          {[
            {col:"#7050d0",eq:"a · b = |a||b| cos θ",q:tr("how much do they agree?", "quanto sono d'accordo?"),
             zero:tr("zero when perpendicular", "zero quando sono perpendicolari"),out:tr("gives a number", "dà un numero"),
             use:tr("Reach for it to test alignment: lighting, similarity, projecting one thing onto another.", "Usalo per provare l'allineamento: illuminazione, somiglianza, proiettare una cosa su un'altra.")},
            {col:"#c04000",eq:"|a × b| = |a||b| sin θ",q:tr("how much do they differ?", "quanto sono diversi?"),
             zero:tr("zero when parallel", "zero quando sono paralleli"),out:tr("gives a vector", "dà un vettore"),
             use:tr("Reach for it to test spread: areas, surface normals, torque, anything needing a fresh perpendicular direction.", "Usalo per provare l'apertura: aree, normali alle superfici, momento torcente, qualunque cosa richieda una nuova direzione perpendicolare.")},
          ].map(({col,eq,q,zero,out,use})=>(
            <div key={eq} style={{borderRadius:12,padding:"0.8rem 0.95rem",
              border:`2px solid ${col}`,background:dark?`${col}12`:`${col}08`}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:800,
                color:TXT(col, dark),marginBottom:"0.35rem"}}>{eq}</div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:800,
                color:pal.ink,lineHeight:1.35,marginBottom:"0.45rem"}}>{q}</div>
              <div style={{display:"flex",flexWrap:"wrap",gap:"0.35rem",marginBottom:"0.45rem"}}>
                {[zero,out].map(t=>(
                  <span key={t} style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",
                    fontWeight:700,color:TXT(col, dark),padding:"0.2rem 0.6rem",borderRadius:999,
                    border:`1.5px solid ${col}66`}}>{t}</span>
                ))}
              </div>
              <div style={{fontSize:"1.2rem",color:pal.ink2,lineHeight:1.6}}>{use}</div>
            </div>
          ))}
        </div>
        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75,marginBottom:"0.7rem"}}>{tr(<>
          Read side by side, the two “zero” rules stop being a pair of things to keep straight.
          <b style={{color:pal.sandT}}> Cosine is zero where sine is largest and the other way round</b>,
          so a dot product of zero and a cross product of zero can never happen at the same time
          for two vectors that are actually there.
        </>, <>Lette una accanto all'altra, le due regole dello "zero" smettono di essere una coppia di cose da non confondere.<b style={{color:pal.sandT}}> Il coseno è zero dove il seno è massimo e viceversa</b>, quindi un prodotto scalare nullo e un prodotto vettoriale nullo non possono mai succedere insieme per due vettori che esistono davvero.</>)}</div>
        <div style={{textAlign:"center",padding:"0.8rem 0.9rem",borderRadius:12,marginBottom:"0.7rem",
          background:dark?`${pal.sand}14`:`${pal.sand}09`,border:`1.5px solid ${pal.sand}`}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.12rem",color:pal.ink2,marginBottom:"0.25rem"}}>{tr(<>
            and because cos²θ + sin²θ = 1, the two halves always add back up
          </>, <>e siccome cos²θ + sin²θ = 1, le due metà si ricompongono sempre</>)}</div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:800,
            color:pal.ink,lineHeight:1.35}}>
            (<span style={{color:TXT("#7050d0", dark)}}>a · b</span>)² + |<span style={{color:TXT("#c04000", dark)}}>a × b</span>|² = |a|²|b|²
          </div>
        </div>
        <div style={{paddingTop:"0.6rem",borderTop:`1px solid ${pal.bdr}`,
          fontSize:"1.2rem",color:pal.ink,lineHeight:1.7}}>{tr(<>
          So knowing both tells you everything there is to know about how two vectors sit relative
          to each other, and <strong style={{color:pal.warmT}}>knowing only one never quite does</strong>. That is why graphics code so often
          computes both about the same pair.
        </>, <>Quindi conoscerli entrambi ti dice tutto quello che c'è da sapere su come stanno due vettori uno rispetto all'altro, e <strong style={{color:pal.warmT}}>conoscerne uno solo non basta mai del tutto</strong>. È per questo che il codice di grafica calcola così spesso entrambi sulla stessa coppia.</>)}</div>
      </div>
    </div>

    {/* The right-hand rule is spelled out rather than printed as a two-word
        label, and the order-matters consequence, which is the thing that
        actually catches people out, is stated. */}
    <div style={{borderRadius:16,overflow:"hidden",marginBottom:"0.95rem",
      border:"2px solid #7050d0",
      boxShadow:dark?"0 8px 30px rgba(112,80,208,0.2)":"0 6px 22px rgba(112,80,208,0.14)"}}>
      <div style={{padding:"0.8rem 1.1rem",background:dark?"rgba(112,80,208,0.14)":"rgba(112,80,208,0.11)"}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
          letterSpacing:"0.12em",textTransform:"uppercase",color:TXT("#7050d0", dark),marginBottom:"0.4rem"}}>{tr(<>
          Up, or down? The rule that decides
        </>, <>Su o giù? La regola che decide</>)}</div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",fontWeight:800,
          color:pal.ink,lineHeight:1.32}}>{tr(<>
          Two vectors that do not lie along one line leave exactly two perpendicular directions
          open, and the order picks one.
        </>, <>Due vettori che non stanno lungo una retta lasciano aperte esattamente due direzioni perpendicolari, e l'ordine ne sceglie una.</>)}</div>
      </div>
      <div className="kaus-cardx" style={{padding:"0.9rem 1.1rem",background:dark?"rgba(0,0,0,0.16)":"rgba(255,255,255,0.96)"}}>
        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75,marginBottom:"0.7rem"}}>{tr(<>
          Point the fingers of your <b style={{color:TXT("#7050d0", dark)}}>right</b> hand along
          <b style={{color:pal.warmT}}> a</b>, curl them towards <b style={{color:pal.sageT}}>b</b>,
          and your thumb points along <b style={{color:TXT("#7050d0", dark)}}>a × b</b>. Do it again with the
          two in the other order and your thumb ends up pointing the opposite way.
        </>, <>Punta le dita della mano <b style={{color:TXT("#7050d0", dark)}}>destra</b> lungo<b style={{color:pal.warmT}}> a</b>, piegale verso <b style={{color:pal.sageT}}>b</b>, e il pollice punta lungo <b style={{color:TXT("#7050d0", dark)}}>a × b</b>. Rifallo con i due nell'ordine opposto e il pollice finisce per puntare dall'altra parte.</>)}</div>
        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75,marginBottom:"0.7rem"}}>
          {tr(<><b style={{color:TXT("#7050d0", dark)}}>If using your hand to settle a piece of
          mathematics feels like a cheat, you have found the one arbitrary thing on this
          slide.</b> That the answer leaves the plane is forced. Which of the two ends of that
          line to call positive is not, and nothing in the mathematics prefers either. So the
          world agreed on one, wrote it into physics and into every graphics library, and the
          right hand is how you remember which one was picked. Everything else here was
          decided for you by the two arrows.
        </>, <><b style={{color:TXT("#7050d0", dark)}}>Se usare la mano per decidere una questione di matematica ti sembra barare, hai trovato l'unica cosa arbitraria di questa slide.</b> Che la risposta esca dal piano è obbligato. Quale dei due versi di quella retta chiamare positivo no, e niente nella matematica preferisce l'uno o l'altro. Così il mondo si è messo d'accordo su uno, l'ha scritto nella fisica e in ogni libreria grafica, e la mano destra è il modo per ricordare quale è stato scelto. Tutto il resto qui l'hanno deciso per te le due frecce.</>)}</div>
        <div style={{textAlign:"center",padding:"0.75rem 0.9rem",borderRadius:12,marginBottom:"0.7rem",
          background:dark?"rgba(112,80,208,0.14)":"rgba(112,80,208,0.11)",border:"1.5px solid #7050d0"}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",fontWeight:800,
            color:pal.ink,lineHeight:1.35}}>
            a × b = −( b × a )
          </div>
        </div>
        <ExBeats dark={dark} accent={"#7050d0"} beats={[
          {k:tr("The first operation that cares about order", "La prima operazione a cui importa l'ordine"), read:<>{tr(<>Addition and the dot product do
            not care, this one <b style={{color:TXT("#7050d0", dark)}}>flips sign</b>.</>, <>All'addizione e al prodotto scalare non importa, questa <b style={{color:TXT("#7050d0", dark)}}>cambia segno</b>.</>)}</>},
          {k:tr("What does not change", "Che cosa non cambia"), read:<>{tr(<>The area is identical either way, so the sine formula
            above is unaffected.</>, <>L'area è identica in entrambi i casi, quindi la formula col seno qui sopra non ne risente.</>)}</>},
          {k:tr("What does", "Che cosa sì"), read:<>{tr(<>Only the direction turns around, which is exactly why a 3D model
            rendered with two of its triangle corners swapped comes out lit from the wrong
            side.</>, <>Si gira solo la direzione, ed è esattamente per questo che un modello 3D disegnato con due vertici di un triangolo scambiati viene illuminato dalla parte sbagliata.</>)}</>},
        ]}/>
      </div>
    </div>

    <FactAccordion dark={dark} pal={pal} label={tr("Where it appears", "Dove compare")} labelCol="#c04000" items={[
      {col:"#c04000",sym:tr("Surface normals", "Normali alle superfici"),desc:tr("Two edge vectors of a triangle → cross product → the face normal, on every 3D mesh. Then brightness = normal · light (dot product). Both operations, every frame.", "Due vettori lato di un triangolo → prodotto vettoriale → la normale alla faccia, su ogni mesh 3D. Poi luminosità = normale · luce (prodotto scalare). Entrambe le operazioni, a ogni fotogramma.")},
      {col:pal.warm,sym:"Torque",desc:tr("τ=r×F. The lever arm and the force define a plane, and torque points along the rotation axis. This is why a wrench works.", "τ=r×F. Il braccio della leva e la forza definiscono un piano, e il momento torcente punta lungo l'asse di rotazione. È per questo che una chiave inglese funziona.")},
      {col:"#7050d0",sym:tr("Magnetic force", "Forza magnetica"),desc:tr("F=qv×B. A charged particle in a magnetic field: force perpendicular to both velocity and field. The Lorentz force is a cross product.", "F=qv×B. Una particella carica in un campo magnetico: forza perpendicolare sia alla velocità sia al campo. La forza di Lorentz è un prodotto vettoriale.")},
    ]}/>

    {/* Same two vectors the dot-product question used, which is the point, so
        the prompt says so explicitly and asks for the contrast. The
        distractor "dot product zero so cross product zero" is the exact
        confusion the pair card above exists to prevent. */}
    {/* Flavour "listen": the cosine and sine pairing card a few paragraphs up
        already answers this in words. The reader is being asked whether they
        were reading, not whether they can compute a sine. */}
    {/* Walking it out loud, from "cosine is zero where sine is largest" to "this
        pair dots to nothing", would deliver every step of the answer before the
        options are read. */}
    <MCQ dark={dark}
      topic={tr("Cross product of two axes", "Prodotto vettoriale di due assi")}
      flavour="listen"
      accent={"#c04000"}
      coachTip={tr("|a| and |b| are both 1 here, so the whole answer sits in the one factor left.", "Qui |a| e |b| valgono entrambi 1, quindi tutta la risposta sta nell'unico fattore che resta.")}
      q={<>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.2rem,6.3vw,1.85rem)",fontWeight:800,
          color:TXT("#c04000", dark),lineHeight:1.25,marginBottom:"0.5rem"}}>a = (1, 0, 0)&nbsp;&nbsp;&nbsp;b = (0, 1, 0)</div>
        <div style={{display:"flex",flexWrap:"wrap",gap:"0.5rem",marginBottom:"0.6rem"}}>
          {[tr("the same pair as before", "la stessa coppia di prima"),tr("a · b was 0", "a · b valeva 0")].map(t=>(
            <span key={t} style={{fontFamily:"'DM Mono',monospace",fontSize:"1.85rem",fontWeight:700,
              color:TXT("#c04000", dark),padding:"0.3rem 0.75rem",borderRadius:999,
              border:"1.5px solid #c04000",background:dark?"rgba(192,64,0,0.2)":"rgba(192,64,0,0.1)"}}>{t}</span>
          ))}
        </div>
        <div style={{fontSize:"1.3rem",fontWeight:700,color:pal.ink,lineHeight:1.5}}>{tr(<>
          Now what is <b style={{color:TXT("#c04000", dark)}}>|a × b|</b>?
        </>, <>Ora quanto fa <b style={{color:TXT("#c04000", dark)}}>|a × b|</b>?</>)}</div>
      </>}
      options={[tr("1 : perpendicular unit vectors, sin(90°)=1", "1 : versori perpendicolari, sin(90°)=1"),tr("0 : dot product zero, so cross product zero", "0 : prodotto scalare zero, quindi prodotto vettoriale zero"),tr("√2 : diagonal of the unit square", "√2 : diagonale del quadrato unitario"),tr("2 : sum of magnitudes", "2 : somma dei moduli")]}
      wrongNotes={[
        null,
        tr("The two products are opposite verdicts, not the same one. A dot product of zero says the arrows are perpendicular, and perpendicular is where a cross product is as big as it can be.", "I due prodotti sono verdetti opposti, non lo stesso. Un prodotto scalare nullo dice che le frecce sono perpendicolari, e perpendicolari è proprio dove un prodotto vettoriale è più grande che può."),
        tr("√2 is the diagonal of the unit square, a length lying in the plane. The cross product measures the AREA the two arrows open, and that square has area 1.", "√2 è la diagonale del quadrato unitario, una lunghezza che sta nel piano. Il prodotto vettoriale misura l'AREA che le due frecce aprono, e quel quadrato ha area 1."),
        tr("Lengths are not added here. |a × b| is |a||b|sinθ, so two unit arrows at a right angle give 1 × 1 × 1.", "Qui le lunghezze non si sommano. |a × b| è |a||b|sinθ, quindi due frecce unitarie ad angolo retto danno 1 × 1 × 1."),
      ]}
      correct={0}
      explanation={<>
        <ExFormula dark={dark} accent={"#c04000"} formula="|a×b| = 1·1·sin(90°) = 1"
          caption={<>{tr(<>The parallelogram these two span is a unit square of area 1, and the cross product vector itself is (0,0,1), pointing straight up the z axis.</>, <>Il parallelogramma che formano questi due è un quadrato unitario di area 1, e il vettore prodotto stesso è (0,0,1), che punta dritto su lungo l'asse z.</>)}</>}/>
        <ExNote dark={dark} accent={"#c04000"} label={tr("The wrong answer worth looking at", "La risposta sbagliata che vale la pena guardare")}>{tr(<>
          One option reasons that a dot product of zero forces a cross product of zero. The dot product
          really is zero, and that is precisely <strong>why</strong> the cross product is as large as it
          can possibly be.
        </>, <>Un'opzione ragiona che un prodotto scalare nullo obblighi un prodotto vettoriale nullo. Il prodotto scalare è davvero zero, ed è proprio <strong>per questo</strong> che il prodotto vettoriale è il più grande possibile.</>)}</ExNote>
      </>}
      takeaway={<>{tr(<>On real vectors the two products are opposite verdicts: where one vanishes, the other is as large as it can get.</>, <>Sui vettori veri i due prodotti sono verdetti opposti: dove uno si annulla, l'altro è più grande che può.</>)}</>}
      hint={<>{tr(<>The magnitude form is <strong>|a×b| = |a||b| sinθ</strong>. Work out each of its three pieces from the two vectors in front of you, and notice carefully which trig function it is asking you for.</>, <>La forma del modulo è <strong>|a×b| = |a||b| sinθ</strong>. Calcola ciascuno dei suoi tre pezzi dai due vettori che hai davanti, e nota bene quale funzione trigonometrica ti sta chiedendo.</>)}</>}
      onAnswer={v=>{if(v){pi.clearWrong();setAns(true)}else{pi.bumpWrong(tr("That answer borrows the dot product’s verdict and spends it on a different operation. Draw the unit square these two vectors span and read its area off.", "Quella risposta prende in prestito il verdetto del prodotto scalare e lo applica a un'altra operazione. Disegna il quadrato unitario formato da questi due vettori e leggine l'area."))}}}/>
      </>},
    ]}/>
    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.11)",border:`1.5px solid ${pal.sage}`,fontSize:"1.3rem",color:pal.ink,lineHeight:1.85}}>
        {tr(<><b style={{color:pal.sageT}}>i×j=k, j×k=i, k×i=j.</b> The three axes form a right-handed
        system, each one the cross product of the other two taken in order. Reverse any of those
        pairs and you get the axis pointing backwards, which is the anti-commutativity rule showing
        up in the most basic case there is.
      </>, <><b style={{color:pal.sageT}}>i×j=k, j×k=i, k×i=j.</b> I tre assi formano un sistema destrorso, ognuno il prodotto vettoriale degli altri due presi in ordine. Inverti una qualsiasi di quelle coppie e ottieni l'asse che punta all'indietro, che è la regola dell'anticommutatività nel caso più elementare che esista.</>)}</div>
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label={tr("|a×b|=|a||b|sinθ · area · ⊥ to both · zero ⟺ parallel · a×b=−(b×a) · normals · torque", "|a×b|=|a||b|sinθ · area · ⊥ a entrambi · zero ⟺ paralleli · a×b=−(b×a) · normali · momento torcente")}/>
      <Next dark={dark} onClick={next} label={tr("Aim a line in space →", "Punta una retta nello spazio →")}/>
    </motion.div>}
  </>
}

// -- S5: Lines in 3D
function G3D_S5({next,dark}){
  const figRef = useRef(null), figK = useFigK(figRef)
  const pal=P(dark)
  const[dirAngle,setDirAngle]=useState(60)
  const[hitCount,setHitCount]=useState(new Set())
  // The one thing the gallery rests on and used to hand over for free: how
  // far along the beam the floor is. Called first, then checked by aiming.
  const[stepsCall,setStepsCall]=useState(null)
  const stepsTally=useSlideTally()
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",7000)},[])

  // "laser", "hit" and "src" would be document-wide filter ids on a slide
  // that stays mounted alongside every other slide the reader has visited,
  // so useId makes them unique per mount.
  const uid=useId()
  const ID={laser:`laser-${uid}`,hit:`hit-${uid}`,src:`src-${uid}`}

  const W=300,H=260
  const iso=(x,y,z)=>[W/2+(x-y)*26,200-(x+y)*12-z*22]
  const rad=dirAngle*Math.PI/180
  const dx=Math.cos(rad),dy=Math.sin(rad),dz=-1
  const tFloor=2  // Az=2, dz=-1 → t=2
  const hx=2+tFloor*dx, hy=1+tFloor*dy

  const O=iso(0,0,0)
  const A=iso(2,1,2)
  const HIT=iso(hx,hy,0)
  const P1=iso(2+dx,1+dy,2+dz)
  const AxE=iso(5,0,0),AyE=iso(0,5,0),AzE=iso(0,0,4)

  const targets=[
    {x:0,y:0,label:"T1",col:"#e04020"},
    {x:4,y:0,label:"T2",col:"#20a060"},
    {x:4,y:2,label:"T3",col:"#4060e0"},
    {x:1,y:3,label:"T4",col:"#c04090"},
    {x:0,y:2,label:"T5",col:"#c08020"},
  ].map(t=>({...t,iso:iso(t.x,t.y,0)}))

  const hitTarget=targets.find(t=>Math.sqrt((t.x-hx)**2+(t.y-hy)**2)<0.6)
  useEffect(()=>{
    if(hitTarget)setHitCount(s=>new Set([...s,hitTarget.label]))
  },[hitTarget?.label])

  // Floor grid
  const gridLines=[]
  for(let i=-1;i<=5;i++){
    gridLines.push([iso(i,-1,0),iso(i,5,0)])
    gridLines.push([iso(-1,i,0),iso(5,i,0)])
  }

  function Arrow({x1,y1,x2,y2,col,w,op}){
    const dx2=x2-x1,dy2=y2-y1,l=Math.sqrt(dx2*dx2+dy2*dy2)||1
    const ux=dx2/l,uy=dy2/l,s=10
    return<><line x1={x1} y1={y1} x2={x2-ux*s*.65} y2={y2-uy*s*.65}
      stroke={col} strokeWidth={w||3} strokeLinecap="round" opacity={op||1}/>
      <polygon points={`${x2},${y2} ${x2-(ux-uy*.42)*s},${y2-(uy+ux*.42)*s} ${x2-(ux+uy*.42)*s},${y2-(uy-ux*.42)*s}`}
        fill={col} opacity={op||1}/></>
  }

  return<>
    <SlideIntro dark={dark} beats={[
      { mood:"thinking", eyebrow:"Coach Pi",
        text:tr("Try writing down the slope of a line in space. You will find there is nowhere to put it.", "Prova a scrivere la pendenza di una retta nello spazio. Scoprirai che non c'è nessun posto dove metterla.") },
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}}>
      <SlideEyebrow dark={dark} color={pal.sage}>{tr(<>Lines in 3D</>, <>Rette in 3D</>)}</SlideEyebrow>
      <div style={{borderLeft:`5px solid ${pal.sage}`,paddingLeft:"1.2rem",marginBottom:"0.9rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.82rem",fontWeight:800,
          color:pal.ink,lineHeight:1.22,letterSpacing:"-0.015em",marginBottom:"0.65rem"}}>{tr(<>
          A line in 3D is a laser beam.<br/>
          <span style={{color:TXT(pal.sage, dark)}}>Aim it, fire it, see where it lands.</span></>, <>Una retta in 3D è un raggio laser.<br/><span style={{color:TXT(pal.sage, dark)}}>Puntalo, sparalo, guarda dove arriva.</span></>)}
        </div>
        {/* THE THREAD: one quiet line saying where the reader has just come from.
            Every chapter wears the same shape for it, so it reads as a hand-off
            rather than as the first sentence of the lesson. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.24rem,4vw,1.34rem)",
          fontWeight:500,color:pal.ink,lineHeight:1.6,
          marginTop:"0.75rem",marginBottom:"1rem",
          padding:"0.85rem 1rem",borderRadius:14,
          borderLeft:`5px solid ${pal.sand}`,
          background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>{tr(<>
          You now have a point to start from, a direction to travel in and a way to measure how
          far you have gone. Put the three together and you can aim something.
        </>, <>Ora hai un punto da cui partire, una direzione in cui viaggiare e un modo per misurare quanta strada hai fatto. Metti insieme le tre cose e puoi prendere la mira.</>)}</div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
          color:pal.ink,lineHeight:1.9}}>{tr(<>
          In 2D you write y = mx + b. In 3D there is <b style={{color:pal.sageT}}>no single
          slope</b> to write down, because rising while going forward and rising while going
          sideways are two different things. So a line gets built out of three pieces instead.
        </>, <>In 2D scrivi y = mx + b. In 3D non c'è <b style={{color:pal.sageT}}>nessuna pendenza unica</b> da scrivere, perché salire andando avanti e salire andando di lato sono due cose diverse. Quindi una retta si costruisce invece con tre pezzi.</>)}</div>
      </div>
    </motion.div>

    {/* The line's equation leads, each part in the colour it wears in the
        picture below: a is the green cannon, d the orange arrow, t the count
        the slider drives. */}
    <Hero dark={dark}>
      <span style={{color:TXT("#7050d0", dark)}}>r(t)</span> = <span style={{color:pal.sageT}}>a</span> + <span style={{color:TXT("#7050d0", dark)}}>t</span>·<span style={{color:pal.warmT}}>d</span>
    </Hero>

    <div style={{display:"flex",flexDirection:"column",gap:"0.4rem",marginBottom:"0.8rem"}}>
      {[
        {col:pal.sage,tag:"a",text:tr("a starting point, here (2,1,2).", "un punto di partenza, qui (2,1,2).")},
        {col:pal.warm,tag:"d",text:tr("a direction to travel in.", "una direzione in cui viaggiare.")},
        {col:"#7050d0",tag:"t",text:tr("how many steps of d you have taken. That is all t ever is.", "quanti passi di d hai fatto. Non è mai altro che questo, t.")},
      ].map(({col,tag,text})=>(
        <div key={tag} style={{display:"flex",gap:"0.85rem",alignItems:"baseline",
          padding:"0.45rem 0.9rem",borderRadius:12,
          background:dark?`${col}12`:`${col}08`,border:`1.5px solid ${col}35`}}>
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",fontWeight:800,
            color:TXT(col, dark),minWidth:20}}>{tag}</span>
          <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
            color:pal.ink,lineHeight:1.55}}>{text}</span>
        </div>
      ))}
    </div>

    <div style={{marginBottom:"0.9rem"}}>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,
        color:pal.ink,lineHeight:1.45,marginBottom:"0.6rem"}}>{tr(<>
        The cannon sits <b style={{color:pal.sageT}}>2 units up</b>, and one step of{" "}
        <b style={{color:pal.sageT}}>d</b> drops it <b style={{color:pal.sageT,whiteSpace:"nowrap"}}>1 unit</b>. How many
        steps before the beam is on the floor?
      </>, <>Il cannone sta <b style={{color:pal.sageT}}>2 unità in alto</b>, e un passo di <b style={{color:pal.sageT}}>d</b> lo fa scendere di <b style={{color:pal.sageT,whiteSpace:"nowrap"}}>1 unità</b>. Quanti passi prima che il raggio arrivi sul pavimento?</>)}</div>
      {stepsCall===null
        ?<div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(130px, 100%), 1fr))",gap:"0.5rem"}}>
          {[{k:"1",t:"1"},{k:"2",t:"2"},{k:"3",t:"3"},{k:"dep",t:tr("it depends on the heading", "dipende dalla direzione")}].map(({k,t})=>(
            <motion.button key={k} whileHover={{y:-2,scale:1.02}} whileTap={{scale:0.97}}
              onClick={()=>{setStepsCall(k);stepsTally.mark(k==="2", true)}}
              style={{padding:"0.7rem 0.8rem",borderRadius:12,cursor:"pointer",
                border:`2px solid ${pal.sage}`,background:dark?`${pal.sage}20`:`${pal.sage}12`,
                color:pal.ink,fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:700,
                lineHeight:1.4,textAlign:"left"}}>{t}</motion.button>
          ))}
        </div>
        :<div style={{borderLeft:`5px solid ${pal.sage}`,borderRadius:"0 12px 12px 0",
          padding:"0.7rem 1rem",background:dark?`${pal.sage}14`:`${pal.sage}09`,
          fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.72}}>
          {stepsCall==="2"
            ?<>{tr(<><b style={{color:pal.sageT}}>t = 2</b>, and you can see why the heading never entered it: </>, <><b style={{color:pal.sageT}}>t = 2</b>, e puoi vedere perché la direzione non c'è mai entrata: </>)}</>
            :<><b style={{color:pal.sageT}}>t = 2</b>. </>}{tr(<>
          only the z components decide when the floor arrives. z starts at 2 and loses 1 per step, so
          2 − t = 0. The heading spins where the beam lands on the floor, never when it gets there,
          which is what makes the gallery one gauge instead of two.
        </>, <>solo le componenti z decidono quando arriva il pavimento. z parte da 2 e perde 1 a ogni passo, quindi 2 − t = 0. La direzione decide in che punto il raggio tocca il pavimento, mai quando ci arriva, ed è questo che fa del poligono di tiro un solo indicatore invece di due.</>)}</div>}
    </div>

    <div style={{marginBottom:"0.8rem"}}>
      <DoPill dark={dark} col={pal.sage}>{tr(<>Aim, hit five</>, <>Mira e colpiscine cinque</>)}</DoPill>
    </div>

    {/* Playground. This was the only picture on the slide and it used to
        wait behind the question above, so the slide opened on nothing to
        look at. The question is a prediction about when the beam lands; the
        gallery is five targets to hit. Neither needs the other. */}
    <div style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",
      border:`2px solid ${hitTarget?hitTarget.col+"88":pal.sage+"55"}`,
      boxShadow:hitTarget
        ?`0 12px 40px ${hitTarget.col}50`
        :(dark?`0 8px 32px ${pal.sage}22`:`0 6px 24px ${pal.sage}12`),
      transition:"border-color 0.3s,box-shadow 0.4s"}}>

      {/* Header */}
      {/* Everything printed in this strip is read on the dark green band,
          not on the page, so the literals go in raw: TXT would hand back the
          page variants and print dark green on dark green, which is how the
          live θ readout measured 1.94:1. */}
      <div style={{background:dark?"linear-gradient(135deg,#0c1a10,#1a3020)":"linear-gradient(135deg,#1a4030,#2a6040)",
        padding:"0.75rem 1.2rem"}}>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:"0.5rem"}}>
          {/* Formula, big and clear */}
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",
            color:"rgba(255,255,255,0.92)",fontWeight:700,letterSpacing:"0.01em"}}>
            r(t) = <span style={{color:"#80ffb0"}}>a</span> + t · <span style={{color:"#ffd060"}}>d</span>
          </div>
          {/* Hit badge */}
          <motion.div key={hitTarget?.label||"none"}
            initial={{scale:1.5,opacity:0}} animate={{scale:1,opacity:1}}
            style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:700,
              color:TXT(hitTarget?hitTarget.col:"rgba(255,255,255,0.25)", dark),
              textShadow:hitTarget?`0 0 20px ${hitTarget.col}`:"none"}}>
            {hitTarget?`✓ ${hitTarget.label}`:"·  ·  ·"}
          </motion.div>
        </div>
        {/* Second line: angle + score */}
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center"}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
            color:"rgba(255,255,255,0.6)"}}>
            <span style={{color:"rgba(255,255,255,0.85)"}}>θ = </span>
            <span style={{color:"#80ffb0",fontWeight:700,fontSize:"1.12rem"}}>{dirAngle}°</span>
          </div>
          {/* Targets hit counter */}
          <div style={{display:"flex",gap:"0.3rem",alignItems:"center"}}>
            {targets.map(t=>(
              <motion.div key={t.label}
                animate={{scale:hitCount.has(t.label)?1:0.8,
                  opacity:hitCount.has(t.label)?1:0.25}}
                transition={{type:"spring",stiffness:300}}
                style={{width:10,height:10,borderRadius:"50%",
                  background:hitCount.has(t.label)?t.col:"rgba(255,255,255,0.3)"}}>
              </motion.div>
            ))}
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700,
              color:"rgba(255,255,255,0.6)",marginLeft:4}}>
              {hitCount.size}/5
            </span>
          </div>
        </div>
      </div>

      {/* SVG, dark space with glowing laser */}
      <div style={{background:dark?"#0a120c":"#f0f8f2"}}>
        {/* a + t d is three letters until something lands somewhere. The
            description keeps that order: the cannon at a, the orange arrow
            giving d, the dot one step out at t = 1, and then the one fact
            the whole slide is aimed at, which square of floor the beam
            actually reaches and whether a target is sitting on it. */}
        <svg ref={figRef} role="img" aria-label={tr(`A laser cannon standing at 2, 1, 2 above a gridded floor with five coloured targets on it, T1 to T5. A short orange arrow at the cannon shows the direction it is pointing, a heading of ${dirAngle} degrees that also drops one unit for every unit it moves across the floor, and a faint dot one step along the beam marks where t equals 1. The green beam runs down from the cannon and reaches the floor at ${say(hx,1)}, ${say(hy,1)}, ${hitTarget?`square on target ${hitTarget.label}, which lights up under it`:"on bare floor, with a dashed ring round the spot and none of the five targets hit"}.`, `Un cannone laser in 2, 1, 2 sopra un pavimento a griglia con cinque bersagli colorati, da T1 a T5. Una breve freccia arancione sul cannone mostra la direzione in cui punta, un angolo di ${dirAngle} gradi che scende anche di un'unità per ogni unità di spostamento sul pavimento, e un punto tenue un passo più avanti lungo il raggio segna dove t vale 1. Il raggio verde scende dal cannone e arriva sul pavimento in ${say(hx,1)}, ${say(hy,1)}, ${hitTarget?`proprio sul bersaglio ${hitTarget.label}, che si illumina sotto di lui`:"sul pavimento vuoto, con un anello tratteggiato attorno al punto e nessuno dei cinque bersagli colpito"}.`)}
          viewBox={`0 0 ${W} ${H}`} width="100%" style={{display:"block"}}>
          <defs>
            <filter id={ID.laser} x="-50%" y="-50%" width="200%" height="200%">
              <feGaussianBlur stdDeviation="3" result="b"/>
              <feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
            </filter>
            <filter id={ID.hit} x="-100%" y="-100%" width="300%" height="300%">
              <feGaussianBlur stdDeviation="6" result="b"/>
              <feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
            </filter>
            <filter id={ID.src} x="-50%" y="-50%" width="200%" height="200%">
              <feGaussianBlur stdDeviation="4" result="b"/>
              <feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
            </filter>
          </defs>

          {/* Dark floor grid */}
          {gridLines.map(([[x1,y1],[x2,y2]],i)=>(
            <line key={i} x1={x1} y1={y1} x2={x2} y2={y2}
              stroke={dark?"rgba(45,160,80,0.11)":"rgba(45,90,78,0.11)"} strokeWidth={1}/>
          ))}

          {/* Axes, glowing faintly */}
          {[[O,AxE,pal.warm,8,4,"x"],[O,AyE,pal.sage,-18,4,"y"],[O,AzE,"#7050d0",6,-6,"z"]].map(([p1,p2,col,ddx,ddy,l],i)=>(
            <g key={i}>
              <line x1={p1[0]} y1={p1[1]} x2={p2[0]} y2={p2[1]}
                stroke={col} strokeWidth={1.8} opacity={dark?0.3:0.22}/>
              <text x={p2[0]+ddx} y={p2[1]+ddy} fontSize={figPx(12.2, figK, 12)}
                fontFamily="DM Mono" fill={TXT(col, dark)} fontWeight={700}>{l}</text>
            </g>
          ))}

          {/* Impact zone on floor */}
          <circle cx={HIT[0]} cy={HIT[1]} r={22}
            fill={hitTarget?`${hitTarget.col}20`:"rgba(45,160,80,0.11)"}
            stroke={hitTarget?hitTarget.col:pal.sage}
            strokeWidth={1.5} strokeDasharray={hitTarget?"none":"5,4"}
            opacity={0.8}/>

          {/* Targets */}
          {targets.map(t=>{
            const isHit=hitTarget?.label===t.label
            return<g key={t.label}>
              {isHit&&<circle cx={t.iso[0]} cy={t.iso[1]} r={22}
                fill={`${t.col}18`} filter={`url(#${ID.hit})`}/>}
              <circle cx={t.iso[0]} cy={t.iso[1]} r={isHit?13:9}
                fill={isHit?t.col:`${t.col}25`}
                stroke={t.col} strokeWidth={isHit?2.5:1.5}
                filter={isHit?`url(#${ID.hit})`:undefined}/>
              <text x={t.iso[0]} y={t.iso[1]+4} fontSize={figPx(12.2, figK, 12)}
                fontFamily="DM Mono"
                fill={isHit?"#fff":t.col}
                fontWeight={700} textAnchor="middle">{t.label}</text>
            </g>
          })}

          {/* Laser beam, glowing green */}
          <line x1={A[0]} y1={A[1]} x2={HIT[0]} y2={HIT[1]}
            stroke={hitTarget?pal.sage:pal.sage}
            strokeWidth={hitTarget?3:2}
            filter={`url(#${ID.laser})`}
            opacity={0.9} strokeLinecap="round"/>

          {/* t=1 marker */}
          <circle cx={P1[0]} cy={P1[1]} r={4}
            fill={dark?"rgba(255,255,255,0.4)":"rgba(0,0,0,0.3)"}
            stroke={dark?"rgba(255,255,255,0.15)":"rgba(0,0,0,0.1)"} strokeWidth={1}/>

          {/* Source, bright green cannon */}
          <circle cx={A[0]} cy={A[1]} r={16}
            fill="rgba(45,160,80,0.12)" filter={`url(#${ID.src})`}/>
          <circle cx={A[0]} cy={A[1]} r={9}
            fill={pal.sage} filter={`url(#${ID.src})`}/>
          <circle cx={A[0]} cy={A[1]} r={6}
            fill={dark?"#80ffb0":pal.sage}/>
          <text x={A[0]+18} y={A[1]-8} fontSize={figPx(12.2, figK, 16)}
            fontFamily="DM Mono" fill={dark?"#80ffb0":pal.sage} fontWeight={700}>a</text>

          {/* Direction arrow */}
          {(()=>{
            const diso=iso(2+dx*.9,1+dy*.9,2+dz*.9)
            const ddx=diso[0]-A[0],ddy=diso[1]-A[1]
            const dl=Math.sqrt(ddx*ddx+ddy*ddy)||1
            const ux=ddx/dl,uy=ddy/dl,len=30,s=9
            const ex=A[0]+ux*len,ey=A[1]+uy*len
            return<>
              <line x1={A[0]} y1={A[1]} x2={ex-ux*s*.6} y2={ey-uy*s*.6}
                stroke={pal.warm} strokeWidth={2.5} strokeLinecap="round" opacity={0.9}/>
              <polygon points={`${ex},${ey} ${ex-(ux-uy*.42)*s},${ey-(uy+ux*.42)*s} ${ex-(ux+uy*.42)*s},${ey-(uy-ux*.42)*s}`}
                fill={pal.warm} opacity={0.9}/>
              {/* d sat past the arrow's own tip, in line with it, which is
                  where the target sphere and its glow are: the outline could
                  not help, because the outline paints the PANEL's colour and
                  the thing underneath there is a coloured glow. Beside the
                  arrow's middle it is on plain ground, and the arrow it
                  names is right next to it. */}
              <text {...figHalo(dark?"#0a120c":"#f0f8f2")}
                x={ex-20} y={ey+23} fontSize={figPx(12.2, figK, 16)}
                fontFamily="DM Mono" fill={TXT(pal.warm, dark)} fontWeight={700}
                textAnchor="middle">d</text>
            </>
          })()}

          {/* Hit flash */}
          {hitTarget&&<text x={HIT[0]} y={HIT[1]-30}
            fontSize={figPx(12.2, figK, 17)} fontFamily="DM Mono"
            fill={hitTarget.col} fontWeight={700}
            textAnchor="middle" filter={`url(#${ID.hit})`}>{tr(<>✓ hit</>, <>✓ colpito</>)}</text>}

          {/* The t=1 caption goes last. Printed with its own marker dot, it
              sat under the direction arrow and the source's glow, and the
              only part of it still visible was a fragment of "=1". */}
          <text {...figHalo(dark?"#0a120c":"#f0f8f2")} x={P1[0]+10} y={P1[1]+16} fontSize={figPx(12.2, figK, 13)}
            fontFamily="DM Mono" fill={dark?"rgba(255,255,255,0.6)":"rgba(0,0,0,0.5)"} fontWeight={700}>t=1</text>

        </svg>
      </div>

      {/* Formula + slider */}
      <div style={{padding:"0.8rem 1.2rem",
        background:dark?"rgba(0,0,0,0.18)":"rgba(0,0,0,0.04)",
        borderTop:`1px solid ${pal.sage}22`}}>
        {/* Live formula, big */}
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",
          color:pal.sageT,fontWeight:700,marginBottom:"0.14rem"}}>
          r(t) = (2,1,2) + t·({neg(Math.cos(rad).toFixed(2))}, {neg(Math.sin(rad).toFixed(2))}, −1)
        </div>
        {/* Hit / miss result */}
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
          // The miss state used to be rgba(0,0,0,0.45), 3.31:1, and it is the
          // line that says where the beam actually went.
          color:hitTarget?TXT(hitTarget.col, dark):mutedText(dark),
          marginBottom:"0.75rem",fontWeight:hitTarget?700:400}}>
          {/* This used to print "t=2" beside a question asking how many
              steps the beam takes to reach the floor. The line says where
              the beam lands, which is what the gallery is for, and leaves
              the step count to the reader. */}
          {hitTarget
            ?tr(`lands at (${hx.toFixed(1)},${hy.toFixed(1)},0) → HIT ${hitTarget.label}`, `arriva in (${hx.toFixed(1).replace(".", ",")}; ${hy.toFixed(1).replace(".", ",")}; 0) → COLPITO ${hitTarget.label}`)
            :tr(`lands at (${hx.toFixed(1)},${hy.toFixed(1)},0) → miss`, `arriva in (${hx.toFixed(1).replace(".", ",")}; ${hy.toFixed(1).replace(".", ",")}; 0) → mancato`)}
        </div>
        {/* Slider with big angle display */}
        <div style={{display:"flex",alignItems:"center",gap:"0.75rem",marginBottom:"0.3rem"}}>
          <div style={{flex:1}}><DragGauge value={dirAngle} onChange={setDirAngle} min={0} max={359} step={3} dark={dark} accent={pal.sage} pulse
            ariaLabel={tr("direction of the ray, in degrees", "direzione del raggio, in gradi")} valueText={tr(`${dirAngle} degrees`, `${dirAngle} gradi`)}/></div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",
            color:pal.sageT,fontWeight:700,minWidth:52,textAlign:"right"}}>
            {dirAngle}°
          </div>
        </div>
        {/* Caption */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
          color:TXT(dark?"rgba(255,255,255,0.8)":pal.ink, dark),lineHeight:1.6}}>
          {hitCount.size===5?tr("🎯 All five hit. One anchor, one direction, one number.", "🎯 Tutti e cinque colpiti. Un punto, una direzione, un numero.")
            :hitTarget?tr(`${hitTarget.label} is at (${hitTarget.x},${hitTarget.y},0). The ray lands there after exactly two steps of d.`, `${hitTarget.label} sta in (${hitTarget.x},${hitTarget.y},0). Il raggio ci arriva dopo esattamente due passi di d.`)
            :tr(`${5-hitCount.size} target${5-hitCount.size!==1?"s":""} left.`, `${5-hitCount.size===1?"Resta 1 bersaglio":`Restano ${5-hitCount.size} bersagli`}.`)}
        </div>
        {/* A shooting gallery is fun, and fun on its own is a toy. This says
            what hitting five of them establishes. */}
      </div>
    </div>

    <FactAccordion dark={dark} pal={pal} label={tr("Three key ideas", "Tre idee chiave")} labelCol={pal.sage} items={[
      {col:pal.sage,sym:"r(t) = a + t·d",
       desc:tr("One anchor, one direction, one number. At t=0 you’re at a. At t=1 you’ve moved one full step in direction d. The whole infinite line is one sliding number.", "Un punto, una direzione, un numero. Con t=0 sei in a. Con t=1 hai fatto un passo intero nella direzione d. Tutta la retta infinita è un solo numero che scorre.")},
      {col:pal.warm,sym:tr("d scales, not the line", "d cambia la scala, non la retta"),
       desc:tr("Double d and t halves itself: same points, same line. Which way d points is the whole of what it contributes, and how long it is changes nothing but the bookkeeping.", "Raddoppia d e t si dimezza da solo: stessi punti, stessa retta. Verso dove punta d è tutto il suo contributo, e la sua lunghezza cambia solo la contabilità.")},
      {col:"#7050d0",sym:tr("Ray casting: how games see", "Ray casting: come vedono i videogiochi"),
       desc:tr("Every pixel in a ray-traced scene has a ray r(t) = camera + t·direction. The renderer finds the smallest t where the ray hits something. That surface gets drawn.", "Ogni pixel in una scena con ray tracing ha un raggio r(t) = telecamera + t·direzione. Il motore grafico trova il t più piccolo in cui il raggio colpisce qualcosa. Quella superficie viene disegnata.")},
    ]}/>

    {/* THE CLOSING DRILL IS GONE. One more multiple choice after the
        slide had already shown the thing, and the reader is three
        screens from where the idea was. The question now lives in
        practice, which is where a drill earns its keep. */}
    {stepsCall!==null && <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.11)",
        border:`1.5px solid ${pal.sage}`,fontSize:"1.3rem",color:pal.ink,lineHeight:1.85}}>
        {tr(<><b style={{color:pal.sageT}}>r = a + t·d works in any dimension</b>, which y = mx + b
        never did: a slope needs exactly two coordinates to be a ratio of. Trading slope for a
        direction arrow is what buys you the rest.
      </>, <><b style={{color:pal.sageT}}>r = a + t·d funziona in qualunque dimensione</b>, cosa che y = mx + b non ha mai fatto: una pendenza ha bisogno di esattamente due coordinate per essere il loro rapporto. Scambiare la pendenza con una freccia di direzione è ciò che ti dà tutto il resto.</>)}</div>
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label={tr("r=a+t·d · t counts steps of d · d scales not the line · ray casting", "r=a+t·d · t conta i passi di d · d cambia la scala, non la retta · ray casting")}/>
      <Next dark={dark} onClick={next} label={tr("Floors, walls, ceilings →", "Pavimenti, pareti, soffitti →")}/>
    </motion.div>}
  </>
}

function G3D_S6({next,dark}){
  const pal=P(dark)
  // Which walls are active
  const[showFloor,setFloor]=useState(true)
  const[showFront,setFront]=useState(false)
  const[showLeft,setLeft]=useState(false)
  const[showCeil,setCeil]=useState(false)
  const[ans,setAns]=useState(null)
  const ok=ans
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",7000)},[])

  const W=300,H=240
  const iso=(x,y,z)=>[W/2+(x-y)*28,190-(x+y)*13-z*24]
  const O=iso(0,0,0)

  // Room surfaces, each is a plane equation
  const planes=[
    {id:"floor", label:tr("Floor", "Pavimento"),    eq:"z = 0",    n:"(0,0,1)", col:"#c08030",
     active:showFloor, set:setFloor,
     pts:[[0,0,0],[4,0,0],[4,4,0],[0,4,0]],
     normal:{base:[2,2,0],dir:[0,0,1]}},
    {id:"front", label:tr("Front wall", "Parete davanti"),eq:"y = 0",   n:"(0,1,0)", col:"#2d6a8a",
     active:showFront, set:setFront,
     pts:[[0,0,0],[4,0,0],[4,0,3],[0,0,3]],
     normal:{base:[2,0,1.5],dir:[0,1,0]}},
    {id:"left",  label:tr("Left wall", "Parete sinistra"), eq:"x = 0",   n:"(1,0,0)", col:"#7050d0",
     active:showLeft,  set:setLeft,
     pts:[[0,0,0],[0,4,0],[0,4,3],[0,0,3]],
     normal:{base:[0,2,1.5],dir:[1,0,0]}},
    // The ceiling's normal is (0,0,1), matching the coefficients of its
    // equation z = 3, rather than (0,0,-1) pointing down into the room. The
    // panel directly above this playground tells the reader that the arrows
    // marked n in the picture below are those coefficients drawn, so an
    // inward-pointing set would quietly disprove that claim for one of the
    // four arrows.
    {id:"ceil",  label:tr("Ceiling", "Soffitto"),   eq:"z = 3",   n:"(0,0,1)", col:"#2d8a6a",
     active:showCeil,  set:setCeil,
     pts:[[0,0,3],[4,0,3],[4,4,3],[0,4,3]],
     normal:{base:[2,2,3],dir:[0,0,1]}},
  ]

  const activePlanes=planes.filter(p=>p.active)
  const count=activePlanes.length

  // Intersection lines between active planes
  // Floor ∩ Front: x-axis segment (y=0,z=0)
  // Floor ∩ Left:  y-axis segment (x=0,z=0)
  // Front ∩ Left:  z-axis segment (x=0,y=0)
  // Ceiling ∩ Front: z=3,y=0 segment
  // Ceiling ∩ Left: z=3,x=0 segment
  const intersections=[]
  const ids=new Set(activePlanes.map(p=>p.id))
  if(ids.has("floor")&&ids.has("front"))
    intersections.push({pts:[[0,0,0],[4,0,0]],col:"#ff8040"})
  if(ids.has("floor")&&ids.has("left"))
    intersections.push({pts:[[0,0,0],[0,4,0]],col:"#ff40a0"})
  if(ids.has("front")&&ids.has("left"))
    intersections.push({pts:[[0,0,0],[0,0,3]],col:"#40d0ff"})
  if(ids.has("ceil")&&ids.has("front"))
    intersections.push({pts:[[0,0,3],[4,0,3]],col:"#80ff80"})
  if(ids.has("ceil")&&ids.has("left"))
    intersections.push({pts:[[0,0,3],[0,4,3]],col:"#ffff60"})

  // All four three-plane choices are recognised, not only the floor corner.
  // Two of the other three pair the floor with the ceiling, which are
  // parallel and share no point at all, and the remaining one, both walls and
  // the ceiling, does meet at a point up at (0,0,3). The parallel case is the
  // most useful thing this playground can show: it is the no-solution system,
  // standing in the room with the reader.
  const parallelPair=ids.has("floor")&&ids.has("ceil")
  const cornerActive=ids.has("floor")&&ids.has("front")&&ids.has("left")
  const topCorner=ids.has("front")&&ids.has("left")&&ids.has("ceil")
  const corners=[]
  if(cornerActive)corners.push({at:[0,0,0],label:"(0,0,0)"})
  if(topCorner)corners.push({at:[0,0,3],label:"(0,0,3)"})

  // Grid on floor
  const gridLines=[]
  for(let i=0;i<=4;i++){
    gridLines.push([iso(i,0,0),iso(i,4,0)])
    gridLines.push([iso(0,i,0),iso(4,i,0)])
  }

  function Arrow({x1,y1,x2,y2,col}){
    const dx=x2-x1,dy=y2-y1,l=Math.sqrt(dx*dx+dy*dy)||1,ux=dx/l,uy=dy/l,s=9
    return<><line x1={x1} y1={y1} x2={x2-ux*s*.6} y2={y2-uy*s*.6}
      stroke={col} strokeWidth={2.5} strokeLinecap="round"/>
      <polygon points={`${x2},${y2} ${x2-(ux-uy*.42)*s},${y2-(uy+ux*.42)*s} ${x2-(ux+uy*.42)*s},${y2-(uy-ux*.42)*s}`}
        fill={col}/></>
  }

  // Status message
  const msg=count===0?tr("No planes yet. Tap one above.", "Ancora nessun piano. Toccane uno qui sopra.")
    :count===1?tr(`One plane: ${activePlanes[0].eq}. Infinite flat surface.`, `Un piano: ${activePlanes[0].eq}. Una superficie piatta infinita.`)
    :count===2?(parallelPair
        ? tr("Floor and ceiling are parallel, so they never meet at all. Two equations, and not one point satisfies both.", "Pavimento e soffitto sono paralleli, quindi non si incontrano mai. Due equazioni, e nemmeno un punto le soddisfa entrambe.")
        : tr(`Two planes intersect in a line: ${intersections.length} edge${intersections.length===1?"":"s"} formed.`, `Due piani si tagliano in una retta: ${intersections.length===1?"si forma 1 spigolo":`si formano ${intersections.length} spigoli`}.`))
    :count===3?(parallelPair
        ? tr("Floor and ceiling are in here together, and parallel, so no point lies on all three. Three equations, no solution.", "Pavimento e soffitto sono qui insieme, e paralleli, quindi nessun punto sta su tutti e tre. Tre equazioni, nessuna soluzione.")
        : tr(`Three planes meet at exactly one point, ${corners[0]?corners[0].label:"the corner"}, and that point is the single solution of the three equations.`, `Tre piani si incontrano esattamente in un punto, ${corners[0]?corners[0].label:"l'angolo"}, e quel punto è l'unica soluzione delle tre equazioni.`))
    :tr("Full room: four planes, five edges, two corners. Floor and ceiling stay parallel, so nothing at all satisfies all four at once.", "La stanza intera: quattro piani, cinque spigoli, due angoli. Pavimento e soffitto restano paralleli, quindi niente soddisfa tutti e quattro insieme.")


  // Pi watched this question in silence before. A miss now brings a real
  // hand on the first attempt, because a second blind guess teaches nothing.
  const pi = useCoachCompanion({ dark, wrongThreshold: 1 })

  return<>
    <CoachTakeover {...pi.takeoverProps}/>
    <SlideIntro dark={dark} beats={[{mood:"idle",eyebrow:"Coach Pi",text:tr("One equation, four letters, and three of them are an arrow you can point.", "Un'equazione, quattro lettere, e tre di loro sono una freccia che puoi puntare.")}]}/>
    {/* A route: one beat at a time, the way on says where it goes, and
        nothing the reader has not reached yet sits below them. */}
    <Path stack dark={dark} col={"#7050d0"} beats={[
      {node:<>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}}>
      <SlideEyebrow dark={dark} color={"#7050d0"}>{tr(<>Planes in 3D</>, <>Piani in 3D</>)}</SlideEyebrow>
      <div style={{borderLeft:"5px solid #7050d0",paddingLeft:"1.2rem",marginBottom:"0.9rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.82rem",fontWeight:800,
          color:pal.ink,lineHeight:1.22,letterSpacing:"-0.015em",marginBottom:"0.65rem"}}>{tr(<>
          You’re inside planes right now. Floor, walls, ceiling: one equation each.
        </>, <>Sei dentro dei piani proprio adesso. Pavimento, pareti, soffitto: un'equazione ciascuno.</>)}</div>
        {/* THE THREAD: one quiet line saying where the reader has just come from.
            Every chapter wears the same shape for it, so it reads as a hand-off
            rather than as the first sentence of the lesson. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.24rem,4vw,1.34rem)",
          fontWeight:500,color:pal.ink,lineHeight:1.6,
          marginTop:"0.75rem",marginBottom:"1rem",
          padding:"0.85rem 1rem",borderRadius:14,
          borderLeft:`5px solid ${pal.sand}`,
          background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>{tr(<>
          A line needed one direction to follow. A plane needs one direction to <em>avoid</em>,
          and the cross product has been handing you exactly that since two slides ago.
        </>, <>Una retta aveva bisogno di una direzione da seguire. Un piano ha bisogno di una direzione da <em>evitare</em>, e il prodotto vettoriale te ne sta dando esattamente una da due slide.</>)}</div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
          color:pal.ink,lineHeight:1.9}}>{tr(<>
          Whatever room you are in: the floor is z=0, the front wall y=0, the left wall x=0.
          Pick a corner, call it the origin, and <strong style={{color:pal.warmT}}>you have written three equations without noticing</strong>.
        </>, <>Qualunque sia la stanza in cui sei: il pavimento è z=0, la parete davanti y=0, la parete sinistra x=0. Scegli un angolo, chiamalo origine, e <strong style={{color:pal.warmT}}>hai scritto tre equazioni senza accorgertene</strong>.</>)}</div>
      </div>
    </motion.div>

    {/* The plane equation leads instead of sitting as one bolded phrase
        mid-paragraph. Two cards carry one claim each, two planes give a line
        and three give a point, which the picture below then performs, and the
        closing instruction is a pill. */}
    <Hero dark={dark}>
      <span style={{color:TXT("#7050d0", dark)}}>ax + by + cz = d</span>
    </Hero>

    {/* ── The equation is written as a dot product, so the connection to the
        slide's own coach line, that a plane is everything perpendicular to
        one arrow, is immediate: the arrows already drawn on every plane in
        the picture below become the coefficients themselves, and the
        numerator of the distance formula on the next slide stops being
        arbitrary. Nothing new is claimed, since ax+by+cz is the definition of
        n·r with n=(a,b,c). */}
    <div style={{borderRadius:16,overflow:"hidden",marginBottom:"0.95rem",
      border:"2px solid #7050d0",
      boxShadow:dark?"0 8px 30px rgba(112,80,208,0.22)":"0 6px 22px rgba(112,80,208,0.16)"}}>
      <div style={{padding:"0.8rem 1.1rem",background:dark?"rgba(112,80,208,0.16)":"rgba(112,80,208,0.11)"}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
          letterSpacing:"0.12em",textTransform:"uppercase",color:TXT("#7050d0", dark),marginBottom:"0.4rem"}}>{tr(<>
          Read the equation again, as a dot product
        </>, <>Rileggi l'equazione, come un prodotto scalare</>)}</div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",fontWeight:800,
          color:pal.ink,lineHeight:1.32}}>{tr(<>
          The three coefficients are not three numbers. They are one arrow.
        </>, <>I tre coefficienti non sono tre numeri. Sono una freccia.</>)}</div>
      </div>
      <div className="kaus-cardx" style={{padding:"0.9rem 1.1rem",background:dark?"rgba(0,0,0,0.16)":"rgba(255,255,255,0.96)"}}>
        <div style={{textAlign:"center",padding:"0.8rem 0.9rem",borderRadius:12,marginBottom:"0.8rem",
          background:dark?"rgba(112,80,208,0.14)":"rgba(112,80,208,0.11)",border:"1.5px solid #7050d0"}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",fontWeight:800,
            color:pal.ink,lineHeight:1.4}}>{tr(<>
            ax + by + cz&nbsp; is exactly &nbsp;<span style={{color:TXT("#7050d0", dark)}}>n · r</span></>, <>ax + by + cz  è esattamente  <span style={{color:TXT("#7050d0", dark)}}>n · r</span></>)}
          </div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",color:pal.ink2,marginTop:"0.35rem"}}>{tr(<>
            with n = (a, b, c) &nbsp;and&nbsp; r = (x, y, z)
          </>, <>con n = (a, b, c)  e  r = (x, y, z)</>)}</div>
        </div>
        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75,marginBottom:"0.7rem"}}>{tr(<>
          So the equation says one simple thing:{" "}
          <b style={{color:TXT("#7050d0", dark)}}>collect every point whose dot product with n comes
          out the same</b>. You already know what that means: a fixed amount of agreement with
          one direction.
        </>, <>Quindi l'equazione dice una cosa semplice: <b style={{color:TXT("#7050d0", dark)}}>raccogli ogni punto il cui prodotto scalare con n viene uguale</b>. Sai già che cosa vuol dire: una quantità fissa di accordo con una direzione.</>)}</div>
        <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(215px, 100%), 1fr))",gap:"0.5rem",
          marginBottom:"0.7rem"}}>
          {[
            {col:pal.sage,h:"n · r = 0",b:<>{tr(<>every point <b style={{color:pal.sageT}}>perpendicular to n</b>, through the origin. A flat sheet, because perpendicularity to one arrow leaves two directions free to move in.</>, <>ogni punto <b style={{color:pal.sageT}}>perpendicolare a n</b>, passando per l'origine. Un foglio piatto, perché essere perpendicolari a una freccia lascia libere due direzioni in cui muoversi.</>)}</>},
            {col:"#7050d0",h:"n · r = d",b:<>{tr(<>the same sheet, <b style={{color:TXT("#7050d0", dark)}}>slid along n</b> until it sits where d says. Changing d never tilts a plane, it only shifts it.</>, <>lo stesso foglio, <b style={{color:TXT("#7050d0", dark)}}>fatto scorrere lungo n</b> fino a dove dice d. Cambiare d non inclina mai un piano, lo sposta soltanto.</>)}</>},
          ].map(({col,h,b})=>(
            <div key={h} style={{borderRadius:12,padding:"0.72rem 0.9rem",
              border:`2px solid ${col}`,background:dark?`${col}12`:`${col}08`}}>
              <div style={{display:"flex",alignItems:"center",gap:"0.7rem",marginBottom:"0.3rem"}}>
                {/* A SHEET AND AN ARROW THROUGH IT. One card says the sheet
                    sits on the origin and the other says the same sheet is
                    slid along n, which is one drawing with the plane in two
                    places. Drawn here, the second card's claim that d never
                    tilts anything is something the eye checks rather than
                    something it is told. */}
                <svg viewBox="0 0 96 76" role="img"
                  aria-label={h === "n · r = 0"
                    ? tr("a flat sheet sitting on the origin with the arrow n standing perpendicular to it", "un foglio piatto appoggiato sull'origine con la freccia n perpendicolare a esso")
                    : tr("the same sheet, the same tilt, slid along the arrow n away from the origin", "lo stesso foglio, la stessa inclinazione, fatto scorrere lungo la freccia n lontano dall'origine")}
                  style={{width:76,height:60,flexShrink:0}}>
                  {h !== "n · r = 0" && (
                    <polygon points="10,52 32,38 86,38 64,52" fill="none"
                      stroke={pal.bdr} strokeWidth="1.5" strokeDasharray="4 3"/>
                  )}
                  <polygon points={h === "n · r = 0" ? "10,52 32,38 86,38 64,52" : "10,34 32,20 86,20 64,34"}
                    fill={`${col}26`} stroke={col} strokeWidth="2"/>
                  <line x1="37" y1={h === "n · r = 0" ? 45 : 27} x2="56" y2={h === "n · r = 0" ? 12 : 6}
                    stroke={col} strokeWidth="2.5"/>
                  <polygon points={h === "n · r = 0" ? "58,6 50,14 61,17" : "58,0 50,8 61,11"} fill={col}/>
                  <circle cx="37" cy={h === "n · r = 0" ? 45 : 27} r="3.5" fill={col}/>
                </svg>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",fontWeight:800,
                  color:TXT(col, dark)}}>{h}</div>
              </div>
              <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.62}}>{b}</div>
            </div>
          ))}
        </div>
        <div style={{paddingTop:"0.6rem",borderTop:`1px solid ${pal.bdr}`,
          fontSize:"1.2rem",color:pal.ink,lineHeight:1.7}}>{tr(<>
          So you can read a plane’s orientation straight off its equation. In{" "}
          <b style={{color:TXT("#7050d0", dark)}}>2x + 0y + 0z = 6</b> the normal is (2, 0, 0),
          along x, so the plane is a wall across the x axis. Switch a wall on once the room is up
          and the arrow standing out of it is exactly that plane’s three coefficients, drawn.
        </>, <>Quindi puoi leggere l'orientamento di un piano direttamente dalla sua equazione. In <b style={{color:TXT("#7050d0", dark)}}>2x + 0y + 0z = 6</b> la normale è (2, 0, 0), lungo x, quindi il piano è una parete di traverso all'asse x. Accendi una parete quando la stanza è montata e la freccia che ne esce è esattamente i tre coefficienti di quel piano, disegnati.</>)}</div>
      </div>
    </div>

    {/* "TWO PLANES CUT EACH OTHER ALONG AN EDGE, THREE CLOSE A CORNER"
        stood here, one press above the builder that switches the walls on
        one at a time and shows the reader exactly that, edge first and
        then corner. Saying it beforehand spends the surprise the builder
        was put there to deliver. */}

    <div style={{marginBottom:"0.8rem"}}>
      <DoPill dark={dark} col={"#7050d0"} icon="↓">{tr(<>Build the room</>, <>Costruisci la stanza</>)}</DoPill>
    </div>

      </>},
      {cue:tr("Switch the walls on one at a time", "Accendi le pareti una alla volta"), node:<>
    {/* Playground */}
    <div style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",
      border:"2px solid rgba(112,80,208,0.5)",
      boxShadow:dark?"0 8px 32px rgba(112,80,208,0.2)":"0 6px 24px rgba(112,80,208,0.1)"}}>

      {/* Surface buttons */}
      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr 1fr"}}>
        {planes.map((p,i)=>(
          <motion.button key={p.id} whileHover={{scale:1.02,backgroundColor:p.active?p.col:(dark?"rgba(255,255,255,0.08)":"rgba(0,0,0,0.1)")}} whileTap={{scale:0.96}} onClick={()=>p.set(v=>!v)}
            style={{padding:"0.55rem 0.2rem",borderTop: "none", borderBottom: "none", borderLeft: "none",cursor:"pointer",
              textAlign:"center",transition:"all 0.18s",
              background:p.active?whiteOn(p.col):(dark?"rgba(0,0,0,0.3)":"rgba(0,0,0,0.06)"),
              borderRight:i<3?"1px solid rgba(128,128,128,0.15)":"none"}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",
              fontWeight:700,color:TXT(p.active?"#fff":(dark?"rgba(255,255,255,0.78)":pal.ink), dark),
              marginBottom:"0.12rem"}}>{p.label}</div>
            {/* The equation under the name is the thing that says WHICH plane
                this tab is, and it was the faintest text on the slide: 1.67:1
                off and 3.08:1 on. Both lines are plain now, told apart by
                weight, which is what the strip was using anyway. */}
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
              color:TXT(p.active?"#fff":pal.ink2, dark)}}>
              {p.eq}
            </div>
          </motion.button>
        ))}
      </div>

      {/* SVG */}
      <div style={{background:dark?"#100c1a":"#f6f2ff"}}>
        {/* Four switches above this frame turn the four planes on and off,
            and the whole lesson is what APPEARS when two of them are on at
            once. So the label counts the planes standing and then names the
            lines and corners they have made between them, which is the
            thing no switch and no caption states. */}
        <svg role="img" aria-label={tr(`A three-dimensional corner of space drawn in perspective, with the x, y and z axes marked and a faint grid on the floor. ${
            activePlanes.length===0?"No surface is switched on yet, so the space is empty."
            :`${activePlanes.length===1?"One flat surface stands in it":`${activePlanes.length} flat surfaces stand in it`}: ${activePlanes.map(p=>`${p.label.toLowerCase()}, ${p.eq}`).join("; ")}.`}${
            intersections.length?` Where they cut each other, ${intersections.length===1?"a bright line is drawn and labelled line":`${intersections.length} bright lines are drawn, each labelled line`}.`:""}${
            corners.length?` ${corners.length===1?"A corner point is marked":`${corners.length} corner points are marked`}, at ${corners.map(c=>c.label.replace(/[()]/g,"").split(",").join(", ")).join(" and at ")}.`:""}`, `Un angolo di spazio tridimensionale disegnato in prospettiva, con gli assi x, y e z segnati e una griglia tenue sul pavimento. ${activePlanes.length===0?"Non è ancora accesa nessuna superficie, quindi lo spazio è vuoto."
            :`${activePlanes.length===1?"Ci sta una superficie piatta":`Ci stanno ${activePlanes.length} superfici piatte`}: ${activePlanes.map(p=>`${p.label.toLowerCase()}, ${p.eq}`).join("; ")}.`}${intersections.length?` Dove si tagliano, ${intersections.length===1?"è tracciata una linea luminosa con l'etichetta retta":`sono tracciate ${intersections.length} linee luminose, ognuna con l'etichetta retta`}.`:""}${corners.length?` ${corners.length===1?"È segnato un punto d'angolo":`Sono segnati ${corners.length} punti d'angolo`}, in ${corners.map(c=>c.label.replace(/[()]/g,"").split(",").join(", ")).join(" e in ")}.`:""}`)}
          viewBox={`0 0 ${W} ${H}`} width="100%" style={{display:"block"}}>

          {/* Floor grid (always shown faintly) */}
          {gridLines.map(([[x1,y1],[x2,y2]],i)=>(
            <line key={i} x1={x1} y1={y1} x2={x2} y2={y2}
              stroke={dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.04)"} strokeWidth={1}/>
          ))}

          {/* Axes */}
          {[[iso(4.5,0,0),pal.warm,7,4,"x"],[iso(0,4.5,0),pal.sage,-16,4,"y"],[iso(0,0,3.8),"#7050d0",6,-5,"z"]].map(([pt,col,dx,dy,l],i)=>(
            <g key={i}>
              <line x1={O[0]} y1={O[1]} x2={pt[0]} y2={pt[1]}
                stroke={col} strokeWidth={1.5} opacity={0.3}/>
              <text x={pt[0]+dx} y={pt[1]+dy} fontSize={15}
                fontFamily="DM Mono" fill={TXT(col, dark)} fontWeight={700}>{l}</text>
            </g>
          ))}

          {/* Active planes */}
          {planes.filter(p=>p.active).map(p=>(
            <polygon key={p.id}
              points={p.pts.map(([x,y,z])=>{const pt=iso(x,y,z);return`${pt[0].toFixed(0)},${pt[1].toFixed(0)}`}).join(" ")}
              fill={`${p.col}20`} stroke={p.col} strokeWidth={2} strokeOpacity={0.7}/>
          ))}

          {/* Intersection lines, bright, labeled */}
          {intersections.map(({pts,col},i)=>{
            const p1=iso(...pts[0]),p2=iso(...pts[1])
            const mx=(p1[0]+p2[0])/2,my=(p1[1]+p2[1])/2
            return<g key={i}>
              <line x1={p1[0]} y1={p1[1]} x2={p2[0]} y2={p2[1]}
                stroke={col} strokeWidth={4} strokeLinecap="round"
                opacity={0.9}/>
              <text x={mx+9} y={my-7} fontSize={15}
                fontFamily="DM Mono" fill={col} fontWeight={700}>{tr(<>line</>, <>retta</>)}</text>
            </g>
          })}

          {/* This block draws from `corners`, so the second corner at (0,0,3)
              appears as well as the floor one, and switching the floor, the
              front wall and the left wall on together cannot throw a
              ReferenceError and take the whole slide down at the moment it is
              meant to pay off. The marker wears the slide's purple, because a
              white dot is invisible against the light theme's near-white
              panel. */}
          {corners.map(c=>{
            const cp=iso(...c.at)
            return<g key={c.label}>
              <circle cx={cp[0]} cy={cp[1]} r={14}
                fill="rgba(112,80,208,0.18)" stroke="#7050d0" strokeWidth={1.5}/>
              <circle cx={cp[0]} cy={cp[1]} r={7}
                fill="#7050d0" stroke={dark?"#100c1a":"#f6f2ff"} strokeWidth={2}/>
              <text x={cp[0]+39} y={cp[1]-10} fontSize={14}
                fontFamily="DM Mono" fill="#7050d0" fontWeight={700} textAnchor="middle">{tr(<>point</>, <>punto</>)}</text>
              <text x={cp[0]+39} y={cp[1]+6} fontSize={15}
                fontFamily="DM Mono" fill={dark?"#9070e0":"#5b3fb0"} textAnchor="middle" fontWeight={700}>{c.label}</text>
            </g>
          })}

          {/* Normal arrows for active planes */}
          {planes.filter(p=>p.active).map(p=>{
            const {base,dir}=p.normal
            const b=iso(...base)
            const t=iso(base[0]+dir[0]*1.1,base[1]+dir[1]*1.1,base[2]+dir[2]*1.1)
            return<g key={p.id+"n"}>
              <Arrow x1={b[0]} y1={b[1]} x2={t[0]} y2={t[1]} col={p.col}/>
              {/* The arrow keeps the plane's hue. Its label is type and
                  measured 2.99:1 in the raw gold, so it takes the partner. */}
              <text x={t[0]+9} y={t[1]-4} fontSize={14}
                fontFamily="DM Mono" fill={TXT(p.col, dark)} fontWeight={700}>n</text>
            </g>
          })}

        </svg>
      </div>

      {/* Status */}
      <div style={{padding:"0.65rem 1.1rem",
        background:dark?"rgba(0,0,0,0.2)":"rgba(0,0,0,0.04)",
        borderTop:"1px solid rgba(112,80,208,0.18)"}}>
        <AnimatePresence mode="wait">
          <motion.div key={`${count}-${intersections.length}-${corners.length}`}
            initial={{opacity:0,y:4}} animate={{opacity:1,y:0}} exit={{opacity:0}}
            transition={{duration:0.2}}>
            <div style={{display:"flex",gap:"0.6rem",alignItems:"center",marginBottom:"0.25rem"}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",
                color:TXT("#7050d0", dark),fontWeight:700,
                background:dark?"rgba(112,80,208,0.15)":"rgba(112,80,208,0.1)",
                padding:"0.15rem 0.5rem",borderRadius:6}}>
                {count} {count!==1?tr("planes", "piani"):tr("plane", "piano")}
                {intersections.length>0?` → ${intersections.length} line${intersections.length>1?"s":""}`:""}{corners.length>0?` → ${corners.length} point${corners.length>1?"s":""}`:""}
              </div>
            </div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
              color:pal.ink,lineHeight:1.55}}>{msg}</div>
          </motion.div>
        </AnimatePresence>
        {/* Three chips: what the buttons change, what to watch, what it
            proves. */}
      </div>
    </div>

      </>},
      {cue:tr("What two planes and three planes leave behind", "Che cosa lasciano due piani e tre piani"), node:<>
    {/* Three reveals, not a list, a progression */}
    <style>{G3_PAIR_CSS}</style>
    <div style={{borderRadius:12,overflow:"hidden",marginBottom:"0.9rem",
      border:`1px solid ${dark?"rgba(255,255,255,0.08)":"rgba(0,0,0,0.08)"}`}}>
      {[
        {n:tr("1 plane", "1 piano"),col:"#7050d0",
         left:"ax+by+cz=d",
         right:tr("Infinite flat surface: a floor, a wall, a boundary. The normal vector (a,b,c) is perpendicular to it, and that is what the equation encodes.", "Superficie piatta infinita: un pavimento, una parete, un confine. Il vettore normale (a,b,c) le è perpendicolare, ed è questo che codifica l'equazione.")},
        {n:tr("2 planes", "2 piani"),col:"#5080d0",
         left:tr("Two equations", "Due equazioni"),
         right:tr("The intersection is a line, and a parametric one: r=a+t·d, the same form as the laser you aimed a moment ago. Two constraints leave one degree of freedom.", "L'intersezione è una retta, e parametrica: r=a+t·d, la stessa forma del laser che hai puntato poco fa. Due vincoli lasciano un grado di libertà.")},
        {n:tr("3 planes", "3 piani"),col:"#3090a0",
         left:tr("Three equations", "Tre equazioni"),
         right:tr("The intersection is a point, the single solution of a 3×3 system. This is Gaussian elimination in disguise: three constraints, zero degrees of freedom.", "L'intersezione è un punto, l'unica soluzione di un sistema 3×3. È l'eliminazione di Gauss travestita: tre vincoli, zero gradi di libertà.")},
        // The two rows above state the happy case flatly, and the playground
        // directly above them performs the case that breaks it: floor and
        // ceiling face the same way and never meet. This row is where the
        // "no solution" half of solving a system gets named, so the picture
        // and the text do not contradict each other.
        {n:tr("parallel", "paralleli"),col:"#a05090",
         left:tr("Same normal", "Stessa normale"),
         right:tr("Unless two of them face the same way. Equal normals and different d means the planes never meet, so the system has no solution at all: the floor and the ceiling you just switched on together.", "A meno che due di loro non siano rivolti dalla stessa parte. Normali uguali e d diversi vogliono dire che i piani non si incontrano mai, quindi il sistema non ha nessuna soluzione: il pavimento e il soffitto che hai appena acceso insieme.")},
      ].map(({n,col,left,right},i)=>(
        <div key={n} className="g3-pair" style={{
          borderBottom:i<3?`1px solid ${dark?"rgba(255,255,255,0.07)":"rgba(0,0,0,0.07)"}`:undefined}}>
          <div style={{padding:"0.75rem 0.85rem",
            background:dark?`${col}18`:`${col}10`,
            borderRight:`2px solid ${col}40`,
            display:"flex",flexDirection:"column",justifyContent:"center",gap:"0.2rem",
            minWidth:0,whiteSpace:"nowrap"}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
              color:TXT(col, dark),fontWeight:700}}>{n}</div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",
              color:TXT(col, dark),fontWeight:700}}>{left}</div>
          </div>
          <div style={{padding:"0.75rem 0.9rem",
            display:"flex",alignItems:"center"}}>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
              color:pal.ink,lineHeight:1.7}}>{right}</div>
          </div>
        </div>
      ))}
    </div>
      </>},
    ]}/>

    {/* The equation leads, and the observation that its normal points purely
        along x is offered as a chip, since that is the reading that makes the
        question answerable at a glance. */}
    {/* Flavour "trap": (6,0,0) reads the right-hand side as the x coordinate,
        which is the mistake this equation is shaped to invite. */}
    {/* The two chips wear the slide's purple, the colour the normal is drawn in
        above, rather than grey text inside a grey hairline. */}
    {/* The coach tip used to say substituting was cheaper than arguing about
        it, which is the opposite of what the bridge just above asks for. It
        now picks up where the bridge stops: the coefficients decide what
        matters, and the arithmetic left over is one multiplication a point. */}
    <MCQ dark={dark}
      topic={tr("Testing a point against a plane", "Verificare un punto rispetto a un piano")}
      flavour="trap"
      accent={"#7050d0"}
      coachTip={tr("Once the coefficients have told you which coordinate matters, each point costs one multiplication to check.", "Quando i coefficienti ti hanno detto quale coordinata conta, ogni punto costa una moltiplicazione per verificarlo.")}
      q={<>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"2rem",fontWeight:800,
          color:TXT("#7050d0", dark),lineHeight:1.25,marginBottom:"0.5rem"}}>2x + 0y + 0z = 6</div>
        <div style={{display:"flex",flexWrap:"wrap",gap:"0.5rem",marginBottom:"0.6rem"}}>
          {["n = (2, 0, 0)",tr("the normal points along x", "la normale punta lungo x")].map(t=>(
            <span key={t} style={{fontFamily:"'DM Mono',monospace",fontSize:"1.85rem",fontWeight:700,
              color:TXT("#7050d0", dark),padding:"0.3rem 0.75rem",borderRadius:999,
              border:"1.5px solid #7050d0",background:dark?"rgba(112,80,208,0.18)":"rgba(112,80,208,0.11)"}}>{t}</span>
          ))}
        </div>
        <div style={{fontSize:"1.3rem",fontWeight:700,color:pal.ink,lineHeight:1.5}}>{tr(<>
          Which point <b style={{color:TXT("#7050d0", dark)}}>lies on this plane</b>?
        </>, <>Quale punto <b style={{color:TXT("#7050d0", dark)}}>sta su questo piano</b>?</>)}</div>
      </>}
      options={[
        "(3, 7, −4)",
        "(6, 0, 0)",
        "(0, 6, 0)",
        "(1, 1, 1)",
      ]}
      wrongNotes={[
        null,
        tr("Put it back in: 2(6) is 12, and the plane asks for 6. The 6 on the right is twice the x it wants, not the x itself.", "Rimettilo dentro: 2(6) fa 12, e il piano chiede 6. Il 6 a destra è il doppio della x che vuole, non la x stessa."),
        tr("The 6 landed on y, and y carries a coefficient of 0 here, so the plane never reads it. Only x is being constrained.", "Il 6 è finito sulla y, e qui la y ha coefficiente 0, quindi il piano non la legge mai. Viene vincolata solo la x."),
        tr("2(1) is 2, and the plane asks for 6. Every point on it has x = 3, whatever y and z are doing.", "2(1) fa 2, e il piano chiede 6. Ogni punto del piano ha x = 3, qualunque cosa facciano y e z."),
      ]}
      correct={0}
      explanation={<>
        <ExFormula dark={dark} accent={"#7050d0"} formula="2(3) + 0 + 0 = 6 ✓"
          caption={<>{tr(<>The wild-looking y and z meet coefficients of 0 and are multiplied away, so the plane is x = 3: a wall standing across the x axis, holding every point whose x is 3.</>, <>Le y e z dall'aria strana incontrano coefficienti 0 e vengono moltiplicate via, quindi il piano è x = 3: una parete di traverso all'asse x, che contiene ogni punto con x uguale a 3.</>)}</>}/>
        <div style={{marginTop:"0.75rem"}}>{tr(<>The near miss is <strong>(6,0,0)</strong>, which mistakes the
        6 on the right for the x coordinate itself.</>, <>Quella che ci va vicino è <strong>(6,0,0)</strong>, che scambia il 6 a destra per la coordinata x stessa.</>)}</div>
      </>}
      takeaway={<>{tr(<>A zero coefficient means that coordinate is completely unconstrained, so a plane equation tells you as much by what it leaves out as by what it contains.</>, <>Un coefficiente zero vuol dire che quella coordinata è del tutto libera, quindi un'equazione di un piano ti dice tanto con quello che lascia fuori quanto con quello che contiene.</>)}</>}
      /* The hint leads with the coefficients in front of y and z, which
         settle the question before any arithmetic starts, and substitution
         becomes the check rather than the long way round. */
      hint={<>{tr(<>Read the coefficients sitting in front of y and z before you substitute anything, and ask how much those two coordinates are allowed to matter. Whatever survives that, drop into the left side and see which one lands on 6.</>, <>Leggi i coefficienti davanti a y e z prima di sostituire qualsiasi cosa, e chiediti quanto possono contare quelle due coordinate. Quello che sopravvive mettilo nel lato sinistro e guarda quale arriva a 6.</>)}</>}
      onAnswer={v=>{if(v){pi.clearWrong();setAns(true)}else{pi.bumpWrong(tr("(6, 0, 0) reads the 6 on the right as the x coordinate. It is not: it is what 2x has to come out as, which is a different number.", "(6, 0, 0) legge il 6 a destra come la coordinata x. Non lo è: è quanto deve venire 2x, che è un altro numero."))}}}
    />
    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.11)",
        border:`1.5px solid ${pal.sage}`,fontSize:"1.3rem",color:pal.ink,lineHeight:1.85}}>
        {/* TWENTY-EIGHT RENDERED LINES, and the middle of it is a count:
            one plane, two planes, three planes, and what is left each time.
            A count of three things that are a surface, a line and a point is
            a picture of a surface, a line and a point. The catch about the
            normals is a separate thought and gets a rule and a name, because
            it is the only part a reader can get wrong. */}
        {tr(<><b style={{color:pal.sageT}}>Every equation you impose costs one degree of freedom, as long as it
        faces a genuinely new way.</b></>, <><b style={{color:pal.sageT}}>Ogni equazione che imponi costa un grado di libertà, purché guardi in una direzione davvero nuova.</b></>)}
        <div style={{display:"grid",gap:"0.45rem",marginTop:"0.7rem",
          gridTemplateColumns:"repeat(auto-fit,minmax(min(150px, 100%),1fr))"}}>
          {[
            {n:tr("One plane", "Un piano"), left:tr("two left", "ne restano due"), out:tr("a surface", "una superficie"), draw:
              <polygon points="6,26 24,14 42,20 24,32" fill={pal.sage} fillOpacity="0.32"
                stroke={pal.sage} strokeWidth="1.6"/>},
            {n:tr("Two planes", "Due piani"), left:tr("one left", "ne resta una"), out:tr("a line", "una retta"), draw:
              <line x1="7" y1="30" x2="41" y2="14" stroke={pal.sage} strokeWidth="2.4"
                strokeLinecap="round"/>},
            {n:tr("Three planes", "Tre piani"), left:tr("none left", "nessuna"), out:tr("a point", "un punto"), draw:
              <circle cx="24" cy="23" r="4.2" fill={pal.sage}/>},
          ].map(({n,left,out,draw})=>(
            <div key={n} style={{minWidth:0,padding:"0.55rem 0.7rem",borderRadius:12,
              border:`1.5px solid ${pal.sage}50`,background:dark?`${pal.sage}14`:`${pal.sage}0a`}}>
              <svg width="48" height="46" viewBox="0 0 48 46" aria-hidden="true"
                style={{display:"block"}}>{draw}</svg>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",fontWeight:800,
                letterSpacing:"0.08em",textTransform:"uppercase",color:pal.sageT}}>{n}</div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
                lineHeight:1.45}}>{tr(<>{left}, so you get {out}.</>, <>{left}, quindi ottieni {out}.</>)}</div>
            </div>
          ))}
        </div>
        <div className="kaus-prose" style={{marginTop:"0.7rem",fontSize:"1.3rem",
          color:pal.ink,lineHeight:1.7}}>{tr(<>
          Every room you have ever stood in is three simultaneous plane equations, and the corner
          you are looking at is their unique solution.
        </>, <>Ogni stanza in cui sei mai stato è tre equazioni di piani simultanee, e l'angolo che stai guardando è la loro unica soluzione.</>)}</div>
        <div style={{marginTop:"0.75rem",paddingTop:"0.65rem",
          borderTop:`1px solid ${pal.sage}40`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",fontWeight:800,
            letterSpacing:"0.11em",textTransform:"uppercase",color:pal.sageT,
            marginBottom:"0.3rem"}}>{tr(<>The catch, and it is about normals</>, <>Il tranello, e riguarda le normali</>)}</div>
          <div className="kaus-prose" style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.7}}>{tr(<>
            Tilt a third plane so that its normal is a mixture of the other two, as x+y=0, y+z=0,
            x−z=0 do, and no two of them are parallel yet the third asks for nothing the first two
            had not already asked. All three then share a whole line, or, if the right-hand sides
            disagree, nothing at all.
          </>, <>Inclina un terzo piano in modo che la sua normale sia un miscuglio delle altre due, come fanno x+y=0, y+z=0, x−z=0, e nessuno dei tre è parallelo a un altro eppure il terzo non chiede niente che i primi due non avessero già chiesto. Allora tutti e tre condividono un'intera retta, oppure, se i lati destri non sono d'accordo, niente del tutto.</>)}</div>
        </div>
      </div>
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label={tr("ax+by+cz=d is n·r=d · (a,b,c) is the normal · 2 planes→line · 3 planes→point", "ax+by+cz=d è n·r=d · (a,b,c) è la normale · 2 piani→retta · 3 piani→punto")}/>
      <Next dark={dark} onClick={next} label={tr("The shortest way to a plane →", "La via più breve verso un piano →")}/>
    </motion.div>}
  </>
}

function G3D_S7({next,dark}){
  const pal=P(dark)
  const[step,setStep]=useState(0)
  const[predicted,setPredicted]=useState(null)
  const[kMult,setKMult]=useState(1)
  const[done,setDone]=useState(false)
  // The call below is one of two things this slide asks, so it is what the
  // verdict at the foot reports on.
  const predTally=useSlideTally()
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",7000)},[])

  // All positions pre-calculated, nothing overlaps
  // W=300, H=220, iso=(x,y,z)=>[W/2+(x-y)*26, 180-(x+y)*14-z*26]
  const W=300,H=220
  const iso=(x,y,z)=>[W/2+(x-y)*26,180-(x+y)*14-z*26]
  const O=iso(0,0,0)
  const PP=iso(2,2,2)       // (150,72)
  const FOOT=iso(1,1,1)     // (150,126), plane centroid: label at corner
  const CORN=iso(3,0,0)     // (228,138), diagonal path end
  const planePoly=[iso(3,0,0),iso(0,3,0),iso(0,0,3)]
    .map(([x,y])=>`${x.toFixed(0)},${y.toFixed(0)}`).join(" ")
  // The z label used to sit 6 right and 6 up from the axis tip at (150, 89),
  // and P is at iso(2,2,2), which this projection sends to (150, 72): the
  // same vertical line, directly above the tip. The name of the axis landed
  // against the bottom-right of the dot and read as a subscript on it. It
  // moves to the left of the axis and below the tip instead, where the only
  // thing near it is empty board: clear of P's own label, which is anchored
  // end at x=134, and above the plane's left edge, which passes x=132 at
  // y=110.
  const axPts=[[iso(4,0,0),pal.warm,8,4,"x"],[iso(0,4,0),pal.sage,-18,4,"y"],[iso(0,0,3.5),"#7050d0",-18,8,"z"]]

  // Step 2 right-angle box at foot (pre-computed: sq1,sq2,sq3)
  const sq="150,115 161,115 161,126"

  const stepCols=[pal.sand,"#c04000","#7050d0"]

  return<>
    <SlideIntro dark={dark} beats={[{mood:"challenge",eyebrow:"Coach Pi",text:tr("Everyone forgets the last step here: divide by the length of the normal.", "Qui tutti dimenticano l'ultimo passo: dividere per la lunghezza della normale.")}]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}}>
      <SlideEyebrow dark={dark} color={pal.sand}>{tr(<>Distances in 3D</>, <>Distanze in 3D</>)}</SlideEyebrow>
      <div style={{borderLeft:`5px solid ${pal.sand}`,paddingLeft:"1.2rem",marginBottom:"0.9rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.82rem",fontWeight:800,
          color:pal.ink,lineHeight:1.22,letterSpacing:"-0.015em",marginBottom:"0.65rem"}}>{tr(<>
          The shortest path to a plane is always perpendicular, because every other
          path is the hypotenuse.
        </>, <>La via più breve verso un piano è sempre perpendicolare, perché ogni altra via è l'ipotenusa.</>)}</div>
        {/* The figure opens on its first tab, which draws the plane, the
            point and the question and nothing else. The two candidate paths
            belong to the second tab, so they are named as something the
            figure will draw rather than as something already on it. Both of
            them leave P and land on the plane, the direction the figure's own
            card gives them. */}
        {/* THE THREAD: a quiet hand-off from the slide before, kept out of the
            paragraph below so neither of them reads as a wall. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.24rem,4vw,1.34rem)",
          fontWeight:500,color:pal.ink,lineHeight:1.6,
          marginTop:"0.75rem",marginBottom:"1rem",
          padding:"0.85rem 1rem",borderRadius:14,
          borderLeft:`5px solid ${pal.sand}`,
          background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>{tr(<>
          A plane’s equation turned out to be a dot product in disguise, which is exactly why the
          shortest way down to one is so cheap to find.
        </>, <>L'equazione di un piano si è rivelata un prodotto scalare travestito, ed è esattamente per questo che la via più breve per scenderci è così economica da trovare.</>)}</div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
          color:pal.ink,lineHeight:1.9}}>
          {/* THIS PARAGRAPH DESCRIBED THE PICTURE TO SOMEBODY LOOKING AT IT.
              Three of its four lines said what the tabs below would draw: two
              paths, one slanting and one dropping square on, both measured.
              The figure does all of that on contact, and the tabs are
              labelled. What a reader cannot get from the picture is which
              point and which plane, so that is what is left. */}{tr(<>
          Below, <strong style={{color:TXT("#7050d0", dark)}}>P=(2,2,2)</strong> sits off the
          plane x+y+z=3, and there is only one question worth asking about them.
        </>, <>Qui sotto, <strong style={{color:TXT("#7050d0", dark)}}>P=(2,2,2)</strong> sta fuori dal piano x+y+z=3, e c'è una sola domanda che vale la pena fare su di loro.</>)}</div>
      </div>
    </motion.div>

    {/* The distance formula leads, with its two halves in the two colours the
        steps below take them apart in: the sand numerator, the purple
        normalising denominator. */}
    <Hero dark={dark} fit={6.1}>
      D = <span style={{color:pal.sandT}}>|ax₀+by₀+cz₀−k|</span>
      {" / "}
      <span style={{color:TXT("#7050d0", dark)}}>√(a²+b²+c²)</span>
    </Hero>
    <div style={{textAlign:"center",fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
      color:pal.ink2,marginTop:"-0.7rem",marginBottom:"0.9rem"}}>{tr(<>
      for the plane ax+by+cz=k
    </>, <>per il piano ax+by+cz=k</>)}</div>

    {/* Both halves of the formula are named, so it does not read as two
        things to remember in the right order. Both are things the previous
        slide already built: the numerator is n·P compared against the k that
        defines the plane, and the denominator is the length of that same
        n. */}
    <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(230px, 100%), 1fr))",gap:"0.5rem",
      marginBottom:"0.95rem"}}>
      {[
        {col:pal.sand,h:tr("the top: |n·P − k|", "sopra: |n·P − k|"),t:tr("how badly P misses", "quanto P manca il bersaglio"),
         b:<>{tr(<>Feed P into the plane’s own equation. A point on the plane gives exactly k, so this is the <b style={{color:pal.sandT}}>amount by which P fails to satisfy it</b>. Bigger miss, further away.</>, <>Metti P nell'equazione del piano stesso. Un punto sul piano dà esattamente k, quindi questa è la <b style={{color:pal.sandT}}>quantità di cui P non la soddisfa</b>. Più grande l'errore, più lontano.</>)}</>},
        {col:"#7050d0",h:tr("the bottom: |n|", "sotto: |n|"),t:tr("the unit conversion", "la conversione di unità"),
         b:<>{tr(<>That miss is measured in whatever units n happens to be scaled in. Dividing by its length <b style={{color:TXT("#7050d0", dark)}}>converts it into real distance</b>, and that is the step everybody forgets.</>, <>Quell'errore è misurato in qualunque unità abbia per caso la scala di n. Dividere per la sua lunghezza <b style={{color:TXT("#7050d0", dark)}}>lo trasforma in una distanza vera</b>, ed è il passo che tutti dimenticano.</>)}</>},
      ].map(({col,h,t,b})=>(
        <div key={h} style={{borderRadius:12,padding:"0.8rem 0.95rem",
          border:`2px solid ${col}`,background:dark?`${col}12`:`${col}08`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:800,
            color:TXT(col, dark),marginBottom:"0.25rem"}}>{h}</div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:800,
            color:pal.ink,lineHeight:1.35,marginBottom:"0.4rem"}}>{t}</div>
          <div style={{fontSize:"1.2rem",color:pal.ink2,lineHeight:1.62}}>{b}</div>
        </div>
      ))}
    </div>

    {/* Where the division comes from. Walking from P along n is the only
        route that reaches the plane perpendicularly, and the |n| downstairs
        is what survives the cancellation. */}
    <div style={{borderRadius:12,padding:"0.8rem 1rem",marginBottom:"0.95rem",
      borderLeft:`5px solid #7050d0`,background:dark?"rgba(112,80,208,0.1)":"rgba(112,80,208,0.07)"}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
        letterSpacing:"0.1em",textTransform:"uppercase",color:TXT("#7050d0", dark),
        marginBottom:"0.35rem"}}>{tr(<>Where the division comes from</>, <>Da dove viene la divisione</>)}</div>
      {/* FOUR ALGEBRAIC MOVES IN ONE 81-WORD SENTENCE. Every one of them
          ends in a formula, and strung together in prose the formulas read
          as one long expression nobody can step through. One move per
          line, the answer carrying the weight. No second rail inside this
          one: at phone width a nested gutter leaves about five words a
          line. */}
      <div style={{display:"flex",flexDirection:"column",gap:"0.5rem",
        fontSize:"1.2rem",color:pal.ink,lineHeight:1.7}}>
        <div>{tr(<>Leave P and walk along <b style={{color:TXT("#7050d0", dark)}}>n</b>, the one
          direction that meets the plane square on. You are now at <b style={{whiteSpace:"nowrap"}}>P − t·n</b>.</>, <>Lascia P e cammina lungo <b style={{color:TXT("#7050d0", dark)}}>n</b>, l'unica direzione che incontra il piano ad angolo retto. Ora sei in <b style={{whiteSpace:"nowrap"}}>P − t·n</b>.</>)}</div>
        <div>{tr(<>You land the moment that point satisfies the plane: <b style={{whiteSpace:"nowrap"}}>n·P − t|n|² = k</b>,
          which hands you <b style={{whiteSpace:"nowrap"}}>t = (n·P − k) / |n|²</b>.</>, <>Arrivi nel momento in cui quel punto soddisfa il piano: <b style={{whiteSpace:"nowrap"}}>n·P − t|n|² = k</b>, il che ti dà <b style={{whiteSpace:"nowrap"}}>t = (n·P − k) / |n|²</b>.</>)}</div>
        <div>{tr(<>The walk itself was <b style={{whiteSpace:"nowrap"}}>t·n</b>, so the ground you covered is <b style={{whiteSpace:"nowrap"}}>|t|·|n|</b>.</>, <>Il cammino stesso è stato <b style={{whiteSpace:"nowrap"}}>t·n</b>, quindi la strada che hai percorso è <b style={{whiteSpace:"nowrap"}}>|t|·|n|</b>.</>)}</div>
        <div style={{fontWeight:700}}>{tr(<>One of the two <b>|n|</b>s cancels:{" "}
          <b style={{color:TXT("#7050d0", dark),whiteSpace:"nowrap"}}>D = |n·P − k| / |n|</b>.</>, <>Uno dei due <b>|n|</b> si semplifica: <b style={{color:TXT("#7050d0", dark),whiteSpace:"nowrap"}}>D = |n·P − k| / |n|</b>.</>)}</div>
        <div style={{color:pal.ink2}}>{tr(<>Which is why the bottom of that fraction is the
          plain length of n, and never its square.</>, <>Ed è per questo che sotto quella frazione c'è la semplice lunghezza di n, e mai il suo quadrato.</>)}</div>
      </div>
    </div>

    <div style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",
      border:`2px solid ${stepCols[step]}55`,
      boxShadow:dark?`0 8px 32px ${stepCols[step]}22`:`0 6px 24px ${stepCols[step]}12`,
      transition:"border-color 0.3s,box-shadow 0.3s"}}>

      {/* Tabs */}
      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr"}}>
        {[tr("1 · Setup", "1 · Impostazione"),tr("2 · Why ⊥?", "2 · Perché ⊥?"),tr("3 · Formula", "3 · Formula")].map((lbl,n)=>(
          <motion.button key={n} whileHover={step===n?{}:{backgroundColor:dark?"rgba(255,255,255,0.08)":"rgba(0,0,0,0.09)"}} whileTap={{scale:0.96}} onClick={()=>setStep(n)}
            // "3 · Formula" is 100px at 0.95rem and a third of this panel is
            // 98 of usable tab, so one tab of the three stood two lines tall.
            // A hair smaller fits all three and stays well above the size a
            // label may not go under.
            // THAT WAS MEASURED AT 390 AND 320 IS NARROWER. A third of the
            // panel is 76 of usable tab there, and no size at or above the
            // project's 12.4px floor puts eleven monospace characters in
            // 76: the tab ran 41px out through a panel with overflow
            // hidden, so the reader was offered a tab called "3 · Formu".
            // Below 390 the label is allowed to take a second line
            // instead, and the grid gives all three tabs that height, so
            // it reads as the narrow layout rather than as one tab gone
            // wrong. Nothing changes from 390 up, where all three still
            // fit on one line.
            style={{padding:"0.52rem 0.2rem",borderTop: "none", borderBottom: "none", borderLeft: "none",cursor:"pointer",
              fontSize:"clamp(12.4px,3.6vw,0.93rem)",fontFamily:"'DM Mono',monospace",
              fontWeight:700,lineHeight:1.25,
              background:step===n?whiteOn(stepCols[n]):(dark?"rgba(0,0,0,0.25)":"rgba(0,0,0,0.05)"),
              // An inactive tab is still a tab: its name is what the reader
              // decides on, and at rgba(0,0,0,0.32) it measured 2.20:1. The
              // active tab is told apart by its FILL, not by the other tabs
              // being hard to read.
              color:TXT(step===n?"#fff":(dark?"rgba(255,255,255,0.72)":pal.ink2), dark),
              borderRight:n<2?"1px solid rgba(128,128,128,0.12)":"none",
              transition:"all 0.18s"}}>
            {lbl}
          </motion.button>
        ))}
      </div>

      {/* SVG */}
      <div style={{background:dark?"#100e08":"#fdfaf4"}}>
        <AnimatePresence mode="wait">
          {/* Three tabs, three completely different pictures of the same
              question, and the tab names say only Setup, Why perpendicular
              and Formula. The frame is where the argument is: one plane and
              a point floating off it, then the two candidate routes down
              with one visibly longer, then the perpendicular drop with its
              right-angle mark. Said as one sentence for all three the label
              would describe none of them. */}
          <motion.svg key={step} role="img" aria-label={
              step===0?tr("A tilted plane drawn in perspective on three faint axes, labelled x + y + z = 3, with a single point P floating above it and the caption: how far is P from the plane?", "Un piano inclinato disegnato in prospettiva su tre assi tenui, etichettato x + y + z = 3, con un solo punto P sospeso sopra e la didascalia: quanto dista P dal piano?")
              :step===1?tr("The same plane and point, now with two routes drawn from P down to it: a red one running diagonally across to a corner, and a shorter one dropping more directly. The two are plainly different lengths, and only one of them can be the distance.", "Lo stesso piano e lo stesso punto, ora con due percorsi tracciati da P fino al piano: uno rosso che va in diagonale verso un angolo, e uno più corto che scende più diretto. I due hanno chiaramente lunghezze diverse, e solo uno può essere la distanza.")
              :tr("The same plane and point, with one line dropped from P straight onto the plane and a small square at the foot marking that it meets the surface at a right angle. The formula for its length sits in a box in the corner.", "Lo stesso piano e lo stesso punto, con una retta calata da P dritta sul piano e un quadratino al piede che segna che incontra la superficie ad angolo retto. La formula per la sua lunghezza sta in un riquadro nell'angolo.")}
            initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}}
            transition={{duration:0.22}}
            viewBox={`0 0 ${W} ${H}`} width="100%" style={{display:"block"}}>

            {/* Axes, always faint */}
            {axPts.map(([pt,col,dx,dy,l],i)=>(
              <g key={i}>
                <line x1={O[0]} y1={O[1]} x2={pt[0]} y2={pt[1]}
                  stroke={col} strokeWidth={1.5} opacity={0.18}/>
                <text x={pt[0]+dx} y={pt[1]+dy} fontSize={15}
                  fontFamily="DM Mono" fill={TXT(col, dark)} fontWeight={700}>{l}</text>
              </g>
            ))}

            {/* Plane, always */}
            <polygon points={planePoly}
              fill={`${pal.sand}15`} stroke={pal.sand}
              strokeWidth={2} strokeOpacity={0.55}/>
            {/* Plane label: near the (3,0,0) corner, NOT at the centroid,
                which is FOOT */}
            <text x={238} y={152} fontSize={14} fontFamily="DM Mono"
              fill={TXT(pal.sand, dark)} fontWeight={700}>x+y+z=3</text>

            {/* ── STEP 0: just P, just the question ── */}
            {step===0&&<>
              {/* P dot */}
              <circle cx={PP[0]} cy={PP[1]} r={9}
                fill="#7050d0" stroke={dark?"#100e08":"#fdfaf4"} strokeWidth={2.5}/>
              {/* P label, to the left, clear */}
              <text x={PP[0]-16} y={PP[1]+5} fontSize={16}
                fontFamily="DM Mono" fill="#7050d0" fontWeight={700}
                textAnchor="end">P</text>
              {/* "how far?", bottom center, no overlap */}
              <text x={W/2} y={H-10} fontSize={15} fontFamily="DM Mono" textAnchor="middle"
                fontWeight={700}
                fill={dark?"rgba(255,255,255,0.55)":"rgba(0,0,0,0.45)"}>{tr(<>
                how far is P from the plane?
              </>, <>quanto dista P dal piano?</>)}</text>
            </>}

            {/* ── STEP 1: two paths, nothing else ── */}
            {step===1&&<>
              {/* Red diagonal, PP → CORNER */}
              <line x1={PP[0]} y1={PP[1]} x2={CORN[0]} y2={CORN[1]}
                stroke="#e05030" strokeWidth={3}
                strokeDasharray="8,5" strokeLinecap="round" opacity={0.9}/>
              {/* Green perpendicular, PP → FOOT */}
              <line x1={PP[0]} y1={PP[1]} x2={FOOT[0]} y2={FOOT[1]}
                stroke="#40c070" strokeWidth={4} strokeLinecap="round"/>
              {/* Right angle at foot, pre-computed sq points */}
              <polyline points={sq}
                fill="none" stroke="#40c070" strokeWidth={2} opacity={0.85}/>
              {/* Labels, pre-placed, no overlaps */}
              {/* "3.00 longer", RIGHT of red line, clear of green */}
              <text x={201} y={84} fontSize={16} fontFamily="DM Mono"
                fill="#e05030" fontWeight={700} textAnchor="start">3.00</text>
              <text x={201} y={99} fontSize={15} fontFamily="DM Mono"
                fill="#e05030" opacity={0.85} textAnchor="start" fontWeight={700}>{tr(<>longer ✗</>, <>più lungo ✗</>)}</text>
              {/* "1.73 shortest", left of green line, clear */}
              <text x={130} y={99} fontSize={16} fontFamily="DM Mono"
                fill="#40c070" fontWeight={700} textAnchor="end">1.73</text>
              <text x={130} y={114} fontSize={15} fontFamily="DM Mono"
                fill="#40c070" opacity={0.9} textAnchor="end" fontWeight={700}>{tr(<>shortest ✓</>, <>il più corto ✓</>)}</text>
              {/* In this projection the normal (1,1,1) lands on the same
                  screen line as the z axis, so without this the green drop
                  reads as "straight down in z" rather than "along n". */}
              <text x={130} y={129} fontSize={12} fontFamily="DM Mono"
                fill="#40c070" opacity={0.85} textAnchor="end" fontWeight={700}>{tr(<>along n = (1,1,1)</>, <>lungo n = (1,1,1)</>)}</text>
              {/* P dot */}
              <circle cx={PP[0]} cy={PP[1]} r={8}
                fill="#7050d0" stroke={dark?"#100e08":"#fdfaf4"} strokeWidth={2.5}/>
              <text x={PP[0]+14} y={PP[1]+5} fontSize={14}
                fontFamily="DM Mono" fill="#7050d0" fontWeight={700}>P</text>
              {/* CORNER dot + label, right side */}
              <circle cx={CORN[0]} cy={CORN[1]} r={5}
                fill={pal.sand} stroke={dark?"#100e08":"#fdfaf4"} strokeWidth={1.5}/>
              {/* FOOT dot, no text label: the right-angle box speaks
                  for itself */}
              <circle cx={FOOT[0]} cy={FOOT[1]} r={6}
                fill="#40c070" stroke={dark?"#100e08":"#fdfaf4"} strokeWidth={2}/>
            </>}

            {/* ── STEP 2: perpendicular + formula box only ── */}
            {step===2&&<>
              {/* Perpendicular line */}
              <line x1={PP[0]} y1={PP[1]} x2={FOOT[0]} y2={FOOT[1]}
                stroke="#7050d0" strokeWidth={4} strokeLinecap="round" opacity={0.9}/>
              {/* Right angle */}
              <polyline points={sq}
                fill="none" stroke="#7050d0" strokeWidth={1.8} opacity={0.5}/>
              {/* Formula box, top right, where no plane corner can
                  overlap it */}
              <rect x={180} y={14} width={112} height={96} rx={10}
                fill={dark?"rgba(112,80,208,0.18)":"rgba(112,80,208,0.1)"}
                stroke="#7050d0" strokeWidth={1.5} strokeOpacity={0.45}/>
              <text x={236} y={36} fontSize={15} fontFamily="DM Mono"
                fill="#7050d0" textAnchor="middle" opacity={0.8} fontWeight={700}>d =</text>
              <text x={236} y={57} fontSize={14} fontFamily="DM Mono"
                fill="#7050d0" textAnchor="middle" fontWeight={700}>|2+2+2 − 3|</text>
              <line x1={188} y1={64} x2={284} y2={64}
                stroke="#7050d0" strokeWidth={1.5} opacity={0.4}/>
              <text x={236} y={81} fontSize={14} fontFamily="DM Mono"
                fill="#7050d0" textAnchor="middle" fontWeight={700}>√3</text>
              <text x={236} y={103} fontSize={18} fontFamily="DM Mono"
                fill="#7050d0" textAnchor="middle" fontWeight={700}>= 1.732</text>
              {/* P dot, label to the left */}
              <circle cx={PP[0]} cy={PP[1]} r={8}
                fill="#7050d0" stroke={dark?"#100e08":"#fdfaf4"} strokeWidth={2.5}/>
              <text x={PP[0]-14} y={PP[1]+5} fontSize={15}
                fontFamily="DM Mono" fill="#7050d0" fontWeight={700}
                textAnchor="end">P=(2,2,2)</text>
              {/* FOOT dot, label to the left */}
              <circle cx={FOOT[0]} cy={FOOT[1]} r={6}
                fill={pal.sand} stroke={dark?"#100e08":"#fdfaf4"} strokeWidth={2}/>
              <text x={FOOT[0]-14} y={FOOT[1]+5} fontSize={15}
                fontFamily="DM Mono" fill={TXT(pal.sand, dark)} textAnchor="end" fontWeight={700}>(1,1,1)</text>
            </>}

          </motion.svg>
        </AnimatePresence>
      </div>

      {/* Caption */}
      <div style={{padding:"0.8rem 1.1rem",minHeight:78,
        background:dark?"rgba(0,0,0,0.18)":"rgba(0,0,0,0.04)",
        borderTop:`1px solid ${stepCols[step]}22`}}>
        <AnimatePresence mode="wait">
          <motion.div key={step} initial={{opacity:0,y:4}} animate={{opacity:1,y:0}}
            exit={{opacity:0}} transition={{duration:0.18}}>
            {step===0&&<div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
              color:pal.ink,lineHeight:1.7}}>{tr(<>
              P=(2,2,2) floats above the plane x+y+z=3. Infinitely many paths run from
              P down to it, each a different length. Which one is shortest?
            </>, <>P=(2,2,2) è sospeso sopra il piano x+y+z=3. Da P scendono infiniti percorsi fino al piano, ognuno di lunghezza diversa. Qual è il più corto?</>)}</div>}
            {step===1&&<div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
              color:pal.ink,lineHeight:1.7}}>{tr(<>
              The red diagonal (3.00) against the green perpendicular (1.73). Any path
              that is not perpendicular forms a right triangle with the perpendicular,{" "}
              <strong style={{color:pal.sageT}}>which makes it the hypotenuse, so it is always longer</strong>. Pythagoras guarantees it.
            </>, <>La diagonale rossa (3,00) contro la perpendicolare verde (1,73). Ogni percorso che non è perpendicolare forma un triangolo rettangolo con la perpendicolare, <strong style={{color:pal.sageT}}>il che lo rende l'ipotenusa, quindi è sempre più lungo</strong>. Lo garantisce Pitagora.</>)}</div>}
            {step===2&&<div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
              color:pal.ink,lineHeight:1.7}}>
              {tr(<><strong>Numerator</strong> |2+2+2−3|=3: how badly P misses satisfying the equation.
              {" "}<strong>Denominator</strong> √3=|n|: it divides out how you happened to write
              that equation, so every version of the plane gives the same answer.
            </>, <><strong>Numeratore</strong> |2+2+2−3|=3: quanto P non riesce a soddisfare l'equazione. <strong>Denominatore</strong> √3=|n|: toglie di mezzo il modo in cui ti è capitato di scrivere quell'equazione, così ogni versione del piano dà la stessa risposta.</>)}</div>}
          </motion.div>
        </AnimatePresence>
      </div>

      {/* Nav */}
      <div style={{display:"flex",gap:"0.5rem",padding:"0.5rem 1rem",
        background:dark?"rgba(0,0,0,0.18)":"rgba(0,0,0,0.04)",
        borderTop:"1px solid rgba(128,128,128,0.11)"}}>
        <motion.button whileHover={{x:-2}} whileTap={{scale:0.97}}
          onClick={()=>setStep(s=>Math.max(0,s-1))} disabled={step===0}
          style={{padding:"0.38rem 0.9rem",border:`1.5px solid ${pal.sand}55`,
            borderRadius:6,background:"none",cursor:step===0?"default":"pointer",
            /* off, not erased: a near-background colour under an opacity of
               its own measured 1.2:1, so one dimming carries it now */
            color:step===0?quietText(dark):TXT(pal.sandT, dark),
            fontFamily:"'DM Mono',monospace",
            fontSize:"0.93rem",fontWeight:700}}>{tr(<>
          ← back
        </>, <>← indietro</>)}</motion.button>
        <motion.button
          whileHover={step<2?{scale:1.03,y:-1}:{}}
          whileTap={step<2?{scale:0.97}:{}}
          onClick={()=>setStep(s=>Math.min(2,s+1))} disabled={step===2}
          style={{flex:1,padding:"0.55rem 0.5rem",border:"none",borderRadius:12,
            background:step===2
              ?"rgba(128,128,128,0.1)"
              :`linear-gradient(135deg,${stepCols[Math.min(step+1,2)]},${stepCols[Math.min(step+1,2)]}cc)`,
            cursor:step===2?"default":"pointer",
            color:step===2?quietText(dark):"#fff",
            fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,
            letterSpacing:"0.02em",
            boxShadow:step<2?`0 4px 16px ${stepCols[Math.min(step+1,2)]}55`:"none",
            transition:"box-shadow 0.2s"}}>
          {step===0?tr("why perpendicular? →", "perché perpendicolare? →"):step===1?tr("show the formula →", "mostra la formula →"):"done ✓"}
        </motion.button>
      </div>
    </div>

    {/* Predict-then-confirm: does scaling the equation change the real
        distance? */}
    <div style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",
      border:`2px solid ${pal.sand}55`,
      boxShadow:dark?`0 8px 32px ${pal.sand}22`:`0 6px 24px ${pal.sand}12`}}>
      <div style={{background:dark?"linear-gradient(135deg,#241a06,#3a2c0a)":"linear-gradient(135deg,#7a5c18,#a8893e)",
        padding:"0.7rem 1.1rem"}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",color:"rgba(255,255,255,0.95)",fontWeight:700,letterSpacing:"0.02em"}}>{tr(<>
          Same plane, rewritten. Call it before you drag
        </>, <>Stesso piano, riscritto. Dillo prima di trascinare</>)}</div>
      </div>
      <div className="kaus-cardx" style={{padding:"1rem 1.1rem",background:dark?"rgba(0,0,0,0.18)":"rgba(0,0,0,0.03)"}}>
        <>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.75,marginBottom:"1rem"}}>
            {/* The multiplier is m, not k: the hero formula two blocks up
                defines k as the plane's right-hand side, and one letter
                meaning two different things within a screen of each other is
                what this avoids. */}{tr(<>
            x+y+z=3 and 2x+2y+2z=6 describe the exact same plane: same surface, same position.
            Multiply the whole equation through by any m and it is still that plane.
            Does the <strong>real</strong> distance from P=(2,2,2) to it change when you do that?
          </>, <>x+y+z=3 e 2x+2y+2z=6 descrivono esattamente lo stesso piano: stessa superficie, stessa posizione. Moltiplica tutta l'equazione per un m qualsiasi ed è ancora quel piano. La distanza <strong>vera</strong> da P=(2,2,2) cambia quando lo fai?</>)}</div>
          <div style={{display:"flex",flexWrap:"wrap",gap:"0.6rem"}}>
            {[["changes",tr("Yes, it changes", "Sì, cambia")],["same",tr("No, stays the same", "No, resta uguale")]].map(([k,t])=>(
              <motion.button key={k} whileHover={predicted?{}:{scale:1.03,y:-1}} whileTap={{scale:0.96}}
                onClick={()=>{if(!predicted){setPredicted(k);predTally.mark(k==="same", true)}}}
                style={{flex:"1 1 10rem",padding:"0.75rem",borderRadius:12,
                  border:`1.5px solid ${predicted&&k==="same"?pal.sage:pal.sand}`,
                  background:predicted===k?(dark?`${pal.sand}2a`:`${pal.sand}18`):"none",
                  opacity:predicted&&predicted!==k&&k!=="same"?0.5:1,
                  color:TXT(predicted&&k==="same"?pal.sage:pal.sand, dark),
                  fontFamily:"'DM Mono',monospace",fontWeight:700,fontSize:"1.03rem",
                  cursor:predicted?"default":"pointer"}}>
                {predicted?(k==="same"?"✓ ":predicted===k?"✗ ":""):""}{t}</motion.button>
            ))}
          </div>
        </>
        {predicted!==null&&<>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,fontStyle:"italic",marginBottom:"0.9rem"}}>
            {/* This call site says m, the same name the rest of the panel
                uses for the multiplier. Saying k here would point at the
                plane's right-hand side instead. */}{tr(<>
            Your call: </>, <>La tua risposta: </>)}{predicted==="changes"?tr("the distance changes", "la distanza cambia"):tr("the distance stays the same", "la distanza resta uguale")}{tr(<>. Drag m and watch both readouts.
          </>, <>. Trascina m e guarda entrambe le letture.</>)}</div>
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"0.6rem",marginBottom:"0.85rem"}}>
            <div style={{borderRadius:12,padding:"0.7rem 0.8rem",background:dark?"rgba(163,45,45,0.12)":"rgba(163,45,45,0.11)",border:"1.5px solid rgba(163,45,45,0.35)"}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",color:TXT("#A32D2D", dark),fontWeight:700,marginBottom:"0.25rem",textTransform:"uppercase",letterSpacing:"0.04em"}}>{tr(<>raw · forgot to ÷|n|</>, <>grezza · dimenticato ÷|n|</>)}</div>
              <motion.div key={kMult} initial={{scale:1.2}} animate={{scale:1}} style={{fontFamily:"'DM Mono',monospace",fontSize:"1.7rem",color:TXT("#A32D2D", dark),fontWeight:800}}>{3*kMult}</motion.div>
            </div>
            <div style={{borderRadius:12,padding:"0.7rem 0.8rem",background:dark?"rgba(45,90,78,0.12)":"rgba(45,90,78,0.11)",border:`1.5px solid ${pal.sage}55`}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",color:pal.sageT,fontWeight:700,marginBottom:"0.25rem",textTransform:"uppercase",letterSpacing:"0.04em"}}>{tr(<>real distance · ÷|n|</>, <>distanza vera · ÷|n|</>)}</div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.7rem",color:pal.sageT,fontWeight:800}}>√3 ≈ 1.73</div>
            </div>
          </div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",color:pal.ink2,marginBottom:"0.4rem"}}>{tr(<>
            equation: {kMult}x+{kMult}y+{kMult}z = {3*kMult} &nbsp;·&nbsp; |n| = {kMult}√3
          </>, <>equazione: {kMult}x+{kMult}y+{kMult}z = {3*kMult}  ·  |n| = {kMult}√3</>)}</div>
          <DragGauge value={kMult} onChange={setKMult} min={1} max={5} step={1} dark={dark} accent={pal.sand} pulse
            ariaLabel={tr("the multiplier m", "il moltiplicatore m")} valueText={`m = ${kMult}`}/>
          {/* A predict-then-drag is the best kind of playground here, and it
              still needs one line saying what the drag settles. */}
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.75,marginTop:"0.75rem"}}>
            {kMult===1
              ?tr("m=1: the plane’s original form, where both numbers happen to agree.", "m=1: la forma originale del piano, dove i due numeri per caso coincidono.")
              :tr(`At m=${kMult} the raw number climbs to ${3*kMult}, `, `Con m=${kMult} il numero grezzo sale a ${3*kMult}, `)+
               (predicted==="changes"
                 ?tr("looks like you were onto something, until you check the right-hand column.", "sembra che fossi sulla strada giusta, finché non controlli la colonna di destra.")
                 :tr("exactly the trap you were right to distrust.", "esattamente la trappola di cui avevi ragione a diffidare."))+
               tr(` The real distance, after dividing by |n|=${kMult}√3, `, ` La distanza vera, dopo aver diviso per |n|=${kMult}√3, `)+
               (predicted==="same"?tr("holds exactly where you called it: ", "tiene esattamente dove avevi detto: "):tr("refuses to move, unlike what you guessed: ", "si rifiuta di muoversi, al contrario di quello che avevi detto: "))+
               tr("√3, always. The denominator is what cancels out how you happened to write the equation.", "√3, sempre. Il denominatore è ciò che toglie di mezzo il modo in cui ti è capitato di scrivere l'equazione.")}
          </div>
        </>}
      </div>
    </div>

    {/* Point and plane lead, and the question asks for the distance outright
        rather than for what is true about it with the two givens buried
        inside the sentence. */}
    {/* Flavour "work": the predict-then-drag above has already shown that the
        numerator moves and the real distance does not. All that is left is to
        run both steps on a fresh point, division included. */}
    <NumQ dark={dark}
      topic={tr("Run it once yourself", "Fallo girare una volta tu")}
      accent={pal.sand}
      flavour="work"
      coachTip={tr("Both halves move when you scale the equation. That is the point: work out each one and watch them cancel.", "Entrambe le metà si muovono quando scali l'equazione. È proprio questo il punto: calcolale entrambe e guardale semplificarsi.")}
      q={<>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.7rem",fontWeight:800,
          color:pal.sandT,lineHeight:1.25,marginBottom:"0.5rem"}}>2x + 4y + 4z = 18</div>
        <div style={{fontSize:"1.3rem",fontWeight:700,color:pal.ink,lineHeight:1.5}}>{tr(<>
          How far is <b style={{color:TXT("#7050d0", dark)}}>P = (1, 1, 1)</b> from this plane?
          Two decimal places.
        </>, <>Quanto dista <b style={{color:TXT("#7050d0", dark)}}>P = (1, 1, 1)</b> da questo piano? Due cifre decimali.</>)}</div>
      </>}
      answer="1.33"
      explanation={<>
        <ExSteps dark={dark} accent={pal.sand} steps={[
          <>{tr(<>Feed P into the left side: <strong>2 + 4 + 4 = 10</strong>, against a right side of <strong>18</strong>, so the miss is <strong>|10 − 18| = 8</strong>.</>, <>Metti P nel lato sinistro: <strong>2 + 4 + 4 = 10</strong>, contro un lato destro di <strong>18</strong>, quindi l'errore è <strong>|10 − 18| = 8</strong>.</>)}</>,
          <>{tr(<>The normal is <strong>n = (2,4,4)</strong>, so <strong>|n| = √(4+16+16) = √36 = 6</strong>.</>, <>La normale è <strong>n = (2,4,4)</strong>, quindi <strong>|n| = √(4+16+16) = √36 = 6</strong>.</>)}</>,
          <>{tr(<>Divide: <strong>8 / 6 = 1.33</strong>.</>, <>Dividi: <strong>8 / 6 = 1,33</strong>.</>)}</>,
        ]}/>
        <ExNote dark={dark} accent={pal.sand} label={tr("Why 8 was never the answer", "Perché 8 non è mai stata la risposta")}>{tr(<>
          Halve the whole equation and you get <strong>x+2y+2z = 9</strong>, the same plane, where
          the miss is <strong>4</strong> and <strong>|n| = 3</strong>. Both halves halved, and the
          quotient did not move: <strong>4/3</strong> again.
        </>, <>Dimezza tutta l'equazione e ottieni <strong>x+2y+2z = 9</strong>, lo stesso piano, dove l'errore è <strong>4</strong> e <strong>|n| = 3</strong>. Entrambe le metà dimezzate, e il quoziente non si è mosso: di nuovo <strong>4/3</strong>.</>)}</ExNote>
      </>}
      takeaway={<>{tr(<>The numerator belongs to how the plane was written; the quotient belongs to the plane. Scale the equation and both halves scale together, which is why the division is there at all.</>, <>Il numeratore appartiene al modo in cui è stato scritto il piano; il quoziente appartiene al piano. Scala l'equazione ed entrambe le metà scalano insieme, ed è per questo che la divisione c'è.</>)}</>}
      hint={tr("Work the two halves separately. Put P into the left-hand side and compare it with the right-hand side for the top, then take the length of the vector of coefficients for the bottom.", "Calcola le due metà separatamente. Metti P nel lato sinistro e confrontalo con il lato destro per la parte sopra, poi prendi la lunghezza del vettore dei coefficienti per la parte sotto.")}
      onAnswer={v=>{if(v){setDone(true)}}}
    />
    {done&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.11)",
        border:`1.5px solid ${pal.sage}`,fontSize:"1.3rem",color:pal.ink,lineHeight:1.85}}>
        {tr(<><b style={{color:pal.sageT}}>The denominator is what makes the answer belong to the geometry
        rather than to the notation.</b> Two people who wrote the same plane differently will
        disagree about the numerator and agree about the distance, every time.
      </>, <><b style={{color:pal.sageT}}>Il denominatore è ciò che fa appartenere la risposta alla geometria invece che alla notazione.</b> Due persone che hanno scritto lo stesso piano in modi diversi non saranno d'accordo sul numeratore e saranno d'accordo sulla distanza, ogni volta.</>)}</div>
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label={tr("perpendicular=shortest · hypotenuse · D=|n·P−k|/|n| · divide by |n|", "perpendicolare=la più corta · ipotenusa · D=|n·P−k|/|n| · dividi per |n|")}/>
      <Next dark={dark} onClick={next} label={tr("Four problems, one language →", "Quattro problemi, un linguaggio →")}/>
    </motion.div>}
  </>
}

// ── THE FOUR APPLICATION CARDS HAD NOT ONE DRAWING IN THEM ─────────────────
// Measured across all 196 slides, this was the worst stretch of
// text-without-a-picture in the project: 4,600px of card prose, four
// formulas set as type, and nothing to look at or touch between the slide
// title and the closing question. Each card now opens on the figure its
// formula IS, and three of the four are drivable, so the claim at the top of
// the card is watched happening instead of described.
//
// One component per card rather than one with a switch: each needs its own
// state and its own useFigK, and hooks cannot live inside a branch.

// A caption under a figure, in the card's colour. Kept here so the four
// figures cannot drift apart in type size or spacing.
function FigNote({dark,col,children}){
  const pal=P(dark)
  return<div style={{fontFamily:"'Fraunces',serif",fontSize:"1.12rem",
    color:pal.ink,lineHeight:1.6,marginTop:"0.5rem"}}>{children}</div>
}
function FigFrame({dark,col,children,label}){
  const pal=P(dark)
  // THE WHOLE CARD IS THE COLLAPSE TARGET. Every one of these figures sits
  // inside a card whose onClick toggles it shut, so the first drag of the
  // tilt gauge closed the card it was drawn in. A click that starts inside a
  // figure belongs to the figure and goes no further.
  return<div onClick={e=>e.stopPropagation()}
    style={{borderRadius:12,overflow:"hidden",marginBottom:"0.9rem",
    border:`1.5px solid ${col}38`,background:dark?"rgba(0,0,0,0.22)":"#fffdf8"}}>
    {label&&<div style={{padding:"0.45rem 0.8rem",borderBottom:`1px solid ${col}22`,
      background:dark?`${col}18`:`${col}0c`,
      fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
      letterSpacing:"0.08em",textTransform:"uppercase",color:TXT(col,dark)}}>{label}</div>}
    <div style={{padding:"0.7rem 0.8rem 0.8rem"}}>{children}</div>
  </div>
}

// 1 ── max(L·N, 0). Tilt the surface and watch the brightness follow the
// cosine, then watch the clamp take over when the surface turns away. The
// light is a fixed direction, so the dot product is the only moving part.
function FigLambert({dark,col}){
  const pal=P(dark), ref=useRef(null), k=useFigK(ref)
  const[tilt,setTilt]=useState(0)
  const W=360,H=192
  const cx=208, cy=108, half=60
  const LX=48, LY=36
  const lx=LX-cx, ly=LY-cy
  const llen=Math.hypot(lx,ly)
  const Lx=lx/llen, Ly=ly/llen
  const t=tilt*Math.PI/180
  const ux=Math.cos(t), uy=Math.sin(t)
  const nx=Math.sin(t), ny=-Math.cos(t)
  const dot=Lx*nx+Ly*ny
  const lit=Math.max(dot,0)
  const bg=dark?"#15120e":"#fffdf8"
  const lab=axisLabel(dark)
  const ax=cx+nx*52, ay=cy+ny*52
  const ray=(off)=>{
    const px=cx+ux*off*0.9, py=cy+uy*off*0.9
    const sx=px+Lx*78, sy=py+Ly*78
    const ex=px+Lx*15, ey=py+Ly*15
    return {sx,sy,ex,ey}
  }
  return<FigFrame dark={dark} col={col} label={tr("drag: turn the surface", "trascina: ruota la superficie")}>
    {/* THE ONE FIGURE IN THIS PROJECT WITH NO ACCESSIBLE NAME, found by the
        NOALT probe on analytic-geometry-3d/8. Every other figure in this
        module carries role="img" and a live description; this one carried
        only the card's caption, which names the gesture and not the drawing.
        The slider underneath is reachable and labelled, so the picture was
        the only part a screen reader could not get at. */}
    <svg ref={ref} viewBox={`0 0 ${W} ${H}`} style={{width:"100%",display:"block"}}
      role="img" aria-label={tr(`A lamp in the top left corner with three arrows of light running from it down to a flat slab in the middle of the picture. The slab is turned ${Math.round(Math.abs(tilt))} degrees ${tilt===0?"square to the light":tilt>0?"one way":"the other way"} from facing the lamp, and a thick arrow labelled N stands straight out of its face. ${lit>0?`The slab is filled with gold at ${Math.round(lit*100)} per cent strength, so it is lit, and the reading underneath says L dot N is ${dot.toFixed(2)} and max of that and nothing is ${lit.toFixed(2)}.`:`The slab has turned away from the lamp, so it is filled black rather than gold and the corner reads facing away. L dot N has gone negative at ${dot.toFixed(2)}, and max of that and nothing holds the brightness at 0.00.`}`, `Una lampada nell'angolo in alto a sinistra con tre frecce di luce che scendono verso una lastra piatta al centro dell'immagine. La lastra è ruotata di ${Math.round(Math.abs(tilt))} gradi ${tilt===0?"ad angolo retto con la luce":tilt>0?"da una parte":"dall'altra"} rispetto alla direzione della lampada, e una freccia spessa etichettata N esce dritta dalla sua faccia. ${lit>0?`La lastra è riempita d'oro al ${Math.round(lit*100)} per cento di intensità, quindi è illuminata, e la lettura sotto dice che L scalare N vale ${dot.toFixed(2).replace(".", ",")} e il massimo tra quello e niente vale ${lit.toFixed(2).replace(".", ",")}.`:`La lastra si è girata dalla parte opposta alla lampada, quindi è riempita di nero invece che d'oro e l'angolo dice rivolta altrove. L scalare N è diventato negativo a ${dot.toFixed(2).replace(".", ",")}, e il massimo tra quello e niente tiene la luminosità a 0.00.`}`)}>
      <circle cx={LX} cy={LY} r={13} fill="#f0b429" opacity={0.95}/>
      {[0,1,2,3,4,5,6,7].map(i=>{
        const a=i*Math.PI/4
        return<line key={i} x1={LX+Math.cos(a)*17} y1={LY+Math.sin(a)*17}
          x2={LX+Math.cos(a)*23} y2={LY+Math.sin(a)*23}
          stroke="#f0b429" strokeWidth={2.4} strokeLinecap="round" opacity={0.8}/>
      })}
      {[-34,0,34].map((off,i)=>{
        const r=ray(off)
        return<g key={i}>
          <line x1={r.sx} y1={r.sy} x2={r.ex} y2={r.ey}
            stroke="#f0b429" strokeWidth={2.2} strokeLinecap="round" opacity={0.55}/>
          <polygon points={`${r.ex},${r.ey} ${r.ex+Lx*9-Ly*4.5},${r.ey+Ly*9+Lx*4.5} ${r.ex+Lx*9+Ly*4.5},${r.ey+Ly*9-Lx*4.5}`}
            fill="#f0b429" opacity={0.8}/>
        </g>
      })}
      {/* the surface: a slab, filled by how much light it catches */}
      <g>
        <polygon
          points={`${cx-ux*half+nx*7},${cy-uy*half+ny*7} ${cx+ux*half+nx*7},${cy+uy*half+ny*7} ${cx+ux*half-nx*7},${cy+uy*half-ny*7} ${cx-ux*half-nx*7},${cy-uy*half-ny*7}`}
          fill={dark?"#2a2520":"#2c2822"}/>
        <polygon
          points={`${cx-ux*half+nx*7},${cy-uy*half+ny*7} ${cx+ux*half+nx*7},${cy+uy*half+ny*7} ${cx+ux*half-nx*7},${cy+uy*half-ny*7} ${cx-ux*half-nx*7},${cy-uy*half-ny*7}`}
          fill="#f0b429" opacity={lit}/>
        <polygon
          points={`${cx-ux*half+nx*7},${cy-uy*half+ny*7} ${cx+ux*half+nx*7},${cy+uy*half+ny*7} ${cx+ux*half-nx*7},${cy+uy*half-ny*7} ${cx-ux*half-nx*7},${cy-uy*half-ny*7}`}
          fill="none" stroke={lab} strokeWidth={1.4}/>
      </g>
      {/* the normal */}
      <line x1={cx} y1={cy} x2={ax} y2={ay} stroke={TXT(col,dark)} strokeWidth={2.6} strokeLinecap="round"/>
      <polygon points={`${ax+nx*8},${ay+ny*8} ${ax-nx*4+ux*5.5},${ay-ny*4+uy*5.5} ${ax-nx*4-ux*5.5},${ay-ny*4-uy*5.5}`}
        fill={TXT(col,dark)}/>
      <text x={ax+nx*13+ux*9} y={ay+ny*13+uy*9} fontSize={figPx(13,k,13)} fontWeight={800}
        fontFamily="'DM Mono',monospace" fill={TXT(col,dark)} textAnchor="middle"
        dominantBaseline="middle" {...figHalo(bg)}>N</text>
      <text x={LX+2} y={LY+34} fontSize={figPx(12.5,k,12.5)} fontWeight={700}
        fontFamily="'DM Mono',monospace" fill={lab} textAnchor="middle" {...figHalo(bg)}>L</text>
      {/* the readout, where the eye already is */}
      <text x={10} y={H-30} fontSize={figPx(15,k,15)} fontWeight={800}
        fontFamily="'DM Mono',monospace" fill={lit>0?TXT(col,dark):lab} {...figHalo(bg)}>
        L · N = {neg(dot.toFixed(2))}
      </text>
      <text x={10} y={H-8} fontSize={figPx(13,k,13)} fontWeight={700}
        fontFamily="'DM Mono',monospace" fill={lab} {...figHalo(bg)}>{tr(<>
        max(L · N, 0) = </>, <>max(L · N, 0) = </>)}{lit.toFixed(2)}
      </text>
      <text x={W-10} y={26} fontSize={figPx(14,k,14)} fontWeight={800} textAnchor="end"
        fontFamily="'DM Mono',monospace" fill={lit>0?"#c07000":lab} {...figHalo(bg)}>
        {lit>0?tr("lit", "illuminata"):tr("facing away: black", "rivolta altrove: nero")}
      </text>
    </svg>
    <div style={{marginTop:"0.5rem"}}>
      <DragGauge value={tilt} onChange={setTilt} min={-85} max={85} step={1} dark={dark}
        accent={col} pulse ariaLabel={tr("surface tilt", "inclinazione della superficie")} valueText={tr(`${Math.round(tilt)} degrees`, `${Math.round(tilt)} gradi`)}/>
    </div>
    <FigNote dark={dark} col={col}>{tr(<>
      Turn it past the point where the light grazes it and the dot product goes negative.
      There is no such thing as negative brightness, so the clamp holds it at zero and the
      surface is black. That is every shadow you have ever seen in a game.
    </>, <>Girala oltre il punto in cui la luce la sfiora e il prodotto scalare diventa negativo. Una luminosità negativa non esiste, quindi il blocco la tiene a zero e la superficie è nera. È ogni ombra che tu abbia mai visto in un videogioco.</>)}</FigNote>
  </FigFrame>
}

// 2 ── king − man + woman ≈ queen, as the parallelogram it is. Two of the
// 1,536 directions, one step taken twice from two different starts.
function FigEmbed({dark,col}){
  const pal=P(dark), ref=useRef(null), k=useFigK(ref)
  const[step,setStep]=useState(1)
  const W=360,H=186
  const bg=dark?"#15120e":"#fffdf8"
  const lab=axisLabel(dark)
  const acc=TXT(col,dark)
  const man={x:74,y:140,t:tr("man", "uomo")}, woman={x:228,y:140,t:tr("woman", "donna")}
  const king={x:74,y:52,t:tr("king", "re")}, queen={x:228,y:52,t:tr("queen", "regina")}
  const arrow=(a,b,color,dash,w)=>{
    const dx=b.x-a.x, dy=b.y-a.y, L=Math.hypot(dx,dy), ux=dx/L, uy=dy/L
    // THE ARROWHEAD WAS UNDER THE DOT. The head was drawn 3 units short of
    // the target's centre and the target wears an 8-unit dot, so the arrow
    // arrived as a plain line. Tip stops clear of the dot instead.
    const tx=b.x-ux*11, ty=b.y-uy*11
    const ex=b.x-ux*21, ey=b.y-uy*21
    return<g>
      <line x1={a.x+ux*11} y1={a.y+uy*11} x2={ex} y2={ey} stroke={color}
        strokeWidth={w||2.6} strokeLinecap="round" strokeDasharray={dash||"none"}/>
      <polygon points={`${tx},${ty} ${ex-uy*5.5},${ey+ux*5.5} ${ex+uy*5.5},${ey-ux*5.5}`} fill={color}/>
    </g>
  }
  const dot=(p,on)=>(<g>
    <circle cx={p.x} cy={p.y} r={on?8:6} fill={on?acc:lab} opacity={on?1:0.5}/>
    <text x={p.x} y={p.y+(p.y>100?26:-16)} fontSize={figPx(13.5,k,13.5)} fontWeight={800}
      fontFamily="'DM Mono',monospace" fill={on?acc:lab} textAnchor="middle"
      {...figHalo(bg)}>{p.t}</text>
  </g>)
  return<FigFrame dark={dark} col={col} label={tr("tap: run the arithmetic", "tocca: fai i conti")}>
    {/* A FIGURE WITH NO NAME IS ANNOUNCED AS "GRAPHIC" AND NOTHING ELSE.
        FigFrame's own label is a visible caption, not an accessible name, so
        these three figures were unnamed to a screen reader. The label is
        live, because what is drawn depends on how many times the card has
        been tapped. */}
    <svg ref={ref} viewBox={`0 0 ${W} ${H}`} role="img"
      aria-label={tr(`Four words placed as points: man and woman along the bottom, king and queen above them.${
        step>=1?" An arrow runs from man up to king.":""}${
        step>=2?" A second arrow, the same length and the same direction, runs from woman up to queen: one step, drawn twice in two different places.":""}`, `Quattro parole messe come punti: uomo e donna in basso, re e regina sopra di loro.${step>=1?" Una freccia va da uomo su fino a re.":""}${step>=2?" Una seconda freccia, della stessa lunghezza e nella stessa direzione, va da donna su fino a regina: un passo, disegnato due volte in due posti diversi.":""}`)}
      style={{width:"100%",display:"block"}}>
      {step>=1&&arrow(man,king,acc)}
      {step>=2&&arrow(woman,queen,acc,"5 4")}
      {dot(man,step>=1)}
      {dot(king,step>=1)}
      {dot(woman,step>=2)}
      {step>=3&&<circle cx={queen.x} cy={queen.y} r={15} fill="none" stroke={acc} strokeWidth={2.2} opacity={0.75}/>}
      {dot(queen,step>=3)}
      {step>=1&&<text x={man.x-14} y={(man.y+king.y)/2} fontSize={figPx(12.5,k,12.5)}
        fontWeight={700} fontFamily="'DM Mono',monospace" fill={acc} textAnchor="end"
        dominantBaseline="middle" {...figHalo(bg)}>{tr(<>step</>, <>passo</>)}</text>}
      {step>=2&&<text x={W-8} y={(woman.y+queen.y)/2} fontSize={figPx(12.5,k,12.5)}
        fontWeight={700} fontFamily="'DM Mono',monospace" fill={acc} textAnchor="end"
        dominantBaseline="middle" {...figHalo(bg)}>{tr(<>same step</>, <>stesso passo</>)}</text>}
      <text x={10} y={18} fontSize={figPx(12,k,12)} fontWeight={700}
        fontFamily="'DM Mono',monospace" fill={lab} {...figHalo(bg)}>{tr(<>two of the 1,536 directions</>, <>due delle 1536 direzioni</>)}</text>
    </svg>
    <motion.button whileTap={{scale:0.97}} onClick={()=>setStep(s=>s>=3?1:s+1)}
      style={{width:"100%",marginTop:"0.55rem",padding:"0.6rem",borderRadius:12,
        border:`1.5px solid ${col}`,background:dark?`${col}20`:`${col}10`,
        fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
        letterSpacing:"0.04em",color:TXT(col,dark),cursor:"pointer"}}>
      {step===1?tr("then + woman →", "poi + donna →"):step===2?tr("so ≈ queen →", "quindi ≈ regina →"):tr("start again ↺", "ricomincia ↺")}
    </motion.button>
    <FigNote dark={dark} col={col}>{tr(<>
      The step from man to king and the step from woman to queen are the same arrow. That is
      all the arithmetic is doing: take a direction you found in one place and walk it from
      somewhere else.
    </>, <>Il passo da uomo a re e il passo da donna a regina sono la stessa freccia. È tutto quello che fanno i conti: prendi una direzione trovata in un posto e percorrila partendo da un altro.</>)}</FigNote>
  </FigFrame>
}

// 3 ── τ = μ × B. The cross product is perpendicular to both of its inputs,
// which is exactly why a nucleus in a field circles instead of falling in.
// Animated with SMIL rather than a frame loop: the browser runs it off the
// main thread, and a reader who asks for less motion gets a still.
function FigSpin({dark,col}){
  const pal=P(dark), ref=useRef(null), k=useFigK(ref)
  const W=360,H=190
  const bg=dark?"#15120e":"#fffdf8"
  const lab=axisLabel(dark)
  const acc=TXT(col,dark)
  const ox=192, oy=150, rx=68, ry=22, cy=62
  const still=typeof window!=="undefined"
    && window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches
  const N=48
  const px=p=>ox+rx*Math.cos(p), py=p=>cy+ry*Math.sin(p)
  const vals=f=>Array.from({length:N+1},(_,i)=>f(i/N*2*Math.PI).toFixed(1)).join(";")
  const P0=-0.7
  const tipX=px(P0), tipY=py(P0)
  const tanx=p=>{const dx=-rx*Math.sin(p), dy=ry*Math.cos(p), L=Math.hypot(dx,dy); return dx/L}
  const tany=p=>{const dx=-rx*Math.sin(p), dy=ry*Math.cos(p), L=Math.hypot(dx,dy); return dy/L}
  const TL=34
  const anim=(name,f)=>still?null:<animate attributeName={name} values={vals(f)} dur="6s" repeatCount="indefinite"/>
  return<FigFrame dark={dark} col={col} label={tr("perpendicular to both", "perpendicolare a entrambi")}>
    <svg ref={ref} viewBox={`0 0 ${W} ${H}`} role="img"
      aria-label={tr("A nucleus with a point travelling round a flat ring, and an arrow standing straight up out of the middle of that ring. The arrow is the one direction square on to everything the point is doing, and it is the only direction that does not change as the point goes round.", "Un nucleo con un punto che gira su un anello piatto, e una freccia che esce dritta dal centro di quell'anello. La freccia è l'unica direzione ad angolo retto con tutto quello che sta facendo il punto, ed è l'unica direzione che non cambia mentre il punto gira.")}
      style={{width:"100%",display:"block"}}>
      {/* the field */}
      <line x1={ox} y1={oy} x2={ox} y2={22} stroke={lab} strokeWidth={2.4} strokeLinecap="round"/>
      <polygon points={`${ox},${14} ${ox-5.5},${26} ${ox+5.5},${26}`} fill={lab}/>
      <text x={ox+12} y={24} fontSize={figPx(14,k,14)} fontWeight={800}
        fontFamily="'DM Mono',monospace" fill={lab} {...figHalo(bg)}>B</text>
      {/* the cone the magnet sweeps */}
      <ellipse cx={ox} cy={cy} rx={rx} ry={ry} fill="none" stroke={acc}
        strokeWidth={1.3} strokeDasharray="4 5" opacity={0.6}/>
      <line x1={ox} y1={oy} x2={ox-rx} y2={cy} stroke={acc} strokeWidth={1} opacity={0.28}/>
      <line x1={ox} y1={oy} x2={ox+rx} y2={cy} stroke={acc} strokeWidth={1} opacity={0.28}/>
      {/* the torque, tangent to the circle: the push that keeps it going round */}
      <line x1={tipX} y1={tipY} x2={tipX+tanx(P0)*TL} y2={tipY+tany(P0)*TL}
        stroke="#c07000" strokeWidth={2.8} strokeLinecap="round">
        {anim("x1",p=>px(p))}
        {anim("y1",p=>py(p))}
        {anim("x2",p=>px(p)+tanx(p)*TL)}
        {anim("y2",p=>py(p)+tany(p)*TL)}
      </line>
      <circle cx={tipX+tanx(P0)*TL} cy={tipY+tany(P0)*TL} r={5} fill="#c07000">
        {anim("cx",p=>px(p)+tanx(p)*TL)}
        {anim("cy",p=>py(p)+tany(p)*TL)}
      </circle>
      {/* the magnet */}
      <line x1={ox} y1={oy} x2={tipX} y2={tipY} stroke={acc} strokeWidth={3.2} strokeLinecap="round">
        {anim("x2",p=>px(p))}
        {anim("y2",p=>py(p))}
      </line>
      <circle cx={tipX} cy={tipY} r={7} fill={acc}>
        {anim("cx",p=>px(p))}
        {anim("cy",p=>py(p))}
      </circle>
      <circle cx={ox} cy={oy} r={4.5} fill={lab}/>
      <text x={10} y={H-28} fontSize={figPx(14,k,14)} fontWeight={800}
        fontFamily="'DM Mono',monospace" fill={acc} {...figHalo(bg)}>μ</text>
      <text x={28} y={H-28} fontSize={figPx(12.5,k,12.5)} fontWeight={700}
        fontFamily="'DM Mono',monospace" fill={lab} {...figHalo(bg)}>{tr(<>one nucleus</>, <>un nucleo</>)}</text>
      <text x={10} y={H-8} fontSize={figPx(14,k,14)} fontWeight={800}
        fontFamily="'DM Mono',monospace" fill="#c07000" {...figHalo(bg)}>τ</text>
      <text x={28} y={H-8} fontSize={figPx(12.5,k,12.5)} fontWeight={700}
        fontFamily="'DM Mono',monospace" fill={lab} {...figHalo(bg)}>{tr(<>μ × B, sideways</>, <>μ × B, di lato</>)}</text>
    </svg>
    <FigNote dark={dark} col={col}>{tr(<>
      A force along the field would pull μ straight in. The cross product never points along
      its inputs, so the push lands sideways and μ circles the field instead. That circling is
      what an MRI listens to.
    </>, <>Una forza lungo il campo tirerebbe μ dritto dentro. Il prodotto vettoriale non punta mai lungo i suoi dati, quindi la spinta arriva di lato e μ gira invece attorno al campo. Quel girare è ciò che ascolta una risonanza magnetica.</>)}</FigNote>
  </FigFrame>
}

// 4 ── r = a + t·d, chained. Three joints of the arm, each one a parametric
// line that starts where the last one ended. Drive it onto the rock.
function FigArm({dark,col}){
  const pal=P(dark), ref=useRef(null), k=useFigK(ref)
  const[a1,setA1]=useState(58)
  const[a2,setA2]=useState(-72)
  const[a3,setA3]=useState(-36)
  const W=360,H=176
  const bg=dark?"#15120e":"#fffdf8"
  const lab=axisLabel(dark)
  const acc=TXT(col,dark)
  const bx=70, by=136, ground=150
  const L=[76,62,44]
  const t1=a1*Math.PI/180, t2=(a1+a2)*Math.PI/180, t3=(a1+a2+a3)*Math.PI/180
  const p1={x:bx+L[0]*Math.cos(t1), y:by-L[0]*Math.sin(t1)}
  const p2={x:p1.x+L[1]*Math.cos(t2), y:p1.y-L[1]*Math.sin(t2)}
  const p3={x:p2.x+L[2]*Math.cos(t3), y:p2.y-L[2]*Math.sin(t3)}
  const rock={x:214,y:142}
  const miss=Math.hypot(p3.x-rock.x,p3.y-rock.y)
  const hit=miss<10
  const joint=(p,i)=><g key={i}>
    <circle cx={p.x} cy={p.y} r={6} fill={bg} stroke={acc} strokeWidth={2.4}/>
  </g>
  const gauge=(v,set,min,max,label,first)=><div style={{marginTop:"0.5rem"}}>
    <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,
      color:lab,marginBottom:"0.22rem",display:"flex",justifyContent:"space-between"}}>
      <span>{label}</span><span style={{color:acc}}>{neg(Math.round(v))}°</span>
    </div>
    <DragGauge value={v} onChange={set} min={min} max={max} step={1} dark={dark}
      accent={col} pulse={first} ariaLabel={label} valueText={tr(`${Math.round(v)} degrees`, `${Math.round(v)} gradi`)}/>
  </div>
  return<FigFrame dark={dark} col={col} label={tr("drag: reach the rock", "trascina: raggiungi la roccia")}>
    <svg ref={ref} viewBox={`0 0 ${W} ${H}`} role="img"
      aria-label={tr(`A three-jointed arm standing on the ground, reaching towards a rock. ${
        hit ? "The tip of the arm is on the rock."
            : "The tip of the arm is still short of the rock, by about " +
              Math.round(miss) + " units of the picture."}`, `Un braccio a tre giunti appoggiato al suolo, che si allunga verso una roccia. ${hit ? "La punta del braccio è sulla roccia."
            : "The tip of the arm is still short of the rock, by about " +
              Math.round(miss) + " units of the picture."}`)}
      style={{width:"100%",display:"block"}}>
      <line x1={0} y1={ground} x2={W} y2={ground} stroke={lab} strokeWidth={1.6} opacity={0.6}/>
      {[18,54,96,150,196,250,300,338].map((x,i)=>
        <circle key={i} cx={x} cy={ground+6+((i*7)%9)} r={1.6} fill={lab} opacity={0.5}/>)}
      {/* the rover */}
      <rect x={bx-34} y={by+2} width={62} height={16} rx={4} fill={lab} opacity={0.55}/>
      <circle cx={bx-24} cy={ground-4} r={8} fill="none" stroke={lab} strokeWidth={2.2}/>
      <circle cx={bx+16} cy={ground-4} r={8} fill="none" stroke={lab} strokeWidth={2.2}/>
      {/* the rock */}
      <polygon points={`${rock.x-13},${ground} ${rock.x-7},${rock.y-6} ${rock.x+5},${rock.y-9} ${rock.x+14},${ground}`}
        fill={hit?"#c07000":lab} opacity={hit?0.9:0.5}/>
      {/* the arm */}
      <line x1={bx} y1={by} x2={p1.x} y2={p1.y} stroke={acc} strokeWidth={5} strokeLinecap="round" opacity={0.9}/>
      <line x1={p1.x} y1={p1.y} x2={p2.x} y2={p2.y} stroke={acc} strokeWidth={4.4} strokeLinecap="round" opacity={0.78}/>
      <line x1={p2.x} y1={p2.y} x2={p3.x} y2={p3.y} stroke={acc} strokeWidth={3.8} strokeLinecap="round" opacity={0.66}/>
      {[{x:bx,y:by},p1,p2].map(joint)}
      <circle cx={p3.x} cy={p3.y} r={hit?7:5} fill={hit?"#c07000":acc}/>
      {!hit&&<line x1={p3.x} y1={p3.y} x2={rock.x} y2={rock.y-7} stroke={lab}
        strokeWidth={1.2} strokeDasharray="3 4" opacity={0.75}/>}
      <text x={W-10} y={24} fontSize={figPx(13.5,k,13.5)} fontWeight={800} textAnchor="end"
        fontFamily="'DM Mono',monospace" fill={hit?"#c07000":lab} {...figHalo(bg)}>
        {hit?tr("drill tip on the rock", "punta del trapano sulla roccia"):`${Math.round(miss)} off`}
      </text>
      <text x={W-10} y={44} fontSize={figPx(12,k,12)} fontWeight={700} textAnchor="end"
        fontFamily="'DM Mono',monospace" fill={lab} {...figHalo(bg)}>{tr(<>
        three lines chained
      </>, <>tre rette concatenate</>)}</text>
    </svg>
    {gauge(a1,setA1,0,95,tr("shoulder", "spalla"),true)}
    {gauge(a2,setA2,-120,10,tr("elbow", "gomito"))}
    {gauge(a3,setA3,-110,50,tr("wrist", "polso"))}
    <FigNote dark={dark} col={col}>{tr(<>
      Each segment is r = a + t·d, and the a of one is the far end of the one before it. Nothing
      here knows where the drill tip is except the chain itself, which is why the shoulder being
      a degree out moves the tip by centimetres.
    </>, <>Ogni segmento è r = a + t·d, e l'a di uno è l'estremo lontano di quello prima. Niente qui sa dov'è la punta del trapano tranne la catena stessa, ed è per questo che una spalla fuori di un grado sposta la punta di centimetri.</>)}</FigNote>
  </FigFrame>
}

function G3D_S8({next,dark}){
  const pal=P(dark)
  // A SET, NOT ONE INDEX. These cards were an exclusive accordion, so
  // opening the next one unmounted the one just read. Rule: nothing on
  // the page disappears once it has been shown.
  // THE FIRST ONE OPEN, NOT ALL FOUR. Closed, this slide opened on four
  // titles and four formulas and almost nothing to read, so all four were
  // opened from the start, and that left the chapter's last page arriving
  // with over a thousand painted words: the second heaviest in the
  // project. One open is the middle: there is a real application to read on
  // arrival, the other three keep their title, their formula and their
  // one-line description in the collapsed row, and each opens in place and
  // never closes again.
  const[open,setOpen]=useState(()=>new Set([0]))
  const toggleOpen=k=>setOpen(p=>{const n=new Set(p); n.has(k)?n.delete(k):n.add(k); return n})
  const[ans,setAns]=useState(null)
  const ok=ans
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",7000)},[])

  const cards=[
    {
      col:"#c07000",
      icon:"🎮",
      fig:"lambert",
      label:tr("Game engines", "Motori di gioco"),
      formula:"max(L · N, 0)",
      formulaDesc:tr("brightness of every pixel", "luminosità di ogni pixel"),
      hook:tr("Every shadow in every video game\nis a dot product that went negative.", "Ogni ombra in ogni videogioco è un prodotto scalare diventato negativo."),
      stat:"≈10,000,000,000",
      statContext:[
        {line:tr("That’s 10 billion.", "Sono 10 miliardi."), bold:true},
        {line:tr("A modern GPU runs max(L · N, 0) for every visible surface fragment, potentially millions of them, every single frame.", "Una GPU moderna calcola max(L · N, 0) per ogni frammento di superficie visibile, potenzialmente milioni, a ogni singolo fotogramma.")},
        {line:<>{tr(<>A 4K frame is 8.3 million pixels, and at 60 frames a second that is <b style={{color:pal.sandT,fontWeight:800}}>half a billion dot products</b> before you have counted a second light source or a single surface hidden behind another. With those counted it runs into the billions, every second, just for lighting.</>, <>Un fotogramma 4K è 8,3 milioni di pixel, e a 60 fotogrammi al secondo fa <b style={{color:pal.sandT,fontWeight:800}}>mezzo miliardo di prodotti scalari</b> prima di aver contato una seconda sorgente di luce o una sola superficie nascosta dietro un'altra. Contandole si arriva ai miliardi, ogni secondo, solo per l'illuminazione.</>)}</>},
      ],
      detail:tr("Cross products compute every surface normal, parametric lines cast every camera ray, planes handle every collision. The maths you learned here is what renders the worlds you play in.", "I prodotti vettoriali calcolano ogni normale alle superfici, le rette parametriche lanciano ogni raggio della telecamera, i piani gestiscono ogni collisione. La matematica che hai imparato qui è quella che disegna i mondi in cui giochi."),
    },
    {
      col:"#2d8a55",
      icon:"🤖",
      fig:"embed",
      label:tr("Language models", "Modelli linguistici"),
      formula:tr("king − man + woman ≈ queen", "re − uomo + donna ≈ regina"),
      formulaDesc:tr("vector arithmetic on meaning", "aritmetica vettoriale sul significato"),
      hook:tr("Words are vectors. You can do\narithmetic on human meaning itself.", "Le parole sono vettori. Puoi fare aritmetica sul significato umano stesso."),
      stat:"1,536",
      statContext:[
        {line:tr("A widely used embedding model pins each word down with 1,536 numbers.", "Un modello di embedding molto usato fissa ogni parola con 1536 numeri."), bold:true},
        {line:tr("The dot product of two word-vectors measures how much they ‘agree’. Words with similar meaning end up pointing in similar directions.", "Il prodotto scalare di due vettori-parola misura quanto sono 'd'accordo'. Le parole con significato simile finiscono per puntare in direzioni simili.")},
        {line:tr("So you can subtract ‘man’ from ‘king’, add ‘woman’, and once you rule out the three words you started from, the nearest vector left is ‘queen’. Ruling them out matters: the arithmetic moves you only a short way, and without it the nearest vector is ‘king’ again.", "Quindi puoi togliere 'uomo' da 're', aggiungere 'donna', e una volta escluse le tre parole da cui sei partito, il vettore più vicino che resta è 'regina'. Escluderle conta: i conti ti spostano solo di poco, e senza escluderle il vettore più vicino è di nuovo 're'.")},
      ],
      detail:tr("This is how a search box finds a page that never uses your words: it compares directions instead of spellings, and the closest direction wins.", "È così che una casella di ricerca trova una pagina che non usa mai le tue parole: confronta direzioni invece che grafie, e vince la direzione più vicina."),
    },
    {
      col:"#5040c0",
      icon:"🧲",
      fig:"spin",
      label:tr("MRI & physics", "Risonanza magnetica e fisica"),
      // The cross product that aligns hydrogen in an MRI is the torque
      // τ = μ × B, not the magnetic force on a moving charge, F = qv × B.
      // The torque leads; F = qv × B keeps its place in the closing line,
      // where the claim made about it is right.
      formula:"τ = μ × B",
      formulaDesc:tr("the twist a field puts on a tiny magnet", "la torsione che un campo dà a un minuscolo magnete"),
      hook:tr("A cross product is why you can see\ninside your own body without cutting it open.", "Un prodotto vettoriale è il motivo per cui puoi vedere dentro il tuo corpo senza aprirlo."),
      stat:"3 Tesla",
      statContext:[
        {line:tr("3 Tesla is 60,000 times stronger than Earth’s magnetic field.", "3 tesla sono 60.000 volte più forti del campo magnetico terrestre."), bold:true},
        {line:tr("Every hydrogen nucleus in your body is a minute magnet, μ. Put it in a field B and it feels a torque τ = μ × B, so it does not line up so much as topple into a wobble around the field.", "Ogni nucleo di idrogeno nel tuo corpo è un minuscolo magnete, μ. Mettilo in un campo B e sente un momento torcente τ = μ × B, quindi più che allinearsi si inclina in un'oscillazione attorno al campo.")},
        {line:tr("Then a pulse knocks them off that wobble. As they settle back, they emit a radio signal whose frequency encodes exactly where they were.", "Poi un impulso li butta fuori da quell'oscillazione. Mentre si riassestano, emettono un segnale radio la cui frequenza codifica esattamente dove si trovavano.")},
      ],
      detail:tr("Swap the torque for the force on a moving charge, F = qv × B, and the same shape turns up again. It is why magnetism and motion together make something spin, which is an electric motor, in one line.", "Sostituisci il momento torcente con la forza su una carica in movimento, F = qv × B, e la stessa forma ricompare. È il motivo per cui magnetismo e movimento insieme fanno girare qualcosa, cioè un motore elettrico, in una riga."),
    },
    {
      col:"#b02800",
      icon:"🚀",
      fig:"arm",
      label:tr("Mars rover", "Rover su Marte"),
      formula:"r = a + t·d",
      formulaDesc:tr("each of the five joints of Perseverance’s arm", "ognuno dei cinque giunti del braccio di Perseverance"),
      hook:tr("A robot is drilling Mars right now,\n225 million km away, with this formula.", "Un robot sta trivellando Marte proprio adesso, a 225 milioni di km, con questa formula."),
      stat:"225,000,000 km",
      statContext:[
        {line:tr("At that distance, a radio signal takes twelve and a half minutes to arrive.", "A quella distanza, un segnale radio impiega dodici minuti e mezzo ad arrivare."), bold:true},
        {line:tr("You cannot remote-control a robot arm in real time when every command takes twelve and a half minutes to arrive and twelve and a half more to confirm. The rover must be autonomous.", "Non puoi comandare a distanza un braccio robotico in tempo reale quando ogni comando impiega dodici minuti e mezzo ad arrivare e altri dodici e mezzo per la conferma. Il rover deve essere autonomo.")},
        {line:tr("Each joint of the arm is a parametric line r=a+t·d. Chain the five of them, shoulder azimuth, shoulder elevation, elbow, wrist and turret, and forward kinematics tells you exactly where the drill tip is.", "Ogni giunto del braccio è una retta parametrica r=a+t·d. Concatena i cinque, azimut della spalla, elevazione della spalla, gomito, polso e torretta, e la cinematica diretta ti dice esattamente dov'è la punta del trapano.")},
        {line:tr("Running on a radiation-hardened computer slower than a 2005 laptop. On Mars.", "Gira su un computer resistente alle radiazioni più lento di un portatile del 2005. Su Marte.")},
      ],
      detail:tr("Five lines chained means the errors chain with them: a tenth of a degree at the shoulder is millimetres out at a drill tip two metres away, and every joint you add makes the last one less forgiving.", "Cinque rette concatenate vuol dire che anche gli errori si concatenano: un decimo di grado alla spalla diventa millimetri di scarto su una punta di trapano a due metri, e ogni giunto che aggiungi rende l'ultimo meno indulgente."),
    },
  ]


  // Pi watched this question in silence before. A miss now brings a real
  // hand on the first attempt, because a second blind guess teaches nothing.
  const pi = useCoachCompanion({ dark, wrongThreshold: 1 })

  return<>
    <CoachTakeover {...pi.takeoverProps}/>
    <SlideIntro dark={dark} beats={[{mood:"idle",eyebrow:"Coach Pi",text:tr("Every shadow, every word a model reads, every rover joint. Six tools, and you have all of them.", "Ogni ombra, ogni parola che legge un modello, ogni giunto di un rover. Sei strumenti, e li hai tutti.")}]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}}>
      <SlideEyebrow dark={dark} color={"#c04000"}>{tr(<>Applications</>, <>Applicazioni</>)}</SlideEyebrow>
      <div style={{borderLeft:"5px solid #c04000",paddingLeft:"1.2rem",marginBottom:"1rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.82rem",fontWeight:800,
          color:pal.ink,lineHeight:1.22,letterSpacing:"-0.015em",marginBottom:"0.5rem"}}>{tr(<>
          Four problems. Four centuries of science. One language, and you just learned it.
        </>, <>Quattro problemi. Quattro secoli di scienza. Un linguaggio, e l'hai appena imparato.</>)}</div>
      </div>
      <div style={{marginBottom:"0.9rem"}}>
        <DoPill dark={dark} col={"#c04000"} icon="↓">{tr(<>All four, below</>, <>Tutti e quattro, qui sotto</>)}</DoPill>
      </div>
    </motion.div>

    <div style={{display:"flex",flexDirection:"column",gap:"0.55rem",marginBottom:"1rem"}}>
      {cards.map((card,i)=>{
        const isOpen=open.has(i)
        return<motion.div key={i} layout
          onClick={()=>toggleOpen(i)}
          role="button" tabIndex={0} aria-expanded={isOpen}
          onKeyDown={e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();e.stopPropagation();toggleOpen(i)}}}
          style={{borderRadius:16,overflow:"hidden",cursor:"pointer",
            border:`2px solid ${card.col}${isOpen?"70":"28"}`,
            boxShadow:isOpen
              ?(dark?`0 12px 40px ${card.col}50`:`0 8px 28px ${card.col}30`)
              :"none",
            transition:"border-color 0.3s,box-shadow 0.3s"}}>

          {/* Header */}
          <div style={{display:"flex",alignItems:"center",gap:"0.8rem",
            padding:"0.8rem 1rem",
            background:isOpen
              ?(dark?`linear-gradient(135deg,${card.col}28,${card.col}08)`:`linear-gradient(135deg,${card.col}16,${card.col}04)`)
              :(dark?"rgba(255,255,255,0.02)":"rgba(0,0,0,0.02)")}}>
            <span style={{fontSize:"1.7rem",lineHeight:1,flexShrink:0}}>{card.icon}</span>
            <div style={{flex:1,minWidth:0}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",
                color:TXT(card.col, dark),fontWeight:700,marginBottom:"0.3rem"}}>
                {card.label}
              </div>
              <div style={{fontFamily:"'DM Mono',monospace",
                fontSize:isOpen?"1.22rem":"1.05rem",
                color:TXT(card.col, dark),fontWeight:700,lineHeight:1.2,
                transition:"font-size 0.25s"}}>
                {card.formula}
              </div>
              <AnimatePresence>
                {isOpen&&<motion.div initial={{opacity:0,height:0}} animate={{opacity:1,height:"auto"}}
                  exit={{opacity:0,height:0}} transition={{duration:0.2}}
                  style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
                    color:pal.ink2,fontStyle:"italic",marginTop:"0.14rem"}}>
                  {card.formulaDesc}
                </motion.div>}
              </AnimatePresence>
            </div>
            <motion.div animate={{rotate:isOpen?180:0}} transition={{duration:0.22}}
              style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
                color:TXT(card.col, dark),flexShrink:0}}>▾</motion.div>
          </div>

          {/* Expanded */}
          <AnimatePresence>
            {isOpen&&<motion.div
              initial={{height:0,opacity:0}}
              animate={{height:"auto",opacity:1}}
              exit={{height:0,opacity:0}}
              transition={{duration:0.3,ease:"easeInOut"}}>

              {/* Hook */}
              <div className="kaus-cardx" style={{padding:"1rem 1.1rem 0.9rem",
                background:dark?`${card.col}14`:`${card.col}08`,
                borderTop:`1px solid ${card.col}22`}}>
                <div style={{fontFamily:"'Fraunces',serif",
                  fontSize:"1.3rem",fontWeight:700,
                  color:pal.ink,lineHeight:1.5,
                  whiteSpace:"pre-line",marginBottom:"0.9rem"}}>
                  {card.hook}
                </div>

                {/* The figure the formula IS, before a word of explanation. */}
                {card.fig==="lambert"&&<FigLambert dark={dark} col={card.col}/>}
                {card.fig==="embed"&&<FigEmbed dark={dark} col={card.col}/>}
                {card.fig==="spin"&&<FigSpin dark={dark} col={card.col}/>}
                {card.fig==="arm"&&<FigArm dark={dark} col={card.col}/>}

                {/* Stat + rich explanation */}
                <div style={{borderRadius:12,overflow:"hidden",
                  border:`2px solid ${card.col}40`,
                  background:dark?`${card.col}1a`:`${card.col}0e`}}>
                  {/* Big number */}
                  <div style={{padding:"0.7rem 0.9rem",
                    background:dark?`${card.col}25`:`${card.col}14`,
                    display:"flex",alignItems:"center",gap:"0.6rem",
                    borderBottom:`1px solid ${card.col}30`}}>
                    <motion.div
                      initial={{scale:0.8,opacity:0}}
                      animate={{scale:1,opacity:1}}
                      transition={{delay:0.15,type:"spring",stiffness:200}}
                      style={{fontFamily:"'DM Mono',monospace",
                        fontSize:"1.5rem",color:TXT(card.col, dark),fontWeight:700,
                        letterSpacing:"-0.03em",lineHeight:1}}>
                      {card.stat}
                    </motion.div>
                  </div>
                  {/* Explanation bullets */}
                  <div style={{padding:"0.7rem 0.9rem",
                    display:"flex",flexDirection:"column",gap:"0.4rem"}}>
                    {card.statContext.map((item,j)=>(
                      <motion.div key={j}
                        initial={{opacity:0,x:-8}}
                        animate={{opacity:1,x:0}}
                        transition={{delay:0.1+j*0.07}}>
                        <div style={{fontFamily:item.bold?"'DM Mono',monospace":"'Fraunces',serif",
                          fontSize:item.bold?"1.02rem":"1.15rem",
                          color:TXT(item.bold?card.col:pal.ink, dark),
                          fontWeight:item.bold?700:400,
                          lineHeight:1.6}}>
                          {item.line}
                        </div>
                      </motion.div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Closing line */}
              <div style={{padding:"0.7rem 1.1rem 0.9rem",
                background:dark?"rgba(0,0,0,0.1)":"rgba(255,255,255,0.65)",
                borderTop:`1px solid ${card.col}18`}}>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
                  color:pal.ink,lineHeight:1.75}}>
                  {card.detail}
                </div>
              </div>

            </motion.div>}
          </AnimatePresence>

        </motion.div>
      })}
    </div>

    {/* One centred line that wraps where the column runs out. The hard break
        after "every tool" cut the clause in half and set the remainder as a
        line of its own, which read as flush left beside the centred line
        above it. */}
    <div style={{textAlign:"center",padding:"0.2rem 0.5rem 0.9rem",
      fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
      fontWeight:600,color:pal.ink,fontStyle:"italic",lineHeight:1.7}}>{tr(<>
      Shadows, meaning, MRI, Mars. Four problems, and between them they use every tool this
      chapter built. You have all of them now.
    </>, <>Ombre, significato, risonanza magnetica, Marte. Quattro problemi, e insieme usano ogni strumento costruito in questo capitolo. Ora li hai tutti.</>)}</div>

    {/* ── The closing challenge used to ask which operation produces N from
        a triangle’s three corners, and the Game engines card above says in
        prose that cross products compute every surface normal. The card is
        the application and stays, so the question takes the step after it:
        the cross product is granted, and what is still open is which of the
        two perpendicular directions the ORDER of the two edges picks out.
        That is the one thing this chapter says about the cross product that
        no card on this slide repeats. Repeating the dot-product question from
        earlier in the chapter, same vectors, same answer, same explanation,
        leaves a reader arriving here with nothing left to think about. */}
    {/* Flavour "last": the closing question of the whole module, and the only one
        that asks what an operation does rather than how to run it. */}
    <MCQ dark={dark}
      topic={tr("Which way the normal points", "Verso dove punta la normale")}
      flavour="last"
      accent={"#c04000"}
      coachTip={tr("A cross product hands back two things at once, a length and a direction. Ask the swap about each of them separately.", "Un prodotto vettoriale restituisce due cose insieme, una lunghezza e una direzione. Chiedi allo scambio di ciascuna separatamente.")}
      q={<>
        <div style={{borderLeft:"5px solid #c04000",borderRadius:"0 12px 12px 0",
          padding:"0.75rem 1rem",marginBottom:"0.65rem",
          background:dark?"rgba(192,64,0,0.14)":"rgba(192,64,0,0.11)",
          fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,
          color:pal.ink,lineHeight:1.5}}>{tr(<>
          A renderer pulls two edge vectors <b style={{color:TXT("#c04000", dark)}}>a</b> and{" "}
          <b style={{color:TXT("#c04000", dark)}}>b</b> out of a triangle’s three corners and
          crosses them to get <b style={{color:TXT("#c04000", dark)}}>N</b>, the direction the
          surface faces, then lights the triangle with max(L · N, 0).
        </>, <>Un motore grafico estrae due vettori lato <b style={{color:TXT("#c04000", dark)}}>a</b> e <b style={{color:TXT("#c04000", dark)}}>b</b> dai tre vertici di un triangolo e li moltiplica vettorialmente per ottenere <b style={{color:TXT("#c04000", dark)}}>N</b>, la direzione verso cui è rivolta la superficie, poi illumina il triangolo con max(L · N, 0).</>)}</div>
        <div style={{fontSize:"1.3rem",fontWeight:700,color:pal.ink,lineHeight:1.5}}>{tr(<>
          The next mesh lists the same three corners the other way round, so the renderer computes{" "}
          <b style={{color:TXT("#c04000", dark)}}>b × a</b> instead. What does it get?
        </>, <>La mesh successiva elenca gli stessi tre vertici nell'ordine inverso, quindi il motore calcola invece <b style={{color:TXT("#c04000", dark)}}>b × a</b>. Che cosa ottiene?</>)}</div>
      </>}
      options={[
        tr("The same arrow reversed, pointing out of the back of the triangle", "La stessa freccia invertita, che esce dal retro del triangolo"),
        tr("The same N: one surface has one perpendicular, so the order cannot matter", "La stessa N: una superficie ha una sola perpendicolare, quindi l'ordine non può contare"),
        tr("A shorter N, since the parallelogram is measured from the other edge", "Una N più corta, perché il parallelogramma è misurato dall'altro lato"),
        tr("The same N, because the right-hand rule follows the surface, not the order", "La stessa N, perché la regola della mano destra segue la superficie, non l'ordine"),
      ]}
      wrongNotes={[
        null,
        tr("A surface has TWO perpendicular directions, one out of each face, and they are opposites. Which of the two you get is exactly what the order decides.", "Una superficie ha DUE direzioni perpendicolari, una che esce da ciascuna faccia, e sono opposte. Quale delle due ottieni è esattamente quello che decide l'ordine."),
        tr("The parallelogram is the same parallelogram either way round, so its area, and with it the length of N, does not move. Only the direction flips.", "Il parallelogramma è lo stesso in entrambi i versi, quindi la sua area, e con lei la lunghezza di N, non si muove. Si inverte solo la direzione."),
        tr("The right-hand rule follows the ORDER, not the surface: point your fingers along the first arrow and curl them towards the second. Swap the two and the thumb points the other way.", "La regola della mano destra segue l'ORDINE, non la superficie: punta le dita lungo la prima freccia e piegale verso la seconda. Scambia le due e il pollice punta dall'altra parte."),
      ]}
      correct={0}
      explanation={<>
        <ExFacts dark={dark} accent={"#c04000"} items={[
          { term:tr("Its length", "La sua lunghezza"), read:tr("does not move: |b × a| is |a||b| sin θ as well, and the parallelogram the two edges span is the same patch of surface whichever edge is read first.", "non si muove: anche |b × a| vale |a||b| sin θ, e il parallelogramma formato dai due lati è la stessa zona di superficie qualunque lato si legga per primo.") },
          { term:tr("Its direction", "La sua direzione"), read:tr("turns right round: b × a = −( a × b ), so N now points out of the face nobody is looking at.", "si gira del tutto: b × a = −( a × b ), quindi N ora esce dalla faccia che nessuno sta guardando.") },
        ]}/>
        <ExNote dark={dark} accent={"#c04000"} label={tr("What that does to the shading", "Che cosa fa all'ombreggiatura")}>{tr(<>
          L · N comes out with the opposite sign, so a face the lamp is squarely in front of hands
          back a negative number, the clamp returns <strong>0</strong>, and the triangle renders
          black. Which is why every mesh format fixes the order the corners are listed in: the
          geometry on its own never says which side of a surface is the outside.
        </>, <>L · N viene con il segno opposto, quindi una faccia che ha la lampada proprio davanti restituisce un numero negativo, il blocco restituisce <strong>0</strong>, e il triangolo viene disegnato nero. Ed è per questo che ogni formato di mesh fissa l'ordine in cui sono elencati i vertici: la geometria da sola non dice mai quale lato di una superficie è quello esterno.</>)}</ExNote>
      </>}
      takeaway={<>{tr(<>Two edges of a triangle leave two perpendicular directions open, and both are equally perpendicular to it. The order the corners are listed in is the only thing that decides which of the two counts as out, which is why the cross product is the one operation here that minds its inputs changing places.</>, <>Due lati di un triangolo lasciano aperte due direzioni perpendicolari, ed entrambe sono ugualmente perpendicolari a esso. L'ordine in cui sono elencati i vertici è l'unica cosa che decide quale delle due conta come esterna, ed è per questo che il prodotto vettoriale è l'unica operazione qui a cui importa se i dati si scambiano di posto.</>)}</>}
      hint={<>{tr(<>A cross product has a length and a direction, and they come from different places: the length from <strong>|a||b| sin θ</strong>, the direction from the right-hand rule. Ask which of the two a swap can possibly touch.</>, <>Un prodotto vettoriale ha una lunghezza e una direzione, e vengono da posti diversi: la lunghezza da <strong>|a||b| sin θ</strong>, la direzione dalla regola della mano destra. Chiediti quale delle due uno scambio può toccare.</>)}</>}
      onAnswer={v=>{if(v){pi.clearWrong();setAns(true)}else{pi.bumpWrong(tr("Both candidates are perpendicular to the triangle, so this was never about which direction is perpendicular to it. It is about which of the two the order picks out. Curl your right hand one way, then the other.", "Entrambi i candidati sono perpendicolari al triangolo, quindi la questione non è mai stata quale direzione sia perpendicolare. È quale delle due sceglie l'ordine. Piega la mano destra in un verso, poi nell'altro."))}}}
    />
    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.11)",
        border:`1.5px solid ${pal.sage}`,fontSize:"1.3rem",color:pal.ink,lineHeight:1.85}}>
        {/* The bold line here used to be "Every shadow, every word a language
            model reads, every MRI scan, every Mars sample", which is the badge
            directly underneath it said again in words, and said less exactly:
            the badge's third item is magnetic torque, not an MRI. Four nouns
            in a row is not a close. The sentence that follows them always was
            the close, so it is the whole thing now. */}
        {tr(<><b style={{color:pal.sageT}}>Six tools in this chapter, and the one that matters is not on the list.</b>{" "}
        Recalling them was never the skill. The skill is looking at a problem and knowing whether it
        wants a number, a direction, or a set of points.
      </>, <><b style={{color:pal.sageT}}>Sei strumenti in questo capitolo, e quello che conta non è nella lista.</b> Ricordarli non è mai stata l'abilità. L'abilità è guardare un problema e sapere se vuole un numero, una direzione o un insieme di punti.</>)}</div>
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label={tr("L·N=0→shadow · king−man+woman=queen · τ=μ×B · r=a+td on Mars", "L·N=0→ombra · re−uomo+donna=regina · τ=μ×B · r=a+td su Marte")}/>
      <Next dark={dark} onClick={next} label={tr("Finish the chapter →", "Finisci il capitolo →")}/>
    </motion.div>}
  </>
}

function buildSlides(){
  return[
    {accent:"#c8602a",content:(dark,next)=><G3D_S0 dark={dark} next={next}/>},
    {accent:"#c8602a",content:(dark,next)=><G3D_S1 dark={dark} next={next}/>},
    {accent:"#2d5a4e",content:(dark,next)=><G3D_S2 dark={dark} next={next}/>},
    {accent:"#7050d0",content:(dark,next)=><G3D_S3 dark={dark} next={next}/>},
    {accent:"#c04000",content:(dark,next)=><G3D_S4 dark={dark} next={next}/>},
    {accent:"#2d5a4e",content:(dark,next)=><G3D_S5 dark={dark} next={next}/>},
    {accent:"#7050d0",content:(dark,next)=><G3D_S6 dark={dark} next={next}/>},
    {accent:"#a8893e",content:(dark,next)=><G3D_S7 dark={dark} next={next}/>},
    {accent:"#c04000",content:(dark,next)=><G3D_S8 dark={dark} next={next}/>},
  ]
}

// -- Export
export default function Geom3DModule({sent,mode,darkMode,onComplete,onGoToPractice,startSlide,onSlideChange}){
  // Re-entering the chapter starts the slide tallies from nothing.
  useEffect(()=>{ resetTally() },[])
  const pal=P(darkMode)
  // `sent` is set when the reader was aimed at a specific slide from outside
  // the chapter, by the beliefs panel's "Take it apart", which knows exactly
  // which slide dismantles the belief. Without it this component opens its
  // own landing page offering the same two choices the shell has just
  // skipped, and being sent somewhere and then asked where to go is not a
  // deep link.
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
  // `visited` remembers every slide index reached this session and the render
  // keeps each one mounted from then on, hidden with CSS `display`, so
  // answered questions, rotated views, dragged gauges and revealed hints sit
  // there untouched. Giving the visible slide a `key={slide}` inside
  // AnimatePresence instead unmounts its whole subtree on every navigation
  // and rebuilds a fresh one, with fresh useState everywhere, on the way
  // back. A slide never reached is still not mounted at all, so nothing
  // narrates ahead of the reader.
  const[visited,setVisited]=useState(()=>new Set([startSlide||0]))
  // Both navigation handlers below schedule a window.scrollTo 80ms after the
  // slide changes. Leaving the module inside that window, by Previous from
  // slide 0 back to the landing page or by the app unmounting the module
  // outright, would let a timer with no handle fire into whatever replaced
  // it. `later` keeps the handle and clears it on unmount.
  // Tracking the current slide here extends `visited` for every route in,
  // including ones added later, rather than patching each navigation
  // callback. Extending it only in goNext leaves any other arrival, Previous
  // or resuming a saved session at an index nobody walked to in THIS session,
  // on an index the render guard below counts as unvisited, and the page
  // comes back empty with only the header on it.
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
  // The module's own per-slide `SlideIntro` is the only source of slide
  // narration, and it waits for the reader's first interaction before
  // speaking. This effect fires plain silence instead of ambient narration on
  // a fixed timer: that ran on first mount, before Learn or Practice had been
  // chosen, so it spoke over the coach-free landing page and twice over the
  // same slide transition.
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

  if(view==="landing")return<motion.div initial={{opacity:0,y:16}} animate={{opacity:1,y:0}} style={{maxWidth:720,margin:"0 auto",padding:"1rem"}}>

    <div className="kaus-mast" style={{display:"flex",alignItems:"center",gap:"1rem",flexWrap:"wrap",marginBottom:"1.15rem",paddingTop:"0.3rem"}}>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.9rem,8vw,2.6rem)",fontWeight:500}}>
        <span style={{color:pal.ink}}>(</span><span style={{color:pal.warmT}}>x</span>
        <span style={{color:pal.ink}}>,</span><span style={{color:pal.sageT}}>y</span>
        <span style={{color:pal.ink}}>,</span><span style={{color:pal.sandT}}>z</span>
        <span style={{color:pal.ink}}>)</span>
      </div>
      {/* The chapter landing carries one flourish beside its own big symbol: a curve, an arc, a row of dots, drawn at 0.6 opacity next to a heading that already names the subject. It illustrates the title rather than adding to it, and every one of the twenty-one chapters has the same one, so none of them is announced. */}
      <svg aria-hidden="true" focusable="false" width="120" height="88" viewBox="0 0 120 88" style={{flexShrink:0,opacity:0.6}}>
        <motion.path d="M 60 78 L 60 10" fill="none" stroke={pal.sage} strokeWidth={3} strokeLinecap="round"
          initial={{pathLength:0,opacity:0}} animate={{pathLength:1,opacity:1}} transition={{duration:1,ease:"easeInOut",delay:0.25}}/>
        <motion.path d="M 60 78 L 112 60" fill="none" stroke={pal.warm} strokeWidth={3} strokeLinecap="round"
          initial={{pathLength:0,opacity:0}} animate={{pathLength:1,opacity:1}} transition={{duration:1,ease:"easeInOut",delay:0.4}}/>
        <motion.path d="M 60 78 L 12 60" fill="none" stroke={pal.sand} strokeWidth={3} strokeLinecap="round"
          initial={{pathLength:0,opacity:0}} animate={{pathLength:1,opacity:1}} transition={{duration:1,ease:"easeInOut",delay:0.55}}/>
      </svg>
    </div>

    <ChapterTitle dark={darkMode} pal={pal}
      title={<>{tr(<>Two numbers were never going to be enough.</>, <>Due numeri non sarebbero mai bastati.</>)}</>}
      blurb={<>{tr(<>Everything that happens in space happens with three numbers and a handful of arrows.{" "}
      <strong style={{color:pal.warmT}}>Point at a direction, measure how much two directions agree,
      build a plane out of the answer</strong>: those three moves are the whole of it, and nothing
      that draws, flies or picks things up can do without them.</>, <>Tutto quello che succede nello spazio succede con tre numeri e una manciata di frecce. <strong style={{color:pal.warmT}}>Indica una direzione, misura quanto due direzioni sono d'accordo, costruisci un piano con la risposta</strong>: queste tre mosse sono tutto, e niente che disegni, voli o raccolga cose può farne a meno.</>)}</>}/>


<ChapterDoors n={18} dark={darkMode} pal={pal}
      learnDesc={tr("The third coordinate, then the two multiplications that make space calculable: vectors, dot product, cross product, lines, planes, distances, and what gets built out of them.", "La terza coordinata, poi le due moltiplicazioni che rendono calcolabile lo spazio: vettori, prodotto scalare, prodotto vettoriale, rette, piani, distanze, e quello che ci si costruisce.")}
      practiceDesc={tr("No explanation until you commit to an answer, which is the point.", "Nessuna spiegazione finché non ti impegni con una risposta, ed è proprio questo il punto.")}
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
  return<div>
    <div style={{display:"flex",alignItems:"center",gap:"1rem",maxWidth:720,margin:"0 auto",marginBottom:"1rem"}}>
      <motion.button whileHover={{scale:1.03,x:-2,boxShadow:`0 4px 14px ${pal.warm}28`}} whileTap={{scale:0.96}} onClick={goPrevOrExit} style={{background:`${pal.warm}14`,border:`1.5px solid ${pal.warm}50`,borderRadius:12,padding:"0.5rem 1rem",color:pal.ink,fontSize:"0.93rem",fontWeight:600,fontFamily:"'DM Mono',monospace",letterSpacing:"0.08em",textTransform:"uppercase",cursor:"pointer",minHeight:40,display:"flex",alignItems:"center",gap:"0.4rem",boxShadow:`0 2px 8px ${pal.warm}14`}}>{tr(<><span aria-hidden="true">←</span> Previous</>, <><span aria-hidden="true">←</span> Precedente</>)}</motion.button>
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
    <div style={{maxWidth:720,margin:"0 auto",padding:"0 1rem"}}>
      {/* Every slide the reader has ever reached stays mounted here
          permanently, with display:none when it is not the current one,
          instead of being swapped for a fresh instance on every navigation,
          so Previous returns the slide exactly as it was left. Framer Motion
          still plays each slide's enter animation, but only on its first real
          mount: flipping `display` on an already-mounted node never
          re-triggers initial to animate, so revisiting shows it instantly,
          mid-progress, with no replayed intro or replayed narration. */}
      <div style={{position:"relative"}}>{slides.map((sl,i)=>{
        if(!visited.has(i) && i!==slide) return null
        return <div key={i} style={{display:i===slide?"block":"none"}}>
          <motion.div initial={{opacity:0,x:24}} animate={{opacity:1,x:0}} transition={{duration:0.3}}>
            <SlideScope id={"m18s"+i}>{sl.content(darkMode,goNext)}</SlideScope>
            <SlideAside n={18} i={i} dark={darkMode} />
          </motion.div>
        </div>
      })}</div>
      <div style={{height:"3rem"}}/>
    </div>
  </div>
}
