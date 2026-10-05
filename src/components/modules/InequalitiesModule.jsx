import { useState, useEffect, useRef, useId, useCallback, createContext, useContext } from "react"
import { motion, AnimatePresence } from "framer-motion"
import { coachSay, piPresence, piSilence } from "../CoachOverlay"
import { stopSpeaking, CoachRead } from "../Coach"
import Coach, { estimateSpeechMs } from "../Coach"
import ChapterVoice from "../ChapterVoice"
import { CoachGuide } from "../CoachCompanion"
import AskBlock from "../AskBlock"

// ── Palette ───────────────────────────────────────────────────────────────────
const P = (dark) => ({
  ink:  dark ? "#e8e0d4" : "#1a1814",
  ink2: dark ? "#9e9080" : "#4a4540",
  bg2:  dark ? "#181510" : "#f2ede4",
  bdr:  dark ? "#2a2620" : "#ddd5c8",
  card: dark ? "#1a1714" : "#ffffff",
  warm: dark ? "#d4703a" : "#c8602a", warmT: dark ? "#d4703a" : "#b3541f",
  sage: dark ? "#4a8070" : "#2d5a4e", sageT: dark ? "#569182" : "#2d5a4e",
  sand: dark ? "#b89848" : "#a8893e", sandT: dark ? "#b89848" : "#7f6626",
})

// ── Shared UI primitives ───────────────────────────────────────────────────────
// These three primitives carry the visual weight of the module, so they are
// sized to match the rest of the app rather than left at body weight: a bold
// colored eyebrow over a large serif headline, card labels big enough to read
// as labels, and step numbers that are not tiny. `WorkedStep` takes an
// optional `why` line so a procedure step can carry its own reason instead of
// standing alone as something to memorize.
//
// Every Learn slide in this module inherits the heading treatment, which is
// three moderate moves: a 20x3px colored tick before the eyebrow, a graphic
// anchor that says "new section" before the word has even been read; an
// eyebrow a touch bigger and more widely tracked; and a heading about 17%
// larger and a notch heavier with tighter letter-spacing, so the extra size
// reads as considered rather than just bigger. `center` lays the eyebrow row
// out centered for the slides whose heading is centered.
const SectionTitle = ({ children, eyebrow, accent, dark, center }) => {
  const pal = P(dark)
  const ac = accent || pal.warm
  return (
    <div style={{ marginBottom:"1.3rem", textAlign: center?"center":"left" }}>
      {eyebrow && (
        <div style={{ display:"flex", alignItems:"center", gap:"0.55rem",
                      marginBottom:"0.6rem", justifyContent: center?"center":"flex-start" }}>
          <div style={{ width:20, height:3, borderRadius:2, background:ac, flexShrink:0 }}/>
          <div style={{ fontFamily:"'DM Mono',monospace", fontSize:"0.91rem", fontWeight:800,
                        color:ac, textTransform:"uppercase", letterSpacing:"0.16em" }}>
            {eyebrow}
          </div>
        </div>
      )}
      <h2 style={{ fontFamily:"'Fraunces',serif", fontSize:"2.28rem", fontWeight:800,
                    color:pal.ink, lineHeight:1.25, letterSpacing:"-0.015em", margin:0 }}>
        {children}
      </h2>
    </div>
  )
}

const ConceptCard = ({ title, formula, body, accent, dark, children }) => {
  const pal = P(dark)
  return (
    <div style={{ background:pal.card, border:`1px solid ${pal.bdr}`,
                  borderLeft:`5px solid ${accent||pal.warm}`,
                  borderRadius:"0 16px 16px 0", padding:"1.5rem 1.7rem",
                  marginBottom:"1.2rem",
                  boxShadow: dark?"0 2px 12px rgba(0,0,0,0.25)":"0 2px 12px rgba(0,0,0,0.06)" }}>
      {title && (
        <div style={{ fontFamily:"'DM Mono',monospace", fontSize:"0.85rem",
                      letterSpacing:"0.12em", textTransform:"uppercase",
                      color:accent||pal.warmT, fontWeight:700, marginBottom:"0.65rem" }}>
          {title}
        </div>
      )}
      {formula && (
        <div style={{ fontFamily:"'Fraunces',serif", fontSize:"1.6rem", color:pal.ink,
                      fontWeight:600, textAlign:"center", padding:"0.6rem 0",
                      marginBottom: body||children ? "0.8rem" : 0 }}>
          {formula}
        </div>
      )}
      {body && <div style={{ fontSize:"1.15rem", color:pal.ink, lineHeight:1.75 }}>{body}</div>}
      {children}
    </div>
  )
}

const WorkedStep = ({ n, label, math, why, accent, dark }) => {
  const pal = P(dark)
  return (
    <div style={{ display:"flex", gap:"1rem", marginBottom:"1rem", alignItems:"flex-start" }}>
      <div style={{ flexShrink:0, width:34, height:34, borderRadius:"50%",
                    background:accent||pal.warm, color:"#fff", fontSize:"0.95rem",
                    fontWeight:700, display:"flex", alignItems:"center",
                    justifyContent:"center", fontFamily:"'DM Mono',monospace",
                    boxShadow:`0 2px 8px ${accent||pal.warm}55` }}>
        {n}
      </div>
      <div style={{ flex:1, paddingTop:"0.05rem" }}>
        <div style={{ fontSize:"1.05rem", color:pal.ink, fontWeight:700, marginBottom:"0.15rem" }}>{label}</div>
        <div style={{ fontFamily:"'Fraunces',serif", fontSize:"1.12rem", color:accent||pal.warmT, marginBottom: why?"0.3rem":0 }}>{math}</div>
        {why && <div style={{ fontSize:"0.98rem", color:pal.ink2, lineHeight:1.6 }}>{why}</div>}
      </div>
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
// Reads its own slide's tally and says one true thing about it. Every branch is
// a fact about what just happened; none of them is praise for its own sake.
function SlideVerdict({ dark, accent, id }){
  const ctx = useContext(SlideCtx)
  const key = id || ctx
  const cur = SLIDE_TALLY[key]
  const n = cur ? cur.n : 0
  const [, bump] = useState(0)
  const [shown, setShown] = useState(false)
  useEffect(() => {
    const f = () => bump(x => x + 1)
    TALLY_SUBS.add(f)
    return () => { TALLY_SUBS.delete(f) }
  }, [])
  useEffect(() => {
    if (!n){ setShown(false); return }
    const r = requestAnimationFrame(() => setShown(true))
    return () => cancelAnimationFrame(r)
  }, [n])
  const pal = P(dark)
  if (!cur || n === 0) return null
  const ks = String(key)
  // A stable pick, not a random one: the same slide always says the same thing,
  // but two slides in a row never say it the same way.
  let h = 0
  for (let i = 0; i < ks.length; i++) h = (h * 31 + ks.charCodeAt(i)) % 9973
  const one = (arr) => arr[h % arr.length]
  const ring = [pal.warm, pal.sage, pal.sand].filter(Boolean)
  const col = accent || ring[h % (ring.length || 1)] || pal.ink2
  const first = cur.first, hints = cur.hints
  const missed = n - first
  const s = hints === 1 ? "" : "s"
  let mood = "idle", line = null
  if (n === 1 && first && !hints){
    mood = "correct"
    line = one([
      <>First time, no hint. Nothing on this slide was new to you.</>,
      <>One question, one answer, hint untouched. This slide asked you something you already had.</>,
      <>Straight through. Worth noticing which slides cost you nothing, because those are the ones
        you can move faster through next time.</>,
    ])
  } else if (n === 1 && first){
    mood = "correct"
    line = one([
      <>Straight through, with the hint open. Asking what a question means is not the same as not
        knowing the answer.</>,
      <>Right first time, after reading the hint. The hint told you what was being asked. The
        answer was still yours.</>,
    ])
  } else if (n === 1 && hints){
    mood = "thinking"
    line = one([
      <>Hint open, and it still took {cur.tries === 2 ? "a second go" : cur.tries + " goes"}. That
        is the most useful shape this can take: the hint was not the missing piece, so now you know
        which step was.</>,
      <>You read the hint and were still wrong first time, so the gap was not in the wording. It
        was in the step underneath it, and you have just found out where.</>,
    ])
  } else if (n === 1){
    mood = "thinking"
    line = one([
      <>You came back to it. Coming back is the part that counts: the answer you get after being
        wrong is the only one you can be sure is yours.</>,
      <>It took you more than one go, so this is the version of the slide you will still have next
        week. The ones that go straight through are the ones that fade.</>,
    ])
  } else if (missed === 0 && hints === 0){
    mood = "correct"
    line = one([
      <>All {n} first time and you never opened a hint. This slide had nothing to teach you, which
        is worth knowing before you spend an afternoon on the next one.</>,
      <><b style={{ color: col }}>{n}</b> for {n}, no hints. Nothing here was new, so the useful
        thing you just learned is that you can move quicker through this part than you thought.</>,
      <>All {n} landed first time with the hints untouched. Take the free pass, and spend what you
        saved on the slide that fights back.</>,
    ])
  } else if (missed === 0){
    mood = "correct"
    line = one([
      <>All {n} first time, with {hints} hint{s} opened. Opening a hint is asking a question, and
        asking a question is the entire activity here.</>,
      <>{n} out of {n}, with {hints} hint{s} read along the way, and{" "}
        {hints === 1 ? "it cost you nothing" : "not one of them cost you an attempt"}. A hint you
        open before answering is a question you asked, not one you failed.</>,
    ])
  } else if (first === 0){
    mood = "thinking"
    line = one([
      <>Not one of those {n} landed first time, and nothing has gone wrong. You have just found out
        precisely which step you do not have yet, which is more than most people get out of an hour
        of reading.</>,
      <>{n} questions, {cur.tries} attempts in all, and not one of them went in first time. That is
        not a bad slide. That is the slide where the thing you were missing finally showed
        itself.</>,
    ])
  } else {
    mood = "thinking"
    line = one([
      <><b style={{ color: col }}>{first}</b> of {n} first time. {missed === 1
        ? <>The one you had to come back to is the one that will still be here next week, so it is
            worth a second look before you move on.</>
        : <>The {missed} you had to come back to are the ones that will still be here next week, so
            they are the ones worth a second look before you move on.</>}</>,
      <><b style={{ color: col }}>{first}</b> landed straight away and {missed} did not. The {missed === 1
        ? "one that fought back is the only part" : "ones that fought back are the only part"} of
        this slide worth re-reading.</>,
    ])
  }
  return (
    <div style={{ display:"flex", alignItems:"flex-start", gap:"0.85rem", flexWrap:"wrap",
      margin:"1.1rem 0 0.2rem", padding:"0.9rem 1.05rem", borderRadius:15,
      border:`1.5px solid ${col}55`, background: dark ? `${col}12` : `${col}0a`,
      opacity: shown ? 1 : 0, transform: shown ? "none" : "translateY(8px)",
      transition:"opacity 0.45s ease, transform 0.45s ease" }}>
      <div style={{ flexShrink:0, marginTop:"-0.2rem" }}>
        <Coach mood={mood} size={48} showBubble={false} autoSpeak={false} dark={dark}/>
      </div>
      <div style={{ flex:"1 1 230px", minWidth:0 }}>
        <div style={{ fontFamily:"'DM Mono',monospace", fontSize:"0.76rem", fontWeight:800,
          letterSpacing:"0.16em", textTransform:"uppercase", color:col, marginBottom:"0.25rem" }}>
          how that went
        </div>
        <div style={{ fontSize:"1.12rem", color:pal.ink2, lineHeight:1.65 }}>{line}</div>
      </div>
    </div>
  )
}


// Some slides ask their questions inline rather than through a question card: a
// list of options with their own click handler. Those call this instead, with a
// key of their own choosing, so several questions on one slide stay apart.
function useSlideTallies(){
  const ctx = useContext(SlideCtx)
  const st = useRef({})
  const slot = (k) => st.current[k] || (st.current[k] = { t:0, h:false, d:false })
  const hint = (k) => { slot(k).h = true }
  const mark = (k, ok) => {
    const e = slot(k)
    if (e.d) return
    e.t += 1
    if (ok){ e.d = true; record(ctx, { firstTry: e.t === 1, usedHint: e.h, tries: e.t }) }
  }
  return { mark, hint }
}

// Every question goes through here, so the slide it sits on knows how it
// went. The card itself is untouched: this wrapper only watches.
function MCQ(props){
  const tally = useSlideTally(props.slide)
  const outer = props.onAnswer
  return <MCQInner {...props} onHintOpen={tally.onHint}
    onAnswer={(ok)=>{ tally.mark(ok); outer && outer(ok) }}/>
}
function MCQInner({onHintOpen, q,options,correct,explanation,takeaway,hint,dark,onAnswer,topic="Check the idea",accent,coachTip,bridge,flavour,correctMsgRef:sharedCorrectRef,wrongMsgRef:sharedWrongRef}){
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
  // The read below the question waits for the bridge above it.
  //
  // The challenge is a self-contained arena rather than a question to scroll
  // down to and a static list to scroll through: its own bordered, tinted
  // panel with a corner glow, the question in a card of its own at 1.55rem,
  // and the options in a responsive grid with one hue per letter, dealt in
  // one at a time. See _EXPLANATION_STANDARD.md part 3.
  return (
    <div style={{position:"relative",overflow:"hidden",borderRadius:20,
      border:`2px solid ${col}4d`,padding:"1.25rem 1.35rem 1.35rem",marginTop:"1.2rem",
      background:dark?`linear-gradient(150deg, ${col}16, rgba(0,0,0,0.18) 62%)`
        :`linear-gradient(150deg, ${col}0f, rgba(255,255,255,0.7) 62%)`,
      boxShadow:dark?`0 10px 34px ${col}22`:`0 10px 30px ${col}1a`}}>
      <div aria-hidden="true" style={{position:"absolute",top:-70,right:-60,width:200,height:200,
        borderRadius:"50%",background:col,opacity:dark?0.14:0.09,filter:"blur(60px)",pointerEvents:"none"}}/>
      <div style={{position:"relative"}}>
        <CoachBridge dark={dark} bridge={bridge} answered={sel!==null}/>
        <ChallengeHead dark={dark} accent={col} topic={topic} flavour={flavour}/>
      </div>
      <div style={{position:"relative",borderRadius:15,padding:"0.95rem 1.1rem",
        border:`1.5px solid ${col}45`,background:dark?"rgba(0,0,0,0.22)":"rgba(255,255,255,0.72)",
        marginBottom:"1rem"}}>
        <AskBlock node={q} col={col} dark={dark}/>
        {/* Pi's read of the question, under the ask. Without this render the
            `coachTip` destructured above is written and never seen. */}
        <CoachRead tip={coachTip} dark={dark} col={col} id="ineq-mcq"/>
      </div>
      {hint&&<div style={{position:"relative"}}><HintButton dark={dark} hint={hint} accent={col} onOpen={onHintOpen}/></div>}
      <div style={{position:"relative",display:"flex",alignItems:"center",gap:"0.5rem",marginBottom:"0.55rem"}}>
        <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.74rem",fontWeight:800,
          letterSpacing:"0.14em",textTransform:"uppercase",color:pal.ink2}}>
          {sel===null?`Pick one of ${options.length}`:ok?"Solved":"Try another"}
        </span>
        <span style={{flex:1,height:1,background:pal.bdr}}/>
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
          const isSelected=sel===i
          const isCorrectPick=isSelected&&ok
          const isWrongPick=isSelected&&!ok
          const dimmed=sel!==null&&!isSelected&&!ok
          let bg=dark?"rgba(255,255,255,0.03)":"#fff",brd=`${hue}55`,txt=pal.ink,fw=600,sh="none"
          if(isCorrectPick){bg=dark?"rgba(45,90,78,0.24)":"rgba(45,90,78,0.1)";brd="#2D5A4E";txt=pal.sage;fw=800;sh="0 6px 20px rgba(45,90,78,0.28)"}
          if(isWrongPick){bg=dark?"rgba(163,45,45,0.22)":"rgba(163,45,45,0.08)";brd="#A32D2D";txt="#A32D2D";sh="0 6px 20px rgba(163,45,45,0.22)"}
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
                setReaction(right ? pickVariant(MCQ_CORRECT_LINES,correctMsgRef) : pickVariant(MCQ_WRONG_LINES,wrongMsgRef))
                if(right){playSound("discover");onAnswer(true)}
                else{playSound("wrong");onAnswer(false)}
              }}
              style={{padding:"0.95rem 1.05rem",borderRadius:15,border:`2px solid ${brd}`,
                textAlign:"left",fontSize:"1.18rem",lineHeight:1.4,
                cursor:ok?"default":"pointer",background:bg,color:txt,fontWeight:fw,
                display:"flex",alignItems:"center",gap:"0.8rem",width:"100%",fontFamily:"inherit",
                boxShadow:sh}}>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",width:36,height:36,flexShrink:0,
                fontWeight:800,display:"flex",alignItems:"center",justifyContent:"center",borderRadius:12,
                background:isCorrectPick?"#2D5A4E":isWrongPick?"#A32D2D":`${hue}1f`,
                border:`1.5px solid ${isCorrectPick?"#2D5A4E":isWrongPick?"#A32D2D":`${hue}80`}`,
                color:(isCorrectPick||isWrongPick)?"#fff":hue}}>
                {isCorrectPick?"✓":isWrongPick?"✗":String.fromCharCode(65+i)}
              </span>
              <span style={{minWidth:0}}>{opt}</span>
            </motion.button>
          )
        })}
      </div>
      {sel!==null&&
        <motion.div initial={{opacity:0,y:ok?-4:4}} animate={{opacity:1,y:0}}
          transition={{type:ok?"spring":"tween",stiffness:350,duration:0.35}}
          style={{position:"relative",marginTop:"1rem",padding:"1.05rem 1.2rem",borderRadius:14,
            background:ok?"rgba(45,90,78,0.12)":"rgba(163,45,45,0.1)",
            border:`2px solid ${ok?"#2D5A4E":"#A32D2D"}`,display:"flex",flexDirection:"column",gap:"0.7rem",
            boxShadow:ok?"0 6px 22px rgba(45,90,78,0.18)":"0 6px 22px rgba(163,45,45,0.15)"}}>
          {/* Coach's own enlarged Bubble sub-component carries the header,
              and sits on its own row above the full-width explanation instead
              of squeezed beside a tiny avatar. */}
          <Coach mood={ok?"correct":"wrong"} message={reaction || (ok?"Correct!":"Not quite")} size={50} showBubble autoSpeak dark={dark}/>
          <Takeaway dark={dark}>{takeaway}</Takeaway>
          <Reasoning dark={dark}>{explanation}</Reasoning>
        </motion.div>}
    </div>
  )
}




// Anti-immediate-repeat helper for varied-phrasing coach lines: picks a
// random variant but never the same index twice in a row (skipped when
// there's only one variant to pick from).
function pickVariant(arr, ref) {
  if (arr.length <= 1) return arr[0]
  let idx = Math.floor(Math.random() * arr.length)
  if (idx === ref.current) idx = (idx + 1) % arr.length
  ref.current = idx
  return arr[idx]
}

// Pi's reaction lives INSIDE every question's own feedback box instead of
// depending on the peripheral corner avatar. Warm, varied lines for both
// outcomes so no answer in the module gets the same flat
// "Correct!"/"Not quite" header twice in a row.
const MCQ_CORRECT_LINES = [
  "Yes, and you followed the sign through rather than the numbers.",
  "That's it. You are reading where it flips instead of guessing.",
  "The sign method, run clean. Nothing else was needed.",
  "Right. That is the move that cracks every inequality from here on.",
  "Correct, and it was reasoning about signs, not a lucky pick.",
  "Yes, and you never plugged in a single number.",
  "Right. You went where the boundary actually led.",
  "Got it in one. That instinct is the whole point of this chapter.",
]
const MCQ_WRONG_LINES = [
  "No. Check which side of the root you are actually standing on.",
  "Not that one. Look at the sign of the factor, not its size.",
  "Nope, though a natural place to guess from. Walk the sign chart again.",
  "Not it. Re-trace the boundary and it falls out.",
  "No, and it costs you nothing. Go through the regions once more.",
  "A sign is off somewhere. Easiest slip there is, try again.",
  "Not that one. Ask whether the inequality flips at that step.",
]

let _actx=null
function _ac(){try{if(!_actx)_actx=new(window.AudioContext||window.webkitAudioContext)();if(_actx.state==="suspended")_actx.resume();return _actx}catch(e){return null}}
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
        <IneqSlideContent9 dark={dark} onGoToPractice={onGoToPractice} next={next}/> },
  ]
}




function SlideRenderer({ content, next, onGoToPractice, onComplete, hookPlayed, setHookPlayed, signPlayed, setSignPlayed, dirPlayed, setDirPlayed, specialPlayed, setSpecialPlayed, dark }) {
  return content({ next, onGoToPractice, onComplete, hookPlayed, setHookPlayed, signPlayed, setSignPlayed, dirPlayed, setDirPlayed, specialPlayed, setSpecialPlayed, dark })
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
  const [slide, setSlide] = useState(startSlide||0)
  // Per-slide playground state
  const [hookPlayed,    setHookPlayed]    = useState(false)
  const [signPlayed,    setSignPlayed]    = useState(false)
  const [dirPlayed,     setDirPlayed]     = useState(false)
  const [specialPlayed, setSpecialPlayed] = useState(false)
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
    const nextSlide = Math.min(slide + 1, slides.length - 1)
    setSlide(nextSlide)
    setVisited(v => v.has(nextSlide) ? v : new Set(v).add(nextSlide))
    setTimeout(()=>{
      window.scrollTo({top:0,behavior:"smooth"})
      document.documentElement.scrollTo({top:0,behavior:"smooth"})
      document.body.scrollTo({top:0,behavior:"smooth"})
    },80)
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

        <div style={{ display:"flex", alignItems:"center", gap:"1.2rem", flexWrap:"wrap",
                      marginBottom:"1.3rem", paddingTop:"0.6rem" }}>
          <div style={{ fontFamily:"'Fraunces',serif", fontSize:"2.6rem", fontWeight:500 }}>
            <span style={{ color:pal.sandT }}>a</span><span style={{ color:pal.ink }}> ≤ </span>
            <span style={{ color:pal.warmT }}>x</span><span style={{ color:pal.ink }}> ≤ </span>
            <span style={{ color:pal.sageT }}>b</span>
          </div>
          <svg width="150" height="60" viewBox="0 0 150 60" style={{ flexShrink:0, opacity:0.6 }}>
            <motion.line x1="8" y1="30" x2="142" y2="30" stroke={pal.bdr} strokeWidth={2}/>
            <motion.line x1="35" y1="14" x2="35" y2="46" stroke={pal.sand} strokeWidth={3.5} strokeLinecap="round"
              initial={{opacity:0}} animate={{opacity:1}} transition={{duration:0.5,delay:0.3}}/>
            <motion.line x1="115" y1="14" x2="115" y2="46" stroke={pal.sage} strokeWidth={3.5} strokeLinecap="round"
              initial={{opacity:0}} animate={{opacity:1}} transition={{duration:0.5,delay:0.45}}/>
            <motion.line x1="35" y1="30" x2="115" y2="30" stroke={pal.warm} strokeWidth={5} strokeLinecap="round"
              initial={{pathLength:0}} animate={{pathLength:1}} transition={{duration:0.7,ease:"easeInOut",delay:0.55}}/>
          </svg>
        </div>

        <h1 style={{ fontFamily:"'Fraunces',serif", fontSize:"2.2rem", fontWeight:400,
                     color:pal.ink, lineHeight:1.3, marginBottom:"0.5rem" }}>
          Quadratic Inequalities
        </h1>
        <p style={{ fontSize:"1.05rem", color:pal.ink2, lineHeight:1.7,
                    marginBottom:"1.6rem", maxWidth:500 }}>
          Sign charts, interval notation, the awkward special cases, the ones with a
          fraction in them. Everything for solving ax² + bx + c ▷ 0, and nothing to memorise.
        </p>

        {/* Four fixed columns would put "Safety margins & speed limits"
            into a 60px-wide card on a phone. auto-fit wraps them two-up
            there and keeps them four-up on a wide screen. */}
        <div style={{ display:"grid", gridTemplateColumns:"repeat(auto-fit,minmax(132px,1fr))",
          gap:"0.6rem", marginBottom:"2rem" }}>
          {[
            { icon:"📦", label:"Resource optimization" },
            { icon:"💰", label:"Budget constraints" },
            { icon:"🏭", label:"Manufacturing limits" },
            { icon:"🚦", label:"Safety margins & speed limits" },
          ].map((app,i)=>(
            <motion.div key={app.label}
              initial={{opacity:0,y:10}} animate={{opacity:1,y:0}} transition={{delay:0.5+i*0.08}}
              style={{ background:pal.card, border:`1px solid ${pal.bdr}`, borderRadius:12,
                       padding:"0.7rem 0.4rem", textAlign:"center" }}>
              <div style={{ fontSize:"1.4rem", marginBottom:"0.25rem" }}>{app.icon}</div>
              <div style={{ fontSize:"0.8rem", color:pal.ink2, lineHeight:1.3 }}>{app.label}</div>
            </motion.div>
          ))}
        </div>

        {/* The one strip on this screen that knows who is arriving. */}
        <ChapterVoice n={2} dark={darkMode} style={{marginBottom:"1.8rem"}}
          first={<>An equation asks where two things are equal. An inequality asks <b style={{color:pal.ink}}>where one of them wins</b>, and that one change of question is why the answer stops being a point and becomes a stretch of the line.</>}/>

        <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:"1rem" }}>
          {[
            { key:"learn", icon:"📖", label:"Learn", accent:pal.warm,
              desc:"Sign method, parabola direction, special cases Δ=0 and Δ<0, rational inequalities." },
            { key:"practice", icon:"⚡", label:"Practice", accent:pal.sage,
              desc:"Sixteen questions, three lives. Miss one and the next comes down a notch, so a bad start does not bury you." },
          ].map(({ key, icon, label, desc, accent }) => (
            <motion.button key={key}
              whileHover={{ y:-3, boxShadow:`0 12px 32px ${accent}33` }}
              whileTap={{ scale:0.97 }}
              onClick={() => {
                if (key === "learn") {setView("learn")
                } else { onGoToPractice?.() }
              }}
              style={{ background:pal.card, border:`2px solid ${pal.bdr}`,
                       borderTop:`4px solid ${accent}`, borderRadius:16,
                       padding:"1.5rem 1.2rem", cursor:"pointer", textAlign:"left" }}>
              <div style={{ fontSize:"1.9rem", marginBottom:"0.5rem" }}>{icon}</div>
              <div style={{ fontFamily:"'Fraunces',serif", fontSize:"1.3rem",
                            color:pal.ink, marginBottom:"0.4rem" }}>{label}</div>
              <div style={{ fontSize:"1.1rem", color:pal.ink2, lineHeight:1.6 }}>{desc}</div>
            </motion.button>
          ))}
        </div>
      </motion.div>
    )
  }

  // ── Practice ─────────────────────────────────────────────────────────────
  

  // ── Learn ─────────────────────────────────────────────────────────────────
  function goPrevOrExit() {
    stopSpeaking(); piSilence()
    if (slide > 0) {
      setSlide(s => Math.max(s - 1, 0))
      setTimeout(() => {
        window.scrollTo({top:0,behavior:"smooth"})
        document.documentElement.scrollTo({top:0,behavior:"smooth"})
        document.body.scrollTo({top:0,behavior:"smooth"})
      }, 80)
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
          style={{ background:`${pal.warm}14`, border:`1.5px solid ${pal.warm}50`, borderRadius:10,
            padding:"0.5rem 1.05rem", color:pal.warmT, fontSize:"0.78rem", fontWeight:600,
            fontFamily:"'DM Mono',monospace", letterSpacing:"0.08em",
            textTransform:"uppercase", cursor:"pointer", minHeight:40,
            display:"flex", alignItems:"center", gap:"0.4rem",
            boxShadow:`0 2px 8px ${pal.warm}14`, transition:"background 0.2s" }}>
          <span aria-hidden="true" style={{ fontSize:"0.9rem" }}>←</span> Previous
        </motion.button>
        <div style={{ flex:1, height:1,
          background:`linear-gradient(90deg,transparent,${pal.bdr},transparent)` }}/>
        <div style={{ fontFamily:"'DM Mono',monospace", fontSize:"0.88rem",
          color:pal.ink2, flexShrink:0 }}>
          {slide+1} / {slides.length}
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
                style={{ background:pal.card, border:`1px solid ${pal.bdr}`,
                         borderTop:`3px solid ${sl.accent}`, borderRadius:18,
                         padding:"2.2rem 2.4rem",
                         boxShadow: darkMode?"0 8px 48px rgba(0,0,0,0.5)":"0 8px 48px rgba(0,0,0,0.08)" }}>
                <SlideScope id={"m2s"+i}><SlideRenderer content={sl.content} next={goNext} onGoToPractice={goToPractice} onComplete={onComplete} hookPlayed={hookPlayed} setHookPlayed={setHookPlayed} signPlayed={signPlayed} setSignPlayed={setSignPlayed} dirPlayed={dirPlayed} setDirPlayed={setDirPlayed} specialPlayed={specialPlayed} setSpecialPlayed={setSpecialPlayed} dark={darkMode}/></SlideScope>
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
    <div style={{ fontFamily:"'DM Mono',monospace", fontSize:"0.8rem",
                  letterSpacing:"0.16em", textTransform:"uppercase",
                  color:pal.sageT, textAlign:"center", margin:"0.6rem 0 0.3rem" }}>
      ✓ {label}
    </div>
  )
}

