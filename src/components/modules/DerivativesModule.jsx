import { useState, useEffect, useRef, createContext, useContext } from "react"
import Path from "../SlidePath"
import { scrollPageToTop } from "../pageTop"
import { motion } from "framer-motion"
import { coachSay, piPresence, piSilence } from "../CoachOverlay"
import Coach, { stopSpeaking, CoachRead } from "../Coach"
import { CoachGuide, useCoachCompanion, CoachTakeover } from "../CoachCompanion"
import AskBlock from "../AskBlock"
import { litText, figHalo, whiteOn } from "../textSafe"
import { noteRep } from "../trainingLog"
// A number as a reader would hear it: this chapter prints true minus signs
// everywhere, and a hyphen read aloud is a dash or a silence, not a sign.
import { say } from "../sliderA11y"
import { useFigK, figPx, neg } from "../slideKit"
import { ChapterTitle, ChapterDoors } from "../ChapterLanding"
import SlideAside from "../SlideAside"
import { sharedAudioCtx } from "../audio"

// Every figure panel in this chapter is painted the same cream, so every
// label inside one wears the same outline and the axis lines, the dashed
// guides and the curves pass behind the glyphs instead of through them.
const FIG=(dark,w)=>figHalo(dark?"#110e06":"#fdf8f0", w)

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

// ── playSound ────────────────────────────────────────────────────────────
// Browsers cap the live AudioContexts a document may hold, WebKit at four to
// six, and one Learn pass fires this dozens of times, so building a new
// context per call throws past the cap, the bare catch swallows it, and every
// sound in the module goes silent for the rest of the session with nothing in
// the console. One context, created on first use and reused, avoids that. It
// is resumed on each call, because a context created before the first user
// gesture starts suspended and would otherwise stay mute.
// The context is shared with every other sound in the app. See audio.js:
// each file solving the cap on its own is what put the application past it.
function audioCtx() { return sharedAudioCtx() }
function playSound(t){try{const c=audioCtx();if(!c)return;const o=c.createOscillator(),g=c.createGain();o.connect(g);g.connect(c.destination);if(t==="discover"){o.frequency.value=523;g.gain.setValueAtTime(0.18,c.currentTime);g.gain.exponentialRampToValueAtTime(0.001,c.currentTime+0.4)}else{o.frequency.value=200;g.gain.setValueAtTime(0.12,c.currentTime);g.gain.exponentialRampToValueAtTime(0.001,c.currentTime+0.25)};o.start();o.stop(c.currentTime+0.5);o.onended=()=>{try{o.disconnect();g.disconnect()}catch{}}}catch(e){}}

// Anti-repeat picker for Coach Pi's inline reaction lines. It remembers the
// last variant shown at a given call site, through a useRef local to that MCQ
// instance, so the same sentence never lands twice in a row there.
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

// Every line is one short sentence: no throat-clearing, and no restating of
// what is already on the screen.
const CORRECT_LINES = [
  "That is it, and the rule did the work rather than the picture.",
  "Right. That one reads straight off the shape of the expression.",
  "Correct. No graph, no limit written out, just the rule applied once.",
  "Yes. Nothing else was being asked, and you did not answer anything else.",
  "Got it. A derivative is a rate, and you treated it as one.",
  "Yes. You differentiated the thing in front of you rather than the thing it resembles.",
  "Correct, and the same two lines of rule will do the next one.",
  "Right. The hard part of this chapter is bookkeeping, and your books are in order.",
  "Yes. This whole chapter asks one question at a single point, and you kept it there.",
  "That one. You asked what is changing with respect to what, which is the only question here.",
  "Correct, and notice how little of that was algebra and how much of it was reading.",
  "Yes. Newton and Leibniz both argued about who got there first. It is a good thing to have found.",
]

// A SHARED LINE MAY ASK, NEVER DIAGNOSE. This pool is drawn from at random on
// every wrong pick in the module, so no line in it can know which question it
// landed on. Lines that asserted what the reader had just done were therefore
// bluffing on most of the questions they reached, and a line that asserted how
// many options the card held was false wherever a question has fewer. A line
// may ask, or name something worth checking; the sentence that says what
// actually went wrong is the per-question note, written for its own question,
// and it is the only thing allowed to diagnose.
const MCQ_WRONG_LINES = [
  "Not that one. The rules in this chapter are three lines long and the bookkeeping is twenty, which is usually where it goes.",
  "Close. Check that every piece is being treated as the thing it actually is. The rules care about that and the symbols do not say.",
  "No. Try it on a plainer version of the same expression first, where every piece is still in sight.",
  "Not this time. Go through the line once more, one piece at a time. Differentiation is patient work pretending to be clever work.",
  "Not it. Check whether anything in there was differentiated term by term without being entitled to be.",
  "Close. Trace the signs down from the first line. One of them turning over is enough to change everything after it.",
  "No. Does the question want the derivative, or its value somewhere. One of those is a function and the other is a number.",
  "Not that. Constants and coefficients behave quite differently under differentiation, and mixing the two up is how this one goes wrong.",
  "No. Say what is changing with respect to what, out loud. That sentence is the derivative.",
  "Not it. Read the line above the options again and take it at its word.",
]

// ── CHALLENGE FLAVOURS ──────────────────────────────────────────────────
// An identical banner on every question, followed by a line rolled from a
// pool of generic teases, is a dead spot: it is not about the question, it is
// not about the slope work just done, and by the third one it stops being
// read.
//
// So a challenge declares what KIND of moment it is, a quick check, a trap, a
// prediction, the last one on this idea, which keeps consecutive questions
// from looking identical. `bridge` then gives Pi a line written for THAT
// question, carrying over from what the slide has just taught, which is the
// hand-over a pool can only stand in for. There is no pool: a challenge
// either has something worth saying or Pi says nothing at all.
const CHALLENGE_FLAVOURS = {
  work:    { icon:"🛠",  label:"Put it to work",          rule:"solid"  },
  quick:   { icon:"⚡",  label:"Quick one",               rule:"dotted" },
  trap:    { icon:"🪤",  label:"Mind the trap",           rule:"dashed" },
  predict: { icon:"🔮",  label:"Call it before you look", rule:"solid"  },
  listen:  { icon:"👂",  label:"Were you listening?",     rule:"dotted" },
  prove:   { icon:"🧾",  label:"Prove it",                rule:"double" },
  last:    { icon:"🏁",  label:"Last one on this",        rule:"solid"  },
}

function ChallengeHead({ dark, accent, topic, flavour="work" }) {
  const pal = P(dark)
  const col = accent || pal.sand
  const FLAV = CHALLENGE_FLAVOURS[flavour] || CHALLENGE_FLAVOURS.work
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

// Instructions are a two or three word imperative on a pill rather than
// prose, with a looping motion cue so the affordance is visual. The same
// component is used everywhere in this module, so the treatment stays
// consistent slide to slide.
function DoPill({ dark, color, cue="↔", children, center=true }) {
  const pal = P(dark)
  const col = color || pal.warm
  return (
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

// The eyebrow above each slide heading carries a short colored tick, sits a
// touch larger and more widely tracked than plain small mono type, and reads
// as a real section marker. Shared across every slide in this module so the
// treatment cannot drift apart.
function SlideEyebrow({ children, dark, color, center }) {
  const pal = P(dark)
  const col = color || pal.sand
  return (
    <div className="kaus-eyebrow" style={{display:"flex",alignItems:"center",justifyContent:center?"center":"flex-start",
      gap:"0.55rem",marginBottom:"1.3rem"}}>
      <div style={{width:"20px",height:"3px",borderRadius:"2px",background:col,flexShrink:0}}/>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
        letterSpacing:"0.17em",textTransform:"uppercase",color:TXT(col, dark)}}>
        {children}
      </div>
    </div>
  )
}

// Per-slide narration that never blocks the content below it. Pi has one
// short line about the slide's topic but does not speak on mount: it waits
// for the reader's first interaction, pointerdown or scroll, speaks once,
// then gets out of the way.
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

function Next({dark,onClick,label}){const pal=P(dark);return<motion.button data-kaus-next="" data-hold="" whileHover={{y:-2}} whileTap={{scale:0.97}} onClick={() => { onClick && onClick(); scrollPageToTop() }} style={{width:"100%",padding:"0.9rem",background:pal.sageF,border:"none",borderRadius:12,color:"#fff",fontSize:"1.2rem",fontWeight:700,cursor:"pointer",boxShadow:`0 6px 20px ${pal.sage}44`}}>{label || "Continue →"}</motion.button>}

// ── THE CALL ──────────────────────────────────────────────────────────────
// A playground that answers its own headline teaches only that the control
// works. This is the gate that goes in front of a reveal: the setting is
// dealt rather than chosen, the learner answers a question the picture has
// not settled yet, commits, and only then does the picture move, so the
// reveal is the verdict on what they said. Shared by the two playground
// slides so the gates cannot drift apart.
function CallIt({dark,accent,rows,committed,onCommit,eyebrow="Your call",cta="Commit to it"}){
  const pal=P(dark)
  const col=accent||pal.sand
  const[pick,setPick]=useState(()=>rows.map(()=>null))
  // One deal per row, built once. Both slides that use this gate wrote their
  // first row's answer first, and a gate that always opens on the top option
  // can be walked without reading the plot. `pick[ri]` holds the index in that
  // row's own `options` array, so the deal moves the position on screen only.
  const[order]=useState(()=>rows.map(r=>{
    const idx=r.options.map((_,i)=>i)
    for(let i=idx.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[idx[i],idx[j]]=[idx[j],idx[i]]}
    return idx
  }))
  const ready=pick.every(p=>p!==null)
  return <motion.div initial={{opacity:0,y:12}} animate={{opacity:1,y:0}}
    transition={{type:"spring",stiffness:260,damping:24}}
    className="kaus-cardx" style={{borderRadius:16,padding:"1.05rem 1.15rem 1.15rem",marginBottom:"0.9rem",
      border:`2px solid ${col}`,background:dark?`${col}14`:`${col}08`}}>
    <SlideEyebrow dark={dark} color={col}>{eyebrow}</SlideEyebrow>
    {rows.map((r,ri)=>(
      <div key={ri} style={{marginBottom:ri===rows.length-1?"0.1rem":"1rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:700,
          color:pal.ink,lineHeight:1.5,marginBottom:"0.5rem"}}>{r.ask}</div>
        <div style={{display:"grid",gap:"0.45rem"}}>
          {(order[ri]||[]).map(oi=>{
            const o=r.options[oi]
            const sel=pick[ri]===oi, right=oi===r.correct
            let brd=sel?col:pal.bdr
            let bg=sel?(dark?`${col}20`:`${col}0d`):"transparent"
            let txt=pal.ink, mark=sel?"●":"○"
            if(committed&&right){brd=pal.sage;txt=pal.sageT;mark=sel?"✓":"→"
              bg=sel?(dark?"rgba(45,90,78,0.22)":"rgba(45,90,78,0.1)"):(dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.11)")}
            if(committed&&sel&&!right){brd="#A32D2D";bg=dark?"rgba(163,45,45,0.2)":"rgba(163,45,45,0.11)";txt="#A32D2D";mark="✗"}
            return <motion.button key={oi} whileTap={committed?{}:{scale:0.98}}
              onClick={()=>{if(committed)return;setPick(p=>p.map((v,i)=>i===ri?oi:v))}}
              style={{display:"flex",alignItems:"center",gap:"0.7rem",textAlign:"left",width:"100%",
                padding:"0.7rem 0.85rem",borderRadius:12,border:`2px solid ${brd}`,background:bg,
                color:TXT(txt, dark),cursor:committed?"default":"pointer",fontFamily:"inherit",
                fontSize:"1.2rem",fontWeight:(sel||(committed&&right))?700:500,lineHeight:1.45}}>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",flexShrink:0,width:22,
                textAlign:"center",color:TXT(committed?txt:sel?col:pal.ink2, dark)}}>{mark}</span>
              <span style={{minWidth:0}}>{o}</span>
            </motion.button>
          })}
        </div>
        {/* A COMMITTED CALL USED TO GET A TICK OR A CROSS AND NOTHING ELSE.
            The reveal below explains the right answer, which is not the same
            as answering the one that was picked, so each row may carry a
            `notes` array indexed in SOURCE order (the deal moves the position
            on screen only) with null on the correct option. */}
        {committed && pick[ri]!==null && pick[ri]!==r.correct && r.notes && r.notes[pick[ri]] && (
          <div style={{marginTop:"0.55rem"}}>
            <WrongNote dark={dark}>{r.notes[pick[ri]]}</WrongNote>
          </div>
        )}
      </div>
    ))}
    {!committed&&<motion.button whileTap={ready?{scale:0.97}:{}}
      onClick={()=>{if(!ready)return;onCommit(pick.map((p,i)=>p===rows[i].correct))}}
      style={{width:"100%",marginTop:"0.9rem",padding:"0.85rem",borderRadius:12,border:"none",
        fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,letterSpacing:"0.07em",
        textTransform:"uppercase",cursor:ready?"pointer":"default",
        background:ready?col:dark?"rgba(255,255,255,0.07)":"rgba(0,0,0,0.06)",
        color:TXT(ready?"#fff":pal.ink2, dark),boxShadow:ready?`0 6px 20px ${col}55`:"none"}}>
      {ready?cta:rows.length>1?"Answer both, then commit":"Pick one, then commit"}
    </motion.button>}
  </motion.div>
}

// ── OPTION HUES ─────────────────────────────────────────────────────────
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

// ── EXPLANATION KIT ──────────────────────────────────────────────────────
// One paragraph per explanation gives every explanation in the module the
// same shape however different its content. These four pieces are the
// vocabulary an explanation is built from instead; a call site picks the one
// or two that fit ITS idea. See _EXPLANATION_STANDARD.md.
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

function ExSteps({dark,steps=[],accent}){
  const pal=P(dark)
  const col=accent||pal.sand
  return(
    // The steps hang off one accent rail, each arriving under the one before
    // it, and the final line, where the answer lands, carries the weight.
    // Numbered boxes make every argument look like an assembly manual, and
    // the number says nothing the order of the lines is not already saying.
    <div style={{display:"flex",flexDirection:"column",gap:"0.15rem",marginTop:"0.2rem"}}>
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

function ExFormula({dark,formula,caption,accent}){
  const pal=P(dark)
  const col=accent||pal.sand
  return(
    <motion.div initial={{opacity:0,scale:0.96}} animate={{opacity:1,scale:1}}
      transition={{delay:0.18,type:"spring",stiffness:280,damping:22}}
      style={{marginTop:"0.75rem",borderRadius:12,overflow:"hidden",border:`1.5px solid ${col}59`}}>
      <div style={{background:dark?`${col}20`:`${col}12`,padding:"0.85rem 1rem",textAlign:"center"}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.7rem",fontWeight:800,
          color:TXT(col, dark),lineHeight:1.2,letterSpacing:"0.01em"}}>{formula}</div>
      </div>
      {caption&&<div style={{padding:"0.8rem 1rem",fontSize:"1.3rem",color:pal.ink2,lineHeight:1.6,
        background:dark?"rgba(0,0,0,0.18)":"rgba(255,255,255,0.55)"}}>{caption}</div>}
    </motion.div>
  )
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

function ExNote({dark,children,accent,label="Watch out"}){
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

// The closed hint button carries a slow looping pulse ring plus a periodic
// bulb wiggle, so it reads as something to try rather than as inert chrome,
// and the reveal gets a gradient header, a spring-in bulb pop and a soft
// colored shadow, so asking for help reads as a small reward rather than a
// plain expand.
function HintButton({hint,dark,accent, onOpen}){
  const pal=P(dark)
  const [shown,setShown]=useState(false)
  if(!hint)return null
  const col=accent||pal.sand
  return(
    <div style={{marginBottom:"0.9rem"}}>
      {!shown?(
        <motion.button whileHover={{scale:1.05,y:-2}} whileTap={{scale:0.96}}
          animate={{boxShadow:[`0 0 0 0 ${col}00`,`0 0 0 7px ${col}22`,`0 0 0 0 ${col}00`]}}
          transition={{boxShadow:{duration:2.4,repeat:Infinity,ease:"easeInOut"}}}
          onClick={()=>{setShown(true);onOpen&&onOpen()}}
          style={{display:"flex",alignItems:"center",gap:"0.55rem",
            background:dark?`${col}14`:`${col}0a`,cursor:"pointer",
            border:`1.5px solid ${col}`,borderRadius:12,padding:"0.6rem 1.2rem",
            fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",color:pal.ink,
            fontWeight:700,letterSpacing:"0.04em"}}>
          <motion.span animate={{rotate:[0,-14,12,-8,0]}}
            transition={{duration:1.6,repeat:Infinity,repeatDelay:1.6}}
            style={{fontSize:"1.2rem",display:"inline-block"}}>💡</motion.span>
          <span>Need a hint?</span>
        </motion.button>
      ):(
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
                fontWeight:800,textTransform:"uppercase",letterSpacing:"0.11em"}}>Hint</span>
            </div>
            {/* The hint payload gets the same attention as the button that
                opens it. A string hint arrives one sentence at a time with a
                stagger instead of as a block, the body is set at 1.23rem, and
                anything an author marked with <strong> picks up the coloured
                underline from the `.hint-body strong` rule below, so a rule
                quoted inside a hint reads as a rule. No call site
                changes. */}
            {/* Pi hands the hint over, and each sentence gets its own dot on
                the rail, so a two-sentence hint reads as two moves rather
                than one grey lump. The avatar is SILENT here on purpose: the
                text beside it is the delivery, and a second voice reading it
                over the challenge coach would be two Pis at once. */}
            <div className="hint-body kaus-cardx" style={{background:dark?`${col}1c`:`${col}0d`,padding:"1.1rem 1.25rem",
              borderRight: `1.5px solid ${col}`, borderBottom: `1.5px solid ${col}`, borderLeft: `1.5px solid ${col}`,borderTop:"none"}}>
              <style>{`.hint-body strong { font-family:'DM Mono',monospace; font-weight:800; color:color-mix(in srgb, currentColor 26%, var(--emph, #2d5a4e)); }`}</style>
              {/* The sequence is a thread rather than a numbered disc: a
                  hairline rail with a dot on each beat, and a soft ring on
                  the last dot so the payoff line reads as the landing point.
                  Two or three sentences read top to bottom are already in
                  order, so a digit carries no information, and a small one
                  inside a filled disc pulls the eye off the sentence without
                  being legible itself. Each marker sits in a cell exactly one
                  line-height tall and centres inside it, so it lands on the
                  first line at any type size instead of being nudged there by
                  a hand-tuned margin. */}
              {(()=>{
                const parts=(typeof hint==="string"
                  ? hint.replace(/([.!?])\s+/g,"$1\u0000").split("\u0000").filter(Boolean)
                  : [hint])
                const many=parts.length>1
                const LINE="2.07rem"   // 1.23rem type at 1.68 line-height
                return (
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
                        return (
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
                              {part}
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
        </motion.div>
      )}
    </div>
  )
}

// Every question opens with a real CHALLENGE banner, an icon, a word and a
// gradient underline, with the per-call label on a filled pill beside it, Pi
// opening with a varied one-liner before the first pick, a large prompt and
// options, and each option letter as a filled circular badge that turns into
// a solid ✓ or ✗ once answered. On the explanation side a labeled reasoning
// header separates Pi's reaction from the why, and the scoped `.mcq-explain`
// rule below restyles every <strong> already written into these explanations,
// so computed values pop out of the prose with no string rewritten.
const MCQ_EXPLAIN_CSS = `.mcq-explain strong { font-family:'DM Mono',monospace; font-weight:800; color:color-mix(in srgb, currentColor 26%, var(--emph, #2d5a4e)); }`
// ── The slide verdict ────────────────────────────────────────────────────────
// A slide used to end the same way whether it was walked straight through or
// fought for twenty minutes. Every question on a slide reports how it went,
// first try or not, hint opened or not, and Pi reads that back at the foot of
// the slide.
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
    // `final` is for a question that cannot be retried: it reports what
    // happened rather than waiting for a correct answer that can never come.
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
        color:TXT("#A32D2D", dark),marginBottom:"0.3rem"}}>where it went</div>
      <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.6,
        overflowWrap:"anywhere"}}>{children}</div>
    </motion.div>
  )
}

function MCQInner({given, onHintOpen, q,options,correct,explanation,takeaway,hint,dark,onAnswer,topic="Check the idea",flavour="work",bridge,accent,coachTip,
  correctMsgRef:sharedCorrectRef,wrongMsgRef:sharedWrongRef,wrongNote,wrongNotes}){
  const pal=P(dark)
  const col=accent||pal.sand
  const[sel,setSel]=useState(null)
  const[shuffled]=useState(()=>{const idx=options.map((_,i)=>i);for(let i=idx.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[idx[i],idx[j]]=[idx[j],idx[i]]};return idx})
  const newCorrect=shuffled.indexOf(correct)
  const ok=sel===newCorrect
  const[reaction,setReaction]=useState("")
  // These anti-repeat refs are shared when a slide mounts several questions.
  // Refs created fresh inside every MCQ instance only ever stop ONE question
  // repeating itself, so two sibling questions on the same slide could still
  // land on the exact same reaction line back to back. A single-question
  // slide passes nothing and keeps its own private refs.
  const localCorrectRef=useRef(-1)
  const localWrongRef=useRef(-1)
  const correctMsgRef=sharedCorrectRef||localCorrectRef
  const wrongMsgRef=sharedWrongRef||localWrongRef
  // Two taps landing in the same frame both read `ok` from the same render
  // closure, so a state-based guard lets BOTH through and onAnswer fires
  // twice. A ref latches synchronously on the pick, so the second tap has
  // something already-true to read.
  const lockRef=useRef(false)
  // The challenge is a self-contained arena rather than more page: its own
  // bordered, tinted panel with a soft glow in the slide's colour, the
  // question in a card of its own rendered by AskBlock, and the options as a
  // responsive grid where each letter carries its own hue and they deal
  // themselves in one at a time. A heading, a line of prose and a vertical
  // stack of full-width buttons on the lesson's own background read as more
  // lesson. See _EXPLANATION_STANDARD.md.
  return<div className="kaus-challenge" style={{position:"relative",overflow:"hidden",borderRadius:20,marginTop:"1.2rem",
    border:`2px solid ${col}4d`,padding:"1.25rem clamp(0.8rem, 3.6vw, 1.35rem) 1.35rem",
    background:dark
      ? `linear-gradient(150deg, ${col}16, rgba(0,0,0,0.18) 62%)`
      : `linear-gradient(150deg, ${col}0f, rgba(255,255,255,0.7) 62%)`,
    boxShadow:dark?`0 10px 34px ${col}22`:`0 10px 30px ${col}1a`}}>
    <div aria-hidden="true" style={{position:"absolute",top:-70,right:-60,width:200,height:200,
      borderRadius:"50%",background:col,opacity:dark?0.14:0.09,filter:"blur(60px)",pointerEvents:"none"}}/>
    {/* The hand-over from the lesson, then the banner that says what kind of
        moment this is. The banner is driven by `flavour` rather than by a
        fixed icon and the fixed word "Challenge". */}
    <ChallengeHead dark={dark} accent={col} topic={topic} flavour={flavour}/>
    {/* The question, in a card of its own, so it is never mistaken for one
        more paragraph of the lesson. Pi's read of it sits in a block of its
        own INSIDE that card: it is about the question, so it belongs to the
        question. */}
    <div className="kaus-cardx" style={{position:"relative",borderRadius:16,padding:"0.95rem 1.1rem",
      border:`1.5px solid ${col}45`,background:dark?"rgba(0,0,0,0.22)":"rgba(255,255,255,0.72)",
      marginBottom:"1rem"}}>
      <AskBlock lead={(sel!==null)?null:(bridge)} node={q} given={given} col={col} dark={dark}/>
      {/* Pi's read of the question, under the ask. `coachTip` is
          destructured above and this is the only place it is rendered. */}
      <CoachRead tip={coachTip} answered={sel!==null} dark={dark} col={col}/>
    </div>
    <div style={{position:"relative"}}>
      {hint&&<HintButton hint={hint} dark={dark} accent={col} onOpen={onHintOpen}/>}
    </div>
    <div style={{position:"relative",display:"flex",alignItems:"center",gap:"0.5rem",marginBottom:"0.55rem"}}>
      <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
        letterSpacing:"0.14em",textTransform:"uppercase",color:pal.ink2}}>
        {sel===null?`Pick one of ${options.length}`:ok?"Solved":"Try another"}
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
          whileHover={!ok?{y:-3,scale:1.02,boxShadow:`0 10px 24px ${hue}3d`}:{}}
          whileTap={!ok?{scale:0.975}:{}}
          onClick={()=>{if(ok||lockRef.current)return;const right=i===newCorrect;if(right)lockRef.current=true;setSel(i);setReaction(right?randomVariant(CORRECT_LINES,correctMsgRef):randomVariant(MCQ_WRONG_LINES,wrongMsgRef));if(right){playSound("discover");onAnswer(true)}else{playSound("wrong");onAnswer(false)}}}
          style={{padding:"0.95rem clamp(0.62rem, 2.9vw, 1.05rem)",borderRadius:16,border:`2px solid ${brd}`,textAlign:"left",
            fontSize:"1.3rem",cursor:ok?"default":"pointer",background:bg,color:TXT(txt, dark),fontWeight:fw,
            display:"flex",alignItems:"center",gap:"0.8rem",width:"100%",fontFamily:"inherit",
            lineHeight:1.4,boxShadow:sh}}>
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
    {/* The feedback lands INSIDE the arena, so the answer never scrolls away
        from the question it belongs to. */}
    {sel!==null&&<motion.div initial={{opacity:0,y:ok?-4:4}} animate={{opacity:1,y:0}}
      transition={{type:ok?"spring":"tween",stiffness:350,duration:0.35}}
      className="kaus-ansx kaus-cardx" style={{position:"relative",marginTop:"1rem",padding:"1.05rem 1.2rem",borderRadius:12,
        background:ok?(dark?"rgba(45,90,78,0.15)":"rgba(45,90,78,0.11)"):(dark?"rgba(163,45,45,0.15)":"rgba(163,45,45,0.11)"),
        border:`2px solid ${ok?"#2D5A4E":"#A32D2D"}`,display:"flex",flexDirection:"column",gap:"0.7rem",
        boxShadow:ok?"0 6px 22px rgba(45,90,78,0.18)":"0 6px 22px rgba(163,45,45,0.15)"}}>
      <div>
        <Coach mood={ok?"correct":"wrong"} message={reaction||(ok?"Correct":"Not quite")} size={36} showBubble={true} autoSpeak dark={dark}/>
        {/* `sel` is the position ON SCREEN after the deal, so it has to be mapped
          back through the order before it can index a source-ordered list. */}
      {!ok && <WrongNote dark={dark}>
        {(wrongNotes && sel!==null && wrongNotes[shuffled[sel]]) || wrongNote}
      </WrongNote>}
      </div>
      {/* The one sentence worth keeping leads, at heading size, on right and
          wrong alike, because the reader who just got it wrong is the one who
          most needs the point stated outright before the working explains
          where it comes from. Last, under the working, in a small strip and
          only on a correct answer, it reaches nobody. The body is at 1.3rem,
          and the <strong> values carry a coloured rule under the monospace
          rather than a grey pill, so a value stays inside the sentence that
          gives it meaning. */}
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
              letterSpacing:"0.16em",textTransform:"uppercase",color:"rgba(255,255,255,0.97)"}}>
              the one thing to keep
            </div>
          </div>
          <div className="kaus-cardx" style={{padding:"1.05rem 1.15rem 1.15rem"}}>
            <div className="kaus-point" style={{fontFamily:"'Fraunces',serif",
              fontSize:"clamp(1.42rem,5vw,1.68rem)",
              fontWeight:700,color:pal.ink,lineHeight:1.5,letterSpacing:"-0.01em",
              overflowWrap:"anywhere"}}>{takeaway}</div>
          </div>
        </motion.div>
      )}
      <div className="mcq-explain">
        <style>{MCQ_EXPLAIN_CSS}</style>
        <div style={{display:"flex",alignItems:"center",gap:"0.4rem",marginBottom:"0.55rem"}}>
          <span style={{fontSize:"1.12rem"}}>📐</span>
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
            letterSpacing:"0.12em",textTransform:"uppercase",color:pal.sageT}}>How it follows</span>
        </div>
        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75}}>{explanation}</div>
      </div>
    </motion.div>}
  </div>
}

// ── S1: What is a derivative ──────────────────────────────────────────────────
// Every interactive element states, in one short line each: what it lets you
// change, what to watch while you change it, and what it proves. A playground
// that cannot answer the third one is a toy. Three chips, the third carrying
// the weight.

