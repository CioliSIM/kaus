import {L as tr, markItalian } from "../lang"
import { useState, useEffect, useRef, useId, createContext, useContext } from "react"
import Path from "../SlidePath"
import { scrollPageToTop } from "../pageTop"
import Frac from "../Frac"
import { motion, AnimatePresence } from "framer-motion"
import { coachSay, piSilence } from "../CoachOverlay"
import Coach, { stopSpeaking, CoachRead } from "../Coach"
import { CoachGuide, useCoachCompanion, CoachTakeover } from "../CoachCompanion"
import AskBlock from "../AskBlock"
import { checkNumeric } from "../checkNumeric"
import { litText, figHalo, whiteOn, mutedText, axisLabel } from "../textSafe"
import { noteRep } from "../trainingLog"
import { sliderKeys, sliderAria } from "../sliderA11y"
import { useFigK, figPx } from "../slideKit"
import { ChapterTitle, ChapterDoors } from "../ChapterLanding"
import SlideAside from "../SlideAside"
import { sharedAudioCtx } from "../audio"
// Superscript for exponents built at run time. Everything the reader sees
// writes a power as a real superscript; a caret in the middle of a worked
// line reads as a different notation from the one beside it.
const TO_SUP={"0":"\u2070","1":"\u00b9","2":"\u00b2","3":"\u00b3","4":"\u2074","5":"\u2075","6":"\u2076","7":"\u2077","8":"\u2078","9":"\u2079","-":"\u207b","\u2212":"\u207b","n":"\u207f","k":"\u1d4f","x":"\u02e3","(":"\u207d",")":"\u207e","+":"\u207a"}
const sup=(v)=>String(v).split("").map(c=>TO_SUP[c]||c).join("")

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
// ── Drag-based slider, in place of every native <input type="range"> in
//    this file. One continuous value, dragged or arrow-keyed along a
//    track, with no browser-chrome thumb, so it looks and behaves the
//    same in every browser. ─────────────────────────────────────────────────
function PiSlider({ dark, value, onChange, min=0, max=100, step=1, color, trackColor, ariaLabel, valueText, disabled }) {
  const trackRef = useRef(null)
  const [dragging, setDragging] = useState(false)
  const accent = color || (dark ? "#d4703a" : "#c8602a")
  const track = trackColor || (dark ? "#2a2620" : "#ddd5c8")
  const decimals = (String(step).split(".")[1] || "").length
  function clampStep(raw) {
    const stepped = Math.round((raw-min)/step)*step + min
    const c = Math.min(max, Math.max(min, stepped))
    return decimals ? Number(c.toFixed(decimals)) : c
  }
  function valAt(clientX) {
    const rect = trackRef.current.getBoundingClientRect()
    const t = Math.min(1, Math.max(0, (clientX - rect.left - 14) / Math.max(1, rect.width - 28)))
    return clampStep(min + t*(max-min))
  }
  function down(e) { if (disabled||!trackRef.current) return; e.currentTarget.setPointerCapture(e.pointerId); setDragging(true); onChange(valAt(e.clientX)) }
  function move(e) { if (dragging && !disabled) onChange(valAt(e.clientX)) }
  function up() { setDragging(false) }
  const pct = Math.max(0, Math.min(100, (value-min)/(max-min)*100))
  // No local onKeyDown below: written after the sliderKeys spread it
  // overwrote the shared handler, which is the one that carries PageUp and
  // PageDown and stops the event propagating.
  return (
    <div ref={trackRef}
      {...sliderKeys({value, min, max, step: step, onChange: onChange, disabled: disabled})}
      {...sliderAria({value, min, max, label: ariaLabel, valueText, disabled: disabled})}
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
      role="slider" tabIndex={disabled?-1:0}
      aria-label={ariaLabel} aria-valuemin={min} aria-valuemax={max} aria-valuenow={value}
      style={{position:"relative",height:38,borderRadius:20,touchAction:"none",
        background:`linear-gradient(to right, ${accent} 0%, ${accent} ${pct}%, ${track} ${pct}%, ${track} 100%)`,
        cursor:disabled?"default":dragging?"grabbing":"pointer",
        opacity:disabled?0.55:1,outline:"none"}}>
      <motion.div animate={{left:`calc(${pct}% + ${(14 - pct*28/100).toFixed(2)}px)`}} transition={dragging?{duration:0}:{type:"spring",stiffness:420,damping:30}}
        style={{position:"absolute",top:"50%",width:28,height:28,borderRadius:"50%",boxSizing:"border-box",
          background:"#fff",border:`3px solid ${accent}`,boxShadow:"0 2px 8px rgba(0,0,0,0.32)",
          transform:"translate(-50%,-50%)",pointerEvents:"none"}}/>
    </div>
  )
}

// Small instructive bar-chart: renders a row of term magnitudes so shrinking
// (convergent) vs. growing (divergent) behaviour is visible at a glance,
// reused by both the p-series and power-series playgrounds below so the
// same visual language explains two different convergence stories.
function TermBars({ dark, values, labelFn, color, cap }) {
  const pal = P(dark)
  const ceiling = cap || Math.max(1e-6, ...values.map(v=>Math.abs(v)))
  return (
    <div style={{display:"flex",alignItems:"flex-end",gap:"0.3rem",height:78,marginBottom:"0.3rem",padding:"0 0.1rem"}}>
      {values.map((v,i)=>{
        const h = Math.max(3, Math.min(64, (Math.abs(v)/ceiling)*64))
        return (
          <div key={i} style={{flex:1,display:"flex",flexDirection:"column",alignItems:"center",gap:"0.25rem",minWidth:0}}>
            <motion.div animate={{height:h}} transition={{type:"spring",stiffness:260,damping:26}}
              style={{width:"100%",maxWidth:24,borderRadius:"4px 4px 0 0",background:color}}/>
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",color:pal.ink2}}>{labelFn?labelFn(i):i+1}</span>
          </div>
        )
      })}
    </div>
  )
}

// A fresh AudioContext per call does not survive this module: every tap
// makes a sound, and the bucket puzzle alone can fire a dozen before a
// slide is finished. Browsers cap how many live contexts a page may hold
// (Chrome stops at six), and past the cap construction throws, straight
// into the empty catch below, leaving the module mute for the rest of the
// session with nothing in the console. One context, made on first use and
// reused, never reaches the cap. It is created lazily rather than at module
// scope because a context built before any user gesture starts suspended,
// hence the resume on the way out.
// The context is shared with every other sound in the app. See audio.js:
// each file solving the cap on its own is what put the application past it.
function audioCtx() { return sharedAudioCtx() }
function playSound(type){try{const ctx=audioCtx();if(!ctx)return;const o=ctx.createOscillator(),g=ctx.createGain();o.connect(g);g.connect(ctx.destination);if(type==="discover"){o.frequency.value=523;g.gain.setValueAtTime(0.18,ctx.currentTime);g.gain.exponentialRampToValueAtTime(0.001,ctx.currentTime+0.4)}else{o.frequency.value=200;g.gain.setValueAtTime(0.12,ctx.currentTime);g.gain.exponentialRampToValueAtTime(0.001,ctx.currentTime+0.25)};o.start();o.stop(ctx.currentTime+0.5);o.onended=()=>{try{o.disconnect();g.disconnect()}catch{}}}catch(e){}}

// ── Deferred UI steps, cleaned up ─────────────────────────────────────────────
// A setTimeout whose handle is thrown away goes on calling setState after
// the tree that armed it has unmounted, and holds its closure alive with it.
// `later` is the same call with the handle kept and cleared on unmount.
// `useTimers` lived here, a deferred-call helper whose only remaining caller
// was the one-shot scroll in goNext. That scroll is scrollPageToTop now, so
// the helper had no callers left.

// ── Anti-repeat picker for coach lines that fire from repeatable
//    (per-slide, per-tap, per-question) interactions. Pass a ref
//    (useRef(-1)) local to the one call-site: it remembers the last
//    variant shown there, so the exact same sentence never lands
//    twice in a row for that spot. ─────────────────────────────────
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

// Coach Pi's reaction pools for the feedback box, written about sequences
// and series (patterns, terms, rules, growth) rather than as generic praise
// or consolation that could fit any module. Picked via randomVariant above,
// so the same sentence never lands twice in a row at any one call-site. One
// short sentence each: a line that praises the answer and then explains the
// praise duplicates the reasoning panel below.
const CORRECT_LINES = [
  "You tracked how one term builds the next, which is the only thing a sequence actually is.",
  "You did by eye what the formula automates, and the eye understood it better.",
  "Right. You named the kind of growth before touching a number, which is the whole decision.",
  "That is the rule doing its job, and you caught it in the act.",
  "Yes. You followed the growth term by term, which is how every pattern anybody ever found was found.",
  "The pattern held, and you saw where it was going before it got there.",
  "That instinct for how terms move is what this chapter is for, and it transfers to anything that grows.",
  "Right. You asked what the sequence does next rather than what it is worth now.",
  "Yes, and a rule that survives one term usually survives all of them. This one does.",
  "Got it. The list was never the point. The thing generating the list was.",
  "Correct, and notice you never had to write the terms out to the end.",
  "Yes. One step of a sequence tells you more than ten of its values.",
]
// The same, in Italian.
const CORRECT_LINES_IT = [
  markItalian("Hai seguito come un termine costruisce il successivo, che è l'unica cosa che una successione è davvero."),
  markItalian("Hai fatto a occhio quello che la formula automatizza, e l'occhio l'ha capito meglio."),
  markItalian("Giusto. Hai dato un nome al tipo di crescita prima di toccare un numero, ed è tutta la decisione."),
  markItalian("È la regola all'opera, e l'hai colta sul fatto."),
  markItalian("Sì. Hai seguito la crescita termine per termine, che è il modo in cui è stato trovato ogni schema che qualcuno abbia mai trovato."),
  markItalian("Lo schema ha retto, e hai visto dove andava prima che ci arrivasse."),
  markItalian("Quell'istinto per come si muovono i termini è lo scopo di questo capitolo, e vale per qualunque cosa cresca."),
  markItalian("Giusto. Ti sei chiesto che cosa fa dopo la successione invece di quanto vale adesso."),
  markItalian("Sì, e una regola che regge su un termine di solito regge su tutti. Questa sì."),
  markItalian("Esatto. La lista non è mai stata il punto. Il punto era la cosa che genera la lista."),
  markItalian("Corretto, e nota che non hai mai dovuto scrivere i termini fino in fondo."),
  markItalian("Sì. Un passo di una successione ti dice più di dieci suoi valori."),
]
// Drawn at every wrong pick in the module, so every line here has to be
// true of every question in it. The first question a reader meets is on
// slide 2, before series exist and before the harmonic series has been
// shown, so lines naming either of those have gone; so have the ones about
// consecutive terms, which several of these questions do not have.
// A SHARED LINE MAY ASK, NEVER DIAGNOSE. This pool is drawn from at random on
// every wrong pick in the module, so no line in it can know which question it
// landed on. Lines that asserted what the reader had just done were therefore
// bluffing on most of the questions they reached, and a line that asserted how
// many options the card held was false wherever a question has fewer. A line
// may ask, or name something worth checking; the sentence that says what
// actually went wrong is the per-question note, written for its own question,
// and it is the only thing allowed to diagnose.
const MCQ_WRONG_LINES = [
  "No. Write out the first three terms by hand. Almost every miss in this chapter survives only in the abstract.",
  "Close. Go back to what is written above and read it once more before picking again.",
  "Not that one. Say in words what the object in front of you is before you say what it does.",
  "No. Something already on the page rules that one out.",
  "Not it. Are the terms being added to or multiplied by. The two look alike on paper and behave nothing alike.",
  "No. Does the question want one term or the whole sum of them.",
  "No. Check which term the count starts at, because starting one term out is the oldest slip in the subject.",
  "Not that. Try it on the very first term, where the arithmetic is small enough to see.",
  "No. A rule for the next term and a rule for the nth term are different objects. Which one is being asked for.",
  "Close. Walk the subscripts rather than the values. An index is the usual gap here.",
]
// The same, in Italian.
const MCQ_WRONG_LINES_IT = [
  markItalian("No. Scrivi a mano i primi tre termini. Quasi ogni errore in questo capitolo sopravvive solo nell'astratto."),
  markItalian("Ci sei quasi. Torna a quello che c'è scritto sopra e rileggilo prima di scegliere di nuovo."),
  markItalian("Non quella. Di' a parole che cos'è l'oggetto davanti a te prima di dire che cosa fa."),
  markItalian("No. Qualcosa che è già sulla pagina esclude quella."),
  markItalian("Non è questa. I termini vengono sommati o moltiplicati? Sulla carta si somigliano e si comportano in modo del tutto diverso."),
  markItalian("No. La domanda vuole un termine o la somma di tutti?"),
  markItalian("No. Controlla da quale termine parte il conteggio, perché partire di un termine sbagliato è lo scivolone più antico della materia."),
  markItalian("Non quella. Provala sul primissimo termine, dove l'aritmetica è abbastanza piccola da vedersi."),
  markItalian("No. Una regola per il termine successivo e una regola per il termine n-esimo sono oggetti diversi. Quale delle due si chiede?"),
  markItalian("Ci sei quasi. Segui gli indici invece dei valori. Qui di solito lo scarto è un indice."),
]

// LIFTED OUT OF TWO CALL SITES, where they were written as array literals
// inside the function body. `randomVariant` keys its anti-repeat bag on the
// array object, so a literal rebuilt on every call defeated it silently: the
// harmonic buckets below close four times in a row, each closing drawing from
// three lines, and the reader heard the same sentence twice more often than
// not. Both pools hold functions because both lines carry live numbers, and a
// template literal cannot sit in a module-scope constant and still know them.
const GEO_CANCEL_LINES = [
  v => tr(`Everything from ${v.first} to ${v.cancelTo} cancelled. Only ${v.a1} and ${v.last} survived.`, `Tutto da ${v.first} a ${v.cancelTo} si è cancellato. Sono sopravvissuti solo ${v.a1} e ${v.last}.`),
  v => tr(`${v.n-1} terms vanished on both sides. What’s left: ${v.a1} up top, ${v.last} down below.`, `${v.n-1} termini sono spariti da entrambe le parti. Quello che resta: ${v.a1} sopra, ${v.last} sotto.`),
  v => tr(`Look what’s still standing: just ${v.a1} and ${v.last}. Everything in between matched up and disappeared.`, `Guarda che cosa è ancora in piedi: solo ${v.a1} e ${v.last}. Tutto quello che c'era nel mezzo si è accoppiato ed è sparito.`),
  v => tr(`Two survivors out of ${v.n} terms, ${v.a1} and ${v.last}. That is the geometric sum formula, before anybody wrote it as one.`, `Due sopravvissuti su ${v.n} termini, ${v.a1} e ${v.last}. È la formula della somma geometrica, prima che qualcuno la scrivesse come tale.`),
  v => tr(`${v.n-1} pairs annihilated each other, and the two that could not find a partner are the two you keep.`, `${v.n-1} coppie si sono annientate a vicenda, e i due che non hanno trovato un compagno sono i due che tieni.`),
]
const BUCKET_LINES = [
  v => tr(`${v.len} terms, and it still landed at ${v.total}: at least a half, again.`, `${v.len} termini, ed è arrivata comunque a ${v.total}: almeno un mezzo, di nuovo.`),
  v => tr(`That group of ${v.len} adds to ${v.total}. At least a half, like every bucket.`, `Quel gruppo di ${v.len} somma a ${v.total}. Almeno un mezzo, come ogni secchio.`),
  v => tr(`Bucket closed at ${v.total}, like every one before it.`, `Secchio chiuso a ${v.total}, come tutti quelli prima.`),
  v => tr(`${v.len} terms to scrape together ${v.total}, and the next bucket needs twice as many for the same half.`, `${v.len} termini per mettere insieme ${v.total}, e il secchio successivo ne vuole il doppio per lo stesso mezzo.`),
  v => tr(`Another ${v.total} banked. The buckets keep getting longer and the total keeps climbing by the same amount, which is the problem.`, `Altri ${v.total} messi da parte. I secchi diventano sempre più lunghi e il totale continua a salire della stessa quantità, ed è questo il problema.`),
]

// ── The challenge system ──────────────────────────────────────────────────────
// An identical banner on every question, followed by one line rolled from a
// pool of generic teases, is a dead spot: not about the lesson, not about
// the question, and by the third slide nobody reads it. There is no pool.
//
// A challenge declares instead what KIND of moment it is, with its own icon,
// wording and rule style, so two questions in a row never look alike. And
// `bridge` gives Pi a line written for THAT question, carrying over from
// what the slide has just taught, which is the hand-over a pool can only
// stand in for. A challenge either has something worth saying or Pi keeps
// quiet.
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
  work:    { icon:"🛠",  label:markItalian("Mettila al lavoro"),          rule:"solid"  },
  quick:   { icon:"⚡",  label:markItalian("Una veloce"),               rule:"dotted" },
  trap:    { icon:"🪤",  label:markItalian("Attento alla trappola"),           rule:"dashed" },
  predict: { icon:"🔮",  label:markItalian("Dillo prima di guardare"), rule:"solid"  },
  listen:  { icon:"👂",  label:markItalian("Stavi ascoltando?"),     rule:"dotted" },
  prove:   { icon:"🧾",  label:markItalian("Dimostralo"),                rule:"double" },
  last:    { icon:"🏁",  label:markItalian("L'ultima su questo"),        rule:"solid"  },
}

// -- Axes ---------------------------------------------------------------------
// A plot drawn as a bare hairline or two through the origin, with no ticks,
// no numbers and no letters, is a PICTURE of a curve. The same curve on a
// numbered frame is a curve you can READ.
//
// The harder half is that the frame must not compete with the curve. So,
// deliberately: recessive ink and never an accent colour, numbers in a text
// token rather than the curve's colour, a tick step that is CHOSEN so ticks
// land no closer than ~26px apart (a plot that labels every unit is a ruler,
// not a graph), nothing drawn outside the box, no grid, and a single 0 at
// the origin.
//
// `sx` and `sy` are pixels per unit and are deliberately separate: these
// plots squash one axis against the other so the shape fits, and ticks that
// ignored that would be lies.
//
// By convention every module keeps its own copy of this component.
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
  // pushes its labels out of the viewBox. Rather than dropping the numbers,
  // which are the whole point of the frame, or faking the origin, which
  // would print lies, they simply move to the roomy side of the axis.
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

// Every slide in this file opens with the same eyebrow markup (DM Mono
// 0.82rem, uppercase, tracked), so it lives here once: a short colored tick
// anchors the eyebrow in a flex row, and the label itself is a touch larger
// and more widely tracked. The heading under it is enlarged inline at each
// call-site, because the headings differ per slide and the eyebrow does
// not.
function SlideEyebrow({ children, dark, color, center }) {
  const pal = P(dark)
  const col = color || pal.warm
  return (
    <div className="kaus-eyebrow" style={{display:"flex",alignItems:"center",gap:"0.55rem",marginBottom:"1.3rem",
      justifyContent:center?"center":"flex-start"}}>
      <div style={{width:"20px",height:"3px",borderRadius:"2px",background:col,flexShrink:0}}/>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
        color:TXT(col, dark),textTransform:"uppercase",letterSpacing:"0.15em"}}>
        {children}
      </div>
    </div>
  )
}

// Per-slide narration that blocks nothing. Pi has one short line about the
// slide's topic and never speaks on mount: it waits for the reader's own
// first move (a tap, a drag, or a scroll), then speaks once and gets out of
// the way. It never gates anything below it.
function SlideIntro({ dark, beats }) {
  const [open, setOpen] = useState(false)
  const anchorRef = useRef(null)

  // Every slide the reader has visited stays mounted, hidden with
  // display:none, so that Previous keeps the answers on it. An intro that
  // arms its listener on `window` does not care which slide is on screen, so
  // a click on Next is a pointerdown that opens the intro of the slide being
  // left, while it is hidden, and its Coach speaks with priority, which by
  // design interrupts whatever else is talking. Two guides then advance
  // their beats against each other, each killing the other's line, and the
  // box on screen appears, dies mid sentence, and comes back. With eight or
  // nine slides per module this compounds.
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

function LevelBadge({dark,label}){const pal=P(dark);return<div style={{background:dark?"rgba(45,90,78,0.15)":"rgba(45,90,78,0.11)",border:`1.5px solid ${pal.sage}`,borderRadius:12,padding:"0.6rem 1rem",marginBottom:"0.8rem",fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",color:pal.sageT,fontWeight:700,textAlign:"center"}}>{label}</div>}
// A badge is one line of summary, so it is set at badge size. The hero
// restatement of the same claim lives in the slide, not here.

// ── THE THREAD BETWEEN SLIDES ─────────────────────────────────────────────
// Nine slides and not one sentence joining any two of them. Simone: "lo
// noto come un miscuglio di diversi concetti che però sono buttati lì,
// senza un vero filo logico ... si sta perdendo l'unicità e l'armonia
// delle slide che esponevano i concetti in modo chiaro e logico, che ogni
// passaggio aveva un senso." A reader who cannot see why a slide follows
// the one before it reads the chapter as a pile, however good each slide
// is on its own. Limits reads as one argument because every slide ends by
// saying what the next one does and WHY it is the next thing; this is the
// same device.
// THE "NEXT UP" BLOCK IS GONE FROM EVERY SLIDE IN THIS CHAPTER.
// Each one previewed the slide after it: what tool was coming, what would
// go wrong next, what was still waiting. Simone, on the same blocks in
// Function: a slide is not a trailer for the next slide, and a reader who
// has just finished a piece of work should be left holding that piece of
// work, not told what they have not seen yet. The component went with the
// last usage; the "Continue" button says where the reader is going, which
// is all the hand-off anybody needed.

function Next({dark,onClick,label}){const pal=P(dark);return<motion.button data-kaus-next="" data-hold="" whileHover={{y:-2}} whileTap={{scale:0.97}} onClick={() => { onClick && onClick(); scrollPageToTop() }} style={{width:"100%",padding:"0.9rem",background:pal.sageF,border:"none",borderRadius:12,color:"#fff",fontSize:"1.12rem",fontWeight:700,cursor:"pointer",boxShadow:`0 6px 20px ${pal.sage}44`}}>{label||"Continue →"}</motion.button>}

// A closed hint button that sits inert until clicked is easy to miss, so it
// carries a slow looping pulse-ring and a periodic wiggle on the bulb, and
// the reveal itself is a small reward: gradient header bar, spring-in bulb
// pop, soft colored shadow. An instruction is overhead, so the affordance is
// two or three words on a pill with a looping motion cue on it, seen rather
// than read.
function ActionPill({dark,col,icon="↔",children,center=true,axis="x"}){
  const pal = P(dark)
  const c = col||pal.warm
  const anim = axis==="y" ? {y:[0,4,0]} : axis==="in" ? {scale:[1,0.78,1]} : {x:[0,5,0]}
  return <div style={{display:"flex",justifyContent:center?"center":"flex-start",marginBottom:"0.7rem"}}>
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

// Four hues that identify the option slots in a challenge, so A, B, C and D
// are told apart by colour and not only by a letter. They are deliberately
// NOT the palette's sage or the wrong-answer red: those two mean "correct"
// and "incorrect" everywhere in this app, and an option must not look like
// it is already telling you the answer before you have picked it.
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
// See _EXPLANATION_STANDARD.md. An `explanation` that is always ONE
// paragraph gives every explanation in the project the same shape however
// different its content. These four pieces are the vocabulary an explanation
// is built from instead; a call site picks the one or two that fit ITS idea,
// which is what keeps every explanation looking like itself rather than like
// a template.
//
//   ExFacts    a row of 2-4 parallel things being contrasted
//   ExSteps    an argument that has to be walked in order
//   ExFormula  the one expression the whole thing reduces to
//   ExNote     the aside, the trap, the "watch out"
export function ExSteps({dark,steps=[],accent}){
  const pal=P(dark)
  const col=accent||pal.sand
  // Numbered boxes make every argument look like an assembly manual, and the
  // number tells the reader nothing the order of the lines is not already
  // telling them. The steps hang off one accent rail, and the final line,
  // where the answer lands, carries the weight.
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

export // THE WARNING GLYPH USED TO STAND BESIDE THE TEXT, NOT ABOVE IT.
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
        letterSpacing:"0.12em",textTransform:"uppercase",color:TXT(col, dark),marginBottom:0}}>{label}</div>
    </div>
    <div className="kaus-prose" style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.62}}>{children}</div>
  </motion.div>
}

function HintButton({hint, dark, accent, onOpen}) {
  const pal = P(dark)
  const [shown, setShown] = useState(false)
  if(!hint) return null
  const col = accent || pal.sand
  return (
    <div style={{marginBottom:"0.9rem"}}>
      {!shown ? (
        <motion.button whileHover={{scale:1.05,y:-2}} whileTap={{scale:0.96}}
          animate={{boxShadow:[`0 0 0 0 ${col}00`,`0 0 0 7px ${col}22`,`0 0 0 0 ${col}00`]}}
          transition={{boxShadow:{duration:2.4,repeat:Infinity,ease:"easeInOut"}}}
          onClick={()=>{setShown(true);onOpen&&onOpen();playSound("discover")}}
          style={{display:"flex",alignItems:"center",gap:"0.55rem",
            background:dark?`${col}14`:`${col}0a`,cursor:"pointer",
            border:`1.5px solid ${col}`,borderRadius:12,
            padding:"0.6rem 1.2rem",
            fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",
            color:pal.ink,fontWeight:700,letterSpacing:"0.04em"}}>
          <motion.span animate={{rotate:[0,-14,12,-8,0]}}
            transition={{duration:1.6,repeat:Infinity,repeatDelay:1.6}}
            style={{fontSize:"1.2rem",display:"inline-block"}}>💡</motion.span>
          {tr(<><span>Need a hint?</span></>, <><span>Ti serve un suggerimento?</span></>)}
        </motion.button>
      ) : (
        <motion.div
          initial={{opacity:0,y:-8,scale:0.94}}
          animate={{opacity:1,y:0,scale:1}}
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
              padding:"0.65rem 1.15rem",
              display:"flex",alignItems:"center",gap:"0.6rem"}}>
              <motion.span initial={{scale:0,rotate:-30}} animate={{scale:1,rotate:0}}
                transition={{type:"spring",stiffness:420,damping:14,delay:0.08}}
                style={{fontSize:"1.2rem",display:"inline-block"}}>💡</motion.span>
              {tr(<><span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
                color:"#fff",fontWeight:800,textTransform:"uppercase",
                letterSpacing:"0.11em"}}>Hint</span></>, <><span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
                color:"#fff",fontWeight:800,textTransform:"uppercase",
                letterSpacing:"0.11em"}}>Suggerimento</span></>)}
            </div>
            {/* The hint payload is the reward for asking, so it is not set
                small. The body is 1.25rem, string hints arrive one sentence
                at a time with a stagger, and any <strong> an author wrote
                into a hint picks up the same monospace face and coloured
                underline the explanation panel gives its values, so a
                formula inside a hint reads as a formula. An array of JSX
                parts is also accepted, for hints that want both. */}
            <div className="hint-body kaus-cardx" style={{background:dark?`${col}1c`:`${col}0d`,
              padding:"1.15rem 1.3rem",
              borderRight: `1.5px solid ${col}`, borderBottom: `1.5px solid ${col}`, borderLeft: `1.5px solid ${col}`,borderTop:"none"}}>
              <style>{`.hint-body strong { font-family:'DM Mono',monospace; font-weight:800; color:color-mix(in srgb, currentColor 26%, var(--emph, #2d5a4e)); }`}</style>
              {/* Pi hands the hint over, and a two-sentence hint is split
                  into beats, so it reads as two moves you can make. Pi is
                  silent here on purpose: the text beside the portrait IS the
                  delivery, and a second voice over the challenge coach would
                  be two Pis at once. */}
              {/* The beats carry no numerals. A 0.72rem digit inside a 22px
                  filled disc is too small to read comfortably and too heavy
                  to ignore, so it does the worst of both: it pulls the eye
                  off the sentence without being legible itself. It also
                  carries no information, since two or three sentences read
                  top to bottom are already in order.

                  In their place, a thread: a hairline rail with a dot on
                  each beat, the same sequence expressed by position instead
                  of by notation. The last dot wears a soft ring, so the
                  payoff line is marked as the landing point without a word.
                  Each marker sits in a cell exactly one line-height tall and
                  centres inside it, so it lands on the first line at any
                  type size instead of being nudged there by a hand-tuned
                  margin. */}
              {(() => {
                const parts = (Array.isArray(hint)
                  ? hint
                  : typeof hint === "string"
                  ? hint.replace(/([.!?])\s+/g,"$1\u0000").split("\u0000").filter(Boolean)
                  : [hint])
                const many = parts.length > 1
                const LINE = "2.07rem"   // 1.23rem type at 1.68 line-height
                return (
                  <div style={{display:"flex",gap:"0.95rem",alignItems:"flex-start"}}>
                    <motion.div initial={{opacity:0,scale:0.8,x:-8}} animate={{opacity:1,scale:1,x:0}}
                      transition={{type:"spring",stiffness:320,damping:20,delay:0.1}}
                      style={{flexShrink:0,marginTop:"-0.3rem"}}>
                      <Coach mood="thinking" size={36} showBubble={false} autoSpeak={false} dark={dark}/>
                    </motion.div>
                    <div style={{flex:1,minWidth:0,position:"relative"}}>
                      {many && (
                        <motion.span aria-hidden="true"
                          initial={{scaleY:0}} animate={{scaleY:1}}
                          transition={{duration:0.5,delay:0.22,ease:"easeOut"}}
                          style={{position:"absolute",left:5,width:2,borderRadius:2,
                            top:`calc(${LINE} / 2)`,bottom:`calc(${LINE} / 2)`,
                            background:col,opacity:0.3,transformOrigin:"top"}}/>
                      )}
                      {parts.map((part,i)=>{
                        const lastOne = i === parts.length - 1
                        return (
                          <motion.div key={i}
                            initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}
                            transition={{delay:0.24+i*0.24,type:"spring",stiffness:300,damping:24}}
                            style={{display:"flex",gap:"0.8rem",alignItems:"flex-start",
                              marginTop:i?"0.9rem":0}}>
                            {many && (
                              <span aria-hidden="true" style={{flexShrink:0,width:12,height:LINE,
                                display:"flex",alignItems:"center",justifyContent:"center"}}>
                                <span style={{width:lastOne?11:9,height:lastOne?11:9,borderRadius:"50%",
                                  background:col,display:"block",
                                  boxShadow:lastOne?`0 0 0 3.5px ${col}2e`:"none"}}/>
                              </span>
                            )}
                            <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
                              color:pal.ink,lineHeight:1.68,display:"block",flex:1,minWidth:0}}>{part}</span>
                          </motion.div>
                        )
                      })}
                    </div>
                  </div>
                )
              })()}
            </div>
          </div>
        </motion.div>
      )}
    </div>
  )
}
// The banner itself, in one place. Inlined identically into MCQ and NumQ, a
// fixed 🎯 and the fixed word CHALLENGE over a fixed gradient rule, it was
// the sameness this system exists to break. The flavour drives all three of
// the icon, the wording and the rule style, so a trap and a last-one-on-this
// are told apart before a word is read. The topic pill keeps this module's
// own colours.
function ChallengeHead({ dark, accent, topic, flavour="work" }) {
  const pal = P(dark)
  const col = accent || pal.sand
  const FLAV = tr(CHALLENGE_FLAVOURS, CHALLENGE_FLAVOURS_IT)[flavour] || tr(CHALLENGE_FLAVOURS, CHALLENGE_FLAVOURS_IT).work
  return (
    <>
      <div style={{position:"relative",display:"flex",alignItems:"center",justifyContent:"space-between",
        flexWrap:"wrap",gap:"0.5rem",marginBottom:"0.7rem"}}>
        <div style={{display:"flex",alignItems:"center",gap:"0.55rem"}}>
          <span aria-hidden="true" style={{fontSize:"1.12rem",display:"inline-block",
            lineHeight:1,opacity:0.85}}>{FLAV.icon}</span>
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:800,
            letterSpacing:"0.1em",textTransform:"uppercase",color:TXT(col, dark)}}>{FLAV.label}</span>
        </div>
        {topic && (
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,
            letterSpacing:"0.06em",textTransform:"uppercase",color:TXT(col, dark),
            background:"transparent",border:`1px solid ${col}55`,
            padding:"0.18rem 0.55rem",borderRadius:20}}>{topic}</span>
        )}
      </div>
      {FLAV.rule === "solid"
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

// A line whose whole content is that the options are options earns none of
// the reader's attention however well it is drawn, so no such line is
// rendered. What the arena keeps is what pays for itself: the hand-over
// above it, because it is about the lesson just left; the hint, because the
// reader asks for it; and `coachTip`, Pi's read of the question, which the
// question card renders under the ask.

// A tiny "Quick check" label does not tell a reader that the slide has
// shifted from reading to being tested. A CHALLENGE banner (icon, word and
// gradient underline) does, with the per-call label demoted to a small
// filled pill beside it and the hand-over line opening above the first pick.
//
// `correctMsgRef`/`wrongMsgRef` are OPTIONAL shared refs. Created fresh
// inside each instance they only ever stop ONE question repeating itself; a
// slide mounting two questions answerable back to back can pass one shared
// pair, so siblings draw from the same memory of what was just said.
// Single-question slides pass nothing and keep private refs.
// ── The slide verdict ────────────────────────────────────────────────────────
// A slide that ends exactly the same way whether it was walked straight
// through or fought for twenty minutes is dead and static. Every question on
// a slide reports how it went, first try or not, hint opened or not, and Pi
// reads that back at the foot of the slide.
//
// It is deliberately NOT a score. The slide you had to come back to gets the
// better sentence, because it is the one that actually taught you something.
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
function MCQ(props){
  const tally = useSlideTally(props.slide)
  const outer = props.onAnswer
  return <MCQInner {...props} onHintOpen={tally.onHint}
    onAnswer={(ok)=>{ tally.mark(ok); outer && outer(ok) }}/>
}
function MCQInner({given, onHintOpen, q,options,correct,explanation,takeaway,hint,dark,onAnswer,topic=tr("Check the idea", "Controlla l'idea"),accent,coachTip,
  wrongNotes,
  flavour,bridge,
  correctMsgRef:sharedCorrectRef,wrongMsgRef:sharedWrongRef}){
  const pal=P(dark)
  const [sel,setSel]=useState(null)
  const [shuffled]=useState(()=>{const idx=options.map((_,i)=>i);for(let i=idx.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[idx[i],idx[j]]=[idx[j],idx[i]]};return idx})
  const newCorrect=shuffled.indexOf(correct)
  const ok=sel===newCorrect
  const col=accent||pal.sand
  // Pi's reaction is computed once per pick and reused as both the visible
  // feedback header and the message handed to the embedded Coach below, so
  // whatever that attempts to say out loud always matches what is already on
  // screen. The visible text never depends on speech.
  const [reaction,setReaction]=useState("")
  const localCorrectRef=useRef(-1)
  const localWrongRef=useRef(-1)
  const correctMsgRef=sharedCorrectRef||localCorrectRef
  const wrongMsgRef=sharedWrongRef||localWrongRef
  // A call site hands Pi a real `coachTip`: the rule that applies, the trap,
  // what to look at first. There is no fallback pool to roll when no tip is
  // given, and no gate holding the read back until the bridge has finished
  // speaking, because the read is written rather than spoken and so has
  // nothing to collide with.
  //
  // The challenge is a self-contained arena: its own bordered, tinted panel
  // with a corner glow, the question in a card of its own at 1.55rem, and
  // the options in a responsive grid with one hue per letter, dealt in one
  // at a time. See _EXPLANATION_STANDARD.md.
  return (
    <div className="kaus-challenge" style={{position:"relative",overflow:"hidden",borderRadius:20,
      border:`2px solid ${col}4d`,padding:"1.25rem clamp(0.8rem, 3.6vw, 1.35rem) 1.35rem",marginTop:"1.2rem",
      background:dark?`linear-gradient(150deg, ${col}16, rgba(0,0,0,0.18) 62%)`
        :`linear-gradient(150deg, ${col}0f, rgba(255,255,255,0.7) 62%)`,
      boxShadow:dark?`0 10px 34px ${col}22`:`0 10px 30px ${col}1a`}}>
      <div aria-hidden="true" style={{position:"absolute",top:-70,right:-60,width:200,height:200,
        borderRadius:"50%",background:col,opacity:dark?0.14:0.09,filter:"blur(60px)",pointerEvents:"none"}}/>
      {/* The hand-over first, then the banner that says what kind of moment
          this is. */}
      <ChallengeHead dark={dark} accent={col} topic={topic} flavour={flavour}/>
      {/* Pi's read of the question sits BELOW the question and inside the
          card, in a block of its own: a line about how to look at a question
          means nothing to somebody who has not reached it. It is written
          rather than spoken, so it is not a second voice. */}
      <div className="kaus-cardx" style={{position:"relative",borderRadius:16,padding:"0.95rem 1.1rem",
        border:`1.5px solid ${col}45`,background:dark?"rgba(0,0,0,0.22)":"rgba(255,255,255,0.72)",
        marginBottom:"1rem"}}>
        <AskBlock lead={(sel!==null)?null:(bridge)} node={q} given={given} col={col} dark={dark}/>
        {/* Pi's read of the question, under the ask. Without this render the
            `coachTip` destructured above is written and never seen. */}
        <CoachRead tip={coachTip} answered={sel!==null} dark={dark} col={col} id="seq-mcq"/>
      </div>
      {hint&&<div style={{position:"relative"}}><HintButton hint={hint} dark={dark} accent={col} onOpen={onHintOpen}/></div>}
      <div style={{position:"relative",display:"flex",alignItems:"center",gap:"0.5rem",marginBottom:"0.55rem"}}>
        <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
          letterSpacing:"0.14em",textTransform:"uppercase",color:pal.ink2}}>
          {sel===null?tr(`Pick one of ${options.length}`, `Scegline una su ${options.length}`):ok?tr("Solved", "Risolta"):tr("Try another", "Provane un'altra")}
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
          const isCorrectPick=isSelected&&ok
          const isWrongPick=isSelected&&!ok
          const dimmed=ok&&!isSelected   // Dim only once the question is solved. Fading the alternatives after a wrong pick makes them look disabled exactly when the reader should be trying another one.
          let bg=dark?"rgba(255,255,255,0.03)":"#fff", brd=`${hue}55`, txt=pal.ink, fw=600, sh="none"
          if(isCorrectPick){ bg=dark?"rgba(45,90,78,0.24)":"rgba(45,90,78,0.1)"; brd=pal.sage; txt=pal.sage; fw=800; sh="0 6px 20px rgba(45,90,78,0.28)" }
          if(isWrongPick){ bg=dark?"rgba(163,45,45,0.22)":"rgba(163,45,45,0.11)"; brd="#A32D2D"; txt="#A32D2D"; sh="0 6px 20px rgba(163,45,45,0.22)" }
          return (
            <motion.button key={i}
              initial={{opacity:0,y:14,scale:0.97}}
              animate={isWrongPick?{opacity:1,y:0,scale:1,x:[0,-7,7,-5,5,0]}:{opacity:dimmed?0.55:1,y:0,scale:1,x:0}}
              transition={isWrongPick?{x:{duration:0.42}}:{delay:0.06+i*0.07,type:"spring",stiffness:290,damping:22}}
              whileHover={!ok?{y:-3,scale:1.02,boxShadow:`0 10px 24px ${hue}3d`}:{}}
              whileTap={!ok?{scale:0.975}:{}}
              onClick={()=>{
                if(ok)return
                setSel(i)
                if(i===newCorrect){playSound("discover");setReaction(randomVariant(tr(CORRECT_LINES, CORRECT_LINES_IT),correctMsgRef));onAnswer(true)}
                else{playSound("wrong");setReaction(randomVariant(tr(MCQ_WRONG_LINES, MCQ_WRONG_LINES_IT),wrongMsgRef));onAnswer(false)}
              }}
              style={{padding:"0.95rem clamp(0.62rem, 2.9vw, 1.05rem)",borderRadius:16,border:`2px solid ${brd}`,textAlign:"left",
                fontSize:"1.3rem",lineHeight:1.4,cursor:ok?"default":"pointer",background:bg,color:TXT(txt, dark),fontWeight:fw,
                display:"flex",alignItems:"center",gap:"0.8rem",width:"100%",fontFamily:"inherit",
                boxShadow:sh}}>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",width:"clamp(30px, 8.4vw, 36px)",height:"clamp(30px, 8.4vw, 36px)",flexShrink:0,
                fontWeight:800,display:"flex",alignItems:"center",justifyContent:"center",borderRadius:12,
                background:isCorrectPick?pal.sageF:isWrongPick?"#A32D2D":`${hue}1f`,
                border:`1.5px solid ${isCorrectPick?pal.sage:isWrongPick?"#A32D2D":`${hue}80`}`,
                color:TXT((isCorrectPick||isWrongPick)?"#fff":hueT, dark)}}>
                {isCorrectPick?"✓":isWrongPick?"✗":String.fromCharCode(65+i)}
              </span>
              <span style={{minWidth:0}}>{opt}</span>
            </motion.button>
          )
        })}
      </div>
      {sel!==null&&(
        <motion.div initial={{opacity:0,y:ok?-4:4}} animate={{opacity:1,y:0}}
          transition={{type:ok?"spring":"tween",stiffness:350,duration:0.35}}
          className="kaus-ansx kaus-cardx" style={{position:"relative",marginTop:"1rem",padding:"1.05rem 1.2rem",borderRadius:12,
            background:ok?(dark?"rgba(45,90,78,0.15)":"rgba(45,90,78,0.11)"):(dark?"rgba(163,45,45,0.15)":"rgba(163,45,45,0.11)"),
            border:`2px solid ${ok?"#2D5A4E":"#A32D2D"}`,
            boxShadow:ok?"0 6px 22px rgba(45,90,78,0.18)":"0 6px 22px rgba(163,45,45,0.15)"}}>
          <div style={{marginBottom:"0.7rem"}}>
            <Coach mood={ok?"correct":"wrong"} message={reaction||(ok?tr("That’s the one.", "È quella."):tr("Not quite", "Non proprio"))} size={36} showBubble={true} autoSpeak dark={dark}/>
          </div>
          {/* ONE NOTE PER WRONG ANSWER, NOT ONE SENTENCE FOR ALL OF THEM.
              Every wrong pick in this chapter used to be answered with
              "Give it another look. You can pick again.", which is the
              same thing said to a reader who was one step out and to a
              reader who misread the question. Complex carries eleven
              per-option notes and Limits nine, and they are the difference
              between a question that teaches and a question that scores.
              A wrong option is a belief; the note names the belief, says
              what it is actually the answer to, and sends the reader back
              with something to change. Where a note has not been written
              yet the old line still stands in. */}
          {ok?<ExplainPanel dark={dark} takeaway={takeaway}>{explanation}</ExplainPanel>:(
            <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.75}}>
              {/* `sel` is the position ON SCREEN and the options are dealt,
                  so it has to go back through `shuffled` before it can index
                  an array written in source order. Measured on the first
                  question of the chapter: clicking "The 6th" returned its own
                  note when the deal happened to leave it at index 1, and the
                  note belonging to "The 8th" or to "The 9th" the rest of the
                  time. */}
              {(wrongNotes && sel!==null && wrongNotes[shuffled[sel]])
                || tr("Give it another look. You can pick again.", "Guardala ancora. Puoi scegliere di nuovo.")}
            </div>
          )}
        </motion.div>
      )}
    </div>
  )
}

// An explanation that is small, run together and unhighlighted hides where
// the calculation stops and the prose starts. A labeled header separates the
// coach's reaction from the working, and the scoped rule below gives every
// <strong> already written into these explanations a monospace face and a
// coloured underline in ITS OWN inline colour, so computed values stand out
// of the prose with no content rewriting. A grey pill around a value cuts
// the sentence into pieces and says only "this is a number"; an underline
// leaves the value inside the sentence that gives it meaning.
//
// An explanation wants three visually distinct zones: the computed values,
// the reasoning, and the one generalisable line. `takeaway` is the third,
// and it LEADS, at heading size, so the reader gets the point before the
// working that justifies it. It is optional, so a call site without one
// still renders. The body is 1.3rem, because it is a block the reader has
// earned by answering.
function ExplainPanel({dark, children, takeaway}) {
  const pal = P(dark)
  return (
    <div className="mcq-explain" style={{display:"flex",flexDirection:"column",gap:"0.9rem"}}>
      <style>{`.mcq-explain strong { font-family:'DM Mono',monospace; font-weight:800; color:color-mix(in srgb, currentColor 26%, var(--emph, #2d5a4e)); }`}</style>
      {takeaway&&(
        <motion.div initial={{opacity:0,y:10}} animate={{opacity:1,y:0}}
          transition={{delay:0.3,duration:0.4,ease:"easeOut"}}
          style={{borderRadius:16,overflow:"hidden",
            border:`2px solid ${pal.sand}`,
            background:dark?`${pal.sand}1e`:`${pal.sand}10`,
            boxShadow:dark?`0 10px 30px ${pal.sand}26`:`0 8px 24px ${pal.sand}1f`}}>
          {/* THE SAME BLOCK AS THE OTHER TWENTY ONE CHAPTERS. It was a quiet
              card with a small "The point" label, which read as a footnote to
              the slide rather than its conclusion. */}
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
      <div>
        <div style={{display:"flex",alignItems:"center",gap:"0.4rem",marginBottom:"0.55rem"}}>
          {tr(<><span style={{fontSize:"1.12rem"}}>📐</span>
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
            letterSpacing:"0.12em",textTransform:"uppercase",color:pal.sageT}}>How it follows</span></>, <><span style={{fontSize:"1.12rem"}}>📐</span><span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
            letterSpacing:"0.12em",textTransform:"uppercase",color:pal.sageT}}>Come ne segue</span></>)}
        </div>
        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75}}>
          {children}
        </div>
      </div>
    </div>
  )
}

// Two shapes that turn out to be one. A slide's load-bearing idea gets a
// hero card plus a line on WHEN you reach for it, and a playground says what
// it lets you change, what to watch and what it proves. Same shape, so one
// component backs both.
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
      <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
        lineHeight:1.65}}>{reach}</span>
    </div></>}
  </motion.div>
}

// The compact form: three chips under a playground saying what you change,
// what to watch, and what it proves. The third is what stops a control being
// a toy, so it carries the accent colour and heavier weight.

// Every question goes through here, so the slide it sits on knows how it
// went. The card itself is untouched: this only watches.
function NumQ(props){
  const tally = useSlideTally(props.slide)
  const outer = props.onAnswer
  return <NumQInner {...props} onHintOpen={tally.onHint}
    onAnswer={(ok)=>{ tally.mark(ok); outer && outer(ok) }}/>
}
function NumQInner({given, onHintOpen, q,answer,explanation,takeaway,hint,dark,onAnswer,topic=tr("Put it to work", "Mettila al lavoro"),accent,coachTip,wrongValues,
  flavour,bridge,
  correctMsgRef:sharedCorrectRef,wrongMsgRef:sharedWrongRef}){
  const pal=P(dark)
  const [val,setVal]=useState("")
  const [res,setRes]=useState(null)
  const col=accent||pal.sand
  // Same reaction pattern as MCQ: a warm, encouraging line picked once per
  // check, shown as the feedback header AND handed to a small live Coach
  // embed, so the reaction is guaranteed visible without depending on the
  // corner overlay or on speech succeeding.
  const [reaction,setReaction]=useState("")
  const localCorrectRef=useRef(-1)
  const localWrongRef=useRef(-1)
  const correctMsgRef=sharedCorrectRef||localCorrectRef
  const wrongMsgRef=sharedWrongRef||localWrongRef
  // Same as MCQ: there is no generic fallback pool, and no gate holding a
  // second spoken line back, because there is no second spoken line.
  function react(isRight){ setReaction(isRight?randomVariant(tr(CORRECT_LINES, CORRECT_LINES_IT),correctMsgRef):randomVariant(tr(MCQ_WRONG_LINES, MCQ_WRONG_LINES_IT),wrongMsgRef)) }
  // THE NUMBER THEY TYPED IS THE DIAGNOSIS. A typed answer carries more
  // information than a pick does: a reader who writes 21 added three terms
  // and a reader who writes 48 used the wrong last term, and the page knew
  // both and said "Give it another look" to each. `wrongValues` maps the
  // answers people actually give to what that answer is the answer TO.
  const [note,setNote]=useState(null)
  async function check(){if(!val.trim())return;try{const ok2=checkNumeric(val,answer);setRes(ok2);react(ok2);
    if(!ok2 && wrongValues){
      const n=parseFloat(String(val).replace(/[^0-9.\-]/g,""))
      const hit=Object.keys(wrongValues).find(k=>Math.abs(parseFloat(k)-n)<1e-9)
      setNote(hit?wrongValues[hit]:null)
    } else setNote(null)
    onAnswer?.(ok2)}catch{setRes(false);react(false);setNote(null)}}
  // The typed-answer twin of MCQ's arena: the same bordered, tinted panel
  // with a corner glow, the same question card, and a rail that reads "Type
  // your answer", then "Try again", then "Solved".
  return (
    <div className="kaus-challenge" style={{position:"relative",overflow:"hidden",borderRadius:20,
      border:`2px solid ${col}4d`,padding:"1.25rem clamp(0.8rem, 3.6vw, 1.35rem) 1.35rem",marginTop:"1.2rem",
      background:dark?`linear-gradient(150deg, ${col}16, rgba(0,0,0,0.18) 62%)`
        :`linear-gradient(150deg, ${col}0f, rgba(255,255,255,0.7) 62%)`,
      boxShadow:dark?`0 10px 34px ${col}22`:`0 10px 30px ${col}1a`}}>
      <div aria-hidden="true" style={{position:"absolute",top:-70,right:-60,width:200,height:200,
        borderRadius:"50%",background:col,opacity:dark?0.14:0.09,filter:"blur(60px)",pointerEvents:"none"}}/>
      {/* The hand-over first, then the banner that says what kind of moment
          this is. */}
      <ChallengeHead dark={dark} accent={col} topic={topic} flavour={flavour}/>
      {/* Pi's read stays BELOW the question and inside the card, in a block
          of its own, written rather than spoken. */}
      <div className="kaus-cardx" style={{position:"relative",borderRadius:16,padding:"0.95rem 1.1rem",
        border:`1.5px solid ${col}45`,background:dark?"rgba(0,0,0,0.22)":"rgba(255,255,255,0.72)",
        marginBottom:"1rem"}}>
        <AskBlock lead={(res!==null)?null:(bridge)} node={q} given={given} col={col} dark={dark}/>
        {/* Pi's read of the question, under the ask. Without this render the
            `coachTip` destructured above is written and never seen. */}
        <CoachRead tip={coachTip} answered={res!==null} dark={dark} col={col} id="seq-numq"/>
      </div>
      {hint&&<div style={{position:"relative"}}><HintButton hint={hint} dark={dark} accent={col} onOpen={onHintOpen}/></div>}
      <div style={{position:"relative",display:"flex",alignItems:"center",gap:"0.5rem",marginBottom:"0.55rem"}}>
        <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
          letterSpacing:"0.14em",textTransform:"uppercase",color:pal.ink2}}>
          {res===null?tr("Type your answer", "Scrivi la tua risposta"):res?tr("Solved", "Risolta"):tr("Try again", "Riprova")}
        </span>
        <span style={{flex:1,height:1,background:pal.bdr}}/>
      </div>
      <div style={{position:"relative",display:"flex",gap:"0.6rem",flexWrap:"wrap"}}>
        <input value={val} aria-label={tr("Type your answer", "Scrivi la tua risposta")} onChange={e=>{setVal(e.target.value);setRes(null)}} onKeyDown={e=>e.key==="Enter"&&check()}  placeholder={tr("Type your answer", "Scrivi la tua risposta")}
          style={{flex:"1 1 230px",minWidth:0,padding:"0.8rem 1.1rem",borderRadius:12,
            border:`2px solid ${res===true?"#2D5A4E":res===false?"#A32D2D":pal.bdr}`,
            background:pal.card,color:pal.ink,fontSize:"1.12rem",fontFamily:"'DM Mono',monospace",outline:"none"}}/>
        <motion.button whileHover={{scale:1.04,boxShadow:`0 6px 18px ${col}33`}} whileTap={{scale:0.97}} onClick={check}
          style={{background:pal.warmF,border:"none",borderRadius:12,padding:"0.8rem 1.5rem",
            color:"#fff",fontSize:"1.12rem",fontWeight:700,cursor:"pointer"}}>{tr(<>Check</>, <>Controlla</>)}</motion.button>
      </div>
      <AnimatePresence>
        {res!==null&&(
          <motion.div initial={{opacity:0,y:5}} animate={{opacity:1,y:0}}
            className="kaus-ansx kaus-cardx" style={{position:"relative",marginTop:"1rem",padding:"1.05rem 1.2rem",borderRadius:12,
              background:res?(dark?"rgba(45,90,78,0.15)":"rgba(45,90,78,0.11)"):(dark?"rgba(163,45,45,0.15)":"rgba(163,45,45,0.11)"),
              border:`2px solid ${res?"#2D5A4E":"#A32D2D"}`,
              boxShadow:res?"0 6px 22px rgba(45,90,78,0.18)":"0 6px 22px rgba(163,45,45,0.15)"}}>
            <div style={{marginBottom:"0.7rem"}}>
              <Coach mood={res?"correct":"wrong"} message={reaction||(res?tr("That’s the one.", "È quella."):tr("Not quite", "Non proprio"))} size={36} showBubble={true} autoSpeak dark={dark}/>
            </div>
            {res?<ExplainPanel dark={dark} takeaway={takeaway}>{explanation}</ExplainPanel>:(
              <div style={{fontSize:"1.2rem",lineHeight:1.75,color:pal.ink}}>
                {note || tr("Give it another look. You can try again.", "Guardala ancora. Puoi riprovare.")}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

// ── S0: the module-level concept hook, built as a staircase reveal. The
// steps climb into view one at a time, exactly the way a sequence itself is
// built, each term standing on the one before it. The real-world examples
// are tied to individual steps (rabbits, interest, audio samples all
// literally ARE step-by-step builds), the core notation rides along the
// risers, and what is ahead continues the staircase metaphor as a short
// ascending list rather than a card row.
//
// The split between SVG and HTML is by medium. A 500-unit viewBox stretched
// to fit the slide card is about 257 CSS px wide on a phone (720 max width,
// minus the card's 2.4rem padding either side, minus the plate's own
// 0.8rem), so every unit is about half a pixel and a two-line caption set at
// 12 units lands at roughly 6 px on the device this opening screen is mostly
// read on. Setting such captions larger inside the same box is not
// available: at 76 units of tread each, two lines of readable type collide
// with the term labels and with each other. So the SVG keeps only what is
// genuinely a drawing, the treads, the term labels riding on them, the
// continuation off the top and the one arrow that says a term is built from
// its predecessor, inside a viewBox shrunk to exactly that content, and
// every sentence is HTML below, where it wraps, scales with the reader's own
// type size and cannot be clipped. The tie between a tread and its example
// is carried by a numbered badge hanging under the tread rather than by a
// caption sitting on it, which is the one kind of pointing that survives the
// chips wrapping to one column on a phone. The sixth tread is the
// continuation label trailing off toward aₙ: five treads at 35 units give
// each term label room to be set at 16, and the staircase still reads as a
// run that does not stop.
// ── TermRace ─────────────────────────────────────────────────────────────────
// THE SLIDE MADE A CLAIM AND LEFT THE READER TO IMAGINE IT.
// "The difference between climbing 499 steps and stepping straight onto the
// 500th" is the best sentence on this slide and it was the one thing nobody
// could see happen. Measured against the other chapters, this opening talked
// for 265 words before the reader could touch anything, which on a slide
// about the difference between walking and arriving is the wrong way round.
// Ask for a term and watch the two descriptions fetch it: one of them walks.
function TermRace({dark, pal, TXT}) {
  const [want, setWant] = useState(null)
  const [walk, setWalk] = useState(1)
  const term = (n) => 3 + 4 * (n - 1)
  useEffect(() => {
    if (want == null || walk >= want) return
    // About a second and a quarter whatever the target, so the SHAPE of the
    // difference is what is felt and not the wait: term 5 is a stroll and
    // term 500 is a blur, which is exactly the point being made.
    const stride = Math.max(1, Math.ceil((want - 1) / 38))
    const t = setTimeout(() => setWalk(w => Math.min(want, w + stride)), 32)
    return () => clearTimeout(t)
  }, [want, walk])
  const go = (n) => { setWant(n); setWalk(1) }
  const done = want != null && walk >= want
  return (
    <div style={{marginTop:"0.9rem",borderTop:`1px dashed ${pal.bdr}`,paddingTop:"0.9rem"}}>
      <div style={{display:"flex",flexWrap:"wrap",alignItems:"center",gap:"0.5rem",
        marginBottom:"0.75rem"}}>
        {tr(<><span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
          letterSpacing:"0.08em",textTransform:"uppercase",color:pal.ink2}}>
          ask both of them for
        </span></>, <><span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
          letterSpacing:"0.08em",textTransform:"uppercase",color:pal.ink2}}>chiedi a entrambe il</span></>)}
        {[5, 50, 500].map(n => (
          <button key={n} type="button" onClick={() => go(n)}
            style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
              borderRadius:999,padding:"0.5rem 0.95rem",minHeight:44,cursor:"pointer",
              color: want===n ? "#fff" : pal.ink,
              background: want===n ? TXT(pal.warm, dark) : "transparent",
              border:`1.5px solid ${want===n ? pal.warm : pal.bdr}`}}>{tr(<>
            term {n}</>, <>termine {n}</>)}
          </button>
        ))}
      </div>

      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(215px,100%),1fr))",
        gap:"0.5rem"}}>
        <div style={{borderRadius:12,padding:"0.7rem 0.85rem",border:`2px solid ${pal.sage}`,
          background: dark ? `${pal.sage}14` : `${pal.sage}09`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
            letterSpacing:"0.08em",textTransform:"uppercase",color:TXT(pal.sage, dark)}}>{tr(<>
            Recursive
          </>, <>Ricorsiva</>)}</div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:800,
            color:TXT(pal.sage, dark),margin:"0.2rem 0 0.15rem",minHeight:"1.5em"}}>
            {want == null ? tr("waiting", "in attesa") : `a${walk} = ${term(walk)}`}
          </div>
          <div style={{fontSize:"1.12rem",color:pal.ink,lineHeight:1.5,minHeight:"3em"}}>
            {want == null ? <>{tr(<>It can only start at the first step.</>, <>Può partire solo dal primo gradino.</>)}</>
              : done ? <>{tr(<>Arrived, after <b style={{color:TXT(pal.sage,dark)}}>{want - 1}</b> climbs.</>, <>Arrivata, dopo <b style={{color:TXT(pal.sage,dark)}}>{want - 1}</b> salite.</>)}</>
              : <>{tr(<>climbing: <b>{walk - 1}</b> steps so far</>, <>sta salendo: <b>{walk - 1}</b> gradini finora</>)}</>}
          </div>
        </div>

        <div style={{borderRadius:12,padding:"0.7rem 0.85rem",border:`2px solid ${pal.warm}`,
          background: dark ? `${pal.warm}14` : `${pal.warm}09`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
            letterSpacing:"0.08em",textTransform:"uppercase",color:TXT(pal.warm, dark)}}>{tr(<>
            Closed form
          </>, <>Forma chiusa</>)}</div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:800,
            color:TXT(pal.warm, dark),margin:"0.2rem 0 0.15rem",minHeight:"1.5em"}}>
            {want == null ? tr("waiting", "in attesa") : `a${want} = ${term(want)}`}
          </div>
          <div style={{fontSize:"1.12rem",color:pal.ink,lineHeight:1.5,minHeight:"3em"}}>
            {want == null ? <>{tr(<>It can start anywhere.</>, <>Può partire da qualunque punto.</>)}</>
              : <>{tr(<>There in one substitution: 3 + 4 &times; {want - 1}.</>, <>Lì con una sola sostituzione: 3 + 4 × {want - 1}.</>)}</>}
          </div>
        </div>
      </div>
    </div>
  )
}

// ── SLIDE 0 ─────────────────────────────────────────────────────────────
//
// WHAT THIS SLIDE USED TO DO, AND WHY IT IS NOT ENOUGH.
//
// The staircase, three chips naming rabbits, interest and audio in eight
// words each, one line calling a sequence an infinite list, and then
// straight into a card holding two more cards: recursive and closed form.
// Simone: "è carina la scala e l'esempio di sequenza, ma poi, invece di
// parlarmi di recursive sequence e closed form, mi vuoi portare dietro al
// ragionamento che sta dietro alle sequenze, cosa è realmente, anche con
// esempi reali, ma non quelle mini cards che manco si capiscono realmente
// ... soprattutto ti soffermi a far capire realmente di cosa stiamo
// parlando, che è la cosa più importante e il motivo per cui siamo lì".
//
// He is right. Three eight-word chips are three labels, not three examples:
// nobody comes away from "💰 Interest · each year's balance grows out of
// last year's" understanding anything they did not already know. And the
// two cards after them answer a question the reader has not got yet.
//
// So this slide now does ONE thing: it makes a sequence a real object. One
// example, walked step by step with the reader pressing each step, told in
// the plainest words there are, so that "each term is built from the one
// before it" is something they have watched happen to a number they care
// about. The second example gets a paragraph, not a chip. Recursive and
// closed form are not named here at all: they are the next slide's work,
// and this one ends on the question that makes anybody want them.
function Seq_S0({next, dark}) {
  const pal = P(dark)
  const arrowId = useId()
  const steps = [
    { x1:6,   x2:41,  y:96 },
    { x1:41,  x2:76,  y:81 },
    { x1:76,  x2:111, y:66 },
    { x1:111, x2:146, y:51 },
    { x1:146, x2:181, y:36 },
  ]
  const groundY = 112
  const stairPath = `M6,${groundY} L6,${steps[0].y} L${steps[0].x2},${steps[0].y} `
    + steps.slice(1).map(s=>`L${s.x1},${s.y} L${s.x2},${s.y} `).join("")
    + `L181,${groundY} Z`
  const mid = s => (s.x1+s.x2)/2

  // THE ONE EXAMPLE, WALKED. A real account with a real rate, and the
  // reader takes each year themselves. Five presses is enough to feel that
  // the step never changes and the numbers do.
  const [years, setYears] = useState(0)
  const bal = y => 1000 * Math.pow(1.05, y)
  const money = v => "€" + v.toLocaleString("en-GB", {minimumFractionDigits:2, maximumFractionDigits:2})

  return <>
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:tr("A step cannot exist until the one under it does. Everything in this chapter is that one fact, asked about different things.", "Un gradino non può esistere finché non esiste quello sotto. Tutto in questo capitolo è quel solo fatto, chiesto su cose diverse.") },
    ]}/>

    <motion.div initial={{opacity:0,y:-6}} animate={{opacity:1,y:0}}>
      <SlideEyebrow dark={dark} color={pal.warm}>{tr(<>Start here</>, <>Comincia da qui</>)}</SlideEyebrow>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.75rem,7.2vw,2.3rem)",fontWeight:800,letterSpacing:"-0.015em",
        color:pal.ink,lineHeight:1.25,marginBottom:"0.4rem"}}>{tr(<>
        What even is a sequence?
      </>, <>Ma che cos'è una successione?</>)}</div>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.5rem",fontWeight:700,
        color:pal.sandT,letterSpacing:"0.04em",marginBottom:"0.9rem"}}>
        a₁, a₂, a₃, … , aₙ, …
      </div>
    </motion.div>

    {/* The staircase, its steps revealing one at a time. The three lettered
        badges that used to hang under it are gone with the three chips they
        pointed at. */}
    <motion.div initial={{opacity:0}} animate={{opacity:1}} transition={{delay:0.15}}
      style={{background:pal.card,border:`1.5px solid ${pal.bdr}`,borderRadius:16,
        padding:"0.7rem 0.8rem 0.6rem",marginBottom:"0.9rem",
        boxShadow:dark?"0 2px 16px rgba(0,0,0,0.3)":"0 2px 16px rgba(0,0,0,0.06)"}}>
      <svg viewBox="0 0 220 130" width="100%" role="img"
        aria-label={tr("A staircase of five treads rising left to right, labelled a1 to a5, with a dashed line continuing off the top right towards a-sub-n.", "Una scala di cinque gradini che sale da sinistra a destra, con le etichette da a1 ad a5, e una linea tratteggiata che prosegue in alto a destra verso a con indice n.")}
        style={{display:"block",maxWidth:400,margin:"0 auto"}}>
        <path d={stairPath} fill={dark?"#221d17":"#f2ede4"} stroke={pal.bdr} strokeWidth="1.2"/>

        {steps.map((s,i)=>(
          <motion.g key={i} initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}
            transition={{delay:0.35+i*0.18,type:"spring",stiffness:280,damping:20}}>
            <text x={mid(s)} y={s.y-4} textAnchor="middle" fontFamily="'Fraunces',serif"
              fontSize="16" fontWeight="700" fill={TXT(pal.warm, dark)}>a<tspan fontSize="12" dy="3">{i+1}</tspan></text>
          </motion.g>
        ))}

        <motion.g initial={{opacity:0}} animate={{opacity:1}} transition={{delay:1.35}}>
          <path d={`M181,${steps[4].y} L201,22`} stroke={pal.sand} strokeWidth="1.2" strokeDasharray="3,3" fill="none"/>
          <text x="216" y="14" textAnchor="end" fontFamily="'Fraunces',serif" fontSize="15" fontWeight="700" fill={TXT(pal.sand, dark)}>… a<tspan fontSize="11" dy="3">n</tspan></text>
        </motion.g>

        <motion.g initial={{opacity:0}} animate={{opacity:1}} transition={{delay:1.5}}>
          <path d={`M${mid(steps[0])+2},${steps[0].y-24} Q${(mid(steps[0])+mid(steps[1]))/2},${steps[0].y-44} ${mid(steps[1])-3},${steps[1].y-26}`}
            fill="none" stroke={pal.sage} strokeWidth="1.4" strokeDasharray="2,3" markerEnd={`url(#${arrowId})`}/>
        </motion.g>

        <defs>
          <marker id={arrowId} markerUnits="userSpaceOnUse" markerWidth="7" markerHeight="7" refX="5.5" refY="3.5" orient="auto">
            <path d="M0,0 L7,3.5 L0,7 Z" fill={pal.sage}/>
          </marker>
        </defs>
      </svg>
      <div style={{textAlign:"center",fontSize:"1.12rem",color:pal.ink,lineHeight:1.5,
        marginTop:"0.35rem"}}>
        {tr(<><span style={{color:pal.sageT,fontWeight:800}}>↝</span>{" "}
        every term is <b style={{color:pal.sageT}}>built from the one before it</b></>, <><span style={{color:pal.sageT,fontWeight:800}}>↝</span> ogni termine è <b style={{color:pal.sageT}}>costruito da quello prima</b></>)}
      </div>
    </motion.div>

    {/* THE EXPLANATION, IN PLAIN WORDS, BEFORE ANY NOTATION. Two short
        paragraphs that say what the thing IS and, more importantly, what
        makes it different from a pile of numbers. */}
    <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",color:pal.ink,
      lineHeight:1.78,marginBottom:"0.8rem"}}>{tr(<>
      Numbers in a row, in an order that means something.
    </>, <>Numeri in fila, in un ordine che significa qualcosa.</>)}</div>
    <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
      lineHeight:1.85,marginBottom:"0.8rem"}}>{tr(<>
      That second half is the whole of it. A shopping list is numbers in a row and shuffling it
      costs you nothing. A sequence cannot be shuffled, because each number is standing where it
      is <b style={{color:pal.sageT}}>for a reason</b>: it came out of the one before it. Move
      them around and you have not reordered a list, you have broken the thing that made it.
    </>, <>Quella seconda metà è tutto. Una lista della spesa è fatta di numeri in fila e mescolarla non ti costa niente. Una successione non si può mescolare, perché ogni numero sta dove sta <b style={{color:pal.sageT}}>per un motivo</b>: è venuto fuori da quello prima. Spostali e non hai riordinato una lista, hai rotto la cosa che la faceva esistere.</>)}</div>
    <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
      lineHeight:1.85,marginBottom:"1.1rem"}}>{tr(<>
      That is why the staircase above is the right picture and a row of dots is not. You cannot
      stand on the fourth step without the third being there, and the third is only there because
      the second was.
    </>, <>Ecco perché la scala qui sopra è il disegno giusto e una fila di punti no. Non puoi stare sul quarto gradino se non c'è il terzo, e il terzo c'è solo perché c'era il secondo.</>)}</div>

    {/* THE REAL EXAMPLE, WALKED BY THE READER. Not a chip saying "each
        year's balance grows out of last year's": a specific account, a
        specific rate, and the reader taking the years one at a time. */}
    <div className="kaus-cardx" style={{borderRadius:16,padding:"1.05rem 1.1rem",marginBottom:"0.9rem",
      border:`2px solid ${pal.sage}`,background:dark?`${pal.sage}12`:`${pal.sage}08`}}>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:800,
        color:pal.ink,lineHeight:1.5,marginBottom:"0.35rem"}}>{tr(<>
        Here is one with your money in it.
      </>, <>Eccone una con dentro i tuoi soldi.</>)}</div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
        lineHeight:1.8,marginBottom:"0.8rem"}}>{tr(<>
        A thousand euro in an account that pays 5% a year. Nobody touches it. Take the years one
        at a time and watch what the number does.
      </>, <>Mille euro in un conto che rende il 5% all'anno. Nessuno li tocca. Prendi gli anni uno alla volta e guarda che cosa fa il numero.</>)}</div>

      <div style={{display:"flex",flexDirection:"column",gap:"0.4rem",marginBottom:"0.8rem"}}>
        {Array.from({length:years+1},(_,y)=>(
          <motion.div key={y} initial={y?{opacity:0,x:-8}:{opacity:1}} animate={{opacity:1,x:0}}
            style={{display:"flex",alignItems:"baseline",gap:"0.7rem",flexWrap:"wrap",
              padding:"0.5rem 0.75rem",borderRadius:9,
              background:dark?"rgba(0,0,0,0.18)":"rgba(255,255,255,0.7)",
              border:`1px solid ${pal.bdr}`}}>
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
              letterSpacing:"0.06em",textTransform:"uppercase",color:pal.ink2,
              minWidth:"5.2rem"}}>{y===0?tr("the start", "l'inizio"):`year ${y}`}</span>
            <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:800,
              color:TXT(pal.sage, dark)}}>{money(bal(y))}</span>
            {y>0&&<span style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink2,
              lineHeight:1.5}}>
              = {money(bal(y-1))} + 5% of it
            </span>}
          </motion.div>
        ))}
      </div>

      {years<5 ? (
        <motion.button whileHover={{y:-2}} whileTap={{scale:0.97}}
          onClick={()=>{setYears(y=>y+1);playSound("discover")}}
          style={{padding:"0.6rem 1.2rem",borderRadius:12,cursor:"pointer",
            border:"none",background:pal.sageF,color:"#fff",
            fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:700}}>
          {years===0?tr("Let a year go by →", "Fai passare un anno →"):tr("And another year →", "E un altro anno →")}
        </motion.button>
      ) : (
        <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
          style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
            lineHeight:1.85}}>{tr(<>
          Look at what you did five times. The same move, every time: take the number you have
          and add five per cent of it. The move never changed. The number changed every year,
          because the move was being applied to{" "}
          <b style={{color:TXT(pal.sage, dark)}}>whatever the last year left behind</b>.
          </>, <>Guarda che cosa hai fatto cinque volte. La stessa mossa, ogni volta: prendi il numero che hai e aggiungi il cinque per cento di esso. La mossa non è mai cambiata. Il numero è cambiato ogni anno, perché la mossa veniva applicata a <b style={{color:TXT(pal.sage, dark)}}>quello che aveva lasciato l'anno prima</b>.</>)}<div style={{marginTop:"0.6rem"}}>{tr(<>
            That is a sequence, and now the word costs you nothing: 1000, 1050, 1102.50, and so
            on, in that order, for the rest of the account’s life.
          </>, <>Questa è una successione, e ora la parola non ti costa niente: 1000, 1050, 1102,50, e così via, in quest'ordine, per tutta la vita del conto.</>)}</div>
        </motion.div>
      )}
    </div>

    {years>=5&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}>
      {/* The second example gets a paragraph rather than a chip, and it is
          here because it widens the idea: the step is allowed to look
          further back than one. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
        lineHeight:1.85,marginBottom:"0.9rem"}}>{tr(<>
        It does not have to be money, and the step does not have to look at only one thing behind
        it. Fibonacci was writing about rabbits in 1202: count the pairs each month and you get{" "}
        <b style={{color:pal.sandT}}>1, 1, 2, 3, 5, 8, 13</b>, each number the two before it
        added together. Still a step, just a step with a longer memory. The same shape turns up
        in the spiral of a sunflower head, and nobody planted it there.
      </>, <>Non devono per forza essere soldi, e il passo non deve per forza guardare una sola cosa dietro di sé. Fibonacci scriveva di conigli nel 1202: conta le coppie ogni mese e ottieni <b style={{color:pal.sandT}}>1, 1, 2, 3, 5, 8, 13</b>, ogni numero la somma dei due prima. È sempre un passo, solo un passo con una memoria più lunga. La stessa forma compare nella spirale di un girasole, e nessuno ce l'ha piantata.</>)}</div>

      {/* The sentence that pays for the whole chapter, and the only piece of
          vocabulary on the slide. */}
      <div className="kaus-cardx" style={{borderRadius:16,padding:"1rem 1.1rem",marginBottom:"1rem",
        borderLeft:`5px solid ${pal.warm}`,background:dark?`${pal.warm}14`:`${pal.warm}0a`}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:800,
          color:pal.ink,lineHeight:1.5,marginBottom:"0.4rem"}}>{tr(<>
          So why does anybody study these?
        </>, <>Allora perché qualcuno le studia?</>)}</div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
          lineHeight:1.85}}>{tr(<>
          Because almost everything that changes, changes one step at a time: an account, a
          population, a loan, a medicine leaving your blood, the frames of a film, the samples in
          a recording. If you know the step, you know the whole future of the thing without
          living through it. That is the trade this chapter is about, and it is a very good trade.
        </>, <>Perché quasi tutto quello che cambia cambia un passo alla volta: un conto, una popolazione, un prestito, un farmaco che lascia il sangue, i fotogrammi di un film, i campioni di una registrazione. Se conosci il passo conosci tutto il futuro della cosa senza doverlo vivere. È lo scambio di cui parla questo capitolo, ed è un ottimo scambio.</>)}</div>
      </div>

      {/* THE QUESTION THAT MAKES THE NEXT SLIDE WORTH HAVING, and the one
          the TermRace below answers with the reader's own finger. The words
          "recursive" and "closed form" are not said here: they are names for
          the two sides of this question, and a name before the question is
          a word to memorise. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
        lineHeight:1.85,marginBottom:"0.8rem"}}>{tr(<>
        Which leaves one thing bothering you, or it should. Knowing the step gets you the next
        number. Fine. But if the step is all you have, then to know the five hundredth number you
        have to walk all four hundred and ninety-nine before it. Is there a way to{" "}
        <b style={{color:pal.warmT}}>jump straight there</b>?
      </>, <>Il che lascia una cosa che ti dà fastidio, o dovrebbe. Conoscere il passo ti dà il numero successivo. Bene. Ma se il passo è tutto quello che hai, per conoscere il cinquecentesimo numero devi percorrere tutti i quattrocentonovantanove prima. C'è un modo per <b style={{color:pal.warmT}}>saltarci direttamente</b>?</>)}</div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
        lineHeight:1.85,marginBottom:"0.9rem"}}>{tr(<>
        Try it on the simplest staircase there is: start at 3 and add 4 each time. Ask for a term
        the long way and the short way, and watch the difference.
      </>, <>Provalo sulla scala più semplice che ci sia: parti da 3 e aggiungi 4 ogni volta. Chiedi un termine nel modo lungo e nel modo breve, e guarda la differenza.</>)}</div>

      <TermRace dark={dark} pal={pal} TXT={TXT}/>

      <Next dark={dark} onClick={next} label={tr("Two rules that cover almost everything →", "Due regole che coprono quasi tutto →")}/>
    </motion.div>}
  </>
}

function Seq_S1({next, dark}) {
  const pal = P(dark)
  const [ansS1, setAnsS1] = useState(null)
  const [picked, setPicked] = useState(null) // "arith" | "geom"
  const [step, setStep] = useState(1)

  const arith = [3,7,11,15,19,23]
  const geom  = [2,6,18,54,162,486]
  const seq = picked==="arith" ? arith : picked==="geom" ? geom : []

  return <>
    <SlideIntro dark={dark} beats={[
      { mood:"exploring", eyebrow:"Coach Pi",
        text:tr("Two rules cover most of what you will meet, and the rest of the chapter is measured against them. Pick one and watch it build.", "Due regole coprono la maggior parte di quello che incontrerai, e il resto del capitolo si misura con loro. Scegline una e guardala costruirsi.") },
    ]}/>
    {/* Hero */}
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={pal.warm}>{tr(<>Sequences</>, <>Successioni</>)}</SlideEyebrow>
      {/* "Mathematics is full of patterns" could open any slide in any
          module, and it throws away the hand-over the slide before this one
          sets up: recursive rule against closed form, and the promise that
          turning one into the other is what comes next. The line names that
          promise, so the slide starts from something the reader has rather
          than from nothing. Its second half used to announce the two rules
          that the card a screen below announces again, so it hands over to
          that card instead of pre-empting it. */}
      {/* THE HAND-OFF SAT ABOVE THE HEADLINE, which put a line of ordinary
          prose where the eye expects the title and made the title read as a
          caption to it. Headline first, then the hand-off, as in every
          other chapter. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.9rem,8vw,2.6rem)",fontWeight:800,letterSpacing:"-0.015em",
        color:pal.warmT,lineHeight:1.2,marginBottom:"0.2rem"}}>
        {/* A definition is not a headline. The slide's own question, one
            block below, is which patterns are worth describing, so that is
            what the title asks. */}{tr(<>
        A pattern that never stops is easy to invent.<br/>Two of them are worth a name.
      </>, <>Uno schema che non finisce mai è facile da inventare.<br/>Due di loro meritano un nome.</>)}</div>
      {/* THE THREAD: one quiet line saying where the reader has just come from.
          Every chapter wears the same shape for it, so it reads as a hand-off
          rather than as the first sentence of the lesson. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.24rem,4vw,1.34rem)",
        fontWeight:500,color:pal.ink,lineHeight:1.6,
        marginTop:"0.75rem",marginBottom:"1rem",
        padding:"0.85rem 1rem",borderRadius:14,
        borderLeft:`5px solid ${pal.sand}`,
        background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>{tr(<>
        You have the two ways to describe a sequence. The question now is which patterns are
        worth describing.
      </>, <>Hai i due modi per descrivere una successione. La domanda adesso è quali schemi valga la pena descrivere.</>)}</div>

    </motion.div>

    {/* FOUR NAMES WITH A PHRASE EACH USED TO STAND HERE: Fibonacci "to
        model how rabbit populations grow", Zeno "to argue that motion is
        mathematically impossible", Newton "to invent calculus", Fourier "to
        break heat flow into pure sine waves". A roll of honour. Not one of
        those lines lets a reader understand anything they did not already
        understand, and three of the four are names the reader has no reason
        to care about yet. They are there to make the subject look
        important, which is not the same as making it clear.
        What this slide actually owes the reader is the answer to its own
        question: of all the patterns there are, why do two of them get a
        whole chapter? That answer is two paragraphs of ordinary language,
        and it ends where the accordion below begins. */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.2,duration:0.4}}
      style={{marginBottom:"1.1rem"}}>
      {/* THREE PARAGRAPHS STOOD HERE. Simone: "non mi puoi presentare una
          pagina di solo testo per introdurre l'argomento, è noiosissimo e
          la cosa peggiore che puoi fare." He is right, and in this case the
          thing being described is a picture: the step between one term and
          the next, drawn where it happens. Two strips say in a glance what
          the paragraphs were spelling out, and what is left in words is the
          part a strip cannot carry, where each of the two shows up in a
          life. */}
      <div style={{display:"flex",flexDirection:"column",gap:"0.95rem",marginBottom:"1rem"}}>
        {[
          {col:pal.warm, colT:pal.warmT, terms:["3","7","11","15"], op:"+4",
           head:tr("the same amount, every step", "la stessa quantità, a ogni passo"),
           life:tr("a salary that rises €1,200 a year · a row of bricks four longer than the one under it · a bus every twelve minutes", "uno stipendio che sale di 1.200 € all'anno · una fila di mattoni quattro più lunga di quella sotto · un autobus ogni dodici minuti")},
          {col:pal.sage, colT:TXT(pal.sage, dark), terms:["2","6","18","54"], op:"×3",
           head:tr("the same factor, every step", "lo stesso fattore, a ogni passo"),
           life:tr("savings earning five per cent · a population that doubles · a sound losing the same fraction of itself each metre", "risparmi che rendono il cinque per cento · una popolazione che raddoppia · un suono che perde la stessa frazione di sé a ogni metro")},
        ].map(({col,colT,terms,op,head,life},i)=>(
          <motion.div key={i} initial={{opacity:0,x:-8}} animate={{opacity:1,x:0}}
            transition={{delay:0.25+i*0.12}}
            style={{borderLeft:`4px solid ${col}`,paddingLeft:"0.9rem"}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
              letterSpacing:"0.08em",textTransform:"uppercase",color:colT,
              marginBottom:"0.45rem"}}>{head}</div>
            <div style={{display:"flex",alignItems:"center",flexWrap:"wrap",gap:"0.15rem",
              marginBottom:"0.45rem"}}>
              {terms.map((t,j)=>(
                <span key={j} style={{display:"inline-flex",alignItems:"center"}}>
                  <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.4rem",
                    fontWeight:800,color:pal.ink}}>{t}</span>
                  {j<terms.length-1&&(
                    <span style={{display:"inline-flex",flexDirection:"column",
                      alignItems:"center",margin:"0 0.25rem"}}>
                      <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
                        fontWeight:800,color:colT,lineHeight:1.1}}>{op}</span>
                      <span aria-hidden="true" style={{color:colT,fontSize:"0.93rem",
                        lineHeight:1}}>→</span>
                    </span>
                  )}
                </span>
              ))}
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.4rem",
                fontWeight:800,color:pal.ink2,marginLeft:"0.3rem"}}>…</span>
            </div>
            <div style={{fontSize:"1.12rem",color:pal.ink2,lineHeight:1.55}}>{life}</div>
          </motion.div>
        ))}
      </div>
      <p style={{fontSize:"1.3rem",lineHeight:1.68,color:pal.ink,margin:"0 0 0.8rem"}}>{tr(<>
        Add the same thing, or multiply by the same thing. Between them those two cover most of
        what grows or shrinks in any regular way, and that is why they get a
        chapter while the other patterns do not.
      </>, <>Somma la stessa cosa, o moltiplica per la stessa cosa. Insieme queste due coprono quasi tutto quello che cresce o cala in modo regolare, ed è per questo che hanno un capitolo e gli altri schemi no.</>)}</p>
      <p style={{fontSize:"1.2rem",lineHeight:1.65,color:pal.ink2,margin:0}}>{tr(<>
        Not everything, mind. Fibonacci&rsquo;s rabbits obey neither: the differences run 0, 1,
        1, 2, 3 and the ratios drift towards the golden ratio without ever settling. When a
        sequence does neither, these two have nothing to say about it.
      </>, <>Non tutto, attenzione. I conigli di Fibonacci non seguono nessuna delle due: le differenze fanno 0, 1, 1, 2, 3 e i rapporti si avvicinano alla sezione aurea senza mai fermarsi. Quando una successione non fa nessuna delle due cose, queste due non hanno niente da dire su di lei.</>)}</p>
    </motion.div>

    <ActionPill dark={dark} col={pal.warm} icon="▸" axis="x">{tr(<>Pick a rule</>, <>Scegli una regola</>)}</ActionPill>

    {/* Choose a sequence */}
    {/* "Arithmetic" is a single unbreakable 96px word at 1.2rem, and a
        half-column on a phone leaves 87px of text width, so the name of the
        option a learner is being asked to choose overflows its own button.
        auto-fit stacks the two there. */}
    <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(150px, 100%), 1fr))",gap:"0.7rem",marginBottom:"0.9rem"}}>
      {[
        {key:"arith",label:tr("Arithmetic", "Aritmetica"),rule:tr("+4 each step", "+4 a ogni passo"),ex:"3, 7, 11, 15 …",col:pal.warm,
         formula:"aₙ = a₁ + (n−1)·d"},
        {key:"geom", label:tr("Geometric", "Geometrica"), rule:tr("×3 each step", "×3 a ogni passo"),ex:"2, 6, 18, 54 …",col:pal.sage,
         formula:"aₙ = a₁ · rⁿ⁻¹"},
      ].map(({key,label,rule,ex,col,formula})=>(
        <motion.button key={key} whileHover={{scale:1.02,y:-2}} whileTap={{scale:0.97}}
          onClick={()=>{
            setPicked(key); setStep(1)
            // Spoken at the moment of choosing, because that is when the
            // reader has a stake in the answer. The two lines say the same
            // thing from opposite ends: one family adds, the other
            // multiplies, and everything else about them follows from that.
            coachSay(key==="arith"?"idle":"exploring", key==="arith"
              ? tr("Arithmetic. Every step adds the same amount, so the terms walk in a straight line and never speed up.", "Aritmetica. Ogni passo aggiunge la stessa quantità, quindi i termini camminano in linea retta e non accelerano mai.")
              : tr("Geometric. Every step multiplies, so each term is a fixed fraction bigger than the last. Watch how fast that turns into a wall.", "Geometrica. Ogni passo moltiplica, quindi ogni termine è più grande del precedente di una frazione fissa. Guarda quanto in fretta diventa un muro."))
          }}
          style={{padding:"1rem",borderRadius:12,cursor:"pointer",textAlign:"left",
            border:`2px solid ${picked===key?col:pal.bdr}`,
            background:picked===key?dark?`${col}22`:`${col}10`
              :dark?"rgba(255,255,255,0.03)":"rgba(0,0,0,0.02)",
            boxShadow:picked===key?`0 4px 20px ${col}33`:"none",
            transition:"all 0.25s"}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
            color:TXT(picked===key?col:pal.ink, dark),fontWeight:700,marginBottom:"0.3rem"}}>{label}</div>
          {/* "+4 each step" is the thing that distinguishes the two
              families, so it is not a subtitle. */}
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:700,
            color:TXT(picked===key?col:pal.ink2, dark),marginBottom:"0.4rem"}}>{rule}</div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
            color:pal.ink2}}>{ex}</div>
        </motion.button>
      ))}
    </div>

    {/* Term-by-term reveal */}
    {picked&&(
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}
        whileHover={{boxShadow:dark?`0 8px 28px ${picked==="arith"?pal.warm:pal.sage}33`:`0 8px 24px ${picked==="arith"?pal.warm:pal.sage}22`}}
        style={{background:dark?"#1a1510":"#faf7f2",
          border:`2px solid ${picked==="arith"?pal.warm:pal.sage}44`,
          borderRadius:16,padding:"1.1rem",marginBottom:"0.9rem",
          boxShadow:dark?"0 3px 14px rgba(0,0,0,0.3)":"0 3px 12px rgba(0,0,0,0.06)",
          transition:"border-color 0.3s"}}>
        <div style={{display:"flex",gap:"0.5rem",flexWrap:"wrap",marginBottom:"0.8rem"}}>
          {seq.slice(0,step).map((v,i)=>(
            <motion.div key={i} initial={{scale:0.5,opacity:0}} animate={{scale:1,opacity:1}}
              transition={{type:"spring",stiffness:300}}
              style={{padding:"0.5rem 1rem",borderRadius:12,
                background:picked==="arith"?dark?`${pal.warm}22`:`${pal.warm}10`
                  :dark?`${pal.sage}22`:`${pal.sage}10`,
                border:`2px solid ${picked==="arith"?pal.warm:pal.sage}`,
                fontFamily:"'Fraunces',serif",fontSize:"1.5rem",
                color:TXT(picked==="arith"?pal.warmT:pal.sageT, dark),fontWeight:700}}>
              {v}
              {i>0&&<span style={{fontSize:"1.03rem",color:pal.ink2,marginLeft:"0.35rem",fontWeight:700}}>
                {picked==="arith"?`+${seq[i]-seq[i-1]}`:`×${seq[i]/seq[i-1]}`}
              </span>}
            </motion.div>
          ))}
          {/* THE BUTTON USED TO VANISH ON THE SIXTH TERM. A control that
              disappears leaves the reader wondering whether they missed a
              press. It stays and says it is spent, like every other seam
              in the app. */}
          {step>=6 ? (
            <div style={{padding:"0.5rem 1rem",borderRadius:12,
              border:`2px solid ${picked==="arith"?pal.warm:pal.sage}`,
              background:dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.025)",
              fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,
              color:TXT(picked==="arith"?pal.warmT:pal.sageT, dark)}}>{tr(<>✓ all six</>, <>✓ tutti e sei</>)}</div>
          ) : (
            <motion.button whileHover={{scale:1.05,borderColor:picked==="arith"?pal.warm:pal.sage,color:TXT(picked==="arith"?pal.warmT:pal.sageT, dark)}} whileTap={{scale:0.95}}
              onClick={()=>{
                const ns=step+1
                setStep(ns)
                // One remark, on the step where the two families visibly
                // part company, and nothing after it. A line on every press
                // would stop being heard by the third term.
                if(ns===4) coachSay(picked==="arith"?"thinking":"challenge", picked==="arith"
                  ? tr("Four terms in and the gaps are identical. That constant difference is the only thing an arithmetic sequence remembers.", "Quattro termini e gli spazi sono identici. Quella differenza costante è l'unica cosa che una successione aritmetica ricorda.")
                  : tr("Four terms in and it has already outgrown the row. Nothing was added here; the same multiplication just kept compounding.", "Quattro termini ed è già uscita dalla riga. Qui non si è aggiunto niente; la stessa moltiplicazione ha solo continuato ad accumularsi."))
              }}
              style={{padding:"0.5rem 1rem",borderRadius:12,
                background:"transparent",cursor:"pointer",
                border:`2px dashed ${pal.bdr}`,
                // A button label says what it does, and the noun carries it:
                // this button adds a term.
                fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,
                color:pal.ink2,transition:"border-color 0.2s, color 0.2s"}}>{tr(<>+ next term</>, <>+ termine successivo</>)}</motion.button>
          )}
        </div>
        {/* "+4 each step" and "×3 each step" are words sitting over rows of
            chips that look identical, so the one thing that really separates
            the two families, the SHAPE of the growth, never reaches the
            screen. The same bars this module uses for term sizes draw it: a
            straight ramp for arithmetic, a wall for geometric. */}
        {step>=2&&(
          <div style={{marginBottom:"0.8rem"}}>
            <TermBars dark={dark} values={seq.slice(0,step)}
              color={picked==="arith"?pal.warm:pal.sage}/>
            {/* This line names the SHAPE the bars were drawn to show, which
                is the point of drawing them. */}
            <div style={{textAlign:"center",fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
              color:pal.ink2,lineHeight:1.5}}>
              {picked==="arith"
                ? tr("Equal steps up. A straight ramp, nothing more.", "Gradini uguali verso l'alto. Una rampa dritta, niente di più.")
                : tr("Each bar makes the one before it look like nothing.", "Ogni barra fa sembrare niente quella prima.")}
            </div>
          </div>
        )}
        {/* This box holds the slide's payoff, the closed form the chips have
            just built, so it wears the colour of the family you picked and
            steps up to slide-prose size. Grey-on-grey with a hairline border
            makes the weakest card on a slide whose every other card is
            saturated, and reads as a footnote rather than as the conclusion
            of the run above it. */}
        {step>=3&&(
          <motion.div initial={{opacity:0,y:4}} animate={{opacity:1,y:0}}
            style={{padding:"0.8rem 1rem",borderRadius:12,
              background:picked==="arith"?(dark?`${pal.warm}1c`:`${pal.warm}0e`)
                :(dark?`${pal.sage}1c`:`${pal.sage}0e`),
              border:`2px solid ${picked==="arith"?pal.warm:pal.sage}`,
              boxShadow:dark?`0 3px 16px ${picked==="arith"?pal.warm:pal.sage}33`
                :`0 3px 14px ${picked==="arith"?pal.warm:pal.sage}22`,
              fontSize:"1.3rem",color:pal.ink,lineHeight:1.75}}>
            {picked==="arith"?<>{tr(<>
              Each term = previous <strong style={{color:pal.warmT}}>+ 4</strong>.
              So term n = 3 + (n−1)·4.{" "}
              <strong style={{color:pal.warmT}}>aₙ = a₁ + (n−1)·d</strong>.
            </>, <>Ogni termine = precedente <strong style={{color:pal.warmT}}>+ 4</strong>. Quindi il termine n = 3 + (n−1)·4. <strong style={{color:pal.warmT}}>aₙ = a₁ + (n−1)·d</strong>.</>)}</>:<>{tr(<>
              Each term = previous <strong style={{color:pal.sageT}}>× 3</strong>.
              So term n = 2 · 3ⁿ⁻¹.{" "}
              <strong style={{color:pal.sageT}}>aₙ = a₁ · rⁿ⁻¹</strong>.
            </>, <>Ogni termine = precedente <strong style={{color:pal.sageT}}>× 3</strong>. Quindi il termine n = 2 · 3ⁿ⁻¹. <strong style={{color:pal.sageT}}>aₙ = a₁ · rⁿ⁻¹</strong>.</>)}</>}
          </motion.div>
        )}
      </motion.div>
    )}

    {/* Two formulas taught as two unrelated recipes is two things to forget,
        and neither one gets a reason for the shape it has. They are the SAME
        formula: apply the step n−1 times, once by adding and once by
        multiplying. Saying that also kills the commonest error in this
        topic, the exponent n instead of n−1, because n−1 stops being an
        oddity the moment you notice you are counting GAPS between terms
        rather than terms. */}
    {picked&&(
      <KeyIdea dark={dark} col={pal.sand} kicker={tr("Two formulas, one idea", "Due formule, un'idea")}
        reach={<>{tr(<>Any time you are handed a first term and a constant step. Identify whether the step is added or multiplied, and you already have the formula without recalling it.</>, <>Ogni volta che ti danno un primo termine e un passo costante. Capisci se il passo si somma o si moltiplica, e hai già la formula senza doverla ricordare.</>)}</>}>{tr(<>
        Getting from <span style={{fontFamily:"'DM Mono',monospace",color:pal.sandT}}>a₁</span> to{" "}
        <span style={{fontFamily:"'DM Mono',monospace",color:pal.sandT}}>aₙ</span> means crossing{" "}
        <span style={{color:pal.sandT}}>n − 1 gaps</span>, so you apply the step{" "}
        <span style={{color:pal.sandT}}>n − 1 times</span>. Both families, no exception.
        </>, <>Andare da <span style={{fontFamily:"'DM Mono',monospace",color:pal.sandT}}>a₁</span> ad <span style={{fontFamily:"'DM Mono',monospace",color:pal.sandT}}>aₙ</span> vuol dire attraversare <span style={{color:pal.sandT}}>n − 1 spazi</span>, quindi applichi il passo <span style={{color:pal.sandT}}>n − 1 volte</span>. Entrambe le famiglie, senza eccezioni.</>)}<div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(210px, 100%), 1fr))",
          gap:"0.5rem",marginTop:"0.85rem"}}>
          {[
            {c:pal.warm, head:tr("Step is added", "Il passo si somma"), f:"aₙ = a₁ + (n−1)·d",
              body:<>{tr(<>add d, n−1 times over. That d is the same for every gap, which is why it
                goes by <b>the common difference</b>.</>, <>somma d, n−1 volte. Quella d è la stessa per ogni spazio, ed è per questo che si chiama <b>la ragione</b>.</>)}</>},
            {c:pal.sage, head:tr("Step is multiplied", "Il passo si moltiplica"), f:"aₙ = a₁ · rⁿ⁻¹",
              body:<>{tr(<>multiply by r, n−1 times over. That r is the same at every step too, and
                the name for it is <b>the common ratio</b>.</>, <>moltiplica per r, n−1 volte. Anche quella r è la stessa a ogni passo, e il suo nome è <b>la ragione</b>.</>)}</>},
          ].map(({c,head,f,body})=>(
            <div key={head} style={{borderRadius:12,padding:"0.72rem 0.85rem",
              border:`2px solid ${c}`,background:dark?`${c}14`:`${c}09`}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
                letterSpacing:"0.07em",textTransform:"uppercase",color:TXT(c, dark)}}>{head}</div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",fontWeight:800,
                color:TXT(c, dark),margin:"0.15rem 0 0.25rem"}}>{f}</div>
              <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.55}}>{body}</div>
            </div>
          ))}
        </div>
        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.7,
          fontWeight:400,marginTop:"0.7rem"}}>{tr(<>
          That is also why the exponent is <b style={{color:pal.sandT}}>n−1</b> and not n, the
          mistake almost everyone makes once: a₁ is where you start, before any step has been
          taken at all.
        </>, <>È anche per questo che l'esponente è <b style={{color:pal.sandT}}>n−1</b> e non n, l'errore che quasi tutti fanno una volta: a₁ è il punto di partenza, prima ancora di fare un solo passo.</>)}</div>
      </KeyIdea>
    )}

    {/* The card says the exponent is n−1 and names the slip. Reading the
        formula forwards never exposes it; running it backwards does, which
        is why the ask is for a position rather than a term. */}
    {picked && <MCQ dark={dark} topic={tr("Which term is it", "Che termine è")} accent={pal.sand} flavour="trap"
      coachTip={tr("Count what the exponent counts. It is not the terms, it is the multiplications between them.", "Conta quello che conta l'esponente. Non sono i termini, sono le moltiplicazioni tra loro.")}
      q={<>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",fontWeight:800,
          color:pal.sandT,lineHeight:1.35,marginBottom:"0.45rem"}}>2, 6, 18, 54, 162, 486, …</div>
        <div style={{fontSize:"1.3rem",fontWeight:700,color:pal.ink,lineHeight:1.5}}>
          {tr(<><b style={{color:pal.sandT}}>1458</b> is which term of this list?
        </>, <><b style={{color:pal.sandT}}>1458</b> che termine è di questa lista?</>)}</div>
      </>}
      options={[tr("The 7th", "Il 7°"),tr("The 6th", "Il 6°"),tr("The 8th", "L'8°"),tr("The 9th", "Il 9°")]}
      correct={0}
      wrongNotes={[
        null,
        tr("6 is right about the multiplications and wrong about the terms. 3⁶ = 729 does take six multiplications to reach, and a₁ was already there before the first of them, so the term you land on is the seventh.", "6 è giusto per le moltiplicazioni e sbagliato per i termini. Per arrivare a 3⁶ = 729 servono davvero sei moltiplicazioni, e a₁ c'era già prima della prima di loro, quindi il termine su cui arrivi è il settimo."),
        tr("That is one past it. Check by walking the list: 2, 6, 18, 54, 162, 486, 1458. Count the entries, not the arrows between them.", "Questo è uno dopo. Controlla percorrendo la lista: 2, 6, 18, 54, 162, 486, 1458. Conta gli elementi, non le frecce tra loro."),
        tr("Two past it. 3⁸ would be 6561, so 2·3⁸ is 13122. Divide 1458 by 2 first and ask which power of 3 gives 729.", "Due dopo. 3⁸ farebbe 6561, quindi 2·3⁸ è 13122. Dividi prima 1458 per 2 e chiediti quale potenza di 3 dà 729."),
      ]}
      explanation={<>
        <ExSteps dark={dark} accent={pal.sand} steps={[
          <>{tr(<>The form is <strong>aₙ = 2·3ⁿ⁻¹</strong>, so set <strong>2·3ⁿ⁻¹ = 1458</strong>.</>, <>La forma è <strong>aₙ = 2·3ⁿ⁻¹</strong>, quindi poni <strong>2·3ⁿ⁻¹ = 1458</strong>.</>)}</>,
          <>{tr(<>Divide: <strong>3ⁿ⁻¹ = 729</strong>, and 729 is <strong>3⁶</strong>.</>, <>Dividi: <strong>3ⁿ⁻¹ = 729</strong>, e 729 è <strong>3⁶</strong>.</>)}</>,
          <>{tr(<>So <strong>n − 1 = 6</strong> and <strong>n = 7</strong>. Six multiplications, seven terms.</>, <>Quindi <strong>n − 1 = 6</strong> e <strong>n = 7</strong>. Sei moltiplicazioni, sette termini.</>)}</>,
        ]}/>
        <ExNote dark={dark} accent={pal.sand} label={tr("Where the 6 comes from", "Da dove viene il 6")}>{tr(<>
          6 is the honest answer to a different question: how many times you multiplied. a₁ is
          where you start, before any step has been taken, so the term number is always one more
          than the number of steps. That is why the exponent is n−1.
        </>, <>6 è la risposta giusta a un'altra domanda: quante volte hai moltiplicato. a₁ è il punto di partenza, prima ancora di fare un solo passo, quindi il numero del termine è sempre uno in più del numero dei passi. È per questo che l'esponente è n−1.</>)}</ExNote>
      </>}
      takeaway={<>{tr(<>Read the exponent as a count of steps, never of terms. Forwards the two are easy to confuse; backwards the confusion costs you exactly one place.</>, <>Leggi l'esponente come un conteggio di passi, mai di termini. In avanti i due si confondono facilmente; all'indietro la confusione ti costa esattamente un posto.</>)}</>}
      hint={tr("Write 1458 as 2 times something, then ask what power of 3 that something is. The number you get is not the answer, it is one short of it, and the formula says why.", "Scrivi 1458 come 2 per qualcosa, poi chiediti quale potenza di 3 è quel qualcosa. Il numero che ottieni non è la risposta, è uno in meno, e la formula dice perché.")}
      onAnswer={v=>{if(v){setAnsS1(true)}}}
    />}

    {/* No "✓ Key idea" strip here, on this slide or on the six others that
        carried one. With the takeaway leading the explanation panel at
        1.3rem, a strip restating the same arithmetic and the same conclusion
        at 1.08rem is that sentence a third time, one screen lower and
        smaller. The LevelBadge stays: it carries the formula, which is the
        one thing worth re-seeing. */}
    {ansS1 && <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label="aₙ = a₁+(n−1)d  ·  aₙ = a₁·rⁿ⁻¹"/>
      <Next dark={dark} onClick={next} label={tr("Now add them all up →", "Ora sommali tutti →")}/>
    </motion.div>}
  </>
}

// ── Geometric series sum, found by doing the shift-and-cancel ─────────────────
// No upfront equation block: build S, shift a copy of it by one slot, then
// subtract and watch almost everything cancel. The algebra is named as the
// payoff for what was just done, not read beforehand.
function GeoShiftPuzzle({dark}) {
  const pal = P(dark)
  const [n, setN] = useState(4)
  const [phase, setPhase] = useState(0) // 0 build, 1 shifted, 2 canceled + payoff
  const lastGeoMsg = useRef(-1)
  const a1 = 1, r = 2

  const S = Array.from({length:n}, (_,i)=>a1*Math.pow(r,i))
  const rowR = Array.from({length:n}, (_,i)=>a1*Math.pow(r,i+1)) // rS terms
  const sumS = S.reduce((a,b)=>a+b,0)
  const diff = a1 - rowR[n-1] // S - rS = a1 - a1*r^n

  function setLength(v){ setN(v); setPhase(0) }
  function doShift(){ playSound("discover"); setPhase(1) }
  function doCancel(){
    playSound("discover")
    setPhase(2)
    coachSay("celebrate", randomVariant(GEO_CANCEL_LINES, lastGeoMsg)({
      first: S[1], cancelTo: S[n-1], last: rowR[n-1], a1, n,
    }))
  }
  function reset(){ setPhase(0) }

  // THE PROOF WAS WIDER THAN THE CARD. Each block was a fixed 56px that
  // refused to shrink, so the shifted row needed 24 + 7×64 = 472px at
  // n = 6 inside a card 311px wide at 430 and 247px at 360. It scrolled
  // sideways, with no edge to say so, and the row that overflowed worst
  // was the shifted one, which is the entire argument.
  //
  // The blocks share the row instead: one flex basis for every slot, a
  // floor so a term stays legible, and the same slot count in both rows,
  // which is what keeps the offset exactly one block wide and the columns
  // under each other.
  //
  // THE FLOOR WAS 34px AND THE GAP 8px, which at n = 6 on a 360px screen
  // needed 276px of a 246px row and cut the last term in half: "32" came
  // out as "3". A fade on the right edge was left to announce the overflow,
  // which is not the same as the row fitting. 26 and 6 give 218px for the
  // same seven slots, and the term size follows the viewport so the smaller
  // block is still legible.
  const blockW = 56, gap = 6

  function Block({v, survives, fade, colorBase}){
    return (
      <motion.div layout
        animate={fade?{opacity:0.12,scale:0.85}:{opacity:1,scale:survives?1.1:1}}
        transition={{duration:0.45}}
        style={{flex:`1 1 0`,minWidth:26,maxWidth:blockW,textAlign:"center",
          padding:"0.5rem 0.15rem",borderRadius:9,
          background:survives?(dark?`${colorBase}33`:`${colorBase}18`):(dark?`${colorBase}1c`:`${colorBase}0c`),
          border:`2px solid ${survives?colorBase:colorBase+"55"}`,
          boxShadow:survives?`0 3px 12px ${colorBase}55`:"none",
          fontFamily:"'Fraunces',serif",fontWeight:700,
          fontSize:"clamp(0.98rem, 3.5vw, 1.25rem)",color:TXT(colorBase, dark)}}>
        {v}
      </motion.div>
    )
  }

  return (
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.25,duration:0.4}}
      style={{borderRadius:12,overflow:"hidden",marginBottom:"0.9rem",
        boxShadow:dark?"0 4px 24px rgba(45,90,78,0.3)":"0 4px 20px rgba(45,90,78,0.12)"}}>
      <div style={{background:pal.sageF,padding:"0.7rem 1.1rem",
        display:"flex",justifyContent:"space-between",alignItems:"center",flexWrap:"wrap",gap:"0.5rem"}}>
        {tr(<><span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
          color:"#fff",fontWeight:800,textTransform:"uppercase",letterSpacing:"0.07em"}}>
          Why the geometric formula works
        </span></>, <><span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
          color:"#fff",fontWeight:800,textTransform:"uppercase",letterSpacing:"0.07em"}}>Perché funziona la formula geometrica</span></>)}
        <div style={{display:"flex",alignItems:"center",gap:"0.35rem"}}>
          <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700,color:"#fff",opacity:0.9}}>n=</span>
          {[3,4,5,6].map(v=>(
            <motion.button key={v} whileHover={{scale:1.1}} whileTap={{scale:0.92}}
              onClick={()=>setLength(v)}
              style={{width:32,height:32,borderRadius:6,border:"none",cursor:"pointer",
                // The chosen number filled itself white and kept white type,
                // so picking one made it disappear. Chosen is now the solid
                // chip with the band's own colour written on it.
                // And the UNCHOSEN chips had the opposite trouble: 0.25 of white over
                // the sage header lifted it to rgb(97,131,122), where their own white
                // numerals read 4.17:1. Unchosen darkens the header instead of washing it.
                background:n===v?"#fff":"rgba(0,0,0,0.18)",
                color:n===v?pal.sageT:"#fff",fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700}}>
              {v}
            </motion.button>
          ))}
        </div>
      </div>
      <div className="kaus-cardx" style={{background:dark?"#0f1712":"#f6faf8",padding:"1rem 1.1rem",
        borderRight: `1.5px solid ${pal.sage}`, borderBottom: `1.5px solid ${pal.sage}`, borderLeft: `1.5px solid ${pal.sage}`,borderTop:"none"}}>

        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.7,marginBottom:"0.8rem",minHeight:"2.4em"}}>
          {phase===0 && <>{tr(<>This row is <strong style={{color:pal.sageT}}>S</strong>: {n} terms, each {r}× the one before.</>, <>Questa riga è <strong style={{color:pal.sageT}}>S</strong>: {n} termini, ognuno {r}× quello prima.</>)}</>}
          {phase===1 && <>{tr(<>The bottom row is <strong style={{color:pal.warmT}}>rS</strong>: the same terms, slid right by one slot.</>, <>La riga sotto è <strong style={{color:pal.warmT}}>rS</strong>: gli stessi termini, spostati a destra di un posto.</>)}</>}
          {phase===2 && <>{tr(<>Only the first term of S and the new last term of rS survived. That is <em>always</em> what’s left.</>, <>Sono sopravvissuti solo il primo termine di S e il nuovo ultimo termine di rS. È <em>sempre</em> questo che resta.</>)}</>}
        </div>

        {/* the two rows */}
        <div style={{display:"flex",flexDirection:"column",gap:"0.5rem",marginBottom:"1rem",
          overflowX:"auto",
          WebkitMaskImage:"linear-gradient(to right, #000 calc(100% - 26px), transparent)",
          maskImage:"linear-gradient(to right, #000 calc(100% - 26px), transparent)"}}>
          <div style={{display:"flex",alignItems:"center",gap}}>
            <span style={{width:24,flexShrink:0,fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:800,color:pal.sageT}}>S</span>
            {S.map((v,i)=>(
              <Block key={"s"+i} v={v} colorBase={pal.sage}
                survives={phase===2 && i===0}
                fade={phase===2 && i>0}/>
            ))}
            {/* The empty slot that matches the shifted row's leading one.
                Without it this row has one flex item fewer, every block in
                it comes out wider, and the two rows stop lining up, which
                is the only thing the picture is for. */}
            <div aria-hidden="true" style={{flex:`1 1 0`,minWidth:26,maxWidth:blockW}}/>
          </div>
          <AnimatePresence>
          {phase>=1 && (
            <motion.div initial={{opacity:0,y:-8}} animate={{opacity:1,y:0}} exit={{opacity:0}}
              style={{display:"flex",alignItems:"center",gap}}>
              <span style={{width:24,flexShrink:0,fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:800,color:pal.warmT}}>rS</span>
              <div aria-hidden="true" style={{flex:`1 1 0`,minWidth:26,maxWidth:blockW}}/>
              {rowR.map((v,i)=>(
                <Block key={"r"+i} v={v} colorBase={pal.warm}
                  survives={phase===2 && i===n-1}
                  fade={phase===2 && i<n-1}/>
              ))}
            </motion.div>
          )}
          </AnimatePresence>
        </div>

        {/* controls */}
        {phase===0 && (
          <motion.button whileHover={{scale:1.03,y:-1}} whileTap={{scale:0.97}}
            onClick={doShift}
            style={{padding:"0.6rem 1.2rem",borderRadius:9,border:"none",cursor:"pointer",
              // The two buttons that drive this proof are sized for the job
              // they do, not left as the smallest type on the slide.
              background:pal.sageF,color:"#fff",fontWeight:700,fontSize:"1.12rem"}}>{tr(<>
            Shift rS into place ↓
          </>, <>Metti rS al suo posto ↓</>)}</motion.button>
        )}
        {phase===1 && (
          <motion.button whileHover={{scale:1.03,y:-1}} whileTap={{scale:0.97}}
            onClick={doCancel}
            style={{padding:"0.6rem 1.2rem",borderRadius:9,border:"none",cursor:"pointer",
              background:pal.warmF,color:"#fff",fontWeight:700,fontSize:"1.12rem"}}>{tr(<>
            Subtract, and cancel the matching terms →
          </>, <>Sottrai, e cancella i termini uguali →</>)}</motion.button>
        )}

        {/* payoff: the algebra, named after the gesture, not before it */}
        <AnimatePresence>
        {phase===2 && (
          <motion.div initial={{opacity:0}} animate={{opacity:1}}
            style={{marginTop:"1rem",display:"flex",flexDirection:"column",gap:"0.4rem"}}>
            <motion.div initial={{opacity:0,x:-8}} animate={{opacity:1,x:0}} transition={{delay:0.15}}
              style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",color:pal.ink}}>
              S − rS = {a1} − {rowR[n-1]} = <strong style={{color:pal.warmT}}>{diff}</strong>
            </motion.div>
            <motion.div initial={{opacity:0,x:-8}} animate={{opacity:1,x:0}} transition={{delay:0.4}}
              style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",color:pal.ink}}>
              S · (1−{r}) = {diff}
            </motion.div>
            <motion.div initial={{opacity:0,x:-8}} animate={{opacity:1,x:0}} transition={{delay:0.65}}
              style={{fontFamily:"'Fraunces',serif",fontSize:"2rem",color:pal.sageT,fontWeight:800,
                letterSpacing:"-0.015em",lineHeight:1.3}}>
              S = a₁(1−rⁿ)/(1−r) = {sumS}
            </motion.div>
            <motion.div initial={{opacity:0}} animate={{opacity:1}} transition={{delay:0.9}}
              style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:"0.6rem",marginTop:"0.3rem"}}>
              {tr(<><span style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink2,lineHeight:1.6}}>
                Shift a run by one slot and it lines up with itself. Any r except 1.
              </span></>, <><span style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink2,lineHeight:1.6}}>Sposta una fila di un posto e si allinea con se stessa. Per ogni r tranne 1.</span></>)}
              <motion.button whileHover={{scale:1.05}} whileTap={{scale:0.95}} onClick={reset}
                style={{flexShrink:0,padding:"0.4rem 0.9rem",borderRadius:6,cursor:"pointer",
                  background:"none",border:`1.5px solid ${pal.bdr}`,color:pal.ink2,
                  fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700}}>{tr(<>
                ↺ redo
              </>, <>↺ rifai</>)}</motion.button>
            </motion.div>
          </motion.div>
        )}
        </AnimatePresence>
      </div>
    </motion.div>
  )
}

// ── S2: Series, adding the terms up ───────────────────────────────────────────
function Seq_S2({next, dark}) {
  const pal = P(dark)
  // See the note beside this slide’s closing question.
  const [walked, setWalked] = useState(false)
  const [n, setN] = useState(1)
  const [type, setType] = useState("arith") // "arith" | "geom"
  const [ans, setAns] = useState(null)
  const ok = ans

  const a1=1, d=1, r=2
  const terms = Array.from({length:n},(_,i)=>
    type==="arith" ? a1+i*d : a1*Math.pow(r,i))
  const sum = terms.reduce((a,b)=>a+b,0)
  const formula_arith = `${n}(${n}+1)/2 = ${n*(n+1)/2}`
  const formula_geom  = `1·(1−2${sup(n)})/(1−2) = ${Math.pow(2,n)-1}`

  return <>
    <SlideIntro dark={dark} beats={[
      { mood:"exploring", eyebrow:"Coach Pi",
        text:tr("Nobody adds a hundred numbers one at a time. A nine-year-old worked out why. Watch.", "Nessuno somma cento numeri uno alla volta. Un bambino di nove anni ha capito perché. Guarda.") },
    ]}/>
    {/* A route: one beat at a time, the way on says where it goes, and
        nothing the reader has not reached yet sits below them. */}
    <Path stack dark={dark} col={pal.sand} beats={[
      {node:<>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={pal.sage}>{tr(<>Series</>, <>Serie</>)}</SlideEyebrow>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",fontWeight:700,color:pal.ink,marginBottom:"0.4rem"}}>{tr(<>
        A sequence gives you terms. A series asks:
      </>, <>Una successione ti dà dei termini. Una serie chiede:</>)}</div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.9rem,8vw,2.6rem)",fontWeight:800,letterSpacing:"-0.015em",
        color:pal.warmT,lineHeight:1.2,marginBottom:"0.95rem"}}>{tr(<>
        what if you add them all up?
      </>, <>e se li sommassi tutti?</>)}</div>
    </motion.div>

    {/* Gauss story, as a visual */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.2,duration:0.4}}
      style={{borderRadius:12,overflow:"hidden",marginBottom:"0.9rem",
        boxShadow:dark?"0 4px 24px rgba(0,0,0,0.4)":"0 4px 20px rgba(0,0,0,0.1)"}}>
      <div style={{background:pal.warmF,padding:"0.8rem 1.1rem"}}>
        {/* "GAUSS, AGE 9. TEACHER ASSIGNS: SUM 1 TO 100." is a telegram.
            The story is the best thing on this slide and it was written in
            note form. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:"#fff",fontWeight:700}}>{tr(<>
          A schoolmaster told the class to add 1 to 100, expecting an hour of quiet. A
          nine-year-old called Gauss handed in the answer almost at once.
        </>, <>Un maestro disse alla classe di sommare i numeri da 1 a 100, aspettandosi un'ora di silenzio. Un bambino di nove anni di nome Gauss consegnò la risposta quasi subito.</>)}</div>
      </div>
      <div className="kaus-cardx" style={{background:dark?"rgba(200,96,42,0.1)":"rgba(200,96,42,0.11)",
        padding:"0.9rem 1.1rem",borderRight: `1.5px solid ${pal.warm}`, borderBottom: `1.5px solid ${pal.warm}`, borderLeft: `1.5px solid ${pal.warm}`,borderTop:"none",
        fontSize:"1.2rem",color:pal.ink,lineHeight:1.9}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.4rem",fontWeight:700,
          color:pal.warmT,textAlign:"center",lineHeight:1.6,marginBottom:"0.3rem"}}>
          1+100=101 &nbsp; 2+99=101 &nbsp; 3+98=101 …
        </div>
        <div style={{textAlign:"center",fontFamily:"'Fraunces',serif",fontSize:"clamp(1.75rem,7.2vw,2.3rem)",
          fontWeight:800,color:pal.warmT,letterSpacing:"-0.02em",lineHeight:1.25,marginBottom:"0.8rem"}}>
          50 × 101 = 5050
        </div>
        {/* "there are n/2 such pairs, so the total is always Sₙ =
            n(a₁+aₙ)/2" is false the moment n is odd: there is no n/2-th pair
            and the middle term is left standing. The formula is right, that
            argument for it is not, and the KeyIdea further down this same
            slide states the correct version (S added to S reversed gives n
            copies of a₁+aₙ). The card says that too, so the two agree and
            the "always" is earned. */}
        <div style={{display:"flex",flexDirection:"column",gap:"0.45rem"}}>
          {[
            {c:pal.warm, t:<>{tr(<>Pair the first and last term: they always sum to the same value (a₁+aₙ), and so does every pair you make working inwards. Write the run out twice, forwards under backwards, and you have that value n times over, so <strong style={{whiteSpace:"nowrap"}}>Sₙ = n(a₁+aₙ)/2</strong>.</>, <>Accoppia il primo e l'ultimo termine: sommano sempre allo stesso valore (a₁+aₙ), e così ogni coppia che formi andando verso il centro. Scrivi la fila due volte, in avanti sotto all'indietro, e hai quel valore n volte, quindi <strong style={{whiteSpace:"nowrap"}}>Sₙ = n(a₁+aₙ)/2</strong>.</>)}</>},
            {c:pal.sage, t:<>{tr(<>Pairing works because arithmetic terms move by a fixed <em>step</em>. Geometric terms move by a fixed <em>multiplier</em> instead, so pairing off the ends does not help. That family needs its own trick.</>, <>L'accoppiamento funziona perché i termini aritmetici si muovono di un <em>passo</em> fisso. I termini geometrici invece si muovono di un <em>moltiplicatore</em> fisso, quindi accoppiare gli estremi non aiuta. Quella famiglia ha bisogno di un trucco tutto suo.</>)}</>},
          ].map(({c,t},i)=>(
            <div key={i} style={{padding:"0.6rem 0.85rem",borderRadius:12,borderLeft:`4px solid ${c}`,
              background:dark?`${c}12`:`${c}08`,fontFamily:"'Fraunces',serif",
              fontSize:"1.3rem",color:pal.ink,lineHeight:1.7}}>{t}</div>
          ))}
        </div>
      </div>
    </motion.div>

      </>},
      {cue:tr("Do the shift-and-cancel yourself", "Fai tu lo spostamento e la cancellazione"), node:<>
    {/* What the shift-and-cancel puzzle below is for. */}

    {/* Geometric sum: do the shift-and-cancel trick yourself, and the
        formula lands as the payoff. */}
    <GeoShiftPuzzle dark={dark}/>

      </>},
      {cue:tr("The trick behind both sums", "Il trucco dietro entrambe le somme"), node:<>
    {/* Two sum formulas with two unrelated stories, a boy pairing numbers
        and a row of blocks sliding sideways, read as two tricks. They are
        the same trick: add a transformed copy of S to S, chosen so the
        middle collapses and only the ends are left. That is the idea worth
        carrying, and it is also the idea behind telescoping sums in general.
        Neither formula is changed and neither story is dropped: this names
        what they share. */}
    {/* The beat's cue above already prints this heading, so the card wears
        a label of its own rather than the same words twice. */}
    <KeyIdea dark={dark} col={pal.sand} kicker={tr("one move, two families", "una mossa, due famiglie")}
      reach={<>{tr(<>Any long sum where consecutive terms are related by a fixed rule. Ask what second copy of the sum would make the middle cancel, and the closed form falls out.</>, <>Qualunque somma lunga in cui termini consecutivi sono legati da una regola fissa. Chiediti quale seconda copia della somma farebbe cancellare il centro, e la forma chiusa viene fuori da sola.</>)}</>}>{tr(<>
      Nobody adds a long sum term by term. You pair it with{" "}
      <span style={{color:pal.sandT}}>a transformed copy of itself</span>, chosen so the whole
      middle collapses and only the two ends are left standing.
      </>, <>Nessuno somma una somma lunga termine per termine. La si accoppia con <span style={{color:pal.sandT}}>una copia trasformata di se stessa</span>, scelta in modo che tutto il centro crolli e restino in piedi solo i due estremi.</>)}<div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(215px, 100%), 1fr))",
        gap:"0.5rem",marginTop:"0.85rem"}}>
        {[
          {c:pal.warm, head:tr("Gauss, arithmetic", "Gauss, aritmetica"), op:"S + S reversed",
            body:<>{tr(<>Every column becomes a₁ + aₙ, the same value n times over. Hence <b style={{color:pal.warmT,whiteSpace:"nowrap"}}>Sₙ = n(a₁+aₙ)/2</b>.</>, <>Ogni colonna diventa a₁ + aₙ, lo stesso valore n volte. Quindi <b style={{color:pal.warmT,whiteSpace:"nowrap"}}>Sₙ = n(a₁+aₙ)/2</b>.</>)}</>},
          {c:pal.sage, head:tr("Shift, geometric", "Spostamento, geometrica"), op:"S − rS",
            body:<>{tr(<>Multiply the whole sum by r and subtract: every middle term sits in both copies, so S − rS = a₁ − a₁rⁿ. Divide by 1−r. Hence <b style={{color:pal.sageT}}>Sₙ = a₁(1−rⁿ)/(1−r)</b>.</>, <>Moltiplica tutta la somma per r e sottrai: ogni termine centrale sta in entrambe le copie, quindi S − rS = a₁ − a₁rⁿ. Dividi per 1−r. Quindi <b style={{color:pal.sageT}}>Sₙ = a₁(1−rⁿ)/(1−r)</b>.</>)}</>},
        ].map(({c,head,op,body})=>(
          <div key={head} style={{borderRadius:12,padding:"0.72rem 0.85rem",
            border:`2px solid ${c}`,background:dark?`${c}14`:`${c}09`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
              letterSpacing:"0.07em",textTransform:"uppercase",color:TXT(c, dark)}}>{head}</div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",fontWeight:800,
              color:TXT(c, dark),margin:"0.15rem 0 0.3rem"}}>{op}</div>
            <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.6}}>{body}</div>
          </div>
        ))}
      </div>
      <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.7,
        fontWeight:400,marginTop:"0.7rem"}}>{tr(<>
        The copy is reversed for a sequence built by adding, and shifted for one built by
        multiplying, because that is what makes the middle match up in each case. The geometric
        one needs <b style={{color:pal.sageT}}>r ≠ 1</b>, since dividing by 1−r is the last step.
      </>, <>La copia è rovesciata per una successione costruita sommando, e spostata per una costruita moltiplicando, perché è questo che fa combaciare il centro in ciascun caso. Quella geometrica vuole <b style={{color:pal.sageT}}>r ≠ 1</b>, visto che dividere per 1−r è l'ultimo passo.</>)}</div>
    </KeyIdea>

      </>},
      {cue:tr("Drive it and watch the total", "Guidala e guarda il totale"), node:<>
    {/* Toggle + slider */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.2}}
      whileHover={{boxShadow:dark?`0 8px 28px ${type==="arith"?pal.warm:pal.sage}33`:`0 8px 24px ${type==="arith"?pal.warm:pal.sage}22`}}
      style={{background:dark?"#1a1510":"#faf7f2",
        border:`2px solid ${type==="arith"?pal.warm:pal.sage}44`,
        borderRadius:16,padding:"1.1rem",marginBottom:"0.9rem",
        boxShadow:dark?"0 3px 14px rgba(0,0,0,0.3)":"0 3px 12px rgba(0,0,0,0.06)",
        transition:"border-color 0.3s"}}>

      <div style={{display:"flex",gap:"0.5rem",marginBottom:"0.9rem"}}>
        {[{k:"arith",label:"1+2+3+…",col:pal.warm},{k:"geom",label:"1+2+4+…",col:pal.sage}].map(({k,label,col})=>(
          <motion.button key={k} onClick={()=>{
            setType(k)
            // The geometric slider only runs to 8, so n has to come with it
            // or the thumb pins to the end of the track while the readout
            // beside it still says 12.
            setN(v=>Math.min(v, k==="arith" ? 12 : 8))
            // Switching the series is the one action on this slide that
            // changes what the sum DOES, so it is the one that earns a line.
            coachSay(k==="arith"?"idle":"exploring", k==="arith"
              ? tr("This one grows, but politely. Pair the first term with the last and every pair comes out the same, which is how a nine-year-old beat the whole class.", "Questa cresce, ma con educazione. Accoppia il primo termine con l'ultimo e ogni coppia viene uguale, ed è così che un bambino di nove anni ha battuto tutta la classe.")
              : tr("This one doubles. Doubling sums have a trick of their own: each term is bigger than everything before it put together, by exactly one.", "Questa raddoppia. Le somme che raddoppiano hanno un trucco tutto loro: ogni termine è più grande di tutti quelli prima messi insieme, esattamente di uno."))
          }}
            whileHover={{scale:1.03}} whileTap={{scale:0.96}}
            style={{flex:1,padding:"0.6rem",borderRadius:9,cursor:"pointer",
              border:`2px solid ${type===k?col:pal.bdr}`,
              background:type===k?dark?`${col}22`:`${col}10`:"transparent",
              fontFamily:"'Fraunces',serif",fontSize:"1.12rem",
              color:TXT(type===k?col:pal.ink2, dark),fontWeight:type===k?700:400,
              transition:"background 0.2s, border-color 0.2s, color 0.2s"}}>
            {label}
          </motion.button>
        ))}
      </div>

      <div style={{display:"flex",alignItems:"center",gap:"0.8rem",marginBottom:"0.9rem"}}>
        <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,color:pal.ink,
          display:"flex",alignItems:"center",gap:"0.3rem"}}><span aria-hidden="true">🎚️</span>n =</span>
        <div style={{flex:1}}>
          <PiSlider dark={dark} value={n} onChange={setN} min={1} max={type==="arith"?12:8} step={1}
            color={type==="arith"?pal.warm:pal.sage} trackColor={pal.bdr} ariaLabel="n"/>
        </div>
        <motion.span key={n} initial={{scale:1.3}} animate={{scale:1}} transition={{type:"spring",stiffness:400,damping:15}}
          style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",
          color:TXT(type==="arith"?pal.warmT:pal.sageT, dark),fontWeight:700,minWidth:24,display:"inline-block"}}>{n}</motion.span>
      </div>

      {/* Visual sum */}
      <div style={{display:"flex",gap:"0.3rem",flexWrap:"wrap",marginBottom:"0.8rem"}}>
        {terms.map((v,i)=>(
          <div key={i} style={{padding:"0.3rem 0.6rem",borderRadius:6,
            background:type==="arith"?dark?`${pal.warm}22`:`${pal.warm}0e`
              :dark?`${pal.sage}22`:`${pal.sage}0e`,
            border:`1.5px solid ${type==="arith"?pal.warm:pal.sage}66`,
            fontFamily:"'Fraunces',serif",fontSize:"1.12rem",
            color:TXT(type==="arith"?pal.warmT:pal.sageT, dark),fontWeight:700}}>
            {v}
          </div>
        ))}
      </div>

      {/* Big sum display */}
      {/* A hard "1fr 1fr" readout pair is two ~120px columns on a phone,
          inside a card that is itself only ~250px wide. Subtract 1rem of
          padding either side and a 2.3rem monospace figure has 88px to live
          in, while a five-digit geometric sum needs about 125px and runs out
          of its own card. auto-fit with a 150px floor keeps the side-by-side
          comparison on any screen wide enough to hold it and drops to one
          full-width column below that, which is the only width at which
          these numbers are legible. The caption above each figure is 1rem
          for the same reason. */}
      <motion.div key={`${n}-${type}`} initial={{scale:0.95,opacity:0}} animate={{scale:1,opacity:1}}
        style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(150px, 100%), 1fr))",gap:"0.5rem"}}>
        <div style={{padding:"0.8rem 1rem",borderRadius:12,
          background:dark?`${type==="arith"?pal.warm:pal.sage}18`:`${type==="arith"?pal.warm:pal.sage}0a`,
          border:`2px solid ${type==="arith"?pal.warm:pal.sage}`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
            color:TXT(type==="arith"?pal.warmT:pal.sageT, dark),fontWeight:700,marginBottom:"0.2rem"}}>Sum</div>
          <motion.div key={sum} initial={{scale:1.25}} animate={{scale:1}}
            transition={{type:"spring",stiffness:420,damping:17}}
            style={{fontFamily:"'DM Mono',monospace",fontSize:"clamp(1.75rem,7.2vw,2.3rem)",
            color:TXT(type==="arith"?pal.warmT:pal.sageT, dark),fontWeight:800,lineHeight:1.05}}>{sum}</motion.div>
        </div>
        <div style={{padding:"0.8rem 1rem",borderRadius:12,
          background:dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.03)",
          border:`1px solid ${pal.bdr}`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
            color:pal.sandT,fontWeight:700,marginBottom:"0.2rem"}}>{tr(<>Formula check</>, <>Verifica della formula</>)}</div>
          {/* The card beside this one shows the sum at 2.3rem, and this is
              the formula that has to agree with it. */}
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",
            color:pal.ink,lineHeight:1.6}}>
            {type==="arith"?formula_arith:formula_geom}
          </div>
        </div>
      </motion.div>
    </motion.div>
      </>},
    ]} onDone={()=>setWalked(true)}/>
    {/* THE CLOSING QUESTION USED TO BE ON SCREEN FROM THE FIRST FRAME.
        It is written after the path, which renders its beats one page at
        a time, so while the reader was still looking at the cue for the
        next beat the question underneath was already asking about a card
        they had not opened: "the card above left you with |aₙ − 2| = 1/n"
        with nothing above but an unopened banner. A question is the one
        thing a gate is for, and the gate it wants is having walked the
        path it is about. */}
    {walked && (<>

    {/* `trap` is earned rather than decorative: the slide hands over Sₙ =
        n(a₁+aₙ)/2 and this question withholds aₙ, so the formula looks usable a
        step before it is. */}
    <NumQ dark={dark} topic={tr("Summing an arithmetic run", "Sommare una fila aritmetica")} accent={pal.warm}
      flavour="trap"
      wrongValues={{
        21: tr("21 is 2 + 7 + 12, which is three terms. The question asks for four, and the fourth is 17.", "21 è 2 + 7 + 12, cioè tre termini. La domanda ne chiede quattro, e il quarto è 17."),
        48: tr("48 comes from n(a₁+aₙ)/2 with aₙ taken as 22. 22 is the FIFTH term: a₁ + 4d. The fourth is a₁ + 3d = 17, and the formula wants the last term you are actually adding.", "48 viene da n(a₁+aₙ)/2 prendendo aₙ come 22. 22 è il QUINTO termine: a₁ + 4d. Il quarto è a₁ + 3d = 17, e la formula vuole l'ultimo termine che stai davvero sommando."),
        22: tr("22 is the fifth term of the sequence, not a sum of anything. a₁ + 4d lands past the four terms you were asked about.", "22 è il quinto termine della successione, non la somma di qualcosa. a₁ + 4d arriva oltre i quattro termini che ti sono stati chiesti."),
        17: tr("17 is the fourth term on its own. You found the right end of the run; the question wants everything from 2 up to it added together.", "17 è il quarto termine da solo. Hai trovato l'estremo giusto della fila; la domanda vuole tutto da 2 fino a lui sommato insieme."),
        55: tr("55 is 2 + 7 + 12 + 17 + 17, the last term counted twice. Add the four once each: 2, 7, 12, 17.", "55 è 2 + 7 + 12 + 17 + 17, l'ultimo termine contato due volte. Somma i quattro una volta ciascuno: 2, 7, 12, 17."),
        60: tr("60 is the first five terms, 2 + 7 + 12 + 17 + 22. Stop at the fourth.", "60 sono i primi cinque termini, 2 + 7 + 12 + 17 + 22. Fermati al quarto."),
      }}
      // One sentence. "with one of the ends missing" is the trap this
      // question is built on, announced before the question is read.
      coachTip={tr("n is doing two jobs at once here, and they are off by one. Work out which job the formula wants.", "Qui n fa due lavori insieme, e differiscono di uno. Capisci quale lavoro vuole la formula.")}
      q={<>{tr(<>An arithmetic sequence with{" "}
        <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontSize:"1.85rem",fontWeight:800,color:pal.warmT}}>a₁ = 2</span>{" "}and{" "}
        <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontSize:"1.85rem",fontWeight:800,color:pal.warmT}}>d = 5</span>.{" "}
        What is the <b style={{color:pal.warmT}}>sum of its first four terms</b>?</>, <>Una successione aritmetica con <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontSize:"1.85rem",fontWeight:800,color:pal.warmT}}>a₁ = 2</span> e <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontSize:"1.85rem",fontWeight:800,color:pal.warmT}}>d = 5</span>. Quanto fa la <b style={{color:pal.warmT}}>somma dei suoi primi quattro termini</b>?</>)}</>}
      hint={[
        <>{tr(<>The missing end is one closed form away: build a₄ out of a₁ and d before you touch the sum.</>, <>L'estremo mancante è a una forma chiusa di distanza: costruisci a₄ con a₁ e d prima di toccare la somma.</>)}</>,
        <>{tr(<>Then the pairing formula <strong style={{whiteSpace:"nowrap"}}>Sₙ = n(a₁+aₙ)/2</strong> takes both ends and n = 4.</>, <>Poi la formula dell'accoppiamento <strong style={{whiteSpace:"nowrap"}}>Sₙ = n(a₁+aₙ)/2</strong> prende entrambi gli estremi e n = 4.</>)}</>,
      ]}
      answer="38"
      explanation={<>
        <ExSteps dark={dark} accent={pal.warm} steps={[
          <>{tr(<>Three gaps of 5 from 2 gives the last term, <strong>a₄ = 17</strong>. The run is 2, 7, 12, 17.</>, <>Tre spazi da 5 a partire da 2 danno l'ultimo termine, <strong>a₄ = 17</strong>. La fila è 2, 7, 12, 17.</>)}</>,
          <>{tr(<>Pair the ends: 2 + 17 = 19, and there are four terms, so <strong>S₄ = 4·19/2 = 38</strong>.</>, <>Accoppia gli estremi: 2 + 17 = 19, e ci sono quattro termini, quindi <strong>S₄ = 4·19/2 = 38</strong>.</>)}</>,
          <>{tr(<>Adding the four straight through also gives 38, which is the check. With four hundred terms only one of the two routes is still available.</>, <>Sommare i quattro uno dopo l'altro dà anch'esso 38, che è la verifica. Con quattrocento termini è ancora percorribile solo una delle due strade.</>)}</>,
        ]}/>
      </>}
      takeaway={<>{tr(<>Gauss’s formula needs the last term, so find aₙ from the closed form first, then pair the ends.</>, <>La formula di Gauss vuole l'ultimo termine, quindi trova prima aₙ con la forma chiusa, poi accoppia gli estremi.</>)}</>}
      onAnswer={v=>{if(v){setAns(true);}}}
    />

    {ok&&(
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
        {/* The badge prints the geometric sum as a₁(1−rⁿ)/(1−r), matching
            the puzzle payoff and the KeyIdea directly above. The other form,
            a₁(rⁿ−1)/(r−1), is the same formula, but a reader who has just
            derived one and is handed the other as the thing to remember has
            to stop and check that they agree. */}
        <SlideVerdict dark={dark}/>
        <LevelBadge dark={dark} label="Sₙ = n(a₁+aₙ)/2  ·  Sₙ = a₁(1−rⁿ)/(1−r)"/>
        <Next dark={dark} onClick={next} label={tr("Does a running total settle? →", "Un totale progressivo si assesta? →")}/>
      </motion.div>
    )}
    </>)}
  </>
}

// ── S3: Limits and convergence ────────────────────────────────────────────────
// ── SeqRow ───────────────────────────────────────────────────────────────────
// ONE BEHAVIOUR, ONE ROW, NO NUMBERS ON THE PICTURE. The taxonomy on Seq_S3
// described three runs of numbers in about three hundred words and showed the
// reader nothing: the three behaviours are the whole point of the slide and
// they are far easier to SEE than to read. Each card now carries its own row,
// the same colour as the card, driven by one shared term count underneath all
// three, so the difference between settling, escaping and flipping arrives in
// a glance and the prose underneath only has to say why it matters.
//
// The figures carry no axis numbers on purpose (Simone's rule: numbers inside
// a figure made the (a+b)² picture harder to read, not easier). What marks the
// destination is a dashed line, and only the settling row has one, which is
// exactly the claim: the other two have no destination to draw.
function SeqRow({dark, kind, col, n}) {
  const ref=useRef(null), k=useFigK(ref)
  const lab=axisLabel(dark)
  const bg=dark?"#1a1714":"#ffffff"
  // H leaves room for the label ABOVE the line: at y+30 it fell outside the
  // viewBox and "heading here" was clipped in half.
  const W=330, H=62
  const y=38
  const x0=16, x1=W-16
  const t=TXT(col, dark)
  // where a value sits on this row's own scale
  const sc = kind==="conv" ? {lo:0.78, hi:1.045}
           : kind==="osc"  ? {lo:-1.5,  hi:1.5}
           :                 {lo:0,     hi:6.4}
  const X = v => x0 + ((v - sc.lo)/(sc.hi - sc.lo))*(x1 - x0)
  // the terms themselves, oldest first
  const vals = Array.from({length:n},(_,i)=>(
    kind==="conv"  ? 1 - Math.pow(10,-(i+1))
  : kind==="osc"   ? Math.pow(-1,i)
  :                  i+1
  ))
  const escaped = kind==="diverg" ? vals.filter(v=>v>6.4).length : 0
  const shown = vals.filter(v=>kind!=="diverg" || v<=6.4)
  const said = kind==="conv"
    ? tr(`A single line with ${n} dots on it, each one closer to a dashed line at the right than the one before and none of them reaching it. The gaps between them shrink by a factor of ten each time, so after a few terms the dots are piled against the dashed line as one dark smudge. The dashed line is where the run is heading.`, `Una sola retta con ${n} punti, ognuno più vicino del precedente a una linea tratteggiata a destra e nessuno che la raggiunge. Gli spazi tra loro si riducono di un fattore dieci ogni volta, quindi dopo pochi termini i punti sono ammucchiati contro la linea tratteggiata come un'unica macchia scura. La linea tratteggiata indica dove sta andando la fila.`)
    : kind==="osc"
    ? tr(`A single line with two spots on it, one left of centre and one right of centre, and ${n} dots sharing just those two places: the run lands on one, then the other, then the first again. Nothing is drawn between them and there is no dashed line anywhere, because the run is not heading for a place.`, `Una sola retta con due posti, uno a sinistra del centro e uno a destra, e ${n} punti che si dividono solo quei due posti: la fila cade su uno, poi sull'altro, poi di nuovo sul primo. Tra loro non è disegnato niente e non c'è nessuna linea tratteggiata, perché la fila non è diretta da nessuna parte.`)
    : tr(`A single line with ${Math.min(n,6)} dots marching evenly to the right${escaped?`, and ${escaped} arrow${escaped>1?"s":""} leaving the right-hand edge for the terms that have already walked off the picture`:""}. The dots are evenly spaced rather than crowding, and there is no dashed line, because there is nothing for this run to crowd against.`,
      `Una sola retta con ${Math.min(n,6)} punti che marciano regolari verso destra${escaped?`, e ${escaped===1?"una freccia che esce":`${escaped} frecce che escono`} dal bordo destro per i termini che sono già usciti dal disegno`:""}. I punti sono equidistanti invece di ammucchiarsi, e non c'è nessuna linea tratteggiata, perché non c'è niente contro cui questa fila possa ammucchiarsi.`)
  return <div style={{marginTop:"0.5rem",marginBottom:"0.2rem"}}>
    <svg ref={ref} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={said}
      style={{width:"100%",display:"block"}}>
      {/* the line the run lives on */}
      <line x1={x0} y1={y} x2={x1} y2={y} stroke={lab} strokeWidth={1.6} opacity={0.65}/>
      {/* the destination, and only the settling row has one */}
      {kind==="conv"&&<>
        <line x1={X(1)} y1={y-22} x2={X(1)} y2={y+16} stroke={t} strokeWidth={2.2}
          strokeDasharray="5 3" opacity={1}/>
        <text x={X(1)} y={y-25} fontSize={figPx(11.8,k,11.8)} fontWeight={800} textAnchor="end"
          fontFamily="'DM Mono',monospace" fill={t} {...figHalo(bg)}>{tr(<>heading here</>, <>diretta qui</>)}</text>
      </>}
      {/* the terms: the newest one filled, the ones behind it fading back */}
      {shown.map((v,i)=>{
        const fresh = i===shown.length-1
        // A trail that fades to 0.2 vanishes against paper, so the oldest
        // term still reads: the run has to be visible as a run.
        return <circle key={i} cx={X(v)} cy={y} r={fresh?6.5:4.6} fill={t}
          opacity={fresh?1:0.42+0.38*(i/Math.max(1,shown.length-1))}/>
      })}
      {/* a term that has walked off the edge is drawn leaving it */}
      {escaped>0&&<g>
        <line x1={x1-18} y1={y} x2={x1} y2={y} stroke={t} strokeWidth={2.4} strokeLinecap="round"/>
        <polygon points={`${x1},${y} ${x1-9},${y-5} ${x1-9},${y+5}`} fill={t}/>
        <text x={x1-4} y={y-16} fontSize={figPx(11.8,k,11.8)} fontWeight={800} textAnchor="end"
          fontFamily="'DM Mono',monospace" fill={t} {...figHalo(bg)}>
          {tr(<>{escaped} already past the edge
        </>, <>{escaped} già oltre il bordo</>)}</text>
      </g>}
      {/* the two places an oscillating run is allowed to be */}
      {kind==="osc"&&<>
        {[-1,1].map(v=>(
          <line key={v} x1={X(v)} y1={y-12} x2={X(v)} y2={y+12} stroke={lab} strokeWidth={1.2} opacity={0.6}/>
        ))}
        {/* the hop, drawn once, so two dots read as a run and not as a pair */}
        <path d={`M ${X(-1)} ${y-13} Q ${X(0)} ${y-30} ${X(1)} ${y-13}`} fill="none"
          stroke={t} strokeWidth={1.6} opacity={0.5} strokeDasharray="3 3"/>
        <text x={X(0)} y={y-25} fontSize={figPx(11.8,k,11.8)} fontWeight={800} textAnchor="middle"
          fontFamily="'DM Mono',monospace" fill={t} {...figHalo(bg)}>{tr(<>two places, for ever</>, <>due posti, per sempre</>)}</text>
      </>}
    </svg>
  </div>
}

function Seq_S3({next, dark}) {
  const pal = P(dark)
  // See the note beside this slide’s closing question.
  const [walked, setWalked] = useState(false)
  const [N, setN] = useState(4)
  // Drives the three behaviour rows in the taxonomy cards. Separate from N,
  // which belongs to the margin panel further down the slide.
  const [terms, setTerms] = useState(3)
  const [ans, setAns] = useState(null)
  const ok = ans === 1
  // The three-row panel below used to print each row's verdict beside its
  // terms from the moment it appeared, so the slider only ever redrew an
  // answer already on the page: press a control, the picture agrees, nothing
  // is learned. The reader calls it first, which of the three ends up at a
  // single number, and the verdicts and the live gap readouts unlock on that
  // commitment. The terms themselves stay visible throughout, because they
  // are the evidence the call is made from.
  const [called, setCalled] = useState(null) // null | "conv" | "diverg" | "osc"
  // Dealt once per mount, like every option list in the app. Each row is keyed
  // by its own `key`, so the deal moves the position on screen and nothing
  // else: the converging sequence stops being the row written first.
  const [dealSeq] = useState(()=>{const idx=[0,1,2];for(let i=2;i>0;i--){const j=Math.floor(Math.random()*(i+1));[idx[i],idx[j]]=[idx[j],idx[i]]};return idx})

  // Three sequences: convergent, divergent, oscillating
  const seqs = {
    conv:  Array.from({length:N},(_,i)=>1/Math.pow(2,i+1)),
    diverg:Array.from({length:N},(_,i)=>i+1),
    osc:   Array.from({length:N},(_,i)=>Math.pow(-1,i)),
  }


  // Pi watched this question in silence before. A miss now brings a real
  // hand on the first attempt, because a second blind guess teaches nothing.
  const pi = useCoachCompanion({ dark, wrongThreshold: 1 })

  return <>
    <CoachTakeover {...pi.takeoverProps}/>
    <SlideIntro dark={dark} beats={[
      { mood:"thinking", eyebrow:"Coach Pi",
        text:tr("Some settle. Some run off. Some flip back and forth for ever and never decide.", "Alcune si assestano. Alcune scappano via. Alcune oscillano avanti e indietro per sempre e non si decidono mai.") },
    ]}/>
    {/* A route: one beat at a time, the way on says where it goes, and
        nothing the reader has not reached yet sits below them. */}
    <Path stack dark={dark} col={pal.sage} beats={[
      {node:<>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={pal.warm}>{tr(<>Limits of sequences</>, <>Limiti di successioni</>)}</SlideEyebrow>
      {/* The slide before this one is about summing a run, this one is about
          where a run ends up, and the join is what the next slide lives on:
          a running total is itself a sequence. Saying it here makes S3 a
          consequence of S2 instead of a fresh start, and makes "an infinite
          sum converges" mean something by the time S4 needs it.
          "Every running total you just built" credited the reader with work
          nobody has to do to get here: Gauss's pairing on S2 is finished
          text under a button. The claim is about running totals in general,
          so it is stated that way. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",fontWeight:700,color:pal.ink,marginBottom:"0.4rem"}}>{tr(<>
        Stop a sum after n terms and that running total is itself a term in a new sequence.
      </>, <>Ferma una somma dopo n termini e quel totale progressivo è a sua volta un termine di una nuova successione.</>)}</div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.9rem,8vw,2.6rem)",fontWeight:800,letterSpacing:"-0.015em",
        color:pal.warmT,lineHeight:1.2,marginBottom:"0.95rem"}}>{tr(<>
        Does it settle, or run forever?
      </>, <>Si assesta, o corre per sempre?</>)}</div>
    </motion.div>

    {/* THE TAXONOMY USED TO ARRIVE AS TWO COLOURED DEFINITION CARDS:
        "Converges — terms get arbitrarily close to L and stay there" beside
        "Diverges — escapes to infinity or flips for ever". Two words with
        their meanings attached, to be taken and remembered, before the
        reader has met a single case that makes the distinction necessary.
        Simone's rule for the whole project: a curious person asks why a
        thing exists BEFORE accepting what it says. So the three behaviours
        come first, in numbers the reader can look at, the difference
        between them is pointed out, and only then is the pair of names
        handed over as shorthand for something already seen. Nothing is
        withheld, the same two definitions are here, but they arrive as
        the answer to a question rather than as vocabulary. */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.2,duration:0.4}}
      style={{marginBottom:"1rem"}}>
      <p style={{fontSize:"1.3rem",lineHeight:1.68,color:pal.ink,margin:"0 0 0.9rem"}}>{tr(<>
        Before any names: look at what a run of numbers can actually do when it never stops.
        Three of them, and <b style={{color:pal.sandT,fontWeight:800}}>the difference between them decides everything in this chapter</b>.
      </>, <>Prima di qualunque nome: guarda che cosa può fare davvero una fila di numeri quando non si ferma mai. Tre file, e <b style={{color:pal.sandT,fontWeight:800}}>la differenza tra loro decide tutto in questo capitolo</b>.</>)}</p>
      <div style={{display:"flex",flexDirection:"column",gap:"0.75rem",marginBottom:"0.95rem"}}>
        {[
          {col:pal.sage, kind:"conv", nums:"0.9,  0.99,  0.999,  0.9999,  …",
           say:<>{tr(<>Never stops changing. And you know exactly where it is going, and could bet
             money on it: <b style={{color:pal.sageT}}>1</b>. The numbers never arrive, but the
             destination is not in doubt for a second.</>, <>Non smette mai di cambiare. Eppure sai esattamente dove va, e potresti scommetterci dei soldi: <b style={{color:pal.sageT}}>1</b>. I numeri non arrivano mai, ma la destinazione non è in dubbio nemmeno per un secondo.</>)}</>},
          {col:pal.warm, kind:"diverg", nums:"1,  2,  3,  4,  5,  …",
           say:<>{tr(<>Also never stops changing, and this time there is nothing to bet on. Name any
             number you like and this run walks past it and keeps going. There is no
             destination to miss.</>, <>Anche questa non smette mai di cambiare, e stavolta non c'è niente su cui scommettere. Nomina un numero qualsiasi e questa fila lo supera e va avanti. Non c'è nessuna destinazione da mancare.</>)}</>},
          {col:pal.sand, kind:"osc", nums:"1,  −1,  1,  −1,  1,  …",
           say:<>{tr(<>And this one neither settles nor escapes. It simply{" "}
             <b style={{color:pal.sandT}}>refuses to decide</b>, for ever. Ask where it is
             heading and the question has no answer, though nothing about it is getting large.</>, <>E questa né si assesta né scappa. Semplicemente <b style={{color:pal.sandT}}>si rifiuta di decidere</b>, per sempre. Chiediti dove è diretta e la domanda non ha risposta, anche se niente in lei sta diventando grande.</>)}</>},
        ].map(({col,kind,nums,say},i)=>(
          <motion.div key={i} initial={{opacity:0,x:-8}} animate={{opacity:1,x:0}}
            transition={{delay:0.3+i*0.12}}
            style={{borderLeft:`4px solid ${col}`,paddingLeft:"0.85rem"}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:800,
              color:TXT(col, dark),marginBottom:"0.25rem",overflowWrap:"anywhere"}}>{nums}</div>
            {/* the behaviour, drawn, between the numbers and the sentence */}
            <SeqRow dark={dark} kind={kind} col={col} n={terms}/>
            <div className="kaus-prose" style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.62}}>{say}</div>
          </motion.div>
        ))}
        {/* ONE CONTROL FOR ALL THREE ROWS. The three behaviours only separate
            when the run is allowed to go on, so the reader lengthens all three
            at once and watches which of them is going anywhere. */}
        <div style={{padding:"0.7rem 0.9rem",borderRadius:12,
          border:`1.5px solid ${pal.bdr}`,background:dark?"rgba(0,0,0,0.18)":"#fffdf8"}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
            letterSpacing:"0.08em",textTransform:"uppercase",color:pal.ink2,
            marginBottom:"0.45rem"}}>{tr(<>
            Let all three run on
          </>, <>Lasciale correre tutte e tre</>)}</div>
          <PiSlider dark={dark} value={terms} onChange={setTerms} min={1} max={9} step={1}
            color={pal.sage} ariaLabel={tr("how many terms of each run are drawn", "quanti termini di ogni fila sono disegnati")}
            valueText={tr(`${terms} ${terms===1?"term":"terms"}`, `${terms} ${terms===1?"termine":"termini"}`)}/>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
            lineHeight:1.6,marginTop:"0.45rem"}}>
            {terms<3
              ? <>{tr(<>Two terms in, all three look like the same kind of thing. Keep going.</>, <>Due termini, e tutte e tre sembrano lo stesso tipo di cosa. Vai avanti.</>)}</>
              : terms<6
              ? <>{tr(<>The first is already crowding its dashed line. The second has not slowed down
                  once, and the third has been to both of its places twice.</>, <>La prima si sta già ammucchiando contro la sua linea tratteggiata. La seconda non ha rallentato nemmeno una volta, e la terza è stata in entrambi i suoi posti due volte.</>)}</>
              : <>{tr(<>Only the top row is getting anywhere. The middle one has run off the picture,
                  and the bottom one has used up its whole life on two spots.</>, <>Solo la fila in alto sta arrivando da qualche parte. Quella in mezzo è scappata fuori dal disegno, e quella in basso ha speso tutta la sua vita su due posti.</>)}</>}
          </div>
        </div>
      </div>
      <p style={{fontSize:"1.3rem",lineHeight:1.68,color:pal.ink,margin:"0 0 0.9rem"}}>{tr(<>
        So <i>goes on for ever</i> is not one behaviour. <b style={{color:pal.sandT,fontWeight:800}}>Only the first of the three lets you write a single number at the end of the run and call it the answer</b>, and that is the
        only thing anybody actually wants from an infinite process. That is why the split
        exists, and why it is cut exactly there.
      </>, <>Quindi <i>va avanti per sempre</i> non è un comportamento solo. <b style={{color:pal.sandT,fontWeight:800}}>Solo la prima delle tre ti permette di scrivere un numero alla fine della fila e chiamarlo la risposta</b>, ed è l'unica cosa che qualcuno voglia davvero da un processo infinito. Ecco perché esiste la divisione, e perché è tagliata esattamente lì.</>)}</p>
      <p style={{fontSize:"1.3rem",lineHeight:1.68,color:pal.ink,margin:0}}>{tr(<>
        The first case is called <b style={{color:pal.sageT}}>convergent</b>, and the number it
        settles on is written <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",color:pal.sageT,
        fontWeight:700}}>lim aₙ = L</span>. Everything else is called{" "}
        <b style={{color:TXT("#A32D2D", dark)}}>divergent</b>, not because the other two
        resemble each other, they plainly do not, but because neither of them hands you a
        number, and from the point of view of the question being asked that is all that
        matters about them.
      </>, <>Il primo caso si chiama <b style={{color:pal.sageT}}>convergente</b>, e il numero su cui si assesta si scrive <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",color:pal.sageT,
        fontWeight:700}}>lim aₙ = L</span>. Tutto il resto si chiama <b style={{color:TXT("#A32D2D", dark)}}>divergente</b>, non perché gli altri due si somiglino, chiaramente non si somigliano, ma perché nessuno dei due ti dà un numero, e dal punto di vista della domanda che si sta facendo è tutto quello che conta di loro.</>)}</p>
      {/* AND THE QUESTION THE TOP ROW HAS JUST PUT IN THE READER'S HEAD.
          0.9, 0.99, 0.999 is the chapter's own opening example, and this
          slide has just said in so many words that the numbers never arrive.
          Anybody who has ever met 0.999... = 1, which is most people, is now
          holding what looks like a flat contradiction with the most famous
          claim in school mathematics. It is not one, and the resolution is
          exactly the distinction this slide has spent four screens building:
          a term of the list and the number the list converges to are two
          different objects. Answering it here costs a paragraph and makes the
          distinction sharper rather than softer. _TEACHING_STANDARD rule 13. */}
      <p style={{fontSize:"1.3rem",lineHeight:1.72,color:pal.ink,margin:"0.9rem 0 0"}}>{tr(<>
        You have probably had an argument about this one. Somebody told you once that{" "}
        <b style={{fontFamily:"'DM Mono',monospace",color:pal.sageT}}>0.999… = 1</b>, exactly,
        and the top row above has just said in plain words that the numbers never arrive. Both
        are true, and they are not even talking about the same thing.
      </>, <>Probabilmente su questa hai già discusso. Qualcuno una volta ti ha detto che <b style={{fontFamily:"'DM Mono',monospace",color:pal.sageT}}>0,999… = 1</b>, esattamente, e la fila in alto qui sopra ha appena detto chiaro e tondo che i numeri non arrivano mai. Sono vere entrambe, e non parlano nemmeno della stessa cosa.</>)}</p>
      {/* Sixteen lines in one block. The claim and the resolution are two
          different beats and they are now two paragraphs. */}
      <p style={{fontSize:"1.3rem",lineHeight:1.72,color:pal.ink,margin:"0.6rem 0 0"}}>
        {tr(<><b style={{color:pal.sageT,fontWeight:800}}>No term of that list is 1</b>: there are
        nines all the way down, and every single one of them falls short. But 0.999… is not a
        term of the list. It is the <i>limit</i> of it, the one number the list converges to,
        and that number is 1 and nothing else.
      </>, <><b style={{color:pal.sageT,fontWeight:800}}>Nessun termine di quella lista è 1</b>: ci sono nove fino in fondo, e ognuno di loro resta corto. Ma 0,999… non è un termine della lista. È il suo <i>limite</i>, l'unico numero a cui la lista converge, e quel numero è 1 e nient'altro.</>)}</p>
      <p style={{fontSize:"1.3rem",lineHeight:1.72,color:pal.ink,margin:"0.6rem 0 0"}}>
        {/* The restatement that stood here, "two objects wearing one costume:
            an endless list of numbers that each fall short, and the single
            number they are closing on", is the paragraph above said twice.
            The antithesis under it is the sharp version, so it leads. */}
        {tr(<><b style={{fontWeight:800}}>Never arrives</b> is about the list.{" "}
        <b style={{fontWeight:800}}>Equals 1</b> is about the limit. Keeping those two apart is
        the one habit this chapter is really teaching, and almost everything that sounds
        paradoxical about infinity turns out to be somebody mixing them up.
      </>, <><b style={{fontWeight:800}}>Non arriva mai</b> riguarda la lista. <b style={{fontWeight:800}}>È uguale a 1</b> riguarda il limite. Tenere separate queste due cose è l'unica abitudine che questo capitolo insegna davvero, e quasi tutto quello che sembra paradossale sull'infinito si rivela qualcuno che le confonde.</>)}</p>
    </motion.div>

      </>},
      {// A CLEAN PAGE STARTS HERE. Everything above this point is the taxonomy
    // of what a sequence can do, and this is the ε claim: a new concept that
    // opens with "not the terms get small, it is a gap you can beat on
    // demand" and does not look back at the taxonomy once. Checked rather
    // than assumed: not one backward reference in the whole stretch, where
    // every other beat in this chapter carries two to five. Carrying four
    // screens of finished material into it costs the reader the clean page
    // and buys them nothing to re-read.
    fresh:true, cue:tr("What convergence really claims", "Che cosa afferma davvero la convergenza"), node:<>
    {/* "Converges" asserted by two coloured cards and demonstrated by a
        shrinking readout is persuasive, and is not an argument. Convergence
        is a statement about an inequality being satisfiable, and once the
        gap |aₙ − L| is written down explicitly you can SOLVE for the n that
        beats any margin. That turns the claim from something to believe into
        something you can produce on demand, which is what makes the subject
        rigorous rather than suggestive. The worked case below is the exact
        sequence the question at the bottom of this slide asks about. */}
    {/* THE CARD'S KICKER WAS THE SAME STRING AS THE BEAT'S CUE, so the
        reader saw "What convergence really claims" printed twice, once as
        the way on and once as the card's own eyebrow directly under it. */}
    <KeyIdea dark={dark} col={pal.sage} kicker={tr("the gap, not the terms", "lo scarto, non i termini")}
      reach={<>{tr(<>Whenever <i>it gets closer and closer</i> is not good enough: proving a limit, or showing that a plausible-looking one is wrong. The gap is the only thing you ever have to examine.</>, <>Ogni volta che <i>si avvicina sempre di più</i> non basta: dimostrare un limite, o mostrare che uno che sembra plausibile è sbagliato. Lo scarto è l'unica cosa che devi mai esaminare.</>)}</>}>{tr(<>
      Not <i>the terms get small</i>. The real claim is about a{" "}
      <span style={{color:pal.sageT}}>gap you can beat on demand</span>.
      </>, <>Non <i>i termini diventano piccoli</i>. L'affermazione vera riguarda uno <span style={{color:pal.sageT}}>scarto che puoi battere a richiesta</span>.</>)}<div style={{textAlign:"center",padding:"0.9rem 0.7rem",borderRadius:12,marginTop:"0.6rem",
        background:dark?`${pal.sage}16`:`${pal.sage}0b`,border:`1.5px solid ${pal.sage}66`}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.5rem",fontWeight:800,
          color:pal.ink,lineHeight:1.5}}>{tr(<>
          name any margin ε &gt; 0 &nbsp;→&nbsp; <span style={{color:pal.sageT}}>|aₙ − L| &lt; ε</span> from some n onward
        </>, <>nomina un margine qualsiasi ε {">"} 0  →  <span style={{color:pal.sageT}}>|aₙ − L| {"<"} ε</span> da un certo n in poi</>)}</div>
      </div>
      <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.7,
        fontWeight:400,marginTop:"0.75rem",marginBottom:"0.8rem"}}>{tr(<>
        And for a sequence with a closed form you do not have to take that on trust: rewrite the
        term so the gap is visible, then solve the inequality for n.
      </>, <>E per una successione con una forma chiusa non devi fidarti sulla parola: riscrivi il termine in modo che lo scarto si veda, poi risolvi la disequazione in n.</>)}</div>
      {[
        {n:"1", c:pal.warm, t:<>{tr(<>Take <b style={{color:pal.warmT,fontFamily:"'DM Mono',monospace"}}>aₙ = (2n+1)/n</b>. Split the fraction: it is <b style={{color:pal.warmT,fontFamily:"'DM Mono',monospace"}}>2 + 1/n</b>.</>, <>Prendi <b style={{color:pal.warmT,fontFamily:"'DM Mono',monospace"}}>aₙ = (2n+1)/n</b>. Spezza la frazione: è <b style={{color:pal.warmT,fontFamily:"'DM Mono',monospace"}}>2 + 1/n</b>.</>)}</>},
        {n:"2", c:pal.sand, t:<>{tr(<>So the gap to 2 is not approximately anything. It is exactly <b style={{color:pal.sandT,fontFamily:"'DM Mono',monospace"}}>|aₙ − 2| = 1/n</b>.</>, <>Quindi lo scarto da 2 non è approssimativamente niente. È esattamente <b style={{color:pal.sandT,fontFamily:"'DM Mono',monospace"}}>|aₙ − 2| = 1/n</b>.</>)}</>},
        {n:"3", c:pal.sage, t:<>{tr(<>Want the gap under 0.001? Solve 1/n &lt; 0.001, so take <b style={{color:pal.sageT,fontFamily:"'DM Mono',monospace"}}>n &gt; 1000</b>. Under any ε at all? Take <b style={{color:pal.sageT,fontFamily:"'DM Mono',monospace"}}>n &gt; 1/ε</b>.</>, <>Vuoi lo scarto sotto 0,001? Risolvi 1/n {"<"} 0,001, quindi prendi <b style={{color:pal.sageT,fontFamily:"'DM Mono',monospace"}}>n {">"} 1000</b>. Sotto un ε qualsiasi? Prendi <b style={{color:pal.sageT,fontFamily:"'DM Mono',monospace"}}>n {">"} 1/ε</b>.</>)}</>},
      ].map(({n,c,t},i)=>(
        <div key={n} style={{display:"flex",gap:"0.75rem",alignItems:"flex-start",
          marginTop:i?"0.5rem":0}}>
          <div style={{width:26,height:26,borderRadius:"50%",background:whiteOn(c),color:"#fff",
            flexShrink:0,display:"flex",alignItems:"center",justifyContent:"center",
            fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800}}>{n}</div>
          <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.65,fontWeight:400}}>{t}</div>
        </div>
      ))}
      {/* "the gap to any candidate L never gets below 1" is false, and
          falsest at the one L a reader would try: take L = 1 and every odd
          term has gap 0. What is true is that whichever L you name, one of
          the two values stays a full 1 away and recurs for ever, which is
          what kills the limit. Same length, and an argument rather than a
          slogan that happens to sound like one. */}
      <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.7,
        fontWeight:400,marginTop:"0.8rem"}}>{tr(<>
        There is no margin left that you could name and I could not answer, so the limit is 2,
        and it is <b style={{color:pal.sageT}}>proved</b> rather than observed. A divergent
        sequence fails exactly here: name any candidate L for 1, −1, 1, −1 and one of those two
        values is at least <b style={{color:pal.sandT}}>1</b> away from it, and that value keeps
        coming back for ever.
      </>, <>Non resta nessun margine che tu possa nominare e a cui io non sappia rispondere, quindi il limite è 2, ed è <b style={{color:pal.sageT}}>dimostrato</b> invece che osservato. Una successione divergente cade proprio qui: nomina un qualsiasi L candidato per 1, −1, 1, −1 e uno di quei due valori dista almeno <b style={{color:pal.sandT}}>1</b> da lui, e quel valore continua a tornare per sempre.</>)}</div>
    </KeyIdea>

      </>},
      {cue:tr("Drive the gap under a margin yourself", "Porta tu lo scarto sotto un margine"), node:<>
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.2}}
      whileHover={{boxShadow:dark?`0 8px 28px ${pal.sage}33`:`0 8px 24px ${pal.sage}22`}}
      style={{background:dark?"#1a1510":"#faf7f2",
        border:`2px solid ${pal.sage}44`,borderRadius:16,padding:"1.1rem",marginBottom:"0.9rem",
        boxShadow:dark?"0 3px 14px rgba(0,0,0,0.3)":"0 3px 12px rgba(0,0,0,0.06)"}}>
      {/* The three rows are a comparison, and this says what the comparison
          settles. */}
      {/* The commitment this panel takes. A verdict printed beside its own
          row from the start means the slider redraws a conclusion the reader
          has already been handed, and there is nothing left to find out. The
          call is made from the terms alone; the verdicts and the live gaps
          unlock behind it. */}
      {!called ? (
        <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
          style={{borderRadius:12,padding:"0.9rem 1rem",marginBottom:"0.9rem",
            border:`2px solid ${pal.sage}`,background:dark?`${pal.sage}16`:`${pal.sage}0b`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
            letterSpacing:"0.12em",textTransform:"uppercase",color:pal.sageT,marginBottom:"0.45rem"}}>{tr(<>
            Call it first
          </>, <>Dillo prima</>)}</div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
            lineHeight:1.55,marginBottom:"0.8rem"}}>{tr(<>
            One of these three ends up at a single number. <b style={{color:pal.sageT}}>Say which, before you look.</b></>, <>Una di queste tre finisce su un solo numero. <b style={{color:pal.sageT}}>Di' quale, prima di guardare.</b></>)}
          </div>
          <div style={{display:"grid",gap:"0.5rem",
            gridTemplateColumns:"repeat(auto-fit,minmax(min(150px, 100%), 1fr))"}}>
            {dealSeq.map(o=>[
              {key:"conv",  label:"1/2, 1/4, 1/8, …", col:pal.sage},
              {key:"diverg",label:"1, 2, 3, 4, …",    col:"#A32D2D"},
              {key:"osc",   label:"1, −1, 1, −1, …",  col:pal.sand},
            ][o]).map(({key,label,col})=>(
              <motion.button key={key} whileHover={{y:-3,scale:1.03,boxShadow:`0 8px 20px ${col}44`}}
                whileTap={{scale:0.96}}
                onClick={()=>{ playSound(key==="conv"?"discover":"wrong"); setCalled(key) }}
                style={{padding:"0.75rem 0.8rem",borderRadius:12,cursor:"pointer",
                  border:`2px solid ${col}`,background:dark?`${col}1a`:`${col}0d`,
                  fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:700,color:TXT(col, dark)}}>
                {label}
              </motion.button>
            ))}
          </div>
        </motion.div>
      ) : (
        <motion.div initial={{opacity:0,y:-5}} animate={{opacity:1,y:0}}
          style={{borderRadius:12,padding:"0.85rem 1rem",marginBottom:"0.9rem",
            borderLeft:`5px solid ${called==="conv"?pal.sage:"#A32D2D"}`,
            background:called==="conv"?(dark?`${pal.sage}16`:`${pal.sage}0b`)
              :(dark?"rgba(163,45,45,0.15)":"rgba(163,45,45,0.11)"),
            fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.65}}>
          {called==="conv"
            ? <>{tr(<>Right, and for a sharp reason: it is the only one of the three whose distance from a fixed number can be made <b style={{color:pal.sageT}}>as small as you like</b>. Push the terms up and watch the other two refuse.</>, <>Giusto, e per un motivo preciso: è l'unica delle tre la cui distanza da un numero fisso si può rendere <b style={{color:pal.sageT}}>piccola quanto vuoi</b>. Aumenta i termini e guarda le altre due rifiutarsi.</>)}</>
            : <>{tr(<>Not that one. Push the terms up and compare the three readouts: only one of them is being squeezed towards <b style={{color:pal.sageT}}>nothing</b>, and being squeezed towards nothing is what having a destination looks like from close up.</>, <>Non quella. Aumenta i termini e confronta le tre letture: solo una viene schiacciata verso il <b style={{color:pal.sageT}}>niente</b>, ed essere schiacciati verso il niente è l'aspetto che ha, da vicino, avere una destinazione.</>)}</>}
        </motion.div>
      )}
      <ActionPill dark={dark} col={pal.sage} icon="→" axis="x">{tr(<>Add more terms</>, <>Aggiungi termini</>)}</ActionPill>
      <div style={{display:"flex",alignItems:"center",gap:"0.8rem",marginBottom:"0.9rem"}}>
        {tr(<><span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,color:pal.ink,
          display:"flex",alignItems:"center",gap:"0.3rem"}}><span aria-hidden="true">🎚️</span>terms =</span></>, <><span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,color:pal.ink,
          display:"flex",alignItems:"center",gap:"0.3rem"}}><span aria-hidden="true">🎚️</span>termini =</span></>)}
        <div style={{flex:1}}>
          <PiSlider dark={dark} value={N} onChange={setN} min={3} max={12} step={1}
            color={pal.sage} trackColor={pal.bdr} ariaLabel={tr("terms", "termini")}/>
        </div>
        <motion.span key={N} initial={{scale:1.3}} animate={{scale:1}} transition={{type:"spring",stiffness:400,damping:15}}
          style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",
          color:pal.sageT,fontWeight:700,minWidth:24,display:"inline-block"}}>{N}</motion.span>
      </div>

      <div style={{display:"flex",flexDirection:"column",gap:"0.6rem"}}>
        {/* A static verdict chip ("converges → 0") next to a list of numbers
            is a label rather than something happening. Every row carries ONE
            live quantity that the terms slider above drives, and each
            quantity is the thing its own verdict is about: the gap to the
            limit for the convergent one, the newest term for the runaway
            one, the unchanging distance between the two values for the
            flipper. Add terms and the three numbers move in three different
            ways. */}
        {[
          {key:"conv",  label:"1/2, 1/4, 1/8, …",col:pal.sage,  verdict:tr("converges → 0", "converge → 0"),   arrow:"↘ 0",
           statLab:"|aₙ − 0|", stat:seqs.conv[N-1].toFixed(5), sub:tr("and still falling", "e scende ancora")},
          {key:"diverg",label:"1, 2, 3, 4, …",   col:"#A32D2D", verdict:tr("diverges → ∞", "diverge → ∞"),    arrow:"↗ ∞",
           statLab:tr("newest term", "termine più recente"), stat:String(seqs.diverg[N-1]), sub:tr("nothing above it, ever", "niente sopra di lui, mai")},
          {key:"osc",   label:"1, −1, 1, −1, …", col:pal.sand,  verdict:tr("diverges (oscill.)", "diverge (oscill.)"),arrow:"↕",
           statLab:tr("gap between the two values", "scarto tra i due valori"), stat:"2", sub:tr("never narrows", "non si restringe mai")},
        ].map(({key,label,col,verdict,arrow,statLab,stat,sub})=>(
          <div key={key} style={{borderRadius:12,overflow:"hidden",border:`1.5px solid ${col}44`}}>
            <div style={{background:dark?`${col}18`:`${col}0a`,
              padding:"0.55rem 0.9rem",display:"flex",justifyContent:"space-between",alignItems:"center",
              gap:"0.5rem",flexWrap:"wrap"}}>
              <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:TXT(col, dark),fontWeight:700}}>{label}</span>
              {called&&(
                <motion.span initial={{opacity:0,x:6}} animate={{opacity:1,x:0}}
                  style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
                    color:TXT(col, dark),fontWeight:700}}>{verdict}</motion.span>
              )}
            </div>
            <div style={{padding:"0.5rem 0.9rem",display:"flex",gap:"0.4rem",flexWrap:"wrap"}}>
              {seqs[key].map((v,i)=>(
                <span key={i} style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
                  color:pal.ink,padding:"0.2rem 0.5rem",borderRadius:6,
                  background:dark?"rgba(255,255,255,0.05)":"rgba(0,0,0,0.04)"}}>
                  {v}
                </span>
              ))}
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",
                color:TXT(col, dark),fontWeight:700,alignSelf:"center"}}>{called?arrow:"…"}</span>
            </div>
            {called&&(
              <motion.div initial={{opacity:0,y:-4}} animate={{opacity:1,y:0}}
                style={{padding:"0 0.9rem 0.6rem",display:"flex",alignItems:"baseline",
                justifyContent:"space-between",gap:"0.6rem",flexWrap:"wrap"}}>
                {/* The label is what says WHICH quantity the big number is,
                    so it cannot be caption-sized. */}
                <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",color:pal.ink2}}>{statLab}</span>
                <span style={{display:"flex",alignItems:"baseline",gap:"0.5rem"}}>
                  <motion.span key={stat} initial={{scale:1.25}} animate={{scale:1}}
                    transition={{type:"spring",stiffness:420,damping:17}}
                    style={{display:"inline-block",fontFamily:"'DM Mono',monospace",
                      fontSize:"1.7rem",fontWeight:800,color:TXT(col, dark)}}>{stat}</motion.span>
                  <span style={{fontSize:"1.2rem",color:pal.ink2}}>{sub}</span>
                </span>
              </motion.div>
            )}
          </div>
        ))}
      </div>
    </motion.div>
      </>},
    ]} onDone={()=>setWalked(true)}/>
    {/* THE CLOSING QUESTION USED TO BE ON SCREEN FROM THE FIRST FRAME.
        It is written after the path, which renders its beats one page at
        a time, so while the reader was still looking at the cue for the
        next beat the question underneath was already asking about a card
        they had not opened: "the card above left you with |aₙ − 2| = 1/n"
        with nothing above but an unopened banner. A question is the one
        thing a gate is for, and the gate it wants is having walked the
        path it is about. */}
    {walked && (<>

    {/* Inside the gate, because the card above is where "limit plus gap"
        comes from and the slide could otherwise be finished without it.
        The ask is not the card's conclusion read back: the card derives
        |aₙ − 2| = 1/n, and the question is what that gap costs for a
        margin the card never mentions. */}
    <MCQ dark={dark} topic={tr("Driving the gap under a margin", "Portare lo scarto sotto un margine")} accent={pal.sage}
      flavour="prove"
      coachTip={tr("This is not a question about the limit. It is a question about the gap, and the gap is already written out above.", "Questa non è una domanda sul limite. È una domanda sullo scarto, e lo scarto è già scritto qui sopra.")}
      q={<>{tr(<>The card above left you with{" "}
        <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontSize:"1.7rem",fontWeight:800,color:pal.warmT,
          display:"inline-block",padding:"0 0.15em"}}>|aₙ − 2| = 1/n</span>.{" "}
        <b style={{color:pal.sageT}}>From which n onwards is every term within 0.002 of the limit?</b></>, <>La scheda qui sopra ti ha lasciato con <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontSize:"1.7rem",fontWeight:800,color:pal.warmT,
          display:"inline-block",padding:"0 0.15em"}}>|aₙ − 2| = 1/n</span>. <b style={{color:pal.sageT}}>Da quale n in poi ogni termine dista meno di 0,002 dal limite?</b></>)}</>}
      hint={[
        <>{tr(<>Write the demand down as an inequality in n: you want 1/n to be smaller than 0.002.</>, <>Scrivi la richiesta come una disequazione in n: vuoi che 1/n sia più piccolo di 0,002.</>)}</>,
        <>{tr(<>Turn it over. 1/n &lt; 0.002 is the same demand as n &gt; 1/0.002, and then take the first whole number past it.</>, <>Girala. 1/n {"<"} 0,002 è la stessa richiesta di n {">"} 1/0,002, e poi prendi il primo numero intero oltre.</>)}</>,
      ]}
      options={["501","500","2000","200"]}
      correct={0}
      wrongNotes={[
        null,
        tr("At n = 500 the gap is exactly 1/500 = 0.002, and the demand was to get UNDER 0.002. Equal is not under, so 500 is the last n that fails rather than the first that works.", "In n = 500 lo scarto è esattamente 1/500 = 0,002, e la richiesta era di stare SOTTO 0,002. Uguale non è sotto, quindi 500 è l'ultimo n che non va bene e non il primo che funziona."),
        tr("That is 1/0.0005. Read the margin again: it is 0.002, not 0.0005, so the division you want is 1 ÷ 0.002.", "Questo è 1/0,0005. Rileggi il margine: è 0,002, non 0,0005, quindi la divisione che vuoi è 1 ÷ 0,002."),
        tr("200 would make the gap 1/200 = 0.005, which is larger than the margin, not smaller. A bigger n makes the gap smaller, so if 200 misses you need to go up, not down.", "200 renderebbe lo scarto 1/200 = 0,005, che è più grande del margine, non più piccolo. Un n più grande rende lo scarto più piccolo, quindi se 200 non basta devi salire, non scendere."),
      ]}
      explanation={<>
        <ExSteps dark={dark} accent={pal.sage} steps={[
          <>{tr(<>The demand is 1/n &lt; 0.002, which turns over into n &gt; <strong>500</strong>.</>, <>La richiesta è 1/n {"<"} 0,002, che girata diventa n {">"} <strong>500</strong>.</>)}</>,
          <>{tr(<>n = 500 gives a gap of exactly 0.002, which is not strictly inside the margin, so the first n that works is <strong>501</strong>.</>, <>n = 500 dà uno scarto di esattamente 0,002, che non sta strettamente dentro il margine, quindi il primo n che funziona è <strong>501</strong>.</>)}</>,
        ]}/>
        <ExNote dark={dark} accent={pal.sage} label={tr("Which is what convergence means", "Ed è questo che vuol dire convergenza")}>{tr(<>
          Name any margin ε at all and the same two lines hand back an n: every term past
          <strong> 1/ε</strong> is inside it. That is a guarantee, not an impression of one, and it
          is the whole content of the word <i>converges</i>.
        </>, <>Nomina un margine ε qualsiasi e le stesse due righe ti restituiscono un n: ogni termine oltre<strong> 1/ε</strong> ci sta dentro. È una garanzia, non l'impressione di una garanzia, ed è tutto il contenuto della parola <i>converge</i>.</>)}</ExNote>
      </>}
      takeaway={<>{tr(<>Rewrite a sequence as <i>limit plus gap</i> and convergence stops being a feeling: the gap formula answers any margin anyone names.</>, <>Riscrivi una successione come <i>limite più scarto</i> e la convergenza smette di essere una sensazione: la formula dello scarto risponde a qualunque margine qualcuno nomini.</>)}</>}
      onAnswer={v=>{if(v){pi.clearWrong();setAns(1)}else{pi.bumpWrong(tr("Do not think about the limit at all. Write 1/n < 0.002, turn it over to get n on its own, and then watch the boundary case: the n that makes the gap exactly 0.002 is not inside the margin.", "Non pensare affatto al limite. Scrivi 1/n < 0,002, girala per avere n da solo, e poi guarda il caso di confine: l'n che rende lo scarto esattamente 0,002 non sta dentro il margine."))}}}
    />

    {/* No duplicate "Key idea" strip here; see the note on S1. */}
    {ok&&(
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
        <SlideVerdict dark={dark}/>
        <LevelBadge dark={dark} label={tr("lim aₙ = L : what the sequence approaches, not arrives", "lim aₙ = L : quello a cui la successione si avvicina, non a cui arriva")}/>
        <Next dark={dark} onClick={next} label={tr("An endless sum with a finite answer →", "Una somma infinita con una risposta finita →")}/>
      </motion.div>
    )}
    </>)}
  </>
}

// ── Harmonic series divergence, by building the "≥ ½" buckets ─────────────────
// No proof text upfront: tap terms into a bucket, watch the bucket's bar
// clear the ½ line every single time, and only then hear the conclusion
// this earns.
function HarmonicBucketPuzzle({dark}) {
  const pal = P(dark)
  // Buckets double in size: {1/2}, {1/3,1/4}, {1/5..1/8}, {1/9..1/16}
  const BUCKETS = [[2],[3,4],[5,6,7,8],[9,10,11,12,13,14,15,16]]
  const [bIdx, setBIdx] = useState(0)      // which bucket is currently being filled
  const [tapped, setTapped] = useState(0)  // how many terms tapped into it so far
  const [closed, setClosed] = useState([]) // [{total, terms}]
  const lastBucketMsg = useRef(-1)
  const done = bIdx >= BUCKETS.length
  const bucket = !done ? BUCKETS[bIdx] : null
  const currentPartialTotal = bucket ? bucket.slice(0,tapped).reduce((a,t)=>a+1/t,0) : 0
  const grandTotal = 1 + closed.reduce((a,c)=>a+c.total,0) + currentPartialTotal // the leading "1" is pre-banked

  function tapTerm(){
    if (done) return
    playSound("discover")
    const nextCount = tapped+1
    if (nextCount>=bucket.length){
      const total = bucket.reduce((a,t)=>a+1/t,0)
      const willBeDone = bIdx+1>=BUCKETS.length
      setClosed(cs=>[...cs, {total, terms:bucket}])
      setTapped(0)
      setBIdx(i=>i+1)
      coachSay(willBeDone?"celebrate":"correct",
        randomVariant(BUCKET_LINES, lastBucketMsg)({ len: bucket.length, total: total.toFixed(2) }))
    } else {
      setTapped(nextCount)
    }
  }
  function reset(){ setBIdx(0); setTapped(0); setClosed([]) }

  return (
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.25,duration:0.4}}
      style={{borderRadius:12,overflow:"hidden",marginBottom:"0.9rem",
        boxShadow:dark?"0 4px 24px rgba(163,45,45,0.25)":"0 4px 20px rgba(163,45,45,0.1)"}}>
      <div style={{background:"#A32D2D",padding:"0.7rem 1.1rem"}}>
        {tr(<><span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
          color:"#fff",fontWeight:700,textTransform:"uppercase",letterSpacing:"0.07em"}}>
          Why the harmonic series diverges
        </span></>, <><span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
          color:"#fff",fontWeight:700,textTransform:"uppercase",letterSpacing:"0.07em"}}>Perché la serie armonica diverge</span></>)}
      </div>
      <div className="kaus-cardx" style={{background:dark?"#170e0e":"#fdf6f5",padding:"1rem 1.1rem",
        borderRight: "1.5px solid #A32D2D", borderBottom: "1.5px solid #A32D2D", borderLeft: "1.5px solid #A32D2D",borderTop:"none"}}>

        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.7,marginBottom:"0.8rem",minHeight:"2.6em"}}>
          {done
            ? tr("Every bucket landed at or above 1/2, and they keep doubling for ever. Sixteen terms next, then thirty-two.", "Ogni secchio è arrivato a 1/2 o più, e continuano a raddoppiare per sempre. Prossimo: sedici termini, poi trentadue.")
            : bIdx===0
              ? <>{tr(<>1 is already banked. The next bucket holds one term, <strong>1/2</strong>, and each bucket after it doubles in size.</>, <>1 è già messo da parte. Il secchio successivo contiene un termine, <strong>1/2</strong>, e ogni secchio dopo raddoppia di grandezza.</>)}</>
              : tr(<>Bucket {bIdx+1}: <strong>{bucket.length}</strong> term{bucket.length>1?"s":""} this time.</>, <>Secchio {bIdx+1}: <strong>{bucket.length}</strong> {bucket.length>1?"termini":"termine"} questa volta.</>)}
        </div>
        {!done && <ActionPill dark={dark} col="#A32D2D" icon="+" axis="y">{tr(<>Fill the bucket</>, <>Riempi il secchio</>)}</ActionPill>}

        {/* closed buckets plus the current one, each with a live bar
            against the 1/2 line */}
        <div style={{display:"flex",flexDirection:"column",gap:"0.5rem",marginBottom:"0.9rem"}}>
          {closed.map((c,ci)=>(
            <motion.div key={ci} initial={{opacity:0,y:-6}} animate={{opacity:1,y:0}}
              style={{display:"flex",alignItems:"center",gap:"0.6rem"}}>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700,color:pal.ink2,minWidth:108,flexShrink:0}}>
                {c.terms.length===1?`1/${c.terms[0]}`:`1/${c.terms[0]}…1/${c.terms[c.terms.length-1]}`}
              </span>
              <div style={{flex:1,height:14,borderRadius:6,position:"relative",overflow:"hidden",
                background:dark?"rgba(255,255,255,0.06)":"rgba(0,0,0,0.05)"}}>
                <div style={{position:"absolute",left:"50%",top:0,bottom:0,width:2,background:pal.ink2,opacity:0.5}}/>
                <motion.div initial={{width:0}} animate={{width:`${Math.min(100,c.total*100)}%`}}
                  transition={{duration:0.5}}
                  style={{height:"100%",background:"#A32D2D",borderRadius:6}}/>
              </div>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",color:"#A32D2D",fontWeight:800,minWidth:50,textAlign:"right",flexShrink:0}}>
                {c.total.toFixed(2)}
              </span>
            </motion.div>
          ))}
          {!done && (
            <div style={{display:"flex",alignItems:"center",gap:"0.6rem"}}>
              {tr(<><span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700,color:pal.ink2,minWidth:108,flexShrink:0}}>
                bucket {bIdx+1} ({tapped}/{bucket.length})
              </span></>, <><span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700,color:pal.ink2,minWidth:108,flexShrink:0}}>secchio {bIdx+1} ({tapped}/{bucket.length})</span></>)}
              <div style={{flex:1,height:14,borderRadius:6,position:"relative",overflow:"hidden",
                background:dark?"rgba(255,255,255,0.06)":"rgba(0,0,0,0.05)"}}>
                <div style={{position:"absolute",left:"50%",top:0,bottom:0,width:2,background:pal.ink2,opacity:0.5}}/>
                <motion.div animate={{width:`${Math.min(100,currentPartialTotal*100)}%`}}
                  transition={{duration:0.3}}
                  style={{height:"100%",background:pal.sand,borderRadius:6}}/>
              </div>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",color:pal.sandT,fontWeight:800,minWidth:50,textAlign:"right",flexShrink:0}}>
                {currentPartialTotal.toFixed(2)}
              </span>
            </div>
          )}
        </div>

        {/* term chips for the bucket in progress */}
        {!done && (
          <div style={{display:"flex",gap:"0.4rem",flexWrap:"wrap",marginBottom:"0.9rem"}}>
            {bucket.map((t,i)=>(
              <div key={t} style={{padding:"0.4rem 0.7rem",borderRadius:6,
                fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:700,
                background:i<tapped?(dark?"rgba(163,45,45,0.25)":"rgba(163,45,45,0.12)"):(dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.03)"),
                border:`1.5px solid ${i<tapped?"#A32D2D":pal.bdr}`,
                color:i<tapped?TXT("#A32D2D", dark):mutedText(dark)}}>
                1/{t}
              </div>
            ))}
          </div>
        )}

        {!done ? (
          <motion.button whileHover={{scale:1.03,y:-1}} whileTap={{scale:0.97}}
            onClick={tapTerm}
            style={{padding:"0.6rem 1.2rem",borderRadius:9,border:"none",cursor:"pointer",
              // The control this proof is built on is sized for the job it
              // does, not left as the smallest type on the slide.
              background:"#A32D2D",color:"#fff",fontWeight:700,fontSize:"1.12rem"}}>{tr(<>
            + add next term
          </>, <>+ aggiungi il termine successivo</>)}</motion.button>
        ) : (
          <motion.div initial={{opacity:0}} animate={{opacity:1}}
            style={{display:"flex",flexDirection:"column",gap:"0.5rem"}}>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.75}}>{tr(<>
              Every bucket landed <strong style={{color:"#A32D2D"}}>at or above 1/2</strong>, however many terms it took.
              The buckets never stop doubling, so there is no ceiling on how many at-least-a-half chunks stack up.
            </>, <>Ogni secchio è arrivato <strong style={{color:"#A32D2D"}}>a 1/2 o più</strong>, per quanti termini ci siano voluti. I secchi non smettono mai di raddoppiare, quindi non c'è un tetto a quanti pezzi da almeno un mezzo si possono impilare.</>)}</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",color:TXT("#A32D2D", dark),fontWeight:800,
              lineHeight:1.4,letterSpacing:"-0.01em"}}>{tr(<>
              Infinitely many halves, added forever. The harmonic series diverges.
            </>, <>Infiniti mezzi, sommati per sempre. La serie armonica diverge.</>)}</div>
            <motion.button whileHover={{scale:1.03}} whileTap={{scale:0.96}} onClick={reset}
              style={{alignSelf:"flex-start",padding:"0.5rem 1rem",borderRadius:9,cursor:"pointer",
                background:"none",border:`1.5px solid ${pal.bdr}`,color:pal.ink2,
                fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700}}>{tr(<>
              ↺ build it again
            </>, <>↺ ricostruiscila</>)}</motion.button>
          </motion.div>
        )}

        <div style={{marginTop:"0.9rem",display:"flex",alignItems:"baseline",justifyContent:"flex-end",gap:"0.55rem"}}>
          {tr(<><span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",color:pal.ink2}}>running total so far</span></>, <><span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",color:pal.ink2}}>totale progressivo finora</span></>)}
          <motion.span key={grandTotal.toFixed(3)} initial={{scale:1.2}} animate={{scale:1}}
            transition={{type:"spring",stiffness:420,damping:17}}
            style={{display:"inline-block",fontFamily:"'DM Mono',monospace",fontSize:"1.7rem",
              fontWeight:800,color:TXT("#A32D2D", dark)}}>{tr(grandTotal.toFixed(3), (grandTotal).toFixed(3).replace(".", ","))}</motion.span>
        </div>
      </div>
    </motion.div>
  )
}

// ── S4: Infinite series, converging or diverging ──────────────────────────────
function Seq_S4({next, dark}) {
  const pal = P(dark)
  // See the note beside this slide’s closing question.
  const [walked, setWalked] = useState(false)
  const [p, setP] = useState(2)
  const [terms, setTerms] = useState(8)
  const [ans, setAns] = useState(null)
  const ok = ans
  // The harmonic cost table used to arrive as three printed facts, which is
  // the one shape this project does not use for a number that surprises
  // people. The reader calls it first; the rows are the answer.
  const [cost, setCost] = useState(null)

  // p-series sum approximation
  const partialSum = Array.from({length:terms},(_,i)=>1/Math.pow(i+1,p))
    .reduce((a,b)=>a+b,0)


  // Pi watched this question in silence before. A miss now brings a real
  // hand on the first attempt, because a second blind guess teaches nothing.
  const pi = useCoachCompanion({ dark, wrongThreshold: 1 })

  return <>
    <CoachTakeover {...pi.takeoverProps}/>
    <SlideIntro dark={dark} beats={[
      { mood:"thinking", eyebrow:"Coach Pi",
        text:tr("Terms shrinking to zero buys you nothing. The harmonic series is where I found that out the hard way.", "Termini che si riducono a zero non ti garantiscono niente. L'ho imparato a mie spese con la serie armonica.") },
    ]}/>
    {/* A route: one beat at a time, the way on says where it goes, and
        nothing the reader has not reached yet sits below them. */}
    <Path stack dark={dark} col={pal.sand} beats={[
      {node:<>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={pal.sage}>{tr(<>Infinite series</>, <>Serie infinite</>)}</SlideEyebrow>
      {/* This slide and the next three decide whether series converge, so
          what that means has to be said. It is not a new idea: the previous
          slide established that the running totals are a sequence, so an
          infinite sum converging IS that sequence settling. One line, in the
          place the reader looks first, and it sets up the same surprise a
          plain hook would rather than landing flat as a definition. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",fontWeight:700,color:pal.ink,marginBottom:"0.4rem"}}>{tr(<>
        So an infinite sum is a running total with no last term. Which ought to mean it never lands anywhere:
      </>, <>Quindi una somma infinita è un totale progressivo senza un ultimo termine. Il che dovrebbe voler dire che non arriva mai da nessuna parte:</>)}</div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.9rem,8vw,2.6rem)",fontWeight:800,letterSpacing:"-0.015em",
        color:pal.warmT,lineHeight:1.2,marginBottom:"0.95rem"}}>{tr(<>
        An infinite sum with a finite answer.
      </>, <>Una somma infinita con una risposta finita.</>)}</div>
    </motion.div>

    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.2,duration:0.4}}
      style={{borderRadius:12,overflow:"hidden",marginBottom:"0.9rem",
        boxShadow:dark?"0 4px 24px rgba(45,90,78,0.3)":"0 4px 20px rgba(45,90,78,0.12)"}}>
      <div style={{background:pal.sageF,padding:"0.8rem 1.2rem",
        display:"flex",justifyContent:"space-between",alignItems:"center"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:"#fff",fontWeight:700}}>
          1 + <Frac num="1" den="2" size="0.78em"/> + <Frac num="1" den="4" size="0.78em"/> + <Frac num="1" den="8" size="0.78em"/> + …
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"2rem",color:"#fff",fontWeight:700}}>
          = 2
        </div>
      </div>
      <div className="kaus-cardx" style={{background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.11)",
        padding:"0.9rem 1.1rem",borderRight: `1.5px solid ${pal.sage}`, borderBottom: `1.5px solid ${pal.sage}`, borderLeft: `1.5px solid ${pal.sage}`,borderTop:"none",
        fontSize:"1.2rem",color:pal.ink,lineHeight:1.85}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:700,
          color:pal.ink,lineHeight:1.6,marginBottom:"0.6rem"}}>{tr(<>
          Infinitely many terms, a finite answer, exactly. The terms only have to shrink fast enough.
        </>, <>Infiniti termini, una risposta finita, esatta. I termini devono solo ridursi abbastanza in fretta.</>)}</div>
        {/* THE ANSWER USED TO BE PRINTED HERE, before the argument that
            produces it: "∑ 1/nᵖ converges ⟺ p > 1" at hero size, with
            three bullets underneath saying the harmonic series diverges,
            that shrinking is necessary but not sufficient, and that p > 1
            is exactly the threshold. Two beats further on, the buckets the
            reader builds with their own hands derive that threshold
            properly, and a reader already holding the result has no reason
            to follow the derivation. The line gets memorised; the reason
            gets skipped.
            Simone's rule: the curious question comes first. So this beat
            now sets the puzzle and hands over nothing. It kills the guess
            everybody makes, that shrinking to zero is enough, with the
            one example that kills it, and leaves the threshold to be found.
            The result is stated where it is earned, at the end of the
            bucket argument. */}
        <div style={{borderRadius:12,padding:"0.6rem 0.8rem",marginBottom:"0.65rem",
          background:dark?"rgba(0,0,0,0.2)":"rgba(255,255,255,0.6)",
          border:`1.5px solid ${pal.sage}55`,fontSize:"1.2rem",color:pal.ink,lineHeight:1.65}}>
          {/* The notation and the two worked settings of p ran together as
              one twelve-line block. The two settings are two objects, so
              they sit side by side and can be compared at a glance, which is
              the only reason they are both here. */}
          <div className="kaus-prose">
            {tr(<><b style={{color:pal.sageT}}>∑</b> is the Greek S and it means add them all up:{" "}
            ∑ 1/nᵖ is 1/1ᵖ + 1/2ᵖ + 1/3ᵖ + …, one term for every whole number n, for ever.
          </>, <><b style={{color:pal.sageT}}>∑</b> è la S greca e vuol dire sommali tutti: ∑ 1/nᵖ è 1/1ᵖ + 1/2ᵖ + 1/3ᵖ + …, un termine per ogni numero intero n, per sempre.</>)}</div>
          <div className="kaus-prose" style={{marginTop:"0.45rem"}}>{tr(<>
            The <b style={{color:pal.sageT}}>p</b> is a power you pick once and keep fixed.
          </>, <>La <b style={{color:pal.sageT}}>p</b> è una potenza che scegli una volta e tieni fissa.</>)}</div>
          <div style={{display:"grid",gap:"0.4rem",marginTop:"0.45rem",
            gridTemplateColumns:"repeat(auto-fit,minmax(min(150px, 100%),1fr))"}}>
            {[{p:"p = 1",v:"1 + 1/2 + 1/3 + …"},{p:"p = 2",v:"1 + 1/4 + 1/9 + …"}].map(({p,v})=>(
              <div key={p} style={{minWidth:0,padding:"0.42rem 0.6rem",borderRadius:9,
                border:`1px solid ${pal.sage}44`,background:dark?`${pal.sage}12`:`${pal.sage}0a`}}>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",fontWeight:800,
                  color:pal.sageT}}>{p}</div>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",color:pal.ink,
                  overflowWrap:"anywhere"}}>{v}</div>
              </div>
            ))}
          </div>
          <div className="kaus-prose" style={{marginTop:"0.45rem"}}>{tr(<>
            The bigger p is, the faster the terms fall away.
          </>, <>Più p è grande, più in fretta i termini si riducono.</>)}</div>
        </div>
        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.72,marginBottom:"0.6rem"}}>{tr(<>
          Which puts all the weight on two words nobody has defined:{" "}
          <b style={{color:pal.sageT}}>fast enough</b>. Almost everyone guesses that shrinking to
          zero is enough on its own.
        </>, <>Il che mette tutto il peso su tre parole che nessuno ha definito: <b style={{color:pal.sageT}}>abbastanza in fretta</b>. Quasi tutti pensano che ridursi a zero basti da solo.</>)}</div>
        {/* THE COUNTEREXAMPLE WAS A PARAGRAPH, and it is far more violent
            as three numbers. How many terms of 1 + 1/2 + 1/3 + … you have
            to add before the total passes 2, then 10, then 20: the terms go
            to zero and the sum still walks past every number there is, just
            slower and slower. Nothing in prose makes that as uncomfortable
            as the figures do. */}
        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.72,marginBottom:"0.65rem"}}>{tr(<>
          Take <span style={{fontFamily:"'DM Mono',monospace",color:TXT("#A32D2D", dark),
          fontWeight:700}}>1 + 1/2 + 1/3 + 1/4 + …</span>, the p = 1 case. Its terms go to zero
          as plainly as anything ever has. And it costs more to push its running total along
          than anybody expects.
        </>, <>Prendi <span style={{fontFamily:"'DM Mono',monospace",color:TXT("#A32D2D", dark),
          fontWeight:700}}>1 + 1/2 + 1/3 + 1/4 + …</span>, il caso p = 1. I suoi termini vanno a zero in modo più chiaro di qualunque altra cosa. Eppure spingere avanti il suo totale progressivo costa più di quanto chiunque si aspetti.</>)}</div>
        {/* CALL IT BEFORE YOU READ IT. The three numbers below are the
            whole argument of the slide and two of them are genuinely
            shocking, which is exactly the kind of number this project never
            just prints. The reader commits first, on the middle one, and
            then the three rows open. It is also the only thing to touch on
            a page that otherwise ran 2089px without an anchor. */}
        {cost===null&&(
          <div style={{marginBottom:"0.8rem"}}>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,
              color:pal.ink,lineHeight:1.6,marginBottom:"0.55rem"}}>{tr(<>
              Before you look: how many terms does it take to push that total past{" "}
              <b style={{color:TXT("#A32D2D", dark)}}>10</b>?
            </>, <>Prima di guardare: quanti termini servono per spingere quel totale oltre <b style={{color:TXT("#A32D2D", dark)}}>10</b>?</>)}</div>
            <div style={{display:"grid",gap:"0.45rem",
              gridTemplateColumns:"repeat(auto-fit,minmax(min(140px,100%),1fr))"}}>
              {[tr("about 100", "circa 100"),tr("about 1,000", "circa 1.000"),tr("over 12,000", "oltre 12.000")].map((lab,i)=>(
                <button key={lab} onClick={()=>{setCost(i);playSound(i===2?"correct":"wrong")}}
                  style={{minHeight:46,borderRadius:12,cursor:"pointer",
                    fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:700,
                    color:pal.ink,background:"transparent",
                    border:`2px solid ${"#A32D2D"}55`}}>
                  {lab}
                </button>
              ))}
            </div>
          </div>
        )}
        {cost!==null&&(
          <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.65,marginBottom:"0.6rem"}}>
            {cost===2
              ? <>{tr(<>You had it, and it is still worth seeing written down.</>, <>Ce l'avevi, e vale comunque la pena vederlo scritto.</>)}</>
              : <>{tr(<>Not close, and nobody is ever close. Look at what it actually takes.</>, <>Neanche vicino, e nessuno ci va mai vicino. Guarda che cosa serve davvero.</>)}</>}
          </div>
        )}
        <div style={{display:"flex",flexDirection:"column",gap:"0.45rem",marginBottom:"0.7rem"}}>
          {(cost===null
            ? [{goal:tr("to get past 2", "per superare 2"),  need:tr("4 terms", "4 termini")}]
            : [
            {goal:tr("to get past 2", "per superare 2"),  need:tr("4 terms", "4 termini")},
            {goal:tr("to get past 10", "per superare 10"), need:tr("12,367 terms", "12.367 termini")},
            {goal:tr("to get past 20", "per superare 20"), need:tr("about 272 million terms", "circa 272 milioni di termini")},
          ]).map(({goal,need},i)=>(
            <div key={i} style={{display:"flex",gap:"0.7rem",alignItems:"baseline",
              flexWrap:"wrap",borderLeft:`4px solid ${"#A32D2D"}`,paddingLeft:"0.8rem"}}>
              <span style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.5,
                minWidth:"9.5rem"}}>{goal}</span>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",fontWeight:800,
                color:TXT("#A32D2D", dark)}}>{need}</span>
            </div>
          ))}
        </div>
        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.72,marginBottom:"0.6rem"}}>{tr(<>
          It never stops. It only ever slows down, and it walks past every number there is on
          its way. <b style={{color:TXT("#A32D2D", dark)}}>Shrinking to zero bought it
          nothing.</b></>, <>Non si ferma mai. Rallenta soltanto, e strada facendo supera ogni numero che esista. <b style={{color:TXT("#A32D2D", dark)}}>Ridursi a zero non le ha comprato niente.</b></>)}
        </div>
        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.72}}>{tr(<>
          So the terms dying is not the test. <i>How fast they die</i> is the test, and somewhere
          above p = 1 there is a line the sum stops crossing. Go and find where it falls.
        </>, <>Quindi i termini che muoiono non sono il test. <i>Quanto in fretta muoiono</i> è il test, e da qualche parte sopra p = 1 c'è una linea che la somma smette di attraversare. Vai a trovare dove cade.</>)}</div>
      </div>
    </motion.div>

      </>},
      {cue:tr("Build the buckets yourself, one tap at a time", "Costruisci da solo i secchi, un tocco alla volta"), node:<>
    {/* What the bucket taps are for. */}

    {/* Build the "always ≥ 1/2" buckets yourself, one tap at a time */}
    <HarmonicBucketPuzzle dark={dark}/>

      </>},
      {cue:tr("Why the threshold sits exactly at 1", "Perché la soglia sta esattamente a 1"), node:<>
    {/* A threshold p > 1 stated as a fact with a slider to confirm it is
        assert-and-illustrate. The buckets the reader has just built by hand
        do far more than show that the harmonic series diverges: the SAME
        doubling buckets explain why the threshold sits at 1 and not anywhere
        else, because bucket k holds 2^k terms each no larger than 1/(2^k)^p,
        so the bucket totals are themselves a geometric run with ratio
        2^(1−p). Below 1 that ratio is at least 1 and the buckets never die;
        above 1 it is under 1 and the whole thing is dominated by a geometric
        series. One picture, both verdicts, and the threshold stops being
        arbitrary. */}
    {/* Both bounds are given, so the bucket totals are squeezed rather than
        merely capped. An upper bound alone ("none bigger than 1/(2ᵏ)ᵖ") can
        only ever prove convergence, and the p ≤ 1 card underneath needs the
        LOWER bound for its claim that the buckets never shrink. Both cards
        below follow from what is written above them. */}
    {/* The beat's cue above already prints this heading, so the card wears
        a label of its own rather than the same words twice. */}
    <KeyIdea dark={dark} col={pal.sand} kicker={tr("reuse your own buckets", "riusa i tuoi stessi secchi")}
      reach={<>{tr(<>Any series whose terms are a power of n. Read p off the exponent and you have the verdict, with no test to run.</>, <>Qualunque serie i cui termini sono una potenza di n. Leggi p dall'esponente e hai il verdetto, senza nessun test da fare.</>)}</>}>{tr(<>
      Reuse your own buckets. Bucket k holds{" "}
      <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",color:pal.sandT}}>2ᵏ</span> terms, none bigger
      than <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",color:pal.sandT}}>1/(2ᵏ)ᵖ</span> and none
      smaller than <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",color:pal.sandT}}>1/(2ᵏ⁺¹)ᵖ</span>,
      so the bucket totals are <span style={{color:pal.sandT}}>trapped between two geometric runs</span>,
      both with ratio <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",color:pal.sandT}}>2¹⁻ᵖ</span>.
      </>, <>Riusa i tuoi stessi secchi. Il secchio k contiene <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",color:pal.sandT}}>2ᵏ</span> termini, nessuno più grande di <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",color:pal.sandT}}>1/(2ᵏ)ᵖ</span> e nessuno più piccolo di <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",color:pal.sandT}}>1/(2ᵏ⁺¹)ᵖ</span>, quindi i totali dei secchi sono <span style={{color:pal.sandT}}>intrappolati tra due file geometriche</span>, entrambe di ragione <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",color:pal.sandT}}>2¹⁻ᵖ</span>.</>)}<div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(196px, 100%), 1fr))",
        gap:"0.5rem",marginTop:"0.85rem"}}>
        {[
          {c:"#A32D2D", head:"p ≤ 1", ratio:"2¹⁻ᵖ ≥ 1",
            body:<>{tr(<>The buckets never shrink, so stacking them forever has no ceiling. Diverges.</>, <>I secchi non si riducono mai, quindi impilarli per sempre non ha un tetto. Diverge.</>)}</>},
          {c:pal.sage, head:"p > 1", ratio:"2¹⁻ᵖ < 1",
            body:<>{tr(<>The buckets shrink geometrically, and a geometric run with ratio under 1 has a finite total. Converges.</>, <>I secchi si riducono in modo geometrico, e una fila geometrica con ragione minore di 1 ha un totale finito. Converge.</>)}</>},
        ].map(({c,head,ratio,body})=>(
          <div key={head} style={{borderRadius:12,padding:"0.72rem 0.85rem",
            border:`2px solid ${c}`,background:dark?`${c}14`:`${c}09`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
              letterSpacing:"0.07em",textTransform:"uppercase",color:TXT(c, dark)}}>{head}</div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.4rem",fontWeight:800,
              color:TXT(c, dark),margin:"0.15rem 0 0.3rem"}}>{ratio}</div>
            <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.6}}>{body}</div>
          </div>
        ))}
      </div>
      <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.7,
        fontWeight:400,marginTop:"0.7rem"}}>
        {tr(<><strong style={{color:pal.sageT}}>p = 1 is precisely where 2¹⁻ᵖ turns into 1 and the buckets stop shrinking</strong>, which is the
        floor of 1/2 that all four of your buckets cleared: 0.50, then 0.58, 0.63, 0.66, every one
        of them at least a half and not one of them shrinking. Everything hangs on the geometric series you
        already know, which is why it keeps turning up as the benchmark.
      </>, <><strong style={{color:pal.sageT}}>p = 1 è proprio dove 2¹⁻ᵖ diventa 1 e i secchi smettono di ridursi</strong>, cioè il pavimento di 1/2 che hanno superato tutti e quattro i tuoi secchi: 0,50, poi 0,58, 0,63, 0,66, ognuno almeno un mezzo e nessuno che si riduce. Tutto dipende dalla serie geometrica che conosci già, ed è per questo che continua a comparire come termine di paragone.</>)}</div>
      {/* The result, at last, and as a conclusion rather than as a thing to
          learn: every word of it has just been argued for. */}
      <div className="kaus-nowrap-wide"
        style={{textAlign:"center",fontFamily:"'Fraunces',serif",fontSize:"clamp(1.3rem,6.1vw,2rem)",
        fontWeight:800,letterSpacing:"-0.02em",lineHeight:1.3,color:pal.ink,
        marginTop:"0.9rem",paddingTop:"0.9rem",borderTop:`1.5px solid ${pal.sand}55`}}>{tr(<>
        ∑ 1/nᵖ converges <span style={{color:pal.sageT}}>⟺ p &gt; 1</span></>, <>∑ 1/nᵖ converge <span style={{color:pal.sageT}}>⟺ p {">"} 1</span></>)}
      </div>
      <div style={{textAlign:"center",fontSize:"1.2rem",color:pal.ink2,lineHeight:1.6,
        fontWeight:400,marginTop:"0.4rem"}}>{tr(<>
        Not a rule to remember. A line drawn exactly where the buckets stop shrinking.
      </>, <>Non una regola da ricordare. Una linea tracciata esattamente dove i secchi smettono di ridursi.</>)}</div>
    </KeyIdea>

      </>},
      {cue:tr("Slide p and watch the total decide", "Fai scorrere p e guarda il totale decidere"), node:<>
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.2}}
      whileHover={{boxShadow:dark?`0 8px 28px ${p>1?pal.sage:"#A32D2D"}33`:`0 8px 24px ${p>1?pal.sage:"#A32D2D"}22`}}
      style={{background:dark?"#1a1510":"#faf7f2",
        border:`2px solid ${p>1?pal.sage:"#A32D2D"}44`,
        borderRadius:16,padding:"1.1rem",marginBottom:"0.9rem",
        boxShadow:dark?"0 3px 14px rgba(0,0,0,0.3)":"0 3px 12px rgba(0,0,0,0.06)",
        transition:"border-color 0.4s, box-shadow 0.4s"}}>
      {/* The point of crossing p = 1. */}
      <ActionPill dark={dark} col={p>1?pal.sage:"#A32D2D"} icon="↔" axis="x">{tr(<>Slide p across 1</>, <>Fai scorrere p oltre 1</>)}</ActionPill>
      {/* These two slider labels are full readouts, not captions: at
          1.02rem monospace "🎚️ terms = 50" is about 127px and a hard
          half-column on a phone is 119px, so the number being dragged runs
          out of its own cell (the x readout on S8, which also carries its
          "(|x|≥1 ✗)" verdict, runs about 210px into the same 119px).
          auto-fit puts one slider per row there and keeps the pair side by
          side on any screen that can hold both. */}
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(160px, 100%), 1fr))",gap:"0.6rem",marginBottom:"0.9rem"}}>
        <div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
            color:pal.sandT,fontWeight:700,marginBottom:"0.2rem",
            display:"flex",alignItems:"center",gap:"0.3rem"}}>
            <span aria-hidden="true">📐</span>p = {p.toFixed(1)}
          </div>
          <PiSlider dark={dark} value={p} onChange={setP} min={0.5} max={3} step={0.1}
            color={p>1?pal.sage:"#A32D2D"} trackColor={pal.bdr} ariaLabel="p"/>
        </div>
        <div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
            color:pal.warmT,fontWeight:700,marginBottom:"0.2rem",
            display:"flex",alignItems:"center",gap:"0.3rem"}}>
            {tr(<><span aria-hidden="true">🎚️</span>terms = {terms}</>, <><span aria-hidden="true">🎚️</span>termini = {terms}</>)}
          </div>
          <PiSlider dark={dark} value={terms} onChange={setTerms} min={4} max={50} step={1}
            color={pal.warm} trackColor={pal.bdr} ariaLabel={tr("terms", "termini")}/>
        </div>
      </div>

      {/* Individual term sizes, which make "shrink fast enough" a visible
          fact rather than a phrase. Same bar language as the harmonic-bucket
          puzzle above, so the two playgrounds read as one visual system. */}
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",color:pal.ink2,
        fontWeight:700,marginBottom:"0.35rem",letterSpacing:"0.04em"}}>{tr(<>
        term sizes: 1/n^</>, <>grandezza dei termini: 1/n^</>)}{p.toFixed(1)}, n = 1…8
      </div>
      <TermBars dark={dark} values={Array.from({length:8},(_,i)=>1/Math.pow(i+1,p))}
        color={p>1?pal.sage:"#A32D2D"} cap={1}/>

      {/* Verdict */}
      <motion.div key={p>1?"conv":"div"} initial={{scale:0.95}} animate={{scale:1}}
        style={{padding:"0.8rem 1rem",borderRadius:12,marginBottom:"0.8rem",
          background:p>1?dark?"rgba(45,90,78,0.2)":"rgba(45,90,78,0.1)"
            :dark?"rgba(163,45,45,0.2)":"rgba(163,45,45,0.1)",
          border:`2px solid ${p>1?pal.sage:"#A32D2D"}`,
          display:"flex",justifyContent:"space-between",alignItems:"center"}}>
        <div>
          {/* This is the live verdict the whole p slider exists to flip, so
              it outranks the partial sum printed underneath it. Set smaller,
              the number the reader was not asked to watch outranked the word
              they were. */}
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",
            color:TXT(p>1?pal.sageT:"#A32D2D", dark),fontWeight:800,marginBottom:"0.25rem",
            letterSpacing:"-0.015em"}}>
            ∑ 1/n^{p.toFixed(1)} {p>1?tr("converges", "converge"):tr("diverges", "diverge")}
          </div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",color:pal.ink2}}>{tr(<>
            partial sum ({terms} terms) ≈{" "}</>, <>somma parziale ({terms} termini) ≈{" "}</>)}
            <motion.span key={partialSum.toFixed(4)} initial={{scale:1.2}} animate={{scale:1}}
              transition={{type:"spring",stiffness:420,damping:17}}
              style={{display:"inline-block",fontSize:"1.4rem",fontWeight:800,
                color:TXT(p>1?pal.sageT:"#A32D2D", dark)}}>{partialSum.toFixed(4)}</motion.span>
          </div>
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"2rem",
          color:TXT(p>1?pal.sageT:"#A32D2D", dark),fontWeight:700}}>
          {p>1?"✓":"↗∞"}
        </div>
      </motion.div>

      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:700,
        color:TXT(p>1?pal.sageT:"#A32D2D", dark),lineHeight:1.6,textAlign:"center"}}>
        {p===1?tr("p = 1: the harmonic series. Each partial sum grows without bound.", "p = 1: la serie armonica. Ogni somma parziale cresce senza limiti.")
         :p<1?tr("p < 1: the terms shrink too slowly, so the sum diverges.", "p < 1: i termini si riducono troppo lentamente, quindi la somma diverge.")
         :tr(`p = ${p.toFixed(1)} > 1: the terms shrink fast enough, so the sum converges.`, `p = ${p.toFixed(1).replace(".", ",")} > 1: i termini si riducono abbastanza in fretta, quindi la somma converge.`)}
      </div>
    </motion.div>
      </>},
    ]} onDone={()=>setWalked(true)}/>
    {/* THE CLOSING QUESTION USED TO BE ON SCREEN FROM THE FIRST FRAME.
        It is written after the path, which renders its beats one page at
        a time, so while the reader was still looking at the cue for the
        next beat the question underneath was already asking about a card
        they had not opened: "the card above left you with |aₙ − 2| = 1/n"
        with nothing above but an unopened banner. A question is the one
        thing a gate is for, and the gate it wants is having walked the
        path it is about. */}
    {walked && (<>

    {/* Inside the gate: this question's own explanation is written in
        2¹⁻ᵖ and in buckets, and both of those are defined only by the card
        above it. */}
    {/* `quick` because after the buckets there is genuinely one glance of
        work left, and the flavour should say so rather than dress a
        one-liner up as an ordeal. */}
    <MCQ dark={dark} topic={tr("Reading p off the exponent", "Leggere p dall'esponente")} accent={pal.sage}
      flavour="quick"
      // One sentence. A second one handing over the move would be the
      // hint's first beat said twice.
      coachTip={tr("Terms going to zero proves nothing on its own, and the harmonic series is there to remind you.", "Termini che vanno a zero non dimostrano niente da soli, e la serie armonica è lì a ricordartelo.")}
      q={<>{tr(<>One comparison decides it.{" "}
        <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontSize:"2rem",fontWeight:800,color:pal.warmT,
          display:"inline-block",padding:"0 0.15em"}}>∑ 1/n³</span>{" "}
        <b style={{color:pal.sageT}}>converges or not</b>, and on what grounds?</>, <>Un confronto lo decide. <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontSize:"2rem",fontWeight:800,color:pal.warmT,
          display:"inline-block",padding:"0 0.15em"}}>∑ 1/n³</span> <b style={{color:pal.sageT}}>converge o no</b>, e per quale motivo?</>)}</>}
      hint={[
        <>{tr(<>A p-series is <strong>∑ 1/nᵖ</strong>, and the exponent alone decides it. Nothing above the question needs recomputing.</>, <>Una serie p è <strong>∑ 1/nᵖ</strong>, e la decide solo l'esponente. Niente sopra la domanda va ricalcolato.</>)}</>,
        <>{tr(<>The harmonic series is the borderline case, the one that sits exactly on the fence. Ask which side of it this one falls on.</>, <>La serie armonica è il caso di confine, quella che sta esattamente sul bordo. Chiediti da che parte cade questa.</>)}</>,
      ]}
      options={[tr("Yes, p=3>1", "Sì, p=3>1"),tr("No, it is the harmonic series", "No, è la serie armonica"),tr("Cannot tell: the terms go to zero, which proves nothing", "Non si può dire: i termini vanno a zero, il che non dimostra niente"),tr("Only if you stop after finitely many terms", "Solo se ti fermi dopo un numero finito di termini")]}
      correct={0}
      wrongNotes={[
        null,
        tr("The harmonic series is ∑ 1/n, which is p = 1. This one has the exponent 3 on the n, and that one character is the difference between a sum that settles and a sum that does not.", "La serie armonica è ∑ 1/n, cioè p = 1. Questa ha l'esponente 3 sulla n, e quel solo carattere è la differenza tra una somma che si assesta e una che no."),
        tr("Half right, and it is the better half: terms going to zero really does prove nothing by itself. But something else does settle this one. Look at the exponent and compare it with 1.", "Mezza giusta, ed è la metà migliore: termini che vanno a zero davvero non dimostrano niente da soli. Ma c'è qualcos'altro che decide questa. Guarda l'esponente e confrontalo con 1."),
        tr("A finite sum of finitely many numbers always has an answer, so that is true of every series ever written and says nothing about this one. The question is what the infinite sum does.", "Una somma finita di un numero finito di termini ha sempre una risposta, quindi è vero per ogni serie mai scritta e non dice niente di questa. La domanda è che cosa fa la somma infinita."),
      ]}
      explanation={<>
        <ExFormula dark={dark} accent={pal.sage} formula="2¹⁻ᵖ = 2¹⁻³ = 1/4"
          caption={<>{tr(<>The factor each bucket’s own bound shrinks by, compared with the bucket before it.</>, <>Il fattore di cui si riduce il limite superiore di ogni secchio, confrontato con quello del secchio prima.</>)}</>}/>
        <ExSteps dark={dark} accent={pal.sage} steps={[
          <>{tr(<>Read p straight off the exponent: <strong>p = 3</strong>, and 3 is past the threshold of 1.</>, <>Leggi p direttamente dall'esponente: <strong>p = 3</strong>, e 3 è oltre la soglia di 1.</>)}</>,
          <>{tr(<>A ratio of 1/4 is a geometric run well under 1, so the bucket totals add to something finite and the series <strong>converges</strong>. The harmonic series is the p = 1 case, the one where this ratio hits 1 and the totals stop shrinking.</>, <>Una ragione di 1/4 è una fila geometrica ben sotto 1, quindi i totali dei secchi sommano a qualcosa di finito e la serie <strong>converge</strong>. La serie armonica è il caso p = 1, quello in cui questa ragione arriva a 1 e i totali smettono di ridursi.</>)}</>,
        ]}/>
      </>}
      takeaway={<>{tr(<>For 1/nᵖ the exponent alone settles it. Everything else in this slide is the reason the threshold sits at 1.</>, <>Per 1/nᵖ basta l'esponente a deciderlo. Tutto il resto di questa slide è il motivo per cui la soglia sta a 1.</>)}</>}
      onAnswer={v=>{if(v){pi.clearWrong();setAns(true)}else{pi.bumpWrong(tr("Terms going to zero is the harmonic series’ situation too, and that one diverges. On this slide the exponent is the only thing that settles it.", "Termini che vanno a zero sono anche la situazione della serie armonica, e quella diverge. In questa slide l'esponente è l'unica cosa che lo decide."))}}}
    />

    {/* No duplicate "Key idea" strip here; see the note on S1. The strip
        that sat here also claimed that "the extra 1/n² of decay is exactly
        enough", which makes p = 3 sound like the borderline case when this
        slide has just argued that the borderline is p = 1. */}
    {ok&&(
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
        <SlideVerdict dark={dark}/>
        <LevelBadge dark={dark} label={tr("∑ 1/nᵖ converges ⟺ p > 1", "∑ 1/nᵖ converge ⟺ p > 1")}/>
        <Next dark={dark} onClick={next} label={tr("What your calculator actually does →", "Che cosa fa davvero la tua calcolatrice →")}/>
      </motion.div>
    )}
    </>)}
  </>
}

// ── S5: Taylor series ─────────────────────────────────────────────────────────
// THE SHORTFALL, DRAWN. This was a sentence carrying three numbers: "the
// lone 1 is 1.718 short; add x and it is 0.718; add x²/2! and it is 0.218",
// followed by the claim that every term removes more than half of what was
// left. Five bars say it in a glance, and the fourth and fifth being almost
// invisible IS the claim, which is why the scale is linear and honest.
function TaylorShrink({dark}){
  const pal=P(dark)
  const ref=useRef(null), k=useFigK(ref)
  const bg=dark?"rgba(168,137,62,0.11)":"rgba(168,137,62,0.11)"
  const lab=axisLabel(dark)
  const e=Math.exp(1)
  const rows=[1,2,3,4,5].map(n=>{
    let sum=0,f=1
    for(let i=0;i<n;i++){ if(i)f*=i; sum+=1/f }
    return {n, err:e-sum}
  })
  const W=360, RH=25, H=rows.length*RH+40
  // "2 terms" is seven characters, and at the width this card gives the
  // figure one screen pixel is more than one viewBox unit, so the label ran
  // off the left edge and lost its first glyph. Measured, not guessed.
  const x0=40, x1=W-70, max=rows[0].err
  return<div style={{marginBottom:"0.6rem"}}>
    <svg ref={ref} viewBox={`0 0 ${W} ${H}`} role="img"
      aria-label={tr(`At x = 1 the true value is 2.718. The shortfall after one term is 1.718, after two 0.718, after three 0.218, after four 0.052 and after five 0.010: each term takes more than half of what the one before it left.`, `In x = 1 il valore vero è 2,718. La mancanza dopo un termine è 1,718, dopo due 0,718, dopo tre 0,218, dopo quattro 0,052 e dopo cinque 0,010: ogni termine si prende più di metà di quello che ha lasciato il precedente.`)}
      style={{width:"100%",display:"block"}}>
      {rows.map((r,i)=>{
        const y=24+i*RH
        const w=Math.max(1.5,(r.err/max)*(x1-x0))
        return<g key={r.n}>
          <text x={x0-8} y={y+11} fontSize={figPx(12.5,k,12.5)} textAnchor="end" fontWeight={700}
            fontFamily="'DM Mono',monospace" fill={lab} {...figHalo(bg)}>
            {r.n}
          </text>
          <rect x={x0} y={y+1.5} width={w} height={14} rx={3} fill={pal.warm} opacity={0.85}/>
          <text x={x0+w+7} y={y+11} fontSize={figPx(12.5,k,12.5)} fontWeight={800}
            fontFamily="'DM Mono',monospace" fill={TXT(pal.warmT,dark)} {...figHalo(bg)}>
            {tr(r.err.toFixed(3), (r.err).toFixed(3).replace(".", ","))}
          </text>
        </g>
      })}
      {/* A BASELINE OF 11 PUTS THE BOX ABOVE THE FRAME. The label is the
          only thing on this figure that reached outside its own svg, by 3px
          at phone width, which a card with overflow hidden would clip. */}
      <text x={6} y={14} fontSize={figPx(11.5,k,11.5)} fontWeight={700}
        fontFamily="'DM Mono',monospace" fill={lab} {...figHalo(bg)}>{tr(<>terms</>, <>termini</>)}</text>
      <text x={x0} y={H-4} fontSize={figPx(12,k,12)} fontWeight={700}
        fontFamily="'DM Mono',monospace" fill={lab} {...figHalo(bg)}>{tr(<>how far short of 2.718</>, <>quanto manca a 2,718</>)}</text>
    </svg>
  </div>
}

function Seq_S5({next, dark}) {
  const pal = P(dark)
  // See the note beside this slide’s closing question.
  const [walked, setWalked] = useState(false)
  const [terms, setTerms] = useState(1)
  // Not 1: the closing MCQ asks what three terms give at x = 1, and the
  // readout above prints the partial sum to four places, so a default of 1
  // puts the keyed answer on screen before the question. The slider still
  // reaches 1; it just does not open there.
  const [x, setX] = useState(1.2)
  const [ans, setAns] = useState(null)
  const ok = ans

  // Taylor series for e^x: sum x^n/n!
  function factorial(n){let f=1;for(let i=2;i<=n;i++)f*=i;return f}
  const partials = Array.from({length:terms},(_,k)=>Math.pow(x,k)/factorial(k))
  const partial = partials.reduce((a,b)=>a+b,0)
  const exact = Math.exp(x)


  // Pi watched this question in silence before. A miss now brings a real
  // hand on the first attempt, because a second blind guess teaches nothing.
  const pi = useCoachCompanion({ dark, wrongThreshold: 1 })

  return <>
    <CoachTakeover {...pi.takeoverProps}/>
    <SlideIntro dark={dark} beats={[
      { mood:"thinking", eyebrow:"Coach Pi",
        text:tr("Your calculator has never once computed eˣ. It adds polynomial terms until the error drops off the display.", "La tua calcolatrice non ha mai calcolato eˣ nemmeno una volta. Somma termini di un polinomio finché l'errore non sparisce dal display.") },
    ]}/>
    {/* A route: one beat at a time, the way on says where it goes, and
        nothing the reader has not reached yet sits below them. */}
    <Path stack dark={dark} col={pal.sand} beats={[
      {node:<>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={pal.warm}>{tr(<>Taylor series</>, <>Serie di Taylor</>)}</SlideEyebrow>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",fontWeight:700,color:pal.ink,marginBottom:"0.4rem"}}>{tr(<>
        Your calculator doesn’t know eˣ. It knows sequences.
      </>, <>La tua calcolatrice non conosce eˣ. Conosce le successioni.</>)}</div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.9rem,8vw,2.6rem)",fontWeight:800,letterSpacing:"-0.015em",
        color:pal.warmT,lineHeight:1.2,marginBottom:"0.95rem"}}>{tr(<>
        Nearly every function you use is an infinite polynomial.
      </>, <>Quasi ogni funzione che usi è un polinomio infinito.</>)}</div>
      {/* THE THREAD. Simone: "sembra che ogni slide di un modulo sia
          sconnessa dall'altra ... magari una slide di prima può essere
          utile per spiegare meglio un argomento successivo." This chapter
          already hands over cleanly for its first five pages and then stops
          doing it, exactly where the ideas get big. These three lines put
          the thread back. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.24rem,4vw,1.34rem)",
        fontWeight:500,color:pal.ink,lineHeight:1.6,
        marginTop:"0.75rem",marginBottom:"1rem",
        padding:"0.85rem 1rem",borderRadius:14,
        borderLeft:`5px solid ${pal.sand}`,
        background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>{tr(<>
        You have just added infinitely many numbers and landed on exactly 2. Hold on to that,
        because somebody is about to do something outrageous with it: if an endless sum can
        come to a number, then an endless sum of <i>powers of x</i> can come to a whole function, and <b style={{color:pal.sandT,fontWeight:800}}>the one in your pocket is doing it right now, a few hundred times a second</b>.
      </>, <>Hai appena sommato infiniti numeri e sei arrivato esattamente a 2. Tienilo stretto, perché qualcuno sta per farci qualcosa di oltraggioso: se una somma senza fine può dare un numero, allora una somma senza fine di <i>potenze di x</i> può dare un'intera funzione, e <b style={{color:pal.sandT,fontWeight:800}}>quella che hai in tasca lo sta facendo proprio adesso, qualche centinaio di volte al secondo</b>.</>)}</div>
      {/* POLYNOMIALS ALSO HAS A TAYLOR SLIDE, with the same opening move
          and very nearly the same line about a phone that does not know
          what sine is. Said once, the difference between the two is worth
          having: there the sum stopped after a few terms and stayed an
          approximation, and here it does not stop. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontStyle:"italic",
        fontWeight:400,color:pal.ink,lineHeight:1.65,marginBottom:"0.85rem"}}>{tr(<>
        Polynomials built one of these by hand, pinning down a fake for sine one coefficient at
        a time. That one stopped after a few terms, so it stayed a fake, good near zero and
        drifting further out. <b style={{color:pal.sandT,fontWeight:800}}>Refuse to stop and the drift has nowhere left to hide.</b></>, <>Nei Polinomi ne hai costruita una a mano, fissando un falso seno un coefficiente alla volta. Quella si fermava dopo pochi termini, quindi restava un falso, buono vicino a zero e sempre più lontano più in là. <b style={{color:pal.sandT,fontWeight:800}}>Rifiuta di fermarti e lo scarto non ha più dove nascondersi.</b></>)}
      </div>
    </motion.div>

    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.2,duration:0.4}}
      style={{borderRadius:12,overflow:"hidden",marginBottom:"0.9rem",
        boxShadow:dark?"0 4px 24px rgba(168,137,62,0.25)":"0 4px 20px rgba(168,137,62,0.12)"}}>
      <div style={{background:dark?"#1a1208":"#fff8ee",padding:"0.8rem 1.2rem",
        borderBottom:`2px solid ${pal.sand}33`}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
          color:pal.sandT,fontWeight:700,letterSpacing:"0.07em",
          marginBottom:"0.4rem"}}>{tr(<>
          Taylor series for eˣ
        </>, <>Serie di Taylor di eˣ</>)}</div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.3rem,6.1vw,2.15rem)",letterSpacing:"-0.02em",
          color:pal.ink,fontWeight:800,lineHeight:1.35}}>
          eˣ = <span style={{color:pal.warmT}}>1</span>{" "}+{" "}
          <span style={{color:pal.sageT}}>x</span>{" "}+{" "}
          <span style={{color:pal.sandT}}>x²/2!</span>{" "}+{" "}
          <span style={{color:TXT("#7b5ea7", dark)}}>x³/3!</span>{" "}+ …
        </div>
        {/* The exclamation marks are factorials, and Combinatorics sits ten
            chapters further on in the reading order that the home page uses
            (CHAPTER_ORDER in skillChapters.js, discipline by discipline), so
            on first reading they look like punctuation inside a formula.
            One line settles it. */}
        <div style={{fontSize:"1.12rem",color:pal.ink,lineHeight:1.7,marginTop:"0.45rem"}}>{tr(<>
          The mark after a number means multiply it down to 1: 2! is 2·1 = 2, and 3! is
          3·2·1 = 6. Nothing else about it is needed here, only that the bottoms grow
          very fast.
        </>, <>Il segno dopo un numero vuol dire moltiplicalo scendendo fino a 1: 2! è 2·1 = 2, e 3! è 3·2·1 = 6. Qui non serve sapere nient'altro, solo che i denominatori crescono molto in fretta.</>)}</div>
        {/* AND THE OTHER UNFAMILIAR CHARACTER IS e. Logarithms &amp; Exp, where
            it is built properly out of the one base that grows at its own
            size, sits two chapters further on in the reading order, so on
            this page eˣ is a letter the reader has never been introduced to,
            standing in the hero equation. The factorial line above settles !
            and said nothing about it. This slide needs exactly two facts
            about e and no more: it is a fixed number, and eˣ is a real
            function the calculator can evaluate. */}
        <div style={{fontSize:"1.12rem",color:pal.ink,lineHeight:1.7,marginTop:"0.45rem"}}>{tr(<>
          And e, if you have not met it: a fixed number, 2.718…, the way π is a fixed number.
          So eˣ is that one number raised to the power x, a perfectly ordinary function with a
          button of its own. Why mathematics settled on that number rather than 2 or 10 is a
          chapter in itself, and nothing here waits on it.
        </>, <>E e, se non l'hai ancora incontrato: un numero fisso, 2,718…, come π è un numero fisso. Quindi eˣ è quel numero elevato alla potenza x, una funzione del tutto normale con un tasto tutto suo. Perché la matematica abbia scelto quel numero invece di 2 o di 10 è un capitolo a sé, e qui niente aspetta quella risposta.</>)}</div>
      </div>
      <div style={{background:dark?"rgba(168,137,62,0.11)":"rgba(168,137,62,0.11)",
        padding:"0.8rem 1.1rem",borderRight: `1.5px solid ${pal.sand}`, borderBottom: `1.5px solid ${pal.sand}`, borderLeft: `1.5px solid ${pal.sand}`,borderTop:"none",
        fontSize:"1.2rem",color:pal.ink,lineHeight:1.85}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:700,
          color:pal.ink,lineHeight:1.6,marginBottom:"0.6rem"}}>{tr(<>
          Every term cleans up the mess the one before it left.
        </>, <>Ogni termine sistema il disordine lasciato da quello prima.</>)}</div>
        {/* The errors at one, two and three terms are 1.718, 0.718 and
            0.218, so "within 1.7 / within 0.7 / within 0.2" is false every
            time, by a hair each, which is the worst kind of wrong on a slide
            about knowing your error exactly. The real numbers are stated
            instead, and they say something the rounded ones could not. */}
        <TaylorShrink dark={dark}/>
        <div style={{display:"flex",flexDirection:"column",gap:"0.45rem"}}>
          {[
            // The qualification about tuned polynomials sat between the claim
            // and its payoff, so the reader met the exception before they had
            // finished believing the rule. Three beats, three lines.
            {c:pal.sand, t:<>
              <div>{tr(<><strong>This is the idea behind how calculators work.</strong> Type eˣ,
                sin(x) or cos(x) and the chip never touches the function: it evaluates a
                short polynomial.</>, <><strong>È questa l'idea dietro il funzionamento delle calcolatrici.</strong> Scrivi eˣ, sin(x) o cos(x) e il chip non tocca mai la funzione: calcola un breve polinomio.</>)}</div>
              <div style={{marginTop:"0.4rem"}}>{tr(<>In practice the chip uses one tuned for even
                error across the whole range, not the Taylor one, which is sharpest at a
                single point.</>, <>In pratica il chip ne usa uno regolato per avere un errore uniforme su tutto l'intervallo, non quello di Taylor, che è più preciso in un solo punto.</>)}</div>
              <div style={{marginTop:"0.4rem"}}>{tr(<>But the move is the same: replace the function
                by finitely many multiplications and adds.</>, <>Ma la mossa è la stessa: sostituire la funzione con un numero finito di moltiplicazioni e somme.</>)}</div></>},
          ].map(({c,t},i)=>(
            <div key={i} style={{padding:"0.6rem 0.85rem",borderRadius:12,borderLeft:`4px solid ${c}`,
              background:dark?`${c}12`:`${c}08`,fontFamily:"'Fraunces',serif",
              fontSize:"1.3rem",color:pal.ink,lineHeight:1.7}}>{t}</div>
          ))}
        </div>
      </div>
    </motion.div>

      </>},
      {cue:tr("Where the coefficients come from", "Da dove vengono i coefficienti"), node:<>
    {/* The eˣ series printed as a given never says where 1/n! comes from,
        nor how you would build the series for any other function, which is
        the formula the whole topic is named after. The coefficient rule is
        short, it is the reason the factorials appear at all, and without it
        Taylor series look like a fact about eˣ instead of a general
        machine. */}
    {/* The beat's cue above already prints this heading, so the card wears
        a label of its own rather than the same words twice. */}
    <KeyIdea dark={dark} col={pal.sand} kicker={tr("what fixes every one of them", "che cosa li fissa tutti")}
      reach={<>{tr(<>Whenever a function is hard and a polynomial would do: solving equations numerically, estimating a physical model near an operating point, or writing the code inside a calculator.</>, <>Ogni volta che una funzione è difficile e basterebbe un polinomio: risolvere equazioni numericamente, stimare un modello fisico vicino a un punto di lavoro, o scrivere il codice dentro una calcolatrice.</>)}</>}>
      {/* "VALUE, SLOPE, CURVATURE, AND EVERY DERIVATIVE AFTER THAT" is
          chapter 21 written into chapter 6. Simone's test is whether the
          reader, looking back, has the means to understand this fully, and
          nobody here has met a derivative. The demand is described in words
          that need nothing, and where the rule comes from is named as a
          debt rather than pretended away. */}{tr(<>
      One demand fixes every coefficient at once: make the polynomial agree with f at 0 as
      closely as a polynomial can be made to agree with anything,{" "}
      <span style={{color:pal.sandT}}>one feature at a time, for ever</span>. The tool that says
      what those features are gets a chapter of its own later on. What it produces is this.
      </>, <>Una sola richiesta fissa tutti i coefficienti insieme: fai coincidere il polinomio con f in 0 il più possibile, quanto un polinomio può coincidere con qualunque cosa, <span style={{color:pal.sandT}}>una caratteristica alla volta, per sempre</span>. Lo strumento che dice quali sono quelle caratteristiche avrà più avanti un capitolo tutto suo. Quello che produce è questo.</>)}<div style={{textAlign:"center",padding:"0.95rem 0.7rem",borderRadius:12,marginTop:"0.65rem",
        background:dark?`${pal.sand}16`:`${pal.sand}0b`,border:`1.5px solid ${pal.sand}66`}}>
        {/* The series is the card, so it holds one line: at 1.7rem it needed
            393px in 245 and broke after the sigma. */}
        <div className="kaus-nowrap-wide"
          style={{fontFamily:"'DM Mono',monospace",fontSize:"clamp(0.95rem,4.2vw,1.7rem)",
          fontWeight:800,color:pal.ink,lineHeight:1.45}}>
          f(x) = ∑ <span style={{color:pal.sandT}}>f⁽ⁿ⁾(0)/n!</span> · xⁿ
        </div>
      </div>
      <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.7,
        fontWeight:400,marginTop:"0.75rem"}}>{tr(<>
        The <b style={{color:pal.warmT}}>n!</b> is not decoration, and it is the part you can
        check from here: it is the factorial of the power it sits under, 2! under x² and 3! under
        x³. It is also what makes the terms collapse fast enough that an infinite sum of them
        comes to a number you can write down.
      </>, <>L'<b style={{color:pal.warmT}}>n!</b> non è decorazione, ed è la parte che puoi controllare da qui: è il fattoriale della potenza sotto cui sta, 2! sotto x² e 3! sotto x³. È anche quello che fa crollare i termini abbastanza in fretta da far dare a una loro somma infinita un numero che puoi scrivere.</>)}</div>
      <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.7,
        fontWeight:400,marginTop:"0.6rem"}}>{tr(<>
        For <b style={{color:pal.warmT,fontFamily:"'DM Mono',monospace"}}>eˣ</b> that rule hands
        back the simplest answer it ever gives: every coefficient comes out as{" "}
        <b style={{color:pal.sandT,fontFamily:"'DM Mono',monospace"}}>1/n!</b> exactly. That is the
        series above, and it is why the terms die so fast, because a factorial outruns xⁿ for
        every x there is.
      </>, <>Per <b style={{color:pal.warmT,fontFamily:"'DM Mono',monospace"}}>eˣ</b> quella regola restituisce la risposta più semplice che dia mai: ogni coefficiente viene esattamente <b style={{color:pal.sandT,fontFamily:"'DM Mono',monospace"}}>1/n!</b>. È la serie qui sopra, ed è il motivo per cui i termini muoiono così in fretta, perché un fattoriale supera xⁿ per ogni x che esista.</>)}</div>
    </KeyIdea>

      </>},
      {cue:tr("Why nearly, and not every function", "Perché quasi, e non ogni funzione"), node:<>
    {/* The "nearly" in the hero line is load-bearing, and the function that
        breaks it is the best single fact on this slide. Smooth is not the
        same as analytic, and the gap between them is worth a card. */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.25}}
      className="kaus-cardx" style={{borderRadius:12,padding:"1rem 1.15rem",marginBottom:"0.9rem",
        border:`2px solid ${pal.sage}`,background:dark?`${pal.sage}12`:`${pal.sage}08`}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
        letterSpacing:"0.07em",textTransform:"uppercase",color:pal.sageT,marginBottom:"0.4rem"}}>{tr(<>
        Why nearly, and not every
      </>, <>Perché quasi, e non ogni</>)}</div>
      {/* THE COUNTEREXAMPLE e^(−1/x²) AND THE WORD ANALYTIC CAME OUT OF
          HERE. The card argued that being infinitely differentiable does
          not buy you the series, which is true, beautiful, and unreadable in
          chapter 6: it rests on differentiating a function infinitely many
          times, a chapter 21 idea, and it names a class of function the
          project never uses again. It also ran to over a thousand pixels of
          prose on a slide that already has three long cards. The word
          "nearly" in the hero line still needs an answer, and the honest
          short answer is the one left below. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:800,
        color:pal.ink,lineHeight:1.35,marginBottom:"0.5rem"}}>{tr(<>
        A few functions sit there and refuse.
      </>, <>Alcune funzioni stanno lì e si rifiutano.</>)}</div>
      <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.78}}>{tr(<>
        Not every function equals its own series. There are ones that hand back a series which
        converges beautifully and converges to <b style={{color:pal.sageT}}>the wrong
        function</b>, and telling those apart is a question for much later. Everything you will
        meet here, and everything inside your calculator, is on the safe side of it.
      </>, <>Non ogni funzione è uguale alla propria serie. Ce ne sono che restituiscono una serie che converge benissimo e converge alla <b style={{color:pal.sageT}}>funzione sbagliata</b>, e distinguerle è una domanda per molto più avanti. Tutto quello che incontrerai qui, e tutto quello che c'è nella tua calcolatrice, sta dalla parte sicura.</>)}</div>
    </motion.div>

      </>},
      {cue:tr("Add terms yourself and watch it close in", "Aggiungi tu i termini e guardala avvicinarsi"), node:<>
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.2}}
      whileHover={{boxShadow:dark?`0 8px 28px ${pal.warm}33`:`0 8px 24px ${pal.warm}22`}}
      style={{background:dark?"#1a1510":"#faf7f2",
        border:`2px solid ${pal.warm}44`,borderRadius:16,padding:"1.1rem",marginBottom:"0.9rem",
        boxShadow:dark?"0 3px 14px rgba(0,0,0,0.3)":"0 3px 12px rgba(0,0,0,0.06)"}}>
      {/* What the two sliders settle. */}
      <ActionPill dark={dark} col={pal.warm} icon="+" axis="y">{tr(<>Add terms</>, <>Aggiungi termini</>)}</ActionPill>
      {/* These two slider labels are full readouts, not captions: at
          1.02rem monospace "🎚️ terms = 50" is about 127px and a hard
          half-column on a phone is 119px, so the number being dragged runs
          out of its own cell (the x readout on S8, which also carries its
          "(|x|≥1 ✗)" verdict, runs about 210px into the same 119px).
          auto-fit puts one slider per row there and keeps the pair side by
          side on any screen that can hold both. */}
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(160px, 100%), 1fr))",gap:"0.6rem",marginBottom:"0.9rem"}}>
        <div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
            color:pal.warmT,fontWeight:700,marginBottom:"0.2rem",
            display:"flex",alignItems:"center",gap:"0.3rem"}}>
            {tr(<><span aria-hidden="true">🎚️</span>terms = {terms}</>, <><span aria-hidden="true">🎚️</span>termini = {terms}</>)}
          </div>
          <PiSlider dark={dark} value={terms} onChange={setTerms} min={1} max={8} step={1}
            color={pal.warm} trackColor={pal.bdr} ariaLabel={tr("terms", "termini")}/>
        </div>
        <div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
            color:pal.sageT,fontWeight:700,marginBottom:"0.2rem",
            display:"flex",alignItems:"center",gap:"0.3rem"}}>
            <span aria-hidden="true">📍</span>x = {x.toFixed(1)}
          </div>
          <PiSlider dark={dark} value={x} onChange={setX} min={0} max={2} step={0.1}
            color={pal.sage} trackColor={pal.bdr} ariaLabel="x"/>
        </div>
      </div>

      {/* Term breakdown */}
      <div style={{display:"flex",gap:"0.3rem",flexWrap:"wrap",marginBottom:"0.8rem"}}>
        {/* The first two chips carry the terms as the series above prints
            them, 1, x and x²/2!, so the chips and the hero equation say the
            same thing. "x⁰/1" and "x¹/1" put a denominator that is not in
            the series beside a power nobody writes. */}
        {partials.map((v,k)=>(
          <div key={k} style={{padding:"0.35rem 0.7rem",borderRadius:6,
            background:dark?`${pal.warm}18`:`${pal.warm}0a`,
            border:`1.5px solid ${pal.warm}55`,textAlign:"center"}}>
            {/* The chip's top line is the TERM, matching the hero series
                above it, so it is not a caption on the value. */}
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
              color:pal.ink2,marginBottom:"0.1rem"}}>
              {k===0?"1":k===1?"x":`x${sup(k)}/${k}!`}
            </div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",
              color:pal.warmT,fontWeight:800}}>{tr(v.toFixed(3), (v).toFixed(3).replace(".", ","))}</div>
          </div>
        ))}
      </div>

      {/* Comparison */}
      {/* These two labels say which number is which, so they are the last
          text a reader can do without: at 0.75rem they were the smallest
          body text in the module, and they are 1rem now. The fixed halves
          become auto-fit because a six-character 1.8rem figure like 7.3891
          wants about 104px and had 88px, so on a phone the value the whole
          slider exists to move ran outside its own card. */}
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(150px, 100%), 1fr))",gap:"0.5rem"}}>
        <div style={{padding:"0.8rem 1rem",borderRadius:12,
          background:dark?`${pal.warm}18`:`${pal.warm}0a`,
          border:`2px solid ${pal.warm}`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
            color:pal.warmT,fontWeight:700,marginBottom:"0.2rem"}}>Taylor ({terms} {terms===1?tr("term", "termine"):tr("terms", "termini")})</div>
          <motion.div key={partial.toFixed(4)} initial={{scale:1.2}} animate={{scale:1}}
            transition={{type:"spring",stiffness:420,damping:17}}
            style={{fontFamily:"'DM Mono',monospace",fontSize:"1.7rem",
            color:pal.warmT,fontWeight:800}}>{partial.toFixed(4)}</motion.div>
        </div>
        <div style={{padding:"0.8rem 1rem",borderRadius:12,
          background:dark?`${pal.sage}18`:`${pal.sage}0a`,
          border:`2px solid ${pal.sage}`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
            color:pal.sageT,fontWeight:700,marginBottom:"0.2rem"}}>{tr(<>Exact e^</>, <>e^ esatto</>)}{x.toFixed(1)}</div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.7rem",
            color:pal.sageT,fontWeight:800}}>{exact.toFixed(4)}</div>
        </div>
      </div>
      {/* The whole point of the slider is that the error collapses, so the
          error is the hero readout, live: adding a term is felt as the gap
          visibly dying rather than as two numbers quietly agreeing. */}
      <div style={{textAlign:"center",marginTop:"0.8rem"}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",color:pal.ink2,
          fontWeight:700,letterSpacing:"0.06em",textTransform:"uppercase"}}>{tr(<>error</>, <>errore</>)}</div>
        <motion.div key={Math.abs(exact-partial).toFixed(5)} initial={{scale:1.25}} animate={{scale:1}}
          transition={{type:"spring",stiffness:420,damping:17}}
          style={{fontFamily:"'DM Mono',monospace",fontSize:"clamp(1.75rem,7.2vw,2.3rem)",fontWeight:800,
            color:TXT(Math.abs(exact-partial)<0.01?pal.sageT:pal.sandT, dark),lineHeight:1.15}}>
          {Math.abs(exact-partial).toFixed(5)}
        </motion.div>
      </div>
    </motion.div>
      </>},
    ]} onDone={()=>setWalked(true)}/>
    {/* THE CLOSING QUESTION USED TO BE ON SCREEN FROM THE FIRST FRAME.
        It is written after the path, which renders its beats one page at
        a time, so while the reader was still looking at the cue for the
        next beat the question underneath was already asking about a card
        they had not opened: "the card above left you with |aₙ − 2| = 1/n"
        with nothing above but an unopened banner. A question is the one
        thing a gate is for, and the gate it wants is having walked the
        path it is about. */}
    {walked && (<>

    {/* `trap` is literal here: the option "1+1+1 = 3" is what you get by
        reading 2! as 1, and it is the mistake this question exists to
        catch. */}
    {/* The tip names what kind of decision this is and the hint keeps the
        move. A tip pointing at the denominator of the third term, as the
        hint already does, says it twice, and between them they give the
        question away. */}
    <MCQ dark={dark} topic={tr("Truncating the series", "Troncare la serie")} accent={pal.warm}
      flavour="trap"
      // One sentence. A second one would be the question, reworded.
      coachTip={tr("Settle which three terms you are adding, because the third is the first that is not just x.", "Decidi quali tre termini stai sommando, perché il terzo è il primo che non è solo x.")}
      q={<>{tr(<>Cut it off early.{" "}
        <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontSize:"1.85rem",fontWeight:800,color:pal.warmT,
          display:"inline-block",padding:"0 0.15em"}}>eˣ = 1 + x + x²/2! + …</span>{" "}
        <b style={{color:pal.warmT}}>What do the first three terms give at x = 1?</b></>, <>Tagliala presto. <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontSize:"1.85rem",fontWeight:800,color:pal.warmT,
          display:"inline-block",padding:"0 0.15em"}}>eˣ = 1 + x + x²/2! + …</span> <b style={{color:pal.warmT}}>Che cosa danno i primi tre termini in x = 1?</b></>)}</>}
      hint={[
        <>{tr(<>Write the three terms out in symbols first, <strong>1 + x + x²/2!</strong>, and do not substitute anything yet.</>, <>Scrivi prima i tre termini in simboli, <strong>1 + x + x²/2!</strong>, e non sostituire ancora niente.</>)}</>,
        <>{tr(<>Now put x = 1 in. The one thing that can go wrong is the denominator of the third term, so work out what <strong>2!</strong> is deliberately instead of by eye.</>, <>Ora metti x = 1. L'unica cosa che può andare storta è il denominatore del terzo termine, quindi calcola <strong>2!</strong> apposta invece che a occhio.</>)}</>,
      ]}
      options={["1+1+0.5 = 2.5","1+1+1 = 3","1+0.5+0.25 = 1.75","1+1+0.25 = 2.25"]}
      correct={0}
      wrongNotes={[
        null,
        tr("That reads 2! as 1. The third term is x²/2!, and 2! is 2·1 = 2, so at x = 1 it is 1/2 rather than 1. This is the one mistake the question exists to catch.", "Quello legge 2! come 1. Il terzo termine è x²/2!, e 2! è 2·1 = 2, quindi in x = 1 vale 1/2 e non 1. È l'unico errore che questa domanda esiste per cogliere."),
        tr("Those are the terms of a different series, 1 + 1/2 + 1/4. The second term of eˣ is x itself, which at x = 1 is 1, not a half.", "Quelli sono i termini di un'altra serie, 1 + 1/2 + 1/4. Il secondo termine di eˣ è x stesso, che in x = 1 vale 1, non un mezzo."),
        tr("That is x²/4, which would need 2! to be 4. 2! is 2, so the third term is a half.", "Questo è x²/4, che vorrebbe 2! uguale a 4. 2! è 2, quindi il terzo termine è un mezzo."),
      ]}
      explanation={<>
        <ExSteps dark={dark} accent={pal.warm} steps={[
          <>{tr(<>At x = 1 the three terms are 1, 1 and 1²/2!, and that third one is <strong>0.5</strong>.</>, <>In x = 1 i tre termini sono 1, 1 e 1²/2!, e quel terzo vale <strong>0,5</strong>.</>)}</>,
          <>{tr(<>Their total is <strong>2.5</strong>, against a true value of e ≈ 2.718. Three terms leave you about 0.22 short.</>, <>Il loro totale è <strong>2,5</strong>, contro un valore vero di e ≈ 2,718. Tre termini ti lasciano circa 0,22 sotto.</>)}</>,
        ]}/>
        <ExNote dark={dark} accent={pal.warm} label={tr("Where the error goes next", "Dove va l'errore dopo")}>{tr(<>
          The fourth term is 1/3! ≈ <strong>0.167</strong>, which swallows most of what is left. Each
          extra term is a smaller correction than the one before it, which is why truncating is
          safe at all.
        </>, <>Il quarto termine è 1/3! ≈ <strong>0,167</strong>, che si mangia quasi tutto quello che resta. Ogni termine in più è una correzione più piccola di quella prima, ed è per questo che troncare è sicuro.</>)}</ExNote>
      </>}
      takeaway={<>{tr(<>A truncated Taylor series is an approximation with a known error, not a guess, and known without knowing the answer: every term after 1/3! is at most a quarter of the one before, so the whole tail is under (1/3!)·1/(1−1/4) ≈ 0.22. That is the difference between an estimate and a bound.</>, <>Una serie di Taylor troncata è un'approssimazione con un errore noto, non un'ipotesi, e noto senza conoscere la risposta: ogni termine dopo 1/3! è al più un quarto di quello prima, quindi tutta la coda sta sotto (1/3!)·1/(1−1/4) ≈ 0,22. È la differenza tra una stima e una maggiorazione.</>)}</>}
      onAnswer={v=>{if(v){pi.clearWrong();setAns(true)}else{pi.bumpWrong(tr("Work out the third term on its own before adding anything. It is x squared over 2 factorial, so write out what 2 factorial actually is rather than reading the 2 off the exponent.", "Calcola il terzo termine da solo prima di sommare qualunque cosa. È x al quadrato su 2 fattoriale, quindi scrivi quanto fa davvero 2 fattoriale invece di leggere il 2 dall'esponente."))}}}
    />

    {/* No duplicate "Key idea" strip here; see the note on S1. */}
    {ok&&(
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
        <SlideVerdict dark={dark}/>
        <LevelBadge dark={dark} label={tr("eˣ = Σ xⁿ/n! : analytic functions as infinite polynomials", "eˣ = Σ xⁿ/n! : le funzioni analitiche come polinomi infiniti")}/>
        <Next dark={dark} onClick={next} label={tr("A faster test than filling buckets →", "Un test più veloce che riempire secchi →")}/>
      </motion.div>
    )}
    </>)}
  </>
}

// ── Ratio test, live: drag n and watch the ratio itself settle toward the
//    limit. The algebraic reduction (n+1)/(2n) is a running readout tied
//    to the slider, not a derivation to read first. ───────────────────────────
function RatioLimitExplorer({dark}) {
  const pal = P(dark)
  const [n, setN] = useState(2)
  const an = n/Math.pow(2,n)
  const an1 = (n+1)/Math.pow(2,n+1)
  const ratio = an1/an // = (n+1)/(2n)

  return (
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.15}}
      style={{borderRadius:12,overflow:"hidden",marginBottom:"0.9rem",
        boxShadow:dark?"0 4px 20px rgba(0,0,0,0.35)":"0 4px 16px rgba(0,0,0,0.08)"}}>
      {/* The sequence this explorer runs on is the object, not an 0.82rem
          uppercase eyebrow smaller than any number it produces. The eyebrow
          keeps the panel's name. */}
      <div style={{background:dark?"#1a1208":"#fff8ee",padding:"0.7rem 1.1rem",
        borderBottom:`2px solid ${pal.warm}33`}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
          color:pal.warmT,fontWeight:800,textTransform:"uppercase",letterSpacing:"0.12em",
          marginBottom:"0.2rem"}}>{tr(<>
          Ratio test in motion
        </>, <>Il criterio del rapporto in movimento</>)}</div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:800,
          color:pal.ink,letterSpacing:"-0.015em",lineHeight:1.25}}>
          aₙ = <span style={{color:pal.warmT}}>n/2ⁿ</span>
        </div>
      </div>
      <div className="kaus-cardx" style={{background:dark?"#120e04":"#fffcf5",padding:"1.1rem 1.1rem",
        borderRight: `1.5px solid ${pal.warm}44`, borderBottom: `1.5px solid ${pal.warm}44`, borderLeft: `1.5px solid ${pal.warm}44`,borderTop:"none"}}>

        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
          fontWeight:700,lineHeight:1.6,marginBottom:"0.6rem",textAlign:"center"}}>{tr(<>
          Where does the ratio of consecutive terms end up?
        </>, <>Dove finisce il rapporto tra termini consecutivi?</>)}</div>
        <ActionPill dark={dark} col={pal.warm} icon="→" axis="x">{tr(<>Push n up</>, <>Aumenta n</>)}</ActionPill>

        <div style={{display:"flex",alignItems:"center",gap:"0.8rem",marginBottom:"0.9rem"}}>
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,color:pal.warmT,
            display:"flex",alignItems:"center",gap:"0.3rem"}}><span aria-hidden="true">🎚️</span>n =</span>
          <div style={{flex:1}}>
            <PiSlider dark={dark} value={n} onChange={setN} min={1} max={30} step={1}
              color={pal.warm} trackColor={pal.bdr} ariaLabel="n"/>
          </div>
          <motion.span key={n} initial={{scale:1.3}} animate={{scale:1}} transition={{type:"spring",stiffness:400,damping:15}}
            style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",
            color:pal.warmT,fontWeight:700,minWidth:32,display:"inline-block"}}>{n}</motion.span>
        </div>

        {/* "aₙ₊₁ = 6/2⁶" is twelve monospace characters at 0.98rem, about
            113px, in a half-column that leaves 91px: the label naming which
            term you are looking at overflows on a phone. auto-fit gives it
            the full width there. */}
        <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(150px, 100%), 1fr))",gap:"0.5rem",marginBottom:"0.9rem"}}>
          <div style={{padding:"0.7rem 0.9rem",borderRadius:12,
            background:dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.03)",border:`1px solid ${pal.bdr}`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",color:pal.ink2,marginBottom:"0.15rem"}}>aₙ = {n}/2{sup(n)}</div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",color:pal.ink,fontWeight:800}}>{an.toFixed(5)}</div>
          </div>
          <div style={{padding:"0.7rem 0.9rem",borderRadius:12,
            background:dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.03)",border:`1px solid ${pal.bdr}`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",color:pal.ink2,marginBottom:"0.15rem"}}>aₙ₊₁ = {n+1}/2{sup(n+1)}</div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",color:pal.ink,fontWeight:800}}>{an1.toFixed(5)}</div>
          </div>
        </div>

        <div style={{padding:"0.9rem 1rem",borderRadius:12,
          background:dark?`${pal.warm}18`:`${pal.warm}0a`,border:`2px solid ${pal.warm}`,marginBottom:"0.7rem"}}>
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"baseline",marginBottom:"0.5rem",flexWrap:"wrap",gap:"0.3rem"}}>
            <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",color:pal.warmT,fontWeight:700}}>aₙ₊₁/aₙ = (n+1)/(2n)</span>
            <motion.span key={n} initial={{scale:1.25}} animate={{scale:1}}
              transition={{type:"spring",stiffness:420,damping:17}}
              style={{display:"inline-block",fontFamily:"'DM Mono',monospace",fontSize:"clamp(1.75rem,7.2vw,2.3rem)",
                color:pal.warmT,fontWeight:800}}>{ratio.toFixed(4)}</motion.span>
          </div>
          <div style={{height:16,borderRadius:6,position:"relative",overflow:"hidden",
            background:dark?"rgba(255,255,255,0.06)":"rgba(0,0,0,0.05)"}}>
            <div style={{position:"absolute",left:"50%",top:0,bottom:0,width:2,background:pal.sage,zIndex:1}}/>
            <motion.div animate={{width:`${Math.min(100,ratio*100)}%`}} transition={{duration:0.3}}
              style={{height:"100%",background:pal.warm,borderRadius:6}}/>
          </div>
          <div style={{display:"flex",justifyContent:"flex-end",marginTop:"0.2rem"}}>
            {/* The sage rule down the middle of the bar IS the limit, so the
                label saying so is the same colour as the mark and large
                enough for the two to identify each other, rather than
                0.95rem type below every figure it explains. */}
            {tr(<><span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",color:pal.sageT,fontWeight:800}}>↑ limit = 1/2</span></>, <><span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",color:pal.sageT,fontWeight:800}}>↑ limite = 1/2</span></>)}
          </div>
        </div>

        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:700,
          color:TXT(n<15?pal.ink2:pal.sageT, dark),textAlign:"center",lineHeight:1.6}}>
          {n<5?tr("Still dropping.", "Sta ancora scendendo.")
           :n<15?tr("Closing in on 1/2 now.", "Ora si sta avvicinando a 1/2.")
           :tr("Barely moving. It has settled on L = 1/2 < 1, so the series converges.", "Si muove appena. Si è assestato su L = 1/2 < 1, quindi la serie converge.")}
        </div>
      </div>
    </motion.div>
  )
}

// ── Seq_S6: Ratio test ─────────────────────────────────────────────────────────
function Seq_S6({next, dark}) {
  const pal = P(dark)
  // See the note beside this slide’s closing question.
  const [walked, setWalked] = useState(false)
  const [ansS6, setAnsS6] = useState(null)

  return <>
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:tr("When nothing else fits, compare a term with the one after it. That ratio tells you almost everything.", "Quando non va bene nient'altro, confronta un termine con quello dopo. Quel rapporto ti dice quasi tutto.") },
    ]}/>
    {/* A route: one beat at a time, the way on says where it goes, and
        nothing the reader has not reached yet sits below them. */}
    <Path stack dark={dark} col={pal.sand} beats={[
      {node:<>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={pal.sage}>{tr(<>The ratio test</>, <>Il criterio del rapporto</>)}</SlideEyebrow>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",fontWeight:700,color:pal.ink,marginBottom:"0.4rem"}}>{tr(<>
        Filling buckets by hand does not scale. You want a faster test.
      </>, <>Riempire secchi a mano non è praticabile in grande. Ti serve un test più veloce.</>)}</div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.9rem,8vw,2.6rem)",fontWeight:800,letterSpacing:"-0.015em",
        color:pal.warmT,lineHeight:1.2,marginBottom:"0.95rem"}}>{tr(<>
        Do consecutive terms shrink by a fixed ratio?
      </>, <>I termini consecutivi si riducono di un rapporto fisso?</>)}</div>
      {/* THE CHAIN SKIPPED A SLIDE. The hero above reaches back over Taylor
          to the buckets two pages earlier, so the chapter forked instead of
          running in a line: buckets → Taylor, buckets → this test. What
          Taylor actually leaves in the reader's hands is the thing that
          makes a test necessary rather than convenient, and it is one
          sentence. The radius on the next slide is the same question with
          an answer. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.24rem,4vw,1.34rem)",
        fontWeight:500,color:pal.ink,lineHeight:1.6,marginBottom:"0.95rem"}}>{tr(<>
        And the series you were just handed has an x in it, so it is not one sum, it is a
        different one for every x you choose. The shortfall table checked a single one of them.
        Nobody fills a bucket for every number there is.
      </>, <>E la serie che ti è appena stata data ha dentro una x, quindi non è una somma sola, è una diversa per ogni x che scegli. La tabella delle mancanze ne ha controllata solo una. Nessuno riempie un secchio per ogni numero che esista.</>)}</div>
    </motion.div>

    {/* THE THREE VERDICT CARDS USED TO ARRIVE HERE, in beat one: L < 1
        converges, L = 1 inconclusive, L > 1 diverges, each with a six-word
        reason under it. The arguments for all three are on this slide
        already, one beat further on, worked properly, but a reader who has
        been handed the table first has no reason left to read them. The
        table is the thing they will carry into the exam, and it is pure
        memory: three inequalities and three words.
        Simone's standard: before taking a fact, ask why the thing exists at
        all. So beat one now says where the test COMES from — geometric
        series are the only infinite sums this chapter can total in one
        line, so the useful question about any other series is whether it
        ends up imitating one, and L is introduced as the ratio of that
        imitation rather than as a number to compare against 1. The three
        verdicts then fall out of the argument in the next beat, which is
        where they were already being derived. */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.14,duration:0.4}}
      style={{marginBottom:"1rem"}}>
      {/* SHORTENED AND GIVEN A PICTURE. Three paragraphs of prose opened
          this beat; the thing they describe, a run where each term is the
          same multiple of the one before — is a strip, and the strip says
          it faster than any sentence can. */}
      <p style={{fontSize:"1.3rem",lineHeight:1.68,color:pal.ink,margin:"0 0 0.75rem"}}>{tr(<>
        Start from the one infinite sum this chapter can already close in a line: the geometric one, where <b style={{color:pal.sandT,fontWeight:800}}>every term is the same multiple of the one before</b>.
      </>, <>Parti dall'unica somma infinita che questo capitolo sa già chiudere in una riga: quella geometrica, dove <b style={{color:pal.sandT,fontWeight:800}}>ogni termine è lo stesso multiplo di quello prima</b>.</>)}</p>
      <div style={{display:"flex",alignItems:"center",flexWrap:"wrap",gap:"0.15rem",
        marginBottom:"0.8rem",paddingLeft:"0.2rem"}}>
        {["1","r","r²","r³"].map((t,j)=>(
          <span key={j} style={{display:"inline-flex",alignItems:"center"}}>
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.4rem",fontWeight:800,
              color:pal.ink}}>{t}</span>
            <span style={{display:"inline-flex",flexDirection:"column",alignItems:"center",
              margin:"0 0.3rem"}}>
              <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
                color:TXT(pal.sand, dark),lineHeight:1.1}}>×r</span>
              <span aria-hidden="true" style={{color:TXT(pal.sand, dark),fontSize:"0.93rem",
                lineHeight:1}}>→</span>
            </span>
          </span>
        ))}
        <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.4rem",fontWeight:800,
          color:pal.ink2}}>…</span>
      </div>
      <p style={{fontSize:"1.3rem",lineHeight:1.68,color:pal.ink,margin:"0 0 0.75rem"}}>{tr(<>
        With r under 1 the whole endless thing comes to a number. So when an unfamiliar series
        turns up, the move is not to invent a method for it. It is to ask whether it{" "}
        <strong>ends up behaving like that</strong>, and with what ratio.
      </>, <>Con r sotto 1 tutta quella cosa senza fine dà un numero. Quindi quando compare una serie sconosciuta, la mossa non è inventare un metodo per lei. È chiedersi se <strong>finisce per comportarsi così</strong>, e con quale ragione.</>)}</p>
      <p style={{fontSize:"1.3rem",lineHeight:1.68,color:pal.ink,margin:"0 0 0.9rem"}}>{tr(<>
        Your series will not be obedient at the start, and it does not have to be: the first few
        terms are finitely many numbers and cannot change whether the thing settles. So <b style={{color:pal.sandT,fontWeight:800}}>take one term, divide by the one before it, throw the sign away, and watch that ratio far out</b>.
      </>, <>La tua serie all'inizio non sarà obbediente, e non deve esserlo: i primi termini sono un numero finito di numeri e non possono cambiare se la cosa si assesta. Quindi <b style={{color:pal.sandT,fontWeight:800}}>prendi un termine, dividilo per quello prima, butta via il segno, e guarda quel rapporto lontano</b>.</>)}</p>
      <div style={{borderRadius:12,padding:"0.9rem 1rem",
        background:dark?`${pal.sand}10`:`${pal.sand}0a`,
        border:`1.5px solid ${pal.sand}66`,textAlign:"center"}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",
          fontWeight:800,color:TXT(pal.sand, dark)}}>{tr(<>
          L = lim |aₙ₊₁ / aₙ|  as n → ∞
        </>, <>L = lim |aₙ₊₁ / aₙ| per n → ∞</>)}</div>
        <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.6,marginTop:"0.5rem",textAlign:"left"}}>{tr(<>
          Where that ratio settles is called <strong style={{color:TXT(pal.sand, dark)}}>L</strong>.
          It is not really a fact about your series: it is the ratio of the geometric series
          yours is copying, and that is why one number can decide so much.
        </>, <>Il valore su cui si assesta quel rapporto si chiama <strong style={{color:TXT(pal.sand, dark)}}>L</strong>. Non è davvero un fatto sulla tua serie: è la ragione della serie geometrica che la tua sta copiando, ed è per questo che un numero solo può decidere così tanto.</>)}</div>
      </div>
    </motion.div>

      </>},
      {cue:tr("Now slide n yourself and watch the ratio settle", "Ora fai scorrere tu n e guarda il rapporto assestarsi"), node:<>
    {/* This panel carries the slide's whole reason for existing, the
        definition of L, so it takes the sand it already uses for the formula
        and reads as the headline it is. A hairline border on a nearly
        transparent wash made it the one grey card on a slide of saturated
        ones, in both themes. */}
    <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}} transition={{delay:0.35,duration:0.35}}
      className="kaus-cardx" style={{padding:"0.95rem 1.1rem",borderRadius:12,marginBottom:"0.9rem",
        background:dark?`${pal.sand}16`:`${pal.sand}0b`,
        border:`2px solid ${pal.sand}`,
        boxShadow:dark?`0 4px 20px ${pal.sand}2e`:`0 4px 16px ${pal.sand}22`,
        fontSize:"1.2rem",color:pal.ink,lineHeight:1.8}}>
      <div style={{textAlign:"center",fontFamily:"'Fraunces',serif",fontSize:"2rem",
        fontWeight:800,color:pal.sandT,letterSpacing:"-0.02em",lineHeight:1.3,marginBottom:"0.7rem"}}>{tr(<>
        L = lim |aₙ₊₁ / aₙ|
      </>, <>L = lim |aₙ₊₁ / aₙ|</>)}</div>
      <div style={{fontSize:"1.2rem",color:pal.ink2,lineHeight:1.7,textAlign:"left",
        marginBottom:"0.6rem"}}>{tr(<>
        provided the terms are non-zero and that limit exists. When the ratios never settle, the
        test has not returned L = 1. It has not run at all.
      </>, <>purché i termini non siano nulli e quel limite esista. Quando i rapporti non si assestano mai, il test non ha restituito L = 1. Non è proprio partito.</>)}</div>
      {/* The one idea that makes all three cases obvious leads: L is not a
          fact about your series at all, it is the ratio of the geometric
          series yours ends up copying. The cases follow from it in a line
          each, instead of arriving as three rules to be met first. Every
          claim here is one the case-by-case version made too. */}
      <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.7,marginBottom:"0.6rem"}}>{tr(<>
        L is barely about your series. It is the ratio of the{" "}
        <b style={{color:pal.sandT}}>geometric series yours ends up copying</b>, and once you
        know which one that is, you already know the answer.
      </>, <>L riguarda appena la tua serie. È la ragione della <b style={{color:pal.sandT}}>serie geometrica che la tua finisce per copiare</b>, e una volta che sai quale è, sai già la risposta.</>)}</div>
      <div style={{display:"flex",flexDirection:"column",gap:"0.45rem"}}>
        <StepChain dark={dark} col={pal.sage} label="L < 1" verdict={tr("It converges", "Converge")}
          steps={[
            <>{tr(<>Pick any r strictly between L and 1.</>, <>Scegli un r qualsiasi strettamente tra L e 1.</>)}</>,
            <>{tr(<>From some point on the ratios have dropped below r, so each term is at most r
              times the one before, and a geometric series with ratio r sits over the top
              of yours.</>, <>Da un certo punto in poi i rapporti sono scesi sotto r, quindi ogni termine è al più r volte quello prima, e una serie geometrica di ragione r sta sopra la tua.</>)}</>,
            <>{tr(<>And that one has the closed form you built by shifting blocks,
              a₁(1−rⁿ)/(1−r): with r &lt; 1 the rⁿ dies and the total stops at
              a₁/(1−r).</>, <>E quella ha la forma chiusa che hai costruito spostando i blocchi, a₁(1−rⁿ)/(1−r): con r {"<"} 1 l'rⁿ muore e il totale si ferma ad a₁/(1−r).</>)}</>,
            <>{tr(<>A running total of positive terms that never passes a ceiling has to settle under
              one, so the sum of the sizes |aₙ| has nowhere else to go.</>, <>Un totale progressivo di termini positivi che non supera mai un tetto deve assestarsi sotto di esso, quindi la somma delle grandezze |aₙ| non ha nessun altro posto dove andare.</>)}</>,
            <>{tr(<>And once the sizes add up, the terms themselves do too, whatever signs they
              carry: the positive ones and the negative ones each add up on their own, and the
              answer is the difference between two finite numbers.</>, <>E una volta che le grandezze si sommano, si sommano anche i termini stessi, qualunque segno abbiano: i positivi e i negativi si sommano ciascuno per conto proprio, e la risposta è la differenza tra due numeri finiti.</>)}</>,
          ]}/>
        <StepChain dark={dark} col="#A32D2D" label="L > 1" verdict={tr("It diverges", "Diverge")}
          steps={[
            <>{tr(<>From some point on each term is bigger than the one before, so the terms cannot be
              heading to zero.</>, <>Da un certo punto in poi ogni termine è più grande di quello prima, quindi i termini non possono andare a zero.</>)}</>,
            <>{tr(<>And a sum whose terms do not die can never settle, because every further term
              shifts the running total by at least a fixed amount.</>, <>E una somma i cui termini non muoiono non può mai assestarsi, perché ogni termine in più sposta il totale progressivo di almeno una quantità fissa.</>)}</>,
            <>{tr(<>That is worth keeping on its own: if the terms do not go to 0, the series
              diverges. The harmonic series is the reminder that the converse is false.</>, <>Vale la pena tenerlo da solo: se i termini non vanno a 0, la serie diverge. La serie armonica ricorda che il contrario è falso.</>)}</>,
          ]}/>
        <div style={{padding:"0.55rem 0.85rem",borderRadius:12,borderLeft:`4px solid ${pal.sand}`,
          background:dark?`${pal.sand}12`:`${pal.sand}08`,fontFamily:"'Fraunces',serif",
          fontSize:"1.3rem",color:pal.ink,lineHeight:1.7}}>{tr(<>
          Which is why geometric series are the benchmark for everything else. Both verdicts
          above were really verdicts about one of them.
        </>, <>Ecco perché le serie geometriche sono il termine di paragone per tutto il resto. Entrambi i verdetti qui sopra erano in realtà verdetti su una di loro.</>)}</div>
      </div>
    </motion.div>

    {/* What pushing n settles. */}

    {/* Slide n yourself and watch the ratio settle. The algebra is a live
        readout, not a proof to read. */}
    <RatioLimitExplorer dark={dark}/>

      </>},
      {cue:tr("Why L = 1 can never be salvaged", "Perché L = 1 non si può mai salvare"), node:<>
    {/* "L = 1, inconclusive" sitting in a card as a word is not a reason: a
        student reads it as the test being modest rather than as a hard fact
        about the test. It is a hard fact, and this module already contains
        the two examples that prove it, from the p-series slide. Both have
        ratio 1 and they land on opposite verdicts, so no rule keyed on L
        alone could ever separate them. That is also the honest reason the
        test has the form it does: it compares against a geometric series,
        and at L = 1 there is no geometric series left to compare with. */}
    {/* The beat's cue above already prints this heading, so the card wears
        a label of its own rather than the same words twice. */}
    <KeyIdea dark={dark} col={pal.sand} kicker={tr("the one verdict it cannot give", "l'unico verdetto che non può dare")}
      reach={<>{tr(<>Use the ratio test on factorials and exponentials, where consecutive terms simplify beautifully. Reach for the p-series rule instead when the terms are powers of n, because that is exactly where the ratio test goes silent.</>, <>Usa il criterio del rapporto su fattoriali ed esponenziali, dove i termini consecutivi si semplificano benissimo. Usa invece la regola delle serie p quando i termini sono potenze di n, perché è esattamente lì che il criterio del rapporto tace.</>)}</>}>{tr(<>
      At L = 1 the test is not being cautious. It is{" "}
      <span style={{color:pal.sandT}}>provably unable to decide</span>, and here are the two
      series that prove it.
      </>, <>Con L = 1 il test non sta facendo il prudente. È <span style={{color:pal.sandT}}>dimostrabilmente incapace di decidere</span>, ed ecco le due serie che lo dimostrano.</>)}<div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(196px, 100%), 1fr))",
        gap:"0.5rem",marginTop:"0.85rem"}}>
        {[
          {c:"#A32D2D", head:"∑ 1/n", ratio:"n/(n+1) → 1", verdict:tr("diverges", "diverge"),
            body:<>{tr(<>the harmonic series, the one whose buckets you filled</>, <>la serie armonica, quella di cui hai riempito i secchi</>)}</>},
          {c:pal.sage, head:"∑ 1/n²", ratio:"n²/(n+1)² → 1", verdict:tr("converges", "converge"),
            body:<>{tr(<>a p-series with p = 2, comfortably past the threshold</>, <>una serie p con p = 2, comodamente oltre la soglia</>)}</>},
        ].map(({c,head,ratio,verdict,body})=>(
          <div key={head} style={{borderRadius:12,padding:"0.72rem 0.85rem",
            border:`2px solid ${c}`,background:dark?`${c}14`:`${c}09`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:800,color:TXT(c, dark)}}>{head}</div>
            {/* The ratio is the shared fact these two cards exist to put
                side by side. */}
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",color:pal.ink2,
              margin:"0.15rem 0"}}>{ratio}</div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",fontWeight:800,
              color:TXT(c, dark),marginBottom:"0.25rem"}}>{verdict}</div>
            <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.55}}>{body}</div>
          </div>
        ))}
      </div>
      <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.7,
        fontWeight:400,marginTop:"0.7rem"}}>{tr(<>
        Same L, opposite answers, so no rule reading only L could separate them. The test
        compares your series against a geometric one with ratio L, and at{" "}
        <b style={{color:pal.sandT}}>L = 1</b> that comparison is 1 + 1 + 1 + …, which settles
        nothing.
      </>, <>Stesso L, risposte opposte, quindi nessuna regola che legga solo L potrebbe separarle. Il test confronta la tua serie con una geometrica di ragione L, e con <b style={{color:pal.sandT}}>L = 1</b> quel confronto è 1 + 1 + 1 + …, che non decide niente.</>)}</div>
    </KeyIdea>
      </>},
    ]} onDone={()=>setWalked(true)}/>
    {/* THE CLOSING QUESTION USED TO BE ON SCREEN FROM THE FIRST FRAME.
        It is written after the path, which renders its beats one page at
        a time, so while the reader was still looking at the cue for the
        next beat the question underneath was already asking about a card
        they had not opened: "the card above left you with |aₙ − 2| = 1/n"
        with nothing above but an unopened banner. A question is the one
        thing a gate is for, and the gate it wants is having walked the
        path it is about. */}
    {walked && (<>

    {/* The card has just put two series with the same L side by side and
        shown them disagreeing. What that costs the test is the consequence,
        and it is what the reader is asked for rather than another run of
        the arithmetic. */}
    <MCQ dark={dark} topic={tr("What you reach for next", "Che cosa prendi dopo")} accent={pal.sand} flavour="prove"
      coachTip={tr("The ratio test is one tool among several, and an earlier slide settled a whole family of series in a single glance.", "Il criterio del rapporto è uno strumento tra tanti, e una slide precedente ha deciso un'intera famiglia di serie con un'occhiata.")}
      q={<>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",fontWeight:800,
          color:pal.sandT,lineHeight:1.35,marginBottom:"0.45rem"}}>∑ 1/n¹·⁵ &nbsp;·&nbsp; |aₙ₊₁ / aₙ| → 1</div>
        <div style={{fontSize:"1.3rem",fontWeight:700,color:pal.ink,lineHeight:1.5}}>{tr(<>
          The ratio test has just returned nothing on this one.{" "}
          <b style={{color:pal.sandT}}>Does it converge, and what settles it?</b></>, <>Il criterio del rapporto su questa non ha appena restituito niente. <b style={{color:pal.sandT}}>Converge, e che cosa lo decide?</b></>)}
        </div>
      </>}
      options={[
        tr("It converges, and the p-series rule settles it: p = 1.5 is past 1", "Converge, e lo decide la regola delle serie p: p = 1,5 è oltre 1"),
        tr("It diverges, because L = 1 means the terms are not shrinking fast enough", "Diverge, perché L = 1 vuol dire che i termini non si riducono abbastanza in fretta"),
        tr("Nothing can settle it. L = 1 is the end of the line", "Niente può deciderlo. L = 1 è il capolinea"),
        tr("It converges, because L = 1 means the terms have stopped growing", "Converge, perché L = 1 vuol dire che i termini hanno smesso di crescere"),
      ]}
      correct={0}
      wrongNotes={[
        null,
        tr("L = 1 does not mean that, and it cannot: ∑ 1/n gives L = 1 and diverges, ∑ 1/n² gives L = 1 and converges. The same L for both is exactly why the test is silent here and why something else has to decide.", "L = 1 non vuol dire quello, e non può: ∑ 1/n dà L = 1 e diverge, ∑ 1/n² dà L = 1 e converge. Lo stesso L per entrambe è esattamente il motivo per cui il test qui tace e qualcos'altro deve decidere."),
        tr("The test is at the end of its line, not the question. A test going quiet says nothing has been learned yet, not that nothing can be. The exponent on this one is 1.5, and there is a rule in this chapter about exactly that.", "È il test a essere al capolinea, non la domanda. Un test che tace dice che non si è ancora imparato niente, non che non si possa. L'esponente di questa è 1,5, e in questo capitolo c'è una regola proprio su questo."),
        tr("Terms that stop growing is a long way from terms that shrink fast enough. ∑ 1/n has terms that shrink all the way to zero and still adds up to infinity.", "Termini che smettono di crescere sono molto lontani da termini che si riducono abbastanza in fretta. ∑ 1/n ha termini che si riducono fino a zero e somma comunque all'infinito."),
      ]}
      explanation={<>
        <ExSteps dark={dark} accent={pal.sand} steps={[
          <>{tr(<>The ratio is (n/(n+1))<sup>1.5</sup>, which climbs to <strong>1</strong>, so the ratio test returns no verdict. That is a fact about the test.</>, <>Il rapporto è (n/(n+1))<sup>1.5</sup>, che sale fino a <strong>1</strong>, quindi il criterio del rapporto non dà verdetto. Questo è un fatto sul test.</>)}</>,
          <>{tr(<>It is <strong>∑ 1/nᵖ</strong> with p = 1.5, and the p-series rule from two slides back decides every one of those off the exponent alone: 1.5 is past 1, so it converges.</>, <>È <strong>∑ 1/nᵖ</strong> con p = 1,5, e la regola delle serie p di due slide fa le decide tutte dal solo esponente: 1,5 è oltre 1, quindi converge.</>)}</>,
          <>{tr(<>Nothing about the series changed between those two lines. A test going quiet never says the question is unanswerable, only that this test cannot hear it.</>, <>Tra quelle due righe la serie non è cambiata per niente. Un test che tace non dice mai che la domanda non ha risposta, solo che questo test non riesce a sentirla.</>)}</>,
        ]}/>
      </>}
      takeaway={<>{tr(<>A test that returns no verdict has still told you something: whatever decides this series is finer than the ratio of consecutive terms, so the next tool has to look at something else.</>, <>Un test che non dà verdetto ti ha comunque detto qualcosa: qualunque cosa decida questa serie è più fine del rapporto tra termini consecutivi, quindi lo strumento successivo deve guardare qualcos'altro.</>)}</>}
      hint={tr("L = 1 is a fact about the ratio test, not about the series. Write the series in the shape ∑ 1/nᵖ and ask which earlier rule reads it straight off.", "L = 1 è un fatto sul criterio del rapporto, non sulla serie. Scrivi la serie nella forma ∑ 1/nᵖ e chiediti quale regola precedente la legge direttamente.")}
      onAnswer={v=>{if(v){setAnsS6(true)}}}
    />
    {ansS6 && <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
        <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label={tr("Ratio test: L=lim|aₙ₊₁/aₙ|, L<1→converge, L>1→diverge", "Criterio del rapporto: L=lim|aₙ₊₁/aₙ|, L<1→converge, L>1→diverge")}/>
      <Next dark={dark} onClick={next} label={tr("A function in disguise →", "Una funzione travestita →")}/>
    </motion.div>}
    </>)}
  </>
}

// ── Seq_S7: Power series ───────────────────────────────────────────────────────
function Seq_S7({next, dark}) {
  const pal = P(dark)
  // See the note beside this slide’s closing question.
  const [walked, setWalked] = useState(false)
  // Guard against leaking the answer: a default of 0.5 is exactly the value
  // the closing MCQ below asks about, so the "exact" readout in the
  // playground would reveal that answer (2) before the question is
  // attempted. Defaulting elsewhere removes the coincidence, and the slider
  // is still free to be dragged to 0.5, or anywhere, during play.
  const [x, setX] = useState(0.6)
  const [terms, setTerms] = useState(4)
  const [ans, setAns] = useState(null)
  const ok = ans

  // Geometric series: sum x^n = 1/(1-x) for |x|<1
  const partial = Array.from({length:terms},(_,k)=>Math.pow(x,k)).reduce((a,b)=>a+b,0)
  // 1/(1−x) is defined at every x but 1. Returning null outside the
  // radius told the reader the FUNCTION was undefined, on the one slide
  // whose job is to keep the function and its series apart.
  const exact = Math.abs(x-1)<1e-9 ? null : 1/(1-x)


  // Pi watched this question in silence before. A miss now brings a real
  // hand on the first attempt, because a second blind guess teaches nothing.
  const pi = useCoachCompanion({ dark, wrongThreshold: 1 })

  return <>
    <CoachTakeover {...pi.takeoverProps}/>
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:tr("Add up the right terms and you do not approximate a function. You get it, exactly, inside its radius.", "Somma i termini giusti e non approssimi una funzione. La ottieni, esattamente, dentro il suo raggio.") },
    ]}/>
    {/* A route: one beat at a time, the way on says where it goes, and
        nothing the reader has not reached yet sits below them. */}
    <Path stack dark={dark} col={pal.warm} beats={[
      {node:<>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={pal.warm}>{tr(<>Power series</>, <>Serie di potenze</>)}</SlideEyebrow>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",fontWeight:700,color:pal.ink,marginBottom:"0.4rem"}}>{tr(<>
        A sequence of terms can define a function.
      </>, <>Una successione di termini può definire una funzione.</>)}</div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.9rem,8vw,2.6rem)",fontWeight:800,letterSpacing:"-0.015em",
        color:pal.warmT,lineHeight:1.2,marginBottom:"0.95rem"}}>{tr(<>
        A power series is a function in disguise.
      </>, <>Una serie di potenze è una funzione travestita.</>)}</div>
      {/* THE THREAD. Simone: "sembra che ogni slide di un modulo sia
          sconnessa dall'altra ... magari una slide di prima può essere
          utile per spiegare meglio un argomento successivo." This chapter
          already hands over cleanly for its first five pages and then stops
          doing it, exactly where the ideas get big. These three lines put
          the thread back. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.24rem,4vw,1.34rem)",
        fontWeight:500,color:pal.ink,lineHeight:1.6,
        marginTop:"0.75rem",marginBottom:"1rem",
        padding:"0.85rem 1rem",borderRadius:14,
        borderLeft:`5px solid ${pal.sand}`,
        background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>
        {/* THE READER HAS ALREADY MET ONE OF THESE. eˣ = 1 + x + x²/2! + …
            is a series with an x left in it, two slides back, and this
            page opened as though the idea were new. It is not new, it is
            general, and the question it brings with it is the one the
            ratio test on the slide between them was built to answer. */}{tr(<>
        You have already used one of these: eˣ = 1 + x + x²/2! + … is a series with the x left
        in it, and every x you choose comes back with a total of its own.{" "}
        <b style={{color:pal.sandT,fontWeight:800}}>That is exactly what a function is.</b> The
        question that comes with it is the one the last slide learned to answer: for which x
        does the sum actually arrive?
      </>, <>Ne hai già usata una: eˣ = 1 + x + x²/2! + … è una serie con dentro la x, e ogni x che scegli torna con un totale tutto suo. <b style={{color:pal.sandT,fontWeight:800}}>È esattamente quello che è una funzione.</b> La domanda che viene con lei è quella a cui l'ultima slide ha imparato a rispondere: per quali x la somma arriva davvero?</>)}</div>
    </motion.div>

    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.2,duration:0.4}}
      style={{borderRadius:12,overflow:"hidden",marginBottom:"0.9rem",
        boxShadow:dark?"0 4px 24px rgba(200,96,42,0.25)":"0 4px 20px rgba(200,96,42,0.1)"}}>
      <div style={{background:pal.warmF,padding:"0.8rem 1.2rem",
        display:"flex",justifyContent:"center",alignItems:"baseline",flexWrap:"wrap",
        columnGap:"0.5rem",rowGap:"0.2rem"}}>
        <div className="kaus-nowrap-wide" style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:"#fff",fontWeight:700}}>
          ∑ xⁿ = 1 + x + x² + x³ + …
        </div>
        <div className="kaus-nowrap-wide" style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:"#fff",fontWeight:700}}>
          = 1/(1−x)
        </div>
      </div>
      <div className="kaus-cardx" style={{background:dark?"rgba(200,96,42,0.1)":"rgba(200,96,42,0.11)",
        padding:"0.9rem 1.1rem",borderRight: `1.5px solid ${pal.warm}`, borderBottom: `1.5px solid ${pal.warm}`, borderLeft: `1.5px solid ${pal.warm}`,borderTop:"none",
        fontSize:"1.2rem",color:pal.ink,lineHeight:1.85}}>
        <div style={{display:"flex",flexDirection:"column",gap:"0.45rem"}}>
          {[
            // "the one kind of shrinking that is enough on its own" made
            // geometric decay the ONLY sufficient kind, which the p-series
            // line in this chapter refutes: 1/n² is not geometric and its
            // sum settles all the same. Geometric decay is sufficient, not
            // uniquely sufficient, and that is all this card needs.
            {c:pal.warm,  t:<>{tr(<>Inside <strong>|x| &lt; 1</strong>: each term is |x| times the one before, so the terms shrink geometrically, and geometric shrinking is always fast enough on its own. The series converges and equals the function exactly.</>, <>Dentro <strong>|x| {"<"} 1</strong>: ogni termine è |x| volte quello prima, quindi i termini si riducono in modo geometrico, e una riduzione geometrica è sempre abbastanza veloce da sola. La serie converge ed è esattamente uguale alla funzione.</>)}</>},
            // STRICTLY OUTSIDE, SO THE BOUNDARY IS LEFT TO THE CARD THAT
            // OWNS IT. Written |x| ≥ 1 this card settled |x| = 1 as
            // divergent, and the card under it says |x| = 1 is the one place
            // the test decides nothing and has to be checked point by point.
            // One of the two had to give, and the test really is silent on
            // the circle: at |x| = 1 the terms do not shrink either, but
            // that is a fact about THIS series, which the radius card states
            // where it belongs.
            {c:"#A32D2D", t:<>{tr(<>Outside it (<strong>|x| &gt; 1</strong>): the terms do not shrink, and the sum diverges.</>, <>Fuori (<strong>|x| {">"} 1</strong>): i termini non si riducono, e la somma diverge.</>)}</>},
            // ONE RAIL CARRIED FOUR SENTENCES, which made the whole slide
            // read as a block of prose with a stripe down the side. The
            // radius and the edge are two different things to know, so they
            // are two rails, and the reach line about other series
            // converging on part of their boundary has gone: nothing in
            // this chapter ever meets one.
            {c:pal.sand,  t:<>{tr(<>That 1 is the <strong>radius of convergence</strong>. Every power series has one, and inside it the series is not an approximation of the function, it is the function.</>, <>Quell'1 è il <strong>raggio di convergenza</strong>. Ogni serie di potenze ne ha uno, e dentro di esso la serie non è un'approssimazione della funzione, è la funzione.</>)}</>},
            {c:pal.sand,  t:<>{tr(<>The edge itself, <strong>|x| = 1</strong>, is the one place the test refuses to answer, so you check it by hand. Here both ends fail: 1+1+1+… runs away, and 1−1+1−… never settles on anything.</>, <>Il bordo stesso, <strong>|x| = 1</strong>, è l'unico posto in cui il test si rifiuta di rispondere, quindi lo controlli a mano. Qui non convergono né l'uno né l'altro estremo: 1+1+1+… scappa via, e 1−1+1−… non si assesta mai su niente.</>)}</>},
          ].map(({c,t},i)=>(
            <div key={i} style={{padding:"0.55rem 0.85rem",borderRadius:12,borderLeft:`4px solid ${c}`,
              background:dark?`${c}12`:`${c}08`,fontFamily:"'Fraunces',serif",
              fontSize:"1.3rem",color:pal.ink,lineHeight:1.7}}>{t}</div>
          ))}
        </div>
      </div>
    </motion.div>

      </>},
      {cue:tr("Watch the blocks shift and the tail die", "Guarda i blocchi spostarsi e la coda morire"), node:<>
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.2}}
      whileHover={{boxShadow:dark?`0 8px 28px ${Math.abs(x)<1?pal.warm:"#A32D2D"}33`:`0 8px 24px ${Math.abs(x)<1?pal.warm:"#A32D2D"}22`}}
      style={{background:dark?"#1a1510":"#faf7f2",
        border:`2px solid ${Math.abs(x)<1?pal.warm:"#A32D2D"}44`,
        borderRadius:16,padding:"1.1rem",marginBottom:"0.9rem",
        boxShadow:dark?"0 3px 14px rgba(0,0,0,0.3)":"0 3px 12px rgba(0,0,0,0.06)",
        transition:"border-color 0.4s, box-shadow 0.4s"}}>
      {/* What crossing the radius settles. */}
      <ActionPill dark={dark} col={Math.abs(x)<1?pal.warm:"#A32D2D"} icon="→" axis="x">{tr(<>Push x past 1</>, <>Spingi x oltre 1</>)}</ActionPill>
      {/* These two slider labels are full readouts, not captions: at
          1.02rem monospace "🎚️ terms = 50" is about 127px and a hard
          half-column on a phone is 119px, so the number being dragged runs
          out of its own cell (the x readout on S8, which also carries its
          "(|x|≥1 ✗)" verdict, runs about 210px into the same 119px).
          auto-fit puts one slider per row there and keeps the pair side by
          side on any screen that can hold both. */}
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(160px, 100%), 1fr))",gap:"0.6rem",marginBottom:"0.9rem"}}>
        <div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
            color:pal.warmT,fontWeight:700,marginBottom:"0.2rem",
            display:"flex",alignItems:"center",gap:"0.3rem"}}>
            <span aria-hidden="true">📍</span>x = {x.toFixed(2)} {Math.abs(x)<1?"(|x|<1 ✓)":"(|x|≥1 ✗)"}
          </div>
          <PiSlider dark={dark} value={x} onChange={setX} min={-1.5} max={1.5} step={0.05}
            color={Math.abs(x)<1?pal.warm:"#A32D2D"} trackColor={pal.bdr} ariaLabel="x"/>
        </div>
        <div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
            color:pal.sageT,fontWeight:700,marginBottom:"0.2rem",
            display:"flex",alignItems:"center",gap:"0.3rem"}}>
            {tr(<><span aria-hidden="true">🎚️</span>terms = {terms}</>, <><span aria-hidden="true">🎚️</span>termini = {terms}</>)}
          </div>
          <PiSlider dark={dark} value={terms} onChange={setTerms} min={1} max={12} step={1}
            color={pal.sage} trackColor={pal.bdr} ariaLabel={tr("terms", "termini")}/>
        </div>
      </div>

      {/* Each term xⁿ, as a bar: shrinking toward zero inside the radius,
          growing away from it outside. This is the whole convergence story
          made visible, not just the summary number below. */}
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",color:pal.ink2,
        fontWeight:700,marginBottom:"0.35rem",letterSpacing:"0.04em"}}>{tr(<>
        each term xⁿ, n = 0…{Math.min(terms,10)-1}</>, <>ogni termine xⁿ, n = 0…{Math.min(terms,10)-1}</>)}
      </div>
      <TermBars dark={dark}
        values={Array.from({length:Math.min(terms,10)},(_,i)=>Math.pow(x,i))} labelFn={i=>i}
        color={Math.abs(x)<1?pal.warm:"#A32D2D"}
        cap={Math.max(1,Math.abs(Math.pow(x,Math.min(terms,10)-1)))}/>

      {/* Here the readouts are words as well as figures: "diverging" and
          "undefined" are 190px and 156px at 1.8rem against 88px of column,
          so under fixed halves the two states that make this slide's point
          were the two that overflowed. */}
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(150px, 100%), 1fr))",gap:"0.5rem"}}>
        <div style={{padding:"0.8rem 1rem",borderRadius:12,
          background:dark?`${pal.warm}18`:`${pal.warm}0a`,border:`2px solid ${pal.warm}`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
            color:pal.warmT,fontWeight:700,marginBottom:"0.2rem"}}>∑ xⁿ ({terms} {terms===1?tr("term", "termine"):tr("terms", "termini")})</div>
          <motion.div key={String(partial)} initial={{scale:1.2}} animate={{scale:1}}
            transition={{type:"spring",stiffness:420,damping:17}}
            style={{fontFamily:"'DM Mono',monospace",fontSize:"1.7rem",
            color:pal.warmT,fontWeight:800}}>
            {partial>1e6||partial<-1e6?"diverging…":partial.toFixed(4)}
          </motion.div>
        </div>
        <div style={{padding:"0.8rem 1rem",borderRadius:12,
          background:exact!==null?dark?`${pal.sage}18`:`${pal.sage}0a`:dark?"rgba(163,45,45,0.15)":"rgba(163,45,45,0.11)",
          border:`2px solid ${exact!==null?pal.sage:"#A32D2D"}`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
            color:TXT(exact!==null?pal.sageT:"#A32D2D", dark),fontWeight:700,marginBottom:"0.2rem"}}>{tr(<>
            1/(1−x) exact
          </>, <>1/(1−x) esatto</>)}</div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.7rem",
            color:TXT(exact!==null?pal.sageT:"#A32D2D", dark),fontWeight:800}}>
            {exact!==null?exact.toFixed(4):tr("undefined", "non definito")}
          </div>
        </div>
      </div>
    </motion.div>

      </>},
      {cue:tr("Where the radius comes from", "Da dove viene il raggio"), node:<>
    {/* A radius of convergence presented as a property a power series simply
        HAS, with |x| < 1 handed over for this one series, gives no way to
        find it for any other. It is not a new idea: it is the ratio test
        from the previous slide applied with x carried along, and the radius
        is exactly the set of x that makes L < 1. Saying that turns the
        radius from a fact about ∑xⁿ into something the reader can compute,
        and it repays the ratio test slide rather than leaving it stranded
        behind. It also closes the gap that the formula 1/(1−x) is the
        geometric sum formula from S2 with n → ∞, which is why it needs
        |r| < 1 in exactly the same way. */}
    {/* The beat's cue above already prints this heading, so the card wears
        a label of its own rather than the same words twice. */}
    <KeyIdea dark={dark} col={pal.sage} kicker={tr("inside the circle, and on it", "dentro il cerchio, e sopra")}
      reach={<>{tr(<>Any power series at all. Form the ratio of consecutive terms with x still in it, force L &lt; 1, and solve for x. That inequality is the radius.</>, <>Qualunque serie di potenze. Forma il rapporto tra termini consecutivi lasciandoci dentro x, imponi L {"<"} 1, e risolvi in x. Quella disequazione è il raggio.</>)}</>}>{tr(<>
      The radius is not a new idea. It is{" "}
      <span style={{color:pal.sageT}}>last slide’s ratio test, with x still in the ratio</span>.
      </>, <>Il raggio non è un'idea nuova. È <span style={{color:pal.sageT}}>il criterio del rapporto dell'ultima slide, con x ancora nel rapporto</span>.</>)}<div style={{textAlign:"center",padding:"0.9rem 0.7rem",borderRadius:12,marginTop:"0.65rem",
        background:dark?`${pal.sage}16`:`${pal.sage}0b`,border:`1.5px solid ${pal.sage}66`}}>
        <div className="kaus-nowrap-wide"
          style={{fontFamily:"'DM Mono',monospace",fontSize:"clamp(1.2rem,6vw,1.5rem)",
          fontWeight:800,color:pal.ink,lineHeight:1.5}}>
          |xⁿ⁺¹ / xⁿ| = <span style={{color:pal.sageT}}>|x|</span>
        </div>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:800,
          color:pal.sageT,marginTop:"0.3rem"}}>
          L &lt; 1 &nbsp;⟺&nbsp; |x| &lt; 1
        </div>
      </div>
      <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.7,
        fontWeight:400,marginTop:"0.75rem"}}>{tr(<>
        The boundary was never chosen, it fell out of the test, and another series puts it
        somewhere else. The ratio for{" "}
        <b style={{color:pal.warmT,fontFamily:"'DM Mono',monospace"}}>∑ xⁿ/n!</b> is |x|/(n+1),
        heading to 0 for <i>every</i> x, so eˣ has no boundary at all.
      </>, <>Il bordo non è mai stato scelto, è venuto fuori dal test, e un'altra serie lo mette altrove. Il rapporto per <b style={{color:pal.warmT,fontFamily:"'DM Mono',monospace"}}>∑ xⁿ/n!</b> è |x|/(n+1), che va a 0 per <i>ogni</i> x, quindi eˣ non ha nessun bordo.</>)}</div>
      <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.7,
        fontWeight:400,marginTop:"0.6rem"}}>{tr(<>
        And <b style={{color:pal.sandT,fontFamily:"'DM Mono',monospace"}}>1/(1−x)</b> is not a new
        formula either: it is the geometric sum a₁(1−rⁿ)/(1−r) you derived by shifting blocks,
        with a₁ = 1 and rⁿ dying away as n grows. The condition |r| &lt; 1 that the sum needed
        then is the radius now.
      </>, <>E <b style={{color:pal.sandT,fontFamily:"'DM Mono',monospace"}}>1/(1−x)</b> non è nemmeno lei una formula nuova: è la somma geometrica a₁(1−rⁿ)/(1−r) che hai ricavato spostando i blocchi, con a₁ = 1 e rⁿ che muore al crescere di n. La condizione |r| {"<"} 1 che serviva allora alla somma è il raggio adesso.</>)}</div>
    </KeyIdea>
      </>},
    ]} onDone={()=>setWalked(true)}/>
    {/* THE CLOSING QUESTION USED TO BE ON SCREEN FROM THE FIRST FRAME.
        It is written after the path, which renders its beats one page at
        a time, so while the reader was still looking at the cue for the
        next beat the question underneath was already asking about a card
        they had not opened: "the card above left you with |aₙ − 2| = 1/n"
        with nothing above but an unopened banner. A question is the one
        thing a gate is for, and the gate it wants is having walked the
        path it is about. */}
    {walked && (<>

    {/* `prove` because the slide has just claimed 1/(1−x) is the
        block-shifting sum with rⁿ dying away, and this is the learner
        cashing that claim in on the one series the module opened with. */}
    <MCQ dark={dark} topic={tr("Using the closed form", "Usare la forma chiusa")} accent={pal.warm}
      flavour="prove"
      // One sentence. A third clause pointing at the question already
      // sitting under it adds nothing.
      coachTip={tr("Before you substitute anything, check the x you read off against the radius.", "Prima di sostituire qualunque cosa, controlla la x che hai letto rispetto al raggio.")}
      q={<>{tr(<>You have{" "}
        <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontSize:"1.85rem",fontWeight:800,color:pal.warmT}}>∑ xⁿ = 1/(1−x)</span>.{" "}
        What does </>, <>Hai <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontSize:"1.85rem",fontWeight:800,color:pal.warmT}}>∑ xⁿ = 1/(1−x)</span>. Quanto fa </>)}<span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.85rem",fontWeight:800,color:pal.sageT}}>1 + <Frac num="1" den="2" size="0.78em"/> + <Frac num="1" den="4" size="0.78em"/> + <Frac num="1" den="8" size="0.78em"/> + …</span>{tr(<>{" "}
        <b style={{color:pal.warmT}}>add up to</b>?</>, <>{" "}<b style={{color:pal.warmT}}>in totale</b>?</>)}</>}
      hint={[
        <>{tr(<>Line 1, 1/2, 1/4, 1/8 up against <strong>∑ xⁿ</strong> term by term and read off what x has to be. The sum starts at n = 0, so the leading 1 is the x⁰ term rather than something sitting outside the series.</>, <>Allinea 1, 1/2, 1/4, 1/8 con <strong>∑ xⁿ</strong> termine per termine e leggi quanto deve valere x. La somma parte da n = 0, quindi l'1 iniziale è il termine x⁰, non qualcosa che sta fuori dalla serie.</>)}</>,
        <>{tr(<>Check that x against |x| &lt; 1 first, then substitute it into <strong>1/(1−x)</strong>.</>, <>Controlla prima quella x rispetto a |x| {"<"} 1, poi sostituiscila in <strong>1/(1−x)</strong>.</>)}</>,
      ]}
      options={["2","1","1/2","∞"]}
      correct={0}
      wrongNotes={[
        null,
        tr("1 is the first term, not the sum. The formula 1/(1−x) at x = ½ gives 1/½, and dividing by a half doubles rather than halves.", "1 è il primo termine, non la somma. La formula 1/(1−x) in x = ½ dà 1/½, e dividere per un mezzo raddoppia, non dimezza."),
        tr("That is x itself. Put x = ½ into 1/(1−x), not into x: the denominator becomes 1 − ½ = ½, and 1 divided by ½ is 2.", "Quella è x stessa. Metti x = ½ in 1/(1−x), non in x: il denominatore diventa 1 − ½ = ½, e 1 diviso ½ fa 2."),
        tr("The sum only runs away when |x| ≥ 1. Here x = ½, comfortably inside the radius, so the tail dies and the total is finite.", "La somma scappa via solo quando |x| ≥ 1. Qui x = ½, comodamente dentro il raggio, quindi la coda muore e il totale è finito."),
      ]}
      explanation={<>
        <ExFormula dark={dark} accent={pal.warm} formula="1/(1 − 1/2) = 1/(1/2) = 2"
          caption={<>{tr(<>x = 1/2 sits safely inside |x| &lt; 1, so the closed form applies and one substitution finishes it.</>, <>x = 1/2 sta tranquillamente dentro |x| {"<"} 1, quindi la forma chiusa vale e una sostituzione chiude il conto.</>)}</>}/>
        <ExNote dark={dark} accent={pal.warm} label={tr("Why this is the point", "Perché è questo il punto")}>{tr(<>
          Drop the leading 1 and what is left, 1/2 + 1/4 + 1/8 + …, adds to exactly 1. That is Zeno’s
          dichotomy: the halves of the remaining distance add up to the whole journey, infinitely
          many steps with a <strong>finite</strong> total, reached exactly and not approximately.
        </>, <>Togli l'1 iniziale e quello che resta, 1/2 + 1/4 + 1/8 + …, somma esattamente a 1. È la dicotomia di Zenone: le metà della distanza rimanente sommano all'intero viaggio, infiniti passi con un totale <strong>finito</strong>, raggiunto esattamente e non approssimativamente.</>)}</ExNote>
      </>}
      takeaway={<>{tr(<>Check x against the radius before using a closed form. Outside it the formula still returns a number. It stops being the sum of the series.</>, <>Controlla x rispetto al raggio prima di usare una forma chiusa. Fuori dal raggio la formula restituisce ancora un numero. Solo che smette di essere la somma della serie.</>)}</>}
      onAnswer={v=>{if(v){pi.clearWrong();setAns(true)}else{pi.bumpWrong(tr("1/2 is x, handed back before the formula was used. And 1 cannot be it either, since the first term is already 1 and the adding carries on after that.", "1/2 è x, restituita prima di usare la formula. E non può essere nemmeno 1, visto che il primo termine è già 1 e la somma continua dopo."))}}}
    />

    {/* No duplicate "Key idea" strip here; see the note on S1. */}
    {ok&&(
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
        <SlideVerdict dark={dark}/>
        <LevelBadge dark={dark} label={tr("∑ xⁿ = 1/(1−x) for |x|<1 : a power series defines a function", "∑ xⁿ = 1/(1−x) per |x|<1 : una serie di potenze definisce una funzione")}/>
        <Next dark={dark} onClick={next} label={tr("And now, waves →", "E ora, le onde →")}/>
      </motion.div>
    )}
    </>)}
  </>
}

// ── Seq_S8: Fourier series ─────────────────────────────────────────────────────
function Seq_S8({next, dark, onGoToPractice}) {
  const figRef = useRef(null), figK = useFigK(figRef)
  const pal = P(dark)
  // See the note beside this slide’s closing question.
  const [walked, setWalked] = useState(false)
  const [terms, setTerms] = useState(1)
  const [ans, setAns] = useState(null)
  const ok = ans

  const W=300, H=120
  // Square wave approximation: 4/π * sum sin((2k-1)x)/(2k-1)
  function squareApprox(xVal, nTerms) {
    let s=0
    for(let k=1;k<=nTerms;k++) s += Math.sin((2*k-1)*xVal)/(2*k-1)
    return (4/Math.PI)*s
  }
  const pts = Array.from({length:80},(_,i)=>{
    const xVal = (i/79)*2*Math.PI
    return {x:20+i*3.3, y:H/2 - squareApprox(xVal,terms)*35}
  })
  const path = pts.map((p,i)=>`${i===0?"M":"L"}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ")


  // Pi watched this question in silence before. A miss now brings a real
  // hand on the first attempt, because a second blind guess teaches nothing.
  const pi = useCoachCompanion({ dark, wrongThreshold: 1 })

  return <>
    <CoachTakeover {...pi.takeoverProps}/>
    <SlideIntro dark={dark} beats={[
      { mood:"thinking", eyebrow:"Coach Pi",
        text:tr("Every jagged signal you have ever heard is built out of perfectly smooth sine waves. Nothing about that is obvious.", "Ogni segnale frastagliato che tu abbia mai sentito è costruito con onde sinusoidali perfettamente lisce. Niente di questo è ovvio.") },
    ]}/>
    {/* A route: one beat at a time, the way on says where it goes, and
        nothing the reader has not reached yet sits below them. */}
    <Path stack dark={dark} col={pal.sage} beats={[
      {node:<>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={pal.sand}>{tr(<>Fourier series</>, <>Serie di Fourier</>)}</SlideEyebrow>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",fontWeight:700,color:pal.ink,marginBottom:"0.4rem"}}>{tr(<>
        1807. Joseph Fourier made a claim so radical, mathematicians laughed.
      </>, <>1807. Joseph Fourier fece un'affermazione così radicale che i matematici risero.</>)}</div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.9rem,8vw,2.6rem)",fontWeight:800,letterSpacing:"-0.015em",
        color:pal.warmT,lineHeight:1.2,marginBottom:"0.95rem"}}>{tr(<>
        Any signal is a sum of sine waves.
      </>, <>Ogni segnale è una somma di onde sinusoidali.</>)}</div>
      {/* THE THREAD. Simone: "sembra che ogni slide di un modulo sia
          sconnessa dall'altra ... magari una slide di prima può essere
          utile per spiegare meglio un argomento successivo." This chapter
          already hands over cleanly for its first five pages and then stops
          doing it, exactly where the ideas get big. These three lines put
          the thread back. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.24rem,4vw,1.34rem)",
        fontWeight:500,color:pal.ink,lineHeight:1.6,
        marginTop:"0.75rem",marginBottom:"1rem",
        padding:"0.85rem 1rem",borderRadius:14,
        borderLeft:`5px solid ${pal.sand}`,
        background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>{tr(<>
        A power series builds a function out of powers of x. Fourier asked the same question
        with different bricks: build it out of <b style={{color:pal.warmT}}>waves</b>, and he
        claimed you could then hit anything at all, corners included. People laughed at him in
        print.
      </>, <>Una serie di potenze costruisce una funzione con potenze di x. Fourier si fece la stessa domanda con mattoni diversi: costruiscila con <b style={{color:pal.warmT}}>onde</b>, e sosteneva che così si potesse raggiungere qualunque cosa, angoli compresi. Lo presero in giro per iscritto.</>)}</div>
    </motion.div>

    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.2,duration:0.4}}
      style={{marginBottom:"0.9rem",display:"flex",flexDirection:"column",gap:"0.5rem"}}>
      <div className="kaus-cardx" style={{padding:"0.85rem 1.1rem",borderRadius:12,
        background:dark?"rgba(168,137,62,0.12)":"rgba(168,137,62,0.11)",
        border:`2px solid ${pal.sand}44`,
        boxShadow:dark?"0 4px 20px rgba(168,137,62,0.22)":"0 4px 16px rgba(168,137,62,0.1)",
        fontSize:"1.12rem",color:pal.ink,lineHeight:1.85}}>
        {/* THE DIRICHLET CONDITIONS AND THE MIDPOINT RULE CAME OUT OF THE
            TOP OF THIS SLIDE. "Every periodic function that is piecewise
            smooth, however jagged, is the sum of its own sines and cosines,
            and equals that sum everywhere except at a jump, where the series
            lands exactly halfway between the two sides" is two theorems and
            an undefined term, in chapter 6, before the reader has stacked a
            single harmonic. Simone's test: looking back, has the reader been
            given the means to understand this fully? "Piecewise smooth" had
            never been said anywhere in this project. The jump-midpoint fact
            is observable rather than quotable, and it is taught further down
            this same slide, at the dashed target, where the reader can see
            it happening. One claim at the top, in words that need nothing. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:700,
          color:pal.ink,lineHeight:1.6,marginBottom:"0.55rem"}}>{tr(<>
          He was right, and this is the statement he was right about: take any repeating signal,
          however jagged, and it is the sum of{" "}
          <strong style={{color:pal.warmT,fontWeight:800}}>its own sines and cosines</strong>.
          Not an imitation of it. The signal itself.
        </>, <>Aveva ragione, ed ecco l'affermazione su cui aveva ragione: prendi un qualsiasi segnale che si ripete, per quanto frastagliato, ed è la somma dei <strong style={{color:pal.warmT,fontWeight:800}}>suoi seni e coseni</strong>. Non un'imitazione. Il segnale stesso.</>)}</div>
        {/* THE SLIDE SAYS "SINE WAVE" FOURTEEN TIMES AND NEVER SAYS WHAT ONE
            IS. Sequences is the seventh door on the home page and
            Trigonometry the twelfth, so in reading order nobody here has met
            one. The whole claim turns on the two facts in this line, that a
            sine is the smoothest curve there is and that it repeats for
            ever, and both are things the stacker below shows. Two sentences,
            and the chapter that owns it is named. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",
          color:pal.ink,lineHeight:1.7,marginBottom:"0.6rem",
          padding:"0.7rem 0.9rem",borderRadius:12,
          border:`1.5px dashed ${pal.sand}`,
          background:dark?"rgba(255,255,255,0.03)":"rgba(0,0,0,0.02)"}}>
          {tr(<><b style={{color:pal.sandT}}>And if you have not met a sine wave yet:</b> walk a point
          round a circle, track its height, and that rising and falling is one. It is the
          smoothest curve there is and it repeats for ever, which is exactly what makes the
          claim sound impossible: a square wave is nothing but corners. Trigonometry builds
          them properly; here you only need to watch them pile up.
        </>, <><b style={{color:pal.sandT}}>E se non hai ancora incontrato un'onda sinusoidale:</b> fai girare un punto attorno a una circonferenza, segui la sua altezza, e quel salire e scendere è un'onda. È la curva più liscia che ci sia e si ripete per sempre, ed è esattamente questo che fa sembrare impossibile l'affermazione: un'onda quadra non è altro che angoli. La Trigonometria le costruisce come si deve; qui ti basta guardarle accumularsi.</>)}</div>
        {/* The series is the claim of the slide, and at a flat 2rem it broke
            inside its own bracket. It breaks after the sigma now, which is
            where the sum begins. */}
        <div style={{textAlign:"center",fontFamily:"'Fraunces',serif",
          fontSize:"clamp(1.2rem,5.6vw,2rem)",
          fontWeight:800,color:pal.warmT,letterSpacing:"-0.02em",lineHeight:1.35,marginBottom:"0.7rem"}}>
          <div className="kaus-nowrap-wide">f(x) = a₀ + ∑</div>
          <div className="kaus-nowrap-wide">[aₙcos(nx) + bₙsin(nx)]</div>
        </div>
        <div style={{fontSize:"1.2rem",color:pal.ink2,lineHeight:1.65,
          marginTop:"-0.3rem",marginBottom:"0.7rem"}}>{tr(<>
          Each <b style={{fontFamily:"'DM Mono',monospace",color:pal.warmT}}>aₙ</b> and{" "}
          <b style={{fontFamily:"'DM Mono',monospace",color:pal.warmT}}>bₙ</b> is how much of
          that one wave is in the signal, and{" "}
          <b style={{fontFamily:"'DM Mono',monospace",color:pal.warmT}}>a₀</b> is the level
          the whole thing sits on.
        </>, <>Ogni <b style={{fontFamily:"'DM Mono',monospace",color:pal.warmT}}>aₙ</b> e <b style={{fontFamily:"'DM Mono',monospace",color:pal.warmT}}>bₙ</b> è quanta parte di quell'onda c'è nel segnale, e <b style={{fontFamily:"'DM Mono',monospace",color:pal.warmT}}>a₀</b> è il livello su cui sta tutto.</>)}</div>
        {/* THREE CARDS TELLING THE READER WHAT THE NEXT PANEL WILL SHOW
            THEM. "Each new harmonic sharpens the approximation a little
            further" and "something is still left sitting at each corner"
            are the stacker, described, one press above the stacker itself,
            and the cue on that press already says "stack the waves
            yourself and watch the corner arrive". The third was the
            smoothness and the corners, both of which the paragraph two
            above has already said. What survives is the collision, which
            is the one thing that makes a reader press. */}
        <div style={{display:"flex",flexDirection:"column",gap:"0.45rem"}}>
          {[
            {c:pal.sand, t:<>{tr(<>Smooth curves, added up for ever, and a corner comes out. Those two
              facts are about to collide.</>, <>Curve lisce, sommate per sempre, e viene fuori un angolo. Questi due fatti stanno per scontrarsi.</>)}</>},
          ].map(({c,t},i)=>(
            <div key={i} style={{padding:"0.55rem 0.85rem",borderRadius:12,borderLeft:`4px solid ${c}`,
              background:dark?`${c}12`:`${c}08`,fontFamily:"'Fraunces',serif",
              fontSize:"1.3rem",color:pal.ink,lineHeight:1.7}}>{t}</div>
          ))}
        </div>
      </div>
    </motion.div>

      </>},
      {cue:tr("Stack the waves yourself and watch the corner arrive", "Impila tu le onde e guarda arrivare l'angolo"), node:<>
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.2}}
      whileHover={{boxShadow:dark?`0 8px 28px ${pal.warm}33`:`0 8px 24px ${pal.warm}22`}}
      style={{background:dark?"#1a1510":"#faf7f2",
        border:`2px solid ${pal.warm}44`,borderRadius:16,padding:"1.1rem",marginBottom:"0.9rem",
        boxShadow:dark?"0 3px 14px rgba(0,0,0,0.3)":"0 3px 12px rgba(0,0,0,0.06)"}}>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,
        color:pal.ink,marginBottom:"0.55rem",textAlign:"center",lineHeight:1.5}}>{tr(<>
        How many sine waves does one square corner take?
      </>, <>Quante onde sinusoidali ci vogliono per un angolo quadrato?</>)}</div>
      {/* What stacking harmonics settles. */}
      <ActionPill dark={dark} col={pal.warm} icon="+" axis="y">{tr(<>Stack harmonics</>, <>Impila le armoniche</>)}</ActionPill>
      <div style={{display:"flex",alignItems:"center",gap:"0.8rem",marginBottom:"0.9rem"}}>
        {tr(<><span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,color:pal.warmT,
          display:"flex",alignItems:"center",gap:"0.3rem"}}><span aria-hidden="true">🎵</span>terms =</span></>, <><span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,color:pal.warmT,
          display:"flex",alignItems:"center",gap:"0.3rem"}}><span aria-hidden="true">🎵</span>termini =</span></>)}
        <div style={{flex:1}}>
          <PiSlider dark={dark} value={terms} onChange={setTerms} min={1} max={15} step={1}
            color={pal.warm} trackColor={pal.bdr} ariaLabel={tr("terms", "termini")}/>
        </div>
        <motion.span key={terms} initial={{scale:1.3}} animate={{scale:1}} transition={{type:"spring",stiffness:400,damping:15}}
          style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",
          color:pal.warmT,fontWeight:700,minWidth:24,display:"inline-block"}}>{terms}</motion.span>
      </div>

      {/* The number of terms is what the reader sets and the control says
          so. What only the picture says is what the sum has turned into:
          one lone sine, then a lumpy thing, then something with corners.
          The description names the shape at this term count, because the
          shape arriving out of nothing but sines is the lesson. */}
      <svg ref={figRef} role="img" aria-label={tr(`A wave drawn from ${terms} sine ${terms===1?"term, on its own":"terms added together"}. ${
          terms === 1 ? "With one term it is a plain sine curve, round at the top and nowhere near square."
          : terms < 5 ? "The top is beginning to flatten and the sides to steepen, but the corners are still rounded."
          : terms < 15 ? "It is recognisably a square wave now, with flat tops and steep sides, and a small overshoot at each corner."
          : "The flats are level and the sides nearly vertical, with a stubborn little spike at every corner that never goes away."}`, `Un'onda costruita con ${terms} ${terms===1?"termine seno, da solo":"termini seno sommati insieme"}. ${terms === 1 ? "Con un termine è una semplice curva sinusoidale, rotonda in cima e per niente quadrata."
          : terms < 5 ? "La cima comincia ad appiattirsi e i lati a diventare ripidi, ma gli angoli sono ancora arrotondati."
          : terms < 15 ? "Ora si riconosce un'onda quadra, con cime piatte e lati ripidi, e un piccolo sforamento a ogni angolo."
          : "I tratti piatti sono in piano e i lati quasi verticali, con un piccolo picco testardo a ogni angolo che non se ne va mai."}`)}
        viewBox={`0 0 ${W} ${H}`} width="100%"
        style={{display:"block",maxWidth:320,margin:"0 auto",borderRadius:6,
          background:dark?"rgba(255,255,255,0.03)":"rgba(0,0,0,0.02)"}}>
        {/* A real numbered frame, not one unlabelled hairline. The curve's
            own mapping is px = 20 + i*3.3 for xVal = (i/79)*2π, so x runs at
            79*3.3/(2π) px per radian from an origin at x = 20, and y is
            py = H/2 − value*35, so 35 px per unit. That second number is the
            one that earns its keep: with the y axis numbered, the dashed
            target reads as exactly ±1 and the Gibbs ripple becomes visibly a
            curve that climbs PAST 1 and stays there. */}
        <Axes ox={20} oy={H/2} W={W} H={H} sx={79*3.3/(2*Math.PI)} sy={35} dark={dark} part="lines"/>
        <path d={path} fill="none" stroke={pal.warm} strokeWidth={2.5}/>
        {/* Target square wave */}
        {/* Ends at the period, 20 + 79*3.3 = 280.7px, which is where the
            curve's last sample lands. Running it to W−6 drew the target at
            −1 over a stretch where the square wave is already back at +1. */}
        <path d={`M20,${H/2-35} L${W/2},${H/2-35} L${W/2},${H/2+35} L${(20+79*3.3).toFixed(1)},${H/2+35}`}
          fill="none" stroke={pal.sage} strokeWidth={1.5} strokeDasharray="5,3" opacity={0.6}/>
        <text x={W-46} y={H/2-42} fontSize={figPx(12.2, figK, 14)} fontFamily="DM Mono" fontWeight="bold" fill={TXT(pal.sage, dark)} opacity={0.9}>{tr(<>target</>, <>obiettivo</>)}</text>
        {/* The numbers go on last: an SVG has no z-index, so drawn
            where the axes are they end up under the curve. */}
        <Axes ox={20} oy={H/2} W={W} H={H} sx={79*3.3/(2*Math.PI)} sy={35} dark={dark} part="labels"/>
      </svg>

      <div style={{textAlign:"center",marginTop:"0.6rem",fontFamily:"'Fraunces',serif",
        fontSize:"1.2rem",fontWeight:700,color:TXT(terms>7?pal.sageT:pal.ink2, dark),lineHeight:1.6}}>
        {terms===1?tr("One sine: a smooth wave.", "Un seno: un'onda liscia.")
         :terms<=3?tr("Corners starting to show up.", "Cominciano a vedersi gli angoli.")
         :terms<=7?tr("Sharper, and the Gibbs ripple is now visible at the corners.", "Più netta, e ora agli angoli si vede l'increspatura di Gibbs.")
         :tr("High frequency, closing in on the square wave.", "Alta frequenza, si avvicina all'onda quadra.")}
      </div>
    </motion.div>

      {/* THE MP3 STORY MOVED DOWN ONE BEAT, AND IT IS WORTH MORE HERE.
          It used to sit in the opening beat, between Fourier’s claim and
          the first thing on the slide a reader can touch: 2255px of
          reading, with one anchor on the whole slide, before anybody had
          seen a single wave stacked. And it was being asked to carry the
          claim on trust, because at that point the corner had not been
          built in front of them yet. Now they stack the harmonics, watch
          the corner arrive and refuse to sharpen, and THEN find out that
          this exact move is what is inside the file they are listening
          to. Same words, twice the weight, and the opening beat is half
          as long. */}
      {/* FOUR TECHNOLOGY NAMES IN A ROW USED TO SIT HERE: MP3 and audio
          compression, MRI machines imaging the brain, signal processing and
          radio, JPEG image compression. A reader finishes that list knowing
          exactly what they knew before it, that Fourier is important,
          which the slide had already said twice. One of the four, told
          properly, is worth all four: it shows the theorem being USED,
          which is the only thing a list of names cannot do. */}
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",color:pal.ink2,
        fontWeight:700,textTransform:"uppercase",letterSpacing:"0.07em",
        marginBottom:"0.55rem"}}>{tr(<>
        What this is doing in your pocket
      </>, <>Che cosa ci fa questo nella tua tasca</>)}</div>
      {/* THE ENCODER IS A PIPELINE AND IT WAS WRITTEN AS TWO PARAGRAPHS,
          eighteen and twelve rendered lines on a phone. Four things happen to
          the sound, in an order, and the order is what makes the file small,
          so it is set as four things in an order. */}
      <p className="kaus-prose" style={{fontSize:"1.3rem",lineHeight:1.68,color:pal.ink,
        margin:"0 0 0.7rem"}}>{tr(<>
        Take an MP3.
      </>, <>Prendi un MP3.</>)}</p>
      <StepChain dark={dark} col={pal.warm} label={tr("What the encoder does", "Che cosa fa il codificatore")} verdict={tr("A tenth of the size", "Un decimo della grandezza")}
        steps={[
          <>{tr(<>A single second of CD-quality sound is 44,100 numbers, which is why an uncompressed
            album is enormous.</>, <>Un solo secondo di suono di qualità CD è fatto di 44.100 numeri, ed è per questo che un album non compresso è enorme.</>)}</>,
          <>{tr(<>An encoder does not store those numbers. It chops the sound into slices a few
            hundredths of a second long and runs exactly the move on this slide: it works out
            which sine waves each slice is built from.</>, <>Un codificatore non conserva quei numeri. Taglia il suono in fette lunghe qualche centesimo di secondo e fa esattamente la mossa di questa slide: ricava di quali onde sinusoidali è fatta ogni fetta.</>)}</>,
          <>{tr(<>Once the sound is a list of waves, you can start deleting. The waves too quiet for a
            human ear go first; so do the ones sitting right next to a much louder wave, because
            your ear will not hear them either.</>, <>Una volta che il suono è una lista di onde, puoi cominciare a cancellare. Se ne vanno per prime le onde troppo deboli per un orecchio umano; e così quelle che stanno proprio accanto a un'onda molto più forte, perché il tuo orecchio non sentirà nemmeno quelle.</>)}</>,
          <>{tr(<>What is left is stored, about a tenth of what came in, and the player adds the
            surviving waves back together.</>, <>Quello che resta viene conservato, circa un decimo di quello che era entrato, e il lettore risomma le onde sopravvissute.</>)}</>,
        ]}
        coda={{k:tr("So what you are listening to", "Quindi quello che stai ascoltando"), read:<>{tr(<>A Fourier series with its boring terms
          thrown away. JPEG does the same to a photograph, and an MRI scanner reads its
          measurements in waves and reconstructs the picture from them.</>, <>Una serie di Fourier con i termini noiosi buttati via. Il JPEG fa lo stesso a una fotografia, e uno scanner per risonanza magnetica legge le sue misure in onde e ricostruisce l'immagine da loro.</>)}</>}}/>

      </>},
      {// A CLEAN PAGE STARTS HERE. Above is stacking harmonics by hand and
    // watching the corner refuse to arrive; this is orthogonality, which is
    // why the product of two different waves averages to zero and how that
    // turns into a formula for the amplitudes. It needs the picture above
    // for nothing: it argues from an integral the reader has not seen yet.
    fresh:true, cue:tr("How you find the coefficients", "Come si trovano i coefficienti"), node:<>
    {/* f(x) = a₀ + ∑[aₙcos + bₙsin] with a harmonic stacker under it never
        says where a single coefficient comes from, and without that Fourier
        reads as a slogan. The mechanism is one idea, and a beautiful one:
        different frequencies cancel each other out over a full period, so
        multiplying by the wave you are hunting for and averaging deletes
        everything except its own amount. That is what the integral below
        does, and naming it is the difference between "any signal is a sum of
        sines" as a claim and as a method. */}
    {/* The beat's cue above already prints this heading, so the card wears
        a label of its own rather than the same words twice. */}
    <KeyIdea dark={dark} col={pal.sage} kicker={tr("multiply by the wave you are hunting", "moltiplica per l'onda che stai cercando")}
      reach={<>{tr(<>Any time a signal has to be taken apart: the compression formats above all run this, and an equaliser’s sliders are literally the aₙ and bₙ being edited before the sum is put back together.</>, <>Ogni volta che un segnale va smontato: i formati di compressione qui sopra fanno tutti questo, e i cursori di un equalizzatore sono letteralmente gli aₙ e bₙ modificati prima di rimettere insieme la somma.</>)}</>}>{tr(<>
      The <span style={{color:pal.sageT}}>product</span> of two waves of different frequencies
      averages to exactly zero over a full period, while a wave times itself does not. So to
      measure how much of one particular wave is in f, multiply f by that wave and integrate:
      every other frequency contributes nothing, and what survives is π times that wave’s own
      amount, which is where the 1/π comes from.
      </>, <>Il <span style={{color:pal.sageT}}>prodotto</span> di due onde di frequenze diverse ha media esattamente zero su un periodo intero, mentre un'onda per se stessa no. Quindi per misurare quanta parte di una certa onda c'è in f, moltiplica f per quell'onda e integra: ogni altra frequenza non contribuisce niente, e quello che sopravvive è π volte la quantità di quell'onda, ed è da lì che viene l'1/π.</>)}{/* THREE INTEGRAL FORMULAS AND A FOOTNOTE ABOUT WHY a₀ CARRIES 1/2π
          STOOD HERE, in chapter 6, where nobody has met an integral: that is
          chapter 22. Written out, all three say the same sentence with a
          different wave in it, and the footnote settles a constant for a
          reader who cannot yet read the formula the constant sits in. One
          line survives, with the symbol named rather than assumed, because
          the mechanism above is the thing worth carrying and it is already
          in plain words. */}
      <div style={{textAlign:"center",padding:"0.95rem 0.7rem",borderRadius:12,marginTop:"0.65rem",
        background:dark?`${pal.sage}16`:`${pal.sage}0b`,border:`1.5px solid ${pal.sage}66`}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.4rem",fontWeight:800,
          color:pal.ink,lineHeight:1.6}}>
          {tr(<><span style={{color:pal.warmT}}>aₙ</span> = (1/π) ∫ f(x)·cos(nx) dx
        </>, <><span style={{color:pal.warmT}}>aₙ</span> = (1/π) ∫ f(x)·cos(nx) dx</>)}</div>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",color:pal.ink2,
          marginTop:"0.35rem",lineHeight:1.6}}>{tr(<>and the same line with sin for bₙ. The ∫ is a
          running total over one whole turn of the wave, and it gets a chapter of its own
          later on.</>, <>e la stessa riga con sin per bₙ. L'∫ è un totale progressivo su un giro intero dell'onda, e più avanti avrà un capitolo tutto suo.</>)}</div>
      </div>
      <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.7,
        fontWeight:400,marginTop:"0.75rem"}}>{tr(<>
        Which is why each coefficient can be found <b style={{color:pal.sageT}}>on its own</b>,
        without knowing any of the others.
      </>, <>Ed è per questo che ogni coefficiente si può trovare <b style={{color:pal.sageT}}>da solo</b>, senza conoscere nessuno degli altri.</>)}</div>
      <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.7,
        fontWeight:400,marginTop:"0.6rem"}}>{tr(<>
        That independence is what makes this practical. <strong style={{color:pal.sageT}}>A thousand coefficients are a
        thousand separate measurements, not one enormous simultaneous system</strong>, and it is what
        makes the transform fast enough to run inside your phone on every second of audio.
      </>, <>È quell'indipendenza a renderlo pratico. <strong style={{color:pal.sageT}}>Mille coefficienti sono mille misure separate, non un unico sistema enorme da risolvere tutto insieme</strong>, ed è questo che rende la trasformata abbastanza veloce da girare dentro il tuo telefono su ogni secondo di audio.</>)}</div>
    </KeyIdea>
      </>},
    ]} onDone={()=>setWalked(true)}/>
    {/* THE CLOSING QUESTION USED TO BE ON SCREEN FROM THE FIRST FRAME.
        It is written after the path, which renders its beats one page at
        a time, so while the reader was still looking at the cue for the
        next beat the question underneath was already asking about a card
        they had not opened: "the card above left you with |aₙ − 2| = 1/n"
        with nothing above but an unopened banner. A question is the one
        thing a gate is for, and the gate it wants is having walked the
        path it is about. */}
    {walked && (<>

    {/* `last` is accurate rather than flattering: this is the final question
        of the Learn track, and the button under the key idea below goes to
        Practice. */}
    {/* "you pushed it to fifteen" is false for anyone who left the slider where
        it started, and reads as the slide talking past them. */}
    <MCQ dark={dark} topic={tr("Smooth pieces, sharp whole", "Pezzi lisci, insieme netto")} accent={pal.sand}
      flavour="last"
      // One sentence. A second one about the curriculum rather than about
      // the mathematics adds nothing.
      coachTip={tr("It gets narrower and never gets shorter. That is a difference of kind, not of patience.", "Diventa più stretto e non diventa mai più basso. È una differenza di natura, non di pazienza.")}
      q={<>{tr(<>Even at fifteen harmonics the corner is still not sharp.{" "}
        <b style={{color:pal.sandT}}>Why does a perfect square wave need infinitely many terms?</b></>, <>Anche con quindici armoniche l'angolo non è ancora netto. <b style={{color:pal.sandT}}>Perché un'onda quadra perfetta ha bisogno di infiniti termini?</b></>)}</>}
      hint={[
        <>{tr(<>Look at the dashed target: it has a place where the value changes with no horizontal distance at all. Name what a sine wave never has that this does.</>, <>Guarda l'obiettivo tratteggiato: ha un punto in cui il valore cambia senza nessuna distanza orizzontale. Di' che cosa ha questo che un'onda sinusoidale non ha mai.</>)}</>,
        <>{tr(<>Then ask whether adding finitely many things that all share a property could ever produce something without it.</>, <>Poi chiediti se sommare un numero finito di cose che condividono tutte una proprietà potrebbe mai produrre qualcosa che non ce l'ha.</>)}</>,
      ]}
      options={[
        tr("A discontinuity needs infinitely many frequencies", "Una discontinuità ha bisogno di infinite frequenze"),
        tr("The overshoot shrinks with every term, so enough terms do get arbitrarily close everywhere", "Lo sforamento si riduce a ogni termine, quindi abbastanza termini si avvicinano davvero quanto vuoi ovunque"),
        tr("Each harmonic straightens one corner, so a square wave needs one harmonic per corner", "Ogni armonica raddrizza un angolo, quindi un'onda quadra vuole un'armonica per angolo"),
        tr("A square wave is not periodic, so the series cannot settle on it", "Un'onda quadra non è periodica, quindi la serie non può assestarsi su di lei"),
      ]}
      correct={0}
      wrongNotes={[
        null,
        tr("It does shrink in width, and that is the part everyone sees. The height is what does not: the overshoot stays at about 9% of the jump however many terms you add, which is why no finite number of them is enough.", "Si restringe davvero in larghezza, ed è la parte che vedono tutti. È l'altezza che non si riduce: lo sforamento resta a circa il 9% del salto per quanti termini aggiungi, ed è per questo che nessun numero finito di termini basta."),
        tr("There is no corner budget. Adding a harmonic sharpens the whole wave at once rather than fixing one corner, and the corners never finish arriving.", "Non c'è un budget di angoli. Aggiungere un'armonica affila tutta l'onda insieme invece di sistemare un angolo, e gli angoli non finiscono mai di arrivare."),
        tr("A square wave is periodic, which is precisely why it has a Fourier series at all. What it is not is continuous, and that is the property the question turns on.", "Un'onda quadra è periodica, ed è proprio per questo che ha una serie di Fourier. Quello che non è, è continua, ed è la proprietà su cui gira la domanda."),
      ]}
      explanation={<>
        <ExSteps dark={dark} accent={pal.sand} steps={[
          <>{tr(<>Every term you added was a sine wave, and a finite pile of smooth curves is itself <strong>smooth</strong>.</>, <>Ogni termine che hai aggiunto era un'onda sinusoidale, e una pila finita di curve lisce è a sua volta <strong>liscia</strong>.</>)}</>,
          <>{tr(<>A genuine jump is not smooth, so no finite pile can ever contain one. Building it needs <strong>arbitrarily high frequencies</strong>, which is another way of saying infinitely many terms.</>, <>Un vero salto non è liscio, quindi nessuna pila finita può mai contenerne uno. Costruirlo richiede <strong>frequenze alte a piacere</strong>, che è un altro modo di dire infiniti termini.</>)}</>,
        ]}/>
        <ExNote dark={dark} accent={pal.sand} label={tr("That wobble has a name", "Quel tremolio ha un nome")}>{tr(<>
          The overshoot still sitting at the corners at fifteen harmonics is the <strong>Gibbs phenomenon</strong>.
          It keeps narrowing as you add terms, but its height never goes to zero. It settles on about
          <strong> 9% of the jump</strong>, and stays there for ever: a hundred terms, a million terms, the
          same 9%, squeezed into a thinner and thinner sliver. The approximation gets better everywhere and
          never at that one point. It is why a band-limited copy of a square wave always rings a
          little at its edges, which is what an oscilloscope shows when a digital signal passes
          through a filter.
        </>, <>Lo sforamento che sta ancora agli angoli con quindici armoniche è il <strong>fenomeno di Gibbs</strong>. Continua a restringersi man mano che aggiungi termini, ma la sua altezza non va mai a zero. Si assesta su circa il<strong> 9% del salto</strong>, e resta lì per sempre: cento termini, un milione di termini, lo stesso 9%, schiacciato in una scheggia sempre più sottile. L'approssimazione migliora ovunque e mai in quell'unico punto. È il motivo per cui una copia a banda limitata di un'onda quadra suona sempre un po' ai bordi, che è quello che mostra un oscilloscopio quando un segnale digitale passa per un filtro.</>)}</ExNote>
      </>}
      takeaway={<>{tr(<>The sharper the feature, the higher the frequencies needed to build it. That single trade is what every compression format is tuning.</>, <>Più un dettaglio è netto, più alte sono le frequenze che servono per costruirlo. Quel solo scambio è quello che ogni formato di compressione sta regolando.</>)}</>}
      onAnswer={v=>{if(v){pi.clearWrong();setAns(true)}else{pi.bumpWrong(tr("Push the harmonics slider up and watch the flat stretches arrive one term at a time. Whatever is still missing after that is missing only at the corner, and the corner is not the whole wave.", "Alza lo slider delle armoniche e guarda i tratti piatti arrivare un termine alla volta. Quello che manca ancora dopo manca solo all'angolo, e l'angolo non è tutta l'onda."))}}}
    />

    {/* No duplicate "Key idea" strip here; see the note on S1. */}
    {ok&&(
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
        <SlideVerdict dark={dark}/>
        <LevelBadge dark={dark} label={tr("Fourier: every periodic function = sum of sine waves", "Fourier: ogni funzione periodica = somma di onde sinusoidali")}/>
        <motion.button onClick={()=>onGoToPractice?.()}
          whileHover={{y:-2}} whileTap={{scale:0.97}}
          style={{display:"block",width:"100%",padding:"0.95rem",background:pal.warmF,border:"none",
            borderRadius:12,color:"#fff",fontSize:"1.12rem",fontWeight:700,cursor:"pointer",
            boxShadow:`0 6px 24px ${pal.warm}44`}}>{tr(<>
          Go to Practice →
        </>, <>Vai alla pratica →</>)}</motion.button>
      </motion.div>
    )}
    </>)}
  </>
}

// ── No module-local practice mode ────────────────────────────────────────────
// There is deliberately no `PracticeMode` component and no view==="practice"
// branch in this file. `view` is seeded from the `mode` prop, so it can hold
// "practice", but Module.jsx mounts every chapter as <ModuleComponent
// mode="learn"> and nothing renders a practice view here, so every route into
// practice, in every chapter, lands in PracticeSession instead.
//
// A module-local practice mode is not merely inert. It carries its own
// question bank, its own scoring and its own coach lines, all of which drift
// away from the real practice engine where nobody can see the drift, and an
// editing pass over it is spent on rows no learner can ever be shown. The
// only practice in this project is the one that actually runs.

function buildSlides(dark) {
  const pal = P(dark)
  return [
    {accent:pal.warm, content:({next,dark})=><Seq_S0 next={next} dark={dark}/>},
    {accent:pal.warm, content:({next,dark})=><Seq_S1 next={next} dark={dark}/>},
    {accent:pal.sage, content:({next,dark})=><Seq_S2 next={next} dark={dark}/>},
    {accent:pal.warm, content:({next,dark})=><Seq_S3 next={next} dark={dark}/>},
    {accent:pal.sage, content:({next,dark})=><Seq_S4 next={next} dark={dark}/>},
    {accent:pal.warm, content:({next,dark})=><Seq_S5 next={next} dark={dark}/>},
    {accent:pal.sage, content:({next,dark})=><Seq_S6 next={next} dark={dark}/>},
    {accent:pal.warm, content:({next,dark})=><Seq_S7 next={next} dark={dark}/>},
    {accent:pal.sand, content:({next,dark,onGoToPractice})=><Seq_S8 next={next} dark={dark} onGoToPractice={onGoToPractice}/>},
  ]
}

export default function SequencesModule({sent,mode,darkMode,onComplete,onGoToPractice,startSlide,onSlideChange}){
  // Re-entering the chapter starts the slide tallies from nothing.
  useEffect(()=>{ resetTally() },[])
  const pal=P(darkMode)
  // `sent` is set when the reader was aimed at a specific slide from outside
  // the chapter (the beliefs panel's "Take it apart", which knows exactly
  // which slide dismantles the belief). Such a visit opens the Learn view
  // directly: Module has already skipped its own Learn/Practice intro, and a
  // landing page here offering the same two choices again would mean being
  // sent somewhere and then asked where you want to go.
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
  // A `key={slide}` on the visible slide's subtree inside AnimatePresence
  // makes React unmount it completely on the way out and build a brand new
  // one, with fresh useState everywhere, on the way back, so Previous brings
  // a slide back with every answered question and every playground drag
  // reset. `visited` tracks every slide index the reader has reached in this
  // Learn session, and the render below keeps each of those mounted forever
  // afterward, hidden with CSS `display` when it is not the current one, so
  // its internal state sits there untouched until the reader comes back. A
  // slide never reached is still not mounted at all, so nothing narrates
  // ahead of the reader.
  const[visited,setVisited]=useState(()=>new Set([startSlide||0]))
  // Extending `visited` only in goNext leaves every other way of arriving at
  // a slide behind: Previous, or resuming a saved session at an index nobody
  // walked to in THIS session, moves `slide` to an index the render guard
  // below still treats as unvisited, and the page comes back empty with only
  // the header on it. Tracking the current slide here covers every route in,
  // including ones added later, instead of patching each navigation
  // callback.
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
  useEffect(()=>{ if(view==="landing"||view==="practice")return; onSlideChange?.(slide, slides.length) },[slide, view])
  useEffect(()=>{ piSilence(); stopSpeaking() },[])
  // The two scroll-to-top timers below (here and in goPrevOrExit) keep no
  // handle of their own, so leaving the module inside the 80 ms delay would
  // fire a smooth scroll at whatever screen replaced it. `later` keeps the
  // handle and clears it on unmount.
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
    <motion.div initial={{opacity:0,y:16}} animate={{opacity:1,y:0}}
      style={{maxWidth:720,margin:"0 auto",padding:"1rem"}}>

      <div className="kaus-mast" style={{display:"flex",alignItems:"center",gap:"1rem",flexWrap:"wrap",marginBottom:"1.15rem",paddingTop:"0.3rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.9rem,8vw,2.6rem)",fontWeight:500}}>
          <span style={{color:pal.warmT}}>Σ</span>
          <span style={{fontSize:"1.2rem",color:pal.ink2,verticalAlign:"sub"}}>n=1</span>
          <span style={{color:pal.ink}}> a</span><span style={{color:pal.sandT}}>ₙ</span>
        </div>
        {/* The chapter landing carries one flourish beside its own big symbol: a curve, an arc, a row of dots, drawn at low opacity next to a heading that already names the subject. It illustrates the title rather than adding to it, and every chapter has the same one, so none is announced. */}
        <svg aria-hidden="true" focusable="false" width="150" height="88" viewBox="0 0 150 88" style={{flexShrink:0,opacity:0.6}}>
          <motion.path d="M 8 78 C 40 78 55 20 90 20 C 110 20 120 20 142 20" fill="none" stroke={pal.warm} strokeWidth={3.5}
            strokeLinecap="round"
            initial={{pathLength:0,opacity:0}} animate={{pathLength:1,opacity:1}}
            transition={{duration:1.3,ease:"easeInOut",delay:0.25}}/>
          <motion.line x1="8" y1="20" x2="142" y2="20" stroke={pal.bdr} strokeWidth={1.5} strokeDasharray="4 4"
            initial={{opacity:0}} animate={{opacity:1}} transition={{delay:0.9}}/>
        </svg>
      </div>

      <ChapterTitle dark={darkMode} pal={pal}
        title={<>{tr(<>Infinite sums,<br/>finite answers.</>, <>Somme infinite,<br/>risposte finite.</>)}</>}
        blurb={<>{tr(<>Stop writing the list and write the rule behind it, and{" "}
        <strong style={{color:pal.warmT}}>you can ask for the thousandth term without ever reaching
        it</strong>. That one move is where calculus, signal processing and every smooth
        approximation of a curve come from, and it starts with a pattern a child could spot.</>, <>Smetti di scrivere la lista e scrivi la regola dietro di essa, e <strong style={{color:pal.warmT}}>puoi chiedere il millesimo termine senza mai arrivarci</strong>. Da quella sola mossa vengono il calcolo, l'elaborazione dei segnali e ogni approssimazione liscia di una curva, e comincia con uno schema che un bambino saprebbe notare.</>)}</>}/>

      {/* Four hard columns across a 328px phone give each chip about 62px of
          text at 0.8rem, so "Fibonacci in nature" comes apart over three
          cramped lines under an emoji. auto-fit lands on two columns at
          phone width and four on a desktop, and the label is 1rem now that
          there is room for it. */}

      {/* The two mode buttons further down carry a full sentence each inside
          1.2rem of padding, which on a phone leaves a ~117px measure.
          auto-fit stacks them there. */}
<ChapterDoors n={6} dark={darkMode} pal={pal}
        learnDesc={tr("From a pattern you can spot to the rule behind it: arithmetic and geometric, series, convergence, Taylor and Fourier.", "Da uno schema che sai notare alla regola che c'è dietro: aritmetiche e geometriche, serie, convergenza, Taylor e Fourier.")}
        practiceDesc={tr("A streak raises the points per answer, and it raises the difficulty with them.", "Una serie di risposte giuste alza i punti per risposta, e con loro alza la difficoltà.")}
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
  return<div><div style={{display:"flex",alignItems:"center",gap:"1rem",maxWidth:720,margin:"0 auto",marginBottom:"1rem"}}><motion.button whileHover={{scale:1.03,x:-2}} whileTap={{scale:0.96}} onClick={goPrevOrExit} style={{background:`${pal.warm}14`,border:`1.5px solid ${pal.warm}50`,borderRadius:12,padding:"0.5rem 1rem",color:pal.ink,fontSize:"0.93rem",fontWeight:600,fontFamily:"'DM Mono',monospace",letterSpacing:"0.1em",textTransform:"uppercase",cursor:"pointer",minHeight:40,display:"flex",alignItems:"center",gap:"0.4rem",boxShadow:`0 2px 8px ${pal.warm}14`}}>{tr(<>← Previous</>, <>← Precedente</>)}</motion.button>{/* NOTHING BETWEEN THE TWO. There was a progress bar here, and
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
        </div></div>
    {/* See the `visited` note near this component's useState calls. Every
        slide the reader has reached stays mounted here permanently
        (display:none when it is not the current one) instead of being
        swapped for a fresh instance on every navigation, so Previous returns
        to exactly how that slide was left. Framer Motion still plays each
        slide's enter animation, but only the ONE time it first mounts:
        flipping `display` on an already-mounted node never re-triggers
        initial→animate, so a revisit shows instantly, mid-progress, with no
        replayed intro and no replayed narration. */}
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
              <SlideScope id={"m6s"+i}>{s.content({next:goNext,onGoToPractice:goToPractice,onComplete,dark:darkMode})}</SlideScope>
              <SlideAside n={6} i={i} dark={darkMode} />
            </motion.div>
          </div>
        )
      })}
    </div>
  </div>
}