function Next({ dark, onClick }) {
  const pal = P(dark)
  return (
    <motion.button onClick={onClick}
      whileHover={{ y:-2, scale:1.02, boxShadow:"0 8px 22px rgba(200,96,42,0.35)" }}
      whileTap={{ scale:0.96 }}
      style={{ display:"block", margin:"0.5rem auto 0", padding:"0.7rem 2.1rem",
               background:pal.warm, border:"none", borderRadius:10,
               color:"#fff", fontSize:"1rem", fontWeight:700, cursor:"pointer",
               boxShadow:"0 3px 10px rgba(200,96,42,0.2)" }}>
      Continue →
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
export function ExFacts({dark, items=[], accent}) {
  const pal = P(dark)
  const col = accent || pal.sand
  return (
    <div style={{display:"grid",gap:"0.6rem",marginTop:"0.2rem",
      gridTemplateColumns:`repeat(auto-fit,minmax(${items.length>2?150:200}px,1fr))`}}>
      {items.map((it,i)=>{
        const c = it.color || col
        return (
          <motion.div key={i} initial={{opacity:0,y:10}} animate={{opacity:1,y:0}}
            transition={{delay:0.1+i*0.11,type:"spring",stiffness:300,damping:24}}
            style={{borderRadius:14,padding:"0.75rem 0.85rem 0.85rem",
              border:`1.5px solid ${c}4d`,background:dark?`${c}14`:`${c}0d`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.45rem",fontWeight:800,
              color:c,lineHeight:1.1,marginBottom:"0.3rem"}}>{it.term}</div>
            <div style={{fontSize:"1.22rem",color:pal.ink,fontWeight:700,lineHeight:1.35}}>{it.does}</div>
            {it.note && <div style={{fontSize:"1.1rem",color:pal.ink2,lineHeight:1.5,marginTop:"0.3rem"}}>{it.note}</div>}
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

export function ExFormula({dark, formula, caption, accent}) {
  const pal = P(dark)
  const col = accent || pal.sand
  return (
    <motion.div initial={{opacity:0,scale:0.96}} animate={{opacity:1,scale:1}}
      transition={{delay:0.18,type:"spring",stiffness:280,damping:22}}
      style={{marginTop:"0.75rem",borderRadius:14,overflow:"hidden",border:`1.5px solid ${col}59`}}>
      <div style={{background:dark?`${col}20`:`${col}12`,padding:"0.85rem 1rem",textAlign:"center"}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.8rem",fontWeight:800,
          color:col,lineHeight:1.2,letterSpacing:"0.01em"}}>{formula}</div>
      </div>
      {caption && <div style={{padding:"0.8rem 1rem",fontSize:"1.18rem",color:pal.ink2,lineHeight:1.6,
        background:dark?"rgba(0,0,0,0.18)":"rgba(255,255,255,0.55)"}}>{caption}</div>}
    </motion.div>
  )
}

export function ExNote({dark, children, accent, label="Watch out"}) {
  const pal = P(dark)
  const col = accent || pal.warm
  return (
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.22}}
      style={{marginTop:"0.85rem",display:"flex",gap:"0.7rem",alignItems:"flex-start",
        borderRadius:12,padding:"0.8rem 1rem",borderLeft:`5px solid ${col}`,
        background:dark?`${col}16`:`${col}0c`}}>
      <span style={{fontSize:"1.2rem",lineHeight:1.4,flexShrink:0}}>⚠️</span>
      <div style={{minWidth:0}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.84rem",fontWeight:800,
          letterSpacing:"0.12em",textTransform:"uppercase",color:col,marginBottom:"0.25rem"}}>{label}</div>
        <div style={{fontSize:"1.22rem",color:pal.ink,lineHeight:1.62}}>{children}</div>
      </div>
    </motion.div>
  )
}

// The closed button carries a slow looping pulse-ring (the classic "there is
// something here, try me" cue) plus a periodic wiggle on the bulb itself, and
// the reveal gets a gradient header and a spring-in bulb pop on top of its
// shadow, so asking for help reads as a small reward rather than a plain
// expand/collapse.
//
// Pi hands the hint over, and each sentence is its own beat, so a
// two-sentence hint reads as two moves to make. Pi is silent here on purpose:
// the text beside him IS the delivery, and a second voice over the challenge
// coach would be two Pis at once.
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
          onClick={()=>{setShown(true);onOpen&&onOpen();playSound("tick")}}
          style={{display:"flex",alignItems:"center",gap:"0.55rem",
            background:dark?`${col}14`:`${col}0a`,cursor:"pointer",
            border:`1.5px solid ${col}`,borderRadius:12,
            padding:"0.6rem 1.15rem",
            fontFamily:"'DM Mono',monospace",fontSize:"0.92rem",
            color:col,fontWeight:700,letterSpacing:"0.04em"}}>
          <motion.span animate={{rotate:[0,-14,12,-8,0]}}
            transition={{duration:1.6,repeat:Infinity,repeatDelay:1.6}}
            style={{fontSize:"1.15rem",display:"inline-block"}}>💡</motion.span>
          <span>Need a hint?</span>
        </motion.button>
      ) : (
        <motion.div
          initial={{opacity:0,y:-8,scale:0.94}}
          animate={{opacity:1,y:0,scale:1}}
          transition={{type:"spring",stiffness:300,damping:20}}>
          <div style={{borderRadius:14,overflow:"hidden",
            boxShadow:dark?`0 8px 24px ${col}30`:`0 8px 20px ${col}25`}}>
            <div style={{background:`linear-gradient(120deg, ${col}, ${col}bb)`,padding:"0.65rem 1.15rem",
              display:"flex",alignItems:"center",gap:"0.6rem"}}>
              <motion.span initial={{scale:0,rotate:-30}} animate={{scale:1,rotate:0}}
                transition={{type:"spring",stiffness:420,damping:14,delay:0.08}}
                style={{fontSize:"1.15rem",display:"inline-block"}}>💡</motion.span>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.84rem",
                color:"#fff",fontWeight:800,textTransform:"uppercase",
                letterSpacing:"0.11em"}}>Hint</span>
            </div>
            {/* The payload gets as much attention as the button that opens
                it. Three moves, all of which work on hints that are plain
                strings so no call site has to change: the text steps up in
                size, it arrives one sentence at a time instead of as a block,
                and anything an author marked with strong gets the tinted
                monospace pill the explanation panel already uses, so a
                formula inside a hint reads as a formula. */}
            <div className="hint-body" style={{background:dark?`${col}1c`:`${col}0d`,
              padding:"1.15rem 1.3rem",
              border:`1.5px solid ${col}`,borderTop:"none"}}>
              <style>{`.hint-body strong { font-family:'DM Mono',monospace; font-weight:800; padding:0 0.06em 0.06em; border-bottom:2.5px solid color-mix(in srgb, currentColor 38%, transparent); }`}</style>
              {/* The beats carry no numerals. A small digit inside a filled
                  disc is too small to read comfortably and too heavy to
                  ignore, and it carries no information: sentences read top
                  to bottom already ARE in order. In their place is a thread,
                  a hairline rail with a dot on each beat, which is the same
                  sequence expressed by position instead of by notation. The
                  last dot wears a soft ring so the payoff line is marked as
                  the landing point without a word. Each marker sits in a
                  cell exactly one line-height tall and centres inside it, so
                  it lands on the first line at any type size instead of
                  being nudged there by a hand-tuned margin that drifts
                  whenever the type changes. */}
              {(() => {
                const parts = (Array.isArray(hint)
                  ? hint
                  : typeof hint === "string"
                  ? hint.split(/(?<=[.!?])\s+/).filter(Boolean)
                  : [hint])
                const many = parts.length > 1
                const LINE = "2.07rem"   // 1.23rem type at 1.68 line-height
                return (
                  <div style={{display:"flex",gap:"0.95rem",alignItems:"flex-start"}}>
                    <motion.div initial={{opacity:0,scale:0.8,x:-8}} animate={{opacity:1,scale:1,x:0}}
                      transition={{type:"spring",stiffness:320,damping:20,delay:0.1}}
                      style={{flexShrink:0,marginTop:"-0.3rem"}}>
                      <Coach mood="thinking" size={58} showBubble={false} autoSpeak={false} dark={dark}/>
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
                            <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.23rem",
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
// A challenge declares what KIND of moment it is rather than every one of
// them announcing itself as CHALLENGE, since questions that are identical in
// structure stop being worth arriving at. There is no pool of generic teases:
// `bridge` gives Pi a line written for that one question, handing over from
// the thing the slide just taught, and `coachTip` can give him a real read of
// the question, the rule that applies, the trap to avoid, or what to look at
// first.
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
      <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",
        flexWrap:"wrap",gap:"0.5rem",marginBottom:"0.7rem"}}>
        <div style={{display:"flex",alignItems:"center",gap:"0.55rem"}}>
          <motion.span initial={{scale:0,rotate:-20}} animate={{scale:1,rotate:0}}
            transition={{type:"spring",stiffness:380,damping:16}}
            style={{fontSize:"1.35rem",display:"inline-block"}}>{FLAV.icon}</motion.span>
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",fontWeight:800,
            letterSpacing:"0.1em",textTransform:"uppercase",color:col}}>{FLAV.label}</span>
        </div>
        {topic && (
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.78rem",fontWeight:700,
            letterSpacing:"0.06em",textTransform:"uppercase",color:dark?"#1a1714":"#fff",
            background:col,padding:"0.22rem 0.6rem",borderRadius:20}}>{topic}</span>
        )}
      </div>
      {FLAV.rule === "solid"
        ? <div style={{height:3,width:"100%",borderRadius:2,marginBottom:"0.9rem",
            background:`linear-gradient(90deg, ${col}, ${col}00)`}}/>
        : <div style={{height:0,width:"100%",marginBottom:"0.9rem",
            borderTop:`${FLAV.rule==="double"?4:3}px ${FLAV.rule} ${col}`,opacity:0.7}}/>}
    </>
  )
}

// A read under the question is worth its place only when it says something
// about the mathematics. A line whose content is that the options are options
// earns none of the reader's attention however well it is drawn, so
// `coachTip` is optional and a question with nothing worth saying at that
// moment passes none, which renders nothing at all.

// Pi hands over from the lesson to the test ABOVE the banner, because the
// line is about what has just been read and not about a question not yet
// reached. When a bridge is present the read below it WAITS for this line to
// finish and then speaks: muting the second one does not avoid a collision so
// much as lose a line.
function CoachBridge({ dark, bridge, answered, onDone }) {
  if (answered || !bridge) return null
  return (
    <div style={{display:"flex",alignItems:"center",gap:"0.5rem",marginBottom:"0.75rem"}}>
      <Coach mood="challenge" message={bridge} size={58} showBubble autoSpeak speakOnVisible
        onSpeechEnd={onDone} dark={dark}/>
    </div>
  )
}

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
const MCQ_EXPLAIN_CSS = `.mcq-explain strong { font-family:'DM Mono',monospace; font-weight:800; padding:0 0.06em 0.06em; border-bottom:2.5px solid color-mix(in srgb, currentColor 38%, transparent); }`
function Reasoning({ dark, children, header=true }) {
  const pal = P(dark)
  return (
    <div className="mcq-explain">
      <style>{MCQ_EXPLAIN_CSS}</style>
      {header && (
        <div style={{display:"flex",alignItems:"center",gap:"0.45rem",marginBottom:"0.6rem"}}>
          <span style={{fontSize:"1.05rem"}}>📐</span>
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.86rem",fontWeight:800,
            letterSpacing:"0.12em",textTransform:"uppercase",color:pal.sageT}}>How it follows</span>
        </div>
      )}
      <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75}}>
        {children}
      </div>
    </div>
  )
}

// The one generalisable sentence worth carrying to the next question, set
// apart on its own tinted strip so it is never just the last clause of a
// paragraph. Every question component in this module takes an optional
// `takeaway` and renders it here.
function Takeaway({ dark, children }) {
  const pal = P(dark)
  if (!children) return null
  // The one sentence that matters leads the block, at heading size, rather
  // than sitting last and small underneath the working, and it is shown on a
  // wrong answer too: somebody who has just got it wrong is the reader who
  // most needs the point stated outright before the working explains where it
  // comes from.
  return (
    <motion.div initial={{opacity:0,y:-5}} animate={{opacity:1,y:0}}
      style={{padding:"0.95rem 1.15rem 1.05rem",borderRadius:14,
        border:`2px solid ${pal.sand}`,
        background:dark?`${pal.sand}1e`:`${pal.sand}12`}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.84rem",fontWeight:800,
        letterSpacing:"0.13em",textTransform:"uppercase",color:pal.sandT,marginBottom:"0.4rem"}}>
        The point
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.26rem,4.6vw,1.46rem)",
        fontWeight:700,color:pal.ink,lineHeight:1.5}}>{children}</div>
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
  const anchorRef = useRef(null)

  // Every visited slide STAYS MOUNTED, hidden with display:none, so that
  // Previous keeps its answers. The listener below is armed on `window`,
  // which does not care which slide is on screen, so without a guard a click
  // on Next is a pointerdown that opens the leaving slide's intro while it is
  // hidden, and its Coach speaks with priority, interrupting whatever else is
  // talking. Two guides then advance their beats against each other, each
  // killing the other's line, and the box on screen appears, dies mid
  // sentence and comes back. With eight or nine slides per module this
  // compounds.
  //
  // An intro therefore has to know whether it is the one on screen. A slide
  // hidden with display:none has no offsetParent, while a slide that is
  // merely scrolled past still has one, and that is exactly the distinction
  // needed.
  const onScreen = () => {
    const el = anchorRef.current
    return !!el && el.offsetParent !== null
  }

  useEffect(() => {
    let fired = false
    function trigger() {
      // Not this slide: stay armed and let the visible one take it.
      if (fired || !onScreen()) return
      fired = true
      setOpen(true)
      window.removeEventListener("pointerdown", trigger)
      window.removeEventListener("scroll", trigger, true)
    }
    window.addEventListener("pointerdown", trigger)
    window.addEventListener("scroll", trigger, true)
    return () => {
      window.removeEventListener("pointerdown", trigger)
      window.removeEventListener("scroll", trigger, true)
    }
  }, [])

  // And if the user moves on while this intro is still talking, the slide goes
  // display:none but this component stays mounted, so the guide would hold the
  // voice channel and fight the next slide's intro for it. Close it instead.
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

// ── S0: What even is an inequality? (module concept-hook) ───────────────────
// A head-to-head DUEL rather than a row of cards: the exact same real
// scenario (the speed limit) stated once as an equation and once as an
// inequality, facing off across a bold "VS" divider. The equation side
// resolves to a single point, the inequality side to a shaded stretch of the
// line, which is the whole pedagogical point of the slide, shown rather than
// told. The temperature and budget examples ride along as small "same fight,
// different scenery" chips underneath instead of their own card row, and
// "what's ahead" closes as a horizontal chip strip, not a third row of cards.
function IneqSlideContent0({dark, next}) {
  const pal = P(dark)
  // Each scene carries its own pair, because the strip below shows the duel
  // instead of announcing it. The numbers are ordinary and deliberately so: a
  // fridge that must sit between 2 and 8, a month that must land under 300.
  const OTHER_SCENES = [
    { icon:"🌡️", label:"A safe temperature range", exact:"t = 4°", range:"2 ≤ t ≤ 8" },
    { icon:"💸", label:"Staying under budget",     exact:"c = 240", range:"c ≤ 300" },
  ]
  const BUILD = [
    { icon:"🧭", text:"Find exactly where a curve is positive, and where it is negative" },
    { icon:"✂️", text:"Write that region down in a notation that fits on one line" },
    { icon:"🧩", text:"Then the awkward ones: fractions, systems, the special cases" },
  ]
  return <>
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:"One word changes the answer from a dot to a whole stretch of road." },
    ]}/>

    <motion.div initial={{opacity:0,y:-6}} animate={{opacity:1,y:0}} style={{textAlign:"center",marginBottom:"1.3rem"}}>
      <SectionTitle dark={dark} accent={pal.warm} center
        eyebrow="Same road, same sign, different fine print">
        An equation. An inequality. Same speed limit.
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
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:800,
            color:pal.ink2,textTransform:"uppercase",letterSpacing:"0.13em"}}>Equation</span>
        </div>
        {/* Each card leads with the QUESTION its tool answers, because that
            is what decides which tool gets reached for. Contrasting two
            sentences about one speed limit instead teaches nothing about WHY
            the two tools both exist: equations answer a problem that pins
            down a value, inequalities describe a limit. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",color:pal.ink,
          fontWeight:600,lineHeight:1.38,marginBottom:"0.75rem"}}>
          Which value makes this <b style={{color:pal.ink}}>exactly</b> true?
        </div>
        {/* The two statements ARE the slide, so each side's line of maths
            reads at hero size, on a strip of its own: a bare line of maths
            floating between two paragraphs does not look like the thing being
            talked about. */}
        <div style={{borderRadius:12,padding:"0.5rem 0.7rem",textAlign:"center",marginBottom:"0.55rem",
          background:dark?`${pal.ink2}20`:`${pal.ink2}0f`,border:`1px solid ${pal.ink2}33`}}>
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"2rem",fontWeight:800,color:pal.ink2}}>
            x = 70
          </span>
        </div>
        <div style={{marginTop:"auto"}}>
          <svg viewBox="0 0 220 56" style={{width:"100%",height:"auto",display:"block"}}>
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
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.74rem",fontWeight:800,
            letterSpacing:"0.14em",textTransform:"uppercase",color:pal.ink2}}>The answer is</span>
          <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.28rem",fontWeight:700,color:pal.ink}}>a dot</span>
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
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:800,
            color:pal.warmT,textTransform:"uppercase",letterSpacing:"0.13em"}}>Inequality</span>
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",color:pal.ink,
          fontWeight:600,lineHeight:1.38,marginBottom:"0.75rem"}}>
          Which values keep this <b style={{color:pal.warmT}}>acceptable</b>?
        </div>
        <div style={{borderRadius:12,padding:"0.5rem 0.7rem",textAlign:"center",marginBottom:"0.55rem",
          background:dark?`${pal.warm}20`:`${pal.warm}12`,border:`1px solid ${pal.warm}44`}}>
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"2rem",fontWeight:800,color:pal.warmT}}>
            x ≤ 70
          </span>
        </div>
        <div style={{marginTop:"auto"}}>
          <svg viewBox="0 0 220 56" style={{width:"100%",height:"auto",display:"block"}}>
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
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.74rem",fontWeight:800,
            letterSpacing:"0.14em",textTransform:"uppercase",color:pal.ink2}}>The answer is</span>
          <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.28rem",fontWeight:700,color:pal.warmT}}>a stretch</span>
        </div>
      </motion.div>
    </div>

    {/* The verdict carries two beats, so it is a lead line and then a card
        per side, each colour matched to the duel card it belongs to, rather
        than both beats buried in one small sentence. */}
    <motion.div initial={{opacity:0}} animate={{opacity:1}} transition={{delay:1.1}}
      style={{marginBottom:"1.2rem"}}>
      {/* The same two pictures again, in miniature. Two bordered boxes of
          text would make the reader take on faith that "isolated points" and
          "a region" are the dot and the stretch from the duel above. Drawn
          instead, three dots against a shaded band say it before the sentence
          does. */}
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(178px,1fr))",
        gap:"0.6rem",marginBottom:"1.1rem"}}>
        {[
          {eq:"f(x) = 0", col:pal.ink2, colT:pal.ink2, kind:"dots",
            what:<>a handful of <b style={{color:pal.ink}}>isolated points</b></>},
          {eq:"f(x) > 0", col:pal.warm, colT:pal.warmT, kind:"band",
            what:<>a whole <b style={{color:pal.warmT}}>region</b> where the sign holds</>},
        ].map(({eq,col,colT,what,kind},i)=>(
          <div key={i} style={{borderRadius:14,padding:"0.85rem 0.95rem 0.9rem",textAlign:"center",
            border:`1.5px solid ${col}${dark?"66":"59"}`,background:dark?`${col}14`:`${col}0a`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.45rem",fontWeight:800,
              color:colT,lineHeight:1.25}}>{eq}</div>
            <svg viewBox="0 0 170 22" style={{width:"100%",maxWidth:180,height:"auto",
              display:"block",margin:"0.55rem auto 0.5rem"}}>
              <line x1="8" y1="11" x2="162" y2="11" stroke={pal.bdr} strokeWidth="3" strokeLinecap="round"/>
              {kind === "dots"
                ? [42,85,128].map(x => <circle key={x} cx={x} cy="11" r="5.5" fill={col}/>)
                : <>
                    <rect x="36" y="1" width="98" height="20" rx="9" fill={col} opacity={dark?0.32:0.26}/>
                    <rect x="36" y="8" width="98" height="6" rx="3" fill={col}/>
                  </>}
            </svg>
            <div style={{fontSize:"1.14rem",color:pal.ink2,lineHeight:1.45}}>{what}</div>
          </div>
        ))}
      </div>

      {/* Contrasting two sentences about one speed limit and stopping there
          never tells a reader WHY inequalities are their own machinery rather
          than a footnote to equations. This block answers exactly that: the
          three situations where the question is inherently "for which
          values", the epsilon one included, since that is the honest
          high-level reason the tool matters well past school exercises. */}
      <div style={{borderRadius:16,padding:"1.1rem 1.2rem",
        border:`2px solid ${pal.sage}`,background:dark?`${pal.sage}14`:`${pal.sage}0a`}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.42rem",fontWeight:700,
          color:pal.ink,lineHeight:1.4,marginBottom:"0.85rem"}}>
          Almost nothing real pins down to <span style={{color:pal.ink2}}>one number</span>.{" "}
          <span style={{color:pal.sageT}}>That is why this chapter exists.</span>
        </div>
        {[
          { icon:"🛡️", head:"Margins and tolerances",
            body:<>A bridge is not built to hold <i>exactly</i> its load. It is built so that stress <b style={{color:pal.sageT}}>stays under</b> a limit, for every load it will ever see.</> },
          { icon:"🚪", head:"Where a formula is even allowed to run",
            body:<>√x and log x refuse most inputs. Finding a domain is never an equation, it is always the question <b style={{color:pal.sageT}}>for which x is this legal</b>.</> },
          { icon:"🎯", head:"Getting arbitrarily close",
            body:<>The whole of calculus rests on one inequality: <span style={{fontFamily:"'DM Mono',monospace",color:pal.warmT,fontWeight:700}}>|f(x) − L| &lt; ε</span>. "Approaches" is not an equation, and it never could be.</> },
        ].map(({icon,head,body},i)=>(
          <motion.div key={i} initial={{opacity:0,x:-10}} animate={{opacity:1,x:0}}
            transition={{delay:1.25+i*0.12,type:"spring",stiffness:260}}
            style={{display:"flex",gap:"0.75rem",alignItems:"flex-start",
              marginTop:i?"0.75rem":0}}>
            <span style={{fontSize:"1.5rem",flexShrink:0,lineHeight:1.2}}>{icon}</span>
            <div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.98rem",fontWeight:800,
                letterSpacing:"0.05em",textTransform:"uppercase",color:pal.sageT,marginBottom:"0.15rem"}}>{head}</div>
              <div style={{fontSize:"1.18rem",color:pal.ink,lineHeight:1.6}}>{body}</div>
            </div>
          </motion.div>
        ))}
      </div>
    </motion.div>

    {/* Same duel, other scenery. */}
    {/* No chip ends in a repeated "(exact vs. range)". Such a parenthesis is
        a caption apologising for a picture that is not there: the heading
        promises a duel and the chip then shows ONE side of it plus a label.
        The parenthesis is the structure instead of a suffix, so each scene
        carries the two statements themselves, in the same grey-against-warm
        the cards above establish, and the reader sees the same duel a third
        time rather than being told it happens. */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:1.25}}
      style={{marginBottom:"1.2rem"}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.92rem",fontWeight:800,
        color:pal.sageT,textTransform:"uppercase",letterSpacing:"0.1em",marginBottom:"0.7rem",textAlign:"center"}}>
        This same duel plays out everywhere
      </div>
      <div style={{display:"grid",gap:"0.6rem",
        gridTemplateColumns:"repeat(auto-fit,minmax(min(260px,100%),1fr))"}}>
        {OTHER_SCENES.map((s,i)=>(
          <motion.div key={s.label} initial={{opacity:0,scale:0.9}} animate={{opacity:1,scale:1}}
            transition={{delay:1.35+i*0.1,type:"spring",stiffness:320}}
            style={{borderRadius:16,padding:"0.8rem 0.9rem 0.85rem",
              background:dark?"#1a1714":"#fff",border:`1.5px solid ${pal.bdr}`}}>
            <div style={{display:"flex",alignItems:"center",gap:"0.5rem",marginBottom:"0.65rem"}}>
              <span style={{fontSize:"1.2rem",lineHeight:1}}>{s.icon}</span>
              <span style={{fontSize:"1.08rem",color:pal.ink,fontWeight:700}}>{s.label}</span>
            </div>
            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"0.5rem"}}>
              {[
                { tag:"Exact",  col:pal.ink2,  colT:pal.ink2,  expr:s.exact },
                { tag:"Range",  col:pal.warm,  colT:pal.warmT, expr:s.range },
              ].map(({tag,col,colT,expr})=>(
                <div key={tag} style={{borderRadius:11,padding:"0.45rem 0.5rem 0.5rem",textAlign:"center",
                  border:`1px solid ${col}3d`,background:dark?`${col}18`:`${col}0d`}}>
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.68rem",fontWeight:800,
                    letterSpacing:"0.14em",textTransform:"uppercase",color:colT,opacity:0.85,
                    marginBottom:"0.2rem"}}>{tag}</div>
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.05rem",fontWeight:800,
                    color:colT,lineHeight:1.25}}>{expr}</div>
                </div>
              ))}
            </div>
          </motion.div>
        ))}
      </div>
    </motion.div>

    {/* What's ahead. */}
    {/* Dashed pills side by side are the shape of a set of unrelated tags.
        These three are not a set, they are an order: find the region, then
        write it down, then survive the awkward cases, and each one needs the
        one before it. Numbering them says exactly that, and costs nothing but
        the numbers. */}
    <motion.div initial={{opacity:0}} animate={{opacity:1}} transition={{delay:1.6}}
      style={{borderTop:`1px solid ${pal.bdr}`,paddingTop:"1rem",marginBottom:"0.5rem"}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.92rem",fontWeight:800,
        color:pal.sandT,textTransform:"uppercase",letterSpacing:"0.1em",marginBottom:"0.75rem",textAlign:"center"}}>
        What's ahead, in this order
      </div>
      <div style={{display:"grid",gap:"0.55rem",
        gridTemplateColumns:"repeat(auto-fit,minmax(min(176px,100%),1fr))"}}>
        {BUILD.map((c,i)=>(
          <motion.div key={i} initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:1.7+i*0.1}}
            style={{position:"relative",borderRadius:14,padding:"0.75rem 0.85rem 0.8rem",
              background:dark?`${pal.sand}10`:`${pal.sand}08`,
              border:`1.5px solid ${pal.sand}40`}}>
            <div style={{display:"flex",alignItems:"center",gap:"0.5rem",marginBottom:"0.4rem"}}>
              <span style={{width:24,height:24,borderRadius:"50%",flexShrink:0,
                background:pal.sand,color:dark?"#14110d":"#fff",
                fontFamily:"'DM Mono',monospace",fontSize:"0.82rem",fontWeight:800,
                display:"flex",alignItems:"center",justifyContent:"center",lineHeight:1}}>{i+1}</span>
              <span style={{fontSize:"1.15rem",lineHeight:1}}>{c.icon}</span>
            </div>
            <div style={{fontSize:"1.05rem",color:pal.ink,lineHeight:1.45}}>{c.text}</div>
          </motion.div>
        ))}
      </div>
    </motion.div>

    <SlideVerdict dark={dark}/>
    <Next dark={dark} onClick={next}/>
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
  const tally = useSlideTallies()
  const pal = P(dark)
  const neg = dark ? "#e07a5f" : "#A32D2D"
  const axis = dark ? "#5f574c" : "#b5aca1"
  const lab  = dark ? "#9e9080" : "#6b6258"
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "")

  const W = 680, H = 600, M = 52, PLOT = 400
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
  const REGIONS = [
    { a:XMIN, b:-2,   truth:"pos", why:"Both switches are down over there." },
    { a:-2,   b:2,    truth:"neg", why:"Over there one switch is up and the other is still down." },
    { a:2,    b:XMAX, truth:"pos", why:"Both switches are up over there." },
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

  const fa = x - 2, fb = x + 2, fv = f(x)
  const sgnCol = v => (Math.abs(v) < 0.02 ? pal.sand : v > 0 ? pal.sage : neg)
  const sgnTxt = v => (Math.abs(v) < 0.02 ? "ZERO" : v > 0 ? "POS" : "NEG")

  const curvePts = () => {
    const p = []
    for (let i = 0; i <= 180; i++) { const v = XMIN + (XMAX - XMIN) * i / 180; p.push(`${px(v).toFixed(1)},${py(f(v)).toFixed(1)}`) }
    return p.join(" ")
  }

  // the three tracks, drawn under the plot on the SAME x axis so a flip in a
  // switch lines up with the crossing on the curve to the pixel
  const ROWS = [
    { label:"x + 2", y:430, segs:[[XMIN,-2,"neg"],[-2,XMAX,"pos"]], flip:-2 },
    { label:"x − 2", y:492, segs:[[XMIN,2,"neg"],[2,XMAX,"pos"]],   flip:2  },
  ]
  const PROD_Y = 554, PROD_H = 34, SW_H = 28
  const colOf = s => (s === "pos" ? pal.sage : neg)
  const BTN = 46, GAP = 10

  return (
    <div style={{ background:pal.card, border:`2px solid ${pal.bdr}`, borderRadius:20,
                  padding:"1.1rem 1rem 1.1rem", marginBottom:"1.1rem",
                  boxShadow: dark?"0 6px 28px rgba(0,0,0,0.32)":"0 6px 28px rgba(0,0,0,0.07)" }}>

      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.5rem, 5.5vw, 1.85rem)",
        fontWeight:800,color:pal.ink,lineHeight:1.3,marginBottom:"0.3rem"}}>
        Two switches, each flipping once.
      </div>
      {/* Stage direction in prose is wasted on a row that is already drawn
          empty, already cut into three stretches, and already carrying a +
          and a − button in each one. The fact about the picture stays a
          sentence; the task becomes a pill sitting on the affordance, the
          shape the reference slides use. */}
      <div style={{fontSize:"1.18rem",color:pal.ink2,lineHeight:1.6,marginBottom:"0.7rem"}}>
        Both switches are already set, each flipping at its own gold line.
      </div>
      <div style={{display:"inline-flex",alignItems:"center",gap:"0.5rem",marginBottom:"0.85rem",
        fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:800,
        letterSpacing:"0.08em",textTransform:"uppercase",color:pal.warmT,
        background:dark?`${pal.warm}22`:`${pal.warm}12`,border:`1.5px solid ${pal.warm}`,
        borderRadius:20,padding:"0.42rem 1rem"}}>
        <motion.span animate={{y:[0,4,0]}} transition={{duration:1.5,repeat:Infinity,ease:"easeInOut"}}
          style={{display:"inline-block"}}>↓</motion.span>
        Call the bottom row
      </div>

      <svg viewBox={`0 0 ${W} ${H}`} style={{width:"100%",height:"auto",display:"block"}}>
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
          fontSize={26} fontWeight="bold" fontStyle="italic" fill={lab}>x</text>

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
              fontSize={26} fontWeight="bold" fill={pal.sand}>{fmtN(r)}</text>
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

        {/* ── the two switches: given, not earned ───────────────────────────
            They paint themselves on arrival, one after the other. They are
            facts about a single factor each, and a reader who has met "x + 2 is
            negative below −2" has nothing left to discover in them. */}
        {ROWS.map((row,ri)=>(
          <g key={ri}>
            <text x={M} y={row.y-9} fontFamily="'DM Mono',monospace" fontSize={20}
              fontWeight="bold" fill={lab}>{row.label}</text>
            <rect x={M} y={row.y} width={W-2*M} height={SW_H} rx={7}
              fill="none" stroke={pal.bdr} strokeWidth={2}/>
            {row.segs.map(([p,q,s],i)=>(
              <motion.g key={i} initial={{opacity:0}} animate={{opacity:1}}
                transition={{delay:0.25+ri*0.35+i*0.12,duration:0.35}}>
                <rect x={px(p)} y={row.y} width={px(q)-px(p)} height={SW_H}
                  fill={colOf(s)} opacity={dark?0.85:0.9}/>
                <text x={(px(p)+px(q))/2} y={row.y+SW_H/2+6} textAnchor="middle"
                  fontFamily="'DM Mono',monospace" fontSize={15}
                  fontWeight="bold" fill="#fff" letterSpacing="0.06em">
                  {s === "pos" ? "+ POSITIVE" : "− NEGATIVE"}
                </text>
              </motion.g>
            ))}
            {/* a wrong call points back here rather than answering */}
            {nudge >= 0 && (
              <motion.rect key={`nu${nudge}`}
                initial={{opacity:0}} animate={{opacity:[0,1,1,0.75]}}
                transition={{duration:1.1,times:[0,0.15,0.7,1]}}
                x={px(REGIONS[nudge].a)} y={row.y-3} width={px(REGIONS[nudge].b)-px(REGIONS[nudge].a)}
                height={SW_H+6} rx={9} fill="none" stroke={pal.sand} strokeWidth={4}/>
            )}
          </g>
        ))}

        {/* ── the product: the reader's row ─────────────────────────────────
            Empty, already cut into the three stretches by the two gold lines.
            Calling a stretch IS the skill this slide teaches, so it is the one
            thing the picture refuses to do by itself. */}
        <text x={M} y={PROD_Y-9} fontFamily="'DM Mono',monospace" fontSize={21}
          fontWeight="bold" fill={pal.ink}>their product</text>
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
              <text x={mid} y={PROD_Y+PROD_H/2+6} textAnchor="middle"
                fontFamily="'DM Mono',monospace" fontSize={17} fontWeight="bold"
                fill="#fff" letterSpacing="0.06em">
                {calls[i] === "pos" ? "+ POSITIVE" : "− NEGATIVE"}
              </text>
            </motion.g>
          )
          return (
            <g key={i}>
              <rect x={xa+2} y={PROD_Y+2} width={xb-xa-4} height={PROD_H-4} rx={6}
                fill={dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.028)"}
                stroke={nudge===i ? pal.sand : pal.bdr} strokeWidth={nudge===i?3:2}
                strokeDasharray="6,5"/>
              {[["pos","+"],["neg","−"]].map(([s,glyph],k)=>{
                const bx = mid + (k === 0 ? -BTN - GAP/2 : GAP/2)
                return (
                  <g key={s} onClick={()=>call(i,s)} style={{cursor:"pointer"}}>
                    <rect x={bx} y={PROD_Y+4} width={BTN} height={PROD_H-8} rx={7}
                      fill={dark?`${colOf(s)}33`:`${colOf(s)}1c`}
                      stroke={colOf(s)} strokeWidth={2}/>
                    <text x={bx+BTN/2} y={PROD_Y+PROD_H/2+8} textAnchor="middle"
                      fontFamily="'DM Mono',monospace" fontSize={22} fontWeight="bold"
                      fill={colOf(s)}>{glyph}</text>
                  </g>
                )
              })}
            </g>
          )
        })}

        {/* the playhead, tying the point on the curve to both switches at once */}
        {phase !== "calling" && (
          <line x1={px(x)} y1={M-14} x2={px(x)} y2={H-6}
            stroke={pal.ink} strokeWidth={2.5} opacity={0.5}/>
        )}
      </svg>

      {/* What a wrong call gets: the evidence already on screen, never the answer. */}
      <AnimatePresence>
        {nudge >= 0 && !calls[nudge] && (
          <motion.div key={`n${nudge}`} initial={{opacity:0,y:-6}} animate={{opacity:1,y:0}} exit={{opacity:0}}
            style={{marginTop:"0.8rem",borderRadius:13,padding:"0.7rem 0.9rem",
              borderLeft:`5px solid ${pal.sand}`,background:dark?`${pal.sand}1c`:`${pal.sand}12`,
              fontSize:"1.12rem",color:pal.ink,lineHeight:1.6}}>
            {REGIONS[nudge].why} <b>What does that make the product?</b>
          </motion.div>
        )}
      </AnimatePresence>

      {/* The pass is the reward for having committed, so it only exists once
          all three stretches have been called. */}
      {solved && (
        <motion.button initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}
          whileHover={phase==="running"?{}:{y:-2,boxShadow:`0 8px 24px ${pal.warm}55`}}
          whileTap={phase==="running"?{}:{scale:0.97}}
          onClick={sweep} disabled={phase==="running"}
          style={{width:"100%",padding:"0.9rem 1rem",borderRadius:14,marginTop:"0.85rem",
            border: phase==="done" ? `2px solid ${pal.warm}` : "none",
            cursor: phase==="running" ? "default" : "pointer",
            background: phase==="done" ? "transparent" : pal.warm,
            color: phase==="done" ? pal.warmT : "#fff",
            fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:800,
            boxShadow: phase==="done" ? "none" : `0 6px 20px ${pal.warm}44`,
            display:"flex",alignItems:"center",justifyContent:"center",gap:"0.6rem"}}>
          {phase === "calling" && <>Check it against the curve
            <motion.span animate={{x:[0,6,0]}} transition={{duration:1.4,repeat:Infinity}}
              style={{display:"inline-block",fontSize:"1.3rem"}}>→</motion.span></>}
          {phase === "running" && <>Checking…</>}
          {phase === "done" && <>Run it again ↺</>}
        </motion.button>
      )}

      {/* one compact live line, not a table of numbers */}
      {phase !== "calling" && (
        <div style={{marginTop:"0.85rem",display:"flex",alignItems:"center",gap:"0.5rem",
          flexWrap:"wrap",padding:"0.7rem 0.9rem",borderRadius:13,
          border:`2px solid ${pal.bdr}`,background:dark?"rgba(255,255,255,0.03)":"rgba(0,0,0,0.02)",
          fontFamily:"'DM Mono',monospace",fontWeight:800}}>
          {/* POS and NEG are not captions on this strip, they ARE the concept
              the whole slide is about, so they are not allowed to end up as
              the smallest type in the playground with the ordinary numbers
              beside them running half again as large. */}
          <span style={{fontSize:"1.16rem",color:pal.ink}}>x = {num(x)}</span>
          <span style={{color:pal.bdr}}>│</span>
          {[["x + 2",fb],["x − 2",fa]].map(([nm,v])=>(
            <span key={nm} style={{display:"inline-flex",alignItems:"center",gap:"0.35rem"}}>
              <span style={{fontSize:"1.05rem",color:pal.ink2}}>{nm}</span>
              <span style={{fontSize:"0.95rem",padding:"0.14rem 0.6rem",borderRadius:999,
                background:sgnCol(v),color:"#fff",letterSpacing:"0.05em"}}>{sgnTxt(v)}</span>
            </span>
          ))}
          <span style={{color:pal.bdr}}>→</span>
          <span style={{display:"inline-flex",alignItems:"center",gap:"0.4rem"}}>
            <span style={{fontSize:"1.12rem",color:pal.ink}}>f(x) = {num(fv)}</span>
            <span style={{fontSize:"1.05rem",padding:"0.18rem 0.75rem",borderRadius:999,
              background:sgnCol(fv),color:"#fff",letterSpacing:"0.05em"}}>{sgnTxt(fv)}</span>
          </span>
        </div>
      )}

      <AnimatePresence>
        {solved && (
          <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}
            style={{marginTop:"0.85rem",borderRadius:14,padding:"0.95rem 1.1rem",
              borderLeft:`6px solid ${pal.warm}`,background:dark?`${pal.warm}14`:`${pal.warm}09`,
              fontSize:"1.22rem",color:pal.ink,lineHeight:1.75}}>
            Two flips, two gold lines, and nothing else ever happened. Between them exactly{" "}
            <b>one switch is down</b>, so the product is negative there, and on both outsides the
            two switches agree, so it is positive.
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

function IneqSlideContent1({dark, next}) {
  const pal = P(dark)
  const neg = dark ? "#e07a5f" : "#A32D2D"
  const [swept, setSwept] = useState(false)

  return (
    <>
      {/* A coach who reads the heading aloud is noise, and the heading is
          printed two inches below him. Pi's line says the one thing the
          heading does not, which is that nothing new has to be learned to
          answer this. */}
      <SlideIntro dark={dark} beats={[
        { mood:"challenge", eyebrow:"Coach Pi",
          text:"You already know how to draw this curve, and that turns out to be the whole method." },
      ]}/>
      <SectionTitle dark={dark} accent={pal.warm} eyebrow="Inequalities">
        An equation asks <span style={{color:pal.sandT}}>where a function is zero</span>.<br/>
        <span style={{color:pal.warmT}}>An inequality asks where it is positive, and where negative.</span>
      </SectionTitle>

      <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75,marginBottom:"1.1rem"}}>
        That is the whole of it. An inequality is <b style={{color:pal.warmT}}>the study of the sign
        of a function</b>, nothing more. So take one function and go find where each sign lives.
      </div>

      <div style={{borderRadius:20,padding:"1.3rem 1.2rem 1.15rem",marginBottom:"1.1rem",
        textAlign:"center",border:`2.5px solid ${pal.warm}`,
        background:dark?`${pal.warm}16`:`${pal.warm}0c`,
        boxShadow:dark?`0 8px 30px ${pal.warm}22`:`0 8px 26px ${pal.warm}1a`}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(2.1rem, 8.5vw, 2.9rem)",
          fontWeight:800,letterSpacing:"-0.02em",color:pal.ink,lineHeight:1.1}}>
          f(x) = x² − 4
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.5rem, 6vw, 2rem)",
          fontWeight:700,color:pal.warmT,lineHeight:1.2,marginTop:"0.45rem"}}>
          = (x − 2)(x + 2)
        </div>
        <div style={{fontSize:"1.18rem",color:pal.ink,lineHeight:1.65,marginTop:"0.8rem",
          maxWidth:520,marginLeft:"auto",marginRight:"auto"}}>
          Written this way it is a <b>product of two things</b>, and you have known how the sign of a
          product works since you were about ten.
        </div>
      </div>

      <SignProbe dark={dark} onDone={()=>setSwept(true)}/>

      {swept && (
        <motion.div initial={{opacity:0,y:10}} animate={{opacity:1,y:0}} transition={{duration:0.4}}>
          <div style={{borderRadius:18,padding:"1.2rem 1.25rem",marginBottom:"1rem",
            border:`2.5px solid ${pal.sage}`,background:dark?`${pal.sage}16`:`${pal.sage}0c`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.92rem",fontWeight:800,
              letterSpacing:"0.13em",textTransform:"uppercase",color:pal.sageT,marginBottom:"0.7rem"}}>
              Why each stretch got the sign it got
            </div>
            {/* The mechanism is stated once. A paragraph, then three cards,
                then a closing sentence about what the picture has been
                showing all along is the same information three times over.
                The cards are the clearest of the three, so they keep the job
                and the prose carries the one thing they cannot show: WHERE
                each factor flips. */}
            <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.8,marginBottom:"0.9rem"}}>
              The two factors flip at different places: <b>x + 2</b> at{" "}
              <b style={{color:pal.sandT}}>−2</b>, <b>x − 2</b> at{" "}
              <b style={{color:pal.sandT}}>2</b>. Between them, only one of them has.
            </div>
            <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(200px,1fr))",gap:"0.6rem"}}>
              {[
                { where:"x < −2",  a:"−", b:"−", res:"positive", col:pal.sage, colT:pal.sageT },
                { where:"−2 < x < 2", a:"−", b:"+", res:"negative", col:neg, colT:neg },
                { where:"x > 2",   a:"+", b:"+", res:"positive", col:pal.sage, colT:pal.sageT },
              ].map(({where,a,b,res,col,colT})=>(
                <div key={where} style={{borderRadius:14,padding:"0.85rem 0.9rem",textAlign:"center",
                  border:`2px solid ${col}`,background:dark?`${col}16`:`${col}0b`}}>
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.15rem",fontWeight:800,
                    color:pal.ink}}>{where}</div>
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.5rem",fontWeight:800,
                    color:pal.ink2,margin:"0.4rem 0"}}>({a})·({b})</div>
                  <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:800,color:colT}}>
                    {res}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(250px,1fr))",
            gap:"0.75rem",marginBottom:"1.1rem"}}>
            {[
              { col:pal.sage, colT:pal.sageT, q:<>x² − 4 &gt; 0</>, ans:<>x &lt; −2 &nbsp;or&nbsp; x &gt; 2</> },
              { col:neg,      colT:neg,       q:<>x² − 4 &lt; 0</>, ans:<>−2 &lt; x &lt; 2</> },
            ].map(({col,colT,q,ans},i)=>(
              <div key={i} style={{borderRadius:15,padding:"1rem 1.05rem",
                border:`2.5px solid ${col}`,background:dark?`${col}16`:`${col}0b`}}>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.6rem",fontWeight:800,
                  color:pal.ink,lineHeight:1.2}}>{q}</div>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.5rem",fontWeight:800,
                  color:colT,lineHeight:1.3,marginTop:"0.5rem"}}>{ans}</div>
              </div>
            ))}
          </div>

          <SlideVerdict dark={dark}/>
          <Next dark={dark} onClick={next}/>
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
  const neg = dark ? '#f87171' : '#dc2626'
  const ROOTS = [-2, 3]
  const f = x => x * x - x - 6
  const REGIONS = [
    { key:'L', label:'x < −2',      test:-3 },
    { key:'M', label:'−2 < x < 3',  test:0 },
    { key:'R', label:'x > 3',       test:4 },
  ]
  const lineMin = -5, lineMax = 5

  const [revealed, setRevealed] = useState({}) // key -> {val, positive}
  const [selected, setSelected] = useState({})
  const [checked, setChecked] = useState(false)
  const [reaction, setReaction] = useState("")
  const correctRef = useRef(-1)
  const wrongRef = useRef(-1)

  const allRevealed = REGIONS.every(r => revealed[r.key])

  function reveal(key) {
    if (revealed[key]) return
    const region = REGIONS.find(r => r.key === key)
    const val = f(region.test)
    playSound('discover')
    setRevealed(r => ({...r, [key]: {val, positive: val > 0}}))
  }

  function toggleSelect(key) {
    if (checked && answerCorrect) return
    if (!allRevealed) return
    setChecked(false)
    setSelected(s => ({...s, [key]: !s[key]}))
  }

  function onCardTap(key) {
    if (!revealed[key]) reveal(key)
    else if (allRevealed) toggleSelect(key)
  }

  function checkAnswer() {
    setChecked(true)
    const correct = REGIONS.every(r => !!selected[r.key] === revealed[r.key].positive)
    setReaction(correct ? pickVariant(MCQ_CORRECT_LINES, correctRef) : pickVariant(MCQ_WRONG_LINES, wrongRef))
    playSound(correct ? 'discover' : 'wrong')
  }

  const answerCorrect = checked && REGIONS.every(r => !!selected[r.key] === revealed[r.key]?.positive)

  return (
    <>
      <SectionTitle dark={dark} accent={pal.sage} eyebrow="Inequalities">
        You don't need to test every point.<br/>
        <span style={{color:pal.sageT}}>Just one per region.</span>
      </SectionTitle>

      {/* The hero carries no prose about the roots: the factored form does
          that talking, and the fact that makes the method legal gets one
          sentence and one consequence instead of four lines. */}
      <div style={{borderRadius:20,padding:"1.3rem 1.2rem 1.1rem",marginBottom:"1rem",
        textAlign:"center",border:`2.5px solid ${pal.sage}`,
        background:dark?`${pal.sage}14`:`${pal.sage}0a`}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(2rem, 8vw, 2.6rem)",fontWeight:800,
          letterSpacing:"-0.02em",color:pal.ink,lineHeight:1.15}}>
          x² − x − 6 &gt; 0
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.4rem, 5.5vw, 1.85rem)",
          fontWeight:700,color:pal.sageT,lineHeight:1.2,marginTop:"0.4rem"}}>
          (x + 2)(x − 3) &gt; 0
        </div>
        <div style={{display:"flex",justifyContent:"center",gap:"0.5rem",flexWrap:"wrap",marginTop:"0.85rem"}}>
          {["−2","3"].map(r=>(
            <span key={r} style={{fontFamily:"'DM Mono',monospace",fontSize:"1.15rem",fontWeight:800,
              padding:"0.35rem 0.95rem",borderRadius:999,color:pal.sandT,
              border:`2px solid ${pal.sand}`,background:dark?`${pal.sand}1e`:`${pal.sand}12`}}>
              zero at x = {r}
            </span>
          ))}
        </div>
      </div>

      <div style={{display:"flex",gap:"0.85rem",alignItems:"flex-start",
        padding:"1rem 1.15rem",borderRadius:15,marginBottom:"1.1rem",
        borderLeft:`5px solid ${pal.warm}`,background:dark?`${pal.warm}16`:`${pal.warm}0b`}}>
        <span style={{fontSize:"1.7rem",flexShrink:0,lineHeight:1.15}}>🔑</span>
        <div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.42rem",fontWeight:800,
            color:pal.ink,lineHeight:1.35,marginBottom:"0.4rem"}}>
            A curve can only change sign where it touches zero.
          </div>
          <div style={{fontSize:"1.24rem",color:pal.ink,lineHeight:1.75}}>
            So inside one piece the sign never varies, ever. <b style={{color:pal.warmT}}>Test one
            point and you own the whole piece.</b>
          </div>
        </div>
      </div>

      <SignExplorer dark={dark} pal={pal} neg={neg} roots={ROOTS} regions={REGIONS} f={f}
        revealed={revealed} selected={selected} allRevealed={allRevealed}
        checked={checked} answerCorrect={answerCorrect} reaction={reaction}
        onCardTap={onCardTap} onCheck={checkAnswer}
        lineMin={lineMin} lineMax={lineMax}/>

      {/* The hand-over after all three regions are revealed lives INSIDE the
          playground, not here. A banner, an ask and Pi's read sitting down
          below a 400px graph announce a change that happened up there, where
          the three cards become an answer, and a header that switches lines
          quietly marks no moment at all. Inside the playground the hand-over
          is an event: Pi says the exploring is over, the ask is set as an
          ask, and the cards themselves grow a select box, so the new job of a
          tap is visible on the control rather than described somewhere above
          it. */}

      <AnimatePresence>
        {answerCorrect && (
          <motion.div initial={{opacity:0, y:8}} animate={{opacity:1, y:0}} transition={{duration:0.3}}>
            {/* A paragraph that asserts the alternation and stops there
                leaves the reader with a procedure and no reason. The
                load-bearing idea gets hero treatment and a line on when to
                reach for it, and the argument chosen is the one that makes
                the result inevitable: the alternation is the hero, the reason
                is the factored form (each factor flips sign exactly once, at
                its own root, so crossing one root flips exactly one of them),
                and that same reason immediately explains the case where the
                rule seems to break, a repeated root. */}
            <ConceptCard dark={dark} accent={pal.sage} title="Why this always works">
              <div style={{display:"flex",alignItems:"center",justifyContent:"center",
                gap:"0.55rem",flexWrap:"wrap",marginBottom:"0.9rem"}}>
                {[{s:"+",c:pal.sage},{s:"−",c:neg},{s:"+",c:pal.sage}].map(({s,c},i)=>(
                  <motion.span key={i} initial={{scale:0.5,opacity:0}} animate={{scale:1,opacity:1}}
                    transition={{delay:0.15+i*0.13,type:"spring",stiffness:380,damping:16}}
                    style={{display:"inline-flex",alignItems:"center",justifyContent:"center",
                      width:58,height:58,borderRadius:16,fontFamily:"'DM Mono',monospace",
                      fontSize:"2.3rem",fontWeight:800,color:c,
                      border:`2.5px solid ${c}`,background:dark?`${c}18`:`${c}0c`}}>{s}</motion.span>
                ))}
              </div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.42rem",fontWeight:700,
                color:pal.ink,lineHeight:1.45,textAlign:"center",marginBottom:"1rem"}}>
                The sign <span style={{color:pal.sageT}}>alternates</span> at every root you cross.
              </div>

              <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(240px,1fr))",gap:"0.7rem"}}>
                <div style={{borderRadius:14,padding:"0.95rem 1.1rem",
                  border:`2px solid ${pal.sand}`,background:dark?`${pal.sand}16`:`${pal.sand}0b`}}>
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:800,
                    letterSpacing:"0.08em",textTransform:"uppercase",color:pal.sandT,marginBottom:"0.4rem"}}>
                    Why it must alternate
                  </div>
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",fontWeight:800,
                    color:pal.ink,marginBottom:"0.45rem"}}>
                    (x + 2)(x − 3)
                  </div>
                  <div style={{fontSize:"1.18rem",color:pal.ink,lineHeight:1.65}}>
                    Each bracket flips sign <b style={{color:pal.sandT}}>exactly once</b>, at its own
                    root. Crossing one root flips one bracket, so the product flips with it. Nothing
                    else on the line can change a sign.
                  </div>
                </div>
                <div style={{borderRadius:14,padding:"0.95rem 1.1rem",
                  border:`2px solid ${pal.warm}`,background:dark?`${pal.warm}16`:`${pal.warm}0b`}}>
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:800,
                    letterSpacing:"0.08em",textTransform:"uppercase",color:pal.warmT,marginBottom:"0.4rem"}}>
                    The case that proves it
                  </div>
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",fontWeight:800,
                    color:pal.ink,marginBottom:"0.45rem"}}>
                    (x − 3)²
                  </div>
                  <div style={{fontSize:"1.18rem",color:pal.ink,lineHeight:1.65}}>
                    Here the same root appears twice, so crossing it flips <i>two</i> brackets at
                    once and the sign comes back where it started. A repeated root{" "}
                    <b style={{color:pal.warmT}}>touches without alternating</b>.
                  </div>
                </div>
              </div>

              <div style={{marginTop:"0.9rem",fontSize:"1.2rem",color:pal.ink,lineHeight:1.7}}>
                Three taps, and you had the sign of the <i>whole</i> line. Collecting the pieces that
                came out positive <b style={{color:pal.sageT}}>is</b> the solution set, with nothing else to do.
              </div>
              <div style={{marginTop:"0.6rem",fontSize:"1.18rem",color:pal.ink2,lineHeight:1.7}}>
                Reach for this whenever an expression factors and you are asked <i>where</i> rather
                than <i>when</i>: polynomials of any degree, fractions, products of several brackets.
                Find the roots, test one point per piece, read off the regions.
              </div>
            </ConceptCard>
          </motion.div>
        )}
      </AnimatePresence>

      <SlideVerdict dark={dark}/>
      {answerCorrect && <Next dark={dark} onClick={next}/>}
    </>
  )
}