function Deriv_S1({next,dark}){
  const figRef = useRef(null), figK = useFigK(figRef)
  const pal=P(dark)
  const[phase,setPhase]=useState(0)
  const[limitCalled,setLimitCalled]=useState(false)
  const limitTally=useSlideTallies()
  const[ans,setAns]=useState(null)
  const ok=ans
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",8000)},[])

  // The three real-world anchors sit as trail markers on a mountain-ridge
  // hero, steep pitch, plateau and summit, each tied to one point on the
  // climb rather than sitting in a plain card row.
  //
  // The captions are an ordinary responsive grid, so they reflow at phone
  // width. Absolutely positioning them at fixed percentages and a fixed 136px
  // width makes them overlap below about 420px of slide and forces the
  // wrapper to reserve a hand-tuned 11rem of empty space. The steep marker
  // sits on the climb itself and not at (55,38), which is the APEX of the
  // first climb, where the ridge's slope is zero: on a slide whose whole
  // subject is the slope at one point, the steep marker must not be planted
  // on a flat spot. Each marker also carries a short stick at the ridge's
  // actual local slope, so steep, nearly flat and flat are read off the
  // drawing instead of asserted in the caption underneath it.
  const WAYPOINTS=[
    {x:32,y:73,m:-1.51,icon:"🧗",label:"Steep pitch",
     note:<>Mid-climb, gaining height fast. Like a speedometer reading rather than the trip average: the rate at <b style={{color:pal.warmT}}>this one footstep</b>.</>},
    {x:182,y:47.6,m:-0.1429,icon:"🚶",label:"The plateau",
     note:<>Barely climbing. The rate of rise has flattened <b style={{color:pal.sandT}}>almost to zero</b>.</>},
    {x:256,y:16,m:0,icon:"🚩",label:"The summit",
     note:<>Neither climbing nor descending. The slope here is <b style={{color:pal.sageT}}>exactly zero</b>.</>},
  ]
  const WP_COLS=[pal.warm,pal.sand,pal.sage]
  const WP_COLS_T=[pal.warmT,pal.sandT,pal.sageT]
  const RIDGE="M6,112 L55,38 L100,55 L165,50 L200,45 L240,16 L272,16 L300,60 L334,102"
  const RIDGE_FILL=`${RIDGE} L334,130 L6,130 Z`

  const phases=[
    // The two points this wide secant joins are x = 1 and x = 2 on x², both
    // inside the plot's ceiling of 4.5 and nowhere near either end of the
    // picture, so the note describes a long stretch rather than the whole
    // trail. Anything wider puts the second point off the top of the frame,
    // where the curve is already cut and there is no second crossing to see.
    {h:1.0, label:"h = 1.0", note:"A wide secant: the average grade across a long stretch, not a rate at one point."},
    {h:0.7, label:"h = 0.7", note:"Tighter, but still an average over a stretch."},
    {h:0.2, label:"h = 0.2", note:"Almost touching. The secant is nearly the exact grade under your boots."},
    {h:0.001,label:"h → 0",  note:null}, // tangent revealed
  ]
  const ph = phases[Math.min(phase, 3)]
  const h  = ph.h
  const x0=1, y0=1  // f(1)=1
  const x1=x0+h,   y1=x1*x1
  const slope=(y1-y0)/h  // exact: (x1²-x0²)/h = x1+x0

  // SVG coordinate system: x∈[-0.2,2.8], y∈[-0.15,4.5]
  const W=320, H=240
  const xLO=-0.2, xHI=2.8, yLO=-0.15, yHI=4.5
  const sx = v => 36+(v-xLO)/(xHI-xLO)*(W-46)
  const sy = v => H-26-(v-yLO)/(yHI-yLO)*(H-36)

  // Curve: f(x)=x²
  const curvePath = (()=>{
    const pts=[]
    for(let i=0;i<120;i++){
      const xv=xLO+i/119*(xHI-xLO), yv=xv*xv
      if(yv>yHI+0.1) continue
      pts.push(`${pts.length===0?"M":"L"}${sx(xv).toFixed(1)},${sy(yv).toFixed(1)}`)
    }
    return pts.join(" ")
  })()

  // Secant line: extended across SVG
  const secSlope  = slope
  const extX0=xLO+0.1, extY0=y0+secSlope*(extX0-x0)
  const extX1=Math.min(xHI-0.1, x0+(yHI-y0)/secSlope)
  const extY1=Math.min(yHI,y0+secSlope*(extX1-x0))

  // Tangent line at x=1: slope=2x|x=1=2
  const tanSlope=2
  const tanX0=xLO+0.3, tanX1=Math.min(xHI-0.1, x0+(yHI-y0)/tanSlope)
  const tanY0=y0+tanSlope*(tanX0-x0), tanY1=y0+tanSlope*(tanX1-x0)

  const isTangent = phase>=3


  // Pi watched this question in silence before. A miss now brings a real
  // hand on the first attempt, because a second blind guess teaches nothing.
  const pi = useCoachCompanion({ dark, wrongThreshold: 1 })

  return <>
    <CoachTakeover {...pi.takeoverProps}/>
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:"A trail’s steepness changes at every step, and that changing steepness is the derivative." },
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={pal.sand}>The Derivative</SlideEyebrow>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(2rem,8.4vw,2.8rem)",fontWeight:800,
        color:pal.ink,lineHeight:1.15,letterSpacing:"-0.015em",marginBottom:"0.7rem"}}>
        {/* The hero used to be the definition, "The slope at a single
            point", and the question it answers sat four cards further down.
            A reader who is told the answer first has nothing to want. The
            obstacle is what makes the chapter necessary, so it goes here, in
            eight words: a slope is a comparison between two places, and this
            chapter asks for one at a single place. */}
        What is the slope at one point?
      </div>
    </motion.div>

    {/* THE PROBLEM BEFORE THE PICTURE. This paragraph used to sit UNDER
        the ridge and its three markers, so the reader met steep pitch,
        plateau and summit before anything had told them why a slope at one
        point is a hard thing to ask for. The chapter's whole motive is in
        these sentences, and Simone's rule for the project is that the
        question lands before the apparatus does. It opens the slide now,
        and the ridge illustrates it rather than preceding it. */}
    <motion.div initial={{opacity:0}} animate={{opacity:1}} transition={{delay:0.12}}
      style={{marginBottom:"1.1rem"}}>
      <p style={{fontSize:"1.3rem",lineHeight:1.68,color:pal.ink,margin:"0 0 0.9rem"}}>
        A slope needs <b style={{color:pal.sandT}}>two points</b>: how much it rose, divided
        by how far along you went. A comparison between here and over there, and what comes
        back is an average of everything in between.
      </p>
      <p style={{fontSize:"1.3rem",lineHeight:1.68,color:pal.ink,margin:0}}>
        So ask for the slope under <strong>one footstep</strong> and the recipe has nothing to
        work on. The question is a fair one (a hill is steeper here than there) and
        the arithmetic you own cannot answer it. Newton asked it anyway, of every curve there
        is.
      </p>
    </motion.div>

    {/* ── The mountain: three real-world anchors, pinned to one ridge ────────── */}
    <motion.div initial={{opacity:0,y:10}} animate={{opacity:1,y:0}} transition={{delay:0.15}}
      style={{marginBottom:"0.9rem"}}>
      <div style={{borderRadius:16,overflow:"hidden",marginBottom:"0.55rem",
        background:dark?"linear-gradient(180deg,#1a2436 0%,#0f1420 100%)":"linear-gradient(180deg,#cfe4ef 0%,#eef6f2 100%)"}}>
        {/* The three cards under this ridge name the waypoints and say what
            each rate is doing. The ridge is the reason they are three places
            on ONE line: the same trail, steep near the start, flat in the
            middle, level at the top, with a stick laid on it at each. */}
        <svg role="img" aria-label="A mountain ridge drawn as one continuous line against the sky, climbing steeply from the left, easing into a long flat stretch in the middle and levelling off at a summit on the right. Three dots sit along it, each with a short straight stick laid across the ridge at that point: the first tilted steeply, the second nearly flat, the third exactly level."
          viewBox={`0 0 340 130`} width="100%" style={{display:"block"}}>
          <path d={RIDGE_FILL} fill={dark?"#2a3448":"#a8c8b0"} opacity={0.9}/>
          <motion.path d={RIDGE} fill="none" stroke={pal.ink} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round"
            initial={{pathLength:0}} animate={{pathLength:1}} transition={{duration:1.1,ease:"easeInOut"}}/>
          {WAYPOINTS.map((w,i)=>(
            <motion.g key={i} initial={{opacity:0,y:-7}} animate={{opacity:1,y:0}}
              transition={{delay:0.9+i*0.18,type:"spring",stiffness:300,damping:18}}>
              <line x1={w.x-17} y1={w.y-w.m*17} x2={w.x+17} y2={w.y+w.m*17}
                stroke={WP_COLS[i]} strokeWidth={3.4} strokeLinecap="round"/>
              <circle cx={w.x} cy={w.y} r={5.5} fill={WP_COLS[i]}
                stroke={dark?"#0f1420":"#eef6f2"} strokeWidth={2}/>
            </motion.g>
          ))}
        </svg>
      </div>
      {/* The three anchors as a grid, so nothing is absolutely positioned and
          nothing collides at phone width. Each card wears the colour of its
          own stick on the ridge above it. */}
      <div style={{display:"grid",gap:"0.5rem",
        gridTemplateColumns:"repeat(auto-fit,minmax(min(168px, 100%), 1fr))"}}>
        {WAYPOINTS.map((w,i)=>(
          <motion.div key={i} initial={{opacity:0,y:10}} animate={{opacity:1,y:0}}
            transition={{delay:1.05+i*0.18}}
            style={{borderRadius:12,padding:"0.7rem 0.85rem 0.8rem",
              border:`2px solid ${WP_COLS[i]}`,
              background:dark?`${WP_COLS[i]}18`:`${WP_COLS[i]}0c`}}>
            <div style={{display:"flex",alignItems:"center",gap:"0.45rem",marginBottom:"0.3rem"}}>
              <span style={{fontSize:"1.2rem"}}>{w.icon}</span>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
                color:TXT(WP_COLS_T[i], dark),letterSpacing:"0.08em",textTransform:"uppercase"}}>{w.label}</span>
            </div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
              lineHeight:1.55}}>{w.note}</div>
          </motion.div>
        ))}
      </div>
    </motion.div>

    {/* THE METHOD CARD USED TO STAND HERE AND GIVE THE GAME AWAY. It
        said "zoom in on a curve until it looks like a straight line, that
        line's slope is the derivative" before the reader had pressed
        anything, and then the figure below spent four presses showing
        them the thing they had just been told. That is a demonstration of
        a conclusion, which is the one shape this project exists to avoid.
        Both cards now sit under the figure, after the collapse has
        actually happened, where the first of them is a name for what the
        reader did rather than an instruction for what to watch. */}

    {/* The visual, full width */}
    <motion.div initial={{opacity:0,y:12}} animate={{opacity:1,y:0}} transition={{delay:0.25,duration:0.5}}
      style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",
        boxShadow:dark
          ?"0 8px 40px rgba(0,0,0,0.6), 0 2px 8px rgba(0,0,0,0.4)"
          :"0 8px 36px rgba(0,0,0,0.14), 0 2px 8px rgba(0,0,0,0.06)"}}>

      {/* Header */}
      <div className="kaus-cardx" style={{
        background:isTangent
          ?dark?"linear-gradient(135deg,#1a4038,#2d6a58)":"linear-gradient(135deg,#246050,#38806a)"
          :dark?"linear-gradient(135deg,#2a1a08,#4a2e10)":"linear-gradient(135deg,#7a3010,#b05020)",
        padding:"0.85rem 1.3rem",
        display:"flex",justifyContent:"space-between",alignItems:"center",
        transition:"background 0.6s"}}>
        <div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
            color:"rgba(255,255,255,0.7)",marginBottom:"0.15rem"}}>
            f(x) = x², the trail’s elevation profile
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
            color:"#fff",fontWeight:700}}>
            {isTangent?"Tangent line, and that is the derivative":"Secant line, so still an average"}
          </div>
        </div>
        <div style={{textAlign:"right"}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
            color:"rgba(255,255,255,0.74)",marginBottom:"0.1rem"}}>grade</div>
          <motion.div key={phase} initial={{scale:1.25}} animate={{scale:1}}
            transition={{type:"spring",stiffness:420,damping:17}}
            style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.75rem,7.2vw,2.3rem)",
              color:"#fff",fontWeight:800,lineHeight:1}}>
            {isTangent?"2.000":slope.toFixed(3)}
          </motion.div>
        </div>
      </div>

      {/* SVG */}
      <div style={{background:dark?"#111008":"#fdf9f4"}}>
        {/* The header above prints the slope and says secant or tangent. The
            picture holds the thing the number cannot: a shaded sliver
            between the straight line and the curve, which IS the error in
            calling an average a rate, and which shrinks to nothing as h
            does. That sliver is the whole argument of the slide. */}
        <svg ref={figRef} role="img" aria-label={isTangent
            ? "The curve of x squared on a numbered frame, with a straight line resting on it at the single point 1, 1 and touching it nowhere else. The sliver of space between line and curve has closed completely, and the line now has the slope of the curve itself there, 2."
            : `The curve of x squared on a numbered frame, with a straight line cutting through it at two points, at 1, 1 and again ${say(h)} further along at ${say(x1)}, ${say(y1)}. The space between the line and the curve between those two points is shaded, and the line’s slope is ${say(slope,3)}.`}
          viewBox={`0 0 ${W} ${H}`} width="100%" style={{display:"block"}}>
          {/* Grid */}
          {[0,1,2,3,4].map(y=>(
            <line key={`gy${y}`} x1={36} y1={sy(y)} x2={W-10} y2={sy(y)}
              stroke={dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.04)"} strokeWidth={1}/>
          ))}
          {[0,1,2].map(x=>(
            <line key={`gx${x}`} x1={sx(x)} y1={18} x2={sx(x)} y2={H-26}
              stroke={dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.04)"} strokeWidth={1}/>
          ))}

          {/* Axes */}
          <line x1={36} y1={sy(0)} x2={W-10} y2={sy(0)}
            stroke={dark?"#4a3a28":"#c8b8a0"} strokeWidth={1.5}/>
          <line x1={sx(0)} y1={18} x2={sx(0)} y2={H-26}
            stroke={dark?"#4a3a28":"#c8b8a0"} strokeWidth={1.5}/>

          {/* Axis labels */}
          {[0,1,2].map(x=>(
            <text {...FIG(dark)} key={x} x={sx(x)} y={H-9} fontSize={figPx(12.2, figK, 12)} fontFamily="DM Mono"
              fill={dark?"#8a7a68":"#8a7a68"} textAnchor="middle">{x}</text>
          ))}
          {[1,2,3,4].map(y=>(
            <text {...FIG(dark)} key={y} x={30} y={sy(y)+4} fontSize={figPx(12.2, figK, 12)} fontFamily="DM Mono"
              fill={dark?"#8a7a68":"#8a7a68"} textAnchor="end">{y}</text>
          ))}

          {/* Shaded region between secant and curve: a hint of the error */}
          {!isTangent&&(()=>{
            const pts=Array.from({length:40},(_,i)=>{
              const xv=x0+i/39*h
              return`${sx(xv).toFixed(1)},${sy(xv*xv).toFixed(1)}`
            })
            const secPts=Array.from({length:40},(_,i)=>{
              const xv=x0+i/39*h
              const yv=y0+slope*(xv-x0)
              return`${sx(xv).toFixed(1)},${sy(yv).toFixed(1)}`
            }).reverse()
            return <polygon
              points={[...pts,...secPts].join(" ")}
              fill={pal.warm} opacity={0.08}/>
          })()}

          {/* Curve f(x)=x², thick and warm */}
          <path d={curvePath} fill="none"
            stroke={pal.warm} strokeWidth={3.2} strokeLinecap="round"/>

          {/* Tangent line, sage, appears at phase 3 */}
          {isTangent&&(
            <motion.line
              x1={sx(tanX0)} y1={sy(tanY0)} x2={sx(tanX1)} y2={sy(Math.min(tanY1,yHI))}
              stroke={pal.sage} strokeWidth={2.5}
              initial={{opacity:0}} animate={{opacity:1}}
              transition={{duration:0.5}}/>
          )}

          {/* Secant line, dashed red, disappears at phase 3 */}
          {!isTangent&&(
            <motion.line
 initial={{x1:sx(extX0),y1:sy(Math.min(extY0,yHI)),x2:sx(extX1),y2:sy(Math.min(extY1,yHI))}}              x1={sx(extX0)} y1={sy(Math.min(extY0,yHI))}
              x2={sx(extX1)} y2={sy(Math.min(extY1,yHI))}
              stroke="#c83030" strokeWidth={2} strokeDasharray="7,4"
              animate={{
                x1:sx(extX0), y1:sy(Math.min(extY0,yHI)),
                x2:sx(extX1), y2:sy(Math.min(extY1,yHI))
              }}
              transition={{type:"spring",stiffness:60,damping:16}}/>
          )}

          {/* Curve label */}
          {/* The label sits just inside the point where the curve leaves the
              top of the plot, near x = 2.12. Anchored at (2.5, 6.25), a point
              on x² well above this plot's yHI of 4.5, sy() puts it at roughly
              y = -79 and it never renders inside the viewBox at all. */}

          {/* The slope triangle is drawn rather than asserted: the run along
              the axis direction and the rise up to the second point, so the
              number in the header is visibly rise/run and the strip below
              reads the same two legs back. */}
          {!isTangent&&(
            <g>
              <polygon points={`${sx(x0)},${sy(y0)} ${sx(x1)},${sy(y0)} ${sx(x1)},${sy(y1)}`}
                fill="#c83030" opacity={0.1}/>
              <line x1={sx(x0)} y1={sy(y0)} x2={sx(x1)} y2={sy(y0)}
                stroke="#c83030" strokeWidth={1.6} opacity={0.75}/>
              <line x1={sx(x1)} y1={sy(y0)} x2={sx(x1)} y2={sy(y1)}
                stroke="#c83030" strokeWidth={1.6} opacity={0.75}/>
              <text {...FIG(dark)} x={sx(x1)+6} y={(sy(y0)+sy(y1))/2+4} fontSize={figPx(12.2, figK, 13)} fontFamily="DM Mono"
                fill="#c83030" fontWeight={700}>rise</text>
              <text {...FIG(dark)} x={(sx(x0)+sx(x1))/2} y={sy(y0)+15} fontSize={figPx(12.2, figK, 13)} fontFamily="DM Mono"
                fill="#c83030" fontWeight={700} textAnchor="middle">run</text>
            </g>
          )}

          {/* Fixed point x=1 */}
          <circle cx={sx(x0)} cy={sy(y0)} r={7}
            fill={isTangent?pal.sage:pal.warm} stroke={dark?"#111008":"#fdf9f4"} strokeWidth={2.5}/>
          <text {...FIG(dark)} x={sx(x0)-12} y={sy(y0)+16} fontSize={figPx(12.2, figK, 13)} fontFamily="DM Mono"
            fill={isTangent?pal.sage:pal.warm} fontWeight={700} textAnchor="end">(1, 1)</text>

          {/* Moving point x=1+h */}
          {!isTangent&&(
            <motion.circle
 initial={{cx:sx(x1),cy:sy(y1)}}              cx={sx(x1)} cy={sy(y1)} r={6}
              fill="#c83030" stroke={dark?"#111008":"#fdf9f4"} strokeWidth={2}
              animate={{cx:sx(x1),cy:sy(y1)}}
              transition={{type:"spring",stiffness:60,damping:16}}/>
          )}

          {/* h bracket */}
          {!isTangent&&(
            <g>
              <line x1={sx(x0)} y1={sy(-0.08)} x2={sx(x1)} y2={sy(-0.08)}
                stroke="#c83030" strokeWidth={1.5} opacity={0.7}/>
              <line x1={sx(x0)} y1={sy(-0.04)} x2={sx(x0)} y2={sy(-0.12)}
                stroke="#c83030" strokeWidth={1.5} opacity={0.7}/>
              <line x1={sx(x1)} y1={sy(-0.04)} x2={sx(x1)} y2={sy(-0.12)}
                stroke="#c83030" strokeWidth={1.5} opacity={0.7}/>
              {/* The band the bracket lives in is 4 px tall: the x axis rule at
                  sy(0), the bracket rule at sy(-0.08) and the axis numbers just
                  under it. Beside the right tick at sy(-0.08)+6 the baseline
                  cleared the bracket but the cap tops landed on the axis rule
                  instead, and the halo only punched a hole in that rule rather
                  than escaping it. The label goes above the axis rule, still
                  anchored to the bracket's right tick: that strip of the plot
                  is empty at every h, because the curve, the secant and the
                  slope triangle are all higher up by the time x reaches 1+h. */}
              <motion.text {...FIG(dark)}
                x={sx(x1)+7} y={sy(0)-7}
                fontSize={figPx(12.2, figK, 13)} fontFamily="DM Mono" fill="#c83030"
                fontWeight={700}
                animate={{attrX:sx(x1)+7}}
                transition={{type:"spring",stiffness:60,damping:16}}>
                h={h.toFixed(3)}
              </motion.text>
            </g>
          )}

          {/* Tangent label */}
          {isTangent&&(
            <motion.text x={sx(tanX1)-8} y={sy(tanY1)+22}
              fontSize={15} fontFamily="Fraunces,serif"
              fill={pal.sage} fontWeight={700} textAnchor="end"
              initial={{opacity:0}} animate={{opacity:1}} transition={{delay:0.3}}>
              slope = 2
            </motion.text>
          )}

          {/* The curve's own name goes last, like the axis numbers: where it
              used to sit, before the dashed secant was drawn, the dashes
              went straight through it. */}
          <text {...FIG(dark)} x={sx(1.95)} y={sy(4.1)} fontSize={15} fontFamily="Fraunces,serif"
            fill={TXT(pal.warm, dark)} fontWeight={700} textAnchor="end">x²</text>
        </svg>
      </div>

      {/* The payoff, live and pinned under the picture instead of announced
          in a sentence: the slope shown in the header is literally these two
          measured legs divided, and as h shrinks the quotient walks onto 2 in
          front of the reader. */}
      <div style={{background:dark?"rgba(0,0,0,0.3)":"rgba(255,255,255,0.75)",
        borderTop:`1px solid ${dark?"rgba(255,255,255,0.06)":"rgba(0,0,0,0.06)"}`,
        padding:"0.7rem 1.3rem",display:"flex",alignItems:"center",
        justifyContent:"center",gap:"0.6rem",flexWrap:"wrap"}}>
        <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",color:TXT("#c83030", dark),fontWeight:700}}>
          rise {isTangent?"→ 0":(y1-y0).toFixed(3)}
        </span>
        <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",color:pal.ink2}}>/</span>
        <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",color:TXT("#c83030", dark),fontWeight:700}}>
          run {isTangent?"→ 0":h.toFixed(3)}
        </span>
        <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",color:pal.ink2}}>=</span>
        <motion.span key={phase} initial={{scale:1.3}} animate={{scale:1}}
          transition={{type:"spring",stiffness:420,damping:17}}
          /* This quotient is rise over run, and both legs beside it are drawn
             in the secant's red, so the value they make is red too rather
             than the warm of the curve. It turns sage with the tangent. */
          style={{display:"inline-block",fontFamily:"'DM Mono',monospace",fontSize:"1.7rem",
            fontWeight:800,color:TXT(isTangent?pal.sageT:"#c83030", dark)}}>
          {isTangent?"2.000":slope.toFixed(3)}
        </motion.span>
      </div>

      {/* Bottom panel */}
      <div className="kaus-cardx" style={{
        background:dark?"rgba(0,0,0,0.25)":"rgba(255,255,255,0.9)",
        borderTop:`1px solid ${dark?"rgba(255,255,255,0.06)":"rgba(0,0,0,0.06)"}`,
        padding:"0.9rem 1.3rem",
        display:"flex",justifyContent:"space-between",alignItems:"center",
        gap:"1rem",flexWrap:"wrap"}}>
        <motion.div key={phase} initial={{opacity:0,y:4}} animate={{opacity:1,y:0}}
          style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
            color:pal.ink,lineHeight:1.75,flex:1}}>
          {isTangent
            ? <><strong style={{color:pal.sageT}}>The secant became the tangent.</strong>{" "}
                As h→0, the slope locked onto exactly 2. And you can do that collapse on paper
                rather than watch it: (x+h)² − x² = 2xh + h², so the quotient is{" "}
                <strong style={{color:pal.sageT}}>2x + h</strong>, and letting h→0 leaves exactly
                2x. Nothing was approximated, the h simply left. At x=1: f′(1)=2.</>
            : ph.note}
        </motion.div>
        {!isTangent&&phase<2&&(
          <motion.button
            whileHover={{scale:1.04,boxShadow:`0 4px 20px ${pal.warm}66`}}
            whileTap={{scale:0.96}}
            animate={{boxShadow:[`0 0 0 0 ${pal.warm}00`,`0 0 0 9px ${pal.warm}22`,`0 0 0 0 ${pal.warm}00`]}}
            transition={{boxShadow:{duration:2.1,repeat:Infinity,ease:"easeInOut"}}}
            onClick={()=>setPhase(p=>Math.min(p+1,3))}
            style={{background:pal.warmF,border:"none",borderRadius:12,
              padding:"0.65rem 1.4rem",color:"#fff",fontSize:"1.12rem",
              fontWeight:700,cursor:"pointer",flexShrink:0,
              boxShadow:`0 4px 16px ${pal.warm}44`}}>
            {/* The label names h, the quantity the press moves, and the final
                press names the limit it is walking into. "Take a step closer"
                names a feeling and says nothing about what changes. */}
            Shrink h →
          </motion.button>
        )}
      </div>
    </motion.div>


    {/* The last step is the one the whole slide is for, so it is a call and
        not a press: say where the list of grades lands before it is drawn
        landing there. */}
    {phase>=2&&<CallIt dark={dark} accent={pal.sage} committed={limitCalled}
      eyebrow="Before the last step"
      cta="Commit, then let h → 0"
      rows={[{ask:<>Three grades so far: <b>3.000</b>, then <b>2.700</b>, then <b>2.200</b>. Shrink h
        all the way to nothing and that list lands on:</>,
        options:["2","1","2.2, it stops where it is","0, because the run goes to zero"],
        correct:0,
        notes:[
          null,
          "Every reading here is 2 + h: 3.000 at h = 1, 2.700 at h = 0.7, 2.200 at h = 0.2. The list comes down towards 2 from above and never passes below it.",
          "2.200 is the reading at h = 0.2, not the end of the list. Shrink h to 0.01 and the grade reads 2.010, so it is still on its way.",
          "The run goes to zero and so does the rise, and a ratio of two shrinking numbers is not zero. These two shrink in a fixed proportion, and the proportion is what survives.",
        ]}]}
      onCommit={h=>{setLimitCalled(true);limitTally.mark("limit",h[0],true);
        playSound(h[0]?"discover":"wrong");setPhase(3)}}/>}

    {/* Definition. Gated on the call: it names the limit the call is about
        and then says the tangent locked onto exactly 2, which is the keyed
        answer printed below the question that asks for it. */}
    {phase>=3&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.4}}
      style={{borderRadius:12,overflow:"hidden",marginBottom:"0.9rem",
        boxShadow:dark?"0 4px 20px rgba(0,0,0,0.3)":"0 4px 16px rgba(0,0,0,0.08)"}}>
      <div style={{background:pal.sageF,padding:"0.75rem 1.2rem"}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
          color:"#fff",fontWeight:700}}>The formal definition</div>
      </div>
      <div className="kaus-cardx" style={{background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.11)",
        padding:"1rem 1.2rem",borderRight: `1.5px solid ${pal.sage}`, borderBottom: `1.5px solid ${pal.sage}`, borderLeft: `1.5px solid ${pal.sage}`,borderTop:"none",
        fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.9}}>
        {/* The object this slide is about, at hero size. */}
        <div style={{fontSize:"clamp(1.75rem,7.2vw,2.3rem)",fontWeight:800,color:pal.sageT,
          lineHeight:1.3,letterSpacing:"-0.02em",marginBottom:"0.4rem"}}>
          f′(x) = lim<sub style={{fontSize:"1.12rem"}}>h→0</sub> <span style={{color:TXT("#c83030", dark)}}>f(x+h) − f(x)</span> / <span style={{color:TXT("#c83030", dark)}}>h</span>
        </div>
        {/* The caption says what the definition BUYS and why the limit has to
            be there at all: at h = 0 the quotient is 0/0 and meaningless, so
            the limit is not pedantry, it is the only way to ask the question.
            A restatement of its own symbols says neither. */}
        <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.7,marginBottom:"0.55rem"}}>
          Rise over run, with the run <b style={{color:TXT("#c83030", dark)}}>shrunk to nothing</b>.
        </div>
        <div style={{fontSize:"1.3rem",fontWeight:600,color:pal.ink,lineHeight:1.72,marginBottom:"0.55rem"}}>
          Set h to 0 outright and you get{" "}
          <b style={{color:TXT("#c83030", dark)}}>0/0</b>: one point has no slope, only a pair does.
          So you <b style={{color:pal.sageT}}>never arrive, you only approach</b>. The number you
          are heading for is the derivative. That dodge is the whole invention.
        </div>
        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.72}}>
          <b style={{color:pal.sageT}}>What it buys you:</b> a second function. Do it at every x at
          once and you get f′, the steepness anywhere, with no more triangles. For f(x) = x² it is{" "}
          <b style={{color:pal.sageT}}>f′(x) = 2x</b>, which is why the tangent above locked onto
          exactly 2 at x = 1.
        </div>
      </div>
    </motion.div>}

    {/* THE SUMMARY OF THE SLIDE STOOD ABOVE THE LAST STEP OF THE SLIDE.
        These two cards are gated on phase 3, and the control that REACHES
        phase 3 (the CallIt below) was underneath them, so committing made a
        two-card panel open above the thing you had just pressed and pushed
        it, and the question after it, down the page. "What you just did" also
        read as a conclusion before the definition it concludes. They sit
        after the definition card now, where the reveal order and the reading
        order are the same: shrink h, commit, the definition, what it was
        worth, then the question. ux/reveals.py finds this class: a gate
        number that goes DOWN as you read down a component. */}
    {phase>=3&&(
    <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(196px, 100%), 1fr))",gap:"0.6rem",marginBottom:"0.9rem"}}>
      {[
        {icon:"🔍",col:pal.warm,head:"What you just did",
         body:<>You zoomed in on a curve until it had no bend left in it, and read the slope of what was there. That is the <strong style={{color:pal.warmT}}>method</strong>, and it works on every curve, not just this one.</>},
        {icon:"🌍",col:pal.sage,head:"What it was worth",
         body:<>Newton did exactly this, to every curve rather than one, and what came out of it holds up the whole of modern physics.</>},
      ].map(({icon,col,head,body})=>(
        <div key={head} style={{borderRadius:12,padding:"0.8rem 0.95rem",
          border:`2px solid ${col}`,background:dark?`${col}14`:`${col}08`}}>
          <div style={{display:"flex",alignItems:"center",gap:"0.45rem",marginBottom:"0.35rem"}}>
            <span style={{fontSize:"1.3rem"}}>{icon}</span>
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
              letterSpacing:"0.09em",textTransform:"uppercase",color:TXT(col, dark)}}>{head}</span>
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.65}}>{body}</div>
        </div>
      ))}
    </div>
    )}

    {/* The rule this question needs, f'(x) = 2x for f(x) = x², is
        established twice on screen above, in the tangent payoff panel and in
        the definition card, so the chain closes. */}
    {/* `trap`: the slide has just printed f(3)'s neighbour 9 all over the
        screen as a height, and 9 is one of the four options. */}
    {phase>=3&&<MCQ dark={dark} topic="Reading f′ at a point" flavour="trap"
      accent={pal.sage}
      coachTip="Two different machines, same input. One gives you a height, the other how steeply it is climbing."
      q={<>
        <div style={{display:"flex",flexWrap:"wrap",gap:"0.45rem",marginBottom:"0.55rem"}}>
          {["f(x) = x²","f′(x) = 2x","f′(1) = 2 ✓ (just measured)"].map(t=>(
            <span key={t} style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
              fontWeight:700,color:pal.ink2,padding:"0.3rem 0.75rem",borderRadius:999,
              border:`1.5px solid ${pal.bdr}`,background:pal.card}}>{t}</span>
          ))}
        </div>
        <div style={{fontSize:"1.3rem",fontWeight:700,color:pal.ink,lineHeight:1.5}}>
          So what is <b style={{color:pal.sageT}}>f′(3)</b>?
        </div>
      </>}
      options={["6","9","3","2"]}
      wrongNotes={[
        null,
        "9 is f(3), the HEIGHT of the curve there. f′ reports the steepness at that same x, which is a different question about the same point.",
        "3 is the input itself. Feed it to the rule f′(x) = 2x and it comes back as 2 × 3.",
        "2 is f′(1), the slope you measured a moment ago at x = 1. The slope of x² changes at every x, which is why f′ is a rule and not a number.",
      ]}
      correct={0}
      explanation={<>
        <ExSteps dark={dark} accent={pal.sage} steps={[
          <>f′(x) = 2x is a rule, not a single number, so feed it the x you want: f′(3) = <strong>6</strong>.</>,
          <>The curve is three times further out than where you measured, and it is exactly three times as steep.</>,
        ]}/>
        <ExNote dark={dark} accent={pal.warm} label="Why 9 was never the answer">
          <strong>9</strong> is f(3): that is the height, not the steepness. Confusing those two is the single
          most common slip in this whole subject.
        </ExNote>
      </>}
      takeaway={<>f and f′ answer different questions about the same x. f(3) tells you where the curve is, f′(3) tells you how fast it is climbing there, and they are almost never the same number.</>}
      hint="Two of the four options can be reached by putting x = 3 into one of the two rules on the chips above. Work out which of those rules the prime symbol in the question is actually pointing at."
      onAnswer={v=>{if(v){pi.clearWrong();setAns(true)}else{pi.bumpWrong("Nothing new needs differentiating here. The rule is already on the screen, and the question is asking you to use it rather than to find it.")}}}
    />}
    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.11)",
        border:`1.5px solid ${pal.sage}`,fontSize:"1.2rem",color:pal.ink,lineHeight:1.85}}>
        {/* This strip points forward rather than repeating the definition
            card two blocks up, and the sentence it lands on is the one the
            power rule needs in order not to start from nowhere. It points at
            the idea by name: "the next slide" tells the reader a position in
            a deck and nothing about what is coming. */}
        Every derivative here comes out of that one limit. Nobody works it through twice, though: shrink h by hand once and a pattern falls out of it, and that pattern is the power rule.
      </div>
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label="f′(x) = lim(h→0) [f(x+h)−f(x)]/h"/>
      <Next dark={dark} onClick={next} label="One rule for every power →"/>
    </motion.div>}
  </>
}

// Number words for the headcount card, which has to say "three copies" for
// the n the reader has actually picked rather than for a fixed example.
const COUNT=["zero","one","two","three","four","five"]
const CAP=["Zero","One","Two","Three","Four","Five"]

