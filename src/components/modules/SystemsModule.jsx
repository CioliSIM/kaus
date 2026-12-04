import { useState, useEffect, useRef, useCallback, createContext, useContext } from "react"
import { L as tr } from "../lang"
import { scrollPageToTop } from "../pageTop"
import { Seam, useFigK, figPx } from "../slideKit"
import { motion, AnimatePresence } from "framer-motion"
import { piPresence, piSilence } from "../CoachOverlay"
import { noteRep } from "../trainingLog"
import { stopSpeaking, SpeakThis } from "../Coach"
import Coach from "../Coach"
import { CoachGuide } from "../CoachCompanion"
import { askText, splitAsk, Given } from "../AskBlock"
import { litText, quietText, figHalo, whiteOn } from "../textSafe"
import { sliderKeys, sliderAria, say } from "../sliderA11y"
import { ChapterTitle, ChapterDoors } from "../ChapterLanding"
import SlideAside from "../SlideAside"
import { sharedAudioCtx } from "../audio"

const P = (dark) => ({
  ink:  dark?"#e8e0d4":"#1a1814", ink2:dark?"#9e9080":"#4a4540",
  bg2:  dark?"#181510":"#f2ede4", bdr: dark?"#2a2620":"#ddd5c8",
  card: dark?"#1a1714":"#ffffff", warm:dark?"#d4703a":"#c8602a", warmT:dark?"#d97f4f":"#a24c1c",
  sage: dark?"#4a8070":"#2d5a4e", sageT: dark?"#5b9a8a":"#2d5a4e", sand:dark?"#b89848":"#a8893e", sandT:dark?"#b89848":"#786024",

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
    for (const k of ["warm", "sage", "sand", "red"]) if (p[k] && p[k + "T"]) m[dk ? "d" : "l"][p[k]] = p[k + "T"] }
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

// A section heading announces itself before it is read: a short coloured tick
// precedes the eyebrow, the eyebrow is widely tracked, and the heading sits
// at 2.1rem with tight letter-spacing so the extra size reads as considered
// rather than merely bigger.
// THE HEADLINE IN TWO VOICES.
// Most of these headlines are two sentences and the second one is the turn.
// Set in one ink at one weight the pair reads as a label and gets skimmed,
// which is how a slide loses its opening line. Splitting at the sentence
// boundary puts the break exactly where the sentence already changes
// direction, and the colour change is the beat that makes the second half
// get read. A headline of one sentence, or one built from elements rather
// than a string, is left alone: there is nothing to split.

// ── THE COUNTDOWN, AS ONE PICTURE ────────────────────────────────────────
// Three frames side by side: no equations and the whole plane is allowed,
// one equation and only a line survives, two and a single point does. The
// reader reads it the way they read a comic strip, which is the right
// amount of work for the first screen of a chapter, and the question
// underneath is where they do something with it.
function SysCountdown({ dark, pal }) {
  const sx = x => 24 + (x + 1) / 7 * 204
  const sy = y => 144 - (y + 2) / 10 * 128
  const FRAMES = [
    { n: 0, shape: tr("a whole plane", "un piano intero"), col: pal.ink2,
      says: tr(<>Every pair <b style={{color:pal.ink}}>(x, y)</b> is still allowed.</>, <>Ogni coppia <b style={{color:pal.ink}}>(x, y)</b> è ancora permessa.</>) },
    { n: 1, shape: tr("a line", "una retta"), col: pal.warm,
      says: tr(<>One equation, and most of the grid is gone. Choose x and y is{" "}
        <b style={{color:TXT(pal.warm, dark)}}>forced</b>.</>, <>Un'equazione, e quasi tutta la griglia è sparita. Scegli x e y è{" "}
        <b style={{color:TXT(pal.warm, dark)}}>obbligata</b>.</>) },
    { n: 2, shape: tr("a point", "un punto"), col: pal.sand,
      says: tr(<>Nothing left to choose. One pair satisfies both at once.</>, <>Non resta niente da scegliere. Una sola coppia le soddisfa entrambe insieme.</>) },
  ]
  return (
    <div style={{display:"grid",gap:"0.7rem",marginBottom:"0.4rem",
      gridTemplateColumns:"repeat(auto-fit,minmax(min(210px,100%),1fr))"}}>
      {FRAMES.map(f => (
        <div key={f.n} style={{minWidth:0,borderRadius:12,padding:"0.7rem 0.75rem 0.8rem",
          border:`2px solid ${f.col}${f.n === 0 ? "59" : ""}`,
          background: dark ? "rgba(0,0,0,0.22)" : "rgba(255,255,255,0.72)"}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"max(12.4px, 0.86rem)",fontWeight:800,
            letterSpacing:"0.08em",textTransform:"uppercase",color:TXT(f.col, dark),
            marginBottom:"0.4rem"}}>
            {f.n} {f.n === 1 ? tr("equation", "equazione") : tr("equations", "equazioni")} · {f.shape}
          </div>
          <svg viewBox="0 0 240 160" width="100%" role="img"
            style={{display:"block"}}
            aria-label={f.n === 0
              ? tr("An empty grid with every square shaded: every pair of numbers is still allowed.", "Una griglia vuota con ogni quadretto colorato: ogni coppia di numeri è ancora permessa.")
              : f.n === 1
                ? tr("The same grid with one straight line across it: only the pairs on that line are allowed.", "La stessa griglia attraversata da una retta: sono permesse solo le coppie su quella retta.")
                : tr("The same grid with two lines crossing at one marked point, the only pair on both.", "La stessa griglia con due rette che si incrociano in un punto segnato, l'unica coppia che sta su entrambe.")}>
            {f.n === 0 && (
              <rect x={24} y={16} width={204} height={128} rx={6}
                fill={pal.sage} fillOpacity={dark ? 0.2 : 0.13}/>
            )}
            {[0,2,4].map(v => (
              <line key={"vx"+v} x1={sx(v)} y1={16} x2={sx(v)} y2={144}
                stroke={pal.bdr} strokeWidth={1}/>
            ))}
            {[0,2,4,6].map(v => (
              <line key={"hz"+v} x1={24} y1={sy(v)} x2={228} y2={sy(v)}
                stroke={pal.bdr} strokeWidth={1}/>
            ))}
            <line x1={24} y1={sy(0)} x2={228} y2={sy(0)} stroke={pal.ink2} strokeWidth={1.6}/>
            <line x1={sx(0)} y1={16} x2={sx(0)} y2={144} stroke={pal.ink2} strokeWidth={1.6}/>
            {f.n >= 1 && (
              <line x1={sx(-0.5)} y1={sy(8)} x2={sx(4.5)} y2={sy(-2)}
                stroke={pal.warm} strokeWidth={3.2} strokeLinecap="round"/>
            )}
            {f.n >= 2 && (
              <line x1={sx(0)} y1={sy(-2)} x2={sx(6)} y2={sy(4)}
                stroke={pal.sand} strokeWidth={3.2} strokeLinecap="round"/>
            )}
            {f.n >= 2 && (
              <circle cx={sx(3)} cy={sy(1)} r={6.5} fill={TXT(pal.sand, dark)}
                stroke={dark ? "#0f0e0c" : "#ffffff"} strokeWidth={2.5}/>
            )}
          </svg>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",
            color:pal.ink2,textAlign:"center",marginTop:"0.35rem",minHeight:"1.4em"}}>
            {f.n >= 1 ? "2x + y = 7" : "\u00a0"}{f.n >= 2 ? tr(" and x \u2212 y = 2", " e x \u2212 y = 2") : ""}
          </div>
          <div style={{fontSize:"1.15rem",color:pal.ink,lineHeight:1.5,marginTop:"0.35rem"}}>
            {f.says}
          </div>
        </div>
      ))}
    </div>
  )
}

function twoTone(children, col, dark) {
  if (typeof children !== "string") return children
  const m = children.match(/^(.+?[.?!])\s+(.+)$/)
  if (!m || m[1].length < 8 || m[2].length < 8) return children
  return <>{m[1]}<br/><span style={{ color: TXT(col, dark) }}>{m[2]}</span></>
}
const SectionTitle = ({children,dark,eyebrow,accent}) => {
  const pal = P(dark)
  const col = accent||pal.warm
  return (
    <div style={{marginBottom:"1.2rem"}}>
      {eyebrow&&<div className="kaus-eyebrow" style={{display:"flex",alignItems:"center",gap:"0.55rem",marginBottom:"0.55rem"}}>
        <div style={{width:"20px",height:"3px",borderRadius:"2px",background:col,flexShrink:0}}/>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,
          letterSpacing:"0.16em",textTransform:"uppercase",color:TXT(col, dark)}}>{eyebrow}</div>
      </div>}
      <h2 style={{fontFamily:"'Fraunces',serif",fontSize:"2rem",fontWeight:800,
        color:pal.ink,lineHeight:1.25,letterSpacing:"-0.015em",margin:0}}>{twoTone(children, col, dark)}</h2>
    </div>
  )
}

// A CALL TO ACTION THAT KEEPS CALLING AFTER THE ACTION IS DONE IS NOISE.
// Six of these pills sat across the chapter with their glyph pulsing on an
// infinite loop, and none of them stopped: "Drag the pin" still beating
// under a pin already locked in, "Open a card" still beating under four
// cards already open. The loop is what makes a pill a prompt, so the loop
// is what stops. Once `done` is true the glyph freezes into a tick and the
// label says what happened rather than what to do; everything else about
// the pill is unchanged, so it stays the same object in the same place
// instead of being swapped for a different one.
//
// `kind` picks the motion that matches the gesture being asked for: a tap
// or a press beats, a drag slides sideways, a reach upward rises.
function CuePill({ dark, col, glyph="↔", kind="drag", children, done=false, doneLabel, style }) {
  const anim = done ? {scale:1,x:0,y:0}
    : kind==="drag" ? {x:[0,5,0]}
    : kind==="up"   ? {y:[0,-4,0]}
    : kind==="down" ? {y:[0,4,0]}
    : {scale:[1,1.22,1]}
  return (
    <span style={{display:"inline-flex",alignItems:"center",gap:"0.5rem",
      fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
      letterSpacing:"0.08em",textTransform:"uppercase",color:TXT(col, dark),
      background:dark?`${col}22`:`${col}12`,border:`1.5px solid ${col}`,
      borderRadius:20,padding:"0.42rem 1rem", ...style}}>
      <motion.span aria-hidden="true" animate={anim}
        transition={done ? {duration:0} : {duration:1.5,repeat:Infinity,ease:"easeInOut"}}
        style={{display:"inline-block"}}>{done ? "✓" : glyph}</motion.span>
      <span>{done && doneLabel ? doneLabel : children}</span>
    </span>
  )
}

// The scoped inline-emphasis rule for `.mcq-explain` markup, held as one
// shared constant so any block that renders the class injects the same rule.
// A number as the chapter writes it. Every figure and every sentence here
// prints a true minus sign, so a computed coordinate has to as well, or the
// same value appears two ways on one screen.
const num = (v) => String(v).replace("-", "\u2212")

const MCQ_EXPLAIN_CSS = `.mcq-explain strong { font-family:'DM Mono',monospace; font-weight:800; color:color-mix(in srgb, currentColor 26%, var(--emph, #2d5a4e)); }`

// The hue as a solid surface for a band that carries white type. The three
// accents are tuned to be read AS text on the page, which is exactly what
// makes them too light to be read ON, so a filled band takes the deeper one.
const _FILL = { "#c8602a":"#ab5224", "#d4703a":"#ab5224",
                "#2d5a4e":"#2d5a4e", "#4a8070":"#2d5a4e",
                "#a8893e":"#816930", "#b89848":"#816930" }
const FILL = (c) => _FILL[c] || c

// WHERE IT WENT. A wrong pick used to be answered with a shrug and the real
// explanation held back until the reader guessed right, so the one moment
// they most needed a sentence was the one moment they got none. This is that
// sentence: it names the specific move that was missed, never the answer.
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
        color:TXT("#A32D2D", dark),marginBottom:"0.3rem"}}>{tr("where it went", "dove è andata storta")}</div>
      <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.6,
        overflowWrap:"anywhere"}}>{children}</div>
    </motion.div>
  )
}

// The working. It used to wear a "📐 HOW IT FOLLOWS" header, which is a
// caption announcing that an explanation is about to happen, directly above
// the explanation happening.
function Reasoning({ dark, children }) {
  const pal = P(dark)
  return (
    <div className="mcq-explain" style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75,
      overflowWrap:"anywhere"}}>
      <style>{MCQ_EXPLAIN_CSS}</style>
      {children}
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
          letterSpacing:"0.16em",textTransform:"uppercase",color:"rgba(255,255,255,0.97)"}}>
          {tr("the one thing to keep", "l'unica cosa da tenere")}
        </div>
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

// ── No practice mode in this file ────────────────────────────────────────────
// `view` is seeded from the `mode` prop, so it can hold "practice", but
// Module.jsx mounts every chapter as <ModuleComponent mode="learn"> and no
// branch here renders a practice view, so such a mount falls through to the
// learn render. The only practice that
// runs is PracticeSession; a second question bank, scoring and set of coach
// lines here would drift away from it with nobody able to see the drift.

// `label` exists for the one or two places where "Continue" is weaker than
// naming the move, such as the button that turns the two equations into a
// grid. Those used to be hand-rolled buttons with their own styling, which
// is how the matrix slide ended up with a 1.03rem ghost button where every
// other page has this one.
// ONE PRESS, ONE MEANING. This button used to do two different jobs: open
// the next stretch of a slide, and leave the slide. The first job no
// longer exists, because no slide in this chapter is built out of pages
// that replace each other any more, so the button means exactly what it
// means in Combinatorics: the slide is finished, here is the next one, and
// the reader arrives at the top of it with the chapter header in view.
function Next({ dark, onClick, label }) {
  const pal = P(dark)
  return (
    <motion.button data-kaus-next="" data-hold="" onClick={() => { onClick && onClick(); scrollPageToTop() }}
      whileHover={{ y:-2, boxShadow:"0 6px 20px rgba(200,96,42,0.3)" }}
      whileTap={{ scale:0.96 }}
      style={{ display:"block", margin:"0.6rem auto 0", padding:"0.72rem 2.1rem",
               background:pal.warmF, border:"none", borderRadius:12,
               color:"#fff", fontSize:"1.2rem", fontWeight:700, cursor:"pointer" }}>
      {label || tr("Continue →", "Continua →")}
    </motion.button>
  )
}

// Four hues that identify the four option slots in a challenge, so A, B, C
// and D are told apart by colour and not only by a letter. They are
// deliberately NOT the palette's sage or the wrong-answer red: those two mean
// "correct" and "incorrect" everywhere in this app, and an option must not
// look like it is already giving the answer away before it has been picked.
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
//   ExFacts    a row of 2-4 parallel things being contrasted
//   ExSteps    an argument that has to be walked in order
//   ExFormula  the one expression the whole thing reduces to
//   ExNote     the aside, the trap, the "watch out"
export function ExSteps({ dark, steps = [], accent }) {
  const pal = P(dark)
  const col = accent || pal.sand
  return (
    // The emphasis inside a step was plain bold, which in a serif paragraph
    // reads as shouting rather than pointing. It takes the step's own accent
    // instead, set once here as a custom property so the rule can live in one
    // stylesheet rather than in every step.
    <div className="ex-steps" style={{display:"flex",flexDirection:"column",gap:"0.15rem",marginTop:"0.2rem","--emph":col}}>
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
  )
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

export function ExNote({ dark, children, accent, label=tr("One more thing", "Ancora una cosa") }) {
  const pal = P(dark)
  const col = accent || pal.warm
  return (
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.22}}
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
            style={{display:"inline-block",fontSize:"1.12rem"}}>💡</motion.span>
          {tr("Give me a hint", "Dammi un suggerimento")}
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
                fontWeight:800,textTransform:"uppercase",letterSpacing:"0.11em"}}>{tr("Hint", "Suggerimento")}</span>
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

// This badge carries each slide's actual takeaway rather than a caption, so
// it is set at 0.96rem and not at caption size.
function LevelBadge({ dark, label }) {
  const pal = P(dark)
  return (
    <div style={{ fontFamily:"'DM Mono',monospace", fontSize:"1.03rem", fontWeight:800,
                  letterSpacing:"0.08em", textTransform:"uppercase", lineHeight:1.5,
                  color:pal.sageT, textAlign:"center", margin:"0.7rem 0 0.35rem" }}>
      ✓ {label}
    </div>
  )
}

// ── playSound shim ─────────────────────────────────────────────────────────────
// Browsers cap live AudioContexts per document, WebKit at four to six, and a
// single Learn pass fires this forty-odd times, so building a new context per
// call would throw past the cap, the bare catch would swallow it, and every
// sound in the module would go silent for the rest of the session with
// nothing in the console. One context, created on first use and reused,
// avoids all of that.
// The context is shared with every other sound in the app. See audio.js:
// each file solving the cap on its own is what put the application past it.
function audioCtx() { return sharedAudioCtx() }
function playSound(type) {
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

// ── Drag-based gauge: colored fill track + oversized thumb, no native <input> ──
function DragGauge({ value, min, max, step=1, onChange, color, dark, disabled, ariaLabel, valueText }) {
  const trackRef = useRef(null)
  const [dragging, setDragging] = useState(false)
  function valAt(clientX) {
    const rect = trackRef.current.getBoundingClientRect()
    const t = Math.min(1, Math.max(0, (clientX - rect.left - 14) / Math.max(1, rect.width - 28)))
    const raw = min + t*(max-min)
    return Math.round(raw/step)*step
  }
  function down(e) { if(disabled) return; e.currentTarget.setPointerCapture(e.pointerId); setDragging(true); onChange(valAt(e.clientX)) }
  function move(e) { if(dragging && !disabled) onChange(valAt(e.clientX)) }
  function up() { setDragging(false) }
  const pct = ((value-min)/(max-min))*100
  return (
    <div ref={trackRef}
      {...sliderKeys({value, min, max, step: step, onChange: onChange, disabled: disabled})}
      {...sliderAria({value, min, max, label: ariaLabel, valueText, disabled: disabled})}
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
      style={{position:"relative",flex:"1 1 0",minWidth:0,height:34,display:"flex",alignItems:"center",
        touchAction:"none",cursor:disabled?"default":dragging?"grabbing":"grab",opacity:disabled?0.5:1}}>
      <div style={{position:"absolute",left:0,right:0,top:"50%",transform:"translateY(-50%)",
        height:8,borderRadius:999,background:dark?"#2a2620":"#e8e2d6",overflow:"hidden",pointerEvents:"none"}}>
        <div style={{height:"100%",width:`calc(${pct}% + ${(14 - pct*28/100).toFixed(2)}px)`,background:color,borderRadius:999}}/>
      </div>
      <motion.div animate={{left:`calc(${pct}% + ${(14 - pct*28/100).toFixed(2)}px)`}} transition={dragging?{duration:0}:{type:"spring",stiffness:420}}
        style={{position:"absolute",top:"50%",width:28,height:28,borderRadius:"50%",boxSizing:"border-box",
          background:color,border:"3px solid #fff",boxShadow:"0 2px 10px rgba(0,0,0,0.38)",
          transform:"translate(-50%,-50%)",pointerEvents:"none"}}/>
    </div>
  )
}

// ── HELPER ────────────────────────────────────────────────────────────────────
function NumInputCSS() {
  return (
    <style>{`
      .sm-numinput{transition:border-color 0.15s ease, box-shadow 0.15s ease, transform 0.12s ease;}
      /* A mechanical "wrap every colour in TXT()" pass once ran over this
         template literal. TXT is a JavaScript helper, not a CSS function,
         and its unclosed paren swallowed the rest of each rule, so both
         were silently discarded and the only keyboard-driven control in the
         chapter had no hover and no focus ring. Literal hex, as CSS needs. */
      /* ONLY THE LIFT BELONGS HERE, and working that out took measuring the
         rendered styles rather than reading the file. The cell sets its
         border as an inline style, which beats any class rule, and
         index.css sets border-color and box-shadow with !important on
         input:focus for every input in the app, which beats this one. So a
         border or a
         shadow written here is a line of CSS that reads as though it does
         something and does not: the colour ring is already the global
         rule’s job, and a keyboard focus gets the stronger outline from
         :focus-visible on top of it. What this class can still add, because
         nothing else claims it, is the small lift that says the cell is
         live under your finger. */
      .sm-numinput:hover{transform:scale(1.02)}
      .sm-numinput:focus{transform:scale(1.04)}
      /* The determinant playground and the equations-to-matrix pair are both
         multi-column grids. On a 390px phone a fixed determinant grid
         squeezes its dials to about 40px wide, unusable, and spills the value
         chips 31px off the card, and a fixed matrix pair pushes 50px past the
         screen edge, so both stack below 560px. */
      .sys-detgrid{grid-template-columns:minmax(0,200px) minmax(0,1fr);}
      .sys-detfig{min-width:0;}
      .sys-mxgrid{grid-template-columns:1fr 40px 1fr;}
      @media (max-width:560px){
        .sys-detgrid{grid-template-columns:1fr;}
        .sys-detfig{max-width:210px;margin:0 auto;}
        .sys-mxgrid{grid-template-columns:1fr;}
        /* Rotating a full-width block sweeps its own width into height:
           the arrow’s 348px line became a 348px-tall invisible column lying
           across the "Strip the variables" button below it, and a tap on the
           middle of that button hit the arrow instead. Rotating a 2rem box
           keeps the swept area the size of the glyph. */
        .sys-mxarrow{width:2rem;margin-left:auto;margin-right:auto;transform:rotate(90deg);}
      }
    `}</style>
  )
}

// ── Propagation-standard additions (see _PROPAGATION_STANDARD.md) ────────────
// Anti-repeat picker for coach lines that fire from repeatable interactions,
// identical to the one in QuadraticModule.jsx so a reader who has met it once
// does not have to read it again.
// ── The slide tally and its verdict ──────────────────────────────────────────
// Everything else Pi says inside a chapter is about the mathematics: the
// bridge before a question, the tip inside it, the reaction to the pick. All
// of that is true of the question and none of it true of the person
// answering, so a slide could be finished without anybody having noticed how
// it went.
//
// This is the tally. Every question in the chapter reports one line when it
// is finally solved: right first time or not, hint opened or not, how many
// attempts it took. At the foot of the slide Pi reads that back. It is
// deliberately not a score: a slide answered perfectly and a slide fought
// through both get something worth hearing, and the second one gets the
// better sentence, because it is the one that actually taught something.
//
// Module scope rather than state: nothing here should cause a render, the
// slides stay mounted for the whole session anyway, and the component clears
// it on mount so re-entering the chapter starts from nothing.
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
  const it = VARIANT_IT.get(arr)
  const twin = it && it[arr.indexOf(out)]
  return twin ? tr(out, twin) : out
}

// Two pools, because one line cannot cover both kinds of question this module
// asks. A reader who has just chosen between elimination and substitution, or
// engineered a multiplier, has made a MOVE. A reader who has just read a
// determinant off a grid, or said what 0 = 2 means, has moved nothing: telling
// them they "went for the move that actually cancels something" names a move
// that never happened.
//
// METHOD: for the questions where a move was chosen. Each line names something
// specific to solving systems rather than generic praise that would fit any
// other module unchanged.
const METHOD_CORRECT = [
  "There it is. You went for the move that actually cancels something.",
  "Yes. You read the system before grabbing a method, and the skill is mostly that.",
  "Exactly. The equations gave that away and you caught it.",
  "That is the shortcut, spotted instead of ground out.",
  "Right. A call like that saves you three lines of algebra.",
  "Two equations, one clean move. That is the trick.",
  "You are reading the coefficients now, not guessing at them.",
  "Right. The method that keeps the page in whole numbers is almost always the one to take.",
  "Yes. You picked the move that removes a variable rather than the one you know best.",
  "Correct, and the system told you which one. It usually does.",
]

// Companion pool for wrong picks on a move: encouraging, never a scold.
// A SHARED LINE MAY ASK, NEVER DIAGNOSE. This pool is drawn from at random on
// every wrong pick in the module, so no line in it can know which question it
// landed on. Lines that asserted what the reader had just done were therefore
// bluffing on most of the questions they reached, and a line that asserted how
// many options the card held was false wherever a question has fewer. A line
// may ask, or name something worth checking; the sentence that says what
// actually went wrong is the per-question note, written for its own question,
// and it is the only thing allowed to diagnose.
const METHOD_WRONG = [
  "No. Look again at what those coefficients let you do. They are the whole hint.",
  "Not that one. Is anything already alone, or already set up to cancel.",
  "No. Two equations are two constraints, so ask what each one forbids rather than what it says.",
  "Close. One of the other moves fits this pair better than yours does.",
  "No. Trace what that choice does to x and to y separately. A move that clears one and wrecks the other is not a move.",
  "Not it. Line the coefficients up again before you pick.",
  "No. Which variable disappears if you simply add the two equations as they stand.",
  "Not that. Ask which move needs no division, because that is the one the page thanks you for.",
  "Close. Say what you would have to multiply by, and then ask whether you want to.",
]

// READ: for the questions where the answer was already on the page and the
// job was to see it. Nothing here claims a move was made.
const READ_CORRECT = [
  "Read, not guessed. That is the difference.",
  "Yes. You looked at what was actually in front of you.",
  "Exactly. It was already on the page, waiting to be noticed.",
  "Right, and you got there without solving anything.",
  "That is it, and you took it off the numbers rather than off a rule.",
  "Correct. The system had already said that, out loud, before any method started.",
  "Yes. Nothing was computed there, which is the cheapest kind of right answer.",
  "Right. Two lines on a grid can only meet in so many ways, and you knew which.",
  "That one. You asked what the equations are, not what to do with them.",
]

// The same pools in Italian, line for line. randomVariant draws the English
// line (one memory for both languages) and hands back its Italian twin.
const METHOD_CORRECT_IT = [
  "Eccola. Sei andato sulla mossa che cancella davvero qualcosa.",
  "Sì. Hai letto il sistema prima di afferrare un metodo, e l'abilità è soprattutto questa.",
  "Esatto. Le equazioni lo lasciavano capire e tu l'hai colto.",
  "Questa è la scorciatoia, vista invece che macinata.",
  "Giusto. Una scelta così ti risparmia tre righe di algebra.",
  "Due equazioni, una mossa pulita. Il trucco è questo.",
  "Adesso leggi i coefficienti, non tiri a indovinarli.",
  "Giusto. Il metodo che tiene la pagina in numeri interi è quasi sempre quello da prendere.",
  "Sì. Hai scelto la mossa che toglie una variabile, non quella che conosci meglio.",
  "Corretto, ed è il sistema che ti ha detto quale. Di solito lo fa.",
]
const METHOD_WRONG_IT = [
  "No. Guarda di nuovo che cosa ti permettono di fare quei coefficienti. Sono tutto l'indizio.",
  "Non quella. C'è qualcosa già isolato, o già pronto a cancellarsi?",
  "No. Due equazioni sono due vincoli, quindi chiediti che cosa vieta ciascuna invece di che cosa dice.",
  "Vicino. Una delle altre mosse si adatta a questa coppia meglio della tua.",
  "No. Segui che cosa fa quella scelta a x e a y separatamente. Una mossa che ne sistema una e rovina l'altra non è una mossa.",
  "Non è quella. Rimetti in fila i coefficienti prima di scegliere.",
  "No. Quale variabile sparisce se sommi semplicemente le due equazioni così come sono?",
  "Non quella. Chiediti quale mossa non ha bisogno di divisioni, perché è quella per cui la pagina ti ringrazia.",
  "Vicino. Di' per che cosa dovresti moltiplicare, e poi chiediti se ti conviene.",
]
const READ_CORRECT_IT = [
  "Letto, non indovinato. La differenza è questa.",
  "Sì. Hai guardato quello che avevi davvero davanti.",
  "Esatto. Era già sulla pagina, aspettava solo di essere notato.",
  "Giusto, e ci sei arrivato senza risolvere niente.",
  "È questo, e l'hai preso dai numeri invece che da una regola.",
  "Corretto. Il sistema l'aveva già detto, ad alta voce, prima che cominciasse qualunque metodo.",
  "Sì. Lì non si è calcolato niente, che è il tipo di risposta giusta più economico.",
  "Giusto. Due rette su una griglia possono incontrarsi solo in pochi modi, e tu sapevi quale.",
  "Questa. Ti sei chiesto che cosa sono le equazioni, non che cosa farci.",
]
const READ_WRONG_IT = [
  "No. Torna a quello che c'è scritto e rileggilo prima di decidere che cosa vuol dire.",
  "Non quella. Qualcosa che è già sulla pagina la esclude.",
  "No. Di' ad alta voce che cos'è davvero ogni numero che hai davanti, poi scegli di nuovo.",
  "Vicino, ma una riga che hai già accettato rende impossibile questa.",
  "No. Rileggi la domanda e di' esattamente che cosa chiede.",
  "Non è quella. Descrivi con parole tue la cosa di cui parla la domanda, poi scegli di nuovo.",
  "No. Controlla che cosa chiede davvero la domanda prima di controllare i conti.",
  "Vicino. La premessa sopra le opzioni lavora più di quanto sembri.",
]

const READ_WRONG = [
  "No. Go back to what is written and read it again before deciding what it means.",
  "Not that. Something already on the page rules it out.",
  "No. Say out loud what each number in front of you actually is, then pick again.",
  "Close, but a line you have already accepted makes that one impossible.",
  "No. Read the question once more and name exactly what it is asking for.",
  "Not it. Describe the thing the question is about in your own words, then pick again.",
  "No. Check what the question is actually asking before you check your arithmetic.",
  "Close. The setup above the options is doing more work than it looks like.",
]
const VARIANT_IT = new Map([
  [METHOD_CORRECT, METHOD_CORRECT_IT], [METHOD_WRONG, METHOD_WRONG_IT],
  [READ_CORRECT, READ_CORRECT_IT], [READ_WRONG, READ_WRONG_IT],
])




// The canonical local MCQ equivalent for every discrete multiple-choice
// question in this module's Learn slides: a real "Show hint" button,
// request-only, inline recolouring on pick, a wrong pick that never locks the
// question, and Pi's reaction embedded directly in the feedback panel via a
// small live Coach avatar. There is no "Pi's challenge" ceremony: it mounts
// as plain in-flow content like everything else on the slide.
// `wrongNotes` is the optional per-option version of `wrongNote`: an array
// indexed the same way as `options`, so a question whose wrong answers are
// wrong for genuinely different reasons can answer the one that was picked
// instead of saying one thing to everybody. Entries may be left empty, and
// anything missing falls back to `wrongNote`.
function MCQCard({given,  dark, topic=tr("Check the idea", "Verifica l'idea"), flavour, bridge, prompt, options, correct, explanation, takeaway, hint, wrongNote, wrongNotes, onDone, accent, pool="read", coachTip, slide, correctMsgRef: sharedCorrectRef, wrongMsgRef: sharedWrongRef }) {
  const pal = P(dark)
  const [picked, setPicked] = useState(null)
  // What the slide's verdict is built from. Refs, not state: none of this is
  // drawn by this card, so none of it should cause it to render.
  const ctxSlide = useContext(SlideCtx)
  const triesRef = useRef(0)
  const hintRef = useRef(false)
  // Seventeen of the twenty modules deal their options in a random order and
  // map `correct` through it. These two did not, so the option the author
  // wrote first was the option the reader saw first, and the author writes
  // the right one first: on every hard-coded question in this module the
  // answer sat at the top of the list. A reader who notices that scores full
  // marks without doing any mathematics, which is the one thing a practice
  // question must not allow. Same deal as everywhere else: shuffle the
  // indices once per mount, and ask where `correct` landed.
  const [shuffled] = useState(()=>{const idx=options.map((_,i)=>i);for(let i=idx.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[idx[i],idx[j]]=[idx[j],idx[i]]};return idx})
  const newCorrect = shuffled.indexOf(correct)
  const solved = picked === newCorrect
  const col = accent || pal.sand
  const [reaction, setReaction] = useState("")
  // ONE shared anti-repeat ref pair, handed down by a slide that mounts
  // several questions, so two questions answered back to back can never land
  // on the identical reaction line. A ref created fresh inside every instance
  // only ever stops ONE question repeating itself, never two siblings on the
  // same slide, and never two consecutive steps of one wizard, which remount
  // per step. A lone question passes nothing and keeps its own private refs.
  const localCorrectRef = useRef(-1)
  const localWrongRef = useRef(-1)
  const correctMsgRef = sharedCorrectRef || localCorrectRef
  const wrongMsgRef = sharedWrongRef || localWrongRef
  // A call site can hand Pi a real `coachTip`, the rule that applies, the
  // trap, what to look at first. It rides in with the hint under the
  // options rather than being a second bubble over the question.
  const { setup: promptSetup, ask } = splitAsk(prompt, col)
  // A prompt that is one bare question has no set-up of its own. The
  // hand-over line written for that question is exactly what Pi should be
  // saying at that moment, so it becomes the set-up rather than being
  // rendered as a separate bubble above the card.
  const setup = promptSetup || (bridge || null)
  const spoken = [typeof setup === "string" ? setup : "", askText(prompt)]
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

  function pick(i) {
    if (solved) return // locked only once correct; wrong picks stay open
    setPicked(i)
    // `i` is the position on screen, not the position in the source array
    const right = i === newCorrect
    triesRef.current += 1
    playSound(right ? "discover" : "wrong")
    setReaction(right
      ? randomVariant(pool==="method" ? METHOD_CORRECT : READ_CORRECT, correctMsgRef)
      : randomVariant(pool==="method" ? METHOD_WRONG   : READ_WRONG,   wrongMsgRef))
    if (right) {
      const meta = { firstTry: triesRef.current === 1, usedHint: hintRef.current,
        tries: triesRef.current }
      record(slide || ctxSlide, meta)
      onDone?.(meta)
    }
  }

  return (
    <div>
      {/* A real CHALLENGE banner sits above every question, an icon, the word
          itself and a coloured gradient underline, so there is no ambiguity
          that the slide has shifted from reading to being tested, and `topic`
          sits in a small filled pill beside it instead of carrying the whole
          weight alone as a tiny grey line. A banner on the same background as
          the lesson above it, over a vertical stack of full-width buttons,
          still reads as more page rather than as a moment, so this is a
          self-contained arena: its own bordered, tinted panel with a soft
          glow in the slide's colour, the question in a card of its own at
          1.55rem, and the options in a responsive grid where each letter
          carries its own hue and deals itself in one at a time. */}
      <div className="kaus-challenge" style={{ position:"relative", overflow:"hidden", borderRadius:20,
        border:`2px solid ${col}4d`, padding:"1.25rem clamp(0.8rem, 3.6vw, 1.35rem) 1.35rem",
        background: dark
          ? `linear-gradient(150deg, ${col}16, rgba(0,0,0,0.18) 62%)`
          : `linear-gradient(150deg, ${col}0f, rgba(255,255,255,0.7) 62%)`,
        boxShadow: dark ? `0 10px 34px ${col}22` : `0 10px 30px ${col}1a` }}>
        <div aria-hidden="true" style={{ position:"absolute", top:-70, right:-60, width:200, height:200,
          borderRadius:"50%", background:col, opacity:dark?0.14:0.09, filter:"blur(60px)",
          pointerEvents:"none" }}/>

        {/* A QUESTION IS A QUESTION AND A SET OF ANSWERS. EVERYTHING ELSE WENT.
            What used to stand between the figure above and the options: a
            coach bubble captioned "before you answer", a banner with an icon
            and a flavour headline, a pill repeating the topic, an eyebrow
            reading "The question", a SECOND coach read of the prompt, a hint
            button, and a rule saying "Pick one of 4". Seven pieces of
            furniture, three hundred pixels, and by the time the reader had
            scrolled past them the figure the question is ABOUT was off the
            top of the screen. A question you cannot see the subject of is
            not a question, it is a memory test.

            So the card holds the ask and the answers. Pi is in it, small, to
            the left, and Pi READS the question, which costs no space at all
            because the line he says is the line already on the card. The
            hint moves under the options and `coachTip` rides in with it. */}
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
          {/* `given` here is an ARRAY of equation lines, not a node, so it
              goes through AskBlock's own Given renderer: a bordered panel
              with one line per equation at hero size. Rendered raw it came
              out as the two equations concatenated into one string. */}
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

        <div style={{ position:"relative", display:"grid", gap:"0.65rem",
          gridTemplateColumns:"repeat(auto-fit,minmax(min(255px, 100%), 1fr))" }}>
          {shuffled.map((origIdx,i)=>{
            const opt = options[origIdx]
            const hue = OPT_HUES(dark)[i % 4]
          const hueT = OPT_HUES_T(dark)[i % 4]
            const isPicked = i===picked
            const isCorrectPick = isPicked && solved
            const isWrongPick = isPicked && picked!==null && !solved
            const dimmed = solved && !isPicked   // Dim only once the question is solved. Fading the alternatives after a wrong pick makes them look disabled exactly when the reader should be trying another one.
            let bg=dark?"rgba(255,255,255,0.03)":"#fff", brd=`${hue}55`, txt=pal.ink, fw=600, sh="none"
            if (isCorrectPick) { bg = dark?"rgba(45,90,78,0.24)":"rgba(45,90,78,0.1)"; brd=pal.sage; txt=pal.sage; fw=800; sh="0 6px 20px rgba(45,90,78,0.28)" }
            if (isWrongPick) { bg = dark?"rgba(163,45,45,0.22)":"rgba(163,45,45,0.11)"; brd="#A32D2D"; txt="#A32D2D"; sh="0 6px 20px rgba(163,45,45,0.22)" }
            return (
              <motion.button key={i}
                initial={{opacity:0,y:14,scale:0.97}}
                animate={ isWrongPick
                  ? { opacity:1, y:0, scale:1, x:[0,-7,7,-5,5,0] }
                  : { opacity: dimmed ? 0.55 : 1, y:0, scale:1, x:0 } }
                transition={ isWrongPick
                  ? { x:{ duration:0.42 } }
                  : { delay:0.06+i*0.07, type:"spring", stiffness:290, damping:22 } }
                whileHover={!solved?{y:-3,scale:1.02,boxShadow:`0 10px 24px ${hue}3d`}:{}}
                whileTap={!solved?{scale:0.975}:{}}
                onClick={()=>pick(i)}
                style={{ background:bg, border:`2px solid ${brd}`, borderRadius:16, padding:"0.95rem 1.05rem",
                  textAlign:"left", color:TXT(txt, dark), fontSize:"1.3rem", fontWeight:fw, cursor:solved?"default":"pointer",
                  display:"flex", alignItems:"center", gap:"0.8rem", width:"100%", fontFamily:"inherit",
                  lineHeight:1.4, boxShadow:sh }}>
                <span style={{ fontFamily:"'DM Mono',monospace", fontSize:"1.12rem", width:36, height:36, flexShrink:0,
                  fontWeight:800, display:"flex", alignItems:"center", justifyContent:"center", borderRadius:12,
                  background: isCorrectPick ? pal.sageF : isWrongPick ? "#A32D2D" : `${hue}1f`,
                  border: `1.5px solid ${isCorrectPick ? pal.sage : isWrongPick ? "#A32D2D" : `${hue}80`}`,
                  color: TXT((isCorrectPick||isWrongPick) ? "#fff" : hueT, dark)}}>
                  {isCorrectPick ? "✓" : isWrongPick ? "✗" : String.fromCharCode(65+i)}
                </span>
                <span style={{ minWidth:0 }}>{opt}</span>
              </motion.button>
            )
          })}
        </div>
        {/* The hint lives under the options, where a reader who is stuck
            goes looking for it, instead of above them where it is one more
            thing to read past. `coachTip` rides in with it: a reader who
            opens the hint wants everything there is, and one who does not is
            not interrupted by a second bubble. */}
        {(hint||coachTip)&&<div style={{position:"relative",marginTop:"0.85rem"}}>
          <HintButton dark={dark} accent={col}
            onOpen={()=>{ hintRef.current = true }}
            hint={hint} tip={coachTip}/>
        </div>}
        <AnimatePresence>
          {picked !== null && (
            <motion.div initial={{opacity:0,y:-6}} animate={{opacity:1,y:0}} exit={{opacity:0}}
              className="kaus-ansx kaus-cardx" style={{ marginTop:"1rem", padding:"1.05rem 1.2rem", borderRadius:12,
                background: solved ? (dark?"rgba(45,90,78,0.15)":"rgba(45,90,78,0.11)") : (dark?"rgba(163,45,45,0.15)":"rgba(163,45,45,0.11)"),
                border:`2px solid ${solved?pal.sage:"#A32D2D"}`,
                boxShadow: solved ? "0 6px 22px rgba(45,90,78,0.18)" : "0 6px 22px rgba(163,45,45,0.15)" }}>
              <div style={{ marginBottom:"0.7rem" }}>
                <Coach mood={solved?"correct":"wrong"} message={reaction || (solved ? tr("Correct", "Giusto") : tr("Not quite", "Non proprio"))} size={36} showBubble={true} autoSpeak dark={dark}/>
              </div>
              {/* A labelled reasoning header separates this block from the
                  reaction above it, and the scoped `.mcq-explain` rule gives
                  every <strong> written into these explanations a monospace
                  face and a coloured rule underneath, so the values and the
                  punchline pop out of the prose without being cut out of the
                  sentence around them. */}
              {/* THE WORKING LEADS AND THE POINT CLOSES. These were the
                  other way round: the general statement first, then the
                  numbers that make it true. A reader who has just answered a
                  question about particular numbers is handed the
                  generalisation before the reason for it, which is the one
                  order in which neither lands. And a wrong pick used to get
                  both panels withheld and a shrug in their place; it gets
                  the one sentence that says where it went. */}
              {solved ? (
                <>
                  <Reasoning dark={dark}>{explanation}</Reasoning>
                  <Takeaway dark={dark} col={col}>{takeaway}</Takeaway>
                </>
              ) : (
                <>
                  {/* `picked` is the position ON SCREEN after the deal, so
                      it has to be mapped back through the order before it can
                      index a source-ordered list. */}
                  <WrongNote dark={dark}>
                    {(wrongNotes && picked !== null && wrongNotes[shuffled[picked]]) || wrongNote}
                  </WrongNote>
                  <div style={{ fontSize:"1.2rem", color:pal.ink, lineHeight:1.75 }}>
                    {tr("Card is still open. Go again.", "La scheda è ancora aperta. Riprova.")}
                  </div>
                </>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  )
}

// Per-slide narration that never blocks the content below it. Pi has one
// short line about the slide's topic but does not speak on mount: it waits
// for the reader's first interaction, pointerdown or scroll, speaks once,
// then gets out of the way. Copied near-verbatim from the finalized
// QuadraticModule.jsx reference.
function SlideIntro({ dark, beats }) {
  const [open, setOpen] = useState(false)
  const anchorRef = useRef(null)

  // Two correct decisions meet badly here. Every slide that has been visited
  // STAYS MOUNTED, hidden with display:none, so Previous keeps its answers.
  // This intro arms a listener on `window`, which does not care which slide
  // is on screen, so a click on Next is itself a pointerdown: the slide being
  // left opens ITS intro while hidden, and its Coach speaks with priority,
  // which by design interrupts whatever else is talking. Two guides then
  // advance their beats against each other, each killing the other's line,
  // and the box on screen appears, dies mid sentence, and comes back. With
  // eight or nine slides per module that compounds.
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
  // the voice channel and fight the next slide's intro for it. Close it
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

// A module-level concept-hook slide: two independent roads, drawn on a small
// illustrated map, that travel on their own business and meet at exactly one
// junction. One real situation is walked through underneath it in plain
// words, the core idea is spoken by the junction itself, and
// "what’s ahead" is a roadmap itinerary rather than a third card row. Slide1
// keeps its own interactive hook; this one purely sets up WHY a system of
// equations matters before any mechanics.
// Every interactive element states, in one short line each: what it lets you
// change, what to watch while you change it, and what it proves. A playground
// that cannot answer the third one is a toy. Three chips, the third carrying
// the weight.

// ── The reader opens the next part themselves ────────────────────────────────
// A question is answered, the explanation lands, and the next stretch of the
// slide was already there underneath it. Nothing marked where one ended and
// the other began, so a reader who had just finished reading an answer found
// themselves inside something else without noticing the join, and sometimes
// inside a second question. Simone: "non so dove finisce la spiegazione alla
// mia risposta precedente e dove inizia la spiegazione successiva".
//
// This is NOT a Continue. It changes no page and scrolls nothing: it appends
// the next stretch below itself and gets out of the way. What it buys is the
// join, said out loud and chosen by the reader rather than arriving on its
// own. It carries the name of what is coming, so pressing it is a decision
// and not a shrug.
// The chapter's seam is the shared Seam now, keeping its own name for the
// call sites. See the note on Seam in slideKit for why the capsule went.
function MoreHere({ dark, accent, children, onClick, done, step, of }) {
  const pal = P(dark)
  return <Seam dark={dark} accent={accent || pal.warm} done={done}
    onClick={onClick} step={step} of={of} label={children}/>
}

// ── A visible seam between the parts of a long slide ─────────────────────────
// A slide is one page that grows downward, which is right, but a page that
// grows for eight thousand pixels with no seam in it reads as one undivided
// scroll: you press, more arrives, you press again, and nothing ever tells
// you that a part finished and another started. Simone: "non mi piace per
// niente che sia tutto così continuo ma senza chiarezza, organizzazione,
// solo una dopo l'altra, clicchi e vai avanti".
//
// This is the seam, and it is deliberately not a button. A Continue in the
// middle of a slide is what the chapter spent a week removing, because every
// one of them swapped the page out from under the reader. A rule, a number
// and four words cost nothing, move nothing, and say the one thing that was
// missing: you have finished a part, here is the next one.
// NO COUNTER ON THE MARK. Each of these carried a 1/4, 2/4, 3/3 pill, and
// Simone: "sta cosa 1/4 Find it by eye dell' 1/4 e tutti gli altri, non mi
// piace per niente, rimuovila." A fraction on a heading is a progress bar
// nobody asked for, it fights the slide counter the chapter already has at
// the top of every page, and the denominators were not even consistent
// between one slide and the next. The mark keeps its job, which is to say
// a part has finished and name the next one.
function StageMark({ dark, children, accent }) {
  const pal = P(dark)
  const col = accent || pal.warm
  return (
    <motion.div initial={{opacity:0}} whileInView={{opacity:1}} viewport={{once:true}}
      transition={{duration:0.35}}
      style={{display:"flex",alignItems:"center",gap:"0.6rem",
        margin:"1.6rem 0 1rem"}}>
      <span aria-hidden="true" style={{flexShrink:0,width:9,height:9,borderRadius:"50%",
        background:col}}/>
      {/* IT USED TO BE CUT OFF WITH AN ELLIPSIS. At 320 "A DISTANCE IS AN
          EQUATION" needs 269px and had 215, so the reader was shown "A
          DISTANCE IS AN EQUA…". A heading wraps; the rule beside it is what
          shrinks. */}
      <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
        letterSpacing:"0.12em",textTransform:"uppercase",color:TXT(col, dark)}}>{children}</span>
      <span aria-hidden="true" style={{flex:1,height:2,borderRadius:1,
        background:dark?`${col}44`:`${col}33`}}/>
    </motion.div>
  )
}


// ── The cinema group, walked by hand ─────────────────────────────────────────
// The three attempts used to be printed as three finished rows. Simone's
// standing objection to pages of finished text applies to finished tables
// too: the reader watches somebody else do the only interesting thing on
// the screen. One button, and they do the search themselves, each press
// swaps one adult for a kid and prices the group again, which is exactly
// the move the whole chapter later replaces with algebra.
function TicketWalk({ dark }) {
  const pal = P(dark)
  const [k, setK] = useState(0)             // how many of the seven are kids
  const cost = 10 * (7 - k) + 6 * k
  const hit = cost === 62
  return (
    <div style={{margin:"0.2rem 0 1rem"}}>
      <div style={{display:"flex",flexDirection:"column",gap:"0.55rem",marginBottom:"0.8rem"}}>
        {Array.from({length:k+1}).map((_, i) => {
          const c = 10 * (7 - i) + 6 * i
          const ok = c === 62
          return (
            <motion.div key={i} initial={{opacity:0,x:-6}} animate={{opacity:1,x:0}}
              style={{display:"flex",alignItems:"baseline",gap:"0.5rem",flexWrap:"wrap",
                fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
                color:ok?TXT(pal.sand, dark):pal.ink2,fontWeight:ok?800:500}}>
              <span>{tr(<>{7 - i} adult{7 - i === 1 ? "" : "s"}, {i} kid{i === 1 ? "" : "s"}</>, <>{7 - i} {7 - i === 1 ? "adulto" : "adulti"}, {i} {i === 1 ? "bambino" : "bambini"}</>)}</span>
              <span aria-hidden="true">→</span>
              <span>{tr(<>€{c}</>, <>{c} €</>)}</span>
              <span style={{fontFamily:"'Inter',sans-serif",fontSize:"1.03rem",
                fontWeight:ok?700:400,color:ok?TXT(pal.sand, dark):pal.ink2}}>
                {ok ? tr("✓ that is the one", "✓ è questo") : c > 62 ? tr("too much", "troppo") : tr("too little", "troppo poco")}
              </span>
            </motion.div>
          )
        })}
      </div>
      <motion.button whileTap={{scale:0.97}}
        onClick={() => setK(v => (hit ? 0 : Math.min(7, v + 1)))}
        style={{border:`2px solid ${pal.sand}`,borderRadius:12,minHeight:50,
          padding:"0.7rem 1.2rem",cursor:"pointer",
          background:hit ? "transparent" : (dark?`${pal.sand}1e`:`${pal.sand}10`),
          color:TXT(pal.sand, dark),fontFamily:"'DM Mono',monospace",
          fontSize:"1.12rem",fontWeight:800}}>
        {k === 0 ? tr("Price a group of seven →", "Fai il conto di un gruppo di sette →") : hit ? tr("↺ Start again", "↺ Ricomincia") : tr("Swap one adult for a kid →", "Scambia un adulto con un bambino →")}
      </motion.button>
    </div>
  )
}

function Slide0({next, dark}) {
  const pal = P(dark)
  // The slide used to end in a Continue button and nothing else: nine blocks
  // read, nothing asked, on the slide carrying the countdown every later
  // slide leans on. The countdown is put in the reader's hands before the
  // rule underneath it is stated.
  // `countDone` gated a second question on this slide that is gone.
  const [freedomDone, setFreedomDone] = useState(false)
  // THE COUNTDOWN WAS THREE CARDS SITTING STILL. No equations, one
  // equation, two equations, and under each one a sentence saying what is
  // left: a whole plane, a line, a point. It is the idea every later slide
  // in this chapter leans on, and it was handed over finished, sixty words
  // of it, on a page that asked nothing of the reader for a hundred and
  // forty one words. The reader adds the equations now, one press at a
  // time, and watches the thing they are allowed to choose from shrink in
  // front of them. The sentence that names what happened arrives after it
  // has happened.
  // Two roads on a tiny map, each its own straight journey, meeting at one
  // junction point. These two are the segments that END at the junction,
  // with the gold dot at their far end. The two short overshoots drawn past
  // the junction are what make it a crossing rather than a meeting.
  const roadA = { x1:24, y1:34, x2:200, y2:106 }   // "2x + y = 7"
  const roadB = { x1:24, y1:196, x2:200, y2:106 }  // "x − y = 2"
  const overA = { x1:200, y1:106, x2:276, y2:137 }
  const overB = { x1:200, y1:106, x2:276, y2:67 }
  const mapRef = useRef(null), mapK = useFigK(mapRef)
  // SIZED BY MEASUREMENT NOW, NOT BY ASSUMPTION. This said the figure gets
  // 250px of a 320px screen, a scale of 0.78, so 15.5 units would render at
  // 12.1px. Measured: the scale is 0.691 and the labels land at 10.7px,
  // under the 11.5px floor. figPx asks for a size ON SCREEN and works the
  // viewBox number out from the width the figure actually got, so it cannot
  // be wrong about the container; at 390 and wider it returns the 15.5 this
  // was drawn with and nothing moves.
  const MAPFS = figPx(11.8, mapK, 15.5)
  return <>
    {/* One sentence, no setup, and no promise about what the module is "all
        about". */}
    <SlideIntro dark={dark} beats={[
      { mood:"exploring", eyebrow:"Coach Pi",
        text:tr("Two roads, going their own way: watch where they’re forced to agree.", "Due strade, ognuna per conto suo: guarda dove sono costrette a mettersi d'accordo.") },
    ]}/>

    <motion.div initial={{opacity:0,y:-6}} animate={{opacity:1,y:0}} style={{marginBottom:"1rem"}}>
      {/* The eyebrow names the subject, the same way every other eyebrow in
          this file does, rather than saying where the reader is in the
          module. It is deliberately not the next slide's own eyebrow, which
          sits one screen away. */}
      <SectionTitle dark={dark} eyebrow={tr("Systems of equations", "Sistemi di equazioni")} accent={pal.warm}>
        {tr("What even is a system of equations?", "Ma che cos'è, poi, un sistema di equazioni?")}
      </SectionTitle>
    </motion.div>

    {/* The hero visual: two converging roads and the one place they are
        forced to agree. */}
    <motion.div initial={{opacity:0,scale:0.97}} animate={{opacity:1,scale:1}} transition={{delay:0.1,duration:0.4}}
      style={{background:pal.card,border:`2px solid ${pal.sand}55`,borderRadius:16,
        overflow:"hidden",marginBottom:"1rem",
        boxShadow:dark?`0 8px 32px ${pal.sand}22`:`0 6px 24px ${pal.sand}14`}}>
      <div style={{background:`linear-gradient(135deg, ${pal.sandF}, ${pal.sandF}e0)`,
        padding:"0.6rem 1.1rem",display:"flex",
        justifyContent:"space-between",alignItems:"center",gap:"0.8rem",flexWrap:"wrap"}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",
          color:"rgba(255,255,255,0.92)"}}>{tr("two roads, one crossing", "due strade, un incrocio")}</div>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,
          color:"#fff"}}>{tr("both true at once", "entrambe vere insieme")}</div>
      </div>
      <div style={{padding:"0.9rem 0.9rem 0.6rem"}}>
      {/* Two roads meeting. What only the map has is the shape of the claim: two separate lines, each going its
          own way, and exactly one place where a point lies on both at once.
          That place is the solution, and this is the slide where the word
          first means something. */}
      <svg ref={mapRef} role="img" aria-label={tr("A map with two roads running across it, one labelled 2x + y = 7 and the other x minus y = 2, each coming in from a different corner. The two roads meet at one place, marked by a gold dot with a ring pulsing out of it and captioned: both true, right here.", "Una mappa attraversata da due strade, una con la scritta 2x + y = 7 e l'altra x meno y = 2, ciascuna che arriva da un angolo diverso. Le due strade si incontrano in un solo posto, segnato da un punto dorato con un anello che pulsa e la didascalia: entrambe vere, proprio qui.")}
        viewBox="0 0 320 220" style={{width:"100%",height:"auto",display:"block"}}>
        <motion.path d={`M ${roadA.x1} ${roadA.y1} L ${roadA.x2} ${roadA.y2}`}
          fill="none" stroke={pal.warm} strokeWidth={4} strokeLinecap="round"
          initial={{pathLength:0}} animate={{pathLength:1}} transition={{delay:0.2,duration:0.75,ease:"easeInOut"}}/>
        <motion.path d={`M ${roadB.x1} ${roadB.y1} L ${roadB.x2} ${roadB.y2}`}
          fill="none" stroke={pal.sage} strokeWidth={4} strokeLinecap="round"
          initial={{pathLength:0}} animate={{pathLength:1}} transition={{delay:0.2,duration:0.75,ease:"easeInOut"}}/>
        {/* The two roads carry on past each other. Stopped at the junction
            they read as two paths that end there, which is a meeting and
            not a crossing. */}
        <motion.path d={`M ${overA.x1} ${overA.y1} L ${overA.x2} ${overA.y2}`}
          fill="none" stroke={pal.warm} strokeWidth={4} strokeLinecap="round"
          initial={{pathLength:0}} animate={{pathLength:1}} transition={{delay:0.95,duration:0.4,ease:"easeOut"}}/>
        <motion.path d={`M ${overB.x1} ${overB.y1} L ${overB.x2} ${overB.y2}`}
          fill="none" stroke={pal.sage} strokeWidth={4} strokeLinecap="round"
          initial={{pathLength:0}} animate={{pathLength:1}} transition={{delay:0.95,duration:0.4,ease:"easeOut"}}/>

        {/* SVG TEXT IS IN VIEWBOX UNITS, NOT PIXELS. This map is 320 units
            wide and is drawn at width:100%, so on a 360px screen it renders
            at 0.78 and the 13-unit road labels came out at 10.2px, the
            12-unit caption at 9.4px, under this module's 12px floor. The
            sizes below are chosen from that scale: 15.5 units x 0.78 is
            12.1px, and on a wider screen they simply grow with everything
            else in the figure. */}
        {/* road labels, at their starting ends */}
        <text x={roadA.x1} y={roadA.y1-10} fontFamily="'DM Mono',monospace" fontSize={MAPFS} fontWeight="700" fill={TXT(pal.warm, dark)}>2x + y = 7</text>
        {/* +17, NOT +22: THE y HUNG OUT OF THE FRAME. At a baseline of 218
            in a 220-unit box the descender of the y was cut, which on a
            320px screen is a visible 1.6px off the bottom of the only
            figure on the chapter's first slide. Measured with ink metrics
            rather than the font's em box: at this size the descender needs
            about 4 units, and 213 leaves them. */}
        <text x={roadB.x1} y={roadB.y1+17} fontFamily="'DM Mono',monospace" fontSize={MAPFS} fontWeight="700" fill={TXT(pal.sage, dark)}>x − y = 2</text>

        {/* THE THREE PINS WENT WITH THE THREE CARDS. A 📡, a ⚡ and a 🎮
            sat along the roads, named only by the card row underneath that
            has since been replaced by one worked example. An emoji on a
            road with nothing to say about it is decoration, and on the
            first figure of the chapter it competes with the only thing in
            the frame that matters, which is the junction. */}
        {/* the junction, where both roads are forced to agree */}
        <motion.circle cx={roadA.x2} cy={roadA.y2} r={9} fill={pal.sand}
          initial={{scale:0}} animate={{scale:1}} transition={{delay:1.02,type:"spring",stiffness:340,damping:14}}/>
        <motion.circle cx={roadA.x2} cy={roadA.y2} r={16} fill="none" stroke={pal.sand} strokeWidth={2}
          initial={{scale:0,opacity:0.8}} animate={{scale:1.6,opacity:0}} transition={{delay:1.06,duration:0.9,ease:"easeOut"}}/>
        {/* textAnchor="middle" would centre this caption ON the junction
            point, but that point sits at x=296 in a 320-wide viewBox, so a
            ~130px-wide string centred there pushes its right half past the
            viewBox edge and is clipped. Right-anchored to a safe inset from
            the edge instead, the whole caption always fits, however close the
            junction itself sits to the border. */}
        {/* The caption used to sit UNDER the junction, and at the size it
            needs to be readable on a 360px screen it reached back across
            the green road. Haloing it out of the road only traded one
            fault for another: a white notch through the road where the
            words crossed it.
            The two roads leave a wide empty wedge between them on the way
            to the junction, and nothing is ever drawn in it. The caption
            lives there now. The wedge CLOSES at the junction, so the
            caption stops at x=230 rather than reaching the dot: at x=288
            the two roads are five units apart and the last word landed on
            the orange one. At 230 the corridor is 39 units tall, the
            caption crosses neither road, and the
            ring pulsing out of the dot carries the eye the rest of the
            way. The halo stays as insurance only. */}
        {/* Below and right of the junction, in the one part of the frame
            no road reaches, with a leader back up to the dot. Anchored
            beside the dot it ran straight through road A. */}
        <motion.line x1={236} y1={168} x2={208} y2={116} stroke={pal.sand} strokeWidth={1.6}
          initial={{opacity:0}} animate={{opacity:1}} transition={{delay:1.25}}/>
        <motion.text {...figHalo(pal.card, 3)}
          x={314} y={182} textAnchor="end" fontFamily="'DM Mono',monospace" fontSize={MAPFS}
          fontWeight="700" fill={TXT(pal.sand, dark)}
          initial={{opacity:0}} animate={{opacity:1}} transition={{delay:1.2}}>{tr("both true, right here", "entrambe vere, proprio qui")}</motion.text>
      </svg>
      </div>
    </motion.div>

    {/* ONE EXAMPLE, WALKED ALL THE WAY, INSTEAD OF THREE EMOJI CHIPS.
        Three cards sat here, 📡 GPS, "four satellite distances, one
        position"; ⚡ Power grid, "supply kept equal to demand"; 🎮 3D
        render, "where two surfaces meet", one under each pin on the map.
        Simone, and this is the defect he says runs through the whole
        project: three names with six words each is a list of places the
        idea gets used, not an explanation of the idea, and a reader who did
        not already know what a system is learns nothing from any of the
        three. Worse, they look like content, so the slide feels like it has
        explained something when it has not.
        One situation the reader has actually stood in, told in plain words
        and walked all the way to the answer, does the job the three cards
        only gestured at: each fact on its own leaves the question wide
        open, and the two facts together close it to exactly one case. The
        three map pins went with the cards. */}
    {/* THE SAME SITUATION, AS A RIDDLE RATHER THAN A STORY. Simone: "questa
        e carina ... ma non raccontarla come una storia, presentala piuttosto
        come un indovinello, ma soprattutto senza questo blocco di testo
        gigante ma in modo piu carino." It was four paragraphs at 1.3rem, two
        of them explaining what the reader was about to do and one of them
        explaining what they had just done. A riddle states the facts, asks
        the question and stops. So: the two facts as two chips, the prices as
        the small print, one line of question, and then the walk. What it was
        is said in a single line afterwards, once it has been answered. */}
    <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}} transition={{delay:1.3}}
      style={{marginBottom:"1.2rem"}}>
      <div style={{borderRadius:18, overflow:"hidden", marginBottom:"1rem",
        border:`2.5px solid ${pal.warm}`,
        background: dark?`${pal.warm}14`:`${pal.warm}09`}}>
        <div style={{padding:"1.1rem 1.2rem 1.2rem"}}>
          <div style={{display:"flex",gap:"0.6rem",flexWrap:"wrap",marginBottom:"0.9rem"}}>
            {[["7",tr("tickets", "biglietti")],[tr("€62", "62 €"),tr("on the receipt", "sullo scontrino")]].map(([n,w])=>(
              <div key={w} style={{flex:"1 1 130px",borderRadius:12,padding:"0.7rem 0.9rem",
                background: dark?"rgba(0,0,0,0.25)":"#fff",
                border:`2px solid ${pal.warm}55`, textAlign:"center"}}>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.9rem,8vw,2.4rem)",
                  fontWeight:800,color:TXT(pal.warmT, dark),lineHeight:1}}>{n}</div>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:700,
                  letterSpacing:"0.08em",textTransform:"uppercase",color:pal.ink2,
                  marginTop:"0.3rem"}}>{w}</div>
              </div>
            ))}
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.42rem,4.8vw,1.7rem)",
            fontWeight:700,color:pal.ink,lineHeight:1.35,marginBottom:"0.4rem"}}>
            {tr("How many of them were kids?", "Quanti di loro erano bambini?")}
          </div>
          <div style={{fontSize:"1.16rem",color:pal.ink,lineHeight:1.6}}>
            {tr(<>Adults pay €10, kids pay €6. Seven tickets could be any mix and €62 could
            be any mix, but only one group of seven costs exactly €62. Go and find it.</>,
            <>Gli adulti pagano 10 €, i bambini 6 €. Sette biglietti potrebbero essere qualunque combinazione e 62 €
            pure, ma un solo gruppo di sette costa esattamente 62 €. Vai a trovarlo.</>)}
          </div>
        </div>
      </div>
      <TicketWalk dark={dark}/>
      <p style={{fontSize:"1.3rem",lineHeight:1.65,color:pal.ink,margin:"0.9rem 0 0"}}>
        {tr(<>That was a system of equations, solved without writing a single x: two facts about the
        same unknown thing, both true at once, and the answer is the one case that survives
        both. The two roads above are the same picture drawn instead of counted, and they
        cross where one pair keeps both facts.</>,
        <>Questo era un sistema di equazioni, risolto senza scrivere una sola x: due fatti sulla
        stessa cosa sconosciuta, entrambi veri insieme, e la risposta è l'unico caso che sopravvive
        a tutti e due. Le due strade qui sopra sono lo stesso quadro, disegnato invece che contato,
        e si incrociano dove una coppia rispetta entrambi i fatti.</>)}
      </p>
    </motion.div>
    {/* The definition is the thing the slide exists to deliver, and it
        arrives AFTER the cinema group, not before it: by the time these six
        words appear the reader has already done the thing they describe, so
        they land as a name for something familiar rather than as a rule to
        take on trust. */}
    <motion.div initial={{opacity:0}} animate={{opacity:1}} transition={{delay:1.62}}
      style={{textAlign:"center",marginBottom:"1rem"}}>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.75rem,7.2vw,2.3rem)",fontWeight:700,
        color:pal.ink,lineHeight:1.25,letterSpacing:"-0.02em"}}>
        {tr("Several truths,", "Più verità,")}<br/><span style={{color:pal.sandT}}>{tr("all at the same time.", "tutte nello stesso momento.")}</span>
      </div>
      {/* "Several truths, all at the same time" and "not one condition,
          several, all of them at once" are the same sentence, one under the
          other, in two different sizes. The hero line keeps it. */}
    </motion.div>

    {/* Two roads crossing is not yet the one idea that makes every later
        slide inevitable: an equation is a constraint, and each independent
        constraint costs the unknowns exactly one degree of freedom. Read as a
        countdown from "a whole plane" to "one point", the three outcomes on
        Slide 5 stop being three cases to memorise and become the only three
        ways a countdown can end. Stated as a three-beat countdown, not a
        paragraph. */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:1.72}}
      className="kaus-cardx" style={{borderRadius:16,padding:"1.1rem 1.2rem",marginBottom:"1.1rem",
        border:`2px solid ${pal.sage}`,background:dark?`${pal.sage}14`:`${pal.sage}0a`}}>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:700,
        color:pal.ink,lineHeight:1.4,marginBottom:"0.9rem"}}>
        {tr(<>Every equation you add <span style={{color:pal.sageT}}>costs the unknowns one freedom,</span>{" "}
        as long as it says something the ones before it did not.</>,
        <>Ogni equazione che aggiungi <span style={{color:pal.sageT}}>toglie alle incognite una libertà,</span>{" "}
        purché dica qualcosa che quelle prima non dicevano.</>)}
      </div>
      {/* THE COUNTDOWN IS SHOWN, NOT CLICKED. There was a button here
          marked "Add an equation" that cycled the same frame through three
          states. Simone: "al momento non ha senso far aggiungere le rette
          all'utente cliccando un tasto, tanto vale fargliele vedere in un
          grafico, tanto ancora deve capire tutto". He is right about where
          this sits: it is the first slide of the chapter, nothing has been
          defined yet, and a press that only advances a counter is not an
          act of reasoning, it is a page turn wearing a button. The three
          states are one picture now, read left to right, and the reader's
          first real act on this slide is the question underneath, which
          asks them to read it. */}
      <SysCountdown dark={dark} pal={pal}/>
      {/* THE QUESTION THAT USED TO SIT HERE asked, in the abstract, how
          many pairs can satisfy three equations at once. Simone, rightly:
          it teaches nothing. Three equations have not appeared anywhere in
          this chapter and will not; the reader had no picture to run the
          countdown on, and the four options were separated by a word
          ("independent") that the card above had slipped in without ever
          being tested.

          That clause is the whole point. "Costs one freedom, AS LONG AS it
          says something the ones before it did not" is the only part of the
          countdown a reader can get wrong, and it is the part that decides
          two of the three outcomes in this chapter. So the question tests
          exactly that, on a pair of equations printed right above it, where
          the reader can check the claim in one step: double the first and
          you have written the second. */}
      {/* The MCQ reaches the card's own edges instead of sitting inside its
          1.2rem side padding. Three nested boxes left the four options about
          250px wide, and every one of them wrapped to three or four lines. */}
      {/* FIRST THE PICTURE, THEN THE TRAP. The slide used to open on the
          doubled-equation question, which asks a reader who has met the
          word "system" ninety seconds ago to notice that 4x + 2y = 14 is
          2x + y = 7 in disguise and to reason about what that does to the
          solution set. Simone: "nella prima slide di un modulo non possiamo
          gia pretendere che un utente sappia risolvere un sistema di
          equazioni, piuttosto puoi chiedergli qualcosa per iniziare a farlo
          entrare nel ragionamento dei sistemi, ricorda che il tutto deve
          essere sempre progressivo".
          So the first question is the one the three frames above have just
          answered: with one equation on the table, how much is still free.
          It needs no solving and no algebra, only reading the middle
          picture. The doubled-equation question is the second step, and it
          arrives once the countdown is something the reader has used. */}
      <div style={{marginTop:"0.95rem",marginLeft:"-1.2rem",marginRight:"-1.2rem"}}>
        <MCQCard dark={dark} topic={tr("Reading the countdown", "Leggere il conto alla rovescia")} flavour="predict" accent={pal.warm}
          coachTip={tr("Nothing to solve. Put any number you like in for x and ask whether you still get a say in y.", "Niente da risolvere. Metti al posto di x il numero che vuoi e chiediti se su y hai ancora voce in capitolo.")}
          prompt={tr(<>The middle frame. One equation, <b>2x + y = 7</b>, and the whole plane has
            come down to a line.
            <span style={{display:"block",marginTop:"0.45rem",fontWeight:800}}>
              How much freedom is left?
            </span></>, <>Il riquadro centrale. Un'equazione, <b>2x + y = 7</b>, e tutto il piano si è
            ridotto a una retta.
            <span style={{display:"block",marginTop:"0.45rem",fontWeight:800}}>
              Quanta libertà resta?
            </span></>)}
          options={[
            tr("One: choose x, and y has no say left", "Una: scegli x, e su y non hai più voce"),
            tr("None: x and y are both decided", "Nessuna: x e y sono entrambe decise"),
            tr("Two, the same as before: one equation decides nothing", "Due, come prima: un'equazione non decide niente"),
          ]} correct={0}
          hint={tr("Set x = 1. The equation becomes 2 + y = 7. Is there still a choice to make about y?", "Poni x = 1. L'equazione diventa 2 + y = 7. C'è ancora una scelta da fare su y?")}
          wrongNotes={[
            null,
            tr("Try x = 1 and then x = 2. Both work, and they give different y. If two different pairs survive, nothing has been pinned down yet, and a line is exactly a set of pairs rather than one pair.", "Prova x = 1 e poi x = 2. Funzionano entrambe, e danno y diverse. Se sopravvivono due coppie diverse non si è ancora fissato niente, e una retta è proprio un insieme di coppie e non una coppia sola."),
            tr("Before the equation, every square on the grid was allowed. After it, only the pairs on one line are. That is a long way from deciding nothing, and it is the point of the countdown.", "Prima dell'equazione ogni quadretto della griglia era permesso. Dopo, lo sono solo le coppie su una retta. È molto lontano dal non decidere niente, ed è il senso del conto alla rovescia."),
          ]}
          explanation={<>
            <ExSteps dark={dark} accent={pal.warm} steps={[
              tr(<>Choose x first. Say x = 1, and the equation turns into 2 + y = 7, so y has to be 5. No say in it.</>, <>Scegli prima x. Diciamo x = 1, e l'equazione diventa 2 + y = 7, quindi y deve essere 5. Nessuna voce in capitolo.</>),
              tr(<>Choose x = 2 instead and y has to be 3. Still no say, and a different pair.</>, <>Scegli invece x = 2 e y deve essere 3. Ancora nessuna voce, e una coppia diversa.</>),
              tr(<>So one of the two choices survives and the other is spent. <strong>Two unknowns, one equation, one freedom left</strong>, which is the line you are looking at.</>, <>Quindi una delle due scelte sopravvive e l'altra è spesa. <strong>Due incognite, un'equazione, una libertà rimasta</strong>, che è la retta che stai guardando.</>),
            ]}/>
          </>}
          takeaway={tr(<>An equation does not decide your unknowns, it decides how many of them you still get to choose.</>, <>Un'equazione non decide le tue incognite, decide quante di loro puoi ancora scegliere.</>)}
          onDone={()=>setFreedomDone(true)}/>
      </div>

      {/* A SECOND QUESTION USED TO FOLLOW THIS ONE IMMEDIATELY: two
          equations, one of them the other doubled, and how many pairs make
          both true. Simone: "che e brutto nella slide che appena dopo una
          domanda ho subito un'altra domanda." It also taught by surprise, on
          a trick pair, something the paragraph below says in two lines. The
          question is gone; the idea it was carrying stays, as the
          consequence of the question the reader HAS just answered. */}
      {freedomDone&&<>
      {/* The reader has just seen a second equation cost nothing. That is
          half of what can happen to a point once it is pinned: a later
          equation either agrees with it, as this one did, or disagrees with
          it. Those two halves are the other two outcomes of the chapter, so
          they are stated here as the consequence of the question rather
          than as a rule arriving out of nowhere. */}
      <div style={{marginTop:"0.9rem",fontSize:"1.3rem",color:pal.ink,lineHeight:1.7}}>
        {tr(<>One equation left one freedom standing, which is the line you just kept. A second one
        takes that freedom away and pins the pair to a point, but only if it actually rules
        something out: an equation that is the first one doubled forbids nothing new, and the
        line survives it. What counts is how many different{" "}
        <b style={{color:pal.sageT}}>conditions</b> you hold, not how many lines are written.</>,
        <>Un'equazione ha lasciato in piedi una libertà, che è la retta che hai appena tenuto. Una
        seconda toglie quella libertà e fissa la coppia in un punto, ma solo se esclude davvero
        qualcosa: un'equazione che è la prima raddoppiata non vieta niente di nuovo, e la retta le
        sopravvive. Quello che conta è quante{" "}
        <b style={{color:pal.sageT}}>condizioni</b> diverse tieni, non quante rette sono scritte.</>)}
      </div>
      <div style={{marginTop:"0.55rem",fontSize:"1.3rem",color:pal.ink,lineHeight:1.7}}>
        {tr(<>And once a point is pinned, anything you add can only do one of two things: agree with
        it and say nothing new, or <b style={{color:pal.warmT}}>disagree</b> with it and leave
        nothing standing at all.</>,
        <>E una volta fissato un punto, qualunque cosa aggiungi può fare solo una di due cose:
        essere d'accordo e non dire niente di nuovo, o <b style={{color:pal.warmT}}>non essere d'accordo</b>
        e non lasciare in piedi niente.</>)}
      </div>
      <div style={{marginTop:"0.55rem",fontSize:"1.3rem",fontWeight:600,color:pal.ink,lineHeight:1.7}}>
        {tr("Every outcome in this chapter is that same countdown, ending one of those three ways.", "Ogni esito di questo capitolo è lo stesso conto alla rovescia, che finisce in uno di questi tre modi.")}
      </div>
      </>}
    </motion.div>

    {/* THE ROADMAP IS GONE, here for the same reason as in Inequalities:
        a row of cards promising what the next slides will cover is a
        contents page in the middle of a lesson. The chapter can just get
        on with it. */}
    {freedomDone && <>
      <Next dark={dark} onClick={next} label={tr("Four satellites, one you →", "Quattro satelliti, un solo te →")}/>
    </>}
  </>
}

// PipeStage, PipeLink and PAR used to live here, built for the three-panel
// hunt on Slide 1. That hunt is one picture now, so they went with it.
// `MIN` used to live here, a second copy of `num` under another name, and
// the file printed its minus signs through whichever of the two the author
// happened to remember. One of them.

// ── The system, written so it can be read ───────────────────────────────────
// Simone's note, and he is right: the two equations were set as two lines of
// text with "(1)" and "(2)" jammed against them in the same colour and the
// same weight, so the label and the equation ran together and the pair had
// no air between them. A system is the object this whole chapter is about
// and it turns up on nearly every slide, so it gets one component: the
// number in a chip of its own, each equation in its own colour, real space
// between the two, and the brace that says they hold at once.
function SystemCard({ dark, eq1, eq2, note }) {
  const pal = P(dark)
  const rows = [
    { n: "1", eq: eq1, col: pal.warm, colT: pal.warmT },
    { n: "2", eq: eq2, col: pal.sage, colT: pal.sageT },
  ]
  return (
    <div style={{ display:"flex", alignItems:"stretch", gap:"0.75rem",
      padding:"0.95rem 1.05rem", borderRadius:16, marginBottom:"0.95rem",
      background: dark ? "rgba(255,255,255,0.03)" : "rgba(255,255,255,0.62)",
      border:`2px solid ${pal.bdr}` }}>
      <svg width="20" height="74" viewBox="0 0 22 56" aria-hidden="true" focusable="false"
        preserveAspectRatio="none" style={{ flexShrink:0 }}>
        <path d="M18 2 Q6 2 6 14 L6 23 Q6 28 2 28 Q6 28 6 33 L6 42 Q6 54 18 54"
          fill="none" stroke={pal.ink2} strokeWidth="2.5" strokeLinecap="round"/>
      </svg>
      <div style={{ minWidth:0, display:"flex", flexDirection:"column", gap:"0.6rem",
        justifyContent:"center", flex:1 }}>
        {rows.map(({ n, eq, col, colT }) => (
          <div key={n} style={{ display:"flex", alignItems:"center", gap:"0.7rem", minWidth:0 }}>
            <span style={{ flexShrink:0, width:28, height:28, borderRadius:9,
              display:"flex", alignItems:"center", justifyContent:"center",
              fontFamily:"'DM Mono',monospace", fontSize:"1.03rem", fontWeight:800,
              color:TXT(colT, dark), border:`1.5px solid ${col}`,
              background: dark ? `${col}1e` : `${col}10` }}>{n}</span>
            <span style={{ fontFamily:"'Fraunces',serif",
              fontSize:"clamp(1.42rem,6vw,1.85rem)", fontWeight:700,
              color:TXT(colT, dark), lineHeight:1.2, letterSpacing:"-0.01em",
              overflowWrap:"anywhere", minWidth:0 }}>{eq}</span>
          </div>
        ))}
        {note && (
          <div style={{ fontSize:"1.2rem", color:pal.ink2, lineHeight:1.5 }}>{note}</div>
        )}
      </div>
    </div>
  )
}

// ── S1: Hook intro ─────────────────────────────────────────────────────────
function Slide1({next, dark}) {
  const pal = P(dark)
  // ONE PAGE THAT GROWS DOWNWARD, as in Combinatorics. `phase` is no longer
  // a page number, it is how far down this one page the reader has got, and
  // it moves on its own: pinning the guess opens the algebra, answering the
  // y-step question opens the hunt, and finding the crossing opens the
  // reflection. Nothing is swapped out and nothing is reached by a
  // Continue; the only Continue left on the slide is the one that leaves
  // it.
  const [phase, setPhase] = useState(0)

  const [howMethod, setHowMethod] = useState(null)
  const [yStepDone, setYStepDone] = useState(false)

  // The hunt, and the reason for it. Equation (1) is the machine the block
  // above builds: feed it an x and it returns the only y that keeps (1) true.
  // Equation (2) is the judge: it says whether that pair is the crossing. The
  // reader walks x until the judge agrees, which is a real search with a real
  // cost, and that cost is what the next two slides are for. The demo x is 1
  // rather than 3 because running the machine at the answer gives the answer
  // away before the search begins.
  const [huntX, setHuntX] = useState(0)
  const [huntFound, setHuntFound] = useState(false)
  const triedRef = useRef(new Set([0]))
  const huntY = 7 - 2*huntX
  const huntOk = huntX - huntY === 2
  // The two machines, read at the same x. (1) rearranges to y = 7 − 2x and
  // (2) to y = x − 2, so the vertical distance between them is the error the
  // reader is closing, and it is zero at exactly one place.
  const hY1 = 7 - 2*huntX
  const hY2 = huntX - 2
  // The plot window is chosen so the two lines run corner to corner: over
  // x from −1 to 6, (1) sweeps y from 9 down to −5, which is the full height
  // of the box, and (2) stays comfortably inside it.
  const hx = v => 20 + ((v + 1.5) / 8) * 265
  const hy = v => 200 - ((v + 5) / 14) * 190

  // Phase 1's machine: the reader's own x, and every pair they have made.
  const [mX, setMX] = useState(0)
  const [mTried, setMTried] = useState(() => new Set([0]))
  const mY = 7 - 2*mX
  useEffect(()=>{
    if(phase>=2 && huntOk && !huntFound){ setHuntFound(true); playSound("discover") }
  },[phase, huntOk, huntFound])
  // x − y runs from −10 (x = −1) to 11 (x = 6), monotonically, so the track
  // below is a genuine "warmer / colder" and never doubles back on itself.

  // Phase 0: the reader drags a pin to predict where the two lines cross. The
  // pin IS the position being taught, so dragging it is the right move.
  //
  // One mapping generates the axes, both lines and the marker, so the picture
  // cannot drift away from the system on the card. The grid is 22px per unit;
  // the system is 2x + y = 7, slope −2, and x − y = 2, slope +1; and the
  // marker sits at (3, 1), which is what every other panel of this slide, and
  // the next slide, says the answer is.
  const U0 = 22, OX0 = 110, OY0 = 110           // px per unit, and the origin
  const gx = mx => OX0 + mx * U0
  const gy = my => OY0 - my * U0
  const trueX0 = gx(3), trueY0 = gy(1)          // (3, 1): the actual solution
  const [guess0, setGuess0] = useState({ x:120, y:64 })
  const [guess0Locked, setGuess0Locked] = useState(false)
  // The page opens itself as the reader works. Locking the pin earns the
  // algebra, the y-step question earns the hunt, and finding the crossing
  // earns the reflection.
  useEffect(()=>{ if(guess0Locked){ setPhase(p=>Math.max(p,1)); piSilence() } },[guess0Locked])
  useEffect(()=>{ if(yStepDone) setPhase(p=>Math.max(p,2)) },[yStepDone])
  useEffect(()=>{ if(huntFound) setPhase(p=>Math.max(p,3)) },[huntFound])
  const [dragging0, setDragging0] = useState(false)
  const svg0Ref = useRef(null)
  const dist0 = Math.hypot(guess0.x-trueX0, guess0.y-trueY0)
  const guess0Good = dist0 < 30
  function moveGuess0(e) {
    if(guess0Locked || !svg0Ref.current) return
    const rect = svg0Ref.current.getBoundingClientRect()
    const sx = 300/rect.width, sy = 160/rect.height
    setGuess0({
      x: Math.min(292, Math.max(8, (e.clientX-rect.left)*sx)),
      y: Math.min(152, Math.max(8, (e.clientY-rect.top)*sy)),
    })
  }
  // The same guess, placed from the keyboard. Dragging the dot is the only
  // thing this slide asks for, so without this a reader without a pointer
  // cannot make the guess the rest of the slide is built on. One press moves
  // it a tenth of a grid square, which is fine enough to land inside the 30
  // units that count as finding the crossing; shift moves a whole square.
  function guessKey(e) {
    if (guess0Locked) return
    const fine = U0/10, coarse = U0
    const d = e.shiftKey ? coarse : fine
    let { x, y } = guess0
    if (e.key==="ArrowRight") x += d
    else if (e.key==="ArrowLeft") x -= d
    else if (e.key==="ArrowUp") y -= d
    else if (e.key==="ArrowDown") y += d
    else return
    e.preventDefault(); e.stopPropagation()
    setGuess0({ x: Math.min(292, Math.max(8, x)), y: Math.min(152, Math.max(8, y)) })
  }

  // Pi presence during reading/exploring phases
  useEffect(()=>{
    if(phase<1) return piPresence("reading", 5000)  // time to read the hook
    if(phase<2) return piPresence("exploring", 8000) // trying values
    if(phase<3) return piPresence("exploring", 9000) // hunting for the x
    return ()=>piSilence()
  },[phase])


  // Two options, and neither is wrong, because both are things the hunt above
  // actually allows. What separates them is what they cost, which is the
  // point the block underneath makes.
  const methods = [
    { key:"guess", label:tr("I moved x until the second equation stopped complaining", "Ho mosso x finché la seconda equazione ha smesso di protestare"), icon:"🎲",
      title:tr("Trial and error, and it worked", "Tentativi, e ha funzionato"),
      reveal:tr("It worked for two reasons, and neither of them is the method: the crossing happened to land on a whole number, and the dial had only eight places to stop. Take either away and the walk has nothing to recommend it.", "Ha funzionato per due motivi, e nessuno dei due è il metodo: l'incrocio è capitato su un numero intero, e il selettore aveva solo otto posti in cui fermarsi. Togline uno qualsiasi e andare per tentativi non ha più niente per raccomandarsi.") },
    { key:"read", label:tr("I read the two equations and worked out which x had to be right", "Ho letto le due equazioni e ho capito quale x doveva essere quella giusta"), icon:"🎯",
      title:tr("You did algebra and did not call it that", "Hai fatto algebra senza chiamarla così"),
      reveal:tr("Then you did in your head what substitution and elimination do on paper: you used one equation against the other instead of testing pairs against both. That move does not care whether the answer is a whole number, which is exactly why it is the one worth learning.", "Allora hai fatto a mente quello che sostituzione ed eliminazione fanno sulla carta: hai usato un'equazione contro l'altra invece di provare coppie su entrambe. A quella mossa non importa se la risposta è un numero intero, ed è proprio per questo che è quella che vale la pena imparare.") },
  ]

  return <>
    {/* One sentence, and it points at what to do. */}
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:tr("Find where the two lines agree, and you’ve found your position.", "Trova dove le due rette vanno d'accordo, e hai trovato la tua posizione.") },
    ]}/>
    {(
      <motion.div initial={{opacity:0}} animate={{opacity:1}} transition={{duration:0.4}}>

        {/* GPS story: text first, then the graph */}
        <motion.div initial={{opacity:0,y:-10}} animate={{opacity:1,y:0}}
          transition={{delay:0.1}}
          style={{marginBottom:"1rem"}}>
          {/* This slide is the only one without a SectionTitle, so its own
              hero line gets the same treatment directly: tick and eyebrow
              above it, heading a notch larger and heavier. */}
          <div style={{display:"flex",alignItems:"center",gap:"0.55rem",marginBottom:"0.55rem"}}>
            <div style={{width:"20px",height:"3px",borderRadius:"2px",background:pal.warm,flexShrink:0}}/>
            {/* THIS EYEBROW USED TO READ "What a system is", which is the
                question the slide before it asks in its own hero and then
                answers in full, down to the freedom each equation costs.
                A page headed with the name of what the reader was just
                given reads as a list of topics rather than a step, and this
                slide's own first line says it is a step ("by the rule you
                just met"). What it adds is the awkward case: four
                measurements for three unknowns, held onto here and cashed
                in on the last slide, where the fourth satellite pays for
                the cheap clock. */}
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,
              letterSpacing:"0.16em",textTransform:"uppercase",color:pal.warmT}}>{tr("One equation too many", "Un'equazione di troppo")}</div>
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.75rem,7.2vw,2.3rem)",
            fontWeight:800,color:pal.warmT,lineHeight:1.25,letterSpacing:"-0.015em",marginBottom:"0.6rem"}}>
            {tr("Your GPS has no idea", "Il tuo GPS non ha idea")}<br/>{tr("where you are.", "di dove ti trovi.")}
          </div>
          {/* THE THREAD LINE IS GONE, and with it the tallest text block in
              the chapter. Five pieces of prose stood here in a row, with
              nothing to look at between any of them: a hand-off recalling
              the last slide, then the satellites, then a pull quote, then a
              closing comparison. The hand-off said what the paragraph
              directly under it then said properly, with numbers, so the
              reader read the same thought twice before reaching anything to
              do. The hero line opens the slide on its own now. */}
          {/* FOUR EQUATIONS FOR A POSITION IN SPACE BREAKS THE RULE THE
              PREVIOUS SLIDE JUST SET. Three numbers locate you, so a reader
              who has just been told that more independent equations than
              unknowns is a contradiction waiting to be found counts 4
              against 3 and has every right to think this example
              contradicts itself. It does not, and the reason is the real
              reason GPS needs a fourth satellite: the receiver's clock is
              not an atomic clock, so the time offset is a fourth unknown
              and the count comes out even. One clause, and the chapter's
              own rule survives its first example.
              The answer is NOT given here, because the last slide of this
              chapter asks for it as a question. What this does is make the
              mismatch deliberate instead of accidental: the reader is told
              the count looks wrong, told it is not a slip, and left with
              it. */}
          <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.85,marginBottom:"0.7rem"}}>
            {tr(<>It knows one thing about you: your <strong>distance from four satellites</strong>.
            That is four equations, one per satellite, and your position in space is only{" "}
            <strong style={{color:pal.sageT}}>three numbers</strong>. By the rule you just met,
            that is one equation too many. That is not a slip. Hold on to it.</>,
            <>Sa una sola cosa di te: la tua <strong>distanza da quattro satelliti</strong>.
            Sono quattro equazioni, una per satellite, e la tua posizione nello spazio è fatta solo di{" "}
            <strong style={{color:pal.sageT}}>tre numeri</strong>. Per la regola che hai appena visto,
            è un'equazione di troppo. Non è una svista. Tienilo a mente.</>)}
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",
            color:pal.sandT,fontWeight:700,lineHeight:1.4,marginBottom:"0.7rem",
            borderLeft:`4px solid ${pal.sand}`,paddingLeft:"0.8rem"}}>
            {tr("You are the one point", "Tu sei l'unico punto")}<br/>{tr("that keeps all four true at once.", "che le rende vere tutte e quattro insieme.")}
          </div>
          {/* "TWO LINES CROSSING ON PAPER. SAME IDEA, DIFFERENT SCALE" came
              out of here. The two crossing lines are the figure further down
              this very slide, which the reader has not reached yet, and the
              pull quote above already says what the comparison was for. What
              is left is the one detail nobody expects. */}
          <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.85}}>
            {tr(<>And it throws that answer away and works the whole thing out again a second later,
            for as long as you leave the map open.</>,
            <>E butta via quella risposta e rifà tutto il calcolo un secondo dopo, per tutto il
            tempo che lasci aperta la mappa.</>)}
          </div>
        </motion.div>

        <StageMark dark={dark} accent={pal.sand}>{tr("Find it by eye", "Trovalo a occhio")}</StageMark>

        {/* Stage directions are wasted words here. The question the slide
            actually asks is set at size, with a two word pill under it and
            the pulsing halo on the pin itself below, so the grab target
            announces itself instead of being described. */}
        <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
          transition={{delay:0.4}}
          style={{textAlign:"center",marginBottom:"0.7rem"}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:700,
            color:pal.ink,lineHeight:1.4}}>
            {tr("Where do these two cross?", "Dove si incrociano queste due?")}
          </div>
          <CuePill dark={dark} col={pal.warm} glyph="✥" kind="down" style={{marginTop:"0.6rem"}}
            done={guess0Locked} doneLabel={tr("Guess locked", "Ipotesi bloccata")}>{tr("Drag the pin", "Trascina la puntina")}</CuePill>
        </motion.div>

        {/* Graph: user drags a pin to predict the crossing point */}
        <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}
          transition={{delay:0.5}}
          style={{background:dark?"#0a0906":"#f0ebe0",borderRadius:16,
            overflow:"hidden",marginBottom:"1rem",touchAction:"none",
            boxShadow:dark?"0 4px 24px rgba(0,0,0,0.4)":"0 4px 24px rgba(0,0,0,0.08)"}}>
          <svg ref={svg0Ref} viewBox="0 0 300 160" width="100%"
            tabIndex={guess0Locked?-1:0} role="application"
            // This svg IS the control, so the picture and the control share
            // one name: role="img" on the same element would hide the thing
            // the reader is here to move. The label therefore carries both
            // halves, the figure first and what to do with it second.
            aria-label={guess0Locked
              ? tr(`Two lines crossing on a grid, with the crossing you committed to marked at x ${((guess0.x-OX0)/U0).toFixed(1)}, y ${((OY0-guess0.y)/U0).toFixed(1)}, and the true crossing beside it.`, `Due rette che si incrociano su una griglia, con l'incrocio che hai scelto segnato in x ${((guess0.x-OX0)/U0).toFixed(1).replace(".", ",")}, y ${((OY0-guess0.y)/U0).toFixed(1).replace(".", ",")}, e l'incrocio vero accanto.`)
              : tr(`Two lines on a grid, crossing at one point, with your marker at x ${((guess0.x-OX0)/U0).toFixed(1)}, y ${((OY0-guess0.y)/U0).toFixed(1)}. Use the arrow keys to move it, shift for a whole square.`, `Due rette su una griglia che si incrociano in un punto, con il tuo segnaposto in x ${((guess0.x-OX0)/U0).toFixed(1).replace(".", ",")}, y ${((OY0-guess0.y)/U0).toFixed(1).replace(".", ",")}. Usa le frecce per spostarlo, con maiuscolo di un quadretto intero.`)}
            onKeyDown={guessKey}
            onPointerDown={e=>{ if(guess0Locked) return; e.currentTarget.setPointerCapture(e.pointerId); setDragging0(true); moveGuess0(e) }}
            onPointerMove={e=>{ if(dragging0) moveGuess0(e) }}
            onPointerUp={()=>setDragging0(false)}
            onPointerCancel={()=>setDragging0(false)}
            style={{display:"block",cursor:guess0Locked?"default":dragging0?"grabbing":"grab"}}>
            {[-4,-2,0,2,4,6,8].map(v=>(
              <line key={`v${v}`} x1={gx(v)} y1={0} x2={gx(v)} y2={160}
                stroke={dark?"#1a1714":"#e8e4da"} strokeWidth={1}/>
            ))}
            {[-2,0,2,4].map(v=>(
              <line key={`h${v}`} x1={0} y1={gy(v)} x2={300} y2={gy(v)}
                stroke={dark?"#1a1714":"#e8e4da"} strokeWidth={1}/>
            ))}
            <line x1={0} y1={gy(0)} x2={300} y2={gy(0)}
              stroke={dark?"#2a2520":"#ccc5b8"} strokeWidth={1.2}/>
            <line x1={gx(0)} y1={0} x2={gx(0)} y2={160}
              stroke={dark?"#2a2520":"#ccc5b8"} strokeWidth={1.2}/>
            {/* 2x + y = 7, i.e. y = 7 − 2x, clipped to the visible band */}
            <line x1={gx(1)} y1={gy(5)} x2={gx(4.6)} y2={gy(-2.2)}
              stroke={pal.warm} strokeWidth={2.5} strokeLinecap="round"/>
            {/* x − y = 2, i.e. y = x − 2 */}
            <line x1={gx(-0.2)} y1={gy(-2.2)} x2={gx(7)} y2={gy(5)}
              stroke={pal.sage} strokeWidth={2.5} strokeLinecap="round"/>

            {/* A motion.circle that animates `r` must also carry a static r
                attribute. Without it framer-motion reads the radius off a DOM
                node that has none, gets undefined, and writes that straight
                back on the first frame; the browser rejects it with `<circle>
                attribute r: Expected length, "undefined"`. */}
            {guess0Locked&&<>
              <motion.circle r={0}
                initial={{r:0,opacity:0}} animate={{r:12,opacity:1}}
                transition={{type:"spring",stiffness:220}}
                cx={trueX0} cy={trueY0}
                fill={pal.sand} stroke={dark?"#0a0906":"#f0ebe0"} strokeWidth={2.5}
                style={{filter:`drop-shadow(0 0 10px ${pal.sand})`}}/>
              <motion.text
                initial={{opacity:0}} animate={{opacity:1}}
                x={trueX0} y={trueY0-20} fontSize={13} textAnchor="middle"
                fontFamily="DM Mono" fill={TXT(pal.sand, dark)} fontWeight="bold">{tr("you are here", "sei qui")}</motion.text>
            </>}

            {/* A soft halo breathes under the pin until it is first moved, so
                the drag target is seen rather than explained. Purely
                decorative, gone on drag. */}
            {!dragging0 && !guess0Locked && (
              <motion.circle initial={{r:14,opacity:0.75}} cx={guess0.x} cy={guess0.y} r={14} fill="none"
                stroke={pal.warm} strokeWidth={2}
                animate={{ r:[14,25,14], opacity:[0.75,0,0.75] }}
                transition={{ duration:1.9, repeat:Infinity, ease:"easeOut" }}/>
            )}
            {/* Draggable guess pin: the pin IS the position being taught */}
            <circle cx={guess0.x} cy={guess0.y} r={14}
              fill={guess0Locked?(guess0Good?pal.sage:"#A32D2D"):pal.warm}
              stroke={dark?"#0a0906":"#f0ebe0"} strokeWidth={3}
              style={{filter:"drop-shadow(0 2px 8px rgba(0,0,0,0.35))"}}/>
          </svg>
        </motion.div>

        {!guess0Locked ? (
          <motion.button whileTap={{scale:0.97}} whileHover={{y:-2}}
            onClick={()=>{ setGuess0Locked(true); playSound(guess0Good?"discover":"wrong") }}
            style={{width:"100%",padding:"0.95rem",background:pal.warmF,border:"none",
              borderRadius:12,color:"#fff",fontSize:"1.12rem",fontWeight:700,
              cursor:"pointer",boxShadow:`0 6px 24px ${pal.warm}55`}}>
            {tr("Lock in my guess →", "Blocca la mia ipotesi →")}
          </motion.button>
        ) : (
          <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}>
            <div style={{padding:"0.85rem 1rem",borderRadius:12,marginBottom:"0.9rem",
              background:guess0Good?(dark?"rgba(45,90,78,0.12)":"rgba(45,90,78,0.11)"):(dark?"rgba(163,45,45,0.1)":"rgba(163,45,45,0.11)"),
              border:`1.5px solid ${guess0Good?pal.sage:"#A32D2D"}`,
              fontSize:"1.12rem",color:pal.ink,lineHeight:1.8}}>
              <div style={{marginBottom:"0.6rem"}}>
                <Coach mood={guess0Good?"correct":"wrong"}
                  message={guess0Good?tr("Right on the crossing.", "Proprio sull'incrocio."):tr("Close. The real one is the gold dot.", "Vicino. Quello vero è il punto dorato.")}
                  size={36} showBubble={true} autoSpeak dark={dark}/>
              </div>
              <div style={{fontSize:"1.2rem",lineHeight:1.8}}>
                {guess0Good
                  ? tr(<>That single point is the only spot that satisfies both lines at once.
                      It’s exactly what your GPS is hunting for, just with two more
                      dimensions and two more satellites.</>, <>Quel punto è l'unico posto che soddisfa entrambe le rette insieme.
                      È esattamente quello che cerca il tuo GPS, solo con due dimensioni
                      e due satelliti in più.</>)
                  : tr(<>Your GPS can’t eyeball it either:{" "}
                      <strong>it solves the two equations exactly</strong>,
                      the same way you’re about to.</>, <>Nemmeno il tuo GPS può trovarlo a occhio:{" "}
                      <strong>risolve le due equazioni esattamente</strong>,
                      nello stesso modo in cui stai per farlo tu.</>)}
              </div>
            </div>
          </motion.div>
        )}
      </motion.div>
    )}

    {phase>=1&&(
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}>
        <StageMark dark={dark} accent={pal.warm}>{tr("One equation alone", "Un'equazione da sola")}</StageMark>

        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",
          fontWeight:700,color:pal.ink,lineHeight:1.4,marginBottom:"0.7rem"}}>
          {tr("Why does this system", "Perché questo sistema")}<br/>
          <em style={{color:pal.warmT}}>{tr("have exactly one solution?", "ha esattamente una soluzione?")}</em>
        </div>

        <SystemCard dark={dark} eq1="2x + y = 7" eq2="x − y = 2"/>

        {/* Four beats, each line alone is infinite, both together pin one
            point, reason rather than calculate, and here is the substitution
            to try: lead line, two cards, then the concrete setup for the
            question below. */}
        {/* THE ANSWER WAS PRINTED ABOVE THE QUESTION. Two cards stood here,
            "each alone, ∞, any (x, y) on that line works" and "both at once,
            1, the single point they share", under a line reading "one line
            each, one point together". That is the answer to the heading
            directly above them, AND the answer to the multiple choice
            underneath, which asks what 2x + y = 7 settles on its own. A
            reader who has read the card has nothing left to work out.
            It was also the third telling: slide 0 builds exactly this, as
            three frames going from a whole plane to a line to a point.
            The question is left standing now, and the reader answers it by
            running the machine below and looking at the pairs that come
            out. The conclusion lands under the question, where it is
            earned. */}

        {/* THE MACHINE IS OPERATED, NOT DESCRIBED. This used to be a card
            that explained the idea and then asked "2(1) + y = 7, what is y?",
            which is seven minus two with a question mark on it: the reader
            did no reasoning, because the reasoning had all been done for
            them in the paragraph above. Now they turn the dial themselves,
            watch a y come back for every x they try, and the pairs stack up
            underneath. The question that follows asks what that stack means,
            which is the thing the slide is actually for. */}
        <div className="kaus-cardx" style={{borderRadius:16,padding:"1.05rem 1.1rem",marginBottom:"0.9rem",
          border:`2.5px solid ${pal.sage}`,background:dark?`${pal.sage}12`:`${pal.sage}08`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
            letterSpacing:"0.1em",textTransform:"uppercase",color:TXT(pal.sageT, dark),
            marginBottom:"0.5rem"}}>
            {tr("run equation (1) yourself", "fai girare tu l'equazione (1)")}
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.3rem,5.4vw,1.5rem)",
            fontWeight:700,color:pal.ink,lineHeight:1.4,marginBottom:"0.85rem"}}>
            {tr(<>One equation is not a fact about two numbers. It is a{" "}
            <span style={{color:pal.sageT}}>machine that turns x into y</span>.</>,
            <>Un'equazione non è un fatto su due numeri. È una{" "}
            <span style={{color:pal.sageT}}>macchina che trasforma x in y</span>.</>)}
          </div>

          <div style={{display:"flex",alignItems:"center",gap:"0.8rem",marginBottom:"0.75rem"}}>
            <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",fontWeight:800,
              color:pal.ink,flexShrink:0,letterSpacing:"-0.015em",minWidth:"4rem"}}>
              x = <span style={{color:pal.warmT}}>{num(mX)}</span>
            </span>
            <DragGauge value={mX} min={-1} max={6} step={1} color={pal.warm} dark={dark}
              ariaLabel={tr("x, the value you are feeding the equation", "x, il valore che dai in pasto all'equazione")}
              valueText={`x = ${say(mX,0)}`}
              onChange={v=>{ setMX(v); setMTried(t=>{ const n=new Set(t); n.add(v); return n }) }}/>
          </div>

          <div style={{borderRadius:12,padding:"0.8rem 0.9rem",marginBottom:"0.7rem",
            background:dark?"rgba(0,0,0,0.24)":"rgba(255,255,255,0.7)",
            border:`1.5px solid ${pal.bdr}`}}>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.35rem,5.6vw,1.8rem)",
              fontWeight:800,color:pal.ink,lineHeight:1.3,letterSpacing:"-0.015em",
              overflowWrap:"anywhere"}}>
              y = 7 − 2(<span style={{color:pal.warmT}}>{num(mX)}</span>) ={" "}
              <motion.span key={`m${mY}`} initial={{scale:1.3,opacity:0.5}} animate={{scale:1,opacity:1}}
                transition={{type:"spring",stiffness:400,damping:18}}
                style={{display:"inline-block",color:pal.sageT,fontWeight:900}}>{num(mY)}</motion.span>
            </div>
            <div style={{marginTop:"0.3rem",fontSize:"1.2rem",color:pal.ink2,lineHeight:1.5}}>
              {tr("You picked x. You did not get to pick y.", "Hai scelto x. Non hai potuto scegliere y.")}
            </div>
          </div>

          {/* The pairs the reader has made, kept. The point of the question
              below is that this list could go on for ever, and a list you
              can see getting longer makes that argument on its own. */}
          <div style={{display:"flex",flexWrap:"wrap",gap:"0.35rem",alignItems:"center"}}>
            {[...mTried].sort((a,b)=>a-b).map(v=>(
              <span key={v} style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",
                fontWeight:800,borderRadius:999,padding:"0.14rem 0.6rem",
                color:TXT(pal.sageT, dark),border:`1.5px solid ${pal.sage}77`,
                background:dark?`${pal.sage}18`:`${pal.sage}0d`}}>
                ({num(v)}, {num(7-2*v)})
              </span>
            ))}
            {mTried.size < 3 && (
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",
                color:pal.ink2,fontWeight:700}}>{tr("…try a few more", "…provane qualcun altro")}</span>
            )}
          </div>
        </div>

        <div style={{display:"flex",flexDirection:"column",gap:"0.8rem",marginBottom:"0.9rem"}}>
          <MCQCard dark={dark} topic={tr("What one equation settles", "Che cosa decide un'equazione")} flavour="predict"
            coachTip={tr("Look at the pairs you made, not at the arithmetic that made them. Every one of them keeps equation (1) true.", "Guarda le coppie che hai costruito, non i conti che le hanno prodotte. Ognuna di loro tiene vera l'equazione (1).")}
            given={<div>
              {/* THE EQUATION THE QUESTION IS ABOUT. It was printed at the
                  top of the slide and the question named it as "equation
                  (1)" several screens below, so answering meant scrolling
                  back to find out what it was. Simone: "ogni domanda che
                  fai deve avere tutto ciò che serve per rispondervi a
                  portata visiva o almeno quasi." */}
              <div style={{display:"flex",alignItems:"baseline",gap:"0.55rem",
                marginBottom:"0.5rem",flexWrap:"wrap"}}>
                <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
                  fontWeight:800,color:TXT(pal.warmT, dark)}}>(1)</span>
                <span style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.45rem,5.6vw,1.8rem)",
                  fontWeight:800,color:pal.ink,lineHeight:1.2}}>2x + y = 7</span>
              </div>
              <div style={{fontSize:"1.12rem",color:pal.ink2,lineHeight:1.5,
                marginBottom:"0.45rem"}}>
                {tr("and the pairs you just made from it:", "e le coppie che hai appena costruito con lei:")}
              </div>
              <div style={{display:"flex",flexWrap:"wrap",gap:"0.4rem"}}>
                {[0,1,2,3].map(v=>(
                  <span key={v} style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
                    fontWeight:800,borderRadius:999,padding:"0.16rem 0.65rem",
                    color:TXT(pal.warmT, dark),border:`1.5px solid ${pal.warm}`,
                    background:dark?`${pal.warm}1a`:`${pal.warm}0d`}}>
                    ({num(v)}, {num(7-2*v)})
                  </span>
                ))}
                <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
                  color:pal.ink2,fontWeight:800,alignSelf:"center"}}>…</span>
              </div>
            </div>}
            prompt={tr(<>So what does <strong>2x + y = 7</strong>, on its own, actually settle?</>, <>Allora, che cosa decide davvero <strong>2x + y = 7</strong>, da sola?</>)}
            options={[
              tr("Nothing alone, but it ties them: fix either one and the other follows", "Niente da sola, ma le lega: fissane una e l'altra segue"),
              tr("It settles x and y both, once the arithmetic is done properly", "Decide sia x sia y, una volta fatti bene i conti"),
              tr("It settles neither, and the pairs you made were only approximations", "Non decide nessuna delle due, e le coppie che hai costruito erano solo approssimazioni"),
              tr("It settles y, since y is the one the machine hands back", "Decide y, dato che y è quella che la macchina restituisce"),
            ]}
            wrongNotes={[
              null,
              tr("Both would mean one pair and only one. You built several pairs that all worked, and that is the test: an equation that settled both would have refused every pair but one.", "Entrambe vorrebbe dire una coppia e una sola. Hai costruito diverse coppie che funzionavano tutte, ed è questa la prova: un'equazione che le decidesse entrambe avrebbe rifiutato ogni coppia tranne una."),
              tr("They were exact, not approximate. Put any of them back in and the two sides come out equal to the last digit. What the equation does not do is pick which pair.", "Erano esatte, non approssimate. Rimettine dentro una qualsiasi e i due membri vengono uguali fino all'ultima cifra. Quello che l'equazione non fa è scegliere quale coppia."),
              tr("The machine hands y back because you handed it an x first. Give it a different x and it hands back a different y, so neither of the two is settled on its own.", "La macchina restituisce y perché prima le hai dato una x. Dalle una x diversa e restituisce una y diversa, quindi nessuna delle due è decisa da sola."),
            ]} correct={0}
            hint={tr("You chose a different x every time and the machine never once refused. Ask what it DID refuse you.", "Hai scelto ogni volta una x diversa e la macchina non ha mai rifiutato. Chiediti che cosa invece ti HA rifiutato.")}
            wrongNote={tr("Count what you were free to do. You picked any x you liked and the machine never objected, so x is not settled. But the moment you picked, y was decided for you, so y is not free either. Neither is pinned, and yet they are not independent.", "Conta che cosa eri libero di fare. Hai scelto qualunque x volessi e la macchina non ha mai obiettato, quindi x non è decisa. Ma nel momento in cui hai scelto, y è stata decisa per te, quindi nemmeno y è libera. Nessuna delle due è fissata, eppure non sono indipendenti.")}
            explanation={<>
              <ExSteps dark={dark} accent={pal.sage} steps={[
                tr(<>Every x you tried was allowed, so the equation does not fix x.</>, <>Ogni x che hai provato era permessa, quindi l'equazione non fissa x.</>),
                tr(<>Every one of them came back with exactly one y, so it does not leave y free either.</>, <>Ognuna è tornata con esattamente una y, quindi non lascia libera nemmeno y.</>),
                tr(<>What it fixes is the <strong>relationship</strong>: one freedom spent, one left. That is a line, and every point on it is a solution.</>, <>Quello che fissa è la <strong>relazione</strong>: una libertà spesa, una rimasta. Questa è una retta, e ogni suo punto è una soluzione.</>),
              ]}/>
              <ExNote dark={dark} accent={pal.sage} label={tr("Which is why one equation is never enough", "Ecco perché un'equazione non basta mai")}>
                {tr(<>A second equation is a second machine with its own opinion about which y goes
                with which x. The pair they agree on is the only place both are satisfied, and
                finding it is the whole of this chapter.</>,
                <>Una seconda equazione è una seconda macchina con la sua opinione su quale y vada
                con quale x. La coppia su cui sono d'accordo è l'unico posto in cui sono soddisfatte entrambe,
                e trovarla è tutto questo capitolo.</>)}
              </ExNote>
            </>}
            takeaway={tr(<>One linear equation in two unknowns pins neither of them. It spends one freedom and leaves one, which is exactly what a line is.</>, <>Un'equazione lineare in due incognite non ne fissa nessuna. Spende una libertà e ne lascia una, che è esattamente ciò che è una retta.</>)}
            onDone={()=>setYStepDone(true)}/>
        </div>
      </motion.div>
    )}

    {/* ── Phase 2: the hunt, in ONE picture ───────────────────────────────
        The previous version of this was a pipeline: a dial, a panel where
        (1) handed back a y, a chip carrying the pair, and a third panel
        where (2) judged it, with a warmer-colder track underneath. Four
        places to look, and the mathematics was spread across all of them.
        What the reader is actually doing has one natural picture, and this
        chapter has already drawn it: two lines, and a point sliding along
        the first one. The bar between the two lines IS the error, and it
        closes at exactly one x. */}
    {phase>=2&&(
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}>
        <StageMark dark={dark} accent={pal.sage}>{tr("Both at once", "Entrambe insieme")}</StageMark>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",fontWeight:700,
          color:pal.ink,lineHeight:1.4,marginBottom:"0.55rem"}}>
          {tr("(1) let you choose.", "La (1) ti ha lasciato scegliere.")}<br/>
          <em style={{color:pal.warmT}}>{tr("(2) will not.", "La (2) no.")}</em>
        </div>

        <SystemCard dark={dark} eq1="2x + y = 7" eq2="x − y = 2"/>

        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.8,marginBottom:"0.9rem"}}>
          {tr(<>Both equations are machines, and they disagree. Feed the same x to each and they hand
          back two different y values. <b style={{color:pal.warmT}}>Close that gap</b> and you
          have solved the system, because that is the one place both are telling the truth at
          once.</>,
          <>Entrambe le equazioni sono macchine, e non sono d'accordo. Dai la stessa x a tutte e due e
          restituiscono due valori di y diversi. <b style={{color:pal.warmT}}>Chiudi quella distanza</b> e
          hai risolto il sistema, perché quello è l'unico posto in cui dicono la verità tutte e due
          insieme.</>)}
        </div>

        <div style={{background:dark?"#0e0c08":"#faf7f2",borderRadius:16,
          border:`2px solid ${huntOk?pal.sage:pal.warm}`,padding:"0.8rem 0.9rem 1rem",
          marginBottom:"0.9rem",transition:"border-color 0.3s"}}>
          <svg role="img" viewBox="0 0 300 210"
            aria-label={tr(`Two lines on a grid. At x equals ${say(huntX,0)}, equation one gives y equals ${say(hY1,0)} and equation two gives y equals ${say(hY2,0)}, ${huntOk?"which are the same, so the two dots have met and the gap is closed":`a gap of ${say(Math.abs(hY1-hY2),0)} between them`}.`, `Due rette su una griglia. Con x uguale a ${say(huntX,0)}, l'equazione uno dà y uguale a ${say(hY1,0)} e l'equazione due dà y uguale a ${say(hY2,0)}, ${huntOk?"che sono uguali, quindi i due punti si sono incontrati e la distanza è chiusa":`con una distanza di ${say(Math.abs(hY1-hY2),0)} tra loro`}.`)}
            style={{width:"100%",height:"auto",display:"block"}}>
            {/* grid */}
            {[-2,-1,1,2,3,4,5,6].map(v=>(
              <line key={`v${v}`} x1={hx(v)} y1={10} x2={hx(v)} y2={200}
                stroke={dark?"#2a241d":"#e7e0d4"} strokeWidth={1}/>
            ))}
            {[-4,-2,2,4,6,8].map(v=>(
              <line key={`h${v}`} x1={10} y1={hy(v)} x2={290} y2={hy(v)}
                stroke={dark?"#2a241d":"#e7e0d4"} strokeWidth={1}/>
            ))}
            <line x1={10} y1={hy(0)} x2={290} y2={hy(0)} stroke={pal.ink2} strokeWidth={1.6}/>
            <line x1={hx(0)} y1={10} x2={hx(0)} y2={200} stroke={pal.ink2} strokeWidth={1.6}/>
            {[2,4,6].map(v=>(
              <text key={`xl${v}`} x={hx(v)} y={hy(0)+15} textAnchor="middle" fontFamily="DM Mono"
                fontSize="12" fill={dark?"#5a5048":"#6f685d"} aria-hidden="true">{v}</text>
            ))}
            {[4,8,-4].map(v=>(
              <text key={`yl${v}`} x={hx(0)-7} y={hy(v)+4} textAnchor="end" fontFamily="DM Mono"
                fontSize="12" fill={dark?"#5a5048":"#6f685d"} aria-hidden="true">{num(v)}</text>
            ))}
            {/* the two lines */}
            <line x1={hx(-1)} y1={hy(9)} x2={hx(6)} y2={hy(-5)}
              stroke={pal.warm} strokeWidth={3} strokeLinecap="round"/>
            <line x1={hx(-1)} y1={hy(-3)} x2={hx(6)} y2={hy(4)}
              stroke={pal.sage} strokeWidth={3} strokeLinecap="round"/>
            <text x={hx(-1)+6} y={hy(9)+14} textAnchor="start" fontFamily="DM Mono"
              fontSize="12.5" fontWeight="800" fill={TXT(pal.warmT, dark)}>(1)</text>
            <text x={hx(6)-4} y={hy(4)-9} textAnchor="end" fontFamily="DM Mono"
              fontSize="12.5" fontWeight="800" fill={TXT(pal.sageT, dark)}>(2)</text>
            {/* THE GAP: the one thing the reader is closing */}
            <line x1={hx(huntX)} y1={hy(hY1)} x2={hx(huntX)} y2={hy(hY2)}
              stroke={huntOk?pal.sage:"#A32D2D"} strokeWidth={6} strokeLinecap="round"
              opacity={huntOk?0:0.75}
              style={{transition:"x1 0.25s, x2 0.25s, y1 0.25s, y2 0.25s"}}/>
            <circle cx={hx(huntX)} cy={hy(hY1)} r={8} fill={pal.warm}
              stroke={dark?"#0e0c08":"#faf7f2"} strokeWidth={2.5}
              style={{transition:"cx 0.25s, cy 0.25s"}}/>
            <circle cx={hx(huntX)} cy={hy(hY2)} r={8} fill={pal.sage}
              stroke={dark?"#0e0c08":"#faf7f2"} strokeWidth={2.5}
              style={{transition:"cx 0.25s, cy 0.25s"}}/>
            {huntOk && (
              <motion.circle cx={hx(3)} cy={hy(1)} r={9} fill="none" stroke={pal.sage}
                strokeWidth={3} style={{transformBox:"fill-box",transformOrigin:"center"}}
                initial={{scale:1,opacity:0.9}} animate={{scale:[1,2.6],opacity:[0.9,0]}}
                transition={{duration:1.6,repeat:Infinity,ease:"easeOut"}}/>
            )}
          </svg>

          <div style={{display:"flex",alignItems:"center",gap:"0.8rem",margin:"0.6rem 0 0.7rem"}}>
            <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",fontWeight:800,
              color:pal.ink,flexShrink:0,minWidth:"3.6rem",letterSpacing:"-0.015em"}}>
              x = <span style={{color:pal.warmT}}>{num(huntX)}</span>
            </span>
            <DragGauge value={huntX} min={-1} max={6} step={1} color={pal.warm} dark={dark}
              ariaLabel={tr("x, the value being tried", "x, il valore che stai provando")} valueText={`x = ${say(huntX,0)}`}
              disabled={huntFound}
              onChange={v=>{ if(huntFound) return; triedRef.current.add(v); setHuntX(v) }}/>
          </div>

          {/* ONE LINE OF WORKING, left to right, and it is the same line a
              person would write by hand. */}
          <div style={{display:"flex",alignItems:"center",gap:"0.5rem",flexWrap:"wrap",
            fontFamily:"'DM Mono',monospace",fontSize:"clamp(1.02rem,3.9vw,1.2rem)",
            fontWeight:800,lineHeight:1.6}}>
            <span style={{color:TXT(pal.warmT, dark)}}>{tr("(1) gives", "(1) dà")} y = {num(hY1)}</span>
            <span style={{color:pal.ink2}}>·</span>
            <span style={{color:TXT(pal.sageT, dark)}}>{tr("(2) wants", "(2) vuole")} y = {num(hY2)}</span>
            <span style={{color:pal.ink2}}>·</span>
            <span style={{color:TXT(huntOk?pal.sageT:"#A32D2D", dark)}}>
              {huntOk ? tr("gap 0, they agree", "distanza 0, sono d'accordo") : tr(`gap ${Math.abs(hY1-hY2)}`, `distanza ${Math.abs(hY1-hY2)}`)}
            </span>
          </div>
          {!huntFound && (
            <div style={{marginTop:"0.45rem",fontSize:"1.2rem",color:pal.ink2,lineHeight:1.6}}>
              {hY1 > hY2
                ? tr("The orange dot is above the green one. Move x to the right.", "Il punto arancione è sopra quello verde. Sposta x verso destra.")
                : tr("The orange dot is below the green one. Move x to the left.", "Il punto arancione è sotto quello verde. Sposta x verso sinistra.")}
            </div>
          )}
        </div>

        {huntFound&&(
          <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.8rem,7.4vw,2.2rem)",
              fontWeight:800,color:pal.sageT,textAlign:"center",marginBottom:"0.5rem",
              letterSpacing:"-0.02em"}}>
              x = 3, y = 1 ✓
            </div>
            <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.9rem",
              background:dark?"rgba(45,90,78,0.12)":"rgba(45,90,78,0.1)",
              border:`2px solid ${pal.sage}`,fontSize:"1.3rem",color:pal.ink,lineHeight:1.8}}>
              {tr(<>The two dots met, which is the two lines crossing. And it happens{" "}
              <b style={{color:pal.sageT}}>once</b>: the gap was shrinking steadily the whole way
              in and it keeps right on going afterwards, so it can only pass through zero at one
              x. That is why a pair of crossing lines has one solution and not two.</>,
              <>I due punti si sono incontrati, cioè le due rette si incrociano. E succede{" "}
              <b style={{color:pal.sageT}}>una volta sola</b>: la distanza si riduceva in modo costante per tutto
              il tragitto e continua allo stesso modo dopo, quindi può passare per lo zero in una sola
              x. Ecco perché una coppia di rette che si incrociano ha una soluzione e non due.</>)}
            </div>
          </motion.div>
        )}
      </motion.div>
    )}
    {/* ── Phase 3: what the search cost, and the picture it was all along ──
        The old slide spent a whole extra screen on the two lines crossing,
        after the reader had just spent two minutes watching exactly that
        happen. The claim belongs here, under the count of what the hunt
        cost, where it is the answer to "so what do I do when walking does
        not work". */}
    {/* THE QUESTION STAYS ON THE PAGE. It used to be gated on `!howMethod`,
        so the two choices and the line that frames them vanished at the
        instant of the press and the answer appeared where they had been.
        The reader loses what they were answering exactly when the answer
        arrives, and the page jumps by the difference in height between the
        two blocks. Simone: "appena ho risposto mi ha fatto un grande scroll
        up sopra la slide che non serviva a niente".
        Neither choice is marked right, because neither is: the picked one
        is simply the one you picked, and it can be changed. */}
    {phase>=3&&(
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}>
        <StageMark dark={dark} accent={pal.sand}>{tr("What that cost", "Quanto ti è costato")}</StageMark>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:700,
          color:pal.ink,lineHeight:1.45,textAlign:"center",marginBottom:"0.3rem"}}>
          {tr("How did you get there?", "Come ci sei arrivato?")}
        </div>
        <div style={{fontSize:"1.2rem",fontWeight:600,color:pal.ink,lineHeight:1.7,textAlign:"center",
          marginBottom:"0.9rem"}}>
          {tr("Both answers are honest. They cost very different amounts.", "Entrambe le risposte sono oneste. Costano quantità molto diverse.")}
        </div>
        {methods.map(({key,label,icon})=>{
          const picked = howMethod===key
          return (
          <motion.button key={key} whileHover={{scale:1.02,y:-2,borderColor:pal.warm,boxShadow:dark?"0 4px 16px rgba(0,0,0,0.3)":"0 4px 16px rgba(0,0,0,0.08)"}} whileTap={{scale:0.96}}
            onClick={()=>{setHowMethod(key);playSound("tick")}}
            aria-pressed={picked}
            className="kaus-cardx" style={{display:"flex",alignItems:"center",gap:"0.7rem",
              width:"100%",padding:"0.95rem 1.1rem",marginBottom:"0.5rem",
              borderRadius:12,border:`2px solid ${picked?pal.warm:pal.warm+"55"}`,textAlign:"left",
              fontSize:"1.2rem",cursor:"pointer",lineHeight:1.5,transition:"border-color 0.2s,background 0.2s",
              boxShadow:picked?`0 0 0 3px ${pal.warm}22`:"none",
              background:picked?(dark?`${pal.warm}1f`:`${pal.warm}12`):(dark?"rgba(255,255,255,0.04)":"#fff"),
              color:pal.ink}}>
            <span style={{fontSize:"1.4rem",flexShrink:0}}>{icon}</span>
            <span style={{flex:1,minWidth:0}}>{label}</span>
            {picked && <span aria-hidden="true" style={{flexShrink:0,fontSize:"1.2rem",
              color:TXT(pal.warm, dark),fontWeight:800}}>✓</span>}
          </motion.button>
        )})}
      </motion.div>
    )}

    {phase>=3&&howMethod&&(
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}>
        {/* THE BILL, in the reader's own numbers. */}
        <div className="kaus-cardx" style={{padding:"1rem 1.1rem",borderRadius:16,marginBottom:"0.9rem",
          background:dark?"rgba(45,90,78,0.12)":"rgba(45,90,78,0.1)",
          border:`2px solid ${pal.sage}`}}>
          <div style={{display:"flex",alignItems:"center",gap:"0.6rem",marginBottom:"0.5rem"}}>
            <span style={{fontSize:"1.7rem",lineHeight:1}}>
              {methods.find(m=>m.key===howMethod)?.icon}
            </span>
            <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:800,
              color:TXT(pal.sageT, dark),lineHeight:1.3}}>
              {methods.find(m=>m.key===howMethod)?.title}
            </span>
          </div>
          <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.85,marginBottom:"0.8rem"}}>
            {methods.find(m=>m.key===howMethod)?.reveal}
          </div>

          <div style={{display:"grid",
            gridTemplateColumns:"repeat(auto-fit,minmax(min(140px, 100%), 1fr))",gap:"0.55rem"}}>
            {[
              {k:"you", n:String(triedRef.current.size), lab:tr("x values you tried", "valori di x che hai provato"),
               col:pal.warm, colT:pal.warmT},
              {k:"dial", n:"8", lab:tr("the dial offered", "offerti dal selettore"), col:pal.sand, colT:pal.sandT},
              {k:"real", n:"∞", lab:tr("x could have been", "valori che x poteva avere"), col:pal.ink2, colT:pal.ink2},
            ].map(({k,n,lab,col,colT})=>(
              <div key={k} style={{borderRadius:12,padding:"0.6rem 0.5rem",textAlign:"center",
                minWidth:0,border:`2px solid ${col}`,background:dark?`${col}14`:`${col}0a`}}>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"2rem",fontWeight:800,
                  color:TXT(colT, dark),lineHeight:1.1}}>{n}</div>
                <div style={{fontSize:"1.2rem",color:pal.ink2,lineHeight:1.45,
                  overflowWrap:"anywhere"}}>{lab}</div>
              </div>
            ))}
          </div>

          {/* THE REASON THE CHAPTER CONTINUES. Said with a number the reader
              can check against their own screen. */}
          <div style={{marginTop:"0.85rem",fontSize:"1.3rem",color:pal.ink,lineHeight:1.8}}>
            {tr(<>The dial only ever offered you eight whole numbers, and the answer happened to be one
            of them. Change the 7 to an 8 and the crossing moves to{" "}
            <b style={{color:pal.warmT}}>x = 10/3</b>, which no dial would have handed you.</>,
            <>Il selettore ti ha sempre offerto solo otto numeri interi, e la risposta per caso era uno
            di quelli. Cambia il 7 in un 8 e l'incrocio si sposta in{" "}
            <b style={{color:pal.warmT}}>x = 10/3</b>, che nessun selettore ti avrebbe dato.</>)}{" "}
            {/* "and then it never works again" is not true, and the same
                overstatement was in Polynomials. Guessing does not break:
                a finer dial, or halving the gap, reaches 10/3 eventually.
                What it stops being is practical, and the reader can tell
                the difference, so the honest version is the one that
                sells the method better anyway. Simone, on the version of
                this in Polynomials: "ponendo così tante regole
                inutilmente limiti e confondi l'utente." */}
            {tr(<>Walking works right up until the answer stops being a number you would think to
            try. Nothing breaks: a finer dial would still get there in the end. It simply
            stops being a way to <b style={{color:pal.warmT}}>find</b> an answer and becomes a
            way to check one you already have, which is what the rest of this chapter is for.</>,
            <>Andare a tentativi funziona finché la risposta non smette di essere un numero che ti verrebbe
            in mente di provare. Non si rompe niente: un selettore più fine ci arriverebbe comunque, prima o poi.
            Semplicemente smette di essere un modo per <b style={{color:pal.warmT}}>trovare</b> una risposta e diventa
            un modo per controllarne una che hai già, ed è a questo che serve il resto del capitolo.</>)}
          </div>
        </div>

        {/* THE PAYOFF, merged in rather than given a screen of its own. The
            two lines and their crossing have been on this reader's screen
            for the last two minutes; what they have not been told is that
            this is the whole subject. */}
        <div className="kaus-cardx" style={{borderRadius:16,padding:"1.1rem 1.15rem",marginBottom:"0.9rem",
          border:`2.5px solid ${pal.sand}`,background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.45rem,5.8vw,1.75rem)",
            fontWeight:800,color:pal.ink,lineHeight:1.4,letterSpacing:"-0.015em"}}>
            {tr("Every equation is a line.", "Ogni equazione è una retta.")}<br/>
            {tr("Every system is one question:", "Ogni sistema è una sola domanda:")}{" "}
            <span style={{color:pal.sandT}}>{tr("where do they cross?", "dove si incrociano?")}</span>
          </div>
          <div style={{marginTop:"0.6rem",fontSize:"1.3rem",color:pal.ink,lineHeight:1.8}}>
            {tr(<>The rest of this chapter is about getting to that crossing{" "}
            <b style={{color:pal.sandT}}>without walking</b>: two moves that take you straight
            there, whatever the numbers are, and one more that tells you in advance whether a
            crossing exists at all.</>,
            <>Il resto del capitolo parla di come arrivare a quell'incrocio{" "}
            <b style={{color:pal.sandT}}>senza andare a tentativi</b>: due mosse che ti portano dritto
            lì, qualunque siano i numeri, e un'altra che ti dice in anticipo se un incrocio
            esiste davvero.</>)}
          </div>
        </div>

        <LevelBadge dark={dark} label={tr("System = find the crossing point", "Sistema = trova il punto d'incrocio")}/>
        <Next dark={dark} onClick={next} label={tr("Make a letter disappear →", "Fai sparire una lettera →")}/>
      </motion.div>
    )}

  </>
}

// ── Tiny balance-scale widget: a true equation is a scale that stays level ────
// ── The balance scale ────────────────────────────────────────────────────────
// Simone: "molto carina ma puoi renderla ancora migliore". Three things were
// wrong with the old drawing, and all three were costing it meaning rather
// than polish.
//
//  · The pans ROTATED WITH THE BEAM. A real pan hangs straight down whatever
//    the beam does, and a pan tilted at eleven degrees reads as a drawing of
//    a scale rather than as a scale. The hanging points are now worked out
//    in trigonometry and the trays are drawn upright at them.
//  · The weight was a NUMBER PRINTED IN A BOX. The whole experiment is "I
//    put three more on this side", so the three are now three blocks you can
//    count, stacked on top of the five that were already there. Different
//    stack heights are the thing the eye is meant to catch.
//  · It was 220 by 104, a stamp. It fills the column, with a plinth, a
//    pivot and a pointer swinging against a fixed notch, so level is
//    something you can see rather than something the caption claims.
function BalanceScale({ left, right, dark }) {
  const figRef = useRef(null), figK = useFigK(figRef)
  const pal = P(dark)
  const lv = left.base + left.add
  const rv = right.base + right.add
  const diff = rv - lv
  const deg = Math.max(-11, Math.min(11, diff * 3.5))
  const rad = deg * Math.PI / 180
  const balanced = diff === 0
  const col = balanced ? pal.sage : pal.warm
  const PX = 150, PY = 64, ARM = 106, STR = 54
  const hangs = [
    { s:-1, v:lv, pack:left,  tint:pal.warm, tintT:pal.warmT },
    { s: 1, v:rv, pack:right, tint:pal.sage, tintT:pal.sageT },
  ].map(h => ({ ...h,
    hx: PX + h.s*ARM*Math.cos(rad),
    hy: PY + h.s*ARM*Math.sin(rad) }))

  return (
    <div style={{display:"flex",flexDirection:"column",alignItems:"center",padding:"0.3rem 0 0.5rem"}}>
      {/* The scale is the argument, not an illustration of it: a true
          equation is a scale that stays level, and the reader is watching
          whether it tips. */}
      <svg ref={figRef} role="img" aria-label={tr(`A balance scale. The left pan carries ${lv} and the right pan carries ${rv}, so the beam ${balanced ? "stays level" : rv > lv ? "tips to the right" : "tips to the left"}.`, `Una bilancia a due piatti. Il piatto sinistro porta ${lv} e quello destro porta ${rv}, quindi il giogo ${balanced ? "resta in equilibrio" : rv > lv ? "pende a destra" : "pende a sinistra"}.`)}
        viewBox="0 0 300 206" style={{width:"100%",maxWidth:340,height:"auto",display:"block"}}>
        {/* plinth, column, pivot */}
        <rect x={108} y={188} width={84} height={8} rx={4} fill={pal.ink2} opacity={0.85}/>
        <polygon points={`128,188 172,188 160,164 140,164`} fill={pal.ink2} opacity={0.6}/>
        <line x1={PX} y1={166} x2={PX} y2={PY} stroke={pal.ink2} strokeWidth={5} strokeLinecap="round"/>
        {/* The fixed notch the pointer is read against. It sits clear above
            the pointer's tip rather than under it, or the two overlap at
            the one setting where the reader most needs to see them agree. */}
        <line x1={PX} y1={21} x2={PX} y2={31} stroke={pal.ink2} strokeWidth={2.5}
          strokeLinecap="round" opacity={0.6}/>

        {/* beam, with the pointer riding on it. Animating x2/y2 on a bare
            <line> hands SVG an undefined attribute on the first frame and
            the console fills with "Expected length". The pointer is part of
            the beam anyway, so it turns with it on the same spring. */}
        <motion.g animate={{ rotate: deg }} transition={{ type:"spring", stiffness:170, damping:14 }}
          style={{ transformOrigin:`${PX}px ${PY}px` }}>
          <line x1={PX-ARM} y1={PY} x2={PX+ARM} y2={PY} stroke={pal.ink} strokeWidth={5} strokeLinecap="round"/>
          <line x1={PX} y1={PY} x2={PX} y2={PY-26} stroke={col} strokeWidth={3.5} strokeLinecap="round"/>
        </motion.g>
        <circle cx={PX} cy={PY} r={6} fill={pal.ink}/>

        {/* The pans hang upright at the ends of the beam, wherever those
            ends have got to. */}
        {hangs.map(({s,v,pack,tint,tintT,hx,hy})=>(
          <motion.g key={s} animate={{ x:hx-PX, y:hy-PY }}
            transition={{ type:"spring", stiffness:170, damping:14 }}>
            {/* A YOKE, not one cord down the middle. A single string from
                the beam to the centre of the tray gets drawn straight
                through the load sitting on it, which is both wrong and
                unreadable: the "5" came out with a line through the digit.
                Two cords from a short bail to the two corners of the tray
                leave the middle clear, which is where everything the reader
                is meant to count lives. */}
            <line x1={PX-14} y1={PY} x2={PX+14} y2={PY} stroke={pal.ink2} strokeWidth={2}
              strokeLinecap="round"/>
            <line x1={PX-14} y1={PY} x2={PX-34} y2={PY+STR} stroke={pal.ink2} strokeWidth={1.6}/>
            <line x1={PX+14} y1={PY} x2={PX+34} y2={PY+STR} stroke={pal.ink2} strokeWidth={1.6}/>
            {/* the tray */}
            <rect x={PX-38} y={PY+STR} width={76} height={7} rx={3.5} fill={col}/>
            {/* the base load, five, as one block */}
            <rect x={PX-23} y={PY+STR-17} width={46} height={17} rx={4}
              fill={pal.ink2} opacity={0.26} stroke={pal.ink2} strokeWidth={1}/>
            <text x={PX} y={PY+STR-8} textAnchor="middle" dominantBaseline="middle"
              fontFamily="'DM Mono',monospace" fontSize={figPx(12.2, figK, 12)} fontWeight="800"
              fill={dark?"#e8e0d4":"#1a1814"}>{pack.base}</text>
            {/* and what the reader added, as blocks to count */}
            {/* Each row is centred on the stack rather than left-aligned,
                so a row of one does not hang off the side of the row of
                three underneath it. */}
            {Array.from({length:Math.min(6,pack.add)}).map((_,i)=>{
              const r = Math.floor(i/3), c = i%3
              const n = Math.min(3, Math.min(6,pack.add) - r*3)
              const x0 = PX - (n*11 - 2)/2
              return <rect key={i} x={x0+c*11} y={PY+STR-17-11-r*11}
                width={9} height={9} rx={2} fill={tint}/>
            })}
            <text x={PX} y={PY+STR+26} textAnchor="middle"
              fontFamily="'Fraunces',serif" fontSize={19} fontWeight="800"
              fill={TXT(tintT, dark)}>{v}</text>
          </motion.g>
        ))}
      </svg>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:800,
        letterSpacing:"0.04em",color:TXT(col, dark),marginTop:"0.2rem"}}>
        {balanced ? tr("⚖️ still level", "⚖️ ancora in equilibrio") : tr("⚠ it tips: not equal any more", "⚠ pende: non sono più uguali")}
      </div>
    </div>
  )
}

// Interactive discovery: why is adding to (or combining) two equations legal?
// The scale is played with before any explanation is offered, so the "why"
// arrives as a payoff line only after both outcomes have been felt.
function BalanceWhy({ dark }) {
  const pal = P(dark)
  // THE OPENING STATE IS NEITHER OF THE TWO ANSWERS AND NOT AN EMPTY SCALE.
  // "Add to both sides" with two in each pan opened on the punchline: the
  // card promises that only one of the two moves keeps the scale level and
  // then showed that move, done. Backing the weight off to 0 was no better,
  // because at 0 both moves leave the scale level, so "still level" sat
  // under a scale that proved nothing and the promise above it could not be
  // checked at all. It opens on the move that TIPS, left pan only with three
  // on it: a reader who taps nothing sees one move that fails, and the
  // legal one is the one they go and find.
  const [mode, setMode] = useState("left") // "both" | "left"
  const [amt, setAmt] = useState(3)
  const [triedBoth, setTriedBoth] = useState(false)
  const [triedLeft, setTriedLeft] = useState(false)

  function changeMode(m) {
    setMode(m)
    if (amt > 0) { if (m === "both") setTriedBoth(true); else setTriedLeft(true) }
  }
  function changeAmt(v) {
    setAmt(v)
    if (v > 0) { if (mode === "both") setTriedBoth(true); else setTriedLeft(true) }
  }

  const discovered = triedBoth && triedLeft

  return (
    <div style={{background:pal.bg2,border:`2px solid ${pal.warm}55`,borderRadius:12,
      overflow:"hidden",marginBottom:"1rem",
      boxShadow:dark?`0 8px 32px ${pal.warm}22`:`0 6px 24px ${pal.warm}14`}}>
      <div style={{background:`linear-gradient(135deg, ${pal.warmF}, ${pal.warmF}e0)`,
        padding:"0.6rem 1.1rem",display:"flex",
        justifyContent:"space-between",alignItems:"center",gap:"0.8rem",flexWrap:"wrap"}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",
          color:"rgba(255,255,255,0.92)"}}>
          {/* The opening pans already carry weight, so the idle prompt asks
              for the two moves rather than for weight that is on there. */}
          {triedBoth&&triedLeft ? tr("both moves tried", "provate entrambe le mosse") : triedBoth||triedLeft ? tr("now try the other one", "ora prova l'altra") : tr("try both moves", "prova entrambe le mosse")}
        </div>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,
          color:"#fff"}}>
          {triedBoth&&triedLeft ? "✓" : mode==="both" ? tr("both sides", "entrambi i lati") : tr("left only", "solo a sinistra")}
        </div>
      </div>
      <div className="kaus-cardx" style={{padding:"1rem 1.1rem"}}>
      {/* The scale says by itself what is in each pan and that weight can
          be added, so the equation gets hero size with the live weight inside
          it, the invitation shrinks to a two word pill, and the gauge handle
          carries the motion cue. */}
      <div style={{textAlign:"center",marginBottom:"0.3rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.75rem,7.2vw,2.3rem)",fontWeight:700,
          color:pal.ink,lineHeight:1.2,letterSpacing:"-0.02em"}}>
          5 + <motion.span key={`l${amt}`} initial={{scale:1.3}} animate={{scale:1}}
            transition={{type:"spring",stiffness:420,damping:17}}
            style={{display:"inline-block",color:pal.warmT,fontWeight:800}}>{amt}</motion.span>
          {" = "}5 + <motion.span key={`r${mode}${amt}`} initial={{scale:1.3}} animate={{scale:1}}
            transition={{type:"spring",stiffness:420,damping:17}}
            style={{display:"inline-block",color:pal.sageT,fontWeight:800}}>{mode==="both"?amt:0}</motion.span>
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:600,
          color:pal.ink,marginTop:"0.45rem",lineHeight:1.45}}>
          {tr("Is adding to an equation even allowed?", "Aggiungere qualcosa a un'equazione è permesso?")}
        </div>
        {/* A playground has to say what it proves, not just what to press.
            One line does it: name what to watch, the pans, and what the
            experiment settles, which of the two moves is legal on an
            equation. The payoff itself still arrives live, after both modes
            have been felt. */}
        <div style={{fontSize:"1.3rem",fontWeight:600,color:pal.ink,lineHeight:1.7,marginTop:"0.5rem",
          maxWidth:440,marginLeft:"auto",marginRight:"auto",textAlign:"left"}}>
          {tr(<>Watch the <b style={{color:pal.ink}}>pans</b>, not the numbers. Only one of these two
          moves leaves the scale level, and that one is the only one algebra lets you do.</>,
          <>Guarda i <b style={{color:pal.ink}}>piatti</b>, non i numeri. Solo una di queste due
          mosse lascia la bilancia in equilibrio, ed è l'unica che l'algebra ti lascia fare.</>)}
        </div>
        <CuePill dark={dark} col={pal.sage} style={{marginTop:"0.55rem"}}
          done={discovered} doneLabel={tr("Both tried", "Provate entrambe")}>{tr("Add weight", "Aggiungi peso")}</CuePill>
      </div>

      <BalanceScale left={{base:5, add:amt}} right={{base:5, add:mode==="both"?amt:0}} dark={dark}/>

      <div style={{display:"flex",gap:"0.5rem",justifyContent:"center",marginBottom:"0.7rem"}}>
        <motion.button whileHover={{scale:1.04}} whileTap={{scale:0.96}}
          onClick={()=>changeMode("both")}
          style={{padding:"0.5rem 1.05rem",borderRadius:9,cursor:"pointer",
            fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700,
            border:`1.5px solid ${pal.sage}`,
            background:mode==="both"?pal.sageF:"transparent",
            color:TXT(mode==="both"?"#fff":pal.sageT, dark)}}>
          {tr("add to both sides", "aggiungi a entrambi i lati")}
        </motion.button>
        <motion.button whileHover={{scale:1.04}} whileTap={{scale:0.96}}
          onClick={()=>changeMode("left")}
          style={{padding:"0.5rem 1.05rem",borderRadius:9,cursor:"pointer",
            fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700,
            border:`1.5px solid ${pal.warm}`,
            background:mode==="left"?pal.warmF:"transparent",
            color:TXT(mode==="left"?"#fff":pal.warmT, dark)}}>
          {tr("add to left only", "aggiungi solo a sinistra")}
        </motion.button>
      </div>

      <div style={{display:"flex",alignItems:"center",gap:"0.7rem"}}>
        <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:800,
          color:TXT(mode==="both"?pal.sageT:pal.warmT, dark),flexShrink:0,minWidth:"2.4rem"}}>+{amt}</span>
        <DragGauge value={amt} min={0} max={6} step={1}
          ariaLabel={tr("how much is added to the pan", "quanto si aggiunge al piatto")} valueText={tr(`plus ${amt}`, `più ${amt}`)}
          onChange={v=>changeAmt(v)}
          color={mode==="both"?pal.sage:pal.warm} dark={dark}/>
      </div>

      <AnimatePresence>
        {discovered && (
          <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
            style={{marginTop:"0.8rem",padding:"0.85rem 1rem",borderRadius:12,
              background:dark?"rgba(45,90,78,0.12)":"rgba(45,90,78,0.11)",
              border:`1.5px solid ${pal.sage}`}}>
            {/* Lead line at size, then the argument in one tight sentence,
                rather than one paragraph holding the rule, the two equations
                restated and the conclusion. */}
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:700,
              color:pal.sageT,lineHeight:1.45,marginBottom:"0.5rem"}}>
              {tr("Same amount both sides, still balanced.", "Stessa quantità da entrambi i lati, ancora in equilibrio.")}<br/>{tr("Different amounts, it tips.", "Quantità diverse, pende.")}
            </div>
            <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.8}}>
              {tr(<>That’s the whole licence for adding two equations. (1) says <em>2x+y</em> and{" "}
              <em>7</em> are equal; (2) says <em>x−y</em> and <em>2</em> are equal. Adding (2)'s
              left side to (1)'s left, and (2)'s right to (1)'s right, puts equal amounts on both
              pans of a balanced scale. It can’t tip.</>,
              <>È questo tutto il permesso per sommare due equazioni. La (1) dice che <em>2x+y</em> e{" "}
              <em>7</em> sono uguali; la (2) dice che <em>x−y</em> e <em>2</em> sono uguali. Aggiungere il primo
              membro della (2) a quello della (1), e il secondo della (2) al secondo della (1), mette quantità uguali
              su entrambi i piatti di una bilancia in equilibrio. Non può pendere.</>)}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      </div>
    </div>
  )
}

// ── S2: Elimination, reasoned through step by step ──────────────────────────────
function Slide2({next, dark}) {
  // No slideId here: the slide's one question runs through MCQCard, which
  // reads the id off SlideCtx itself and records there.
  const pal = P(dark)
  // ONE anti-repeat ref pair shared by every question on this slide, so two
  // answered back to back can never land on the identical coach reaction
  // line.
  // ONE PAGE THAT GROWS DOWNWARD, as in Combinatorics. The opening stretch
  // is always on screen, and everything after it appears once the reader
  // has called the multiplier, which is the one thing there is to do here.
  // The two Continue buttons that used to stand between them swapped the
  // body of the slide for another body under the same heading, which is
  // the transition this chapter is being rid of.
  const [phase, setPhase] = useState(0)
  // The one concrete multiplier, called before the general rule is shown.
  const [mCalled, setMCalled] = useState(false)
  // The cancellation used to appear the instant the question was answered,
  // directly under its own explanation, so the reader could not tell where
  // the answer stopped and the next teaching started. The reader opens it.
  const [openCancel, setOpenCancel] = useState(false)
  useEffect(()=>{ if(openCancel) setPhase(p => Math.max(p, 4)) },[openCancel])

  // Eq(1): 2x + y = 7   Eq(2): x − y = 2
  // The y-coefficient is +1 in (1) and −1 in (2), so the multiplier m
  // has to satisfy 1 + m*(−1) = 0, which gives m = 1.

  useEffect(()=>{
    if(phase<2) return piPresence("thinking_aloud", 6000) // the multiplier
    return piPresence("reading", 4000) // the cancellation
  },[phase])

  return <>
    {/* One sentence, and it names the move. */}
    <SlideIntro dark={dark} beats={[
      { mood:"exploring", eyebrow:"Coach Pi",
        text:tr("Two moves look identical written down. Only one of them survives the scale below.", "Due mosse sembrano identiche scritte sulla carta. Solo una delle due sopravvive alla bilancia qui sotto.") },
    ]}/>
    <motion.div initial={{opacity:0,y:-8}} animate={{opacity:1,y:0}}>
      <SectionTitle dark={dark} accent={pal.warm} eyebrow={tr("Elimination", "Eliminazione")}>{tr("Make a variable disappear.", "Fai sparire una variabile.")}</SectionTitle>
    </motion.div>
      {/* THE THREAD: opens from what the last slide left behind. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.24rem,4vw,1.34rem)",
        fontWeight:500,color:pal.ink,lineHeight:1.6,
        marginTop:"0.75rem",marginBottom:"1rem",
        padding:"0.85rem 1rem",borderRadius:14,
        borderLeft:`5px solid ${pal.sand}`,
        background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>
        {tr(<>You found the crossing by dragging a pin until it looked right. That is reading, not
        solving, and it stops working the moment the answer is not a whole number. Here is the
        move that never needs the picture.</>,
        <>Hai trovato l'incrocio trascinando una puntina finché sembrava giusto. Questo è leggere, non
        risolvere, e smette di funzionare appena la risposta non è un numero intero. Ecco la
        mossa che non ha mai bisogno del disegno.</>)}
      </div>

    {/* THE ARGUMENT WAS THREE CARDS ON A LADDER WITH "SO" PRINTED BETWEEN
        THEM, under a lead line that said what the panel above it had just
        said. Simone: "e veramente brutta come la presenti con questa
        struttura, puo essere tutto piu chiaro e organizzato e presentato
        meglio." It is three sentences of argument, so it is three sentences:
        one heading that names what is being justified, and the reasoning
        underneath in continuous prose with the load-bearing phrases in
        colour. The ladder, the rungs, the dots and the repeated lead are
        gone. */}
    <div style={{borderRadius:16,padding:"1.15rem 1.25rem",marginBottom:"1.1rem",
      border:`2px solid ${pal.warm}`,
      background:dark?`${pal.warm}12`:`${pal.warm}08`}}>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.42rem,4.8vw,1.68rem)",
        fontWeight:800,color:pal.ink,lineHeight:1.3,letterSpacing:"-0.015em",
        marginBottom:"0.6rem"}}>
        {tr("Why you are allowed to do this at all", "Perché ti è permesso farlo")}
      </div>
      <div style={{fontSize:"1.26rem",color:pal.ink,lineHeight:1.65}}>
        {tr(<>At the crossing both equations are <b style={{color:pal.warmT}}>true at once</b>, which
        is what being the crossing means. So anything you build out of the pair, by adding
        them, subtracting them or scaling one first, is{" "}
        <b style={{color:pal.sageT}}>true at that same point</b>, because it is made of two
        statements that are already true there. And of everything you could build out of those
        two, one is <b style={{color:TXT(pal.sandT, dark)}}>far easier to read</b> than either
        of the ones you started with.</>,
        <>Nell'incrocio entrambe le equazioni sono <b style={{color:pal.warmT}}>vere insieme</b>, ed è
        questo che vuol dire essere l'incrocio. Quindi qualunque cosa costruisci con la coppia, sommandole,
        sottraendole o moltiplicandone prima una, è{" "}
        <b style={{color:pal.sageT}}>vera nello stesso punto</b>, perché è fatta di due
        affermazioni che lì sono già vere. E di tutto quello che potresti costruire con quelle
        due, una è <b style={{color:TXT(pal.sandT, dark)}}>molto più facile da leggere</b> di
        entrambe quelle da cui sei partito.</>)}
      </div>
    </div>

    <BalanceWhy dark={dark}/>

    {/* System */}
    <div style={{display:"flex",alignItems:"center",gap:"0.7rem",
      padding:"0.8rem 1rem",borderRadius:12,marginBottom:"1rem",
      background:dark?"rgba(200,96,42,0.11)":"rgba(200,96,42,0.03)",
      border:`1.5px solid ${pal.warm}33`,boxShadow:dark?"0 2px 12px rgba(0,0,0,0.22)":"0 2px 10px rgba(200,96,42,0.11)"}}>
      <svg width="22" height="56" viewBox="0 0 22 56" aria-hidden="true" focusable="false" style={{flexShrink:0}}>
        <path d="M18 2 Q6 2 6 14 L6 23 Q6 28 2 28 Q6 28 6 33 L6 42 Q6 54 18 54"
          fill="none" stroke={pal.warm} strokeWidth="2.5" strokeLinecap="round"/>
      </svg>
      <div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",
          color:pal.warmT,fontWeight:700,marginBottom:"0.15rem",letterSpacing:"-0.01em"}}>(1) 2x + y = 7</div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",
          color:pal.sageT,fontWeight:700,letterSpacing:"-0.01em"}}>(2) x − y = 2</div>
      </div>
    </div>

    {/* Phase 0: reason first */}
    {(
      <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}>
        {/* The hero line here used to read "+y + m(−y) = 0", the condition
            the old multiplier question wanted solved. With the question
            rewritten to ask what adding BUYS you rather than which number
            to pick, that line was an answer standing above its own question
            and a letter m the reader had not met. The two y-terms it was
            pointing at are in the system card directly above, in the same
            two colours. */}

        {/* A QUESTION YOU ANSWER TWO INCHES LOWER IS NOT A QUESTION.
            "What multiplier kills the y?" was printed under the condition
            and then answered by the rule card immediately below it, so the
            reader was invited to think and given no moment in which to. The
            one concrete case is asked properly, and the rule that
            generalises it waits until it has been called. */}
        {/* THE QUESTION IS NOT "WHICH NUMBER". It used to be: solve 1 − m = 0
            and pick m = 1 off a list. That is arithmetic wearing a question
            mark, and it tested nothing the reader had just been told. The
            thing actually worth asking is whether the new equation is
            allowed to exist at all, which is the one point a reader can get
            wrong for years without noticing: option B is exactly the doubt,
            and it is the reason the three beats above exist. */}
        <MCQCard dark={dark} topic={tr("What adding buys you", "Che cosa ti dà sommare")} flavour="predict" accent={pal.warm}
          pool="method"
          given={<div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:700,
            lineHeight:1.45,letterSpacing:"-0.01em"}}>
            <div style={{color:pal.warmT}}>(1) 2x + y = 7</div>
            <div style={{color:pal.sageT}}>(2) x − y = 2</div>
          </div>}
          coachTip={tr("Nothing needs solving. The whole question is what you are holding after you add, and whether you are allowed to hold it.", "Non c'è niente da risolvere. Tutta la domanda è che cosa hai in mano dopo aver sommato, e se ti è permesso tenerlo.")}
          /* The y-column cue used to ride in on `bridge`, which this call
             site can never show: a prompt with its own set-up wins, and
             `setup = promptSetup || bridge` then never reads the bridge. */
          prompt={tr(<>Look at the y-column before anything else: one equation carries{" "}
            <strong>+y</strong> and the other carries <strong>−y</strong>. Add the two
            equations exactly as they stand, left to left and right to right. What have you
            got?</>, <>Guarda la colonna di y prima di tutto: un'equazione ha{" "}
            <strong>+y</strong> e l'altra ha <strong>−y</strong>. Somma le due
            equazioni esattamente come sono, primo membro con primo membro e secondo con secondo.
            Che cosa ottieni?</>)}
          options={[
            tr("A new equation with no y in it, and it is still true at the crossing", "Una nuova equazione senza y, ed è ancora vera nell'incrocio"),
            tr("A new equation with no y in it, but there is no reason it still passes through the crossing", "Una nuova equazione senza y, ma non c'è motivo che passi ancora per l'incrocio"),
            tr("An equation with 2y in it, because the minus sign belongs to the 2", "Un'equazione con 2y, perché il segno meno appartiene al 2"),
            tr("Nothing usable until both equations have been multiplied by something first", "Niente di utilizzabile finché entrambe le equazioni non sono state moltiplicate prima per qualcosa"),
          ]}
          wrongNotes={[
            null,
            tr("The crossing is the one point where BOTH equations are already true, so anything you build by adding them is true there too. That is not a hope, it is the reason the method is allowed.", "L'incrocio è l'unico punto in cui ENTRAMBE le equazioni sono già vere, quindi qualunque cosa costruisci sommandole è vera anche lì. Non è una speranza, è il motivo per cui il metodo è permesso."),
            tr("The minus belongs to the whole term, not to the 2. One row carries +y and the other carries −y, so adding them leaves 0y, which is no y at all.", "Il meno appartiene a tutto il termine, non al 2. Una riga ha +y e l'altra −y, quindi sommandole resta 0y, cioè nessuna y."),
            tr("Multiplying is for when the two y-coefficients do not already cancel. Here one is +1 and the other is −1, so the work has been done for you.", "Moltiplicare serve quando i due coefficienti di y non si cancellano già. Qui uno è +1 e l'altro −1, quindi il lavoro è già fatto per te."),
          ]} correct={0}
          hint={tr("Two things to settle, in this order. First what happens to the y-column. Then whether the crossing point still satisfies the line you have just built, given that it satisfied both of the lines you built it from.", "Due cose da decidere, in quest'ordine. Prima che cosa succede alla colonna di y. Poi se il punto d'incrocio soddisfa ancora la retta che hai appena costruito, dato che soddisfaceva entrambe le rette con cui l'hai costruita.")}
          wrongNote={tr("The y disappears, that part is easy to see. The part worth holding on to is why the result is still trustworthy: at the crossing, (1) is true and (2) is true, so anything you make by adding them is true there as well. You have not invented a new constraint, you have combined two you already had.", "La y sparisce, questa parte si vede facilmente. La parte da tenere stretta è perché il risultato è ancora affidabile: nell'incrocio la (1) è vera e la (2) è vera, quindi qualunque cosa ottieni sommandole è vera anche lì. Non hai inventato un vincolo nuovo, ne hai combinati due che avevi già.")}
          explanation={<>
            <ExSteps dark={dark} accent={pal.warm} steps={[
              tr(<>+y and −y are already opposites, so the y-column adds to nothing and the new line carries only x: <strong>3x = 9</strong>.</>, <>+y e −y sono già opposti, quindi la colonna di y somma a niente e la nuova retta ha solo x: <strong>3x = 9</strong>.</>),
              tr(<>At the crossing, (1) holds and (2) holds. Add two true statements and what comes out is true, so the crossing satisfies the new line too.</>, <>Nell'incrocio valgono la (1) e la (2). Somma due affermazioni vere e quello che esce è vero, quindi l'incrocio soddisfa anche la nuova retta.</>),
              tr(<>Which means the new line has <strong>not</strong> thrown the answer away. It passes through exactly the same point, with one unknown fewer to carry.</>, <>Il che vuol dire che la nuova retta <strong>non</strong> ha buttato via la risposta. Passa esattamente per lo stesso punto, con un'incognita in meno da portarsi dietro.</>),
            ]}/>
          </>}
          takeaway={tr(<>Combining two equations never loses the crossing, because the crossing is the one place where both of them are already true.</>, <>Combinare due equazioni non perde mai l'incrocio, perché l'incrocio è l'unico posto in cui sono già vere tutte e due.</>)}
          onDone={()=>setMCalled(true)}/>

        {mCalled && (<>

        {/* SCALE, MATCH, CANCEL HAS MOVED, and the symbol footnote under it
            is gone for good. What stood here was the general case, how to
            handle a pair whose columns do not already cancel, tacked onto
            the end of a slide about the pair that does. It is one of the
            most useful things in the chapter and it was being introduced in
            passing, at the foot of a page, with "written in symbols this is
            m = −p/q" in small grey type underneath. Five grey lines is not
            where a reader meets a general method. It belongs in the slide
            that teaches the method properly, with room and colour of its
            own. */}
        </>)}
      </motion.div>
    )}

    {mCalled && (
      <MoreHere dark={dark} accent={pal.sage} done={phase>=2}
        onClick={()=>{setOpenCancel(true);playSound("tick")}}>
        {tr("Show me the cancellation", "Fammi vedere la cancellazione")}
      </MoreHere>
    )}

    {/* Phase 2: show the cancellation */}
    {phase>=2&&(
      <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}>
        <div style={{background:dark?"#0e0c08":"#faf7f2",borderRadius:12,
          border:`2px solid ${pal.sage}`,padding:"0.9rem 1rem",marginBottom:"0.9rem"}}>

          <div style={{display:"flex",alignItems:"baseline",gap:"0.5rem",
            marginBottom:"0.4rem"}}>
            {/* These two tags are the only thing saying which equation is
                which, on the one block whose answer is literally "(1) + (2)",
                so they are set at 1.05rem beside the 1.2rem equations. */}
            <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
              color:pal.warmT,fontWeight:800,minWidth:28}}>(1)</span>
            <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink}}>
              2x + y = 7
            </span>
          </div>
          <div style={{display:"flex",alignItems:"baseline",gap:"0.5rem",
            marginBottom:"0.6rem"}}>
            <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
              color:pal.sageT,fontWeight:800,minWidth:28}}>(2)</span>
            <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink}}>
              x − y = 2
            </span>
          </div>

          {/* The cancellation is the payoff of the whole slide, so it is
              drawn at hero size rather than at the same weight as the two
              lines feeding into it. */}
          <div style={{borderTop:`1px dashed ${pal.bdr}`,paddingTop:"0.7rem"}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700,
              letterSpacing:"0.06em",color:pal.ink2,marginBottom:"0.4rem"}}>(1) + (2)  =</div>
            {/* THE PAYOFF LINE OF THE SLIDE WAS PRINTING "4(0y = 9".
                (1) is 2x + y = 7 and (2) is x − y = 2, so adding them gives
                3x + 0y = 9 and the y struck through is the whole point of
                the animation. The "3x + " in front of it had been mangled
                into "4(" at some point, so the one line this slide exists
                to show read as a typo with a bracket in it. */}
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"2rem",fontWeight:700,
              color:pal.ink,lineHeight:1.25,letterSpacing:"-0.015em"}}>
              {"3x + "}
              <motion.span
                initial={{opacity:1}} animate={{opacity:[1,1,0.34],scale:[1,1.12,1]}}
                transition={{delay:0.4,duration:0.7}}
                style={{color:TXT("#A32D2D", dark),fontWeight:800,display:"inline-block",
                  textDecoration:"line-through"}}>0y</motion.span>
              {" = 9"}
            </div>
            <motion.div initial={{opacity:0,y:4}} animate={{opacity:1,y:0}}
              transition={{delay:0.9}}
              style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.75rem,7.2vw,2.3rem)",
                color:pal.sageT,fontWeight:800,marginTop:"0.35rem",letterSpacing:"-0.015em"}}>
              → 3x = 9
            </motion.div>
          </div>
        </div>

        <div style={{padding:"0.8rem 1rem",borderRadius:12,marginBottom:"0.8rem",
          background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.11)",
          border:`1.5px solid ${pal.sage}44`,fontSize:"1.2rem",
          color:pal.ink,lineHeight:1.8}}>
          {tr(<><strong style={{color:pal.sageT}}>y cancelled itself out.</strong>{" "}
          +y and −y came to zero. One equation, one unknown left: go.</>,
          <><strong style={{color:pal.sageT}}>La y si è cancellata da sola.</strong>{" "}
          +y e −y hanno fatto zero. Un'equazione, un'incognita rimasta: vai.</>)}
        </div>

        {/* FIVE BLOCKS TO SAY ONE THING. This was a heading, two cards and
            two closing paragraphs, and Simone read the lot of it correctly:
            "non dice niente altro che hai fatto la cosa giusta e devi
            cercare sempre di ridurre le due equazioni ad una sola ad
            un'incognita ... te lo ha cercato di dire con un miliardo di
            parole inutili che hanno solo reso il concetto più complicato."
            The idea is one sentence long: adding the two equations gives
            another line through the same crossing, and you picked the one
            with no y in it. The undo argument, which took a paragraph of
            its own, is a clause. */}
        <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.5}}
          className="kaus-cardx" style={{padding:"1rem 1.15rem 1.05rem",borderRadius:12,marginBottom:"0.9rem",
            borderWidth:"1px 1px 1px 5px",borderStyle:"solid",
            borderColor:`${pal.sand}55 ${pal.sand}55 ${pal.sand}55 ${pal.sand}`,
            background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
            letterSpacing:"0.12em",textTransform:"uppercase",color:pal.sandT,
            marginBottom:"0.45rem"}}>
            {tr("what you actually did", "cosa hai fatto davvero")}
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:700,
            color:pal.ink,lineHeight:1.45}}>
            {tr(<>Adding the two equations gives a <b style={{color:pal.sandT}}>third line through the
            same crossing</b>, and you chose the one with no y in it. A line with no y stands
            straight up, so it says what x is and nothing else.</>,
            <>Sommare le due equazioni dà una <b style={{color:pal.sandT}}>terza retta per lo
            stesso incrocio</b>, e tu hai scelto quella senza y. Una retta senza y sta
            dritta in verticale, quindi dice quanto vale x e nient'altro.</>)}
          </div>
          {/* THE THIRD TELLING OF ONE FACT. That combining the two loses
              nothing is argued once in the explanation above, stated again
              as the thing to keep, and was said a third time here as the
              reversibility of the step. A reader who has it does not need
              it, and a reader who does not will not get it from the third
              version either. */}
        </motion.div>
      </motion.div>
    )}

    {/* THE "WHICH MIXTURE LIES FLAT" QUESTION IS GONE. It asked the reader
        to reason about a member of the family that the slide never uses
        again, directly after the family had already been explained, and the
        answer changed nothing about how a system gets solved. Simone's
        reading of it was that it was confusing and in the way, and on a
        second look there is nothing to argue: it was a flourish, and it was
        costing the slide its shape. */}
    {/* Phase 4: the two divisions, walked rather than asked. Both numbers
        were on screen on the previous slide, and the reader has just been
        made to engineer the cancellation that produces them. */}
    {phase>=4&&(
      <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}>
        <div style={{display:"flex",flexDirection:"column",gap:"0.6rem",marginBottom:"0.9rem"}}>
          {[
            {col:pal.sage, line:"3x = 9   →   x = 3",
             why:tr(<>The vertical member has one unknown in it and nothing left to decide. Engineering the cancellation was the whole job; everything after it is one division.</>, <>La retta verticale ha una sola incognita e niente più da decidere. Costruire la cancellazione era tutto il lavoro; tutto quello che viene dopo è una divisione.</>)},
            {col:pal.warm, line:"2(3) + y = 7   →   y = 1",
             why:tr(<>Put x back into (1) and y falls out the same way. Put it into (2) instead and you get <b style={{color:pal.sageT}}>3 − y = 2</b>, which says y = 1 as well. The two equations agreeing is the check you get for free, and a disagreement here would mean a slip further back.</>, <>Rimetti x nella (1) e y viene fuori allo stesso modo. Mettila invece nella (2) e ottieni <b style={{color:pal.sageT}}>3 − y = 2</b>, che dice anche lei y = 1. Che le due equazioni vadano d'accordo è il controllo che ottieni gratis, e un disaccordo qui vorrebbe dire una svista più indietro.</>)},
          ].map(({col,line,why},i)=>(
            <motion.div key={i} initial={{opacity:0,x:-8}} animate={{opacity:1,x:0}}
              transition={{delay:0.1+i*0.18}}
              className="kaus-cardx" style={{borderRadius:12,padding:"0.9rem 1.1rem",
                border:`1.5px solid ${col}`,background:dark?`${col}12`:`${col}08`}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"clamp(1.3rem,3vw,1.6rem)",
                fontWeight:800,color:TXT(col, dark),lineHeight:1.4,marginBottom:"0.4rem"}}>{line}</div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
                lineHeight:1.65}}>{why}</div>
            </motion.div>
          ))}
        </div>

      </motion.div>
    )}

    {/* Phase 5: done */}
    {phase>=4&&(
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}>
        <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.9rem",
          background:dark?"rgba(45,90,78,0.12)":"rgba(45,90,78,0.11)",
          border:`2px solid ${pal.sage}`}}>
          <motion.div initial={{scale:0.8,opacity:0}} animate={{scale:1,opacity:1}}
            transition={{type:"spring",stiffness:280}}
            style={{fontFamily:"'Fraunces',serif",fontSize:"2rem",
              color:pal.sageT,fontWeight:700,textAlign:"center",marginBottom:"0.4rem"}}>
            (3, 1) ✓
          </motion.div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
            letterSpacing:"0.14em",textTransform:"uppercase",
            color:pal.warmT,marginBottom:"0.5rem",textAlign:"center"}}>
            {tr("elimination", "eliminazione")}
          </div>
          <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.85}}>
            {tr(<>You added the two equations exactly as they stood, and the y went on its own. That
            is elimination in one line:{" "}
            <strong>get the two y-terms to cancel, then read the answer off.</strong> Here they
            already did.</>,
            <>Hai sommato le due equazioni esattamente come stavano, e la y se n'è andata da sola. Questa
            è l'eliminazione in una riga:{" "}
            <strong>fai cancellare i due termini in y, poi leggi la risposta.</strong> Qui si
            cancellavano già.</>)}
          </div>
        </div>
        <LevelBadge dark={dark} label={tr("Elimination: cancel a letter · solve", "Eliminazione: cancella una lettera · risolvi")}/>
        <Next dark={dark} onClick={next} label={tr("What if nothing cancels? →", "E se non si cancella niente? →")}/>
      </motion.div>
    )}
  </>
}

// A plain integer dial for Slide 3's two multipliers. Two buttons and a
// number: a slider would invite dragging past the match without noticing it,
// and the whole point of that playground is the moment a column lines up.
// Defined at module level rather than inside the slide, because a component
// declared in a render body is a NEW component type on every render, which
// unmounts and remounts the buttons each time a dial moves.
function Bump({ label, value, set, col, colT, dark, min = 1, max = 6 }) {
  return (
    <div style={{display:"flex",alignItems:"center",gap:"0.55rem",minWidth:0,
      padding:"0.5rem 0.6rem",borderRadius:12,
      border:`2px solid ${col}`,background:dark?`${col}12`:`${col}08`}}>
      {/* NO text-transform here. The labels on the special-cases panel are
          a₂, b₂ and c₂, and uppercasing them prints A₂, B₂, C₂, which in a
          chapter that also writes A for the matrix is a different object. */}
      <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:800,
        letterSpacing:"0.06em",color:TXT(colT, dark),
        whiteSpace:"nowrap"}}>{label}</span>
      <div style={{display:"flex",alignItems:"center",gap:"0.3rem",marginLeft:"auto"}}>
        {/* AT THE END OF ITS RANGE A STEPPER BUTTON IS STILL A BUTTON. Both
            arrows were always live, so at value 1 the minus looked exactly
            as pressable as the plus and did nothing at all. The guidelines
            exempt a disabled control from the contrast floor for precisely
            this: it is allowed to look switched off, and it has to. */}
        {[["\u2212",-1],["+",1]].map(([sym,d])=>{
          const spent = d < 0 ? value <= min : value >= max
          return (
          <motion.button key={sym} whileTap={spent?{}:{scale:0.9}}
            onClick={()=>set(v=>Math.min(max,Math.max(min,v+d)))}
            disabled={spent}
            aria-label={tr(`${d>0?"increase":"decrease"} ${label}`, `${d>0?"aumenta":"diminuisci"} ${label}`)}
            style={{width:38,height:38,borderRadius:12,
              cursor:spent?"default":"pointer",
              border:`2px solid ${spent?P(dark).bdr:col}`,
              background:dark?"rgba(255,255,255,0.05)":"#fff",
              color:spent?quietText(dark):TXT(colT, dark),
              fontSize:"1.3rem",fontWeight:800,lineHeight:1,
              fontFamily:"'DM Mono',monospace",order:d<0?0:2}}>{sym}</motion.button>
        )})}
        <span style={{order:1,minWidth:38,textAlign:"center",
          fontFamily:"'Fraunces',serif",fontSize:"1.7rem",fontWeight:800,
          color:TXT(colT, dark),lineHeight:1}}>{num(value)}</span>
      </div>
    </div>
  )
}

// ── S3: Two ways to lose a letter ────────────────────────────────────────────
// WHAT WAS HERE AND WHY IT WENT. The slide ran two "routes" behind two
// buttons: press one, watch three lines of worked algebra appear, press the
// other, watch three more. Then three systems where the reader was asked
// which method they would reach for, before anything on the page had given
// them a basis for reaching for either. Simone, exactly right on both: "gli
// fai solo cliccare una cosa a caso e poi gli mostri tutti i passaggi fatti
// da te", and "è come se gli stessi chiedendo di andare a caso".
//
// A press that only uncovers my working is not the reader doing anything.
// So on this slide the reader's input DECIDES THE MATHEMATICS, twice: they
// choose the two multipliers that make a column cancel, and they choose what
// gets poured into the empty slot. Different choices produce different, real
// consequences on screen, including two that teach more than the right one
// does.
//
// It also finishes elimination. Slide 2 taught the move on a pair whose
// y-column already cancelled, which is a gift and not the general case.
// Scale-match-cancel used to be five grey lines at the foot of that slide,
// which is where Simone found it: "è un concetto davvero importantissimo e
// interessantissimo, ma non credo affatto questo sia il posto adatto". It
// opens this slide instead, with a playground of its own.
//
// The slide used to be four pages that replaced each other, each reached by
// a Continue. That was an answer to a real complaint, "penso di essere in
// una nuova pagina, invece sono solo sotto la pagina precedente", but the
// cure was worse: a button that looks like it turns the page and instead
// rebuilds the one you are on. Combinatorics never does this, and Simone
// asked for Combinatorics. The slide is one page now, and what opens the
// next stretch is finishing the step above it.
function Slide3({next, dark}) {
  const pal = P(dark)
  // ONE PAGE THAT GROWS DOWNWARD, as in Combinatorics. Every step of this
  // slide already ends in something the reader does: matching a column,
  // choosing what to drop into the hole, answering why both routes meet.
  // Each of those now opens the next stretch by itself, so the three
  // Continue buttons that used to swap one body of the slide for another
  // are gone.
  const [phase, setPhase] = useState(0)

  // ── Phase 0 state: the two multipliers ──
  // (1) 2x + 3y = 12   (2) 5x + 2y = 19,  crossing at (3, 2).
  // Chosen so that BOTH columns can be matched inside a 1..6 dial, by
  // different pairs: x matches at (5, 2), y at (2, 3) and again at (4, 6).
  // Two routes to the same answer, and a second y-match that lands on the
  // same statement written twice as large, which is the whole argument for
  // reaching for the smallest match rather than a rule about it.
  const [a, setA] = useState(1)
  const [b, setB] = useState(1)
  const [matched, setMatched] = useState(() => new Set())
  const xMatch = 2*a === 5*b
  const yMatch = 3*a === 2*b
  const hit = xMatch ? "x" : yMatch ? "y" : null
  useEffect(()=>{
    if(!hit) return
    setMatched(s => s.has(hit) ? s : new Set([...s, hit]))
    playSound("discover")
  },[hit])
  const s1 = { x:2*a, y:3*a, r:12*a }
  const s2 = { x:5*b, y:2*b, r:19*b }
  let out = null
  if (hit) {
    const keep = hit === "x" ? "y" : "x"
    let k = s1[keep] - s2[keep], r = s1.r - s2.r
    let order = `(1)×${a} − (2)×${b}`
    if (k < 0) { k = -k; r = -r; order = `(2)×${b} − (1)×${a}` }
    const val = r / k
    out = { keep, k, r, order, val,
      back: keep === "y"
        ? { line:`2x + 3(${val}) = 12`, res:`x = ${(12 - 3*val)/2}` }
        : { line:`2(${val}) + 3y = 12`, res:`y = ${(12 - 2*val)/3}` } }
  }

  // ── Phase 1 state: what goes in the slot ──
  // (1) x + 3y = 10   (2) 4x − y = 1,  crossing at (1, 3).
  //
  // THE PAIR CHANGED. Substitution used to be taught on 2x − y = 1 and
  // 3x + y = 14, where the y-column is a −1 and a +1 and elimination kills
  // it for free. Simone: "non mostrarlo in un sistema in cui poteva essere
  // usato anche eliminazione, altrimenti e stupido." He is right: a method
  // introduced as the answer to a problem that is not there teaches nothing.
  // On this pair nothing cancels as the rows stand, so elimination has to
  // scale a row first, while x in (1) is sitting behind a plain 1 and comes
  // out with nothing divided. The slide now has a reason to exist.
  const [pour, setPour] = useState(null)
  const [poured, setPoured] = useState(() => new Set())
  const POURS = {
    slip: { chip:"10 + 3y", col:pal.warm, colT:pal.warmT,
      line:"4(10 + 3y) − y = 1", then:tr("40 + 11y = 1, so y = −39/11", "40 + 11y = 1, quindi y = −39/11"),
      verdict:tr("legal arithmetic, wrong thing poured", "aritmetica lecita, versato la cosa sbagliata"),
      why:tr(<>Nothing went wrong with the algebra. The trouble is upstream: (1) says x is 10{" "}
        <b style={{color:pal.warmT}}>minus</b> 3y, so 10 + 3y is not a thing x equals, and an
        equal has to be equal for the swap to be allowed. Everything after it is a careful
        answer to a question nobody asked.</>, <>Con l'algebra non è andato storto niente. Il problema sta a monte: la (1) dice che x è 10{" "}
        <b style={{color:pal.warmT}}>meno</b> 3y, quindi 10 + 3y non è una cosa a cui x è uguale, e un
        uguale deve essere uguale perché lo scambio sia permesso. Tutto quello che viene dopo è una risposta
        accurata a una domanda che nessuno ha fatto.</>) },
    right:{ chip:"10 − 3y", col:pal.sage, colT:pal.sageT,
      line:"4(10 − 3y) − y = 1", then:tr("40 − 13y = 1, so 13y = 39", "40 − 13y = 1, quindi 13y = 39"),
      verdict:tr("one letter left", "resta una lettera"),
      why:tr(<>(1) says x and 10 − 3y are <b style={{color:pal.sageT}}>the same number</b>, so
        putting one where the other stood changes nothing about which pairs are allowed. What
        it does change is the count: (2) had two letters in it and now has one.</>, <>La (1) dice che x e 10 − 3y sono <b style={{color:pal.sageT}}>lo stesso numero</b>, quindi
        mettere l'uno dove stava l'altro non cambia niente su quali coppie sono permesse. Quello che
        cambia è il conto: la (2) aveva due lettere e ora ne ha una.</>) },
    self: { chip:"(1 + y)/4", col:pal.sand, colT:pal.sandT,
      line:"4((1 + y)/4) − y = 1", then:"1 = 1",
      verdict:tr("true, and it tells you nothing", "vero, e non ti dice niente"),
      why:tr(<>This one is worth the detour. (1 + y)/4 really is what x equals, but you read that
        off <b>(2)</b>, and then you poured it back into (2). An equation cannot tell you
        anything you did not already give it, so it answers with{" "}
        <b style={{color:pal.sandT}}>1 = 1</b> and no y at all. The new information has to come
        from the <i>other</i> equation, which is why substitution always goes across.</>, <>Questa vale la deviazione. (1 + y)/4 è davvero ciò a cui x è uguale, ma l'hai letto
        dalla <b>(2)</b>, e poi l'hai rimesso nella (2). Un'equazione non può dirti
        niente che non le hai già dato, quindi risponde con{" "}
        <b style={{color:pal.sandT}}>1 = 1</b> e nessuna y. L'informazione nuova deve venire
        dall'<i>altra</i> equazione, ed è per questo che la sostituzione va sempre da una all'altra.</>) },
  }

  // ── Phase 2 ──
  const [metDone, setMetDone] = useState(false)
  // The page opens itself as the reader works: a matched column earns the
  // second route, a correct pour earns the comparison, and the question
  // about why both arrive earns the closing glance.
  const matchedAny = matched.size > 0
  const pouredRight = poured.has("right")
  useEffect(()=>{ if(matchedAny) setPhase(p=>Math.max(p,1)) },[matchedAny])
  useEffect(()=>{ if(pouredRight) setPhase(p=>Math.max(p,2)) },[pouredRight])
  // `metDone` no longer opens phase 3 by itself. Answering a question used
  // to drop a SECOND question onto the page underneath the first one's
  // explanation, with nothing between them.
  const [openEffort, setOpenEffort] = useState(false)
  useEffect(()=>{ if(openEffort) setPhase(p=>Math.max(p,3)) },[openEffort])
  const correctRef = useRef(-1)
  const wrongRef = useRef(-1)
  // ── Phase 3 ──
  const [glanceDone, setGlanceDone] = useState(false)
  const [openGlance, setOpenGlance] = useState(false)
  const gCorrectRef = useRef(-1)
  const gWrongRef = useRef(-1)

  useEffect(()=>{
    if(phase<1) return piPresence("exploring", 9000)
    if(phase<2) return piPresence("exploring", 8000)
    if(phase>=3) return piPresence("reading", 5000)
    return ()=>piSilence()
  },[phase])

  return <>
    <SlideIntro dark={dark} beats={[
      { mood:"exploring", eyebrow:"Coach Pi",
        text:tr("A letter can leave the page in exactly two ways. You have seen one of them work when it was handed to you. Here is what to do when it is not.", "Una lettera può lasciare la pagina esattamente in due modi. Ne hai visto funzionare uno quando ti è stato servito. Ecco cosa fare quando non lo è.") },
    ]}/>
    <motion.div initial={{opacity:0,y:-8}} animate={{opacity:1,y:0}}>
      <SectionTitle dark={dark} accent={pal.sage} eyebrow={tr("Two moves, both yours", "Due mosse, entrambe tue")}>
        {tr(<>Two ways to<br/><span style={{color:pal.sageT}}>lose a letter.</span></>, <>Due modi per<br/><span style={{color:pal.sageT}}>perdere una lettera.</span></>)}
      </SectionTitle>
    </motion.div>
      {/* THE THREAD: opens from what the last slide left behind. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.24rem,4vw,1.34rem)",
        fontWeight:500,color:pal.ink,lineHeight:1.6,
        marginTop:"0.75rem",marginBottom:"1rem",
        padding:"0.85rem 1rem",borderRadius:14,
        borderLeft:`5px solid ${pal.sand}`,
        background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>
        {tr(<>The last pair was a gift: one line carried +y and the other carried −y, so adding them
        killed the y without you doing anything. Here is a pair that gives you nothing. The
        coefficients are not fixed, though. They are yours.</>,
        <>L'ultima coppia era un regalo: una riga portava +y e l'altra −y, quindi sommarle
        ha ucciso la y senza che tu facessi niente. Ecco una coppia che non ti dà niente. Però
        i coefficienti non sono fissi. Sono tuoi.</>)}
      </div>

    {/* ───────────────────────── PHASE 0: scale to match ───────────────────── */}
    {(
      <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}>
        {/* THE OPENING USED TO BEGIN "when you added the two equations",
            which is an addition the reader is told about and never shown:
            the pair that cancels is left on an unanswered question, and the
            sum itself is never printed. Stated as a property of that kind of
            pair, the sentence is true however little has been tapped, and
            the gift it is contrasting with still lands. */}
        {/* THE SAME SENTENCE, TWICE, FOUR LINES APART. The slide's own
            opening already says the last pair was a gift because one line
            carried +y and the other −y, and that here is a pair that gives
            you nothing. This said it again in almost the same words. */}

        <SystemCard dark={dark} eq1="2x + 3y = 12" eq2="5x + 2y = 19"/>

        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.8,marginBottom:"0.9rem"}}>
          {tr(<>3 and 2 do not cancel. 2 and 5 do not cancel. But you are allowed to multiply a whole
          equation by any number you like and it still says the same thing, because scaling both
          sides of a true statement keeps it true and <b style={{color:pal.sageT}}>every pair that
          satisfied it still does</b>. So the coefficients are not fixed. They are yours to set.</>,
          <>3 e 2 non si annullano. 2 e 5 non si annullano. Ma puoi moltiplicare un'intera
          equazione per qualunque numero ti piaccia e dice ancora la stessa cosa, perché scalare entrambi
          i membri di un'affermazione vera la lascia vera e <b style={{color:pal.sageT}}>ogni coppia che
          la soddisfaceva la soddisfa ancora</b>. Quindi i coefficienti non sono fissi. Sono tuoi da scegliere.</>)}
        </div>

        {/* THE PLAYGROUND. No target, no score, no "get the y to cancel in
            three moves". Two dials, and what they do to the page. There are
            two different columns the reader can close and three different
            ways to close them, and all of them are right. */}
        <div style={{borderRadius:16,padding:"1rem 1.05rem",marginBottom:"0.9rem",
          border:`2px solid ${pal.sand}`,background:dark?`${pal.sand}10`:`${pal.sand}07`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
            letterSpacing:"0.1em",textTransform:"uppercase",color:pal.sandT,marginBottom:"0.3rem"}}>
            {tr("Your dials", "Le tue manopole")}
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:700,
            color:pal.ink,lineHeight:1.4,marginBottom:"0.75rem"}}>
            {tr(<>Scale the two equations until one column holds the{" "}
            <span style={{color:pal.sandT}}>same number twice.</span></>,
            <>Scala le due equazioni finché una colonna contiene{" "}
            <span style={{color:pal.sandT}}>lo stesso numero due volte.</span></>)}
          </div>

          <div style={{display:"grid",gap:"0.55rem",marginBottom:"0.85rem",
            gridTemplateColumns:"repeat(auto-fit,minmax(min(230px, 100%), 1fr))"}}>
            <Bump dark={dark} label="(1) ×" value={a} set={setA} col={pal.warm} colT={pal.warmT}/>
            <Bump dark={dark} label="(2) ×" value={b} set={setB} col={pal.sage} colT={pal.sageT}/>
          </div>

          {/* The two scaled equations, with each column's pair of numbers
              carrying its own tint so a match is something you SEE before
              you are told about it. */}
          {[{eq:s1,col:pal.warm,colT:pal.warmT,n:"1",m:a},
            {eq:s2,col:pal.sage,colT:pal.sageT,n:"2",m:b}].map(({eq,col,colT,n,m})=>(
            <div key={n} style={{display:"flex",alignItems:"center",gap:"0.6rem",flexWrap:"wrap",
              padding:"0.6rem 0.75rem",borderRadius:12,marginBottom:"0.45rem",minWidth:0,
              border:`1.5px solid ${col}66`,
              background:dark?"rgba(255,255,255,0.03)":"rgba(255,255,255,0.68)"}}>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
                color:TXT(colT, dark),whiteSpace:"nowrap"}}>({n})×{m}</span>
              <span style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.3rem,4.6vw,1.65rem)",
                fontWeight:800,color:pal.ink,lineHeight:1.3,overflowWrap:"anywhere",minWidth:0}}>
                <span style={{color:xMatch?TXT(pal.sandT,dark):pal.ink,
                  background:xMatch?(dark?`${pal.sand}2a`:`${pal.sand}22`):"transparent",
                  borderRadius:6,padding:xMatch?"0 0.2rem":0}}>{eq.x}x</span>
                {" + "}
                <span style={{color:yMatch?TXT(pal.sandT,dark):pal.ink,
                  background:yMatch?(dark?`${pal.sand}2a`:`${pal.sand}22`):"transparent",
                  borderRadius:6,padding:yMatch?"0 0.2rem":0}}>{eq.y}y</span>
                {" = "}{eq.r}
              </span>
            </div>
          ))}

          {/* Two live verdicts, one per column, so a reader who is one bump
              away can see which way to go. */}
          <div style={{display:"grid",gap:"0.5rem",marginTop:"0.6rem",
            gridTemplateColumns:"repeat(auto-fit,minmax(min(165px, 100%), 1fr))"}}>
            {[{k:"x",on:xMatch,one:s1.x,two:s2.x},{k:"y",on:yMatch,one:s1.y,two:s2.y}].map(({k,on,one,two})=>(
              <div key={k} style={{minWidth:0,borderRadius:12,padding:"0.6rem 0.7rem",
                border:`2px solid ${on?pal.sand:pal.bdr}`,
                background:on?(dark?`${pal.sand}1e`:`${pal.sand}14`):"transparent"}}>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
                  letterSpacing:"0.08em",textTransform:"uppercase",
                  color:on?TXT(pal.sandT,dark):pal.ink2,marginBottom:"0.15rem"}}>
                  {tr(`${k}-column`, `colonna ${k}`)}
                </div>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:800,
                  color:on?TXT(pal.sandT,dark):pal.ink,lineHeight:1.3}}>
                  {one} {tr("and", "e")} {two} {on ? tr("· matched", "· uguali") : ""}
                </div>
              </div>
            ))}
          </div>

          <AnimatePresence mode="wait">
            {out && (
              <motion.div key={`${a}-${b}`} initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}
                exit={{opacity:0}}
                style={{marginTop:"0.75rem",borderRadius:12,padding:"0.85rem 0.95rem",
                  border:`2px solid ${pal.sage}`,background:dark?`${pal.sage}16`:`${pal.sage}0b`}}>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
                  letterSpacing:"0.07em",color:TXT(pal.sageT, dark),marginBottom:"0.3rem"}}>
                  {out.order}
                </div>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.75rem,7vw,2.2rem)",
                  fontWeight:800,color:TXT(pal.sageT, dark),lineHeight:1.2,
                  letterSpacing:"-0.015em"}}>
                  {out.k}{out.keep} = {num(out.r)}
                  <span style={{color:pal.ink}}>{"  →  "}{out.keep} = {num(out.val)}</span>
                </div>
                <div style={{marginTop:"0.45rem",fontSize:"1.2rem",color:pal.ink,lineHeight:1.65}}>
                  {tr(<>The {hit}-column came to nothing, and what is left has one letter in it. Put it
                  back into (1): <b style={{color:pal.sageT}}>{out.back.line}</b>, so{" "}
                  <b style={{color:pal.sageT}}>{out.back.res}</b>.</>,
                  <>La colonna {hit} si è annullata, e quello che resta ha una sola lettera. Rimettila
                  nella (1): <b style={{color:pal.sageT}}>{out.back.line}</b>, quindi{" "}
                  <b style={{color:pal.sageT}}>{out.back.res}</b>.</>)}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {matched.size>0 && (
          <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}>
            <div className="kaus-cardx" style={{borderRadius:16,padding:"1rem 1.1rem",marginBottom:"0.9rem",
              border:`2px solid ${pal.sage}`,background:dark?`${pal.sage}12`:`${pal.sage}08`}}>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:700,
                color:pal.ink,lineHeight:1.4,marginBottom:"0.55rem"}}>
                {tr(<>Nothing about that pair was special. <span style={{color:pal.sageT}}>Any</span>{" "}
                pair of equations can be made to cancel.</>,
                <>Quella coppia non aveva niente di speciale. <span style={{color:pal.sageT}}>Qualunque</span>{" "}
                coppia di equazioni si può far annullare.</>)}
              </div>
              {/* ONE SENTENCE, NOT A PARAGRAPH. The rule is "swap the two
                  numbers in a column and use each as the other's
                  multiplier"; it had five lines of prose arriving at that,
                  and a sixth explaining that bigger multipliers are not
                  wrong. Simone: "stai sprecando tantissime parole per dire
                  un concetto breve e semplice." */}
              <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75}}>
                {tr(<>Pick a column and <b style={{color:pal.sageT}}>swap its two numbers</b>: multiply
                each equation by the other one’s. Both entries become the same product, so
                subtracting kills the column. There are no multipliers to find, they are already
                on the page.</>,
                <>Scegli una colonna e <b style={{color:pal.sageT}}>scambia i suoi due numeri</b>: moltiplica
                ogni equazione per quello dell'altra. Entrambe le voci diventano lo stesso prodotto, quindi
                sottrarre uccide la colonna. Non ci sono moltiplicatori da trovare, sono già
                sulla pagina.</>)}
              </div>
              {/* The line for the un-closed case, "the other column lands on
                  the same crossing, bigger multipliers are not wrong, only
                  more to write", is gone: Simone had it removed. It answered
                  a question nobody had asked yet. */}
              {matched.size>1 && (
                <div style={{marginTop:"0.5rem",fontSize:"1.2rem",color:pal.ink,lineHeight:1.7}}>
                  {tr("Both columns closed, and both gave the same crossing. That is a free check.", "Entrambe le colonne chiuse, ed entrambe hanno dato lo stesso incrocio. È un controllo gratis.")}
                </div>
              )}
            </div>
          </motion.div>
        )}
      </motion.div>
    )}

    {/* ───────────────────── PHASE 1: the other way out ────────────────────── */}
    {phase>=1&&(
      <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}>
        {/* WHY THE SECOND METHOD EXISTS, SAID BEFORE IT IS SHOWN. This used
            to introduce substitution as "the other way a letter can leave
            the page", which is a fact about naming rather than a reason to
            learn it, and then demonstrated it on a pair elimination handles
            for free. Simone: "devi dire che pero non sempre si puo usare
            eliminazione, e allora entra in gioco sostituzione, il metodo
            sicuro che non ti tradira mai, ma che a volte ti potrebbe costare
            qualche passaggio in piu." */}
        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.8,marginBottom:"0.6rem"}}>
          {tr(<>Cancelling a letter against itself is called <b style={{color:pal.warmT}}>elimination</b>,
          and it only works when the two numbers in a column cooperate. Look at the pair below:
          the x column is a 1 and a 4, the y column is a 3 and a −1, and adding or subtracting
          the rows as they stand cancels nothing. You can force it, by scaling a row first, and
          that is lines you have to write and signs you can drop.</>,
          <>Annullare una lettera contro se stessa si chiama <b style={{color:pal.warmT}}>eliminazione</b>,
          e funziona solo quando i due numeri di una colonna collaborano. Guarda la coppia qui sotto:
          la colonna x è un 1 e un 4, la colonna y è un 3 e un −1, e sommare o sottrarre
          le righe così come stanno non annulla niente. Puoi forzarlo, scalando prima una riga, e
          sono righe che devi scrivere e segni che puoi perdere per strada.</>)}
        </div>
        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.8,marginBottom:"0.5rem"}}>
          {tr(<><b style={{color:pal.sageT}}>Substitution</b> asks the coefficients for nothing. Take
          one letter, write down what it equals, and put that into the other equation. It works
          on every system there is, every time, and the only price is that it sometimes costs a
          step or two more. It is the move that never lets you down.</>,
          <>La <b style={{color:pal.sageT}}>sostituzione</b> non chiede niente ai coefficienti. Prendi
          una lettera, scrivi a che cosa è uguale, e mettilo nell'altra equazione. Funziona
          su ogni sistema che esista, ogni volta, e l'unico prezzo è che a volte costa un
          passaggio o due in più. È la mossa che non ti tradisce mai.</>)}
        </div>

        {/* THE SYSTEM IN COLUMNS FIRST. It used to be printed with (1) as
            "y = 2x − 1" and (2) as "3x + y = 14", two equations written in
            two different shapes, so the x's did not sit above the x's and
            there was nothing to see. Simone: "devi scrivere la 1 come
            2x − y = 1, così che all'utente sia più facile vedere come
            usare l'eliminazione". Written in columns the elimination route
            is visible at a glance, and the rearrangement underneath is
            what makes the substitution route visible at a glance. The
            slide compares the two, so it has to show both. */}
        <SystemCard dark={dark} eq1="x + 3y = 10" eq2="4x − y = 1"
          note={tr(<>Nothing cancels here. To eliminate y you would have to multiply (2) by{" "}
            <b style={{color:pal.warmT}}>3</b> first; to eliminate x, multiply (1) by{" "}
            <b style={{color:pal.warmT}}>4</b>. Either way the work starts before the method
            does.</>, <>Qui non si annulla niente. Per eliminare y dovresti prima moltiplicare la (2) per{" "}
            <b style={{color:pal.warmT}}>3</b>; per eliminare x, moltiplicare la (1) per{" "}
            <b style={{color:pal.warmT}}>4</b>. In entrambi i casi il lavoro comincia prima del
            metodo.</>)}/>

        {/* And the same equation (1), with y moved across. */}
        <div style={{borderRadius:12,padding:"0.85rem 1rem",marginBottom:"0.95rem",
          borderLeft:`5px solid ${pal.sage}`,
          background:dark?`${pal.sage}14`:`${pal.sage}0a`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
            letterSpacing:"0.1em",textTransform:"uppercase",color:pal.sageT,
            marginBottom:"0.4rem"}}>{tr("but look at (1) again", "ma guarda di nuovo la (1)")}</div>
          <div style={{display:"flex",alignItems:"center",gap:"0.7rem",flexWrap:"wrap",
            marginBottom:"0.45rem"}}>
            <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:700,
              color:pal.ink2}}>x + 3y = 10</span>
            <span aria-hidden="true" style={{fontFamily:"'DM Mono',monospace",
              fontSize:"1.03rem",color:pal.ink2}}>→</span>
            <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",fontWeight:800,
              color:TXT(pal.sageT, dark)}}>x = 10 − 3y</span>
          </div>
          <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75}}>
            {tr(<>One move across and (1) stops being a condition to satisfy. It is already an answer:
            whatever y turns out to be, <b style={{color:pal.sageT}}>that is what x is</b>. And
            nothing had to be divided to get there, because the x was sitting behind a plain 1.</>,
            <>Un passaggio dall'altra parte e la (1) smette di essere una condizione da soddisfare. È già una risposta:
            qualunque cosa risulti essere y, <b style={{color:pal.sageT}}>quello è x</b>. E
            non c'è stato niente da dividere per arrivarci, perché la x stava dietro un semplice 1.</>)}
          </div>
        </div>

        <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.34rem,4.6vw,1.5rem)",
          fontWeight:700,color:pal.ink,lineHeight:1.42,marginBottom:"0.75rem"}}>
          {tr(<>So take the x out of (2) and put something in the hole. Only one of the three leaves
          you better off than you started.</>,
          <>Quindi togli la x dalla (2) e metti qualcosa nel buco. Solo una delle tre ti lascia
          messo meglio di come hai cominciato.</>)}
        </div>

        {/* THE SLOT. The reader's tap is the mathematics: each of the three
            produces a genuinely different line, and the two "wrong" ones are
            the two real misconceptions about substitution, met head on
            rather than warned about. */}
        <div style={{borderRadius:16,padding:"1rem 1.05rem",marginBottom:"0.9rem",
          border:`2px solid ${pal.warm}`,background:dark?`${pal.warm}10`:`${pal.warm}07`}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.5rem,6vw,2rem)",
            fontWeight:800,color:pal.ink,lineHeight:1.35,marginBottom:"0.8rem",
            overflowWrap:"anywhere"}}>
            4(
            <span style={{display:"inline-block",minWidth:"5.2rem",textAlign:"center",
              borderRadius:12,padding:"0 0.45rem",
              border:`2.5px dashed ${pour?POURS[pour].col:pal.warm}`,
              color:pour?TXT(POURS[pour].colT, dark):pal.ink2,
              background:pour?(dark?`${POURS[pour].col}1e`:`${POURS[pour].col}14`):"transparent"}}>
              {pour ? POURS[pour].chip : "?"}
            </span>
            {") − y = 1"}
          </div>

          <div style={{display:"grid",gap:"0.55rem",
            gridTemplateColumns:"repeat(auto-fit,minmax(min(140px, 100%), 1fr))"}}>
            {/* THE WORKING MOVE FIRST. These were ordered slip, right,
                self, so a reader tapping along the row met a sign error
                before they had once seen the method do its job, and read
                two paragraphs about what goes wrong before anything had
                gone right. Simone: "presenta la prima con un ordine più
                lineare, senno rischi di confondere l'utente". Left to
                right is now: it works, and here are the two ways it is
                usually got wrong. Nothing is labelled, so the choice is
                still a real one. */}
            {["right","slip","self"].map(k=>{
              const o = POURS[k]
              const on = pour===k
              return (
                <motion.button key={k} whileHover={{y:-2}} whileTap={{scale:0.96}}
                  onClick={()=>{ setPour(k); setPoured(s=>new Set([...s,k]))
                    playSound(k==="right"?"discover":"tick") }}
                  aria-pressed={on}
                  style={{minWidth:0,padding:"0.8rem 0.6rem",borderRadius:12,cursor:"pointer",
                    fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:800,
                    border:`${on?2.5:2}px solid ${o.col}`,color:TXT(o.colT, dark),
                    background:on?(dark?`${o.col}22`:`${o.col}12`)
                               :(dark?"rgba(255,255,255,0.04)":"#fff"),
                    overflowWrap:"anywhere"}}>
                  {o.chip}
                </motion.button>
              )
            })}
          </div>

          {/* All three verdicts ACCUMULATE. This was an AnimatePresence
              keyed on the live choice, so trying the second substitution
              deleted the first one's argument, and the line below ("The
              other two are still there") then read as an invitation to go
              back and lose this one instead. */}
          {["right","slip","self"].filter(k=>poured.has(k)&&POURS[k]).map(k=>(
              <motion.div key={k} initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}
                style={{marginTop:"0.8rem",borderRadius:12,padding:"0.85rem 0.95rem",
                  border:`2px solid ${POURS[k].col}`,
                  opacity:pour===k?1:0.92,
                  background:dark?`${POURS[k].col}14`:`${POURS[k].col}0a`}}>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
                  letterSpacing:"0.1em",textTransform:"uppercase",
                  color:TXT(POURS[k].colT, dark),marginBottom:"0.35rem"}}>
                  {POURS[k].verdict}
                </div>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.4rem,5vw,1.7rem)",
                  fontWeight:800,color:pal.ink,lineHeight:1.35,overflowWrap:"anywhere"}}>
                  {POURS[k].line}
                </div>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.3rem,4.4vw,1.55rem)",
                  fontWeight:800,color:TXT(POURS[k].colT, dark),lineHeight:1.35,
                  marginTop:"0.2rem",overflowWrap:"anywhere"}}>
                  → {POURS[k].then}
                </div>
                <div style={{marginTop:"0.5rem",fontSize:"1.2rem",color:pal.ink,lineHeight:1.72}}>
                  {POURS[k].why}
                </div>
              </motion.div>
          ))}
        </div>

        {poured.has("right") && (
          <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}>
            {poured.size<3 && (
              <div style={{fontSize:"1.2rem",color:pal.ink2,lineHeight:1.7,marginBottom:"0.7rem"}}>
                {tr("The other two are still there if you want to see what they do.", "Le altre due sono ancora lì se vuoi vedere che cosa fanno.")}
              </div>
            )}
          </motion.div>
        )}
      </motion.div>
    )}

    {/* ───────────────────── PHASE 2: the same finish line ─────────────────── */}
    {phase>=2&&(
      <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}>
        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.8,marginBottom:"0.75rem"}}>
          {tr(<>You have now done both of the two things anyone ever does to a system, and they have
          names. Here they are, side by side, on the same pair of equations.</>,
          <>Adesso hai fatto entrambe le due cose che chiunque fa a un sistema, e hanno
          un nome. Eccole, una accanto all'altra, sulla stessa coppia di equazioni.</>)}
        </div>

        {/* THE TWO METHODS, NAMED. They were compared for a page and a half
            under the nicknames this chapter gave them, pouring and mixing,
            and the words every other book and every exam paper uses turned
            up once, in passing, near the end. Simone: "i due modi sono
            eliminazione e sostituzione e non sono stati insegnati né
            presentati bene". So the real names lead, each with the one
            sentence that says what the move IS, before anything is
            compared. The nicknames stay as a handle, in small type, because
            they are what the slides above called them. */}
        <div style={{display:"grid",gap:"0.6rem",marginBottom:"0.9rem",
          gridTemplateColumns:"repeat(auto-fit,minmax(min(235px, 100%), 1fr))"}}>
          {[
            { name:tr("Substitution", "Sostituzione"), nick:tr("pouring", "versare"), icon:"🎯", col:pal.sage, colT:pal.sageT,
              what:tr(<>Get one letter alone in one equation, then <b style={{color:pal.sageT}}>put
                what it equals into the other</b>. The second equation loses that letter because
                there is nothing of it left to lose.</>, <>Isola una lettera in un'equazione, poi <b style={{color:pal.sageT}}>metti
                ciò a cui è uguale nell'altra</b>. La seconda equazione perde quella lettera perché
                non ne resta niente da perdere.</>) },
            { name:tr("Elimination", "Eliminazione"), nick:tr("mixing", "mescolare"), icon:"⚡", col:pal.warm, colT:pal.warmT,
              what:tr(<>Scale one or both equations until a column matches, then{" "}
                <b style={{color:pal.warmT}}>add or subtract the two rows</b>. That letter
                cancels against itself and never has to be isolated at all.</>, <>Scala una o entrambe le equazioni finché una colonna coincide, poi{" "}
                <b style={{color:pal.warmT}}>somma o sottrai le due righe</b>. Quella lettera
                si annulla contro se stessa e non va mai isolata.</>) },
          ].map(({name,nick,icon,col,colT,what})=>(
            <div key={name} style={{minWidth:0,borderRadius:16,padding:"0.9rem 0.95rem",
              border:`2px solid ${col}`,background:dark?`${col}12`:`${col}08`}}>
              <div style={{display:"flex",alignItems:"baseline",gap:"0.45rem",flexWrap:"wrap",
                marginBottom:"0.4rem"}}>
                <span aria-hidden="true" style={{fontSize:"1.3rem",lineHeight:1}}>{icon}</span>
                <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:800,
                  color:TXT(colT, dark),lineHeight:1.2}}>{name}</span>
                <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,
                  color:pal.ink2}}>{tr(`also called ${nick}`, `detta anche ${nick}`)}</span>
              </div>
              <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.7}}>{what}</div>
            </div>
          ))}
        </div>

        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.8,marginBottom:"0.75rem"}}>
          {tr(<>You ran substitution a moment ago and landed on{" "}
          <b style={{color:pal.sageT}}>13y = 39</b>. Here is elimination on the very same pair,
          which has to do one thing first.</>,
          <>Hai fatto la sostituzione un attimo fa e sei arrivato a{" "}
          <b style={{color:pal.sageT}}>13y = 39</b>. Ecco l'eliminazione sulla stessa identica coppia,
          che deve fare prima una cosa.</>)}
        </div>

        <div style={{display:"grid",gap:"0.6rem",marginBottom:"0.9rem",
          gridTemplateColumns:"repeat(auto-fit,minmax(min(235px, 100%), 1fr))"}}>
          {[
            { tag:tr("substitution", "sostituzione"), col:pal.sage, colT:pal.sageT, icon:"🎯", yours:true,
              lines:["4(10 − 3y) − y = 1","40 − 13y = 1","13y = 39"],
              foot:tr("Three lines, and nothing had to be rewritten first: x in (1) was already a step away from standing alone.", "Tre righe, e non c'era niente da riscrivere prima: la x nella (1) era già a un passo dallo stare da sola.") },
            { tag:tr("elimination", "eliminazione"), col:pal.warm, colT:pal.warmT, icon:"⚡", yours:false,
              lines:["(2) × 3: 12x − 3y = 3",tr("(1) + that: 13x = 13", "(1) + questa: 13x = 13"),"x = 1"],
              foot:tr("Four lines, because nothing cancelled on its own. The scaling in the first line is the price of making a column cooperate, and it is where a dropped sign usually happens.", "Quattro righe, perché niente si annullava da solo. Lo scalare nella prima riga è il prezzo per far collaborare una colonna, ed è lì che di solito si perde un segno.") },
          ].map(({tag,col,colT,icon,yours,lines,foot})=>(
            <div key={tag} style={{minWidth:0,borderRadius:16,padding:"0.9rem 0.95rem",
              border:`2px solid ${col}`,background:dark?`${col}12`:`${col}08`}}>
              <div style={{display:"flex",alignItems:"center",gap:"0.45rem",flexWrap:"wrap",
                marginBottom:"0.55rem"}}>
                <span style={{fontSize:"1.3rem",lineHeight:1}}>{icon}</span>
                <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
                  letterSpacing:"0.1em",textTransform:"uppercase",color:TXT(colT, dark)}}>{tag}</span>
                {yours && <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
                  fontWeight:800,letterSpacing:"0.06em",textTransform:"uppercase",
                  color:TXT(colT, dark),border:`1.5px solid ${col}`,borderRadius:999,
                  padding:"0.05rem 0.5rem"}}>{tr("what you did", "quello che hai fatto")}</span>}
              </div>
              {lines.map((l,i)=>(
                <div key={i} style={{fontFamily:"'Fraunces',serif",
                  fontSize:i===lines.length-1?"1.6rem":"1.3rem",
                  fontWeight:i===lines.length-1?800:700,
                  color:i===lines.length-1?TXT(colT, dark):pal.ink,
                  lineHeight:1.4,overflowWrap:"anywhere"}}>{l}</div>
              ))}
              <div style={{marginTop:"0.5rem",fontSize:"1.2rem",color:pal.ink2,lineHeight:1.6}}>
                {foot}
              </div>
            </div>
          ))}
        </div>

        <motion.div initial={{scale:0.9,opacity:0}} animate={{scale:1,opacity:1}}
          transition={{type:"spring",stiffness:260}}
          className="kaus-cardx" style={{borderRadius:16,padding:"1.05rem 1.15rem",marginBottom:"0.9rem",
            border:`2px solid ${pal.sand}`,background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.9rem,8vw,2.5rem)",
            fontWeight:800,color:pal.sandT,textAlign:"center",lineHeight:1.2,
            letterSpacing:"-0.02em"}}>
            {tr("The same crossing, both times", "Lo stesso incrocio, tutte e due le volte")}
          </div>
          <div style={{marginTop:"0.6rem",fontSize:"1.3rem",color:pal.ink,lineHeight:1.8}}>
            {tr(<>Substitution gave y = 3 and elimination gave x = 1, which is the same point
            (1, 3) read from two ends. One replaced a letter by something it already equalled,
            the other mixed two equations that were both already true, and{" "}
            <b style={{color:pal.sandT}}>neither of those can move the crossing</b>. What
            differed was the price.</>,
            <>La sostituzione ha dato y = 3 e l'eliminazione ha dato x = 1, che è lo stesso punto
            (1, 3) letto dai due capi. Una ha sostituito una lettera con qualcosa a cui era già uguale,
            l'altra ha mescolato due equazioni che erano già entrambe vere, e{" "}
            <b style={{color:pal.sandT}}>nessuna delle due può spostare l'incrocio</b>. Quello che
            cambiava era il prezzo.</>)}
          </div>
        </motion.div>

          {/* THE QUESTION HERE USED TO BE "WHAT MAKES THAT UNAVOIDABLE
              RATHER THAN LUCKY?" Simone: "non solo non e chiara ma non e
              manco istruttiva o interessante, e solo buttata li a caso,
              piuttosto chiedi qualcosa sui metodi, se utilizzeresti uno
              piuttosto che l'altro." He is right: the card directly above
              had just said neither move can shift the crossing, so the
              question asked the reader to repeat a sentence they had read
              four lines earlier.
              The thing worth asking at this exact moment is the thing the
              reader is about to need, which is how to CHOOSE. Both routes
              are safe, so the choice is about cost, and the cost depends on
              the pair in front of you. This pair is the cheap case for both
              moves, and noticing why is what makes the next pair, where one
              of them stops being cheap, mean anything. */}
          <MCQCard dark={dark} topic={tr("Choosing a method", "Scegliere un metodo")} flavour="predict" accent={pal.sand}
            pool="method" correctMsgRef={correctRef} wrongMsgRef={wrongRef}
            prompt={tr(<>Look back at what each one made you write on <i>this</i> pair.
              Which would you reach for again here?</>, <>Riguarda che cosa ti ha fatto scrivere ciascuna su <i>questa</i> coppia.
              Quale useresti di nuovo qui?</>)}
            options={[
              tr("Substitution, because x sat behind a plain 1, while elimination had to scale a row before anything cancelled", "La sostituzione, perché la x stava dietro un semplice 1, mentre l'eliminazione ha dovuto scalare una riga prima che qualcosa si annullasse"),
              tr("Elimination, because lining the two rows up and cancelling a column is always the shorter route", "L'eliminazione, perché allineare le due righe e annullare una colonna è sempre la strada più corta"),
              tr("Either one, because both end on the same crossing and so both cost you the same amount of writing", "Una qualsiasi, perché entrambe finiscono sullo stesso incrocio e quindi ti costano la stessa quantità di scrittura"),
              tr("Whichever you learned first, because the choice is a habit and never changes how much there is to write", "Quella che hai imparato per prima, perché la scelta è un'abitudine e non cambia mai quanto c'è da scrivere"),
            ]} correct={0}
            hint={tr("Count the lines each route actually took here, and ask what made each of them cheap. Then ask whether those two things would still be true if the numbers in front of the letters were different.", "Conta le righe che ogni strada ha preso davvero qui, e chiediti che cosa le ha rese economiche. Poi chiediti se quelle due cose sarebbero ancora vere se i numeri davanti alle lettere fossero diversi.")}
            wrongNotes={[
              null,
              tr("Not here. Elimination is short when a column cancels for free, and on this pair nothing does, so it had to scale a row first. Change the numbers and it is elimination that comes out shorter.", "Non qui. L'eliminazione è breve quando una colonna si annulla gratis, e su questa coppia non succede, quindi ha dovuto prima scalare una riga. Cambia i numeri ed è l'eliminazione a venire più corta."),
              tr("They did not. Substitution cost three lines and elimination cost four, and the gap comes entirely from the numbers sitting in front of the letters.", "Non è così. La sostituzione è costata tre righe e l'eliminazione quattro, e la differenza viene tutta dai numeri che stanno davanti alle lettere."),
              tr("It makes no difference to whether you are right. It makes a large difference to how much you write, and on some pairs one of the two routes is far cheaper than the other.", "Non fa differenza sul fatto che tu abbia ragione. Fa una grande differenza su quanto scrivi, e su certe coppie una delle due strade costa molto meno dell'altra."),
            ]}
            explanation={<>
              <ExSteps dark={dark} accent={pal.sand} steps={[
                tr(<>This pair hands substitution a free gift: x in (1) is behind a <strong>plain 1</strong>, so x = 10 − 3y costs one move and no division.</>, <>Questa coppia fa alla sostituzione un regalo gratis: la x nella (1) sta dietro un <strong>semplice 1</strong>, quindi x = 10 − 3y costa una mossa e nessuna divisione.</>),
                tr(<>It hands elimination nothing: no column cancels, so a row has to be scaled before the method can start. Reverse those two facts and the better choice reverses with them.</>, <>All'eliminazione non dà niente: nessuna colonna si annulla, quindi bisogna scalare una riga prima che il metodo possa cominciare. Rovescia quei due fatti e la scelta migliore si rovescia con loro.</>),
              ]}/>
            </>}
            takeaway={tr(<>Both methods are always allowed, so the choice is never about correctness. It is about which one the numbers in front of the letters make cheap, and substitution is the one that never needs them to cooperate.</>, <>Entrambi i metodi sono sempre permessi, quindi la scelta non riguarda mai la correttezza. Riguarda quale dei due rendono economico i numeri davanti alle lettere, e la sostituzione è quella che non ha mai bisogno che collaborino.</>)}
            onDone={()=>setMetDone(true)}/>
      </motion.div>
    )}

    {/* ───────────────────── PHASE 3: the one glance ───────────────────────── */}
    {metDone && (
      <MoreHere dark={dark} accent={pal.sage} done={phase>=3}
        onClick={()=>{setOpenEffort(true);playSound("tick")}}>
        {tr("So which one do I use?", "Quindi quale uso?")}
      </MoreHere>
    )}

    {phase>=3&&(
      <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}>
        <StageMark dark={dark} accent={pal.sage}>{tr("Which one to use", "Quale usare")}</StageMark>
        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.8,marginBottom:"0.9rem"}}>
          {tr(<>What is left is a question about effort, and it is decided by one thing you can see
          without writing anything down.</>,
          <>Quello che resta è una questione di fatica, e la decide una cosa che puoi vedere
          senza scrivere niente.</>)}
        </div>

          {/* TWO SYSTEMS, NOT FOUR, AND A QUESTION YOU CAN ANSWER BY
              LOOKING. Eight equations in a four-up grid, with an ask that
              ran to two clauses, is a reading comprehension test wearing a
              maths question's clothes. One comparison, written large, and
              the thing being compared is the only thing that decides it:
              the number in front of a letter. */}
          <MCQCard dark={dark} topic={tr("Read before you write", "Leggi prima di scrivere")} flavour="predict" accent={pal.sage}
            pool="method" correctMsgRef={gCorrectRef} wrongMsgRef={gWrongRef}
            bridge={tr(<>Substitution starts by getting one letter on its own. That means taking the
              other terms across and then <b>dividing the whole equation by the number in front of
              that letter</b>, which is the only division in sight: nothing is ever divided by the
              other equation.</>, <>La sostituzione comincia isolando una lettera. Vuol dire portare gli
              altri termini dall'altra parte e poi <b>dividere tutta l'equazione per il numero davanti a
              quella lettera</b>, che è l'unica divisione in vista: niente viene mai diviso per
              l'altra equazione.</>)}
            coachTip={tr("Nothing here needs solving. Look only at the number sitting in front of each letter, and ask what dividing the line by that number would do to the rest of it.", "Qui non c'è niente da risolvere. Guarda solo il numero davanti a ogni lettera, e chiediti che cosa farebbe al resto della riga dividerla per quel numero.")}
            given={<div style={{display:"grid",gap:"0.6rem",width:"100%",
              gridTemplateColumns:"repeat(auto-fit,minmax(min(185px, 100%), 1fr))"}}>
              {[["Ⓐ", ["x + 3y = 10","4x − y = 1"], pal.warm, pal.warmT],
                ["Ⓑ", ["3x + 5y = 11","2x + 7y = 9"], pal.sage, pal.sageT]].map(([n,eqs,c,ct])=>(
                <div key={n} style={{minWidth:0,textAlign:"left",borderRadius:12,
                  padding:"0.75rem 0.85rem",border:`2px solid ${c}`,
                  background:dark?`${c}14`:`${c}09`}}>
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:800,
                    color:TXT(ct, dark),marginBottom:"0.3rem"}}>{n}</div>
                  {eqs.map(e=>(
                    <div key={e} style={{fontFamily:"'Fraunces',serif",
                      fontSize:"clamp(1.3rem,5vw,1.55rem)",fontWeight:800,color:pal.ink,
                      lineHeight:1.4,overflowWrap:"anywhere"}}>{e}</div>
                  ))}
                </div>
              ))}
            </div>}
            prompt={tr(<>Get x on its own in the first line of each. In which one can you do it{" "}
              <b style={{color:pal.sageT}}>without dividing</b>?</>, <>Isola la x nella prima riga di ciascuno. In quale puoi farlo{" "}
              <b style={{color:pal.sageT}}>senza dividere</b>?</>)}
            options={[
              tr("Ⓐ, because x sits behind a plain 1: take 3y across and x = 10 − 3y, with nothing divided", "Ⓐ, perché la x sta dietro un semplice 1: porta 3y dall'altra parte e x = 10 − 3y, senza dividere niente"),
              tr("Ⓑ, because 3x = 11 − 5y divides down to whole numbers too", "Ⓑ, perché anche 3x = 11 − 5y si divide in numeri interi"),
              tr("Both, since a fraction is just as easy to substitute as a whole number", "Entrambi, perché una frazione si sostituisce facilmente come un numero intero"),
              tr("Neither, because getting a letter on its own always costs a division", "Nessuno dei due, perché isolare una lettera costa sempre una divisione"),
            ]} correct={0}
            hint={tr("Take the other terms across first, in both. Then look at what is still sitting in front of the x, and ask what dividing the whole line by that number does to the two terms on the other side.", "Porta prima dall'altra parte gli altri termini, in entrambi. Poi guarda che cosa sta ancora davanti alla x, e chiediti che cosa fa ai due termini dall'altra parte dividere tutta la riga per quel numero.")}
            wrongNotes={[
              null,
              tr("Take 5y across and Ⓑ gives 3x = 11 − 5y. Now divide by 3: x = (11 − 5y)/3, and 3 goes into neither 11 nor 5. The fraction is real, and it goes into the second equation with you.", "Porta 5y dall'altra parte e Ⓑ dà 3x = 11 − 5y. Ora dividi per 3: x = (11 − 5y)/3, e 3 non sta né in 11 né in 5. La frazione è vera, e entra con te nella seconda equazione."),
              tr("They are not equally easy. Substituting (11 − 5y)/3 means every line afterwards carries a denominator, and every slip in it is a slip you cannot see. 10 − 3y carries nothing.", "Non sono facili allo stesso modo. Sostituire (11 − 5y)/3 vuol dire che ogni riga successiva porta un denominatore, e ogni svista lì dentro è una svista che non vedi. 10 − 3y non porta niente."),
              tr("Not when the number in front is 1. Ⓐ gives x = 10 − 3y with no division at all, which is why substitution is free there.", "Non quando il numero davanti è 1. Ⓐ dà x = 10 − 3y senza nessuna divisione, ed è per questo che lì la sostituzione è gratis."),
            ]}
            explanation={<>
              {/* THE TWO ISOLATIONS, WORKED. The old explanation asserted
                  that Ⓑ "starts with a fraction". A reader who had not seen
                  the line had to take that on trust, and a reader unsure
                  what "dividing" referred to had no way to find out. */}
              <div style={{display:"grid",gap:"0.55rem",marginBottom:"0.8rem",
                gridTemplateColumns:"repeat(auto-fit,minmax(min(195px, 100%), 1fr))"}}>
                {[[pal.sage, pal.sageT, "Ⓐ", "x + 3y = 10", "x = 10 − 3y", tr("nothing divided", "niente diviso")],
                  ["#A32D2D", "#A32D2D", "Ⓑ", "3x + 5y = 11", "x = (11 − 5y)/3", tr("a denominator, for good", "un denominatore, per sempre")]
                ].map(([c,ct,tag,from,to,note])=>(
                  <div key={tag} style={{minWidth:0,borderRadius:12,padding:"0.7rem 0.8rem",
                    border:`2px solid ${c}`,background:dark?`${c}16`:`${c}0b`}}>
                    <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:800,
                      color:TXT(ct, dark)}}>{tag}</div>
                    <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,
                      color:pal.ink2,lineHeight:1.35,overflowWrap:"anywhere"}}>{from}</div>
                    <div aria-hidden="true" style={{fontFamily:"'DM Mono',monospace",
                      fontSize:"1.03rem",color:pal.ink2}}>↓</div>
                    <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.35rem,5.2vw,1.6rem)",
                      fontWeight:800,color:TXT(ct, dark),lineHeight:1.3,
                      overflowWrap:"anywhere"}}>{to}</div>
                    <div style={{fontSize:"1.12rem",color:pal.ink,lineHeight:1.5,
                      marginTop:"0.25rem"}}>{note}</div>
                  </div>
                ))}
              </div>
              <ExSteps dark={dark} accent={pal.sage} steps={[
                tr(<>Both start the same way: take the other term across. Ⓐ gives <strong>x = 10 − 3y</strong> and Ⓑ gives <strong>3x = 11 − 5y</strong>.</>, <>Entrambi cominciano allo stesso modo: porta l'altro termine dall'altra parte. Ⓐ dà <strong>x = 10 − 3y</strong> e Ⓑ dà <strong>3x = 11 − 5y</strong>.</>),
                tr(<>Ⓐ is finished, because the number in front of x was 1 and dividing by 1 changes nothing.</>, <>Ⓐ è finito, perché il numero davanti alla x era 1 e dividere per 1 non cambia niente.</>),
                tr(<>Ⓑ still has a 3 to get rid of, and 3 goes into neither 11 nor 5. From here every line you write carries that denominator. <strong>Elimination never divides at all</strong>, which is why it is the one to reach for on a system like Ⓑ.</>, <>Ⓑ ha ancora un 3 di cui liberarsi, e 3 non sta né in 11 né in 5. Da qui ogni riga che scrivi porta quel denominatore. <strong>L'eliminazione non divide mai</strong>, ed è per questo che è quella da usare su un sistema come Ⓑ.</>),
              ]}/>
            </>}
            takeaway={tr(<>A letter sitting behind a 1 comes out free. Behind anything else it costs a division, and unless that number goes evenly into the rest of the line you carry a denominator to the end.</>, <>Una lettera dietro un 1 esce gratis. Dietro qualunque altra cosa costa una divisione, e a meno che quel numero non stia esattamente nel resto della riga ti porti dietro un denominatore fino alla fine.</>)}
            onDone={()=>setGlanceDone(true)}/>

        {glanceDone && (
          <MoreHere dark={dark} accent={pal.sand} done={openGlance}
            onClick={()=>{setOpenGlance(true);playSound("tick")}}>
            {tr("Put it in one line", "Dillo in una riga")}
          </MoreHere>
        )}

        {glanceDone && openGlance && (
          <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}>
            <div className="kaus-cardx" style={{borderRadius:16,padding:"1.1rem 1.2rem",margin:"0.9rem 0 1rem",
              border:`2px solid ${pal.sand}`,background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
                letterSpacing:"0.1em",textTransform:"uppercase",color:pal.sandT,
                marginBottom:"0.5rem"}}>
                {tr("One look, before you write anything", "Un'occhiata, prima di scrivere qualunque cosa")}
              </div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.45rem,5.6vw,1.8rem)",
                fontWeight:800,color:pal.ink,lineHeight:1.35,letterSpacing:"-0.015em",
                marginBottom:"0.7rem"}}>
                {tr(<>Is a letter already <span style={{color:pal.sandT}}>standing alone</span>, or one
                easy step from it?</>, <>C'è una lettera che sta già <span style={{color:pal.sandT}}>da sola</span>, o a un
                passo facile dallo starci?</>)}
              </div>
              {/* THE ANSWER, AS TWO CARDS AND SIX WORDS EACH. It used to be
                  three paragraphs saying the same thing at length: a reader
                  looking for "so which one do I use" had to mine it out.
                  Simone: "non puoi darli in un paragrafo enorme di sole
                  lettere, sii più schietto, chiaro, semplice da
                  comprendere". */}
              <div style={{display:"grid",gap:"0.55rem",marginTop:"0.2rem",
                gridTemplateColumns:"repeat(auto-fit,minmax(min(190px, 100%), 1fr))"}}>
                {[[pal.sage, pal.sageT, tr("A 1 in front of a letter", "Un 1 davanti a una lettera"), tr("Substitute.", "Sostituisci."), tr("Isolating it costs nothing.", "Isolarla non costa niente.")],
                  ["#A32D2D", "#A32D2D", tr("No 1 anywhere", "Nessun 1 da nessuna parte"), tr("Eliminate.", "Elimina."), tr("Isolating means dividing, and the fraction rides every line after it.", "Isolare vuol dire dividere, e la frazione viaggia su ogni riga successiva.")]
                ].map(([c,ct,when,verb,why])=>(
                  <div key={when} style={{minWidth:0,borderRadius:12,padding:"0.8rem 0.9rem",
                    border:`2px solid ${c}`,background:dark?`${c}16`:`${c}0b`}}>
                    <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
                      letterSpacing:"0.1em",textTransform:"uppercase",color:TXT(ct, dark),
                      marginBottom:"0.3rem"}}>{when}</div>
                    <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.6rem,6vw,2rem)",
                      fontWeight:800,color:pal.ink,lineHeight:1.15,
                      marginBottom:"0.25rem"}}>{verb}</div>
                    <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.6}}>{why}</div>
                  </div>
                ))}
              </div>
              <div style={{marginTop:"0.75rem",fontSize:"1.3rem",color:pal.ink,lineHeight:1.75}}>
                {tr(<>Pick wrong and nothing breaks. You write a few more lines and land in the same
                place.</>,
                <>Scegli male e non si rompe niente. Scrivi qualche riga in più e arrivi nello stesso
                posto.</>)}
              </div>
              {/* "Elimination is also the same move on every row, which is why
                  it survives ten unknowns or a thousand. It has a name there:
                  Gaussian elimination." Removed on Simone's instruction: a
                  name for a thing the reader will not meet in this chapter,
                  on a slide that is about choosing between two methods. */}
            </div>

            {/* A WHOLE CARD ON SUBSTITUTION INTO A CURVE STOOD HERE: y = x²
                against y = x + 2, the quadratic it lands on, the two
                crossings, a drawing of them, and a closing line about
                elimination not coming along for the ride. Simone: "la
                toglierei tutta perche inutile." He is right for this slide:
                it is a second lesson bolted to the end of a first one, on a
                slide whose job is to get the reader to choose between two
                moves on a pair of straight lines. */}

            <LevelBadge dark={dark} label={tr("Two moves, one licence, your call", "Due mosse, un solo permesso, scegli tu")}/>
            <Next dark={dark} onClick={next} label={tr("Strip the letters out →", "Togli via le lettere →")}/>
          </motion.div>
        )}
      </motion.div>
    )}
  </>
}

// ── The grid, drawn once ─────────────────────────────────────────────────────
// Three stretches of Slide 4 show the same matrix, and a figure that is
// rebuilt by hand in three places is a figure that will be three different
// figures by the end of the week. Real brackets, the bar before the constants
// column, and the column captions, in one component with one size dial.
function MatrixGrid({ dark, rows, scale = 1, animate = false }) {
  const pal = P(dark)
  const h = 76 * scale
  return (
    <div>
      <div style={{display:"flex",alignItems:"stretch",justifyContent:"center",gap:"0.35rem"}}>
        <svg width={11*scale} height={h} viewBox="0 0 11 76" aria-hidden="true"
          style={{flexShrink:0,alignSelf:"stretch",height:"auto"}} preserveAspectRatio="none">
          <path d="M9 2 L3 2 L3 74 L9 74" fill="none" stroke={pal.sage}
            strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"/>
        </svg>
        <div>
          {rows.map((row,ri)=>(
            <div key={ri} style={{display:"flex",gap:`${0.5*scale}rem`,justifyContent:"center",
              marginBottom:ri===0?`${0.4*scale}rem`:0}}>
              {row.map((v,ci)=>(
                <motion.span key={`${ri}-${ci}-${v}`}
                  initial={animate?{opacity:0,y:-8,scale:1.35}:false}
                  animate={{opacity:1,y:0,scale:1}}
                  transition={{delay:animate?ri*0.1+ci*0.07:0,type:"spring",stiffness:400,damping:18}}
                  style={{fontFamily:"'Fraunces',serif",fontSize:`${1.55*scale}rem`,
                    fontWeight:800,minWidth:`${1.9*scale}rem`,textAlign:"center",
                    color:TXT(ci===2?pal.sandT:pal.sageT, dark),
                    borderRight:ci===1?`1.5px solid ${pal.sand}`:undefined,
                    paddingRight:ci===1?`${0.4*scale}rem`:0}}>
                  {num(v)}
                </motion.span>
              ))}
            </div>
          ))}
        </div>
        <svg width={11*scale} height={h} viewBox="0 0 11 76" aria-hidden="true"
          style={{flexShrink:0,alignSelf:"stretch",height:"auto"}} preserveAspectRatio="none">
          <path d="M2 2 L8 2 L8 74 L2 74" fill="none" stroke={pal.sage}
            strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"/>
        </svg>
      </div>
      <div style={{display:"flex",gap:`${0.5*scale}rem`,justifyContent:"center",
        fontFamily:"'DM Mono',monospace",fontSize:`${1.05*scale}rem`,fontWeight:800,
        color:pal.ink2,marginTop:"0.3rem"}}>
        <span style={{minWidth:`${1.9*scale}rem`,textAlign:"center",color:TXT(pal.sageT,dark)}}>x</span>
        <span style={{minWidth:`${1.9*scale}rem`,textAlign:"center",
          paddingRight:`${0.4*scale}rem`,color:TXT(pal.sageT,dark)}}>y</span>
        <span style={{minWidth:`${1.9*scale}rem`,textAlign:"center",color:TXT(pal.sandT,dark)}}>=</span>
      </div>
    </div>
  )
}

// ── Slide 4's two little pieces, at module level ─────────────────────────────
// Both of these used to be declared inside Slide4's render body. A component
// declared in a render is a NEW COMPONENT TYPE on every render, so React
// throws the old tree away and mounts a fresh one: the <input> lost its
// caret after a single character and a two-digit coefficient could not be
// typed at all. Bump was hoisted for exactly this reason; these two were
// missed.
function MxCell({ ri, ci, v, dark, setters, onTouch }) {
  const pal = P(dark)
  return (
    <input type="text" inputMode="numeric" className="sm-numinput"
      aria-label={tr(`row ${ri+1} ${ci===0?"x":ci===1?"y":"constant"}`, `riga ${ri+1} ${ci===0?"x":ci===1?"y":"termine noto"}`)}
      value={String(v).replace(/-/g, "\u2212")}
      onChange={ev=>{
        // A negative coefficient cannot be typed into an <input
        // type="number">: the intermediate "-" is not a valid number, so the
        // value comes back empty, Number("") is 0, and the controlled
        // re-render wipes the minus sign the instant it is typed. The slide
        // ships with e = \u22121, so negatives are plainly part of the model.
        // The box SHOWS a real minus sign and ACCEPTS either one.
        const raw = ev.target.value.replace(/\u2212/g, "-")
        onTouch()
        const set = setters[ri][ci]
        if(raw===""||raw==="-"){ set(raw); return }
        const n = Number(raw)
        if(!Number.isNaN(n)) set(n)
      }}
      style={{width:"3rem",height:"3rem",textAlign:"center",borderRadius:12,
        border:`2px solid ${pal.warm}`,
        background:dark?"rgba(200,96,42,0.16)":"rgba(200,96,42,0.07)",
        color:TXT(pal.warmT, dark),fontFamily:"'Fraunces',serif",
        fontSize:"1.4rem",fontWeight:800,outline:"none"}}/>
  )
}

// One printed equation, in its row's colour, the way every system in this
// chapter is now set.
function MxEqRow({ row, colT, n, dark }) {
  const neg = String(row[1]).trim().startsWith("-") || String(row[1]).trim().startsWith("\u2212")
  return (
    <div style={{display:"flex",alignItems:"baseline",gap:"0.5rem",minWidth:0}}>
      <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
        color:TXT(colT, dark),flexShrink:0}}>({n})</span>
      <span style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.42rem,5.4vw,1.75rem)",
        fontWeight:800,color:TXT(colT, dark),lineHeight:1.25,overflowWrap:"anywhere"}}>
        {num(row[0])}x {neg ? <>{num(row[1])}y</> : <>+ {num(row[1])}y</>} = {num(row[2])}
      </span>
    </div>
  )
}

// ── S4: Matrix form ──────────────────────────────────────────────────────────
// Simone's reading of what was here: "non è chiarissimo cosa stai cercando di
// spiegare, nè l'animazione, poi i colori spenti, le scritte piccole,
// completamente diverse da quelle di combinatorics che erano piene e
// imponenti". Four separate faults, fixed in four separate places.
//
//  · The editable cells and the pill telling the reader to edit one were a
//    thousand pixels apart, so "Edit a coefficient ↑" pointed off the top of
//    the screen at nothing: "edit a coefficient con niente attorno, è
//    confusionario e inutile". The editor is now a card of its own, with its
//    title, its instruction and both halves of the translation inside the
//    same border.
//  · "Try a row operation →" was a thin ghost button in 1.03rem type at the
//    foot of a very long page. It is a Next like every other Next.
//  · The row-operation question was hand-rolled: three bare buttons, no
//    banner, no Pi, no explanation panel, nothing the rest of the chapter
//    does. "È orrenda, priva di colori, della struttura classica della
//    domanda". It is an MCQCard.
//  · The page ran to four screens before the reader was asked anything. It
//    is still one page, read top to bottom, but the grid is redrawn small
//    further down so nothing is ever discussed off-screen.
function Slide4({next, dark}) {
  const pal = P(dark)
  const [a, setA] = useState(2), [b, setB] = useState(3), [c, setC] = useState(7)
  const [d, setD] = useState(1), [e, setE] = useState(-1), [f, setF] = useState(2)
  const [coefTouched, setCoefTouched] = useState(false)
  // NO PHASES ON THIS SLIDE. The four stretches below used to be four
  // pages, each reached by a Continue that swapped the body of the slide
  // for a different one under the same heading. Simone: "fai cliccare dei
  // tasti come continue per poi far ricomparire una nuova cosa sulla
  // stessa slide con sopra delle scritte, non è bello né ordinato ...
  // guarda come funzionano le transizioni in combinatorics". Combinatorics
  // has no phases at all: a slide is one page that grows downward, and the
  // only Continue is the one that leaves the slide. Nothing here is gated
  // on the reader doing anything, so nothing here needs a gate.
  const [rowDone, setRowDone] = useState(false)
  const correctRef = useRef(-1)
  const wrongRef = useRef(-1)
  const rows = [[a,b,c],[d,e,f]]

  useEffect(()=>piPresence("reading", 4000), [])

  // A negative coefficient cannot be typed into an <input type="number">:
  // the intermediate "-" is not a valid number, so the value comes back
  // empty, Number("") is 0, and the controlled re-render wipes the minus
  // sign the instant it is typed. The slide ships with e = −1, so negatives
  // are plainly part of the model. The box SHOWS a real minus sign and
  // ACCEPTS either one, since everything else in the figure writes −.
  const setters = [[setA,setB,setC],[setD,setE,setF]]
  // A cell may be mid-typing, holding "" or a lone "-", so nothing further
  // down the slide may do arithmetic on the raw state. `3*a` on "" is 0 and
  // on "-" is NaN, and the row-operation question two phases later read
  // "Triple equation (1) and it reads NaNx + 0y = 21".
  const nz = v => { const n = Number(v); return Number.isFinite(n) ? n : 0 }
  const touch = useCallback(()=>setCoefTouched(true), [])

  return <>
    <SlideIntro dark={dark} beats={[
      { mood:"exploring", eyebrow:"Coach Pi",
        text:tr("Strip the labels off and see what is actually carrying the information.", "Togli le etichette e guarda che cosa porta davvero l'informazione.") },
    ]}/>
    <motion.div initial={{opacity:0,y:-8}} animate={{opacity:1,y:0}}>
      <SectionTitle dark={dark} accent={pal.sage} eyebrow={tr("Matrix form", "Forma matriciale")}>
        {/* "x and y were always just noise" is contradicted two lines
            later by the slide itself: "the letters have exactly one job:
            saying which number multiplies which unknown". They are not
            noise, they are labels, and the point the slide is making is
            that your hands were never on them. That is what the heading
            says now, in the words the paragraph under it already uses. */}
        {tr(<>Your hands were never<br/><span style={{color:pal.sageT}}>on the letters.</span></>, <>Le tue mani non sono mai state<br/><span style={{color:pal.sageT}}>sulle lettere.</span></>)}
      </SectionTitle>
    </motion.div>
      {/* THE THREAD: opens from what the last slide left behind. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.24rem,4vw,1.34rem)",
        fontWeight:500,color:pal.ink,lineHeight:1.6,
        marginTop:"0.75rem",marginBottom:"1rem",
        padding:"0.85rem 1rem",borderRadius:14,
        borderLeft:`5px solid ${pal.sand}`,
        background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>
        {tr(<>Twice now you have scaled two equations and added them. Look at what your hands were
        actually on while you did it: never the letters, only the numbers in front of them.</>,
        <>Già due volte hai scalato due equazioni e le hai sommate. Guarda su che cosa stavano davvero
        le tue mani mentre lo facevi: mai sulle lettere, solo sui numeri davanti a loro.</>)}
      </div>

    {/* ───────────────────────── PHASE 0: the claim ────────────────────────── */}
      <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}>
        <div style={{textAlign:"center",marginBottom:"1rem"}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(2.2rem,10vw,3rem)",
            fontWeight:800,color:pal.ink,lineHeight:1.2,letterSpacing:"-0.02em"}}>
            2<span style={{color:quietText(dark)}}>x</span> + 3<span style={{color:quietText(dark)}}>y</span> = 7
          </div>
          {/* "THE LETTERS CARRY NOTHING" IS NOT TRUE AS WRITTEN, and a reader
              who objects is right: x and y are the only thing telling you
              which number multiplies which unknown. Asserting it anyway is
              the textbook move. The letters are redundant for a reason, and
              the reason is the whole idea of a matrix. */}
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:700,
            color:pal.ink,marginTop:"0.7rem",lineHeight:1.5}}>
            {tr("The letters have exactly one job: saying which number multiplies which unknown.", "Le lettere hanno esattamente un compito: dire quale numero moltiplica quale incognita.")}
          </div>
          <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75,marginTop:"0.45rem",textAlign:"left"}}>
            {tr(<>A <b style={{color:pal.sageT}}>column</b> can do that job, and a column costs nothing
            to write. Line the equations up so the x-terms sit above each other, and the letters
            have nothing left to say.</>, <>Una <b style={{color:pal.sageT}}>colonna</b> può fare quel compito, e una colonna non costa niente
            da scrivere. Allinea le equazioni in modo che i termini in x stiano uno sopra l'altro, e le lettere
            non hanno più niente da dire.</>)}
          </div>
        </div>

        <div className="sys-mxgrid" style={{display:"grid",gap:"0.6rem",alignItems:"center",
          marginBottom:"1rem"}}>
          <div style={{borderRadius:16,border:`2px solid ${pal.warm}`,minWidth:0,
            background:dark?`${pal.warm}14`:`${pal.warm}09`,padding:"0.95rem 1rem"}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
              letterSpacing:"0.1em",textTransform:"uppercase",color:TXT(pal.warmT, dark),
              marginBottom:"0.5rem"}}>{tr("two equations", "due equazioni")}</div>
            <div style={{display:"flex",flexDirection:"column",gap:"0.45rem"}}>
              <MxEqRow dark={dark} row={rows[0]} colT={pal.warmT} n="1"/>
              <MxEqRow dark={dark} row={rows[1]} colT={pal.warmT} n="2"/>
            </div>
          </div>

          <div className="sys-mxarrow" aria-hidden="true" style={{textAlign:"center",pointerEvents:"none"}}>
            <motion.div animate={{x:[0,6,0]}} transition={{repeat:Infinity,duration:1.5}}
              style={{fontSize:"1.7rem",color:pal.ink2}}>→</motion.div>
          </div>

          <div style={{borderRadius:16,border:`2px dashed ${pal.sage}88`,minWidth:0,
            background:dark?`${pal.sage}0c`:`${pal.sage}06`,padding:"0.95rem 1rem",
            minHeight:112,display:"flex",alignItems:"center",justifyContent:"center"}}>
            {/* AN EMPTY BOX LABELLED "the grid lands here" IS A STAGE
                DIRECTION, NOT A TEACHING. The reader was told where
                something would appear and not what it was. It now says what
                is about to be taken away, which is the point of the next
                line. */}
            <div style={{textAlign:"center",lineHeight:1.5}}>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,
                color:pal.ink,lineHeight:1.4}}>
                {tr(<>the same numbers,<br/>without the letters</>, <>gli stessi numeri,<br/>senza le lettere</>)}
              </div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
                color:pal.ink2,marginTop:"0.3rem"}}>{tr("x, y and the + signs go", "x, y e i segni + se ne vanno")}</div>
            </div>
          </div>
        </div>
      </motion.div>

    {/* ─────────────────── PHASE 1: what the grid is, live ─────────────────── */}
      <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}>
        {/* One matrix on this slide, the editable one further down. This
            copy printed the same live `rows` three legend rows above it, so
            the reader met the identical object twice. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",color:pal.sageT,
          fontWeight:800,marginBottom:"0.7rem",lineHeight:1.35,textAlign:"center"}}>
          {tr("Strip the letters out and what is left is a matrix: a grid of numbers, to start with.", "Togli le lettere e quello che resta è una matrice: una griglia di numeri, tanto per cominciare.")}
        </div>

        <div style={{display:"flex",flexDirection:"column",gap:"0.5rem",marginBottom:"0.85rem"}}>
          {[
            {k:tr("Each row", "Ogni riga"), v:tr("one whole equation", "un'equazione intera"), col:pal.warm, colT:pal.warmT,
             fig:<svg viewBox="0 0 54 30" width="54" height="30" aria-hidden="true">
               <rect x="2" y="4" width="50" height="10" rx="3" fill={pal.warm}/>
               <rect x="2" y="17" width="50" height="10" rx="3" fill={pal.warm} opacity="0.26"/>
             </svg>},
            {k:tr("Each column", "Ogni colonna"), v:tr("one unknown, x then y", "un'incognita, prima x poi y"), col:pal.sage, colT:pal.sageT,
             fig:<svg viewBox="0 0 54 30" width="54" height="30" aria-hidden="true">
               <rect x="4" y="3" width="13" height="24" rx="3" fill={pal.sage}/>
               <rect x="21" y="3" width="13" height="24" rx="3" fill={pal.sage} opacity="0.26"/>
               <rect x="38" y="3" width="13" height="24" rx="3" fill={pal.sage} opacity="0.26"/>
             </svg>},
            {k:tr("After the bar", "Dopo la sbarra"), v:tr("what each one equals", "a che cosa è uguale ciascuna"), col:pal.sand, colT:pal.sandT,
             fig:<svg viewBox="0 0 54 30" width="54" height="30" aria-hidden="true">
               <rect x="2" y="3" width="28" height="24" rx="3" fill={pal.sand} opacity="0.26"/>
               <line x1="34" y1="2" x2="34" y2="28" stroke={pal.sand} strokeWidth="2.5" strokeLinecap="round"/>
               <rect x="39" y="3" width="13" height="24" rx="3" fill={pal.sand}/>
             </svg>},
          ].map(({k,v,col,colT,fig},i)=>(
            <div key={i} style={{borderRadius:12,padding:"0.7rem 0.85rem",minWidth:0,
              display:"flex",alignItems:"center",gap:"0.8rem",
              border:`2px solid ${col}`,background:dark?`${col}16`:`${col}0b`}}>
              <div style={{flexShrink:0,display:"flex",alignItems:"center"}}>{fig}</div>
              <div style={{minWidth:0}}>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
                  letterSpacing:"0.06em",textTransform:"uppercase",color:TXT(colT, dark)}}>{k}</div>
                <div style={{fontSize:"1.3rem",fontWeight:600,color:pal.ink,lineHeight:1.45,
                  overflowWrap:"anywhere"}}>{v}</div>
              </div>
            </div>
          ))}
        </div>

        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.8,marginBottom:"0.95rem"}}>
          {/* THE LETTERS' JOB WAS NAMED THREE TIMES ON THIS SCREEN: "the
              letters have exactly one job: saying which number multiplies
              which unknown", then "line the equations up and the letters
              have nothing left to say", then this. What is only here is the
              consequence, so the consequence leads. */}
          {tr(<>Which is why <b style={{fontFamily:"'DM Mono',monospace"}}>3y + 2x = 7</b> has to be
          put back in order before it can become a row: <b style={{color:pal.sageT}}>position</b>{" "}
          is doing the letters’ job now.</>, <>Ecco perché <b style={{fontFamily:"'DM Mono',monospace"}}>3y + 2x = 7</b> va
          rimessa in ordine prima di poter diventare una riga: adesso è la <b style={{color:pal.sageT}}>posizione</b>{" "}
          a fare il lavoro delle lettere.</>)}
        </div>

        {/* THE EDITOR, with its instruction inside its own border rather than
            a floating pill pointing at a figure a screen and a half above
            it. Both halves of the translation are in the same card, so the
            cell that moves is next to the number that moved it. */}
        <div style={{borderRadius:16,padding:"1rem 1.05rem",marginBottom:"1rem",
          border:`2px solid ${pal.sand}`,background:dark?`${pal.sand}10`:`${pal.sand}07`}}>
          <div style={{display:"flex",alignItems:"center",gap:"0.5rem",flexWrap:"wrap",
            marginBottom:"0.3rem"}}>
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
              letterSpacing:"0.1em",textTransform:"uppercase",color:pal.sandT}}>
              {tr("Yours to change", "Tuoi da cambiare")}
            </span>
            {coefTouched && (
              <motion.span initial={{scale:0.8,opacity:0}} animate={{scale:1,opacity:1}}
                style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
                  letterSpacing:"0.06em",textTransform:"uppercase",color:TXT(pal.sageT, dark),
                  border:`1.5px solid ${pal.sage}`,borderRadius:999,padding:"0.05rem 0.5rem"}}>
                {tr("✓ the cell followed", "✓ la cella ha seguito")}
              </motion.span>
            )}
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:700,
            color:pal.ink,lineHeight:1.4,marginBottom:"0.75rem"}}>
            {tr(<>Type over any number on the left and watch{" "}
            <span style={{color:pal.sandT}}>exactly one cell</span> move with it.</>, <>Scrivi sopra un numero qualsiasi a sinistra e guarda{" "}
            <span style={{color:pal.sandT}}>esattamente una cella</span> muoversi con lui.</>)}
          </div>

          <div className="sys-mxgrid" style={{display:"grid",gap:"0.6rem",alignItems:"center"}}>
            <div style={{minWidth:0,display:"flex",flexDirection:"column",gap:"0.5rem"}}>
              {rows.map((row,ri)=>(
                <div key={ri} style={{display:"flex",gap:"0.35rem",alignItems:"center",
                  flexWrap:"wrap",minWidth:0}}>
                  <MxCell dark={dark} setters={setters} onTouch={touch} ri={ri} ci={0} v={row[0]}/>
                  <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,
                    color:pal.ink2}}>x</span>
                  <MxCell dark={dark} setters={setters} onTouch={touch} ri={ri} ci={1} v={row[1]}/>
                  <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,
                    color:pal.ink2}}>y</span>
                  <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,
                    color:pal.ink2}}>=</span>
                  <MxCell dark={dark} setters={setters} onTouch={touch} ri={ri} ci={2} v={row[2]}/>
                </div>
              ))}
            </div>
            <div className="sys-mxarrow" aria-hidden="true" style={{textAlign:"center"}}>
              <span style={{fontSize:"1.5rem",color:pal.sandT}}>→</span>
            </div>
            <div style={{minWidth:0,display:"flex",justifyContent:"center"}}>
              <MatrixGrid dark={dark} rows={rows}/>
            </div>
          </div>

          <div style={{marginTop:"0.75rem",fontSize:"1.2rem",color:pal.ink,lineHeight:1.7}}>
            {tr(<>Nothing is lost in the translation, which is what lets you work on the grid instead of
            the equations from here on.</>, <>Nella traduzione non si perde niente, ed è ciò che ti permette da qui in poi di lavorare
            sulla griglia invece che sulle equazioni.</>)}
          </div>
        </div>
      </motion.div>


    {/* ───────────────────── PHASE 3: what a row allows ────────────────────── */}
    {(() => {
      // Read the three numbers of row (1) ONCE, coerced. A cell the reader
      // has cleared, or left holding a lone minus sign, is a string: `3*""`
      // is 0 and `3*"-"` is NaN, so this question used to be able to read
      // "Triple equation (1) and it reads NaNx + 0y = 21".
      const A = nz(a), B = nz(b), C = nz(c)
      return (
      <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",color:pal.ink,
          fontWeight:800,marginBottom:"0.75rem",lineHeight:1.4}}>
          {tr(<>One thing left to settle before the grid is safe to work on:{" "}
          <span style={{color:pal.warmT}}>where does the bar stand?</span></>, <>Resta una cosa da sistemare prima che si possa lavorare tranquilli sulla griglia:{" "}
          <span style={{color:pal.warmT}}>da che parte sta la sbarra?</span></>)}
        </div>

        <div style={{display:"flex",alignItems:"center",gap:"0.75rem",flexWrap:"wrap",
          padding:"0.85rem 1rem",borderRadius:12,marginBottom:"0.85rem",
          border:`2px solid ${pal.warm}`,background:dark?`${pal.warm}14`:`${pal.warm}09`}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:800,
            color:TXT(pal.warmT, dark),overflowWrap:"anywhere",minWidth:0}}>
            (1) {num(A)}x + {num(B)}y = {num(C)}
          </div>
          <div style={{color:pal.ink2,fontSize:"1.2rem"}}>{tr("becomes the row", "diventa la riga")}</div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.5rem",fontWeight:800,
            color:TXT(pal.sandT, dark),padding:"0.25rem 0.7rem",borderRadius:9,
            border:`1.5px solid ${pal.sand}`,
            background:dark?`${pal.sand}1e`:`${pal.sand}12`}}>
            {num(A)} &nbsp; {num(B)} &nbsp;|&nbsp; {num(C)}
          </div>
        </div>

        {/* THE GIVEN THE QUESTION NEEDS, DRAWN RATHER THAN SAID IN SMALL TYPE.
            It used to be a set-up line printed over the ask: "Triple equation
            (1) and it reads 6x + 9y = 21, so the row ends up as 6 9 | 21."
            The question below is about what happened to that last number, so
            what happened to it has to be visible. Same card, same two
            columns, one row lower, with the tripled equation beside its
            tripled row. */}
        <div style={{display:"flex",alignItems:"center",gap:"0.7rem",flexWrap:"wrap",
          padding:"0.85rem 1rem",borderRadius:12,marginBottom:"0.85rem",
          border:`2px solid ${pal.sage}`,background:dark?`${pal.sage}14`:`${pal.sage}09`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
            letterSpacing:"0.1em",textTransform:"uppercase",color:TXT(pal.sage, dark),
            width:"100%"}}>
            {tr("now triple the whole equation", "ora triplica tutta l'equazione")}
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:800,
            color:TXT(pal.sageT, dark),overflowWrap:"anywhere",minWidth:0}}>
            {num(3*A)}x + {num(3*B)}y = {num(3*C)}
          </div>
          <div style={{color:pal.ink2,fontSize:"1.2rem"}}>{tr("becomes the row", "diventa la riga")}</div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.5rem",fontWeight:800,
            color:TXT(pal.sandT, dark),padding:"0.25rem 0.7rem",borderRadius:9,
            border:`1.5px solid ${pal.sand}`,
            background:dark?`${pal.sand}1e`:`${pal.sand}12`}}>
            {num(3*A)} &nbsp; {num(3*B)} &nbsp;|&nbsp; {num(3*C)}
          </div>
        </div>

          <MCQCard dark={dark} topic={tr("Where the bar stands", "Dove sta la sbarra")} flavour="predict" accent={pal.warm}
            pool="read" correctMsgRef={correctRef} wrongMsgRef={wrongRef}
            coachTip={tr("Ask what the bar actually is. Is it a wall between two kinds of number, or just somewhere to put the equals sign?", "Chiediti che cos'è davvero la sbarra. È un muro tra due tipi di numero, o solo un posto dove mettere l'uguale?")}
            prompt={tr(<>Why did the number past the bar <strong>have</strong> to move with the
              others?</>, <>Perché il numero oltre la sbarra <strong>doveva</strong> muoversi con gli
              altri?</>)}
            options={[
              tr("Because the bar is only a mark on the page, and what is past it is half of an equation saying two things are equal", "Perché la sbarra è solo un segno sulla pagina, e ciò che sta oltre è metà di un'equazione che dice che due cose sono uguali"),
              tr("Because a row in this system is always written with three numbers, so the third one has to change along with them", "Perché una riga di questo sistema si scrive sempre con tre numeri, quindi il terzo deve cambiare insieme a loro"),
              tr("Because the convention for scaling a row is that its last number gets tripled along with the others", "Perché la convenzione per scalare una riga è che anche il suo ultimo numero venga triplicato con gli altri"),
              tr("Because the bar separates the knowns from the unknowns, and only the unknown side is allowed to change", "Perché la sbarra separa i noti dalle incognite, e solo la parte delle incognite può cambiare"),
            ]} correct={0}
            hint={tr(`Put the bar back and read the row as an equation again. ${num(A)}x + ${num(B)}y and ${num(C)} are the same number. What happens to that if you triple one of them and not the other?`, `Rimetti la sbarra e rileggi la riga come un'equazione. ${num(A)}x + ${num(B)}y e ${num(C)} sono lo stesso numero. Che cosa succede se ne triplichi uno e non l'altro?`)}
            wrongNotes={[
              null,
              tr("The shape of the row is not what forces it. Write the system with four unknowns and the row has five numbers; the last one still moves. What forces it is that the row is an equation, and both sides of an equation feel everything you do.", "Non è la forma della riga a imporlo. Scrivi il sistema con quattro incognite e la riga ha cinque numeri; l'ultimo si muove comunque. A imporlo è che la riga è un'equazione, ed entrambi i membri di un'equazione sentono tutto ciò che fai."),
              tr("Nothing here is convention. Convention could have put the constants first, or left the bar out. What it could never do is let one side of an equality be tripled while the other is not, because then it stops being an equality.", "Qui niente è convenzione. Una convenzione avrebbe potuto mettere prima i termini noti, o togliere la sbarra. Quello che non potrebbe mai fare è lasciar triplicare un membro di un'uguaglianza e l'altro no, perché allora smette di essere un'uguaglianza."),
              tr(`Both sides are known here: ${num(A)}x + ${num(B)}y is a number too, as soon as x and y are. The bar marks where the equals sign used to be, and an equals sign does not protect anything from what you do to the other side.`, `Qui entrambi i membri sono noti: anche ${num(A)}x + ${num(B)}y è un numero, appena lo sono x e y. La sbarra segna dove stava l'uguale, e un uguale non protegge niente da ciò che fai all'altro membro.`),
            ]}
            explanation={<>
              <ExSteps dark={dark} accent={pal.warm} steps={[
                tr(<>A row is an equation with the labels deleted, so <strong>{num(A)}x + {num(B)}y</strong> and <strong>{num(C)}</strong> are two names for one number.</>, <>Una riga è un'equazione senza etichette, quindi <strong>{num(A)}x + {num(B)}y</strong> e <strong>{num(C)}</strong> sono due nomi per uno stesso numero.</>),
                tr(<>Triple one name for a number and not the other and they stop naming the same thing. The row would be making a claim the equation never made.</>, <>Triplica un nome di un numero e non l'altro e smettono di nominare la stessa cosa. La riga farebbe un'affermazione che l'equazione non ha mai fatto.</>),
                tr(<>So the bar is a place to write, not a wall. Everything you do to a row, you do to <strong>all</strong> of it.</>, <>Quindi la sbarra è un posto dove scrivere, non un muro. Tutto ciò che fai a una riga, lo fai a <strong>tutta</strong> la riga.</>),
              ]}/>
            </>}
            takeaway={tr(<>The bar marks where the equals sign was. It protects nothing on either side of it.</>, <>La sbarra segna dove stava l'uguale. Non protegge niente da nessuna delle due parti.</>)}
            onDone={()=>setRowDone(true)}/>

        {rowDone && (
          <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:800,
              color:pal.sageT,lineHeight:1.4,margin:"0.9rem 0 0.65rem"}}>
              {tr("So the two moves you already own carry straight across.", "Quindi le due mosse che già conosci passano pari pari sulla griglia.")}
            </div>
            <div style={{display:"grid",
              gridTemplateColumns:"repeat(auto-fit,minmax(min(185px, 100%), 1fr))",
              gap:"0.6rem",marginBottom:"0.9rem"}}>
              {[
                {op:tr("Multiply the equation", "Moltiplica l'equazione"), res:tr("multiply every number in the row", "moltiplica ogni numero della riga"), col:pal.warm, colT:pal.warmT},
                {op:tr("Add two equations", "Somma due equazioni"), res:tr("add their rows, number by number", "somma le loro righe, numero per numero"), col:pal.sage, colT:pal.sageT},
              ].map(({op,res,col,colT},i)=>(
                <div key={i} style={{minWidth:0,borderRadius:12,padding:"0.8rem 0.9rem",
                  border:`2px solid ${col}`,background:dark?`${col}14`:`${col}09`}}>
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
                    letterSpacing:"0.06em",textTransform:"uppercase",color:TXT(colT, dark),
                    marginBottom:"0.3rem"}}>{op}</div>
                  <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.55}}>{res}</div>
                </div>
              ))}
            </div>
            <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.9rem",
              border:`2px solid ${pal.sage}`,background:dark?`${pal.sage}14`:`${pal.sage}0a`,
              fontSize:"1.3rem",color:pal.ink,lineHeight:1.8}}>
              {tr(<>Scaling and cancelling, the whole of the last two slides, with the clutter gone. From
              here on you can run them on the grid and never write an x again.</>, <>Scalare e annullare, tutto il contenuto delle ultime due slide, senza il superfluo. Da
              qui in poi puoi farlo sulla griglia e non scrivere mai più una x.</>)}
            </div>
            <LevelBadge dark={dark} label={tr("Matrix = equations without the x and y", "Matrice = equazioni senza x e y")}/>
            <Next dark={dark} onClick={next} label={tr("The name the grid has →", "Il nome che ha la griglia →")}/>
          </motion.div>
        )}
      </motion.div>
    )})()}
  </>
}

function Slide4B({next, dark}) {
  const pal = P(dark)
  // THE SAME TWO NUMBERS THE SLIDE BEFORE PUT IN THE GRID. The row-times-
  // column figure reads them, and this slide has no cells of its own, so it
  // opens on the pair the chapter has used throughout.
  const [a, b] = [2, 3]
  const nz = v => { const n = Number(v); return Number.isFinite(n) ? n : 0 }
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  return <>
    <SlideIntro dark={dark} beats={[
      {mood:"exploring",eyebrow:"Coach Pi",
       text:tr("Somebody threw away every letter in the system, kept the numbers, and the grid left behind turned out to do all the work.", "Qualcuno ha buttato via ogni lettera del sistema, ha tenuto i numeri, e la griglia rimasta si è rivelata capace di fare tutto il lavoro.")},
    ]}/>
    <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
      letterSpacing:"0.1em",textTransform:"uppercase",color:TXT(pal.warm, dark),marginBottom:"0.3rem"}}>
      {tr("What the grid is called", "Come si chiama la griglia")}
    </div>
    {/* ────────────────────── PHASE 2: Ax = b, and why ─────────────────────── */}
      <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}>
        <div style={{borderRadius:16,padding:"1.1rem 1rem 1rem",marginBottom:"1rem",
          border:`2px solid ${pal.warm}`,background:dark?`${pal.warm}12`:`${pal.warm}08`}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(2.3rem,11vw,3.1rem)",
            textAlign:"center",fontWeight:800,letterSpacing:"-0.02em",lineHeight:1.1,
            marginBottom:"0.8rem"}}>
            <span style={{color:TXT(pal.sageT, dark)}}>A</span>
            <span style={{color:TXT(pal.warmT, dark)}}>x</span>
            <span style={{color:pal.ink2}}>{" = "}</span>
            <span style={{color:TXT(pal.sandT, dark)}}>b</span>
          </div>
          {/* STACKED, not a three-track grid. Two columns at 430px left
              each gloss four words wide, so "the grid, and the only part
              that does not change when the question does" came out as nine
              ragged lines. One row each, symbol left, sentence filling the
              width. */}
          <div style={{display:"flex",flexDirection:"column",gap:"0.5rem"}}>
            {[
              {sym:"A", col:pal.sage, colT:pal.sageT, line:tr("the grid, and the only part that does not change when the question does", "la griglia, e l'unica parte che non cambia quando cambia la domanda")},
              {sym:"x", col:pal.warm, colT:pal.warmT, line:tr("the pair you are after, written as a column", "la coppia che cerchi, scritta come colonna")},
              {sym:"b", col:pal.sand, colT:pal.sandT, line:tr("the two numbers the equations have to come out to", "i due numeri a cui devono arrivare le equazioni")},
            ].map(({sym,col,colT,line})=>(
              <div key={sym} style={{minWidth:0,borderRadius:12,padding:"0.7rem 0.85rem",
                display:"flex",alignItems:"center",gap:"0.75rem",
                border:`2px solid ${col}`,background:dark?`${col}14`:`${col}09`}}>
                <span style={{fontFamily:"'Fraunces',serif",fontSize:"2rem",fontWeight:800,
                  color:TXT(colT, dark),lineHeight:1,flexShrink:0,width:"1.5rem",
                  textAlign:"center"}}>{sym}</span>
                <span style={{minWidth:0,fontSize:"1.2rem",color:pal.ink,lineHeight:1.5,
                  overflowWrap:"anywhere"}}>{line}</span>
              </div>
            ))}
          </div>

          {/* THE PRODUCT NOBODY DEFINED. The three glosses say what A, x and
              b are and leave the reader staring at a grid written directly
              against a column, which is a multiplication they have never
              been shown. Unanswered, Ax = b becomes a piece of decoration to
              be taken on trust on a slide whose whole argument is that
              nothing is lost in the translation. The answer is one paragraph,
              needs no linear algebra, and is better than the rule: the rule
              was built backwards to make this line say what the equations
              already said. _TEACHING_STANDARD rule 13. */}
          <div style={{marginTop:"0.75rem",paddingTop:"0.7rem",
            borderTop:`1.5px dashed ${pal.warm}66`,
            fontSize:"1.2rem",color:pal.ink,lineHeight:1.72}}>
            {tr(<>Written out like that, <b style={{fontFamily:"'DM Mono',monospace"}}>Ax</b> looks
            like a grid multiplied by a column, and nobody has shown you how to do that.{" "}
            <b style={{color:TXT(pal.warmT, dark)}}>Here it is, complete: take one row of A,
            lay it against the column, multiply the numbers that line up and add what you
            get.</b></>, <>Scritto così, <b style={{fontFamily:"'DM Mono',monospace"}}>Ax</b> sembra
            una griglia moltiplicata per una colonna, e nessuno ti ha mostrato come si fa.{" "}
            <b style={{color:TXT(pal.warmT, dark)}}>Eccolo, per intero: prendi una riga di A,
            appoggiala contro la colonna, moltiplica i numeri che si corrispondono e somma quello che
            ottieni.</b></>)}
          </div>
          {/* The cells above are the reader's to retype, and PHASE 3 already
              reads them live for the same reason: a hard-coded 2 and 3 in the
              figure would go stale the moment anybody touched a box. */}
          <div style={{marginTop:"0.7rem",borderRadius:12,padding:"0.6rem 0.5rem",
            border:`2px solid ${pal.sand}`,background:dark?`${pal.sand}12`:`${pal.sand}09`}}>
            <RowTimesColumn dark={dark} a={nz(a)} b={nz(b)}/>
          </div>
          <div style={{marginTop:"0.7rem",fontSize:"1.2rem",color:pal.ink,lineHeight:1.72}}>
            {tr(<>That is the left-hand side of equation (1), exactly as it read before the letters
            came out. Do the same with the second row and equation (2) is back.</>, <>È il primo membro dell'equazione (1), esattamente com'era prima che le lettere
            se ne andassero. Fai lo stesso con la seconda riga e torna l'equazione (2).</>)}
          </div>
          <div style={{marginTop:"0.5rem",fontSize:"1.2rem",color:pal.ink,lineHeight:1.72}}>
            {tr(<>Nobody invented that rule and then went looking for a use for it:{" "}
            <b style={{color:TXT(pal.warmT, dark)}}>it was built backwards</b>, out of the
            demand that <b style={{fontFamily:"'DM Mono',monospace"}}>Ax = b</b> say exactly
            what the equations already said.</>, <>Nessuno ha inventato quella regola per poi cercarle un uso:{" "}
            <b style={{color:TXT(pal.warmT, dark)}}>è stata costruita al contrario</b>, a partire dalla
            richiesta che <b style={{fontFamily:"'DM Mono',monospace"}}>Ax = b</b> dicesse esattamente
            ciò che le equazioni dicevano già.</>)}
          </div>
        </div>

        {/* A label-by-label gloss on Ax = b says nothing about what the
            notation BUYS, so it reads as tidier bookkeeping. A is not a grid,
            it is a machine that eats a point and returns a point, and the
            system asks the machine to run backwards. That is why the next
            slides can ask whether A is reversible at all. Three paragraphs
            of this were two too many: "rendi questo più conciso". */}
        <div className="kaus-cardx" style={{borderRadius:16,padding:"1.1rem 1.2rem",marginBottom:"1rem",
          border:`2px solid ${pal.sand}`,background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>
          {/* A IS A MACHINE THAT MOVES POINTS, AND TWO SLIDES EARLY.
              The headline and the forwards/backwards pair that stood here
              taught linear transformations to a reader who had just been
              told, one card above, that the letters were noise. Nothing on
              this slide uses it. The determinant slide does, it introduces
              the machine itself in one line where the question it answers
              is live, and it carries the whole idea on its own. What stays
              here is the only part this slide's own question needs: what
              writing A buys over writing the equations. */}
          <div style={{marginTop:"0.85rem",fontSize:"1.3rem",color:pal.ink,lineHeight:1.75}}>
            {tr(<>An equation carries its <b style={{color:pal.sandT}}>constant term</b> with it, so it
            can only ever be about one answer. A holds the coefficients alone, so the same machine
            serves every constant term you care to feed it. And it lets you ask something the
            equations cannot: <b style={{color:pal.sandT}}>can this system be solved at all,
            whatever two numbers turn up on the right?</b></>, <>Un'equazione si porta dietro il suo <b style={{color:pal.sandT}}>termine noto</b>, quindi
            può riguardare sempre e solo una risposta. A contiene solo i coefficienti, quindi la stessa macchina
            serve qualunque termine noto tu voglia darle. E ti permette di chiedere una cosa che le
            equazioni non possono: <b style={{color:pal.sandT}}>questo sistema si può risolvere,
            qualunque siano i due numeri che compaiono a destra?</b></>)}
          </div>
        </div>
      </motion.div>
    <Next dark={dark} onClick={next} label={tr("When there is no crossing →", "Quando non c'è nessun incrocio →")}/>
  </>
}

// ── S5: Special cases, in general ────────────────────────────────────────────
// WHAT WAS HERE. Two hard-coded systems behind a selector, each walked to
// 0 = 2 or 0 = 0, and a closing card. Simone: "non devi presentarlo così
// stupidamente con un esempio specifico, piuttosto spiegagli in generale
// anche la forma generale delle equazioni in sistemi lineari e diglielo che
// il sistema non ha soluzione quando... invece il sistema ha infinite
// soluzioni quando...". He is right, and the fix is not an extra paragraph
// of symbols at the end: two worked examples teach two facts, and a reader
// who meets a third system has nothing to run.
//
// So the slide is general first and concrete second. The reader is handed
// (1) fixed and ALL THREE numbers of (2) on dials, with both lines drawn
// live. Every outcome in the chapter is reachable from that one panel, and
// the number that decides which one you get, a₁b₂ − a₂b₁, is built in front
// of the reader out of the need for it rather than announced. It is left
// unnamed here on purpose: naming it is the next slide's job, and arriving
// there with the quantity already understood is the whole point.
//
// The old second question was also hand-rolled, three bare buttons and a
// reaction line, with none of the chapter's question furniture: "privo di
// colori, di struttura, totalmente diverso dalla grafica che volevamo
// portare da combinatorics". It is an MCQCard.
// `gcdI` and `fracText` lived here. They existed to print the crossing point
// of a line the reader had just moved with two steppers, in lowest terms,
// whatever fraction it happened to land on. The steppers are gone and the
// three cases are written down, so every number on this slide is one an
// author chose.

// ── Name the case ────────────────────────────────────────────────────────────
// Three cases read is three cases read. This is the same three, dealt back in
// a different order with different numbers, and the reader says which. No
// score and no timer: three rounds, and Pi says what gave each one away.
//
// IT IS NOT OPTIONAL. It used to sit in the page with everything after it
// already open, so a reader could scroll straight past the one place the
// slide asks them to do the thing it just taught. Simone: "è sbagliatissimo
// che senza che l'utente risponda ad essa tu faccia vedere tutto ciò che è
// successivo ... devi costringere l'utente a rispondere, è parte della
// slide." It reports upward when all three are named, and the rest of the
// slide waits for that.
const NAME_ROUNDS = [
  { eqs:["3x + y = 5", "6x + 2y = 10"], k:"many",
    tell:"Every number doubled: 3 to 6, 1 to 2, 5 to 10. Divide the second by two and the first comes back. One line, written twice.",
    // What each wrong case would have REQUIRED, checked against these three
    // numbers. "It is infinitely many" plus the tell says what the answer is;
    // this says what the reading that was chosen would have needed.
    miss:{
      one:"One crossing needs the two slopes to differ. Compare the columns: 3 to 6 and 1 to 2 are the same multiple, so the slopes are identical and these two can never close on each other.",
      none:"No solution needs the same slope AND a different height. The slope matches here, but the constant doubled as well, 5 to 10, so the second line lies on the first instead of beside it.",
    }, },
  { eqs:["x + 2y = 6", "2x + 4y = 7"], k:"none",
    tell:"The left side doubled and the constant term did not. 6 doubled would be 12, and it says 7. Same slope, different height.",
    miss:{
      one:"Crossing needs different slopes. 1 to 2 and 2 to 4 are the same multiple, so these two run parallel and never close the gap between them.",
      many:"Infinitely many needs the WHOLE equation doubled, constant included. The left side doubled and 6 did not become 12, so these are two parallel lines at different heights.",
    }, },
  { eqs:["2x + 5y = 9", "4x + 3y = 1"], k:"one",
    tell:"2 to 4 doubles the x, but 5 to 3 does not double the y. The slopes differ, so the lines close on each other and cross.",
    miss:{
      none:"No solution needs the same slope, which means both columns carrying the same multiple. 2 to 4 doubles and 5 to 3 does not, so the slopes differ, and two lines with different slopes always meet somewhere.",
      many:"Infinitely many needs the second equation to be the first one multiplied through. 2 to 4 asks for the multiplier 2, and then 5 would have to arrive as 10 rather than as 3.",
    }, },
]
const NAME_KEYS = [
  { k:"one",  label:"One crossing" },
  { k:"none", label:"No solution" },
  { k:"many", label:"Infinitely many" },
]
// The same three rounds in Italian, in the same order, read by NameTheCase.
const NAME_ROUNDS_IT = [
  { eqs:["3x + y = 5", "6x + 2y = 10"], k:"many",
    tell:"Ogni numero è raddoppiato: 3 in 6, 1 in 2, 5 in 10. Dividi la seconda per due e torna la prima. Una retta, scritta due volte.",
    miss:{
      one:"Un incrocio richiede che le due pendenze siano diverse. Confronta le colonne: da 3 a 6 e da 1 a 2 è lo stesso multiplo, quindi le pendenze sono identiche e queste due non possono mai avvicinarsi l'una all'altra.",
      none:"Nessuna soluzione richiede la stessa pendenza E un'altezza diversa. Qui la pendenza coincide, ma è raddoppiato anche il termine noto, da 5 a 10, quindi la seconda retta sta sopra la prima invece che accanto.",
    }, },
  { eqs:["x + 2y = 6", "2x + 4y = 7"], k:"none",
    tell:"Il primo membro è raddoppiato e il termine noto no. 6 raddoppiato farebbe 12, e invece dice 7. Stessa pendenza, altezza diversa.",
    miss:{
      one:"Un incrocio richiede pendenze diverse. Da 1 a 2 e da 2 a 4 è lo stesso multiplo, quindi queste due corrono parallele e non chiudono mai la distanza tra loro.",
      many:"Infinite soluzioni richiedono che l'INTERA equazione sia raddoppiata, termine noto compreso. Il primo membro è raddoppiato e 6 non è diventato 12, quindi sono due rette parallele ad altezze diverse.",
    }, },
  { eqs:["2x + 5y = 9", "4x + 3y = 1"], k:"one",
    tell:"Da 2 a 4 raddoppia la x, ma da 5 a 3 non raddoppia la y. Le pendenze sono diverse, quindi le rette si avvicinano e si incrociano.",
    miss:{
      none:"Nessuna soluzione richiede la stessa pendenza, cioè entrambe le colonne con lo stesso multiplo. Da 2 a 4 raddoppia e da 5 a 3 no, quindi le pendenze sono diverse, e due rette con pendenze diverse si incontrano sempre da qualche parte.",
      many:"Infinite soluzioni richiedono che la seconda equazione sia la prima moltiplicata per intero. Da 2 a 4 chiede il moltiplicatore 2, e allora il 5 dovrebbe arrivare come 10 e non come 3.",
    }, },
]
const NAME_KEYS_IT = [
  { k:"one",  label:"Un incrocio" },
  { k:"none", label:"Nessuna soluzione" },
  { k:"many", label:"Infinite soluzioni" },
]

function NameTheCase({ dark, onDone }) {
  const pal = P(dark)
  const TONE = { one:pal.sage, none:"#A32D2D", many:pal.sand }
  const TONET = { one:pal.sageT, none:"#A32D2D", many:pal.sandT }
  const [i, setI] = useState(0)
  const [pick, setPick] = useState(null)
  const [done, setDone] = useState(false)
  // The rounds used to swap, which deleted the tell the reader had just
  // earned. Each settled pair leaves its one line behind, so the three
  // cases end up on the page together, which is the whole point of the
  // exercise.
  const [settled, setSettled] = useState([])
  const ROUNDS = tr(NAME_ROUNDS, NAME_ROUNDS_IT), KEYS = tr(NAME_KEYS, NAME_KEYS_IT)
  const r = ROUNDS[i]
  const right = pick === r.k
  const last = i === ROUNDS.length - 1
  return (
    <div style={{borderRadius:16,padding:"1.05rem 1.05rem 1.1rem",marginBottom:"0.9rem",
      border:`2.5px solid ${pal.warm}`,background:dark?`${pal.warm}14`:`${pal.warm}09`}}>
      <div style={{display:"flex",alignItems:"center",gap:"0.6rem",flexWrap:"wrap",
        marginBottom:"0.7rem"}}>
        <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
          letterSpacing:"0.12em",textTransform:"uppercase",
          color:TXT(pal.warmT, dark)}}>{tr("name the case", "dai un nome al caso")}</span>
        <span aria-hidden="true" style={{display:"flex",gap:"0.3rem",marginLeft:"auto"}}>
          {ROUNDS.map((_,k)=>(
            <span key={k} style={{width:k===i?22:9,height:9,borderRadius:999,
              background:k<i||done?pal.warm:k===i?pal.warm:pal.bdr,
              opacity:k<=i||done?1:0.5,transition:"width 0.25s"}}/>
          ))}
        </span>
      </div>

      {/* Every pair already named, with the tell that named it. These used
          to be deleted by the next round, so the three cases the slide
          teaches were never on the page together. */}
      {settled.map(k=>{
        const sr = ROUNDS[k]
        return <div key={`s${k}`} style={{borderRadius:12,padding:"0.6rem 0.8rem",marginBottom:"0.55rem",
          borderLeft:`4px solid ${TONE[sr.k]}`,
          background:dark?`${TONE[sr.k]}12`:`${TONE[sr.k]}09`}}>
          <div style={{display:"flex",flexWrap:"wrap",alignItems:"baseline",gap:"0.2rem 0.7rem",
            marginBottom:"0.25rem"}}>
            {sr.eqs.map(e=>(
              <span key={e} style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:800,
                color:pal.ink,whiteSpace:"nowrap"}}>{e}</span>
            ))}
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
              color:TXT(TONET[sr.k], dark),whiteSpace:"nowrap"}}>
              ✓ {KEYS.find(x=>x.k===sr.k).label}
            </span>
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.12rem",color:pal.ink2,lineHeight:1.6}}>{sr.tell}</div>
        </div>
      })}

      {/* The pair, large, because it is the whole question. */}
      <div style={{borderRadius:12,padding:"0.9rem 0.95rem",marginBottom:"0.8rem",
        background:dark?"rgba(0,0,0,0.26)":"rgba(255,255,255,0.82)",
        border:`1.5px solid ${pal.bdr}`}}>
        {r.eqs.map((e,k)=>(
          <div key={e} style={{display:"flex",alignItems:"baseline",gap:"0.6rem"}}>
            <span style={{flexShrink:0,fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
              fontWeight:800,color:pal.ink2}}>({k+1})</span>
            <span style={{fontFamily:"'Fraunces',serif",
              fontSize:"clamp(1.55rem,6.2vw,2rem)",fontWeight:800,
              color:k ? TXT(pal.sageT, dark) : TXT(pal.warmT, dark),
              lineHeight:1.45,overflowWrap:"anywhere"}}>{e}</span>
          </div>
        ))}
      </div>

      {/* THE ASK WAS A COACH BUBBLE, AND IT GAVE THE ROUND AWAY.
          Each round carried its own whispered line, "the left sides match up
          perfectly, now look at what is on the right", which names the column
          the answer turns on before the reader has looked at any of them: the
          three rounds were decided for you, one at a time, by a small floating
          message with no question in it. The pill says NAME THE CASE and the
          three buttons carry the three names, so what was missing was the ask
          itself. It is written here, once, in the reader's own words, and the
          only method it carries is the one the slide just taught: all three
          numbers, not two. Nothing in it changes between rounds, so nothing in
          it can leak which round this is. */}
      {!pick && (
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.3rem,4.6vw,1.5rem)",
          fontWeight:700,color:pal.ink,lineHeight:1.5,marginBottom:"0.75rem"}}>
          {tr(<>One crossing, no solution, or infinitely many? Compare all three numbers
          across, not just the two on the left.</>, <>Un incrocio, nessuna soluzione, o infinite? Confronta tutti e tre i numeri
          tra le due righe, non solo i due a sinistra.</>)}
        </div>
      )}

      <div style={{display:"grid",gap:"0.5rem",
        gridTemplateColumns:"repeat(auto-fit,minmax(min(155px, 100%), 1fr))"}}>
        {KEYS.map(({k,label})=>{
          const chosen = pick===k
          const isAnswer = pick && k===r.k
          const c = TONE[k], ct = TONET[k]
          return (
            <motion.button key={k} whileHover={pick?{}:{y:-3,scale:1.02}}
              whileTap={pick?{}:{scale:0.97}}
              animate={chosen && !right ? {x:[0,-7,7,-5,5,0]} : {x:0}}
              transition={chosen && !right ? {x:{duration:0.42}} : {}}
              onClick={()=>{ if(!pick){ setPick(k); playSound(k===r.k?"correct":"wrong") } }}
              disabled={!!pick}
              style={{minWidth:0,borderRadius:12,padding:"0.8rem 0.8rem",textAlign:"left",
                cursor:pick?"default":"pointer",
                display:"flex",alignItems:"center",gap:"0.6rem",
                border:`2px solid ${isAnswer?c:chosen?"#A32D2D":(pick?pal.bdr:`${c}88`)}`,
                background:isAnswer?(dark?`${c}26`:`${c}16`)
                  :chosen?(dark?"rgba(163,45,45,0.22)":"rgba(163,45,45,0.11)")
                  :(dark?"rgba(255,255,255,0.04)":"#fff"),
                opacity:pick&&!chosen&&!isAnswer?0.45:1,
                boxShadow:isAnswer?`0 6px 20px ${c}3a`:"none",
                fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:isAnswer?800:700,
                color:TXT(isAnswer?ct:chosen?"#A32D2D":pal.ink, dark),lineHeight:1.3}}>
              <span aria-hidden="true" style={{flexShrink:0,width:26,height:26,borderRadius:9,
                display:"flex",alignItems:"center",justifyContent:"center",
                fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
                background:isAnswer?c:chosen?"#A32D2D":`${c}1f`,
                border:`1.5px solid ${isAnswer?c:chosen?"#A32D2D":`${c}80`}`,
                color:TXT((isAnswer||chosen)?"#fff":ct, dark)}}>
                {isAnswer?"✓":chosen?"✗":""}
              </span>
              <span style={{minWidth:0}}>{label}</span>
            </motion.button>
          )
        })}
      </div>

      {pick && (
        <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}
          style={{marginTop:"0.85rem",borderRadius:12,padding:"0.9rem 0.95rem",
            border:`2px solid ${right?TONE[r.k]:"#A32D2D"}`,
            background:right?(dark?`${TONE[r.k]}18`:`${TONE[r.k]}0d`)
                            :(dark?"rgba(163,45,45,0.16)":"rgba(163,45,45,0.09)")}}>
          <Coach mood={right?"correct":"wrong"} size={34} showBubble autoSpeak dark={dark}
            key={`r${i}${pick}`}
            message={right
              ? tr("Yes. You read it off the numbers and never drew a line.", "Sì. L'hai letto dai numeri e non hai disegnato nessuna retta.")
              : tr(`Not that one. It is ${KEYS.find(x=>x.k===r.k).label.toLowerCase()}, and here is what gave it away.`, `Non quello. È ${KEYS.find(x=>x.k===r.k).label.toLowerCase()}, ed ecco che cosa lo tradiva.`)}/>
          {/* The reading that was chosen, answered on its own terms, before
              the tell says what the right one was. */}
          {!right && r.miss && r.miss[pick] && (
            <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.6,marginTop:"0.6rem",
              paddingLeft:"0.8rem",borderLeft:"4px solid #A32D2D"}}>
              {r.miss[pick]}
            </div>
          )}
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,
            color:pal.ink,lineHeight:1.65,marginTop:"0.6rem"}}>
            {r.tell}
          </div>
          <div style={{display:"flex",justifyContent:"center",marginTop:"0.85rem"}}>
            {!last ? (
              <motion.button data-hold="" whileHover={{y:-2,boxShadow:`0 8px 22px ${pal.warm}44`}}
                whileTap={{scale:0.97}}
                onClick={()=>{ setSettled(s=>[...s,i]); setI(i+1); setPick(null); playSound("tick") }}
                style={{padding:"0.72rem 1.8rem",borderRadius:12,border:"none",cursor:"pointer",
                  background:pal.warmF,color:"#fff",boxShadow:"0 4px 16px rgba(200,96,42,0.28)",
                  fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:800}}>
                {tr("Next pair →", "Coppia successiva →")}
              </motion.button>
            ) : !done ? (
              <motion.button data-hold="" whileHover={{y:-2,boxShadow:`0 8px 22px ${pal.sage}44`}}
                whileTap={{scale:0.97}}
                onClick={()=>{ setDone(true); onDone?.(); playSound("discover") }}
                style={{padding:"0.72rem 1.8rem",borderRadius:12,border:"none",cursor:"pointer",
                  background:pal.sageF,color:"#fff",boxShadow:`0 4px 16px ${pal.sage}47`,
                  fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:800}}>
                {tr("All three named →", "Tutti e tre nominati →")}
              </motion.button>
            ) : (
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:800,
                color:TXT(pal.sageT, dark),lineHeight:1.4,textAlign:"center"}}>
                {tr("Three pairs, three different answers, and not one line drawn.", "Tre coppie, tre risposte diverse, e nemmeno una retta disegnata.")}
              </div>
            )}
          </div>
        </motion.div>
      )}
    </div>
  )
}

// ── One case of a system, written down and drawn ─────────────────────────────
// Three outcomes, three cards, each one a real pair of equations rather than a
// pair of dials. The rearranged form sits under the original with its m and q
// called out in the same two colours they were named in above, and the picture
// is the same two equations plotted. A reader can point at the number that
// decides the case, which is the thing a slider never lets them do.
const CASE_W = 280, CASE_H = 190, CASE_PAD = 14
const CASE_XA = -3, CASE_XB = 5, CASE_YA = -3, CASE_YB = 6
const caseSx = x => CASE_PAD + (x - CASE_XA) / (CASE_XB - CASE_XA) * (CASE_W - 2*CASE_PAD)
const caseSy = y => (CASE_H - CASE_PAD) - (y - CASE_YA) / (CASE_YB - CASE_YA) * (CASE_H - 2*CASE_PAD)
// ax + by = c across the whole frame; b = 0 is a vertical line.
function caseLine(a, b, c) {
  if (b !== 0) return { x1:caseSx(CASE_XA), y1:caseSy((c - a*CASE_XA)/b),
                        x2:caseSx(CASE_XB), y2:caseSy((c - a*CASE_XB)/b) }
  if (a !== 0) { const xv = c/a
    return { x1:caseSx(xv), y1:caseSy(CASE_YA), x2:caseSx(xv), y2:caseSy(CASE_YB) } }
  return null
}

function CaseCard({ dark, tone, n, eqs, lines, cross, verdict, lead, why, scale, coach }) {
  const pal = P(dark)
  const TONE = { one:pal.sage, none:"#A32D2D", many:pal.sand }
  const TONET = { one:pal.sageT, none:"#A32D2D", many:pal.sandT }
  const col = TONE[tone], colT = TONET[tone]
  return (
    <motion.div initial={{opacity:0,y:10}} whileInView={{opacity:1,y:0}} viewport={{once:true,amount:0.2}}
      transition={{type:"spring",stiffness:260,damping:26}}
      style={{borderRadius:16,padding:"1rem 1.05rem",marginBottom:"0.9rem",
        border:`2.5px solid ${col}`,background:dark?`${col}14`:`${col}09`}}>

      <div style={{display:"flex",alignItems:"center",gap:"0.6rem",marginBottom:"0.7rem"}}>
        <span aria-hidden="true" style={{flexShrink:0,width:30,height:30,borderRadius:"50%",
          display:"flex",alignItems:"center",justifyContent:"center",
          background:col,color:"#fff",fontFamily:"'DM Mono',monospace",
          fontSize:"1.03rem",fontWeight:800}}>{n}</span>
        <span style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.55rem,5.6vw,2rem)",
          fontWeight:800,color:TXT(colT, dark),lineHeight:1.15}}>{verdict}</span>
      </div>

      {eqs.map(([from,to,mm,qq,c,ct],i)=>(
        <div key={i} style={{borderRadius:12,padding:"0.6rem 0.75rem",marginBottom:"0.45rem",
          border:`2px solid ${c}`,background:dark?"rgba(0,0,0,0.22)":"rgba(255,255,255,0.78)"}}>
          <div style={{display:"flex",alignItems:"baseline",gap:"0.55rem",flexWrap:"wrap"}}>
            <span style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.3rem,5vw,1.6rem)",
              fontWeight:800,color:pal.ink,lineHeight:1.2,overflowWrap:"anywhere"}}>{from}</span>
            <span aria-hidden="true" style={{fontFamily:"'DM Mono',monospace",
              fontSize:"1.03rem",color:pal.ink2}}>→</span>
            <span style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.3rem,5vw,1.6rem)",
              fontWeight:800,color:TXT(ct, dark),lineHeight:1.2,overflowWrap:"anywhere"}}>{to}</span>
          </div>
          <div style={{display:"flex",gap:"0.4rem",marginTop:"0.4rem",flexWrap:"wrap"}}>
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
              padding:"0.18rem 0.5rem",borderRadius:6,color:TXT(pal.warmT, dark),
              border:`1.5px solid ${pal.warm}`,background:dark?`${pal.warm}1a`:`${pal.warm}0d`}}>
              m = {mm}</span>
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
              padding:"0.18rem 0.5rem",borderRadius:6,color:TXT(pal.sageT, dark),
              border:`1.5px solid ${pal.sage}`,background:dark?`${pal.sage}1a`:`${pal.sage}0d`}}>
              q = {qq}</span>
          </div>
        </div>
      ))}

      {scale && (
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700,
          color:TXT(colT, dark),margin:"0.1rem 0 0.55rem",lineHeight:1.5,
          overflowWrap:"anywhere"}}>× {scale}</div>
      )}

      <svg role="img" viewBox={`0 0 ${CASE_W} ${CASE_H}`} width="100%"
        aria-label={tone==="one"
          ? tr("Two lines of different slope, crossing at one marked point.", "Due rette di pendenza diversa, che si incrociano in un punto segnato.")
          : tone==="none"
          ? tr("Two lines of the same slope running alongside each other and never touching.", "Due rette della stessa pendenza che corrono una accanto all'altra senza mai toccarsi.")
          : tr("Two lines lying exactly on top of each other, so only one is visible.", "Due rette esattamente sovrapposte, quindi se ne vede una sola.")}
        style={{display:"block",borderRadius:12,margin:"0.2rem 0 0.7rem",
          background:dark?"#0e0c08":"#f5f0e8"}}>
        {[-2,-1,1,2,3,4].map(v=>(
          <line key={`v${v}`} x1={caseSx(v)} y1={CASE_PAD} x2={caseSx(v)} y2={CASE_H-CASE_PAD}
            stroke={dark?"#2a241c":"#e6ded0"} strokeWidth={1}/>
        ))}
        {[-2,-1,1,2,3,4,5].map(v=>(
          <line key={`h${v}`} x1={CASE_PAD} y1={caseSy(v)} x2={CASE_W-CASE_PAD} y2={caseSy(v)}
            stroke={dark?"#2a241c":"#e6ded0"} strokeWidth={1}/>
        ))}
        <line x1={CASE_PAD} y1={caseSy(0)} x2={CASE_W-CASE_PAD} y2={caseSy(0)}
          stroke={dark?"#4a4036":"#c9bfae"} strokeWidth={1.6}/>
        <line x1={caseSx(0)} y1={CASE_PAD} x2={caseSx(0)} y2={CASE_H-CASE_PAD}
          stroke={dark?"#4a4036":"#c9bfae"} strokeWidth={1.6}/>
        {lines.map(([a,b,c,lc],i)=>{
          const L = caseLine(a,b,c)
          if(!L) return null
          // The second line of case 3 lies exactly on the first, so it is
          // drawn dashed and wider: one solid line under one dashed line
          // reads as two equations on one line, which is the whole case.
          const overlay = i && tone==="many"
          return <line key={i} x1={L.x1} y1={L.y1} x2={L.x2} y2={L.y2}
            stroke={lc} strokeWidth={overlay?3:3.6} strokeLinecap="butt"
            strokeDasharray={overlay ? "10 12" : undefined}/>
        })}
        {cross && (
          <>
            <circle cx={caseSx(cross.x)} cy={caseSy(cross.y)} r={8}
              fill={dark?"#0e0c08":"#f5f0e8"} stroke={col} strokeWidth={3}/>
            <circle cx={caseSx(cross.x)} cy={caseSy(cross.y)} r={3.4} fill={col}/>
          </>
        )}
      </svg>

      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.3rem,4.8vw,1.6rem)",
        fontWeight:700,color:TXT(colT, dark),lineHeight:1.4,marginBottom:"0.3rem"}}>{lead}</div>
      <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.72}}>{why}</div>
      {coach && (
        <div style={{marginTop:"0.7rem"}}>
          {/* A coach with a bubble and no voice is a caption wearing a face.
              Simone: "si leggono ma non si sente il coach pronunciarli, è
              inutile presentarli se il coach non li pronuncia." It speaks
              when its own card scrolls into view, so the three cards talk in
              the order they are read rather than all at once on mount. */}
          <Coach mood={tone==="none" ? "thinking" : "idle"} message={coach} size={34}
            showBubble={true} autoSpeak speakOnVisible dark={dark}/>
        </div>
      )}
    </motion.div>
  )
}

function Slide5({next, dark}) {
  const pal = P(dark)
  // ONE PAGE THAT GROWS DOWNWARD, as in Combinatorics. The panel and the
  // derivation that reads it off the coefficients are one continuous
  // stretch: there is nothing to finish between them, so there was nothing
  // for a Continue to be the reward for. What follows the question appears
  // when the question is answered.
  // The three rounds of Name the case gate the rest of the slide. Nothing
  // after them is reachable by scrolling past them.
  const [named, setNamed] = useState(false)

  // THE DIALS AND EVERYTHING THAT SERVED THEM LIVED HERE: a second line the
  // reader moved with two steppers, a running verdict, a set of outcomes
  // already seen, and a plotting frame shared with it. Moving a line until
  // it lands on another teaches the hand, not the eye: the reader never
  // reads a case, they hunt for one. Three written cases took its place, and
  // each one draws itself, so none of this is needed any more.

  return <>
    <SlideIntro dark={dark} beats={[
      { mood:"thinking", eyebrow:"Coach Pi",
        /* PI WAS SAYING THE SLIDE'S OWN LINE. "Two lines, four numbers,
           and only three things that can happen" is printed under the m and
           q cards, word for word. He says the thing the slide never states
           outright instead: a false line is a result, not a breakdown. */
        text:tr("When there is nothing to find, the algebra does not fail. It hands you something plainly false, and that is the answer.", "Quando non c'è niente da trovare, l'algebra non si inceppa. Ti consegna qualcosa di chiaramente falso, ed è quella la risposta.") },
    ]}/>
    <motion.div initial={{opacity:0,y:-8}} animate={{opacity:1,y:0}}>
      <SectionTitle dark={dark} accent={pal.warm} eyebrow={tr("Special cases", "Casi particolari")}>
        {tr(<>When the crossing<br/><span style={{color:pal.warmT}}>does not exist.</span></>, <>Quando l'incrocio<br/><span style={{color:pal.warmT}}>non esiste.</span></>)}
      </SectionTitle>
    </motion.div>
      {/* THE THREAD: opens from what the last slide left behind. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.24rem,4vw,1.34rem)",
        fontWeight:500,color:pal.ink,lineHeight:1.6,
        marginTop:"0.75rem",marginBottom:"1rem",
        padding:"0.85rem 1rem",borderRadius:14,
        borderLeft:`5px solid ${pal.sand}`,
        background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>
        {tr(<>Every system so far has crossed somewhere, and the method always landed on it. So here
        is the awkward question: what does elimination hand you when there is nothing to find?</>,
        <>Finora ogni sistema si incrociava da qualche parte, e il metodo ci arrivava sempre. Ecco quindi
        la domanda scomoda: che cosa ti consegna l'eliminazione quando non c'è niente da trovare?</>)}
      </div>

    {/* ──────────── PHASE 0: what a line is, then the three cases ──────────── */}
    {(
      <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}>
        {/* A LINE IS A LEAN AND A HEIGHT, AND BOTH ARE IN ax + by = c ALREADY.
            What stood here instead: two dials on the second line and an
            invitation to go and find all three outcomes. A reader moving m₂
            and q₂ until two lines overlap learns to make two lines overlap.
            They do not learn what m and q are, and they never see a case
            written down to look at. Simone: "più che comprendere veramente m
            e q, l'utente sta solo cercando di far combaciare due rette".
            So: the two numbers are named off a, b and c first, and then the
            three cases arrive as three concrete pairs of equations, each one
            large, coloured, and drawn. */}
        <div style={{borderRadius:16,padding:"1.1rem 1.05rem",marginBottom:"1rem",
          border:`2px solid ${pal.bdr}`,
          background:dark?"rgba(255,255,255,0.03)":"rgba(255,255,255,0.62)"}}>
          {/* "AN UNSLANTED LINE" NAMED THE WRONG EXCEPTION. An unslanted line
              is horizontal, y = q, and it goes into y = mx + q perfectly well
              with m = 0. The lines this form cannot hold are the vertical
              ones, where b = 0 and both m = −a / b and q = c / b fall over. */}
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
            letterSpacing:"0.1em",textTransform:"uppercase",color:pal.ink2,
            marginBottom:"0.7rem"}}>{tr("a line that is not vertical has exactly two numbers", "una retta non verticale ha esattamente due numeri")}</div>

          <div style={{textAlign:"center",fontFamily:"'Fraunces',serif",
            fontSize:"clamp(1.9rem,7.4vw,2.5rem)",fontWeight:800,lineHeight:1.2,
            color:pal.ink,marginBottom:"0.5rem"}}>
            <span style={{color:TXT(pal.warmT, dark)}}>a</span>x +{" "}
            <span style={{color:TXT(pal.sageT, dark)}}>b</span>y ={" "}
            <span style={{color:TXT(pal.sandT, dark)}}>c</span>
          </div>
          <div aria-hidden="true" style={{textAlign:"center",fontSize:"1.5rem",
            color:pal.ink2,lineHeight:1}}>↓</div>
          <div style={{textAlign:"center",fontFamily:"'Fraunces',serif",
            fontSize:"clamp(1.9rem,7.4vw,2.5rem)",fontWeight:800,lineHeight:1.2,
            color:pal.ink,marginTop:"0.3rem",marginBottom:"0.8rem"}}>
            y = <span style={{color:TXT(pal.warmT, dark)}}>m</span>x +{" "}
            <span style={{color:TXT(pal.sageT, dark)}}>q</span>
          </div>

          <div style={{display:"grid",gap:"0.55rem",
            gridTemplateColumns:"repeat(auto-fit,minmax(min(235px, 100%), 1fr))"}}>
            {/* "BIGGER M, STEEPER LINE" IS FALSE THE MOMENT M IS NEGATIVE,
                and the pair of cases under this card pits m = −2 against
                m = 1, where the steeper line is the one with the smaller m.
                What makes a line steep is its distance from zero, so that is
                what the card says. */}
            {[[pal.warm, pal.warmT, "m", "= −a / b", tr("the slope", "la pendenza"),
               tr("How steeply it climbs or falls. The further m sits from zero, the steeper the line.", "Quanto ripidamente sale o scende. Più m è lontano da zero, più la retta è ripida.")],
              [pal.sage, pal.sageT, "q", "= c / b", tr("the height", "l'altezza"),
               tr("Where it cuts the y-axis, and nothing else. The lines chapter writes this number b; here b is already standing in front of the y, so it goes by q on this page.", "Dove taglia l'asse y, e nient'altro. Il capitolo sulle rette chiama questo numero b; qui b sta già davanti alla y, quindi su questa pagina si chiama q.")]
            ].map(([c,ct,sym,formula,name,body])=>(
              <div key={sym} style={{minWidth:0,borderRadius:12,padding:"0.8rem 0.9rem",
                border:`2px solid ${c}`,background:dark?`${c}16`:`${c}0b`}}>
                <div style={{display:"flex",alignItems:"baseline",gap:"0.5rem",flexWrap:"wrap"}}>
                  <span style={{fontFamily:"'Fraunces',serif",fontSize:"2rem",fontWeight:800,
                    color:TXT(ct, dark),lineHeight:1}}>{sym}</span>
                  <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",fontWeight:800,
                    color:pal.ink,lineHeight:1.1}}>{formula}</span>
                </div>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
                  letterSpacing:"0.1em",textTransform:"uppercase",color:TXT(ct, dark),
                  margin:"0.35rem 0 0.15rem"}}>{name}</div>
                <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.55}}>{body}</div>
              </div>
            ))}
          </div>

          <div style={{marginTop:"0.85rem",fontFamily:"'Fraunces',serif",
            fontSize:"clamp(1.3rem,4.6vw,1.55rem)",fontWeight:700,color:pal.ink,lineHeight:1.5}}>
            {tr(<>Two lines, four numbers. Everything that can happen to a system is
            decided by <span style={{color:TXT(pal.warmT, dark)}}>m</span> and{" "}
            <span style={{color:TXT(pal.sageT, dark)}}>q</span>, and there are
            only three ways it can go.</>, <>Due rette, quattro numeri. Tutto ciò che può succedere a un sistema lo
            decidono <span style={{color:TXT(pal.warmT, dark)}}>m</span> e{" "}
            <span style={{color:TXT(pal.sageT, dark)}}>q</span>, e ci sono
            solo tre modi in cui può andare.</>)}
          </div>
        </div>

        {/* THE THREE WORKED CASES USED TO STAND HERE, BEFORE THE
            EXERCISE THAT ASKS THE READER TO TELL THE THREE CASES APART.
            Four hundred and fifty words of reading, and the last of them
            hands over the answer to the thing you are about to be asked.
            They are below the exercise now: name the case from the two
            equations first, and the worked version of all three waits
            underneath as the thing to check yourself against. The order is
            the one the home page promises, the problem before the method,
            and nothing is lost: the three cards are the same three cards. */}
        <NameTheCase dark={dark} onDone={()=>setNamed(true)}/>


      </motion.div>
    )}

    {/* ──────────── PHASE 1: the test, done on numbers you can see ──────────
        WHAT WAS HERE AND IS GONE. Two blocks of subscript algebra: a chain
        rewriting −a₁/b₁ = −a₂/b₂ four ways down to a₁b₂ − a₂b₁ = 0, and a
        six-numbers table stating all three outcomes in those letters twice
        over, once as products and once as ratios. Simone: "tutte queste
        spiegazioni in cui utilizzi a1, b2, c3 ... devi riscriverle
        completamente senza nessun riferimento, piuttosto se vuoi parlare di
        qualcosa mostra l'esempio e riferisciti a quello."
        He is right that nobody carries a₁ and b₂ in their head while
        reading. The test is a cross-multiplication on four numbers you are
        looking at, so it is shown on four numbers you are looking at. */}
    {named && (
      <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}>
        <StageMark dark={dark} accent={pal.warm}>{tr("Do it in your head", "Fallo a mente")}</StageMark>

        <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.45rem,5.6vw,1.85rem)",
          fontWeight:800,color:pal.ink,lineHeight:1.3,letterSpacing:"-0.015em",
          marginBottom:"0.6rem"}}>
          {tr(<>You just did it by spotting a multiple. Here is the same check as
          <span style={{color:TXT(pal.warmT, dark)}}> one subtraction.</span></>, <>L'hai appena fatto individuando un multiplo. Ecco lo stesso controllo come
          <span style={{color:TXT(pal.warmT, dark)}}> una sola sottrazione.</span></>)}
        </div>
        {/* WHY BOTHER, FIRST. The block opened on how to cross-multiply
            and never said what it buys, so Simone read the whole thing as
            ceremony: "la reputo parecchio inutile". Comparing two slopes
            means comparing two fractions, which is two divisions and a
            common denominator. Crossing the columns is the same comparison
            with the division already done, and the number it produces is
            the one the next slide gives a name to. */}
        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75,marginBottom:"1rem"}}>
          {tr(<>Comparing two slopes means comparing two fractions, and fractions are where mistakes
          live. Cross the columns instead and the same comparison is{" "}
          <b style={{color:TXT(pal.warmT, dark)}}>one subtraction</b>, with no division anywhere
          in it.</>, <>Confrontare due pendenze vuol dire confrontare due frazioni, e le frazioni sono dove vivono
          gli errori. Incrocia invece le colonne e lo stesso confronto è{" "}
          <b style={{color:TXT(pal.warmT, dark)}}>una sola sottrazione</b>, senza nessuna divisione
          da nessuna parte.</>)}
        </div>

        {/* THE CROSS, DRAWN, ON ONE CONCRETE PAIR. */}
        <div style={{borderRadius:16,padding:"1.05rem 1.05rem",marginBottom:"1rem",
          border:`2.5px solid ${pal.warm}`,background:dark?`${pal.warm}14`:`${pal.warm}09`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
            letterSpacing:"0.1em",textTransform:"uppercase",color:TXT(pal.warmT, dark),
            marginBottom:"0.6rem"}}>{tr("cross the x column with the y column", "incrocia la colonna x con la colonna y")}</div>

          {[["(1)", "2x", "+ 3y", "= 7", pal.warm, pal.warmT],
            ["(2)", "4x", "+ 5y", "= 9", pal.sage, pal.sageT]].map(([tag,xs,ys,rhs,c,ct])=>(
            <div key={tag} style={{display:"flex",alignItems:"baseline",gap:"0.45rem",
              flexWrap:"wrap",marginBottom:"0.3rem"}}>
              <span style={{flexShrink:0,fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
                fontWeight:800,color:pal.ink2}}>{tag}</span>
              <span style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.45rem,5.8vw,1.9rem)",
                fontWeight:800,color:TXT(pal.warmT, dark),lineHeight:1.4}}>{xs}</span>
              <span style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.45rem,5.8vw,1.9rem)",
                fontWeight:800,color:TXT(pal.sageT, dark),lineHeight:1.4}}>{ys}</span>
              <span style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.45rem,5.8vw,1.9rem)",
                fontWeight:800,color:pal.ink2,lineHeight:1.4}}>{rhs}</span>
            </div>
          ))}

          <div style={{textAlign:"center",margin:"0.8rem 0 0.5rem"}}>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.6rem,6.4vw,2.1rem)",
              fontWeight:800,color:pal.ink,lineHeight:1.35,overflowWrap:"anywhere"}}>
              <span style={{color:TXT(pal.warmT, dark)}}>2</span>·
              <span style={{color:TXT(pal.sageT, dark)}}>5</span> −{" "}
              <span style={{color:TXT(pal.sageT, dark)}}>4</span>·
              <span style={{color:TXT(pal.warmT, dark)}}>3</span> ={" "}
              <span style={{color:TXT(pal.sandT, dark)}}>10 − 12</span> ={" "}
              <b style={{color:TXT(pal.sandT, dark)}}>−2</b>
            </div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",color:pal.ink2,
              letterSpacing:"0.06em",marginTop:"0.2rem"}}>
              {tr("first x times second y, minus second x times first y", "prima x per seconda y, meno seconda x per prima y")}
            </div>
          </div>

          <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.72}}>
            {tr(<><b style={{color:TXT(pal.sandT, dark)}}>Not zero</b>, so the slopes differ and the
            lines cross. Zero would mean the slopes match, and then only the constant term
            decides between the other two cases.</>, <><b style={{color:TXT(pal.sandT, dark)}}>Non zero</b>, quindi le pendenze sono diverse e le
            rette si incrociano. Zero vorrebbe dire che le pendenze coincidono, e allora solo il termine noto
            decide tra gli altri due casi.</>)}
          </div>
        </div>

        {/* THE THREE OUTCOMES, AS THE TWO QUESTIONS THAT PRODUCE THEM. */}
        <div style={{borderRadius:16,padding:"1.05rem 1.05rem",marginBottom:"1rem",
          border:`2px solid ${pal.bdr}`,
          background:dark?"rgba(255,255,255,0.03)":"rgba(255,255,255,0.66)"}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
            letterSpacing:"0.1em",textTransform:"uppercase",color:pal.ink2,
            marginBottom:"0.7rem"}}>{tr("two questions, in this order", "due domande, in quest'ordine")}</div>
          {[["1", pal.warm, pal.warmT, tr("Does the cross come out zero?", "L'incrocio viene zero?"),
             tr("No, and you are done: the lines cross exactly once. Yes, and you are in one of the other two.", "No, e hai finito: le rette si incrociano esattamente una volta. Sì, e sei in uno degli altri due.")],
            ["2", pal.sand, pal.sandT, tr("Does the constant term carry the same multiple?", "Il termine noto porta lo stesso multiplo?"),
             tr("Yes, and the second equation is the first one rewritten: infinitely many. No, and the lines run alongside for ever: none.", "Sì, e la seconda equazione è la prima riscritta: infinite. No, e le rette corrono affiancate per sempre: nessuna.")]
          ].map(([n,c,ct,q,a])=>(
            <div key={n} style={{display:"flex",gap:"0.75rem",alignItems:"flex-start",
              padding:"0.6rem 0",borderBottom:n==="1"?`1px dashed ${pal.bdr}`:"none"}}>
              <span aria-hidden="true" style={{flexShrink:0,width:28,height:28,borderRadius:"50%",
                display:"flex",alignItems:"center",justifyContent:"center",background:c,
                color:"#fff",fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
                fontWeight:800}}>{n}</span>
              <span style={{minWidth:0}}>
                <span style={{display:"block",fontFamily:"'Fraunces',serif",
                  fontSize:"clamp(1.3rem,5vw,1.55rem)",fontWeight:800,color:TXT(ct, dark),
                  lineHeight:1.3}}>{q}</span>
                <span style={{display:"block",fontSize:"1.2rem",color:pal.ink,
                  lineHeight:1.65,marginTop:"0.2rem"}}>{a}</span>
              </span>
            </div>
          ))}
        </div>

        <LevelBadge dark={dark} label={tr("Cross the columns. Zero means the slopes match.", "Incrocia le colonne. Zero vuol dire che le pendenze coincidono.")}/>
        <Next dark={dark} onClick={next} label={tr("The three cases, worked →", "I tre casi, svolti →")}/>
      </motion.div>
    )}
  </>
}

// The second diagonal's hue. Deliberately NOT one of the three chapter
// accents: on this one figure warm and sage already mean "equation (1)" and
// "equation (2)", and a band that reused either of them would make the same
// colour say two things at once on the only figure whose job is to say
// which letter is which.
const DIAG2 = "#7b5ea7"

// ── S6: The determinant ──────────────────────────────────────────────────────
// WHAT CHANGED AND WHY.
//
//  · The slide used to open by asking the reader to notice that 6x + 2y = 7
//    is almost twice 3x + y = 5, then derive ad − bc from equal slopes. The
//    previous slide now builds a₁b₂ − a₂b₁ in front of the reader, from the
//    need for it, with both lines on screen. Doing it twice is worse than
//    doing it once: this slide starts from the number already in hand.
//
//  · "a,b are the coefficients of (1) · c,d are the coefficients of (2)" was
//    a 1.12rem grey monospace caption under a 2.55rem formula. Simone: "la
//    parte più importante che sarebbe quali sono a, b, c e d è spiegato in
//    questa minuscola scritta in grigio, invece devi presentarlo benissimo".
//    It is now the opening: the matrix drawn with its brackets, the two
//    diagonals struck through it in the two colours the formula uses, and
//    each letter named at full size.
//
//  · The parallelogram playground arrived with no statement of what it was
//    for: "devi rendere molto più chiara tutta questa spiegazione a
//    cominciare da cosa si sta facendo esattamente tramite il playground da
//    un punto di vista matematico". The claim is now made BEFORE the dials,
//    so moving them is checking something rather than wiggling something.
//
//  · And the wall at the end: "non devi fare sperimentare all'utente cose a
//    caso che non capisce e alla fine dargli una pagina piena di
//    spiegazioni, queste spiegazioni le devi migliorare e presentare nei
//    momenti opportuni". Four separate lessons were stacked on one screen
//    after the playground. Each now sits where it is earned: why flattening
//    always lands on exactly zero, immediately after the reader flattens it;
//    why ad − bc and no other combination measures that patch, on the page
//    with the dissection; and what a flat determinant costs, as the question
//    that closes the slide.
//
// DetPair, the two drawn systems that used to sit here, went with the slope
// derivation. The live panel on the previous slide draws the same two cases
// and lets the reader move between them.
function Slide5B({next, dark}) {
  const pal = P(dark)
  // ONE CASE PER PRESS. The naming exercise is on the slide before and
  // these three are the worked version to check yourself against, which is
  // not a reason to lay all three of them down at once: three pictures,
  // three verdicts and three explanations arriving together is the shape
  // Simone keeps naming, "non che deve cliccare un tasto per vedere una
  // cosa ma sotto al tasto gia compaiono un mucchio di altre cose, no. devi
  // dare tempo all'utente di vedere ogni cosa nel modo migliore". Each case
  // changes exactly one thing about the one before it, so each one waits
  // until the reader has had the one before. The closing rule is the fourth
  // stage, because a rule for calling three cases is worth nothing until
  // all three have been seen.
  const [seen, setSeen] = useState(1)
  const named = seen >= 4
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  return <>
    <SlideIntro dark={dark} beats={[
      {mood:"thinking",eyebrow:"Coach Pi",
       text:tr("Two lines have only three ways to behave, and the slopes tell you which one before you solve a thing.", "Due rette hanno solo tre modi di comportarsi, e le pendenze ti dicono quale prima che tu risolva qualunque cosa.")},
    ]}/>
    <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
      letterSpacing:"0.1em",textTransform:"uppercase",color:TXT(pal.sand, dark),marginBottom:"0.3rem"}}>
      {tr("The three cases, worked", "I tre casi, svolti")}
    </div>
        {/* AND HERE THEY ARE, after the naming. Same three cards: a case
            you can read is a case you can recall, and now it is a case you
            have already had to call. */}
        <CaseCard dark={dark} tone="one" n="1"
          eqs={[["2x + y = 4","y = −2x + 4","−2","4",pal.warm,pal.warmT],
                ["x − y = 2","y = x − 2","1","−2",pal.sage,pal.sageT]]}
          lines={[[2,1,4,pal.warm],[1,-1,2,pal.sage]]}
          cross={{x:2,y:0}}
          verdict={tr("One crossing", "Un incrocio")}
          lead={tr(<>The slopes are <b>different</b>.</>, <>Le pendenze sono <b>diverse</b>.</>)}
          why={tr(<>One climbs, the other falls. Two lines of different slope are closing on
            each other, and nothing can stop them meeting. They meet once, at{" "}
            <b>(2, 0)</b>, and never again.</>, <>Una sale, l'altra scende. Due rette di pendenza diversa si stanno avvicinando
            l'una all'altra, e niente può impedire che si incontrino. Si incontrano una volta, in{" "}
            <b>(2, 0)</b>, e mai più.</>)}
          coach={tr("Put x = 2 and y = 0 into both equations. Both come out true, and no other pair does.", "Metti x = 2 e y = 0 in entrambe le equazioni. Vengono vere tutte e due, e nessun'altra coppia lo fa.")}/>

        <MoreHere dark={dark} accent={pal.warm} done={seen>=2} step={1} of={4}
          onClick={()=>setSeen(s=>Math.max(s,2))}>{tr("The second case, where the two never meet", "Il secondo caso, dove le due non si incontrano mai")}</MoreHere>
        {seen>=2 && <>
        <CaseCard dark={dark} tone="none" n="2"
          eqs={[["2x + y = 4","y = −2x + 4","−2","4",pal.warm,pal.warmT],
                ["4x + 2y = 12","y = −2x + 6","−2","6","#A32D2D","#A32D2D"]]}
          lines={[[2,1,4,pal.warm],[4,2,12,"#A32D2D"]]}
          cross={null}
          verdict={tr("No solution", "Nessuna soluzione")}
          lead={tr(<>Same slope, <b>different height</b>.</>, <>Stessa pendenza, <b>altezza diversa</b>.</>)}
          why={tr(<>Both fall at exactly the same rate, so the gap between them never closes: it is
            the same gap at x = 0 and at x = a million. Railway tracks. There is no pair (x, y)
            that sits on both.</>, <>Scendono entrambe esattamente con la stessa rapidità, quindi la distanza tra loro non si chiude mai: è
            la stessa distanza in x = 0 e in x = un milione. Binari del treno. Non c'è nessuna coppia (x, y)
            che stia su tutte e due.</>)}
          coach={tr("Try to force it: double the first equation and you get 4x + 2y = 8, against 4x + 2y = 12. The same thing cannot be 8 and 12.", "Prova a forzarlo: raddoppia la prima equazione e ottieni 4x + 2y = 8, contro 4x + 2y = 12. La stessa cosa non può valere 8 e 12.")}/>

        <MoreHere dark={dark} accent={pal.sand} done={seen>=3} step={2} of={4}
          onClick={()=>setSeen(s=>Math.max(s,3))}>{tr("The third case, where there is only one line", "Il terzo caso, dove c'è una sola retta")}</MoreHere>
        {seen>=3 && <>
        <CaseCard dark={dark} tone="many" n="3"
          eqs={[["2x + y = 4","y = −2x + 4","−2","4",pal.warm,pal.warmT],
                ["4x + 2y = 8","y = −2x + 4","−2","4",pal.sand,pal.sandT]]}
          lines={[[2,1,4,pal.warm],[4,2,8,pal.sand]]}
          cross={null}
          scale={tr("every number of (2) is (1) doubled: 2→4, 1→2, 4→8", "ogni numero della (2) è quello della (1) raddoppiato: 2→4, 1→2, 4→8")}
          verdict={tr("Infinitely many", "Infinite soluzioni")}
          lead={tr(<>Same slope, <b>same height</b>.</>, <>Stessa pendenza, <b>stessa altezza</b>.</>)}
          why={tr(<>Divide the second equation through by 2 and the first one comes back. It was
            never a second line. One line, written out twice, and every point on it solves both
            equations at once.</>, <>Dividi tutta la seconda equazione per 2 e torna la prima. Non è mai stata
            una seconda retta. Una retta, scritta due volte, e ogni suo punto risolve entrambe le
            equazioni insieme.</>)}
          coach={tr("Pick any x you like, work out y from the first equation, then check it in the second. It will hold. Every single time.", "Scegli una x qualsiasi, ricava y dalla prima equazione, poi controllala nella seconda. Reggerà. Ogni singola volta.")}/>

        <MoreHere dark={dark} accent={pal.sage} done={seen>=4} step={3} of={4}
          onClick={()=>setSeen(s=>Math.max(s,4))}>{tr("Name the case from the numbers alone", "Dai un nome al caso solo dai numeri")}</MoreHere>
        {/* This card tells the reader exactly how to call the three cases,
            and it used to sit open directly beneath the quiz that asks them
            to call three cases. It waits for the quiz, which is where a
            closing rule belongs. */}
        {named&&<div className="kaus-cardx" style={{borderRadius:16,padding:"0.95rem 1.1rem",marginBottom:"0.9rem",
          borderLeft:`5px solid ${pal.sand}`,
          background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
            letterSpacing:"0.1em",textTransform:"uppercase",color:TXT(pal.sandT, dark),
            marginBottom:"0.45rem"}}>{tr("read it without rearranging", "leggilo senza riordinare")}</div>
          <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75}}>
            {tr(<>Case 3 gave it away. Compare the two equations number by number: if{" "}
            <b style={{color:TXT(pal.sandT, dark)}}>all three</b> carry the same multiple it is
            one line, and if the x and y numbers carry it but the{" "}
            <b style={{color:"#A32D2D"}}>constant term does not</b>, they are parallel.</>, <>Il caso 3 l'ha tradito. Confronta le due equazioni numero per numero: se{" "}
            <b style={{color:TXT(pal.sandT, dark)}}>tutti e tre</b> portano lo stesso multiplo è
            una sola retta, e se lo portano i numeri di x e y ma il{" "}
            <b style={{color:"#A32D2D"}}>termine noto no</b>, sono parallele.</>)}
          </div>
        </div>}
        </>}
        </>}
    <Next dark={dark} onClick={next} label={tr("One subtraction decides it →", "Lo decide una sottrazione →")}/>
  </>
}

function Slide6({next, dark}) {
  const pal = P(dark)
  // ONE PAGE THAT GROWS DOWNWARD, as in Combinatorics. The name, the
  // letters and the playground are one continuous stretch with nothing to
  // finish between them. Flattening the plane is the thing the reader
  // does, and it opens everything after it.
  const [phase, setPhase] = useState(0)

  // Phase 1. Both coefficients of row (2) are the reader's, over a range
  // where exactly two settings make the rows proportional: (2, 3) and
  // (4, 6). det is live, and so is the parallelogram the rows span.
  const C_MIN=1, C_MAX=4, D_MIN=1, D_MAX=6
  // c=1, d=1 gave det = -1: the smallest non-zero area there is, wearing a
  // minus sign, in a sliver the eye cannot measure, on the slide whose whole
  // claim is that this number is an area. (1, 5) opens on det = 7 and a
  // patch big enough to count, and the flat case is still two drags away.
  const [cVal, setCVal] = useState(1)
  const [dVal, setDVal] = useState(5)
  const [flat, setFlat] = useState(false)
  // Flattening the plane is what earns the rest of the page. Phases 2 and
  // 3 are one continuous stretch of reading, so they arrive together.
  useEffect(()=>{ if(flat) setPhase(p=>Math.max(p,3)) },[flat])
  // The pair that first flattened it, frozen: the dials stay live after the
  // reveal, so the argument below must not read their current position.
  const [flatPair, setFlatPair] = useState(null)
  const [singDone, setSingDone] = useState(false)
  const correctRef = useRef(-1)
  const wrongRef = useRef(-1)

  const a=2, b=3                        // row (1) of A is 2  3
  const det_live = a*dVal - b*cVal
  const det_color = det_live===0 ? "#A32D2D" : pal.sage
  const fc = flatPair ? flatPair.c : 4
  const fd = flatPair ? flatPair.d : 6
  const fk = fc/a

  // piPresence RETURNS ITS OWN TEARDOWN, which is why both branches return
  // it directly. A third `return ()=>piSilence()` sat under them and was
  // unreachable: dead since the two branches were written, and misleading,
  // because it reads as though the cleanup lived there rather than inside
  // the value the branch above already returned. See CoachOverlay.jsx.
  useEffect(()=>{
    if(phase<2) return piPresence("exploring", 9000)
    return piPresence("thinking_aloud", 5000)
  },[phase])

  useEffect(()=>{
    if(det_live===0 && !flat){
      setFlat(true); setFlatPair({c:cVal,d:dVal}); playSound("discover")
    }
  },[phase, det_live, flat, cVal, dVal])

  return <>
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        /* The coach cannot credit the reader with having built the number
           either, so it points at where the number is already sitting. */
        text:tr("This number is already hiding inside the slope test. Now it gets its name, and a meaning you can see.", "Questo numero si nasconde già dentro il test delle pendenze. Ora riceve il suo nome, e un significato che puoi vedere.") },
    ]}/>
    <motion.div initial={{opacity:0,y:-8}} animate={{opacity:1,y:0}}>
      {/* "THE NUMBER YOU ALREADY INVENTED" HAD NOTHING LEFT HOLDING IT UP.
          The opener under it now says only that the slope test is one
          subtraction on four numbers and that the subtraction has a name,
          and it says nothing the reader built, which it cannot: a reader who
          has tapped nothing invented nothing. The heading is the thing the
          opener does claim. */}
      <SectionTitle dark={dark} accent={pal.sage} eyebrow={tr("The determinant", "Il determinante")}>
        {tr(<>Four numbers,<br/><span style={{color:pal.sageT}}>one subtraction.</span></>, <>Quattro numeri,<br/><span style={{color:pal.sageT}}>una sottrazione.</span></>)}
      </SectionTitle>
    </motion.div>
      {/* THE THREAD: opens from what the last slide left behind. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.24rem,4vw,1.34rem)",
        fontWeight:500,color:pal.ink,lineHeight:1.6,
        marginTop:"0.75rem",marginBottom:"1rem",
        padding:"0.85rem 1rem",borderRadius:14,
        borderLeft:`5px solid ${pal.sand}`,
        background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>
        {/* The two sentences after this hand-off say the rest of it twice
            over: "the slopes are settled by the four numbers already
            sitting in front of x and y", then "the answer tells you which
            of the three cases you are in before you have solved anything".
            The hand-off keeps the charge against the old method and hands
            over. */}
        {tr(<>You can now tell the three cases apart by solving and watching it go wrong. That is a
        slow way to find out.</>,
        <>Adesso sai distinguere i tre casi risolvendo e guardando dove va storto. È un
        modo lento di scoprirlo.</>)}
      </div>

    {/* ──────────────────── PHASE 0: the name and the letters ─────────────── */}
    {(
      <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}>
        {/* THE OPENING NAMED THE QUANTITY IN SUBSCRIPTS before saying
            anything, which asks the reader to recall four symbols from the
            slide before. Simone: "non me la puoi iniziare così, ti ho detto
            che a1,2 e b1,2 non li voglio vedere più." It opens on what the
            cross actually was instead, and the name arrives after. */}
        {/* "ONE SUBTRACTION DECIDED WHETHER TWO LINES COULD CROSS" credited
            the reader with a subtraction. What the slope test puts on screen
            first is a pair of m values, and the cross-multiplication arrives
            later, so the line is stated as the standing fact it is rather
            than as something that already happened. */}
        {/* THREE PARAGRAPHS IN A ROW SAID THE SAME SENTENCE. The lead above
            said the case is already decided by four numbers before any
            solving; this one said one subtraction on four numbers settles
            it; and the one under it said strip the letters, cross, subtract
            and you know before solving. A reader meets the claim three
            times and the definition once. Now it is said once, with the
            slope link and the name both inside it. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.4rem,5.4vw,1.75rem)",
          fontWeight:800,color:pal.ink,lineHeight:1.35,marginBottom:"0.6rem"}}>
          {tr(<>Whether two lines can cross is settled by their slopes, and the slopes are settled by
          the four numbers already sitting in front of x and y.</>,
          <>Se due rette possono incrociarsi lo decidono le loro pendenze, e le pendenze le decidono
          i quattro numeri che stanno già davanti a x e y.</>)}
        </div>
        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.8,marginBottom:"0.9rem"}}>
          {tr(<>Cross those four, subtract, and the answer tells you which of the three cases you are
          in before you have solved anything. That subtraction is called the{" "}
          <b style={{color:TXT(pal.sageT, dark)}}>determinant</b>, and people who have never
          seen a system of equations use it every day.</>,
          <>Incrocia quei quattro, sottrai, e la risposta ti dice in quale dei tre casi sei
          prima di aver risolto qualunque cosa. Quella sottrazione si chiama{" "}
          <b style={{color:TXT(pal.sageT, dark)}}>determinante</b>, e persone che non hanno mai
          visto un sistema di equazioni la usano ogni giorno.</>)}
        </div>

        {/* THE FIGURE THAT USED TO BE A GREY CAPTION. Which letter is which
            is the one thing a reader must not have to guess at, so it is
            drawn: the matrix with its brackets, and the two diagonals
            struck through it in the colours the formula below uses. */}
        <div style={{borderRadius:16,padding:"1.1rem 1rem 1rem",marginBottom:"0.9rem",
          border:`2px solid ${pal.sage}`,background:dark?`${pal.sage}12`:`${pal.sage}08`}}>
          <svg role="img" aria-label={tr("A two by two matrix in square brackets. The top row is a and b, the bottom row is c and d. A stroke runs through a and d from top left to bottom right, and another runs through b and c from top right to bottom left.", "Una matrice due per due tra parentesi quadre. La riga in alto è a e b, quella in basso è c e d. Un tratto passa per a e d dall'alto a sinistra al basso a destra, e un altro passa per b e c dall'alto a destra al basso a sinistra.")}
            viewBox="0 0 190 132" style={{width:"100%",maxWidth:260,height:"auto",
            display:"block",margin:"0 auto 0.7rem"}}>
            <line x1={44} y1={34} x2={148} y2={110} stroke={pal.sand} strokeWidth={14}
              strokeLinecap="round" opacity={dark?0.52:0.44}/>
            <line x1={148} y1={34} x2={44} y2={110} stroke={DIAG2} strokeWidth={14}
              strokeLinecap="round" opacity={dark?0.46:0.34}/>
            <path d="M34 10 L20 10 L20 122 L34 122" fill="none" stroke={pal.ink2}
              strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"/>
            <path d="M158 10 L172 10 L172 122 L158 122" fill="none" stroke={pal.ink2}
              strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"/>
            {[["a",60,44,pal.warmT],["b",132,44,pal.warmT],
              ["c",60,100,pal.sageT],["d",132,100,pal.sageT]].map(([t,x,y,hue])=>(
              <text key={t} x={x} y={y} textAnchor="middle" dominantBaseline="middle"
                fontFamily="Fraunces, serif" fontSize="38" fontWeight="800"
                fill={TXT(hue, dark)}>{t}</text>
            ))}
          </svg>

          {/* The two struck-through diagonals, named, so the colours in the
              formula under them are not a thing to work out. */}
          <div style={{display:"flex",justifyContent:"center",gap:"0.5rem",flexWrap:"wrap",
            marginBottom:"0.7rem"}}>
            {[{g:"↘", t:tr("a then d", "a poi d"), col:pal.sand, colT:pal.sandT},
              {g:"↙", t:tr("b then c", "b poi c"), col:DIAG2, colT:DIAG2}].map(({g,t,col,colT})=>(
              <span key={t} style={{display:"inline-flex",alignItems:"center",gap:"0.35rem",
                borderRadius:999,padding:"0.25rem 0.75rem",
                border:`2px solid ${col}`,background:dark?`${col}22`:`${col}14`,
                fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
                color:TXT(colT, dark)}}>
                <span aria-hidden="true" style={{fontSize:"1.12rem"}}>{g}</span>{t}
              </span>
            ))}
          </div>
          <div style={{textAlign:"center",fontFamily:"'Fraunces',serif",
            fontSize:"clamp(2rem,9vw,2.7rem)",fontWeight:800,letterSpacing:"-0.02em",
            lineHeight:1.2,color:pal.ink,marginBottom:"0.2rem"}}>
            det = <span style={{color:TXT(pal.sandT, dark)}}>ad</span>
            {" "}−{" "}
            <span style={{color:TXT(DIAG2, dark)}}>bc</span>
          </div>
          <div style={{textAlign:"left",fontSize:"1.3rem",color:pal.ink,lineHeight:1.65,
            marginBottom:"0.85rem"}}>
            {tr(<>One diagonal multiplied, minus the other. The letters keep their equation’s colour,
            the two bands carry the two products.</>,
            <>Una diagonale moltiplicata, meno l'altra. Le lettere tengono il colore della loro equazione,
            le due fasce portano i due prodotti.</>)}
          </div>

          {/* THE CALLBACK POINTED AT A POSITION, "the same thing you found
              last slide", which tells a reader who arrived here by any other
              route nothing at all. It names the idea instead, and the idea
              is the only thing the callback was ever carrying. */}
          <div style={{marginTop:"0.8rem",fontSize:"1.3rem",color:pal.ink,lineHeight:1.75}}>
            {tr(<>No right-hand side appears anywhere in it, which is the same thing the slope test
            says: this number sees the slopes and never the constants.</>,
            <>Non c'è nessun secondo membro da nessuna parte, che è la stessa cosa che dice il test delle
            pendenze: questo numero vede le pendenze e mai i termini noti.</>)}
          </div>
        </div>

      </motion.div>
    )}

    {/* ─────────────── PHASE 1: the claim, then the playground ─────────────── */}
    {(
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}>
        {/* THE CLAIM BEFORE THE DIALS. A playground with no statement
            attached to it is a reader moving sliders to see what happens,
            which teaches nothing in particular. With the claim stated, every
            move is a test of it. */}
        <div className="kaus-cardx" style={{borderRadius:16,padding:"1rem 1.1rem",marginBottom:"0.9rem",
          border:`2px solid ${pal.sand}`,background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
            letterSpacing:"0.1em",textTransform:"uppercase",color:pal.sandT,
            marginBottom:"0.45rem"}}>{tr("the claim you are about to test", "l'affermazione che stai per mettere alla prova")}</div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.45rem,5.8vw,1.85rem)",
            fontWeight:800,color:pal.ink,lineHeight:1.3,letterSpacing:"-0.015em",
            marginBottom:"0.7rem"}}>
            {tr(<>ad − bc is an <span style={{color:pal.sandT}}>area</span>.</>, <>ad − bc è un'<span style={{color:pal.sandT}}>area</span>.</>)}
          </div>
          {/* The claim and the business about the sign are two different
              things to hold, and a reader who is still building the
              parallelogram in their head loses the second one. Two
              sentences, two lines. */}
          <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.8}}>
            {tr(<>Take the two rows of the grid and read each as an arrow from the origin:{" "}
            <b style={{color:pal.warmT}}>(a, b)</b> and <b style={{color:pal.sageT}}>(c, d)</b>.
            Two arrows sweep out a parallelogram, and the claim is that{" "}
            <b style={{color:pal.sandT}}>ad − bc counts the grid squares it covers</b>, give or
            take a minus sign.</>,
            <>Prendi le due righe della griglia e leggi ciascuna come una freccia dall'origine:{" "}
            <b style={{color:pal.warmT}}>(a, b)</b> e <b style={{color:pal.sageT}}>(c, d)</b>.
            Due frecce descrivono un parallelogramma, e l'affermazione è che{" "}
            <b style={{color:pal.sandT}}>ad − bc conta i quadretti che copre</b>, a meno
            di un segno meno.</>)}
          </div>
          <div style={{marginTop:"0.45rem",fontSize:"1.3rem",color:pal.ink,lineHeight:1.8}}>
            {tr(<>That minus sign only records which arrow you took first. The size is the area,
            the sign is the order. Watch both.</>,
            <>Quel segno meno registra solo quale freccia hai preso per prima. La grandezza è l'area,
            il segno è l'ordine. Guardali entrambi.</>)}
          </div>
          <div style={{marginTop:"0.6rem",fontSize:"1.3rem",color:pal.ink,lineHeight:1.75}}>
            {tr(<>Row (1) is nailed at <b style={{color:pal.warmT}}>2, 3</b>. Move row (2) and watch
            three things at once: the shape, the number, and the two ratios underneath. The
            question worth chasing is what the shape does when the ratios agree.</>,
            <>La riga (1) è fissata a <b style={{color:pal.warmT}}>2, 3</b>. Muovi la riga (2) e guarda
            tre cose insieme: la forma, il numero, e i due rapporti sotto. La
            domanda che vale la pena inseguire è che cosa fa la forma quando i rapporti coincidono.</>)}
          </div>
        </div>

        <div className="sys-detgrid"
          style={{display:"grid",gap:"1rem",alignItems:"center",
          background:dark?"#0e0c08":"#faf7f2",
          border:`2px solid ${det_color}`,borderRadius:16,padding:"0.9rem 1rem",
          transition:"border-color 0.4s",marginBottom:"0.8rem"}}>

          <div className="sys-detfig">
          <svg role="img" aria-label={tr(`Two arrows leaving the same corner, with the parallelogram they sweep out shaded between them. ${
              det_live===0?"They are pointing the same way, so the shape has flattened to a line with no area left at all."
              :`The patch is open, and its area is ${say(Math.abs(det_live),0)}.`}`, `Due frecce che partono dallo stesso vertice, con il parallelogramma che descrivono ombreggiato tra loro. ${
              det_live===0?"Puntano nella stessa direzione, quindi la forma si è appiattita in una retta senza più nessuna area."
              :`La regione è aperta, e la sua area è ${say(Math.abs(det_live),0)}.`}`)}
            viewBox="0 0 150 200" style={{width:"100%",height:"auto",display:"block"}}>
            {/* The unit grid the prose has always referred to. "ad − bc
                counts the grid squares it covers" was pointing at a frame
                that drew two axis lines and nothing else. */}
            {Array.from({length:8},(_,i)=>(
              <line key={`gv${i}`} x1={22+i*18} y1={8} x2={22+i*18} y2={182}
                stroke={pal.bdr} strokeWidth={i===0?0:0.7} opacity={0.6}/>
            ))}
            {Array.from({length:10},(_,i)=>(
              <line key={`gh${i}`} x1={22} y1={182-i*18} x2={146} y2={182-i*18}
                stroke={pal.bdr} strokeWidth={i===0?0:0.7} opacity={0.6}/>
            ))}
            <line x1={14} y1={182} x2={146} y2={182} stroke={pal.bdr} strokeWidth={1}/>
            <line x1={22} y1={190} x2={22} y2={8} stroke={pal.bdr} strokeWidth={1}/>
            <polygon
              points={`22,182 ${22+a*18},${182-b*18} ${22+(a+cVal)*18},${182-(b+dVal)*18} ${22+cVal*18},${182-dVal*18}`}
              fill={det_color} fillOpacity={0.28} stroke={det_color} strokeWidth={1.5}
              style={{transition:"fill 0.3s, stroke 0.3s"}}/>
            <line x1={22} y1={182} x2={22+cVal*18} y2={182-dVal*18}
              stroke={pal.sageT} strokeWidth={5} strokeLinecap="round"
              style={{transition:"x2 0.28s cubic-bezier(.2,.7,.3,1), y2 0.28s cubic-bezier(.2,.7,.3,1)"}}/>
            <circle cx={22+cVal*18} cy={182-dVal*18} r={5} fill={pal.sageT}
              style={{transition:"cx 0.28s cubic-bezier(.2,.7,.3,1), cy 0.28s cubic-bezier(.2,.7,.3,1)"}}/>
            <line x1={22} y1={182} x2={22+a*18} y2={182-b*18}
              stroke={pal.warm} strokeWidth={2.5} strokeLinecap="round"/>
            <circle cx={22+a*18} cy={182-b*18} r={4} fill={pal.warm}/>
            {/* Each label sits OUTSIDE its own arrow, on the side away from
                the other one. Anchored above-left, (1) was printed across
                the green vector, which is the one it does not name. */}
            <text x={22+a*18+9} y={182-b*18+14} textAnchor="start" fontFamily="'DM Mono',monospace"
              fontSize="13" fontWeight="800" fill={pal.warmT}
              stroke={dark?"#0e0c08":"#faf7f2"} strokeWidth={3} paintOrder="stroke">(1)</text>
            <text x={22+cVal*18-9} y={182-dVal*18-7} textAnchor="end" fontFamily="'DM Mono',monospace"
              fontSize="13" fontWeight="800" fill={pal.sageT}
              stroke={dark?"#0e0c08":"#faf7f2"} strokeWidth={3} paintOrder="stroke"
              style={{transition:"x 0.28s, y 0.28s"}}>(2)</text>
          </svg>
          </div>

          <div style={{minWidth:0}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
              letterSpacing:"0.12em",textTransform:"uppercase",color:pal.ink2,marginBottom:"0.3rem"}}>
              {tr("row of (2)", "riga della (2)")}
            </div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",fontWeight:800,
              color:pal.sageT,lineHeight:1.2,marginBottom:"0.7rem",letterSpacing:"-0.01em"}}>
              {cVal}x + {dVal}y
            </div>

            {[{l:tr("x-coefficient", "coefficiente di x"),v:cVal,set:setCVal,mn:C_MIN,mx:C_MAX},
              {l:tr("y-coefficient", "coefficiente di y"),v:dVal,set:setDVal,mn:D_MIN,mx:D_MAX}].map(({l,v,set,mn,mx})=>(
              <div key={l} style={{marginBottom:"0.6rem"}}>
                <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",
                  fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700,
                  color:pal.ink2,marginBottom:"0.3rem"}}>
                  <span>{l}</span>
                  <span style={{fontWeight:800,color:"#fff",background:pal.sageF,borderRadius:6,
                    minWidth:28,textAlign:"center",padding:"0.1rem 0.45rem",fontSize:"1.12rem"}}>{v}</span>
                </div>
                <DragGauge value={v} min={mn} max={mx} step={1} color={pal.sage} dark={dark}
                  ariaLabel={l} valueText={`${l} = ${v}`}
                  onChange={val=>set(val)}/>
              </div>
            ))}

            <div style={{borderTop:`1px dashed ${pal.bdr}`,paddingTop:"0.6rem",marginTop:"0.7rem"}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,
                color:pal.ink2,marginBottom:"0.2rem"}}>
                det = {a}×{dVal} − {b}×{cVal}
              </div>
              <div style={{display:"flex",alignItems:"baseline",gap:"0.6rem",flexWrap:"wrap"}}>
                <motion.span key={det_live}
                  initial={{scale:0.7,opacity:0}} animate={{scale:1,opacity:1}}
                  transition={{type:"spring",stiffness:260}}
                  style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.9rem,8vw,2.6rem)",fontWeight:800,
                    color:TXT(det_color, dark),lineHeight:1}}>{num(det_live)}</motion.span>
                <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
                  letterSpacing:"0.06em",textTransform:"uppercase",color:TXT(det_color, dark)}}>
                  {det_live===0 ? tr("flat: no area left", "piatto: niente più area")
                    : det_live < 0 ? tr("area, taken the other way round", "area, presa nell'altro verso")
                    : tr("square units of area", "unità quadrate di area")}
                </span>
              </div>

              {/* THE MECHANISM, LIVE. Two directions side by side, and the
                  shape is flat exactly when they read the same. It used to
                  print "2 : 3 = 1.50 per step across" in 1.08rem monospace,
                  which asks the reader to work out what the number means
                  while the dials are still moving. The two directions are
                  the comparison, so they are what is large, and the line
                  underneath says in words which of the two cases they are
                  in. */}
              <div style={{marginTop:"0.75rem"}}>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
                  letterSpacing:"0.1em",textTransform:"uppercase",color:pal.ink2,
                  marginBottom:"0.4rem"}}>{tr("which way each arrow points", "dove punta ciascuna freccia")}</div>
                <div style={{display:"flex",gap:"0.5rem",flexWrap:"wrap"}}>
                  {[{lab:tr("arrow 1", "freccia 1"), x:a, y:b, col:pal.warm, colT:pal.warmT},
                    {lab:tr("arrow 2", "freccia 2"), x:cVal, y:dVal, col:pal.sage, colT:pal.sageT}].map(({lab,x,y,col,colT})=>(
                    <div key={lab} style={{flex:"1 1 130px",minWidth:0,borderRadius:12,
                      padding:"0.5rem 0.7rem",border:`2px solid ${col}`,
                      background:dark?`${col}18`:`${col}0c`}}>
                      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
                        fontWeight:800,letterSpacing:"0.08em",textTransform:"uppercase",
                        color:TXT(colT, dark)}}>{lab}</div>
                      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",
                        fontWeight:800,color:TXT(colT, dark),lineHeight:1.2}}>{x} : {y}</div>
                      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
                        color:pal.ink2}}>{tr("across : up", "orizzontale : verticale")}</div>
                    </div>
                  ))}
                </div>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,
                  color:pal.ink,lineHeight:1.55,marginTop:"0.55rem"}}>
                  {det_live===0
                    ? tr(<>The two read the <b style={{color:TXT(det_color, dark)}}>same way</b>, so one arrow lies along the other and there is no patch between them.</>, <>I due si leggono allo <b style={{color:TXT(det_color, dark)}}>stesso modo</b>, quindi una freccia sta lungo l'altra e tra loro non c'è nessuna regione.</>)
                    : tr(<>The two read <b style={{color:TXT(det_color, dark)}}>differently</b>, so the arrows point apart and always enclose something.</>, <>I due si leggono in modo <b style={{color:TXT(det_color, dark)}}>diverso</b>, quindi le frecce puntano in direzioni diverse e racchiudono sempre qualcosa.</>)}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* NOBODY GETS STUCK HERE. A reader who has moved the dials about and
            not landed on a matching ratio can be shown one, which is the
            same lesson arrived at by a shorter road. */}
        {!flat && (
          <motion.button whileHover={{y:-2,boxShadow:`0 6px 20px ${pal.sage}3a`}}
            whileTap={{scale:0.97}}
            onClick={()=>{ setCVal(4); setDVal(6) }}
            style={{display:"block",margin:"0 auto 0.9rem",padding:"0.72rem 1.6rem",
              borderRadius:12,background:pal.sageF,border:"none",color:"#fff",
              fontFamily:"inherit",fontSize:"1.12rem",fontWeight:700,cursor:"pointer"}}>
            {tr("Put the two ratios level for me", "Metti tu i due rapporti alla pari")}
          </motion.button>
        )}

        {flat&&(
          <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}>
            <div className="kaus-cardx" style={{borderRadius:16,padding:"1rem 1.1rem",marginBottom:"0.8rem",
              border:`2px solid ${pal.sand}`,background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:800,
                color:pal.ink,lineHeight:1.35,marginBottom:"0.5rem",letterSpacing:"-0.015em"}}>
                {tr("You flattened it, and both ways of doing it are the same way.", "L'hai appiattito, e i due modi per farlo sono lo stesso modo.")}
              </div>
              <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.8}}>
                {tr(<>Every setting that killed the area put row (2) at the{" "}
                <b style={{color:pal.sandT}}>same 2 : 3 ratio</b> as row (1). That is what it
                takes for one arrow to lie along the other. Point them anywhere else and they
                enclose something.</>, <>Ogni impostazione che ha ucciso l'area ha messo la riga (2) allo{" "}
                <b style={{color:pal.sandT}}>stesso rapporto 2 : 3</b> della riga (1). È ciò che
                serve perché una freccia stia lungo l'altra. Puntale da qualunque altra parte e
                racchiudono qualcosa.</>)}
              </div>
            </div>

            {/* WHY EXACTLY ZERO, said here and not three screens later. The
                reader has just watched the number land on 0 and not on
                something small, so this is the moment the question exists. */}
            <div style={{borderRadius:16,padding:"0.95rem 1.05rem",marginBottom:"0.9rem",
              border:`2px solid ${pal.sage}`,background:dark?`${pal.sage}14`:`${pal.sage}0a`}}>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:800,
                color:TXT(pal.sageT, dark),lineHeight:1.4,marginBottom:"0.5rem"}}>
                {tr("Why does it land on exactly zero, every time?", "Perché arriva esattamente a zero, ogni volta?")}
              </div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.35rem,5.4vw,1.8rem)",
                fontWeight:800,color:pal.ink,textAlign:"center",lineHeight:1.35,
                letterSpacing:"-0.015em",marginBottom:"0.5rem",overflowWrap:"anywhere"}}>
                ad − bc = a(k·b) − b(k·a) = <span style={{color:pal.sageT}}>0</span>
              </div>
              <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75}}>
                {tr(<>Same ratio means c = k·a and d = k·b, so the two products are the same number
                with opposite signs. Any k at all. Yours was{" "}
                <b style={{color:pal.sageT}}>{fc}, {fd}</b>, which is k = {fk}. Nothing was lucky
                about the zero: you built it.</>,
                <>Stesso rapporto vuol dire c = k·a e d = k·b, quindi i due prodotti sono lo stesso numero
                con segni opposti. Qualunque k. Il tuo era{" "}
                <b style={{color:pal.sageT}}>{fc}, {fd}</b>, cioè k = {fk}. Lo zero non ha avuto
                niente di fortunato: l'hai costruito tu.</>)}
              </div>
              {/* THE SLIDE EXPLAINED WHAT THE NUMBER IS AND NEVER WHAT IT
                  ANSWERS. A reader could follow the area argument all the
                  way down and still not know which value means which case,
                  which is the one thing the number is for. */}
              <div style={{marginTop:"0.65rem",paddingTop:"0.6rem",
                borderTop:`1.5px dashed ${pal.sage}55`,fontSize:"1.3rem",
                color:pal.ink,lineHeight:1.72}}>
                <div className="kaus-prose">{tr("And that is the verdict, in one line.", "Ed ecco il verdetto, in una riga.")}</div>
                <ExBeats dark={dark} accent={pal.sage} beats={[
                  {k:"ad − bc ≠ 0", read:tr(<>The two slopes differ, so the lines cross once and the
                    system has exactly one solution.</>, <>Le due pendenze sono diverse, quindi le rette si incrociano una volta e il
                    sistema ha esattamente una soluzione.</>)},
                  {k:"ad − bc = 0", read:tr(<>The slopes match, so they are the same line or they
                    never meet: infinitely many solutions, or none.</>, <>Le pendenze coincidono, quindi sono la stessa retta o non si
                    incontrano mai: infinite soluzioni, o nessuna.</>)},
                ]}/>
                <div className="kaus-prose" style={{marginTop:"0.5rem"}}>
                  {tr("You know which before you have solved anything.", "Sai quale prima di aver risolto qualunque cosa.")}
                </div>
              </div>
            </div>

          </motion.div>
        )}
      </motion.div>
    )}

    {/* FOUR LETTERS, DEFINED BEFORE ANYTHING MOVED. "a is the number in
        front of x in equation (1)", four times, sat between the subtraction
        and the playground that is the whole point of this slide. It is a
        lookup table: nobody reads one, and the reader who needs it needs it
        with the dials in their hand. It sits under the playground now, where
        looking something up is what it is for. The same correction Simone
        asked for on the quadratic slide, where the a/b/c naming card moved
        below the graph. */}
    <div style={{borderRadius:16,padding:"0.9rem 1rem",marginBottom:"0.9rem",
      border:`1.5px solid ${pal.bdr}`,background:dark?"rgba(255,255,255,0.03)":"rgba(0,0,0,0.02)"}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
        letterSpacing:"0.1em",textTransform:"uppercase",color:pal.ink2,
        marginBottom:"0.5rem"}}>{tr("which letter is which, if you need it", "quale lettera è quale, se ti serve")}</div>
          {/* Each letter named at full size, in its row's colour. */}
          <div style={{display:"flex",flexDirection:"column",gap:"0.4rem"}}>
            {[
              {l:"a", col:pal.warm, colT:pal.warmT, t:tr(<>the number in front of <b style={{color:pal.warmT}}>x</b> in equation (1)</>, <>il numero davanti alla <b style={{color:pal.warmT}}>x</b> nell'equazione (1)</>)},
              {l:"b", col:pal.warm, colT:pal.warmT, t:tr(<>the number in front of <b style={{color:pal.warmT}}>y</b> in equation (1)</>, <>il numero davanti alla <b style={{color:pal.warmT}}>y</b> nell'equazione (1)</>)},
              {l:"c", col:pal.sage, colT:pal.sageT, t:tr(<>the number in front of <b style={{color:pal.sageT}}>x</b> in equation (2)</>, <>il numero davanti alla <b style={{color:pal.sageT}}>x</b> nell'equazione (2)</>)},
              {l:"d", col:pal.sage, colT:pal.sageT, t:tr(<>the number in front of <b style={{color:pal.sageT}}>y</b> in equation (2)</>, <>il numero davanti alla <b style={{color:pal.sageT}}>y</b> nell'equazione (2)</>)},
            ].map(({l,col,colT,t})=>(
              <div key={l} style={{display:"flex",alignItems:"center",gap:"0.75rem",minWidth:0,
                borderRadius:12,padding:"0.5rem 0.75rem",
                border:`2px solid ${col}`,background:dark?`${col}14`:`${col}09`}}>
                <span style={{fontFamily:"'Fraunces',serif",fontSize:"2rem",fontWeight:800,
                  color:TXT(colT, dark),lineHeight:1,width:"1.3rem",textAlign:"center",
                  flexShrink:0}}>{l}</span>
                <span style={{minWidth:0,fontSize:"1.2rem",color:pal.ink,lineHeight:1.5,
                  overflowWrap:"anywhere"}}>{t}</span>
              </div>
            ))}
          </div>
    </div>

    {/* ──────────── PHASE 2: why ad − bc and no other combination ──────────── */}
    {phase>=2&&(
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.3rem,4.8vw,1.6rem)",
          fontWeight:700,color:pal.ink,lineHeight:1.5,marginBottom:"0.9rem"}}>
          {tr("You tested it and it held. Here is why, so there is nothing left to memorise.", "L'hai messo alla prova e ha retto. Ecco perché, così non resta niente da memorizzare.")}
        </div>

        {/* THE DISSECTION, DRAWN. This was seventy words of cut-away-the-two-
            triangles prose that no reader has ever followed in their head.
            Here it is for rows (3, 1) and (1, 2): the big rectangle is 4 by
            3, the six pieces around the patch come to 7, and what is left is
            5, which is ad − bc = 3×2 − 1×1. */}
        <div className="kaus-cardx" style={{borderRadius:16,padding:"1rem 1.1rem",marginBottom:"0.9rem",
          border:`2px solid ${pal.sand}`,background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
            letterSpacing:"0.1em",textTransform:"uppercase",color:pal.sandT,marginBottom:"0.5rem"}}>
            {tr("Why that combination and no other", "Perché quella combinazione e nessun'altra")}
          </div>
          <svg role="img" aria-label={tr("A rectangle four units wide and three tall. Inside it, the patch swept out by the two arrows is shaded, and the six triangles and rectangles filling the rest of the rectangle are tinted separately. The six come to seven, the rectangle to twelve, and the patch to five.", "Un rettangolo largo quattro unità e alto tre. Dentro, la regione descritta dalle due frecce è ombreggiata, e i sei triangoli e rettangoli che riempiono il resto del rettangolo sono colorati a parte. I sei fanno sette, il rettangolo dodici, e la regione cinque.")}
            viewBox="0 0 130 118" style={{width:"100%",maxWidth:300,height:"auto",display:"block",
            margin:"0 auto 0.6rem"}}>
            {[
              "20,100 86,100 86,78", "86,100 108,100 108,78 86,78", "86,78 108,78 108,34",
              "20,100 20,56 42,56", "20,56 20,34 42,34 42,56", "42,56 42,34 108,34",
            ].map((pts,i)=>(
              <polygon key={i} points={pts} fill={pal.warm} fillOpacity={0.14}
                stroke={pal.warm} strokeOpacity={0.55} strokeWidth={0.8} strokeDasharray="2 2"/>
            ))}
            <polygon points="20,100 86,78 108,34 42,56" fill={pal.sand} fillOpacity={0.4}
              stroke={pal.sand} strokeWidth={1.8}/>
            <rect x={20} y={34} width={88} height={66} fill="none" stroke={pal.ink2}
              strokeWidth={1.2}/>
            <line x1={20} y1={100} x2={86} y2={78} stroke={pal.warm} strokeWidth={2.6} strokeLinecap="round"/>
            <line x1={20} y1={100} x2={42} y2={56} stroke={pal.sage} strokeWidth={2.6} strokeLinecap="round"/>
            <circle cx={86} cy={78} r={3.4} fill={pal.warm}/>
            <circle cx={42} cy={56} r={3.4} fill={pal.sage}/>
            <text x={64} y={113} textAnchor="middle" fontFamily="'DM Mono',monospace"
              fontSize="11" fontWeight="800" fill={pal.ink2}>12 − 7 = 5</text>
          </svg>
          <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75}}>
            {tr(<>Box the two arrows in. Take the six dashed corner pieces off the rectangle and what
            is left is the patch: <b style={{color:pal.sandT}}>ad − bc</b>. No other combination
            of those four numbers measures it.</>,
            <>Chiudi le due frecce in una scatola. Togli dal rettangolo i sei pezzi d'angolo tratteggiati e ciò che
            resta è la regione: <b style={{color:pal.sandT}}>ad − bc</b>. Nessun'altra combinazione
            di quei quattro numeri la misura.</>)}
          </div>
          <div style={{marginTop:"0.6rem",fontSize:"1.3rem",color:pal.ink2,lineHeight:1.75}}>
            {tr(<>Swap the two rows and the answer turns negative, so only{" "}
            <b style={{color:pal.sandT}}>whether it is zero</b> ever decides anything.</>,
            <>Scambia le due righe e la risposta diventa negativa, quindi è solo{" "}
            <b style={{color:pal.sandT}}>se è zero</b> a decidere qualcosa.</>)}
          </div>
        </div>

      </motion.div>
    )}

    {/* ──────────────── PHASE 3: what a flat determinant costs ─────────────── */}
    {phase>=3&&(
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}>
        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.8,marginBottom:"0.9rem"}}>
          {tr(<>A grid of four numbers is also a machine that moves points, and a machine that moves
          points moves the patch between two arrows with them.{" "}
          <b style={{color:pal.sandT}}>det is how much that patch grows or shrinks on the way
          through</b>. Here only one value matters.</>,
          <>Una griglia di quattro numeri è anche una macchina che sposta punti, e una macchina che sposta
          punti sposta con loro la regione tra due frecce.{" "}
          <b style={{color:pal.sandT}}>det è quanto quella regione cresce o si restringe durante
          il passaggio</b>. Qui conta un solo valore.</>)}
        </div>

        <div style={{display:"grid",gap:"0.7rem",marginBottom:"1rem",
          gridTemplateColumns:"repeat(auto-fit,minmax(min(215px, 100%), 1fr))"}}>
          {[
            { title:"det = 5", sub:tr("rows (3, 1) and (1, 2)", "righe (3, 1) e (1, 2)"), col:pal.sage,
              note:tr(<>The arrows point different ways, so they enclose <b style={{color:pal.sageT}}>real area</b>.</>, <>Le frecce puntano in direzioni diverse, quindi racchiudono un'<b style={{color:pal.sageT}}>area vera</b>.</>),
              pts:"20,100 86,78 108,34 42,56",
              arrows:[[86,78,pal.warm],[42,56,pal.sage]], isFlat:false },
            { title:"det = 0", sub:tr("rows (2, 3) and (4, 6)", "righe (2, 3) e (4, 6)"), col:"#A32D2D",
              note:tr(<>One arrow lies along the other, so the parallelogram is{" "}
                <b style={{color:TXT("#A32D2D", dark)}}>squashed flat</b>.</>, <>Una freccia sta lungo l'altra, quindi il parallelogramma è{" "}
                <b style={{color:TXT("#A32D2D", dark)}}>schiacciato piatto</b>.</>),
              pts:"20,100 50,55 80,10 50,55",
              arrows:[[50,55,pal.warm],[80,10,pal.sage]], isFlat:true },
          ].map(({title,sub,col,note,pts,arrows,isFlat},i)=>(
            <div key={i} style={{minWidth:0,borderRadius:12,padding:"0.85rem 0.9rem",
              border:`2px solid ${col}`,background:dark?`${col}14`:`${col}09`}}>
              {/* The flat card draws BOTH arrows, the shorter one last, one
                  lying inside the other, because that overlap is the
                  collapse. Painting the long one over the short one would
                  leave a single arrow and nothing to point at. */}
              <svg role="img" aria-label={isFlat
                  ? tr("Two arrows from the same corner lying along each other, one inside the other, with no patch of area between them at all.", "Due frecce dallo stesso vertice che stanno una lungo l'altra, una dentro l'altra, senza nessuna area tra loro.")
                  : tr("Two arrows from the same corner pointing different ways, with the parallelogram they sweep out shaded between them.", "Due frecce dallo stesso vertice che puntano in direzioni diverse, con il parallelogramma che descrivono ombreggiato tra loro.")}
                viewBox="0 0 130 115" style={{width:"100%",height:"auto",display:"block",
                marginBottom:"0.5rem"}}>
                <line x1={20} y1={100} x2={126} y2={100} stroke={pal.bdr} strokeWidth={1}/>
                <line x1={20} y1={100} x2={20} y2={4} stroke={pal.bdr} strokeWidth={1}/>
                <polygon points={pts} fill={col} fillOpacity={0.3} stroke={col} strokeWidth={1.5}/>
                {(isFlat ? [...arrows].reverse() : arrows).map(([ax,ay,ac],j)=>(
                  <g key={j}>
                    <line x1={20} y1={100} x2={ax} y2={ay} stroke={ac}
                      strokeWidth={isFlat&&j===1?4.5:3} strokeLinecap="round"/>
                    <circle cx={ax} cy={ay} r={4} fill={ac}/>
                  </g>
                ))}
              </svg>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:800,
                color:TXT(col, dark),lineHeight:1.2}}>{title}</div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
                color:pal.ink2,marginBottom:"0.35rem"}}>{sub}</div>
              <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.6}}>{note}</div>
            </div>
          ))}
        </div>

          <MCQCard dark={dark} topic={tr("What a flat det costs", "Quanto costa un det nullo")} flavour="predict" accent={pal.sand}
            pool="read" correctMsgRef={correctRef} wrongMsgRef={wrongRef}
            coachTip={tr("Think about where the points go, not about the equations. If a whole plane of inputs arrives on a single line, how many of them share an output?", "Pensa a dove vanno i punti, non alle equazioni. Se un intero piano di ingressi arriva su una sola retta, quanti di loro condividono un'uscita?")}
            prompt={tr(<>det = 0 means the machine squashes the patch down to nothing: everything it
              is handed comes out on <strong>one line</strong>. Why does that make it impossible
              to run backwards?</>, <>det = 0 vuol dire che la macchina schiaccia la regione fino a niente: tutto ciò che
              riceve esce su <strong>una sola retta</strong>. Perché questo rende impossibile
              farla andare all'indietro?</>)}
            options={[
              tr("Because countless inputs now land on the same output, and nothing could say which one you started from", "Perché ora innumerevoli ingressi arrivano sulla stessa uscita, e niente potrebbe dire da quale sei partito"),
              tr("Because the arithmetic involves dividing by det, and dividing by zero is not something arithmetic allows", "Perché l'aritmetica richiede di dividere per det, e dividere per zero è una cosa che l'aritmetica non permette"),
              tr("Because the machine stops working altogether at det = 0 and hands back nothing at all, whichever way you run it", "Perché con det = 0 la macchina smette del tutto di funzionare e non restituisce niente, in qualunque verso la fai andare"),
              tr("Because the area has gone negative on the way through, and a negative area is not something you can turn back", "Perché durante il passaggio l'area è diventata negativa, e un'area negativa non si può riportare indietro"),
            ]} correct={0}
            hint={tr("Running it backwards means being shown an output and naming the input. Ask whether that question even has one answer when the whole plane has been flattened onto a line.", "Farla andare all'indietro vuol dire vedere un'uscita e nominare l'ingresso. Chiediti se quella domanda ha anche solo una risposta quando tutto il piano è stato appiattito su una retta.")}
            wrongNotes={[
              null,
              tr("That is the symptom rather than the reason. The formula divides by det because of what det means, not the other way round: if squashing lost nothing, there would be a formula that did not divide by it.", "Questo è il sintomo più che il motivo. La formula divide per det per ciò che det significa, non il contrario: se schiacciare non perdesse niente, ci sarebbe una formula che non divide per lui."),
              tr("It works perfectly well going forwards. Hand it any pair and it hands you a point back, every time. What it cannot do is tell you which pair it was given.", "In avanti funziona benissimo. Dalle una coppia qualsiasi e ti restituisce un punto, ogni volta. Quello che non può fare è dirti quale coppia le è stata data."),
              tr("A negative determinant is a perfectly good one: it just means the two rows are the other way round, and the machine undoes itself without any trouble. Only zero is fatal.", "Un determinante negativo va benissimo: vuol dire solo che le due righe sono nell'ordine inverso, e la macchina si annulla senza nessun problema. Solo lo zero è fatale."),
            ]}
            explanation={<>
              <ExSteps dark={dark} accent={pal.sand} steps={[
                tr(<>Two dimensions of input went in and one dimension of output came out, so a whole direction of the plane was lost on the way through.</>, <>Sono entrate due dimensioni di ingresso ed è uscita una dimensione di uscita, quindi un'intera direzione del piano si è persa durante il passaggio.</>),
                tr(<>Which means endlessly many different pairs arrive at exactly the same point. Information was destroyed, not hidden.</>, <>Il che vuol dire che infinite coppie diverse arrivano esattamente nello stesso punto. L'informazione è stata distrutta, non nascosta.</>),
                tr(<><strong>No rule could ever send them back</strong>, because there is no single answer to send. That is what the word <strong>singular</strong> is for, and it is why det = 0 ends unique solutions.</>, <><strong>Nessuna regola potrebbe mai rimandarle indietro</strong>, perché non c'è una sola risposta da mandare. È a questo che serve la parola <strong>singolare</strong>, ed è per questo che det = 0 mette fine alle soluzioni uniche.</>),
              ]}/>
            </>}
            takeaway={tr(<>Non-zero det, exactly one answer. Zero det, the plane was crushed and the right-hand sides decide between none and infinitely many.</>, <>det diverso da zero, esattamente una risposta. det nullo, il piano è stato schiacciato e i secondi membri decidono tra nessuna e infinite.</>)}
            onDone={()=>setSingDone(true)}/>

        {singDone && (
          <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}>
            <div className="kaus-cardx" style={{borderRadius:16,padding:"1rem 1.1rem",margin:"0.9rem 0 0.9rem",
              border:`2px solid ${pal.warm}`,background:dark?`${pal.warm}14`:`${pal.warm}09`}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
                letterSpacing:"0.1em",textTransform:"uppercase",color:TXT(pal.warmT, dark),
                marginBottom:"0.35rem"}}>{tr("Preflight check", "Controllo prima del decollo")}</div>
              <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.8}}>
                {tr(<>Work out det before you solve anything. Non-zero, carry on: there is exactly one
                answer waiting. Zero, stop and look at the constants, because the only two things
                left are <b style={{color:pal.warmT}}>none</b> and{" "}
                <b style={{color:pal.sageT}}>infinitely many</b>, and that is the
                previous slide in one line.</>,
                <>Calcola det prima di risolvere qualunque cosa. Diverso da zero, vai avanti: c'è esattamente una
                risposta che ti aspetta. Zero, fermati e guarda i termini noti, perché le uniche due cose
                rimaste sono <b style={{color:pal.warmT}}>nessuna</b> e{" "}
                <b style={{color:pal.sageT}}>infinite</b>, ed è la
                slide precedente in una riga.</>)}
              </div>
            </div>
            <LevelBadge dark={dark} label={tr("det ≠ 0 → unique solution · det = 0 → singular", "det ≠ 0 → soluzione unica · det = 0 → singolare")}/>
            <Next dark={dark} onClick={next} label={tr("Where all of this is running →", "Dove sta funzionando tutto questo →")}/>
          </motion.div>
        )}
      </motion.div>
    )}
  </>
}

// ── S8: systems, out in the world ────────────────────────────────────────────
// WHAT THIS SLIDE IS FOR, and it is not what it used to be for. The old one
// explained how GPS works: what a satellite broadcasts, how a travel time
// becomes a distance, why the receiver's clock matters. All true, all beside
// the point. Simone: "tu hai parlato solo per presentare come funziona il
// GPS, quando a me non interessa affatto: io volevo solo che incuriosissi
// l'utente su come il GPS utilizza sistemi di equazioni per localizzare
// qualsiasi cosa, e farmi vedere che i sistemi nella vita possono avere
// funzioni così importanti."
//
// So the subject is the chapter's own, carried outside: a distance from a
// known point IS an equation, several of them IS a system, and solving it is
// how anything on Earth knows where it is. The reader closes the circles in
// one at a time and watches a whole map shrink to one point. The satellites
// arrive afterwards as the biggest instance of it, not as the topic.
const TOWERS = [
  { x: 90,  y: 88,  name:"A" },
  { x: 252, y: 92,  name:"B" },
  { x: 172, y: 186, name:"C" },
]
const HERE = { x: 170, y: 120 }
const tdist = t => Math.hypot(t.x - HERE.x, t.y - HERE.y)
// The second place two rings agree: reflect HERE across the line joining the
// two centres. With both rings drawn through HERE the pair is exact, so the
// "two places left" state is a real picture and not a decoration.
function mirrorPoint(p, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y
  const L2 = dx*dx + dy*dy
  if (!L2) return p
  const t = ((p.x - a.x)*dx + (p.y - a.y)*dy) / L2
  const fx = a.x + t*dx, fy = a.y + t*dy
  return { x: 2*fx - p.x, y: 2*fy - p.y }
}

function Slide8({next, dark, onGoToPractice}) {
  const figRef = useRef(null), figK = useFigK(figRef)
  const pal = P(dark)
  // How many towers the reader has switched on, and how many satellites they
  // have put up. Two counts, two different scales of the same idea.
  const [rings, setRings] = useState(1)
  const [sats, setSats] = useState(3)

  useEffect(()=>{
    if(rings < 3) return piPresence("exploring", 7000)
    return piPresence("reading", 5000)
  },[rings])

  const W = 340, H = 260
  const ghost = mirrorPoint(HERE, TOWERS[0], TOWERS[1])
  const RING_COL = [pal.warm, pal.sage, pal.sand]
  const RING_COLT = [pal.warmT, pal.sageT, pal.sandT]

  const VERDICT = [
    { head:tr("A whole circle of places", "Un'intera circonferenza di posti"),
      body:tr(<>One distance, and every point on that ring is still possible. Thousands of
        them. One equation, two unknowns: the chapter’s very first lesson, drawn round.</>, <>Una distanza, e ogni punto su quell'anello è ancora possibile. Migliaia
        di punti. Un'equazione, due incognite: la primissima lezione del capitolo, disegnata in tondo.</>),
      col:pal.warm },
    { head:tr("Down to two", "Ridotti a due"),
      body:tr(<>Two rings cross twice and nowhere else, so the map has gone from thousands of
        places to exactly <b>two</b>. Two equations, two unknowns, and still one question
        left.</>, <>Due anelli si incrociano due volte e da nessun'altra parte, quindi la mappa è passata da migliaia di
        posti a esattamente <b>due</b>. Due equazioni, due incognite, e ancora una domanda
        aperta.</>),
      col:pal.sand },
    { head:tr("One place. Found.", "Un posto. Trovato."),
      body:tr(<>The third ring passes through one of those two and misses the other.
        <b> Three equations, two unknowns</b>, and the only point that satisfies all three
        is where you are standing.</>, <>Il terzo anello passa per uno di quei due e manca l'altro.
        <b> Tre equazioni, due incognite</b>, e l'unico punto che le soddisfa tutte e tre
        è dove ti trovi.</>),
      col:pal.sage },
  ]
  const v = VERDICT[Math.min(rings,3)-1]

  return <>
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:tr("Your phone runs this several times a second, and it needs a fourth satellite for a reason nobody guesses.", "Il tuo telefono lo esegue diverse volte al secondo, e ha bisogno di un quarto satellite per un motivo che nessuno indovina.") },
    ]}/>

    <motion.div initial={{opacity:0,y:-8}} animate={{opacity:1,y:0}}>
      <SectionTitle dark={dark} accent={pal.sand} eyebrow={tr("Where this shows up", "Dove si vede")}>
        {tr(<>Everything that knows where it is,<br/>
        <span style={{color:pal.sandT}}>is solving a system.</span></>, <>Tutto ciò che sa dove si trova<br/>
        <span style={{color:pal.sandT}}>sta risolvendo un sistema.</span></>)}
      </SectionTitle>
    </motion.div>
      {/* THE THREAD: opens from what the last slide left behind. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.24rem,4vw,1.34rem)",
        fontWeight:500,color:pal.ink,lineHeight:1.6,
        marginTop:"0.75rem",marginBottom:"1rem",
        padding:"0.85rem 1rem",borderRadius:14,
        borderLeft:`5px solid ${pal.sand}`,
        background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>
        {tr(<>Nobody writes a system down for the pleasure of it. Every one of them comes from a
        situation where several things have to be true at the same moment, and the useful ones
        are being solved by the thousand, continuously, a few centimetres from your hand.</>,
        <>Nessuno scrive un sistema per il gusto di farlo. Ognuno nasce da una
        situazione in cui più cose devono essere vere nello stesso momento, e quelli utili
        vengono risolti a migliaia, di continuo, a pochi centimetri dalla tua mano.</>)}
      </div>

    {/* THE BRIDGE. The reader is not dropped among satellites: they are told,
        in the chapter's own words, that they already own the idea. */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}
      className="kaus-cardx" style={{borderRadius:16,padding:"1.1rem 1.15rem",marginBottom:"1rem",
        border:`2.5px solid ${pal.sand}`,background:dark?`${pal.sand}16`:`${pal.sand}0b`}}>
      {/* A RECAP AND A LIST OF FOUR. The first line read the chapter back to
          the reader, and the second named a ship, a phone indoors, an
          earthquake and a map, three of which are taught properly in their
          own cards at the foot of this very slide. Naming them here spends
          them and teaches none of them. What is left is the thing that
          makes the whole slide work, which nothing else on it says. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.45rem,5.6vw,1.85rem)",
        fontWeight:800,color:pal.ink,lineHeight:1.35,letterSpacing:"-0.015em",
        marginBottom:"0.55rem"}}>
        {tr("Nothing can measure where it is.", "Niente può misurare dove si trova.")}
      </div>
      <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75}}>
        {tr(<>A receiver has no sense of place at all. What it can measure is{" "}
        <b style={{color:TXT(pal.sandT, dark)}}>how far away things are</b>, and that turns out
        to be enough, because a distance is not a measurement. It is an equation.</>,
        <>Un ricevitore non ha nessun senso del luogo. Quello che può misurare è{" "}
        <b style={{color:TXT(pal.sandT, dark)}}>quanto sono lontane le cose</b>, e si scopre
        che basta, perché una distanza non è una misura. È un'equazione.</>)}
      </div>
    </motion.div>

    <StageMark dark={dark} accent={pal.warm}>{tr("A distance is an equation", "Una distanza è un'equazione")}</StageMark>

    <motion.div initial={{opacity:0,y:8}} whileInView={{opacity:1,y:0}} viewport={{once:true,amount:0.2}}
      style={{borderRadius:16,padding:"1rem 1.05rem",marginBottom:"1rem",
        border:`2px solid ${pal.warm}`,background:dark?`${pal.warm}14`:`${pal.warm}09`}}>
      <div style={{textAlign:"center",fontFamily:"'Fraunces',serif",
        fontSize:"clamp(1.3rem,5.2vw,1.6rem)",fontWeight:700,color:pal.ink,
        lineHeight:1.4,marginBottom:"0.35rem"}}>
        {tr(<>“I am <b style={{color:TXT(pal.warmT, dark)}}>5 km</b> from the tower
        at <b style={{color:TXT(pal.warmT, dark)}}>(2, 1)</b>.”</>,
        <>“Sono a <b style={{color:TXT(pal.warmT, dark)}}>5 km</b> dall'antenna
        in <b style={{color:TXT(pal.warmT, dark)}}>(2, 1)</b>.”</>)}
      </div>
      <div aria-hidden="true" style={{textAlign:"center",fontSize:"1.4rem",
        color:pal.ink2,lineHeight:1}}>↓</div>
      <div style={{textAlign:"center",fontFamily:"'Fraunces',serif",
        fontSize:"clamp(1.6rem,6.4vw,2.1rem)",fontWeight:800,
        color:TXT(pal.warmT, dark),lineHeight:1.25,marginTop:"0.25rem",
        overflowWrap:"anywhere"}}>
        (x − 2)² + (y − 1)² = 25
      </div>
      <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.72,marginTop:"0.6rem",
        textAlign:"left"}}>
        {tr(<>That is all a measurement ever is. One sentence about where you are, written so it can
        be solved with another.</>,
        <>Una misura non è mai nient'altro. Una frase su dove ti trovi, scritta in modo che si possa
        risolvere insieme a un'altra.</>)}
      </div>
    </motion.div>

    <StageMark dark={dark} accent={pal.sage}>{tr("Close it in", "Stringi il cerchio")}</StageMark>

    {/* THE PICTURE, CLOSED IN BY THE READER. Three rings, one at a time, and
        the map going from thousands of places to one. This is the slide. */}
    <div style={{borderRadius:16,padding:"1rem 1.05rem",marginBottom:"1rem",
      border:`2.5px solid ${pal.sage}`,background:dark?`${pal.sage}14`:`${pal.sage}09`}}>
      <svg ref={figRef} role="img" viewBox={`0 0 ${W} ${H}`} width="100%"
        aria-label={tr(`A map with ${rings} radio tower${rings>1?"s":""}, each with a ring drawn at its measured distance. ${rings===1?"The ring is a whole circle of possible places.":rings===2?"The two rings cross at two places.":"The three rings meet at one place."}`, `Una mappa con ${rings} ${rings>1?"antenne":"antenna"} radio, ciascuna con un anello disegnato alla sua distanza misurata. ${rings===1?"L'anello è un'intera circonferenza di posti possibili.":rings===2?"I due anelli si incrociano in due posti.":"I tre anelli si incontrano in un solo posto."}`)}
        style={{display:"block",borderRadius:12,marginBottom:"0.75rem",
          background:dark?"#0e0c08":"#f3efe6"}}>
        {Array.from({length:7},(_,i)=>(
          <line key={`g${i}`} x1={0} y1={i*(H/6)} x2={W} y2={i*(H/6)}
            stroke={dark?"#241f18":"#e6ded0"} strokeWidth={1}/>
        ))}
        {Array.from({length:9},(_,i)=>(
          <line key={`gv${i}`} x1={i*(W/8)} y1={0} x2={i*(W/8)} y2={H}
            stroke={dark?"#241f18":"#e6ded0"} strokeWidth={1}/>
        ))}
        {TOWERS.slice(0,rings).map((t,i)=>(
          <motion.circle key={`r${i}`} cx={t.x} cy={t.y} r={tdist(t)}
            initial={{scale:0.2,opacity:0}} animate={{scale:1,opacity:1}}
            transition={{type:"spring",stiffness:160,damping:22}}
            style={{transformOrigin:`${t.x}px ${t.y}px`}}
            fill={RING_COL[i]} fillOpacity={0.09}
            stroke={RING_COL[i]} strokeWidth={3}/>
        ))}
        {rings===2 && (
          <circle cx={ghost.x} cy={ghost.y} r={7} fill="none"
            stroke={pal.ink2} strokeWidth={2.5} strokeDasharray="4 3"/>
        )}
        {TOWERS.slice(0,rings).map((t,i)=>(
          <g key={`t${i}`}>
            {/* 10 units on this box is 9.1px on the card, and the letter
                naming a tower is not decoration. The disc grows with it. */}
            <circle cx={t.x} cy={t.y} r={figPx(9.5, figK, 10.5)} fill={RING_COL[i]}/>
            <text x={t.x} y={t.y + figPx(3.9, figK, 5.4)} textAnchor="middle" fontFamily="DM Mono"
              fontSize={figPx(12.2, figK, 15)} fontWeight="800" fill="#fff">{t.name}</text>
          </g>
        ))}
        {rings>=3 && (
          <motion.g initial={{scale:0}} animate={{scale:1}}
            transition={{type:"spring",stiffness:340,damping:16}}
            style={{transformOrigin:`${HERE.x}px ${HERE.y}px`}}>
            <circle cx={HERE.x} cy={HERE.y} r={11} fill={dark?"#0e0c08":"#f3efe6"}
              stroke={pal.sage} strokeWidth={3.5}/>
            <circle cx={HERE.x} cy={HERE.y} r={4.5} fill={pal.sage}/>
          </motion.g>
        )}
        {rings===2 && (
          <circle cx={HERE.x} cy={HERE.y} r={7} fill="none" stroke={pal.ink2}
            strokeWidth={2.5} strokeDasharray="4 3"/>
        )}
      </svg>

      <div style={{display:"flex",gap:"0.5rem",justifyContent:"center",flexWrap:"wrap",
        marginBottom:"0.7rem"}}>
        {[[tr("− ring", "− anello"), ()=>setRings(n=>Math.max(1,n-1)), rings<=1],
          [tr("+ ring", "+ anello"), ()=>setRings(n=>Math.min(3,n+1)), rings>=3]].map(([lab,fn,off])=>(
          <motion.button key={lab} whileHover={off?{}:{y:-2}} whileTap={off?{}:{scale:0.96}}
            onClick={()=>{ if(!off){ fn(); playSound("tick") } }} disabled={off}
            style={{padding:"0.58rem 1.2rem",borderRadius:999,cursor:off?"default":"pointer",
              border:`1.5px solid ${off?pal.bdr:pal.sage}`,
              background:off?"transparent":(dark?`${pal.sage}24`:`${pal.sage}14`),
              // TWO DIMMINGS ON THE SAME WORD, which textSafe.js says is
              // one too many: ink2 at half opacity measured 2.5:1 here, and
              // the label is what says which way the stepper goes. The
              // border and the emptied background already read as off, so
              // the word carries the project's one dimming colour and no
              // opacity on top of it.
              color:off?quietText(dark):TXT(pal.sageT, dark),
              fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
              letterSpacing:"0.08em",textTransform:"uppercase"}}>{lab}</motion.button>
        ))}
      </div>

      <motion.div key={rings} initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.5rem,6vw,1.95rem)",
          fontWeight:800,color:TXT(v.col, dark),lineHeight:1.2,marginBottom:"0.3rem"}}>
          {v.head}
        </div>
        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.72}}>{v.body}</div>
      </motion.div>

      {rings>=3 && (
        <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}
          style={{marginTop:"0.8rem",borderRadius:12,padding:"0.8rem 0.85rem",
            background:dark?"rgba(0,0,0,0.26)":"rgba(255,255,255,0.8)",
            border:`1.5px solid ${pal.bdr}`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
            letterSpacing:"0.1em",textTransform:"uppercase",color:pal.ink2,
            marginBottom:"0.4rem"}}>{tr("and on paper it is just this", "e sulla carta è solo questo")}</div>
          {TOWERS.map((t,i)=>(
            <div key={t.name} style={{fontFamily:"'Fraunces',serif",
              fontSize:"clamp(1.2rem,4.8vw,1.45rem)",fontWeight:800,
              color:TXT(RING_COLT[i], dark),lineHeight:1.45,overflowWrap:"anywhere"}}>
              (x − {t.name}ₓ)² + (y − {t.name}ᵧ)² = d{i+1}²
            </div>
          ))}
          <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.6,marginTop:"0.4rem"}}>
            {tr(<>Three equations, two unknowns. One is spare, and a spare is how the answer gets
            checked.</>,
            <>Tre equazioni, due incognite. Una è in più, e una in più è il modo in cui la risposta viene
            controllata.</>)}
          </div>
        </motion.div>
      )}
    </div>


    {/* The two closings this slide used to carry, the three instances and
        the door into practice, moved to the slide the orbit went to: this
        one ends where the flat picture ends. */}
    <Next dark={dark} onClick={next} label={tr("One dimension up →", "Una dimensione in più →")}/>
  </>
}

function Slide8B({next, dark, onGoToPractice}) {
  const pal = P(dark)
  const [sats, setSats] = useState(3)
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  return <>
    <SlideIntro dark={dark} beats={[
      {mood:"exploring",eyebrow:"Coach Pi",
       text:tr("Everything you just did to lines works on planes. Same picture, with room to stand up in.", "Tutto ciò che hai appena fatto alle rette funziona sui piani. Stessa figura, con lo spazio per stare in piedi.")},
    ]}/>
    <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
      letterSpacing:"0.1em",textTransform:"uppercase",color:TXT(pal.sand, dark),marginBottom:"0.3rem"}}>
      {tr("Where this shows up · in orbit", "Dove si vede · in orbita")}
    </div>
    <StageMark dark={dark} accent={pal.sand}>{tr("Towers in orbit", "Antenne in orbita")}</StageMark>

    <motion.div initial={{opacity:0,y:8}} whileInView={{opacity:1,y:0}} viewport={{once:true,amount:0.2}}
      style={{borderRadius:16,padding:"1rem 1.05rem",marginBottom:"0.9rem",
        border:`2.5px solid ${pal.sand}`,background:dark?`${pal.sand}16`:`${pal.sand}0b`}}>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.4rem,5.4vw,1.75rem)",
        fontWeight:800,color:pal.ink,lineHeight:1.35,marginBottom:"0.5rem"}}>
        {tr("Same picture, one dimension up.", "Stessa figura, una dimensione in più.")}
      </div>
      {/* THIS PARAGRAPH USED TO SAY "RINGS NEEDED THREE TO PIN A POINT ON A
          map", which is both the past tense of something the reader may not
          have done and the answer the ring builder immediately above exists
          to hand them. It now says only that rings do close in, and keeps
          the count for the spheres, where the count is the surprise. */}
      {/* A COMPARISON WRITTEN AS A LIST OF SENTENCES. Rings and spheres are
          being held against each other, and in prose the reader has to
          carry the ring half in their head while reading the sphere half.
          Two columns and the comparison does itself; the line underneath
          then gets to be the surprise it is. */}
      <div style={{display:"grid",gap:"0.5rem",marginBottom:"0.6rem",
        gridTemplateColumns:"repeat(auto-fit, minmax(min(215px, 100%), 1fr))"}}>
        {[
          {src:tr("A tower on the ground gives you", "Un'antenna a terra ti dà"), shape:tr("a ring", "un anello"), ring:true, col:pal.warm, colT:pal.warmT,
           note:tr("flat map, flat answer", "mappa piatta, risposta piatta")},
          {src:tr("A satellite in orbit gives you", "Un satellite in orbita ti dà"), shape:tr("a sphere", "una sfera"), ring:false, col:pal.sand, colT:TXT(pal.sandT, dark),
           note:tr("you could be above the ground as well as along it", "potresti essere sopra il suolo oltre che lungo di esso")},
        ].map(({src,shape,ring,col,colT,note})=>(
          <div key={shape} style={{borderRadius:12,padding:"0.6rem 0.8rem",minWidth:0,
            border:`1.5px solid ${col}33`,borderLeft:`4px solid ${col}`,
            background:dark?`${col}0d`:`${col}07`}}>
            <div style={{display:"flex",alignItems:"center",gap:"0.7rem"}}>
              {/* A RING AND A SPHERE, NAMED AND NOT DRAWN. Both are one
                  circle away from being on the page, and the difference
                  between them is the whole comparison these two cards are
                  making. */}
              <svg viewBox="0 0 54 54" role="img"
                aria-label={ring ? tr("a flat ring", "un anello piatto") : tr("a sphere, drawn as a ring with the far side curving behind it", "una sfera, disegnata come un anello con il lato lontano che curva dietro")}
                style={{width:46,height:46,flexShrink:0}}>
                <circle cx="27" cy="27" r="18" fill="none" stroke={col} strokeWidth="2.6"/>
                {!ring && <>
                  <ellipse cx="27" cy="27" rx="18" ry="6.5" fill="none" stroke={col}
                    strokeWidth="1.6" opacity="0.55"/>
                  <ellipse cx="27" cy="27" rx="6.5" ry="18" fill="none" stroke={col}
                    strokeWidth="1.6" opacity="0.55"/>
                </>}
                <circle cx="27" cy="27" r="2.6" fill={col}/>
              </svg>
              <div style={{minWidth:0}}>
                <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.55}}>{src}</div>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:800,
                  color:colT,lineHeight:1.3,margin:"0.1rem 0 0.15rem"}}>{shape}</div>
              </div>
            </div>
            <div style={{fontSize:"1.12rem",color:pal.ink2,lineHeight:1.6,marginTop:"0.15rem"}}>{note}</div>
          </div>
        ))}
      </div>
      <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75,marginBottom:"0.8rem"}}>
        {tr(<>Rings close in on a flat map until a single place is left. Spheres are not as
        tidy: three of them leave you with <b style={{color:TXT(pal.sandT, dark)}}>two
        points rather than one</b>, and one of those is out in space, so the receiver
        keeps the one it could plausibly be standing on.</>,
        <>Su una mappa piatta gli anelli si stringono finché resta un solo posto. Le sfere non sono così
        ordinate: tre di loro ti lasciano <b style={{color:TXT(pal.sandT, dark)}}>due
        punti invece di uno</b>, e uno dei due è nello spazio, quindi il ricevitore
        tiene quello su cui potrebbe plausibilmente trovarsi.</>)}
      </div>

      {/* THE CLOCK, FINALLY SAID WITH A NUMBER THAT LANDS. The old card gave
          "300 metres in a millionth of a second" and left the reader to work
          out why that mattered. The comparison is what matters: a cheap clock
          is out by about a thousandth, and a thousandth of a light-second is
          three hundred kilometres. */}
      <div style={{borderRadius:12,padding:"0.85rem 0.9rem",marginBottom:"0.8rem",
        border:`2px solid #A32D2D`,background:dark?"rgba(163,45,45,0.16)":"rgba(163,45,45,0.09)"}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
          letterSpacing:"0.1em",textTransform:"uppercase",color:TXT("#A32D2D", dark),
          marginBottom:"0.4rem"}}>{tr("except the distances are guesses", "solo che le distanze sono stime")}</div>
        <ExBeats dark={dark} accent={"#A32D2D"} beats={[
          {k:tr("The clock is the weak link", "L'orologio è l'anello debole"), read:tr(<>Every one of those distances came from a clock,
            and the clock in your pocket is cheap.</>, <>Ognuna di quelle distanze viene da un orologio,
            e l'orologio che hai in tasca è economico.</>)},
          {k:tr("And a cheap clock costs you", "E un orologio economico ti costa"), read:tr(<>Out by a <b>thousandth of a second</b> and the
            distance it hands back is out by{" "}
            <b style={{color:TXT("#A32D2D", dark)}}>three hundred kilometres</b>, because that is
            how far light travels in a thousandth of a second.</>, <>Sbaglia di un <b>millesimo di secondo</b> e la
            distanza che restituisce è sbagliata di{" "}
            <b style={{color:TXT("#A32D2D", dark)}}>trecento chilometri</b>, perché è
            la strada che la luce fa in un millesimo di secondo.</>)},
        ]}/>
        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75,marginTop:"0.5rem"}}>
          {tr(<>Nobody fixes the clock. They do the thing this chapter has been teaching:{" "}
          <b style={{color:TXT(pal.sandT, dark)}}>call the error t and make it a fourth
          unknown</b>. A fourth unknown wants a fourth equation, and a fourth equation is a
          fourth satellite.</>,
          <>Nessuno aggiusta l'orologio. Si fa la cosa che questo capitolo ha insegnato:{" "}
          <b style={{color:TXT(pal.sandT, dark)}}>chiama l'errore t e rendilo una quarta
          incognita</b>. Una quarta incognita vuole una quarta equazione, e una quarta equazione è un
          quarto satellite.</>)}
        </div>
      </div>

      <div style={{display:"grid",gap:"0.6rem",marginBottom:"0.7rem",
        gridTemplateColumns:"1fr 1fr"}}>
        {[[tr("unknowns", "incognite"),4,pal.warm,pal.warmT,tr("x, y, z and t", "x, y, z e t")],
          [tr("satellites", "satelliti"),sats,pal.sage,pal.sageT,tr("one equation each", "un'equazione ciascuno")]].map(([lab,n,c,ct,sub])=>(
          <div key={lab} style={{minWidth:0,borderRadius:12,padding:"0.7rem 0.6rem",
            textAlign:"center",border:`2px solid ${c}`,
            background:dark?`${c}1e`:`${c}10`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
              letterSpacing:"0.1em",textTransform:"uppercase",
              color:TXT(ct, dark)}}>{lab}</div>
            <motion.div key={String(n)} initial={{scale:0.7,opacity:0}} animate={{scale:1,opacity:1}}
              transition={{type:"spring",stiffness:420,damping:18}}
              style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(2.2rem,9.5vw,3.4rem)",fontWeight:800,
                color:TXT(ct, dark),lineHeight:1}}>{n}</motion.div>
            <div style={{fontSize:"1.12rem",color:pal.ink2,lineHeight:1.4}}>{sub}</div>
          </div>
        ))}
      </div>

      <div aria-hidden="true" style={{display:"flex",justifyContent:"center",
        gap:"0.45rem",marginBottom:"0.7rem"}}>
        {[1,2,3,4,5].map(i=>(
          <motion.span key={i} animate={{opacity:i<=sats?1:0.2,y:i<=sats?0:4}}
            transition={{type:"spring",stiffness:300,damping:22}}
            style={{fontSize:"1.7rem",lineHeight:1}}>🛰️</motion.span>
        ))}
      </div>

      <div style={{display:"flex",gap:"0.5rem",justifyContent:"center",flexWrap:"wrap",
        marginBottom:"0.7rem"}}>
        {[[tr("− satellite", "− satellite"), ()=>setSats(n=>Math.max(2,n-1)), sats<=2],
          [tr("+ satellite", "+ satellite"), ()=>setSats(n=>Math.min(5,n+1)), sats>=5]].map(([lab,fn,off])=>(
          <motion.button key={lab} whileHover={off?{}:{y:-2}} whileTap={off?{}:{scale:0.96}}
            onClick={()=>{ if(!off){ fn(); playSound("tick") } }} disabled={off}
            style={{padding:"0.55rem 1.05rem",borderRadius:999,cursor:off?"default":"pointer",
              border:`1.5px solid ${off?pal.bdr:pal.sand}`,
              background:off?"transparent":(dark?`${pal.sand}22`:`${pal.sand}14`),
              // Same stepper, same stacked dimming as the one above.
              color:off?quietText(dark):TXT(pal.sandT, dark),
              fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
              letterSpacing:"0.08em",textTransform:"uppercase"}}>{lab}</motion.button>
        ))}
      </div>

      <motion.div key={sats} initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
        style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.35rem,5.2vw,1.65rem)",
          fontWeight:800,lineHeight:1.4,textAlign:"center",
          color:sats<4?"#A32D2D":sats===4?TXT(pal.sageT, dark):TXT(pal.sandT, dark)}}>
        {sats<4
          ? tr(<>{4-sats} short. Still a whole {sats===3?"line":"patch"} of places that all fit.</>, <>Ne {sats===3?"manca uno":`mancano ${4-sats}`}. Ancora un'intera {sats===3?"linea":"regione"} di posti che vanno tutti bene.</>)
          : sats===4
          ? tr(<>Four and four. One point, and your watch gets corrected on the way.</>, <>Quattro e quattro. Un punto, e intanto il tuo orologio viene corretto.</>)
          : tr(<>One spare, and the spare is a free check on the other four.</>, <>Uno in più, e quello in più è un controllo gratis sugli altri quattro.</>)}
      </motion.div>
    </motion.div>
    {/* THE POINT OF THE SLIDE, SAID ONCE AT THE END. Three instances, so that
        "systems locate things" is a pattern and not an anecdote about phones. */}
    <motion.div initial={{opacity:0,y:8}} whileInView={{opacity:1,y:0}} viewport={{once:true,amount:0.2}}
      style={{borderRadius:16,padding:"1rem 1.05rem",marginBottom:"1rem",
        border:`2px solid ${pal.bdr}`,
        background:dark?"rgba(255,255,255,0.03)":"rgba(255,255,255,0.66)"}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
        letterSpacing:"0.12em",textTransform:"uppercase",color:pal.ink2,
        marginBottom:"0.6rem"}}>{tr("the same three rings, elsewhere", "gli stessi tre anelli, altrove")}</div>
      <div style={{display:"grid",gap:"0.55rem",
        gridTemplateColumns:"repeat(auto-fit,minmax(min(175px, 100%), 1fr))"}}>
        {[["🌍", pal.warm, pal.warmT, tr("An earthquake", "Un terremoto"), tr("Three seismometers time the shock. Three distances, one epicentre, found before anybody gets there.", "Tre sismografi cronometrano la scossa. Tre distanze, un epicentro, trovato prima che qualcuno arrivi sul posto.")],
          ["📶", pal.sage, pal.sageT, tr("A phone indoors", "Un telefono al chiuso"), tr("No sky, so it uses the wifi routers it can hear instead. Same three rings, smaller room.", "Niente cielo, quindi usa invece i router wifi che riesce a sentire. Stessi tre anelli, stanza più piccola.")],
          /* TWO STATIONS GIVE ONE HYPERBOLA, which locates nothing: a
             crossing wants two of them, so it wants two pairs of stations.
             Three is also the count the eyebrow above these cards is
             built on. */
          ["⚓", pal.sand, pal.sandT, tr("A ship, in 1940", "Una nave, nel 1940"), tr("Three radio stations and a paper chart. No satellites, no computer, and a navigator fixing a position in the middle of the Atlantic from where the curves crossed.", "Tre stazioni radio e una carta nautica. Niente satelliti, niente computer, e un navigatore che fissa una posizione in mezzo all'Atlantico da dove si incrociavano le curve.")]
        ].map(([icon,c,ct,head,body])=>(
          <div key={head} style={{minWidth:0,borderRadius:12,padding:"0.8rem 0.85rem",
            border:`2px solid ${c}`,background:dark?`${c}16`:`${c}0a`}}>
            <div style={{fontSize:"1.7rem",lineHeight:1,marginBottom:"0.3rem"}}>{icon}</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:800,
              color:TXT(ct, dark),lineHeight:1.25,marginBottom:"0.2rem"}}>{head}</div>
            <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.6}}>{body}</div>
          </div>
        ))}
      </div>
      <div style={{marginTop:"0.8rem",fontFamily:"'Fraunces',serif",
        fontSize:"clamp(1.4rem,5.4vw,1.75rem)",fontWeight:800,color:pal.ink,
        lineHeight:1.35,letterSpacing:"-0.015em"}}>
        {tr("Different machines, different centuries, one piece of algebra.", "Macchine diverse, secoli diversi, un solo pezzo di algebra.")}
      </div>
      {/* AND NOT A SENTENCE AFTER IT. "Write down what you know as
          equations, then find the one place they are all true together, you
          have been doing it since the first page of this chapter" is the
          chapter read back to somebody who has just finished it, and the
          badge below says the same rule in eight words. */}
    </motion.div>

    {/* "THREE DISTANCES, ONE PLACE" IS THE FLAT-MAP COUNT ONLY, and the
        satellite stretch above it spends its whole length saying that three
        spheres leave two points and that a fourth unknown wants a fourth
        satellite. The badge now carries the rule that survives both: count
        what you do not know, then go and measure that many distances. */}
    <LevelBadge dark={dark} label={tr("Count the unknowns, then measure that many distances", "Conta le incognite, poi misura altrettante distanze")}/>
    <motion.button onClick={()=>onGoToPractice?.()}
      whileHover={{y:-2}} whileTap={{scale:0.97}}
      style={{display:"block", width:"100%", padding:"0.95rem",
        background:pal.warmF, border:"none", borderRadius:12, color:"#fff",
        fontSize:"1.2rem", fontWeight:700, cursor:"pointer", marginTop:"0.5rem",
        boxShadow:`0 6px 24px ${pal.warm}44`}}>
      {tr("Go to Practice →", "Vai alla pratica →")}
    </motion.button>
  </>
}

function buildSlides(dark) {
  const pal = P(dark)

  // ── Slide 0: concept-hook intro, before any mechanics ───────────────────────
  // ── Slide 1: what a system is, found as an intersection ─────────────────────
  return [
    { accent:pal.warm,  content:({next,dark})=><Slide0 next={next} dark={dark}/> },
    { accent:pal.warm,  content:({next,dark})=><Slide1 next={next} dark={dark}/> },
    { accent:pal.sage,  content:({next,dark})=><Slide2 next={next} dark={dark}/> },
    { accent:pal.warm,  content:({next,dark})=><Slide3 next={next} dark={dark}/> },
    { accent:pal.sage,  content:({next,dark})=><Slide4 next={next} dark={dark}/> },
    { accent:pal.warm,  content:({next,dark})=><Slide4B next={next} dark={dark}/> },
    { accent:pal.warm,  content:({next,dark})=><Slide5 next={next} dark={dark}/> },
    { accent:pal.warm,  content:({next,dark})=><Slide5B next={next} dark={dark}/> },

    // Slide 6: determinants, with an interactive 2×2 calculator
    { accent:pal.sage, content:({next,dark})=><Slide6 next={next} dark={dark}/> },
    // The inverse-matrix slide used to sit here. A⁻¹ is a lovely object and
    // it is not what this chapter is for: a reader who can eliminate, read a
    // matrix and test a determinant can solve every system in the chapter
    // without ever meeting it, and the slide spent its length on a second
    // machine instead of on the one being taught. Removed rather than
    // shortened.
    { accent:pal.sand, content:({next,dark})=><Slide8 next={next} dark={dark}/> },
    { accent:pal.sand, content:({next,dark,onGoToPractice})=><Slide8B next={next} dark={dark} onGoToPractice={onGoToPractice}/> }
  ]
}

// THE ONE MULTIPLICATION THE SLIDE ASKS THE READER TO TAKE ON TRUST.
// The paragraph below Ax = b describes the row-against-column product in
// words: lay the row against the column, multiply what lines up, add. A
// described operation is an operation the reader has to build in their head
// while still reading the sentence that describes it. Here the row and the
// column are printed one directly above the other, so "what lines up" is
// what is literally lined up, and the product is read off the page rather
// than imagined. It also breaks the longest unbroken stretch of prose in
// the chapter, which ran the whole height of this phase.
function RowTimesColumn({ dark, a, b }) {
  const pal = P(dark)
  // Raw viewBox numbers shrink with the figure, so these labels fell under the
  // readability floor on a 320px phone. figPx asks for a size ON SCREEN and
  // holds it below the reference width, leaving 390 and wider exactly as they were.
  const ref = useRef(null), k = useFigK(ref)
  // THE TWO SIDE LABELS NEED A GUTTER OF THEIR OWN. "ROW OF A" is eight mono
  // characters with letterspacing, which is 116 viewBox units once the type
  // holds its size on a narrow phone, and the first column sat at 110: the
  // label ran straight through the number. The pairs move right, the rule and
  // the total move with them, and the label gutter is now wide enough at every
  // width instead of only at the one everything was drawn at.
  const CX = [155, 250]
  const pair = (cx, top, bottom, topCol, botCol) => (
    <g>
      <text x={cx} y={46} textAnchor="middle" fontFamily="'DM Mono',monospace"
        fontSize={figPx(21.1, k, 26)} fontWeight={800} fill={TXT(topCol, dark)}>{top}</text>
      <line x1={cx} y1={56} x2={cx} y2={63} stroke={pal.ink2} strokeWidth={1.5} opacity={0.45}/>
      <text x={cx} y={78} textAnchor="middle" fontFamily="'DM Mono',monospace"
        fontSize={figPx(12.2, k, 15)} fill={pal.ink2}>&#215;</text>
      <line x1={cx} y1={84} x2={cx} y2={91} stroke={pal.ink2} strokeWidth={1.5} opacity={0.45}/>
      <text x={cx} y={112} textAnchor="middle" fontFamily="'DM Mono',monospace"
        fontSize={figPx(21.1, k, 26)} fontWeight={800} fill={TXT(botCol, dark)}>{bottom}</text>
    </g>
  )
  const sign = Number(b) < 0 ? "\u2212" : "+"
  const mag = num(Math.abs(Number(b)))
  return (
    <svg ref={ref} viewBox="0 0 330 182" style={{width:"100%",display:"block"}} role="img"
      aria-label={tr(`One row of A written directly above the column. ${num(a)} sits over x and ${num(b)} sits over y, each pair multiplied, the two results added.`, `Una riga di A scritta direttamente sopra la colonna. ${num(a)} sta sopra x e ${num(b)} sta sopra y, ogni coppia moltiplicata, i due risultati sommati.`)}>
      <text x={14} y={46} fontFamily="'DM Mono',monospace" fontSize={figPx(12.6, k, 15.5)} fontWeight={700}
        letterSpacing="0.08em" fill={TXT(pal.sage, dark)}>{tr("ROW OF A", "RIGA DI A")}</text>
      <text x={14} y={112} fontFamily="'DM Mono',monospace" fontSize={figPx(12.6, k, 15.5)} fontWeight={700}
        letterSpacing="0.08em" fill={TXT(pal.warm, dark)}>{tr("COLUMN", "COLONNA")}</text>
      {pair(CX[0], num(a), "x", pal.sage, pal.warm)}
      {pair(CX[1], num(b), "y", pal.sage, pal.warm)}
      <line x1={120} y1={132} x2={290} y2={132} stroke={pal.ink2} strokeWidth={1.5} opacity={0.4}/>
      <text x={205} y={164} textAnchor="middle" fontFamily="'DM Mono',monospace"
        fontSize={figPx(17.9, k, 22)} fontWeight={800} fill={TXT(pal.sandT, dark)}>
        {`${num(a)}\u00b7x ${sign} ${mag}\u00b7y`}
      </text>
    </svg>
  )
}

export default function SystemsModule({sent,mode,darkMode,onComplete,onGoToPractice,startSlide,onSlideChange}) {
  const pal=P(darkMode)
  // `sent` is set when the reader was aimed at a specific slide from outside
  // the chapter (the beliefs panel's "Take it apart", which knows exactly
  // which slide dismantles the belief). Such a visit opens straight into
  // Learn: Module already skips its own Learn/Practice intro for it, so a
  // landing page here would offer the same two choices a second time, and
  // being sent somewhere and then asked where to go is not a deep link.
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
  // There used to be a SECOND effect here, a bare setTimeout(80) firing
  // three scrollTo calls on the same `view` change. Two resets racing on one
  // event is the state pageTop.js exists to end, and the naive one loses:
  // it fires once against a page that is still growing. The hold below is
  // the only authority.

  // Any change of view is a new page for the reader, and a new page
  // starts at the top of itself. Landing to slides, slides to practice
  // and back again all change the page without changing the slide, so
  // nothing else in the app was resetting the scroll for them.
  useEffect(()=>{ scrollPageToTop() },[view])
  const[slide,setSlide]=useState(startSlide||0)
  // `visited` tracks every slide index the reader has ever reached in this
  // Learn session, and the render below keeps each of those mounted
  // permanently, hidden with CSS `display` when it is not the current one, so
  // its internal state sits untouched until the reader scrolls back to it.
  // Giving the visible slide's subtree a `key={slide}` inside AnimatePresence
  // instead has React unmount it completely on the way out and build a brand
  // new one, with fresh useState everywhere, on the way back, which resets
  // every answered question, every solved wizard step and every dragged
  // playground value. A slide never reached stays unmounted, so nothing
  // narrates or plays a sound ahead of the reader.
  const[visited,setVisited]=useState(()=>new Set([startSlide||0]))
  // Tracking the current slide here covers every route into a slide at once,
  // including ones added later, instead of patching each navigation callback.
  // Extending `visited` from goNext alone leaves every other arrival,
  // Previous or resuming a saved session at an index nobody walked to in THIS
  // session, moving `slide` to an index the render guard below still counts
  // as unvisited, and the page comes back empty with only the header on it.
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

  useEffect(()=>{
    piSilence(); stopSpeaking()
    resetTally()   // a re-entry starts from nothing
  },[])
  function goNext(){if(slide===slides.length-1){onComplete?.();return}const nextSlide=Math.min(slide+1,slides.length-1);setSlide(nextSlide);setVisited(v=>v.has(nextSlide)?v:new Set(v).add(nextSlide));scrollPageToTop()}
  function goToPractice(){onComplete?.();onGoToPractice?.()}

  if(view==="landing") return (
    <motion.div initial={{opacity:0,y:16}} animate={{opacity:1,y:0}} style={{maxWidth:720,margin:"0 auto",padding:"1rem"}}>

      <div className="kaus-mast" style={{display:"flex",alignItems:"center",gap:"1rem",flexWrap:"wrap",marginBottom:"1.15rem",paddingTop:"0.3rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",fontWeight:500,lineHeight:1.35}}>
          {/* Numbers, not subscripts. The chapter's first screen is not the
              place to meet a₁ and b₂: a real pair says "system" faster and
              asks nothing to be remembered. */}
          <div><span style={{color:pal.warmT}}>2</span><span style={{color:pal.ink}}>x + </span><span style={{color:pal.sageT}}>3</span><span style={{color:pal.ink}}>y = </span><span style={{color:pal.sandT}}>7</span></div>
          <div><span style={{color:pal.warmT}}>4</span><span style={{color:pal.ink}}>x − </span><span style={{color:pal.sageT}}>1</span><span style={{color:pal.ink}}>y = </span><span style={{color:pal.sandT}}>2</span></div>
        </div>
        {/* The chapter landing carries one flourish beside its own big symbol: a curve, an arc, a row of dots, drawn at low opacity next to a heading that already names the subject. It illustrates the title rather than adding to it, and every chapter has the same one, so none is announced. */}
        <svg aria-hidden="true" focusable="false" width="100" height="88" viewBox="0 0 100 88" style={{flexShrink:0,opacity:0.65}}>
          <motion.line x1="6" y1="70" x2="94" y2="14" stroke={pal.warm} strokeWidth={3} strokeLinecap="round"
            initial={{pathLength:0,opacity:0}} animate={{pathLength:1,opacity:1}} transition={{duration:1,ease:"easeInOut",delay:0.2}}/>
          <motion.line x1="6" y1="14" x2="94" y2="70" stroke={pal.sage} strokeWidth={3} strokeLinecap="round"
            initial={{pathLength:0,opacity:0}} animate={{pathLength:1,opacity:1}} transition={{duration:1,ease:"easeInOut",delay:0.4}}/>
          <motion.circle cx="50" cy="42" r="4.5" fill={pal.sand}
            initial={{scale:0,opacity:0}} animate={{scale:1,opacity:1}} transition={{delay:0.95,type:"spring"}}/>
        </svg>
      </div>

      <ChapterTitle dark={darkMode} pal={pal}
        title={tr(<>Where two truths are<br/>forced to agree.</>, <>Dove due verità sono<br/>costrette ad andare d'accordo.</>)}
        blurb={tr(<>Seven cinema tickets and a receipt for €62. Neither fact tells you anything on its own, and together they leave exactly one group of people standing. <strong style={{color:pal.warmT}}>Finding the one case that survives every condition at once is the entire skill</strong>, and a GPS fix is that same move, run several times a second.</>, <>Sette biglietti del cinema e uno scontrino da 62 €. Nessuno dei due fatti ti dice niente da solo, e insieme lasciano in piedi esattamente un gruppo di persone. <strong style={{color:pal.warmT}}>Trovare l'unico caso che sopravvive a tutte le condizioni insieme è tutta l'abilità</strong>, e un GPS che ti localizza fa la stessa mossa, diverse volte al secondo.</>)}/>


<ChapterDoors n={3} dark={darkMode} pal={pal}
        learnDesc={tr("Two ways to make a letter leave the page, the two ways a system can break, and a solver you can poke.", "Due modi per far uscire una lettera dalla pagina, i due modi in cui un sistema può rompersi, e un risolutore da stuzzicare.")}
        practiceDesc={tr("Two hints for the moments where you know the method and not the move.", "Due suggerimenti per i momenti in cui conosci il metodo ma non la mossa.")}
        onLearn={()=>setView("learn")} onPractice={()=>onGoToPractice?.()}/>

      {/* THE FOUR CHIPS THAT STOOD HERE were already the best version of
          this block in the app: an icon, a name and a clause each, rather
          than the bare nouns every other chapter carried. They are the same
          block as everywhere else now, and what changed is that the clause
          became a sentence with the idea inside it. See chapterOut.jsx. */}
      
    </motion.div>
  )

  

  function goPrevOrExit(){
    stopSpeaking(); piSilence()
    if(slide>0){
      setSlide(s=>Math.max(s-1,0))
      // Going back is as much a new page as going forward, and it gets the
      // same hold. A bare setTimeout(80) fires against a slide that is a
      // fraction of its final height, which is the whole reason pageTop
      // watches the document instead of guessing at a delay.
      scrollPageToTop()
    }else{
      setView("landing")
    }
  }
  return (
    <div>
      <NumInputCSS/>
      <div style={{display:"flex",alignItems:"center",gap:"1rem",maxWidth:720,margin:"0 auto",marginBottom:"1rem"}}>
        <motion.button whileHover={{ scale:1.03, x:-2 }} whileTap={{ scale:0.97 }}
          onClick={goPrevOrExit}
          style={{ background:`${pal.warm}14`, border:`1.5px solid ${pal.warm}50`, borderRadius:12,
            padding:"0.5rem 1rem", color:pal.ink, fontSize:"0.93rem", fontWeight:600,
            fontFamily:"'DM Mono',monospace", letterSpacing:"0.06em",
            textTransform:"uppercase", cursor:"pointer", minHeight:40,
            display:"flex", alignItems:"center", gap:"0.45rem",
            boxShadow:`0 2px 8px ${pal.warm}14`, transition:"box-shadow 0.2s" }}>
          <span aria-hidden="true" style={{ fontSize:"0.93rem" }}>←</span> {tr("Previous", "Indietro")}
        </motion.button>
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
      {/* See the `visited` note near the top of this component. Every slide
          the reader has ever reached stays mounted here permanently,
          display:none when it is not the current one, instead of being
          swapped for a fresh instance on every navigation, so Previous
          returns to exactly how that slide was left. Framer Motion still
          plays each slide's enter animation, but only the one time it first
          mounts: flipping `display` on an already-mounted node never
          re-triggers initial to animate, so revisiting shows it instantly,
          mid-progress, with no replayed intro and no replayed coach
          narration. `id="kaus-slide"` stays on the currently-visible card
          only, so anything outside still finds exactly one of it. */}
      <div style={{position:"relative",maxWidth:720,margin:"0 auto"}}>
        {slides.map((s,i)=>{
          if(!visited.has(i) && i!==slide) return null
          return (
            <div key={i} style={{display:i===slide?"block":"none"}}>
              <motion.div id={i===slide?"kaus-slide":undefined}
                initial={{opacity:0,y:24,scale:0.98}} animate={{opacity:1,y:0,scale:1}}
                transition={{duration:0.32,ease:[0.25,0.46,0.45,0.94]}}
                className="kaus-slidepad" style={{background:pal.card,borderRight: `1px solid ${pal.bdr}`, borderBottom: `1px solid ${pal.bdr}`, borderLeft: `1px solid ${pal.bdr}`,borderTop:`3px solid ${s.accent}`,borderRadius:16,padding:"2.2rem clamp(1.15rem, 4.8vw, 2.4rem)",boxShadow:darkMode?"0 8px 48px rgba(0,0,0,0.5)":"0 8px 48px rgba(0,0,0,0.08)"}}>
                <SlideScope id={"m3s"+i}>{s.content({next:goNext,onGoToPractice:goToPractice,dark:darkMode})}</SlideScope>
                <SlideAside n={3} i={i} dark={darkMode} />
              </motion.div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