// The single, unified interactive: a big SVG plot (roots already pinned,
// never something to click precisely) sitting right above three big region
// cards. The SAME tap on a card first reveals that region's sign, then, once
// all three are revealed, doubles as the answer toggle for "which regions
// solve the inequality," finishing with one big Check button. No numbered
// steps, no collapse/expand shell, no table.
//
// The picture is the curve, not a bare sign-chart line. A sign chart is the
// CONCLUSION of the method, so drawing one as the subject explains nothing
// about why a piece has the sign it has: the + and the − simply appear. The
// curve is the reason, so tapping a piece sends the test point climbing from
// the axis to the curve to land either above it or below it, which is the
// whole of what "positive there" means.
function SignExplorer({ dark, pal, neg, roots, regions, f, revealed, selected, allRevealed,
                        checked, answerCorrect, reaction, onCardTap, onCheck, lineMin, lineMax }) {
  const W = 680, H = 400, M = 54
  const XMIN = -4.5, XMAX = 5.5, YMIN = -9, YMAX = 21
  const px = x => M + (x - XMIN) / (XMAX - XMIN) * (W - 2 * M)
  const py = y => (H - M) - (y - YMIN) / (YMAX - YMIN) * (H - 2 * M)
  const y0 = py(0), x0 = px(0)
  const axis = dark ? "#5f574c" : "#b5aca1"
  const lab  = dark ? "#9e9080" : "#6b6258"
  const boundsOf = key => key === 'L' ? [XMIN, roots[0]] : key === 'M' ? [roots[0], roots[1]] : [roots[1], XMAX]
  const nRevealed = regions.filter(r => revealed[r.key]).length
  const nSelected = regions.filter(r => selected[r.key]).length
  const seg = (from, to) => {
    const pts = []
    for (let i = 0; i <= 70; i++) { const x = from + (to - from) * i / 70; pts.push(`${px(x).toFixed(1)},${py(f(x)).toFixed(1)}`) }
    return pts.join(" ")
  }

  return (
    <div style={{ background:pal.card, border:`2px solid ${pal.bdr}`, borderRadius:20,
                  padding:"1.1rem 1rem 1.2rem", marginBottom:"1.2rem",
                  boxShadow: dark?"0 6px 28px rgba(0,0,0,0.3)":"0 6px 28px rgba(0,0,0,0.07)" }}>

      {/* ── the two phases, marked as two phases ─────────────────────────── */}
      {!allRevealed ? (
        <>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.45rem, 5.5vw, 1.8rem)",
            fontWeight:800,color:pal.ink,lineHeight:1.3,marginBottom:"0.25rem"}}>
            Tap a piece to test it.
          </div>
          <div style={{fontSize:"1.16rem",color:pal.ink2,lineHeight:1.6,marginBottom:"0.7rem"}}>
            One point is enough. Watch where it lands against the axis.
          </div>
          <div style={{display:"flex",alignItems:"center",gap:"0.55rem",marginBottom:"0.9rem"}}>
            {regions.map(r => (
              <span key={`d${r.key}`} style={{width:13,height:13,borderRadius:999,
                border:`2.5px solid ${revealed[r.key] ? pal.sage : pal.bdr}`,
                background: revealed[r.key] ? pal.sage : "transparent"}}/>
            ))}
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:700,
              letterSpacing:"0.05em",color:pal.ink2}}>
              {nRevealed} of 3 tested. Test all three and the pattern shows itself
            </span>
          </div>
        </>
      ) : (
        <motion.div
          initial={{opacity:0, y:-10, scale:0.97}} animate={{opacity:1, y:0, scale:1}}
          transition={{type:"spring", stiffness:260, damping:22}}
          style={{borderRadius:16, padding:"1rem 1.05rem 1.05rem", marginBottom:"1.1rem",
            border:`2.5px solid ${pal.warm}`, background: dark?`${pal.warm}18`:`${pal.warm}0c`}}>
          <ChallengeHead dark={dark} accent={pal.warm} topic="Your turn" flavour="work"/>
          <div style={{display:"flex",alignItems:"center",gap:"0.5rem",marginBottom:"0.85rem"}}>
            {/* The banner, the ask and the cards' own checkbox already
                announce the mode change, so Pi does not repeat it. He names
                the trap instead, which is that this is the first question in
                the chapter whose answer is more than one stretch. */}
            <Coach mood="challenge" size={58} dark={dark} showBubble autoSpeak speakOnVisible
              message="A single answer here can be made of more than one stretch, which is what catches people out."/>
          </div>
          <AskBlock dark={dark} col={pal.warmT} ink={pal.ink} ink2={pal.ink2}
            node={<>You have tested all three pieces. Which of them satisfy <b>x² − x − 6 &gt; 0</b>?</>}/>
          <div style={{display:"flex",gap:"0.65rem",alignItems:"flex-start",marginTop:"0.85rem",
            paddingTop:"0.8rem",borderTop:`2px dashed ${dark?`${pal.warm}55`:`${pal.warm}44`}`}}>
            {/* The control announces itself: every card carries a checkbox
                reading "Tap to pick", and the Check button sits right under
                them with its job written on it, so no stage direction is
                needed here. What is left is the one thing neither of those
                can say, which is that the meaning of a tap has changed and
                that a tap is reversible. */}
            <span style={{fontSize:"1.25rem",lineHeight:1.2,flexShrink:0}}>👆</span>
            <div style={{fontSize:"1.16rem",color:pal.ink,lineHeight:1.65}}>
              A tap no longer tests, it <b>picks</b>. Tap again to drop a piece.
            </div>
          </div>
        </motion.div>
      )}

      <svg viewBox={`0 0 ${W} ${H}`} style={{ width:"100%", height:"auto", display:"block" }}>
        {regions.map(r => {
          const [lo, hi] = boundsOf(r.key)
          const rs = revealed[r.key]
          const isSel = !!selected[r.key]
          const col = rs ? (rs.positive ? pal.sage : neg) : null
          const wR = px(hi) - px(lo)
          return (
            <g key={r.key} onClick={()=>onCardTap(r.key)} style={{cursor:"pointer"}}>
              <rect x={px(lo)} y={M-14} width={wR} height={H-2*M+28}
                fill={col || (dark?"#ffffff":"#1a1814")} opacity={col ? (dark?0.2:0.13) : (dark?0.035:0.025)}/>
              {!rs && (
                <>
                  <rect x={px(lo)+4} y={M-10} width={Math.max(0,wR-8)} height={H-2*M+20}
                    fill="none" stroke={axis} strokeWidth={2} strokeDasharray="10,8" opacity={0.6} rx={9}/>
                  <motion.text initial={{opacity:0.45}} x={px(lo)+wR/2} y={M+14} textAnchor="middle"
                    animate={{opacity:[0.45,1,0.45]}} transition={{duration:1.7,repeat:Infinity}}
                    fontFamily="'DM Mono',monospace" fontSize={wR>150?22:18} fontWeight="bold"
                    letterSpacing="1.2" fill={pal.warm}>
                    {wR > 150 ? "TAP TO TEST" : "TEST"}
                  </motion.text>
                </>
              )}
              {isSel && (
                <rect x={px(lo)+4} y={M-10} width={Math.max(0,wR-8)} height={H-2*M+20}
                  fill="none" stroke={col} strokeWidth={5} rx={9}/>
              )}
            </g>
          )
        })}

        <line x1={M-14} y1={y0} x2={W-M+14} y2={y0} stroke={axis} strokeWidth={3}/>
        <line x1={x0} y1={M-14} x2={x0} y2={H-M+14} stroke={axis} strokeWidth={2} opacity={0.45}/>
        {/* A number on this graph has to be doing a job. The roots ARE the
            boundaries being reasoned about and a revealed test point IS the
            evidence, so those carry numbers; every other tick would answer a
            question nobody asked, since the heights are already written out
            in the readouts and the x of a test point is already inside
            "f(−3) = 6". Unnumbered ticks keep it reading as an axis without
            adding anything to read. */}
        {[-4,-3,-2,-1,1,2,3,4,5].map(v=>(
          <line key={`tk${v}`} x1={px(v)} y1={y0-7} x2={px(v)} y2={y0+7}
            stroke={axis} strokeWidth={2} opacity={0.65}/>
        ))}
        <text x={W-M+12} y={y0-16} textAnchor="end" fontFamily="'DM Mono',monospace"
          fontSize={24} fontWeight="bold" fontStyle="italic" fill={lab}>x</text>

        {/* the curve, one piece per region, taking its colour as each is tested */}
        {regions.map(r => {
          const [lo, hi] = boundsOf(r.key)
          const rs = revealed[r.key]
          return <polyline key={`c${r.key}`} points={seg(lo, hi)} fill="none"
            stroke={rs ? (rs.positive ? pal.sage : neg) : pal.ink2}
            strokeWidth={8} strokeLinecap="round" opacity={rs ? 1 : 0.45}/>
        })}

        {roots.map(r => (
          <g key={r}>
            <circle cx={px(r)} cy={y0} r={15} fill={pal.sand} stroke={pal.card} strokeWidth={5}/>
            <text x={px(r)} y={y0+46} textAnchor="middle" fontFamily="'DM Mono',monospace"
              fontSize={27} fontWeight="bold" fill={pal.sand}>{String(r).replace("-","−")}</text>
          </g>
        ))}

        {/* the test point: from the axis up (or down) to the curve, the reason */}
        {regions.map(r => {
          const rs = revealed[r.key]
          if (!rs) return null
          const t = r.test, v = f(t)
          const col = rs.positive ? pal.sage : neg
          return (
            <motion.g key={`t${r.key}`} initial={{opacity:0}} animate={{opacity:1}} transition={{duration:0.35}}>
              <line x1={px(t)} y1={y0} x2={px(t)} y2={py(v)} stroke={col} strokeWidth={5}
                strokeDasharray="9,7"/>
              <circle cx={px(t)} cy={py(v)} r={13} fill={col} stroke={pal.card} strokeWidth={4}/>
              <circle cx={px(t)} cy={y0} r={7} fill={col}/>
              {/* the readout clears the curve it belongs to, and steps aside when
                  the test point sits on the y-axis where the ticks live */}
              <text x={px(t) + (rs.positive ? (t < 0 ? 62 : -62) : (Math.abs(t) < 0.5 ? 54 : 0))}
                y={py(v) + (rs.positive ? -30 : 44)}
                textAnchor="middle"
                fontFamily="'DM Mono',monospace" fontSize={21} fontWeight="bold" fill={col}>
                f({String(t).replace("-","−")}) = {String(v).replace("-","−")}
              </text>
            </motion.g>
          )
        })}
      </svg>

      <div style={{ display:"flex", gap:"0.9rem", flexWrap:"wrap", justifyContent:"center" }}>
        {regions.map(r => {
          const rs = revealed[r.key]
          const isSel = !!selected[r.key]
          const col = rs ? (rs.positive ? pal.sage : neg) : pal.bdr
          return (
            <motion.button key={r.key}
              whileHover={{y:-3, scale:1.02}} whileTap={{scale:0.96}}
              onClick={() => onCardTap(r.key)}
              style={{ flex:"1 1 170px", minWidth:160, borderRadius:16, padding:"1.1rem 1rem",
                       borderWidth:2.5, borderStyle:"solid", borderColor: isSel ? col : (rs ? col : pal.bdr),
                       background: isSel ? `${col}22` : pal.card, cursor:"pointer", textAlign:"center",
                       boxShadow: dark?"0 2px 14px rgba(0,0,0,0.25)":"0 2px 14px rgba(0,0,0,0.06)" }}>
              <div style={{fontFamily:"'DM Mono',monospace", fontWeight:700, fontSize:"1.05rem", color:pal.ink, marginBottom:"0.55rem"}}>
                {r.label}
              </div>
              {/* A hyphen on the card where the graph beside it prints a true
                  minus makes "f(-3)" and "f(−3) = 6" read as two different
                  numbers, so these go through fmtN. */}
              {!rs ? (
                <div style={{fontSize:"1.08rem", fontWeight:700, color:pal.warmT}}>try x = {fmtN(r.test)} →</div>
              ) : (
                <>
                  <div style={{fontFamily:"'DM Mono',monospace", fontSize:"1.08rem", color:pal.ink2, marginBottom:"0.35rem"}}>
                    f({fmtN(r.test)}) = {fmtN(rs.val)}
                  </div>
                  <div style={{fontSize:"1.3rem", fontWeight:800, color: rs.positive ? pal.sageT : neg}}>
                    {rs.positive ? 'positive (+)' : 'negative (−)'}
                  </div>
                </>
              )}
              {/* Once the exploring is done the same card stops being a
                  reveal and becomes a checkbox, so it says so on itself. A
                  mode announced only by a sentence above the graph is a mode
                  most people never learn. */}
              {allRevealed && (
                <motion.div
                  initial={{opacity:0, height:0}} animate={{opacity:1, height:"auto"}}
                  transition={{duration:0.3, delay:0.15}}
                  style={{overflow:"hidden", marginTop:"0.65rem", paddingTop:"0.6rem",
                    borderTop:`1.5px dashed ${pal.bdr}`, display:"flex", alignItems:"center",
                    justifyContent:"center", gap:"0.5rem"}}>
                  <span style={{width:24, height:24, borderRadius:7, flexShrink:0,
                    border:`2.5px solid ${isSel ? col : pal.ink2}`,
                    background: isSel ? col : "transparent",
                    color:"#fff", fontSize:"0.95rem", fontWeight:900, lineHeight:"19px"}}>
                    {isSel ? "✓" : ""}
                  </span>
                  <motion.span
                    animate={isSel ? {opacity:1} : {opacity:[0.55,1,0.55]}}
                    transition={isSel ? {duration:0.2} : {duration:1.8, repeat:Infinity}}
                    style={{fontFamily:"'DM Mono',monospace", fontSize:"0.95rem", fontWeight:800,
                      letterSpacing:"0.09em", textTransform:"uppercase",
                      color: isSel ? col : pal.warmT}}>
                    {/* "In the answer" is a claim about the solution set, not
                        a caption, so it is not set as the smallest type on
                        the card. */}
                    {isSel ? "In the answer" : "Tap to pick"}
                  </motion.span>
                </motion.div>
              )}
            </motion.button>
          )
        })}
      </div>

      {allRevealed && (
        <motion.div initial={{opacity:0, y:8}} animate={{opacity:1, y:0}} style={{marginTop:"1.4rem", textAlign:"center"}}>
          {checked && (
            <motion.div initial={{opacity:0, y:6}} animate={{opacity:1, y:0}}
              style={{ padding:"0.9rem 1.1rem", borderRadius:12, marginBottom:"0.9rem",
                       background: answerCorrect ? 'rgba(45,90,78,0.12)' : 'rgba(163,45,45,0.1)',
                       border:`2px solid ${answerCorrect ? pal.sage : neg}`,
                       display:"flex", alignItems:"center", gap:"0.8rem", textAlign:"left" }}>
              <Coach mood={answerCorrect ? "correct" : "wrong"}
                message={reaction || (answerCorrect ? "Exactly right ✓" : "Not quite. Tap a card to change your pick.")}
                size={44} showBubble autoSpeak dark={dark}/>
            </motion.div>
          )}
          {!(checked && answerCorrect) && (
            <>
              <div style={{fontFamily:"'DM Mono',monospace", fontSize:"0.95rem", fontWeight:700,
                letterSpacing:"0.05em", color: nSelected ? pal.ink2 : pal.warmT, marginBottom:"0.6rem"}}>
                {nSelected === 0
                  ? "Nothing picked yet, choose at least one piece"
                  : `${nSelected} piece${nSelected > 1 ? "s" : ""} in your answer`}
              </div>
              <motion.button whileHover={{y:-2, boxShadow:`0 6px 18px ${pal.warm}44`}} whileTap={{scale:0.96}}
                onClick={onCheck} disabled={!nSelected}
                style={{ background:pal.warm, border:"none", borderRadius:10, padding:"0.8rem 2rem",
                         color:"#fff", fontSize:"1.05rem", fontWeight:700,
                         cursor: nSelected ? "pointer" : "not-allowed",
                         opacity: nSelected ? 1 : 0.5 }}>
                {checked ? "Check again" : "Check my answer"}
              </motion.button>
            </>
          )}
        </motion.div>
      )}
    </div>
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
  // a bet instead, same roots, one sign different, do they answer y > 0 in
  // the same place, and the playground is what the bet buys. The flip is a
  // check rather than an instruction.
  const [bet, setBet] = useState(null)
  const [opensUp, setOpensUp] = useState(true)
  const [seen, setSeen] = useState({up: true, down: false})
  const [mcqDone, setMcqDone] = useState(false)

  const choose = (up) => {
    if (up === opensUp) return
    setOpensUp(up)
    setSeen(s => ({...s, [up ? 'up' : 'down']: true}))
    playSound('discover')
  }

  const bothSeen = seen.up && seen.down
  const accent = opensUp ? pal.sage : pal.warm

  // Shared coordinate frame: only outerY/vertexY flip between states, so the
  // curve performs a clean, structurally-identical morph (framer-motion can
  // interpolate the two path strings directly). Roots sit exactly ON the
  // curve (segment endpoints at the axis), so label chips get a guaranteed
  // clearance margin instead of guessing at the curve's position.
  const L = 50, R = 590, vx = 320, axisY = 150, rL = 233, rR = 407
  const outerY = opensUp ? 46 : 254
  const vertexY = opensUp ? 254 : 46
  const midL = (L + rL) / 2, midLV = (rL + vx) / 2, midRV = (vx + rR) / 2, midR = (rR + R) / 2
  const curveD = `M${L},${outerY} C${midL},${outerY} ${midL},${axisY} ${rL},${axisY} C${midLV},${axisY} ${midLV},${vertexY} ${vx},${vertexY} C${midRV},${vertexY} ${midRV},${axisY} ${rR},${axisY} C${midR},${axisY} ${midR},${outerY} ${R},${outerY}`

  return (
    <>
      <SectionTitle dark={dark} eyebrow="The missing piece" accent={pal.warm}>Which Way Does It Open?</SectionTitle>

      {/* Stage direction such as "flip the switch below and watch the curve
          flip live" belongs on the switch itself as a pill. What is left
          here is the fact the slide turns on. */}
      {/* The words that carry the idea wear the slide's colours and the
          extra weight, and the one that matters most steps up a size, so a
          reader skimming the highlights alone still gets the point. */}
      {/* The lead is one line. Handing over the whole setup here, including
          which number is the variable, repeats what the bet and the strip
          after it both say, and the rest is earned. */}
      <div style={{margin: '8px 0 20px'}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.38rem",fontWeight:700,
          color:pal.ink,lineHeight:1.5}}>
          Two functions, built from the very same brackets.
        </div>
      </div>

      {bet === null ? (
        <motion.div initial={{opacity:0,y:10}} animate={{opacity:1,y:0}}
          style={{borderRadius:20, padding:'1.3rem 1.3rem 1.35rem', marginBottom:'1.3rem',
            border:`2.5px solid ${pal.sand}`, background: dark?`${pal.sand}14`:`${pal.sand}09`,
            boxShadow: dark?`0 8px 30px ${pal.sand}22`:`0 8px 26px ${pal.sand}18`}}>
          <div style={{display:'flex',alignItems:'center',gap:'0.5rem',marginBottom:'0.7rem'}}>
            <motion.span initial={{scale:0,rotate:-20}} animate={{scale:1,rotate:0}}
              transition={{type:'spring',stiffness:380,damping:16}}
              style={{fontSize:'1.35rem',display:'inline-block'}}>🔮</motion.span>
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:'1rem',fontWeight:800,
              letterSpacing:'0.1em',textTransform:'uppercase',color:pal.sandT}}>
              Call it before you look
            </span>
          </div>
          {/* Nothing here but the decision. Extra writing and extra graphics
              (a diagram of question marks, another sentence or two) only add
              reading in front of the same single decision. Two big formulas,
              one line saying what the only difference is, one question, two
              large answers. */}
          <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(250px,1fr))',
            gap:'0.7rem',marginBottom:'0.7rem'}}>
            {[{k:'plain',c:pal.sage,ct:pal.sageT},
              {k:'neg',  c:pal.warm,ct:pal.warmT}].map(({k,c,ct})=>(
              <div key={k} style={{borderRadius:16,padding:'1.15rem 0.8rem',textAlign:'center',
                border:`2.5px solid ${c}`,background: dark?`${c}16`:`${c}0b`,
                fontFamily:"'Fraunces',serif",fontSize:'clamp(1.35rem,5.2vw,1.72rem)',
                fontWeight:800,color:ct,lineHeight:1.2,
                display:'flex',alignItems:'center',justifyContent:'center',gap:'0.16em'}}>
                <span>y =</span>
                {k==='neg' && (
                  <motion.span animate={{scale:[1,1.14,1]}}
                    transition={{duration:1.8,repeat:Infinity,ease:'easeInOut'}}
                    style={{display:'inline-flex',alignItems:'center',justifyContent:'center',
                      width:'1.1em',height:'1.1em',borderRadius:'50%',background:c,color:'#fff',
                      fontSize:'0.9em',lineHeight:1}}>−</motion.span>
                )}
                <span>(x + 1)(x − 2)</span>
              </div>
            ))}
          </div>

          <div style={{fontFamily:"'Fraunces',serif",fontSize:'1.15rem',color:pal.ink2,
            lineHeight:1.55,textAlign:'center',marginBottom:'0.9rem'}}>
            Same brackets, same crossings at <b style={{color:pal.ink}}>−1</b> and{" "}
            <b style={{color:pal.ink}}>2</b>. One minus sign of difference.
          </div>

          <div style={{fontFamily:"'Fraunces',serif",fontSize:'clamp(1.3rem,5vw,1.55rem)',
            fontWeight:800,color:pal.ink,lineHeight:1.35,marginBottom:'0.85rem'}}>
            Where is each one <span style={{color:pal.sandT}}>above the axis</span>?
          </div>

          <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(250px,1fr))',gap:'0.7rem'}}>
            {[{k:'same',col:pal.ink2,h:'In the same places',
               t:'Same roots, same answer.'},
              {k:'opp', col:pal.sandT,h:'In opposite places',
               t:'The minus flips every value.'}].map(({k,col,h,t})=>(
              <motion.button key={k} whileHover={{y:-3,boxShadow:`0 10px 26px ${col}33`}} whileTap={{scale:0.97}}
                onClick={()=>{ setBet(k); playSound(k==='opp'?'discover':'wrong') }}
                style={{padding:'1.15rem 1.1rem 1.2rem',borderRadius:16,cursor:'pointer',textAlign:'left',
                  border:`2.5px solid ${pal.bdr}`,background:pal.card,fontFamily:'inherit'}}>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:'1.36rem',fontWeight:800,
                  color:col,lineHeight:1.2,marginBottom:'0.3rem'}}>{h}</div>
                <div style={{fontSize:'1.1rem',fontWeight:600,lineHeight:1.4,color:pal.ink2}}>{t}</div>
              </motion.button>
            ))}
          </div>
        </motion.div>
      ) : (
        <motion.div initial={{opacity:0,y:-6}} animate={{opacity:1,y:0}}
          style={{borderRadius:15, padding:'0.95rem 1.1rem', marginBottom:'1.1rem',
            borderLeft:`6px solid ${bet==='opp'?pal.sage:pal.warm}`,
            background: dark?`${bet==='opp'?pal.sage:pal.warm}14`:`${bet==='opp'?pal.sage:pal.warm}09`,
            fontSize:'1.2rem',color:pal.ink,lineHeight:1.7}}>
          {/* The verdict gives the reason, not just WHICH answer was right.
              The reason is one short chain and it is the whole slide: zero is
              the only number a minus sign leaves where it is, so the
              crossings hold still while everything between and beyond them
              changes side. */}
          {bet === 'opp'
            ? <>Right. The roots are where <b>y = 0</b>, and zero is the one number a minus
                sign cannot move, so the crossings stay put. Everywhere else y changes sign,
                and a number that has changed sign cannot still be on the same side of zero.{" "}
                <b>Not one region survives.</b></>
            : <>The trap this slide exists for. The roots really are identical: they are where{" "}
                <b>y = 0</b>, and a minus sign does nothing to zero. But everywhere else y
                changes sign, so <b>every single region swaps</b>. Flip the switch and watch.</>}
        </motion.div>
      )}

      {bet !== null && (<>
      {/* what the flip holds fixed, and the one thing it moves */}
      <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(240px,1fr))',
        gap:'0.6rem',marginBottom:'1rem'}}>
        {[{m:'=',lab:'unchanged',txt:'the roots, −1 and 2, and the brackets they come from',col:pal.ink2},
          {m:'≠',lab:'the one change',txt:'the sign of a, the number out in front',col:pal.sandT}].map(d=>(
          <div key={d.lab} style={{borderRadius:13,padding:'0.75rem 0.9rem',
            border:`2px solid ${d.col}`,background: dark?'rgba(255,255,255,0.03)':'rgba(255,255,255,0.55)'}}>
            <div style={{display:'flex',alignItems:'center',gap:'0.45rem',marginBottom:'0.28rem'}}>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:'1.15rem',fontWeight:800,color:d.col}}>{d.m}</span>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:'0.76rem',fontWeight:800,
                letterSpacing:'0.1em',textTransform:'uppercase',color:d.col}}>{d.lab}</span>
            </div>
            <div style={{fontSize:'1.12rem',color:pal.ink,lineHeight:1.55}}>{d.txt}</div>
          </div>
        ))}
      </div>

      <div style={{background:pal.card, border:`1px solid ${pal.bdr}`, borderRadius:22,
                   padding:'1.7rem 1.5rem 1.2rem', marginBottom:'1.3rem',
                   boxShadow: dark ? '0 6px 30px rgba(0,0,0,0.35)' : '0 6px 30px rgba(0,0,0,0.08)'}}>
        <svg viewBox="0 0 640 300" width="100%" style={{display:'block', maxWidth:640, margin:'0 auto'}}>
          <motion.rect initial={{fill:opensUp ? pal.sage : pal.warm}} x={L} y={20} width={rL-L} height={260} animate={{fill: opensUp ? pal.sage : pal.warm}} opacity={dark?0.16:0.12}/>
          <motion.rect initial={{fill:opensUp ? pal.warm : pal.sage}} x={rL} y={20} width={rR-rL} height={260} animate={{fill: opensUp ? pal.warm : pal.sage}} opacity={dark?0.16:0.12}/>
          <motion.rect initial={{fill:opensUp ? pal.sage : pal.warm}} x={rR} y={20} width={R-rR} height={260} animate={{fill: opensUp ? pal.sage : pal.warm}} opacity={dark?0.16:0.12}/>
          <line x1={L} y1={axisY} x2={R} y2={axisY} stroke={pal.bdr} strokeWidth="2"/>
          <motion.path initial={{d: curveD}} animate={{d: curveD}} transition={{type:'spring', stiffness:110, damping:16}}
            fill="none" stroke={accent} strokeWidth="8" strokeLinecap="round"/>
          <circle cx={rL} cy={axisY} r="8" fill={pal.ink} stroke={pal.card} strokeWidth="3"/>
          <circle cx={rR} cy={axisY} r="8" fill={pal.ink} stroke={pal.card} strokeWidth="3"/>
          <rect x={rL-24} y={axisY+40} width="48" height="28" rx="14" fill={pal.bg2} stroke={pal.bdr}/>
          <text x={rL} y={axisY+59} textAnchor="middle" fontSize="16" fontWeight="800" fontFamily="'DM Mono',monospace" fill={pal.ink}>−1</text>
          <rect x={rR-24} y={axisY+40} width="48" height="28" rx="14" fill={pal.bg2} stroke={pal.bdr}/>
          <text x={rR} y={axisY+59} textAnchor="middle" fontSize="16" fontWeight="800" fontFamily="'DM Mono',monospace" fill={pal.ink}>2</text>
        </svg>

        <div style={{display:'flex', borderRadius:12, overflow:'hidden', border:`1px solid ${pal.bdr}`, marginTop:10}}>
          {[0,1,2].map(i => {
            const positive = i === 1 ? !opensUp : opensUp
            const col = positive ? pal.sage : pal.warm
            return (
              <motion.div key={i} animate={{background: col+'22', color: col}}
                style={{flex:1, textAlign:'center', padding:'10px 4px', fontWeight:800,
                        fontFamily:"'DM Mono',monospace", fontSize:'0.98rem',
                        borderRight: i<2 ? `1px solid ${pal.bdr}` : 'none'}}>
                {positive ? '+ positive' : '− negative'}
              </motion.div>
            )
          })}
        </div>
      </div>

      <div style={{display:'flex', flexDirection:'column', alignItems:'center', gap:10, marginBottom:22}}>
        <div onClick={() => choose(!opensUp)}
          style={{width:300, height:58, borderRadius:29, background:pal.bg2, border:`2px solid ${pal.bdr}`,
                  position:'relative', cursor:'pointer', display:'flex', padding:4, userSelect:'none'}}>
          <motion.div animate={{x: opensUp ? 0 : 148}} transition={{type:'spring', stiffness:280, damping:24}}
            style={{position:'absolute', top:4, left:4, width:148, height:50, borderRadius:25,
                    background:accent, boxShadow:`0 4px 14px ${accent}55`}}/>
          <div onClick={(e) => {e.stopPropagation(); choose(true)}}
            style={{flex:1, zIndex:1, display:'flex', alignItems:'center', justifyContent:'center',
                    fontWeight:800, fontFamily:"'Fraunces',serif", fontSize:'1.05rem',
                    color: opensUp ? '#fff' : pal.ink2}}>
            a &gt; 0
          </div>
          <div onClick={(e) => {e.stopPropagation(); choose(false)}}
            style={{flex:1, zIndex:1, display:'flex', alignItems:'center', justifyContent:'center',
                    fontWeight:800, fontFamily:"'Fraunces',serif", fontSize:'1.05rem',
                    color: !opensUp ? '#fff' : pal.ink2}}>
            a &lt; 0
          </div>
        </div>
        {/* The live equation is what the switch is actually editing, so it
            reads at hero size and pops on every flip. */}
        <motion.div key={opensUp ? 'up' : 'down'} initial={{scale:1.15,opacity:0.6}} animate={{scale:1,opacity:1}}
          transition={{type:'spring', stiffness:400, damping:20}}
          style={{fontFamily:"'Fraunces',serif", fontSize:'2.2rem', fontWeight:700,
                  letterSpacing:'-0.02em', color:accent, lineHeight:1.25}}>
          y = {opensUp ? '(x + 1)(x − 2)' : '−(x + 1)(x − 2)'}
        </motion.div>
        {!bothSeen && (
          <div style={{display:"inline-flex",alignItems:"center",gap:"0.5rem",
            fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:800,
            letterSpacing:"0.08em",textTransform:"uppercase",color:pal.warmT,
            background:dark?`${pal.warm}22`:`${pal.warm}12`,border:`1.5px solid ${pal.warm}`,
            borderRadius:20,padding:"0.42rem 1rem"}}>
            <motion.span animate={{x:[0,6,0]}} transition={{duration:1.5,repeat:Infinity,ease:"easeInOut"}}
              style={{display:"inline-block"}}>↔</motion.span>
            Flip the switch
          </div>
        )}
      </div>
      </>)}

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
            <ConceptCard title="The Shortcut" dark={dark}>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:700,
                color:pal.ink,lineHeight:1.45,marginBottom:"0.9rem"}}>
                Compare the sign of <span style={{color:pal.sandT}}>a</span> with the way the
                inequality points.
              </div>
              <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(230px,1fr))",gap:"0.7rem"}}>
                <div style={{borderRadius:14,padding:"0.95rem 1.1rem",
                  border:`2px solid ${pal.sage}`,background:dark?`${pal.sage}16`:`${pal.sage}0b`}}>
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:800,
                    letterSpacing:"0.08em",textTransform:"uppercase",color:pal.sageT,marginBottom:"0.35rem"}}>
                    They agree
                  </div>
                  <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.65rem",fontWeight:800,
                    color:pal.sageT,lineHeight:1.25,marginBottom:"0.35rem"}}>
                    outside the roots
                  </div>
                  <div style={{fontSize:"1.15rem",color:pal.ink,lineHeight:1.6}}>
                    a &gt; 0 with &gt; 0, or a &lt; 0 with &lt; 0.
                  </div>
                </div>
                <div style={{borderRadius:14,padding:"0.95rem 1.1rem",
                  border:`2px solid ${pal.warm}`,background:dark?`${pal.warm}16`:`${pal.warm}0b`}}>
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:800,
                    letterSpacing:"0.08em",textTransform:"uppercase",color:pal.warmT,marginBottom:"0.35rem"}}>
                    They disagree
                  </div>
                  <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.65rem",fontWeight:800,
                    color:pal.warmT,lineHeight:1.25,marginBottom:"0.35rem"}}>
                    between the roots
                  </div>
                  <div style={{fontSize:"1.15rem",color:pal.ink,lineHeight:1.6}}>
                    a &gt; 0 with &lt; 0, or a &lt; 0 with &gt; 0.
                  </div>
                </div>
              </div>

              <div style={{marginTop:"0.9rem",display:"grid",
                gridTemplateColumns:"repeat(auto-fit,minmax(150px,1fr))",gap:"0.5rem"}}>
                {[
                  { e:"a > 0,  f(x) > 0", out:true },
                  { e:"a > 0,  f(x) < 0", out:false },
                  { e:"a < 0,  f(x) < 0", out:true },
                  { e:"a < 0,  f(x) > 0", out:false },
                ].map(({e,out},i)=>(
                  <div key={i} style={{borderRadius:10,padding:"0.55rem 0.7rem",textAlign:"center",
                    border:`1.5px solid ${out?pal.sage:pal.warm}55`,
                    background:dark?`${out?pal.sage:pal.warm}0e`:`${out?pal.sage:pal.warm}08`}}>
                    <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.05rem",
                      color:pal.ink,fontWeight:700}}>{e}</div>
                    <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.98rem",fontWeight:800,
                      color:out?pal.sageT:pal.warmT,marginTop:"0.2rem"}}>{out?"outside":"between"}</div>
                  </div>
                ))}
              </div>

              <div style={{marginTop:"0.9rem",fontSize:"1.18rem",color:pal.ink,lineHeight:1.7}}>
                There is no trick here to memorise. <b style={{color:pal.sandT}}>a</b> decides which way
                the curve opens, and a curve that opens upward can only be below the axis in the dip
                between its two crossings. All four rows are that one picture, read four ways.
              </div>
              <div style={{marginTop:"0.7rem",fontSize:"1.18rem",color:pal.ink2,lineHeight:1.7}}>
                So with the roots and the sign of a in hand, you answer without testing a single point.
              </div>
            </ConceptCard>

            <div style={{marginTop: 20}}>
              {/* A flat run-on prompt makes the expression, the roots, the
                  sign of a and the actual question all look identical, so the
                  expression is the hero of its own prompt, the two givens sit
                  apart as chips, and the asked-for thing is the last,
                  emphasised line. */}
              {/* The two coach lines each keep their own job. A bridge that
                  spells out the two-sign comparison hands over the method the
                  hint below already gives, so the reader meets it twice
                  before reaching the options, and a tip that narrows the
                  field is a step of the work done for them. The bridge says
                  where the question comes from, the tip names the trap.
                  (Comment lives here, not between the props: a JSX comment
                  inside an attribute list does not parse.) */}
              <MCQ
                topic="Agree or disagree"
                flavour="prove"
                bridge="The card above has four rows in it, and this question is one of them."
                accent={pal.warm}
                coachTip="At a root the expression is exactly zero, which is neither negative nor positive, and one of the options is built entirely out of forgetting that."
                q={<>
                  <div style={{fontFamily:"'Fraunces',serif",fontSize:"2rem",fontWeight:800,
                    color:pal.warmT,lineHeight:1.2,marginBottom:"0.5rem"}}>x² − 9 &lt; 0</div>
                  <div style={{display:"flex",flexWrap:"wrap",gap:"0.5rem",marginBottom:"0.6rem"}}>
                    {["roots x = −3 and x = 3","a = 1, so it opens up"].map(t=>(
                      <span key={t} style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",
                        fontWeight:700,color:pal.ink2,padding:"0.3rem 0.75rem",borderRadius:999,
                        border:`1.5px solid ${pal.bdr}`,background:dark?"#1a1714":"#fff"}}>{t}</span>
                    ))}
                  </div>
                  <div style={{fontSize:"1.3rem",fontWeight:700,color:pal.ink,lineHeight:1.5}}>
                    Where is the expression <b style={{color:pal.warmT}}>negative</b>?
                  </div>
                </>}
                options={[
                  "−3 < x < 3",
                  "x < −3 or x > 3",
                  "x = −3 and x = 3 only",
                ]}
                correct={0}
                explanation={<>
                  <ExSteps dark={dark} accent={pal.warm} steps={[
                    <>a = <strong>1</strong>, positive. The inequality asks for the <strong>negative</strong> side. Those two <b style={{color:pal.warmT}}>disagree</b>.</>,
                    <>A disagreement puts the answer in the dip, between the roots, so the solution is <strong>−3 &lt; x &lt; 3</strong>.</>,
                  ]}/>
                  <ExNote dark={dark} accent={pal.sage} label="Notice what you did not do">
                    No test point, no sketch, no sign chart. Two signs and the pair of roots were the entire calculation.
                  </ExNote>
                </>}
                takeaway={<>With the roots and the sign of a in hand, every quadratic inequality is one comparison, not a sign chart.</>}
                hint="Read only two things off the chips: the sign of a, and the side of zero the symbol is pointing at. Then ask whether those two agree or disagree, and let that decide where you look."
                dark={dark}
                onAnswer={(right) => { if (right) setMcqDone(true) }}
              />
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {!(bothSeen && mcqDone) && bothSeen && (
        <p style={{color: pal.ink2, fontSize:"1.15rem", fontStyle:"italic", margin:"0.8rem 0 0"}}>
          Next opens the moment that check goes in.
        </p>
      )}
      <SlideVerdict dark={dark}/>
      {bothSeen && mcqDone && <Next dark={dark} onClick={next}/>}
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
  const [active, setActive] = useState(0)
  const [answered, setAnswered] = useState([false, false, false])
  const caseTopRef = useRef(null)

  // Moving to a case has to put that case's graph at the top of the screen.
  // The button that advances sits below a question and an explanation, so
  // without this the next case opens somewhere above the fold and the reader
  // meets it mid-card.
  function goToCase(i) {
    setActive(i)
    playSound("tick")
    setTimeout(() => {
      if (caseTopRef.current) caseTopRef.current.scrollIntoView({ behavior: "smooth", block: "start" })
    }, 60)
  }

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
    const d = `M${L},${outerY} C${midL},${outerY} ${midL},${vertexY} ${vx},${vertexY} C${midR},${vertexY} ${midR},${outerY} ${R},${outerY}`
    const shade = `${d} L${R},${axisY} L${L},${axisY} Z`
    return { axisY, vertexY, outerY, yAxisX, d, shade }
  }

  const CASES = [
    {
      chip: 'Δ < 0, a > 0', accent: pal.sage, title: 'Always positive', pos: 'bottom',
      formula: 'y = x² + 1',
      blurb: 'No real roots, so it never touches the axis at all. a > 0 opens it upward, which leaves it nowhere to be except above: every single point of it.',
      // The school-book reading is "Δ < 0 so no roots, and a > 0 so it is
      // above". The reframing that makes it obvious rather than remembered is
      // that the expression is already a sum of a square and a positive
      // number, so no argument about graphs is needed at all.
      deeper: { lead: 'You can see it without the graph', body: 'x² is never negative, so x² + 1 never drops below 1. That is what "positive definite" means, and it is how a proof actually shows an expression can never be zero. No picture involved.' },
      mcq: {
        topic: 'No roots, opens up',
        coachTip: 'This is the first question in the chapter with no roots to split the line with. Notice what that removes from your usual method.',
        q: 'No real roots, opens upward (a > 0). Say what x² + 1 does at every single real x, with no exceptions allowed.',
        options: ['x² + 1 > 0, always', 'x² + 1 = 0 for two values of x', 'x² + 1 < 0 for some x'],
        correct: 0,
        hint: 'Take the options one at a time and ask what each one would force the curve to do. Then check that demand against what Δ < 0 actually permits.',
        explanation: (
          <ExSteps dark={dark} accent={pal.sage} steps={[
            <>Both rejected options need the curve to reach the axis: one wants it <strong>= 0</strong> twice, the other wants it to dip <strong>&lt; 0</strong>.</>,
            <>Δ &lt; 0 forbids reaching the axis at all, and a &gt; 0 fixes the surviving side as the upper one. So <strong>x² + 1 &gt; 0</strong> for every real x.</>,
          ]}/>
        ),
        takeaway: 'Δ < 0 with a > 0 means the expression is positive for every x, so "> 0" has every real number as its answer and "< 0" has none.'
      }
    },
    {
      chip: 'Δ < 0, a < 0', accent: pal.warm, title: 'Always negative', pos: 'top',
      formula: 'y = −x² − 1',
      // What makes a case a case is the ONE thing it changes from the one
      // before it. Stated side by side, the three cases stop being three
      // things to learn and become one thing varied twice.
      diff: {
        held: { label:'unchanged', text:'Δ < 0, still no real roots, so the curve still never reaches the axis' },
        moved:{ label:'the one change', text:'a flips from positive to negative' },
        so:   <>The parabola opens <b>downward</b> instead of upward, so the side it can never leave is the one <b>below</b> the axis. Identical argument, opposite answer.</>,
      },
      blurb: 'The same story in a mirror. No real roots again, but a < 0 this time, so it opens downward and every point of it sits below the axis.',
      deeper: { lead: 'It is the first case wearing a minus sign', body: 'Multiply x² + 1 by −1 and every value flips side. That is why the two Δ < 0 cases are never two facts to remember: the sign of a alone picks which one you are looking at.' },
      mcq: {
        topic: 'No roots, opens down',
        coachTip: 'Nothing on this card is new except one sign, and that is exactly what makes it dangerous. A question you have just answered in its mirror image is the easiest kind to answer on autopilot.',
        q: 'Same again, upside down. −x² − 1 has no real roots and opens downward (a < 0), so what holds at every real x?',
        options: ['−x² − 1 < 0, always', '−x² − 1 > 0 for some x', '−x² − 1 = 0 for two values of x'],
        correct: 0,
        hint: 'Ask how large −x² is ever allowed to get, then what subtracting 1 does to that ceiling. The answer is a bound, not a region.',
        explanation: (
          // The hint points at the ceiling, so the caption has to finish
          // with the bound and not fall back on the graph. The bound is the
          // whole argument.
          <ExFormula dark={dark} accent={pal.warm} formula="−x² − 1 ≤ −1 < 0"
            caption={<>−x² is never allowed above 0, so subtracting 1 caps the whole expression at −1. Negative at every real x, and no graph was consulted.</>}/>
        ),
        takeaway: 'When Δ < 0 the sign of a alone fixes the sign of the whole expression, on the entire line, with no test point needed.'
      }
    },
    {
      chip: 'Δ = 0', accent: pal.sand, title: 'Touches zero once', pos: 'mid',
      formula: 'y = (x − 3)²',
      diff: {
        held: { label:'unchanged', text:'a > 0, the curve opens upward again, as in the first case' },
        moved:{ label:'the one change', text:'Δ stops being negative and lands exactly on zero' },
        so:   <>The curve finally <b>does</b> reach the axis, but at a single point rather than across an interval. Everywhere else the sign is what it always was, so <b>&gt; 0</b> loses one value instead of a whole region.</>,
      },
      blurb: 'The two roots collapse into one repeated root. The curve just kisses the axis at x = 3 and stays on the same side everywhere else.',
      deeper: { lead: 'This is the repeated root from the sign chart', body: 'Crossing x = 3 flips both brackets of (x − 3)(x − 3) at once, so the sign comes straight back. That is exactly why a Δ = 0 root is the one place the sign chart does not alternate.' },
      mcq: {
        topic: 'A repeated root',
        coachTip: 'A square is never negative, so the only real question about this curve is what happens at the one x where the square collapses to nothing. Everywhere else was settled before you got here.',
        q: '(x − 3)² has a repeated root at x = 3. One of these is true and two are wishful thinking.',
        options: [
          '(x − 3)² ≥ 0 for every real x, equal to 0 only at x = 3',
          '(x − 3)² < 0 for some real x',
          '(x − 3)² = 0 for two different values of x'
        ],
        correct: 0,
        hint: 'Check the claim in two places only: at some x that is not 3, and then at x = 3 itself. Between those two checks every option on the list is settled.',
        explanation: (
          <ExFacts dark={dark} accent={pal.sand} items={[
            { term:'x ≠ 3', does:'Strictly positive', note:'a non-zero number squared always lands above zero' },
            { term:'x = 3', does:'Exactly zero', note:'the single point where the square collapses', color:pal.sageT },
          ]}/>
        ),
        takeaway: 'At a repeated root the sign does not flip, so "(x − 3)² > 0" excludes exactly one point and "(x − 3)² < 0" has no answer at all.'
      }
    }
  ]

  const cur = CASES[active]
  const g = geom(cur.pos)
  const allAnswered = answered.every(Boolean)

  return (
    <>
      <SlideIntro dark={dark} beats={[
        { mood:"idle", eyebrow:"Coach Pi",
          text:"No roots doesn't mean no answer: the whole line agrees instead." },
      ]}/>
      <SectionTitle dark={dark} eyebrow="No crossing" accent={pal.warm}>When There's No "Between the Roots"</SectionTitle>

      {/* The lead is not one flat mid-grey sentence: the setup is demoted to
          quiet supporting text and the question the slide answers is a hero
          line in the slide's accent colour.

          Every case chip below is labelled with Δ, and a question may not
          require something the module has not taught on screen, so the
          definition of Δ leads the slide, at hero size, with the one line
          that says what it buys. */}
      <div style={{margin:'4px 0 16px'}}>
        <div style={{color: pal.ink2, fontSize: '1.2rem', lineHeight: 1.6}}>
          Two roots split the line into three regions. You have leaned on that all chapter.
        </div>
        <div style={{fontFamily:"'Fraunces',serif", fontSize:'1.75rem', fontWeight:800,
          color: pal.ink, lineHeight:1.35, letterSpacing:'-0.015em', marginTop:'0.4rem'}}>
          So what happens when the roots <span style={{color:pal.sandT}}>merge</span>, or{" "}
          <span style={{color:pal.warmT}}>vanish</span>?
        </div>
      </div>

      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.1}}
        style={{borderRadius:18, padding:'1.3rem 1.4rem', marginBottom:'1.3rem',
          border:`2.5px solid ${pal.sand}`, background: dark?`${pal.sand}16`:`${pal.sand}0b`,
          boxShadow: dark?`0 6px 26px rgba(0,0,0,0.3)`:`0 6px 26px ${pal.sand}22`}}>
        <div style={{fontFamily:"'DM Mono',monospace", fontSize:'0.95rem', fontWeight:800,
          letterSpacing:'0.14em', textTransform:'uppercase', color:pal.sandT,
          textAlign:'center', marginBottom:'0.55rem'}}>
          The number that decides
        </div>
        <div style={{fontFamily:"'Fraunces',serif", fontSize:'clamp(2rem, 8vw, 2.5rem)',
          fontWeight:800, letterSpacing:'-0.02em', color:pal.ink,
          textAlign:'center', lineHeight:1.2, marginBottom:'0.9rem'}}>
          Δ = b² − 4ac
        </div>
        <div style={{display:'grid', gridTemplateColumns:'repeat(auto-fit,minmax(150px,1fr))', gap:'0.55rem'}}>
          {[
            { sym:'Δ > 0', col:pal.sage, what:'two roots, three regions' },
            { sym:'Δ = 0', col:pal.sand, what:'one repeated root, no middle' },
            { sym:'Δ < 0', col:pal.warm, what:'no roots, one single region' },
          ].map(({sym,col,what},i)=>(
            <motion.div key={sym} initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}
              transition={{delay:0.25+i*0.1}}
              style={{borderRadius:13, padding:'0.7rem 0.6rem', textAlign:'center',
                border:`2px solid ${col}`, background: dark?`${col}14`:`${col}0a`}}>
              <div style={{fontFamily:"'DM Mono',monospace", fontSize:'1.35rem', fontWeight:800, color:col}}>{sym}</div>
              <div style={{fontSize:'1.1rem', color:pal.ink, lineHeight:1.4, marginTop:'0.2rem'}}>{what}</div>
            </motion.div>
          ))}
        </div>
        {/* One paragraph, because there is one thing to say. Δ is the bit
            under the square root, so its sign is just whether that root is
            takeable, and anything more is elaboration on that sentence. */}
        <div style={{marginTop:'0.9rem', fontSize:'1.2rem', color:pal.ink, lineHeight:1.7}}>
          Δ is what sits under the square root in the quadratic formula, so its sign is simply{" "}
          <b style={{color:pal.sandT}}>whether that root can be taken</b>, which is how one number
          settles the number of crossings before you draw anything.
        </div>
      </motion.div>

      {/* The cases are a sequence, each unlocked by answering the one
          before, not three tabs open from the first second. Open tabs invite
          a jump to case three before case one has taught what case three
          varies, and every case after the first opens with what it holds
          fixed and the single thing it changes, a contrast that is the
          lesson and is unreadable out of order. */}
      {/* A path is also the right drawing for them: numbered, joined by a
          rail that fills in as each is cleared, and carrying their own state
          (done / here / locked), instead of three equal tabs plus a separate
          counter line at the bottom of the slide saying it again. */}
      {/* The scroll anchor sits ABOVE the stepper. Below it, advancing a
          case scrolls the three little curves off the top and the comparison
          arrives with nothing to compare against. Above it, the landing
          shows the path, which case just unlocked and what the other two
          look like, with the comparison card right underneath. */}
      <div ref={caseTopRef} style={{scrollMarginTop: 14}}/>
      {/* Small type that says twice what one mark says once, a padlock AND
          the word "locked", a tick AND the word "cleared", a heading AND a
          sentence restating it, is left out. The marks carry it instead, and
          the three little curves, the only thing on this row actually worth
          looking at, are the largest element in it. */}
      <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",
        flexWrap:"wrap",gap:"0.7rem",marginBottom:"0.9rem"}}>
        <div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.5rem, 5.5vw, 1.82rem)",
            fontWeight:800,color:pal.ink,lineHeight:1.25}}>
            Three cases, in order.
          </div>
          <div style={{fontSize:"1.16rem",color:pal.ink2,lineHeight:1.55,marginTop:"0.2rem"}}>
            Each one changes exactly one thing about the one before it.
          </div>
        </div>
        <div style={{display:"flex",alignItems:"center",gap:"0.4rem",flexShrink:0}}>
          {CASES.map((c,i)=>(
            <motion.span key={`p${i}`} animate={{width: answered[i] ? 34 : 14}}
              style={{height:14, borderRadius:7,
                background: answered[i] ? c.accent : (active===i ? `${c.accent}70` : pal.bdr)}}/>
          ))}
        </div>
      </div>

      <div style={{position:"relative",display:"grid",
        gridTemplateColumns:"repeat(auto-fit, minmax(186px, 1fr))", gap:12, marginBottom:18}}>
        {CASES.map((c, i) => {
          const cg = geom(c.pos)
          const isActive = active === i
          const unlocked = i === 0 || answered[i - 1]
          const done = answered[i]
          const badgeBg = done ? c.accent : isActive ? c.accent : "transparent"
          const badgeInk = (done || isActive) ? "#fff" : pal.ink2
          return (
            <motion.button key={i} disabled={!unlocked}
              onClick={() => { if (unlocked && i !== active) goToCase(i) }}
              whileHover={unlocked && !isActive ? {y: -3} : {}} whileTap={unlocked ? {scale: 0.97} : {}}
              animate={isActive ? {scale:1} : {scale:0.985}}
              style={{position:"relative", textAlign:'left', cursor: unlocked ? 'pointer' : 'not-allowed',
                      borderRadius: 16, overflow:"hidden",
                      border: `2.5px ${unlocked ? 'solid' : 'dashed'} ${isActive ? c.accent : (done ? `${c.accent}80` : pal.bdr)}`,
                      background: isActive ? (dark ? `${c.accent}20` : `${c.accent}12`) : pal.card,
                      opacity: unlocked ? 1 : 0.4,
                      boxShadow: isActive ? `0 8px 24px ${c.accent}33` : "none",
                      padding: '0.8rem 0.9rem 0.85rem', display:'flex', flexDirection:'column', gap:7}}>
              {/* the rail: filled on a cleared case, hollow otherwise */}
              <div style={{position:"absolute",top:0,left:0,right:0,height:4,
                background: done ? c.accent : isActive ? `${c.accent}66` : pal.bdr}}/>
              <div style={{display:'flex', alignItems:'center', gap:'0.55rem'}}>
                <span style={{width:32,height:32,borderRadius:999,flexShrink:0,
                  display:"flex",alignItems:"center",justifyContent:"center",
                  fontFamily:"'DM Mono',monospace",fontSize:"1.08rem",fontWeight:900,
                  border:`2.5px solid ${unlocked ? c.accent : pal.bdr}`,
                  background:badgeBg, color:badgeInk}}>
                  {done ? "✓" : unlocked ? i + 1 : "🔒"}
                </span>
                <span style={{fontFamily:"'DM Mono',monospace", fontSize:'1.02rem', fontWeight:800,
                  letterSpacing:'0.05em', color: unlocked ? c.accent : pal.ink2,
                  textTransform:'uppercase'}}>{c.chip}</span>
              </div>
              {/* the curve at a size worth looking at, with its axis drawn in:
                  these three shapes ARE the three cases */}
              <svg width="100%" height="52" viewBox="0 0 640 300" preserveAspectRatio="none">
                <line x1={0} y1={cg.axisY} x2={640} y2={cg.axisY}
                  stroke={unlocked ? pal.ink : pal.bdr} strokeWidth="8" opacity={unlocked ? 0.55 : 0.4}/>
                <path d={cg.d} fill="none" stroke={unlocked ? c.accent : pal.bdr} strokeWidth="20"
                  opacity={unlocked ? 1 : 0.7}/>
              </svg>
              <div style={{display:"flex",alignItems:"center",gap:"0.5rem",flexWrap:"wrap"}}>
                <span style={{fontFamily:"'Fraunces',serif", fontSize:'1.2rem', fontWeight:800,
                  lineHeight:1.25, color: unlocked ? pal.ink : pal.ink2}}>
                  {unlocked ? c.title : 'Locked'}
                </span>
                {isActive && (
                  <motion.span animate={{opacity:[0.65,1,0.65]}} transition={{duration:1.9,repeat:Infinity}}
                    style={{fontFamily:"'DM Mono',monospace",fontSize:"0.72rem",fontWeight:800,
                      letterSpacing:"0.1em",textTransform:"uppercase",color:"#fff",
                      background:c.accent,borderRadius:999,padding:"0.16rem 0.6rem"}}>
                    you are here
                  </motion.span>
                )}
              </div>
            </motion.button>
          )
        })}
      </div>

      <AnimatePresence mode="wait">
        <motion.div key={active} initial={{opacity: 0, y: 10}} animate={{opacity: 1, y: 0}} exit={{opacity: 0, y: -10}} transition={{duration: 0.22}}>
          {cur.diff && (
            <motion.div initial={{opacity:0, y:-6}} animate={{opacity:1, y:0}} transition={{delay:0.1}}
              style={{borderRadius:16, padding:'1rem 1.1rem 1.05rem', marginBottom:'0.9rem',
                border:`2.5px solid ${cur.accent}`, background: dark?`${cur.accent}14`:`${cur.accent}09`}}>
              {/* the move from one case to the next, as two pills and an arrow
                  rather than four sizes of mono text in a row */}
              <div style={{display:'flex',alignItems:'center',gap:'0.6rem',flexWrap:'wrap',marginBottom:'0.9rem'}}>
                <span style={{fontFamily:"'DM Mono',monospace",fontSize:'1.05rem',fontWeight:800,
                  color:pal.ink2,padding:'0.3rem 0.8rem',borderRadius:999,
                  border:`2px solid ${pal.bdr}`,whiteSpace:'nowrap'}}>{CASES[active-1].chip}</span>
                <motion.span animate={{x:[0,5,0]}} transition={{duration:1.6,repeat:Infinity}}
                  style={{color:cur.accent,fontSize:'1.6rem',fontWeight:900,lineHeight:1}}>→</motion.span>
                <span style={{fontFamily:"'DM Mono',monospace",fontSize:'1.05rem',fontWeight:800,
                  color:'#fff',background:cur.accent,padding:'0.3rem 0.8rem',borderRadius:999,
                  whiteSpace:'nowrap'}}>{cur.chip}</span>
              </div>
              <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(240px,1fr))',gap:'0.65rem'}}>
                {[{...cur.diff.held, col:pal.ink2, mark:'=', head:'stays put'},
                  {...cur.diff.moved, col:cur.accent, mark:'≠', head:'moves'}].map(d=>(
                  <div key={d.label} style={{borderRadius:14,padding:'0.9rem 1rem',
                    border:`2.5px solid ${d.col}`, background: dark?'rgba(255,255,255,0.04)':'rgba(255,255,255,0.62)'}}>
                    <div style={{display:'flex',alignItems:'center',gap:'0.55rem',marginBottom:'0.45rem'}}>
                      <span style={{width:34,height:34,borderRadius:999,flexShrink:0,
                        display:'flex',alignItems:'center',justifyContent:'center',
                        background:d.col,color:'#fff',
                        fontFamily:"'DM Mono',monospace",fontSize:'1.35rem',fontWeight:900,lineHeight:1}}>{d.mark}</span>
                      <span style={{fontFamily:"'Fraunces',serif",fontSize:'1.22rem',fontWeight:800,
                        color:d.col,lineHeight:1.2}}>{d.head}</span>
                    </div>
                    <div style={{fontSize:'1.16rem',color:pal.ink,lineHeight:1.6}}>{d.text}</div>
                  </div>
                ))}
              </div>
              <div style={{marginTop:'0.9rem',display:'flex',gap:'0.7rem',alignItems:'flex-start',
                padding:'0.85rem 1rem',borderRadius:13,
                background: dark?`${cur.accent}1e`:`${cur.accent}12`}}>
                <span style={{fontFamily:"'Fraunces',serif",fontSize:'1.3rem',fontWeight:900,
                  color:cur.accent,lineHeight:1.35,flexShrink:0}}>So</span>
                <span style={{fontSize:'1.22rem',color:pal.ink,lineHeight:1.7}}>{cur.diff.so}</span>
              </div>
            </motion.div>
          )}
          <ConceptCard accent={cur.accent} dark={dark}
            title={<span style={{display:'inline-flex',alignItems:'center',gap:'0.5rem'}}>
              <span style={{background:cur.accent,color:'#fff',borderRadius:999,
                padding:'0.18rem 0.7rem',fontSize:'0.92rem',letterSpacing:'0.08em'}}>Case {active + 1} of 3</span>
              <span style={{fontSize:'1.12rem',letterSpacing:'0.04em',color:cur.accent}}>{cur.chip}</span>
            </span>}>
            <div style={{display: 'flex', gap: 24, flexWrap: 'wrap', alignItems: 'center'}}>
              <svg width="460" height="230" viewBox="0 -14 640 320" style={{flexShrink: 0, maxWidth: '100%'}}>
                <path d={g.shade} fill={cur.accent} opacity={dark ? 0.24 : 0.16}/>

                {/* ── the axes, which are what this slide is actually about ── */}
                {/* y-axis */}
                <line x1={g.yAxisX} y1={-6} x2={g.yAxisX} y2={294}
                  stroke={pal.ink2} strokeWidth="2.5"/>
                <polygon points={`${g.yAxisX},-14 ${g.yAxisX-7},2 ${g.yAxisX+7},2`} fill={pal.ink2}/>
                <text x={g.yAxisX-14} y={10} textAnchor="end" fontSize="22" fontWeight="bold"
                  fontStyle="italic" fontFamily="'DM Mono',monospace" fill={pal.ink2}>y</text>
                {/* One unit is 86px, matching the gap between the axis and
                    the vertex, which is labelled "closest it ever gets: 1".
                    A smaller tick step makes anyone counting ticks read that
                    gap as roughly two units, contradicting the label on it.
                    At 86px the vertex of x² + 1 lands exactly on the first
                    tick above the axis, and the label is what the drawing
                    says. */}
                {[-3,-2,-1,1,2,3].map(k=>g.axisY + k*86).filter(y=>y>2&&y<288).map(y=>(
                  <line key={`yt${y}`} x1={g.yAxisX-7} y1={y} x2={g.yAxisX+7} y2={y}
                    stroke={pal.ink2} strokeWidth="2" opacity="0.7"/>
                ))}
                {/* x-axis: the line the whole case is measured against, so it
                    is the strongest mark here and it says its own name */}
                <line x1={L-34} y1={g.axisY} x2={R+30} y2={g.axisY}
                  stroke={pal.ink} strokeWidth="3.5"/>
                <polygon points={`${R+38},${g.axisY} ${R+22},${g.axisY-7} ${R+22},${g.axisY+7}`} fill={pal.ink}/>
                {[-5,-4,-3,-2,-1,1,2,3,4,5].map(k=>g.yAxisX + k*54).filter(x=>x>L-28&&x<R+22).map(x=>(
                  <line key={`xt${x}`} x1={x} y1={g.axisY-7} x2={x} y2={g.axisY+7}
                    stroke={pal.ink} strokeWidth="2" opacity="0.55"/>
                ))}
                <rect x={L-34} y={g.axisY - (cur.pos === 'top' ? 40 : -8)} width="96" height="32" rx="16"
                  fill={pal.bg2} stroke={pal.ink} strokeWidth="1.5"/>
                <text x={L+14} y={g.axisY - (cur.pos === 'top' ? 18 : -30)} textAnchor="middle"
                  fontSize="19" fontWeight="800" fontFamily="'DM Mono',monospace" fill={pal.ink}>y = 0</text>

                <path d={g.d} fill="none" stroke={cur.accent} strokeWidth="8" strokeLinecap="round"/>

                {cur.pos === 'mid' ? (
                  <>
                    <circle cx={vx} cy={g.axisY} r="10" fill={pal.ink} stroke={pal.card} strokeWidth="3"/>
                    <rect x={vx-58} y={g.axisY+40} width="116" height="34" rx="17" fill={pal.bg2} stroke={pal.bdr}/>
                    <text x={vx} y={g.axisY+63} textAnchor="middle" fontSize="19" fontWeight="800" fontFamily="'DM Mono',monospace" fill={pal.ink}>x = 3</text>
                  </>
                ) : (
                  <>
                    {/* the gap the curve never closes, drawn as a gap */}
                    <line x1={vx} y1={g.axisY} x2={vx} y2={g.vertexY}
                      stroke={cur.accent} strokeWidth="3" strokeDasharray="7,6"/>
                    <line x1={vx-13} y1={g.axisY} x2={vx+13} y2={g.axisY} stroke={cur.accent} strokeWidth="3"/>
                    <line x1={vx-13} y1={g.vertexY} x2={vx+13} y2={g.vertexY} stroke={cur.accent} strokeWidth="3"/>
                    <rect x={vx+20} y={(g.axisY+g.vertexY)/2 - 17} width="188" height="34" rx="17"
                      fill={pal.bg2} stroke={cur.accent} strokeWidth="1.5"/>
                    <text x={vx+114} y={(g.axisY+g.vertexY)/2 + 6} textAnchor="middle"
                      fontSize="17" fontWeight="800" fontFamily="'DM Mono',monospace" fill={pal.ink}>
                      closest it ever gets: 1
                    </text>
                  </>
                )}
              </svg>
              <div style={{flex: 1, minWidth: 220}}>
                {/* The case's own equation is the hero of this card. */}
                <div style={{fontFamily: "'Fraunces',serif", fontSize: '2.3rem', fontWeight: 700,
                  letterSpacing: '-0.02em', color: cur.accent, marginBottom: 10, lineHeight: 1.2}}>{cur.formula}</div>
                <div style={{fontSize: '1.2rem', color: pal.ink, lineHeight: 1.7}}>{cur.blurb}</div>
              </div>
            </div>

            {/* Each case carries the reading that makes it obvious instead
                of memorised, on its own bordered strip so it never dissolves
                into the blurb above it. */}
            {cur.deeper && (
              <div style={{marginTop:'1.1rem', padding:'1rem 1.15rem', borderRadius:14,
                borderLeft:`6px solid ${cur.accent}`,
                background: dark?`${cur.accent}14`:`${cur.accent}09`}}>
                {/* This lead carries the best idea on the card, so it is not
                    set smaller than the caption under a graph. */}
                <div style={{display:'flex',alignItems:'center',gap:'0.5rem',marginBottom:'0.4rem'}}>
                  <span style={{fontSize:'1.25rem',lineHeight:1.1}}>💡</span>
                  <span style={{fontFamily:"'Fraunces',serif", fontSize:'1.32rem', fontWeight:800,
                    color:cur.accent, lineHeight:1.3}}>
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
              key={active}
              topic={cur.mcq.topic}
              coachTip={cur.mcq.coachTip}
              flavour={cur.mcq.flavour}
              bridge={cur.mcq.bridge}
              accent={cur.accent}
              q={cur.mcq.q}
              options={cur.mcq.options}
              correct={cur.mcq.correct}
              hint={cur.mcq.hint}
              explanation={cur.mcq.explanation}
              takeaway={cur.mcq.takeaway}
              dark={dark}
              onAnswer={(right) => {
                // Only a correct answer closes a case. Firing on any answer
                // at all lets a wrong pick tick the case off and the slide
                // end with a case the learner actually got wrong.
                if (!right) return
                // There is no coachSay() to the overlay here. The answer
                // panel's Coach is already speaking the reaction, and a
                // second call a moment later cuts it off mid-sentence,
                // because there is one voice and two callers. Pi hands over
                // to the next case in writing instead, inside the unlock
                // card below, where nothing can talk over the reaction.
                setAnswered(a => { const c = a.slice(); c[active] = true; return c })
              }}
            />
          </div>
        </motion.div>
      </AnimatePresence>

      <AnimatePresence>
        {allAnswered && (
          <motion.div initial={{opacity: 0, y: 8}} animate={{opacity: 1, y: 0}} style={{marginTop: 18}}>
            {/* The three conclusions get a card each at reading size,
                colour matched to the case card that taught it, with the
                load-bearing phrase carrying the weight. Set as WorkedStep
                rows beside numbered bubbles they read as a step table, in
                type smaller than the body around them. */}
            <ConceptCard
              title="The pattern"
              accent={pal.sand}
              dark={dark}
            >
              <div style={{fontFamily:"'Fraunces',serif", fontSize:'1.45rem', fontWeight:700,
                color:pal.ink, lineHeight:1.45, marginBottom:'0.9rem'}}>
                Once <span style={{color:pal.sandT}}>Δ ≤ 0</span>, there is no "between the roots"
                left to argue about.
              </div>
              <div style={{display:'grid', gridTemplateColumns:'repeat(auto-fit,minmax(215px,1fr))', gap:'0.6rem'}}>
                {[
                  { chip:'Δ < 0,  a > 0', col:pal.sage, head:'always positive',
                    body:<>so <b style={{color:pal.sageT}}>&gt; 0</b> is every real number, and <b>&lt; 0</b> has no solution at all</> },
                  { chip:'Δ < 0,  a < 0', col:pal.warm, head:'always negative',
                    body:<>so <b style={{color:pal.warmT}}>&lt; 0</b> is every real number, and <b>&gt; 0</b> has no solution at all</> },
                  { chip:'Δ = 0', col:pal.sand, head:'one repeated root',
                    body:<>a perfect square, so <b style={{color:pal.sandT}}>≥ 0</b> everywhere and equal to 0 at that one point only</> },
                ].map(({chip,col,head,body})=>(
                  <div key={chip} style={{borderRadius:14, padding:'0.9rem 1rem',
                    border:`2px solid ${col}`, background: dark?`${col}14`:`${col}0a`}}>
                    <div style={{fontFamily:"'DM Mono',monospace", fontSize:'1.05rem', fontWeight:800,
                      letterSpacing:'0.05em', color:col, marginBottom:'0.3rem'}}>{chip}</div>
                    <div style={{fontFamily:"'Fraunces',serif", fontSize:'1.4rem', fontWeight:800,
                      color:pal.ink, lineHeight:1.25, marginBottom:'0.35rem'}}>{head}</div>
                    <div style={{fontSize:'1.15rem', color:pal.ink, lineHeight:1.6}}>{body}</div>
                  </div>
                ))}
              </div>
              <div style={{marginTop:'0.9rem', fontSize:'1.2rem', color:pal.ink, lineHeight:1.7}}>
                Which is why <b style={{color:pal.sandT}}>Δ is the first thing you compute</b>, not the
                last: an empty answer set and an "every real number" answer set both look like
                mistakes if you go hunting for regions that were never there.
              </div>
            </ConceptCard>
          </motion.div>
        )}
      </AnimatePresence>

      {/* A finished case hands over explicitly: the next one is named, the
          button switches to it, and the counter says how much is left.
          Without it the learner faces a finished card with no sign that two
          more are waiting behind two small tabs. */}
      {/* The hand-over is a card, not a coloured slab with an arrow jammed
          against the title and three lines of different sizes fighting for
          the same corner: Pi on the left saying what is happening, the case
          named at hero size, the one thing that changes underneath, and an
          actual pill button carrying the arrow. The whole card is the click
          target, so the button is a signpost rather than a small target to
          hunt for. */}
      {answered[active] && !allAnswered && active < 2 && (() => {
        const nx = active + 1
        const c = CASES[nx]
        const changes = nx === 1 ? "the sign of a" : "Δ"
        return (
          <motion.div initial={{opacity:0,y:10}} animate={{opacity:1,y:0}}
            transition={{delay:0.25,type:"spring",stiffness:240,damping:22}}
            whileHover={{y:-3}} whileTap={{scale:0.985}}
            onClick={()=>goToCase(nx)}
            role="button" tabIndex={0}
            onKeyDown={e=>{ if(e.key==="Enter"||e.key===" ") goToCase(nx) }}
            style={{marginTop:20,cursor:"pointer",borderRadius:18,overflow:"hidden",
              border:`2.5px solid ${c.accent}`, background: dark?`${c.accent}18`:`${c.accent}0c`,
              boxShadow:`0 10px 30px ${c.accent}33`}}>
            <div style={{height:5,background:c.accent}}/>
            <div style={{padding:"1.05rem 1.2rem 1.15rem",display:"flex",gap:"1rem",
              alignItems:"center",flexWrap:"wrap"}}>
              <div style={{flexShrink:0}}>
                {/* silent on purpose: the answer panel's Coach is still
                    speaking the reaction when this appears */}
                <Coach mood="celebrate" size={62} dark={dark} showBubble={false} autoSpeak={false}/>
              </div>
              <div style={{flex:"1 1 240px",minWidth:0}}>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.78rem",fontWeight:800,
                  letterSpacing:"0.14em",textTransform:"uppercase",color:c.accent,marginBottom:"0.3rem"}}>
                  Case {nx + 1} unlocked
                </div>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.38rem",fontWeight:800,
                  color:pal.ink,lineHeight:1.25,letterSpacing:"-0.01em"}}>
                  {c.title}
                </div>
                <div style={{fontSize:"1.12rem",color:pal.ink,lineHeight:1.6,marginTop:"0.3rem"}}>
                  I change <b style={{color:c.accent}}>{changes}</b> and nothing else. See what
                  survives it.
                </div>
              </div>
              <div style={{flexShrink:0,display:"flex",alignItems:"center",gap:"0.55rem",
                padding:"0.72rem 1.25rem",borderRadius:999,background:c.accent,color:"#fff",
                fontFamily:"'Fraunces',serif",fontSize:"1.08rem",fontWeight:800,
                boxShadow:`0 6px 18px ${c.accent}66`}}>
                <span>Open case {nx + 1}</span>
                <motion.span animate={{x:[0,5,0]}} transition={{duration:1.5,repeat:Infinity}}
                  style={{fontSize:"1.2rem",display:"inline-block"}}>→</motion.span>
              </div>
            </div>
          </motion.div>
        )
      })()}
      <SlideVerdict dark={dark}/>
      {allAnswered && <Next dark={dark} onClick={next}/>}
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
    {sym: '( )', desc: 'excluded: strict, < or >', accent: pal.warm},
    {sym: '[ ]', desc: 'included: non-strict, ≤ or ≥', accent: pal.sage},
    {sym: '∞', desc: 'always round, never "reached"', accent: pal.sand},
    {sym: '∪', desc: '"or": glues two pieces together', accent: pal.ink},
  ]

  return (
    <>
      <SectionTitle dark={dark}>Interval Notation</SectionTitle>

      {/* The translation this slide teaches is shown as the translation, at
          hero size, rather than described inside a sentence that also hands
          out an instruction. */}
      <div style={{display:'flex',alignItems:'center',justifyContent:'center',gap:'1rem',
        flexWrap:'wrap',margin:'6px 0 1rem'}}>
        <span style={{fontFamily:"'Fraunces',serif",fontSize:'2.2rem',fontWeight:700,
          letterSpacing:'-0.02em',color:pal.ink2,lineHeight:1.2}}>−2 &lt; x &lt; 3</span>
        <span style={{fontFamily:"'DM Mono',monospace",fontSize:'1.8rem',color:pal.warmT,fontWeight:800}}>→</span>
        <span style={{fontFamily:"'DM Mono',monospace",fontSize:'2.2rem',fontWeight:800,
          color:pal.warmT,lineHeight:1.2}}>(−2, 3)</span>
      </div>
      <p style={{color: pal.ink, fontFamily:"'Fraunces',serif", fontSize: "1.3rem",
        fontWeight: 600, lineHeight: 1.5, margin: '4px 0 14px', textAlign:'center'}}>
        Same statement, half the ink. Four symbols carry the whole notation.
      </p>

      {/* Each symbol gets its own accent-colored chip so the rules read as
          a palette rather than a wall of small gray text. */}
      <div style={{display: 'flex', flexWrap: 'wrap', gap: '0.7rem', marginBottom: '1.2rem'}}>
        {rules.map(r => (
          <div key={r.sym} style={{ display:'flex', alignItems:'center', gap:'0.6rem',
                background:dark?`${r.accent}14`:`${r.accent}0c`, border:`2px solid ${r.accent}`, borderRadius:11,
                padding:'0.55rem 0.95rem' }}>
            <span style={{fontFamily:'ui-monospace, monospace', fontSize:'1.3rem', fontWeight:800, color:r.accent}}>{r.sym}</span>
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
          A bracket answers one question:{" "}
          <span style={{color:pal.sageT}}>is the boundary itself in the set?</span>
        </div>
        <div style={{display:'grid', gridTemplateColumns:'repeat(auto-fit,minmax(230px,1fr))', gap:'0.65rem'}}>
          <div style={{borderRadius:13, padding:'0.85rem 1rem',
            border:`2px solid ${pal.warm}`, background: dark?`${pal.warm}16`:`${pal.warm}0b`}}>
            <div style={{fontFamily:"'DM Mono',monospace", fontSize:'1.6rem', fontWeight:800,
              color:pal.warmT, lineHeight:1.2, marginBottom:'0.25rem'}}>( )  says no</div>
            <div style={{fontSize:'1.15rem', color:pal.ink, lineHeight:1.6}}>
              The boundary is <b style={{color:pal.warmT}}>approached</b>, never reached. That is what a
              strict &lt; or &gt; means, and it is also the only honest thing to say about ∞, which is
              not a number and so can never be reached at all.
            </div>
          </div>
          <div style={{borderRadius:13, padding:'0.85rem 1rem',
            border:`2px solid ${pal.sage}`, background: dark?`${pal.sage}16`:`${pal.sage}0b`}}>
            <div style={{fontFamily:"'DM Mono',monospace", fontSize:'1.6rem', fontWeight:800,
              color:pal.sageT, lineHeight:1.2, marginBottom:'0.25rem'}}>[ ]  says yes</div>
            <div style={{fontSize:'1.15rem', color:pal.ink, lineHeight:1.6}}>
              The boundary <b style={{color:pal.sageT}}>belongs</b> to the set. ≤ and ≥ put it in, and
              so does any root where the expression genuinely equals zero.
            </div>
          </div>
        </div>
        <div style={{marginTop:'0.85rem', fontSize:'1.2rem', color:pal.ink, lineHeight:1.7}}>
          Each endpoint is decided <b style={{color:pal.sandT}}>on its own</b>, which is why
          [−2, 3) is perfectly normal rather than a typo. And it is why the answer to a rational
          inequality can include one endpoint while excluding the other, as you are about to see.
        </div>
      </div>

      <IntervalGame dark={dark} onFinalAnswer={() => setGameFinished(true)}/>

      {!gameFinished && (
        <p style={{color: pal.ink2, fontSize:"1.15rem", fontStyle:"italic", marginBottom:"0.6rem"}}>
          Build all four, get the last check right, and Next opens.
        </p>
      )}
      <SlideVerdict dark={dark}/>
      {gameFinished && <Next dark={dark} onClick={next}/>}
    </>
  )
}

// ── Helpers for IntervalGame ────────────────────────────────────────────────
// A numbered step head, so "1 · shape" in 0.95rem grey mono becomes something
// with a state: the badge ticks over when that step is settled.
function StepHead({ n, title, dark, accent, done }) {
  const pal = P(dark)
  return (
    <div style={{display:'flex',alignItems:'center',gap:'0.55rem',marginBottom:'0.65rem'}}>
      <span style={{width:29,height:29,borderRadius:999,flexShrink:0,display:'flex',
        alignItems:'center',justifyContent:'center',fontFamily:"'DM Mono',monospace",
        fontSize:'0.98rem',fontWeight:900,
        background: done ? accent : 'transparent', color: done ? '#fff' : accent,
        border:`2.5px solid ${accent}`, transition:'all 0.25s'}}>{done ? '✓' : n}</span>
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
function ShapeIcon({ kind, col, track, card, pts = [] }) {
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
      fontSize={16} fontWeight="bold" fill={col}>{t}</text>
  )
  const P = pts.map(v => fmtN(v))
  return (
    <svg width="100%" height={H} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid meet"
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
          fontSize={21} fontWeight="900" fill={col}>∪</text>,
        lbl(a, P[0], 'l1'), lbl(b, P[1], 'l2'),
      ]}
      {kind === 'left' && [
        band(L+2,solo,'bd'), bar(L+2,solo,'br'), arrowL(L+2,'ar'), dot(solo,'d1'),
        lbl(solo, P[0], 'l1'),
        <text key="inf" x={L+6} y={y-16} textAnchor="start" fontFamily="'DM Mono',monospace"
          fontSize={16} fontWeight="bold" fill={col}>−∞</text>,
      ]}
      {kind === 'right' && [
        band(solo,R-2,'bd'), bar(solo,R-2,'br'), arrowR(R-2,'ar'), dot(solo,'d1'),
        lbl(solo, P[0], 'l1'),
        <text key="inf" x={R-6} y={y-16} textAnchor="end" fontFamily="'DM Mono',monospace"
          fontSize={16} fontWeight="bold" fill={col}>+∞</text>,
      ]}
    </svg>
  )
}

function IntervalGame({ dark, onFinalAnswer }) {
  const pal = P(dark)
  // Decorative-only number line: a fixed illustration that reflects the
  // current picks, never a click target. No coordinate on it is ever tapped.
  const lineMin = -6, lineMax = 6
  const pct = x => ((x - lineMin) / (lineMax - lineMin)) * 100

  const ROUNDS = [
    { kind: 'two', shape: 'between', points: [{x:-2, bracket:'open'}, {x:3, bracket:'open'}],
      prompt: <>Build <b>−2 &lt; x &lt; 3</b>, both endpoints excluded.</>,
      explain: <>Round brackets on both sides of <strong>(−2, 3)</strong>: neither −2 nor 3 is actually reachable, only approached.</> },
    { kind: 'two', shape: 'between', points: [{x:-2, bracket:'closed'}, {x:3, bracket:'open'}],
      prompt: <>Build <b>−2 ≤ x &lt; 3</b>, left included, right excluded.</>,
      explain: <ExFacts dark={dark} accent={pal.sand} items={[
        { term:'−2', does:'Square bracket', note:'the ≤ lets the endpoint itself into the set' },
        { term:'3', does:'Round bracket', note:'the < keeps it out, approached but never reached' },
      ]}/> },
    { kind: 'one', shape: 'right', points: [{x:3, bracket:'open'}],
      prompt: <>Build <b>x &gt; 3</b>.</>,
      explain: <ExSteps dark={dark} accent={pal.warm} steps={[
        <>One endpoint, so one bracket, and <strong>3</strong> is approached rather than reached, which makes it open.</>,
        <>The other side never stops, and that is all the <strong>∞</strong> is saying: the line just keeps going.</>,
      ]}/> },
    { kind: 'two', shape: 'outside', points: [{x:-2, bracket:'open'}, {x:3, bracket:'open'}],
      prompt: <>Build <b>x &lt; −2 or x &gt; 3</b>.</>,
      explain: <ExFormula dark={dark} accent={pal.sage} formula="(−∞, −2) ∪ (3, ∞)"
        caption={<>Two separate rays, joined by ∪, the symbol that means “either piece counts”.</>}/> },
  ]

  const [roundIdx, setRoundIdx] = useState(0)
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
  }

  useEffect(() => {
    if (solved) return
    if (!fullyAnswered) return
    const structureOK = structureChoice === round.shape
    const bracketsOK = round.points.every(p => brackets[p.x] === p.bracket)
    if (structureOK && bracketsOK) {
      setSolved(true)
      setRoundReaction(pickVariant(MCQ_CORRECT_LINES, roundReactionRef))
      playSound('discover')
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [structureChoice, brackets, fullyAnswered])

  function nextRound() {
    if (roundIdx + 1 < ROUNDS.length) {
      setRoundIdx(i => i + 1)
      setStructureChoice(null); setBrackets({}); setSolved(false); setRoundReaction("")
    } else {
      setShowFinal(true)
    }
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
  const LW = 680, LH = 124, LM = 48, LY = 58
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
    <div style={{ background:pal.bg2, border:`2px solid ${pal.bdr}`, borderRadius:18,
                  padding:'1.7rem 1.7rem', marginBottom:'1.2rem',
                  boxShadow: dark?'0 3px 18px rgba(0,0,0,0.3)':'0 3px 18px rgba(0,0,0,0.07)' }}>
      <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center',
        flexWrap:'wrap', gap:'0.6rem', marginBottom:'1rem' }}>
        <div style={{ display:'flex', alignItems:'center', gap:'0.55rem' }}>
          <motion.span initial={{scale:0,rotate:-20}} animate={{scale:1,rotate:0}}
            transition={{type:'spring',stiffness:380,damping:16}}
            style={{fontSize:'1.4rem',display:'inline-block'}}>🧩</motion.span>
          <span style={{ fontFamily:"'Fraunces',serif", fontSize:'1.42rem', fontWeight:800,
            color:pal.ink, lineHeight:1.2 }}>Build it</span>
          <span style={{ fontFamily:"'DM Mono',monospace", fontSize:'0.9rem', fontWeight:800,
            letterSpacing:'0.08em', color:'#fff', background:pal.warm,
            borderRadius:999, padding:'0.18rem 0.7rem' }}>
            {roundIdx + 1} / {ROUNDS.length}
          </span>
        </div>
        <div style={{ display:'flex', gap:'0.4rem' }}>
          {ROUNDS.map((_, i) => {
            const cleared = i < roundIdx || (i === roundIdx && solved)
            return (
              <motion.span key={i} animate={{ width: cleared ? 30 : 14 }}
                style={{ height:14, borderRadius:7,
                  background: cleared ? pal.sage : i === roundIdx ? pal.warm : pal.bdr }}/>
            )
          })}
        </div>
      </div>

      {!showFinal ? (
        <>
          <div style={{ fontFamily:"'Fraunces',serif", fontSize:'clamp(1.3rem, 5vw, 1.58rem)',
            fontWeight:800, color:pal.ink, lineHeight:1.35, marginBottom:'1rem' }}>{round.prompt}</div>

          {/* A real number line, not a flat 9px bar with two tiny dots on
              it: axis, arrowheads, ticks, thick fill, and endpoints that LOOK
              open or closed. Each shape button carries a small drawing of the
              thing it builds instead of a row of characters that happen to
              resemble it. */}
          <svg viewBox={`0 0 ${LW} ${LH}`} style={{ width:'100%', height:'auto', display:'block',
            marginBottom:'1.25rem' }}>
            <line x1={LM-18} y1={LY} x2={LW-LM+18} y2={LY} stroke={pal.ink2} strokeWidth={3}/>
            <polygon points={`${LM-26},${LY} ${LM-10},${LY-7} ${LM-10},${LY+7}`} fill={pal.ink2}/>
            <polygon points={`${LW-LM+26},${LY} ${LW-LM+10},${LY-7} ${LW-LM+10},${LY+7}`} fill={pal.ink2}/>
            {[-5,-4,-3,-2,-1,0,1,2,3,4,5].map(v=>(
              <line key={`t${v}`} x1={lx(v)} y1={LY-8} x2={lx(v)} y2={LY+8}
                stroke={pal.ink2} strokeWidth={2} opacity={v===0?0.9:0.45}/>
            ))}
            <text x={lx(0)} y={LY+34} textAnchor="middle" fontFamily="'DM Mono',monospace"
              fontSize={17} fontWeight="bold" fill={pal.ink2} opacity={0.75}>0</text>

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
                  <text x={lx(p.x)} y={LY+40} textAnchor="middle" fontFamily="'DM Mono',monospace"
                    fontSize={24} fontWeight="bold" fill={b ? col : pal.ink}>{fmtN(p.x)}</text>
                  {b && (
                    <text x={lx(p.x)} y={LY-26} textAnchor="middle" fontFamily="'DM Mono',monospace"
                      fontSize={15} fontWeight="bold" letterSpacing="0.08em" fill={col}>
                      {closed ? 'INCLUDED' : 'EXCLUDED'}
                    </text>
                  )}
                </g>
              )
            })}
          </svg>

          <StepHead n={1} title="Pick the shape" dark={dark} accent={pal.warm} done={!!structureChoice}/>
          <div style={{ display:'flex', gap:'0.8rem', marginBottom:'1.3rem', flexWrap:'wrap' }}>
            {(round.kind === 'two'
              ? [['between','Between the two points'],['outside','Outside both, joined by ∪']]
              : [['left','Ray toward −∞'],['right','Ray toward +∞']]
            ).map(([key,label])=>{
              const on = structureChoice === key
              return (
                <motion.button key={key}
                  whileHover={!solved ? { scale:1.02, y:-3 } : {}} whileTap={!solved ? { scale:0.97 } : {}}
                  onClick={() => chooseStructure(key)} disabled={solved}
                  style={{ flex:'1 1 220px', padding:'0.9rem 1rem 1rem', borderRadius:15, textAlign:'left',
                    border:`2.5px solid ${on ? pal.warm : pal.bdr}`,
                    background: on ? (dark?`${pal.warm}24`:`${pal.warm}14`) : pal.card,
                    boxShadow: on ? `0 6px 20px ${pal.warm}33` : 'none',
                    cursor: solved?'default':'pointer' }}>
                  <ShapeIcon kind={key} col={on ? pal.warm : pal.ink2} track={pal.bdr}
                    card={pal.card} pts={sortedPoints.map(q => q.x)}/>
                  <div style={{ fontFamily:"'Fraunces',serif", fontSize:'1.16rem', fontWeight:800,
                    color: on ? pal.warmT : pal.ink, marginTop:6, lineHeight:1.3 }}>{label}</div>
                </motion.button>
              )
            })}
          </div>

          {structureChoice && (
            <>
              <StepHead n={2} title="Pick each bracket" dark={dark} accent={pal.warm} done={allBracketsSet}/>
              <div style={{ display:'flex', gap:'0.8rem', marginBottom:'1.3rem', flexWrap:'wrap' }}>
                {round.points.map(p => {
                  const pos = positionFor(p.x)
                  const chars = bracketChars(pos)
                  const chosen = brackets[p.x]
                  return (
                    <div key={p.x} style={{ flex:'1 1 230px', background:pal.card, border:`2px solid ${pal.bdr}`,
                                             borderRadius:15, padding:'0.9rem 1rem 1rem' }}>
                      <div style={{ fontFamily:"'DM Mono',monospace", fontSize:'1.12rem', color:pal.ink,
                                    fontWeight:800, marginBottom:'0.65rem' }}>
                        boundary at x = <span style={{color:pal.warmT}}>{fmtN(p.x)}</span>
                      </div>
                      <div style={{ display:'flex', gap:'0.6rem' }}>
                        {[['open', chars.open, 'excluded', pal.warm, pal.warmT],
                          ['closed', chars.closed, 'included', pal.sage, pal.sageT]].map(([k,ch,word,c,ct])=>{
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
                                  fontWeight:900, color:ct, lineHeight:1 }}>{ch}</span>
                              </div>
                              {/* "excluded" and "included" are the entire
                                  content of this decision: the bracket glyph
                                  is the notation and the word is what the
                                  notation MEANS, so the word is not set tiny
                                  beneath a large glyph. */}
                              <div style={{ fontFamily:"'DM Mono',monospace", fontSize:'0.95rem', fontWeight:800,
                                letterSpacing:'0.09em', textTransform:'uppercase',
                                color: on ? ct : pal.ink2, marginTop:6 }}>{word}</div>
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

          <div style={{ fontFamily:"'DM Mono',monospace", fontSize:'0.8rem', fontWeight:800,
            letterSpacing:'0.13em', textTransform:'uppercase', color:pal.ink2, marginBottom:'0.35rem' }}>
            what you have written
          </div>
          <motion.div animate={solved ? { scale:[1.04,1] } : {}}
            style={{ fontFamily:"'DM Mono',monospace", fontSize:'clamp(1.7rem, 7vw, 2.4rem)', fontWeight:900,
                        color: solved ? pal.sageT : showWrong ? pal.warmT : pal.ink, textAlign:'center',
                        padding:'0.9rem', background:pal.card, border:`3px solid ${solved ? pal.sage : showWrong ? pal.warm : pal.bdr}`,
                        borderRadius:14, transition:'border-color 0.2s',
                        boxShadow: solved ? `0 0 0 5px ${pal.sage}22` : 'none' }}>
            {notationOf()}
          </motion.div>

          {showWrong && (
            <motion.div initial={{opacity:0}} animate={{opacity:1}}
              style={{ display:'flex', alignItems:'center', justifyContent:'space-between', gap:'0.8rem',
                       marginTop:'0.7rem', fontSize:'1.1rem', color:pal.ink2, fontStyle:'italic' }}>
              <span>Not that. Hold each piece up against the target above and fix the one that differs.</span>
              <motion.button whileHover={{ scale:1.05 }} whileTap={{ scale:0.95 }} onClick={resetAttempt}
                style={{ padding:'0.45rem 0.9rem', borderRadius:9, border:`2px solid ${pal.bdr}`,
                         background:'transparent', color:pal.ink2, fontWeight:700, fontSize:'0.88rem', cursor:'pointer', flexShrink:0 }}>
                ↺ start over
              </motion.button>
            </motion.div>
          )}

          <AnimatePresence>
            {solved && (
              <motion.div initial={{opacity:0, y:8}} animate={{opacity:1, y:0}} style={{marginTop:'1rem'}}>
                <div style={{ padding:'0.9rem 1rem', borderRadius:12, background:'rgba(45,90,78,0.14)',
                              border:`2px solid ${pal.sage}`, marginBottom:'0.8rem',
                              display:'flex', flexDirection:'column', gap:'0.6rem' }}>
                  <Coach mood="correct" message={roundReaction || 'Correct ✓'} size={44} showBubble autoSpeak dark={dark}/>
                  <Reasoning dark={dark}>{round.explain}</Reasoning>
                </div>
                <motion.button whileHover={{ y:-2, scale:1.02, boxShadow:`0 8px 22px ${pal.warm}44` }} whileTap={{ scale:0.96 }}
                  onClick={nextRound}
                  style={{ background:pal.warm, border:'none', borderRadius:10, padding:'0.7rem 1.6rem',
                           color:'#fff', fontSize:'1.02rem', fontWeight:700, cursor:'pointer' }}>
                  {roundIdx + 1 < ROUNDS.length ? 'Next interval →' : 'Final check →'}
                </motion.button>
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
          <div style={{borderRadius:14, padding:'0.95rem 1.1rem', marginBottom:'1.1rem',
            borderLeft:`5px solid ${pal.sage}`, background: dark?`${pal.sage}16`:`${pal.sage}0c`}}>
            <div style={{fontFamily:"'DM Mono',monospace", fontSize:'0.95rem', fontWeight:800,
              letterSpacing:'0.08em', textTransform:'uppercase', color:pal.sageT, marginBottom:'0.4rem'}}>
              What you just proved
            </div>
            <div style={{fontSize:'1.2rem', color:pal.ink, lineHeight:1.7}}>
              Every one of the four came out of the same two decisions:{" "}
              <b style={{color:pal.sageT}}>one shape</b> (a stretch, a ray, or two rays glued by ∪) and{" "}
              <b style={{color:pal.sandT}}>one bracket per endpoint</b>, chosen independently.
            </div>
            <div style={{fontSize:'1.2rem', color:pal.ink, lineHeight:1.7, marginTop:'0.5rem'}}>
              There is no fifth case hiding anywhere. Every solution set you will ever write in this
              chapter is one of those shapes with its endpoints decided one at a time.
            </div>
          </div>
          <p style={{color: pal.ink, fontSize:'1.2rem', lineHeight:1.75, marginBottom:'1rem'}}>
            All four built by hand. One last check and this one is done:
          </p>
          {/* onAnswer fires only on a correct pick. Firing on ANY answer
              unlocks Next on a wrong one and lets the slide end on the one
              thing the learner got wrong, and the MCQ stays retryable, so
              gating on a correct pick costs nothing. */}
          <MCQ
            topic="Which bracket goes where"
            flavour="trap"
            bridge="You have built all four shapes by hand now. This one comes the other way round: the words are given and the notation has to match them, endpoint by endpoint."
            accent={pal.sand}
            coachTip="A square bracket says the endpoint belongs to the set, a round one says the set runs up to it and stops short. Read each of the two endpoints on its own before you read any option whole."
            correctMsgRef={roundReactionRef}
            wrongMsgRef={sharedWrongRef}
            q={<>Which notation means <b style={{color:pal.sandT}}>x ≤ −2</b> or <b style={{color:pal.sandT}}>x ≥ 3</b>?</>}
            options={['(−∞, −2] ∪ [3, ∞)', '(−∞, −2) ∪ (3, ∞)', '[−2, 3]']}
            correct={0}
            hint="Ask the bracket question at each endpoint on its own, one at a time, before you look at any full option. Then ask whether the two pieces touch anywhere."
            explanation={<>
              <ExSteps dark={dark} accent={pal.sand} steps={[
                <>≤ and ≥ each include their own endpoint, so both brackets touching <strong>−2</strong> and <strong>3</strong> are square.</>,
                <>The two pieces never meet, so <strong>∪</strong> joins them instead of one interval swallowing the gap.</>,
                <>The brackets facing ∞ stay round, always.</>,
              ]}/>
            </>}
            takeaway={<>The ∪ and the bracket flavours are decisions about boundary points, so read them off the symbols rather than off the picture.</>}
            dark={dark}
            onAnswer={(right) => { if (right) onFinalAnswer?.() }}
          />
        </motion.div>
      )}
    </div>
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
    mq.addEventListener("change", onChange)
    return () => mq.removeEventListener("change", onChange)
  }, [])
  return on
}

function SignChartBuild({ dark, pal, onComplete }) {
  const tally = useSlideTallies()
  const POS = pal.sage, NEG = pal.warm
  const POST = pal.sageT, NEGT = pal.warmT

  const REG = [
    { key:"L", label:"x < −2", num:"neg", den:"neg", q:"pos",
      why:<>Below <b>−2</b> both parts are negative, and a negative divided by a negative
        cancels <i>both</i> minus signs at once. Positive across the whole stretch.</> },
    { key:"M", label:"−2 < x < 1", num:"neg", den:"pos", q:"neg",
      why:<>Past <b>−2</b> the denominator has turned positive, but the numerator has not
        reached its own zero yet. Exactly one minus sign survives, so the fraction is negative.</> },
    { key:"R", label:"x > 1", num:"pos", den:"pos", q:"pos",
      why:<>Beyond <b>1</b> nothing is negative any more, so there is nothing left that could
        turn the quotient negative. Positive all the way out.</> },
  ]

  const [ans, setAns]   = useState({})
  const [slip, setSlip] = useState({})
  const [open, setOpen] = useState(null)
  const [hot, setHot]   = useState(null)
  const [last, setLast] = useState(null)
  const stacked = useStackedChart()
  const firedRef = useRef(false)
  const done = REG.every(r => ans[r.key] === r.q)
  const filled = REG.filter(r => ans[r.key] === r.q).length

  useEffect(() => {
    if (done && !firedRef.current) { firedRef.current = true; onComplete() }
  }, [done, onComplete])

  const c  = s => (s === "pos" ? POS : NEG)
  const cT = s => (s === "pos" ? POST : NEGT)
  const g  = s => (s === "pos" ? "+" : "−")
  const w  = s => (s === "pos" ? "positive" : "negative")

  function pick(key, s) {
    const r = REG.find(x => x.key === key)
    if (ans[key] === r.q) return
    tally.mark("cell"+key, s === r.q)
    if (s === r.q) {
      playSound("discover")
      setAns(a => ({ ...a, [key]: s })); setOpen(null); setHot(null); setLast(key)
    } else {
      playSound("wrong")
      setSlip(sl => ({ ...sl, [key]: true }))
    }
  }

  // A chart sized to look generous and then allowed to scroll sideways is
  // the same as a chart that does not fit, with its right-hand part cut off.
  // The fixed columns are trimmed to what their content actually needs and
  // the cells are free to shrink, so the whole chart lands inside the slide.
  const GRID = "minmax(104px,138px) 1fr 38px 1fr 38px 1fr"
  // the two critical points own their rule, in their own colour, all the way
  // down the chart: a grey dash says "column break", this says "this is where
  // x + 2 dies" and "this is where x − 1 is zero".
  const guide = (k, col) => (
    <div key={k} style={{display:"flex",justifyContent:"center"}}>
      <div style={{width:0,borderLeft:`2.5px dashed ${col}`,opacity:0.55,height:"100%"}}/>
    </div>
  )
  const rowLabel = (eyebrow, text, col, strong) => (
    <div style={{display:"flex",flexDirection:"column",justifyContent:"center",
      paddingRight:"0.7rem",borderRight:`2px solid ${pal.bdr}`}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.84rem",fontWeight:800,
        letterSpacing:"0.12em",textTransform:"uppercase",color:pal.ink2,marginBottom:"0.22rem"}}>{eyebrow}</div>
      {/* (x−1)/(x+2) is eleven characters in a column sized for five, so at
          full size its closing bracket wraps onto a line of its own. Down a
          notch, and only this one: the two factor labels keep their size. */}
      <div style={{fontFamily:"'DM Mono',monospace",fontSize: strong ? "1.06rem" : "1.5rem",
        fontWeight:800,color:col,lineHeight:1.2,wordBreak:"break-word"}}>{text}</div>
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
          color:cT(s),lineHeight:1}}>{g(s)}</span>
        {/* This word is not chrome: it is the reading of the cell, the
            thing a learner checks an answer against, so it is set at a size
            that can be read without leaning in, not at ten physical
            pixels. */}
        <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",fontWeight:800,
          letterSpacing:"0.04em",textTransform:"uppercase",color:cT(s),opacity:0.9}}>{w(s)}</span>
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
        <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",fontWeight:800,
          letterSpacing:"0.1em",textTransform:"uppercase",color:pal.ink2}}>{eyebrow}</span>
        <span style={{fontFamily:"'DM Mono',monospace",fontSize: strong ? "1.2rem" : "1.5rem",
          fontWeight:800,color:textCol,lineHeight:1.2,wordBreak:"break-word"}}>{text}</span>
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
        <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.05rem",fontWeight:800,
          color:pal.ink,lineHeight:1.3}}>{REG[i].label}</span>
        <span style={{display:"flex",alignItems:"baseline",gap:"0.38rem"}}>
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.5rem",fontWeight:900,
            color:cT(s),lineHeight:1}}>{g(s)}</span>
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",fontWeight:800,
            letterSpacing:"0.04em",textTransform:"uppercase",color:cT(s),opacity:0.9}}>{w(s)}</span>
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
      <div key={`sa${r.key}`} style={{margin:"0.35rem 0",padding:"0.6rem 0.65rem",borderRadius:13,
        border:`3px ${solvedCell ? "solid" : "dashed"} ${solvedCell ? c(a) : pal.ink2}`,
        background: solvedCell ? (dark ? `${c(a)}26` : `${c(a)}16`) : (dark?"rgba(255,255,255,0.035)":"rgba(0,0,0,0.022)"),
        boxShadow: solvedCell ? `0 4px 16px ${c(a)}2e` : "none",
        transition:"border-color 0.2s, background 0.2s"}}>

        <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",
          gap:"0.45rem",flexWrap:"wrap",marginBottom:"0.5rem"}}>
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.05rem",fontWeight:800,
            padding:"0.16rem 0.5rem",borderRadius:999,
            border:`1.5px solid ${done ? (r.q === "pos" ? POS : pal.bdr) : pal.bdr}`,
            color: done ? (r.q === "pos" ? POST : pal.ink2) : pal.ink,
            background: done && r.q === "pos" ? (dark ? `${POS}1c` : `${POS}0f`) : "transparent"}}>
            {r.label}
          </span>
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.1rem",fontWeight:800,color:pal.ink2}}>
            (<span style={{color:cT(r.num)}}>{g(r.num)}</span>)/(<span style={{color:cT(r.den)}}>{g(r.den)}</span>)
          </span>
        </div>

        {solvedCell ? (
          <motion.div initial={{opacity:0,scale:0.85}} animate={{opacity:1,scale:1}}
            transition={{type:"spring",stiffness:360,damping:18}}
            style={{display:"flex",alignItems:"center",justifyContent:"center",
              gap:"0.5rem",minHeight:46}}>
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.85rem",fontWeight:900,
              color:cT(a),lineHeight:1}}>{g(a)}</span>
            <span style={{fontFamily:"'DM Mono',monospace",fontWeight:800,fontSize:"1.05rem",
              letterSpacing:"0.04em",textTransform:"uppercase",color:cT(a)}}>{w(a)}</span>
          </motion.div>
        ) : isOpen ? (
          <div style={{display:"flex",gap:"0.5rem"}}>
            {["neg","pos"].map(s => (
              <motion.button key={s} onClick={() => pick(r.key, s)}
                whileHover={{y:-2}} whileTap={{scale:0.95}}
                animate={slip[r.key] ? {x:[0,-4,4,-3,3,0]} : {x:0}} transition={{duration:0.32}}
                style={{flex:1,minHeight:52,padding:"0.6rem 0.2rem",borderRadius:11,cursor:"pointer",
                  border:`2.5px solid ${c(s)}`,background: dark?`${c(s)}1e`:`${c(s)}10`,
                  color:cT(s),fontFamily:"'DM Mono',monospace",fontSize:"1.45rem",fontWeight:900,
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
            style={{width:"100%",minHeight:52,borderRadius:11,border:"none",background:"transparent",
              cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center",
              gap:"0.5rem",flexWrap:"wrap",fontFamily:"inherit",padding:"0.3rem"}}>
            <motion.span animate={{scale:[1,1.12,1]}} transition={{duration:1.9,repeat:Infinity,delay:i*0.3}}
              style={{fontFamily:"'Fraunces',serif",fontSize:"1.6rem",fontWeight:900,color:pal.ink,lineHeight:1}}>?</motion.span>
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",fontWeight:800,
              letterSpacing:"0.04em",textTransform:"uppercase",color:pal.warmT}}>tap to call it</span>
          </motion.button>
        )}

        {done && (
          <div style={{marginTop:"0.55rem"}}>
            <motion.div initial={{opacity:0,scaleX:0.4}} animate={{opacity:1,scaleX:1}}
              transition={{delay:0.15+i*0.1}}
              style={{height:8,borderRadius:4,background: r.q === "pos" ? POS : pal.bdr}}/>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",fontWeight:800,
              letterSpacing:"0.1em",textTransform:"uppercase",marginTop:"0.3rem",textAlign:"center",
              color: r.q === "pos" ? POST : pal.ink2}}>
              {r.q === "pos" ? "in the answer" : "not in it"}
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
          <div key={p.n} style={{flex:"1 1 150px",display:"flex",alignItems:"center",gap:"0.5rem",
            padding:"0.5rem 0.6rem",borderRadius:12,border:`2px solid ${p.col}`,
            background: dark ? `${p.col}14` : `${p.col}0a`}}>
            <span style={{width:29,height:29,flexShrink:0,borderRadius:"50%",
              border:`3px solid ${p.col}`,background: p.hole ? pal.card : p.col,
              display:"flex",alignItems:"center",justifyContent:"center",
              fontSize:"1rem",fontWeight:900,color:p.colT,lineHeight:1}}>{p.hole ? "⊘" : ""}</span>
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.25rem",fontWeight:800,
              color:p.colT,lineHeight:1}}>{p.n}</span>
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",fontWeight:800,
              color:pal.ink2,lineHeight:1.3}}>{p.note}</span>
          </div>
        ))}
      </div>

      {stackCard({ eyebrow:"numerator", text:"x − 1", textCol:POST, edge:POS, tint:POS,
        rows: REG.map((r,i) => stackFactorRow(r.num, i, "n")) })}
      {stackCard({ eyebrow:"denominator", text:"x + 2", textCol:NEGT, edge:NEG, tint:NEG,
        rows: REG.map((r,i) => stackFactorRow(r.den, i, "d")) })}

      <div style={{height:0,borderTop:`2px solid ${pal.bdr}`,margin:"0.15rem 0"}}/>

      {stackCard({ eyebrow:"the fraction", text:"(x−1)/(x+2)", textCol:pal.ink, edge:pal.ink2,
        tint:pal.ink2, strong:true, rows: REG.map((r,i) => stackAnswerRow(r, i)) })}
    </div>
  )

  return (
    <div style={{borderRadius:20,border:`2px solid ${pal.bdr}`,background:pal.card,
      padding:"1.25rem 1.15rem 1.35rem",marginBottom:"1.2rem",
      boxShadow: dark?"0 6px 28px rgba(0,0,0,0.3)":"0 6px 28px rgba(0,0,0,0.07)"}}>

      <div style={{display:"flex",alignItems:"baseline",justifyContent:"space-between",
        flexWrap:"wrap",gap:"0.5rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.55rem, 6vw, 1.95rem)",
          fontWeight:800,color:pal.ink,lineHeight:1.25}}>
          {done ? "That is the whole chart." : "Two rows are given. The third is yours."}
        </div>
        {/* This counter is the slide's only progress reading, so it is not
            left under ten physical pixels on a phone. */}
        {!done && (
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",fontWeight:800,
            letterSpacing:"0.12em",textTransform:"uppercase",color:pal.ink2}}>
            {filled} of 3 filled
          </div>
        )}
      </div>
      {/* "above a gap" and "columns" describe the grid, and below the
          breakpoint there are neither, so an instruction using them tells a
          phone reader to look at something that is not on the screen. Same
          sentence, named for the shape actually on screen. */}
      <div style={{fontSize:"1.24rem",color:pal.ink2,lineHeight:1.65,marginTop:"0.3rem",marginBottom:"1.15rem"}}>
        {done
          ? (stacked
              ? "Nothing here was divided. Two rows of signs decided every region."
              : "Nothing here was divided. Two columns of signs decided every region.")
          : (stacked
              ? "Each factor changes sign once, at its own critical point. Take a region, read its sign in the two cards above, and combine them."
              : "Each factor changes sign once, at its own critical point. Read the two cells above a gap and combine them.")}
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
              fontSize:"0.9rem",fontWeight:900,color:NEGT}}>⊘</div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.05rem",fontWeight:800,color:NEGT}}>−2</div>
          </div>
          <div/>
          <div style={{display:"flex",flexDirection:"column",alignItems:"center",
            justifyContent:"flex-end",paddingBottom:5,gap:1}}>
            <div style={{width:29,height:29,borderRadius:"50%",background:POS,border:`3px solid ${POS}`}}/>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.05rem",fontWeight:800,color:POST}}>1</div>
          </div>
          <div/>

          {/* numerator row */}
          {rowLabel("numerator","x − 1",POST)}
          {factorCell(REG[0].num,0,"n")}
          {guide("gn1",NEG)}
          {factorCell(REG[1].num,1,"n")}
          {guide("gn2",POS)}
          {factorCell(REG[2].num,2,"n")}

          {/* denominator row */}
          {rowLabel("denominator","x + 2",NEGT)}
          {factorCell(REG[0].den,0,"d")}
          {guide("gd1",NEG)}
          {factorCell(REG[1].den,1,"d")}
          {guide("gd2",POS)}
          {factorCell(REG[2].den,2,"d")}

          {/* the rule that separates the two givens from the conclusion */}
          <div style={{gridColumn:"1 / -1",height:0,borderTop:`2px solid ${pal.bdr}`,margin:"0.55rem 0 0.15rem"}}/>

          {/* the fraction row: the one being built */}
          {rowLabel("the fraction","(x−1)/(x+2)",pal.ink,true)}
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
                  color:cT(a),lineHeight:1}}>{g(a)}</span>
                <span style={{fontFamily:"'DM Mono',monospace",fontWeight:800,fontSize:"0.95rem",
                  letterSpacing:"0.04em",textTransform:"uppercase",color:cT(a)}}>{w(a)}</span>
              </motion.div>
            ) : isOpen ? (
              <div style={{display:"flex",gap:"0.45rem",width:"100%",padding:"0 0.4rem"}}>
                {["neg","pos"].map(s => (
                  <motion.button key={s} onClick={() => pick(r.key, s)}
                    whileHover={{y:-2}} whileTap={{scale:0.95}}
                    animate={slip[r.key] ? {x:[0,-4,4,-3,3,0]} : {x:0}} transition={{duration:0.32}}
                    style={{flex:1,padding:"0.65rem 0.2rem",borderRadius:11,cursor:"pointer",
                      border:`2.5px solid ${c(s)}`,background: dark?`${c(s)}1e`:`${c(s)}10`,
                      color:cT(s),fontFamily:"'DM Mono',monospace",fontSize:"1.45rem",fontWeight:900,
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
                style={{width:"100%",height:"100%",borderRadius:11,border:"none",background:"transparent",
                  cursor:"pointer",display:"flex",flexDirection:"column",alignItems:"center",
                  justifyContent:"center",gap:"0.12rem",fontFamily:"inherit",padding:"0.3rem"}}>
                <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",fontWeight:800,color:pal.ink2}}>
                  ({g(r.num)})/({g(r.den)})
                </span>
                <motion.span animate={{scale:[1,1.12,1]}} transition={{duration:1.9,repeat:Infinity,delay:i*0.3}}
                  style={{fontFamily:"'Fraunces',serif",fontSize:"1.6rem",fontWeight:900,color:pal.ink,lineHeight:1}}>?</motion.span>
                <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.84rem",fontWeight:800,
                  letterSpacing:"0.04em",textTransform:"uppercase",color:pal.warmT}}>tap to call it</span>
              </motion.button>
            )
            return (
              <div key={r.key} style={{margin:"4px 4px",borderRadius:13,minHeight:80,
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
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",fontWeight:800,
                padding:"0.2rem 0.55rem",borderRadius:999,display:"inline-block",
                border:`1.5px solid ${done ? (r.q === "pos" ? POS : pal.bdr) : pal.bdr}`,
                color: done ? (r.q === "pos" ? POST : pal.ink2) : pal.ink,
                background: done && r.q === "pos" ? (dark ? `${POS}1c` : `${POS}0f`) : "transparent"}}>
                {r.label}
              </span>
              {done && (
                <>
                  <motion.div initial={{opacity:0,scaleX:0.4}} animate={{opacity:1,scaleX:1}}
                    transition={{delay:0.15+i*0.1}}
                    style={{marginTop:"0.45rem",height:8,borderRadius:4,
                      background: r.q === "pos" ? POS : pal.bdr}}/>
                  {/* This exact verdict is printed by the strip further up
                      the same slide, and it is the line that says which
                      stretches the solution set is made of, which is the
                      answer, so both places set it at the same larger
                      size. */}
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:800,
                    letterSpacing:"0.1em",textTransform:"uppercase",marginTop:"0.3rem",
                    color: r.q === "pos" ? POST : pal.ink2}}>
                    {r.q === "pos" ? "in the answer" : "not in it"}
                  </div>
                </>
              )}
            </div>
          )).flatMap((el,i) => i < 2 ? [el, <div key={`gr${i}`}/>] : [el])}

        </div>
      </div>
      )}

      {/* the sentence that was missing: what the column you just filled means */}
      <AnimatePresence mode="wait">
        {last && !done && (
          <motion.div key={last} initial={{opacity:0,y:6}} animate={{opacity:1,y:0}} exit={{opacity:0}}
            style={{marginTop:"1.1rem",padding:"0.95rem 1.15rem",borderRadius:14,
              borderLeft:`6px solid ${c(REG.find(r=>r.key===last).q)}`,
              background: dark ? `${c(REG.find(r=>r.key===last).q)}14` : `${c(REG.find(r=>r.key===last).q)}09`,
              fontSize:"1.22rem",color:pal.ink,lineHeight:1.7}}>
            {REG.find(r => r.key === last).why}
          </motion.div>
        )}
      </AnimatePresence>

      {Object.values(slip).some(Boolean) && !done && (
        <div style={{marginTop:"0.8rem",display:"flex",gap:"0.6rem",alignItems:"flex-start",
          fontSize:"1.14rem",color:pal.ink,lineHeight:1.65}}>
          <span style={{fontSize:"1.2rem",lineHeight:1.2,flexShrink:0}}>💡</span>
          <span>Count the minus signs in the two cells {stacked ? "that feed this region" : "above the gap"}: an <b>even</b> number of them
            cancels out, an <b>odd</b> number survives.</span>
        </div>
      )}

      <AnimatePresence>
        {done && (
          <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}
            style={{marginTop:"1.25rem",borderRadius:16,padding:"1.15rem 1.3rem",
              border:`2.5px solid ${POS}`,background: dark?`${POS}16`:`${POS}0b`}}>
            {/* "columns" names a shape the phone layout does not have, so
                this asks for the positive regions, which is true of both
                layouts, and at a size that reads on a phone. */}
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",fontWeight:800,
              letterSpacing:"0.13em",textTransform:"uppercase",color:POST,marginBottom:"0.45rem"}}>
              (x−1)/(x+2) &gt; 0 asks for the positive regions
            </div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.85rem, 7.5vw, 2.5rem)",
              fontWeight:800,letterSpacing:"-0.02em",color:pal.ink,lineHeight:1.2,marginBottom:"0.55rem"}}>
              (−∞, −2) ∪ (1, ∞)
            </div>
            <div style={{fontSize:"1.22rem",color:pal.ink,lineHeight:1.7}}>
              Both ends are open, for two different reasons: <b style={{color:POST}}>1</b> is out because
              the symbol is strict, <b style={{color:NEGT}}>−2</b> is out because the fraction has no
              value there at all. Only the second one would still be out if the symbol were ≥.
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
// pal.bg2 fill. The slide is a real exhibit, not three bare text-only "Click
// to test" cards: a live number-line graphic (x=1 as a filled zero-dot, x=−2
// as a clearly excluded ⊘ hole) that shades region by region as each card is
// tested, plus three colour-coded region cards with a big "test this region"
// action and a bold sign badge on reveal.
function IneqSlideContent6({dark, next}) {
  const pal = P(dark)

  const [allDone, setAllDone] = useState(false)
  const [showRule, setShowRule] = useState(false)
  const [mcqDone, setMcqDone] = useState(false)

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
          text:"Same sign chart as before, but a denominator zero can never be part of the answer." },
      ]}/>
      <SectionTitle dark={dark}>Rational Inequalities</SectionTitle>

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
          Two critical points, and they are not the same kind of point.
        </div>
      </div>

      <div style={{display: 'flex', gap: 12, flexWrap: 'wrap', marginBottom: 20}}>
        <div style={{flex: '1 1 260px', border: `1.5px solid ${pal.sage}55`, borderLeft: `5px solid ${pal.sage}`, borderRadius: '4px 12px 12px 4px', padding: '15px 17px', background: dark?`${pal.sage}14`:`${pal.sage}0a`, boxShadow: dark ? '0 2px 10px rgba(0,0,0,0.25)' : '0 2px 10px rgba(0,0,0,0.05)'}}>
          <div style={{color: pal.sageT, fontWeight: 700, marginBottom: 5, fontSize:"1.08rem"}}>Numerator zero: x = 1</div>
          <div style={{color: pal.ink, fontSize: "1.15rem"}}>Here the whole expression <i>equals</i> 0, exactly like an ordinary root.</div>
        </div>
        <div style={{flex: '1 1 260px', border: `1.5px solid ${pal.warm}55`, borderLeft: `5px solid ${pal.warm}`, borderRadius: '4px 12px 12px 4px', padding: '15px 17px', background: dark?`${pal.warm}14`:`${pal.warm}0a`, boxShadow: dark ? '0 2px 10px rgba(0,0,0,0.25)' : '0 2px 10px rgba(0,0,0,0.05)'}}>
          <div style={{color: pal.warmT, fontWeight: 700, marginBottom: 5, fontSize:"1.08rem"}}>Denominator zero: x = −2</div>
          <div style={{color: pal.ink, fontSize: "1.15rem"}}>Here the expression is <i>undefined</i> (division by zero). It can never be part of the solution, no matter the symbol.</div>
        </div>
      </div>

      <SignChartBuild dark={dark} pal={pal} onComplete={onChartDone}/>

      <AnimatePresence>
        {showRule && (
          <motion.div initial={{opacity: 0, y: 8}} animate={{opacity: 1, y: 0}}>
            {/* Restating that the + / − / + pattern is the same as any
                other sign chart adds nothing: the chart above shows it and
                the answer card states it. This says the thing a reader is
                entitled to be suspicious about instead, which is that the
                chart is built for PRODUCTS and a fraction is not a
                product. */}
            <p style={{color: pal.ink, fontSize: '1.22rem', lineHeight: 1.65, marginBottom: 14}}>
              You just ran a method built for <b>products</b> on something that is a{" "}
              <b>quotient</b>, and nobody stopped you. Here is why nobody should have.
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
                Why a fraction obeys the same chart
              </div>
              <div style={{fontFamily:"'Fraunces',serif", fontSize:'clamp(1.5rem, 6vw, 2.1rem)',
                fontWeight:800, color:pal.ink, textAlign:'center', lineHeight:1.3, marginBottom:'0.8rem'}}>
                <span style={{color:pal.sageT}}>(x−1)</span>/<span style={{color:pal.warmT}}>(x+2)</span>
                {"  "}has the same sign as{"  "}
                <span style={{color:pal.sageT}}>(x−1)</span>·<span style={{color:pal.warmT}}>(x+2)</span>
              </div>
              <div style={{fontSize:'1.2rem', color:pal.ink, lineHeight:1.7}}>
                Dividing by a positive number and multiplying by it both keep the sign, and dividing
                by a negative and multiplying by it both reverse it. So a quotient and the matching
                product <b style={{color:pal.sandT}}>always agree on sign</b>, everywhere the fraction
                is defined. That is the whole reason the polynomial method transfers over untouched.
              </div>
            </div>

            <div style={{borderRadius:16, padding:'1.15rem 1.3rem', marginBottom:'1.1rem',
              border:`2.5px solid ${pal.warm}`, background: dark?`${pal.warm}14`:`${pal.warm}0a`}}>
              <div style={{display:'flex', gap:'0.7rem', alignItems:'flex-start', marginBottom:'0.6rem'}}>
                <span style={{fontSize:'1.6rem', flexShrink:0, lineHeight:1.1}}>🚫</span>
                <div style={{fontFamily:"'Fraunces',serif", fontSize:'1.42rem', fontWeight:700,
                  color:pal.ink, lineHeight:1.4}}>
                  Never multiply both sides by the denominator.
                </div>
              </div>
              <div style={{fontSize:'1.2rem', color:pal.ink, lineHeight:1.7}}>
                It is the move everyone reaches for, and it is wrong here: you do not know the sign
                of <b style={{color:pal.warmT}}>x + 2</b>. It is positive on one side of −2 and
                negative on the other, so the inequality would have to{" "}
                <b style={{color:pal.warmT}}>flip on half the line and not the other half</b>.
              </div>
              <div style={{fontSize:'1.18rem', color:pal.ink2, lineHeight:1.7, marginTop:'0.5rem'}}>
                The sign chart exists precisely so you never have to make that gamble. It reads the
                sign region by region instead of assuming one.
              </div>
            </div>

            {/* Three separate rules about endpoints in one six-line
                paragraph is the wall of text the explanation standard bans.
                One card each, colour matched to the point they describe on
                the number line above, and the "unless it also kills the
                denominator" clause is one of the three. */}
            <ConceptCard
              title="Critical points of a rational expression"
              formula="numerator = 0  OR  denominator = 0"
              accent={pal.sage}
              dark={dark}
            >
              {/* auto-fit cannot shrink a track below its own minimum, and
                  inside the slide shell's 2.4rem padding plus ConceptCard's
                  1.7rem there are only ~180px left at 320px, so a bare 230px
                  floor pushes both cards past the right edge. min() lets the
                  floor collapse to the container on the narrowest screens and
                  changes nothing above ~370px. */}
              <div style={{display:'grid', gridTemplateColumns:'repeat(auto-fit,minmax(min(230px,100%),1fr))', gap:'0.65rem'}}>
                <div style={{borderRadius:13, padding:'0.85rem 1rem',
                  border:`2px solid ${pal.warm}`, background: dark?`${pal.warm}16`:`${pal.warm}0b`}}>
                  <div style={{fontFamily:"'DM Mono',monospace", fontSize:'0.95rem', fontWeight:800,
                    letterSpacing:'0.07em', textTransform:'uppercase', color:pal.warmT, marginBottom:'0.3rem'}}>
                    denominator zero
                  </div>
                  <div style={{fontFamily:"'Fraunces',serif", fontSize:'1.35rem', fontWeight:800,
                    color:pal.warmT, lineHeight:1.25, marginBottom:'0.3rem'}}>
                    always excluded
                  </div>
                  <div style={{fontSize:'1.15rem', color:pal.ink, lineHeight:1.6}}>
                    The expression is undefined there, so it can never be part of the solution,{" "}
                    <b>regardless of the inequality symbol</b>. Open circle, every time.
                  </div>
                </div>
                <div style={{borderRadius:13, padding:'0.85rem 1rem',
                  border:`2px solid ${pal.sage}`, background: dark?`${pal.sage}16`:`${pal.sage}0b`}}>
                  <div style={{fontFamily:"'DM Mono',monospace", fontSize:'0.95rem', fontWeight:800,
                    letterSpacing:'0.07em', textTransform:'uppercase', color:pal.sageT, marginBottom:'0.3rem'}}>
                    numerator zero
                  </div>
                  <div style={{fontFamily:"'Fraunces',serif", fontSize:'1.35rem', fontWeight:800,
                    color:pal.sageT, lineHeight:1.25, marginBottom:'0.3rem'}}>
                    the symbol decides
                  </div>
                  <div style={{fontSize:'1.15rem', color:pal.ink, lineHeight:1.6}}>
                    It behaves like an ordinary root: excluded for strict <b>&lt;</b> and <b>&gt;</b>,
                    included for <b>≤</b> and <b>≥</b>.
                  </div>
                </div>
              </div>
              <div style={{marginTop:'0.8rem', padding:'0.8rem 1rem', borderRadius:12,
                borderLeft:`5px solid ${pal.sand}`, background: dark?`${pal.sand}16`:`${pal.sand}0c`,
                fontSize:'1.18rem', color:pal.ink, lineHeight:1.7}}>
                <b style={{color:pal.sandT}}>The one overlap:</b> if a value makes the numerator AND
                the denominator zero at once, the exclusion wins. Undefined beats included, no matter
                which symbol is written.
              </div>
            </ConceptCard>

            {/* One long prompt line makes the expression, the two givens
                and the actual question all look identical, so this is split
                into hero, chips, and the ask. */}
            {/* The explanation leads with the load-bearing fact, not with a
                test point and a recital of the sign row: a quotient is
                negative exactly where numerator and denominator disagree, and
                there is only one stretch on the line where one of them has
                flipped and the other has not. The test value stays, as a
                check at the end. */}
            <MCQ
              topic="Which region solves it"
              flavour="work"
              bridge="You have the method now. Same three stretches, same question about the arms, and the only new thing is that nobody has coloured anything in for you."
              accent={pal.warm}
              coachTip="This one has two boundaries of different kinds: one comes from a numerator and one from a denominator. Getting the stretch right tells you nothing about whether its edges come with it."
              q={<>
                {/* Same unbreakable-string problem as the slide hero, one
                    card deeper in, so the same clamp. */}
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.55rem, 6.5vw, 2rem)",fontWeight:800,
                  color:pal.warmT,lineHeight:1.2,marginBottom:"0.5rem"}}>(x+3)/(x−2) &lt; 0</div>
                <div style={{display:"flex",flexWrap:"wrap",gap:"0.5rem",marginBottom:"0.6rem"}}>
                  {["x = −3, numerator zero","x = 2, denominator zero, excluded"].map(t=>(
                    <span key={t} style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",
                      fontWeight:700,color:pal.ink2,padding:"0.3rem 0.75rem",borderRadius:999,
                      border:`1.5px solid ${pal.bdr}`,background:dark?"#1a1714":"#fff"}}>{t}</span>
                  ))}
                </div>
                <div style={{fontSize:"1.3rem",fontWeight:700,color:pal.ink,lineHeight:1.5}}>
                  Which region is the <b style={{color:pal.warmT}}>solution</b>?
                </div>
              </>}
              options={['−3 < x < 2', 'x < −3 or x > 2', 'x ≤ −3 or x ≥ 2']}
              correct={0}
              hint="Ask the top and the bottom for their signs separately, one at a time. A fraction only ever comes out negative when those two answers differ."
              explanation={<>
                <ExSteps dark={dark} accent={pal.warm} steps={[
                  <>A quotient is negative exactly where the top and the bottom <strong>disagree</strong> in sign.</>,
                  <>They can only disagree between their two zeros, because that is the one stretch where one of them has flipped and the other has not. So the answer is the middle: <strong>−3 &lt; x &lt; 2</strong>.</>,
                  <>Check it if you want: (0+3)/(0−2) = <strong>−1.5</strong>. Negative, as promised.</>,
                ]}/>
                <ExNote dark={dark} accent={pal.sand} label="Two endpoints, two different reasons">
                  x = −3 is out because the symbol is strict. x = 2 is out because the denominator can never be zero.
                </ExNote>
              </>}
              takeaway={<>Two different reasons can exclude an endpoint, a strict symbol and an undefined point, and only the second one is non negotiable.</>}
              dark={dark}
              onAnswer={(right) => { if (right) setMcqDone(true) }}
            />
          </motion.div>
        )}
      </AnimatePresence>

      {!allDone && (
        <p style={{color: pal.ink2, fontSize: "1.15rem", fontStyle: 'italic'}}>
          Fill the bottom row of the chart and the rest of the slide opens up.
        </p>
      )}
      {allDone && !mcqDone && (
        <p style={{color: pal.ink2, fontSize: "1.15rem", fontStyle: 'italic'}}>Next opens the moment that check goes in.</p>
      )}

      <SlideVerdict dark={dark}/>
      {allDone && mcqDone && <Next dark={dark} onClick={next}/>}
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
  const pal = P(dark)
  const [idx, setIdx] = useState(0)
  const [picked, setPicked] = useState([])
  const [incl, setIncl] = useState(null)
  const [checked, setChecked] = useState(false)
  const [scores, setScores] = useState([])

  const r = SHADE_ROUNDS[idx]
  const wantPos = r.op === ">" || r.op === "≥"
  const inclusive = r.op === "≥" || r.op === "≤"
  const outside = r.up === wantPos
  const need = outside ? ["L", "R"] : ["M"]
  const zonesOk = picked.length === need.length && need.every(k => picked.includes(k))
  const ok = zonesOk && incl === inclusive
  const ready = picked.length > 0 && incl !== null

  const phrase = outside
    ? (inclusive ? "x ≤ −1  or  x ≥ 3" : "x < −1  or  x > 3")
    : (inclusive ? "−1 ≤ x ≤ 3" : "−1 < x < 3")

  const toggle = (k) => {
    if (checked) return
    playSound("tick")
    setPicked(p => p.includes(k) ? p.filter(v => v !== k) : [...p, k])
  }

  const check = () => {
    if (checked || !ready) return
    setChecked(true)
    playSound(ok ? "discover" : "wrong")
    setScores(s => [...s, ok])
  }

  const nextDeal = () => {
    if (idx + 1 >= SHADE_ROUNDS.length) { onAllDone?.(); return }
    setIdx(i => i + 1); setPicked([]); setIncl(null); setChecked(false)
  }

  const shadeCol = wantPos ? pal.sage : pal.warm

  return (
    <div style={{background:pal.card, border:`2px solid ${pal.bdr}`, borderRadius:20,
      padding:"1.2rem 1.15rem 1.3rem", marginBottom:16,
      boxShadow: dark ? "0 6px 26px rgba(0,0,0,0.3)" : "0 6px 26px rgba(0,0,0,0.07)"}}>

      {/* deal counter */}
      <div style={{display:"flex", alignItems:"center", justifyContent:"space-between",
        gap:"0.6rem", marginBottom:"0.9rem", flexWrap:"wrap"}}>
        <span style={{fontFamily:"'DM Mono',monospace", fontSize:"0.84rem", fontWeight:800,
          letterSpacing:"0.13em", textTransform:"uppercase", color:pal.ink2}}>
          Deal {idx + 1} of {SHADE_ROUNDS.length}
        </span>
        <div style={{display:"flex", gap:"0.35rem"}}>
          {SHADE_ROUNDS.map((_, i) => (
            <motion.span key={i} animate={{width: i < scores.length ? 28 : 13}}
              style={{height:13, borderRadius:7,
                background: i < scores.length ? (scores[i] ? pal.sage : pal.warm)
                  : i === idx ? pal.ink2 : pal.bdr}}/>
          ))}
        </div>
      </div>

      {/* the deal: two facts, handed over, not chosen */}
      <div style={{display:"grid", gridTemplateColumns:"repeat(auto-fit,minmax(215px,1fr))",
        gap:"0.65rem", marginBottom:"0.9rem"}}>
        {[{k:"a", lab:"the curve you are given",
           big: r.up ? "⌣  a > 0" : "⌢  a < 0",
           sub: r.up ? "opens upward" : "opens downward", c:pal.sand, ct:pal.sandT},
          {k:"op", lab:"what is being asked",
           big: `y ${r.op} 0`,
           sub: wantPos ? "the positive side" : "the negative side", c:shadeCol,
           ct: wantPos ? pal.sageT : pal.warmT}].map(({k,lab,big,sub,c,ct}) => (
          <div key={k} style={{borderRadius:15, padding:"0.85rem 0.9rem", textAlign:"center",
            border:`2.5px solid ${c}`, background: dark ? `${c}16` : `${c}0b`}}>
            <div style={{fontFamily:"'DM Mono',monospace", fontSize:"0.74rem", fontWeight:800,
              letterSpacing:"0.11em", textTransform:"uppercase", color:pal.ink2,
              marginBottom:"0.35rem"}}>{lab}</div>
            <div style={{fontFamily:"'Fraunces',serif", fontSize:"1.72rem", fontWeight:800,
              color:ct, lineHeight:1.15}}>{big}</div>
            <div style={{fontSize:"1.08rem", color:pal.ink2, lineHeight:1.4,
              marginTop:"0.2rem"}}>{sub}</div>
          </div>
        ))}
      </div>

      {/* the task, on a pill, right above the thing it is asking you to touch */}
      {!checked && (
        <div style={{display:"flex", justifyContent:"center", marginBottom:"0.7rem"}}>
          <div style={{display:"inline-flex", alignItems:"center", gap:"0.55rem",
            fontFamily:"'DM Mono',monospace", fontSize:"0.95rem", fontWeight:800,
            letterSpacing:"0.08em", textTransform:"uppercase", color:pal.warmT,
            background: dark ? `${pal.warm}22` : `${pal.warm}12`,
            border:`1.5px solid ${pal.warm}`, borderRadius:20, padding:"0.45rem 1.05rem",
            textAlign:"center", lineHeight:1.3}}>
            <motion.span animate={{y:[0,4,0]}} transition={{duration:1.4,repeat:Infinity,ease:"easeInOut"}}
              style={{display:"inline-block"}}>👆</motion.span>
            Tap every stretch of x that answers it
          </div>
        </div>
      )}

      <svg viewBox={`0 0 ${SH_W} ${SH_H}`} style={{width:"100%", height:"auto", display:"block"}}>
        {/* the three tap zones */}
        {SH_ZONES.map(z => {
          const mine = picked.includes(z.key)
          const right = need.includes(z.key)
          const fill = !checked
            ? (mine ? shadeCol : (dark ? "rgba(255,255,255,0.035)" : "rgba(0,0,0,0.028)"))
            : (right ? shadeCol : (mine ? "#A32D2D" : "transparent"))
          const op = !checked ? (mine ? 0.3 : 1) : (right ? 0.32 : (mine ? 0.16 : 0))
          return (
            <g key={z.key} onClick={() => toggle(z.key)}
              style={{cursor: checked ? "default" : "pointer"}}>
              <motion.rect initial={{opacity:op}} x={z.x0} y={0} width={z.x1 - z.x0} height={SH_H}
                animate={{fill, opacity: op}} transition={{duration:0.25}}/>
              <rect x={z.x0} y={0} width={z.x1 - z.x0} height={SH_H} fill="transparent"/>
              {!checked && (
                <rect x={z.x0 + 5} y={5} width={z.x1 - z.x0 - 10} height={SH_H - 10} rx={10}
                  fill="none" stroke={mine ? shadeCol : pal.bdr}
                  strokeWidth={mine ? 3.5 : 2} strokeDasharray={mine ? "none" : "7 8"}/>
              )}
              <text x={(z.x0 + z.x1) / 2} y={SH_H - 16} textAnchor="middle"
                fontFamily="'DM Mono',monospace" fontSize={22} fontWeight="800"
                fill={mine || (checked && right) ? (wantPos ? pal.sageT : pal.warmT) : pal.ink2}
                opacity={checked && !right && !mine ? 0.45 : 1}>
                {z.label}
              </text>
              {mine && !checked && (
                <text x={(z.x0 + z.x1) / 2} y={38} textAnchor="middle" fontSize={26}
                  fill={shadeCol} fontWeight="800">✓</text>
              )}
            </g>
          )
        })}

        {/* everything from here down is decoration over the tap targets, so it
            must not swallow a tap meant for the zone underneath it */}
        <g style={{pointerEvents:"none"}}>
          <line x1={0} y1={SH_AXIS} x2={SH_W} y2={SH_AXIS} stroke={pal.ink2} strokeWidth={2.5}/>
          <polyline points={shCurve(r.up)} fill="none" stroke={pal.ink} strokeWidth={6}
            strokeLinecap="round" strokeLinejoin="round" opacity={0.85}/>
          {[SH_RL, SH_RR].map((cx, i) => (
            <circle key={i} cx={cx} cy={SH_AXIS} r={12}
              fill={checked ? (inclusive ? pal.ink : pal.card) : pal.card}
              stroke={pal.ink} strokeWidth={4}/>
          ))}
          <text x={SH_RL} y={SH_AXIS - 22} textAnchor="middle" fontFamily="'DM Mono',monospace"
            fontSize={21} fontWeight="800" fill={pal.ink}>−1</text>
          <text x={SH_RR} y={SH_AXIS - 22} textAnchor="middle" fontFamily="'DM Mono',monospace"
            fontSize={21} fontWeight="800" fill={pal.ink}>3</text>
        </g>
      </svg>

      {/* second decision: does the boundary travel with the region? */}
      <div style={{marginTop:"0.9rem"}}>
        <div style={{fontFamily:"'Fraunces',serif", fontSize:"1.26rem", fontWeight:700,
          color:pal.ink, lineHeight:1.4, marginBottom:"0.5rem"}}>
          And the two roots themselves?
        </div>
        <div style={{display:"grid", gridTemplateColumns:"repeat(auto-fit,minmax(190px,1fr))",
          gap:"0.6rem"}}>
          {[{v:true, mark:"●", t:"They come with it"}, {v:false, mark:"○", t:"They stay out"}].map(({v,mark,t}) => {
            const on = incl === v
            const showRight = checked && v === inclusive
            const showWrong = checked && on && v !== inclusive
            const c = showRight ? pal.sage : showWrong ? "#A32D2D" : on ? pal.sand : pal.bdr
            return (
              <motion.button key={String(v)} whileHover={!checked ? {y:-2} : {}} whileTap={!checked ? {scale:0.97} : {}}
                onClick={() => { if (!checked) { setIncl(v); playSound("tick") } }}
                style={{display:"flex", alignItems:"center", gap:"0.6rem", padding:"0.8rem 0.95rem",
                  borderRadius:14, border:`2.5px solid ${c}`, cursor: checked ? "default" : "pointer",
                  background: on || showRight ? (dark ? `${c}22` : `${c}12`) : pal.card,
                  fontFamily:"inherit", textAlign:"left"}}>
                <span style={{fontFamily:"'DM Mono',monospace", fontSize:"1.5rem", fontWeight:900,
                  color:c, lineHeight:1}}>{mark}</span>
                <span style={{fontSize:"1.12rem", fontWeight:700, color:pal.ink, lineHeight:1.3}}>{t}</span>
              </motion.button>
            )
          })}
        </div>
      </div>

      {!checked ? (
        <motion.button whileHover={ready ? {y:-2, scale:1.01} : {}} whileTap={ready ? {scale:0.98} : {}}
          onClick={check} disabled={!ready}
          style={{width:"100%", marginTop:"1rem", padding:"0.95rem", borderRadius:14, border:"none",
            cursor: ready ? "pointer" : "default", opacity: ready ? 1 : 0.45,
            background: ready ? pal.ink : pal.bdr, color: ready ? (dark ? pal.bg2 : "#fff") : pal.ink2,
            fontFamily:"'Fraunces',serif", fontSize:"1.2rem", fontWeight:800}}>
          {ready ? "Commit to it" : "Tap a stretch, then answer the roots"}
        </motion.button>
      ) : (
        <motion.div initial={{opacity:0, y:8}} animate={{opacity:1, y:0}}
          style={{marginTop:"1rem", padding:"1.05rem 1.15rem", borderRadius:16,
            border:`2px solid ${ok ? "#2D5A4E" : "#A32D2D"}`,
            background: ok ? "rgba(45,90,78,0.12)" : "rgba(163,45,45,0.1)",
            display:"flex", flexDirection:"column", gap:"0.7rem"}}>
          <Coach mood={ok ? "correct" : "wrong"} size={46} showBubble autoSpeak dark={dark}
            message={ok
              ? "That is the shading, and you called it before the picture did."
              : "Not that one. The picture has committed now, so put it beside what you picked."}/>

          <div style={{fontFamily:"'DM Mono',monospace", fontSize:"clamp(1.5rem,6vw,2rem)",
            fontWeight:900, color:pal.ink, textAlign:"center", padding:"0.7rem",
            borderRadius:12, background: dark ? "rgba(0,0,0,0.22)" : "rgba(255,255,255,0.7)",
            border:`2px solid ${pal.bdr}`}}>
            {phrase}
          </div>

          <div style={{fontSize:"1.3rem", color:pal.ink, lineHeight:1.7}}>
            <b style={{color:pal.sandT}}>a {r.up ? "> 0" : "< 0"}</b>, so the curve is positive{" "}
            {r.up ? "outside" : "between"} the roots and negative {r.up ? "between" : "outside"} them.
            You were asked for the <b style={{color: wantPos ? pal.sageT : pal.warmT}}>
            {wantPos ? "positive" : "negative"}</b> side, and that is{" "}
            <b>{outside ? "the two outer stretches" : "the middle stretch"}</b>.
          </div>
          <div style={{fontSize:"1.3rem", color:pal.ink, lineHeight:1.7}}>
            {inclusive
              ? <>“{r.op}” carries <i>or equal to</i>, and at a root y is exactly 0, so the roots come with it.</>
              : <>“{r.op}” is strict, and at a root y is exactly 0, so the roots stay out.</>}
          </div>

          <motion.button whileHover={{y:-2}} whileTap={{scale:0.97}} onClick={nextDeal}
            style={{alignSelf:"center", marginTop:"0.2rem", padding:"0.7rem 1.9rem", borderRadius:12,
              border:"none", cursor:"pointer", background:pal.ink, color: dark ? pal.bg2 : "#fff",
              fontFamily:"'Fraunces',serif", fontSize:"1.1rem", fontWeight:800}}>
            {idx + 1 >= SHADE_ROUNDS.length ? "What you just worked out →" : "Next deal →"}
          </motion.button>
        </motion.div>
      )}
    </div>
  )
}