function Deriv_S2({next,dark}){
  const tally = useSlideTallies()
  const pal=P(dark)
  const[n,setN]=useState(2)
  // A SET, NOT ONE INDEX. These cards were an exclusive accordion, so
  // opening the next one unmounted the one just read. Rule: nothing on
  // the page disappears once it has been shown.
  const[picked,setPicked]=useState(()=>new Set())
  const togglePicked=k=>setPicked(p=>{const n=new Set(p); n.has(k)?n.delete(k):n.add(k); return n})
  // The probe draws the tangent to f at one draggable x, so the steepness of
  // the solid curve is measured rather than claimed in a caption.
  //
  // f' is hidden until the call is in. Drawing the dashed curve, its label,
  // the f' chip in the header and a readout box headed "height of f' here"
  // before anything has been moved answers the question the control exists to
  // settle, and dragging then confirms a fact instead of producing one. The
  // plot arrives as one solid curve with a tangent probe, n is dealt at 2
  // rather than chosen, and a reading is kept each time the probe is parked
  // and released. Three readings unlock the call, what shape those numbers
  // trace and whether that shape ever catches f again, and only the commit
  // draws f', through the three rings the reader left behind.
  const[xp,setXp]=useState(1.2)
  const[probed,setProbed]=useState(false)
  const[reads,setReads]=useState([])
  const[called,setCalled]=useState(false)
  const[hits,setHits]=useState([])
  const svgRef=useRef(null)
  const figK2 = useFigK(svgRef)
  const dragRef=useRef(false)
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",7000)},[])
  useEffect(()=>{if(reads.length===3)playSound("discover")},[reads.length])

  // ── graph ─────────────────────────────────────────────────────────────────
  const W=300, H=200
  const sx = v => 24+(v+0.3)/2.8*(W-34)
  const sy = v => H-18-(v/7)*(H-28)
  // Where the drawn curve ends for this n: the plot drops any point above
  // 6.5, so x^n = 6.3 is the last place the handle still has curve under it.
  const xMax = Math.min(2.3, Math.pow(6.3, 1/n))
  const toMathX = px => Math.max(0.15,Math.min(xMax,(px-24)/(W-34)*2.8-0.3))

  function readX(clientX){
    const el=svgRef.current; if(!el) return null
    const rect=el.getBoundingClientRect()
    return Math.round(toMathX((clientX-rect.left)*(W/rect.width))*100)/100
  }
  function probeFrom(clientX){
    const nx=readX(clientX); if(nx===null) return
    setXp(nx); setProbed(true)
  }
  // A reading is kept on release rather than while the finger moves: parking
  // the probe somewhere and letting go is a deliberate measurement, where
  // recording every pointermove would fill all three slots in one flick and
  // the reader would never have chosen where to look. Two stops closer than
  // 0.4 apart count as the same place, so the three readings really do span
  // the curve.
  function takeReading(nx){
    setReads(prev=>(prev.length>=3||prev.some(r=>Math.abs(r.x-nx)<0.4))?prev:[...prev,{x:nx,s:n*Math.pow(nx,n-1)}])
  }
  function pDown(e){ e.currentTarget.setPointerCapture(e.pointerId); dragRef.current=true; probeFrom(e.clientX) }
  function pMove(e){ if(dragRef.current) probeFrom(e.clientX) }
  function pUp(e){ if(!dragRef.current) return; dragRef.current=false; if(called) return; const nx=readX(e.clientX); if(nx!==null) takeReading(nx) }
  // The probe, from the keyboard. Dragging it is the only way this slide
  // produces its three readings, so without this it cannot be worked at all
  // without a pointer. Arrows walk the probe, and Enter or Space takes the
  // reading, which is what letting go of the pointer does.
  function probeKey(e){
    const step = e.shiftKey ? 0.25 : 0.05
    let next
    if(e.key==="ArrowRight"||e.key==="ArrowUp") next = xp + step
    else if(e.key==="ArrowLeft"||e.key==="ArrowDown") next = xp - step
    else if(e.key==="Home") next = 0.15
    else if(e.key==="End") next = xMax
    else if(e.key==="Enter"||e.key===" "){ e.preventDefault(); e.stopPropagation(); if(!called) takeReading(xp); return }
    else return
    e.preventDefault(); e.stopPropagation()
    setXp(Math.round(Math.max(0.15,Math.min(xMax,next))*100)/100); setProbed(true)
  }

  // The two curves have to be said out loud somewhere, and "x caret 2" is
  // not a thing anybody says. Powers one and two get their ordinary English
  // names, the rest get "to the power", and the derivative of x is the
  // constant 1 rather than one times x to the nothing.
  const pow=k=>k===0?"1":k===1?"x":k===2?"x squared":k===3?"x cubed":`x to the power ${k}`
  const fSaid=pow(n)
  const dfSaid=n===1?"the constant 1":`${n} times ${pow(n-1)}`
  const fAt  = Math.pow(xp,n)
  const dfAt = n*Math.pow(xp,n-1)
  // Tangent to f at xp, clipped to a short segment either side.
  const tdx=0.45
  const tanA={x:xp-tdx,y:fAt-dfAt*tdx}, tanB={x:xp+tdx,y:fAt+dfAt*tdx}

  const fPts = (()=>{const p=[];for(let i=0;i<100;i++){const xv=-0.2+i/99*2.6,yv=Math.pow(Math.max(0,xv),n);if(yv>6.5||yv<-0.2)continue;p.push(`${p.length===0?"M":"L"}${sx(xv).toFixed(1)},${sy(yv).toFixed(1)}`)}return p.join(" ")})()

  const dfPts = (()=>{const p=[];for(let i=0;i<100;i++){const xv=-0.2+i/99*2.6,yv=n>0?n*Math.pow(Math.max(0,xv),n-1):0;if(yv>6.5||yv<-0.3)continue;p.push(`${p.length===0?"M":"L"}${sx(xv).toFixed(1)},${sy(yv).toFixed(1)}`)}return p.join(" ")})()

  // ── patterns ──────────────────────────────────────────────────────────────
  const patterns=[
    {f:"x³",   df:"3x²",          col:pal.warm, note:"A cubic’s steepness is a quadratic"},
    {f:"x⁵",   df:"5x⁴",          col:pal.sage, note:"Degree five drops to degree four"},
    // These notes state what the case costs rather than cheering it. The
    // project bans the exclamation mark in prose.
    {f:"1/x",  df:"−1/x²",        col:pal.sand, note:"Rewrite it as x⁻¹ and n = −1 goes through untouched"},
    {f:"√x",   df:"1/(2√x)",      col:"#7050d0", note:"Rewrite it as x^(1/2) and n = 1/2 goes through untouched"},
    {f:"π",    df:"0",             col:"#c03060", note:"A constant has no steepness, which is the n = 0 case"},
  ]

  // The two calls the probe has to earn. The first is settled by the reader's
  // own three readings, each one exactly double its x, which is visible in
  // those numbers and not in x². The second is not settled by anything on
  // screen yet, and it is the one worth getting wrong: 2x runs ahead of x²
  // for a while and then loses, and almost nobody guesses where the two swap
  // over.
  const callRows=[
    { ask:<>Plot each reading as a height above its own x. What do the three make?</>,
      options:["A straight line through the origin, climbing 2 for every 1 across",
               "A second parabola, the same bowl shape but flatter",
               "A flat line: x² has one steepness and the tangent only slides along it",
               "A curve that sags, because the readings crowd together as x grows"],
      correct:0,
      notes:[
        null,
        "The readings are 2x, which is one x multiplied by a number, and that plots as a straight line. A parabola would need the reading to depend on x².",
        "The steepness changes all along x². Read it at x = 1 and at x = 3 and you get 2 and 6, which are not the same number.",
        "They spread out rather than crowd together: at x = 1, 2 and 3 the readings are 2, 4 and 6, the same gap every time.",
      ] },
    { ask:<>Both start at 0 at the origin. Past it, do the two ever read the same number again?</>,
      options:["No, the steepness stays ahead of the height for ever",
               "Yes, at x = 1",
               "Yes, at x = 2",
               "Yes, but past x = 3, off the right of this plot"],
      correct:2,
      notes:[
        "It is ahead for a while and not for ever. At x = 3 the steepness reads 6 and the height reads 9, so the height has already gone past it.",
        "At x = 1 the height is 1 and the steepness is 2, a whole unit apart. Set x² = 2x and solve it rather than reading the plot.",
        null,
        "Past x = 3 the gap is widening, not closing: 9 against 6, and the height pulls further ahead from there. The meeting happens before it.",
      ] },
  ]

  return <>
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:"One formula covers every exponent, negative and fractional ones included." },
    ]}/>
    {/* ── Notation card, before anything else ──────────────────────────── */}
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={pal.sand}>The Power Rule</SlideEyebrow>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(2rem,8.4vw,2.8rem)",fontWeight:800,
        color:pal.ink,lineHeight:1.15,letterSpacing:"-0.015em",marginBottom:"0.7rem"}}>
        Where does the 2 in 2x come from?
      </div>

      {/* THE SLIDE USED TO OPEN ON A NOTATION TABLE. Three spellings of
          the same idea, with their readings, before the reader had been
          asked anything or seen a single derivative: a glossary handed over
          to be remembered, which is the habit Simone wants rooted out of
          this project. The table is not gone, it has moved to the first
          place where the three spellings are actually looked at, directly
          under the rule that uses them. What opens the slide is the
          question the rule answers. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",color:pal.ink,
        lineHeight:1.7,marginBottom:"1rem"}}>
        The slope of a curve changes at every point, so it is not a number. It is a{" "}
        <b style={{color:pal.warmT}}>second curve</b>, one that reports the steepness of the
        first. For x² that second curve turns out to be something you could have guessed, and
        the reason is nothing more than counting.
      </div>
      {/* THE POWER RULE SLIDE HAS TO STATE THE POWER RULE. The hero used to
          read d/dx[xⁿ] = ? until `called`, and `called` is set by a two-row
          call that itself only appears after three probe readings. So the
          rule, the general form and the headcount card that explains WHY the
          n comes down were all invisible to anyone who had not dragged a
          probe three times and then guessed, on the slide whose eyebrow says
          THE POWER RULE. The call three blocks below is not about the
          statement, it is about what the three tangent readings are and
          where 2x stops outrunning x², and the probe has already shown the
          steepness for both. So the rule is teaching and reads as teaching;
          the call stays exactly as it was, as a check. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.9rem,8vw,2.6rem)",fontWeight:800,
        color:pal.ink,lineHeight:1.15,marginBottom:"0.35rem",textAlign:"center",
        letterSpacing:"-0.02em"}}>
        <>d/dx[x<motion.sup key={`a${n}`} initial={{scale:1.4}} animate={{scale:1}}
            transition={{type:"spring",stiffness:420,damping:17}}
            style={{display:"inline-block",color:pal.warmT}}>{n}</motion.sup>] ={" "}
          <motion.span key={`b${n}`} initial={{scale:1.3}} animate={{scale:1}}
            transition={{type:"spring",stiffness:420,damping:17}}
            style={{display:"inline-block",color:pal.warmT}}>{n}</motion.span>
          x<sup style={{color:pal.warmT}}>{n-1}</sup></>
      </div>
      <div style={{textAlign:"center",marginBottom:"0.7rem",lineHeight:1.5}}>
        <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
          color:pal.ink2,letterSpacing:"0.04em"}}>general form: </span>
        <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",
          fontSize:"1.3rem",fontWeight:800,color:pal.ink,letterSpacing:"0.02em"}}>
          d/dx[xⁿ] = n · xⁿ⁻¹
        </span>
      </div>

      {/* An exponent is a headcount: xⁿ is n copies of x multiplied, and
          nudging x nudges each copy in its turn. n nudges come back, each
          worth the other n−1 copies multiplied together. That is n·xⁿ⁻¹, and
          it names both numbers at once.
          This card used to be hardcoded to x³ while the formula directly
          above it starts at x² and follows the reader's own choice of n from
          the row of buttons below. So the first thing a reader saw was
          d/dx[x²] = 2x¹ with "x³ is three copies of x" underneath it, and
          picking n = 5 left the metaphor talking about a different function
          than the one on screen. It counts in n now, so the explanation is
          about the example in front of them.
          The two chips that used to sit under it, "bring it down" and "step
          it down", restated this card as a pair of instructions to remember.
          A reader who swaps them has nothing to catch the swap with, while a
          reader who has the headcount can rebuild both. They are gone. */}
      <div className="kaus-cardx" style={{borderRadius:12,padding:"1rem 1.15rem",marginBottom:"1rem",
        border:`2px solid ${pal.warm}`,background:dark?`${pal.warm}12`:`${pal.warm}07`}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
          letterSpacing:"0.1em",textTransform:"uppercase",color:pal.warmT,marginBottom:"0.4rem"}}>
          An exponent is a headcount
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,
          color:pal.ink,lineHeight:1.55,marginBottom:"0.5rem"}}>
          {n===1
            ? <>x is a single copy of x, so nudging x <i>is</i> the nudge.</>
            : <>x<sup>{n}</sup> is {COUNT[n]} copies of x multiplied together. Nudge x and every
               copy gets nudged, one at a time.</>}
        </div>
        {/* THE HEADCOUNT, COUNTED OUT. The card's whole argument is that an
            exponent is a number of copies and a nudge arrives at one copy
            at a time, which is a row of boxes and one of them marked. It
            follows the reader's own n, so the drawing is always about the
            function on screen rather than about x². */}
        <svg viewBox="0 0 330 72" role="img"
          aria-label={`x to the ${n} drawn as ${n} copies of x side by side, with the first copy marked as the nudged one and the rest left as they were`}
          style={{width:"100%",maxWidth:340,display:"block",margin:"0 auto 0.6rem"}}>
          {Array.from({length:n},(_,i)=>{
            /* The row shares the figure with the "×n turns" label on the
               right, which needs about ninety of the three hundred and
               thirty. At five copies and the full width the last box ran
               under the label. */
            const w = Math.min(46, (210 - (n-1)*9) / n)
            const x = 12 + i*(w+9)
            const first = i===0
            return <g key={i}>
              <rect x={x} y={12} width={w} height={40} rx={8}
                fill={first ? (dark?`${pal.warm}2e`:`${pal.warm}18`) : "none"}
                stroke={first ? pal.warm : pal.bdr} strokeWidth={first ? 2.5 : 1.8}/>
              <text x={x+w/2} y={38} textAnchor="middle" fontSize={18} fontWeight={800}
                fontFamily="'DM Mono',monospace"
                fill={first ? TXT(pal.warm, dark) : pal.ink2}>x</text>
              {first && <text x={x+w/2} y={66} textAnchor="middle" fontSize={17} fontWeight={800}
                fontFamily="'DM Mono',monospace" fill={TXT(pal.warm, dark)}>nudged</text>}
            </g>
          })}
          {n>1 && <text x={318} y={38} textAnchor="end" fontSize={17} fontWeight={800}
            fontFamily="'DM Mono',monospace" fill={pal.ink2}>×{n} turns</text>}
        </svg>
        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.72}}>
          {n===1
            ? <>The one nudge comes back at full size, so the rate is{" "}
                <b style={{color:pal.warmT}}>1</b>, and x⁰ is the 1 it is sitting on.</>
            : <>{CAP[n]} nudges come back, each worth what the other{" "}
                {n===2 ? "one multiplies" : `${COUNT[n-1]} multiply`} to:{" "}
                {COUNT[n]} of them, each the size of{" "}
                <b style={{color:pal.warmT}}>x<sup>{n-1}</sup></b>. There is your{" "}
                <b style={{color:pal.warmT}}>{n}</b> and your{" "}
                <b style={{color:pal.warmT}}>x<sup>{n-1}</sup></b>, and neither was remembered.</>}
        </div>
        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.72,marginTop:"0.55rem"}}>
          Then n = 1/2 turns up, and n = −3, where there are no copies to count and the formula
          holds anyway. That part took me a good deal longer to accept than the rule did, and
          it is paid for in three lines, as soon as the chain rule is on the table.
        </div>
      </div>
    </motion.div>

      {/* NOTATION AFTER THE REASON, NOT BETWEEN THE RULE AND IT.
          The three spellings used to sit directly under
          d/dx[xⁿ] = n·xⁿ⁻¹, which put a paragraph about how different
          books write the same symbol into the one gap where the reader is
          waiting to be told WHY the rule is true. The headcount argument
          runs straight on from the rule now, and the spellings land after
          it, where they are a detail about writing rather than an
          interruption of an argument. Simone, round 114: il dettaglio
          viene DOPO la spiegazione vera e sta in due righe. */}
      {/* The three spellings, where they are first needed: the line above
          is written one way and the readings below another, and a reader
          who has just met both at once has a reason to care which is which. */}
      {/* Notation explainer: the most important thing on this slide */}

    {/* ── Interactive graph ──────────────────────────────────────────────── */}
    {/* The heading states only what the reader is about to do something
        about. Naming the answer here, that the dashed curve is the steepness
        of the solid one, beside a plot that already carries the dashed curve,
        settles the thing they have to call below. */}
    <div style={{textAlign:"center",fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
      fontWeight:600,color:pal.ink,marginBottom:"0.5rem",lineHeight:1.5}}>
      {/* This caption lives above the plot and is shown once the call is
          made, which is the same moment the n buttons appear underneath it.
          Hardcoded to x², it went stale the first time a reader picked a
          different n: the plot drew x⁵ with "the steepness of x²" sitting
          over it. The three readings really were taken on x², so that
          sentence is kept for n = 2 and the achievement with it; any other n
          is drawn by the rule rather than measured, and says so. */}
      {called
        ?(n===2
          ?<>The steepness of x², measured three times and then drawn.</>
          :<>The steepness of x<sup>{n}</sup>, drawn by the same rule you just checked on x².</>)
        :<>x² gets steeper as you go right. Does that steepness have a shape of its own?</>}
    </div>
    <DoPill dark={dark} color={pal.sage} cue="↔">
      {called?"Drag the probe · pick n":"Park the probe, release to keep a reading"}
    </DoPill>
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.2}}
      style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",
        boxShadow:dark?"0 6px 32px rgba(0,0,0,0.5)":"0 6px 28px rgba(0,0,0,0.12)"}}>

      {/* Header: the dealt setting before the call, the n picker after it.
          Five exponents to play with is one too many while a single
          measurement is still being learned, so n is dealt at 2 until the call
          is in and the picker is the reward for making it.
          THE f' READOUT IS NOT WITHHELD WITH IT. It used to read "f' = ?"
          until the call, which protected nothing: d/dx[x²] = 2x¹ is set in
          display type further up this same slide, and the probe is here to
          show that the steepness has a SHAPE, which no formula on the page
          draws. A question mark over a number the slide has already printed
          only tells the reader the page is keeping secrets it has not got. */}
      <div style={{
        background:dark?"#1a1208":"#2a1a06",
        padding:"0.8rem 1.2rem",
        display:"flex",alignItems:"center",gap:"1rem",flexWrap:"wrap"}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
          letterSpacing:"0.08em",textTransform:"uppercase",
          color:"rgba(255,255,255,0.85)"}}>
          {called?"Pick n":"The deal"}
        </div>
        {called&&<div style={{display:"flex",gap:"0.4rem",flex:1}}>
          {[1,2,3,4,5].map(v=>(
            <motion.button key={v} whileTap={{scale:0.93}}
              onClick={()=>{setN(v);setXp(x=>Math.min(x,Math.min(2.3,Math.pow(6.3,1/v))))}}
              style={{flex:1,padding:"0.5rem 0",borderRadius:9,border:"none",
                cursor:"pointer",fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",
                fontWeight:800,transition:"all 0.18s",
                background:n===v?pal.warmF:"rgba(255,255,255,0.1)",
                color:TXT(n===v?"#fff":"rgba(255,255,255,0.65)", dark),
                boxShadow:n===v?`0 3px 12px ${pal.warm}66`:"none"}}>
              {v}
            </motion.button>
          ))}
        </div>}
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,
          whiteSpace:"nowrap",flex:called?"none":1}}>
          {/* This bar is dark in both themes, so the light-mode text accent
              was the wrong one of the pair: everything else on it is already
              a light-on-dark colour. Which TXT() then undid, because TXT maps
              a hue for the PAGE and the page here is the light one: it handed
              back #a24b17, measured 2.85:1 on this bar. The pair has no light
              member on a surface that is never light, so the hue stands as it
              is and reads 6.8:1. */}
          <span style={{color:"#e8905a"}}>f = x<sup>{n}</sup></span>
          <span style={{color:"rgba(255,255,255,0.5)"}}> · </span>
          <span style={{color:"#6fc9a8"}}>f′ = {n}x<sup>{n-1}</sup></span>
        </div>
      </div>

      {/* SVG */}
      <div style={{background:dark?"#110e06":"#fdf8f0"}}>
        {/* Deliberately not role="img": the transparent grab layer further
            down IS the slide's only control, and an image role would make
            it presentational and take the probe away from the keyboard.
            Its own label carries the picture instead. */}
        <svg ref={svgRef} viewBox={`0 0 ${W} ${H}`} width="100%"
          style={{display:"block",touchAction:"none"}}>
          {[0,1,2,3,4,5,6].map(y=>(
            <line key={y} x1={24} y1={sy(y)} x2={W-10} y2={sy(y)}
              stroke={dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.04)"} strokeWidth={1}/>
          ))}
          {[0,1,2].map(x=>(
            <line key={x} x1={sx(x)} y1={10} x2={sx(x)} y2={H-18}
              stroke={dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.04)"} strokeWidth={1}/>
          ))}
          <line x1={24} y1={sy(0)} x2={W-10} y2={sy(0)}
            stroke={dark?"#4a3a28":"#c8b090"} strokeWidth={1.5}/>
          <line x1={sx(0)} y1={10} x2={sx(0)} y2={H-18}
            stroke={dark?"#4a3a28":"#c8b090"} strokeWidth={1.5}/>
          {[0,1,2].map(x=>(
            <text {...FIG(dark)} key={x} x={sx(x)} y={H-4} fontSize={figPx(12.2, figK2, 12)} fontFamily="DM Mono"
              fill={dark?"#8a7a58":"#8a7a60"} textAnchor="middle">{x}</text>
          ))}
          {[1,2,3,4,5,6].map(y=>(
            <text {...FIG(dark)} key={y} x={20} y={sy(y)+4} fontSize={figPx(12.2, figK2, 12)} fontFamily="DM Mono"
              fill={dark?"#8a7a58":"#8a7a60"} textAnchor="end">{y}</text>
          ))}

          {/* f curve */}
          {fPts&&<path d={fPts} fill="none" stroke={pal.warm} strokeWidth={3}
            strokeLinecap="round"/>}

          {/* f' curve, dashed, drawn only once the call is in. */}
          {called&&dfPts&&<motion.path d={dfPts} fill="none" stroke={pal.sage} strokeWidth={2.5}
            strokeLinecap="round" strokeDasharray="8,4"
            initial={{opacity:0}} animate={{opacity:1}} transition={{duration:0.6}}/>}

          {/* The three readings kept before the call, as hollow rings. They
              were measured off the tangent, so seeing them land ON the dashed
              curve is the verdict: the reader plotted f' without knowing it.
              Only meaningful for the n they were taken at. */}
          {called&&n===2&&reads.map(r=>(
            <motion.circle key={r.x} cx={sx(r.x)} cy={sy(Math.min(r.s,6.6))} r={7} fill="none"
              stroke={pal.sage} strokeWidth={2.4}
              initial={{scale:0.2,opacity:0}} animate={{scale:1,opacity:1}}
              transition={{type:"spring",stiffness:300,damping:18,delay:0.25}}/>
          ))}

          {/* ── The probe: the tangent to f and, once f' is on screen, the
              point on it at the SAME x, both sage because they are the same
              number. Before the call the handle sits on f itself, so nothing
              on the plot marks a height not yet claimed. */}
          <line x1={sx(xp)} y1={10} x2={sx(xp)} y2={H-18}
            stroke={pal.sage} strokeWidth={1.2} strokeDasharray="4,4" opacity={0.55}/>
          <line x1={sx(tanA.x)} y1={sy(tanA.y)} x2={sx(tanB.x)} y2={sy(tanB.y)}
            stroke={pal.sage} strokeWidth={2.6} strokeLinecap="round"/>
          {!probed&&(
            <motion.circle initial={{r:13,opacity:0.7}} cx={sx(xp)} cy={sy(Math.min(fAt,6.6))} r={13} fill="none"
              stroke={pal.warm} strokeWidth={2}
              animate={{r:[13,22,13],opacity:[0.7,0,0.7]}}
              transition={{duration:1.8,repeat:Infinity,ease:"easeOut"}}/>
          )}
          <circle cx={sx(xp)} cy={sy(Math.min(fAt,6.6))} r={called?5.5:7.5} fill={pal.warm}
            stroke={dark?"#110e06":"#fdf8f0"} strokeWidth={2} style={{cursor:"grab"}}/>
          {called&&dfAt<=6.5&&<circle cx={sx(xp)} cy={sy(Math.min(dfAt,6.6))} r={8} fill={pal.sage}
            stroke="#fff" strokeWidth={2.2} style={{cursor:"grab"}}/>}
          {/* Past 6.5 the dashed curve itself is no longer drawn, so a dot
              pinned at the top of the frame would be claiming to sit on a
              curve that is not there. An arrow off the top says the same
              thing honestly. */}
          {called&&dfAt>6.5&&<text x={sx(xp)} y={sy(6.6)-4} fontSize={figPx(12.2, figK2, 15)} fontFamily="DM Mono"
            fill={TXT(pal.sage, dark)} fontWeight={800} textAnchor="middle">↑</text>}
          {/* The live reading the whole probe exists to produce, set above
              label size so it carries the weight the axis under it has. */}
          <text {...FIG(dark)} x={sx(xp)} y={H-26} fontSize={figPx(12.2, figK2, 17)} fontFamily="DM Mono"
            fill={TXT(pal.sage, dark)} fontWeight={700} textAnchor="middle">x={xp.toFixed(2)}</text>

          {/* Transparent grab layer so the whole plot drags the probe */}
          <rect x={24} y={10} width={W-34} height={H-28} fill="transparent"
            style={{cursor:"ew-resize",touchAction:"none"}}
            tabIndex={0} role="slider" onKeyDown={probeKey}
            aria-label={`The probe along the curve. Arrow keys move it, Enter takes the reading. The plot draws f equals ${fSaid} as ${n===1?"a solid orange straight line":"a solid orange curve"} rising from the origin${called?`, and its derivative, ${dfSaid}, as ${n===1?"a flat dashed green line sitting at height 1":"a dashed green curve beside it"}`:""}, with a green tangent line resting on the orange graph where the probe stands${called?", and a green dot on the dashed one at the same x, directly above or below it":""}.${called&&n===2&&reads.length?` The ${reads.length===1?"single reading":`${reads.length} readings`} taken before the call ${reads.length===1?"is":"are"} still marked as hollow rings, and ${reads.length===1?"it sits":"they sit"} on the dashed graph.`:""}`}
            aria-valuemin={0.15} aria-valuemax={xMax} aria-valuenow={xp}
            aria-valuetext={`x = ${xp.toFixed(2)}`}
            onPointerDown={pDown} onPointerMove={pMove} onPointerUp={pUp}/>

          {/* Labels */}
          <text x={W-14} y={20} fontSize={figPx(12.2, figK2, 13)} fontFamily="Fraunces,serif"
            fill={TXT(pal.warm, dark)} fontWeight={700} textAnchor="end">
            f = x{n===1?"":n===2?"²":n===3?"³":n===4?"⁴":"⁵"}
          </text>
          {called&&<text x={W-14} y={36} fontSize={figPx(12.2, figK2, 13)} fontFamily="Fraunces,serif"
            fill={TXT(pal.sage, dark)} fontWeight={700} textAnchor="end">
            f′ = {n}x{n-1===0?"⁰≡1":n-1===1?"":n-1===2?"²":n-1===3?"³":"⁴"}
          </text>}
        </svg>
      </div>

      {/* One number, two places to see it: the steepness of the solid curve
          and the height of the dashed one. It recomputes while the probe is
          dragged, so the identity is watched rather than announced. Before
          the call there is one box, the steepness the tangent is showing,
          plus the three slots the readings fill. Naming f' and printing its
          height before anything has been claimed gives the whole discovery
          away in a grey label. The second box arrives with f' itself, and the
          two then reading the same figure at every x is the thing the reader
          predicted. */}
      <div style={{padding:"0.7rem 1.1rem",background:dark?"rgba(0,0,0,0.25)":"rgba(255,255,255,0.8)",
        borderTop:`1px solid ${dark?"rgba(255,255,255,0.05)":"rgba(0,0,0,0.05)"}`}}>
        <div style={{display:"grid",gridTemplateColumns:called?"1fr 1fr":"1fr",gap:"0.55rem"}}>
          {(called?[{lab:"steepness of f here"},{lab:"height of f′ here"}]:[{lab:`steepness of f at x = ${xp.toFixed(2)}`}]).map(({lab},i)=>(
            <div key={i} style={{borderRadius:12,padding:"0.5rem 0.6rem",textAlign:"center",
              border:`2px solid ${pal.sage}`,background:dark?`${pal.sage}16`:`${pal.sage}0a`}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",color:pal.ink2}}>{lab}</div>
              <motion.div key={`${dfAt}-${i}`} initial={{scale:1.25}} animate={{scale:1}}
                transition={{type:"spring",stiffness:420,damping:17}}
                style={{fontFamily:"'DM Mono',monospace",fontSize:"1.7rem",fontWeight:800,
                  color:pal.sageT,lineHeight:1.2}}>
                {dfAt.toFixed(2)}
              </motion.div>
            </div>
          ))}
        </div>
        {!called&&<div style={{marginTop:"0.55rem"}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
            letterSpacing:"0.12em",textTransform:"uppercase",color:pal.ink2,marginBottom:"0.35rem"}}>
            Readings kept · {reads.length} of 3
          </div>
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:"0.4rem"}}>
            {[0,1,2].map(i=>{
              const r=reads[i]
              return <div key={i} style={{borderRadius:12,padding:"0.35rem 0.2rem",textAlign:"center",
                /* These slots wear sage: every number in them is measured off
                   the sage tangent and is redrawn as a sage ring the moment
                   the call goes in. Warm on this plot is the colour of f
                   itself. */
                border:r?`2px solid ${pal.sage}`:`2px dashed ${pal.bdr}`,
                background:r?(dark?`${pal.sage}16`:`${pal.sage}0a`):"transparent"}}>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",color:pal.ink2}}>
                  {r?`x = ${r.x.toFixed(2)}`:"empty"}
                </div>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:800,
                  color:TXT(r?pal.sageT:pal.ink2, dark),opacity:r?1:0.7,lineHeight:1.3}}>
                  {r?r.s.toFixed(2):"·"}
                </div>
              </div>
            })}
          </div>
        </div>}
      </div>

      {/* The insight names f' outright, which is the first call word for
          word, so it waits for the call like everything else. */}
      {called&&<motion.div key={n} initial={{opacity:0,y:4}} animate={{opacity:1,y:0}}
        style={{padding:"0.8rem 1.2rem",
          background:dark?"rgba(0,0,0,0.2)":"rgba(255,255,255,0.9)",
          borderTop:`1px solid ${dark?"rgba(255,255,255,0.05)":"rgba(0,0,0,0.05)"}`,
          fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.75}}>
        {n===1&&<>f=x is a straight line, slope always 1. f′={" "}<strong style={{color:pal.sageT}}>1</strong>, a flat constant line. The power rule: 1·x⁰ = 1.</>}
        {/* This line says the thing neither the call nor the chain under it
            says: why n=2 is the odd one out among the five on offer. */}
        {n===2&&<>f=x² is the case you measured. f′=<strong style={{color:pal.sageT}}>2x</strong>: double the x and you double the steepness, and of the five exponents here this is the only one whose steepness grows in a straight line.</>}
        {n===3&&<>f=x³ has an inflection. f′=<strong style={{color:pal.sageT}}>3x²</strong>, never negative, touching zero at x=0. The slope can slow but never reverses.</>}
        {/* This plot only draws x ≥ 0, so these two lines describe what is
            actually on screen, the dashed curve crossing the solid one,
            rather than what x⁴ and x⁵ do for negative x. */}
        {n===4&&<>f=x⁴ is flatter than flat near zero, then climbs out of sight. f′=<strong style={{color:pal.sageT}}>4x³</strong>. Park the probe below x=1 and the steepness is under 4; move it past x=1.5 and it is already above 13.</>}
        {n===5&&<>f=x⁵ is the steepest here by a distance. f′=<strong style={{color:pal.sageT}}>5x⁴</strong>. Park the probe on x=1 and the height is 1 while the steepness is 5; by x=1.4 the steepness is past 19.</>}
      </motion.div>}
    </motion.div>

    {/* The gate cannot appear until three readings exist, so the question is
        always asked of somebody holding the evidence for it. */}
    {reads.length===3&&<CallIt dark={dark} accent={pal.sage} rows={callRows} committed={called}
      cta="Commit and draw it"
      onCommit={h=>{setHits(h);setCalled(true);tally.mark("callit", h.every(Boolean), true);playSound(h.every(Boolean)?"discover":"wrong")}}/>}
    {called&&<motion.div initial={{opacity:0,y:10}} animate={{opacity:1,y:0}}
      className="kaus-cardx" style={{borderRadius:12,padding:"1rem 1.15rem",marginBottom:"1rem",
        border:`2px solid ${pal.sage}`,background:dark?`${pal.sage}12`:`${pal.sage}07`}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
        letterSpacing:"0.12em",textTransform:"uppercase",color:pal.sageT,marginBottom:"0.45rem"}}>
        {hits.every(Boolean)?"Both calls stand":hits.some(Boolean)?"One of the two stands":"Neither call stands"}
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,
        color:pal.ink,lineHeight:1.55,marginBottom:"0.5rem"}}>
        Not one of those three numbers was a value of x². Each was a point on a second curve, and you
        measured three of them before anything drew it.
      </div>
      <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.72}}>
        Every number you kept came off the tangent, so every one is a steepness. Plotted as heights
        they are the dashed line, which is why the two boxes under the plot now agree wherever you
        drag. And the picture settles the second call:{" "}
        <strong style={{color:pal.sageT}}>2x</strong> outruns{" "}
        <strong style={{color:pal.sageT}}>x²</strong> only below x = 2. At 2 both read 4, and after
        it the curve is taller than it is steep for good.
      </div>
    </motion.div>}

    {/* ── Pattern chips ─────────────────────────────────────────────────── */}
    <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,fontWeight:600,
      marginBottom:"0.5rem",lineHeight:1.55}}>
      Every one of these is the same rule with a different n.
    </div>
    <DoPill dark={dark} color={pal.sand} cue="▾" center={false}>Tap a case</DoPill>
    <div style={{display:"flex",flexDirection:"column",gap:"0.4rem",marginBottom:"0.9rem"}}>
      {/* A CARD THAT OPENS ON CLICK AND ON NOTHING ELSE is a card a keyboard
          cannot open, and these five are where the slide's claim, that one
          formula covers every n, is actually checked. Same shape this project
          already uses for its other openable cards: the role, a stop in the
          tab order, Enter and Space, and a name saying which case it is.
          The comment lives OUT here: inside a map callback's parenthesised
          return it would be a second child and the build dies. */}
      {patterns.map(({f,df,col,note},i)=>(
        <motion.div key={f} initial={{opacity:0,x:-10}} animate={{opacity:1,x:0}}
          transition={{delay:0.04*i}}
          role="button" tabIndex={0} aria-expanded={picked.has(i)}
          aria-label={`${f}: open what the rule does to it`}
          onKeyDown={e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();e.stopPropagation();e.currentTarget.click()}}}
          onClick={()=>{
            const opening = !picked.has(i)
            togglePicked(i)
            // The slide's claim is that one formula covers all five. Pi says,
            // at the moment each case is opened, what n is and why the case
            // that looks like an exception is not one.
            if(opening) coachSay(i>=2?"exploring":"idle",
              f==="x³"  ? "n = 3. Bring the 3 down in front, knock the exponent down by one. Nothing else happens."
              : f==="x⁵"  ? "n = 5, same two moves. Notice the answer is one degree lower, which is true of every polynomial you will ever differentiate."
              : f==="1/x" ? "This looks like a different kind of object, but write it x to the minus one and n = −1 walks through the same rule untouched. Nothing special happened."
              : f==="√x"  ? "A root is a fractional power, so n = one half, and the rule does not care that n is not a whole number."
              :             "n = 0. The rule hands you zero, and it is right: a constant has no steepness anywhere.")
          }}
          style={{borderRadius:12,cursor:"pointer",overflow:"hidden",
            border:`2px solid ${picked.has(i)?col:pal.bdr}`,
            background:picked.has(i)?dark?`${col}18`:`${col}09`:"transparent",
            transition:"all 0.2s"}}>
          <div style={{padding:"0.65rem 1rem",
            display:"flex",justifyContent:"space-between",alignItems:"center"}}>
            <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
              color:pal.ink,fontWeight:600}}>{f}</span>
            <div style={{display:"flex",alignItems:"center",gap:"0.8rem"}}>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",
                color:TXT(col, dark),fontWeight:700}}>→ {df}</span>
              <span style={{color:pal.ink2,fontSize:"0.93rem"}}>{picked.has(i)?"▲":"▼"}</span>
            </div>
          </div>
          {picked.has(i)&&(
            <motion.div initial={{opacity:0,y:-4}} animate={{opacity:1,y:0}}
              style={{padding:"0.5rem 1rem 0.75rem",
                borderTop:`1px solid ${col}33`,
                fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
                color:pal.ink2,lineHeight:1.7}}>
              {note}. Power rule: n·x^(n−1), same formula, different n.
            </motion.div>
          )}
        </motion.div>
      ))}
    </div>

    {/* Every polynomial is a sum of power terms: differentiate each one and
        add the results. That is the rule that makes the power rule useful on
        anything longer than a monomial, so it is taught here, before it is
        needed, rather than appearing only inside the box that renders AFTER
        the question below is already answered. */}
    <div className="kaus-cardx" style={{borderRadius:12,padding:"1rem 1.15rem",marginBottom:"1rem",
      border:`2px solid ${pal.sage}`,background:dark?`${pal.sage}12`:`${pal.sage}07`}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
        letterSpacing:"0.1em",textTransform:"uppercase",color:pal.sageT,marginBottom:"0.4rem"}}>
        Why one rule covers every polynomial
      </div>
      <div className="kaus-nowrap-wide" style={{textAlign:"center",fontFamily:"'Fraunces',serif",fontSize:"clamp(1.5rem,7.3vw,2rem)",
        fontWeight:800,color:pal.sageT,lineHeight:1.25,letterSpacing:"-0.02em",
        marginBottom:"0.6rem"}}>
        (a·f + b·g)′ = a·f′ + b·g′
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,
        color:pal.ink,lineHeight:1.55,marginBottom:"0.55rem"}}>
        Differentiation splits across plus signs, and constants ride along untouched.
      </div>
      <div style={{fontSize:"1.3rem",fontWeight:600,color:pal.ink,lineHeight:1.72,marginBottom:"0.65rem"}}>
        This one really is close to a definition rather than a discovery: the difference quotient
        of a sum is the sum of the difference quotients, and limits of sums add. So <strong style={{color:pal.warmT}}>a polynomial is
        never one problem, it is a list of independent little ones</strong>.
      </div>
      <div style={{borderRadius:12,padding:"0.7rem 0.9rem",
        background:dark?"rgba(0,0,0,0.2)":"rgba(255,255,255,0.65)",
        border:`1.5px solid ${pal.sage}55`}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",color:pal.ink,
          fontWeight:700,lineHeight:1.7}}>
          d/dx[4x³ − 7x + 9] = <span style={{color:pal.sageT}}>12x²</span> − <span style={{color:pal.sageT}}>7</span> + <span style={{color:pal.sageT}}>0</span>
        </div>
        <div style={{fontSize:"1.2rem",fontWeight:600,color:pal.ink,lineHeight:1.6,marginTop:"0.35rem"}}>
          The lone 9 differentiates to 0, since a constant has no steepness. That is the power
          rule with n = 0 too: 9x⁰ gives 0·9x⁻¹.
        </div>
      </div>
      {/* The limit of this rule, stated as a fact about the rule. Naming a
          slide by position tells the reader where they are in a deck rather
          than what is true, and promising them the payoff of a slide they
          have not reached spends it before they get there. */}
      <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.72,marginTop:"0.6rem"}}>
        It does <em>not</em> extend to products or quotients: each of those needs a rule of its
        own.
      </div>
    </div>

    {/* This slide used to close on a question that asked the reader to use,
        once more and alone, what the slide had just finished teaching. The
        reading ends when the reading is finished; Practice is where it is
        tested. The closing line kept that question's answer, "7x⁶.", as its
        first word, so the box opened by answering something nobody had been
        asked. */}
    {called&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.11)",
        border:`1.5px solid ${pal.sage}`,fontSize:"1.2rem",color:pal.ink,lineHeight:1.85}}>
        Every polynomial is just a sum of power terms: differentiate each one with this rule, then add the results.
      </div>
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label="d/dx[xⁿ] = n·xⁿ⁻¹ for every real n, wherever xⁿ lives: x ≠ 0 for negative n, x > 0 for fractional"/>
      <Next dark={dark} onClick={next} label="Three spellings, one idea →"/>
    </motion.div>}
  </>
}

