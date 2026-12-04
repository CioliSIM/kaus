import {L as tr, markItalian } from "../lang"
import { useState, useEffect, useRef, createContext, useContext } from "react"
import { scrollPageToTop } from "../pageTop"
import Path from "../SlidePath"
import { motion, AnimatePresence } from "framer-motion"
import { coachSay, piPresence, piSilence } from "../CoachOverlay"
import { noteRep } from "../trainingLog"
import { stopSpeaking, CoachRead } from "../Coach"
import Coach from "../Coach"
import { CoachGuide, useCoachCompanion, CoachTakeover } from "../CoachCompanion"
import AskBlock from "../AskBlock"
import { checkNumeric } from "../checkNumeric"
import { litText, figHalo, whiteOn, mutedText } from "../textSafe"
import { sliderKeys, sliderAria, say } from "../sliderA11y"
import { useFigK, figPx, neg } from "../slideKit"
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
// Multi-digit unicode superscript exponents (e.g. "2³⁰") render with digits
// at inconsistent heights in most fonts, because the single-digit superscript
// codepoints are drawn from different Unicode blocks. Any run of 2+
// superscript-digit characters is split out into a real <sup> with normal
// digits, which every font aligns correctly. A single superscript digit is
// left untouched, since it renders fine.
const SUP_MAP={"⁰":"0","¹":"1","²":"2","³":"3","⁴":"4","⁵":"5","⁶":"6","⁷":"7","⁸":"8","⁹":"9"}
function fixExp(text){if(typeof text!=="string")return text;return text.split(/([⁰¹²³⁴⁵⁶⁷⁸⁹]{2,})/g).map((p,i)=>/^[⁰¹²³⁴⁵⁶⁷⁸⁹]{2,}$/.test(p)?<sup key={i}>{p.split("").map(c=>SUP_MAP[c]).join("")}</sup>:p)}

// One AudioContext for the whole module, created on first use. Browsers cap
// the number of live contexts per page (Chrome allows six); past the cap the
// constructor throws, the catch swallows it, and every sound in the module
// dies silently for the rest of the session with nothing in the console to
// say why. Eight or nine answered questions is enough to reach that cap if a
// context is built per call, so one shared context is kept and resumed when
// the browser has suspended it.
// The context is shared with every other sound in the app. See audio.js:
// each file solving the cap on its own is what put the application past it.
function audioCtx() { return sharedAudioCtx() }
function playSound(t){try{const c=audioCtx();if(!c)return;const o=c.createOscillator(),g=c.createGain();o.connect(g);g.connect(c.destination);if(t==="discover"){o.frequency.value=523;g.gain.setValueAtTime(0.18,c.currentTime);g.gain.exponentialRampToValueAtTime(0.001,c.currentTime+0.4)}else if(t==="tick"){o.frequency.value=880;g.gain.setValueAtTime(0.05,c.currentTime);g.gain.exponentialRampToValueAtTime(0.001,c.currentTime+0.08)}else{o.frequency.value=200;g.gain.setValueAtTime(0.12,c.currentTime);g.gain.exponentialRampToValueAtTime(0.001,c.currentTime+0.25)};o.start();o.stop(c.currentTime+0.5);o.onended=()=>{try{o.disconnect();g.disconnect()}catch{}}}catch(e){}}

// Coach Pi's inline reaction pools: warm, varied correct-answer lines and
// never-scolding wrong-answer lines, picked with an anti-repeat helper so the
// exact same line never lands twice in a row at any one call site. One short
// sentence each, nothing the reader does not need.
// Both pools are drawn from at random at every call site in the chapter, so no
// line may name the question it landed on. Earlier revisions had praise lines
// about scales, about change of base and about straightening a curve, and they
// turned up on the e question and on the cancellation question, where they were
// simply untrue. Every line below says only what is true of any log question:
// a log is an exponent, and the reader went looking for it.
const CORRECT_LINES=[
  "You read the exponent as the answer, not the mystery.",
  "That’s the log-and-exponent flip clicking into place.",
  "Logs are exponents in disguise, and you saw through the disguise.",
  "Yes. A log asks what power, and you answered what power.",
  "You read it backwards, which is the whole of what a log does.",
  "Right. You went for the exponent first, and the exponent was the question.",
  "That is the habit this chapter is for: find the power, not the product.",
  "Correct, and you got there by thinking rather than by reaching for a calculator.",
  "You kept the base and the exponent in their own jobs, which is where people slip.",
  "Right. Nothing here is a trick once a log is a count to you.",
  "That is the reading Napier was selling: the exponent is the useful number.",
  "Good. It looked like arithmetic and it was really about a power.",
]
// The same, in Italian.
const CORRECT_LINES_IT=[
  markItalian("Hai letto l'esponente come la risposta, non come il mistero."),
  markItalian("È lo scambio tra logaritmo ed esponente che va al suo posto."),
  markItalian("I logaritmi sono esponenti travestiti, e tu hai visto oltre il travestimento."),
  markItalian("Sì. Un logaritmo chiede quale potenza, e tu hai risposto quale potenza."),
  markItalian("L'hai letto al contrario, che è tutto quello che fa un logaritmo."),
  markItalian("Giusto. Sei andato prima all'esponente, e l'esponente era la domanda."),
  markItalian("È l'abitudine per cui esiste questo capitolo: trova la potenza, non il prodotto."),
  markItalian("Corretto, e ci sei arrivato pensando invece che prendendo una calcolatrice."),
  markItalian("Hai tenuto base ed esponente ciascuno al suo posto, ed è proprio lì che quasi tutti scivolano."),
  markItalian("Giusto. Qui niente è un trucco una volta che per te un logaritmo è un conteggio."),
  markItalian("È la lettura che vendeva Napier: l'esponente è il numero utile."),
  markItalian("Bene. Sembrava aritmetica e in realtà parlava di una potenza."),
]
// Drawn at random on every wrong answer in the chapter, so none of these may
// assume a grid, a scale, a law or a pair of numbers that only some of the
// questions have. What they can rely on is the one thing every question here
// is about: a log is an exponent, and something is being read backwards.
// A SHARED LINE MAY ASK, NEVER DIAGNOSE. This pool is drawn from at random on
// every wrong pick in the module, so no line in it can know which question it
// landed on. Lines that asserted what the reader had just done were therefore
// bluffing on most of the questions they reached, and a line that asserted how
// many options the card held was false wherever a question has fewer. A line
// may ask, or name something worth checking; the sentence that says what
// actually went wrong is the per-question note, written for its own question,
// and it is the only thing allowed to diagnose.
const LOG_WRONG_LINES=[
  "Not it. Check which quantity is doing the counting here, because a log counts multiplications.",
  "No. Put what you picked back into the question. Most of the wrong answers in this chapter die on that substitution.",
  "Not that one. Go back to what is actually written and read it again before deciding what it means.",
  "No. Say in words what each symbol stands for, then pick. A log is a question in words before it is an operation.",
  "Not it. Which is the base, and which is the thing being taken apart.",
  "Close. A log of a product is a sum of logs. A log of a sum is nothing in particular, and that is where people lose hours.",
  "No. Rewrite it as a power first, and the question usually answers itself.",
  "Not that. Ask what power of the base gives that number, out loud, and then pick.",
  "No. Multiplying inside a log turns into adding outside it, and that one swap is the reason logs were invented at all.",
  "Close. The exponent and the coefficient are the pair that swap places here, so trace both.",
]
// The same, in Italian.
const LOG_WRONG_LINES_IT=[
  markItalian("Non è questa. Controlla quale quantità sta contando qui, perché un logaritmo conta moltiplicazioni."),
  markItalian("No. Rimetti quello che hai scelto dentro la domanda. Quasi tutte le risposte sbagliate di questo capitolo muoiono su quella sostituzione."),
  markItalian("Non quella. Torna a quello che c'è davvero scritto e rileggilo prima di decidere che cosa vuol dire."),
  markItalian("No. Di' a parole che cosa rappresenta ogni simbolo, poi scegli. Un logaritmo è una domanda a parole prima di essere un'operazione."),
  markItalian("Non è questa. Qual è la base, e qual è la cosa che viene smontata?"),
  markItalian("Ci sei quasi. Il logaritmo di un prodotto è una somma di logaritmi. Il logaritmo di una somma non è niente di particolare, ed è lì che la gente perde ore."),
  markItalian("No. Riscrivilo prima come potenza, e di solito la domanda si risponde da sola."),
  markItalian("Non quella. Chiediti ad alta voce quale potenza della base dà quel numero, e poi scegli."),
  markItalian("No. Moltiplicare dentro un logaritmo diventa sommare fuori, e quel solo scambio è il motivo per cui i logaritmi sono stati inventati."),
  markItalian("Ci sei quasi. Esponente e coefficiente sono la coppia che qui si scambia di posto, quindi seguili entrambi."),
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

// There is no generic pool of challenge intros: a question either carries a
// `bridge` written for it, handed over from the lesson above, or Pi stays
// quiet.

// -- Axes ---------------------------------------------------------------------
// These plots are drawn in the cartesian plane with the axes and the values
// on them made explicit. A curve floating on grey threads is a PICTURE of a
// curve; the same curve on a numbered frame is a curve that can be READ.
//
// The frame must not compete with the curve. So, deliberately: recessive ink
// and never an accent colour, numbers in a text token rather than the curve's
// colour, a tick step that is CHOSEN so ticks land no closer than ~26px apart
// (a plot that labels every unit is a ruler, not a graph), nothing drawn
// outside the box, no grid, and a single 0 at the origin.
//
// `sx` and `sy` are pixels per unit and are deliberately separate: these
// plots squash one axis against the other so the shape fits, and ticks that
// ignored that would be lies.
//
// Every module owns its own copy of this helper, by project convention.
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
  // its labels out of the viewBox. Rather than dropping the numbers or faking
  // the origin, which would print lies, the labels move to the roomy side of
  // the axis.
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

// Every slide's eyebrow runs through here: a small coloured tick before the
// words, which reads as "new section" before a word of it has been read, plus
// slightly larger and more widely tracked type. `center` mirrors the one
// centered hero (S0).

// ── Sym ─────────────────────────────────────────────────────────────────────
// One lowercase mathematical symbol inside a label the house style sets in
// uppercase. Every eyebrow, pill and card heading in this project is
// uppercased, which is right for words and wrong for a letter that IS a
// number: the chapter teaches that e is a number and k is a rate, and the label then shows it in
// capitals, where it is a different symbol or an English word.
// The style stays; the letter is exempted.
const Sym = ({children}) => <span style={{textTransform:"none"}}>{children}</span>

function SlideEyebrow({dark,color,children,center}){
  const pal=P(dark)
  const col=color||pal.sand
  return <div className="kaus-eyebrow" style={{display:"flex",alignItems:"center",justifyContent:center?"center":"flex-start",
    gap:"0.55rem",marginBottom:"1.3rem"}}>
    <div style={{width:20,height:3,borderRadius:2,background:col,flexShrink:0}}/>
    <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
      color:TXT(col, dark),textTransform:"uppercase",letterSpacing:"0.16em"}}>{children}</div>
  </div>
}

// The shared "CHALLENGE" banner every question in this module opens with: an
// icon, the word itself, the per-question label as a filled pill, and a
// gradient rule underneath, so there is zero ambiguity that the slide has
// just switched from reading to being tested.
//
// ── The challenge system ─────────────────────────────────────────────────────
// Questions that all announce themselves identically and then roll a line out
// of a generic pool read as a dead spot: the line is not about the question
// and not about the slide, and by the third one it has stopped being read.
//
// Two things prevent that, and the banner is extended rather than replaced so
// its existing call sites keep working unchanged. A challenge declares what
// KIND of moment it is, a quick check, a trap, a prediction, the last one on
// this idea, so consecutive questions stop looking identical. And `bridge`
// gives Pi a line written for THAT question, carrying over from what the
// slide has just taught. There is no fallback pool: a challenge either has
// something worth saying or Pi stays quiet.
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

function ChallengeBanner({col,label,dark,flavour="work"}){
  const FLAV=tr(CHALLENGE_FLAVOURS, CHALLENGE_FLAVOURS_IT)[flavour]||tr(CHALLENGE_FLAVOURS, CHALLENGE_FLAVOURS_IT).work
  return<>
    <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",flexWrap:"wrap",
      gap:"0.5rem",marginBottom:"0.7rem"}}>
      <div style={{display:"flex",alignItems:"center",gap:"0.55rem"}}>
        <span aria-hidden="true" style={{fontSize:"1.12rem",display:"inline-block",
            lineHeight:1,opacity:0.85}}>{FLAV.icon}</span>
        <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:800,
          letterSpacing:"0.1em",textTransform:"uppercase",color:TXT(col, dark)}}>{FLAV.label}</span>
      </div>
      {label&&<span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,
        letterSpacing:"0.06em",textTransform:"uppercase",color:TXT(col, dark),
        background:"transparent",border:`1px solid ${col}55`,
        padding:"0.18rem 0.55rem",borderRadius:20}}>{label}</span>}
    </div>
    {/* The rule under the banner carries the flavour too, so two questions on
        one slide differ even at a glance with the words out of focus. */}
    {FLAV.rule==="solid"
      ? <div style={{height:2,width:"100%",borderRadius:2,marginBottom:"0.9rem",
          background:`linear-gradient(90deg, ${col}aa, ${col}00)`}}/>
      : <div style={{height:0,width:"100%",marginBottom:"0.9rem",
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

// The scoped rule below turns every <strong> already written into these
// explanation strings into a tinted monospace value in ITS OWN inline colour,
// so computed values and punchlines pop out of the prose with no rewriting of
// the explanation content. A grey block around a number would cut the
// sentence into pieces and say only "this is a number", leaving the words
// that give it meaning visually demoted, so the value keeps its monospace and
// gains a coloured rule underneath instead, which holds it inside its
// sentence. The body is at reading size, and the header says How it follows
// because the point itself is stated above this panel rather than buried
// under it.
function ExplainPanel({children,dark,col}){
  const pal=P(dark)
  return<div className="mcq-explain">
    <style>{`.mcq-explain strong { font-family:'DM Mono',monospace; font-weight:800; color:color-mix(in srgb, currentColor 26%, var(--emph, #2d5a4e)); }`}</style>
    <div style={{display:"flex",alignItems:"center",gap:"0.4rem",marginBottom:"0.55rem"}}>
      {tr(<><span style={{fontSize:"1.12rem"}}>📐</span>
      <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
        letterSpacing:"0.12em",textTransform:"uppercase",color:TXT(col, dark)||pal.sageT}}>How it follows</span></>, <><span style={{fontSize:"1.12rem"}}>📐</span><span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
        letterSpacing:"0.12em",textTransform:"uppercase",color:TXT(col, dark)||pal.sageT}}>Come ne segue</span></>)}
    </div>
    <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.75}}>{children}</div>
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

// Every interactive element states, in one short line each: what it lets you
// change, what to watch while you change it, and what it proves. A playground
// that cannot answer the third one is a toy. Three chips, the third carrying
// the weight.

// Per-slide narration that blocks nothing. Pi never speaks on mount: it
// silently waits for the reader's own first move on the slide (a pointerdown
// or a scroll, one-shot window listeners) and only then says its one line.
// Takes {dark, beats}.
function SlideIntro({dark,beats}){
  const[open,setOpen]=useState(false)
  const anchorRef=useRef(null)
  // Every visited slide stays MOUNTED, hidden with display:none, so Previous
  // preserves the answers already given, while this intro arms a listener on
  // `window`, which does not care which slide is on screen. Clicking Next is
  // itself a pointerdown, so without a guard the slide being left opens ITS
  // intro while hidden and its Coach speaks with priority, interrupting
  // whatever else is talking; two guides then advance against each other and
  // the visible box dies mid sentence and comes back.
  // A slide hidden with display:none has no offsetParent; one merely scrolled
  // past still has one. That is the distinction this needs.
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

function LevelBadge({dark,label}){const pal=P(dark);return<div style={{background:dark?"rgba(45,90,78,0.15)":"rgba(45,90,78,0.11)",border:`1.5px solid ${pal.sage}`,borderRadius:12,padding:"0.6rem 1rem",marginBottom:"0.8rem",fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",color:pal.sageT,fontWeight:700,textAlign:"center"}}>{label}</div>}

// Custom drag-based slider: rounded filled track, larger draggable thumb,
// clear readout. Pointer-driven, with no native <input type="range">, so
// touch and mouse behaviour and styling stay controlled and consistent across
// browsers. The instruction belongs on the control, so `pulse` breathes a
// halo around the thumb until the first touch and a slide can trade its
// sentence of stage directions for a pill while the grab target still
// announces itself.
function RangeSlider({value,min,max,step=1,onChange,color,dark,pulse,ariaLabel,valueText}){
  const trackRef=useRef(null)
  const[dragging,setDragging]=useState(false)
  const[touched,setTouched]=useState(false)
  const clamp=v=>Math.min(max,Math.max(min,v))
  function valAt(clientX){
    if(!trackRef.current)return value
    const rect=trackRef.current.getBoundingClientRect()
    const t=Math.min(1,Math.max(0,(clientX-rect.left)/Math.max(1,rect.width)))
    const raw=min+t*(max-min)
    const decimals=(String(step).split(".")[1]||"").length
    return clamp(parseFloat((Math.round(raw/step)*step).toFixed(decimals)))
  }
  function down(e){e.currentTarget.setPointerCapture(e.pointerId);setDragging(true);setTouched(true);onChange(valAt(e.clientX))}
  function move(e){if(dragging)onChange(valAt(e.clientX))}
  function up(){setDragging(false)}
  const pct=Math.max(0,Math.min(100,(value-min)/(max-min)*100))
  const trackBg=dark?"rgba(255,255,255,0.12)":"rgba(0,0,0,0.08)"
  return <div ref={trackRef}
      {...sliderKeys({value, min, max, step: step, onChange: onChange, disabled: undefined})}
      {...sliderAria({value, min, max, label: ariaLabel, valueText, disabled: undefined})}
    onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
    style={{position:"relative",display:"flex",alignItems:"center",width:"100%",
      height:34,touchAction:"none",cursor:dragging?"grabbing":"pointer"}}>
    <div style={{position:"absolute",left:0,right:0,height:8,borderRadius:999,
      background:`linear-gradient(to right, ${color} 0%, ${color} ${pct}%, ${trackBg} ${pct}%, ${trackBg} 100%)`}}/>
    {pulse&&!touched&&<motion.div animate={{left:`calc(${pct}% + ${(12 - pct*24/100).toFixed(2)}px)`}} transition={dragging?{duration:0}:{type:"spring",stiffness:420,damping:30}}
      style={{position:"absolute",top:"50%",width:24,height:24,borderRadius:"50%",boxSizing:"border-box",
        transform:"translate(-50%,-50%)",pointerEvents:"none"}}>
      <motion.div animate={{scale:[1,2.1,1],opacity:[0.7,0,0.7]}}
        transition={{duration:1.8,repeat:Infinity,ease:"easeOut"}}
        style={{width:"100%",height:"100%",borderRadius:"50%",border:`2.5px solid ${color}`}}/>
    </motion.div>}
    <motion.div animate={{left:`calc(${pct}% + ${(12 - pct*24/100).toFixed(2)}px)`}} transition={dragging?{duration:0}:{type:"spring",stiffness:420,damping:30}}
      style={{position:"absolute",top:"50%",width:24,height:24,borderRadius:"50%",boxSizing:"border-box",
        background:color,border:`3px solid ${dark?"#1a1510":"#ffffff"}`,
        boxShadow:"0 2px 8px rgba(0,0,0,0.35)",transform:"translate(-50%,-50%)",
        pointerEvents:"none"}}/>
  </div>
}

// The standing replacement for a sentence of stage directions: two or three
// words, a moving arrow, one pill.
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

// The object a slide is about, at hero size, with the live part in its own
// colour. A slide's equation goes here rather than at 1.05rem inside a
// paragraph.
function Hero({dark,children,sub,subCol}){
  const pal=P(dark)
  return<div style={{textAlign:"center",marginBottom:"1rem"}}>
    <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.75rem,7.2vw,2.3rem)",fontWeight:800,
      color:pal.ink,lineHeight:1.24,letterSpacing:"-0.02em"}}>{children}</div>
    {sub&&<div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.4rem",fontWeight:800,
      color:TXT(subCol||pal.ink2, dark),marginTop:"0.32rem"}}>{sub}</div>}
  </div>
}

function Next({dark,onClick,label}){const pal=P(dark);return<motion.button data-kaus-next="" data-hold="" whileHover={{y:-2}} whileTap={{scale:0.97}} onClick={() => { onClick && onClick(); scrollPageToTop() }} style={{width:"100%",padding:"0.9rem",background:pal.sageF,border:"none",borderRadius:12,color:"#fff",fontSize:"1.12rem",fontWeight:700,cursor:"pointer",boxShadow:`0 6px 20px ${pal.sage}44`}}>{label || "Continue →"}</motion.button>}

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

// ── EXPLANATION KIT ───────────────────────────────────
// One paragraph per explanation gives every explanation in the project the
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

// Numbered boxes make every argument look like an assembly manual, and the
// number tells the reader nothing the order of the lines is not already
// telling them. The steps hang off one accent rail, and the final line, where
// the answer lands, carries the weight.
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

// The closed button carries a slow looping pulse-ring, the standard cue that
// there is something here worth trying, plus a periodic wiggle on the bulb,
// and the reveal gets a gradient header, a spring-in bulb pop and a soft
// shadow, so asking for the hint reads as a small reward rather than a plain
// expand.
function HintButton({hint,dark,accent, onOpen}){
  const pal=P(dark)
  const[shown,setShown]=useState(false)
  if(!hint)return null
  const col=accent||pal.sand
  return<div style={{marginBottom:"0.9rem"}}>
    {!shown?<motion.button whileHover={{scale:1.05,y:-2}} whileTap={{scale:0.96}}
      animate={{boxShadow:[`0 0 0 0 ${col}00`,`0 0 0 7px ${col}22`,`0 0 0 0 ${col}00`]}}
      transition={{boxShadow:{duration:2.4,repeat:Infinity,ease:"easeInOut"}}}
      onClick={()=>{setShown(true);onOpen&&onOpen()}}
      style={{display:"flex",alignItems:"center",gap:"0.55rem",background:dark?`${col}14`:`${col}0a`,cursor:"pointer",
        border:`1.5px solid ${col}`,borderRadius:12,padding:"0.6rem 1.15rem",
        fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",color:pal.ink,fontWeight:700,letterSpacing:"0.04em"}}>
      <motion.span animate={{rotate:[0,-14,12,-8,0]}} transition={{duration:1.6,repeat:Infinity,repeatDelay:1.6}}
        style={{fontSize:"1.2rem",display:"inline-block"}}>💡</motion.span>
      {tr(<><span>Need a hint?</span></>, <><span>Ti serve un suggerimento?</span></>)}
    </motion.button>:<motion.div initial={{opacity:0,y:-8,scale:0.94}} animate={{opacity:1,y:0,scale:1}}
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
        {/* The hint payload gets as much attention as the button that opens
            it: the text is at 1.25rem, it arrives one sentence at a time, and
            anything an author marked with strong gets the tinted monospace
            treatment the explanation panel already uses, so a log law inside
            a hint reads as a law. */}
        <div className="hint-body kaus-cardx" style={{background:dark?`${col}1c`:`${col}0d`,padding:"1.15rem 1.3rem",borderRight: `1.5px solid ${col}`, borderBottom: `1.5px solid ${col}`, borderLeft: `1.5px solid ${col}`,borderTop:"none"}}>
          <style>{`.hint-body strong { font-family:'DM Mono',monospace; font-weight:800; color:color-mix(in srgb, currentColor 26%, var(--emph, #2d5a4e)); }`}</style>
          {/* Pi hands the hint over himself, and each sentence is a separate
              beat, so a two-sentence hint reads as the two moves it is. Pi is
              silent here on purpose: the text beside him IS the delivery, and
              a second voice over the challenge coach would be two Pis at
              once. */}
          {/* The beats are not numbered. A 0.72rem digit inside a 22px filled
              disc is too small to read comfortably and too heavy to ignore,
              so it does the worst of both: it takes the eye off the sentence
              without being legible itself. It carries no information either,
              since two or three sentences read top to bottom already ARE in
              order.

              What stands in its place is a thread: a hairline rail with a dot
              on each beat, the same sequence expressed by position instead of
              by notation. The last dot wears a soft ring, so the payoff line
              is marked as the landing point without a word.

              The dots align themselves. A marker nudged onto the first line
              with a hand-tuned margin drifts the moment the type size
              changes, so each marker sits in a cell exactly one line-height
              tall and centres inside it, which puts it on the first line at
              any size, and the rail runs from the first dot's centre to the
              last one's by construction. */}
          {/* An array of nodes is accepted as the beats directly. A hint
              carrying a <strong> has to be JSX, and if only plain strings
              became beats such a hint would fall to the single-node branch
              and print as one undifferentiated paragraph, losing the rail,
              the dots and the staggered entrance. */}
          {(()=>{
            const parts=(Array.isArray(hint)
              ? hint.filter(Boolean)
              : typeof hint==="string"
              ? hint.replace(/([.!?])\s+/g,"$1\u0000").split("\u0000").filter(Boolean)
              : [hint])
            const many=parts.length>1
            const LINE="2.07rem"   // 1.23rem type at 1.68 line-height
            return<div style={{display:"flex",gap:"0.95rem",alignItems:"flex-start"}}>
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
                  return<motion.div key={i}
                    initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}
                    transition={{delay:0.24+i*0.24,type:"spring",stiffness:300,damping:24}}
                    style={{display:"flex",gap:"0.8rem",alignItems:"flex-start",marginTop:i?"0.9rem":0}}>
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
// Nothing on a slide is meant to be dead and static. A slide that ends the
// same way whether it is walked straight through or fought for twenty minutes
// says nothing back, so every question on a slide reports how it went, first
// try or not, hint opened or not, and Pi reads that back at the foot of the
// slide.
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

function MCQInner({given, onHintOpen, q,options,correct,explanation,takeaway,hint,dark,onAnswer,topic=tr("Check the idea", "Controlla l'idea"),accent,coachTip,flavour,bridge,correctMsgRef:sharedCorrectRef,wrongMsgRef:sharedWrongRef,wrongNote,wrongNotes}){
  const pal=P(dark)
  const col=accent||pal.sand
  const[sel,setSel]=useState(null)
  const[shuffled]=useState(()=>{const idx=options.map((_,i)=>i);for(let i=idx.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[idx[i],idx[j]]=[idx[j],idx[i]]};return idx})
  const newCorrect=shuffled.indexOf(correct)
  const ok=sel===newCorrect
  // Pi's reaction, computed once per pick and reused as both the visible
  // feedback header AND the message handed to the embedded Coach, so whatever
  // it optionally speaks always matches what is already on screen.
  const[reaction,setReaction]=useState("")
  // An anti-repeat ref born fresh inside each instance only ever stops ONE
  // question from repeating itself, never two siblings on one slide landing
  // on the same line by chance. A slide mounting several questions hands down
  // ONE shared ref pair; a single-question slide passes nothing and keeps its
  // own private refs.
  const localCorrectRef=useRef(-1)
  const localWrongRef=useRef(-1)
  const correctMsgRef=sharedCorrectRef||localCorrectRef
  const wrongMsgRef=sharedWrongRef||localWrongRef
  // A call site hands Pi a real `coachTip`: the law that applies, the trap,
  // what to look at first. No generic pool stands in when no tip is given.
  // `bridge` (the hand-over from the lesson, above) and `coachTip` (the read
  // of the question, inside the card below it) are different jobs and both
  // are written per question; with neither, Pi says nothing. The read does
  // not wait on the bridge, so nothing is withheld from the reader.
  //
  // The challenge is a self-contained arena: its own bordered, tinted panel
  // with a corner glow, the question in a card of its own at 1.55rem, and the
  // options in a responsive grid with one hue per letter, dealt in one at a
  // time. See _EXPLANATION_STANDARD.md.
  return<div className="kaus-challenge" style={{position:"relative",overflow:"hidden",borderRadius:20,
    border:`2px solid ${col}4d`,padding:"1.25rem clamp(0.8rem, 3.6vw, 1.35rem) 1.35rem",marginTop:"1.2rem",
    background:dark?`linear-gradient(150deg, ${col}16, rgba(0,0,0,0.18) 62%)`
      :`linear-gradient(150deg, ${col}0f, rgba(255,255,255,0.7) 62%)`,
    boxShadow:dark?`0 10px 34px ${col}22`:`0 10px 30px ${col}1a`}}>
    <div aria-hidden="true" style={{position:"absolute",top:-70,right:-60,width:200,height:200,
      borderRadius:"50%",background:col,opacity:dark?0.14:0.09,filter:"blur(60px)",pointerEvents:"none"}}/>
    <div style={{position:"relative"}}>
      {/* The hand-over sits above the banner: it is about the slide just
          read, so it has to arrive before the moment turns into a test. */}
      <ChallengeBanner col={col} label={topic} dark={dark} flavour={flavour}/>
    </div>
    <div className="kaus-cardx" style={{position:"relative",borderRadius:16,padding:"0.95rem 1.1rem",
      border:`1.5px solid ${col}45`,background:dark?"rgba(0,0,0,0.22)":"rgba(255,255,255,0.72)",
      marginBottom:"1rem"}}>
      <AskBlock lead={(sel!==null)?null:(bridge)} node={q} given={given} col={col} dark={dark}/>
      {/* Pi's read of the question has to arrive after the question itself,
          inside the card, in a block of its own, as a quiet line rather than
          a second portrait with a second voice. */}
      {/* Pi's read of the question, under the ask. Without this render the
          `coachTip` destructured above is written and never seen. */}
      <CoachRead tip={coachTip} answered={sel!==null} dark={dark} col={col} id="log-mcq"/>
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
        let bg=dark?"rgba(255,255,255,0.03)":"#fff",brd=`${hue}55`,txt=pal.ink,fw=600,sh="none"
        if(isCorrectPick){bg=dark?"rgba(45,90,78,0.24)":"rgba(45,90,78,0.1)";brd="#2D5A4E";txt=pal.sage;fw=800;sh="0 6px 20px rgba(45,90,78,0.28)"}
        if(isWrongPick){bg=dark?"rgba(163,45,45,0.22)":"rgba(163,45,45,0.11)";brd="#A32D2D";txt="#A32D2D";sh="0 6px 20px rgba(163,45,45,0.22)"}
        return<motion.button key={i}
          initial={{opacity:0,y:14,scale:0.97}}
          animate={isWrongPick?{opacity:1,y:0,scale:1,x:[0,-7,7,-5,5,0]}:{opacity:dimmed?0.55:1,y:0,scale:1,x:0}}
          transition={isWrongPick?{x:{duration:0.42}}:{delay:0.06+i*0.07,type:"spring",stiffness:290,damping:22}}
          whileHover={!ok?{y:-3,scale:1.02,boxShadow:`0 10px 24px ${hue}3d`}:{}} whileTap={!ok?{scale:0.975}:{}}
          onClick={()=>{if(ok)return;setSel(i);const right=i===newCorrect;setReaction(right?randomVariant(tr(CORRECT_LINES, CORRECT_LINES_IT),correctMsgRef):randomVariant(tr(LOG_WRONG_LINES, LOG_WRONG_LINES_IT),wrongMsgRef));if(right){playSound("discover");onAnswer(true)}else{playSound("wrong");onAnswer(false)}}}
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
    {sel!==null&&<motion.div initial={{opacity:0,y:ok?-4:4}} animate={{opacity:1,y:0}}
      transition={{type:ok?"spring":"tween",stiffness:350,duration:0.35}}
      className="kaus-ansx kaus-cardx" style={{position:"relative",marginTop:"1rem",padding:"1.05rem 1.2rem",borderRadius:12,
        background:ok?(dark?"rgba(45,90,78,0.15)":"rgba(45,90,78,0.11)"):(dark?"rgba(163,45,45,0.15)":"rgba(163,45,45,0.11)"),
        border:`2px solid ${ok?"#2D5A4E":"#A32D2D"}`,
        boxShadow:ok?"0 6px 22px rgba(45,90,78,0.18)":"0 6px 22px rgba(163,45,45,0.15)"}}>
      <div style={{marginBottom:"0.7rem"}}>
        <Coach mood={ok?"correct":"wrong"} message={reaction||(ok?tr("That’s the one.", "È quella."):tr("Not quite", "Non proprio"))} size={36} showBubble={true} autoSpeak dark={dark}/>
        {/* `sel` is the position ON SCREEN after the deal, so it has to be mapped
          back through the order before it can index a source-ordered list. */}
      {!ok && <WrongNote dark={dark}>
        {(wrongNotes && sel!==null && wrongNotes[shuffled[sel]]) || wrongNote}
      </WrongNote>}
      </div>
      {/* The worked explanation shows on a wrong pick too, since nothing
          locks and another pick is always allowed. Both branches go through
          the same labeled, highlighted panel, with the takeaway leading and
          the working following it. */}
      <Takeaway dark={dark}>{takeaway}</Takeaway>
      <div style={{marginTop:takeaway?"0.9rem":0}}>
        <ExplainPanel dark={dark} col={ok?pal.sage:"#A32D2D"}>{explanation}</ExplainPanel>
      </div>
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
function NumQInner({given, onHintOpen, q,answer,explanation,takeaway,hint,dark,onAnswer,topic=tr("Put it to work", "Mettila al lavoro"),accent,coachTip,flavour,bridge,correctMsgRef:sharedCorrectRef,wrongMsgRef:sharedWrongRef}){
  const pal=P(dark)
  const col=accent||pal.sand
  const[val,setVal]=useState("")
  const[res,setRes]=useState(null)
  // The same reaction pool and anti-repeat picker as MCQ, with the same
  // optional shared-ref pair, so a slide mounting a typed question next to a
  // multiple-choice one keeps both drawing on one memory of what was just
  // said.
  const[reaction,setReaction]=useState("")
  const localCorrectRef=useRef(-1)
  const localWrongRef=useRef(-1)
  const correctMsgRef=sharedCorrectRef||localCorrectRef
  const wrongMsgRef=sharedWrongRef||localWrongRef
  // A call site hands Pi a real `coachTip`: the law that applies, the trap,
  // what to look at first. No generic pool stands in. `bridge` is the line
  // that speaks; `coachTip` is the read, inside the card.
  function react(ok2){setReaction(ok2?randomVariant(tr(CORRECT_LINES, CORRECT_LINES_IT),correctMsgRef):randomVariant(tr(LOG_WRONG_LINES, LOG_WRONG_LINES_IT),wrongMsgRef))}
  async function check(){if(res===true)return;if(!val.trim())return;try{const ok2=checkNumeric(val,answer);setRes(ok2);react(ok2);onAnswer?.(ok2)}catch{setRes(false);react(false)}}
// Once answered correctly the input locks, because a further edit could clear
// `res` to null and make the already-shown feedback disappear. A wrong answer
// still clears on edit so another attempt costs nothing; only a CORRECT
// answer is permanent.
  return<div className="kaus-challenge" style={{position:"relative",overflow:"hidden",borderRadius:20,
    border:`2px solid ${col}4d`,padding:"1.25rem clamp(0.8rem, 3.6vw, 1.35rem) 1.35rem",marginTop:"1.2rem",
    background:dark?`linear-gradient(150deg, ${col}16, rgba(0,0,0,0.18) 62%)`
      :`linear-gradient(150deg, ${col}0f, rgba(255,255,255,0.7) 62%)`,
    boxShadow:dark?`0 10px 34px ${col}22`:`0 10px 30px ${col}1a`}}>
    <div aria-hidden="true" style={{position:"absolute",top:-70,right:-60,width:200,height:200,
      borderRadius:"50%",background:col,opacity:dark?0.14:0.09,filter:"blur(60px)",pointerEvents:"none"}}/>
    <div style={{position:"relative"}}>
      {/* The hand-over from the lesson, above the banner. */}
      <ChallengeBanner col={col} label={topic} dark={dark} flavour={flavour}/>
    </div>
    <div className="kaus-cardx" style={{position:"relative",borderRadius:16,padding:"0.95rem 1.1rem",
      border:`1.5px solid ${col}45`,background:dark?"rgba(0,0,0,0.22)":"rgba(255,255,255,0.72)",
      marginBottom:"1rem"}}>
      <AskBlock lead={(res!==null)?null:(bridge)} node={q} given={given} col={col} dark={dark}/>
      {/* The read of the question, inside the card in a block of its own. */}
      {/* Pi's read of the question, under the ask. Without this render the
          `coachTip` destructured above is written and never seen. */}
      <CoachRead tip={coachTip} answered={res!==null} dark={dark} col={col} id="log-numq"/>
    </div>
    {hint&&<div style={{position:"relative"}}><HintButton hint={hint} dark={dark} accent={col} onOpen={onHintOpen}/></div>}
    <div style={{position:"relative",display:"flex",alignItems:"center",gap:"0.5rem",marginBottom:"0.55rem"}}>
      <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
        letterSpacing:"0.14em",textTransform:"uppercase",color:pal.ink2}}>
        {res===null?tr("Type your answer", "Scrivi la tua risposta"):res?tr("Solved", "Risolta"):tr("Try another", "Provane un'altra")}
      </span>
      <span style={{flex:1,height:1,background:pal.bdr}}/>
    </div>
    <div style={{position:"relative",display:"flex",gap:"0.6rem"}}>
      <input value={val} aria-label={tr("Type your answer", "Scrivi la tua risposta")} disabled={res===true} onChange={e=>{if(res===true)return;setVal(e.target.value);setRes(null)}} onKeyDown={e=>e.key==="Enter"&&check()}
        /* The field shrinks with the Check button beside it, and at phone
           width "Type your answer" was cut off mid-word. The label above the
           row already carries that instruction in full, so the placeholder
           only has to name what goes in. */
        placeholder={tr("Your answer", "La tua risposta")}
        style={{flex:"1 1 230px",minWidth:0,padding:"0.8rem 1.1rem",borderRadius:12,border:`2px solid ${res===true?"#2D5A4E":res===false?"#A32D2D":pal.bdr}`,
          background:pal.card,color:pal.ink,fontSize:"1.2rem",fontFamily:"'DM Mono',monospace",outline:"none",opacity:res===true?0.75:1}}/>
      <motion.button whileHover={res===true?{}:{scale:1.04,boxShadow:`0 6px 18px ${pal.warm}33`}} whileTap={res===true?{}:{scale:0.97}} onClick={check} disabled={res===true}
        style={{background:res===true?pal.sageF:pal.warmF,border:"none",borderRadius:12,padding:"0.8rem 1.5rem",color:"#fff",
          fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700,letterSpacing:"0.04em",cursor:res===true?"default":"pointer"}}>{res===true?tr("✓ Locked in", "✓ Bloccata"):tr("Check", "Controlla")}</motion.button>
    </div>
    <AnimatePresence>{res!==null&&<motion.div initial={{opacity:0,y:5}} animate={{opacity:1,y:0}}
      className="kaus-ansx kaus-cardx" style={{position:"relative",marginTop:"1rem",padding:"1.05rem 1.2rem",borderRadius:12,
        background:res?(dark?"rgba(45,90,78,0.15)":"rgba(45,90,78,0.11)"):(dark?"rgba(163,45,45,0.15)":"rgba(163,45,45,0.11)"),
        border:`2px solid ${res?"#2D5A4E":"#A32D2D"}`,
        boxShadow:res?"0 6px 22px rgba(45,90,78,0.18)":"0 6px 22px rgba(163,45,45,0.15)"}}>
      <div style={{marginBottom:"0.7rem"}}>
        <Coach mood={res?"correct":"wrong"} message={reaction||(res?tr("That’s the one.", "È quella."):tr("Not quite", "Non proprio"))} size={36} showBubble={true} autoSpeak dark={dark}/>
      </div>
      <Takeaway dark={dark}>{takeaway}</Takeaway>
      <div style={{marginTop:takeaway?"0.9rem":0}}>
        <ExplainPanel dark={dark} col={res?pal.sage:"#A32D2D"}>{explanation}</ExplainPanel>
      </div>
    </motion.div>}</AnimatePresence>
  </div>
}

// A row of unit ticks that grows and shrinks live. AnimatePresence plus
// layout give the entering and leaving ticks a real animated "count changed"
// feel for free, so any exponent-merge widget can change `n` and get the
// visual payoff.
function TickBar({n,color,dark,unit=24,height=30}){
  return <div style={{display:"flex",height,borderRadius:6,overflow:"hidden",
    boxShadow:`inset 0 0 0 2px ${color}55`}}>
    <AnimatePresence initial={false}>
      {Array.from({length:Math.max(0,n)}).map((_,i)=>(
        <motion.div key={i} layout
          initial={{opacity:0,scaleX:0}} animate={{opacity:1,scaleX:1}} exit={{opacity:0,scaleX:0}}
          transition={{type:"spring",stiffness:300,damping:24}}
          style={{width:unit,height:"100%",flexShrink:0,background:color,transformOrigin:"left center",
            borderRight:i<n-1?`1.5px solid ${dark?"rgba(0,0,0,0.28)":"rgba(255,255,255,0.45)"}`:"none"}}/>
      ))}
    </AnimatePresence>
  </div>
}

// A draggable pill pulled left, past a threshold, to trigger a merge. Bounded
// drag, with no elastic or momentum, means it physically cannot leave the
// track; a failed release remounts it back at the start via `attempt`.
//
// AND THE MERGE IS THE SLIDE. The three rules on this slide each keep their
// payoff behind one of these pills, and a drag of 84 pixels was the only way
// to ask for it: no role, no focus, no keys, so a reader working without a
// mouse could set both exponents with the sliders above and then never see
// what adding them proves. The gesture is kept, because pulling the second
// power INTO the first is the picture of the rule, and a press is added
// beside it, which is what src/components/sliderA11y.js means by not letting
// the twenty-one controls drift apart. The pill carries role="button" rather
// than a slider's role: it has no value, it has one thing it does.
// `say` is what a screen reader is given in place of the chip's own face.
// The faces here are 2³, ÷2⁵ and ^3: a superscript digit is read out as an
// ordinary digit, so the first was announced as "twenty-three" and the last
// as a caret, which is the one control on the slide a reader has to act on.
// The visible chip is unchanged.
function DragToCombine({label,say,color,onTrigger}){
  const[attempt,setAttempt]=useState(0)
  const fired=useRef(false)
  useEffect(()=>{fired.current=false},[attempt])
  // One guard for both ways in, so a drag that has already merged cannot be
  // merged again by a key still held down.
  const fire=()=>{if(fired.current)return;fired.current=true;onTrigger()}
  return <motion.div key={attempt}
    drag="x" dragConstraints={{left:-92,right:0}} dragElastic={0} dragMomentum={false}
    whileDrag={{scale:1.07}}
    onDrag={(e,info)=>{if(!fired.current&&info.offset.x<=-84){fire()}}}
    onDragEnd={()=>{if(!fired.current)setAttempt(a=>a+1)}}
    role="button" tabIndex={0}
    aria-label={tr(`${say||label}, drag it left to merge it in, or press Enter`, `${say||label}, trascinalo a sinistra per unirlo, o premi Invio`)}
    onKeyDown={e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();e.stopPropagation();fire()}}}
    style={{cursor:"grab",touchAction:"none",display:"inline-flex",alignItems:"center",gap:"0.4rem",
      padding:"0.5rem 0.85rem",borderRadius:12,background:whiteOn(color),color:"#fff",
      fontFamily:"'DM Mono',monospace",fontWeight:700,fontSize:"1.03rem",
      boxShadow:`0 3px 12px ${color}55`,userSelect:"none",whiteSpace:"nowrap"}}>
    {tr(<>{label}<span style={{fontSize:"0.93rem",opacity:0.85}}>⇠ drag</span></>, <>{label}<span style={{fontSize:"0.93rem",opacity:0.85}}>⇠ trascina</span></>)}
  </motion.div>
}

// S0: the module-level concept hook. Card-based, with no UI-mechanic
// instructions, just the concept of what a logarithm even is, before a single
// control has been touched.
// ── S0: Module intro, concept hook, zero UI-mechanic instructions ─────────────
// Not the shared three-cards-then-one-big-card template: this intro is a true
// mirror. The growth curve and the log curve below are the SAME set of points
// with x and y swapped, a real reflection rather than a metaphor, with the
// real-world examples pinned onto the log side, since a Richter or decibel
// scale IS that reflection doing its job, and the core definition sitting on
// the seam between the two instead of in three separate card rows.
function Log_S0({next,dark}){
  // THIS SLIDE ENDED ON "No lectures. You move something first, and I tell
  // you what it proved after", and there was nothing on it to move: two
  // drawn curves and a mirror between them. Measured across the twenty two
  // chapters, three opened by promising exactly that and then doing the
  // opposite on their own first screen. So the claim at the top of the
  // slide, that a logarithm is growth read backwards, is now something the
  // reader does to a number rather than something they are told about one.
  // Base two, because the chain has to be readable at a glance and 1 2 4 8
  // is the only one everybody can check in their head.
  const [reps,setReps]=useState(0)
  const pal=P(dark)
  const W=150,H=170,m=14
  // One family of normalized points, reused for both curves: the log curve is
  // the growth curve with its axes swapped, exactly like a real inverse
  // function reflected across the diagonal.
  const steps=36
  const raw=Array.from({length:steps+1},(_,i)=>{
    const fx=i/steps
    const fy=Math.pow(2,fx*4)/16
    return [fx,fy]
  })
  const toGrowth=([fx,fy])=>[m+fx*(W-2*m), H-m-fy*(H-2*m)]
  const toLog=([fx,fy])=>[m+fy*(W-2*m), H-m-fx*(H-2*m)]
  const growthPath=raw.map(toGrowth).map(([x,y],i)=>`${i===0?"M":"L"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ")
  const logPath=raw.map(toLog).map(([x,y],i)=>`${i===0?"M":"L"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ")
  const EXAMPLES=[
    {icon:"🌍",label:tr("Earthquakes", "Terremoti"),sub:tr("Richter", "Richter"),at:0.30},
    {icon:"🔊",label:tr("Sound", "Suono"),sub:tr("decibels", "decibel"),at:0.55},
    {icon:"🧪",label:tr("Acidity", "Acidità"),sub:"pH",at:0.80},
  ]
  return <>
    <SlideIntro dark={dark} beats={[
      {mood:"idle",eyebrow:"Coach Pi",
       text:tr("Multiplying over and over is one question. How many times did I multiply is the other one, and that is all a logarithm asks.", "Moltiplicare più e più volte è una domanda. Quante volte ho moltiplicato è l'altra, ed è tutto quello che chiede un logaritmo.")},
    ]}/>

    <div style={{marginBottom:"0.7rem"}}>
      <SlideEyebrow dark={dark} color={pal.sand} center>{tr(<>One idea first</>, <>Prima un'idea</>)}</SlideEyebrow>
    </div>

    <motion.div initial={{opacity:0,y:10}} animate={{opacity:1,y:0}}
      style={{fontFamily:"'Fraunces',serif",fontSize:"1.82rem",fontWeight:800,letterSpacing:"-0.015em",
        color:pal.ink,lineHeight:1.25,marginBottom:"1.2rem",textAlign:"center"}}>{tr(<>
      A logarithm is growth held up to a mirror. Start there and nothing else is strange.
    </>, <>Un logaritmo è la crescita tenuta davanti a uno specchio. Parti da lì e niente sembrerà più strano.</>)}</motion.div>

    {/* The mirror: two panels, one seam. The right curve is the left curve
        with its axes swapped, a genuine reflection drawn from the same
        points. */}
    <div style={{position:"relative",display:"flex",alignItems:"stretch",
      gap:0,marginBottom:"0.9rem",borderRadius:16,overflow:"hidden",
      border:`1.5px solid ${pal.bdr}`}}>

      {/* FLEX ITEMS DEFAULT TO min-width:auto, so neither of these two
          panels could ever be narrower than its own content. On a phone the
          right one holds a chip reading "Earthquakes Richter", which is
          about 170px of unbreakable row inside a 150px share, so the pair
          pushed past the frame and the frame's own overflow:hidden cut the
          curve and the chips off. minWidth:0 lets them shrink, and the chips
          below wrap inside themselves rather than overflowing. */}
      {/* left: growth */}
      <motion.div initial={{opacity:0,x:-16}} animate={{opacity:1,x:0}} transition={{delay:0.1,duration:0.5}}
        style={{flex:1,minWidth:0,padding:"1rem 0.7rem 0.8rem",textAlign:"center",
          background:dark?`linear-gradient(135deg, ${pal.warm}1c 0%, #1a1510 80%)`:`linear-gradient(135deg, ${pal.warm}12 0%, #fffdf8 80%)`}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,color:pal.warmT,
          textTransform:"uppercase",letterSpacing:"0.1em",marginBottom:"0.3rem"}}>{tr(<>Growth</>, <>Crescita</>)}</div>
        {/* The caption under this panel says what the curve DOES. The curve
            itself is the left half of a mirror pair, and the pair is the
            whole claim of the slide, so each half says what it looks like
            and the right half names the reflection. */}
        <svg role="img" aria-label={tr("A small frame with two plain axes. A curve leaves the bottom left almost flat along the floor, then bends upward and climbs faster and faster until it is nearly vertical at the top right of the frame.", "Una piccola cornice con due assi semplici. Una curva parte dal basso a sinistra quasi piatta lungo il pavimento, poi si piega verso l'alto e sale sempre più in fretta finché è quasi verticale in alto a destra della cornice.")}
          viewBox={`0 0 ${W} ${H}`} width="100%" style={{maxWidth:210,display:"block",margin:"0 auto"}}>
          <line x1={m} y1={H-m} x2={W-4} y2={H-m} stroke={pal.bdr} strokeWidth={1}/>
          <line x1={m} y1={H-m} x2={m} y2={4} stroke={pal.bdr} strokeWidth={1}/>
          <motion.path d={growthPath} fill="none" stroke={pal.warm} strokeWidth={3} strokeLinecap="round"
            initial={{pathLength:0}} animate={{pathLength:1}} transition={{duration:1.1,delay:0.3}}/>
        </svg>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,color:pal.ink,marginTop:"0.3rem"}}>
          <span style={{color:pal.warmT}}>b</span><sup>y</sup> = x
        </div>
        <div style={{fontSize:"1.12rem",color:pal.ink2,marginTop:"0.3rem",lineHeight:1.45}}>{tr(<>
          Keep multiplying by b. Watch it run away.
        </>, <>Continua a moltiplicare per b. Guardala scappare.</>)}</div>
      </motion.div>

      {/* seam */}
      <div style={{position:"relative",width:2,background:pal.bdr,flexShrink:0}}>
        <div style={{position:"absolute",top:"50%",left:"50%",transform:"translate(-50%,-50%)",
          fontSize:"1.2rem",background:dark?"#181510":"#fdfcf7",padding:"0.25rem",borderRadius:"50%",
          border:`1.5px solid ${pal.bdr}`}}>🪞</div>
      </div>

      {/* right: unwind, the mirrored curve, with the real-world examples
          pinned directly onto it */}
      <motion.div initial={{opacity:0,x:16}} animate={{opacity:1,x:0}} transition={{delay:0.1,duration:0.5}}
        style={{flex:1,minWidth:0,padding:"1rem 0.7rem 0.8rem",textAlign:"center",position:"relative",
          background:dark?`linear-gradient(225deg, ${pal.sage}1c 0%, #10140f 80%)`:`linear-gradient(225deg, ${pal.sage}12 0%, #fafdf9 80%)`}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,color:pal.sageT,
          textTransform:"uppercase",letterSpacing:"0.1em",marginBottom:"0.3rem"}}>{tr(<>Unwind</>, <>Riavvolgi</>)}</div>
        <div style={{position:"relative",maxWidth:210,margin:"0 auto"}}>
          <svg role="img" aria-label={tr("The same frame on the other side of the mirror. The curve climbs steeply out of the bottom left and then bends over and flattens, running on almost level to the right edge: it is the curve in the left panel with its two axes swapped.", "La stessa cornice dall'altra parte dello specchio. La curva sale ripida dal basso a sinistra e poi si piega e si appiattisce, correndo quasi in piano fino al bordo destro: è la curva del riquadro di sinistra con i due assi scambiati.")}
            viewBox={`0 0 ${W} ${H}`} width="100%" style={{display:"block"}}>
            <line x1={m} y1={H-m} x2={W-4} y2={H-m} stroke={pal.bdr} strokeWidth={1}/>
            <line x1={m} y1={H-m} x2={m} y2={4} stroke={pal.bdr} strokeWidth={1}/>
            <motion.path d={logPath} fill="none" stroke={pal.sage} strokeWidth={3} strokeLinecap="round"
              initial={{pathLength:0}} animate={{pathLength:1}} transition={{duration:1.1,delay:0.3}}/>
          </svg>
        </div>
        {/* These three were pinned onto the curve at the parameter values
            0.30, 0.55 and 0.80. On a phone this half of the panel is about
            150px wide and the log curve climbs almost all of its height in
            its first third, so all three pins landed inside one small patch:
            they covered each other, they covered the curve, and the top one
            was pushed up over the word UNWIND, which read "UNW🧪D". Nothing
            in the lesson depends on where along the curve each example sits,
            only that all three are logarithmic, so they sit under it in a
            row that cannot collide with anything. */}
        <div style={{display:"flex",flexWrap:"wrap",justifyContent:"center",
          gap:"0.35rem",marginTop:"0.55rem"}}>
          {/* THE THREE CHIPS THAT SAT HERE — 🌍 Earthquakes · Richter,
              🔊 Sound · decibels, 🧪 Acidity · pH — named three scales and
              explained none of them, inside a figure already carrying the
              mirror and both curves. One of the three is told properly at
              the foot of the slide instead, where a sentence has room to
              be a sentence. */}
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,color:pal.ink,marginTop:"0.9rem"}}>{tr(<>
          log<sub style={{fontSize:"0.93rem",color:pal.sageT}}>b</sub>(x) = y
        </>, <>log<sub style={{fontSize:"0.93rem",color:pal.sageT}}>b</sub>(x) = y</>)}</div>
        {/* "multiplications" IS ONE WORD AND THE PANEL IS HALF A PHONE.
            At 1.12rem it is about 128px and this panel gives 103 at 320,
            so the word could not break and painted out through the
            frame's own overflow:hidden. A word is not allowed to be
            hyphenated here, so the line scales until the longest word in
            it fits; it is back at full size by 390. */}
        <div style={{fontSize:"clamp(12.4px,3.6vw,1.12rem)",color:pal.ink2,
          marginTop:"0.3rem",lineHeight:1.45}}>{tr(<>
          Asks back: how many multiplications got me here?
        </>, <>Chiede indietro: quante moltiplicazioni mi hanno portato qui?</>)}</div>
      </motion.div>
    </div>

    <motion.div initial={{opacity:0}} animate={{opacity:1}} transition={{delay:1.1}}
      style={{textAlign:"center",fontSize:"1.2rem",color:pal.ink,marginBottom:"1.1rem"}}>{tr(<>
      One relationship, <strong style={{color:pal.warmT}}>read backwards</strong>. Nobody said that to me for two years.
    </>, <>Una relazione, <strong style={{color:pal.warmT}}>letta al contrario</strong>. Nessuno me l'ha detto per due anni.</>)}</motion.div>

    {/* The mirror, done by hand. One button, one chain, and the count is
        the logarithm: not stated, pressed. */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:1.15}}
      style={{border:`1.5px solid ${pal.bdr}`,borderRadius:16,padding:"1.1rem 1rem 1.2rem",
        marginBottom:"1.1rem",textAlign:"center",
        background:dark?"rgba(255,255,255,0.03)":"rgba(255,255,255,0.45)"}}>
      <div style={{display:"flex",flexWrap:"wrap",justifyContent:"center",alignItems:"baseline",
        gap:"0.3rem 0.55rem",fontFamily:"'Fraunces',serif",fontSize:"clamp(1.2rem,4.6vw,1.6rem)",
        fontWeight:800,color:pal.ink,lineHeight:1.3,minHeight:"2.2em"}}>
        {Array.from({length:reps+1},(_,i)=>(
          <span key={i} style={{display:"inline-flex",alignItems:"baseline",gap:"0.5rem"}}>
            {i>0 && <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
              color:pal.ink2,fontWeight:700}}>&times;2</span>}
            <span style={{color:i===reps&&reps>0?pal.warmT:pal.ink}}>{Math.pow(2,i)}</span>
          </span>
        ))}
      </div>

      <div style={{display:"flex",gap:"0.6rem",justifyContent:"center",flexWrap:"wrap",
        margin:"0.9rem 0 0.8rem"}}>
        <button type="button" onClick={()=>setReps(r=>Math.min(10,r+1))}
          disabled={reps>=10}
          style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
            letterSpacing:"0.04em",borderRadius:999,padding:"0.62rem 1.25rem",minHeight:44,
            cursor:reps>=10?"default":"pointer",color:"#fff",opacity:reps>=10?0.5:1,
            // WHITE ON A FILL IS whiteOn's JOB, NOT TXT's. TXT moves a
            // colour so it can be READ ON the page, which in the dark theme
            // means lifting the warm towards the light, and white on the
            // lifted warm measured 2.96. whiteOn walks the fill the other
            // way, until white clears the bar on it.
            background:whiteOn(pal.warm),border:`1.5px solid ${pal.warm}`}}>{tr(<>
          multiply by 2
        </>, <>moltiplica per 2</>)}</button>
        {reps>0 && (
          <button type="button" onClick={()=>setReps(0)}
            style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
              letterSpacing:"0.04em",borderRadius:999,padding:"0.62rem 1.25rem",minHeight:44,
              cursor:"pointer",color:pal.ink,background:"transparent",
              border:`1.5px solid ${pal.bdr}`}}>{tr(<>
            back to 1
          </>, <>torna a 1</>)}</button>
        )}
      </div>

      <div role="status" aria-live="polite"
        style={{fontSize:"1.12rem",color:pal.ink,lineHeight:1.6,maxWidth:"46ch",
          margin:"0 auto",minHeight:"3.2em"}}>
        {reps===0
          ? <>{tr(<>Press it. Each press doubles what is there, and the chain writes itself.</>, <>Premilo. Ogni pressione raddoppia quello che c'è, e la catena si scrive da sola.</>)}</>
          : <>{tr(<>You pressed it <strong style={{color:pal.warmT}}>{reps}</strong>{" "}</>, <>L'hai premuto <strong style={{color:pal.warmT}}>{reps}</strong>{" "}</>)}
              {reps===1?tr("time", "volta"):tr("times", "volte")}{tr(<> and landed on{" "}
              <strong style={{color:pal.warmT}}>{Math.pow(2,reps)}</strong>. Asked the other
              way round, <strong style={{color:TXT(pal.sage,dark)}}>how many presses got me
              to {Math.pow(2,reps)}</strong>, the answer is the number you already know you
              pressed. That question is the logarithm, and you have just answered one.</>, <> e sei arrivato a <strong style={{color:pal.warmT}}>{Math.pow(2,reps)}</strong>. Chiesto al contrario, <strong style={{color:TXT(pal.sage,dark)}}>quante pressioni mi hanno portato a {Math.pow(2,reps)}</strong>, la risposta è il numero che sai già di aver premuto. Quella domanda è il logaritmo, e ne hai appena risolto uno.</>)}</>}
      </div>
    </motion.div>

    {/* the definition: where both sides agree, stated once and plainly */}
    <motion.div initial={{opacity:0,scale:0.94}} animate={{opacity:1,scale:1}}
      transition={{delay:1.2,type:"spring",stiffness:240}}
      className="kaus-cardx" style={{textAlign:"center",padding:"1.2rem 1.1rem",borderRadius:16,marginBottom:"1.1rem",
        background:dark?`linear-gradient(135deg, ${pal.warm}20 0%, #1a1510 50%, ${pal.sage}20 100%)`:`linear-gradient(135deg, ${pal.warm}14 0%, #fffdf8 50%, ${pal.sage}14 100%)`,
        border:`2px solid ${pal.sand}55`}}>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.75rem,7.2vw,2.3rem)",fontWeight:800,color:pal.ink,letterSpacing:"-0.02em",lineHeight:1.25}}>{tr(<>
        log<sub style={{fontSize:"1.3rem",color:pal.sageT}}>b</sub>(x) = y &nbsp;⟺&nbsp; <span style={{color:pal.warmT}}>b</span><sup style={{fontSize:"1.3rem"}}>y</sup> = x
      </>, <>log<sub style={{fontSize:"1.3rem",color:pal.sageT}}>b</sub>(x) = y  ⟺  <span style={{color:pal.warmT}}>b</span><sup style={{fontSize:"1.3rem"}}>y</sup> = x</>)}</div>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",color:pal.ink2,marginTop:"0.6rem",letterSpacing:"0.02em"}}>{tr(<>
        one fact, written twice
      </>, <>un fatto, scritto due volte</>)}</div>
      {/* The equivalence is false at b = 1 and undefined for b &lt; 0 or
          x ≤ 0, and the condition costs one line, so it goes where the
          equivalence is stated rather than nowhere. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.12rem",color:pal.ink2,
        marginTop:"0.5rem",lineHeight:1.6}}>{tr(<>
        for b &gt; 0 with b ≠ 1, and x &gt; 0. Base 1 is barred because 1 to any power is 1,
        so the question “what power?” would have every answer at once.
      </>, <>per b {">"} 0 con b ≠ 1, e x {">"} 0. La base 1 è esclusa perché 1 elevato a qualunque potenza fa 1, quindi la domanda “quale potenza?” avrebbe tutte le risposte insieme.</>)}</div>
    </motion.div>

    {/* ONE SCALE, TOLD PROPERLY. The figure above used to carry three
        names; this is what one of them is worth when it is actually
        explained. It is also the first place in the chapter where the
        reader can feel why anybody would build a scale this way. */}
    <motion.div initial={{opacity:0}} animate={{opacity:1}} transition={{delay:1.3}}
      style={{marginBottom:"1.1rem"}}>
      <p className="kaus-prose" style={{fontSize:"1.3rem",lineHeight:1.68,color:pal.ink,
        margin:"0 0 0.7rem"}}>{tr(<>
        You have met this idea before without being told. An earthquake is reported as
        magnitude 6, or 7, and those sound like neighbouring numbers, a bad one and a
        slightly worse one. They are not.
      </>, <>Hai già incontrato questa idea senza che te lo dicessero. Un terremoto viene riportato di magnitudo 6, o 7, e sembrano numeri vicini, uno brutto e uno un po' peggio. Non lo sono.</>)}</p>
      <ExBeats dark={dark} accent={pal.sage} beats={[
        {k:tr("What the number actually counts", "Che cosa conta davvero il numero"), read:<>{tr(<>The Richter number is{" "}
          <strong style={{color:pal.sageT}}>how many times you multiplied by ten</strong>, so a 7
          shakes the ground ten times as far as a 6, and a 9 shakes it a thousand times as
          far.</>, <>Il numero Richter è <strong style={{color:pal.sageT}}>quante volte hai moltiplicato per dieci</strong>, quindi un 7 scuote il terreno dieci volte più di un 6, e un 9 lo scuote mille volte di più.</>)}</>},
        {k:tr("So a step is a factor", "Quindi un passo è un fattore"), read:<>{tr(<>Not an amount.</>, <>Non una quantità.</>)}</>},
      ]}/>
      <div style={{height:"0.7rem"}}/>
      <ExBeats dark={dark} accent={pal.sage} beats={[
        {k:tr("Why the scale fits on a bulletin", "Perché la scala sta in un notiziario"), read:<>{tr(<>Real earthquakes range over something like
          a million to one, and <b style={{color:pal.sandT,fontWeight:800}}>no honest bar chart of them is readable</b>: the small ones are invisible and the big one is off the page.</>, <>I terremoti veri vanno da uno a qualcosa come un milione, e <b style={{color:pal.sandT,fontWeight:800}}>nessun grafico a barre in scala è leggibile</b>: i piccoli sono invisibili e quello grande esce dalla pagina.</>)}</>},
        {k:tr("So count the multiplications", "Quindi conta le moltiplicazioni"), read:<>{tr(<>That turns the million into the numbers 0 to
          6.</>, <>Questo trasforma il milione nei numeri da 0 a 6.</>)}</>},
        {k:tr("And every such scale is this one", "E ogni scala così è questa"), read:<>{tr(<>Decibels for sound, pH for acidity: the same
          compression, and the logarithm is the thing that does the counting.</>, <>I decibel per il suono, il pH per l'acidità: la stessa compressione, e il logaritmo è la cosa che fa il conteggio.</>)}</>},
      ]}/>
    </motion.div>

    {/* THE PREVIEW TAGS AND THE CLOSING SLOGAN ARE GONE. Three pills — ➕
        "Why adding two logs multiplies the numbers", 🌱 "e, and where it
        actually comes from", 📏 "Decibels, pH and Richter, read without
        flinching" — followed by "No lectures. You move something first, and
        I tell you what it proved after."
        The first is a table of contents for slides that each introduce
        themselves when they arrive, and the second is the page describing
        its own manner. Simone's standard for this project is that a screen
        earns its length by making one thing understood, not by listing
        things. The reader has just pressed a doubling button and been shown
        that the question "how many presses?" is the logarithm. That is the
        slide. */}
    <Next dark={dark} onClick={next} label={tr("Counting the counting →", "Contare il contare →")}/>
  </>
}

// ── S1: What is a logarithm ───────────────────────────────────────────────────
function Log_S1({next,dark}){
  const pal=P(dark)
  const[phase,setPhase]=useState(0)
  // Set by the count question. Phase 0 advances on a press rather than
  // inside onAnswer, so the explanation stays on screen to be read.
  const[s1Counted,setS1Counted]=useState(false)
  const[base,setBase]=useState(2)
  const[exp,setExp]=useState(3)
  useEffect(()=>{return piPresence("exploring",8000)},[])
  const result=Math.pow(base,exp)

  return <>
    <SlideIntro dark={dark} beats={[
      {mood:"idle",eyebrow:"Coach Pi",
       /* WAS "All a logarithm does is count how many times you multiplied.
          That is the job." which is the PREVIOUS slide's coach line again
          ("how many times did I multiply is the other one, and that is all a
          logarithm asks"). This slide hands over the notation for a count the
          reader has already made by hand, so that is what it says. */
       text:tr("You have already done the counting. All that is missing is the symbol people write it with.", "Hai già fatto il conteggio. Manca solo il simbolo con cui lo si scrive.")},
    ]}/>

    {/* THE DEFINITION OF A LOGARITHM WAS BEHIND THIS SWAP. Written as
        {phase===0} / {phase===1}, pressing the way on unmounted Napier, the
        chain of twos and the counting question, and what it brought in was
        the slide's own definition: log₂(1024) = 10, and "log₂(x) asks how
        many times must I multiply 2 to get x". A reader who would not
        answer the count never read what a logarithm is, on the slide that
        defines it. The two phases append now, so the chain the definition
        is about stays above it. */}
    {/* ── PHASE 0: the hook ─────────────────────────────────────────── */}
    {phase>=0&&(
      <motion.div initial={{opacity:0,y:16}} animate={{opacity:1,y:0}}
        transition={{duration:0.55,ease:[0.25,0.46,0.45,0.94]}}>

        {/* Label */}
        <div style={{marginBottom:"0.8rem"}}>
          <SlideEyebrow dark={dark} color={pal.sage}>{tr(<>The Logarithm</>, <>Il logaritmo</>)}</SlideEyebrow>
        </div>

        {/* The provocative opening: full width, no box */}
        <div style={{marginBottom:"1.4rem"}}>
          {/* "Multiplication" is 338px of Fraunces at a fixed 3rem and the
              column is 311, so the opening line of the chapter ran off the
              side of the phone. The size follows the width now; it is still
              3rem everywhere there is room for it. */}
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(2.05rem, 8.8vw, 3rem)",fontWeight:800,letterSpacing:"-0.015em",
            color:pal.ink,lineHeight:1.14,marginBottom:"0.9rem"}}>{tr(<>
            Multiplication is counting, and logarithms count the counting.
          </>, <>Moltiplicare è contare, e i logaritmi contano il contare.</>)}</div>
          {/* Four uniform lines at one weight and one colour cannot be picked
              up by skimming, so the trade at the heart of the historical case
              is the highlighted fragment, the 350 years is marked as the
              figure that makes it remarkable, and the closing line steps up a
              size because it is the hand-over into the exercise rather than
              another clause of the paragraph. No claim changes. */}
          {/* THE THREAD: one quiet line saying where the reader has just come from.
              Every chapter wears the same shape for it, so it reads as a hand-off
              rather than as the first sentence of the lesson. */}
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.24rem,4vw,1.34rem)",
            fontWeight:500,color:pal.ink,lineHeight:1.6,
            marginTop:"0.75rem",marginBottom:"1rem",
            padding:"0.85rem 1rem",borderRadius:14,
            borderLeft:`5px solid ${pal.sand}`,
            background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>{tr(<>
            You pressed a button and the chain wrote itself; the log asked back how many presses
            that took. <b style={{color:pal.sandT,fontWeight:800}}>On its own that is a toy.</b> Here is what happened when somebody took it seriously.
          </>, <>Hai premuto un pulsante e la catena si è scritta da sola; il logaritmo ha chiesto indietro quante pressioni ci sono volute. <b style={{color:pal.sandT,fontWeight:800}}>Da solo è un giocattolo.</b> Ecco che cosa è successo quando qualcuno l'ha preso sul serio.</>)}</div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
            color:pal.ink,lineHeight:1.9}}>{tr(<>
            In 1614 John Napier published a table that turned{" "}
            <b style={{color:pal.warmT}}>weeks of multiplication into hours of addition</b>.
            Fleets navigated by his numbers. Scientists used his method for{" "}
            <b style={{color:pal.sageT}}>350 years</b>, and only the pocket calculator retired it.
          </>, <>Nel 1614 John Napier pubblicò una tavola che trasformava <b style={{color:pal.warmT}}>settimane di moltiplicazioni in ore di addizioni</b>. Le flotte navigavano con i suoi numeri. Gli scienziati hanno usato il suo metodo per <b style={{color:pal.sageT}}>350 anni</b>, e solo la calcolatrice tascabile l'ha mandato in pensione.</>)}</div>
          {/* THREE PROMISES IN A ROW, AND ONLY ONE OBJECT. The hand-off above
              ends on "here is what happened when somebody took it seriously",
              then Napier arrives, and then this line said the idea underneath
              was almost insulting in how simple it is, and the line after it
              said "here is the bit that got me". The reader was told twice
              more that something good was coming, with nothing in between,
              and "simple" is an adjective they cannot check yet. The one
              hinge that sits directly on the object is the one that stays. */}
        </div>

        {/* The visual question: stark, typographic */}
        <div style={{
          borderLeft:`4px solid ${pal.sage}`,
          paddingLeft:"1.4rem",
          marginBottom:"1.6rem"}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
            color:pal.ink,marginBottom:"0.4rem",fontStyle:"italic"}}>{tr(<>
            Here is the bit that got me.
          </>, <>Ecco la parte che mi ha colpito.</>)}</div>
          {/* The mathematical object of the hook is at hero size, clamped,
              because the chain is long and must not force the page sideways
              on a phone, and 1024, the number the question is about, takes
              the slide's live colour. At 1.6rem under a 3rem sentence the
              prose would be the hero and the object it names would not. */}
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.5rem, 5.8vw, 2.3rem)",
            fontWeight:700,color:pal.ink,lineHeight:1.4,marginBottom:"0.5rem",
            letterSpacing:"-0.015em",overflowWrap:"anywhere"}}>
            2 × 2 × 2 × 2 × 2 × 2 × 2 × 2 × 2 × 2 = <span style={{color:pal.sageT}}>1024</span>
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
            fontWeight:600,color:pal.ink,lineHeight:1.7}}>{tr(<>
            How many 2s is that? Count them by hand, like I did, or use the number
            Napier invented and have it in one step.
          </>, <>Quanti 2 sono? Contali a mano, come ho fatto io, o usa il numero che ha inventato Napier e ce l'hai in un passo.</>)}</div>
        </div>

        <NumQ dark={dark} topic={tr("Count them", "Contali")} accent={pal.sage} flavour="predict"
          coachTip={tr("You are not being asked what 1024 is. You are being asked how many twos it took.", "Non ti si chiede quanto fa 1024. Ti si chiede quanti due ci sono voluti.")}
          q={<>{tr(<>Count the 2s in the chain above.
            <span style={{display:"block",marginTop:"0.45rem",fontWeight:800}}>
              How many are there?
            </span></>, <>Conta i 2 nella catena qui sopra.<span style={{display:"block",marginTop:"0.45rem",fontWeight:800}}>Quanti sono?</span></>)}</>}
          answer={10}
          hint={tr("Count them in pairs if it is easier: four 2s make 16, eight 2s make 256, and there are a couple left after that.", "Contali a coppie se è più facile: quattro 2 fanno 16, otto 2 fanno 256, e dopo ne restano un paio.")}
          takeaway={<>{tr(<>That count is the logarithm. Nothing was computed that you did not already do with your eyes.</>, <>Quel conteggio è il logaritmo. Non è stato calcolato niente che tu non abbia già fatto con gli occhi.</>)}</>}
          explanation={<>
            <ExFormula dark={dark} accent={pal.sage} formula="log₂(1024) = 10"
              caption={<>{tr(<>Read it as the question you just answered: how many 2s multiply up to 1024.</>, <>Leggilo come la domanda a cui hai appena risposto: quanti 2 moltiplicati danno 1024.</>)}</>}/>
            <ExNote dark={dark} accent={pal.sage} label={tr("What you just did", "Che cosa hai appena fatto")}>{tr(<>
              Counting them by hand works at ten. It stops working at a thousand, and it never
              worked at all for the numbers Napier was dealing with, which is why the count got a
              name and a notation of its own.
            </>, <>Contarli a mano funziona fino a dieci. Smette di funzionare a mille, e non ha mai funzionato per i numeri con cui aveva a che fare Napier, ed è per questo che il conteggio ha avuto un nome e una notazione tutti suoi.</>)}</ExNote>
          </>}
          onAnswer={v=>{if(v)setS1Counted(true)}}/>
        {/* Phase 0 advances on a press, not on the answer: advancing inside
            onAnswer unmounted this whole subtree in the same commit and took
            the explanation the reader had just earned with it. */}
        {/* AND IT HAS TO SAY WHAT IT OPENS. With no label this renders the
            chapter's way-on badge reading "Continue →": the same button, in
            the same place, as the control that LEAVES the slide, so a reader
            who presses it expecting the next screen gets the rest of this
            one. The label names the block below it, which is the name the
            count was given. ux/lastdoor.py finds this class: a <Next> whose
            onClick is not the deck's `next`. */}
        {s1Counted&&phase<1&&<Next dark={dark} onClick={()=>setPhase(1)}
          label={tr("The name that count was given →", "Il nome che è stato dato a quel conteggio →")}/>}
      </motion.div>
    )}

    {/* ── PHASE 1: the answer ───────────────────────────────────────── */}
    {phase>=1&&(
      <motion.div initial={{opacity:0,y:16}} animate={{opacity:1,y:0}}
        transition={{duration:0.5,ease:[0.25,0.46,0.45,0.94]}}>

        <div style={{marginBottom:"0.8rem"}}>
          {/* This said "The Logarithm", which is the slide's own eyebrow said
              a second time a screen further down. A label that repeats the
              label above it is not a label. */}
          <SlideEyebrow dark={dark} color={pal.sage}>{tr(<>The name it was given</>, <>Il nome che gli è stato dato</>)}</SlideEyebrow>
        </div>

        {/* The answer: big, clean, satisfying */}
        <div style={{display:"flex",alignItems:"baseline",gap:"1rem",
          marginBottom:"0.7rem",flexWrap:"wrap"}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",
            color:pal.ink2,fontWeight:400}}>{tr(<>log₂(1024) =</>, <>log₂(1024) =</>)}</div>
          <motion.div
            initial={{scale:0.5,opacity:0}} animate={{scale:1,opacity:1}}
            transition={{type:"spring",stiffness:260,damping:18,delay:0.1}}
            style={{fontFamily:"'Fraunces',serif",fontSize:"5rem",
              color:pal.sageT,fontWeight:700,lineHeight:1}}>
            10
          </motion.div>
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
          color:pal.ink,lineHeight:1.85,marginBottom:"1.6rem"}}>{tr(<>
          Ten multiplications, and you never did one of them, because{" "}
          <strong style={{color:pal.ink}}>log₂(x) asks: how many times must I multiply 2 to get x?</strong>
          <br/>
          It is the inverse of the exponent. 2<sup>10</sup> = 1024 and log₂(1024) = 10
          are the same fact, read in opposite directions.
        </>, <>Dieci moltiplicazioni, e non ne hai fatta nessuna, perché <strong style={{color:pal.ink}}>log₂(x) chiede: quante volte devo moltiplicare 2 per ottenere x?</strong><br/>È l'inverso dell'esponente. 2<sup>10</sup> = 1024 e log₂(1024) = 10 sono lo stesso fatto, letto in direzioni opposte.</>)}</div>

        {/* The playground: clean, purposeful */}
        <div style={{borderTop:`1px solid ${pal.bdr}`,paddingTop:"1.2rem",marginBottom:"1rem"}}>
          {/* The pill says in two words what a sentence of stage directions
              would spend a line on; the pulsing thumbs point at the controls,
              and the two cards below do the showing. */}
          <div style={{marginBottom:"0.9rem"}}>
            <DoPill dark={dark} col={pal.sage}>{tr(<>Move both</>, <>Muovili entrambi</>)}</DoPill>
          </div>
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",
            gap:"0.8rem",marginBottom:"1rem"}}>
            {[{label:tr("base", "base"),val:base,set:setBase,min:2,max:10,col:pal.warm},
              {label:tr("exponent", "esponente"),val:exp,set:setExp,min:0,max:8,col:pal.sage}
            ].map(({label,val,set,min,max,col})=>(
              <div key={label} style={{background:dark?`${col}12`:`${col}08`,
                border:`1.5px solid ${col}33`,borderRadius:12,padding:"0.7rem 0.85rem"}}>
                <div style={{display:"flex",alignItems:"baseline",justifyContent:"space-between",
                  marginBottom:"0.5rem"}}>
                  <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",
                    color:pal.ink2,fontWeight:700,textTransform:"uppercase",letterSpacing:"0.06em"}}>
                    {label}
                  </span>
                  <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",
                    color:TXT(col, dark),fontWeight:700,lineHeight:1}}>
                    {val}
                  </span>
                </div>
                <RangeSlider value={val} min={min} max={max} step={1} onChange={set} color={col} dark={dark} pulse
                  ariaLabel={label} valueText={`${label}: ${val}`}/>
              </div>
            ))}
          </div>

          <motion.div key={`${base}-${exp}`}
            initial={{opacity:0,y:4}} animate={{opacity:1,y:0}}
            style={{display:"grid",gridTemplateColumns:"1fr 36px 1fr",
              gap:"0.5rem",alignItems:"stretch"}}>
            {[
              // The log card prints log₂ with a real subscript rather than a
              // flat "log2(64)": the base is the thing this card is about,
              // and every other logarithm in the module is written that way.
              {label:tr("Exponential", "Esponenziale"),node:<>{base}<sup>{exp}</sup> = {result}</>,
               sub:tr(`"${base} to the power ${exp}"`, `"${base} alla potenza ${exp}"`),col:pal.warm},
              null,
              {label:tr("Logarithm", "Logaritmo"),node:<>{tr(<>log<sub style={{fontSize:"0.72em"}}>{base}</sub>({result}) = {exp}</>, <>log<sub style={{fontSize:"0.72em"}}>{base}</sub>({result}) = {exp}</>)}</>,
               sub:tr(`"power of ${base} that gives ${result}"`, `"la potenza di ${base} che dà ${result}"`),col:pal.sage},
            ].map((item,i)=>item===null
              ? <div key={i} style={{display:"flex",flexDirection:"column",
                  alignItems:"center",justifyContent:"center",gap:"0.15rem"}}>
                  <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",color:pal.ink2}}>⇄</div>
                  {/* This is the claim that joins the two cards, so it cannot
                      sit below the caption floor. */}
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
                    color:pal.ink2,textAlign:"center",lineHeight:1.4}}>{tr(<>same<br/>fact</>, <>stesso<br/>fatto</>)}</div>
                </div>
              : <div key={i} style={{padding:"0.85rem 0.9rem",borderRadius:12,minWidth:0,
                  background:dark?`${item.col}14`:`${item.col}08`,
                  border:`2px solid ${item.col}55`,textAlign:"center"}}>
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
                    color:TXT(item.col, dark),fontWeight:700,marginBottom:"0.4rem",
                    textTransform:"uppercase",letterSpacing:"0.08em"}}>{item.label}</div>
                  {/* A grid track of `1fr` will not shrink below its
                      content's min-content width, so at base 10 and exponent
                      8 the nine-digit result pushes the whole three-column
                      row wider than the slide and puts the page into
                      horizontal scroll on a phone. minWidth:0 lets the track
                      give way, and the long results step down a size so they
                      wrap instead of breaking mid-number. */}
                  <div style={{fontFamily:"'Fraunces',serif",
                    fontSize:String(result).length>5?"1.06rem":"1.3rem",
                    color:TXT(item.col, dark),fontWeight:700,marginBottom:"0.3rem",
                    lineHeight:1.25,overflowWrap:"anywhere"}}>
                    {item.node}
                  </div>
                  <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.12rem",
                    color:pal.ink2,lineHeight:1.45}}>{item.sub}</div>
                </div>
            )}
          </motion.div>

          {/* Two sliders and a pill saying to move them need a line saying
              what moving them settles. */}

          {/* Live insight */}
          <motion.div key={exp}
            initial={{opacity:0}} animate={{opacity:1}} transition={{delay:0.1}}
            style={{marginTop:"0.8rem",fontFamily:"'Fraunces',serif",
              fontSize:"1.2rem",color:pal.ink2,lineHeight:1.75,
              borderLeft:`3px solid ${pal.sage}`,paddingLeft:"0.9rem"}}>
            {exp===0
              ? <>{tr(<>Anything to the power 0 is 1. So the log of 1 is 0, in any base but 1.</>, <>Qualunque cosa elevata a 0 fa 1. Quindi il logaritmo di 1 è 0, in qualunque base tranne 1.</>)}</>
              : exp===1
              ? <>{tr(<>{base}¹ = {base}. The log of the base itself is always 1, because you multiply just once.</>, <>{base}¹ = {base}. Il logaritmo della base stessa è sempre 1, perché moltiplichi una volta sola.</>)}</>
              : <>{tr(<>Right side equals the exponent on the left: <strong style={{color:pal.sageT}}>{exp}</strong>. Every time. Counting multiplications is all it ever does.</>, <>Il lato destro è uguale all'esponente a sinistra: <strong style={{color:pal.sageT}}>{exp}</strong>. Ogni volta. Contare moltiplicazioni è tutto quello che fa.</>)}</>}
          </motion.div>
        </div>
      </motion.div>
    )}

    {/* The slide closed on a question asking the reader to read one log
        without the sliders, which is the reading the whole slide had just
        taught. The reading ends when the reading is finished; Practice is
        where it is tested. */}
    {phase>=1&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      {/* One paragraph carrying three beats leaves the beat that matters, the
          shrinking, as a clause in the middle at body weight. The two pairs
          are shown as the shrinking rather than described as it, and what the
          shrinking IS is named instead of promising a later slide. */}
      <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
        fontFamily:"'Fraunces',serif",
        background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.11)",
        border:`1.5px solid ${pal.sage}`,fontSize:"1.2rem",color:pal.ink,lineHeight:1.85}}>
        {tr(<><b style={{color:pal.sageT}}>log₂(64) = 6 because 2⁶ = 64.</b> One fact, two directions.
        </>, <><b style={{color:pal.sageT}}>log₂(64) = 6 perché 2⁶ = 64.</b> Un fatto, due direzioni.</>)}<div style={{display:"flex",flexWrap:"wrap",gap:"0.5rem",margin:"0.6rem 0 0.55rem"}}>
          {[["64","6"],["1024","10"]].map(([big,small])=>(
            <span key={big} style={{display:"inline-flex",alignItems:"baseline",gap:"0.45rem",
              padding:"0.35rem 0.85rem",borderRadius:12,
              border:`1.5px solid ${pal.sand}`,background:dark?`${pal.sand}1a`:`${pal.sand}10`,
              fontFamily:"'DM Mono',monospace",fontWeight:800}}>
              <span style={{fontSize:"1.5rem",color:pal.ink}}>{big}</span>
              <span style={{fontSize:"1.12rem",color:pal.ink2}}>→</span>
              <span style={{fontSize:"1.5rem",color:pal.sandT}}>{small}</span>
            </span>
          ))}
        </div>{tr(<>
        A logarithm hands back the <b style={{color:pal.sandT}}>count</b>, and a count is always
        tiny beside the size it counts.
      </>, <>Un logaritmo restituisce il <b style={{color:pal.sandT}}>conteggio</b>, e un conteggio è sempre minuscolo accanto alla grandezza che conta.</>)}</div>
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label={tr("logb(bˣ) = x · log and exponent undo each other", "logb(bˣ) = x · logaritmo ed esponente si disfano a vicenda")}/>
      <Next dark={dark} onClick={next} label={tr("Three laws, or one used twice →", "Tre proprietà, o una usata due volte →")}/>
    </motion.div>}
  </>
}

function Log_S2({next,dark}){
  const pal=P(dark)
  const[tab,setTab]=useState("prod")
  const[everMerged,setEverMerged]=useState(false)

  // Product: two independent tiles; dragging B onto the running bar grows it.
  // NOT 3 and 3. The one thing this playground has to show is two
  // DIFFERENT chains merging, and it opened with both bars reading 2³ = 8.
  const[pA,setPA]=useState(3), [pB,setPB]=useState(2), [pMerged,setPMerged]=useState(false)
  // Quotient: B gets dragged in and "eats" pB ticks off the end of A's bar.
  const[qA,setQA]=useState(7), [qB,setQB]=useState(3), [qMerged,setQMerged]=useState(false)
  useEffect(()=>{if(qB>=qA)setQB(Math.max(1,qA-1))},[qA])
  // Power: a bar of length wx gets stacked wm times.
  const[wx,setWx]=useState(2), [wm,setWm]=useState(3), [wMerged,setWMerged]=useState(false)
  const[wMult,setWMult]=useState(1)

  const[ans,setAns]=useState(null)
  const ok=ans
  useEffect(()=>{return piPresence("exploring",7000)},[])

  // Guards the power-rule "re-stack" interval so it can never outlive the
  // component (or a reset/re-trigger) and leak a running timer.
  const wIntervalRef=useRef(null)
  useEffect(()=>()=>{if(wIntervalRef.current)clearInterval(wIntervalRef.current)},[])

  function triggerProd(){setPMerged(true);setEverMerged(true);playSound("discover")}
  function triggerQuot(){setQMerged(true);setEverMerged(true);playSound("discover")}
  function triggerPow(){
    if(wIntervalRef.current)clearInterval(wIntervalRef.current)
    setWMerged(true);setEverMerged(true);playSound("discover")
    let m=1
    wIntervalRef.current=setInterval(()=>{
      m++;setWMult(m)
      if(m>=wm){clearInterval(wIntervalRef.current);wIntervalRef.current=null}
    },170)
  }
  function resetProd(){setPMerged(false)}
  function resetQuot(){setQMerged(false)}
  function resetPow(){
    if(wIntervalRef.current){clearInterval(wIntervalRef.current);wIntervalRef.current=null}
    setWMerged(false);setWMult(1)
  }

  const tabs=[{key:"prod",label:tr("Product", "Prodotto"),col:pal.warm},{key:"quot",label:tr("Quotient", "Quoziente"),col:pal.sage},{key:"pow",label:tr("Power", "Potenza"),col:pal.sand}]


  // Pi watched this question in silence before. A miss now brings a real
  // hand on the first attempt, because a second blind guess teaches nothing.
  const pi = useCoachCompanion({ dark, wrongThreshold: 1 })

  return <>
    <CoachTakeover {...pi.takeoverProps}/>
    <SlideIntro dark={dark} beats={[
      { mood:"thinking", eyebrow:"Coach Pi",
        text:tr("There are not three log laws. There is one, used twice, and seeing that is the difference between remembering them and never needing to.", "Non ci sono tre proprietà dei logaritmi. Ce n'è una, usata due volte, e vederlo è la differenza tra ricordarle e non averne mai bisogno.") },
    ]}/>
    {/* A route: one beat at a time, the way on says where it goes, and
        nothing the reader has not reached yet sits below them. */}
    <Path stack dark={dark} col={pal.warm} beats={[
      {node:<>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={pal.sage}>{tr(<>The Three Log Laws</>, <>Le tre proprietà dei logaritmi</>)}</SlideEyebrow>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,marginBottom:"0.4rem"}}>{tr(<>
        Three laws. One idea underneath all of them:
      </>, <>Tre proprietà. Un'idea sotto a tutte:</>)}</div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.98rem,8.3vw,2.76rem)",fontWeight:800,letterSpacing:"-0.015em",
        color:pal.warmT,lineHeight:1.18,marginBottom:"0.6rem"}}>{tr(<>
        logs are exponents in disguise.
      </>, <>i logaritmi sono esponenti travestiti.</>)}</div>
      {/* The teaching sentence stays and the stage directions are a pill: the
          payoff panel under each merge already puts the two sides side by
          side. The algebra that used to close this paragraph now sits under
          the bars instead: in front of them it announced the very thing the
          merge exists to show. */}
      {/* THE THREAD: one quiet line saying where the reader has just come from.
          Every chapter wears the same shape for it, so it reads as a hand-off
          rather than as the first sentence of the lesson. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.24rem,4vw,1.34rem)",
        fontWeight:500,color:pal.ink,lineHeight:1.6,
        marginTop:"0.75rem",marginBottom:"1rem",
        padding:"0.85rem 1rem",borderRadius:14,
        borderLeft:`5px solid ${pal.sand}`,
        background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>{tr(<>
        Counting the 2s in 1024 by hand is fine once. What Napier was selling is what that count lets you do: <b style={{color:pal.sandT,fontWeight:800}}>a multiplication becomes an addition</b>. Seen that way the three laws below are
        not three facts to learn. They are that one observation, turned round three times.
      </>, <>Contare a mano i 2 in 1024 va bene una volta. Quello che vendeva Napier è quello che quel conteggio ti permette di fare: <b style={{color:pal.sandT,fontWeight:800}}>una moltiplicazione diventa un'addizione</b>. Viste così, le tre proprietà qui sotto non sono tre fatti da imparare. Sono quell'unica osservazione, girata tre volte.</>)}</div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
        color:pal.ink,lineHeight:1.8,marginBottom:"0.7rem"}}>{tr(<>
        Each block is one 2 in a chain of multiplications, and blocks are the thing a log counts.
      </>, <>Ogni blocco è un 2 in una catena di moltiplicazioni, e i blocchi sono la cosa che un logaritmo conta.</>)}</div>
      <div style={{marginBottom:"0.9rem"}}>
        <DoPill dark={dark} col={pal.warm} icon="⇠">{tr(<>Drag to merge</>, <>Trascina per unire</>)}</DoPill>
      </div>
    </motion.div>

    <div style={{display:"flex",gap:"0.5rem",marginBottom:"0.8rem"}}>
      {tabs.map(({key,label,col})=>(
        <motion.button key={key} whileTap={{scale:0.97}}
          onClick={()=>setTab(key)}
          style={{flex:1,padding:"0.65rem 0.5rem",borderRadius:12,cursor:"pointer",
            border:`2px solid ${tab===key?col:pal.bdr}`,
            background:tab===key?dark?`${col}28`:`${col}12`:"transparent",
            fontFamily:"'Fraunces',serif",fontSize:"1.12rem",fontWeight:tab===key?700:400,
            color:TXT(tab===key?col:pal.ink2, dark),transition:"all 0.2s"}}>
          {label}
        </motion.button>
      ))}
    </div>

    {tab==="prod"&&(
      <motion.div key="prod" initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
        style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",border:`2px solid ${pal.warm}44`}}>
        <div style={{background:dark?"rgba(200,80,20,0.13)":"rgba(200,80,20,0.11)",padding:"0.6rem 1.1rem",
          fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700,color:pal.warmT,
          textTransform:"uppercase",letterSpacing:"0.06em"}}>{tr(<>Product rule</>, <>Proprietà del prodotto</>)}</div>
        <div className="kaus-cardx" style={{padding:"1.1rem 1.2rem"}}>
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"0.8rem",marginBottom:"1.1rem",
            opacity:pMerged?0.4:1,pointerEvents:pMerged?"none":"auto",transition:"opacity 0.2s"}}>
            {[{label:"a",val:pA,set:setPA,min:2,max:5,col:pal.warm},{label:"b",val:pB,set:setPB,min:2,max:4,col:pal.sage}].map(o=>(
              <div key={o.label}>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",color:TXT(o.col, dark),fontWeight:700,marginBottom:"0.3rem"}}>{tr(<>exponent {o.label} = {o.val}</>, <>esponente {o.label} = {o.val}</>)}</div>
                <RangeSlider value={o.val} min={o.min} max={o.max} step={1} onChange={o.set} color={o.col} dark={dark}
                  ariaLabel={o.label} valueText={`${o.label} = ${o.val}`}/>
              </div>
            ))}
          </div>
          <div style={{display:"flex",alignItems:"center",gap:"0.9rem",justifyContent:"center",flexWrap:"wrap",minHeight:110}}>
            <div style={{textAlign:"center"}}>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:700,
                color:TXT(pMerged?pal.sandT:pal.warmT, dark),marginBottom:"0.35rem"}}>
                2<sup>{pMerged?pA+pB:pA}</sup> = {Math.pow(2,pMerged?pA+pB:pA)}
              </div>
              <TickBar n={pMerged?pA+pB:pA} color={pMerged?pal.sand:pal.warm} dark={dark}/>
            </div>
            {!pMerged&&<>
              <div style={{fontSize:"1.7rem",color:pal.ink2,fontFamily:"'Fraunces',serif"}}>×</div>
              <div style={{textAlign:"center"}}>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:700,color:pal.sageT,marginBottom:"0.35rem"}}>2<sup>{pB}</sup> = {Math.pow(2,pB)}</div>
                <TickBar n={pB} color={pal.sage} dark={dark}/>
                <div style={{marginTop:"0.55rem"}}><DragToCombine label={`2${sup(pB)}`} say={tr(`2 to the power ${pB}`, `2 alla potenza ${pB}`)} color={pal.sage} onTrigger={triggerProd}/></div>
              </div>
            </>}
          </div>
          {pMerged&&(
            <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.5}}
              style={{marginTop:"1rem",padding:"0.85rem 1rem",borderRadius:12,textAlign:"center",
                background:dark?"rgba(168,137,62,0.12)":"rgba(168,137,62,0.11)",border:`1.5px solid ${pal.sand}55`}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",color:pal.sandT,fontWeight:700,lineHeight:1.7}}>
                log₂({Math.pow(2,pA)}) + log₂({Math.pow(2,pB)}) = log₂({Math.pow(2,pA)}×{Math.pow(2,pB)}) = log₂({Math.pow(2,pA+pB)}) = {pA}+{pB} = {pA+pB}
              </div>
              <div style={{marginTop:"0.5rem",fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.65}}>{tr(<>
                The bar grew by {pB} blocks. The logs grew by {pB}. One merge, told from both sides.
              </>, <>La barra è cresciuta di {pB} blocchi. I logaritmi sono cresciuti di {pB}. Un'unione, raccontata da entrambe le parti.</>)}</div>
              <motion.button whileHover={{scale:1.03}} whileTap={{scale:0.96}} onClick={resetProd}
                style={{marginTop:"0.6rem",background:"none",border:`1.5px solid ${pal.sand}`,borderRadius:9,
                  padding:"0.4rem 1rem",color:pal.sandT,fontWeight:700,cursor:"pointer",fontFamily:"'DM Mono',monospace",fontSize:"1.03rem"}}>{tr(<>
                ↺ Try new numbers
              </>, <>↺ Prova numeri nuovi</>)}</motion.button>
            </motion.div>
          )}
        </div>
      </motion.div>
    )}

    {tab==="quot"&&(
      <motion.div key="quot" initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
        style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",border:`2px solid ${pal.sage}44`}}>
        <div style={{background:dark?"rgba(45,90,78,0.16)":"rgba(45,90,78,0.11)",padding:"0.6rem 1.1rem",
          fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700,color:pal.sageT,
          textTransform:"uppercase",letterSpacing:"0.06em"}}>{tr(<>Quotient rule</>, <>Proprietà del quoziente</>)}</div>
        <div className="kaus-cardx" style={{padding:"1.1rem 1.2rem"}}>
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"0.8rem",marginBottom:"1.1rem",
            opacity:qMerged?0.4:1,pointerEvents:qMerged?"none":"auto",transition:"opacity 0.2s"}}>
            {[{label:"a",val:qA,set:setQA,min:4,max:8,col:pal.warm},{label:"b",val:qB,set:setQB,min:1,max:qA-1,col:pal.sage}].map(o=>(
              <div key={o.label}>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",color:TXT(o.col, dark),fontWeight:700,marginBottom:"0.3rem"}}>{tr(<>exponent {o.label} = {o.val}</>, <>esponente {o.label} = {o.val}</>)}</div>
                <RangeSlider value={o.val} min={o.min} max={o.max} step={1} onChange={o.set} color={o.col} dark={dark}
                  ariaLabel={o.label} valueText={`${o.label} = ${o.val}`}/>
              </div>
            ))}
          </div>
          <div style={{display:"flex",alignItems:"center",gap:"0.9rem",justifyContent:"center",flexWrap:"wrap",minHeight:110}}>
            <div style={{textAlign:"center"}}>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:700,
                color:TXT(qMerged?pal.sandT:pal.warmT, dark),marginBottom:"0.35rem"}}>
                2<sup>{qMerged?qA-qB:qA}</sup> = {Math.pow(2,qMerged?qA-qB:qA)}
              </div>
              <TickBar n={qMerged?qA-qB:qA} color={qMerged?pal.sand:pal.warm} dark={dark}/>
            </div>
            {!qMerged&&<>
              <div style={{fontSize:"1.7rem",color:pal.ink2,fontFamily:"'Fraunces',serif"}}>÷</div>
              <div style={{textAlign:"center"}}>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:700,color:pal.sageT,marginBottom:"0.35rem"}}>2<sup>{qB}</sup> = {Math.pow(2,qB)}</div>
                <TickBar n={qB} color={pal.sage} dark={dark}/>
                <div style={{marginTop:"0.55rem"}}><DragToCombine label={`÷2${sup(qB)}`} say={tr(`divide by 2 to the power ${qB}`, `dividi per 2 alla potenza ${qB}`)} color={pal.sage} onTrigger={triggerQuot}/></div>
              </div>
            </>}
          </div>
          {qMerged&&(
            <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.5}}
              style={{marginTop:"1rem",padding:"0.85rem 1rem",borderRadius:12,textAlign:"center",
                background:dark?"rgba(168,137,62,0.12)":"rgba(168,137,62,0.11)",border:`1.5px solid ${pal.sand}55`}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",color:pal.sandT,fontWeight:700,lineHeight:1.7}}>
                log₂({Math.pow(2,qA)}) − log₂({Math.pow(2,qB)}) = log₂({Math.pow(2,qA)}/{Math.pow(2,qB)}) = log₂({Math.pow(2,qA-qB)}) = {qA}−{qB} = {qA-qB}
              </div>
              <div style={{marginTop:"0.5rem",fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.65}}>
                {tr(<>{qB} blocks fell off the end of the bar, and the logs shrank by {qB}. Same event, two accounts.
              </>, <>{qB} blocchi sono caduti dalla fine della barra, e i logaritmi si sono ridotti di {qB}. Stesso evento, due resoconti.</>)}</div>
              <motion.button whileHover={{scale:1.03}} whileTap={{scale:0.96}} onClick={resetQuot}
                style={{marginTop:"0.6rem",background:"none",border:`1.5px solid ${pal.sand}`,borderRadius:9,
                  padding:"0.4rem 1rem",color:pal.sandT,fontWeight:700,cursor:"pointer",fontFamily:"'DM Mono',monospace",fontSize:"1.03rem"}}>{tr(<>
                ↺ Try new numbers
              </>, <>↺ Prova numeri nuovi</>)}</motion.button>
            </motion.div>
          )}
        </div>
      </motion.div>
    )}

    {tab==="pow"&&(
      <motion.div key="pow" initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
        style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",border:`2px solid ${pal.sand}44`}}>
        <div style={{background:dark?"rgba(168,137,62,0.16)":"rgba(168,137,62,0.11)",padding:"0.6rem 1.1rem",
          fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700,color:pal.sandT,
          textTransform:"uppercase",letterSpacing:"0.06em"}}>{tr(<>Power rule</>, <>Proprietà della potenza</>)}</div>
        <div className="kaus-cardx" style={{padding:"1.1rem 1.2rem"}}>
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"0.8rem",marginBottom:"1.1rem",
            opacity:wMerged?0.4:1,pointerEvents:wMerged?"none":"auto",transition:"opacity 0.2s"}}>
            {[{label:"x",val:wx,set:setWx,min:1,max:3,col:pal.warm},{label:"n",val:wm,set:setWm,min:2,max:4,col:pal.sand}].map(o=>(
              <div key={o.label}>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",color:TXT(o.col, dark),fontWeight:700,marginBottom:"0.3rem"}}>{o.label} = {o.val}</div>
                <RangeSlider value={o.val} min={o.min} max={o.max} step={1} onChange={o.set} color={o.col} dark={dark}
                  ariaLabel={o.label} valueText={`${o.label} = ${o.val}`}/>
              </div>
            ))}
          </div>
          <div style={{display:"flex",alignItems:"center",gap:"0.9rem",justifyContent:"center",flexWrap:"wrap",minHeight:110}}>
            <div style={{textAlign:"center"}}>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:700,
                color:TXT(wMerged?pal.sandT:pal.warmT, dark),marginBottom:"0.35rem"}}>
                2<sup>{wMerged?wx*wMult:wx}</sup> = {Math.pow(2,wMerged?wx*wMult:wx)}
              </div>
              <TickBar n={wMerged?wx*wMult:wx} color={pal.warm} dark={dark}/>
            </div>
            {!wMerged&&<>
              <div style={{fontSize:"1.4rem",color:pal.ink2,fontFamily:"'Fraunces',serif"}}>{tr(<>raised to the</>, <>elevato alla</>)}</div>
              <div style={{textAlign:"center"}}>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:700,color:pal.sandT,marginBottom:"0.35rem"}}>{wm}</div>
                <DragToCombine label={`^${wm}`} say={tr(`raise it to the power ${wm}`, `elevalo alla potenza ${wm}`)} color={pal.sand} onTrigger={triggerPow}/>
              </div>
            </>}
          </div>
          {wMerged&&(
            <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:wm*0.17+0.2}}
              style={{marginTop:"1rem",padding:"0.85rem 1rem",borderRadius:12,textAlign:"center",
                background:dark?"rgba(200,80,20,0.1)":"rgba(200,80,20,0.11)",border:`1.5px solid ${pal.warm}55`}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",color:pal.warmT,fontWeight:700,lineHeight:1.7}}>{tr(<>
                log₂(2<sup>{wx}</sup>) = {wx}, so log₂((2<sup>{wx}</sup>)<sup>{wm}</sup>) = {wx}·{wm} = {wx*wm}</>, <>log₂(2<sup>{wx}</sup>) = {wx}, quindi log₂((2<sup>{wx}</sup>)<sup>{wm}</sup>) = {wx}·{wm} = {wx*wm}</>)}
              </div>
              <div style={{marginTop:"0.5rem",fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.65}}>{tr(<>
                The bar stacked {wm} copies of itself, and the log scaled by {wm}. Same factor, both sides.
              </>, <>La barra ha impilato {wm} copie di se stessa, e il logaritmo si è moltiplicato per {wm}. Stesso fattore, da entrambe le parti.</>)}</div>
              <motion.button whileHover={{scale:1.03}} whileTap={{scale:0.96}} onClick={resetPow}
                style={{marginTop:"0.6rem",background:"none",border:`1.5px solid ${pal.warm}`,borderRadius:9,
                  padding:"0.4rem 1rem",color:pal.warmT,fontWeight:700,cursor:"pointer",fontFamily:"'DM Mono',monospace",fontSize:"1.03rem"}}>{tr(<>
                ↺ Try new numbers
              </>, <>↺ Prova numeri nuovi</>)}</motion.button>
            </motion.div>
          )}
        </div>
      </motion.div>
    )}

    {/* One note covers all three merge playgrounds at once. */}

    {/* The proof goes after the bars, never in front of them, and it is not
        gated: an untapped reader still reads the whole argument, they just
        read it once the thing it describes is on screen. It is written in the
        letters the sliders use, where a and b are the two exponents and the
        base is 2: stated as a = bᵐ and c = bⁿ it made b the base four lines
        under a slider calling b an exponent. */}
    <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
      color:pal.ink,lineHeight:1.8,marginBottom:"0.9rem"}}>{tr(<>
      And the algebra tells it the same way: the two bars are 2ᵃ and 2ᵇ, so
      2ᵃ · 2ᵇ = 2ᵃ⁺ᵇ and log₂ of that product is a + b. Merging two chains is
      adding two counts.
    </>, <>E l'algebra lo racconta allo stesso modo: le due barre sono 2ᵃ e 2ᵇ, quindi 2ᵃ · 2ᵇ = 2ᵃ⁺ᵇ e il log₂ di quel prodotto è a + b. Unire due catene è sommare due conteggi.</>)}</div>

      </>},
      {cue:tr("The one fact all three laws hang from", "L'unico fatto da cui pendono tutte e tre le proprietà"), node:<>
    {/* ── The spine this whole module hangs from ──────────────────────────────
        The three laws are not three things to remember: quotient and power
        both fall out of the product rule in one line apiece, and the product
        rule itself is the single reason logarithms were invented at all. Both
        derivations below are checkable on screen and nothing new is asserted:
        log(a/b) = log(a·b⁻¹) = log a + log(b⁻¹), and log(b⁻¹) = −log b
        because log b + log(b⁻¹) = log 1 = 0. The power rule is the product
        rule used n times on n identical copies. */}
    <div style={{borderRadius:16,overflow:"hidden",margin:"0.95rem 0",
      border:`2px solid ${pal.warm}`,
      boxShadow:dark?`0 8px 30px ${pal.warm}22`:`0 6px 22px ${pal.warm}18`}}>
      <div className="kaus-cardx" style={{padding:"0.85rem 1.1rem",background:dark?`${pal.warm}16`:`${pal.warm}0b`}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
          letterSpacing:"0.12em",textTransform:"uppercase",color:pal.warmT,marginBottom:"0.4rem"}}>{tr(<>
          There are not three laws
        </>, <>Non ci sono tre proprietà</>)}</div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",fontWeight:800,
          color:pal.ink,lineHeight:1.3}}>{tr(<>
          There is one, and the other two are it, used twice.
        </>, <>Ce n'è una, e le altre due sono lei, usata due volte.</>)}</div>
      </div>
      <div className="kaus-cardx" style={{padding:"0.9rem 1.1rem",background:dark?"rgba(0,0,0,0.16)":"rgba(255,255,255,0.96)"}}>
        <div style={{textAlign:"center",padding:"0.9rem",borderRadius:12,marginBottom:"0.85rem",
          background:dark?`${pal.warm}14`:`${pal.warm}09`,border:`1.5px solid ${pal.warm}`}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"2rem",fontWeight:800,
            color:pal.ink,lineHeight:1.3,letterSpacing:"-0.02em"}}>{tr(<>
            log(<span style={{color:pal.warmT}}>a</span>·<span style={{color:pal.sageT}}>b</span>) =
            log <span style={{color:pal.warmT}}>a</span> + log <span style={{color:pal.sageT}}>b</span></>, <>log(<span style={{color:pal.warmT}}>a</span>·<span style={{color:pal.sageT}}>b</span>) = log <span style={{color:pal.warmT}}>a</span> + log <span style={{color:pal.sageT}}>b</span></>)}
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink2,marginTop:"0.3rem"}}>{tr(<>
            multiplication goes in, addition comes out
          </>, <>entra una moltiplicazione, esce un'addizione</>)}</div>
        </div>
        <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(230px, 100%), 1fr))",gap:"0.5rem",
          marginBottom:"0.85rem"}}>
          {[
            {col:pal.sage,h:tr("the quotient rule is it, once", "la proprietà del quoziente è lei, una volta"),
             steps:[tr("log(a/b) = log(a · b⁻¹)", "log(a/b) = log(a · b⁻¹)"),tr("= log a + log(b⁻¹)", "= log a + log(b⁻¹)"),tr("and log(b⁻¹) = −log b", "e log(b⁻¹) = −log b"),tr("so log(a/b) = log a − log b", "quindi log(a/b) = log a − log b")],
             why:<>{tr(<>That middle claim is not a new rule either: <b style={{color:pal.sageT}}>log b + log(b⁻¹) = log 1 = 0</b>, so the two must be opposites.</>, <>Nemmeno quell'affermazione nel mezzo è una regola nuova: <b style={{color:pal.sageT}}>log b + log(b⁻¹) = log 1 = 0</b>, quindi i due devono essere opposti.</>)}</>},
            {col:pal.sand,h:tr("the power rule is it, n times", "la proprietà della potenza è lei, n volte"),
             steps:[tr("log(aⁿ) = log(a · a · … · a)", "log(aⁿ) = log(a · a · … · a)"),tr("= log a + log a + … + log a", "= log a + log a + … + log a"),tr("n copies of the same thing", "n copie della stessa cosa"),tr("so log(aⁿ) = n · log a", "quindi log(aⁿ) = n · log a")],
             // The reason and the small print are two different thoughts, and
             // run together they measured fourteen lines at twenty-eight
             // characters inside this card. The small print keeps its own
             // name, because a reader who skips it has still read the rule.
             why:<>
               <div>{tr(<>Which is why the exponent comes down{" "}
                 <b style={{color:pal.sandT}}>as a multiplier</b>: repeated addition is
                 multiplication, and that is all that happened.</>, <>Ed è per questo che l'esponente scende <b style={{color:pal.sandT}}>come moltiplicatore</b>: un'addizione ripetuta è una moltiplicazione, ed è tutto quello che è successo.</>)}</div>
               {/* FOUR LINES OF RIGOUR CAME OUT OF HERE. They explained that
                   counting copies only covers positive integers, and then
                   repaired the other three cases in one sentence each,
                   including irrational exponents by squeezing between
                   fractions, which is chapter 7. The honesty is worth
                   keeping and the repair work is not: it is four cases
                   nobody asked about on a card already carrying a
                   derivation. */}
               <div style={{marginTop:"0.5rem",paddingTop:"0.45rem",
                 borderTop:`1px solid ${pal.sand}44`}}>{tr(<>
                 Counting copies only covers a whole number of them. The rule holds for every
                 exponent there is, and the other cases are all built back out of this one.
               </>, <>Contare copie copre solo un numero intero di copie. La proprietà vale per ogni esponente che esista, e gli altri casi sono tutti ricostruiti a partire da questo.</>)}</div>
             </>},
          ].map(({col,h,steps,why})=>(
            // "the quotient rule is it, once" is the claim each card exists
            // to make, so it is not an 0.88rem uppercase eyebrow, and the
            // argument under it (`why`) sits at the module's 1.15rem floor
            // for prose that carries the mathematics. The derivation lines go
            // up with them so the card still reads top-heavy to light rather
            // than flat.
            <div key={h} style={{borderRadius:12,padding:"0.8rem 0.95rem",
              border:`2px solid ${col}`,background:dark?`${col}12`:`${col}08`}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:800,
                letterSpacing:"0.05em",textTransform:"uppercase",color:TXT(col, dark),marginBottom:"0.45rem"}}>{h}</div>
              {steps.map((st,i)=>(
                <div key={st} style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",
                  fontWeight:i===steps.length-1?800:600,
                  color:TXT(i===steps.length-1?col:pal.ink, dark),lineHeight:1.65}}>{st}</div>
              ))}
              <div style={{marginTop:"0.5rem",paddingTop:"0.45rem",borderTop:`1px solid ${col}44`,
                fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink2,lineHeight:1.6}}>{why}</div>
            </div>
          ))}
        </div>
        <ExBeats dark={dark} accent={pal.warm} beats={[
          {k:tr("One to hold, two to rebuild", "Una da tenere, due da ricostruire"), read:<>{tr(<>There is one thing to hold on to and two things
            you can rebuild in ten seconds if you ever doubt a sign. And that one thing is not a
            convenience: it is{" "}
            <b style={{color:pal.warmT}}>the reason logarithms exist at all</b>.</>, <>C'è una cosa da tenere stretta e due che puoi ricostruire in dieci secondi se mai hai un dubbio su un segno. E quell'unica cosa non è una comodità: è <b style={{color:pal.warmT}}>il motivo per cui i logaritmi esistono</b>.</>)}</>},
          /* AND THE MISSING SUBSCRIPT, WHICH A CAREFUL READER HAS SPOTTED.
             One slide ago every logarithm on screen was base 2, and there is
             not a single base written on this card. A reader notices that and
             has nowhere to put it: either the base stopped mattering or
             somebody got careless. It is the first, and saying so is the
             whole point of the slide. The world's own inconsistency about a
             bare log is worth the extra sentence, because it is a real trap
             and nobody warns about it. _TEACHING_STANDARD rule 13. */
          {k:tr("Nobody wrote a base on any of them", "Nessuno ha scritto una base su nessuna di loro"), read:<>{tr(<>You may have noticed: one
            slide ago everything was base 2, and there is not a subscript anywhere on this
            card. That is not carelessness, it is the result.{" "}
            <b style={{color:pal.warmT}}>Not one of the three laws ever asks what the base
            is</b>, so writing one down would be claiming something the argument never used.
            Out in the world a bare log does carry a base, mind, and not the same one
            everywhere: on a calculator and in engineering it means 10, in mathematics and in
            very nearly every programming language it means e, and in computer science it is
            often 2. So a bare log in a law means <i>any base you like</i>, and a bare log in
            front of a number is worth one second of checking whose convention you are
            reading.</>, <>Forse l'hai notato: una slide fa era tutto in base 2, e su questa scheda non c'è un indice da nessuna parte. Non è distrazione, è il risultato. <b style={{color:pal.warmT}}>Nessuna delle tre proprietà chiede mai qual è la base</b>, quindi scriverne una vorrebbe dire affermare qualcosa che il ragionamento non ha mai usato. Nel mondo un log nudo ha comunque una base, attenzione, e non la stessa dappertutto: su una calcolatrice e in ingegneria vuol dire 10, in matematica e in quasi tutti i linguaggi di programmazione vuol dire e, e in informatica spesso è 2. Quindi un log nudo in una proprietà vuol dire <i>la base che preferisci</i>, e un log nudo davanti a un numero vale un secondo di controllo su quale convenzione stai leggendo.</>)}</>},
          {k:tr("The condition none of them writes down", "La condizione che nessuna di loro scrive"), read:<>{tr(<>Every quantity inside a log has to
            be positive, because no power of a positive base ever lands on zero or below.</>, <>Ogni quantità dentro un logaritmo deve essere positiva, perché nessuna potenza di una base positiva arriva mai a zero o sotto.</>)}</>},
          {k:tr("Which is why you check back", "Ed è per questo che si ricontrolla"), read:<>{tr(<>log(a/b) = log a − log b can look as though it
            solves an equation that has no solution, so checking the answers against the original
            is not optional.</>, <>log(a/b) = log a − log b può sembrare risolvere un'equazione che non ha soluzione, quindi controllare le risposte sull'originale non è facoltativo.</>)}</>},
        ]}/>
      </div>
    </div>

      </>},
      {cue:tr("What that fact actually bought", "Che cosa ha comprato davvero quel fatto"), node:<>
    {/* What the master fact actually bought, and still buys. Without the
        trade shown on screen, the product rule reads as a formula rather than
        as a discovery. */}
    <div style={{borderRadius:16,overflow:"hidden",marginBottom:"0.95rem",
      border:`2px solid ${pal.sage}`,
      boxShadow:dark?`0 8px 30px ${pal.sage}22`:`0 6px 22px ${pal.sage}18`}}>
      <div className="kaus-cardx" style={{padding:"0.85rem 1.1rem",background:dark?`${pal.sage}16`:`${pal.sage}0b`}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
          letterSpacing:"0.12em",textTransform:"uppercase",color:pal.sageT,marginBottom:"0.4rem"}}>{tr(<>
          The trade Napier made
        </>, <>Lo scambio che fece Napier</>)}</div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",fontWeight:800,
          color:pal.ink,lineHeight:1.32}}>{tr(<>
          Multiplying is hard. Adding is easy. So stop multiplying.
        </>, <>Moltiplicare è difficile. Sommare è facile. Quindi smetti di moltiplicare.</>)}</div>
      </div>
      <div className="kaus-cardx" style={{padding:"0.9rem 1.1rem",background:dark?"rgba(0,0,0,0.16)":"rgba(255,255,255,0.96)"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.75,
          marginBottom:"0.8rem"}}>{tr(<>
          To multiply two awkward numbers by hand, you never touch them. You take the logs, you
          <b style={{color:pal.sageT}}> add</b>, and you come back.
        </>, <>Per moltiplicare a mano due numeri scomodi, non li tocchi mai. Prendi i logaritmi,<b style={{color:pal.sageT}}> sommi</b>, e torni indietro.</>)}</div>
        <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(150px, 100%), 1fr))",gap:"0.5rem",
          marginBottom:"0.8rem"}}>
          {[
            {n:"①",col:pal.warm,t:tr("look up", "cerca"),b:tr("log of each number", "il logaritmo di ogni numero")},
            {n:"②",col:pal.sage,t:tr("add", "somma"),b:tr("two numbers, by hand, in seconds", "due numeri, a mano, in pochi secondi")},
            {n:"③",col:pal.sand,t:tr("look back", "cerca all'indietro"),b:tr("the number whose log is that sum", "il numero il cui logaritmo è quella somma")},
          ].map(({n,col,t,b})=>(
            <div key={n} style={{borderRadius:12,padding:"0.72rem 0.9rem",
              border:`2px solid ${col}`,background:dark?`${col}12`:`${col}08`}}>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:800,
                color:TXT(col, dark),marginBottom:"0.15rem"}}>{n} {t}</div>
              {/* The body floor is 1.15rem, and this line is what each
                  numbered step actually means. */}
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.55}}>{b}</div>
            </div>
          ))}
        </div>
        {/* One paragraph carrying four beats at one weight hides all four.
            The slide rule keeps its sentence, the three later slides this
            trade pays for become three chips, and the closing claim is its
            own line instead of a trailing clause. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.7,
          paddingTop:"0.6rem",borderTop:`1px solid ${pal.bdr}`}}>{tr(<>
          That is what a slide rule is: two log scales sliding past each other, so that sliding one
          distance onto another <em>adds</em> the lengths and therefore multiplies the numbers.
        </>, <>È questo un regolo calcolatore: due scale logaritmiche che scorrono una accanto all'altra, così far scorrere una distanza su un'altra <em>somma</em> le lunghezze e quindi moltiplica i numeri.</>)}</div>
        <div style={{display:"flex",flexWrap:"wrap",gap:"0.45rem",marginTop:"0.65rem"}}>
          {[
            {c:pal.sage, t:<>{tr(<>a log scale turns <b style={{color:pal.sageT}}>ratios into differences</b></>, <>una scala logaritmica trasforma <b style={{color:pal.sageT}}>i rapporti in differenze</b></>)}</>},
            {c:pal.warm, t:<>{tr(<>change of base turns one base into another by <b style={{color:pal.warmT}}>a single division</b></>, <>il cambio di base trasforma una base in un'altra con <b style={{color:pal.warmT}}>una sola divisione</b></>)}</>},
            {c:pal.sand, t:<>{tr(<>fitting an exponential model turns <b style={{color:pal.sandT}}>a curve into a straight line</b></>, <>adattare un modello esponenziale trasforma <b style={{color:pal.sandT}}>una curva in una retta</b></>)}</>},
          ].map(({c,t},i)=>(
            <span key={i} style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
              lineHeight:1.5,padding:"0.42rem 0.85rem",borderRadius:999,
              border:`1.5px solid ${c}`,background:dark?`${c}14`:`${c}09`}}>{t}</span>
          ))}
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,color:pal.ink,
          lineHeight:1.6,marginTop:"0.65rem"}}>{tr(<>
          Every one of them is this same trade, in disguise.
        </>, <>Ognuna di queste è questo stesso scambio, travestito.</>)}</div>
      </div>
    </div>
      </>},
    ]}/>

    {!everMerged
      ? <div style={{padding:"0.8rem 1rem",borderRadius:12,background:dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.02)",
          border:`1px solid ${pal.bdr}`,fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink2,textAlign:"center"}}>{tr(<>
          Merge one bar up there and this unlocks.
        </>, <>Unisci una barra lassù e questo si sblocca.</>)}</div>
      /* The expression leads and the question names the move being tested,
         rather than a bare instruction with the expression at body weight. */
      : <MCQ dark={dark}
          topic={tr("Adding two logs", "Sommare due logaritmi")}
          accent={pal.warm}
          flavour="trap"
          // One pointer, with no sentences of recap in front of it.
          coachTip={tr("What does a plus between two logs let you do to the numbers inside?", "Che cosa ti permette di fare ai numeri dentro un più tra due logaritmi?")}
          q={<>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"2rem",fontWeight:800,
              color:pal.warmT,lineHeight:1.25,marginBottom:"0.45rem"}}>{tr(<>log₂(1024) − log₂(8) + log₂(2)</>, <>log₂(1024) − log₂(8) + log₂(2)</>)}</div>
            <div style={{fontSize:"1.2rem",fontWeight:700,color:pal.ink,lineHeight:1.5}}>{tr(<>
              Fold all three into <b style={{color:pal.warmT}}>one logarithm</b>, then evaluate it.
            </>, <>Riunisci tutti e tre in <b style={{color:pal.warmT}}>un solo logaritmo</b>, poi calcolalo.</>)}</div>
          </>}
          options={["log₂(256) = 8","log₂(1018) = 9.99","log₂(256) = 7","log₂(64) = 6"]}
      wrongNotes={[
        null,
        tr("The numbers inside were added and subtracted directly. A difference of logs divides the arguments and a sum multiplies them, so the three fold into log₂(1024 × 2 ÷ 8).", "I numeri dentro sono stati sommati e sottratti direttamente. Una differenza di logaritmi divide gli argomenti e una somma li moltiplica, quindi i tre si riuniscono in log₂(1024 × 2 ÷ 8)."),
        tr("256 is right, so the folding worked. The count is the one that is off: 2⁷ is 128 and 2⁸ is 256.", "256 è giusto, quindi il raggruppamento ha funzionato. È il conteggio a essere sbagliato: 2⁷ è 128 e 2⁸ è 256."),
        tr("The last term was taken away instead of added. log₂(2) is one more doubling, so 128 goes up to 256 rather than down to 64.", "L'ultimo termine è stato tolto invece che aggiunto. log₂(2) è un raddoppio in più, quindi 128 sale a 256 invece di scendere a 64."),
      ]}
          correct={0}
          explanation={<>
            <ExFormula dark={dark} accent={pal.warm} formula={tr("log₂(1024) − log₂(8) + log₂(2) = log₂(1024 ÷ 8 × 2) = log₂(256)", "log₂(1024) − log₂(8) + log₂(2) = log₂(1024 ÷ 8 × 2) = log₂(256)")}
              caption={<>{tr(<>A plus outside becomes a multiply inside and a minus outside becomes a divide inside, so the three fold into one: 1024 ÷ 8 = 128, times 2 is <strong>256</strong>. Then count the doublings: <strong>2⁸ = 256</strong>.</>, <>Un più fuori diventa una moltiplicazione dentro e un meno fuori diventa una divisione dentro, quindi i tre si riuniscono in uno: 1024 ÷ 8 = 128, per 2 fa <strong>256</strong>. Poi conta i raddoppi: <strong>2⁸ = 256</strong>.</>)}</>}/>
            <ExNote dark={dark} accent={pal.sand} label={tr("The trap", "La trappola")}>
              {tr(<><strong>log₂(1018)</strong> does the arithmetic outside the logs instead of inside them,
              1024 − 8 + 2 rather than 1024 ÷ 8 × 2. Adding and subtracting live outside; inside,
              they are always multiply and divide.
            </>, <><strong>log₂(1018)</strong> fa l'aritmetica fuori dai logaritmi invece che dentro, 1024 − 8 + 2 invece di 1024 ÷ 8 × 2. Somme e sottrazioni vivono fuori; dentro, sono sempre moltiplicazioni e divisioni.</>)}</ExNote>
          </>}
          takeaway={<>{tr(<>Adding logs multiplies their arguments, and there is no rule at all for log(a + b). Every log law converts between one level of operation and the next, which is exactly why the whole subject works.</>, <>Sommare logaritmi moltiplica i loro argomenti, e per log(a + b) non c'è proprio nessuna regola. Ogni proprietà dei logaritmi converte tra un livello di operazione e il successivo, ed è esattamente per questo che tutta la materia funziona.</>)}</>}
          hint={tr("Two logs, same base, plus sign between them. That is the exact shape one of the three laws was built for. Fold first. Count doublings only once the folding is done.", "Due logaritmi, stessa base, un più tra loro. È esattamente la forma per cui è stata costruita una delle tre proprietà. Prima raggruppa. Conta i raddoppi solo quando il raggruppamento è fatto.")}
          onAnswer={v=>{if(v){pi.clearWrong();setAns(true)}else{pi.bumpWrong(tr("Adding two logs multiplies what is inside them. So first work out 32 × 4, then ask what power of 2 that is.", "Sommare due logaritmi moltiplica quello che c'è dentro. Quindi prima calcola 32 × 4, poi chiediti che potenza di 2 è."))}}}
        />}
    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"0.8rem 1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.11)",
        border:`1.5px solid ${pal.sage}`,fontSize:"1.3rem",color:pal.ink,lineHeight:1.8}}>
        {tr(<><b style={{color:pal.sageT}}>log₂(32) + log₂(4) = log₂(128) = 7.</b> You never multiplied
        128 by anything, and you never had to: the addition did it. That is Napier’s whole method
        in one line, and it is the fact the rest of this module keeps cashing in.
      </>, <><b style={{color:pal.sageT}}>log₂(32) + log₂(4) = log₂(128) = 7.</b> Non hai mai moltiplicato 128 per niente, e non ne hai mai avuto bisogno: l'ha fatto l'addizione. È tutto il metodo di Napier in una riga, ed è il fatto che il resto di questo modulo continua a incassare.</>)}</div>
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label={tr("log(ab)=log a+log b is THE law · quotient and power fall out of it · multiplication → addition", "log(ab)=log a+log b è LA proprietà · quoziente e potenza ne seguono · moltiplicazione → addizione")}/>
      <Next dark={dark} onClick={next} label={tr("The one base nobody chose →", "L'unica base che nessuno ha scelto →")}/>
    </motion.div>}
  </>
}

// ── S3: The number e ──────────────────────────────────────────────────────────
function Log_S3({next,dark}){
  const figRef = useRef(null), figK = useFigK(figRef)
  const pal=P(dark)
  const[n,setN]=useState(10)
  const[ans,setAns]=useState(null)
  // A SET, NOT ONE INDEX. These cards were an exclusive accordion, so
  // opening the next one unmounted the one just read. Rule: nothing on
  // the page disappears once it has been shown.
  const[step,setStep]=useState(()=>new Set([0]))
  const toggleStep=k=>setStep(p=>{const n=new Set(p); n.has(k)?n.delete(k):n.add(k); return n})
  const ok=ans
  useEffect(()=>{return piPresence("exploring",7000)},[])
  const approx=Math.pow(1+1/n,n)


  // Pi watched this question in silence before. A miss now brings a real
  // hand on the first attempt, because a second blind guess teaches nothing.
  const pi = useCoachCompanion({ dark, wrongThreshold: 1 })

  return <>
    <CoachTakeover {...pi.takeoverProps}/>
    <SlideIntro dark={dark} beats={[
      {mood:"thinking",eyebrow:"Coach Pi",
       // Word for word the sentence the body arrives at two blocks later.
       // Said first by the coach, the body was left restating it.
       text:tr("Every base up to here was a choice. This one is not, and the reason is worth more than the number.", "Ogni base fin qui era una scelta. Questa no, e il motivo vale più del numero.")},
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={pal.sand}>{tr(<>The number </>, <>Il numero </>)}<Sym>e</Sym></SlideEyebrow>
      {/* One line joins this slide to the base-2 counting behind it, naming
          what changes: the base stops being a free choice. It used to credit
          the reader with choosing those bases on a playground, and there is
          no such playground and no such choice: every base so far has been 2,
          set by the page. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.98rem,8.3vw,2.76rem)",fontWeight:800,letterSpacing:"-0.015em",
        color:pal.warmT,lineHeight:1.15,marginBottom:"0.6rem"}}>{tr(<>
        One base was never ours to pick.
      </>, <>Una base non è mai stata nostra da scegliere.</>)}</div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
        lineHeight:1.7,marginBottom:"0.9rem"}}>{tr(<>
        Every log you have counted so far sat in base 2, and only because doublings are the
        easiest thing in the world to count. It could have been 3, or 10, or 97: not one of
        the three laws ever cared which.
      </>, <>Ogni logaritmo che hai contato finora stava in base 2, e solo perché i raddoppi sono la cosa più facile del mondo da contare. Poteva essere 3, o 10, o 97: a nessuna delle tre proprietà è mai importato quale.</>)}</div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
        color:pal.ink,lineHeight:1.85,marginBottom:"0.9rem"}}>{tr(<>
        Most numbers are quantities. <strong style={{color:pal.sandT}}>e is defined by a
        behaviour</strong> instead: it is the one base that grows at exactly its own size,
        and that is a fact about growth, not a convention. Three steps and you will see it.
      </>, <>La maggior parte dei numeri sono quantità. <strong style={{color:pal.sandT}}>e invece è definito da un comportamento</strong>: è l'unica base che cresce esattamente quanto la propria grandezza, e questo è un fatto sulla crescita, non una convenzione. Tre passi e lo vedrai.</>)}</div>
    </motion.div>

    {/* Three steps */}
    <div style={{display:"flex",flexDirection:"column",gap:"0.55rem",marginBottom:"0.9rem"}}>
      {[
        {
          n:0,
          col:pal.warm,
          icon:"①",
          title:tr("What ‘rate of growth’ actually means", "Che cosa vuol dire davvero ‘tasso di crescita’"),
          // That bacteria, populations and radioactive atoms all change this
          // way is the opening premise of the growth-and-decay slide, spelled
          // out there in three lines, so it is said once, there.
          body:<>{tr(<>
            €100 at 5% gains €5. The same account holding €1,000 gains €50, and the rate never
            changed. The <strong style={{color:pal.warmT}}>rate is proportional to the current
            size</strong>, so the gain accelerates while the percentage sits still.
            <br/><br/>
            So: is there a base whose exponential does that <em>exactly</em>, with no constant
            hanging off it?
          </>, <>100 € al 5% guadagnano 5 €. Lo stesso conto con 1.000 € guadagna 50 €, e il tasso non è mai cambiato. Il <strong style={{color:pal.warmT}}>tasso è proporzionale alla grandezza attuale</strong>, quindi il guadagno accelera mentre la percentuale sta ferma.<br/><br/>Quindi: c'è una base il cui esponenziale fa <em>esattamente</em> questo, senza nessuna costante attaccata?</>)}</>
        },
        {
          n:1,
          col:pal.sage,
          icon:"②",
          title:tr("What is actually special about e", "Che cosa ha davvero di speciale e"),
          // Listing "at x=0 / x=1 / x=2, value = rate" would say in flat text
          // exactly what the annotated eˣ plot below draws dot by dot, twice
          // on one slide. The plot keeps that job. This card carries what the
          // plot cannot show: EVERY exponential is proportional to its own
          // rate, the constant of proportionality is ln(b), and e is simply
          // the base that makes that constant 1, which turns "e is special"
          // from an assertion into a value that can be read off.
          body:<>
            {/* THE PLOT IT PROMISED IS NOT THERE AND NEVER WAS, in this
                shape. It said "the plot further down marks three of those
                points and lays the tangent across each one, so you can read
                the rise over the run yourself". The plot is on the NEXT
                slide, not further down this one; it carries FOUR dots, not
                three, and its own description says so; and there is no
                tangent anywhere in it, because what it draws is the mirror
                in y = x between e to the x and the log. The claim is left
                standing on the derivation that follows it here, which is
                what pays for it. */}{tr(<>
            For <strong style={{color:pal.sageT}}>f(x) = eˣ</strong>, the rate of growth
            at any point equals the value at that point.
            <br/><br/>
            Here is the part that makes e inevitable, and it falls straight out of the
            exponent law from the laws slide. <strong style={{color:pal.sageT}}>bˣ⁺ʰ = bˣ·bʰ</strong>,
            so moving a step h along changes the height by bˣ(bʰ − 1): whatever x is, the increase
            is the <em>same multiple</em> of the height you were already at. That is what “grows in
            proportion to itself” means, and it is now proved rather than asserted. The multiplier
            (bʰ − 1)/h settles down as the step h shrinks, and what it settles on is the
            constant of proportionality. It has a name:{" "}
            <strong style={{color:pal.sageT}}>ln(b)</strong>, which is not a new kind of object:
            ln is the logarithm in base e, so ln(b) means log<sub>e</sub>(b). The base is so
            common that people stopped writing it, which is the only reason it looks different.
            For b = 2 the quotient runs 1, 0.83,
            0.72, 0.70 as h goes 1, 0.5, 0.1, 0.01, closing on 0.693. Every exponential differs only in
            that number, and e is the base that makes it exactly 1:
            </>, <>Per <strong style={{color:pal.sageT}}>f(x) = eˣ</strong>, il tasso di crescita in ogni punto è uguale al valore in quel punto.<br/><br/>Ecco la parte che rende e inevitabile, e viene dritta dalla proprietà degli esponenti della slide sulle proprietà. <strong style={{color:pal.sageT}}>bˣ⁺ʰ = bˣ·bʰ</strong>, quindi spostarsi di un passo h cambia l'altezza di bˣ(bʰ − 1): qualunque sia x, l'aumento è lo <em>stesso multiplo</em> dell'altezza a cui eri già. È questo che vuol dire “cresce in proporzione a se stesso”, e ora è dimostrato invece che affermato. Il moltiplicatore (bʰ − 1)/h si assesta man mano che il passo h si riduce, e quello su cui si assesta è la costante di proporzionalità. Ha un nome: <strong style={{color:pal.sageT}}>ln(b)</strong>, che non è un nuovo tipo di oggetto: ln è il logaritmo in base e, quindi ln(b) vuol dire log<sub>e</sub>(b). La base è così comune che si è smesso di scriverla, ed è l'unico motivo per cui sembra diverso. Per b = 2 il quoziente fa 1, 0,83, 0,72, 0,70 quando h vale 1, 0,5, 0,1, 0,01, avvicinandosi a 0,693. Ogni esponenziale differisce solo in quel numero, ed e è la base che lo rende esattamente 1:</>)}<div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(112px, 100%),1fr))",
              gap:"0.45rem",margin:"0.75rem 0 0.7rem"}}>
              {[{sym:"2ˣ",m:"0.69 × value",n:tr("lags behind itself", "resta indietro rispetto a se stesso"),c:pal.warm},
                {sym:"eˣ",m:"1.00 × value",n:tr("exactly itself", "esattamente se stesso"),c:pal.sage},
                {sym:"3ˣ",m:"1.10 × value",n:tr("outruns itself", "supera se stesso"),c:pal.sand}].map(({sym,m,n,c})=>(
                <div key={sym} style={{borderRadius:12,padding:"0.6rem 0.65rem",textAlign:"center",
                  border:`2px solid ${c}`,background:dark?`${c}1c`:`${c}0e`}}>
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.4rem",fontWeight:800,
                    color:TXT(c, dark),lineHeight:1.1}}>{sym}</div>
                  {/* "rate = 0.69 × value" IS the fact that makes e
                      inevitable, so it sits at the module's 1.15rem prose
                      floor. */}
                  <div style={{fontSize:"1.2rem",fontWeight:700,color:pal.ink,lineHeight:1.35,
                    marginTop:"0.25rem"}}>{tr(<>rate = {m}</>, <>tasso = {m}</>)}</div>
                  <div style={{fontSize:"1.12rem",color:pal.ink2,lineHeight:1.4}}>{n}</div>
                </div>
              ))}
            </div>{tr(<>
            So e is not the base that happens to behave nicely. It is the base that makes
            that constant exactly <strong style={{color:pal.sageT}}>1</strong>, and ln(e) = 1
            is the same statement written as a logarithm.
          </>, <>Quindi e non è la base che per caso si comporta bene. È la base che rende quella costante esattamente <strong style={{color:pal.sageT}}>1</strong>, e ln(e) = 1 è la stessa affermazione scritta come logaritmo.</>)}</>
        },
        {
          n:2,
          col:pal.sand,
          icon:"③",
          title:tr("Why this makes it the natural base", "Perché questo la rende la base naturale"),
          // That e is irrational, like π, and like π emerges from geometry is
          // already said by the slide's closing card and by the ExNote in the
          // answer below, so this card does not say it a third time. It
          // carries instead the thing nothing else on the slide says: why the
          // word natural is a claim about the world rather than a compliment
          // about notation.
          body:<ExBeats dark={dark} accent={pal.sand} beats={[
            {k:tr("Nobody put it there", "Nessuno l'ha messa lì"), read:<>{tr(<>Not into compound interest, or radioactive decay, or
              a cooling cup of coffee. It arrives on its own, every time a quantity changes{" "}
              <strong style={{color:pal.sandT}}>continuously rather than in steps</strong>,
              because a continuous version of <i>grow by a fixed fraction</i> has nowhere else to
              land.</>, <>Né nell'interesse composto, né nel decadimento radioattivo, né in una tazza di caffè che si raffredda. Arriva da sola, ogni volta che una quantità cambia <strong style={{color:pal.sandT}}>in modo continuo invece che a scatti</strong>, perché una versione continua di <i>cresci di una frazione fissa</i> non ha nessun altro posto dove andare.</>)}</>},
            {k:tr("Which is why ln is called natural", "Ed è per questo che ln si chiama naturale"), read:<>{tr(<>It is not a tidier notation for log: it
              is the logarithm whose base the world keeps choosing without being asked.</>, <>Non è una notazione più ordinata per log: è il logaritmo la cui base il mondo continua a scegliere senza che nessuno glielo chieda.</>)}</>},
          ]}/>
        }
      ].map(({n:sn,col,icon,title,body},i)=>(
        <motion.div key={sn}
          initial={{opacity:0,x:-10}} animate={{opacity:1,x:0}}
          transition={{delay:0.15+i*0.08}}
          style={{borderRadius:12,overflow:"hidden",
            boxShadow:step.has(sn)?(dark?`0 4px 20px ${col}44`:`0 4px 16px ${col}33`):"none",
            transition:"box-shadow 0.3s"}}>
          <button onClick={()=>toggleStep(sn)}
            style={{width:"100%",textAlign:"left",background:"none",border:"none",cursor:"pointer",
              padding:0}}>
            <div style={{
              background:step.has(sn)
                ?dark?`linear-gradient(135deg,${col}33,${col}18)`:whiteOn(col)
                :dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.02)",
              borderTop: `2px solid ${step.has(sn)?col:pal.bdr}`, borderRight: `2px solid ${step.has(sn)?col:pal.bdr}`, borderLeft: `2px solid ${step.has(sn)?col:pal.bdr}`,
              borderBottom:step.has(sn)?"none":"",
              borderRadius:step.has(sn)?"13px 13px 0 0":13,
              padding:"0.8rem 1rem",
              display:"flex",alignItems:"center",gap:"0.8rem",
              transition:"all 0.2s"}}>
              {/* The open card's numeral is white against a header whose
                  background IS `col`. Testing `col` against the darker T
                  variants is false on every card, since `col` here is always
                  pal.warm, pal.sage or pal.sand, and the numeral then comes
                  out in `col` itself and is invisible in light mode, which is
                  also the mode in which the ① ② ③ are the only thing saying
                  which of the three steps is being read. */}
              <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",
                color:TXT(step.has(sn)?"#fff":col, dark),
                fontWeight:700,flexShrink:0,opacity:step.has(sn)?0.9:1}}>{icon}</span>
              <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
                color:TXT(step.has(sn)?"#fff":pal.ink, dark),
                fontWeight:700,lineHeight:1.3}}>{title}</span>
            </div>
          </button>
          {step.has(sn)&&(
            <motion.div initial={{opacity:0,y:-4}} animate={{opacity:1,y:0}}
              className="kaus-cardx" style={{padding:"1rem 1.2rem",
                background:dark?`${col}0e`:`${col}08`,
                borderRight: `2px solid ${col}`, borderBottom: `2px solid ${col}`, borderLeft: `2px solid ${col}`,borderTop:"none",
                borderRadius:"0 0 13px 13px",
                fontFamily:"'Fraunces',serif",
                color:pal.ink}}>
              {/* 1.08rem at line-height 2 is below the module's own 1.15rem
                  floor for slide prose, and this is the only place in the
                  module where the mathematics is carried by prose alone. */}
              <div style={{fontSize:"1.2rem",lineHeight:1.8}}>{body}</div>
            </motion.div>
          )}
        </motion.div>
      ))}
    </div>

    {/* Playground: watch (1+1/n)^n converge to e as n grows */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}
      style={{borderRadius:12,overflow:"hidden",marginBottom:"0.9rem",
        border:`2px solid ${pal.sand}44`}}>
      <div style={{background:dark?"rgba(168,137,62,0.15)":"rgba(168,137,62,0.11)",
        padding:"0.7rem 1.1rem",fontFamily:"'Fraunces',serif",fontSize:"1.12rem",
        color:pal.sandT,fontWeight:700}}>{tr(<>
        Watch e get born out of a limit
      </>, <>Guarda e nascere da un limite</>)}</div>
      <div style={{padding:"0.7rem 1.1rem 0",background:dark?"rgba(0,0,0,0.12)":"#fff"}}>
        <DoPill dark={dark} col={pal.sand}>{tr(<>Push n up</>, <>Aumenta n</>)}</DoPill>
      </div>
      <div className="kaus-cardx" style={{padding:"0.9rem 1.1rem",background:dark?"rgba(0,0,0,0.12)":"#fff"}}>
        <div style={{display:"flex",alignItems:"center",gap:"0.9rem",marginBottom:"0.9rem"}}>
          <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
            color:pal.sandT,fontWeight:700,flexShrink:0}}>n =</span>
          <div style={{flex:1}}>
            <RangeSlider value={n} min={1} max={2000} step={1} onChange={setN} color={pal.sand} dark={dark} pulse
              ariaLabel={tr("n, the number of steps", "n, il numero di passi")} valueText={`n = ${n}`}/>
          </div>
          <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
            color:"#fff",fontWeight:700,minWidth:76,textAlign:"center",
            background:pal.sandF,borderRadius:9,padding:"0.25rem 0.6rem",flexShrink:0}}>{n}</span>
        </div>
        {/* The expression is hero-sized with the value live inside it, and
            the distance to e is its own number, shrinking as the slider
            moves. A limit printed at 1.15rem under a promise that the gap
            will close leaves the gap itself off screen, with nothing to
            watch. */}
        <div style={{textAlign:"center"}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.6rem,7.4vw,2.3rem)",fontWeight:800,
            color:pal.ink,lineHeight:1.25,letterSpacing:"-0.02em"}}>
            (1 + 1/{n})<sup style={{fontSize:"1.3rem"}}>{n}</sup> ={" "}
            <motion.span key={approx.toFixed(4)} initial={{scale:1.18}} animate={{scale:1}}
              transition={{type:"spring",stiffness:420,damping:17}}
              style={{display:"inline-block",color:pal.sandT}}>{approx.toFixed(6)}</motion.span>
          </div>
          <div style={{display:"inline-flex",alignItems:"baseline",gap:"0.55rem",marginTop:"0.5rem",
            padding:"0.3rem 0.9rem",borderRadius:12,
            background:dark?`${pal.sage}20`:`${pal.sage}10`,border:`1.5px solid ${pal.sage}`}}>
            {tr(<><span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",color:pal.ink2}}>gap to e</span>
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.4rem",fontWeight:800,color:pal.sageT}}>
              {(Math.E-approx).toFixed(6)}
            </span></>, <><span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",color:pal.ink2}}>distanza da e</span><span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.4rem",fontWeight:800,color:pal.sageT}}>{(Math.E-approx).toFixed(6).replace(".", ",")}</span></>)}
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink2,marginTop:"0.45rem"}}>{tr(<>
            e ≈ 2.718282. The gap keeps narrowing forever and never reaches zero.
          </>, <>e ≈ 2,718282. La distanza continua a restringersi per sempre e non arriva mai a zero.</>)}</div>
        </div>
        {/* What the convergence playground changes, shows and proves. */}
      </div>
    </motion.div>

    {/* The graph of eˣ: static, clean */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.4}}
      style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",
        boxShadow:dark?"0 4px 24px rgba(0,0,0,0.4)":"0 4px 20px rgba(0,0,0,0.1)"}}>
      <div style={{background:dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.02)",
        padding:"0.65rem 1rem",borderBottom:`1px solid ${pal.bdr}`,
        fontFamily:"'Fraunces',serif",fontSize:"1.4rem",color:pal.ink,fontWeight:700}}>
        {/* The header carries only the function, at a size that lets it be
            the object it is, and the claim that value and growth rate are
            always equal is made once, at 1.15rem, under the picture that
            proves it, rather than twice with the smaller copy first. */}
        f(x) = e<sup style={{fontSize:"0.72em"}}>x</sup>
      </div>
      {/* ── The three annotations, negotiated ─────────────────────────────────
          A box that takes its own escape hatch alone, measured against the
          viewBox only, never looks at the curve or at the other two, and all
          three then come to rest ON the curve: on a 320×180 frame the x=0 box
          covered the curve from px 107 to 161, the x=1 box from 177 to 199
          and the x=2 box from 222 to 233. The label text overflowed too,
          since "val=7.39 = rate" at fontSize 13 mono is 117px wide inside a
          box declared 100 wide, so each of the three ran 22px past its own
          border. Three things answer that, in order. (1) The chip is narrow
          and stacked, "val" over "rate", labels left and numbers
          right-aligned, so the two identical numbers line up under each other
          and the equality is the shape of the chip rather than a sentence
          inside it. (2) The frame is 250 tall instead of 180, which is free:
          the viewBox still renders at the container's width, so 320 across
          keeps 12px type at 12px and the extra height is simply room. (3)
          Placement is a negotiation. Each chip is scored against every
          candidate offset for leaving the viewBox, for landing on the curve,
          for landing on the axis labels or the eˣ tag, and for landing on a
          chip already placed; the cheapest survivor wins, and the three are
          placed most-constrained first. The results are checked numerically
          below the component. */}
      {(()=>{
        const W=320,H=250
        const ML=34,MR=10,MT=14,MB=28
        const XLO=-1,XHI=3,YHI=8
        const sx=v=>ML+(v-XLO)/(XHI-XLO)*(W-ML-MR)
        const sy=u=>(H-MB)-u/YHI*(H-MB-MT)
        const ux=px=>XLO+(px-ML)/(W-ML-MR)*(XHI-XLO)
        // The curve is drawn only while it is at least CLIP from the top, so
        // it stops at u = 7.923, i.e. x = 2.0697, i.e. px = 245.8. Those
        // three numbers are what every collision test below is measured
        // against.
        const CLIP=16
        const CVU=(H-MB-CLIP)/(H-MB-MT)*YHI
        const CVV=Math.log(CVU)
        const CX0=sx(XLO), CX1=sx(CVV)
        const curveY=px=>sy(Math.exp(ux(px)))
        const pts=Array.from({length:160},(_,i)=>{
          const v=XLO+i/159*(CVV-XLO)
          return{x:sx(v),y:sy(Math.exp(v))}
        })
        const toPath=ps=>ps.map((p,i)=>`${i===0?"M":"L"}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ")
        const tipX=Math.min(CX1+8,W-32)
        const tipY=Math.min(Math.max(sy(CVU)+15,20),H-MB-6)

        const BW=90,BH=56
        const overlap=(a,b,p)=>!(a.x1+p<=b.x0||b.x1+p<=a.x0||a.y1+p<=b.y0||b.y1+p<=a.y0)
        // The curve falls monotonically as px rises, so its whole y-range
        // over a rect's x-span is [curveY(right), curveY(left)]: one
        // comparison, exact.
        const onCurve=(r,p)=>{
          const a=Math.max(r.x0-p,CX0), b=Math.min(r.x1+p,CX1)
          return b>a && curveY(b)<=r.y1+p && curveY(a)>=r.y0-p
        }
        const RESERVED=[
          {x0:0,y0:0,x1:ML-6,y1:H},          // the y-axis numbers' gutter
          {x0:0,y0:H-MB+2,x1:W,y1:H},        // the x-axis numbers' band
          {x0:tipX-4,y0:tipY-15,x1:tipX+26,y1:tipY+6}, // the eˣ tag
        ]
        const CAND=[[12,-BH-12],[12,12],[-BW-12,-BH-12],[-BW-12,12],[12,-BH/2],[-BW-12,-BH/2],
                    [-BW/2,-BH-16],[-BW/2,16],[30,-BH-30],[-BW-30,30],[-BW-34,-BH/2],[34,-BH/2],
                    [-BW-46,-BH-14],[46,14],[-BW-60,-BH/2],[-BW/2,-BH-40],[-BW/2,40]]
        const chips=[]
        // x=2 sits highest and has the least room, so it chooses first and
        // the other two work around it rather than the other way about.
        ;[2,1,0].forEach(xv=>{
          const dx=sx(xv), dy=sy(Math.exp(xv))
          let best=null
          CAND.forEach(([ox,oy])=>{
            const r={x0:dx+ox,y0:dy+oy,x1:dx+ox+BW,y1:dy+oy+BH}
            let pen=0
            if(r.x0<4||r.y0<4||r.x1>W-4||r.y1>H-4)pen+=1000
            if(onCurve(r,5))pen+=400
            RESERVED.forEach(q=>{if(overlap(r,q,2))pen+=300})
            chips.forEach(q=>{if(overlap(r,q.r,8))pen+=250})
            const cost=pen+Math.hypot((r.x0+r.x1)/2-dx,(r.y0+r.y1)/2-dy)*0.25
            if(!best||cost<best.cost)best={cost,r}
          })
          chips.push({xv,dx,dy,r:best.r})
        })
        chips.sort((a,b)=>a.xv-b.xv)

        return <svg ref={figRef} role="img" aria-label={tr("The curve of e to the x on a numbered frame, climbing from near zero on the left to the top of the frame by x equals 2. Three dots sit on it, at x equals 0, 1 and 2, and each is labelled with two numbers that are the same: its height and its steepness. One and one, 2.72 and 2.72, 7.39 and 7.39. Everywhere on this curve the value and the rate of climb are the same number.", "La curva di e alla x su una griglia numerata, che sale da quasi zero a sinistra fino alla cima della griglia per x uguale a 2. Ci sono tre punti, a x uguale 0, 1 e 2, e ognuno è etichettato con due numeri uguali: la sua altezza e la sua pendenza. Uno e uno, 2,72 e 2,72, 7,39 e 7,39. Ovunque su questa curva il valore e la velocità di salita sono lo stesso numero.")}
          viewBox={`0 0 ${W} ${H}`} width="100%" style={{display:"block"}}>
          {/* Grid */}
          {[2,4,6,8].map(u=><line key={u} x1={ML} y1={sy(u)} x2={W-MR} y2={sy(u)}
            stroke={dark?"rgba(255,255,255,0.05)":"rgba(0,0,0,0.05)"} strokeWidth={1}/>)}
          {[-1,0,1,2,3].map(v=><line key={v} x1={sx(v)} y1={MT} x2={sx(v)} y2={H-MB}
            stroke={dark?"rgba(255,255,255,0.05)":"rgba(0,0,0,0.05)"} strokeWidth={1}/>)}
          {/* Axes */}
          <line x1={ML} y1={sy(0)} x2={W-MR} y2={sy(0)} stroke={dark?"#6a5a48":"#b0a090"} strokeWidth={1.5}/>
          <line x1={sx(0)} y1={MT} x2={sx(0)} y2={sy(0)} stroke={dark?"#6a5a48":"#b0a090"} strokeWidth={1.5}/>
          {/* X labels, on their own band under the axis */}
          {[-1,0,1,2,3].map(v=><text key={v} x={sx(v)} y={sy(0)+15} fontSize={figPx(12.2, figK, 12)} fontFamily="DM Mono"
            fill={dark?"#7a6a58":"#9a8a78"} textAnchor="middle">{neg(v)}</text>)}
          {/* Y labels, right-aligned to x = 26 inside a 28px gutter */}
          {[2,4,6,8].map(u=><text key={u} x={ML-8} y={sy(u)+4} fontSize={figPx(12.2, figK, 12)} fontFamily="DM Mono"
            fill={dark?"#7a6a58":"#9a8a78"} textAnchor="end">{u}</text>)}

          {/* Leaders are drawn first so the curve and the chips both paint
              over them; each runs from the point of its chip nearest the
              dot. */}
          {chips.map(({dx,dy,r,xv})=>{
            const lx=Math.max(r.x0,Math.min(dx,r.x1))
            const ly=Math.max(r.y0,Math.min(dy,r.y1))
            return <line key={`l${xv}`} x1={lx} y1={ly} x2={dx} y2={dy}
              stroke={pal.sage} strokeWidth={1.5} strokeDasharray="3,3" opacity={0.65}/>
          })}

          {/* The tangent at each marked point, drawn with the slope the
              chip claims: without it the chip simply prints the height twice,
              once under "val" and once under "rate", and the reader has
              nothing on the picture to measure a slope against. x runs at
              (W−ML−MR)/4 px per unit and y at (H−MB−MT)/8, so a half-unit
              either side of the dot is enough to read a rise over a run. */}
          {/* The upper half is shortened where it would leave the frame,
              rather than being drawn to x + 0.45 with its y clamped at YHI.
              Clamping the height while keeping the width bent the x=2 tangent
              to 1.65 px per px when the slope it claims is 2.78, on the one
              line whose whole job is to be that slope, and ran it out to
              (272, 14), straight through the superscript of the “eˣ” tag in
              the corner. Capped at t = YHI/m − 1 the line keeps its slope and
              stops at the top edge. */}
          {chips.map(({xv,dx,dy})=>{
            const m=Math.exp(xv), hw=0.45
            const up=Math.min(hw,YHI/m-1)
            return <line key={`t${xv}`}
              x1={sx(xv-hw)} y1={sy(m-hw*m)}
              x2={sx(xv+up)} y2={sy(m+up*m)}
              stroke={pal.sage} strokeWidth={2} opacity={0.8} strokeLinecap="round"/>
          })}

          {/* Curve */}
          <path d={toPath(pts)} fill="none" stroke={pal.warm} strokeWidth={2.8}
            strokeLinecap="round"/>
          {/* The curve's own name hangs off the last point that survives the
              top clip, which is where it really leaves the frame. */}
          <text x={tipX} y={tipY} fontSize={15}
            fontFamily="Fraunces,serif" fill={TXT(pal.warm, dark)} fontWeight={700}>eˣ</text>

          {/* The chips: at each key x, the height and the steepness, stacked
              so the two identical numbers sit one under the other. */}
          {chips.map(({xv,dx,dy,r})=>{
            const yv=Math.exp(xv).toFixed(2)
            return <g key={xv}>
              <circle cx={dx} cy={dy} r={5}
                fill={pal.sage} stroke={dark?"#1a1510":"#fff"} strokeWidth={2}/>
              <rect x={r.x0} y={r.y0} width={BW} height={BH} rx={7}
                fill={dark?"rgba(26,20,12,0.96)":"rgba(255,255,255,0.97)"}
                stroke={pal.sage} strokeWidth={1.5}/>
              {/* This label says WHICH point the chip belongs to, so it sits
                  at the 12px SVG floor rather than at 10px. The chip is 84
                  wide with 8px of padding each side, so "x = 2" at 12px mono
                  (~36px) still clears its own border by 40px. */}
              <text x={r.x0+8} y={r.y0+15} fontSize={figPx(12.2, figK, 12)} fontFamily="DM Mono"
                fill={pal.ink2} fontWeight={700}>{`x = ${xv}`}</text>
              <line x1={r.x0+8} y1={r.y0+21} x2={r.x0+BW-8} y2={r.y0+21}
                stroke={pal.sage} strokeWidth={1} opacity={0.4}/>
              {/* THE THREE ROWS WERE SET 13 UNITS APART, which was exactly
                  the height of the type, so once the labels asked for a
                  readable size on a phone each row sat 3px inside the one
                  below it. The chip is 8 units taller and the rows 5 units
                  further apart: the same three facts, none of them touching. */}
              {[[tr("val", "valore"),r.y0+36],[tr("rate", "tasso"),r.y0+52]].map(([lab,ty])=>(
                <g key={lab}>
                  <text x={r.x0+8} y={ty} fontSize={figPx(12.2, figK, 12)} fontFamily="DM Mono"
                    fill={pal.ink2}>{lab}</text>
                  {/* sageT, not sage: on the chip's near-black dark-mode fill
                      #4a8070 sits at about 3.7:1 against 12px bold type, and
                      #569182 lifts it past 5:1. In light mode the two are the
                      same colour, so nothing changes there. */}
                  {/* The two identical numbers ARE the point of the chip, so
                      they outrank their own labels. 13px bold mono is ~37px
                      against a 68px inner width shared with a 22px label, and
                      the y=52 baseline keeps its descenders inside BH=56. */}
                  <text x={r.x0+BW-8} y={ty} fontSize={figPx(12.2, figK, 13)} fontFamily="DM Mono"
                    fill={pal.sageT} fontWeight={800} textAnchor="end">{yv}</text>
                </g>
              ))}
            </g>
          })}
        </svg>
      })()}
      <div style={{padding:"0.7rem 1rem",borderTop:`1px solid ${pal.bdr}`,
        fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
        textAlign:"center",lineHeight:1.8}}>{tr(<>
        At every point on eˣ: <strong style={{color:pal.warmT}}>value = slope</strong>.
        The function is its own rate of change, always, exactly.
      </>, <>In ogni punto di eˣ: <strong style={{color:pal.warmT}}>valore = pendenza</strong>. La funzione è il proprio tasso di variazione, sempre, esattamente.</>)}</div>
    </motion.div>

    {/* The word doing the work, exactly, is flagged: three of the options are
        decent approximations and one is an exact definition, so without that
        flag the question gives no handle on why one of four qualifies. */}
    {/* The prompt states the criterion rather than commenting on its own
        wording, and the tip names the trap. Opening the tip on "a number you
        can write down and stop writing is a rational number" would be false,
        since 1/3 is rational and never stops, and calling e's definitions
        "processes and behaviours" would hand over the correct option's
        category before the options are read. */}
    <MCQ dark={dark}
      topic={tr(<>What <Sym>e</Sym> is</>, <>Che cos'è <Sym>e</Sym></>)}
      accent={pal.sand}
      flavour="listen"
      // Pi's tip stays on the mathematics: a sentence about the question
      // itself is a sentence Pi may not spend.
      coachTip={tr("One more digit gets you nearer and never gets you there. That gap is the question.", "Una cifra in più ti avvicina e non ti fa mai arrivare. Quello scarto è la domanda.")}
      q={<>
        <div style={{fontSize:"1.4rem",fontWeight:700,color:pal.ink,lineHeight:1.5,marginBottom:"0.4rem"}}>{tr(<>
          Which of these gives <b style={{color:pal.sandT}}>exactly</b> e?
        </>, <>Quale di queste dà <b style={{color:pal.sandT}}>esattamente</b> e?</>)}</div>
        <div style={{fontSize:"1.2rem",fontWeight:600,color:pal.ink,lineHeight:1.6}}>{tr(<>
          Not close to e. Not close enough to print. Equal, with no error left over.
        </>, <>Non vicino a e. Non abbastanza vicino da stampare. Uguale, senza nessun errore che avanza.</>)}</div>
      </>}
      options={[tr("lim (1 + 1/n)ⁿ as n→∞", "lim (1 + 1/n)ⁿ per n→∞"),tr("2.71828 exactly", "esattamente 2,71828"),"10⁰·⁴³⁴³",tr("e is just a convention", "e è solo una convenzione")]}
      wrongNotes={[
        null,
        tr("That is e written out and then cut off. e is irrational, so no finite string of digits is ever equal to it, however many you keep.", "Questo è e scritto e poi tagliato. e è irrazionale, quindi nessuna stringa finita di cifre gli è mai uguale, per quante ne tieni."),
        tr("0.4343 is log₁₀(e) with the end chopped off, so this is e rounded and then rebuilt out of the rounding. The error is still in there.", "0,4343 è log₁₀(e) con la fine tagliata, quindi questo è e arrotondato e poi ricostruito dall'arrotondamento. L'errore c'è ancora."),
        tr("A convention could have been settled another way. e could not: it is the one base whose exponential grows at exactly its own size, and that is a fact about growth, not a choice.", "Una convenzione si sarebbe potuta decidere in un altro modo. e no: è l'unica base il cui esponenziale cresce esattamente quanto la propria grandezza, e questo è un fatto sulla crescita, non una scelta."),
      ]}
      correct={0}
      explanation={<>
        <ExFacts dark={dark} accent={pal.sand} items={[
          {term:"lim (1 + 1/n)ⁿ", read:tr("is the process, as n goes to infinity, which is what you just watched converge.", "è il processo, per n che va all'infinito, che è quello che hai appena visto convergere.")},
          // The mark in 2! and 3! is a factorial (chapter 11) and d/dx is the
          // derivative (chapter 21), and both arrived here as bare notation.
          // The slide has already drawn "value = slope" on the curve above,
          // so the second only needs naming, and the first needs one clause.
          {term:"1 + 1 + 1/2! + 1/3! + …", read:tr("is the series, the same number as an endless sum, where 2! means 2·1 and 3! means 3·2·1, so the bottoms grow fast enough for it to settle.", "è la serie, lo stesso numero come somma senza fine, dove 2! vuol dire 2·1 e 3! vuol dire 3·2·1, quindi i denominatori crescono abbastanza in fretta da farla assestare.")},
          {term:"d/dx eˣ = eˣ", read:tr("is the behaviour, written in the notation for a slope: it says that the slope of eˣ at every x equals its own height there, which is the reading you just took off the curve, and no other base does it.", "è il comportamento, scritto nella notazione della pendenza: dice che la pendenza di eˣ in ogni x è uguale alla sua altezza lì, che è la lettura che hai appena preso dalla curva, e nessun'altra base lo fa."), color:TXT(P(dark).sageT, dark)},
        ]}/>
        <ExNote dark={dark} accent={pal.warm} label={tr("Why both decimals fail", "Perché entrambi i decimali falliscono")}>{tr(<>
          The other two numerical options are approximations. e is irrational, so like π its decimal never terminates, and 0.4343 is itself a rounding: the exponent that would hit e exactly is 1/ln 10 = 0.434294…, which never terminates either. Three descriptions, one number.
        </>, <>Le altre due opzioni numeriche sono approssimazioni. e è irrazionale, quindi come π il suo sviluppo decimale non finisce mai, e 0,4343 è a sua volta un arrotondamento: l'esponente che darebbe esattamente e è 1/ln 10 = 0,434294…, che non finisce mai nemmeno lui. Tre descrizioni, un numero.</>)}</ExNote>
      </>}
      takeaway={<>{tr(<>Some numbers are defined by a value and some by a behaviour. e is the second kind, which is why it turns up uninvited in problems that never mentioned it: anything growing at its own rate has to land on it.</>, <>Alcuni numeri sono definiti da un valore e alcuni da un comportamento. e è del secondo tipo, ed è per questo che compare senza invito in problemi che non l'hanno mai nominato: qualunque cosa cresca al proprio ritmo deve arrivare lì.</>)}</>}
      hint={[
        <>{tr(<>Cover everything but the word <strong>exactly</strong>.</>, <>Copri tutto tranne la parola <strong>esattamente</strong>.</>)}</>,
        <>{tr(<>Then take the options one at a time and ask of each: does this leave any error behind at all, however small?</>, <>Poi prendi le opzioni una alla volta e chiedi a ciascuna: lascia dietro un errore, per quanto piccolo?</>)}</>,
      ]}
      onAnswer={v=>{if(v){pi.clearWrong();setAns(true)}else{pi.bumpWrong(tr("2.71828 is a number you could finish writing on a card. e is not, and anything you can finish writing has already stopped short of it.", "2,71828 è un numero che potresti finire di scrivere su un foglietto. e no, e tutto quello che puoi finire di scrivere si è già fermato prima di lui."))}}}
    />
    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"0.8rem 1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.11)",
        border:`1.5px solid ${pal.sage}`,fontSize:"1.3rem",color:pal.ink,lineHeight:1.8}}>
        {/* This card carries the one thing neither the ExNote above it nor
            the third accordion says, which is what e buys the moment it is
            used, and hands over to the slide that draws it. */}
        <div className="kaus-prose">
          {tr(<><b style={{color:pal.sageT}}>e is defined by a behaviour, not a value.</b></>, <><b style={{color:pal.sageT}}>e è definito da un comportamento, non da un valore.</b></>)}
        </div>
        <ExBeats dark={dark} accent={pal.sage} beats={[
          {k:tr("What that behaviour is", "Qual è quel comportamento"), read:<>{tr(<>Of all the bases you could count in, it is the one
            that makes the constant ln(b) equal to 1. Physics, biology and finance write ln
            rather than log for that reason, and never explain themselves.</>, <>Di tutte le basi in cui potresti contare, è quella che rende la costante ln(b) uguale a 1. Fisica, biologia e finanza scrivono ln invece di log per questo motivo, e non si spiegano mai.</>)}</>},
        ]}/>
      </div>
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label={tr("eˣ is its own derivative · the natural base for continuous growth", "eˣ è la propria derivata · la base naturale per la crescita continua")}/>
      <Next dark={dark} onClick={next} label={tr("Two curves, one mirror →", "Due curve, uno specchio →")}/>
    </motion.div>}
  </>
}

function Log_S4({next,dark}){
  const figRef = useRef(null), figK = useFigK(figRef)
  const pal=P(dark)
  const[ans,setAns]=useState(null)
  const[sel,setSel]=useState(null)
  const ok=ans
  useEffect(()=>{return piPresence("exploring",7000)},[])

  // Square pixels, or the mirror claim is false of the drawing: at H = 280
  // the two scales were 83.03 and 72.73 px per unit, which drew "y = x" at
  // 41.2° and every twin segment crossing it at 82.4° instead of 90°.
  // H = 314 makes H − 40 equal W − 46, so both scales read 83.03.
  const W=320, H=314
  const LO=-0.2, HI=3.1
  const sx=v=>36+(v-LO)/(HI-LO)*(W-46)
  const sy=v=>H-30-(v-LO)/(HI-LO)*(H-40)

  // Clickable points on eˣ, at 0, 0.3, 0.65 and 1. On this frame two points
  // at x = 1 and x = 1.1 are 8px apart across and 21px up, against a radius
  // of 10 (13 when selected), so they overlap: the later one paints on top
  // and the lower one cannot be tapped at all. This spacing keeps the point
  // that matters, (1, e) mirroring to (e, 1), that is ln(e) = 1, and leaves
  // at least 35px between any two centres.
  const dots=[
    {x:0,    col:"#e06020"},
    {x:0.3,  col:"#c84898"},
    {x:0.65, col:"#2878d8"},
    {x:1,    col:"#20a060"},
  ]

  const expPts=Array.from({length:100},(_,i)=>{
    const xv=LO+i/99*(HI-LO); const yv=Math.exp(xv)
    return yv>HI+0.1?null:`${i===0?"M":"L"}${sx(xv).toFixed(1)},${sy(yv).toFixed(1)}`
  }).filter(Boolean).join(" ")

  const lnPts=Array.from({length:100},(_,i)=>{
    const yv=LO+i/99*(HI-LO); const xv=Math.exp(yv)
    return xv>HI+0.1?null:`${i===0?"M":"L"}${sx(xv).toFixed(1)},${sy(yv).toFixed(1)}`
  }).filter(Boolean).join(" ")

  const sd=sel!==null?dots[sel]:null


  // Pi watched this question in silence before. A miss now brings a real
  // hand on the first attempt, because a second blind guess teaches nothing.
  const pi = useCoachCompanion({ dark, wrongThreshold: 1 })

  return <>
    <CoachTakeover {...pi.takeoverProps}/>
    <SlideIntro dark={dark} beats={[
      {mood:"thinking",eyebrow:"Coach Pi",
       text:tr("eˣ and ln(x) are one curve folded along y = x. See it once and you cannot unsee it.", "eˣ e ln(x) sono una sola curva piegata lungo y = x. Vedilo una volta e non riuscirai più a non vederlo.")},
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={pal.sage}>{tr(<>Inverse Functions</>, <>Funzioni inverse</>)}</SlideEyebrow>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",fontWeight:700,color:pal.ink,marginBottom:"0.3rem"}}>{tr(<>
        Two functions. One line of symmetry.
      </>, <>Due funzioni. Un asse di simmetria.</>)}</div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.9rem,8vw,2.6rem)",fontWeight:800,letterSpacing:"-0.015em",
        color:pal.warmT,lineHeight:1.18,marginBottom:"0.7rem"}}>{tr(<>
        eˣ and ln(x) are perfect mirrors.
      </>, <>eˣ e ln(x) sono specchi perfetti.</>)}</div>
      {/* Both exponents in the closing sentence are written the same way. A
          true superscript on one and a caret on the other read as two
          different kinds of object, and the caret is the house form for an
          exponent with more than a character in it, so the caret is the one
          they share. */}
      {/* THE THREAD: one quiet line saying where the reader has just come from.
          Every chapter wears the same shape for it, so it reads as a hand-off
          rather than as the first sentence of the lesson. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.24rem,4vw,1.34rem)",
        fontWeight:500,color:pal.ink,lineHeight:1.6,
        marginTop:"0.75rem",marginBottom:"1rem",
        padding:"0.85rem 1rem",borderRadius:14,
        borderLeft:`5px solid ${pal.sand}`,
        background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>{tr(<>
        e arrived as the one base defined by how it grows, and ln is the count that belongs to it.
        So there are two curves in play now, and they are not really two.
      </>, <>e è arrivato come l'unica base definita da come cresce, e ln è il conteggio che gli appartiene. Quindi ora in gioco ci sono due curve, e in realtà non sono due.</>)}</div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
        color:pal.ink,lineHeight:1.85,marginBottom:"0.9rem"}}>{tr(<>
        Fold the graph along y = x and they land exactly on each other.
        A point (a, b) on eˣ becomes (b, a) on ln(x): the{" "}
        <strong style={{color:pal.warmT}}>coordinates swap</strong>. That is what
        ln(eˣ)=x and e<sup>ln x</sup>=x mean <em>geometrically</em>.
      </>, <>Piega il grafico lungo y = x e cadono esattamente una sull'altra. Un punto (a, b) su eˣ diventa (b, a) su ln(x): le <strong style={{color:pal.warmT}}>coordinate si scambiano</strong>. È questo che vogliono dire ln(eˣ)=x ed e<sup>ln x</sup>=x <em>geometricamente</em>.</>)}</div>
    </motion.div>

    {/* The pill says in two words what the card header below would otherwise
        spend its line on; the header keeps only the live readout of whichever
        pair is selected. */}
    <div style={{marginBottom:"0.8rem"}}>
      <DoPill dark={dark} col={pal.warm} icon="→">{tr(<>Tap a dot</>, <>Tocca un punto</>)}</DoPill>
    </div>

    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.2}}
      style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",
        boxShadow:dark?"0 4px 28px rgba(0,0,0,0.45)":"0 4px 22px rgba(0,0,0,0.12)"}}>
      <div style={{background:dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.02)",
        padding:"0.7rem 1.1rem",borderBottom:`1px solid ${pal.bdr}`,
        fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.6}}>
        {sel===null
          ? <>{tr(<>Every dot on eˣ has a twin waiting on ln(x).</>, <>Ogni punto su eˣ ha un gemello che aspetta su ln(x).</>)}</>
          : <>{tr(<>Dot at <strong style={{color:TXT(sd.col, dark)}}>({sd.x}, {tr(Math.exp(sd.x).toFixed(3), (Math.exp(sd.x)).toFixed(3).replace(".", ","))})</strong> on eˣ mirrors to <strong style={{color:TXT(sd.col, dark)}}>({tr(Math.exp(sd.x).toFixed(3), (Math.exp(sd.x)).toFixed(3).replace(".", ","))}, {sd.x})</strong> on ln(x). Coordinates swapped.</>, <>Il punto <strong style={{color:TXT(sd.col, dark)}}>({String(sd.x).replace(".", ",")}; {Math.exp(sd.x).toFixed(3).replace(".", ",")})</strong> su eˣ si riflette in <strong style={{color:TXT(sd.col, dark)}}>({Math.exp(sd.x).toFixed(3).replace(".", ",")}; {String(sd.x).replace(".", ",")})</strong> su ln(x). Coordinate scambiate.</>)}</>}
      </div>

      {/* The strip above prints the two coordinate pairs and says they are
          swapped. The picture holds the reason: the dashed y = x line
          between the two curves, which is the mirror itself, and the fact
          that the two dots stand the same distance from it on opposite
          sides. Four radios live in here, so it is a group. */}
      <svg ref={figRef} role="group" aria-label={tr(`A numbered plane carrying three lines: a dashed diagonal y = x running corner to corner, the steeply rising curve of e to the x above it, and the flattening curve of the natural log below it, the two curves mirror images in the diagonal. Four coloured dots sit on e to the x.${
          sd?` The dot at x equals ${say(sd.x)} is open, and its twin has appeared on the log curve on the other side of the diagonal, the same distance from it.`:" No dot is open yet, so no twin is showing."}`, `Un piano numerato con tre linee: una diagonale tratteggiata y = x da un angolo all'altro, la curva ripida di e alla x sopra, e la curva che si appiattisce del logaritmo naturale sotto, le due curve una lo specchio dell'altra rispetto alla diagonale. Quattro punti colorati stanno su e alla x.${sd?` Il punto a x uguale a ${say(sd.x)} è aperto, e il suo gemello è comparso sulla curva del logaritmo dall'altra parte della diagonale, alla stessa distanza da lei.`:" Non è ancora aperto nessun punto, quindi non si vede nessun gemello."}`)}
        viewBox={`0 0 ${W} ${H}`} width="100%" style={{display:"block"}}>
        {[0,1,2,3].map(v=>[
          <line key={`gx${v}`} x1={sx(v)} y1={20} x2={sx(v)} y2={H-20}
            stroke={dark?"rgba(255,255,255,0.05)":"rgba(0,0,0,0.05)"} strokeWidth={1}/>,
          <line key={`gy${v}`} x1={26} y1={sy(v)} x2={W-8} y2={sy(v)}
            stroke={dark?"rgba(255,255,255,0.05)":"rgba(0,0,0,0.05)"} strokeWidth={1}/>
        ])}
        <line x1={26} y1={sy(0)} x2={W-8} y2={sy(0)} stroke={dark?"#6a5a48":"#b0a090"} strokeWidth={1.5}/>
        <line x1={sx(0)} y1={20} x2={sx(0)} y2={H-20} stroke={dark?"#6a5a48":"#b0a090"} strokeWidth={1.5}/>
        {/* The y numbers end 16px left of the axis, not 7: the first dot on
            eˣ is (0, 1), a radius of 10 centred ON the axis, and at 7 the dot
            covered half the “1” it sits beside. */}
        {[1,2,3].map(v=><g key={v}>
          <text x={sx(v)} y={sy(0)+17} fontSize={figPx(12.2, figK, 12)} fontFamily="DM Mono"
            fill={dark?"#7a6a58":"#9a8a78"} textAnchor="middle">{v}</text>
          <text x={sx(0)-16} y={sy(v)+4} fontSize={figPx(12.2, figK, 12)} fontFamily="DM Mono"
            fill={dark?"#7a6a58":"#9a8a78"} textAnchor="end">{v}</text>
        </g>)}

        {/* y=x */}
        <line x1={sx(LO)} y1={sy(LO)} x2={sx(HI)} y2={sy(HI)}
          stroke={pal.sand} strokeWidth={1.5} strokeDasharray="7,4" opacity={0.65}/>
        {/* Anchored at its right end and set above the diagonal rather than
            growing rightwards across it: the frame is square, so the line
            climbs a pixel for every pixel it runs and at x = 2.7 it went
            through the “x” of its own name. */}
        <text x={sx(2.78)} y={sy(2.98)} fontSize={figPx(12.2, figK, 14)} fontFamily="Fraunces,serif"
          textAnchor="end" fill={TXT(pal.sand, dark)} fontWeight={700} opacity={0.9}>y = x</text>

        {/* curves */}
        {/* Each curve name sits on the empty side of its own curve and is
            anchored so it grows away from the curve rather than across it.
            Pinned where a dot sits, eˣ prints straight through the (1, e) dot
            and ln(x) lands on that dot's mirror twin. */}
        <path d={expPts} fill="none" stroke={pal.warm} strokeWidth={2.8} strokeLinecap="round"/>
        <text x={sx(0.45)} y={sy(Math.exp(0.45))-14} fontSize={figPx(12.2, figK, 16)} fontFamily="Fraunces,serif"
          textAnchor="end" fill={TXT(pal.warm, dark)} fontWeight={700}>eˣ</text>
        <path d={lnPts} fill="none" stroke={pal.sage} strokeWidth={2.8} strokeLinecap="round"/>
        <text x={sx(2.4)} y={sy(Math.log(2.4))+21} fontSize={figPx(12.2, figK, 16)} fontFamily="Fraunces,serif"
          fill={TXT(pal.sage, dark)} fontWeight={700}>ln(x)</text>

        {/* Mirror line when selected */}
        {sd&&(
          <motion.line
            x1={sx(sd.x)} y1={sy(Math.exp(sd.x))}
            x2={sx(Math.exp(sd.x))} y2={sy(sd.x)}
            stroke={sd.col} strokeWidth={1.5} strokeDasharray="5,3" opacity={0.7}
            initial={{pathLength:0}} animate={{pathLength:1}}
            transition={{duration:0.4}}/>
        )}

        {/* Clickable dots on eˣ */}
        {dots.map((d,i)=>{
          const px=sx(d.x), py=sy(Math.exp(d.x))
          if(py<15||py>H-15) return null
          return <motion.circle initial={{r:sel===i?13:10}} key={i}
            cx={px} cy={py} r={sel===i?13:10}
            fill={d.col} stroke="#fff" strokeWidth={sel===i?3:2}
            style={{cursor:"pointer",outlineOffset:3}}
            // Four dots on the curve and nothing else on the slide selects
            // one, so without a tab stop the mirror never opens. Radios,
            // because only one twin is shown at a time.
            role="radio" aria-checked={sel===i} tabIndex={0}
            aria-label={tr(`The dot on e to the x at x equals ${say(d.x)}`, `Il punto su e alla x a x uguale a ${say(d.x)}`)}
            onKeyDown={e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();e.stopPropagation();setSel(sel===i?null:i)}}}
            whileHover={{scale:1.25}}
            whileTap={{scale:0.9}}
            animate={{r:sel===i?13:10}}
            transition={{type:"tween",duration:0.18,ease:"easeOut"}}
            onClick={()=>setSel(sel===i?null:i)}/>
        })}

        {/* Mirror dot on ln(x) */}
        {sd&&(()=>{
          const mx=sx(Math.exp(sd.x)), my=sy(sd.x)
          if(mx>W-10||my<10||my>H-10) return null
          return <motion.circle
            cx={mx} cy={my} r={11}
            fill={sd.col} stroke="#fff" strokeWidth={3}
            opacity={0.85}
            initial={{scale:0,opacity:0}} animate={{scale:1,opacity:0.85}}
            transition={{type:"spring",stiffness:260,damping:18,delay:0.2}}/>
        })()}
      </svg>

      {/* Coordinate display */}
      {sd&&(
        <motion.div key={sel} initial={{opacity:0,y:4}} animate={{opacity:1,y:0}}
          style={{padding:"0.8rem 1.1rem",borderTop:`1px solid ${pal.bdr}`,
            display:"grid",gridTemplateColumns:"1fr auto 1fr",
            alignItems:"center",gap:"0.5rem"}}>
          <div style={{textAlign:"center",padding:"0.6rem",borderRadius:12,
            background:dark?`${sd.col}20`:`${sd.col}10`,border:`2px solid ${sd.col}`}}>
            {/* These two labels are what says which curve each pair belongs
                to, so they are not captions. */}
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
              color:TXT(sd.col, dark),fontWeight:700,marginBottom:"0.2rem"}}>on eˣ</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",
              color:TXT(sd.col, dark),fontWeight:700}}>({sd.x}, {Math.exp(sd.x).toFixed(2)})</div>
          </div>
          <div style={{textAlign:"center",fontFamily:"'Fraunces',serif",
            fontSize:"1.5rem",color:pal.sandT}}>⇄</div>
          <div style={{textAlign:"center",padding:"0.6rem",borderRadius:12,
            background:dark?`${sd.col}20`:`${sd.col}10`,border:`2px solid ${sd.col}`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
              color:TXT(sd.col, dark),fontWeight:700,marginBottom:"0.2rem"}}>on ln(x)</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",
              color:TXT(sd.col, dark),fontWeight:700}}>({Math.exp(sd.x).toFixed(2)}, {sd.x})</div>
          </div>
        </motion.div>
      )}
    </motion.div>

    {/* The mirror graph is the proof of the question below it, so it says
        so. */}

    {/* The prompt names the structure being tested, which is the thing that
        transfers, rather than being four characters long. */}
    <MCQ dark={dark}
      topic={tr("Inverses cancelling", "Inverse che si cancellano")}
      accent={pal.sage}
      flavour="prove"
      // One sentence, and the pointer is the whole of it.
      coachTip={tr("Nothing cancels while something is standing between the e and its ln. Deal with that first.", "Niente si cancella finché qualcosa sta tra la e e il suo ln. Sistema prima quello.")}
      q={<>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.75rem,7.2vw,2.3rem)",fontWeight:800,
          color:pal.sageT,lineHeight:1.2,marginBottom:"0.45rem"}}>e<sup style={{fontSize:"1.3rem"}}>2 ln 5</sup> = ?</div>
        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.6}}>{tr(<>
          The inverse is in there, but it is not sitting <b style={{color:pal.sageT}}>immediately</b> under
          the e this time.
        </>, <>L'inversa c'è, ma questa volta non sta <b style={{color:pal.sageT}}>subito</b> sotto la e.</>)}</div>
      </>}
      options={["25","10","5","e·25"]}
      wrongNotes={[
        null,
        tr("That is 2 × 5, as though the 2 doubled the answer. The 2 is sitting on the exponent, so it squares what comes out.", "Questo è 2 × 5, come se il 2 raddoppiasse la risposta. Il 2 sta sull'esponente, quindi eleva al quadrato quello che esce."),
        tr("The 2 went missing. e raised to ln 5 really is 5, and the exponent still carries a 2 after that.", "Il 2 è sparito. e elevato a ln 5 fa davvero 5, e l'esponente si porta ancora dietro un 2 dopo."),
        tr("An e survived that had already cancelled. The whole exponent is 2 ln 5, so the exponential collapses completely and nothing is left standing outside it.", "È sopravvissuta una e che si era già cancellata. Tutto l'esponente è 2 ln 5, quindi l'esponenziale crolla del tutto e fuori non resta niente in piedi."),
      ]}
      correct={0}
      explanation={<>
        <ExSteps dark={dark} accent={pal.sage} steps={[
          <>{tr(<>The two does not cancel anything on its own, so move it first: <strong>2 ln 5 = ln(5²) = ln 25</strong>, by the power rule from the laws slide.</>, <>Il due da solo non cancella niente, quindi spostalo prima: <strong>2 ln 5 = ln(5²) = ln 25</strong>, per la proprietà della potenza della slide sulle proprietà.</>)}</>,
          <>{tr(<>Now the inverse IS immediately under the e, and e<sup>ln 25</sup> hands back <strong>25</strong>.</>, <>Ora l'inversa STA subito sotto la e, ed e<sup>ln 25</sup> restituisce <strong>25</strong>.</>)}</>,
          <>{tr(<>Running it the other way is the same answer: e<sup>2 ln 5</sup> = (e<sup>ln 5</sup>)² = 5² = 25. The cancellation is the easy half; recognising that a coefficient has to go inside first is the half that transfers.</>, <>Farlo nell'altro verso dà la stessa risposta: e<sup>2 ln 5</sup> = (e<sup>ln 5</sup>)² = 5² = 25. La cancellazione è la metà facile; riconoscere che un coefficiente deve prima entrare dentro è la metà che si porta altrove.</>)}</>,
        ]}/>
        <ExNote dark={dark} accent={pal.sand} label={tr("On the graph above", "Sul grafico qui sopra")}>{tr(<>
          Up on the graph, the cancellation itself is (ln 5, 5) on eˣ mirroring to (5, ln 5) on
          ln(x): one dot and its twin, which is all e<sup>ln 5</sup> = 5 ever meant.
        </>, <>Sul grafico, la cancellazione stessa è (ln 5, 5) su eˣ che si riflette in (5, ln 5) su ln(x): un punto e il suo gemello, che è tutto quello che e<sup>ln 5</sup> = 5 abbia mai voluto dire.</>)}</ExNote>
      </>}
      // A takeaway is the line worth carrying away, so it does not end on a
      // trailer for the next slide.
      takeaway={<>{tr(<>Whenever a function meets its own inverse, the pair disappears and the input comes back untouched. That is the move that solves every exponential equation.</>, <>Ogni volta che una funzione incontra la propria inversa, la coppia sparisce e l'ingresso torna intatto. È la mossa che risolve ogni equazione esponenziale.</>)}</>}
      hint={tr("An e cancels a ln only when the ln is sitting directly under it with nothing in front of it. There is a 2 in the way, so the first job is to get rid of the 2 without changing the value, which is what the power rule is for.", "Una e cancella un ln solo quando il ln sta direttamente sotto di lei senza niente davanti. C'è un 2 di mezzo, quindi il primo lavoro è liberarsi del 2 senza cambiare il valore, ed è a questo che serve la proprietà della potenza.")}
      onAnswer={v=>{if(v){pi.clearWrong();setAns(true)}else{pi.bumpWrong(tr("The 2 has to move before anything cancels. A coefficient in front of a log goes inside it as a power, so 2 ln 5 is ln of something: work out what, and then let the e and the ln cancel.", "Il 2 deve spostarsi prima che si cancelli qualcosa. Un coefficiente davanti a un logaritmo entra dentro come potenza, quindi 2 ln 5 è ln di qualcosa: trova di che cosa, e poi lascia che e e ln si cancellino."))}}}
    />
    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.11)",
        border:`1.5px solid ${pal.sage}`,fontSize:"1.2rem",color:pal.ink,lineHeight:1.85}}>
        <ExBeats dark={dark} accent={pal.sage} beats={[
          {k:tr("The cancellation", "La cancellazione"), read:<>{tr(<><b style={{color:pal.sageT}}>e<sup>ln 5</sup> = 5.</b>{" "}
            Two inverse operations hand the input straight back, as long as the first one never
            sends two different inputs to the same place.</>, <><b style={{color:pal.sageT}}>e<sup>ln 5</sup> = 5.</b> Due operazioni inverse restituiscono subito l'ingresso, purché la prima non mandi mai due ingressi diversi nello stesso posto.</>)}</>},
          {k:tr("Squaring is the one that does", "L'elevamento al quadrato è quella che lo fa"), read:<>{tr(<>Which is why √(x²) comes back as |x| rather
            than x.</>, <>Ed è per questo che √(x²) torna come |x| e non come x.</>)}</>},
          {k:tr("eˣ does not", "eˣ no"), read:<>{tr(<>It hits every positive number exactly once, so ln undoes it
            cleanly, and ln(eˣ) = x for every x while e<sup>ln x</sup> = x needs x &gt; 0.</>, <>Raggiunge ogni numero positivo esattamente una volta, quindi ln la disfa in modo pulito, e ln(eˣ) = x per ogni x mentre e<sup>ln x</sup> = x vuole x {">"} 0.</>)}</>},
          {k:tr("And why it is the move to reach for", "E perché è la mossa da usare"), read:<>{tr(<>If a variable is stuck somewhere algebra cannot
            reach it, applying the right inverse is not a trick, it is the only move
            available.</>, <>Se una variabile è bloccata in un posto dove l'algebra non arriva, applicare l'inversa giusta non è un trucco, è l'unica mossa disponibile.</>)}</>},
        ]}/>
      </div>
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label={tr("ln(e^x)=x  ·  e^(ln x)=x  ·  inverses cancel", "ln(e^x)=x  ·  e^(ln x)=x  ·  le inverse si cancellano")}/>
      <Next dark={dark} onClick={next} label={tr("When x is stuck in the exponent →", "Quando x è bloccata nell'esponente →")}/>
    </motion.div>}
  </>
}

function Log_S5({next,dark}){
  const pal=P(dark)
  const[revealed,setRevealed]=useState([false,false,false])
  // The slide had three reveals, a worked example and nothing for the reader
  // to do, which made it the only slide in the module where the honest answer
  // to "what would you write in your notes" was nothing. The claim it makes,
  // that no ordinary move reaches an exponent, is a claim you can hand someone
  // and let them test. MOVES is that test: three of them genuinely fail.
  const[tried,setTried]=useState([])
  const[move,setMove]=useState(null)
  // The first move the reader picks IS this slide's commitment, and until it
  // was reported the SlideVerdict at the foot of the slide could never render.
  const moveTally=useSlideTally()
  const reported=useRef(false)
  useEffect(()=>{return piPresence("exploring",7000)},[])

  // Step 2 leads with the exponent ceasing to BE an exponent, which is the
  // thing that makes the rest obvious, and the power rule follows as the
  // reason for it. Step 3 is not split along the definition's three cases,
  // which would hide the one fact that makes the choice easy: every log lands
  // on the same x, so the choice is only ever about arithmetic. No case is
  // dropped.
  const steps=[
    {
      q:tr("1. What’s blocking you?", "1. Che cosa ti blocca?"),
      a:tr("x is sitting up in the exponent, where none of your usual moves can reach it. Divide, subtract, do your worst: none of it touches an exponent.", "x sta su nell'esponente, dove nessuna delle tue mosse solite può arrivare. Dividi, sottrai, fai del tuo peggio: niente di tutto questo tocca un esponente."),
      col:pal.warm,
    },
    {
      q:tr("2. What would have to happen to the exponent?", "2. Che cosa dovrebbe succedere all'esponente?"),
      a:tr('It stops being an exponent. The power rule, log(aⁿ) = n·log(a), drags the n down to the front where it is an ordinary multiplier, and a multiplier is something algebra can move. The trick ends there.', "Smette di essere un esponente. La proprietà della potenza, log(aⁿ) = n·log(a), trascina n giù davanti dove è un normale moltiplicatore, e un moltiplicatore è qualcosa che l'algebra può spostare. Il trucco finisce lì."),
      col:pal.sage,
    },
    {
      q:tr("3. Does it matter which tool does it?", "3. Importa quale strumento lo fa?"),
      a:tr("Any of them. Every base gives back the same x, so the only thing you are choosing is how much arithmetic to do afterwards. Match the base and one factor collapses to 1 and vanishes: log₂(2)=1 for a base of 2, ln(e)=1 for a base of e. No match? Take ln and divide.", "Uno qualsiasi. Ogni base restituisce la stessa x, quindi l'unica cosa che scegli è quanta aritmetica fare dopo. Fai coincidere la base e un fattore crolla a 1 e sparisce: log₂(2)=1 per una base 2, ln(e)=1 per una base e. Nessuna coincidenza? Prendi ln e dividi."),
      col:pal.sand,
    },
  ]

  // Every line here is what the move actually does to 3^x = 20, worked
  // honestly. Dividing by 3 really does change the equation, it simply does
  // not get x down: 3^x/3 is 3^(x-1), still an exponent.
  const MOVES=[
    { k:"div",  label:tr("\u00f7 3, both sides", "÷ 3, da entrambe le parti"), became:"3\u02e3\u207b\u00b9 = 6.667",
      free:false, col:pal.warm,
      why:tr("Something happened, and none of it was progress. 3\u02e3\u00f73 is 3\u02e3\u207b\u00b9, so the x moved one step and stayed exactly where it was: upstairs.", "È successo qualcosa, e niente era un progresso. 3ˣ÷3 è 3ˣ⁻¹, quindi la x si è spostata di un passo ed è rimasta esattamente dov'era: al piano di sopra.") },
    { k:"sub",  label:tr("\u2212 3, both sides", "− 3, da entrambe le parti"), became:"3\u02e3 \u2212 3 = 17",
      free:false, col:pal.warm,
      why:tr("Worse than useless. The left side is no longer a single power of anything, so even the one rule that could have helped has nothing left to grip.", "Peggio che inutile. Il lato sinistro non è più una singola potenza di niente, quindi anche l'unica regola che avrebbe potuto aiutare non ha più niente a cui aggrapparsi.") },
    { k:"sq",   label:tr("square both sides", "eleva al quadrato entrambi i lati"), became:"3\u00b2\u02e3 = 400",
      free:false, col:pal.warm,
      why:tr("Still upstairs, and now there are two of it. Whatever you do to both sides, an exponent stays an exponent.", "Ancora al piano di sopra, e ora ce ne sono due. Qualunque cosa fai a entrambi i lati, un esponente resta un esponente.") },
    { k:"ln",   label:tr("take ln of both sides", "prendi ln di entrambi i lati"), became:"x \u00b7 ln 3 = ln 20",
      free:true,  col:pal.sage,
      why:tr("Down. The power rule drags the x out of the exponent and sets it in front as an ordinary multiplier, and a multiplier is something algebra has always been able to move. One division finishes it: x = ln20/ln3 \u2248 2.727.", "Giù. La proprietà della potenza trascina la x fuori dall'esponente e la mette davanti come normale moltiplicatore, e un moltiplicatore è qualcosa che l'algebra ha sempre saputo spostare. Una divisione chiude il conto: x = ln20/ln3 ≈ 2,727.") },
  ]
  const picked = MOVES.find(m=>m.k===move)

  const reveal = i => {
    const next2=[...revealed]; next2[i]=true; setRevealed(next2)
  }

  return <>
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:tr("Every move you have ever learned was done TO a number. This one asks how many times it was done, and that question needed a new name.", "Ogni mossa che tu abbia mai imparato si faceva A un numero. Questa chiede quante volte è stata fatta, e quella domanda aveva bisogno di un nome nuovo.") },
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={pal.sand}>{tr(<>Solving Exponentials</>, <>Equazioni esponenziali</>)}</SlideEyebrow>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",fontWeight:700,color:pal.ink,marginBottom:"0.3rem"}}>{tr(<>
        The variable is in the exponent. Now what?
      </>, <>La variabile è nell'esponente. E adesso?</>)}</div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.9rem,8vw,2.6rem)",fontWeight:800,letterSpacing:"-0.015em",
        color:pal.warmT,lineHeight:1.18,marginBottom:"0.7rem"}}>
        {/* "Think before you calculate" could sit on any slide in the
            project and tells a reader nothing about this one. The slide hands
            them four legal moves and only one of them reaches an exponent,
            so the headline names the difficulty instead of scolding. */}{tr(<>
        The x is upstairs, and every move you know works downstairs.
      </>, <>La x è al piano di sopra, e ogni mossa che conosci funziona al piano di sotto.</>)}</div>
      {/* THE SLIDE OPENED ON ITSELF. The page before this one folded eˣ and
          ln onto each other and showed the two cancelling, which is the
          only reason anything on this page works: the move that frees an x
          upstairs is the mirror pair, used on purpose. Without that line
          the reader meets "take the log of both sides" as a procedure
          somebody chose, rather than as the one tool the previous page put
          in their hands. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
        color:pal.ink,lineHeight:1.85,marginBottom:"0.7rem"}}>{tr(<>
        You have just watched eˣ and ln cancel each other out on a graph. This is what that is
        for: an x stuck in an exponent, and one tool in the room that can reach it.
        Every exponential equation is the same three thoughts. Every single one.
      </>, <>Hai appena visto eˣ e ln cancellarsi a vicenda su un grafico. Ecco a che cosa serve: una x bloccata in un esponente, e un solo strumento nella stanza che può raggiungerla. Ogni equazione esponenziale è gli stessi tre pensieri. Ognuna.</>)}</div>
    </motion.div>

    {/* The reader tries to free x with ordinary algebra before anybody tells
        them it cannot be done. Three of the four moves are real operations
        that leave x exactly where it was. */}
    <motion.div initial={{opacity:0,y:10}} animate={{opacity:1,y:0}} transition={{delay:0.15,duration:0.45}}
      style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",
        border:`2px solid ${pal.warm}`,
        boxShadow:dark?`0 6px 26px ${pal.warm}22`:`0 6px 22px ${pal.warm}18`}}>
      <div className="kaus-cardx" style={{background:dark?`${pal.warm}14`:`${pal.warm}09`,padding:"0.95rem 1.2rem"}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
          letterSpacing:"0.12em",textTransform:"uppercase",color:TXT(pal.warm, dark),marginBottom:"0.35rem"}}>{tr(<>
          Before the method: try to get x out
        </>, <>Prima del metodo: prova a tirare fuori x</>)}</div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.9rem,8vw,2.6rem)",fontWeight:800,
          letterSpacing:"-0.02em",color:TXT(pal.warm, dark),lineHeight:1.15,textAlign:"center",
          margin:"0.3rem 0 0.15rem"}}>
          3<sup style={{fontSize:"1.3rem"}}>x</sup> = 20
        </div>
        <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.6,textAlign:"center"}}>{tr(<>
          Four legal moves. Do your worst.
        </>, <>Quattro mosse lecite. Fai del tuo peggio.</>)}</div>
      </div>
      <div className="kaus-cardx" style={{padding:"0.9rem 1.1rem",background:dark?"#0d0a07":"#fff"}}>
        <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(170px,100%),1fr))",
          gap:"0.5rem",marginBottom:picked?"0.85rem":"0"}}>
          {MOVES.map(m=>{
            const on = move===m.k, done = tried.includes(m.k)
            return <motion.button key={m.k} whileHover={{y:-2}} whileTap={{scale:0.97}}
              onClick={()=>{
                setMove(m.k); setTried(t=>t.includes(m.k)?t:[...t,m.k])
                if(!reported.current){reported.current=true
                  record(moveTally.id,{firstTry:m.free,tries:1})}
                // Pi used to explain each move out loud while the panel
                // underneath printed the same reasoning, word for word, in
                // the same instant: "x is still upstairs" spoken and
                // written at once. The panel is the better of the two,
                // because it shows the algebra the move actually produced.
                // So Pi reacts and gets out of the way, and the reading
                // belongs to the panel alone.
                coachSay(m.k==="ln"?"exploring":"thinking",
                  m.k==="ln"  ? tr("There it is. Read what just happened to the x.", "Eccola. Leggi che cosa è appena successo alla x.")
                  : m.k==="div" ? tr("Legal, and it got you nowhere. Look at where x ended up.", "Lecita, e non ti ha portato da nessuna parte. Guarda dove è finita x.")
                  : m.k==="sub" ? tr("Nope. Check what the exponent did about it.", "No. Guarda che cosa ne ha fatto l'esponente.")
                  :               tr("Try again. Count how many of it there are now.", "Riprova. Conta quante ce ne sono adesso."))
              }}
              style={{padding:"0.7rem 0.8rem",borderRadius:12,cursor:"pointer",textAlign:"left",
                border:`2px solid ${on?m.col:pal.bdr}`,
                background:on?(dark?`${m.col}1e`:`${m.col}0e`):(dark?"rgba(255,255,255,0.03)":"rgba(0,0,0,0.015)"),
                fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:700,
                color:TXT(on?m.col:pal.ink, dark),lineHeight:1.4}}>
              {m.label}
              {done&&!on&&<span style={{marginLeft:"0.4rem",fontSize:"0.93rem",opacity:0.7}}>
                {m.free?"\u2713":"\u2219"}</span>}
            </motion.button>
          })}
        </div>
        {picked&&<motion.div key={picked.k} initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
          style={{borderRadius:12,padding:"0.85rem 1rem",
            border:`2px solid ${picked.col}`,
            background:dark?`${picked.col}14`:`${picked.col}09`}}>
          <div style={{display:"flex",alignItems:"baseline",gap:"0.8rem",flexWrap:"wrap",
            marginBottom:"0.5rem"}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",fontWeight:800,
              color:TXT(picked.col, dark)}}>{picked.became}</div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
              letterSpacing:"0.1em",textTransform:"uppercase",color:TXT(picked.col, dark),
              border:`1.5px solid ${picked.col}`,borderRadius:999,padding:"0.15rem 0.6rem"}}>
              {picked.free?tr("x is free", "x è libera"):tr("x still upstairs", "x ancora al piano di sopra")}
            </div>
          </div>
          <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.75}}>{picked.why}</div>
        </motion.div>}
      </div>
    </motion.div>

    {/* No heading here names the move. The playground above asks the reader
        to find it, and these three sit under it readable without a tap, so a
        heading reading “which log should I take” handed the answer to
        anybody scrolling. The answers inside still say everything. */}
    <div style={{marginBottom:"0.9rem"}}>
      <DoPill dark={dark} col={pal.sand} icon="↓">{tr(<>Answer, then reveal</>, <>Rispondi, poi scopri</>)}</DoPill>
    </div>

    {/* Three questions to reason through */}
    <div style={{display:"flex",flexDirection:"column",gap:"0.55rem",marginBottom:"0.9rem"}}>
      {steps.map(({q,a,col},i)=>(
        <motion.div key={i} initial={{opacity:0,x:-10}} animate={{opacity:1,x:0}}
          transition={{delay:0.1+i*0.08}}
          style={{borderRadius:12,overflow:"hidden",
            border:`2px solid ${revealed[i]?col:pal.bdr}`,
            transition:"border-color 0.3s"}}>
          <div className="kaus-cardx" style={{padding:"0.85rem 1.1rem",
            background:revealed[i]
              ?dark?`${col}18`:`${col}09`
              :dark?"rgba(255,255,255,0.03)":"rgba(0,0,0,0.01)"}}>
            {/* These three questions and their answers are the whole method
                this slide teaches, so they sit at the module's own 1.15rem
                floor for slide prose. */}
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
              color:TXT(revealed[i]?col:pal.ink, dark),fontWeight:700,
              lineHeight:1.4,marginBottom:revealed[i]?"0.6rem":"0"}}>
              {q}
            </div>
            {revealed[i]&&(
              <motion.div initial={{opacity:0,y:-4}} animate={{opacity:1,y:0}}
                style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
                  color:pal.ink,lineHeight:1.8}}>
                {a}
              </motion.div>
            )}
          </div>
          {!revealed[i]&&(
            <motion.button whileHover={{scale:1.02}} whileTap={{scale:0.97}}
              onClick={()=>reveal(i)}
              // A button label says what the button DOES. The instruction is
              // already carried by the pill above the three cards ("Answer,
              // then reveal"), so the label does not repeat it.
              //
              // THREE CARDS, THREE BUTTONS, ONE NAME. On screen each sits
              // under its own question; by tab alone all three announced
              // "reveal the answer" and nothing else. The question it
              // belongs to goes into the name, and the visible text stays.
              aria-label={tr(`Reveal the answer to ${q}`, `Scopri la risposta a ${q}`)}
              style={{width:"100%",padding:"0.6rem",borderRight: "none", borderBottom: "none", borderLeft: "none",
                borderTop:`1px solid ${pal.bdr}`,cursor:"pointer",
                background:"transparent",
                fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:700,
                color:pal.ink2}}>{tr(<>
              Reveal the answer →
            </>, <>Scopri la risposta →</>)}</motion.button>
          )}
        </motion.div>
      ))}
    </div>

    {/* One worked example, after reasoning is established */}
    {revealed[2]&&(
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}
        style={{borderRadius:12,overflow:"hidden",marginBottom:"0.9rem",
          boxShadow:dark?"0 4px 20px rgba(0,0,0,0.35)":"0 4px 16px rgba(0,0,0,0.1)"}}>
        {/* The equation the whole card works through is the hero and the
            instruction is an eyebrow: inside a 1.1rem sentence the equation
            would be smaller than the three lines of working beneath it. */}
        <div style={{background:pal.warmF,padding:"0.8rem 1.2rem"}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
            letterSpacing:"0.12em",textTransform:"uppercase",color:"rgba(255,255,255,0.85)",
            marginBottom:"0.25rem"}}>{tr(<>
            Apply the method
          </>, <>Applica il metodo</>)}</div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.75rem,7.2vw,2.3rem)",color:"#fff",
            fontWeight:800,letterSpacing:"-0.02em",lineHeight:1.2}}>
            3<sup style={{fontSize:"1.3rem"}}>x</sup> = 20
          </div>
        </div>
        <div className="kaus-cardx" style={{background:dark?"rgba(200,80,20,0.11)":"rgba(200,80,20,0.04)",
          padding:"0.9rem 1.2rem",borderRight: `2px solid ${pal.warm}`, borderBottom: `2px solid ${pal.warm}`, borderLeft: `2px solid ${pal.warm}`,borderTop:"none"}}>
          {[
            [tr("Base isn’t 2 or e, so take ln of both sides:", "La base non è 2 né e, quindi prendi ln di entrambi i lati:"),"ln(3ˣ) = ln(20)"],
            [tr("Power rule drags x down:", "La proprietà della potenza trascina giù x:"),"x · ln(3) = ln(20)"],
            [tr("Divide to isolate x:", "Dividi per isolare x:"),"x = ln(20) / ln(3) ≈ 2.9957/1.0986 ≈ 2.727 ✓"],
          ].map(([l,r],i)=>(
            <div key={i} style={{display:"grid",gridTemplateColumns:"1fr auto",
              gap:"0.8rem",alignItems:"baseline",
              padding:"0.5rem 0",
              borderBottom:i<2?`1px solid ${pal.warm}22`:"none"}}>
              {/* These rows carry the method, so they belong at the 1.15rem
                  prose floor, and `whiteSpace:"nowrap"` on a min-content
                  `auto` track would set the last line's column wider than a
                  phone and push the page sideways. Letting it wrap is what
                  buys the size. */}
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.6}}>{l}</div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",color:pal.warmT,fontWeight:700,textAlign:"right",minWidth:0,overflowWrap:"anywhere"}}>{r}</div>
            </div>
          ))}
        </div>
      </motion.div>
    )}

    {/* The closing question was removed in an earlier round and the pill
        announcing it was left behind, so the slide promised the reader a turn
        and then went straight to the summary. The turn is now at the top of
        the slide, where the reader takes it before being told anything, so
        the orphan pill goes.

        This card and the badge under it are ungated, so they sit below three
        unopened reveals: they name the three questions and stop there. The
        old wording printed the second answer word for word ("it turned an
        exponent into a multiplier"), in the past tense about a move nobody
        on this slide has made yet. */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.11)",
        border:`1.5px solid ${pal.sage}`,fontSize:"1.2rem",color:pal.ink,lineHeight:1.85}}>
        {tr(<><b style={{color:pal.sageT}}>Three thoughts, every time:</b> what is blocking you, what
        a log does to it, which log to take. The numbers never change that order, and neither
        does the base: those three questions open every exponential equation there is.
      </>, <><b style={{color:pal.sageT}}>Tre pensieri, ogni volta:</b> che cosa ti blocca, che cosa ci fa un logaritmo, quale logaritmo prendere. I numeri non cambiano mai quell'ordine, e nemmeno la base: quelle tre domande aprono ogni equazione esponenziale che esista.</>)}</div>
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label={tr("Method: the three thoughts first, the arithmetic second", "Metodo: prima i tre pensieri, poi l'aritmetica")}/>
      <Next dark={dark} onClick={next} label={tr("Any base, on a calculator that knows two →", "Qualunque base, su una calcolatrice che ne conosce due →")}/>
    </motion.div>
  </>
}

function Log_S6({next,dark}){
  const pal=P(dark)
  const[ans,setAns]=useState(null)
  const[num,setNum]=useState(64) // the number whose log is computed
  const ok=ans
  useEffect(()=>{return piPresence("exploring",7000)},[])

  // ── The translator dial ──────────────────────────────────────────
  // Fixed fact the student already trusts: log₂(64)=6, by counting the
  // doublings. Dial `c` picks which base to route the ratio through.
  // Algebraically log_c(64)/log_c(2) is ALWAYS 6, whatever c is, and the
  // student finds that out by dragging rather than by being told.
  // The dial stops at 12, not 40. The three named bases are 2, 2.72 and 10,
  // so a dial reaching 40 crams all three into its first fifth: log₂ and ln
  // land 5px apart on a phone track, which is neither tellable apart nor
  // reachable with a thumb, and the card below asks the reader to visit two
  // of them. At 12 the same three sit at 5%, 12% and 81% of the travel, and
  // every base a reader would want to route through is still on the dial.
  const DIAL_MIN=1.5, DIAL_MAX=12
  const[dialC,setDialC]=useState(7)
  const[visited,setVisited]=useState(()=>new Set())
  // There is no `slide` in this scope, so an effect adding `slide` to
  // `visited` here throws a ReferenceError on every render and takes the
  // whole Change of Base slide down with it. `visited` here is the set of
  // DIAL CHECKPOINT LABELS ("log₂", "ln", "log₁₀"), and `discovered` below
  // only asks for size >= 2, so slide indices in it would also unlock the
  // challenge before the dial's fixed point had been found at all. The real
  // blank-slide guard lives in the module's own render, where
  // `if(!visited.has(i) && i!==slide) return null` always renders the current
  // slide.
  const checkpoints=[{v:2,label:"log₂",col:pal.warm},{v:Math.E,label:"ln",col:pal.sage},{v:10,label:"log₁₀",col:pal.sand}]
  useEffect(()=>{
    checkpoints.forEach(cp=>{
      if(Math.abs(dialC-cp.v)<0.6)setVisited(prev=>prev.has(cp.label)?prev:new Set(prev).add(cp.label))
    })
  },[dialC])
  const discovered=visited.size>=2
  const dialNumer=Math.log(64)/Math.log(dialC)
  const dialDenom=Math.log(2)/Math.log(dialC)
  const dialRatio=dialNumer/dialDenom

  // Show log of `num` in bases 2, e and 10. The base-2 card counts doublings
  // upward, as every other screen in this module does. Reading it as halving
  // is equally true, but flipping the direction silently on the one slide
  // that compares three bases side by side makes a reader think they have
  // misunderstood the definition.
  const bases=[
    {b:2,  label:"log₂",  col:"#d04808", note:tr("How many doublings?", "Quanti raddoppi?")},
    {b:Math.E, label:"ln", col:"#2878d8", note:tr("How many multiplications by e?", "Quante moltiplicazioni per e?")},
    {b:10, label:"log₁₀", col:"#20a060", note:tr("Roughly the digit count, less one", "Circa il numero di cifre, meno uno")},
  ]

  const nums=[8,16,32,64,100,128,256,1000,1024]


  // Pi watched this question in silence before. A miss now brings a real
  // hand on the first attempt, because a second blind guess teaches nothing.
  const pi = useCoachCompanion({ dark, wrongThreshold: 1 })

  return <>
    <CoachTakeover {...pi.takeoverProps}/>
    <SlideIntro dark={dark} beats={[
      { mood:"exploring", eyebrow:"Coach Pi",
        text:tr("Your calculator knows two bases out of infinitely many, and one ratio covers the rest. Watch which number on screen refuses to move.", "La tua calcolatrice conosce due basi su infinite, e un solo rapporto copre il resto. Guarda quale numero sullo schermo si rifiuta di muoversi.") },
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={pal.warm}>{tr(<>Change of Base</>, <>Cambio di base</>)}</SlideEyebrow>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",fontWeight:700,color:pal.ink,marginBottom:"0.3rem"}}>{tr(<>
        Your calculator only knows log₁₀ and ln.
      </>, <>La tua calcolatrice conosce solo log₁₀ e ln.</>)}</div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.9rem,8vw,2.6rem)",fontWeight:800,letterSpacing:"-0.015em",
        color:pal.warmT,lineHeight:1.18,marginBottom:"0.7rem"}}>{tr(<>
        Any base? One formula.
      </>, <>Qualunque base? Una formula.</>)}</div>
      {/* The dial's own readout is the one place the fixed value belongs, and
          this line used to print it first: log₂(64)=6 handed over, in prose,
          the number the whole playground exists to hold still. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
        color:pal.ink,lineHeight:1.85,marginBottom:"0.8rem"}}>{tr(<>
        Or so the claim goes. The dial below routes log₂(64) through whatever base you
        hand it, so set the formula against a count you could do by hand.
      </>, <>O almeno così si dice. La manopola qui sotto fa passare log₂(64) per qualunque base tu le dia, quindi metti la formula a confronto con un conteggio che potresti fare a mano.</>)}</div>
    </motion.div>

    {/* The formula this whole slide exists to test leads, and the instruction
        is a pill, rather than the formula being a bolded phrase inside body
        text with the stage directions tacked on after it. */}
    <Hero dark={dark}>
      {/* The module sets every numeric base as a real subscript (log₂,
          log₁₀). A variable base has no subscript character to use, which is
          how an ASCII underscore ended up in the one formula the slide is
          built around, at 2rem, next to its own typeset siblings. */}
      {tr(<><span style={{color:pal.warmT}}>log<sub>b</sub>(x)</span> = ln(x) / ln(b)
    </>, <><span style={{color:pal.warmT}}>log<sub>b</sub>(x)</span> = ln(x) / ln(b)</>)}</Hero>
    <div style={{marginBottom:"0.9rem"}}>
      <DoPill dark={dark} col={pal.warm}>{tr(<>Sweep the dial</>, <>Fai girare la manopola</>)}</DoPill>
    </div>

    {/* The translator dial: discovery, not derivation. Fixed fact log₂(64)=6.
       Routing the ratio through any base c should always land back on 6. */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.15}}
      style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",
        border:`2px solid ${pal.warm}44`,
        boxShadow:dark?"0 4px 24px rgba(0,0,0,0.4)":"0 4px 18px rgba(0,0,0,0.1)"}}>
      {/* "route log₂(64) through any base c" is what the dial is FOR, so it
          is a line that can be read rather than an 0.8rem uppercase eyebrow
          sharing space with the dial's name. The name stays an eyebrow. */}
      <div style={{background:dark?"rgba(200,80,20,0.13)":"rgba(200,80,20,0.11)",
        padding:"0.65rem 1.1rem"}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
          fontWeight:800,letterSpacing:"0.12em",textTransform:"uppercase",color:pal.warmT,
          marginBottom:"0.2rem"}}>{tr(<>
          The translator dial
        </>, <>La manopola traduttrice</>)}</div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,
          color:pal.ink,lineHeight:1.45}}>{tr(<>
          Route <span style={{color:pal.warmT}}>log₂(64)</span> through any base c
        </>, <>Fai passare <span style={{color:pal.warmT}}>log₂(64)</span> per una base c qualsiasi</>)}</div>
      </div>
      <div className="kaus-cardx" style={{padding:"1.1rem 1.2rem"}}>
        <div style={{position:"relative",marginBottom:"1.3rem"}}>
          {/* The three names sit in one row of their own, each with the
              colour of its mark and the base it stands on, and each lights up
              as the dial reaches it. Hung over the track at their own
              positions they did not fit: log₂ and ln are a tenth of the dial
              apart, so the middle name was staggered onto a second row and
              printed under its neighbour's marker, and no reader could tell
              which mark was which. The marks themselves go ON the track. */}
          <div style={{display:"flex",flexWrap:"wrap",gap:"0.3rem 0.9rem",
            marginBottom:"0.45rem"}}>
            {checkpoints.map(cp=>{
              const hit=Math.abs(dialC-cp.v)<0.6
              return <span key={cp.label} style={{display:"inline-flex",alignItems:"center",
                gap:"0.4rem",fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700,
                color:TXT(hit?cp.col:pal.ink2, dark)}}>
                <span aria-hidden="true" style={{width:9,height:9,borderRadius:"50%",flexShrink:0,
                  background:hit?cp.col:"transparent",border:`1.5px solid ${cp.col}`}}/>
                {cp.label} at c = {cp.v===Math.E?"2.7":cp.v}
              </span>
            })}
          </div>
          <div style={{position:"relative"}}>
            <RangeSlider value={dialC} min={DIAL_MIN} max={DIAL_MAX} step={0.1} onChange={setDialC} color={pal.warm} dark={dark} pulse
              ariaLabel={tr("the translator dial, the base c", "la manopola traduttrice, la base c")} valueText={`c = ${dialC.toFixed(1)}`}/>
            {/* A mark has to use the thumb's own geometry to sit under it at
                the same value: the thumb's centre is pct% plus (12 −
                pct·0.24)px, the 24px of it held inside the track at either
                end. The layer takes no pointer events, so the track it
                covers is still draggable through it. */}
            <div aria-hidden="true" style={{position:"absolute",inset:0,pointerEvents:"none"}}>
              {checkpoints.map(cp=>{
                const pct=(cp.v-DIAL_MIN)/(DIAL_MAX-DIAL_MIN)*100
                return <div key={cp.label} style={{position:"absolute",top:"50%",
                  left:`calc(${pct}% + ${(12-pct*24/100).toFixed(2)}px)`,
                  transform:"translate(-50%,-50%)",
                  width:3,height:18,borderRadius:2,background:cp.col,opacity:0.9}}/>
              })}
            </div>
          </div>
        </div>

        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"0.7rem",marginBottom:"0.9rem"}}>
          <div style={{textAlign:"center",padding:"0.65rem",borderRadius:12,
            background:dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.02)",border:`1px solid ${pal.bdr}`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",color:pal.ink2}}>{tr(<>log<sub>{dialC.toFixed(1)}</sub>(64)</>, <>log<sub>{dialC.toFixed(1).replace(".", ",")}</sub>(64)</>)}</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:700,color:pal.ink}}>{tr(dialNumer.toFixed(3), (dialNumer).toFixed(3).replace(".", ","))}</div>
          </div>
          <div style={{textAlign:"center",padding:"0.65rem",borderRadius:12,
            background:dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.02)",border:`1px solid ${pal.bdr}`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",color:pal.ink2}}>{tr(<>log<sub>{dialC.toFixed(1)}</sub>(2)</>, <>log<sub>{dialC.toFixed(1).replace(".", ",")}</sub>(2)</>)}</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:700,color:pal.ink}}>{tr(dialDenom.toFixed(3), (dialDenom).toFixed(3).replace(".", ","))}</div>
          </div>
        </div>

        <div style={{textAlign:"center",padding:"1rem",borderRadius:12,
          background:discovered?(dark?"rgba(45,90,78,0.18)":"rgba(45,90,78,0.11)"):(dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.02)"),
          border:`2px solid ${discovered?pal.sage:pal.bdr}`,transition:"all 0.3s"}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",color:TXT(discovered?pal.sageT:pal.ink2, dark),
            fontWeight:700,textTransform:"uppercase",letterSpacing:"0.08em"}}>{tr(<>the ratio, numerator ÷ denominator</>, <>il rapporto, numeratore ÷ denominatore</>)}</div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"3rem",fontWeight:700,color:TXT(discovered?pal.sageT:pal.ink, dark)}}>{tr(dialRatio.toFixed(3), (dialRatio).toFixed(3).replace(".", ","))}</div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink}}>
            {discovered
              ? tr("Still 6, and not by luck: let x = log_b(N), so bˣ = N. Take log_c of both sides and the power rule drags x out front: x·log_c(b) = log_c(N), so x = log_c(N)/log_c(b). The routing base cancels because it was never in the question.", "Ancora 6, e non per fortuna: sia x = log_b(N), quindi bˣ = N. Prendi log_c di entrambi i lati e la proprietà della potenza trascina x davanti: x·log_c(b) = log_c(N), quindi x = log_c(N)/log_c(b). La base di passaggio si cancella perché non è mai stata nella domanda.")
              : tr(`The two numbers above swing wildly. This one does not.`, `I due numeri qui sopra oscillano di brutto. Questo no.`)}
          </div>
        </div>

        {discovered&&(
          <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
            style={{marginTop:"0.8rem",fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
              lineHeight:1.8,borderLeft:`3px solid ${pal.sage}`,paddingLeft:"0.9rem"}}>{tr(<>
            The base you route through cancels out of the ratio, which is why{" "}
            <strong style={{color:pal.sageT}}>log<sub>b</sub>(x) = log<sub>c</sub>(x)/log<sub>c</sub>(b)</strong> works for <em>any</em> c
            above 0 other than 1, not just ln. Your calculator only ships ln and log₁₀, and now you can reach every other base.
          </>, <>La base per cui passi si cancella dal rapporto, ed è per questo che <strong style={{color:pal.sageT}}>log<sub>b</sub>(x) = log<sub>c</sub>(x)/log<sub>c</sub>(b)</strong> funziona per <em>qualunque</em> c maggiore di 0 diversa da 1, non solo per ln. La tua calcolatrice ha solo ln e log₁₀, e ora puoi raggiungere ogni altra base.</>)}</motion.div>
        )}
        {/* What the dial changes, what to watch, and what it proves. */}
      </div>
    </motion.div>

    {/* Interactive: pick a number, see its log in all three bases, which
        applies the discovery elsewhere */}
    {discovered&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.2}}
      style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",
        boxShadow:dark?"0 4px 28px rgba(0,0,0,0.4)":"0 4px 22px rgba(0,0,0,0.1)"}}>

      <div style={{background:dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.02)",
        padding:"0.7rem 1.1rem",borderBottom:`1px solid ${pal.bdr}`}}>
        {/* A pill, not a sentence of stage direction: the three cards below
            already say the same thing by existing. */}
        <div style={{marginBottom:"0.6rem"}}>
          <DoPill dark={dark} col={pal.warm} icon="⌾" center={false}>{tr(<>Pick a number</>, <>Scegli un numero</>)}</DoPill>
        </div>
        <div style={{display:"flex",gap:"0.4rem",flexWrap:"wrap"}}>
          {nums.map(n=>(
            <motion.button key={n} whileTap={{scale:0.95}}
              onClick={()=>setNum(n)}
              style={{padding:"0.4rem 0.75rem",borderRadius:9,cursor:"pointer",
                border:`2px solid ${num===n?pal.warm:pal.bdr}`,
                background:num===n?dark?`${pal.warm}25`:`${pal.warm}12`:"transparent",
                fontFamily:"'Fraunces',serif",fontSize:"1.12rem",fontWeight:num===n?700:400,
                color:TXT(num===n?pal.warmT:pal.ink2, dark),transition:"all 0.18s"}}>
              {n}
            </motion.button>
          ))}
        </div>
      </div>

      <div className="kaus-cardx" style={{padding:"1rem 1.1rem"}}>
        {/* Three base cards */}
        <div style={{display:"flex",flexDirection:"column",gap:"0.5rem",marginBottom:"0.9rem"}}>
          {bases.map(({b,label,col,note})=>{
            const result=Math.log(num)/Math.log(b)
            const barPct=Math.min(result/10,1)
            return(
              <motion.div key={label} layout
                style={{borderRadius:12,overflow:"hidden",
                  border:`2px solid ${col}44`,
                  background:dark?`${col}10`:`${col}07`}}>
                <div style={{padding:"0.7rem 1rem",
                  display:"grid",gridTemplateColumns:"auto 1fr auto",
                  alignItems:"center",gap:"0.8rem"}}>
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
                    color:TXT(col, dark),fontWeight:700,minWidth:52}}>{label}({num})</div>
                  <div style={{height:12,borderRadius:6,overflow:"hidden",
                    background:dark?"rgba(255,255,255,0.07)":"rgba(0,0,0,0.07)"}}>
                    <motion.div
                      animate={{width:`${barPct*100}%`}}
                      transition={{type:"spring",stiffness:100,damping:18}}
                      style={{height:"100%",background:col,borderRadius:6,opacity:0.85}}/>
                  </div>
                  <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
                    color:TXT(col, dark),fontWeight:700,minWidth:52,textAlign:"right"}}>
                    {tr(result.toFixed(3), (result).toFixed(3).replace(".", ","))}
                  </div>
                </div>
                {/* This line is what each base MEANS plus the check that
                    makes it verifiable, not a caption. */}
                <div style={{padding:"0.3rem 1rem 0.6rem",fontFamily:"'Fraunces',serif",
                  fontSize:"1.2rem",color:pal.ink2,lineHeight:1.5}}>
                  {tr(<>{note} · verify: </>, <>{note} · verifica: </>)}{b===Math.E?"e":b}^{tr(result.toFixed(3), (result).toFixed(3).replace(".", ","))} ≈ {num}
                </div>
              </motion.div>
            )
          })}
        </div>

        {/* Key insight */}
        <motion.div key={num} initial={{opacity:0,y:4}} animate={{opacity:1,y:0}}
          style={{padding:"0.8rem 1rem",borderRadius:12,
            background:dark?"rgba(200,80,20,0.1)":"rgba(200,80,20,0.11)",
            border:`1.5px solid ${pal.warm}44`,
            fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
            color:pal.ink,lineHeight:1.8,textAlign:"center"}}>
          ln({num}) / ln(2) = {(Math.log(num)/Math.log(2)).toFixed(3)}{tr(<> = log₂({num}).
          <strong style={{color:pal.warmT}}> The ratio of two natural logs gives any base’s log.</strong></>, <> = log₂({num}).<strong style={{color:pal.warmT}}> Il rapporto di due logaritmi naturali dà il logaritmo in qualunque base.</strong></>)}
        </motion.div>
      </div>
    </motion.div>}

    {/* The givens are chips and the wanted log is the emphasised line, rather
        than all of it buried in a sentence with the wanted quantity last. The
        options are all plausible things to do with two numbers, so the
        question tests which operation the formula actually calls for. */}
    {discovered
      ? <MCQ dark={dark}
          topic={tr("Using change of base", "Usare il cambio di base")}
          accent={pal.warm}
          flavour="quick"
          coachTip={tr("The arithmetic is one keystroke. Which level of the formula do those two numbers sit on?", "L'aritmetica è un tasto. A quale livello della formula stanno quei due numeri?")}
          q={<>
            <div style={{display:"flex",flexWrap:"wrap",gap:"0.5rem",marginBottom:"0.6rem"}}>
              {["log(75) = 1.875","log(5) = 0.699"].map(t=>(
                <span key={t} style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:800,
                  color:pal.warmT,padding:"0.32rem 0.8rem",borderRadius:12,
                  border:`1.5px solid ${pal.warm}`,background:dark?`${pal.warm}18`:`${pal.warm}0d`}}>{t}</span>
              ))}
            </div>
            <div style={{fontSize:"1.3rem",fontWeight:700,color:pal.ink,lineHeight:1.5}}>{tr(<>
              Your calculator has no base-5 button. What is <b style={{color:pal.warmT}}>log₅(75)</b>?
            </>, <>La tua calcolatrice non ha un tasto per la base 5. Quanto fa <b style={{color:pal.warmT}}>log₅(75)</b>?</>)}</div>
          </>}
          options={["1.875/0.699","1.875−0.699","1.875×0.699","log(75/5)"]}
      wrongNotes={[
        null,
        tr("Subtracting two logs divides the NUMBERS, so this is log(75 ÷ 5) = log(15), still in base 10. Changing the base divides the logs themselves.", "Sottrarre due logaritmi divide i NUMERI, quindi questo è log(75 ÷ 5) = log(15), ancora in base 10. Cambiare la base divide i logaritmi stessi."),
        tr("Multiplying two logs is not a move any of the three laws makes. They trade multiplication inside for addition outside, and never the other way round.", "Moltiplicare due logaritmi non è una mossa che faccia nessuna delle tre proprietà. Scambiano la moltiplicazione dentro con l'addizione fuori, e mai il contrario."),
        tr("That is log(15), and it is still base 10. Dividing inside the log changes the number being asked about, not the base it is being asked in.", "Questo è log(15), ed è ancora in base 10. Dividere dentro il logaritmo cambia il numero di cui si chiede, non la base in cui lo si chiede."),
      ]}
          correct={0}
          explanation={<>
            <ExFormula dark={dark} accent={pal.warm} formula={tr("log₅(75) = log(75) / log(5) = 1.875 / 0.699 ≈ 2.68", "log₅(75) = log(75) / log(5) = 1,875 / 0,699 ≈ 2,68")}
              caption={<>{tr(<>And the check is quick: <strong>5^2.68 ≈ 75</strong> ✓.</>, <>E la verifica è veloce: <strong>5^2,68 ≈ 75</strong> ✓.</>)}</>}/>
            <ExNote dark={dark} accent={pal.sand} label={tr("The wrong answer with a real law behind it", "La risposta sbagliata con dietro una vera proprietà")}>{tr(<>
              Subtracting logs is a real law, but it answers <strong>log(75/5)</strong>, which is the log of 15 in base 10 and has nothing to do with base 5.
            </>, <>Sottrarre logaritmi è una vera proprietà, ma risponde a <strong>log(75/5)</strong>, che è il logaritmo di 15 in base 10 e non ha niente a che fare con la base 5.</>)}</ExNote>
          </>}
          takeaway={<>{tr(<>Dividing two logs changes the base. Subtracting two logs divides the numbers. They look alike on the page and mean entirely different things, so read which level the operation sits at before you reach for it.</>, <>Dividere due logaritmi cambia la base. Sottrarre due logaritmi divide i numeri. Sulla pagina si somigliano e vogliono dire cose del tutto diverse, quindi leggi a quale livello sta l'operazione prima di usarla.</>)}</>}
          hint={[
            <>{tr(<>The same two numbers turn up in option after option, so the arithmetic is not the test.</>, <>Gli stessi due numeri compaiono in un'opzione dopo l'altra, quindi l'aritmetica non è il test.</>)}</>,
            <>{tr(<>Ask which combination could change a logarithm’s <strong>base</strong> rather than the number sitting inside it.</>, <>Chiediti quale combinazione potrebbe cambiare la <strong>base</strong> di un logaritmo invece del numero che ha dentro.</>)}</>,
          ]}
          onAnswer={v=>{if(v){pi.clearWrong();setAns(true)}else{pi.bumpWrong(tr("Subtracting gives 1.176, and 5^1.176 is about 6.6. Raise 5 to whatever number you picked and see whether 75 comes back.", "Sottrarre dà 1,176, e 5^1,176 fa circa 6,6. Eleva 5 al numero che hai scelto e guarda se torna 75."))}}}
        />
      /* The dial prints its ratio from the first frame, so asking the reader
         to FIND that number was asking for something already on screen. The
         card names the move the gate actually waits on: two of the dial's
         marked bases. */
      : <div style={{padding:"0.8rem 1rem",borderRadius:12,background:dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.02)",
          border:`1px solid ${pal.bdr}`,fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink2,textAlign:"center"}}>{tr(<>
          Take the dial to two of its marked bases and this unlocks.
        </>, <>Porta la manopola su due delle sue basi segnate e questo si sblocca.</>)}</div>}
    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      {/* THE SLIDE PRINTED A FORMULA, HAD THE READER CHECK IT ON A DIAL,
          AND NEVER SAID WHY IT IS TRUE. Its own opening calls it a claim
          ("or so the claim goes"), so the reader arrives here having tested
          the claim and still owed the reason. Three lines pay it, and every
          one of them uses something this chapter has already handed over:
          the definition of a logarithm from slide 2, and the power rule
          from the laws slide. Nothing is taken on trust. */}
      <div style={{padding:"0.95rem 1rem",borderRadius:12,marginBottom:"0.8rem",
        border:`2px solid ${pal.sand}`,
        background:dark?`${pal.sand}16`:`${pal.sand}0b`}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
          letterSpacing:"0.1em",textTransform:"uppercase",color:TXT(pal.sandT, dark),
          marginBottom:"0.5rem"}}>{tr(<>
          Why it has to be that ratio
        </>, <>Perché deve essere quel rapporto</>)}</div>
        {[
          <>{tr(<>Call the answer you want <b style={{color:pal.sandT}}>y = log<sub>b</sub>(x)</b>. The
            definition of a logarithm says that is the same sentence as{" "}
            <b style={{color:pal.sandT}}>b<sup>y</sup> = x</b>.</>, <>Chiama la risposta che vuoi <b style={{color:pal.sandT}}>y = log<sub>b</sub>(x)</b>. La definizione di logaritmo dice che è la stessa frase di <b style={{color:pal.sandT}}>b<sup>y</sup> = x</b>.</>)}</>,
          <>{tr(<>Take ln of both sides. Two equal numbers have equal logs, so{" "}
            <b style={{color:pal.sandT}}>ln(b<sup>y</sup>) = ln(x)</b>, and the power rule from
            the laws slide brings the y out in front: <b style={{color:pal.sandT}}>y·ln(b) = ln(x)</b>.</>, <>Prendi ln di entrambi i lati. Due numeri uguali hanno logaritmi uguali, quindi <b style={{color:pal.sandT}}>ln(b<sup>y</sup>) = ln(x)</b>, e la proprietà della potenza della slide sulle proprietà porta la y davanti: <b style={{color:pal.sandT}}>y·ln(b) = ln(x)</b>.</>)}</>,
          <>{tr(<>Divide by ln(b), which is not zero as long as b is not 1, and the y you called for
            at the start is <b style={{color:pal.sandT}}>ln(x) / ln(b)</b>.</>, <>Dividi per ln(b), che non è zero purché b non sia 1, e la y che volevi all'inizio è <b style={{color:pal.sandT}}>ln(x) / ln(b)</b>.</>)}</>,
        ].map((t,i)=>(
          <div key={i} style={{display:"flex",gap:"0.65rem",alignItems:"flex-start",
            marginBottom:i<2?"0.45rem":0}}>
            <span style={{flexShrink:0,fontFamily:"'DM Mono',monospace",fontWeight:800,
              fontSize:"0.93rem",color:TXT(pal.sand, dark),marginTop:"0.3rem"}}>{i+1}</span>
            <span style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.72}}>{t}</span>
          </div>
        ))}
        <div style={{marginTop:"0.6rem",fontSize:"1.15rem",color:pal.ink2,lineHeight:1.7}}>{tr(<>
          Nothing about ln was needed for that. Put log₁₀ in its place and the same three lines
          run, which is why the formula works with whichever of the two buttons your calculator
          actually has.
        </>, <>Per questo non serviva niente di ln. Metti log₁₀ al suo posto e le stesse tre righe funzionano, ed è per questo che la formula va bene con qualunque dei due tasti abbia davvero la tua calcolatrice.</>)}</div>
      </div>
      <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.11)",
        border:`1.5px solid ${pal.sage}`,fontSize:"1.2rem",color:pal.ink,lineHeight:1.85}}>
        {tr(<><b style={{color:pal.sageT}}>log₅(75) = log(75)/log(5) ≈ 2.68.</b> One formula, any base,
        any number. And notice what it really says: changing base only ever multiplies every
        logarithm by a fixed constant, so all logarithms are the same shape and differ by nothing
        but a choice of ruler.
      </>, <><b style={{color:pal.sageT}}>log₅(75) = log(75)/log(5) ≈ 2,68.</b> Una formula, qualunque base, qualunque numero. E nota che cosa dice davvero: cambiare base moltiplica sempre e solo ogni logaritmo per una costante fissa, quindi tutti i logaritmi hanno la stessa forma e differiscono solo per la scelta del righello.</>)}</div>
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label={<>{tr(<>log<sub>b</sub>(x) = ln(x)/ln(b) · any base, one formula</>, <>log<sub>b</sub>(x) = ln(x)/ln(b) · qualunque base, una formula</>)}</>}/>
      <Next dark={dark} onClick={next} label={tr("Taming numbers that are too big →", "Domare numeri troppo grandi →")}/>
    </motion.div>}
  </>
}

function fmtRatio(n){
  if(n>=1e12)return(n/1e12).toFixed(n>=1e13?0:1)+tr(" trillion", " bilioni")
  if(n>=1e9)return(n/1e9).toFixed(n>=1e10?0:1)+tr(" billion", " miliardi")
  if(n>=1e6)return(n/1e6).toFixed(n>=1e7?0:1)+tr(" million", " milioni")
  if(n>=1e3)return(n/1e3).toFixed(n>=1e4?0:1)+tr(" thousand", " mila")
  if(n>=1)return n<10?n.toFixed(2):n.toFixed(0)
  return n.toFixed(4)
}

function Log_S7({next,dark}){
  const pal=P(dark)
  const[scale,setScale]=useState("decibel")
  const[ans,setAns]=useState(null)
  const ok=ans
  useEffect(()=>{return piPresence("exploring",7000)},[])

  // Each scale's slider variable IS the log-scale reading's exponent count
  // (L). Dragging it a short, comfortable distance swings the raw physical
  // ratio by orders of magnitude, and that gap, felt directly, is the whole
  // lesson.
  const[Ldb,setLdb]=useState(6)   // dB = 10L
  const[LpH,setLpH]=useState(0)  // pH = 7-L
  const[Lri,setLri]=useState(5)  // Richter M = L
  const seenDb=useRef({lo:false,hi:false})
  const seenPh=useRef({lo:false,hi:false})
  const seenRi=useRef({lo:false,hi:false})
  const[expDb,setExpDb]=useState(false)
  const[expPh,setExpPh]=useState(false)
  const[expRi,setExpRi]=useState(false)
  useEffect(()=>{if(Ldb<2)seenDb.current.lo=true;if(Ldb>11)seenDb.current.hi=true;if(seenDb.current.lo&&seenDb.current.hi)setExpDb(true)},[Ldb])
  useEffect(()=>{if(LpH<-4)seenPh.current.lo=true;if(LpH>4)seenPh.current.hi=true;if(seenPh.current.lo&&seenPh.current.hi)setExpPh(true)},[LpH])
  useEffect(()=>{if(Lri<2)seenRi.current.lo=true;if(Lri>8)seenRi.current.hi=true;if(seenRi.current.lo&&seenRi.current.hi)setExpRi(true)},[Lri])
  const anyExplored=expDb||expPh||expRi

  const scales={
    decibel:{
      label:tr("Decibels", "Decibel"), col:"#1a7a6a",
      formula:"dB = 10·log₁₀(I/I₀)",
      items:[
        {name:tr("Rustling leaves", "Foglie che frusciano"), val:20, icon:"🍃"},
        {name:tr("Whisper", "Sussurro"),         val:30, icon:"🤫"},
        {name:tr("Conversation", "Conversazione"),   val:60, icon:"🗣️"},
        {name:tr("Lawnmower", "Tosaerba"),      val:90, icon:"🌿"},
        {name:tr("Rock concert", "Concerto rock"),   val:110,icon:"🎸"},
        {name:tr("Jet engine", "Motore a reazione"),     val:130,icon:"✈️"},
      ],
      L:Ldb, setL:setLdb, lMin:0, lMax:13,
      controlLabel:tr("sound intensity ratio (I / I₀)", "rapporto di intensità sonora (I / I₀)"),
      reading:L=>10*L, readingUnit:"dB",
      physical:L=>({value:Math.pow(10,L),suffix:tr("× the quietest audible sound", "× il suono più debole udibile")}),
      explored:expDb,
      conclusion:tr("Every +10 dB is another ×10 in intensity. A rock concert isn’t “a bit louder” than a lawnmower: it carries about 100× the sound energy.", "Ogni +10 dB è un altro ×10 di intensità. Un concerto rock non è “un po' più forte” di un tosaerba: porta circa 100× l'energia sonora."),
    },
    pH:{
      label:"pH", col:"#2060c0",
      formula:"pH = −log₁₀([H⁺])",
      items:[
        {name:tr("Battery acid", "Acido per batterie"),  val:1,  icon:"⚡"},
        {name:tr("Lemon juice", "Succo di limone"),   val:2,  icon:"🍋"},
        {name:tr("Coffee", "Caffè"),        val:5,  icon:"☕"},
        {name:tr("Pure water", "Acqua pura"),    val:7,  icon:"💧"},
        {name:tr("Baking soda", "Bicarbonato"),   val:9,  icon:"🧪"},
        {name:tr("Bleach", "Candeggina"),        val:13, icon:"🧴"},
      ],
      L:LpH, setL:setLpH, lMin:-6, lMax:6,
      controlLabel:tr("H⁺ concentration, relative to pure water", "concentrazione di H⁺, rispetto all'acqua pura"),
      reading:L=>7-L, readingUnit:"pH",
      physical:L=>({value:Math.pow(10,Math.abs(L)),
        suffix:L>0.05?tr("× more H⁺ ions than pure water", "× ioni H⁺ in più dell'acqua pura"):L<-0.05?tr("× fewer H⁺ ions than pure water", "× ioni H⁺ in meno dell'acqua pura"):tr("· exactly neutral, pure water", "· esattamente neutra, acqua pura")}),
      explored:expPh,
      conclusion:tr("Every pH unit down is another ×10 in acidity. Lemon juice at pH 2 against water at pH 7 isn’t 5 units worse: it has 100,000× more hydrogen ions.", "Ogni unità di pH in meno è un altro ×10 di acidità. Il succo di limone a pH 2 contro l'acqua a pH 7 non è 5 unità peggio: ha 100.000× più ioni idrogeno."),
    },
    richter:{
      label:"Richter", col:"#805010",
      formula:"M = log₁₀(A/A₀)",
      items:[
        {name:tr("Imperceptible", "Impercettibile"), val:1, icon:"😴"},
        {name:tr("Felt slightly", "Avvertito appena"),  val:3, icon:"😐"},
        {name:tr("Minor damage", "Danni lievi"),   val:5, icon:"🏠"},
        {name:tr("Major damage", "Danni gravi"),   val:7, icon:"🏚️"},
        {name:tr("Catastrophic", "Catastrofico"),   val:8, icon:"💥"},
        {name:tr("Chile 1960", "Cile 1960"),     val:9.5,icon:"🌍"},
      ],
      L:Lri, setL:setLri, lMin:0, lMax:10,
      controlLabel:tr("seismic amplitude ratio (A / A₀)", "rapporto di ampiezza sismica (A / A₀)"),
      reading:L=>L, readingUnit:tr("magnitude", "magnitudo"),
      physical:L=>({value:Math.pow(10,L),suffix:tr("× the ground movement of the smallest quake a standard seismograph registers (M = 0)", "× il movimento del terreno del più piccolo terremoto che un sismografo standard registra (M = 0)")}),
      explored:expRi,
      conclusion:tr("Each whole magnitude point is ×10 amplitude, and energy scales even faster (about ×31.6 per point). That is why a magnitude-8 quake is catastrophic while a magnitude-6 only damages buildings.", "Ogni punto intero di magnitudo è ×10 di ampiezza, e l'energia cresce ancora più in fretta (circa ×31,6 per punto). È per questo che un terremoto di magnitudo 8 è catastrofico mentre uno di magnitudo 6 danneggia soltanto gli edifici."),
    },
  }

  const sc=scales[scale]
  const maxVal=scale==="pH"?14:scale==="richter"?10:140
  const readingVal=sc.reading(sc.L)
  const phys=sc.physical(sc.L)
  const nearest=sc.items.reduce((best,it)=>{
    const d=Math.abs(it.val-readingVal)
    return(!best||d<best.d)?{...it,d}:best
  },null)
  const energyRi=scale==="richter"?Math.pow(10,1.5*sc.L):null


  // Pi watched this question in silence before. A miss now brings a real
  // hand on the first attempt, because a second blind guess teaches nothing.
  const pi = useCoachCompanion({ dark, wrongThreshold: 1 })

  return <>
    <CoachTakeover {...pi.takeoverProps}/>
    <SlideIntro dark={dark} beats={[
      {mood:"idle",eyebrow:"Coach Pi",
       text:tr("Decibels, pH, Richter. Three fields that never talk to each other, all squashing a huge range the same way.", "Decibel, pH, Richter. Tre campi che non si parlano mai, e che schiacciano tutti un intervallo enorme nello stesso modo.")},
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={pal.sage}>{tr(<>Log Scales</>, <>Scale logaritmiche</>)}</SlideEyebrow>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",fontWeight:700,color:pal.ink,marginBottom:"0.3rem"}}>{tr(<>
        Some things are too big for ordinary numbers.
      </>, <>Alcune cose sono troppo grandi per i numeri normali.</>)}</div>
      {/* "TAMES THE INFINITE" is larger than what the slide does. The range
          it handles is wide, not infinite, and the slide's own first example
          is a factor of ten billion between a whisper and a jet engine. The
          heading says the thing that is actually true and is the point. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.9rem,8vw,2.6rem)",fontWeight:800,letterSpacing:"-0.015em",
        color:pal.sageT,lineHeight:1.18,marginBottom:"0.7rem"}}>{tr(<>
        A log scale makes them fit on one page.
      </>, <>Una scala logaritmica le fa stare su una pagina.</>)}</div>
      {/* THE THREAD: one quiet line saying where the reader has just come from.
          Every chapter wears the same shape for it, so it reads as a hand-off
          rather than as the first sentence of the lesson. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.24rem,4vw,1.34rem)",
        fontWeight:500,color:pal.ink,lineHeight:1.6,
        marginTop:"0.75rem",marginBottom:"1rem",
        padding:"0.85rem 1rem",borderRadius:14,
        borderLeft:`5px solid ${pal.sand}`,
        background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>{tr(<>
        Change of base let you carry a count from one base into another without losing it. Now put
        the count to a different job altogether: squeezing a range too wide to draw.
      </>, <>Il cambio di base ti ha permesso di portare un conteggio da una base all'altra senza perderlo. Ora usa il conteggio per uno scopo del tutto diverso: schiacciare un intervallo troppo ampio per essere disegnato.</>)}</div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
        color:pal.ink,lineHeight:1.85,marginBottom:"0.8rem"}}>{tr(<>
        A whisper and a jet engine differ in intensity by a factor of{" "}
        <strong style={{color:pal.sageT}}>10,000,000,000</strong>.
        Plot that on a straight line and the whisper is invisible.
      </>, <>Un sussurro e un motore a reazione differiscono in intensità di un fattore <strong style={{color:pal.sageT}}>10.000.000.000</strong>. Mettilo su una retta normale e il sussurro è invisibile.</>)}</div>
      {/* Two words instead of a paragraph: the two cards under the dial
          already show, live and side by side, what a described drag would
          only promise. */}
      <div style={{marginBottom:"0.9rem"}}>
        <DoPill dark={dark} col={pal.sage}>{tr(<>Sweep a dial</>, <>Fai girare una manopola</>)}</DoPill>
      </div>
    </motion.div>

    {/* Scale selector */}
    <div style={{display:"flex",gap:"0.5rem",marginBottom:"0.8rem"}}>
      {Object.entries(scales).map(([k,{label,col}])=>(
        <motion.button key={k} whileTap={{scale:0.97}}
          onClick={()=>setScale(k)}
          style={{flex:1,padding:"0.65rem 0.5rem",borderRadius:12,cursor:"pointer",
            border:`2px solid ${scale===k?col:pal.bdr}`,
            background:scale===k?dark?`${col}28`:`${col}12`:"transparent",
            fontFamily:"'Fraunces',serif",fontSize:"1.12rem",fontWeight:scale===k?700:400,
            color:TXT(scale===k?col:pal.ink2, dark),transition:"all 0.2s"}}>
          {label}
        </motion.button>
      ))}
    </div>

    <motion.div key={scale} initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
      style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",
        boxShadow:dark?`0 4px 24px ${sc.col}30`:`0 4px 18px ${sc.col}18`}}>
      {/* The decibel definition, ten times the base-10 log of the intensity
          ratio, is the whole mathematical object of this panel, so it leads
          at hero size with a small eyebrow saying which scale it defines,
          rather than sitting at 0.92rem under its own bar labels. */}
      <div style={{background:sc.col,padding:"0.8rem 1.2rem"}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
          letterSpacing:"0.13em",textTransform:"uppercase",color:"#fff",
          marginBottom:"0.2rem"}}>{tr(<>how the reading is defined</>, <>come è definita la lettura</>)}</div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.45rem, 5.6vw, 1.95rem)",
          color:"#fff",fontWeight:800,letterSpacing:"-0.015em",lineHeight:1.25,
          overflowWrap:"anywhere"}}>{sc.formula}</div>
      </div>
      <div className="kaus-cardx" style={{padding:"1rem 1.1rem",
        background:dark?`${sc.col}0e`:`${sc.col}07`,
        borderRight: `2px solid ${sc.col}`, borderBottom: `2px solid ${sc.col}`, borderLeft: `2px solid ${sc.col}`,borderTop:"none"}}>
        {/* Bar chart of scale items: the one nearest the dial lights up */}
        <div style={{display:"flex",flexDirection:"column",gap:"0.45rem",marginBottom:"0.9rem"}}>
          {sc.items.map(({name,val,icon})=>{
            const pct=val/maxVal
            const isNear=nearest&&nearest.name===name&&nearest.d<maxVal*0.05
            return(
              <div key={name} style={{display:"grid",
                gridTemplateColumns:"24px 1fr auto auto",
                alignItems:"center",gap:"0.5rem",padding:"0.15rem 0.3rem",borderRadius:6,
                background:isNear?dark?`${sc.col}22`:`${sc.col}14`:"transparent",
                transition:"background 0.2s"}}>
                <span style={{fontSize:"1.12rem",textAlign:"center"}}>{icon}</span>
                <div style={{height:18,borderRadius:6,overflow:"hidden",
                  background:dark?"rgba(255,255,255,0.07)":"rgba(0,0,0,0.07)"}}>
                  <motion.div
                    initial={{width:0}}
                    animate={{width:`${pct*100}%`}}
                    transition={{type:"spring",stiffness:80,damping:18,delay:0.05}}
                    style={{height:"100%",background:sc.col,borderRadius:6,opacity:isNear?1:0.6}}/>
                </div>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.12rem",
                  color:TXT(isNear?sc.col:pal.ink, dark),fontWeight:isNear?700:400,minWidth:96,textAlign:"right",lineHeight:1.3}}>{name}</div>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
                  color:TXT(sc.col, dark),fontWeight:700,minWidth:38,textAlign:"right"}}>{val}</div>
              </div>
            )
          })}
        </div>

        {/* The dial: drag the physical quantity, watch the compact reading
            keep pace */}
        <div style={{borderRadius:12,overflow:"hidden",border:`1.5px solid ${sc.col}44`}}>
          <div style={{padding:"0.6rem 0.9rem",background:dark?`${sc.col}20`:`${sc.col}10`,
            fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:600,
            color:pal.ink,lineHeight:1.5}}>
            {sc.controlLabel}
          </div>
          <div style={{padding:"1rem 0.9rem",background:dark?`${sc.col}0c`:`${sc.col}06`}}>
            <RangeSlider value={sc.L} min={sc.lMin} max={sc.lMax} step={0.05} onChange={sc.setL} color={sc.col} dark={dark} pulse
              ariaLabel={sc.controlLabel} valueText={`${sc.L.toFixed(2)}`}/>
            {/* Two fixed columns gave each readout about 105px at 360, so
                "THE LOG-SCALE READING" came out one word per line over the
                number it belongs to. They sit side by side where there is
                room and stack where there is not. */}
            <div style={{display:"grid",
              gridTemplateColumns:"repeat(auto-fit,minmax(min(140px,100%),1fr))",
              gap:"0.7rem",marginTop:"0.9rem"}}>
              <div style={{textAlign:"center",padding:"0.6rem 0.4rem",borderRadius:12,
                background:dark?"rgba(255,255,255,0.05)":"rgba(0,0,0,0.03)"}}>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",color:pal.ink2,fontWeight:700,
                  textTransform:"uppercase",letterSpacing:"0.05em"}}>{tr(<>the raw number</>, <>il numero grezzo</>)}</div>
                <motion.div key={fmtRatio(phys.value)} initial={{scale:1.14}} animate={{scale:1}}
                  transition={{type:"spring",stiffness:420,damping:18}}
                  style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",fontWeight:800,color:pal.ink,lineHeight:1.2}}>
                  {fmtRatio(phys.value)}
                </motion.div>
                {/* This line is what the raw number is measured AGAINST, so
                    without it the figure means nothing. */}
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink2,lineHeight:1.45}}>{phys.suffix}</div>
              </div>
              <div style={{textAlign:"center",padding:"0.6rem 0.4rem",borderRadius:12,
                background:dark?`${sc.col}22`:`${sc.col}12`}}>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",color:TXT(sc.col, dark),fontWeight:700,
                  textTransform:"uppercase",letterSpacing:"0.05em"}}>{tr(<>the log-scale reading</>, <>la lettura in scala logaritmica</>)}</div>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",fontWeight:800,color:TXT(sc.col, dark),lineHeight:1.2}}>
                  {readingVal.toFixed(1)} {sc.readingUnit}
                </div>
                {/* The figure is measured against the same M = 0 quake the
                    card beside it uses as its baseline, and it says so. "the
                    energy" with no second thing named leaves the figure with
                    no referent at all. */}
                {energyRi!==null&&<div style={{fontFamily:"'Fraunces',serif",fontSize:"1.12rem",color:pal.ink2,lineHeight:1.45}}>≈ {fmtRatio(energyRi)}{tr(<>× that M = 0 quake’s energy</>, <>× l'energia di quel terremoto con M = 0</>)}</div>}
              </div>
            </div>
            <div style={{marginTop:"0.6rem",textAlign:"center",fontFamily:"'Fraunces',serif",
              fontSize:"1.2rem",color:pal.ink2,minHeight:"1.4em"}}>
              {nearest&&nearest.d<maxVal*0.08
                ? <>≈ {nearest.icon} {nearest.name}</>
                : tr("Keep going. Familiar things are sitting in here somewhere.", "Continua. Qui dentro da qualche parte ci sono cose familiari.")}
            </div>
          </div>
          {sc.explored&&(
            <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
              style={{padding:"0.8rem 0.9rem",
                background:dark?`${sc.col}18`:`${sc.col}0c`,borderTop:`1.5px solid ${sc.col}44`,
                fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
                color:pal.ink,lineHeight:1.75}}>
              💡 {sc.conclusion}
            </motion.div>
          )}
        </div>
      </div>
    </motion.div>

    {/* What the scale dial changes, what to watch, and what it proves. */}

    {/* ── The product rule from the laws slide in a different hat ─────────────
        The question below is answered fastest by subtracting two readings and
        reading the result as a ratio, so that connection is taught here,
        before it is needed, rather than only after the question in the
        closing card. */}
    <div style={{borderRadius:16,overflow:"hidden",marginBottom:"0.95rem",
      border:`2px solid ${pal.sage}`,
      boxShadow:dark?`0 8px 30px ${pal.sage}22`:`0 6px 22px ${pal.sage}18`}}>
      <div className="kaus-cardx" style={{padding:"0.85rem 1.1rem",background:dark?`${pal.sage}16`:`${pal.sage}0b`}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
          letterSpacing:"0.12em",textTransform:"uppercase",color:pal.sageT,marginBottom:"0.4rem"}}>{tr(<>
          How to read any log scale
        </>, <>Come leggere qualunque scala logaritmica</>)}</div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",fontWeight:800,
          color:pal.ink,lineHeight:1.32}}>{tr(<>
          A gap between two readings is a ratio between two realities.
        </>, <>Uno scarto tra due letture è un rapporto tra due realtà.</>)}</div>
      </div>
      <div className="kaus-cardx" style={{padding:"0.9rem 1.1rem",background:dark?"rgba(0,0,0,0.16)":"rgba(255,255,255,0.96)"}}>
        <div style={{textAlign:"center",padding:"0.85rem",borderRadius:12,marginBottom:"0.8rem",
          background:dark?`${pal.sage}14`:`${pal.sage}09`,border:`1.5px solid ${pal.sage}`}}>
          <div className="kaus-nowrap-wide" style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.3rem,6.1vw,1.7rem)",fontWeight:800,
            color:pal.ink,lineHeight:1.35}}>{tr(<>
            log A − log B = log(<span style={{color:pal.sageT}}>A/B</span>)
          </>, <>log A − log B = log(<span style={{color:pal.sageT}}>A/B</span>)</>)}</div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink2,marginTop:"0.3rem"}}>{tr(<>
            the quotient rule with a day job
          </>, <>la proprietà del quoziente con un lavoro vero</>)}</div>
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.7,
          marginBottom:"0.6rem"}}>{tr(<>
          So you never need the two readings on their own. Subtract and you are holding the log
          of the ratio, which is the only thing anybody wanted.
        </>, <>Quindi non ti servono mai le due letture da sole. Sottrai e hai in mano il logaritmo del rapporto, che è l'unica cosa che qualcuno volesse.</>)}</div>
        {/* THREE SCALES, THREE RULES, ONE PARAGRAPH. Richter, decibels and pH
            each got a clause, and the reader had to hold all three in their
            head to notice that they are the same rule with two small twists.
            Side by side the twist is the whole point and takes no explaining:
            one puts a 10 in front, one puts a minus. */}
        <div style={{display:"flex",flexDirection:"column",gap:"0.45rem",marginBottom:"0.8rem"}}>
          {[["Richter","🌍",tr("the reading IS the base-10 log", "la lettura È il logaritmo in base 10"),tr("a difference of 3 is a factor of 1000", "una differenza di 3 è un fattore 1000")],
            [tr("Decibels", "Decibel"),"🔊",tr("a 10 bolted in front", "con un 10 attaccato davanti"),tr("it takes 30 units to reach ×1000", "servono 30 unità per arrivare a ×1000")],
            ["pH","🧪",tr("the same log with a minus sign", "lo stesso logaritmo con un segno meno"),tr("one step UP divides the hydrogen count by 10", "un passo IN SU divide il numero di ioni idrogeno per 10")]]
            .map(([name,icon,twist,rule])=>(
            <div key={name} style={{display:"flex",gap:"0.7rem",alignItems:"flex-start",
              borderRadius:12,padding:"0.6rem 0.8rem",
              border:`1.5px solid ${pal.sage}3a`,
              background:dark?"rgba(255,255,255,0.03)":"rgba(255,255,255,0.55)"}}>
              <span aria-hidden="true" style={{fontSize:"1.2rem",lineHeight:1.2,flexShrink:0}}>{icon}</span>
              <div style={{minWidth:0}}>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:700,
                  color:pal.sageT,lineHeight:1.25}}>
                  {name} <span style={{fontWeight:400,color:pal.ink2}}>· {twist}</span>
                </div>
                <div style={{fontSize:"1.12rem",color:pal.ink,lineHeight:1.5,
                  marginTop:"0.15rem"}}>{rule}</div>
              </div>
            </div>
          ))}
        </div>
        {/* One per row, step on the left and factor on the right. Three
            chips auto-fitting at 150px give two on the first row and one
            alone on the second with the right half of it empty, and the
            three are a set that has to read as one. A full-width row also
            lets "+2 steps" sit on one line at any width. */}
        <div style={{display:"grid",gridTemplateColumns:"1fr",gap:"0.5rem",
          marginBottom:"0.8rem"}}>
          {[
            // "×10 the quantity" wrapped to three lines and left the first
            // chip taller than the two beside it. All three carry the bare
            // factor; what it is a factor OF is in the paragraph above.
            {col:pal.warm,g:tr("+1 step", "+1 passo"),r:"×10"},
            {col:pal.sage,g:tr("+2 steps", "+2 passi"),r:"×100"},
            {col:pal.sand,g:tr("+3 steps", "+3 passi"),r:"×1000"},
          ].map(({col,g,r})=>(
            <div key={g} style={{borderRadius:12,padding:"0.6rem 1rem",
              display:"flex",alignItems:"baseline",justifyContent:"space-between",gap:"0.9rem",
              border:`2px solid ${col}`,background:dark?`${col}12`:`${col}08`}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,
                color:pal.ink2}}>{g}</div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",fontWeight:800,color:TXT(col, dark)}}>{r}</div>
            </div>
          ))}
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.7,
          paddingTop:"0.6rem",borderTop:`1px solid ${pal.bdr}`}}>{tr(<>
          This is why a log scale is worth the confusion it causes. Equal distances along it mean
          equal multiplying factors, so <strong style={{color:pal.warmT}}>a whisper and a jet engine can share one axis</strong> and the
          whisper is still visible.
        </>, <>È per questo che una scala logaritmica vale la confusione che causa. Distanze uguali lungo di essa vogliono dire fattori moltiplicativi uguali, quindi <strong style={{color:pal.warmT}}>un sussurro e un motore a reazione possono condividere un asse</strong> e il sussurro si vede ancora.</>)}</div>
      </div>
    </div>

    {!anyExplored
      ? <div style={{padding:"0.8rem 1rem",borderRadius:12,background:dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.02)",
          border:`1px solid ${pal.bdr}`,fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink2,textAlign:"center"}}>{tr(<>
          Run one dial end to end and this unlocks.
        </>, <>Porta una manopola da un estremo all'altro e questo si sblocca.</>)}</div>
      /* The prompt separates the formula, the two amplitudes and the question
         instead of carrying all three in one run-on line at one weight. */
      : <MCQ dark={dark}
          topic={tr("Difference as a ratio", "Una differenza come rapporto")}
          accent={"#805010"}
          flavour="trap"
          // Pi's tip does not tell the reader to hand back the gap rather
          // than the ratio, which would separate the correct option from its
          // decoy before the options have been read.
          coachTip={tr("Both amplitudes carry the same A₀. That cancellation is why the formula is shaped this way.", "Entrambe le ampiezze portano lo stesso A₀. Quella cancellazione è il motivo per cui la formula ha questa forma.")}
          q={<>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.85rem",fontWeight:800,
              color:TXT("#805010", dark),lineHeight:1.25,marginBottom:"0.5rem"}}>{tr(<>M = log₁₀(A / A₀)</>, <>M = log₁₀(A / A₀)</>)}</div>
            <div style={{display:"flex",flexWrap:"wrap",gap:"0.5rem",marginBottom:"0.6rem"}}>
              {[tr("quake A: 500 × A₀", "terremoto A: 500 × A₀"),tr("quake B: 50,000 × A₀", "terremoto B: 50.000 × A₀")].map(t=>(
                <span key={t} style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,
                  color:pal.ink2,padding:"0.3rem 0.75rem",borderRadius:999,
                  border:`1.5px solid ${pal.bdr}`,background:dark?"#1a1714":"#fff"}}>{t}</span>
              ))}
            </div>
            <div style={{fontSize:"1.3rem",fontWeight:700,color:pal.ink,lineHeight:1.5}}>{tr(<>
              What is the <b style={{color:TXT("#805010", dark)}}>difference in magnitude</b> between them?
            </>, <>Qual è la <b style={{color:TXT("#805010", dark)}}>differenza di magnitudo</b> tra loro?</>)}</div>
          </>}
          options={["2","100","3","4.7"]}
      wrongNotes={[
        null,
        tr("100 is the ratio between the two amplitudes, 50,000 against 500. The magnitude is the log of that ratio, and log₁₀(100) is 2.", "100 è il rapporto tra le due ampiezze, 50.000 contro 500. La magnitudo è il logaritmo di quel rapporto, e log₁₀(100) è 2."),
        tr("A factor of 100 is two steps of ten, not three. Count them: 500 × 10 × 10 = 50,000.", "Un fattore 100 sono due passi da dieci, non tre. Contali: 500 × 10 × 10 = 50.000."),
        tr("That is roughly the magnitude of the bigger quake on its own. The question asks for the gap between the two readings, which is the log of their ratio.", "Quella è circa la magnitudo del terremoto più grande da solo. La domanda chiede la distanza tra le due letture, che è il logaritmo del loro rapporto."),
      ]}
          correct={0}
          explanation={<>
            <ExFormula dark={dark} accent={"#805010"} formula={tr("log₁₀(50,000 / 500) = log₁₀(100) = 2", "log₁₀(50.000 / 500) = log₁₀(100) = 2")}
              caption={<>{tr(<>Subtracting the two magnitudes is the same as taking the log of their ratio, so you never needed either magnitude on its own.</>, <>Sottrarre le due magnitudo è lo stesso che prendere il logaritmo del loro rapporto, quindi non ti è mai servita nessuna delle due magnitudo da sola.</>)}</>}/>
            <ExNote dark={dark} accent={pal.warm} label={tr("Why 100 is on the list", "Perché 100 è nella lista")}>
              {tr(<><strong>100</strong> is the ratio itself, left un-logged. That is precisely the confusion a log scale exists to prevent: 100 times the shaking is 2 points of magnitude.{" "}
              <strong>4.7</strong> is quake B’s own magnitude, log₁₀(50,000), which answers a question nobody asked.
            </>, <><strong>100</strong> è il rapporto stesso, senza logaritmo. È proprio la confusione che una scala logaritmica esiste per evitare: 100 volte lo scuotimento sono 2 punti di magnitudo. <strong>4,7</strong> è la magnitudo del terremoto B da solo, log₁₀(50.000), che risponde a una domanda che nessuno ha fatto.</>)}</ExNote>
          </>}
          takeaway={<>{tr(<>On any log scale, subtract the readings and you get the log of the ratio for free. That is the quotient rule doing real work, and it is why scientists quote differences rather than values.</>, <>Su qualunque scala logaritmica, sottrai le letture e ottieni gratis il logaritmo del rapporto. È la proprietà del quoziente quella davvero utile, ed è per questo che gli scienziati citano differenze invece di valori.</>)}</>}
          hint={tr("Some of these options are sizes of shaking. The rest are positions on the magnitude scale. Sort them into those two piles, then check which pile the question asked for.", "Alcune di queste opzioni sono grandezze dello scuotimento. Le altre sono posizioni sulla scala delle magnitudo. Dividile in quei due mucchi, poi controlla quale mucchio chiedeva la domanda.")}
          onAnswer={v=>{if(v){pi.clearWrong();setAns(true)}else{pi.bumpWrong(tr("100 is how many times harder the ground shook, not how many points apart the two readings are. A log scale exists to keep those two numbers different.", "100 è quante volte più forte ha tremato il terreno, non quanti punti distano le due letture. Una scala logaritmica esiste per tenere diversi quei due numeri."))}}}
        />}
    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.11)",
        border:`1.5px solid ${pal.sage}`,fontSize:"1.2rem",color:pal.ink,lineHeight:1.85}}>
        {tr(<><b style={{color:pal.sageT}}>Differences on a log scale are ratios in reality.</b> +20 dB
        means ×100 in intensity, and a magnitude gap of 2 means 100 times the shaking. Every log
        scale ever built is the same trade you made on slide two, sold to the public as a unit.
      </>, <><b style={{color:pal.sageT}}>Le differenze su una scala logaritmica sono rapporti nella realtà.</b> +20 dB vuol dire ×100 di intensità, e uno scarto di magnitudo di 2 vuol dire 100 volte lo scuotimento. Ogni scala logaritmica mai costruita è lo stesso scambio che hai fatto nella seconda slide, venduto al pubblico come unità di misura.</>)}</div>
      <SlideVerdict dark={dark}/>
{/* THE LONGEST BADGE IN THE APP, at 138 characters against a median of
          65, and fifty of them were a parenthesis explaining the pH case
          that the card above states in its own row: "pH, the same log with
          a minus sign, one step UP divides the hydrogen count by 10". A
          badge is the line you carry out of the slide, so the exception is
          named and not re-argued. */}
      <LevelBadge dark={dark} label={tr("log A − log B = log(A/B) · +1 step = ×base (pH: ÷) · equal distance means equal factor", "log A − log B = log(A/B) · +1 passo = ×base (pH: ÷) · uguale distanza vuol dire uguale fattore")}/>
      <Next dark={dark} onClick={next} label={tr("One formula for everything that grows →", "Una formula per tutto quello che cresce →")}/>
    </motion.div>}
  </>
}

function Log_S8({next,dark,onGoToPractice}){
  const pal=P(dark)
  // See the note beside the card below this slide’s route.
  const [walked, setWalked] = useState(false)
  const[type,setType]=useState("growth")
  useEffect(()=>{return piPresence("exploring",7000)},[])

  // ── The growth/decay toggle asks before it answers ──────────────────────────
  // A toggle that redraws the same two curves with k's sign flipped, under a
  // note that has already announced the verdict, reveals nothing that was
  // hidden: the picture confirms a sentence instead of settling a question.
  // The reader is dealt both settings, same A₀, same |k|, same straight line
  // through the start at the same starting rate, and has to say WHICH of the
  // two ends up further from that line at t = 10 and by HOW MUCH. Both
  // settings are theirs to look at while they decide, because the picture is
  // the explanation and withholding it leaves the slide examining a reader
  // on something it has not shown them. What the commitment opens is the
  // MEASUREMENT: the bracket across the gap and the number under it. The
  // intuition worth getting wrong is symmetry: +k and −k look like mirror
  // images and are not, because the curve going down is pinned between the
  // line and zero while the curve going up has nothing above it.
  const[pickWhich,setPickWhich]=useState(null)   // growth, decay or same
  const[pickGap,setPickGap]=useState(null)       // index into GAP_OPTS
  const[committed,setCommitted]=useState(false)
  // The slide's closing summary and its Next used to be wrapped in a gate
  // whose condition was the literal `true`. The gate the slide actually has
  // is the commitment below, so that is what opens them.
  const ok=committed

  const K=0.15, T=10
  const k = type==="growth"?K:-K
  const col=type==="growth"?pal.sage:"#c83030"

  // The two numbers the whole call is about, at t = 10:
  //   growth  e^(+1.5) = 4.4817 against a line at 1 + 1.5 = 2.50  → gap 1.982
  //   decay   e^(−1.5) = 0.2231 against a line at 1 − 1.5 = −0.50 → gap 0.723
  const expEndV=Math.exp(k*T)
  const linEndV=1+k*T
  const gapNow=expEndV-linEndV
  const GAP_OPTS=[
    {v:"0.7", note:tr("about three quarters of the starting amount", "circa tre quarti della quantità iniziale")},
    {v:"2",   note:tr("about twice the starting amount", "circa il doppio della quantità iniziale")},
    {v:"4.5", note:tr("about four and a half times the starting amount", "circa quattro volte e mezzo la quantità iniziale")},
  ]
  const GAP_RIGHT=1
  const callOk = pickWhich==="growth" && pickGap===GAP_RIGHT

  // The frame. Scaling everything by yTop and clamping the decay straight
  // line at +0.01 draws a lie: the line 1 − 0.15t is worth −0.5 at t = 10 and
  // that negative value IS the point being made, so the decay frame runs from
  // −0.7 to 1.15 and the line is allowed to cross the axis. Growth runs 0 to
  // 4.75, which clears e^1.5 = 4.4817 by a quarter of a unit.
  const W=300, H=170
  const PL=34, PR=14, PT=12, PB=18
  const yHi=type==="growth"?4.75:1.15
  const yLo=type==="growth"?0:-0.7
  const gx=t=>PL+t/T*(W-PL-PR)
  const gy=v=>PT+(yHi-v)/(yHi-yLo)*(H-PT-PB)

  const expPts=Array.from({length:64},(_,i)=>{
    const t=i/63*T
    return{x:gx(t),y:gy(Math.exp(k*t))}
  })
  const linPts=[{x:gx(0),y:gy(1)},{x:gx(T),y:gy(linEndV)}]
  const toPath=pts=>pts.map((p,i)=>`${i===0?"M":"L"}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ")
  const doublingTime=(Math.log(2)/Math.abs(k)).toFixed(1)

  const gate=useSlideTally()
  const commit=()=>{
    if(committed||pickWhich===null||pickGap===null)return
    setCommitted(true)
    // The gate takes one commitment and locks, so it reports that one
    // attempt whichever way it went; without this the SlideVerdict below is
    // a component that can never render on this slide.
    record(gate.id,{firstTry:callOk,tries:1})
    playSound(callOk?"discover":"wrong")
  }

  // Real-world examples
  const examples={
    growth:[
      {icon:"🦠",label:tr("Bacteria", "Batteri"),desc:tr("Double every 20 min. After 10h: 2³⁰ = 1 billion.", "Raddoppiano ogni 20 min. Dopo 10 ore: 2³⁰ = 1 miliardo.")},
      {icon:"💰",label:tr("Compound interest", "Interesse composto"),desc:tr("7% per year. Doubles every 10 years (Rule of 72).", "7% all'anno. Raddoppia ogni 10 anni (regola del 72).")},
      {icon:"🌡️",label:tr("CO₂ in atmosphere", "CO₂ nell'atmosfera"),desc:tr("Growing exponentially since the industrial revolution.", "Cresce in modo esponenziale dalla rivoluzione industriale.")},
    ],
    decay:[
      {icon:"☢️",label:tr("Carbon-14", "Carbonio-14"),desc:tr("Half-life 5,730 years. Used to date ancient artefacts.", "Tempo di dimezzamento 5.730 anni. Usato per datare i reperti antichi.")},
      {icon:"💊",label:tr("Medicine in body", "Farmaci nel corpo"),desc:tr("Concentration halves every few hours, which is why you dose regularly.", "La concentrazione si dimezza ogni poche ore, ed è per questo che si prendono le dosi a intervalli regolari.")},
      {icon:"🔊",label:tr("Sound in a hall", "Il suono in una sala"),desc:tr("Reverberation dies by a fixed fraction every second, so a hall is rated by how long 60 dB of it takes to fade.", "Il riverbero muore di una frazione fissa ogni secondo, quindi una sala si valuta da quanto ci mettono 60 dB a svanire.")},
    ],
  }

  return <>
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:tr("Growth proportional to what is already there. That one sentence is where e comes from, and it is why the same curve fits bacteria and money.", "Una crescita proporzionale a quello che c'è già. Da quella sola frase viene e, ed è per questo che la stessa curva va bene per i batteri e per i soldi.") },
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={pal.sand}>{tr(<>Exponential Models</>, <>Modelli esponenziali</>)}</SlideEyebrow>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",fontWeight:700,color:pal.ink,marginBottom:"0.3rem"}}>{tr(<>
        Whenever growth is proportional to current size,
      </>, <>Ogni volta che la crescita è proporzionale alla grandezza attuale,</>)}</div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.9rem,8vw,2.6rem)",fontWeight:800,letterSpacing:"-0.015em",
        color:pal.warmT,lineHeight:1.18,marginBottom:"0.7rem"}}>{tr(<>
        e appears. Always.
      </>, <>compare e. Sempre.</>)}</div>
      {/* No bullets here saying that bacteria, money and radioactive atoms
          each change in proportion to their current size: the three example
          cards further down this same slide say it with numbers attached, and
          the opening line above already carries the premise. This slide gains
          a commitment gate below and must not get longer for it. */}
    </motion.div>

    {/* Formula breakdown */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.15}}
      style={{borderRadius:12,overflow:"hidden",marginBottom:"0.9rem",
        boxShadow:dark?"0 4px 24px rgba(0,0,0,0.4)":"0 4px 18px rgba(0,0,0,0.1)"}}>
      <div className="kaus-cardx" style={{background:pal.warmF,padding:"1rem 1.3rem",textAlign:"center"}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",
          color:"#fff",fontWeight:700,letterSpacing:"0.1em",
          textTransform:"uppercase",marginBottom:"0.3rem"}}>{tr(<>one formula for all of it</>, <>una formula per tutto</>)}</div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.75rem,7.2vw,2.3rem)",
          color:"#fff",fontWeight:800,letterSpacing:"-0.01em",lineHeight:1.2}}>
          A(t) = A₀ · e<sup style={{fontSize:"1.3rem"}}>kt</sup>
        </div>
      </div>
      {/* A FOUR-CELL GLOSSARY SAT UNDER THE FORMULA — A(t) "amount at time
          t", A₀ "starting amount", k "rate", t "time", four symbols to
          file away before anything had been done with any of them. Simone's
          rule for this project: no handing over, ask why first. The letters
          are not hidden; they are named inside the sentence that says what
          the formula is doing, which is also where the only interesting one
          lives. Because three of the four are obvious once the fourth is
          understood: k is the whole model. */}
      {/* THE THREAD: a quiet hand-off from the slide before, kept out of the
          paragraph below so neither of them reads as a wall. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.24rem,4vw,1.34rem)",
        fontWeight:500,color:pal.ink,lineHeight:1.6,
        marginTop:"0.75rem",marginBottom:"1rem",
        padding:"0.85rem 1rem",borderRadius:14,
        borderLeft:`5px solid ${pal.sand}`,
        background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>{tr(<>
        Decibels, pH, Richter: each one was a logarithm of a ratio, a count standing in for a
        quantity. Turn that round one last time.
      </>, <>Decibel, pH, Richter: ognuno era il logaritmo di un rapporto, un conteggio al posto di una quantità. Giralo un'ultima volta.</>)}</div>
      <div className="kaus-cardx" style={{padding:"0.9rem 1.1rem",
        background:dark?"rgba(200,80,20,0.11)":"rgba(200,80,20,0.04)",
        borderRight:`2px solid ${pal.warm}`, borderBottom:`2px solid ${pal.warm}`,
        borderLeft:`2px solid ${pal.warm}`, borderTop:"none",
        fontSize:"1.3rem",color:pal.ink,lineHeight:1.72}}>
        <ExBeats dark={dark} accent={pal.warm} beats={[
          {k:tr("Read it as a sentence", "Leggila come una frase"), read:<>{tr(<>You start with{" "}
            <b style={{fontFamily:"'DM Mono',monospace",color:pal.warmT}}>A₀</b> of the stuff, you
            wait <b style={{fontFamily:"'DM Mono',monospace",color:pal.sandT}}>t</b> of time,
            and <b style={{fontFamily:"'DM Mono',monospace",color:TXT("#e06020", dark)}}>A(t)</b>{" "}
            is what is left or what has piled up.</>, <>Parti con <b style={{fontFamily:"'DM Mono',monospace",color:pal.warmT}}>A₀</b> della cosa, aspetti un tempo <b style={{fontFamily:"'DM Mono',monospace",color:pal.sandT}}>t</b>, e <b style={{fontFamily:"'DM Mono',monospace",color:TXT("#e06020", dark)}}>A(t)</b> è quello che resta o quello che si è accumulato.</>)}</>},
          {k:tr("Only one letter carries information", "Solo una lettera porta informazione"), read:<>
            {tr(<><b style={{fontFamily:"'DM Mono',monospace",color:TXT(pal.sage, dark)}}>k</b>: how
            hard the thing pulls on itself. Positive and it grows, negative and it decays.</>, <><b style={{fontFamily:"'DM Mono',monospace",color:TXT(pal.sage, dark)}}>k</b>: quanto forte la cosa tira su se stessa. Positiva e cresce, negativa e decade.</>)}</>},
          {k:tr("And its size is how far the scale reaches", "E la sua grandezza è fin dove arriva la scala"), read:<>{tr(<>From bacteria doubling in twenty minutes to
            uranium halving in four billion years. Same formula for both.</>, <>Dai batteri che raddoppiano in venti minuti all'uranio che si dimezza in quattro miliardi di anni. Stessa formula per entrambi.</>)}</>},
        ]}/>
      </div>
    </motion.div>


    {/* A route: the way on names where it goes, one beat fills the
        screen, and nothing waits below the fold. */}
    <Path stack dark={dark} col={pal.sand} beats={[
      {node:<>
    {/* Toggle + graph */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}
      style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",
        boxShadow:dark?`0 4px 24px ${col}30`:`0 4px 18px ${col}18`}}>
      {/* Both settings are open from the first frame. Padlocked until a
          commitment, these two were a control with no stated way to unlock
          it, sitting over a frame that held nothing but a dashed comparison
          line: the reader was shut out of the instrument the question below
          is asked about. */}
      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr"}}>
        {[{k:"growth",label:tr("📈 Growth", "📈 Crescita")},
          {k:"decay",label:tr("📉 Decay", "📉 Decadimento")}].map(({k:kt,label})=>(
          <button key={kt} onClick={()=>{if(type!==kt){setType(kt);playSound("tick")}}}
            style={{padding:"0.75rem",borderTop: "none", borderRight: "none", borderLeft: "none",
              cursor:"pointer",
              background:type===kt
                ?dark?`${col}30`:`${col}15`
                :dark?"rgba(255,255,255,0.03)":"rgba(0,0,0,0.02)",
              borderBottom:`3px solid ${type===kt?col:pal.bdr}`,
              fontFamily:"'Fraunces',serif",fontSize:"1.12rem",fontWeight:type===kt?700:400,
              color:TXT(type===kt?col:pal.ink2, dark),transition:"all 0.2s"}}>
            {label}
          </button>
        ))}
      </div>

      {/* The two curve names are an HTML legend, not SVG <text> positioned by
          clamped ternaries at the right edge: it reads at full size on a
          phone, it names the dashed line properly instead of calling it
          "linear", and it frees the right edge of the frame for the gap
          bracket. */}
      <div style={{display:"flex",flexWrap:"wrap",gap:"0.5rem 1.1rem",
        padding:"0.6rem 1rem",alignItems:"center",
        background:dark?"rgba(0,0,0,0.15)":"rgba(250,247,242,0.8)",
        borderBottom:`1px solid ${pal.bdr}`}}>
        {/* Both lines on the frame are named here, the model curve included:
            it is drawn from the first frame, and a key missing the one curve
            the slide is about reads as though the frame were unfinished. */}
        {[{c:col,dash:false,t:<>{tr(<>A₀ · e<sup>kt</sup>, the model</>, <>A₀ · e<sup>kt</sup>, il modello</>)}</>},
          {c:dark?"rgba(255,255,255,0.45)":"rgba(0,0,0,0.35)",dash:true,
           t:<>{tr(<>1 + kt, the straight line through the same start</>, <>1 + kt, la retta che parte dallo stesso punto</>)}</>}].map(({c,dash,t},i)=>(
          <span key={i} style={{display:"inline-flex",alignItems:"center",gap:"0.45rem",
            fontFamily:"'Fraunces',serif",fontSize:"1.12rem",color:pal.ink2,lineHeight:1.4}}>
            <svg width={26} height={8} style={{flexShrink:0}} aria-hidden="true">
              <line x1={1} y1={4} x2={25} y2={4} stroke={c} strokeWidth={dash?2:3}
                strokeDasharray={dash?"5,3":"none"} strokeLinecap="round"/>
            </svg>
            {/* The row is an inline-flex with a gap, so every text node and
                every <sup> inside the label was its own flex item: the kt in
                A₀ · e^kt came out unraised with the gap on both sides of it.
                One span makes the label a single item and the exponent sits
                where it belongs. */}
            <span>{t}</span>
          </span>
        ))}
      </div>

      {/* SVG geometry: x = PL + t/10·(W−PL−PR) so t=0 is at 34 and t=10 at
          286; y = PT + (yHi−v)/(yHi−yLo)·(H−PT−PB). The growth frame spans
          0 to 4.75 at 29.47 px/unit with the origin at y = 152; the decay
          frame spans −0.7 to 1.15 at 75.68 px/unit with the origin at
          y = 99.0, which is what lets the decay straight line cross the axis
          and be seen reaching −0.5 instead of being clamped at zero. Every
          plotted point is inside the frame by construction: the highest is
          e^1.5 = 4.4817 (y = 19.9) and the lowest is 1 − 1.5 = −0.5
          (y = 136.9), against a drawing band of y from 12 to 152. Nothing is
          filtered, so no curve can silently vanish. */}
      {/* The reader is asked to call the gap at t = 10 off this picture, so
          the label carries the curve and its straight-line stand-in from the
          start, and adds the two heights and the bracket between them once
          the call is in. */}
      <svg role="img" aria-label={tr(`A plot of A over A nought against time t, from 0 to 10. A dashed straight line runs across it, the line 1 plus k t that leaves the same starting point with the same slope. The curve of A nought times e to the k t is drawn over it, ${k>0?"bending upward and away above the line":"bending downward and staying above the line as the line drops through the axis"}.${
          committed?` At t equals 10 the curve is at ${say(expEndV)} and the line at ${say(linEndV)}, and a bracket between the two marks the gap, ${say(gapNow)}.`:""}`, `Un grafico di A su A zero in funzione del tempo t, da 0 a 10. Una retta tratteggiata lo attraversa, la retta 1 più k t che parte dallo stesso punto con la stessa pendenza. Sopra è disegnata la curva di A zero per e alla k t, ${k>0?"che si piega verso l'alto e si allontana sopra la retta":"che si piega verso il basso e resta sopra la retta mentre la retta scende oltre l'asse"}.${committed?` In t uguale a 10 la curva sta a ${say(expEndV)} e la retta a ${say(linEndV)}, e una parentesi tra le due segna lo scarto, ${say(gapNow)}.`:""}`)}
        viewBox={`0 0 ${W} ${H}`} width="100%"
        style={{display:"block",background:dark?"rgba(0,0,0,0.15)":"rgba(250,247,242,0.8)"}}>
        {/* the straight line is part of the deal, so it is drawn from the
            start. It goes UNDER the axes rather than over them: in the decay
            frame the line crosses the row of t numbers at t = 7.9, which is
            x ≈ 233, right where the "8" is printed, and the numeral has to
            win that overlap. Nothing else on this plot touches an axis
            label. */}
        <path d={toPath(linPts)} fill="none"
          stroke={dark?"rgba(255,255,255,0.28)":"rgba(0,0,0,0.22)"}
          strokeWidth={2} strokeDasharray="5,3"/>

        <Axes ox={gx(0)} oy={gy(0)} W={W} H={H}
          sx={(W-PL-PR)/T} sy={(H-PT-PB)/(yHi-yLo)}
          // Axis numbers sit at 12px minimum, and this frame is the one the
          // whole prediction is read off.
          dark={dark} xLabel="t" yLabel="A/A₀" fontSize={12} part="lines"/>

        <line x1={gx(T)} y1={PT} x2={gx(T)} y2={H-PB}
          stroke={pal.ink2} strokeWidth={1} strokeDasharray="2,4" opacity={0.5}/>
        <circle cx={gx(T)} cy={gy(linEndV)} r={3.5}
          fill={dark?"rgba(255,255,255,0.45)":"rgba(0,0,0,0.35)"}/>

        {/* The curve is what this figure is OF, so it is drawn from the
            first frame and drawn again whenever the toggle flips the sign of
            k. Held back until a commitment, the frame under the words “e
            appears, always” carried a dashed comparison line and a question
            mark, which is the subject of the picture withheld. The
            commitment adds the bracket, which is the measurement the call
            was about. */}
        <motion.path key={type} d={toPath(expPts)} fill="none"
          stroke={col} strokeWidth={3} strokeLinecap="round"
          initial={{pathLength:0}} animate={{pathLength:1}}
          transition={{duration:0.85,ease:"easeOut"}}/>
        {committed&&(
          <motion.g initial={{opacity:0}} animate={{opacity:1}} transition={{delay:0.25}}>
            <circle cx={gx(T)} cy={gy(expEndV)} r={4.5}
              fill={col} stroke={dark?"#1a1510":"#fff"} strokeWidth={2}/>
            {/* the gap, bracketed at t = 10 and nowhere near the right
                edge: the caps run x from 281 to 291 in a 300-wide frame */}
            <line x1={gx(T)} y1={gy(expEndV)} x2={gx(T)} y2={gy(linEndV)}
              stroke={col} strokeWidth={2.5}/>
            {[gy(expEndV),gy(linEndV)].map((yy,i)=>(
              <line key={i} x1={gx(T)-5} y1={yy} x2={gx(T)+5} y2={yy}
                stroke={col} strokeWidth={2.5} strokeLinecap="round"/>
            ))}
          </motion.g>
        )}
        {/* The numbers go on last: an SVG has no z-index, so drawn
            where the axes are they end up under the curve. */}
        <Axes ox={gx(0)} oy={gy(0)} W={W} H={H}
          sx={(W-PL-PR)/T} sy={(H-PT-PB)/(yHi-yLo)}
          // Axis numbers sit at 12px minimum, and this frame is the one the
          // whole prediction is read off.
          dark={dark} xLabel="t" yLabel="A/A₀" fontSize={12} part="labels"/>
      </svg>

      {committed&&(
        <motion.div key={type} initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
          style={{padding:"0.75rem 1.1rem",
            background:dark?`${col}18`:`${col}0a`,
            borderTop:`2px solid ${col}44`,
            fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
            color:pal.ink,lineHeight:1.7,textAlign:"center"}}>
          <div style={{display:"inline-flex",alignItems:"baseline",gap:"0.55rem",
            marginBottom:"0.35rem"}}>
            {tr(<><span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",color:pal.ink2}}>
              gap at t = 10
            </span>
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.5rem",fontWeight:800,
              color:TXT(col, dark)}}>{gapNow.toFixed(2)} × A₀</span></>, <><span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",color:pal.ink2}}>scarto in t = 10</span><span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.5rem",fontWeight:800,
              color:TXT(col, dark)}}>{gapNow.toFixed(2).replace(".", ",")} × A₀</span></>)}
          </div>
          <div>
            {type==="growth"
              ?<>{tr(<>Doubles every <strong style={{color:TXT(col, dark),fontSize:"1.2rem"}}>{doublingTime}</strong> time units.
                <span style={{color:pal.ink2,fontSize:"1.12rem"}}> Rule of 72: ≈ 72/rate.</span></>, <>Raddoppia ogni <strong style={{color:TXT(col, dark),fontSize:"1.2rem"}}>{doublingTime}</strong> unità di tempo.<span style={{color:pal.ink2,fontSize:"1.12rem"}}> Regola del 72: ≈ 72/tasso.</span></>)}</>
              :<>{tr(<>Halves every <strong style={{color:TXT(col, dark),fontSize:"1.2rem"}}>{doublingTime}</strong> time units.
                <span style={{color:pal.ink2,fontSize:"1.12rem"}}> Carbon-14: half-life = 5,730 years.</span></>, <>Si dimezza ogni <strong style={{color:TXT(col, dark),fontSize:"1.2rem"}}>{doublingTime}</strong> unità di tempo.<span style={{color:pal.ink2,fontSize:"1.12rem"}}> Carbonio-14: tempo di dimezzamento = 5.730 anni.</span></>)}</>}
          </div>
        </motion.div>
      )}
    </motion.div>

    {/* the verdict on what was called, and the chain that explains it */}
    {committed&&(
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}
        className="kaus-cardx" style={{borderRadius:16,marginBottom:"0.9rem",padding:"1.05rem 1.1rem",
          border:`2px solid ${callOk?pal.sage:"#A32D2D"}`,
          background:callOk?(dark?"rgba(45,90,78,0.14)":"rgba(45,90,78,0.11)")
                           :(dark?"rgba(163,45,45,0.14)":"rgba(163,45,45,0.11)")}}>
        <Coach mood={callOk?"correct":"wrong"} size={36} showBubble autoSpeak dark={dark}
          message={callOk
            ? tr("Growth, by about two whole starting amounts. You read it off the curve before anything measured it for you.", "La crescita, di circa due quantità iniziali intere. L'hai letto sulla curva prima che niente lo misurasse per te.")
            : tr("Not that. Flip the toggle now and read the two brackets against each other.", "Non quella. Gira l'interruttore adesso e confronta le due parentesi.")}/>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
          letterSpacing:"0.13em",textTransform:"uppercase",color:pal.ink2,
          margin:"0.85rem 0 0.3rem"}}>{tr(<>The point</>, <>Il punto</>)}</div>
        <div className="kaus-point" style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.26rem,4.6vw,1.46rem)",
          fontWeight:700,color:pal.ink,lineHeight:1.4,marginBottom:"0.75rem"}}>{tr(<>
          The same rate read upwards and downwards is not a mirror. Up pulls away by
          1.98 × A₀; down manages 0.72.
        </>, <>Lo stesso tasso letto verso l'alto e verso il basso non è uno specchio. In su si allontana di 1,98 × A₀; in giù arriva a 0,72.</>)}</div>
        <ExSteps dark={dark} accent={pal.sage} steps={[
          <>{tr(<>e<sup>kt</sup> bends upward whichever sign k carries, so both curves leave the
            straight line on the <strong>same side</strong> of it, ahead of it going up,
            and short of the fall coming down.</>, <>e<sup>kt</sup> si piega verso l'alto qualunque segno abbia k, quindi entrambe le curve lasciano la retta dalla <strong>stessa parte</strong>, davanti a lei salendo, e meno giù della discesa scendendo.</>)}</>,
          <>{tr(<>Going up there is nothing above the curve to hold it back. By t = 10 it has
            multiplied A₀ by <strong>e<sup>1.5</sup> = 4.48</strong> while the line has only added its
            way to 2.50, so the gap is <strong>1.98 × A₀</strong> and still opening.</>, <>Salendo non c'è niente sopra la curva che la trattenga. In t = 10 ha moltiplicato A₀ per <strong>e<sup>1.5</sup> = 4,48</strong> mentre la retta è arrivata sommando solo a 2,50, quindi lo scarto è <strong>1,98 × A₀</strong> e continua ad aprirsi.</>)}</>,
          <>{tr(<>Coming down the curve is held above zero, because a quantity cannot fall past
            nothing: it is still worth <strong>0.22 × A₀</strong>. The line is under no such
            obligation and reaches <strong>−0.5</strong>, which is less than none at all, so the
            gap is <strong>0.72 × A₀</strong> and the line is now the one below.</>, <>Scendendo la curva viene tenuta sopra lo zero, perché una quantità non può scendere sotto il niente: vale ancora <strong>0,22 × A₀</strong>. La retta non ha nessun obbligo del genere e arriva a <strong>−0,5</strong>, che è meno di niente, quindi lo scarto è <strong>0,72 × A₀</strong> e ora è la retta a stare sotto.</>)}</>,
          <>{tr(<>So the straight line does not merely lose accuracy on the way down. It predicts
            an impossibility, and it gets there at t = 6.7, which is why a decay model needs
            the exponential even more badly than a growth model does.</>, <>Quindi la retta scendendo non perde solo precisione. Prevede un'impossibilità, e ci arriva in t = 6,7, ed è per questo che un modello di decadimento ha bisogno dell'esponenziale ancora più di un modello di crescita.</>)}</>,
          <>{tr(<>And notice both curves bend the same way, up, whether k is positive or negative.
            The bend is <strong>k²A₀e<sup>kt</sup></strong>, and k² is positive whichever sign k
            carries, so decay flattens out instead of accelerating
            downward.</>, <>E nota che entrambe le curve si piegano nello stesso verso, in su, che k sia positivo o negativo. La curvatura è <strong>k²A₀e<sup>kt</sup></strong>, e k² è positivo qualunque segno abbia k, quindi il decadimento si appiattisce invece di accelerare verso il basso.</>)}</>,
        ]}/>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink2,
          lineHeight:1.7,marginTop:"0.7rem",paddingTop:"0.7rem",
          borderTop:`1px solid ${pal.bdr}`}}>{tr(<>
          The toggle is live now.
        </>, <>Ora l'interruttore è attivo.</>)}</div>
      </motion.div>
    )}

      </>},
      {cue:tr("Where this shows up outside a textbook", "Dove si incontra fuori da un libro di testo"), node:<>
    {/* Real examples. These used to sit OUTSIDE the logStep >= 2 fragment,
        which was empty, so they were already on screen when the button
        offering them appeared and pressing it revealed nothing. */}
    <div style={{display:"flex",flexDirection:"column",gap:"0.4rem",marginBottom:"0.9rem"}}>
      {examples[type].map(({icon,label,desc})=>(
        <motion.div key={label}
          initial={{opacity:0,x:-8}} animate={{opacity:1,x:0}}
          style={{display:"flex",gap:"0.8rem",alignItems:"flex-start",
            padding:"0.65rem 0.9rem",borderRadius:12,
            background:dark?"rgba(255,255,255,0.03)":"rgba(0,0,0,0.02)",
            border:`1px solid ${pal.bdr}`}}>
          <span style={{fontSize:"1.3rem",flexShrink:0}}>{icon}</span>
          <div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
              color:TXT(col, dark),fontWeight:700,marginBottom:"0.12rem"}}>{label}</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
              color:pal.ink,lineHeight:1.6}}>{fixExp(desc)}</div>
          </div>
        </motion.div>
      ))}
    {/* ── The toggle, then the call ─────────────────────────────────────────
        This used to come first, and it held the curve shut until a guess
        had been made. A slide whose job is to teach cannot open by examining
        the reader on the thing it has not shown them yet, and the picture
        was the explanation being withheld. The toggle and the graph lead
        now; the card follows and asks which setting ran away from the line
        and why, which the picture shows and never says. */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.28}}
      style={{borderRadius:16,marginBottom:"0.9rem",padding:"1.05rem 1.05rem 1.15rem",
        background:pal.card,border:`2px solid ${committed?pal.bdr:pal.warm}`,
        boxShadow:dark?"0 6px 26px rgba(0,0,0,0.3)":"0 6px 26px rgba(0,0,0,0.07)"}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
        letterSpacing:"0.13em",textTransform:"uppercase",color:pal.warmT,marginBottom:"0.55rem"}}>{tr(<>
        Now say which it was, and why
      </>, <>Ora di' quale era, e perché</>)}</div>

      {/* the deal: dealt, not chosen */}
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(128px, 100%),1fr))",
        gap:"0.55rem",marginBottom:"0.85rem"}}>
        {[{lab:tr("going up", "salendo"),big:"k = +0.15",c:pal.sage,ct:pal.sageT},
          {lab:tr("coming down", "scendendo"),big:"k = −0.15",c:"#c83030",ct:"#c83030"},
          {lab:tr("both, for ten units", "entrambe, per dieci unità"),big:"A₀ = 1",c:pal.sand,ct:pal.sandT}].map(({lab,big,c,ct})=>(
          <div key={lab} style={{borderRadius:12,padding:"0.6rem 0.55rem",textAlign:"center",
            border:`2px solid ${c}`,background:dark?`${c}16`:`${c}0b`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
              letterSpacing:"0.1em",textTransform:"uppercase",color:pal.ink2,
              marginBottom:"0.25rem"}}>{lab}</div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",fontWeight:800,
              color:TXT(ct, dark),lineHeight:1.15}}>{big}</div>
          </div>
        ))}
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
        lineHeight:1.7,marginBottom:"0.9rem"}}>{tr(<>
        Beside each curve runs the line leaving the same point at the same starting rate:{" "}
        <strong style={{color:pal.ink2}}>1 + kt</strong>, the honest linear stand-in. By t = 10
        the curve and its line have parted, and by different amounts in the two directions.
      </>, <>Accanto a ogni curva corre la retta che parte dallo stesso punto con lo stesso tasso iniziale: <strong style={{color:pal.ink2}}>1 + kt</strong>, la sua approssimazione lineare. In t = 10 la curva e la sua retta si sono separate, e di quantità diverse nelle due direzioni.</>)}</div>

      {/* decision 1: which */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,
        color:pal.ink,lineHeight:1.4,marginBottom:"0.5rem"}}>{tr(<>
        Which one has pulled further from its own straight line?
      </>, <>Quale si è allontanata di più dalla propria retta?</>)}</div>
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(150px, 100%), 1fr))",
        gap:"0.5rem",marginBottom:"0.95rem"}}>
        {[{v:"growth",t:tr("📈 The one going up", "📈 Quella che sale")},
          {v:"decay",t:tr("📉 The one coming down", "📉 Quella che scende")},
          {v:"same",t:tr("= Neither. Same |k|, so the two gaps match.", "= Nessuna. Stesso |k|, quindi i due scarti coincidono.")}].map(({v,t})=>{
          const on=pickWhich===v
          const right=committed&&v==="growth"
          const wrong=committed&&on&&v!=="growth"
          const c=right?pal.sage:wrong?"#A32D2D":on?pal.warm:pal.bdr
          return <motion.button key={v}
            whileHover={committed?{}:{y:-2}} whileTap={committed?{}:{scale:0.97}}
            onClick={()=>{if(!committed){setPickWhich(v);playSound("tick")}}}
            style={{padding:"0.75rem 0.85rem",borderRadius:12,textAlign:"left",
              border:`2.5px solid ${c}`,cursor:committed?"default":"pointer",
              background:on||right?(dark?`${c}22`:`${c}12`):pal.card,
              fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:700,
              color:pal.ink,lineHeight:1.35}}>
            {t}
          </motion.button>
        })}
      </div>

      {/* decision 2: how much */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,
        color:pal.ink,lineHeight:1.4,marginBottom:"0.5rem"}}>{tr(<>
        And that bigger gap, measured in starting amounts?
      </>, <>E quello scarto più grande, misurato in quantità iniziali?</>)}</div>
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(132px, 100%),1fr))",
        gap:"0.5rem"}}>
        {GAP_OPTS.map(({v,note},i)=>{
          const on=pickGap===i
          const right=committed&&i===GAP_RIGHT
          const wrong=committed&&on&&i!==GAP_RIGHT
          const c=right?pal.sage:wrong?"#A32D2D":on?pal.warm:pal.bdr
          return <motion.button key={v}
            whileHover={committed?{}:{y:-2}} whileTap={committed?{}:{scale:0.97}}
            onClick={()=>{if(!committed){setPickGap(i);playSound("tick")}}}
            style={{padding:"0.7rem 0.6rem",borderRadius:12,textAlign:"center",
              border:`2.5px solid ${c}`,cursor:committed?"default":"pointer",
              background:on||right?(dark?`${c}22`:`${c}12`):pal.card,
              fontFamily:"inherit"}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.4rem",fontWeight:800,
              color:TXT(right?pal.sageT:wrong?"#A32D2D":on?pal.warmT:pal.ink, dark),lineHeight:1.15}}>
              {v} × A₀
            </div>
            {/* This line is what "2 × A₀" MEANS, which is the whole of what
                makes the three options separable. */}
            <div style={{fontSize:"1.12rem",color:pal.ink2,lineHeight:1.35,
              marginTop:"0.2rem"}}>{note}</div>
          </motion.button>
        })}
      </div>

      {!committed&&(
        <motion.button
          whileHover={pickWhich!==null&&pickGap!==null?{y:-2,scale:1.01}:{}}
          whileTap={pickWhich!==null&&pickGap!==null?{scale:0.98}:{}}
          onClick={commit} disabled={pickWhich===null||pickGap===null}
          style={{width:"100%",marginTop:"1rem",padding:"0.95rem",borderRadius:12,border:"none",
            cursor:pickWhich!==null&&pickGap!==null?"pointer":"default",
            // ONE DIMMING, NOT TWO. This was a near-background colour with
            // a 0.45 opacity on top of it, which measured 2.06:1, and the
            // label is the only thing on the slide saying what unlocks the
            // button. A disabled control is exempt from the contrast rule,
            // but a sentence the reader has to act on is not furniture.
            // On this button's own fill quietText comes to 2.83:1 and
            // mutedText to 4.19, so mutedText is the one that clears the
            // 3:1 that 20.8px at weight 800 needs, with room over. It still
            // reads as off: grey type on a grey fill, no accent anywhere.
            background:pickWhich!==null&&pickGap!==null?pal.ink:pal.bdr,
            color:pickWhich!==null&&pickGap!==null
              ? TXT(dark?pal.bg2:"#fff", dark)
              : mutedText(dark),
            fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:800}}>
          {pickWhich!==null&&pickGap!==null?tr("Commit to it", "Decidi"):tr("Answer both, then commit", "Rispondi a entrambe, poi decidi")}
        </motion.button>
      )}
    </motion.div>
    </div>
      </>},
    ]} onDone={()=>setWalked(true)}/>
    {/* THIS CARD SAT BELOW THE ROUTE, FULLY READ, FROM THE FIRST FRAME.
        The route's own note says nothing waits below the fold, and a
        complete teaching card did: pressing the way on then inserted the
        real-world examples ABOVE something the reader had already read.
        It waits for the route now, which is where it belongs: it is the
        last thing the slide has to say. */}
    {walked && (<>
    {/* ── The module's last cash-in on its own master fact ───────────────────
        A(t)=A₀eᵏᵗ raises the obvious question of how anybody finds k from
        real data. Taking logs of both sides is the answer, and it is the same
        multiplication-into-addition trade from the laws slide doing a job nobody
        could do without it. The algebra is one line: A = A₀eᵏᵗ gives
        ln A = ln A₀ + kt, a straight line in t with slope k and intercept
        ln A₀. */}
    <div style={{borderRadius:16,overflow:"hidden",marginBottom:"0.95rem",
      border:`2px solid ${pal.sage}`,
      boxShadow:dark?`0 8px 30px ${pal.sage}22`:`0 6px 22px ${pal.sage}18`}}>
      <div className="kaus-cardx" style={{padding:"0.85rem 1.1rem",background:dark?`${pal.sage}16`:`${pal.sage}0b`}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
          letterSpacing:"0.12em",textTransform:"uppercase",color:pal.sageT,marginBottom:"0.4rem"}}>{tr(<>
          How anyone finds </>, <>Come si trova </>)}<Sym>k</Sym>{tr(<> in the first place
        </>, <> fin dall'inizio</>)}</div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",fontWeight:800,
          color:pal.ink,lineHeight:1.32}}>{tr(<>
          Take the log of the whole model, and the curve becomes a straight line.
        </>, <>Prendi il logaritmo di tutto il modello, e la curva diventa una retta.</>)}</div>
      </div>
      <div className="kaus-cardx" style={{padding:"0.9rem 1.1rem",background:dark?"rgba(0,0,0,0.16)":"rgba(255,255,255,0.96)"}}>
        <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(215px, 100%), 1fr))",gap:"0.5rem",
          marginBottom:"0.8rem"}}>
          {[
            {c:pal.warm,h:tr("the model", "il modello"),e:"A = A₀ · eᵏᵗ",b:<>{tr(<>A curve. Nobody can read a growth rate off a curve by eye, and fitting one is real work.</>, <>Una curva. Nessuno riesce a leggere a occhio un tasso di crescita su una curva, e adattarne una è un lavoro vero.</>)}</>},
            {c:pal.sage,h:tr("take ln of both sides", "prendi ln di entrambi i lati"),e:"ln A = ln A₀ + k·t",b:<>{tr(<>A <b style={{color:pal.sageT}}>straight line</b> in t: slope k, intercept ln A₀. Both are now readable with a ruler.</>, <>Una <b style={{color:pal.sageT}}>retta</b> in t: pendenza k, intercetta ln A₀. Ora si leggono entrambe con un righello.</>)}</>},
          ].map(({c,h,e,b})=>(
            <div key={h} style={{borderRadius:12,padding:"0.8rem 0.95rem",
              border:`2px solid ${c}`,background:dark?`${c}12`:`${c}08`}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
                letterSpacing:"0.06em",textTransform:"uppercase",color:TXT(c, dark),marginBottom:"0.3rem"}}>{h}</div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:800,
                color:TXT(c, dark),marginBottom:"0.35rem",lineHeight:1.3}}>{e}</div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.62}}>{b}</div>
            </div>
          ))}
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.75,
          marginBottom:"0.6rem"}}>{tr(<>
          The product rule split the product into a sum, and that is the manoeuvre: the
          multiplying part of the model, <b style={{color:pal.warmT}}>eᵏᵗ</b>, becomes the adding
          part of a line, <b style={{color:pal.sageT}}>k·t</b>.
        </>, <>La proprietà del prodotto ha spezzato il prodotto in una somma, ed è questa la manovra: la parte che moltiplica del modello, <b style={{color:pal.warmT}}>eᵏᵗ</b>, diventa la parte che somma di una retta, <b style={{color:pal.sageT}}>k·t</b>.</>)}</div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.7,
          paddingTop:"0.6rem",borderTop:`1px solid ${pal.bdr}`}}>{tr(<>
          It is also why science charts use log axes.{" "}
          <strong style={{color:pal.sageT}}>Straight means exponential, and the slope is the
          rate</strong>. Carbon-14 dating, epidemic curves and Moore’s law were all read off
          lines that were not straight until somebody took a logarithm.
        </>, <>È anche il motivo per cui i grafici scientifici usano assi logaritmici. <strong style={{color:pal.sageT}}>Dritto vuol dire esponenziale, e la pendenza è il tasso</strong>. La datazione al carbonio-14, le curve delle epidemie e la legge di Moore sono state lette tutte su rette che non erano dritte finché qualcuno non ha preso un logaritmo.</>)}</div>
      </div>
    </div>

    {/* THE CLOSING DRILL IS GONE. One more multiple choice after the
        slide had already shown the thing, and the reader is several
        screens from where the idea was. The question now lives in
        practice, which is where a drill earns its keep. */}
    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.11)",
        border:`1.5px solid ${pal.sage}`,fontSize:"1.2rem",color:pal.ink,lineHeight:1.85}}>
        {tr(<><b style={{color:pal.sageT}}>Up pulls away by 1.98 × A₀, down by only 0.72.</b> Exponential growth is faster than
        it looks, e is the language it speaks, and the logarithm is what makes it readable: it
        turns doubling into counting, a curve into a line, a ratio into a difference.
      </>, <><b style={{color:pal.sageT}}>In su si allontana di 1,98 × A₀, in giù solo di 0,72.</b> La crescita esponenziale è più veloce di quanto sembri, e è la lingua che parla, e il logaritmo è quello che la rende leggibile: trasforma il raddoppiare in contare, una curva in una retta, un rapporto in una differenza.</>)}</div>
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label={tr("A(t)=A₀·eᵏᵗ · ln A = ln A₀ + kt straightens it · slope is the rate", "A(t)=A₀·eᵏᵗ · ln A = ln A₀ + kt la raddrizza · la pendenza è il tasso")}/>
      <motion.button onClick={()=>onGoToPractice?.()}
        whileHover={{y:-2}} whileTap={{scale:0.97}}
        style={{display:"block",width:"100%",padding:"1rem",
          background:`linear-gradient(135deg,${pal.warmF},#e07020)`,
          border:"none",borderRadius:12,color:"#fff",fontSize:"1.2rem",fontWeight:700,
          cursor:"pointer",boxShadow:`0 6px 24px ${pal.warm}55`,letterSpacing:"0.01em"}}>{tr(<>
        Go to Practice →
      </>, <>Vai alla pratica →</>)}</motion.button>
    </motion.div>}
    </>)}
  </>
}

// ── No practice mode in this file ────────────────────────────────────────────
// `view` is seeded from the `mode` prop, so it can hold "practice", but
// Module.jsx mounts every chapter as <ModuleComponent mode="learn"> and no
// branch here renders a practice view, so such a mount falls through to the
// learn render. The only practice that runs is PracticeSession; a second
// question bank, scoring and set of coach lines in this file would drift away
// from it with nobody able to see the drift.

function buildSlides(dark){const pal=P(dark);return[
  {accent:pal.sand,content:({next,dark})=><Log_S0 next={next} dark={dark}/>},
  {accent:pal.warm,content:({next,dark})=><Log_S1 next={next} dark={dark}/>},
  {accent:pal.sage,content:({next,dark})=><Log_S2 next={next} dark={dark}/>},
  {accent:pal.warm,content:({next,dark})=><Log_S3 next={next} dark={dark}/>},
  {accent:pal.sage,content:({next,dark})=><Log_S4 next={next} dark={dark}/>},
  {accent:pal.sand,content:({next,dark})=><Log_S5 next={next} dark={dark}/>},
  {accent:pal.warm,content:({next,dark})=><Log_S6 next={next} dark={dark}/>},
  {accent:pal.sage,content:({next,dark})=><Log_S7 next={next} dark={dark}/>},
  {accent:pal.sand,content:({next,dark,onGoToPractice})=><Log_S8 next={next} dark={dark} onGoToPractice={onGoToPractice}/>},
]}

export default function LogarithmsModule({sent,mode,darkMode,onComplete,onGoToPractice,startSlide,onSlideChange}){
  // Re-entering the chapter starts the slide tallies from nothing.
  useEffect(()=>{ resetTally() },[])
  // `sent` is set when the reader was aimed at a specific slide from outside
  // the chapter (the beliefs panel's "Take it apart", which knows exactly
  // which slide dismantles the belief). Without it, Module skips its own
  // Learn/Practice intro for such a visit and this component then opens its
  // OWN landing page offering the same two choices again, and being sent
  // somewhere and then asked where to go is not a deep link.
  const pal=P(darkMode);const[view,setView]=useState(mode==="practice"?"practice":(sent?"learn":"landing"));const[slide,setSlide]=useState(startSlide||0)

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
  // Giving the visible slide's whole subtree a `key={slide}` inside
  // AnimatePresence makes React unmount it completely on leaving and build a
  // brand new one, with fresh useState everywhere, on coming back, so every
  // answered question and every drag resets. `visited` tracks every slide
  // index reached in this Learn session, and the render below keeps each
  // visited slide mounted forever afterward, merely hidden via CSS `display`
  // when it is not the current one, so its internal state (answered
  // questions, revealed steps, drag positions) sits there untouched. A slide
  // never reached stays unmounted, so nothing narrates or plays a sound ahead
  // of the reader.
  const[visited,setVisited]=useState(()=>new Set([startSlide||0]))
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
  useEffect(()=>{if(view==="landing"||view==="practice")return;onSlideChange?.(slide,slides.length)},[slide,view])
  useEffect(()=>{piSilence();stopSpeaking()},[])
  function goNext(){
    if(slide===slides.length-1){onComplete?.();return}
    stopSpeaking()
    const nextSlide=Math.min(slide+1,slides.length-1)
    setSlide(nextSlide)
    setVisited(v=>v.has(nextSlide)?v:new Set(v).add(nextSlide))
    scrollPageToTop()
  }
  function goToPractice(){onComplete?.();onGoToPractice?.()}
  function goPrevOrExit(){
    stopSpeaking();piSilence()
    if(slide>0){
      setSlide(s=>Math.max(s-1,0))
      scrollPageToTop()
    }else{
      setView("landing")
    }
  }
  {/* The chapter landing carries one flourish beside its own big symbol: a curve, an arc, a row of dots, drawn at 0.6 opacity next to a heading that already names the subject. It illustrates the title rather than adding to it, and every one of the twenty-one chapters has the same one, so none of them is announced. */}
  if(view==="landing")return<motion.div initial={{opacity:0,y:16}} animate={{opacity:1,y:0}} style={{maxWidth:720,margin:"0 auto",padding:"1rem"}}><div className="kaus-mast" style={{display:"flex",alignItems:"center",gap:"1rem",flexWrap:"wrap",marginBottom:"1.15rem",paddingTop:"0.3rem"}}><div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.9rem,8vw,2.6rem)",fontWeight:500}}><span style={{color:pal.warmT}}>log</span><span style={{color:pal.sandT}}>ᵦ</span><span style={{color:pal.ink}}>(</span><span style={{color:pal.sageT}}>x</span><span style={{color:pal.ink}}>)</span></div><svg aria-hidden="true" focusable="false" width="150" height="80" viewBox="0 0 150 80" style={{flexShrink:0,opacity:0.6}}><motion.path d="M 12 76 Q 40 76 65 42 T 142 8" fill="none" stroke={pal.warm} strokeWidth={3.5} strokeLinecap="round" initial={{pathLength:0,opacity:0}} animate={{pathLength:1,opacity:1}} transition={{duration:1.2,ease:"easeInOut",delay:0.25}}/></svg></div><ChapterTitle dark={darkMode} pal={pal}
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  title={<>{tr(<>The mathematics of scale.</>, <>La matematica della scala.</>)}</>}
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  blurb={<>{tr(<>Napier spent twenty years building a table so that astronomers could multiply by adding, and the ones who used it said he had handed them back years of their lives. <strong style={{color:pal.warmT}}>The same trick turns growth that runs away from you into a straight line</strong>, which is the only reason anybody can read a scale that climbs by multiplying.</>, <>Napier passò vent'anni a costruire una tavola perché gli astronomi potessero moltiplicare sommando, e quelli che la usarono dissero che aveva restituito loro anni di vita. <strong style={{color:pal.warmT}}>Lo stesso trucco trasforma una crescita che ti scappa di mano in una retta</strong>, che è l'unico motivo per cui qualcuno riesce a leggere una scala che sale moltiplicando.</>)}</>}/>{/* The four application labels that used to stand here, and why they are gone, are in chapterOut.jsx. The block itself is below the two doors, so a reader who already knows they want in is not made to read past it. */}{/* the one strip on this screen that knows who is arriving. */}
<ChapterDoors n={10} dark={darkMode} pal={pal}
        learnDesc={tr("What a logarithm asks, and then the laws, e, the graphs, the equations, change of base, and why decibels and Richter exist.", "Che cosa chiede un logaritmo, e poi le proprietà, e, i grafici, le equazioni, il cambio di base, e perché esistono i decibel e la scala Richter.")}
        practiceDesc={tr("Points climb faster while a streak is alive.", "I punti salgono più in fretta finché dura una serie di risposte giuste.")}
        onLearn={()=>setView("learn")} onPractice={()=>onGoToPractice?.()}/>

      </motion.div>
  
  return<div><div style={{display:"flex",alignItems:"center",gap:"1rem",maxWidth:720,margin:"0 auto",marginBottom:"1rem"}}><motion.button whileHover={{scale:1.03,x:-2,boxShadow:`0 4px 14px ${pal.warm}28`}} whileTap={{scale:0.96}} onClick={goPrevOrExit} style={{background:`${pal.warm}14`,border:`1.5px solid ${pal.warm}50`,borderRadius:12,padding:"0.5rem 1rem",color:pal.ink,fontSize:"0.93rem",fontWeight:600,fontFamily:"'DM Mono',monospace",letterSpacing:"0.08em",textTransform:"uppercase",cursor:"pointer",minHeight:40,display:"flex",alignItems:"center",gap:"0.4rem",boxShadow:`0 2px 8px ${pal.warm}14`}}>{tr(<><span aria-hidden="true">←</span> Previous</>, <><span aria-hidden="true">←</span> Precedente</>)}</motion.button>{/* NOTHING BETWEEN THE TWO. There was a progress bar here, and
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
    return <div key={i} style={{display:i===slide?"block":"none"}}>
      <motion.div
        initial={{opacity:0,y:24,scale:0.98}}
        animate={{opacity:1,y:0,scale:1}}
        transition={{duration:0.32,ease:[0.25,0.46,0.45,0.94]}}
        className="kaus-slidepad" style={{background:pal.card,borderRight: `1px solid ${pal.bdr}`, borderBottom: `1px solid ${pal.bdr}`, borderLeft: `1px solid ${pal.bdr}`,borderTop:`3px solid ${s.accent}`,borderRadius:16,padding:"2.2rem clamp(1.15rem, 4.8vw, 2.4rem)",boxShadow:darkMode?"0 8px 48px rgba(0,0,0,0.5)":"0 8px 48px rgba(0,0,0,0.08)"}}>
        <SlideScope id={"m10s"+i}>{s.content({next:goNext,onGoToPractice:goToPractice,onComplete,dark:darkMode})}</SlideScope>
        <SlideAside n={10} i={i} dark={darkMode} />
      </motion.div>
    </div>
  })}</div></div>
}