// The 2×2 the three deals have been filling in. Three cells are met by hand;
// the fourth never comes up and is left to the reader to say, because the
// rule is only theirs once they can produce the case they never saw.
function ShadeRule({ dark }) {
  const pal = P(dark)
  const [guess, setGuess] = useState(null)
  const cells = [
    { a:"a > 0", want:"y > 0", ans:"outside", met:true },
    { a:"a > 0", want:"y < 0", ans:"between", met:false },
    { a:"a < 0", want:"y > 0", ans:"between", met:true },
    { a:"a < 0", want:"y < 0", ans:"outside", met:true },
  ]
  return (
    <div style={{marginBottom:16}}>
      <div style={{display:"grid", gridTemplateColumns:"repeat(auto-fit,minmax(150px,1fr))", gap:"0.6rem"}}>
        {cells.map((c, i) => {
          const open = c.met || guess !== null
          const col = c.ans === "outside" ? pal.sage : pal.warm
          return (
            <div key={i} style={{borderRadius:14, padding:"0.85rem 0.7rem", textAlign:"center",
              border:`2px solid ${open ? col : pal.bdr}`,
              background: open ? (dark ? `${col}16` : `${col}0b`) : "transparent"}}>
              <div style={{fontFamily:"'DM Mono',monospace", fontSize:"1.12rem", fontWeight:800,
                color:pal.ink2, lineHeight:1.4}}>{c.a}</div>
              <div style={{fontFamily:"'DM Mono',monospace", fontSize:"1.12rem", fontWeight:800,
                color:pal.ink2, lineHeight:1.4, marginBottom:"0.4rem"}}>{c.want}</div>
              <div style={{fontFamily:"'Fraunces',serif", fontSize:"1.3rem", fontWeight:800,
                color: open ? col : pal.bdr, lineHeight:1.2}}>
                {open ? c.ans : "?"}
              </div>
            </div>
          )
        })}
      </div>
      {guess === null ? (
        <div style={{marginTop:"0.85rem"}}>
          <div style={{fontFamily:"'Fraunces',serif", fontSize:"1.3rem", fontWeight:700,
            color:pal.ink, lineHeight:1.45, marginBottom:"0.55rem"}}>
            One case never came up. Say what goes in it.
          </div>
          <div style={{display:"grid", gridTemplateColumns:"repeat(auto-fit,minmax(170px,1fr))", gap:"0.6rem"}}>
            {["outside", "between"].map(g => (
              <motion.button key={g} whileHover={{y:-2}} whileTap={{scale:0.97}}
                onClick={() => { setGuess(g); playSound(g === "between" ? "discover" : "wrong") }}
                style={{padding:"0.85rem", borderRadius:13, cursor:"pointer", background:pal.card,
                  border:`2.5px solid ${pal.bdr}`, fontFamily:"'Fraunces',serif",
                  fontSize:"1.2rem", fontWeight:800, color:pal.ink}}>
                {g}
              </motion.button>
            ))}
          </div>
        </div>
      ) : (
        <motion.div initial={{opacity:0, y:6}} animate={{opacity:1, y:0}}
          style={{marginTop:"0.85rem", padding:"0.9rem 1.05rem", borderRadius:14,
            borderLeft:`6px solid ${guess === "between" ? pal.sage : pal.warm}`,
            background: dark ? `${guess === "between" ? pal.sage : pal.warm}14`
              : `${guess === "between" ? pal.sage : pal.warm}09`,
            fontSize:"1.3rem", color:pal.ink, lineHeight:1.7}}>
          {guess === "between"
            ? <>Right. An upward curve is negative only in the dip between its roots, so asking it for
                a negative value can only ever return the middle.</>
            : <>Not quite: an upward curve is <i>positive</i> outside its roots, so the negative
                values are the only place left, the dip between them.</>}
          {" "}Read the grid down a column and the whole rule is one line:{" "}
          <b>when the sign of a and the side you want agree, the answer is the outside; when they
          disagree, it is the middle.</b>
        </motion.div>
      )}
    </div>
  )
}