function Deriv_S2B({next, dark}) {
  const pal=P(dark)
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  return <>
    <SlideIntro dark={dark} beats={[
      {mood:"idle",eyebrow:"Coach Pi",
       text:"Three ways to spell one idea, because three people got there first and none of them agreed on the handwriting."},
    ]}/>
    <SlideEyebrow dark={dark} color={pal.sage}>Three spellings, one idea</SlideEyebrow>
      <div style={{borderRadius:16,overflow:"hidden",marginBottom:"1rem",
        boxShadow:dark?"0 6px 32px rgba(0,0,0,0.5)":"0 6px 28px rgba(0,0,0,0.12)"}}>
        <div className="kaus-cardx" style={{
          background:dark
            ?"linear-gradient(135deg,#1a1208,#362010)"
            :"linear-gradient(135deg,#7a3010,#c05020)",
          padding:"1rem 1.3rem"}}>
          {/* THE SLIDE SAID ITS OWN NAME TWICE, once as the eyebrow and
              again as the first line inside this card, four words apart and
              word for word. It is gone rather than rewritten: the eyebrow is
              the title, the three rows say themselves, and the sentence under
              them already makes the point that all three mean the same thing.
              A line that repeats the line above it is not a line. */}
          <div style={{display:"flex",gap:"1.5rem",flexWrap:"wrap",alignItems:"flex-start"}}>
            {[
              {sym:"d/dx[…]",  desc:"“differentiate with respect to x”"},
              {sym:"f′(x)",    desc:"“f prime of x”, same thing"},
              {sym:"dy/dx",    desc:"“rate of change of y per unit x”"},
            ].map(({sym,desc})=>(
              <div key={sym}>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",
                  color:"#fff",fontWeight:700,marginBottom:"0.2rem"}}>{sym}</div>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
                  color:"rgba(255,255,255,0.8)",lineHeight:1.45}}>{desc}</div>
              </div>
            ))}
          </div>
        </div>
        {/* THE CARD LISTED THREE SPELLINGS AND SAID THEY WERE THE SAME, which
            is true and is not what the reader is thinking. Having just been
            shown a derivative built out of rise over run, they are looking at
            dy/dx and wondering whether the d's cancel, because it is written
            exactly like a fraction and nobody ever says whether it is one.
            That question has a good answer, and the answer is a piece of
            history rather than a rule: Leibniz wrote it in two storeys so
            that it would keep saying where it came from. So the card answers
            it instead of leaving the reader to decide on their own and get
            it wrong later, in the chain rule, where the notation looks like
            it is giving permission to cancel. */}
        <div style={{background:dark?"rgba(100,50,10,0.15)":"rgba(255,240,225,0.95)",
          padding:"0.8rem 1.3rem",borderTop:"1px solid rgba(200,100,20,0.2)",
          fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.8}}>
          All three mean the same thing, and all three turn up in textbooks, so use whichever
          one is clearest at the time.
        </div>
        <div style={{background:dark?"rgba(100,50,10,0.15)":"rgba(255,240,225,0.95)",
          padding:"0 1.3rem 0.95rem",
          fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.8}}>
          <b style={{color:pal.warmT}}>And the question everybody has about the third one:
          no, dy/dx is not a fraction.</b> There is no number called d, and the two of them do
          not cancel. It is a single symbol that has been written in two storeys on purpose,
          because it is remembering where it came from: <b style={{color:pal.sageT}}>rise over
          run</b>, with the run shrunk to nothing. Leibniz chose the d for <i>difference</i>.
        </div>
        {/* "That is why it will keep behaving like a fraction for the rest
            of calculus" stood here, and the next slide spends a whole card
            on exactly that, where it is load-bearing: Leibniz chose the
            notation so the du would look like it cancels. A promise made
            twice, one slide apart, is made once now, where it pays. */}
      </div>
    <Next dark={dark} onClick={next} label="Products, quotients, nests →"/>
  </>
}

function Deriv_S3({next,dark}){
  // On a 320px phone this frame lands on a card narrow enough that its
  // labels fell under the 11.5px readability floor. figPx asks for a size
  // ON SCREEN, so figPx's own max(base, ...) holds every wider reading
  // exactly where it was and only the narrow phone grows the type; every
  // label in the figure grows by the same factor, so the hierarchy the
  // drawing already had is the hierarchy it keeps.
  const figRef = useRef(null), figK = useFigK(figRef)
  const pal=P(dark)
  // See the note beside this slide’s closing question.
  const [walked, setWalked] = useState(false)
  // A SET, NOT ONE INDEX. These cards were an exclusive accordion, so
  // opening the next one unmounted the one just read. Rule: nothing on
  // the page disappears once it has been shown.
  const[picked,setPicked]=useState(()=>new Set())
  // Which shape the reader assigns to each of the three expressions; see
  // the note on that card.
  const[shapePick,setShapePick]=useState({})
  const togglePicked=k=>setPicked(p=>{const n=new Set(p); n.has(k)?n.delete(k):n.add(k); return n})
  const[ans,setAns]=useState(null)
  const ok=ans
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",7000)},[])

  const rules=[
    {
      key:"product",col:"#c06020",
      label:"Product rule",
      formula:"(fg)′ = f′g + fg′",
      mnemonic:"Each part takes a turn differentiating while the other stands still.",
      ex:"d/dx[x²·sin x]",
      steps:["f = x²   →   f′ = 2x","g = sin x   →   g′ = cos x","= 2x·sin x  +  x²·cos x"],
      why:[
        "Nudge both at once and expand: (f+Δf)(g+Δg) − fg = f·Δg + g·Δf + Δf·Δg.",
        "Now divide by Δx, which is the step that sorts them: the first two become f·(Δg/Δx) and g·(Δf/Δx), heading for f·g′ and g·f′.",
        "The third is (Δf/Δx)·Δg, a finite slope times a vanishing nudge, so it goes to zero. Two terms survive the division, and that is why there are two.",
      ],
    },
    {
      key:"quotient",col:pal.sage,
      label:"Quotient rule",
      formula:"(f/g)′ = (f′g − fg′) / g²",
      // The mnemonic points at the load-bearing idea in `why` below: this is
      // the product rule with one factor underneath, which is why one of the
      // two terms arrives negative. A chant encodes the formula without
      // saying anything about it, so a reader who mis-chants it has nothing
      // to check against.
      mnemonic:"The same turn-taking as the product rule, except one of the two is underneath, so its turn comes back negative.",
      ex:"d/dx[sin x / x²]",
      steps:["f = sin x   →   f′ = cos x","g = x²   →   g′ = 2x","= (x²·cos x  −  sin x·2x) / x⁴"],
      // The minus sign has a plain cause: g sits underneath, so anything g
      // gains pushes the quotient down.
      why:[
        "The minus is there because g sits underneath, so growth in g makes the quotient smaller.",
        "And once you have the chain rule below, you never need to store this one: write f/g as f·g⁻¹ (wherever g ≠ 0), and product plus chain give f′·g⁻¹ − f·g⁻²·g′, which over a common denominator is (f′g − fg′)/g².",
        "The square underneath is not a convention either: it is the g⁻² the chain rule produced.",
      ],
    },
    {
      key:"chain",col:"#7050d0",
      label:"Chain rule",
      formula:"d/dx[f(g(x))] = f′(g(x)) · g′(x)",
      mnemonic:"Derivative of the outer (leaving inner alone), times derivative of the inner.",
      ex:"d/dx[sin(x²)]",
      steps:["Outer: sin(·)   →   cos(·)","Inner: x²   →   2x","= cos(x²) · 2x"],
      // This carries the mechanism rather than a claim about the rule's
      // standing. The gear card above makes the same point, and an "always"
      // is not something the module can back.
      why:[
        "Two gears in series, and here is why they multiply. Write the quotient with u in the middle: Δy/Δx = (Δy/Δu)·(Δu/Δx).",
        "That is an identity, not calculus, because Δu is one number and genuinely cancels, as long as it is not zero.",
        "An inner function that stands still for a moment makes it zero, and tidying that one case up is where the real proof spends most of its effort.",
        "Now let Δx go to zero; Δu goes with it, and the two quotients become dy/du and du/dx. That is where the product of two rates comes from, and it is why the answer carries one factor per layer: two gears, two factors.",
      ],
    },
  ]


  // Pi watched this question in silence before. A miss now brings a real
  // hand on the first attempt, because a second blind guess teaches nothing.
  const pi = useCoachCompanion({ dark, wrongThreshold: 1 })

  return <>
    <CoachTakeover {...pi.takeoverProps}/>
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:"Spot how the pieces are combined, and the right rule picks itself." },
    ]}/>
    {/* Header: three formulas on a dark background */}
    {/* A route: one beat at a time, the way on says where it goes, and
        nothing the reader has not reached yet sits below them. */}
    <Path stack dark={dark} col={pal.warm} beats={[
      {node:<>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={pal.sand}>Differentiation Rules</SlideEyebrow>

      {/* The slide's real object is the SHAPE of the combination, so the
          three shapes are the hero, colour matched to the three rule cards
          below. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(2rem,8.4vw,2.8rem)",fontWeight:800,
        color:pal.ink,lineHeight:1.15,letterSpacing:"-0.015em",marginBottom:"0.5rem"}}>
        Look at how the two pieces are stuck together.
      </div>
      {/* THE THREAD: opens from what the last slide left behind. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.24rem,4vw,1.34rem)",
        fontWeight:500,color:pal.ink,lineHeight:1.6,
        marginTop:"0.75rem",marginBottom:"1rem",
        padding:"0.85rem 1rem",borderRadius:14,
        borderLeft:`5px solid ${pal.sand}`,
        background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>
        One rule now handles every power of x, which sounds like a lot until you look at what
        real functions are made of. They are almost never a bare power: they are{" "}
        <b style={{color:pal.sandT}}>two things stuck together</b>.
        {/* "and how they are stuck decides everything" closed this, which is
            the heading above it ("Look at how the two pieces are stuck
            together"), the line over the sorting question below it ("that
            alone decides which rule you reach for") and Pi's own line on
            this slide. Four times before the reader sorts anything. */}
      </div>
      {/* minmax(0, 1fr), and the glyph set fluid with it. A bare 1fr track
          will not shrink under its widest unbreakable content, and
          "f(g(x))" at 1.9rem is 81 pixels, so three of them plus the gaps
          ran 40 pixels past a 320-wide screen and pushed the page
          sideways. Both numbers below are unchanged at every width that
          already fitted. */}
      <div style={{display:"grid",gridTemplateColumns:"repeat(3, minmax(0, 1fr))",gap:"0.5rem",marginBottom:"0.9rem"}}>
        {[
          {col:"#c06020",glyph:"f · g",word:"multiplied"},
          {col:pal.sage,glyph:"f / g",word:"divided"},
          {col:"#7050d0",glyph:"f(g(x))",word:"nested"},
        ].map(({col,glyph,word})=>(
          <div key={word} style={{borderRadius:12,padding:"0.7rem 0.4rem",textAlign:"center",
            border:`2px solid ${col}`,background:dark?`${col}16`:`${col}09`}}>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.35rem, 5.4vw, 1.9rem)",fontWeight:800,
              color:TXT(col, dark),lineHeight:1.15}}>{glyph}</div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
              letterSpacing:"0.08em",textTransform:"uppercase",color:TXT(col, dark)}}>{word}</div>
          </div>
        ))}
      </div>

      {/* THE SLIDE NAMED THE THREE SHAPES AND THEN EXPLAINED THEIR THREE
          RULES, three hundred words before the reader did anything. But
          reading which shape an expression is IS the skill: once you see
          that sin(x²+1) is one function inside another, the chain rule is
          the only candidate. So the three shapes above are immediately put
          to work on three expressions, cold, and the rules below are then
          read by somebody who already knows which of them they need. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
        lineHeight:1.72,marginBottom:"0.6rem"}}>
        Before any rule: which of those three shapes is each of these?
      </div>
      <div style={{display:"flex",flexDirection:"column",gap:"0.5rem",marginBottom:"1rem"}}>
        {[
          {ex:"(x² + 1) · sin x", kind:"multiplied", col:"#c06020",
           why:"Two whole functions stuck together with a times sign: the product rule."},
          {ex:"sin(x² + 1)", kind:"nested", col:"#7050d0",
           why:"One function sitting inside another, brackets and all: the chain rule."},
          {ex:"x² / sin x", kind:"divided", col:pal.sage,
           why:"One function over another: the quotient rule, or the product rule with a negative power."},
        ].map(({ex,kind,col,why})=>{
          const mine=shapePick[ex], settled=mine===kind
          return(
            <div key={ex} style={{borderRadius:12,padding:"0.7rem 0.9rem",
              border:`2px solid ${settled?col:pal.bdr}`,
              background:settled?(dark?`${col}14`:`${col}09`)
                :(dark?"rgba(255,255,255,0.03)":"rgba(0,0,0,0.02)"),
              transition:"border-color 0.3s,background 0.3s"}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.4rem",fontWeight:800,
                color:TXT(settled?col:pal.ink, dark),marginBottom:"0.45rem"}}>{ex}</div>
              {/* THREE ROWS OF THE SAME THREE BUTTONS. By tab alone they are
                  "multiplied, divided, nested" three times over, with
                  nothing saying which expression is being shaped: the
                  expression is directly above each row, which settles it on
                  screen and nowhere else. The row of buttons is named after
                  it below, and nothing visible changes. */}
              {settled ? (
                <motion.div initial={{opacity:0,y:4}} animate={{opacity:1,y:0}}
                  style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
                    lineHeight:1.6}}>
                  <b style={{color:TXT(col, dark),textTransform:"uppercase",
                    fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",
                    letterSpacing:"0.08em"}}>{kind}</b>, {why}
                </motion.div>
              ) : (
                <div role="group" aria-label={`the shape of ${ex}`}
                  style={{display:"flex",gap:"0.35rem",flexWrap:"wrap"}}>
                  {["multiplied","divided","nested"].map(k=>{
                    const wrong=mine===k
                    return(
                      <motion.button key={k}
                        onClick={()=>{setShapePick(r=>({...r,[ex]:k}))
                          if(k===kind){pi.clearWrong()}else{pi.bumpWrong("Read the expression out loud. Is one function inside the brackets of another, or are two separate functions joined by a times or a divide?")}
                        }}
                        animate={wrong?{x:[0,-6,6,-4,4,0]}:{x:0}}
                        transition={{x:{duration:0.4}}}
                        whileHover={{y:-1}} whileTap={{scale:0.96}}
                        style={{padding:"0.4rem 0.8rem",borderRadius:9,cursor:"pointer",
                          fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
                          textTransform:"uppercase",letterSpacing:"0.06em",
                          border:`1.5px solid ${wrong?"#A32D2D":pal.bdr}`,
                          background:wrong?(dark?"rgba(163,45,45,0.2)":"rgba(163,45,45,0.1)")
                            :(dark?"rgba(255,255,255,0.05)":"#fff"),
                          color:TXT(wrong?"#A32D2D":pal.ink, dark)}}>{k}</motion.button>
                    )
                  })}
                </div>
              )}
            </div>
          )
        })}
      </div>

      <div style={{display:"flex",flexDirection:"column",gap:"0.55rem",marginBottom:"1rem"}}>
        {[
          {col:"#c06020",label:"Product rule",
           hook:"Leibniz, 1675: two quantities growing at once, each contribution tracked separately."},
          {col:pal.sage,label:"Quotient rule",
           hook:"Most people re-derive it from the product rule. The logic is easier to hold than the formula."},
          {col:"#7050d0",label:"Chain rule",
           hook:"The most used rule in calculus. Every neural network, every physics simulation, every signal has one inside."},
        ].map(({col,label,hook})=>(
          <div key={label} className="kaus-cardx" style={{
            borderRadius:12,padding:"0.85rem 1.1rem",
            border:`2px solid ${col}33`,
            background:dark?`${col}0e`:`${col}07`,
            display:"flex",gap:"1rem",alignItems:"flex-start"}}>
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
              color:TXT(col, dark),fontWeight:800,minWidth:100,flexShrink:0,paddingTop:"0.2rem",
              letterSpacing:"0.02em"}}>{label}</span>
            <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
              color:pal.ink,lineHeight:1.65}}>{hook}</span>
          </div>
        ))}
      </div>
      {/* The chain rule is the one rule here that genuinely needs a reason:
          the others read off a shape, this one composes two rates. The
          framing below is what makes it inevitable rather than memorised, and
          it also explains the Leibniz notation, which otherwise looks like an
          unexplained piece of decoration. An assertion that the rule is
          important is not an explanation of why it is TRUE. */}

      {/* The two facts every expression on this slide is built from. They
          live inside the rule cards, which are optional, so a reader who
          opens none of them would meet the question below with options made
          of a derivative nobody had given them. */}
      <div style={{marginTop:"0.9rem",marginBottom:"0.9rem",borderLeft:`5px solid ${pal.sand}`,
        borderRadius:"0 12px 12px 0",padding:"0.7rem 1rem",
        background:dark?`${pal.sand}14`:`${pal.sand}09`,
        fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.72}}>
        {/* "read off the slopes of the two waves" pointed at a picture that
            does not exist: no sine or cosine is plotted anywhere in this
            chapter. The two facts are taken on trust here, and the slide
            says so rather than crediting the reader with having seen them. */}
        {/* "Everything below" pointed down the page at the three rule cards,
            which sit in the beat after this one and are not on the page until
            the reader opens it. The sentence makes the same point without
            sending anyone looking for something that is not there. */}
        {/* THE HAND-OVER WAS HALF A HAND-OVER. It gave the two derivatives
            honestly, "taken as given here", and then assumed the reader knew
            what the two curves were. On the home page Derivatives is the
            tenth door and Trigonometry the twelfth, so in reading order
            nobody arriving here has met a sine. One clause closes it, and it
            is the same clause Polynomials and Integrals use. */}
        Two facts to carry in, taken as given here:{" "}
        <b style={{color:pal.sandT}}>d/dx[sin x] = cos x</b> and{" "}
        <b style={{color:pal.sandT}}>d/dx[cos x] = −sin x</b>. What matters on this slide is how
        they combine with the rules, not where they came from.{" "}
        <span style={{color:pal.ink2}}>
          And if you have not met the two curves yet: walk a point round a circle, and sin x is
          its height while cos x is how far across it is. Trigonometry builds them.
        </span>
      </div>

      {/* THE EXPONENTIAL WAS THE ONE HOLE IN THIS CHAPTER'S LIBRARY. It
          taught xⁿ, sin and cos, the three combining rules, implicit
          differentiation and related rates, and never once differentiated
          eˣ or ln x, while the practice pool asks for the exponential
          derivative and the integrals chapter teaches ∫eˣ and ∫1/x as
          antiderivatives, which is the reverse of a rule nobody had given.
          It is not taken on trust the way sin and cos are: Logs & Exp
          already defined e by exactly this behaviour, so the rule is that
          definition read with the word this chapter has just built. */}
      <div style={{marginBottom:"0.9rem",borderLeft:`5px solid ${pal.sage}`,
        borderRadius:"0 12px 12px 0",padding:"0.75rem 1rem",
        background:dark?`${pal.sage}14`:`${pal.sage}09`}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
          letterSpacing:"0.09em",textTransform:"uppercase",color:TXT(pal.sageT, dark),
          marginBottom:"0.4rem"}}>
          two more, and this pair you can argue for
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
          lineHeight:1.72,marginBottom:"0.5rem"}}>
          Logs &amp; Exp pinned down what e is: the one base whose growth, at every height, is
          exactly that height. Say that again with the word this chapter has just built and it
          reads <b style={{color:TXT(pal.sageT, dark)}}>d/dx[eˣ] = eˣ</b>. No other base does
          that: bˣ comes back as itself times ln b, and only b = e makes that factor 1, which is
          the whole reason anybody went hunting for that number.
        </div>
        {/* THE MIRROR, DRAWN. The sentence under this says ln is eˣ
            mirrored in y = x and that a mirror swaps rise with run, which
            is the entire reason 1/x comes out. Two curves and a dashed
            diagonal say it in one look, and the reader has met both
            curves in Logs and Exp. */}
        <svg viewBox="0 0 330 172" role="img"
          aria-label="The curve of e to the x climbing steeply, the dashed line y equals x, and the curve of ln x, which is the first curve reflected in that line: where one is steep the other is shallow."
          style={{width:"100%",maxWidth:330,display:"block",margin:"0.4rem auto 0.7rem"}}>
          <line x1="8" y1="120" x2="318" y2="120" stroke={pal.bdr} strokeWidth="1.5"/>
          <line x1="46" y1="4" x2="46" y2="166" stroke={pal.bdr} strokeWidth="1.5"/>
          {/* the mirror */}
          <line x1="46" y1="120" x2="166" y2="0" stroke={pal.ink2} strokeWidth="1.5"
            strokeDasharray="5 5" opacity="0.8"/>
          <text x="176" y="26" fontSize="18" fontWeight="700" fontFamily="'DM Mono',monospace"
            fill={pal.ink2}>y = x</text>
          {/* e^x */}
          <path d="M 10 114 Q 46 104 66 72 Q 78 48 85 4" fill="none"
            stroke={pal.sage} strokeWidth="3" strokeLinecap="round"/>
          <text x="96" y="22" fontSize="18" fontWeight="800" fontFamily="'DM Mono',monospace"
            fill={TXT(pal.sage, dark)}>eˣ</text>
          {/* ln x, the same curve with rise and run swapped */}
          <path d="M 52 156 Q 72 120 100 104 Q 130 92 162 81" fill="none"
            stroke={pal.warm} strokeWidth="3" strokeLinecap="round"/>
          <text x="172" y="78" fontSize="18" fontWeight="800" fontFamily="'DM Mono',monospace"
            fill={TXT(pal.warm, dark)}>ln x</text>
        </svg>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
          lineHeight:1.72}}>
          ln is that curve mirrored in y = x, and a mirror swaps rise with run, so its steepness
          turns upside down with it: <b className="kaus-nowrap" style={{color:TXT(pal.sageT, dark)}}>d/dx[ln x] = 1/x</b>.
        </div>
        {/* THE DEBT FROM THE POWER RULE SLIDE, COLLECTED. That slide proves
            d/dx[xⁿ] = n·xⁿ⁻¹ by counting copies of x, which is honest and
            only ever covers a whole number of them, and it says so out loud:
            "n = 1/2 turns up, and n = −3, where there are no copies to count
            and the formula holds anyway. That part took me a good deal longer
            to accept than the rule did." Naming the unease and never
            answering it leaves the reader exactly where I was. Here, and only
            here, the three things the answer needs are all in the reader's
            hands: eˣ, ln x, and the chain rule one card below. So the debt
            gets paid where it can be, rather than asserted where it cannot.
            _TEACHING_STANDARD rule 13. */}
        <div style={{marginTop:"0.7rem",paddingTop:"0.65rem",
          borderTop:`1.5px dashed ${pal.sage}66`,
          fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.72}}>
          <b style={{color:TXT(pal.sageT, dark)}}>The pair above settles a debt from the
          power rule.</b> Counting copies of x only ever justified{" "}
          <span style={{fontFamily:"'DM Mono',monospace"}}>d/dx[xⁿ] = n·xⁿ⁻¹</span> for a whole
          number of copies, and n = 1/2 and n = −3 were left holding anyway with nothing to
          count. With eˣ and ln x in hand it comes out in three lines, for every n there is.
          {/* THREE LINES, THEN A PARAGRAPH RE-READING THEM. The three
              lines were printed as a block and a paragraph underneath then
              said what line one was, what line two was and what line three
              was, which is the same argument twice and leaves the reader
              scrolling between the two halves to pair them up. Each line
              carries its own reason now, on the rail, and the paragraph
              keeps only what the lines cannot say: that no copy of x was
              ever counted. */}
          <ExSteps dark={dark} accent={pal.sage} steps={[
            <><span style={{fontFamily:"'DM Mono',monospace"}}>xⁿ = e<sup>n·ln x</sup></span>.{" "}
              Nothing but the mirror: e and ln undo each other, so this is xⁿ wearing a
              different coat.</>,
            <><span style={{fontFamily:"'DM Mono',monospace"}}>d/dx = e<sup>n·ln x</sup> · (n/x)</span>.{" "}
              The chain rule from the card below: outer eˣ gives itself back, inner n·ln x
              gives n/x.</>,
            <><span style={{fontFamily:"'DM Mono',monospace"}}>= xⁿ · n/x = n·x<sup>n−1</sup> ✓</span>{" "}
              Tidying, and the debt is paid.</>,
          ]}/>
          <div style={{marginTop:"0.5rem"}}>
            <b style={{color:TXT(pal.sageT, dark)}}>Nowhere did anybody count a copy of x</b>,
            which is exactly why it no longer matters whether n is a whole number, a half or
            −3. It does want x &gt; 0, because ln does; the negative side is recovered by
            symmetry, which is the one piece of tidying nobody shows you.
          </div>
        </div>
      </div>

      {/* "▾ Open a rule" used to sit here, pointing down at the full-width
          banner directly beneath it which already says "Open each rule and
          see where it comes from". Two hand-offs for one move. */}
    </motion.div>

      </>},
      {cue:"Open each rule and see where it comes from", node:<>
    {/* Expandable rule cards */}
    <div style={{display:"flex",flexDirection:"column",gap:"0.55rem",marginBottom:"0.9rem"}}>
      {rules.map(({key,col,label,formula,mnemonic,ex,steps,why})=>(
        <motion.div key={key} initial={{opacity:0,x:-10}} animate={{opacity:1,x:0}}
          style={{borderRadius:12,overflow:"hidden",
            border:`2px solid ${picked.has(key)?col:pal.bdr}`,
            boxShadow:picked.has(key)?dark?`0 4px 24px ${col}55`:`0 4px 18px ${col}28`:"none",
            transition:"border-color 0.25s,box-shadow 0.25s"}}>
          <button onClick={()=>togglePicked(key)}
            style={{width:"100%",textAlign:"left",background:"none",border:"none",
              cursor:"pointer",padding:0}}>
            <div className="kaus-cardx" style={{
              padding:"0.9rem 1.1rem",
              background:picked.has(key)
                ?dark?`linear-gradient(135deg,${col}28,${col}10)`:`linear-gradient(135deg,${col}12,${col}06)`
                :"transparent",
              display:"flex",alignItems:"center",justifyContent:"space-between",gap:"0.8rem",
              transition:"background 0.25s"}}>
              <div>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
                  color:TXT(picked.has(key)?col:pal.ink2, dark),fontWeight:800,marginBottom:"0.3rem",
                  letterSpacing:"0.09em",textTransform:"uppercase",
                  transition:"color 0.2s"}}>{label}</div>
                {/* The formula is the object, so it grows to hero size the
                    moment its card is the one being read. */}
                <div style={{fontFamily:"'Fraunces',serif",
                  fontSize:picked.has(key)?"1.75rem":"1.25rem",
                  color:TXT(col, dark),fontWeight:800,lineHeight:1.25,letterSpacing:"-0.01em",
                  transition:"font-size 0.2s"}}>{formula}</div>
              </div>
              <span style={{color:pal.ink2,fontSize:"1.2rem",flexShrink:0,
                transform:picked.has(key)?"rotate(180deg)":"rotate(0deg)",
                transition:"transform 0.25s",display:"inline-block"}}>▼</span>
            </div>
          </button>
          {picked.has(key)&&(
            <motion.div initial={{opacity:0,y:-8}} animate={{opacity:1,y:0}}
              transition={{duration:0.22}}
              className="kaus-cardx" style={{background:dark?`${col}0c`:`${col}06`,
                borderRight: `2px solid ${col}`, borderBottom: `2px solid ${col}`, borderLeft: `2px solid ${col}`,borderTop:"none",
                borderRadius:"0 0 11px 11px",padding:"0.9rem 1.1rem"}}>
              {/* Mnemonic */}
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
                color:pal.ink2,marginBottom:"0.8rem",lineHeight:1.65,fontStyle:"italic",
                borderLeft:`3px solid ${col}55`,paddingLeft:"0.8rem"}}>
                {mnemonic}
              </div>
              {/* Worked example */}
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",
                color:TXT(col, dark),fontWeight:700,marginBottom:"0.55rem"}}>{ex}</div>
              <div style={{background:dark?"rgba(0,0,0,0.25)":"rgba(0,0,0,0.03)",
                borderRadius:9,padding:"0.7rem 1rem",marginBottom:"0.7rem",
                display:"flex",flexDirection:"column",gap:"0.35rem"}}>
                {steps.map((s,i)=>(
                  <motion.div key={i} initial={{opacity:0,x:-6}} animate={{opacity:1,x:0}}
                    transition={{delay:i*0.07}}
                    style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
                      color:TXT(i===steps.length-1?col:pal.ink, dark),
                      fontWeight:i===steps.length-1?700:400,lineHeight:1.6}}>
                    {i===steps.length-1?"→ ":""}{s}
                  </motion.div>
                ))}
              </div>
              {/* Why */}
              {/* A RULE'S REASON MAY BE A RUN OF BEATS. The chain rule's was
                  585 characters in one block, twenty rendered lines on a
                  phone, and it is four moves: write the quotient, notice it
                  is an identity, mind the one case where it is not, then let
                  Δx go. Handed an array, each move gets its own line. */}
              <div style={{padding:"0.6rem 0.85rem",borderRadius:9,
                background:dark?`${col}18`:`${col}0c`,
                border:`1px solid ${col}44`,
                fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
                color:pal.ink,lineHeight:1.7}}>
                {(Array.isArray(why)?why:[why]).map((t,k)=>(
                  <div key={k} className="kaus-prose" style={{marginTop:k?"0.5rem":0}}>
                    {k===0&&<span aria-hidden="true" style={{marginRight:"0.3rem"}}>💡</span>}{t}
                  </div>
                ))}
              </div>
            </motion.div>
          )}
        </motion.div>
      ))}
    </div>
      </>},
    ]} onDone={()=>setWalked(true)}/>
    {/* THE CLOSING QUESTION WAS ON SCREEN FROM THE FIRST FRAME. Written
        after the route, which shows its beats one page at a time, it sat
        there asking about material the reader had not reached: on the
        L'Hôpital slide the bridge read "the rule you have just read" while
        the rule was still one beat away. A question is the one thing a
        gate is for, and the gate it wants is having walked the route. */}
    {walked && (<>

    {/* The expression is the hero of its own prompt, and the coachTip names
        the two-gear structure rather than telling the reader to "apply the
        chain rule formula". */}
    {/* `prove`: the slide claims that dropping the inner factor is claiming
        the inner gear turns at speed 1. This is where that gets checked. */}
    <MCQ dark={dark} topic="Outer times inner" flavour="prove"
      accent={"#7050d0"}
      coachTip="The sine half you already know. Watch where the 3x² inside the brackets ends up."
      q={<>
        {/* The spaces inside the brackets gave this line four break points,
            and at a fixed 2rem on a phone it took the last one, orphaning
            the closing bracket on a line of its own. It holds one line and
            scales to fit instead. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.45rem, 6.2vw, 2rem)",fontWeight:800,
          color:TXT("#7050d0", dark),lineHeight:1.2,marginBottom:"0.45rem",
          whiteSpace:"nowrap"}}>d/dx [ sin(3x²) ]</div>
        {/* THE QUESTION USED TO SHRINK ITSELF. The card that holds an ask
            already sizes it; a wrapper written at 1.3rem here overrode
            that and made the one line a reader has to act on smaller than
            the prose above it. It inherits now. */}
        <div style={{fontWeight:700,color:pal.ink,lineHeight:1.5}}>
          One function inside another. What is the <b style={{color:TXT("#7050d0", dark)}}>derivative</b>?
        </div>
      </>}
      options={["cos(3x²)·6x","cos(3x²)","6x·sin(3x²)","cos(6x)"]}
      wrongNotes={[
        null,
        "The outer derivative is right and the inner one never arrived. Differentiating what is inside the brackets gives 6x, and it comes along as a separate factor.",
        "The inner derivative is right and the outer one was left untouched. The sine still has to become a cosine.",
        "The derivative was taken INSIDE the brackets. Whatever sits in there stays exactly as it was; only the function wrapped around it changes.",
      ]}
      correct={0}
      explanation={<>
        <ExFacts dark={dark} accent={"#7050d0"} items={[
          { term:"Outer: sin", read:"becomes cos and keeps its insides untouched, cos(3x²)." },
          { term:"Inner: 3x²", read:"becomes 6x, differentiated on its own alongside." },
        ]}/>
        {/* An ExFormula caption says what the expression is FOR, which is
            what this one does; a three-way autopsy of the distractors is
            ExFacts or ExNote work. JSX strips a newline and its indentation
            between text and a following <strong>, so a caption that ends a
            line with "and" immediately before one ships as "and6x", with no
            space. */}
        <ExFormula dark={dark} accent={"#7050d0"} formula="cos(3x²) · 6x"
          caption={<>Write the first factor on its own and you have quietly claimed the inside
            turns at speed <strong>1</strong>.</>}/>
      </>}
      takeaway={<>The outer derivative never reaches inside the brackets. Whatever was in there stays exactly as it was, and the inner derivative arrives as a separate factor beside it.</>}
      hint="Name the two pieces before you differentiate anything: what is the outer function, and what is it being applied to? Then take each option in turn and say what it did to each of those two pieces."
      onAnswer={v=>{if(v){pi.clearWrong();setAns(true)}else{pi.bumpWrong("Picking cos(3x²) alone claims the inside crawls along at speed 1. It does 6x.")}}}
    />
    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.11)",
        border:`1.5px solid ${pal.sage}`,fontSize:"1.2rem",color:pal.ink,lineHeight:1.85}}>
        cos(3x²)·6x. The chain rule gives one factor per layer, outer first, then inner, which is why this answer has two of them. Spotting the composition is the skill; the differentiating that follows it is routine.
      </div>
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label="Chain: f′(g(x))·g′(x), the most used rule in calculus"/>
      <Next dark={dark} onClick={next} label="The one that needs a reason →"/>
    </motion.div>}
    </>)}
  </>
}

