import { useState, useEffect, useLayoutEffect, useRef, useId, useCallback, createContext, useContext } from "react"
import { L as tr } from "../lang"
import { scrollPageToTop, scrollElementToTop } from "../pageTop"
import { motion, AnimatePresence } from "framer-motion"
import { piSilence, claimCoachOverlay, releaseCoachOverlay } from "../CoachOverlay"
import { noteRep } from "../trainingLog"
import { stopSpeaking, SpeakThis } from "../Coach"
import Coach from "../Coach"
import { CoachGuide } from "../CoachCompanion"
import { askText, splitAsk } from "../AskBlock"
import { litText, whiteOn } from "../textSafe"
import { Upshot, Hi, useFigK, figPx } from "../slideKit"
// A number as a reader would hear it. Every figure in this chapter prints a
// true minus sign rather than a hyphen; a screen reader handed "−6" may say
// "dash six", "six", or nothing at all, so the spoken layer says the word.
import { say } from "../sliderA11y"
import { ChapterTitle, ChapterDoors } from "../ChapterLanding"
import SlideAside from "../SlideAside"
import { sharedAudioCtx } from "../audio"
// ── Palette ───────────────────────────────────────────────────────────────────
const P = (dark) => ({
  ink:  dark ? "#e8e0d4" : "#1a1814",
  ink2: dark ? "#9e9080" : "#4a4540",
  bg2:  dark ? "#181510" : "#f2ede4",
  bdr:  dark ? "#2a2620" : "#ddd5c8",
  card: dark ? "#1a1714" : "#ffffff",
  warm: dark ? "#d4703a" : "#c8602a", warmT: dark ? "#d97f4f" : "#a24c1c",
  sage: dark ? "#4a8070" : "#2d5a4e", sageT: dark ? "#5b9a8a" : "#2d5a4e",
  sand: dark ? "#b89848" : "#a8893e", sandT: dark ? "#b89848" : "#786024",
  // NEGATIVE. This lived as a local `const neg` on three different slides and
  // one of the three had drifted to a different red, so two adjacent slides
  // were painting the same idea in two hues. It belongs to the palette.
  neg:  dark ? "#e07a5f" : "#A32D2D",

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

// ── Shared UI primitives ───────────────────────────────────────────────────────
// These primitives carry the visual weight of the module, so they are sized
// to match the rest of the app rather than left at body weight: a bold
// coloured eyebrow over a large serif headline, and card labels big enough to
// read as labels. There is no numbered-step primitive here any more: this
// module writes its arguments as chains, where each clause is the reason the
// next one is true, and a ladder of numbered rungs is exactly what that is
// not.
//
// Every Learn slide in this module inherits the heading treatment, which is
// three moderate moves: a 20x3px colored tick before the eyebrow, a graphic
// anchor that says "new section" before the word has even been read; an
// eyebrow a touch bigger and more widely tracked; and a heading about 17%
// larger and a notch heavier with tighter letter-spacing, so the extra size
// reads as considered rather than just bigger. `center` lays the eyebrow row
// out centered for the slides whose heading is centered.
// The hue as a SURFACE that can carry white type. A block whose job is to
// be the loudest thing on screen has to be filled, and the fill cannot be
// the hue that was tuned to be read AS text on a light page.
const _FILL = (() => { const m = {}
  for (const dk of [true, false]) { const p = P(dk)
    for (const k of ["warm", "sage", "sand"]) if (p[k] && p[k + "F"]) m[p[k]] = p[k + "F"] }
  return m })()
const FILL = (c) => _FILL[c] || c

// THE SENTENCE A WRONG PICK EARNS, IN ONE PLACE.
// Every question in this chapter can be got wrong, and withholding the
// explanation while saying nothing in its place is the worst of both: the
// reader already knows they were wrong, and is told nothing about which of
// their steps slipped. This is the panel that says it, under the reaction
// and above the options it is about. It lives out here because several of
// this chapter's questions are written out by hand on their own slides and
// need the identical thing.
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

const SectionTitle = ({ children, eyebrow, accent, dark, center }) => {
  const pal = P(dark)
  const ac = accent || pal.warm
  return (
    <div style={{ marginBottom:"1.3rem", textAlign: center?"center":"left" }}>
      {eyebrow && (
        <div className="kaus-eyebrow" style={{ display:"flex", alignItems:"center", gap:"0.55rem",
                      marginBottom:"1.3rem", justifyContent: center?"center":"flex-start" }}>
          <div style={{ width:20, height:3, borderRadius:2, background:ac, flexShrink:0 }}/>
          <div style={{ fontFamily:"'DM Mono',monospace", fontSize:"1.03rem", fontWeight:800,
                        color:TXT(ac, dark), textTransform:"uppercase", letterSpacing:"0.16em" }}>
            {eyebrow}
          </div>
        </div>
      )}
      <h2 style={{ fontFamily:"'Fraunces',serif", fontSize:"clamp(1.75rem,7.2vw,2.3rem)", fontWeight:800,
                    color:pal.ink, lineHeight:1.25, letterSpacing:"-0.015em", margin:0 }}>
        {children}
      </h2>
    </div>
  )
}

const ConceptCard = ({ title, formula, body, accent, dark, children }) => {
  const pal = P(dark)
  return (
    <div className="kaus-cardx" style={{ background:pal.card, borderTop: `1px solid ${pal.bdr}`, borderRight: `1px solid ${pal.bdr}`, borderBottom: `1px solid ${pal.bdr}`,
                  borderLeft:`5px solid ${accent||pal.warm}`,
                  borderRadius:"0 16px 16px 0", padding:"1.5rem 1.7rem",
                  marginBottom:"1.2rem",
                  boxShadow: dark?"0 2px 12px rgba(0,0,0,0.25)":"0 2px 12px rgba(0,0,0,0.06)" }}>
      {/* No textTransform. Three of these titles carry the coefficient a,
          and uppercasing them printed "Δ < 0, A > 0", which is a different
          letter from the one the card is about. The titles are written in
          the case they should be read in. */}
      {title && (
        <div style={{ fontFamily:"'DM Mono',monospace", fontSize:"1.03rem",
                      letterSpacing:"0.08em",
                      color:TXT(accent, dark)||pal.warmT, fontWeight:700, marginBottom:"0.65rem" }}>
          {title}
        </div>
      )}
      {formula && (
        <div style={{ fontFamily:"'Fraunces',serif", fontSize:"1.7rem", color:pal.ink,
                      fontWeight:600, textAlign:"center", padding:"0.6rem 0",
                      marginBottom: body||children ? "0.8rem" : 0 }}>
          {formula}
        </div>
      )}
      {body && <div style={{ fontSize:"1.2rem", color:pal.ink, lineHeight:1.75 }}>{body}</div>}
      {children}
    </div>
  )
}


// ── The slide verdict ────────────────────────────────────────────────────────
// Every question on a slide reports how it went, first try or not, hint
// opened or not, and Pi reads that back at the foot of the slide, so a slide
// does not end the same way whether it was walked straight through or fought
// for twenty minutes.
//
// It is deliberately NOT a score. The slide that took a second visit gets the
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
// One counter per question instance. `mark` runs on every pick; only the first
// correct one closes the question, so going back to an already-answered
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

// Some slides ask their questions inline rather than through a question card: a
// list of options with their own click handler. Those call this instead, with a
// key of their own choosing, so several questions on one slide stay apart.
function useSlideTallies(){
  const ctx = useContext(SlideCtx)
  const st = useRef({})
  const slot = (k) => st.current[k] || (st.current[k] = { t:0, h:false, d:false })
  const mark = (k, ok, final) => {
    const e = slot(k)
    if (e.d) return
    e.t += 1
    // `final` is for a call that cannot be taken again: it reports what
    // happened rather than waiting for a correct answer that cannot come.
    if (ok || final){ e.d = true; record(ctx, { firstTry: ok && e.t === 1, usedHint: e.h, tries: e.t }) }
  }
  return { mark }
}

// Every question goes through here, so the slide it sits on knows how it
// went. The card itself is untouched: this wrapper only watches.
function MCQ(props){
  const tally = useSlideTally(props.slide)
  const outer = props.onAnswer
  return <MCQInner {...props} onHintOpen={tally.onHint}
    onAnswer={(ok)=>{ tally.mark(ok); outer && outer(ok) }}/>
}
// `topic` and `flavour` are still accepted so no call site has to change,
// but nothing draws them any more: the banner and the pill they fed are
// gone. `bridge` is rendered, as the set-up Pi speaks when the prompt
// carries none of its own.
function MCQInner({given, onHintOpen, q,options,correct,explanation,takeaway,hint,wrongNote,wrongNotes,dark,onAnswer,topic=tr("Check the idea", "Verifica l'idea"),accent,coachTip,bridge,flavour,correctMsgRef:sharedCorrectRef,wrongMsgRef:sharedWrongRef}){
  const pal=P(dark)
  const col=accent||pal.sand
  const [sel,setSel]=useState(null)
  const [shuffled]=useState(()=>{const idx=options.map((_,i)=>i);for(let i=idx.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[idx[i],idx[j]]=[idx[j],idx[i]]};return idx})
  const newCorrect=shuffled.indexOf(correct)
  const ok=sel===newCorrect
  // Pi's reaction is computed once per pick and reused as both the visible
  // header and the Coach's spoken `message`, so what it says (if speech
  // succeeds) always matches what is already guaranteed on screen.
  const [reaction,setReaction]=useState("")
  // Anti-repeat refs created fresh inside an instance only stop ONE question
  // from repeating itself; two siblings on the same slide can still land on
  // the same line by chance. A slide mounting several questions passes down
  // ONE shared pair, and a lone question passes nothing and keeps its own
  // private refs.
  const localCorrectRef=useRef(-1)
  const localWrongRef=useRef(-1)
  const correctMsgRef=sharedCorrectRef||localCorrectRef
  const wrongMsgRef=sharedWrongRef||localWrongRef
  // The challenge is a self-contained arena rather than a question to scroll
  // down to and a static list to scroll through: its own bordered, tinted
  // panel with a corner glow, and the options in a responsive grid with one
  // hue per letter, dealt in one at a time.
  const { setup: promptSetup, ask } = splitAsk(q, col)
  // A prompt that is one bare question has no set-up of its own. The
  // hand-over line written for that question is exactly what Pi should be
  // saying at that moment, so it becomes the set-up rather than being
  // rendered as a separate bubble above the card.
  const setup = promptSetup || (bridge || null)
  const spoken = [typeof setup === "string" ? setup : "", askText(q)]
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
    <div className="kaus-challenge" style={{position:"relative",overflow:"hidden",borderRadius:20,
      border:`2px solid ${col}4d`,padding:"1.25rem clamp(0.8rem, 3.6vw, 1.35rem) 1.35rem",marginTop:"1.2rem",
      background:dark?`linear-gradient(150deg, ${col}16, rgba(0,0,0,0.18) 62%)`
        :`linear-gradient(150deg, ${col}0f, rgba(255,255,255,0.7) 62%)`,
      boxShadow:dark?`0 10px 34px ${col}22`:`0 10px 30px ${col}1a`}}>
      <div aria-hidden="true" style={{position:"absolute",top:-70,right:-60,width:200,height:200,
        borderRadius:"50%",background:col,opacity:dark?0.14:0.09,filter:"blur(60px)",pointerEvents:"none"}}/>
      {/* A QUESTION IS A QUESTION AND A SET OF ANSWERS. EVERYTHING ELSE WENT.
          What used to stand between the figure above and the options: a
          coach bubble captioned "before you answer", a banner with an icon
          and a flavour headline, a pill repeating the topic, an eyebrow
          reading "The question", a SECOND coach bubble reading the prompt
          back, a hint button, and a rule saying "Pick one of 4". Seven
          pieces of furniture, three hundred pixels, and by the time the
          reader had scrolled past them the figure the question is ABOUT was
          off the top of the screen. A question you cannot see the subject
          of is not a question, it is a memory test. And two Pi bubbles
          arguing over the same question is one Pi too many.

          So the card holds the ask and the answers. Pi is in it, small, to
          the left, and Pi READS the question, which costs no space at all
          because the line he says is the line already on the card. The hint
          moves under the options, and `coachTip` rides in with it instead
          of being a second bubble. Same card as Combinatorics. */}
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
        {given && <div style={{marginBottom:"0.75rem"}}>{given}</div>}
        <div style={{display:"flex",gap:"0.6rem",alignItems:"flex-start"}}>
          <span style={{flexShrink:0,marginTop:"0.1rem"}}>{piSprite(38)}</span>
          <div style={{flex:1,minWidth:0,fontFamily:"'Fraunces',serif",
            fontSize:"clamp(1.42rem,3.2vw,1.8rem)",
            fontWeight:800,color:pal.ink,lineHeight:1.32,letterSpacing:"-0.012em",
            paddingLeft:"0.8rem",borderLeft:`4px solid ${col}`}}>{ask}</div>
        </div>
      </div>
      {/* A bare 255px floor cannot shrink, and the slide shell leaves ~241px
          at 320px, so every MCQ on every slide in this module would push its
          option buttons past the right edge on the narrowest phones. min()
          lets the floor collapse to the container and the options fall into
          one column there; above ~290px of content width nothing changes. */}
      <div style={{position:"relative",display:"grid",gap:"0.65rem",
        gridTemplateColumns:"repeat(auto-fit,minmax(min(255px,100%),1fr))"}}>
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
                const right=i===newCorrect
                setReaction(right ? randomVariant(MCQ_CORRECT_LINES,correctMsgRef) : randomVariant(MCQ_WRONG_LINES,wrongMsgRef))
                if(right){playSound("discover");onAnswer(true)}
                else{playSound("wrong");onAnswer(false)}
              }}
              style={{padding:"0.95rem clamp(0.62rem, 2.9vw, 1.05rem)",borderRadius:16,border:`2px solid ${brd}`,
                textAlign:"left",fontSize:"1.3rem",lineHeight:1.4,
                cursor:ok?"default":"pointer",background:bg,color:TXT(txt, dark),fontWeight:fw,
                display:"flex",alignItems:"center",gap:"0.8rem",width:"100%",fontFamily:"inherit",
                boxShadow:sh}}>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",width:"clamp(30px, 8.4vw, 36px)",height:"clamp(30px, 8.4vw, 36px)",flexShrink:0,
                fontWeight:800,display:"flex",alignItems:"center",justifyContent:"center",borderRadius:12,
                background:isCorrectPick?"#2D5A4E":isWrongPick?"#A32D2D":`${hue}1f`,
                border:`1.5px solid ${isCorrectPick?"#2D5A4E":isWrongPick?"#A32D2D":`${hue}80`}`,
                color:TXT((isCorrectPick||isWrongPick)?"#fff":hueT, dark)}}>
                {isCorrectPick?"✓":isWrongPick?"✗":String.fromCharCode(65+i)}
              </span>
              <span style={{minWidth:0}}>{opt}</span>
            </motion.button>
          )
        })}
      </div>
      {/* The hint lives under the options, where a reader who is stuck goes
          looking for it, instead of above them where it is one more thing to
          read past. `coachTip` rides in with it: a reader who opens the hint
          wants everything there is, and one who does not is not interrupted
          by a second bubble. */}
      {(hint||coachTip)&&<div style={{position:"relative",marginTop:"0.85rem"}}>
        <HintButton dark={dark} accent={col} onOpen={onHintOpen}
          hint={hint} tip={coachTip}/>
      </div>}
      {sel!==null&&
        <motion.div initial={{opacity:0,y:ok?-4:4}} animate={{opacity:1,y:0}}
          transition={{type:ok?"spring":"tween",stiffness:350,duration:0.35}}
          className="kaus-ansx kaus-cardx" style={{position:"relative",marginTop:"1rem",padding:"1.05rem 1.2rem",borderRadius:12,
            background:ok?"rgba(45,90,78,0.12)":"rgba(163,45,45,0.1)",
            border:`2px solid ${ok?"#2D5A4E":"#A32D2D"}`,display:"flex",flexDirection:"column",gap:"0.7rem",
            boxShadow:ok?"0 6px 22px rgba(45,90,78,0.18)":"0 6px 22px rgba(163,45,45,0.15)"}}>
          {/* Coach's own enlarged Bubble sub-component carries the header,
              and sits on its own row above the full-width explanation instead
              of squeezed beside a tiny avatar. */}
          <Coach mood={ok?"correct":"wrong"} message={reaction || (ok?tr("Correct", "Giusto"):tr("Not quite", "Non proprio"))} size={36} showBubble autoSpeak dark={dark}/>
          {/* THE WORKING LEADS AND THE POINT CLOSES. These were the other way
              round: the general statement first, then the numbers that make
              it true. A reader who has just answered a question about
              particular numbers is handed the generalisation before the
              reason for it, which is the one order in which neither lands.
              And a wrong pick used to get the two panels withheld and
              nothing in their place; it gets the one sentence that says
              where it went. */}
          {ok
            ? <>
                <Reasoning dark={dark}>{explanation}</Reasoning>
                <Takeaway dark={dark} col={col}>{takeaway}</Takeaway>
              </>
            : <>
                {/* Per-option diagnosis. `wrongNotes` is indexed in SOURCE
                    order, so the screen index has to go back through `shuffled`
                    before it can be used; a missing entry falls back to the
                    single note. */}
                <WrongNote dark={dark}>
                  {(wrongNotes && sel!==null && wrongNotes[shuffled[sel]]) || wrongNote}
                </WrongNote>
                <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.75}}>Card is still open. Go again.</div>
              </>}
        </motion.div>}
    </div>
  )
}

// Anti-repeat for the varied coach lines, and the reason it is written this
// way rather than the obvious way.
//
// The obvious way was here until now: roll a random index, and if it matches
// the one this ref rolled last time, step on by one. It reads as though it
// stops repeats and it does not, because the ref is born inside each
// question. Question four and question five hold two different refs, both
// starting at −1, so nothing at all is comparing their two rolls: with six
// lines in the pool two neighbours landed on the identical line about one run
// in six, which over a chapter of eleven questions is most runs.
//
// What stops it is state that outlives the question, so the bag below lives
// at module scope and is keyed by the pool array itself. Every pool is dealt
// like a hand of cards: shuffled once, handed out one line at a time, and
// reshuffled only when it runs dry, with the reshuffle refusing to put the
// line just spoken back on top. So a reader never hears the same line twice
// running ANYWHERE in the chapter, and never hears line two before every
// other line has had its turn.
//
// This requires the pool to be the SAME array object every call, which is why
// every pool in this file is a module-scope constant and none is written out
// inline at the call site. An array literal built on the spot is a new object
// each time, the bag never finds it, and the anti-repeat quietly does nothing.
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
  if (!twin) return out
  if (typeof out === "function") return x => tr(out(x), twin(x))
  return tr(out, twin)
}

// Pi's reaction lives INSIDE every question's own feedback box instead of
// depending on the peripheral corner avatar. Warm, varied lines for both
// outcomes so no answer in the module gets the same flat
// "Correct"/"Not quite" header twice in a row.
// These are drawn at random by whatever question is on screen, so every
// line has to be true of all of them: the opening sort, the four
// interval-notation rounds and the AND/OR question have no roots, no
// factors and no sign chart in them. Anything about signs or brackets
// belongs on the question that owns it, through its own bumpWrong line.
const MCQ_CORRECT_LINES = [
  "Yes, and you reasoned it out rather than guessed.",
  "That’s it, and nothing else was needed.",
  "Right. That is the move that cracks the rest of this chapter.",
  "Correct, and you never plugged in a single number.",
  "Right. You went where the question actually led.",
  "Got it in one. That instinct is what this chapter is for.",
  "Yes. An inequality is a question about a stretch of the line, and you answered it about the stretch.",
  "Correct. The direction was the whole question, and the direction is the thing people drop.",
  "Right, and you kept track of what was allowed rather than what was convenient.",
  "Yes. Two expressions, one comparison, and you held on to which was which.",
  "That one. Solving an inequality is bookkeeping about sign, and your books balance.",
  "Got it. Nothing in there was a trick, which is what makes the trap work on everybody else.",
]
// A SHARED LINE MAY ASK, NEVER DIAGNOSE. The pool is drawn from at random on
// every wrong pick in the module, so no line here can know which question it
// landed on. Lines that asserted what the reader had done ("somewhere a sign
// went the other way") were therefore bluffing on most of the questions they
// reached, and two of them asserted how many options the card had, which is
// false wherever a question has three. A line may ask a question, or name
// something worth checking; the sentence that says what actually went wrong
// is the per-question WrongNote, which is written for its own question and
// is the only thing here allowed to diagnose.
const MCQ_WRONG_LINES = [
  "Not that one. Read what is actually being asked first. An inequality answers about a stretch of the line, never about a single number.",
  "No. Read your pick back as an answer and ask whether it even answers this question.",
  "Not it. Walk it again one piece at a time. Nothing in here needs a jump.",
  "No. Go back to the line above the options and take it at its word.",
  "No. Did anything in there get multiplied by something negative. That is where the sign turns, and it is the only place it is allowed to.",
  "Close. Try your pick on one concrete number. An inequality that fails a single number is finished.",
  "Not that. Endpoints are a decision of their own, separate from the stretch between them.",
  "No. The answer here is a region rather than a point. Which region did you mean.",
  "Not it. Take it one clause at a time, because each clause narrows the line a little further.",
  "Close. A sign only turns when something licenses it, so go and find what licensed each turn.",
]

// The context is shared with every other sound in the app. See audio.js:
// each file solving the cap on its own is what put the application past it.
// The same pools in Italian, line for line (randomVariant returns the twin).
const MCQ_CORRECT_LINES_IT = [
  "Sì, e ci sei arrivato ragionando, non tirando a indovinare.",
  "Esatto, e non serviva nient'altro.",
  "Giusto. È la mossa che apre il resto di questo capitolo.",
  "Giusto, e non hai sostituito neanche un numero.",
  "Giusto. Sei andato dove la domanda portava davvero.",
  "Presa al primo colpo. Quell'istinto è lo scopo di questo capitolo.",
  "Sì. Una disequazione è una domanda su un tratto della retta, e hai risposto sul tratto.",
  "Giusto. Il verso era tutta la domanda, ed è proprio il verso che la gente perde.",
  "Giusto, e hai tenuto conto di cosa era permesso invece di cosa faceva comodo.",
  "Sì. Due espressioni, un confronto, e non hai mai perso quale era quale.",
  "Quella. Risolvere una disequazione è contabilità dei segni, e i tuoi conti tornano.",
  "Presa. Lì dentro non c'era nessun trucco, ed è proprio per questo che la trappola funziona con tutti gli altri.",
]
const MCQ_WRONG_LINES_IT = [
  "Non quella. Leggi prima cosa ti viene chiesto davvero. Una disequazione risponde su un tratto della retta, mai su un numero solo.",
  "No. Rileggi la tua scelta come risposta e chiediti se risponde almeno a questa domanda.",
  "Non è quella. Ripercorrila un pezzo alla volta. Qui dentro niente richiede un salto.",
  "No. Torna alla riga sopra le opzioni e prendila alla lettera.",
  "No. Qualcosa è stato moltiplicato per un numero negativo? È lì che il verso si inverte, ed è l'unico posto in cui può farlo.",
  "Quasi. Prova la tua scelta su un numero concreto. Una disequazione che fallisce su un solo numero è finita.",
  "Non quella. Gli estremi sono una decisione a sé, separata dal tratto tra di essi.",
  "No. Qui la risposta è una regione, non un punto. Quale regione intendevi?",
  "Non è quella. Prendila una clausola alla volta, perché ogni clausola restringe un po' di più la retta.",
  "Quasi. Un verso si inverte solo quando qualcosa lo autorizza, quindi vai a cercare cosa ha autorizzato ogni inversione.",
]
const VARIANT_IT = new Map([[MCQ_CORRECT_LINES, MCQ_CORRECT_LINES_IT], [MCQ_WRONG_LINES, MCQ_WRONG_LINES_IT]])

function _ac() { return sharedAudioCtx() }
// One AudioContext for the whole module. A new one per call hits the browser
// cap after a few dozen sounds, and every sound in the module then dies
// silently for the rest of the session.
function playSound(t){try{const c=_ac();if(!c)return;const o=c.createOscillator(),g=c.createGain();o.connect(g);g.connect(c.destination);if(t==="discover"){o.frequency.value=523;g.gain.setValueAtTime(0.18,c.currentTime);g.gain.exponentialRampToValueAtTime(0.001,c.currentTime+0.4)}else if(t==="root"){o.frequency.value=784;g.gain.setValueAtTime(0.22,c.currentTime);g.gain.exponentialRampToValueAtTime(0.001,c.currentTime+0.6)}else if(t==="tick"){o.frequency.value=800;g.gain.setValueAtTime(0.08,c.currentTime);g.gain.exponentialRampToValueAtTime(0.001,c.currentTime+0.06)}else{o.frequency.value=200;g.gain.setValueAtTime(0.12,c.currentTime);g.gain.exponentialRampToValueAtTime(0.001,c.currentTime+0.25)};o.start();o.stop(c.currentTime+0.7)}catch(e){}}

function buildSlides(dark) {
  const pal = P(dark)

// ── Parabola sign explorer playground ────────────────────────────────────
  // User drags a point along the parabola. They see when y>0 and when y<0.
  // Goal: discover intuitively that y>0 OUTSIDE the roots, y<0 BETWEEN them.
  return [
    // ── S0: What even is an inequality? (concept-hook intro) ─────────────────
    { accent: pal.sand,
      content: ({dark, next}) => <IneqSlideContent0 dark={dark} next={next}/> },
    // ── S1: Equation vs Inequality ───────────────────────────────────────────
    { accent: pal.warm,
      content: ({dark, next}) => <IneqSlideContent1 dark={dark} next={next}/> },
    // ── S2: The Sign Method ──────────────────────────────────────────────────
    { accent: pal.sage,
      content: ({dark, next}) => <IneqSlideContent2 dark={dark} next={next}/> },
    // ── S3: Sign of a ────────────────────────────────────────────────────────
    { accent: pal.warm,
      content: ({dark, next}) => <IneqSlideContent3 dark={dark} next={next}/> },
    // ── S4: No roots: 3 micro-experiments ────────────────────────────────────
    { accent: pal.sage,
      content: ({dark, next}) => <IneqSlideContent4 dark={dark} next={next}/> },
    // ── S5: Interval notation (before rational inequalities) ──────────────────
    { accent: pal.sand,
      content: ({dark, next}) => <IneqSlideContent5 dark={dark} next={next}/> },
    // ── S6: Rational inequalities ────────────────────────────────────────────
    { accent: pal.warm,
      content: ({dark, next}) => <IneqSlideContent6 dark={dark} next={next}/> },
    // ── S7: Read the graph ────────────────────────────────────────────────────
    { accent: pal.sage,
      content: ({dark, next}) => <IneqSlideContent7 dark={dark} next={next}/> },
    // ── S8: Systems (AND/OR) ─────────────────────────────────────────────────
    { accent: pal.warm,
      content: ({dark, next}) => <IneqSlideContent8 dark={dark} next={next}/> },
    // ── S9: Interval notation practice (last) ─────────────────────────────────
    { accent: pal.sand,
      content: ({dark, onGoToPractice, next}) =>
        <IneqSlideContent9 dark={dark} onGoToPractice={onGoToPractice}/> },
  ]
}

// Every interactive element states, in one short line each: what it lets you
// change, what to watch while you change it, and what it proves. A playground
// that cannot answer the third one is a toy. Three chips, the third carrying
// the weight.

// The four played/setPlayed pairs were threaded from the module down
// through here into every slide, and not one slide component destructured
// them: they are the leftovers of a shared playground latch that each
// slide now keeps for itself.
function SlideRenderer({ content, next, onGoToPractice, onComplete, dark }) {
  return content({ next, onGoToPractice, onComplete, dark })
}

// ── No module-local practice ─────────────────────────────────────────────────
// This module carries no `PracticeMode` and no `view==="practice"` render
// branch, deliberately. Module.jsx mounts every chapter as
// <ModuleComponent mode="learn">, so such a branch is unreachable from the
// first render: entering practice by either route lands in PracticeSession.
//
// A dead branch here is not inert. It carries its own question bank, its own
// scoring and its own coach lines, all of which drift away from the real
// practice engine with nobody able to see the drift, and effort goes into
// editing rows no learner can ever be shown. The only practice in this
// project is the one that actually runs.

export default function InequalitiesModule({ sent,mode, darkMode, onComplete, onGoToPractice, startSlide, onSlideChange }) {
  // Re-entering the chapter starts the slide tallies from nothing.
  useEffect(()=>{ resetTally() },[])
  const pal = P(darkMode)
  // `sent` is set when the reader was aimed at a specific slide from outside
  // the chapter (the beliefs panel's "Take it apart", which knows exactly
  // which slide dismantles the belief). Such a visit opens straight into
  // Learn: Module already skips its own Learn/Practice intro for it, so a
  // landing page here would offer the same two choices a second time, and
  // being sent somewhere and then asked where to go is not a deep link.
  const [view, setView] = useState(mode === "practice" ? "practice" : (sent ? "learn" : "landing"))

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
  const [slide, setSlide] = useState(startSlide||0)
  // Per-slide playground state
  // The render below gives the visible slide's whole subtree a `key={slide}`
  // inside AnimatePresence, so on its own React unmounts that subtree
  // completely (destroying every local useState) the moment the slide is left
  // and builds a brand new one on the way back: every answered question and
  // every playground drag would return in its first-visit state. `visited`
  // tracks every slide index reached in this Learn session; the render below
  // keeps every visited slide mounted from then on (just hidden via CSS
  // `display` when it is not the current one), so its internal state,
  // revealed regions, answered checks, built intervals and all, simply sits
  // there untouched until the reader comes back to it. A slide not yet
  // reached is not mounted at all, so nothing narrates or plays a sound
  // before the reader actually arrives on it.
  const [visited, setVisited] = useState(() => new Set([startSlide||0]))
  // `visited` extended only by goNext leaves every other way of arriving at
  // a slide (Previous, or resuming a saved session at an index nobody has
  // walked to in THIS session) moving `slide` to an index the render guard
  // below still counts as unvisited, and the page comes back empty with only
  // the header on it. Tracking the current slide here covers every route in,
  // including ones added later, instead of patching each navigation callback.
  useEffect(()=>{ setVisited(v=>v.has(slide)?v:new Set(v).add(slide)) },[slide])
  const slides = buildSlides(darkMode)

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

  // Pi's per-slide narration lives in each slide's own local <SlideIntro/>,
  // silent until the first interaction on that slide. Narrating from here
  // instead, by speaking 800ms after mount and again on every slide change
  // through the peripheral overlay, talks before the reader has done
  // anything, on every single slide, which the teaching standard bans. This
  // effect therefore only resets the overlay and speech, so nothing lingers
  // from a previous slide or view.
  useEffect(()=>{
    piSilence(); stopSpeaking()
  },[])
  function goNext() {
    if (slide === slides.length - 1) { onComplete?.(); return }
    // The line belongs to the slide that produced it. Going back
    // (goPrevOrExit below) has always said so; going FORWARD was the one
    // chapter of the twenty-two that did not, so Pi kept reading the slide
    // the reader had just left while the next one was already on screen.
    stopSpeaking(); piSilence()
    const nextSlide = Math.min(slide + 1, slides.length - 1)
    setSlide(nextSlide)
    setVisited(v => v.has(nextSlide) ? v : new Set(v).add(nextSlide))
    scrollPageToTop()
  }

  function goToPractice() {
    onComplete?.()
    onGoToPractice?.()
  }

  // ── Landing ──────────────────────────────────────────────────────────────

  if (view === "landing") {
    return (
      <motion.div initial={{opacity:0,y:16}} animate={{opacity:1,y:0}}
        style={{ maxWidth:720, margin:"0 auto", padding:"1rem" }}>

        <div className="kaus-mast" style={{display:"flex",alignItems:"center",gap:"1rem",flexWrap:"wrap",marginBottom:"1.15rem",paddingTop:"0.3rem"}}>
          <div style={{ fontFamily:"'Fraunces',serif", fontSize:"clamp(1.9rem,8vw,2.6rem)", fontWeight:500 }}>
            <span style={{ color:pal.sandT }}>a</span><span style={{ color:pal.ink }}> ≤ </span>
            <span style={{ color:pal.warmT }}>x</span><span style={{ color:pal.ink }}> ≤ </span>
            <span style={{ color:pal.sageT }}>b</span>
          </div>
          {/* The chapter landing carries one flourish beside its own big symbol: a curve, an arc, a row of dots, drawn at 0.6 opacity next to a heading that already names the subject. It illustrates the title rather than adding to it, and every one of the twenty-one chapters has the same one, so none of them is announced. */}
          <svg aria-hidden="true" focusable="false" width="150" height="60" viewBox="0 0 150 60" style={{ flexShrink:0, opacity:0.6 }}>
            <motion.line x1="8" y1="30" x2="142" y2="30" stroke={pal.bdr} strokeWidth={2}/>
            <motion.line x1="35" y1="14" x2="35" y2="46" stroke={pal.sand} strokeWidth={3.5} strokeLinecap="round"
              initial={{opacity:0}} animate={{opacity:1}} transition={{duration:0.5,delay:0.3}}/>
            <motion.line x1="115" y1="14" x2="115" y2="46" stroke={pal.sage} strokeWidth={3.5} strokeLinecap="round"
              initial={{opacity:0}} animate={{opacity:1}} transition={{duration:0.5,delay:0.45}}/>
            <motion.line x1="35" y1="30" x2="115" y2="30" stroke={pal.warm} strokeWidth={5} strokeLinecap="round"
              initial={{pathLength:0}} animate={{pathLength:1}} transition={{duration:0.7,ease:"easeInOut",delay:0.55}}/>
          </svg>
        </div>

        <ChapterTitle dark={darkMode} pal={pal}
          title={tr(<>The answer is never<br/>one number.</>, <>La risposta non è mai<br/>un numero solo.</>)}
          blurb={tr(<>An equation hands you the one point where two things are exactly equal, and almost
          nothing you ever decide is about that point.{" "}
          <strong style={{color:pal.warmT}}>What you are nearly always after is a whole stretch of the line</strong>:
          every value that still holds. Finding that stretch and showing it is the right one is a
          different skill, and this is it.</>, <>Un'equazione ti consegna l'unico punto in cui due cose sono esattamente uguali, e quasi
          niente di quello che decidi riguarda quel punto.{" "}
          <strong style={{color:pal.warmT}}>Quello che cerchi quasi sempre è un tratto intero della retta</strong>:
          tutti i valori per cui vale ancora. Trovare quel tratto e mostrare che è quello giusto è
          un'abilità diversa, ed è questa.</>)}/>


<ChapterDoors n={2} dark={darkMode} pal={pal}
          learnDesc={tr("Where a parabola sits above zero and how a sign table answers it, then the direction, the two awkward cases, and the ones with a fraction in them.", "Dove una parabola sta sopra lo zero e come lo dice una tabella dei segni, poi il verso, i due casi scomodi, e quelle con una frazione dentro.")}
          practiceDesc={tr("Miss one and the next comes down a notch, so a bad start does not bury you.", "Sbagliane una e la successiva scende di un gradino, così una partenza storta non ti seppellisce.")}
          onLearn={()=>setView("learn")} onPractice={()=>onGoToPractice?.()}/>

        {/* The four application labels that used to stand here, and why
            they are gone, are in chapterOut.jsx. This chapter used darkMode
            where the rest use dark, so the flag is passed by its name. */}
        
      </motion.div>
    )
  }

  // ── Practice ─────────────────────────────────────────────────────────────
  

  // ── Learn ─────────────────────────────────────────────────────────────────
  function goPrevOrExit() {
    stopSpeaking(); piSilence()
    if (slide > 0) {
      setSlide(s => Math.max(s - 1, 0))
      // Going back is as much a new page as going forward. A bare
      // setTimeout(80) fires once against a slide that is still growing,
      // which is the failure pageTop.js was written to end.
      scrollPageToTop()
    } else {
      setView("landing")
    }
  }
  return (
    <div>
      <div style={{ display:"flex", alignItems:"center", gap:"1rem",
                    maxWidth:720, margin:"0 auto", marginBottom:"0.5rem" }}>
        <motion.button whileHover={{ x:-2, scale:1.03, boxShadow:`0 4px 14px ${pal.warm}2a` }} whileTap={{ scale:0.96 }}
          onClick={goPrevOrExit}
          style={{ background:`${pal.warm}14`, border:`1.5px solid ${pal.warm}50`, borderRadius:12,
            padding:"0.5rem 1.05rem", color:pal.ink, fontSize:"0.93rem", fontWeight:600,
            fontFamily:"'DM Mono',monospace", letterSpacing:"0.08em",
            textTransform:"uppercase", cursor:"pointer", minHeight:40,
            display:"flex", alignItems:"center", gap:"0.4rem",
            boxShadow:`0 2px 8px ${pal.warm}14`, transition:"background 0.2s" }}>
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
          ever reached stays mounted here permanently (display:none when it is
          not the current one) instead of being swapped for a fresh instance
          on every navigation, so Previous returns to exactly the state that
          slide was left in. Framer Motion still plays each slide's own enter
          animation, but only the ONE time it first mounts: flipping `display`
          back and forth on an already-mounted node never re-triggers
          initial→animate, so revisiting a slide just shows it instantly,
          mid-progress, with no replayed intro animation and no replayed coach
          narration. */}
      <div style={{ position:"relative", maxWidth:720, margin:"0 auto" }}>
        {slides.map((sl, i) => {
          if(!visited.has(i) && i!==slide) return null
          return (
            <div key={i} style={{ display: i===slide ? "block" : "none" }}>
              <motion.div id={i===slide ? "kaus-slide" : undefined}
                initial={{opacity:0,y:24,scale:0.98}} animate={{opacity:1,y:0,scale:1}}
                transition={{duration:0.32,ease:[0.25,0.46,0.45,0.94]}}
                className="kaus-slidepad" style={{ background:pal.card, borderRight: `1px solid ${pal.bdr}`, borderBottom: `1px solid ${pal.bdr}`, borderLeft: `1px solid ${pal.bdr}`,
                         borderTop:`3px solid ${sl.accent}`, borderRadius:16,
                         padding:"2.2rem clamp(1.15rem, 4.8vw, 2.4rem)",
                         boxShadow: darkMode?"0 8px 48px rgba(0,0,0,0.5)":"0 8px 48px rgba(0,0,0,0.08)" }}>
                <SlideScope id={"m2s"+i}><SlideRenderer content={sl.content} next={goNext} onGoToPractice={goToPractice} onComplete={onComplete} dark={darkMode}/></SlideScope>
                <SlideAside n={2} i={i} dark={darkMode} />
              </motion.div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

// ── Shared UI components ──────────────────────────────────────────────────────
function LevelBadge({ dark, label }) {
  const pal = P(dark)
  return (
    <div style={{ fontFamily:"'DM Mono',monospace", fontSize:"0.93rem",
                  letterSpacing:"0.16em", textTransform:"uppercase",
                  color:pal.sageT, textAlign:"center", margin:"0.6rem 0 0.3rem" }}>
      ✓ {label}
    </div>
  )
}

function Next({ dark, onClick, label }) {
  const pal = P(dark)
  return (
    <motion.button data-kaus-next="" data-hold="" onClick={() => { onClick && onClick(); scrollPageToTop() }}
      whileHover={{ y:-2, scale:1.02, boxShadow:"0 8px 22px rgba(200,96,42,0.35)" }}
      whileTap={{ scale:0.96 }}
      style={{ display:"block", margin:"0.5rem auto 0", padding:"0.7rem 2.1rem",
               background:pal.warmF, border:"none", borderRadius:12,
               color:"#fff", fontSize:"1.12rem", fontWeight:700, cursor:"pointer",
               boxShadow:"0 3px 10px rgba(200,96,42,0.2)" }}>
      {label || tr("Continue →", "Continua →")}
    </motion.button>
  )
}

// Four hues that identify the four option slots in a challenge, so A, B, C and
// D are told apart by colour and not only by a letter. They are deliberately
// NOT the palette's sage or the wrong-answer red: those two mean "correct" and
// "incorrect" everywhere in this app, and an option must not look like it is
// already telling the answer before it has been picked.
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
// See _EXPLANATION_STANDARD.md. An `explanation` written as ONE paragraph
// gives every explanation in the project the same shape however different its
// content. These four pieces are the vocabulary an explanation is built from
// instead; a call site picks the one or two that fit ITS idea, which is what
// keeps every explanation looking like itself rather than like a template.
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

export function ExSteps({dark, steps=[], accent}) {
  const pal = P(dark)
  const col = accent || pal.sand
  return (
    // Numbered boxes make every argument look like an assembly manual, and a
    // number tells the reader nothing that the order of the lines is not
    // already telling them. The steps hang off one accent rail, each arriving
    // under the one before it, and the final line, where the answer actually
    // lands, carries the weight.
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

export function ExFormula({dark, formula, caption, accent}) {
  const pal = P(dark)
  const col = accent || pal.sand
  return (
    <motion.div initial={{opacity:0,scale:0.96}} animate={{opacity:1,scale:1}}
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
      {caption && <div style={{padding:"0.8rem 1rem",fontSize:"1.3rem",color:pal.ink2,lineHeight:1.6,
        background:dark?"rgba(0,0,0,0.18)":"rgba(255,255,255,0.55)"}}>{caption}</div>}
    </motion.div>
  )
}

// A WARNING TRIANGLE ON A NOTE THAT IS NOT A WARNING. All four asides in
// this chapter extend the point just made ("why that was never going to
// work", "and the stretches", "what AND always does"), and every one of
// them was stamped with ⚠️, which says danger before a word is read. The
// note is marked the way the reference chapter marks it, and the way the
// systems and polynomials chapters now do: a bar of the accent down the
// left edge and the label in that accent, so it reads as an aside in the
// colour of the thing it is about.
export function ExNote({dark, children, accent, label}) {
  if (label == null) label = tr("One more thing", "Ancora una cosa")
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

// ── How a question introduces itself ──────────────────────────────────
// A question with small text, no title and nothing marking it out as a
// question does not read as a challenge at all. This module has two question
// components, `MCQ` and the region check on S7, so the presentation is
// factored out here and dropped on both: a banner with the per-question topic
// on a filled pill, a gradient underline, and Pi opening on its own
// mood="challenge" animation. The banner shows only until the question is
// answered, because the feedback box below then has its own Coach reacting to
// the actual pick, and two talking avatars at once fight each other.
//
// A read under the question is worth its place only when it says something
// about the mathematics. A line whose content is that the options are options
// earns none of the reader's attention however well it is drawn, so
// `coachTip` is optional and a question with nothing worth saying at that
// moment passes none, which renders nothing at all.


// ── Post-answer explanation ───────────────────────────────────────────────
// A labeled header separates the explanation from the coach's reaction above
// it, so it is clear where the calculation ends and the words begin, and the
// scoped `.mcq-explain` rule marks every <strong> already written into these
// explanations in ITS OWN inline color, so the computed values and the
// punchline stand out of the prose around them without rewriting a single
// explanation string. (A scoped <style> element in JSX is already how
// Coach.jsx ships its keyframes.)
//
// The mark is a rule under the value, not a grey block around it. A block
// cuts the sentence into pieces and says only that the number is a number:
// the reader still has to work out what it MEANS from the words either side,
// and those words end up visually demoted. A monospace value with a coloured
// rule under it stays inside the sentence that gives it its meaning, and the
// sentence stays readable straight through.
const MCQ_EXPLAIN_CSS = `.mcq-explain strong { font-family:'DM Mono',monospace; font-weight:800; overflow-wrap:anywhere; color:color-mix(in srgb, currentColor 26%, var(--emph, #2d5a4e)); }
.mcq-explain > :first-child { margin-top: 0 !important; }`
// NO HEADER. It used to open with a 📐 and the words "How it follows",
// which is an eyebrow announcing that an explanation is about to happen,
// directly under a coach who has just reacted and directly above the
// explanation itself. The working is the answer to "why", and the reader
// has just asked.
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

// Per-slide narration that never blocks. Pi has one short line about the
// slide's topic but never speaks on mount and never gates the content below
// it silently waits for the reader's own first move (a tap or drag anywhere
// on the slide, or a scroll), speaks exactly once, then gets out of the way.
// Generic, takes {dark, beats}, and matches the SlideIntro in
// QuadraticModule.jsx.
function SlideIntro({ dark, beats }) {
  const [open, setOpen] = useState(false)
  // The guide bar is drawn through a portal into document.body, so hiding
  // the slide it belongs to does not hide the bar: only closing it does,
  // and closing it plays a spring that keeps the leaving slide's bar on
  // screen for about half a second over the slide that replaced it, next
  // to an ambient figure that has already come back. Unmounting the guide
  // takes the portal with it in the same commit.
  const [live, setLive] = useState(true)
  const anchorRef = useRef(null)
  const releaseTimer = useRef(null)
  useEffect(() => () => { if (releaseTimer.current) clearTimeout(releaseTimer.current) }, [])

  // Every slide the reader has visited stays mounted, hidden with
  // display:none, so an intro has to know whether it is the one on screen.
  // A slide hidden with display:none has no offsetParent, while a slide
  // merely scrolled past still has one, and that is exactly the
  // distinction needed.
  const onScreen = () => {
    const el = anchorRef.current
    return !!el && el.offsetParent !== null
  }

  // THE CORNER IS CLAIMED BEFORE THE SLIDE IS PAINTED.
  // Pi in the bottom-right corner is the ambient channel, and a slide with
  // its own guide bar claims it so the two are never on screen together.
  // This chapter never claimed it at all: it imported neither claim nor
  // release, so the ambient figure stood in the corner through every slide
  // that opened a guide bar in the middle. Claiming from a plain effect
  // happens AFTER the browser has painted, and mounting one of these
  // slides is a few hundred milliseconds of work, so the first frame of
  // the new slide would still carry the previous slide's corner figure and
  // the claim would take it away a frame later: a figure that appears with
  // the slide and is immediately removed. A layout effect runs after the
  // DOM is in place and before that paint. Coming back with Previous flips
  // an ancestor's display without rendering this component at all, which
  // is why the frame loop stays.
  const claimedRef = useRef(false)
  useLayoutEffect(() => {
    let taken = false
    let openTimer = null
    function take() {
      if (taken || !onScreen()) return
      taken = true
      setLive(true)
      if (!claimedRef.current) { claimedRef.current = true; claimCoachOverlay() }
      openTimer = setTimeout(() => setOpen(true), 260)
    }
    let raf = 0
    const tick = () => { take(); if (!taken) raf = requestAnimationFrame(tick) }
    tick()
    return () => {
      if (raf) cancelAnimationFrame(raf)
      if (openTimer) clearTimeout(openTimer)
      if (claimedRef.current) { claimedRef.current = false; releaseCoachOverlay() }
    }
  }, [])

  // Leaving the slide closes the bar, unmounts it, and gives the corner
  // back. All three have to happen: the claim above is held from arrival,
  // so without the release it would outlive the slide that made it.
  useEffect(() => {
    const t = setInterval(() => {
      if (onScreen()) return
      setOpen(false)
      setLive(false)
      if (releaseTimer.current) { clearTimeout(releaseTimer.current); releaseTimer.current = null }
      if (claimedRef.current) { claimedRef.current = false; releaseCoachOverlay() }
    }, 120)
    return () => clearInterval(t)
  }, [])

  return (<>
    <span ref={anchorRef} aria-hidden="true" style={{ display:"block", height:0 }}/>
    {live && <CoachGuide open={open} dark={dark} beats={beats} onDone={() => {
      setOpen(false)
      // The corner comes back after the bar has gone, not with it: the bar
      // fades out on a spring that takes about four tenths of a second,
      // and handing the channel back in the same instant puts the ambient
      // figure under a bar that is still there.
      if (releaseTimer.current) clearTimeout(releaseTimer.current)
      releaseTimer.current = setTimeout(() => {
        if (claimedRef.current) { claimedRef.current = false; releaseCoachOverlay() }
      }, 460)
    }}/>}
  </>)
}

// ── S0: What even is an inequality? (module concept-hook) ───────────────────
// A head-to-head DUEL rather than a row of cards: the exact same real
// scenario (the speed limit) stated once as an equation and once as an
// inequality, facing off across a bold "VS" divider. The equation side
// resolves to a single point, the inequality side to a shaded stretch of the
// line, which is the whole pedagogical point of the slide, shown rather than
// told. The temperature and budget examples ride along as small "same fight,
// different scenery" chips underneath instead of their own card row, and
// "what’s ahead" closes as a horizontal chip strip, not a third row of cards.
function IneqSlideContent0({dark, next}) {
  const pal = P(dark)
  const [introOk, setIntroOk] = useState(null)
  return <>
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:tr("One word changes the answer from a dot to a whole stretch of road.", "Una parola cambia la risposta da un punto a un intero tratto di strada.") },
    ]}/>

    <motion.div initial={{opacity:0,y:-6}} animate={{opacity:1,y:0}} style={{textAlign:"center",marginBottom:"1.3rem"}}>
      {/* THE EYEBROW SPENT THE CHAPTER'S OWN WORD ON A ROAD SIGN. It read
          "same road, same sign, different fine print", and the next slide
          opens "an inequality is a question about sign. Nothing else, all
          chapter", after which the word means plus or minus about thirty
          more times. A reader who gets there and looks back finds the
          chapter's load-bearing term used once, on the first screen, to
          mean a metal plate by a motorway. What the slide is actually
          about is the SHAPE of the answer, which is what the two cards
          under it print in full: the equation answers with a dot, the
          inequality answers with a stretch. */}
      <SectionTitle dark={dark} accent={pal.warm} center
        eyebrow={tr("A dot, or a stretch", "Un punto, o un tratto")}>
        {tr("An equation. An inequality. Same speed limit.", "Un'equazione. Una disequazione. Lo stesso limite di velocità.")}
      </SectionTitle>
    </motion.div>

    {/* The duel: two facing cards + a VS divider between them. */}
    {/* Three fixed columns squeeze each card to about 110px on a phone while
        it holds "x ≤ 70" at 2.2rem, which overflows the card. A wrapping flex
        row keeps the head-to-head on a wide screen and stacks the two sides
        with the VS between them when there is no room for both. */}
    {/* The drawing IS the slide. A point against a range drawn as a thin rule
        with a dot on it, twice, the second one wearing a small arrowhead,
        gives two pictures that look the same, and then the caption underneath
        has to carry the contrast the picture is supposed to hand over in an
        instant. These are proper number lines instead, both on the same axis
        with 70 marked under it, so the two are directly comparable: one
        filled point sitting alone on an otherwise empty line, against a band
        that has real width and a shaded region under it. Each card also reads
        in five clean beats rather than five stacked paragraphs: who it is,
        the question it answers, the statement on a strip of its own, the
        picture, the verdict. */}
    {/* On a phone the two sides stack, and the badge has to land BETWEEN them
        rather than tucked against the right edge of the first card, which is
        where plain flex-wrap puts it: a 46px item still fits beside a card that
        has already shrunk. One media query, and the badge takes a line of its
        own the moment the duel stops being side by side. */}
    <style>{`@media (max-width:600px){ .ineq-duel-vs{flex-basis:100% !important;width:100% !important;} }`}</style>
    <div style={{position:"relative",display:"flex",flexWrap:"wrap",
      gap:"0.6rem",alignItems:"stretch",marginBottom:"0.9rem"}}>

      {/* ── The equation side ─────────────────────────────────────────────
          Deliberately the quiet one. It is the tool the reader already owns,
          and the chapter is about the other one. */}
      <motion.div initial={{opacity:0,x:-16}} animate={{opacity:1,x:0}} transition={{delay:0.1,type:"spring",stiffness:220}}
        style={{flex:"1 1 245px",minWidth:0,
          background:dark?pal.bg2:"#fbfaf7",border:`1.5px solid ${pal.bdr}`,borderRadius:16,
          padding:"1rem 1.05rem 1.1rem",display:"flex",flexDirection:"column"}}>
        <div style={{display:"flex",alignItems:"center",gap:"0.45rem",marginBottom:"0.55rem"}}>
          <span style={{width:8,height:8,borderRadius:"50%",background:pal.ink2,flexShrink:0}}/>
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
            color:pal.ink2,textTransform:"uppercase",letterSpacing:"0.13em"}}>{tr("Equation", "Equazione")}</span>
        </div>
        {/* Each card leads with the QUESTION its tool answers, because that
            is what decides which tool gets reached for. Contrasting two
            sentences about one speed limit instead teaches nothing about WHY
            the two tools both exist: equations answer a problem that pins
            down a value, inequalities describe a limit. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",color:pal.ink,
          fontWeight:600,lineHeight:1.38,marginBottom:"0.75rem"}}>
          {tr(<>Which value makes this <b style={{color:pal.ink}}>exactly</b> true?</>,
          <>Quale valore la rende <b style={{color:pal.ink}}>esattamente</b> vera?</>)}
        </div>
        {/* The two statements ARE the slide, so each side's line of maths
            reads at hero size, on a strip of its own: a bare line of maths
            floating between two paragraphs does not look like the thing being
            talked about. */}
        <div style={{borderRadius:12,padding:"0.5rem 0.7rem",textAlign:"center",marginBottom:"0.55rem",
          background:dark?`${pal.sage}1a`:`${pal.sage}0e`,border:`1.5px solid ${pal.sage}55`}}>
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"2rem",fontWeight:800,color:TXT(pal.sage, dark)}}>
            x = 70
          </span>
        </div>
        <div style={{marginTop:"auto"}}>
          {/* "The answer is a dot" sits under this picture, so the label is
              not for the word dot, it is for the emptiness around it: one
              mark on a line that runs on in both directions. That emptiness
              is the whole of the comparison with the card opposite. */}
          <svg role="img" aria-label={tr("A number line with one solid dot on it, at 70. Everywhere else along the line is bare.", "Una retta numerica con un solo punto pieno, in 70. Tutto il resto della retta è vuoto.")}
            viewBox="0 0 220 56" style={{width:"100%",height:"auto",display:"block"}}>
            <line x1="12" y1="28" x2="208" y2="28" stroke={pal.bdr} strokeWidth="4" strokeLinecap="round"/>
            <line x1="140" y1="20" x2="140" y2="36" stroke={pal.bdr} strokeWidth="2" strokeLinecap="round"/>
            <motion.circle initial={{scale:0}} animate={{scale:1}}
              transition={{delay:0.65,type:"spring",stiffness:400,damping:14}}
              cx="140" cy="28" r="9" fill={pal.ink2} stroke={pal.card} strokeWidth="3"
              style={{transformBox:"fill-box",transformOrigin:"center"}}/>
            <text x="140" y="51" textAnchor="middle" fontFamily="'DM Mono',monospace"
              fontSize="13" fontWeight="700" fill={pal.ink2}>70</text>
          </svg>
        </div>
        <div style={{borderTop:`1px solid ${pal.bdr}`,marginTop:"0.7rem",paddingTop:"0.6rem",
          display:"flex",alignItems:"baseline",gap:"0.4rem",justifyContent:"center",flexWrap:"wrap"}}>
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
            letterSpacing:"0.14em",textTransform:"uppercase",color:pal.ink2}}>{tr("The answer is", "La risposta è")}</span>
          <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,color:pal.ink}}>{tr("a dot", "un punto")}</span>
        </div>
      </motion.div>

      <motion.div className="ineq-duel-vs"
        initial={{opacity:0,scale:0.6}} animate={{opacity:1,scale:1}} transition={{delay:0.4,type:"spring",stiffness:300}}
        style={{flex:"0 0 auto",display:"flex",alignItems:"center",justifyContent:"center",
          width:46,margin:"0 auto",padding:"0 0.2rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:700,color:pal.warmT,
          width:46,height:46,borderRadius:"50%",display:"flex",alignItems:"center",justifyContent:"center",
          background:dark?`${pal.warm}22`:`${pal.warm}16`,border:`2px solid ${pal.warm}`}}>
          VS
        </div>
      </motion.div>

      {/* ── The inequality side ───────────────────────────────────────────
          The loud one, because it is what the chapter is for. */}
      <motion.div initial={{opacity:0,x:16}} animate={{opacity:1,x:0}} transition={{delay:0.1,type:"spring",stiffness:220}}
        style={{flex:"1 1 245px",minWidth:0,
          background:pal.card,border:`1.5px solid ${pal.warm}70`,borderRadius:16,
          padding:"1rem 1.05rem 1.1rem",display:"flex",flexDirection:"column",
          boxShadow:`0 0 0 3px ${pal.warm}12`}}>
        <div style={{display:"flex",alignItems:"center",gap:"0.45rem",marginBottom:"0.55rem"}}>
          <span style={{width:8,height:8,borderRadius:"50%",background:pal.warm,flexShrink:0}}/>
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
            color:pal.warmT,textTransform:"uppercase",letterSpacing:"0.13em"}}>{tr("Inequality", "Disequazione")}</span>
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",color:pal.ink,
          fontWeight:600,lineHeight:1.38,marginBottom:"0.75rem"}}>
          {tr(<>Which values keep this <b style={{color:pal.warmT}}>acceptable</b>?</>,
          <>Quali valori la mantengono <b style={{color:pal.warmT}}>accettabile</b>?</>)}
        </div>
        <div style={{borderRadius:12,padding:"0.5rem 0.7rem",textAlign:"center",marginBottom:"0.55rem",
          background:dark?`${pal.warm}20`:`${pal.warm}12`,border:`1px solid ${pal.warm}44`}}>
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"2rem",fontWeight:800,color:pal.warmT}}>
            x ≤ 70
          </span>
        </div>
        <div style={{marginTop:"auto"}}>
          {/* The filled endpoint is the one thing "x ≤ 70" does not show and
              the picture does: the boundary is standing inside the stretch,
              not at the edge of it. Worth more here than the shading, which
              the caption under the card already names. */}
          <svg role="img" aria-label={tr("The same number line, with 70 marked by a solid dot and the whole stretch to the left of it shaded and arrowed, running off the end of the line. The dot is filled in, so 70 itself belongs to the stretch.", "La stessa retta numerica, con 70 segnato da un punto pieno e tutto il tratto alla sua sinistra colorato e con una freccia, che esce dalla fine della retta. Il punto è pieno, quindi 70 stesso appartiene al tratto.")}
            viewBox="0 0 220 56" style={{width:"100%",height:"auto",display:"block"}}>
            <line x1="12" y1="28" x2="208" y2="28" stroke={pal.bdr} strokeWidth="4" strokeLinecap="round"/>
            <line x1="140" y1="20" x2="140" y2="36" stroke={pal.bdr} strokeWidth="2" strokeLinecap="round"/>
            {/* The region, which is the whole point: it has width, and it is
                shaded, so it cannot be mistaken for another line with a dot. */}
            <motion.g initial={{scaleX:0}} animate={{scaleX:1}} transition={{delay:0.65,duration:0.55,ease:"easeOut"}}
              style={{transformBox:"fill-box",transformOrigin:"right center"}}>
              <rect x="22" y="13" width="118" height="30" rx="10" fill={pal.warm} opacity={dark?0.32:0.26}/>
              <rect x="22" y="25" width="118" height="7" rx="3.5" fill={pal.warm}/>
              <path d={`M22,28 L34,20 L34,36 Z`} fill={pal.warm}/>
            </motion.g>
            <motion.circle initial={{scale:0}} animate={{scale:1}}
              transition={{delay:0.95,type:"spring",stiffness:400,damping:14}}
              cx="140" cy="28" r="9" fill={pal.warm} stroke={pal.card} strokeWidth="3"
              style={{transformBox:"fill-box",transformOrigin:"center"}}/>
            <text x="140" y="51" textAnchor="middle" fontFamily="'DM Mono',monospace"
              fontSize="13" fontWeight="700" fill={pal.warmT}>70</text>
          </svg>
        </div>
        <div style={{borderTop:`1px solid ${pal.warm}33`,marginTop:"0.7rem",paddingTop:"0.6rem",
          display:"flex",alignItems:"baseline",gap:"0.4rem",justifyContent:"center",flexWrap:"wrap"}}>
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
            letterSpacing:"0.14em",textTransform:"uppercase",color:pal.ink2}}>{tr("The answer is", "La risposta è")}</span>
          <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,color:pal.warmT}}>{tr("a stretch", "un tratto")}</span>
        </div>
      </motion.div>
    </div>

    {/* THE SPEED SLIDER THAT USED TO SIT HERE IS GONE, at Simone's
        request: "e meglio se lo togli, e molto bruttino". It was a native
        range input with two verdict chips reading yes and no under it, in
        a chapter whose own number lines say the same thing better, and it
        looked like a form control dropped into the middle of a lesson. The
        two cards above and the two number lines carry the point; what this
        slide needs is not a third telling of it. */}


    {/* The verdict carries two beats, so it is a lead line and then a card
        per side, each colour matched to the duel card it belongs to, rather
        than both beats buried in one small sentence. */}
    <motion.div initial={{opacity:0}} animate={{opacity:1}}
      style={{marginBottom:"1.2rem"}}>
      {/* The same two pictures again, in miniature. Two bordered boxes of
          text would make the reader take on faith that "isolated points" and
          "a region" are the dot and the stretch from the duel above. Drawn
          instead, three dots against a shaded band say it before the sentence
          does. */}
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(178px, 100%), 1fr))",
        gap:"0.6rem",marginBottom:"1.1rem"}}>
        {[
          {eq:"f(x) = 0", col:pal.ink2, colT:pal.ink2, kind:"dots",
            what:tr(<>a handful of <b style={{color:pal.ink}}>isolated points</b></>, <>una manciata di <b style={{color:pal.ink}}>punti isolati</b></>)},
          {eq:"f(x) > 0", col:pal.warm, colT:pal.warmT, kind:"band",
            what:tr(<>a whole <b style={{color:pal.warmT}}>region</b> where the sign holds</>, <>un'intera <b style={{color:pal.warmT}}>regione</b> in cui il segno vale</>)},
        ].map(({eq,col,colT,what,kind},i)=>(
          <div key={i} style={{borderRadius:12,padding:"0.85rem 0.95rem 0.9rem",textAlign:"center",
            border:`1.5px solid ${col}${dark?"66":"59"}`,background:dark?`${col}14`:`${col}0a`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.4rem",fontWeight:800,
              color:TXT(colT, dark),lineHeight:1.25}}>{eq}</div>
            {/* The comment above says it: these two drawings say it before
                the sentence under them does. A reader who gets only the
                sentence gets the confirmation without the thing being
                confirmed, so each one names what is actually on the line. */}
            <svg role="img" aria-label={kind==="dots"
                ? tr("A line carrying three separate dots, well apart, with nothing marked between them.", "Una retta con tre punti separati, ben distanti, senza niente segnato tra di loro.")
                : tr("A line with one unbroken shaded band laid along its middle, every point inside it taken.", "Una retta con una sola fascia colorata continua stesa nel mezzo, ogni punto al suo interno preso.")}
              viewBox="0 0 170 22" style={{width:"100%",maxWidth:180,height:"auto",
              display:"block",margin:"0.55rem auto 0.5rem"}}>
              <line x1="8" y1="11" x2="162" y2="11" stroke={pal.bdr} strokeWidth="3" strokeLinecap="round"/>
              {kind === "dots"
                ? [42,85,128].map(x => <circle key={x} cx={x} cy="11" r="5.5" fill={col}/>)
                : <>
                    <rect x="36" y="1" width="98" height="20" rx="9" fill={col} opacity={dark?0.32:0.26}/>
                    <rect x="36" y="8" width="98" height="6" rx="3" fill={col}/>
                  </>}
            </svg>
            <div style={{fontSize:"1.2rem",color:pal.ink2,lineHeight:1.45}}>{what}</div>
          </div>
        ))}
      </div>

      {/* Contrasting two sentences about one speed limit and stopping there
          never tells a reader WHY inequalities are their own machinery rather
          than a footnote to equations. This block answers exactly that: the
          three situations where the question is inherently "for which
          values", the epsilon one included, since that is the honest
          high-level reason the tool matters well past school exercises. */}
      <div className="kaus-cardx" style={{borderRadius:16,padding:"1.1rem 1.2rem",
        border:`2px solid ${pal.sage}`,background:dark?`${pal.sage}14`:`${pal.sage}0a`}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:700,
          color:pal.ink,lineHeight:1.4,marginBottom:"0.85rem"}}>
          {tr(<>Almost nothing real pins down to <span style={{color:pal.ink2}}>one number</span>.{" "}
          <span style={{color:pal.sageT}}>That is why this chapter exists.</span></>,
          <>Quasi niente di reale si riduce a <span style={{color:pal.ink2}}>un solo numero</span>.{" "}
          <span style={{color:pal.sageT}}>È per questo che esiste questo capitolo.</span></>)}
        </div>
        {/* THREE LABELLED ROWS USED TO SIT HERE: 🛡️ margins and
            tolerances, 🚪 where a formula is allowed to run, 🎯 getting
            arbitrarily close, the last one carrying |f(x) − L| < ε with a
            gloss for each mark. Simone, and all three points land: the
            layout is robotic, an icon and a heading and a sentence three
            times over; the √x and log one is true but of no use to anybody
            on the first screen of the chapter; and the epsilon line is a
            piece of calculus landing before the reader has met a single
            inequality, which can only confuse.
            One of them is worth the space, and it is worth more than the
            three were if it is actually told: the bridge. Not as a heading
            with a sentence under it, but as something the reader has driven
            over. */}
        {/* THREE PARAGRAPHS ON THE BRIDGE STOOD HERE and Simone is right
            that they are too long for this spot: "non mi piace che sia così
            lunga questa scritta, annoia chi viene perché non è qui per
            leggere cose ma per imparare e viverle." The reader has just
            watched a dot become a stretch of road, two screens above. They
            do not need the idea explained a second time at length; they need
            one sentence that makes it bite. */}
        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.72}}>
          {tr(<>Nobody built the last bridge you drove over to hold{" "}
          <i>exactly</i> the weight that was on it that morning. They picked a limit and made
          sure the stress <b style={{color:pal.sageT}}>stays under it for every load it will
          ever see</b>, empty at four in the morning, jammed solid in the rain. The answer
          that got it built was not a number.</>,
          <>Nessuno ha costruito l'ultimo ponte su cui sei passato per reggere{" "}
          <i>esattamente</i> il peso che aveva sopra quella mattina. Hanno scelto un limite e si sono
          assicurati che lo sforzo <b style={{color:pal.sageT}}>resti sotto quel limite per ogni carico che
          vedrà mai</b>, vuoto alle quattro del mattino, bloccato nel traffico sotto la pioggia. La risposta
          che l'ha fatto costruire non era un numero.</>)}
        </div>
      </div>
    </motion.div>

    {/* THE ROADMAP IS GONE. Three numbered cards announcing what the next
        three slides will cover told the reader nothing they could use and
        pushed the slide another screen longer. A chapter that has to
        promise what it is about to do has not started doing it. */}

    {/* The three cards above are all "for which values" questions. The line
        between that and "which value" is the whole subject, so the reader
        draws it before the chapter starts rather than being told where it
        is. */}
    {/* Pi's hand-over was the ask in other words: the card already says
        three of the four are settled by an inequality and asks for the odd
        one out, so the sentence above it told the reader nothing they were
        not about to read. It sets the stakes of the distinction instead and
        leaves the counting to the card. */}
    <MCQ
      topic={tr("Which question needs an equation", "Quale domanda ha bisogno di un'equazione")}
      // Pi's set-up line removed: Simone, on each of these, that the
      // bubble before a question says nothing the question needs.
      flavour="predict"
      accent={pal.sage}
      // THE TIP THAT STOOD HERE WAS TRUE OF ANY QUESTION. "Nothing about
      // the subject matter separates them, the only thing that can is what
      // each one hands back" is a description of the whole chapter, not a
      // way into this question, and Simone said so: it could sit under any
      // card and still fit. The hint below does the work instead, and it
      // points at the actual words on the four options.
      q={<>
        {/* THE QUESTION USED TO SHRINK ITSELF. The card that holds an ask
              already sets it at clamp(1.42rem, 3.2vw, 1.8rem), and a wrapper
              written at 1.3rem here overrode that and made the one line a
              reader has to act on smaller than the prose above it. Simone,
              on this very question: ingrandiscila. It inherits now. */}
          <div style={{fontWeight:700,color:pal.ink,lineHeight:1.35}}>
          {tr(<>Three of these are settled by an inequality. Which one needs an{" "}
          <b style={{color:pal.warmT}}>equation</b>?</>,
          <>Tre di queste si risolvono con una disequazione. Quale ha bisogno di{" "}
          <b style={{color:pal.warmT}}>un'equazione</b>?</>)}
        </div>
      </>}
      options={[
        tr("Find the exact speed at which the car crosses the line", "Trovare la velocità esatta con cui l'auto taglia il traguardo"),
        tr("Decide which batch sizes keep the cost under budget", "Decidere quali dimensioni del lotto tengono il costo sotto il budget"),
        tr("Find every temperature at which the reaction stays stable", "Trovare ogni temperatura a cui la reazione resta stabile"),
        tr("Say which lengths of rope are long enough to reach", "Dire quali lunghezze di corda sono abbastanza lunghe da arrivare"),
      ]}
      wrongNotes={[
        null,
        tr("Under budget is a ceiling, and a ceiling is cleared by a whole run of batch sizes rather than by one. Read the answer back as a sentence and it comes out as a range.", "Sotto il budget è un tetto, e un tetto lo rispetta un'intera serie di dimensioni del lotto, non una sola. Rileggi la risposta come frase e viene fuori un intervallo."),
        tr("The word doing the work there is every. An answer that is a set of temperatures is an inequality whether or not anybody writes a symbol.", "La parola che fa il lavoro lì è ogni. Una risposta che è un insieme di temperature è una disequazione, che qualcuno scriva il simbolo o no."),
        tr("Long enough is a floor. Any rope longer than that one also reaches, so the answer runs from one length upward instead of stopping at it.", "Abbastanza lunga è un pavimento. Ogni corda più lunga di quella arriva anche lei, quindi la risposta parte da una lunghezza e va verso l'alto invece di fermarsi lì."),
      ]}
      correct={0}
      explanation={<>
        <ExFacts dark={dark} accent={pal.sage} items={[
          // The lead of an ExFacts item is a coloured word the eye lands on
          // first, so it has to be the thing being talked about rather than
          // a pointer at it. "the speed one" and "the other three" are both
          // pointers, and they also read as sentence fragments starting in
          // lower case.
          { term:tr('One number', 'Un numero'), color:pal.warmT,
            read:tr(<>is all the speed question wants back, and pinning down one number is exactly
              what an equation is for.</>, <>è tutto quello che vuole la domanda sulla velocità, e fissare un solo numero è esattamente
              ciò a cui serve un'equazione.</>) },
          { term:tr('A whole set', 'Un insieme intero'), color:pal.sageT,
            read:tr(<>is what the other three want: a run of batch sizes, a band of temperatures,
              every rope past a certain length.</>, <>è quello che vogliono le altre tre: una serie di dimensioni del lotto, una fascia di temperature,
              ogni corda oltre una certa lunghezza.</>) },
        ]}/>
      </>}
      takeaway={tr(<>Before reaching for a method, read what the question wants back: a single value, or the set of values that work. The second is an inequality even when nobody writes a symbol.</>, <>Prima di scegliere un metodo, leggi cosa vuole la domanda: un solo valore, o l'insieme dei valori che funzionano. Il secondo è una disequazione anche quando nessuno scrive il simbolo.</>)}
      hint={tr("One word in each option decides it. Under, every, long enough: each of those lets more than one answer through the door. One of the four has a word that lets exactly one through. Find that word.", "In ogni opzione decide una parola. Sotto, ogni, abbastanza lunga: ciascuna fa passare più di una risposta. Una delle quattro ha una parola che ne fa passare esattamente una. Trova quella parola.")}
      wrongNote={tr("Read the one you picked back as an answer. Batch sizes, temperatures and rope lengths all come back as a run of values that work, and a run of values is an inequality. Only one of the four comes back as a single number.", "Rileggi quella che hai scelto come risposta. Dimensioni del lotto, temperature e lunghezze di corda tornano tutte come una serie di valori che funzionano, e una serie di valori è una disequazione. Solo una delle quattro torna come un numero solo.")}
      onAnswer={v=>{if(v){setIntroOk(true)}}}
    />

    {introOk&&<Next dark={dark} onClick={next} label={tr("The sign of a product →", "Il segno di un prodotto →")}/>}
  </>
}

// ── S1: Equation vs Inequality ──────────────────────────────────────────────
// A graph carries this slide. Five buttons printing f(x) at five chosen x
// values onto a bare number line is a sign table with a coat of paint: it can
// state THAT the sign flips at a root, but it cannot show WHY, because the
// why is a picture. The parabola is above the axis in some places and below
// it in others, and "above" is the whole of what f(x) > 0 means. Take the
// curve away and the fact has to be memorised.
//
// So the curve is the slide, revealed in the order the reasoning runs:
//   1. here is f(x), nothing marked;
//   2. solving the EQUATION marks where it crosses the axis, the only thing
//      an equation ever asks for, and the thing the student already knows
//      how to do;
//   3. colour the curve by which side of the axis it is on, and that colour
//      simply IS the sign of f(x);
//   4. drop those pieces onto the x-axis, and the intervals read themselves off.
// Then the rule, with the parabola flippable so the student sees the arms
// decide everything: opening up, positive outside the roots; opening down,
// the reverse.
//
// The type on the graph is sized for the column it lands in, not for the
// viewBox. 14 units on a 680-wide viewBox rendered into a ~530px column comes
// out around eleven physical pixels, smaller than any body text on the page,
// on the one thing in a graph that is actually meant to be read. Everything
// that carries meaning, tick numbers, root labels, the curve, the painted
// axis, is up by roughly half again, and the margins are wide enough to give
// it somewhere to sit.
//
// Nothing here is coloured until the learner says what they think. A
// pre-coloured graph next to a SO → SO → THEREFORE ladder is a proof handed
// over, and a proof handed over is read, agreed with, and forgotten within
// the hour. The curve is drawn in one neutral tone, the three stretches of
// the x-axis are empty and claimable, the roots are draggable and the sign of
// a is the learner's to flip. Only after a commitment does the picture
// answer. Three in a row, with the roots somewhere new each time, and the
// point makes itself: where the roots sit never mattered, only which way the
// arms pointed. That is something noticed in one's own answers, which is the
// only way it stays.
function fmtN(v){ return String(v).replace("-", "−") }
function num(v){ const r = Math.round(v*100)/100; return fmtN(String(r)) }

// ── The sign probe ───────────────────────────────────────────────────────────
// Asking the learner to operate a machine, by dragging a free probe or
// pressing through five stops, is work rather than insight. A one-press sweep
// is no better: the sign chart exists so that every point does NOT have to be
// tested, only where each factor flips and then one decision per stretch, and
// a sweep that walks every point on the line performs in full the exhaustive
// check the method is there to spare. The animation and the idea it teaches
// would point in opposite directions.
//
// What this keeps is the alignment (a flip in a switch lines up with a
// crossing on the curve to the pixel), the speed, and no tedium. WHO fills
// the bottom row is the whole of it.
//   The two switches paint themselves on arrival. They are facts about one
//   factor each and there is nothing in them to discover.
//   The product row starts EMPTY, already cut into its three stretches by the
//   two gold lines, and the reader calls each one + or −. Three decisions,
//   about five seconds, and each one is a claim that can be wrong.
//   A wrong call is never answered. The two switches above that stretch light
//   up and the question becomes "one is up and one is down, what does that
//   make?", which is the evidence already on the screen.
//   The sweep survives as the CONFIRMATION, unlocked once all three are called:
//   the curve's own colouring is painted by the pass, and the reader watches it
//   agree with the row just built. It is the reward for having committed
//   instead of the substitute for committing.
// The curve's coloured stretches stay hidden until then, because they are the
// answer, and an answer on screen makes the three calls a formality.
function SignProbe({ dark, onDone }) {
  // On a 320px phone this frame lands on a card narrow enough that its
  // labels fell under the 11.5px readability floor. figPx asks for a size
  // ON SCREEN, so figPx's own max(base, ...) holds every wider reading
  // exactly where it was and only the narrow phone grows the type; every
  // label in the figure grows by the same factor, so the hierarchy the
  // drawing already had is the hierarchy it keeps.
  const figRef = useRef(null), figK = useFigK(figRef)
  const tally = useSlideTallies()
  const pal = P(dark)
  const neg = pal.neg
  const axis = dark ? "#5f574c" : "#b5aca1"
  const lab  = dark ? "#9e9080" : "#6b6258"
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "")

  // The chart lost two rows, so it lost their height: 680 tall was the
  // curve plus a factor row for x + 2, a factor row for x \u2212 2 and the
  // product underneath. It is the curve and one row the reader fills.
  const W = 680, H = 548, M = 52, PLOT = 400
  const XMIN = -4.2, XMAX = 4.2, YMIN = -7, YMAX = 14
  const px = v => M + (v - XMIN) / (XMAX - XMIN) * (W - 2 * M)
  const py = v => (PLOT - M) - (v - YMIN) / (YMAX - YMIN) * (PLOT - 2 * M)
  const f = v => v * v - 4
  const y0 = py(0), x0 = px(0)

  const X0 = XMIN + 0.15, X1 = XMAX - 0.15

  // ── the three stretches the two zeros cut the line into ────────────────────
  // `truth` is never shown until the reader has called it. `why` is what the
  // two switches above that stretch are already saying, which is the evidence
  // a wrong call gets pointed at instead of the answer.
  // THE EVIDENCE IS THE CURVE, NOT A ROW OF BRACKETS.
  // These three used to be answered by reading two switch rows drawn under
  // the plot, one per factor, and Simone is right that this is the sign
  // study arriving before anybody has been shown what it is a study OF:
  // "non hai manco fatto come ti avevo chiesto di mostrare graficamente
  // dove e positiva e dove negativa la parabola del grafico, ma diretto sei
  // andato allo studio del segno, che l'utente non capisce." The rows are
  // gone. What is left is the curve, the two places it meets the axis, and
  // the one question the picture can answer by itself: over this stretch,
  // is the ink above the line or below it?
  const REGIONS = [
    { a:XMIN, b:-2,   truth:"pos",
      why:tr("Put your finger on the curve to the left of −2 and follow it across.", "Metti il dito sulla curva a sinistra di −2 e seguila.") },
    { a:-2,   b:2,    truth:"neg",
      why:tr("Put your finger on the curve between the two gold marks and follow it across.", "Metti il dito sulla curva tra i due segni dorati e seguila.") },
    { a:2,    b:XMAX, truth:"pos",
      why:tr("Put your finger on the curve to the right of 2 and follow it across.", "Metti il dito sulla curva a destra di 2 e seguila.") },
  ]
  const [calls, setCalls] = useState([null, null, null])
  const [nudge, setNudge] = useState(-1)
  const solved = calls.every((c, i) => c === REGIONS[i].truth)

  const [x, setX] = useState(X0)
  const [phase, setPhase] = useState("calling")   // calling | running | done
  const rafRef = useRef(0)
  const doneRef = useRef(false)

  function call(i, s) {
    if (calls[i]) return
    tally.mark("region"+i, s === REGIONS[i].truth)
    if (s === REGIONS[i].truth) {
      playSound("discover")
      setNudge(-1)
      setCalls(c => { const n = [...c]; n[i] = s; return n })
    } else {
      playSound("wrong")
      setNudge(i)
    }
  }

  useEffect(() => {
    if (solved && !doneRef.current) { doneRef.current = true; playSound("root"); onDone?.() }
  }, [solved, onDone])

  function sweep() {
    if (phase === "running") return
    cancelAnimationFrame(rafRef.current)
    setPhase("running")
    setX(X0)
    playSound("tick")
    const now = () => (typeof performance !== "undefined" ? performance.now() : Date.now())
    const t0 = now(), dur = 2600
    let flipped = { a:false, b:false }
    const tick = () => {
      const t = Math.min(1, (now() - t0) / dur)
      // a touch of ease at both ends, otherwise steady: the middle is where the
      // two crossings are, and they should not be rushed through
      const e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2
      const v = X0 + (X1 - X0) * e
      setX(v)
      if (!flipped.b && v >= -2) { flipped.b = true; playSound("tick") }
      if (!flipped.a && v >= 2)  { flipped.a = true; playSound("tick") }
      if (t < 1) rafRef.current = requestAnimationFrame(tick)
      else { setPhase("done"); playSound("discover") }
    }
    rafRef.current = requestAnimationFrame(tick)
  }
  useEffect(() => () => cancelAnimationFrame(rafRef.current), [])

  const swept = phase === "done" ? X1 : x
  // The curve's own colouring is the answer, so it stays off the screen until
  // the reader has committed to all three. Then the pass paints it.
  const painted = phase === "calling" ? M - 20 : px(swept) + 2

  // `fa` and `fb` were the two factors, read off for a strip that is gone.
  const fv = f(x)
  const sgnCol = v => (Math.abs(v) < 0.02 ? pal.sand : v > 0 ? pal.sage : neg)

  const curvePts = () => {
    const p = []
    for (let i = 0; i <= 180; i++) { const v = XMIN + (XMAX - XMIN) * i / 180; p.push(`${px(v).toFixed(1)},${py(f(v)).toFixed(1)}`) }
    return p.join(" ")
  }

  // the three tracks, drawn under the plot on the SAME x axis so a flip in a
  // switch lines up with the crossing on the curve to the pixel
  // These sit on a 680-unit viewBox that renders into roughly 310px on a
  // phone, a scale of about 0.46, so a size written here is worth LESS THAN
  // HALF as many physical pixels. Everything that has to be read is sized
  // from that number and not from how it looks in the source: 26 units is
  // twelve real pixels, which is the floor.
  // The two factor rows that used to live here, one for x + 2 and one for
  // x − 2, are gone with the sign study. See the note on REGIONS: this
  // chart is the curve and the reader's own call about it, nothing else.
  /* The three pairs of call buttons are the first thing a reader touches in
     this chapter, and at the old 58x42 units they landed as 21x15 physical
     pixels on a 360px phone: a thumb target smaller than the glyph inside it.
     The narrowest stretch is 151 units wide, so 2*66 + 14 is the widest the
     pair can be, and the row grew to 78 to buy the height. A transparent
     rect inside each <g> takes the tap beyond the painted edge as well. */
  const PROD_Y = 440, PROD_H = 86
  const colOf = s => (s === "pos" ? pal.sage : neg)
  const BTN = 66, GAP = 14

  return (
    <div style={{ background:pal.card, border:`2px solid ${pal.bdr}`, borderRadius:20,
                  padding:"1.1rem 1rem 1.1rem", marginBottom:"1.1rem",
                  boxShadow: dark?"0 6px 28px rgba(0,0,0,0.32)":"0 6px 28px rgba(0,0,0,0.07)" }}>

      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.5rem, 5.5vw, 1.85rem)",
        fontWeight:800,color:pal.ink,lineHeight:1.3,marginBottom:"0.3rem"}}>
        {tr("The curve is already drawn. Say where it sits.", "La curva è già disegnata. Di' dove sta.")}
      </div>
      {/* Stage direction in prose is wasted on a row that is already drawn
          empty, already cut into three stretches, and already carrying a +
          and a − button in each one. The fact about the picture stays a
          sentence; the task becomes a pill sitting on the affordance, the
          shape the reference slides use. */}
      {/* THE TWO SWITCH ROWS WERE EXPLAINED HERE. They are gone, and so is
          the sentence about them. What is left is the fact the reader needs
          before touching anything: the curve meets the axis twice, those two
          places cut the line into three stretches, and over each stretch the
          curve stays on one side the whole way. */}
      <div style={{fontSize:"1.3rem",fontWeight:600,color:pal.ink,lineHeight:1.6,marginBottom:"0.7rem"}}>
        {tr(<>The curve meets the axis at the two gold marks. Between them it never crosses again, so <b style={{color:pal.sandT,fontWeight:800}}>over each of the three stretches it is on one side the whole way</b>.</>,
        <>La curva incontra l'asse nei due segni dorati. Tra di essi non lo attraversa più, quindi <b style={{color:pal.sandT,fontWeight:800}}>su ciascuno dei tre tratti sta sempre dalla stessa parte</b>.</>)}
      </div>
      <div style={{display:"inline-flex",alignItems:"center",gap:"0.5rem",marginBottom:"0.85rem",
        fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
        letterSpacing:"0.08em",textTransform:"uppercase",color:pal.warmT,
        background:dark?`${pal.warm}22`:`${pal.warm}12`,border:`1.5px solid ${pal.warm}`,
        borderRadius:20,padding:"0.42rem 1rem"}}>
        <motion.span animate={{y:[0,4,0]}} transition={{duration:1.5,repeat:Infinity,ease:"easeInOut"}}
          style={{display:"inline-block"}}>↓</motion.span>
        {tr("Call each stretch", "Decidi ogni tratto")}
      </div>

      {/* This frame holds the six calls, so role="img" is out: it would make
          its own controls presentational. A group keeps them reachable and
          still carries a name, and the name is the state of the chart: the
          curve is drawn, the row under it is the reader's to fill, and how
          much of it is filled is the one thing a reader needs to know before
          reaching for the next button. */}
      <svg ref={figRef} role="group" aria-label={tr(`The curve of x squared minus 4 on a numbered axis, meeting the axis at minus 2 and at 2, with a gold mark at each. Under it one row cut into the three stretches those marks make, for the reader to call the curve above or below the axis on each. It is ${
          solved?"filled in: above on the left, below in the middle, above on the right"
          :calls.filter(Boolean).length===0?"still empty, waiting for a call on each of the three"
          :`filled in ${calls.filter(Boolean).length} of 3 stretches so far`}.`, `La curva di x al quadrato meno 4 su un asse numerato, che incontra l'asse in meno 2 e in 2, con un segno dorato in ciascuno. Sotto, una riga divisa nei tre tratti creati da quei segni, per decidere su ciascuno se la curva sta sopra o sotto l'asse. ${
          solved?"È completa: sopra a sinistra, sotto in mezzo, sopra a destra"
          :calls.filter(Boolean).length===0?"È ancora vuota, aspetta una decisione su ciascuno dei tre"
          :`Finora ${calls.filter(Boolean).length} tratti su 3 decisi`}.`)}
        viewBox={`0 0 ${W} ${H}`} style={{width:"100%",height:"auto",display:"block"}}>
        <defs>
          <clipPath id={`pp-${uid}`}>
            <rect x={M-14} y={M-14} width={W-2*M+28} height={PLOT-2*M+28}/>
          </clipPath>
          {/* the confirming pass paints the curve's own colours behind itself */}
          <clipPath id={`sw-${uid}`}>
            <rect x={M-20} y={0} width={Math.max(0, painted-(M-20))} height={PLOT+20}/>
          </clipPath>
        </defs>

        <g clipPath={`url(#sw-${uid})`}>
          {[[XMIN,-2,"pos"],[-2,2,"neg"],[2,XMAX,"pos"]].map(([p,q,s],i)=>(
            <rect key={i} x={px(p)} y={M-14} width={px(q)-px(p)} height={PLOT-2*M+28}
              fill={colOf(s)} opacity={dark?0.16:0.11}/>
          ))}
        </g>

        <line x1={M-14} y1={y0} x2={W-M+14} y2={y0} stroke={axis} strokeWidth={3}/>
        <line x1={x0} y1={M-14} x2={x0} y2={PLOT-M+14} stroke={axis} strokeWidth={2} opacity={0.45}/>
        {[-4,-3,-2,-1,1,2,3,4].map(v=>(
          <line key={`tk${v}`} x1={px(v)} y1={y0-7} x2={px(v)} y2={y0+7}
            stroke={axis} strokeWidth={2} opacity={0.65}/>
        ))}
        <text x={W-M+12} y={y0-18} textAnchor="end" fontFamily="'DM Mono',monospace"
          fontSize={figPx(12.2, figK, 34)} fontWeight="bold" fontStyle="italic" fill={lab}>x</text>

        <g clipPath={`url(#pp-${uid})`}>
          <polyline points={curvePts()} fill="none" stroke={pal.warm} strokeWidth={9}
            strokeLinecap="round"/>
        </g>

        {/* the two zeros, and the gold rule each one owns all the way down */}
        {[-2,2].map(r=>(
          <g key={r}>
            <line x1={px(r)} y1={y0} x2={px(r)} y2={H-8}
              stroke={pal.sand} strokeWidth={2.5} strokeDasharray="7,7" opacity={0.7}/>
            <circle cx={px(r)} cy={y0} r={15} fill={pal.sand} stroke={pal.card} strokeWidth={5}/>
            <text x={px(r)} y={y0+46} textAnchor="middle" fontFamily="'DM Mono',monospace"
              fontSize={figPx(12.2, figK, 34)} fontWeight="bold" fill={TXT(pal.sand, dark)}>{fmtN(r)}</text>
          </g>
        ))}

        {/* the probe on the curve, only while the pass is confirming */}
        {phase !== "calling" && (
          <>
            <line x1={px(x)} y1={y0} x2={px(x)} y2={py(fv)} stroke={sgnCol(fv)}
              strokeWidth={5} strokeDasharray="9,7" opacity={0.95}/>
            <circle cx={px(x)} cy={py(fv)} r={13} fill={sgnCol(fv)} stroke={pal.card} strokeWidth={4}/>
          </>
        )}

        {/* A WRONG CALL USED TO POINT AT THE TWO SWITCH ROWS. There are no
            rows any more, so it rings the stretch itself, over the curve,
            which is where the reader has to look. */}
        {nudge >= 0 && (
          <motion.rect key={`nu${nudge}`}
            initial={{opacity:0}} animate={{opacity:[0,1,1,0.75]}}
            transition={{duration:1.1,times:[0,0.15,0.7,1]}}
            x={px(REGIONS[nudge].a)+3} y={M-14}
            width={px(REGIONS[nudge].b)-px(REGIONS[nudge].a)-6}
            height={PLOT-2*M+28} rx={10}
            fill="none" stroke={pal.sand} strokeWidth={4}/>
        )}

        {/* ── the reader's row: where the curve sits ────────────────────────
            It used to be labelled "their product" and called with a plus or
            a minus, which is the sign study asked for before the picture
            that justifies it. The row is the same three stretches, and the
            call is the one thing the curve above can settle by itself:
            over this stretch, is it drawn above the axis or below it? */}
        {/* CENTRED ON THE STRIP, not left-aligned on it. At 33 units this
            line was 556 wide and started at M with room to spare; once the
            type grows on a 320px phone to clear the readability floor it
            needs 633 of the 680 the frame has, and anchored at M its last
            word ran off the right edge. Centred, the same line has the same
            margin at both ends and nothing is cut at any width. */}
        <text x={W/2} y={PROD_Y-12} textAnchor="middle" fontFamily="'DM Mono',monospace"
          fontSize={figPx(11.8, figK, 33)}
          fontWeight="bold" fill={pal.ink}>{tr("the curve, over each stretch", "la curva, su ogni tratto")}</text>
        <rect x={M} y={PROD_Y} width={W-2*M} height={PROD_H} rx={7}
          fill="none" stroke={pal.bdr} strokeWidth={2}/>
        {REGIONS.map((r,i)=>{
          const xa = px(r.a), xb = px(r.b), mid = (xa+xb)/2
          if (calls[i]) return (
            <motion.g key={i} initial={{opacity:0,scale:0.9}} animate={{opacity:1,scale:1}}
              transition={{type:"spring",stiffness:420,damping:22}}
              style={{transformBox:"fill-box",transformOrigin:"center"}}>
              <rect x={xa} y={PROD_Y} width={xb-xa} height={PROD_H} fill={colOf(calls[i])}
                opacity={dark?0.85:0.9}/>
              <text x={mid} y={PROD_Y+PROD_H/2+12} textAnchor="middle"
                fontFamily="'DM Mono',monospace" fontSize={figPx(12.2, figK, 34)} fontWeight="bold"
                fill="#fff" letterSpacing="0.06em">
                {xb-xa < 250
                  ? (calls[i] === "pos" ? "↑" : "↓")
                  : (calls[i] === "pos" ? "↑ ABOVE" : "↓ BELOW")}
              </text>
            </motion.g>
          )
          return (
            <g key={i}>
              <rect x={xa+2} y={PROD_Y+2} width={xb-xa-4} height={PROD_H-4} rx={6}
                fill={dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.028)"}
                stroke={nudge===i ? pal.sand : pal.bdr} strokeWidth={nudge===i?3:2}
                strokeDasharray="6,5"/>
              {[["pos","↑"],["neg","↓"]].map(([s,glyph],k)=>{
                const bx = mid + (k === 0 ? -BTN - GAP/2 : GAP/2)
                return (
                  // Six <g onClick> and nothing else: this slide could not be
                  // finished from a keyboard at all, and it gates Next. A
                  // button inside an svg is still a button, so it takes the
                  // role, the stop in the tab order, Enter and Space, and a
                  // name that says WHICH stretch it is calling, because
                  // "plus" repeated three times names nothing.
                  <g key={s} onClick={()=>call(i,s)} style={{cursor:"pointer",outlineOffset:2}}
                    role="button" tabIndex={calls[i]?-1:0}
                    aria-disabled={calls[i]?true:undefined}
                    aria-label={tr(`Call the curve ${s==="pos"?"above the axis":"below the axis"} ${
                      i===0?"on the stretch left of minus 2":i===1?"on the stretch between minus 2 and 2":"on the stretch right of 2"}`, `Di' che la curva sta ${s==="pos"?"sopra l'asse":"sotto l'asse"} ${
                      i===0?"nel tratto a sinistra di meno 2":i===1?"nel tratto tra meno 2 e 2":"nel tratto a destra di 2"}`)}
                    onKeyDown={e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();e.stopPropagation();call(i,s)}}}>
                    <rect x={bx-6} y={PROD_Y-8} width={BTN+12} height={PROD_H+16}
                      fill="transparent"/>
                    <rect x={bx} y={PROD_Y+4} width={BTN} height={PROD_H-8} rx={9}
                      fill={dark?`${colOf(s)}33`:`${colOf(s)}1c`}
                      stroke={colOf(s)} strokeWidth={2}/>
                    <text x={bx+BTN/2} y={PROD_Y+PROD_H/2+15} textAnchor="middle"
                      fontFamily="'DM Mono',monospace" fontSize={figPx(15.0, figK, 42)} fontWeight="bold"
                      fill={colOf(s)}>{glyph}</text>
                  </g>
                )
              })}
            </g>
          )
        })}

        {/* the playhead, tying the point on the curve to the row below it */}
        {phase !== "calling" && (
          <line x1={px(x)} y1={M-14} x2={px(x)} y2={H-6}
            stroke={pal.ink} strokeWidth={2.5} opacity={0.5}/>
        )}
      </svg>

      {/* What a wrong call gets: the evidence already on screen, never the answer. */}
      <AnimatePresence>
        {nudge >= 0 && !calls[nudge] && (
          <motion.div key={`n${nudge}`} initial={{opacity:0,y:-6}} animate={{opacity:1,y:0}} exit={{opacity:0}}
            style={{marginTop:"0.8rem",borderRadius:12,padding:"0.7rem 0.9rem",
              borderLeft:`5px solid ${pal.sand}`,background:dark?`${pal.sand}1c`:`${pal.sand}12`,
              fontSize:"1.2rem",color:pal.ink,lineHeight:1.6}}>
            {REGIONS[nudge].why} <b>{tr("Is the ink above the axis there, or below it?", "Lì la linea sta sopra l'asse, o sotto?")}</b>
          </motion.div>
        )}
      </AnimatePresence>

      {/* The pass is the reward for having committed, so it only exists once
          all three stretches have been called. */}
      {/* THE SWEEP RUNS ONCE AND THAT IS THE WHOLE OF IT. The button used
          to turn into "Run it again ↺" when the sweep finished, which
          re-ran an animation the reader had already watched and left the
          three calls sitting under a control that looked like it still had
          something to do. Simone: "il tasto Run it again non mi piace,
          perche bugga tutto e risulta inutile, basta che confermi le
          risposte dell'utente, non devi fare questa cosa". So it confirms
          the calls and then gets out of the way. */}
      {solved && phase !== "done" && (
        <motion.button initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}
          whileHover={phase==="running"?{}:{y:-2,boxShadow:`0 8px 24px ${pal.warm}55`}}
          whileTap={phase==="running"?{}:{scale:0.97}}
          onClick={sweep} disabled={phase==="running"}
          style={{width:"100%",padding:"0.9rem 1rem",borderRadius:12,marginTop:"0.85rem",
            border:"none",
            cursor: phase==="running" ? "default" : "pointer",
            background: pal.warmF,
            color: TXT("#fff", dark),
            fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:800,
            boxShadow:`0 6px 20px ${pal.warm}44`,
            display:"flex",alignItems:"center",justifyContent:"center",gap:"0.6rem"}}>
          {phase === "calling" && <>{tr("Check it against the curve", "Confrontalo con la curva")}
            <motion.span animate={{x:[0,6,0]}} transition={{duration:1.4,repeat:Infinity}}
              style={{display:"inline-block",fontSize:"1.3rem"}}>→</motion.span></>}
          {phase === "running" && <>{tr("Checking…", "Controllo…")}</>}
        </motion.button>
      )}

      {/* one compact live line, not a table of numbers */}
      {phase !== "calling" && (
        <div style={{marginTop:"0.85rem",display:"flex",alignItems:"center",gap:"0.5rem",
          flexWrap:"wrap",padding:"0.7rem 0.9rem",borderRadius:12,
          border:`2px solid ${pal.bdr}`,background:dark?"rgba(255,255,255,0.03)":"rgba(0,0,0,0.02)",
          fontFamily:"'DM Mono',monospace",fontWeight:800}}>
          {/* POS and NEG are not captions on this strip, they ARE the concept
              the whole slide is about, so they are not allowed to end up as
              the smallest type in the playground with the ordinary numbers
              beside them running half again as large. */}
          <span style={{fontSize:"1.3rem",color:pal.ink}}>x = {num(x)}</span>
          {/* A divider is a rule, not a glyph. As a character in the border
              colour it was a hairline nobody could see; as a 1px block it
              does the job it was drawn for. */}
          <span aria-hidden="true" style={{width:1,alignSelf:"stretch",minHeight:"1.1em",
            background:pal.bdr,flexShrink:0}}/>
          {/* THIS STRIP USED TO PRINT x + 2 AND x \u2212 2 WITH A SIGN EACH,
              and then an arrow to f(x), which is the factor table again in
              one line. What the sweep is confirming is simpler and is the
              whole point of the slide: at this x the curve has a height, and
              the sign of that height is which side of the axis it is on. */}
          <span style={{display:"inline-flex",alignItems:"center",gap:"0.4rem"}}>
            <span style={{fontSize:"1.2rem",color:pal.ink}}>{tr("height", "altezza")} = {num(fv)}</span>
            <span style={{fontSize:"1.12rem",padding:"0.18rem 0.75rem",borderRadius:999,
              background:sgnCol(fv),color:"#fff",letterSpacing:"0.05em"}}>
              {Math.abs(fv) < 0.02 ? tr("ON THE AXIS", "SULL'ASSE") : fv > 0 ? tr("ABOVE", "SOPRA") : tr("BELOW", "SOTTO")}</span>
          </span>
        </div>
      )}

    </div>
  )
}

function IneqSlideContent1({dark, next}) {
  const pal = P(dark)
  const neg = pal.neg
  const [swept, setSwept] = useState(false)

  return (
    <>
      {/* A coach who reads the heading aloud is noise, and the heading is
          printed two inches below him. Pi's line says the one thing the
          heading does not, which is that nothing new has to be learned to
          answer this. */}
      <SlideIntro dark={dark} beats={[
        { mood:"challenge", eyebrow:"Coach Pi",
          text:tr("You already know how to draw this curve, and that turns out to be the whole method.", "Sai già come disegnare questa curva, e si scopre che è tutto il metodo.") },
      ]}/>
      {/* THE SAME CLAIM STOOD HERE THREE TIMES RUNNING. The heading said an
          equation asks where a function is zero and an inequality asks where
          it is positive; the paragraph under it then argued the point; and
          the line under THAT announced that an inequality is the study of
          the sign of a function, nothing more. Three tellings before the
          reader reached anything to do. Simone: you can say fewer things,
          but say them well. The heading makes the claim, the paragraph earns
          it, and nothing says it a third time. */}
      {/* THE SECOND SENTENCE WAS INSIDE THE HEADING AND BROKE IT. Simone:
          "non mi piace ne come hai organizzato graficamente questo titolo
          perche vai a capo male ed e brutto." A heading is one line that
          makes one claim; the aside about the whole chapter is a line of
          its own underneath, where it can be read as an aside. */}
      <SectionTitle dark={dark} accent={pal.warm} eyebrow={tr("The sign of a function", "Il segno di una funzione")}>
        {tr(<>An inequality is a question about{" "}
        <span style={{color:pal.warmT}}>sign</span>.</>, <>Una disequazione è una domanda sul{" "}
        <span style={{color:pal.warmT}}>segno</span>.</>)}
      </SectionTitle>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
        letterSpacing:"0.06em",color:TXT(pal.sandT, dark),marginTop:"-0.5rem",
        marginBottom:"0.9rem"}}>
        {tr("Nothing else, all chapter.", "Nient'altro, per tutto il capitolo.")}
      </div>

      {/* THIS SLIDE NO LONGER OPENS BY SUMMARISING THE LAST ONE.
          It carried a "thread" line, a house convention of one quiet italic
          sentence recalling where the reader had just come from. Simone:
          "non voglio che ci sia il riassunto nelle slide di cio che e
          successo prima". A reader who has just finished the previous slide
          does not need it read back; what they need is to be walked into
          the next scene. So the line stays, and its job changes. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
        fontWeight:400,color:pal.ink,lineHeight:1.8,
        marginTop:"0.7rem",marginBottom:"0.85rem"}}>
        {tr(<>A curve is above the axis, below it, or sitting on it. To get from one side to the
        other it has to pass through zero, so the only places the sign can change are the
        places where the curve is <b style={{color:pal.warmT}}>zero</b>, and finding those is
        the one thing you already know how to do.</>,
        <>Una curva sta sopra l'asse, sotto, oppure ci sta sopra appoggiata. Per passare da una parte
        all'altra deve passare per lo zero, quindi gli unici punti in cui il segno può cambiare sono
        quelli in cui la curva vale <b style={{color:pal.warmT}}>zero</b>, e trovarli è
        l'unica cosa che sai già fare.</>)}
      </div>

      {/* THIS CARD USED TO FACTOR THE FUNCTION AND TALK ABOUT BRACKETS.
          Simone: "ti avevo chiesto di cambiare proprio la spiegazione e non
          di fattorizzare ogni polinomio altrimenti non impara a fare
          altrimenti, invece devi stimolare il ragionamento e fargli cercare
          gli zeri." He is right twice over. Factoring is one way of finding
          where a function is zero and not the only one, and a reader who is
          taught the bracket ritual learns the ritual rather than the idea.
          Nothing about the method matters here. What matters is that the
          sign can only change where the curve is zero, so the question to
          ask the function is "where are you zero", and the answer is two
          numbers. The two numbers are what the chart below is built on. */}
      <div className="kaus-cardx" style={{borderRadius:20,padding:"1.3rem 1.2rem 1.15rem",marginBottom:"1.1rem",
        textAlign:"center",border:`2.5px solid ${pal.warm}`,
        background:dark?`${pal.warm}16`:`${pal.warm}0c`,
        boxShadow:dark?`0 8px 30px ${pal.warm}22`:`0 8px 26px ${pal.warm}1a`}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(2.1rem, 8.5vw, 2.9rem)",
          fontWeight:800,letterSpacing:"-0.02em",color:pal.ink,lineHeight:1.1}}>
          f(x) = x² − 4
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.42rem, 5.6vw, 1.9rem)",
          fontWeight:700,color:pal.warmT,lineHeight:1.25,marginTop:"0.55rem"}}>
          {tr("x² − 4 = 0  →  x = −2  and  x = 2", "x² − 4 = 0  →  x = −2  e  x = 2")}
        </div>
        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.65,marginTop:"0.8rem",
          maxWidth:540,marginLeft:"auto",marginRight:"auto",textAlign:"left"}}>
          {tr(<>That is an <b>equation</b>, and you already know how to answer one. However you got
          those two numbers does not matter here. What matters is that they are the only
          places this curve can change sides.</>,
          <>Quella è un'<b>equazione</b>, e sai già come rispondere a una di queste. Come hai trovato
          quei due numeri qui non conta. Conta che sono gli unici
          punti in cui questa curva può cambiare lato.</>)}
        </div>
      </div>

      <SignProbe dark={dark} onDone={()=>setSwept(true)}/>

      {swept && (
        <motion.div initial={{opacity:0,y:10}} animate={{opacity:1,y:0}} transition={{duration:0.4}}>
          {/* THE THREE CARDS HERE WERE THE FACTOR TABLE AGAIN: a column per
              stretch, a row for x + 2, a row for x \u2212 2 and a verdict
              underneath. Simone quoted it back at me twice: "qua manco hai
              cambiato niente". It is the same ritual the card above the
              chart has just stopped teaching, and it arrives one screen
              after a reader has settled all three stretches by looking at a
              curve. So the summary speaks the picture's language: which side
              of the axis the curve is on over each stretch, and what that
              means for f(x). No factors, no counting of minus signs. */}
          <Upshot dark={dark} accent={pal.sage}>
            {tr(<>You never tested a value. The curve meets the axis at{" "}
            <b>−2</b> and at <b>2</b> and nowhere else, so between two meetings it has
            no way to change sides:{" "}
            <Hi dark={dark} accent={pal.sage}>three stretches was all there was to call</Hi>.
            Above the axis is what f(x) &gt; 0 means, below it is what f(x) &lt; 0 means.
            Reading the picture was reading the answer.</>,
            <>Non hai mai provato un valore. La curva incontra l'asse in{" "}
            <b>−2</b> e in <b>2</b> e da nessun'altra parte, quindi tra due incontri non ha
            modo di cambiare lato:{" "}
            <Hi dark={dark} accent={pal.sage}>c'erano solo tre tratti da decidere</Hi>.
            Sopra l'asse è ciò che vuol dire f(x) &gt; 0, sotto è ciò che vuol dire f(x) &lt; 0.
            Leggere il disegno era leggere la risposta.</>)}
          </Upshot>

          <div style={{marginBottom:"1rem"}}>
            <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(200px, 100%), 1fr))",gap:"0.6rem"}}>
              {[
                { where:"x < \u22122",     side:tr("\u2191 above the axis", "\u2191 sopra l'asse"), res:"f(x) > 0", col:pal.sage, colT:pal.sageT },
                { where:"\u22122 < x < 2", side:tr("\u2193 below the axis", "\u2193 sotto l'asse"), res:"f(x) < 0", col:neg, colT:neg },
                { where:"x > 2",            side:tr("\u2191 above the axis", "\u2191 sopra l'asse"), res:"f(x) > 0", col:pal.sage, colT:pal.sageT },
              ].map(({where,side,res,col,colT})=>(
                <div key={where} style={{borderRadius:12,padding:"0.85rem 0.9rem",
                  border:`2px solid ${col}`,background:dark?`${col}16`:`${col}0b`}}>
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:800,
                    color:pal.ink,textAlign:"center",marginBottom:"0.5rem"}}>{where}</div>
                  <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.24rem",fontWeight:700,
                    color:pal.ink,textAlign:"center",lineHeight:1.3}}>{side}</div>
                  <div style={{borderTop:`1px dashed ${col}`,marginTop:"0.5rem",
                    paddingTop:"0.5rem",textAlign:"center",fontFamily:"'DM Mono',monospace",
                    fontSize:"1.3rem",fontWeight:800,color:TXT(colT, dark)}}>
                    {res}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(250px, 100%), 1fr))",
            gap:"0.75rem",marginBottom:"1.1rem"}}>
            {[
              { col:pal.sage, colT:pal.sageT, q:<>x² − 4 &gt; 0</>, ans:tr(<>x &lt; −2 &nbsp;or&nbsp; x &gt; 2</>, <>x &lt; −2 &nbsp;oppure&nbsp; x &gt; 2</>) },
              { col:neg,      colT:neg,       q:<>x² − 4 &lt; 0</>, ans:<>−2 &lt; x &lt; 2</> },
            ].map(({col,colT,q,ans},i)=>(
              <div key={i} style={{borderRadius:16,padding:"1rem 1.05rem",
                border:`2.5px solid ${col}`,background:dark?`${col}16`:`${col}0b`}}>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",fontWeight:800,
                  color:pal.ink,lineHeight:1.2}}>{q}</div>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.5rem",fontWeight:800,
                  color:TXT(colT, dark),lineHeight:1.3,marginTop:"0.5rem"}}>{ans}</div>
              </div>
            ))}
          </div>

          <div style={{marginBottom:"1.1rem"}}>
            <Takeaway dark={dark} col={pal.sage}>
              {tr(<>Find where the function is zero, and those points cut the line into stretches.
              The sign cannot change inside a stretch, so one look at the curve settles the
              whole stretch at once.</>,
              <>Trova dove la funzione vale zero, e quei punti tagliano la retta in tratti.
              Dentro un tratto il segno non può cambiare, quindi uno sguardo alla curva decide
              tutto il tratto in un colpo.</>)}
            </Takeaway>
          </div>

          <Next dark={dark} onClick={next} label={tr("Where is it positive? →", "Dove è positiva? →")}/>
        </motion.div>
      )}
    </>
  )
}

// ── S2: The Sign Method ──────────────────────────────────────────────────────
// Exactly ONE example and ONE interactive. Two near-identical
// "click-a-region-to-test-it" playgrounds plus a numbered walkthrough bury
// the idea, and a step that asks the student to click the exact integer tick
// mark on a number line to "find" a root is precision-clicking, the same
// banned pattern as typing an exact numeric answer. The roots are simply
// GIVEN here, already factored and already marked, rather than something to
// hunt for pixel-perfectly. The interactive runs as two big checkpoints on
// the very same three cards: tap once to reveal a region's sign, tap again
// (once every region is revealed) to select which regions solve the
// inequality, then one big "Check" tap. No steps, no table, no numbered
// list.
function IneqSlideContent2({dark, next}) {
  const pal = P(dark)
  const neg = pal.neg
  const f = x => x * x - x - 6

  // BUILT, NOT ASKED.
  //
  // Two earlier versions of this slide put the interaction first. One had
  // the reader pick a number per region and watch where it landed against
  // the curve, which is substitution rather than reasoning and which the
  // already-drawn curve had answered before they touched it. The next had
  // them fill a three-column table of a product, which asked them to
  // operate on a composite object before they had once seen a single
  // bracket on its own, and then posed a question whose answer was sitting
  // in the bottom row of the table.
  //
  // So the reasoning is laid out first, one line at a time, and the reader
  // presses on only when each line has been explained. A bracket is shown
  // alone. Then the second, under it, on the same axis. Only then are the
  // two multiplied, stretch by stretch, with the multiplication printed out
  // rather than summarised as a count. The question comes last, once there
  // is something to answer it with, and it asks the two things the chart
  // does NOT show: that the answer is two separate stretches, and that a
  // strict inequality leaves the roots themselves out.
  // Where the reader expects the product to be positive, called before the
  // chart is drawn; see the note above the chart.
  const [guess, setGuess] = useState(null)
  const [solved, setSolved] = useState(false)


  return (
    <>
    <SlideIntro dark={dark} beats={[
      { mood:"exploring", eyebrow:"Coach Pi",
        text:tr("Find the two places this one is zero and the question is already answered, with nothing substituted anywhere.", "Trova i due punti in cui questa vale zero e la domanda ha già la risposta, senza sostituire niente da nessuna parte.") },
    ]}/>
      <SectionTitle dark={dark} accent={pal.sage} eyebrow={tr("The sign chart", "La tabella dei segni")}>
        {tr(<>Where is it positive?<br/>
        <span style={{color:pal.sageT}}>Start from where it is zero.</span></>, <>Dove è positiva?<br/>
        <span style={{color:pal.sageT}}>Parti da dove vale zero.</span></>)}
      </SectionTitle>

      <div className="kaus-cardx" style={{borderRadius:20,padding:"1.3rem 1.2rem 1.1rem",marginBottom:"1rem",
        textAlign:"center",border:`2.5px solid ${pal.sage}`,
        background:dark?`${pal.sage}14`:`${pal.sage}0a`}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(2rem, 8vw, 2.6rem)",fontWeight:800,
          letterSpacing:"-0.02em",color:pal.ink,lineHeight:1.15}}>
          x² − x − 6 &gt; 0
        </div>
        {/* THE FACTORED FORM USED TO BE PRINTED HERE, UNDER THE QUESTION,
            and everything below it talked about brackets. Simone: do not
            factor every polynomial, or the reader learns one ritual and
            nothing else; make them look for the zeros. So what is printed
            under the inequality is the equation that finds them, which is a
            question the reader can already answer by whatever means they
            like. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.34rem, 5.2vw, 1.78rem)",
          fontWeight:700,color:pal.sageT,lineHeight:1.25,marginTop:"0.5rem"}}>
          {tr("x² − x − 6 = 0  →  x = −2  and  x = 3", "x² − x − 6 = 0  →  x = −2  e  x = 3")}
        </div>
        {/* THIS SLIDE NO LONGER OPENS BY SUMMARISING THE LAST ONE.
            It carried a "thread" line, a house convention of one quiet italic
            sentence recalling where the reader had just come from. Simone:
            "non voglio che ci sia il riassunto nelle slide di cio che e
            successo prima". A reader who has just finished the previous slide
            does not need it read back; what they need is to be walked into
            the next scene. So the line stays, and its job changes. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
          fontWeight:400,color:pal.ink,lineHeight:1.75,
          marginTop:"0.7rem",marginBottom:"0.85rem",textAlign:"left"}}>
          {tr(<>Asking where something is zero is asking an <b>equation</b>, and that is the one
          question you were taught to answer first. Those two answers are the only places
          this expression can change sign, so they cut the line into stretches and every
          stretch has a single answer for all of it.</>,
          <>Chiedere dove qualcosa vale zero è porre un'<b>equazione</b>, ed è la prima
          domanda a cui ti hanno insegnato a rispondere. Quelle due risposte sono gli unici punti
          in cui questa espressione può cambiare segno, quindi tagliano la retta in tratti e ogni
          tratto ha una sola risposta per tutta la sua lunghezza.</>)}
        </div>
        <div style={{fontSize:"1.2rem",color:pal.ink2,lineHeight:1.6,marginTop:"0.5rem",
          textAlign:"left"}}>
          {tr("Nothing will be substituted into it. No value gets tested anywhere on this slide.", "Non ci sostituiremo niente. In questa slide non si prova nessun valore.")}
        </div>
      </div>

      {/* A PANEL ON WHAT YOU MAY DO TO AN INEQUALITY USED TO SIT HERE, and
          nothing on this slide does any of it. The slide is about reading
          the sign of a product that is already factored; it adds nothing,
          substitutes nothing and divides by nothing. Simone: "è così detto
          male, e espresso in concetti detto malissimo rispetto alla
          semplicità dei concetti che vuoi dire". The rule itself is real
          and the chapter still needs it, so it has gone to the one slide
          where a reader is actually tempted to break it: the rational one,
          under "never multiply both sides by the denominator", where not
          knowing the sign of what you are multiplying by is the whole
          problem. The one line worth keeping here, where the brackets came
          from, is in the card above. */}

      {/* A GUESS BEFORE THE CHART. This slide drew the finished sign chart,
          explained it, drew the curve as a second opinion and then asked one
          multiple choice at the foot: three hundred and thirty words of
          reading before the reader did anything. Where a product of two
          brackets is positive is a guess anybody can make from the two roots
          alone, and making it is what turns the chart from a diagram into a
          verdict on their own answer. */}
      {guess===null ? (
        /* THE ASK WAS THE TAIL OF A SENTENCE ON A BROWN WASH. The card was
           tinted warm, the options were warm-outlined on near-white, the
           eyebrow was 0.93rem uppercase, and the question itself arrived
           after a clause of recap in the same size and weight. Simone: "non
           mi piace ne il colore con cui presenti la domanda ne il modo, mi
           sembra noioso e anche brutto perche non e chiaro".
           The card is the ordinary surface now, with one warm rule down the
           left. The recap is a quiet line, the ask stands alone at hero
           size, and each option is a tile with a lettered chip, so there are
           three things to press rather than three sentences. */
        <div className="kaus-cardx" style={{borderRadius:16,padding:"1.1rem 1.15rem",marginBottom:"1rem",
          borderWidth:"1.5px 1.5px 1.5px 5px",borderStyle:"solid",
          borderColor:`${pal.bdr} ${pal.bdr} ${pal.bdr} ${pal.warm}`,
          background:dark?"rgba(255,255,255,0.03)":"#fff"}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
            letterSpacing:"0.12em",textTransform:"uppercase",color:TXT(pal.warm, dark),
            marginBottom:"0.5rem"}}>{tr("before the chart, a guess", "prima della tabella, un'ipotesi")}</div>
          <div style={{fontSize:"1.2rem",color:pal.ink2,lineHeight:1.6,marginBottom:"0.35rem"}}>
            {tr("It is zero at −2 and at 3, and nowhere else.", "Vale zero in −2 e in 3, e da nessun'altra parte.")}
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.6rem,6.4vw,1.95rem)",
            fontWeight:800,letterSpacing:"-0.015em",
            color:pal.ink,lineHeight:1.3,marginBottom:"0.8rem"}}>
            {tr(<>So where is it <span style={{color:TXT(pal.warm, dark)}}>positive</span>?</>,
            <>Allora dove è <span style={{color:TXT(pal.warm, dark)}}>positiva</span>?</>)}
          </div>
          <div style={{display:"flex",flexDirection:"column",gap:"0.5rem"}}>
            {[
              {k:"between",t:tr("Between −2 and 3", "Tra −2 e 3")},
              {k:"outside",t:tr("Outside them both: below −2, and above 3", "Fuori da entrambi: sotto −2, e sopra 3")},
              {k:"all",t:tr("Everywhere except at −2 and 3", "Ovunque tranne in −2 e 3")},
            ].map(({k,t},i)=>(
              <motion.button key={k} whileHover={{y:-2,boxShadow:`0 7px 18px ${pal.warm}33`}}
                whileTap={{scale:0.98}}
                onClick={()=>{setGuess(k);playSound(k==="outside"?"discover":"wrong")}}
                style={{width:"100%",textAlign:"left",padding:"0.8rem 0.9rem",borderRadius:12,
                  boxSizing:"border-box",cursor:"pointer",border:`2px solid ${pal.bdr}`,
                  background:dark?"rgba(255,255,255,0.05)":"#fffdf8",
                  display:"flex",alignItems:"center",gap:"0.75rem",
                  fontFamily:"'Fraunces',serif",fontSize:"1.28rem",fontWeight:700,
                  color:pal.ink,lineHeight:1.45}}>
                <span aria-hidden="true" style={{flex:"0 0 auto",width:28,height:28,borderRadius:8,
                  background:dark?`${pal.warm}26`:`${pal.warm}16`,color:TXT(pal.warm, dark),
                  fontFamily:"'DM Mono',monospace",fontSize:"1rem",fontWeight:800,
                  display:"inline-flex",alignItems:"center",justifyContent:"center"}}>
                  {"ABC"[i]}
                </span>
                <span style={{minWidth:0}}>{t}</span>
              </motion.button>
            ))}
          </div>
          <div style={{fontSize:"1.14rem",color:pal.ink2,lineHeight:1.6,marginTop:"0.7rem"}}>
            {tr("Nothing has been tested yet. A guess is the right thing to have here.", "Non si è ancora provato niente. Qui un'ipotesi è proprio la cosa giusta da avere.")}
          </div>
        </div>
      ) : (
        <motion.div initial={{opacity:0,y:4}} animate={{opacity:1,y:0}}
          style={{borderRadius:16,padding:"0.85rem 1.05rem",marginBottom:"1rem",
            borderLeft:`5px solid ${guess==="outside"?pal.sage:pal.warm}`,
            background:dark?(guess==="outside"?`${pal.sage}14`:`${pal.warm}14`)
              :(guess==="outside"?`${pal.sage}0b`:`${pal.warm}0b`),
            fontSize:"1.3rem",color:pal.ink,lineHeight:1.7}}>
          {guess==="outside"
            ? tr(<>That is the one. The picture below is where it gets checked, stretch by
                stretch, with no number substituted anywhere.</>, <>È quella. Il disegno qui sotto è dove si controlla, tratto per
                tratto, senza sostituire nessun numero.</>)
            : guess==="between"
            ? tr(<>That is the other common answer. Watch the middle stretch below: between the
                two zeros the curve dips under the axis, and under the axis is exactly what
                being negative means.</>, <>È l'altra risposta più comune. Guarda il tratto centrale qui sotto: tra i
                due zeri la curva scende sotto l'asse, e sotto l'asse è esattamente ciò che
                vuol dire essere negativa.</>)
            : tr(<>Not everywhere. One of the three stretches below comes out negative, and the
                picture says which without testing a single value.</>, <>Non ovunque. Uno dei tre tratti qui sotto viene negativo, e il
                disegno dice quale senza provare un solo valore.</>)}
        </motion.div>
      )}

      {guess!==null&&<SignBuild dark={dark} pal={pal} neg={neg} step={3}/>}

      {/* The chart read as one chain rather than three numbered beats. Each
          clause is the reason the next one is true, which is what makes it a
          method and not a list of things that happen to be the case. It goes
          in an Upshot, the same block the chart on the slide before closes
          with, so the reader meets the payoff of a figure in one shape
          throughout the chapter. */}
      {guess!==null&&<>
      <Upshot dark={dark} accent={pal.sage} label={tr("what the picture is saying", "cosa dice il disegno")}>
        {tr(<>The expression is zero at <b>−2</b> and at <b>3</b>, and to get from one side of zero
        to the other it has to pass through zero. So those two points are the only places the
        sign can change, they cut the line into{" "}
        <Hi dark={dark} accent={pal.sage}>three stretches</Hi>, and inside a stretch the answer
        cannot change halfway. One look settles a whole stretch, and three looks settle the
        line.</>,
        <>L'espressione vale zero in <b>−2</b> e in <b>3</b>, e per passare da una parte dello zero
        all'altra deve passare per lo zero. Quindi quei due punti sono gli unici in cui il
        segno può cambiare, tagliano la retta in{" "}
        <Hi dark={dark} accent={pal.sage}>tre tratti</Hi>, e dentro un tratto la risposta
        non può cambiare a metà. Uno sguardo decide un tratto intero, e tre sguardi decidono la
        retta.</>)}
      </Upshot>

      {/* The rule, stated once the reader has watched it happen rather than
          as an instruction they were asked to trust beforehand. */}
      <motion.div initial={{opacity:0, y:8}} animate={{opacity:1, y:0}}
        className="kaus-cardx" style={{display:"flex",gap:"0.85rem",alignItems:"flex-start",
          padding:"1rem 1.15rem",borderRadius:16,marginBottom:"1.1rem",
          borderLeft:`5px solid ${pal.warm}`,background:dark?`${pal.warm}16`:`${pal.warm}0b`}}>
          <span style={{fontSize:"1.7rem",flexShrink:0,lineHeight:1.15}}>🔑</span>
          <div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.42rem,4.6vw,1.62rem)",
              fontWeight:800,color:pal.ink,lineHeight:1.3,marginBottom:"0.5rem"}}>
              {tr("The whole method, in three moves.", "Tutto il metodo, in tre mosse.")}
            </div>
            {/* THIS USED TO BE THE BRACKET RITUAL: factor it, give each
                bracket its row, give the leading number its own row, multiply
                down each stretch. Simone: "non e ne chiaro ne istruttivo, e
                non capisco manco cosa vorresti insegnare". He is right that
                it taught a bookkeeping layout rather than a method, and that
                a reader who has just read a curve has no idea what rows have
                to do with it. The three moves below are what the reader
                actually did on this slide, in the order they did it, and
                none of them mentions a bracket. */}
            {/* THREE MOVES AND ONE SENTENCE. What stood here was the three
                moves with an explanatory tail apiece and then a hundred and
                sixty words placing the school flip rule: two paragraphs,
                under a key emoji, about a method the reader had just carried
                out. Simone: "e un blocco enorme di testo, tutto cio che ti
                ho sempre chiesto di non fare mai... non voglio vedere piu di
                circa 10 righe per tutto questo concetto, e lo riesci a fare
                anche meglio se ti concentri in cio che e realmente
                importante far capire all'utente".
                What is really important is three imperatives and one reason
                each, and then the single sentence that places the rule from
                school and explains why this page never needed it. The rest
                was true and was not the point. */}
            <ol style={{margin:0,paddingLeft:"1.25rem",fontSize:"1.24rem",color:pal.ink,
              lineHeight:1.65,display:"flex",flexDirection:"column",gap:"0.45rem"}}>
              <li>{tr(<><b style={{color:pal.warmT}}>Ask where it is zero.</b> That is an equation,
                and you can already answer one.</>, <><b style={{color:pal.warmT}}>Chiediti dove vale zero.</b> È un'equazione,
                e sai già rispondere.</>)}</li>
              <li>{tr(<><b style={{color:pal.warmT}}>Mark those points on the line.</b> They are the
                only places the sign can change.</>, <><b style={{color:pal.warmT}}>Segna quei punti sulla retta.</b> Sono gli
                unici in cui il segno può cambiare.</>)}</li>
              <li>{tr(<><b style={{color:pal.warmT}}>Settle one stretch at a time.</b> Inside a
                stretch, nothing changes.</>, <><b style={{color:pal.warmT}}>Decidi un tratto alla volta.</b> Dentro un
                tratto non cambia niente.</>)}</li>
            </ol>
            <div style={{marginTop:"0.8rem",paddingTop:"0.7rem",
              borderTop:`1.5px dashed ${pal.warm}55`,
              fontSize:"1.22rem",color:pal.ink,lineHeight:1.72}}>
              {tr(<>And the rule from school, placed: multiplying by a negative flips the sign,
              because it reflects the line through zero and reverses the order of every pair.
              Nothing above needed it. <b style={{color:pal.warmT}}>You only get to use that
              rule while you know the sign of what you are multiplying by, and the moment
              there is an x in it, you do not.</b></>,
              <>E la regola di scuola, messa al suo posto: moltiplicare per un negativo inverte il verso,
              perché riflette la retta attorno allo zero e rovescia l'ordine di ogni coppia.
              Niente qui sopra ne aveva bisogno. <b style={{color:pal.warmT}}>Puoi usare quella
              regola solo finché conosci il segno di ciò per cui moltiplichi, e nel momento in cui
              dentro c'è una x, non lo conosci.</b></>)}
            </div>
        </div>
      </motion.div>

      {/* The curve last of all, and only as a witness. Drawn earlier it
          answers the question before the reasoning has, which is what the
          first version of this slide did. */}
      {/* THE QUESTION IS ABOUT THIS PICTURE, so it has to look like it.
          The curve sat in a closed card with a 1.2rem gap under it and the
          question began a fresh card below, which is two separate things
          on the page. Simone: "fallo capire che questa domanda si
          riferisce a questo grafico". The gap is gone, the card is open at
          the bottom, and a line across the seam hands the picture to the
          question. */}
      <motion.div initial={{opacity:0, y:10}} animate={{opacity:1, y:0}}
        style={{borderRadius:"18px 18px 0 0",padding:"0.9rem 1rem 1rem",
          borderWidth:"2px 2px 0", borderStyle:"solid", borderColor:pal.bdr,
          background:pal.card}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
            letterSpacing:"0.12em",textTransform:"uppercase",color:pal.ink2,marginBottom:"0.55rem"}}>
            {tr("the curve, for a second opinion", "la curva, per un secondo parere")}
          </div>
          <CurveWitness dark={dark} pal={pal} neg={neg} f={f}/>
          <div style={{marginTop:"0.6rem",fontSize:"1.3rem",color:pal.ink,lineHeight:1.6}}>
            {tr(<>Above the axis on exactly the two stretches the line above calls{" "}
            <b style={{color:pal.sageT}}>above</b>, and under it on exactly the one it calls{" "}
            <b style={{color:TXT(neg, dark)}}>below</b>. The line was never a guess at the
            picture, it <i>is</i> the picture, with the height left out.</>,
            <>Sopra l'asse esattamente sui due tratti che la riga qui sopra chiama{" "}
            <b style={{color:pal.sageT}}>sopra</b>, e sotto esattamente su quello che chiama{" "}
            <b style={{color:TXT(neg, dark)}}>sotto</b>. La riga non è mai stata un'ipotesi sul
            disegno, <i>è</i> il disegno, senza l'altezza.</>)}
        </div>
      </motion.div>
      {/* A STRIP SAYING "BOTH READINGS AGREE, ALL THAT IS LEFT IS TO WRITE
          THE ANSWER DOWN" closed this card. Simone had it removed: it
          narrates the page rather than saying anything, and the question
          directly underneath is already the writing-down. The card still
          closes, because the question below belongs to the picture above
          it. */}
      <div style={{height:"0.9rem",
        borderWidth:"0 2px 2px", borderStyle:"solid", borderColor:pal.bdr,
        borderRadius:"0 0 18px 18px", background:pal.card, marginBottom:"0.3rem"}}/>

      {/* The question, now that there is something to answer it with. It
          asks the two things the chart does not say out loud. */}
      <MCQ
        topic={tr("Writing the answer down", "Scrivere la risposta")}
        flavour="prove"
        accent={pal.warm}
      // Pi's set-up line removed: Simone, on each of these, that the
      // bubble before a question says nothing the question needs.
        coachTip={tr("Every option here agrees with some reading of the picture, so looking again will not separate them. They disagree about two things the picture does not print: how many separate stretches the answer is in, and whether the two zeros themselves belong to it.", "Ogni opzione qui va d'accordo con qualche lettura del disegno, quindi riguardarlo non le separa. Non sono d'accordo su due cose che il disegno non stampa: in quanti tratti separati sta la risposta, e se i due zeri ne fanno parte.")}
        q={<>
          {/* THE QUESTION USED TO SHRINK ITSELF. The card that holds an ask
              already sets it at clamp(1.42rem, 3.2vw, 1.8rem), and a wrapper
              written at 1.3rem here overrode that and made the one line a
              reader has to act on smaller than the prose above it. Simone,
              on this very question: ingrandiscila. It inherits now. */}
          <div style={{fontWeight:700,color:pal.ink,lineHeight:1.35}}>
            {tr(<>The curve is <b style={{color:pal.sageT}}>above</b>, then{" "}
            <b style={{color:TXT(neg, dark)}}>below</b>, then{" "}
            <b style={{color:pal.sageT}}>above</b>. So which x satisfy{" "}
            <b style={{color:pal.warmT}}>x² − x − 6 &gt; 0</b>?</>,
            <>La curva sta <b style={{color:pal.sageT}}>sopra</b>, poi{" "}
            <b style={{color:TXT(neg, dark)}}>sotto</b>, poi{" "}
            <b style={{color:pal.sageT}}>sopra</b>. Quindi quali x soddisfano{" "}
            <b style={{color:pal.warmT}}>x² − x − 6 &gt; 0</b>?</>)}
          </div>
        </>}
        options={[
          tr("x < −2 or x > 3", "x < −2 oppure x > 3"),
          tr("x ≤ −2 or x ≥ 3", "x ≤ −2 oppure x ≥ 3"),
          "−2 < x < 3",
          "x > 3",
        ]}
        wrongNotes={[
          null,
          tr("The stretches are right and the ends are not. At x = −2 and at x = 3 the expression is exactly 0, and the symbol asked for strictly above zero.", "I tratti sono giusti, gli estremi no. In x = −2 e in x = 3 l'espressione vale esattamente 0, e il simbolo chiedeva strettamente sopra zero."),
          tr("That is the middle stretch, the one where the curve is below the axis. It is the answer to x² − x − 6 < 0.", "Quello è il tratto centrale, quello in cui la curva sta sotto l'asse. È la risposta a x² − x − 6 < 0."),
          tr("That is only the right-hand stretch. The curve is above the axis on the left of −2 as well, and that half of the answer is just as real.", "Quello è solo il tratto di destra. La curva sta sopra l'asse anche a sinistra di −2, e quella metà della risposta è altrettanto reale."),
        ]}
        correct={0}
        explanation={<>
          <ExFacts dark={dark} accent={pal.sage} items={[
            // Every other lead in the three chapters is either a capitalised
            // phrase or a piece of mathematics set as written. These three
            // were lower-case prose, so each bullet opened looking like a
            // sentence that had lost its first half.
            { term:tr('Two stretches', 'Due tratti'), read:tr('came out positive, not one. An answer is allowed to be in two separate pieces, and here it has to be.', 'sono venuti positivi, non uno. Una risposta può stare in due pezzi separati, e qui deve.'), color:pal.sageT },
            { term:tr('The two zeros', 'I due zeri'), read:tr('are where the expression is exactly zero, and zero is not greater than zero, so −2 and 3 stay out.', 'sono dove l\'espressione vale esattamente zero, e zero non è maggiore di zero, quindi −2 e 3 restano fuori.') },
            { term:tr('The middle', 'Il centro'), read:tr('is the one stretch where the curve dips under the axis, which is what makes it negative there.', 'è l\'unico tratto in cui la curva scende sotto l\'asse, ed è questo che la rende negativa lì.') },
          ]}/>
        </>}
        takeaway={tr(<>A solution set can be two separate stretches, and a strict inequality leaves the roots themselves out of it.</>, <>Un insieme di soluzioni può essere fatto di due tratti separati, e una disequazione stretta lascia fuori le radici stesse.</>)}
        hint={tr("Count how many separate stretches the curve spends above the axis. Then stand on −2 and on 3 in turn and ask what the expression is worth exactly there, and whether that is greater than zero.", "Conta su quanti tratti separati la curva sta sopra l'asse. Poi mettiti a turno su −2 e su 3 e chiediti quanto vale lì esattamente l'espressione, e se è maggiore di zero.")}
        dark={dark}
        wrongNote={tr("Positive means above the axis, so read off the stretches where the curve is above it. There are two of them, and they do not touch.", "Positiva vuol dire sopra l'asse, quindi leggi i tratti in cui la curva sta sopra. Sono due, e non si toccano.")}
        onAnswer={(right) => { if (right) setSolved(true) }}
  />

      {/* "WHY THIS ALWAYS WORKS" STOOD HERE, and under it the sign study of
          (x + 2)(x − 1)(x − 3) written out in full: a row per bracket, four
          columns, a product row, the roots underneath and two paragraphs
          about counting flips. Simone asked for it twice and I left it both
          times: "ti avevo chiesto di togliere tutta QUESTA roba ma non hai
          tolto niente". It is gone. It generalised a method this slide does
          not teach, in a notation this chapter no longer uses, to a reader
          who had just answered the question by looking at a curve. Three
          roots and four stretches is the same idea with a bigger number in
          it, and the line below says that in one sentence, which is all it
          was ever worth. */}
      {/* AND THE GENERALISING LINE IS GONE TOO. "Two zeros made three
          stretches here. Three zeros would make four, and ten would make
          eleven" was the third restatement of the same method on one slide,
          and it reached past the chapter: ten zeros is not a quadratic
          inequality. Simone: "toglilo completamente, perche stiamo parlando
          di quadratic inequalities e detto in modo cosi breve non e chiaro
          il concetto, meglio non dirlo proprio". */}

      {solved && <Next dark={dark} onClick={next} label={tr("Which way does it open? →", "Da che parte si apre? →")}/>}
      </>}
    </>
  )
}

// ── THE TWO CURVES, WITH THEIR SIGNS PAINTED ON ─────────────────────────
//
// The same two roots, −1 and 2, drawn twice: once opening up and once
// opening down. Nothing is stated as a rule. The green stretches are where
// the curve is above the axis, the red one is where it is below, and the
// vertex is marked as the lowest or the highest point it reaches, which is
// the reason the two pictures come out opposite. A reader who looks at this
// never has to remember which of "outside" and "between" goes with which
// sign of a: they can see that a curve with a floor can only dip below the
// axis between its crossings, and a curve with a ceiling can only climb
// above it there.
function SignSides({ dark, pal }) {
  const W = 300, H = 170
  const X0 = -3.2, X1 = 4.2, Y0 = -4.2, Y1 = 4.2
  const px = x => 10 + ((x - X0) / (X1 - X0)) * (W - 20)
  const py = y => 10 + ((Y1 - y) / (Y1 - Y0)) * (H - 20)
  const POS = pal.sage, NEG = pal.warm

  const panel = (up) => {
    const f = x => (up ? 1 : -1) * (x + 1) * (x - 2)
    const pts = []
    for (let x = X0; x <= X1 + 0.001; x += 0.08) {
      const y = f(x)
      if (y > Y1 + 1 || y < Y0 - 1) { pts.push(null); continue }
      pts.push(`${px(x).toFixed(1)},${py(y).toFixed(1)}`)
    }
    const line = pts.filter(Boolean).join(" ")
    const vx = 0.5, vy = f(0.5)
    return (
      <div style={{ minWidth: 0 }}>
        <div style={{ borderRadius: 14, overflow: "hidden",
          border: `2px solid ${up ? POS : NEG}`,
          background: dark ? "#141210" : "#fffdf8" }}>
          <svg role="img" viewBox={`0 0 ${W} ${H}`} width="100%" style={{ display: "block" }}
            aria-label={up
              ? tr("A parabola opening upward through minus one and two. It is above the axis to the left of minus one and to the right of two, and below the axis in the dip between them, where its lowest point sits.", "Una parabola rivolta verso l'alto che passa per meno uno e due. Sta sopra l'asse a sinistra di meno uno e a destra di due, e sotto l'asse nell'avvallamento tra di essi, dove sta il suo punto più basso.")
              : tr("The same parabola turned over, opening downward through minus one and two. It is below the axis outside the two crossings and above the axis between them, where its highest point sits.", "La stessa parabola capovolta, rivolta verso il basso, che passa per meno uno e due. Sta sotto l'asse fuori dai due attraversamenti e sopra l'asse tra di essi, dove sta il suo punto più alto.")}>
            {/* the three stretches, painted */}
            {[[X0, -1], [2, X1]].map(([a, b], i) => (
              <rect key={i} x={px(a)} y={10} width={px(b) - px(a)} height={H - 20}
                fill={up ? POS : NEG} opacity={dark ? 0.13 : 0.09}/>
            ))}
            <rect x={px(-1)} y={10} width={px(2) - px(-1)} height={H - 20}
              fill={up ? NEG : POS} opacity={dark ? 0.15 : 0.1}/>

            {/* the axis, which is the thing signs are measured against */}
            <line x1={10} y1={py(0)} x2={W - 10} y2={py(0)}
              stroke={dark ? "#6b6358" : "#8a8070"} strokeWidth={1.8}/>
            <polyline points={line} fill="none" stroke={up ? POS : NEG}
              strokeWidth={3.2} strokeLinecap="round" strokeLinejoin="round"/>

            {/* the crossings */}
            {[-1, 2].map(r => (
              <g key={r}>
                <circle cx={px(r)} cy={py(0)} r={5} fill={dark ? "#141210" : "#fffdf8"}
                  stroke={pal.ink2} strokeWidth={2}/>
                <text x={px(r)} y={py(0) + 20} textAnchor="middle" fontFamily="DM Mono"
                  fontSize={12.5} fontWeight={800} fill={pal.ink2}>{r}</text>
              </g>
            ))}

            {/* the turning point, which is the whole reason */}
            <circle cx={px(vx)} cy={py(vy)} r={5.5} fill={up ? POS : NEG}/>
            <text x={px(vx)} y={py(vy) + (up ? 20 : -11)} textAnchor="middle" fontFamily="DM Mono"
              fontSize={12.5} fontWeight={800} fill={TXT(up ? pal.sageT : pal.warmT, dark)}>
              {up ? tr("lowest point", "punto più basso") : tr("highest point", "punto più alto")}
            </text>

            {/* the signs */}
            {[[-2.2, up], [0.5, !up], [3.2, up]].map(([x, plus], i) => (
              <text key={i} x={px(x)} y={up ? 30 : H - 22} textAnchor="middle"
                fontFamily="DM Mono" fontSize={19} fontWeight={800}
                fill={TXT(plus ? pal.sageT : pal.warmT, dark)}>{plus ? "+" : "−"}</text>
            ))}
          </svg>
        </div>
        <div style={{ marginTop: "0.5rem", fontFamily: "'Fraunces',serif", fontSize: "1.2rem",
          color: pal.ink, lineHeight: 1.6 }}>
          {up
            ? tr(<>Opens up, so its lowest point is in the dip. The only place it can be
                <b style={{ color: TXT(pal.warmT, dark) }}> below</b> the axis is between the two
                crossings.</>, <>Si apre in su, quindi il suo punto più basso è nell'avvallamento. L'unico posto in cui può stare
                <b style={{ color: TXT(pal.warmT, dark) }}> sotto</b> l'asse è tra i due
                attraversamenti.</>)
            : tr(<>Turned over, the same point is the highest it reaches. Now the only place it can be
                <b style={{ color: TXT(pal.sageT, dark) }}> above</b> the axis is between them.</>, <>Capovolta, lo stesso punto è il più alto che raggiunge. Adesso l'unico posto in cui può stare
                <b style={{ color: TXT(pal.sageT, dark) }}> sopra</b> l'asse è tra di essi.</>)}
        </div>
      </div>
    )
  }

  return (
    <>
      <div style={{ display: "grid", gap: "0.9rem",
        gridTemplateColumns: "repeat(auto-fit,minmax(min(260px,100%),1fr))" }}>
        {panel(true)}
        {panel(false)}
      </div>
      <div style={{ marginTop: "0.9rem", fontFamily: "'Fraunces',serif", fontSize: "1.3rem",
        color: pal.ink, lineHeight: 1.7 }}>
        {tr(<>Same two crossings in both pictures. The sign of <b style={{ color: pal.sandT }}>a</b> only
        decides which way up the curve is, and which way up it is decides which stretch is the one
        it can reach.</>,
        <>Gli stessi due attraversamenti in entrambi i disegni. Il segno di <b style={{ color: pal.sandT }}>a</b> decide
        solo da che parte è rivolta la curva, e da che parte è rivolta decide quale tratto è quello
        che può raggiungere.</>)}
      </div>
    </>
  )
}


// ── THE LINE, CUT AT THE TWO ZEROS ──────────────────────────────────────
//
// This was a sign chart in the full bookkeeping sense: a ruler numbered from
// −5 to 6, a row for x + 2, a row for x − 3, and a product row underneath
// printing (−)(−), (+)(−), (+)(+) over each stretch. Simone, twice: the
// numbers across the top are the worst part of it, the bracket rows are the
// sign study arriving before anything has justified it, and none of it made
// the thing clearer.
//
// What the slide actually needs is small. Two zeros, found by answering an
// equation, cut the line into three stretches. That is the whole picture.
// The ruler keeps only the two numbers that matter, the rows are gone, and
// each stretch carries the one verdict the reader is being taught to make.
// The curve underneath, drawn on the same x-scale, is what justifies it.
function SignBuild({ dark, pal, neg, step }) {
  const W = 680, H = 196
  const PL = 40, PR = W - 40
  const XMIN = -5.5, XMAX = 6.5
  const px = x => PL + (x - XMIN) / (XMAX - XMIN) * (PR - PL)
  const ROOTS = [-2, 3]
  const axis = dark ? "#5f574c" : "#b5aca1"
  const LINE_Y = 64, BAND_Y = 96, BAND_H = 70

  const PIECES = [
    { lo:XMIN, hi:-2,   s: 1, name:"x < −2" },
    { lo:-2,   hi:3,    s:-1, name:"−2 < x < 3" },
    { lo:3,    hi:XMAX, s: 1, name:"x > 3" },
  ]
  const colOf = s => (s > 0 ? pal.sage : neg)

  return (
    <svg role="img" viewBox={`0 0 ${W} ${H}`}
      style={{width:"100%",height:"auto",display:"block",marginBottom:"0.9rem"}}
      aria-label={tr(`A line with the two zeros, minus 2 and 3, marked on it, cutting it into three stretches.${
        step>=3?" The curve is above the axis on the left stretch, below it in the middle, and above it again on the right.":""}`, `Una retta con i due zeri, meno 2 e 3, segnati sopra, che la tagliano in tre tratti.${
        step>=3?" La curva sta sopra l'asse nel tratto di sinistra, sotto in mezzo, e di nuovo sopra a destra.":""}`)}>

      {/* the line, and the only two numbers on it that were earned */}
      <line x1={PL} y1={LINE_Y} x2={PR} y2={LINE_Y} stroke={axis} strokeWidth={3}/>
      {ROOTS.map(r => (
        <g key={r}>
          <circle cx={px(r)} cy={LINE_Y} r={11} fill={pal.sand}
            stroke={dark?"#0e0c08":"#fff"} strokeWidth={3}/>
          <text x={px(r)} y={LINE_Y-22} textAnchor="middle" fontFamily="'DM Mono',monospace"
            fontSize={36} fontWeight="bold" fill={TXT(pal.sand, dark)}>
            {String(r).replace("-", "−")}
          </text>
          <line x1={px(r)} y1={LINE_Y+12} x2={px(r)} y2={H-8}
            stroke={pal.sand} strokeWidth={2} strokeDasharray="6,6" opacity={0.65}/>
        </g>
      ))}

      {step >= 3 && PIECES.map((p, j) => (
        <motion.g key={j} initial={{opacity:0}} animate={{opacity:1}}
          transition={{delay:0.15+j*0.16,duration:0.35}}>
          <rect x={px(p.lo)+4} y={BAND_Y} width={px(p.hi)-px(p.lo)-8} height={BAND_H} rx={10}
            fill={colOf(p.s)} opacity={dark?0.85:0.9}/>
          <text x={(px(p.lo)+px(p.hi))/2} y={BAND_Y+30} textAnchor="middle"
            fontFamily="'DM Mono',monospace" fontSize={27} fontWeight="bold"
            fill="#fff" opacity={0.92}>{p.name}</text>
          <text x={(px(p.lo)+px(p.hi))/2} y={BAND_Y+59} textAnchor="middle"
            fontFamily="'DM Mono',monospace" fontSize={30} fontWeight="bold" fill="#fff">
            {px(p.hi)-px(p.lo) < 190
              ? (p.s > 0 ? tr("↑ above", "↑ sopra") : tr("↓ below", "↓ sotto"))
              : (p.s > 0 ? tr("↑ above the axis", "↑ sopra l'asse") : tr("↓ below the axis", "↓ sotto l'asse"))}
          </text>
        </motion.g>
      ))}
    </svg>
  )
}

// The witness. Same x-scale as the chart above it, so a reader can run their
// eye straight down from a + to the piece of curve that sits above the axis.
function CurveWitness({ dark, pal, neg, f }) {
  const W = 680, H = 210
  const LAB = 124, PL = LAB, PR = W - 26
  const XMIN = -5.5, XMAX = 6.5, YMIN = -11, YMAX = 31
  const px = x => PL + (x - XMIN) / (XMAX - XMIN) * (PR - PL)
  const py = y => (H - 26) - (y - YMIN) / (YMAX - YMIN) * (H - 52)
  const y0 = py(0)
  const axis = dark ? "#5f574c" : "#b5aca1"
  const PIECES = [{lo:XMIN,hi:-2,s:1},{lo:-2,hi:3,s:-1},{lo:3,hi:XMAX,s:1}]
  const seg = (from, to) => {
    const pts = []
    for (let i = 0; i <= 70; i++) {
      const x = from + (to - from) * i / 70
      pts.push(`${px(x).toFixed(1)},${py(Math.max(YMIN, Math.min(YMAX, f(x)))).toFixed(1)}`)
    }
    return pts.join(" ")
  }
  return (
    <svg role="img" viewBox={`0 0 ${W} ${H}`} style={{width:"100%",height:"auto",display:"block"}}
      aria-label={tr("The curve on the same axis, above the line left of minus 2 and right of 3, below it in between.", "La curva sullo stesso asse, sopra la linea a sinistra di meno 2 e a destra di 3, sotto in mezzo.")}>
      {PIECES.map((p,i)=>(
        <rect key={i} x={px(p.lo)} y={10} width={px(p.hi)-px(p.lo)} height={H-26}
          fill={p.s>0?pal.sage:neg} opacity={dark?0.14:0.08}/>
      ))}
      <line x1={PL} y1={y0} x2={PR} y2={y0} stroke={axis} strokeWidth={2}/>
      {PIECES.map((p,i)=>(
        <polyline key={i} points={seg(p.lo,p.hi)} fill="none"
          stroke={p.s>0?pal.sage:neg} strokeWidth={4} strokeLinecap="round"/>
      ))}
      {[-2,3].map(r=>(
        <g key={r}>
          <circle cx={px(r)} cy={y0} r={6.5} fill={pal.sand} stroke={dark?"#0e0c08":"#fff"} strokeWidth={2.5}/>
          <text x={px(r)} y={y0+26} textAnchor="middle" fontFamily="'DM Mono',monospace"
            fontSize={34} fontWeight="bold" fill={TXT(pal.sandT, dark)}>{String(r).replace("-", "\u2212")}</text>
        </g>
      ))}
    </svg>
  )
}

// ── S3: Sign of a (parabola direction) ───────────────────────────────────────
// No two-button "click A / click B to swap a static image" mechanic here. In
// its place: a hero graph (640×300 viewBox, big smooth stroke, live
// sign-shaded bands) with every axis and root label pinned in its own chip
// well clear of the curve, so labels and lines never overlap, and a physical
// sliding segmented switch that the curve visibly morphs to follow, live,
// rather than swapping two flat images.
function IneqSlideContent3({dark, next}) {
  const pal = P(dark)
  // Opening a slide by handing over a finished picture and a stage direction
  // makes flipping the switch a chore with no stake in it. This one opens on
  // a call instead, same roots, one sign different, do they answer y > 0 in
  // the same place, and the playground is what the call buys. The flip is a
  // check rather than an instruction.
  const [opensUp, setOpensUp] = useState(true)
  const [seen, setSeen] = useState({up: true, down: false})
  const [mcqDone, setMcqDone] = useState(false)
  // Whether the reader has called the first question, which is the gate
  // on the flip switch below it.
  const [called, setCalled] = useState(false)

  const choose = (up) => {
    if (up === opensUp) return
    setOpensUp(up)
    setSeen(s => ({...s, [up ? 'up' : 'down']: true}))
    playSound('discover')
  }

  const bothSeen = seen.up && seen.down
  const accent = opensUp ? pal.sage : pal.warm

  // THE CURVE IS SAMPLED FROM THE FUNCTION, NOT FITTED BY HAND.
  //
  // It used to be four cubic Béziers whose control points both sat at the
  // height of their own endpoint. That flattens every segment where it
  // starts and where it ends, so the arms left the frame horizontally and
  // the whole thing came out as a bell with two tails. On a slide whose one
  // claim is which way a parabola opens, the drawing was not a parabola.
  //
  // So: pick the window first, then let the function decide the shape. The
  // frame shows x from −2.5 to 3.5, which puts the two roots at a quarter
  // and three quarters of the width and leaves the arms room to climb the
  // full height of the box. Both states are sampled at the same x values, so
  // the two path strings have identical structure and framer-motion can
  // still morph one into the other.
  const L = 50, R = 590, axisY = 150
  const XA = -2.5, XB = 3.5
  const sx = x => L + (x - XA) / (XB - XA) * (R - L)
  const rL = sx(-1), rR = sx(2)
  // At the window edge the function reaches (−2.5+1)(−2.5−2) = 6.75, and that
  // is the value placed at the top of the box, which fixes the vertical unit
  // for both states at once.
  const KY = (axisY - 12) / 6.75
  const sy = y => axisY - KY * y
  const fAt = (x, up) => (up ? 1 : -1) * (x + 1) * (x - 2)
  const samples = Array.from({ length: 97 }, (_, i) => XA + (XB - XA) * i / 96)
  const pathFor = up => samples
    .map((x, i) => `${i ? "L" : "M"}${sx(x).toFixed(1)},${sy(fAt(x, up)).toFixed(1)}`)
    .join(" ")
  const curveD = pathFor(opensUp)


  return (
    <>
    <SlideIntro dark={dark} beats={[
      /* This used to be the question's own hand-over, repeated a screen
         early: the reader met the same sentence twice in a row and the
         second one had nothing left to tell them. Pi opens the idea here
         and leaves the asking to the card. */
      { mood:"challenge", eyebrow:"Coach Pi",
        text:tr("Up to here the roots have decided everything. They are about to stop being enough.", "Fin qui le radici hanno deciso tutto. Stanno per smettere di bastare.") },
    ]}/>
      <SectionTitle dark={dark} eyebrow={tr("The missing piece", "Il pezzo mancante")} accent={pal.warm}>{tr("Which way does it open?", "Da che parte si apre?")}</SectionTitle>

      {/* Stage direction such as "flip the switch below and watch the curve
          flip live" belongs on the switch itself as a pill. What is left
          here is the fact the slide turns on. */}
      {/* The words that carry the idea wear the slide's colours and the
          extra weight, and the one that matters most steps up a size, so a
          reader skimming the highlights alone still gets the point. */}
      {/* The lead is one line. Handing over the whole setup here, including
          which number is the variable, repeats what the question and the
          strip after it both say, and the rest is earned. */}
      <div style={{margin: '8px 0 20px'}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:700,
          color:pal.ink,lineHeight:1.5}}>
          {tr("Two functions, zero at exactly the same two places.", "Due funzioni, che valgono zero esattamente negli stessi due punti.")}
        </div>
      </div>

      {/* THE BET IS A QUESTION, SO IT IS A QUESTION CARD.
          It used to be a hand-built panel: a crystal-ball icon, a pill
          reading "call it before you look", the two formulas, the ask and
          two prose buttons, with a verdict panel of its own underneath. All
          of that is the card, drawn again by hand, and it locked on the
          first pick so a wrong call could never be taken back. The formulas
          are the `given`, the contrast line is Pi's hand-over, the ask is
          the ask, the two readings are the options, and the verdict splits
          into the reasoning that follows a right call and the note that
          answers a wrong one.
          Pi's hand-over was the slide's own opening line read back: the lead
          above already says the two functions are built from the very same
          brackets, and the strip below already names the roots as the thing
          that does not change. It says what the call is FOR instead. */}
      <MCQ
        topic={tr("Which way does it open", "Da che parte si apre")}
        flavour="predict"
        accent={pal.sand}
      // Pi's set-up line removed: Simone, on each of these, that the
      // bubble before a question says nothing the question needs.
        coachTip={tr("Both readings are reasonable, and one of them is reasonable for a reason that is actually true and still gives the wrong answer. The roots really are the same.", "Entrambe le letture sono ragionevoli, e una lo è per un motivo davvero vero che però dà la risposta sbagliata. Le radici sono davvero le stesse.")}
        given={<div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(250px, 100%), 1fr))',
          gap:'0.7rem'}}>
          {[{k:'plain',c:pal.sage,ct:pal.sageT},
            {k:'neg',  c:pal.warm,ct:pal.warmT}].map(({k,c,ct})=>(
            <div key={k} style={{borderRadius:16,padding:'1.15rem 0.8rem',textAlign:'center',
              border:`2.5px solid ${c}`,background: dark?`${c}16`:`${c}0b`,
              fontFamily:"'Fraunces',serif",fontSize:'clamp(1.35rem,5.2vw,1.72rem)',
              fontWeight:800,color:TXT(ct, dark),lineHeight:1.2,
              display:'flex',alignItems:'center',justifyContent:'center',gap:'0.16em'}}>
              <span>y =</span>
              {k==='neg' && (
                <span style={{display:'inline-flex',alignItems:'center',justifyContent:'center',
                  width:'1.1em',height:'1.1em',borderRadius:'50%',background:c,color:TXT('#fff', dark),
                  fontSize:'0.9em',lineHeight:1}}>−</span>
              )}
              <span>(x + 1)(x − 2)</span>
            </div>
          ))}
        </div>}
        q={<>
          {/* THE QUESTION USED TO SHRINK ITSELF. The card that holds an ask
              already sets it at clamp(1.42rem, 3.2vw, 1.8rem), and a wrapper
              written at 1.3rem here overrode that and made the one line a
              reader has to act on smaller than the prose above it. Simone,
              on this very question: ingrandiscila. It inherits now. */}
          <div style={{fontWeight:700,color:pal.ink,lineHeight:1.35}}>
            {tr(<>Where is each one <b style={{color:pal.sandT}}>above the axis</b>?</>,
            <>Dove sta ciascuna <b style={{color:pal.sandT}}>sopra l'asse</b>?</>)}
          </div>
        </>}
        options={[
          tr("In opposite places, because the minus flips every value", "In posti opposti, perché il meno capovolge ogni valore"),
          tr("In the same places, because the roots are the same", "Negli stessi posti, perché le radici sono le stesse"),
        ]}
        wrongNotes={[
          null,
          tr("The roots say WHERE the sign changes, not which sign it changes to. Multiplying by −1 keeps every root exactly where it was and turns every value over.", "Le radici dicono DOVE cambia il segno, non in quale segno cambia. Moltiplicare per −1 lascia ogni radice esattamente dov'era e capovolge ogni valore."),
        ]}
        correct={0}
        hint={tr("Pick any x that is not −1 and not 2, and work out what each of the two expressions gives there. Then ask whether those two numbers can possibly be on the same side of zero.", "Scegli una x qualsiasi che non sia −1 né 2, e calcola cosa dà lì ciascuna delle due espressioni. Poi chiediti se quei due numeri possono stare dalla stessa parte dello zero.")}
        explanation={<>
          <ExSteps dark={dark} accent={pal.sand} steps={[
            tr(<>The roots are where <strong>y = 0</strong>, and zero is the one number a minus sign
              cannot move, so both crossings stay exactly where they were.</>, <>Le radici sono dove <strong>y = 0</strong>, e zero è l'unico numero che un segno meno
              non può spostare, quindi entrambi gli attraversamenti restano esattamente dov'erano.</>),
            tr(<>Everywhere else y <strong>does</strong> change sign, and a number that has changed
              sign cannot still be on the same side of zero as before.</>, <>Ovunque altrove y <strong>cambia</strong> segno, e un numero che ha cambiato
              segno non può stare ancora dalla stessa parte dello zero di prima.</>),
            tr(<>So the two curves agree at exactly two points and disagree at every other one.{" "}
              <strong>Not one region survives.</strong></>, <>Quindi le due curve sono d'accordo in esattamente due punti e in disaccordo in tutti gli altri.{" "}
              <strong>Non sopravvive nessuna regione.</strong></>),
          ]}/>
        </>}
        wrongNote={tr("The trap this slide exists for. The roots really are identical, because they are where y = 0 and a minus sign does nothing to zero. But everywhere else y does change sign, so every region swaps.", "La trappola per cui esiste questa slide. Le radici sono davvero identiche, perché sono dove y = 0 e un segno meno allo zero non fa niente. Ma ovunque altrove y cambia segno, quindi ogni regione si scambia.")}
        takeaway={tr(<>Identical roots do not mean identical answers. The roots fix where the sign changes; the sign of <b>a</b> fixes which side of the axis each stretch lands on.</>, <>Radici identiche non vogliono dire risposte identiche. Le radici fissano dove cambia il segno; il segno di <b>a</b> fissa da che parte dell'asse finisce ogni tratto.</>)}
        onAnswer={()=>setCalled(true)}
        dark={dark}
      />


      {/* THE SWITCH WAITS FOR THE ANSWER NOW. It used to stand open while
          the question above it was still unanswered, which hands over the
          thing being asked about before the reader has committed. Simone:
          "l'avevi fatta comparire prima ancora che rispondessi alla
          domanda, e non mi piace." The question shows both equations, which
          is all anybody needs to call it. */}
      {called && <>
      {/* A PAIR OF CARDS SAYING "= UNCHANGED" AND "≠ THE ONE CHANGE" STOOD
          HERE. Simone: "sono inutili, toglili". They listed two facts the
          reader had just read off the two equations in the question above,
          in a layout that makes a reader stop and decode a layout. The
          picture below says the same thing by showing it. */}

      <div style={{background:pal.card, border:`1px solid ${pal.bdr}`, borderRadius:20,
                   padding:'1.7rem 1.5rem 1.2rem', marginBottom:'1.3rem',
                   boxShadow: dark ? '0 6px 30px rgba(0,0,0,0.35)' : '0 6px 30px rgba(0,0,0,0.08)'}}>
        {/* The strip of three cells under this frame names each stretch
            positive or negative. The frame is where those three come from:
            the same two roots every time, and the three bands behind the
            curve swapping colours the moment the parabola is turned over.
            That swap is the slide's one claim, and only the picture makes
            it one event rather than three separate readings. */}
        <svg role="img" aria-label={tr(`A parabola opening ${opensUp?"upward":"downward"} on a horizontal axis, crossing it at minus 1 and at 2, with those two values written in pills below the axis. The three stretches of the axis are shaded in bands behind the curve: ${opensUp?"the outer two on the side the curve is above the axis, the middle one on the side it is below":"the outer two on the side the curve is below the axis, the middle one on the side it is above"}.`, `Una parabola rivolta verso ${opensUp?"l'alto":"il basso"} su un asse orizzontale, che lo attraversa in meno 1 e in 2, con quei due valori scritti in etichette sotto l'asse. I tre tratti dell'asse sono colorati a fasce dietro la curva: ${opensUp?"i due esterni dove la curva sta sopra l'asse, quello centrale dove sta sotto":"i due esterni dove la curva sta sotto l'asse, quello centrale dove sta sopra"}.`)}
          viewBox="0 0 640 300" width="100%" style={{display:'block', maxWidth:640, margin:'0 auto'}}>
          <motion.rect initial={{fill:opensUp ? pal.sage : pal.warm}} x={L} y={20} width={rL-L} height={260} animate={{fill: opensUp ? pal.sage : pal.warm}} opacity={dark?0.16:0.12}/>
          <motion.rect initial={{fill:opensUp ? pal.warm : pal.sage}} x={rL} y={20} width={rR-rL} height={260} animate={{fill: opensUp ? pal.warm : pal.sage}} opacity={dark?0.16:0.12}/>
          <motion.rect initial={{fill:opensUp ? pal.sage : pal.warm}} x={rR} y={20} width={R-rR} height={260} animate={{fill: opensUp ? pal.sage : pal.warm}} opacity={dark?0.16:0.12}/>
          <line x1={L} y1={axisY} x2={R} y2={axisY} stroke={pal.bdr} strokeWidth="2"/>
          <motion.path initial={{d: curveD}} animate={{d: curveD}} transition={{type:'spring', stiffness:110, damping:16}}
            fill="none" stroke={accent} strokeWidth="8" strokeLinecap="round"/>
          <circle cx={rL} cy={axisY} r="8" fill={pal.ink} stroke={pal.card} strokeWidth="3"/>
          <circle cx={rR} cy={axisY} r="8" fill={pal.ink} stroke={pal.card} strokeWidth="3"/>
          <rect x={rL-36} y={axisY+38} width="72" height="44" rx="22" fill={pal.bg2} stroke={pal.bdr}/>
          <text x={rL} y={axisY+69} textAnchor="middle" fontSize="34" fontWeight="800" fontFamily="'DM Mono',monospace" fill={pal.ink}>−1</text>
          <rect x={rR-36} y={axisY+38} width="72" height="44" rx="22" fill={pal.bg2} stroke={pal.bdr}/>
          <text x={rR} y={axisY+69} textAnchor="middle" fontSize="34" fontWeight="800" fontFamily="'DM Mono',monospace" fill={pal.ink}>2</text>
        </svg>

        <div style={{display:'flex', borderRadius:12, overflow:'hidden', border:`1px solid ${pal.bdr}`, marginTop:10}}>
          {[0,1,2].map(i => {
            const positive = i === 1 ? !opensUp : opensUp
            const col = positive ? pal.sage : pal.warm
            return (
              // Three equal cells across a 360px screen leave about 77px
              // each, and "− negative" set on one line at 0.98rem mono does
              // not fit in that. The sign is the meaning and the word is the
              // gloss, so they take a line each and the gloss is allowed to
              // be small.
              <motion.div key={i} animate={{background: col+'22', color:TXT(col, dark)}}
                style={{flex:1, minWidth:0, textAlign:'center', padding:'8px 3px', fontWeight:800,
                        fontFamily:"'DM Mono',monospace",
                        borderRight: i<2 ? `1px solid ${pal.bdr}` : 'none'}}>
                <div style={{fontSize:'1.2rem', lineHeight:1.1}}>{positive ? '+' : '−'}</div>
                <div style={{fontSize:'clamp(0.8rem, 2.7vw, 0.95rem)', lineHeight:1.2,
                  letterSpacing:'0.02em'}}>{positive ? tr('positive', 'positivo') : tr('negative', 'negativo')}</div>
              </motion.div>
            )
          })}
        </div>
      </div>

      <div style={{display:'flex', flexDirection:'column', alignItems:'center', gap:10, marginBottom:22}}>
        {/* A SWITCH NOBODY COULD REACH WITHOUT A MOUSE. It was two bare
            divs with onClick: no role, no tab stop, no key handling, so a
            reader on a keyboard could not flip it and the slide could not
            be finished. It is a switch now, in the sense the browser and a
            screen reader both understand. */}
        <div onClick={() => choose(!opensUp)}
          role="switch" aria-checked={!opensUp} tabIndex={0}
          aria-label={tr("Which way the parabola opens", "Da che parte si apre la parabola")}
          onKeyDown={(e)=>{ if(e.key===" "||e.key==="Enter"||e.key==="ArrowLeft"||e.key==="ArrowRight"){
            e.preventDefault(); choose(e.key==="ArrowLeft" ? true : e.key==="ArrowRight" ? false : !opensUp) } }}
          style={{width:300, height:58, borderRadius:28, background:pal.bg2, border:`2px solid ${pal.bdr}`,
                  position:'relative', cursor:'pointer', display:'flex', padding:4, userSelect:'none'}}>
          <motion.div animate={{x: opensUp ? 0 : 148}} transition={{type:'spring', stiffness:280, damping:24}}
            style={{position:'absolute', top:4, left:4, width:148, height:50, borderRadius:25,
                    background:whiteOn(accent), boxShadow:`0 4px 14px ${accent}55`}}/>
          <div onClick={(e) => {e.stopPropagation(); choose(true)}} aria-hidden="true"
            style={{flex:1, zIndex:1, display:'flex', alignItems:'center', justifyContent:'center',
                    fontWeight:800, fontFamily:"'Fraunces',serif", fontSize:'1.05rem',
                    color: opensUp ? '#fff' : TXT(pal.ink2, dark)}}>
            a &gt; 0
          </div>
          <div onClick={(e) => {e.stopPropagation(); choose(false)}} aria-hidden="true"
            style={{flex:1, zIndex:1, display:'flex', alignItems:'center', justifyContent:'center',
                    fontWeight:800, fontFamily:"'Fraunces',serif", fontSize:'1.05rem',
                    color: !opensUp ? '#fff' : TXT(pal.ink2, dark)}}>
            a &lt; 0
          </div>
        </div>
        {/* The live equation is what the switch is actually editing, so it
            reads at hero size and pops on every flip. */}
        <motion.div key={opensUp ? 'up' : 'down'} initial={{scale:1.15,opacity:0.6}} animate={{scale:1,opacity:1}}
          transition={{type:'spring', stiffness:400, damping:20}}
          style={{fontFamily:"'Fraunces',serif", fontSize:'2.2rem', fontWeight:700,
                  letterSpacing:'-0.02em', color:TXT(accent, dark), lineHeight:1.25}}>
          y = {opensUp ? '(x + 1)(x − 2)' : '−(x + 1)(x − 2)'}
        </motion.div>
        {!bothSeen && (
          <div style={{display:"inline-flex",alignItems:"center",gap:"0.5rem",
            fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
            letterSpacing:"0.08em",textTransform:"uppercase",color:pal.warmT,
            background:dark?`${pal.warm}22`:`${pal.warm}12`,border:`1.5px solid ${pal.warm}`,
            borderRadius:20,padding:"0.42rem 1rem"}}>
            <motion.span animate={{x:[0,6,0]}} transition={{duration:1.5,repeat:Infinity,ease:"easeInOut"}}
              style={{display:"inline-block"}}>↔</motion.span>
            {tr("Flip the switch", "Gira l'interruttore")}
          </div>
        )}
      </div>
      </>}

      <AnimatePresence>
        {bothSeen && (
          <motion.div
            initial={{opacity: 0, height: 0}}
            animate={{opacity: 1, height: 'auto'}}
            transition={{duration: 0.3}}
            style={{marginTop: 18, overflow: 'hidden'}}
          >
            {/* The questions in this module need the rule linking the sign of
                a to the direction of the inequality, so the module has to
                teach it as a RULE rather than leave it to the graph. Stating
                two separate facts about a > 0 and a < 0 is four cases to
                remember; they are really ONE rule: compare the sign of a with
                the direction of the inequality, agree means outside,
                disagree means between. That unification is the thing worth
                teaching, and the 2x2 below shows all four concrete cases
                collapsing into it. */}
            <ConceptCard title={tr("Why that happened", "Perché è successo")} dark={dark}>
              {/* WHAT WAS HERE: a two-card rule (agree, outside; disagree,
                  between) and a four-cell table of a > 0 with > 0 and so on.
                  Simone: "questo sembra una regola da memorizzare ... e
                  orrendo. Al contrario voglio che questa cosa tu la spieghi
                  mostrando graficamente la cosa ... vedi che non servono
                  blocchi di testo per spiegarla, al contrario e tutto logico,
                  immediato e facilissimo da comprendere." So the two curves
                  are drawn side by side with their signs painted on, and the
                  vertex is labelled as the lowest or the highest point,
                  which is the whole reason the answer flips. */}
              <SignSides dark={dark} pal={pal}/>
            </ConceptCard>

            <div style={{marginTop: 20}}>
              {/* A flat run-on prompt makes the expression, the roots, the
                  sign of a and the actual question all look identical, so the
                  expression is the hero of its own prompt, the two givens sit
                  apart as chips, and the asked-for thing is the last,
                  emphasised line. */}
              {/* The two coach lines each keep their own job. (Comment lives here, not
                  between the props: a JSX comment inside an attribute list does not parse.) */}
              <MCQ
                topic={tr("Agree or disagree", "D'accordo o no")}
                flavour="prove"
                accent={pal.warm}
      // Pi's set-up line removed: Simone, on each of these, that the
      // bubble before a question says nothing the question needs.
                coachTip={tr("This is a question about how the two expressions are related, not about either solution set on its own. It can be answered without solving anything, and missed after solving both.", "Questa è una domanda su come sono legate le due espressioni, non su uno dei due insiemi di soluzioni da solo. Si può rispondere senza risolvere niente, e sbagliare dopo averle risolte entrambe.")}
                q={<>
                  <div style={{fontFamily:"'Fraunces',serif",fontSize:"2rem",fontWeight:800,
                    color:pal.warmT,lineHeight:1.2,marginBottom:"0.5rem"}}>x² − 9 &lt; 0&nbsp;&nbsp;&nbsp;{tr("and", "e")}&nbsp;&nbsp;&nbsp;9 − x² &lt; 0</div>
                  <div style={{display:"flex",flexWrap:"wrap",gap:"0.5rem",marginBottom:"0.6rem"}}>
                    {[tr("both have roots x = −3 and x = 3", "entrambe hanno radici x = −3 e x = 3"),tr("one opens up, the other opens down", "una si apre in su, l'altra in giù")].map(t=>(
                      <span key={t} style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
                        fontWeight:700,color:pal.ink2,padding:"0.3rem 0.75rem",borderRadius:999,
                        border:`1.5px solid ${pal.bdr}`,background:dark?"#1a1714":"#fff"}}>{t}</span>
                    ))}
                  </div>
                  <div style={{fontSize:"1.3rem",fontWeight:700,color:pal.ink,lineHeight:1.5}}>
                    {tr(<>Which x satisfy <b style={{color:pal.warmT}}>both at once</b>?</>,
                    <>Quali x le soddisfano <b style={{color:pal.warmT}}>entrambe insieme</b>?</>)}
                  </div>
                </>}
                options={[
                  tr("No x at all", "Nessuna x"),
                  "−3 < x < 3",
                  tr("x < −3 or x > 3", "x < −3 oppure x > 3"),
                  tr("x = −3 and x = 3 only", "solo x = −3 e x = 3"),
                ]}
                wrongNotes={[
                  null,
                  tr("That is the first one answered on its own. On that stretch x² − 9 is negative, which means 9 − x² is positive, and the second condition wanted it below zero.", "Quella è la prima risolta da sola. Su quel tratto x² − 9 è negativa, il che vuol dire che 9 − x² è positiva, e la seconda condizione la voleva sotto zero."),
                  tr("That is the second one answered on its own. Out on those arms x² − 9 is positive, and the first condition wanted it below zero.", "Quella è la seconda risolta da sola. Su quei bracci esterni x² − 9 è positiva, e la prima condizione la voleva sotto zero."),
                  tr("At those two points both expressions are exactly 0, and both symbols are strict. The roots are the one place where both conditions are refused rather than both met.", "In quei due punti entrambe le espressioni valgono esattamente 0, ed entrambi i simboli sono stretti. Le radici sono l'unico posto in cui entrambe le condizioni vengono rifiutate invece che soddisfatte."),
                ]}
                correct={0}
                explanation={<>
                  <ExSteps dark={dark} accent={pal.warm} steps={[
                    tr(<>Run the table twice. For <strong>x² − 9 &lt; 0</strong>: a is positive, the symbol points negative, they <b style={{color:pal.warmT}}>disagree</b>, so the answer is <strong>between</strong>, −3 &lt; x &lt; 3.</>, <>Usa la tabella due volte. Per <strong>x² − 9 &lt; 0</strong>: a è positivo, il simbolo punta al negativo, sono in <b style={{color:pal.warmT}}>disaccordo</b>, quindi la risposta è <strong>tra</strong>, −3 &lt; x &lt; 3.</>),
                    tr(<>For <strong>9 − x² &lt; 0</strong>: a is negative, the symbol still points negative, they <b style={{color:pal.sageT}}>agree</b>, so the answer is <strong>outside</strong>, x &lt; −3 or x &gt; 3.</>, <>Per <strong>9 − x² &lt; 0</strong>: a è negativo, il simbolo punta ancora al negativo, sono <b style={{color:pal.sageT}}>d'accordo</b>, quindi la risposta è <strong>fuori</strong>, x &lt; −3 oppure x &gt; 3.</>),
                    tr(<>Between and outside share nothing, so no x clears both. The roots do not save it either: at x = ±3 both expressions are 0, and 0 is not less than 0.</>, <>Tra e fuori non hanno niente in comune, quindi nessuna x le soddisfa entrambe. Neanche le radici la salvano: in x = ±3 entrambe le espressioni valgono 0, e 0 non è minore di 0.</>),
                  ]}/>
                  {/* SIMONE: "spechi tantissimo fiato per spiegarlo in modo
                      matematico ma e molto piu logico dire che essendo l'una
                      l'opposto dell'altra, il massimo che poteva succedere
                      era che fossero entrambe zero, ma visto che la domanda
                      non includeva la possibilita di essere anche uguali a
                      0, allora non c'e soluzione." */}
                  <ExNote dark={dark} accent={pal.sage} label={tr("Why that was never going to work", "Perché non poteva funzionare")}>
                    {tr(<>One is the other one with a minus in front. The best they could ever manage
                    is to be <strong>zero at the same time</strong>, and the question asked for
                    below zero, not for zero. So there was nothing to find.</>, <>Una è l'altra con un meno davanti. Il meglio che potessero fare
                    è valere <strong>zero nello stesso momento</strong>, e la domanda chiedeva
                    sotto zero, non zero. Quindi non c'era niente da trovare.</>)}
                  </ExNote>
                </>}
                takeaway={tr(<>Multiply an inequality’s expression by −1 and its solution set turns inside out, swapping the dip for the two arms. The pair then covers everything except the roots and overlaps nowhere, which is what it means for a sign to have only two options.</>, <>Moltiplica per −1 l'espressione di una disequazione e il suo insieme di soluzioni si rovescia, scambiando l'avvallamento con i due bracci. La coppia copre allora tutto tranne le radici e non si sovrappone da nessuna parte, ed è questo che vuol dire che un segno ha solo due possibilità.</>)}
                hint={tr("Write one expression under the other and compare them term by term before solving either. If you would rather have the two sets in full, the four rows above hand them to you.", "Scrivi un'espressione sotto l'altra e confrontale termine per termine prima di risolverne una. Se preferisci avere i due insiemi completi, le quattro righe qui sopra te li danno.")}
                dark={dark}
                wrongNote={tr("Both were read as pointing the same way. Take any x you like, work out the two expressions at it, and watch what they actually do.", "Sono state lette entrambe come se puntassero dalla stessa parte. Prendi una x qualsiasi, calcola lì le due espressioni, e guarda cosa fanno davvero.")}
                onAnswer={(right) => { if (right) setMcqDone(true) }}
    />
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {bothSeen && mcqDone && <Next dark={dark} onClick={next} label={tr("When the roots merge, or vanish →", "Quando le radici si fondono, o spariscono →")}/>}
    </>
  )
}

// ── S4: No real roots, three cases, one clear comparison ────────────────────
// No "try any value, any value, any value" free-exploration hunt and no
// identical three-tab "reveal the rule" ritual. In their place: three big,
// visually distinct case cards (different axis placement and accent color
// per case, not a copy-pasted layout), a large fully sign-shaded hero graph
// per case, since there is nothing to "hunt" for when the whole point is
// that the sign never changes, and one well-designed MCQ per case instead of
// a "test 3 values to unlock" gate.
function IneqSlideContent4({dark, next}) {
  const pal = P(dark)
  const [answered, setAnswered] = useState([false, false, false])
  // What the reader says the two unfamiliar discriminant cases do; the first
  // row is the model they already have. See the note on that table.
  // The three Δ cases are read rather than guessed at (see the cards
  // below), so there is no longer an answer to wait for before the rest of
  // the slide may appear.
  const deltaDone = true

  const L = 50, R = 590, vx = 320

  // The AXES are the crucial part of the concept in these graphs, so a
  // single faint grey rule for the x-axis and no y-axis at all will not do.
  // On this slide the whole claim is about the curve's relationship to ONE
  // line, which it never reaches or kisses exactly once, so that line has to
  // be the most deliberate thing in the picture rather than the faintest.
  // `yAxisX` is where the vertical axis belongs for each case: at the vertex
  // for the two centred parabolas, and well to its left for (x − 3)², whose
  // vertex sits at x = 3.
  function geom(pos) {
    let axisY, vertexY, outerY, yAxisX
    if (pos === 'bottom') { axisY = 246; vertexY = 160; outerY = 40; yAxisX = vx }
    else if (pos === 'top') { axisY = 54; vertexY = 140; outerY = 260; yAxisX = vx }
    // 158 rather than a tidy 150 on purpose: the x ticks step by 54, so the
    // touch point at vx = 320 lands exactly three ticks to the right, which
    // is what x = 3 means, drawn rather than asserted.
    else { axisY = 150; vertexY = 150; outerY = 40; yAxisX = 158 }
    const midL = (L + vx) / 2, midR = (vx + R) / 2
    // A QUADRATIC Bézier from a point on a parabola to its vertex, with the
    // control point at the x-midpoint and the vertex's y, IS that parabola
    // exactly: the two tangents meet there. The cubic that used to be here
    // put a second control point back at the starting height, which flattens
    // the approach and draws a trough with near-vertical arms. On a slide
    // whose entire claim is about the shape of a parabola, the parabola has
    // to be a parabola.
    const d = `M${L},${outerY} Q${midL},${vertexY} ${vx},${vertexY} Q${midR},${vertexY} ${R},${outerY}`
    const shade = `${d} L${R},${axisY} L${L},${axisY} Z`
    return { axisY, vertexY, outerY, yAxisX, d, shade }
  }

  const CASES = [
    {
      chip: 'Δ < 0, a > 0', accent: pal.sage, title: tr('Always positive', 'Sempre positiva'), pos: 'bottom',
      // THE CASE, SAID IN WORDS. Simone: "non mi piace per niente che questi
      // Δ < 0, a > 0, che sono i dettagli più importanti che fanno capire di
      // cosa stiamo discutendo, li presenti in minuscolo, ma poi spiegalo a
      // parole." The symbols stay as the tag on the card, because that is
      // how the condition gets written down, but the thing a reader is meant
      // to understand is a sentence, and it is the biggest text in the case.
      says: tr(<>The discriminant is <b>negative</b>, so the curve has no real roots and never
        reaches the axis at all. And <b>a is positive</b>, so it opens upward. A curve that
        opens upward and never touches the axis has nowhere to be except above it, at every
        x there is.</>, <>Il discriminante è <b>negativo</b>, quindi la curva non ha radici reali e non
        raggiunge mai l'asse. E <b>a è positivo</b>, quindi si apre verso l'alto. Una curva che
        si apre verso l'alto e non tocca mai l'asse non può stare da nessuna parte se non sopra, per ogni
        x che esista.</>),
      pic: tr("a parabola opening upward, floating clear above the axis and never reaching it", "una parabola rivolta verso l'alto, sospesa ben sopra l'asse e che non lo raggiunge mai"),
      formula: 'y = x² + 1',
      blurb: tr("Its lowest point sits at 1, and every other point on it is higher.", "Il suo punto più basso sta a 1, e ogni altro suo punto è più in alto."),
      // The school-book reading is "Δ < 0 so no roots, and a > 0 so it is
      // above". The reframing that makes it obvious rather than remembered is
      // that the expression is already a sum of a square and a positive
      // number, so no argument about graphs is needed at all.
      // The general argument is a second beat, not the tail of the first:
      // the one-line reason this particular expression is positive and the
      // reason EVERY such expression is are two different sizes of claim.
      deeper: { lead: tr('You can see it without the graph', 'Si vede anche senza il grafico'),
        body: tr('x² is never negative, so x² + 1 never drops below 1. No picture involved.', 'x² non è mai negativo, quindi x² + 1 non scende mai sotto 1. Nessun disegno necessario.'),
        // Twelve rendered lines with nothing for the eye to hold on to. The
        // accent goes on the clause that does the work: the shape the
        // completed square takes is the whole reason the sign is fixed.
        // "THAT IS WHAT POSITIVE DEFINITE MEANS" came off the end of this.
        // The term is never used again anywhere in the project, and a name
        // for a thing the reader has just understood is the one kind of
        // addition that makes a card longer without making it clearer.
        // THE GENERAL ARGUMENT IS GONE. Simone: "tutta questa parte levala."
        // Completing the square on ax²+bx+c to show where Δ gets its
        // authority is a second lesson inside the answer to a first one.
      },
      // A QUESTION CANNOT ASK WHAT THE CARDS ABOVE IT HAVE ALREADY SAID.
      // “How many real x satisfy x² + 1 ≤ 0” was answered three times before
      // it was asked: by the chip, by the floor of 1 marked on the graph, and
      // by the sentence saying x² + 1 never drops below 1. None of that prose
      // can go, because an untapped reader has to be able to read the whole
      // argument, so the ask moves to the step the page has NOT taken: run
      // the test on expressions whose sign is nowhere on the slide. The three
      // distractors fail in the three different ways available, one per case
      // of this slide plus the flipped a.
      mcq: {
        topic: tr("No roots, opens up", "Nessuna radice, si apre in su"),
        // "Try that test somewhere the answer is not already drawn for you"
        // is gone: Simone asked for it by name. What is left is the fact
        // the question actually runs on, and it reads as part of the ask.
        // THE SET-UP AND THE ASK ARE ONE SENTENCE NOW. They used to be two
        // blocks, the set-up in a smaller, paler type above the question.
        // Simone: "uniscilo in un'unica scritta compatta". The fact the
        // question runs on belongs inside the question.
        coachTip: tr('Four expressions and one way in: Δ = b² − 4ac for each, then a glance at the sign of a. Three of them fail, and not for the same reason.', 'Quattro espressioni e un solo modo di entrare: Δ = b² − 4ac per ciascuna, poi un\'occhiata al segno di a. Tre falliscono, e non per lo stesso motivo.'),
        q: tr(<>No roots means nothing to cut the line into stretches with, so the sign is
          settled by Δ and by a alone. <b>Which of these is above zero at every real x?</b></>, <>Nessuna radice vuol dire niente con cui tagliare la retta in tratti, quindi il segno lo
          decidono solo Δ e a. <b>Quale di queste sta sopra zero per ogni x reale?</b></>),
        options: ['x² − 4x + 7', 'x² − 4x + 4', 'x² − 4x + 3', '−x² − 4x − 7'],
        wrongNotes:[
          null,
          tr("Δ = 16 − 16 = 0 for that one, so it DOES reach the axis, at x = 2. Above zero almost everywhere is not the same claim as above zero everywhere.", "Per quella Δ = 16 − 16 = 0, quindi l'asse lo RAGGIUNGE, in x = 2. Sopra zero quasi ovunque non è la stessa affermazione di sopra zero ovunque."),
          tr("Δ = 16 − 12 = 4, which is above zero, so that one crosses twice and spends the whole stretch between its roots underneath the axis.", "Δ = 16 − 12 = 4, che è sopra zero, quindi quella attraversa due volte e passa tutto il tratto tra le radici sotto l'asse."),
          tr("Δ is −12 there, so the axis is never reached, and that is half the test passed. a is negative, which strands the curve on the lower side instead of the upper one.", "Lì Δ vale −12, quindi l'asse non viene mai raggiunto, ed è metà della prova superata. a è negativo, e questo lascia la curva dalla parte di sotto invece che di sopra."),
        ],
        correct: 0,
        hint: tr('Work out Δ = b² − 4ac for each one. A Δ below zero means the curve never reaches the axis, and then the sign of a says which side it is stranded on. A Δ of zero or above means the curve does reach it.', 'Calcola Δ = b² − 4ac per ciascuna. Un Δ sotto zero vuol dire che la curva non raggiunge mai l\'asse, e allora il segno di a dice da che parte resta. Un Δ uguale o sopra zero vuol dire che la curva lo raggiunge.'),
        wrongNote: tr("Two things have to go your way at once: Δ strictly below zero, so the axis is never reached, and a above zero, so the side it is stranded on is the upper one. Compute Δ first and throw out everything that reaches zero, then read the sign of a on what is left.", "Due cose devono andarti bene insieme: Δ strettamente sotto zero, così l'asse non viene mai raggiunto, e a sopra zero, così la parte in cui resta è quella di sopra. Calcola prima Δ e scarta tutto ciò che arriva a zero, poi leggi il segno di a su quello che resta."),
        explanation: (
          <ExSteps dark={dark} accent={pal.sage} steps={[
            tr(<>For <strong>x² − 4x + 7</strong>, Δ = 16 − 28 = <strong>−12</strong> and a = 1 &gt; 0: the axis is never reached and the side it is stranded on is the one above. That is the one.</>, <>Per <strong>x² − 4x + 7</strong>, Δ = 16 − 28 = <strong>−12</strong> e a = 1 &gt; 0: l'asse non viene mai raggiunto e la parte in cui resta è quella di sopra. È quella.</>),
            tr(<><strong>x² − 4x + 4</strong> is (x − 2)², with Δ = <strong>0</strong>: it does reach the axis, at x = 2, so it is above zero almost everywhere rather than everywhere.</>, <><strong>x² − 4x + 4</strong> è (x − 2)², con Δ = <strong>0</strong>: l'asse lo raggiunge, in x = 2, quindi sta sopra zero quasi ovunque e non ovunque.</>),
            tr(<><strong>x² − 4x + 3</strong> has Δ = <strong>4 &gt; 0</strong>, so it crosses twice and dips below between the roots. <strong>−x² − 4x − 7</strong> has Δ = −12 again, but a &lt; 0 strands it below the axis instead.</>, <><strong>x² − 4x + 3</strong> ha Δ = <strong>4 &gt; 0</strong>, quindi attraversa due volte e scende sotto tra le radici. <strong>−x² − 4x − 7</strong> ha di nuovo Δ = −12, ma a &lt; 0 la lascia invece sotto l'asse.</>),
          ]}/>
        ),
        takeaway: tr("Above zero at every real x is two conditions and not one: Δ < 0, so the axis is never reached, and a > 0, so the side it is stuck on is the upper one.", "Sopra zero per ogni x reale sono due condizioni e non una: Δ < 0, così l'asse non viene mai raggiunto, e a > 0, così la parte in cui resta è quella di sopra.")
      }
    },
    {
      chip: 'Δ < 0, a < 0', accent: pal.warm, title: tr('Always negative', 'Sempre negativa'), pos: 'top',
      says: tr(<>The discriminant is <b>still negative</b>, so this one never reaches the axis
        either. The difference is that <b>a is negative</b> now, so it opens downward, and the
        only side left for it is below. Same argument, opposite answer.</>, <>Il discriminante è <b>ancora negativo</b>, quindi neanche questa raggiunge mai l'asse.
        La differenza è che adesso <b>a è negativo</b>, quindi si apre verso il basso, e
        l'unica parte che le resta è sotto. Stesso ragionamento, risposta opposta.</>),
      pic: tr("the same parabola turned over, hanging clear below the axis and never reaching it", "la stessa parabola capovolta, appesa ben sotto l'asse e che non lo raggiunge mai"),
      formula: 'y = −x² − 1',
      // What makes a case a case is the ONE thing it changes from the one
      // before it. Stated side by side, the three cases stop being three
      // things to learn and become one thing varied twice.
      diff: {
        held: { label:'unchanged', text:'Δ < 0, still no real roots, so the curve still never reaches the axis' },
        moved:{ label:'the one change', text:'a flips from positive to negative' },
        so:   <>The parabola opens <b>downward</b> instead of upward, so the side it can never leave is the one <b>below</b> the axis. Identical argument, opposite answer.</>,
      },
      blurb: tr("Its highest point sits at −1, and every other point on it is lower.", "Il suo punto più alto sta a −1, e ogni altro suo punto è più in basso."),
      deeper: { lead: tr('It is the first case wearing a minus sign', 'È il primo caso con un segno meno davanti'), body: tr('Multiply x² + 1 by −1 and every value flips side. That is why the two Δ < 0 cases are never two facts to remember: the sign of a alone picks which one you are looking at.', 'Moltiplica x² + 1 per −1 e ogni valore cambia lato. Ecco perché i due casi con Δ < 0 non sono mai due fatti da ricordare: il solo segno di a sceglie quale stai guardando.') },
      mcq: {
        topic: tr("No roots, opens down", "Nessuna radice, si apre in giù"),
        // Pi said nothing here that the picture above the question does not
        // already say. Simone: "non so se compattarli o rimuoverlo proprio
        // il messaggio del coach, visto che non dice niente, forse lo rimuovo
        // proprio."

        coachTip: tr("You settled the mirror image of this a moment ago, which is exactly what makes it easy to answer from memory rather than from the expression in front of you.", "Hai risolto un momento fa la sua immagine allo specchio, ed è proprio questo che rende facile rispondere a memoria invece che guardando l'espressione che hai davanti."),
        q: tr("No real roots, opens downward. What is the largest value −x² − 1 ever reaches, and where?", "Nessuna radice reale, si apre verso il basso. Qual è il valore più grande che −x² − 1 raggiunge, e dove?"),
        options: [tr('−1, at x = 0', '−1, in x = 0'), tr('0, at x = 0', '0, in x = 0'), tr('−1, at every x', '−1, per ogni x'), tr('It has no largest value', 'Non ha un valore massimo')],
        wrongNotes:[
          null,
          tr("That is the ceiling of −x² on its own. The 1 still has to come off, and taking it off moves the ceiling down to −1.", "Quello è il tetto di −x² da solo. L'1 va ancora tolto, e toglierlo abbassa il tetto a −1."),
          tr("It is worth −1 only where x² is zero, which is one single x. Anywhere else x² is positive and −x² − 1 sits below −1.", "Vale −1 solo dove x² è zero, cioè per una sola x. Ovunque altrove x² è positivo e −x² − 1 sta sotto −1."),
          tr("No largest value is what happens when a is positive and the arms run upward. With a negative the arms run down, so the vertex is the highest the curve ever gets.", "Nessun valore massimo è quello che succede quando a è positivo e i bracci salgono. Con a negativo i bracci scendono, quindi il vertice è il punto più alto che la curva raggiunge."),
        ],
        correct: 0,
        hint: tr('Ask how large −x² is ever allowed to get, and at which x it gets there. Then ask what subtracting 1 does to that ceiling.', 'Chiediti quanto può diventare grande −x², e per quale x ci arriva. Poi chiediti cosa fa a quel tetto togliere 1.'),
        wrongNote: tr("Deal with −x² on its own first. A square is never negative, so a minus in front of it caps the whole thing from above. Find where that cap sits and at which x, and only then subtract the 1.", "Occupati prima di −x² da solo. Un quadrato non è mai negativo, quindi un meno davanti mette un tetto a tutto. Trova dove sta quel tetto e per quale x, e solo dopo togli l'1."),
        explanation: (
          // The hint points at the ceiling, so the caption has to finish
          // with the bound and not fall back on the graph. The bound is the
          // whole argument.
          <ExFormula dark={dark} accent={pal.warm} formula={tr("−x² − 1 ≤ −1, with equality at x = 0", "−x² − 1 ≤ −1, con l'uguaglianza in x = 0")}
            caption={tr(<>−x² is never allowed above 0 and reaches 0 only at x = 0, so subtracting 1 caps the whole expression at −1 and it touches that cap exactly once. Negative at every real x, and no graph was consulted.</>, <>−x² non può mai stare sopra 0 e arriva a 0 solo in x = 0, quindi togliere 1 mette il tetto di tutta l'espressione a −1 e quel tetto lo tocca esattamente una volta. Negativa per ogni x reale, e senza consultare nessun grafico.</>)}/>
        ),
        takeaway: tr("When Δ < 0 the sign of a alone fixes the sign of the whole expression, on the entire line, with no test point needed.", "Quando Δ < 0 il solo segno di a fissa il segno di tutta l'espressione, su tutta la retta, senza bisogno di un punto di prova.")
      }
    },
    {
      chip: 'Δ = 0', accent: pal.sand, title: tr('Touches zero once', 'Tocca lo zero una volta'), pos: 'mid',
      says: tr(<>The discriminant is <b>exactly zero</b>. Instead of missing the axis, the curve
        comes down and touches it at one single point, then turns back the way it came. It
        never gets to the other side, so the sign is the same everywhere except at that one
        point, where the value is zero.</>, <>Il discriminante è <b>esattamente zero</b>. Invece di mancare l'asse, la curva
        scende e lo tocca in un solo punto, poi torna indietro da dove era venuta. Non
        arriva mai dall'altra parte, quindi il segno è lo stesso ovunque tranne in quel
        punto, dove il valore è zero.</>),
      pic: tr("a parabola opening upward with its lowest point resting exactly on the axis, touching it at one place and nowhere else", "una parabola rivolta verso l'alto con il punto più basso appoggiato esattamente sull'asse, che lo tocca in un punto e da nessun'altra parte"),
      formula: 'y = (x − 3)²',
      diff: {
        held: { label:'unchanged', text:'a > 0, the curve opens upward again, as in the first case' },
        moved:{ label:'the one change', text:'Δ stops being negative and lands exactly on zero' },
        so:   <>The curve finally <b>does</b> reach the axis, but at a single point rather than across an interval. Everywhere else the sign is what it always was, so <b>&gt; 0</b> loses one value instead of a whole region.</>,
      },
      blurb: tr("Its lowest point sits exactly on the axis, at x = 3, and touches it there once.", "Il suo punto più basso sta esattamente sull'asse, in x = 3, e lì lo tocca una volta."),
      deeper: { lead: tr('Why the sign does not change here', 'Perché qui il segno non cambia'), body: tr('The curve touches the axis at x = 3 and turns back the way it came instead of crossing it, so it never gets to the other side. That is why a Δ = 0 root is the one place the sign does not change.', 'La curva tocca l\'asse in x = 3 e torna indietro da dove era venuta invece di attraversarlo, quindi non arriva mai dall\'altra parte. Ecco perché una radice con Δ = 0 è l\'unico punto in cui il segno non cambia.') },
      mcq: {
        topic: tr("A repeated root", "Una radice doppia"),
        flavour: 'prove',
      // Pi's set-up line removed: Simone, on each of these, that the
      // bubble before a question says nothing the question needs.
        coachTip: tr("The line splits into two very unequal pieces here, one single point and everything else, and the options differ only in what they do with the point.", "Qui la retta si divide in due pezzi molto diversi, un solo punto e tutto il resto, e le opzioni differiscono solo per cosa fanno con il punto."),
        q: tr("Write the solution set of (x − 3)² > 0.", "Scrivi l'insieme delle soluzioni di (x − 3)² > 0."),
        options: [
          tr('Every real x except 3', 'Ogni x reale tranne 3'),
          tr('Every real x', 'Ogni x reale'),
          tr('Only x = 3', 'Solo x = 3'),
          tr('No x at all', 'Nessuna x')
        ],
        wrongNotes:[
          null,
          tr("At x = 3 the square is exactly 0, and 0 is not above 0. One single point has to come out.", "In x = 3 il quadrato vale esattamente 0, e 0 non sta sopra 0. Un solo punto deve uscire."),
          tr("x = 3 is the one place where it is NOT above zero. The solution set is everything else.", "x = 3 è l'unico punto in cui NON sta sopra zero. L'insieme delle soluzioni è tutto il resto."),
          tr("A square is negative nowhere, so above zero is the easy half of this one. Nothing at all is the answer to (x − 3)² < 0.", "Un quadrato non è negativo da nessuna parte, quindi sopra zero è la metà facile di questa. Nessuna x è la risposta a (x − 3)² < 0."),
        ],
        correct: 0,
        hint: tr('Take the line in two pieces. Work out what (x − 3)² is worth at x = 3, then what it is worth at any x that is not 3. Then go back and read the symbol.', 'Prendi la retta in due pezzi. Calcola quanto vale (x − 3)² in x = 3, poi quanto vale per una x qualsiasi diversa da 3. Poi torna a leggere il simbolo.'),
        wrongNote: tr("Split the line in two and take the easy half first. Anywhere but 3, (x − 3) is some non-zero number and its square is above zero, so all of that is in. That leaves one single point to decide, and at it the square is exactly 0.", "Dividi la retta in due e prendi prima la metà facile. Ovunque tranne in 3, (x − 3) è un numero diverso da zero e il suo quadrato sta sopra zero, quindi tutto questo è dentro. Resta un solo punto da decidere, e lì il quadrato vale esattamente 0."),
        explanation: (
          <ExFacts dark={dark} accent={pal.sand} items={[
            { term:'x ≠ 3', read:tr('makes it strictly positive, since a non-zero number squared always lands above zero, so every such x is in the set.', 'la rende strettamente positiva, perché un numero diverso da zero al quadrato finisce sempre sopra zero, quindi ogni x così è nell\'insieme.') },
            { term:'x = 3', read:tr('makes it exactly zero, which is not above zero, so the single point 3 is the only thing left out.', 'la rende esattamente zero, che non sta sopra zero, quindi il solo punto 3 è l\'unica cosa lasciata fuori.'), color:pal.sageT },
          ]}/>
        ),
        takeaway: tr("At a repeated root the sign does not flip, so “(x − 3)² > 0” excludes exactly one point and “(x − 3)² < 0” has no answer at all.", "In una radice doppia il segno non si inverte, quindi “(x − 3)² > 0” esclude esattamente un punto e “(x − 3)² < 0” non ha nessuna risposta.")
      }
    }
  ]

  const allAnswered = answered.every(Boolean)

  return (
    <>
      <SlideIntro dark={dark} beats={[
        { mood:"thinking", eyebrow:"Coach Pi",
          text:tr("No roots doesn’t mean no answer: the whole line agrees instead.", "Nessuna radice non vuol dire nessuna risposta: è tutta la retta a essere d'accordo.") },
      ]}/>
      {/* "WHEN THERE IS NO BETWEEN THE ROOTS" reads as a missing word rather
          than as the quoted phrase it meant, and a heading is the one place
          a reader cannot stop to work out what was intended. */}
      <SectionTitle dark={dark} eyebrow={tr("No crossing", "Nessun attraversamento")} accent={pal.warm}>{tr("When the roots run out", "Quando le radici finiscono")}</SectionTitle>

      {/* THE LEAD WAS THREE SHADES OF GREY AND ONE OF THEM WAS UNREADABLE.
          Simone: "tutta grigia e orrenda, rendila un po' piu visibile e
          bella." Two sentences of mid-grey supporting text under a mid-grey
          sentence, with the real question at the bottom. The reminder that
          Δ is an old friend from chapter 1 is the useful part of it, so it
          keeps its words and stops whispering: it sits in a tinted panel in
          the slide's own colour, at reading size, with the question it sets
          up as the hero line under it. */}
      <div style={{margin:'4px 0 18px'}}>
        <div style={{borderRadius:14, padding:'0.95rem 1.1rem', marginBottom:'0.85rem',
          borderLeft:`5px solid ${pal.sand}`,
          background: dark?`${pal.sand}16`:`${pal.sand}0b`,
          fontSize:'1.26rem', color:pal.ink, lineHeight:1.6}}>
          {tr(<>Two roots split the line into three stretches, and you have leaned on that all
          chapter. The number below is the one you lifted a parabola off the axis with in{" "}
          <b style={{color:TXT(pal.sandT, dark)}}>Quadratic Equations</b>. There it counted the
          crossings. Here that count is the answer, because a sign only changes where
          the curve crosses.</>,
          <>Due radici dividono la retta in tre tratti, e ti ci sei appoggiato per tutto il
          capitolo. Il numero qui sotto è quello con cui hai sollevato una parabola dall'asse in{" "}
          <b style={{color:TXT(pal.sandT, dark)}}>Equazioni di secondo grado</b>. Lì contava gli
          attraversamenti. Qui quel conteggio è la risposta, perché un segno cambia solo dove
          la curva attraversa.</>)}
        </div>
        <div style={{fontFamily:"'Fraunces',serif", fontSize:'clamp(1.5rem,5.4vw,1.85rem)',
          fontWeight:800, color: pal.ink, lineHeight:1.3, letterSpacing:'-0.015em'}}>
          {tr(<>So what happens when the roots <span style={{color:pal.sandT}}>merge</span>, or{" "}
          <span style={{color:pal.warmT}}>vanish</span>?</>,
          <>Allora cosa succede quando le radici si <span style={{color:pal.sandT}}>fondono</span>, o{" "}
          <span style={{color:pal.warmT}}>spariscono</span>?</>)}
        </div>
      </div>

      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.1}}
        style={{borderRadius:16, padding:'1.3rem 1.4rem', marginBottom:'1.3rem',
          border:`2.5px solid ${pal.sand}`, background: dark?`${pal.sand}16`:`${pal.sand}0b`,
          boxShadow: dark?`0 6px 26px rgba(0,0,0,0.3)`:`0 6px 26px ${pal.sand}22`}}>
        <div style={{fontFamily:"'DM Mono',monospace", fontSize:'0.95rem', fontWeight:800,
          letterSpacing:'0.14em', textTransform:'uppercase', color:pal.sandT,
          textAlign:'center', marginBottom:'0.55rem'}}>
          {tr("The number that decides", "Il numero che decide")}
        </div>
        <div style={{fontFamily:"'Fraunces',serif", fontSize:'clamp(2rem, 8vw, 2.5rem)',
          fontWeight:800, letterSpacing:'-0.02em', color:pal.ink,
          textAlign:'center', lineHeight:1.2, marginBottom:'0.9rem'}}>
          Δ = b² − 4ac
        </div>
        {/* THE WORD ITSELF WAS NEVER SAID IN THIS CHAPTER. The symbol is on
            screen four times and the practice pool says "discriminant" five
            times in its explanations, so the reader was left to join the two
            on their own. One clause, and it also says where they met it. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink2,
          textAlign:"center",lineHeight:1.6,marginTop:"-0.5rem",marginBottom:"0.9rem"}}>
          {/* The hand-off four lines above already says this is the number
              from Quadratic Equations and that it counted the crossings
              there. What it never says is the WORD, which is the whole
              reason this line exists. */}
          {tr("The discriminant. There it counted crossings; here it counts regions.", "Il discriminante. Lì contava gli attraversamenti; qui conta le regioni.")}
        </div>
        {/* THE THREE CASES ARE EXPLAINED, NOT ASKED. Two of these cards
            used to be three-option pickers: the reader chose "one repeated
            root, no middle" from a list and the card turned into the answer.
            Simone: "non fare le domande per chiedere delle funzioni del
            discriminante, ma spiegale meglio e bene in modo adeguato e
            interessante". A definition is not a thing to be quizzed on, and
            guessing between three phrasings of it teaches nothing.
            So each case says what Δ is doing to the square root, what that
            does to the two answers, and what the line looks like because of
            it. One cause, three consequences, and the reader can check every
            one against the four slides behind them. */}
        <div style={{display:'grid', gap:'0.55rem'}}>
          {[
            { sym:'Δ > 0', col:pal.sage,
              head:tr('two roots, three stretches', 'due radici, tre tratti'),
              why:tr(<>The root of a positive number is a real number, so the ± really does pull the
                two answers apart. Two crossings, and the line is cut into three.</>, <>La radice di un numero positivo è un numero reale, quindi il ± allontana davvero le
                due risposte. Due attraversamenti, e la retta è tagliata in tre.</>) },
            { sym:'Δ = 0', col:pal.sand,
              head:tr('one root, and no middle left', 'una radice, e niente più tratto centrale'),
              why:tr(<>The root of zero is zero, so the ± adds nothing and the two answers land on
                top of each other. The curve touches the axis without going through, so the
                middle stretch has closed up to a single point.</>, <>La radice di zero è zero, quindi il ± non aggiunge niente e le due risposte cadono
                una sull'altra. La curva tocca l'asse senza attraversarlo, quindi il
                tratto centrale si è chiuso in un solo punto.</>) },
            { sym:'Δ < 0', col:pal.warm,
              head:tr('no roots, one stretch for the whole line', 'nessuna radice, un solo tratto per tutta la retta'),
              why:tr(<>There is no real square root of a negative, so there is nothing to add or
                take away and no crossing anywhere. The curve stays on one side of the axis the
                whole way, which makes the answer everything or nothing at all.</>, <>Un numero negativo non ha radice quadrata reale, quindi non c'è niente da aggiungere o
                togliere e nessun attraversamento. La curva resta da una parte dell'asse per tutto
                il percorso, il che rende la risposta tutto oppure niente.</>) },
          ].map(({sym,col,head,why},i)=>(
            <motion.div key={sym} initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}
              transition={{delay:0.2+i*0.1}}
              style={{borderRadius:12, padding:'0.85rem 0.95rem',
                display:'flex', gap:'0.85rem', alignItems:'flex-start',
                border:`2px solid ${col}`, background: dark?`${col}14`:`${col}0a`}}>
              <div style={{flex:'0 0 auto',minWidth:74,textAlign:'center',
                fontFamily:"'DM Mono',monospace", fontSize:'1.35rem', fontWeight:800,
                color:TXT(col, dark),marginTop:'0.1rem'}}>{sym}</div>
              <div style={{minWidth:0,flex:1}}>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:'1.32rem',fontWeight:800,
                  color:pal.ink,lineHeight:1.3,marginBottom:'0.25rem'}}>{head}</div>
                {/* WHAT THE CARD IS ABOUT IS A LINE WITH CUTS IN IT, and
                    all three cards described theirs in words: three
                    stretches, a middle closed to a point, one stretch for
                    the whole line. Thirty pixels of drawing says it before
                    the sentence does. */}
                <svg viewBox="0 0 240 26" role="img" aria-label={tr(`the real line ${i===0?"cut at two roots into three stretches":i===1?"touched at one root, with no middle stretch left":"not cut anywhere, one stretch the whole way"}`, `la retta reale ${i===0?"tagliata in due radici in tre tratti":i===1?"toccata in una radice, senza più tratto centrale":"non tagliata da nessuna parte, un solo tratto per tutta la lunghezza"}`)}
                  style={{width:'100%',maxWidth:260,display:'block',marginBottom:'0.4rem'}}>
                  <line x1="6" y1="13" x2="234" y2="13" stroke={col} strokeWidth="3" strokeLinecap="round"/>
                  {i===0&&[88,152].map(x=>(
                    <circle key={x} cx={x} cy="13" r="6" fill={pal.card} stroke={col} strokeWidth="3"/>
                  ))}
                  {i===1&&<circle cx="120" cy="13" r="6" fill={pal.card} stroke={col} strokeWidth="3"/>}
                </svg>
                <div style={{fontSize:'1.16rem',color:pal.ink2,lineHeight:1.6}}>{why}</div>
              </div>
            </motion.div>
          ))}
        </div>
        {/* A PARAGRAPH SAYING WHAT THE THREE CARDS JUST SAID. Each of them
            opens on exactly this ("the root of a positive number is a real
            number", "the root of zero is zero", "there is no real square
            root of a negative"), so this was the same sentence a fourth
            time, in general terms, after three specific ones. */}
      </motion.div>
      {deltaDone&&<>

      {/* THE THREE CASES ARE NOT A CORRIDOR.
          They used to be three tabs with the second and third padlocked, a
          rail that filled in, a ✓ per card, a pulsing "you are here", a
          "Case 2 of 3" pill, a row of progress pips and, once a case was
          answered, a "Cleared." strip that replaced the question and said
          its own takeaway back. None of that is the lesson. The lesson is
          that each case changes exactly one thing about the one before it,
          and a page read top to bottom already imposes that order without
          locking a door behind the reader or scoring them on the way
          through. So: three cases, laid down the page, each with its
          contrast, its picture and its question, and nothing counting. */}
      {(() => { const idx = 0, cur = CASES[0], g = geom(CASES[0].pos); return (
        <div key={idx} style={{marginBottom:'1.7rem'}}>
          {/* The first case gets its sentence too. It used to open straight
              on a card tagged "Δ < 0, a > 0" in small mono, which is the
              condition written down rather than the condition explained. */}
          {cur.says && (
            <motion.div initial={{opacity:0, y:-6}} animate={{opacity:1, y:0}}
              style={{borderRadius:16, padding:'1.15rem 1.25rem', marginBottom:'0.9rem',
                borderLeft:`6px solid ${cur.accent}`,
                background: dark?`${cur.accent}16`:`${cur.accent}0b`}}>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:'clamp(1.3rem,4.2vw,1.5rem)',
                fontWeight:600,color:pal.ink,lineHeight:1.55}}>{cur.says}</div>
            </motion.div>
          )}
          {/* THE CONTRAST CARD IS NOT DRAWN FOR CASE 0, and it never was:
              `CASES[0]` has no `diff`, so the guard here was always false.
              What sat inside it was `CASES[-1].chip`, which is a read off
              `undefined` and would have thrown the moment anyone gave case 0
              a `diff`. It is the residue of a `CASES.map((cur, idx) =>` that
              was unrolled into three hard-coded blocks, leaving `idx - 1` as
              a literal -1 here while the two later blocks correctly read
              `CASES[0]` and `CASES[1]`. Case 0 has nothing to contrast
              against, so the block is gone rather than guarded. */}
          <ConceptCard accent={cur.accent} dark={dark}
            title={<span style={{fontSize:'1.12rem',letterSpacing:'0.04em',
              color:TXT(cur.accent, dark)}}>{cur.chip}</span>}>
            <div style={{display: 'flex', gap: 24, flexWrap: 'wrap', alignItems: 'center'}}>
              {/* The case's own blurb below says what the curve DOES; only
                  the drawing says where it sits and what it is carrying, so
                  the label gives the shape, the shading that marks the side
                  the whole curve lives on, and the one measurement written
                  into this particular case. */}
              <svg role="img" aria-label={tr(`The curve ${cur.formula.replace("y = ","y equals ").replace(/\u00b2/g," squared").replace(/\u2212/g,"minus ").replace(/\s+/g," ").trim()}, drawn with its axes: ${cur.pic}. The band between the curve and the axis is shaded, which is the side every point of the curve is on.${cur.pos==='bottom'?' The gap at the narrowest point is marked: the closest it ever gets to the axis is 1.':''}${cur.pos==='top'?' The gap at the narrowest point is marked: the closest it ever gets to the axis is minus 1.':''}${cur.pos==='mid'?' The one point of contact is marked on the axis at x = 3.':''}`, `La curva ${cur.formula.replace("y = ","y uguale ").replace(/\u00b2/g," al quadrato").replace(/\u2212/g,"meno ").replace(/\s+/g," ").trim()}, disegnata con i suoi assi: ${cur.pic}. La fascia tra la curva e l'asse è colorata, ed è il lato su cui sta ogni punto della curva.${cur.pos==='bottom'?' La distanza nel punto più stretto è segnata: la curva arriva al massimo a 1 dall\'asse.':''}${cur.pos==='top'?' La distanza nel punto più stretto è segnata: la curva arriva al massimo a meno 1.':''}${cur.pos==='mid'?' L\'unico punto di contatto è segnato sull\'asse in x = 3.':''}`)}
                width="460" height={cur.pos === 'mid' ? 230 : 276}
                viewBox={cur.pos === 'mid' ? "0 -14 640 320" : "0 -14 640 384"}
                style={{flexShrink: 0, maxWidth: '100%'}}>
                <path d={g.shade} fill={cur.accent} opacity={dark ? 0.24 : 0.16}/>

                {/* ── the axes, which are what this slide is actually about ── */}
                {/* y-axis */}
                <line x1={g.yAxisX} y1={-6} x2={g.yAxisX} y2={294}
                  stroke={pal.ink2} strokeWidth="2.5"/>
                <polygon points={`${g.yAxisX},-14 ${g.yAxisX-7},2 ${g.yAxisX+7},2`} fill={pal.ink2}/>
                <text x={g.yAxisX-16} y={16} textAnchor="end" fontSize="36" fontWeight="bold"
                  fontStyle="italic" fontFamily="'DM Mono',monospace" fill={pal.ink2}>y</text>
                {/* No ticks on the y axis. The drawing is a schematic that
                    measures one thing, the gap between the axis and the
                    vertex, and says so with a label on that gap. Ticks
                    would claim a vertical unit for the whole curve, and on
                    any unit that puts the vertex of x² + 1 one tick above
                    the axis, the arms of the drawn path are an order of
                    magnitude below the function they stand for. The one
                    measurement the figure makes is the one it marks. */}
                {/* x-axis: the line the whole case is measured against, so it
                    is the strongest mark here and it says its own name */}
                <line x1={L-34} y1={g.axisY} x2={R+30} y2={g.axisY}
                  stroke={pal.ink} strokeWidth="3.5"/>
                <polygon points={`${R+38},${g.axisY} ${R+22},${g.axisY-7} ${R+22},${g.axisY+7}`} fill={pal.ink}/>
                {[-5,-4,-3,-2,-1,1,2,3,4,5].map(k=>g.yAxisX + k*54).filter(x=>x>L-28&&x<R+22).map(x=>(
                  <line key={`xt${x}`} x1={x} y1={g.axisY-7} x2={x} y2={g.axisY+7}
                    stroke={pal.ink} strokeWidth="2" opacity="0.55"/>
                ))}
                <rect x={L-41} y={g.axisY - (cur.pos === 'top' ? 49 : -5)} width="132" height="46" rx="23"
                  fill={pal.bg2} stroke={pal.ink} strokeWidth="1.5"/>
                <text x={L+25} y={g.axisY - (cur.pos === 'top' ? 18 : -37)} textAnchor="middle"
                  fontSize="35" fontWeight="800" fontFamily="'DM Mono',monospace" fill={pal.ink}>y = 0</text>

                <path d={g.d} fill="none" stroke={cur.accent} strokeWidth="8" strokeLinecap="round"/>

                {cur.pos === 'mid' ? (
                  <>
                    <circle cx={vx} cy={g.axisY} r="10" fill={pal.ink} stroke={pal.card} strokeWidth="3"/>
                    <rect x={vx-72} y={g.axisY+38} width="144" height="48" rx="24" fill={pal.bg2} stroke={pal.bdr}/>
                    <text x={vx} y={g.axisY+71} textAnchor="middle" fontSize="35" fontWeight="800" fontFamily="'DM Mono',monospace" fill={pal.ink}>x = 3</text>
                  </>
                ) : (
                  <>
                    {/* the gap the curve never closes, drawn as a gap */}
                    <line x1={vx} y1={g.axisY} x2={vx} y2={g.vertexY}
                      stroke={cur.accent} strokeWidth="3" strokeDasharray="7,6"/>
                    <line x1={vx-13} y1={g.axisY} x2={vx+13} y2={g.axisY} stroke={cur.accent} strokeWidth="3"/>
                    <line x1={vx-13} y1={g.vertexY} x2={vx+13} y2={g.vertexY} stroke={cur.accent} strokeWidth="3"/>
                    {/* The measurement is captioned UNDER the drawing, in the
                        strip these two cases ask the viewBox for. Beside the
                        drop line it was a 300 by 80 opaque pill lying across
                        the whole right half of the figure, and what it hid
                        was the shaded gap it names, the foot of the drop line
                        and three of the x ticks. A label cannot sit on the
                        one thing it is pointing at. The gap keeps its dashed
                        line and its two end caps, which are what mark it. */}
                    <rect x={L-20} y={314} width={R-L+40} height="52" rx="26"
                      fill={pal.bg2} stroke={cur.accent} strokeWidth="1.5"/>
                    <text x={vx} y={352} textAnchor="middle"
                      fontSize="35" fontWeight="800" fontFamily="'DM Mono',monospace" fill={pal.ink}>
                      {tr("closest it ever gets:", "la più vicina che arriva:")} {cur.pos === 'top' ? '−1' : '1'}
                    </text>
                  </>
                )}
              </svg>
              <div style={{flex: 1, minWidth: 220}}>
                {/* The case's own equation is the hero of this card. */}
                <div style={{fontFamily: "'Fraunces',serif", fontSize: '2.3rem', fontWeight: 700,
                  letterSpacing: '-0.02em', color:TXT(cur.accent, dark), marginBottom: 10, lineHeight: 1.2}}>{cur.formula}</div>
                <div style={{fontSize: '1.2rem', color: pal.ink, lineHeight: 1.7}}>{cur.blurb}</div>
              </div>
            </div>

            {/* Each case carries the reading that makes it obvious instead
                of memorised, on its own bordered strip so it never dissolves
                into the blurb above it. */}
            {cur.deeper && (
              <div style={{marginTop:'1.1rem', padding:'1rem 1.15rem', borderRadius:12,
                borderLeft:`6px solid ${cur.accent}`,
                background: dark?`${cur.accent}14`:`${cur.accent}09`}}>
                {/* This lead carries the best idea on the card, so it is not
                    set smaller than the caption under a graph. */}
                <div style={{display:'flex',alignItems:'center',gap:'0.5rem',marginBottom:'0.4rem'}}>
                  <span style={{fontSize:'1.25rem',lineHeight:1.1}}>💡</span>
                  <span style={{fontFamily:"'Fraunces',serif", fontSize:'1.32rem', fontWeight:800,
                    color:TXT(cur.accent, dark), lineHeight:1.3}}>
                    {cur.deeper.lead}
                  </span>
                </div>
                <div style={{fontSize:'1.2rem', color:pal.ink, lineHeight:1.7}}>{cur.deeper.body}</div>
                {cur.deeper.more && (
                  <div style={{fontSize:'1.2rem', color:pal.ink, lineHeight:1.7,
                    marginTop:'0.65rem', paddingTop:'0.65rem',
                    borderTop:`1.5px solid ${cur.accent}44`}}>{cur.deeper.more}</div>
                )}
              </div>
            )}
          </ConceptCard>

          <div style={{marginTop: 14}}>
            {/* A topic of "Special case" describes nothing, so each case
                names what its question is actually about, and Pi opens with
                the rule or the trap for that specific case instead of a
                generic tease. */}
            <MCQ
              topic={cur.mcq.topic}
              coachTip={cur.mcq.coachTip}
              flavour={cur.mcq.flavour}
              accent={cur.accent}
              q={cur.mcq.q}
              options={cur.mcq.options}
              wrongNotes={cur.mcq.wrongNotes}
              correct={cur.mcq.correct}
              hint={cur.mcq.hint}
              wrongNote={cur.mcq.wrongNote}
              explanation={cur.mcq.explanation}
              takeaway={cur.mcq.takeaway}
              dark={dark}
              onAnswer={(right) => {
                // Only a correct answer closes a case. Firing on any answer
                // at all lets a wrong pick tick the case off and the slide
                // end with a case the learner actually got wrong.
                if (!right) return
                setAnswered(a => { const c = a.slice(); c[0] = true; return c })
              }}
            />
          </div>
        </div>
      ) })()}
      {/* ONE CASE AT A TIME. All three used to be laid down the page at
          once, with their pictures and their questions, so a reader arriving
          at the slide met three arguments and three questions before having
          made a single call. The chapter's whole method is that each case
          changes exactly ONE thing about the one before it, and that only
          lands if the one before it has been settled first. So the next case
          waits for the question on this one to be answered. */}
      {answered[0] && (() => { const idx = 1, cur = CASES[1], g = geom(CASES[1].pos); return (
        <div key={idx} style={{marginBottom:'1.7rem'}}>
          {/* THE TWO CARDS, "= STAYS PUT" AND "≠ MOVES", AND THE "So" STRIP
              UNDER THEM, ARE GONE. Simone: "con questi cosi che fanno
              schifo". They cut one plain idea into three boxes a reader has
              to reassemble. The case says itself, in a sentence, at a size
              that matches how much it matters. */}
          {cur.says && (
            <motion.div initial={{opacity:0, y:-6}} animate={{opacity:1, y:0}} transition={{delay:0.1}}
              style={{borderRadius:16, padding:'1.15rem 1.25rem', marginBottom:'0.9rem',
                borderLeft:`6px solid ${cur.accent}`,
                background: dark?`${cur.accent}16`:`${cur.accent}0b`}}>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:'clamp(1.3rem,4.2vw,1.5rem)',
                fontWeight:600,color:pal.ink,lineHeight:1.55}}>{cur.says}</div>
            </motion.div>
          )}
          <ConceptCard accent={cur.accent} dark={dark}
            title={<span style={{fontSize:'1.12rem',letterSpacing:'0.04em',
              color:TXT(cur.accent, dark)}}>{cur.chip}</span>}>
            <div style={{display: 'flex', gap: 24, flexWrap: 'wrap', alignItems: 'center'}}>
              {/* The case's own blurb below says what the curve DOES; only
                  the drawing says where it sits and what it is carrying, so
                  the label gives the shape, the shading that marks the side
                  the whole curve lives on, and the one measurement written
                  into this particular case. */}
              <svg role="img" aria-label={tr(`The curve ${cur.formula.replace("y = ","y equals ").replace(/\u00b2/g," squared").replace(/\u2212/g,"minus ").replace(/\s+/g," ").trim()}, drawn with its axes: ${cur.pic}. The band between the curve and the axis is shaded, which is the side every point of the curve is on.${cur.pos==='bottom'?' The gap at the narrowest point is marked: the closest it ever gets to the axis is 1.':''}${cur.pos==='top'?' The gap at the narrowest point is marked: the closest it ever gets to the axis is minus 1.':''}${cur.pos==='mid'?' The one point of contact is marked on the axis at x = 3.':''}`, `La curva ${cur.formula.replace("y = ","y uguale ").replace(/\u00b2/g," al quadrato").replace(/\u2212/g,"meno ").replace(/\s+/g," ").trim()}, disegnata con i suoi assi: ${cur.pic}. La fascia tra la curva e l'asse è colorata, ed è il lato su cui sta ogni punto della curva.${cur.pos==='bottom'?' La distanza nel punto più stretto è segnata: la curva arriva al massimo a 1 dall\'asse.':''}${cur.pos==='top'?' La distanza nel punto più stretto è segnata: la curva arriva al massimo a meno 1.':''}${cur.pos==='mid'?' L\'unico punto di contatto è segnato sull\'asse in x = 3.':''}`)}
                width="460" height={cur.pos === 'mid' ? 230 : 276}
                viewBox={cur.pos === 'mid' ? "0 -14 640 320" : "0 -14 640 384"}
                style={{flexShrink: 0, maxWidth: '100%'}}>
                <path d={g.shade} fill={cur.accent} opacity={dark ? 0.24 : 0.16}/>

                {/* ── the axes, which are what this slide is actually about ── */}
                {/* y-axis */}
                <line x1={g.yAxisX} y1={-6} x2={g.yAxisX} y2={294}
                  stroke={pal.ink2} strokeWidth="2.5"/>
                <polygon points={`${g.yAxisX},-14 ${g.yAxisX-7},2 ${g.yAxisX+7},2`} fill={pal.ink2}/>
                <text x={g.yAxisX-16} y={16} textAnchor="end" fontSize="36" fontWeight="bold"
                  fontStyle="italic" fontFamily="'DM Mono',monospace" fill={pal.ink2}>y</text>
                {/* No ticks on the y axis. The drawing is a schematic that
                    measures one thing, the gap between the axis and the
                    vertex, and says so with a label on that gap. Ticks
                    would claim a vertical unit for the whole curve, and on
                    any unit that puts the vertex of x² + 1 one tick above
                    the axis, the arms of the drawn path are an order of
                    magnitude below the function they stand for. The one
                    measurement the figure makes is the one it marks. */}
                {/* x-axis: the line the whole case is measured against, so it
                    is the strongest mark here and it says its own name */}
                <line x1={L-34} y1={g.axisY} x2={R+30} y2={g.axisY}
                  stroke={pal.ink} strokeWidth="3.5"/>
                <polygon points={`${R+38},${g.axisY} ${R+22},${g.axisY-7} ${R+22},${g.axisY+7}`} fill={pal.ink}/>
                {[-5,-4,-3,-2,-1,1,2,3,4,5].map(k=>g.yAxisX + k*54).filter(x=>x>L-28&&x<R+22).map(x=>(
                  <line key={`xt${x}`} x1={x} y1={g.axisY-7} x2={x} y2={g.axisY+7}
                    stroke={pal.ink} strokeWidth="2" opacity="0.55"/>
                ))}
                <rect x={L-41} y={g.axisY - (cur.pos === 'top' ? 49 : -5)} width="132" height="46" rx="23"
                  fill={pal.bg2} stroke={pal.ink} strokeWidth="1.5"/>
                <text x={L+25} y={g.axisY - (cur.pos === 'top' ? 18 : -37)} textAnchor="middle"
                  fontSize="35" fontWeight="800" fontFamily="'DM Mono',monospace" fill={pal.ink}>y = 0</text>

                <path d={g.d} fill="none" stroke={cur.accent} strokeWidth="8" strokeLinecap="round"/>

                {cur.pos === 'mid' ? (
                  <>
                    <circle cx={vx} cy={g.axisY} r="10" fill={pal.ink} stroke={pal.card} strokeWidth="3"/>
                    <rect x={vx-72} y={g.axisY+38} width="144" height="48" rx="24" fill={pal.bg2} stroke={pal.bdr}/>
                    <text x={vx} y={g.axisY+71} textAnchor="middle" fontSize="35" fontWeight="800" fontFamily="'DM Mono',monospace" fill={pal.ink}>x = 3</text>
                  </>
                ) : (
                  <>
                    {/* the gap the curve never closes, drawn as a gap */}
                    <line x1={vx} y1={g.axisY} x2={vx} y2={g.vertexY}
                      stroke={cur.accent} strokeWidth="3" strokeDasharray="7,6"/>
                    <line x1={vx-13} y1={g.axisY} x2={vx+13} y2={g.axisY} stroke={cur.accent} strokeWidth="3"/>
                    <line x1={vx-13} y1={g.vertexY} x2={vx+13} y2={g.vertexY} stroke={cur.accent} strokeWidth="3"/>
                    {/* The measurement is captioned UNDER the drawing, in the
                        strip these two cases ask the viewBox for. Beside the
                        drop line it was a 300 by 80 opaque pill lying across
                        the whole right half of the figure, and what it hid
                        was the shaded gap it names, the foot of the drop line
                        and three of the x ticks. A label cannot sit on the
                        one thing it is pointing at. The gap keeps its dashed
                        line and its two end caps, which are what mark it. */}
                    <rect x={L-20} y={314} width={R-L+40} height="52" rx="26"
                      fill={pal.bg2} stroke={cur.accent} strokeWidth="1.5"/>
                    <text x={vx} y={352} textAnchor="middle"
                      fontSize="35" fontWeight="800" fontFamily="'DM Mono',monospace" fill={pal.ink}>
                      {tr("closest it ever gets:", "la più vicina che arriva:")} {cur.pos === 'top' ? '−1' : '1'}
                    </text>
                  </>
                )}
              </svg>
              <div style={{flex: 1, minWidth: 220}}>
                {/* The case's own equation is the hero of this card. */}
                <div style={{fontFamily: "'Fraunces',serif", fontSize: '2.3rem', fontWeight: 700,
                  letterSpacing: '-0.02em', color:TXT(cur.accent, dark), marginBottom: 10, lineHeight: 1.2}}>{cur.formula}</div>
                <div style={{fontSize: '1.2rem', color: pal.ink, lineHeight: 1.7}}>{cur.blurb}</div>
              </div>
            </div>

            {/* Each case carries the reading that makes it obvious instead
                of memorised, on its own bordered strip so it never dissolves
                into the blurb above it. */}
            {cur.deeper && (
              <div style={{marginTop:'1.1rem', padding:'1rem 1.15rem', borderRadius:12,
                borderLeft:`6px solid ${cur.accent}`,
                background: dark?`${cur.accent}14`:`${cur.accent}09`}}>
                {/* This lead carries the best idea on the card, so it is not
                    set smaller than the caption under a graph. */}
                <div style={{display:'flex',alignItems:'center',gap:'0.5rem',marginBottom:'0.4rem'}}>
                  <span style={{fontSize:'1.25rem',lineHeight:1.1}}>💡</span>
                  <span style={{fontFamily:"'Fraunces',serif", fontSize:'1.32rem', fontWeight:800,
                    color:TXT(cur.accent, dark), lineHeight:1.3}}>
                    {cur.deeper.lead}
                  </span>
                </div>
                <div style={{fontSize:'1.2rem', color:pal.ink, lineHeight:1.7}}>{cur.deeper.body}</div>
              </div>
            )}
          </ConceptCard>

          <div style={{marginTop: 14}}>
            {/* A topic of "Special case" describes nothing, so each case
                names what its question is actually about, and Pi opens with
                the rule or the trap for that specific case instead of a
                generic tease. */}
            <MCQ
              topic={cur.mcq.topic}
              coachTip={cur.mcq.coachTip}
              flavour={cur.mcq.flavour}
              accent={cur.accent}
              q={cur.mcq.q}
              options={cur.mcq.options}
              wrongNotes={cur.mcq.wrongNotes}
              correct={cur.mcq.correct}
              hint={cur.mcq.hint}
              wrongNote={cur.mcq.wrongNote}
              explanation={cur.mcq.explanation}
              takeaway={cur.mcq.takeaway}
              dark={dark}
              onAnswer={(right) => {
                // Only a correct answer closes a case. Firing on any answer
                // at all lets a wrong pick tick the case off and the slide
                // end with a case the learner actually got wrong.
                if (!right) return
                setAnswered(a => { const c = a.slice(); c[1] = true; return c })
              }}
            />
          </div>
        </div>
      ) })()}
      {answered[1] && (() => { const idx = 2, cur = CASES[2], g = geom(CASES[2].pos); return (
        <div key={idx} style={{marginBottom:'1.7rem'}}>
          {/* THE TWO CARDS, "= STAYS PUT" AND "≠ MOVES", AND THE "So" STRIP
              UNDER THEM, ARE GONE. Simone: "con questi cosi che fanno
              schifo". They cut one plain idea into three boxes a reader has
              to reassemble. The case says itself, in a sentence, at a size
              that matches how much it matters. */}
          {cur.says && (
            <motion.div initial={{opacity:0, y:-6}} animate={{opacity:1, y:0}} transition={{delay:0.1}}
              style={{borderRadius:16, padding:'1.15rem 1.25rem', marginBottom:'0.9rem',
                borderLeft:`6px solid ${cur.accent}`,
                background: dark?`${cur.accent}16`:`${cur.accent}0b`}}>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:'clamp(1.3rem,4.2vw,1.5rem)',
                fontWeight:600,color:pal.ink,lineHeight:1.55}}>{cur.says}</div>
            </motion.div>
          )}
          <ConceptCard accent={cur.accent} dark={dark}
            title={<span style={{fontSize:'1.12rem',letterSpacing:'0.04em',
              color:TXT(cur.accent, dark)}}>{cur.chip}</span>}>
            <div style={{display: 'flex', gap: 24, flexWrap: 'wrap', alignItems: 'center'}}>
              {/* The case's own blurb below says what the curve DOES; only
                  the drawing says where it sits and what it is carrying, so
                  the label gives the shape, the shading that marks the side
                  the whole curve lives on, and the one measurement written
                  into this particular case. */}
              <svg role="img" aria-label={tr(`The curve ${cur.formula.replace("y = ","y equals ").replace(/\u00b2/g," squared").replace(/\u2212/g,"minus ").replace(/\s+/g," ").trim()}, drawn with its axes: ${cur.pic}. The band between the curve and the axis is shaded, which is the side every point of the curve is on.${cur.pos==='bottom'?' The gap at the narrowest point is marked: the closest it ever gets to the axis is 1.':''}${cur.pos==='top'?' The gap at the narrowest point is marked: the closest it ever gets to the axis is minus 1.':''}${cur.pos==='mid'?' The one point of contact is marked on the axis at x = 3.':''}`, `La curva ${cur.formula.replace("y = ","y uguale ").replace(/\u00b2/g," al quadrato").replace(/\u2212/g,"meno ").replace(/\s+/g," ").trim()}, disegnata con i suoi assi: ${cur.pic}. La fascia tra la curva e l'asse è colorata, ed è il lato su cui sta ogni punto della curva.${cur.pos==='bottom'?' La distanza nel punto più stretto è segnata: la curva arriva al massimo a 1 dall\'asse.':''}${cur.pos==='top'?' La distanza nel punto più stretto è segnata: la curva arriva al massimo a meno 1.':''}${cur.pos==='mid'?' L\'unico punto di contatto è segnato sull\'asse in x = 3.':''}`)}
                width="460" height={cur.pos === 'mid' ? 230 : 276}
                viewBox={cur.pos === 'mid' ? "0 -14 640 320" : "0 -14 640 384"}
                style={{flexShrink: 0, maxWidth: '100%'}}>
                <path d={g.shade} fill={cur.accent} opacity={dark ? 0.24 : 0.16}/>

                {/* ── the axes, which are what this slide is actually about ── */}
                {/* y-axis */}
                <line x1={g.yAxisX} y1={-6} x2={g.yAxisX} y2={294}
                  stroke={pal.ink2} strokeWidth="2.5"/>
                <polygon points={`${g.yAxisX},-14 ${g.yAxisX-7},2 ${g.yAxisX+7},2`} fill={pal.ink2}/>
                <text x={g.yAxisX-16} y={16} textAnchor="end" fontSize="36" fontWeight="bold"
                  fontStyle="italic" fontFamily="'DM Mono',monospace" fill={pal.ink2}>y</text>
                {/* No ticks on the y axis. The drawing is a schematic that
                    measures one thing, the gap between the axis and the
                    vertex, and says so with a label on that gap. Ticks
                    would claim a vertical unit for the whole curve, and on
                    any unit that puts the vertex of x² + 1 one tick above
                    the axis, the arms of the drawn path are an order of
                    magnitude below the function they stand for. The one
                    measurement the figure makes is the one it marks. */}
                {/* x-axis: the line the whole case is measured against, so it
                    is the strongest mark here and it says its own name */}
                <line x1={L-34} y1={g.axisY} x2={R+30} y2={g.axisY}
                  stroke={pal.ink} strokeWidth="3.5"/>
                <polygon points={`${R+38},${g.axisY} ${R+22},${g.axisY-7} ${R+22},${g.axisY+7}`} fill={pal.ink}/>
                {[-5,-4,-3,-2,-1,1,2,3,4,5].map(k=>g.yAxisX + k*54).filter(x=>x>L-28&&x<R+22).map(x=>(
                  <line key={`xt${x}`} x1={x} y1={g.axisY-7} x2={x} y2={g.axisY+7}
                    stroke={pal.ink} strokeWidth="2" opacity="0.55"/>
                ))}
                <rect x={L-41} y={g.axisY - (cur.pos === 'top' ? 49 : -5)} width="132" height="46" rx="23"
                  fill={pal.bg2} stroke={pal.ink} strokeWidth="1.5"/>
                <text x={L+25} y={g.axisY - (cur.pos === 'top' ? 18 : -37)} textAnchor="middle"
                  fontSize="35" fontWeight="800" fontFamily="'DM Mono',monospace" fill={pal.ink}>y = 0</text>

                <path d={g.d} fill="none" stroke={cur.accent} strokeWidth="8" strokeLinecap="round"/>

                {cur.pos === 'mid' ? (
                  <>
                    <circle cx={vx} cy={g.axisY} r="10" fill={pal.ink} stroke={pal.card} strokeWidth="3"/>
                    <rect x={vx-72} y={g.axisY+38} width="144" height="48" rx="24" fill={pal.bg2} stroke={pal.bdr}/>
                    <text x={vx} y={g.axisY+71} textAnchor="middle" fontSize="35" fontWeight="800" fontFamily="'DM Mono',monospace" fill={pal.ink}>x = 3</text>
                  </>
                ) : (
                  <>
                    {/* the gap the curve never closes, drawn as a gap */}
                    <line x1={vx} y1={g.axisY} x2={vx} y2={g.vertexY}
                      stroke={cur.accent} strokeWidth="3" strokeDasharray="7,6"/>
                    <line x1={vx-13} y1={g.axisY} x2={vx+13} y2={g.axisY} stroke={cur.accent} strokeWidth="3"/>
                    <line x1={vx-13} y1={g.vertexY} x2={vx+13} y2={g.vertexY} stroke={cur.accent} strokeWidth="3"/>
                    {/* The measurement is captioned UNDER the drawing, in the
                        strip these two cases ask the viewBox for. Beside the
                        drop line it was a 300 by 80 opaque pill lying across
                        the whole right half of the figure, and what it hid
                        was the shaded gap it names, the foot of the drop line
                        and three of the x ticks. A label cannot sit on the
                        one thing it is pointing at. The gap keeps its dashed
                        line and its two end caps, which are what mark it. */}
                    <rect x={L-20} y={314} width={R-L+40} height="52" rx="26"
                      fill={pal.bg2} stroke={cur.accent} strokeWidth="1.5"/>
                    <text x={vx} y={352} textAnchor="middle"
                      fontSize="35" fontWeight="800" fontFamily="'DM Mono',monospace" fill={pal.ink}>
                      {tr("closest it ever gets:", "la più vicina che arriva:")} {cur.pos === 'top' ? '−1' : '1'}
                    </text>
                  </>
                )}
              </svg>
              <div style={{flex: 1, minWidth: 220}}>
                {/* The case's own equation is the hero of this card. */}
                <div style={{fontFamily: "'Fraunces',serif", fontSize: '2.3rem', fontWeight: 700,
                  letterSpacing: '-0.02em', color:TXT(cur.accent, dark), marginBottom: 10, lineHeight: 1.2}}>{cur.formula}</div>
                <div style={{fontSize: '1.2rem', color: pal.ink, lineHeight: 1.7}}>{cur.blurb}</div>
              </div>
            </div>

            {/* Each case carries the reading that makes it obvious instead
                of memorised, on its own bordered strip so it never dissolves
                into the blurb above it. */}
            {cur.deeper && (
              <div style={{marginTop:'1.1rem', padding:'1rem 1.15rem', borderRadius:12,
                borderLeft:`6px solid ${cur.accent}`,
                background: dark?`${cur.accent}14`:`${cur.accent}09`}}>
                {/* This lead carries the best idea on the card, so it is not
                    set smaller than the caption under a graph. */}
                <div style={{display:'flex',alignItems:'center',gap:'0.5rem',marginBottom:'0.4rem'}}>
                  <span style={{fontSize:'1.25rem',lineHeight:1.1}}>💡</span>
                  <span style={{fontFamily:"'Fraunces',serif", fontSize:'1.32rem', fontWeight:800,
                    color:TXT(cur.accent, dark), lineHeight:1.3}}>
                    {cur.deeper.lead}
                  </span>
                </div>
                <div style={{fontSize:'1.2rem', color:pal.ink, lineHeight:1.7}}>{cur.deeper.body}</div>
              </div>
            )}
          </ConceptCard>

          <div style={{marginTop: 14}}>
            {/* A topic of "Special case" describes nothing, so each case
                names what its question is actually about, and Pi opens with
                the rule or the trap for that specific case instead of a
                generic tease. */}
            <MCQ
              topic={cur.mcq.topic}
              coachTip={cur.mcq.coachTip}
              flavour={cur.mcq.flavour}
              accent={cur.accent}
              q={cur.mcq.q}
              options={cur.mcq.options}
              wrongNotes={cur.mcq.wrongNotes}
              correct={cur.mcq.correct}
              hint={cur.mcq.hint}
              wrongNote={cur.mcq.wrongNote}
              explanation={cur.mcq.explanation}
              takeaway={cur.mcq.takeaway}
              dark={dark}
              onAnswer={(right) => {
                // Only a correct answer closes a case. Firing on any answer
                // at all lets a wrong pick tick the case off and the slide
                // end with a case the learner actually got wrong.
                if (!right) return
                setAnswered(a => { const c = a.slice(); c[2] = true; return c })
              }}
            />
          </div>
        </div>
      ) })()}

      <AnimatePresence>
        {allAnswered && (
          <motion.div initial={{opacity: 0, y: 8}} animate={{opacity: 1, y: 0}} style={{marginTop: 18}}>
            {/* The three conclusions get a card each at reading size,
                colour matched to the case that taught it, with the
                load-bearing phrase carrying the weight. */}
            <ConceptCard
              title={tr("The pattern", "Lo schema")}
              accent={pal.sand}
              dark={dark}
            >
              <div style={{fontFamily:"'Fraunces',serif", fontSize:'1.45rem', fontWeight:700,
                color:pal.ink, lineHeight:1.45, marginBottom:'0.9rem'}}>
                {tr(<>Once <span style={{color:pal.sandT}}>Δ ≤ 0</span>, there is no “between the roots”
                left to argue about.</>,
                <>Quando <span style={{color:pal.sandT}}>Δ ≤ 0</span>, non resta nessun “tra le radici”
                su cui discutere.</>)}
              </div>
              <div style={{display:'grid', gridTemplateColumns:'repeat(auto-fit,minmax(min(215px, 100%), 1fr))', gap:'0.6rem'}}>
                {[
                  { chip:'Δ < 0,  a > 0', col:pal.sage, head:tr('always positive', 'sempre positiva'),
                    body:tr(<>so <b style={{color:pal.sageT}}>&gt; 0</b> is every real number, and <b>&lt; 0</b> has no solution at all</>, <>quindi <b style={{color:pal.sageT}}>&gt; 0</b> è ogni numero reale, e <b>&lt; 0</b> non ha nessuna soluzione</>) },
                  { chip:'Δ < 0,  a < 0', col:pal.warm, head:tr('always negative', 'sempre negativa'),
                    body:tr(<>so <b style={{color:pal.warmT}}>&lt; 0</b> is every real number, and <b>&gt; 0</b> has no solution at all</>, <>quindi <b style={{color:pal.warmT}}>&lt; 0</b> è ogni numero reale, e <b>&gt; 0</b> non ha nessuna soluzione</>) },
                  { chip:'Δ = 0', col:pal.sand, head:tr('one repeated root', 'una radice doppia'),
                    body:tr(<>a perfect square times a, so it never changes sign: <b style={{color:pal.sandT}}>0</b> at that one point, and a’s own sign everywhere else</>, <>un quadrato perfetto per a, quindi non cambia mai segno: <b style={{color:pal.sandT}}>0</b> in quel punto, e il segno di a ovunque altrove</>) },
                ].map(({chip,col,head,body})=>(
                  <div key={chip} style={{borderRadius:12, padding:'0.9rem 1rem',
                    border:`2px solid ${col}`, background: dark?`${col}14`:`${col}0a`}}>
                    <div style={{fontFamily:"'DM Mono',monospace", fontSize:'1.05rem', fontWeight:800,
                      letterSpacing:'0.05em', color:TXT(col, dark), marginBottom:'0.3rem'}}>{chip}</div>
                    <div style={{fontFamily:"'Fraunces',serif", fontSize:'1.4rem', fontWeight:800,
                      color:pal.ink, lineHeight:1.25, marginBottom:'0.35rem'}}>{head}</div>
                    <div style={{fontSize:'1.15rem', color:pal.ink, lineHeight:1.6}}>{body}</div>
                  </div>
                ))}
              </div>
              <div style={{marginTop:'0.9rem', fontSize:'1.2rem', color:pal.ink, lineHeight:1.7}}>
                {tr(<>Which is why <b style={{color:pal.sandT}}>Δ is the first thing you compute</b>, not the
                last: an empty answer set and an “every real number” answer set both look like
                mistakes if you go hunting for regions that were never there.</>,
                <>Ecco perché <b style={{color:pal.sandT}}>Δ è la prima cosa che calcoli</b>, non
                l'ultima: un insieme di risposte vuoto e uno con “ogni numero reale” sembrano entrambi
                errori se vai a caccia di regioni che non ci sono mai state.</>)}
              </div>
            </ConceptCard>
          </motion.div>
        )}
      </AnimatePresence>

      {allAnswered && <Next dark={dark} onClick={next} label={tr("All of it, in four symbols →", "Tutto quanto, in quattro simboli →")}/>}
      </>}
    </>
  )
}

// ── S5: Interval notation ─────────────────────────────────────────────────────
// A chain of sequential MCQs is banned as a sole teaching vehicle, and so
// is making the student click an exact pixel-precise tick mark on a plain
// number line to register an endpoint, which is a text box in disguise.
// IntervalGame below is the alternative: every choice is a big, generously
// sized, clearly labelled button (pick the structure, between the two points
// or outside both as two rays, then pick each bracket's flavour, excluded
// "( )" against included "[ ]"). The number line still appears, but only as
// a live illustration of what has been picked so far, never as something to
// aim a click at. One lightweight MCQ closes the slide as a final confidence
// check, since an MCQ is fine as an occasional check and never as the whole
// vehicle.
function IneqSlideContent5({dark, next}) {
  const pal = P(dark)
  const [gameFinished, setGameFinished] = useState(false)

  const rules = [
    {sym: '( )', desc: tr('excluded: strict, < or >', 'escluso: stretto, < o >'), accent: pal.warm},
    {sym: '[ ]', desc: tr('included: non-strict, ≤ or ≥', 'incluso: non stretto, ≤ o ≥'), accent: pal.sage},
    {sym: '∞', desc: tr('always round, never “reached”', 'sempre tonda, mai “raggiunto”'), accent: pal.sand},
    {sym: '∪', desc: tr('“or”: glues two pieces together', '“oppure”: incolla due pezzi'), accent: pal.ink},
  ]

  return (
    <>
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:tr("The hardest thing on this slide is not the interval. It is the bracket at each end of it.", "La cosa più difficile di questa slide non è l'intervallo. È la parentesi a ciascuno dei suoi estremi.") },
    ]}/>
      {/* A HEADING THAT NAMES THE TOPIC IS A CONTENTS PAGE, NOT A HEADING.
          Four slides in this chapter opened with a library label where the
          eyebrow right above them already said the same words, and where
          the other two chapters in this course open with a claim worth
          reading on from: "x and y were always just noise", "Your phone
          has no idea what sine is". A heading gets one job, which is to
          make the next screen worth having. */}
      <SectionTitle dark={dark} accent={pal.sand} eyebrow={tr("Interval notation", "Notazione degli intervalli")}>
        {tr(<>A whole answer in four characters,<br/>
        <span style={{color:pal.sandT}}>and one of them is a decision.</span></>, <>Una risposta intera in quattro caratteri,<br/>
        <span style={{color:pal.sandT}}>e uno di loro è una decisione.</span></>)}
      </SectionTitle>

      {/* The translation this slide teaches is shown as the translation, at
          hero size, rather than described inside a sentence that also hands
          out an instruction. */}
      <div style={{display:'flex',alignItems:'center',justifyContent:'center',gap:'1rem',
        flexWrap:'wrap',margin:'6px 0 1rem'}}>
        <span style={{fontFamily:"'Fraunces',serif",fontSize:'2.2rem',fontWeight:700,
          letterSpacing:'-0.02em',color:pal.ink2,lineHeight:1.2}}>−2 &lt; x &lt; 3</span>
        <span style={{fontFamily:"'DM Mono',monospace",fontSize:'1.8rem',color:pal.warmT,fontWeight:800}}>→</span>
        <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontSize:'2.2rem',fontWeight:800,
          color:pal.warmT,lineHeight:1.2}}>(−2, 3)</span>
      </div>
      <p style={{color: pal.ink, fontFamily:"'Fraunces',serif", fontSize: "1.3rem",
        fontWeight: 600, lineHeight: 1.5, margin: '4px 0 14px', textAlign:'center'}}>
        {tr("Same statement, half the ink. Four symbols carry the whole notation.", "Stessa affermazione, metà dell'inchiostro. Quattro simboli reggono tutta la notazione.")}
      </p>

      {/* Each symbol gets its own accent-colored chip so the rules read as
          a palette rather than a wall of small gray text. */}
      <div style={{display: 'flex', flexWrap: 'wrap', gap: '0.7rem', marginBottom: '1.2rem'}}>
        {rules.map(r => (
          <div key={r.sym} style={{ display:'flex', alignItems:'center', gap:'0.6rem',
                background:dark?`${r.accent}14`:`${r.accent}0c`, border:`2px solid ${r.accent}`, borderRadius:12,
                padding:'0.55rem 0.95rem' }}>
            {/* The only ui-monospace in the project. DM Mono has no glyph
                for ∞ or ∪, so those two chips fell back to the system face
                while ( ) and [ ] did not, and four peer chips came out in
                two typefaces. Fraunces, the module's own face, carries all
                four. nowrap keeps "[ ]" from breaking across two lines and
                making one chip taller than its three siblings. */}
            <span style={{fontFamily:"'Fraunces',serif", fontSize:'1.35rem', fontWeight:800,
              whiteSpace:'nowrap', color:TXT(r.accent, dark)}}>{r.sym}</span>
            <span style={{color:pal.ink, fontSize:'1.15rem', fontWeight:600}}>{r.desc}</span>
          </div>
        ))}
      </div>

      {/* Teaching four symbols and stopping makes interval notation read as
          spelling rules. The load-bearing idea is that a bracket is not
          decoration: it is the record of whether the boundary point itself
          belongs to the set, which is the exact place answers go wrong.
          Stating it that way also settles ∞ for good, rather than leaving
          "always round" as a fifth thing to remember. */}
      <div style={{borderRadius:16, padding:'1.15rem 1.3rem', marginBottom:'1.4rem',
        border:`2px solid ${pal.sage}`, background: dark?`${pal.sage}14`:`${pal.sage}0a`}}>
        <div style={{fontFamily:"'Fraunces',serif", fontSize:'1.45rem', fontWeight:700,
          color:pal.ink, lineHeight:1.4, marginBottom:'0.8rem'}}>
          {tr(<>A bracket answers one question:{" "}
          <span style={{color:pal.sageT}}>is the boundary itself in the set?</span></>,
          <>Una parentesi risponde a una domanda:{" "}
          <span style={{color:pal.sageT}}>il confine stesso fa parte dell'insieme?</span></>)}
        </div>
        <div style={{display:'grid', gridTemplateColumns:'repeat(auto-fit,minmax(min(230px, 100%), 1fr))', gap:'0.65rem'}}>
          <div style={{borderRadius:12, padding:'0.85rem 1rem',
            border:`2px solid ${pal.warm}`, background: dark?`${pal.warm}16`:`${pal.warm}0b`}}>
            <div style={{fontFamily:"'DM Mono',monospace", fontSize:'1.6rem', fontWeight:800,
              color:pal.warmT, lineHeight:1.2, marginBottom:'0.25rem'}}>( )  {tr("says no", "dice no")}</div>
            <div style={{fontSize:'1.15rem', color:pal.ink, lineHeight:1.6}}>
              {tr(<>The boundary is <b style={{color:pal.warmT}}>approached</b>, never reached. That is what a
              strict &lt; or &gt; means, and it is also the only honest thing to say about ∞, which is
              not a number and so can never be reached at all.</>,
              <>Al confine ci si <b style={{color:pal.warmT}}>avvicina</b>, senza mai raggiungerlo. È quello che vuol dire un
              &lt; o &gt; stretto, ed è anche l'unica cosa onesta da dire su ∞, che non è
              un numero e quindi non si può mai raggiungere.</>)}
            </div>
          </div>
          <div style={{borderRadius:12, padding:'0.85rem 1rem',
            border:`2px solid ${pal.sage}`, background: dark?`${pal.sage}16`:`${pal.sage}0b`}}>
            <div style={{fontFamily:"'DM Mono',monospace", fontSize:'1.6rem', fontWeight:800,
              color:pal.sageT, lineHeight:1.2, marginBottom:'0.25rem'}}>[ ]  {tr("says yes", "dice sì")}</div>
            <div style={{fontSize:'1.15rem', color:pal.ink, lineHeight:1.6}}>
              {tr(<>The boundary <b style={{color:pal.sageT}}>belongs</b> to the set. Two things have to
              agree for that: the symbol has to be ≤ or ≥, and the expression has to be defined
              there. Both, every time.</>,
              <>Il confine <b style={{color:pal.sageT}}>appartiene</b> all'insieme. Per questo devono
              essere d'accordo due cose: il simbolo deve essere ≤ o ≥, e l'espressione deve essere definita
              lì. Entrambe, ogni volta.</>)}
            </div>
          </div>
        </div>
        {/* TWO RULES ABOUT WHAT STAYS OUT WERE A SEMICOLON APART inside the
            paragraph that states the principle, so the two cases a reader
            has to check on every single answer read as examples rather than
            as the checklist they are. */}
        {/* TWO ROWS AND A CLOSING LINE CAME OUT OF HERE. One row said that
            a root of the denominator stays out whatever the symbol says,
            and the line after it promised that a rational inequality would
            show this. Both reach a slide ahead: the reader has not met a
            rational inequality yet, and the next slide teaches that exact
            rule on its own card, so this was the rule twice and the second
            telling came first. What is left is the one thing this card is
            for, which is that the two ends are settled separately. */}
        <div style={{marginTop:'0.85rem', fontSize:'1.2rem', color:pal.ink, lineHeight:1.7}}>
          {tr(<>Each end is decided <b style={{color:pal.sandT}}>on its own</b>, which is why
          [−2, 3) is perfectly normal rather than a typo, and why (x − 3)² &gt; 0 comes out as
          everything except 3.</>,
          <>Ogni estremo si decide <b style={{color:pal.sandT}}>da solo</b>, ed è per questo che
          [−2, 3) è perfettamente normale e non un errore di battitura, e che (x − 3)² &gt; 0 viene
          tutto tranne 3.</>)}
        </div>
      </div>

      <IntervalGame dark={dark} onFinalAnswer={() => setGameFinished(true)}/>

      {/* AND IT IS AN ASIDE, SO IT WAITS UNTIL THERE IS SOMETHING TO
          WARN ABOUT. It used to stand between the translation and the four
          symbols, which put a warning about reading intervals in front of
          a reader who could not yet write one, and left 2,519px of this
          slide with nothing to touch before the builder. After the
          builder, the reader has just written three intervals of their own
          and the clash is about something they are now holding.

          THE COLLISION NOBODY WARNS ANYBODY ABOUT. (−2, 3) the interval and
          (−2, 3) the point are written with the same two brackets, the same
          comma and the same two numbers, and a reader who has spent a
          chapter plotting points has every reason to read the hero above as
          a coordinate. The slide taught the four symbols and never said
          this, which leaves the reader to discover the clash on their own,
          usually by getting something wrong. It is thirty words, it is true,
          and it is the kind of thing that makes somebody feel they are being
          told the whole story rather than the tidy part of it. */}
      <div style={{borderRadius:12,padding:'0.85rem 1rem',marginBottom:'1.1rem',
        border:`2px dashed ${pal.warm}88`,
        background:dark?`${pal.warm}12`:`${pal.warm}0a`}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:'1.3rem',color:pal.ink,lineHeight:1.72}}>
          {tr(<><b style={{color:pal.warmT}}>And yes, you have seen those brackets before.</b>{" "}
          <span style={{fontFamily:"'DM Mono',monospace",fontWeight:700}}>(−2, 3)</span> is
          written exactly like the point (−2, 3): same brackets, same comma, same two
          numbers. One of them is every number between −2 and 3, the other is a single dot
          on a grid. Mathematics ran out of brackets, and nothing but the context tells them
          apart. Knowing the clash is there is the whole defence against it.</>,
          <><b style={{color:pal.warmT}}>E sì, quelle parentesi le hai già viste.</b>{" "}
          <span style={{fontFamily:"'DM Mono',monospace",fontWeight:700}}>(−2, 3)</span> si
          scrive esattamente come il punto (−2; 3): stesse parentesi, stesso punto e virgola, stessi due
          numeri. Uno è ogni numero tra −2 e 3, l'altro è un solo punto
          su una griglia. La matematica ha finito le parentesi, e solo il contesto li
          distingue. Sapere che lo scontro c'è è tutta la difesa che serve.</>)}
        </div>
      </div>


      {gameFinished && <Next dark={dark} onClick={next} label={tr("A fraction, same chart →", "Una frazione, la stessa tabella →")}/>}
    </>
  )
}

// ── Helpers for IntervalGame ────────────────────────────────────────────────
// A numbered step head, so "1 · shape" in 0.95rem grey mono becomes something
// with a state: the badge ticks over when that step is settled.
// Names the part of the build the reader is looking at. It used to carry a
// numbered bubble that turned into a tick once the part was done, which is
// scoring a two-part task nobody is being scored on. A short rule and the
// name are enough to say what this part is; the build itself already shows
// what has been chosen.
function StepHead({ title, dark, accent }) {
  const pal = P(dark)
  return (
    <div style={{display:'flex',alignItems:'center',gap:'0.6rem',marginBottom:'0.65rem'}}>
      <span aria-hidden="true" style={{width:22,height:4,borderRadius:2,flexShrink:0,
        background:accent}}/>
      <span style={{fontFamily:"'Fraunces',serif",fontSize:'1.24rem',fontWeight:800,
        color:pal.ink,lineHeight:1.25}}>{title}</span>
    </div>
  )
}

// A bar and two rings floating on a grey rule say nothing about WHICH
// numbers, nothing about "region", and unselected they are indistinguishable
// from each other at a glance. Each icon is a small number line of its own
// instead: ticks, a tinted band for the part that belongs to the set,
// white-punched endpoints drawn over the band, arrowheads for the parts that
// run off, a ∪ sitting in the gap when there is one, and the current
// boundary values written underneath.
function ShapeIcon({ kind, col, track, card, dark, pts = [] }) {
  const W = 208, H = 62, y = 26, L = 14, R = W - 14
  const a = 68, b = 146, solo = kind === 'left' ? 140 : 68
  const band = (x1, x2, k) => (
    <rect key={k} x={Math.min(x1,x2)} y={y-9} width={Math.abs(x2-x1)} height={18} rx={9}
      fill={col} opacity={0.22}/>
  )
  const bar = (x1, x2, k) => (
    <line key={k} x1={x1} y1={y} x2={x2} y2={y} stroke={col} strokeWidth={7} strokeLinecap="butt"/>
  )
  const arrowL = (x, k) => <polygon key={k} points={`${x-13},${y} ${x},${y-11} ${x},${y+11}`} fill={col}/>
  const arrowR = (x, k) => <polygon key={k} points={`${x+13},${y} ${x},${y-11} ${x},${y+11}`} fill={col}/>
  const dot = (x, k) => <circle key={k} cx={x} cy={y} r={8} fill={card} stroke={col} strokeWidth={4}/>
  const tick = (x, k) => <line key={k} x1={x} y1={y-6} x2={x} y2={y+6} stroke={track} strokeWidth={2}/>
  const lbl = (x, t, k) => (
    <text key={k} x={x} y={y+30} textAnchor="middle" fontFamily="'DM Mono',monospace"
      fontSize={16} fontWeight="bold" fill={TXT(col, dark)}>{t}</text>
  )
  const P = pts.map(v => fmtN(v))
  // Said out loud, the endpoints go through say() rather than fmtN: the true
  // minus these icons print is a character a reader may be handed as a dash,
  // and "dash 2" is not a number.
  const Q = pts.map(v => say(v, 0))
  // This icon sits inside a button that already reads "Between the two
  // points" or "Ray toward −∞", and the comment at the call site is explicit
  // that the drawing, not the words, is the thing being chosen. Named here,
  // it becomes part of that button's name: the words say what the option is
  // called, the icon says what it looks like on the line, and the reader
  // picks between two pictures the way a sighted reader does.
  const SAID = {
    between: tr(`a single band laid along the line from ${Q[0]} to ${Q[1]}, with a hollow circle at each end`, `una sola fascia stesa sulla retta da ${Q[0]} a ${Q[1]}, con un cerchio vuoto a ciascun estremo`),
    outside: tr(`two bands, one running off the left end of the line as far as ${Q[0]} and one from ${Q[1]} off the right end, the middle left bare, with a union sign between them`, `due fasce, una che esce dall'estremo sinistro della retta fino a ${Q[0]} e una da ${Q[1]} che esce dall'estremo destro, con il centro vuoto e un segno di unione tra di esse`),
    left:    tr(`one band running off the left end of the line, marked minus infinity, up to a hollow circle at ${Q[0]}`, `una fascia che esce dall'estremo sinistro della retta, segnata meno infinito, fino a un cerchio vuoto in ${Q[0]}`),
    right:   tr(`one band from a hollow circle at ${Q[0]} running off the right end of the line, marked plus infinity`, `una fascia da un cerchio vuoto in ${Q[0]} che esce dall'estremo destro della retta, segnata più infinito`),
  }
  return (
    <svg role="img" aria-label={SAID[kind]||""}
      width="100%" height={H} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid meet"
      style={{display:'block'}}>
      <line x1={L} y1={y} x2={R} y2={y} stroke={track} strokeWidth={2.5}/>
      {[30,52,94,120,162,184].map(x => tick(x, `t${x}`))}
      {kind === 'between' && [
        band(a,b,'bd'), bar(a,b,'br'), dot(a,'d1'), dot(b,'d2'),
        lbl(a, P[0], 'l1'), lbl(b, P[1], 'l2'),
      ]}
      {kind === 'outside' && [
        band(L+2,a,'bd1'), bar(L+2,a,'br1'), arrowL(L+2,'ar1'),
        band(b,R-2,'bd2'), bar(b,R-2,'br2'), arrowR(R-2,'ar2'),
        dot(a,'d1'), dot(b,'d2'),
        <text key="u" x={(a+b)/2} y={y+7} textAnchor="middle" fontFamily="'DM Mono',monospace"
          fontSize={21} fontWeight="900" fill={TXT(col, dark)}>∪</text>,
        lbl(a, P[0], 'l1'), lbl(b, P[1], 'l2'),
      ]}
      {kind === 'left' && [
        band(L+2,solo,'bd'), bar(L+2,solo,'br'), arrowL(L+2,'ar'), dot(solo,'d1'),
        lbl(solo, P[0], 'l1'),
        <text key="inf" x={L+6} y={y-16} textAnchor="start" fontFamily="'DM Mono',monospace"
          fontSize={16} fontWeight="bold" fill={TXT(col, dark)}>−∞</text>,
      ]}
      {kind === 'right' && [
        band(solo,R-2,'bd'), bar(solo,R-2,'br'), arrowR(R-2,'ar'), dot(solo,'d1'),
        lbl(solo, P[0], 'l1'),
        <text key="inf" x={R-6} y={y-16} textAnchor="end" fontFamily="'DM Mono',monospace"
          fontSize={16} fontWeight="bold" fill={TXT(col, dark)}>+∞</text>,
      ]}
    </svg>
  )
}

function IntervalGame({ dark, onFinalAnswer }) {
  const tally = useSlideTallies()
  const pal = P(dark)
  // Starting over DELETES the wrong-answer note, so the page gets shorter
  // and the browser clamps the scroll: measured, the reader was dropped
  // 729px with nothing on screen to explain it, which is exactly the kind
  // of unexplained movement this chapter has been hunting. The panel puts
  // itself back at the top of the screen instead, which is where the task
  // they are about to redo lives.
  const panelRef = useRef(null)
  // Decorative-only number line: a fixed illustration that reflects the
  // current picks, never a click target. No coordinate on it is ever tapped.
  const lineMin = -6, lineMax = 6

  // THE FIRST ROUND ASKED FOR THE INTERVAL THE SLIDE HAD JUST PRINTED.
  // The hero at the top of the slide reads −2 < x < 3 → (−2, 3), so the
  // opening build was a copying exercise: scroll up, read the answer off the
  // translation, come back and press it in. Different numbers, same shape
  // and the same pair of round brackets, so the step being taught is
  // untouched and nothing on the page can be copied from.
  const ROUNDS = [
    { kind: 'two', shape: 'between', points: [{x:-4, bracket:'open'}, {x:1, bracket:'open'}],
      prompt: tr(<>Build <b>−4 &lt; x &lt; 1</b>.</>, <>Costruisci <b>−4 &lt; x &lt; 1</b>.</>),
      explain: tr(<>Round brackets on both sides of <strong>(−4, 1)</strong>: neither −4 nor 1 is actually reachable, only approached.</>, <>Parentesi tonde da entrambi i lati di <strong>(−4, 1)</strong>: né −4 né 1 si raggiungono davvero, ci si avvicina soltanto.</>) },
    { kind: 'two', shape: 'between', points: [{x:-2, bracket:'closed'}, {x:3, bracket:'open'}],
      prompt: tr(<>Build <b>−2 ≤ x &lt; 3</b>.</>, <>Costruisci <b>−2 ≤ x &lt; 3</b>.</>),
      explain: <ExFacts dark={dark} accent={pal.sand} items={[
        { term:'−2', read:tr('takes a square bracket, because the ≤ lets the endpoint itself into the set.', 'prende una parentesi quadra, perché il ≤ fa entrare l\'estremo stesso nell\'insieme.') },
        { term:'3', read:tr('takes a round bracket, because the < keeps it out, approached but never reached.', 'prende una parentesi tonda, perché il < lo lascia fuori, avvicinato ma mai raggiunto.') },
      ]}/> },
    { kind: 'one', shape: 'right', points: [{x:3, bracket:'open'}],
      prompt: tr(<>Build <b>x &gt; 3</b>.</>, <>Costruisci <b>x &gt; 3</b>.</>),
      explain: <ExSteps dark={dark} accent={pal.warm} steps={[
        tr(<>One endpoint, so one bracket, and <strong>3</strong> is approached rather than reached, which makes it open.</>, <>Un estremo solo, quindi una parentesi sola, e a <strong>3</strong> ci si avvicina senza raggiungerlo, il che la rende aperta.</>),
        tr(<>The other side never stops, and that is all the <strong>∞</strong> is saying: the line just keeps going.</>, <>L'altro lato non si ferma mai, ed è tutto quello che dice il <strong>∞</strong>: la retta continua e basta.</>),
      ]}/> },
    { kind: 'two', shape: 'outside', points: [{x:-2, bracket:'open'}, {x:3, bracket:'open'}],
      prompt: tr(<>Build <b>x &lt; −2 or x &gt; 3</b>.</>, <>Costruisci <b>x &lt; −2 oppure x &gt; 3</b>.</>),
      explain: <ExFormula dark={dark} accent={pal.sage} formula="(−∞, −2) ∪ (3, ∞)"
        caption={tr(<>Two separate rays, joined by ∪, the symbol that means “either piece counts”.</>, <>Due semirette separate, unite da ∪, il simbolo che vuol dire “vale l'uno o l'altro pezzo”.</>)}/> },
  ]

  const [roundIdx, setRoundIdx] = useState(0)
  // Each round, once built, leaves its inequality and the notation it came
  // out to on the page. Four rounds that erase each other teach one round.
  const [builtRounds, setBuiltRounds] = useState([])
  const [missed, setMissed] = useState(null)
  // structureChoice is 'between' | 'outside' for two-point rounds, or
  // 'left' | 'right' for one-point (ray) rounds, always a big labeled
  // button and never a coordinate. brackets maps each point's x to 'open' |
  // 'closed', again chosen from two big labeled buttons.
  const [structureChoice, setStructureChoice] = useState(null)
  const [brackets, setBrackets] = useState({})
  const [solved, setSolved] = useState(false)
  const [showFinal, setShowFinal] = useState(false)
  // This round's own feedback panel gets the same inline Coach reaction as
  // every other discrete question in the module.
  const [roundReaction, setRoundReaction] = useState("")
  // A WRONG BUILD USED TO SAY NOTHING OUT LOUD. The correct branch played a
  // sound and put Pi on screen with a line; the wrong branch set a note and
  // left it at that, so a reader who got it wrong got no sound, no voice and
  // no sign that anything had been judged at all, and the note itself sits
  // below a tall figure where it is easy to miss. Simone, building [3, ∞)
  // wrong on purpose: "non ha fatto nessun suono, nessun messaggio del coach
  // per correggermi". Both branches now speak.
  const [wrongReaction, setWrongReaction] = useState("")
  // This slide runs four build rounds and then a closing MCQ, all drawing
  // from the SAME pools. A private anti-repeat ref inside the MCQ would not
  // stop it repeating whatever the last build round has just said, so they
  // share one pair.
  const roundReactionRef = useRef(-1)
  const sharedWrongRef = useRef(-1)

  const round = ROUNDS[roundIdx]
  const sortedPoints = [...round.points].sort((a, b) => a.x - b.x)
  const allBracketsSet = round.points.every(p => brackets[p.x])
  const fullyAnswered = !!structureChoice && allBracketsSet
  const showWrong = fullyAnswered && !solved

  function positionFor(x) {
    if (round.kind === 'one') {
      if (structureChoice === 'right') return 'before'
      if (structureChoice === 'left') return 'after'
      return null
    }
    if (!structureChoice) return null
    const isFirst = x === sortedPoints[0].x
    if (structureChoice === 'between') return isFirst ? 'before' : 'after'
    return isFirst ? 'after' : 'before' // 'outside'
  }

  function bracketChars(position) {
    if (position === 'before') return { open: '(', closed: '[' }
    if (position === 'after') return { open: ')', closed: ']' }
    return { open: '?', closed: '?' }
  }

  function chooseStructure(val) {
    if (solved) return
    setStructureChoice(val)
    setBrackets({}) // meaning of each bracket button flips with structure, so clear stale picks
  }

  function chooseBracket(x, val) {
    if (solved || !structureChoice) return
    setBrackets(b => ({ ...b, [x]: val }))
  }

  function resetAttempt() {
    if (solved) return
    setStructureChoice(null)
    setBrackets({})
    setMissed(null)
    setWrongReaction("")
    // The hold re-reads the panel's position every frame, so it does not
    // matter that React has not committed the shorter tree yet when this
    // runs.
    scrollElementToTop(panelRef.current)
  }

  useEffect(() => {
    if (solved) return
    if (!fullyAnswered) return
    const structureOK = structureChoice === round.shape
    const bracketsOK = round.points.every(p => brackets[p.x] === p.bracket)
    tally.mark("round"+roundIdx, structureOK && bracketsOK)
    if (structureOK && bracketsOK) {
      setSolved(true)
      setRoundReaction(randomVariant(MCQ_CORRECT_LINES, roundReactionRef))
      playSound('discover')
    } else {
      // "Not that, try again" sends the reader back to compare four symbols
      // against four symbols with no idea which one to look at. The build
      // has exactly two halves and the check already knows which one failed,
      // so it says so.
      setMissed(structureOK ? "brackets" : bracketsOK ? "shape" : "both")
      setWrongReaction(randomVariant(MCQ_WRONG_LINES, sharedWrongRef))
      playSound('wrong')
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [structureChoice, brackets, fullyAnswered])

  function nextRound() {
    setBuiltRounds(b => [...b, {i:roundIdx, notation:notationOf()}])
    if (roundIdx + 1 < ROUNDS.length) {
      setRoundIdx(i => i + 1)
      setStructureChoice(null); setBrackets({}); setSolved(false); setRoundReaction(""); setMissed(null); setWrongReaction("")
    } else {
      setShowFinal(true)
    }
    // A new round, and the final panel, are both a new TASK rather than a
    // new page of the chapter. The reader has already read everything above
    // this panel, so the panel itself goes to the top of the screen and the
    // chapter header stays where it is.
    scrollElementToTop(panelRef.current)
  }

  function charFor(x, position) {
    const chars = bracketChars(position)
    const b = brackets[x]
    return b === 'closed' ? chars.closed : b === 'open' ? chars.open : '▢'
  }

  // The built notation goes through fmtN, as the rest of the module does. A
  // hyphen here, where every other number on the slide (the prompt, the
  // number line, the option list) carries a true minus, puts "(-2, 3)" and
  // "(−2, 3)" two inches apart in the same monospace, not looking like the
  // same interval.
  function notationOf() {
    if (!structureChoice) return '…'
    if (round.kind === 'one') {
      const x = round.points[0].x
      const pos = positionFor(x)
      const c = charFor(x, pos)
      return pos === 'before' ? `${c}${fmtN(x)}, ∞)` : `(−∞, ${fmtN(x)}${c}`
    }
    const [p1, p2] = sortedPoints
    const pos1 = positionFor(p1.x), pos2 = positionFor(p2.x)
    const c1 = charFor(p1.x, pos1), c2 = charFor(p2.x, pos2)
    if (structureChoice === 'between') return `${c1}${fmtN(p1.x)}, ${fmtN(p2.x)}${c2}`
    return `(−∞, ${fmtN(p1.x)}${c1} ∪ ${c2}${fmtN(p2.x)}, ∞)`
  }

  // The line is an SVG, so the fill is described as segments with their own
  // end caps: a cap of 'arrow' is a ray running off the page.
  const LW = 680, LH = 142, LM = 48, LY = 66
  const lx = v => LM + (v - lineMin) / (lineMax - lineMin) * (LW - 2 * LM)
  function fillSegs() {
    if (!structureChoice) return []
    if (round.kind === 'one') {
      const x = round.points[0].x
      return structureChoice === 'right' ? [[x, lineMax, null, 'arrow']] : [[lineMin, x, 'arrow', null]]
    }
    const [p1, p2] = sortedPoints
    if (structureChoice === 'between') return [[p1.x, p2.x, null, null]]
    return [[lineMin, p1.x, 'arrow', null], [p2.x, lineMax, null, 'arrow']]
  }


  return (
    <>
    {/* Every interval already built, with the notation it came out to. */}
    {builtRounds.length>0&&<div style={{display:"flex",flexDirection:"column",gap:"0.4rem",
      marginBottom:"0.7rem"}}>
      {builtRounds.map(b=>(
        <div key={b.i} style={{display:"flex",flexWrap:"wrap",alignItems:"baseline",
          gap:"0.25rem 0.8rem",padding:"0.5rem 0.8rem",borderRadius:12,
          borderLeft:`4px solid ${pal.sage}`,background:dark?`${pal.sage}12`:`${pal.sage}09`}}>
          <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.5}}>
            {ROUNDS[b.i].prompt}
          </span>
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:800,
            color:pal.sageT,whiteSpace:"nowrap"}}>{b.notation}</span>
        </div>
      ))}
    </div>}
    <div ref={panelRef} style={{ background:pal.bg2, border:`2px solid ${pal.bdr}`, borderRadius:16,
                  padding:'1.7rem 1.7rem', marginBottom:'1.2rem',
                  boxShadow: dark?'0 3px 18px rgba(0,0,0,0.3)':'0 3px 18px rgba(0,0,0,0.07)' }}>
      {/* The takeover is a portal to document.body, so it renders over the
          page wherever it is mounted; it sits inside the card because this
          component returns a single element rather than a fragment. */}
        <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center',
        flexWrap:'wrap', gap:'0.6rem', marginBottom:'1rem' }}>
        <div style={{ display:'flex', alignItems:'center', gap:'0.55rem' }}>
          <motion.span initial={{scale:0,rotate:-20}} animate={{scale:1,rotate:0}}
            transition={{type:'spring',stiffness:380,damping:16}}
            style={{fontSize:'1.4rem',display:'inline-block'}}>🧩</motion.span>
          <span style={{ fontFamily:"'Fraunces',serif", fontSize:'1.42rem', fontWeight:800,
            color:pal.ink, lineHeight:1.2 }}>{tr("Build it", "Costruiscilo")}</span>
        </div>
      </div>

      {!showFinal ? (
        <>
          {/* ONE TASK, NOT TWO. The two decisions below carried a heading
              each, "Pick the shape" and "Pick each bracket", with nothing
              above them saying they were halves of one job, so the slide
              read as two little exercises in a row. Simone asked for the
              shading and the endpoints to be organised as one thing. The
              ask states the whole job once, the two headings below are the
              two halves of it, and one Check closes both. */}
          <div style={{ fontFamily:"'Fraunces',serif", fontSize:'clamp(1.3rem, 5vw, 1.58rem)',
            fontWeight:800, color:pal.ink, lineHeight:1.35, marginBottom:'0.45rem' }}>{round.prompt}</div>
          <div style={{ fontSize:'1.18rem', color:pal.ink, lineHeight:1.6,
            marginBottom:'1rem' }}>
            {tr(<>Two decisions make one answer: <b style={{color:TXT(pal.warmT, dark)}}>which stretch
            of the line</b> is shaded, and <b style={{color:TXT(pal.warmT, dark)}}>what happens
            at each end</b> of it. The line below fills in as you choose, and the notation
            writes itself underneath.</>,
            <>Due decisioni fanno una risposta: <b style={{color:TXT(pal.warmT, dark)}}>quale tratto
            della retta</b> è colorato, e <b style={{color:TXT(pal.warmT, dark)}}>cosa succede
            a ciascun estremo</b>. La retta qui sotto si riempie mentre scegli, e la notazione
            si scrive da sola sotto.</>)}
          </div>

          {/* A real number line, not a flat 9px bar with two tiny dots on
              it: axis, arrowheads, ticks, thick fill, and endpoints that LOOK
              open or closed. Each shape button carries a small drawing of the
              thing it builds instead of a row of characters that happen to
              resemble it. */}
          {/* The notation strip under this line prints what has been built
              in brackets. The line is the same thing as a picture, and the
              two are not the same reading: a reader who has only the
              notation is checking symbols against symbols, which is exactly
              the habit this slide exists to break. So the line reports the
              shape in words, and the open or closed ends, which is where
              every one of the four rounds is won or lost. */}
          <svg role="img" aria-label={(()=>{
              const line=tr(`A number line from ${say(lineMin,0)} to ${say(lineMax,0)}, ticked every unit, with 0 marked and an arrowhead at each end.`, `Una retta numerica da ${say(lineMin,0)} a ${say(lineMax,0)}, con una tacca per ogni unità, lo 0 segnato e una freccia a ciascun estremo.`)
              if(!structureChoice) return `${line} ${tr("Nothing is filled in on it yet.", "Non c'è ancora niente riempito.")}`
              const end=x=>brackets[x]==="closed"?tr(`a solid dot at ${say(x,0)}, so ${say(x,0)} is in`, `un punto pieno in ${say(x,0)}, quindi ${say(x,0)} è dentro`)
                :brackets[x]==="open"?tr(`a hollow dot at ${say(x,0)}, so ${say(x,0)} is out`, `un punto vuoto in ${say(x,0)}, quindi ${say(x,0)} è fuori`)
                :tr(`an undecided end at ${say(x,0)}`, `un estremo non ancora deciso in ${say(x,0)}`)
              const pts=sortedPoints
              const body=round.kind==="one"
                ? (structureChoice==="right"
                    ? tr(`One thick band runs from ${say(pts[0].x,0)} off the right end of the line, with ${end(pts[0].x)}.`, `Una fascia spessa va da ${say(pts[0].x,0)} fuori dall'estremo destro della retta, con ${end(pts[0].x)}.`)
                    : tr(`One thick band runs off the left end of the line as far as ${say(pts[0].x,0)}, with ${end(pts[0].x)}.`, `Una fascia spessa esce dall'estremo sinistro della retta fino a ${say(pts[0].x,0)}, con ${end(pts[0].x)}.`))
                : (structureChoice==="between"
                    ? tr(`One thick band fills the line between ${say(pts[0].x,0)} and ${say(pts[1].x,0)}, with ${end(pts[0].x)}, and ${end(pts[1].x)}.`, `Una fascia spessa riempie la retta tra ${say(pts[0].x,0)} e ${say(pts[1].x,0)}, con ${end(pts[0].x)}, e ${end(pts[1].x)}.`)
                    : tr(`Two thick bands, one off the left end as far as ${say(pts[0].x,0)} and one from ${say(pts[1].x,0)} off the right end, with the stretch between them left bare, with ${end(pts[0].x)}, and ${end(pts[1].x)}.`, `Due fasce spesse, una dall'estremo sinistro fino a ${say(pts[0].x,0)} e una da ${say(pts[1].x,0)} fino all'estremo destro, con il tratto in mezzo vuoto, con ${end(pts[0].x)}, e ${end(pts[1].x)}.`))
              return `${line} ${body}`
            })()}
            viewBox={`0 0 ${LW} ${LH}`} style={{ width:'100%', height:'auto', display:'block',
            marginBottom:'1.25rem' }}>
            <line x1={LM-18} y1={LY} x2={LW-LM+18} y2={LY} stroke={pal.ink2} strokeWidth={3}/>
            <polygon points={`${LM-26},${LY} ${LM-10},${LY-7} ${LM-10},${LY+7}`} fill={pal.ink2}/>
            <polygon points={`${LW-LM+26},${LY} ${LW-LM+10},${LY-7} ${LW-LM+10},${LY+7}`} fill={pal.ink2}/>
            {[-5,-4,-3,-2,-1,0,1,2,3,4,5].map(v=>(
              <line key={`t${v}`} x1={lx(v)} y1={LY-8} x2={lx(v)} y2={LY+8}
                stroke={pal.ink2} strokeWidth={2} opacity={v===0?0.9:0.45}/>
            ))}
            <text x={lx(0)} y={LY+37} textAnchor="middle" fontFamily="'DM Mono',monospace"
              fontSize={40} fontWeight="bold" fill={pal.ink2} opacity={0.75}>0</text>

            {/* what the current picks add up to, drawn thick */}
            {fillSegs().map(([lo,hi,capL,capR],i)=>(
              <g key={`f${i}`}>
                <motion.line initial={{opacity:0}} animate={{opacity:1}}
                  x1={lx(lo)} y1={LY} x2={lx(hi)} y2={LY}
                  stroke={solved ? pal.sage : pal.sand} strokeWidth={13} strokeLinecap="butt"/>
                {capL === 'arrow' && (
                  <polygon points={`${lx(lo)-16},${LY} ${lx(lo)},${LY-11} ${lx(lo)},${LY+11}`}
                    fill={solved ? pal.sage : pal.sand}/>
                )}
                {capR === 'arrow' && (
                  <polygon points={`${lx(hi)+16},${LY} ${lx(hi)},${LY-11} ${lx(hi)},${LY+11}`}
                    fill={solved ? pal.sage : pal.sand}/>
                )}
              </g>
            ))}

            {/* the endpoints: hollow means "approached", filled means "reached" */}
            {round.points.map(p=>{
              const b = brackets[p.x]
              const closed = b === 'closed'
              const col = b ? (solved ? pal.sage : pal.warm) : pal.ink2
              return (
                <g key={p.x}>
                  <motion.circle initial={{r:12}} animate={b ? { r:[17,14] } : { r:12 }} r={12}
                    cx={lx(p.x)} cy={LY}
                    fill={closed ? col : pal.card} stroke={col} strokeWidth={5}/>
                  <text x={lx(p.x)} y={LY+48} textAnchor="middle" fontFamily="'DM Mono',monospace"
                    fontSize={40} fontWeight="bold" fill={b ? TXT(col, dark) : pal.ink}>{fmtN(p.x)}</text>
                  {b && (
                    <text x={lx(p.x)} y={LY-32} textAnchor="middle" fontFamily="'DM Mono',monospace"
                      fontSize={40} fontWeight="bold" letterSpacing="0.06em" fill={TXT(col, dark)}>
                      {closed ? 'INCLUDED' : 'EXCLUDED'}
                    </text>
                  )}
                </g>
              )
            })}
          </svg>

          <StepHead title={tr("1 · Which stretch is shaded", "1 · Quale tratto è colorato")} dark={dark} accent={pal.warm}/>
          <div style={{ display:'flex', gap:'0.8rem', marginBottom:'1.3rem', flexWrap:'wrap' }}>
            {(round.kind === 'two'
              ? [['between',tr('Between the two points', 'Tra i due punti')],['outside',tr('Outside both, joined by ∪', 'Fuori da entrambi, uniti da ∪')]]
              : [['left',tr('Ray towards −∞', 'Semiretta verso −∞')],['right',tr('Ray towards +∞', 'Semiretta verso +∞')]]
            ).map(([key,label])=>{
              const on = structureChoice === key
              return (
                <motion.button key={key}
                  whileHover={!solved ? { scale:1.02, y:-3 } : {}} whileTap={!solved ? { scale:0.97 } : {}}
                  onClick={() => chooseStructure(key)} disabled={solved}
                  style={{ flex:'1 1 220px', padding:'0.9rem 1rem 1rem', borderRadius:16, textAlign:'left',
                    border:`2.5px solid ${on ? pal.warm : pal.bdr}`,
                    background: on ? (dark?`${pal.warm}24`:`${pal.warm}14`) : pal.card,
                    boxShadow: on ? `0 6px 20px ${pal.warm}33` : 'none',
                    cursor: solved?'default':'pointer' }}>
                  <ShapeIcon kind={key} dark={dark} col={on ? pal.warm : pal.ink2} track={pal.bdr}
                    card={pal.card} pts={sortedPoints.map(q => q.x)}/>
                  <div style={{ fontFamily:"'Fraunces',serif", fontSize:'1.16rem', fontWeight:800,
                    color: TXT(on ? pal.warmT : pal.ink, dark), marginTop:6, lineHeight:1.3 }}>{label}</div>
                </motion.button>
              )
            })}
          </div>

          {structureChoice && (
            <>
              <StepHead title={tr("2 · What happens at each end", "2 · Cosa succede a ciascun estremo")} dark={dark} accent={pal.warm}/>
              <div style={{ display:'flex', gap:'0.8rem', marginBottom:'1.3rem', flexWrap:'wrap' }}>
                {round.points.map(p => {
                  const pos = positionFor(p.x)
                  const chars = bracketChars(pos)
                  const chosen = brackets[p.x]
                  return (
                    <div key={p.x} style={{ flex:'1 1 230px', background:pal.card, border:`2px solid ${pal.bdr}`,
                                             borderRadius:16, padding:'0.9rem 1rem 1rem' }}>
                      <div style={{ fontFamily:"'DM Mono',monospace", fontSize:'1.12rem', color:pal.ink,
                                    fontWeight:800, marginBottom:'0.65rem' }}>
                        {tr("boundary at", "confine in")} x = <span style={{color:pal.warmT}}>{fmtN(p.x)}</span>
                      </div>
                      <div style={{ display:'flex', gap:'0.6rem' }}>
                        {[['open', chars.open, tr('excluded', 'escluso'), pal.warm, pal.warmT],
                          ['closed', chars.closed, tr('included', 'incluso'), pal.sage, pal.sageT]].map(([k,ch,word,c,ct])=>{
                          const on = chosen === k
                          return (
                            <motion.button key={k}
                              whileHover={!solved ? { scale:1.05, y:-2 } : {}} whileTap={!solved ? { scale:0.95 } : {}}
                              onClick={() => chooseBracket(p.x, k)} disabled={solved}
                              style={{ flex:1, padding:'0.7rem 0.4rem 0.75rem', borderRadius:12,
                                border:`2.5px solid ${on ? c : pal.bdr}`,
                                background: on ? (dark?`${c}28`:`${c}16`) : pal.bg2,
                                boxShadow: on ? `0 5px 16px ${c}33` : 'none',
                                cursor: solved?'default':'pointer' }}>
                              <div style={{ display:'flex', alignItems:'center', justifyContent:'center', gap:'0.4rem' }}>
                                <span style={{ width:17, height:17, borderRadius:'50%', display:'inline-block',
                                  background: k === 'closed' ? c : 'transparent',
                                  border:`3.5px solid ${c}` }}/>
                                <span style={{ fontFamily:"'DM Mono',monospace", fontSize:'1.85rem',
                                  fontWeight:900, color:TXT(ct, dark), lineHeight:1 }}>{ch}</span>
                              </div>
                              {/* "excluded" and "included" are the entire
                                  content of this decision: the bracket glyph
                                  is the notation and the word is what the
                                  notation MEANS, so the word is not set tiny
                                  beneath a large glyph. */}
                              <div style={{ fontFamily:"'DM Mono',monospace", fontSize:'0.95rem', fontWeight:800,
                                letterSpacing:'0.09em', textTransform:'uppercase',
                                color: TXT(on ? ct : pal.ink2, dark), marginTop:6 }}>{word}</div>
                            </motion.button>
                          )
                        })}
                      </div>
                    </div>
                  )
                })}
              </div>
            </>
          )}

          <div style={{ fontFamily:"'DM Mono',monospace", fontSize:'0.95rem', fontWeight:800,
            letterSpacing:'0.13em', textTransform:'uppercase', color:pal.ink2, marginBottom:'0.35rem' }}>
            {tr("what you have written", "cosa hai scritto")}
          </div>
          <motion.div animate={solved ? { scale:[1.04,1] } : {}}
            style={{ fontFamily:"'DM Mono',monospace", fontSize:'clamp(1.7rem, 7vw, 2.4rem)', fontWeight:900,
                        color: TXT(solved ? pal.sageT : showWrong ? pal.warmT : pal.ink, dark), textAlign:'center',
                        padding:'0.9rem', background:pal.card, border:`3px solid ${solved ? pal.sage : showWrong ? pal.warm : pal.bdr}`,
                        borderRadius:12, transition:'border-color 0.2s',
                        boxShadow: solved ? `0 0 0 5px ${pal.sage}22` : 'none' }}>
            {notationOf()}
          </motion.div>

          {showWrong && (
            <div style={{marginTop:'0.8rem', padding:'0.9rem 1rem', borderRadius:12,
                          background:'rgba(163,45,45,0.12)', border:'2px solid #A32D2D',
                          display:'flex', flexDirection:'column', gap:'0.6rem'}}>
              <Coach mood="wrong" message={wrongReaction || tr('Not that one', 'Non quella')} size={36}
                showBubble autoSpeak dark={dark}/>
              <WrongNote dark={dark}>
                {missed === "shape"
                  ? tr(<>Both brackets are right, so the endpoints are not the problem. The <b>shape</b> is:
                      read the prompt again and ask whether it names one stretch with the answer inside
                      it, or two stretches with the answer outside.</>, <>Entrambe le parentesi sono giuste, quindi il problema non sono gli estremi. È la <b>forma</b>:
                      rileggi la richiesta e chiediti se indica un tratto con la risposta dentro,
                      o due tratti con la risposta fuori.</>)
                  : missed === "brackets"
                  ? tr(<>The shape is right, so you have the pieces in the right places. One of the two{" "}
                      <b>endpoints</b> is wrong: take them one at a time and ask, of that endpoint alone,
                      whether the prompt lets x actually equal it.</>, <>La forma è giusta, quindi i pezzi sono al posto giusto. Uno dei due{" "}
                      <b>estremi</b> è sbagliato: prendili uno alla volta e chiediti, di quell'estremo da solo,
                      se la richiesta permette a x di valere proprio lui.</>)
                  : tr(<>Both halves differ from the prompt. Settle the <b>shape</b> first, one stretch or
                      two, and only then go back to each endpoint and ask whether x is allowed to equal
                      it.</>, <>Entrambe le metà sono diverse dalla richiesta. Decidi prima la <b>forma</b>, un tratto o
                      due, e solo dopo torna a ogni estremo e chiediti se x può valere
                      proprio lui.</>)}
              </WrongNote>
              <motion.button whileHover={{ y:-2, boxShadow:`0 6px 18px ${pal.warm}3a` }}
                whileTap={{ scale:0.96 }} onClick={resetAttempt}
                style={{ marginTop:'0.7rem', padding:'0.6rem 1.25rem', borderRadius:12, border:'none',
                         background:pal.warmF, color:'#fff', fontFamily:'inherit',
                         fontWeight:700, fontSize:'1.08rem', cursor:'pointer' }}>
                {tr("↺ Start this one over", "↺ Ricomincia questo")}
              </motion.button>
            </div>
          )}

          <AnimatePresence>
            {solved && (
              <motion.div initial={{opacity:0, y:8}} animate={{opacity:1, y:0}} style={{marginTop:'1rem'}}>
                <div style={{ padding:'0.9rem 1rem', borderRadius:12, background:'rgba(45,90,78,0.14)',
                              border:`2px solid ${pal.sage}`, marginBottom:'0.8rem',
                              display:'flex', flexDirection:'column', gap:'0.6rem' }}>
                  <Coach mood="correct" message={roundReaction || tr('Correct ✓', 'Giusto ✓')} size={36} showBubble autoSpeak dark={dark}/>
                  <Reasoning dark={dark}>{round.explain}</Reasoning>
                </div>
                {/* IT SAT ON THE LEFT, SMALL, IN THE BODY FACE. Every other
                    control that carries the reader onward in this chapter is
                    centred, set in Fraunces at 1.2rem and lit with the warm
                    fill. This one was none of those, on the slide where it is
                    pressed four times in a row. */}
                <div style={{display:'flex', justifyContent:'center'}}>
                  <motion.button data-hold="" whileHover={{ y:-2, scale:1.02, boxShadow:`0 10px 26px ${pal.warm}55` }} whileTap={{ scale:0.96 }}
                    onClick={nextRound}
                    style={{ background:pal.warmF, border:'none', borderRadius:12,
                             padding:'0.75rem 2rem', color:"#fff", cursor:'pointer',
                             boxShadow:"0 4px 16px rgba(200,96,42,0.28)",
                             fontFamily:"'Fraunces',serif", fontSize:'1.2rem', fontWeight:800 }}>
                    {roundIdx + 1 < ROUNDS.length ? tr('Next interval →', 'Prossimo intervallo →') : tr('Final check →', 'Verifica finale →')}
                  </motion.button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </>
      ) : (
        <motion.div initial={{opacity:0, y:10}} animate={{opacity:1, y:0}}>
          {/* Four build rounds presented as a task to finish demonstrate
              something without saying what, so this says it: every interval
              is a shape plus one independent decision per endpoint, which is
              the reason the notation can express things a sentence
              fumbles. */}
          {/* THIS CARD USED TO SAY THAT THERE IS NO FIFTH CASE, which is
              true and which nobody doubted. Simone: "ti dice solo che i casi
              sono quelli, senza eccezioni, il che è abbastanza ovvio,
              piuttosto potresti dire qualcosa di più interessante." The
              interesting thing about a bracket is that it is worth exactly
              one point, and that one point decides whether an expression is
              defined at all. */}
          <div style={{fontFamily:"'Fraunces',serif", fontSize:'clamp(1.6rem,6.2vw,2rem)',
            fontWeight:800, color:pal.ink, lineHeight:1.25, letterSpacing:'-0.02em',
            marginBottom:'0.5rem'}}>
            {tr(<>One bracket is worth<br/>
            <span style={{color:TXT(pal.sandT, dark)}}>exactly one point.</span></>,
            <>Una parentesi vale<br/>
            <span style={{color:TXT(pal.sandT, dark)}}>esattamente un punto.</span></>)}
          </div>
          <div style={{fontSize:'1.3rem', color:pal.ink, lineHeight:1.75, marginBottom:'0.9rem'}}>
            {tr(<>Four built by hand, and each one was the same two decisions: a shape, and then one
            bracket per end, chosen on its own. The shape is the part everybody watches. The
            brackets are the part that decides problems.</>,
            <>Quattro costruiti a mano, e ognuno erano le stesse due decisioni: una forma, e poi una
            parentesi per estremo, scelta da sola. La forma è la parte che guardano tutti. Le
            parentesi sono la parte che decide i problemi.</>)}
          </div>

          <div style={{display:'grid', gap:'0.55rem', marginBottom:'0.9rem',
            gridTemplateColumns:'repeat(auto-fit,minmax(min(210px, 100%), 1fr))'}}>
            {[[pal.sage, pal.sageT, 'x² ≥ 0', '(−∞, ∞)', tr('every real number, with nothing left out', 'ogni numero reale, senza lasciare fuori niente')],
              ['#A32D2D', '#A32D2D', 'x² > 0', '(−∞, 0) ∪ (0, ∞)', tr('the same line with one single point missing', 'la stessa retta con un solo punto in meno')]
            ].map(([c,ct,ineq,set,note])=>(
              <div key={ineq} style={{minWidth:0, borderRadius:12, padding:'0.8rem 0.85rem',
                border:`2px solid ${c}`, background: dark?`${c}18`:`${c}0c`}}>
                <div style={{fontFamily:"'Fraunces',serif", fontSize:'1.7rem', fontWeight:800,
                  color:TXT(ct, dark), lineHeight:1.2}}>{ineq}</div>
                <div style={{fontFamily:"'DM Mono',monospace", fontSize:'1.18rem', fontWeight:800,
                  color:pal.ink, lineHeight:1.5, overflowWrap:'anywhere'}}>{set}</div>
                <div style={{fontSize:'1.14rem', color:pal.ink, lineHeight:1.55,
                  marginTop:'0.2rem'}}>{note}</div>
              </div>
            ))}
          </div>

          {/* THE 1/x CARD IS GONE. Simone: "voglio che tu la elimini perche
              e inutile e allunga solo il discorso inutilmente." */}
          <p style={{color: pal.ink, fontSize:'1.2rem', lineHeight:1.75, marginBottom:'1rem'}}>
            {tr("All four built by hand. One last check and this one is done:", "Tutti e quattro costruiti a mano. Un'ultima verifica e questa è fatta:")}
          </p>
          {/* onAnswer fires only on a correct pick. Firing on ANY answer
              unlocks Next on a wrong one and lets the slide end on the one
              thing the learner got wrong, and the MCQ stays retryable, so
              gating on a correct pick costs nothing. */}
          <MCQ
            topic={tr("Which bracket goes where", "Quale parentesi va dove")}
            flavour="trap"
            accent={pal.sand}
      // Pi's set-up line removed: Simone, on each of these, that the
      // bubble before a question says nothing the question needs.
            coachTip={tr("Every option here is a real interval that some inequality has as its answer. What they disagree about is the endpoints, and whether the two pieces are joined or run together into one.", "Ogni opzione qui è un vero intervallo che è la risposta di qualche disequazione. Quello su cui non sono d'accordo sono gli estremi, e se i due pezzi sono uniti con ∪ o fusi in uno solo.")}
            correctMsgRef={roundReactionRef}
            wrongMsgRef={sharedWrongRef}
            q={tr(<>Which notation means <b style={{color:pal.sandT}}>x ≤ −2</b> or <b style={{color:pal.sandT}}>x ≥ 3</b>?</>, <>Quale notazione vuol dire <b style={{color:pal.sandT}}>x ≤ −2</b> oppure <b style={{color:pal.sandT}}>x ≥ 3</b>?</>)}
            options={['(−∞, −2] ∪ [3, ∞)', '(−∞, −2) ∪ (3, ∞)', '[−2, 3]']}
            wrongNotes={[
              null,
              tr("The two stretches are right and the brackets are the strict ones. ≤ and ≥ take their endpoints in, so both of those brackets have to close.", "I due tratti sono giusti e le parentesi sono quelle strette. ≤ e ≥ prendono dentro i loro estremi, quindi entrambe quelle parentesi devono essere chiuse."),
              tr("That is the stretch BETWEEN the two numbers, which is exactly the part the word or leaves out.", "Quello è il tratto TRA i due numeri, che è esattamente la parte che la parola oppure lascia fuori."),
            ]}
            correct={0}
            hint={tr("Go to −2 and ask whether the sentence lets x actually equal it, then do the same at 3. Only once both ends are settled should you look at whether an option joins the pieces or runs them together.", "Vai a −2 e chiediti se la frase permette a x di valere proprio −2, poi fai lo stesso con 3. Solo quando entrambi gli estremi sono decisi guarda se un'opzione unisce i pezzi o li fonde.")}
            explanation={<>
              <ExSteps dark={dark} accent={pal.sand} steps={[
                tr(<>≤ and ≥ each include their own endpoint, so both brackets touching <strong>−2</strong> and <strong>3</strong> are square.</>, <>≤ e ≥ includono ciascuno il proprio estremo, quindi entrambe le parentesi che toccano <strong>−2</strong> e <strong>3</strong> sono quadre.</>),
                tr(<>The two pieces never meet, so <strong>∪</strong> joins them instead of one interval swallowing the gap.</>, <>I due pezzi non si incontrano mai, quindi li unisce <strong>∪</strong> invece di un solo intervallo che inghiotte il buco.</>),
                tr(<>The brackets facing ∞ stay round, always.</>, <>Le parentesi verso ∞ restano tonde, sempre.</>),
              ]}/>
            </>}
            takeaway={tr(<>The ∪ and the bracket flavours are decisions about boundary points, so read them off the symbols rather than off the picture.</>, <>Il ∪ e il tipo di parentesi sono decisioni sui punti di confine, quindi leggili dai simboli invece che dal disegno.</>)}
            dark={dark}
            wrongNote={tr("Take the two endpoints one at a time. x ≤ −2 names −2 out loud, so the bracket at −2 has to include it, and x ≥ 3 does the same at 3. Then ask whether anything at all sits between them.", "Prendi i due estremi uno alla volta. x ≤ −2 nomina −2 ad alta voce, quindi la parentesi in −2 deve includerlo, e x ≥ 3 fa lo stesso con 3. Poi chiediti se c'è qualcosa tra di essi.")}
            onAnswer={(right) => { if (right) onFinalAnswer?.() }}
    />
        </motion.div>
      )}
    </div>
    </>
  )
}

// ── The sign chart, and the width it has to survive ──────────────────────────
// Three identical little quiz cards in a row is not a lesson about a
// fraction, it is one widget printed three times and it explains nothing.
// What this idea has is a picture, the sign chart: two coloured rows, one per
// factor, stacked over a third row that is their quotient, on ONE line, with
// the two critical points cutting down through every row.
//
// Drawn that way the lesson is visible rather than asserted. The learner
// fills the bottom row, and the two cells needed to fill it sit directly
// above the one being filled, so the move being practised is "combine these
// two signs", which is the whole content of the slide, instead of "do this
// division". Every answer earns a sentence about THAT column. The rows keep
// the green and terracotta split of the numerator and denominator cards above
// them, so on this slide a colour means one thing wherever it appears.
//
// Four details are load-bearing rather than decorative: the two critical
// points own their column rule in their own colour instead of a grey dash,
// the answer row is separated by a full-width rule so it reads as the
// conclusion rather than a third row of the same kind, every cell carries the
// word as well as the glyph, and pointing at a gap lights up the two cells
// above it, which is the gesture the whole chart exists to teach.
//
// Below the breakpoint the chart stops being a grid and becomes three stacked
// cards, one per ROW, numerator, denominator and the fraction, each holding
// its three regions as full-width lines. Same three cells to fill, same
// tap-to-open, same "(−)/(−)" readout of the two signs being combined, same
// highlight lighting up the numerator and denominator lines of the open
// region. Only the axis changes: a phone has one, and the chart runs along
// it. Nothing scrolls sideways and nothing is under 1rem.
//
// A 452px-wide grid inside an `overflowX:auto` box does not answer the
// problem, because a chart that has to be dragged is a chart that does not
// fit, and trimming columns cannot close the gap either: the slide shell
// spends 4.8rem on its own padding and this card another 2.3rem, so 452px of
// grid needs roughly 570px of window and a phone has 390. The breakpoint is
// 640px rather than 500 for that same arithmetic, leaving room for the app's
// own gutter on top of the 570 the grid actually needs.
const CHART_STACK_Q = "(max-width: 639.98px)"
function useStackedChart() {
  const [on, setOn] = useState(() =>
    typeof window !== "undefined" && !!window.matchMedia && window.matchMedia(CHART_STACK_Q).matches)
  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return
    const mq = window.matchMedia(CHART_STACK_Q)
    const onChange = (e) => setOn(e.matches)
    setOn(mq.matches)
    // Safari before 14 has only the older addListener, and an effect that
    // throws here takes the whole chapter down on those phones.
    if (mq.addEventListener) mq.addEventListener("change", onChange); else mq.addListener(onChange)
    return () => { if (mq.removeEventListener) mq.removeEventListener("change", onChange); else mq.removeListener(onChange) }
  }, [])
  return on
}

function SignChartBuild({ dark, pal, onComplete }) {
  const tally = useSlideTallies()
  const POS = pal.sage, NEG = pal.warm
  const POST = pal.sageT, NEGT = pal.warmT

  const REG = [
    { key:"L", label:"x < −2", num:"neg", den:"neg", q:"pos",
      why:tr(<>Below <b>−2</b> both parts are negative, and a negative divided by a negative
        cancels <i>both</i> minus signs at once. Positive across the whole stretch.</>, <>Sotto <b>−2</b> entrambe le parti sono negative, e un negativo diviso un negativo
        cancella <i>entrambi</i> i segni meno in un colpo. Positivo su tutto il tratto.</>) },
    { key:"M", label:"−2 < x < 1", num:"neg", den:"pos", q:"neg",
      why:tr(<>Past <b>−2</b> the denominator has turned positive, but the numerator has not
        reached its own zero yet. Exactly one minus sign survives, so the fraction is negative.</>, <>Dopo <b>−2</b> il denominatore è diventato positivo, ma il numeratore non ha ancora
        raggiunto il suo zero. Sopravvive esattamente un segno meno, quindi la frazione è negativa.</>) },
    { key:"R", label:"x > 1", num:"pos", den:"pos", q:"pos",
      why:tr(<>Beyond <b>1</b> nothing is negative any more, so there is nothing left that could
        turn the quotient negative. Positive all the way out.</>, <>Oltre <b>1</b> non c'è più niente di negativo, quindi non resta niente che possa
        rendere negativo il quoziente. Positivo fino in fondo.</>) },
  ]

  const [ans, setAns]   = useState({})
  const [slip, setSlip] = useState({})
  const [open, setOpen] = useState(null)
  const [hot, setHot]   = useState(null)
  const stacked = useStackedChart()
  const firedRef = useRef(false)
  const done = REG.every(r => ans[r.key] === r.q)

  useEffect(() => {
    if (done && !firedRef.current) { firedRef.current = true; onComplete() }
  }, [done, onComplete])

  const c  = s => (s === "pos" ? POS : NEG)
  const cT = s => (s === "pos" ? POST : NEGT)
  const g  = s => (s === "pos" ? "+" : "−")
  const w  = s => (s === "pos" ? tr("positive", "positivo") : tr("negative", "negativo"))

  function pick(key, s) {
    const r = REG.find(x => x.key === key)
    if (ans[key] === r.q) return
    tally.mark("cell"+key, s === r.q)
    if (s === r.q) {
      playSound("discover")
      setAns(a => ({ ...a, [key]: s })); setOpen(null); setHot(null)
    } else {
      playSound("wrong")
      setSlip(sl => ({ ...sl, [key]: true }))
    }
  }

  // A chart sized to look generous and then allowed to scroll sideways is
  // the same as a chart that does not fit, with its right-hand part cut off.
  // The fixed columns are trimmed to what their content actually needs and
  // the cells are free to shrink, so the whole chart lands inside the slide.
  const GRID = "minmax(min(104px, 100%),138px) 1fr 38px 1fr 38px 1fr"
  // the two critical points own their rule, in their own colour, all the way
  // down the chart: a grey dash says "column break", this says "this is where
  // x + 2 dies" and "this is where x − 1 is zero".
  const guide = (k, col) => (
    <div key={k} style={{display:"flex",justifyContent:"center"}}>
      <div style={{width:0,borderLeft:`2.5px dashed ${col}`,opacity:0.55,height:"100%"}}/>
    </div>
  )
  const rowLabel = (eyebrow, text, col, stacked) => (
    <div style={{display:"flex",flexDirection:"column",justifyContent:"center",
      paddingRight:"0.7rem",borderRight:`2px solid ${pal.bdr}`}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
        letterSpacing:"0.12em",textTransform:"uppercase",color:pal.ink2,marginBottom:"0.22rem"}}>{eyebrow}</div>
      {/* THE QUOTIENT ROW IS THE ROW THE CHART EXISTS FOR, and it used to be
          the smallest type on it: "(x−1)/(x+2)" is eleven characters in a
          column sized for five, so it was dropped to 1.06rem while the two
          rows feeding it kept 1.5rem. Stacked over a rule it is five
          characters wide, fits the column at full size, and reads as the
          fraction it is. */}
      {stacked
        ? <div style={{display:"inline-flex",flexDirection:"column",alignItems:"center",
            fontFamily:"'DM Mono',monospace",fontSize:"1.4rem",fontWeight:800,
            color:TXT(col, dark),lineHeight:1.18}}>
            <span>{text[0]}</span>
            <span style={{alignSelf:"stretch",height:2,background:TXT(col, dark),
              borderRadius:1,margin:"0.14rem 0"}}/>
            <span>{text[1]}</span>
          </div>
        : <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.5rem",
            fontWeight:800,color:TXT(col, dark),lineHeight:1.2,wordBreak:"break-word"}}>{text}</div>}
    </div>
  )
  const factorCell = (s, i, rowKey) => {
    const isHot = hot === REG[i].key || open === REG[i].key
    return (
      <motion.div key={`${rowKey}${i}`}
        initial={{opacity:0,scale:0.9}} animate={{opacity:1,scale:1}}
        transition={{delay:0.15 + i*0.08 + (rowKey === "d" ? 0.3 : 0)}}
        style={{margin:"4px 4px",borderRadius:12,minHeight:54,
          display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",gap:"0.05rem",
          border:`${isHot ? 3 : 2}px solid ${c(s)}`,
          background: dark ? `${c(s)}${isHot ? "33" : "1f"}` : `${c(s)}${isHot ? "24" : "12"}`,
          boxShadow: isHot ? `0 0 0 4px ${c(s)}2e` : "none",
          transition:"box-shadow 0.18s, background 0.18s, border-width 0.18s"}}>
        <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.5rem",fontWeight:900,
          color:TXT(cT(s), dark),lineHeight:1}}>{g(s)}</span>
        {/* This word is not chrome: it is the reading of the cell, the
            thing a learner checks an answer against, so it is set at a size
            that can be read without leaning in, not at ten physical
            pixels. */}
        <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
          letterSpacing:"0.04em",textTransform:"uppercase",color:TXT(cT(s), dark)}}>{w(s)}</span>
      </motion.div>
    )
  }

  // The phone shape. One card per row of the chart; the three regions are
  // lines inside it, laid out along the only axis a phone has.
  const stackCard = ({ eyebrow, text, textCol, edge, tint, strong, rows }) => (
    <div style={{borderRadius:16,border:`2px solid ${edge}`,overflow:"hidden",
      background: dark ? `${tint}0d` : `${tint}06`}}>
      <div style={{display:"flex",alignItems:"baseline",gap:"0.55rem",flexWrap:"wrap",
        padding:"0.65rem 0.75rem",borderBottom:`2px solid ${edge}`,
        background: dark ? `${tint}18` : `${tint}0e`}}>
        <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:800,
          letterSpacing:"0.1em",textTransform:"uppercase",color:pal.ink2}}>{eyebrow}</span>
        <span style={{fontFamily:"'DM Mono',monospace",fontSize: strong ? "1.2rem" : "1.5rem",
          fontWeight:800,color:TXT(textCol, dark),lineHeight:1.2,wordBreak:"break-word"}}>{text}</span>
      </div>
      <div style={{padding:"0.45rem"}}>{rows}</div>
    </div>
  )

  // The same cell as factorCell, turned on its side: the region owns the left,
  // the sign the right, and it lights up exactly when its grid twin would.
  const stackFactorRow = (s, i, rowKey) => {
    const isHot = hot === REG[i].key || open === REG[i].key
    return (
      <motion.div key={`${rowKey}s${i}`}
        initial={{opacity:0,y:5}} animate={{opacity:1,y:0}}
        transition={{delay:0.15 + i*0.08 + (rowKey === "d" ? 0.3 : 0)}}
        style={{display:"flex",alignItems:"center",justifyContent:"space-between",
          gap:"0.5rem",flexWrap:"wrap",margin:"0.3rem 0",padding:"0.5rem 0.65rem",
          borderRadius:12,minHeight:48,
          border:`${isHot ? 3 : 2}px solid ${c(s)}`,
          background: dark ? `${c(s)}${isHot ? "33" : "1f"}` : `${c(s)}${isHot ? "24" : "12"}`,
          boxShadow: isHot ? `0 0 0 4px ${c(s)}2e` : "none",
          transition:"box-shadow 0.18s, background 0.18s, border-width 0.18s"}}>
        <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:800,
          color:pal.ink,lineHeight:1.3}}>{REG[i].label}</span>
        <span style={{display:"flex",alignItems:"baseline",gap:"0.38rem"}}>
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.5rem",fontWeight:900,
            color:TXT(cT(s), dark),lineHeight:1}}>{g(s)}</span>
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:800,
            letterSpacing:"0.04em",textTransform:"uppercase",color:TXT(cT(s), dark)}}>{w(s)}</span>
        </span>
      </motion.div>
    )
  }

  // The cell being built. In the grid the two signs you combine sit physically
  // above this one; stacked they cannot, so the readout carries them
  // instead, each half tinted to the card it came from, so the gesture
  // "these two decide this one" survives the loss of the column.
  const stackAnswerRow = (r, i) => {
    const a = ans[r.key]
    const solvedCell = a === r.q
    const isOpen = open === r.key
    return (
      <div key={`sa${r.key}`} style={{margin:"0.35rem 0",padding:"0.6rem 0.65rem",borderRadius:12,
        border:`3px ${solvedCell ? "solid" : "dashed"} ${solvedCell ? c(a) : pal.ink2}`,
        background: solvedCell ? (dark ? `${c(a)}26` : `${c(a)}16`) : (dark?"rgba(255,255,255,0.035)":"rgba(0,0,0,0.022)"),
        boxShadow: solvedCell ? `0 4px 16px ${c(a)}2e` : "none",
        transition:"border-color 0.2s, background 0.2s"}}>

        <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",
          gap:"0.45rem",flexWrap:"wrap",marginBottom:"0.5rem"}}>
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:800,
            padding:"0.16rem 0.5rem",borderRadius:999,
            border:`1.5px solid ${done ? (r.q === "pos" ? POS : pal.bdr) : pal.bdr}`,
            color: TXT(done ? (r.q === "pos" ? POST : pal.ink2) : pal.ink, dark),
            background: done && r.q === "pos" ? (dark ? `${POS}1c` : `${POS}0f`) : "transparent"}}>
            {r.label}
          </span>
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:800,color:pal.ink2}}>
            (<span style={{color:TXT(cT(r.num), dark)}}>{g(r.num)}</span>)/(<span style={{color:TXT(cT(r.den), dark)}}>{g(r.den)}</span>)
          </span>
        </div>

        {solvedCell ? (
          <motion.div initial={{opacity:0,scale:0.85}} animate={{opacity:1,scale:1}}
            transition={{type:"spring",stiffness:360,damping:18}}
            style={{display:"flex",alignItems:"center",justifyContent:"center",
              gap:"0.5rem",minHeight:46}}>
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.85rem",fontWeight:900,
              color:TXT(cT(a), dark),lineHeight:1}}>{g(a)}</span>
            <span style={{fontFamily:"'DM Mono',monospace",fontWeight:800,fontSize:"1.12rem",
              letterSpacing:"0.04em",textTransform:"uppercase",color:TXT(cT(a), dark)}}>{w(a)}</span>
          </motion.div>
        ) : isOpen ? (
          /* THREE ROWS, THREE IDENTICAL PAIRS. The interval this row is
             about is printed in the pill at its head, which is the whole
             question; by tab alone the three rows were six buttons with two
             names between them. The pair takes the interval as its name,
             and so does the call button below. */
          <div role="group" aria-label={tr(`the sign on ${r.label}`, `il segno su ${r.label}`)}
            style={{display:"flex",gap:"0.5rem"}}>
            {["neg","pos"].map(s => (
              <motion.button key={s} onClick={() => pick(r.key, s)}
                whileHover={{y:-2}} whileTap={{scale:0.95}}
                animate={slip[r.key] ? {x:[0,-4,4,-3,3,0]} : {x:0}} transition={{duration:0.32}}
                style={{flex:1,minHeight:52,padding:"0.6rem 0.2rem",borderRadius:12,cursor:"pointer",
                  border:`2.5px solid ${c(s)}`,background: dark?`${c(s)}1e`:`${c(s)}10`,
                  color:TXT(cT(s), dark),fontFamily:"'DM Mono',monospace",fontSize:"1.4rem",fontWeight:900,
                  lineHeight:1}}>
                {g(s)}
              </motion.button>
            ))}
          </div>
        ) : (
          <motion.button onClick={() => setOpen(r.key)}
            aria-label={tr(`call the sign on ${r.label}`, `scegli il segno su ${r.label}`)}
            onMouseEnter={() => setHot(r.key)} onMouseLeave={() => setHot(h => h === r.key ? null : h)}
            onFocus={() => setHot(r.key)} onBlur={() => setHot(h => h === r.key ? null : h)}
            whileHover={{y:-2}} whileTap={{scale:0.97}}
            style={{width:"100%",minHeight:52,borderRadius:12,border:"none",background:"transparent",
              cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center",
              gap:"0.5rem",flexWrap:"wrap",fontFamily:"inherit",padding:"0.3rem"}}>
            <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",fontWeight:900,
              color:pal.ink,lineHeight:1}}>?</span>
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:800,
              letterSpacing:"0.04em",textTransform:"uppercase",color:pal.warmT}}>{tr("tap to call it", "tocca per sceglierlo")}</span>
          </motion.button>
        )}

        {done && (
          <div style={{marginTop:"0.55rem"}}>
            <motion.div initial={{opacity:0,scaleX:0.4}} animate={{opacity:1,scaleX:1}}
              transition={{delay:0.15+i*0.1}}
              style={{height:8,borderRadius:2,background: r.q === "pos" ? POS : pal.bdr}}/>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:800,
              letterSpacing:"0.1em",textTransform:"uppercase",marginTop:"0.3rem",textAlign:"center",
              color: TXT(r.q === "pos" ? POST : pal.ink2, dark)}}>
              {r.q === "pos" ? tr("in the answer", "nella risposta") : tr("not in it", "fuori")}
            </div>
          </div>
        )}
      </div>
    )
  }

  // The two critical points. In the grid they sit on top of their own dashed
  // rules; with no columns left to rule, they say in words what the rule
  // says by position, which is where x + 2 dies and where x − 1 is zero.
  const STACK_POINTS = [
    { n:"−2", col:NEG, colT:NEGT, hole:true,  note:"x + 2 = 0" },
    { n:"1",  col:POS, colT:POST, hole:false, note:"x − 1 = 0" },
  ]

  const stackView = (
    <div style={{display:"flex",flexDirection:"column",gap:"0.85rem"}}>
      <div style={{display:"flex",flexWrap:"wrap",gap:"0.5rem"}}>
        {STACK_POINTS.map(p => (
          // The two spans inside hold their own line each, so at 320 the
          // card could not shrink under 275 against 256 of room and pushed
          // the page sideways. Letting the card's own row wrap drops the
          // because-clause onto a second line there and changes nothing at
          // any width where both already fitted.
          <div key={p.n} style={{flex:"1 1 150px",minWidth:0,display:"flex",flexWrap:"wrap",
            alignItems:"center",gap:"0.5rem",
            padding:"0.5rem 0.6rem",borderRadius:12,border:`2px solid ${p.col}`,
            background: dark ? `${p.col}14` : `${p.col}0a`}}>
            <span style={{width:29,height:29,flexShrink:0,borderRadius:"50%",
              border:`3px solid ${p.col}`,background: p.hole ? pal.card : p.col,
              display:"flex",alignItems:"center",justifyContent:"center",
              fontSize:"1.12rem",fontWeight:900,color:TXT(p.colT, dark),lineHeight:1}}>{p.hole ? "⊘" : ""}</span>
            {/* "x =" in front, and the source equation set apart as a
                because-clause. Printed as a bare "−2" beside a bare
                "x + 2 = 0" the pair read as one equation, −2x + 2 = 0,
                whose root is 1, which is the other critical point on the
                same screen. */}
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:800,
              color:TXT(p.colT, dark),lineHeight:1,whiteSpace:"nowrap"}}>x = {p.n}</span>
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700,
              color:pal.ink2,lineHeight:1.3,whiteSpace:"nowrap"}}>{tr("from", "da")} {p.note}</span>
          </div>
        ))}
      </div>

      {stackCard({ eyebrow:tr("numerator", "numeratore"), text:"x − 1", textCol:POST, edge:POS, tint:POS,
        rows: REG.map((r,i) => stackFactorRow(r.num, i, "n")) })}
      {stackCard({ eyebrow:tr("denominator", "denominatore"), text:"x + 2", textCol:NEGT, edge:NEG, tint:NEG,
        rows: REG.map((r,i) => stackFactorRow(r.den, i, "d")) })}

      <div style={{height:0,borderTop:`2px solid ${pal.bdr}`,margin:"0.15rem 0"}}/>

      {stackCard({ eyebrow:tr("the fraction", "la frazione"), text:"(x−1)/(x+2)", textCol:pal.ink, edge:pal.ink2,
        tint:pal.ink2, strong:true, rows: REG.map((r,i) => stackAnswerRow(r, i)) })}
    </div>
  )

  return (
    <div className="kaus-cardx" style={{borderRadius:20,border:`2px solid ${pal.bdr}`,background:pal.card,
      padding:"1.25rem 1.15rem 1.35rem",marginBottom:"1.2rem",
      boxShadow: dark?"0 6px 28px rgba(0,0,0,0.3)":"0 6px 28px rgba(0,0,0,0.07)"}}>

      <div style={{display:"flex",alignItems:"baseline",justifyContent:"space-between",
        flexWrap:"wrap",gap:"0.5rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.55rem, 6vw, 1.95rem)",
          fontWeight:800,color:pal.ink,lineHeight:1.25}}>
          {done ? tr("The chart is finished.", "La tabella è completa.") : tr("Two rows are given. The third is yours.", "Due righe sono date. La terza è tua.")}
        </div>
      </div>
      {/* "above a gap" and "columns" describe the grid, and below the
          breakpoint there are neither, so an instruction using them tells a
          phone reader to look at something that is not on the screen. Same
          sentence, named for the shape actually on screen. */}
      <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.65,marginTop:"0.3rem",marginBottom:"1.15rem"}}>
        {done
          ? (stacked
              ? tr("Nothing here was divided. Two rows of signs decided every region.", "Qui non si è diviso niente. Due righe di segni hanno deciso ogni regione.")
              : tr("Nothing here was divided. Two columns of signs decided every region.", "Qui non si è diviso niente. Due colonne di segni hanno deciso ogni regione."))
          : (stacked
              ? tr("Each factor changes sign once, at its own critical point. Take a region, read its sign in the two cards below, and combine them.", "Ogni fattore cambia segno una volta sola, nel suo punto critico. Prendi una regione, leggi il suo segno nelle due schede qui sotto e combinali.")
              : tr("Each factor changes sign once, at its own critical point. Read the two cells above a gap and combine them.", "Ogni fattore cambia segno una volta sola, nel suo punto critico. Leggi le due celle sopra uno spazio e combinale."))}
      </div>

      {/* Below 640px the grid cannot fit and the scroller cuts the
          right-hand region off, so the stacked cards take over entirely.
          Above it the grid is unchanged. */}
      {stacked ? stackView : (
      <div style={{overflowX:"auto",paddingBottom:"0.25rem"}}>
        <div style={{minWidth:452,display:"grid",gridTemplateColumns:GRID,alignItems:"stretch"}}>

          {/* the two critical points, sitting on their own rules */}
          <div style={{borderRight:`2px solid ${pal.bdr}`}}/>
          <div/>
          <div style={{display:"flex",flexDirection:"column",alignItems:"center",
            justifyContent:"flex-end",paddingBottom:5,gap:1}}>
            <div style={{width:29,height:29,borderRadius:"50%",border:`3px solid ${NEG}`,
              background:pal.card,display:"flex",alignItems:"center",justifyContent:"center",
              fontSize:"0.93rem",fontWeight:900,color:TXT(NEGT, dark)}}>⊘</div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:800,color:TXT(NEGT, dark)}}>−2</div>
          </div>
          <div/>
          <div style={{display:"flex",flexDirection:"column",alignItems:"center",
            justifyContent:"flex-end",paddingBottom:5,gap:1}}>
            <div style={{width:29,height:29,borderRadius:"50%",background:POS,border:`3px solid ${POS}`}}/>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:800,color:TXT(POST, dark)}}>1</div>
          </div>
          <div/>

          {/* numerator row */}
          {rowLabel(tr("numerator", "numeratore"),"x − 1",POST)}
          {factorCell(REG[0].num,0,"n")}
          {guide("gn1",NEG)}
          {factorCell(REG[1].num,1,"n")}
          {guide("gn2",POS)}
          {factorCell(REG[2].num,2,"n")}

          {/* denominator row */}
          {rowLabel(tr("denominator", "denominatore"),"x + 2",NEGT)}
          {factorCell(REG[0].den,0,"d")}
          {guide("gd1",NEG)}
          {factorCell(REG[1].den,1,"d")}
          {guide("gd2",POS)}
          {factorCell(REG[2].den,2,"d")}

          {/* the rule that separates the two givens from the conclusion */}
          <div style={{gridColumn:"1 / -1",height:0,borderTop:`2px solid ${pal.bdr}`,margin:"0.55rem 0 0.15rem"}}/>

          {/* the fraction row: the one being built */}
          {rowLabel(tr("the fraction", "la frazione"),["x − 1","x + 2"],pal.ink,true)}
          {REG.map((r,i) => {
            const a = ans[r.key]
            const solvedCell = a === r.q
            const isOpen = open === r.key
            const cellKids = solvedCell ? (
              <motion.div initial={{opacity:0,scale:0.85}} animate={{opacity:1,scale:1}}
                transition={{type:"spring",stiffness:360,damping:18}}
                style={{display:"flex",flexDirection:"column",alignItems:"center",
                  justifyContent:"center",gap:"0.05rem",width:"100%"}}>
                <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.85rem",fontWeight:900,
                  color:TXT(cT(a), dark),lineHeight:1}}>{g(a)}</span>
                <span style={{fontFamily:"'DM Mono',monospace",fontWeight:800,fontSize:"1.03rem",
                  letterSpacing:"0.04em",textTransform:"uppercase",color:TXT(cT(a), dark)}}>{w(a)}</span>
              </motion.div>
            ) : isOpen ? (
              <div style={{display:"flex",gap:"0.45rem",width:"100%",padding:"0 0.4rem"}}>
                {["neg","pos"].map(s => (
                  <motion.button key={s} onClick={() => pick(r.key, s)}
                    whileHover={{y:-2}} whileTap={{scale:0.95}}
                    animate={slip[r.key] ? {x:[0,-4,4,-3,3,0]} : {x:0}} transition={{duration:0.32}}
                    style={{flex:1,padding:"0.65rem 0.2rem",borderRadius:12,cursor:"pointer",
                      border:`2.5px solid ${c(s)}`,background: dark?`${c(s)}1e`:`${c(s)}10`,
                      color:TXT(cT(s), dark),fontFamily:"'DM Mono',monospace",fontSize:"1.4rem",fontWeight:900,
                      lineHeight:1}}>
                    {g(s)}
                  </motion.button>
                ))}
              </div>
            ) : (
              <motion.button onClick={() => setOpen(r.key)}
                onMouseEnter={() => setHot(r.key)} onMouseLeave={() => setHot(h => h === r.key ? null : h)}
                onFocus={() => setHot(r.key)} onBlur={() => setHot(h => h === r.key ? null : h)}
                whileHover={{y:-2}} whileTap={{scale:0.97}}
                style={{width:"100%",height:"100%",borderRadius:12,border:"none",background:"transparent",
                  cursor:"pointer",display:"flex",flexDirection:"column",alignItems:"center",
                  justifyContent:"center",gap:"0.12rem",fontFamily:"inherit",padding:"0.3rem"}}>
                <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:800,color:pal.ink2}}>
                  ({g(r.num)})/({g(r.den)})
                </span>
                <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",fontWeight:900,
                  color:pal.ink,lineHeight:1}}>?</span>
                <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
                  letterSpacing:"0.04em",textTransform:"uppercase",color:pal.warmT}}>{tr("tap to call it", "tocca per sceglierlo")}</span>
              </motion.button>
            )
            return (
              <div key={r.key} style={{margin:"4px 4px",borderRadius:12,minHeight:80,
                display:"flex",alignItems:"center",justifyContent:"center",
                border:`3px ${solvedCell ? "solid" : "dashed"} ${solvedCell ? c(a) : pal.ink2}`,
                background: solvedCell ? (dark ? `${c(a)}26` : `${c(a)}16`) : (dark?"rgba(255,255,255,0.035)":"rgba(0,0,0,0.022)"),
                boxShadow: solvedCell ? `0 4px 16px ${c(a)}2e` : "none",
                transition:"border-color 0.2s, background 0.2s"}}>
                {cellKids}
              </div>
            )
          }).flatMap((el,i) => i < 2 ? [el, guide(`gq${i}`, i === 0 ? NEG : POS)] : [el])}

          {/* region names, and the verdict once the chart is finished */}
          <div style={{borderRight:`2px solid ${pal.bdr}`}}/>
          {REG.map((r,i) => (
            <div key={`rn${r.key}`} style={{textAlign:"center",padding:"0.55rem 0.2rem 0"}}>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:800,
                padding:"0.2rem 0.55rem",borderRadius:999,display:"inline-block",
                border:`1.5px solid ${done ? (r.q === "pos" ? POS : pal.bdr) : pal.bdr}`,
                color: TXT(done ? (r.q === "pos" ? POST : pal.ink2) : pal.ink, dark),
                background: done && r.q === "pos" ? (dark ? `${POS}1c` : `${POS}0f`) : "transparent"}}>
                {r.label}
              </span>
              {done && (
                <>
                  <motion.div initial={{opacity:0,scaleX:0.4}} animate={{opacity:1,scaleX:1}}
                    transition={{delay:0.15+i*0.1}}
                    style={{marginTop:"0.45rem",height:8,borderRadius:2,
                      background: r.q === "pos" ? POS : pal.bdr}}/>
                  {/* This exact verdict is printed by the strip further up
                      the same slide, and it is the line that says which
                      stretches the solution set is made of, which is the
                      answer, so both places set it at the same larger
                      size. */}
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
                    letterSpacing:"0.1em",textTransform:"uppercase",marginTop:"0.3rem",
                    color: TXT(r.q === "pos" ? POST : pal.ink2, dark)}}>
                    {r.q === "pos" ? tr("in the answer", "nella risposta") : tr("not in it", "fuori")}
                  </div>
                </>
              )}
            </div>
          )).flatMap((el,i) => i < 2 ? [el, <div key={`gr${i}`}/>] : [el])}

        </div>
      </div>
      )}

      {/* the sentence that was missing: what the column you just filled means */}
      {/* One sentence per region CALLED, stacked. This was an
          AnimatePresence keyed on the last call, so reading the second
          region deleted the sentence that explained the first. */}
      {!done && (
        <div style={{display:"flex",flexDirection:"column",gap:"0.5rem"}}>
          {REG.filter(r => ans[r.key] === r.q).map(r => (
            <motion.div key={r.key} initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
              className="kaus-cardx" style={{marginTop:"0.2rem",padding:"0.95rem 1.15rem",borderRadius:12,
                borderLeft:`6px solid ${c(r.q)}`,
                background: dark ? `${c(r.q)}14` : `${c(r.q)}09`,
                fontSize:"1.3rem",color:pal.ink,lineHeight:1.7}}>
              {r.why}
            </motion.div>
          ))}
        </div>
      )}

      {Object.values(slip).some(Boolean) && !done && (
        <div style={{marginTop:"0.8rem",display:"flex",gap:"0.6rem",alignItems:"flex-start",
          fontSize:"1.2rem",color:pal.ink,lineHeight:1.65}}>
          <span style={{fontSize:"1.3rem",lineHeight:1.2,flexShrink:0}}>💡</span>
          <span>{tr(<>Count the minus signs in the two cells {stacked ? "that feed this region" : "above the gap"}: an <b>even</b> number of them
            cancels out, an <b>odd</b> number survives.</>, <>Conta i segni meno nelle due celle {stacked ? "che danno questa regione" : "sopra lo spazio"}: un numero <b>pari</b>
            si annulla, un numero <b>dispari</b> sopravvive.</>)}</span>
        </div>
      )}

      <AnimatePresence>
        {done && (
          <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}
            className="kaus-cardx" style={{marginTop:"1.25rem",borderRadius:16,padding:"1.15rem 1.3rem",
              border:`2.5px solid ${POS}`,background: dark?`${POS}16`:`${POS}0b`}}>
            {/* "columns" names a shape the phone layout does not have, so
                this asks for the positive regions, which is true of both
                layouts, and at a size that reads on a phone. */}
            {/* No uppercase: this line carries the fraction, and uppercasing
                it printed (X−1)/(X+2). */}
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:800,
              letterSpacing:"0.06em",color:TXT(POST, dark),marginBottom:"0.45rem"}}>
              {tr(<>(x−1)/(x+2) &gt; 0 asks for the positive regions</>,
              <>(x−1)/(x+2) &gt; 0 chiede le regioni positive</>)}
            </div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.85rem, 7.5vw, 2.5rem)",
              fontWeight:800,letterSpacing:"-0.02em",color:pal.ink,lineHeight:1.2,marginBottom:"0.55rem"}}>
              (−∞, −2) ∪ (1, ∞)
            </div>
            <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.7}}>
              {tr(<>Both ends are open, for two different reasons: <b style={{color:TXT(POST, dark)}}>1</b> is out because
              the symbol is strict, <b style={{color:TXT(NEGT, dark)}}>−2</b> is out because the fraction has no
              value there at all. Only the second one would still be out if the symbol were ≥.</>,
              <>Entrambi gli estremi sono aperti, per due motivi diversi: <b style={{color:TXT(POST, dark)}}>1</b> è fuori perché
              il simbolo è stretto, <b style={{color:TXT(NEGT, dark)}}>−2</b> è fuori perché lì la frazione non ha proprio
              un valore. Solo il secondo resterebbe fuori se il simbolo fosse ≥.</>)}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

// ── S6: Rational inequalities ─────────────────────────────────────────────────
// Body copy sits in the 1.05-1.1rem band and the two critical-point cards
// take warmer, stronger accent-tinted backgrounds rather than the flat
// pal.bg2 fill. The slide is a real exhibit, not three bare text-only cards:
// a live number-line graphic (x=1 as a filled zero-dot, x=−2 as a clearly
// excluded ⊘ hole) that shades region by region as each one is decided, plus
// three colour-coded region cards that ask for the sign of the numerator and
// the denominator and read the quotient off how many of the two are
// negative, which is the same count the sign slide runs on a product.
// ── TwoKindsOfPoint ─────────────────────────────────────────────────────────
// THE SLIDE'S OWN FIRST SENTENCE, DRAWN.
// "Two critical points, and they are not the same kind of point" is the
// claim this page is built on, and it was made in two cards of prose with
// nothing to look at. The interactive sign chart further down is not the
// missing picture: it settles the SIGN of each stretch, which is a different
// question, and it arrives after this claim has already been made.
//
// So this draws only the part the chart does not: one line, two marks, and
// the difference between them. A ring you can see through at −2, because
// there is no value sitting there to let into the answer, and a solid dot at
// 1, because the fraction really is 0 there and only the symbol decides. No
// bands and no signs anywhere on it, deliberately: the moment this figure
// starts answering the sign question it is doing the chart's job twice.
function TwoKindsOfPoint({ dark, pal }) {
  // On a 320px phone this frame lands on a card narrow enough that its
  // labels fell under the 11.5px readability floor. figPx asks for a size
  // ON SCREEN, so figPx's own max(base, ...) holds every wider reading
  // exactly where it was and only the narrow phone grows the type; every
  // label in the figure grows by the same factor, so the hierarchy the
  // drawing already had is the hierarchy it keeps.
  const figRef = useRef(null), figK = useFigK(figRef)
  // THE TYPE FLOOR DECIDES THE viewBox, NOT THE OTHER WAY ROUND. A 620-wide
  // box renders at about 0.52 inside this card on a 390 phone, so a 16-unit
  // caption came out at 8.4px and the probe caught it under the 11.5px floor
  // this project holds SVG text to. At 430 units the scale measured 0.753,
  // so 15 units still only reached 11.3 and the probe caught it again: the
  // captions are 17, which lands at 12.8. Measured twice rather than
  // reasoned about, because the card's padding is part of the sum. Everything else here follows from that: one short
  // caption per mark, on two different rows so they cannot print through
  // each other, with a stub leader down from the mark it belongs to.
  const W = 430, H = 124
  const PL = 40, PR = W - 40
  const XMIN = -6, XMAX = 5
  const px = x => PL + (x - XMIN) / (XMAX - XMIN) * (PR - PL)
  const axis = dark ? "#5f574c" : "#b5aca1"
  const neg = pal.neg
  const Y = 44
  const bg = dark ? "#141210" : "#fffdf8"
  return (
    <svg ref={figRef} role="img" viewBox={`0 0 ${W} ${H}`}
      style={{ width: "100%", height: "auto", display: "block", margin: "0.3rem 0 1rem" }}
      aria-label={tr("A number line. At minus 2 there is a ring, with a gap cut in the line through it, because the fraction has no value there at all. At 1 there is a solid dot, because the fraction really is zero there.", "Una retta numerica. In meno 2 c'è un anello, con un taglio nella retta che lo attraversa, perché lì la frazione non ha proprio un valore. In 1 c'è un punto pieno, perché lì la frazione vale davvero zero.")}>
      <line x1={PL} y1={Y} x2={PR} y2={Y} stroke={axis} strokeWidth={2.5}/>
      {/* −2: the line itself is cut, because nothing lives here */}
      <line x1={px(-2) - 8} y1={Y} x2={px(-2) + 8} y2={Y} stroke={bg} strokeWidth={5}/>
      <circle cx={px(-2)} cy={Y} r={8} fill={bg} stroke={TXT(neg, dark)} strokeWidth={2.6}/>
      <text x={px(-2)} y={Y - 16} textAnchor="middle" fontSize={figPx(13.2, figK, 19)} fontWeight="bold"
        fontFamily="DM Mono" fill={TXT(neg, dark)}>−2</text>
      <line x1={px(-2)} y1={Y + 10} x2={px(-2)} y2={Y + 20} stroke={TXT(neg, dark)}
        strokeWidth={1.3} opacity={0.55}/>
      <text x={px(-2)} y={Y + 36} textAnchor="middle" fontSize={figPx(11.8, figK, 17)}
        fontFamily="DM Mono" fill={TXT(neg, dark)}>{tr("undefined, never in", "non definita, mai dentro")}</text>
      {/* 1: a real value, and only the symbol decides */}
      <circle cx={px(1)} cy={Y} r={8} fill={TXT(pal.sand, dark)} stroke={bg} strokeWidth={2.6}/>
      <text x={px(1)} y={Y - 16} textAnchor="middle" fontSize={figPx(13.2, figK, 19)} fontWeight="bold"
        fontFamily="DM Mono" fill={TXT(pal.sand, dark)}>1</text>
      <line x1={px(1)} y1={Y + 10} x2={px(1)} y2={Y + 44} stroke={TXT(pal.sand, dark)}
        strokeWidth={1.3} opacity={0.55}/>
      <text x={px(1)} y={Y + 60} textAnchor="middle" fontSize={figPx(11.8, figK, 17)}
        fontFamily="DM Mono" fill={TXT(pal.sand, dark)}>{tr("zero, the symbol decides", "zero, decide il simbolo")}</text>
    </svg>
  )
}

function IneqSlideContent6({dark, next}) {
  const pal = P(dark)

  const [allDone, setAllDone] = useState(false)
  // THE WAY ON APPEARED BEFORE THE LAST QUESTION WAS ASKED. allDone is the
  // sign chart being filled in, and the slide does not end there: the
  // endpoint question below it is the hardest idea on the page. Gated on
  // the chart alone, the Next button sat under an unanswered question
  // inviting the reader past it. Simone: "è comparso già prima che si
  // rispondesse alla domanda, il che è gravissimo". Either answer opens
  // the way on, right or wrong, because the explanation is the point.
  const [ruleAnswered, setRuleAnswered] = useState(false)
  const [showRule, setShowRule] = useState(false)

  // The chart itself reports when it has been completed; the rest of the
  // slide opens a beat later so the finished chart gets its own moment.
  const onChartDone = useCallback(() => setAllDone(true), [])
  useEffect(() => {
    if (!allDone || showRule) return
    const t = setTimeout(() => setShowRule(true), 500)
    return () => clearTimeout(t)
  }, [allDone, showRule])


  return (
    <>
      <SlideIntro dark={dark} beats={[
        { mood:"idle", eyebrow:"Coach Pi",
          // This repeated, word for word, the sentence the slide's own body
          // ends on: "−2 can never be part of the answer, whatever the symbol
          // says." Said first by the coach, the body had nothing left to
          // deliver. The beat now points at the trap without springing it.
          text:tr("The sign chart will come out right. One of the circles you draw on it will not, unless you stop and think.", "La tabella dei segni verrà giusta. Uno dei cerchi che ci disegni sopra no, a meno che tu non ti fermi a pensare.") },
      ]}/>
      <SectionTitle dark={dark} accent={pal.sage} eyebrow={tr("Rational inequalities", "Disequazioni fratte")}>
        {tr("A fraction looks like a new problem.", "Una frazione sembra un problema nuovo.")}<br/>
        <span style={{color:pal.sageT}}>{tr("The same chart answers it.", "La stessa tabella la risolve.")}</span>
      </SectionTitle>

      {/* The fraction is what the slide is about, so it leads at hero size
          instead of sitting bolded inside a sentence. */}
      {/* A flat 2.5rem on an eleven-character string with no space in it to
          break at has nowhere to go but over the edge at 320px. clamp, the
          same way the two other heroes on this slide do it, so it scales with
          the window instead of overflowing it. */}
      <div style={{textAlign:'center', marginBottom:16}}>
        <div style={{fontFamily:"'Fraunces',serif", fontSize:'clamp(1.85rem, 8vw, 2.5rem)', fontWeight:700,
          letterSpacing:'-0.02em', color:pal.ink, lineHeight:1.2}}>
          <span style={{color:pal.sageT}}>(x−1)</span>/<span style={{color:pal.warmT}}>(x+2)</span> &gt; 0
        </div>
        <div style={{fontFamily:"'Fraunces',serif", fontSize:'1.3rem', fontWeight:600,
          color:pal.ink, lineHeight:1.5, marginTop:'0.5rem'}}>
          {tr("Two critical points, and they are not the same kind of point.", "Due punti critici, e non sono lo stesso tipo di punto.")}
        </div>
      </div>

      <div style={{display: 'flex', gap: 12, flexWrap: 'wrap', marginBottom: 20}}>
        <div style={{flex: '1 1 260px', borderTop: `1.5px solid ${pal.sage}55`, borderRight: `1.5px solid ${pal.sage}55`, borderBottom: `1.5px solid ${pal.sage}55`, borderLeft: `5px solid ${pal.sage}`, borderRadius: '4px 12px 12px 4px', padding: '15px 17px', background: dark?`${pal.sage}14`:`${pal.sage}0a`, boxShadow: dark ? '0 2px 10px rgba(0,0,0,0.25)' : '0 2px 10px rgba(0,0,0,0.05)'}}>
          <div style={{color: pal.sageT, fontWeight: 700, marginBottom: 5, fontSize:"1.2rem"}}>{tr("Numerator zero: x = 1", "Zero del numeratore: x = 1")}</div>
          <div style={{color: pal.ink, fontSize: "1.14rem", lineHeight:1.6}}>{tr(<>The numerator dies here, so the whole
            fraction is 0. Whether 1 belongs to the answer is the <b>symbol’s</b> call: out for
            a strict &lt; or &gt;, in for ≤ or ≥, exactly like an ordinary root.</>, <>Qui il numeratore si annulla, quindi tutta
            la frazione vale 0. Se 1 stia nella risposta lo decide il <b>simbolo</b>: fuori con
            un &lt; o &gt; stretto, dentro con ≤ o ≥, esattamente come una radice qualunque.</>)}</div>
        </div>
        <div style={{flex: '1 1 260px', borderTop: `1.5px solid ${pal.warm}55`, borderRight: `1.5px solid ${pal.warm}55`, borderBottom: `1.5px solid ${pal.warm}55`, borderLeft: `5px solid ${pal.warm}`, borderRadius: '4px 12px 12px 4px', padding: '15px 17px', background: dark?`${pal.warm}14`:`${pal.warm}0a`, boxShadow: dark ? '0 2px 10px rgba(0,0,0,0.25)' : '0 2px 10px rgba(0,0,0,0.05)'}}>
          <div style={{color: pal.warmT, fontWeight: 700, marginBottom: 5, fontSize:"1.2rem"}}>{tr("Denominator zero: x = −2", "Zero del denominatore: x = −2")}</div>
          <div style={{color: pal.ink, fontSize: "1.14rem", lineHeight:1.6}}>{tr(<>The denominator dies here, so the
            fraction is <i>undefined</i>. −2 can never be part of the answer, <b>whatever the
            symbol says</b>. Open circle, every time.</>, <>Qui il denominatore si annulla, quindi la
            frazione è <i>non definita</i>. −2 non può mai far parte della risposta, <b>qualunque
            cosa dica il simbolo</b>. Cerchio vuoto, sempre.</>)}</div>
        </div>
      </div>

      <TwoKindsOfPoint dark={dark} pal={pal}/>

      <SignChartBuild dark={dark} pal={pal} onComplete={onChartDone}/>

      {/* The derivation, the warning card and the critical-points
          definition used to wait behind finishing the chart, so at rest the
          slide stopped dead after the chart with nothing following it. Only
          the closing question still waits, which is where a gate belongs. */}
      <div>
          <div>
            {/* Restating that the + / − / + pattern is the same as any
                other sign chart adds nothing: the chart above shows it and
                the answer card states it. This says the thing a reader is
                entitled to be suspicious about instead, which is that the
                chart is built for PRODUCTS and a fraction is not a
                product.
                Said in the past tense it was a lie to anyone who had tapped
                nothing: the three rows of the chart above still read “tap
                to call it” at rest, so nobody has run anything yet. The
                suspicion is the same one either way, and it holds of the
                method on the page rather than of a reader's last action. */}
            <p style={{color: pal.ink, fontSize: '1.22rem', lineHeight: 1.65, marginBottom: 14}}>
              {tr(<>That chart is a method built for <b>products</b>, and the thing it is being
              run on is a <b>quotient</b>. Nothing on this slide stops you running it, and here
              is why nothing should.</>,
              <>Quella tabella è un metodo fatto per i <b>prodotti</b>, e la cosa su cui la stai
              usando è un <b>quoziente</b>. Niente in questa slide ti impedisce di usarla, ed ecco
              perché niente dovrebbe farlo.</>)}
            </p>

            {/* Two things a school book skips, and both belong here.
                (1) WHY the polynomial sign chart transfers to a fraction at
                all: a quotient carries the same sign as the corresponding
                product, because dividing by a number and multiplying by it
                agree on sign.
                (2) The trap that actually loses marks: the denominator may
                not be cleared, because its sign is unknown and the
                inequality would flip on half the line. Naming the trap is
                what makes the sign chart feel necessary instead of merely
                traditional. */}
            <div style={{borderRadius:16, padding:'1.15rem 1.3rem', marginBottom:'1.1rem',
              border:`2.5px solid ${pal.sand}`, background: dark?`${pal.sand}14`:`${pal.sand}0a`}}>
              <div style={{fontFamily:"'DM Mono',monospace", fontSize:'0.95rem', fontWeight:800,
                letterSpacing:'0.12em', textTransform:'uppercase', color:pal.sandT,
                textAlign:'center', marginBottom:'0.5rem'}}>
                {tr("Why a fraction obeys the same chart", "Perché una frazione obbedisce alla stessa tabella")}
              </div>
              <div style={{fontFamily:"'Fraunces',serif", fontSize:'clamp(1.5rem, 6vw, 2.1rem)',
                fontWeight:800, color:pal.ink, textAlign:'center', lineHeight:1.3, marginBottom:'0.8rem'}}>
                <span style={{color:pal.sageT}}>(x−1)</span>/<span style={{color:pal.warmT}}>(x+2)</span>
                {"  "}{tr("has the same sign as", "ha lo stesso segno di")}{"  "}
                <span style={{color:pal.sageT}}>(x−1)</span>·<span style={{color:pal.warmT}}>(x+2)</span>
              </div>
              <div style={{fontSize:'1.2rem', color:pal.ink, lineHeight:1.7}}>
                {tr(<>Multiply the fraction by <b style={{color:pal.warmT}}>(x + 2)²</b>, which is a square
                and so is positive at every x except −2 itself, and what you are left with is the
                product. Multiplying by a positive number cannot move anything across zero, so the
                two <b style={{color:pal.sandT}}>can never disagree on sign</b> anywhere the fraction
                exists. That is why the chart can run on the fraction untouched.</>,
                <>Moltiplica la frazione per <b style={{color:pal.warmT}}>(x + 2)²</b>, che è un quadrato
                e quindi è positivo per ogni x tranne −2 stesso, e quello che ti resta è il
                prodotto. Moltiplicare per un numero positivo non può spostare niente dall'altra parte
                dello zero, quindi i due <b style={{color:pal.sandT}}>non possono mai essere in disaccordo sul segno</b>
                dovunque la frazione esista. Ecco perché la tabella può lavorare sulla frazione così com'è.</>)}
              </div>
            </div>

            <div style={{borderRadius:16, padding:'1.15rem 1.3rem', marginBottom:'1.1rem',
              border:`2.5px solid ${pal.warm}`, background: dark?`${pal.warm}14`:`${pal.warm}0a`}}>
              <div style={{display:'flex', gap:'0.7rem', alignItems:'flex-start', marginBottom:'0.6rem'}}>
                <span style={{fontSize:'1.6rem', flexShrink:0, lineHeight:1.1}}>🚫</span>
                <div style={{fontFamily:"'Fraunces',serif", fontSize:'1.42rem', fontWeight:700,
                  color:pal.ink, lineHeight:1.4}}>
                  {tr("Never multiply both sides by the denominator.", "Non moltiplicare mai entrambi i membri per il denominatore.")}
                </div>
              </div>
              <div style={{fontSize:'1.2rem', color:pal.ink, lineHeight:1.7}}>
                {tr(<>It is the move everyone reaches for, and it is wrong here: you do not know the sign
                of <b style={{color:pal.warmT}}>x + 2</b>. It is positive on one side of −2 and
                negative on the other, so the inequality would have to{" "}
                <b style={{color:pal.warmT}}>flip on half the line and not the other half</b>.</>,
                <>È la mossa che viene in mente a tutti, ed è sbagliata qui: non conosci il segno
                di <b style={{color:pal.warmT}}>x + 2</b>. È positivo da un lato di −2 e
                negativo dall'altro, quindi la disequazione dovrebbe{" "}
                <b style={{color:pal.warmT}}>girarsi su metà della retta e non sull'altra metà</b>.</>)}
              </div>
              <div style={{fontSize:'1.18rem', fontWeight:600,color:pal.ink, lineHeight:1.7, marginTop:'0.5rem'}}>
                {tr(<>The sign chart exists precisely so you never have to make that gamble. It reads the sign <b style={{color:pal.sandT,fontWeight:800}}>region by region</b> instead of assuming one.</>,
                <>La tabella dei segni esiste proprio perché tu non debba mai fare quella scommessa. Legge il segno <b style={{color:pal.sandT,fontWeight:800}}>regione per regione</b> invece di darne per scontato uno.</>)}
              </div>
            </div>

            {/* THE RULE, WHERE IT IS NEEDED. "Multiplying by a negative
                turns the sign round" was stated three slides earlier, on a
                slide where nothing was multiplied by anything, as two rows
                of a reference table. It belongs here, under the one move
                the chapter forbids, because the reason it is forbidden IS
                this rule: you may do it when you know the sign, and here
                you do not. The reversal gets the picture it deserves, since
                a reflection is a thing to see rather than a fact to accept. */}
            {/* THE DIRECTION-FLIP CARD IS GONE. Simone: "la toglierei
                proprio dalla slide, la allunga troppo e non e utile." */}

            {/* A CARD HERE REPEATED THE TWO POINTS THE SLIDE OPENS WITH.
                "Critical points of a rational expression", with a denominator
                rule and a numerator rule, arrives a screen and a half after
                two cards that name the same two points on this very
                fraction. Simone had the duplicate removed and one kept. The
                rule is the useful half, so it moved up into those two cards,
                where the reader meets each point once, concretely, with what
                to do about it attached. */}

            {/* The question this slide used to close on asked the reader
                to pick the solving region once more, off the same three
                stretches it had just coloured in: an answer already on the
                screen. This one is not. The chart settles the signs and
                says nothing about what a non-strict symbol does to the two
                endpoints, and the difference between them, one excluded by
                the symbol and one excluded by arithmetic, is the single
                hardest idea on the slide. */}
            {showRule&&<div style={{marginTop:'1.2rem'}}>
              <MCQ
                onAnswer={()=>setRuleAnswered(true)}
                topic={tr("When the symbol stops being strict", "Quando il simbolo smette di essere stretto")}
                flavour="trap"
                accent={pal.sand}
      // Pi's set-up line removed: Simone, on each of these, that the
      // bubble before a question says nothing the question needs.
                coachTip={tr("Both endpoints were left out of the strict answer, and what the options disagree about is whether they were left out for the same reason.", "Entrambi gli estremi sono rimasti fuori dalla risposta stretta, e le opzioni non sono d'accordo su una cosa: se sono rimasti fuori per lo stesso motivo.")}
                q={<>
                  {/* THE QUESTION USED TO SHRINK ITSELF. The card that holds an ask
              already sets it at clamp(1.42rem, 3.2vw, 1.8rem), and a wrapper
              written at 1.3rem here overrode that and made the one line a
              reader has to act on smaller than the prose above it. Simone,
              on this very question: ingrandiscila. It inherits now. */}
          <div style={{fontWeight:700,color:pal.ink,lineHeight:1.35}}>
                    {tr(<>Same expression, one symbol changed. What is the answer to{" "}
                    <b style={{color:pal.sandT}}>(x − 1)/(x + 2) ≥ 0</b>?</>,
                    <>Stessa espressione, un simbolo cambiato. Qual è la risposta a{" "}
                    <b style={{color:pal.sandT}}>(x − 1)/(x + 2) ≥ 0</b>?</>)}
                  </div>
                </>}
                options={[
                  "(−∞, −2) ∪ [1, ∞)",
                  "(−∞, −2] ∪ [1, ∞)",
                  "(−∞, −2) ∪ (1, ∞)",
                  "[−2, 1]",
                ]}
                wrongNotes={[
                  null,
                  tr("Both endpoints came in, so the two were treated as the same kind of endpoint. They are not, and only one of them is a value the fraction ever takes.", "Sono entrati entrambi gli estremi, quindi i due sono stati trattati come lo stesso tipo di estremo. Non lo sono, e solo uno dei due è un valore che la frazione assume davvero."),
                  tr("That is the answer to the strict version, unchanged. Something did change when > became ≥, and exactly one of the two endpoints felt it.", "Questa è la risposta alla versione stretta, invariata. Qualcosa è cambiato quando > è diventato ≥, e uno solo dei due estremi se n'è accorto."),
                  tr("That is the stretch where the fraction is negative, and it closes on both ends: one of them is where the fraction is undefined and the other is where it is zero.", "Questo è il tratto in cui la frazione è negativa, e lo chiude da entrambi i lati: uno dei due è dove la frazione non è definita e l'altro è dove vale zero."),
                ]}
                correct={0}
                hint={tr("Go to x = 1 and work out what the fraction is actually worth there, then try to do the same at x = −2. The two attempts do not end the same way.", "Vai in x = 1 e calcola quanto vale davvero lì la frazione, poi prova a fare lo stesso in x = −2. I due tentativi non finiscono allo stesso modo.")}
                explanation={<>
                  <ExFacts dark={dark} accent={pal.sand} items={[
                    { term:'x = 1', color:pal.sageT,
                      read:tr(<>makes the fraction exactly <strong>0</strong>, and ≥ 0 accepts zero, so
                        1 comes in and its bracket closes.</>, <>rende la frazione esattamente <strong>0</strong>, e ≥ 0 accetta lo zero, quindi
                        1 entra e la sua parentesi si chiude.</>) },
                    { term:'x = −2', color:pal.warmT,
                      read:tr(<>makes the fraction <strong>undefined</strong>, and a symbol cannot admit
                        a number the expression never reached, so it stays out and its bracket stays
                        round.</>, <>rende la frazione <strong>non definita</strong>, e un simbolo non può ammettere
                        un numero che l'espressione non ha mai raggiunto, quindi resta fuori e la sua
                        parentesi resta tonda.</>) },
                  ]}/>
                  <ExNote dark={dark} accent={pal.sage} label={tr("And the stretches", "E i tratti")}>
                    {tr(<>They did not move at all. The three signs are the ones you gave them; only the
                    endpoints changed, and only one of the two answered to the symbol.</>,
                    <>Non si sono mossi per niente. I tre segni sono quelli che gli hai dato tu; sono cambiati
                    solo gli estremi, e solo uno dei due rispondeva al simbolo.</>)}
                  </ExNote>
                </>}
                wrongNote={tr("Check −2 before you check 1. The denominator is zero there, so the fraction is not 0 and not anything else: it does not exist. Changing > to ≥ widens what counts as a solution, but it cannot conjure a value where there is none.", "Controlla −2 prima di controllare 1. Lì il denominatore è zero, quindi la frazione non vale 0 né nient'altro: non esiste. Passare da > a ≥ allarga ciò che conta come soluzione, ma non può far comparire un valore dove non ce n'è.")}
                takeaway={tr(<>A numerator zero belongs to the symbol and switches in or out with it. A denominator zero belongs to arithmetic and is out under every symbol there is.</>, <>Uno zero del numeratore appartiene al simbolo ed entra o esce con lui. Uno zero del denominatore appartiene all'aritmetica ed è fuori con qualunque simbolo.</>)}
                dark={dark}
              />
            </div>}
          </div>
      </div>

      {allDone && (!showRule || ruleAnswered) &&
        <Next dark={dark} onClick={next} label={tr("Three rounds, no help →", "Tre giri, nessun aiuto →")}/>}
    </>
  )
}

// ── S7: Shade it yourself ─────────────────────────────────────────────────────
// Clicking operator buttons and a flip switch while the graph shades itself
// in reply teaches nothing: the picture IS the answer, and any question under
// it can be read straight off it. A hint saying "cover it with a finger" is
// that failure written down. Here the setting is dealt out and the graph
// arrives blank. The reader shades it: tap the intervals being claimed, say
// whether the roots come with them, and only then does the picture commit.
// Three deals cover both signs of a and both kinds of symbol, and the grid
// they fill in at the end is the rule nobody stated.
// What Pi says when a deal is called right. One per deal, in deal order,
// each naming the thing that deal was actually about.
const SHADE_PRAISE = [
  "That is the shading, and you called it before the picture did.",
  "Turning the curve over turned the answer over with it, and you followed.",
  "You got the stretches and the endpoints, which are two separate calls.",
]

const SHADE_PRAISE_IT = [
  "Questa è la colorazione, e l'hai decisa prima che lo facesse il disegno.",
  "Girare la curva ha girato anche la risposta, e tu l'hai seguita.",
  "Hai preso sia i tratti sia gli estremi, che sono due decisioni separate.",
]

const SHADE_ROUNDS = [
  { up:true,  op:">" },   // a > 0, want positive  → outside, strict
  { up:false, op:"≥" },   // a < 0, want positive  → between, inclusive
  { up:false, op:"≤" },   // a < 0, want negative  → outside, inclusive
]

// Geometry shared by the plot and the three tap zones. x ∈ [−4,6] at 60px per
// unit, y at 20px per unit, so the roots at −1 and 3 land on 180 and 420 and the
// whole curve fits the frame at both signs of a without clipping.
const SH_W = 600, SH_H = 340, SH_AXIS = 170, SH_UX = 60, SH_X0 = 240, SH_UY = 20
const shX = x => SH_X0 + SH_UX * x
const shY = y => SH_AXIS - SH_UY * y
const SH_RL = shX(-1), SH_RR = shX(3)
const SH_ZONES = [
  { key:"L", x0:0,      x1:SH_RL,  label:"x < −1" },
  { key:"M", x0:SH_RL,  x1:SH_RR,  label:"−1 < x < 3" },
  { key:"R", x0:SH_RR,  x1:SH_W,   label:"x > 3" },
]

function shCurve(up) {
  const a = up ? 0.35 : -0.35
  const pts = []
  for (let x = -4; x <= 6.0001; x += 0.08) {
    const py = shY(a * (x + 1) * (x - 3))
    if (py > 4 && py < SH_H - 4) pts.push(`${shX(x).toFixed(1)},${py.toFixed(1)}`)
  }
  return pts.join(" ")
}

function ShadeIt({ dark, onAllDone }) {
  // On a 320px phone this frame lands on a card narrow enough that its
  // labels fell under the 11.5px readability floor. figPx asks for a size
  // ON SCREEN, so figPx's own max(base, ...) holds every wider reading
  // exactly where it was and only the narrow phone grows the type; every
  // label in the figure grows by the same factor, so the hierarchy the
  // drawing already had is the hierarchy it keeps.
  const figRef = useRef(null), figK = useFigK(figRef)
  const pal = P(dark)
  // The next deal is a new TASK, not a new page of the chapter, so it puts
  // itself at the top of the screen rather than dragging the reader back up
  // through everything they have already read.
  const panelRef = useRef(null)
  const tally = useSlideTallies()
  const [idx, setIdx] = useState(0)
  // Every hand already settled, with the answer it came to. The deals used
  // to replace one another, so three rounds of the same method left one
  // round on screen.
  const [settledHands, setSettledHands] = useState([])
  const [picked, setPicked] = useState([])
  const [incl, setIncl] = useState(null)
  const [checked, setChecked] = useState(false)
  // A deal used to settle on the first commit whether or not the call was
  // right: the curve came out, the answer was printed, and a reader who had
  // it wrong got to watch the explanation of a question they never got to
  // re-answer. `checked` now means SETTLED CORRECTLY. A miss leaves every
  // control live and says which of the two halves to look at again.
  const [missed, setMissed] = useState(null)

  const r = SHADE_ROUNDS[idx]
  const wantPos = r.op === ">" || r.op === "≥"
  const inclusive = r.op === "≥" || r.op === "≤"
  const outside = r.up === wantPos
  const need = outside ? ["L", "R"] : ["M"]
  const zonesOk = picked.length === need.length && need.every(k => picked.includes(k))
  const ok = zonesOk && incl === inclusive
  const ready = picked.length > 0 && incl !== null

  const phrase = outside
    ? (inclusive ? tr("x ≤ −1  or  x ≥ 3", "x ≤ −1  oppure  x ≥ 3") : tr("x < −1  or  x > 3", "x < −1  oppure  x > 3"))
    : (inclusive ? "−1 ≤ x ≤ 3" : "−1 < x < 3")

  const toggle = (k) => {
    if (checked) return
    playSound("tick")
    setMissed(null)
    setPicked(p => p.includes(k) ? p.filter(v => v !== k) : [...p, k])
  }

  const check = () => {
    if (checked || !ready) return
    tally.mark("shade"+idx, ok)
    if (ok) { setChecked(true); setMissed(null); playSound("discover"); return }
    playSound("wrong")
    setMissed(zonesOk ? "roots" : incl === inclusive ? "zones" : "both")
  }

  // THE LAST HAND HAS NOTHING TO ADVANCE TO. There used to be a button
  // here reading "What you just worked out", and pressing it threw the
  // reader 1700 pixels back UP to the hand they had just finished, left
  // the button sitting under it, and opened the real summary far below the
  // fold. Measured: scrollY 170 to 387, page height 1763 to 3530, button
  // still on screen. So it read as a fourth question that would not take
  // an answer. A closing panel is not a destination, and a reader who has
  // just been told they are right does not need to ask for what follows:
  // the summary now opens by itself under the third explanation, and the
  // page does not move at all.
  useEffect(() => {
    if (checked && idx + 1 >= SHADE_ROUNDS.length) onAllDone?.()
  }, [checked, idx])

  const nextDeal = () => {
    // A new deal is a new page of the slide. Simone, by name: "e' mancato
    // lo scroll up, quando si preme next deal". Only ever called between
    // hands now, which is the one case where that is the right move.
    if (idx + 1 >= SHADE_ROUNDS.length) return
    setSettledHands(h => [...h, {i:idx, zones:[...picked], incl}])
    setIdx(i => i + 1); setPicked([]); setIncl(null); setChecked(false); setMissed(null)
    scrollElementToTop(panelRef.current)
  }

  const shadeCol = wantPos ? pal.sage : pal.warm

  return (
    <div ref={panelRef} className="kaus-cardx" style={{background:pal.card, border:`2px solid ${pal.bdr}`, borderRadius:20,
      padding:"1.2rem 1.15rem 1.3rem", marginBottom:16,
      boxShadow: dark ? "0 6px 26px rgba(0,0,0,0.3)" : "0 6px 26px rgba(0,0,0,0.07)"}}>

      {/* The hands already settled, one line each. Three deals of the same
          method taught nothing when only the current one was on the page. */}
      {settledHands.length>0&&<div style={{display:"flex",flexDirection:"column",gap:"0.4rem",
        marginBottom:"0.9rem"}}>
        {settledHands.map(h=>{
          const sr=SHADE_ROUNDS[h.i]
          const col=sr.up===(sr.op===">"||sr.op==="≥")?pal.sage:pal.warm
          return <div key={h.i} style={{display:"flex",flexWrap:"wrap",alignItems:"baseline",
            gap:"0.25rem 0.7rem",padding:"0.5rem 0.8rem",borderRadius:12,
            borderLeft:`4px solid ${col}`,background:dark?`${col}12`:`${col}09`}}>
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:800,
              color:TXT(col, dark),whiteSpace:"nowrap"}}>
              {tr("hand", "mano")} {h.i+1} · a {sr.up?"> 0":"< 0"} · {sr.op} 0
            </span>
            <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.12rem",color:pal.ink,lineHeight:1.5}}>
              {h.zones.includes("M")&&h.zones.length===1?tr("between the roots", "tra le radici"):tr("outside the roots", "fuori dalle radici")}
              {", "}{h.incl?tr("endpoints included", "estremi inclusi"):tr("endpoints excluded", "estremi esclusi")}
            </span>
          </div>
        })}
      </div>}

      {/* THE ASK COMES FIRST NOW, and the two facts it is about sit under
          it, directly over the picture. Simone: "meglio se li inverti,
          perchè senno non si legge quelli mentre si fanno le cose al
          grafico". He is right twice over. The instruction belongs at the
          top because it is the thing you read once, before starting; the
          two cards belong at the bottom because they are the thing you keep
          glancing back at while you tap, and a reference you have to scroll
          up to is not a reference. The uppercase pill that used to head
          this card read as a caption on the figure rather than as something
          handed to you, so the heading is a sentence at full size. */}
      {!checked && (
        <div style={{marginBottom:"0.85rem", borderRadius:16, overflow:"hidden",
          border:`2px solid ${pal.warm}`, background: dark ? `${pal.warm}12` : `${pal.warm}08`}}>
          <div style={{display:"flex", alignItems:"center", gap:"0.55rem",
            padding:"0.75rem 0.95rem 0.6rem"}}>
            <motion.span animate={{y:[0,3,0]}} transition={{duration:1.4,repeat:Infinity,ease:"easeInOut"}}
              style={{display:"inline-block", fontSize:"1.4rem", lineHeight:1}}>☝</motion.span>
            {/* A BRIEF, NOT A LABEL. "Your turn. Two calls to make." names
                the number of answers and not what either of them is, and
                the two numbered lines under it were set as body text, so
                the whole thing read as a caption over a picture rather
                than as the thing being asked. The heading now says what to
                do, and the two steps are steps. */}
            <span style={{fontFamily:"'Fraunces',serif", fontSize:"clamp(1.32rem,5.2vw,1.58rem)",
              fontWeight:800, color:pal.ink, lineHeight:1.25, letterSpacing:"-0.01em"}}>
              {tr(<>Your turn: <span style={{color:TXT(pal.warmT, dark)}}>shade the answer, then
              decide the endpoints.</span></>,
              <>Tocca a te: <span style={{color:TXT(pal.warmT, dark)}}>colora la risposta, poi
              decidi gli estremi.</span></>)}
            </span>
          </div>
          <div style={{padding:"0 0.95rem 0.85rem", display:"flex", flexDirection:"column", gap:"0.55rem"}}>
            {[
              {n:"1", done: picked.length > 0,
               t:tr(<>Tap <b style={{color:pal.warmT}}>every stretch</b> of the line where the curve
                 is on the side the question asks for. There may be one, or two.</>, <>Tocca <b style={{color:pal.warmT}}>ogni tratto</b> della retta in cui la curva
                 sta dal lato che chiede la domanda. Possono essere uno o due.</>)},
              {n:"2", done: incl !== null,
               t:tr(<>Then say whether the <b style={{color:pal.warmT}}>two roots themselves</b> are
                 part of the answer. The symbol decides it, not the picture.</>, <>Poi di' se le <b style={{color:pal.warmT}}>due radici stesse</b> fanno
                 parte della risposta. Lo decide il simbolo, non il disegno.</>)},
            ].map(({n,done,t}) => (
              <div key={n} style={{display:"flex", alignItems:"flex-start", gap:"0.65rem", minWidth:0}}>
                <span style={{flexShrink:0, width:28, height:28, borderRadius:"50%",
                  display:"flex", alignItems:"center", justifyContent:"center",
                  fontFamily:"'DM Mono',monospace", fontSize:"1.03rem", fontWeight:800,
                  background: done ? pal.sageF : "transparent",
                  border:`2px solid ${done ? pal.sageF : pal.warm}`,
                  color: done ? "#fff" : TXT(pal.warmT, dark)}}>
                  {done ? "\u2713" : n}
                </span>
                <span style={{fontSize:"1.3rem", color:pal.ink, lineHeight:1.55,
                  opacity: done ? 0.6 : 1, overflowWrap:"anywhere"}}>{t}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* the deal: two facts, handed over, not chosen */}
      <div style={{display:"grid", gridTemplateColumns:"repeat(auto-fit,minmax(min(215px, 100%), 1fr))",
        gap:"0.65rem", marginBottom:"0.9rem"}}>
        {[{k:"a", lab:tr("the curve you are given", "la curva che ti viene data"),
           big: r.up ? "⌣  a > 0" : "⌢  a < 0",
           sub: r.up ? tr("opens upward", "si apre verso l'alto") : tr("opens downward", "si apre verso il basso"), c:pal.sand, ct:pal.sandT},
          {k:"op", lab:tr("what is being asked", "cosa viene chiesto"),
           big: `y ${r.op} 0`,
           sub: wantPos ? tr("the positive side", "il lato positivo") : tr("the negative side", "il lato negativo"), c:shadeCol,
           ct: wantPos ? pal.sageT : pal.warmT}].map(({k,lab,big,sub,c,ct}) => (
          <div key={k} style={{borderRadius:16, padding:"0.85rem 0.9rem", textAlign:"center",
            border:`2.5px solid ${c}`, background: dark ? `${c}16` : `${c}0b`}}>
            <div style={{fontFamily:"'DM Mono',monospace", fontSize:"0.93rem", fontWeight:800,
              letterSpacing:"0.11em", textTransform:"uppercase", color:TXT(ct, dark),
              marginBottom:"0.35rem"}}>{lab}</div>
            <div style={{fontFamily:"'Fraunces',serif", fontSize:"1.7rem", fontWeight:800,
              color:TXT(ct, dark), lineHeight:1.15}}>{big}</div>
            <div style={{fontSize:"1.2rem", color:pal.ink2, lineHeight:1.4,
              marginTop:"0.2rem"}}>{sub}</div>
          </div>
        ))}
      </div>

      {/* Three checkboxes live inside this frame, so it takes a group name
          rather than an image one. What the name has to carry is the only
          thing that changes from round to round and is visible nowhere else:
          which way the curve opens. The two roots never move, and the cards
          above print the inequality, so repeating those would be the slide
          read twice. */}
      <svg ref={figRef} role="group" aria-label={tr(`${checked?`A parabola on a numbered axis, opening ${r.up?"upward":"downward"} and cutting the axis at minus 1 and at 3.`:"A numbered axis marked at minus 1 and at 3, with the curve itself not drawn yet."} Those two roots split the axis into three stretches, drawn as three panels across the picture${picked.length?`, of which you have shaded ${picked.length===1?"one":picked.length===2?"two":"three"}`:", none of them shaded yet"}.`, `${checked?`Una parabola su un asse numerato, che si apre verso ${r.up?"l'alto":"il basso"} e taglia l'asse in meno 1 e in 3.`:"Un asse numerato segnato in meno 1 e in 3, senza ancora la curva."} Quelle due radici dividono l'asse in tre tratti, disegnati come tre pannelli lungo l'immagine${picked.length?`, e ne hai colorati ${picked.length===1?"uno":picked.length===2?"due":"tre"}`:", nessuno ancora colorato"}.`)}
        viewBox={`0 0 ${SH_W} ${SH_H}`} style={{width:"100%", height:"auto", display:"block"}}>
        {/* the three tap zones */}
        {SH_ZONES.map(z => {
          const mine = picked.includes(z.key)
          const right = need.includes(z.key)
          const fill = !checked
            ? (mine ? shadeCol : (dark ? "rgba(255,255,255,0.035)" : "rgba(0,0,0,0.028)"))
            : (right ? shadeCol : (mine ? "#A32D2D" : "transparent"))
          const op = !checked ? (mine ? 0.3 : 1) : (right ? 0.32 : (mine ? 0.16 : 0))
          return (
            // The only way to answer this round is to tap one of these three
            // stretches, and nothing else on the slide toggles them, so
            // without this the round cannot be answered from a keyboard at
            // all. They behave as checkboxes because more than one can be on
            // at once, which is the trap the round is built around.
            <g key={z.key} onClick={() => toggle(z.key)}
              role="checkbox" aria-checked={mine} tabIndex={checked?-1:0}
              aria-label={z.key==="L"?tr("The stretch left of minus 1", "Il tratto a sinistra di meno 1")
                :z.key==="M"?tr("The stretch between minus 1 and 3", "Il tratto tra meno 1 e 3"):tr("The stretch right of 3", "Il tratto a destra di 3")}
              onKeyDown={e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();e.stopPropagation();if(!checked)toggle(z.key)}}}
              style={{cursor: checked ? "default" : "pointer", outlineOffset:2}}>
              <motion.rect initial={{opacity:op}} x={z.x0} y={0} width={z.x1 - z.x0} height={SH_H}
                animate={{fill, opacity: op}} transition={{duration:0.25}}/>
              <rect x={z.x0} y={0} width={z.x1 - z.x0} height={SH_H} fill="transparent"/>
              {!checked && (
                <rect x={z.x0 + 5} y={5} width={z.x1 - z.x0 - 10} height={SH_H - 10} rx={10}
                  fill="none" stroke={mine ? shadeCol : pal.bdr}
                  strokeWidth={mine ? 3.5 : 2} strokeDasharray={mine ? "none" : "7 8"}/>
              )}
              <text x={(z.x0 + z.x1) / 2} y={SH_H - 16} textAnchor="middle"
                fontFamily="'DM Mono',monospace" fontSize={figPx(11.8, figK, 30)} fontWeight="800"
                fill={mine || (checked && right) ? (wantPos ? pal.sageT : pal.warmT) : pal.ink2}
                opacity={checked && !right && !mine ? 0.45 : 1}>
                {z.label}
              </text>
              {mine && !checked && (
                <text x={(z.x0 + z.x1) / 2} y={38} textAnchor="middle" fontSize={figPx(12.6, figK, 32)}
                  fill={TXT(shadeCol, dark)} fontWeight="800">✓</text>
              )}
            </g>
          )
        })}

        {/* everything from here down is decoration over the tap targets, so it
            must not swallow a tap meant for the zone underneath it */}
        <g style={{pointerEvents:"none"}}>
          <line x1={0} y1={SH_AXIS} x2={SH_W} y2={SH_AXIS} stroke={pal.ink2} strokeWidth={2.5}/>
          {/* After the commit, not before: drawn from the start, the curve
              answers the question by sitting above or below the line. */}
          {checked && <polyline points={shCurve(r.up)} fill="none" stroke={pal.ink} strokeWidth={6}
            strokeLinecap="round" strokeLinejoin="round" opacity={0.85}/>}
          {[SH_RL, SH_RR].map((cx, i) => (
            <circle key={i} cx={cx} cy={SH_AXIS} r={12}
              fill={checked ? (inclusive ? pal.ink : pal.card) : pal.bdr}
              stroke={pal.ink} strokeWidth={4}
              strokeDasharray={checked ? "none" : "5,4"}/>
          ))}
          <text x={SH_RL} y={SH_AXIS - 22} textAnchor="middle" fontFamily="'DM Mono',monospace"
            fontSize={figPx(11.8, figK, 30)} fontWeight="800" fill={pal.ink}>−1</text>
          <text x={SH_RR} y={SH_AXIS - 22} textAnchor="middle" fontFamily="'DM Mono',monospace"
            fontSize={figPx(11.8, figK, 30)} fontWeight="800" fill={pal.ink}>3</text>
        </g>
      </svg>

      {/* second decision: does the boundary travel with the region? */}
      <div style={{marginTop:"0.9rem"}}>
        <div style={{display:"flex", alignItems:"center", gap:"0.5rem", flexWrap:"wrap",
          marginBottom:"0.55rem"}}>
          <span style={{fontFamily:"'DM Mono',monospace", fontSize:"0.93rem", fontWeight:800,
            letterSpacing:"0.12em", textTransform:"uppercase", color:TXT(pal.warmT, dark),
            border:`1.5px solid ${pal.warm}`, borderRadius:999, padding:"0.1rem 0.6rem"}}>
            {tr("part 2", "parte 2")}
          </span>
          <span style={{fontFamily:"'Fraunces',serif", fontSize:"1.3rem", fontWeight:700,
            color:pal.ink, lineHeight:1.4}}>
            {tr("And the two roots themselves?", "E le due radici stesse?")}
          </span>
        </div>
        <div style={{display:"grid", gridTemplateColumns:"repeat(auto-fit,minmax(min(190px, 100%), 1fr))",
          gap:"0.6rem"}}>
          {/* Each choice wears a hue of its own from the start, and the
              bracket it would be written with, which is the notation the
              chapter spends a whole slide on. Two grey buttons told apart
              only by a filled or hollow dot made the reader read the words
              to find out what they were looking at. */}
          {[{v:true, mark:"●", br:"[ ]", t:tr("They come with it", "Entrano anche loro"), hue:pal.sage, hueT:pal.sageT},
            {v:false, mark:"○", br:"( )", t:tr("They stay out", "Restano fuori"), hue:pal.warm, hueT:pal.warmT}].map(({v,mark,br,t,hue,hueT}) => {
            const on = incl === v
            const showRight = checked && v === inclusive
            const showWrong = checked && on && v !== inclusive
            const c = showRight ? pal.sage : showWrong ? "#A32D2D" : on ? hue : `${hue}88`
            // The filled dot and the hollow dot ARE the question: which one
            // you pick is the answer. Unpicked, they were drawn in the border
            // colour, so before choosing you could not see which button was
            // which and had to go by the words alone. The border may stay a
            // surface; the mark has to be a mark.
            const markC = showRight || showWrong ? c : hueT
            return (
              <motion.button key={String(v)} whileHover={!checked ? {y:-3} : {}} whileTap={!checked ? {scale:0.97} : {}}
                onClick={() => { if (!checked) { setIncl(v); playSound("tick") } }}
                style={{display:"flex", alignItems:"center", gap:"0.65rem", padding:"0.8rem 0.95rem",
                  borderRadius:12, border:`2.5px solid ${c}`, cursor: checked ? "default" : "pointer",
                  minWidth:0,
                  background: on || showRight ? (dark ? `${c}22` : `${c}12`) : pal.card,
                  boxShadow: on && !checked ? `0 4px 16px ${hue}33` : "none",
                  fontFamily:"inherit", textAlign:"left", transition:"background 0.18s"}}>
                <span style={{display:"flex", flexDirection:"column", alignItems:"center",
                  gap:"0.1rem", flexShrink:0}}>
                  <span style={{fontFamily:"'DM Mono',monospace", fontSize:"1.4rem", fontWeight:900,
                    color:TXT(markC, dark), lineHeight:1}}>{mark}</span>
                  <span style={{fontFamily:"'DM Mono',monospace", fontSize:"0.93rem", fontWeight:800,
                    color:TXT(markC, dark), lineHeight:1, letterSpacing:"0.04em"}}>{br}</span>
                </span>
                <span style={{fontSize:"1.2rem", fontWeight:700, color:pal.ink, lineHeight:1.35,
                  minWidth:0, overflowWrap:"anywhere"}}>{t}</span>
              </motion.button>
            )
          })}
        </div>
      </div>

      {!checked ? (
        <>
          {missed && (
            <div style={{marginTop:"0.9rem"}}>
              <WrongNote dark={dark}>
                {missed === "roots"
                  ? tr(<>The stretches are right. It is the two roots: look only at the symbol,{" "}
                      <b>{r.op}</b>, and ask whether it carries <i>or equal to</i>. At a root y is
                      exactly 0, so that one word decides it.</>, <>I tratti sono giusti. Sono le due radici: guarda solo il simbolo,{" "}
                      <b>{r.op}</b>, e chiediti se contiene <i>o uguale</i>. In una radice y vale
                      esattamente 0, quindi decide quella parola.</>)
                  : missed === "zones"
                  ? tr(<>The roots are right. It is the stretches: <b>a {r.up ? "> 0" : "< 0"}</b>, so the
                      curve opens {r.up ? "upward" : "downward"} and is positive{" "}
                      {r.up ? "outside" : "between"} the roots. Then ask which side the symbol
                      wanted.</>, <>Le radici sono giuste. Sono i tratti: <b>a {r.up ? "> 0" : "< 0"}</b>, quindi la
                      curva si apre verso {r.up ? "l'alto" : "il basso"} ed è positiva{" "}
                      {r.up ? "fuori dalle" : "tra le"} radici. Poi chiediti quale lato voleva
                      il simbolo.</>)
                  : tr(<>Both halves need another look. Settle the stretches first, from the sign of{" "}
                      <b>a</b> alone, and only then go to the symbol and ask whether it carries{" "}
                      <i>or equal to</i>.</>, <>Tutte e due le metà vanno riviste. Decidi prima i tratti, dal solo segno di{" "}
                      <b>a</b>, e solo dopo passa al simbolo e chiediti se contiene{" "}
                      <i>o uguale</i>.</>)}
              </WrongNote>
            </div>
          )}
          <motion.button whileHover={ready ? {y:-2, scale:1.01} : {}} whileTap={ready ? {scale:0.98} : {}}
            onClick={check} disabled={!ready}
            /* Black is not one of this chapter's colours, and a flat black
               slab under a warm, coloured question reads as a different
               product. Both buttons here now use the accessible warm fill
               every other call to action in the module uses. */
            style={{width:"100%", marginTop:"1rem", padding:"1rem", borderRadius:16, border:"none",
              cursor: ready ? "pointer" : "default",
              display:"flex", alignItems:"center", justifyContent:"center", gap:"0.6rem",
              background: ready
                ? `linear-gradient(135deg, ${pal.warmF}, ${pal.warm})`
                : (dark ? "#2a2620" : "#e6ded1"),
              color: TXT(ready ? "#fff" : pal.ink2, dark),
              boxShadow: ready ? `0 8px 26px ${pal.warm}4d, inset 0 1px 0 rgba(255,255,255,0.22)` : "none",
              letterSpacing:"-0.01em",
              fontFamily:"'Fraunces',serif", fontSize:"1.3rem", fontWeight:800}}>
            {ready && !missed && (
              <motion.span aria-hidden="true"
                animate={{scale:[1,1.14,1]}}
                transition={{duration:1.9,repeat:Infinity,ease:"easeInOut"}}
                style={{display:"inline-block",fontSize:"1.12rem"}}>✦</motion.span>
            )}
            {missed ? tr("Commit again", "Conferma di nuovo") : ready ? tr("Commit to it", "Conferma") : tr("Tap a stretch, then answer the roots", "Tocca un tratto, poi rispondi sulle radici")}
          </motion.button>
        </>
      ) : (
        <motion.div initial={{opacity:0, y:8}} animate={{opacity:1, y:0}}
          className="kaus-cardx" style={{marginTop:"1rem", padding:"1.05rem 1.15rem", borderRadius:16,
            border:'2px solid #2D5A4E',
            background:"rgba(45,90,78,0.12)",
            display:"flex", flexDirection:"column", gap:"0.7rem"}}>
          {/* ONE LINE PER DEAL. Pi used to say the same sentence all three
              times, which stops being praise by the second deal and starts
              being furniture. Each line names the decision this particular
              deal turned on, so it is also true rather than only warm. */}
          <Coach mood="correct" size={36} showBubble autoSpeak dark={dark}
            message={tr(SHADE_PRAISE[idx % SHADE_PRAISE.length], SHADE_PRAISE_IT[idx % SHADE_PRAISE_IT.length])}/>

          <div style={{fontFamily:"'DM Mono',monospace", fontSize:"clamp(1.5rem,6vw,2rem)",
            fontWeight:900, color:pal.ink, textAlign:"center", padding:"0.7rem",
            borderRadius:12, background: dark ? "rgba(0,0,0,0.22)" : "rgba(255,255,255,0.7)",
            border:`2px solid ${pal.bdr}`}}>
            {phrase}
          </div>

          <div style={{fontSize:"1.3rem", color:pal.ink, lineHeight:1.7}}>
            {tr(<><b style={{color:pal.sandT}}>a {r.up ? "> 0" : "< 0"}</b>, so the curve is positive{" "}
            {r.up ? "outside" : "between"} the roots and negative {r.up ? "between" : "outside"} them.
            You were asked for the <b style={{color: TXT(wantPos ? pal.sageT : pal.warmT, dark)}}>
            {wantPos ? "positive" : "negative"}</b> side, and that is{" "}
            <b>{outside ? "the two outer stretches" : "the middle stretch"}</b>.</>,
            <><b style={{color:pal.sandT}}>a {r.up ? "> 0" : "< 0"}</b>, quindi la curva è positiva{" "}
            {r.up ? "fuori dalle" : "tra le"} radici e negativa {r.up ? "tra di esse" : "fuori da esse"}.
            Ti è stato chiesto il lato <b style={{color: TXT(wantPos ? pal.sageT : pal.warmT, dark)}}>
            {wantPos ? "positivo" : "negativo"}</b>, cioè{" "}
            <b>{outside ? "i due tratti esterni" : "il tratto centrale"}</b>.</>)}
          </div>
          <div style={{fontSize:"1.3rem", color:pal.ink, lineHeight:1.7}}>
            {inclusive
              ? tr(<>“{r.op}” carries <i>or equal to</i>, and at a root y is exactly 0, so the roots come with it.</>, <>“{r.op}” contiene <i>o uguale</i>, e in una radice y vale esattamente 0, quindi le radici entrano.</>)
              : tr(<>“{r.op}” is strict, and at a root y is exactly 0, so the roots stay out.</>, <>“{r.op}” è stretto, e in una radice y vale esattamente 0, quindi le radici restano fuori.</>)}
          </div>

          {idx + 1 < SHADE_ROUNDS.length && (
            <motion.button data-hold="" whileHover={{y:-2}} whileTap={{scale:0.97}} onClick={nextDeal}
              style={{alignSelf:"center", marginTop:"0.2rem", padding:"0.75rem 2rem", borderRadius:12,
                border:"none", cursor:"pointer", background:pal.warmF, color:"#fff",
                boxShadow:"0 4px 16px rgba(200,96,42,0.28)",
                fontFamily:"'Fraunces',serif", fontSize:"1.2rem", fontWeight:800}}>
              {tr("Next deal →", "Prossima mano →")}
            </motion.button>
          )}
        </motion.div>
      )}
    </div>
  )
}

// A parabola the size of a postage stamp: two roots, the curve, and the
// stretches that answer the question tinted. The grid below used to be four
// cells of mono text reading "a > 0 / y > 0 / outside", which a reader can
// only check against something they already believe. With the picture in the
// cell there is nothing to believe: the shaded stretches are where the curve
// is on the side that was asked for, and the word underneath is a label for
// what is drawn rather than a fact to be taken on trust.
function MiniParab({ up, region, col, dark }) {
  const pal = P(dark)
  const AX = 26, RL = 20, RR = 44, MID = 32
  // Same parabola every time, flipped when a < 0. Drawn as a polyline so the
  // crossings really are at the two root marks rather than near them.
  const S = 18 / 340
  const pts = []
  for (let x = 8; x <= 56; x += 2) {
    const v = ((x - MID) * (x - MID) - 144) * S
    // v is NEGATIVE at the vertex and positive out on the arms, and screen y
    // grows downward, so an upward parabola is AX − v: vertex below the
    // axis, arms climbing above it. Written the other way round the curves
    // came out mirrored, and half of them left the box.
    pts.push(`${x},${(up ? AX - v : AX + v).toFixed(1)}`)
  }
  const bands = region === "outside"
    ? [[4, RL], [RR, 60]]
    : [[RL, RR]]
  return (
    <svg viewBox="0 0 64 38" aria-hidden="true"
      style={{width:"100%", maxWidth:118, height:"auto", display:"block", margin:"0 auto 0.3rem"}}>
      {bands.map(([x1, x2], i) => (
        <rect key={i} x={x1} y={2} width={x2 - x1} height={34} fill={col} opacity={dark ? 0.26 : 0.18}/>
      ))}
      <line x1={3} y1={AX} x2={61} y2={AX} stroke={pal.ink2} strokeWidth={1}/>
      <polyline points={pts.join(" ")} fill="none" stroke={col} strokeWidth={2}
        strokeLinecap="round" strokeLinejoin="round"/>
      {[RL, RR].map(cx => (
        <circle key={cx} cx={cx} cy={AX} r={2.6} fill={pal.card} stroke={pal.ink} strokeWidth={1.4}/>
      ))}
    </svg>
  )
}

// The 2×2 the three deals have been filling in. Three cells are met by hand;
// the fourth never comes up and is left to the reader to say. What changed:
// the reader used to be asked for that fourth cell with nothing to go on but
// the three filled ones, which is a pattern-matching exercise and teaches the
// table rather than the reason. The reason is two lines of bracket counting
// and it now comes first, with a picture, so the missing cell is something
// to work out rather than something to guess.
function ShadeRule({ dark }) {
  const pal = P(dark)
  // `guess` holds only a RIGHT answer. The cell used to open on any answer
  // at all, so a reader who said "outside" was shown the answer and told
  // they were wrong in the same breath, with nothing left to do about it.
  const [guess, setGuess] = useState(null)
  const [missed, setMissed] = useState(false)
  const cells = [
    { a:"a > 0", want:"y > 0", ans:"outside", met:true,  up:true  },
    { a:"a > 0", want:"y < 0", ans:"between", met:false, up:true  },
    { a:"a < 0", want:"y > 0", ans:"between", met:true,  up:false },
    { a:"a < 0", want:"y < 0", ans:"outside", met:true,  up:false },
  ]
  return (
    <div style={{marginBottom:16}}>
      {/* WHY, BEFORE WHAT. Two brackets, and the only thing that changes
          from stretch to stretch is how many of them have gone negative. */}
      <div className="kaus-cardx" style={{borderRadius:16, padding:"1rem 1.1rem", marginBottom:"0.9rem",
        border:`2px solid ${pal.sand}`, background: dark ? `${pal.sand}14` : `${pal.sand}0a`}}>
        <div style={{fontFamily:"'DM Mono',monospace", fontSize:"0.93rem", fontWeight:800,
          letterSpacing:"0.11em", textTransform:"uppercase", color:TXT(pal.sandT, dark),
          marginBottom:"0.5rem"}}>
          {tr("where the table comes from", "da dove viene la tabella")}
        </div>
        <div style={{fontFamily:"'Fraunces',serif", fontSize:"1.4rem", fontWeight:700,
          color:pal.ink, lineHeight:1.4, marginBottom:"0.75rem"}}>
          {tr("Count how many brackets have gone negative. Nothing else is asked.", "Conta quante parentesi sono diventate negative. Non si chiede altro.")}
        </div>
        {/* the three stretches of (x + 1)(x − 3), with the bracket count */}
        <div style={{display:"grid",
          gridTemplateColumns:"repeat(auto-fit,minmax(min(140px, 100%), 1fr))", gap:"0.5rem"}}>
          {[
            {lab:tr("left of both", "a sinistra di entrambe"), br:"(−)(−)", sign:"+", col:pal.sage, colT:pal.sageT},
            {lab:tr("between them", "tra le due"), br:"(+)(−)", sign:"−", col:pal.warm, colT:pal.warmT},
            {lab:tr("right of both", "a destra di entrambe"), br:"(+)(+)", sign:"+", col:pal.sage, colT:pal.sageT},
          ].map(({lab,br,sign,col,colT}) => (
            <div key={lab} style={{borderRadius:12, padding:"0.6rem 0.6rem", textAlign:"center",
              minWidth:0, border:`2px solid ${col}`, background: dark ? `${col}14` : `${col}0a`}}>
              <div style={{fontFamily:"'DM Mono',monospace", fontSize:"0.93rem", fontWeight:800,
                letterSpacing:"0.06em", textTransform:"uppercase", color:pal.ink2,
                marginBottom:"0.2rem", overflowWrap:"anywhere"}}>{lab}</div>
              <div style={{fontFamily:"'DM Mono',monospace", fontSize:"1.2rem", fontWeight:800,
                color:pal.ink, lineHeight:1.3}}>{br}</div>
              <div style={{fontFamily:"'Fraunces',serif", fontSize:"1.7rem", fontWeight:900,
                color:TXT(colT, dark), lineHeight:1.1}}>{sign}</div>
            </div>
          ))}
        </div>
        <div style={{marginTop:"0.75rem", fontSize:"1.3rem", color:pal.ink, lineHeight:1.75}}>
          {tr(<>Outside the roots the two brackets agree, so their product is{" "}
          <b style={{color:pal.sageT}}>positive</b>. Between them exactly one has flipped, so it
          is <b style={{color:pal.warmT}}>negative</b>. That pattern belongs to the brackets and
          never changes.</>,
          <>Fuori dalle radici le due parentesi sono d'accordo, quindi il loro prodotto è{" "}
          <b style={{color:pal.sageT}}>positivo</b>. Tra le radici esattamente una si è girata, quindi
          è <b style={{color:pal.warmT}}>negativo</b>. Questo schema appartiene alle parentesi e non
          cambia mai.</>)}
        </div>
        <div style={{marginTop:"0.5rem", fontSize:"1.3rem", color:pal.ink, lineHeight:1.75}}>
          {tr(<>Then <b style={{color:pal.sandT}}>a multiplies the lot</b>. A positive a leaves the
          pattern alone; a negative a turns every sign on the line over at once. Nothing in the
          table below is a fourth fact, it is those two sentences read in four combinations.</>,
          <>Poi <b style={{color:pal.sandT}}>a moltiplica tutto</b>. Una a positiva lascia lo
          schema com'è; una a negativa gira ogni segno della retta in un colpo. Niente nella
          tabella qui sotto è un quarto fatto, sono quelle due frasi lette in quattro combinazioni.</>)}
        </div>
      </div>

      <div style={{display:"grid", gridTemplateColumns:"repeat(2, minmax(0,1fr))", gap:"0.6rem"}}>
        {cells.map((c, i) => {
          const open = c.met || guess !== null
          const col = c.ans === "outside" ? pal.sage : pal.warm
          return (
            <div key={i} style={{borderRadius:12, padding:"0.8rem 0.6rem", textAlign:"center",
              minWidth:0, border:`2px solid ${open ? col : pal.bdr}`,
              background: open ? (dark ? `${col}16` : `${col}0b`) : "transparent"}}>
              <div style={{fontFamily:"'DM Mono',monospace", fontSize:"1.2rem", fontWeight:800,
                color:pal.ink2, lineHeight:1.4}}>{c.a}</div>
              <div style={{fontFamily:"'DM Mono',monospace", fontSize:"1.2rem", fontWeight:800,
                color:pal.ink2, lineHeight:1.4, marginBottom:"0.45rem"}}>{c.want}</div>
              {open
                ? <MiniParab up={c.up} region={c.ans} col={col} dark={dark}/>
                : <div style={{height:0}}/>}
              <div style={{fontFamily:"'Fraunces',serif", fontSize:"1.3rem", fontWeight:800,
                color: TXT(open ? col : pal.bdr, dark), lineHeight:1.2}}>
                {open ? (c.ans === "outside" ? tr("outside", "fuori") : tr("between", "in mezzo")) : "?"}
              </div>
            </div>
          )
        })}
      </div>
      {guess === null ? (
        <div style={{marginTop:"0.85rem"}}>
          <div style={{fontFamily:"'Fraunces',serif", fontSize:"1.3rem", fontWeight:700,
            color:pal.ink, lineHeight:1.45, marginBottom:"0.55rem"}}>
            {tr(<>One case never came up. Work it out rather than guessing: an upward curve, and you
            are asking it for a negative value.</>,
            <>Un caso non è mai uscito. Ragionaci invece di tirare a indovinare: una curva rivolta
            verso l'alto, e le chiedi un valore negativo.</>)}
          </div>
          {missed && (
            <div style={{marginBottom:"0.7rem"}}>
              <WrongNote dark={dark}>
                {tr(<>Go back to the three stretches above. An upward curve is the one where a leaves
                the bracket pattern alone, so it is positive outside and negative{" "}
                <i>between</i>. This cell asks that curve for a negative value, and there is only
                one stretch where it has one.</>,
                <>Torna ai tre tratti qui sopra. Una curva rivolta verso l'alto è quella in cui a lascia
                com'è lo schema delle parentesi, quindi è positiva fuori e negativa{" "}
                <i>in mezzo</i>. Questa cella chiede a quella curva un valore negativo, e c'è un solo
                tratto in cui ne ha uno.</>)}
              </WrongNote>
            </div>
          )}
          <div style={{display:"grid", gridTemplateColumns:"repeat(auto-fit,minmax(min(170px, 100%), 1fr))", gap:"0.6rem"}}>
            {["outside", "between"].map(g => (
              <motion.button key={g} whileHover={{y:-2}} whileTap={{scale:0.97}}
                onClick={() => {
                  if (g === "between") { setGuess(g); setMissed(false); playSound("discover") }
                  else { setMissed(true); playSound("wrong") }
                }}
                style={{padding:"0.85rem", borderRadius:12, cursor:"pointer", background:pal.card,
                  border:`2.5px solid ${pal.bdr}`, fontFamily:"'Fraunces',serif",
                  fontSize:"1.3rem", fontWeight:800, color:pal.ink}}>
                {g === "outside" ? tr("outside", "fuori") : tr("between", "in mezzo")}
              </motion.button>
            ))}
          </div>
        </div>
      ) : (
        <motion.div initial={{opacity:0, y:6}} animate={{opacity:1, y:0}}
          style={{marginTop:"0.85rem", padding:"0.9rem 1.05rem", borderRadius:12,
            borderLeft:`6px solid ${pal.sage}`,
            background: dark ? `${pal.sage}14` : `${pal.sage}09`,
            fontSize:"1.3rem", color:pal.ink, lineHeight:1.7}}>
          {tr(<>Right, and you did not have to remember it. An upward curve keeps the bracket pattern,
          so the one stretch where it is negative is the dip between the roots, and that is the
          only place it can answer a request for a negative value.
          {" "}Read the four cells together and they say one thing:{" "}
          <b>when the sign of a and the side you want agree, it is outside; when they disagree,
          it is the middle.</b> With Δ = 0 the middle shrinks to the single root, and with
          Δ &lt; 0 there is no middle and no outside at all, only the one sign a gives the whole
          line.</>,
          <>Giusto, e non hai dovuto ricordarlo. Una curva verso l'alto tiene lo schema delle parentesi,
          quindi l'unico tratto in cui è negativa è l'avvallamento tra le radici, ed è l'unico
          posto in cui può rispondere a una richiesta di valore negativo.
          {" "}Leggi le quattro celle insieme e dicono una cosa sola:{" "}
          <b>quando il segno di a e il lato che vuoi sono d'accordo, è fuori; quando non lo sono,
          è in mezzo.</b> Con Δ = 0 il tratto in mezzo si riduce all'unica radice, e con
          Δ &lt; 0 non c'è né un in mezzo né un fuori, solo l'unico segno che a dà a tutta
          la retta.</>)}
        </motion.div>
      )}
    </div>
  )
}

function IneqSlideContent7({dark, next}) {
  const pal = P(dark)
  const [done, setDone] = useState(false)
  // The closing card asserts that the curve agreed every time, and it is now
  // entitled to: a deal only settles on a correct call, so three settled
  // deals are three the reader actually got.
  //
  // There used to be a scrollIntoView here, firing 120ms after the third
  // deal settled and pulling this block to the top of the window. It fired
  // before the layout had finished collapsing the dealer above it and before
  // the entry animation had run its 8px of travel, so it consistently
  // overshot and dropped the reader partway down the rule grid, past the
  // sentence that introduces it. The shared reveal anchor in Module.jsx
  // measures the first genuinely new element AFTER the page has resettled,
  // so it lands on the right line without this one guessing.

  return (
    <>
      <SlideIntro dark={dark} beats={[
        { mood:"exploring", eyebrow:"Coach Pi",
          text:tr("Three hands are dealt. Each time, shade the answer before the graph does.", "Si distribuiscono tre mani. Ogni volta, colora la risposta prima che lo faccia il grafico.") },
      ]}/>
      {/* "YOU HAVE THE WHOLE METHOD NOW. THREE ROUNDS TO FIND OUT." is half
          a recap and half a stage direction, and the eyebrow above it
          already says three rounds. The heading now carries the thing that
          makes the drill worth doing, which is that the roots never move
          and the answer keeps changing anyway. */}
      <SectionTitle dark={dark} accent={pal.warm} eyebrow={tr("Three rounds", "Tre giri")}>
        {tr("Same two roots every time.", "Le stesse due radici ogni volta.")}<br/>
        <span style={{color:pal.warmT}}>{tr("The answer changes anyway.", "La risposta cambia lo stesso.")}</span>
      </SectionTitle>

      <div style={{margin:"8px 0 16px"}}>
        <div style={{fontFamily:"'Fraunces',serif", fontSize:"1.4rem", fontWeight:700,
          color:pal.ink, lineHeight:1.5}}>
          {tr(<>Same two roots every time, <span style={{color:pal.warmT}}>−1</span> and{" "}
          <span style={{color:pal.warmT}}>3</span>. Only the curve and the symbol change.</>,
          <>Le stesse due radici ogni volta, <span style={{color:pal.warmT}}>−1</span> e{" "}
          <span style={{color:pal.warmT}}>3</span>. Cambiano solo la curva e il simbolo.</>)}
        </div>
      </div>

      {/* The dealer stays. It used to unmount the moment the third hand was
          settled, and the block that replaces it opens by saying "You shaded
          all three of those hands". */}
      <ShadeIt dark={dark} onAllDone={() => setDone(true)}/>

      {done && (
        <div>
          <motion.div initial={{opacity:0, y:8}} animate={{opacity:1, y:0}}
            style={{fontFamily:"'Fraunces',serif", fontSize:"1.4rem", fontWeight:800,
              color:pal.ink, lineHeight:1.45, marginBottom:"0.8rem"}}>
            {tr("Three hands played, and they were filling in the same grid the whole time.", "Tre mani giocate, e per tutto il tempo stavano riempiendo la stessa griglia.")}
          </motion.div>

          <ShadeRule dark={dark}/>

          {/* The three translations are three parallel facts, so they are
              three cards, each in the colour it wears on the graph above,
              rather than one crammed line with the payoff in a paragraph
              under it. */}
          <ConceptCard
            title={tr("Every inequality question is a graph question", "Ogni domanda su una disequazione è una domanda su un grafico")}
            accent={pal.sage}
            dark={dark}
          >
            <div style={{display:'grid', gridTemplateColumns:'repeat(auto-fit,minmax(min(170px, 100%), 1fr))', gap:'0.6rem'}}>
              {[
                { sym:'y > 0', col:pal.sage, what:tr('above the axis', 'sopra l\'asse') },
                { sym:'y < 0', col:pal.warm, what:tr('below the axis', 'sotto l\'asse') },
                { sym:'y = 0', col:pal.sand, what:tr('on the axis: the roots', 'sull\'asse: le radici') },
              ].map(({sym,col,what})=>(
                <div key={sym} style={{borderRadius:12, padding:'0.85rem 0.7rem', textAlign:'center',
                  border:`2px solid ${col}`, background: dark?`${col}16`:`${col}0b`}}>
                  <div style={{fontFamily:"'DM Mono',monospace", fontSize:'1.7rem', fontWeight:800,
                    color:TXT(col, dark), lineHeight:1.2}}>{sym}</div>
                  <div style={{fontSize:'1.15rem', color:pal.ink, lineHeight:1.45, marginTop:'0.25rem'}}>{what}</div>
                </div>
              ))}
            </div>
            <div style={{marginTop:'0.9rem', fontFamily:"'Fraunces',serif", fontSize:'1.38rem',
              fontWeight:700, color:pal.ink, lineHeight:1.45}}>
              {tr(<>The roots and the sign of a are <span style={{color:pal.sageT}}>everything you need</span>.</>,
              <>Le radici e il segno di a sono <span style={{color:pal.sageT}}>tutto ciò che ti serve</span>.</>)}
            </div>
            {/* This used to open by reporting a score: how many of the three
                the reader had got on the first commit. A deal can be taken
                again now, so there is no score to report and there never
                should have been one: what the three deals established is the
                same whether they went in first time or fourth. */}
            <div style={{marginTop:'0.4rem', fontSize:'1.2rem', color:pal.ink, lineHeight:1.7}}>
              {tr(<>You shaded all three of those hands from the sign of a and the symbol alone, and
              then the curve came out and agreed. That is the point of the dictionary:{" "}
              <b style={{color:pal.sageT}}>the picture and the answer cannot disagree</b>, so whichever
              one is easier in the moment is the one you use.</>,
              <>Hai colorato tutte e tre quelle mani dal solo segno di a e dal simbolo, e poi è
              uscita la curva e ti ha dato ragione. È questo il senso del dizionario:{" "}
              <b style={{color:pal.sageT}}>il disegno e la risposta non possono essere in disaccordo</b>, quindi
              usi quello che in quel momento è più comodo.</>)}
            </div>
            <div style={{marginTop:'0.6rem', fontSize:'1.18rem', fontWeight:600,color:pal.ink, lineHeight:1.7}}>
              {tr(<>Reach for the graph reading when you already have the roots and only need to know
              which side, and for <strong style={{color:pal.sageT}}>the algebra when you still have to find the roots in the first place</strong>.</>,
              <>Usa la lettura del grafico quando hai già le radici e ti serve solo sapere quale
              lato, e <strong style={{color:pal.sageT}}>l'algebra quando le radici devi ancora trovarle</strong>.</>)}
            </div>
          </ConceptCard>
          <Next dark={dark} onClick={next} label={tr("Two restrictions at once →", "Due vincoli insieme →")}/>
        </div>
      )}
    </>
  )
}

// ── S8: Systems (AND/OR) ──────────────────────────────────────────────────────
// Real, saturated colour throughout, large and clearly organised
// typography, and a live number-line visualization that animates as the
// student flips between AND and OR: the two input sets in their own colours,
// and the combined result growing and regrouping in a third.
function IneqSlideContent8({dark, next}) {
  const pal = P(dark)
  const [mode, setMode] = useState(null) // 'AND' | 'OR'
  const [seenAnd, setSeenAnd] = useState(false)
  const [seenOr, setSeenOr] = useState(false)
  const [mcqDone, setMcqDone] = useState(false)
  // Nothing on this slide answers before something is committed. With AND
  // and OR as two buttons that each print their own worked answer, the
  // surprising fact here (two restrictions joined by OR can cancel each
  // other and leave the whole line) arrives as something to read rather than
  // something the learner has just been wrong or right about. One call, taken
  // before either button is live, in the same shape S3 uses.

  function pick(m) {
    setMode(m)
    if (m === 'AND') setSeenAnd(true)
    if (m === 'OR') setSeenOr(true)
    playSound('discover')
  }

  // Number-line geometry: domain -6..6 mapped to 0-100%.
  // A RAY HAS TO RUN OFF THE LINE, NOT OFF THE CARD. Every ray segment
  // starts 8% outside the track and carries an arrowhead another 16px
  // beyond that, and the track used to be the full width of the card's
  // content box, so the two input bars ran out over the rounded border and
  // painted on top of it. The track is inset instead, by enough that the
  // overhang and its arrowhead land in the card's own padding: the geometry
  // of the overhang is untouched, it just has somewhere to go now. The tick
  // row below shares the inset, so the labels stay under their ticks.
  const TRACK_INSET = 20
  const pct = (x) => ((x - (-6)) / 12) * 100
  const P_1 = pct(-1), P1 = pct(1), P4 = pct(4)

  const setASegs = [
    { left: -8, width: P_1 + 8, arrowLeft: true },
    { left: P1, width: 100 - P1 + 8, arrowRight: true },
  ]
  const setBSegs = [
    { left: -8, width: P4 + 8, arrowLeft: true },
  ]
  const andSegs = [
    { left: -8, width: P_1 + 8, arrowLeft: true },
    { left: P1, width: P4 - P1 },
  ]
  const orSegs = [
    { left: -8, width: 116, arrowLeft: true, arrowRight: true },
  ]

  function renderTrack(segments, color, keyBase) {
    return (
      <div style={{position:'relative', height:36, margin:`0 ${TRACK_INSET}px 4px`}}>
        <div style={{position:'absolute', left:0, right:0, top:'50%', height:3,
          background:pal.bdr, borderRadius:2, transform:'translateY(-50%)'}}/>
        {[-1,0,1,4].map(x => (
          <div key={x} style={{position:'absolute', left:`${pct(x)}%`, top:'50%',
            width:3, height:14, background:pal.ink2, borderRadius:2,
            transform:'translate(-50%,-50%)'}}/>
        ))}
        <AnimatePresence>
          {segments.map((s,i) => (
            <motion.div key={keyBase+i}
              initial={{scaleX:0, opacity:0}} animate={{scaleX:1, opacity:1}}
              exit={{scaleX:0, opacity:0}}
              transition={{duration:0.45, delay:i*0.1, ease:'easeOut'}}
              style={{position:'absolute', left:`${s.left}%`, width:`${s.width}%`,
                top:'50%', marginTop:-9, height:18, borderRadius:999, background:color,
                transformOrigin:'left center', boxShadow:`0 3px 12px ${color}77`}}>
              {s.arrowLeft && <span style={{position:'absolute', left:-16, top:'50%',
                transform:'translateY(-50%)', color, fontSize:20, fontWeight:900}}>◀</span>}
              {s.arrowRight && <span style={{position:'absolute', right:-16, top:'50%',
                transform:'translateY(-50%)', color, fontSize:20, fontWeight:900}}>▶</span>}
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    )
  }


  return (
    <>
      <SlideIntro dark={dark} beats={[
        { mood:"idle", eyebrow:"Coach Pi",
          text:tr("Put two restrictions together and there are two ways to do it. How far either one reaches is never obvious.", "Metti insieme due vincoli e ci sono due modi per farlo. Fin dove arriva ciascuno dei due non è mai ovvio.") },
      ]}/>
      {/* THE HEADING REPEATED ITS OWN EYEBROW. "Two conditions at once"
          sat directly above "Two restrictions at once", which spends the
          first line of the page on a word swap. The surprise is the second
          line, so it is the whole heading now. */}
      <SectionTitle dark={dark} accent={pal.warm} eyebrow={tr("Two conditions at once", "Due condizioni insieme")}>
        {tr("Add a second restriction and the answer", "Aggiungi un secondo vincolo e la risposta")}<br/>
        <span style={{color:pal.warmT}}>{tr("can come out bigger than either one.", "può venire più grande di entrambi.")}</span>
      </SectionTitle>

      {/* One sentence, and it says what changes when a second condition
          arrives, which is the whole of the slide. An opener such as "Two
          conditions, on the table at once:" announces the furniture and
          connects to nothing. */}
      <p style={{color: pal.ink, fontSize: '1.22rem', lineHeight: 1.7, marginBottom: 18, fontFamily:"'Fraunces',serif"}}>
        {tr(<>Every solution set so far came from <b>one</b> inequality. A second one turning up does not
        hand you a second answer. It either <b style={{color:pal.sageT}}>cuts the first one down</b>{" "}
        or <b style={{color:pal.warmT}}>dissolves the restriction altogether</b>.</>,
        <>Finora ogni insieme di soluzioni veniva da <b>una</b> disequazione. Se ne arriva una seconda non
        ti dà una seconda risposta. O <b style={{color:pal.sageT}}>riduce la prima</b>{" "}
        o <b style={{color:pal.warmT}}>scioglie del tutto il vincolo</b>.</>)}
      </p>

      <div style={{display:'flex', gap:14, flexWrap:'wrap', marginBottom:20}}>
        <motion.div whileHover={{y:-3}} style={{
          flex:'1 1 220px', padding:'1.2rem 1.4rem', borderRadius:16,
          border:`3px solid ${pal.sage}`, background: dark?`${pal.sage}22`:`${pal.sage}14`,
          boxShadow: dark ? '0 4px 18px rgba(0,0,0,0.3)' : `0 4px 18px ${pal.sage}22`,
        }}>
          <div style={{fontFamily:"'DM Mono',monospace", color:pal.sageT, fontSize:'0.95rem',
            fontWeight:800, letterSpacing:'0.08em', textTransform:'uppercase', marginBottom:6}}>{tr("Condition A", "Condizione A")}</div>
          <div style={{color: pal.ink, fontWeight:800, fontSize:"1.7rem", fontFamily:"'Fraunces',serif"}}>x² − 1 &gt; 0</div>
          <div style={{color: pal.ink, fontSize: '1.15rem', marginTop: 8, fontWeight:600}}>
            → <span style={{color:pal.sageT}}>x &lt; −1 {tr("or", "oppure")} x &gt; 1</span>
          </div>
        </motion.div>
        <motion.div whileHover={{y:-3}} style={{
          flex:'1 1 220px', padding:'1.2rem 1.4rem', borderRadius:16,
          border:`3px solid ${pal.warm}`, background: dark?`${pal.warm}22`:`${pal.warm}14`,
          boxShadow: dark ? '0 4px 18px rgba(0,0,0,0.3)' : `0 4px 18px ${pal.warm}22`,
        }}>
          <div style={{fontFamily:"'DM Mono',monospace", color:pal.warmT, fontSize:'0.95rem',
            fontWeight:800, letterSpacing:'0.08em', textTransform:'uppercase', marginBottom:6}}>{tr("Condition B", "Condizione B")}</div>
          <div style={{color: pal.ink, fontWeight:800, fontSize:"1.7rem", fontFamily:"'Fraunces',serif"}}>x &lt; 4</div>
          <div style={{color: pal.ink, fontSize: '1.15rem', marginTop: 8, fontWeight:600}}>
            → <span style={{color:pal.warmT}}>{tr("everything left of 4", "tutto ciò che sta a sinistra di 4")}</span>
          </div>
        </motion.div>
      </div>

      {/* THE BET IS A QUESTION, SO IT IS A QUESTION CARD.
          Same story as the call on the sign-of-a slide: a crystal ball, a
          pill reading "call it before you look", two prose buttons and a
          verdict panel, all of it the card built again by hand, and locking
          on the first pick so a reader who guessed wrong never got to
          answer it. The two conditions above are the given, the surprise is
          Pi's hand-over, and the verdict splits into the reasoning for a
          right call and the note for a wrong one.
          That hand-over was the ask said back, with "nobody calls this one
          right" on the end, which is a claim about the reader rather than
          about the maths. The ask states what is at stake, so the hand-over
          does the other job: what kind of move this is, and when the only
          chance to make it is. */}
      <MCQ
        topic={tr("Which way lets everything through", "Quale modo fa passare tutto")}
        flavour="predict"
        accent={pal.sand}
        coachTip={tr("Guessing from the names of the two operations is what this question is built to catch. What settles it is one specific stretch of the line, and it is short.", "Tirare a indovinare dai nomi delle due operazioni è proprio ciò che questa domanda vuole cogliere. A decidere è un tratto preciso della retta, ed è corto.")}
        q={<>
          {/* THE QUESTION USED TO SHRINK ITSELF. The card that holds an ask
              already sets it at clamp(1.42rem, 3.2vw, 1.8rem), and a wrapper
              written at 1.3rem here overrode that and made the one line a
              reader has to act on smaller than the prose above it. Simone,
              on this very question: ingrandiscila. It inherits now. */}
          <div style={{fontWeight:700,color:pal.ink,lineHeight:1.35}}>
            {tr(<>A and B are both restrictions, yet one of the two ways of combining them lets{" "}
            <b style={{color:pal.sandT}}>every real number</b> through. Which one?</>,
            <>A e B sono entrambi vincoli, eppure uno dei due modi di combinarli lascia passare{" "}
            <b style={{color:pal.sandT}}>ogni numero reale</b>. Quale?</>)}
          </div>
        </>}
        options={[
          tr("∪  Either true: one of the two holding is enough", "∪  Almeno una vera: basta che ne valga una delle due"),
          tr("∩  Both true: A and B have to hold at the same x", "∩  Entrambe vere: A e B devono valere nella stessa x"),
        ]}
        wrongNotes={[
          null,
          tr("AND can only shrink. Asking for both at the same x keeps the overlap, so the result is never bigger than the smaller of the two pieces, and it has no way to grow to the whole line.", "E può solo restringere. Chiedere entrambe nella stessa x tiene la sovrapposizione, quindi il risultato non è mai più grande del più piccolo dei due pezzi, e non ha modo di crescere fino a tutta la retta."),
        ]}
        correct={0}
        hint={tr("Work out which numbers condition A leaves out, and write that stretch down. Then check whether condition B contains all of them, and ask which of the two combinations would hand them back.", "Trova quali numeri lascia fuori la condizione A, e scrivi quel tratto. Poi controlla se la condizione B li contiene tutti, e chiediti quale delle due combinazioni li restituirebbe.")}
        explanation={<>
          <ExSteps dark={dark} accent={pal.sand} steps={[
            tr(<>A keeps everything except the stretch from <strong>−1</strong> to <strong>1</strong>,
              so that short stretch is the only thing it is missing.</>, <>A tiene tutto tranne il tratto da <strong>−1</strong> a <strong>1</strong>,
              quindi quel tratto corto è l'unica cosa che gli manca.</>),
            tr(<>Every number in that stretch is below 4, so <strong>B contains the whole of what A is
              missing</strong>.</>, <>Ogni numero in quel tratto è sotto 4, quindi <strong>B contiene tutto ciò
              che manca ad A</strong>.</>),
            tr(<>Either-true asks a number to clear just one of the two tests, and now every real
              number clears at least one. <strong>Nothing is left out at all.</strong></>, <>Almeno-una-vera chiede a un numero di superare uno solo dei due test, e ora ogni numero
              reale ne supera almeno uno. <strong>Non resta fuori proprio niente.</strong></>),
          ]}/>
          <ExNote dark={dark} accent={pal.warm} label={tr("Why it feels wrong", "Perché sembra sbagliato")}>
            {tr(<>Both conditions are restrictions, and the instinct is that two restrictions together can
            only restrict further. That is true of AND. It is never true of OR.</>,
            <>Entrambe le condizioni sono vincoli, e l'istinto dice che due vincoli insieme possono
            solo vincolare di più. È vero per E. Non è mai vero per OPPURE.</>)}
          </ExNote>
        </>}
        wrongNote={tr("AND keeps only what is already inside both sets, so it can never reach further than the smaller of the two. It is the other one that can grow, and growing is what it would take to cover the whole line.", "E tiene solo ciò che è già dentro entrambi gli insiemi, quindi non può mai arrivare più lontano del più piccolo dei due. È l'altra che può crescere, e crescere è quello che servirebbe per coprire tutta la retta.")}
        takeaway={tr(<>OR is the one that can erase a restriction entirely. If the pieces between them already cover the line, the union is the line, however narrow each piece looked on its own.</>, <>OPPURE è quella che può cancellare del tutto un vincolo. Se i pezzi insieme coprono già la retta, l'unione è la retta, per quanto stretto sembrasse ogni pezzo da solo.</>)}
        dark={dark}
      />


      {/* The three tracks and the two arguments are what the question is
          about, so they are on the page while it is being asked. */}
      <>
      {/* data-hold: the whole point of this pair is watching the three
          tracks below redraw while you stand still. Any scroll at all on
          these presses hides the thing the press was for. */}
      <div data-hold="" style={{display: 'flex', gap: 12, marginBottom: 20}}>
        <motion.button whileHover={{ y: -3, scale: 1.03 }} whileTap={{ scale: 0.95 }}
          onClick={() => pick('AND')}
          style={{flex:1, padding:'1.1rem 10px', borderRadius:12, fontSize:'1.25rem', fontWeight:800,
            cursor:'pointer', border:`3px solid ${pal.sage}`,
            background: mode==='AND' ? pal.sageF : (dark?`${pal.sageF}1c`:`${pal.sageF}10`),
            color: TXT(mode==='AND' ? '#fff' : pal.sageT, dark),
            boxShadow: mode==='AND' ? `0 6px 20px ${pal.sage}55` : 'none', transition:'background .15s'}}>
          {tr("∩ AND (both true)", "∩ E (entrambe vere)")}
        </motion.button>
        <motion.button whileHover={{ y: -3, scale: 1.03 }} whileTap={{ scale: 0.95 }}
          onClick={() => pick('OR')}
          style={{flex:1, padding:'1.1rem 10px', borderRadius:12, fontSize:'1.25rem', fontWeight:800,
            cursor:'pointer', border:`3px solid ${pal.warm}`,
            background: mode==='OR' ? pal.warmF : (dark?`${pal.warmF}1c`:`${pal.warmF}10`),
            color: TXT(mode==='OR' ? '#fff' : pal.warmT, dark),
            boxShadow: mode==='OR' ? `0 6px 20px ${pal.warm}55` : 'none', transition:'background .15s'}}>
          {tr("∪ OR (either true)", "∪ OPPURE (almeno una vera)")}
        </motion.button>
      </div>

      <div style={{background:pal.card, border:`2px solid ${pal.bdr}`, borderRadius:16,
        padding:'1.4rem 1.6rem 1.2rem', marginBottom:20,
        boxShadow: dark?'0 4px 20px rgba(0,0,0,0.3)':'0 4px 20px rgba(0,0,0,0.07)'}}>
        <div style={{fontSize:'1.05rem', fontWeight:800, color:pal.sageT, marginBottom:6, fontFamily:"'DM Mono',monospace"}}>{tr("SET A", "INSIEME A")} · x² − 1 &gt; 0</div>
        {renderTrack(setASegs, pal.sage, 'a')}
        <div style={{fontSize:'1.05rem', fontWeight:800, color:pal.warmT, margin:'14px 0 6px', fontFamily:"'DM Mono',monospace"}}>{tr("SET B", "INSIEME B")} · x &lt; 4</div>
        {renderTrack(setBSegs, pal.warm, 'b')}
        <div style={{height:1, background:pal.bdr, margin:'18px 0 14px'}}/>
        <div style={{fontSize:'1.08rem', fontWeight:800, color:pal.sandT, marginBottom:6, fontFamily:"'DM Mono',monospace"}}>
          {!mode ? tr('PICK A MODE ABOVE ↑', 'SCEGLI UNA MODALITÀ QUI SOPRA ↑')
            : (seenAnd&&seenOr) ? tr('A ∩ B · BOTH, then A ∪ B · EITHER', 'A ∩ B · ENTRAMBE, poi A ∪ B · ALMENO UNA')
            : mode==='AND' ? tr('A ∩ B · where BOTH hold', 'A ∩ B · dove valgono ENTRAMBE') : tr('A ∪ B · where EITHER holds', 'A ∪ B · dove ne vale ALMENO UNA')}
        </div>
        {/* Both combined tracks stay once they have been drawn. Pressing OR
            used to delete the AND track and leave the reader comparing one
            thing with a memory of another. */}
        {(mode==='AND'||seenAnd) && renderTrack(andSegs, pal.sand, 'and')}
        {(mode==='OR'||seenOr) && renderTrack(orSegs, pal.sand, 'or')}
        {/* An empty rule, not empty air. With no mode picked the tick row
            used to float under 36px of nothing and read as a stranded row
            of numbers belonging to no axis. */}
        {!mode && <div style={{height:36, margin:`0 ${TRACK_INSET}px`, display:'flex', alignItems:'center'}}>
          <div style={{height:3, borderRadius:2, width:'100%',
            background: dark ? 'rgba(255,255,255,0.09)' : 'rgba(0,0,0,0.08)'}}/>
        </div>}
        <div style={{position:'relative', height:20, margin:`4px ${TRACK_INSET}px 0`}}>
          {[-1,0,1,4].map(x => (
            <span key={x} style={{position:'absolute', left:`${pct(x)}%`, transform:'translateX(-50%)',
              fontSize:'1rem', color:pal.ink2, fontFamily:"'DM Mono',monospace"}}>{fmtN(x)}</span>
          ))}
        </div>
      </div>
      </>

      {/* Both arguments accumulate. This was an AnimatePresence keyed on the
          live mode, so the second press deleted the first argument, and the
          slide's whole point is the contrast between the two. */}
      <>
        {(mode === 'AND' || seenAnd) && (
          <motion.div
            key="and"
            initial={{opacity: 0, y: 10}}
            animate={{opacity: 1, y: 0}}
            transition={{duration: 0.2}}
          >
            {/* A numbered ladder with a `math` line and a `why` line per
                rung turns one short argument into three cards to tick off.
                It is the same argument either way; written as a chain, each
                clause is the reason the next one is true, and the algebra
                sits inline where it is being used. */}
            {/* THE TWO MIDDLE STEPS USED TO BE SAID TWICE, once here in the
                chain and again in the two cards directly below, which are
                the better telling: a reader sees the two fates side by side
                instead of reading about them in order. So the chain carries
                the frame, the cards carry the fates, and nothing says the
                same thing twice. */}
            <StepChain dark={dark} col={pal.sage} label={tr("A and B", "A e B")} verdict={tr("Two pieces survive", "Sopravvivono due pezzi")}
              steps={[
                tr(<>A runs in two pieces, so hold B against each of them in turn.</>, <>A è fatto di due pezzi, quindi confronta B con ciascuno dei due, uno alla volta.</>),
                tr(<>Those two survivors never touch, so neither can be folded into the other and
                  the answer has to stay in two pieces: <b>x &lt; −1 or 1 &lt; x &lt; 4</b>.</>, <>Quei due sopravvissuti non si toccano mai, quindi nessuno dei due si può assorbire
                  nell'altro e la risposta deve restare in due pezzi: <b>x &lt; −1 oppure 1 &lt; x &lt; 4</b>.</>),
              ]}/>
            {/* Two different fates, a piece that survives whole and a piece
                that gets trimmed, plus the general law, are too much for one
                paragraph. A card each, then the law on its own line at a size
                that says it is the law. */}
            <div style={{display:'grid', gridTemplateColumns:'repeat(auto-fit,minmax(min(240px, 100%), 1fr))',
              gap:'0.65rem', marginTop:12}}>
              <div style={{borderRadius:12, padding:'0.85rem 1rem',
                border:`2px solid ${pal.sage}`, background: dark?`${pal.sage}16`:`${pal.sage}0b`}}>
                <div style={{fontFamily:"'DM Mono',monospace", fontSize:'1.15rem', fontWeight:800,
                  color:pal.sageT, marginBottom:'0.25rem'}}>x &lt; −1 {tr("survives whole", "sopravvive intero")}</div>
                <div style={{fontSize:'1.18rem', color:pal.ink, lineHeight:1.65}}>
                  {tr(<>Every number less than −1 is <b style={{color:pal.sageT}}>automatically</b> less
                  than 4, so the second condition asks nothing new of it.</>,
                  <>Ogni numero minore di −1 è <b style={{color:pal.sageT}}>automaticamente</b> minore
                  di 4, quindi la seconda condizione non gli chiede niente di nuovo.</>)}
                </div>
              </div>
              <div style={{borderRadius:12, padding:'0.85rem 1rem',
                border:`2px solid ${pal.warm}`, background: dark?`${pal.warm}16`:`${pal.warm}0b`}}>
                <div style={{fontFamily:"'DM Mono',monospace", fontSize:'1.15rem', fontWeight:800,
                  color:pal.warmT, marginBottom:'0.25rem'}}>x &gt; 1 {tr("gets trimmed", "viene tagliato")}</div>
                <div style={{fontSize:'1.18rem', color:pal.ink, lineHeight:1.65}}>
                  {tr(<>It reaches out to infinity while “x &lt; 4” cuts it off, so only the strip{" "}
                  <b style={{color:pal.warmT}}>between 1 and 4</b> makes it through.</>,
                  <>Arriva fino all'infinito mentre “x &lt; 4” lo taglia, quindi passa solo la striscia{" "}
                  <b style={{color:pal.warmT}}>tra 1 e 4</b>.</>)}
                </div>
              </div>
            </div>
            <div style={{fontFamily:"'Fraunces',serif", fontSize:'1.35rem', fontWeight:700,
              color:pal.ink, lineHeight:1.5, marginTop:12}}>
              {tr(<>AND never adds territory. It can only <span style={{color:pal.sageT}}>keep</span> or{" "}
              <span style={{color:pal.warmT}}>trim</span> it.</>,
              <>L'intersezione non aggiunge mai territorio. Può solo <span style={{color:pal.sageT}}>tenerlo</span> o{" "}
              <span style={{color:pal.warmT}}>tagliarlo</span>.</>)}
            </div>
          </motion.div>
        )}

        {(mode === 'OR' || seenOr) && (
          <motion.div
            key="or"
            initial={{opacity: 0, y: 10}}
            animate={{opacity: 1, y: 0}}
            transition={{duration: 0.2}}
          >
            {/* A numbered ladder with a `math` line and a `why` line per
                rung turns one short argument into three cards to tick off.
                It is the same argument either way; written as a chain, each
                clause is the reason the next one is true, and the algebra
                sits inline where it is being used. */}
            <div style={{fontSize:'1.3rem', color:pal.ink, lineHeight:1.78,
              padding:'0.95rem 1.15rem', borderRadius:12, borderLeft:`4px solid ${pal.warm}`,
              background: dark?`${pal.warm}12`:`${pal.warm}09`}}>
              {tr(<>An OR keeps anything either side allows, so everything <b>x &lt; −1</b> allows is
              allowed by <b>x &lt; 4</b> as well: that piece is swallowed whole, and the union is
              already just <b>x &lt; 4 or x &gt; 1</b>. Those two overlap between 1 and 4, which is
              what makes it bigger than either of them.</>,
              <>Con OPPURE resta tutto ciò che permette almeno una delle due condizioni, quindi tutto ciò che permette{" "}
              <b>x &lt; −1</b> lo permette anche <b>x &lt; 4</b>: quel pezzo viene inghiottito per intero, e l'unione
              è già semplicemente <b>x &lt; 4 oppure x &gt; 1</b>. Queste due si sovrappongono tra 1 e 4, ed è
              questo che la rende più grande di ciascuna delle due.</>)}
            </div>
            <div style={{fontSize:'1.3rem', color:pal.ink, lineHeight:1.78, marginTop:'0.6rem',
              padding:'0.95rem 1.15rem', borderRadius:12, borderLeft:`4px solid ${pal.warm}`,
              background: dark?`${pal.warm}12`:`${pal.warm}09`}}>
              {tr(<>And nothing is left out, because every real number is either at most 1, in which case
              it is below 4, or greater than 1. No number can fail both tests at once, so{" "}
              <b>no gap survives</b>.</>,
              <>E non resta fuori niente, perché ogni numero reale o è al massimo 1, e allora sta sotto 4,
              o è maggiore di 1. Nessun numero può fallire entrambi i test insieme, quindi{" "}
              <b>non sopravvive nessun buco</b>.</>)}
            </div>
            {/* The most surprising result on this slide is the answer, so it
                gets hero treatment rather than sitting as a bolded fragment
                in the middle of a paragraph. The boundary check that earns it
                sits under it as supporting detail, and the general warning
                closes the block. */}
            <div style={{marginTop:12, borderRadius:16, padding:'1.15rem 1.3rem',
              border:`2.5px solid ${pal.sand}`, background: dark?`${pal.sand}16`:`${pal.sand}0b`}}>
              <div style={{fontFamily:"'DM Mono',monospace", fontSize:'0.95rem', fontWeight:800,
                letterSpacing:'0.12em', textTransform:'uppercase', color:pal.sandT,
                textAlign:'center', marginBottom:'0.45rem'}}>
                {tr("Two restrictions, and the answer is", "Due vincoli, e la risposta è")}
              </div>
              <div style={{fontFamily:"'Fraunces',serif", fontSize:'clamp(1.8rem, 7vw, 2.4rem)',
                fontWeight:800, letterSpacing:'-0.02em', color:pal.sandT,
                textAlign:'center', lineHeight:1.2, marginBottom:'0.8rem'}}>
                {tr("every real number", "ogni numero reale")}
              </div>
              {/* A THIRD PROOF OF THE SAME THING. The paragraph above has
                  just shown that no number can fail both tests, which settles
                  every number at once including 4; checking 4 on its own
                  after that is the argument run again on one case, and a
                  reader who followed the first one is left wondering what
                  they missed.
                  AND THE LINE AFTER IT IS GONE TOO. "So OR can erase every
                  restriction it was handed, which is why you work it out
                  rather than guessing" is the closing line of the AND vs OR
                  card a screen below, written out here first. The hero above
                  is the surprise; it does not need a sentence telling the
                  reader to be surprised. */}
            </div>
          </motion.div>
        )}
      </>

      <AnimatePresence>
        {seenAnd && seenOr && (
          <motion.div
            initial={{opacity: 0, y: 10}}
            animate={{opacity: 1, y: 0}}
            transition={{duration: 0.25}}
            style={{marginTop: 8}}
          >
            {/* Two opposite laws plus a warning do not belong in one
                paragraph. The two laws are a contrast, so they are two
                bordered cards in the colours the tracks above use, and the
                warning closes on its own. */}
            <ConceptCard
              title={tr("AND vs OR", "E contro OPPURE")}
              formula={tr("AND = intersection  ·  OR = union", "E = intersezione  ·  OPPURE = unione")}
              accent={pal.warm}
              dark={dark}
            >
              <div style={{display:'grid', gridTemplateColumns:'repeat(auto-fit,minmax(min(240px, 100%), 1fr))', gap:'0.65rem'}}>
                <div style={{borderRadius:12, padding:'0.9rem 1rem',
                  border:`2px solid ${pal.sage}`, background: dark?`${pal.sage}16`:`${pal.sage}0b`}}>
                  <div style={{fontFamily:"'Fraunces',serif", fontSize:'1.45rem', fontWeight:800,
                    color:pal.sageT, lineHeight:1.25, marginBottom:'0.3rem'}}>{tr("AND can only shrink", "E può solo restringere")}</div>
                  <div style={{fontSize:'1.18rem', color:pal.ink, lineHeight:1.65}}>
                    {tr(<>It keeps only what is common to both sets, so the result is{" "}
                    <b style={{color:pal.sageT}}>never bigger than the smaller piece</b>, and often
                    smaller than either.</>,
                    <>Tiene solo ciò che è comune a entrambi gli insiemi, quindi il risultato non è{" "}
                    <b style={{color:pal.sageT}}>mai più grande del pezzo più piccolo</b>, e spesso è
                    più piccolo di entrambi.</>)}
                  </div>
                </div>
                <div style={{borderRadius:12, padding:'0.9rem 1rem',
                  border:`2px solid ${pal.warm}`, background: dark?`${pal.warm}16`:`${pal.warm}0b`}}>
                  <div style={{fontFamily:"'Fraunces',serif", fontSize:'1.45rem', fontWeight:800,
                    color:pal.warmT, lineHeight:1.25, marginBottom:'0.3rem'}}>{tr("OR can only grow", "OPPURE può solo crescere")}</div>
                  <div style={{fontSize:'1.18rem', color:pal.ink, lineHeight:1.65}}>
                    {tr(<>It keeps everything in at least one set, so the result is{" "}
                    <b style={{color:pal.warmT}}>at least as big as the bigger piece</b>, and if the
                    pieces overlap enough it swallows the gaps entirely, as you just saw.</>,
                    <>Tiene tutto ciò che sta in almeno un insieme, quindi il risultato è{" "}
                    <b style={{color:pal.warmT}}>grande almeno quanto il pezzo più grande</b>, e se i
                    pezzi si sovrappongono abbastanza inghiotte del tutto i buchi, come hai appena visto.</>)}
                  </div>
                </div>
              </div>
              <div style={{marginTop:'0.85rem', fontSize:'1.2rem', color:pal.ink, lineHeight:1.7}}>
                {tr(<>Knowing which direction a combination pushes in is not the same as knowing the
                answer, which is why you <b style={{color:pal.warmT}}>compare the actual sets</b>{" "}
                every time. You have just watched two real restrictions combine into no
                restriction at all.</>,
                <>Sapere in che direzione spinge una combinazione non è come sapere la
                risposta, ed è per questo che <b style={{color:pal.warmT}}>confronti gli insiemi veri</b>{" "}
                ogni volta. Hai appena visto due vincoli veri combinarsi in nessun
                vincolo.</>)}
              </div>
            </ConceptCard>
          </motion.div>
        )}
      </AnimatePresence>

      {seenAnd && seenOr && (
        <div style={{marginTop: 8}}>
          <MCQ
            topic={tr("Where both hold", "Dove valgono entrambe")}
            flavour="last"
            accent={pal.warm}
            coachTip={tr("Both sets are infinite and two of the options are infinite as well, so size is not what decides this one. Where the two sets sit is.", "Entrambi gli insiemi sono infiniti e lo sono anche due delle opzioni, quindi qui non decide la grandezza. Decide dove stanno i due insiemi.")}
            q={<>
              <div style={{display:"flex",flexWrap:"wrap",gap:"0.5rem",marginBottom:"0.6rem"}}>
                {[{t:tr("Set A:  x > 5", "Insieme A:  x > 5"),c:pal.sage},{t:tr("Set B:  x < 2", "Insieme B:  x < 2"),c:pal.warm}].map(({t,c})=>(
                  <span key={t} style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",
                    fontWeight:800,color:TXT(c, dark),padding:"0.35rem 0.85rem",borderRadius:999,
                    border:`2px solid ${c}`,background:dark?`${c}16`:`${c}0b`}}>{t}</span>
                ))}
              </div>
              <div style={{fontSize:"1.3rem",fontWeight:700,color:pal.ink,lineHeight:1.5}}>
                {tr(<>What is <b style={{color:pal.warmT}}>A AND B</b>?</>,
                <>Che cos'è <b style={{color:pal.warmT}}>A E B</b>?</>)}
              </div>
            </>}
            options={[tr("No x at all", "Nessuna x"), "2 < x < 5", tr("x < 2 or x > 5", "x < 2 oppure x > 5"), tr("all real numbers", "tutti i numeri reali")]}
            wrongNotes={[
              null,
              tr("That is the strip BETWEEN the two sets, and it belongs to neither of them. Test x = 3: it is not above 5, so it is not in A at all.", "Questa è la striscia TRA i due insiemi, e non appartiene a nessuno dei due. Prova x = 3: non è sopra 5, quindi non sta proprio in A."),
              tr("That is A OR B. It is bigger than either set on its own, and an AND can never hand back more than it was given.", "Questo è A OPPURE B. È più grande di ciascun insieme da solo, e una E non può mai restituire più di quanto le è stato dato."),
              tr("That would need every number to be above 5 and below 2 at once. Try 7: it clears the first condition and fails the second.", "Servirebbe che ogni numero stesse sopra 5 e sotto 2 insieme. Prova 7: supera la prima condizione e fallisce la seconda."),
            ]}
            correct={0}
            explanation={<>
              <ExSteps dark={dark} accent={pal.warm} steps={[
                tr(<>x &gt; 5 keeps everything to the right of 5. x &lt; 2 keeps everything to the left of 2. The two rays point away from each other.</>, <>x &gt; 5 tiene tutto ciò che sta a destra di 5. x &lt; 2 tiene tutto ciò che sta a sinistra di 2. Le due semirette puntano in direzioni opposte.</>),
                tr(<>AND wants both true at the same moment, and no number is both above 5 and below 2, so the overlap is <strong>empty</strong>.</>, <>E vuole entrambe vere nello stesso momento, e nessun numero sta insieme sopra 5 e sotto 2, quindi la sovrapposizione è <strong>vuota</strong>.</>),
                tr(<><strong>x &lt; 2 or x &gt; 5</strong> is the tempting one, and it is the OR of these two sets rather than the AND. It is also bigger than either of them, which is the one thing an AND can never be.</>, <><strong>x &lt; 2 oppure x &gt; 5</strong> è quella che tenta, ed è l'OPPURE di questi due insiemi, non la E. È anche più grande di entrambi, che è l'unica cosa che una E non può mai essere.</>),
              ]}/>
              {/* AN ExNote SAYING "AND CAN ONLY SHRINK" STOOD HERE, which
                  is the heading of the AND vs OR card directly above this
                  question and the last line of the step chain directly
                  above this note. Three tellings of one law inside one
                  slide. */}
            </>}
            takeaway={tr(<>Two rays pointing at each other meet in a finite strip, and two rays pointing away from each other meet nowhere at all.</>, <>Due semirette che puntano l'una verso l'altra si incontrano in una striscia finita, e due semirette che puntano in direzioni opposte non si incontrano da nessuna parte.</>)}
            hint={tr("Put 5 and 2 on one line and shade each set above it, one shading per set. Then look for any single number that both shadings sit over.", "Metti 5 e 2 sulla stessa retta e colora ciascun insieme sopra di essa, una colorazione per insieme. Poi cerca un numero solo che stia sotto entrambe le colorazioni.")}
            dark={dark}
            wrongNote={tr("Test a number against both conditions at once rather than against one of them. x = 7 is above 5 but it is not below 2, and x = 0 is below 2 but not above 5. Whichever number you reach for, it fails one of the two.", "Metti alla prova un numero con entrambe le condizioni insieme, non con una sola. x = 7 è sopra 5 ma non è sotto 2, e x = 0 è sotto 2 ma non sopra 5. Qualunque numero tu scelga, fallisce una delle due.")}
            onAnswer={(right) => { if (right) setMcqDone(true) }}
    />
        </div>
      )}

      {seenAnd && seenOr && mcqDone && <Next dark={dark} onClick={next} label={tr("Finish the chapter →", "Finisci il capitolo →")}/>}
    </>
  )
}

// ── The whole chapter, in one instrument ─────────────────────────────────────
// What stood here was a recap: six cards, each repeating a sentence the
// chapter had already earned, with a worked example folded inside. A reader
// who has just done the work does not need to be told what they did, and a
// reader who has not will not learn it from a card they tap and close.
//
// This is the alternative: every decision the chapter ever asked for, on one
// panel. The sign of a, what the discriminant left behind, and which symbol
// was written. Three dials, twenty-four combinations, and the answer written
// out in the interval notation from two slides back. Nothing is explained
// here. It is a thing to play with, and the point lands by itself the moment
// a reader finds the setting whose answer is "no x at all" and the setting
// whose answer is "every x there is".
// One dial of the chapter machine, at module level so that pressing one
// does not remount the other five.
function MachineDial({ on, onClick, onPress, children, col, dark }) {
  const pal = P(dark)
  return (
    <motion.button whileHover={{ y: -2 }} whileTap={{ scale: 0.96 }}
      onClick={() => { onPress(); onClick() }}
      style={{ flex: "1 1 72px", minWidth: 0, minHeight: 46, padding: "0.62rem 0.5rem",
        borderRadius: 12, whiteSpace: "nowrap",
        cursor: "pointer", fontFamily: "'DM Mono',monospace", fontSize: "1.12rem", fontWeight: 800,
        border: `2px solid ${on ? col : `${col}55`}`,
        background: on ? (dark ? `${col}26` : `${col}14`) : pal.card,
        color: TXT(on ? col : pal.ink2, dark), transition: "all 0.16s" }}>
      {children}
    </motion.button>
  )
}

function ChapterMachine({ dark }) {
  const pal = P(dark)
  const [up, setUp] = useState(true)       // sign of a
  const [kind, setKind] = useState("two")  // two | one | none
  const [op, setOp] = useState(">")
  const [touched, setTouched] = useState(0)

  // Roots are the chapter's own: −1 and 3 for two, a single 1 for the
  // repeated case, and nothing at all for the third.
  const RL = -1, RR = 3, RM = 1
  const wantPos = op === ">" || op === "≥"
  const strict = op === ">" || op === "<"

  // What the expression does, case by case. Written out rather than computed
  // from a formula, because every one of these is a sentence the chapter
  // argued for and a reader should be able to check it against their memory.
  let answer, why
  if (kind === "two") {
    const outside = up === wantPos
    answer = outside
      ? (strict ? "(−∞, −1) ∪ (3, ∞)" : "(−∞, −1] ∪ [3, ∞]").replace("∞]", "∞)")
      : (strict ? "(−1, 3)" : "[−1, 3]")
    why = outside
      ? tr(<>The sign of a and the side you want <b style={{color:pal.sageT}}>agree</b>, so the answer is the two outer stretches.</>, <>Il segno di a e il lato che vuoi <b style={{color:pal.sageT}}>sono d'accordo</b>, quindi la risposta sono i due tratti esterni.</>)
      : tr(<>They <b style={{color:pal.warmT}}>disagree</b>, so the answer is the dip between the roots.</>, <><b style={{color:pal.warmT}}>Non sono d'accordo</b>, quindi la risposta è l'avvallamento tra le radici.</>)
  } else if (kind === "one") {
    const matches = up === wantPos      // the side the curve actually lives on
    if (matches && strict)      { answer = "(−∞, 1) ∪ (1, ∞)"; why = tr(<>Everywhere except the one point where the curve touches down, which is <b>excluded</b> by a strict symbol.</>, <>Ovunque tranne l'unico punto in cui la curva tocca l'asse, che un simbolo stretto <b>esclude</b>.</>) }
    else if (matches && !strict){ answer = "(−∞, ∞)";          why = tr(<>The whole line, because the single touching point is allowed in too.</>, <>Tutta la retta, perché anche l'unico punto di contatto è ammesso.</>) }
    else if (!matches && strict){ answer = "no x at all";      why = tr(<>The curve never reaches that side, and the one point it does reach is on the axis, not past it.</>, <>La curva non raggiunge mai quel lato, e l'unico punto che raggiunge sta sull'asse, non oltre.</>) }
    else                        { answer = "{ 1 }";            why = tr(<>One single point: the repeated root, where the curve is exactly 0.</>, <>Un punto solo: la radice doppia, dove la curva vale esattamente 0.</>) }
  } else {
    const matches = up === wantPos
    answer = matches ? "(−∞, ∞)" : "no x at all"
    why = matches
      ? tr(<>No crossing at all, and a puts the whole curve on the side you asked for, so <b style={{color:pal.sageT}}>every x works</b>.</>, <>Nessun attraversamento, e a mette tutta la curva dal lato che hai chiesto, quindi <b style={{color:pal.sageT}}>va bene ogni x</b>.</>)
      : tr(<>No crossing, and the whole curve sits on the other side. <b style={{color:pal.warmT}}>Nothing works.</b></>, <>Nessun attraversamento, e tutta la curva sta dall'altro lato. <b style={{color:pal.warmT}}>Non va bene niente.</b></>)
  }

  // The picture. One polyline, the roots it actually has, and the answer
  // shaded on the axis underneath so the written set has something to be a
  // description of.
  //
  // Drawn on a SQUARE-ROOT scale, which is a schematic liberty taken on
  // purpose. On a true scale the arms of a parabola leave a 150px box within
  // a unit or two of the vertex, so the drawing becomes a short arc with the
  // interesting part squashed flat against the axis. Compressing the
  // vertical keeps the vertex, both roots and a decent length of both arms
  // in frame at once, and nothing here is being measured.
  const W = 300, H = 150, AX = 75, X0 = 18, X1 = 282
  const vertexX = kind === "two" ? 1 : kind === "one" ? RM : 0
  const k = kind === "two" ? -4 : kind === "one" ? 0 : 1.6   // value at the vertex
  const XMIN = vertexX - 4.5, XMAX = vertexX + 4.5
  const sx = (x) => X0 + ((Math.min(XMAX, Math.max(XMIN, x)) - XMIN) / (XMAX - XMIN)) * (X1 - X0)
  const disp = (v) => {
    const d = Math.sign(v) * Math.sqrt(Math.abs(v)) * 14
    return Math.max(-62, Math.min(62, d))
  }
  const pts = []
  for (let x = XMIN; x <= XMAX + 0.001; x += 0.1) {
    const v = (x - vertexX) * (x - vertexX) + k
    pts.push(`${sx(x).toFixed(1)},${(AX - (up ? disp(v) : -disp(v))).toFixed(1)}`)
  }
  const bands =
    answer === "no x at all" ? []
    : answer === "(−∞, ∞)" ? [[XMIN, XMAX]]
    : answer === "{ 1 }" ? []
    : kind === "one" ? [[XMIN, RM], [RM, XMAX]]
    : (up === wantPos) ? [[XMIN, RL], [RR, XMAX]]
    : [[RL, RR]]
  const dots = kind === "two" ? [RL, RR] : kind === "one" ? [RM] : []
  const none = answer === "no x at all"
  const bandCol = none ? "#A32D2D" : pal.sage

  // `Dial` used to be declared here, inside the render. A component
  // declared in a render body is a new component TYPE on every render, so
  // React threw all six dials away and built new ones on every press: the
  // whileTap spring was cut off mid-flight and the pressed button lost
  // focus. It lives at module level now, as MachineDial.
  const Dial = (props) => (
    <MachineDial {...props} dark={dark}
      onPress={() => { setTouched(t => t + 1); playSound("tick") }}/>
  )

  return (
    <div style={{ borderRadius: 20, border: `2.5px solid ${pal.sand}`, overflow: "hidden",
      marginBottom: "2rem", background: dark ? `${pal.sand}0e` : `${pal.sand}07` }}>
      <div style={{ padding: "0.8rem 1rem", background: dark ? `${pal.sand}1e` : `${pal.sand}12` }}>
        {/* THIS BAR SAID THE HEADING OVER IT AGAIN, word for word on the
            words that matter: the slide's own title is "Every quadratic
            inequality there is, on three dials" and sixty pixels below it
            this read "every answer in this chapter, on three dials", with a
            ✦ in front of it that is the only one in the app. The bar names
            the three dials instead, which is the one thing the title does
            not say and the reader needs before touching them. */}
        <div style={{ fontFamily: "'DM Mono',monospace", fontSize: "1.03rem", fontWeight: 800,
          letterSpacing: "0.13em", textTransform: "uppercase", color: TXT(pal.sandT, dark) }}>
          {tr("which way it opens · what Δ left you · the symbol", "da che parte si apre · cosa ti ha lasciato Δ · il simbolo")}
        </div>
        <div style={{ fontSize: "1.3rem", color: pal.ink, lineHeight: 1.65, marginTop: "0.3rem" }}>
          {tr(<>Move them and watch the answer rewrite itself. Some of these settings hand back something that looks like a mistake, and <b style={{color:pal.sandT,fontWeight:800}}>not one of them is</b>.</>,
          <>Muovili e guarda la risposta riscriversi da sola. Alcune di queste impostazioni restituiscono qualcosa che sembra un errore, e <b style={{color:pal.sandT,fontWeight:800}}>nessuna lo è</b>.</>)}
        </div>
      </div>

      <div style={{ padding: "0.9rem 1rem 1.1rem" }}>
        {[
          // These labels are set in small caps, which is house chrome, and
          // "the sign of a" came out of it as THE SIGN OF A: the one
          // lowercase variable in the chapter, read as a capital letter,
          // directly above two buttons that spell it a > 0 and a < 0. The
          // label names the thing the dial does instead, and carries no
          // variable for the caps to get hold of.
          { lab: tr("which way it opens", "da che parte si apre"), col: pal.warm, row: (
            <>
              <Dial on={up} col={pal.warm} onClick={() => setUp(true)}>⌣ a &gt; 0</Dial>
              <Dial on={!up} col={pal.warm} onClick={() => setUp(false)}>⌢ a &lt; 0</Dial>
            </>) },
          { lab: tr("what Δ left you", "cosa ti ha lasciato Δ"), col: pal.sage, row: (
            <>
              <Dial on={kind === "two"} col={pal.sage} onClick={() => setKind("two")}>Δ &gt; 0</Dial>
              <Dial on={kind === "one"} col={pal.sage} onClick={() => setKind("one")}>Δ = 0</Dial>
              <Dial on={kind === "none"} col={pal.sage} onClick={() => setKind("none")}>Δ &lt; 0</Dial>
            </>) },
          { lab: tr("the symbol you were given", "il simbolo che ti è stato dato"), col: pal.sand, row: (
            <>{[">", "≥", "<", "≤"].map(o => (
              <Dial key={o} on={op === o} col={pal.sand} onClick={() => setOp(o)}>y {o} 0</Dial>
            ))}</>) },
        ].map(({ lab, col, row }, i) => (
          // A ROW OF FOUR DIALS DOES NOT FIT A PHONE IN ONE LINE, and the
          // row was flex with no wrap, so on a narrow screen the four
          // symbol dials were squeezed to a few pixels each. They wrap now,
          // and each has a floor it will not go under. The three groups are
          // numbered because the block promises three dials and nothing on
          // it was counting them.
          <div key={lab} style={{ marginBottom: "0.8rem" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "0.5rem",
              marginBottom: "0.35rem" }}>
              <span aria-hidden="true" style={{ flexShrink: 0, width: 20, height: 20,
                borderRadius: "50%", display: "inline-flex", alignItems: "center",
                justifyContent: "center", fontFamily: "'DM Mono',monospace",
                fontSize:"max(12.4px, 0.78rem)", fontWeight: 800, color: TXT(col, dark),
                background: dark ? `${col}2e` : `${col}1c` }}>{i + 1}</span>
              <span style={{ fontFamily: "'DM Mono',monospace", fontSize: "0.93rem",
                fontWeight: 800, letterSpacing: "0.1em", textTransform: "uppercase",
                color: TXT(col, dark) }}>{lab}</span>
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "0.45rem" }}>{row}</div>
          </div>
        ))}

        <svg role="img" viewBox={`0 0 ${W} ${H}`}
          aria-label={tr(`A parabola opening ${up ? "upward" : "downward"} with ${dots.length === 2 ? "two roots" : dots.length === 1 ? "one repeated root" : "no roots"}, and the answer ${answer} shaded along the axis beneath it.`, `Una parabola che si apre verso ${up ? "l'alto" : "il basso"} con ${dots.length === 2 ? "due radici" : dots.length === 1 ? "una radice doppia" : "nessuna radice"}, e la risposta ${answer === "no x at all" ? "nessuna x" : answer} colorata lungo l'asse sotto di essa.`)}
          style={{ width: "100%", height: "auto", display: "block", marginTop: "0.5rem" }}>
          {bands.map(([b1, b2], i) => (
            <rect key={i} x={sx(b1)} y={AX - 4} width={sx(b2) - sx(b1)} height={9} rx={4}
              fill={bandCol} opacity={0.85}/>
          ))}
          <line x1={X0 - 10} y1={AX} x2={X1 + 10} y2={AX} stroke={pal.ink2} strokeWidth={1.6}/>
          <polyline points={pts.join(" ")} fill="none" stroke={up ? pal.warm : pal.sage}
            strokeWidth={3} strokeLinecap="round" strokeLinejoin="round"/>
          {dots.map(d => (
            <circle key={d} cx={sx(d)} cy={AX} r={6}
              fill={strict ? pal.card : pal.ink} stroke={pal.ink} strokeWidth={2.4}/>
          ))}
          {answer === "{ 1 }" && (
            <circle cx={sx(RM)} cy={AX} r={9} fill="none" stroke={pal.sage} strokeWidth={3}/>
          )}
        </svg>

        <div style={{ marginTop: "0.6rem", borderRadius: 12, padding: "0.85rem 1rem",
          border: `2px solid ${none ? "#A32D2D" : pal.sage}`,
          background: none ? (dark ? "rgba(163,45,45,0.14)" : "rgba(163,45,45,0.09)")
                           : (dark ? `${pal.sage}18` : `${pal.sage}0c`) }}>
          <div style={{ fontFamily: "'DM Mono',monospace", fontSize: "0.93rem", fontWeight: 800,
            letterSpacing: "0.12em", textTransform: "uppercase",
            color: TXT(none ? "#A32D2D" : pal.sageT, dark), marginBottom: "0.25rem" }}>
            {tr("the answer", "la risposta")}
          </div>
          <motion.div key={answer} initial={{ scale: 0.92, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
            transition={{ type: "spring", stiffness: 300, damping: 20 }}
            style={{ fontFamily: "'Fraunces',serif", fontSize: "clamp(1.5rem,6.4vw,2.05rem)",
              fontWeight: 800, letterSpacing: "-0.015em", lineHeight: 1.25,
              color: TXT(none ? "#A32D2D" : pal.sageT, dark), overflowWrap: "anywhere" }}>
            {answer === "no x at all" ? tr("no x at all", "nessuna x") : answer}
          </motion.div>
          <div style={{ marginTop: "0.35rem", fontSize: "1.2rem", color: pal.ink, lineHeight: 1.65 }}>
            {why}
          </div>
        </div>

        {touched < 3 && (
          <div style={{ marginTop: "0.8rem", borderRadius: 12, padding: "0.65rem 0.9rem",
            display: "flex", alignItems: "flex-start", gap: "0.6rem",
            borderWidth: 1, borderStyle: "dashed", borderColor: `${pal.sand}66`,
            background: dark ? `${pal.sand}10` : `${pal.sand}08` }}>
            <span aria-hidden="true" style={{ flexShrink: 0, fontSize: "1.03rem",
              lineHeight: 1.4 }}>🎯</span>
            <span style={{ fontSize: "1.2rem", color: pal.ink, lineHeight: 1.55 }}>
              {tr(<>Two settings in here are worth hunting for: one whose answer is{" "}
              <b style={{ color: TXT(pal.warmT, dark) }}>no x at all</b>, and one whose answer is{" "}
              <b style={{ color: TXT(pal.sageT, dark) }}>every x there is</b>.</>,
              <>Due impostazioni qui dentro meritano di essere cercate: una la cui risposta è{" "}
              <b style={{ color: TXT(pal.warmT, dark) }}>nessuna x</b>, e una la cui risposta è{" "}
              <b style={{ color: TXT(pal.sageT, dark) }}>ogni x che esiste</b>.</>)}
            </span>
          </div>
        )}
      </div>
    </div>
  )
}

// ── S9: Final check + go to practice ─────────────────────────────────────────
// A flowing recap rather than a quiz, ending in a LevelBadge and a call to
// action. The cards are large and colourful, each an accordion that reveals a
// worked example, a one-line recap, or a real-world trap specific to that
// skill. "Two things worth knowing" gets the same card treatment rather than
// small stacked paragraphs.
function IneqSlideContent9({dark, onGoToPractice}) {
  const pal = P(dark)

  // The six recap cards that lived here are gone, replaced by the
  // instrument above: the chapter does not need to be said back to a reader
  // who has just finished building it.

  // AND SO IS THE TRIVIA QUESTION. The last thing this chapter asked, with
  // the way out locked behind the answer, was which seventeenth-century
  // Englishman first printed the < sign. Its own heading said "just for
  // fun", which is an admission: it taught nothing about inequalities, it
  // was the only question on the slide, and it was what a reader carried out
  // of the chapter. The two cards above it are the real close, one of them
  // the seed of half of competition inequalities and the other what a region
  // is worth to an airline, and they now get the last word.

  return (
    <>
    <SlideIntro dark={dark} beats={[
      { mood:"challenge", eyebrow:"Coach Pi",
        text:tr("Between these three dials you can reach every answer this chapter can give. Go and find the strange ones.", "Con questi tre selettori raggiungi ogni risposta che questo capitolo può dare. Vai a cercare quelle strane.") },
    ]}/>
      <motion.div initial={{opacity:0,y:-8}} animate={{opacity:1,y:0}} style={{textAlign:"center", marginBottom:"1.6rem"}}>
        <div style={{display:"flex", alignItems:"center", justifyContent:"center", gap:"0.55rem", marginBottom:"0.7rem"}}>
          <div style={{width:20, height:3, borderRadius:2, background:pal.sage, flexShrink:0}}/>
          {/* "CHAPTER COMPLETE" NAMED THE READER'S PROGRESS, NOT THE SLIDE,
              and it was the only title bar in twenty-two chapters to do that,
              with the only emoji left in one. Every other chapter's last
              screen is named by what is on it. This one holds an instrument
              that reaches every case the chapter can state, so that is what
              the bar says, and the app's own closing screen is where being
              finished belongs. */}
          <div style={{fontFamily:"'DM Mono',monospace", fontSize:"1.03rem", fontWeight:800,
            color:pal.sageT, textTransform:"uppercase", letterSpacing:"0.18em"}}>
            {tr("Everything at once", "Tutto insieme")}
          </div>
        </div>
        {/* "YOU DIDN'T MEMORISE THIS CHAPTER, YOU BUILT IT PIECE BY PIECE"
            is praise, and the coach line on the same screen was saying the
            same thing in other words. Neither of them teaches anything, and
            a reader who did skim is simply being told something untrue. The
            heading names what is actually on the page. */}
        <h2 style={{fontFamily:"'Fraunces',serif", fontSize:"clamp(1.9rem,8vw,2.6rem)", fontWeight:800, color:pal.ink, margin:0, lineHeight:1.2}}>
          {tr("Every quadratic inequality there is,", "Ogni disequazione di secondo grado che esiste,")}<br/><span style={{color:pal.warmT}}>{tr("on three dials.", "su tre selettori.")}</span>
        </h2>
      </motion.div>

      <ChapterMachine dark={dark}/>

      {/* TWO SHORT DETOURS.
          These two cards used to read "Out in the world" and "A little
          history". The first said that bridges and power grids are designed
          inside a safe zone, which is true of almost any engineering and
          told the reader nothing they could keep; the second was a one-line
          teaser for the trivia question directly below it, so it spent a
          whole card saying "look down". Both have been replaced by things
          that stand on their own: a two-line proof the reader can follow to
          the end, and a named algorithm with a date. Neither asks for
          anything, which is the point of putting them after the recap. */}
      <div style={{marginBottom:"2rem"}}>
        <div style={{fontFamily:"'DM Mono',monospace", fontSize:"1.03rem", fontWeight:800,
          color:pal.sandT, textTransform:"uppercase", letterSpacing:"0.14em", marginBottom:"0.9rem", textAlign:"center"}}>
          {tr("✦ Two short detours", "✦ Due brevi deviazioni")}
        </div>
        <div style={{display:"flex", flexDirection:"column", gap:14}}>
          <motion.div initial={{opacity:0,y:10}} animate={{opacity:1,y:0}} transition={{delay:0.5}}
            whileHover={{y:-3}}
            className="kaus-cardx" style={{flex:"1 1 260px", minWidth:0, background: dark?`${pal.sage}18`:`${pal.sage}0e`,
              border:`2px solid ${pal.sage}66`, borderRadius:16, padding:"1.3rem 1.5rem"}}>
            <div style={{fontSize:"2rem", marginBottom:"0.5rem"}}>🎁</div>
            <div style={{fontWeight:800, color:pal.ink, fontSize:"1.2rem", marginBottom:"0.5rem"}}>
              {tr("An inequality you get for free", "Una disequazione che ottieni gratis")}
            </div>
            <p style={{color:pal.ink, fontSize:"1.2rem", lineHeight:1.7, margin:0, overflowWrap:"anywhere"}}>
              {tr(<>A square is never negative, so <b style={{color:pal.sageT}}>(a − b)² ≥ 0</b> is
              true for any two numbers at all. Open the bracket and the same statement reads{" "}
              <b className="kaus-nowrap" style={{color:pal.sageT}}>a² + b² ≥ 2ab</b>. Nothing was assumed along the way,
              so nothing can break it, and that one line is the seed of half the inequalities in
              competition maths.</>,
              <>Un quadrato non è mai negativo, quindi <b style={{color:pal.sageT}}>(a − b)² ≥ 0</b> è
              vera per due numeri qualsiasi. Sviluppa la parentesi e la stessa affermazione diventa{" "}
              <b className="kaus-nowrap" style={{color:pal.sageT}}>a² + b² ≥ 2ab</b>. Lungo la strada non si è supposto niente,
              quindi niente può romperla, e quella riga è il seme di metà delle disuguaglianze della
              matematica da competizione.</>)}
            </p>
          </motion.div>
          <motion.div initial={{opacity:0,y:10}} animate={{opacity:1,y:0}} transition={{delay:0.6}}
            whileHover={{y:-3}}
            className="kaus-cardx" style={{flex:"1 1 260px", minWidth:0, background: dark?`${pal.sand}18`:`${pal.sand}0e`,
              border:`2px solid ${pal.sand}66`, borderRadius:16, padding:"1.3rem 1.5rem"}}>
            <div style={{fontSize:"2rem", marginBottom:"0.5rem"}}>✈️</div>
            <div style={{fontWeight:800, color:pal.ink, fontSize:"1.2rem", marginBottom:"0.5rem"}}>
              {tr("What a region is worth", "Quanto vale una regione")}
            </div>
            <p style={{color:pal.ink, fontSize:"1.2rem", lineHeight:1.7, margin:0, overflowWrap:"anywhere"}}>
              {tr(<>An airline timetable is a few thousand inequalities, one for every crew hour and
              fuel load that must not be exceeded, and the answer is the best single point in the
              region they leave behind. <b style={{color:pal.warmT}}>George Dantzig</b> wrote the
              method that walks to that point in 1947, and it is still what plans most of the
              flights you have ever taken.</>,
              <>L'orario di una compagnia aerea è qualche migliaio di disequazioni, una per ogni ora di
              equipaggio e ogni carico di carburante da non superare, e la risposta è il miglior punto
              singolo nella regione che lasciano. <b style={{color:pal.warmT}}>George Dantzig</b> scrisse
              nel 1947 il metodo che cammina fino a quel punto, ed è ancora ciò che pianifica la maggior
              parte dei voli che hai preso.</>)}
            </p>
          </motion.div>
        </div>
      </div>

      {/* The way out is simply here now. It used to wait for the trivia
          question to be answered, which was a chapter holding its own exit
          hostage to a piece of history. There is no question left on this
          slide to wait for: the dials above take as long as a reader wants
          and ask nothing back. */}
      <div style={{textAlign:"center", marginTop:"0.8rem"}}>
        <LevelBadge dark={dark} label={tr("Quadratic Inequalities, complete", "Disequazioni di secondo grado, completato")}/>
        <motion.button onClick={()=>onGoToPractice?.()}
          whileHover={{y:-3, scale:1.03, boxShadow:"0 10px 26px rgba(200,96,42,0.4)"}} whileTap={{scale:0.97}}
          className="kaus-cardx" style={{marginTop:"1.2rem",padding:"1.1rem 3rem",background:pal.warmF,border:"none",
            borderRadius:12,color:"#fff",fontSize:"1.3rem",fontWeight:800,cursor:"pointer",
            boxShadow:"0 4px 14px rgba(200,96,42,0.25)",
            display:"block",margin:"1.2rem auto 0"}}>
          {tr("Go to Practice →", "Vai alla Pratica →")}
        </motion.button>
      </div>
    </>
  )
}