function IneqSlideContent7({dark, next}) {
  const pal = P(dark)
  const [done, setDone] = useState(false)
  const ruleRef = useRef(null)

  useEffect(() => {
    if (!done) return
    const t = setTimeout(() => {
      ruleRef.current?.scrollIntoView({behavior:"smooth", block:"start"})
    }, 120)
    return () => clearTimeout(t)
  }, [done])

  return (
    <>
      <SlideIntro dark={dark} beats={[
        { mood:"idle", eyebrow:"Coach Pi",
          text:"Three hands are dealt. Each time, shade the answer before the graph does." },
      ]}/>
      <SectionTitle dark={dark}>Shade It Yourself</SectionTitle>

      <div style={{margin:"8px 0 16px"}}>
        <div style={{fontFamily:"'Fraunces',serif", fontSize:"1.38rem", fontWeight:700,
          color:pal.ink, lineHeight:1.5}}>
          Same two roots every time, <span style={{color:pal.warmT}}>−1</span> and{" "}
          <span style={{color:pal.warmT}}>3</span>. Only the curve and the symbol change.
        </div>
      </div>

      {!done && <ShadeIt dark={dark} onAllDone={() => setDone(true)}/>}

      {done && (
        <div ref={ruleRef}>
          <motion.div initial={{opacity:0, y:8}} animate={{opacity:1, y:0}}
            style={{fontFamily:"'Fraunces',serif", fontSize:"1.42rem", fontWeight:800,
              color:pal.ink, lineHeight:1.45, marginBottom:"0.8rem"}}>
            Three hands played, and they were filling in the same grid the whole time.
          </motion.div>

          <ShadeRule dark={dark}/>

          {/* The three translations are three parallel facts, so they are
              three cards, each in the colour it wears on the graph above,
              rather than one crammed line with the payoff in a paragraph
              under it. */}
          <ConceptCard
            title="Every inequality question is a graph question"
            accent={pal.sage}
            dark={dark}
          >
            <div style={{display:'grid', gridTemplateColumns:'repeat(auto-fit,minmax(170px,1fr))', gap:'0.6rem'}}>
              {[
                { sym:'y > 0', col:pal.sage, what:'above the axis' },
                { sym:'y < 0', col:pal.warm, what:'below the axis' },
                { sym:'y = 0', col:pal.sand, what:'on the axis: the roots' },
              ].map(({sym,col,what})=>(
                <div key={sym} style={{borderRadius:13, padding:'0.85rem 0.7rem', textAlign:'center',
                  border:`2px solid ${col}`, background: dark?`${col}16`:`${col}0b`}}>
                  <div style={{fontFamily:"'DM Mono',monospace", fontSize:'1.7rem', fontWeight:800,
                    color:col, lineHeight:1.2}}>{sym}</div>
                  <div style={{fontSize:'1.15rem', color:pal.ink, lineHeight:1.45, marginTop:'0.25rem'}}>{what}</div>
                </div>
              ))}
            </div>
            <div style={{marginTop:'0.9rem', fontFamily:"'Fraunces',serif", fontSize:'1.38rem',
              fontWeight:700, color:pal.ink, lineHeight:1.45}}>
              The roots and the sign of a are <span style={{color:pal.sageT}}>everything you need</span>.
            </div>
            <div style={{marginTop:'0.4rem', fontSize:'1.2rem', color:pal.ink, lineHeight:1.7}}>
              You shaded three of those hands from the sign of a and the symbol alone, and the curve
              agreed with you every time. That is the point of the dictionary:{" "}
              <b style={{color:pal.sageT}}>the picture and the answer cannot disagree</b>, so whichever
              one is easier in the moment is the one you use.
            </div>
            <div style={{marginTop:'0.6rem', fontSize:'1.18rem', color:pal.ink2, lineHeight:1.7}}>
              Reach for the graph reading when you already have the roots and only need to know
              which side, and for the algebra when you still have to find the roots in the first place.
            </div>
          </ConceptCard>
          <SlideVerdict dark={dark}/>
          <Next dark={dark} onClick={next}/>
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
  // something the learner has just been wrong or right about. One bet, taken
  // before either button is live, in the same shape S3 uses.
  const [bet, setBet] = useState(null) // 'and' | 'or'

  function pick(m) {
    setMode(m)
    if (m === 'AND') setSeenAnd(true)
    if (m === 'OR') setSeenOr(true)
    playSound('discover')
  }

  // Number-line geometry: domain -6..6 mapped to 0-100%.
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
      <div style={{position:'relative', height:36, marginBottom:4}}>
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
          text:"AND can only ever shrink an answer and OR can only grow it. How far either one goes is never obvious." },
      ]}/>
      <SectionTitle dark={dark} accent={pal.warm}>Systems: AND / OR</SectionTitle>

      {/* One sentence, and it says what changes when a second condition
          arrives, which is the whole of the slide. An opener such as "Two
          conditions, on the table at once:" announces the furniture and
          connects to nothing. */}
      <p style={{color: pal.ink, fontSize: '1.22rem', lineHeight: 1.7, marginBottom: 18, fontFamily:"'Fraunces',serif"}}>
        Every solution set so far came from <b>one</b> inequality. A second one turning up does not
        hand you a second answer. It either <b style={{color:pal.sageT}}>cuts the first one down</b>{" "}
        or <b style={{color:pal.warmT}}>dissolves it completely</b>.
      </p>

      <div style={{display:'flex', gap:14, flexWrap:'wrap', marginBottom:20}}>
        <motion.div whileHover={{y:-3}} style={{
          flex:'1 1 220px', padding:'1.2rem 1.4rem', borderRadius:16,
          border:`3px solid ${pal.sage}`, background: dark?`${pal.sage}22`:`${pal.sage}14`,
          boxShadow: dark ? '0 4px 18px rgba(0,0,0,0.3)' : `0 4px 18px ${pal.sage}22`,
        }}>
          <div style={{fontFamily:"'DM Mono',monospace", color:pal.sageT, fontSize:'0.95rem',
            fontWeight:800, letterSpacing:'0.08em', textTransform:'uppercase', marginBottom:6}}>Condition A</div>
          <div style={{color: pal.ink, fontWeight:800, fontSize:"1.7rem", fontFamily:"'Fraunces',serif"}}>x² − 1 &gt; 0</div>
          <div style={{color: pal.ink, fontSize: '1.15rem', marginTop: 8, fontWeight:600}}>
            → <span style={{color:pal.sageT}}>x &lt; −1 or x &gt; 1</span>
          </div>
        </motion.div>
        <motion.div whileHover={{y:-3}} style={{
          flex:'1 1 220px', padding:'1.2rem 1.4rem', borderRadius:16,
          border:`3px solid ${pal.warm}`, background: dark?`${pal.warm}22`:`${pal.warm}14`,
          boxShadow: dark ? '0 4px 18px rgba(0,0,0,0.3)' : `0 4px 18px ${pal.warm}22`,
        }}>
          <div style={{fontFamily:"'DM Mono',monospace", color:pal.warmT, fontSize:'0.95rem',
            fontWeight:800, letterSpacing:'0.08em', textTransform:'uppercase', marginBottom:6}}>Condition B</div>
          <div style={{color: pal.ink, fontWeight:800, fontSize:"1.7rem", fontFamily:"'Fraunces',serif"}}>x &lt; 4</div>
        </motion.div>
      </div>

      {/* No stage direction here ("toggle below and watch the number line
          answer"), and no question that a button press would answer on the
          reader's behalf. It is a bet, on the one thing about these two
          particular sets that nobody calls right, and the buttons stay dark
          until it is placed. */}
      {bet === null ? (
        <motion.div initial={{opacity:0,y:10}} animate={{opacity:1,y:0}}
          style={{borderRadius:20, padding:'1.3rem 1.3rem 1.35rem', marginBottom:'1.3rem',
            border:`2.5px solid ${pal.sand}`, background: dark?`${pal.sand}14`:`${pal.sand}09`,
            boxShadow: dark?`0 8px 30px ${pal.sand}22`:`0 8px 26px ${pal.sand}18`}}>
          <div style={{display:'flex',alignItems:'center',gap:'0.5rem',marginBottom:'0.7rem'}}>
            <motion.span initial={{scale:0,rotate:-20}} animate={{scale:1,rotate:0}}
              transition={{type:'spring',stiffness:380,damping:16}}
              style={{fontSize:'1.35rem',display:'inline-block'}}>🔮</motion.span>
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:'1rem',fontWeight:800,
              letterSpacing:'0.1em',textTransform:'uppercase',color:pal.sandT}}>
              Call it before you look
            </span>
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:'clamp(1.3rem,5vw,1.55rem)',
            fontWeight:800,color:pal.ink,lineHeight:1.35,marginBottom:'0.85rem'}}>
            A and B are both restrictions, yet one of the two ways of combining them lets{" "}
            <span style={{color:pal.sandT}}>every real number</span> through. Which one?
          </div>
          <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(230px,1fr))',gap:'0.7rem'}}>
            {[{k:'and',sym:'∩',h:'Both true',t:'A and B have to hold at the same x.'},
              {k:'or', sym:'∪',h:'Either true',t:'One of the two holding is enough.'}].map(({k,sym,h,t})=>(
              <motion.button key={k} whileHover={{y:-3,boxShadow:`0 10px 26px ${pal.sand}33`}} whileTap={{scale:0.97}}
                onClick={()=>{ setBet(k); playSound(k==='or'?'discover':'wrong') }}
                style={{padding:'1.15rem 1.1rem 1.2rem',borderRadius:16,cursor:'pointer',textAlign:'left',
                  border:`2.5px solid ${pal.bdr}`,background:pal.card,fontFamily:'inherit'}}>
                <div style={{display:'flex',alignItems:'center',gap:'0.55rem',marginBottom:'0.3rem'}}>
                  <span style={{fontFamily:"'DM Mono',monospace",fontSize:'1.75rem',fontWeight:900,
                    color:pal.sandT,lineHeight:1}}>{sym}</span>
                  <span style={{fontFamily:"'Fraunces',serif",fontSize:'1.36rem',fontWeight:800,
                    color:pal.ink,lineHeight:1.2}}>{h}</span>
                </div>
                <div style={{fontSize:'1.1rem',fontWeight:600,lineHeight:1.4,color:pal.ink2}}>{t}</div>
              </motion.button>
            ))}
          </div>
        </motion.div>
      ) : (
        <motion.div initial={{opacity:0,y:-6}} animate={{opacity:1,y:0}}
          style={{borderRadius:15, padding:'0.95rem 1.1rem', marginBottom:'1.1rem',
            borderLeft:`6px solid ${bet==='or'?pal.sage:pal.warm}`,
            background: dark?`${bet==='or'?pal.sage:pal.warm}14`:`${bet==='or'?pal.sage:pal.warm}09`,
            fontSize:'1.22rem',color:pal.ink,lineHeight:1.7}}>
          {bet === 'or'
            ? <>Right, and it should feel wrong. A leaves out only the stretch from <b>−1</b> to{" "}
                <b>1</b>, and every one of those numbers is below 4, so B hands that stretch
                straight back. <b>Either-true leaves nothing out at all.</b></>
            : <>Not that one. AND keeps only what is already inside both sets, so it can never
                reach further than the smaller of the two. It is <b>OR</b> that covers the whole
                line here: A leaves out only <b>−1</b> to <b>1</b>, and every one of those numbers
                is below 4.</>}
        </motion.div>
      )}

      {bet !== null && (<>
      <div style={{display: 'flex', gap: 12, marginBottom: 20}}>
        <motion.button whileHover={{ y: -3, scale: 1.03 }} whileTap={{ scale: 0.95 }}
          onClick={() => pick('AND')}
          style={{flex:1, padding:'1.1rem 10px', borderRadius:14, fontSize:'1.25rem', fontWeight:800,
            cursor:'pointer', border:`3px solid ${pal.sage}`,
            background: mode==='AND' ? pal.sage : (dark?`${pal.sage}1c`:`${pal.sage}10`),
            color: mode==='AND' ? '#fff' : pal.sageT,
            boxShadow: mode==='AND' ? `0 6px 20px ${pal.sage}55` : 'none', transition:'background .15s'}}>
          ∩ AND (both true)
        </motion.button>
        <motion.button whileHover={{ y: -3, scale: 1.03 }} whileTap={{ scale: 0.95 }}
          onClick={() => pick('OR')}
          style={{flex:1, padding:'1.1rem 10px', borderRadius:14, fontSize:'1.25rem', fontWeight:800,
            cursor:'pointer', border:`3px solid ${pal.warm}`,
            background: mode==='OR' ? pal.warm : (dark?`${pal.warm}1c`:`${pal.warm}10`),
            color: mode==='OR' ? '#fff' : pal.warmT,
            boxShadow: mode==='OR' ? `0 6px 20px ${pal.warm}55` : 'none', transition:'background .15s'}}>
          ∪ OR (either true)
        </motion.button>
      </div>

      <div style={{background:pal.card, border:`2px solid ${pal.bdr}`, borderRadius:16,
        padding:'1.4rem 1.6rem 1.2rem', marginBottom:20,
        boxShadow: dark?'0 4px 20px rgba(0,0,0,0.3)':'0 4px 20px rgba(0,0,0,0.07)'}}>
        <div style={{fontSize:'1.05rem', fontWeight:800, color:pal.sageT, marginBottom:6, fontFamily:"'DM Mono',monospace"}}>SET A · x² − 1 &gt; 0</div>
        {renderTrack(setASegs, pal.sage, 'a')}
        <div style={{fontSize:'1.05rem', fontWeight:800, color:pal.warmT, margin:'14px 0 6px', fontFamily:"'DM Mono',monospace"}}>SET B · x &lt; 4</div>
        {renderTrack(setBSegs, pal.warm, 'b')}
        <div style={{height:1, background:pal.bdr, margin:'18px 0 14px'}}/>
        <div style={{fontSize:'1.08rem', fontWeight:800, color:pal.sandT, marginBottom:6, fontFamily:"'DM Mono',monospace"}}>
          {mode==='AND' ? 'A ∩ B · where BOTH hold' : mode==='OR' ? 'A ∪ B · where EITHER holds' : 'PICK A MODE ABOVE ↑'}
        </div>
        {mode==='AND' && renderTrack(andSegs, pal.sand, 'and')}
        {mode==='OR' && (
          <motion.div animate={{opacity:[0.75,1,0.75]}} transition={{duration:1.6, repeat:Infinity}}>
            {renderTrack(orSegs, pal.sand, 'or')}
          </motion.div>
        )}
        {!mode && <div style={{height:36}}/>}
        <div style={{position:'relative', height:20, marginTop:4}}>
          {[-1,0,1,4].map(x => (
            <span key={x} style={{position:'absolute', left:`${pct(x)}%`, transform:'translateX(-50%)',
              fontSize:'1rem', color:pal.ink2, fontFamily:"'DM Mono',monospace"}}>{fmtN(x)}</span>
          ))}
        </div>
      </div>
      </>)}

      <AnimatePresence mode="wait">
        {mode === 'AND' && (
          <motion.div
            key="and"
            initial={{opacity: 0, y: 10}}
            animate={{opacity: 1, y: 0}}
            exit={{opacity: 0, y: -10}}
            transition={{duration: 0.2}}
          >
            <WorkedStep
              n={1}
              label="The x < −1 piece"
              math="x < −1  AND  x < 4   →   x < −1 survives whole"
              accent={pal.sage}
              dark={dark}
            />
            <WorkedStep
              n={2}
              label="The x > 1 piece"
              math="x > 1  AND  x < 4   →   1 < x < 4  (only the overlap survives)"
              accent={pal.sage}
              dark={dark}
            />
            <WorkedStep
              n={3}
              label="Combine what survived"
              math="x < −1  or  1 < x < 4"
              accent={pal.sand}
              dark={dark}
            />
            {/* Two different fates, a piece that survives whole and a piece
                that gets trimmed, plus the general law, are too much for one
                paragraph. A card each, then the law on its own line at a size
                that says it is the law. */}
            <div style={{display:'grid', gridTemplateColumns:'repeat(auto-fit,minmax(240px,1fr))',
              gap:'0.65rem', marginTop:12}}>
              <div style={{borderRadius:13, padding:'0.85rem 1rem',
                border:`2px solid ${pal.sage}`, background: dark?`${pal.sage}16`:`${pal.sage}0b`}}>
                <div style={{fontFamily:"'DM Mono',monospace", fontSize:'1.15rem', fontWeight:800,
                  color:pal.sageT, marginBottom:'0.25rem'}}>x &lt; −1 survives whole</div>
                <div style={{fontSize:'1.18rem', color:pal.ink, lineHeight:1.65}}>
                  Every number less than −1 is <b style={{color:pal.sageT}}>automatically</b> less
                  than 4, so the second condition asks nothing new of it.
                </div>
              </div>
              <div style={{borderRadius:13, padding:'0.85rem 1rem',
                border:`2px solid ${pal.warm}`, background: dark?`${pal.warm}16`:`${pal.warm}0b`}}>
                <div style={{fontFamily:"'DM Mono',monospace", fontSize:'1.15rem', fontWeight:800,
                  color:pal.warmT, marginBottom:'0.25rem'}}>x &gt; 1 gets trimmed</div>
                <div style={{fontSize:'1.18rem', color:pal.ink, lineHeight:1.65}}>
                  It reaches out to infinity while "x &lt; 4" cuts it off, so only the strip{" "}
                  <b style={{color:pal.warmT}}>between 1 and 4</b> makes it through.
                </div>
              </div>
            </div>
            <div style={{fontFamily:"'Fraunces',serif", fontSize:'1.35rem', fontWeight:700,
              color:pal.ink, lineHeight:1.5, marginTop:12}}>
              AND never adds territory. It can only <span style={{color:pal.sageT}}>keep</span> or{" "}
              <span style={{color:pal.warmT}}>trim</span> it.
            </div>
          </motion.div>
        )}

        {mode === 'OR' && (
          <motion.div
            key="or"
            initial={{opacity: 0, y: 10}}
            animate={{opacity: 1, y: 0}}
            exit={{opacity: 0, y: -10}}
            transition={{duration: 0.2}}
          >
            <WorkedStep
              n={1}
              label="x < 4 already swallows x < −1"
              math="x < −1  or  x < 4   →   just  x < 4"
              accent={pal.warm}
              dark={dark}
            />
            <WorkedStep
              n={2}
              label="What's left to union with x > 1"
              math="x < 4  or  x > 1"
              accent={pal.warm}
              dark={dark}
            />
            <WorkedStep
              n={3}
              label="Is there any real number missed?"
              math="every x is either ≤ 1 (so x < 4 ✓) or > 1 (✓), so no gaps"
              accent={pal.sand}
              dark={dark}
            />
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
                Two restrictions, and the answer is
              </div>
              <div style={{fontFamily:"'Fraunces',serif", fontSize:'clamp(1.8rem, 7vw, 2.4rem)',
                fontWeight:800, letterSpacing:'-0.02em', color:pal.sandT,
                textAlign:'center', lineHeight:1.2, marginBottom:'0.8rem'}}>
                every real number
              </div>
              <div style={{fontSize:'1.2rem', color:pal.ink, lineHeight:1.7}}>
                Check the boundary yourself: is x = 4 covered? 4 is not less than 4, but 4 &gt; 1, so
                yes. And since 4 &gt; 1, the two half lines "x &lt; 4" and "x &gt; 1" overlap enough
                to leave <b style={{color:pal.sandT}}>no gap at all</b> between them.
              </div>
              <div style={{fontSize:'1.2rem', color:pal.ink, lineHeight:1.7, marginTop:'0.55rem'}}>
                So OR can <b style={{color:pal.sandT}}>erase every restriction</b> it was handed. That
                is exactly why you work it out instead of guessing at the shape of the answer.
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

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
              title="AND vs OR"
              formula="AND = intersection  ·  OR = union"
              accent={pal.warm}
              dark={dark}
            >
              <div style={{display:'grid', gridTemplateColumns:'repeat(auto-fit,minmax(240px,1fr))', gap:'0.65rem'}}>
                <div style={{borderRadius:13, padding:'0.9rem 1rem',
                  border:`2px solid ${pal.sage}`, background: dark?`${pal.sage}16`:`${pal.sage}0b`}}>
                  <div style={{fontFamily:"'Fraunces',serif", fontSize:'1.45rem', fontWeight:800,
                    color:pal.sageT, lineHeight:1.25, marginBottom:'0.3rem'}}>AND can only shrink</div>
                  <div style={{fontSize:'1.18rem', color:pal.ink, lineHeight:1.65}}>
                    It keeps only what is common to both sets, so the result is{" "}
                    <b style={{color:pal.sageT}}>never bigger than the smaller piece</b>, and often
                    smaller than either.
                  </div>
                </div>
                <div style={{borderRadius:13, padding:'0.9rem 1rem',
                  border:`2px solid ${pal.warm}`, background: dark?`${pal.warm}16`:`${pal.warm}0b`}}>
                  <div style={{fontFamily:"'Fraunces',serif", fontSize:'1.45rem', fontWeight:800,
                    color:pal.warmT, lineHeight:1.25, marginBottom:'0.3rem'}}>OR can only grow</div>
                  <div style={{fontSize:'1.18rem', color:pal.ink, lineHeight:1.65}}>
                    It keeps everything in at least one set, so the result is{" "}
                    <b style={{color:pal.warmT}}>at least as big as the bigger piece</b>, and if the
                    pieces overlap enough it swallows the gaps entirely, as you just saw.
                  </div>
                </div>
              </div>
              <div style={{marginTop:'0.85rem', fontSize:'1.2rem', color:pal.ink, lineHeight:1.7}}>
                Knowing the direction is not the same as knowing the answer.{" "}
                <b style={{color:pal.warmT}}>Compare the actual sets</b>, every time, rather than guessing
                the shape of the result. Both of these have cases that look absurd until you check them.
              </div>
            </ConceptCard>
          </motion.div>
        )}
      </AnimatePresence>

      {seenAnd && seenOr && (
        <div style={{marginTop: 8}}>
          <MCQ
            topic="Where both hold"
            flavour="last"
            bridge="Last one. Two conditions this time, and an AND is fussier than it looks: it only keeps what survives both."
            accent={pal.warm}
            coachTip="Both of these sets are infinite, so an answer that comes out looking small can feel as though something has gone wrong. The card above already settled which direction an AND is allowed to move in."
            q={<>
              <div style={{display:"flex",flexWrap:"wrap",gap:"0.5rem",marginBottom:"0.6rem"}}>
                {[{t:"Set A:  x > 2",c:pal.sage},{t:"Set B:  x < 5",c:pal.warm}].map(({t,c})=>(
                  <span key={t} style={{fontFamily:"'DM Mono',monospace",fontSize:"1.15rem",
                    fontWeight:800,color:c,padding:"0.35rem 0.85rem",borderRadius:999,
                    border:`2px solid ${c}`,background:dark?`${c}16`:`${c}0b`}}>{t}</span>
                ))}
              </div>
              <div style={{fontSize:"1.3rem",fontWeight:700,color:pal.ink,lineHeight:1.5}}>
                What is <b style={{color:pal.warmT}}>A AND B</b>?
              </div>
            </>}
            options={["2 < x < 5", "x < 2 or x > 5", "all real numbers"]}
            correct={0}
            explanation={<>
              <ExSteps dark={dark} accent={pal.warm} steps={[
                <>x &gt; 2 keeps everything to the right of 2. x &lt; 5 keeps everything to the left of 5.</>,
                <>AND wants both true at the same moment, so only the overlap survives: <strong>2 &lt; x &lt; 5</strong>.</>,
              ]}/>
              <ExNote dark={dark} accent={pal.sage} label="What AND always does">
                The result came out smaller than either set on its own. Intersecting can only ever shrink a set, never widen it.
              </ExNote>
            </>}
            takeaway={<>Two rays pointing at each other meet in a finite strip, and two rays pointing away from each other meet nowhere at all.</>}
            hint="Draw both half-lines on one number line, one above the other. Only the stretch where both are shaded can possibly be in the answer."
            dark={dark}
            onAnswer={(right) => { if (right) setMcqDone(true) }}
          />
        </div>
      )}

      {seenAnd && seenOr && !mcqDone && (
        <p style={{color: pal.ink2, fontSize:"1.15rem", fontStyle:"italic", marginTop:"0.8rem"}}>
          Next opens the moment that check goes in.
        </p>
      )}
      <SlideVerdict dark={dark}/>
      {seenAnd && seenOr && mcqDone && <Next dark={dark} onClick={next}/>}
    </>
  )
}