function Deriv_S3B({next, dark}) {
  const pal=P(dark)
  const figRef = useRef(null), figK = useFigK(figRef)
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  return <>
    <SlideIntro dark={dark} beats={[
      {mood:"thinking",eyebrow:"Coach Pi",
       text:"This is the one rule that deserves a reason instead of a mnemonic. It is a gear driving a gear."},
    ]}/>
    <SlideEyebrow dark={dark} color={pal.sand}>The one that needs a reason</SlideEyebrow>
      <div className="kaus-cardx" style={{borderRadius:12,padding:"1.05rem 1.15rem",marginBottom:"1rem",
        border:"2px solid #7050d0",background:dark?"rgba(112,80,208,0.11)":"rgba(112,80,208,0.11)"}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
          letterSpacing:"0.1em",textTransform:"uppercase",color:TXT("#7050d0", dark),marginBottom:"0.45rem"}}>
          The chain rule
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",fontWeight:800,
          color:pal.ink,lineHeight:1.35,marginBottom:"0.75rem"}}>
          Rates <span style={{color:TXT("#7050d0", dark)}}>multiply</span> when you chain them.
        </div>
        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75,marginBottom:"0.8rem"}}>
          u runs <b style={{color:TXT("#7050d0", dark)}}>2 times</b> as fast as x, y runs{" "}
          <b style={{color:TXT("#7050d0", dark)}}>3 times</b> as fast as u, so y runs{" "}
          <b style={{color:TXT("#7050d0", dark)}}>6 times</b> as fast as x. No calculus needed to
          see it, and that is the whole chain rule: a gear driving a gear.
        </div>
        {/* Two hops carrying their own factors, and the single hop underneath
            that they compose to. The 2, the 3 and the 6 written inside a
            sentence leave the multiplication to be taken on trust, on the one
            slide whose whole point is that it is obvious. */}
        <div style={{borderRadius:12,padding:"0.6rem 0.5rem 0.25rem",marginBottom:"0.8rem",
          background:dark?"rgba(0,0,0,0.22)":"rgba(255,255,255,0.7)",
          border:"1.5px solid rgba(112,80,208,0.4)"}}>
          {/* The sentence above this diagram gives the three numbers; the
              diagram is the reason they multiply rather than add, which is
              that the two hops are laid end to end and the dashed arrow
              underneath goes the whole way in one. Drawn, it is obvious;
              written, it is arithmetic to be taken on trust. */}
          <svg ref={figRef} role="img" aria-label="Three circles in a row, x then u then y. An arrow from x to u is marked times 2, and an arrow from u to y is marked times 3. Underneath, a dashed arrow runs all the way from x back round to y, marked: times 6, in one hop."
            viewBox="0 0 300 102" width="100%" style={{display:"block"}}>
            {[{gx:38,lab:"x"},{gx:150,lab:"u"},{gx:262,lab:"y"}].map(({gx,lab})=>(
              <g key={lab}>
                <circle cx={gx} cy={30} r={17} fill={dark?"rgba(112,80,208,0.24)":"rgba(112,80,208,0.12)"}
                  stroke="#7050d0" strokeWidth={2}/>
                <text x={gx} y={37} fontSize={figPx(14.0, figK, 19)} fontFamily="Fraunces,serif" fill="#7050d0"
                  fontWeight={700} textAnchor="middle">{lab}</text>
              </g>
            ))}
            {[{ax:57,bx:131,lab:"× 2"},{ax:169,bx:243,lab:"× 3"}].map(({ax,bx,lab})=>(
              <g key={lab}>
                <line x1={ax} y1={30} x2={bx-8} y2={30} stroke="#7050d0" strokeWidth={2.2}/>
                <polygon points={`${bx},30 ${bx-10},25.5 ${bx-10},34.5`} fill="#7050d0"/>
                <text x={(ax+bx)/2} y={19} fontSize={figPx(11.8, figK, 16)} fontFamily="DM Mono" fill="#7050d0"
                  fontWeight={700} textAnchor="middle">{lab}</text>
              </g>
            ))}
            <path d="M38,52 L38,78 L262,78 L262,60" fill="none" stroke="#7050d0"
              strokeWidth={2.2} strokeDasharray="6,4" opacity={0.85}/>
            <polygon points="262,50 256.5,61 267.5,61" fill="#7050d0"/>
            <text x={150} y={96} fontSize={figPx(12.5, figK, 17)} fontFamily="DM Mono" fill="#7050d0"
              fontWeight={800} textAnchor="middle">× 6, in one hop</text>
          </svg>
        </div>
        <div style={{borderRadius:12,padding:"0.75rem 0.95rem",marginBottom:"0.8rem",
          background:dark?"rgba(0,0,0,0.22)":"rgba(255,255,255,0.7)",
          border:"1.5px solid rgba(112,80,208,0.4)"}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.4rem",fontWeight:800,
            color:TXT("#7050d0", dark),lineHeight:1.45,textAlign:"center"}}>
            dy/dx = dy/du · du/dx
          </div>
          <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.6,marginTop:"0.4rem"}}>
            Leibniz chose that notation so the du would <em>look</em> like it cancels. It is not
            really a fraction, but the arrangement is honest about what the rule says, which is
            why this form is the one worth carrying.
          </div>
        </div>
        <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(215px, 100%), 1fr))",gap:"0.6rem"}}>
          <div style={{borderRadius:12,padding:"0.8rem 0.95rem",
            border:`1.5px solid ${pal.sage}66`,background:dark?`${pal.sage}12`:`${pal.sage}08`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:800,
              color:pal.sageT,marginBottom:"0.25rem"}}>You already do this</div>
            <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.6}}>
              km per hour = km per mile × miles per hour. Units chain by multiplying, and so do
              rates of change.
            </div>
          </div>
          <div style={{borderRadius:12,padding:"0.8rem 0.95rem",
            border:`1.5px solid ${pal.warm}66`,background:dark?`${pal.warm}12`:`${pal.warm}08`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:800,
              color:pal.warmT,marginBottom:"0.25rem"}}>The mistake it explains</div>
            <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.6}}>
              Forgetting the inner factor is forgetting a gear. Write cos(x²) alone and you have
              claimed the inner gear turns at speed 1.
            </div>
          </div>
        </div>
        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.72,marginTop:"0.75rem"}}>
          Reach for it the instant you see <b style={{color:TXT("#7050d0", dark)}}>brackets with
          something other than a bare x inside them</b>, or a power applied to a whole
          expression. It also
          nests: three layers give three factors, and the pattern never changes.
        </div>
      </div>
    <Next dark={dark} onClick={next} label="Where the slope dies →"/>
  </>
}

function Deriv_S4({next,dark}){
  const figRef = useRef(null), figK = useFigK(figRef)
  const pal=P(dark)
  const[stage,setStage]=useState(0) // 0=intro 1=crits 2=max 3=min 4=done
  const[signCalled,setSignCalled]=useState(false)
  const signTally=useSlideTallies()
  const[showMethod,setShowMethod]=useState(false)
  const[ans,setAns]=useState(null)
  const[step1Ok,setStep1Ok]=useState(false) // gates the f(2) question
  const ok=ans
  // This slide mounts two questions answered back to back, so they share ONE
  // anti-repeat memory: the second reaction can never land on the exact line
  // the first just used.
  const sharedCorrectRef=useRef(-1)
  const sharedWrongRef=useRef(-1)
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",7000)},[])

  // Only `f` survives here, because the curve and the markers genuinely use
  // it. Every f' and f'' value on this slide is a literal in the stage
  // text or in the verdict cards, and a second `fpp` here would be shadowed
  // by a destructured field of the same name in the verdict map below.
  const f  = x => x*x*x - 3*x + 1

  const W=300, H=210
  const sx = v => 28+(v+2.5)/5*(W-38)
  const sy = v => H-22-((v+2.5)/7.5)*(H-36)

  const curvePts = (()=>{
    const pts=[]
    for(let i=0;i<120;i++){
      const xv=-2.5+i/119*5, yv=f(xv)
      if(yv>4.8||yv<-2.8) continue
      pts.push(`${pts.length===0?"M":"L"}${sx(xv).toFixed(1)},${sy(yv).toFixed(1)}`)
    }
    return pts.join(" ")
  })()

  // Stage labels
  const stageLabel = [
    "Start: where does f′(x) = 0?",
    "Critical points found. Now: which is which?",
    // A caption on a step just pressed says what the step is asking, not
    // that a step is running.
    "Asking f″ about x = −1…",
    "Now the same question at x = 1…",
    "Both named by the sign of f″, which is the part that still works when there is no picture.",
  ][stage]


  // Pi watched this question in silence before. A miss now brings a real
  // hand on the first attempt, because a second blind guess teaches nothing.
  const pi = useCoachCompanion({ dark, wrongThreshold: 1 })

  return <>
    <CoachTakeover {...pi.takeoverProps}/>
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:"A peak and a valley look identical to the slope: both of them are flat. Something else has to tell them apart." },
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={pal.sand}>Optimisation</SlideEyebrow>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(2rem,8.4vw,2.8rem)",fontWeight:800,
        color:pal.warmT,lineHeight:1.15,letterSpacing:"-0.015em",marginBottom:"0.7rem"}}>
        Where the slope dies, the curve is doing something worth a name.
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink2,marginBottom:"0.3rem"}}>
        f′(x)=0 doesn’t find the answer: it finds the suspects.
      </div>
      {/* THE THREAD: opens from what the last slide left behind. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.24rem,4vw,1.34rem)",
        fontWeight:500,color:pal.ink,lineHeight:1.6,
        marginTop:"0.75rem",marginBottom:"1rem",
        padding:"0.85rem 1rem",borderRadius:14,
        borderLeft:`5px solid ${pal.sand}`,
        background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>
        You can differentiate nearly anything now. Here is the first thing worth doing with
        it, and it is the reason most engineers ever learn calculus at all: finding the best
        one. The cheapest design, the strongest beam, the shortest route.
      </div>
      {/* The function under investigation is the hero, the goal is one line,
          and the instruction is a pill, rather than three lines of stage
          directions. */}
      <div style={{textAlign:"center",fontFamily:"'Fraunces',serif",fontSize:"clamp(1.75rem,7.2vw,2.3rem)",
        fontWeight:800,color:pal.ink,lineHeight:1.2,letterSpacing:"-0.02em",
        marginBottom:"0.3rem"}}>
        f(x) = x³ <span style={{color:pal.warmT}}>− 3x</span> + 1
      </div>
      <div style={{textAlign:"center",fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
        fontWeight:600,color:pal.ink,marginBottom:"0.6rem"}}>
        Find every peak and valley, and prove which is which.
      </div>
      <DoPill dark={dark} color={pal.warm} cue="→">Step through it</DoPill>
    </motion.div>

    {/* The guided investigation */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.2}}
      style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",
        boxShadow:dark?"0 4px 28px rgba(0,0,0,0.45)":"0 4px 22px rgba(0,0,0,0.12)"}}>

      {/* Progress bar */}
      <div style={{height:5,background:dark?"rgba(255,255,255,0.06)":"rgba(0,0,0,0.06)"}}>
        <motion.div animate={{width:`${(stage/4)*100}%`}}
          transition={{type:"spring",stiffness:80,damping:18}}
          style={{height:"100%",background:`linear-gradient(90deg,${pal.sage},#4ab890)`,borderRadius:"0 3px 3px 0"}}/>
      </div>

      {/* Stage label */}
      <div style={{background:dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.02)",
        padding:"0.65rem 1.1rem",borderBottom:`1px solid ${pal.bdr}`,
        /* space-between separates these two only while there is free space
           left in the row. On a phone there is none, and the label met its
           counter: "where does f′(x) = 0?0/4". */
        display:"flex",justifyContent:"space-between",alignItems:"baseline",
        gap:"0.7rem",flexWrap:"wrap"}}>
        {/* This line carries the question the current stage is asking, so it
            is set above the body floor rather than quieter than the step
            counter beside it. */}
        <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
          color:pal.ink,fontWeight:700,lineHeight:1.4}}>{stageLabel}</span>
        <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
          color:pal.ink2,flexShrink:0}}>{stage}/4</span>
      </div>

      {/* SVG */}
      <div style={{background:dark?"#110e06":"#fdf8f0"}}>
        {/* The line above the frame says which stage is running; the panel
            below works the algebra. The picture is the evidence those two
            are about, and it arrives in pieces, so the label says what is
            actually drawn at this stage and nothing the next stage will
            add. Naming the hill and the valley before stage 4 would answer
            the question the second derivative is being asked. */}
        <svg ref={figRef} role="img" aria-label={`The curve of f of x equals x cubed minus 3 x plus 1 on a numbered frame, coming up from the bottom left, turning over, dipping, and climbing away to the top right.${
            stage>=1?" Two vertical dashed lines drop from the curve to the axis, at x equals minus 1 and x equals 1, and a short horizontal bar lies on the curve at each: the two places where it is momentarily level.":""
          }${stage>=2?" The bar at x equals minus 1 is picked out.":""}${stage>=3?" The bar at x equals 1 is picked out as well.":""}${
            stage>=4?" Both points now carry their heights, 3 at the left one and minus 1 at the right one.":""}`}
          viewBox={`0 0 ${W} ${H}`} width="100%" style={{display:"block"}}>
          {[-2,-1,0,1,2,3].map(y=><line key={y} x1={28} y1={sy(y)} x2={W-10} y2={sy(y)}
            stroke={dark?"rgba(255,255,255,0.07)":"rgba(0,0,0,0.06)"} strokeWidth={1}/>)}
          {[-2,-1,0,1,2].map(x=><line key={x} x1={sx(x)} y1={12} x2={sx(x)} y2={H-20}
            stroke={dark?"rgba(255,255,255,0.07)":"rgba(0,0,0,0.06)"} strokeWidth={1}/>)}
          <line x1={28} y1={sy(0)} x2={W-10} y2={sy(0)} stroke={dark?"#8a7a60":"#c0a880"} strokeWidth={2}/>
          <line x1={sx(0)} y1={12} x2={sx(0)} y2={H-20} stroke={dark?"#8a7a60":"#c0a880"} strokeWidth={2}/>
          {/* Curve */}
          <path d={curvePts} fill="none" stroke={pal.warm} strokeWidth={3.2} strokeLinecap="round"/>
          {/* The label goes in the top-left corner, the one empty region on a
              plot whose curve runs bottom-left to top-right. Anchored at
              f(2.2), about 5.05, which sy() maps to y = 12.9, a 13px label
              has almost all of its glyphs above the top edge of the viewBox
              and reads as a sliver. */}
          <text x={32} y={22} fontSize={figPx(12.2, figK, 13)} fontFamily="Fraunces,serif"
            fill={TXT(pal.warm, dark)} fontWeight={700} textAnchor="start">f(x) = x³−3x+1</text>
          {/* Tangent lines at stage 2+ */}
          {stage>=2&&(
            <line x1={sx(-1-0.7)} y1={sy(f(-1))} x2={sx(-1+0.7)} y2={sy(f(-1))}
              stroke={pal.warm} strokeWidth={2.5} opacity={0.8}/>
          )}
          {stage>=3&&(
            <line x1={sx(1-0.7)} y1={sy(f(1))} x2={sx(1+0.7)} y2={sy(f(1))}
              stroke={pal.sage} strokeWidth={2.5} opacity={0.8}/>
          )}
          {/* Value annotations at stage 4 */}
          {stage>=4&&[{x:-1,y:f(-1),col:pal.warm,label:"f=3"},{x:1,y:f(1),col:pal.sage,label:"f=−1"}].map(({x,y,col,label})=>(
            <g key={x}>
              <rect x={sx(x)+(x<0?-56:10)} y={sy(y)-11} width={46} height={20} rx={5} fill={col}/>
              <text x={sx(x)+(x<0?-33:33)} y={sy(y)+3} fontSize={figPx(12.2, figK, 12)} fontFamily="DM Mono"
                fill="#fff" fontWeight={700} textAnchor="middle">{label}</text>
            </g>
          ))}
          {/* Vertical guides at critical x, shown from stage 0 */}
          {[-1,1].map(x=>(
            <g key={x}>
              <line x1={sx(x)} y1={sy(f(x))-16} x2={sx(x)} y2={H-20}
                stroke={pal.ink2} strokeWidth={1} strokeDasharray="3,4" opacity={0.22}/>
              {stage>=1&&(
                <text {...FIG(dark)} x={sx(x)} y={H-20} fontSize={figPx(12.2, figK, 12)} fontFamily="DM Mono"
                  fill={dark?"#a89a88":"#7a6a58"} textAnchor="middle"
                  fontWeight={700}>x={neg(x)}</text>
              )}
            </g>
          ))}
          {/* Horizontal tangent lines, from stage 1 */}
          {stage>=1&&[-1,1].map(x=>(
            <motion.line key={x} x1={sx(x-0.7)} y1={sy(f(x))} x2={sx(x+0.7)} y2={sy(f(x))}
              stroke={pal.ink2} strokeWidth={2} strokeDasharray="5,3" opacity={0.55}
              initial={{opacity:0}} animate={{opacity:0.55}}/>
          ))}
          {/* Stage 0: mystery markers */}
          {stage===0&&[-1,1].map((x,i)=>(
            <g key={i}>
              <circle cx={sx(x)} cy={sy(f(x))} r={7}
                fill="none" stroke={pal.ink2} strokeWidth={1.5} strokeDasharray="3,2" opacity={0.4}/>
            </g>
          ))}
          {/* Critical point dots */}
          {stage>=1&&[-1,1].map((x,i)=>{
            const col=i===0?(stage>=2?pal.warm:pal.ink2):(stage>=3?pal.sage:pal.ink2)
            const sized=i===0?stage>=2:stage>=3
            return <motion.circle initial={{r:sized?10:7,fill:col}} key={x} cx={sx(x)} cy={sy(f(x))} r={sized?10:7}
              fill={col} stroke="#fff" strokeWidth={sized?2.5:1.5}
              animate={{r:sized?10:7,fill:col}}
              transition={{type:"tween",duration:0.22,ease:"easeOut"}}/>
          })}
          {/* Labels at stage 4 */}
          {stage>=4&&[{x:-1,label:"MAX",col:pal.warm},{x:1,label:"MIN",col:pal.sage}].map(({x,label,col})=>(
            <g key={x}>
              <rect x={sx(x)-21} y={sy(f(x))-30} width={42} height={20} rx={5}
                fill={col}/>
              <text x={sx(x)} y={sy(f(x))-15} fontSize={figPx(12.2, figK, 13.5)} fontFamily="DM Mono"
                fill="#fff" fontWeight={800} textAnchor="middle">{label}</text>
            </g>
          ))}

          {/* The axis numbers come LAST. Drawn where they used to be, before
              the curve, they were painted over by it: the "-2" under the
              left arm was cut in half by the cubic and no outline could
              help, because an outline only masks what is already on the
              page. Painted after everything, each number carries the
              panel's own colour as a stroke and the curve passes behind
              it. */}
          {[-2,-1,0,1,2].map(x=><text {...FIG(dark)} key={x} x={sx(x)} y={sy(0)+15} fontSize={figPx(12.2, figK, 12)}
            fontFamily="DM Mono" fill={dark?"#8a7a68":"#8a7a70"} textAnchor="middle">{neg(x)}</text>)}
          {[-2,-1,0,1,2,3].map(y=><text {...FIG(dark)} key={y} x={25} y={sy(y)+4} fontSize={figPx(12.2, figK, 12)}
            fontFamily="DM Mono" fill={dark?"#8a7a68":"#8a7a70"} textAnchor="end">{neg(y)}</text>)}
        </svg>
      </div>

      {/* The verdicts are pinned here under the picture, filling in as each
          one is earned and staying visible for the rest of the slide, colour
          matched to the dot they describe on the graph. Printed inside the
          stage that produced them they scroll away with it. */}
      {stage>=1&&(
        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"0.5rem",
          padding:"0.6rem 1.1rem",background:dark?"rgba(0,0,0,0.22)":"rgba(255,255,255,0.8)",
          borderTop:`1px solid ${pal.bdr}`}}>
          {[
            {x:"−1",col:pal.warm,ready:stage>=2,fpp:"−6",verdict:"MAX"},
            {x:"1", col:pal.sage,ready:stage>=3,fpp:"+6",verdict:"MIN"},
          ].map(({x,col,ready,fpp,verdict})=>(
            <div key={x} style={{borderRadius:12,padding:"0.5rem 0.6rem",textAlign:"center",
              border:`2px solid ${ready?col:pal.bdr}`,
              background:ready?(dark?`${col}16`:`${col}0a`):"transparent"}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
                color:TXT(ready?col:pal.ink2, dark),fontWeight:700}}>
                f′({x}) = 0
              </div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:800,
                color:TXT(ready?col:pal.ink2, dark),lineHeight:1.35}}>
                {ready?`f″(${x}) = ${fpp}`:"f″ = ?"}
              </div>
              {/* MAX and MIN are what the whole investigation is for, so they
                  are not the smallest text in their own card. */}
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:800,
                color:TXT(ready?col:pal.ink2, dark),lineHeight:1.3}}>
                {ready?verdict:"unclassified"}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* THE DERIVATION USED TO BE SWAPPED OUT BY ITS OWN BUTTON. With
          AnimatePresence mode="wait" keyed on `stage`, pressing "Mark x = ±1
          on the graph" unmounted f′(x) = 3x² − 3 and the line that produced
          x = ±1, at the exact moment the next stage asks the reader to
          reason about x = −1 and x = 1. The stages append now, and the way
          on marks itself spent. */}
      <div>
        <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}
          transition={{duration:0.25}}
          className="kaus-cardx" style={{padding:"1rem 1.2rem",borderTop:`1px solid ${pal.bdr}`,background:dark?"rgba(0,0,0,0.15)":"rgba(255,255,255,0.9)"}}>

          {stage>=0&&<>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
              color:pal.ink,lineHeight:1.85,marginBottom:"1rem"}}>
              f(x) = x³ − 3x + 1 &nbsp;·&nbsp; f′(x) = 3x² − 3
              <br/>
              Set f′(x) = 0: &nbsp;
              <span style={{fontFamily:"'DM Mono',monospace",color:pal.warmT,fontWeight:700}}>
                3x² − 3 = 0 &nbsp;→&nbsp; x² = 1 &nbsp;→&nbsp; x = ±1
              </span>
              <br/>
              <span style={{color:pal.ink2,fontSize:"1.2rem"}}>
                Two candidates, neither confirmed: all you know so far is that the slope is zero there.
              </span>
            </div>
            {stage>0 ? (
              <div style={{display:"inline-flex",alignItems:"center",gap:"0.5rem",
                padding:"0.65rem 1.1rem",borderRadius:12,
                border:`2px solid ${pal.warm}`,background:dark?`${pal.warm}18`:`${pal.warm}0c`,
                color:TXT(pal.warm, dark),fontSize:"1.03rem",fontWeight:700}}>
                <span aria-hidden="true">✓</span> Marked on the graph
              </div>
            ) : (
              <motion.button whileHover={{x:4}} whileTap={{scale:0.97}}
                onClick={()=>setStage(1)}
                style={{background:pal.warmF,border:"none",borderRadius:12,
                  padding:"0.65rem 1.4rem",color:"#fff",fontSize:"1.12rem",
                  fontWeight:700,cursor:"pointer"}}>
                Mark x = ±1 on the graph →
              </motion.button>
            )}
          </>}

          {(stage===1||stage===2)&&<>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
              color:pal.ink,lineHeight:1.85,marginBottom:"0.7rem"}}>
              Two dots on the graph, each with a horizontal tangent.
              <br/>
              <span style={{color:pal.ink2,fontSize:"1.2rem"}}>
                But which is a maximum and which is a minimum?
                That is what f″(x) = 6x is for.
              </span>
            </div>
            <CallIt dark={dark} accent={pal.warm} committed={signCalled}
              eyebrow="Call it before the test"
              cta="Commit, then test x = −1"
              rows={[
                {ask:<>f″(x) = 6x. At <b>x = −1</b>, the sign of f″ is</>,
                 options:["negative","positive","zero"],correct:0,
                 notes:[
                   null,
                   "6x takes its sign from x, and x is −1 here. Multiplying a negative by 6 leaves it negative.",
                   "6x is zero only at x = 0. At x = −1 it reads −6.",
                 ]},
                {ask:<>which makes x = −1 a</>,
                 options:["maximum","minimum","point of inflection"],correct:0,
                 notes:[
                   null,
                   "A minimum needs f″ ABOVE zero, the curve bending upward. Here f″(−1) is −6, so it bends the other way.",
                   "An inflection is where f″ CHANGES sign, which means passing through zero. f″ is −6 here, nowhere near it.",
                 ]},
              ]}
              onCommit={h=>{setSignCalled(true);signTally.mark("sign",h.every(Boolean),true);
                playSound(h.every(Boolean)?"discover":"wrong");setStage(2)}}/>
          </>}

          {stage===2&&<>
            <div style={{display:"flex",flexDirection:"column",gap:"0.5rem",marginBottom:"0.8rem"}}>
              {[
                {label:"f″(x) =",val:"6x"},
                {label:"f″(−1) =",val:"6·(−1) = −6"},
                {label:"Sign:",val:"Negative"},
                {label:"Concavity:",val:"Concave down → hill shape"},
                {label:"Verdict:",val:"Local MAXIMUM. f(−1) = −1+3+1 = 3"},
              ].map(({label,val},j)=>(
                <motion.div key={j} initial={{opacity:0,x:-8}} animate={{opacity:1,x:0}}
                  transition={{delay:j*0.08}}
                  style={{display:"grid",gridTemplateColumns:"140px 1fr",gap:"0.6rem",alignItems:"baseline"}}>
                  <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",
                    color:pal.warmT,fontWeight:700}}>{label}</span>
                  <span style={{fontFamily:"'Fraunces',serif",fontSize:j===4?"1.25rem":"1.15rem",
                    color:TXT(j===4?pal.warmT:pal.ink, dark),fontWeight:j===4?800:400,lineHeight:1.5}}>{val}</span>
                </motion.div>
              ))}
            </div>
            <motion.button whileHover={{x:4}} whileTap={{scale:0.97}}
              onClick={()=>setStage(3)}
              style={{background:pal.sageF,border:"none",borderRadius:12,
                padding:"0.65rem 1.4rem",color:"#fff",fontSize:"1.12rem",
                fontWeight:700,cursor:"pointer"}}>
              Now test x = 1 →
            </motion.button>
          </>}

          {stage===3&&<>
            <div style={{display:"flex",flexDirection:"column",gap:"0.5rem",marginBottom:"0.8rem"}}>
              {[
                {label:"f″(x) =",val:"6x"},
                {label:"f″(1) =",val:"6·1 = +6"},
                {label:"Sign:",val:"Positive"},
                {label:"Concavity:",val:"Concave up → bowl shape"},
                {label:"Verdict:",val:"Local MINIMUM. f(1) = 1−3+1 = −1"},
              ].map(({label,val},j)=>(
                <motion.div key={j} initial={{opacity:0,x:-8}} animate={{opacity:1,x:0}}
                  transition={{delay:j*0.08}}
                  style={{display:"grid",gridTemplateColumns:"140px 1fr",gap:"0.6rem",alignItems:"baseline"}}>
                  <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",
                    color:pal.sageT,fontWeight:700}}>{label}</span>
                  <span style={{fontFamily:"'Fraunces',serif",fontSize:j===4?"1.25rem":"1.15rem",
                    color:TXT(j===4?pal.sageT:pal.ink, dark),fontWeight:j===4?800:400,lineHeight:1.5}}>{val}</span>
                </motion.div>
              ))}
            </div>
            <motion.button whileHover={{x:4}} whileTap={{scale:0.97}}
              onClick={()=>setStage(4)}
              style={{background:pal.sageF,border:"none",borderRadius:12,
                padding:"0.65rem 1.4rem",color:"#fff",fontSize:"1.12rem",
                fontWeight:700,cursor:"pointer"}}>
              See the final picture →
            </motion.button>
          </>}

          {stage===4&&<>
            <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(196px, 100%), 1fr))",gap:"0.6rem",marginBottom:"0.9rem"}}>
              <div style={{padding:"0.8rem",borderRadius:12,
                background:dark?`${pal.warm}18`:`${pal.warm}09`,border:`2px solid ${pal.warm}`}}>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
                  color:pal.warmT,fontWeight:700,marginBottom:"0.3rem"}}>LOCAL MAXIMUM</div>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
                  color:pal.warmT,fontWeight:700}}>x = −1</div>
                {/* The height at the maximum and the test that convicted it
                    are the two facts this card exists to state, so neither is
                    set below the body floor. */}
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,fontWeight:600}}>f(−1) = 3</div>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
                  color:pal.ink2,marginTop:"0.2rem"}}>f″(−1) = −6 &lt; 0</div>
              </div>
              <div style={{padding:"0.8rem",borderRadius:12,
                background:dark?`${pal.sage}18`:`${pal.sage}09`,border:`2px solid ${pal.sage}`}}>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
                  color:pal.sageT,fontWeight:700,marginBottom:"0.3rem"}}>LOCAL MINIMUM</div>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
                  color:pal.sageT,fontWeight:700}}>x = 1</div>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,fontWeight:600}}>f(1) = −1</div>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
                  color:pal.ink2,marginTop:"0.2rem"}}>f″(1) = 6 &gt; 0</div>
              </div>
            </div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
              color:pal.ink,lineHeight:1.7}}>
              MAX and MIN are on the graph now. That works on any curve that is
              smooth everywhere, because f′ = 0 only catches turns where there is a tangent to be
              flat. A corner, or the end of an interval, can hold a maximum with no flat tangent
              anywhere near it, and those have to be looked for separately.
            </div>
          </>}
        </motion.div>
      </div>
    </motion.div>

    {/* f'' is the rate of change of the SLOPE, so at a point where the slope
        is already zero, a falling slope had to be positive just before and
        negative just after, which is a peak by construction. That reason is
        short and makes the sign table unnecessary: learn it once and the
        table is something to rebuild rather than recall. */}
    <div className="kaus-cardx" style={{borderRadius:12,padding:"1rem 1.15rem",marginBottom:"1rem",
      border:`2px solid ${pal.sand}`,background:dark?`${pal.sand}12`:`${pal.sand}08`}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
        letterSpacing:"0.1em",textTransform:"uppercase",color:pal.sandT,marginBottom:"0.4rem"}}>
        Why the sign of f″ settles it
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:800,
        color:pal.ink,lineHeight:1.4,marginBottom:"0.7rem"}}>
        f″ is the rate at which the <span style={{color:pal.sandT}}>slope itself</span> is changing.
      </div>
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(225px, 100%), 1fr))",gap:"0.6rem"}}>
        <div style={{borderRadius:12,padding:"0.85rem 1rem",
          border:`2px solid ${pal.warm}`,background:dark?`${pal.warm}14`:`${pal.warm}09`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",fontWeight:800,
            color:pal.warmT,marginBottom:"0.3rem"}}>f″ &lt; 0 → maximum</div>
          <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.6}}>
            The slope is falling as you pass through. It sits at zero here, so it was{" "}
            <b style={{color:pal.warmT}}>positive just before</b> and{" "}
            <b style={{color:pal.warmT}}>negative just after</b>. Climbing, then falling. That is
            a peak, and you did not consult anything to know it.
          </div>
        </div>
        <div style={{borderRadius:12,padding:"0.85rem 1rem",
          border:`2px solid ${pal.sage}`,background:dark?`${pal.sage}14`:`${pal.sage}09`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",fontWeight:800,
            color:pal.sageT,marginBottom:"0.3rem"}}>f″ &gt; 0 → minimum</div>
          <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.6}}>
            The slope is rising through zero, so it was{" "}
            <b style={{color:pal.sageT}}>negative before</b> and{" "}
            <b style={{color:pal.sageT}}>positive after</b>. Falling, then climbing. A valley.
          </div>
        </div>
      </div>
      <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.72,marginTop:"0.75rem"}}>
        {/* "the table" was a sign table that is no longer on the slide. */}
        The case the two cards above do not cover: <b style={{color:pal.sandT}}>f″ = 0 tells you nothing</b>. Look
        at x³ at the origin, slope zero, neither peak nor valley. When f″ is zero, go and watch
        what f′ does on each side.
      </div>
    </div>

    {/* Collapsible method */}
    <button onClick={()=>setShowMethod(m=>!m)}
      style={{width:"100%",textAlign:"left",background:"none",
        border:`1.5px solid ${pal.bdr}`,borderRadius:12,padding:"0.7rem 1rem",
        cursor:"pointer",marginBottom:"0.7rem",
        display:"flex",justifyContent:"space-between",alignItems:"center",
        fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:600,color:pal.ink}}>
      <span>The optimisation method, in five steps</span>
      <span style={{color:pal.ink2}}>{showMethod?"▲":"▼"}</span>
    </button>
    {showMethod&&<motion.div initial={{opacity:0,y:-6}} animate={{opacity:1,y:0}}
      style={{borderRadius:12,overflow:"hidden",marginBottom:"0.9rem"}}>
      <div style={{background:pal.sageF,padding:"0.65rem 1.1rem"}}>
        {/* The whole method compressed into one strip, set no smaller than
            the captions around it. */}
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",color:"#fff",fontWeight:700,lineHeight:1.5}}>
          one variable → f′=0 → f″ confirms → f values it
        </div>
      </div>
      <div className="kaus-cardx" style={{background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.11)",
        padding:"0.9rem 1.1rem",borderRight: `1.5px solid ${pal.sage}`, borderBottom: `1.5px solid ${pal.sage}`, borderLeft: `1.5px solid ${pal.sage}`,borderTop:"none",
        display:"flex",flexDirection:"column",gap:"0.5rem"}}>
        {/* THE STEP THAT WAS MISSING, AND THE ONLY ONE THE WORD PROBLEMS
            TURN ON. Every step here assumed f was already written, while
            both optimisation questions in this chapter's bank hand over a
            situation instead: 200 m of fence along a river, a box of fixed
            volume. The work those need is the setting up, and leaving it
            out is what makes a reader think the answer is a shape they are
            supposed to know rather than one the function hands back. */}
        {[["1. One variable","Write the thing you want as a function, then use the constraint to get rid of every variable but one."],
          ["2. Differentiate","Find f′(x)."],
          ["3. f′(x) = 0","Solve. These are candidates only."],
          ["4. Compute f″","Positive → min. Negative → max. Zero → investigate further."],
          ["5. Evaluate f","Substitute x back to get the actual value."],
        ].map(([l,r])=>(
          <div key={l} style={{display:"flex",gap:"0.9rem",alignItems:"baseline"}}>
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
              color:pal.sageT,fontWeight:700,minWidth:126,flexShrink:0}}>{l}</span>
            <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
              color:pal.ink,lineHeight:1.6}}>{r}</span>
          </div>
        ))}
      </div>
    </motion.div>}

    {/* Two-step question */}
    <div className="kaus-cardx" style={{background:pal.bg2,border:`1px solid ${pal.bdr}`,borderRadius:12,
      padding:"1.2rem 1.4rem"}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",letterSpacing:"0.2em",
        textTransform:"uppercase",color:pal.sandT,marginBottom:"0.8rem"}}>Your turn</div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
        lineHeight:1.8,marginBottom:"0.9rem"}}>
        f(x) = x² − 4x + 7 &nbsp;·&nbsp; f′(x) = 2x − 4
      </div>
      {/* Each question is named by what it is ABOUT, with a coachTip and a
          takeaway of its own. "Step 1" and "Step 2" say where the reader is
          in a sequence and nothing about what is being asked. */}
      {/* `quick`: one line of algebra. The two questions in this box
          deliberately carry different flavours so the pair does not read as
          one long form. */}
      {/* The coachTip belongs to this f, not to the x³ − 3x + 1 worked example
          above it: 2x − 4 = 0 is linear and yields a single root, and f″ = 2 is
          positive everywhere, so nothing here is a maximum and there is no
          shortlist to choose from. What f′ = 0 still withholds is the kind of
          point, and that is what the tip points at. */}
      {/* The tip opened by repeating the bridge above it, in almost the same
          words, and called 2x − 4 = 0 linear algebra: it is a linear equation,
          which is a different subject. The bridge keeps the "one line of
          algebra" point and the tip now carries only the part the bridge does
          not, that a flat tangent is not yet a verdict. */}
      <MCQ dark={dark} topic="Locating the critical point" accent={pal.sage} flavour="quick"
        correctMsgRef={sharedCorrectRef} wrongMsgRef={sharedWrongRef}
        coachTip="What the answer withholds matters as much as what it gives: a flat tangent is no verdict on the kind of point sitting there."
        q={<>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.85rem",fontWeight:800,
            color:pal.sageT,lineHeight:1.25,marginBottom:"0.4rem"}}>2x − 4 = 0</div>
          <div style={{fontSize:"1.3rem",fontWeight:700,color:pal.ink,lineHeight:1.5}}>
            Where does the slope <b style={{color:pal.sageT}}>vanish</b>?
          </div>
        </>}
        options={["x = 2","x = 4","x = −2","x = 0"]}
      wrongNotes={[
        null,
        "4 is the constant on its own. The 2 multiplying x still has to be divided out: 2x = 4 gives x = 2.",
        "A sign crossed the equals the wrong way. 2x − 4 = 0 means 2x = +4.",
        "x = 0 is where the curve meets the y-axis, not where its slope dies. Put 0 into 2x − 4 and it gives −4.",
      ]}
        correct={0}
        explanation={<>
          2x − 4 = 0 gives <strong>x = 2</strong>.
          <ExNote dark={dark} accent={pal.sage} label="What you have not shown yet">
            That is a candidate and nothing more: all you have established is that the tangent is flat
            there, not whether it is a peak, a valley or neither.
          </ExNote>
        </>}
        takeaway={<>f′ = 0 never answers the question on its own. It narrows an infinite line down to a short list of suspects, and something else has to convict them.</>}
        hint="Decide first what a vanishing slope is a statement about: the height of the curve, or its rate. Then read the equation on the screen as exactly that statement."
        onAnswer={v=>{if(v){pi.clearWrong();setStep1Ok(true)}else{pi.bumpWrong("There is no calculus left in this step. Read 2x − 4 = 0 as a sentence about x and say what it forbids.")}}}
      />
      {/* `trap`: 7 is the constant term sitting in plain sight in the
          question, and substituting into f' instead of f lands on it. */}
      {step1Ok&&<MCQ dark={dark} topic="Evaluating f at the critical point" accent={pal.sage} flavour="trap"
        correctMsgRef={sharedCorrectRef} wrongMsgRef={sharedWrongRef}
        coachTip="Two functions are on the screen and only one of them returns a height. Decide which before you substitute."
        q={<>
          <div style={{display:"flex",flexWrap:"wrap",gap:"0.45rem",marginBottom:"0.5rem"}}>
            {["f(x) = x² − 4x + 7","critical x = 2","f″ = 2 > 0"].map(t=>(
              <span key={t} style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
                fontWeight:700,color:pal.ink2,padding:"0.3rem 0.75rem",borderRadius:999,
                border:`1.5px solid ${pal.bdr}`,background:pal.card}}>{t}</span>
            ))}
          </div>
          <div style={{fontSize:"1.3rem",fontWeight:700,color:pal.ink,lineHeight:1.5}}>
            How <b style={{color:pal.sageT}}>low</b> does it actually go?
          </div>
        </>}
        options={["3","7","−1","11"]}
      wrongNotes={[
        null,
        "7 is f(0), the y-intercept. The question asks for the height at the critical point, and that is x = 2.",
        "A sign slipped: 4 − 8 + 7 comes to 3. Take the three terms left to right.",
        "That is 4 + 7 with the middle term dropped. At x = 2 the −4x is worth −8.",
      ]}
        correct={0}
        explanation={<>
          <ExSteps dark={dark} accent={pal.sage} steps={[
            <>Substitute x = 2 into the original f: f(2) = 4 − 8 + 7 = <strong>3</strong>.</>,
            <>And f″ = <strong>2</strong>, positive everywhere, so the slope is rising through zero and this is a genuine minimum.</>,
            <>The vertex sits at <strong>(2, 3)</strong>.</>,
          ]}/>
          <ExNote dark={dark} accent={pal.warm} label="Why 7 was never the answer">
            <strong>7</strong> is f(0), the y-intercept, which is where people land when they substitute
            into the wrong place.
          </ExNote>
        </>}
        takeaway={<>A critical point has two numbers, and they answer different questions. x = 2 says where the minimum happens; f(2) = 3 says what the minimum is. An optimisation answer is almost never complete without both.</>}
        hint="You have the where. The question asks the how much, so the only decision is which of the two functions on the screen actually carries a height."
        onAnswer={v=>{if(v){pi.clearWrong();setAns(true)}else{pi.bumpWrong("7 is f(0), the number you can read off without doing anything, and 0 is not where the minimum is. You already have the x, so feed it to f rather than to f′.")}}}
      />}
    </div>

    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"0.9rem 1rem",borderRadius:12,margin:"0.8rem 0",
        background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.11)",
        border:`1.5px solid ${pal.sage}`,fontSize:"1.2rem",color:pal.ink,lineHeight:1.85}}>
        The method always has the same four steps. The algebra changes; the reasoning never does.
      </div>
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label="f′(x)=0 → candidates · f″ → confirm max/min"/>
      <Next dark={dark} onClick={next} label="The slope of the slope →"/>
    </motion.div>}
  </>
}

