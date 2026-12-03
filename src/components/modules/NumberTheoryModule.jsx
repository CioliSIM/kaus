import {L as tr, markItalian } from "../lang"
import { useState, useEffect, useRef, createContext, useContext } from "react"
import { scrollPageToTop } from "../pageTop"
import Path from "../SlidePath"
import { motion } from "framer-motion"
import { coachSay, piPresence, piSilence } from "../CoachOverlay"
import { noteRep } from "../trainingLog"
import { stopSpeaking, CoachRead } from "../Coach"
import Coach from "../Coach"
import { CoachGuide, useCoachCompanion, CoachTakeover } from "../CoachCompanion"
import AskBlock from "../AskBlock"
import { litText, axisLabel, whiteOn } from "../textSafe"
import { Seam, neg } from "../slideKit"
import { ChapterTitle, ChapterDoors } from "../ChapterLanding"
import SlideAside from "../SlideAside"
import { sharedAudioCtx } from "../audio"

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

// The hue as a SURFACE. A fill that carries white type has to be the
// deepened value, not the raw hue: white on the raw warm measures 4.07:1
// where the text needs 4.5. Most of these fills arrive as a variable out of
// a data array, so the lookup is by value.
const _SURF = (() => { const m = { d: {}, l: {} }
  for (const dk of [true, false]) { const p = P(dk)
    for (const k of ["warm","sage","sand","gold","viol","rust","navy","teal","blue","pur","bronze"])
      if (p[k] && p[k + "F"]) m[dk ? "d" : "l"][p[k]] = p[k + "F"] }
  return m })()
const SURF = (c, dark) => (dark ? _SURF.d : _SURF.l)[c] || (_SURF.l[c] || c)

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
// Multi-digit unicode superscript exponents (e.g. "10¹⁸") render with digits
// at inconsistent heights in most fonts, because the single-digit superscript
// codepoints come from different Unicode blocks. Any run of two or more
// superscript-digit characters is split out into a real <sup> with normal
// digits, which every font aligns correctly. A lone superscript digit is left
// as it is, since it renders fine.
const SUP_MAP={"⁰":"0","¹":"1","²":"2","³":"3","⁴":"4","⁵":"5","⁶":"6","⁷":"7","⁸":"8","⁹":"9"}
// The other direction, for strings built at runtime. A factorisation used to
// come out as "360 = 2^3 × 3^2 × 5" while the chips right underneath it wrote
// the same exponents as 2³ and 3², so two adjacent lines disagreed about how
// a power is written. Everything the reader sees uses the real characters,
// and fixExp above turns any multi-digit run into a proper <sup>.
const TO_SUP={"0":"⁰","1":"¹","2":"²","3":"³","4":"⁴","5":"⁵","6":"⁶","7":"⁷","8":"⁸","9":"⁹"}
const sup=(v)=>String(v).split("").map(c=>TO_SUP[c]||c).join("")
function fixExp(text){if(typeof text!=="string")return text;return text.split(/([⁰¹²³⁴⁵⁶⁷⁸⁹]{2,})/g).map((p,i)=>/^[⁰¹²³⁴⁵⁶⁷⁸⁹]{2,}$/.test(p)?<sup key={i}>{p.split("").map(c=>SUP_MAP[c]).join("")}</sup>:p)}
// ── playSound ─────────────────────────────────────────────────────────────────
// A single AudioContext is made on first use and reused. Building a new one
// per call and never closing it runs into the cap browsers put on live
// contexts per document (WebKit allows four to six), after which the
// constructor throws, the bare catch swallows it, and every sound in the
// module stays silent for the rest of the session with nothing in the
// console. One Learn pass fires this dozens of times.
// The context is shared with every other sound in the app. See audio.js:
// each file solving the cap on its own is what put the application past it.
function audioCtx() { return sharedAudioCtx() }
function playSound(t){try{const c=audioCtx();if(!c)return;const o=c.createOscillator(),g=c.createGain();o.connect(g);g.connect(c.destination);if(t==="correct"){o.frequency.value=523;g.gain.setValueAtTime(0.18,c.currentTime);g.gain.exponentialRampToValueAtTime(0.001,c.currentTime+0.4)}else{o.frequency.value=200;g.gain.setValueAtTime(0.12,c.currentTime);g.gain.exponentialRampToValueAtTime(0.001,c.currentTime+0.25)};o.start();o.stop(c.currentTime+0.5);o.onended=()=>{try{o.disconnect();g.disconnect()}catch{}}}catch(e){}}

// ── deferred UI steps ────────────────────────────────────────────────────────
// A setTimeout that schedules a setState and keeps no handle goes on firing
// after its component is gone, holding the whole closure alive, and the
// module unmounts on navigation. `later` is the same call with the handle
// kept and cleared on unmount.
function useTimers(){
  const handles=useRef([])
  useEffect(()=>()=>{handles.current.forEach(clearTimeout);handles.current=[]},[])
  return(fn,ms)=>{
    const h=setTimeout(()=>{
      handles.current=handles.current.filter(x=>x!==h)
      fn()
    },ms)
    handles.current.push(h)
    return h
  }
}
function LevelBadge({dark,label}){const pal=P(dark);return<div style={{background:dark?"rgba(96,48,192,0.15)":"rgba(96,48,192,0.11)",border:`1.5px solid ${pal.viol}`,borderRadius:12,padding:"0.6rem 1rem",marginBottom:"0.8rem",fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",color:pal.violT,fontWeight:700,textAlign:"center"}}>{label}</div>}
function Next({dark,onClick,label}){const pal=P(dark);return<motion.button data-kaus-next="" data-hold="" whileHover={{y:-2,boxShadow:`0 8px 24px ${pal.viol}44`}} whileTap={{scale:0.97}} onClick={() => { onClick && onClick(); scrollPageToTop() }} style={{width:"100%",padding:"0.9rem",background:pal.violF,border:"none",borderRadius:12,color:"#fff",fontSize:"1.12rem",fontWeight:700,cursor:"pointer",boxShadow:`0 6px 20px ${pal.viol}44`}}>{label||"Continue →"}</motion.button>}
// Four hues that identify the four option slots in a challenge, so A, B, C
// and D are told apart by colour and not only by a letter. They are
// deliberately NOT the palette's sage or the wrong-answer red: those two mean
// "correct" and "incorrect" everywhere in this app, and an option must not
// look like it is already telling you the answer before you have picked it.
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
// One paragraph of `explanation` gives every explanation in the project the
// same shape however different its content. These four pieces are the
// vocabulary an explanation is built from instead. A call site picks the one
// or two that fit ITS idea, which is what keeps every explanation looking
// like itself rather than like a template. See _EXPLANATION_STANDARD.md.
//
//   ExSteps    an argument that has to be walked in order
//   ExFormula  the one expression the whole thing reduces to
//   ExNote     the aside, the trap, the "watch out"
export function ExSteps({dark,steps=[],accent}){
  const pal=P(dark)
  const col=accent||pal.warm
  // The steps hang off one accent rail, each arriving under the one before
  // it, and the final line, where the answer lands, carries the weight.
  // Numbering the boxes adds nothing the order of the lines does not already
  // say, and makes every argument look like an assembly manual.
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
  const col=accent||pal.warm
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
        letterSpacing:"0.1em",textTransform:"uppercase",color:TXT(col, dark),marginBottom:0}}>{label}</div>
    </div>
    <div className="kaus-prose" style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.62}}>{children}</div>
  </motion.div>
}

// The closed button carries a slow looping pulse-ring plus a periodic wiggle
// on the bulb, and the reveal gets a gradient header, a spring-in bulb pop
// and a soft shadow, so asking for the hint reads as a small reward rather
// than a plain expand.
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
        {/* The hint payload gets the attention, not only the button: the text
            steps to 1.23rem, a string hint arrives one sentence at a time
            with a stagger instead of as a block, and anything an author
            marked with <strong> gets the same tinted monospace pill the
            explanation panel already uses, so a formula inside a hint reads
            as a formula. None of it requires a call site to change. */}
        <div className="hint-body kaus-cardx" style={{background:dark?`${col}1c`:`${col}0d`,padding:"1.15rem 1.3rem",borderRight: `1.5px solid ${col}`, borderBottom: `1.5px solid ${col}`, borderLeft: `1.5px solid ${col}`,borderTop:"none"}}>
          <style>{`.hint-body strong { font-family:'DM Mono',monospace; font-weight:800; color:color-mix(in srgb, currentColor 26%, var(--emph, #2d5a4e)); }`}</style>
          {/* Pi hands the hint over himself, and each sentence is a beat of
              its own, which turns a two-sentence hint into two visible moves
              instead of one grey lump. Pi is silent here on purpose: the text
              beside him IS the delivery, and a second voice reading it over
              the challenge coach would be two Pis at once. */}
          {/* The beats are threaded on a hairline rail with a dot on each
              one, the sequence expressed by position instead of by notation.
              The last dot wears a soft ring, so the payoff line is marked as
              the landing point without a word. Each marker sits in a cell
              exactly one line-height tall and centres inside it, so it lands
              on the first line at any type size rather than being nudged
              there by a hand-tuned margin that drifts whenever the type size
              changes. A numeral in a filled disc is too small to read
              comfortably and too heavy to ignore, and carries no information
              either, because two or three sentences read top to bottom
              already ARE in order. */}
          {(()=>{
            const parts=(typeof hint==="string"?hint.replace(/([.!?])\s+/g,"$1\u0000").split("\u0000").filter(Boolean):[hint])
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
                  return<motion.div key={i} initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}
                    transition={{delay:0.24+i*0.24,type:"spring",stiffness:300,damping:24}}
                    style={{display:"flex",gap:"0.8rem",alignItems:"flex-start",marginTop:i?"0.9rem":0}}>
                    {many&&<span aria-hidden="true" style={{flexShrink:0,width:12,height:LINE,
                      display:"flex",alignItems:"center",justifyContent:"center"}}>
                      <span style={{width:lastOne?11:9,height:lastOne?11:9,borderRadius:"50%",
                        background:col,display:"block",
                        boxShadow:lastOne?`0 0 0 3.5px ${col}2e`:"none"}}/>
                    </span>}
                    <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
                      lineHeight:1.68,display:"block",flex:1,minWidth:0}}>
                      {part}
                    </span>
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

// The banner every question in this module opens with: an icon, the word
// itself, the per-question label as a filled pill, and a gradient rule
// underneath, so there is zero ambiguity that the slide just switched from
// reading to being tested. The `flavour` prop says what KIND of moment it is,
// a quick check, a trap, the last one on this idea, and the icon, the wording
// and the rule under it change with it: one identical banner repeated every
// time stops carrying information by the third slide. It is the one banner
// extended with one prop rather than a second component, so a call site that
// passes nothing renders exactly as before.
const CHALLENGE_FLAVOURS={
  work:    {icon:"🛠",  label:"Put it to work",          rule:"solid"  },
  quick:   {icon:"⚡",  label:"Quick one",               rule:"dotted" },
  trap:    {icon:"🪤",  label:"Mind the trap",           rule:"dashed" },
  predict: {icon:"🔮",  label:"Call it before you look", rule:"solid"  },
  listen:  {icon:"👂",  label:"Were you listening?",     rule:"dotted" },
  prove:   {icon:"🧾",  label:"Prove it",                rule:"double" },
  last:    {icon:"🏁",  label:"Last one on this",        rule:"solid"  },
}
// The same, in Italian.
const CHALLENGE_FLAVOURS_IT={
  work:    {icon:"🛠",  label:markItalian("Mettilo all'opera"),          rule:"solid"  },
  quick:   {icon:"⚡",  label:markItalian("Una veloce"),               rule:"dotted" },
  trap:    {icon:"🪤",  label:markItalian("Occhio alla trappola"),           rule:"dashed" },
  predict: {icon:"🔮",  label:markItalian("Dillo prima di guardare"), rule:"solid"  },
  listen:  {icon:"👂",  label:markItalian("Stavi ascoltando?"),     rule:"dotted" },
  prove:   {icon:"🧾",  label:markItalian("Dimostralo"),                rule:"double" },
  last:    {icon:"🏁",  label:markItalian("L'ultima su questo"),        rule:"solid"  },
}
function ChallengeBanner({col,label,dark,flavour="work"}){
  const FLAV=tr(CHALLENGE_FLAVOURS, CHALLENGE_FLAVOURS_IT)[flavour]||tr(CHALLENGE_FLAVOURS, CHALLENGE_FLAVOURS_IT).work
  return<>
    <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",flexWrap:"wrap",gap:"0.5rem",marginBottom:"0.7rem"}}>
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
    {FLAV.rule==="solid"
      ?<div style={{height:2,width:"100%",borderRadius:2,marginBottom:"0.9rem",
          background:`linear-gradient(90deg, ${col}aa, ${col}00)`}}/>
      :<div style={{height:0,width:"100%",marginBottom:"0.9rem",
          borderTop:`${FLAV.rule==="double"?3:2}px ${FLAV.rule} ${col}`,opacity:0.5}}/>}
  </>
}

// The scoped rule below turns every <strong> already written into these
// explanation strings into monospace in ITS OWN inline colour with a coloured
// rule underneath, so computed values and punchlines pop out of the prose
// with zero rewriting of the explanation content. A grey pill around each
// value chops the sentence into pieces while saying only "this is a number",
// and leaves the reader to reconstruct what it MEANT from words the pill has
// visually demoted; the rule keeps the value inside the sentence that gives
// it meaning.
//
// `takeaway` is the one generalisable line worth carrying to the next
// question. It leads, at heading size, directly under Pi's reaction and on a
// wrong answer too: whoever just missed the question is the reader who most
// needs the point stated outright before the working shows where it comes
// from.
const MCQ_EXPLAIN_CSS=`.mcq-explain strong { font-family:'DM Mono',monospace; font-weight:800; color:color-mix(in srgb, currentColor 26%, var(--emph, #2d5a4e)); }`
function ExplainPanel({children,dark,col,takeaway}){
  const pal=P(dark)
  return<div style={{display:"flex",flexDirection:"column",gap:"0.9rem"}}>
    {takeaway&&<motion.div initial={{opacity:0,y:10}} animate={{opacity:1,y:0}}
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
    </motion.div>}
    <div className="mcq-explain">
      <style>{MCQ_EXPLAIN_CSS}</style>
      <div style={{display:"flex",alignItems:"center",gap:"0.45rem",marginBottom:"0.6rem"}}>
        {tr(<><span style={{fontSize:"1.12rem"}}>📐</span>
        <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
          letterSpacing:"0.12em",textTransform:"uppercase",color:TXT(col, dark)||pal.sageT}}>How it follows</span></>, <><span style={{fontSize:"1.12rem"}}>📐</span><span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
          letterSpacing:"0.12em",textTransform:"uppercase",color:TXT(col, dark)||pal.sageT}}>Come ne segue</span></>)}
      </div>
      <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75}}>{children}</div>
    </div>
  </div>
}

// ── Coach Pi reacting inside the question's own feedback box, plus
// per-slide narration that never blocks. `randomVariant` is the anti-repeat
// picker: pass a per-call-site ref (useRef(-1)) and it never shows the exact
// same line twice in a row at that spot. CORRECT_LINES and MCQ_WRONG_LINES
// are warm, varied, never-scolding reaction pools generic enough to fit any
// module.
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
// Drawn at random on every question in the chapter, so no line here may
// assume there is something to factor or a remainder to take: four of the
// seven questions have neither, and one of them is the slide that has just
// said checking cases is not proving. The question-specific advice lives in
// each call site's own coachTip and bumpWrong, where it can know where it
// landed.
const CORRECT_LINES=[
  "Yes. The whole numbers decided that one, the arithmetic just wrote it down.",
  "Right. And the number never had a choice about it, which is the good part.",
  "That one. Notice how little actual calculating there was.",
  "Yes, and the reason is short enough to say out loud, which is the test for this chapter.",
  "Got it. The structure did the heavy lifting here and gets none of the credit.",
  "Correct. And the same move works on numbers far too big to look at, which still bothers me.",
  "Yes. That held because it had to, not because it happened to.",
  "There. Whole numbers crack like that more often than school lets on.",
  "Right. You argued about every number of that kind, not about the one in front of you.",
  "Yes. Two thousand years old and it has not needed a correction yet.",
  "Correct, and nothing in that would change if the numbers had forty digits.",
  "That one. Divisibility is the only thing going on in this chapter, wearing different coats.",
]
// The same, in Italian.
const CORRECT_LINES_IT=[
  markItalian("Sì. L'hanno deciso i numeri interi, l'aritmetica l'ha solo messo per iscritto."),
  markItalian("Giusto. E il numero non ha mai avuto scelta, che è la parte bella."),
  markItalian("Quella. Nota quanto poco calcolo vero c'è stato."),
  markItalian("Sì, e la ragione è abbastanza breve da dirla ad alta voce, che è la prova di questo capitolo."),
  markItalian("Preso. La struttura ha fatto il lavoro pesante qui e non si prende nessun merito."),
  markItalian("Corretto. E la stessa mossa funziona su numeri troppo grandi da guardare, cosa che mi turba ancora."),
  markItalian("Sì. Ha retto perché doveva, non perché è capitato."),
  markItalian("Ecco. I numeri interi si aprono così più spesso di quanto la scuola lasci intendere."),
  markItalian("Giusto. Hai ragionato su ogni numero di quel tipo, non su quello che avevi davanti."),
  markItalian("Sì. Ha duemila anni e non ha ancora avuto bisogno di una correzione."),
  markItalian("Corretto, e niente lì cambierebbe se i numeri avessero quaranta cifre."),
  markItalian("Quella. La divisibilità è l'unica cosa che succede in questo capitolo, con vestiti diversi."),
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
  "Not that. Say what the question is about before you say what the answer is. In this chapter the two are rarely the same sentence.",
  "Close, and close is where this one usually goes wrong. Work it rather than recognise it.",
  "Tempting, and tempting is not the same as true here. Whole numbers do not care what looks reasonable.",
  "No. Run it once on the smallest case the question allows and see whether it survives.",
  "Not it. The structure in there is deciding this, not the size of the number.",
  "No. Is this counting or dividing. They look alike on the page and behave nothing alike.",
  "Not that one. Walk the argument step by step and find the one that was taken on trust.",
  "No. Which divides which. Swap them round and the claim stops being true, which tells you the order was doing work.",
  "Close. Check it against an even number and against an odd one, because one of the two always breaks first.",
  "No. A statement about every whole number is never settled by the first few cases. That is the oldest trap in the subject.",
]
// The same, in Italian.
const MCQ_WRONG_LINES_IT=[
  markItalian("Non quella. Di' di che cosa parla la domanda prima di dire qual è la risposta. In questo capitolo le due cose raramente sono la stessa frase."),
  markItalian("Quasi, ed è proprio sul quasi che questa di solito va storta. Calcolala invece di riconoscerla."),
  markItalian("Allettante, e qui allettante non vuol dire vero. Ai numeri interi non importa che cosa sembra ragionevole."),
  markItalian("No. Provala una volta sul caso più piccolo che la domanda permette e guarda se sopravvive."),
  markItalian("Non è questa. A decidere è la struttura lì dentro, non la grandezza del numero."),
  markItalian("No. Qui si conta o si divide? Sulla pagina si somigliano e si comportano in modo del tutto diverso."),
  markItalian("Non quella. Ripercorri l'argomento passo per passo e trova quello preso sulla fiducia."),
  markItalian("No. Chi divide chi? Scambiali e l'affermazione smette di essere vera, il che ti dice che l'ordine stava lavorando."),
  markItalian("Quasi. Provala su un numero pari e su uno dispari, perché uno dei due si rompe sempre per primo."),
  markItalian("No. Un'affermazione su ogni numero intero non si decide mai con i primi casi. È la trappola più vecchia della materia."),
]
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

// What survives around a challenge is what pays for itself: the hand-over
// above the arena, because it is about the lesson just left; the read of the
// question under the ask, because it says how to look at this one; and the
// hint, because the reader asks for it. A line whose only content is that the
// options are options earns none of the reader's attention however well it is
// drawn.

// Per-slide narration that never blocks: Pi has one short line about the
// slide's topic and stays silent until the reader's own first interaction (a
// tap, a drag or a scroll). The content below is fully visible and
// interactive from the first frame whether or not Pi has spoken.
function SlideIntro({dark,beats}){
  const[open,setOpen]=useState(false)
  const anchorRef=useRef(null)
  // Every visited slide stays MOUNTED (hidden with display:none) so Previous
  // preserves the answers on it, while this intro arms a listener on
  // `window`, which does not care which slide is on screen. Clicking Next is
  // itself a pointerdown, so the slide being left would open ITS intro while
  // hidden and speak with priority, interrupting whatever else is talking;
  // two guides then advance against each other and the visible box dies mid
  // sentence. A slide hidden with display:none has no offsetParent; one
  // merely scrolled past still has one. That is the distinction this needs.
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

// ── the slide verdict ────────────────────────────────────────────────────────
// Every question on a slide reports how it went, first try or not, hint
// opened or not, and Pi reads that back at the foot of the slide, so a slide
// does not end the same way whether it was walked straight through or fought
// for twenty minutes.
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
// One counter per question instance. `mark` runs on every pick, and only the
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

function MCQInner({given, onHintOpen, q,options,correct,explanation,takeaway,hint,dark,onAnswer,topic=tr("Check the idea", "Controlla l'idea"),flavour,bridge,accent,coachTip,correctMsgRef:sharedCorrectRef,wrongMsgRef:sharedWrongRef,wrongNote,wrongNotes}){const pal=P(dark);const col=accent||pal.warm;const[sel,setSel]=useState(null);const[tried,setTried]=useState(()=>new Set());const[shuffled]=useState(()=>{const idx=options.map((_,i)=>i);for(let i=idx.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[idx[i],idx[j]]=[idx[j],idx[i]]};return idx});const newCorrect=shuffled.indexOf(correct);const ok=sel===newCorrect;
  // Coach Pi's reaction, computed once per pick and used both as the visible
  // feedback header AND the embedded Coach's spoken message, so what it says
  // (if speech succeeds) always matches what is already on screen (which
  // never depends on speech succeeding). Fires on every pick, right or wrong.
  const[reaction,setReaction]=useState("")
  // A slide mounting several questions can hand down ONE shared ref pair, so
  // two adjacent questions cannot land on the same reaction line by chance. A
  // ref born fresh inside each instance only ever stops ONE question from
  // repeating itself. A single-question slide passes nothing and keeps its
  // own private refs.
  const localCorrectRef=useRef(-1)
  const localWrongRef=useRef(-1)
  const correctMsgRef=sharedCorrectRef||localCorrectRef
  const wrongMsgRef=sharedWrongRef||localWrongRef
  // A call site can hand Pi a real `coachTip`: the rule that applies, the
  // trap, what to look at first. It is rendered, not spoken, inside the
  // question card below, so nothing is withheld from the reader while a first
  // line talks.
  //
  // The challenge is a self-contained arena rather than a flat card on the
  // same background as the lesson above it: its own bordered, tinted panel
  // with a soft glow in the slide's colour, so the reader can SEE where the
  // reading stops and the test starts without reading a word. The question
  // sits in its own card, and the options are a responsive grid rather than a
  // column, each letter with its own hue, dealing themselves in one at a
  // time. The `tried` lock-out keeps every option already ruled out marked
  // wrong.
  return<div className="kaus-challenge" style={{position:"relative",overflow:"hidden",borderRadius:20,marginTop:"1.2rem",
    border:`2px solid ${col}4d`,padding:"1.25rem clamp(0.8rem, 3.6vw, 1.35rem) 1.35rem",
    background:dark?`linear-gradient(150deg, ${col}16, rgba(0,0,0,0.18) 62%)`
      :`linear-gradient(150deg, ${col}0f, rgba(255,255,255,0.7) 62%)`,
    boxShadow:dark?`0 10px 34px ${col}22`:`0 10px 30px ${col}1a`}}>
    {/* The decorative wash used to hang 60px past the card's right edge.
        Clipped out of sight, it still extended the document's scroll area by
        three pixels at 320, which is a sideways scrollbar on a blurred circle
        nobody can see. It sits inside the card now. */}
    <div aria-hidden="true" style={{position:"absolute",top:-40,right:0,width:200,height:200,
      borderRadius:"50%",background:col,opacity:dark?0.14:0.09,filter:"blur(60px)",pointerEvents:"none"}}/>
    {/* The hand-over from the lesson, ABOVE the banner, because it is about
        what has just been read rather than about a question not yet
        reached. */}
    <div style={{position:"relative"}}>
      <ChallengeBanner col={col} label={topic} dark={dark} flavour={flavour}/>
    </div>
    {/* The question, in a card of its own, so it is never mistaken for one
        more paragraph of the lesson. Pi's read of the question lives in this
        same card, in a block of its own: it is part of the ask, and it
        appears with it rather than after a spoken line has finished. */}
    <div className="kaus-cardx" style={{position:"relative",borderRadius:16,padding:"0.95rem 1.1rem",
      border:`1.5px solid ${col}45`,background:dark?"rgba(0,0,0,0.22)":"rgba(255,255,255,0.72)",
      marginBottom:"1rem"}}>
      <AskBlock lead={(sel!==null)?null:(bridge)} node={q} given={given} col={col} dark={dark}/>
      {/* Pi's read of the question, rendered under the ask. Destructuring
          `coachTip` without rendering it leaves every one of these reads
          written and never seen. */}
      <CoachRead tip={coachTip} answered={sel!==null} dark={dark} col={col} id="nt-mcq"/>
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
        const isCorrectPick=sel===i&&ok
        // every already-tried option stays marked wrong (it’s locked out of
        // being re-clicked anyway), instead of silently reverting to neutral
        // the moment the user tries a different one.
        const isWrongPick=tried.has(i)
        // only the option you JUST got wrong shakes; the ones you ruled out
        // earlier stay put and keep their red mark.
        const justWrong=sel===i&&!ok
        const dimmed=ok&&!isCorrectPick   // Dim only once the question is solved. Fading the alternatives after a wrong pick makes them look disabled exactly when the reader should be trying another one.
        let bg=dark?"rgba(255,255,255,0.03)":"#fff",brd=`${hue}55`,txt=pal.ink,fw=600,sh="none"
        if(isCorrectPick){bg=dark?"rgba(45,90,78,0.24)":"rgba(45,90,78,0.1)";brd=pal.sage;txt=pal.sage;fw=800;sh="0 6px 20px rgba(45,90,78,0.28)"}
        if(isWrongPick){bg=dark?"rgba(163,45,45,0.22)":"rgba(163,45,45,0.11)";brd="#A32D2D";txt="#A32D2D";sh="0 6px 20px rgba(163,45,45,0.22)"}
        return<motion.button key={i}
          initial={{opacity:0,y:14,scale:0.97}}
          animate={justWrong
            ?{opacity:1,y:0,scale:1,x:[0,-7,7,-5,5,0]}
            :{opacity:dimmed?0.55:1,y:0,scale:1,x:0}}
          transition={justWrong
            ?{x:{duration:0.42}}
            :{delay:0.06+i*0.07,type:"spring",stiffness:290,damping:22}}
          whileHover={!ok&&!isWrongPick?{y:-3,scale:1.02,boxShadow:`0 10px 24px ${hue}3d`}:{}}
          whileTap={!ok&&!isWrongPick?{scale:0.975}:{}}
          onClick={()=>{
            if(ok||tried.has(i))return
            setSel(i)
            if(i===newCorrect){playSound("correct");setReaction(randomVariant(tr(CORRECT_LINES, CORRECT_LINES_IT),correctMsgRef));onAnswer(true)}
            else{playSound("wrong");setTried(prev=>new Set(prev).add(i));setReaction(randomVariant(tr(MCQ_WRONG_LINES, MCQ_WRONG_LINES_IT),wrongMsgRef));onAnswer(false)}
          }}
          style={{padding:"0.95rem clamp(0.62rem, 2.9vw, 1.05rem)",borderRadius:16,border:`2px solid ${brd}`,textAlign:"left",fontSize:"1.3rem",
            cursor:(ok||isWrongPick)?"default":"pointer",background:bg,color:TXT(txt, dark),fontWeight:fw,fontFamily:"inherit",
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
    {sel!==null&&<motion.div initial={{opacity:0,y:ok?-4:4}} animate={{opacity:1,y:0}}
      className="kaus-ansx kaus-cardx" style={{position:"relative",marginTop:"1rem",padding:"1.05rem 1.2rem",borderRadius:12,background:ok?"rgba(45,90,78,0.12)":"rgba(163,45,45,0.1)",
        border:`2px solid ${ok?"#2D5A4E":"#A32D2D"}`,
        boxShadow:ok?"0 6px 22px rgba(45,90,78,0.18)":"0 6px 22px rgba(163,45,45,0.15)"}}>
      <div style={{marginBottom:"0.7rem"}}>
        <Coach mood={ok?"correct":"wrong"} message={reaction||(ok?tr("That is it.", "È quella."):tr("No, not that one.", "No, non quella."))} size={36} showBubble={true} autoSpeak dark={dark}/>
        {/* `sel` is the position ON SCREEN after the deal, so it has to be mapped
          back through the order before it can index a source-ordered list. */}
      {!ok && <WrongNote dark={dark}>
        {(wrongNotes && sel!==null && wrongNotes[shuffled[sel]]) || wrongNote}
      </WrongNote>}
      </div>
      <ExplainPanel dark={dark} takeaway={takeaway}>{explanation}</ExplainPanel>
    </motion.div>}
  </div>
}

// -- S1: Unique factorisation, gcd and lcm from exponents
// Every interactive element states, in one short line each: what it lets you
// change, what to watch while you change it, and what it proves. A playground
// that cannot answer the third one is a toy. Three chips, the third carrying
// the weight.

// ── PartSwitch ────────────────────────────────────────────────────────────
// A slide that comes in two parts says so with one object, not with two
// small pills parked in a corner in a monospaced caption. The two titles
// are what the reader is choosing between, so they are set in the heading
// face at heading size and they lead; the numeral is there to say which
// comes first, never to stand in for the title. The part being read carries
// a tinted ground and a bar along its bottom edge, which is what a tab
// looks like when it is a tab rather than a button that happens to be on.
function PartSwitch({dark,accent,accentF,parts,at,onPick,innerRef}){
  const pal=P(dark)
  const rule=dark?"rgba(255,255,255,0.10)":"rgba(0,0,0,0.08)"
  return(
    <div ref={innerRef} style={{display:"flex",marginBottom:"1rem",
      borderRadius:16,overflow:"hidden",border:`2px solid ${accent}3a`,
      background:dark?"rgba(255,255,255,0.025)":"rgba(0,0,0,0.018)"}}>
      {parts.map((part,i)=>{
        const on=at===i
        return(
          <motion.button key={i} type="button"
            onClick={()=>{if(!on)onPick(i)}}
            whileHover={on?{}:{background:dark?"rgba(255,255,255,0.055)":"rgba(0,0,0,0.035)"}}
            whileTap={on?{}:{scale:0.985}}
            aria-current={on?"true":undefined}
            style={{flex:1,minWidth:0,position:"relative",textAlign:"left",
              display:"flex",flexDirection:"column",alignItems:"flex-start",
              justifyContent:"flex-start",
              padding:"0.85rem 0.85rem 1rem",border:"none",
              borderLeft:i?`1.5px solid ${rule}`:"none",
              cursor:on?"default":"pointer",
              background:on?(dark?`${accent}20`:`${accent}16`):"transparent",
              transition:"background 0.18s"}}>
            <span style={{display:"inline-flex",alignItems:"center",justifyContent:"center",
              width:22,height:22,borderRadius:"50%",marginBottom:"0.42rem",
              fontFamily:"'DM Mono',monospace",fontSize:"max(12.4px, 0.78rem)",fontWeight:800,
              background:on?accentF:"transparent",color:on?"#fff":pal.ink2,
              border:on?"none":`1.5px solid ${pal.bdr}`}}>{i+1}</span>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
              fontWeight:on?800:700,lineHeight:1.28,
              color:on?pal.ink:pal.ink2}}>{part.title}</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.03rem",fontWeight:500,
              lineHeight:1.42,color:pal.ink2,marginTop:"0.15rem"}}>{part.sub}</div>
            {on&&<span aria-hidden="true" style={{position:"absolute",left:0,right:0,
              bottom:0,height:4,background:accentF}}/>}
          </motion.button>
        )
      })}
    </div>
  )
}

function NT_S1({next,dark}){
  const[ftaStep,setFtaStep]=useState(0)
  const tally = useSlideTallies()
  const pal=P(dark)
  // The gcd/lcm readout in this box is live from mount, so a default pair
  // that the closing "Quick check" MCQ asks about would give that answer away
  // before the question appeared. This pair collides with no question on the
  // slide.
  const[a,setA]=useState(20)
  const[b,setB]=useState(15)
  const[aIn,setAIn]=useState("20")
  const[bIn,setBIn]=useState("15")
  const[phase,setPhase]=useState(0) // 0=playground, 1=sieve
  const[crossed,setCrossed]=useState(new Set([1]))
  const[processedPrimes,setProcessedPrimes]=useState([])
  const[currentP,setCurrentP]=useState(null)
  const[done,setDone]=useState(false)
  const[ans,setAns]=useState(null)
  const[peelRemaining,setPeelRemaining]=useState({60:60,48:48})
  const[peelFactors,setPeelFactors]=useState({60:{},48:{}})
  const[peelWrong,setPeelWrong]=useState(null)
  const[gcdPicks,setGcdPicks]=useState({})
  const[lcmPicks,setLcmPicks]=useState({})
  const ok=ans
  const tabRef=useRef(null)
  // The wrong-tap shake below schedules a setState, so it goes through
  // `later` and is cancelled when the slide is left mid-shake.
  const later=useTimers()
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",9000)},[])

  const N=50
  const SIEVE_PRIMES=[2,3,5,7]
  const remainingPrimes=SIEVE_PRIMES.filter(p=>!processedPrimes.includes(p))
  const finalPrimes=[2,3,5,7,11,13,17,19,23,29,31,37,41,43,47]

  // Factorize a number into prime factors with exponents
  function factorize(n){
    if(n<=1)return{}
    const f={}
    let num=n,d=2
    while(d*d<=num){
      while(num%d===0){f[d]=(f[d]||0)+1;num=Math.floor(num/d)}
      d++
    }
    if(num>1)f[num]=(f[num]||0)+1
    return f
  }

  const fA=factorize(a)
  const fB=factorize(b)
  const allFactors=[...new Set([...Object.keys(fA),...Object.keys(fB)].map(Number))].sort((x,y)=>x-y)

  // GCD from shared factors
  const gcdFactors={}
  allFactors.forEach(p=>{
    if(fA[p]&&fB[p]) gcdFactors[p]=Math.min(fA[p],fB[p])
  })
  const gcdVal=Object.entries(gcdFactors).reduce((acc,[p,e])=>acc*Math.pow(parseInt(p),e),1)

  // LCM from max factors
  const lcmFactors={}
  allFactors.forEach(p=>{
    lcmFactors[p]=Math.max(fA[p]||0,fB[p]||0)
  })
  const lcmVal=Object.entries(lcmFactors).reduce((acc,[p,e])=>acc*Math.pow(parseInt(p),e),1)

  function sieveNext(){
    const nextP=remainingPrimes[0]
    if(!nextP){setDone(true);return}
    setCrossed(prev=>{const next=new Set(prev);for(let m=nextP*2;m<=N;m+=nextP)next.add(m);return next})
    setCurrentP(nextP)
    setProcessedPrimes(prev=>[...prev,nextP])
    if(remainingPrimes.length===1)setDone(true)
  }

  function sieveReset(){
    setCrossed(new Set([1]));setCurrentP(null);setProcessedPrimes([]);setDone(false)
  }

  // Format factorisation as string
  function fmtF(f){
    if(Object.keys(f).length===0)return"1"
    return Object.entries(f).map(([p,e])=>e>1?`${p}${sup(e)}`:p).join(" × ")
  }

  // Colors for each prime
  const PRIME_COLS={2:"#e05828",3:"#4a8a6a",5:"#5870c8",7:"#a858c8",11:"#c89028",13:"#c83858"}

  // Prime-peeling game: 60 and 48, divided down by the player's own taps
  const peelDone60=peelRemaining[60]===1
  const peelDone48=peelRemaining[48]===1
  function peelTap(demoN,p){
    const rem=peelRemaining[demoN]
    if(rem===1)return
    if(rem%p===0){
      playSound("correct")
      setPeelFactors(prev=>({...prev,[demoN]:{...prev[demoN],[p]:(prev[demoN][p]||0)+1}}))
      setPeelRemaining(prev=>({...prev,[demoN]:rem/p}))
    }else{
      playSound("wrong")
      setPeelWrong({n:demoN,p})
      later(()=>setPeelWrong(null),400)
    }
  }
  const GCD_LCM_PRIMES=[2,3,5]
  // A wrong tap here marks in red and shakes, the same as the peel game one
  // block up. Playing a sound and doing nothing else makes the tap vanish on
  // a muted phone, which reads as a broken control rather than as a wrong
  // answer.
  const[pickWrong,setPickWrong]=useState(null)
  function pickGcd(p,exp,correct){
    if(gcdPicks[p]!==undefined)return
    if(exp===correct){
      // The whole row is ONE question: closed only once all three primes have
      // been chosen, and wrong on every tap out of place.
      const after={...gcdPicks,[p]:exp}
      if(GCD_LCM_PRIMES.every(pp=>(peelFactors[60][pp]||0)===(peelFactors[48][pp]||0)||after[pp]!==undefined)) tally.mark("gcd", true)
      playSound("correct");setGcdPicks(prev=>({...prev,[p]:exp}))
    }
    else{tally.mark("gcd", false);playSound("wrong");setPickWrong("g"+p);later(()=>setPickWrong(null),420)}
  }
  function pickLcm(p,exp,correct){
    if(lcmPicks[p]!==undefined)return
    if(exp===correct){
      const after={...lcmPicks,[p]:exp}
      if(GCD_LCM_PRIMES.every(pp=>(peelFactors[60][pp]||0)===(peelFactors[48][pp]||0)||after[pp]!==undefined)) tally.mark("lcm", true)
      playSound("correct");setLcmPicks(prev=>({...prev,[p]:exp}))
    }
    else{tally.mark("lcm", false);playSound("wrong");setPickWrong("l"+p);later(()=>setPickWrong(null),420)}
  }
  // A prime both numbers carry to the same power offers no choice (60 and
  // 48 both have 3¹), so its row states that instead of rendering two
  // identical buttons and scoring a pick that cannot be got wrong. It still
  // contributes its exponent to both products.
  const sameExp=p=>(peelFactors[60][p]||0)===(peelFactors[48][p]||0)
  const expLo=p=>Math.min(peelFactors[60][p]||0,peelFactors[48][p]||0)
  const expHi=p=>Math.max(peelFactors[60][p]||0,peelFactors[48][p]||0)
  const allGcdLcmPicked=GCD_LCM_PRIMES.every(p=>sameExp(p)||gcdPicks[p]!==undefined)
    &&GCD_LCM_PRIMES.every(p=>sameExp(p)||lcmPicks[p]!==undefined)
  const builtGcd=GCD_LCM_PRIMES.reduce((acc,p)=>acc*Math.pow(p,sameExp(p)?expLo(p):(gcdPicks[p]||0)),1)
  const builtLcm=GCD_LCM_PRIMES.reduce((acc,p)=>acc*Math.pow(p,sameExp(p)?expHi(p):(lcmPicks[p]||0)),1)

  // Every integer's unique prime factorisation, dramatized as the
  // "combination" that a vault dial reveals once it finishes turning.
  const VAULT_N=60
  const VAULT_SEQ=["2","×","2","×","3","×","5"]
  const DIAL_PRIMES=[2,3,5,7,11,13,17,19]
  const DEPOSITS=[
    // THE METAPHOR WAS DOING THE WORK OF A DEFINITION. “Refuse to break”
    // is the right way to meet a prime and is not a statement a reader can
    // test, and the chapter then says “every integer above 1” without ever
    // saying why 1 is kept out. One sentence settles both.
    {col:"#c04030",icon:"⚛️",bold:tr("Some integers refuse to break.", "Alcuni interi si rifiutano di rompersi."),
     text:tr("Hit them with anything and nothing comes off. Those are the primes: a prime has exactly two divisors, 1 and itself, which is why 7 is one and 1 is not, since 1 has only the one.", "Colpiscili con qualunque cosa e non si stacca niente. Sono i primi: un numero primo ha esattamente due divisori, 1 e se stesso, ed è per questo che 7 è primo e 1 no, perché 1 ne ha uno solo.")},
    // The credit for uniqueness is Gauss's, not Euclid's. Euclid has the
    // lemma that a prime dividing a product divides one of the factors, and
    // the existence half, that every integer breaks into primes at all;
    // the uniqueness half, which the card further down calls the part doing
    // all the work, was first stated and proved in the Disquisitiones in
    // 1801. Handing the whole theorem to Euclid gives away the one piece he
    // did not have.
    {col:pal.sage,icon:"🔗",bold:tr("Every other integer is built from them.", "Ogni altro intero è costruito con loro."),
     text:tr("And in exactly one way. That is a theorem, not an observation: Euclid got the lemma it turns on, and Gauss proved the uniqueness in 1801.", "E in un modo solo. È un teorema, non un'osservazione: Euclide trovò il lemma su cui gira, e Gauss dimostrò l'unicità nel 1801.")},
    {col:pal.warm,icon:"🔐",bold:tr("Which is why primes guard your money.", "Ed è per questo che i primi custodiscono i tuoi soldi."),
     text:tr("RSA, the thing between you and everyone else on the internet, leans on a theorem from the 1600s about primes.", "RSA, la cosa che sta tra te e tutti gli altri su internet, si appoggia a un teorema del Seicento sui numeri primi.")},
  ]

  // Pi watched this question in silence before. A miss now brings a real
  // hand on the first attempt, because a second blind guess teaches nothing.
  const pi = useCoachCompanion({ dark, wrongThreshold: 1 })

  return<>
    <CoachTakeover {...pi.takeoverProps}/>
    <SlideIntro dark={dark} beats={[{mood:"idle",eyebrow:"Coach Pi",text:tr("Every integer only opens one way. Find that one combination and the whole number is yours.", "Ogni intero si apre in un modo solo. Trova quella combinazione e il numero è tuo.")}]}/>
    {/* INTRO: a vault door, not a stack of cards */}
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} style={{textAlign:"center",marginBottom:"1.1rem"}}>
      <div className="kaus-eyebrow" style={{display:"flex",alignItems:"center",justifyContent:"center",gap:"0.55rem",marginBottom:"1.3rem"}}>
        <div style={{width:"20px",height:"3px",borderRadius:"2px",background:pal.viol,flexShrink:0}}/>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700,
          color:pal.violT,textTransform:"uppercase",letterSpacing:"0.1em"}}>{tr(<>
          Number Theory
        </>, <>Teoria dei numeri</>)}</div>
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",fontWeight:800,letterSpacing:"-0.015em",
        color:pal.ink,lineHeight:1.22}}>{tr(<>
        Every integer is hiding a combination.<br/>
        <span style={{color:pal.violT}}>Only one, and it never changes.</span></>, <>Ogni intero nasconde una combinazione.<br/><span style={{color:pal.violT}}>Una sola, e non cambia mai.</span></>)}
      </div>
    </motion.div>

    {/* THE VAULT DOOR: a combination dial ringed with primes instead of
        digits, cracking open into the number's factorisation. The core
        concept lives inside the dial itself, not a separate callout. */}
    <motion.div initial={{opacity:0,scale:0.94}} animate={{opacity:1,scale:1}} transition={{delay:0.15,type:"spring",stiffness:180}}
      style={{position:"relative",width:"100%",maxWidth:280,aspectRatio:"1/1",margin:"0 auto 0.9rem"}}>
      {/* outer rim, ringed with prime "tumbler" numbers */}
      <motion.div animate={{rotate:360}} transition={{duration:40,ease:"linear",repeat:Infinity}}
        style={{position:"absolute",inset:0,borderRadius:"50%",
          background:dark?"#241c14":"#2b2116",
          border:`4px solid ${pal.gold}`,boxShadow:`inset 0 0 0 5px ${dark?"#1a1410":"#1f180f"}, 0 10px 26px rgba(0,0,0,0.3)`}}>
        {DIAL_PRIMES.map((p,i)=>{
          const ang=(i/DIAL_PRIMES.length)*2*Math.PI-Math.PI/2
          const R=42
          const x=50+R*Math.cos(ang), y=50+R*Math.sin(ang)
          return <div key={p} style={{position:"absolute",left:`${x}%`,top:`${y}%`,transform:"translate(-50%,-50%)",
            /* goldT is the gold made safe on a PALE surface; this dial is
               #2b2116 and the numbers on it measured 2.9:1. pal.gold, the
               raw hue, is the right one on a dark face: 5.6:1. */
            fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,color:pal.gold}}>{p}</div>
        })}
      </motion.div>
      {/* pointer, fixed, marking the current combination digit */}
      <div style={{position:"absolute",top:-2,left:"50%",transform:"translateX(-50%)",
        width:0,height:0,borderLeft:"6px solid transparent",borderRight:"6px solid transparent",
        borderTop:`9px solid ${pal.viol}`,zIndex:3}}/>
      {/* the vault's inner face, with the cracked combination readout */}
      <div style={{position:"absolute",top:"50%",left:"50%",transform:"translate(-50%,-50%)",
        width:"64%",height:"64%",borderRadius:"50%",
        background:dark?"#14110d":"#fffdf8",border:`2px solid ${pal.viol}`,
        display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",
        boxShadow:"0 4px 18px rgba(0,0,0,0.3)",padding:"0.4rem",textAlign:"center"}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,color:pal.ink2,
          letterSpacing:"0.1em",marginBottom:"0.3rem"}}>COMBINATION FOR {VAULT_N}</div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",fontWeight:800,color:pal.violT}}>
          {VAULT_SEQ.map((d,i)=>(
            <motion.span key={i} initial={{opacity:0}} animate={{opacity:1}} transition={{delay:0.9+i*0.22}}>
              {d}
            </motion.span>
          ))}
        </div>
      </div>
    </motion.div>

    <motion.div initial={{opacity:0}} animate={{opacity:1}} transition={{delay:2.6}}
      style={{textAlign:"center",fontSize:"1.2rem",color:pal.ink2,marginBottom:"1.2rem",padding:"0 0.4rem",lineHeight:1.65}}>{tr(<>
      Try every combination you like: for {VAULT_N} there is exactly{" "}
      <strong style={{color:pal.violT}}>one that works</strong>. Not two. Never zero.
    </>, <>Prova tutte le combinazioni che vuoi: per {VAULT_N} ce n'è esattamente <strong style={{color:pal.violT}}>una che funziona</strong>. Non due. Mai zero.</>)}</motion.div>

    {/* THE DEPOSIT WALL: the real-world stakes and grounding, laid out as a
        wall of vault boxes instead of a row of icon cards. Only three are
        actually openable; the rest are atmosphere. */}
    <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(58px,1fr))",gap:"0.4rem",marginBottom:"1.1rem",maxWidth:420,marginLeft:"auto",marginRight:"auto"}}>
      {Array.from({length:8}).map((_,i)=>{
        const d=DEPOSITS[i]
        return <motion.div key={i} initial={{opacity:0,scale:0.7}} animate={{opacity:1,scale:1}}
          transition={{delay:2.8+i*0.06,type:"spring",stiffness:280}}
          style={{aspectRatio:"1/1",borderRadius:6,
            background:d?(dark?`${d.col}14`:`${d.col}0a`):(dark?"#1c1712":"#efe9dd"),
            border:d?`2px solid ${d.col}`:`1.5px solid ${pal.bdr}`,
            display:"flex",alignItems:"center",justifyContent:"center",fontSize:d?"1.15rem":"0.85rem",
            boxShadow:d?`0 0 10px ${d.col}30`:"none"}}>
          {d?d.icon:"🔒"}
        </motion.div>
      })}
    </div>
    <div style={{display:"flex",flexDirection:"column",gap:"0.5rem",marginBottom:"0.4rem"}}>
      {DEPOSITS.map((d,i)=>(
        <motion.div key={d.bold} initial={{opacity:0,x:-8}} animate={{opacity:1,x:0}} transition={{delay:3.3+i*0.1}}
          style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.65}}>
          <strong style={{color:TXT(d.col, dark)}}>{d.bold}</strong>{" "}{d.text}
        </motion.div>
      ))}
    </div>

    {/* TABS */}
    <PartSwitch dark={dark} innerRef={tabRef} accent={pal.warm} accentF={pal.warmF}
      at={phase} onPick={i=>{setPhase(i);setTimeout(()=>tabRef.current?.scrollIntoView({behavior:"instant",block:"start"}),50)}}
      parts={[{title:tr("Prime DNA", "Il DNA dei primi"),sub:tr("one factorisation, only one", "una fattorizzazione, una sola")},{title:tr("The Sieve", "Il crivello"),sub:tr("finding them all at once", "trovarli tutti in una volta")}]}/>

    {/* PHASE 0: Prime DNA playground */}
    {phase===0&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}>
      {/* A route, not a page. Each beat is one idea, the control under it
          says what the next one is, and nothing below the reader exists
          yet, so nothing below the reader can speak. */}
      <Path stack dark={dark} col={pal.warm} onDone={()=>setFtaStep(1)} beats={[
      {node:<>

      {/* Setup: one example, fixed */}
      {/* The definition stays here on its own and the stage directions for
          the peeling game become the pill, so one block is not doing both
          jobs. */}
      {/* The Fundamental Theorem of Arithmetic is the load-bearing idea of
          this slide and arguably of the module, so it is stated with what it
          BUYS you. The two consequences below are not decoration: unique
          factorisation is precisely why gcd and lcm can be read off exponents
          at all, and why "hard to factor" is a sentence that makes sense to
          say about RSA. */}
      <div className="kaus-cardx" style={{borderRadius:16,padding:"1.1rem 1.2rem",marginBottom:"0.85rem",
        border:`2px solid ${pal.warm}`,background:dark?`${pal.warm}12`:`${pal.warm}08`}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
          letterSpacing:"0.09em",textTransform:"uppercase",color:pal.warmT,marginBottom:"0.3rem"}}>{tr(<>
          The Fundamental Theorem of Arithmetic
        </>, <>Il teorema fondamentale dell'aritmetica</>)}</div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",fontWeight:800,
          color:pal.ink,lineHeight:1.3,marginBottom:"0.45rem"}}>{tr(<>
          Every integer above 1 has{" "}
          <span style={{color:pal.warmT}}>exactly one</span> prime factorisation.
        </>, <>Ogni intero maggiore di 1 ha <span style={{color:pal.warmT}}>esattamente una</span> fattorizzazione in primi.</>)}</div>
        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75,marginBottom:"0.85rem"}}>{tr(<>
          Not <i>at least one</i>, which would be easy. Exactly one, up to the order you
          write the factors in, and the uniqueness half is the part that does
          all the work.
        </>, <>Non <i>almeno una</i>, che sarebbe facile. Esattamente una, a meno dell'ordine in cui scrivi i fattori, e la metà sull'unicità è quella che fa tutto il lavoro.</>)}</div>
        {/* WHY 1 IS KEPT OUT, ARGUED RATHER THAN DECREED. The slide above
            defines a prime as having exactly two divisors and notes in a
            clause that 1 therefore is not one. That is correct and it reads
            as a definition written to get the answer somebody wanted, which
            is exactly what a sharp reader suspects. The real reason is one
            line long, it is sitting directly under the theorem this card
            states, and it turns an arbitrary-looking exclusion into the one
            thing holding the chapter up. */}
        <div style={{borderTop:`1.5px dashed ${pal.warm}55`,paddingTop:"0.7rem",
          fontSize:"1.3rem",color:pal.ink,lineHeight:1.75}}>
          {/* NINETEEN LINES IN ONE BLOCK. Three steps, three paragraphs: the
              claim, what goes wrong if you let 1 in, and the conclusion.
              "and so does everything in this chapter built on it" went,
              because "the theorem dies" has already said it. */}
          {tr(<><b style={{color:pal.warmT}}>And this is where 1 gets thrown out of the primes.</b>{" "}
          Being told it is excluded because it has only one divisor is true, and it sounds like
          a definition bent to suit somebody.
        </>, <><b style={{color:pal.warmT}}>Ed è qui che 1 viene buttato fuori dai primi.</b> Sentirsi dire che è escluso perché ha un solo divisore è vero, e suona come una definizione piegata per far comodo a qualcuno.</>)}</div>
        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75,marginTop:"0.6rem"}}>{tr(<>
          Let it in and watch what happens to the line above: 12 would be 2²·3, and also
          1·2²·3, and also 1·1·2²·3, for ever. <b style={{color:pal.warmT}}>Exactly one</b>{" "}
          becomes infinitely many, and the theorem dies.
        </>, <>Fallo entrare e guarda che cosa succede alla riga qui sopra: 12 sarebbe 2²·3, e anche 1·2²·3, e anche 1·1·2²·3, all'infinito. <b style={{color:pal.warmT}}>Esattamente una</b> diventa infinite, e il teorema muore.</>)}</div>
        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75,marginTop:"0.6rem"}}>{tr(<>
          One is kept out to protect the uniqueness, and that is the only reason.
        </>, <>1 è tenuto fuori per proteggere l'unicità, e questa è l'unica ragione.</>)}</div>
      </div>
      </>},
      {cue:tr("Peel 60 and 48 apart with your own hands", "Sbuccia 60 e 48 con le tue mani"), hold:!(peelDone60&&peelDone48),
       holdNote:tr("Take both numbers all the way down to 1, and the reason opens underneath.", "Porta entrambi i numeri fino a 1, e sotto si apre la ragione."), node:<>
      {/* Peel game: two numbers, side by side, divided down by the player's
          own taps */}
      <div style={{display:"flex",gap:"0.6rem",flexWrap:"wrap",marginBottom:"0.75rem"}}>
        {[60,48].map(demoN=>{
          const rem=peelRemaining[demoN]
          const facts=peelFactors[demoN]
          const isDone=rem===1
          const col=demoN===60?pal.warm:pal.sage
          const chips=Object.entries(facts).flatMap(([p,e])=>Array.from({length:e},()=>parseInt(p)))
          return(
            <div key={demoN} style={{flex:1,minWidth:230,borderRadius:12,overflow:"hidden",
              border:`2px solid ${col}${isDone?"70":"40"}`,
              boxShadow:isDone?(dark?`0 6px 22px ${col}28`:`0 4px 16px ${col}18`):"none",
              transition:"box-shadow 0.3s,border-color 0.3s"}}>
              <div style={{padding:"0.6rem 0.9rem",
                background:dark?`${col}16`:`${col}0b`,borderBottom:`1.5px solid ${col}28`,
                display:"flex",alignItems:"center",justifyContent:"space-between"}}>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"2rem",fontWeight:800,color:TXT(col, dark)}}>
                  {demoN}
                </div>
                {isDone
                  ?<span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,color:TXT(col, dark)}}>{tr(<>peeled ✓</>, <>sbucciato ✓</>)}</span>
                  :<span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",fontWeight:700,color:pal.ink2}}>{tr(<>left: {rem}</>, <>resta: {rem}</>)}</span>}
              </div>
              <div style={{padding:"0.75rem 0.9rem",background:dark?"#0a0806":"#fff"}}>
                <div style={{display:"flex",flexWrap:"wrap",alignItems:"center",gap:"0.25rem",minHeight:30,marginBottom:"0.6rem"}}>
                  {chips.length===0&&<span style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontStyle:"italic",color:pal.ink2}}>{tr(<>tap a prime and see if it comes off</>, <>tocca un primo e guarda se si stacca</>)}</span>}
                  {chips.map((p,i)=>(
                    <motion.div key={i} initial={{scale:0}} animate={{scale:1}}
                      transition={{type:"spring",stiffness:300,damping:18}}
                      style={{padding:"0.2rem 0.5rem",borderRadius:6,
                        background:PRIME_COLS[p]||col,color:"#fff",
                        fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:800}}>
                      {p}
                    </motion.div>
                  ))}
                  {isDone&&<span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",color:TXT(col, dark),fontWeight:700}}>
                    = {demoN}
                  </span>}
                </div>
                {!isDone&&<div style={{display:"flex",gap:"0.3rem",flexWrap:"wrap"}}>
                  {[2,3,5,7,11].map(p=>{
                    const wrong=peelWrong&&peelWrong.n===demoN&&peelWrong.p===p
                    return<motion.button key={p}
                      animate={wrong?{x:[0,-5,5,-5,0]}:{}}
                      whileHover={{scale:1.08,y:-1}} whileTap={{scale:0.92}}
                      onClick={()=>peelTap(demoN,p)}
                      style={{width:38,height:38,borderRadius:9,border:`1.5px solid ${wrong?"#c04030":col+"50"}`,
                        cursor:"pointer",background:wrong?"rgba(192,64,48,0.15)":(dark?"rgba(255,255,255,0.06)":"rgba(0,0,0,0.04)"),
                        fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,
                        color:TXT(wrong?"#c04030":pal.ink, dark)}}>
                      {p}
                    </motion.button>
                  })}
                </div>}
              </div>
            </div>
          )
        })}
      </div>

      </>},
      {cue:tr("Why that was the only way to peel them", "Perché quello era l'unico modo di sbucciarli"), node:<>
      <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
        style={{padding:"0.7rem 0.9rem",borderRadius:12,marginBottom:"0.75rem",
        background:dark?`${pal.sage}12`:`${pal.sage}08`,borderLeft:`3px solid ${pal.sage}`,
        fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.78}}>
        {tr(<><strong style={{color:pal.sageT}}>Fundamental Theorem of Arithmetic:</strong>{" "}
        60 = </>, <><strong style={{color:pal.sageT}}>Teorema fondamentale dell'aritmetica:</strong> 60 = </>)}{fmtF(peelFactors[60])}{tr(<> and 48 = </>, <> e 48 = </>)}{fmtF(peelFactors[48])}{tr(<>, and no other peeling order
        could have given you anything else. Uniqueness is not something you check by peeling, though.
        It rests on one fact: if a prime p divides a product ab, then it divides a or it divides b.
        Grant that and a second factorisation is impossible, because every prime on one side has to
        turn up on the other. The Bézout identity, later in this chapter, is what proves it.
      </>, <>, e nessun altro ordine di sbucciatura avrebbe potuto darti qualcos'altro. Però l'unicità non si controlla sbucciando. Poggia su un fatto solo: se un primo p divide un prodotto ab, allora divide a oppure divide b. Concesso questo, una seconda fattorizzazione è impossibile, perché ogni primo da una parte deve comparire anche dall'altra. È l'identità di Bézout, più avanti in questo capitolo, a dimostrarlo.</>)}</motion.div>

      </>},
      {cue:tr("Build gcd and lcm out of what you just peeled", "Costruisci MCD e mcm con quello che hai appena sbucciato"), hold:!allGcdLcmPicked,
       holdNote:tr("Pick a power on every row that offers one, and the reason opens underneath.", "Scegli una potenza su ogni riga che ne offre una, e sotto si apre la ragione."), node:<>
      {/* Build GCD and LCM, prime by prime, from what you just found */}
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}
        style={{borderRadius:12,overflow:"hidden",marginBottom:"0.85rem",border:`2px solid ${pal.viol}45`}}>
        <div style={{padding:"0.65rem 1rem",background:dark?`${pal.viol}15`:`${pal.viol}09`,
          borderBottom:`1.5px solid ${pal.viol}25`,fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",
          fontWeight:700,color:pal.violT,textTransform:"uppercase",letterSpacing:"0.07em"}}>{tr(<>
          Now build GCD and LCM, prime by prime
        </>, <>Ora costruisci MCD e mcm, primo per primo</>)}</div>
        <div style={{padding:"0.9rem 1rem",background:dark?"#0a0806":"#fff",display:"flex",flexDirection:"column",gap:"0.6rem"}}>
          {GCD_LCM_PRIMES.map(p=>{
            const expA=peelFactors[60][p]||0, expB=peelFactors[48][p]||0
            const lo=Math.min(expA,expB), hi=Math.max(expA,expB)
            const gPick=gcdPicks[p], lPick=lcmPicks[p]
            const col=PRIME_COLS[p]||pal.viol
            return(
              <div key={p} style={{borderRadius:12,overflow:"hidden",border:`1.5px solid ${col}35`}}>
                <div style={{padding:"0.4rem 0.8rem",background:dark?`${col}12`:`${col}08`,
                  fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:700,color:TXT(col, dark)}}>{tr(<>
                  prime {p}: 60 has {p}</>, <>primo {p}: 60 ha {p}</>)}{sup(expA)}{tr(<>, 48 has {p}</>, <>, 48 ha {p}</>)}{sup(expB)}
                </div>
                {expA===expB?<div style={{padding:"0.6rem 0.8rem",background:dark?"rgba(0,0,0,0.12)":"#fff",
                  fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.65}}>
                  {/* Two identical buttons is not a question. Both numbers
                      carry the same power of this prime, so min and max are
                      the same number and there is nothing to choose. */}{tr(<>
                  Both carry {p}</>, <>Entrambi hanno {p}</>)}{sup(expA)}{tr(<>, so the smaller power and the larger power are the
                  same one and there is nothing to pick. The interesting primes are the ones
                  where the two numbers disagree.
                </>, <>, quindi la potenza più piccola e quella più grande sono la stessa e non c'è niente da scegliere. I primi interessanti sono quelli su cui i due numeri non sono d'accordo.</>)}</div>:<div style={{padding:"0.6rem 0.8rem",background:dark?"rgba(0,0,0,0.12)":"#fff",
                  display:"flex",flexDirection:"column",gap:"0.5rem"}}>
                  {/* GCD row */}
                  <div style={{display:"flex",alignItems:"center",gap:"0.5rem",flexWrap:"wrap"}}>
                    {tr(<><span style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink2,minWidth:170}}>
                      GCD: tap the <em>smaller</em> power
                    </span></>, <><span style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink2,minWidth:170}}>MCD: tocca la potenza <em>più piccola</em></span></>)}
                    {[expA,expB].map((exp,i)=>{
                      const shakeG=pickWrong==="g"+p&&exp!==lo
                      return<motion.button key={i} whileHover={gPick===undefined?{scale:1.06}:{}} whileTap={{scale:0.93}}
                        animate={shakeG?{x:[0,-5,5,-5,0]}:{}}
                        onClick={()=>pickGcd(p,exp,lo)}
                        style={{padding:"0.3rem 0.7rem",borderRadius:6,
                          border:`1.5px solid ${shakeG?"#c04030":gPick===exp?pal.sage:col+"40"}`,
                          cursor:gPick===undefined?"pointer":"default",
                          background:shakeG?"rgba(192,64,48,0.15)":gPick===exp?(dark?`${pal.sage}25`:`${pal.sage}12`):(dark?"rgba(255,255,255,0.05)":"rgba(0,0,0,0.03)"),
                          fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:700,
                          color:TXT(shakeG?"#c04030":gPick===exp?pal.sageT:pal.ink, dark)}}>
                        {p}{sup(exp)}
                      </motion.button>
                    })}
                    {gPick!==undefined&&<span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,color:pal.sageT}}>{tr(<>✓ min = {lo}</>, <>✓ min = {lo}</>)}</span>}
                  </div>
                  {/* LCM row */}
                  <div style={{display:"flex",alignItems:"center",gap:"0.5rem",flexWrap:"wrap"}}>
                    {tr(<><span style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink2,minWidth:170}}>
                      LCM: tap the <em>larger</em> power
                    </span></>, <><span style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink2,minWidth:170}}>mcm: tocca la potenza <em>più grande</em></span></>)}
                    {[expA,expB].map((exp,i)=>{
                      const shakeL=pickWrong==="l"+p&&exp!==hi
                      return<motion.button key={i} whileHover={lPick===undefined?{scale:1.06}:{}} whileTap={{scale:0.93}}
                        animate={shakeL?{x:[0,-5,5,-5,0]}:{}}
                        onClick={()=>pickLcm(p,exp,hi)}
                        style={{padding:"0.3rem 0.7rem",borderRadius:6,
                          border:`1.5px solid ${shakeL?"#c04030":lPick===exp?pal.viol:col+"40"}`,
                          cursor:lPick===undefined?"pointer":"default",
                          background:shakeL?"rgba(192,64,48,0.15)":lPick===exp?(dark?`${pal.viol}25`:`${pal.viol}12`):(dark?"rgba(255,255,255,0.05)":"rgba(0,0,0,0.03)"),
                          fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:700,
                          color:TXT(shakeL?"#c04030":lPick===exp?pal.viol:pal.ink, dark)}}>
                        {p}{sup(exp)}
                      </motion.button>
                    })}
                    {lPick!==undefined&&<span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,color:pal.violT}}>{tr(<>✓ max = {hi}</>, <>✓ max = {hi}</>)}</span>}
                  </div>
                </div>}
              </div>
            )
          })}

          {allGcdLcmPicked&&<motion.div initial={{opacity:0,scale:0.94}} animate={{opacity:1,scale:1}}
            style={{display:"flex",gap:"0.6rem",flexWrap:"wrap",marginTop:"0.2rem"}}>
            <div style={{flex:1,minWidth:150,padding:"0.7rem 0.9rem",borderRadius:12,
              background:dark?`${pal.sage}18`:`${pal.sage}0c`,border:`2px solid ${pal.sage}50`}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700,color:pal.sageT,textTransform:"uppercase",letterSpacing:"0.06em"}}>{tr(<>gcd(60,48)</>, <>MCD(60,48)</>)}</div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"clamp(1.75rem,7.2vw,2.3rem)",fontWeight:800,color:pal.sageT}}>{builtGcd}</div>
            </div>
            <div style={{flex:1,minWidth:150,padding:"0.7rem 0.9rem",borderRadius:12,
              background:dark?`${pal.viol}18`:`${pal.viol}0c`,border:`2px solid ${pal.viol}50`}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700,color:pal.violT,textTransform:"uppercase",letterSpacing:"0.06em"}}>{tr(<>lcm(60,48)</>, <>mcm(60,48)</>)}</div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"clamp(1.75rem,7.2vw,2.3rem)",fontWeight:800,color:pal.violT}}>{builtLcm}</div>
            </div>
          </motion.div>}

          {allGcdLcmPicked&&<motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
            style={{padding:"0.75rem 0.95rem",borderRadius:12,marginTop:"0.2rem",
            background:dark?`${pal.warm}12`:`${pal.warm}08`,border:`2px solid ${pal.warm}40`,
            fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.78}}>
            {tr(<><strong style={{color:pal.warmT,fontFamily:"'DM Mono',monospace"}}>GCD × LCM = {builtGcd*builtLcm}</strong>{" "}
            and 60 × 48 = {60*48}, so they match. That identity holds for any two positive integers, and you just
            built both sides of it by hand: min exponent wins for GCD, max exponent wins for LCM.
          </>, <><strong style={{color:pal.warmT,fontFamily:"'DM Mono',monospace"}}>MCD × mcm = {builtGcd*builtLcm}</strong> e 60 × 48 = {60*48}, quindi coincidono. Questa identità vale per qualunque coppia di interi positivi, e tu ne hai appena costruito a mano entrambi i lati: per il MCD vince l'esponente minimo, per il mcm vince quello massimo.</>)}</motion.div>}
        </div>
      </motion.div>

      </>},
      {cue:tr("Why smaller for one and larger for the other", "Perché più piccola per uno e più grande per l'altro"), node:<>
      {/* The min-and-max rule that the closing question requires is taught
          here, always visible, and taught with its REASON rather than as two
          words to memorise: once you ask what a common divisor is allowed to
          contain, min and max stop being a convention and become the only
          possible answers. Left to the payoff line of the builder game, which
          renders only once that game is finished, and to the question's own
          explanation, it reaches nobody who did not complete the game. */}
      <div className="kaus-cardx" style={{borderRadius:16,padding:"1.1rem 1.2rem",marginBottom:"0.85rem",
        border:`2px solid ${pal.viol}`,background:dark?`${pal.viol}12`:`${pal.viol}08`}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:800,color:pal.ink,
          lineHeight:1.35,marginBottom:"0.55rem"}}>{tr(<>
          Nobody needs to memorise <span style={{color:pal.violT}}>min</span> and{" "}
          <span style={{color:pal.violT}}>max</span>.
        </>, <>Nessuno deve imparare a memoria <span style={{color:pal.violT}}>min</span> e <span style={{color:pal.violT}}>max</span>.</>)}</div>
        <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(240px, 100%), 1fr))",gap:"0.65rem",
          marginBottom:"0.85rem"}}>
          {[
            {col:pal.sage,tag:tr("GCD", "MCD"),f:tr("take the smaller exponent", "prendi l'esponente più piccolo"),
             body:<>{tr(<>A common divisor has to divide <i>both</i>, so it cannot use more copies of a prime than the stingier number has. If 12 only carries 3¹, no common divisor of 12 and anything gets 3².</>, <>Un divisore comune deve dividere <i>entrambi</i>, quindi non può usare più copie di un primo di quante ne abbia il numero più tirchio. Se 12 ha solo 3¹, nessun divisore comune di 12 e di qualcos'altro ottiene 3².</>)}</>},
            {col:pal.viol,tag:tr("LCM", "mcm"),f:tr("take the larger exponent", "prendi l'esponente più grande"),
             body:<>{tr(<>A common multiple has to be divisible by <i>both</i>, so it must carry at least as many copies as the greedier number needs. Anything less and one of them will not divide it.</>, <>Un multiplo comune deve essere divisibile per <i>entrambi</i>, quindi deve avere almeno tante copie quante ne servono al numero più ingordo. Con meno, uno dei due non lo dividerà.</>)}</>},
          ].map(({col,tag,f,body},i)=>(
            <div key={i} style={{borderRadius:12,padding:"0.8rem 0.9rem",background:pal.card,
              border:`1.5px solid ${col}`}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
                letterSpacing:"0.07em",textTransform:"uppercase",color:TXT(col, dark),marginBottom:"0.25rem"}}>{tag}</div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:800,
                color:TXT(col, dark),lineHeight:1.3,marginBottom:"0.3rem"}}>{f}</div>
              <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.6}}>{body}</div>
            </div>
          ))}
        </div>
      </div>
      </>},
      {cue:tr("One identity falls out of that for free", "Da qui esce gratis un'identità"), node:<>
      <div className="kaus-cardx" style={{borderRadius:16,padding:"1.1rem 1.2rem",marginBottom:"0.85rem",
        border:`2px solid ${pal.viol}`,background:dark?`${pal.viol}12`:`${pal.viol}08`}}>
        {/* The identity, made obvious instead of quoted. */}
        <div>
          <div style={{textAlign:"center",fontFamily:"'Fraunces',serif",fontSize:"2rem",
            fontWeight:800,color:pal.violT,lineHeight:1.25,marginBottom:"0.4rem"}}>{tr(<>
            gcd(a,b) × lcm(a,b) = a × b
          </>, <>MCD(a,b) × mcm(a,b) = a × b</>)}</div>
          <div style={{textAlign:"center",fontFamily:"'Fraunces',serif",fontSize:"1.12rem",
            color:pal.ink2,lineHeight:1.6,marginBottom:"0.5rem"}}>{tr(<>
            for positive a and b
          </>, <>per a e b positivi</>)}</div>
          <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.7}}>{tr(<>
            Not a fact to look up. For each prime, one side takes the min and the other takes the
            max, so between them they take{" "}
            <b style={{color:pal.violT,fontWeight:800}}>both exponents, exactly once</b>, which is
            what a × b already was. So one gcd hands you the lcm for free, and gcds are much
            cheaper to find.
          </>, <>Non è un fatto da andare a cercare. Per ogni primo, un lato prende il min e l'altro il max, quindi tra tutti e due prendono <b style={{color:pal.violT,fontWeight:800}}>entrambi gli esponenti, esattamente una volta</b>, che è proprio quello che era già a × b. Quindi un MCD ti regala il mcm, e i MCD sono molto più economici da trovare.</>)}</div>
        </div>
      </div>

      </>},
      {cue:tr("Try it on a pair of your own, and watch the identity hold", "Provala su una coppia tua, e guarda l'identità reggere"), node:<>
      {/* Try it yourself: live gcd/lcm on your own pair */}
      <div style={{borderRadius:12,overflow:"hidden",marginBottom:"0.85rem",
        border:`2px solid ${pal.sage}45`}}>
        <div style={{padding:"0.65rem 1rem",
          background:dark?`${pal.sage}15`:`${pal.sage}09`,
          borderBottom:`1.5px solid ${pal.sage}25`,
          fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700,
          color:pal.sageT,textTransform:"uppercase",letterSpacing:"0.07em"}}>{tr(<>
          Try it yourself: pick your own pair
        </>, <>Prova tu: scegli la tua coppia</>)}</div>
        <div className="kaus-cardx" style={{padding:"0.9rem 1.1rem",background:dark?"#0a0806":"#fff"}}>
          <div style={{display:"grid",gridTemplateColumns:"1fr auto 1fr",gap:"0.5rem",
            alignItems:"center",marginBottom:"0.75rem"}}>
            <input value={aIn} aria-label={tr("The first number of your pair", "Il primo numero della tua coppia")}
              onChange={e=>{const raw=e.target.value.replace(/\D/g,"").slice(0,4);setAIn(raw);const v=parseInt(raw);if(!isNaN(v)&&v>=1)setA(v)}}
              inputMode="numeric" maxLength={4}
              style={{padding:"0.7rem",borderRadius:12,border:`2px solid ${pal.sage}50`,
                background:dark?"#120a04":"#fff",color:pal.ink,
                fontFamily:"'DM Mono',monospace",fontSize:"1.5rem",fontWeight:700,
                outline:"none",textAlign:"center"}}/>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
              color:pal.ink2,textAlign:"center"}}>&amp;</div>
            <input value={bIn} aria-label={tr("The second number of your pair", "Il secondo numero della tua coppia")}
              onChange={e=>{const raw=e.target.value.replace(/\D/g,"").slice(0,4);setBIn(raw);const v=parseInt(raw);if(!isNaN(v)&&v>=1)setB(v)}}
              inputMode="numeric" maxLength={4}
              style={{padding:"0.7rem",borderRadius:12,border:`2px solid ${pal.sage}50`,
                background:dark?"#120a04":"#fff",color:pal.ink,
                fontFamily:"'DM Mono',monospace",fontSize:"1.5rem",fontWeight:700,
                outline:"none",textAlign:"center"}}/>
          </div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.4rem",fontWeight:700,color:pal.ink,lineHeight:1.8}}>
            <div>{a} = {fmtF(fA)}</div>
            <div>{b} = {fmtF(fB)}</div>
          </div>
          <div style={{display:"flex",gap:"0.6rem",marginTop:"0.7rem",flexWrap:"wrap"}}>
            <div style={{flex:1,minWidth:120,padding:"0.55rem 0.8rem",borderRadius:9,
              background:dark?`${pal.sage}15`:`${pal.sage}09`,border:`1.5px solid ${pal.sage}40`,
              fontFamily:"'DM Mono',monospace"}}>
              {/* Each readout label wears its own card's colour, sage for gcd
                  and violet for lcm, which is what the rest of the slide
                  uses. */}
              <div style={{fontSize:"1.03rem",fontWeight:800,color:pal.sageT,textTransform:"uppercase",letterSpacing:"0.07em"}}>{tr(<>gcd</>, <>MCD</>)}</div>
              <div style={{fontSize:"2rem",fontWeight:800,color:pal.sageT}}>{gcdVal}</div>
            </div>
            <div style={{flex:1,minWidth:120,padding:"0.55rem 0.8rem",borderRadius:9,
              background:dark?`${pal.viol}15`:`${pal.viol}09`,border:`1.5px solid ${pal.viol}40`,
              fontFamily:"'DM Mono',monospace"}}>
              <div style={{fontSize:"1.03rem",fontWeight:800,color:pal.violT,textTransform:"uppercase",letterSpacing:"0.07em"}}>{tr(<>lcm</>, <>mcm</>)}</div>
              <div style={{fontSize:"2rem",fontWeight:800,color:pal.violT}}>{lcmVal}</div>
            </div>
          </div>
          {/* gcd(a,b) × lcm(a,b) = a × b is pinned to the pair it describes
              and recomputes on every keystroke, so the two totals are seen
              agreeing rather than read about. The identity is earned two
              blocks up, and this is the one place on the slide where the
              reader chooses their own pair. */}
          <div style={{marginTop:"0.65rem",padding:"0.6rem 0.8rem",borderRadius:9,
            background:dark?`${pal.warm}12`:`${pal.warm}08`,border:`1.5px solid ${pal.warm}45`,
            display:"flex",flexWrap:"wrap",alignItems:"baseline",gap:"0.3rem 0.55rem",
            fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",fontWeight:700,color:pal.ink}}>
            <span style={{color:pal.sageT}}>{gcdVal}</span>
            <span style={{color:pal.ink2}}>×</span>
            <span style={{color:pal.violT}}>{lcmVal}</span>
            <span style={{color:pal.ink2}}>=</span>
            <motion.span key={gcdVal*lcmVal} initial={{scale:1.22}} animate={{scale:1}}
              transition={{type:"spring",stiffness:420,damping:18}}
              style={{display:"inline-block",fontSize:"1.5rem",fontWeight:800,color:pal.warmT}}>
              {gcdVal*lcmVal}
            </motion.span>
            <span style={{color:pal.ink2}}>=</span>
            <span>{a} × {b}</span>
          </div>
        </div>
      </div>

      <motion.button whileHover={{scale:1.03,y:-1}} whileTap={{scale:0.96}}
        onClick={()=>{setPhase(1);setTimeout(()=>tabRef.current?.scrollIntoView({behavior:"instant",block:"start"}),50)}}
        style={{width:"100%",padding:"0.7rem",borderRadius:12,border:"none",
          background:pal.warmF,color:"#fff",cursor:"pointer",
          fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700,
          boxShadow:`0 4px 16px ${pal.warm}50`,marginBottom:"0.85rem"}}>{tr(<>
        now see how to find all primes: the Sieve →
      </>, <>ora guarda come trovare tutti i primi: il crivello →</>)}</motion.button>
      </>},
    ]}/>
    </motion.div>}
    {/* PHASE 1: How to find primes */}
    {phase===1&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}>

      {/* The bound, then the bound used, then the bound turned into a
          machine. Three ideas, and the third only reads as inevitable if
          the first two are behind the reader rather than beside them. */}
      <Path stack dark={dark} col={pal.warm} beats={[
        {node:<>
      {/* Core insight */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
        lineHeight:1.85,marginBottom:"0.85rem"}}>{tr(<>
        Proving <span style={{fontFamily:"'DM Mono',monospace",fontWeight:700,color:pal.warmT}}>n</span> prime means ruling out every divisor except 1 and <span style={{fontFamily:"'DM Mono',monospace",fontWeight:700,color:pal.warmT}}>n</span>. Sounds like a lot of work.
        You never have to go anywhere near <span style={{fontFamily:"'DM Mono',monospace",fontWeight:700,color:pal.warmT}}>n</span> to do it.
      </>, <>Dimostrare che <span style={{fontFamily:"'DM Mono',monospace",fontWeight:700,color:pal.warmT}}>n</span> è primo vuol dire escludere ogni divisore tranne 1 e <span style={{fontFamily:"'DM Mono',monospace",fontWeight:700,color:pal.warmT}}>n</span>. Sembra un sacco di lavoro. Non devi mai avvicinarti a <span style={{fontFamily:"'DM Mono',monospace",fontWeight:700,color:pal.warmT}}>n</span> per farlo.</>)}</div>

      {/* The key theorem */}
      <div style={{borderRadius:12,overflow:"hidden",marginBottom:"0.8rem",
        border:`2px solid ${pal.warm}50`,
        boxShadow:dark?`0 6px 22px ${pal.warm}20`:`0 4px 15px ${pal.warm}12`}}>
        <div style={{padding:"0.8rem 1.1rem",
          background:dark?"linear-gradient(135deg,#1a0a02,#2e1508)":"linear-gradient(135deg,#fff4ea,#ffe4c8)",
          borderBottom:`1.5px solid ${pal.warm}30`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700,
            color:pal.warmT,textTransform:"uppercase",letterSpacing:"0.1em",marginBottom:"0.3rem"}}>{tr(<>
            Key insight
          </>, <>L'intuizione chiave</>)}</div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",fontWeight:800,
            color:pal.ink,lineHeight:1.35}}>{tr(<>
            If <span style={{fontFamily:"'DM Mono',monospace",fontWeight:700,color:pal.warmT}}>n</span> is composite, it must have a prime factor <span style={{fontFamily:"'DM Mono',monospace",fontWeight:700,color:pal.ink2}}>≤</span> <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontWeight:700,color:pal.warmT}}>√</span><span style={{fontFamily:"'DM Mono',monospace",fontWeight:700,color:pal.warmT}}>n</span>.
          </>, <>Se <span style={{fontFamily:"'DM Mono',monospace",fontWeight:700,color:pal.warmT}}>n</span> è composto, deve avere un fattore primo <span style={{fontFamily:"'DM Mono',monospace",fontWeight:700,color:pal.ink2}}>≤</span> <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontWeight:700,color:pal.warmT}}>√</span><span style={{fontFamily:"'DM Mono',monospace",fontWeight:700,color:pal.warmT}}>n</span>.</>)}</div>
        </div>
        <div className="kaus-cardx" style={{padding:"0.9rem 1.1rem",background:dark?"#0e0804":"#fffbf7"}}>
          {/* The proof of the √n bound carries three separate moves: the
              contradiction, the descent from a factor to a prime factor, and
              the conclusion drawn from the two. One beat per line on an
              accent rail, so the argument reads as an argument and the line
              it lands on is the one carrying the weight. */}
          <div style={{display:"flex",flexDirection:"column",gap:"0.5rem",
            paddingLeft:"0.9rem",borderLeft:`3px solid ${pal.warm}55`,marginBottom:"0.75rem"}}>
            <div style={{display:"flex",gap:"0.6rem",alignItems:"flex-start"}}>
              <span style={{width:9,height:9,borderRadius:"50%",flexShrink:0,marginTop:"0.5rem",border:`2px solid ${pal.warm}`,background:"transparent"}}/>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.72}}>{tr(<>
                Why? <span style={{fontFamily:"'DM Mono',monospace",fontWeight:700,color:pal.warmT}}>n</span> is composite, so it splits as <span style={{fontFamily:"'DM Mono',monospace",fontWeight:700,color:pal.warmT}}>n</span> = <span style={{fontFamily:"'DM Mono',monospace",fontWeight:700,color:pal.sageT}}>a</span> × <span style={{fontFamily:"'DM Mono',monospace",fontWeight:700,color:pal.violT}}>b</span> with both factors strictly between 1 and <span style={{fontFamily:"'DM Mono',monospace",fontWeight:700,color:pal.warmT}}>n</span>. If both <span style={{fontFamily:"'DM Mono',monospace",fontWeight:700,color:pal.sageT}}>a</span> {">"} √<span style={{fontFamily:"'DM Mono',monospace",fontWeight:700,color:pal.warmT}}>n</span> and <span style={{fontFamily:"'DM Mono',monospace",fontWeight:700,color:pal.violT}}>b</span> {">"} √<span style={{fontFamily:"'DM Mono',monospace",fontWeight:700,color:pal.warmT}}>n</span>, then <span style={{fontFamily:"'DM Mono',monospace",fontWeight:700,color:pal.sageT}}>a</span> × <span style={{fontFamily:"'DM Mono',monospace",fontWeight:700,color:pal.violT}}>b</span> {">"} <span style={{fontFamily:"'DM Mono',monospace",fontWeight:700,color:pal.warmT}}>n</span>, a contradiction.
              </>, <>Perché? <span style={{fontFamily:"'DM Mono',monospace",fontWeight:700,color:pal.warmT}}>n</span> è composto, quindi si spezza come <span style={{fontFamily:"'DM Mono',monospace",fontWeight:700,color:pal.warmT}}>n</span> = <span style={{fontFamily:"'DM Mono',monospace",fontWeight:700,color:pal.sageT}}>a</span> × <span style={{fontFamily:"'DM Mono',monospace",fontWeight:700,color:pal.violT}}>b</span> con entrambi i fattori strettamente compresi tra 1 e <span style={{fontFamily:"'DM Mono',monospace",fontWeight:700,color:pal.warmT}}>n</span>. Se sia <span style={{fontFamily:"'DM Mono',monospace",fontWeight:700,color:pal.sageT}}>a</span> {">"} √<span style={{fontFamily:"'DM Mono',monospace",fontWeight:700,color:pal.warmT}}>n</span> sia <span style={{fontFamily:"'DM Mono',monospace",fontWeight:700,color:pal.violT}}>b</span> {">"} √<span style={{fontFamily:"'DM Mono',monospace",fontWeight:700,color:pal.warmT}}>n</span>, allora <span style={{fontFamily:"'DM Mono',monospace",fontWeight:700,color:pal.sageT}}>a</span> × <span style={{fontFamily:"'DM Mono',monospace",fontWeight:700,color:pal.violT}}>b</span> {">"} <span style={{fontFamily:"'DM Mono',monospace",fontWeight:700,color:pal.warmT}}>n</span>, una contraddizione.</>)}</div>
            </div>
            <div style={{display:"flex",gap:"0.6rem",alignItems:"flex-start"}}>
              <span style={{width:9,height:9,borderRadius:"50%",flexShrink:0,marginTop:"0.5rem",border:`2px solid ${pal.warm}`,background:"transparent"}}/>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.72}}>{tr(<>
                So at least one factor must be <span style={{fontFamily:"'DM Mono',monospace",fontWeight:700,color:pal.ink2}}>≤</span> <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontWeight:700,color:pal.warmT}}>√</span><span style={{fontFamily:"'DM Mono',monospace",fontWeight:700,color:pal.warmT}}>n</span>. And if it’s composite, it has a prime factor of its own.
              </>, <>Quindi almeno un fattore deve essere <span style={{fontFamily:"'DM Mono',monospace",fontWeight:700,color:pal.ink2}}>≤</span> <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontWeight:700,color:pal.warmT}}>√</span><span style={{fontFamily:"'DM Mono',monospace",fontWeight:700,color:pal.warmT}}>n</span>. E se è composto, ha a sua volta un fattore primo.</>)}</div>
            </div>
            <div style={{display:"flex",gap:"0.6rem",alignItems:"flex-start"}}>
              <span style={{width:9,height:9,borderRadius:"50%",flexShrink:0,marginTop:"0.5rem",border:`2px solid ${pal.warm}`,background:`${pal.warm}`}}/>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,color:pal.ink,lineHeight:1.65}}>{tr(<>
                Therefore: <strong style={{color:pal.warmT}}>at least one prime factor is <span style={{fontFamily:"'DM Mono',monospace",fontWeight:700,color:pal.ink2}}>≤</span> <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontWeight:700,color:pal.warmT}}>√</span><span style={{fontFamily:"'DM Mono',monospace",fontWeight:700,color:pal.warmT}}>n</span></strong>.
              </>, <>Quindi: <strong style={{color:pal.warmT}}>almeno un fattore primo è <span style={{fontFamily:"'DM Mono',monospace",fontWeight:700,color:pal.ink2}}>≤</span> <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontWeight:700,color:pal.warmT}}>√</span><span style={{fontFamily:"'DM Mono',monospace",fontWeight:700,color:pal.warmT}}>n</span></strong>.</>)}</div>
            </div>
          </div>
          {/* Consequence */}
          <div style={{padding:"0.65rem 0.9rem",borderRadius:12,
            background:dark?`${pal.warm}12`:`${pal.warm}08`,
            borderLeft:`3px solid ${pal.warm}`,
            fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.78}}>{tr(<>
            To test if <span style={{fontFamily:"'DM Mono',monospace",fontWeight:700,color:pal.warmT}}>n</span> is prime: divide by every prime up to <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontWeight:700,color:pal.warmT}}>√</span><span style={{fontFamily:"'DM Mono',monospace",fontWeight:700,color:pal.warmT}}>n</span>.
            If none divide it evenly, <span style={{fontFamily:"'DM Mono',monospace",fontWeight:700,color:pal.warmT}}>n</span> is prime.
            That is it. That is the test.
          </>, <>Per verificare se <span style={{fontFamily:"'DM Mono',monospace",fontWeight:700,color:pal.warmT}}>n</span> è primo: dividi per ogni primo fino a <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontWeight:700,color:pal.warmT}}>√</span><span style={{fontFamily:"'DM Mono',monospace",fontWeight:700,color:pal.warmT}}>n</span>. Se nessuno lo divide esattamente, <span style={{fontFamily:"'DM Mono',monospace",fontWeight:700,color:pal.warmT}}>n</span> è primo. Tutto qui. Questa è la prova.</>)}</div>
        </div>
      </div>
        </>},
        {cue:tr("Watch it decide two numbers", "Guardalo decidere su due numeri"), node:<>
      {/* Worked examples */}
      <div style={{borderRadius:12,overflow:"hidden",marginBottom:"0.8rem",
        border:`2px solid ${pal.sage}45`}}>
        <div style={{padding:"0.7rem 1.1rem",
          background:dark?`${pal.sage}15`:`${pal.sage}09`,
          borderBottom:`1.5px solid ${pal.sage}25`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700,
            color:pal.sageT,textTransform:"uppercase",letterSpacing:"0.08em",marginBottom:"0.2rem"}}>{tr(<>
            See it in action
          </>, <>Guardalo in azione</>)}</div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:700,color:pal.ink}}>{tr(<>
            Testing three numbers
          </>, <>Verifica di tre numeri</>)}</div>
        </div>
        <div className="kaus-cardx" style={{padding:"0.9rem 1.1rem",background:dark?"#0a0806":"#fff",
          display:"flex",flexDirection:"column",gap:"0.65rem"}}>
          {[
            // The bound under each number is the FLOOR of the square root,
            // which is the bound the theorem states. Rounding up prints
            // "check primes ≤ 10" for 97 and for 91, and √97 is 9.8, so 10 is
            // not the bound the card above derives and a reader who trusted
            // the line would go looking for a check that is not there.
            {n:97,sq:"√97 ≈ 9.8",
             checks:["97 ÷ 2 = 48.5 ✗","97 ÷ 3 = 32.3 ✗","97 ÷ 5 = 19.4 ✗","97 ÷ 7 = 13.9 ✗"],
             prime:true,
             note:tr("None divide evenly. No need to check beyond 7. 97 is prime.", "Nessuno divide esattamente. Non serve controllare oltre 7. 97 è primo.")},
            {n:91,sq:"√91 ≈ 9.5",
             checks:["91 ÷ 2 = 45.5 ✗","91 ÷ 3 = 30.3 ✗","91 ÷ 5 = 18.2 ✗","91 ÷ 7 = 13 ✓"],
             prime:false,
             note:tr("7 divides 91 exactly: 91 = 7 × 13. Composite, and found in just 4 checks.", "7 divide 91 esattamente: 91 = 7 × 13. Composto, e trovato in appena 4 controlli.")},
            // The heading says three, so there are three. This is the case
            // the first two do not show: one that falls on the second check
            // and would never have been suspected from its last digit.
            {n:51,sq:"√51 ≈ 7.1",
             checks:["51 ÷ 2 = 25.5 ✗","51 ÷ 3 = 17 ✓"],
             prime:false,
             note:tr("3 divides 51 exactly: 51 = 3 × 17. The one that looks prime and is not.", "3 divide 51 esattamente: 51 = 3 × 17. Quello che sembra primo e non lo è.")},
          ].map(({n,sq,checks,prime,note})=>(
            <div key={n} style={{borderRadius:12,overflow:"hidden",
              border:`1.5px solid ${prime?pal.sage:"#c04030"}45`}}>
              <div style={{padding:"0.55rem 0.9rem",
                background:prime?(dark?`${pal.sage}12`:`${pal.sage}08`):(dark?"rgba(192,64,48,0.1)":"rgba(192,64,48,0.11)"),
                borderBottom:`1px solid ${prime?pal.sage:"#c04030"}25`,
                display:"flex",justifyContent:"space-between",alignItems:"center"}}>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.7rem",
                  fontWeight:800,color:TXT(prime?pal.sageT:"#c04030", dark)}}>{n}</div>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",
                  color:pal.ink2}}>{tr(<>{sq} → check primes ≤ </>, <>{sq} → controlla i primi ≤ </>)}{Math.floor(Math.sqrt(n))}</div>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:800,
                  color:TXT(prime?pal.sageT:"#c04030", dark)}}>
                  {prime?"PRIME":"COMPOSITE"}
                </div>
              </div>
              <div style={{padding:"0.65rem 0.9rem",background:dark?"rgba(0,0,0,0.15)":"#fff"}}>
                <div style={{display:"flex",flexWrap:"wrap",gap:"0.35rem",marginBottom:"0.45rem"}}>
                  {checks.map((ch,i)=>{
                    const isHit=ch.includes("✓")
                    return<div key={i} style={{padding:"0.28rem 0.6rem",borderRadius:6,
                      background:isHit?(dark?"rgba(192,64,48,0.15)":"rgba(192,64,48,0.11)")
                        :(dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.03)"),
                      border:`1px solid ${isHit?"#c04030":"#00000020"}`,
                      fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
                      color:TXT(isHit?"#c04030":pal.ink2, dark),fontWeight:isHit?700:500}}>
                      {ch}
                    </div>
                  })}
                </div>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
                  color:pal.ink,lineHeight:1.7,fontStyle:"italic"}}>{note}</div>
              </div>
            </div>
          ))}
        </div>
      </div>
        </>},
        {cue:tr("Turn the same bound into a machine", "Trasforma lo stesso limite in una macchina"), node:<>
      {/* The Sieve as a corollary */}
      <div style={{padding:"0.85rem 1rem",borderRadius:12,marginBottom:"0.85rem",
        background:dark?"rgba(255,255,255,0.03)":"rgba(0,0,0,0.02)",
        border:`1px solid ${pal.bdr}`}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700,
          color:pal.ink2,textTransform:"uppercase",letterSpacing:"0.07em",marginBottom:"0.45rem"}}>{tr(<>
          The Sieve of Eratosthenes, 240 BC
        </>, <>Il crivello di Eratostene, 240 a.C.</>)}</div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.82}}>{tr(<>
          To find all primes up to <span style={{fontFamily:"'DM Mono',monospace",fontWeight:700,color:pal.warmT}}>N</span>: start from 2, cross out all its multiples.
          Move to the next uncrossed number, which is prime, cross out its multiples, and repeat.
          Stop when you reach <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontWeight:700,color:pal.warmT}}>√</span><span style={{fontFamily:"'DM Mono',monospace",fontWeight:700,color:pal.warmT}}>N</span>.
          <strong style={{color:pal.warmT}}>{" "}Why stop at √<span style={{fontFamily:"'DM Mono',monospace"}}>N</span>?</strong>{" "}
          Any composite ≤ N has a prime factor <span style={{fontFamily:"'DM Mono',monospace",fontWeight:700,color:pal.ink2}}>≤</span> <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontWeight:700,color:pal.warmT}}>√</span><span style={{fontFamily:"'DM Mono',monospace",fontWeight:700,color:pal.warmT}}>N</span>, so it has already been crossed out.
          What is left standing is exactly the primes up to <span style={{fontFamily:"'DM Mono',monospace",fontWeight:700,color:pal.warmT}}>N</span>.
          Somebody worked this out 2,300 years ago and it is still the first thing anyone writes.
        </>, <>Per trovare tutti i primi fino a <span style={{fontFamily:"'DM Mono',monospace",fontWeight:700,color:pal.warmT}}>N</span>: parti da 2, cancella tutti i suoi multipli. Passa al prossimo numero non cancellato, che è primo, cancella i suoi multipli, e ripeti. Fermati quando arrivi a <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontWeight:700,color:pal.warmT}}>√</span><span style={{fontFamily:"'DM Mono',monospace",fontWeight:700,color:pal.warmT}}>N</span>.<strong style={{color:pal.warmT}}> Perché fermarsi a √<span style={{fontFamily:"'DM Mono',monospace"}}>N</span>?</strong> Ogni composto ≤ N ha un fattore primo <span style={{fontFamily:"'DM Mono',monospace",fontWeight:700,color:pal.ink2}}>≤</span> <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontWeight:700,color:pal.warmT}}>√</span><span style={{fontFamily:"'DM Mono',monospace",fontWeight:700,color:pal.warmT}}>N</span>, quindi è già stato cancellato. Quello che resta in piedi sono esattamente i primi fino a <span style={{fontFamily:"'DM Mono',monospace",fontWeight:700,color:pal.warmT}}>N</span>. Qualcuno l'ha capito 2300 anni fa ed è ancora la prima cosa che chiunque scrive.</>)}</div>
      </div>

      {/* Try it yourself: interactive sieve grid */}
      <div style={{borderRadius:12,overflow:"hidden",marginBottom:"0.85rem",
        border:`2px solid ${pal.warm}45`}}>
        <div style={{padding:"0.7rem 1.1rem",
          background:dark?`${pal.warm}15`:`${pal.warm}09`,
          borderBottom:`1.5px solid ${pal.warm}25`,
          display:"flex",justifyContent:"space-between",alignItems:"center",
          flexWrap:"wrap",gap:"0.5rem"}}>
          <div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700,
              color:pal.warmT,textTransform:"uppercase",letterSpacing:"0.08em",marginBottom:"0.2rem"}}>{tr(<>
              Try it yourself
            </>, <>Prova tu</>)}</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:700,color:pal.ink}}>{tr(<>
              Sieve the numbers 1 to {N}</>, <>Setaccia i numeri da 1 a {N}</>)}
            </div>
          </div>
          <div style={{display:"flex",gap:"0.5rem"}}>
            <motion.button whileHover={!done?{scale:1.05}:{}} whileTap={!done?{scale:0.95}:{}}
              onClick={sieveNext} disabled={done}
              style={{padding:"0.5rem 1rem",borderRadius:9,border:"none",
                cursor:done?"default":"pointer",opacity:done?0.5:1,
                background:pal.warmF,color:"#fff",
                fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700}}>
              {done?"done":tr(`cross multiples of ${remainingPrimes[0]} →`, `cancella i multipli di ${remainingPrimes[0]} →`)}
            </motion.button>
            <motion.button whileHover={{scale:1.05}} whileTap={{scale:0.95}}
              onClick={sieveReset}
              style={{padding:"0.5rem 1rem",borderRadius:9,
                border:`1.5px solid ${pal.bdr}`,cursor:"pointer",
                background:"transparent",color:pal.ink2,
                fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700}}>{tr(<>
              reset
            </>, <>ricomincia</>)}</motion.button>
          </div>
        </div>
        <div className="kaus-cardx" style={{padding:"0.9rem 1.1rem",background:dark?"#0a0806":"#fff"}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:600,color:pal.ink2,marginBottom:"0.7rem"}}>
            {done
              ?tr(`Done: ${finalPrimes.length} ${finalPrimes.length===1?"prime":"primes"} found up to ${N}.`, `Fatto: ${finalPrimes.length} ${finalPrimes.length===1?"primo trovato":"primi trovati"} fino a ${N}.`)
              :currentP
                ?tr(`Just crossed out multiples of ${currentP}. Next: multiples of ${remainingPrimes[0]}.`, `Appena cancellati i multipli di ${currentP}. Prossimi: i multipli di ${remainingPrimes[0]}.`)
                :tr("Cross out multiples of 2, the first prime.", "Cancella i multipli di 2, il primo numero primo.")}
          </div>
          <div style={{display:"grid",gridTemplateColumns:"repeat(10, 1fr)",gap:"0.3rem"}}>
            {Array.from({length:N},(_,i)=>i+1).map(nn=>{
              const isCrossed=crossed.has(nn)
              const isCurrent=nn===currentP
              const isFoundPrime=!isCrossed&&nn>1&&(processedPrimes.includes(nn)||(done&&finalPrimes.includes(nn)))
              const col=PRIME_COLS[nn]||pal.sage
              return<div key={nn} style={{
                aspectRatio:"1",borderRadius:6,display:"flex",alignItems:"center",justifyContent:"center",
                fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700,
                textDecoration:isCrossed?"line-through":"none",
                background:isCurrent?pal.warmF:isFoundPrime?col:isCrossed?(dark?"rgba(255,255,255,0.03)":"rgba(0,0,0,0.04)"):(dark?"rgba(255,255,255,0.06)":"#fff"),
                color:TXT(isCurrent||isFoundPrime?"#fff":isCrossed?pal.bdr:pal.ink, dark),
                border:`1px solid ${isCurrent?pal.warm:isFoundPrime?col:pal.bdr}`}}>
                {nn}
              </div>
            })}
          </div>
        </div>
      </div>
        </>},
      ]}/>
    </motion.div>}

    {/* The two factorisations and the question each carry their own weight
        rather than sitting as one flat line at a uniform size. */}
    {/* Flavour `trap` because the 36 in the options is not a random wrong
        number, it is the lcm of the same pair, which is what the rule one
        line away from the right one gives. The bridge hands over from the
        min/max panel directly above. */}
    {/* Every option names a RULE and nothing else, and the three wrong rules
        are ones this slide itself put on screen: max instead of min gives the
        lcm, a×b is the identity, and "the smallest shared prime" is what
        common divisor sounds like before you think about it. An option
        carrying its own full derivation while the distractors carry a phrase
        each makes the longest line the right one and leaves nothing to
        decide. */}
    {/* A CARD OF DIRECTIONS IS NOT A FIX FOR A VANISHED PANEL. This used
        to read "the question for this slide is the last stop on the route,
        back on the Prime DNA tab", which is wayfinding written around a
        tab strip that unmounts whatever you leave. The question still
        waits for the rule it needs, and says what it is waiting for
        instead of sending the reader somewhere. */}
    {ftaStep<1&&<div style={{padding:"0.8rem 1rem",borderRadius:12,marginBottom:"0.85rem",
      border:`1.5px solid ${pal.sage}55`,background:dark?`${pal.sage}0d`:`${pal.sage}07`,
      fontSize:"1.2rem",color:pal.ink,lineHeight:1.7}}>
      {tr(<><b style={{color:pal.sageT}}>gcd and lcm</b> look like two unrelated questions about the
      same pair of numbers. They are one question, and the route above ends on why.
    </>, <><b style={{color:pal.sageT}}>MCD e mcm</b> sembrano due domande scollegate sulla stessa coppia di numeri. Sono una domanda sola, e il percorso qui sopra finisce proprio sul perché.</>)}</div>}
    {ftaStep>=1&&<MCQ dark={dark} topic={tr("Three of the four", "Tre dei quattro")} flavour="prove"
      coachTip={tr("You are not being asked to find the two numbers, and you could not: more than one pair fits what you are told.", "Non ti si chiede di trovare i due numeri, e non potresti: più di una coppia va bene con quello che ti viene detto.")}
      q={<>
        <div style={{display:"flex",flexWrap:"wrap",gap:"0.5rem",justifyContent:"center",
          marginBottom:"0.6rem"}}>
          {[{n:"gcd = 6",c:pal.warm},{n:"a × b = 216",c:pal.sage}].map(({n,c})=>(
            <span key={n} style={{display:"inline-flex",alignItems:"baseline",gap:"0.5rem",
              padding:"0.4rem 0.9rem",borderRadius:12,background:pal.card,
              border:`1.5px solid ${c}`}}>
              <b style={{fontFamily:"'DM Mono',monospace",fontSize:"1.7rem",color:TXT(c, dark),fontWeight:800}}>{n}</b>
            </span>
          ))}
        </div>
        <div style={{fontSize:"1.3rem",fontWeight:700,color:pal.ink,lineHeight:1.5,textAlign:"center"}}>{tr(<>
          Two numbers you are never shown. What is their <b style={{color:pal.violT}}>lcm</b>?
        </>, <>Due numeri che non vedrai mai. Qual è il loro <b style={{color:pal.violT}}>mcm</b>?</>)}</div>
      </>}
      options={[
        tr("36, from 216 ÷ 6", "36, da 216 ÷ 6"),
        tr("1296, from 216 × 6", "1296, da 216 × 6"),
        tr("210, from 216 − 6", "210, da 216 − 6"),
        tr("Not enough: you would have to know the two numbers", "Non basta: dovresti conoscere i due numeri"),
      ]}
      wrongNotes={[
        null,
        tr("That multiplies where the identity divides. gcd × lcm = a × b, so the lcm is the product taken down by the gcd, never taken up by it.", "Quella moltiplica dove l'identità divide. MCD × mcm = a × b, quindi il mcm è il prodotto ridotto dal MCD, mai aumentato."),
        tr("Subtraction has no part in this. The relation is a product, because between them the gcd and the lcm spend every prime exponent exactly once.", "La sottrazione qui non c'entra. La relazione è un prodotto, perché tra tutti e due il MCD e il mcm spendono ogni esponente primo esattamente una volta."),
        tr("The two numbers themselves never enter. gcd × lcm = a × b, so a product and a gcd between them already pin the lcm down.", "I due numeri non entrano mai in gioco. MCD × mcm = a × b, quindi un prodotto e un MCD insieme fissano già il mcm."),
      ]}
      correct={0}
      explanation={<>
        <ExSteps dark={dark} accent={pal.warm} steps={[
          <>{tr(<>For each prime, the gcd takes the smaller exponent and the lcm takes the larger one. Between them they use every exponent in a and in b <strong>exactly once</strong>.</>, <>Per ogni primo, il MCD prende l'esponente più piccolo e il mcm quello più grande. Tra tutti e due usano ogni esponente di a e di b <strong>esattamente una volta</strong>.</>)}</>,
          <>{tr(<>So gcd × lcm = a × b, always. Here 6 × lcm = 216, which gives lcm = <strong>36</strong>.</>, <>Quindi MCD × mcm = a × b, sempre. Qui 6 × mcm = 216, il che dà mcm = <strong>36</strong>.</>)}</>,
          <>{tr(<>The two numbers never came into it, and could not have: 12 and 18 fit, and so do 6 and 36. Both pairs have gcd 6, product 216 and lcm 36.</>, <>I due numeri non sono mai entrati in gioco, e non avrebbero potuto: 12 e 18 vanno bene, e anche 6 e 36. Entrambe le coppie hanno MCD 6, prodotto 216 e mcm 36.</>)}</>,
        ]}/>
        <ExNote dark={dark} accent={pal.warm} label={tr("Which is what an identity buys you", "Ed è questo che ti compra un'identità")}>{tr(<>
          Four quantities tied by one equation means any three of them hand you the fourth. That is
          the difference between a rule you apply and a rule you can turn round.
        </>, <>Quattro grandezze legate da un'equazione vuol dire che tre qualsiasi ti danno la quarta. È la differenza tra una regola che applichi e una regola che sai rigirare.</>)}</ExNote>
      </>}
      takeaway={<>{tr(<>min and max between them spend every exponent exactly once, so gcd × lcm = a × b. Any three of those four numbers give the fourth, and the two numbers themselves are often the three you do not need.</>, <>Il min e il max insieme spendono ogni esponente esattamente una volta, quindi MCD × mcm = a × b. Tre qualsiasi di quei quattro numeri danno il quarto, e spesso i due numeri stessi sono proprio i tre che non ti servono.</>)}</>}
      hint={tr("Do not hunt for the two numbers. Ask instead what the smaller exponent and the larger exponent, taken together for every prime, add up to.", "Non andare a caccia dei due numeri. Chiediti invece a che cosa sommano, presi insieme per ogni primo, l'esponente più piccolo e quello più grande.")}
      onAnswer={v=>{if(v){pi.clearWrong();setAns(true)}else{pi.bumpWrong(tr("Stop looking for a and b. Four quantities are tied by one identity here, three of them are printed in front of you, and the fourth follows by one division.", "Smetti di cercare a e b. Qui quattro grandezze sono legate da un'identità, tre sono stampate davanti a te, e la quarta segue con una divisione."))}}}
    />}

    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div className="kaus-cardx" style={{padding:"1rem 1.1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.11)",
        border:`1.5px solid ${pal.sage}`}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:800,
          color:pal.ink,lineHeight:1.4,marginBottom:"0.35rem"}}>{tr(<>
          A number is a list of exponents, and the trick ends there.
        </>, <>Un numero è una lista di esponenti, e il trucco finisce lì.</>)}</div>
        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75}}>{tr(<>
          Divisibility becomes <b style={{color:pal.sageT,fontWeight:800}}>every exponent is
          smaller</b>, gcd becomes min, lcm becomes max, multiplication becomes addition. The hard
          questions in this module are the easy ones asked in the wrong coordinates.
        </>, <>La divisibilità diventa <b style={{color:pal.sageT,fontWeight:800}}>ogni esponente è più piccolo</b>, il MCD diventa min, il mcm diventa max, la moltiplicazione diventa addizione. Le domande difficili di questo modulo sono quelle facili fatte nelle coordinate sbagliate.</>)}</div>
      </div>
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label={tr("FTA: exactly one factorisation · a number is its exponent list · gcd=min, lcm=max, and why · gcd×lcm=a×b", "TFA: esattamente una fattorizzazione · un numero è la sua lista di esponenti · MCD=min, mcm=max, e perché · MCD×mcm=a×b")}/>
      <Next dark={dark} onClick={next} label={tr("Why the digit trick works →", "Perché funziona il trucco delle cifre →")}/>
    </motion.div>}
  </>
}

function NT_S2({next,dark}){
  const pal=P(dark)
  const[num,setNum]=useState(126)
  const[inputVal,setInputVal]=useState("126")
  const[revealed,setRevealed]=useState(false)
  const[ans,setAns]=useState(null)
  const[modM,setModM]=useState(5)
  const[modSteps,setModSteps]=useState(0)
  const[callGuess,setCallGuess]=useState(null) // the spot committed to first
  const ok=ans
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",9000)},[])

  const n=num
  const digits=String(n).split('').map(Number)
  const digitSum=digits.reduce((a,b)=>a+b,0)
  const altDigitSum=digits.reduce((acc,d,i)=>acc+(i%2===0?d:-d),0)

  function isPrime(x){
    if(x<2)return false
    if(x===2)return true
    if(x%2===0)return false
    for(let i=3;i*i<=x;i+=2)if(x%i===0)return false
    return true
  }
  const prime=isPrime(n)
  const unit=n<2   // 0 and 1: neither prime nor composite, see the badge

  function factorize(x){
    if(x<=1)return{}
    const f={};let d=2
    while(d*d<=x){while(x%d===0){f[d]=(f[d]||0)+1;x=Math.floor(x/d)}d++}
    if(x>1)f[x]=(f[x]||0)+1
    return f
  }
  const grouped=factorize(n)
  const factorStr=Object.entries(grouped).map(([p,e])=>e>1?`${p}${sup(e)}`:p).join(' × ')

  const rules=[
    {d:2,  pass:n%2===0,
     why:tr(`Last digit is ${digits[digits.length-1]}, ${digits[digits.length-1]%2===0?"even":"odd"}`, `L'ultima cifra è ${digits[digits.length-1]}, ${digits[digits.length-1]%2===0?"pari":"dispari"}`),
     rule:tr("divisible by 2 ↔ last digit is even", "divisibile per 2 ↔ l'ultima cifra è pari"),
     mod:tr("10 ≡ 0 (mod 2), so only the last digit determines the remainder.", "10 ≡ 0 (mod 2), quindi solo l'ultima cifra determina il resto.")},
    {d:3,  pass:n%3===0,
     why:tr(`Digit sum = ${digits.join("+")} = ${digitSum}   →   ${digitSum} ÷ 3 = ${(digitSum/3).toFixed(2)}`, `Somma delle cifre = ${digits.join("+")} = ${digitSum}   →   ${digitSum} ÷ 3 = ${(digitSum/3).toFixed(2)}`),
     rule:tr("divisible by 3 ↔ digit sum divisible by 3", "divisibile per 3 ↔ la somma delle cifre è divisibile per 3"),
     mod:tr("10 ≡ 1 (mod 3), so every power of 10 leaves remainder 1 and a number ≡ its digit sum (mod 3).", "10 ≡ 1 (mod 3), quindi ogni potenza di 10 lascia resto 1 e un numero ≡ la somma delle sue cifre (mod 3).")},
    {d:5,  pass:n%5===0,
     why:tr(`Last digit is ${digits[digits.length-1]}, ${[0,5].includes(digits[digits.length-1])?"0 or 5":"not 0 or 5"}`, `L'ultima cifra è ${digits[digits.length-1]}, ${[0,5].includes(digits[digits.length-1])?"0 o 5":"né 0 né 5"}`),
     rule:tr("divisible by 5 ↔ last digit is 0 or 5", "divisibile per 5 ↔ l'ultima cifra è 0 o 5"),
     mod:tr("10 ≡ 0 (mod 5), so only the last digit matters, and 0 and 5 are the only options.", "10 ≡ 0 (mod 5), quindi conta solo l'ultima cifra, e 0 e 5 sono le uniche possibilità.")},
    {d:9,  pass:n%9===0,
     why:tr(`Digit sum = ${digitSum}   →   ${digitSum} ÷ 9 = ${(digitSum/9).toFixed(2)}`, `Somma delle cifre = ${digitSum}   →   ${digitSum} ÷ 9 = ${(digitSum/9).toFixed(2)}`),
     rule:tr("divisible by 9 ↔ digit sum divisible by 9", "divisibile per 9 ↔ la somma delle cifre è divisibile per 9"),
     mod:tr("10 ≡ 1 (mod 9), the same reasoning as 3. Digit sum ≡ n (mod 9).", "10 ≡ 1 (mod 9), lo stesso ragionamento del 3. Somma delle cifre ≡ n (mod 9).")},
    {d:10, pass:n%10===0,
     why:tr(`Last digit is ${digits[digits.length-1]}, ${digits[digits.length-1]===0?"which is 0":"not 0"}`, `L'ultima cifra è ${digits[digits.length-1]}, ${digits[digits.length-1]===0?"che è 0":"non è 0"}`),
     rule:tr("divisible by 10 ↔ last digit is 0", "divisibile per 10 ↔ l'ultima cifra è 0"),
     mod:tr("10 ≡ 0 (mod 10), so the last digit is exactly n mod 10.", "10 ≡ 0 (mod 10), quindi l'ultima cifra è esattamente n mod 10.")},
    {d:11, pass:n%11===0,
     why:tr(`Alt. sum = ${digits.map((d,i)=>(i%2===0?"+":"-")+d).join(" ")} = ${altDigitSum}   →   ${altDigitSum} ÷ 11 = ${(altDigitSum/11).toFixed(2)}`, `Somma alterna = ${digits.map((d,i)=>(i%2===0?"+":"-")+d).join(" ")} = ${altDigitSum}   →   ${altDigitSum} ÷ 11 = ${(altDigitSum/11).toFixed(2)}`),
     rule:tr("divisible by 11 ↔ alternating digit sum divisible by 11", "divisibile per 11 ↔ la somma alterna delle cifre è divisibile per 11"),
     mod:tr("10 ≡ −1 (mod 11), so powers of 10 alternate ±1 and the digits alternate in sign.", "10 ≡ −1 (mod 11), quindi le potenze di 10 alternano ±1 e le cifre alternano il segno.")},
  ]


  // Pi watched this question in silence before. A miss now brings a real
  // hand on the first attempt, because a second blind guess teaches nothing.
  const pi = useCoachCompanion({ dark, wrongThreshold: 1 })

  return<>
    <CoachTakeover {...pi.takeoverProps}/>
    <SlideIntro dark={dark} beats={[
      {mood:"thinking",eyebrow:"Coach Pi",
       text:tr("Nobody ever told me why the digit sum thing works. Turns out there is a reason, and it is the same reason every time.", "Nessuno mi ha mai detto perché funziona la storia della somma delle cifre. Viene fuori che una ragione c'è, ed è sempre la stessa.")},
    ]}/>
    <Path stack dark={dark} col={pal.viol} beats={[
    {node:<>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}}>
      <div className="kaus-eyebrow" style={{display:"flex",alignItems:"center",gap:"0.55rem",marginBottom:"1.3rem"}}>
        <div style={{width:"20px",height:"3px",borderRadius:"2px",background:pal.warm,flexShrink:0}}/>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700,
          color:pal.warmT,textTransform:"uppercase",letterSpacing:"0.1em"}}>{tr(<>
          Divisibility rules
        </>, <>Criteri di divisibilità</>)}</div>
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.82rem",fontWeight:800,letterSpacing:"-0.015em",
        color:pal.ink,lineHeight:1.2,marginBottom:"0.65rem"}}>{tr(<>
        Add up the digits. If that divides by 3, so does the number.<br/>
        <span style={{color:pal.warmT}}>Why on earth should that work?</span></>, <>Somma le cifre. Se il risultato è divisibile per 3, lo è anche il numero.<br/><span style={{color:pal.warmT}}>Ma perché mai dovrebbe funzionare?</span></>)}
      </div>
      {/* The heading asks why the digit sum test works and this card promises
          two lines of proof, so it also says what the two lines wait on.
          Without that the clock underneath reads as a change of subject
          rather than as the thing the proof needs first. */}
      {/* THE THREAD: one quiet line saying where the reader has just come from.
          Every chapter wears the same shape for it, so it reads as a hand-off
          rather than as the first sentence of the lesson. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.24rem,4vw,1.34rem)",
        fontWeight:500,color:pal.ink,lineHeight:1.6,
        marginTop:"0.75rem",marginBottom:"1rem",
        padding:"0.85rem 1rem",borderRadius:14,
        borderLeft:`5px solid ${pal.sand}`,
        background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>{tr(<>
        You have just taken numbers apart into primes, where the division came out exact. The other half of the story is what happens when it does not: <b style={{color:pal.sandT,fontWeight:800}}>what is left over</b>.
      </>, <>Hai appena scomposto numeri in primi, dove la divisione veniva esatta. L'altra metà della storia è che cosa succede quando non viene: <b style={{color:pal.sandT,fontWeight:800}}>quello che avanza</b>.</>)}</div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
        lineHeight:1.8,marginBottom:"0.75rem"}}>{tr(<>
        School handed these over as tricks. <b style={{color:pal.sandT,fontWeight:800}}>They are theorems, and the proof is two lines long.</b>{" "}
        Both lines wait on one idea: what a remainder really is. A clock is the quickest way to see it.
      </>, <>La scuola te li ha passati come trucchi. <b style={{color:pal.sandT,fontWeight:800}}>Sono teoremi, e la dimostrazione è lunga due righe.</b> Entrambe le righe aspettano un'idea sola: che cos'è davvero un resto. Un orologio è il modo più veloce per vederlo.</>)}</div>

      {/* Clock game: walk 17 steps around an m-hour clock and watch where you
          land */}
      <div style={{borderRadius:16,overflow:"hidden",marginBottom:"0.85rem",
        border:`2px solid ${pal.warm}50`,
        boxShadow:dark?`0 8px 32px ${pal.warm}22`:`0 5px 20px ${pal.warm}14`}}>

        {/* Header */}
        <div className="kaus-cardx" style={{padding:"0.85rem 1.2rem",
          background:dark?"linear-gradient(135deg,#1a0a02,#2e1508)":"linear-gradient(135deg,#fff8f0,#ffe4c4)",
          borderBottom:`1.5px solid ${pal.warm}30`}}>
          {/* The question is the hero, and the two lines of stage directions
              become one pill on the control. */}
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700,
            color:pal.warmT,textTransform:"uppercase",letterSpacing:"0.1em",marginBottom:"0.35rem"}}>{tr(<>
            Start here, everything else follows
          </>, <>Parti da qui, tutto il resto segue</>)}</div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",fontWeight:800,
            color:pal.ink,lineHeight:1.25,marginBottom:"0.35rem"}}>{tr(<>
            Walk 17 steps around a {modM}-hour clock.<br/>
            <span style={{color:pal.warmT}}>Where do you land?</span></>, <>Fai 17 passi attorno a un orologio da {modM} ore.<br/><span style={{color:pal.warmT}}>Dove arrivi?</span></>)}
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink2,lineHeight:1.6}}>{tr(<>
            Wherever it lands <em>is</em> 17 mod {modM}.
          </>, <>Ovunque arrivi, <em>è</em> 17 mod {modM}.</>)}</div>
        </div>

        <div className="kaus-cardx" style={{padding:"0.95rem 1.2rem",background:dark?"#0e0804":"#fffbf7"}}>
          {/* TWO ROWS OF BARE DIGITS ON ONE SLIDE, and 2 and 3 appear in
              both: these set the clock's size, the ones further down call
              where step 17 lands. The words that tell them apart are
              printed beside each row and nowhere in the buttons, so each
              row is named. */}
          <div role="group" aria-label={tr("clock size", "grandezza dell'orologio")}
            style={{display:"flex",gap:"0.35rem",flexWrap:"wrap",marginBottom:"0.85rem",alignItems:"center"}}>
            {tr(<><span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700,color:pal.warmT}}>clock size m=</span></>, <><span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700,color:pal.warmT}}>grandezza dell'orologio m=</span></>)}
            {[2,3,5,7,9,10,11].map(m=>(
              <motion.button key={m} whileHover={{scale:1.08,y:-1}} whileTap={{scale:0.93}}
                onClick={()=>{setModM(m);setModSteps(0);setCallGuess(null)}}
                style={{width:44,height:44,borderRadius:12,cursor:"pointer",
                  fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:modM===m?800:600,
                  background:modM===m?pal.warmF:(dark?"rgba(255,255,255,0.07)":"rgba(0,0,0,0.05)"),
                  color:TXT(modM===m?"#fff":pal.ink, dark),border:`1.5px solid ${modM===m?pal.warm:pal.bdr}`}}>
                {m}
              </motion.button>
            ))}
          </div>

          <div style={{display:"flex",gap:"1.2rem",flexWrap:"wrap",alignItems:"center",justifyContent:"center"}}>
            {/* The chips above set the clock size and the readout beside it
                counts the steps. The dial is where "every full lap is
                invisible" stops being a sentence: the hand keeps walking
                and keeps coming back to the same small ring of numbers,
                and the one it is standing on is all that survives. */}
            <svg role="img" aria-label={tr(`A clock face with ${modM} positions round it, numbered 0 up to ${modM-1}. A hand points out from the centre, and after ${modSteps} ${modSteps===1?"step":"steps"} it is standing on ${modSteps%modM}, which is lit up while the others stay plain.`, `Il quadrante di un orologio con ${modM} posizioni tutto intorno, numerate da 0 a ${modM-1}. Una lancetta parte dal centro, e dopo ${modSteps} ${modSteps===1?"passo":"passi"} si trova su ${modSteps%modM}, che è illuminato mentre gli altri restano normali.`)}
              viewBox="0 0 200 200" width={240} height={240}>
              <circle cx={100} cy={100} r={92} fill={dark?"#0e0804":"#fffbf7"} stroke={pal.bdr} strokeWidth={2}/>
              {Array.from({length:modM},(_,i)=>i).map(i=>{
                const angle=(i/modM)*2*Math.PI-Math.PI/2
                const x=100+74*Math.cos(angle), y=100+74*Math.sin(angle)
                const isCurrent=i===(modSteps%modM)
                return<g key={i}>
                  <circle cx={x} cy={y} r={isCurrent?15:12}
                    fill={isCurrent?(dark?`${pal.warm}35`:`${pal.warm}22`):(dark?"rgba(255,255,255,0.06)":"rgba(0,0,0,0.04)")}
                    stroke={isCurrent?pal.warm:pal.bdr} strokeWidth={isCurrent?2:1}/>
                  <text x={x} y={y} textAnchor="middle" dominantBaseline="central"
                    fontSize={isCurrent?16:14} fontWeight={isCurrent?800:600}
                    fontFamily="'DM Mono',monospace"
                    fill={isCurrent?TXT(pal.warm, dark):axisLabel(dark)}>{i}</text>
                </g>
              })}
              {(()=>{const angle=((modSteps%modM)/modM)*2*Math.PI-Math.PI/2
                return<line x1={100} y1={100} x2={100+58*Math.cos(angle)} y2={100+58*Math.sin(angle)}
                  stroke={pal.warm} strokeWidth={3} strokeLinecap="round"/>})()}
              <circle cx={100} cy={100} r={4} fill={pal.warm}/>
            </svg>
            {/* The walk is the CHECK on a call the reader makes first.
                Tapping `step` seventeen times and letting the clock report
                the answer commits to nothing and cannot be got wrong, and
                being surprised on a 5-hour clock is precisely what makes the
                remainder feel like the only thing that survives. */}
            <div style={{display:"flex",flexDirection:"column",gap:"0.5rem",alignItems:"flex-start",maxWidth:250}}>
              {callGuess===null?<>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,
                  color:pal.ink,lineHeight:1.45}}>{tr(<>
                  Call it before you walk. Which hour does step 17 land on?
                </>, <>Dillo prima di camminare. Su quale ora arriva il passo 17?</>)}</div>
                <div role="group" aria-label={tr(`which hour step 17 lands on, on a clock of ${modM}`, `su quale ora arriva il passo 17, su un orologio da ${modM}`)}
                  style={{display:"flex",flexWrap:"wrap",gap:"0.35rem"}}>
                  {Array.from({length:modM},(_,i)=>i).map(i=>(
                    <motion.button key={i} whileHover={{scale:1.12,y:-1}} whileTap={{scale:0.92}}
                      onClick={()=>setCallGuess(i)}
                      style={{width:38,height:38,borderRadius:9,cursor:"pointer",
                        border:`1.5px solid ${pal.warm}`,
                        background:dark?`${pal.warm}18`:`${pal.warm}0c`,
                        fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:800,color:pal.warmT}}>
                      {i}
                    </motion.button>
                  ))}
                </div>
              </>:<>
                {/* MEASURED AT 320: this frame gives a formula 178px, and the
          longest one in the app, "n(n−1)···(n−k+1)", is 203 at 1.7rem, so
          it ran out through a frame with overflow hidden. The size
          follows the width and is back at 1.7rem by 315, so nothing but
          the narrowest phone sees a smaller one. */}
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"clamp(1.15rem,5.4vw,1.7rem)",fontWeight:800,color:pal.warmT}}>{tr(<>
                  step {modSteps} of 17
                </>, <>passo {modSteps} di 17</>)}</div>
                <div style={{display:"flex",gap:"0.4rem"}}>
                  {/* The affordance pulses until the first step is taken. */}
                  <motion.button whileHover={modSteps<17?{scale:1.06}:{}} whileTap={{scale:0.93}}
                    animate={modSteps===0?{boxShadow:[`0 0 0 0 ${pal.warm}00`,`0 0 0 8px ${pal.warm}33`,`0 0 0 0 ${pal.warm}00`]}:{}}
                    transition={{duration:1.8,repeat:Infinity,ease:"easeInOut"}}
                    onClick={()=>setModSteps(s=>Math.min(17,s+1))}
                    style={{padding:"0.45rem 1rem",borderRadius:9,border:"none",
                      cursor:modSteps<17?"pointer":"default",opacity:modSteps<17?1:0.5,
                      background:pal.warmF,color:"#fff",fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700}}>{tr(<>
                    step →
                  </>, <>passo →</>)}</motion.button>
                  <motion.button whileHover={{scale:1.06}} whileTap={{scale:0.93}}
                    onClick={()=>{setModSteps(0);setCallGuess(null)}}
                    style={{padding:"0.4rem 0.8rem",borderRadius:9,border:`1.5px solid ${pal.bdr}`,
                      cursor:"pointer",background:"none",color:pal.ink2,fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700}}>{tr(<>
                    ↺ call again
                  </>, <>↺ di' di nuovo</>)}</motion.button>
                </div>
                <motion.div key={`${modSteps}-${modM}`} initial={{scale:1.15}} animate={{scale:1}}
                  transition={{type:"spring",stiffness:420,damping:17}}
                  style={{fontFamily:"'DM Mono',monospace",fontSize:"1.7rem",fontWeight:800,color:pal.sageT,
                  padding:"0.45rem 0.8rem",borderRadius:6,background:dark?`${pal.sage}14`:`${pal.sage}09`}}>
                  {tr(<>{modSteps} ≡ {modSteps%modM} (mod {modM})
                </>, <>{modSteps} ≡ {modSteps%modM} (mod {modM})</>)}</motion.div>
                {modSteps<17
                  ?<div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink2,lineHeight:1.5}}>{tr(<>
                    You called <b style={{color:pal.warmT,fontFamily:"'DM Mono',monospace"}}>{callGuess}</b>. Walk it out and see.
                  </>, <>Hai detto <b style={{color:pal.warmT,fontFamily:"'DM Mono',monospace"}}>{callGuess}</b>. Fai il giro e guarda.</>)}</div>
                  :<motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
                    style={{padding:"0.55rem 0.8rem",borderRadius:12,
                      border:`2px solid ${callGuess===17%modM?pal.sage:"#c04030"}`,
                      background:callGuess===17%modM?(dark?`${pal.sage}18`:`${pal.sage}0c`):(dark?"rgba(192,64,48,0.16)":"rgba(192,64,48,0.11)"),
                      fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.55}}>
                    {callGuess===17%modM
                      ?<>{tr(<>You called <b style={{color:pal.sageT}}>{callGuess}</b> and it landed on {17%modM}.</>, <>Hai detto <b style={{color:pal.sageT}}>{callGuess}</b> ed è arrivato su {17%modM}.</>)}</>
                      :<>{tr(<>You called <b style={{color:TXT("#c04030", dark)}}>{callGuess}</b>, it landed on <b style={{color:pal.warmT}}>{17%modM}</b>.</>, <>Hai detto <b style={{color:TXT("#c04030", dark)}}>{callGuess}</b>, è arrivato su <b style={{color:pal.warmT}}>{17%modM}</b>.</>)}</>}
                    {" "}{tr(<>Seventeen steps is {Math.floor(17/modM)} whole lap{Math.floor(17/modM)!==1?"s":""} of {modM}, and then {17%modM} more.</>, <>Diciassette passi sono {Math.floor(17/modM)} {Math.floor(17/modM)!==1?"giri completi":"giro completo"} da {modM}, e poi altri {17%modM}.</>)}
                  </motion.div>}
              </>}
            </div>
          </div>

          <div style={{marginTop:"0.85rem",padding:"0.7rem 0.95rem",borderRadius:12,
            background:dark?"rgba(255,255,255,0.03)":"rgba(0,0,0,0.02)",border:`1px solid ${pal.bdr}`}}>
            <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.8}}>
              {/* THIS CARD USED TO PRINT THE ANSWER. It read "17 and
                  {"{17%modM}"} are interchangeable", two centimetres under
                  a row of buttons asking the reader to call where step 17
                  lands, so "call it before you walk" was dead on arrival.
                  It names the mechanic now and leaves the number to the
                  walk. */}
              {/* TWO BEATS FOR ONE IDEA. "Only the leftover decides where
                  you land" and "that leftover is exactly what mod m means"
                  are the same sentence twice, the second one adding only
                  the name. Named in the first. */}
              <ExBeats dark={dark} accent={pal.warm} beats={[
                {k:tr("Why only the leftover matters", "Perché conta solo quello che avanza"), read:<>{tr(<>Every full lap of {modM} steps brings
                  you right back to where you started, so <b style={{color:pal.sandT,fontWeight:800}}>only the
                  leftover steps, the remainder, decide where you land</b>. That leftover is
                  what <strong style={{color:pal.warmT}}>mod {modM}</strong> means: a number and
                  its remainder are <em>interchangeable</em> for anything about dividing by
                  {" "}{modM}.</>, <>Ogni giro completo di {modM} passi ti riporta esattamente dove eri partito, quindi <b style={{color:pal.sandT,fontWeight:800}}>solo i passi che avanzano, il resto, decidono dove arrivi</b>. Quello che avanza è il significato di <strong style={{color:pal.warmT}}>mod {modM}</strong>: un numero e il suo resto sono <em>intercambiabili</em> per tutto quello che riguarda la divisione per {modM}.</>)}</>},
              ]}/>
            </div>
          </div>
        </div>
      </div>
    </motion.div>

    {/* The two rules and the proof they buy stood behind a cue bar of their
        own. The paragraph at the top of this slide promises that the proof is
        two lines long, so a reader who taps nothing was promised a proof and
        given a clock, and the rules the proof quotes were behind the same bar.
        Both cards belong to the opening beat, in this order: the rules first,
        because the proof cites them as the two rules above. */}
    {/* Modular arithmetic is a NUMBER SYSTEM, not a notation for the
        leftover, and the fact that makes it one, that congruences may be
        added and multiplied, is these two lines. Without them the digit sum
        proof, the divisibility tests, Fermat's little theorem and RSA look
        like four unrelated tricks; with them they are one subject, and every
        later slide is an application of the two. The caveat about division is
        the case that breaks a naive reading, and it is the mistake people
        actually make. */}
    {/* THE SIGN GOES WHERE IT IS FIRST WRITTEN, which is the two rules
        directly below this, not the test cards further down where this
        gloss used to sit. A reader met ≡ four times in those rules before
        anything said how to read it, and a symbol you cannot read is a
        reason to stop following the argument. */}
    <div style={{borderRadius:12,padding:"0.8rem 0.95rem",marginBottom:"0.75rem",
      borderLeft:`5px solid ${pal.viol}`,background:dark?`${pal.viol}14`:`${pal.viol}0a`}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
        letterSpacing:"0.12em",textTransform:"uppercase",color:TXT(pal.viol, dark),
        marginBottom:"0.4rem"}}>{tr(<>how to read the ≡ sign</>, <>come si legge il segno ≡</>)}</div>
      <div className="kaus-prose" style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.72}}>
        {tr(<><b style={{color:TXT(pal.viol, dark)}}>a ≡ b (mod m)</b> is read “a and b land on
        the same hour of the m-clock”: they leave the same remainder when divided by m. So
        17 ≡ 2 (mod 5), because both leave 2. It is not a new operation, it is a way of
        saying two numbers agree, the way = says they are equal.
      </>, <><b style={{color:TXT(pal.viol, dark)}}>a ≡ b (mod m)</b> si legge "a e b arrivano sulla stessa ora dell'orologio da m": lasciano lo stesso resto quando li dividi per m. Quindi 17 ≡ 2 (mod 5), perché entrambi lasciano 2. Non è una nuova operazione, è un modo di dire che due numeri sono d'accordo, come = dice che sono uguali.</>)}</div>
    </div>


    </>},
    {cue:tr("Put a number in and watch every test at once", "Metti un numero e guarda tutti i criteri insieme"), node:<>
    {/* Input + number anatomy */}
    <div style={{borderRadius:12,overflow:"hidden",marginBottom:"0.85rem",
      border:`2px solid ${pal.warm}45`,
      boxShadow:dark?`0 4px 18px ${pal.warm}18`:`0 3px 12px ${pal.warm}10`}}>

      {/* Input row */}
      <div style={{padding:"0.75rem 1rem",
        background:dark?"linear-gradient(135deg,#1a0a02,#2e1508)":"linear-gradient(135deg,#fff8f0,#ffe8cc)",
        borderBottom:`1.5px solid ${pal.warm}25`,
        display:"flex",alignItems:"center",gap:"0.75rem",flexWrap:"wrap"}}>
        <input value={inputVal}
          onChange={e=>{
            const raw=e.target.value.replace(/\D/g,'').slice(0,5)
            setInputVal(raw)
            const v=parseInt(raw)
            if(!isNaN(v)){setNum(v);setRevealed(false)}
          }}
          maxLength={5} inputMode="numeric"
          aria-label={tr("A number to factorise", "Un numero da scomporre")}
          style={{width:140,padding:"0.5rem 0.75rem",borderRadius:12,
            border:`2px solid ${pal.warm}60`,
            background:dark?"rgba(0,0,0,0.3)":"rgba(255,255,255,0.9)",
            color:pal.ink,fontFamily:"'DM Mono',monospace",fontSize:"1.7rem",
            fontWeight:700,outline:"none",textAlign:"center"}} 
        />
        {/* Primality: prominent */}
        {/* 0 and 1 are neither prime nor composite, and 1 is the reason the
            theorem says "above 1" at all, so the badge names that third case
            rather than guessing wrong between the other two. */}
        <motion.div key={n} initial={{scale:0.9,opacity:0}} animate={{scale:1,opacity:1}}
          style={{padding:"0.4rem 0.9rem",borderRadius:20,
            background:unit?(dark?`${pal.sand}22`:`${pal.sand}12`):prime?(dark?`${pal.sage}22`:`${pal.sage}0e`):(dark?"rgba(192,64,48,0.18)":"rgba(192,64,48,0.1)"),
            border:`1.5px solid ${unit?pal.sand:prime?pal.sage+"60":"#c0403060"}`,
            display:"flex",alignItems:"center",gap:"0.5rem"}}>
          <span style={{fontSize:"1.12rem"}}>{unit?"·":prime?"⚛":"✗"}</span>
          <div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:800,
              color:TXT(unit?pal.sandT:prime?pal.sageT:"#c04030", dark),lineHeight:1.25}}>
              {unit?tr("neither", "né l'uno né l'altro"):prime?tr("prime", "primo"):tr("composite", "composto")}
            </div>
            {unit&&<div style={{fontFamily:"'Fraunces',serif",fontSize:"1.12rem",
              color:pal.ink2,lineHeight:1.2}}>{n===1?tr("no prime factors at all", "nessun fattore primo"):tr("every number divides it", "ogni numero lo divide")}</div>}
            {!unit&&!prime&&factorStr&&<div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",
              color:pal.ink2,lineHeight:1}}>{factorStr}</div>}
          </div>
        </motion.div>
      </div>

      {/* Digit chips only */}
      <div style={{padding:"0.65rem 1rem",background:dark?"#0e0804":"#fffbf7",
        display:"flex",alignItems:"center",gap:"0.3rem",flexWrap:"wrap"}}>
        {digits.map((d,i)=>(
          <div key={i} style={{width:38,height:44,borderRadius:9,
            background:dark?`${pal.warm}18`:`${pal.warm}0c`,
            border:`1.5px solid ${pal.warm}40`,
            display:"flex",alignItems:"center",justifyContent:"center",
            fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:700,color:pal.warmT}}>
            {d}
          </div>
        ))}
      </div>
    </div>

    {/* Rules */}
    <div style={{display:"flex",flexDirection:"column",gap:"0.5rem",marginBottom:"0.9rem"}}>
      {rules.map(({d,pass,why,rule,mod})=>{
        const col=pass?pal.sage:"#c04030"
        return<motion.div key={d} layout
          style={{borderRadius:12,overflow:"hidden",
            border:`2px solid ${col}45`,
            boxShadow:pass?`0 3px 14px ${pal.sage}18`:`0 2px 8px #c0403014`}}>

          {/* Header: verdict */}
          <div style={{padding:"0.6rem 1rem",
            background:pass?(dark?`${pal.sage}16`:`${pal.sage}09`):(dark?"rgba(192,64,48,0.12)":"rgba(192,64,48,0.11)"),
            borderBottom:`1.5px solid ${col}20`,
            display:"flex",alignItems:"center",gap:"0.8rem"}}>
            {/* Verdict badge */}
            <div style={{width:42,height:42,borderRadius:12,flexShrink:0,
              background:col,
              display:"flex",flexDirection:"column",alignItems:"center",
              justifyContent:"center",gap:"0px",
              boxShadow:`0 3px 10px ${col}50`}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
                fontWeight:700,color:"rgba(255,255,255,0.8)",lineHeight:1}}>÷</div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",
                fontWeight:700,color:"#fff",lineHeight:1}}>{d}</div>
            </div>
            <div style={{flex:1}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",
                fontWeight:800,color:TXT(col, dark),marginBottom:"0.15rem"}}>
                {pass?"✓":"✗"}{" "}{n} {pass?tr("is divisible by", "è divisibile per"):tr("is not divisible by", "non è divisibile per")} {d}
              </div>
              {/* Rule: the theorem, always visible */}
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",
                fontWeight:700,color:TXT(col, dark)}}>{rule}</div>
            </div>
          </div>

          {/* Body: calculation + reason */}
          <div style={{padding:"0.7rem 1rem",background:dark?"#0a0806":"#fff",
            display:"flex",flexDirection:"column",gap:"0.35rem"}}>
            {/* The specific calculation for this number */}
            <div style={{padding:"0.4rem 0.7rem",borderRadius:6,
              background:dark?`${col}10`:`${col}07`,
              borderLeft:`3px solid ${col}`,
              fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",
              fontWeight:700,color:pal.ink,lineHeight:1.55}}>
              {why}
            </div>
            {/* The modular reason */}
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
              color:pal.ink2,lineHeight:1.65}}>{mod}</div>
          </div>
        </motion.div>
      })}
    </div>

    {/* Why it works: deeper */}
    {!revealed&&<motion.button whileHover={{scale:1.03,y:-1}} whileTap={{scale:0.96}}
      onClick={()=>setRevealed(true)}
      style={{width:"100%",padding:"0.7rem",borderRadius:12,border:"none",
        background:pal.warmF,color:"#fff",cursor:"pointer",marginBottom:"0.85rem",
        fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700,
        boxShadow:`0 4px 16px ${pal.warm}50`}}>
      {/* A button label has to say what pressing it DOES. A question names
          the topic and leaves the reader to guess that the answer is behind
          it. */}{tr(<>
      Show me why the digit sum test works →
    </>, <>Fammi vedere perché funziona il criterio della somma delle cifre →</>)}</motion.button>}

    {revealed&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}
      style={{borderRadius:12,overflow:"hidden",marginBottom:"0.9rem",
        border:`2px solid ${pal.warm}45`}}>
      <div style={{padding:"0.7rem 1rem",
        background:dark?`${pal.warm}14`:`${pal.warm}09`,
        borderBottom:`1px solid ${pal.warm}25`,
        fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700,
        color:pal.warmT,textTransform:"uppercase",letterSpacing:"0.07em"}}>{tr(<>
        All of them, at once
      </>, <>Tutti insieme</>)}</div>
      <div style={{padding:"0.85rem 1rem",background:dark?"#0a0806":"#fff",
        display:"flex",flexDirection:"column",gap:"0.45rem"}}>
        {[
          // The load-bearing line leads and the three cases read as its
          // consequences. Opening with the general decomposition of N into
          // place values and walking the cases first leaves the one thing
          // that makes all three obvious until last.
          {bold:true,col:pal.warm,
           t:tr("One number decides every rule on this slide: 10 mod m. The rest is reading that answer out loud.", "Un numero solo decide ogni regola di questa slide: 10 mod m. Il resto è leggere quella risposta ad alta voce.")},
          {t:tr("Any number N = dₙ×10ⁿ + … + d₁×10 + d₀, so what each place is worth mod m is whatever 10ᵏ is worth mod m.", "Ogni numero N = dₙ×10ⁿ + … + d₁×10 + d₀, quindi quello che vale ogni posizione mod m è quello che vale 10ᵏ mod m.")},
          {t:tr("10 ≡ 1 (mod m)  →  every power of 10 is 1, so N ≡ d₀+d₁+…+dₙ  →  digit sum rule. Works for m=3 and m=9.", "10 ≡ 1 (mod m)  →  ogni potenza di 10 vale 1, quindi N ≡ d₀+d₁+…+dₙ  →  criterio della somma delle cifre. Funziona per m=3 e m=9.")},
          {t:tr("10 ≡ 0 (mod m)  →  all higher powers vanish, so N ≡ d₀  →  last digit only. Works for m=2, 5, 10.", "10 ≡ 0 (mod m)  →  tutte le potenze più alte spariscono, quindi N ≡ d₀  →  solo l'ultima cifra. Funziona per m=2, 5, 10.")},
          {t:tr("10 ≡ −1 (mod m)  →  powers alternate +1/−1, so N ≡ d₀−d₁+d₂−…  →  alternating digit sum. Works for m=11.", "10 ≡ −1 (mod m)  →  le potenze alternano +1/−1, quindi N ≡ d₀−d₁+d₂−…  →  somma alterna delle cifre. Funziona per m=11.")},
          {bold:true,col:pal.warm,
           t:tr("So there is nothing here to memorise. Work out 10 mod m and the test falls out on its own.", "Quindi qui non c'è niente da imparare a memoria. Calcola 10 mod m e il criterio viene fuori da solo.")},
        ].map(({bold,t,col},i)=>(
          <div key={i} style={{padding:"0.6rem 0.85rem",borderRadius:12,
            background:bold?(dark?`${pal.warm}14`:`${pal.warm}09`):(dark?"rgba(255,255,255,0.03)":"rgba(0,0,0,0.02)"),
            borderLeft:`3px solid ${bold?pal.warm:pal.warm+"35"}`,
            fontFamily:bold?"'DM Mono',monospace":"'Fraunces',serif",
            fontSize:bold?"1.08rem":"1.15rem",fontWeight:bold?700:400,
            color:TXT(bold?(col||pal.warmT):pal.ink, dark),lineHeight:bold?1.6:1.82}}>
            {fixExp(t)}
          </div>
        ))}
      </div>
    </motion.div>}

    {/* The MCQ lives inside the second gate: the d = 9 rule and the
        10 ≡ 1 (mod 9) derivation it rests on are both stated only there. */}
    {/* The prompt and the hint both point at why the rule is allowed to
        exist, which is what the slide has just taught, rather than being a
        bare yes/no line and the rule restated as an instruction. */}
    {/* Flavour `prove`, because the slide has just derived the digit sum test
        from 10 ≡ 1 (mod 9) and the question is the learner cashing that
        derivation in on a number nobody would divide by hand. */}
    {/* All three options state a verdict plus a one-clause reason at
        comparable length. A correct option carrying the whole computation
        while the distractors are short clauses is pickable on shape alone
        before any arithmetic is attempted; the working belongs in the ExSteps
        below and in the hint. */}
    <MCQ dark={dark} topic={tr("A rule you can now prove", "Una regola che ora sai dimostrare")} flavour="prove"
      coachTip={tr("Endings settle 2, 5 and 10, because those divide 10. Nine does not, so the last digit has nothing to say.", "Le ultime cifre decidono per 2, 5 e 10, perché quelli dividono 10. Il nove no, quindi l'ultima cifra non ha niente da dire.")}
      q={<>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"2rem",fontWeight:800,
          color:pal.warmT,lineHeight:1.2,marginBottom:"0.4rem",textAlign:"center",
          wordBreak:"break-word"}}>
          918,274,635
        </div>
        <div style={{fontSize:"1.3rem",fontWeight:700,color:pal.ink,lineHeight:1.5,textAlign:"center"}}>{tr(<>
          Is it divisible by <b style={{color:pal.warmT}}>9</b>? No long division allowed.
        </>, <>È divisibile per <b style={{color:pal.warmT}}>9</b>? Niente divisione in colonna.</>)}</div>
      </>}
      options={[
        tr("Yes, its digit sum comes out a multiple of 9", "Sì, la somma delle cifre viene un multiplo di 9"),
        tr("No, it ends in 5, so only 5 divides it", "No, finisce per 5, quindi solo 5 lo divide"),
        tr("Can’t tell, the number is too large to check", "Non si può dire, il numero è troppo grande da controllare"),
      ]}
      wrongNotes={[
        null,
        tr("The last digit settles 2, 5 and 10, and nothing else. The test for 9 runs over every digit, because 10 leaves a remainder of 1 mod 9 and so does every power of it.", "L'ultima cifra decide per 2, 5 e 10, e per nient'altro. Il criterio del 9 passa su ogni cifra, perché 10 lascia resto 1 mod 9 e così ogni sua potenza."),
        tr("Size is the one thing the test removes. Adding nine digits is less work than any division, and it is a theorem rather than an estimate.", "La grandezza è proprio la cosa che il criterio elimina. Sommare nove cifre costa meno di qualunque divisione, ed è un teorema, non una stima."),
      ]}
      correct={0}
      explanation={<>
        <ExSteps dark={dark} accent={pal.warm} steps={[
          <>{tr(<>Digit sum = 9+1+8+2+7+4+6+3+5 = <strong>45</strong>, and 45÷9 = 5, so 9 divides 918,274,635.</>, <>Somma delle cifre = 9+1+8+2+7+4+6+3+5 = <strong>45</strong>, e 45÷9 = 5, quindi 9 divide 918.274.635.</>)}</>,
          <>{tr(<>And you can now say <i>why</i> rather than just that it works: <strong>10 ≡ 1 (mod 9)</strong>, so every power of ten is ≡ 1 as well.</>, <>E ora sai dire <i>perché</i> invece che solo che funziona: <strong>10 ≡ 1 (mod 9)</strong>, quindi anche ogni potenza di dieci è ≡ 1.</>)}</>,
          <>{tr(<>Congruences multiply, so each digit contributes just itself and the number is congruent to its digit sum. That holds for any number, however large.</>, <>Le congruenze si moltiplicano, quindi ogni cifra contribuisce solo con se stessa e il numero è congruo alla somma delle sue cifre. Vale per qualunque numero, per quanto grande.</>)}</>,
        ]}/>
        {/* A NOTE THAT ANSWERS A QUESTION NOBODY ASKED. "It is also
            divisible by 5, and the two are independent" arrived after a
            CORRECT answer and put a doubt there that was not there before.
            The reader who actually has that doubt is the one who picked the
            5 option, and its wrong note already meets them. */}
      </>}
      takeaway={<>{tr(<>A divisibility test is not a trick anybody found. It is what the powers of ten happen to be worth mod that divisor, so knowing 10 mod m is enough to rebuild the test from nothing.</>, <>Un criterio di divisibilità non è un trucco trovato da qualcuno. È quello che valgono le potenze di dieci modulo quel divisore, quindi sapere 10 mod m basta per ricostruire il criterio da zero.</>)}</>}
      hint={tr("Ask what 10 is worth mod 9. Then 100, then 1000, and watch them all come out the same. If every place value is worth 1, there is nothing left of the number except its digits.", "Chiediti quanto vale 10 mod 9. Poi 100, poi 1000, e guardali venire tutti uguali. Se ogni posizione vale 1, del numero non resta altro che le sue cifre.")}
      onAnswer={v=>{if(v){pi.clearWrong();setAns(true)}else{pi.bumpWrong(tr("That answer claims a number ending in 5 can have no other divisors. 15 ends in 5 and 3 goes into it, so the claim is dead before the big number is touched.", "Quella risposta sostiene che un numero che finisce per 5 non possa avere altri divisori. 15 finisce per 5 e il 3 ci sta, quindi l'affermazione è morta prima di toccare il numero grande."))}}}
    />

    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      {/* THE SAME FACT, FOR THE FIFTH TIME ON ONE SLIDE. 10 mod m deciding
          every test is stated in the footer of each of the six test cards,
          then in the "all of them, at once" panel with these exact three
          rows, then here with the three rows again, then in the question's
          own point, then on the badge. The panel above states it at the
          moment the six tests have just been watched, which is where it
          belongs; a reader who has since answered a question about it does
          not need the same three cards dealt a second time. */}
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label={tr("mod = arithmetic on remainders · congruences add and multiply, never cancel · 10 mod m decides the test", "mod = aritmetica sui resti · le congruenze si sommano e si moltiplicano, non si semplificano mai · 10 mod m decide il criterio")}/>
      <Next dark={dark} onClick={next} label={tr("The algorithm nobody replaced →", "L'algoritmo che nessuno ha sostituito →")}/>
    </motion.div>}
    </>},
    ]}/>
  </>
}

// The staging band the other chapters use: full column width, says what is
// coming, and puts the join at the top of the screen when pressed.
function ContinueButton({ dark, onClick, label=tr("Keep going", "Continua"), color, done, step, of }) {
  const pal = P(dark)
  return <Seam dark={dark} accent={color || pal.warm} done={done} onClick={onClick}
    step={step} of={of} label={String(label).replace(/\s*→\s*$/, "")}/>
}

function NT_S2B({next, dark}) {
  // TWO CARDS, AND THE SECOND ONE IS THE ANSWER TO THE HEADING. What the
  // bar buys you, and then the two lines that make the digit test true:
  // laid down together they read as one long card with a rule in the
  // middle of it. The reason waits until the reader asks for it.
  const [why, setWhy] = useState(false)
  const pal=P(dark)
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  return <>
    <SlideIntro dark={dark} beats={[
      {mood:"thinking",eyebrow:"Coach Pi",
       text:tr("The digit test works, and the reason is two lines long. Worth knowing which two.", "Il criterio delle cifre funziona, e la ragione è lunga due righe. Vale la pena sapere quali due.")},
    ]}/>
    <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
      letterSpacing:"0.1em",textTransform:"uppercase",color:TXT(pal.viol, dark),marginBottom:"0.3rem"}}>{tr(<>
      What the ≡ buys you
    </>, <>Che cosa ti compra il ≡</>)}</div>
    <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.4rem,5.5vw,1.7rem)",fontWeight:800,
      color:pal.ink,lineHeight:1.25,margin:"0.4rem 0 1rem"}}>{tr(<>
      The digit test works. <span style={{color:pal.violT}}>Here is the two-line reason.</span></>, <>Il criterio delle cifre funziona. <span style={{color:pal.violT}}>Ecco la ragione in due righe.</span></>)}
    </div>
    <div className="kaus-cardx" style={{borderRadius:16,padding:"1.15rem 1.25rem",marginBottom:"0.9rem",
      border:`2px solid ${pal.viol}`,background:dark?`${pal.viol}14`:`${pal.viol}09`}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
        letterSpacing:"0.09em",textTransform:"uppercase",color:pal.violT,marginBottom:"0.3rem"}}>
        {/* The eyebrow used to read "Why this is a whole chapter and not a
            notation", which is an argument about the syllabus. A reader
            halfway through a clock wants to know what the card says, not
            why it deserves to exist. */}{tr(<>
        What mod actually lets you do
      </>, <>Che cosa ti permette davvero di fare il mod</>)}</div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",fontWeight:800,color:pal.ink,
        lineHeight:1.3,marginBottom:"0.5rem"}}>{tr(<>
        Modular arithmetic is ordinary arithmetic, done on{" "}
        <span style={{color:pal.violT}}>remainders</span>.
      </>, <>L'aritmetica modulare è aritmetica normale, fatta sui <span style={{color:pal.violT}}>resti</span>.</>)}</div>
      <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75,marginBottom:"0.85rem"}}>{tr(<>
        Replacing a number by its remainder is not just a shorthand. You can do it{" "}
        <b style={{color:pal.violT,fontWeight:800}}>in the middle of a calculation</b>{" "}
        and the answer still comes out right, because these two rules hold:
      </>, <>Sostituire un numero con il suo resto non è solo un'abbreviazione. Puoi farlo <b style={{color:pal.violT,fontWeight:800}}>nel mezzo di un calcolo</b> e la risposta viene comunque giusta, perché valgono queste due regole:</>)}</div>
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(215px, 100%), 1fr))",gap:"0.6rem",
        marginBottom:"0.85rem"}}>
        {[
          {f:"a + c ≡ b + d",b:<>{tr(<>if a ≡ b and c ≡ d (mod m)</>, <>se a ≡ b e c ≡ d (mod m)</>)}</>},
          {f:"a × c ≡ b × d",b:<>{tr(<>if a ≡ b and c ≡ d (mod m)</>, <>se a ≡ b e c ≡ d (mod m)</>)}</>},
        ].map(({f,b},i)=>(
          <div key={i} style={{borderRadius:12,padding:"0.75rem 0.85rem",background:pal.card,
            border:`1.5px solid ${pal.viol}`,textAlign:"center"}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.4rem",fontWeight:800,
              color:pal.violT,lineHeight:1.35,marginBottom:"0.2rem"}}>{f}</div>
            <div style={{fontSize:"1.03rem",color:pal.ink2,lineHeight:1.5}}>{b}</div>
          </div>
        ))}
      </div>
      <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75,marginBottom:"0.85rem"}}>{tr(<>
        So you never have to carry big numbers. To find 7¹⁰⁰ mod 13 you reduce after
        every step and never handle a number above 144, however large the exponent. That one permission turns
        “impossible to compute” into{" "}
        <b style={{color:pal.violT,fontWeight:800}}>a few lines</b>.
      </>, <>Quindi non devi mai portarti dietro numeri grandi. Per trovare 7¹⁰⁰ mod 13 riduci dopo ogni passo e non tocchi mai un numero sopra 144, per quanto grande sia l'esponente. Quel solo permesso trasforma "impossibile da calcolare" in <b style={{color:pal.violT,fontWeight:800}}>poche righe</b>.</>)}</div>
      <div style={{borderRadius:12,padding:"0.8rem 0.9rem",marginBottom:"0.85rem",
        background:pal.card,border:`1.5px dashed ${pal.warm}`}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
          letterSpacing:"0.06em",textTransform:"uppercase",color:pal.warmT,marginBottom:"0.25rem"}}>{tr(<>
          But not division
        </>, <>Ma non la divisione</>)}</div>
        <div style={{minHeight:44,fontSize:"1.3rem",color:pal.ink,lineHeight:1.65}}>
          {/* "Two of the three are free: add and multiply as you like" was
              the two rule cards directly above, said a third time, inside
              a card whose heading is already But not division. */}
          <ExBeats dark={dark} accent={pal.warm} beats={[
            {k:tr("The third is where people get hurt", "La terza è dove ci si fa male"), read:<>
              {tr(<><span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontWeight:700,color:pal.warmT}}>2×3 ≡ 2×8 (mod 10)</span>,
              because 6 and 16 both leave 6, yet 3 and 8 are nothing alike mod 10. The 2 cannot
              be cancelled: dividing has real conditions, and assuming it does not is the classic
              mistake.</>, <><span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontWeight:700,color:pal.warmT}}>2×3 ≡ 2×8 (mod 10)</span>, perché 6 e 16 lasciano entrambi 6, eppure 3 e 8 non si somigliano per niente mod 10. Il 2 non si può semplificare: dividere ha condizioni vere, e dare per scontato di no è l'errore classico.</>)}</>},
          ]}/>
        </div>
      </div>
      {/* THIS LINE NAMED TWO THINGS THE READER HAS NOT MET. "Fermat's
          little theorem and the encryption at the end of this module" is a
          promise about pages nobody has opened, dropped into the middle of
          an argument about remainders: at that moment it can only be read as
          "what is that, and why is it here". The claim worth making is about
          what is on THIS slide. */}
      {/* "Keep those two lines. Everything below is those same two rules
          pointed at a different question" stood here, and the proof two
          screens down ends "that is the whole proof, and it used nothing but
          the two rules above". The promise and the receipt say the same
          thing; the receipt is the one that has been earned. */}
      <div className="kaus-prose" style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.7}}>{tr(<>
        Keep those two lines.
      </>, <>Tieni quelle due righe.</>)}</div>
    </div>

    <ContinueButton dark={dark} color={pal.violT} done={why}
      onClick={()=>setWhy(true)} label={tr("The two-line reason the digit test works", "La ragione in due righe per cui funziona il criterio delle cifre")}/>
    {why && <>
    {/* THE HEADING OF THIS SLIDE ASKS WHY THE DIGIT SUM TEST WORKS AND THE
        CARD UNDER IT PROMISES TWO LINES OF PROOF, and the slide used to hand
        those lines to whoever pressed a button two beats further on, mixed
        into the general case for every m. The two rules above are everything
        the argument needs, so it is paid here, on 3, at the length it was
        advertised as. The general version stays where it is: it is a
        different claim, that one number decides every test. */}
    <div className="kaus-cardx" style={{borderRadius:16,padding:"1.1rem 1.2rem",marginBottom:"0.9rem",
      border:`2px solid ${pal.sage}`,background:dark?`${pal.sage}14`:`${pal.sage}09`}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
        letterSpacing:"0.09em",textTransform:"uppercase",color:pal.sageT,marginBottom:"0.3rem"}}>
        {/* The eyebrow used to read "The two lines promised at the top",
            which is the slide keeping its own accounts out loud. It names
            the proof now. */}{tr(<>
        The proof, in two lines
      </>, <>La dimostrazione, in due righe</>)}</div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",fontWeight:800,color:pal.ink,
        lineHeight:1.3,marginBottom:"0.6rem"}}>{tr(<>
        Why <span style={{color:pal.sageT}}>adding up the digits</span> settles divisibility by 3.
      </>, <>Perché <span style={{color:pal.sageT}}>sommare le cifre</span> decide la divisibilità per 3.</>)}</div>
      <div style={{display:"flex",flexDirection:"column",gap:"0.5rem",marginBottom:"0.75rem"}}>
        {[
          {k:"10 ≡ 1 (mod 3)",
           t:<>{tr(<>Congruences multiply, so 10×10 ≡ 1×1, and <b style={{color:pal.sageT,fontWeight:800}}>every power of ten is ≡ 1</b> as well.</>, <>Le congruenze si moltiplicano, quindi 10×10 ≡ 1×1, e anche <b style={{color:pal.sageT,fontWeight:800}}>ogni potenza di dieci è ≡ 1</b>.</>)}</>},
          {k:"N = dₙ×10ⁿ + … + d₁×10 + d₀",
           t:<>{tr(<>Every place value is worth 1, so nothing survives except <b style={{color:pal.sageT,fontWeight:800}}>N ≡ dₙ + … + d₁ + d₀</b>, which is the digit sum.</>, <>Ogni posizione vale 1, quindi non sopravvive niente tranne <b style={{color:pal.sageT,fontWeight:800}}>N ≡ dₙ + … + d₁ + d₀</b>, che è la somma delle cifre.</>)}</>},
        ].map(({k,t},i)=>(
          <div key={i} style={{display:"flex",alignItems:"baseline",gap:"0.7rem",flexWrap:"wrap",
            padding:"0.6rem 0.85rem",borderRadius:12,background:pal.card,
            borderLeft:`3px solid ${pal.sage}`}}>
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:800,
              color:pal.sageT,lineHeight:1.5}}>{k}</span>
            <span style={{flex:"1 1 190px",minWidth:0,fontSize:"1.2rem",color:pal.ink,
              lineHeight:1.6}}>{t}</span>
          </div>
        ))}
      </div>
      {/* THE COLLAPSE, DRAWN, ON THE NUMBER THE PARAGRAPH BELOW USES.
          "Every place value is worth 1, so nothing survives except the
          digit sum" is three columns losing their hundreds and tens in
          front of you, and this is the one slide in the chapter where a
          reader can check the claim against a number they can add up in
          their head. */}
      <svg viewBox="0 0 330 158" role="img"
        aria-label={tr("The number 126 split into its three places. The hundreds column, the tens column and the units column each come out as 1 on a 3-clock, so the number itself lands on 1 plus 2 plus 6, which is 9.", "Il numero 126 diviso nelle sue tre posizioni. La colonna delle centinaia, quella delle decine e quella delle unità valgono ciascuna 1 su un orologio da 3, quindi il numero stesso arriva su 1 più 2 più 6, cioè 9.")}
        style={{width:"100%",maxWidth:340,display:"block",margin:"0 auto 0.75rem"}}>
        {[{cx:70,d:"1",p:"×100"},{cx:165,d:"2",p:"×10"},{cx:260,d:"6",p:"×1"}].map(({cx,d,p})=>(
          <g key={p}>
            <rect x={cx-28} y={10} width={56} height={46} rx={10} fill="none"
              stroke={pal.sage} strokeWidth={2}/>
            <text x={cx} y={43} textAnchor="middle" fontSize={24} fontWeight={800}
              fontFamily="'DM Mono',monospace" fill={pal.ink}>{d}</text>
            <text x={cx} y={76} textAnchor="middle" fontSize={20} fontWeight={700}
              fontFamily="'DM Mono',monospace" fill={pal.ink2}>{p}</text>
            <line x1={cx} y1={86} x2={cx} y2={104} stroke={pal.sage} strokeWidth={2}/>
            <polygon points={`${cx},${110} ${cx-5},${100} ${cx+5},${100}`} fill={pal.sage}/>
            <text x={cx} y={132} textAnchor="middle" fontSize={20} fontWeight={800}
              fontFamily="'DM Mono',monospace" fill={TXT(pal.sage, dark)}>≡ 1</text>
          </g>
        ))}
        <text x={165} y={154} textAnchor="middle" fontSize={20} fontWeight={800}
          fontFamily="'DM Mono',monospace" fill={pal.ink}>126 ≡ 1 + 2 + 6 = 9</text>
      </svg>
      <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.7}}>{tr(<>
        Congruent numbers are divisible by 3 together or not at all, so 126 and 1+2+6 = 9 are{" "}
        <b style={{color:pal.sageT,fontWeight:800}}>one question asked twice</b>. That is the
        whole proof, and it used nothing but the two rules above.
      </>, <>Numeri congrui sono divisibili per 3 insieme o per niente, quindi 126 e 1+2+6 = 9 sono <b style={{color:pal.sageT,fontWeight:800}}>una domanda fatta due volte</b>. Questa è tutta la dimostrazione, e non ha usato altro che le due regole qui sopra.</>)}</div>
    </div>
    </>}
    <Next dark={dark} onClick={next} label={tr("Now put a number in →", "Ora metti un numero →")}/>
  </>
}

function NT_S3({next,dark}){
  const tally = useSlideTallies()
  const pal=P(dark)
  // Not 48 and 18: phase 0 is built on that pair and prints its whole
  // remainder chain, 48, 18, 12, 6, 0, both in words and as chips, so the
  // three answers the guessing game asks for were already on the previous
  // tab. 252 and 105 run 252, 105, 42, 21, 0: four steps, which also
  // exercises the "took 4 steps" branch below.
  const[a,setA]=useState(252)
  const[b,setB]=useState(105)
  const[aIn,setAIn]=useState("252")
  const[bIn,setBIn]=useState("105")
  const[phase,setPhase]=useState(0) // 0=insight, 1=algorithm
  const[step,setStep]=useState(-1)
  const[ans,setAns]=useState(null)
  const[testedDivisors,setTestedDivisors]=useState(new Set())
  const[stepGuess,setStepGuess]=useState(null) // remainder guess this step
  const ok=ans
  const tabRef=useRef(null)
  // The wrong-guess shake timer goes through `later`, as on S1.
  const later=useTimers()
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",9000)},[])
  useEffect(()=>{setStep(-1);setStepGuess(null)},[a,b])
  function s3Submit(){const va=parseInt(aIn.replace(/\D/g,""));const vb=parseInt(bIn.replace(/\D/g,""));if(!isNaN(va)&&va>=1)setA(va);if(!isNaN(vb)&&vb>=1)setB(vb);setStep(-1)}

  function euclidSteps(a,b){
    const steps=[];let x=a,y=b
    while(y!==0){
      const q=Math.floor(x/y),r=x%y
      steps.push({a:x,b:y,q,r})
      x=y;y=r
    }
    return steps
  }
  const steps=euclidSteps(a,b)
  const gcd=steps.length>0?steps[steps.length-1].b:a

  // Deterministic multiple-choice distractors for "guess the remainder",
  // grown outward from r by fixed offsets so they never flicker on rerender.
  // The rotation is built from the quotient and the step index. Appending r+1
  // and r+2 to r and optionally reversing puts the true remainder first or
  // last and never in the middle, which is learnable two steps in without
  // doing any division; and a rotation of `(b + r) % 3` sits at 0 for a whole
  // run, because every number in a Euclid step is a multiple of the gcd, so
  // on the default pair 48 and 18 the correct remainder is the first button
  // every time. The quotient is the one quantity in the step that the gcd
  // does not divide.
  function stepOptions(sb,r,q,idx){
    if(sb<=1)return null
    const opts=new Set([r])
    let off=1
    while(opts.size<3&&opts.size<sb){opts.add((r+off)%sb);off++}
    const arr=[...opts]
    const shift=(q+idx)%arr.length
    return arr.slice(shift).concat(arr.slice(0,shift))
  }
  const pendingIdx=step+1
  const pendingStep=pendingIdx<=steps.length-1?steps[pendingIdx]:null
  const pendingOptions=pendingStep?stepOptions(pendingStep.b,pendingStep.r,pendingStep.q,pendingIdx):null
  function pickStepAnswer(val,correct){
    tally.mark("euclid"+pendingIdx, val===correct)
    if(val===correct){playSound("correct");setStep(pendingIdx);setStepGuess(null)}
    else{playSound("wrong");setStepGuess(val);later(()=>setStepGuess(null),400)}
  }

  // Divisors for the visual
  function divisors(n){return Array.from({length:n},(_,i)=>i+1).filter(d=>n%d===0)}
  // The worked example is fixed prose, so its arithmetic is fixed too: the
  // common divisors come from the hard-coded pair the two lists highlight,
  // not from the live (a, b). Taken from the live pair, the slide highlights
  // nothing, lists the common divisors of a different pair and still calls
  // the answer 6 once the algorithm has been run on something else in part two.
  const EX_PAIR=[48,18]
  const common=divisors(EX_PAIR[0]).filter(d=>EX_PAIR[1]%d===0)
  const exGcd48_18=common[common.length-1]

  // Interactive verifier for "gcd(48,18)=gcd(18,12)": tap a candidate d and
  // see whether it divides the old pair and the new pair, always the same
  // verdict.
  function toggleTest(d){
    setTestedDivisors(prev=>{
      const next=new Set(prev)
      next.has(d)?next.delete(d):next.add(d)
      return next
    })
  }


  // Pi watched this question in silence before. A miss now brings a real
  // hand on the first attempt, because a second blind guess teaches nothing.
  const pi = useCoachCompanion({ dark, wrongThreshold: 1 })

  return<>
    <CoachTakeover {...pi.takeoverProps}/>
    <SlideIntro dark={dark} beats={[{mood:"challenge",eyebrow:"Coach Pi",text:tr("This one is 2,300 years old and nobody has found anything faster. Not for want of trying.", "Questo ha 2300 anni e nessuno ha trovato niente di più veloce. Non per mancanza di tentativi.")}]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}}>
      <div className="kaus-eyebrow" style={{display:"flex",alignItems:"center",gap:"0.55rem",marginBottom:"1.3rem"}}>
        <div style={{width:"20px",height:"3px",borderRadius:"2px",background:pal.warm,flexShrink:0}}/>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700,
          color:pal.warmT,textTransform:"uppercase",letterSpacing:"0.1em"}}>{tr(<>
          The Euclidean algorithm
        </>, <>L'algoritmo di Euclide</>)}</div>
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.82rem",fontWeight:800,letterSpacing:"-0.015em",
        color:pal.ink,lineHeight:1.2,marginBottom:"0.65rem"}}>{tr(<>
        The oldest algorithm anyone still runs.<br/>
        <span style={{color:pal.warmT}}>Nothing has replaced it in 2,300 years.</span></>, <>L'algoritmo più antico che si usi ancora.<br/><span style={{color:pal.warmT}}>Niente l'ha sostituito in 2300 anni.</span></>)}
      </div>
      {/* The one identity the whole slide rests on is the hero, and the prose
          around it is a single framing sentence. */}
      {/* THE THREAD: one quiet line saying where the reader has just come from.
          Every chapter wears the same shape for it, so it reads as a hand-off
          rather than as the first sentence of the lesson. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.24rem,4vw,1.34rem)",
        fontWeight:500,color:pal.ink,lineHeight:1.6,
        marginTop:"0.75rem",marginBottom:"1rem",
        padding:"0.85rem 1rem",borderRadius:14,
        borderLeft:`5px solid ${pal.sand}`,
        background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>
        {/* The heading above says "the oldest algorithm anyone still runs,
            nothing has replaced it in 2,300 years", so "and it is still the
            one everything runs" was the same sentence one line later. */}{tr(<>
        A remainder is now something you can produce on demand. Euclid built a whole algorithm
        out of nothing else.
      </>, <>Un resto ora è qualcosa che sai produrre a richiesta. Euclide ci costruì sopra un intero algoritmo, senza nient'altro.</>)}</div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
        lineHeight:1.8,marginBottom:"0.6rem"}}>{tr(<>
        The greatest common divisor is the biggest number that goes into both. The obvious way to
        find it is to list every divisor of each. Euclid never lists a single one.
      </>, <>Il massimo comune divisore è il numero più grande che sta in entrambi. Il modo ovvio per trovarlo è elencare ogni divisore di ciascuno. Euclide non ne elenca nemmeno uno.</>)}</div>
      {/* THE IDENTITY IS THE SLIDE, SO IT MAY NOT BREAK WHEREVER IT LIKES.
          At a flat 2rem it needs about 500px and a phone has 318, so
          wordBreak cut it into three ragged lines with a lone "b)" at the
          end. It breaks at the equals sign now, which is the one place a
          reader would break it, and each half holds its own line. */}
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"clamp(1.3rem,5.6vw,2rem)",
        fontWeight:800,lineHeight:1.3,marginBottom:"0.85rem",textAlign:"center"}}>
        <div className="kaus-nowrap-wide">
          {tr(<><span style={{color:pal.ink}}>gcd(</span><span style={{color:pal.warmT}}>a</span>
          <span style={{color:pal.ink}}>, </span><span style={{color:pal.sageT}}>b</span>
          <span style={{color:pal.ink}}>)</span></>, <><span style={{color:pal.ink}}>MCD(</span><span style={{color:pal.warmT}}>a</span><span style={{color:pal.ink}}>, </span><span style={{color:pal.sageT}}>b</span><span style={{color:pal.ink}}>)</span></>)}
        </div>
        <div className="kaus-nowrap-wide">
          {tr(<><span style={{color:pal.ink}}>= gcd(</span><span style={{color:pal.sageT}}>b</span>
          <span style={{color:pal.ink}}>, </span><span style={{color:pal.warmT}}>a</span>
          <span style={{color:pal.ink}}> mod </span><span style={{color:pal.sageT}}>b</span>
          <span style={{color:pal.ink}}>)</span></>, <><span style={{color:pal.ink}}>= MCD(</span><span style={{color:pal.sageT}}>b</span><span style={{color:pal.ink}}>, </span><span style={{color:pal.warmT}}>a</span><span style={{color:pal.ink}}> mod </span><span style={{color:pal.sageT}}>b</span><span style={{color:pal.ink}}>)</span></>)}
        </div>
      </div>
      {/* Why the identity is worth having, given that the previous slide
          already computes gcds from prime factorisations: Euclid never
          factors anything, which is why it still runs on numbers no
          computer can factor. That gap between easy to gcd and impossible to
          factor is not trivia here, it is the exact gap RSA lives in, two
          slides from now. */}
      <div className="kaus-cardx" style={{borderRadius:16,padding:"1.05rem 1.15rem",marginBottom:"0.85rem",
        border:`2px solid ${pal.viol}`,background:dark?`${pal.viol}12`:`${pal.viol}08`}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:800,color:pal.ink,
          lineHeight:1.35,marginBottom:"0.5rem"}}>{tr(<>
          Why bother, when you can just factor both?
        </>, <>Perché complicarsi, quando puoi semplicemente scomporre tutti e due?</>)}</div>
        <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(230px, 100%), 1fr))",gap:"0.6rem",
          marginBottom:"0.75rem"}}>
          {[
            {col:pal.warm,h:tr("Factor first", "Prima scomponi"),b:<>{tr(<>Works beautifully on 60 and 48. On two 300-digit numbers it is not slow, it is <b style={{color:pal.warmT,fontWeight:800}}>not possible</b>, and will not be in your lifetime.</>, <>Funziona benissimo su 60 e 48. Su due numeri di 300 cifre non è lento, è <b style={{color:pal.warmT,fontWeight:800}}>impossibile</b>, e lo resterà per tutta la tua vita.</>)}</>},
            {col:pal.sage,h:tr("Euclid", "Euclide"),b:<>{tr(<>Never factors anything. It only ever takes remainders, and finishes on those same 300-digit numbers in a <b style={{color:pal.sageT,fontWeight:800}}>few hundred steps</b>, and never in more than about fifteen hundred.</>, <>Non scompone mai niente. Prende solo resti, e finisce su quegli stessi numeri di 300 cifre in <b style={{color:pal.sageT,fontWeight:800}}>qualche centinaio di passi</b>, e mai in più di circa millecinquecento.</>)}</>},
          ].map(({col,h,b},i)=>(
            <div key={i} style={{borderRadius:12,padding:"0.75rem 0.85rem",background:pal.card,
              border:`1.5px solid ${col}`}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
                letterSpacing:"0.06em",textTransform:"uppercase",color:TXT(col, dark),marginBottom:"0.25rem"}}>{h}</div>
              <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.6}}>{b}</div>
            </div>
          ))}
        </div>
        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.7}}>{tr(<>
          Hold on to that asymmetry. Two questions that sound equally hard,{" "}
          <i>what do these share</i> and <i>what are these made of</i>, turn out to be
          worlds apart in difficulty, and{" "}
          <b style={{color:pal.violT,fontWeight:800}}>the entire security of the
          internet is built in the gap between them</b>.
        </>, <>Tieni stretta quell'asimmetria. Due domande che suonano ugualmente difficili, <i>che cosa hanno in comune</i> e <i>di che cosa sono fatti</i>, si rivelano lontanissime in difficoltà, e <b style={{color:pal.violT,fontWeight:800}}>l'intera sicurezza di internet è costruita nello spazio tra le due</b>.</>)}</div>
      </div>
    </motion.div>

    {/* Phase tabs */}
    <PartSwitch dark={dark} innerRef={tabRef} accent={pal.warm} accentF={pal.warmF}
      at={phase} onPick={i=>{setPhase(i);setTimeout(()=>tabRef.current?.scrollIntoView({behavior:"instant",block:"start"}),50)}}
      parts={[{title:tr("Why it works", "Perché funziona"),sub:tr("the fact it rests on", "il fatto su cui poggia")},{title:tr("The algorithm", "L'algoritmo"),sub:tr("run it on your own pair", "fallo girare sulla tua coppia")}]}/>

    {/* PHASE 0: The insight */}
    {phase===0&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}>

      {/* Step 1: what is a common divisor */}
      <Path stack dark={dark} col={pal.warm} beats={[
      {node:<>
      <div style={{borderRadius:12,overflow:"hidden",marginBottom:"0.7rem",
        border:`2px solid ${pal.warm}45`,
        boxShadow:dark?`0 4px 16px ${pal.warm}18`:`0 3px 12px ${pal.warm}10`}}>
        <div style={{padding:"0.7rem 1.1rem",
          background:dark?"linear-gradient(135deg,#1a0a02,#2e1508)":"linear-gradient(135deg,#fff8f0,#ffe8cc)",
          borderBottom:`1.5px solid ${pal.warm}25`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,
            color:pal.warmT,textTransform:"uppercase",letterSpacing:"0.08em",marginBottom:"0.2rem"}}>{tr(<>
            What is a common divisor?
          </>, <>Che cos'è un divisore comune?</>)}</div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:700,color:pal.ink}}>{tr(<>
            Take 48 and 18. List what divides each.
          </>, <>Prendi 48 e 18. Elenca che cosa divide ciascuno.</>)}</div>
        </div>
        <div className="kaus-cardx" style={{padding:"0.85rem 1.1rem",background:dark?"#0e0804":"#fffbf7"}}>
          <div style={{display:"flex",flexDirection:"column",gap:"0.55rem",marginBottom:"0.75rem"}}>
            {[[48,pal.warm],[18,pal.sage]].map(([n,col])=>{
              const divs=divisors(n)
              return<div key={n}>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,
                  color:TXT(col, dark),marginBottom:"0.3rem",textTransform:"uppercase",letterSpacing:"0.06em"}}>{tr(<>
                  divisors of {n}:
                </>, <>divisori di {n}:</>)}</div>
                <div style={{display:"flex",flexWrap:"wrap",gap:"0.25rem"}}>
                  {divs.map(d=>{
                    const isCommon=common.includes(d)
                    return<div key={d} style={{padding:"0.22rem 0.55rem",borderRadius:6,
                      background:isCommon?(dark?`${col}25`:`${col}12`):(dark?"rgba(255,255,255,0.05)":"rgba(0,0,0,0.04)"),
                      border:`1.5px solid ${isCommon?col+"60":pal.bdr}`,
                      fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",
                      fontWeight:isCommon?700:400,
                      color:TXT(isCommon?col:pal.ink2, dark)}}>
                      {d}
                    </div>
                  })}
                </div>
              </div>
            })}
          </div>
          <div style={{padding:"0.65rem 0.9rem",borderRadius:12,
            background:dark?`${pal.sage}14`:`${pal.sage}09`,
            borderLeft:`3px solid ${pal.sage}`,
            fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.75}}>{tr(<>
            The <strong style={{color:pal.sageT}}>highlighted</strong> numbers divide both 48 and 18.
            Common divisors: </>, <>I numeri <strong style={{color:pal.sageT}}>evidenziati</strong> dividono sia 48 sia 18. Divisori comuni: </>)}{common.join(", ")}{tr(<>.
            The largest of them, <strong style={{color:pal.sageT}}>{exGcd48_18}</strong>, is the GCD.
          </>, <>. Il più grande di loro, <strong style={{color:pal.sageT}}>{exGcd48_18}</strong>, è il MCD.</>)}</div>
        </div>
      </div>

      </>},
      {cue:tr("Check the one fact the whole method rests on", "Verifica l'unico fatto su cui poggia tutto il metodo"), node:<>
      {/* Step 2: verify Euclid's key insight yourself */}
      <div style={{borderRadius:12,overflow:"hidden",marginBottom:"0.7rem",
        border:`2px solid ${pal.viol}45`,
        boxShadow:dark?`0 4px 16px ${pal.viol}18`:`0 3px 12px ${pal.viol}10`}}>
        <div style={{padding:"0.7rem 1.1rem",
          background:dark?`${pal.viol}16`:`${pal.viol}09`,
          borderBottom:`1.5px solid ${pal.viol}25`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,
            color:pal.violT,textTransform:"uppercase",letterSpacing:"0.08em",marginBottom:"0.2rem"}}>{tr(<>
            Euclid’s key insight, tested by you
          </>, <>L'intuizione chiave di Euclide, verificata da te</>)}</div>
          {/* This recurrence IS Euclid's algorithm, the object the entire
              slide is built to make believable, so it sits above the body
              floor rather than at the size of the eyebrow above it. The a and
              b colouring is shared with the divisor grid and the verdict rows
              below. */}
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.4rem, 5.8vw, 2.1rem)",
            fontWeight:800,letterSpacing:"-0.02em",color:pal.ink,lineHeight:1.3,marginTop:"0.15rem"}}>{tr(<>
            gcd(<span style={{color:pal.warmT}}>a</span>, <span style={{color:pal.sageT}}>b</span>) = gcd(<span style={{color:pal.sageT}}>b</span>, <span style={{color:pal.warmT}}>a</span> mod <span style={{color:pal.sageT}}>b</span>)
          </>, <>MCD(<span style={{color:pal.warmT}}>a</span>, <span style={{color:pal.sageT}}>b</span>) = MCD(<span style={{color:pal.sageT}}>b</span>, <span style={{color:pal.warmT}}>a</span> mod <span style={{color:pal.sageT}}>b</span>)</>)}</div>
        </div>
        <div className="kaus-cardx" style={{padding:"0.9rem 1.1rem",background:dark?"#0a0806":"#fff",
          display:"flex",flexDirection:"column",gap:"0.6rem"}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.8}}>{tr(<>
            48 = 2×18 + 12, so Euclid’s move replaces (48, 18) with (18, 12).
            For each number below, check whether it divides the <strong style={{color:pal.warmT}}>old</strong> pair
            and the <strong style={{color:pal.sageT}}>new</strong> pair, and see if the verdicts ever disagree.
          </>, <>48 = 2×18 + 12, quindi la mossa di Euclide sostituisce (48, 18) con (18, 12). Per ogni numero qui sotto, controlla se divide la coppia <strong style={{color:pal.warmT}}>vecchia</strong> e quella <strong style={{color:pal.sageT}}>nuova</strong>, e guarda se i verdetti sono mai in disaccordo.</>)}</div>
          <div style={{display:"flex",gap:"0.3rem",flexWrap:"wrap"}}>
            {Array.from({length:12},(_,i)=>i+1).map(d=>{
              const tested=testedDivisors.has(d)
              // No disagree state: the two predicates agree for every d, by
              // the very theorem this row exists to demonstrate, so a red
              // branch here would be a colour nothing can ever paint.
              return<motion.button key={d} whileHover={{scale:1.08,y:-1}} whileTap={{scale:0.92}}
                onClick={()=>toggleTest(d)}
                style={{width:38,height:38,borderRadius:9,cursor:"pointer",
                  border:`1.5px solid ${tested?pal.viol:pal.bdr}`,
                  background:tested?(dark?`${pal.viol}22`:`${pal.viol}12`):(dark?"rgba(255,255,255,0.05)":"rgba(0,0,0,0.03)"),
                  fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700,
                  color:TXT(tested?pal.viol:pal.ink, dark)}}>
                {d}
              </motion.button>
            })}
          </div>
          {testedDivisors.size>0&&<div style={{display:"flex",flexDirection:"column",gap:"0.3rem"}}>
            {[...testedDivisors].sort((x,y)=>x-y).map(d=>{
              const oldC=(48%d===0)&&(18%d===0), newC=(18%d===0)&&(12%d===0)
              return<div key={d} style={{display:"flex",alignItems:"center",gap:"0.6rem",flexWrap:"wrap",
                padding:"0.4rem 0.7rem",borderRadius:6,
                background:dark?"rgba(255,255,255,0.03)":"rgba(0,0,0,0.02)",border:`1px solid ${pal.bdr}`}}>
                {tr(<><span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:800,color:pal.violT,minWidth:36}}>d={d}</span>
                <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink2}}>
                  divides (48,18)? <strong style={{color:TXT(oldC?pal.sageT:"#c04030", dark)}}>{oldC?"yes":"no"}</strong>{"  ·  "}
                  divides (18,12)? <strong style={{color:TXT(newC?pal.sageT:"#c04030", dark)}}>{newC?"yes":"no"}</strong>
                </span></>, <><span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:800,color:pal.violT,minWidth:36}}>d={d}</span><span style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink2}}>divide (48,18)? <strong style={{color:TXT(oldC?pal.sageT:"#c04030", dark)}}>{oldC?"yes":"no"}</strong> · divide (18,12)? <strong style={{color:TXT(newC?pal.sageT:"#c04030", dark)}}>{newC?"yes":"no"}</strong></span></>)}
              </div>
            })}
          </div>}
          {testedDivisors.size>=5&&<motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
            style={{padding:"0.65rem 0.9rem",borderRadius:12,
            background:dark?`${pal.viol}18`:`${pal.viol}0b`,border:`2px solid ${pal.viol}45`,
            fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,color:pal.violT,lineHeight:1.65}}>
            {/* Not a ternary: the two predicates agree on every d the row
                offers, 1 to 12, so the "keep tapping" branch could never
                appear and the panel implied it might. The invariant is
                stated instead. */}{tr(<>
            Every one of them agrees, and you will not find one that does not: that is the claim,
            not a coincidence.
            </>, <>Sono tutti d'accordo, e non ne troverai uno che non lo sia: questa è l'affermazione, non una coincidenza.</>)}{/* One beat per line: the two directions of the divisibility
                argument, the conclusion about shared divisors, and the
                generalisation to any a and b, with the line the whole slide
                lands on given the weight. */}
            <div style={{display:"flex",flexDirection:"column",gap:"0.45rem",marginTop:"0.45rem"}}>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:400,
                color:pal.ink,lineHeight:1.72}}>{tr(<>
                Not a coincidence: since 12 = 48 − 2×18, <strong style={{color:pal.sageT}}>any d dividing both 48 and 18 must divide
                that combination of them too</strong>, and (running the same equation the other way) any d dividing
                18 and 12 must divide 2×18+12 = 48.
              </>, <>Non è una coincidenza: dato che 12 = 48 − 2×18, <strong style={{color:pal.sageT}}>ogni d che divide sia 48 sia 18 deve dividere anche quella loro combinazione</strong>, e (facendo girare la stessa equazione al contrario) ogni d che divide 18 e 12 deve dividere 2×18+12 = 48.</>)}</div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:400,
                color:pal.ink,lineHeight:1.72}}>{tr(<>
                (48, 18) and (18, 12) always share exactly the same divisors, so the same GCD.
              </>, <>(48, 18) e (18, 12) hanno sempre esattamente gli stessi divisori, quindi lo stesso MCD.</>)}</div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,
                color:pal.ink,lineHeight:1.65}}>{tr(<>
                This holds for any a and b: replace (a, b) with (b, a mod b),
                GCD never changes. That’s the entire algorithm.
              </>, <>Vale per qualunque a e b: sostituisci (a, b) con (b, a mod b), e il MCD non cambia mai. Questo è tutto l'algoritmo.</>)}</div>
            </div>
          </motion.div>}
        </div>
      </div>

      </>},
      {cue:tr("And why it always finishes", "E perché finisce sempre"), node:<>
      {/* Step 3: why it terminates */}
      <div style={{borderRadius:12,overflow:"hidden",marginBottom:"0.85rem",
        border:`2px solid ${pal.sage}45`}}>
        <div style={{padding:"0.7rem 1.1rem",
          background:dark?`${pal.sage}16`:`${pal.sage}09`,
          borderBottom:`1.5px solid ${pal.sage}25`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,
            color:pal.sageT,textTransform:"uppercase",letterSpacing:"0.08em",marginBottom:"0.2rem"}}>{tr(<>
            Why it terminates
          </>, <>Perché termina</>)}</div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:700,color:pal.ink}}>{tr(<>
            The remainder is always strictly smaller than the divisor.
          </>, <>Il resto è sempre strettamente più piccolo del divisore.</>)}</div>
        </div>
        <div className="kaus-cardx" style={{padding:"0.9rem 1.1rem",background:dark?"#0a0806":"#fff",
          display:"flex",flexDirection:"column",gap:"0.5rem"}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.82}}>{tr(<>
            When you compute <strong style={{fontFamily:"'DM Mono',monospace"}}>a = q×b + r</strong>,
            the remainder <strong style={{color:pal.warmT}}>r</strong> is by definition less than <strong style={{color:pal.sageT}}>b</strong>,
            that’s what <i>remainder</i> means.
            So after each step the second number becomes the old remainder, which was smaller.
          </>, <>Quando calcoli <strong style={{fontFamily:"'DM Mono',monospace"}}>a = q×b + r</strong>, il resto <strong style={{color:pal.warmT}}>r</strong> è per definizione minore di <strong style={{color:pal.sageT}}>b</strong>, è questo che vuol dire <i>resto</i>. Quindi dopo ogni passo il secondo numero diventa il vecchio resto, che era più piccolo.</>)}</div>
          {/* Visual sequence */}
          <div style={{display:"flex",alignItems:"center",gap:"0.4rem",flexWrap:"wrap",
            padding:"0.6rem 0.8rem",borderRadius:12,
            background:dark?"rgba(255,255,255,0.03)":"rgba(0,0,0,0.02)",
            border:`1px solid ${pal.bdr}`}}>
            {[48,18,12,6,0].map((n,i)=>(
              <div key={i} style={{display:"flex",alignItems:"center",gap:"0.4rem"}}>
                <div style={{padding:"0.28rem 0.65rem",borderRadius:6,
                  background:n===0?(dark?"rgba(255,255,255,0.05)":"rgba(0,0,0,0.04)"):
                    i===0?(dark?`${pal.warm}20`:`${pal.warm}0d`):(dark?`${pal.sage}18`:`${pal.sage}0b`),
                  border:`1.5px solid ${n===0?pal.bdr:i===0?pal.warm+"50":pal.sage+"50"}`,
                  fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,
                  // Reaching 0 is the event the whole algorithm is aiming
                  // at, so the last chip was the one number you could not
                  // read. It stays neutral against the coloured steps, but
                  // legible.
                  color:TXT(n===0?pal.ink2:i===0?pal.warmT:pal.sageT, dark)}}>
                  {n}
                </div>
                {/* These arrows are not decoration: each one says "this
                    remainder becomes the next divisor". Drawn in the border
                    colour the chain read as a loose list of numbers instead
                    of a process, so they take the secondary ink. */}
                {i<4&&<span style={{color:pal.ink2,fontSize:"1.12rem"}}>→</span>}
              </div>
            ))}
            {tr(<><span style={{fontFamily:"'Fraunces',serif",fontSize:"1.12rem",color:pal.ink2,marginLeft:"0.3rem"}}>
              strictly decreasing
            </span></>, <><span style={{fontFamily:"'Fraunces',serif",fontSize:"1.12rem",color:pal.ink2,marginLeft:"0.3rem"}}>strettamente decrescente</span></>)}
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.82}}>{tr(<>
            A sequence of non-negative integers that strictly decreases must reach 0 in finite steps.
            When it reaches 0: <strong style={{fontFamily:"'DM Mono',monospace"}}>gcd(6, 0) = 6</strong>, because 6 divides itself and every number divides 0.
          </>, <>Una successione di interi non negativi strettamente decrescente deve arrivare a 0 in un numero finito di passi. Quando arriva a 0: <strong style={{fontFamily:"'DM Mono',monospace"}}>MCD(6, 0) = 6</strong>, perché 6 divide se stesso e ogni numero divide 0.</>)}</div>
          <div style={{padding:"0.6rem 0.85rem",borderRadius:12,
            background:dark?`${pal.sage}14`:`${pal.sage}09`,
            borderLeft:`3px solid ${pal.sage}`,
            fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,
            color:pal.sageT,lineHeight:1.6}}>{tr(<>
            Always terminates. GCD never changes. Runs in O(log min(a,b)) steps.
            Worst case: consecutive Fibonacci numbers, for example 89 and 55.
          </>, <>Termina sempre. Il MCD non cambia mai. Gira in O(log min(a,b)) passi. Caso peggiore: numeri di Fibonacci consecutivi, per esempio 89 e 55.</>)}</div>
          {/* The speed is the claim the rest of the chapter leans on (300
              digits in a few hundred steps, "finding d is Euclid run
              backwards and takes no time at all"), and it was the one thing
              on this card handed over rather than argued. */}
          {/* THE ARGUMENT WAS ONE PARAGRAPH CARRYING A CLAIM, TWO CASES AND A
              CONCLUSION. Nine lines run together, and a reader has to hold
              both cases in their head while the sentence keeps going. It is
              four short pieces, so it is four short pieces. */}
          <div style={{marginTop:"0.6rem",fontFamily:"'Fraunces',serif",fontSize:"1.24rem",
            color:pal.ink,lineHeight:1.7}}>{tr(<>
            And it shrinks <b>fast</b>, not merely steadily, which is a different claim and the
            one that matters. Take two steps at once:
          </>, <>E si restringe <b>in fretta</b>, non solo con costanza, che è un'affermazione diversa ed è quella che conta. Fai due passi alla volta:</>)}</div>
          <div style={{display:"grid",gap:"0.5rem",marginTop:"0.6rem",
            gridTemplateColumns:"repeat(auto-fit,minmax(min(240px,100%),1fr))"}}>
            {[["a mod b ≤ b/2",tr("the smaller number has already halved", "il numero più piccolo si è già dimezzato")],
              ["a mod b > b/2",tr("the next remainder is b − (a mod b), which is below b/2, so it halves on the step after", "il resto successivo è b − (a mod b), che sta sotto b/2, quindi si dimezza al passo dopo")]].map(([c,w])=>(
              <div key={c} style={{borderRadius:12,padding:"0.72rem 0.9rem",
                border:`2px solid ${pal.sage}55`,
                background:dark?`${pal.sage}12`:`${pal.sage}08`}}>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.16rem",fontWeight:800,
                  color:TXT(pal.sageT, dark),marginBottom:"0.25rem"}}>{c}</div>
                <div style={{fontSize:"1.12rem",color:pal.ink,lineHeight:1.6}}>{w}</div>
              </div>
            ))}
          </div>
          <div style={{marginTop:"0.6rem",fontFamily:"'Fraunces',serif",fontSize:"1.24rem",
            color:pal.ink,lineHeight:1.7}}>{tr(<>
            Either way, two steps at most halve the smaller number. So the number of steps goes
            with the number of <strong>digits</strong>, not with the size, which is why a
            300-digit pair takes hundreds of steps and not 10³⁰⁰.
          </>, <>In entrambi i casi, al massimo due passi dimezzano il numero più piccolo. Quindi il numero di passi va con il numero di <strong>cifre</strong>, non con la grandezza, ed è per questo che una coppia di 300 cifre richiede centinaia di passi e non 10³⁰⁰.</>)}</div>
        </div>
      </div>

      <motion.button whileHover={{scale:1.03,y:-1}} whileTap={{scale:0.96}}
        onClick={()=>{setPhase(1);setTimeout(()=>tabRef.current?.scrollIntoView({behavior:"instant",block:"start"}),50)}}
        style={{width:"100%",padding:"0.7rem",borderRadius:12,border:"none",
          background:pal.warmF,color:"#fff",cursor:"pointer",
          fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700,
          boxShadow:`0 4px 16px ${pal.warm}50`,marginBottom:"0.85rem"}}>{tr(<>
        now run it on any two numbers →
      </>, <>ora fallo girare su due numeri qualsiasi →</>)}</motion.button>
      </>},
      ]}/>
    </motion.div>}

    {/* PHASE 1: Algorithm in action */}
    {phase===1&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}>

      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
        lineHeight:1.8,marginBottom:"0.75rem"}}>{tr(<>
        Throw away the bigger number, keep the smaller, and shove the remainder in behind it.{" "}
        <strong style={{color:pal.warmT}}>The pair shrinks every step</strong>. When the remainder hits 0, stop. That is the algorithm.
      </>, <>Butta via il numero più grande, tieni il più piccolo, e infilaci dietro il resto. <strong style={{color:pal.warmT}}>La coppia si restringe a ogni passo</strong>. Quando il resto arriva a 0, fermati. Questo è l'algoritmo.</>)}</div>

      {/* Inputs: capped at 4 digits. A grid item defaults to min-width:auto,
          and an input's intrinsic width is about twenty characters, so
          without minWidth:0 these two refuse to shrink and push the page
          760px wide on a phone. */}
      <div style={{display:"grid",gridTemplateColumns:"1fr auto 1fr",gap:"0.5rem",
        alignItems:"center",marginBottom:"0.35rem"}}>
        <input value={aIn} aria-label={tr("The first number", "Il primo numero")}
          onChange={e=>{const raw=e.target.value.replace(/\D/g,"").slice(0,4);setAIn(raw)}}
          onKeyDown={e=>{if(e.key==="Enter")s3Submit()}}
          inputMode="numeric" maxLength={4}
          style={{padding:"0.7rem",borderRadius:12,border:`2px solid ${pal.warm}50`,
            background:dark?"#120a04":"#fff",color:pal.ink,minWidth:0,width:"100%",
            fontFamily:"'DM Mono',monospace",fontSize:"1.5rem",fontWeight:700,
            outline:"none",textAlign:"center"}}/>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
          color:pal.ink2,textAlign:"center"}}>{tr(<>gcd</>, <>MCD</>)}</div>
        <input value={bIn} aria-label={tr("The second number", "Il secondo numero")}
          onChange={e=>{const raw=e.target.value.replace(/\D/g,"").slice(0,4);setBIn(raw)}}
          onKeyDown={e=>{if(e.key==="Enter")s3Submit()}}
          inputMode="numeric" maxLength={4}
          style={{padding:"0.7rem",borderRadius:12,border:`2px solid ${pal.warm}50`,
            background:dark?"#120a04":"#fff",color:pal.ink,minWidth:0,width:"100%",
            fontFamily:"'DM Mono',monospace",fontSize:"1.5rem",fontWeight:700,
            outline:"none",textAlign:"center"}}/>
      </div>
      <div style={{display:"flex",justifyContent:"center",marginBottom:"0.35rem"}}>
        <motion.button whileHover={{scale:1.06,y:-1}} whileTap={{scale:0.93}}
          onClick={()=>s3Submit()}
          style={{padding:"0.5rem 1.4rem",borderRadius:12,border:"none",cursor:"pointer",
            background:pal.warmF,color:"#fff",
            fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,
            boxShadow:`0 3px 12px ${pal.warm}50`}}>{tr(<>
          calculate →
        </>, <>calcola →</>)}</motion.button>
      </div>
      {/* Annotations sit at 1.05rem, the floor for anything a learner is
          meant to read. Several of them carry real content rather than
          decoration. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.12rem",color:pal.ink2,
        textAlign:"center",marginBottom:"0.85rem",fontStyle:"italic"}}>{tr(<>
        try pairs like 48 & 18, 252 & 105, or 89 & 55 (Fibonacci, the worst case)
      </>, <>prova coppie come 48 e 18, 252 e 105, o 89 e 55 (Fibonacci, il caso peggiore)</>)}</div>

      {/* Steps */}
      <div style={{borderRadius:12,overflow:"hidden",marginBottom:"0.75rem",
        border:`2px solid ${pal.warm}40`}}>
        <div style={{padding:"0.65rem 1rem",
          background:dark?`${pal.warm}14`:`${pal.warm}09`,
          borderBottom:`1.5px solid ${pal.warm}25`,
          display:"flex",justifyContent:"space-between",alignItems:"center"}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,color:pal.warmT}}>{tr(<>
            gcd({a}, {b})
          </>, <>MCD({a}, {b})</>)}</div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",color:pal.ink2}}>
            {step<0?tr("guess to begin", "indovina per cominciare"):step<steps.length-1?tr(`step ${step+1} of ${steps.length}`, `passo ${step+1} di ${steps.length}`):tr("complete", "completato")}
          </div>
        </div>
        <div style={{padding:"0.85rem 1rem",background:dark?"#0a0806":"#fff"}}>

          {step<0&&<div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
            color:pal.ink,lineHeight:1.75,marginBottom:"0.65rem",fontStyle:"italic"}}>
            {/* THE SAME SENTENCE, TWICE ON ONE SLIDE. The paragraph above the
                playground already says that the obvious route is to list every
                divisor and that Euclid never lists one, so this lead-in was
                arguing a point the reader had read a screen earlier. It says
                the one thing the playground needs instead: which two numbers
                are in it. */}{tr(<>
            The two numbers are {a} and {b}, and you want the largest that divides
            both. Watch what he does instead of looking for it.
          </>, <>I due numeri sono {a} e {b}, e vuoi il più grande che li divide entrambi. Guarda che cosa fa lui invece di cercarlo.</>)}</div>}

          <div style={{display:"flex",flexDirection:"column",gap:"0.55rem",marginBottom:"0.65rem"}}>
            {steps.map(({a:sa,b:sb,q,r},i)=>{
              if(i>step) return null
              const isDone=r===0
              const isActive=i===step
              return<motion.div key={i}
                initial={{opacity:0,y:-8}} animate={{opacity:1,y:0}}
                style={{borderRadius:12,overflow:"hidden",
                  border:`2px solid ${isDone?pal.sage:isActive?pal.warm:pal.bdr}40`,
                  boxShadow:isActive?`0 4px 14px ${pal.warm}28`:isDone?`0 4px 14px ${pal.sage}22`:"none"}}>

                {/* Equation */}
                <div style={{padding:"0.6rem 0.9rem",
                  background:isDone?(dark?`${pal.sage}12`:`${pal.sage}08`):isActive?(dark?`${pal.warm}12`:`${pal.warm}07`):(dark?"rgba(255,255,255,0.02)":"rgba(0,0,0,0.02)"),
                  borderBottom:`1px solid ${isDone?pal.sage:isActive?pal.warm:pal.bdr}25`,
                  fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:700,
                  color:TXT(isDone?pal.sageT:isActive?pal.warmT:pal.ink, dark)}}>
                  {sa} = {q} × {sb} + <span style={{fontSize:"1.2rem",color:TXT(isDone?pal.sageT:pal.warmT, dark)}}>{r}</span>
                </div>

                {/* What this means */}
                <div style={{padding:"0.6rem 0.9rem",background:dark?"rgba(0,0,0,0.12)":"#fff",
                  display:"flex",flexDirection:"column",gap:"0.3rem"}}>

                  {isDone?<>
                    <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
                      color:pal.ink,lineHeight:1.78}}>{tr(<>
                      The remainder is <strong style={{color:pal.sageT}}>0</strong>.
                      That means {sb} divides {sa} exactly, so {sb} is a common divisor of both.
                    </>, <>Il resto è <strong style={{color:pal.sageT}}>0</strong>. Vuol dire che {sb} divide {sa} esattamente, quindi {sb} è un divisore comune di entrambi.</>)}</div>
                    <div style={{padding:"0.4rem 0.7rem",borderRadius:6,
                      background:dark?`${pal.sage}14`:`${pal.sage}09`,
                      borderLeft:`3px solid ${pal.sage}`,
                      fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.72}}>{tr(<>
                      And since every step preserved the GCD,{" "}
                      <strong style={{color:pal.sageT}}>{sb}</strong>{" "}
                      is the GCD of the original pair ({a}, {b}).
                    </>, <>E siccome ogni passo ha conservato il MCD, <strong style={{color:pal.sageT}}>{sb}</strong> è il MCD della coppia di partenza ({a}, {b}).</>)}</div>
                  </>:<>
                    <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
                      color:pal.ink,lineHeight:1.78}}>
                      {tr(<>{sa} doesn’t divide evenly by {sb}, leaving a remainder of{" "}
                      <strong style={{color:pal.warmT}}>{r}</strong>.
                      This means {sb} is <em>not</em> a divisor of {sa}.
                      But any common divisor of ({sa}, {sb}) must also divide {r}.
                    </>, <>{sa} non è divisibile esattamente per {sb}, e lascia resto <strong style={{color:pal.warmT}}>{r}</strong>. Vuol dire che {sb} <em>non</em> è un divisore di {sa}. Ma ogni divisore comune di ({sa}, {sb}) deve dividere anche {r}.</>)}</div>
                    <div style={{padding:"0.4rem 0.7rem",borderRadius:6,
                      background:dark?`${pal.warm}10`:`${pal.warm}07`,
                      borderLeft:`3px solid ${pal.warm}`,
                      fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.72}}>{tr(<>
                      So gcd({sa}, {sb}) = gcd({sb}, <strong style={{color:pal.warmT}}>{r}</strong>).
                      Same GCD, smaller numbers. New problem: gcd({sb}, {r}).
                    </>, <>Quindi MCD({sa}, {sb}) = MCD({sb}, <strong style={{color:pal.warmT}}>{r}</strong>). Stesso MCD, numeri più piccoli. Nuovo problema: MCD({sb}, {r}).</>)}</div>
                  </>}
                </div>
              </motion.div>
            })}
          </div>

          {/* GCD result */}
          {step>=steps.length-1&&<motion.div
            initial={{opacity:0,scale:0.92}} animate={{opacity:1,scale:1}}
            style={{padding:"0.85rem 1rem",borderRadius:12,marginBottom:"0.6rem",
              background:dark?`${pal.sage}18`:`${pal.sage}0c`,
              border:`2px solid ${pal.sage}55`,
              display:"flex",alignItems:"center",gap:"1rem"}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"clamp(1.75rem,7.2vw,2.3rem)",
              fontWeight:700,color:pal.sageT,lineHeight:1,flexShrink:0}}>{gcd}</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
              color:pal.ink,lineHeight:1.75}}>
              {tr(<><strong style={{color:pal.sageT}}>gcd({a}, {b}) = {gcd}</strong>.{" "}
              Every common divisor of {a} and {b} divides {gcd}.
              And {gcd} itself divides both.
              </>, <><strong style={{color:pal.sageT}}>MCD({a}, {b}) = {gcd}</strong>. Ogni divisore comune di {a} e {b} divide {gcd}. E {gcd} stesso li divide entrambi.</>)}{steps.length<=3&&tr(" Found in just "+steps.length+" step"+(steps.length!==1?"s":"")+".", " Trovato in appena "+steps.length+(steps.length!==1?" passi":" passo")+".")}
              {steps.length>3&&tr(" Took "+steps.length+" steps. Try Fibonacci numbers for a longer chain.", " Ci sono voluti "+steps.length+" passi. Prova i numeri di Fibonacci per una catena più lunga.")}
            </div>
          </motion.div>}

          {pendingStep&&<div style={{marginTop:"0.3rem"}}>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.7,marginBottom:"0.5rem"}}>
              {tr(<>{pendingStep.a} ÷ {pendingStep.b}, what’s the remainder?
            </>, <>{pendingStep.a} ÷ {pendingStep.b}, qual è il resto?</>)}</div>
            {pendingOptions?<div style={{display:"flex",gap:"0.5rem",flexWrap:"wrap"}}>
              {pendingOptions.map(opt=>{
                const wrong=stepGuess===opt
                return<motion.button key={opt}
                  animate={wrong?{x:[0,-5,5,-5,0]}:{}}
                  whileHover={{scale:1.06,y:-1}} whileTap={{scale:0.93}}
                  onClick={()=>pickStepAnswer(opt,pendingStep.r)}
                  style={{padding:"0.55rem 1.1rem",borderRadius:12,cursor:"pointer",
                    border:`1.5px solid ${wrong?"#c04030":pal.warm+"50"}`,
                    background:wrong?"rgba(192,64,48,0.15)":(dark?"rgba(255,255,255,0.06)":"rgba(0,0,0,0.04)"),
                    fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:700,
                    color:TXT(wrong?"#c04030":pal.ink, dark)}}>
                  {opt}
                </motion.button>
              })}
            </div>:<motion.button whileHover={{scale:1.04,y:-1}} whileTap={{scale:0.95}}
              onClick={()=>pickStepAnswer(pendingStep.r,pendingStep.r)}
              style={{padding:"0.62rem 1.2rem",borderRadius:12,border:"none",cursor:"pointer",
                background:pal.warmF,color:"#fff",fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700,
                boxShadow:`0 3px 12px ${pal.warm}50`}}>{tr(<>
              reveal →
            </>, <>mostra →</>)}</motion.button>}
          </div>}

          <div style={{display:"flex",gap:"0.5rem",marginTop:"0.6rem"}}>
            {step>=0&&<motion.button whileHover={{scale:1.08,rotate:-25,color:pal.warmT,borderColor:pal.warm}} whileTap={{scale:0.95}} onClick={()=>{setStep(-1);setStepGuess(null)}}
              style={{padding:"0.62rem 0.9rem",borderRadius:12,
                border:`1.5px solid ${pal.bdr}`,background:"none",cursor:"pointer",
                fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",color:pal.ink2,transition:"color 0.15s,border-color 0.15s"}}>{tr(<>
              ↺ restart
            </>, <>↺ ricomincia</>)}</motion.button>}
          </div>
        </div>
      </div>
    </motion.div>}
    {/* Flavour `listen`: the termination argument is stated in full in the
        "Why it terminates" card above, so this is checking whether it was
        read as reasoning or skimmed as reassurance. */}
    {/* The bridge used to name a part by position, say what that part would
        show, and assume the reader had already worked it. One run against
        every run is the whole gap the question is about, and neither side of
        it needs a run to have happened. */}
    <MCQ dark={dark} topic={tr("Why it has to stop", "Perché deve fermarsi")} flavour="listen"
      coachTip={tr("How many steps it takes, and that it cannot run forever, are two different claims. Only one is visible in a single turn.", "Quanti passi servono, e il fatto che non possa andare avanti per sempre, sono due affermazioni diverse. Solo una si vede in un giro solo.")}
      q={<>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"2rem",fontWeight:800,
          color:pal.warmT,lineHeight:1.35,marginBottom:"0.5rem",textAlign:"center",
          wordBreak:"break-word"}}>{tr(<>
          gcd(a, b) → gcd(b, a mod b) → …
        </>, <>MCD(a, b) → MCD(b, a mod b) → …</>)}</div>
        <div style={{fontSize:"1.3rem",fontWeight:700,color:pal.ink,lineHeight:1.5,textAlign:"center"}}>{tr(<>
          Why must this chain <b style={{color:pal.warmT}}>always</b> stop, for every
          pair of numbers you could ever feed it?
        </>, <>Perché questa catena deve <b style={{color:pal.warmT}}>sempre</b> fermarsi, per ogni coppia di numeri che potresti darle?</>)}</div>
      </>}
      options={[
        tr("Because a mod b < b, so the second number strictly decreases", "Perché a mod b < b, quindi il secondo numero decresce strettamente"),
        tr("Because GCD is always found within log₂(n) steps regardless", "Perché il MCD si trova sempre entro log₂(n) passi comunque"),
        tr("Because Euclid proved it terminates by showing the numbers are bounded", "Perché Euclide dimostrò che termina mostrando che i numeri sono limitati"),
      ]}
      wrongNotes={[
        null,
        tr("How MANY steps it takes is a different claim and needs its own proof. What stops the chain is that one of the two numbers is strictly smaller every round.", "QUANTI passi servono è un'altra affermazione e ha bisogno di una sua dimostrazione. Quello che ferma la catena è che uno dei due numeri è strettamente più piccolo a ogni giro."),
        tr("Bounded is not enough on its own: a sequence can stay bounded and never stop. What settles it is three things at once, whole numbers, never negative, strictly smaller each round.", "Limitato da solo non basta: una successione può restare limitata e non fermarsi mai. A decidere sono tre cose insieme: numeri interi, mai negativi, strettamente più piccoli a ogni giro."),
      ]}
      correct={0}
      explanation={<>
        <ExSteps dark={dark} accent={pal.warm} steps={[
          <>{tr(<>a mod b is always strictly less than b, by the definition of a remainder. So the second argument <strong>strictly decreases</strong> at every step.</>, <>a mod b è sempre strettamente minore di b, per definizione di resto. Quindi il secondo argomento <strong>decresce strettamente</strong> a ogni passo.</>)}</>,
          <>{tr(<>It is a whole number and never negative, and there is nowhere below <strong>0</strong> for it to go, so it has to arrive there.</>, <>È un numero intero e mai negativo, e sotto lo <strong>0</strong> non ha dove andare, quindi deve arrivarci.</>)}</>,
          <>{tr(<>When it does, gcd(a, 0) = a, and you are finished.</>, <>Quando ci arriva, MCD(a, 0) = a, e hai finito.</>)}</>,
        ]}/>
      </>}
      takeaway={<>{tr(<>Whole number, never negative, smaller every round. Nothing with all three can run forever, and that single line proves termination for a whole family of algorithms, not just this one.</>, <>Numero intero, mai negativo, più piccolo a ogni giro. Niente che abbia tutte e tre le cose può andare avanti per sempre, e quella sola riga dimostra la terminazione per un'intera famiglia di algoritmi, non solo per questo.</>)}</>}
      hint={tr("Ignore the gcd. Watch the second slot and nothing else. It is a whole number, it is never negative, and every step makes it smaller. How long can something do all three of those at once?", "Lascia stare il MCD. Guarda il secondo posto e nient'altro. È un numero intero, non è mai negativo, e ogni passo lo rende più piccolo. Per quanto tempo qualcosa può fare tutte e tre le cose insieme?")}
      onAnswer={v=>{if(v){pi.clearWrong();setAns(true)}else{pi.bumpWrong(tr("Bounded is not the same as finishing. A pair of numbers can stay under 100 forever and still cycle round, so a bound alone ends nothing.", "Limitato non vuol dire che finisce. Una coppia di numeri può restare sotto 100 per sempre e girare comunque in tondo, quindi un limite da solo non chiude niente."))}}}
    />

    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div className="kaus-cardx" style={{padding:"1rem 1.1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.11)",
        border:`1.5px solid ${pal.sage}`}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:800,
          color:pal.ink,lineHeight:1.4,marginBottom:"0.35rem"}}>{tr(<>
          Two claims, and the algorithm is nothing but the two of them.
        </>, <>Due affermazioni, e l'algoritmo non è altro che loro due.</>)}</div>
        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75,marginBottom:"0.4rem"}}>
          {tr(<><b style={{color:pal.sageT,fontWeight:800}}>It is correct</b> because every
          common divisor of (a,b) is also a common divisor of (b, a mod b), so
          replacing the pair never changes the answer.
        </>, <><b style={{color:pal.sageT,fontWeight:800}}>È corretto</b> perché ogni divisore comune di (a,b) è anche un divisore comune di (b, a mod b), quindi sostituire la coppia non cambia mai la risposta.</>)}</div>
        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75}}>
          {tr(<><b style={{color:pal.sageT,fontWeight:800}}>It finishes</b> because a mod b
          is always smaller than b. And it finishes fast: the number of steps grows
          like the number of digits, not like the numbers themselves, which is the
          only reason this works on cryptographic sizes.
        </>, <><b style={{color:pal.sageT,fontWeight:800}}>Finisce</b> perché a mod b è sempre più piccolo di b. E finisce in fretta: il numero di passi cresce come il numero di cifre, non come i numeri stessi, che è l'unico motivo per cui funziona alle grandezze della crittografia.</>)}</div>
      </div>
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label={tr("gcd(a,b)=gcd(b,a mod b) · no factoring anywhere · shrinks every step, so it must stop · O(log n)", "MCD(a,b)=MCD(b,a mod b) · nessuna scomposizione da nessuna parte · si restringe a ogni passo, quindi deve fermarsi · O(log n)")}/>
      <Next dark={dark} onClick={next} label={tr("Arithmetic on a clock face →", "Aritmetica sul quadrante di un orologio →")}/>
    </motion.div>}
  </>
}

function NT_S4({next,dark}){
  const pal=P(dark)
  const[phase,setPhase]=useState(0)
  const[gutGuess,setGutGuess]=useState(null)
  // The gut guess IS this slide's question, and it reported nothing, which
  // left a SlideVerdict mounted below that could never render.
  const gutTally=useSlideTallies()
  // Coach Pi's reaction for the "your turn first" guess challenge below, in
  // its own feedback panel separate from the closing MCQ, so it needs its own
  // reaction state. This slide is the one place in the module that mounts TWO
  // questions answered in sequence, and both are handed ONE shared
  // anti-repeat ref pair: a private ref stops a question repeating itself but
  // never stops two siblings landing on the identical reaction line back to
  // back.
  const[gutReaction,setGutReaction]=useState("")
  const sharedCorrectMsgRef=useRef(-1)
  const sharedWrongMsgRef=useRef(-1)
  const[revealSteps,setRevealSteps]=useState(0)
  const[dayInput,setDayInput]=useState(100)
  const[dayStr,setDayStr]=useState("100")
  const[base,setBase]=useState(3)
  const[prime,setPrime]=useState(7)
  const[fermatRevealed,setFermatRevealed]=useState(false)
  const tabRef=useRef(null)
  function s4DaySubmit(){const v=parseInt(dayStr.replace(/\D/g,''));if(!isNaN(v)){setDayInput(v)}}
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",9000)},[])

  const GUT_OPTIONS=[1,2,4]
  // A line for each wrong guess. The three steps below are the teaching, and
  // they are the same three whichever button was pressed: these say what the
  // pressed one assumed. The powers of 2 come home to 1 every third step, so
  // where 100 lands in that cycle is the whole question.
  const GUT_NOTES={1:tr("1 is where the cycle comes home, and it does that at every third power: 2³, 2⁶, 2⁹. 100 is not a multiple of 3, it is 99 with one more step on top.", "1 è dove il ciclo torna a casa, e lo fa a ogni terza potenza: 2³, 2⁶, 2⁹. 100 non è un multiplo di 3, è 99 con un passo in più sopra."),
                   4:tr("4 is 2², two steps into the cycle. Divide 100 by 3 and the remainder is 1, so it lands one step in rather than two.", "4 è 2², due passi dentro il ciclo. Dividi 100 per 3 e il resto è 1, quindi arriva un passo dentro, non due.")}
  const GUT_ANSWER=2

  const DAYS=["Mon","Tue","Wed","Thu","Fri","Sat","Sun"]
  const DAYS_SHOW=tr(DAYS, ["Lun","Mar","Mer","Gio","Ven","Sab","Dom"])
  const DAY_FULL=tr({Mon:"Monday",Tue:"Tuesday",Wed:"Wednesday",Thu:"Thursday",Fri:"Friday",Sat:"Saturday",Sun:"Sunday"}, {Mon:"lunedì",Tue:"martedì",Wed:"mercoledì",Thu:"giovedì",Fri:"venerdì",Sat:"sabato",Sun:"domenica"})
  const resultDay=(0+dayInput)%7
  const clockPositions=Array.from({length:7},(_,i)=>i)

  const fermatSteps=Array.from({length:prime},(_,i)=>i+1).map(exp=>{
    let r=1; for(let j=0;j<exp;j++) r=(r*base)%prime
    return{exp,value:r}
  })

  function modPow(b,e,m){let r=1;b=b%m;while(e>0){if(e%2===1)r=(r*b)%m;e=Math.floor(e/2);b=(b*b)%m}return r}
  // Fermat's hypothesis, live: a=5 with p=5 is reachable from the two button
  // rows below and is the one pair on this slide the theorem excludes.
  const fermatHolds=base%prime!==0
  const BIG=1000000
  const fermatExp=prime-1
  const quotient=Math.floor(BIG/fermatExp)
  const rem2=BIG%fermatExp

  return<>
    <SlideIntro dark={dark} beats={[
      {mood:"thinking",eyebrow:"Coach Pi",
       text:tr("Fermat scribbled this one down as a throwaway and never bothered proving it. It is still standing.", "Fermat l'ha buttata giù come un'annotazione di passaggio e non si è mai preso la briga di dimostrarla. È ancora in piedi.")},
    ]}/>
    {/* HEADER */}
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}}>
      <div className="kaus-eyebrow" style={{display:"flex",alignItems:"center",gap:"0.55rem",marginBottom:"1.3rem"}}>
        <div style={{width:"20px",height:"3px",borderRadius:"2px",background:pal.warm,flexShrink:0}}/>
        {/* THE SLIDE WAS CALLED "MODULAR ARITHMETIC" AND IT IS NOT WHERE
            MODULAR ARITHMETIC ARRIVES. The clock, the ≡ sign and the two
            rules are all on the divisibility slide, two pages back, where
            the digit proof needed them, and that page says so out loud:
            "start here, everything else follows". A reader who has been
            through it and then meets a page headed with the name of the
            thing they already have reads the chapter as a list of topics
            rather than a path. This page is what the clock BUYS: powers
            too big to write, and the theorem that makes them cheap. */}
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700,
          color:pal.warmT,textTransform:"uppercase",letterSpacing:"0.1em"}}>{tr(<>
          Powers on the clock
        </>, <>Potenze sull'orologio</>)}</div>
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.82rem",fontWeight:800,letterSpacing:"-0.015em",
        color:pal.ink,lineHeight:1.2,marginBottom:"0.65rem"}}>{tr(<>
        Nobody ever computes 2<sup>100</sup>.<br/>
        <span style={{color:pal.warmT}}>You only need to know where it lands.</span></>, <>Nessuno calcola mai 2<sup>100</sup>.<br/><span style={{color:pal.warmT}}>Ti basta sapere dove arriva.</span></>)}
      </div>
      {/* The impossible-looking quantity is the hero, and the paragraph
          around it splits into two short lines: what it asks, and why it
          looks impossible. */}
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"clamp(1.75rem,7.2vw,2.3rem)",fontWeight:800,
        color:pal.warmT,lineHeight:1.2,marginBottom:"0.5rem",textAlign:"center"}}>{tr(<>
        2<sup>100</sup> mod 7
      </>, <>2<sup>100</sup> mod 7</>)}</div>
      {/* THE THREAD: one quiet line saying where the reader has just come from.
          Every chapter wears the same shape for it, so it reads as a hand-off
          rather than as the first sentence of the lesson. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.24rem,4vw,1.34rem)",
        fontWeight:500,color:pal.ink,lineHeight:1.6,
        marginTop:"0.75rem",marginBottom:"1rem",
        padding:"0.85rem 1rem",borderRadius:14,
        borderLeft:`5px solid ${pal.sand}`,
        background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>{tr(<>
        The clock gave you remainders and the digit tricks showed they were worth having. This
        is what they are really for.
      </>, <>L'orologio ti ha dato i resti e i trucchi delle cifre hanno mostrato che valeva la pena averli. Ecco a che cosa servono davvero.</>)}</div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
        lineHeight:1.8,marginBottom:"0.85rem",textAlign:"left"}}>{tr(<>
        Thirty-one digits. No calculator you own will print that number.
        Its remainder takes three steps, and not one of them touches the number itself.
      </>, <>Trentuno cifre. Nessuna calcolatrice che hai stamperà quel numero. Il suo resto richiede tre passi, e nessuno tocca il numero stesso.</>)}</div>
    </motion.div>

    {/* Tabs */}
    <PartSwitch dark={dark} innerRef={tabRef} accent={pal.warm} accentF={pal.warmF}
      at={phase} onPick={i=>{setPhase(i);setTimeout(()=>tabRef.current?.scrollIntoView({behavior:"instant",block:"start"}),50)}}
      parts={[{title:tr("The clock, further out", "L'orologio, più in là"),sub:tr("where counting stops being an option", "dove contare smette di essere un'opzione")},{title:tr("Why Fermat works", "Perché Fermat funziona"),sub:tr("powers coming back to one", "potenze che tornano a uno")}]}/>

    {/* TAB 0: What is mod */}
    {phase===0&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}>
      {/* The clock first, the notation second. A reader who has already
          watched the days wrap has somewhere to put a ≡ sign. */}
      <Path stack dark={dark} col={pal.warm} beats={[
        {node:<>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
        lineHeight:1.88,marginBottom:"0.75rem"}}>{tr(<>
        A week is a clock with seven hours, and you have been reducing mod 7 on it{" "}
        <b style={{color:pal.sandT,fontWeight:800}}>every time you worked out what day something falls on</b>. Try to break it: ask for
        a day far enough out that counting is not an option.
      </>, <>Una settimana è un orologio a sette ore, e su di esso hai ridotto mod 7 <b style={{color:pal.sandT,fontWeight:800}}>ogni volta che hai calcolato in che giorno cade qualcosa</b>. Prova a romperlo: chiedi un giorno abbastanza lontano da rendere impossibile contare.</>)}</div>

      {/* Weekday playground */}
      <div style={{borderRadius:12,overflow:"hidden",marginBottom:"0.75rem",
        border:`2px solid ${pal.warm}45`,
        boxShadow:dark?`0 4px 16px ${pal.warm}18`:`0 3px 12px ${pal.warm}10`}}>
        <div style={{padding:"0.7rem 1.1rem",
          background:dark?`${pal.warm}14`:`${pal.warm}09`,
          borderBottom:`1.5px solid ${pal.warm}25`,
          display:"flex",alignItems:"baseline",gap:"0.5rem",flexWrap:"wrap"}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:700,color:pal.ink}}>{tr(<>
            Today is <strong style={{color:pal.warmT}}>Monday</strong>.
            What day is it in
          </>, <>Oggi è <strong style={{color:pal.warmT}}>lunedì</strong>. Che giorno sarà tra</>)}</div>
          <input value={dayStr} aria-label={tr("How many days from today", "Quanti giorni da oggi")}
            onChange={e=>{const raw=e.target.value.replace(/\D/g,'').slice(0,4);setDayStr(raw)}}
            onKeyDown={e=>{if(e.key==="Enter")s4DaySubmit()}}
            inputMode="numeric"
            style={{width:70,padding:"0.1rem 0.4rem",borderRadius:6,
              border:`2px solid ${pal.warm}55`,
              background:dark?"rgba(0,0,0,0.3)":"rgba(255,255,255,0.9)",
              color:pal.warmT,fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",
              fontWeight:700,outline:"none",textAlign:"center"}}
          />
          <motion.button whileHover={{scale:1.08,y:-1}} whileTap={{scale:0.93}}
            onClick={()=>s4DaySubmit()}
            // The only control beside the day input said "→" and nothing
            // else, so a screen reader announced an unnamed button next to a
            // number field.
            aria-label={tr("Work out the day", "Calcola il giorno")} 
            style={{padding:"0.3rem 0.9rem",borderRadius:6,border:"none",cursor:"pointer",
              background:pal.warmF,color:"#fff",alignSelf:"center",
              fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:700,
              boxShadow:`0 2px 8px ${pal.warm}50`}}>
            →
          </motion.button>
        </div>
        <div className="kaus-cardx" style={{padding:"0.9rem 1.1rem",background:dark?"#0a0806":"#fff"}}>
          {/* Clock */}
          <div style={{display:"flex",justifyContent:"center",marginBottom:"0.75rem"}}>
            {/* A week has seven places and no eighth, which is the only
                reason a question about days ahead is a question about
                remainders at all. The dial says that: seven names round a
                circle, where you started and where you ended, with nothing
                in between the two counted. */}
            <svg role="img" aria-label={tr(`A clock face carrying the seven days of the week round its rim instead of hours. Monday, the starting day, is marked in green, and ${DAY_FULL[DAYS[resultDay]]}, the day you land on after ${dayInput} ${dayInput===1?"day":"days"}, is marked larger in orange.`, `Il quadrante di un orologio con i sette giorni della settimana sul bordo al posto delle ore. Lunedì, il giorno di partenza, è segnato in verde, e ${DAY_FULL[DAYS[resultDay]]}, il giorno in cui arrivi dopo ${dayInput} ${dayInput===1?"giorno":"giorni"}, è segnato più grande in arancione.`)}
              viewBox="0 0 220 220" width={260} height={260}>
              <circle cx={110} cy={110} r={105} fill={dark?"#0e0804":"#fffbf7"}
                stroke={pal.bdr} strokeWidth={2}/>
              {clockPositions.map(i=>{
                const angle=(i/7)*2*Math.PI-Math.PI/2
                const r2=86,x=110+r2*Math.cos(angle),y=110+r2*Math.sin(angle)
                const isStart=i===0
                const isResult=i===resultDay
                const col=isResult?pal.warm:isStart?pal.sage:null
                return<g key={i}>
                  <circle cx={x} cy={y} r={isResult?18:isStart?15:13}
                    fill={col?(dark?`${col}30`:`${col}20`):(dark?"rgba(255,255,255,0.06)":"rgba(0,0,0,0.04)")}
                    stroke={col||pal.bdr} strokeWidth={col?2:1}/>
                  <text x={x} y={y} textAnchor="middle" dominantBaseline="central"
                    fontSize={isResult?15:13} fontWeight={isResult||isStart?800:600}
                    fill={col||(dark?"rgba(255,255,255,0.35)":"rgba(0,0,0,0.35)")}>{DAYS_SHOW[i]}</text>
                </g>
              })}
              {(()=>{const angle=(resultDay/7)*2*Math.PI-Math.PI/2;
                return<line x1={110} y1={110}
                  x2={110+70*Math.cos(angle)} y2={110+70*Math.sin(angle)}
                  stroke={pal.warm} strokeWidth={3} strokeLinecap="round"/>})()}
              <circle cx={110} cy={110} r={5} fill={pal.warm}/>
            </svg>
          </div>

          {/* Reasoning: explains the why not just the answer */}
          <div style={{display:"flex",flexDirection:"column",gap:"0.4rem"}}>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.82}}>
              {tr(<>You don’t count {dayInput} {dayInput===1?"day":"days"} one by one.
              You notice that after every 7 days, you’re back to Monday.
              So the only thing that matters is what’s left after you remove all complete weeks.</>, <>Non conti {dayInput} {dayInput===1?"giorno":"giorni"} uno per uno. Noti che dopo ogni 7 giorni sei di nuovo a lunedì. Quindi l'unica cosa che conta è quello che resta dopo aver tolto tutte le settimane complete.</>)}
            </div>
            <div style={{padding:"0.5rem 0.8rem",borderRadius:9,
              background:dark?"rgba(255,255,255,0.03)":"rgba(0,0,0,0.025)",
              border:`1px solid ${pal.bdr}`,
              fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",color:pal.ink}}>
              {dayInput} = {Math.floor(dayInput/7)} {Math.floor(dayInput/7)===1?tr("week", "settimana"):tr("weeks", "settimane")} + <strong style={{color:pal.warmT}}>{dayInput%7} {dayInput%7===1?tr("day", "giorno"):tr("days", "giorni")}</strong>
            </div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.82}}>
              {tr(<>The {Math.floor(dayInput/7)} complete {Math.floor(dayInput/7)===1?"week brings":"weeks bring"} you back to Monday.
              Then you move <strong style={{color:pal.warmT}}>{dayInput%7}</strong> more {dayInput%7===1?"day":"days"},
              landing on <strong style={{color:pal.warmT}}>{DAYS[resultDay]}</strong>.</>, <>{Math.floor(dayInput/7)===1?"La settimana completa ti riporta":`Le ${Math.floor(dayInput/7)} settimane complete ti riportano`} a lunedì. Poi vai avanti di altri <strong style={{color:pal.warmT}}>{dayInput%7}</strong> {dayInput%7===1?"giorno":"giorni"}, e arrivi a <strong style={{color:pal.warmT}}>{DAY_FULL[DAYS[resultDay]]}</strong>.</>)}
            </div>
            <div style={{padding:"0.5rem 0.8rem",borderRadius:9,
              background:dark?`${pal.warm}12`:`${pal.warm}08`,
              borderLeft:`3px solid ${pal.warm}`,
              fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,color:pal.warmT}}>
              {dayInput} ≡ {dayInput%7} (mod 7) → <strong>{DAYS_SHOW[resultDay]}</strong>
            </div>
          </div>
        </div>
      </div>
        </>},
        {cue:tr("Now the notation for what you just did", "Ora la notazione per quello che hai appena fatto"), node:<>
      {/* The formal statement: earned, not imposed */}
      <div style={{borderRadius:12,overflow:"hidden",marginBottom:"0.85rem",
        border:`1.5px solid ${pal.bdr}`}}>
        <div style={{padding:"0.6rem 1rem",
          background:dark?"rgba(255,255,255,0.03)":"rgba(0,0,0,0.02)",
          borderBottom:`1px solid ${pal.bdr}`,
          fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,
          color:pal.ink2,textTransform:"uppercase",letterSpacing:"0.07em"}}>{tr(<>
          The formal definition
        </>, <>La definizione formale</>)}</div>
        <div style={{padding:"0.75rem 1rem",background:dark?"#0a0806":"#fff"}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.82,marginBottom:"0.5rem"}}>
            {tr(<><strong style={{color:pal.warmT}}>a ≡ b (mod m)</strong>{" "}
            means: a and b leave the same remainder when divided by m.
            Equivalently, m divides (a − b).
          </>, <><strong style={{color:pal.warmT}}>a ≡ b (mod m)</strong> vuol dire: a e b lasciano lo stesso resto quando li dividi per m. In modo equivalente, m divide (a − b).</>)}</div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.82}}>{tr(<>
            The crucial property: arithmetic mod m is consistent.
            If a ≡ b (mod m), then a+c ≡ b+c and a×c ≡ b×c for any c.
            This is why you can reduce at every step in the 2¹⁰⁰ calculation:{" "}
            <strong style={{color:pal.warmT}}>you don’t need to compute the full number first</strong>.
          </>, <>La proprietà cruciale: l'aritmetica mod m è coerente. Se a ≡ b (mod m), allora a+c ≡ b+c e a×c ≡ b×c per ogni c. È per questo che puoi ridurre a ogni passo nel calcolo di 2¹⁰⁰: <strong style={{color:pal.warmT}}>non devi prima calcolare il numero intero</strong>.</>)}</div>
        </div>
      </div>
        </>},
      ]}/>
      {/* Bridge to Fermat tab */}
      <motion.button whileHover={{scale:1.03,y:-1}} whileTap={{scale:0.96}}
        onClick={()=>{setPhase(1);setTimeout(()=>tabRef.current?.scrollIntoView({behavior:"instant",block:"start"}),50)}}
        className="kaus-cardx" style={{width:"100%",padding:"0.85rem 1.1rem",borderRadius:12,cursor:"pointer",
          background:dark?`${pal.sage}20`:`${pal.sage}10`,
          border:`2px solid ${pal.sage}60`,
          display:"flex",alignItems:"center",justifyContent:"space-between",gap:"0.5rem",
          boxShadow:dark?`0 5px 18px ${pal.sage}28`:`0 4px 14px ${pal.sage}20`,
          position:"relative",overflow:"hidden"}}>
        <div style={{position:"absolute",top:0,left:0,right:0,height:3,
          background:`linear-gradient(90deg,${pal.sage},${pal.sage}80,${pal.sage})`,
          borderRadius:"12px 12px 0 0"}}/>
        <div style={{textAlign:"left"}}>
          {/* THE CUE RESTATED THE THEOREM CARD THAT SITS ON THIS SLIDE
              WHETHER OR NOT ANYONE TAPS, so it was offering something the
              reader already had. Only the reason is behind the tap, so that
              is what it names, and it names it without counting parts. */}
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,
            color:pal.sageT,textTransform:"uppercase",letterSpacing:"0.08em",marginBottom:"0.2rem",
            display:"flex",alignItems:"center",gap:"0.4rem"}}>
            {/* "next up:" IS THE WORDING THIS PROJECT REMOVED FROM EVERY
                 SLIDE, and it is wrong here twice over: the words promise the
                 next SLIDE while this gate opens the second tab of the slide
                 the reader is already on. It names the destination instead. */}
            {tr(<><span style={{fontSize:"1.12rem"}}>👉</span>
            <span>why Fermat works</span></>, <><span style={{fontSize:"1.12rem"}}>👉</span><span>perché Fermat funziona</span></>)}
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:700,color:pal.ink}}>{tr(<>
            But <em>why</em> does 2⁶ ≡ 1 (mod 7) always hold?
          </>, <>Ma <em>perché</em> 2⁶ ≡ 1 (mod 7) vale sempre?</>)}</div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.03rem",fontWeight:600,color:pal.ink,marginTop:"0.1rem"}}>{tr(<>
            The statement is already further down this slide. The reason it has to be true is not,
            and it is one observation about multiplication.
          </>, <>L'enunciato è già più giù in questa slide. La ragione per cui deve essere vero no, ed è un'osservazione sola sulla moltiplicazione.</>)}</div>
        </div>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,color:"#fff",flexShrink:0,padding:"0.35rem 0.65rem",borderRadius:6,background:pal.sageF,boxShadow:`0 2px 8px ${pal.sage}50`}}>{tr(<>tap →</>, <>tocca →</>)}</div>
      </motion.button>
    </motion.div>}

    {/* TAB 1: Why Fermat works */}
    {phase===1&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}>
      {/* Stated, verified by hand, explained, then spent. Four things on
          one screen is a wall; one at a time, the proof is read with the
          reader's own counterexample still in mind. */}
      <Path stack dark={dark} col={pal.warm} beats={[
        {node:<>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
        lineHeight:1.88,marginBottom:"0.75rem"}}>{tr(<>
        Step 1 leaned on 2⁶ ≡ 1 (mod 7). That is Fermat’s little theorem, one case of it.
        He claims it lands the same way for every prime and almost every base.
        Almost. <strong style={{color:pal.warmT}}>There is exactly one pair below that refuses</strong>. Go find it.
      </>, <>Il passo 1 si appoggiava a 2⁶ ≡ 1 (mod 7). È il piccolo teorema di Fermat, un suo caso. Lui sostiene che arriva allo stesso modo per ogni primo e quasi ogni base. Quasi. <strong style={{color:pal.warmT}}>C'è esattamente una coppia qui sotto che si rifiuta</strong>. Vai a trovarla.</>)}</div>

      {/* Interactive verification */}
      <div style={{borderRadius:12,overflow:"hidden",marginBottom:"0.75rem",
        border:`2px solid ${pal.sage}45`,
        boxShadow:dark?`0 4px 16px ${pal.sage}18`:`0 3px 12px ${pal.sage}10`}}>
        <div style={{padding:"0.7rem 1.1rem",
          background:dark?`${pal.sage}15`:`${pal.sage}09`,
          borderBottom:`1.5px solid ${pal.sage}28`,
          display:"flex",justifyContent:"space-between",alignItems:"center",flexWrap:"wrap",gap:"0.5rem"}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,color:pal.sageT}}>{tr(<>
            aᵖ⁻¹ ≡ 1 (mod p)
          </>, <>aᵖ⁻¹ ≡ 1 (mod p)</>)}</div>
          <div style={{display:"flex",gap:"0.5rem",alignItems:"center",flexWrap:"wrap"}}>
            <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",color:pal.ink2}}>a=</span>
            {[2,3,4,5,6].map(b=>(
              <motion.button key={b} whileHover={{scale:1.07,y:-1}} whileTap={{scale:0.93}} onClick={()=>{setBase(b);setFermatRevealed(false)}}
                style={{width:44,height:44,borderRadius:9,cursor:"pointer",
                  fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:base===b?700:400,
                  background:base===b?pal.warmF:(dark?"rgba(255,255,255,0.07)":"rgba(0,0,0,0.05)"),
                  color:TXT(base===b?"#fff":pal.ink, dark),border:`1.5px solid ${base===b?pal.warm:pal.bdr}`}}>
                {b}
              </motion.button>
            ))}
            <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",color:pal.ink2,marginLeft:"0.2rem"}}>p=</span>
            {[5,7,11,13].map(p=>(
              <motion.button key={p} whileHover={{scale:1.07,y:-1}} whileTap={{scale:0.93}} onClick={()=>{setPrime(p);setFermatRevealed(false)}}
                style={{padding:"0.2rem 0.5rem",borderRadius:6,cursor:"pointer",
                  fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:prime===p?700:400,
                  background:prime===p?pal.sageF:(dark?"rgba(255,255,255,0.07)":"rgba(0,0,0,0.05)"),
                  color:TXT(prime===p?"#fff":pal.ink, dark),border:`1.5px solid ${prime===p?pal.sage:pal.bdr}`}}>
                {p}
              </motion.button>
            ))}
          </div>
        </div>
        <div className="kaus-cardx" style={{padding:"0.85rem 1.1rem",background:dark?"#0a0806":"#fff"}}>
          <div style={{display:"flex",flexWrap:"wrap",gap:"0.28rem",marginBottom:"0.6rem"}}>
            {fermatSteps.map(({exp,value})=>{
              const isKey=exp===prime-1
              const isOne=value===1
              const keyCol=fermatHolds?pal.sage:"#c04030"
              return<div key={exp} style={{padding:"0.38rem 0.45rem",borderRadius:6,
                background:isKey?(dark?`${keyCol}25`:`${keyCol}12`):isOne?(dark?`${pal.warm}16`:`${pal.warm}0a`):(dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.03)"),
                border:`1.5px solid ${isKey?keyCol:isOne?pal.warm+"50":pal.bdr}`,
                textAlign:"center",minWidth:50}}>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",color:pal.ink2,marginBottom:"0.08rem"}}>{base}{sup(exp)}</div>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
                  fontWeight:isKey||isOne?700:400,
                  color:TXT(isKey?(fermatHolds?pal.sageT:"#c04030"):isOne?pal.warmT:pal.ink2, dark)}}>≡{value}</div>
              </div>
            })}
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.65,marginBottom:"0.5rem"}}>
            {fermatHolds
              ?<>{tr(<><span style={{color:pal.warmT,fontWeight:700}}>Orange</span>: value ≡ 1.{" "}
                <span style={{color:pal.sageT,fontWeight:700}}>Green</span>: the p−1 power = {prime-1}.
                {" "}Every combination lands on 1 there, except one.</>, <><span style={{color:pal.warmT,fontWeight:700}}>Arancione</span>: valore ≡ 1. <span style={{color:pal.sageT,fontWeight:700}}>Verde</span>: la potenza p−1 = {prime-1}. Ogni combinazione lì arriva su 1, tranne una.</>)}</>
              :<>{tr(<><span style={{color:TXT("#c04030", dark),fontWeight:700}}>Red</span>: the p−1 power = {prime-1}.
                {" "}Not one value here is ever 1, and none ever will be.</>, <><span style={{color:TXT("#c04030", dark),fontWeight:700}}>Rosso</span>: la potenza p−1 = {prime-1}. Nessun valore qui è mai 1, e nessuno lo sarà mai.</>)}</>}
          </div>
          <motion.div key={`${base}-${prime}`} initial={{opacity:0,scale:0.95}} animate={{opacity:1,scale:1}}
            style={{padding:"0.65rem 0.9rem",borderRadius:12,
              background:fermatHolds?(dark?`${pal.sage}18`:`${pal.sage}0c`):(dark?"rgba(192,64,48,0.16)":"rgba(192,64,48,0.11)"),
              border:`2px solid ${fermatHolds?pal.sage+"50":"#c04030"}`,
              fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:700,
              color:TXT(fermatHolds?pal.sageT:"#c04030", dark)}}>
            {base}{sup(prime-1)} ≡ {modPow(base,prime-1,prime)}{tr(<> (mod {prime}) </>, <> (mod {prime}) </>)}{fermatHolds?"✓":"✗"}
          </motion.div>
          {/* a=5 with p=5 is reachable from these two button rows, and every
              power of 5 is 0 mod 5, so the hypothesis fails there and the
              card cannot tick it. The pair is left reachable on purpose: it
              is the only combination here that breaks, so finding it is worth
              more than being told, and the card says what broke and why. */}
          {!fermatHolds&&<motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
            style={{marginTop:"0.5rem",padding:"0.7rem 0.9rem",borderRadius:12,
              background:dark?`${pal.warm}12`:`${pal.warm}08`,borderLeft:`4px solid ${pal.warm}`,
              fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.78}}>{tr(<>
            You found the exception. {base} is a multiple of {prime}, so it is already 0 mod {prime},
            and multiplying 0 by anything leaves it at 0 forever. Fermat needs the prime to <em>not</em> divide
            the base, and this is the one pair on offer here where it does.
          </>, <>Hai trovato l'eccezione. {base} è un multiplo di {prime}, quindi è già 0 mod {prime}, e moltiplicare 0 per qualunque cosa lo lascia a 0 per sempre. Fermat ha bisogno che il primo <em>non</em> divida la base, e questa è l'unica coppia disponibile qui in cui la divide.</>)}</motion.div>}
        </div>
      </div>
        </>},
        {cue:tr("Now the reason it has to be true", "Ora la ragione per cui deve essere vero"), node:<>
      {/* Why: the actual reason */}
      {!fermatRevealed&&<motion.button whileHover={{scale:1.03,y:-1}} whileTap={{scale:0.96}}
        onClick={()=>setFermatRevealed(true)}
        style={{width:"100%",padding:"0.7rem",borderRadius:12,border:"none",cursor:"pointer",
          background:pal.warmF,color:"#fff",marginBottom:"0.75rem",
          fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700,
          boxShadow:`0 4px 16px ${pal.warm}50`}}>
        {/* The label names what pressing the control does, not only the
            topic. */}{tr(<>
        Show why Fermat always works →
      </>, <>Mostra perché Fermat funziona sempre →</>)}</motion.button>}

      {fermatRevealed&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}
        style={{borderRadius:12,overflow:"hidden",marginBottom:"0.85rem",
          border:`2px solid ${pal.warm}45`}}>
        <div style={{padding:"0.65rem 1.1rem",
          background:dark?`${pal.warm}14`:`${pal.warm}09`,
          borderBottom:`1.5px solid ${pal.warm}25`,
          fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:700,color:pal.ink}}>{tr(<>
          The reason: multiplying by a only shuffles the deck
        </>, <>La ragione: moltiplicare per a mescola solo il mazzo</>)}</div>
        <div className="kaus-cardx" style={{padding:"0.85rem 1.1rem",background:dark?"#0a0806":"#fff",
          display:"flex",flexDirection:"column",gap:"0.5rem"}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.82}}>{tr(<>
            Take the numbers 1, 2, 3, …, p−1 and multiply each by a (mod p).
            Because p is prime and a is not a multiple of p,{" "}
            <strong style={{color:pal.warmT}}>you get the same set of numbers back, just in a different order</strong>.
          </>, <>Prendi i numeri 1, 2, 3, …, p−1 e moltiplica ciascuno per a (mod p). Siccome p è primo e a non è un multiplo di p, <strong style={{color:pal.warmT}}>riottieni lo stesso insieme di numeri, solo in un altro ordine</strong>.</>)}</div>
          <div style={{padding:"0.6rem 0.85rem",borderRadius:12,
            background:dark?`${pal.warm}10`:`${pal.warm}07`,
            borderLeft:`3px solid ${pal.warm}`,
            fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.78}}>
            {/* The sentence above promises a reshuffle, so the products have to be
                printed in the order they actually come out. Sorting them first
                reprinted the input line verbatim and hid the one thing the reader
                was asked to look at. */}
            {/* THE EXPERIMENT, ITS RESULT AND THE READING OF IT WERE ONE
                PARAGRAPH, eighteen rendered lines on a phone with two long
                sets of numbers buried in the middle of it. The sets are what
                the reader is being asked to compare, so each one gets a line
                to itself and the reading sits under both. The starting set
                was printed a THIRD time inside that reading, two lines under
                its own first printing, so the reading now names it instead of
                reprinting it. */}
            <div className="kaus-prose">{tr(<>
              Example with a={base}, p={prime}: multiply each of{" "}
              <span style={{fontFamily:"'DM Mono',monospace",overflowWrap:"anywhere"}}>
                {"{"}{Array.from({length:prime-1},(_,i)=>i+1).join(", ")}{"}"}
              </span>{" "}
              by {base} mod {prime}.
            </>, <>Esempio con a={base}, p={prime}: moltiplica ciascuno di <span style={{fontFamily:"'DM Mono',monospace",overflowWrap:"anywhere"}}>{"{"}{Array.from({length:prime-1},(_,i)=>i+1).join(", ")}{"}"}</span> per {base} mod {prime}.</>)}</div>
            <div style={{marginTop:"0.4rem",fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",
              fontWeight:700,overflowWrap:"anywhere",
              color:TXT(fermatHolds?pal.warmT:"#c04030", dark)}}>
              {"{"}
              {Array.from({length:prime-1},(_,i)=>(base*(i+1))%prime).join(", ")}
              {"}"}
            </div>
            <div className="kaus-prose" style={{marginTop:"0.5rem",paddingTop:"0.45rem",
              borderTop:`1px solid ${pal.warm}44`}}>
              {fermatHolds
                ?<>{tr(<>Not one number is where it was, and yet put them in order and you are holding
                   the set you started with again: every number appears exactly once, none twice,
                   none missing. Multiplying by {base} dealt the same deck out in a new order, and
                   that is the only property the proof uses.</>, <>Nessun numero è dove stava, eppure mettili in ordine e hai di nuovo in mano l'insieme da cui sei partito: ogni numero compare esattamente una volta, nessuno due volte, nessuno manca. Moltiplicare per {base} ha distribuito lo stesso mazzo in un ordine nuovo, ed è l'unica proprietà che la dimostrazione usa.</>)}</>
                :<>{tr(<>Which is not the set you started with. Everything collapsed onto 0, because{" "}
                   {base} is a multiple of {prime}. That is precisely the shuffle failing, and it
                   is why the theorem rules this case out.</>, <>Che non è l'insieme da cui sei partito. Tutto è crollato su 0, perché {base} è un multiplo di {prime}. È proprio il mescolamento che fallisce, ed è per questo che il teorema esclude questo caso.</>)}</>}
            </div>
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.82}}>{tr(<>
            So the product of all numbers 1 through p−1 equals the product of a×1, a×2, …, a×(p−1) mod p.
            That’s aᵖ⁻¹ × (p−1)! ≡ (p−1)! (mod p).
            Divide both sides by (p−1)!, which is valid because p is prime,
            and you get <strong style={{color:pal.warmT}}>aᵖ⁻¹ ≡ 1 (mod p)</strong>.
          </>, <>Quindi il prodotto di tutti i numeri da 1 a p−1 è uguale al prodotto di a×1, a×2, …, a×(p−1) mod p. Cioè aᵖ⁻¹ × (p−1)! ≡ (p−1)! (mod p). Dividi entrambi i lati per (p−1)!, il che è lecito perché p è primo, e ottieni <strong style={{color:pal.warmT}}>aᵖ⁻¹ ≡ 1 (mod p)</strong>.</>)}</div>
          <div style={{padding:"0.55rem 0.8rem",borderRadius:9,
            background:dark?`${pal.sage}12`:`${pal.sage}08`,
            borderLeft:`3px solid ${pal.sage}`,
            fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.72,fontStyle:"italic"}}>{tr(<>
            Every line of that leans on p being prime. Mod a prime, no non-zero number
            is a dead end: <strong style={{color:pal.sageT}}>each one has an inverse, so the cancelling is legal</strong>. Run the
            same argument mod 12 and it is exactly that step where it falls over.
          </>, <>Ogni riga di questo si appoggia sul fatto che p è primo. Modulo un primo, nessun numero diverso da zero è un vicolo cieco: <strong style={{color:pal.sageT}}>ognuno ha un inverso, quindi la semplificazione è lecita</strong>. Fai lo stesso ragionamento mod 12 ed è proprio a quel passo che crolla.</>)}</div>
        </div>
      </motion.div>}
        </>},
        {cue:tr("And what it is worth on a monster", "E quanto vale su un mostro"), node:<>
      {/* The payoff: apply to a big number */}
      <div style={{padding:"0.8rem 1rem",borderRadius:12,marginBottom:"0.85rem",
        background:dark?`${pal.warm}10`:`${pal.warm}07`,
        border:`1.5px solid ${pal.warm}35`,
        fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.82}}>
        {tr(<><strong style={{color:pal.warmT}}>The payoff:</strong>{" "}</>, <><strong style={{color:pal.warmT}}>Il guadagno:</strong>{" "}</>)}
        {fermatHolds
          ?<>{tr(<>to find {base}</>, <>per trovare {base}</>)}{sup(BIG)}{tr(<> mod {prime}, Fermat says {base}</>, <> mod {prime}, Fermat dice {base}</>)}{sup(prime-1)} ≡ 1.
            {" "}{BIG} = {prime-1} × {quotient} + {rem2}.
            {tr("So", "Quindi")} {base}{sup(BIG)} ≡ 1{sup(quotient)} × {base}{sup(rem2)} ≡ {modPow(base,rem2,prime)}{tr(<> (mod {prime}).
            Change a or p above and the whole calculation updates.</>, <> (mod {prime}). Cambia a o p qui sopra e tutto il calcolo si aggiorna.</>)}</>
          :<>{tr(<>with a = {base} and p = {prime} there is no cycle to exploit: {base}</>, <>con a = {base} e p = {prime} non c'è nessun ciclo da sfruttare: {base}</>)}{sup(BIG)}{tr(<> ≡ <b style={{color:pal.warmT,fontWeight:800}}>0</b> (mod {prime}),
            as every power of {base} is. Pick a base the {prime} does not divide and the shortcut comes back.</>, <> ≡ <b style={{color:pal.warmT,fontWeight:800}}>0</b> (mod {prime}), come ogni potenza di {base}. Scegli una base che {prime} non divide e la scorciatoia torna.</>)}</>}
      </div>
        </>},
      ]}/>
    </motion.div>}

    {/* Fermat's little theorem in general form at readable size, with its
        hypothesis: p prime and a not a multiple of p. The hypothesis is not
        optional, since 7^6 mod 7 is 0, not 1. Stated with what it buys you
        and where it goes next, rather than living as a concrete instance
        inside one phase card and a clause in the summary after the
        question. */}
    <div className="kaus-cardx" style={{borderRadius:16,padding:"1.15rem 1.25rem",marginTop:"1rem",marginBottom:"0.2rem",
      border:`2px solid ${pal.warm}`,background:dark?`${pal.warm}12`:`${pal.warm}08`}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
        letterSpacing:"0.09em",textTransform:"uppercase",color:pal.warmT,marginBottom:"0.35rem"}}>{tr(<>
        Fermat’s Little Theorem
      </>, <>Il piccolo teorema di Fermat</>)}</div>
      <div style={{textAlign:"center",marginBottom:"0.55rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.75rem,7.2vw,2.3rem)",fontWeight:800,
          color:pal.warmT,letterSpacing:"-0.02em",lineHeight:1.2}}>{tr(<>
          a<sup>p−1</sup> ≡ 1 (mod p)
        </>, <>a<sup>p−1</sup> ≡ 1 (mod p)</>)}</div>
      </div>
      <div style={{display:"flex",flexWrap:"wrap",gap:"0.5rem",justifyContent:"center",
        marginBottom:"0.8rem"}}>
        {[tr("p must be prime", "p deve essere primo"),tr("a must not be a multiple of p", "a non deve essere un multiplo di p")].map(t=>(
          <span key={t} style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,
            color:pal.ink,padding:"0.32rem 0.8rem",borderRadius:999,
            background:pal.card,border:`1.5px solid ${pal.warm}`}}>{t}</span>
        ))}
      </div>
      <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75,marginBottom:"0.8rem"}}>{tr(<>
        Neither condition is decoration. Try it with a = 7 and p = 7: every power of 7
        is <b style={{color:pal.warmT,fontWeight:800}}>0</b> mod 7, never 1. And with a
        composite modulus the exponent p−1 is the wrong number. Check both
        before you use it.
      </>, <>Nessuna delle due condizioni è decorazione. Provala con a = 7 e p = 7: ogni potenza di 7 è <b style={{color:pal.warmT,fontWeight:800}}>0</b> mod 7, mai 1. E con un modulo composto l'esponente p−1 è il numero sbagliato. Controllale entrambe prima di usarla.</>)}</div>
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(215px, 100%), 1fr))",gap:"0.6rem"}}>
        {[
          {h:tr("Check it on a monster", "Verificalo su un mostro"),b:<>{tr(<>3⁶ ≡ 1 (mod 7), so every sixth power is a lap back to the start. 1000 = 6×166 + 4, so 3¹⁰⁰⁰ is 166 laps and then four more steps: <b style={{color:pal.warmT,fontWeight:800}}>3¹⁰⁰⁰ ≡ 3⁴ ≡ 4 (mod 7)</b>. The exponent never had to be computed, only divided by 6.</>, <>3⁶ ≡ 1 (mod 7), quindi ogni sesta potenza è un giro che riporta all'inizio. 1000 = 6×166 + 4, quindi 3¹⁰⁰⁰ è 166 giri e poi altri quattro passi: <b style={{color:pal.warmT,fontWeight:800}}>3¹⁰⁰⁰ ≡ 3⁴ ≡ 4 (mod 7)</b>. L'esponente non è mai stato calcolato, solo diviso per 6.</>)}</>},
        ].map(({h,b},i)=>(
          <div key={i} style={{borderRadius:12,padding:"0.75rem 0.85rem",background:pal.card,
            border:`1.5px solid ${pal.warm}66`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
              letterSpacing:"0.06em",textTransform:"uppercase",color:pal.warmT,marginBottom:"0.25rem"}}>{h}</div>
            <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.6}}>{b}</div>
          </div>
        ))}
      </div>
    </div>

    {/* The shared ref pair from the gut-check widget earlier on this slide is
        passed through unchanged. */}
    {/* Flavour `work`: the slide walks 2¹⁰⁰ mod 7 with Pi doing the talking,
        and this is the identical three moves with the learner driving. */}
    {/* The bridge names the move being repeated. A bridge that comments on
        how much Pi has been talking is throat-clearing and tells the reader
        nothing. */}
    {/* Each option is a value plus one clause of reasoning. A correct option
        carrying the entire derivation, the cycle length, the division of 1000
        and the reduction of 81, while the distractors are one short clause
        each, announces itself by length before a word is read; the full chain
    {/* The slide closed on a question that asked the reader to use, once more and alone, what the slide had just finished teaching. The reading ends when the reading is finished; Practice is where it is tested. */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label={tr("aᵖ⁻¹ ≡ 1 (mod p), p prime and p∤a · exponents live mod p−1 · reduce first, compute after", "aᵖ⁻¹ ≡ 1 (mod p), p primo e p∤a · gli esponenti vivono mod p−1 · prima riduci, poi calcola")}/>
      <Next dark={dark} onClick={next} label={tr("Spend it on 2¹⁰⁰ →", "Spendilo su 2¹⁰⁰ →")}/>
    </motion.div>
  </>
}

function NT_S4B({next, dark}) {
  const pal=P(dark)
  // THE SLIDE THIS CAME OFF BUILT THE CLOCK AND FERMAT; this one is the
  // question they were for, so it carries only what the question needs.
  const[gutGuess,setGutGuess]=useState(null)
  const gutTally=useSlideTallies()
  const[gutReaction,setGutReaction]=useState("")
  const sharedCorrectMsgRef=useRef(-1)
  const sharedWrongMsgRef=useRef(-1)
  const[revealSteps,setRevealSteps]=useState(0)
  const GUT_OPTIONS=[1,2,4]
  const GUT_NOTES={1:tr("1 is where the cycle comes home, and it does that at every third power: 2³, 2⁶, 2⁹. 100 is not a multiple of 3, it is 99 with one more step on top.", "1 è dove il ciclo torna a casa, e lo fa a ogni terza potenza: 2³, 2⁶, 2⁹. 100 non è un multiplo di 3, è 99 con un passo in più sopra."),
                   4:tr("4 is 2², two steps into the cycle. Divide 100 by 3 and the remainder is 1, so it lands one step in rather than two.", "4 è 2², due passi dentro il ciclo. Dividi 100 per 3 e il resto è 1, quindi arriva un passo dentro, non due.")}
  const GUT_ANSWER=2
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  return <>
    <SlideIntro dark={dark} beats={[
      {mood:"exploring",eyebrow:"Coach Pi",
       text:tr("The same idea, used twice, one level up. Thirty-one digits that nobody ever has to write down.", "La stessa idea, usata due volte, un livello più su. Trentuno cifre che nessuno deve mai scrivere.")},
    ]}/>
    <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
      letterSpacing:"0.1em",textTransform:"uppercase",color:TXT(pal.warm, dark),marginBottom:"0.3rem"}}>{tr(<>
      The payoff
    </>, <>Il guadagno</>)}</div>
    <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.4rem,5.5vw,1.7rem)",fontWeight:800,
      color:pal.ink,lineHeight:1.25,margin:"0.4rem 0 1rem"}}>
      {/* THE HEADING WAS A RECAP AND A REPEAT, in one line. "The clock
          and Fermat are behind you" tells the reader what the last two
          slides were, which is the one thing Simone asked never to open a
          slide with; and "Nobody computes 2¹⁰⁰" is the heading of the
          slide immediately before this one, word for word but for an
          "ever". What this slide actually claims is the thing its own
          first card goes on to argue: the exponent has a clock too, and
          its modulus is p−1 rather than p. */}{tr(<>
      The exponent has <span style={{color:pal.warmT}}>a clock of its own.</span></>, <>L'esponente ha <span style={{color:pal.warmT}}>un orologio tutto suo.</span></>)}
    </div>
      <div className="kaus-cardx" style={{padding:"1rem 1.1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.11)",
        border:`1.5px solid ${pal.sage}`}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:800,
          color:pal.ink,lineHeight:1.4,marginBottom:"0.35rem"}}>{tr(<>
          The same idea, twice, at two different levels.
        </>, <>La stessa idea, due volte, a due livelli diversi.</>)}</div>
        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75}}>{tr(<>
          On the clock the <b style={{color:pal.sageT,fontWeight:800}}>number</b> only mattered
          mod m. Here the <b style={{color:pal.sageT,fontWeight:800}}>exponent</b> only matters
          mod p−1, for the same reason: multiplying by a shuffles{" "}{"{"}1,…,p−1{"}"} without
          losing anything, so the powers must come back round. Spot the cycle and huge numbers
          stop being frightening.
        </>, <>Sull'orologio il <b style={{color:pal.sageT,fontWeight:800}}>numero</b> contava solo mod m. Qui l'<b style={{color:pal.sageT,fontWeight:800}}>esponente</b> conta solo mod p−1, per la stessa ragione: moltiplicare per a mescola {"{"}1,…,p−1{"}"} senza perdere niente, quindi le potenze devono tornare indietro. Individua il ciclo e i numeri enormi smettono di fare paura.</>)}</div>
      </div>
    {/* ── The slide's closing question ─────────────────────────────── */}
    {/* The payoff, and the last thing on the slide. This used to sit at the
        top, gating everything behind a guess at 2^100 mod 7 made before the
        reader had been shown what mod even was. A question asked before the
        teaching is not a challenge, it is a door with no handle. Here the
        clock and Fermat are both behind the reader, so the question is the
        one thing left that the slide has not done for them. */}
    <div style={{borderRadius:16,overflow:"hidden",marginBottom:"0.85rem",
      border:`2px solid ${pal.warm}50`,
      boxShadow:dark?`0 8px 28px ${pal.warm}22`:`0 5px 18px ${pal.warm}14`}}>

      {/* Challenge header */}
      <div className="kaus-cardx" style={{padding:"0.9rem 1.15rem",
        background:dark?"linear-gradient(135deg,#1a0a02,#2e1508)":"linear-gradient(135deg,#fff8f0,#ffe4c4)",
        borderBottom:`1.5px solid ${pal.warm}28`}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700,
          color:pal.warmT,textTransform:"uppercase",letterSpacing:"0.1em",marginBottom:"0.4rem"}}>{tr(<>
          Now it is yours
        </>, <>Ora è tuo</>)}</div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:700,
          color:pal.ink,lineHeight:1.3,marginBottom:"0.3rem"}}>
          {/* The exponent tower and the modulus are one expression: at phone
              width this broke after "2¹⁰⁰", which reads as a different
              question for the length of one line. */}{tr(<>
          What is <span style={{fontFamily:"'DM Mono',monospace",color:pal.warmT,fontSize:"1.7rem",
            whiteSpace:"nowrap"}}>2¹⁰⁰ mod 7</span>?
        </>, <>Quanto fa <span style={{fontFamily:"'DM Mono',monospace",color:pal.warmT,fontSize:"1.7rem",
            whiteSpace:"nowrap"}}>2¹⁰⁰ mod 7</span>?</>)}</div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.65}}>{tr(<>
          A hundred multiplications, or one theorem.
        </>, <>Cento moltiplicazioni, o un teorema.</>)}</div>
      </div>

      <div className="kaus-cardx" style={{padding:"0.9rem 1.15rem",background:dark?"#0e0804":"#fffbf7"}}>

        {!gutGuess&&<>
          {/* Thinking space: not empty, but minimal */}
          <div style={{marginBottom:"0.75rem",padding:"0.7rem 0.9rem",borderRadius:12,
            background:dark?"rgba(255,255,255,0.025)":"rgba(0,0,0,0.02)",
            border:`1px dashed ${pal.bdr}`}}>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
              lineHeight:1.75}}>{tr(<>
              The powers of 2 close into a short cycle mod 7, and Fermat says where that
              closing has to happen at the latest. One hundred steps land somewhere inside
              it.{" "}
              <strong style={{color:pal.sageT}}>Work out where, and the thirty-one digits never have to be written</strong>.
            </>, <>Le potenze di 2 si chiudono in un ciclo corto mod 7, e Fermat dice dove quella chiusura deve avvenire al più tardi. Cento passi arrivano da qualche parte lì dentro. <strong style={{color:pal.sageT}}>Trova dove, e le trentuno cifre non vanno mai scritte</strong>.</>)}</div>
          </div>

          {/* Answer buttons: prominent, no rush */}
          <div style={{marginBottom:"0.5rem",fontFamily:"'Fraunces',serif",
            fontSize:"1.2rem",color:pal.ink}}>{tr(<>
            When you have an answer:
          </>, <>Quando hai una risposta:</>)}</div>
          <div style={{display:"flex",gap:"0.5rem"}}>
            {GUT_OPTIONS.map(opt=>(
              <motion.button key={opt} whileHover={{scale:1.06,y:-2}} whileTap={{scale:0.93}}
                onClick={()=>{
                  // `final`: the buttons unmount on the first pick, so this
                  // attempt cannot be taken again and has to report itself.
                  if(gutGuess===null)gutTally.mark("gut",opt===GUT_ANSWER,true)
                  setGutGuess(opt);setRevealSteps(0)
                  setGutReaction(opt===GUT_ANSWER?randomVariant(tr(CORRECT_LINES, CORRECT_LINES_IT),sharedCorrectMsgRef):randomVariant(tr(MCQ_WRONG_LINES, MCQ_WRONG_LINES_IT),sharedWrongMsgRef))
                }}
                style={{flex:1,padding:"1.1rem",borderRadius:12,cursor:"pointer",
                  fontFamily:"'DM Mono',monospace",fontSize:"clamp(1.75rem,7.2vw,2.3rem)",fontWeight:700,
                  background:dark?`${pal.warm}14`:`${pal.warm}09`,
                  color:pal.warmT,border:`2px solid ${pal.warm}40`,
                  boxShadow:`0 3px 12px ${pal.warm}25`}}>
                {opt}
              </motion.button>
            ))}
          </div>
        </>}

        {gutGuess&&<>
          {/* Verdict: Coach Pi reacts right here, every time, right or wrong.
              This box is the one spot on screen guaranteed visible the
              instant the reader picks, because it is the box their own click
              produced. */}
          <motion.div initial={{opacity:0,scale:0.96}} animate={{opacity:1,scale:1}}
            style={{padding:"0.8rem 1rem",borderRadius:12,marginBottom:"0.85rem",
              background:gutGuess===GUT_ANSWER
                ?(dark?`${pal.sage}18`:`${pal.sage}0c`)
                :(dark?"rgba(192,64,48,0.14)":"rgba(192,64,48,0.11)"),
              border:`2px solid ${gutGuess===GUT_ANSWER?pal.sage:"#c04030"}50`}}>
            <div style={{marginBottom:"0.6rem"}}>
              <Coach mood={gutGuess===GUT_ANSWER?"correct":"wrong"} message={gutReaction||(gutGuess===GUT_ANSWER?tr("That is it.", "È quella."):tr("No, not that one.", "No, non quella."))} size={36} showBubble={true} autoSpeak dark={dark}/>
              <WrongNote dark={dark}>{gutGuess!==GUT_ANSWER ? GUT_NOTES[gutGuess] : null}</WrongNote>
            </div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
              color:pal.ink,lineHeight:1.75}}>
              {gutGuess===GUT_ANSWER
                ?tr("2¹⁰⁰ mod 7 = 2. Now for why, because knowing it is 2 is the boring half.", "2¹⁰⁰ mod 7 = 2. Ora il perché, perché sapere che fa 2 è la metà noiosa.")
                :tr("The cycle is 2, 4, 1, and then it starts over, so everything turns on where 100 lands in a run of three. 100 = 3 × 33 + 1 puts it on the first rung, not the second or the third.", "Il ciclo è 2, 4, 1, e poi ricomincia, quindi tutto dipende da dove cade 100 in una sequenza di tre. 100 = 3 × 33 + 1 lo mette sul primo gradino, non sul secondo né sul terzo.")}
            </div>
          </motion.div>

          {/* Guided reasoning: unlocked after answering */}
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,
            color:pal.ink2,textTransform:"uppercase",letterSpacing:"0.08em",marginBottom:"0.5rem"}}>{tr(<>
            The reasoning, in three steps
          </>, <>Il ragionamento, in tre passi</>)}</div>
          <div style={{display:"flex",flexDirection:"column",gap:"0.45rem",marginBottom:"0.65rem"}}>
            {[
              {col:pal.warm,
               q:tr("Do powers of 2 form a cycle mod 7?", "Le potenze di 2 formano un ciclo mod 7?"),
               content:<>
                 <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
                   lineHeight:1.82,marginBottom:"0.55rem"}}>{tr(<>
                   Compute the first few powers of 2, mod 7, one at a time.
                   To get the next, double the current remainder and reduce mod 7 if needed,
                   you never need the actual power of 2.
                 </>, <>Calcola le prime potenze di 2, mod 7, una alla volta. Per avere la successiva, raddoppia il resto attuale e riduci mod 7 se serve, non ti serve mai la potenza di 2 vera.</>)}</div>
                 <div style={{display:"flex",flexWrap:"wrap",gap:"0.28rem",marginBottom:"0.6rem"}}>
                   {[1,2,3,4,5,6,7].map(e=>{
                     let r=1;for(let j=0;j<e;j++)r=(r*2)%7
                     const isOne=r===1
                     return<div key={e} style={{padding:"0.35rem 0.5rem",borderRadius:6,
                       background:isOne?(dark?`${pal.warm}22`:`${pal.warm}0e`):(dark?"rgba(255,255,255,0.05)":"rgba(0,0,0,0.03)"),
                       border:`1.5px solid ${isOne?pal.warm+"55":pal.bdr}`,textAlign:"center",minWidth:52}}>
                       <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",color:pal.ink2,marginBottom:"0.08rem"}}>{"2"+sup(e)}</div>
                       <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
                         fontWeight:isOne?700:400,color:TXT(isOne?pal.warmT:pal.ink, dark)}}>{"≡"+r}</div>
                     </div>
                   })}
                 </div>
                 <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
                   lineHeight:1.82,marginBottom:"0.45rem"}}>{tr(<>
                   The sequence is 2, 4, <strong style={{color:pal.warmT}}>1</strong>, 2, 4, <strong style={{color:pal.warmT}}>1</strong>, 2, …
                   It cycles with period 3, so it is certainly back to 1 at the sixth power.
                   That last part is Fermat’s Little Theorem: the 6 is 7−1, and it is 1 at that
                   power for <em>every</em> base the 7 does not divide.
                 </>, <>La successione è 2, 4, <strong style={{color:pal.warmT}}>1</strong>, 2, 4, <strong style={{color:pal.warmT}}>1</strong>, 2, … Cicla con periodo 3, quindi alla sesta potenza è di sicuro di nuovo a 1. Quest'ultima parte è il piccolo teorema di Fermat: il 6 è 7−1, e a quella potenza vale 1 per <em>ogni</em> base che il 7 non divide.</>)}</div>
                 <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,
                   color:pal.warmT,padding:"0.4rem 0.7rem",borderRadius:6,
                   background:dark?`${pal.warm}14`:`${pal.warm}09`,display:"inline-block"}}>{tr(<>
                   2⁶ ≡ 1 (mod 7)
                 </>, <>2⁶ ≡ 1 (mod 7)</>)}</div>
               </>},
              {col:pal.viol,
               q:tr("How does the cycle help with exponent 100?", "Come aiuta il ciclo con l'esponente 100?"),
               content:<>
                 <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
                   lineHeight:1.82,marginBottom:"0.5rem"}}>{tr(<>
                   Fermat guarantees 2⁶ ≡ 1, and the powers you just listed do better: they close after 3, since 2³ = 8 ≡ 1 (mod 7). The true cycle length always divides p−1, and here it is half of it. Either number works for the shortcut, because a cycle of 3 repeats every 6 as well.
                   The strategy: break 100 into a multiple of 6, plus a small remainder.
                 </>, <>Fermat garantisce 2⁶ ≡ 1, e le potenze che hai appena elencato fanno di meglio: si chiudono dopo 3, dato che 2³ = 8 ≡ 1 (mod 7). La vera lunghezza del ciclo divide sempre p−1, e qui ne è la metà. Per la scorciatoia va bene l'uno o l'altro numero, perché un ciclo di 3 si ripete anche ogni 6. La strategia: spezza 100 in un multiplo di 6, più un piccolo resto.</>)}</div>
                 <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,
                   color:pal.violT,padding:"0.4rem 0.7rem",borderRadius:6,
                   background:dark?`${pal.viol}14`:`${pal.viol}09`,marginBottom:"0.5rem",display:"inline-block"}}>
                   100 = 6 × 16 + 4
                 </div>
                 <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.82}}>{tr(<>
                   16 complete cycles, each returning to 1. Then 4 leftover steps.
                   So 2¹⁰⁰ = (2⁶)¹⁶ × 2⁴ ≡ 1 × 2⁴ (mod 7).
                   Only the small remainder matters.
                 </>, <>16 cicli completi, ognuno che torna a 1. Poi 4 passi che avanzano. Quindi 2¹⁰⁰ = (2⁶)¹⁶ × 2⁴ ≡ 1 × 2⁴ (mod 7). Conta solo il piccolo resto.</>)}</div>
               </>},
              {col:pal.sage,
               q:tr("What is 2⁴ mod 7?", "Quanto fa 2⁴ mod 7?"),
               content:<>
                 <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
                   lineHeight:1.82,marginBottom:"0.5rem"}}>{tr(<>
                   2⁴ = 16. Divide by 7: 16 = 2 × 7 + 2. Remainder is 2.
                 </>, <>2⁴ = 16. Dividi per 7: 16 = 2 × 7 + 2. Il resto è 2.</>)}</div>
                 <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,
                   color:pal.sageT,padding:"0.4rem 0.7rem",borderRadius:6,
                   background:dark?`${pal.sage}14`:`${pal.sage}09`,marginBottom:"0.5rem",display:"inline-block"}}>{tr(<>
                   2⁴ ≡ 2 (mod 7)
                 </>, <>2⁴ ≡ 2 (mod 7)</>)}</div>
                 <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.82,marginBottom:"0.45rem"}}>{tr(<>
                   Therefore: 2¹⁰⁰ ≡ 1 × 2 = 2 (mod 7).
                 </>, <>Quindi: 2¹⁰⁰ ≡ 1 × 2 = 2 (mod 7).</>)}</div>
                 <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",fontWeight:700,
                   color:pal.sageT,padding:"0.5rem 0.8rem",borderRadius:12,
                   background:dark?`${pal.sage}18`:`${pal.sage}0c`,
                   border:`2px solid ${pal.sage}50`,display:"inline-block"}}>{tr(<>
                   2¹⁰⁰ ≡ 2 (mod 7) ✓
                 </>, <>2¹⁰⁰ ≡ 2 (mod 7) ✓</>)}</div>
                 <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
                   lineHeight:1.78,marginTop:"0.55rem"}}>{tr(<>
                   Three steps, and a 31-digit number is reduced to a single digit,
                   by understanding the cycle, not by computing it.
                 </>, <>Tre passi, e un numero di 31 cifre si riduce a una cifra sola, capendo il ciclo, non calcolandolo.</>)}</div>
               </>},
            ].map(({col,q,content},i)=>{
              const visible=revealSteps>i
              const isNext=revealSteps===i
              return<div key={i}>
                {isNext&&<motion.button
                  whileHover={{scale:1.02,y:-1}} whileTap={{scale:0.96}}
                  onClick={()=>setRevealSteps(s=>s+1)}
                  style={{width:"100%",padding:"0.7rem 1rem",borderRadius:12,
                    border:`2px dashed ${col}50`,cursor:"pointer",
                    background:dark?`${col}0c`:`${col}06`,
                    display:"flex",alignItems:"center",justifyContent:"space-between",gap:"0.5rem",
                    fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
                    fontWeight:700,color:TXT(col, dark),textAlign:"left"}}>
                  {tr(<><span>{q}</span>
                  <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",flexShrink:0}}>reveal →</span></>, <><span>{q}</span><span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",flexShrink:0}}>mostra →</span></>)}
                </motion.button>}
                {visible&&<motion.div initial={{opacity:0,y:-6}} animate={{opacity:1,y:0}}
                  style={{borderRadius:12,overflow:"hidden",border:`1.5px solid ${col}45`}}>
                  <div style={{padding:"0.5rem 0.9rem",
                    background:dark?`${col}16`:`${col}0b`,
                    borderBottom:`1px solid ${col}25`,
                    fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:700,color:TXT(col, dark)}}>
                    {q}
                  </div>
                  <div style={{padding:"0.75rem 0.9rem",background:dark?"rgba(0,0,0,0.12)":"#fff"}}>
                    {content}
                  </div>
                </motion.div>}
              </div>
            })}
          </div>

          {revealSteps>=3&&<motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
            style={{padding:"0.75rem 0.95rem",borderRadius:12,
              background:dark?`${pal.warm}12`:`${pal.warm}08`,
              borderLeft:`4px solid ${pal.warm}`,
              fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.78}}>{tr(<>
            The two tools used here,{" "}
            <strong style={{color:pal.warmT}}>modular arithmetic</strong> and{" "}
            <strong style={{color:pal.sageT}}>Fermat’s theorem</strong>,
            are the two halves you have just read, and together they are the whole calculation.
          </>, <>I due strumenti usati qui, l'<strong style={{color:pal.warmT}}>aritmetica modulare</strong> e il <strong style={{color:pal.sageT}}>teorema di Fermat</strong>, sono le due metà che hai appena letto, e insieme sono tutto il calcolo.</>)}</motion.div>}
        </>}
      </div>
    </div>
    <Next dark={dark} onClick={next} label={tr("Count the divisors without listing one →", "Conta i divisori senza elencarne uno →")}/>
  </>
}

function NT_S5({next,dark}){
  const tally = useSlideTallies()
  const pal=P(dark)
  const[n,setN]=useState(360)
  const[inputVal,setInputVal]=useState("360")
  const[revealed,setRevealed]=useState(false)
  // The count is called before it is shown. Printing τ(n) the instant a
  // number is typed asks the reader only to read an answer off a card, and
  // leaves the (a+1)(b+1) chain below it a picture of a result nobody has
  // committed to. The wrong options are the two mistakes the panel below the
  // card names: dropping the +1, and adding the choices instead of
  // multiplying them.
  const[tauCall,setTauCall]=useState(null)
  const[tauWrong,setTauWrong]=useState(null)
  const[tauMiss,setTauMiss]=useState(null)
  const later=useTimers()
  // The called count is the commitment on this slide, so it is what opens
  // the closing block. `ok` used to be the literal true.
  const ok=tauCall!==null
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",9000)},[])
  function s5Submit(){const v=parseInt(inputVal.replace(/\D/g,''));if(!isNaN(v)&&v>=2){setN(v)}}
  useEffect(()=>{setRevealed(false);setTauCall(null);setTauWrong(null);setTauMiss(null)},[n])

  function factorize(num){
    if(num<=1)return[]
    const factors=[]
    let x=num,d=2
    while(d*d<=x){
      while(x%d===0){factors.push(d);x=Math.floor(x/d)}
      d++
    }
    if(x>1)factors.push(x)
    return factors
  }

  const factors=factorize(n)
  // Group into prime^exp
  const grouped={}
  factors.forEach(f=>{grouped[f]=(grouped[f]||0)+1})
  const PRIME_COLS_S5={2:"#e05828",3:pal.sage,5:"#5870c8",7:"#a858c8",11:pal.warm,13:"#c83858"}
  const factorStr=Object.entries(grouped).map(([p,e])=>e>1?`${p}${sup(e)}`:p).join(' × ')

  // Number of divisors = product of (exp+1)
  const numDivisors=Object.values(grouped).reduce((a,e)=>a*(e+1),1)

  // The two counts the reader gets from one of the two named mistakes: adding
  // the choices rather than multiplying them, and forgetting that the zero
  // exponent is a choice. Deduped, padded when a small n collapses two of
  // them onto the same value, and rotated so the true count moves between
  // slots.
  const tauSumSlip=Object.values(grouped).reduce((a,e)=>a+(e+1),0)
  const tauNoZeroSlip=Object.values(grouped).reduce((a,e)=>a*e,1)
  const tauOptions=(()=>{
    const out=[]
    for(const v of [numDivisors,tauSumSlip,tauNoZeroSlip,numDivisors+1,numDivisors+2]){
      if(v>=1&&!out.includes(v))out.push(v)
      if(out.length===3)break
    }
    // n, τ(n) and both slips are all built out of the same exponents, so a
    // rotation taken from any of them alone sits still for whole families of
    // numbers (everything about 360 is a multiple of 3). The two constants
    // keep the true count moving between slots as n changes.
    const shift=(n*7+11)%out.length
    return out.slice(shift).concat(out.slice(0,shift))
  })()
  function callTau(v){
    if(tauCall!==null)return
    tally.mark("tau", v===numDivisors)
    if(v===numDivisors){playSound("correct");setTauCall(v)
      // The line below already names whichever slip a wrong call was, so Pi
      // takes the right one and leaves the correcting to the page.
      coachSay("correct",tr("Called it. Almost everybody adds those numbers the first time they meet this, and you have just overruled the instinct.", "L'avevi detto. Quasi tutti sommano quei numeri la prima volta che lo incontrano, e tu hai appena scavalcato l'istinto."))}
    else{playSound("wrong");setTauWrong(v);setTauMiss(v);later(()=>setTauWrong(null),420)}
  }
  // A wrong call is the one moment on this slide worth spending a sentence
  // on, so it names the slip rather than only shaking.
  const tauMissLine=tauMiss===null?null
    :tauMiss===tauSumSlip?<>{tr(<>That is what adding the choices gives. The decisions are independent, and independent decisions <b style={{color:pal.warmT,fontWeight:800}}>multiply</b>.</>, <>È quello che dà sommare le scelte. Le decisioni sono indipendenti, e le decisioni indipendenti si <b style={{color:pal.warmT,fontWeight:800}}>moltiplicano</b>.</>)}</>
    :tauMiss===tauNoZeroSlip?<>{tr(<>That count never lets you take <b style={{color:pal.warmT,fontWeight:800}}>none</b> of a prime. Each exponent offers one more choice than its own size.</>, <>Quel conto non ti lascia mai prendere <b style={{color:pal.warmT,fontWeight:800}}>zero</b> copie di un primo. Ogni esponente offre una scelta in più della sua grandezza.</>)}</>
    :<>{tr(<>Count the exponents each prime may take, zero included, then multiply those counts together.</>, <>Conta gli esponenti che ogni primo può prendere, zero compreso, poi moltiplica quei conteggi tra loro.</>)}</>

  // All divisors
  const allDivisors=Array.from({length:n},(_,i)=>i+1).filter(i=>n%i===0)

  return<>
    {/* "read it right and every divisor is already there" was the answer to
        the challenge in the headline directly under it, handed over before the
        challenge had been made. */}
    <SlideIntro dark={dark} beats={[{mood:"idle",eyebrow:"Coach Pi",text:tr("You wrote the answer down on the first slide of this chapter. You have just never read it that way.", "Hai scritto la risposta sulla prima slide di questo capitolo. Solo che non l'hai mai letta così.")}]}/>
    {/* A route, not a page. Typing a number and watching it split is one
        thing to do, calling the count is a second, and the +1 that makes
        the formula work is a third. Shown together they are a wall and the
        reader scans; shown one at a time the count is called with the
        factorisation still the last thing read. */}
    <Path stack dark={dark} col={pal.warm} beats={[
      {node:<>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}}>
      <div className="kaus-eyebrow" style={{display:"flex",alignItems:"center",gap:"0.55rem",marginBottom:"1.3rem"}}>
        <div style={{width:"20px",height:"3px",borderRadius:"2px",background:pal.warm,flexShrink:0}}/>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700,
          color:pal.warmT,textTransform:"uppercase",letterSpacing:"0.1em"}}>{tr(<>
          Counting divisors
        </>, <>Contare i divisori</>)}</div>
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.82rem",fontWeight:800,letterSpacing:"-0.015em",
        color:pal.ink,lineHeight:1.2,marginBottom:"0.65rem"}}>{tr(<>
        Count the divisors of 360 without listing one.<br/>
        <span style={{color:pal.warmT}}>The factorisation already told you. Twice.</span></>, <>Conta i divisori di 360 senza elencarne uno.<br/><span style={{color:pal.warmT}}>La fattorizzazione te l'ha già detto. Due volte.</span></>)}
      </div>
      {/* The divisor count is the object this slide teaches, so it is the
          hero; the closing "enter any number" direction is the pill on the
          input below. */}
      {/* THE THREAD: one quiet line saying where the reader has just come from.
          Every chapter wears the same shape for it, so it reads as a hand-off
          rather than as the first sentence of the lesson. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.24rem,4vw,1.34rem)",
        fontWeight:500,color:pal.ink,lineHeight:1.6,
        marginTop:"0.75rem",marginBottom:"1rem",
        padding:"0.85rem 1rem",borderRadius:14,
        borderLeft:`5px solid ${pal.sand}`,
        background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>{tr(<>
        Back to the factorisation you opened the chapter with. It told you what a number is made
        of. Asked the right way it also tells you <b style={{color:pal.sandT,fontWeight:800}}>how many divisors the number has</b>.
      </>, <>Torniamo alla fattorizzazione con cui si è aperto il capitolo. Ti diceva di che cosa è fatto un numero. Interrogata nel modo giusto ti dice anche <b style={{color:pal.sandT,fontWeight:800}}>quanti divisori ha il numero</b>.</>)}</div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
        lineHeight:1.85,marginBottom:"0.6rem"}}>
        {tr(<><strong style={{color:pal.warmT}}>A divisor is not something you find, it is something you build</strong>: pick how many copies of
        each prime to take. Independent picks. That is why the whole list is already in there.
      </>, <><strong style={{color:pal.warmT}}>Un divisore non è qualcosa che trovi, è qualcosa che costruisci</strong>: scegli quante copie di ogni primo prendere. Scelte indipendenti. Ecco perché tutta la lista è già lì dentro.</>)}</div>
      {/* One line of 2rem monospace holding the factorisation, an arrow and
          the count ran to three ragged lines at phone width, and the
          superscripts landed in the middle of a wrap. The two halves are two
          lines, with the word that joins them between. */}
      <div style={{textAlign:"center",marginBottom:"0.55rem"}}>
        {/* The floor is 1.05rem and not 1.4rem. Both lines are nowrap by
            design, so the floor is what decides whether they fit: at 320
            the longer of the two wanted 270 pixels inside 211 and the
            page scrolled sideways. The vw term still governs from 374 up,
            where 1.4rem was already the smaller of the two. */}
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"clamp(1.05rem, 6vw, 2rem)",
          fontWeight:800,color:pal.warmT,lineHeight:1.3,whiteSpace:"nowrap"}}>
          n = p₁<sup>a</sup> × p₂<sup>b</sup> × …
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.12rem",fontWeight:600,
          color:pal.ink2,lineHeight:1.4,margin:"0.15rem 0"}}>{tr(<>
          has exactly
        </>, <>ha esattamente</>)}</div>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"clamp(0.95rem, 5.4vw, 2rem)",
          fontWeight:800,color:pal.warmT,lineHeight:1.3,whiteSpace:"nowrap"}}>{tr(<>
          (a+1)(b+1)… divisors
        </>, <>(a+1)(b+1)… divisori</>)}</div>
      </div>
      <div style={{textAlign:"center",marginBottom:"0.85rem"}}>
        <span style={{display:"inline-flex",alignItems:"center",gap:"0.5rem",
          fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
          letterSpacing:"0.08em",textTransform:"uppercase",color:pal.warmT,
          background:dark?`${pal.warm}22`:`${pal.warm}12`,border:`1.5px solid ${pal.warm}`,
          borderRadius:20,padding:"0.42rem 1rem"}}>
          <motion.span animate={{y:[0,4,0]}} transition={{duration:1.5,repeat:Infinity,ease:"easeInOut"}}
            style={{display:"inline-block"}}>↓</motion.span>{tr(<>
          Type a number and watch it split
        </>, <>Scrivi un numero e guardalo dividersi</>)}</span>
      </div>
    </motion.div>

    {/* Input */}
    <div style={{display:"flex",gap:"0.5rem",marginBottom:"0.85rem",alignItems:"center"}}>
      <input value={inputVal}
        onChange={e=>{const raw=e.target.value.replace(/\D/g,"").slice(0,5);setInputVal(raw)}}
        onKeyDown={e=>{if(e.key==="Enter")s5Submit()}}
        maxLength={5} inputMode="numeric"
        aria-label={tr("An even number to split into two primes", "Un numero pari da dividere in due primi")}
        // flex:1 does not stop an input growing past its row: a text field
        // carries its own default width, and without minWidth:0 the padding
        // is simply added on top of it.
        style={{flex:"1 1 0",minWidth:0,padding:"0.7rem 1rem",borderRadius:12,
          border:`2px solid ${pal.warm}50`,background:dark?"#120a04":"#fff",
          color:pal.ink,fontFamily:"'DM Mono',monospace",fontSize:"1.5rem",
          fontWeight:700,outline:"none",textAlign:"center"}} 
      />
      {/* Enter was the only way to submit, and a numeric phone keypad
          commonly has no Enter: typing a number then did nothing at all,
          under a pill reading "type a number, then call its count". */}
      <motion.button whileHover={{scale:1.06,y:-1}} whileTap={{scale:0.93}} onClick={()=>s5Submit()}
        style={{padding:"0.7rem 1.2rem",borderRadius:12,border:"none",cursor:"pointer",
          background:pal.warmF,color:"#fff",fontFamily:"'DM Mono',monospace",
          fontSize:"1.12rem",fontWeight:700,flexShrink:0,boxShadow:`0 3px 12px ${pal.warm}50`}}>{tr(<>
        factor it →
      </>, <>scomponilo →</>)}</motion.button>
    </div>

    {/* Factorisation */}
    <div style={{borderRadius:12,overflow:"hidden",marginBottom:"0.75rem",
      border:`2px solid ${pal.warm}45`}}>
      <div style={{padding:"0.7rem 1.05rem",
        background:dark?`${pal.warm}15`:`${pal.warm}09`,
        borderBottom:`1.5px solid ${pal.warm}25`}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,
          color:pal.warmT,textTransform:"uppercase",letterSpacing:"0.06em"}}>{tr(<>
          Prime factorisation
        </>, <>Fattorizzazione in primi</>)}</div>
      </div>
      <div style={{padding:"0.9rem 1.05rem",background:dark?"#0a0806":"#fff"}}>
        <div className="kaus-nowrap-wide"
          style={{fontFamily:"'DM Mono',monospace",fontSize:"clamp(1.03rem,5.9vw,1.5rem)",
          fontWeight:700,color:pal.warmT,marginBottom:"0.5rem"}}>
          {n} = {factorStr||tr("prime", "primo")}
        </div>
        {/* Factor chips */}
        <div style={{display:"flex",flexWrap:"wrap",gap:"0.3rem",marginBottom:"0.5rem"}}>
          {Object.entries(grouped).map(([p,e])=>(
            <div key={p} style={{padding:"0.3rem 0.7rem",borderRadius:9,
              background:dark?`${pal.viol}20`:`${pal.viol}0d`,
              border:`1.5px solid ${pal.viol}40`,
              fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,
              color:pal.violT}}>
              {p}{e>1?<sup>{e}</sup>:""}{tr(<> (prime</>, <> (primo</>)}{e>1?`, exponent ${e}`:""})
            </div>
          ))}
          {factors.length===1&&n>1&&<div style={{padding:"0.3rem 0.7rem",borderRadius:9,
            background:dark?`${pal.warm}20`:`${pal.warm}0d`,
            border:`1.5px solid ${pal.warm}40`,
            fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.warmT}}>
            {tr(<>{n} is prime
          </>, <>{n} è primo</>)}</div>}
        </div>
      </div>
    </div>
      </>},
      {cue:tr("Now call the count, before you see it", "Ora di' il conteggio, prima di vederlo"), hold:tauCall===null,
       holdNote:tr("Call the count and the way on opens.", "Di' il conteggio e la strada si apre."), node:<>
    {/* Divisor count */}
    <div style={{borderRadius:12,overflow:"hidden",marginBottom:"0.85rem",
      border:`2px solid ${pal.sage}45`}}>
      <div style={{padding:"0.7rem 1.05rem",
        background:dark?`${pal.sage}15`:`${pal.sage}09`,
        borderBottom:`1.5px solid ${pal.sage}25`,
        display:"flex",justifyContent:"space-between",alignItems:"center"}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,
          color:pal.sageT,textTransform:"uppercase",letterSpacing:"0.06em"}}>{tr(<>
          Number of divisors
        </>, <>Numero di divisori</>)}</div>
        <div className="kaus-nowrap-wide"
          style={{fontFamily:"'DM Mono',monospace",fontSize:"clamp(1.03rem,4.5vw,1.5rem)",
          fontWeight:700,color:TXT(tauCall===null?pal.ink2:pal.sageT, dark)}}>
          τ({n}) = {tauCall===null?"?":numDivisors}
        </div>
      </div>
      <div style={{padding:"0.85rem 1.05rem",background:dark?"#0a0806":"#fff"}}>
        {tauCall===null&&<div style={{marginBottom:"0.2rem"}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:700,
            color:pal.ink,lineHeight:1.5,marginBottom:"0.15rem"}}>{tr(<>
            You have the factorisation. Call the count before you see it.
          </>, <>Hai la fattorizzazione. Di' il conteggio prima di vederlo.</>)}</div>
          <div style={{fontSize:"1.2rem",color:pal.ink2,lineHeight:1.6,marginBottom:"0.65rem"}}>{tr(<>
            How many divisors does <b style={{color:pal.warmT,fontFamily:"'DM Mono',monospace"}}>{n}</b> have?
          </>, <>Quanti divisori ha <b style={{color:pal.warmT,fontFamily:"'DM Mono',monospace"}}>{n}</b>?</>)}</div>
          <div style={{display:"flex",gap:"0.5rem",flexWrap:"wrap"}}>
            {tauOptions.map(v=>{
              const wrong=tauWrong===v
              return<motion.button key={v} whileHover={{scale:1.07,y:-2}} whileTap={{scale:0.93}}
                animate={wrong?{x:[0,-6,6,-5,0]}:{}}
                onClick={()=>callTau(v)}
                style={{padding:"0.55rem 1.25rem",borderRadius:12,cursor:"pointer",
                  border:`2px solid ${wrong?"#c04030":pal.sage+"60"}`,
                  background:wrong?"rgba(192,64,48,0.15)":(dark?`${pal.sage}16`:`${pal.sage}0a`),
                  fontFamily:"'DM Mono',monospace",fontSize:"1.5rem",fontWeight:800,
                  color:TXT(wrong?"#c04030":pal.sageT, dark)}}>
                {v}
              </motion.button>
            })}
          </div>
          {tauMissLine&&<motion.div key={tauMiss} initial={{opacity:0,y:-4}} animate={{opacity:1,y:0}}
            style={{marginTop:"0.6rem",padding:"0.6rem 0.85rem",borderRadius:12,
              borderLeft:`4px solid ${pal.warm}`,background:dark?`${pal.warm}12`:`${pal.warm}08`,
              fontSize:"1.2rem",color:pal.ink,lineHeight:1.65}}>
            {tauMissLine}
          </motion.div>}
        </div>}
        {tauCall!==null&&<div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
          lineHeight:1.75,marginBottom:"0.7rem"}}>
          {Object.keys(grouped).length>0&&<>{tr(<>
            For each prime factor, choose an exponent from 0 to its max, independently:
            {"  "}</>, <>Per ogni fattore primo, scegli un esponente da 0 al suo massimo, in modo indipendente:</>)}{Object.entries(grouped).map(([p,e])=>`(${e}+1)=${e+1}`).join(" × ")} = {numDivisors}
          </>}
        </div>}
        {/* Choice-chain visual: makes the multiplication principle behind
            τ(n) tangible, one row of pills per prime, one pill per exponent
            choice, so the (a+1)(b+1)... product is something you can see and
            count instead of only read as a formula. */}
        {tauCall!==null&&Object.keys(grouped).length>0&&<div style={{display:"flex",flexWrap:"wrap",
          alignItems:"center",gap:"0.5rem",marginBottom:"0.85rem",
          padding:"0.7rem 0.8rem",borderRadius:12,
          background:dark?"rgba(255,255,255,0.03)":"rgba(0,0,0,0.02)",
          border:`1px dashed ${pal.sage}45`}}>
          {Object.entries(grouped).map(([p,e],gi)=>(
            <div key={p} style={{display:"flex",alignItems:"center",gap:"0.5rem"}}>
              {gi>0&&<span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",
                color:pal.ink2,fontWeight:700}}>×</span>}
              <div style={{display:"flex",flexDirection:"column",alignItems:"center",gap:"0.3rem"}}>
                {/* This row IS the multiplication principle for τ(n): the
                    per-prime choice count is the number the formula
                    multiplies, so the count reads as a value and the pills
                    sit at the label floor. */}
                {Number(e)+1<=9
                  ?<div style={{display:"flex",gap:"0.2rem"}}>
                    {Array.from({length:Number(e)+1},(_,exp)=>(
                      <div key={exp} style={{padding:"0.18rem 0.42rem",borderRadius:6,
                        background:PRIME_COLS_S5[p]||pal.violF,color:"#fff",
                        fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700}}>
                        {p}<sup>{exp}</sup>
                      </div>
                    ))}
                  </div>
                  :<div style={{padding:"0.18rem 0.5rem",borderRadius:6,
                    background:PRIME_COLS_S5[p]||pal.violF,color:"#fff",
                    fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700}}>
                    {p}<sup>0</sup>…{p}<sup>{e}</sup>
                  </div>}
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:800,
                  color:TXT(PRIME_COLS_S5[p]||pal.viol, dark)}}>{tr(<>{Number(e)+1} choices</>, <>{Number(e)+1} scelte</>)}</div>
              </div>
            </div>
          ))}
          <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",color:pal.ink2,fontWeight:700}}>=</span>
          <div style={{padding:"0.25rem 0.6rem",borderRadius:6,
            background:dark?`${pal.sage}22`:`${pal.sage}12`,border:`1.5px solid ${pal.sage}`,
            fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,color:pal.sageT}}>
            {tr(<>{numDivisors} divisors
          </>, <>{numDivisors} divisori</>)}</div>
        </div>}
        {/* Show all divisors */}
        {tauCall!==null&&!revealed&&allDivisors.length<=48&&<motion.button whileHover={{scale:1.03}} whileTap={{scale:0.96}}
          onClick={()=>setRevealed(true)}
          style={{padding:"0.5rem 1rem",borderRadius:9,cursor:"pointer",
            background:dark?`${pal.sage}22`:`${pal.sage}12`,color:pal.sageT,
            fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,
            border:`1.5px solid ${pal.sage}40`}}>{tr(<>
          show all {numDivisors} divisors →
        </>, <>mostra tutti i {numDivisors} divisori →</>)}</motion.button>}
        {revealed&&<div style={{display:"flex",flexWrap:"wrap",gap:"0.3rem"}}>
          {allDivisors.map(d=>(
            <motion.div key={d} initial={{scale:0,opacity:0}} animate={{scale:1,opacity:1}}
              transition={{type:"spring",stiffness:200,damping:15}}
              style={{padding:"0.22rem 0.5rem",borderRadius:6,
                background:dark?`${pal.sage}15`:`${pal.sage}09`,
                border:`1px solid ${pal.sage}35`,
                fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
                fontWeight:700,color:pal.sageT}}>
              {d}
            </motion.div>
          ))}
        </div>}
      </div>
    </div>
      </>},
      {cue:tr("Where the +1 comes from, and what the count is for", "Da dove viene il +1, e a che cosa serve il conteggio"), node:<>
    {/* Where the +1 comes from, and what the count is FOR. The perfect-square
        result below is the payoff: it follows in two lines from the formula,
        it is genuinely surprising, and it is the kind of thing a school book
        states as a separate fact to remember rather than deriving. Once seen,
        the formula is unforgettable. */}
    <div className="kaus-cardx" style={{borderRadius:16,padding:"1.1rem 1.2rem",marginTop:"1rem",marginBottom:"0.2rem",
      border:`2px solid ${pal.viol}`,background:dark?`${pal.viol}12`:`${pal.viol}08`}}>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:800,color:pal.ink,
        lineHeight:1.35,marginBottom:"0.4rem"}}>{tr(<>
        Where does the <span style={{color:pal.violT}}>+1</span> come from?
      </>, <>Da dove viene il <span style={{color:pal.violT}}>+1</span>?</>)}</div>
      <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75,marginBottom:"0.85rem"}}>{tr(<>
        From the right to use <b style={{color:pal.violT,fontWeight:800}}>none</b> of
        that prime. An exponent of a gives you a+1 choices, 0 through a, not a, and
        forgetting the zero is the one mistake people make here. It is the
        multiplication principle again: one independent decision per prime.
      </>, <>Dal diritto di non usare <b style={{color:pal.violT,fontWeight:800}}>nessuna</b> copia di quel primo. Un esponente a ti dà a+1 scelte, da 0 ad a, non a, e dimenticare lo zero è l'unico errore che si fa qui. È di nuovo il principio di moltiplicazione: una decisione indipendente per ogni primo.</>)}</div>
      <div style={{borderTop:`1px solid ${pal.viol}44`,paddingTop:"0.85rem"}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
          letterSpacing:"0.06em",textTransform:"uppercase",color:pal.violT,marginBottom:"0.3rem"}}>{tr(<>
          A two line consequence worth knowing
        </>, <>Una conseguenza di due righe che vale la pena sapere</>)}</div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:800,
          color:pal.ink,lineHeight:1.35,marginBottom:"0.4rem"}}>{tr(<>
          A number has an <span style={{color:pal.violT}}>odd</span> number of divisors
          exactly when it is a perfect square.
        </>, <>Un numero ha un numero <span style={{color:pal.violT}}>dispari</span> di divisori esattamente quando è un quadrato perfetto.</>)}</div>
        <div style={{marginBottom:"0.55rem"}}>
          <ExBeats dark={dark} accent={pal.viol} beats={[
            {k:tr("Divisors come in pairs", "I divisori vengono a coppie"), read:<>{tr(<>d partners with n/d, and the only way to miss out
              is to be <b style={{color:pal.violT,fontWeight:800}}>your own partner</b>, which
              needs d × d = n.</>, <>d fa coppia con n/d, e l'unico modo per restare fuori è essere <b style={{color:pal.violT,fontWeight:800}}>il proprio compagno</b>, il che richiede d × d = n.</>)}</>},
            {k:tr("So the count is even", "Quindi il conteggio è pari"), read:<>{tr(<>Except for squares, which keep one in the
              middle.</>, <>Tranne per i quadrati, che ne tengono uno nel mezzo.</>)}</>},
            {k:tr("And the formula agrees", "E la formula è d'accordo"), read:<>{tr(<>(a+1)(b+1)… is odd only when every exponent is
              even, which is what a square is.</>, <>(a+1)(b+1)… è dispari solo quando ogni esponente è pari, che è proprio quello che è un quadrato.</>)}</>},
          ]}/>
        </div>
        <div style={{display:"flex",flexWrap:"wrap",gap:"0.45rem"}}>
          {[{n:"12",d:"1,2,3,4,6,12",c:tr("6 divisors, even", "6 divisori, pari")},
            {n:"36",d:"1,2,3,4,6,9,12,18,36",c:tr("9 divisors, odd, and 6×6=36", "9 divisori, dispari, e 6×6=36")}].map(({n,d,c},i)=>(
            <div key={i} style={{flex:"1 1 220px",borderRadius:12,padding:"0.6rem 0.8rem",
              background:pal.card,border:`1.5px solid ${i===1?pal.viol:pal.bdr}`}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",fontWeight:800,
                color:TXT(i===1?pal.viol:pal.ink, dark),lineHeight:1.3}}>{n}</div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",color:pal.ink2,
                lineHeight:1.45,wordBreak:"break-word"}}>{d}</div>
              <div style={{fontSize:"1.12rem",color:TXT(i===1?pal.viol:pal.ink2, dark),fontWeight:700,
                marginTop:"0.2rem"}}>{c}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
      </>},
    ]}/>

    {/* THE CLOSING DRILL IS GONE. One more multiple choice after the
        slide had already shown the thing, and the reader is three
        screens from where the idea was. The question now lives in
        practice, which is where a drill earns its keep. */}
    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div className="kaus-cardx" style={{padding:"1rem 1.1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.11)",
        border:`1.5px solid ${pal.sage}`}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:800,
          color:pal.ink,lineHeight:1.4,marginBottom:"0.35rem"}}>{tr(<>
          The factorisation was never just a decomposition.
        </>, <>La fattorizzazione non è mai stata solo una scomposizione.</>)}</div>
        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75}}>{tr(<>
          It is a <b style={{color:pal.sageT,fontWeight:800}}>complete specification</b>.
          How many divisors, which ones, whether n is a square, what it shares with
          another number: all of it is already sitting in the exponents, and none of
          it requires looking at n again.
        </>, <>È una <b style={{color:pal.sageT,fontWeight:800}}>specifica completa</b>. Quanti divisori, quali, se n è un quadrato, che cosa ha in comune con un altro numero: tutto sta già negli esponenti, e niente richiede di guardare di nuovo n.</>)}</div>
      </div>
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label={tr("τ(n)=(a+1)(b+1)… · the +1 is the zero exponent · odd divisor count ⟺ perfect square", "τ(n)=(a+1)(b+1)… · il +1 è l'esponente zero · numero dispari di divisori ⟺ quadrato perfetto")}/>
      <Next dark={dark} onClick={next} label={tr("Building the gcd out of the pair →", "Costruire il MCD con la coppia →")}/>
    </motion.div>}
  </>
}

function NT_S6({next,dark}){
  const tally = useSlideTallies()
  const pal=P(dark)
  const[phase,setPhase]=useState(0) // 0=bezout meaning, 1=modular inverse
  const[a,setA]=useState(7)
  const[m,setM]=useState(11)
  const[aIn,setAIn]=useState("7")
  const[mIn,setMIn]=useState("11")
  const[revealed,setRevealed]=useState(false)
  const[ans,setAns]=useState(null)
  const ok=ans
  const tabRef=useRef(null)
  const later=useTimers()
  // The inverse is hunted, not printed. Every k tried shows a·k and where it
  // lands mod m, which is the only way to SEE the fact this slide is about:
  // when gcd(a,m)=1 those landings sweep every residue, so 1 is reachable;
  // when it is not, they only ever land on multiples of the gcd and 1 never
  // appears. The Bézout route is revealed after the hunt, as the thing that
  // would have found it without searching, which is what makes it worth
  // having.
  const[hunt,setHunt]=useState([])      // [{k, prod, r}] in the order tried
  const[found,setFound]=useState(null)  // the k that worked
  const[kIn,setKIn]=useState("")
  const[shake,setShake]=useState(null)
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",9000)},[])
  useEffect(()=>{setHunt([]);setFound(null);setKIn("");setShake(null)},[a,m])
  function s6Submit(){const va=parseInt(aIn);const vm=parseInt(mIn);if(!isNaN(va)&&va>=1)setA(va);if(!isNaN(vm)&&vm>=2)setM(vm)}

  // Extended GCD, returning {g, x, y}
  function extGcd(a,b){
    if(b===0)return{g:a,x:1,y:0}
    const r=extGcd(b,a%b)
    return{g:r.g,x:r.y,y:r.x-Math.floor(a/b)*r.y}
  }

  // Bézout for fixed example: 35 and 12
  const EX_A=35, EX_B=12
  const ex=extGcd(EX_A,EX_B)

  // Modular inverse: a^-1 mod m
  const g_am=extGcd(a,m)
  const coprime=g_am.g===1
  const inv=coprime?((g_am.x%m)+m)%m:null

  // Verify: a * inv ≡ 1 (mod m)
  const verify=inv!==null?(a*inv)%m:null

  function tryK(raw){
    const k=parseInt(raw)
    if(isNaN(k)||k<1||k>=m||found!==null)return
    if(hunt.some(h=>h.k===k)){setShake(k);later(()=>setShake(null),420);return}
    const prod=a*k, r=prod%m
    setHunt(h=>[...h,{k,prod,r}])
    setKIn("")
    tally.mark("inverse", r===1)
    if(r===1){playSound("correct");setFound(k)}
    else{playSound("wrong");setShake(k);later(()=>setShake(null),420)}
  }
  // Small m gets a row of every candidate, which is the version worth
  // playing: you watch the landings sweep the residues. Past that the row
  // would not fit on a phone, so the same handler takes a typed k instead.
  const huntChips=m<=20
  const landed=new Map(hunt.map(h=>[h.k,h.r]))


  // Pi watched this question in silence before. A miss now brings a real
  // hand on the first attempt, because a second blind guess teaches nothing.
  const pi = useCoachCompanion({ dark, wrongThreshold: 1 })

  return<>
    <CoachTakeover {...pi.takeoverProps}/>
    <SlideIntro dark={dark} beats={[{mood:"idle",eyebrow:"Coach Pi",text:tr("The gcd is not just a number you find. It is a number you can build out of the two you started with, every single time.", "Il MCD non è solo un numero che trovi. È un numero che puoi costruire con i due da cui sei partito, ogni singola volta.")}]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}}>
      <div className="kaus-eyebrow" style={{display:"flex",alignItems:"center",gap:"0.55rem",marginBottom:"1.3rem"}}>
        <div style={{width:"20px",height:"3px",borderRadius:"2px",background:pal.warm,flexShrink:0}}/>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700,
          color:pal.warmT,textTransform:"uppercase",letterSpacing:"0.1em"}}>{tr(<>
          Bézout’s identity
        </>, <>L'identità di Bézout</>)}</div>
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.82rem",fontWeight:800,letterSpacing:"-0.015em",
        color:pal.ink,lineHeight:1.2,marginBottom:"0.65rem"}}>{tr(<>
        Take two numbers. Multiply each by something and add.<br/>
        <span style={{color:pal.warmT}}>The smallest positive thing you can hit is their gcd. Always.</span></>, <>Prendi due numeri. Moltiplica ciascuno per qualcosa e somma.<br/><span style={{color:pal.warmT}}>La cosa positiva più piccola che riesci a ottenere è il loro MCD. Sempre.</span></>)}
      </div>
      {/* Bézout's identity itself is the hero, with the two coefficients
          coloured the way the worked example colours them. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
        lineHeight:1.85,marginBottom:"0.6rem"}}>
        {/* THE CLAIM WAS ON THIS SCREEN FOUR TIMES. Pi says it, the heading
            says it in words, this sentence said it again, and the formula
            under it says it in symbols. The sentence keeps the one thing
            that is only here, the bridge from the gcd the reader can
            already find, and hands over to the formula. */}{tr(<>
        Finding gcd(a, b) you can already do. This is the half nobody mentioned to me.
      </>, <>Trovare MCD(a, b) lo sai già fare. Questa è la metà di cui nessuno mi aveva parlato.</>)}</div>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"clamp(1.75rem,7.2vw,2.3rem)",fontWeight:800,
        lineHeight:1.25,marginBottom:"0.6rem",textAlign:"center",wordBreak:"break-word"}}>
        {tr(<><span style={{color:pal.ink}}>gcd(a, b) = </span>
        <span style={{color:pal.warmT}}>a·x</span>
        <span style={{color:pal.ink}}> + </span>
        <span style={{color:pal.sageT}}>b·y</span></>, <><span style={{color:pal.ink}}>MCD(a, b) = </span><span style={{color:pal.warmT}}>a·x</span><span style={{color:pal.ink}}> + </span><span style={{color:pal.sageT}}>b·y</span></>)}
      </div>
      {/* THIS LINE USED TO ASK THE READER FOR PATIENCE. "Bear with me",
          under a sentence that had just called it the reason RSA exists,
          which is a promise and an apology in the same breath. Taking the
          apology out was not the repair: if you know the next thing is going
          to be dull, the job is to find the game inside it, not to warn
          somebody it is coming.
          The game was sitting in the formula. ax + by is two jugs. x and y
          are how many times each one goes in, a minus sign is a jug you tip
          back out, and the amounts you can be left holding are exactly the
          multiples of the gcd. The two jugs are 35 and 12 on purpose: those
          are the numbers the first tab then hunts coefficients for, and the
          answer it finds, x = −1 and y = 3, reads as fill the small one
          three times and pour the big one away once. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
        lineHeight:1.75,marginBottom:"0.5rem"}}>{tr(<>
        Two jugs, one holding 35 litres and one holding 12, and a tap. Fill them and tip them
        out as often as you like, in any order.{" "}
        <b style={{color:pal.warmT,fontWeight:800}}>The only amounts you can ever be left
        holding are the multiples of their gcd.</b></>, <>Due brocche, una da 35 litri e una da 12, e un rubinetto. Riempile e svuotale quante volte vuoi, in qualunque ordine. <b style={{color:pal.warmT,fontWeight:800}}>Le uniche quantità che puoi ritrovarti in mano sono i multipli del loro MCD.</b></>)}
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink2,
        lineHeight:1.75,marginBottom:"0.85rem"}}>{tr(<>
        That is the whole of the formula above: x and y count how many times each jug went in,
        and a minus sign is a jug you poured back out. Which is also, unreasonably, why RSA
        exists.
      </>, <>È tutta la formula qui sopra: x e y contano quante volte è entrata ciascuna brocca, e un segno meno è una brocca che hai versato via. Ed è anche, irragionevolmente, il motivo per cui esiste RSA.</>)}</div>
    </motion.div>

    {/* Phase tabs */}
    <PartSwitch dark={dark} innerRef={tabRef} accent={pal.warm} accentF={pal.warmF}
      at={phase} onPick={i=>{setPhase(i);setTimeout(()=>tabRef.current?.scrollIntoView({behavior:"instant",block:"start"}),50)}}
      parts={[{title:tr("What Bézout says", "Che cosa dice Bézout"),sub:tr("the gcd built from the pair", "il MCD costruito con la coppia")},{title:tr("Modular inverses", "Inversi modulari"),sub:tr("what the identity buys", "che cosa ti compra l'identità")}]}/>

    {/* TAB 0: What Bézout says */}
    {phase===0&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}>

      {/* The theorem */}
      <div style={{borderRadius:12,overflow:"hidden",marginBottom:"0.75rem",
        border:`2px solid ${pal.warm}50`,
        boxShadow:dark?`0 4px 16px ${pal.warm}18`:`0 3px 12px ${pal.warm}10`}}>
        <div style={{padding:"0.8rem 1.15rem",
          background:dark?"linear-gradient(135deg,#1a0a02,#2e1508)":"linear-gradient(135deg,#fff8f0,#ffe4c4)",
          borderBottom:`1.5px solid ${pal.warm}28`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,
            color:pal.warmT,textTransform:"uppercase",letterSpacing:"0.09em",marginBottom:"0.25rem"}}>{tr(<>
            Bézout’s Identity
          </>, <>L'identità di Bézout</>)}</div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:700,color:pal.warmT}}>{tr(<>
            For any integers a and b, there exist integers x, y such that:
          </>, <>Per qualunque coppia di interi a e b, esistono interi x, y tali che:</>)}</div>
          {/* Bézout's identity is the one object this whole slide is about,
              so it is at hero size in serif with the two halves coloured: the
              combination you build on the left, the gcd it is forced to equal
              on the right. At the same size, font and colour as the sentence
              introducing it, nothing separates the theorem from its
              preamble. */}
          <div className="kaus-nowrap-wide"
            style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.2rem, 5.6vw, 2.4rem)",
            fontWeight:800,letterSpacing:"-0.02em",color:pal.ink,lineHeight:1.25,
            marginTop:"0.45rem",textAlign:"center"}}>
            {tr(<><span style={{color:pal.violT}}>a·x + b·y</span> ={" "}
            <span style={{color:pal.warmT}}>gcd(a, b)</span></>, <><span style={{color:pal.violT}}>a·x + b·y</span> = <span style={{color:pal.warmT}}>MCD(a, b)</span></>)}
          </div>
        </div>
        <div className="kaus-cardx" style={{padding:"0.9rem 1.15rem",background:dark?"#0e0804":"#fffbf7",
          display:"flex",flexDirection:"column",gap:"0.5rem"}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.85}}>{tr(<>
            There is no reason this should be true, and <strong style={{color:pal.warmT}}>the coefficients are
            allowed to be negative</strong>, which one of them usually is.
          </>, <>Non c'è nessuna ragione per cui questo debba essere vero, e <strong style={{color:pal.warmT}}>i coefficienti possono essere negativi</strong>, cosa che di solito uno dei due è.</>)}</div>
          {/* Concrete example */}
          <div style={{borderRadius:12,overflow:"hidden",border:`1.5px solid ${pal.warm}40`}}>
            <div style={{padding:"0.55rem 0.9rem",
              background:dark?`${pal.warm}14`:`${pal.warm}09`,
              borderBottom:`1px solid ${pal.warm}25`,
              fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:700,color:pal.warmT}}>{tr(<>
              Concrete example: gcd(35, 12)
            </>, <>Esempio concreto: MCD(35, 12)</>)}</div>
            <div style={{padding:"0.75rem 0.9rem",background:dark?"rgba(0,0,0,0.15)":"#fff"}}>
              {/* A WORKED CALCULATION WAS WRITTEN OUT AS PROSE. Five
                  equations ran inside one 78-word sentence, and the whole
                  point of the method is that you go DOWN and then come back
                  UP: two directions nobody can see when both sit on the
                  same line. The two halves are now two halves. */}
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
                lineHeight:1.78,marginBottom:"0.5rem"}}>{tr(<>
                gcd(35, 12) = 1, so Bézout promises whole numbers x and y with
                35x + 12y = 1. Here is the hunt for them, on this very pair.
              </>, <>MCD(35, 12) = 1, quindi Bézout promette numeri interi x e y con 35x + 12y = 1. Ecco la caccia, proprio su questa coppia.</>)}</div>
              <div style={{display:"grid",gap:"0.5rem",marginBottom:"0.55rem",
                gridTemplateColumns:"repeat(auto-fit, minmax(min(215px, 100%), 1fr))"}}>
                {[
                  {dir:tr("Down the ladder", "Giù per la scala"), lines:["35 = 2×12 + 11","12 = 1×11 + 1"],
                   tail:tr("the ordinary Euclid, until the remainder is 1", "il solito Euclide, finché il resto è 1")},
                  {dir:tr("And back up", "E di nuovo su"), lines:["1 = 12 − 11","  = 12 − (35 − 2×12)","  = 3×12 − 35"],
                   tail:tr("every remainder swapped for the line that made it", "ogni resto sostituito con la riga che l'ha prodotto")},
                ].map(({dir,lines,tail})=>(
                  <div key={dir} style={{borderRadius:12,padding:"0.6rem 0.8rem",minWidth:0,
                    border:`1.5px solid ${pal.warm}33`,borderLeft:`4px solid ${pal.warm}`,
                    background:dark?`${pal.warm}0c`:`${pal.warm}07`}}>
                    <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
                      letterSpacing:"0.1em",textTransform:"uppercase",color:pal.warmT,
                      marginBottom:"0.3rem"}}>{dir}</div>
                    {lines.map(l=>(
                      // A LINE OF ARITHMETIC THAT HAS TO BE SCROLLED SIDEWAYS
                      // IS A LINE NOBODY READS. Measured at 390: the longest
                      // of these, "= 12 - (35 - 2x12)", is 220px of type in a
                      // 184px box, so a third of the back-substitution sat off
                      // the right edge behind an overflow nobody is told
                      // about. The lines must stay on one line (they are a
                      // worked calculation and wrapping one mid-expression is
                      // worse), so the type gives way instead, down to what
                      // fits on the narrowest screen this app is built for and
                      // back to full size the moment there is room.
                      <div key={l} style={{fontFamily:"'DM Mono',monospace",
                        fontSize:"clamp(0.94rem, 3.6vw, 1.14rem)",
                        fontWeight:700,color:pal.ink,lineHeight:1.6,whiteSpace:"pre",
                        overflowX:"auto"}}>{l}</div>
                    ))}
                    <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.12rem",color:pal.ink2,
                      lineHeight:1.6,marginTop:"0.3rem"}}>{tail}</div>
                  </div>
                ))}
              </div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
                lineHeight:1.78,marginBottom:"0.5rem"}}>{tr(<>
                That second column is what “Euclid backwards” means:{" "}
                <strong style={{color:pal.warmT,fontWeight:800}}>each remainder is replaced by
                the line that produced it</strong>, until only 35 and 12 are left standing.
              </>, <>Quella seconda colonna è il significato di "Euclide al contrario": <strong style={{color:pal.warmT,fontWeight:800}}>ogni resto viene sostituito con la riga che l'ha prodotto</strong>, finché restano in piedi solo 35 e 12.</>)}</div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:700,
                color:pal.warmT,marginBottom:"0.3rem"}}>
                35·({neg(ex.x)}) + 12·({neg(ex.y)}) = {neg(EX_A*ex.x + EX_B*ex.y)}
              </div>
              <div style={{display:"flex",flexDirection:"column",gap:"0.25rem",marginTop:"0.3rem"}}>
                {[
                  neg(`35 × ${ex.x} = ${35*ex.x}`),
                  neg(`12 × ${ex.y} = ${12*ex.y}`),
                  neg(tr(`sum: ${35*ex.x} + ${12*ex.y} = ${35*ex.x+12*ex.y} = gcd(35,12) ✓`, `somma: ${35*ex.x} + ${12*ex.y} = ${35*ex.x+12*ex.y} = MCD(35,12) ✓`)),
                ].map((line,i)=>(
                  // The arithmetic that checks Bézout on a concrete pair sits
                  // at the body size, not under it: it is the step that
                  // closes the example, and smaller type makes it read as a
                  // footnote to the sentence promising it.
                  <div key={i} style={{fontFamily:"'DM Mono',monospace",fontSize:i===2?"1.25rem":"1.15rem",
                    color:TXT(i===2?pal.warmT:pal.ink2, dark),fontWeight:i===2?800:500,
                    padding:"0.2rem 0"}}>{line}</div>
                ))}
              </div>
            </div>
          </div>

          {/* THE HEADLINE'S OWN CLAIM WAS BEHIND THIS BUTTON. The slide is
              headed "the smallest positive thing you can hit is their gcd,
              always", and the card the reader sees states only the weaker
              existence form; the smallest-positive line is the last of the
              three below, which used to be hidden until this was pressed.
              The button stays as a way of choosing when to read the
              argument, and marks itself spent, but the argument is no
              longer the thing being withheld: see the gate below, which
              opens on `true`. */}
          {!revealed&&<motion.button whileHover={{scale:1.03,y:-1}} whileTap={{scale:0.96}}
            onClick={()=>setRevealed(true)}
            style={{padding:"0.6rem 1rem",borderRadius:12,border:"none",cursor:"pointer",
              background:pal.warmF,color:"#fff",alignSelf:"flex-start",
              fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,
              boxShadow:`0 3px 12px ${pal.warm}50`}}>
            {/* The label names the act of pressing it, not the topic behind
                it. */}{tr(<>
            Show why a solution always exists →
          </>, <>Mostra perché una soluzione esiste sempre →</>)}</motion.button>}

          {<motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
            style={{display:"flex",flexDirection:"column",gap:"0.45rem"}}>
            {[
              {bold:true,col:pal.viol,
               t:tr("The set of all numbers of the form ax + by (for integer x, y) is exactly the set of multiples of gcd(a, b).", "L'insieme di tutti i numeri della forma ax + by (con x, y interi) è esattamente l'insieme dei multipli di MCD(a, b).")},
              // The gcd divides a and b, so it divides every combination of
              // them. The converse, that every multiple of the gcd divides
              // both a and b, is false in both directions: 12 is a multiple
              // of gcd(12,18)=6 and does not divide 18. The half stated here
              // is the one the reader needs and the one the other two lines
              // rest on.
              {t:<>{tr(<>Why? The gcd divides a and it divides b, so it divides ax + by whatever x and y are. Every value a combination can take is therefore a multiple of it. Running Euclid’s algorithm backwards and collecting the steps{" "}
                <strong style={{color:TXT(pal.viol, dark),fontWeight:800}}>produces an x and a y that hit the gcd exactly</strong>.</>, <>Perché? Il MCD divide a e divide b, quindi divide ax + by qualunque siano x e y. Ogni valore che una combinazione può assumere è quindi un suo multiplo. Far girare l'algoritmo di Euclide al contrario e raccogliere i passi <strong style={{color:TXT(pal.viol, dark),fontWeight:800}}>produce un x e un y che colpiscono esattamente il MCD</strong>.</>)}</>},
              {bold:true,col:pal.viol,
               t:tr("So the smallest positive value ax + by can reach is precisely gcd(a, b). That’s Bézout.", "Quindi il valore positivo più piccolo che ax + by può raggiungere è proprio MCD(a, b). Questo è Bézout.")},
            ].map(({bold,t,col},i)=>(
              <div key={i} style={{padding:"0.6rem 0.85rem",borderRadius:12,
                background:bold?(dark?`${pal.viol}14`:`${pal.viol}09`):(dark?"rgba(255,255,255,0.03)":"rgba(0,0,0,0.02)"),
                borderLeft:`3px solid ${bold?pal.viol:pal.viol+"35"}`,
                fontFamily:bold?"'DM Mono',monospace":"'Fraunces',serif",
                fontSize:"1.3rem",fontWeight:bold?700:400,
                color:TXT(bold?(col||pal.viol):pal.ink, dark),lineHeight:1.82}}>
                {fixExp(t)}
              </div>
            ))}
          </motion.div>}
        </div>
      </div>

      {/* Bridge */}
      <motion.button whileHover={{scale:1.03,y:-1}} whileTap={{scale:0.96}}
        onClick={()=>{setPhase(1);setTimeout(()=>tabRef.current?.scrollIntoView({behavior:"instant",block:"start"}),50)}}
        className="kaus-cardx" style={{width:"100%",padding:"0.85rem 1.1rem",borderRadius:12,cursor:"pointer",
          background:dark?`${pal.sage}20`:`${pal.sage}10`,
          border:`2px solid ${pal.sage}60`,marginBottom:"0.85rem",
          display:"flex",alignItems:"center",justifyContent:"space-between",gap:"0.5rem",
          boxShadow:dark?`0 5px 18px ${pal.sage}28`:`0 4px 14px ${pal.sage}20`,
          position:"relative",overflow:"hidden"}}>
        {/* Pulsing border indicator */}
        <div style={{position:"absolute",top:0,left:0,right:0,height:3,
          background:`linear-gradient(90deg,${pal.sage},${pal.sage}80,${pal.sage})`,
          borderRadius:"12px 12px 0 0"}}/>
        <div style={{textAlign:"left"}}>
          {/* The cue names the idea waiting behind the tap, not the position
              of the beat that holds it. "Part two" is true of whichever beat
              happens to sit second and tells the reader nothing about what
              is in it. */}
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,
            color:pal.sageT,textTransform:"uppercase",letterSpacing:"0.08em",marginBottom:"0.2rem",
            display:"flex",alignItems:"center",gap:"0.4rem"}}>
            {/* Same two faults as the gate on slide 3: "next up" promises the
                 next slide when this opens a tab of this one, and the line
                 under it repeated the eyebrow. "Something extraordinary" was a
                 promise of wonder standing where the fact fits. */}
            {tr(<><span style={{fontSize:"1.12rem"}}>👉</span>
            <span>modular inverses</span></>, <><span style={{fontSize:"1.12rem"}}>👉</span><span>inversi modulari</span></>)}
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:700,color:pal.ink}}>{tr(<>
            When gcd(a, m) = 1, Bézout hands back division.
          </>, <>Quando MCD(a, m) = 1, Bézout restituisce la divisione.</>)}</div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.03rem",color:pal.ink2,marginTop:"0.1rem"}}>{tr(<>
            The same step that produces an RSA private key.
          </>, <>Lo stesso passo che produce una chiave privata RSA.</>)}</div>
        </div>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,color:"#fff",flexShrink:0,padding:"0.35rem 0.65rem",borderRadius:6,background:pal.sageF,boxShadow:`0 2px 8px ${pal.sage}50`}}>{tr(<>tap →</>, <>tocca →</>)}</div>
      </motion.button>
    </motion.div>}

    {/* TAB 1: Modular inverses */}
    {phase===1&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}>

      {/* A route through part two. Stated, then done by hand, then placed:
          three things, and all three on one screen is a wall the reader
          scans instead of reads. The middle beat holds until an inverse
          has actually been found, because the two beats either side of it
          only mean anything once it has. */}
      <Path stack dark={dark} col={pal.warm} beats={[
        {node:<>
      {/* Step 1: the logical leap from Bézout */}
      <div style={{borderRadius:12,overflow:"hidden",marginBottom:"0.75rem",
        border:`2px solid ${pal.warm}45`,
        boxShadow:dark?`0 4px 16px ${pal.warm}18`:`0 3px 12px ${pal.warm}10`}}>
        <div style={{padding:"0.75rem 1.15rem",
          background:dark?"linear-gradient(135deg,#1a0a02,#2e1508)":"linear-gradient(135deg,#fff8f0,#ffe4c4)",
          borderBottom:`1.5px solid ${pal.warm}28`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,
            color:pal.warmT,textTransform:"uppercase",letterSpacing:"0.09em",marginBottom:"0.2rem"}}>{tr(<>
            From Bézout to modular inverses
          </>, <>Da Bézout agli inversi modulari</>)}</div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:700,color:pal.ink}}>{tr(<>
            Make gcd(a, m) = 1 and you get division back.
          </>, <>Fai in modo che MCD(a, m) = 1 e riottieni la divisione.</>)}</div>
        </div>
        <div className="kaus-cardx" style={{padding:"0.9rem 1.15rem",background:dark?"#0e0804":"#fffbf7",
          display:"flex",flexDirection:"column",gap:"0.6rem"}}>

          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.88}}>{tr(<>
            Bézout says: there exist integers x, y with{" "}
            <strong style={{color:pal.warmT}}>ax + my = 1</strong>.
          </>, <>Bézout dice: esistono interi x, y con <strong style={{color:pal.warmT}}>ax + my = 1</strong>.</>)}</div>

          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.88}}>{tr(<>
            Now take both sides mod m.
            The term <strong style={{color:pal.violT}}>my</strong> is a multiple of m,
            so <strong style={{color:pal.violT}}>my ≡ 0 (mod m)</strong>.
            It vanishes.
          </>, <>Ora prendi entrambi i lati mod m. Il termine <strong style={{color:pal.violT}}>my</strong> è un multiplo di m, quindi <strong style={{color:pal.violT}}>my ≡ 0 (mod m)</strong>. Sparisce.</>)}</div>

          <div style={{padding:"0.6rem 0.9rem",borderRadius:12,
            background:dark?`${pal.warm}12`:`${pal.warm}08`,
            borderLeft:`4px solid ${pal.warm}`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",
              fontWeight:700,color:pal.warmT,marginBottom:"0.2rem"}}>{tr(<>
              ax ≡ 1 (mod m)
            </>, <>ax ≡ 1 (mod m)</>)}</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
              color:pal.ink,lineHeight:1.75}}>{tr(<>
              That x is the <strong style={{color:pal.warmT}}>modular inverse</strong> of a mod m.
              Written <strong style={{color:pal.warmT}}>a⁻¹ (mod m)</strong>.
              It plays the same role as 1/a in regular arithmetic,
              multiplying by it “undoes” multiplication by a.
            </>, <>Quell'x è l'<strong style={{color:pal.warmT}}>inverso modulare</strong> di a mod m. Si scrive <strong style={{color:pal.warmT}}>a⁻¹ (mod m)</strong>. Ha lo stesso ruolo di 1/a nell'aritmetica normale: moltiplicare per lui "annulla" la moltiplicazione per a.</>)}</div>
          </div>

          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.88}}>
            {tr(<><strong style={{color:pal.sageT}}>This only exists when gcd(a, m) = 1</strong>. If a and m share a factor, then ax and m are
            both multiples of it, so whatever ax leaves behind mod m is a multiple of it as
            well, and 1 is not. The panel below lets you try to break that.
          </>, <><strong style={{color:pal.sageT}}>Esiste solo quando MCD(a, m) = 1</strong>. Se a e m hanno un fattore in comune, allora ax e m sono entrambi suoi multipli, quindi qualunque cosa ax lasci mod m è anch'essa un suo multiplo, e 1 non lo è. Il pannello qui sotto ti lascia provare a romperlo.</>)}</div>
        </div>
      </div>

      {/* RSA connection */}
      <div className="kaus-cardx" style={{padding:"0.85rem 1.1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?`${pal.warm}10`:`${pal.warm}07`,
        borderTop: `2px solid ${pal.warm}40`, borderRight: `2px solid ${pal.warm}40`, borderBottom: `2px solid ${pal.warm}40`,borderLeft:`5px solid ${pal.warm}`}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,
          color:pal.warmT,textTransform:"uppercase",letterSpacing:"0.07em",marginBottom:"0.4rem"}}>{tr(<>
          Why this matters: RSA
        </>, <>Perché conta: RSA</>)}</div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.85}}>{tr(<>
          In RSA, the private key d must satisfy{" "}
          <strong style={{color:pal.warmT}}>e·d ≡ 1 (mod φ(n))</strong>, which is exactly the
          modular inverse of e mod φ(n). Number theory from 300 BC, running inside your browser’s
          HTTPS.
        </>, <>In RSA, la chiave privata d deve soddisfare <strong style={{color:pal.warmT}}>e·d ≡ 1 (mod φ(n))</strong>, che è esattamente l'inverso modulare di e mod φ(n). Teoria dei numeri del 300 a.C., che gira dentro l'HTTPS del tuo browser.</>)}</div>
      </div>
        </>},
        {cue:tr("Now find one by hand", "Ora trovane uno a mano"), hold:found===null,
         holdNote:tr("Find the inverse and the way on opens.", "Trova l'inverso e la strada si apre."), node:<>
      {/* Interactive playground */}
      <div style={{borderRadius:12,overflow:"hidden",marginBottom:"0.75rem",
        border:`2px solid ${pal.sage}50`,
        boxShadow:dark?`0 4px 16px ${pal.sage}18`:`0 3px 12px ${pal.sage}10`}}>
        <div style={{padding:"0.7rem 1.15rem",
          background:dark?`${pal.sage}18`:`${pal.sage}0c`,
          borderBottom:`1.5px solid ${pal.sage}28`,
          fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:700,color:pal.ink}}>{tr(<>
          Find the inverse of{" "}</>, <>Trova l'inverso di{" "}</>)}
          <input value={aIn} aria-label={tr("The number to invert", "Il numero da invertire")}
            onChange={e=>{const raw=e.target.value.replace(/\D/g,'').slice(0,3);setAIn(raw)}}
            onKeyDown={e=>{if(e.key==="Enter")s6Submit()}}
            inputMode="numeric" maxLength={3}
            style={{width:54,padding:"0.15rem 0.4rem",borderRadius:6,
              border:`2px solid ${pal.sage}60`,
              background:dark?"rgba(0,0,0,0.35)":"rgba(255,255,255,0.9)",
              color:pal.sageT,fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",
              fontWeight:700,outline:"none",textAlign:"center",display:"inline-block",
              verticalAlign:"middle"}}
          />
          {tr(<>{" "}mod{" "}</>, <>{" "}mod{" "}</>)}
          <input value={mIn} aria-label={tr("The modulus", "Il modulo")}
            onChange={e=>{const raw=e.target.value.replace(/\D/g,'').slice(0,3);setMIn(raw)}}
            onKeyDown={e=>{if(e.key==="Enter")s6Submit()}}
            inputMode="numeric" maxLength={3}
            style={{width:54,padding:"0.15rem 0.4rem",borderRadius:6,
              border:`2px solid ${pal.sage}60`,
              background:dark?"rgba(0,0,0,0.35)":"rgba(255,255,255,0.9)",
              color:pal.sageT,fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",
              fontWeight:700,outline:"none",textAlign:"center",display:"inline-block",
              verticalAlign:"middle"}}
          />
          <motion.button whileHover={{scale:1.08,y:-1}} whileTap={{scale:0.93}}
            onClick={()=>s6Submit()}
            style={{padding:"0.3rem 0.9rem",borderRadius:6,border:"none",cursor:"pointer",
              background:pal.sageF,color:"#fff",display:"inline-block",verticalAlign:"middle",
              marginLeft:"0.4rem",
              fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:700,
              boxShadow:`0 2px 8px ${pal.sage}50`}}>
            →
          </motion.button>
        </div>

        <div className="kaus-cardx" style={{padding:"0.9rem 1.15rem",background:dark?"#0a0806":"#fff",
          display:"flex",flexDirection:"column",gap:"0.55rem"}}>

          {/* Step 1: gcd check */}
          <div style={{display:"flex",alignItems:"flex-start",gap:"0.6rem"}}>
            <div style={{width:32,height:32,borderRadius:6,flexShrink:0,marginTop:"0.05rem",
              background:coprime?pal.sageF:"#c04030",
              display:"flex",alignItems:"center",justifyContent:"center",
              fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700,color:"#fff"}}>
              1
            </div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.78}}>{tr(<>
              Is gcd({a}, {m}) = 1?{" "}</>, <>MCD({a}, {m}) = 1?{" "}</>)}
              {coprime
                ?<strong style={{color:pal.sageT}}>{tr(<>Yes, they are coprime, so an inverse is out there.</>, <>Sì, sono coprimi, quindi un inverso esiste.</>)}</strong>
                :<>{tr(<><strong style={{color:TXT("#c04030", dark)}}>No: gcd({a},{m}) = {g_am.g}.</strong>{" "}
                  Bézout still applies, it just gets you down to {g_am.g} and no further, never
                  to 1. Hunt anyway, and watch where the products land.</>, <><strong style={{color:TXT("#c04030", dark)}}>No: MCD({a},{m}) = {g_am.g}.</strong> Bézout vale comunque, solo che ti porta giù fino a {g_am.g} e non oltre, mai a 1. Cerca lo stesso, e guarda dove cadono i prodotti.</>)}</>}
            </div>
          </div>

          {/* THE HUNT, the commitment. Nothing below it appears until a k
              that works has actually been produced. */}
          {found===null&&<div style={{borderRadius:12,padding:"0.85rem 1rem",
            border:`2px solid ${pal.viol}55`,background:dark?`${pal.viol}12`:`${pal.viol}08`}}>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:700,
              color:pal.ink,lineHeight:1.5,marginBottom:"0.2rem"}}>{tr(<>
              Find a k with {a}·k ≡ 1 (mod {m}).
            </>, <>Trova un k con {a}·k ≡ 1 (mod {m}).</>)}</div>
            <div style={{fontSize:"1.2rem",color:pal.ink2,lineHeight:1.6,marginBottom:"0.7rem"}}>
              {huntChips?tr("Tap one. The product and where it lands are printed underneath.", "Toccane uno. Il prodotto e dove cade sono stampati sotto."):tr(`Type a k between 1 and ${m-1} and check it.`, `Scrivi un k tra 1 e ${m-1} e verificalo.`)}
            </div>
            {huntChips
              ?<div style={{display:"flex",flexWrap:"wrap",gap:"0.35rem"}}>
                {Array.from({length:m-1},(_,i)=>i+1).map(k=>{
                  const done=landed.has(k)
                  return<motion.button key={k} whileHover={done?{}:{scale:1.12,y:-2}} whileTap={{scale:0.9}}
                    animate={shake===k?{x:[0,-5,5,-4,0]}:{}}
                    onClick={()=>tryK(k)}
                    style={{minWidth:54,padding:"0.3rem 0.45rem",borderRadius:9,cursor:done?"default":"pointer",
                      border:`2px solid ${done?pal.warm:pal.viol}`,
                      boxShadow:done?"none":`0 2px 9px ${pal.viol}45`,
                      background:done?(dark?`${pal.warm}1c`:`${pal.warm}10`):pal.viol,
                      display:"flex",flexDirection:"column",alignItems:"center",lineHeight:1.1}}>
                    <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",fontWeight:800,
                      color:TXT(done?pal.warmT:"#fff", dark)}}>{k}</span>
                    {/* The line above tells the reader to watch where the
                        products land, so where they land is set at the
                        live-value floor and given weight, with the chip
                        widened so it still fits. */}
                    <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
                      color:TXT(done?pal.warmT:"transparent", dark)}}>→{done?landed.get(k):"0"}</span>
                  </motion.button>
                })}
              </div>
              :<div style={{display:"flex",gap:"0.5rem",alignItems:"center",flexWrap:"wrap"}}>
                <motion.input value={kIn} animate={shake!==null?{x:[0,-5,5,-4,0]}:{}}
                  onChange={e=>setKIn(e.target.value.replace(/\D/g,"").slice(0,3))}
                  onKeyDown={e=>{if(e.key==="Enter")tryK(kIn)}}
                  inputMode="numeric" placeholder="k"
                  style={{width:90,padding:"0.45rem 0.6rem",borderRadius:12,
                    border:`2px solid ${pal.viol}60`,background:dark?"#0d0616":"#fff",
                    color:pal.ink,fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",
                    fontWeight:700,outline:"none",textAlign:"center"}}/>
                <motion.button whileHover={{scale:1.05,y:-1}} whileTap={{scale:0.95}} onClick={()=>tryK(kIn)}
                  style={{padding:"0.5rem 1.1rem",borderRadius:12,border:"none",cursor:"pointer",
                    background:pal.violF,color:"#fff",fontFamily:"'DM Mono',monospace",
                    fontSize:"1.12rem",fontWeight:700,boxShadow:`0 3px 12px ${pal.viol}50`}}>{tr(<>
                  test it
                </>, <>verificalo</>)}</motion.button>
              </div>}
            {hunt.length>0&&<div style={{marginTop:"0.7rem",display:"flex",flexDirection:"column",gap:"0.2rem"}}>
              {hunt.slice(-4).map(h=>(
                <div key={h.k} style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",color:pal.ink2}}>
                  {a} × {h.k} = {h.prod} = {Math.floor(h.prod/m)}×{m} + <b style={{color:pal.warmT,fontWeight:800}}>{h.r}</b>
                </div>
              ))}
            </div>}
            {hunt.length>=3&&<div style={{marginTop:"0.65rem",padding:"0.6rem 0.85rem",borderRadius:12,
              borderLeft:`4px solid ${coprime?pal.sage:"#c04030"}`,
              background:coprime?(dark?`${pal.sage}14`:`${pal.sage}09`):"rgba(192,64,48,0.12)",
              fontSize:"1.2rem",color:pal.ink,lineHeight:1.65}}>
              {coprime
                ?<>{tr(<>Notice that no two of those landings are the same. Multiplying by {a} shuffles
                  the residues rather than collapsing them, so as k runs from 1 to {m-1} every
                  value from 1 to {m-1} is hit exactly once, and{" "}
                  <b style={{color:pal.sageT,fontWeight:800}}>1 is one of them</b>.</>, <>Nota che nessuna di quelle cadute è uguale a un'altra. Moltiplicare per {a} mescola i resti invece di farli crollare, quindi mentre k va da 1 a {m-1} ogni valore da 1 a {m-1} viene colpito esattamente una volta, e <b style={{color:pal.sageT,fontWeight:800}}>1 è uno di loro</b>.</>)}</>
                :<>{tr(<>Every landing so far is a multiple of {g_am.g}, and it always will be: {a} and {m} are
                  both multiples of {g_am.g}, so {a}k − (a whole number of {m}s) cannot escape them.
                  1 is not a multiple of {g_am.g}, so <b style={{color:TXT("#c04030", dark),fontWeight:800}}>no k
                  will ever work</b>. That is the theorem, met from the wrong side.</>, <>Ogni caduta finora è un multiplo di {g_am.g}, e lo sarà sempre: {a} e {m} sono entrambi multipli di {g_am.g}, quindi {a}k − (un numero intero di {m}) non può sfuggire. 1 non è un multiplo di {g_am.g}, quindi <b style={{color:TXT("#c04030", dark),fontWeight:800}}>nessun k funzionerà mai</b>. È il teorema, incontrato dal lato sbagliato.</>)}</>}
            </div>}
          </div>}

          {found!==null&&<>
            <div style={{padding:"0.75rem 1rem",borderRadius:12,
              border:`2px solid ${pal.viol}`,background:dark?`${pal.viol}14`:`${pal.viol}09`,
              fontSize:"1.2rem",color:pal.ink,lineHeight:1.7}}>
              {tr(<>You found it by hand in {hunt.length} {hunt.length===1?"try":"tries"}. With a 2048-bit
              modulus that hunt never finishes, so here is the route that does not search at all.</>, <>L'hai trovato a mano in {hunt.length} {hunt.length===1?"tentativo":"tentativi"}. Con un modulo a 2048 bit quella caccia non finisce mai, quindi ecco la strada che non cerca affatto.</>)}
            </div>
          </>}

          {found!==null&&coprime&&inv!==null&&<>
            {/* Step 2: Bézout */}
            <div style={{display:"flex",alignItems:"flex-start",gap:"0.6rem"}}>
              <div style={{width:32,height:32,borderRadius:6,flexShrink:0,marginTop:"0.05rem",
                background:pal.warmF,
                display:"flex",alignItems:"center",justifyContent:"center",
                fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700,color:"#fff"}}>
                2
              </div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.78}}>{tr(<>
                Bézout finds x, y with{" "}
                <strong style={{fontFamily:"'DM Mono',monospace"}}>{a}·x + {m}·y = 1</strong>.
                {" "}Extended Euclidean gives x = <strong style={{color:pal.warmT}}>{g_am.x}</strong>.
              </>, <>Bézout trova x, y con <strong style={{fontFamily:"'DM Mono',monospace"}}>{a}·x + {m}·y = 1</strong>. Euclide esteso dà x = <strong style={{color:pal.warmT}}>{g_am.x}</strong>.</>)}</div>
            </div>

            {/* Step 3: Reduce */}
            <div style={{display:"flex",alignItems:"flex-start",gap:"0.6rem"}}>
              <div style={{width:32,height:32,borderRadius:6,flexShrink:0,marginTop:"0.05rem",
                background:pal.violF,
                display:"flex",alignItems:"center",justifyContent:"center",
                fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700,color:"#fff"}}>
                3
              </div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.78}}>{tr(<>
                Reduce mod {m} to get a result in [0, {m-1}]:{" "}
                {g_am.x} mod {m} = <strong style={{color:pal.violT}}>{inv}</strong>.
              </>, <>Riduci mod {m} per avere un risultato in [0, {m-1}]: {g_am.x} mod {m} = <strong style={{color:pal.violT}}>{inv}</strong>.</>)}</div>
            </div>

            {/* Result */}
            <div style={{padding:"0.8rem 1rem",borderRadius:12,
              background:dark?`${pal.sage}18`:`${pal.sage}0c`,
              border:`2px solid ${pal.sage}55`,
              display:"flex",alignItems:"center",gap:"1.2rem",flexWrap:"wrap"}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.7rem",
                fontWeight:700,color:pal.sageT,lineHeight:1,flexShrink:0}}>
                {inv}
              </div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
                color:pal.ink,lineHeight:1.75}}>
                {tr(<><strong style={{fontFamily:"'DM Mono',monospace",color:pal.sageT}}>
                  {a}⁻¹ ≡ {inv} (mod {m})
                </strong>
                <br/></>, <><strong style={{fontFamily:"'DM Mono',monospace",color:pal.sageT}}>{a}⁻¹ ≡ {inv} (mod {m})</strong><br/></>)}
                <div style={{display:"flex",flexDirection:"column",gap:"0.2rem",marginTop:"0.35rem"}}>
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",color:pal.ink2}}>
                    {a} × {inv} = {a*inv}
                  </div>
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",color:pal.ink2}}>
                    {a*inv} = {Math.floor(a*inv/m)} × {m} + <strong style={{color:pal.sageT}}>{verify}</strong>
                  </div>
                  {verify===1&&<div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
                    fontWeight:700,color:pal.sageT}}>
                    {tr(<>{a} × {inv} ≡ 1 (mod {m}) ✓
                  </>, <>{a} × {inv} ≡ 1 (mod {m}) ✓</>)}</div>}
                </div>
              </div>
            </div>
          </>}
        </div>
      </div>
        </>},
        {cue:tr("Two places this turns up", "Due posti in cui salta fuori"), node:<>
      {/* Three uses */}
      <div style={{display:"flex",flexDirection:"column",gap:"0.4rem",marginBottom:"0.85rem"}}>
        {[
          {col:pal.warm,bold:tr("Division mod m:", "Divisione mod m:"),
           t:tr(`Multiply by a⁻¹ instead. If ax ≡ b (mod m), then x ≡ a⁻¹·b (mod m).`, `Moltiplica invece per a⁻¹. Se ax ≡ b (mod m), allora x ≡ a⁻¹·b (mod m).`)},
          {col:pal.viol,bold:tr("Solving congruences:", "Risolvere congruenze:"),
           t:tr(`Any equation ax ≡ b (mod m) with gcd(a,m)=1 has exactly one solution mod m.`, `Ogni equazione ax ≡ b (mod m) con MCD(a,m)=1 ha esattamente una soluzione mod m.`)},
        ].map(({col,bold,t},i)=>(
          <div key={i} style={{padding:"0.65rem 0.9rem",borderRadius:12,
            background:dark?`${col}0e`:`${col}07`,
            borderLeft:`3px solid ${col}`,
            fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.78}}>
            <strong style={{color:TXT(col, dark),fontFamily:"'DM Mono',monospace",fontSize:"1.12rem"}}>{bold}</strong>
            {" "}{fixExp(t)}
          </div>
        ))}
      </div>
        </>},
      ]}/>
    </motion.div>}
    {/* THE WAY ON LEFT WITH THE BLOCK AND NOBODY NOTICED. Bézout and the
        modular inverse were cut onto a slide of their own, and the <Next>
        that closed this slide went with them: a reader who got here could
        not go on, and the build, scopecheck, rendercheck and allslides all
        passed, because none of them presses anything. ux/escape.mjs does,
        on every slide of every chapter, and this is what it is for. */}
    <Next dark={dark} onClick={next} label={tr("And the thing you were not allowed to do →", "E la cosa che non ti era permesso fare →")}/>
  </>
}

// ── NT_S7, part one, first card: the factoring lab ─────────────────────────
// The reader drives the same instrument twice. One tap multiplies 61 × 53;
// the trial divider then has to be walked, by single taps or by button, until
// it lands on 53, and its counter says 52 divisions to undo 1 multiplication.
// That ratio is the first thing they own. They then commit to a count of
// divisions for a 340-digit n (the honest inference is √n, which halves the
// digits, and the wrong answers are the two ways of confusing a number's
// length with its size), and only then does the same divider run on a real
// 1128-bit semiprime. It really divides, it really counts, and it stops with
// tens of millions done against 6.0 × 10¹⁶⁹ still to try, of whose 170 digits
// the first 160-odd have not moved. The years figure is computed from the
// division rate that device just measured, not from a stored number.
// Asserting the asymmetry before the reader has done anything leaves the four
// cards below it resting on a belief; the naming lines come after, and say
function NT_S6B({next, dark}) {
  const pal=P(dark)
  const pi = useCoachCompanion({ dark, wrongThreshold: 1 })
  const[ans,setAns]=useState(null)
  const ok=ans
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  return <>
    <SlideIntro dark={dark} beats={[
      {mood:"exploring",eyebrow:"Coach Pi",
       text:tr("Division was the one thing you were not allowed to do in here. Bézout hands it back, with the price written on it.", "Dividere era l'unica cosa che qui non ti era permesso fare. Bézout te la restituisce, con il prezzo scritto sopra.")},
    ]}/>
    <CoachTakeover {...pi.takeoverProps}/>
    <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
      letterSpacing:"0.1em",textTransform:"uppercase",color:TXT(pal.sage, dark),marginBottom:"0.3rem"}}>{tr(<>
      The thing you were not allowed to do
    </>, <>La cosa che non ti era permesso fare</>)}</div>
    <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.4rem,5.5vw,1.7rem)",fontWeight:800,
      color:pal.ink,lineHeight:1.25,margin:"0.4rem 0 1rem"}}>{tr(<>
      Bézout hands a pair back. <span style={{color:pal.sageT}}>It also hands back division.</span></>, <>Bézout restituisce una coppia. <span style={{color:pal.sageT}}>E restituisce anche la divisione.</span></>)}
    </div>
    <div className="kaus-cardx" style={{borderRadius:16,padding:"1.15rem 1.25rem",marginTop:"1rem",marginBottom:"0.2rem",
      border:`2px solid ${pal.viol}`,background:dark?`${pal.viol}12`:`${pal.viol}08`}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
        letterSpacing:"0.09em",textTransform:"uppercase",color:pal.violT,marginBottom:"0.3rem"}}>{tr(<>
        Remember the thing you were not allowed to do
      </>, <>Ricorda la cosa che non ti era permesso fare</>)}</div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:800,color:pal.ink,
        lineHeight:1.3,marginBottom:"0.5rem"}}>{tr(<>
        This is <span style={{color:pal.violT}}>division</span>, given back to you,
        with the price written on it.
      </>, <>Questa è la <span style={{color:pal.violT}}>divisione</span>, che ti viene restituita, con il prezzo scritto sopra.</>)}</div>
      <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75,marginBottom:"0.85rem"}}>{tr(<>
        Earlier you could add and multiply remainders freely but not cancel, and{" "}
        <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontWeight:700,color:pal.warmT}}>2×3 ≡ 2×8 (mod 10)</span>{" "}
        with 3 ≢ 8 showed why. Bézout says exactly when the cancelling is legal:
      </>, <>Prima potevi sommare e moltiplicare i resti liberamente ma non semplificare, e <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontWeight:700,color:pal.warmT}}>2×3 ≡ 2×8 (mod 10)</span> con 3 ≢ 8 mostrava perché. Bézout dice esattamente quando la semplificazione è lecita:</>)}</div>
      <div style={{textAlign:"center",fontFamily:"'Fraunces',serif",fontSize:"clamp(1.12rem,4.6vw,1.7rem)",
        fontWeight:800,color:pal.violT,lineHeight:1.35,padding:"0.6rem 0.7rem",borderRadius:12,
        background:pal.card,border:`1.5px solid ${pal.viol}`,marginBottom:"0.75rem"}}>
        <div className="kaus-nowrap-wide">{tr(<>a has an inverse mod m</>, <>a ha un inverso mod m</>)}</div>
        <div className="kaus-nowrap-wide">{tr(<>⟺ gcd(a, m) = 1</>, <>⟺ MCD(a, m) = 1</>)}</div>
      </div>
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(230px, 100%), 1fr))",gap:"0.6rem",
        marginBottom:"0.8rem"}}>
        {[
          {col:pal.warm,h:tr("Why 2 failed mod 10", "Perché il 2 falliva mod 10"),b:<>{tr(<>gcd(2, 10) = <b style={{color:pal.warmT,fontWeight:800}}>2</b>, not 1. So 2 has no inverse mod 10, and no amount of cleverness will let you cancel it. The rule was not being fussy.</>, <>MCD(2, 10) = <b style={{color:pal.warmT,fontWeight:800}}>2</b>, non 1. Quindi 2 non ha inverso mod 10, e nessuna furbizia ti permetterà di semplificarlo. La regola non stava facendo la pignola.</>)}</>},
          {col:pal.sage,h:tr("Why 7 works mod 11", "Perché il 7 funziona mod 11"),b:<>{tr(<>gcd(7, 11) = <b style={{color:pal.sageT,fontWeight:800}}>1</b>, so Bézout produces x and y with 7x + 11y = 1. Read that mod 11 and the 11y vanishes, leaving 7x ≡ 1. That x is the inverse.</>, <>MCD(7, 11) = <b style={{color:pal.sageT,fontWeight:800}}>1</b>, quindi Bézout produce x e y con 7x + 11y = 1. Leggilo mod 11 e l'11y sparisce, lasciando 7x ≡ 1. Quell'x è l'inverso.</>)}</>},
        ].map(({col,h,b},i)=>(
          <div key={i} style={{borderRadius:12,padding:"0.75rem 0.85rem",background:pal.card,
            border:`1.5px solid ${col}`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
              letterSpacing:"0.06em",textTransform:"uppercase",color:TXT(col, dark),marginBottom:"0.25rem"}}>{h}</div>
            <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.6}}>{b}</div>
          </div>
        ))}
      </div>
      {/* THIS LINE NAMED A SLIDE BY POSITION AND THEN SPENT THAT SLIDE'S
          PAYOFF, which is the one thing a reader should arrive at it not
          knowing. The cost of an inverse is this slide's own result, so that
          is what the line is allowed to say. */}
      <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.7}}>{tr(<>
        And it costs almost nothing: no searching, no factoring. Euclid run forwards gives the
        gcd, the same run read backwards gives the inverse, and both finish in{" "}
        <strong style={{color:pal.warmT,fontWeight:800}}>the same handful of steps even on
        numbers hundreds of digits long</strong>.
      </>, <>E non costa quasi niente: niente ricerche, niente scomposizioni. Euclide in avanti dà il MCD, la stessa corsa letta all'indietro dà l'inverso, ed entrambi finiscono in <strong style={{color:pal.warmT,fontWeight:800}}>una manciata di passi anche su numeri di centinaia di cifre</strong>.</>)}</div>
    </div>

    {/* The hint points at the check that makes the answer decidable without
        solving anything, rather than walking the reader through the
        arithmetic. */}
    {/* Flavour `prove`: Bézout has just been asserted as a guarantee that a
        pair exists, and nothing else on the slide checks one against 14 and
        9. This is the learner doing that check. */}
    {/* The tip frames the decision and the hint carries the move, which is
        the division between the two. Saying that reaching 1 from two positive
        numbers needs one coefficient pulling the other way is the hint's
        second sentence, and between three options it is most of the
        answer. */}
    <MCQ dark={dark} topic={tr("Checking a Bézout pair", "Verificare una coppia di Bézout")} flavour="prove"
      coachTip={tr("One pair that works settles it. Finding the pair is Euclid’s job; recognising one is yours.", "Una coppia che funziona chiude la questione. Trovarla è il lavoro di Euclide; riconoscerla è il tuo.")}
      q={<>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"2rem",fontWeight:800,
          color:pal.warmT,lineHeight:1.25,marginBottom:"0.4rem",textAlign:"center"}}>
          14x + 9y = 1
        </div>
        <div style={{textAlign:"center",marginBottom:"0.5rem"}}>
          {/* Same construction, same 34 characters: one line on a phone
              only if the size follows the width. */}
          {/* THE BADGE ANSWERED PART OF THE QUESTION AND MISSPELLED A
              FUNCTION DOING IT. "gcd(14, 9) = 1, so solutions exist" ruled
              out the third option before it was read, leaving a two-way
              guess, and textTransform turned gcd into GCD. Bézout has just
              been stated; the reader can apply it. */}
          <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontSize:"clamp(0.8rem, 3.1vw, 1rem)",fontWeight:800,
            letterSpacing:"0.05em",color:"#fff",background:pal.warmF,
            padding:"0.3rem 0.85rem",borderRadius:999,display:"inline-block"}}>14x + 9y = 1</span>
        </div>
        <div style={{fontSize:"1.3rem",fontWeight:700,color:pal.ink,lineHeight:1.5,textAlign:"center"}}>{tr(<>
          Which pair of <b style={{color:pal.warmT}}>integers</b> actually works?
        </>, <>Quale coppia di <b style={{color:pal.warmT}}>interi</b> funziona davvero?</>)}</div>
      </>}
      options={[
        "x = 2, y = −3",
        "x = 1, y = 1",
        tr("No solution exists, since neither 14 nor 9 divides 1", "Non esiste soluzione, perché né 14 né 9 dividono 1"),
      ]}
      wrongNotes={[
        null,
        tr("Put it back in: 14 + 9 is 23. Two positive coefficients can never bring two positive numbers down to 1, which is why one of them has to go negative.", "Rimettila dentro: 14 + 9 fa 23. Due coefficienti positivi non possono mai portare due numeri positivi giù fino a 1, ed è per questo che uno dei due deve diventare negativo."),
        tr("Neither of them has to divide 1. Bézout asks only that the gcd divides the right-hand side, and gcd(14, 9) is 1, which divides 1 exactly.", "Nessuno dei due deve dividere 1. Bézout chiede solo che il MCD divida il lato destro, e MCD(14, 9) è 1, che divide 1 esattamente."),
      ]}
      correct={0}
      explanation={<>
        <ExFormula dark={dark} accent={pal.warm} formula="14×2 + 9×(−3) = 28 − 27 = 1"
          caption={<>{tr(<>So x=2, y=−3 works, and the extended Euclidean algorithm is what finds pairs like this systematically instead of by trial.</>, <>Quindi x=2, y=−3 funziona, e l'algoritmo di Euclide esteso è quello che trova coppie così in modo sistematico invece che per tentativi.</>)}</>}/>
      </>}
      takeaway={<>{tr(<>Bézout guarantees a solution the moment gcd(a,b) divides the right-hand side, and never promises the coefficients will be positive: with two positive numbers one of them nearly always has to be negative to land on something as small as 1.</>, <>Bézout garantisce una soluzione nel momento in cui MCD(a,b) divide il lato destro, e non promette mai che i coefficienti saranno positivi: con due numeri positivi uno dei due deve quasi sempre essere negativo per arrivare a qualcosa di piccolo come 1.</>)}</>}
      hint={tr("Nothing here needs deriving. Take each line at face value, push its x and its y through 14x + 9y, and write down what comes out. Judge afterwards.", "Qui non c'è niente da ricavare. Prendi ogni riga per quello che è, fai passare il suo x e il suo y in 14x + 9y, e scrivi che cosa viene. Giudica dopo.")}
      onAnswer={v=>{if(v){pi.clearWrong();setAns(true)}else{pi.bumpWrong(tr("x = 1, y = 1 gives 14 + 9 = 23, and you did not need a theorem to see that. There is exactly one other pair on the list, so one more sum settles it.", "x = 1, y = 1 dà 14 + 9 = 23, e non ti serviva un teorema per vederlo. C'è esattamente un'altra coppia nella lista, quindi un'altra somma chiude la questione."))}}}
    />

    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div className="kaus-cardx" style={{padding:"1rem 1.1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.11)",
        border:`1.5px solid ${pal.sage}`}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:800,
          color:pal.ink,lineHeight:1.4,marginBottom:"0.35rem"}}>{tr(<>
          The gcd was never only a number.
        </>, <>Il MCD non è mai stato solo un numero.</>)}</div>
        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75}}>{tr(<>
          Euclid hands you gcd(a,b), and run in reverse the same steps hand you the{" "}
          <b style={{color:pal.sageT,fontWeight:800}}>x and y that build it</b>. When
          that gcd is 1, those coefficients are a modular inverse, which is division
          handed back to a world that had none of it.
        </>, <>Euclide ti dà MCD(a,b), e fatti al contrario gli stessi passi ti danno l'<b style={{color:pal.sageT,fontWeight:800}}>x e l'y che lo costruiscono</b>. Quando quel MCD è 1, quei coefficienti sono un inverso modulare, cioè la divisione restituita a un mondo che non ne aveva.</>)}</div>
      </div>
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label={tr("ax+by=gcd(a,b) always solvable · inverse exists ⟺ gcd(a,m)=1 · Euclid backwards gives it · RSA private key", "ax+by=MCD(a,b) sempre risolvibile · l'inverso esiste ⟺ MCD(a,m)=1 · Euclide al contrario lo dà · chiave privata RSA")}/>
      <Next dark={dark} onClick={next} label={tr("A lock anyone can shut →", "Un lucchetto che chiunque può chiudere →")}/>
    </motion.div>}
  </>
}

// only what happened.
const S7_Z=BigInt(0),S7_1=BigInt(1),S7_2=BigInt(2)
function s7Isqrt(v){
  if(v<S7_2)return v
  let x=S7_1<<BigInt(Math.ceil(v.toString(2).length/2)),y=(x+v/x)>>S7_1
  while(y<x){x=y;y=(x+v/x)>>S7_1}
  return x
}
// log10 of a BigInt, to enough precision for an exponent and one decimal: the
// leading 15 digits are exactly a Number, the rest is the length.
function s7Log10(b){const s=b.toString();return s.length<=15?Math.log10(Number(s)):(s.length-15)+Math.log10(Number(s.slice(0,15)))}
function s7Sci(b,sig){const s=b.toString();return s.length<=sig+1?{plain:s}:{mant:s[0]+"."+s.slice(1,1+sig),exp:s.length-1}}
function s7Prefix(a,b){let i=0;while(i<a.length&&i<b.length&&a[i]===b[i])i++;return i}
// The two primes are Mersenne primes, 2⁶⁰⁷−1 (183 digits) and 2⁵²¹−1 (157
// digits), rather than a 340-digit literal no reader could check: their
// primality is a fact anyone can look up, and they cost two lines instead of
// six hundred characters. Their product is a genuine 1128-bit semiprime and
// every division the panel performs is performed on it for real.
const S7_BIG_P=S7_2**BigInt(607)-S7_1
const S7_BIG_Q=S7_2**BigInt(521)-S7_1
const S7_BIG_N=S7_BIG_P*S7_BIG_Q
const S7_BIG_ROOT=s7Isqrt(S7_BIG_N)
const S7_SMALL_N=BigInt(3233)
const S7_SMALL_ROOT=s7Isqrt(S7_SMALL_N)

// One readout cell. Two of these carry the whole argument: what you have
// done, and what is left.
function S7Stat({dark,label,children,accent}){
  const pal=P(dark)
  return<div style={{flex:1,minWidth:118,borderRadius:9,padding:"0.35rem 0.6rem",
    background:dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.03)",border:`1px solid ${pal.bdr}`}}>
    <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,
      color:pal.ink2,textTransform:"uppercase",letterSpacing:"0.06em"}}>{label}</div>
    <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",fontWeight:700,
      color:TXT(accent, dark),lineHeight:1.35,wordBreak:"break-word"}}>{children}</div>
  </div>
}

// The instrument. Trial division from k = 2 upward on a real BigInt, in
// animation-frame slices so the page stays alive, counting every division it
// actually performs. `budgetMs` is compute time, not wall time, so the
// measured rate is honest on a throttled tab; the frame is always cancelled
// on unmount.
function S7Divider({dark,n,root,accent,budgetMs,stepper,showRem,label,onFound,onHalt}){
  const pal=P(dark)
  const st=useRef({k:S7_2,done:0,ms:0,limit:0})
  const raf=useRef(0)
  const[v,setV]=useState({k:S7_2,done:0,ms:0})
  const[running,setRunning]=useState(false)
  const[found,setFound]=useState(null)
  const[halted,setHalted]=useState(false)
  useEffect(()=>()=>cancelAnimationFrame(raf.current),[])

  function chunk(maxMs,maxOps){
    const s=st.current,t0=performance.now(),batch=Math.min(maxOps,256)
    let hit=null,dry=false,ops=0
    outer: while(ops<maxOps){
      for(let i=0;i<batch;i++){
        if(s.k>root){dry=true;break outer}
        s.done++;ops++
        if(n%s.k===S7_Z){hit=s.k;break outer}
        s.k+=S7_1
      }
      if(performance.now()-t0>=maxMs)break
    }
    s.ms+=performance.now()-t0
    return{hit,dry}
  }
  function publish(){const s=st.current;setV({k:s.k,done:s.done,ms:s.ms})}
  function land(hit){
    cancelAnimationFrame(raf.current);setRunning(false);setHalted(false);setFound(hit)
    playSound("correct")
    const s=st.current
    if(onFound)onFound({k:hit,done:s.done,ms:s.ms})
  }
  function stop(){
    cancelAnimationFrame(raf.current);setRunning(false);setHalted(true);publish()
    const s=st.current
    if(onHalt)onHalt({k:s.k,done:s.done,ms:s.ms})
  }
  function one(){
    if(found!==null||running)return
    const{hit}=chunk(60,1);publish()
    if(hit!==null)land(hit)
  }
  function run(){
    if(found!==null||running)return
    st.current.limit=st.current.ms+(budgetMs||6e9)
    setRunning(true);setHalted(false)
    const loop=()=>{
      const{hit,dry}=chunk(11,1e9);publish()
      if(hit!==null){land(hit);return}
      if(dry){cancelAnimationFrame(raf.current);setRunning(false);setHalted(true);return}
      if(st.current.ms>=st.current.limit){stop();return}
      raf.current=requestAnimationFrame(loop)
    }
    raf.current=requestAnimationFrame(loop)
  }

  const rem=found!==null?null:root-v.k+S7_1
  const remS=rem===null?null:s7Sci(rem,4)
  return<div style={{borderRadius:12,overflow:"hidden",border:`1.5px solid ${accent}45`}}>
    <div style={{padding:"0.45rem 0.75rem",background:dark?`${accent}18`:`${accent}0c`,
      borderBottom:`1px solid ${accent}28`,
      fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,color:TXT(accent, dark)}}>
      {label}
    </div>
    <div style={{padding:"0.6rem 0.75rem",background:dark?"rgba(0,0,0,0.12)":"#fff",
      display:"flex",flexDirection:"column",gap:"0.45rem"}}>
      {showRem&&<div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",color:pal.ink2}}>
        {found!==null
          ?<span style={{fontSize:"1.2rem",fontWeight:800,color:TXT(accent, dark)}}>
            {n.toString()} = {found.toString()} × {(n/found).toString()}
          </span>
          :<>k = <b style={{color:pal.ink,fontSize:"1.3rem"}}>{v.k.toString()}</b>
            {" · "}{n.toString()}{tr(<> mod </>, <> mod </>)}{v.k.toString()}{tr(<> ={" "}
            <b style={{color:pal.ink}}>{(n%v.k).toString()}</b>, not 0</>, <> = <b style={{color:pal.ink}}>{(n%v.k).toString()}</b>, non 0</>)}</>}
      </div>}
      <div style={{display:"flex",gap:"0.4rem",flexWrap:"wrap"}}>
        <S7Stat dark={dark} label={tr("divisions done", "divisioni fatte")} accent={accent}>{v.done.toLocaleString(tr("en-GB", "it-IT"))}</S7Stat>
        <S7Stat dark={dark} label={tr("still to try", "ancora da provare")} accent={found!==null?pal.ink2:pal.ink}>
          {found!==null?"·":remS.plain!==undefined?remS.plain:<>{remS.mant} × 10<sup>{remS.exp}</sup></>}
        </S7Stat>
      </div>
      {found===null&&<div style={{display:"flex",gap:"0.4rem",flexWrap:"wrap"}}>
        {stepper&&<motion.button whileHover={running?{}:{scale:1.04,y:-1}} whileTap={{scale:0.95}} onClick={one}
          style={{padding:"0.45rem 0.85rem",borderRadius:12,cursor:running?"default":"pointer",
            border:`2px solid ${accent}70`,background:"transparent",color:TXT(accent, dark),
            fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,opacity:running?0.4:1}}>{tr(<>
          one division
        </>, <>una divisione</>)}</motion.button>}
        <motion.button whileHover={{scale:1.04,y:-1}} whileTap={{scale:0.95}} onClick={running?stop:run}
          style={{padding:"0.45rem 1rem",borderRadius:12,cursor:"pointer",border:"none",
            background:SURF(accent, dark),color:"#fff",fontFamily:"'DM Mono',monospace",
            fontSize:"1.12rem",fontWeight:700,boxShadow:`0 3px 12px ${accent}50`}}>
          {running?tr("stop it", "fermalo"):halted?tr("keep going", "vai avanti"):tr("run it", "avvialo")}
        </motion.button>
      </div>}
    </div>
  </div>
}

// The card body: multiply, fail to come back, commit to a number, then watch
// the same search fail at scale.
function S7FactorLab({dark}){
  const pal=P(dark)
  const hues=OPT_HUES(dark)
  const RED=dark?"#d4604f":"#c04030"
  const[mul,setMul]=useState(false)
  const[small,setSmall]=useState(null)
  const[pick,setPick]=useState(null)
  const[locked,setLocked]=useState(false)
  const[bigMul,setBigMul]=useState(null)
  const[bigHalt,setBigHalt]=useState(null)
  const OPTS=[tr("about 340, one division per digit", "circa 340, una divisione per cifra"),
    tr("about 115,600, that is 340 × 340", "circa 115.600, cioè 340 × 340"),
    tr("a count that is itself a 170-digit number", "un conteggio che è a sua volta un numero di 170 cifre")]
  const RIGHT=2

  // Timed over two thousand runs because one multiplication is far below the
  // clock's resolution. The operand is nudged each pass and the last result
  // leaves the function in state, so the engine cannot hoist the multiply out
  // of the loop and hand back a time of zero.
  function doBigMul(){
    if(bigMul)return
    let acc=S7_Z,off=S7_Z
    const t0=performance.now()
    for(let i=0;i<2000;i++){off+=S7_1;acc=(S7_BIG_P+off)*S7_BIG_Q}
    const us=(performance.now()-t0)/2000*1000
    const s=S7_BIG_N.toString()
    playSound("correct")
    setBigMul({us,digits:s.length,head:s.slice(0,16),tail:s.slice(-8),check:Number(acc%BigInt(97))})
  }

  const verdict=(()=>{
    if(!bigHalt||bigHalt.done<50000)return null
    const rate=bigHalt.done/(bigHalt.ms/1000)
    const rem=S7_BIG_ROOT-bigHalt.k+S7_1
    const same=s7Prefix(S7_BIG_ROOT.toString(),rem.toString())
    const lg=s7Log10(rem)-Math.log10(rate)-Math.log10(3.156e7)
    const yExp=Math.floor(lg)
    return{rate,same,total:rem.toString().length,yExp,
      yMant:Math.pow(10,lg-yExp).toFixed(1),
      uni:Math.round(lg-Math.log10(1.38e10))}
  })()

  return<div style={{display:"flex",flexDirection:"column",gap:"0.6rem"}}>

    {small===null&&<div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.85}}>{tr(<>
      Two primes, 61 and 53. Send them one way, then try to walk back.
    </>, <>Due primi, 61 e 53. Mandali in un verso, poi prova a tornare indietro.</>)}</div>}

    {/* The small pair stays on screen until the big question is committed to,
        so the moment the divider lands on 53 is actually seen; it collapses
        into the summary strip below once the 340-digit run starts. */}
    {!locked&&<div style={{display:"flex",gap:"0.5rem",flexWrap:"wrap"}}>
      <div style={{flex:1,minWidth:150,borderRadius:12,overflow:"hidden",border:`1.5px solid ${pal.sage}45`}}>
        <div style={{padding:"0.45rem 0.75rem",background:dark?`${pal.sage}18`:`${pal.sage}0c`,
          borderBottom:`1px solid ${pal.sage}28`,
          fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,color:pal.sageT}}>{tr(<>
          forwards
        </>, <>in avanti</>)}</div>
        <div style={{padding:"0.6rem 0.75rem",background:dark?"rgba(0,0,0,0.12)":"#fff"}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",color:pal.ink,marginBottom:"0.45rem"}}>
            61 × 53 = {mul?<b style={{color:pal.sageT,fontSize:"1.4rem"}}>3233</b>:"?"}
          </div>
          {mul
            ?<div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",color:pal.sageT,fontWeight:700}}>{tr(<>
              1 multiplication
            </>, <>1 moltiplicazione</>)}</div>
            :<motion.button whileHover={{scale:1.04,y:-1}} whileTap={{scale:0.95}}
              onClick={()=>{playSound("correct");setMul(true)}}
              style={{padding:"0.45rem 1rem",borderRadius:12,cursor:"pointer",border:"none",
                background:pal.sageF,color:"#fff",fontFamily:"'DM Mono',monospace",
                fontSize:"1.12rem",fontWeight:700,boxShadow:`0 3px 12px ${pal.sage}50`}}>{tr(<>
              multiply
            </>, <>moltiplica</>)}</motion.button>}
        </div>
      </div>
      {mul&&<div style={{flex:1,minWidth:150}}>
        <S7Divider dark={dark} n={S7_SMALL_N} root={S7_SMALL_ROOT} accent={RED}
          stepper showRem label={tr("backwards", "all'indietro")} onFound={f=>setSmall(f)}/>
      </div>}
    </div>}

    {mul&&small===null&&<div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.85}}>{tr(<>
      Coming back, you are told only that 3233 is two primes multiplied. <strong style={{color:pal.warmT}}>There is no
      shortcut to reach for</strong>, so the divider tries every candidate in turn: tap it a
      division at a time, or set it running.
    </>, <>Tornando indietro, ti dicono solo che 3233 è il prodotto di due primi. <strong style={{color:pal.warmT}}>Non c'è nessuna scorciatoia a cui aggrapparsi</strong>, quindi il divisore prova ogni candidato a turno: toccalo una divisione alla volta, o fallo andare da solo.</>)}</div>}

    {small!==null&&<div style={{padding:"0.6rem 0.85rem",borderRadius:12,
      border:`2px solid ${pal.warm}55`,background:dark?`${pal.warm}12`:`${pal.warm}08`,
      fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.75}}>{tr(<>
      One multiplication out. <strong style={{color:TXT(RED, dark)}}>{small.done} divisions</strong> back,
      one for every candidate up to 53. The two directions are the same journey and they
      did not cost the same.
    </>, <>Una moltiplicazione all'andata. <strong style={{color:TXT(RED, dark)}}>{small.done} divisioni</strong> al ritorno, una per ogni candidato fino a 53. Le due direzioni sono lo stesso viaggio e non sono costate lo stesso.</>)}</div>}

    {small!==null&&!locked&&<div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
      color:pal.ink,lineHeight:1.85}}>{tr(<>
      That count is no accident: the search cannot need more than √n candidates, and
      √3233 ≈ 56.
    </>, <>Quel conteggio non è un caso: la ricerca non può richiedere più di √n candidati, e √3233 ≈ 56.</>)}</div>}

    {small!==null&&!locked&&<div style={{borderRadius:12,padding:"0.85rem 1rem",
      border:`2px solid ${pal.viol}55`,background:dark?`${pal.viol}12`:`${pal.viol}08`}}>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,
        color:pal.ink,lineHeight:1.55,marginBottom:"0.15rem"}}>{tr(<>
        Next n: a 183-digit prime times a 157-digit one, 340 digits in all.
        How many divisions before the same divider lands on a factor?
      </>, <>Prossimo n: un primo di 183 cifre per uno di 157, 340 cifre in tutto. Quante divisioni prima che lo stesso divisore trovi un fattore?</>)}</div>
      <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.6,marginBottom:"0.6rem"}}>{tr(<>
        Pick one, then commit. The divider settles it.
      </>, <>Scegline una, poi impegnati. Il divisore decide.</>)}</div>
      <div style={{display:"flex",flexDirection:"column",gap:"0.35rem"}}>
        {OPTS.map((t,i)=>{
          const on=pick===i
          return<motion.button key={i} whileHover={on?{}:{x:3}} whileTap={{scale:0.98}}
            onClick={()=>setPick(i)}
            style={{textAlign:"left",padding:"0.55rem 0.8rem",borderRadius:12,cursor:"pointer",
              border:`2px solid ${on?hues[i]:pal.bdr}`,
              background:on?(dark?`${hues[i]}22`:`${hues[i]}12`):(dark?"rgba(255,255,255,0.03)":"#fff"),
              fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.5,
              display:"flex",alignItems:"center",gap:"0.6rem"}}>
            <span style={{width:22,height:22,borderRadius:6,flexShrink:0,background:on?hues[i]:"transparent",
              border:`2px solid ${hues[i]}`,color:"#fff",fontFamily:"'DM Mono',monospace",
              fontSize:"0.93rem",fontWeight:700,display:"flex",alignItems:"center",justifyContent:"center"}}>
              {"ABC"[i]}
            </span>
            {t}
          </motion.button>
        })}
      </div>
      <motion.button whileHover={pick===null?{}:{scale:1.02,y:-1}} whileTap={{scale:0.97}}
        onClick={()=>{if(pick!==null){playSound(pick===RIGHT?"correct":"wrong");setLocked(true)}}}
        style={{width:"100%",marginTop:"0.6rem",padding:"0.6rem",borderRadius:12,
          cursor:pick===null?"default":"pointer",border:"none",
          background:pick===null?(dark?"rgba(255,255,255,0.07)":"rgba(0,0,0,0.06)"):pal.violF,
          color:TXT(pick===null?pal.ink2:"#fff", dark),fontFamily:"'DM Mono',monospace",
          fontSize:"1.12rem",fontWeight:700}}>{tr(<>
        Commit to it
      </>, <>Impegnati</>)}</motion.button>
    </div>}

    {locked&&<div style={{padding:"0.6rem 0.85rem",borderRadius:12,
      borderLeft:`4px solid ${pick===RIGHT?pal.sage:RED}`,
      background:pick===RIGHT?(dark?`${pal.sage}14`:`${pal.sage}09`):(dark?"rgba(192,64,48,0.14)":"rgba(192,64,48,0.11)"),
      fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.75}}>
      {pick===RIGHT
        ?<>{tr(<>Yes. The work is √n, and a square root halves the digit count: 340 digits in,
          <strong> 170 digits of divisions</strong> to do.</>, <>Sì. Il lavoro è √n, e una radice quadrata dimezza il numero di cifre: entrano 340 cifre,<strong> 170 cifre di divisioni</strong> da fare.</>)}</>
        :<>{tr(<>Not that. </>, <>Non quella. </>)}{pick===0?tr("340 is how long n is written, not how big it is", "340 è quanto è lungo n scritto, non quanto è grande"):
          tr("340 × 340 squares the length, and the length is not the size", "340 × 340 eleva al quadrato la lunghezza, e la lunghezza non è la grandezza")}{tr(<>. The work is √n,
          and a square root halves the <em>digit count</em>: 340 digits in,
          <strong> 170 digits of divisions</strong> to do.</>, <>. Il lavoro è √n, e una radice quadrata dimezza il <em>numero di cifre</em>: entrano 340 cifre,<strong> 170 cifre di divisioni</strong> da fare.</>)}</>}
      {tr(<>{" "}Run it and watch the counter.
    </>, <>{" "}Fai partire e guarda il contatore.</>)}</div>}

    {locked&&<div style={{display:"flex",gap:"0.5rem",flexWrap:"wrap"}}>
      <div style={{flex:1,minWidth:150,borderRadius:12,overflow:"hidden",border:`1.5px solid ${pal.sage}45`}}>
        <div style={{padding:"0.45rem 0.75rem",background:dark?`${pal.sage}18`:`${pal.sage}0c`,
          borderBottom:`1px solid ${pal.sage}28`,
          fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,color:pal.sageT}}>{tr(<>
          forwards · (2<sup>607</sup>−1) × (2<sup>521</sup>−1)
        </>, <>in avanti · (2<sup>607</sup>−1) × (2<sup>521</sup>−1)</>)}</div>
        <div style={{padding:"0.6rem 0.75rem",background:dark?"rgba(0,0,0,0.12)":"#fff"}}>
          {bigMul
            ?<>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",color:pal.ink,
                wordBreak:"break-all",lineHeight:1.45,marginBottom:"0.3rem"}}>
                {bigMul.head}…{bigMul.tail}
              </div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",color:pal.sageT,fontWeight:700}}>
                {tr(<>{bigMul.digits} digits · 1 multiplication · </>, <>{bigMul.digits} cifre · 1 moltiplicazione · </>)}{bigMul.us.toFixed(1)} µs
              </div>
            </>
            :<motion.button whileHover={{scale:1.04,y:-1}} whileTap={{scale:0.95}} onClick={doBigMul}
              style={{padding:"0.45rem 1rem",borderRadius:12,cursor:"pointer",border:"none",
                background:pal.sageF,color:"#fff",fontFamily:"'DM Mono',monospace",
                fontSize:"1.12rem",fontWeight:700,boxShadow:`0 3px 12px ${pal.sage}50`}}>{tr(<>
              multiply
            </>, <>moltiplica</>)}</motion.button>}
        </div>
      </div>
      <div style={{flex:1,minWidth:150}}>
        <S7Divider dark={dark} n={S7_BIG_N} root={S7_BIG_ROOT} accent={RED} budgetMs={4500}
          label={tr("backwards · same divider", "all'indietro · stesso divisore")} onHalt={h=>setBigHalt(h)}/>
      </div>
    </div>}

    {locked&&bigHalt&&!verdict&&<div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
      color:pal.ink,lineHeight:1.7}}>{tr(<>
      Give it a couple of seconds before you stop it.
    </>, <>Dagli un paio di secondi prima di fermarlo.</>)}</div>}

    {verdict&&<div style={{padding:"0.75rem 1rem",borderRadius:12,
      border:`2px solid ${RED}`,background:dark?"rgba(192,64,48,0.12)":"rgba(192,64,48,0.11)",
      fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.78}}>{tr(<>
      Your device did <strong>{Math.round(verdict.rate).toLocaleString(tr("en-GB", "it-IT"))} divisions a second</strong>,
      and it got nowhere. Of the {verdict.total} digits in the count still to try,
      the first <strong>{verdict.same}</strong> have not changed since you started.
      At that rate the rest takes {verdict.yMant} × 10<sup>{verdict.yExp}</sup> years,
      about 10<sup>{verdict.uni}</sup> times as long as the universe has existed.
    </>, <>Il tuo dispositivo ha fatto <strong>{Math.round(verdict.rate).toLocaleString(tr("en-GB", "it-IT"))} divisioni al secondo</strong>, e non è arrivato da nessuna parte. Delle {verdict.total} cifre del conteggio ancora da provare, le prime <strong>{verdict.same}</strong> non sono cambiate da quando hai cominciato. A quel ritmo il resto richiede {verdict.yMant} × 10<sup>{verdict.yExp}</sup> anni, circa 10<sup>{verdict.uni}</sup> volte quanto esiste l'universo.</>)}</div>}

    {verdict&&<div style={{padding:"0.55rem 0.85rem",borderRadius:9,
      background:dark?`${pal.warm}12`:`${pal.warm}08`,borderLeft:`4px solid ${pal.warm}`,
      fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.78}}>
      {tr(<><strong style={{color:pal.warmT}}>n = p × q is public. p and q are secret.</strong>{" "}
      You published one multiplication and kept the two primes. The gap you just measured
      between those two directions is all that stands between a stranger and your bank.
      Real RSA sizes both primes equally, so the search cannot get lucky on a small factor.
    </>, <><strong style={{color:pal.warmT}}>n = p × q è pubblico. p e q sono segreti.</strong> Hai pubblicato una moltiplicazione e ti sei tenuto i due primi. Il divario che hai appena misurato tra quelle due direzioni è tutto quello che sta tra uno sconosciuto e la tua banca. Il vero RSA dà ai due primi la stessa grandezza, così la ricerca non può avere fortuna su un fattore piccolo.</>)}</div>}
  </div>
}

function NT_S7({next,dark}){
  const tally = useSlideTallies()
  const pal=P(dark)
  const[tab,setTab]=useState(0)
  const[p,setP]=useState(61)
  const[q,setQ]=useState(53)
  const[msg,setMsg]=useState(42)
  const[msgIn,setMsgIn]=useState("42")
  const[msgErr,setMsgErr]=useState(null)
  const[showWhy,setShowWhy]=useState(false)
  const[ans,setAns]=useState(null)
  const ok=ans
  // The exponent is chosen, out of three that are all on screen, and
  // whichever is picked is actually run: e gives noise, φ(n)−d gives noise, d
  // gives the message back. Printing the recovered message the moment the
  // ciphertext appears turns the slide's one dramatic claim, that only d
  // undoes e, into a fact on a card. Seeing the two near misses fail is what
  // makes the third one mean anything.
  const[undo,setUndo]=useState(null)
  const[undoTries,setUndoTries]=useState([])
  const s7later=useTimers()
  const[undoShake,setUndoShake]=useState(null)
  // M = 1 is a degenerate message (its ciphertext is 1 and every exponent
  // returns it), which would make the exponent hunt below meaningless, so the
  // floor is 2.
  // A message with M² ≡ 1 (mod n) is a fixed point of every odd exponent,
  // so all three of the exponents on offer hand it straight back and the
  // hunt below has no right answer to find. There are four such M for any
  // n = pq, and n−1 is one of them, which the prompt used to invite.
  function s7MsgSubmit(){const v=parseInt(msgIn.replace(/\D/g,''));
    if(!isNaN(v)&&v>=2&&v<n&&modPow(v,2,n)!==1){setMsg(v);setMsgErr(null)}
    else if(!isNaN(v)&&v>=2&&v<n){setMsgErr(v)}}
  const tabRef=useRef(null)
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",9000)},[])
  useEffect(()=>{setUndo(null);setUndoTries([]);setUndoShake(null)},[p,q,msg])

  const n=p*q
  const phi=(p-1)*(q-1)
  const e=17
  function modInverse(e,phi){for(let d=1;d<phi;d++)if((e*d)%phi===1)return d;return null}
  const d=modInverse(e,phi)
  function modPow(base,exp,mod){let r=1;base=base%mod;while(exp>0){if(exp%2===1)r=(r*base)%mod;exp=Math.floor(exp/2);base=(base*base)%mod}return r}
  const encrypted=d?modPow(msg,e,n):null
  const decrypted=d&&encrypted!==null?modPow(encrypted,d,n):null
  // The three exponents on offer, all of them already printed further up the
  // tab, so nothing here asks the reader to invent a number.
  // Bare numbers, not "d = 2753": the tab above prints d under a heading
  // reading PRIVATE KEY with "only you use d to decrypt", so a tagged list
  // was answerable by matching the letter and the two near misses never got
  // tried.
  const undoOpts=d?[{k:e,tag:String(e)},{k:d,tag:String(d)},{k:phi-d,tag:String(phi-d)}]:[]
  function pickUndo(k){
    if(undo!==null||encrypted===null)return
    const out=modPow(encrypted,k,n)
    tally.mark("undo", k===d)
    if(k===d){playSound("correct");setUndo(k)}
    else{
      playSound("wrong")
      setUndoTries(t=>t.some(x=>x.k===k)?t:[...t,{k,out}])
      setUndoShake(k);s7later(()=>setUndoShake(null),420)
    }
  }


  // Pi watched this question in silence before. A miss now brings a real
  // hand on the first attempt, because a second blind guess teaches nothing.
  const pi = useCoachCompanion({ dark, wrongThreshold: 1 })

  return<>
    <CoachTakeover {...pi.takeoverProps}/>
    <SlideIntro dark={dark} beats={[{mood:"idle",eyebrow:"Coach Pi",text:tr("Primes, gcd, Bézout, inverses. Every one of them was quietly building this lock the whole time.", "Primi, MCD, Bézout, inversi. Ognuno di loro stava costruendo in silenzio questo lucchetto per tutto il tempo.")}]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}}>
      <div className="kaus-eyebrow" style={{display:"flex",alignItems:"center",gap:"0.55rem",marginBottom:"1.3rem"}}>
        <div style={{width:"20px",height:"3px",borderRadius:"2px",background:pal.warm,flexShrink:0}}/>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700,
          color:pal.warmT,textTransform:"uppercase",letterSpacing:"0.1em"}}>{tr(<>
          Public key cryptography
        </>, <>Crittografia a chiave pubblica</>)}</div>
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.82rem",fontWeight:800,letterSpacing:"-0.015em",
        color:pal.ink,lineHeight:1.2,marginBottom:"0.65rem"}}>
        {/* THE SECOND LINE WAS THE THIRD TELLING. Pi opens the slide with
            "primes, gcd, Bézout, inverses, every one of them was quietly
            building this lock", and the hand-off under this heading names
            Bézout again, so "built entirely out of things you already know"
            arrived between two sentences that had just said it. The line it
            carries now is the one the question at the foot of the slide
            turns on: everything here is published except two primes. */}{tr(<>
        A lock anyone can shut and nobody can open.<br/>
        <span style={{color:pal.warmT}}>Its design is published, down to the last line.</span></>, <>Un lucchetto che chiunque può chiudere e nessuno può aprire.<br/><span style={{color:pal.warmT}}>Il suo progetto è pubblicato, fino all'ultima riga.</span></>)}
      </div>
      {/* The opener carries the scene only. A centred hero strip announcing
          that multiplying is instant, factoring is impossible and that
          asymmetry IS the security settles the claim before the reader has
          touched anything, and leaves card ① demonstrating nothing. The claim
          is the output of the lab in card ① instead. */}
      {/* THE THREAD: one quiet line saying where the reader has just come from.
          Every chapter wears the same shape for it, so it reads as a hand-off
          rather than as the first sentence of the lesson. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.24rem,4vw,1.34rem)",
        fontWeight:500,color:pal.ink,lineHeight:1.6,
        marginTop:"0.75rem",marginBottom:"1rem",
        padding:"0.85rem 1rem",borderRadius:14,
        borderLeft:`5px solid ${pal.sand}`,
        background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>{tr(<>
        Bézout handed you a modular inverse: a number that undoes a multiplication on a clock
        face. Here is the lock it was built to open.
      </>, <>Bézout ti ha dato un inverso modulare: un numero che annulla una moltiplicazione sul quadrante di un orologio. Ecco il lucchetto che doveva aprire.</>)}</div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
        lineHeight:1.85,marginBottom:"0.85rem"}}>{tr(<>
        That little padlock in the address bar is this, running. Your card number, your messages,
        your passwords, all sitting behind two prime numbers you will never see.
      </>, <>Quel lucchetto nella barra degli indirizzi è questo, in funzione. Il numero della tua carta, i tuoi messaggi, le tue password, tutto dietro due numeri primi che non vedrai mai.</>)}</div>
    </motion.div>

    {/* Tabs */}
    <PartSwitch dark={dark} innerRef={tabRef} accent={pal.viol} accentF={pal.violF}
      at={tab} onPick={i=>{setTab(i);setTimeout(()=>tabRef.current?.scrollIntoView({behavior:"instant",block:"start"}),50)}}
      parts={[{title:tr("How it works", "Come funziona"),sub:tr("the lock, step by step", "il lucchetto, passo per passo")},{title:tr("See it in action", "Guardalo in azione"),sub:tr("a message sent through it", "un messaggio che ci passa attraverso")}]}/>

    {/* TAB 0: Interactive step discovery */}
    {tab===0&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}>

      {/* Step 1: the asymmetry, produced rather than announced */}
      <Path stack dark={dark} col={pal.viol} beats={[
      {node:<>
      <div style={{borderRadius:12,overflow:"hidden",marginBottom:"0.6rem",
        border:`2px solid ${pal.warm}45`,
        boxShadow:dark?`0 3px 12px ${pal.warm}18`:`0 2px 8px ${pal.warm}10`}}>
        <div style={{padding:"0.7rem 1rem",background:dark?`${pal.warm}16`:`${pal.warm}0b`,
          borderBottom:`1.5px solid ${pal.warm}28`,
          display:"flex",alignItems:"center",gap:"0.7rem"}}>
          <div style={{width:36,height:36,borderRadius:9,background:pal.warmF,flexShrink:0,
            display:"flex",alignItems:"center",justifyContent:"center",
            fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,color:"#fff",
            boxShadow:`0 2px 8px ${pal.warm}50`}}>①</div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:700,color:pal.ink}}>{tr(<>
            Try to come back
          </>, <>Prova a tornare indietro</>)}</div>
        </div>
        <div style={{padding:"0.9rem 1rem",background:dark?"#0a0806":"#fff"}}>
          {/* S7FactorLab makes the reader multiply, then drive a real trial
              divider until it lands, then commit to a division count for a
              340-digit n, then watch the same divider run on a genuine
              1128-bit semiprime and fail to move the count of work remaining.
              Two static panels printing 3233 and 61 × 53 would settle the
              slide's one real claim before the reader arrived. The warm "n =
              p × q is public" strip is still the closing line, and it appears
              after the failure it names. */}
          <S7FactorLab dark={dark}/>
        </div>
      </div>

      </>},
      {cue:tr("Now count what the lock is built on", "Ora conta su che cosa è costruito il lucchetto"), node:<>
      {/* Step 2: φ(n): let them see what it counts */}
      <div style={{borderRadius:12,overflow:"hidden",marginBottom:"0.6rem",
        border:`2px solid ${pal.viol}45`}}>
        <div style={{padding:"0.7rem 1rem",background:dark?`${pal.viol}16`:`${pal.viol}0b`,
          borderBottom:`1.5px solid ${pal.viol}28`,
          display:"flex",alignItems:"center",gap:"0.7rem"}}>
          <div style={{width:36,height:36,borderRadius:9,background:pal.violF,flexShrink:0,
            display:"flex",alignItems:"center",justifyContent:"center",
            fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,color:"#fff",
            boxShadow:`0 2px 8px ${pal.viol}50`}}>②</div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:700,color:pal.ink}}>{tr(<>
            φ(n), the hidden count
          </>, <>φ(n), il conteggio nascosto</>)}</div>
        </div>
        <div style={{padding:"0.9rem 1rem",background:dark?"#0a0806":"#fff",
          display:"flex",flexDirection:"column",gap:"0.55rem"}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.85}}>{tr(<>
            Among the numbers 1, 2, …, n, how many share no factor above 1 with n?
            For small n=12, you can count them directly:
          </>, <>Tra i numeri 1, 2, …, n, quanti non hanno fattori maggiori di 1 in comune con n? Per un n piccolo come 12, puoi contarli direttamente:</>)}</div>
          {/* Visual for n=12 */}
          <div style={{display:"flex",flexWrap:"wrap",gap:"0.25rem",marginBottom:"0.2rem"}}>
            {Array.from({length:12},(_,i)=>i+1).map(k=>{
              const g=((a,b)=>{while(b){[a,b]=[b,a%b]}return a})(k,12)
              const cop=g===1
              return<div key={k} style={{width:38,height:38,borderRadius:6,
                display:"flex",alignItems:"center",justifyContent:"center",
                background:cop?(dark?`${pal.viol}25`:`${pal.viol}12`):(dark?"rgba(255,255,255,0.05)":"rgba(0,0,0,0.04)"),
                border:`2px solid ${cop?pal.viol+"55":pal.bdr}`,
                fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:cop?700:400,
                color:TXT(cop?pal.viol:pal.ink2, dark)}}>
                {k}
              </div>
            })}
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.75}}>
            {tr(<><span style={{color:pal.violT,fontWeight:700}}>Purple</span>: coprime to 12.
            Count: 1,5,7,11 → φ(12) = 4.
            For n = p×q with distinct primes, count what to throw away instead: among 1…pq the
            only numbers sharing a factor with n are the q multiples of p and the p multiples of q,
            and n itself got counted in both. So φ(n) = pq − p − q + 1 ={" "}
            <strong style={{fontFamily:"'DM Mono',monospace",color:pal.violT}}>(p−1)(q−1)</strong>.
            This is the number that rules the key relationship, and it is why knowing n without
            knowing p and q is not enough.
          </>, <><span style={{color:pal.violT,fontWeight:700}}>Viola</span>: coprimi con 12. Conteggio: 1,5,7,11 → φ(12) = 4. Per n = p×q con primi distinti, conta invece che cosa buttare via: tra 1…pq gli unici numeri che hanno un fattore in comune con n sono i q multipli di p e i p multipli di q, e n stesso è stato contato in entrambi. Quindi φ(n) = pq − p − q + 1 = <strong style={{fontFamily:"'DM Mono',monospace",color:pal.violT}}>(p−1)(q−1)</strong>. È il numero che governa il rapporto tra le chiavi, ed è per questo che conoscere n senza conoscere p e q non basta.</>)}</div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",color:pal.ink2,
            padding:"0.35rem 0.75rem",borderRadius:6,
            background:dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.03)",
            border:`1px solid ${pal.bdr}`}}>
            φ(3233) = (61−1)(53−1) = 60 × 52 = 3120
          </div>
          <div style={{padding:"0.5rem 0.8rem",borderRadius:9,
            background:dark?`${pal.viol}10`:`${pal.viol}07`,
            borderLeft:`3px solid ${pal.viol}60`,
            fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink2,lineHeight:1.65}}>{tr(<>
            Keep φ(n) secret. Whoever has it can work out d, and whoever has d has everything.
          </>, <>Tieni segreto φ(n). Chi ce l'ha può ricavare d, e chi ha d ha tutto.</>)}</div>
        </div>
      </div>

      </>},
      {cue:tr("Build the lock and the key", "Costruisci il lucchetto e la chiave"), node:<>
      {/* Step 3+4: e and d together: the lock and key */}
      <div style={{borderRadius:12,overflow:"hidden",marginBottom:"0.6rem",
        border:`2px solid ${pal.sage}45`}}>
        <div style={{padding:"0.7rem 1rem",background:dark?`${pal.sage}16`:`${pal.sage}0b`,
          borderBottom:`1.5px solid ${pal.sage}28`,
          display:"flex",alignItems:"center",gap:"0.7rem"}}>
          <div style={{display:"flex",gap:"0.4rem"}}>
            {["③","④"].map((n,i)=>(
              <div key={i} style={{width:36,height:36,borderRadius:9,
                background:i===0?pal.sageF:"#c04030",flexShrink:0,
                display:"flex",alignItems:"center",justifyContent:"center",
                fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,color:"#fff",
                boxShadow:`0 2px 8px ${i===0?pal.sage:"#c04030"}50`}}>{n}</div>
            ))}
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:700,color:pal.ink}}>{tr(<>
            e and d: the lock and the key
          </>, <>e e d: il lucchetto e la chiave</>)}</div>
        </div>
        <div style={{padding:"0.9rem 1rem",background:dark?"#0a0806":"#fff",
          display:"flex",flexDirection:"column",gap:"0.55rem"}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.85}}>{tr(<>
            Choose e coprime to φ(n). Then find d such that e·d ≡ 1 (mod φ(n)).
            They are modular inverses: what one does, the other undoes.
          </>, <>Scegli e coprimo con φ(n). Poi trova d tale che e·d ≡ 1 (mod φ(n)). Sono inversi modulari: quello che fa uno, l'altro lo disfa.</>)}</div>
          <div style={{display:"flex",gap:"0.5rem",flexWrap:"wrap"}}>
            <div style={{flex:1,minWidth:140,borderRadius:12,overflow:"hidden",
              border:`1.5px solid ${pal.sage}45`}}>
              <div style={{padding:"0.45rem 0.75rem",background:dark?`${pal.sage}14`:`${pal.sage}09`,
                borderBottom:`1px solid ${pal.sage}25`,
                fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,color:pal.sageT}}>{tr(<>
                e · PUBLIC key
              </>, <>e · chiave PUBBLICA</>)}</div>
              <div style={{padding:"0.6rem 0.75rem",background:dark?"rgba(0,0,0,0.12)":"#fff"}}>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.4rem",fontWeight:700,
                  color:pal.sageT,marginBottom:"0.2rem"}}>17</div>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.65}}>{tr(<>
                  Share with the world.<br/>Anyone uses (e, n) to encrypt.
                </>, <>Condividila con il mondo.<br/>Chiunque usa (e, n) per cifrare.</>)}</div>
              </div>
            </div>
            <div style={{flex:1,minWidth:140,borderRadius:12,overflow:"hidden",
              border:`1.5px solid #c0403045`}}>
              <div style={{padding:"0.45rem 0.75rem",
                background:dark?"rgba(192,64,48,0.12)":"rgba(192,64,48,0.11)",
                borderBottom:`1px solid rgba(192,64,48,0.2)`,
                fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,color:TXT("#c04030", dark)}}>{tr(<>
                d · PRIVATE key
              </>, <>d · chiave PRIVATA</>)}</div>
              <div style={{padding:"0.6rem 0.75rem",background:dark?"rgba(0,0,0,0.12)":"#fff"}}>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.4rem",fontWeight:700,
                  color:TXT("#c04030", dark),marginBottom:"0.2rem"}}>2753</div>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.65}}>{tr(<>
                  Keep secret.<br/>Only you use d to decrypt.
                </>, <>Tienila segreta.<br/>Solo tu usi d per decifrare.</>)}</div>
              </div>
            </div>
          </div>
          {/* This line is the check that e and d really are inverses, the
              claim the two key cards above rest on, so it is not set below
              the body floor in the quietest box on the slide. */}
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:800,
            color:pal.ink,padding:"0.5rem 0.8rem",borderRadius:6,lineHeight:1.6,
            background:dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.03)",
            border:`1px solid ${pal.bdr}`}}>{tr(<>
            17 × 2753 = 46801 = 15 × 3120 + 1{"  "}→{"  "}ed ≡ 1 (mod φ(n)) ✓
          </>, <>17 × 2753 = 46801 = 15 × 3120 + 1 → ed ≡ 1 (mod φ(n)) ✓</>)}</div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.82}}>{tr(<>
            Finding d is just Euclid run backwards, which takes no time at all. But it needs
            φ(n), and φ(n) needs p and q. That chain is the entire thing holding the lock shut.
          </>, <>Trovare d è solo Euclide al contrario, che non richiede praticamente tempo. Ma ha bisogno di φ(n), e φ(n) ha bisogno di p e q. Quella catena è tutto quello che tiene chiuso il lucchetto.</>)}</div>
        </div>
      </div>

      {/* Step 5: encrypt/decrypt formula with intuition */}
      <div style={{borderRadius:12,overflow:"hidden",marginBottom:"0.6rem",
        border:`2px solid ${pal.warm}45`}}>
        <div style={{padding:"0.7rem 1rem",background:dark?`${pal.warm}16`:`${pal.warm}0b`,
          borderBottom:`1.5px solid ${pal.warm}28`,
          display:"flex",alignItems:"center",gap:"0.7rem"}}>
          <div style={{width:36,height:36,borderRadius:9,background:pal.warmF,flexShrink:0,
            display:"flex",alignItems:"center",justifyContent:"center",
            fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,color:"#fff",
            boxShadow:`0 2px 8px ${pal.warm}50`}}>⑤</div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:700,color:pal.ink}}>{tr(<>
            Encrypt and decrypt: the formulas
          </>, <>Cifrare e decifrare: le formule</>)}</div>
        </div>
        <div style={{padding:"0.9rem 1rem",background:dark?"#0a0806":"#fff",
          display:"flex",flexDirection:"column",gap:"0.55rem"}}>
          <div style={{display:"flex",gap:"0.5rem",flexWrap:"wrap"}}>
            {[
              {label:tr("Encrypt", "Cifra"),sub:tr("anyone with public key", "chiunque abbia la chiave pubblica"),formula:"C = Mᵉ (mod n)",col:pal.viol},
              {label:tr("Decrypt", "Decifra"),sub:tr("only holder of private key", "solo chi ha la chiave privata"),formula:"M = Cᵈ (mod n)",col:pal.sage},
            ].map(({label,sub,formula,col})=>(
              <div key={label} style={{flex:1,minWidth:140,borderRadius:12,overflow:"hidden",
                border:`1.5px solid ${col}45`}}>
                <div style={{padding:"0.45rem 0.75rem",background:dark?`${col}14`:`${col}09`,
                  borderBottom:`1px solid ${col}25`,
                  /* space-between with no gap: at phone width both children
                     fill the row, the free space goes to zero and the two
                     read as one word, "Encryptanyone with public key". */
                  display:"flex",justifyContent:"space-between",alignItems:"baseline",
                  gap:"0.5rem",flexWrap:"wrap"}}>
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,color:TXT(col, dark)}}>
                    {label}
                  </div>
                  <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.12rem",color:pal.ink2,fontStyle:"italic"}}>
                    {sub}
                  </div>
                </div>
                {/* This card is headed "Encrypt and decrypt: the formulas"
                    and the two formulas are the objects it exists to deliver,
                    so they are at hero size rather than quieter than the
                    sentence describing them, each keeping its card's own
                    colour so the exponent that separates them is what the eye
                    lands on. */}
                <div style={{padding:"0.7rem 0.75rem",background:dark?"rgba(0,0,0,0.12)":"#fff",
                  fontFamily:"'Fraunces',serif",fontSize:"clamp(1.35rem, 5.6vw, 1.85rem)",
                  fontWeight:800,letterSpacing:"-0.015em",lineHeight:1.25,color:TXT(col, dark),textAlign:"center"}}>
                  {formula}
                </div>
              </div>
            ))}
          </div>
          {/* This says only what the two formulas are TO each other, which is
              what a reader needs at this point in the tab. The M^(ed) = M
              argument is already walked by the reveal in part two and by the
              violet panel at the foot of the slide, one on live numbers and
              one as the general idea; a third copy on one slide adds
              nothing. */}
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.85}}>{tr(<>
            Notice the two formulas are the same operation with a different exponent.
            Encrypting and decrypting are not opposite procedures; they are one procedure
            run twice, and <strong style={{color:pal.sageT}}>e·d ≡ 1 (mod φ(n))</strong> is
            precisely the condition that makes the second run land back where you started.
          </>, <>Nota che le due formule sono la stessa operazione con un esponente diverso. Cifrare e decifrare non sono procedure opposte; sono una procedura fatta due volte, e <strong style={{color:pal.sageT}}>e·d ≡ 1 (mod φ(n))</strong> è proprio la condizione che fa tornare la seconda corsa al punto di partenza.</>)}</div>
        </div>
      </div>

      </>},
      {cue:tr("And why none of it can be undone", "E perché niente di tutto questo si può disfare"), node:<>
      {/* Security summary: visual chain */}
      <div style={{borderRadius:12,overflow:"hidden",marginBottom:"0.85rem",
        border:`2px solid ${pal.warm}45`}}>
        <div style={{padding:"0.65rem 1rem",
          background:dark?`${pal.warm}14`:`${pal.warm}09`,
          borderBottom:`1px solid ${pal.warm}25`,
          fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,
          color:pal.warmT,textTransform:"uppercase",letterSpacing:"0.07em"}}>{tr(<>
          The security chain: why it holds
        </>, <>La catena della sicurezza: perché regge</>)}</div>
        <div style={{padding:"0.75rem 1rem",background:dark?"#0a0806":"#fff"}}>
          <div style={{display:"flex",flexDirection:"column",gap:"0.3rem",marginBottom:"0.5rem"}}>
            {/* The last link points at the search the reader runs on a real
                1128-bit n in card ①, rather than asserting that factoring is
                computationally impossible with no way to check it. */}
            {[
              {col:"#c04030",t:tr("To break RSA → need d", "Per rompere RSA → serve d")},
              {col:pal.viol,t:tr("To get d → need φ(n)", "Per avere d → serve φ(n)")},
              {col:pal.warm,t:tr("To get φ(n) → need p and q", "Per avere φ(n) → servono p e q")},
              {col:pal.sage,t:tr("To get p and q → must factor n", "Per avere p e q → bisogna scomporre n")},
              {col:pal.ink2,t:tr("Factoring n → the search you ran in ①, which does not finish", "Scomporre n → la ricerca che hai fatto in ①, che non finisce")},
            ].map(({col,t},i)=>(
              <div key={i} style={{display:"flex",alignItems:"center",gap:"0.5rem"}}>
                {i>0&&<div style={{width:1,height:14,background:pal.bdr,marginLeft:9,flexShrink:0}}/>}
                <div style={{display:"flex",alignItems:"center",gap:"0.5rem",width:"100%"}}>
                  <div style={{width:18,height:18,borderRadius:2,background:col,flexShrink:0}}/>
                  <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.6}}>
                    {fixExp(t)}
                  </div>
                </div>
              </div>
            ))}
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
            fontStyle:"italic",lineHeight:1.65}}>
            {/* Saying that no polynomial-time classical algorithm is known to
                exist states the open question as if it were settled the other
                way, so both halves are separated out. */}{tr(<>
            Break any link and RSA falls, but the bottom link, factoring, has never been broken.
            No polynomial-time classical algorithm for it is known, and nobody has shown that
            none can exist either.
          </>, <>Rompi un anello qualsiasi e RSA cade, ma l'anello in fondo, la scomposizione, non è mai stato rotto. Non si conosce nessun algoritmo classico in tempo polinomiale, e nessuno ha nemmeno dimostrato che non possa esisterne uno.</>)}</div>
        </div>
      </div>

      {/* Bridge */}
      <motion.button whileHover={{scale:1.03,y:-1}} whileTap={{scale:0.96}}
        onClick={()=>{setTab(1);setTimeout(()=>tabRef.current?.scrollIntoView({behavior:"instant",block:"start"}),50)}}
        className="kaus-cardx" style={{width:"100%",padding:"0.85rem 1.1rem",borderRadius:12,cursor:"pointer",
          background:dark?`${pal.sage}20`:`${pal.sage}10`,
          border:`2px solid ${pal.sage}60`,marginBottom:"0.85rem",
          display:"flex",alignItems:"center",justifyContent:"space-between",gap:"0.5rem",
          boxShadow:dark?`0 5px 18px ${pal.sage}28`:`0 4px 14px ${pal.sage}20`,
          position:"relative",overflow:"hidden"}}>
        <div style={{position:"absolute",top:0,left:0,right:0,height:3,
          background:`linear-gradient(90deg,${pal.sage},${pal.sage}80,${pal.sage})`,
          borderRadius:"12px 12px 0 0"}}/>
        <div style={{textAlign:"left"}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,
            color:pal.sageT,textTransform:"uppercase",letterSpacing:"0.08em",marginBottom:"0.2rem",
            display:"flex",alignItems:"center",gap:"0.4rem"}}>
            {tr(<><span style={{fontSize:"1.12rem"}}>👉</span>
            <span>on to part two: see it in action</span></>, <><span style={{fontSize:"1.12rem"}}>👉</span><span>alla seconda parte: guardalo in azione</span></>)}
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:700,color:pal.ink}}>{tr(<>
            Now run the actual encryption and decryption.
          </>, <>Ora fai girare la cifratura e la decifratura vere.</>)}</div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.03rem",color:pal.ink2,marginTop:"0.1rem"}}>{tr(<>
            Pick primes, choose a message, watch the maths work.
          </>, <>Scegli i primi, scegli un messaggio, guarda la matematica lavorare.</>)}</div>
        </div>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,
          color:"#fff",flexShrink:0,padding:"0.35rem 0.65rem",borderRadius:6,
          background:pal.sageF,boxShadow:`0 2px 8px ${pal.sage}50`}}>{tr(<>tap →</>, <>tocca →</>)}</div>
      </motion.button>
      </>},
      ]}/>
    </motion.div>}
    {/* TAB 1: RSA in action */}
    {tab===1&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}>

      {/* Keys, then a message locked with them, then the same message
          coming back. Three stages of one machine, and a reader shown all
          three at once reads none of them: the encrypt step only means
          anything with the key still the last thing on screen. */}
      <Path stack dark={dark} col={pal.viol} beats={[
        {node:<>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
        lineHeight:1.85,marginBottom:"0.8rem"}}>{tr(<>
        The maths below is identical to real RSA, just with smaller primes so the numbers stay readable.
        Pick p, q and a message. Every value is computed live.
      </>, <>La matematica qui sotto è identica al vero RSA, solo con primi più piccoli così i numeri restano leggibili. Scegli p, q e un messaggio. Ogni valore è calcolato dal vivo.</>)}</div>

      {/* Step 1: Key generation */}
      <div style={{borderRadius:12,overflow:"hidden",marginBottom:"0.65rem",
        border:`2px solid ${pal.warm}45`}}>
        <div style={{padding:"0.65rem 1rem",
          background:dark?`${pal.warm}14`:`${pal.warm}09`,
          borderBottom:`1.5px solid ${pal.warm}25`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,
            color:pal.warmT,textTransform:"uppercase",letterSpacing:"0.08em",marginBottom:"0.15rem"}}>{tr(<>
            Key generation
          </>, <>Generazione delle chiavi</>)}</div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:700,color:pal.ink}}>{tr(<>
            Choose your two primes
          </>, <>Scegli i tuoi due primi</>)}</div>
        </div>
        <div style={{padding:"0.85rem 1rem",background:dark?"#0a0806":"#fff"}}>
          <div style={{display:"flex",gap:"0.75rem",marginBottom:"0.75rem",flexWrap:"wrap"}}>
            {[{label:"p",val:p,opts:[61,67,71,79],set:setP,col:pal.warm},
              {label:"q",val:q,opts:[53,59,73,83],set:setQ,col:pal.viol}].map(({label,val,opts,set,col})=>(
              <div key={label}>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,
                  color:TXT(col, dark),marginBottom:"0.3rem",textTransform:"uppercase",letterSpacing:"0.06em"}}>
                  {tr(<>{label} (prime):
                </>, <>{label} (primo):</>)}</div>
                <div style={{display:"flex",gap:"0.3rem",flexWrap:"wrap"}}>
                  {opts.map(o=>(
                    <motion.button key={o}
                      whileHover={val===o?{}:{scale:1.08,y:-1,borderColor:col}}
                      whileTap={{scale:0.93}} onClick={()=>set(o)}
                      style={{padding:"0.35rem 0.75rem",borderRadius:9,cursor:"pointer",
                        fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:val===o?700:400,
                        // The chosen chip is a surface carrying white type,
                        // and the warm accent is 4.07:1 under it. whiteOn
                        // walks the fill down until the white clears; the
                        // border keeps the hue as it was drawn.
                        background:val===o?whiteOn(col):(dark?"rgba(255,255,255,0.07)":"rgba(0,0,0,0.05)"),
                        color:TXT(val===o?"#fff":pal.ink, dark),border:`1.5px solid ${val===o?col:pal.bdr}`,
                        boxShadow:val===o?`0 2px 10px ${col}55`:"none",transition:"box-shadow 0.15s"}}>
                      {o}
                    </motion.button>
                  ))}
                </div>
              </div>
            ))}
          </div>

          {/* Computed keys: with labels and values both readable */}
          <motion.div key={`${p}-${q}`} initial={{opacity:0,y:5}} animate={{opacity:1,y:0}}
            transition={{duration:0.35}}
            style={{display:"flex",flexDirection:"column",gap:"0.4rem"}}>
            {[
              {label:"n = p × q",sub:tr("public modulus", "modulo pubblico"),val:`${p} × ${q} = ${n}`,col:pal.warm},
              {label:"φ(n) = (p−1)(q−1)",sub:tr("Euler’s totient, kept secret", "funzione di Eulero, tenuta segreta"),val:`${p-1} × ${q-1} = ${phi}`,col:pal.viol},
              {label:"e = 17",sub:"public exponent, gcd(17, "+phi+") = 1",val:tr(`public key: (17, ${n})`, `chiave pubblica: (17, ${n})`),col:pal.sage},
              {label:`d = ${d||"…"}`,sub:tr("private exponent, the modular inverse of e", "esponente privato, l'inverso modulare di e"),val:`17 × ${d} mod ${phi} = ${d?(17*d)%phi:"…"}`,col:"#c04030"},
            ].map(({label,sub,val,col},i)=>(
              <motion.div key={label}
                initial={{opacity:0,x:-6}} animate={{opacity:1,x:0}} transition={{delay:i*0.05,duration:0.3}}
                style={{borderRadius:12,overflow:"hidden",
                border:`1.5px solid ${col}35`,boxShadow:`0 2px 10px ${col}18`}}>
                <div style={{padding:"0.45rem 0.8rem",
                  background:dark?`${col}12`:`${col}08`,
                  borderBottom:`1px solid ${col}20`,
                  display:"flex",justifyContent:"space-between",alignItems:"baseline",
                  flexWrap:"wrap",gap:"0.3rem"}}>
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
                    fontWeight:700,color:TXT(col, dark)}}>{label}</div>
                  <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.12rem",
                    color:pal.ink2,fontStyle:"italic"}}>{sub}</div>
                </div>
                <div style={{padding:"0.4rem 0.8rem",background:dark?"rgba(0,0,0,0.15)":"#fff",
                  fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
                  fontWeight:700,color:pal.ink}}>
                  {val}
                </div>
              </motion.div>
            ))}
          </motion.div>
          {/* φ ARRIVES AS A FORMULA WITH A GREEK NAME AND NO REASON, AND IT
              IS THE ONE QUANTITY THE WHOLE SECURITY ARGUMENT TURNS ON. The
              card above prints φ(n) = (p−1)(q−1) as a step, and three screens
              later the attacker's chain stops precisely because reaching φ
              needs p and q. A reader who cannot see why φ is that product has
              to take the central claim of the slide on trust. It costs four
              lines of inclusion-exclusion, which Combinatorics has already
              given them, and it makes "φ needs p and q" something they can
              see rather than something they are told.
              _TEACHING_STANDARD rule 13. */}
          <div style={{marginTop:"0.7rem",borderRadius:12,padding:"0.75rem 0.9rem",
            border:`1.5px dashed ${pal.viol}66`,
            background:dark?`${pal.viol}10`:`${pal.viol}06`,
            fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.72}}>
            {tr(<><b style={{color:pal.violT}}>That second line is the one number this whole lock
            depends on</b>, so here is where it comes from. φ(n) counts how many numbers from 1 to
            n share no factor with n. Count the ones that do instead, and it is a plain
            inclusion-exclusion of the kind Combinatorics ran on two overlapping groups:
            </>, <><b style={{color:pal.violT}}>Quella seconda riga è l'unico numero da cui dipende tutto questo lucchetto</b>, quindi ecco da dove viene. φ(n) conta quanti numeri da 1 a n non hanno fattori in comune con n. Conta invece quelli che ne hanno, ed è un semplice principio di inclusione-esclusione del tipo che Combinatoria ha usato su due gruppi sovrapposti:</>)}<div style={{marginTop:"0.45rem",fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
              lineHeight:1.8,color:pal.ink}}>{tr(<>
              multiples of p: q of them<br/>
              multiples of q: p of them<br/>
              counted twice: pq itself, 1 of them<br/>
              φ = pq − q − p + 1 = (p−1)(q−1)
            </>, <>multipli di p: q in tutto<br/>multipli di q: p in tutto<br/>contato due volte: pq stesso, 1 in tutto<br/>φ = pq − q − p + 1 = (p−1)(q−1)</>)}</div>
            <div style={{marginTop:"0.45rem"}}>{tr(<>
              Nothing there needed a theorem, and notice what it did need:{" "}
              <b style={{color:pal.violT}}>p and q, separately.</b> Hand somebody n = {n} alone
              and that calculation has nothing to run on, which is exactly where the attacker
              gets stuck a few screens from here.
            </>, <>Lì non serviva nessun teorema, e nota di che cosa c'era bisogno: <b style={{color:pal.violT}}>p e q, separatamente.</b> Dai a qualcuno solo n = {n} e quel calcolo non ha niente su cui lavorare, ed è proprio lì che l'attaccante si blocca qualche schermata più avanti.</>)}</div>
          </div>
        </div>
      </div>
        </>},
        {cue:tr("Now lock a message with that key", "Ora chiudi un messaggio con quella chiave"), node:<>
      {/* Step 2: Message + encrypt */}
      <div style={{borderRadius:12,overflow:"hidden",marginBottom:"0.65rem",
        border:`2px solid ${pal.viol}45`}}>
        <div style={{padding:"0.65rem 1rem",
          background:dark?`${pal.viol}14`:`${pal.viol}09`,
          borderBottom:`1.5px solid ${pal.viol}25`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,
            color:pal.violT,textTransform:"uppercase",letterSpacing:"0.08em",marginBottom:"0.15rem"}}>{tr(<>
            Encryption
          </>, <>Cifratura</>)}</div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:700,color:pal.ink}}>{tr(<>
            Choose a message M (any whole number from 2 to {n-1})
          </>, <>Scegli un messaggio M (un numero intero qualsiasi da 2 a {n-1})</>)}</div>
        </div>
        <div style={{padding:"0.85rem 1rem",background:dark?"#0a0806":"#fff"}}>
          <div style={{display:"flex",alignItems:"center",gap:"0.75rem",marginBottom:"0.75rem",flexWrap:"wrap"}}>
            <div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,
                color:pal.violT,textTransform:"uppercase",letterSpacing:"0.06em",marginBottom:"0.3rem"}}>{tr(<>
                M (your message):
              </>, <>M (il tuo messaggio):</>)}</div>
              <input value={msgIn} aria-label={tr("M, your message, as a number", "M, il tuo messaggio, come numero")}
                onChange={e=>{const raw=e.target.value.replace(/\D/g,"").slice(0,4);setMsgIn(raw)}}
                onKeyDown={e=>{if(e.key==="Enter")s7MsgSubmit()}}
                style={{width:90,padding:"0.4rem 0.6rem",borderRadius:9,
                  border:`2px solid ${pal.viol}50`,background:dark?"#120a04":"#fff",
                  color:pal.ink,fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",
                  fontWeight:700,outline:"none",textAlign:"center"}}
              />
              <motion.button whileHover={{scale:1.08,y:-1}} whileTap={{scale:0.93}}
                onClick={()=>s7MsgSubmit()}
                style={{padding:"0.4rem 1rem",borderRadius:9,border:"none",cursor:"pointer",
                  background:pal.violF,color:"#fff",
                  fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:700,
                  boxShadow:`0 2px 8px ${pal.viol}50`}}>
                →
              </motion.button>
            </div>
          </div>

          {msgErr!==null&&<div style={{marginBottom:"0.75rem",padding:"0.6rem 0.85rem",borderRadius:12,
            background:dark?"rgba(192,64,48,0.12)":"rgba(192,64,48,0.1)",
            border:"1.5px solid rgba(192,64,48,0.45)",
            fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.6}}>
            {tr(<>{msgErr} squares to 1 mod {n}, so encrypting it hands it straight back and every
            exponent below would “recover” it. There are four such numbers for any n = pq, and
            n−1 is one of them. Pick a different M and the three exponents come apart.
          </>, <>{msgErr} al quadrato fa 1 mod {n}, quindi cifrarlo te lo restituisce tale e quale e ogni esponente qui sotto lo "recupererebbe". Ci sono quattro numeri così per ogni n = pq, e n−1 è uno di loro. Scegli un altro M e i tre esponenti si separano.</>)}</div>}

          {encrypted!==null&&<>
            {/* Encryption formula and result */}
            <div style={{borderRadius:12,overflow:"hidden",border:`1.5px solid ${pal.viol}40`,marginBottom:"0.5rem"}}>
              <div style={{padding:"0.45rem 0.8rem",
                background:dark?`${pal.viol}12`:`${pal.viol}08`,
                borderBottom:`1px solid ${pal.viol}20`,
                fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",color:pal.violT,fontWeight:700}}>{tr(<>
                C = Mᵉ mod n = {msg}¹⁷ mod {n}</>, <>C = Mᵉ mod n = {msg}¹⁷ mod {n}</>)}
              </div>
              <div style={{padding:"0.6rem 0.8rem",background:dark?"rgba(0,0,0,0.15)":"#fff",
                display:"flex",alignItems:"center",gap:"0.75rem"}}>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"2rem",
                  fontWeight:700,color:pal.violT,lineHeight:1}}>{encrypted}</div>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.65}}>{tr(<>
                  Ciphertext C. This is what gets transmitted.<br/>
                  Anyone can compute this, since they have e and n.
                </>, <>Testo cifrato C. È quello che viene trasmesso.<br/>Chiunque può calcolarlo, perché ha e e n.</>)}</div>
              </div>
            </div>
          </>}
        </div>
      </div>
        </>},
        {cue:tr("And take the lock off again", "E togli di nuovo il lucchetto"), node:<>
      {/* Step 3: Decrypt */}
      {encrypted!==null&&d&&<div style={{borderRadius:12,overflow:"hidden",marginBottom:"0.65rem",
        border:`2px solid ${pal.sage}50`}}>
        <div style={{padding:"0.65rem 1rem",
          background:dark?`${pal.sage}16`:`${pal.sage}0b`,
          borderBottom:`1.5px solid ${pal.sage}28`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,
            color:pal.sageT,textTransform:"uppercase",letterSpacing:"0.08em",marginBottom:"0.15rem"}}>{tr(<>
            Decryption
          </>, <>Decifratura</>)}</div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:700,color:pal.ink}}>
            {undo===null?<>{tr(<>Three numbers, all of them printed further up this tab. Only one of them finishes the lap. Which?</>, <>Tre numeri, tutti stampati più su in questa scheda. Solo uno completa il giro. Quale?</>)}</>
              :<>{tr(<>Applying the private key d = {d}, which only the recipient can do</>, <>Applicare la chiave privata d = {d}, cosa che solo il destinatario può fare</>)}</>}
          </div>
        </div>
        <div style={{padding:"0.85rem 1rem",background:dark?"#0a0806":"#fff"}}>
          {undo===null&&<div style={{marginBottom:"0.2rem"}}>
            <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.7,marginBottom:"0.7rem"}}>{tr(<>
              All three are printed further up this tab. Tap one and it is genuinely
              run: the panel shows C<sup>k</sup> mod {n} for whichever you choose.
            </>, <>Sono tutti e tre stampati più su in questa scheda. Toccane uno e viene davvero eseguito: il pannello mostra C<sup>k</sup> mod {n} per quello che scegli.</>)}</div>
            <div style={{display:"flex",gap:"0.5rem",flexWrap:"wrap"}}>
              {undoOpts.map(({k,tag})=>{
                const miss=undoTries.find(t=>t.k===k)
                return<motion.button key={k} whileHover={miss?{}:{scale:1.05,y:-2}} whileTap={{scale:0.94}}
                  animate={undoShake===k?{x:[0,-6,6,-5,0]}:{}}
                  onClick={()=>pickUndo(k)}
                  style={{padding:"0.55rem 0.95rem",borderRadius:12,cursor:miss?"default":"pointer",
                    border:`2px solid ${miss?"#c04030":pal.sage+"60"}`,textAlign:"left",
                    background:miss?"rgba(192,64,48,0.13)":(dark?`${pal.sage}16`:`${pal.sage}0a`)}}>
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:800,
                    color:TXT(miss?"#c04030":pal.sageT, dark)}}>{tag}</div>
                  {miss&&<div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",
                    color:TXT("#c04030", dark),marginTop:"0.15rem"}}>→ {miss.out}</div>}
                </motion.button>
              })}
            </div>
            {undoTries.length>0&&<div style={{marginTop:"0.65rem",padding:"0.6rem 0.85rem",borderRadius:12,
              borderLeft:`4px solid ${pal.warm}`,background:dark?`${pal.warm}12`:`${pal.warm}08`,
              fontSize:"1.2rem",color:pal.ink,lineHeight:1.65}}>{tr(<>
              That exponent lands C somewhere else below {n}. Every exponent does something to C;
              only the one that finishes the lap brings the message back.
            </>, <>Quell'esponente porta C da un'altra parte sotto {n}. Ogni esponente fa qualcosa a C; solo quello che completa il giro riporta indietro il messaggio.</>)}</div>}
          </div>}
          {undo!==null&&<div style={{borderRadius:12,overflow:"hidden",border:`1.5px solid ${pal.sage}40`,marginBottom:"0.6rem"}}>
            <div style={{padding:"0.45rem 0.8rem",
              background:dark?`${pal.sage}12`:`${pal.sage}08`,
              borderBottom:`1px solid ${pal.sage}20`,
              fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",color:pal.sageT,fontWeight:700}}>{tr(<>
              M = Cᵈ mod n = {encrypted}</>, <>M = Cᵈ mod n = {encrypted}</>)}{sup(d)}{tr(<> mod {n}</>, <> mod {n}</>)}
            </div>
            <div style={{padding:"0.6rem 0.8rem",background:dark?"rgba(0,0,0,0.15)":"#fff",
              display:"flex",alignItems:"center",gap:"0.75rem"}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"2rem",
                fontWeight:700,color:TXT(decrypted===msg?pal.sageT:"#c04030", dark),lineHeight:1}}>
                {decrypted}
              </div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
                color:pal.ink,lineHeight:1.7}}>
                {decrypted===msg
                  ?<>{tr(<><strong style={{color:pal.sageT}}>✓ Recovered perfectly.</strong>{" "}
                    M = {decrypted}, exactly the original message.</>, <><strong style={{color:pal.sageT}}>✓ Recuperato alla perfezione.</strong> M = {decrypted}, esattamente il messaggio originale.</>)}</>
                  :tr("Decryption failed: the message must be less than n.", "Decifratura fallita: il messaggio deve essere minore di n.")}
              </div>
            </div>
          </div>}

          {/* Why it works */}
          {undo!==null&&!showWhy&&<motion.button whileHover={{scale:1.03,y:-1}} whileTap={{scale:0.96}}
            onClick={()=>setShowWhy(true)}
            style={{padding:"0.55rem 1rem",borderRadius:9,border:"none",cursor:"pointer",
              background:pal.warmF,color:"#fff",
              fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700,
              boxShadow:`0 3px 12px ${pal.warm}50`}}>
            {/* Same as the other reveal controls on this module: the label
                names the act, not the topic. */}{tr(<>
            Show why C^d recovers M →
          </>, <>Mostra perché C^d recupera M →</>)}</motion.button>}

          {/* The chain runs on the numbers the reader chose, so the k that
              nobody ever sees becomes an actual integer, and the one
              hypothesis the argument needs is stated instead of assumed:
              Euler wants gcd(M, n) = 1. The general argument in letters is
              already the violet panel at the foot of the slide, with the lap
              picture attached. */}
          {undo!==null&&showWhy&&<motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
            style={{display:"flex",flexDirection:"column",gap:"0.45rem"}}>
            {[
              {bold:true,col:pal.warm,t:tr(`e·d = 17 × ${d} = ${e*d}, and ${e*d} = ${(e*d-1)/phi} × ${phi} + 1. So e·d is one more than ${(e*d-1)/phi} whole φ(n)'s.`, `e·d = 17 × ${d} = ${e*d}, e ${e*d} = ${(e*d-1)/phi} × ${phi} + 1. Quindi e·d è uno in più di ${(e*d-1)/phi} φ(n) interi.`)},
              {t:tr(`Raising ${msg} to that power therefore means ${(e*d-1)/phi} complete laps of length ${phi}, and then one single step.`, `Elevare ${msg} a quella potenza vuol dire quindi ${(e*d-1)/phi} giri completi di lunghezza ${phi}, e poi un solo passo.`)},
              {bold:true,col:pal.sage,t:tr(`Euler: M${sup(phi)} ≡ 1 (mod ${n}) for any M sharing no factor with ${n}. The laps are invisible.`, `Eulero: M${sup(phi)} ≡ 1 (mod ${n}) per ogni M che non ha fattori in comune con ${n}. I giri sono invisibili.`)},
              {t:tr(`Only the single step survives, which is why ${encrypted} came back as ${msg}. The one thing Euler asks of M is gcd(M, n) = 1, and the only messages that fail it are multiples of p or of q: stumbling on one would mean you had already factored n.`, `Sopravvive solo il passo singolo, ed è per questo che ${encrypted} è tornato come ${msg}. L'unica cosa che Eulero chiede a M è MCD(M, n) = 1, e gli unici messaggi che non la rispettano sono multipli di p o di q: imbattersi in uno vorrebbe dire aver già scomposto n.`)},
            ].map(({bold,t,col},i)=>(
              <div key={i} style={{padding:"0.6rem 0.85rem",borderRadius:12,
                background:bold?(dark?`${col}14`:`${col}09`):(dark?"rgba(255,255,255,0.03)":"rgba(0,0,0,0.02)"),
                borderLeft:`3px solid ${bold?col:pal.bdr}`,
                fontFamily:bold?"'DM Mono',monospace":"'Fraunces',serif",
                fontSize:"1.3rem",fontWeight:bold?700:400,
                color:TXT(bold?(col||pal.warmT):pal.ink, dark),lineHeight:bold?1.6:1.82}}>
                {fixExp(t)}
              </div>
            ))}
          </motion.div>}
        </div>
      </div>}
        </>},
      ]}/>
    </motion.div>}

    {/* WHY encrypting and then decrypting hands the message back, stated here
        rather than left as a single clause inside one step card's `why`
        string. It invokes Euler's theorem, which the module states nowhere
        else, and it is positioned as what it actually is: the theorem already
        met on the Fermat slide, with the prime replaced by anything. The
        whole module converges here, so the convergence is spelled out rather
        than implied. */}

    {/* The hint names the first link of the chain. Telling the reader to
        think is not a hint. */}
    {/* Flavour `listen`: the five-link security chain is printed on this
        slide twice, once as a list and once as the lap argument. The question
        is whether it was read as a chain or as five separate facts. */}
    {/* A tip says what kind of decision is coming; it does not narrow the
        field. Opening with "two of these describe a secret" counts the
        options and rules two of the three out before they have been read. */}
    {/* Nobody has to have pressed the multiply box above, so the bridge
        cannot talk about a key the reader built. The claim holds for any RSA
        key, which is also the only version of it the question uses. */}
    <MCQ dark={dark} topic={tr("Following the chain back", "Ripercorrere la catena all'indietro")} flavour="listen"
      coachTip={tr("Everything about RSA is published. So its security is a claim about what one computation costs, not about a secret.", "Tutto di RSA è pubblicato. Quindi la sua sicurezza è un'affermazione su quanto costa un calcolo, non su un segreto.")}
      q={<>
        <div style={{display:"flex",flexWrap:"wrap",gap:"0.5rem",justifyContent:"center",
          marginBottom:"0.55rem"}}>
          {/* LABEL ABOVE VALUE, not beside it. A 1.1rem label next to a
              1.85rem mono value inside an inline-flex pill broke both over
              two lines at phone width and left the two pills different
              widths and indents. */}
          {[{t:tr("the attacker has", "l'attaccante ha"),v:tr("e and n", "e ed n"),c:pal.sage},{t:tr("the attacker wants", "l'attaccante vuole"),v:"d",c:pal.warm}].map(({t,v,c})=>(
            <span key={t} style={{flex:"1 1 150px",minWidth:0,textAlign:"center",
              padding:"0.45rem 0.8rem",borderRadius:12,background:pal.card,
              border:`1.5px solid ${c}`}}>
              <span style={{display:"block",fontSize:"1.12rem",color:pal.ink2,lineHeight:1.3}}>{t}</span>
              <b style={{display:"block",fontFamily:"'DM Mono',monospace",fontSize:"1.7rem",
                color:TXT(c, dark),fontWeight:800,lineHeight:1.25}}>{v}</b>
            </span>
          ))}
        </div>
        <div style={{fontSize:"1.3rem",fontWeight:700,color:pal.ink,lineHeight:1.5,textAlign:"center"}}>{tr(<>
          Everything in RSA is public except p and q. So why can the attacker{" "}
          <b style={{color:pal.warmT}}>not</b> just compute d?
        </>, <>In RSA tutto è pubblico tranne p e q. Quindi perché l'attaccante <b style={{color:pal.warmT}}>non</b> può semplicemente calcolare d?</>)}</div>
      </>}
      options={[
        tr("To find d you need φ(n), and φ(n) needs p and q, which means factoring n", "Per trovare d ti serve φ(n), e φ(n) ha bisogno di p e q, cioè di scomporre n"),
        tr("d is encrypted using a separate key that only the recipient has.", "d è cifrato con una chiave separata che ha solo il destinatario."),
        tr("The value of e is chosen to make d impossible to compute without a quantum computer.", "Il valore di e è scelto per rendere d impossibile da calcolare senza un computer quantistico."),
      ]}
      wrongNotes={[
        null,
        tr("Nothing about d is ever sent, so there is no second key protecting it. The question is why d cannot be worked out from what IS published.", "Niente di d viene mai inviato, quindi non c'è nessuna seconda chiave a proteggerlo. La domanda è perché d non si possa ricavare da quello che È pubblicato."),
        tr("e is chosen for convenience, not for hardness, and a quantum computer is a threat precisely because it WOULD factor n. The wall today is the factoring itself.", "e è scelto per comodità, non per difficoltà, e un computer quantistico è una minaccia proprio perché SCOMPORREBBE n. Il muro oggi è la scomposizione stessa."),
      ]}
      correct={0}
      explanation={<>
        <ExNote dark={dark} accent={pal.warm} label={tr("Where the chain stops", "Dove si ferma la catena")}>{tr(<>
          n = p×q is published, and the step from n back to p and q is the one nobody knows
          how to walk. Every link above it falls the moment that one does, and nothing else in
          the system is hidden at all.
        </>, <>n = p×q è pubblicato, e il passo da n indietro a p e q è quello che nessuno sa percorrere. Ogni anello sopra cade nel momento in cui cade quello, e nient'altro nel sistema è nascosto.</>)}</ExNote>
      </>}
      takeaway={<>{tr(<>RSA’s security is not secrecy about the method, it is a one-way street in the arithmetic itself. Every step is published, and one of them simply cannot be walked backwards in any reasonable time.</>, <>La sicurezza di RSA non è segretezza sul metodo, è una strada a senso unico nell'aritmetica stessa. Ogni passo è pubblicato, e uno di loro semplicemente non si può percorrere all'indietro in un tempo ragionevole.</>)}</>}
      hint={tr("Start at d and walk backwards. d is an inverse mod something: what is that something, and what would you need to know about n to get hold of it? Keep walking until you reach the step nobody knows how to do.", "Parti da d e cammina all'indietro. d è un inverso modulo qualcosa: che cos'è quel qualcosa, e che cosa ti servirebbe sapere di n per mettergli le mani sopra? Continua a camminare finché arrivi al passo che nessuno sa fare.")}
      onAnswer={v=>{if(v){pi.clearWrong();setAns(true)}else{pi.bumpWrong(tr("The separate-key answer invents a second secret, and RSA has exactly one: p and q. If d were guarded by another key, that key would need guarding too, and it would never end.", "La risposta della chiave separata inventa un secondo segreto, e RSA ne ha esattamente uno: p e q. Se d fosse protetto da un'altra chiave, anche quella chiave andrebbe protetta, e non finirebbe mai."))}}}
    />

    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      {/* One row per stage, so the pipeline reads as a pipeline rather than
          as three dense flat lines carrying the module's culminating
          result. */}
      <div className="kaus-cardx" style={{padding:"1rem 1.1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.11)",
        border:`1.5px solid ${pal.sage}`}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:800,
          color:pal.ink,lineHeight:1.4,marginBottom:"0.6rem"}}>{tr(<>
          Every slide in this module, assembled into one machine.
        </>, <>Ogni slide di questo modulo, montata in una sola macchina.</>)}</div>
        <div style={{display:"flex",flexDirection:"column",gap:"0.45rem",marginBottom:"0.7rem"}}>
          {[
            {f:"n = p × q",b:tr("two secret primes, multiplied. Easy forwards, hopeless backwards.", "due primi segreti, moltiplicati. Facile in avanti, impossibile all'indietro.")},
            {f:"φ(n) = (p−1)(q−1)",b:tr("the lap length, computable only if you know p and q.", "la lunghezza del giro, calcolabile solo se conosci p e q.")},
            {f:"e·d ≡ 1 (mod φ(n))",b:tr("d is the modular inverse, found by running Euclid backwards.", "d è l'inverso modulare, trovato facendo girare Euclide al contrario.")},
            // One line, 300px of unbreakable monospace in a 240px card, which
            // pushed the whole page sideways on a 320 phone. It is two
            // statements, so it is set as two lines.
            {f:<>{tr(<>C = Mᵉ mod n,<br/>M = Cᵈ mod n</>, <>C = Mᵉ mod n,<br/>M = Cᵈ mod n</>)}</>,b:tr("encrypt, then complete the lap and the message returns.", "cifra, poi completa il giro e il messaggio ritorna.")},
          ].map(({f,b},i)=>(
            <div key={i} style={{display:"flex",gap:"0.7rem",alignItems:"baseline",flexWrap:"wrap",
              padding:"0.5rem 0.75rem",borderRadius:12,background:pal.card,
              border:`1.5px solid ${pal.sage}44`}}>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:800,
                color:pal.sageT,flexShrink:0}}>{f}</span>
              <span style={{fontSize:"1.03rem",color:pal.ink,lineHeight:1.5}}>{b}</span>
            </div>
          ))}
        </div>
        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75}}>{tr(<>
          Not one piece of this was invented for computers. Euclid is from 300 BC,
          Fermat from 1640, Euler from 1763, and the only modern contribution was
          noticing that{" "}
          <b style={{color:pal.sageT,fontWeight:800}}>a hard problem is a useful
          thing to own</b>.
        </>, <>Nessun pezzo di tutto questo è stato inventato per i computer. Euclide è del 300 a.C., Fermat del 1640, Eulero del 1763, e l'unico contributo moderno è stato accorgersi che <b style={{color:pal.sageT,fontWeight:800}}>un problema difficile è una cosa utile da possedere</b>.</>)}</div>
      </div>
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label={tr("n=pq · φ(n)=(p−1)(q−1) · Euler generalises Fermat · d=e⁻¹ mod φ(n) · security = factoring is hard", "n=pq · φ(n)=(p−1)(q−1) · Eulero generalizza Fermat · d=e⁻¹ mod φ(n) · sicurezza = scomporre è difficile")}/>
      <Next dark={dark} onClick={next} label={tr("Why the message comes back →", "Perché il messaggio torna indietro →")}/>
    </motion.div>}
  </>
}

function NT_S7B({next, dark}) {
  const pal=P(dark)
  // THE SAME KEY THE SLIDE BEFORE BUILT. p and q are its two primes, and
  // this slide only reads the three numbers that follow from them: it has
  // no control of its own, so they are constants here rather than state.
  const p=61, q=53
  const n=p*q
  const phi=(p-1)*(q-1)
  const e=17
  function modInverse(e,phi){for(let d=1;d<phi;d++)if((e*d)%phi===1)return d;return null}
  const d=modInverse(e,phi)
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  return <>
    <SlideIntro dark={dark} beats={[
      {mood:"thinking",eyebrow:"Coach Pi",
       text:tr("You sent a number round the loop and it came home. Nothing obliged it to, so let us find out what did.", "Hai mandato un numero in giro per il cerchio ed è tornato a casa. Niente lo obbligava, quindi scopriamo che cosa l'ha fatto.")},
    ]}/>
    <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
      letterSpacing:"0.1em",textTransform:"uppercase",color:TXT(pal.viol, dark),marginBottom:"0.3rem"}}>{tr(<>
      Why it works
    </>, <>Perché funziona</>)}</div>
    <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.4rem,5.5vw,1.7rem)",fontWeight:800,
      color:pal.ink,lineHeight:1.25,margin:"0.4rem 0 1rem"}}>{tr(<>
      You sent a message round the loop. <span style={{color:pal.violT}}>Nothing says it had to come back.</span></>, <>Hai mandato un messaggio in giro per il cerchio. <span style={{color:pal.violT}}>Niente diceva che dovesse tornare.</span></>)}
    </div>
    <div className="kaus-cardx" style={{borderRadius:16,padding:"1.15rem 1.25rem",marginTop:"1rem",marginBottom:"0.2rem",
      border:`2px solid ${pal.viol}`,background:dark?`${pal.viol}14`:`${pal.viol}09`}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
        letterSpacing:"0.09em",textTransform:"uppercase",color:pal.violT,marginBottom:"0.3rem"}}>{tr(<>
        Why the message comes back at all
      </>, <>Perché il messaggio torna indietro</>)}</div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:800,color:pal.ink,
        lineHeight:1.3,marginBottom:"0.55rem"}}>{tr(<>
        You already know this theorem. It is{" "}
        <span style={{color:pal.violT}}>Fermat</span>, with the prime taken away.
      </>, <>Questo teorema lo conosci già. È <span style={{color:pal.violT}}>Fermat</span>, con il primo tolto di mezzo.</>)}</div>
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(230px, 100%), 1fr))",gap:"0.6rem",
        marginBottom:"0.85rem"}}>
        {[
          // ONE EXPONENT NOTATION ACROSS THE PAIR. φ(n) has no superscript
          // glyph, so the Euler card has to write its exponent with a caret,
          // which is the module's way out when an exponent has no superscript
          // to be set in. The Fermat card beside it was setting aᵖ⁻¹ in real
          // superscripts, so two cards meant to be read as one pair of
          // statements looked like two different conventions.
          {col:pal.warm,h:tr("Fermat, p prime", "Fermat, p primo"),f:"a^(p−1) ≡ 1 (mod p)",b:<>{tr(<>The powers of a cycle back to 1 after p−1 steps.</>, <>Le potenze di a tornano a 1 dopo p−1 passi.</>)}</>},
          {col:pal.viol,h:tr("Euler, any n", "Eulero, n qualsiasi"),f:"a^φ(n) ≡ 1 (mod n)",b:<>{tr(<>They still cycle back to 1, just after φ(n) steps instead. Both need gcd(a, n) = 1.</>, <>Tornano comunque a 1, solo dopo φ(n) passi invece. Entrambi richiedono MCD(a, n) = 1.</>)}</>},
        ].map(({col,h,f,b},i)=>(
          <div key={i} style={{borderRadius:12,padding:"0.75rem 0.85rem",background:pal.card,
            border:`1.5px solid ${col}`}}>
            {/* NO UPPERCASE: this kicker reads "Fermat, p prime" directly
                above a^(p−1) ≡ 1 (mod p), and the transform turned that p
                into a P, which is a different symbol. */}
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
              letterSpacing:"0.08em",color:TXT(col, dark),marginBottom:"0.25rem"}}>{h}</div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",fontWeight:800,
              color:TXT(col, dark),lineHeight:1.35,marginBottom:"0.25rem"}}>{f}</div>
            <div style={{fontSize:"1.03rem",color:pal.ink,lineHeight:1.55}}>{b}</div>
          </div>
        ))}
      </div>
      {/* Euler is what the whole round trip below rests on, and it used to
          arrive as "Fermat with the prime taken away". It is the same proof
          slide 4 spells out, two lines further on. */}
      {/* A PROOF SET AS A PROOF. This was 112 words in one block, which on a
          phone is eighteen lines with nothing marking where one move ends.
          It is four moves, and the file already has the component that
          shows four moves. Not a word of the argument has been dropped. */}
      <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75,marginBottom:"0.35rem"}}>{tr(<>
        And the second is the same proof as the first.
      </>, <>E il secondo ha la stessa dimostrazione del primo.</>)}</div>
      <ExSteps dark={dark} accent={pal.viol} steps={[
        <>{tr(<>On the clock you multiplied every one of 1…p−1 by a and <b style={{color:pal.sandT,fontWeight:800}}>got the same set back, reordered</b>.</>, <>Sull'orologio hai moltiplicato ciascuno di 1…p−1 per a e <b style={{color:pal.sandT,fontWeight:800}}>hai riottenuto lo stesso insieme, riordinato</b>.</>)}</>,
        <>{tr(<>Here a multiplies the <b style={{color:pal.violT,fontWeight:800}}>φ(n)</b> numbers below n that share no factor with n.</>, <>Qui a moltiplica i <b style={{color:pal.violT,fontWeight:800}}>φ(n)</b> numeri sotto n che non hanno fattori in comune con n.</>)}</>,
        <>{tr(<>With gcd(a, n) = 1 that multiplication is reversible mod n, so <b style={{color:pal.sandT,fontWeight:800}}>nothing collides and nothing leaves the set</b>.</>, <>Con MCD(a, n) = 1 quella moltiplicazione è reversibile mod n, quindi <b style={{color:pal.sandT,fontWeight:800}}>niente si scontra e niente esce dall'insieme</b>.</>)}</>,
        <>{tr(<>Multiply the set together before and after: same number, with φ(n) copies of a left over. Cancel the set and{" "}
          <b style={{color:pal.violT,fontWeight:800,whiteSpace:"nowrap"}}>a<sup>φ(n)</sup> ≡ 1</b> remains.</>, <>Moltiplica tra loro gli elementi dell'insieme prima e dopo: stesso numero, con φ(n) copie di a in più. Semplifica l'insieme e resta <b style={{color:pal.violT,fontWeight:800,whiteSpace:"nowrap"}}>a<sup>φ(n)</sup> ≡ 1</b>.</>)}</>,
      ]}/>
      <div style={{height:"0.75rem"}}/>
      {/* Written about d rather than about the reader. "You chose d" is a
          claim about something a reader who has touched nothing has not
          done, and the condition on d is what the round trip needs, not
          who entered it. The possessive takes the curly apostrophe the rest
          of the prose uses. */}
      <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75,marginBottom:"0.75rem"}}>{tr(<>
        Now the round trip. d is the one number picked to satisfy{" "}
        <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontWeight:700,color:pal.violT}}>e·d ≡ 1 (mod φ(n))</span>,
        so e·d is <b style={{color:pal.violT,fontWeight:800}}>one more than a whole number of
        φ(n)’s</b>. Power e then power d means whole cycles, plus one:
      </>, <>Ora il viaggio di andata e ritorno. d è l'unico numero scelto per soddisfare <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontWeight:700,color:pal.violT}}>e·d ≡ 1 (mod φ(n))</span>, quindi e·d è <b style={{color:pal.violT,fontWeight:800}}>uno in più di un numero intero di φ(n)</b>. Potenza e e poi potenza d vuol dire cicli interi, più uno:</>)}</div>
      {/* A CENTRED WRAPPING ROW MADE A STAIRCASE OF A DERIVATION. The four
          steps landed on three lines with three different left edges, and
          they wrote their exponents with carets while the Fermat card
          directly above uses real superscripts. One left-aligned column,
          the = signs under each other, superscripts throughout. */}
      <div style={{display:"grid",gap:"0.3rem",justifyContent:"start",marginBottom:"0.8rem"}}>
        {[["M", <>ᵉᵈ</>, null],
          ["=", null, <>M × (M<sup>φ(n)</sup>)<sup>k</sup></>],
          ["=", null, <>M × 1<sup>k</sup></>],
          ["=", null, <>M</>]].map(([lead,sup,rhs],i)=>(
          <div key={i} style={{display:"flex",alignItems:"baseline",gap:"0.5rem",
            fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:700,
            color:TXT(i===3?pal.viol:pal.ink, dark)}}>
            <span style={{width:"1.2rem",textAlign:"right",flexShrink:0,color:pal.ink2}}>{lead}</span>
            <span>{sup}{rhs}</span>
          </div>
        ))}
      </div>
      {/* THE LAP, DRAWN. The paragraph under this says encryption walks
          the message most of the way round a cycle and the private key is
          the number of steps that completes the lap, which is a picture of
          one circle and two arcs. Every other line on this slide is
          algebra, so this is the one place the reader can see what the
          algebra has been doing. */}
      <svg viewBox="0 0 330 160" role="img"
        aria-label={tr("A ring with the message at the top. A long arc, nearly the whole way round, is the public exponent e. The short arc left over, back to the message, is the private exponent d. Together they make a whole number of laps, and a lap leaves you where you started.", "Un anello con il messaggio in cima. Un arco lungo, quasi tutto il giro, è l'esponente pubblico e. L'arco corto che resta, che torna al messaggio, è l'esponente privato d. Insieme fanno un numero intero di giri, e un giro ti lascia dove eri partito.")}
        style={{width:"100%",maxWidth:340,display:"block",margin:"0 auto 0.7rem"}}>
        <circle cx="165" cy="86" r="56" fill="none" stroke={pal.bdr} strokeWidth="2"/>
        {/* e: from the top, clockwise, three hundred degrees of it. The
            end point is the circle at 210 degrees, which is where a
            300-degree clockwise walk from the top lands. */}
        <path d="M 165 30 A 56 56 0 1 1 116.5 58" fill="none"
          stroke={pal.viol} strokeWidth="5" strokeLinecap="round"/>
        {/* d: the sixty degrees that close the lap */}
        <path d="M 116.5 58 A 56 56 0 0 1 165 30" fill="none"
          stroke={pal.warm} strokeWidth="5" strokeLinecap="round"/>
        <circle cx="165" cy="30" r="7" fill={pal.ink}/>
        <text x="165" y="18" textAnchor="middle" fontSize="20" fontWeight="700"
          fontFamily="'DM Mono',monospace" fill={pal.ink}>M</text>
        {/* MEASURED AGAIN AT 320, which is narrower than the phone that
            note was written against: this box is 330 units wide and the
            card gives it 196 there, so 17 and 18 render at 10.1 and 10.7,
            under the project's 11.5 floor for text inside a figure. 20
            lands every label in this drawing on 11.9. */}
        <text x="262" y="110" textAnchor="middle" fontSize="20" fontWeight="800"
          fontFamily="'DM Mono',monospace" fill={TXT(pal.viol, dark)}>{tr(<>power e</>, <>potenza e</>)}</text>
        <text x="68" y="34" textAnchor="middle" fontSize="20" fontWeight="800"
          fontFamily="'DM Mono',monospace" fill={TXT(pal.warm, dark)}>{tr(<>power d</>, <>potenza d</>)}</text>
        <line x1="92" y1="40" x2="124" y2="52" stroke={pal.warm} strokeWidth="1.5"/>
      </svg>
      <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.7}}>{tr(<>
        Full cycles are invisible, like full laps on the clock. Encryption does not scramble
        the message, it walks it most of the way round a cycle, and the private key is the
        number of steps that <b style={{color:pal.violT,fontWeight:800}}>completes the lap</b>.
        </>, <>I cicli completi sono invisibili, come i giri completi sull'orologio. La cifratura non mescola il messaggio, lo porta quasi tutto il giro di un ciclo, e la chiave privata è il numero di passi che <b style={{color:pal.violT,fontWeight:800}}>completa il giro</b>.</>)}{/* "Only φ(n) tells you the lap length, and only factoring n gives
            you φ(n)" used to close this paragraph, which is word for word
            the correct option of the question below it. */}
      </div>
    </div>
    <Next dark={dark} onClick={next} label={tr("Two questions nobody has closed →", "Due domande che nessuno ha chiuso →")}/>
  </>
}

function NT_S8({next,dark}){
  const pal=P(dark)
  const[revealed,setRevealed]=useState({})
  // The remainder pick on the Euclid card is this slide's first commitment;
  // it used to be a reveal button that captured nothing.
  const[euclidPick,setEuclidPick]=useState(null)
  const euclidTally=useSlideTallies()
  const later=useTimers()
  const[goldbachN,setGoldbachN]=useState(28)
  const[goldbachStr,setGoldbachStr]=useState("28")
  const[riemannK,setRiemannK]=useState(8)
  const[ans,setAns]=useState(null)
  // The closing question, and Pi with it, waits for the route to finish.
  // Rendered alongside the route it sat on screen, talking, while the
  // reader was still two cards away from the material it asks about.
  const[routeDone,setRouteDone]=useState(false)
  const ok=ans
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",9000)},[])
  function s8GbSubmit(){const v=parseInt(goldbachStr.replace(/\D/g,''));if(!isNaN(v)&&v>=4&&v%2===0){setGoldbachN(v)}}
  // The label beside the box answers when a number is rejected, so a number
  // the test will not take reads as fussy rather than as a control that does
  // nothing and says nothing about why.
  const gbTyped=parseInt(goldbachStr||"")
  const gbBad=goldbachStr!==""&&(isNaN(gbTyped)||gbTyped<4||gbTyped%2!==0)

  function isPrime(n){if(n<2)return false;for(let i=2;i<=Math.sqrt(n);i++)if(n%i===0)return false;return true}
  function goldbachPairs(n){if(n<4||n%2!==0)return[];const p=[];for(let a=2;a<=n/2;a++)if(isPrime(a)&&isPrime(n-a))p.push([a,n-a]);return p}
  const gbPairs=goldbachPairs(goldbachN)
  function zetaPartial(s,terms){let sum=0;for(let k=1;k<=terms;k++)sum+=1/Math.pow(k,s);return sum}
  const allRevealed=["euclid","goldbach","riemann"].every(k=>revealed[k])


  // Pi watched this question in silence before. A miss now brings a real
  // hand on the first attempt, because a second blind guess teaches nothing.
  const pi = useCoachCompanion({ dark, wrongThreshold: 1 })

  return<>
    <CoachTakeover {...pi.takeoverProps}/>
    <SlideIntro dark={dark} beats={[
      {mood:"idle",eyebrow:"Coach Pi",
       text:tr("Started as pure curiosity about primes. Ended up guarding the entire internet.", "È cominciata come pura curiosità sui numeri primi. È finita a fare la guardia a tutta internet.")},
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}}>
      <div className="kaus-eyebrow" style={{display:"flex",alignItems:"center",gap:"0.55rem",marginBottom:"1.3rem"}}>
        <div style={{width:"20px",height:"3px",borderRadius:"2px",background:pal.warm,flexShrink:0}}/>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700,
          color:pal.warmT,textTransform:"uppercase",letterSpacing:"0.1em"}}>{tr(<>
          What is still open
        </>, <>Che cosa è ancora aperto</>)}</div>
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.82rem",fontWeight:800,letterSpacing:"-0.015em",
        color:pal.ink,lineHeight:1.2,marginBottom:"0.65rem"}}>{tr(<>
        One question closed in 300 BC.<br/>
        <span style={{color:pal.warmT}}>Two a child could ask that nobody has closed since.</span></>, <>Una domanda chiusa nel 300 a.C.<br/><span style={{color:pal.warmT}}>Due che potrebbe fare un bambino e che nessuno ha chiuso da allora.</span></>)}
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
        Every slide so far has ended with an answer. This one does not, twice over.
      </>, <>Finora ogni slide è finita con una risposta. Questa no, e per due volte.</>)}</div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
        lineHeight:1.8,marginBottom:"0.7rem"}}>{tr(<>
        Gauss called this the queen of mathematics. The oldest part of the subject, and still the
        part that refuses to explain itself.
      </>, <>Gauss la chiamava la regina della matematica. La parte più antica della materia, e ancora quella che si rifiuta di spiegarsi.</>)}</div>
      <div style={{display:"flex",flexDirection:"column",gap:"0.45rem",marginBottom:"1rem"}}>
        {[
          // A span that ticks with the calendar is stated as the year it
          // starts from, which stays right without anyone remembering to come
          // back to it.
          // "AND STILL BREATHTAKING" SAID NOTHING. Its two neighbours each
          // report a fact about the problem; this one reported an opinion
          // about it, which is the one thing a label on a card cannot earn.
          {tag:tr("PROVED 2,300 YEARS AGO", "DIMOSTRATO 2300 ANNI FA"), col:pal.warm, body:tr("in half a page, and never improved on", "in mezza pagina, e mai migliorato")},
          {tag:tr("OPEN SINCE 1742", "APERTO DAL 1742"), col:pal.sage, body:tr("and nobody has closed it", "e nessuno l'ha chiuso")},
          {tag:tr("WORTH A MILLION DOLLARS", "VALE UN MILIONE DI DOLLARI"), col:pal.viol, body:tr("still open", "ancora aperto")},
        ].map(({tag,col,body},i)=>(
          <motion.div key={tag} initial={{opacity:0,x:-8}} animate={{opacity:1,x:0}}
            transition={{delay:i*0.09,type:"spring",stiffness:280}}
            style={{display:"flex",alignItems:"baseline",gap:"0.6rem",flexWrap:"wrap",
              borderRadius:12,padding:"0.6rem 0.85rem",
              border:`1.5px solid ${col}`,background:dark?`${col}12`:`${col}08`}}>
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
              letterSpacing:"0.07em",color:TXT(col, dark)}}>{tag}</span>
            <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink2}}>{body}</span>
          </motion.div>
        ))}
      </div>
    </motion.div>

    {/* Three open questions, one at a time. All three are kept, which is
        what the slide is for: the point is that two of them are still
        open. What they do not need is to arrive stacked. */}
    <Path stack dark={dark} col={pal.warm} onDone={()=>setRouteDone(true)} beats={[
      {node:<>
    {/* CARD 1: Euclid */}
    <motion.div layout style={{borderRadius:16,overflow:"hidden",marginBottom:"0.75rem",
      border:`2px solid ${revealed.euclid?pal.warm+"70":pal.warm+"28"}`,
      boxShadow:revealed.euclid?(dark?`0 12px 40px ${pal.warm}30`:`0 8px 28px ${pal.warm}18`):(dark?`0 4px 16px ${pal.warm}10`:`0 2px 8px ${pal.warm}08`),
      transition:"all 0.4s"}}>
      <div className="kaus-cardx" style={{padding:"1rem 1.15rem",
        background:dark?"linear-gradient(135deg,#1a0a02 0%,#2e1508 60%,#1a0a02 100%)":"linear-gradient(135deg,#fff8f0 0%,#ffe4c4 60%,#fff8f0 100%)"}}>
        <div style={{display:"flex",alignItems:"center",gap:"0.85rem",marginBottom:"0.65rem"}}>
          <div style={{width:52,height:52,borderRadius:12,
            background:`linear-gradient(135deg,${pal.warmF},${pal.warmF}cc)`,
            display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0,
            fontFamily:"'DM Mono',monospace",fontSize:"1.7rem",fontWeight:700,color:"#fff",
            boxShadow:`0 4px 16px ${pal.warm}60`}}>∞</div>
          <div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,color:pal.ink,lineHeight:1.15}}>{tr(<>Infinitely Many Primes</>, <>Infiniti numeri primi</>)}</div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,
              color:pal.warmT,textTransform:"uppercase",letterSpacing:"0.09em",marginTop:"0.15rem"}}>{tr(<>
              Euclid · 300 BC · proof by contradiction</>, <>Euclide · 300 a.C. · dimostrazione per assurdo</>)}</div>
          </div>
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.85}}>
          {/* The badge above this line already reads EUCLID · 300 BC, and the
              chip at the top of the slide already reads PROVED 2,300 YEARS
              AGO. Saying it a third time in the opening sentence costs the
              reader a line and tells them nothing. */}{tr(<>
          Do primes ever run out? The answer fits in three sentences, and it is still in every
          mathematics course today.
        </>, <>I primi finiscono mai? La risposta sta in tre frasi, ed è ancora in ogni corso di matematica oggi.</>)}</div>
      </div>
      <div className="kaus-cardx" style={{padding:"0.85rem 1.15rem",
        background:dark?`${pal.warm}10`:`${pal.warm}07`,
        borderTop:`1.5px solid ${pal.warm}28`,
        borderBottom:revealed.euclid?`1.5px solid ${pal.warm}28`:"none"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.82,marginBottom:"0.5rem"}}>
          {tr(<><strong style={{color:pal.warmT}}>Suppose</strong> there are only finitely many primes:
          p₁, p₂, …, pₙ. Now build a new number:
        </>, <><strong style={{color:pal.warmT}}>Supponi</strong> che ci siano solo un numero finito di primi: p₁, p₂, …, pₙ. Ora costruisci un nuovo numero:</>)}</div>
        {/* N is the entire object of this proof, so it is the hero rather
            than the size of the prose either side of it, and the "+ 1" that
            does all the work carries its own colour, the same warm the
            contradiction lines below wear. */}
        {/* THE "+ 1" DROPPED ONTO A LINE OF ITS OWN at phone width, which
            is the one part of this formula the whole proof turns on. The
            lower clamp comes down and the line is held together. */}
        <div className="kaus-nowrap-wide"
          style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(0.95rem, 5.4vw, 2.2rem)",
          fontWeight:800,letterSpacing:"-0.015em",color:pal.ink,lineHeight:1.3,
          padding:"0.6rem 0.7rem",borderRadius:12,textAlign:"center",
          background:dark?`${pal.warm}16`:`${pal.warm}0c`,border:`1.5px solid ${pal.warm}45`,
          marginBottom:"0.5rem"}}>
          N = p₁ × p₂ × … × pₙ <span style={{color:pal.warmT}}>+ 1</span>
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.82}}>{tr(<>
          Divide N by p₁. What is the remainder?
        </>, <>Dividi N per p₁. Qual è il resto?</>)}</div>
      </div>
      {/* This remainder IS the proof, so the card takes a pick on it rather
          than offering a reveal button that captures nothing. The walkthrough
          below then opens as the explanation of the reader's own answer. */}
      {/* THE OPTIONS AND THE READER'S OWN PICK USED TO VANISH ON REVEAL.
          The three answers are the proof in miniature, so the walkthrough
          that follows is read against them: they stay, locked, with the
          pick marked. */}
      <div className="kaus-cardx" style={{padding:"0.85rem 1.15rem",background:dark?"#0a0806":"#fff",
        display:"flex",flexDirection:"column",gap:"0.45rem"}}>
        {[["1","1"],["0","0"],["dep",tr("it depends which primes are on the list", "dipende da quali primi sono nella lista")]].map(([k,label])=>(
          <motion.button key={k} whileHover={euclidPick?{}:{x:3}} whileTap={{scale:0.98}}
            onClick={()=>{if(euclidPick)return
              setEuclidPick(k); euclidTally.mark("euclid",k==="1",true)
              playSound(k==="1"?"correct":"wrong")
              if(k==="1")later(()=>setRevealed(r=>({...r,euclid:true})),900)}}
            style={{textAlign:"left",padding:"0.6rem 0.9rem",borderRadius:12,
              cursor:euclidPick?"default":"pointer",
              border:`2px solid ${euclidPick===k?(k==="1"?pal.sage:"#c04030"):`${pal.warm}55`}`,
              background:euclidPick===k?(k==="1"?(dark?`${pal.sage}22`:`${pal.sage}12`):(dark?"rgba(192,64,48,0.18)":"rgba(192,64,48,0.1)")):"transparent",
              opacity:euclidPick&&euclidPick!==k?0.45:1,
              color:TXT(euclidPick===k?(k==="1"?pal.sageT:"#c04030"):pal.warmT, dark),
              fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,lineHeight:1.45}}>
            {label}
          </motion.button>
        ))}
        {euclidPick&&euclidPick!=="1"&&<div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
          color:pal.ink,lineHeight:1.7,marginTop:"0.2rem"}}>{tr(<>
          No. p₁ divides the product p₁ × p₂ × … × pₙ exactly, and N is that product with 1 added,
          so the division leaves <strong style={{color:pal.warmT}}>1</strong> over. The same
          argument works for p₂, for p₃, for every prime on the list, whatever the list is. That
          remainder is the entire proof.
          </>, <>No. p₁ divide esattamente il prodotto p₁ × p₂ × … × pₙ, e N è quel prodotto più 1, quindi la divisione lascia <strong style={{color:pal.warmT}}>1</strong> di resto. Lo stesso ragionamento vale per p₂, per p₃, per ogni primo della lista, qualunque sia la lista. Quel resto è tutta la dimostrazione.</>)}{!revealed.euclid&&<motion.button whileHover={{scale:1.02}} whileTap={{scale:0.97}}
            onClick={()=>setRevealed(r=>({...r,euclid:true}))}
            style={{display:"block",width:"100%",marginTop:"0.6rem",padding:"0.6rem",borderRadius:12,
              border:"none",cursor:"pointer",background:dark?`${pal.warm}18`:`${pal.warm}10`,
              fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:700,color:pal.warmT}}>{tr(<>
            See where that leads ↓
          </>, <>Guarda dove porta ↓</>)}</motion.button>}
        </div>}
      </div>
      {revealed.euclid&&<motion.div initial={{opacity:0,y:-8}} animate={{opacity:1,y:0}}
        className="kaus-cardx" style={{padding:"0.85rem 1.15rem",background:dark?"#0a0806":"#fff"}}>
        <div style={{display:"flex",flexDirection:"column",gap:"0.4rem",marginBottom:"0.65rem"}}>
          {[
            {col:pal.warm,bold:true,t:tr("N leaves remainder 1 when divided by any pᵢ, so none of them divide N.", "N lascia resto 1 quando lo dividi per qualunque pᵢ, quindi nessuno di loro divide N.")},
            {col:pal.ink,bold:false,t:tr("But every integer > 1 has a prime factor. So N has a prime factor, and it can’t be any pᵢ.", "Ma ogni intero > 1 ha un fattore primo. Quindi N ha un fattore primo, e non può essere nessun pᵢ.")},
            {col:pal.warm,bold:true,t:tr("Contradiction. There is a prime not on the supposedly complete list.", "Contraddizione. C'è un primo che non sta nella lista che doveva essere completa.")},
            {col:pal.ink,bold:false,t:tr("Therefore no finite list can contain all primes. ∴ Infinitely many primes. QED.", "Quindi nessuna lista finita può contenere tutti i primi. ∴ I primi sono infiniti. CVD.")},
            // THE SHAPE OF THE ARGUMENT, NAMED WHERE THE READER HAS JUST
            // RUN IT. Mathematical Proofs is chapter 19 and this is
            // chapter 15, so for most readers these four lines are the
            // first proof by contradiction they have ever followed. The
            // badge above the card says the words "proof by contradiction"
            // and nothing anywhere said what the move is, which leaves the
            // one genuinely new idea on the slide unnamed: you are allowed
            // to prove something by supposing the opposite and following
            // it until it breaks.
            {col:pal.ink,bold:false,t:tr("And look at the shape of that: nothing above proved the claim directly. It supposed the opposite, followed it honestly, and arrived somewhere impossible, which leaves the opposite with nowhere to stand. That move has a name, proof by contradiction, and it gets a chapter of its own later.", "E guarda la forma di tutto questo: niente qui sopra ha dimostrato l'affermazione direttamente. Ha supposto il contrario, l'ha seguito onestamente, ed è arrivato in un posto impossibile, il che lascia il contrario senza un posto dove stare. Questa mossa ha un nome, dimostrazione per assurdo, e più avanti ha un capitolo tutto suo.")},
          ].map(({col,bold,t},i)=>(
            <div key={i} style={{padding:"0.6rem 0.85rem",borderRadius:12,
              background:bold?(dark?`${pal.warm}14`:`${pal.warm}09`):(dark?"rgba(255,255,255,0.03)":"rgba(0,0,0,0.02)"),
              borderLeft:`3px solid ${bold?pal.warm:pal.bdr}`,
              fontFamily:bold?"'DM Mono',monospace":"'Fraunces',serif",
              fontSize:"1.3rem",fontWeight:bold?700:400,color:TXT(bold?col:pal.ink, dark),lineHeight:bold?1.6:1.82}}>
              {fixExp(t)}
            </div>
          ))}
        </div>
        {/* Four concrete runs of the construction show the contradiction
            happening: each one hands back a prime that is not on the list it
            started from. The last row is the important one, because N itself
            is composite there and the escaping prime is one of its factors,
            which is exactly what the proof claims. Stated entirely in
            symbols, the contradiction has no referent on screen. */}
        <div style={{marginBottom:"0.7rem"}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
            letterSpacing:"0.08em",textTransform:"uppercase",color:pal.warmT,marginBottom:"0.45rem"}}>{tr(<>
            Watch it escape, every time
          </>, <>Guardalo scappare, ogni volta</>)}</div>
          {[
            {list:"2", n:"3", esc:"3", note:tr("N is prime itself", "N è primo a sua volta")},
            {list:"2 · 3", n:"7", esc:"7", note:tr("N is prime itself", "N è primo a sua volta")},
            {list:"2 · 3 · 5", n:"31", esc:"31", note:tr("N is prime itself", "N è primo a sua volta")},
            {list:"2 · 3 · 5 · 7 · 11 · 13", n:"30,031", esc:"59", note:tr("N = 59 × 509, and 59 is off the list", "N = 59 × 509, e 59 non è nella lista")},
          ].map(({list,n,esc,note},i)=>(
            <motion.div key={list} initial={{opacity:0,x:-8}} animate={{opacity:1,x:0}}
              transition={{delay:i*0.09,type:"spring",stiffness:280}}
              style={{display:"flex",alignItems:"center",gap:"0.5rem",flexWrap:"wrap",
                padding:"0.5rem 0.75rem",borderRadius:12,marginBottom:"0.35rem",
                border:`1.5px solid ${i===3?pal.warm:pal.bdr}`,
                background:i===3?(dark?`${pal.warm}14`:`${pal.warm}09`):(dark?"rgba(255,255,255,0.03)":"rgba(0,0,0,0.02)")}}>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",color:pal.ink2}}>
                {list} + 1 =
              </span>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:800,color:pal.ink}}>
                {n}
              </span>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",color:pal.ink2}}>→</span>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:800,color:pal.warmT}}>
                {esc}
              </span>
              <span style={{fontSize:"1.12rem",color:pal.ink2,lineHeight:1.4}}>{note}</span>
            </motion.div>
          ))}
        </div>
        <div style={{padding:"0.65rem 0.9rem",borderRadius:12,
          background:dark?`${pal.warm}0e`:`${pal.warm}07`,border:`1px solid ${pal.warm}30`,
          display:"flex",gap:"0.6rem",alignItems:"flex-start"}}>
          <span style={{color:pal.warmT,fontSize:"1.2rem",flexShrink:0}}>✦</span>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.75,fontStyle:"italic"}}>{tr(<>
            Twenty-three centuries old, and it uses nothing you did not already have
            at the start of this module. One idea, and it has never needed a second one.
          </>, <>Ventitré secoli di età, e non usa niente che tu non avessi già all'inizio di questo modulo. Un'idea sola, e non ha mai avuto bisogno di una seconda.</>)}</div>
        </div>
      </motion.div>}
    </motion.div>

      </>},
      {cue:tr("The second question, open since 1742", "La seconda domanda, aperta dal 1742"), node:<>
    {/* CARD 2: Goldbach */}
    <motion.div layout style={{borderRadius:16,overflow:"hidden",marginBottom:"0.75rem",
      border:`2px solid ${revealed.goldbach?pal.viol+"70":pal.viol+"28"}`,
      boxShadow:revealed.goldbach?(dark?`0 12px 40px ${pal.viol}28`:`0 8px 28px ${pal.viol}16`):(dark?`0 4px 16px ${pal.viol}10`:`0 2px 8px ${pal.viol}08`),
      transition:"all 0.4s"}}>
      <div className="kaus-cardx" style={{padding:"1rem 1.15rem",
        background:dark?"linear-gradient(135deg,#0e0616 0%,#1e0a2e 60%,#0e0616 100%)":"linear-gradient(135deg,#faf5ff 0%,#ead5ff 60%,#faf5ff 100%)"}}>
        <div style={{display:"flex",alignItems:"center",gap:"0.85rem",marginBottom:"0.65rem"}}>
          <div style={{width:52,height:52,borderRadius:12,
            background:`linear-gradient(135deg,${pal.violF},${pal.violF}bb)`,
            display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0,
            fontFamily:"'DM Mono',monospace",fontSize:"1.7rem",fontWeight:700,color:"#fff",
            boxShadow:`0 4px 16px ${pal.viol}60`}}>?</div>
          <div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,color:pal.ink,lineHeight:1.15}}>{tr(<>Goldbach’s Conjecture</>, <>La congettura di Goldbach</>)}</div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,
              color:pal.violT,textTransform:"uppercase",letterSpacing:"0.09em",marginTop:"0.15rem"}}>{tr(<>
              1742 · unproven · still open</>, <>1742 · non dimostrata · ancora aperta</>)}</div>
          </div>
        </div>
        {/* This card is about ONE claim, so the claim is the hero, verbatim,
            with the letter above it and the failure under it. Carried as an
            italic fragment inside a paragraph that also holds the date, the
            reply and three centuries of failure, it is four beats at one size
            with the mathematics the smallest-feeling part of it. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink2,lineHeight:1.7}}>{tr(<>
          In 1742, Goldbach wrote to Euler:
        </>, <>Nel 1742, Goldbach scrisse a Eulero:</>)}</div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.35rem, 5.2vw, 1.85rem)",
          fontWeight:800,letterSpacing:"-0.015em",color:pal.ink,lineHeight:1.35,
          margin:"0.4rem 0 0.45rem"}}>{tr(<>
          Every <span style={{color:pal.violT}}>even integer</span> greater than 2 is the{" "}
          <span style={{color:pal.violT}}>sum of two primes</span>.
        </>, <>Ogni <span style={{color:pal.violT}}>intero pari</span> maggiore di 2 è la <span style={{color:pal.violT}}>somma di due primi</span>.</>)}</div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.8}}>{tr(<>
          Euler replied he believed it but couldn’t prove it.
          Neither could anyone else, in the best part of three centuries since.
        </>, <>Eulero rispose che ci credeva ma non sapeva dimostrarlo. Né ci è riuscito nessun altro, in quasi tre secoli da allora.</>)}</div>
      </div>
      <div className="kaus-cardx" style={{padding:"0.85rem 1.15rem",
        background:dark?`${pal.viol}10`:`${pal.viol}07`,
        borderTop:`1.5px solid ${pal.viol}28`,
        borderBottom:revealed.goldbach?`1.5px solid ${pal.viol}28`:"none"}}>
        {/* This does not say every even number splits into two primes,
            which would state the conjecture as settled fact two paragraphs
            above the card explaining that nobody has proved it. What is
            actually true is the more unsettling sentence anyway. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.78,marginBottom:"0.6rem"}}>{tr(<>
          Try any even number. Nobody in nearly three centuries has found one that
          refuses to split into two primes.
        </>, <>Prova un numero pari qualsiasi. In quasi tre secoli nessuno ne ha trovato uno che si rifiuti di dividersi in due primi.</>)}</div>
        <div style={{display:"flex",alignItems:"center",gap:"0.5rem",marginBottom:"0.6rem",flexWrap:"wrap"}}>
          <input value={goldbachStr} aria-label={tr("An even number to split into two primes", "Un numero pari da dividere in due primi")}
            onChange={e=>{const raw=e.target.value.replace(/\D/g,'').slice(0,4);setGoldbachStr(raw)}}
            onKeyDown={e=>{if(e.key==="Enter")s8GbSubmit()}}
            inputMode="numeric" maxLength={4}
            style={{width:80,padding:"0.45rem 0.6rem",borderRadius:9,
              border:`2px solid ${pal.viol}55`,background:dark?"#120a1e":"#fff",
              color:pal.ink,fontFamily:"'DM Mono',monospace",fontSize:"1.4rem",
              fontWeight:700,outline:"none",textAlign:"center"}}
          />
          {/* The submit control says what pressing it does, in the module's
              own lowercase verb style ("test it", "multiply"), rather than
              being a bare arrow that names no action at all. */}
          <motion.button whileHover={{scale:1.08,y:-1}} whileTap={{scale:0.93}}
            onClick={()=>s8GbSubmit()}
            style={{minHeight:44,padding:"0.45rem 1rem",borderRadius:9,border:"none",cursor:"pointer",
              background:pal.violF,color:"#fff",
              fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,
              boxShadow:`0 2px 8px ${pal.viol}50`}}>{tr(<>split it →</>, <>dividilo →</>)}</motion.button>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
            color:TXT(gbBad?pal.warmT:pal.ink2, dark),fontWeight:gbBad?700:400}}>
            {gbBad
              ?(gbTyped%2!==0?tr("odd numbers are not in the claim", "i numeri dispari non fanno parte dell'affermazione"):tr("start at 4", "parti da 4"))
              :tr("even, 4 to 9998", "pari, da 4 a 9998")}
          </div>
        </div>
        <div style={{display:"flex",flexWrap:"wrap",gap:"0.3rem",marginBottom:"0.5rem"}}>
          {/* These pairs are the live answer the reader's own number
              produced, the one thing they are meant to watch appear, so they
              are not set below the surrounding body text. */}
          {gbPairs.map(([a,b],i)=>(
            <div key={i} style={{padding:"0.3rem 0.65rem",borderRadius:6,
              background:dark?`${pal.viol}18`:`${pal.viol}0c`,
              border:`1.5px solid ${pal.viol}40`,
              fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:800,color:pal.violT}}>
              {a} + {b}
            </div>
          ))}
        </div>
        {gbPairs.length>0&&<div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.65}}>
          {tr(<>{goldbachN} = {gbPairs.length} way{gbPairs.length!==1?"s":""} to write as sum of two primes.</>, <>{goldbachN} = {gbPairs.length} {gbPairs.length!==1?"modi":"modo"} di scriverlo come somma di due primi.</>)}
        </div>}
      </div>
      {!revealed.goldbach&&<motion.button whileHover={{scale:1.02}} whileTap={{scale:0.97}}
        onClick={()=>setRevealed(r=>({...r,goldbach:true}))}
        style={{width:"100%",padding:"0.9rem",border:"none",cursor:"pointer",
          background:dark?`${pal.viol}18`:`${pal.viol}10`,
          display:"flex",alignItems:"center",justifyContent:"center",gap:"0.6rem",transition:"background 0.2s"}}>
        {tr(<><span style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:700,color:pal.violT}}>
          Why hasn’t anyone proved this? → reveal
        </span>
        <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",color:pal.violT}}>↓</span></>, <><span style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:700,color:pal.violT}}>Perché nessuno l'ha dimostrata? → mostra</span><span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",color:pal.violT}}>↓</span></>)}
      </motion.button>}
      {revealed.goldbach&&<motion.div initial={{opacity:0,y:-8}} animate={{opacity:1,y:0}}
        className="kaus-cardx" style={{padding:"0.85rem 1.15rem",background:dark?"#0a0806":"#fff"}}>
        <div style={{display:"flex",flexDirection:"column",gap:"0.4rem",marginBottom:"0.65rem"}}>
          {[
            {col:pal.viol,bold:true,t:tr("Verified up to 4×10¹⁸. Every even number checked. Not one exception found.", "Verificata fino a 4×10¹⁸. Controllato ogni numero pari. Nemmeno un'eccezione trovata.")},
            {col:pal.ink,bold:false,t:tr("Yet computational evidence is not a proof. A conjecture true for 10¹⁸ cases could still fail at 10¹⁹⁰.", "Eppure l'evidenza dei calcoli non è una dimostrazione. Una congettura vera per 10¹⁸ casi potrebbe comunque fallire a 10¹⁹⁰.")},
            {col:pal.viol,bold:true,t:tr("The difficulty: primes become rarer as numbers grow, but sums of two primes still always hit every even number. No one knows why.", "La difficoltà: i primi si fanno più rari man mano che i numeri crescono, ma le somme di due primi continuano comunque a colpire ogni numero pari. Nessuno sa perché.")},
            {col:pal.ink,bold:false,t:tr("It remains one of the oldest unsolved problems in all of mathematics. No prize offered, just eternal glory.", "Resta uno dei problemi irrisolti più antichi di tutta la matematica. Nessun premio in palio, solo gloria eterna.")},
          ].map(({col,bold,t},i)=>(
            <div key={i} style={{padding:"0.6rem 0.85rem",borderRadius:12,
              background:bold?(dark?`${pal.viol}14`:`${pal.viol}09`):(dark?"rgba(255,255,255,0.03)":"rgba(0,0,0,0.02)"),
              borderLeft:`3px solid ${bold?pal.viol:pal.bdr}`,
              fontFamily:bold?"'DM Mono',monospace":"'Fraunces',serif",
              fontSize:"1.3rem",fontWeight:bold?700:400,color:TXT(bold?col:pal.ink, dark),lineHeight:bold?1.6:1.82}}>
              {fixExp(t)}
            </div>
          ))}
        </div>
        <div style={{padding:"0.65rem 0.9rem",borderRadius:12,
          background:dark?`${pal.viol}0e`:`${pal.viol}07`,border:`1px solid ${pal.viol}30`,
          display:"flex",gap:"0.6rem",alignItems:"flex-start"}}>
          <span style={{color:pal.violT,fontSize:"1.2rem",flexShrink:0}}>✦</span>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.75,fontStyle:"italic"}}>{tr(<>
            Simple enough to explain to a child.
            Hard enough to defeat every mathematician who has tried since 1742.
          </>, <>Abbastanza semplice da spiegarla a un bambino. Abbastanza difficile da sconfiggere ogni matematico che ci ha provato dal 1742.</>)}</div>
        </div>
      </motion.div>}
    </motion.div>

      </>},
      {cue:tr("The third question, with a million dollars on it", "La terza domanda, con un milione di dollari in palio"), node:<>
    {/* CARD 3: Riemann */}
    <motion.div layout style={{borderRadius:16,overflow:"hidden",marginBottom:"0.85rem",
      border:`2px solid ${revealed.riemann?pal.sage+"70":pal.sage+"28"}`,
      boxShadow:revealed.riemann?(dark?`0 12px 40px ${pal.sage}28`:`0 8px 28px ${pal.sage}16`):(dark?`0 4px 16px ${pal.sage}10`:`0 2px 8px ${pal.sage}08`),
      transition:"all 0.4s"}}>
      <div className="kaus-cardx" style={{padding:"1rem 1.15rem",
        background:dark?"linear-gradient(135deg,#040e0a 0%,#0a2218 60%,#040e0a 100%)":"linear-gradient(135deg,#f2faf6 0%,#c8ead8 60%,#f2faf6 100%)"}}>
        <div style={{display:"flex",alignItems:"center",gap:"0.85rem",marginBottom:"0.65rem"}}>
          <div style={{width:52,height:52,borderRadius:12,
            background:`linear-gradient(135deg,${pal.sageF},${pal.sageF}bb)`,
            display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0,
            fontFamily:"'DM Mono',monospace",fontSize:"1.7rem",fontWeight:700,color:"#fff",
            boxShadow:`0 4px 16px ${pal.sage}60`}}>ζ</div>
          <div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,color:pal.ink,lineHeight:1.15}}>{tr(<>The Riemann Hypothesis</>, <>L'ipotesi di Riemann</>)}</div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,
              color:pal.sageT,textTransform:"uppercase",letterSpacing:"0.09em",marginTop:"0.15rem"}}>{tr(<>
              1859 · $1,000,000 prize · unproven</>, <>1859 · premio da 1.000.000 $ · non dimostrata</>)}</div>
          </div>
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.85}}>
          {/* The badge above says 1859 · $1,000,000 PRIZE · UNPROVEN, and the
              chip at the top of the slide says WORTH A MILLION DOLLARS. The
              sentence that used to open here repeated both and delayed the
              only thing it had to offer, which is why anyone cares. */}{tr(<>
          To see why anyone cares, start somewhere much simpler:{" "}
          <strong style={{color:pal.sageT}}>how are the primes scattered among the integers?</strong></>, <>Per capire perché a qualcuno importi, parti da qualcosa di molto più semplice: <strong style={{color:pal.sageT}}>come sono sparsi i primi tra gli interi?</strong></>)}
        </div>
      </div>
      <div className="kaus-cardx" style={{padding:"0.9rem 1.15rem",
        background:dark?`${pal.sage}10`:`${pal.sage}07`,
        borderTop:`1.5px solid ${pal.sage}28`,
        borderBottom:revealed.riemann?`1.5px solid ${pal.sage}28`:"none",
        display:"flex",flexDirection:"column",gap:"0.55rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.82}}>{tr(<>
          Riemann studied a function called <strong style={{color:pal.sageT}}>ζ(s)</strong>, the Greek letter zeta, pronounced “dzeta”.
          For any number s, it sums an infinite series of fractions:
        </>, <>Riemann studiò una funzione chiamata <strong style={{color:pal.sageT}}>ζ(s)</strong>, la lettera greca zeta. Per ogni numero s, somma una serie infinita di frazioni:</>)}</div>
        <div style={{borderRadius:12,overflow:"hidden",border:`1.5px solid ${pal.sage}40`}}>
          <div style={{padding:"0.5rem 0.85rem",
            background:dark?`${pal.sage}14`:`${pal.sage}09`,borderBottom:`1px solid ${pal.sage}25`,
            fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,color:pal.sageT}}>{tr(<>
            The zeta function: what it is
          </>, <>La funzione zeta: che cos'è</>)}</div>
          <div style={{padding:"0.65rem 0.85rem",background:dark?"rgba(0,0,0,0.12)":"#fff"}}>
            {/* The definition of ζ is the object this whole card is built on,
                so it is not set under the body floor and smaller than the
                sentence explaining it. */}
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.3rem, 5vw, 1.75rem)",
              fontWeight:800,letterSpacing:"-0.01em",color:pal.ink,lineHeight:1.35,marginBottom:"0.45rem"}}>
              <span style={{color:pal.sageT}}>ζ(s)</span> = 1/1ˢ + 1/2ˢ + 1/3ˢ + 1/4ˢ + …
            </div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.75}}>{tr(<>
              Each term is 1 divided by an integer raised to the power s.
              For s = 2: the terms are 1, 1/4, 1/9, 1/16, …
              This sum converges: it approaches a fixed value.{" "}
              <strong style={{color:pal.warmT}}>Euler proved ζ(2) = π²/6 ≈ 1.6449 exactly</strong>.
            </>, <>Ogni termine è 1 diviso un intero elevato alla s. Per s = 2: i termini sono 1, 1/4, 1/9, 1/16, … Questa somma converge: si avvicina a un valore fisso. <strong style={{color:pal.warmT}}>Eulero dimostrò che ζ(2) = π²/6 ≈ 1,6449 esattamente</strong>.</>)}</div>
          </div>
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.78}}>{tr(<>
          Watch it converge. Each bar is one term, and they shrink fast.
          More terms → closer to the true value:
        </>, <>Guardala convergere. Ogni barra è un termine, e si restringono in fretta. Più termini → più vicino al valore vero:</>)}</div>
        <div style={{display:"flex",gap:"0.4rem",alignItems:"center",flexWrap:"wrap"}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink2}}>{tr(<>Terms:</>, <>Termini:</>)}</div>
          {[4,8,16,32].map(k=>(
            <motion.button key={k} whileHover={{scale:1.07,y:-1}} whileTap={{scale:0.93}} onClick={()=>setRiemannK(k)}
              style={{padding:"0.3rem 0.7rem",borderRadius:6,cursor:"pointer",
                fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:riemannK===k?700:400,
                background:riemannK===k?pal.sageF:(dark?"rgba(255,255,255,0.07)":"rgba(0,0,0,0.05)"),
                color:TXT(riemannK===k?"#fff":pal.ink, dark),
                border:`1.5px solid ${riemannK===k?pal.sage:pal.bdr}`}}>{k}</motion.button>
          ))}
        </div>
        <div style={{display:"flex",alignItems:"flex-end",gap:"2px",height:52}}>
          {Array.from({length:riemannK},(_,i)=>{
            // No 3px floor and no rounding: at 48/(i+1)² the fourth bar is
            // already 3, so a floor of 3 made every bar from the fourth on
            // identical and the Terms buttons appeared to do nothing.
            const h=Math.max(0.6,(1/Math.pow(i+1,2))*48)
            return<div key={i} style={{flex:1,minWidth:3,height:h,borderRadius:"2px 2px 0 0",
              background:pal.sage,opacity:0.35+0.65*(1-i/riemannK)}}/>
          })}
        </div>
        <div style={{display:"flex",flexDirection:"column",gap:"0.2rem"}}>
          {/* This is the live value the Terms buttons exist to move, so it
              reads as a value and pops on each change, the house move for a
              live number. As the smallest line in the block, the convergence
              the reader is told to watch happens almost invisibly. */}
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.4rem",fontWeight:800,color:pal.sageT}}>
            ζ(2) ≈ <motion.span key={riemannK} initial={{scale:1.18}} animate={{scale:1}}
              transition={{type:"spring",stiffness:420,damping:18}}
              style={{display:"inline-block"}}>{zetaPartial(2,riemannK).toFixed(5)}</motion.span>{" "}
            {tr(<>after {riemannK} {riemannK===1?"term":"terms"}</>, <>dopo {riemannK} {riemannK===1?"termine":"termini"}</>)}
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink2}}>{tr(<>
            True value: π²/6 = 1.64493…{"  "}|{"  "}
            Error: </>, <>Valore vero: π²/6 = 1,64493… | Errore: </>)}{Math.abs(Math.PI*Math.PI/6 - zetaPartial(2,riemannK)).toFixed(5)}
          </div>
        </div>
        <div style={{padding:"0.55rem 0.85rem",borderRadius:9,
          background:dark?`${pal.sage}12`:`${pal.sage}08`,borderLeft:`3px solid ${pal.sage}`,
          fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.78}}>{tr(<>
          Riemann extended ζ(s) to work with <em>complex numbers</em> s = a + bi.
          He discovered that ζ hits zero at certain complex values of s.
          He conjectured something specific about <em>where</em> those zeros are.
        </>, <>Riemann estese ζ(s) in modo che funzionasse con i <em>numeri complessi</em> s = a + bi. Scoprì che ζ vale zero in certi valori complessi di s. E congetturò qualcosa di preciso su <em>dove</em> stanno quegli zeri.</>)}</div>
      </div>
      {!revealed.riemann&&<motion.button whileHover={{scale:1.02}} whileTap={{scale:0.97}}
        onClick={()=>setRevealed(r=>({...r,riemann:true}))}
        style={{width:"100%",padding:"0.9rem",border:"none",cursor:"pointer",
          background:dark?`${pal.sage}18`:`${pal.sage}10`,
          display:"flex",alignItems:"center",justifyContent:"center",gap:"0.6rem",transition:"background 0.2s"}}>
        {tr(<><span style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:700,color:pal.sageT}}>
          What exactly did Riemann conjecture? → reveal
        </span>
        <span style={{fontSize:"1.3rem",color:pal.sageT}}>↓</span></>, <><span style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:700,color:pal.sageT}}>Che cosa congetturò esattamente Riemann? → mostra</span><span style={{fontSize:"1.3rem",color:pal.sageT}}>↓</span></>)}
      </motion.button>}
      {revealed.riemann&&<motion.div initial={{opacity:0,y:-8}} animate={{opacity:1,y:0}}
        className="kaus-cardx" style={{padding:"0.85rem 1.15rem",background:dark?"#0a0806":"#fff",
          display:"flex",flexDirection:"column",gap:"0.45rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.82}}>{tr(<>
          A complex number has two parts: a <strong style={{color:pal.warmT}}>real part</strong> and an <strong style={{color:pal.violT}}>imaginary part</strong>.
          For example, s = <strong style={{color:pal.warmT}}>1/2</strong> + <strong style={{color:pal.violT}}>14i</strong>{" "}
          has real part 1/2 and imaginary part 14.
          Riemann’s zeros are complex values of s where ζ(s) = 0.
        </>, <>Un numero complesso ha due parti: una <strong style={{color:pal.warmT}}>parte reale</strong> e una <strong style={{color:pal.violT}}>parte immaginaria</strong>. Per esempio, s = <strong style={{color:pal.warmT}}>1/2</strong> + <strong style={{color:pal.violT}}>14i</strong> ha parte reale 1/2 e parte immaginaria 14. Gli zeri di Riemann sono valori complessi di s in cui ζ(s) = 0.</>)}</div>
        <div style={{borderRadius:12,overflow:"hidden",border:`2px solid ${pal.sage}50`}}>
          <div style={{padding:"0.5rem 0.9rem",
            background:dark?`${pal.sage}18`:`${pal.sage}0c`,borderBottom:`1px solid ${pal.sage}28`,
            fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,color:pal.sageT}}>{tr(<>
            The conjecture
          </>, <>La congettura</>)}</div>
          <div style={{padding:"0.7rem 0.9rem",background:dark?"rgba(0,0,0,0.12)":"#fff"}}>
            {/* This sentence is the Riemann Hypothesis, the thing the entire
                card has been building to and the reason the reveal button
                exists, so it is at hero size, with the 1/2 that IS the
                conjecture in the sage the critical line and the readouts
                already wear. */}
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.35rem, 5.2vw, 1.85rem)",
              fontWeight:800,letterSpacing:"-0.015em",color:pal.ink,lineHeight:1.35,marginBottom:"0.5rem"}}>{tr(<>
              All non-trivial zeros of ζ(s) have real part ={" "}
              <span style={{color:pal.sageT}}>1/2</span></>, <>Tutti gli zeri non banali di ζ(s) hanno parte reale = <span style={{color:pal.sageT}}>1/2</span></>)}
            </div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.78}}>{tr(<>
              Every non-trivial zero lies on the vertical line where the real part is exactly 1/2. The trivial ones, at −2, −4, −6 and so on, are known and are not what the conjecture is about.
              This line is called the <strong style={{color:pal.sageT}}>critical line</strong>.
              If all zeros are on it, prime distribution is as regular as it can possibly be.
            </>, <>Ogni zero non banale sta sulla retta verticale in cui la parte reale è esattamente 1/2. Quelli banali, in −2, −4, −6 e così via, sono noti e non sono l'oggetto della congettura. Questa retta si chiama <strong style={{color:pal.sageT}}>retta critica</strong>. Se tutti gli zeri stanno su di essa, la distribuzione dei primi è regolare quanto più è possibile.</>)}</div>
          </div>
        </div>
        {/* Not every prime-counting formula in use assumes RH: the
            algorithms that count primes do not, and it is the theorems built
            on top that do. The Clay rules do not pay the million for a
            counterexample, so the prize line below does not promise one.
            Both lines say something stronger by saying something true. */}
        {[
          {col:pal.sage,bold:true,t:tr("13 trillion zeros have been computed. Every one on the critical line. Not one exception.", "Sono stati calcolati 13 mila miliardi di zeri. Tutti sulla retta critica. Nemmeno un'eccezione.")},
          {col:pal.ink,bold:false,t:tr("Still the same gap Goldbach has: checking is not proving.", "Sempre lo stesso vuoto di Goldbach: controllare non è dimostrare.")},
          {col:pal.sage,bold:true,t:tr("Thousands of published theorems open with the words \u201cassume the Riemann Hypothesis\u201d. The field builds on it and it has never been proved.", "Migliaia di teoremi pubblicati si aprono con le parole \"assumiamo l'ipotesi di Riemann\". Il campo ci costruisce sopra e non è mai stata dimostrata.")},
        ].map(({col,bold,t},i)=>(
          <div key={i} style={{padding:"0.6rem 0.85rem",borderRadius:12,
            background:bold?(dark?`${pal.sage}14`:`${pal.sage}09`):(dark?"rgba(255,255,255,0.03)":"rgba(0,0,0,0.02)"),
            borderLeft:`3px solid ${bold?pal.sage:pal.bdr}`,
            fontFamily:bold?"'DM Mono',monospace":"'Fraunces',serif",
            fontSize:"1.3rem",fontWeight:bold?700:400,color:TXT(bold?col:pal.ink, dark),lineHeight:bold?1.6:1.82}}>
            {fixExp(t)}
          </div>
        ))}
        <div style={{padding:"0.65rem 0.9rem",borderRadius:12,
          background:dark?`${pal.sage}0e`:`${pal.sage}07`,border:`1px solid ${pal.sage}30`,
          display:"flex",gap:"0.6rem",alignItems:"flex-start"}}>
          <span style={{color:pal.sageT,fontSize:"1.2rem",flexShrink:0}}>✦</span>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.75,fontStyle:"italic"}}>{tr(<>
            Prove it: a million dollars and immortality.
            Disprove it with a single exception, and a library of theorems that
            assumed it falls down with it.
          </>, <>Dimostrala: un milione di dollari e l'immortalità. Smentiscila con una sola eccezione, e una biblioteca di teoremi che la davano per buona crolla insieme a lei.</>)}</div>
        </div>
      </motion.div>}
    </motion.div>

    {allRevealed&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}
      style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.9rem",
        background:dark?"rgba(255,255,255,0.03)":"rgba(0,0,0,0.025)",
        border:`1px solid ${pal.bdr}`,
        fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
        color:pal.ink,lineHeight:1.82,textAlign:"center"}}>{tr(<>
      2,300 years of pure curiosity.<br/>
      <strong style={{color:pal.warmT}}>Now it encrypts every message on the internet.</strong><br/>
      <span style={{color:pal.ink2,fontSize:"1.2rem"}}>And some of its deepest questions remain completely open.</span></>, <>2300 anni di pura curiosità.<br/><strong style={{color:pal.warmT}}>Ora cifra ogni messaggio su internet.</strong><br/><span style={{color:pal.ink2,fontSize:"1.2rem"}}>E alcune delle sue domande più profonde restano del tutto aperte.</span></>)}
    </motion.div>}

      </>},
    ]}/>
    {/* The +1 is the entire trick, so the hint points straight at it rather
        than asking two rhetorical questions without naming the move, and the
        prompt is a full stem rather than a dangling verb. */}
    {/* Flavour `last`: this is the final question in the module, and it lands
        on its oldest idea, which is the right note to end on. */}
    {/* The tip frames the decision instead of narrowing the field. Opening
        with "two of these answers measure something" counts the options and
        disposes of two of them. */}
    {routeDone&&<MCQ dark={dark} topic={tr("Euclid’s move", "La mossa di Euclide")} flavour="last"
      coachTip={tr("N was not built to be prime. It was built so that dividing it by any prime on the list leaves 1 over, and that remainder is where the argument is won.", "N non è stato costruito per essere primo. È stato costruito in modo che dividerlo per qualunque primo della lista lasci 1 di resto, ed è in quel resto che l'argomento si vince.")}
      q={<>
        {/* Euclid's number is the question, so it does not arrive in three
            pieces: at a flat 2rem it needs 455px against 211 of card. */}
        <div className="kaus-nowrap-wide"
          style={{fontFamily:"'DM Mono',monospace",fontSize:"clamp(0.88rem,3.4vw,2rem)",
          fontWeight:800,color:pal.warmT,lineHeight:1.35,marginBottom:"0.5rem",
          textAlign:"center"}}>
          N = p₁ × p₂ × … × pₙ + 1
        </div>
        <div style={{fontSize:"1.3rem",fontWeight:700,color:pal.ink,lineHeight:1.5,textAlign:"center"}}>{tr(<>
          How does this one number prove there are{" "}
          <b style={{color:pal.warmT}}>infinitely many</b> primes?
        </>, <>Come fa questo solo numero a dimostrare che i primi sono <b style={{color:pal.warmT}}>infiniti</b>?</>)}</div>
      </>}
      options={[
        tr("Assuming finitely many primes, then building N = product + 1", "Supponendo che i primi siano finiti, e poi costruendo N = prodotto + 1"),
        tr("Showing the n-th prime is always smaller than 2ⁿ, so the sequence is infinite", "Mostrando che l'n-esimo primo è sempre minore di 2ⁿ, quindi la successione è infinita"),
        tr("Proving the gaps between primes grow without bound, so there must be infinitely many", "Dimostrando che gli intervalli tra i primi crescono senza limite, quindi devono essere infiniti"),
      ]}
      wrongNotes={[
        null,
        tr("That bounds how fast primes arrive, which already takes for granted that they keep arriving. It assumes what it is meant to prove.", "Quello limita la velocità con cui arrivano i primi, il che dà già per scontato che continuino ad arrivare. Assume ciò che dovrebbe dimostrare."),
        tr("Gaps between primes do grow without bound, and that would be true of a finite list as well. It says nothing about whether the list ends.", "Gli intervalli tra i primi crescono davvero senza limite, e questo sarebbe vero anche per una lista finita. Non dice niente sul fatto che la lista finisca."),
      ]}
      correct={0}
      explanation={<>
        {/* The card at the top of this slide already walked the three steps.
            Repeating them here, two thousand pixels later, spends the
            reader's attention on something they have read. What the
            explanation owes them instead is the one thing the walkthrough
            cannot say: what the construction was FOR. */}
        <ExNote dark={dark} accent={pal.warm} label={tr("What the +1 was for", "A che cosa serviva il +1")}>{tr(<>
          Not to make N prime. It was there to guarantee N leaves{" "}
          <strong>remainder 1</strong> against every prime on the list, which is what puts N’s
          own prime factor outside the list and breaks it.
        </>, <>Non a rendere N primo. Era lì per garantire che N lasci <strong>resto 1</strong> con ogni primo della lista, che è quello che mette il fattore primo di N fuori dalla lista e la rompe.</>)}</ExNote>
        <ExNote dark={dark} accent={pal.warm} label={tr("What the proof never claims", "Che cosa la dimostrazione non sostiene mai")}>{tr(<>
          That N itself is prime. 2×3×5×7×11×13 + 1 = <strong>30031</strong> = 59 × 509, which is
          not prime at all, and the argument does not flinch. It never wanted N to be prime. It only
          wanted N to have <i>some</i> prime factor, and every integer above 1 does.
        </>, <>Che N stesso sia primo. 2×3×5×7×11×13 + 1 = <strong>30031</strong> = 59 × 509, che non è affatto primo, e l'argomento non fa una piega. Non ha mai voluto che N fosse primo. Voleva solo che N avesse <i>qualche</i> fattore primo, e ogni intero sopra 1 ce l'ha.</>)}</ExNote>
      </>}
      takeaway={<>{tr(<>To prove a list cannot be complete, build something the list provably fails to explain. You never have to produce the missing item itself, only show that one is forced to exist.</>, <>Per dimostrare che una lista non può essere completa, costruisci qualcosa che la lista dimostrabilmente non riesce a spiegare. Non devi mai produrre l'elemento mancante, solo mostrare che deve per forza esisterne uno.</>)}</>}
      hint={tr("Divide N by any prime on the supposedly complete list and look at the remainder. Then remember what the first slide of this module said every integer above 1 has to have. The list is in trouble.", "Dividi N per un primo qualsiasi della lista che doveva essere completa e guarda il resto. Poi ricorda che cosa diceva la prima slide di questo modulo che ogni intero sopra 1 deve avere. La lista è nei guai.")}
      onAnswer={v=>{if(v){pi.clearWrong();setAns(true)}else{pi.bumpWrong(tr("The other two options are real facts about primes, and neither of them is what this N was built for. Ask what the +1 is doing there, given that the product by itself divides by every prime on the list.", "Le altre due opzioni sono fatti veri sui primi, e nessuna delle due è ciò per cui è stato costruito questo N. Chiediti che cosa ci fa lì il +1, visto che il prodotto da solo è divisibile per ogni primo della lista."))}}}
    />}

    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      {/* The dates are the point, so they are arranged to make it: one row
          per question, the year it was asked beside whether it has been
          settled. The distance between asking a question and answering it is
          the honest shape of this subject, and the last thing worth carrying
          out of the module. */}
      <div className="kaus-cardx" style={{padding:"1rem 1.1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.11)",
        border:`1.5px solid ${pal.sage}`}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:800,
          color:pal.ink,lineHeight:1.4,marginBottom:"0.6rem"}}>{tr(<>
          Questions a child can ask, that nobody can answer.
        </>, <>Domande che un bambino può fare, e a cui nessuno sa rispondere.</>)}</div>
        <div style={{display:"flex",flexDirection:"column",gap:"0.45rem",marginBottom:"0.75rem"}}>
          {[
            {y:tr("300 BC", "300 a.C."),t:tr("Infinitely many primes", "Infiniti numeri primi"),s:tr("settled", "chiusa"),col:pal.sage},
            {y:"1742",t:tr("Goldbach’s conjecture", "La congettura di Goldbach"),s:tr("still open", "ancora aperta"),col:pal.warm},
            {y:"1859",t:tr("The Riemann Hypothesis", "L'ipotesi di Riemann"),s:tr("still open", "ancora aperta"),col:pal.warm},
          ].map(({y,t,s,col},i)=>(
            <div key={i} style={{display:"flex",gap:"0.75rem",alignItems:"baseline",flexWrap:"wrap",
              padding:"0.5rem 0.75rem",borderRadius:12,background:pal.card,
              border:`1.5px solid ${col}55`}}>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:800,
                color:pal.ink2,minWidth:"4.5rem",flexShrink:0}}>{y}</span>
              <span style={{fontSize:"1.2rem",color:pal.ink,fontWeight:600,flex:1}}>{t}</span>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
                letterSpacing:"0.05em",textTransform:"uppercase",color:TXT(col, dark)}}>{s}</span>
            </div>
          ))}
        </div>
        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75}}>{tr(<>
          Everything you built here came out of that first line, and it was all{" "}
          <b style={{color:pal.sageT,fontWeight:800}}>one idea repeated</b>: stop
          looking at numbers and look at their remainders and their factors instead.
          The divisibility tests, Euclid, Fermat, Bézout and the encryption on your
          bank’s website are that single change of viewpoint, pushed harder each time.
        </>, <>Tutto quello che hai costruito qui è uscito da quella prima riga, ed era tutto <b style={{color:pal.sageT,fontWeight:800}}>un'idea sola ripetuta</b>: smetti di guardare i numeri e guarda invece i loro resti e i loro fattori. I criteri di divisibilità, Euclide, Fermat, Bézout e la cifratura sul sito della tua banca sono quell'unico cambio di punto di vista, spinto più a fondo ogni volta.</>)}</div>
      </div>
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label={tr("infinitely many primes, by contradiction · Goldbach and Riemann still open · think in remainders and factors", "infiniti primi, per assurdo · Goldbach e Riemann ancora aperti · pensa in resti e fattori")}/>
      <Next dark={dark} onClick={next} label={tr("Finish the chapter →", "Finisci il capitolo →")}/>
    </motion.div>}
  </>
}

export default function NumberTheoryModule({sent,mode,darkMode,onComplete,onGoToPractice,startSlide,onSlideChange}){
  // Re-entering the chapter starts the slide tallies from nothing.
  useEffect(()=>{ resetTally() },[])
  const pal=P(darkMode)
  // `sent` is set when the reader was aimed at a specific slide from outside
  // the chapter (the beliefs panel's "Take it apart", which knows exactly
  // which slide dismantles the belief). Such a visit skips this component's
  // own landing page, because being sent somewhere and then asked where you
  // want to go is not a deep link.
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
  // render below keeps each of those mounted forever afterwards (just hidden
  // with CSS `display` when it is not the current one), so a slide's internal
  // state, answered questions, revealed hints, dial positions, simply sits
  // there untouched until the reader comes back. Giving the visible slide's
  // whole subtree a `key={slide}` inside AnimatePresence unmounts it
  // completely on leaving and builds a brand new one, with fresh useState
  // everywhere, on returning, which resets every answered question and every
  // playground interaction. A slide never reached is still not mounted at
  // all, so nothing narrates or plays a sound ahead of the reader.
  const[visited,setVisited]=useState(()=>new Set([startSlide||0]))
  // Tracking the current slide here extends `visited` for every route in,
  // including ones added later, instead of patching each navigation callback.
  // Extending it only in goNext leaves any other way of arriving at a slide,
  // Previous or resuming a saved session at an index nobody walked to in THIS
  // session, pointing at an index the render guard below counts as unvisited,
  // and the page comes back empty with only the header on it.
  useEffect(()=>{ setVisited(v=>v.has(slide)?v:new Set(v).add(slide)) },[slide])
  const SLIDES=[NT_S1,NT_S2,NT_S2B,NT_S3,NT_S4,NT_S4B,NT_S5,NT_S6,NT_S6B,NT_S7,NT_S7B,NT_S8]
  // A SAVED RESUME POSITION CAN OUTLIVE THE CHAPTER IT POINTS INTO. The
  // index and the chapter's length are both written to localStorage when the
  // reader leaves, and neither is revalidated when they come back; every
  // slide added or removed since then makes the stored pair a little more
  // wrong. Left alone, an index past the end matches no slide in the render
  // below, so the chapter paints as an empty page under a counter reading
  // "10 / 9", with nothing on it and no way forward.
  useEffect(()=>{ if(slide > SLIDES.length-1) setSlide(Math.max(0, SLIDES.length-1)) },
    [slide, SLIDES.length])
  useEffect(()=>{ if(view==="landing"||view==="practice")return; onSlideChange?.(slide, SLIDES.length) },[slide, view])

  // Each slide carries its own local SlideIntro: Coach Pi speaks one short
  // line per slide-visit, but only after the reader's own first interaction
  // there, and never gates the content. The wrapper does not force-speak on
  // mount or on every Next click, because speaking the instant a slide lands
  // talks over content nobody has looked at yet and doubles up with the
  // per-slide narration.
  useEffect(()=>{
    piSilence(); stopSpeaking()
  },[])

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
    const next=Math.min(slide+1,SLIDES.length-1)
    setSlide(next)
    setVisited(v=>v.has(next)?v:new Set(v).add(next))
    scrollPageToTop()
  }

  if(view==="landing")return(
    <motion.div initial={{opacity:0,y:16}} animate={{opacity:1,y:0}}
      style={{maxWidth:720,margin:"0 auto",padding:"1rem"}}>

      <div className="kaus-mast" style={{display:"flex",alignItems:"center",gap:"1rem",flexWrap:"wrap",marginBottom:"1.15rem",paddingTop:"0.3rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.9rem,8vw,2.6rem)",fontWeight:500}}>
          {tr(<><span style={{color:pal.warmT}}>a</span><span style={{color:pal.ink}}> ≡ </span>
          <span style={{color:pal.sageT}}>b</span><span style={{color:pal.ink}}> (mod </span>
          <span style={{color:pal.sandT}}>n</span><span style={{color:pal.ink}}>)</span></>, <><span style={{color:pal.warmT}}>a</span><span style={{color:pal.ink}}> ≡ </span><span style={{color:pal.sageT}}>b</span><span style={{color:pal.ink}}> (mod </span><span style={{color:pal.sandT}}>n</span><span style={{color:pal.ink}}>)</span></>)}
        </div>
        {/* The chapter landing carries one flourish beside its own big symbol: a curve, an arc, a row of dots, drawn at 0.6 opacity next to a heading that already names the subject. It illustrates the title rather than adding to it, and every one of the twenty-one chapters has the same one, so none of them is announced. */}
        <svg aria-hidden="true" focusable="false" width="90" height="90" viewBox="0 0 90 90" style={{flexShrink:0,opacity:0.65}}>
          <motion.circle cx="45" cy="45" r="34" fill="none" stroke={pal.warm} strokeWidth={3}
            initial={{pathLength:0,opacity:0}} animate={{pathLength:1,opacity:1}}
            transition={{duration:1.2,ease:"easeInOut",delay:0.2}}/>
          {[0,1,2,3,4,5,6,7].map(i=>{
            const a=(i/8)*2*Math.PI-Math.PI/2, x=45+30*Math.cos(a), y=45+30*Math.sin(a)
            return <circle key={i} cx={x} cy={y} r={i===0?3.5:2.2} fill={i===0?pal.sand:pal.ink2}/>
          })}
        </svg>
      </div>

      <ChapterTitle dark={darkMode} pal={pal}
        title={<>{tr(<>The queen of mathematics.</>, <>La regina della matematica.</>)}</>}
        blurb={<>{tr(<>People spent two thousand years on these numbers because they were interesting, with no
        use in mind whatsoever. Then banking happened. Primes guard your money, Euclid’s
        2,300-year-old algorithm is still the one everybody reaches for, and Fermat’s theorem
        is what makes RSA run. <strong style={{color:pal.warmT}}>Pure curiosity, accidentally load-bearing</strong>.</>, <>Per duemila anni la gente ha passato il tempo su questi numeri perché erano interessanti, senza nessuna utilità in mente. Poi sono arrivate le banche. I primi custodiscono i tuoi soldi, l'algoritmo di Euclide di 2300 anni fa è ancora quello a cui tutti si rivolgono, e il teorema di Fermat è quello che fa girare RSA. <strong style={{color:pal.warmT}}>Pura curiosità, che per caso regge il peso</strong>.</>)}</>}/>
      <p style={{fontSize:"1.03rem",color:pal.ink2,lineHeight:1.7,marginBottom:"1.6rem",maxWidth:560,fontStyle:"italic"}}>{tr(<>
        Goldbach: every even number above 2 is two primes added together. Stated in 1742. Nobody
        has proved it. Go on, try to find one that isn’t.
      </>, <>Goldbach: ogni numero pari sopra 2 è la somma di due primi. Enunciata nel 1742. Nessuno l'ha dimostrata. Dai, prova a trovarne uno che non lo sia.</>)}</p>


<ChapterDoors n={15} dark={darkMode} pal={pal}
        /* The clock comes before the gcd in here, and it has to: Euclid’s
           algorithm is built out of remainders, which is what the clock
           hands over. */
        learnDesc={tr("What a prime really is, and then what gets built on it: clock arithmetic, GCD, Fermat, Bézout, RSA, and the questions nobody has answered yet.", "Che cos'è davvero un numero primo, e poi che cosa ci si costruisce sopra: aritmetica dell'orologio, MCD, Fermat, Bézout, RSA, e le domande a cui nessuno ha ancora risposto.")}
        practiceDesc={tr("Lose the third and the run ends where you stand.", "Perdi la terza e la partita finisce lì dove sei.")}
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
    <div style={{maxWidth:720,margin:"0 auto",padding:"0 1rem"}}>
      <div style={{display:"flex",alignItems:"center",gap:"1rem",marginBottom:"1rem"}}>
        <motion.button whileHover={{scale:1.03,x:-2,boxShadow:`0 4px 14px ${pal.warm}35`}} whileTap={{scale:0.96}}
          onClick={goPrevOrExit}
          style={{background:`${pal.warm}14`,border:`1.5px solid ${pal.warm}50`,borderRadius:12,
            padding:"0.5rem 1.05rem",color:pal.ink,fontSize:"0.93rem",fontWeight:600,
            fontFamily:"'DM Mono',monospace",letterSpacing:"0.08em",
            textTransform:"uppercase",cursor:"pointer",minHeight:40,
            display:"flex",alignItems:"center",gap:"0.4rem",
            boxShadow:`0 2px 8px ${pal.warm}18`}}>
          {tr(<><span aria-hidden="true">←</span> Previous
        </>, <><span aria-hidden="true">←</span> Precedente</>)}</motion.button>
        <div style={{flex:1,minWidth:0}}/>
        <div style={{display:"flex",alignItems:"baseline",gap:"0.25rem",flexShrink:0,
          fontFamily:"'DM Mono',monospace"}}>
          <span style={{fontSize:"1.2rem",fontWeight:800,color:pal.warmT,
            letterSpacing:"-0.01em"}}>{slide+1}</span>
          <span style={{fontSize:"0.93rem",fontWeight:700,color:pal.ink2}}>/ {SLIDES.length}</span>
        </div>
      </div>
      {/* Every slide the reader has ever reached stays mounted here
          permanently (display:none when it is not the current one) instead of
          being swapped for a fresh instance on every navigation, so Previous
          genuinely returns to exactly how that slide was left. See the
          `visited` note near the top of this component. Framer Motion still
          plays each slide's own enter animation, but only the one time it
          first mounts: flipping `display` on an already-mounted node never
          re-triggers `initial` into `animate`, so revisiting a slide shows it
          instantly, mid-progress, with no replayed intro or coach narration.
          AnimatePresence is not used here, because nothing unmounts any
          more. */}
      <div style={{position:"relative"}}>
        {SLIDES.map((S,i)=>{
          if(!visited.has(i) && i!==slide) return null
          return(
            <div key={i} style={{display:i===slide?"block":"none"}}>
              <motion.div
                initial={{opacity:0,y:24,scale:0.98}}
                animate={{opacity:1,y:0,scale:1}}
                transition={{duration:0.32,ease:[0.25,0.46,0.45,0.94]}}
                className="kaus-slidepad" style={{background:pal.card,borderRight: `1px solid ${pal.bdr}`, borderBottom: `1px solid ${pal.bdr}`, borderLeft: `1px solid ${pal.bdr}`,
                  borderTop:`3px solid ${pal.warm}`,borderRadius:16,
                  padding:"2.2rem clamp(1.15rem, 4.8vw, 2.4rem)",boxShadow:darkMode?"0 8px 48px rgba(0,0,0,0.5)":"0 8px 48px rgba(0,0,0,0.08)"}}>
                <SlideScope id={"m15s"+i}><S next={goNext} dark={darkMode}/></SlideScope>
                <SlideAside n={15} i={i} dark={darkMode} />
              </motion.div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