// ── S9: Final check + go to practice ─────────────────────────────────────────
// A flowing recap rather than a quiz, ending in a LevelBadge and a call to
// action. The cards are large and colourful, each an accordion that reveals a
// worked example, a one-line recap, or a real-world trap specific to that
// skill. "Two things worth knowing" gets the same card treatment rather than
// small stacked paragraphs.
function IneqSlideContent9({dark, onGoToPractice, next}) {
  const pal = P(dark)
  const [triviaPicked, setTriviaPicked] = useState(null)
  const [openIdx, setOpenIdx] = useState(null)

  const JOURNEY = [
    { icon:"🎯", accent:pal.warm, title:"Sign method",
      line:"Roots split the line into pieces, and one test point per piece tells you the whole sign.",
      detail:"Try it cold: x² − 5x + 6 > 0 → roots 2 and 3 → test x=0: 0−0+6=6>0 ✓ → x < 2 or x > 3." },
    { icon:"↕️", accent:pal.sage, title:"Which way it opens",
      line:"Same roots, opposite sign of a, and the whole picture flips between outside and between.",
      detail:"One-line recap: a > 0 smiles, positive outside the roots; a < 0 frowns, positive between them." },
    { icon:"🧩", accent:pal.sand, title:"Interval notation",
      line:"Round excludes, square includes, ∞ is always round. Built by hand until it stuck.",
      detail:"Example: x ≥ 3 but excluding x = 7 → written [3, 7) ∪ (7, ∞)." },
    { icon:"➗", accent:pal.warm, title:"Rational inequalities",
      line:"Same sign chart, but a denominator-zero point is excluded no matter what the symbol says.",
      detail:"Example: (x−2)/(x+1) ≤ 0 → critical points −1 (excluded) and 2 (included) → (−1, 2]." },
    { icon:"🔗", accent:pal.sage, title:"Systems: AND / OR",
      line:"AND only keeps overlap, OR keeps everything touched. You have to work it out.",
      detail:"Watch out: two overlapping rays joined by OR can secretly cover all real numbers. Always check the boundary." },
  ]

  const TRIVIA_OPTIONS = [
    { key:"harriot", label:"Thomas Harriot, in a book published in 1631", correct:true },
    { key:"newton",  label:"Isaac Newton, while inventing calculus" },
    { key:"euclid",  label:"Euclid, in Ancient Greece" },
  ]

  return (
    <>
      <motion.div initial={{opacity:0,y:-8}} animate={{opacity:1,y:0}} style={{textAlign:"center", marginBottom:"2rem"}}>
        <div style={{display:"flex", alignItems:"center", justifyContent:"center", gap:"0.55rem", marginBottom:"0.7rem"}}>
          <div style={{width:20, height:3, borderRadius:2, background:pal.sage, flexShrink:0}}/>
          <div style={{fontFamily:"'DM Mono',monospace", fontSize:"0.95rem", fontWeight:800,
            color:pal.sageT, textTransform:"uppercase", letterSpacing:"0.18em"}}>
            🏁 Chapter complete
          </div>
        </div>
        <h2 style={{fontFamily:"'Fraunces',serif", fontSize:"2.5rem", fontWeight:800, color:pal.ink, margin:0, lineHeight:1.2}}>
          You didn't memorise this chapter.<br/><span style={{color:pal.warmT}}>You built it, piece by piece.</span>
        </h2>
        <p style={{color:pal.ink2, fontSize:"1.15rem", marginTop:"0.8rem"}}>Tap any card for the worked version.</p>
      </motion.div>

      {/* Badge timeline: enlarged, colorful, and clickable */}
      <div style={{display:"flex", flexDirection:"column", gap:"1rem", marginBottom:"2rem"}}>
        {JOURNEY.map((j, i) => {
          const open = openIdx === i
          return (
            <motion.div key={j.title}
              initial={{opacity:0, x:-24}} animate={{opacity:1, x:0}}
              transition={{delay:0.1+i*0.08, type:"spring", stiffness:260}}>
              <motion.button
                onClick={() => setOpenIdx(open ? null : i)}
                whileHover={{y:-2}} whileTap={{scale:0.99}}
                style={{width:"100%", textAlign:"left", cursor:"pointer",
                  display:"flex", alignItems:"center", gap:"1.2rem",
                  background: open ? `${j.accent}1c` : pal.card,
                  border:`2px solid ${j.accent}55`, borderLeft:`7px solid ${j.accent}`,
                  borderRadius:"4px 18px 18px 4px", padding:"1.2rem 1.4rem",
                  boxShadow: dark?"0 3px 16px rgba(0,0,0,0.28)":"0 3px 16px rgba(0,0,0,0.07)"}}>
                <div style={{flexShrink:0, width:60, height:60, borderRadius:"50%", background:j.accent,
                  display:"flex", alignItems:"center", justifyContent:"center", fontSize:"1.8rem",
                  boxShadow:`0 4px 14px ${j.accent}66`}}>
                  {j.icon}
                </div>
                <div style={{flex:1}}>
                  <div style={{fontWeight:800, color:pal.ink, fontSize:"1.25rem", marginBottom:"0.2rem",
                    fontFamily:"'Fraunces',serif"}}>{j.title}</div>
                  <div style={{color:pal.ink2, fontSize:"1.15rem", lineHeight:1.55}}>{j.line}</div>
                </div>
                <motion.div animate={{rotate: open ? 180 : 0}} style={{flexShrink:0, fontSize:"1.4rem", color:j.accent}}>
                  ▾
                </motion.div>
              </motion.button>
              <AnimatePresence>
                {open && (
                  <motion.div
                    initial={{opacity:0, height:0}} animate={{opacity:1, height:"auto"}} exit={{opacity:0, height:0}}
                    transition={{duration:0.25}} style={{overflow:"hidden"}}>
                    <div style={{margin:"0.6rem 0 0", padding:"1rem 1.4rem", borderRadius:14,
                      background: dark?`${j.accent}14`:`${j.accent}0c`, border:`1.5px dashed ${j.accent}88`,
                      color:pal.ink, fontSize:"1.15rem", lineHeight:1.65, fontFamily:"'Fraunces',serif"}}>
                      💡 {j.detail}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>
          )
        })}
      </div>

      {/* Two things worth knowing: split into two colorful sub-cards */}
      <div style={{marginBottom:"2rem"}}>
        <div style={{fontFamily:"'DM Mono',monospace", fontSize:"0.95rem", fontWeight:800,
          color:pal.sandT, textTransform:"uppercase", letterSpacing:"0.14em", marginBottom:"0.9rem", textAlign:"center"}}>
          💡 Two things worth knowing
        </div>
        <div style={{display:"flex", gap:14, flexWrap:"wrap"}}>
          <motion.div initial={{opacity:0,y:10}} animate={{opacity:1,y:0}} transition={{delay:0.5}}
            whileHover={{y:-3}}
            style={{flex:"1 1 260px", background: dark?`${pal.sand}18`:`${pal.sand}0e`,
              border:`2px solid ${pal.sand}66`, borderRadius:18, padding:"1.3rem 1.5rem"}}>
            <div style={{fontSize:"2rem", marginBottom:"0.5rem"}}>🛠️</div>
            <div style={{fontWeight:800, color:pal.ink, fontSize:"1.25rem", marginBottom:"0.5rem"}}>Out in the world</div>
            <p style={{color:pal.ink, fontSize:"1.15rem", lineHeight:1.7, margin:0}}>
              Nobody designs a bridge, a rocket or a power grid to hit one exact number. They solve
              systems of inequalities that carve out a whole safe zone of temperature, load and pressure
              at once, which is the AND/OR reasoning from a few slides back, doing a serious job.
            </p>
          </motion.div>
          <motion.div initial={{opacity:0,y:10}} animate={{opacity:1,y:0}} transition={{delay:0.6}}
            whileHover={{y:-3}}
            style={{flex:"1 1 260px", background: dark?`${pal.sand}18`:`${pal.sand}0e`,
              border:`2px solid ${pal.sand}66`, borderRadius:18, padding:"1.3rem 1.5rem"}}>
            <div style={{fontSize:"2rem", marginBottom:"0.5rem"}}>📜</div>
            <div style={{fontWeight:800, color:pal.ink, fontSize:"1.25rem", marginBottom:"0.5rem"}}>A little history</div>
            <p style={{color:pal.ink, fontSize:"1.15rem", lineHeight:1.7, margin:0}}>
              The &lt; and &gt; you have been writing all chapter are almost 400 years old, and the man
              who invented them never saw them in print. Guess who, just below.
            </p>
          </motion.div>
        </div>
      </div>

      {/* One light, ungraded trivia MCQ: a playful closer, not a check */}
      <motion.div initial={{opacity:0, y:10}} animate={{opacity:1, y:0}} transition={{delay:0.75}}
        style={{background:pal.bg2, border:`2px solid ${pal.bdr}`, borderRadius:18,
          padding:"1.4rem 1.6rem", marginBottom:"2rem"}}>
        <div style={{fontSize:"1.2rem", color:pal.ink, fontWeight:800, marginBottom:"1rem", fontFamily:"'Fraunces',serif"}}>
          🎲 Just for fun: who actually introduced &lt; and &gt;?
        </div>
        <div style={{display:"flex", flexDirection:"column", gap:"0.6rem"}}>
          {TRIVIA_OPTIONS.map(opt => {
            const picked = triviaPicked === opt.key
            const reveal = triviaPicked !== null
            return (
              <motion.button key={opt.key}
                whileHover={!reveal ? {x:6} : {}}
                onClick={() => !reveal && setTriviaPicked(opt.key)}
                style={{padding:"0.85rem 1.2rem", borderRadius:12, textAlign:"left", fontSize:"1.08rem",
                  border:`2px solid ${reveal && opt.correct ? pal.sage : picked ? pal.warm : pal.bdr}`,
                  background: reveal && opt.correct ? `${pal.sage}1e` : picked ? `${pal.warm}1e` : pal.card,
                  color:pal.ink, cursor: reveal ? "default" : "pointer", fontWeight: picked || (reveal&&opt.correct) ? 700 : 500}}>
                {opt.label} {reveal && opt.correct ? "✓" : ""}
              </motion.button>
            )
          })}
        </div>
        {triviaPicked && (
          <motion.div initial={{opacity:0, y:6}} animate={{opacity:1, y:0}}
            style={{marginTop:"1rem", fontSize:"1.15rem", color:pal.ink2, lineHeight:1.65}}>
            {/* Harriot died in 1621 and the book appeared in 1631, which is
                ten years later. A stated fact that is checkable in one search
                has to be right. */}
            It was <b style={{color:pal.ink}}>Thomas Harriot</b>, an English mathematician and astronomer. The
            symbols first appeared in his book <i>Artis Analyticae Praxis</i>, published in 1631, ten years
            after he died.
          </motion.div>
        )}
      </motion.div>

      <div style={{textAlign:"center", marginTop:"0.8rem"}}>
        <SlideVerdict dark={dark}/>
        <LevelBadge dark={dark} label="Quadratic Inequalities, complete"/>
        <motion.button onClick={()=>onGoToPractice?.()}
          whileHover={{y:-3, scale:1.03, boxShadow:"0 10px 26px rgba(200,96,42,0.4)"}} whileTap={{scale:0.97}}
          style={{marginTop:"1.2rem",padding:"1.1rem 3rem",background:pal.warm,border:"none",
            borderRadius:14,color:"#fff",fontSize:"1.2rem",fontWeight:800,cursor:"pointer",
            boxShadow:"0 4px 14px rgba(200,96,42,0.25)",
            display:"block",margin:"1.2rem auto 0"}}>
          Go to Practice →
        </motion.button>
      </div>
    </>
  )
}