function Deriv_S5({next,dark}){
  const figRef = useRef(null), figK = useFigK(figRef)
  const tally = useSlideTallies()
  const pal=P(dark)
  const[view,setView]=useState("up")
  // Any change of view is a new page for the reader, and a new page
  // starts at the top of itself. Landing to slides, slides to practice
  // and back again all change the page without changing the slide, so
  // nothing else in the app was resetting the scroll for them.
  useEffect(()=>{ scrollPageToTop() },[view])
  const[ans,setAns]=useState(null)
  const ok=ans
  // The two buttons that reveal the two shapes carry no sign until the call
  // is in. Printing "f'' > 0" and "f'' < 0" on them, with the paragraph under
  // the plot reading the three tangent slopes aloud and drawing the
  // conclusion, means pressing a button only tells the reader the button
  // works. The shape is dealt as a bowl with no sign anywhere on it, the
  // reader reads the slopes, calls their direction and then calls the sign of
  // f'' on the FALLING arm, where the trap lives, because f' < 0 and f'' > 0
  // sit on top of each other there and most people collapse the two. The
  // commit puts the signs on the toggle, unlocks the hill, and says whether
  // the call held.
  const[called,setCalled]=useState(false)
  const[hits,setHits]=useState([])
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",7000)},[])

  const isUp=view==="up"

  const callRows=[
    { ask:<>Read the three numbers printed on the tangents, left to right. They go:</>,
      options:["Up: −2.4, then 0, then +2.4",
               "Down: +2.4, then 0, then −2.4",
               "Nowhere: −2.4 and +2.4 are the same steepness, just mirrored"],
      correct:0,
      notes:[
        null,
        "Those are the same three numbers read right to left. On the near side of the turning point the tangent leans downhill, so the first of the three readings is the negative one.",
        "Same steepness, opposite sign, and the sign is what the question is about. −2.4 and +2.4 are two different slopes, one going down and one going up.",
      ] },
    { ask:<>On the left arm the curve is heading downhill. What is f″ doing there?</>,
      options:["Negative too: the curve is going down, so its derivatives go down with it",
               "Positive: the slope is negative but rising, on its way up to zero",
               "Zero: the slope only starts changing once the curve turns at the bottom"],
      correct:1,
      notes:[
        "Going down is a fact about f. f″ reports whether the SLOPE is rising or falling, and on that arm the slope climbs from −2.4 towards 0, which is a rise.",
        null,
        "The slope is changing the whole way along: −2.4 at the left tangent and 0 at the bottom. f″ is zero only where the slope holds still.",
      ] },
  ]
  const activeCol=isUp?"#2878d8":"#c03050"

  const W=300, H=175
  const f   =isUp?(x=>x*x):(x=>-x*x+4)
  const fp  =isUp?(x=>2*x):(x=>-2*x)
  const sx=v=>18+(v+2.2)/4.4*(W-28)
  const sy=v=>H-18-(v/5.5)*(H-28)

  const pts=(()=>{const p=[];for(let i=0;i<80;i++){const xv=-2.1+i/79*4.2,yv=f(xv);if(yv<-0.3||yv>5)continue;p.push(`${p.length===0?"M":"L"}${sx(xv).toFixed(1)},${sy(yv).toFixed(1)}`)}return p.join(" ")})()

  const tanPts=[-1.2,0,1.2]


  // Pi watched this question in silence before. A miss now brings a real
  // hand on the first attempt, because a second blind guess teaches nothing.
  const pi = useCoachCompanion({ dark, wrongThreshold: 1 })

  return <>
    <CoachTakeover {...pi.takeoverProps}/>
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        // This answered the slide. The headline asks "steepness is not the
        // whole story" and the body spends a paragraph building the question
        // that the second derivative answers; the beat had already answered
        // it, so the question arrived to a reader who no longer had one.
        text:"Take the derivative of the derivative. Before you read on, decide what you think that could possibly tell you." },
    ]}/>
    {/* A route: one beat at a time, the way on says where it goes, and
        nothing the reader has not reached yet sits below them. */}
    <Path stack dark={dark} col={pal.sand} beats={[
      {node:<>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={pal.sand}>The Second Derivative</SlideEyebrow>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(2rem,8.4vw,2.8rem)",fontWeight:800,
        color:pal.ink,lineHeight:1.15,letterSpacing:"-0.015em",marginBottom:"0.7rem"}}>
        Steepness is not the whole story.
      </div>

      {/* THE SLIDE OPENED ON A TWO-ROW GLOSSARY: f′ "slope", f″ "slope of
          the slope", with their meanings attached, before anything had been
          asked. Two symbols to file away. What a curious reader wants first
          is the reason anybody went looking for a second derivative at all,
          and that reason is a thing the first one cannot tell you: whether
          a slope is improving or giving out. The symbols then arrive as
          names for something already wanted. */}
      {/* AND IT IS NOT THE READER'S FIRST SIGHT OF f″. Optimisation, one
          page back, used its sign to tell a peak from a valley and said in
          one line what it measures. A page that then opens as though the
          thing were new is the defect this whole pass is about: the reader
          would be meeting a notion twice instead of following an argument
          once. So the debt is named first. What was borrowed there was its
          SIGN AT ONE POINT, with the flat tangent doing the rest of the
          work; what this page owes is the quantity itself, everywhere, and
          the one place where it says something no slope ever can. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",color:pal.ink,
        lineHeight:1.7,marginBottom:"0.9rem"}}>
        You borrowed this one page early: sorting a peak from a valley needed to know which way
        the slope was travelling, and f″ was handed over on the spot with a single line to its
        name. It is worth more than that one job.
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",color:pal.ink,
        lineHeight:1.7,marginBottom:"0.9rem"}}>
        You have a curve and you can ask how steep it is anywhere. Here is a question that
        answer cannot settle: is the climb <b style={{color:pal.sandT}}>getting easier or
        getting worse?</b> A hill rising at 10% and a hill rising at 10% feel identical to the
        slope, and completely different to walk, if one is flattening out and the other is
        about to turn into a wall.
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",color:pal.ink,
        lineHeight:1.7,marginBottom:"1rem"}}>
        So ask the same question twice. The slope has its own slope: take{" "}
        <span style={{fontFamily:"'DM Mono',monospace",color:pal.sandT,fontWeight:700}}>f′</span>,
        the curve that reports the steepness, and find <i>its</i> steepness. That one gets
        written{" "}
        <span style={{fontFamily:"'DM Mono',monospace",color:pal.sandT,fontWeight:700}}>f″</span>,
        and it says which way the slope itself is travelling: up towards positive, or down
        towards negative. Not how steep the curve is. A falling curve can have a rising slope.
      </div>

      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(2rem,8.4vw,2.8rem)",fontWeight:800,
        color:pal.ink,lineHeight:1.15,letterSpacing:"-0.015em",marginBottom:"0.7rem"}}>
        f″ tells you the shape of the shape.
      </div>
    </motion.div>

    {/* Toggle + SVG */}
    <DoPill dark={dark} color={pal.sand} cue={called?"↔":"↕"}>
      {called?"Flip the shape":"Read the three slopes"}
    </DoPill>
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.2}}
      style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",
        boxShadow:dark?"0 6px 32px rgba(0,0,0,0.5)":"0 6px 28px rgba(0,0,0,0.12)"}}>

      {/* Before the call there is nothing to toggle and nothing to read off a
          label, only the dealt shape named as a shape. A sub-label printing
          f'' > 0 here is what the reader is about to claim. */}
      {!called&&<div style={{padding:"0.85rem 1rem",textAlign:"center",
        background:dark?"linear-gradient(135deg,#2878d840,#2878d820)":"linear-gradient(135deg,#2878d818,#2878d80a)",
        borderBottom:"3px solid #2878d8"}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
          letterSpacing:"0.14em",textTransform:"uppercase",color:pal.ink2,marginBottom:"0.15rem"}}>
          Dealt to you
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:700,color:TXT("#2878d8", dark)}}>
          🥣  f(x) = x², a bowl
        </div>
      </div>}
      {called&&<div style={{display:"grid",gridTemplateColumns:"1fr 1fr"}}>
        {[{k:"up",label:"🥣  Concave up",sub:"f″ > 0",col:"#2878d8"},
          {k:"down",label:"⛰️  Concave down",sub:"f″ < 0",col:"#c03050"}].map(({k,label,sub,col})=>(
          <button key={k} onClick={()=>setView(k)}
            style={{padding:"0.85rem 0.8rem",borderTop: "none", borderRight: "none", borderLeft: "none",cursor:"pointer",
              background:view===k
                ?dark?`linear-gradient(135deg,${col}40,${col}20)`:`linear-gradient(135deg,${col}18,${col}0a)`
                :dark?"#181410":"#f8f4ee",
              borderBottom:`3px solid ${view===k?col:pal.bdr}`,
              transition:"all 0.25s",textAlign:"center"}}>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
              color:TXT(view===k?col:pal.ink2, dark),fontWeight:view===k?700:500,
              marginBottom:"0.15rem"}}>{label}</div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",
              color:TXT(view===k?col:pal.ink2, dark),fontWeight:800,opacity:view===k?1:0.55}}>{sub}</div>
          </button>
        ))}
      </div>}

      {/* SVG */}
      <motion.div key={view} initial={{opacity:0}} animate={{opacity:1}} transition={{duration:0.3}}
        style={{background:dark?"#110e06":"#fdf8f0"}}>
        {/* The first call asks the reader to read the three slope numbers
            off the tangents, left to right, so those three numbers are on
            screen and the label gives them in the same order: that is the
            evidence, and putting them in order is the question. What the
            picture adds to the card beside it is that the three sticks sit
            on one curve and turn as they cross it. */}
        <svg ref={figRef} role="img" aria-label={`A ${isUp?"bowl":"dome"} drawn on a numbered frame, ${isUp?"coming down from the left, bottoming out and rising again to the right":"climbing from the left, topping out and falling away to the right"}. Three short straight sticks rest on it, at x equals minus 1.2, at 0 and at 1.2, each with its own slope written beside it: ${tanPts.map(x=>say(fp(x),1)).join(", then ")}.`}
          viewBox={`0 0 ${W} ${H}`} width="100%" style={{display:"block"}}>
          {[0,1,2,3,4].map(y=><line key={y} x1={18} y1={sy(y)} x2={W-10} y2={sy(y)}
            stroke={dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.04)"} strokeWidth={1}/>)}
          <line x1={18} y1={sy(0)} x2={W-10} y2={sy(0)} stroke={dark?"#4a3a28":"#c8b090"} strokeWidth={1.5}/>
          <line x1={sx(0)} y1={10} x2={sx(0)} y2={H-18} stroke={dark?"#4a3a28":"#c8b090"} strokeWidth={1.5}/>
          {[-2,-1,0,1,2].map(x=><text {...FIG(dark)} key={x} x={sx(x)} y={H-4} fontSize={figPx(12.2, figK, 12)} fontFamily="DM Mono"
            fill={dark?"#8a7a58":"#8a7a60"} textAnchor="middle">{neg(x)}</text>)}
          {[0,1,2,3].map(y=><text {...FIG(dark)} key={y} x={14} y={sy(y)+4} fontSize={figPx(12.2, figK, 12)} fontFamily="DM Mono"
            fill={dark?"#8a7a58":"#8a7a60"} textAnchor="end">{y}</text>)}
          {/* Curve */}
          {pts&&<path d={pts} fill="none" stroke={activeCol} strokeWidth={3.2} strokeLinecap="round"/>}
          {/* Each tangent carries its own slope number, in the curve's
              colour, so the ordering is read off the graph instead of taken
              on trust from a caption claiming the slopes increase or decrease
              left to right. */}
          {tanPts.map(x=>{
            const y=f(x), slope=fp(x), dx=0.7
            const x0=x-dx, x1=x+dx
            const y0=y+slope*(x0-x), y1=y+slope*(x1-x)
            if(sy(y)<8||sy(y)>H-10) return null
            return <g key={x}>
              <line x1={sx(x0)} y1={sy(y0)} x2={sx(x1)} y2={sy(y1)}
                stroke={dark?"rgba(255,255,255,0.55)":"rgba(0,0,0,0.35)"}
                strokeWidth={1.8} strokeLinecap="round"/>
              <circle cx={sx(x)} cy={sy(y)} r={5} fill={activeCol}
                stroke={dark?"#110e06":"#fdf8f0"} strokeWidth={2}/>
              {/* The call below asks the reader to read these three numbers
                  left to right, so they are not the smallest live values on
                  the slide. */}
              {/* The bowl and the hill curve opposite ways, so there is no
                  side of a tangent point that is empty in both views: the
                  3.2px curve ran straight through "−2.4" and "+2.4" and
                  struck the digits out. The label is lifted clear of the
                  dot and carries the panel's own colour as an outline, the
                  same way the coordinate labels elsewhere do. Four of outline
                  was not enough: two a side covers the 3.2px curve where it
                  meets a stem and not where it passes between two digits,
                  which is where it still showed. Seven closes the gaps, and
                  the label also steps toward the inside of the bowl: above a
                  tangent point the curve climbs away on the OUTER side, so
                  that is the side the reading has to leave. */}
              <text {...FIG(dark, 7)} x={sx(x)+(x<0?20:x>0?-20:0)} y={sy(y)-16} fontSize={17} fontFamily="DM Mono"
                fill={activeCol} fontWeight={700} textAnchor="middle">
                {slope===0?"0":neg(`${slope>0?"+":""}${slope.toFixed(1)}`)}
              </text>
            </g>
          })}
          {/* This arrow answers the first call in two characters, so it
              waits for the call. */}
          {called&&<text {...FIG(dark)} x={sx(isUp?-1.75:1.55)} y={sy(0.5)}
            fontSize={13} fontFamily="Fraunces,serif" fill={dark?"rgba(255,255,255,0.6)":"rgba(0,0,0,0.45)"}
            fontStyle="italic">
            {isUp?"slopes ↗":"slopes ↘"}
          </text>}
        </svg>
      </motion.div>

      {/* The insight reads the three slopes, calls them increasing and prints
          the sign of f'', which is both calls and their reasoning, so it is
          the reward for making them and not the preamble. */}
      {called&&<motion.div key={view+"i"} initial={{opacity:0,y:4}} animate={{opacity:1,y:0}}
        className="kaus-cardx" style={{padding:"0.85rem 1.2rem",
          background:dark?"rgba(0,0,0,0.2)":"rgba(255,255,255,0.9)",
          borderTop:`1px solid ${dark?"rgba(255,255,255,0.05)":"rgba(0,0,0,0.05)"}`,
          fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.8}}>
        {/* What is left here is the part only this block does: the arithmetic
            from f' to f'', which is what changes when the shape is flipped.
            Reading the three printed slopes back and calling them increasing
            or decreasing is the reader's own first call, marked right or
            wrong a few inches below. */}
        {isUp
          ?<>Bowl. f′ = 2x, so f″ = d/dx[2x] = <strong style={{color:TXT("#2878d8", dark)}}>+2</strong>, the same positive number at every x. A minimum candidate.</>
          :<>Hill. f′ = −2x, so f″ = d/dx[−2x] = <strong style={{color:TXT("#c03050", dark)}}>−2</strong>, the same negative number at every x. A maximum candidate.</>}
      </motion.div>}
    </motion.div>

      </>},
      {cue:"Call it before the plot answers", node:<>
    {/* The call. Everything it asks about is printed on the plot above it,
        and nothing that answers it is. */}
    <CallIt dark={dark} accent="#2878d8" rows={callRows} committed={called}
      cta="Commit and unlock the flip"
      onCommit={h=>{setHits(h);setCalled(true);tally.mark("callit", h.every(Boolean), true);playSound(h.every(Boolean)?"discover":"wrong")}}/>
    {called&&<motion.div initial={{opacity:0,y:10}} animate={{opacity:1,y:0}}
      className="kaus-cardx" style={{borderRadius:12,padding:"1rem 1.15rem",marginBottom:"0.9rem",
        border:"2px solid #2878d8",background:dark?"rgba(40,120,216,0.12)":"rgba(40,120,216,0.11)"}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
        letterSpacing:"0.12em",textTransform:"uppercase",color:TXT("#2878d8", dark),marginBottom:"0.45rem"}}>
        {hits.every(Boolean)?"Both calls stand":hits.some(Boolean)?"One of the two stands":"Neither call stands"}
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,
        color:pal.ink,lineHeight:1.55,marginBottom:"0.5rem"}}>
        Every slope on the left arm is negative, and they are increasing the whole way down.
      </div>
      {/* THE EXPLANATION WAS SEVEN LINES IN MID-GREY under the line it was
          explaining, which Simone reads as a block to skip. It is two
          sentences of real content, in full ink, with the one word that
          carries the idea in its own colour. */}
      <div style={{fontSize:"1.26rem",color:pal.ink,lineHeight:1.72}}>
        −2.4, then −1, then 0 is a climb, even though not one of those numbers is positive. f″
        reads the <b>direction that list is travelling</b>, never the sign of the numbers in it,
        so a curve can be falling and{" "}
        <strong style={{color:TXT("#2878d8", dark)}}>concave up</strong> at the same moment.
      </div>
      <div style={{fontSize:"1.26rem",color:pal.ink,lineHeight:1.72,marginTop:"0.55rem"}}>
        Which is why f′ can never classify a critical point on its own: it says where the curve
        is heading, and the classification lives in how that heading is changing.
      </div>
    </motion.div>}

      </>},
    ]}/>
    {/* Inflection note */}
    {/* Four beats, one card each: the definition as a lead line, then the
        case and the disclaimer. Run together as one flat paragraph at a
        single size and colour they read as one. */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.35}}
      className="kaus-cardx" style={{padding:"1rem 1.15rem",borderRadius:12,marginBottom:"0.9rem",
        background:dark?"rgba(168,137,62,0.1)":"rgba(168,137,62,0.11)",
        border:`1.5px solid ${pal.sand}`}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
        letterSpacing:"0.12em",textTransform:"uppercase",color:pal.sandT,marginBottom:"0.4rem"}}>
        Inflection point
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:800,
        color:pal.ink,lineHeight:1.4,marginBottom:"0.65rem"}}>
        Where <span style={{color:pal.sandT}}>f″ changes sign</span>, the curve switches from bowl
        to hill, or the other way round.
      </div>
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(212px, 100%), 1fr))",gap:"0.6rem"}}>
        <div style={{borderRadius:12,padding:"0.75rem 0.9rem",
          border:`2px solid ${pal.sand}`,background:dark?`${pal.sand}14`:`${pal.sand}09`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",fontWeight:800,
            color:pal.sandT,marginBottom:"0.25rem"}}>f(x) = x³</div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.6}}>
            f″ = 6x, which changes sign at <b style={{color:pal.sandT}}>x = 0</b>.
          </div>
        </div>
        <div style={{borderRadius:12,padding:"0.75rem 0.9rem",
          border:`2px solid ${pal.ink2}66`,background:dark?"rgba(255,255,255,0.035)":"rgba(0,0,0,0.022)"}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",fontWeight:800,
            color:pal.ink2,marginBottom:"0.25rem"}}>Neither max nor min</div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.6}}>
            Just a change of mood, not a peak and not a valley.
          </div>
        </div>
      </div>
    </motion.div>

    {/* `listen`: the slide says in so many words that f'' = 0 is the only
        case where the test goes quiet, and "cannot determine" is on
        offer. */}
    {/* THE BRIDGE COUNTED RUNS THE READER MAY NOT HAVE SEEN. It claimed the
        slide had just run the f'' sign test twice. Both runs are behind the
        call: "f'' = +2, a minimum candidate" only prints once `called` is in,
        and the hill's -2 needs the flip on top of that, so a reader who has
        tapped nothing has watched it run no times at all. It says what the
        test costs instead, which is true whatever they have tapped. */}
    <MCQ dark={dark} topic="Classifying with f″" flavour="listen"
      accent={pal.sand}
      coachTip="A peak, a valley and some inflections all sit on a flat tangent, so f′(0) = 0 tells you nothing yet. Something else sorts them."
      q={<>
        <div style={{display:"flex",flexWrap:"wrap",gap:"0.45rem",marginBottom:"0.5rem"}}>
          {["f(x) = x⁴ − 4x²","f′(0) = 0","f″(x) = 12x² − 8"].map(t=>(
            <span key={t} style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
              fontWeight:700,color:pal.ink2,padding:"0.3rem 0.75rem",borderRadius:999,
              border:`1.5px solid ${pal.bdr}`,background:pal.card}}>{t}</span>
          ))}
        </div>
        <div style={{fontSize:"1.3rem",fontWeight:700,color:pal.ink,lineHeight:1.5}}>
          The slope is flat at the origin. So what <b style={{color:pal.sandT}}>kind of point</b> is x = 0?
        </div>
      </>}
      options={["Local maximum","Local minimum","Inflection point","Cannot determine"]}
      wrongNotes={[
        null,
        "A minimum needs f″ above zero. Put 0 into 12x² − 8 and it gives −8, so the slope is FALLING through zero: climbing before, falling after.",
        "An inflection needs f″ to change sign there, and f″(0) is −8 rather than 0. The test is decisive exactly when f″ is not zero.",
        "It can be determined: f″(0) comes out −8, and a second derivative that is not zero settles it outright.",
      ]}
      correct={0}
      explanation={<>
        <ExFormula dark={dark} accent={pal.sand} formula="f″(0) = 12·0² − 8 = −8"
          caption={<>Negative, so the slope is falling as it passes through zero: positive just before the
            origin, negative just after, which is a peak. Local <strong>maximum</strong>.</>}/>
        <ExNote dark={dark} accent={pal.sand} label="When the test stays silent">
          The “cannot determine” option would be right only if f″(0) had come out <strong>0</strong>, and it did not.
        </ExNote>
      </>}
      takeaway={<>The second derivative test is decisive exactly when f″ is nonzero at the critical point, and silent when it is zero. Knowing which case you are in is half of using it.</>}
      hint="Put x = 0 into f″ and read only the sign of what comes out. Then ask what that sign says about which way the slope is travelling as it passes through zero, and what shape a curve needs for that to happen."
      onAnswer={v=>{if(v){pi.clearWrong();setAns(true)}else{pi.bumpWrong("12·0² − 8 comes out at −8, so “cannot determine” is not on offer: you have a number. Now read its sign, and say which way a curve bends when that number is negative.")}}}
    />
    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.11)",
        border:`1.5px solid ${pal.sage}`,fontSize:"1.2rem",color:pal.ink,lineHeight:1.85}}>
        f″(0)=−8&lt;0 → concave down → local maximum. One substitution, and the sign settles it.
      </div>
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label="At f′=0: f″>0 → min (bowl) · f″<0 → max (hill) · f″=0 → investigate"/>
      <Next dark={dark} onClick={next} label="When y will not come out →"/>
    </motion.div>}
  </>
}

function Deriv_S6({next,dark}){
  const pal=P(dark)
  // Phase starts at 2, not 0. Behind the button the why, the chain rule on y
  // and the worked example were all invisible, so a reader who tapped nothing
  // got the motivation for implicit differentiation and never saw anything
  // differentiated: no 2x + 2y·(dy/dx) = 0 and no dy/dx = −x/y on the shortest
  // slide in the chapter. The derivation is the slide, so it renders from the
  // start; only the circle, which the reader is asked to call first, waits.
  const[phase,setPhase]=useState(2) // 2=why+key idea+worked, all open · 3=circle
  const[ans,setAns]=useState(null)
  const ok=ans
  // THE SLIDE DIFFERENTIATED THE EQUATION FOR THE READER. Phase 0 argued
  // that both sides may be differentiated, phase 1 explained that y² picks
  // up a dy/dx, phase 2 wrote out the whole derivation, and the only thing
  // the reader was ever asked was to substitute (0,5) into the finished
  // formula. The one move on this slide is what happens to y², and it is a
  // decision with exactly three plausible answers, two of which are the
  // mistakes everybody makes. So it is asked, between the licence to
  // differentiate and the explanation of the chain rule on y, and the rest
  // of the slide is the debrief.
  const[derivPick,setDerivPick]=useState(null)
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",7000)},[])

  const W=280, H=190
  const cx=138, cy=95, r=74
  const px=cx+Math.round(3/5*74), py=cy-Math.round(4/5*74)


  // Pi watched this question in silence before. A miss now brings a real
  // hand on the first attempt, because a second blind guess teaches nothing.
  const pi = useCoachCompanion({ dark, wrongThreshold: 1 })

  return <>
    <CoachTakeover {...pi.takeoverProps}/>
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:"Every y secretly depends on x, and the chain rule does the rest." },
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={pal.sand}>Implicit Differentiation</SlideEyebrow>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(2rem,8.4vw,2.8rem)",fontWeight:800,
        color:pal.ink,lineHeight:1.15,letterSpacing:"-0.015em",marginBottom:"0.7rem"}}>
        When you can’t isolate y, differentiate anyway.
      </div>
      {/* THE THREAD: opens from what the last slide left behind. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.24rem,4vw,1.34rem)",
        fontWeight:500,color:pal.ink,lineHeight:1.6,
        marginTop:"0.75rem",marginBottom:"1rem",
        padding:"0.85rem 1rem",borderRadius:14,
        borderLeft:`5px solid ${pal.sand}`,
        background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>
        Every function so far has arrived tidy: y on one side, x on the other, ready to be
        differentiated. Equations in the wild do not arrive like that. A circle does not, and
        a circle is about as simple as a curve gets.
      </div>
      {/* The equation this whole slide is about, at hero size, with the
          troublesome y picked out in its own colour. */}
      <div style={{textAlign:"center",fontFamily:"'Fraunces',serif",fontSize:"clamp(1.75rem,7.2vw,2.3rem)",
        fontWeight:800,color:pal.ink,lineHeight:1.2,letterSpacing:"-0.02em",
        marginBottom:"0.25rem"}}>
        x² + <span style={{color:pal.warmT}}>y</span>² = 25
      </div>
      <div style={{textAlign:"center",fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
        fontWeight:600,color:pal.ink,marginBottom:"0.9rem"}}>
        Nowhere in there is y written as a function of x. That turns out not to matter.
      </div>
    </motion.div>

    {/* THE PHASES USED TO DELETE EACH OTHER. Written as {phase===N}, pressing
        "The key idea" unmounted "Here is the bit nobody says out loud" and the
        equal-numbers argument it rests on, and pressing "See it applied"
        unmounted the key idea itself, at the moment the worked example starts
        using it. They accumulate now, and the first three are open from the
        start, so the only way on left is the one into the circle. */}
    {/* ── Phase 0: WHY does this even work? ─────────────────────────── */}
    {phase>=0&&(
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}>
        <div style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",
          boxShadow:dark?"0 6px 32px rgba(0,0,0,0.5)":"0 6px 28px rgba(0,0,0,0.12)"}}>
          <div className="kaus-cardx" style={{background:dark?"#0e1218":"#1a2438",padding:"1rem 1.3rem"}}>
            {/* The load-bearing idea is the equals sign, and it fits in one
                sentence, so it leads. Opening on the obstacle and working it
                in full, a circle is not a function, one x gives two y values,
                here is the top half, here is the bottom half, and only then
                that none of it is needed, teaches the detour before the idea.
                The two halves survive as the thing that gets skipped. */}
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
              color:"rgba(255,255,255,0.9)",fontWeight:700,marginBottom:"0.5rem"}}>
              Here is the bit nobody says out loud:
            </div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
              color:"rgba(255,255,255,0.65)",lineHeight:1.8}}>
              On that circle, x²+y² and 25 are <b style={{color:"#fff"}}>the same number</b>{" "}
              everywhere. Two things equal all the way along cannot change at different rates, so
              you can differentiate both sides. Nobody asked for y on its own.
            </div>
          </div>
          <div className="kaus-cardx" style={{background:dark?"rgba(10,18,30,0.5)":"rgba(230,238,255,0.95)",
            padding:"0.85rem 1.3rem",borderTop:"1px solid rgba(100,130,255,0.15)",
            fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.85}}>
            Which is a relief, because a circle is not a function: one x, two y values. The usual
            escape is to cut it in half, y=√(25−x²) on top and y=−√(25−x²) underneath.
            <br/><br/>
            <strong style={{color:pal.warmT}}>You do not have to.</strong>{" "}
            Differentiate x²+y²=25 as written and one formula covers the whole circle, bar the
            two points where it stands vertical.
          </div>
        </div>
        {/* No button here any more. A tick pill reading "✓ The key idea" would
            claim a tap the reader has not made, and the idea it used to gate is
            now simply the next card down. */}
      </motion.div>
    )}

    {/* The one decision on the slide, before the answer is written out. */}
    <div style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",
      border:`2px solid ${pal.warm}55`}}>
      <div style={{padding:"0.8rem 1.2rem",background:dark?`${pal.warm}14`:`${pal.warm}09`,
        borderBottom:`1.5px solid ${pal.warm}30`,
        fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,
        color:pal.warmT,textTransform:"uppercase",letterSpacing:"0.06em"}}>
        Your turn first
      </div>
      <div className="kaus-cardx" style={{padding:"1rem 1.2rem",background:dark?"rgba(0,0,0,0.15)":"#fff"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
          lineHeight:1.7,marginBottom:"0.75rem"}}>
          So differentiate both sides of <b style={{color:pal.warmT}}>x² + y² = 25</b> with
          respect to x, term by term. Which line comes out?
        </div>
        <div style={{display:"flex",flexDirection:"column",gap:"0.5rem"}}>
          {[
            {m:"2x + 2y = 0", ok:false,
             note:<>This differentiates y² as if y were a number sitting still. It is not: every
               point on the circle pairs a y with an x, so y moves when x does, and whatever is
               true of y² has to account for that.</>},
            {m:"2x + 2y·(dy/dx) = 0", ok:true,
             note:<>Right. x² gives 2x, the 25 gives 0, and y² is really [y(x)]², an outside
               square around an inside y, so the chain rule puts the derivative of the inside,
               dy/dx, on the outside of 2y.</>},
            {m:"2x + 2y·(dy/dx) = 25", ok:false,
             note:<>The left side is right and the right side is not: 25 is a constant, and a
               constant does not move however hard x moves, so d/dx[25] = 0.</>},
          ].map(({m,ok:good,note},i)=>{
            const decided=derivPick!==null, mine=derivPick===i
            const col=good?pal.sage:"#A32D2D"
            return(
              <div key={i}>
                <motion.button disabled={decided}
                  onClick={()=>{if(derivPick===null){setDerivPick(i)
                    if(good){pi.clearWrong()}else{pi.bumpWrong("Look at the y² term on its own. y is not a free letter here: the circle ties it to x, so y² is a function of a function.")}
                  }}}
                  animate={mine&&!good?{x:[0,-7,7,-5,5,0]}:{x:0}}
                  transition={{x:{duration:0.42}}}
                  whileHover={decided?{}:{y:-2,boxShadow:`0 6px 18px ${pal.warm}33`}}
                  whileTap={decided?{}:{scale:0.98}}
                  style={{width:"100%",textAlign:"left",cursor:decided?"default":"pointer",
                    borderRadius:12,padding:"0.7rem 0.9rem",boxSizing:"border-box",
                    border:`2px solid ${decided?(good?col:pal.bdr):pal.warm+"55"}`,
                    opacity:decided&&!good&&!mine?0.5:1,
                    background:decided
                      ?(good?(dark?`${col}1a`:`${col}0d`):(dark?"rgba(0,0,0,0.2)":"#fff"))
                      :(dark?`${pal.warm}0e`:`${pal.warm}07`),
                    fontFamily:"'DM Mono',monospace",fontSize:"1.4rem",fontWeight:800,
                    color:TXT(decided?(good?col:pal.ink2):pal.ink, dark),lineHeight:1.4}}>
                  {m}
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

    {/* ── Phase 1: THE KEY IDEA, chain rule on y ─────────────────────── */}
    {derivPick!==null&&phase>=1&&(
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}>
        <div style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",
          boxShadow:dark?"0 6px 32px rgba(0,0,0,0.5)":"0 6px 28px rgba(0,0,0,0.12)"}}>
          <div className="kaus-cardx" style={{background:dark?"#100e04":"#1e1c08",padding:"1rem 1.3rem"}}>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
              color:"rgba(255,255,255,0.9)",fontWeight:700,marginBottom:"0.7rem"}}>
              What you just worked out, with a name on it:
            </div>
            {/* The one object this slide exists to teach is at hero size,
                with the factor the chain rule adds picked out on its own. At
                body size it sits smaller than the sentence explaining it,
                under a header calling it "the one thing to understand". */}
            {/* This panel is near-black in BOTH themes, so the page text
                variants are the wrong ones here: warmT and sageT are walked
                toward the paper's opposite and printed dark on dark, 2.93:1
                and 2.19:1. These are the same two hues lifted for this
                surface, 7.00 and 8.90. */}
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.85rem,7.4vw,2.4rem)",
              fontWeight:800,color:"#e8905a",marginBottom:"0.55rem",lineHeight:1.25,
              letterSpacing:"-0.015em"}}>
              d/dx[y²] = 2y · <span style={{color:"#fff"}}>dy/dx</span>
            </div>
            {/* THE REASON WAS JUST GIVEN, BY THE READER. The question above
                 ends on "y² is really [y(x)]², so the chain rule puts dy/dx on
                 the outside of 2y", and this panel used to print that same
                 sentence again two inches lower. The equation keeps the hero
                 treatment, since it is the thing the slide is named after; the
                 explanation does not get a second airing. */}
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
              color:"rgba(255,255,255,0.75)",lineHeight:1.75}}>
              {/* "Everything below is bookkeeping around it" told a reader
                  the rest of the slide was clerical. It is a worked example
                  and the one line on when to reach for this, and neither is
                  clerical. What the sentence was reaching for is better said
                  about dy/dx itself. */}
              That trailing <b style={{color:"#fff",whiteSpace:"nowrap"}}>dy/dx</b> is the whole
              of implicit differentiation: the footprint y leaves every time you differentiate
              past it, without ever having to know what y is.
            </div>
            {/* A line on when to reach for this. The reason implicit
                differentiation matters is not that isolating y is tedious: it
                is that for most equations it is impossible, and for many of
                the rest it splits one curve into two functions. */}
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
              color:"rgba(255,255,255,0.78)",lineHeight:1.7,marginTop:"0.5rem"}}>
              Reach for it whenever y refuses to come out on its own, which is most of the time
              once an equation has more than a couple of terms. Even here, where you could solve
              for y, doing so would split one circle into two separate square-root functions.{" "}
              <strong style={{color:"#88c8ac"}}>Differentiating implicitly keeps it as one curve, and one formula</strong>.
            </div>
          </div>
          <div className="kaus-cardx" style={{background:dark?"rgba(20,18,4,0.5)":"rgba(255,248,220,0.95)",
            padding:"0.85rem 1.3rem",borderTop:`1px solid ${pal.warm}25`,
            display:"flex",flexDirection:"column",gap:"0.6rem"}}>
            {/* The y² row used to print d/dx[y²] = 2y·(dy/dx) with the reason
                "y depends on x: chain rule adds dy/dx", which is the hero
                equation and its "why" again, two inches lower. The strip now
                covers the three shapes the hero does NOT: x on its own, x and
                y multiplied, and a bare constant. */}
            {[
              {ex:"d/dx[x²]",res:"= 2x",note:"x is the variable, so the plain power rule is all you need"},
              {ex:"d/dx[xy]",res:"= y + x·(dy/dx)",note:"both letters in one term: product rule first, then dy/dx on the y"},
              {ex:"d/dx[25]",res:"= 0",note:"a constant does not move, whatever x does"},
            ].map(({ex,res,note})=>(
              /* Three fixed-ish columns left the note about 24 px wide inside a
                 phone-width card, so it broke to one word per line against the
                 right edge. As a wrapping flex row the note keeps the rest of a
                 wide line and drops to a full line of its own when it cannot. */
              <div key={ex} style={{display:"flex",flexWrap:"wrap",
                alignItems:"baseline",gap:"0.2rem 0.5rem"}}>
                <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",
                  color:pal.warmT,fontWeight:700,minWidth:112}}>{ex}</span>
                <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",
                  color:pal.sageT,fontWeight:700}}>{res}</span>
                <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
                  color:pal.ink2,lineHeight:1.4,
                  flex:"1 1 min(100%, 15rem)",minWidth:0}}>{note}</span>
              </div>
            ))}
          </div>
        </div>
        {/* Same reason: the worked example that used to sit behind this button
            now follows straight on underneath it. */}
      </motion.div>
    )}

    {/* ── Phase 2: WORKED EXAMPLE, concise and visual ────────────────── */}
    {derivPick!==null&&phase>=2&&(
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}>
        <div style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",
          boxShadow:dark?"0 6px 32px rgba(0,0,0,0.5)":"0 6px 28px rgba(0,0,0,0.12)"}}>
          <div className="kaus-cardx" style={{background:dark?"#0e1008":"#f0f4e8",padding:"0.85rem 1.3rem",
            borderBottom:`1px solid ${pal.bdr}`,
            fontFamily:"'Fraunces',serif",fontSize:"1.4rem",color:pal.ink,fontWeight:800,
            letterSpacing:"-0.01em"}}>
            Find dy/dx for x²+y²=25
          </div>
          <div className="kaus-cardx" style={{padding:"1rem 1.3rem",
            display:"flex",flexDirection:"column",gap:"0.7rem"}}>
            {[
              {step:"Differentiate both sides:",
               math:"2x + 2y·(dy/dx) = 0",
               note:"The dy/dx appears automatically on the y² term, and there is no second step."},
              {step:"Isolate dy/dx:",
               math:"dy/dx = −x / y",
               note:"Solve algebraically. Done. One formula for the whole circle, everywhere but the two points where y = 0 and the tangent stands vertical."},
              {step:"At (3, 4):",
               math:"dy/dx = −3/4",
               note:"Slope −3/4: the tangent at (3,4) tips downward, exactly as the circle’s geometry demands."},
            ].map(({step,math,note},i)=>(
              <motion.div key={i} initial={{opacity:0,x:-8}} animate={{opacity:1,x:0}}
                transition={{delay:i*0.1}}
                style={{padding:"0.75rem 0.9rem",borderRadius:12,
                  background:dark?"rgba(255,255,255,0.03)":"rgba(0,0,0,0.02)",
                  border:`1px solid ${pal.bdr}`}}>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700,
                  letterSpacing:"0.06em",textTransform:"uppercase",
                  color:pal.ink2,marginBottom:"0.3rem"}}>{step}</div>
                {/* The algebra is the object of each step, so it is set above
                    the note explaining it. */}
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.5rem",
                  color:pal.warmT,fontWeight:800,marginBottom:"0.35rem",lineHeight:1.35}}>{math}</div>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
                  color:pal.ink2,lineHeight:1.5}}>{note}</div>
              </motion.div>
            ))}
          </div>
        </div>
        <motion.button whileHover={{x:4}} whileTap={{scale:0.97}}
          onClick={()=>setPhase(3)}
          style={{background:"#7050d0",border:"none",borderRadius:12,
            padding:"0.7rem 1.5rem",color:"#fff",fontSize:"1.12rem",
            fontWeight:700,cursor:"pointer",
            boxShadow:"0 4px 16px rgba(112,80,208,0.4)"}}>
          See it on the circle →
        </motion.button>
      </motion.div>
    )}

    {/* ── Phase 3: CIRCLE SVG + question ────────────────────────────── */}
    {phase>=3&&(
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}>
        <div style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",
          boxShadow:dark?"0 6px 32px rgba(0,0,0,0.5)":"0 6px 28px rgba(0,0,0,0.12)"}}>
          <div style={{background:dark?"#0e1220":"#1a2438",
            padding:"0.7rem 1.1rem",
            fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",lineHeight:1.5,
            color:"rgba(255,255,255,0.82)",fontWeight:700}}>
            x²+y²=25 · dy/dx=−x/y · tangent at (3,4): slope=−3/4
          </div>
          <div style={{background:dark?"#0e1220":"#f0f4fc"}}>
            {/* The bar above gives the equation and the slope at 3, 4. The
                circle shows the one thing the algebra does not: the tangent
                and the radius to the same point standing square to each
                other. The flat tangent at the top waits for the reader's
                call, so the label waits with it. */}
            <svg role="img" aria-label={`A circle of radius 5 on a numbered frame, centred on the origin. A radius is drawn out to the point 3, 4 on the rim, and a straight tangent crosses the rim there, leaning down to the right at right angles to that radius, labelled slope equals minus three quarters.${
                ok?" At the very top of the circle a second tangent is now drawn, perfectly level, labelled slope equals 0.":""}`}
              viewBox={`0 0 ${W} ${H}`} width="100%" style={{display:"block"}}>
              {[-4,-2,0,2,4].map(v=>[
                <line key={`vx${v}`} x1={cx+v/5*r} y1={15} x2={cx+v/5*r} y2={H-15}
                  stroke={dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.04)"} strokeWidth={1}/>,
                <line key={`hy${v}`} x1={15} y1={cy+v/5*r} x2={W-15} y2={cy+v/5*r}
                  stroke={dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.04)"} strokeWidth={1}/>
              ])}
              <line x1={cx} y1={15} x2={cx} y2={H-15} stroke={dark?"#4a3a28":"#c8b090"} strokeWidth={1.5}/>
              <line x1={15} y1={cy} x2={W-15} y2={cy} stroke={dark?"#4a3a28":"#c8b090"} strokeWidth={1.5}/>
              {[[-5,0],[5,0],[0,-5],[0,5]].map(([x,y])=>(
                <text key={`${x}${y}`}
                  x={cx+x/5*r+(x!==0?5:0)} y={cy-y/5*r+(y!==0?-6:15)}
                  fontSize={12} fontFamily="DM Mono"
                  fill={dark?"#8a7a58":"#8a7a60"} textAnchor="middle">
                  {x!==0?x:y}
                </text>
              ))}
              <circle cx={cx} cy={cy} r={r} fill="none" stroke={pal.warm} strokeWidth={2.8}/>
              <line x1={cx} y1={cy} x2={px} y2={py}
                stroke={dark?"rgba(255,255,255,0.18)":"rgba(0,0,0,0.15)"}
                strokeWidth={1.5} strokeDasharray="4,3"/>
              {/* Screen y points down, so these endpoints, down to the right,
                  are the slope of -3/4 that the label beside the line, the
                  header strip above it and the worked example one phase back
                  all state. Running from (px-48, py+36) to (px+48, py-36)
                  rises to the right on screen, which is +3/4, and the drawing
                  is the thing a reader believes. The 44 keeps the upper end
                  inside the viewBox. */}
              <line x1={px-44} y1={py-33} x2={px+44} y2={py+33}
                stroke="rgba(112,80,208,0.9)" strokeWidth={2.8} strokeLinecap="round"/>
              <circle cx={px} cy={py} r={8}
                fill={pal.sand} stroke={dark?"#0e1220":"#f0f4fc"} strokeWidth={2.5}/>
              <text x={px+12} y={py-12} fontSize={13} fontFamily="DM Mono"
                fill={TXT(pal.sand, dark)} fontWeight={700}>(3, 4)</text>
              {/* Kept inside the viewBox on purpose: do not move this label
                  back out to the right. It follows the tangent to its lower
                  end. */}
              <text x={px+46} y={py+46} textAnchor="end" fontSize={13} fontFamily="Fraunces,serif"
                fill="rgba(112,80,208,0.9)" fontWeight={700}>slope = −3/4</text>
              {/* Once the answer is earned, the point and its flat tangent
                  are drawn on the circle and stay there, rather than the
                  answer arriving only as a sentence. */}
              {ok&&<g>
                <motion.line x1={cx-34} y1={cy-r} x2={cx+34} y2={cy-r}
                  stroke={pal.sage} strokeWidth={2.8} strokeLinecap="round"
                  initial={{opacity:0}} animate={{opacity:1}}/>
                <circle cx={cx} cy={cy-r} r={7} fill={pal.sage}
                  stroke={dark?"#0e1220":"#f0f4fc"} strokeWidth={2.5}/>
                <text x={cx+40} y={cy-r+5} fontSize={13} fontFamily="DM Mono"
                  fill={TXT(pal.sage, dark)} fontWeight={700}>slope = 0</text>
              </g>}
            </svg>
          </div>
        </div>
      </motion.div>
    )}

    {phase>=3&&<>
      {/* `predict`: the flat tangent at the top of the circle is drawn on the
          SVG above only once this is answered, so the call really does come
          before the reveal. */}
      <MCQ dark={dark} topic="Reading dy/dx off a circle" flavour="predict"
        accent={pal.warm}
        coachTip="Substituting is two characters of work here. Do it, then read what the result means for a tangent."
        q={<>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"2rem",fontWeight:800,
            color:pal.warmT,lineHeight:1.2,marginBottom:"0.35rem"}}>
            x² + y² = 25 &nbsp;→&nbsp; dy/dx = −x/y
          </div>
          <div style={{fontSize:"1.3rem",fontWeight:700,color:pal.ink,lineHeight:1.5}}>
            What is the slope at <b style={{color:pal.warmT}}>(0, 5)</b>, the very top?
          </div>
        </>}
        options={["0: horizontal tangent","−5/0: undefined","5","1"]}
      wrongNotes={[
        null,
        "x and y went in the other way round. The formula is −x/y, so at (0, 5) it reads −0 ÷ 5.",
        "That is the y coordinate, not a slope. A slope is a ratio of the two, and the very top of a circle is flat.",
        "A slope of 1 is a 45° climb. At the top of a circle the curve has stopped climbing altogether.",
      ]}
        correct={0}
        explanation={<>
          <ExSteps dark={dark} accent={pal.warm} steps={[
            <>Substituting gives dy/dx = −x/y = <strong>−0/5 = 0</strong>.</>,
            <>Zero on top, not zero underneath, so the slope is <strong>flat</strong> rather than undefined.</>,
            <>And it has to be: balance a ruler on top of a ball and it lies level.</>,
          ]}/>
          <ExNote dark={dark} accent={pal.warm} label="Where the other answer lives">
            <strong>−5/0</strong> is what you get by swapping x and y, and that answer belongs to (5, 0),
            the side of the circle, where the tangent really is vertical.
          </ExNote>
        </>}
        takeaway={<>A formula for dy/dx in terms of both x and y is not a failure to finish the algebra. It is more useful than y′ in terms of x alone here, because a circle has two y values above most x, and this one expression covers both.</>}
        hint="A fraction can be zero or it can be undefined, and those are opposite answers. Work out which part of −x/y actually turns out to be zero at this point, and that settles which of the two you have."
        onAnswer={v=>{if(v){pi.clearWrong();setAns(true)}else{pi.bumpWrong("The undefined answer swaps x and y, so it is the slope at (5, 0), round the side. At the top it is x that is zero.")}}}
      />
      {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
        <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
          background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.11)",
          border:`1.5px solid ${pal.sage}`,fontSize:"1.2rem",color:pal.ink,lineHeight:1.85}}>
          dy/dx=0 at the top, so the tangent is flat. The formula dy/dx=−x/y encodes the entire circle’s geometry in one expression.
        </div>
        <SlideVerdict dark={dark}/>
        <LevelBadge dark={dark} label="Implicit: d/dx[y²]=2y·(dy/dx), chain rule on a hidden function"/>
        <Next dark={dark} onClick={next} label="Two things moving at once →"/>
      </motion.div>}
    </>}
  </>
}

function Deriv_S7({next,dark}){
  const pal=P(dark)
  const[t,setT]=useState(0)
  const[playing,setPlaying]=useState(false)
  const[ans,setAns]=useState(null)
  const ok=ans
  // The rate question only appears once the triangle is solved. Mounting both
  // from the start puts the second one's chips, which print "y = 8", three
  // The questions below share one anti-repeat memory for Pi's reaction lines.
  const sharedCorrectRef=useRef(-1)
  const sharedWrongRef=useRef(-1)
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"})},[])
  useEffect(()=>{return piPresence("exploring",7000)},[])
  useEffect(()=>{
    if(!playing)return
    let elapsed=t
    const id=setInterval(()=>{
      elapsed+=0.15
      // Stopping at 4 leaves the foot at x = 5: the readout shows the
      // machinery working without printing the instant the question asks
      // about, which is x = 6.
      if(elapsed>=4){setPlaying(false);elapsed=4}
      setT(elapsed)
    },50)
    return()=>clearInterval(id)
  },[playing])

  // Ladder: foot at x, top at y, x²+y²=100
  // x increases at dx/dt=0.5 m/s starting from x=3
  const x0=3
  const x=Math.min(x0+0.5*t, 9.5)
  const y=Math.sqrt(Math.max(0,100-x*x))
  const dydt=-x*0.5/Math.max(y,0.01)

  const W=280,H=250
  const groundY=H-50
  // Scaled to the WALL, not to the width: at 24 px per metre the ladder's top
  // sat above the viewBox for the whole animation, which is the only thing on
  // this picture whose motion the slide is about.
  const sc=v=>v/10*(groundY-20)


  // Pi watched this question in silence before. A miss now brings a real
  // hand on the first attempt, because a second blind guess teaches nothing.
  const pi = useCoachCompanion({ dark, wrongThreshold: 1 })

  return <>
    <CoachTakeover {...pi.takeoverProps}/>
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:"The ladder’s length never changes, so differentiating in time hands you every rate at once." },
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={pal.sand}>Related Rates</SlideEyebrow>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(2rem,8.4vw,2.8rem)",fontWeight:800,
        color:pal.warmT,lineHeight:1.15,letterSpacing:"-0.015em",marginBottom:"0.7rem"}}>
        Differentiate with respect to time.
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,marginBottom:"0.3rem"}}>
        Two things moving at once, and one equation tying them together.
      </div>
      {/* THE THREAD: opens from what the last slide left behind. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.24rem,4vw,1.34rem)",
        fontWeight:500,color:pal.ink,lineHeight:1.6,
        marginTop:"0.75rem",marginBottom:"1rem",
        padding:"0.85rem 1rem",borderRadius:14,
        borderLeft:`5px solid ${pal.sand}`,
        background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>
        Implicit differentiation tied x and y together and let you differentiate without ever
        separating them. Now tie them both to something else: <b style={{color:pal.sandT}}>time</b>.
        The ladder does not care which variable you wanted.
      </div>
      {/* The question is the hero, the setup and the method are one card
          each, and the instruction is a pill on the control itself, rather
          than one paragraph carrying all four. */}
      <div style={{textAlign:"center",fontFamily:"'Fraunces',serif",fontSize:"clamp(1.75rem,7.2vw,2.3rem)",
        fontWeight:800,color:pal.ink,lineHeight:1.25,letterSpacing:"-0.02em",
        marginBottom:"0.7rem"}}>
        How fast is the <span style={{color:pal.sandT}}>top</span> falling?
      </div>
      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"0.6rem",marginBottom:"0.8rem"}}>
        {[
          {icon:"🪜",col:pal.sage,head:"The setup",
           body:<>A 10 m ladder on a wall. The foot slides out at <strong style={{color:pal.sageT,whiteSpace:"nowrap"}}>0.5 m/s</strong>.</>},
          {icon:"⏱",col:pal.warm,head:"The move",
           body:<>x²+y²=100 holds at every instant, and both x and y move. Differentiate in <em>time</em> and the rates appear as dx/dt and dy/dt.</>},
        ].map(({icon,col,head,body})=>(
          <div key={head} style={{borderRadius:12,padding:"0.8rem 0.95rem",
            border:`2px solid ${col}`,background:dark?`${col}14`:`${col}08`}}>
            <div style={{display:"flex",alignItems:"center",gap:"0.45rem",marginBottom:"0.35rem"}}>
              <span style={{fontSize:"1.3rem"}}>{icon}</span>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
                letterSpacing:"0.09em",textTransform:"uppercase",color:TXT(col, dark)}}>{head}</span>
            </div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.65}}>{body}</div>
          </div>
        ))}
      </div>
      {(t>0||playing)
        ? <DoPill dark={dark} color={pal.sage} cue="✓">Played · drag the slider to rerun</DoPill>
        : <DoPill dark={dark} color={pal.sage} cue="▶">Slide the ladder</DoPill>}
    </motion.div>

    {/* Animated ladder SVG */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.2}}
      style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",
        boxShadow:dark?"0 6px 32px rgba(0,0,0,0.5)":"0 6px 28px rgba(0,0,0,0.12)"}}>
      <div style={{background:dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.02)",
        padding:"0.65rem 1.1rem",borderBottom:`1px solid ${pal.bdr}`,
        /* space-between separates these two only while there is free space
           left in the row. On a phone there is none, and the label met its
           counter: "where does f′(x) = 0?0/4". */
        display:"flex",justifyContent:"space-between",alignItems:"baseline",
        gap:"0.7rem",flexWrap:"wrap"}}>
        <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
          color:pal.ink2,fontWeight:700}}>x²+y²=100 · dx/dt=0.5 m/s</span>
        <div style={{display:"flex",gap:"0.5rem"}}>
          {!playing&&t<4&&<motion.button whileHover={{scale:1.05}} whileTap={{scale:0.95}}
            animate={{boxShadow:[`0 0 0 0 ${pal.sage}00`,`0 0 0 8px ${pal.sage}33`,`0 0 0 0 ${pal.sage}00`]}}
            transition={{boxShadow:{duration:2,repeat:Infinity,ease:"easeInOut"}}}
            onClick={()=>setPlaying(true)}
            style={{background:pal.sageF,border:"none",borderRadius:6,padding:"0.4rem 1rem",
              color:"#fff",fontSize:"1.03rem",fontWeight:800,cursor:"pointer"}}>
            {/* The label says what the press is for, matching the pill above
                it. "Animate" names what the code does. */}
            ▶ Slide the ladder
          </motion.button>}
          {(playing||t>0)&&<button onClick={()=>{setPlaying(false);setT(0)}}
            style={{background:"none",border:`1px solid ${pal.bdr}`,borderRadius:6,
              padding:"0.35rem 0.7rem",color:pal.ink2,fontSize:"0.93rem",cursor:"pointer"}}>
            Reset
          </button>}
        </div>
      </div>
      <div style={{background:dark?"#0e1008":"#f4f8f0"}}>
      {/* The readouts under this frame give both rates. What the drawing
          holds is why the two are not the same number: the ladder's length
          never changes, so every metre the foot gains across the ground has
          to come out of the height, and the nearer the foot gets to the
          wall the less the top has to give. The two measured sides are
          drawn and labelled, and the ladder between them is marked 10m. */}
      <svg role="img" aria-label={`A ladder leaning against a wall, drawn as one straight line from the ground up to the wall and marked 10m. Its foot stands ${say(x)} metres out from the wall, marked along the ground, and its top rests ${say(y)} metres up the wall, marked up the side. The ladder itself never changes length.`}
        viewBox={`0 0 ${W} ${H}`} width="100%" style={{display:"block"}}>
        {/* Ground */}
        <line x1={20} y1={groundY} x2={W-20} y2={groundY}
          stroke={dark?"#5a4a38":"#9a8a78"} strokeWidth={2}/>
        {/* Wall */}
        <line x1={20} y1={20} x2={20} y2={groundY}
          stroke={dark?"#5a4a38":"#9a8a78"} strokeWidth={2}/>
        {/* Ladder */}
        <motion.line
 initial={{x1:20+sc(x),y1:groundY,x2:20,y2:groundY-sc(y)}}          x1={20+sc(x)} y1={groundY}
          x2={20} y2={groundY-sc(y)}
          stroke={pal.warm} strokeWidth={5} strokeLinecap="round"
          animate={{x1:20+sc(x),y1:groundY,x2:20,y2:groundY-sc(y)}}
          transition={{duration:0.05}}/>
        {/* x dimension */}
        <motion.line initial={{x2:20+sc(x)}} x1={20} y1={groundY+18} x2={20+sc(x)} y2={groundY+18}
          stroke={pal.sage} strokeWidth={1.5}
          animate={{x2:20+sc(x)}} transition={{duration:0.05}}/>
        {/* These two are the live values the whole animation exists to
            produce, so neither is set at label size. */}
        {/* Centred on the dimension bar, which starts AT the wall, this
            label hung off the left edge of the frame while x was small, and
            x opens at 3. It is clamped to a left margin now. */}
        <motion.text x={Math.max(42, 20+sc(x)/2)} y={groundY+31} fontSize={17} fontFamily="DM Mono"
          fill={pal.sage} fontWeight={700} textAnchor="middle"
          animate={{attrX:Math.max(42, 20+sc(x)/2)}} transition={{duration:0.05}}>
          x={x.toFixed(2)}m
        </motion.text>
        {/* y dimension */}
        <motion.line initial={{y2:groundY-sc(y)}} x1={6} y1={groundY} x2={6} y2={groundY-sc(y)}
          stroke={pal.sand} strokeWidth={1.5}
          animate={{y2:groundY-sc(y)}} transition={{duration:0.05}}/>
        {/* HALFWAY UP THE BAR IS INSIDE THE TRIANGLE. Centred on the sand bar
            at x=14 the label ran from the frame's edge to x=75, and the ladder
            crosses that band at every height: at the opening x=3 it cuts
            through "y=9.54" at about x=47, so the orange stroke read as a line
            through the glyphs. The triangle is only 27 px wide at that height,
            so there is nowhere inside it for a 61 px label. It is lifted to
            just above the top of the bar instead, which is where the height
            being measured actually ends, and started clear of the wall. The
            ladder's topmost point is the top of the bar, so the label is above
            every part of it for the whole run. */}
        <motion.text x={26} y={Math.max(16, groundY-sc(y)-10)} fontSize={17} fontFamily="DM Mono"
          fill={pal.sand} fontWeight={700}
          animate={{attrY:Math.max(16, groundY-sc(y)-10)}} transition={{duration:0.05}}>
          y={y.toFixed(2)}
        </motion.text>
        {/* THE TWO LABELS USED TO LAND ON TOP OF EACH OTHER. y= sat at
            x=14, groundY−sc(y)/2 and this one at 20+sc(x)/2+14 on the same
            y, so at small x, which is where the slide opens, "y=9.54" and
            "10m" overlapped into one unreadable cluster. This one is pushed
            out along the ladder's normal and kept clear of the wall. */}
        <text x={Math.max(78, 20+sc(x)/2+26)} y={groundY-sc(y)/2-14} fontSize={14}
          fontFamily="Fraunces,serif" fill={TXT(pal.warm, dark)} fontWeight={700}>10m</text>
      </svg>
      </div>

      {/* Live rates */}
      <div style={{padding:"0.8rem 1.1rem",borderTop:`1px solid ${pal.bdr}`,background:dark?"rgba(0,0,0,0.2)":"rgba(255,255,255,0.9)",
        display:"grid",gridTemplateColumns:"1fr 1fr",gap:"0.5rem"}}>
        <div style={{padding:"0.6rem 0.8rem",borderRadius:12,textAlign:"center",
          background:dark?`${pal.sage}18`:`${pal.sage}08`,border:`1.5px solid ${pal.sage}55`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
            color:pal.sageT,fontWeight:700,marginBottom:"0.2rem"}}>dx/dt (given)</div>
          {/* THE GIVEN RATE AND THE FOUND RATE ARE READ AGAINST EACH OTHER,
              so they are set to the same size and neither may break. In a
              half-column on a phone, 107px of card, "+0.50 m/s" at a fixed
              1.6rem broke after the number and left its unit alone on the
              next line. Both cards carry the same clamp below. */}
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.25rem, 5.2vw, 1.6rem)",
            whiteSpace:"nowrap",color:pal.sageT,fontWeight:800}}>+0.50 m/s</div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",
            color:pal.ink2,marginTop:"0.15rem"}}>constant, by assumption</div>
        </div>
        {/* The height this card reports the rate of is the sand bar up the
            wall, so the card reads in sand and the pairing works by colour
            alone. Warm on that picture is the ladder itself. */}
        <div style={{padding:"0.6rem 0.8rem",borderRadius:12,textAlign:"center",
          background:dark?`${pal.sand}18`:`${pal.sand}08`,border:`1.5px solid ${pal.sand}55`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
            color:pal.sandT,fontWeight:700,marginBottom:"0.2rem"}}>dy/dt (found)</div>
          {/* THIS CARD IS HALF A PHONE WIDE. It sits in a two-column grid
              and gets 104px at 320: "−0.157 m/s" at the old 1.25rem floor
              is 110 and could not break, and the working under it, 18
              monospace characters at 1.2rem, is 207. Both ran out past
              the card. Both floors come down so the readout fits whole on
              one line and the working wraps inside the card instead of
              through it; neither moves from 390 up. */}
          <motion.div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1rem, 5.2vw, 1.6rem)",
            whiteSpace:"nowrap",color:pal.sandT,fontWeight:800}}
            animate={{opacity:1}} transition={{duration:0.05}}>
            {neg(dydt.toFixed(3))} m/s
          </motion.div>
          {/* The formula stays live next to the picture instead of being
              quoted once in the method box below. */}
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"clamp(0.85rem,3.9vw,1.2rem)",
            color:pal.ink2,marginTop:"0.18rem"}}>
            = −{x.toFixed(2)}·0.5 / {y.toFixed(2)}
          </div>
        </div>
      </div>
    </motion.div>

    {/* The algebra */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.35}}
      style={{borderRadius:12,overflow:"hidden",marginBottom:"0.9rem"}}>
      <div style={{background:pal.sandF,padding:"0.7rem 1.1rem"}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",color:"#fff",fontWeight:700}}>
          The method
        </div>
      </div>
      <div className="kaus-cardx" style={{background:dark?"rgba(168,137,62,0.1)":"rgba(168,137,62,0.11)",
        padding:"0.9rem 1.1rem",borderRight: `1.5px solid ${pal.sand}`, borderBottom: `1.5px solid ${pal.sand}`, borderLeft: `1.5px solid ${pal.sand}`,borderTop:"none",
        display:"flex",flexDirection:"column",gap:"0.4rem"}}>
        <style>{`
          /* A 172px label column leaves the formula 129px on a phone, and
             "2x(dx/dt) + 2y(dy/dt) = 0" is not a thing that wraps. The
             label sits above its formula there. */
          .dv-step { display:flex; gap:0.8rem; align-items:baseline; }
          .dv-step > * { min-width:0; }
          @media (max-width:620px) { .dv-step { display:block; }
            .dv-step > :first-child { min-width:0 !important; display:block; } }
        `}</style>
        {[
          ["Start:","x² + y² = 100"],
          ["Differentiate (time):","2x(dx/dt) + 2y(dy/dt) = 0"],
          ["Solve for dy/dt:","dy/dt = −x(dx/dt) / y"],
          // The last row reads the formula, which is what the closing ExNote
          // cashes in and the numbers alone never say. Working "At x=6, y=8,
          // dx/dt=0.5: dy/dt = -6*0.5/8 = -0.375 m/s" here prints both
          // questions in the box directly below it, and the live panel above
          // computes exactly that at every frame.
          ["Read it:","the top’s speed = the foot’s speed × (x / y)"],
        ].map(([l,r])=>(
          <div key={l} className="dv-step">
            {/* This is the derivation the whole slide turns on, so both
                columns are set above caption size. */}
            <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
              color:pal.ink2,minWidth:172,flexShrink:0,lineHeight:1.5}}>{l}</span>
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",
              color:pal.sandT,fontWeight:700,lineHeight:1.5}}>{r}</span>
          </div>
        ))}
      </div>
    </motion.div>

    <div className="kaus-cardx" style={{background:pal.bg2,border:`1px solid ${pal.bdr}`,borderRadius:12,
      padding:"1.2rem 1.4rem"}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",letterSpacing:"0.2em",
        textTransform:"uppercase",color:pal.sandT,marginBottom:"0.8rem"}}>Your turn</div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
        lineHeight:1.85,marginBottom:"0.9rem"}}>
        x²+y²=100 · dx/dt=0.5 m/s · and the foot keeps going after the animation stops:
      </div>
      {/* Three genuine misreadings: the point the animation happens to end
          on, a point past the crossing that feels like it should be it, and
          the verdict the animation alone hands you. */}
      {/* The slide used to close by asking for dy/dt at x = 6, which is the
          substitution the live panel above runs at every frame of the
          animation with the formula printed beside it. The crossing is the
          one thing the picture implies and cannot show, because the loop
          stops at x = 5 and the crossing is at 7.07. */}
      <MCQ dark={dark} topic="Where the two rates meet" accent={pal.sage} flavour="last"
        bridge={t>0
          ? "You watched the top start slower than the foot and speed up while the foot never changed pace. This asks where the two meet."
          : "Run the slide above and watch the top: it starts slower than the foot and speeds up, while the foot never changes pace. This asks where the two meet."}
        correctMsgRef={sharedCorrectRef} wrongMsgRef={sharedWrongRef}
        coachTip="The ladder’s length pins x and y to each other. You will need that as well as the formula."
        q={<>
          <div style={{display:"flex",flexWrap:"wrap",gap:"0.45rem",marginBottom:"0.5rem"}}>
            {["ladder = 10 m","dx/dt = 0.5 m/s","x² + y² = 100"].map(t=>(
              <span key={t} style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
                fontWeight:700,color:pal.ink2,padding:"0.3rem 0.75rem",borderRadius:999,
                border:`1.5px solid ${pal.bdr}`,background:pal.card}}>{t}</span>
            ))}
          </div>
          <div className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontSize:"clamp(1rem,4.1vw,1.85rem)",fontWeight:800,
            color:pal.sageT,lineHeight:1.4,marginBottom:"0.35rem"}}>dy/dt = −x·(dx/dt)/y</div>
          <div style={{fontSize:"1.3rem",fontWeight:700,color:pal.ink,lineHeight:1.5}}>
            Where is the top falling <b style={{color:pal.sageT}}>exactly as fast</b> as the foot is sliding?
          </div>
        </>}
        options={["About 7.07 m out","At 5 m, where the animation stops","At 8 m, with 6 m still up the wall","Never: the foot always outruns the top"]}
      wrongNotes={[
        null,
        "At 5 m out the wall still holds about 8.7 m, so x/y is below 1 and the top is the slower of the two.",
        "There x/y is 8/6, already bigger than 1, so the top is falling FASTER than the foot slides. The crossing happened before that.",
        "The top outruns the foot for the whole second half of the slide: as y shrinks towards zero, x/y grows without any ceiling.",
      ]}
        correct={0}
        explanation={<>
          <ExFormula dark={dark} accent={pal.sage} formula="x = y = √50 ≈ 7.07 m"
            caption={<>dy/dt is dx/dt scaled by x/y, so the two speeds match exactly when x/y = 1, which on a
              10 m ladder means x = y = √50 and the ladder standing at 45°.</>}/>
          <ExSteps dark={dark} accent={pal.sage} steps={[
            <>Set the two speeds equal: <strong>x·(dx/dt)/y = dx/dt</strong> cancels to <strong>x = y</strong>, whatever the foot’s speed is.</>,
            <>The ladder’s length pins the rest: <strong>x² + x² = 100</strong>, so x = <strong>√50 ≈ 7.07</strong>.</>,
            <>Past that the top runs away. At x = 8, y = 6 and the top is doing <strong>8(0.5)/6 = 0.67 m/s</strong>, a third faster than the foot.</>,
          ]}/>
          {/* The last sentence is the one reading that makes a reader look at
              the fraction again, so the note does not stop short of it. */}
          <ExNote dark={dark} accent={pal.sage} label="Why the animation argues the other way">
            <ExBeats dark={dark} accent={pal.sage} beats={[
              {k:"What you can watch", read:<>It stops at x = 5, where the top is doing 0.29 m/s
                against the foot’s 0.5, so everything on screen says the top is the slower of the
                two.</>},
              {k:"What the fraction says", read:<>Take y to zero instead and it promises a top
                moving faster than anything can.</>},
              {k:"Both from one equation", read:<>It has stopped describing a ladder, and it is
                still the same equation.</>},
            ]}/>
          </ExNote>
        </>}
        takeaway={<>Two rates linked by a fixed equation are almost never in a fixed ratio: dy/dt is dx/dt scaled by x/y, and everything interesting about this ladder is where that scale factor passes 1. It is why related rates needs calculus and not proportions.</>}
        hint="Write the two speeds side by side and ask what has to be true of x and y for them to be the same size. Then remember the one thing about this ladder that never changes, and let it finish the job."
        onAnswer={v=>{if(v){pi.clearWrong();setAns(true)}else{pi.bumpWrong("Do not read it off the animation: it stops before the crossing. Set x·(dx/dt)/y equal to dx/dt and see what survives the cancellation.")}}}
      />
    </div>
    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.11)",
        border:`1.5px solid ${pal.sage}`,fontSize:"1.2rem",color:pal.ink,lineHeight:1.85}}>
        The foot’s speed never changes and the top’s does: −0.16 m/s with the foot at 3 m, −0.29 m/s by 5 m, level with the foot at √50, and running away after that as y closes on zero. One equation, and it hands you the other rate.
      </div>
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label="Related rates: differentiate the equation · solve for the unknown rate"/>
      <Next dark={dark} onClick={next} label="Where all of it is running →"/>
    </motion.div>}
  </>
}

// ── S8: Applications and L'Hôpital ───────────────────────────────────────────
function Deriv_S8({next,dark,onGoToPractice}){
  const pal=P(dark)
  // See the note beside this slide’s closing question.
  const [walked, setWalked] = useState(false)
  // A SET, NOT ONE INDEX. These cards were an exclusive accordion, so
  // opening the next one unmounted the one just read. Rule: nothing on
  // the page disappears once it has been shown.
  const[picked,setPicked]=useState(()=>new Set())
  const togglePicked=k=>setPicked(p=>{const n=new Set(p); n.has(k)?n.delete(k):n.add(k); return n})
  const[ans,setAns]=useState(null)
  const ok=ans
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"})},[])
  useEffect(()=>{return piPresence("exploring",7000)},[])

  const apps=[
    {
      icon:"🚀",col:"#d04808",
      label:"Physics",
      title:"Velocity and acceleration",
      body:<>If position is s(t), then velocity is <strong style={{color:TXT("#d04808", dark)}}>s′(t)</strong> and
        acceleration is <strong style={{color:TXT("#d04808", dark)}}>s″(t)</strong>.
        Every equation of motion in physics is a differential equation.
        Newton’s F=ma is really F=m·s″(t).</>,
    },
    {
      icon:"📈",col:pal.sage,
      label:"Economics",
      title:"Marginal cost and revenue",
      body:<>Marginal cost = derivative of total cost with respect to quantity.
        <strong style={{color:pal.sageT}}> C′(q)</strong> tells you the cost of producing one more unit.
        Profit can only turn where marginal revenue meets marginal cost, <strong style={{color:pal.sageT}}>R′(q)=C′(q)</strong>,{" "}
        {/* The {" "} above is load-bearing: this comment stands inside the
            sentence, and without it the page printed "C′(q),which".
            Named by the idea, not by where the idea was taught: a reader who
            came in through a deep link has no slide five behind them. */}
        which is the same statement as P′(q) = 0. Which of those turns is the maximum is the sign of the second derivative again.</>,
    },
    {
      icon:"🧠",col:"#7050d0",
      label:"Machine learning",
      title:"Gradient descent",
      body:<>Training a neural network means minimising a loss function L(w).
        The derivative <strong style={{color:TXT("#7050d0", dark)}}>∂L/∂w</strong> tells you which direction increases L.
        Move opposite that direction. Repeat millions of times.
        Every AI model you’ve ever used was trained using derivatives.</>,
    },
  ]
  // This list holds application domains only. The rule for 0/0 and infinity
  // over infinity is not one, so it does not sit beside physics, economics
  // and machine learning here. It has its own full card immediately below the
  // list, with the argument for why it works.


  // Pi watched this question in silence before. A miss now brings a real
  // hand on the first attempt, because a second blind guess teaches nothing.
  const pi = useCoachCompanion({ dark, wrongThreshold: 1 })

  return <>
    <CoachTakeover {...pi.takeoverProps}/>
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:"One idea, three completely different worlds, and one rule for limits that read 0/0." },
    ]}/>
    {/* ONE BEAT, NOT TWO. L’Hôpital’s rule used to sit in a second beat
        behind a way on, which left the closing slide of the chapter opening on
        three application cards and no sign of the rule its own eyebrow names.
        A reader who taps nothing has to meet it, so the rule now shares the
        opening page with the applications. The cue that used to label that
        second beat pointed at the closing question by position as well. */}
    <Path stack dark={dark} col={pal.warm} beats={[
      {node:<>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={pal.sand}>Applications & L’Hôpital</SlideEyebrow>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(2rem,8.4vw,2.8rem)",fontWeight:800,
        color:pal.warmT,lineHeight:1.15,letterSpacing:"-0.015em",marginBottom:"0.7rem"}}>
        {/* Two applause claims were stacked here: this line, and "The same
            idea. Everywhere." directly under it. One of the two had to be a
            setup rather than a second boast, and every chip below is somebody
            asking for a rate without ever saying the word. */}
        Nobody in here calls it a derivative.
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink2,marginBottom:"0.3rem"}}>
        The same idea. Everywhere.
      </div>
      {/* THE THREAD: opens from what the last slide left behind. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.24rem,4vw,1.34rem)",
        fontWeight:500,color:pal.ink,lineHeight:1.6,
        marginTop:"0.75rem",marginBottom:"1rem",
        padding:"0.85rem 1rem",borderRadius:14,
        borderLeft:`5px solid ${pal.sand}`,
        background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>
        Eight slides, one question: how fast is this changing, right here. Here is that question
        running in physics, in economics and inside every model that has ever been trained,
        plus <b style={{color:pal.sandT,fontWeight:800}}>the one limit trick that was waiting on a derivative all along</b>.
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:600,
        color:pal.ink,lineHeight:1.6,marginBottom:"0.7rem"}}>
        Ask <i>how fast</i> or <i>how much per extra unit</i> and you have already asked
        for a derivative.
      </div>
      {/* Three separate historical beats, one line each, rather than running
          together inside one justified block. */}
      <div style={{display:"flex",flexDirection:"column",gap:"0.4rem",marginBottom:"0.9rem"}}>
        {[
          // "Newton predicted where the planets would be in 200 years" is a
          // name and a big number and says nothing about what a derivative
          // did for him. The claim is worth keeping only if it carries the
          // mechanism, which is that a law written about rates can be run
          // forward.
          {icon:"🪐",text:"Newton wrote gravity as a statement about rates, which is the only reason it can be run forward."},
          {icon:"💰",text:"Economists find the price that maximises profit."},
          {icon:"🤖",text:"The model that autocompletes your sentences learns by asking a derivative which way to move."},
        ].map(({icon,text})=>(
          <div key={icon} style={{display:"flex",gap:"0.7rem",alignItems:"flex-start",
            padding:"0.6rem 0.9rem",borderRadius:12,
            background:dark?"rgba(212,112,58,0.12)":"rgba(200,96,42,0.11)",
            borderLeft:`4px solid ${pal.warm}`}}>
            <span style={{fontSize:"1.2rem",flexShrink:0}}>{icon}</span>
            <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
              color:pal.ink,lineHeight:1.6}}>{text}</span>
          </div>
        ))}
      </div>
      <DoPill dark={dark} color={pal.warm} cue="▾" center={false}>Open a world</DoPill>
    </motion.div>

    <div style={{display:"flex",flexDirection:"column",gap:"0.5rem",marginBottom:"0.9rem"}}>
      {apps.map(({icon,col,label,title,body},i)=>(
        <motion.div key={label} initial={{opacity:0,x:-10}} animate={{opacity:1,x:0}}
          transition={{delay:0.07*i}}
          style={{borderRadius:12,overflow:"hidden",
            border:`2px solid ${picked.has(i)?col:pal.bdr}`,
            boxShadow:picked.has(i)?dark?`0 4px 20px ${col}44`:`0 4px 16px ${col}22`:"none",
            transition:"all 0.25s"}}>
          <button onClick={()=>togglePicked(i)}
            className="kaus-cardx" style={{width:"100%",textAlign:"left",border:"none",
              cursor:"pointer",padding:"0.85rem 1.1rem",
              display:"flex",alignItems:"center",gap:"0.9rem",
              background:picked.has(i)?dark?`${col}18`:`${col}09`:"transparent"}}>
            <span style={{fontSize:"1.7rem",flexShrink:0}}>{icon}</span>
            <div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
                color:TXT(col, dark),fontWeight:800,marginBottom:"0.12rem",textTransform:"uppercase",
                letterSpacing:"0.08em"}}>{label}</div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
                color:TXT(picked.has(i)?col:pal.ink, dark),fontWeight:700}}>{title}</div>
            </div>
          </button>
          {picked.has(i)&&(
            <motion.div initial={{opacity:0,y:-4}} animate={{opacity:1,y:0}}
              style={{padding:"0 1.1rem 1rem",borderTop:`1px solid ${col}33`,
                fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
                color:pal.ink,lineHeight:1.9}}>
              {body}
            </motion.div>
          )}
        </motion.div>
      ))}
    </div>

    {/* The final question of the whole Learn track needs the rule for 0/0,
        so the rule is taught here unconditionally rather than only inside one
        of four collapsed accordion cards above that a reader is free never to
        open. It gets the reason it works rather than just its statement: near
        a point where both functions vanish, each one is almost exactly its
        own tangent line, and the (x-a) those two tangents share cancels,
        leaving f'/g'. That argument is short, it is the real justification,
        and it stops the rule looking like a magic trick. */}
    <div style={{borderRadius:16,overflow:"hidden",marginBottom:"1rem",
      border:`2px solid ${pal.sand}`,
      boxShadow:dark?`0 6px 26px ${pal.sand}33`:`0 6px 20px ${pal.sand}1f`}}>
      <div style={{background:pal.sandF,padding:"0.6rem 1.15rem",display:"flex",
        alignItems:"center",justifyContent:"space-between",flexWrap:"wrap",gap:"0.4rem"}}>
        <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",color:"#fff",
          fontWeight:800,letterSpacing:"0.11em",textTransform:"uppercase"}}>L’Hôpital’s rule</span>
        <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
          color:"#fff",fontWeight:800}}>for 0/0 and ∞/∞ only</span>
      </div>
      <div className="kaus-cardx" style={{padding:"1rem 1.15rem",background:dark?`${pal.sand}12`:`${pal.sand}07`}}>
        {/* The headline was one text node at a fixed 2.2rem, so a narrow card
            let the line break inside f′(x) and tore the function away from its
            argument. Each side is now a nowrap group with the equals sign bound
            to the left one, so the only legal break is after the "=", and the
            size steps down on narrow screens instead of forcing a break. */}
        <div style={{textAlign:"center",fontFamily:"'Fraunces',serif",
          fontSize:"clamp(1.45rem, 6vw, 2.2rem)",
          fontWeight:800,color:pal.sandT,lineHeight:1.3,letterSpacing:"-0.02em",
          marginBottom:"0.65rem"}}>
          <span style={{whiteSpace:"nowrap"}}>lim f(x)/g(x) =</span>{" "}
          <span style={{whiteSpace:"nowrap"}}>lim f′(x)/g′(x)</span>
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,
          color:pal.ink,lineHeight:1.5,marginBottom:"0.6rem"}}>
          When a limit collapses to <span style={{color:pal.sandT}}>0/0</span>, compare how fast the
          two are collapsing. One condition the form does not hand you: the new fraction has to
          settle on something. If f′/g′ has no limit at all, the rule says nothing, and the
          original limit may still exist.
        </div>
        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75,marginBottom:"0.7rem"}}>
          0/0 is not a number, it is a <b style={{color:pal.sandT}}>tie</b>. Both parts are
          vanishing, so the answer is whichever vanishes faster. Up close each function is its own
          tangent line, the ratio is f′(a)(x−a) over g′(a)(x−a), the (x−a) cancels, and you are
          left with <b style={{color:pal.sandT}}>f′(a)/g′(a)</b>. A race between two slopes.
        </div>
        <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(215px, 100%), 1fr))",gap:"0.6rem"}}>
          <div style={{borderRadius:12,padding:"0.8rem 0.95rem",
            border:`2px solid ${pal.sage}`,background:dark?`${pal.sage}14`:`${pal.sage}09`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:800,
              color:pal.sageT,marginBottom:"0.25rem"}}>Check first, then apply</div>
            <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.6}}>
              Substitute and confirm you really get 0/0 or ∞/∞. On anything else the rule is
              false, and using it there will hand you a confident wrong answer.
            </div>
          </div>
          <div style={{borderRadius:12,padding:"0.8rem 0.95rem",
            border:`2px solid ${pal.warm}`,background:dark?`${pal.warm}14`:`${pal.warm}09`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:800,
              color:pal.warmT,marginBottom:"0.25rem"}}>Not the quotient rule</div>
            <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.6}}>
              Top and bottom are differentiated <b style={{color:pal.warmT}}>separately</b>, each
              on its own. This is the single most common mistake with it.
            </div>
          </div>
        </div>
        <div style={{fontSize:"1.3rem",fontWeight:600,color:pal.ink,lineHeight:1.72,marginTop:"0.65rem"}}>
          If the new fraction is still 0/0 you may run it again, though nothing promises it ever
          stops being 0/0.
        </div>
      </div>
    </div>
      </>},
    ]} onDone={()=>setWalked(true)}/>
    {/* THE CLOSING QUESTION WAS ON SCREEN FROM THE FIRST FRAME, asking about
        material the reader had not reached, because the route showed its
        beats one page at a time and the rule for 0/0 was still a beat away.
        The gate it wants is the route reporting itself walked, and the route
        reports that on arrival now that the rule shares the opening page. The
        gate stays: it is what holds the question back if this slide is ever
        broken into beats again. */}
    {walked && (<>

    {/* `prove`: the card above argues the rule from cancelling tangent lines
        rather than asserting it. This is the learner cashing that argument
        rather than reciting the formula. */}
    <MCQ dark={dark} topic="A race between two slopes" flavour="prove"
      accent={pal.sand}
      coachTip="You have made every move here before. The one new permission: differentiate the top and the bottom separately."
      q={<>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"2rem",fontWeight:800,
          color:pal.sandT,lineHeight:1.2,marginBottom:"0.4rem"}}>lim<sub style={{fontSize:"1.03rem"}}>x→0</sub> sin(3x) / x</div>
        <div style={{fontSize:"1.3rem",fontWeight:700,color:pal.ink,lineHeight:1.5}}>
          Both parts go to zero. Which one goes <b style={{color:pal.sandT}}>faster</b>, and by how much?
        </div>
      </>}
      options={["3","1","0","sin(3)"]}
      wrongNotes={[
        null,
        "1 is the answer to sin(x)/x, the version without the 3 inside. That inner 3 makes the top shrink three times as fast.",
        "Both parts head to zero, which is what makes this a 0/0 rather than an answer of zero. The question is which of them gets there faster.",
        "The 3 cannot be lifted out of the sine the way a factor can. sin(3x) is not 3·sin(x), so the limit has to be worked rather than read off.",
      ]}
      correct={0}
      explanation={<>
        <ExSteps dark={dark} accent={pal.sand} steps={[
          <>Substituting gives <strong>0/0</strong>, so the rule applies.</>,
          <>Differentiate each part separately: the top becomes <strong>3cos(3x)</strong>, where the 3 arrives from the chain rule, and the bottom becomes <strong>1</strong>.</>,
          <>At x = 0 that is 3·1/1 = <strong>3</strong>.</>,
        ]}/>
        <ExNote dark={dark} accent={pal.sand} label="Read it as a race">
          Near zero, sin(3x) is shrinking three times as fast as x, so their ratio settles at 3.
          The <strong>1</strong> is the answer to the version without the 3 inside, and forgetting
          that inner factor is the same chain-rule slip from earlier.
        </ExNote>
      </>}
      takeaway={<>The answer to a 0/0 limit is the ratio of the two slopes, whenever the bottom slope is not itself zero, so it is never automatically 0, 1 or infinity. Whatever the two functions are doing, this is always a comparison of speeds, and if the new fraction is 0/0 again you compare the next pair.</>}
      hint="Confirm the form first: put x = 0 into the top and into the bottom separately and read what each one hands back. Then notice that the top is one function wrapped inside another, so differentiating it is not a one-step job."
      onAnswer={v=>{if(v){pi.clearWrong();setAns(true)}else{pi.bumpWrong("Picking 1 answers the question with sin(x)/x, which is not what is written. The 3 inside has to get out somehow.")}}}
    />
    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.11)",
        border:`1.5px solid ${pal.sage}`,fontSize:"1.2rem",color:pal.ink,lineHeight:1.85}}>
        3. L’Hôpital turns an indeterminate form into a limit you can actually evaluate.
        That was the last tool in differential calculus, and you now have all of them.
      </div>
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label="L’Hôpital: 0/0 or ∞/∞ → differentiate top and bottom separately"/>
      <motion.button onClick={()=>onGoToPractice?.()}
        whileHover={{y:-2}} whileTap={{scale:0.97}}
        style={{display:"block",width:"100%",padding:"1rem",
          background:`linear-gradient(135deg,${pal.warmF},#e07020)`,
          border:"none",borderRadius:12,color:"#fff",fontSize:"1.2rem",fontWeight:700,
          cursor:"pointer",boxShadow:`0 6px 24px ${pal.warm}55`,letterSpacing:"0.01em"}}>
        Go to Practice →
      </motion.button>
    </motion.div>}
    </>)}
  </>
}

function buildSlides(dark){const pal=P(dark);return[
  {accent:pal.warm,content:({next,dark})=><Deriv_S1 next={next} dark={dark}/>},
  {accent:pal.sage,content:({next,dark})=><Deriv_S2 next={next} dark={dark}/>},
  {accent:pal.sage,content:({next,dark})=><Deriv_S2B next={next} dark={dark}/>},
  {accent:pal.warm,content:({next,dark})=><Deriv_S3 next={next} dark={dark}/>},
  {accent:pal.sand,content:({next,dark})=><Deriv_S3B next={next} dark={dark}/>},
  {accent:pal.sage,content:({next,dark})=><Deriv_S4 next={next} dark={dark}/>},
  {accent:pal.sand,content:({next,dark})=><Deriv_S5 next={next} dark={dark}/>},
  {accent:pal.warm,content:({next,dark})=><Deriv_S6 next={next} dark={dark}/>},
  {accent:pal.sage,content:({next,dark})=><Deriv_S7 next={next} dark={dark}/>},
  {accent:pal.sand,content:({next,dark,onGoToPractice})=><Deriv_S8 next={next} dark={dark} onGoToPractice={onGoToPractice}/>},
]}

export default function DerivativesModule({sent,mode,darkMode,onComplete,onGoToPractice,startSlide,onSlideChange}){
  // Re-entering the chapter starts the slide tallies from nothing.
  useEffect(()=>{ resetTally() },[])
  // `sent` is set when the reader was aimed at a specific slide from outside
  // the chapter, by the beliefs panel's "Take it apart", which knows exactly
  // which slide dismantles the belief. Module skips its own Learn/Practice
  // intro for such a visit, so this component must not open its OWN landing
  // page offering the same two choices again: being sent somewhere and then
  // asked where to go is not a deep link.
  const pal=P(darkMode);const[view,setView]=useState(mode==="practice"?"practice":(sent?"learn":"landing"));const[slide,setSlide]=useState(startSlide||0);const slides=buildSlides(darkMode)
  // A SAVED RESUME POSITION CAN OUTLIVE THE CHAPTER IT POINTS INTO. The
  // index and the chapter's length are both written to localStorage when the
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

  // `visited` tracks every slide index reached in this Learn session, and the
  // render below keeps each of those mounted permanently, hidden with
  // `display:none` when it is not the current one, so answered questions,
  // revealed hints and playground positions all sit exactly where they were
  // left. Giving the visible slide a `key={slide}` inside AnimatePresence
  // instead makes React unmount the whole subtree on every navigation and
  // rebuild a fresh one, with fresh useState everywhere, on return. A slide
  // never reached is still not mounted, so nothing narrates or plays a sound
  // ahead of the reader.
  const[visited,setVisited]=useState(()=>new Set([startSlide||0]))
  // The current slide is tracked here rather than in goNext alone. Extending
  // `visited` only in goNext leaves every other route in, Previous or
  // resuming a saved session at an index nobody walked to in THIS session,
  // moving `slide` to an index the render guard below still considers
  // unvisited, and the page comes back empty with only the header on it.
  // Doing it here covers every route in, including ones added later.
  useEffect(()=>{ setVisited(v=>v.has(slide)?v:new Set(v).add(slide)) },[slide])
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
  if(view==="landing")return<motion.div initial={{opacity:0,y:16}} animate={{opacity:1,y:0}} style={{maxWidth:720,margin:"0 auto",padding:"1rem"}}>

    <div className="kaus-mast" style={{display:"flex",alignItems:"center",gap:"1rem",flexWrap:"wrap",marginBottom:"1.15rem",paddingTop:"0.3rem"}}>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.9rem,8vw,2.6rem)",fontWeight:500}}>
        <span style={{color:pal.warmT}}>dy</span><span style={{color:pal.ink}}>/</span><span style={{color:pal.sageT}}>dx</span>
      </div>
      {/* The chapter landing carries one flourish beside its own big symbol: a curve, an arc, a row of dots, drawn at 0.6 opacity next to a heading that already names the subject. It illustrates the title rather than adding to it, and every one of the twenty-one chapters has the same one, so none of them is announced. */}
      <svg aria-hidden="true" focusable="false" width="150" height="88" viewBox="0 0 150 88" style={{flexShrink:0,opacity:0.6}}>
        <motion.path d="M 8 76 Q 55 76 75 40 Q 95 4 142 4" fill="none" stroke={pal.sand} strokeWidth={3}
          strokeLinecap="round"
          initial={{pathLength:0,opacity:0}} animate={{pathLength:1,opacity:1}}
          transition={{duration:1.1,ease:"easeInOut",delay:0.15}}/>
        <motion.line x1="35" y1="76" x2="115" y2="10" stroke={pal.warm} strokeWidth={3} strokeLinecap="round"
          initial={{pathLength:0,opacity:0}} animate={{pathLength:1,opacity:1}}
          transition={{duration:0.9,ease:"easeInOut",delay:0.9}}/>
        <circle cx="75" cy="40" r="4.5" fill={pal.warm}/>
      </svg>
    </div>

    <ChapterTitle dark={darkMode} pal={pal}
      title={<>The language of change.</>}
      /* THE LANDING LINE WAS THE FIRST SLIDE, COMPRESSED. Measured across
          all 22 chapters, the blurb and the chapter shared a verbatim
          six-word run in four of them, and three of those are a promise
          paid off deep inside (Polynomials' Taylor hero, Trigonometry's
          thesis, a logarithm coach line). This one was the exception: it
          reproduced the opening two paragraphs of slide 1, "a hill is
          steeper here than" and "asked it anyway, of every curve there is",
          ONE TAP before the reader meets them. The slide's paragraphs stay,
          because the comment above them records why they were moved there:
          they are the chapter's motive and the question has to land before
          the apparatus. The landing line takes a different angle on the
          same chapter instead, and what it promises is paid off on the
          optimisation slide rather than on the next screen. */
      blurb={<>Every rate you can already work out is an average over a stretch: so much climb, over so much distance. <strong style={{color:pal.warmT}}>The one nobody could reach was the rate at a single instant, with no stretch left to divide by</strong>, and this chapter is the machinery built to reach it. Out of it come the shortest route, the cheapest design and the strongest beam.</>}/>


<ChapterDoors n={21} dark={darkMode} pal={pal}
      learnDesc={"How a slope at one point is built out of a slope between two, and then everything that falls out of it: the power and chain rules, optimisation, implicit differentiation, related rates and L’Hôpital."}
      practiceDesc={"Correct answers in a row pull harder ones towards you."}
      onLearn={()=>setView("learn")} onPractice={()=>onGoToPractice?.()}/>

    </motion.div>
  
  function goPrevOrExit(){
    stopSpeaking(); piSilence();
    if(slide>0){
      setSlide(s=>Math.max(s-1,0))
      scrollPageToTop()
    }else{
      setView("landing")
    }
  }
  return<div>
    <div style={{display:"flex",alignItems:"center",gap:"1rem",maxWidth:720,margin:"0 auto",marginBottom:"1rem"}}><motion.button whileHover={{scale:1.03,x:-2}} whileTap={{scale:0.96}} onClick={goPrevOrExit} style={{background:`${pal.warm}14`,border:`1.5px solid ${pal.warm}50`,borderRadius:12,padding:"0.5rem 1rem",color:pal.ink,fontSize:"0.93rem",fontWeight:600,fontFamily:"'DM Mono',monospace",letterSpacing:"0.08em",textTransform:"uppercase",cursor:"pointer",minHeight:40,display:"flex",alignItems:"center",gap:"0.4rem",boxShadow:`0 2px 8px ${pal.warm}14`}}><span aria-hidden="true">←</span> Previous</motion.button>{/* NOTHING BETWEEN THE TWO. There was a progress bar here, and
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
    {/* Every slide reached stays mounted here for the rest of the session,
        display:none when it is not the current one, instead of being swapped
        for a fresh instance on every navigation, so Previous returns the
        slide exactly as it was left. Framer Motion still plays each slide's
        enter animation, but only on a first real mount: flipping `display` on
        an already-mounted node never re-triggers initial to animate, so a
        revisit appears instantly, mid-progress, with no replayed intro and no
        replayed narration. */}
    <div style={{position:"relative",maxWidth:720,margin:"0 auto"}}>
      {slides.map((s,i)=>{
        if(!visited.has(i) && i!==slide) return null
        return(
          <div key={i} style={{display:i===slide?"block":"none"}}>
            <motion.div
              initial={{opacity:0,y:24,scale:0.98}}
              animate={{opacity:1,y:0,scale:1}}
              transition={{duration:0.32,ease:[0.25,0.46,0.45,0.94]}}
              className="kaus-slidepad" style={{background:pal.card,borderRight: `1px solid ${pal.bdr}`, borderBottom: `1px solid ${pal.bdr}`, borderLeft: `1px solid ${pal.bdr}`,
                borderTop:`3px solid ${s.accent}`,borderRadius:16,
                padding:"2.2rem clamp(1.15rem, 4.8vw, 2.4rem)",
                boxShadow:darkMode?"0 8px 48px rgba(0,0,0,0.5)":"0 8px 48px rgba(0,0,0,0.08)"}}>
              <SlideScope id={"m21s"+i}>{s.content({next:goNext,onGoToPractice:goToPractice,onComplete,dark:darkMode})}</SlideScope>
              <SlideAside n={21} i={i} dark={darkMode} />
            </motion.div>
          </div>
        )
      })}
    </div>
  </div>
}
